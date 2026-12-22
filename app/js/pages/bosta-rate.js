// «نجاح الاستلام (بوسطة)» — the customer's delivery success rate on Bosta (Safwat 22 Dec — «عايز اضيف نسبة نجاح استلام العميل من
// بوسطة»; docs/superpowers/plans/2026-12-22-bosta-rate.md). The order card (block 29 — next to «طريقة الدفع») and the customer's panel in
// «خدمة العملاء» (block 20 — under «التقييم») draw it from here, «النسبة واللون والكلمة» (decision 2): above 70% «عالية» green, 40–70%
// «متوسطة» orange, below 40% «ضعيفة» red — the tiers of the site's own Bosta plugin (bosta-woocommerce 4.5.7,
// get_success_rate_category) —, «جديد على بوسطة» when Bosta has no history for the phone, and the arrow ↑ / ↓ beside the new rate when
// the customer's new order moved it (decision 3: «سهم والنسبة الجديدة»). The word and the arrow say it without the colour. Not a block.
(function () {
  'use strict';
  const num = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  // 85 → «85%», 66.67 → «66.7%» (Bosta's own number, one decimal at most)
  const pct = (n) => String(Math.round(n * 10) / 10) + '%';
  const TIP = 'نسبة نجاح استلام العميل لشحناته على بوسطة';
  const MOVED = { up: 'زادت عن آخر مرة', down: 'قلّت عن آخر مرة' };

  /** { rate, state, trend } → { key, tone, word, text, arrow, moved, title, shown } */
  function of(r) {
    const x = r && typeof r === 'object' ? r : {};
    const rate = num(x.rate);
    const state = x.state || null;
    if (state === 'rated' && rate !== null) {
      const t = rate > 70 ? ['high', 'ok', 'عالية'] : rate >= 40 ? ['mid', 'warn', 'متوسطة'] : ['low', 'err', 'ضعيفة'];
      const arrow = x.trend === 'up' ? '↑' : x.trend === 'down' ? '↓' : '';
      const moved = MOVED[x.trend] || '';
      return { key: t[0], tone: t[1], word: t[2], text: pct(rate) + ' · ' + t[2], arrow, moved, title: TIP + (moved ? ' — ' + moved : ''), shown: true };
    }
    if (state === 'new') return { key: 'new', tone: 'new', word: 'جديد على بوسطة', text: 'جديد على بوسطة', arrow: '', moved: '', title: 'بوسطة مالهاش شحنات قبل كده للرقم ده', shown: true };
    if (state === 'none') return { key: 'none', tone: 'none', word: '', text: '—', arrow: '', moved: '', title: 'مفيش موبايل مصري للعميل', shown: false };
    if (state === 'failed') return { key: 'failed', tone: 'none', word: '', text: '—', arrow: '', moved: '', title: 'بوسطة ماردّتش على النسبة', shown: false };
    return { key: 'wait', tone: 'none', word: '', text: '—', arrow: '', moved: '', title: 'لسه ماتقرتش من بوسطة', shown: false };
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // block 29 (its own badge tones inside the orders page's shadow root)
  const BADGE = { ok: 's-ok', warn: 's-warn', err: 's-err', new: 's-proc' };
  /** The order card's badge as HTML. */
  function html(r) {
    const v = of(r);
    if (!v.shown) return '<span class="brate none" data-brate="' + v.key + '" title="' + esc(v.title) + '">—</span>';
    return '<span class="badge brate ' + BADGE[v.tone] + '" data-brate="' + v.key + '" title="' + esc(v.title) + '">' + esc(v.text)
      + (v.arrow ? '<span class="arr" aria-label="' + esc(v.moved) + '">' + v.arrow + '</span>' : '') + '</span>';
  }

  // block 20 (the kit's tags)
  const TAG = { ok: 'success', warn: 'orange', err: 'error', new: 'neutral' };
  /** The customer panel's tag as an element. */
  function el(r) {
    const v = of(r);
    const s = document.createElement('span');
    s.setAttribute('data-brate', v.key); s.title = v.title;
    if (!v.shown) { s.className = 't-small brate-none'; s.textContent = '—'; return s; }
    s.className = 'tg tg-' + TAG[v.tone] + ' brate';
    s.appendChild(document.createTextNode(v.text));
    if (v.arrow) { const a = document.createElement('span'); a.className = 'arr'; a.setAttribute('aria-label', v.moved); a.textContent = v.arrow; s.appendChild(a); }
    return s;
  }

  window.IBBostaRate = { of, html, el, pct };
})();
