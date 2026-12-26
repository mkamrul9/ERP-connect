import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

const workspace = await startWorkspace();
const { request, token, database } = workspace;
const admin = token(50);
const employee = token(51);
const colleague = token(52);
before(async () => {
  await workspace.addMember({ id: 50, role: 'Admin' });
  await workspace.addMember({ id: 51 });
  await workspace.addMember({ id: 52 });
});
after(workspace.stop);

test('employees cannot approve time off, including their own', async () => {
  const created = await request('leaves', 'POST', { member_id: 52, leave_type: 'Annual', start_date: '2027-03-01', end_date: '2027-03-02' }, employee);
  assert.ok([200, 201].includes(created.status), created.text);
  const [leave] = (await request('leaves', 'GET', undefined, employee)).data;
  assert.equal(leave.member_id, 51, 'a request is always filed for the signed-in employee');
  assert.equal((await request(`leaves/${leave.id}`, 'PATCH', { status: 'APPROVED' }, employee)).status, 403);
  assert.equal((await request('leaves', 'GET', undefined, colleague)).data.length, 0);
  assert.equal((await request(`leaves/${leave.id}`, 'PATCH', { status: 'APPROVED' }, admin)).status, 200);
});
test('notifications always belong to the signed-in person', async () => {
  await database.dbRun('INSERT INTO notifications (tenant_id, member_id, message) VALUES (1, 50, ?)', ['Private to the administrator']);
  const seen = await request('notifications?member_id=50', 'GET', undefined, employee);
  assert.equal(seen.status, 200);
  assert.ok(!seen.text.includes('Private to the administrator'));
});
test('office Wi-Fi settings and attendance webhooks are protected', async () => {
  assert.equal((await request('settings/wifi', 'GET', undefined, employee)).status, 403);
  const settings = await request('settings/wifi', 'GET', undefined, admin);
  assert.equal(settings.status, 200);
  const event = { event: 'CONNECT', member_id: 51 };
  assert.equal((await request('attendance/wifi-webhook', 'POST', event, null)).status, 401);
  assert.equal((await request('attendance/wifi-webhook', 'POST', event, null, { 'X-Webhook-Secret': 'wrong' })).status, 401);
  assert.equal((await request('attendance/wifi-webhook', 'POST', event, null, { 'X-Webhook-Secret': settings.data.wifi_webhook_secret })).status, 200);
});
test('employees see only their own attendance', async () => {
  const rows = (await request('attendance', 'GET', undefined, colleague)).data;
  assert.ok(rows.every((row: { member_id: number }) => row.member_id === 52));
});
test('attendance agent tokens cannot open the application', async () => {
  const device = token(51, { script: true });
  assert.equal((await request('tasks', 'GET', undefined, device)).status, 401);
  assert.equal((await request('attendance/client-ping', 'POST', { action: 'PING' }, employee)).status, 401);
  assert.equal((await request('attendance/client-ping', 'POST', { action: 'PING' }, device)).status, 200);
  assert.equal((await request(`tasks?token=${employee}`, 'GET', undefined, null)).status, 401);
});
test('role changes and removed members take effect immediately', async () => {
  await workspace.addMember({ id: 60, role: 'Admin' });
  const session = token(60);
  assert.equal((await request('customers', 'GET', undefined, session)).status, 200);
  await database.dbRun("UPDATE members SET role = 'Employee' WHERE id = 60");
  assert.equal((await request('customers', 'GET', undefined, session)).status, 403);
  await database.dbRun('DELETE FROM members WHERE id = 60');
  assert.equal((await request('tasks', 'GET', undefined, session)).status, 401);
});
test('new members need a password, can sign in, and can change it', async () => {
  const input = { name: 'New Person', email: 'New.Person@company.test', role: 'Employee' };
  assert.equal((await request('members', 'POST', input, admin)).status, 400);
  const created = await request('members', 'POST', { ...input, password: 'first-passphrase' }, admin);
  assert.ok([200, 201].includes(created.status), created.text);
  assert.ok(!created.text.includes('password_hash'));
  assert.ok((await request('members', 'POST', { ...input, password: 'first-passphrase' }, admin)).status >= 400, 'duplicate email');
  const login = await request('auth/login', 'POST', { email: 'new.person@company.test', password: 'first-passphrase' }, null);
  assert.equal(login.status, 200);
  assert.equal((await request('auth/password', 'POST', { current_password: 'wrong', new_password: 'second-passphrase' }, login.data.token)).status, 400);
  const changed = await request('auth/password', 'POST', { current_password: 'first-passphrase', new_password: 'second-passphrase' }, login.data.token);
  assert.equal(changed.status, 200);
  assert.equal((await request('auth/me', 'GET', undefined, changed.data.token)).data.user.email, 'new.person@company.test');
});
test('repeated wrong passwords are slowed down per account', async () => {
  const attempt = () => request('auth/login', 'POST', { email: 'member51@company.test', password: 'guess' }, null);
  for (let count = 0; count < 8; count++) assert.equal((await attempt()).status, 401);
  assert.equal((await attempt()).status, 429);
});
test('the last administrator cannot be removed and backups omit password hashes', async () => {
  assert.equal((await request('members/50', 'DELETE', undefined, admin)).status, 400);
  assert.equal((await request('workspace/export', 'GET', undefined, employee)).status, 403);
  const backup = await request('workspace/export', 'GET', undefined, admin);
  assert.equal(backup.status, 200);
  assert.ok(backup.data.members.length && !backup.text.includes('password_hash'));
});
test('api answers are never cached and malformed requests are reported clearly', async () => {
  assert.equal((await request('tasks', 'GET', undefined, admin)).headers.get('cache-control'), 'no-store');
  const response = await fetch(`${workspace.base}/api/tasks`, { method: 'POST', headers: { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(response.status, 400);
});
