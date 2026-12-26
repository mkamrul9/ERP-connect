import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCsv } from '../../src/lib/csv.js';

test('CSV preserves commas, quotes, Unicode, and multiline values', () => {
  assert.equal(buildCsv([{ name: 'ঢাকা, "Office"\nTeam' }], [{ key: 'name', label: 'Name' }]), '"Name"\r\n"ঢাকা, ""Office""\nTeam"');
});

test('CSV neutralizes values that could execute as spreadsheet formulas', () => {
  const result = buildCsv([{ value: '=HYPERLINK("example.com")' }, { value: '   +1+1' }], [{ key: 'value', label: 'Value' }]);
  assert.ok(result.includes('"\'=HYPERLINK'));
  assert.ok(result.includes('"\'   +1+1"'));
});
