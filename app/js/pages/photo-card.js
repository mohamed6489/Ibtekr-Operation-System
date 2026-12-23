/* «المنتج من صورته» — what is said and shown of a search by a photo (docs/superpowers/plans/2026-12-23-product-photo-search.md; Safwat 22 Dec: «لما
   ارفع لمساعد خدمة العملاء اي صورة لمنتج عندنا في الموقع يلاقيها»). Not a block. The search itself is IBPhotoSearch; the words here are pure:
     IBPhotoCard.about(text)      → the words sent with the photo ask about the product itself (or there are none) — its card answers them
     IBPhotoCard.facts(id)        → a product as it is said: name, sizes, colours, price, maker, SKU, what is available, its page on the site
     IBPhotoCard.say(shots)       → the answer's words in the chat (kept with it: the card is this visit's) · lead(shots) → the short line above
                                    the card while it is there ('' = the words themselves)
     IBPhotoCard.reply(ids)       → «انسخ رد للعميل»: the product(s) in a customer's words — never the maker, the SKU or how many we have
     IBPhotoCard.why(reason)      → a refusal of the search in words
     IBPhotoCard.card(shots, o)   → the answer's card: the product (or the nearest ones to pick from), «انسخ رد للعميل» · «افتح على الموقع» ·
                                    «افتح المنتج», and under it the nearest ones, if it is not the one. o = { id, redraw, page(id, name), settings() | null,
                                    outside: { label, run } | null }
     IBPhotoCard.settings(o)      → the settings' card in «خدمة العملاء الذكية»: how many photos are ready, «جهّز صور المنتجات»
   A shot = { name, thumb, kind: 'sure' | 'unsure' | 'none', same: [ids], list: [{ id, score }], left } and, on this visit, pick (the product the
   member chose) and show (how many of the nearest are out). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBPhotoCard = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
  const LRM = '\u200e'; const mark = (s) => String(s || '').replace(/\u2066/g, LRM).replace(/[\u2068\u2069]/g, ''); // out of the page a size keeps its order with one old mark — every phone knows it
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[؟?!.,،:;«»"()]/g, ' ').replace(/\s+/g, ' ').trim();
  const PF = () => w.IBProductFind; const PR = () => w.IBProducts;
  const count = (n) => (PF() && PF().count ? PF().count(n) : n + ' منتج');
  const photos = (n) => (n === 1 ? 'صورة واحدة' : n === 2 ? 'صورتين' : n0(n) + (n % 100 >= 3 && n % 100 <= 10 ? ' صور' : ' صورة'));

  // ---- the words sent with the photo: ASK = a question its card answers whatever stands beside it («رد على العميل بسعره»); WEAK = the product, or
  // which one it is — unless the words want another thing of it (OTHER: a complaint, a text to write, a chat to sum up)
  const words = (list) => new RegExp('(^| )(ال|ب|لل|و|ل|ف)?(' + list + ')( |$)');
  const ASK = words('سعر|سعره|سعرها|بكام|كام|تمن|تمنه|مقاس|مقاسه|مقاسها|مقاسات|مقاساته|لون|لونه|لونها|الوان|الوانه|متاح|متاحه|متوفر|متوفره|مخزون|خامه|خامته|لينك|لينكه|رابط|اسمه|اسمها|sku|مبتكر|price|size|color|colour|available|stock|link');
  const WEAK = words('منتج|منتجات|موجود|موجوده|اسم|كود|بيانات|بياناته|تفاصيل|تفاصيله|ايه|انهي|هات|هاتلي|دور|دورلي|لاقي|لاقيلي|شوف|شوفلي|اعرف|جيب|جيبلي|عندنا|عندكم|زيه|زيها|شبهه|شبهها|product|details|find|what|which|this|search');
  const OTHER = words('رد|ردلي|اعتذار|اعتذر|اعتذرلها|اعتذرله|شكوي|مشكله|لخص|لخصلي|لخصها|لخصهولي|ملخص|ترجم|ترجملي|ترجمه|اكتب|اكتبلي|صيغ|صيغلي|صياغه|محادثه|شات|رساله|رسايل|اوردر|مكسور|مكسوره|تالف|تالفه|ناقص|مرتجع|ترجع|ترجعه|استرجاع|استبدال|فاتوره|بوليصه|تحويل|ايصال|اقول|اقولها|اقوله|ارد|اعمل|نعمل|اتصرف|زعلان|زعلانه|رايك|reply|write|translate|summarize|summarise|order|broken');
  const about = (text) => { const t = norm(text); return !t || ASK.test(t) || (!OTHER.test(t) && (t.split(' ').length <= 2 || WEAK.test(t))); };

  // ---- a product as it is said
  const single = () => !!(w.IBSettings && w.IBSettings.single && w.IBSettings.single());
  function stockOf(rec) {
    const P = PR(); const s = P && P.stockReady && P.stockReady() && P.stockFor ? P.stockFor(rec) : null; const one = single();
    if (s && s.hub > 0) return { k: 'ready', team: 'عندنا ' + n0(s.hub) + (s.maker > 0 && !one ? ' · عند المبتكر ' + n0(s.maker) : ''), said: 'متاح دلوقتي' };
    if (s && s.maker > 0) return { k: 'ready', team: (one ? 'جاهز ' : 'جاهز عند المبتكر ') + n0(s.maker), said: 'متاح دلوقتي' };
    if (rec.stockStatus === 'outofstock') return { k: 'out', team: 'نفد على الموقع', said: 'خلص حاليًا' };
    return s ? { k: 'order', team: 'بيتعمل بالطلب', said: 'متاح بالطلب — بيتعمل مخصوص لحضرتك' } : { k: '', team: '', said: '' }; // the stock did not load: nothing is said of it
  }
  function facts(id) {
    const P = PR(); const F = PF(); const rec = P && P.get ? P.get(id) : null; if (!rec || !F) return null;
    const p = F.product(rec, null, { single: single() }); const wide = (((p.sizes[0] || {}).t || '').match(/\d+(?:\.\d+)?/g) || []).slice(0, 2).map(Number);
    return { id: Number(rec.id), name: p.name, nameAr: rec.nameAr || '', nameEn: rec.nameEn || '', img: p.img, sku: p.sku, size: F.sizeLine(p), color: F.colorLine(p), sizes: p.sizes.length, colors: p.colors.length, price: F.priceText(p), from: p.from,
      order: [wide.length ? wide.reduce((a, b) => a * b, 1) : Infinity, p.price == null ? Infinity : Number(p.price)],
      maker: p.makerName, live: p.live, state: p.state, link: p.live && /^https:\/\//.test(rec.permalink || '') ? rec.permalink : '', stock: stockOf(rec) };
  }
  // the products that carry one photo: the ones on the site first, then the smaller size, then the lower price
  const less = (a, b) => (a === b ? 0 : a < b ? -1 : 1);
  const group = (ids) => ids.map(facts).filter(Boolean).sort((a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || less(a.order[0], b.order[0]) || less(a.order[1], b.order[1]) || a.id - b.id);

  const WHY = { old: 'المتصفح ده مابيعرفش يدوّر بالصورة — افتح السيستم من Chrome أو Edge أو Safari بآخر نسخة.', engine: 'محرك الصور مااشتغلش — جرّب تاني، ولو اتكررت اعمل رفريش.', photo: 'الصورة دي ماتقريتش — جرّب JPG أو PNG.',
    products: 'المنتجات ماتحمّلتش — جرّب تاني كمان شوية.', forbidden: 'البحث بالصورة محتاج صلاحية «المنتجات: عرض» — اطلبها من الأدمن.', not_ready: 'البحث بالصورة لسه مااتفعّلش على السيستم.', model: 'فيه نسخة أحدث من السيستم — اعمل رفريش للصفحة وجرّب تاني.',
    woo_down: 'الموقع ماردّش — جرّب تاني كمان شوية.', network: 'النت قطع — جرّب تاني.' };
  const why = (reason) => WHY[reason] || WHY.engine;
  const waiting = (left) => (left > 0 ? ' (لسه ' + photos(left) + ' من الموقع مااتجهّزتش للبحث — ممكن يكون منهم.)' : '');

  // ---- the answer's words: they stay in the chat after the card is gone, so the product is said whole
  const lineOf = (x) => [x.size, x.color, x.price].filter(Boolean).join(' · ');
  function sayOne(s, max) {
    if (s.kind === 'empty') return 'صور المنتجات لسه مااتجهّزتش للبحث بالصورة — بتتجهّز مرة واحدة من «الإعدادات › الذكاء الاصطناعي › المساعدين › خدمة العملاء الذكية».';
    if (s.kind === 'none') return 'مالقيتش منتج عندنا شبه الصورة دي. جرّب صورة أوضح للمنتج نفسه، أو اكتبلي اسمه أو الـ SKU.' + waiting(s.left);
    if (s.kind !== 'sure') return 'مش متأكد أنهي واحد فيهم — دول أقرب المنتجات للصورة. دوس على اللي تقصده وأطلعلك بياناته والرد للعميل.' + waiting(s.left);
    const L = group(s.same); if (!L.length) return why('products');
    if (L.length === 1) { const x = L[0];
      return ['ده «' + x.name + '»' + (x.live ? '' : ' — ' + (x.state || 'مش منشور') + ' على الموقع'), lineOf(x), [x.maker ? 'المبتكر: ' + x.maker : '', x.stock.team ? 'المتاح: ' + x.stock.team : '', x.sku ? 'SKU: ' + x.sku : ''].filter(Boolean).join(' · '), x.link].filter(Boolean).join('\n'); }
    const names = new Set(L.map((x) => x.name)); const one = names.size === 1 ? L[0].name : '';
    return ['الصورة دي على ' + count(L.length) + (one ? ' من «' + one + '»' : '') + ':'].concat(L.slice(0, max).map((x) => '• ' + [one ? '' : x.name, lineOf(x), x.live ? '' : x.state, x.sku].filter(Boolean).join(' — ')), L.length > max ? ['• و' + count(L.length - max) + ' كمان'] : []).join('\n');
  }
  // what stands above the card while it is there: the card itself says the product
  function lead(shots) {
    const L = shots || []; if (L.length === 1 && L[0].pick) return 'تمام — ده اللي اخترته:'; const hit = L.filter((s) => s.kind === 'sure').length; if (!hit) return '';
    return L.length === 1 ? (L[0].same.length > 1 ? 'لقيتها — الصورة دي على أكتر من منتج:' : 'لقيته — ده المنتج:') : hit === L.length ? 'لقيتهم كلهم:' : 'لقيت ' + hit + ' من ' + L.length + ' صور:';
  }
  const say = (shots) => { const L = shots || []; return L.length === 1 ? sayOne(L[0], 8) : L.map((s, i) => 'الصورة ' + (i + 1) + ': ' + sayOne(s, 3)).join('\n\n'); };

  // ---- «انسخ رد للعميل»
  function reply(ids) {
    const L = group(ids || []); if (!L.length) return ''; const HI = 'أهلًا بحضرتك 👋'; const nm = (x) => x.nameAr || x.nameEn || x.name;
    const on = L.filter((x) => x.live && x.stock.k !== 'out');
    if (!on.length) return [HI, '«' + nm(L[0]) + '» ' + (L[0].live ? 'خلص حاليًا' : 'مش متاح عندنا دلوقتي') + ' — تحب أرشّحلك حاجة قريبة منه؟'].join('\n');
    const END = 'تحب نسجّل لحضرتك الأوردر؟';
    if (on.length === 1) { const x = on[0];
      return mark([HI, 'المنتج ده «' + nm(x) + '»', x.size ? (x.sizes > 1 ? 'المقاسات: ' : 'المقاس: ') + x.size : '', x.color ? (x.colors > 1 ? 'الألوان: ' : 'اللون: ') + x.color : '', x.price ? 'السعر: ' + (x.from ? 'بيبدأ ' : '') + x.price : '',
        x.stock.said ? x.stock.said + '.' : '', x.link ? 'صوره وتفاصيله: ' + x.link : '', END].filter(Boolean).join('\n')); }
    const names = new Set(on.map(nm)); const one = names.size === 1;
    return mark([HI, one ? '«' + nm(on[0]) + '» موجود بأكتر من اختيار:' : 'دول المنتجات اللي في الصورة:'].concat(on.map((x) => '• ' + [one ? '' : '«' + nm(x) + '»', lineOf(x)].filter(Boolean).join(' — ') + (x.link ? '\n' + x.link : '')), ['تحب أنهي واحد نسجّله لحضرتك؟']).join('\n'));
  }

  // ---- the card
  const NEAR = 4; const NEAREST = 6; const MORE = 6;
  function copy(text, said) {
    const K = w.IBKit; const ok = () => K.toast(said, 'success'); const no = () => K.toast('المتصفح مانسخش — حدّد الكلام وانسخه بإيدك', 'error');
    try { w.navigator.clipboard.writeText(text).then(ok, no); } catch (e) { no(); }
  }
  function card(shots, o) {
    const U = w.IBUI; if (!U || !shots) return null; const h = U.h; const opt = o || {};
    const ph = (cls, src, alt) => { if (!src) return h('span', { class: cls + ' ph-none', 'aria-hidden': 'true' }, U.Icon('image', 'sm'));
      const im = h('img', { class: cls, src, alt: alt || '', loading: 'lazy', referrerpolicy: 'no-referrer', onError: () => { if (im.parentNode) im.replaceWith(h('span', { class: cls + ' ph-none', 'aria-hidden': 'true' }, U.Icon('image', 'sm'))); } }); return im; };
    // a press inside the card draws the chat again: the product it brought is shown, with the keyboard on its first button
    const again = (id) => { opt.redraw(); const f = () => { const el = w.document.getElementById(id); if (!el) return; const box = el.closest('.ph-hit') || el; box.scrollIntoView({ block: 'nearest' }); el.focus({ preventScroll: true }); }; w.requestAnimationFrame(() => w.requestAnimationFrame(f)); };
    const chip = (text, cls) => (text ? h('span', { class: 'ph-chip' + (cls ? ' ' + cls : '') }, h('bdi', null, text)) : null);
    const kv = (k, v) => (v ? h('div', { class: 'ph-kv' }, h('small', null, k), v) : null);
    const shotOf = (s, i) => {
      const uid = 'ph-' + (opt.id || 'x') + '-' + i; const L = group(s.pick ? [s.pick] : s.kind === 'sure' ? s.same : []); const x = L[0] || null; const many = L.length > 1;
      const ids = L.map((y) => y.id); const nearby = (s.list || []).map((y) => y.id).filter((id) => !ids.includes(id)); const show = Math.min(nearby.length, s.show || (x ? NEAR : NEAREST));
      const label = s.pick ? 'اللي اخترته' : many ? 'نفس الصورة على ' + count(L.length) : 'ده المنتج';
      const acts = x ? h('div', { class: 'ph-acts' },
        U.Button({ size: 'sm', type: 'primary', icon: 'copy', label: 'انسخ رد للعميل', attrs: { id: uid + '-copy', 'data-ph-reply': ids.join(' ') }, onClick: () => copy(reply(ids), 'الرد اتنسخ — الزقه في شات العميل') }),
        !many && x.link ? h('a', { class: 'btn btn-default sm', href: x.link, target: '_blank', rel: 'noopener noreferrer', 'data-ph-site': String(x.id) }, U.Icon('external', 'sm'), h('span', null, 'افتح على الموقع')) : null,
        !many && opt.page ? U.Button({ size: 'sm', icon: 'package', label: 'افتح المنتج', attrs: { 'data-ph-open': String(x.id) }, onClick: () => opt.page(x.id, x.name) }) : null) : null;
      const pick = (id) => { s.pick = id; s.show = Math.max(show, NEAREST); again(uid + '-copy'); };
      const row = (y) => h('button', { type: 'button', class: 'ph-row', 'data-ph-one': String(y.id), 'aria-label': [y.name, lineOf(y), y.sku].filter(Boolean).join(' — '), onClick: () => pick(y.id) },
        h('span', { class: 'ph-row-t' }, h('b', null, h('bdi', null, [y.size, y.color].filter(Boolean).join(' · ') || y.name)), h('small', { dir: 'ltr' }, y.sku)), h('span', { class: 'ph-row-p' }, y.price), y.stock.team || !y.live ? h('small', { class: 'ph-row-s' }, y.live ? y.stock.team : y.state) : null);
      // a grid of its own: what it is, the photo, the name, its facts (or its sizes) — a narrow chat puts the facts under the photo (the CSS)
      const facts1 = many ? h('div', { class: 'ph-f ph-rows' }, L.map(row)) : x ? h('div', { class: 'ph-f' }, h('div', { class: 'ph-chips' }, chip(x.size), chip(x.color), chip(x.price, 'gold'), x.live ? null : chip(x.state || 'مش منشور', 'warn')),
        h('div', { class: 'ph-kvs' }, kv('المتاح', x.stock.team ? h('span', { class: 'ph-st ' + x.stock.k }, x.stock.team) : null), kv('المبتكر', x.maker ? h('span', null, h('bdi', null, x.maker)) : null),
          kv('SKU', x.sku ? h('button', { type: 'button', class: 'ph-sku', dir: 'ltr', title: 'انسخ الـ SKU', 'aria-label': 'انسخ الـ SKU ' + x.sku, onClick: () => copy(x.sku, 'الـ SKU اتنسخ') }, x.sku, U.Icon('copy', 'sm')) : null))) : null;
      const hit = x ? h('div', { class: 'ph-hit', 'data-ph-product': ids.join(' ') }, h('span', { class: 'ph-ok' }, U.Icon('check', 'sm'), h('span', null, label)), ph('ph-img', x.img, x.name),
        h('div', { class: 'ph-b' }, h('b', { class: 'ph-name' }, h('bdi', null, x.name)), x.nameAr && x.nameAr !== x.name ? h('small', { class: 'ph-ar' }, x.nameAr) : null), facts1, acts) : null;
      const tile = (id) => { const y = facts(id); if (!y) return null; return h('button', { type: 'button', class: 'ph-tile', 'data-ph-near': String(id), title: y.name, 'aria-label': [y.name, lineOf(y), y.maker, y.sku, y.live ? '' : y.state].filter(Boolean).join(' — '), onClick: () => pick(id) },
        ph('ph-tile-i', y.img), h('b', null, h('bdi', null, y.name)), h('small', null, h('bdi', null, y.size || y.color || ' ')), h('span', { class: 'ph-tile-p' }, y.price || '—'), y.live ? null : h('i', { class: 'ph-tile-s' }, y.state)); };
      const near = s.kind !== 'none' && s.kind !== 'empty' && nearby.length ? h('div', { class: 'ph-near' }, h('small', { class: 'help' }, x ? 'لو مش هو — الأقرب له:' : 'الأقرب للصورة:'), h('div', { class: 'ph-tiles', 'data-ph-tiles': String(show) }, nearby.slice(0, show).map(tile)),
        nearby.length > show ? U.Button({ size: 'sm', label: 'وريني كمان', attrs: { id: uid + '-more', 'data-ph-more': '' }, onClick: () => { s.show = show + MORE; opt.redraw(); w.requestAnimationFrame(() => w.requestAnimationFrame(() => { const el = w.document.getElementById(uid + '-more'); if (el) el.focus({ preventScroll: true }); })); } }) : null) : null;
      if (!hit && !near && shots.length === 1) return null; // nothing to show: the words said it
      return h('section', { class: 'ph-shot', 'data-ph-shot': String(i), 'data-ph-kind': s.kind }, shots.length > 1 ? h('div', { class: 'ph-from' }, ph('ph-from-i', s.thumb), h('span', null, 'الصورة ' + (i + 1)), !hit && !near ? h('small', { class: 'help' }, 'مالقيتش منتج شبهها') : null) : null, hit, near);
    };
    const body = shots.map(shotOf).filter(Boolean); const out = opt.outside ? U.Button({ size: 'sm', icon: 'sparkle', label: opt.outside.label, attrs: { 'data-ph-outside': '' }, onClick: opt.outside.run }) : null; const set = opt.settings && shots.some((s) => s.kind === 'empty') ? U.Button({ size: 'sm', type: 'primary', icon: 'gear', label: 'جهّز صور المنتجات', attrs: { 'data-ph-go-set': '' }, onClick: opt.settings }) : null;
    return body.length || out || set ? h('div', { class: 'ph-card', 'data-ph-card': String(shots.length) }, body, out || set ? h('div', { class: 'ph-acts' }, set, out) : null) : null;
  }

  // ---- the settings' card
  let asked = false;
  function settings() {
    const U = w.IBUI; const K = w.IBKit; const PS = w.IBPhotoSearch; if (!U || !K || !PS || !w.IBProductPhotos || PS.off()) return null; const h = U.h;
    const box = h('div', { class: 'ph-set', 'data-ph-set': '', 'data-set-instant': '' }); let seen = false; let keys = false;
    const eta = (s) => (s == null ? '' : s < 60 ? ' — أقل من دقيقة' : ' — حوالي ' + (Math.round(s / 60) === 1 ? 'دقيقة' : Math.round(s / 60) === 2 ? 'دقيقتين' : n0(s / 60) + (Math.round(s / 60) <= 10 ? ' دقايق' : ' دقيقة')));
    const fill = () => {
      if (!PS.able()) { box.replaceChildren(U.InlineNote({ kind: 'warning', children: why('old') })); return; }
      const j = PS.job(); const left = j.left; const all = Math.max(0, j.total - j.bad); const pct = all ? Math.min(100, Math.floor((j.ready / all) * 100)) : 0; const done = j.known && !j.on && !left && !j.unread && j.total > 0;
      const head = !j.known && !j.on ? (j.reason ? why(j.reason) : 'بنشوف الصور…') : done ? 'كل صور المنتجات جاهزة' : j.ready ? n0(j.ready) + ' صورة جاهزة من ' + n0(all) : all ? photos(all) + ' مستنية التجهيز' : 'صور المنتجات لسه مااتجهّزتش';
      const note = j.on ? (j.halt ? 'بنقف بعد الصور اللي في إيدينا…' : j.phase === 'site' ? 'بنقرا لينكات الصور من الموقع' + (j.unread ? ' — فاضل ' + count(j.unread) : '') + '…' : 'بنجهّز الصور — فاضل ' + photos(left) + eta(j.eta) + '. سيب السيستم مفتوح؛ تقدر تكمّل شغلك في أي صفحة.')
        : j.phase === 'failed' && j.reason ? why(j.reason) + ' اللي اتجهّز محفوظ — «كمّل» بيكمّل من مكانه.' : j.phase === 'stopped' ? 'وقفت — اللي اتجهّز محفوظ، و«كمّل» بيكمّل من مكانه.'
          : done ? n0(j.ready) + ' صورة. أي منتج جديد صوره بتتجهّز لوحدها مع أول بحث بالصورة.' : j.known ? 'بتتجهّز مرة واحدة من جهازك وانت فاتح السيستم، وبعدها أي حد في الفريق يدوّر بالصورة.' : '';
      const btn = j.on ? U.Button({ size: 'sm', label: 'وقّف', disabled: j.halt, attrs: { 'data-ph-stop': '' }, onClick: () => PS.stop() })
        : j.known && !done ? U.Button({ size: 'sm', type: 'primary', icon: 'sparkle', label: j.ready ? 'كمّل تجهيز الصور' : 'جهّز صور المنتجات', attrs: { 'data-ph-prepare': '' }, onClick: () => { PS.prepare(); } })
          : !j.known && j.reason ? U.Button({ size: 'sm', icon: 'refresh', label: 'جرّب تاني', attrs: { 'data-ph-count': '' }, onClick: () => PS.count() }) : null;
      box.setAttribute('data-ph-set', j.on ? 'on' : done ? 'done' : j.known ? 'todo' : ''); box.setAttribute('aria-live', j.on ? 'off' : 'polite'); // read out when it ends, not at every batch
      const at = w.document.activeElement; if (box.contains(at)) keys = true; else if (at && at !== w.document.body) keys = false; // the button just pressed gives way to another: the keyboard goes to that one
      box.replaceChildren(...[h('div', { class: 'ph-set-h' }, h('span', { class: 'ph-set-ic' + (done ? ' ok' : '') }, U.Icon(done ? 'check' : 'image')), h('span', { class: 'ph-set-t' }, h('b', { 'data-ph-head': '' }, head), note ? h('small', { class: 'help', 'data-ph-note': '' }, note) : null), btn),
        j.total ? h('div', { class: 'bar', style: '--tone:var(--color-brand-default)', role: 'progressbar', 'aria-label': 'الصور الجاهزة', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, h('i', { style: 'width:' + pct + '%' })) : null,
        j.bad && !j.on ? h('p', { class: 't-small help ph-set-bad', 'data-ph-bad': String(j.bad) }, photos(j.bad) + ' الموقع مابعتهاش (اتشالت أو لينكها غلط) — باقي صور منتجاتهم شغّالة. ', h('button', { type: 'button', class: 'linkish', 'data-ph-again': '', onClick: () => { PS.prepare({ again: true }); } }, 'جرّبهم تاني')) : null].filter(Boolean));
      const b = keys ? box.querySelector('button:not([disabled])') : null; if (b) b.focus({ preventScroll: true });
    };
    const on = () => { if (box.isConnected) { seen = true; fill(); } else if (seen) w.document.removeEventListener('ib:product-photos', on); };
    w.document.addEventListener('ib:product-photos', on); fill(); if (PS.able() && (!asked || !PS.job().known)) { asked = true; PS.count(); }
    const el = K.Section('المنتج من صورته', [box, U.InlineNote({ children: 'أي حد في الفريق يرفع صورة منتج في شات «خدمة العملاء الذكية» (أو «دوّر بصورة» في خطوة اختيار المنتج) والسيستم يطلّعله المنتج ببياناته ورد جاهز للعميل. البحث بيحصل على جهاز العضو نفسه: مجاني، والصورة مابتروحش لأي شركة ومابتتخزنش.' })], null,
      { sub: 'السيستم بيقرا كل صورة على الموقع مرة واحدة عشان يعرف المنتج من أي صورة ليه', th: false, cols: false });
    el.setAttribute('data-ph-settings', ''); return el;
  }

  return Object.freeze({ about, facts, say, lead, reply, why, card, settings });
});
