import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getLocalDateString, getPresetRange } from '../src/lib/calculations';

test('local calendar dates never shift through UTC serialization', () => {
  // Midnight is the failure boundary for users east of UTC: ISO serialization
  // can represent the prior calendar day even though the ledger is local-day based.
  const localMidnight = new Date(2026, 10, 22, 0, 5);
  assert.equal(getLocalDateString(localMidnight), '2026-11-22');

  const week = getPresetRange('week', localMidnight);
  assert.deepEqual(week, { startDate: '2026-11-16', endDate: '2026-11-22' });
});

test('record and lending screens use the shared local calendar contract', () => {
  const transactionTable = readFileSync(new URL('../src/components/TransactionTable.tsx', import.meta.url), 'utf8');
  const lending = readFileSync(new URL('../src/components/LendBorrowView.tsx', import.meta.url), 'utf8');

  assert.match(transactionTable, /getPresetRange\(preset\)/);
  assert.match(transactionTable, /getLocalDateString\(yesterday\)/);
  assert.match(lending, /useState\(\(\) => getLocalDateString\(\)\)/);
  assert.doesNotMatch(transactionTable, /toISOString\(\)\.split\('T'\)\[0\]/);
});
