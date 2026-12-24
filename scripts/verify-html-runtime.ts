import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialHtmlRuntimeState, isHtmlRuntimeRoute } from '../src/html-runtime/contracts';
import { htmlRuntimePath, safeHtmlRuntimeRoute } from '../src/html-runtime/navigation';

const root = resolve(import.meta.dirname, '..');
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

assert.ok(existsSync(resolve(root, 'html-runtime.html')), 'HTML-first entry must exist');
const entry = read('html-runtime.html');
assert.match(entry, /<script type="module" src="\/src\/html-runtime\/entry\.ts"><\/script>/);
assert.doesNotMatch(entry, /src="[^"']*main\.tsx"/, 'HTML entry must not mount the React root');
assert.doesNotMatch(read('src/html-runtime/entry.ts'), /from ['"]react['"]/, 'HTML runtime module must not import React');

const vite = read('vite.config.ts');
assert.match(vite, /html-runtime\.html/, 'Vite must build the HTML-first entry');

const state = createInitialHtmlRuntimeState('foundation');
assert.equal(state.schemaVersion, 1);
assert.equal(state.identity.storageScope, 'guest');
assert.equal(state.workspace, null);
assert.equal(isHtmlRuntimeRoute('dashboard'), true);
assert.equal(isHtmlRuntimeRoute('unknown'), false);
assert.equal(safeHtmlRuntimeRoute('../../outside'), 'foundation');
assert.equal(htmlRuntimePath('foundation'), './html-runtime.html');
assert.equal(htmlRuntimePath('records'), './records.html');

console.log('HTML runtime foundation checks passed.');
