import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

const workspace = await startWorkspace();
const { request, token, database } = workspace;
const { runReminderCycle } = await import('../../src/server/services/reminder-scheduler.js');
const admin = token(50);
const employee = token(51);
before(async () => {
  await workspace.addMember({ id: 50, role: 'Admin', name: 'Alex Morgan' });
  await workspace.addMember({ id: 51, name: 'Sam Lee' });
  await workspace.addMember({ id: 52, name: 'Kim Park' });
});
after(workspace.stop);

test('an administrator can move any task, and a colleague cannot', async () => {
  const { lastID } = await database.dbRun("INSERT INTO tasks (tenant_id, title, assigned_to, status, task_date) VALUES (1, 'Prepare the quote', 51, 'PENDING', '2026-01-02')");
  const status = async () => (await database.dbGet('SELECT status FROM tasks WHERE id = ?', [lastID])).status;
  await request(`tasks/${lastID}`, 'PATCH', { status: 'DONE' }, token(52));
  assert.equal(await status(), 'PENDING');
  assert.equal((await request(`tasks/${lastID}`, 'PATCH', { status: 'WIP' }, admin)).status, 200);
  assert.equal(await status(), 'WIP');
  assert.equal((await request(`tasks/${lastID}`, 'PATCH', { status: 'DONE' }, employee)).status, 200);
  assert.equal(await status(), 'DONE');
  assert.equal((await request(`tasks/${lastID}`, 'PATCH', { status: 'FINISHED' }, admin)).status, 400);
  assert.equal((await request(`tasks/${lastID}`, 'PATCH', { title: '  ' }, admin)).status, 400);
});

test('a day-before reminder arrives once, for the assignee as well as the administrator', async () => {
  const inHours = (hours: number) => new Date(Date.now() + hours * 3600e3).toISOString();
  const add = (title: string, deadline: string) => database.dbRun("INSERT INTO tasks (tenant_id, title, assigned_to, status, task_date, deadline, notify_email, reminder_days) VALUES (1, ?, 51, 'PENDING', '2026-01-02', ?, 1, 2)", [title, deadline]);
  await add('Due in two days', inHours(48));
  await add('Due an hour sooner', inHours(47));
  await database.tenantStorage.run(1, runReminderCycle);
  const sent = await database.dbAll("SELECT member_id, message FROM notifications WHERE message LIKE 'Task Reminder:%' AND member_id IN (50, 51, 52) ORDER BY member_id");
  assert.deepEqual(sent.map(row => row.member_id), [50, 51]);
  assert.ok(sent.every(row => row.message.includes('Due in two days')));
});

test('signing out clears the session cookie', async () => {
  const response = await request('auth/logout', 'POST', {}, admin);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie') || '', /^token=;/);
});
test('automatic check-out waits for the chosen time without contact', async () => {
  for (const [key, value] of [['wifi_auto_attendance_enabled', 'true'], ['auto_checkout_timeout_minutes', '10']]) await database.dbRun('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
  await workspace.addMember({ id: 910 });
  await database.dbRun("INSERT INTO attendance (member_id, action_type, timestamp) VALUES (910, 'IN', ?)", [new Date().toISOString()]);
  const checkedOut = async () => Boolean(await database.dbGet("SELECT id FROM attendance WHERE member_id = 910 AND action_type = 'OUT'"));
  // Written the way the check-in routes write it, which is not ISO format in SQLite.
  await database.dbRun('INSERT INTO active_sessions (member_id, last_seen, is_wifi) VALUES (910, CURRENT_TIMESTAMP, 1)');
  await database.tenantStorage.run(1, runReminderCycle);
  assert.equal(await checkedOut(), false);
  await database.dbRun("UPDATE active_sessions SET last_seen = datetime('now', '-11 minutes') WHERE member_id = 910");
  await database.tenantStorage.run(1, runReminderCycle);
  assert.equal(await checkedOut(), true);
});
