import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

const workspace = await startWorkspace({ DEMO_MODE: 'false' });
const { request, database } = workspace;
after(workspace.stop);

test('a real installation starts empty and is set up once by its first administrator', async () => {
  assert.equal(Number((await database.dbGet('SELECT COUNT(*) AS c FROM members')).c), 0);
  assert.deepEqual((await request('setup/status', 'GET', undefined, null)).data, { needs_setup: true, demo: false, company_name: 'My workspace' });
  const input = { company_name: 'Harbor Works', currency: 'USD', timezone: 'America/New_York', name: 'Alex Morgan', email: 'alex@harbor.test', password: 'a-long-passphrase' };
  assert.equal((await request('setup', 'POST', { ...input, password: 'short' }, null)).status, 400);
  assert.equal((await request('setup', 'POST', { ...input, timezone: 'Mars/Base' }, null)).status, 400);
  const created = await request('setup', 'POST', input, null);
  assert.equal(created.status, 201, created.text);
  assert.equal((await request('setup', 'POST', { ...input, email: 'other@harbor.test' }, null)).status, 409);
  const me = await request('auth/me', 'GET', undefined, created.data.token);
  assert.equal(me.data.user.role, 'Admin');
  assert.equal(me.data.workspace.company_name, 'Harbor Works');
  assert.equal(me.data.workspace.currency, 'USD');
  assert.equal((await request('workspace', 'PUT', { currency: 'nope' }, created.data.token)).status, 400);
  assert.equal((await request('workspace', 'PUT', { currency: 'EUR', default_tax_rate: '20' }, created.data.token)).data.currency, 'EUR');
});
