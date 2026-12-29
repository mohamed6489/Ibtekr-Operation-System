/* «تخيّل مع ابتكر» — MADE BY tools/imagine/embed.mjs from app/js/pages/imagine/buttons.js and site-buttons.js. Do not edit it here:
   change those and run  node tools/imagine/embed.mjs  (decision 34 in docs/superpowers/plans/2026-12-23-imagine.md). */
(function () {
  if (window.IBImagineLoader) return; // the line pasted twice = once
  window.IBImagineLoader = { src: (document.currentScript || {}).src || '', api: "https://fsynculhaupcktzkfkdd.supabase.co" };
(function () {
  'use strict';
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const DEF = {
    on: false, place: 'after', layout: 'row', shape: 'soft', size: 'm',
    room: { text: { ar: 'ابني أوضتك حواليها', en: 'Build a room around it' }, look: 'line', icon: true },
    piece: { text: { ar: 'جرّبها في أوضتك', en: 'See it in your room' }, look: 'green', icon: true },
    note: { ar: '', en: '' }, all: 'none', cats: {}, products: {},
  };
  const OK = { place: ['after', 'before', 'price', 'gallery'], layout: ['stack', 'row'], shape: ['soft', 'round', 'square'], size: ['m', 'l'], look: ['gold', 'green', 'dark', 'line', 'soft'], kind: ['both', 'room', 'piece', 'none'] };
  const text = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  function of(saved) {
    const s = isObj(saved) ? saved : {}, one = (k, v, d) => (OK[k].includes(v) ? v : d);
    const words = (t, d) => { const x = isObj(t) ? t : {}; return { ar: text(x.ar, 100) || d.ar, en: text(x.en, 100) || d.en }; };
    const btn = (k) => { const b = isObj(s[k]) ? s[k] : {}, d = DEF[k]; return { text: words(b.text, d.text), look: one('look', b.look, d.look), icon: typeof b.icon === 'boolean' ? b.icon : d.icon }; };
    const map = (m) => Object.fromEntries(Object.entries(isObj(m) ? m : {}).filter(([id, v]) => /^[0-9]{1,12}$/.test(id) && OK.kind.includes(v)));
    return { on: s.on === true, place: one('place', s.place, DEF.place), layout: one('layout', s.layout, DEF.layout), shape: one('shape', s.shape, DEF.shape), size: one('size', s.size, DEF.size),
      room: btn('room'), piece: btn('piece'), note: words(s.note, DEF.note), all: one('kind', s.all, DEF.all), cats: map(s.cats), products: map(s.products) };
  }
  function kindFor(b, id, at, up) {
    const own = b.products[String(id)]; if (own) return own; if (!at.length) return 'none';
    const said = []; for (const c of at) { const seen = new Set(); for (let x = c; x && !seen.has(x); x = Number(up(x)) || 0) { seen.add(x); const v = b.cats[String(x)]; if (v) { said.push(v); break; } } }
    const all = said.length ? said : [b.all], room = all.some((v) => v === 'both' || v === 'room'), piece = all.some((v) => v === 'both' || v === 'piece');
    return room && piece ? 'both' : room ? 'room' : piece ? 'piece' : 'none';
  }
  function has(packed, id) { let at = 0; for (const x of String(packed || '').split('.')) { const n = parseInt(x, 36); if (!(n > 0)) return false; at += n; if (at === id) return true; if (at > id) return false; } return false; }

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const IC = { room: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6 10.5V19h12v-8.5"/><path d="M10 19v-5h4v5"/>', piece: '<path d="M8 4H5a1 1 0 0 0-1 1v3M16 4h3a1 1 0 0 1 1 1v3M8 20H5a1 1 0 0 1-1-1v-3M16 20h3a1 1 0 0 0 1-1v-3"/><path d="M8 12.5V11a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 11v1.5M7 12.5h10V15H7z"/>' };
  const CSS = `:host{display:block}
*{box-sizing:border-box}
.w{display:grid;gap:10px;font-size:14px;line-height:1.4}
.b{display:flex;flex-direction:column;gap:10px}
.l-row{flex-direction:row;flex-wrap:wrap}
.l-row button{flex:1 1 150px}
button{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:44px;margin:0;padding:6px 14px;border:1.5px solid transparent;border-radius:6px;background:transparent;color:inherit;font:inherit;font-weight:700;text-align:center;cursor:pointer;transition:background .15s,color .15s,border-color .15s;-webkit-tap-highlight-color:transparent}
.z-l button{min-height:52px;font-size:15.5px}
.s-round button{border-radius:999px}.s-square button{border-radius:0}
svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.k-gold{background:#C39E57;color:#2E2A1B}.k-gold:hover{background:#B28F4D}
.k-green{background:#005642;color:#FFF7EF}.k-green:hover{background:#0A6B54}
.k-dark{background:#2E2A1B;color:#FFF7EF}.k-dark:hover{background:#4A4430}
.k-line{border-color:#005642;color:#005642}.k-line:hover{background:#E3EFEA}
.k-soft{background:#F1E9D5;color:#005642}.k-soft:hover{background:#E8DCC0}
button:focus-visible{outline:2px solid #C39E57;outline-offset:2px}
button[aria-busy]{cursor:progress}button[aria-busy]>*{opacity:.25}
button[aria-busy]::after{content:"";position:absolute;width:18px;height:18px;border:2px solid currentColor;border-inline-start-color:transparent;border-radius:50%;animation:t .8s linear infinite}
p{margin:0;font-size:12.5px;text-align:center;color:#5E5848}
.over{gap:6px}.over .b{align-items:flex-end;gap:6px}.over button{width:auto;flex:none;min-height:40px;padding:4px 14px;box-shadow:0 2px 10px rgba(23,20,13,.22)}.over .k-line{background:#FFFDF9}.over p{display:none}
@media (pointer:coarse){.over button{min-height:44px}}
@keyframes t{to{transform:rotate(1turn)}}
@media (prefers-reduced-motion:reduce){button[aria-busy]::after{animation-duration:3s}}`;
  function html(look, which, lang) {
    const en = lang === 'en', one = (k) => { const b = look[k], w = en ? b.text.en : b.text.ar; return `<button type="button" class="k-${esc(b.look)}" data-imagine="${k}">${b.icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>` : ''}${w ? `<span>${esc(w)}</span>` : ''}</button>`; };
    const both = (which === 'both' || which === 'piece' ? one('piece') : '') + (which === 'both' || which === 'room' ? one('room') : ''), note = look.note && (en ? look.note.en : look.note.ar);
    return `<style>${CSS}</style><div class="w ${look.place === 'gallery' ? 'over' : ''}" dir="${en ? 'ltr' : 'rtl'}"><div class="b l-${esc(look.layout)} s-${esc(look.shape)} z-${esc(look.size)}">${both}</div>${note ? `<p>${esc(note)}</p>` : ''}</div>`;
  }
  window.IBImagineButtons = { DEF, OK, of, kindFor, has, html };
})();

const KIT = window.IBImagineLoader, HERE = KIT.src && !KIT.src.includes('/wp-content/') ? new URL('.', KIT.src).href : 'https://operation-system.ibtekr.club/', B = window.IBImagineButtons, LANG = /^en/i.test(document.documentElement.lang || '') ? 'en' : 'ar';
let coming = null;
function load() {
  if (!coming) coming = new Promise((ok, no) => {
    if (window.IBImagine && window.IBImagine.show) return ok(); // a page of ours: it is here already
    window.IBImaginePop = true; // «no page, the popup alone» (tools/imagine/embed.mjs)
    const s = document.createElement('script'); s.src = HERE + 'imagine-embed.js'; s.async = true; s.setAttribute('data-cfasync', 'false'); s.setAttribute('nowprocket', '');
    s.onload = () => (window.IBImagine && window.IBImagine.show ? ok() : no()); s.onerror = () => { coming = null; s.remove(); no(); }; document.head.append(s);
  });
  return coming;
}
async function open(want, btn) {
  if (btn) btn.setAttribute('aria-busy', 'true');
  try { await load(); window.IBImagine.show(Object.assign({ back: btn }, want)); } catch (e) { coming = null; oops(); } finally { if (btn) btn.removeAttribute('aria-busy'); }
}
function oops() {
  const p = document.createElement('div'); p.setAttribute('role', 'alert'); p.dir = LANG === 'en' ? 'ltr' : 'rtl';
  p.style.cssText = 'position:fixed;inset-inline:16px;bottom:88px;z-index:2147483600;width:fit-content;max-width:calc(100% - 32px);margin:0 auto;padding:12px 18px;border-radius:6px;background:#2E2A1B;color:#FFF7EF;font-size:14px;font-weight:600;line-height:1.5;text-align:center;box-shadow:0 6px 24px rgba(23,20,13,.28)';
  p.textContent = LANG === 'en' ? 'We couldn’t open it — check your connection and press again.' : 'مقدرناش نفتحها — اتأكد من النت ودوس تاني.'; document.body.append(p); setTimeout(() => p.remove(), 6000);
}
window.IBImagine = Object.assign(window.IBImagine || {}, { open });
const OUT = '.wd-sticky-btn,.wd-products-nav,.wd-dropdown,.product-grid-item,.related,.upsells,.cross-sells,.wd-products-element,.product-quick-view';
const first = (root, sel) => [...root.querySelectorAll(sel)].find((e) => !e.closest(OUT)) || null; // the page's own, not the sticky bar's or a card's
function put(root, place, box) {
  const form = first(root, 'form.cart'), price = first(root, '.elementor-widget-wd_single_product_price .price') || first(root, '.summary .price, p.price'), pic = first(root, '.wd-gallery-images') || first(root, '.woocommerce-product-gallery');
  if (place === 'gallery' && pic) { if (getComputedStyle(pic).position === 'static') pic.style.position = 'relative'; box.style.cssText = 'position:absolute;bottom:14px;inset-inline-end:14px;z-index:20;margin:0'; pic.append(box); return true; }
  box.style.cssText = `display:block;width:100%;clear:both;margin:${place === 'before' && form ? '0 0 12px' : '12px 0 0'};padding:0;border:0`;
  if (place === 'price' && price) price.after(box); else if (form) form[place === 'before' ? 'before' : 'after'](box); else if (price) price.after(box); else return false;
  return true;
}
async function product() {
  const cls = document.body.className, id = Number((/(?:^|\s)postid-(\d+)(?=\s|$)/.exec(cls) || [])[1]); if (!id || !/(^|\s)single-product(\s|$)/.test(cls)) return;
  let r; try { r = await (await fetch(KIT.api + '/functions/v1/imagine?buttons=1')).json(); } catch (e) { return; } if (!r || r.on !== true || !r.look) return;
  const which = B.has(r.both, id) ? 'both' : B.has(r.room, id) ? 'room' : B.has(r.piece, id) ? 'piece' : ''; if (!which) return;
  const root = document.getElementById('product-' + id) || document.querySelector('.single-product-page') || document.querySelector('div.product'); if (!root || root.querySelector('[data-imagine-buttons]')) return;
  const box = document.createElement('div'); box.setAttribute('data-imagine-buttons', ''); box.attachShadow({ mode: 'open' }).innerHTML = B.html(r.look, which, LANG); // drawn from checked words (buttons.js esc)
  if (!put(root, r.look.place, box)) return;
  new MutationObserver(() => { if (!box.isConnected) put(root, r.look.place, box); }).observe(root, { childList: true, subtree: true });
  const at = (e) => e.composedPath().find((x) => x.dataset && x.dataset.imagine);
  box.shadowRoot.addEventListener('click', (e) => { const b = at(e); if (b && !b.hasAttribute('aria-busy')) open({ kind: b.dataset.imagine, product: id, variation: Number((root.querySelector('form.cart [name="variation_id"]') || {}).value) || 0 }, b); });
  for (const type of ['pointerenter', 'touchstart', 'focusin']) box.addEventListener(type, () => { load().catch(() => {}); }, { once: true, passive: true }); // a hand on the way: the file starts to come
}
const kindOf = (hash) => (/^#imagine-(room|piece)$/.exec(hash || '') || [])[1] || '';
const ours = () => !!document.getElementById('ibtekr-imagine'); // the page of «تخيّل» itself answers its own links
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href*="#imagine-"]'), k = a && kindOf(a.hash); if (!k || ours() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  if (a.host !== location.host || a.pathname !== location.pathname) return; // another page: it opens there
  e.preventDefault(); open({ kind: k });
});
let hash = kindOf(location.hash) ? '' : location.hash;
function byHash() { const k = kindOf(location.hash); if (!k || ours()) { hash = location.hash; return; } history.replaceState(history.state, '', location.pathname + location.search + hash); open({ kind: k }); }
window.addEventListener('hashchange', byHash);
const begin = () => { byHash(); product(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();

})();
