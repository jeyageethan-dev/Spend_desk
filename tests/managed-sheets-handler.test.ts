import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { QA_EMAIL, QA_ID, QA_ORIGIN } from '../supabase/functions/spenddesk-qa-integrations/shared/qaGoogleOAuth.ts';

const origin = 'https://spenddesk.example.invalid';
const ownerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ownerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

test('managed Sheets handler isolates workbook status across verified accounts', async () => {
  const bundle = await build({
    entryPoints: ['supabase/functions/spenddesk-qa-integrations/handler.ts'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    plugins: [{
      name: 'managed-sheets-provider-fixtures',
      setup(builder) {
        builder.onResolve({ filter: /googleSheetsSecure\.ts$/ }, () => ({ path: 'provider', namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `
            export const getConfig = () => ({});
            export const getQAGoogleConfig = () => ({ pilot: true });
            export const adminClient = () => ({});
            export const googleAccessToken = () => { throw Error('Status cannot request a Google token'); };
            export const withSecureDatabase = (config, run) => run({
              queryObject(parts, owner, kind) {
                const query = parts.join('?');
                if (config.pilot ? owner !== '${QA_ID}' : !['${ownerA}', '${ownerB}'].includes(owner)) throw Error('Unverified account');
                if (query.includes('private.google_sheets_connections')) return { rows: [{ status: 'connected', revision: owner+'-revision' }] };
                if (query.includes('private.spenddesk_qa_delivery_events')) {
                  if (kind !== (config.pilot ? 'managed_sheet_pilot_sync' : 'sheet_sync')) throw Error('Wrong event stream');
                  return { rows: [] };
                }
                if (query.includes('private.spenddesk_qa_backup_versions')) {
                  if (config.pilot) throw Error('Pilot cannot access Drive history');
                  return { rows: [{ id: owner+'-backup', created_at: '2026-12-17', automatic: false, byte_count: 30 }] };
                }
                if (query.includes('private.spenddesk_qa_delivery')) {
                  if (!config.pilot && kind === 'drive') return { rows: [{ resource_id: owner+'-drive', state: 'ready' }] };
                  if (!config.pilot && kind === 'telegram') return { rows: [{ state: 'ready', auto_enabled: owner === '${ownerA}' }] };
                  if (kind !== (config.pilot ? 'managed_sheets_pilot' : 'sheets')) throw Error('Wrong workbook storage');
                  const resource_id = config.pilot ? 'separate-pilot-workbook' : owner === '${ownerA}' ? 'workbook-for-owner-a' : 'workbook-for-owner-b';
                  return { rows: [{ resource_id, state: 'ready' }] };
                }
                throw Error('Unexpected database operation');
              },
            });
          `,
        }));
      },
    }],
  });
  const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64');
  const previousDeno = Reflect.get(globalThis, 'Deno');
  const previousFetch = globalThis.fetch;
  const env = new Map([
    ['SUPABASE_URL', 'https://supabase.example.invalid'],
    ['SUPABASE_ANON_KEY', 'fixture-key'],
    ['SPENDDESK_MANAGED_SHEETS_ORIGIN', origin],
    ['SPENDDESK_MANAGED_SHEETS_ENABLED', 'true'],
  ]);
  let requestCount = 0;
  Reflect.set(globalThis, 'Deno', { env: { get: (name: string) => env.get(name) } });
  globalThis.fetch = async (input, init) => {
    requestCount++;
    const target = new URL(String(input));
    assert.equal(target.origin, 'https://supabase.example.invalid');
    const auth = new Headers(init?.headers).get('authorization');
    if (auth === 'Bearer dedicated-qa') {
      assert.equal(target.pathname, '/auth/v1/user');
      return Response.json({ id: QA_ID, email: QA_EMAIL, email_confirmed_at: '2026-12-16' });
    }
    const id = auth === 'Bearer owner-a' ? ownerA : ownerB;
    if (target.pathname === '/auth/v1/user') {
      return Response.json({ id, email: 'fixture@example.invalid', email_confirmed_at: '2026-12-16' });
    }
    if (target.pathname === '/rest/v1/telegram_links') {
      assert.equal(target.searchParams.get('user_id'), 'eq.' + id);
      return Response.json(id === ownerA ? [{ chat_id: '123456', alerts_enabled: true }] : []);
    }
    assert.equal(target.pathname, '/rest/v1/spenddesk_validated_accounts');
    assert.equal(target.searchParams.get('user_id'), 'eq.' + id);
    return Response.json([{ user_id: auth === 'Bearer wrong-owner' ? ownerA : id }]);
  };

  try {
    const { handleIntegrations } = await import(moduleUrl);
    const call = (authorization: string | null, body: unknown = { action: 'status' }, requestOrigin = origin) =>
      handleIntegrations(new Request(origin, {
        method: 'POST',
        headers: { Origin: requestOrigin, ...(authorization ? { Authorization: authorization } : {}) },
        body: JSON.stringify(body),
      }), 'managed-sheets');

    assert.equal((await call(null)).status, 401);
    assert.equal((await call('Bearer owner-a', { action: 'status' }, 'https://other.example.invalid')).status, 403);
    env.delete('SPENDDESK_MANAGED_SHEETS_ENABLED');
    assert.equal((await call('Bearer owner-a')).status, 503);
    assert.equal(requestCount, 0);
    env.set('SPENDDESK_MANAGED_SHEETS_ENABLED', 'true');

    assert.equal((await call('Bearer wrong-owner')).status, 403);
    assert.equal((await call('Bearer owner-a', { action: 'status', spreadsheetId: 'workbook-for-owner-b' })).status, 400);
    assert.equal((await call('Bearer owner-a', { action: 'drive_download' })).status, 400);
    assert.equal((await call('Bearer dedicated-qa')).status, 403);
    assert.equal((await call('Bearer dedicated-qa', { action: 'status' }, QA_ORIGIN)).status, 403);
    env.set('SPENDDESK_MANAGED_SHEETS_QA_PILOT_ENABLED', 'true');
    assert.equal((await call('Bearer owner-a', { action: 'status' }, QA_ORIGIN)).status, 403);
    const pilot = await call('Bearer dedicated-qa', { action: 'status' }, QA_ORIGIN);
    assert.equal(pilot.status, 200);
    assert.equal((await pilot.json()).sheets.url, 'https://docs.google.com/spreadsheets/d/separate-pilot-workbook/edit');
    for (const [authorization, workbook] of [
      ['Bearer owner-a', 'workbook-for-owner-a'],
      ['Bearer owner-b', 'workbook-for-owner-b'],
    ]) {
      const response = await call(authorization);
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.sheets.url, 'https://docs.google.com/spreadsheets/d/' + workbook + '/edit');
      assert.deepEqual(result.drive.versions, []);
      assert.equal(result.telegram.linked, false);
    }
    env.set('SPENDDESK_PRODUCTION_INTEGRATIONS_ENABLED', 'true');
    const productionA = await call('Bearer owner-a');
    const productionB = await call('Bearer owner-b');
    assert.equal(productionA.status, 200);
    assert.equal(productionB.status, 200);
    const a = await productionA.json(), b = await productionB.json();
    assert.equal(a.drive.versions[0].id, ownerA+'-backup');
    assert.equal(b.drive.versions[0].id, ownerB+'-backup');
    assert.equal(a.telegram.linked, true);
    assert.equal(b.telegram.linked, false);
    assert.equal((await call('Bearer owner-a', { action: 'drive_download', userId: ownerB })).status, 400);
    assert.equal((await call('Bearer owner-a', { action: 'telegram_auto', enabled: true, chatId: '123456' })).status, 400);
    assert.equal((await call('Bearer wrong-owner', { action: 'drive_download' })).status, 403);
    assert.equal((await call('Bearer dedicated-qa', { action: 'drive_download' }, QA_ORIGIN)).status, 400);
    const pilotAfterFlag = await call('Bearer dedicated-qa', { action: 'status' }, QA_ORIGIN);
    assert.equal(pilotAfterFlag.status, 200);
    const isolated = await pilotAfterFlag.json();
    assert.deepEqual(isolated.drive.versions, []);
    assert.equal(isolated.telegram.linked, false);
  } finally {
    Reflect.set(globalThis, 'Deno', previousDeno);
    globalThis.fetch = previousFetch;
  }
});
