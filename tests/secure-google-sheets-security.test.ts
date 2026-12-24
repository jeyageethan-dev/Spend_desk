import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('browser source has no direct refresh-token table access or local token persistence', () => {
  const browserSources = [
    read('src/lib/supabase.ts'),
    read('src/lib/workspaceAuth.ts'),
    read('src/lib/sheetsApi.ts'),
    read('src/lib/sheetsToken.ts'),
  ].join('\n');
  assert.doesNotMatch(browserSources, /\.from\(['"]google_refresh_tokens['"]\)/);
  assert.doesNotMatch(browserSources, /localStorage\.setItem\(['"](?:spenddesk_google_token|money_tracker_access_token)/);
  assert.doesNotMatch(browserSources, /provider_refresh_token/);
});

test('secure migration denies browser roles while retaining legacy rows for rollback', () => {
  const migration = read('supabase/migrations/20261119090100_lock_down_legacy_google_refresh_tokens.sql');
  assert.match(migration, /drop policy if exists "Users can read their own google refresh token"/);
  assert.match(migration, /revoke all on table public\.google_refresh_tokens from public, anon, authenticated/);
  assert.doesNotMatch(migration, /delete from public\.google_refresh_tokens/i);
});

test('legacy token migration worker is secret-gated, resumable, and never returns token material', () => {
  const worker = read('supabase/functions/google-sheets-token-migrate/index.ts');
  assert.match(worker, /X-Google-Sheets-Migration-Key/);
  assert.match(worker, /openMigrationCursor/);
  assert.match(worker, /sealMigrationCursor/);
  assert.match(worker, /order\('updated_at'/);
  assert.match(worker, /nextCursor/);
  assert.match(worker, /complete:/);
  assert.doesNotMatch(worker, /return json\([^\n]*refresh_token/);
});

test('Telegram SECURITY DEFINER helper cannot be called directly by browser roles', () => {
  const migration = read('supabase/migrations/20261119100100_harden_telegram_trigger_function.sql');
  assert.match(migration, /revoke all on function public\.enforce_telegram_token_limits\(\) from public, anon, authenticated/);
  assert.match(migration, /set search_path = pg_catalog, public/);
  assert.doesNotMatch(migration, /drop trigger/i);
});

test('secure OAuth uses authorization-code state, PKCE and encrypted private storage', () => {
  const oauth = read('supabase/functions/google-sheets-oauth/index.ts');
  const shared = read('supabase/functions/_shared/googleSheetsSecure.ts');
  assert.match(oauth, /code_challenge_method', 'S256'/);
  assert.match(oauth, /state_hash/);
  assert.match(oauth, /refresh_token_ciphertext/);
  assert.match(oauth, /functions\/v1\/google-sheets-oauth\/callback/);
  assert.match(oauth, /redirectUri\(config\.supabaseUrl\)/);
  assert.doesNotMatch(oauth, /redirectUri\(config\.appOrigin\)/);
  assert.match(shared, /AES-GCM/);
  assert.match(shared, /auth\.getUser\(\)/);
  assert.match(shared, /GOOGLE_SHEETS_OAUTH_CLIENT_SECRET'\) \|\| Deno\.env\.get\('GOOGLE_CLIENT_SECRET/);
});

test('private OAuth tables use a server-only database connection, never PostgREST', () => {
  const oauth = read('supabase/functions/google-sheets-oauth/index.ts');
  const shared = read('supabase/functions/_shared/googleSheetsSecure.ts');
  const worker = read('supabase/functions/google-sheets-token-migrate/index.ts');
  assert.match(shared, /SUPABASE_DB_URL/);
  assert.match(shared, /jsr:@db\/postgres/);
  assert.match(shared, /withSecureDatabase/);
  assert.doesNotMatch(oauth, /privateDb\(/);
  assert.doesNotMatch(worker, /privateDb\(/);
  assert.match(oauth, /update private\.google_sheets_oauth_states set used_at/);
});

test('the Google callback remains safe when gateway JWT verification is disabled', () => {
  const oauth = read('supabase/functions/google-sheets-oauth/index.ts');
  assert.match(oauth, /const user = await verifiedUser\(request, config\)/);
  assert.match(oauth, /if \(!user\) return json\(\{ error: 'unauthorized' \}, 401\)/);
  assert.match(oauth, /state_hash/);
  assert.match(oauth, /used_at is null/);
  assert.match(oauth, /code_verifier/);
});

test('OAuth callback logs only fixed redacted diagnostic stages', () => {
  const oauth = read('supabase/functions/google-sheets-oauth/index.ts');
  assert.match(oauth, /google_sheets_oauth_callback:\$\{stage\}/);
  for (const stage of ['state_unavailable', 'cancelled', 'state_decrypt_failed', 'token_exchange_failed', 'token_persist_failed']) assert.match(oauth, new RegExp(`callbackEvent\\('${stage}'\\)`));
  assert.doesNotMatch(oauth, /console\.(?:log|warn|error)\([^\n]*(?:tokenSet|code!|verifier|state|user_id)/);
});

test('secure Sheets proxy does not return an access token', () => {
  const proxy = read('supabase/functions/google-sheets-api/index.ts');
  assert.match(proxy, /allowedGoogleUrl/);
  assert.match(proxy, /Authorization: `Bearer \$\{access\.token\}`/);
  assert.doesNotMatch(proxy, /access_token:/);
});

test('production release flag defaults safe and requires an explicit repository variable', () => {
  const workflow = read('.github/workflows/deploy.yml');
  assert.match(workflow, /VITE_ENABLE_SECURE_GOOGLE_SHEETS: \$\{\{ vars\.VITE_ENABLE_SECURE_GOOGLE_SHEETS \|\| 'false' \}\}/);
  assert.doesNotMatch(workflow, /VITE_ENABLE_SECURE_GOOGLE_SHEETS:\s*true/);
});
