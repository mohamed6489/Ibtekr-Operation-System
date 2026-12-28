// «البائع الذكي» (docs/superpowers/plans/2026-12-26-smart-seller.md, task 1) — the seller's line about a product. Pure, and the same file in
// app/js/pages/seller-line.js (tests/functions/seller-line.test.mjs compares the two letter for letter).
//  * basisOf(facts) — a short fingerprint of what a line speaks of (size · colour · material · brand · style). A line keeps the fingerprint
//    of the data it was written from; when the product's data now gives another one, the line says an old fact → «محتاج مراجعة».
//  * autoLine(facts, lang) — the system's own line from the product's data, no model, nothing made up: only what the data says. The Arabic
//    has Arabic-Indic digits only (Instinct's rule), the English Latin only.
//  * pick(row, facts, lang) — what the seller says: the kept line while its fingerprint still matches, else the line from the data.
// Nothing that changes by itself (the price, «الأكثر مبيعًا», the stock) is ever in a line: those are read when the line is shown.
(function (root) {
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  // the shop's own names arrive as the site stores them: a brand is «WOOD &amp; ROPE» in woo_brands, and the widget escapes «&» again — so
  // every name that goes into a line is decoded first (Claude's review of S0, 28 Dec: 15 lines carried «&amp;»)
  const decode = (x) => String(x).replace(/&amp;/g, '&').replace(/&#8217;/g, '\u2019');
  const listOf = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((x) => decode(x).replace(/\s+/g, ' ').trim()).filter(Boolean);
  const norm = (v) => listOf(v).map((x) => x.toLowerCase()).sort().join('|');

  /** The facts of a product a line may speak of — from a mirror row ({ name, attrs: { size, colors, material, style }, brand }). */
  function factsOf(p) {
    const a = isObj(p) && isObj(p.attrs) ? p.attrs : {};
    return { name: decode(p && p.name).replace(/[<>]/g, '').trim(),
      size: listOf(a.size), colors: listOf(a.colors), material: listOf(a.material), style: listOf(a.style), brand: listOf(p && p.brand),
      best: !!(p && p.best) }; // «من الأكثر مبيعًا» is in Instinct's lines (01-DECISIONS §6): the tag is a fact the line speaks of
  }

  // FNV-1a, 32 bits, twice (two seeds) → 16 hex: the same in the browser and on the server, no crypto API needed
  function fnv(s, seed) { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); }
  /** The fingerprint of what a line speaks of — the name is left out (a typo fixed is not a new fact); the best-seller tag is in. */
  function basisOf(f) {
    const x = isObj(f) ? f : {};
    const s = ['size', 'colors', 'material', 'brand', 'style'].map((k) => k + '=' + norm(x[k])).join(';') + ';best=' + (x.best ? 1 : 0);
    return fnv(s, 2166136261) + fnv(s, 3735928559);
  }

  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const arDigits = (s) => String(s).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  const sizeAr = (s) => arDigits(s.replace(/\s*(cm|سم)\.?\s*$/i, '').replace(/\s*[x×*]\s*/gi, ' في ')) + ' سم';
  const sizeEn = (s) => s.replace(/\s*(cm|سم)\.?\s*$/i, '').replace(/\s*[x×*]\s*/gi, ' by ').replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))) + ' cm';
  const join = (l, and) => (l.length < 2 ? l.join('') : l.slice(0, -1).join('، ') + ' ' + and + l[l.length - 1]);
  const latin = (s) => /^[\x20-\x7e’]+$/.test(s);

  /** The system's own line from the product's data — only what is there; one size, up to three colours. */
  function autoLine(f, lang) {
    const x = isObj(f) ? f : {}; const en = lang === 'en';
    const size = x.size && x.size[0]; const colors = (x.colors || []).slice(0, 3); const material = x.material && x.material[0]; const brand = x.brand && x.brand[0];
    if (en) {
      const parts = [x.name && latin(x.name) ? x.name : 'This piece'];
      if (size) parts.push('is ' + sizeEn(size));
      const more = [];
      if (material && latin(material)) more.push('made of ' + material);
      if (colors.length && colors.every(latin)) more.push('in ' + join(colors, 'or '));
      if (brand && latin(brand)) more.push('by ' + brand);
      return (parts.join(' ') + (more.length ? (size ? ', ' : ' ') + more.join(', ') : '') + '. You can check it before you accept delivery.').replace(/\s+/g, ' ');
    }
    const bits = [];
    if (size) bits.push('مقاسها ' + sizeAr(size));
    if (material) bits.push('خامتها ' + arDigits(material));
    if (colors.length) bits.push((colors.length > 1 ? 'وبتيجي ' : 'ولونها ') + arDigits(join(colors, 'أو ')));
    if (brand) bits.push('من ' + arDigits(brand));
    const head = bits.length ? 'القطعة دي ' + bits.join('، ') + '.' : '';
    return ((head ? head + ' ' : '') + 'وتقدر تعاينها قبل ما تستلمها.').replace(/\s+/g, ' ');
  }

  /** What the seller says now: { text, from: 'kept' | 'auto', stale } — a kept line whose fingerprint no longer matches is not said. */
  function pick(row, f, lang) {
    const en = lang === 'en'; const kept = isObj(row) ? (en ? row.en : row.ar) : null;
    const stale = !!(isObj(row) && row.basis && row.basis !== basisOf(f));
    if (kept && !stale) return { text: kept, from: 'kept', stale: false };
    return { text: autoLine(f, lang), from: 'auto', stale };
  }

  /** The best-seller tag: a category path of the product under «Best Seller» / «الأكثر مبيعًا» (the store keeps both — Instinct's §12). */
  const bestOf = (paths) => (Array.isArray(paths) ? paths : []).some((x) => /^\s*(best\s*sellers?|الأكثر\s*مبيع)/i.test(String(x)));

  const api = { factsOf, basisOf, autoLine, pick, bestOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSellerLine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
