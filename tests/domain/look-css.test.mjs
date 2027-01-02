// SF-038 §2 · the look as CSS: eight colours and nothing else, a corner and a badge, the contrast that is refused and
// the one that is only reported, and the file's name taken from the CSS itself (never a counter).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(repo, p), 'utf8');
const L = (() => {
  const src = read('storefront/lib/look-css.js');
  return new Function(src + '\nreturn globalThis.IBLookCss;')();
})();

const GOOD = {
  colors: {
    brand_default: '#005642',
    brand_hover: '#054b39',
    action_default: '#c39e57',
    action_hover: '#b28f4d',
    bg_base: '#fff7ef',
    bg_tint: '#f0e5cf',
    text_primary: '#2e2a1b',
    text_on_brand: '#fff7ef',
  },
  radius: 'soft',
  badge: 'circle',
};
const copy = (x) => JSON.parse(JSON.stringify(x));

test('38.3 · the three copies of look-css.js are the same bytes', () => {
  const one = read('storefront/lib/look-css.js');
  assert.equal(read('supabase/functions/_shared/look-css.js'), one);
  assert.equal(read('app/js/pages/store-lib-look-css.js'), one);
});

test('38.3 · the shop’s own look passes, and the gold’s words are measured but not refused', () => {
  assert.equal(L.badOf(GOOD), null);
  const warn = L.warnOf(GOOD);
  assert.equal(warn.length, 6); // every pair in the one table, refused or not
  const gold = warn.filter((p) => p.refuse === false);
  assert.equal(gold.length, 2);
  assert.equal(gold[0].ratio, 2.37);
  assert.equal(gold[0].short, true);
  assert.equal(warn.filter((p) => p.refuse && p.short).length, 0);
});

test('38.3 · twenty-five bad looks, each refused by its own field', () => {
  const bad = [];
  // eight colours, each: missing · not a hex · a CSS injection
  for (const key of Object.keys(GOOD.colors)) {
    const a = copy(GOOD);
    delete a.colors[key];
    bad.push([a, 'colors.' + key, 'required']);
    const b = copy(GOOD);
    b.colors[key] = 'gold';
    bad.push([b, 'colors.' + key, 'not-a-color']);
    const c = copy(GOOD);
    c.colors[key] = '#fff; } body { display: none }';
    bad.push([c, 'colors.' + key, 'not-a-color']);
  }
  // one contrast that cannot be read: the body text on its own ground
  const dark = copy(GOOD);
  dark.colors.text_primary = '#fff7ef';
  bad.push([dark, 'colors.text_primary', 'contrast']);
  const tint = copy(GOOD);
  tint.colors.bg_tint = '#2e2a1b';
  bad.push([tint, 'colors.text_primary', 'contrast']);
  // a corner and a badge that are not choices
  const r = copy(GOOD);
  r.radius = 'wavy';
  bad.push([r, 'radius', 'not-a-choice']);
  const b2 = copy(GOOD);
  b2.badge = '<script>';
  bad.push([b2, 'badge', 'not-a-choice']);
  assert.equal(bad.length, 28);
  for (const [look, path, why] of bad) {
    const out = L.badOf(look);
    assert.ok(out, JSON.stringify(look).slice(0, 80));
    assert.equal(out.path, path, JSON.stringify(look).slice(0, 80));
    assert.equal(out.why, why, path);
  }
});

test('38.2 · the same look is read in both shapes: the site’s flat one and the panel’s { both } document', () => {
  const flat = GOOD.colors;
  const doc = { both: GOOD.colors, en: {}, ar: {} };
  assert.equal(L.cssOf(flat), L.cssOf(doc));
  assert.deepEqual(L.warnOf(doc), L.warnOf(flat));
  assert.equal(L.badOf(doc), null);
});

test('38.2 · the CSS is built from a list: only the eight tokens, the corner and the badge can appear', () => {
  const css = L.cssOf(GOOD);
  for (const token of L.TOKENS) assert.match(css, new RegExp(token.replace(/-/g, '\\-') + ': #'));
  assert.match(css, /--sf-radius: 6px;/);
  assert.match(css, /\.sf-badge \{ border-radius: 999px; \}/);
  // a look carrying junk cannot smuggle it in
  const dirty = copy(GOOD);
  dirty.colors.bg_base = 'red; } body { display: none }';
  dirty.extra = 'x';
  const out = L.cssOf(dirty);
  assert.doesNotMatch(out, /display: none/);
  assert.doesNotMatch(out, /extra/);
  assert.match(out, /--color-bg-base: #000000;/); // a value that is not a colour falls back, it never passes through
  assert.equal(L.cssOf({ ...GOOD, badge: 'none' }).includes('.sf-badge { display: none; }'), true);
});

test('38.2 · the look wins by order alone: no !important, no child combinators, the same screens', () => {
  const css = L.cssOf(GOOD);
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(css, />/); // nothing is forced past the default tokens with a combinator
  assert.match(css, /^:root \{/m); // the same :root the default tokens use — later in the sheet, so it wins
  // and the corner and the badge are the only rules beyond the tokens
  const rules = css.split('\n').filter((line) => line.includes('{') && !line.startsWith(' '));
  assert.equal(rules.length, 2); // :root, and the badge
});

test('38.4 · the name is the CSS itself: same look same name, one colour different another name', async () => {
  const one = await L.hashOf(L.cssOf(GOOD));
  const two = await L.hashOf(L.cssOf(GOOD));
  assert.equal(one, two);
  assert.match(one, /^[0-9a-f]{12}$/);
  const changed = copy(GOOD);
  changed.colors.bg_base = '#fff6ee';
  assert.notEqual(await L.hashOf(L.cssOf(changed)), one);
});
