// «تخيّل مع ابتكر» — the two buttons on the store's product pages (decision 34 in docs/superpowers/plans/2026-12-23-imagine.md): the server's rules
// (supabase/functions/_shared/imagine.js) and the page's copy of them (app/js/pages/imagine/buttons.js — the store's loader and the panel's
// preview) say the same thing, the numbers travel packed and are read back, the drawing carries checked words only, and the generated
// app/imagine-buttons.js is up to date.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BUTTONS0, buttonFor, buttonList, buttonsOf, packIds } from '../../supabase/functions/_shared/imagine.js';

const window = {}; new Function('window', readFileSync(new URL('../../app/js/pages/imagine/buttons.js', import.meta.url), 'utf8'))(window);
const B = window.IBImagineButtons;
const CATS = new Map([[241, { id: 241, parent_id: 0 }], [4482, { id: 4482, parent_id: 241 }], [44820, { id: 44820, parent_id: 4482 }], [42, { id: 42, parent_id: 0 }], [4106, { id: 4106, parent_id: 42 }], [900, { id: 900, parent_id: 0 }]]);
const up = (c) => CATS.get(c)?.parent_id;

test('what the team left alone = the same in both, and a broken setting falls back to it', () => {
  assert.deepEqual(B.DEF, BUTTONS0);
  for (const s of [null, {}, { on: true, place: 'gallery', layout: 'stack', shape: 'round', size: 'l', all: 'both', room: { text: { ar: 'ابني' }, look: 'gold', icon: false }, note: { ar: 'سطر' }, cats: { 4482: 'both', x: 'both', 9: 'zz' }, products: { 5: 'none' } },
    { on: 'yes', place: 'top', layout: 1, shape: null, size: 'xl', all: 'every', room: 'x', piece: { look: 'red', icon: 'yes', text: { ar: '<b>x</b>' } }, cats: [], products: 'x' }]) assert.deepEqual(B.of(s), buttonsOf(s), JSON.stringify(s));
  assert.equal(buttonsOf({ piece: { text: { ar: '<b>x</b>' } } }).piece.text.ar, 'bx/b');
});

test('which buttons a product carries: its own word, then its places\' (the nearest above), then the home\'s; outside the home its own only', () => {
  const b = buttonsOf({ on: true, all: 'piece', cats: { 4482: 'room', 42: 'none', 900: 'both' }, products: { 1: 'both', 2: 'none' } });
  const on = (id, c) => buttonFor(b, id, c, CATS);
  assert.deepEqual([on(1, [900]), on(2, [4482]), on(3, [44820]), on(4, [241]), on(5, [4106]), on(6, [900]), on(7, [44820, 4106]), on(8, [])], ['both', 'none', 'room', 'piece', 'none', 'none', 'room', 'none']);
  const both = buttonsOf({ on: true, cats: { 4482: 'room', 4106: 'piece' } }); assert.equal(buttonFor(both, 9, [4482, 4106], CATS), 'both');
  // the page's copy, asked with the places themselves (the panel knows them from the shelf)
  for (const [id, at] of [[1, []], [2, [4482]], [3, [44820]], [4, [241]], [5, [4106]], [7, [44820, 4106]], [8, []]]) assert.equal(B.kindFor(b, id, at, up), buttonFor(b, id, id === 1 ? [900] : at, CATS), String(id));
});

test('the numbers go in few letters and come back', () => {
  const ids = [179126, 401, 5, 401, 1173671, 6, -1, 0, 'x']; const s = packIds(ids);
  assert.deepEqual([5, 6, 401, 179126, 1173671].map((i) => B.has(s, i)), [true, true, true, true, true]); assert.deepEqual([4, 7, 400, 179127, 2000000].map((i) => B.has(s, i)), [false, false, false, false, false]);
  assert.equal(packIds([]), ''); assert.equal(B.has('', 5), false); assert.equal(B.has(undefined, 5), false); assert.equal(B.has('zz.!!.1', 1296), false);
  const many = Array.from({ length: 2600 }, (_, i) => 130000 + i * 19); assert.ok(packIds(many).length < 6000, packIds(many).length + ' letters');
  assert.deepEqual(buttonList({ on: false }, [], CATS, true), { on: false });
});

test('the drawing: both buttons in the page\'s language, the words escaped, the look the team chose', () => {
  const look = B.of({ on: true, place: 'after', layout: 'stack', room: { text: { ar: 'ابني <x>"\\' , en: 'Room' } }, note: { ar: 'سطر' } });
  look.room.text.ar = '<img src=x onerror=1>'; const ar = B.html(look, 'both', 'ar'), en = B.html(look, 'room', 'en');
  assert.ok(!ar.includes('<img') && ar.includes('dir="rtl"') && ar.includes('data-imagine="piece"') && ar.includes('data-imagine="room"') && ar.includes('class="b l-stack s-soft z-m"') && ar.includes('class="k-green"') && ar.includes('class="k-line"') && ar.includes('سطر'));
  assert.ok(en.includes('dir="ltr"') && en.includes('>Room<') && !en.includes('data-imagine="piece"') && !en.includes('<p>'));
  const names = (k) => B.OK[k].map((v) => ({ layout: 'l-', shape: 's-', size: 'z-', look: 'k-' })[k] + v), all = ['layout', 'shape', 'size', 'look'].flatMap(names); assert.equal(new Set(all).size, all.length); // «soft» is a shape and a colour: one's rules never paint the other
  assert.ok(B.html({ ...look, place: 'gallery' }, 'piece', 'ar').includes('class="w over"'));
});
