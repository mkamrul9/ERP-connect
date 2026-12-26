import assert from 'node:assert/strict';
import { test } from 'node:test';
import { obviousLookup, refusedChange, wantsWriting } from '../../src/server/services/assistant/safeguards.js';
import { spokenDates, spokenPeriod, spokenTime } from '../../src/server/services/assistant/spoken-dates.js';

const today = '2026-12-26'; // a Saturday
const cases: [string, string[], boolean?][] = [
  ['call the bank on Monday at 10am', ['2026-12-28']],
  ['send it by Saturday', ['2027-01-02']],
  ['meet tomorrow at 3pm', ['2026-12-27']],
  ['the day after tomorrow', ['2026-12-28']],
  ['in 2 weeks', ['2027-01-09']],
  ['leave on 5 January', ['2027-01-05']],
  ['leave on January 5th, 2028', ['2028-01-05']],
  ['off from 5 to 7 January', ['2027-01-05', '2027-01-07']],
  ['off Dec 29 - 31', ['2026-12-29', '2026-12-31']],
  ['due 2027-02-03', ['2027-02-03']],
  ['31 February', []],
  ['আগামীকাল মিটিং', ['2026-12-27']],
  ['paid 1500 for a taxi', []],
  ['taxi yesterday', ['2026-12-25'], true],
  ['fuel on Monday', ['2026-12-21'], true],
  ['rent on 28 December', ['2025-12-28'], true]
];
for (const [message, expected, past] of cases) test(`“${message}”`, () => assert.deepEqual(spokenDates(message, today, past), expected));

test('months and years are read from the question', () => {
  for (const [message, period] of [['spending this month', '2026-12'], ['spent in November', '2026-11'], ['last month', '2026-11'], ['March 2025 costs', '2025-03'], ['this year', '2026'], ['in 2024', '2024']] as const) assert.equal(spokenPeriod(message, today), period, message);
  assert.equal(spokenPeriod('spent in November', '2026-02-10'), '2025-11');
});
test('times are read exactly as written', () => {
  for (const [message, time] of [['tomorrow at 10', '10:00'], ['3pm', '15:00'], ['at 3', '15:00'], ['at 9.30am', '09:30'], ['12 am', '00:00'], ['at 12:15 pm', '12:15'], ['15:30', '15:30'], ['at 08:00', '08:00'], ['at noon', '12:00'], ['5 o’clock', '17:00'], ['সকাল ১০টায়', '10:00'], ['বিকাল ৪টায়', '16:00'], ['by Thursday', null], ['expense of 1500', null], ['on 5 January', null]] as const) assert.equal(spokenTime(message), time, message);
});
test('clear questions go straight to the right records', () => {
  for (const [message, expected] of [['Who still owes us money?', 'list_invoices'], ['Which invoices are overdue?', 'list_invoices'], ['Which tasks are overdue?', 'list_tasks'], ['What needs my attention today?', 'today_summary'], ['এই মাসে আমাদের মোট খরচ কত?', 'expense_report'], ['When is my next meeting?', 'list_meetings'], ['Remind me to call the bank tomorrow at 10', null], ['Write a payment reminder for an unpaid invoice', null], ['How can I reduce our expenses?', null], ['Hello, what can you do?', null]] as const) assert.equal(obviousLookup(message, true), expected, message);
  assert.equal(obviousLookup('What did we spend this month?', false), null);
  assert.ok(wantsWriting('Draft an email') && !wantsWriting('Who has the MacBook?'));
  assert.ok(refusedChange('Please cancel the meeting') && !refusedChange('Update me on tasks'));
});
