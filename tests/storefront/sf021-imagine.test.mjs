// SF-021 · «تخيّل» on the new site: the address it opens at, the empty mount its own code draws in, and the one script
// the page carries — the loader, not the store's 190 KB build (21.8). Brief: brief-SF-021-v1.md §2 and §5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const G = {};
G.globalThis = G;
runInNewContext(read('storefront/lib/route.js'), G);
const R = G.IBRoute;
const T = R.tablesOf([], []);
const go = (path) => JSON.parse(JSON.stringify(R.route(path, T)));

test('«تخيّل» opens at /imagine/ and /ar/imagine/', () => {
  for (const [path, lang] of [['/imagine/', 'en'], ['/ar/imagine/', 'ar']]) {
    const found = go(path);
    assert.equal(found.kind, 'imagine', path);
    assert.equal(found.lang, lang, path);
  }
  assert.notEqual(go('/imagine/room/').kind, 'imagine', 'a room is not the page itself');
});

test('both copies of the router know the address', () => {
  for (const f of ['storefront/lib/route.js', 'supabase/functions/_shared/route.js']) {
    assert.ok(read(f).includes("['imagine', 'imagine']"), f);
  }
});

test('the template is the mount and nothing else', async () => {
  const { draw } = await import('../../storefront/pages/imagine.js');
  for (const lang of ['en', 'ar']) {
    const html = draw({ lang });
    assert.ok(html.includes('id="ibtekr-imagine"'), 'the mount the bundle looks for');
    assert.ok(html.includes('data-sf-imagine-mount'));
    assert.ok(!html.includes('style='), 'the CSP has no unsafe-inline');
    assert.ok(!html.includes('<script'), 'the shell adds the script, not the template');
    assert.ok(!html.includes('onclick'));
  }
  const { imagineWords } = await import('../../storefront/words/imagine.js');
  assert.ok(imagineWords('ar').title.includes('تخيّل'), 'the ar title');
  assert.ok(imagineWords('en').title.includes('Imagine'), 'the en title');
  assert.ok(draw({ lang: 'ar' }).includes('الأوضة'), 'the ar line under it');
  assert.ok(draw({ lang: 'en' }).includes('room'), 'and the en one');
});

test('the page carries the loader alone, and the build is not part of the shell', async () => {
  const { assets } = await import('../../storefront/ui/assets.js');
  const js = assets.js('imagine');
  assert.equal(js.length, 2, 'the shell, and the loader');
  assert.match(js[1], /^\/_sf\/imagine-loader\.[0-9a-f]{10}\.js$/);
  assert.match(js[0], /^\/_sf\/shell\.[0-9a-f]{10}\.js$/);
  const css = assets.css('imagine');
  assert.equal(css.length, 6, 'the shell’s own six, and no page style sheet');
  assert.equal(css.filter((one) => !one).length, 0, 'no empty link');
  const manifest = JSON.parse(read('storefront/public/_sf/manifest.json'));
  assert.ok(!Object.keys(manifest).some((key) => key.startsWith('imagine.')), 'the build is not in the shell');
});
