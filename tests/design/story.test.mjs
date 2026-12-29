// The pages of a story (design/js/story.js): the row's words with the answers in them, laid into ordinary objects of the design.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filled, layPage, pieces } from '../../design/js/story.js';
import { askedOf, cleanDoc, configOf } from '../../supabase/functions/_shared/design-doc.js';

const seed = (f) => JSON.parse(readFileSync(new URL('../../tools/design-seed/' + f, import.meta.url), 'utf8')), all = seed('products.page.json'), book = all.find((p) => p.key === 'book'), choc = all.find((p) => p.key === 'choc'), tpls = seed('templates.page.json');
const A = { w: 210, h: 210 }, pageOf = (p, side) => p.areas.find((a) => a.side === side).question.page;
const by = (vals, more = {}) => ({ lang: 'ar', val: (k) => ({ v: vals[k] || '', ph: 'مكان ' + k }), scale: () => 1, measure: (s) => [...s].length * 0.5, fontOf: (f) => f, ...more });
const says = (l) => l.objs.filter((o) => o.k === 'text').map((o) => o.t);

test('a line in its pieces: an answer, words of its own while there is none, and what goes with a choice', () => {
  const val = (k) => ({ v: { who: 'f', name: 'سارة' }[k] || '', ph: '…' });
  assert.equal(filled('{name} {who=m:لقى,f:لقت} {city}', val), 'سارة لقت …'); assert.equal(filled('أصحاب {friend|البطل}؟', val), 'أصحاب البطل؟'); assert.equal(filled('{none=a:أول,b:تاني}', val), 'أول');
  assert.deepEqual(pieces('و{name}', val), [{ s: 'و' }, { s: 'سارة', key: 'name', ph: false }]);
});

test('an answer inside a sentence is its own object in its own colour, in its place on the line, and nothing leaves the box', () => {
  const l = layPage(pageOf(book, 'friend'), A, by({ cover: 'سارة', friend: 'يوسف', who: 'f' })), t = l.objs.filter((o) => o.k === 'text');
  assert.equal(l.objs[0].tpl, 'book-friend-f'); assert.deepEqual(says(l).slice(0, 3), ['سارة', 'و', 'يوسف']); assert.deepEqual(t.slice(0, 3).map((o) => o.c), ['#E6BA65', '#FFF7EF', '#E6BA65']);
  assert.ok(t[0].x > t[1].x && t[1].x > t[2].x, 'from the right'); const w = (o) => [...o.t].length * 0.5 * o.z; assert.ok(Math.abs((t[1].x - w(t[1]) / 2) - (t[2].x + w(t[2]) / 2)) < 0.05, '«و» is stuck to the name');
  for (const o of t) assert.ok(o.x - w(o) / 2 >= 210 * 0.08 - 0.1 && o.x + w(o) / 2 <= 210 * 0.92 + 0.1, o.t);
  const en = layPage(pageOf(book, 'friend'), A, by({ cover: 'Sara', friend: 'Omar', who: 'f' }, { lang: 'en' })).objs.filter((o) => o.k === 'text'); assert.ok(en[0].x < en[1].x, 'and from the left in English');
});

test('a line without its answer is not printed, and beside the question it is a place', () => {
  assert.deepEqual(says(layPage(pageOf(book, 'gift'), A, by({ from: 'بابا' }))), ['بابا']); const l = layPage(pageOf(book, 'gift'), A, by({ from: 'بابا' }, { waiting: true }));
  assert.deepEqual(says(l), ['مكان gift', 'بابا']); assert.deepEqual(l.marks.map((m) => [m.key, m.ph]), [['gift', true], ['from', false]]);
});

test('the photo has its place only when it is there, with its frame over it', () => {
  const p = pageOf(choc, 'snap'); assert.deepEqual(layPage(p, A, by({ open: 'منى', lid: 'c' })).objs.filter((o) => o.k !== 'text').map((o) => o.id), ['page']);
  assert.deepEqual(layPage(p, A, by({ open: 'منى', lid: 'c', snap: 'x' })).objs.map((o) => [o.id, o.over]).slice(0, 3), [['page', false], ['q-snap', undefined], ['over', true]]);
});

