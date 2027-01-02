/* «البائع الذكي» on the store (docs/superpowers/plans/2026-12-26-smart-seller.md, task 2) — in the generated app/smart-seller.js only
   (tools/imagine/embed.mjs), after seller-say.js; window.IBSellerKit = { api: the project's address }. The store carries one line of it on
   every page. On any page it only notes, in the visitor's own browser, what decision 4 needs (a visit, a checkout opened, an order's thank-you
   page); nothing about him leaves the browser. On a product's page — after the page has loaded and the browser is idle — it asks the server
   one small answer for that product (the same for every visitor, kept an hour) and shows the yarn-ball icon above WhatsApp. Nothing opens by
   itself: a press on the icon opens the bubble (the visit's one line, the offer with the welcome, the piece's line, made-to-order or ready)
   and only then the browser's own voice speaks — «اسكت» beside it; the × silences the seller for 90 days. Shadow DOM: the store's styles
   never reach it, its styles never reach the store; transforms only, still under prefers-reduced-motion. */
(function () {
  'use strict';
  if (window.IBSellerOn) return; window.IBSellerOn = true; // the line pasted twice = once
  const KIT = window.IBSellerKit || {}, S = window.IBSellerSay; if (!S) return;
  const html = document.documentElement;
  const LANG = /^en/i.test(html.lang || '') && !/^\/ar(\/|$)/.test(location.pathname) ? 'en' : 'ar';
  const EN = LANG === 'en';
  const KEY = 'ibSeller', SKEY = 'ibSellerS';
  const store = (k, s) => { try { return JSON.parse((s ? sessionStorage : localStorage).getItem(k) || 'null'); } catch (e) { return null; } };
  const keep = (k, v, s) => { try { (s ? sessionStorage : localStorage).setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: the seller just forgets */ } };
  const now = Date.now();
  const mem = S.memOf(store(KEY));
  let sess = store(SKEY, true) || {};
  if (S.visit(mem, now)) sess = { views: [] }; // a new visit: it may speak again
  const body = document.body ? document.body.className : '';
  const has = (c) => new RegExp('(^|\\s)' + c + '(\\s|$)').test(body);
  if (has('woocommerce-order-received') || /\/order-received\//.test(location.pathname)) mem.order = now; // the thank-you page
  else if (has('woocommerce-checkout')) mem.checkout = now; // the payment page opened — the thank-you page would come after it
  const save = () => { keep(KEY, mem); keep(SKEY, sess, true); };
  save();

  const id = Number((/(?:^|\s)postid-(\d+)(?=\s|$)/.exec(body) || [])[1]);
  if (!id || !has('single-product') || S.silenced(mem, now)) return;
  if (!Array.isArray(sess.views)) sess.views = [];
  if (!sess.views.includes(id)) { sess.views.push(id); sess.views = sess.views.slice(-40); }

  // what the page itself says: the price (the product's own, not a card's under it) and whether it is sold out
  const digits = (s) => Number(String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.]/g, '')) || 0;
  const OUT = '.related,.upsells,.cross-sells,.product-grid-item,.wd-products-nav,.wd-sticky-btn';
  const own = (sel) => [...document.querySelectorAll(sel)].find((e) => !e.closest(OUT)) || null;
  function priceNow() {
    const m = document.querySelector('meta[property="product:price:amount"]'); if (m && digits(m.content)) return digits(m.content);
    const p = own('.summary .price ins .amount') || own('.elementor-widget-wd_single_product_price .price ins') || own('.summary .price') || own('.elementor-widget-wd_single_product_price .price') || own('p.price');
    return p ? digits(p.textContent) : 0;
  }
  const stockNow = () => (own('.stock.out-of-stock') || document.querySelector('#product-' + id + '.outofstock, .product.post-' + id + '.outofstock') ? 'out' : 'in');
  // the visitor's cart from the store's own header (what its theme already drew — no call to the store)
  function cartNow() {
    const n = own('.wd-cart-number') || own('.cart-contents .count') || own('.cart-count'); if (!n) return null;
    const t = own('.wd-cart-subtotal .amount') || own('.cart-contents .amount');
    return { count: digits(n.textContent), total: t ? digits(t.textContent) : 0 };
  }

  const YARN = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="y-ball" cx="24" cy="24" r="17"/><g class="y-wind"><path d="M10 19c7-4 21-4 28 2"/><path d="M8.5 26c8-5 23-5 31 1"/><path d="M12 33c6-3 18-3 24 1"/><path d="M19 8c-4 7-4 25 1 32"/><path d="M29 8.5c4 8 4 23-1 31"/></g><path class="y-end" d="M38 32c4 3 6 7 4 10"/></svg>';
  const CSS = `:host{all:initial}
*{box-sizing:border-box;font-family:inherit}
.w{position:fixed;right:16px;bottom:148px;z-index:2147482000;display:flex;flex-direction:column;align-items:flex-end;gap:12px;font-family:Tajawal,Cairo,Tahoma,"Segoe UI",sans-serif;font-size:14.5px;line-height:1.6;color:#FFF7EF;direction:ltr}
.ic{position:relative;width:56px;height:56px;padding:0;margin:0;border:2px solid #005642;border-radius:50%;background:#f0e5cf;cursor:pointer;box-shadow:0 6px 18px rgba(23,20,13,.22);transform:translateZ(0);transition:transform .2s ease;-webkit-tap-highlight-color:transparent}
.ic:hover{transform:scale(1.06)}.ic:focus-visible{outline:3px solid #C39E57;outline-offset:3px}
.ic svg{width:100%;height:100%;display:block}
.y-ball{fill:#f0e5cf}.y-wind path,.y-end{fill:none;stroke:#005642;stroke-width:2.2;stroke-linecap:round}
.y-wind{transform-origin:24px 24px}
.talk .y-wind{animation:spin 2.4s linear infinite}
.dot{position:absolute;top:2px;inset-inline-end:2px;width:12px;height:12px;border-radius:50%;background:#C39E57;border:2px solid #f0e5cf}
.nudge{animation:nudge 1.1s ease 1}
.bb{direction:${EN ? 'ltr' : 'rtl'};position:relative;width:min(320px,calc(100vw - 32px));padding:14px 16px 12px;border-radius:14px;background:#005642;box-shadow:0 10px 30px rgba(23,20,13,.3);transform-origin:bottom right;animation:pop .18s ease-out}
.bb::after{content:"";position:absolute;bottom:-7px;right:22px;width:14px;height:14px;background:#005642;transform:rotate(45deg);border-radius:2px}
.bb p{margin:0 0 6px}.bb .say{font-weight:700}
.bb .offer{display:inline-block;margin:0 0 8px;padding:3px 10px;border-radius:999px;background:#C39E57;color:#2E2A1B;font-size:13px;font-weight:700}
.bb .mode{display:inline-flex;align-items:center;gap:6px;margin:2px 0 10px;padding:3px 10px;border-radius:6px;background:rgba(240,229,207,.14);color:#f0e5cf;font-size:13px}
.x{position:absolute;top:6px;${EN ? 'right' : 'left'}:6px;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:transparent;color:#f0e5cf;font-size:20px;line-height:1;cursor:pointer}
.x:hover{background:rgba(240,229,207,.16)}.x:focus-visible,.a button:focus-visible,.bd select:focus-visible{outline:2px solid #C39E57;outline-offset:2px}
.bb .tx{padding-${EN ? 'right' : 'left'}:24px}
.a{display:flex;flex-wrap:wrap;gap:8px}
.a button,.bd button{min-height:36px;padding:4px 14px;border:1.5px solid #f0e5cf;border-radius:6px;background:transparent;color:#FFF7EF;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}
.a button.p,.bd button.p{background:#f0e5cf;color:#005642}
.bd{margin-top:10px;padding-top:10px;border-top:1px solid rgba(240,229,207,.25)}
.bd .r{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px}
.bd select{min-height:36px;padding:0 8px;border:1.5px solid #f0e5cf;border-radius:6px;background:#004535;color:#FFF7EF;font:inherit;font-size:13.5px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (max-width:1279px){.ic{width:52px;height:52px}}
@media (max-width:1023px){.ic{width:48px;height:48px}}
@media (max-width:767px){.w{right:12px}.ic{width:48px;height:48px}}
@media (max-width:359px){.ic{width:40px;height:40px}}
@media (pointer:coarse){.a button,.bd button,.bd select,.x{min-height:44px;min-width:44px}}
@keyframes spin{to{transform:rotate(1turn)}}
@keyframes nudge{0%,100%{transform:rotate(0)}25%{transform:rotate(-12deg)}55%{transform:rotate(9deg)}80%{transform:rotate(-4deg)}}
@keyframes pop{from{transform:scale(.92);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.talk .y-wind,.nudge,.bb{animation:none}.ic{transition:none}}`;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const W = EN ? { icon: 'The smart seller — hear about this piece', close: 'Hide the seller for 90 days', hear: 'Listen', hush: 'Stop', imagine: 'Try «Imagine»',
    bAsk: 'When is your birthday? So we remember you', bSave: 'Save', bNo: 'Not now', day: 'Day', month: 'Month' }
    : { icon: 'البائع الذكي — اسمع عن القطعة دي', close: 'اخفي البائع ٩٠ يوم', hear: 'اسمعني', hush: 'اسكت', imagine: 'جرّب «تخيّل»',
      bAsk: 'عيد ميلادك إمتى؟ عشان نفتكرك', bSave: 'احفظ', bNo: 'مش دلوقتي', day: 'اليوم', month: 'الشهر' };

  let info = null, pick = null, host = null, root = null, open = false;
  const voice = () => { const sy = window.speechSynthesis; if (!sy || !info || !info.say.voice) return null; const v = sy.getVoices().find((x) => (x.lang || '').toLowerCase().startsWith(LANG)); return v || null; };
  // the line's own file when the seller's page has made one for these exact words (Safwat 27 Dec — brief-azure-voice.md §3: made on the
  // server once, served as a link); anything else — no file, a dead link, a browser that refuses it — is the browser's own voice as before
  let audio = null;
  const canHear = () => !!(info && info.say.voice && (info.voice || voice())); // a browser with no Arabic voice still plays the file — and needs its «اسكت»
  function talk(on) { const ic = root && root.querySelector('.ic'); if (ic) ic.classList.toggle('talk', !!on); }
  function speakBrowser(text) {
    const sy = window.speechSynthesis, v = voice(); if (!sy || !v) return;
    sy.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = info.say.rate; u.pitch = info.say.pitch;
    talk(true); u.onend = u.onerror = () => talk(false); sy.speak(u);
  }
  function playFile(url, text) {
    try {
      const a = new Audio(url); a.preload = 'auto'; audio = a;
      const over = () => { const mine = audio === a; if (mine) { audio = null; talk(false); } return mine; };
      const back = () => { if (over() && text) speakBrowser(text); }; // once (a dead link says it twice), and never after «اسكت»: a pause refuses a play that had not begun
      a.onended = over;
      a.onerror = back;
      talk(true);
      const r = a.play(); if (r && typeof r.catch === 'function') r.catch(back);
      return true;
    } catch (e) { audio = null; return false; }
  }
  function speak(text) {
    if (!info || !info.say.voice) return; // «الزائر يقدر يسمع الكلام» off: neither the file nor the browser's voice
    if (info.voice && playFile(String(info.voice), text)) return;
    speakBrowser(text);
  }
  const hush = () => { try { if (audio) { audio.pause(); audio = null; } } catch (e) { /* no file */ } try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch (e) { /* no voice */ } talk(false); };
  const words = () => [pick && pick.line, pick && pick.offer, info.line, S.modeLine(info, LANG)].filter(Boolean).join(' ');

  function bubble() {
    const m = S.modeLine(info, LANG), many = pick && pick.state === 'many' && info.say.imagine, hasV = canHear();
    const ask = !mem.bday && !mem.askedB && mem.visits >= 2; // asked once, on a later visit; kept in his browser only
    const months = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return `<div class="bb" id="ibs-bb" role="dialog" aria-label="${esc(W.icon)}"><button type="button" class="x" data-ibs="x" aria-label="${esc(W.close)}" title="${esc(W.close)}">×</button>
<div class="tx" role="status" aria-live="polite">${pick ? `<p class="say">${esc(pick.line)}</p>` : ''}${pick && pick.offer ? `<span class="offer">${esc(pick.offer)}</span>` : ''}${info.line ? `<p>${esc(info.line)}</p>` : ''}${m ? `<span class="mode">${esc(m)}</span>` : ''}</div>
<div class="a">${hasV ? `<button type="button" class="p" data-ibs="hear">${esc(mem.quiet ? W.hear : W.hush)}</button>` : ''}${many ? `<button type="button" data-ibs="imagine">${esc(W.imagine)}</button>` : ''}</div>
${ask ? `<div class="bd"><p style="margin:0">${esc(W.bAsk)}</p><div class="r"><select data-ibs="bd-d" aria-label="${esc(W.day)}">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('')}</select><select data-ibs="bd-m" aria-label="${esc(W.month)}">${months.map((x, i) => `<option value="${i + 1}">${x}</option>`).join('')}</select><button type="button" class="p" data-ibs="bd-save">${esc(W.bSave)}</button><button type="button" data-ibs="bd-no">${esc(W.bNo)}</button></div></div>` : ''}</div>`;
  }
  function draw() {
    root.innerHTML = `<style>${CSS}</style><div class="w">${open ? bubble() : ''}<button type="button" class="ic${!open && pick ? ' nudge' : ''}" data-ibs="icon" aria-label="${esc(W.icon)}" aria-expanded="${open}" aria-controls="ibs-bb">${YARN}${!open && pick ? '<span class="dot" aria-hidden="true"></span>' : ''}</button></div>`;
  }
  function toggle(on) {
    open = on; if (!on) hush();
    if (on && pick) S.said(mem, sess, pick, Date.now()); // said once he opened it — its pause starts
    save(); draw();
    if (on && !mem.quiet) speak(words()); // the press is the visitor's — the voice never starts by itself
    if (!on) root.querySelector('.ic').focus({ preventScroll: true });
  }
  function act(k) {
    if (k === 'icon') return toggle(!open);
    if (k === 'x') { hush(); S.silence(mem, Date.now()); save(); host.remove(); return; }
    if (k === 'hear') { mem.quiet = !mem.quiet; if (mem.quiet) hush(); save(); draw(); if (!mem.quiet) speak(words()); return; } // drawn first: the yarn winds while he talks
    if (k === 'imagine') { const I = window.IBImagine; if (I && I.open) I.open({ kind: 'piece', product: id }); else location.href = info.say.imagine; return; }
    if (k === 'bd-save') { const d = Number(root.querySelector('[data-ibs="bd-d"]').value), m = Number(root.querySelector('[data-ibs="bd-m"]').value); if (d && m) mem.bday = String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); mem.askedB = Date.now(); save(); draw(); return; }
    if (k === 'bd-no') { mem.askedB = Date.now(); save(); draw(); }
  }
  function show() {
    host = document.createElement('div'); host.setAttribute('data-ibtekr-seller', ''); root = host.attachShadow({ mode: 'open' });
    root.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-ibs]'); if (b && b.tagName === 'BUTTON') act(b.dataset.ibs); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) toggle(false); });
    document.addEventListener('click', (e) => { if (open && !e.composedPath().includes(host)) toggle(false); });
    document.body.append(host); draw();
    if (window.speechSynthesis && window.speechSynthesis.onvoiceschanged !== undefined) window.speechSynthesis.onvoiceschanged = () => { if (open) draw(); };
  }
  async function start() {
    let r; try { r = await (await fetch(String(KIT.api || '') + '/functions/v1/imagine?seller=' + id + '&lang=' + LANG)).json(); } catch (e) { return; }
    if (!r || r.on !== true || !r.say) return;
    info = r;
    const price = priceNow(), stock = stockNow(), t = Date.now();
    const was = S.see(mem, id, price, stock, t);
    pick = S.choose({ id, price, stock, was, cart: cartNow(), views: sess.views.length, lang: LANG }, r.say, mem, sess, t);
    save(); if (!info.line && !pick) return; // nothing to say about it
    show();
  }
  // after the page is drawn and the browser has nothing better to do — the store's own first paint never waits for the seller
  const later = () => (window.requestIdleCallback ? window.requestIdleCallback(start, { timeout: 4000 }) : setTimeout(start, 1200));
  if (document.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true });
})();
