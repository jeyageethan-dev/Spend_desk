import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Task 9C local isolation takes precedence over stored production configuration', () => {
  const supabase = source('../src/lib/supabase.ts');
  const localEnv = source('../.env.local');
  assert.match(localEnv, /^VITE_LOCAL_ISOLATION=true$/m);
  assert.match(localEnv, /^VITE_SUPABASE_URL=http:\/\/127\.0\.0\.1:54321$/m);
  assert.match(supabase, /if \(isLocalIsolation\(\)\)/);
  assert.match(supabase, /LOCAL_ISOLATION_URL/);
});
