import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { balanceDue, invoiceState, invoiceTotals } from '../../src/shared/invoices.js';
import { formatMoney, isWeekendDay, setWorkspaceLocale, withWorkspaceOffset, workspaceDate, workspaceDefaults } from '../../src/shared/workspace.js';

afterEach(() => setWorkspaceLocale(workspaceDefaults));
test('wall-clock times follow the company time zone, including daylight saving', () => {
  assert.equal(withWorkspaceOffset('2026-10-18T09:00'), '2026-10-18T09:00:00+06:00');
  setWorkspaceLocale({ timezone: 'America/New_York' });
  assert.equal(withWorkspaceOffset('2026-01-15 09:00'), '2026-01-15T09:00:00-05:00');
  assert.equal(withWorkspaceOffset('2026-07-15T09:00:00'), '2026-07-15T09:00:00-04:00');
  assert.equal(withWorkspaceOffset('2026-03-08T01:30'), '2026-03-08T01:30:00-05:00');
  assert.equal(withWorkspaceOffset('2026-03-08T04:00'), '2026-03-08T04:00:00-04:00');
  assert.equal(withWorkspaceOffset('2026-07-15T09:00:00Z'), '2026-07-15T09:00:00Z');
  assert.equal(workspaceDate(new Date('2026-07-15T02:00:00Z')), '2026-07-14');
});
test('money and weekends use the company settings', () => {
  setWorkspaceLocale({ currency: 'USD', weekend_days: '6,0' });
  assert.equal(formatMoney(1234.5), '$1,234.50');
  assert.equal(formatMoney(1200), '$1,200');
  assert.deepEqual([0, 5, 6].map(isWeekendDay), [true, false, true]);
});
test('invoice arithmetic avoids floating-point drift', () => {
  assert.deepEqual(invoiceTotals([{ description: 'a', quantity: 3, unit_price: 0.1 }], 0, 0), { subtotal: 0.3, discount: 0, tax_amount: 0, total: 0.3 });
  assert.equal(invoiceTotals([{ description: 'a', quantity: 1, unit_price: 10 }], 50, 20).total, 0);
  assert.equal(balanceDue({ total: 0.3, amount_paid: 0.1 }), 0.2);
  assert.equal(invoiceState({ kind: 'INVOICE', status: 'SENT', due_date: '2026-10-01', total: 5, amount_paid: 1 }, '2026-10-02'), 'OVERDUE');
});
