/* The one product meant among many that look alike (docs/superpowers/plans/2026-12-23-same-name-products.md — the assistants' chat, the
   deferred point 4; Safwat 22 Dec: «ابدأ بالرابع»). Not a block. On the site 309 names are carried by 3,204 of the 3,801 products (one
   name by 166), so a name alone never says which one: the products step of the chat (js/pages/chat-flow.js) shows each one's size, colour,
   price and maker, narrows by them, and takes them typed with the name. Pure — no server, no page:
     IBProductFind.index(records, { single }) → the register's products ready to search (IBProducts.list()'s records; a variation's row is
                                  not a product and stays out). Kept by its caller until the products or the makers change
     IBProductFind.find(ix, text, { phrase }) → the products meant, the nearest first: the words as said, in the name (English or Arabic) or
                                  the SKU; when no product holds them as said, every word anywhere — name, maker, colour, size, SKU
                                  («مكرمية 60*90 بيج»). `by` on the answer: 'phrase' | 'words' | ''. phrase: true = the first reading alone
     IBProductFind.bySku(ix, sku) → the product of a SKU said exactly (any case), else null
     IBProductFind.facets(list, sel) → what tells them apart: [{ key, label, all, options: [{ value, label, n }] }] for the maker, the size
                                  and the colour — only what differs among them; each one's counts follow the other picks
     IBProductFind.valid(list, sel) → the picks still there; narrow(list, sel) → the products left by them
     IBProductFind.facts(record) → { size, color, price, line } of one register record, ready to read
     IBProductFind.sizeLine(p) · colorLine(p) · line(p) · priceText(p) · names(items, max) · count(n)
   A product here = { id, name, sku, img, type, live, priced, maker, makerName, sizes: [{ k, t }], colors: [{ k, t }], price, from, state }.
   A size in a text between LRI … PDI (the invisible isolates): «60×90» in an Arabic line reads 90×60 without them. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBProductFind = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LRI = '\u2066'; const FSI = '\u2068'; const PDI = '\u2069';
  const clean = (s) => String(s == null ? '' : s).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim(); // the site's terms carry invisible marks
  const digits = (s) => s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/\u066b/g, '.');
  const norm = (s) => digits(clean(s)).toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[؟?!.,،:;؛()«»"'’“”]/g, ' ').replace(/\s+/g, ' ').trim();
  const isAr = (s) => /[\u0600-\u06ff]/.test(s);

  // ---- a size as the site writes it (53 ways on the site: «20*10 cm», «55cm*50cm*80cm», «100 cm × 100 cm», «H 13 × W 33 × D 33 cm», «12 in») → one look
  const UNIT = /(\d)\s*(?:cm|سم|inch(?:es)?|in|بوصة|بوصه)(?![a-z\u0621-\u064a])/gi;
  const TIMES = /(\d)\s*[*×x]\s*(?=(?:(?:od|[hwdlø])\s*)?\d)/gi; // a sign between two numbers (a letter may stand before the second) — «2XL» stays
  function sizeOf(v) {
    const s = digits(clean(v)); if (!s) return null;
    const inch = /\d\s*(?:inch(?:es)?|in|بوصة|بوصه)(?![a-z\u0621-\u064a])/i.test(s); const cm = /\d\s*(?:cm|سم)(?![a-z\u0621-\u064a])/i.test(s);
    let b = s.replace(UNIT, '$1').replace(TIMES, '$1×').replace(/diameter\s*/gi, 'Ø');
    const plain = /^(?:(?:od|[hwdlø])?\s*\d+(?:\.\d+)?)(?:\s*[×/-]\s*(?:od|[hwdlø])?\s*\d+(?:\.\d+)?)*$/i.test(b); // numbers, their signs and their letters alone
    if (plain) b = b.toUpperCase().replace(/([A-ZØ])\s+(?=\d)/g, '$1').replace(/\s*([×-])\s*/g, '$1').replace(/\s*\/\s*/g, ' / ');
    const unit = plain && inch ? 'بوصة' : plain && cm ? 'سم' : '';
    return { k: (plain ? b : norm(s)) + (plain && inch ? 'in' : ''), t: plain ? LRI + b + PDI + (unit ? ' ' + unit : '') : FSI + s + PDI, unit: !!unit };
  }
  // every size in a text, as its numbers: «ستارة 200x100 بيج» → [[200, 100]] («في» and «by» between two numbers too)
  const NUM = '(\\d+(?:\\.\\d+)?)'; const CM = '\\s*(?:cm|سم)?\\s*'; const BY = CM + '(?:[*×x]|في|by)\\s*(?:(?:od|[hwdlø])\\s*)?';
  const sizeRe = () => new RegExp(NUM + BY + NUM + '(?:' + BY + NUM + ')?', 'gi');
  const dimsIn = (text) => { const out = []; digits(clean(text)).replace(sizeRe(), (m, a, b, c) => { out.push([a, b, c].filter((x) => x != null).map(Number)); return m; }); return out; };
  const dimsOf = (v) => { const L = dimsIn(v); if (L.length) return L; const n = digits(clean(v)).match(/\d+(?:\.\d+)?/g); return n ? [n.slice(0, 3).map(Number)] : []; };

  // ---- a colour: one name whatever it was written as — the English term is the key («Natural Wood» = «خشب طبيعى» = «خشبي طبيعى»), its
  // Arabic name is the one most of the site's products give it (learned from the products that hold both)
  const SAME = { grey: 'gray', multicolour: 'multicolor', multicolored: 'multicolor' };
  const colorKey = (s) => { const k = norm(s).replace(/[\s-]+/g, ''); return SAME[k] || k; };
  const parts = (L) => { const out = []; (Array.isArray(L) ? L : []).forEach((x) => clean(x).split(/\s*[,،]\s*/).forEach((y) => { if (y) out.push(y); })); return out; }; // «بيج، نبيتي» in one term = two
  function dictOf(records) {
    const enAr = new Map(); const arEn = new Map();
    const add = (m, k, v) => { const c = m.get(k) || new Map(); c.set(v, (c.get(v) || 0) + 1); m.set(k, c); };
    records.forEach((r) => { const own = parts(r.attrsOwn && r.attrsOwn.colors); const ar = parts(r.attrs && r.attrs.colors);
      if (own.length === 1 && ar.length === 1 && !isAr(own[0]) && isAr(ar[0])) { add(enAr, colorKey(own[0]), ar[0]); add(arEn, colorKey(ar[0]), colorKey(own[0])); } });
    const top = (m) => { const out = new Map(); m.forEach((c, k) => { out.set(k, [...c].sort((a, b) => b[1] - a[1])[0][0]); }); return out; };
    return { ar: top(enAr), en: top(arEn) };
  }
  function colorsOf(r, dict) {
    const own = parts(r.attrsOwn && r.attrsOwn.colors); const shown = parts(r.attrs && r.attrs.colors); const seen = new Set(); const out = [];
    const from = dict && own.length && !own.some(isAr) ? own : shown.length ? shown : own; // no dictionary (one record read alone) = the names the page shows
    from.forEach((x) => { const k0 = colorKey(x); const k = (dict && dict.en.get(k0)) || k0; if (!k || seen.has(k)) return; seen.add(k);
      const one = own.length === 1 && shown.length === 1 && isAr(shown[0]) ? shown[0] : ''; out.push({ k, t: (dict && dict.ar.get(k)) || one || x }); });
    return out;
  }
  const memo = (fn) => { const m = new Map(); return (x) => { let v = m.get(x); if (v === undefined) { v = fn(x); m.set(x, v); } return v; }; }; // a name or a size is read once, however many products carry it
  function sizesOf(r, read) { const seen = new Set(); const out = []; ((r.attrs && r.attrs.size) || []).forEach((v) => { const s = (read || sizeOf)(v); if (s && s.k && !seen.has(s.k)) { seen.add(s.k); out.push(s); } }); return out; }

  // ---- what is said of a product
  const several = (L) => (L.length <= 2 ? L.join(' / ') : L.slice(0, 2).join(' / ') + ' +' + (L.length - 2));
  const sizeLine = (p) => several(((p && p.sizes) || []).map((x) => x.t));
  const colorLine = (p) => several(((p && p.colors) || []).map((x) => x.t));
  const line = (p) => [sizeLine(p), colorLine(p)].filter(Boolean).join(' · ');
  const money = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const priceText = (p) => (p && p.price != null && Number.isFinite(Number(p.price)) ? (p.from ? 'من ' : '') + money(p.price) + ' ج.م' : '');
  const count = (n) => (n === 1 ? 'منتج واحد' : n === 2 ? 'منتجين' : n + (n % 100 >= 3 && n % 100 <= 10 ? ' منتجات' : ' منتج'));
  // the products in one line: a name once, and beside it what tells its products apart — their sizes, or their SKUs when two are of one size
  function names(items, max) {
    const by = new Map(); (items || []).forEach((p) => { const k = p.name || p.sku || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(p); });
    const groups = [...by]; const cap = max || 3;
    const mark = (L) => { const s = L.map(sizeLine); return s.every(Boolean) && new Set(s).size === s.length ? s : L.map((p) => p.sku || '—'); };
    return groups.slice(0, cap).map(([n, L]) => (L.length === 1 ? n : n + ' (' + mark(L).slice(0, 3).join('، ') + (L.length > 3 ? '، +' + (L.length - 3) : '') + ')')).join('، ') + (groups.length > cap ? '…' : '');
  }

  // ---- the register ready to search
  function product(r, dict, o) {
    const single = !!(o && o.single); const price = r.sale != null ? r.sale : r.price != null ? r.price : null; // a variable's price = its lowest variation's
    // 2026-12-26-dashboard-roles-tiles.md decision 1: «on the shop» = either language copy published (the register's siteStatus)
    const site = r.siteStatus || r.wooStatus; const ON = { draft: 'مسودة', pending: 'في انتظار المراجعة', private: 'خاص', trash: 'المهملات' };
    return { id: r.id, name: r.nameEn || r.nameAr || r.sku || '', sku: r.sku || '', img: r.img || '', type: r.type || '', live: site === 'publish',
      priced: r.type !== 'Variable' && !!r.sale && r.vendorId != null, maker: r.vendorId == null ? '' : String(r.vendorId), makerName: single ? '' : r.vendor || '',
      sizes: sizesOf(r, o && o.size), colors: colorsOf(r, dict), price, from: r.type === 'Variable', state: site === 'publish' ? '' : (r.siteStatus && ON[r.siteStatus]) || r.status || '' };
  }
  const bare = (w) => (w.length > 4 && w.startsWith('ال') ? w.slice(2) : w); // «الكرسي» is found by «كرسي» too
  function index(records, o) {
    const list = (records || []).filter((r) => r && r.type !== 'variation'); const dict = dictOf(list); const sku = new Map();
    const N = memo((x) => norm(x)); const D = memo((x) => dimsIn(x)); const V = memo((x) => dimsOf(x)); const opt = Object.assign({}, o, { size: memo((x) => sizeOf(x)) });
    const rows = list.map((r) => { const p = product(r, dict, opt); const en = N(r.nameEn); const ar = N(r.nameAr); const k = clean(r.sku).toLowerCase(); if (k && !sku.has(k)) sku.set(k, p);
      const said = [en, ar, N(p.makerName)].concat(parts(r.attrs && r.attrs.colors).map(N), parts(r.attrsOwn && r.attrsOwn.colors).map(N), p.colors.map((c) => N(c.t)), p.sizes.map((s) => N(s.t))).filter(Boolean).join(' ');
      const words = said.split(' '); const hay = ' ' + words.concat(words.map(bare)).join(' ') + ' ';
      const dims = []; ((r.attrs && r.attrs.size) || []).forEach((v) => dims.push(...V(v))); dims.push(...D(r.nameEn), ...D(r.nameAr));
      return { p, en, ar, sku: k, hay, dims }; });
    return { rows, sku };
  }
  const bySku = (ix, sku) => (ix && ix.sku.get(clean(sku).toLowerCase())) || null;

  // the words of the ask that say nothing of the product, and the colours as they are spoken
  const FILL = new Set(['مقاس', 'المقاس', 'مقاسه', 'مقاسها', 'بمقاس', 'لون', 'اللون', 'لونه', 'لونها', 'بلون', 'مبتكر', 'المبتكر', 'للمبتكر', 'بتاع', 'بتاعه', 'بتاعت', 'من', 'في', 'و', 'سم', 'cm', 'size', 'color', 'colour', 'by', 'from']);
  const SPOKEN = { بيضا: 'ابيض', بيضاء: 'ابيض', بيضه: 'ابيض', سودا: 'اسود', سوداء: 'اسود', سوده: 'اسود', حمرا: 'احمر', حمراء: 'احمر', زرقا: 'ازرق', زرقاء: 'ازرق', صفرا: 'اصفر', صفراء: 'اصفر', خضرا: 'اخضر', خضراء: 'اخضر',
    بنيه: 'بني', رماديه: 'رمادي', ورديه: 'وردي', بمبي: 'وردي', دهبي: 'ذهبي', offwhite: 'off', اوفوايت: 'اوف', grey: 'gray' };
  function wordsOf(q) {
    const sizes = []; let s = digits(clean(q));
    s = s.replace(sizeRe(), (m, a, b, c) => { sizes.push([a, b, c].filter((x) => x != null).map(Number)); return ' '; });
    s = s.replace(/(\d+(?:\.\d+)?)\s*(?:cm|سم)(?![a-z\u0621-\u064a])/gi, (m, a) => { sizes.push([Number(a)]); return ' '; });
    return { sizes, words: norm(s).split(' ').filter((w) => w && !FILL.has(w)) };
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]); const up = (L) => L.slice().sort((a, b) => a - b);
  // a size typed = the product's in any order (100×220 is 220×100 on the site), or its first two of three; one number = any of its numbers
  const sizeHit = (want, dims) => dims.some((d) => (want.length === 1 ? d.includes(want[0]) : same(want, d.slice(0, want.length)) || same(up(want), up(d))));
  const wordHit = (w, e) => (/^\d+(?:\.\d+)?$/.test(w) ? e.hay.includes(' ' + w + ' ') || sizeHit([Number(w)], e.dims) : e.hay.includes(' ' + w) || e.hay.includes(' ' + bare(w)) || (!!SPOKEN[w] && e.hay.includes(' ' + SPOKEN[w]))) || (w.length >= 4 && e.sku.includes(w));

  const nums = (p) => ((((p.sizes[0] || {}).t || '').match(/\d+(?:\.\d+)?/g)) || []).map(Number);
  function find(ix, text, o) {
    const out = (L, by) => { const n = norm(text); const rank = (e) => (e.sku && e.sku === clean(text).toLowerCase() ? 0 : n && (e.en === n || e.ar === n) ? 1 : n && (e.en.startsWith(n) || e.ar.startsWith(n)) ? 2 : 3);
      const list = L.map((e) => ({ e, r: rank(e), d: nums(e.p) })).sort((x, y) => x.r - y.r || (x.e.p.name < y.e.p.name ? -1 : x.e.p.name > y.e.p.name ? 1 : 0) || (y.e.p.live ? 1 : 0) - (x.e.p.live ? 1 : 0)
        || (x.d.length ? 0 : 1) - (y.d.length ? 0 : 1) || (x.d[0] || 0) - (y.d[0] || 0) || (x.d[1] || 0) - (y.d[1] || 0) || (x.e.p.price || 0) - (y.e.p.price || 0) || y.e.p.id - x.e.p.id).map((x) => x.e.p);
      list.by = by; return list; };
    const n = norm(text); const sk = clean(text).toLowerCase(); if (!ix || (!n && !sk)) return out([], '');
    const said = ix.rows.filter((e) => (n && (e.en.includes(n) || e.ar.includes(n))) || (sk && e.sku.includes(sk)));
    if (said.length || (o && o.phrase)) return out(said, said.length ? 'phrase' : '');
    const w = wordsOf(text); if (!w.sizes.length && !w.words.length) return out([], '');
    const all = ix.rows.filter((e) => w.sizes.every((s) => sizeHit(s, e.dims)) && w.words.every((x) => wordHit(x, e)));
    return out(all, all.length ? 'words' : '');
  }

  // ---- narrowing
  const NONE = '-'; // the products that have no size (or colour) written
  const KEYS = [['maker', 'المبتكر', 'من غير مبتكر', (p) => (p.maker && p.makerName ? [[p.maker, p.makerName]] : [])],
    ['size', 'المقاس', 'من غير مقاس', (p) => (p.sizes || []).map((x) => [x.k, x.t, x.unit])], ['color', 'اللون', 'من غير لون', (p) => (p.colors || []).map((x) => [x.k, x.t])]];
  const holds = (p, get, v) => { const L = get(p); return v === NONE ? !L.length : L.some((x) => x[0] === v); };
  const narrow = (list, sel, but) => list.filter((p) => KEYS.every(([key, , , get]) => key === but || !sel || !sel[key] || holds(p, get, sel[key])));
  function facets(list, sel) {
    if (!list || !list.length) return [];
    return KEYS.map(([key, label, none, get]) => {
      const L = narrow(list, sel, key); const by = new Map(); let without = 0;
      L.forEach((p) => { const vs = get(p); if (!vs.length) { without += 1; return; } vs.forEach(([v, t, unit]) => { const x = by.get(v) || { value: v, label: t, unit: !!unit, n: 0 }; if (unit && !x.unit) { x.label = t; x.unit = true; } x.n += 1; by.set(v, x); }); });
      const options = [...by.values()].map((x) => ({ value: x.value, label: key === 'maker' ? FSI + x.label + PDI : x.label, n: x.n })); // a Latin name beside its count in an Arabic line
      if (key === 'size') options.sort((a, b) => { const x = (a.label.match(/\d+(?:\.\d+)?/g) || []).map(Number); const y = (b.label.match(/\d+(?:\.\d+)?/g) || []).map(Number); return (x.length ? 0 : 1) - (y.length ? 0 : 1) || (x[0] || 0) - (y[0] || 0) || (x[1] || 0) - (y[1] || 0) || (x[2] || 0) - (y[2] || 0) || a.label.localeCompare(b.label, 'ar'); });
      else options.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'ar'));
      if (without && options.length && !(key === 'maker')) options.push({ value: NONE, label: none, n: without });
      return { key, label, all: L.length, options };
    }).filter((f) => f.options.length > 1 || (sel && sel[f.key] && f.options.length));
  }
  function valid(list, sel) { const out = {}; const s = sel || {}; KEYS.forEach(([key, , , get]) => { if (s[key] && (list || []).some((p) => holds(p, get, s[key]))) out[key] = s[key]; }); return out; }

  const facts = (r) => { const p = product(r, null); return { size: sizeLine(p), color: colorLine(p), price: priceText(p), line: line(p) }; };
  return Object.freeze({ norm, sizeOf, dimsIn, index, find, bySku, facets, valid, narrow, facts, product, sizeLine, colorLine, line, priceText, names, count, NONE });
});
