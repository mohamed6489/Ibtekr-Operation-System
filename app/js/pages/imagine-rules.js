/* IBImagineRules — the pure rules of the team's «تخيّل» page (docs/superpowers/plans/2026-12-23-imagine.md phase 3). Not a block.
   The lists' shape is the server's imagine_list_ok (0291) word for word, so the page says what is wrong before the save:
     listError(kind, list) → null | the reason in words
     slugOf(en, ar, taken) → a new item's `v` ([a-z0-9_-]{1,30}, not taken) — a list item keeps its v for life (the looks point at it)
     usedBy(kind, v, looks) → the looks that use a value (a room / style / colour) — the page refuses to delete one in use
     lookIssues(look) → what a look still needs to be published (empty = ready)
     dotOf(x, y, w, h) → { x, y } in % of the picture, rounded to 0.1 and kept inside it
     statsOf(rows, cfg) → the counters summed: { open, rooms: [[ar, n]], styles, colors, budgets, looks: [[id, n]], products: [[id, n]],
       and the two popups' (decision 31): studio, tries, made, carts (a design, a room or a piece put in the cart), tried: [[id, n]] } */
(function (root, factory) {
  const api = factory(); root.IBImagineRules = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const KINDS = ['rooms', 'styles', 'colors', 'budgets'];
  const LIMIT = 10000000;
  const MAX_ITEMS = 5;
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const num = (x) => typeof x === 'number' && Number.isFinite(x);

  function listError(kind, list) {
    if (!KINDS.includes(kind)) return 'القايمة مش معروفة';
    if (!Array.isArray(list) || list.length < 1) return 'لازم القايمة يبقى فيها اختيار واحد على الأقل';
    if (list.length > 30) return '30 اختيار بالكتير';
    const seen = new Set();
    for (let i = 0; i < list.length; i += 1) {
      const x = list[i]; const n = i + 1;
      if (!isObj(x)) return 'اختيار رقم ' + n + ' مش صالح';
      const v = typeof x.v === 'string' ? x.v : '';
      if (!/^[a-z0-9_-]{1,30}$/.test(v) || seen.has(v)) return 'اختيار رقم ' + n + ': الكود مكرر أو مش صالح';
      seen.add(v);
      const ar = typeof x.ar === 'string' ? x.ar.trim() : '';
      if (!ar || ar.length > 40 || /[<>]/.test(ar)) return 'اختيار رقم ' + n + ': الاسم بالعربي من 1 لـ 40 حرف من غير < >';
      const en = x.en == null ? '' : String(x.en);
      if (en.length > 40 || /[<>]/.test(en)) return 'اختيار رقم ' + n + ': الاسم بالإنجليزي 40 حرف بالكتير من غير < >';
      if (kind === 'colors' && x.sw !== undefined) {
        if (!Array.isArray(x.sw) || x.sw.length < 1 || x.sw.length > 4 || x.sw.some((c) => typeof c !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(c))) return 'اختيار رقم ' + n + ': الألوان من 1 لـ 4 بشكل #RRGGBB';
      }
      if (kind === 'budgets') {
        if (!num(x.min) || x.min < 0 || x.min > LIMIT) return 'اختيار رقم ' + n + ': «من» رقم من 0';
        if (x.max == null) { if (n !== list.length) return '«فيما فوق» لآخر نطاق بس'; }
        else if (!num(x.max) || x.max <= x.min || x.max > LIMIT) return 'اختيار رقم ' + n + ': «لحد» لازم يبقى أكبر من «من»';
      }
    }
    return null;
  }

  function slugOf(en, ar, taken) {
    const have = new Set((taken || []).map(String));
    let base = String(en || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24);
    if (!base) base = 'item';
    let v = base; let i = 2;
    while (have.has(v)) { v = (base.slice(0, 24) + '-' + i).slice(0, 30); i += 1; }
    return v; // ar is the name only — a code is latin (the public page's links and the counters)
  }

  function usedBy(kind, v, looks) {
    const L = Array.isArray(looks) ? looks : [];
    if (kind === 'rooms') return L.filter((l) => l.room === v);
    if (kind === 'styles') return L.filter((l) => (l.styles || []).includes(v));
    if (kind === 'colors') return L.filter((l) => (l.colors || []).includes(v));
    return [];
  }

  function lookIssues(look) {
    const out = [];
    if (!look || !String(look.title || '').trim()) out.push('العنوان');
    if (!look || !look.image_path) out.push('صورة الغرفة');
    if (!look || !look.room) out.push('نوع الغرفة');
    const items = (look && Array.isArray(look.items)) ? look.items : [];
    if (!items.length) out.push('قطعة واحدة على الأقل');
    if (items.length > MAX_ITEMS) out.push(MAX_ITEMS + ' قطع بالكتير');
    return out;
  }

  const clamp = (n) => Math.min(100, Math.max(0, Math.round(n * 10) / 10));
  function dotOf(x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return null;
    return { x: clamp((x / w) * 100), y: clamp((y / h) * 100) };
  }

  function statsOf(rows, cfg) {
    const R = Array.isArray(rows) ? rows : []; const C = isObj(cfg) ? cfg : {};
    const sum = (kind) => { const m = new Map(); R.filter((r) => r.kind === kind).forEach((r) => m.set(r.key, (m.get(r.key) || 0) + (Number(r.n) || 0))); return m; };
    const named = (kind, list) => { const m = sum(kind); const names = new Map((list || []).map((x) => [x.v, x.ar])); return [...m.entries()].filter(([k]) => names.has(k)).map(([k, n]) => [names.get(k), n]).sort((a, b) => b[1] - a[1]); };
    const top = (kind) => [...sum(kind).entries()].sort((a, b) => b[1] - a[1]);
    const all = (...kinds) => kinds.reduce((n, k) => n + [...sum(k).values()].reduce((a, b) => a + b, 0), 0);
    return { open: all('open'), rooms: named('room', C.rooms), styles: named('style', C.styles), colors: named('color', C.colors), budgets: named('budget', C.budgets), looks: top('look'), products: top('product'),
      studio: all('studio'), tries: all('try'), made: all('made'), carts: all('cart', 'cart_room', 'cart_piece'), tried: top('try').filter(([k]) => Number(k) > 0) };
  }
  // a look's id as the counters keep it (the uuid without its dashes — imagine_count)
  const lookKey = (id) => String(id || '').replace(/-/g, '').toLowerCase();

  return Object.freeze({ KINDS, MAX_ITEMS, listError, slugOf, usedBy, lookIssues, dotOf, statsOf, lookKey });
});
