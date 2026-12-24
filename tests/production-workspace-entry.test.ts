import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productionWorkspaceDestination, productionWorkspaceRoot, productionAuthenticationDestination, isProductionAuthenticationUrl } from '../src/html-runtime/production-workspace.ts';
import { resolveWorkspaceAccess } from '../src/html-runtime/stage-release-access.ts';

test('only the real app base path can route to the production workspace', () => {
  assert.equal(productionWorkspaceDestination(new URL(productionWorkspaceRoot))?.href,
    productionWorkspaceRoot + 'app/');
  assert.equal(productionWorkspaceDestination(new URL(productionWorkspaceRoot+'?google_sheets=connected'))?.href,
    productionWorkspaceRoot + 'app/?route=integrations&google_sheets=connected');
  for (const url of [
    'https://jeyageethan-official.github.io/',
    'https://jeyageethan-official.github.io/spend-desk-fake/',
    'https://spenddesk-staging.vercel.app/spend-desk/',
    productionWorkspaceRoot + '?workspace=legacy',
    productionWorkspaceRoot + '?code=synthetic-code',
    productionWorkspaceRoot + '?type=recovery',
    productionWorkspaceRoot + '#access_token=synthetic-token',
  ]) {
    assert.equal(productionWorkspaceDestination(new URL(url)), null);
  }
});

test('production opt-in requires a capability bound to the current owner', async () => {
  const owner = { id: 'owner-a', email: 'pilot@example.invalid' };
  const capability = {
    protocol: 'workspace-v1', ownerId: owner.id, workspaceSave: true, settings: true, integrations: false,
  };
  assert.equal(await resolveWorkspaceAccess(owner, true, async () => capability, async () => owner.id, true), 'candidate');
  assert.equal(await resolveWorkspaceAccess(owner, true, async () => ({ ...capability, ownerId: 'owner-b' }), async () => owner.id, true), 'local');
  assert.equal(await resolveWorkspaceAccess(owner, true, async () => { throw Error('not enrolled'); }, async () => owner.id, true), 'local');

  let reads = 0;
  assert.equal(await resolveWorkspaceAccess(owner, true, async () => capability,
    async () => reads++ === 0 ? owner.id : 'owner-b', true), 'local');
});

test('signed-out production root selects native auth and retains recovery callbacks', () => {
  const url = new URL(productionWorkspaceRoot);
  assert.equal(productionAuthenticationDestination(url)?.href, productionWorkspaceRoot + 'login/');
  assert.equal(productionAuthenticationDestination(new URL(productionWorkspaceRoot+'?workspace=legacy')), null);
  assert.equal(productionAuthenticationDestination(new URL('https://example.invalid/')), null);
  const recovery = productionAuthenticationDestination(new URL(productionWorkspaceRoot+'#access_token=fixture&type=recovery'));
  assert.equal(recovery?.searchParams.get('page'), 'reset');
  assert.equal(recovery?.hash, '#access_token=fixture&type=recovery');
  const callback = productionAuthenticationDestination(new URL(productionWorkspaceRoot+'?code=fixture'));
  assert.equal(callback?.searchParams.get('code'), 'fixture');
});


test('production authentication uses clean login and signup paths', () => {
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot)), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'index.html')), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'login/')), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'login/index.html')), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'signup/')), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'signup/index.html')), true);
  assert.equal(isProductionAuthenticationUrl(new URL(productionWorkspaceRoot + 'authentication.html')), false);
  const callback = productionAuthenticationDestination(new URL(productionWorkspaceRoot + '?code=fixture'));
  assert.equal(callback?.pathname, new URL(productionWorkspaceRoot + 'login/').pathname);
  assert.equal(callback?.searchParams.get('code'), 'fixture');
});
