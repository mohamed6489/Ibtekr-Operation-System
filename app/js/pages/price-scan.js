/* «أسعار المنافسين» in the ops assistant's chat (Safwat 28 Nov — «مساعد التشغيل عايزك تضيفله جوجل لينس بحيث لو اديته منتجات يدوّر على
   تسعيرها … و يجيب اسعار المنافسين بجوجل لينس و يحطهم في شيت»; docs/superpowers/plans/2026-12-01-price-scan.md). Not a block.
   The server reads Google Lens through SerpApi (mkt-publish price_scan — no model): this file is the ask's words, the answer's card
   and the sheet. Nothing here talks to the server.
     IBPriceScan.detect(text, { photo })  → pure: { q } when the words ask for the competitors' prices (q = the product said, to
                                             search the picker with), else null. With a photo attached, «سعّر ده» is enough.
     IBPriceScan.sheet(x)                 → pure: the share popup's spec (IBShare) — a row a competitor, then the lowest / highest /
                                             average under each product (the Egyptian pound alone)
     IBPriceScan.card(x, o)               → the answer's card (browser): a product a block — ours, the pound's lowest / highest /
                                             average, the competitors' rows — «مشاركة (شيت)» and «دوّر تاني» (o.again(ids))
     IBPriceScan.shrink(b64)              → browser: an attached photo as a JPEG SerpApi takes (≤ 1024px, ≤ 480 KB) — base64 | null
   x = { items: [{ id, sku, name, facts (its size and colour, from the page), img, price, state, at, matches: [{ source, title, link, price, currency, stock, thumb }], stats:
   { n, min, max, avg } | null, seen: { all, own, unpriced } | null, uploaded }], left } as IBMarketing.priceScan returns it. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBPriceScan = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[؟?!.,،:;«»"()]/g, ' ').replace(/\s+/g, ' ').trim();
  const pad = (t) => ' ' + t + ' ';
  const LENS = /\s(جوجل لينس|لينس|google lens|lens)\s/;
  const PRICE = /\s(ال)?(سعر|اسعار|تسعير|تسعيره|تسعيرها|تسعيرهم|سعره|سعرها|سعرهم|سعرنا|اسعارها|اسعارهم|اسعارنا|بكام|prices?|pricing)\s/;
  const RIVAL = /\s(ب|في)?(ال|لل)?(منافس|منافسين|سوق|competitors?)\s|\s(بره|برا|جوجل|google)\s/;
  const PRICE_IT = /\s(سعرلي|سعرها|سعرهالي|سعرهم|سعرهملي|سعره|سعرهولي)\s/; // «سعّرلي» — price it for me
  const EDIT = /\s(عدل|عدلي|غير|غيرلي|خلي|خليه|خليها|زود|زودلي|نزل|نزللي|حط|اكتب|حدث|edit|change|set)\s/;
  // the words of the ask itself: what is left after them is the product said
  const FILL = new Set(['اسعار', 'سعر', 'السعر', 'الاسعار', 'تسعير', 'تسعيره', 'تسعيرها', 'تسعيرهم', 'سعره', 'سعرها', 'سعرهم', 'اسعارها', 'اسعارهم', 'سعرنا', 'اسعارنا', 'بكام', 'سعرلي', 'سعرهالي', 'سعرهملي', 'سعرهولي', 'منافس', 'المنافس', 'منافسين', 'المنافسين', 'للمنافسين',
    'سوق', 'السوق', 'بره', 'برا', 'جوجل', 'google', 'لينس', 'lens', 'competitor', 'competitors', 'دور', 'دورلي', 'هات', 'هاتلي', 'شوف', 'شوفلي', 'قارن', 'قارنلي', 'اعرف', 'عايز', 'عاوز', 'محتاج', 'ممكن', 'لو', 'سمحت', 'علي', 'على', 'عن', 'عند', 'في', 'من',
    'مع', 'ب', 'ل', 'لل', 'و', 'لي', 'ليا', 'منتج', 'المنتج', 'للمنتج', 'منتجات', 'المنتجات', 'للمنتجات', 'ده', 'دي', 'دول', 'دا', 'بتاع', 'بتاعه', 'بتاعت', 'بتاعتها', 'sku', 'الصوره', 'صوره', 'الصور', 'كام', 'ايه', 'هو', 'هي', 'ال', 'price', 'prices', 'pricing', 'for', 'of', 'the', 'in', 'market', 'on']);

  /**
   * The words ask for the competitors' prices? → { q } | null. Google Lens named, a price beside the competitors / the market / Google,
   * or «سعّرلي …»; never an edit («عدّل سعر المنتج», «خلّي السعر 500») — and with a photo attached, a price word alone.
   */
  function detect(text, o) {
    const raw = String(text == null ? '' : text).trim(); const t = norm(raw); const photo = !!(o && o.photo);
    if (!t) return photo ? null : null;
    if (t.length > 200) return null;
    const p = pad(t);
    if (EDIT.test(p)) return null;
    const yes = LENS.test(p) || (PRICE.test(p) && RIVAL.test(p)) || PRICE_IT.test(p) || (photo && PRICE.test(p));
    if (!yes) return null;
    if (/\d/.test(t) && /\s(ب|بـ)\s?\d|\s\d+\s?(جنيه|ج م|egp|le)\s/.test(p)) return null; // «سعّر ده بـ 500»: a price given is no search
    const left = raw.replace(/[؟?!،,«»"()]/g, ' ').split(/\s+/).filter(Boolean).filter((tok) => { const n = norm(tok); return n && !FILL.has(n) && !FILL.has(n.replace(/^(لل|ال|ل|ب)(?=.{3,})/, '')); });
    return { q: left.length && left.length <= 6 ? left.join(' ').slice(0, 80) : '' };
  }

  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
  const isRead = (it) => it && (it.state === 'ok' || it.state === 'cached');
  const CUR_AR = { EGP: 'ج.م', USD: 'دولار', EUR: 'يورو', GBP: 'إسترليني', SAR: 'ريال سعودي', AED: 'درهم', KWD: 'دينار كويتي', CAD: 'دولار كندي', AUD: 'دولار أسترالي', TRY: 'ليرة', INR: 'روبية', CNY: 'يوان' };
  const curName = (c) => CUR_AR[c] || (c && c !== '?' ? c : 'عملة مش معروفة');
  const stockWord = (s) => (s === true ? 'متاح' : s === false ? 'مش متاح' : '—');
  const gapOf = (ours, st) => { const o = Number(ours); return st && o > 0 && st.avg > 0 ? Math.round(((o - st.avg) / st.avg) * 100) : null; };
  const gapWord = (g) => (g == null ? '' : g === 0 ? 'سعرنا زي المتوسط' : 'سعرنا ' + (g > 0 ? 'أعلى' : 'أقل') + ' من المتوسط بـ ' + n0(Math.abs(g)) + '%');
  const dayOf = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const NOTE = 'النتايج منتجات شبهه بالصورة من جوجل لينس — مش لازم نفس المنتج بالظبط، والسعر زي ما المحل كاتبه.';

  /** The sheet (IBShare's spec): a row a competitor — المنتج · SKU · سعرنا · المنافس · اسم منتجه · سعره · العملة · متاح · اللينك — then the pound's lowest / highest / average under each product. */
  function sheet(x) {
    const items = (x && Array.isArray(x.items) ? x.items : []).filter(isRead); const rows = [];
    for (const it of items) {
      const ours = it.price ? Number(it.price) : '';
      for (const m of it.matches || []) rows.push([it.name, it.sku || '—', ours === '' ? '—' : ours, m.source, m.title, Number(m.price), curName(m.currency), stockWord(m.stock), m.link]);
      if (!(it.matches || []).length) rows.push([it.name, it.sku || '—', ours === '' ? '—' : ours, 'مفيش منافسين بسعر', '—', '—', '—', '—', '—']);
      const s = it.stats;
      if (s) {
        rows.push([it.name, it.sku || '—', ours === '' ? '—' : ours, 'أقل سعر (بالجنيه)', n0(s.n) + ' منافس', s.min, curName('EGP'), '—', '—']);
        rows.push([it.name, it.sku || '—', ours === '' ? '—' : ours, 'أعلى سعر (بالجنيه)', n0(s.n) + ' منافس', s.max, curName('EGP'), '—', '—']);
        rows.push([it.name, it.sku || '—', ours === '' ? '—' : ours, 'المتوسط (بالجنيه)', gapWord(gapOf(it.price, s)) || '—', s.avg, curName('EGP'), '—', '—']);
      }
    }
    const priced = items.reduce((a, it) => a + (it.matches || []).length, 0);
    return { title: 'أسعار المنافسين — جوجل لينس', sub: n0(items.length) + (items.length === 1 ? ' منتج' : ' منتجات') + ' · ' + n0(priced) + ' سعر عند المنافسين · مصر', name: 'أسعار المنافسين',
      summary: [{ label: 'المنتجات', value: n0(items.length) }, { label: 'أسعار المنافسين', value: n0(priced) }],
      headers: ['المنتج', 'SKU', 'سعرنا', 'المنافس', 'اسم منتجه', 'سعره', 'العملة', 'متاح', 'اللينك'], rows, note: NOTE };
  }

  const STATE_WORD = { not_linked: 'SerpApi مش مربوط لسه', unauthorized: 'مفتاح SerpApi مرفوض', quota: 'باقة SerpApi خلصت الشهر ده', waiting: 'حد النهارده خلص — كمّل بكرة', provider: 'SerpApi ماردّش', failed: 'SerpApi ماردّش',
    missing: 'المنتج ده مش ظاهر عندي', no_image: 'المنتج ده مالوش صورة على الموقع', image: 'الصورة دي ماتنفعش — JPG أو PNG أو WebP' };
  /** The answer's card. o: { again(ids) → search these again (a new search each), link() → the admin's way to «الربط بالمنصات» } */
  function card(x, o) {
    const U = w.IBUI; if (!U || !x) return null; const h = U.h; const opt = o || {};
    const items = Array.isArray(x.items) ? x.items : []; const read = items.filter(isRead);
    const pic = (src, cls) => { if (!src) return h('span', { class: cls + ' ps-ph', 'aria-hidden': 'true' }, U.Icon('image', 'sm'));
      const im = h('img', { class: cls, src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: () => { if (im.parentNode) im.replaceWith(h('span', { class: cls + ' ps-ph', 'aria-hidden': 'true' }, U.Icon('image', 'sm'))); } }); return im; };
    const row = (m) => h('a', { class: 'ps-row' + (m.currency === 'EGP' ? '' : ' other'), href: m.link, target: '_blank', rel: 'noopener noreferrer', 'data-ps-match': m.currency, title: 'يفتح صفحة المنتج عند المنافس' },
      pic(m.thumb, 'ps-thumb'),
      h('span', { class: 'ps-what' }, h('b', { dir: 'auto' }, m.source), h('small', { dir: 'auto' }, m.title)),
      h('span', { class: 'ps-price' }, h('b', { dir: 'ltr' }, n0(m.price)), h('small', null, curName(m.currency)), m.stock === false ? h('small', { class: 'ps-out' }, 'مش متاح') : null));
    const block = (it) => {
      const s = it.stats; const gap = gapOf(it.price, s); const M = it.matches || [];
      const head = h('div', { class: 'ps-head' }, it.uploaded ? h('span', { class: 'ps-img ps-ph', 'aria-hidden': 'true' }, U.Icon('upload', 'sm')) : pic(it.img, 'ps-img'),
        h('span', { class: 'ps-name' }, h('b', { dir: 'auto' }, it.name), it.facts ? h('small', { class: 'ps-facts' }, it.facts) : null, it.sku ? h('small', { dir: 'ltr' }, it.sku) : it.uploaded ? h('small', null, 'صورة مرفوعة') : null),
        it.price ? h('span', { class: 'ps-ours' }, h('small', null, 'سعرنا'), h('b', { dir: 'ltr' }, n0(it.price)), h('small', null, 'ج.م')) : null);
      if (!isRead(it)) return h('div', { class: 'ps-item off', 'data-ps-item': it.id == null ? 'photo' : String(it.id), 'data-ps-state': it.state }, head, h('p', { class: 'help ps-why' }, STATE_WORD[it.state] || STATE_WORD.failed));
      const stats = s ? h('div', { class: 'ps-stats', 'data-ps-stats': String(s.n) }, [['أقل', s.min], ['أعلى', s.max], ['متوسط', s.avg]].map(([l, v]) => h('span', { class: 'ps-stat' }, h('small', null, l), h('b', { dir: 'ltr' }, n0(v)))),
        gap == null ? null : h('span', { class: 'ps-gap ' + (gap > 0 ? 'up' : gap < 0 ? 'down' : 'same'), 'data-ps-gap': String(gap) }, gapWord(gap))) : null;
      const none = !M.length ? h('p', { class: 'help ps-why' }, 'مالقيتش منافسين بسعر' + (it.seen && it.seen.unpriced ? ' — ' + n0(it.seen.unpriced) + ' نتيجة شبهه من غير سعر' : '') + '.') : null;
      const when = it.state === 'cached' && it.at ? h('small', { class: 'help ps-when' }, 'من بحث يوم ' + dayOf(it.at) + ' — «دوّر تاني» بيعمل بحث جديد.') : null;
      return h('div', { class: 'ps-item', 'data-ps-item': it.id == null ? 'photo' : String(it.id), 'data-ps-state': it.state }, head, stats, none, M.length ? h('div', { class: 'ps-rows' }, M.map(row)) : null, when);
    };
    const ids = read.filter((it) => it.id != null).map((it) => it.id);
    const off = items.some((it) => it.state === 'not_linked');
    return h('div', { class: 'ps-card', 'data-ps-card': String(read.length) },
      items.map(block),
      read.length ? h('p', { class: 't-small help ps-note' }, NOTE) : null,
      h('div', { class: 'acts-inline start' },
        read.some((it) => (it.matches || []).length) ? U.Button({ size: 'sm', type: 'primary', icon: 'share', label: 'مشاركة (شيت)', attrs: { 'data-ps-share': '' }, onClick: () => { if (w.IBShare) w.IBShare.open(sheet(x)); } }) : null,
        ids.length && opt.again ? U.Button({ size: 'sm', icon: 'refresh', label: 'دوّر تاني', attrs: { 'data-ps-again': '', title: 'بحث جديد لكل منتج — ' + n0(ids.length) + ' من باقة SerpApi' }, onClick: () => opt.again(ids) }) : null,
        x.left != null ? h('span', { class: 't-small help', 'data-ps-left': String(x.left) }, 'باقي ' + n0(x.left) + ' بحث في باقة الشهر') : null),
      off ? h('p', { class: 't-small help', 'data-ps-off': '' }, 'SerpApi مش مربوط لسه — بيتربط من «الإعدادات › الربط بالمنصات». ',
        opt.link ? h('button', { type: 'button', class: 'linkish', 'data-ps-link': '', onClick: () => opt.link() }, ' افتح الربط') : null) : null);
  }

  /** An attached photo (base64 JPEG as IBChatFiles read it) as SerpApi's Image API takes it: at most 1024px and 480 KB — base64, or null. */
  function shrink(b64) {
    return new Promise((res) => {
      if (typeof document === 'undefined' || !b64) { res(null); return; }
      const im = new Image();
      im.onload = () => {
        try {
          let side = 1024; let out = null;
          for (const q of [0.85, 0.75, 0.6, 0.5, 0.4]) {
            const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)); const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
            const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
            const url = cv.toDataURL('image/jpeg', q); const data = url.slice(url.indexOf(',') + 1);
            if (data.length * 0.75 <= 480 * 1024) { out = data; break; }
            if (q <= 0.6) side = 768;
          }
          res(out);
        } catch (e) { res(null); }
      };
      im.onerror = () => res(null);
      im.src = 'data:image/jpeg;base64,' + b64;
    });
  }

  return Object.freeze({ detect, sheet, card, shrink, norm, NOTE, STATE_WORD, curName, gapWord });
});
