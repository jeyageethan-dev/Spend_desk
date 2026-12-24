import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('navigation exposes the active page and a labelled primary landmark', () => {
  const sidebar = source('../src/components/Sidebar.tsx');
  const bottomNav = source('../src/components/BottomNav.tsx');

  assert.match(sidebar, /aria-label="Primary navigation"/);
  assert.match(sidebar, /aria-current=\{isActive \? 'page' : undefined\}/);
  assert.match(bottomNav, /<nav[^>]+aria-label="Primary navigation"/);
  assert.match(bottomNav, /aria-current=\{activeTab === 'dashboard' \? 'page' : undefined\}/);
});

test('the app permits browser zoom and provides a skip target for every active destination', () => {
  const html = source('../index.html');
  const main = source('../src/main.tsx');
  const app = source('../src/App.tsx');
  const settings = source('../src/components/SettingsView.tsx');
  const sheets = source('../src/components/SheetManagerView.tsx');

  assert.doesNotMatch(html, /user-scalable=no|maximum-scale=/);
  assert.doesNotMatch(main, /gesturestart|gesturechange|gestureend/);
  assert.match(app, /href="#main-content"/);
  assert.equal((app.match(/id="main-content"/g) || []).length, 4);
  assert.match(settings, /id="main-content" role="main" tabIndex=\{-1\}/);
  assert.match(sheets, /id="main-content" role="main" tabIndex=\{-1\}/);
});

test('the mobile dashboard control is a native keyboard-operable button', () => {
  const header = source('../src/components/Header.tsx');

  assert.match(header, /<button\s+type="button"\s+onClick=\{onGoHome\}/);
  assert.match(header, /aria-label="Go to dashboard"/);
});
