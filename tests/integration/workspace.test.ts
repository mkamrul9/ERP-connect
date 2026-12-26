import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

const workspace = await startWorkspace();
const { dbAll, dbGet, dbRun, tenantStorage, closeDB, initDB } = workspace.database;
const { request, token } = workspace;
before(async () => {
  await workspace.addMember({ id: 101, tenant_id: 101, role: 'Admin' });
  await workspace.addMember({ id: 111, tenant_id: 101, role: 'Employee' });
  await workspace.addMember({ id: 202, tenant_id: 202, role: 'Admin' });
});
after(workspace.stop);
test('customer records persist, validate input, enforce tenant access, and archive/restore', async () => {
  const input = {
    company: 'Verification Company',
    contact: 'Test Contact',
    email: 'test@example.com',
    phone: '',
    status: 'Lead',
    value: 500
  };
  const created = await request('customers', 'POST', input);
  assert.equal(created.status, 201);
  assert.equal(created.data.company, input.company);
  const id = created.data.id;
  const stored = await tenantStorage.run(101, () => dbGet('SELECT * FROM customers WHERE id = ?', [id]));
  assert.equal(stored.value, 500);
  assert.equal(stored.tenant_id, 101);
  assert.equal((await request('customers', 'POST', {
    ...input,
    value: -1
  })).status, 400);
  assert.equal((await request('customers', 'POST', {
    ...input,
    status: 'Invalid'
  })).status, 400);
  assert.equal((await request('customers', 'POST', input, token(111))).status, 403);
  assert.equal((await request('customers', 'GET', undefined, token(202))).data.length, 0);
  assert.equal((await request(`customers/${id}`, 'PATCH', input, token(202))).status, 404);
  const updated = await request(`customers/${id}`, 'PATCH', {
    ...input,
    status: 'Active',
    value: 900
  });
  assert.equal(updated.data.status, 'Active');
  assert.equal((await request(`customers/${id}`, 'DELETE')).status, 200);
  assert.equal((await request('customers')).data.length, 0);
  assert.equal((await request(`customers/${id}/restore`, 'POST')).status, 200);
  assert.equal((await request('customers')).data[0].value, 900);
});
test('assets persist assignments and condition with role protection', async () => {
  const asset = {
    item: 'Verification laptop',
    category: 'Laptop',
    assigned_to: 'Test team',
    status: 'In use',
    condition: 'Good'
  };
  const response = await request('assets', 'POST', asset);
  assert.equal(response.status, 201);
  const saved = (await request('assets')).data[0];
  assert.equal(saved.assigned_to, 'Test team');
  assert.equal(saved.condition, 'Good');
  assert.equal((await request('assets', 'GET', undefined, token(111))).status, 403);
});
test('workflow rules start off, can be switched on, and reject unsupported actions', async () => {
  const rule = {
    name: 'Verification workflow',
    trigger_event: 'TASK_CREATED',
    action_type: 'LOG_EVENT',
    action_payload: 'A test note'
  };
  const created = await request('automations', 'POST', rule);
  assert.equal(created.status, 201);
  assert.equal(created.data.is_active, 0);
  const listed = await request('automations');
  assert.ok(Array.isArray(listed.data));
  assert.equal(listed.data[0].action_payload, rule.action_payload);
  assert.equal((await request(`automations/${created.data.id}`, 'PATCH', { is_active: 1 })).data.is_active, 1);
  assert.equal((await request(`automations/${created.data.id}`, 'PATCH', { action_type: 'DELETE_EVERYTHING' })).status, 400);
});
test('joined tenant queries qualify the root column and preserve placeholder order', async () => {
  await dbRun('CREATE TABLE verification_owners (id INTEGER PRIMARY KEY, tenant_id INTEGER, name TEXT)');
  await dbRun('CREATE TABLE verification_values (id INTEGER PRIMARY KEY, tenant_id INTEGER, owner_id INTEGER, amount REAL)');
  await dbRun("INSERT INTO verification_owners (id, tenant_id, name) VALUES (1, 101, 'Owner A'), (2, 202, 'Owner B')");
  await dbRun('INSERT INTO verification_values (id, tenant_id, owner_id, amount) VALUES (1, 101, 1, 25), (2, 202, 2, 50)');
  const rows = await tenantStorage.run(101, () => dbAll('SELECT v.id, o.name FROM verification_values v LEFT JOIN verification_owners o ON v.owner_id = o.id AND o.name != ? WHERE v.amount > ? ORDER BY v.id', ['excluded', 0]));
  assert.deepEqual(rows, [{
    id: 1,
    name: 'Owner A'
  }]);
});
test('invalid sessions return 401 and employee access to admin records stays forbidden', async () => {
  assert.equal((await request('customers', 'GET', undefined, 'invalid-token')).status, 401);
  assert.equal((await request('automations', 'GET', undefined, token(111))).status, 403);
});

