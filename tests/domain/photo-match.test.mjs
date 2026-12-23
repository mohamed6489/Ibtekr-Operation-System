import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
// js/pages/photo-match.js (0290 — 2026-12-23-product-photo-search.md): the arithmetic of the search by a photo — a photo's 1,024 numbers as a
// print, the frames looked at in a picture, the nearest print and when «ده المنتج» is said.
const W = {}; new Function('self', 'module', readFileSync(new URL('../../app/js/pages/photo-match.js', import.meta.url), 'utf8'))(W, undefined); const M = W.IBPhotoMatch;
const seeded = (n) => { let a = n * 7919 + 13; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 - 0.5; }; };
const photo = (n) => { const r = seeded(n); return Float32Array.from({ length: M.FEATURES }, () => r()); };
const near = (v, k, n) => { const r = seeded(n); return v.map((x) => x + r() * k); };

test('a print: 256 numbers from −127 to 127, the same from the same photo, its 344 letters read back as they were', () => {
  const p = M.print(photo(1)); assert.equal(p.length, 256); assert.ok(p instanceof Int8Array); assert.equal(Math.max(...p.map(Math.abs)), 127); assert.deepEqual([...M.print(photo(1))], [...p]);
  const t = M.encode(p); assert.equal(t.length, M.LETTERS); assert.match(t, /^[A-Za-z0-9+/]+={0,2}$/); assert.deepEqual([...M.unpack(t)], [...p]);
  const q = M.print(photo(2)); assert.deepEqual([...M.unpack(t + M.encode(q))], [...p, ...q]); // many, one after the other
});
test('the arithmetic is pinned: another one is another VERSION (and a migration — product_print_model), or the prints on the database are of nothing', () => {
  assert.equal(M.VERSION, 'mnv3s-1'); const sql = readFileSync(new URL('../../supabase/migrations/0290_product_photos.sql', import.meta.url), 'utf8'); assert.ok(sql.includes("$$ select '" + M.VERSION + "'::text $$")); assert.ok(sql.includes('char_length(print) = ' + M.LETTERS));
  assert.deepEqual([...M.print(Float32Array.from({ length: M.FEATURES }, (_, i) => ((i * 37) % 101) - 50))].slice(0, 8), [-74, 78, -19, 28, 35, 29, -60, -24]);
});
test('what is no photo or no print is refused, never guessed', () => {
  assert.equal(M.print(null), null); assert.equal(M.print(new Float32Array(10)), null); assert.equal(M.print(new Float32Array(M.FEATURES)), null); assert.equal(M.print(Float32Array.from({ length: M.FEATURES }, () => NaN)), null);
  assert.equal(M.unpack('abc'), null); assert.equal(M.unpack('*'.repeat(344)), null); assert.equal(M.unpack('A'.repeat(344)), null); assert.equal(M.unpack('').length, 0);
});
test('the frames: the whole picture first, then the site\'s own shape at three sizes, all inside it', () => {
  const F = M.frames(1080, 2340); assert.deepEqual(F[0], [0, 0, 1080, 2340]); assert.ok(F.length > 20 && F.length < 80, String(F.length));
  F.slice(1).forEach(([x, y, w, h]) => { assert.ok(Math.abs(w / h - 7 / 8) < 0.001); assert.ok(x >= -0.01 && y >= -0.01 && x + w <= 1080.01 && y + h <= 2340.01); });
  assert.ok(M.frames(700, 800).length < 40); assert.deepEqual(M.frames(0, 10), []); assert.deepEqual(M.frames('x', 10), []);
});
test('the nearest: a product once, by its nearest photo; one that left the shop is out', () => {
  const V = [1, 2, 3, 4].map(photo); const P = V.map(M.print); const all = new Int8Array(4 * 256); P.forEach((p, i) => all.set(p, i * 256));
  const pk = M.pack([501, 502, 502, 503], all); assert.equal(pk.n, 4); let best = null; best = M.look(pk, M.print(near(V[2], 0.3, 9)), best); best = M.look(pk, M.print(photo(77)), best); // two frames: the better one counts
  const L = M.rank(pk, best); assert.deepEqual(L.map((x) => x.id).sort(), [501, 502, 503]); assert.equal(L[0].id, 502); assert.ok(L[0].score > 0.8, String(L[0].score)); assert.equal(M.rank(pk, best, (id) => id !== 502)[0].id === 502, false);
  assert.equal(M.pack([1, 2, 3], all.subarray(0, 512)).n, 2); assert.equal(M.pack([], new Int8Array(0)).n, 0); assert.deepEqual(M.rank(M.pack([], new Int8Array(0)), new Float32Array(0)), []);
});
test('«ده المنتج» only when it is clear; the products of one very photo together; else the nearest, or nothing', () => {
  const L = (...s) => s.map((score, i) => ({ id: 10 + i, score }));
  assert.deepEqual(M.verdict(L(0.93, 0.7)), { kind: 'sure', same: [10] }); assert.deepEqual(M.verdict(L(0.7, 0.6)), { kind: 'sure', same: [10] }); assert.deepEqual(M.verdict(L(0.7, 0.66)), { kind: 'unsure', same: [] });
  assert.deepEqual(M.verdict(L(0.93, 0.929, 0.928, 0.7)), { kind: 'sure', same: [10, 11, 12] }); assert.deepEqual(M.verdict(L(0.5)), { kind: 'unsure', same: [] }); assert.deepEqual(M.verdict(L(0.44)), { kind: 'none', same: [] }); assert.deepEqual(M.verdict([]), { kind: 'none', same: [] });
  assert.equal(M.verdict(Array.from({ length: 14 }, (_, i) => ({ id: i, score: 0.9 }))).kind, 'unsure'); // one photo on more than a dozen: the member picks
});
