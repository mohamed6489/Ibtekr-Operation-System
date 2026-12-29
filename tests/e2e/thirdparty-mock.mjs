// «الطرف التالت» (0329 — brief-bundles-thirdparty-seller-28-dec.md §2.2) on the stand-in: the four shops tp_stores, the matching
// tp_products, the rates tp_rates and the shop's own order refs tp_orders — read under their RLS (thirdparty.view for the work,
// sensitive.commission for the four numbers that are money), written through the RPCs only (thirdparty.manage, and the price with
// sensitive.commission too). The replies have the shape of 0329's functions after the review's H1: a member without the commission
// gets rate = null / rates = [] / margin_pct = null, exactly as the server hands them back (rule D13). Every write is recorded in
// mock.tp.writes ({ fn, args }), so a spec can check what the page actually sent. Opt-in rows: opts.thirdparty replaces the seeded
// stores / products / rates / orders it names; opts.tpMissing = a project before 0329 (404 PGRST202 / PGRST205).
import { cairoDay } from './cairo.mjs'; // the day a rate starts from is Cairo's, like every day in the app
const copy = (x) => JSON.parse(JSON.stringify(x));
const KEYS = ['amazon', 'noon', 'jumia', 'etsy'];
const STATES = ['connected', 'needs_link', 'errors', 'unsupported'];
const COLS = {
  tp_rates: ['id', 'store_id', 'category_id', 'pct', 'since'],
  tp_orders: ['id', 'store_id', 'external_id', 'order_id', 'url', 'status_platform', 'status_ours', 'fault', 'ship_by', 'at'],
};
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

export function thirdpartyState(opts) {
  if (opts && opts.tpMissing) return null;
  const o = (opts && opts.thirdparty) || {};
  const at = new Date(Date.now() - 3600e3).toISOString(); // «آخر مزامنة» an hour ago
  const seed = [
    { key: 'amazon', state: 'connected', last_sync_at: at, last_error: null, settings: { status_map: { 'قيد الانتظار': 'Pending', 'جاري التنفيذ': 'Unshipped', 'جاهز للشحن': 'Unshipped', 'قيد الشحن': 'Shipped', 'مكتمل': 'Shipped', 'ملغي': 'Canceled', 'فشل': 'Canceled' } } },
    { key: 'noon', state: 'needs_link', last_sync_at: null, last_error: 'مفتاح الربط مش متسجل — اربط من الإعدادات › الربط بالمنصات.', settings: {} },
    { key: 'jumia', state: 'needs_link', last_sync_at: null, last_error: null, settings: {} },
    { key: 'etsy', state: 'needs_link', last_sync_at: null, last_error: null, settings: {} },
  ];
  return {
    stores: copy(o.stores || seed).map((s, i) => ({ id: i + 1, paused: false, updated_at: at, updated_by: null, ...s })),
    // the products of ours that are matched to a shop: one «مطابق» and one «محتاجة مراجعة» on Amazon (the brief's seed)
    products: copy(o.products || [
      { store_id: 1, product_id: 9001, channel_sku: 'AMZ-9001', asin: 'B0MOCK001', barcode: null, channel_name: 'كيس مخمل', method: 'sku', state: 'matched', price: 1539, commission_pct: 15, margin_pct: 20.02, maker_price: 900, price_at: at },
      { store_id: 1, product_id: 9002, channel_sku: 'AMZ-9002', asin: null, barcode: null, channel_name: 'ستارة كتان', method: 'name', state: 'review', price: null, commission_pct: null, margin_pct: null, maker_price: null, price_at: null },
    ]).map((p, i) => ({ id: i + 1, created_at: at, updated_at: at, price_by: null, ...p })),
    rates: copy(o.rates || [{ store_id: 1, category_id: null, pct: 15, since: '2026-12-01' }]).map((r, i) => ({ id: i + 1, ...r })),
    orders: copy(o.orders || [{ store_id: 1, external_id: '171-1', order_id: 181668, url: 'https://sellercentral.amazon.eg/orders/171-1', status_platform: 'Shipped', status_ours: 'قيد الشحن', fault: null, ship_by: null, at }]).map((x, i) => ({ id: i + 1, ...x })),
    prices: [], seq: 0, writes: [],
  };
}

