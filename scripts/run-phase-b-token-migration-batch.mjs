#!/usr/bin/env node
/*
 * Phase B one-time operator harness.
 *
 * Uses a dedicated test account and the existing migration secret to call the
 * deployed worker for exactly one bounded row.  Credentials, JWTs, the
 * migration secret, token values, user IDs, and opaque cursors never leave
 * this process or appear in output.  It is not bundled or deployed.
 */
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { execFileSync } from 'node:child_process';

const projectUrl = 'https://nlomzcogrzaejbwnhmjx.supabase.co';
const publishableKey = 'sb_publishable_uuEEz0Pmx_1t9Z7_VHHJeQ_vgF5LHm2';
const keychainService = 'SpendDesk Phase B Migration Secret 2026-11-19';
const keychainAccount = 'spenddesk-production-operator';

const prompt = createInterface({ input, output, terminal: true });

const hidden = (label) => new Promise((resolve, reject) => {
  output.write(label);
  const wasRaw = input.isRaw;
  input.setRawMode?.(true);
  input.resume();
  let value = '';
  const onData = (chunk) => {
    const key = chunk.toString('utf8');
    if (key === '\r' || key === '\n') {
      input.off('data', onData);
      input.setRawMode?.(Boolean(wasRaw));
      output.write('\n');
      resolve(value);
    } else if (key === '\u0003') {
      input.off('data', onData);
      input.setRawMode?.(Boolean(wasRaw));
      reject(new Error('cancelled'));
    } else if (key === '\u007f' || key === '\b') {
      value = value.slice(0, -1);
    } else if (!key.startsWith('\u001b')) {
      value += key;
    }
  };
  input.on('data', onData);
});

const fail = (message) => {
  console.error(`Phase B migration batch: FAIL — ${message}`);
  process.exitCode = 1;
};

try {
  console.log('Phase B migration operator — one bounded row only. No secret values are displayed.');
  const email = (await prompt.question('Dedicated test-user email: ')).trim();
  let password = await hidden('Dedicated test-user password (hidden): ');
  let migrationKey = '';
  try {
    migrationKey = execFileSync('/usr/bin/security', [
      'find-generic-password', '-s', keychainService, '-a', keychainAccount, '-w',
    ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error('the dedicated local migration-secret Keychain entry is unavailable');
  }
  if (!email || !password || !migrationKey) throw new Error('required input was empty');

  const signIn = await fetch(`${projectUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  password = '';
  let session = await signIn.json().catch(() => null);
  if (!signIn.ok || typeof session?.access_token !== 'string') throw new Error('dedicated test-user authentication failed');
  let accessToken = session.access_token;
  session = null;

  const response = await fetch(`${projectUrl}/functions/v1/google-sheets-token-migrate`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Google-Sheets-Migration-Key': migrationKey,
    },
    body: JSON.stringify({ limit: 1 }),
  });
  migrationKey = '';
  accessToken = '';
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result.complete !== 'boolean') {
    throw new Error('worker rejected the bounded batch');
  }

  const fields = ['inspected', 'migrated', 'skipped', 'alreadyProcessed', 'failed'];
  if (fields.some((field) => !Number.isInteger(result[field]) || result[field] < 0)) {
    throw new Error('worker returned an invalid aggregate response');
  }
  if (result.inspected > 1 || result.failed !== 0) throw new Error('safety gate rejected the batch result');

  console.log(`Phase B migration batch: PASS — inspected=${result.inspected}, migrated=${result.migrated}, skipped=${result.skipped}, alreadyProcessed=${result.alreadyProcessed}, failed=${result.failed}, complete=${result.complete}`);
} catch (error) {
  fail(error instanceof Error && error.message === 'cancelled' ? 'cancelled without a request' : 'no batch result was accepted');
} finally {
  prompt.close();
}
