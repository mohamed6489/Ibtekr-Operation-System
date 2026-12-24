import test from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
// docs/superpowers/plans/2026-12-23-imagine.md phase 3: the team page's pure rules — the lists' shape is 0291's imagine_list_ok
const R = loadUmd(new URL('../../app/js/pages/imagine-rules.js', import.meta.url));
const room = (v, ar = 'غرفة') => ({ v, ar, en: 'Room' });

test('listError: the shape imagine_list_ok accepts — codes unique, names 1–40 without <>, colours #RRGGBB 1–4, budgets from < to and «فيما فوق» last', () => {
  assert.equal(R.listError('rooms', [room('living'), room('bed')]), null);
  assert.match(R.listError('rooms', []), /اختيار واحد/);
  assert.match(R.listError('rooms', [room('living'), room('living')]), /الكود مكرر/);
  assert.match(R.listError('rooms', [room('Living')]), /الكود/);
  assert.match(R.listError('rooms', [room('a', '')]), /بالعربي/);
  assert.match(R.listError('styles', [{ v: 'x', ar: 'ب<ت' }]), /بالعربي/);
  assert.match(R.listError('rooms', Array.from({ length: 31 }, (_, i) => room('r' + i))), /30/);
  assert.equal(R.listError('colors', [{ v: 'warm', ar: 'دافي', sw: ['#D7A574', '#A86B43'] }]), null);
  assert.match(R.listError('colors', [{ v: 'warm', ar: 'دافي', sw: ['red'] }]), /#RRGGBB/);
  assert.equal(R.listError('budgets', [{ v: 'a', ar: 'أ', min: 0, max: 40000 }, { v: 'b', ar: 'ب', min: 40000, max: null }]), null);
  assert.match(R.listError('budgets', [{ v: 'a', ar: 'أ', min: 0, max: null }, { v: 'b', ar: 'ب', min: 1, max: 2 }]), /لآخر نطاق/);
  assert.match(R.listError('budgets', [{ v: 'a', ar: 'أ', min: 500, max: 100 }]), /أكبر من/);
  assert.match(R.listError('nope', [room('a')]), /مش معروفة/);
});

test('slugOf: a latin code from the English name, never one taken; Arabic only = item', () => {
  assert.equal(R.slugOf('Living Room', 'صالة', []), 'living-room');
  assert.equal(R.slugOf('Boho', 'بوهو', ['boho']), 'boho-2');
  assert.equal(R.slugOf('', 'اسكندنافي', ['item']), 'item-2');
  assert.match(R.slugOf('A'.repeat(60), '', []), /^[a-z0-9_-]{1,30}$/);
});

test('usedBy / lookIssues / dotOf: a value in use is known; a published look needs the picture, the room and a piece; a dot inside the picture', () => {
  const looks = [{ id: 1, room: 'living', styles: ['boho'], colors: ['warm'] }, { id: 2, room: 'bed', styles: [], colors: [] }];
  assert.equal(R.usedBy('rooms', 'living', looks).length, 1); assert.equal(R.usedBy('styles', 'boho', looks).length, 1); assert.equal(R.usedBy('budgets', 'mid', looks).length, 0);
  assert.deepEqual(R.lookIssues({ title: 'x', image_path: 'looks/a.png', room: 'living', items: [{ id: 1 }] }), []);
  assert.deepEqual(R.lookIssues({ title: '', image_path: null, room: '', items: [] }), ['العنوان', 'صورة الغرفة', 'نوع الغرفة', 'قطعة واحدة على الأقل']);
  assert.deepEqual(R.dotOf(50, 25, 200, 100), { x: 25, y: 25 });
  assert.deepEqual(R.dotOf(-10, 300, 200, 100), { x: 0, y: 100 });
  assert.equal(R.dotOf(1, 1, 0, 100), null);
});

test('statsOf: the counters summed by kind, named from the lists (an unknown value left out), the opens added up — no person', () => {
  const cfg = { rooms: [room('living', 'معيشة'), room('bed', 'نوم')], styles: [{ v: 'boho', ar: 'بوهيمي' }], colors: [], budgets: [] };
  const rows = [{ kind: 'open', key: '', n: 3 }, { kind: 'open', key: '', n: 4 }, { kind: 'room', key: 'living', n: 2 }, { kind: 'room', key: 'bed', n: 5 }, { kind: 'room', key: 'gone', n: 9 },
    { kind: 'style', key: 'boho', n: 1 }, { kind: 'look', key: 'ab', n: 2 }, { kind: 'product', key: '12', n: 6 }];
  const S = R.statsOf(rows, cfg);
  assert.equal(S.open, 7); assert.deepEqual(S.rooms, [['نوم', 5], ['معيشة', 2]]); assert.deepEqual(S.styles, [['بوهيمي', 1]]);
  assert.deepEqual(S.looks, [['ab', 2]]); assert.deepEqual(S.products, [['12', 6]]);
  assert.equal(R.lookKey('0E0A0000-0000-4000-8000-000000000001'), '0e0a0000000040008000000000000001');
});

test('statsOf: the two popups\' counters — opened, pictures made, put in the cart from any of the three ways, and the pieces tried the most (0306)', () => {
  const S = R.statsOf([{ kind: 'studio', key: '', n: 4 }, { kind: 'try', key: '', n: 2 }, { kind: 'try', key: '173671', n: 3 }, { kind: 'try', key: '170494', n: 5 }, { kind: 'made', key: '173671', n: 2 },
    { kind: 'cart', key: '', n: 1 }, { kind: 'cart_room', key: '', n: 2 }, { kind: 'cart_piece', key: '173671', n: 3 }], {});
  assert.deepEqual([S.studio, S.tries, S.made, S.carts], [4, 10, 2, 6]); assert.deepEqual(S.tried, [['170494', 5], ['173671', 3]]); // the opens with no piece chosen yet are not a piece
  const none = R.statsOf(null, null); assert.deepEqual([none.studio, none.tries, none.made, none.carts, none.tried], [0, 0, 0, 0, []]);
});
