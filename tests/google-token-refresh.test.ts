import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readGoogleTokenRefresh } from '../supabase/functions/_shared/googleTokenRefresh.ts';

test('refresh keeps access when Google rate-limits or temporarily fails', async () => {
  for (const response of [
    Response.json({ error: 'rate_limit_exceeded' }, { status: 429 }),
    Response.json({ error: 'temporarily_unavailable' }, { status: 503 }),
    new Response('temporary proxy error', { status: 502 }),
    Response.json({ error: 'invalid_client' }, { status: 401 }),
    Response.json({}),
  ]) {
    assert.deepEqual(await readGoogleTokenRefresh(response), { error: 'token_unavailable' });
  }
});

test('refresh requests reconnection only for an invalid grant', async () => {
  assert.deepEqual(
    await readGoogleTokenRefresh(Response.json({ error: 'invalid_grant' }, { status: 400 })),
    { error: 'reconnect_required' },
  );
});

test('refresh recovers when Google issues a new access token', async () => {
  const transient = Response.json({ error: 'temporarily_unavailable' }, { status: 503 });
  assert.deepEqual(await readGoogleTokenRefresh(transient), { error: 'token_unavailable' });
  assert.deepEqual(
    await readGoogleTokenRefresh(Response.json({ access_token: 'synthetic-access-token' })),
    { token: 'synthetic-access-token' },
  );
});
