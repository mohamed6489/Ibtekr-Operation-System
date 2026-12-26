import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
// 2026-12-26-instinct-items.md item 2: Instinct's role names stay aliases of the kit's own tokens — no second scale of sizes or colours
const css = readFileSync(new URL('../../app/css/app.css', import.meta.url), 'utf8');
const block = css.match(/Instinct's role names[\s\S]*?\n:root\{([\s\S]*?)\n\}/)[1];
const defined = new Set([...css.matchAll(/(--[a-z][a-z0-9-]*)\s*:/g)].map((m) => m[1]));
const OWN = new Set(['--radius-pill', '--dur-quick', '--dur-base', '--dur-slow', '--ease-out']); // motion and the pill shape: the kit had none
test('every role name is var() of a token the kit defines (motion and the pill aside)', () => {
  const pairs = [...block.matchAll(/(--[a-z0-9-]+):([^;]+);/g)];
  assert.ok(pairs.length >= 20);
  for (const [, name, value] of pairs) {
    if (OWN.has(name)) continue;
    const ref = value.match(/var\((--[a-z0-9-]+)/);
    assert.ok(ref, name + ' is not an alias: ' + value);
    assert.ok(defined.has(ref[1]) || /^--color-/.test(ref[1]), name + ' points at an unknown token ' + ref[1]);
  }
});
