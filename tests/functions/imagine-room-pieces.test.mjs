// «تخيّل» — the team's room prompt says each piece's size, count and colour (docs/superpowers/plans/2026-12-26-imagine-room-pieces.md)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colourOf, parseRoomGen, roomLines, roomPieces, roomPrompt } from '../../supabase/functions/_shared/imagine-room.js';

const CFG = { rooms: [{ v: 'living', en: 'Living room' }], styles: [], colors: [] }; // a room with no roles map at all (bug 1 of the old patch)
const CATS = new Map([[241, { id: 241, name: 'Furniture', parent_id: 0 }], [4106, { id: 4106, name: 'Pendants', parent_id: 42 }], [42, { id: 42, name: 'Lighting', parent_id: 0 }]]);
const ROWS = [
  { id: 1, name: 'Rattan Armchair', category_ids: [241], attrs: { size: ['70*80*90 cm'], colors: ['Beige'] } },
  { id: 2, name: 'Rattan Sofa', category_ids: [241], attrs: { size: ['200*90*80'], colors: ['Grey', 'Blue'] } },
  { id: 3, name: 'Pendant', category_ids: [4106], attrs: {} },
];

test('a request with no pieces is the one from before; pieces are counts 1–9 of its items', () => {
  const a = parseRoomGen({ room: 'living', items: [1, 2] }, CFG); assert.deepEqual(a.req.qty, {});
  const b = parseRoomGen({ room: 'living', items: [1, 2], pieces: [{ id: 1, qty: 3 }, { id: 9, qty: 2 }] }, CFG); assert.deepEqual(b.req.qty, { 1: 3 }, 'a piece not asked for is ignored');
  for (const pieces of [{}, [{ id: 1, qty: 0 }], [{ id: 1, qty: 1.5 }], [{ id: 1 }]]) assert.equal(parseRoomGen({ room: 'living', items: [1], pieces }, CFG).field, 'pieces');
});

test('one colour is said; many or none are not (decision 1 — the photo is the reference)', () => {
  assert.equal(colourOf(ROWS[0]), 'beige'); assert.equal(colourOf(ROWS[1]), null); assert.equal(colourOf(ROWS[2]), null);
  assert.equal(colourOf({ attrs: { colors: ['بيج'] } }), null, 'no letters to say');
});

test('the lines: reference order after the base, the count, size, place — no excluded words; a piece with no photo is words only', () => {
  const list = roomPieces([1, 2, 3], ROWS, CATS, { 2: 2 }, new Set([1, 3]));
  assert.deepEqual(list.map((p) => [p.id, p.qty, p.color, p.photo, p.place]), [[1, 1, 'beige', true, 'floor'], [2, 2, null, false, 'floor'], [3, 1, null, true, 'ceiling']]);
  const s = roomLines(list, true);
  assert.match(s, /image 2: one Rattan Armchair, beige, 70 × 80 × 90 cm/);
  assert.match(s, /no reference image — follow the words: two identical Rattan Sofa, 200 × 90 × 80 cm \(width × depth × height\) each/);
  assert.match(s, /image 3: one Pendant, hanging from the ceiling/);
  assert.doesNotMatch(s, /not an? /i);
  assert.equal(roomLines([], false), '');
});

test('the prompt carries the lines only when there are pieces; the old shape is unchanged without them', () => {
  const q = parseRoomGen({ room: 'living', items: [1] }, CFG).req;
  assert.equal(roomPrompt(q, CFG, 1, false).includes('The pieces —'), false);
  assert.ok(roomPrompt(q, CFG, 1, false, roomPieces([1], ROWS, CATS, {}, new Set([1]))).includes('The pieces — image 1: one Rattan Armchair'));
});
