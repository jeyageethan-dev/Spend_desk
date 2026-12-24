import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const harness = readFileSync(new URL('../scripts/phase-a-sheets-smoke-harness.js', import.meta.url), 'utf8');

test('Phase A harness retains dedicated-user credentials only in memory and suppresses secrets', () => {
  assert.match(harness, /let userOne = null/);
  assert.match(harness, /let userTwo = null/);
  assert.doesNotMatch(harness, /localStorage|sessionStorage|console\.(log|error|warn)/);
  assert.match(harness, /Google response body intentionally suppressed/);
  assert.match(harness, /identifier and Google response body intentionally suppressed/);
});

test('Phase A harness limits tests to secure Sheets functions and dedicated-user isolation', () => {
  assert.match(harness, /google-sheets-oauth/);
  assert.match(harness, /google-sheets-api/);
  assert.doesNotMatch(harness, /google-sheets-token-migrate/);
  assert.match(harness, /Test User 2 could not use Test User 1 connection/);
  assert.match(harness, /window\.confirm\('Disconnect Google Sheets for Test User 1 only/);
});

test('Phase A harness detects a closed OAuth popup instead of polling forever', () => {
  assert.match(harness, /popup\.closed/);
  assert.match(harness, /callback ended without a server-side connection/);
});
