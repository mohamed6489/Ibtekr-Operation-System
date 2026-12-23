import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient } from './stub-supabase.mjs';
// product-photos.js (0290 — 2026-12-23-product-photo-search.md) against a stub client: the four RPCs and the two woo-sync calls, the refusals
// in words the page knows, the prints — every page of them once, then only what was prepared since, kept in the browser —, and the ones a
// device reads for itself, beside the team's, for a member who may only see the products.
const src = readFileSync(new URL('../../app/js/adapter/product-photos.js', import.meta.url), 'utf8'); const match = readFileSync(new URL('../../app/js/pages/photo-match.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v)); const PRINT = (k) => btoa(String.fromCharCode(...Array.from({ length: 256 }, (_, i) => (i * k) % 120)));
// IndexedDB as far as it is used here: one store, get and put
function shelf(box = {}) { return { box, open: () => { const q = {}; queueMicrotask(() => { const db = { createObjectStore() {}, close() {}, transaction: () => { const t = { objectStore: () => ({ get: (k) => { const g = {}; queueMicrotask(() => { g.result = box[k]; g.onsuccess(); }); return g; }, put: (v, k) => { box[k] = v; queueMicrotask(() => t.oncomplete && t.oncomplete()); } }) }; return t; } }; q.result = db; if (!box.made) { box.made = true; q.onupgradeneeded(); } q.onsuccess(); }); return q; } }; }
function load(responses, db) {
  const stub = stubClient({ responses }); let now = Date.parse('2026-12-23T10:00:00Z'); class D extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
  const window = { IBSupabase: { client: stub.client }, indexedDB: db || shelf() }; const ctx = { window, Date: D, Promise, Map, Int8Array, atob, btoa, queueMicrotask, self: window };
  runInNewContext(match, ctx); runInNewContext(src, ctx); return { A: window.IBProductPhotos, stub, tick: (ms) => { now += ms; }, asks: () => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === 'product_prints_pack').map((c) => c.args[1]) };
}
const ok = (data) => ({ data, error: null }); const pack = (rows, at = '2026-12-23T10:00:00.000Z') => ok({ model: 'mnv3s-1', n: rows.length, after: rows.length ? rows[rows.length - 1][0] : null, at, ids: rows.map((r) => r[1]), prints: rows.map((r) => r[2]).join('') });

test('the counts, the photos still to prepare, a print written — as the database answers them', async () => {
  const { A, stub } = load({ 'rpc:product_photos_state': ok([{ total: 10, ready: 4, bad: 1, unread: 2, writer: true }]), 'rpc:product_photos_next': ok([{ id: 9, url: 'https://x/a.webp', product_id: 501 }]), 'rpc:product_prints_put': ok(1) });
  assert.deepEqual(plain(await A.state()), { ok: true, total: 10, ready: 4, bad: 1, unread: 2, writer: true }); assert.equal((await load({ 'rpc:product_photos_state': ok([{ total: 10, ready: 4, bad: 1, unread: 2 }]) }).A.state()).writer, false);
  assert.deepEqual(plain(await A.next(24, 50, true)), { ok: true, rows: [{ id: 9, url: 'https://x/a.webp', product: 501 }], had: 0 }); await A.next();
  assert.deepEqual(plain(await A.put('mnv3s-1', [{ id: 9, print: 'x' }], [8])), { ok: true, n: 1 }); await A.put('mnv3s-1', [], []);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'rpc').map((c) => c.args), [['product_photos_state', {}], ['product_photos_next', { p_limit: 24, p_before: 50, p_again: true }], ['product_photos_next', { p_limit: 48, p_before: null, p_again: false }],
    ['product_prints_put', { p_model: 'mnv3s-1', p_rows: [{ id: 9, print: 'x' }], p_bad: [8] }], ['product_prints_put', { p_model: 'mnv3s-1', p_rows: [], p_bad: null }]]);
});
test('the photos themselves by their addresses, in their order; one the site did not give is null', async () => {
  const { A, stub } = load({ 'fn:woo-sync': (o) => (o.body.action === 'thumbs' ? ok({ images: [{ url: 'https://x/b.webp', type: null, data: null }, { url: 'https://x/a.webp', type: 'image/webp', data: 'QQ==' }] }) : ok({ read: 300, down: false })) });
  assert.deepEqual(plain(await A.bytes(['https://x/a.webp', 'https://x/b.webp'])), { ok: true, images: [{ type: 'image/webp', data: 'QQ==' }, null] }); assert.deepEqual(plain(await A.readSite()), { ok: true, read: 300, down: false });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body), [{ action: 'thumbs', urls: ['https://x/a.webp', 'https://x/b.webp'], whole: true }, { action: 'product_photos' }]);
});
test('a refusal is said, never thrown: not on the database yet · not this member\'s · the site · the line', async () => {
  const err = (code, message = '') => ({ data: null, error: { code, message } }); const no = (status) => ({ data: null, error: { context: { status } } });
  assert.equal((await load({ 'rpc:product_photos_state': err('PGRST202') }).A.state()).reason, 'not_ready'); assert.equal((await load({ 'rpc:product_photos_state': err('42501') }).A.state()).reason, 'forbidden'); assert.equal((await load({ 'rpc:product_photos_next': err('57014') }).A.next()).reason, 'network');
  assert.equal((await load({ 'rpc:product_prints_put': err('22023', 'invalid: model') }).A.put('old', [], [])).reason, 'model'); assert.equal((await load({ 'fn:woo-sync': no(401) }).A.readSite()).reason, 'forbidden'); assert.equal((await load({ 'fn:woo-sync': no(502) }).A.bytes(['u'])).reason, 'woo_down');
  assert.equal((await load({ 'rpc:product_photos_state': () => { throw new Error('gone'); } }).A.state()).reason, 'network');
});
test('the prints: every page once, kept in the browser, then only what was prepared since — two searches at once ask once', async () => {
  const all = Array.from({ length: 3001 }, (_, i) => [i + 1, 500 + (i % 7), PRINT(1 + (i % 5))]); let later = [];
  const box = shelf(); const answers = { 'rpc:product_prints_pack': (a) => (a.p_since ? pack(later, '2026-12-23T10:05:00.000Z') : pack(all.filter((r) => r[0] > a.p_after).slice(0, a.p_limit))) };
  const x = load(answers, box); const [a, b] = await Promise.all([x.A.prints('mnv3s-1'), x.A.prints('mnv3s-1')]); assert.equal(a.ids.length, 3001); assert.equal(a.prints.length, 3001 * 256); assert.equal(b.ids.length, 3001); assert.deepEqual(plain(x.asks()), [{ p_since: null, p_after: 0, p_limit: 3000 }, { p_since: null, p_after: 3000, p_limit: 3000 }]);
  await x.A.prints('mnv3s-1'); assert.equal(x.asks().length, 2); // a minute has not passed
  later = [[4000, 900, PRINT(3)]]; const c = await x.A.prints('mnv3s-1', true); assert.deepEqual(plain(x.asks()[2]), { p_since: '2026-12-23T09:58:00.000Z', p_after: 0, p_limit: 3000 }); assert.equal(c.ids.length, 3002); assert.equal(c.ids[3001], 900); assert.equal(c.prints[3001 * 256 + 1], 3);
  await new Promise((r) => setTimeout(r, 5)); assert.equal(box.box.prints.ids.length, 3002);
  // another visit: what the browser kept, and what is new since — not the whole of it
  later = []; const y = load(answers, box); const d = await y.A.prints('mnv3s-1'); assert.equal(d.ids.length, 3002); assert.equal(y.asks().length, 1); assert.equal(y.asks()[0].p_since, '2026-12-23T10:03:00.000Z');
  // a week later, or another engine: the whole again
  const z = load(answers, box); z.tick(8 * 24 * 3600 * 1000); await z.A.prints('mnv3s-1'); assert.equal(z.asks()[0].p_since, null); assert.equal((await load(answers, box).A.prints('other-9')).reason, 'model');
});
test('the line down: the prints in hand serve; with none the refusal is said; an answer that is no prints is not kept', async () => {
  let down = false; const x = load({ 'rpc:product_prints_pack': () => (down ? { data: null, error: { code: '', message: 'x' } } : pack([[1, 501, PRINT(2)]])) }); await x.A.prints('mnv3s-1'); down = true; assert.equal((await x.A.prints('mnv3s-1', true)).ids.length, 1);
  assert.equal((await load({ 'rpc:product_prints_pack': { data: null, error: { code: '' } } }).A.prints('mnv3s-1')).reason, 'network'); const bad = shelf(); assert.equal((await load({ 'rpc:product_prints_pack': ok({ model: 'mnv3s-1', n: 1, ids: [1], prints: 'abc', at: 'x' }) }, bad).A.prints('mnv3s-1')).ok, false); assert.equal(bad.box.prints, undefined);
  const none = load({ 'rpc:product_prints_pack': pack([]) }); assert.deepEqual([(await none.A.prints('mnv3s-1')).ids.length], [0]); // nothing prepared yet
  const blocked = load({ 'rpc:product_prints_pack': pack([[1, 501, PRINT(2)]]) }, { open: () => { throw new Error('private window'); } }); assert.equal((await blocked.A.prints('mnv3s-1')).ids.length, 1);
});
test('a member who may only see the products: what this device read for itself stands beside the team\'s, is not asked for again, and goes once the team has it', async () => {
  const wait = () => new Promise((r) => setTimeout(r, 5)); const box = shelf(); let todo = [[60, 'c'], [50, 'b'], [40, 'a']]; let team = [[1, 501, PRINT(2)]];
  const answers = { 'rpc:product_prints_pack': (a) => (a.p_since ? pack([]) : pack(team)), 'rpc:product_photos_next': (a) => ok(todo.filter((r) => a.p_before == null || r[0] < a.p_before).slice(0, a.p_limit).map(([id, n]) => ({ id, url: 'https://x/' + n + '.webp', product_id: 900 + id }))) };
  const x = load(answers, box); assert.deepEqual(plain(await x.A.next(2, null, false, 'mnv3s-1')).rows.map((r) => r.id), [60, 50]);
  assert.deepEqual(plain(await x.A.own('mnv3s-1', [{ id: 60, product: 960, print: PRINT(3) }], [50])), { ok: true, n: 1 }); assert.deepEqual(plain(await x.A.next(5, null, false, 'mnv3s-1')), { ok: true, rows: [{ id: 50, url: 'https://x/b.webp', product: 950 }, { id: 40, url: 'https://x/a.webp', product: 940 }], had: 1 });
  let p = await x.A.prints('mnv3s-1'); assert.deepEqual(plain(p.ids), [501, 960]); assert.deepEqual([p.prints.length, p.prints[1], p.prints[256 + 1]], [512, 2, 3]); assert.equal((await x.A.prints('mnv3s-1')).prints, p.prints); // the same numbers while nothing changed: the search packs them once
  await x.A.own('mnv3s-1', [{ id: 40, product: 940, print: PRINT(4) }], [50]); p = await x.A.prints('mnv3s-1'); assert.deepEqual(plain(p.ids), [501, 960, 940]); await x.A.own('mnv3s-1', [], [50]); assert.deepEqual(plain(await x.A.next(5, null, false, 'mnv3s-1')).rows, []); // not given three times: left
  assert.equal(x.stub.calls.some((c) => c.op === 'rpc' && c.args[0] === 'product_prints_put'), false); await wait();
  // another visit has them; a list longer than a page is gone through to what is new in it
  const y = load(answers, box); assert.deepEqual(plain((await y.A.prints('mnv3s-1')).ids), [501, 960, 940]); todo = Array.from({ length: 230 }, (_, i) => [1000 - i, 'n']); const w = load({ ...answers }, box); await w.A.own('mnv3s-1', todo.slice(0, 220).map(([id]) => ({ id, product: 900 + id, print: PRINT(1) })), []);
  assert.deepEqual(plain(await w.A.next(4, null, false, 'mnv3s-1')).rows.map((r) => r.id), [780, 779, 778, 777]); assert.deepEqual(plain(w.stub.calls.filter((c) => c.args && c.args[0] === 'product_photos_next').map((c) => c.args[1])), [{ p_limit: 200, p_before: null, p_again: false }, { p_limit: 200, p_before: 801, p_again: false }]);
  // the team has them all: this device's own go, and the next search reads the team's again
  const asks = y.asks().length; team = [[1, 501, PRINT(2)]]; await y.A.settle('mnv3s-1'); assert.deepEqual(plain((await y.A.prints('mnv3s-1')).ids), [501]); assert.equal(y.asks().length, asks + 1); await wait(); assert.deepEqual(plain(box.box.own.photos), []); await y.A.settle('mnv3s-1'); await y.A.prints('mnv3s-1'); assert.equal(y.asks().length, asks + 1);
  // another engine's are not compared; what is no print is not kept
  assert.equal((await load(answers, shelf({ made: true, own: { model: 'old-1', photos: [1], ids: [2], prints: new Int8Array(256), miss: {} } })).A.prints('mnv3s-1')).ids.length, 1); assert.equal((await load(answers).A.own('mnv3s-1', [{ id: 1, product: 2, print: 'abc' }], [])).ok, false);
});