test('a letter on each piece: from its own side, two rows when it is long, no more than ten and no vowel marks', () => {
  const p = pageOf(choc, 'open'), at = (n) => layPage(p, A, by({ open: n, lid: 'd' })); assert.equal(at('منى').bg, '#D9683A'); assert.deepEqual(says(at('مُنى')), ['م', 'ن', 'ى']);
  const l = at('christina').objs; assert.equal(new Set(l.map((o) => o.y)).size, 2); assert.ok(l[0].x < l[1].x); assert.ok(at('منى').objs[0].x > at('منى').objs[1].x); assert.equal(at('abcdefghijklm').objs.length, 10);
});

test('words made too big go down to what fits their place', () => {
  const p = pageOf(choc, 'lid'), wide = (k) => { const o = layPage(p, A, by({ open: 'عبدالرحمن', lid: 'a' }, { scale: () => k })).objs.find((x) => x.k === 'text'); return [...o.t].length * 0.5 * o.z; };
  assert.ok(wide(2) <= 210 * 0.56 + 0.2); assert.ok(wide(0.5) < wide(1));
});

test('every page of the two products is a document the server keeps as it is, with drawings that are never templates to pick', () => {
  for (const p of [book, choc]) for (const lang of ['ar', 'en']) {
    const vals = Object.fromEntries(p.areas.flatMap((a) => [{ ...a.question, key: a.page }, ...(a.question.more || [])]).map((q) => [q.key, q.kind === 'choice' ? q.choices.at(-1).value : q.kind === 'photo' ? '00000000-0000-4000-8000-000000000001' : 'سارة'.repeat(3).slice(0, q.max)])), mine = tpls.filter((t) => t.products.includes(p.key));
    assert.ok(mine.length && mine.every((t) => t.page && t.art.startsWith('<g>')));
    for (const a of p.areas) {
      const l = layPage(a.question.page, a, by(vals, { lang })), kept = cleanDoc({ v: 1, w: a.w, h: a.h, bg: l.bg, objs: l.objs }, { area: a, fonts: ['cairo', 'lalezar', 'aref-ruqaa'], templates: mine.map((t) => t.id), assets: [vals.photo || vals.snap] });
      assert.deepEqual(kept.objs.map((o) => [o.id, o.t, o.tpl, o.x, o.y, o.z]), l.objs.map((o) => [o.id, o.t, o.tpl, o.x, o.y, o.z]), p.key + ' ' + a.side); assert.equal(new Set(l.objs.map((o) => o.id)).size, l.objs.length);
    }
    const c = configOf({ shape: { shape: 'steps' }, areas: [], fonts: [], occasions: [], limits: {}, templates: mine.map((t) => ({ id: t.id, artwork: t.art, page: true, elements: [] })) }); assert.ok(c.templates.filter((t) => !t.part).every((t) => t.hid));
  }
});

test('the boxes beside a question are kept with the design, each with its own limit', () => {
  const pages = askedOf(book.areas.map((a) => ({ page_key: a.page, question: a.question }))); assert.deepEqual(pages.map((p) => p.key), ['cover', 'who', 'city', 'friend', 'gift', 'from', 'photo']);
  const a = { id: 'x', w: 210, h: 210 }, doc = cleanDoc({ v: 3, active: 'v1', variants: [{ id: 'v1', areas: [{ id: 'x', objs: [] }], order: ['x'], opts: { cover: 'سارة', who: 'f', from: 'ب'.repeat(40), 'from:z': '40', other: 'x' } }] }, { areas: [a], fonts: ['cairo'], assets: [], pages });
  assert.deepEqual(doc.variants[0].opts, { cover: 'سارة', who: 'f', from: 'ب'.repeat(20), 'from:z': '40' });
});

test('a line sits by its own font: higher or lower by what the font’s baseline is, and a font of the usual one stays where it was', () => {
  const p = pageOf(choc, 'lid'), at = (more) => layPage(p, A, by({ open: 'منى', lid: 'a' }, more)).objs.find((o) => o.k === 'text'), was = at();
  assert.equal(at({ sit: () => 0.36 }).y, was.y); assert.ok(Math.abs(at({ sit: () => 0.2 }).y - (was.y - 0.16 * was.z)) < 0.02); assert.ok(Math.abs(at({ sit: () => 0.49 }).y - (was.y + 0.13 * was.z)) < 0.02);
});
