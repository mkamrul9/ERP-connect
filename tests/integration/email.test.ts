import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

// A stand-in for the email service, so no message ever leaves this computer.
const outbox: any[] = [];
const service = createServer((req, res) => {
  let body = '';
  req.on('data', chunk => body += chunk).on('end', () => {
    outbox.push(JSON.parse(body));
    res.end('{"messageId":"1"}');
  });
});
await new Promise<void>(resolve => service.listen(0, '127.0.0.1', resolve));
const workspace = await startWorkspace({ BREVO_API_URL: `http://127.0.0.1:${(service.address() as AddressInfo).port}/`, BREVO_API_KEY: 'test-key', BREVO_SENDER_EMAIL: 'office@company.test' });
const { database, request, token } = workspace;
const email = await import('../../src/server/services/email-service.js');
before(async () => {
  await workspace.addMember({ id: 50, role: 'Admin' });
  await workspace.addMember({ id: 51 });
});
after(async () => {
  service.closeAllConnections();
  service.close();
  await workspace.stop();
});

test('messages go only to workspace administrators and the member concerned', async () => {
  assert.deepEqual((await email.resolveMemberNotificationEmails(51)).sort(), ['member50@company.test', 'member51@company.test']);
  await email.sendBrevoEmail({ to: ['member50@company.test', 'admin@erp.com'], subject: 'Hello', htmlContent: email.buildNotificationHtml('<b>Title</b>', []) });
  assert.deepEqual(outbox[0].to, [{ email: 'member50@company.test' }]);
  assert.equal(outbox[0].sender.email, 'office@company.test');
  assert.ok(!outbox[0].htmlContent.includes('<b>Title</b>'), 'record text is escaped');
});
test('reminders are queued only for future times and are sent once', async () => {
  outbox.length = 0;
  const target = new Date(Date.now() + 2 * 3600000);
  await email.scheduleCustomReminders({ entityType: 'task', entityId: 9, targetDateTime: target, recipientEmails: ['member51@company.test'], title: 'Call back', rows: [], reminderDays: 1, reminderHours: 1 });
  const jobs = await database.dbAll('SELECT * FROM email_jobs WHERE entity_id = 9');
  assert.deepEqual(jobs.map(job => job.job_type), ['1h']);
  await email.processDueEmailJobs();
  assert.equal(outbox.length, 0);
  await database.dbRun('UPDATE email_jobs SET scheduled_at = ? WHERE entity_id = 9', [new Date(Date.now() - 1000).toISOString()]);
  await email.processDueEmailJobs();
  await email.processDueEmailJobs();
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].subject, 'Task deadline in 1 hour: Call back');
});
test('email settings never reveal the key', async () => {
  const saved = await request('settings/email', 'GET', undefined, token(50));
  assert.deepEqual(saved.data, { configured: true, sender_email: 'office@company.test' });
  assert.equal((await request('settings/email', 'POST', { sender_email: 'not-an-email' }, token(50))).status, 400);
});
