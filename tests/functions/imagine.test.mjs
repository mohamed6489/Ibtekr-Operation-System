// «تخيّل مع ابتكر» — the pure rules of the public page's door (_shared/imagine.js; docs/superpowers/plans/2026-12-23-imagine.md phase 1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetOf, cleanQuery, publicItem, publicLook, rankLooks, rateTag, scoreLook, trackInput } from '../../supabase/functions/_shared/imagine.js';

const CFG = {
  rooms: [{ v: 'living', ar: 'غرفة معيشة' }],
  styles: [{ v: 'boho', ar: 'بوهيمي' }, { v: 'modern', ar: 'حديث' }, { v: 'rustic', ar: 'ريفي' }],
  colors: [{ v: 'warm', ar: 'دافي' }, { v: 'light', ar: 'فاتح' }],
  budgets: [{ v: 'value', ar: 'اقتصادي', min: 0, max: 40000 }, { v: 'premium', ar: 'فاخر', min: 40000, max: null }],
};

test('cleanQuery keeps the lists in force only', () => {
  assert.deepEqual(cleanQuery({ room: 'living', styles: ['boho', 'boho', 'punk', 5], colors: ['warm', '<x>'], budget: 'value' }, CFG),
    { room: 'living', styles: ['boho'], colors: ['warm'], budget: 'value' });
  assert.deepEqual(cleanQuery({ room: 'garage', budget: 'cheap' }, CFG), { room: null, styles: [], colors: [], budget: null });
  assert.deepEqual(cleanQuery(null, CFG), { room: null, styles: [], colors: [], budget: null });
});

test('budgetOf: «فيما فوق» has no max', () => {
  assert.deepEqual(budgetOf(CFG, 'value'), { min: 0, max: 40000 });
  assert.deepEqual(budgetOf(CFG, 'premium'), { min: 40000, max: null });
  assert.equal(budgetOf(CFG, 'nope'), null);
});

test('scoreLook: only the answered questions count', () => {
  const look = { styles: ['boho', 'rustic'], colors: ['warm'] };
  const all = { styles: [], colors: [], budget: null };
  assert.equal(scoreLook(look, 30000, all, CFG).pct, 100);
  assert.equal(scoreLook(look, 30000, { ...all, styles: ['modern'] }, CFG).pct, 0);
  assert.equal(scoreLook(look, 30000, { styles: ['boho'], colors: ['warm'], budget: 'value' }, CFG).pct, 100);
  // one of two styles = half the style weight
  assert.equal(scoreLook(look, 30000, { ...all, styles: ['boho', 'modern'] }, CFG).pct, 50);
  // up to 15% over the budget = half of its weight; more = none
  const r = scoreLook(look, 44000, { ...all, budget: 'value' }, CFG);
  assert.equal(r.pct, 50); assert.equal(r.inBudget, false);
  assert.equal(scoreLook(look, 60000, { ...all, budget: 'value' }, CFG).pct, 0);
  assert.equal(scoreLook(look, 90000, { ...all, budget: 'premium' }, CFG).inBudget, true);
});

test('publicItem: the public fields only, and only a product on sale with an https link', () => {
  const p = { id: 7, name: 'Sofa', price: '12000.00', image_url: 'https://ibtekr.club/a.jpg', permalink: 'https://ibtekr.club/product/sofa/', status: 'publish',
    stock_status: 'instock', vendor_id: 'v', raw: { x: 1 }, commission_rate: 20 };
  const it = publicItem(p, 'كنبة', { id: 7, x: 40, y: 60 });
  assert.deepEqual(Object.keys(it).sort(), ['id', 'image', 'in_stock', 'name', 'name_en', 'price', 'url', 'x', 'y']);
  assert.equal(it.name, 'كنبة'); assert.equal(it.price, 12000); assert.equal(it.x, 40);
  assert.equal(publicItem({ ...p, status: 'draft' }), null);
  assert.equal(publicItem({ ...p, trashed_at: '2026-12-01' }), null);
  assert.equal(publicItem({ ...p, permalink: 'http://ibtekr.club/x' }), null);
  assert.equal(publicItem({ ...p, permalink: 'javascript:alert(1)' }), null);
  assert.equal(publicItem({ ...p, image_url: 'http://x/a.jpg' }, null, null).image, null);
  assert.equal(publicItem({ ...p, stock_status: 'outofstock' }).in_stock, false);
  assert.equal(publicItem({ ...p, name: '<script>x' }).name, 'scriptx');
});

test('publicLook: no pieces or no picture = not shown; the total is the pieces\' prices', () => {
  const items = [{ price: 1000 }, { price: 2500 }, { price: null }];
  const l = publicLook({ id: 'a', title: 'x', room: 'living', styles: ['boho'], image_path: 'looks/a.jpg', created_by: 'u' }, items, 'https://signed/a', { pct: 80, reasons: ['style'], inBudget: true });
  assert.equal(l.total, 3500); assert.equal(l.pct, 80);
  assert.ok(!('image_path' in l) && !('created_by' in l));
  assert.equal(publicLook({ id: 'a' }, [], 'https://s'), null);
  assert.equal(publicLook({ id: 'a' }, items, null), null);
});

test('rankLooks: best fit first, ties keep the team\'s order', () => {
  assert.deepEqual(rankLooks([{ id: 1, pct: 50 }, { id: 2, pct: 90 }, { id: 3, pct: 50 }]).map((x) => x.id), [2, 1, 3]);
});

test('trackInput: names from the system only, never free text', () => {
  assert.deepEqual(trackInput({ kind: 'open' }, CFG), { kind: 'open', key: '' });
  assert.deepEqual(trackInput({ kind: 'style', key: 'boho' }, CFG), { kind: 'style', key: 'boho' });
  assert.deepEqual(trackInput({ kind: 'product', key: 123 }, CFG), { kind: 'product', key: '123' });
  assert.deepEqual(trackInput({ kind: 'look', key: '00000000-0000-4000-8000-0000000000a1' }, CFG), { kind: 'look', key: '000000000000400080000000000000a1' });
  assert.equal(trackInput({ kind: 'style', key: 'punk' }, CFG), null);
  assert.equal(trackInput({ kind: 'product', key: '01012345678901' }, CFG), null);
  assert.equal(trackInput({ kind: 'email', key: 'a@b' }, CFG), null);
});

test('rateTag: a hash that never carries the address, different per day and salt', async () => {
  const a = await rateTag('203.0.113.9', 's', '2026-12-23');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.ok(!a.includes('203'));
  assert.notEqual(a, await rateTag('203.0.113.9', 's', '2026-12-24'));
  assert.notEqual(a, await rateTag('203.0.113.9', 't', '2026-12-23'));
});
