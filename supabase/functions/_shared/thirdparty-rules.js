/* Ibtekr — «الطرف التالت»: the shops beside the site (Safwat 27–28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2; the decisions are
   his own). The same file, byte for byte, is supabase/functions/_shared/thirdparty-rules.js — the page and the server run one rule
   (tests/domain/thirdparty-rules.test.mjs compares them). Not a block; pure: no network, no database, no number of its own.
     · decision 9 / 12: the tag is «المتجر» (orders.sold_on) and the site's value is «الموقع» (order_source_kind is the traffic source —
       untouched). A value the record does not hold is «—», never «الموقع»: a column nobody read must not hide behind a default (C4).
     · decision 10: four shops (Amazon · Noon · Jumia · Etsy) and four states; the matching is SKU → barcode → name, and a name alone is
       «محتاجة مراجعة» always — a photo or a description never confirms a match.
     · decision 12 (27 Dec): the shop wins its order's status. We translate, we never rename our statuses to theirs; a status the shop has
       no word for is null — nothing is guessed, and the action says so.
     · the price on a shop is computed backwards from the share Ibtekr keeps (decision 7: the maker's price never moves; the shop's
       commission comes off Ibtekr's share only): price = maker / (1 − commission − margin), rounded UP to the pound so the margin never
       lands under the target. The site's own effective rate is the margin when the admin does not set one.
   SOLD_ON_LABELS · PLATFORM_KEYS · TP_STATES · tpStateLabel(k) · soldOnLabel(k) · isPlatform(k) · toPlatformStatus(store, ours, map) ·
   fromPlatformStatus(store, theirs, map) · STATUS_SENT · actionsOf({ soldOn, archived, canStatus, url, statusWord }, sent) · matchName(t) ·
   matchOf(row, product) ·
   bestMatch(row, products) · rateOf(rows, store, categoryId, on) · platformPrice({ makerPrice, commissionPct, marginPct }) ·
   platformPriceFromSite({ price, rate, fee, commissionPct, marginPct }) · marginOf({ price, commissionPct, makerPrice }) ·
   imageSpec(store) · imageFault(store, w, h, type) · sheetHeaders(store) · sheetRow(one, store, price) · dedupeKey(store, external) */
