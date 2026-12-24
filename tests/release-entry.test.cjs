const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

test('regular build keeps its current entry while rehearsal opens authenticated sign-in', () => {
  const production = readFileSync('dist/index.html', 'utf8');
  const rehearsal = readFileSync('dist-rehearsal/index.html', 'utf8');
  assert.match(production, /src="\.\/assets\/app-[^"]+\.js"/);
  assert.doesNotMatch(production, /location\.replace/);
  assert.doesNotMatch(rehearsal, /src="\.\/assets\/app-[^"]+\.js"/);
  assert.ok(readFileSync('dist-rehearsal/authentication.html', 'utf8'));

  const script = rehearsal.match(/<script>(location\.replace.+?)<\/script>/)?.[1];
  assert.ok(script);
  for (const root of ['https://spenddesk.test/', 'https://spenddesk.test/spend-desk/']) {
    let destination;
    runInNewContext(script, {
      URL,
      location: { href: root, replace: value => { destination = value; } },
    }, { timeout: 500 });
    assert.equal(destination, root + 'authentication.html?stage=auth&draft=1&page=signin');
  }
});

test('production rollout build mounts the existing app and includes the guarded native route', () => {
  const root = 'dist-production-rollout/';
  const html = readFileSync(root + 'index.html', 'utf8');
  const entry = html.match(/src="\.\/(assets\/app-[^"]+\.js)"/)?.[1];
  assert.ok(entry);
  const javascript = readFileSync(root + entry, 'utf8');
  assert.match(javascript, /spenddesk-workspace-candidate/);
  assert.match(javascript, /This build is configured for the SpendDesk production site/);
  assert.ok(readFileSync(root + 'native-shell-preview.html', 'utf8'));
});
