// SF-018 · the checkout's fixture against the function it stands in for: `sf_checkout` and `sf_areas` of 0387 are read
// out of the migration and their keys compared with what serve-pages answers. A fixture invented from the brief hides a
// missing key; this one is held to the SQL.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { areasOf, checkoutOf } from '../../tools/storefront/serve-pages.mjs';

const sql = readFileSync(new URL('../../supabase/migrations/0457_shop_door.sql', import.meta.url), 'utf8');
const bodyOf = (name) => {
  const at = sql.indexOf('create or replace function public.' + name);
  assert.ok(at > 0, name + ' is in the migration');
  return sql.slice(at, sql.indexOf('$$;', at));
};
/** The keys one `jsonb_build_object` writes, in order. */
const keysOf = (text) => [...text.matchAll(/'([a-z_]+)',/g)].map((m) => m[1]);

test('18.1 · the checkout fixture answers with the keys sf_checkout writes', () => {
  const one = checkoutOf({ lang: 'en' });
  const written = keysOf(bodyOf('sf_checkout'));
  for (const key of ['states', 'fields', 'pays', 'deposit', 'words']) {
    assert.ok(written.includes(key), 'sf_checkout writes ' + key);
    assert.ok(key in one, 'the fixture answers ' + key);
  }
  assert.deepEqual(Object.keys(one).sort(), ['deposit', 'fields', 'pays', 'states', 'words']);
  assert.deepEqual(Object.keys(one.words).sort(), ['cod', 'steps']);
  assert.deepEqual(Object.keys(one.deposit).sort(), ['custom', 'usual']);
});

test("18.2 · a governorate is a code and a name in the page's language", () => {
  const en = checkoutOf({ lang: 'en' });
  const ar = checkoutOf({ lang: 'ar' });
  assert.ok(en.states.every((one) => /^[A-Z]{2}-[0-9]{2}$/.test(one.code) && one.label));
  assert.notEqual(en.states[0].label, ar.states[0].label, "the name is in the page's own language");
  assert.deepEqual(en.states.map((one) => one.code), ar.states.map((one) => one.code));
});

test('18.2 · the areas of a governorate are a Bosta id and a name, and one with none answers nothing', () => {
  const written = keysOf(bodyOf('sf_areas'));
  assert.ok(written.includes('id') && written.includes('label'), 'sf_areas writes an id and a label');
  const areas = areasOf({ state: 'EG-01', lang: 'ar' });
  assert.ok(areas.length > 0);
  assert.deepEqual(Object.keys(areas[0]).sort(), ['id', 'label']);
  assert.deepEqual(areasOf({ state: 'EG-21', lang: 'en' }), [], 'a governorate with no areas answers nothing');
  assert.deepEqual(areasOf({ state: 'nonsense', lang: 'en' }), []);
});
