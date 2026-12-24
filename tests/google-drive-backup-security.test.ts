import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Google Drive backup is disabled by default and keeps tokens in private server storage', () => {
  const env = read('.env.example');
  const migration = read('supabase/migrations/20261119100000_create_google_drive_backup_system.sql');
  const client = read('src/lib/googleDriveBackup.ts');
  assert.match(env, /VITE_ENABLE_GOOGLE_DRIVE_BACKUP=false/);
  assert.match(migration, /create table if not exists private\.google_drive_backup_connections/);
  assert.match(migration, /revoke all on all tables in schema private from public, anon, authenticated/);
  assert.match(migration, /force row level security/);
  assert.doesNotMatch(client, /localStorage/);
});

test('Drive OAuth is distinct, PKCE-protected, and requests minimum file scope', () => {
  const oauth = read('supabase/functions/google-drive-backup-oauth/index.ts');
  assert.match(oauth, /auth\/drive\.file/);
  assert.match(oauth, /code_challenge_method: 'S256'/);
  assert.match(oauth, /state_hash/);
  assert.match(oauth, /refresh_token_ciphertext/);
  assert.match(oauth, /settings\.supabaseUrl\.replace/);
  assert.doesNotMatch(oauth, /\$\{settings\.appOrigin\}\$\{callbackPath\}/);
  assert.doesNotMatch(oauth, /googleSheetsSecure/);
});

test('Drive backups encrypt payloads, enforce owner lookup, and guard scheduled dispatch', () => {
  const fn = read('supabase/functions/google-drive-backups/index.ts');
  assert.match(fn, /AES-GCM/);
  assert.match(fn, /eq\('user_id', user\.id\)/);
  assert.match(fn, /ciphertext_sha256/);
  assert.match(fn, /pre_restore/);
  assert.match(fn, /GOOGLE_DRIVE_BACKUP_SCHEDULER_SECRET/);
  assert.doesNotMatch(fn, /console\.log/);
});