export function thirdpartyRoute(c) {
  const { method, path, url, hd, u, hasPerm, isAdmin, json, mock, route } = c;
  const T = mock.tp;
  const rpc = /^\/rest\/v1\/rpc\/(tp_state|tp_store|tp_products_list|tp_rate_set|tp_product_link|tp_product_unlink|tp_product_confirm|tp_product_link_ref|tp_product_unlink_ref|tp_product_variations|tp_price_set|tp_status_push)$/.exec(path);
  const tbl = /^\/rest\/v1\/(tp_rates|tp_orders)$/.exec(path);
  const fnPull = method === 'POST' && path === '/functions/v1/thirdparty'; // T2 (0353): the server's pull of a shop's catalogue
  if (!rpc && !tbl && !fnPull) return null;
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  if (!T) return rpc ? refuse(404, 'PGRST202', 'Could not find the function public.' + rpc[1] + ' in the schema cache')
    : refuse(404, 'PGRST205', 'Could not find the table \'public.' + tbl[1] + '\' in the schema cache');
  if (!u || u.status !== 'active') return refuse(401, '42501', 'permission denied');
  const view = hasPerm(u, 'thirdparty.view') !== 'N';
  const manage = hasPerm(u, 'thirdparty.manage') === 'F';
  const comm = isAdmin(u) || hasPerm(u, 'sensitive.commission') === 'F'; // the four numbers that are money (review H1)
  const b = (() => { try { return c.body(); } catch (e) { return {}; } })();
  const now = () => { T.seq += 1; return new Date(Date.now() + T.seq).toISOString(); };
  const sid = (key) => { const s = T.stores.find((x) => x.key === key); return s ? s.id : null; };
  const rateOf = (id) => { const r = T.rates.filter((x) => x.store_id === id && x.category_id == null).sort((x, y) => (x.since < y.since ? 1 : -1)); return r[0] || null; };
  const counts = (id) => ({
    products: T.products.filter((p) => p.store_id === id).length,
    review: T.products.filter((p) => p.store_id === id && p.state !== 'matched').length,
    orders: T.orders.filter((o) => o.store_id === id).length,
    faults: T.orders.filter((o) => o.store_id === id && o.fault != null).length,
  });
  // T2 (0353): the function `thirdparty` — products_pull reads the shop (Jumia here) and writes the matching: one row matched by its SKU,
  // one for review by its name, one the shop has and we do not («مش لاقيينه», no product of ours) — the shape of the real answer
  if (fnPull) {
    if (!(isAdmin(u) || manage)) return json(403, { error: 'forbidden' });
    if (b.action !== 'products_pull') return json(400, { error: 'unknown_action' });
    if (!KEYS.includes(b.store)) return json(400, { error: 'invalid', field: 'store' });
    if (b.store !== 'jumia') return json(400, { error: 'not_supported', store: b.store });
    const id = sid('jumia'); const at0 = now();
    const rows = [
      { channel_ref: 'v-9001', product_id: 9001, variation_id: null, channel_sku: 'IBT-9001', channel_name: 'كيس مخمل', method: 'sku', state: 'matched', channel_image: 'https://jumia.mock/9001.jpg' },
      { channel_ref: 'v-9002', product_id: 9002, variation_id: null, channel_sku: 'JUM-9002', channel_name: 'ستاره كتان', method: 'name', state: 'review', channel_image: null },
      { channel_ref: 'v-7777', product_id: null, variation_id: null, channel_sku: 'JUM-7777', channel_name: 'حاجة مش عندنا', method: 'none', state: 'unmatched', channel_image: 'https://jumia.mock/7777.jpg' },
    ];
    for (const r of rows) {
      const have = T.products.find((p) => p.store_id === id && p.channel_ref === r.channel_ref);
      // a row the member decided keeps its link over every pull (review T2-v2 H1) — only the shop's own columns are written
      if (have && (have.confirmed_at != null || have.link_refused === true)) {
        Object.assign(have, { channel_sku: r.channel_sku, channel_name: r.channel_name, channel_image: r.channel_image, seen_at: at0, updated_at: at0, gone: false });
        continue;
      }
      if (have) Object.assign(have, r, { seen_at: at0, updated_at: at0, gone: false });
      else T.products.push({ id: T.products.length + 1, store_id: id, asin: null, barcode: null, price: null, commission_pct: null, margin_pct: null, maker_price: null, price_at: null, price_by: null, created_at: at0, updated_at: at0, ...r });
    }
    T.stores.forEach((s) => { if (s.key === 'jumia') Object.assign(s, { state: 'connected', last_sync_at: at0, last_error: null }); });
    T.writes.push({ fn: 'products_pull', args: copy(b) });
    return json(200, { ok: true, store: 'jumia', shop: { id: 'shop-eg', name: 'Ibtekr EG', country: 'EG' }, read: 3, pages: 1, matched: 1, review: 1, unmatched: 1, stopped: 'done', next: null });
  }
  const productName = (id) => { const p = (mock.products || []).find((x) => x.id === id); return p ? { sku: p.sku, name: p.name, image: p.image_url || null } : { sku: null, name: 'منتج ' + id, image: null }; };

  if (rpc) {
    const fn = rpc[1];
    if (!view) return refuse(403, '42501', 'forbidden');
    if (fn === 'tp_state') {
      return json(200, { at: now(),
        stores: T.stores.slice().sort((x, y) => (x.key < y.key ? -1 : 1)).map((s) => ({ key: s.key, state: s.state, paused: s.paused, last_sync_at: s.last_sync_at,
          last_error: s.last_error, ...counts(s.id), rate: comm ? (rateOf(s.id) || {}).pct ?? null : null })),
        kpis: { stores_connected: T.stores.filter((s) => s.state === 'connected').length, orders_30: T.orders.length,
          products: T.products.length, review: T.products.filter((p) => p.state !== 'matched').length, faults: T.orders.filter((o) => o.fault != null).length } });
    }
    if (fn === 'tp_store') {
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const s = T.stores.find((x) => x.key === b.p_store);
      return json(200, s ? { key: s.key, state: s.state, paused: s.paused, last_sync_at: s.last_sync_at, last_error: s.last_error,
        settings: comm ? s.settings : {}, rates: comm ? T.rates.filter((r) => r.store_id === s.id).sort((x, y) => (x.since < y.since ? 1 : -1)).map((r) => ({ category_id: r.category_id, pct: r.pct, since: r.since })) : [],
        counts: counts(s.id) } : {});
    }
    if (fn === 'tp_products_list') {
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const id = sid(b.p_store);
      const q = b.p_q == null ? null : String(b.p_q).toLowerCase();
      const lim = Math.min(Math.max(Number(b.p_limit) || 200, 1), 1000);
      const rows = T.products.filter((p) => p.store_id === id && (b.p_state == null || p.state === b.p_state))
        // 0353: a row with no product of ours (the pull's «مش لاقيينه») is listed by the shop's own name, with the shop's row and image
        .map((p) => ({ p, pr: p.product_id == null ? { sku: null, name: p.channel_name, image: null } : productName(p.product_id) }))
        .filter(({ p, pr }) => q == null || [p.channel_sku, pr.sku, pr.name, p.channel_name].some((x) => x && String(x).toLowerCase().includes(q)))
        .slice(0, lim).map(({ p, pr }) => ({ channel_sku: p.channel_sku, asin: p.asin, barcode: p.barcode, channel_name: p.channel_name, state: p.state, method: p.method,
            product_id: p.product_id, variation_id: p.variation_id ?? null, channel_ref: p.channel_ref ?? null, channel_image: p.channel_image ?? null,
            product_sku: pr.sku, product_name: pr.name, product_image: pr.image, price: p.price,
            // the row's own marks, as 0353's tp_products_list answers them (review T2-v3: the mock left them out, so «الربط مرفوض» never showed)
            seen_at: p.seen_at ?? null, gone: !!p.gone, link_refused: !!p.link_refused, confirmed_at: p.confirmed_at ?? null,
            margin_pct: comm ? p.margin_pct : null, at: p.updated_at }));
      return json(200, rows);
    }
    if (!manage) return refuse(403, '42501', 'forbidden');
    if (fn === 'tp_rate_set') {
      if (!comm) return refuse(403, '42501', 'forbidden');
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const pct = Number(b.p_pct); if (!(pct >= 0 && pct < 100)) return refuse(400, '22023', 'invalid: pct');
      const id = sid(b.p_store); const since = b.p_since || cairoDay(0); // the server writes the day it was set on, Cairo's
      const row = { id: T.rates.length + 1, store_id: id, category_id: b.p_category == null ? null : Number(b.p_category), pct, since };
      T.rates = T.rates.filter((r) => !(r.store_id === id && r.category_id === row.category_id && r.since === since)).concat([row]);
      T.writes.push({ fn, args: copy(b) }); return json(200, row);
    }
    if (fn === 'tp_product_link') {
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const id = sid(b.p_store); const pid = Number(b.p_product);
      if (!pid) return refuse(400, '22023', 'invalid: product');
      const method = b.p_method || 'manual'; if (!['sku', 'barcode', 'name', 'manual'].includes(method)) return refuse(400, '22023', 'invalid: method');
      if (String(b.p_sku || '').length > 80 || String(b.p_asin || '').length > 40 || String(b.p_barcode || '').length > 40 || String(b.p_name || '').length > 300) return refuse(400, '22023', 'invalid: sku');
      const have = T.products.find((p) => p.store_id === id && p.product_id === pid);
      const row = have || { id: T.products.length + 1, store_id: id, product_id: pid, price: null, commission_pct: null, margin_pct: null, maker_price: null, price_at: null, price_by: null, created_at: now() };
      Object.assign(row, { channel_sku: b.p_sku || null, asin: b.p_asin || null, barcode: b.p_barcode || null, channel_name: b.p_name || null, method, state: 'matched', updated_at: now() });
      if (!have) T.products.push(row);
      T.writes.push({ fn, args: copy(b) }); return json(200, { product_id: pid, state: 'matched' });
    }
    if (fn === 'tp_product_unlink') {
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const id = sid(b.p_store); const pid = Number(b.p_product);
      const n = T.products.filter((p) => p.store_id === id && p.product_id === pid && p.channel_ref == null).length;
      if (!n) return refuse(404, 'P0002', 'not found');
      T.products = T.products.filter((p) => !(p.store_id === id && p.product_id === pid && p.channel_ref == null));
      T.writes.push({ fn, args: copy(b) }); return json(200, { removed: n });
    }
    // v2 (review T2-v1): the admin's three decisions on a row the pull wrote — by the row's own ref
    if (fn === 'tp_product_confirm' || fn === 'tp_product_link_ref' || fn === 'tp_product_unlink_ref') {
      if (!manage) return refuse(403, '42501', 'forbidden');
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const id = sid(b.p_store); const ref = String(b.p_ref || '');
      const row = T.products.find((p) => p.store_id === id && p.channel_ref === ref);
      if (!row) return refuse(400, '22023', 'invalid: ref');
      if (fn === 'tp_product_confirm') {
        if (!row.product_id) return refuse(400, '22023', 'invalid: ref');
        Object.assign(row, { state: 'matched', method: 'manual', confirmed_at: now(), link_refused: false });
        T.writes.push({ fn, args: copy(b) }); return json(200, { product_id: row.product_id, state: row.state, method: row.method });
      }
      if (fn === 'tp_product_link_ref') {
        const pid = Number(b.p_product);
        if (!pid || !(mock.products || []).some((p) => p.id === pid)) return refuse(400, '22023', 'invalid: product');
        Object.assign(row, { product_id: pid, variation_id: b.p_variation || null, state: 'matched', method: 'manual', confirmed_at: now(), link_refused: false, gone: false });
        T.writes.push({ fn, args: copy(b) }); return json(200, { product_id: pid, variation_id: row.variation_id, state: 'matched', method: 'manual' });
      }
      Object.assign(row, { product_id: null, variation_id: null, method: 'none', state: 'unmatched', link_refused: true, confirmed_at: null });
      T.writes.push({ fn, args: copy(b) }); return json(200, { ref, state: 'unmatched', refused: true });
    }
    if (fn === 'tp_product_variations') {
      if (!manage) return refuse(403, '42501', 'forbidden');
      const pid = Number(b.p_product);
      if (!pid) return refuse(400, '22023', 'invalid: product');
      const rows = (mock.products || []).filter((p) => p.type === 'variation' && Number((p.raw || {}).parent_id) === pid
        && p.status !== 'trash' && !p.trashed_at && p.lang !== 'ar')
        .map((p) => ({ id: p.id, sku: p.sku, name: p.name, attrs: p.attrs || null, price: p.price, regular_price: p.regular_price || null, stock_status: p.stock_status || null, image_url: p.image_url || null }));
      T.writes.push({ fn, args: copy(b) });
      return json(200, rows);
    }
    if (fn === 'tp_price_set') {
      if (!comm) return refuse(403, '42501', 'forbidden'); // the price is computed from the commission (review H1-5)
      if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
      const id = sid(b.p_store); const pid = Number(b.p_product);
      const row = T.products.find((p) => p.store_id === id && p.product_id === pid);
      if (!row) return refuse(400, '22023', 'invalid: not linked');
      const price = Number(b.p_price); if (!(price > 0)) return refuse(400, '22023', 'invalid: price');
      const cm = b.p_commission == null ? null : Number(b.p_commission); if (cm != null && !(cm >= 0 && cm < 100)) return refuse(400, '22023', 'invalid: commission');
      Object.assign(row, { price, commission_pct: cm, margin_pct: b.p_margin == null ? null : Number(b.p_margin), maker_price: b.p_maker == null ? null : Number(b.p_maker), price_at: now(), price_by: u.id, updated_at: now() });
      T.prices.push({ id: T.prices.length + 1, store_id: id, product_id: pid, price, commission_pct: row.commission_pct, margin_pct: row.margin_pct, maker_price: row.maker_price, set_by: u.id, at: row.price_at });
      T.writes.push({ fn, args: copy(b) }); return json(200, { price: row.price, margin_pct: row.margin_pct, commission_pct: row.commission_pct });
    }
    // tp_status_push: the request is queued for the server — nothing is written to a shop from the browser
    if (!KEYS.includes(b.p_store)) return refuse(400, '22023', 'invalid: store');
    if (!b.p_order || !b.p_status) return refuse(400, '22023', 'invalid: order');
    const st = T.stores.find((x) => x.key === b.p_store);
    const word = ((st && st.settings && st.settings.status_map) || {});
    if (!Object.values(word).includes(b.p_status)) return refuse(400, '22023', 'invalid: status');
    T.writes.push({ fn, args: copy(b) }); return json(200, { queued: true });
  }

  // ---- the two reads the adapter makes with the shop's key joined in (tp_stores!inner(key))
  const t = tbl[1];
  if (!view) return json(200, []);
  if (t === 'tp_rates' && !comm) return json(200, []); // the rates' own RLS: thirdparty.view and sensitive.commission = F
  const want = (url.searchParams.get('select') || '*').split(',').map((s) => s.trim()).filter(Boolean);
  const plain = want.filter((s) => s !== 'tp_stores!inner(key)');
  const joined = plain.length !== want.length;
  for (const s of plain) if (s !== '*' && !COLS[t].includes(s)) return refuse(400, '42703', 'column ' + t + '.' + s + ' does not exist');
  const keyOf = (r) => { const s = T.stores.find((x) => x.id === r.store_id); return s ? s.key : null; };
  const pick = (r) => { const o = plain.includes('*') ? { ...r } : Object.fromEntries(plain.map((k) => [k, r[k] === undefined ? null : r[k]]));
    if (joined) o.tp_stores = { key: keyOf(r) }; return o; };
  const filters = [...url.searchParams].filter(([k]) => !NOT_FILTERS.has(k));
  const one = ([k, v]) => {
    if (k === 'tp_stores.key') { const want0 = v.startsWith('eq.') ? v.slice(3) : null; return (r) => want0 != null && keyOf(r) === want0; }
    if (k === 'order_id') { if (v === 'not.is') return () => true; return null; }
    if (v === 'is.null') return (r) => r[k] == null;
    if (v === 'not.is') return (r) => r[k] != null;
    if (v.startsWith('eq.')) return (r) => r[k] != null && String(r[k]) === v.slice(3);
    if (/^in\.\(.*\)$/.test(v)) { const set = v.slice(4, -1).split(',').map((x) => x.replace(/^"(.*)"$/, '$1')); return (r) => set.includes(String(r[k])); }
    if (v.startsWith('gte.')) { const T0 = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) >= T0; }
    if (v.startsWith('lte.')) { const T0 = Date.parse(v.slice(4)); return (r) => Date.parse(r[k]) <= T0; }
    return null;
  };
  const fns = filters.map(one); if (fns.some((f) => !f)) return refuse(400, 'PGRST100', 'mock: unsupported filter on ' + t + ': ' + filters.map((f) => f.join('=')).join('&'));
  const keys = (url.searchParams.get('order') || '').split(',').filter(Boolean).map((k) => { const [col, dir] = k.split('.'); return [col, dir === 'desc' ? -1 : 1]; });
  const cmp = (x, y) => { for (const [col, d] of keys) { if (x[col] < y[col]) return -d; if (x[col] > y[col]) return d; } return 0; };
  const lim = Math.min(Number(url.searchParams.get('limit')) || 1000, 5000);
  const rows = T[t].filter((r) => (t === 'tp_orders' ? r.order_id != null : true)).filter((r) => fns.every((f) => f(r))).sort(cmp).slice(0, lim).map(pick);
  return json(200, rows);
}
