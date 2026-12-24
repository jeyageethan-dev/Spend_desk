import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retrySheetsDelivery } from '../src/html-runtime/stage-sheets-retry';

test('Sheets recovers from a reported provider failure on the same revision', async () => {
  const delays: number[] = [];
  const results = ['retry_required', 'synced'];
  const status = await retrySheetsDelivery({
    isCurrent: () => true,
    send: async () => results.shift()!,
    wait: async delay => { delays.push(delay); },
  });
  assert.equal(status, 'synced');
  assert.deepEqual(delays, [1500, 5000]);
  assert.deepEqual(results, []);
});

test('Sheets stops after two unconfirmed transport attempts', async () => {
  let attempts = 0;
  const status = await retrySheetsDelivery({
    isCurrent: () => true,
    send: async () => { attempts++; throw new Error('transport failed'); },
    wait: async () => {},
  });
  assert.equal(status, undefined);
  assert.equal(attempts, 2);
});

test('Sheets skips an obsolete revision and discards an in-flight result after sign-out', async () => {
  let current = true;
  let sends = 0;
  const status = await retrySheetsDelivery({
    isCurrent: () => current,
    send: async () => { sends++; return 'synced'; },
    wait: async () => { current = false; },
  });
  assert.equal(status, undefined);
  assert.equal(sends, 0);
  current = true;
  assert.equal(await retrySheetsDelivery({
    isCurrent: () => current,
    send: async () => { current = false; return 'synced'; },
    wait: async () => {},
  }), undefined);
});

test('Sheets treats an already synced revision and a review response as terminal', async () => {
  for (const terminal of ['already_synced', 'review']) {
    let attempts = 0;
    assert.equal(await retrySheetsDelivery({
      isCurrent: () => true,
      send: async () => { attempts++; return terminal; },
      wait: async () => {},
    }), terminal);
    assert.equal(attempts, 1);
  }
});
