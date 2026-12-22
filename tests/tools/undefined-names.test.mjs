import { test } from 'node:test'; import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { check, onWindow, undefinedNames, BROWSER } from '../../tools/undefined-names.mjs';
// 2026-11-16-data-page.md decision 7 (Safwat 22 Dec — «الملفات › استيراد» crashed from every page: a name nobody defined): the check reads
// Deno's findings and leaves out what the browser and our own `window.X = …` define. The whole front end is read where Deno is — the
// functions job on GitHub (`npm run names`), and here when it is on the PATH.
const d = (name, line, code = 'no-undef') => ({ code, message: name + ' is not defined', filename: 'file:///r/app/js/blocks/17-page-settings.js', range: { start: { line, col: 1 } } });

test('a name nobody defined is named with its file and line; the browser\'s and our own are not', () => {
  const ours = onWindow(['window.IBInventory = { list };', "if (window.IBKit === undefined) return; window.IBData = window.IBData || {};"]);
  assert.deepEqual([...ours].sort(), ['IBData', 'IBInventory']); // a comparison defines nothing
  const got = undefinedNames({ diagnostics: [d('document', 3), d('IBInventory', 9), d('modesOf', 3664), d('x', 12, 'no-unused-vars')] }, new Set([...BROWSER, ...ours]));
  assert.deepEqual(got, [{ name: 'modesOf', file: '/r/app/js/blocks/17-page-settings.js', line: 3664 }]);
  assert.deepEqual(undefinedNames(null, new Set()), []);
});

const deno = !spawnSync('deno', ['--version']).error;
test('every name in the front end and the bridge is defined', { skip: deno ? false : 'Deno is not on the PATH here — the functions job on GitHub runs it (npm run names)' }, () => {
  const { files, found } = check(new URL('../../', import.meta.url));
  assert.ok(files > 100, 'the files were read'); assert.deepEqual(found, []);
});
