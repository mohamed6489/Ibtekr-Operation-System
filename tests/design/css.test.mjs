// A colour or a size the page's CSS asks for by a name nobody gave is silently nothing: every var() is defined somewhere, or carries its own fallback.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8'), list = (d, x) => readdirSync(new URL('../../' + d, import.meta.url)).filter((f) => f.endsWith(x)).map((f) => read(d + f)).join('\n');

test('no var() on the customer’s page without a value', () => {
  const css = list('design/css/', '.css') + read('design/index.html'), js = list('design/js/', '.js');
  const given = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g), ...js.matchAll(/['"`;\s](--[a-z0-9-]+)['"`]?\s*[,:]/g)].map((m) => m[1]));
  const bare = [...new Set([...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]))].filter((v) => !given.has(v));
  assert.deepEqual(bare, []); assert.ok(given.has('--z') && given.has('--ra'));
});