test('shared settings remain readable inside a tenant request', async () => {
  const setting = await tenantStorage.run(101, () => dbGet('SELECT value FROM settings WHERE key = ?', ['office_wifi_name']));
  assert.ok(setting?.value);
});

test('fresh workspace schema supports all core list endpoints', async () => {
  for (const route of ['members', 'tasks?date=2026-10-18', 'attendance?date=2026-10-18', 'leaves', 'expenses?month=2026-10', 'credentials', 'meetings', 'tenders', 'automations']) {
    const result = await request(route, 'GET', undefined, token(1));
    assert.equal(result.status, 200, route);
    assert.ok(Array.isArray(result.data), route);
  }
});

test('record search respects tenant and employee assignment boundaries', async () => {
  await tenantStorage.run(101, () => dbRun('INSERT INTO tasks (title, task_date, assigned_to, status) VALUES (?, ?, ?, ?)', ['Searchscope own task', '2026-10-18', 111, 'PENDING']));
  await tenantStorage.run(101, () => dbRun('INSERT INTO tasks (title, task_date, assigned_to, status) VALUES (?, ?, ?, ?)', ['Searchscope other employee', '2026-10-18', 2, 'PENDING']));
  await tenantStorage.run(202, () => dbRun('INSERT INTO tasks (title, task_date, assigned_to, status) VALUES (?, ?, ?, ?)', ['Searchscope other tenant', '2026-10-18', 1, 'PENDING']));
  const admin = await request('search?q=Searchscope');
  assert.equal(admin.status, 200); assert.equal(admin.data.length, 2);
  assert.ok(admin.data.every((result: { title: string }) => !result.title.includes('other tenant')));
  const employee = await request('search?q=Searchscope', 'GET', undefined, token(111));
  assert.deepEqual(employee.data.map((result: { title: string }) => result.title), ['Searchscope own task']);
  assert.ok(employee.data[0].href.includes('record='));
});

test('expenses accept custom departments and payment methods and reject invalid amounts', async () => {
  const created = await request('expenses', 'POST', { amount: 42.5, company_name: 'Main office', expense_head: 'Office supplies', payment_method: 'Card', expense_date: '2026-10-18' });
  assert.equal(created.status, 201); assert.equal(created.data.company_name, 'Main office'); assert.equal(created.data.payment_method, 'Card');
  assert.equal((await request('expenses', 'POST', { amount: -1 })).status, 400);
  const edited = await request(`expenses/${created.data.id}`, 'PATCH', { company_name: '' });
  assert.equal(edited.data.company_name, '');
});

test('startup preserves configured credentials and normalizes imported task statuses', async () => {
  await dbRun('UPDATE members SET password_hash = ?, name = ? WHERE email = ?', ['existing-password-hash', 'Configured administrator', 'admin@erp.com']);
  await dbRun('INSERT INTO tasks (title, task_date, status) VALUES (?, ?, ?)', ['Imported task', '2026-10-18', 'In Progress']);
  await closeDB();
  await initDB();
  const member = await dbGet('SELECT name, password_hash FROM members WHERE email = ?', ['admin@erp.com']);
  assert.equal(member.password_hash, 'existing-password-hash');
  assert.equal(member.name, 'Configured administrator');
  assert.equal((await dbGet('SELECT status FROM tasks WHERE title = ?', ['Imported task'])).status, 'WIP');
});
