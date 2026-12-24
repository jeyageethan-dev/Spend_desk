import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('Sheets CORS derives an origin without the GitHub Pages path', () => {
  const shared = read('supabase/functions/_shared/googleSheetsSecure.ts');
  assert.match(shared, /new URL\(appOrigin\)\.origin/);
  assert.doesNotMatch(shared, /'Access-Control-Allow-Origin': Deno\.env\.get\('APP_ORIGIN'\)/);
});

test('Sheets OAuth and API functions answer browser OPTIONS preflight with shared CORS headers', () => {
  const oauth = read('supabase/functions/google-sheets-oauth/index.ts');
  const api = read('supabase/functions/google-sheets-api/index.ts');
  assert.match(oauth, /request\.method === 'OPTIONS'.*headers: corsHeaders/);
  assert.match(api, /request\.method === 'OPTIONS'.*headers: corsHeaders/);
});
