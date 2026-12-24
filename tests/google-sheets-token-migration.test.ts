import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decideTokenMigration } from '../supabase/functions/_shared/googleSheetsTokenMigration.ts';

const worker = readFileSync(new URL('../supabase/functions/google-sheets-token-migrate/index.ts', import.meta.url), 'utf8');

test('existing connected secure connection is skipped and never overwritten', () => {
  assert.equal(decideTokenMigration(null, 'connected'), 'skip_existing_secure_connection');
  assert.match(worker, /status, error_code\)\s+values \(\$\{row\.user_id\}, \$\{row\.updated_at\}, 'skipped', 'secure_connection_exists'\)/);
  assert.match(worker, /if \(decision === 'skip_existing_secure_connection'\)/);
});

test('completed records are idempotent across retries and concurrent workers', () => {
  assert.equal(decideTokenMigration('migrated', null), 'already_processed');
  assert.equal(decideTokenMigration('skipped', 'connected'), 'already_processed');
  assert.match(worker, /createTransaction\('google_sheets_token_migration', \{ isolation_level: 'serializable' \}\)/);
  assert.match(worker, /pg_advisory_xact_lock/);
  assert.match(worker, /for update/);
});

test('failed prior record remains retryable when no secure connection exists', () => {
  assert.equal(decideTokenMigration('failed', null), 'migrate');
});

test('migration cursor is encrypted and response never exposes a raw user UUID cursor', () => {
  assert.match(worker, /openMigrationCursor\(payload\.cursor, config\.tokenKey\)/);
  assert.match(worker, /sealMigrationCursor\(\{ updatedAt: last\.updated_at, userId: last\.user_id \}, config\.tokenKey\)/);
  assert.doesNotMatch(worker, /nextCursor = last \? \{ updatedAt: last\.updated_at, userId: last\.user_id \}/);
});
