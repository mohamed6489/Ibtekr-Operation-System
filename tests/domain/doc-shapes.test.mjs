// SF-022 · the shape of a document is written down once (brief-SF-022-v1 §2).
// Three copies of doc-shapes.js must be the same bytes, 0478_shop_shapes.sql must be what the tool writes today, and
// ok() must say which field is wrong — the same path 0470_shop_board.sql's shop_doc_ok builds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from '../../tools/storefront/shapes.mjs';
import { sql as docSql } from '../../tools/storefront/doc-ok-sql.mjs';
import { docs } from '../fixtures/doc-shapes-60.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(repo, p), 'utf8');
const load = () => {
  const src = read('storefront/lib/doc-shapes.js');
  return new Function(src + '\nreturn globalThis.IBDocShapes;')();
};
const S = load();

test('the three copies of doc-shapes.js are the same bytes', () => {
  const one = read('storefront/lib/doc-shapes.js');
  assert.equal(read('supabase/functions/_shared/doc-shapes.js'), one);
  assert.equal(read('app/js/pages/store-lib-doc-shapes.js'), one);
});

test('0478_shop_shapes.sql is what tools/storefront/shapes.mjs writes today', () => {
  assert.equal(read('supabase/migrations/0478_shop_shapes.sql'), sql());
});

test('contact: the numbers are shared, the hours are per language, and code_channel is never on the site', () => {
  const good = {
    both: { whatsapp: '201000000000', mail: 'hi@ibtekr.club' },
    en: { hours: '10-6' },
    ar: { hours: '10-6' },
  };
  assert.equal(S.ok('contact', good), null);
  assert.equal(S.ok('contact', { both: {}, en: {}, ar: {} }).path, 'both.whatsapp');
  assert.deepEqual(S.ok('contact', { both: { whatsapp: '2', code_channel: '1234' }, en: {}, ar: {} }), {
    path: 'both.code_channel',
    why: 'unknown',
  });
});

test('a kind with no shape, a wrong type, and a long value are each named by path', () => {
  assert.deepEqual(S.ok('nope', {}), { path: '', why: 'unknown-kind' });
  assert.deepEqual(S.ok('contact', { both: { whatsapp: 5 }, en: {}, ar: {} }), {
    path: 'both.whatsapp',
    why: 'not-text',
  });
  assert.deepEqual(S.ok('contact', { both: { whatsapp: '1'.repeat(21) }, en: {}, ar: {} }), {
    path: 'both.whatsapp',
    why: 'too-long',
  });
  assert.deepEqual(S.ok('contact', { both: { whatsapp: '2' }, de: {}, en: {}, ar: {} }), {
    path: 'de',
    why: 'unknown',
  });
});

test('the ten field types each refuse what they should, and the path of a list item points at the item', () => {
  const each = { to: { t: 'link', req: true }, n: { t: 'number', min: 0, max: 10 } };
  const spec = { t: 'list', max: 2, each };
  assert.equal(S.fieldBad(spec, [{ to: '/cart', n: 3 }], 'en.items'), null);
  assert.deepEqual(S.fieldBad(spec, [{ to: 'javascript:alert(1)', n: 3 }], 'en.items'), {
    path: 'en.items[0].to',
    why: 'not-a-link',
  });
  assert.deepEqual(S.fieldBad(spec, [{ to: '/a', n: 11 }], 'en.items'), { path: 'en.items[0].n', why: 'too-big' });
  assert.deepEqual(S.fieldBad(spec, [{ to: '/a' }, { to: '/b' }, { to: '/c' }], 'en.items'), {
    path: 'en.items',
    why: 'too-many',
  });
  assert.deepEqual(S.fieldBad(spec, [{ to: '/a', extra: 1 }], 'en.items'), {
    path: 'en.items[0].extra',
    why: 'unknown',
  });
  assert.deepEqual(S.fieldBad({ t: 'color' }, '#12ab3', 'x'), { path: 'x', why: 'not-a-color' });
  assert.deepEqual(S.fieldBad({ t: 'choice', of: ['a', 'b'] }, 'c', 'x'), { path: 'x', why: 'not-a-choice' });
  assert.deepEqual(S.fieldBad({ t: 'ask' }, [1, 'two'], 'x'), { path: 'x[1]', why: 'not-a-product' });
  assert.deepEqual(S.fieldBad({ t: 'bool' }, 'true', 'x'), { path: 'x', why: 'not-a-bool' });
  assert.deepEqual(S.fieldBad({ t: 'rich', req: true }, '   ', 'x'), { path: 'x', why: 'required' });
});

test('shop_doc_ok_60.sql is what tools/storefront/doc-ok-sql.mjs writes today', () => {
  assert.equal(read('supabase/tests/shop_doc_ok_60.sql'), docSql());
});

test('60 documents: 35 sound, 25 broken, and every broken one names a field', () => {
  const list = docs();
  assert.equal(list.length, 60);
  // the first 35 are sound by construction, the last 25 are broken or malicious
  list.forEach((doc, i) => {
    const out = S.ok('contact', doc);
    if (i < 35) assert.equal(out, null, JSON.stringify(doc));
    else assert.ok(out && out.path && out.why, JSON.stringify(doc));
  });
});

// 23.6: a picture in a document is an address of ours. Somebody else's site is refused with its own word, so a page can
// never make a visitor's browser call a host we do not control.
test('23.6 · a picture from another site is not ours', () => {
  const doc = (pic) => ({ both: { path: '/p' }, en: { title: 'P', blocks: [{ kind: 'imagine', pic }] }, ar: {} });
  assert.equal(S.ok('page', doc('https://elsewhere.example/x.webp')).why, 'not-our-picture');
  assert.equal(S.ok('page', doc('//elsewhere.example/x.webp')).why, 'not-our-picture');
  assert.equal(S.ok('page', doc('/media/2027/01/x-0123abcd.webp')), null);
});

// SF-027: مستند «إيميلات الأوردر» — الستة في مستند واحد، وكلهم مطلوبين
const KINDS6 = ['placed', 'confirmed', 'shipped', 'done', 'cancelled', 'refunded'];
const mailDoc = (drop) => {
  const lang = (ar) => {
    const o = {};
    for (const k of KINDS6) {
      if (k === drop) continue;
      o[k + '_subject'] = ar ? 'طلبك' : 'Your order';
      o[k + '_lead'] = ar ? 'أهلاً' : 'Hi';
      o[k + '_cta'] = ar ? 'تابع' : 'Track';
      o[k + '_on'] = true;
    }
    return o;
  };
  return { en: lang(false), ar: lang(true) };
};
test('SF-027 · the mails document: six kinds in one document, all required, and the 150 limit', () => {
  assert.equal(S.ok('mails', mailDoc()), null); // ok — a full mails document passes
  const missing = S.ok('mails', mailDoc('refunded'));
  assert.equal(missing.path, 'en.refunded_subject'); // ok — the mails document is missing refunded, by name
  assert.equal(missing.why, 'required');
  const long = mailDoc();
  long.en.placed_subject = 'x'.repeat(151);
  assert.equal(S.ok('mails', long).path, 'en.placed_subject'); // ok — the subject is capped at 150
  const off = mailDoc();
  off.ar.done_on = false;
  assert.equal(S.ok('mails', off), null); // ok — switching one off is on:false, not deleting it
});
