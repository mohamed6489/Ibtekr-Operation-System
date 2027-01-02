// A colour or a size named in a style and defined nowhere is nothing at all: the border is not drawn, the number takes its parent's colour,
// and nobody is told. S2's five numbers were invisible that way, and the bundle's side box had no border for a week. Every `var(--name)`
// with no fallback must be defined somewhere in the app. KNOWN is what was there before this test — it only gets shorter: give a line a
// name that exists (app.css, the first lines) and take it out of here.
import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { join, relative } from 'node:path'; import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../../app/', import.meta.url));
const KNOWN = {
  'css/app.css': ['--color-bg-surface', '--color-border', '--color-on-status', '--color-status-error-base', '--color-warning-text'],
  'css/autoreply.css': ['--color-warning-text'], 'css/cs.css': ['--shadow-md'], 'css/marketing.css': ['--color-text-default', '--color-warning-text'],
  'css/products.css': ['--color-action-primary'], 'css/studio.css': ['--color-border'],
  'js/blocks/14-kit.js': ['--color-text-tertiary'], 'js/blocks/21-shell.js': ['--color-text-error'],
};
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(css|js|html)$/.test(e.name) ? [join(dir, e.name)] : []));
const all = files(APP).map((f) => [relative(APP, f).split('\\').join('/'), readFileSync(f, 'utf8')]);

/** the names a text defines: `--x:` in a style, `'--x':` in an object, `setProperty('--x', …)` */
const defined = (s) => [...s.matchAll(/(--[\w-]+)['"]?\s*:|setProperty\(\s*['"`](--[\w-]+)/g)].map((m) => m[1] || m[2]);
/** the names it uses with nothing to fall back on */
const used = (s) => [...s.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)].map((m) => m[1]);

test('every colour and size a style names is defined somewhere, or has a fallback', () => {
  const names = new Set(all.flatMap(([, s]) => defined(s)));
  assert.ok(names.has('--color-brand-default') && names.size > 100, 'the names were not read');
  const missing = all.flatMap(([f, s]) => [...new Set(used(s))].filter((n) => !names.has(n) && !(KNOWN[f] || []).includes(n)).map((n) => f + ': ' + n));
  assert.deepEqual(missing, [], 'not defined anywhere — the style is silently nothing');
});

test('the list of the old ones only gets shorter', () => {
  const names = new Set(all.flatMap(([, s]) => defined(s))); const text = new Map(all);
  const done = Object.entries(KNOWN).flatMap(([f, list]) => list.filter((n) => names.has(n) || !used(text.get(f) || '').includes(n)).map((n) => f + ': ' + n));
  assert.deepEqual(done, [], 'fixed — take it out of KNOWN');
});
