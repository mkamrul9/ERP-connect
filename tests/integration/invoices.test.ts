import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startWorkspace } from '../support/workspace.js';

const workspace = await startWorkspace();
const { request, token, database } = workspace;
const admin = token(50);
before(async () => {
  await workspace.addMember({ id: 50, role: 'Admin' });
  await workspace.addMember({ id: 51 });
});
after(workspace.stop);
const invoice = { customer_name: 'Meridian', issue_date: '2026-10-01', due_date: '2026-10-31', items: [{ description: 'Consulting', quantity: 3, unit_price: 33.33 }], discount: 10, tax_rate: 7.5 };
const settled = async <T,>(read: () => Promise<T>, done: (value: T) => boolean) => {
  for (let attempt = 0; attempt < 50; attempt++) {
    const value = await read();
    if (done(value)) return value;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('The expected change did not happen.');
};

test('totals are calculated by the server and numbering is continuous', async () => {
  const first = await request('invoices', 'POST', { ...invoice, total: 1 }, admin);
  assert.equal(first.status, 201, first.text);
  assert.equal(first.data.number, 'INV-0001');
  assert.equal(first.data.subtotal, 99.99);
  assert.equal(first.data.tax_amount, 6.75);
  assert.equal(first.data.total, 96.74);
  const batch = await Promise.all([1, 2, 3].map(() => request('invoices', 'POST', invoice, admin)));
  assert.deepEqual(batch.map(item => item.data.number).sort(), ['INV-0002', 'INV-0003', 'INV-0004']);
  assert.equal((await request('invoices', 'POST', { ...invoice, items: [] }, admin)).status, 400);
  assert.equal((await request('invoices', 'POST', { ...invoice, due_date: '2026-09-01' }, admin)).status, 400);
  assert.equal((await request('invoices', 'GET', undefined, token(51))).status, 403);
});
test('payments settle an invoice, cannot exceed it, and run the paid workflow', async () => {
  await request('automations', 'POST', { name: 'Say thanks', trigger_event: 'INVOICE_PAID', action_type: 'CREATE_TASK', action_payload: 'Thank {person} for {title}', is_active: 1 }, admin);
  const { data } = await request('invoices', 'POST', { ...invoice, status: 'SENT' }, admin);
  assert.equal((await request(`invoices/${data.id}/payments`, 'POST', { amount: 500 }, admin)).status, 400);
  const part = await request(`invoices/${data.id}/payments`, 'POST', { amount: 50, paid_on: '2026-10-10' }, admin);
  assert.equal(part.data.amount_paid, 50);
  assert.equal(part.data.status, 'SENT');
  const paid = await request(`invoices/${data.id}/payments`, 'POST', { amount: 46.74, paid_on: '2026-10-12' }, admin);
  assert.equal(paid.data.status, 'PAID');
  const task: any = await settled(() => database.dbGet('SELECT title FROM tasks WHERE title LIKE ?', ['Thank%']), Boolean);
  assert.equal(task.title, `Thank Meridian for ${data.number}`);
  const [entry] = await settled(async () => (await request('automations/activity', 'GET', undefined, admin)).data, rows => rows.length > 0);
  assert.equal(entry.status, 'SUCCESS');
  assert.equal((await request(`invoices/${data.id}`, 'DELETE', undefined, admin)).status, 400);
  const reopened = await request(`invoices/${data.id}/payments/${paid.data.payments[1].id}`, 'DELETE', undefined, admin);
  assert.equal(reopened.data.status, 'SENT');
});
test('quotes become draft invoices', async () => {
  const quote = await request('invoices', 'POST', { ...invoice, kind: 'QUOTE', status: 'SENT' }, admin);
  assert.equal(quote.data.number, 'QUO-0001');
  const converted = await request(`invoices/${quote.data.id}/convert`, 'POST', {}, admin);
  assert.equal(converted.status, 201, converted.text);
  assert.equal(converted.data.kind, 'INVOICE');
  assert.equal(converted.data.total, quote.data.total);
  assert.equal((await request(`invoices/${quote.data.id}`, 'GET', undefined, admin)).data.status, 'ACCEPTED');
});
test('a failing workflow is recorded and never blocks the original change', async () => {
  await request('automations', 'POST', { name: 'Email us', trigger_event: 'CUSTOMER_ADDED', action_type: 'SEND_EMAIL', is_active: 1 }, admin);
  assert.equal((await request('customers', 'POST', { company: 'Northwind', status: 'Lead', value: 0 }, admin)).status, 201);
  const rows = await settled(async () => (await request('automations/activity', 'GET', undefined, admin)).data, list => list.some((row: any) => row.rule_name === 'Email us'));
  assert.equal(rows.find((row: any) => row.rule_name === 'Email us').status, 'FAILED');
});