(function (root, factory) {
  const api = factory(); root.IBThirdPartyRules = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PLATFORM_KEYS = ['amazon', 'noon', 'jumia', 'etsy'];
  // «المتجر» — the tag's values (decision 9). «الموقع» is the site's own orders, the default of every order; anything else the record does
  // not hold reads «—».
  const SOLD_ON_LABELS = Object.freeze({ site: 'الموقع', amazon: 'أمازون', noon: 'نون', jumia: 'جوميا', etsy: 'Etsy' });
  const TP_STATES = Object.freeze({ connected: 'متصلة', needs_link: 'محتاجة ربط', errors: 'فيها أخطاء', unsupported: 'مش متاحة لمصر' });
  const isPlatform = (k) => PLATFORM_KEYS.indexOf(String(k || '')) >= 0;
  const tpStateLabel = (k) => TP_STATES[k] || TP_STATES.needs_link;
  const soldOnLabel = (k) => SOLD_ON_LABELS[String(k == null ? '' : k)] || '—';
  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r2 = (n) => Math.round(num(n) * 100) / 100;
  const up = (n) => Math.ceil(num(n) - 1e-9); // whole pounds, UP: the margin never falls under the target
  const obj = (v) => (v && typeof v === 'object' ? v : {});

  // ---------------------------------------------------------------- the statuses (decision 12: the shop wins, we translate)
  // Each shop's own words, as the shop publishes them; a shop whose list is empty has not been linked yet — toPlatformStatus returns
  // null and «غيّر الحالة على المنصة» is off with its reason, never a guessed word sent to a platform.
  // The live map is the shop's settings.status_map (0329 seeds Amazon's four); these are only the defaults.
  const STATUS_MAP = Object.freeze({
    amazon: { 'قيد الانتظار': 'Pending', 'جاري التنفيذ': 'Unshipped', 'جاهز للشحن': 'Unshipped', 'قيد الشحن': 'Shipped', 'مكتمل': 'Shipped', 'ملغي': 'Canceled', 'فشل': 'Canceled' },
    noon: {}, jumia: {}, etsy: {},
  });
  const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  // the pull's index is built on this very key (review T2-v2 H6): one rule for the SKU, in the page and on the server
  const matchKey = norm;
  function toPlatformStatus(store, ours, map) {
    if (!isPlatform(store)) return null;
    const m = obj(map) && Object.keys(obj(map)).length ? obj(map) : STATUS_MAP[store];
    const want = String(ours == null ? '' : ours).trim(); if (!want) return null;
    if (Object.prototype.hasOwnProperty.call(m, want)) return m[want] || null;
    const k = Object.keys(m).find((x) => norm(x) === norm(want));
    return k ? m[k] || null : null;
  }
  function fromPlatformStatus(store, theirs, map) {
    if (!isPlatform(store)) return null;
    const m = obj(map) && Object.keys(obj(map)).length ? obj(map) : STATUS_MAP[store];
    const want = norm(theirs); if (!want) return null;
    const hit = Object.keys(m).find((x) => norm(m[x]) === want);
    return hit || null;
  }
  // The shops we send an order's status to. None yet: the sender is its own package (T4), and a shop's key joins this list with it. Until
  // then «غيّر الحالة على المنصة» is off and says where the status is changed today — no button says it did what it did not do.
  const STATUS_SENT = Object.freeze([]);
  // what the ⋮ menu gets beside the site's own actions: nothing on a site order; on a platform's, «افتح على المنصة» (a link, when we have the
  // order's address) and «غيّر الحالة على المنصة» (off while the shop is not one we write to, the shop has no word for this status, the order
  // is archived, or the member may not move statuses). An item that is off is there with its reason. The menu itself is block 29's (T1b).
  function actionsOf(o, sent = STATUS_SENT) {
    const a = obj(o); if (!isPlatform(a.soldOn)) return [];
    const url = /^https:\/\//.test(String(a.url || '').trim()) ? String(a.url).trim() : '';
    const why = sent.indexOf(String(a.soldOn)) < 0 ? 'لسه بتتغيّر من لوحة ' + soldOnLabel(a.soldOn) + ' نفسها'
      : !a.statusWord ? 'المنصة مالهاش كلمة للحالة دي — الترتيب في إعدادات المتجر' : a.archived ? 'الأوردر في الأرشيف' : a.canStatus === false ? 'مش من صلاحياتك' : '';
    return [
      { id: 'platform_open', label: 'افتح على المنصة', disabled: !url, href: url, hint: url ? '' : 'مفيش لينك للأوردر ده' },
      { id: 'platform_status', label: 'غيّر الحالة على المنصة', disabled: !!why, hint: why },
    ];
  }

  // ---------------------------------------------------------------- the matching (decision 10)
  const matchName = (t) => String(t == null ? '' : t).toLowerCase()
    .replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^؀-ۿa-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  // row = the shop's own product ({ sku, barcode, name }); product = ours ({ id, sku, barcode, name }). The method is the strongest thing
  // that agrees; a name alone is never a match — it is a suggestion the admin confirms in one place.
  function matchOf(row, product) {
    const r = obj(row), p = obj(product); if (p.id == null) return { method: 'none', state: 'unmatched' };
    const rs = norm(r.sku), ps = norm(p.sku);
    if (rs && ps && rs === ps) return { method: 'sku', state: 'matched' };
    const rb = norm(r.barcode), pb = norm(p.barcode);
    if (rb && pb && rb === pb) return { method: 'barcode', state: 'matched' };
    const rn = matchName(r.name), pn = matchName(p.name);
    if (rn && pn && rn === pn) return { method: 'name', state: 'review' };
    return { method: 'none', state: 'unmatched' };
  }
  // the best of our products for one shop row: sku, else barcode, else a name (review); null when nothing agrees
  function bestMatch(row, products) {
    const list = Array.isArray(products) ? products.filter((p) => p && p.id != null) : [];
    const order = { sku: 0, barcode: 1, name: 2, none: 9 };
    let best = null;
    for (const p of list) {
      const m = matchOf(row, p);
      if (m.method === 'none') continue;
      if (!best || order[m.method] < order[best.method]) best = { product: p, method: m.method, state: m.state };
      if (best.method === 'sku') break;
    }
    return best;
  }

  // ---------------------------------------------------------------- the commission (decision 13: per shop × main category, dated)
  // rows = tp_rates ([{ store, category_id, pct, since }]) — the category's own rate wins over the shop's default (category_id null), the
  // newest since wins among equals. null when the shop has no rate at all: the price is not computed, never guessed.
  function rateOf(rows, store, categoryId, on) {
    const day = String(on || '').slice(0, 10);
    const ok = (r) => r && String(r.store) === String(store) && (!day || !r.since || String(r.since).slice(0, 10) <= day);
    const list = (Array.isArray(rows) ? rows : []).filter(ok);
    const pick = (cat) => list.filter((r) => (r.category_id == null ? null : String(r.category_id)) === cat)
      .sort((a, b) => String(b.since || '').localeCompare(String(a.since || '')))[0];
    const own = categoryId != null ? pick(String(categoryId)) : null;
    const row = own || pick(null);
    return row ? r2(row.pct) : null;
  }

  // ---------------------------------------------------------------- the money (decision 7 + the reverse computation, 27 Dec 21:59)
  // makerPrice: what the maker is paid — fixed on every shop (the site's «سعر المبتكر» of the piece). commissionPct: the shop's rate.
  // marginPct: the share Ibtekr keeps, in % of the price (the site's own effective rate when the admin sets none).
  // price = maker ÷ (1 − commission − margin). Returns { price, ibtekr, marginPct, commission, unknown, reason }.
  function platformPrice(o) {
    const a = obj(o), M = num(a.makerPrice), c = num(a.commissionPct) / 100, m = num(a.marginPct) / 100;
    if (!(M > 0)) return { price: null, ibtekr: null, marginPct: null, commission: r2(c * 100), unknown: true, reason: 'maker' };
    if (a.commissionPct == null || !(c >= 0 && c < 1)) return { price: null, ibtekr: null, marginPct: null, commission: null, unknown: true, reason: 'commission' };
    if (!(m >= 0) || m + c >= 1) return { price: null, ibtekr: null, marginPct: null, commission: r2(c * 100), unknown: true, reason: 'margin' };
    const price = up(M / (1 - c - m));
    const ibtekr = r2(price * (1 - c) - M);
    return { price, ibtekr, marginPct: r2((ibtekr / price) * 100), commission: r2(c * 100), unknown: false, reason: '' };
  }
  // the same price from the site's own numbers: the rate Ibtekr keeps there (rate %, plus a flat fee) becomes the margin to keep, and the
  // shop's commission is added on top. The maker's price is what is left of the site's price after Ibtekr's share.
  function platformPriceFromSite(o) {
    const a = obj(o), price = num(a.price), rate = num(a.rate), fee = num(a.fee);
    if (!(price > 0)) return { price: null, ibtekr: null, marginPct: null, commission: null, unknown: true, reason: 'maker' };
    const ibtekrSite = r2(price * (rate / 100) + fee);
    const makerPrice = r2(price - ibtekrSite);
    if (!(makerPrice > 0)) return { price: null, ibtekr: null, marginPct: null, commission: null, unknown: true, reason: 'maker' };
    const marginPct = a.marginPct != null ? a.marginPct : r2((ibtekrSite / price) * 100);
    const out = platformPrice({ makerPrice, commissionPct: a.commissionPct, marginPct });
    return Object.assign(out, { makerPrice, sitePrice: price, siteIbtekr: ibtekrSite, siteMarginPct: r2((ibtekrSite / price) * 100) });
  }
  // what a price on a shop leaves Ibtekr — the same numbers a screen shows beside the price
  function marginOf(o) {
    const a = obj(o), P = num(a.price), c = num(a.commissionPct) / 100, M = num(a.makerPrice);
    if (!(P > 0) || a.commissionPct == null) return { ibtekr: null, marginPct: null, unknown: true };
    const ibtekr = r2(P * (1 - c) - M);
    return { ibtekr, marginPct: r2((ibtekr / P) * 100), unknown: false };
  }

  // ---------------------------------------------------------------- the photos and the sheet (decision 3: the photos and the SKU travel with the product)
  // Each shop's published image requirements (read on the shops' own help pages, 28 Dec 2026):
  //   amazon  seller central G9FUUH87RBNXGKB7 — 1,000 px or more on the longest side (10,000 max), JPEG / TIFF / PNG / GIF, RGB
  //   noon    seller help center, «image requirements» — JPEG only, width ≥ 660, aspect ≥ 0.5, ≤ 10 MB, white background
  //   jumia   «Content and Image Guidelines» — 500 × 500 minimum, 2,000 × 2,000 maximum, three images at least
  //   etsy    help.etsy.com 115015663347 — 2,000 px recommended (first photo ≥ 635), jpg / png / gif / svg / heic, no transparency
  const IMAGES = Object.freeze({
    amazon: { w: 2000, h: 2000, min: 1000, max: 10000, types: ['jpg', 'jpeg', 'tif', 'tiff', 'png', 'gif'], bg: 'أبيض', note: 'الحد الأدنى 1000 بكسل على الضلع الأطول' },
    noon: { w: 1000, h: 1000, min: 660, max: 10000, types: ['jpg', 'jpeg'], bg: 'أبيض', note: 'JPEG بس، والعرض 660 بكسل على الأقل، ونسبة العرض للطول 0.5 على الأقل' },
    jumia: { w: 1000, h: 1000, min: 500, max: 2000, types: ['jpg', 'jpeg', 'png'], bg: 'أبيض', note: 'من 500×500 لـ 2000×2000، و3 صور على الأقل' },
    etsy: { w: 2000, h: 2000, min: 635, max: 10000, types: ['jpg', 'jpeg', 'png', 'gif', 'svg', 'heic'], bg: 'حسب الصورة', note: '2000 بكسل مستحسن، وأول صورة 635 على الأقل، ومن غير شفافية' },
  });
  const imageSpec = (store) => (IMAGES[store] ? Object.assign({}, IMAGES[store]) : null);
  // a photo that would be refused: too small / too big / a format the shop does not take (unknown size = no fault, never a guess)
  function imageFault(store, w, h, type) {
    const s = IMAGES[store]; if (!s) return null;
    const W = num(w), H = num(h), ext = String(type || '').toLowerCase().replace(/^image\//, '').replace('jpeg', 'jpg');
    if (ext && s.types.indexOf(ext) < 0 && s.types.indexOf(ext === 'jpg' ? 'jpeg' : ext) < 0) return 'الصيغة ' + ext + ' مش مقبولة';
    if (W > 0 && H > 0) {
      const long = Math.max(W, H);
      if (long < s.min) return 'أصغر من ' + s.min + ' بكسل';
      if (long > s.max) return 'أكبر من ' + s.max + ' بكسل';
    }
    return null;
  }
  // the sheet the shop takes: our columns, then the shop's own number for the row (the sheet is made by the system, so the matching is
  // known before the order comes — 27 Dec 21:51)
  function sheetHeaders(store) {
    const idCol = store === 'amazon' ? 'ASIN' : store === 'etsy' ? 'Etsy listing id' : 'SKU المنصة';
    return ['SKU', idCol, 'الاسم', 'الوصف', 'السعر', 'الكمية', 'القسم', 'الصورة 1', 'الصورة 2', 'الصورة 3', 'صورة المقاس'];
  }
  function sheetRow(one, store, price) {
    const p = obj(one), imgs = Array.isArray(p.images) ? p.images.filter((x) => typeof x === 'string' && /^https:\/\//.test(x)) : [];
    const id = store === 'amazon' ? p.asin : store === 'etsy' ? p.listing_id : p.channel_sku;
    return [String(p.sku || ''), String(id || ''), String(p.name || ''), String(p.description || '').slice(0, 2000),
      price == null ? '' : String(price), String(p.qty == null ? '' : p.qty), String(p.category || ''),
      imgs[0] || '', imgs[1] || '', imgs[2] || '', p.size_image || ''];
  }
  // the platform sends the same order twice (Noon repeats its events): one key per shop and external order — the mirror order is written once
  const dedupeKey = (store, external) => String(store || '') + ':' + String(external == null ? '' : external).trim();

  return { PLATFORM_KEYS, SOLD_ON_LABELS, TP_STATES, STATUS_MAP, STATUS_SENT, IMAGES, isPlatform, tpStateLabel, soldOnLabel, toPlatformStatus,
    fromPlatformStatus, actionsOf, matchName, matchKey, matchOf, bestMatch, rateOf, platformPrice, platformPriceFromSite, marginOf, imageSpec,
    imageFault, sheetHeaders, sheetRow, dedupeKey };
});
