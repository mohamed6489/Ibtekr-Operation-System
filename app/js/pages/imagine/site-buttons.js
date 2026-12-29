/* «تخيّل مع ابتكر» — the one line the store carries on every page (decision 34 in docs/superpowers/plans/2026-12-23-imagine.md). It is small
   on purpose and does two things only: on a product's page it asks the server which products carry which buttons (one answer for the whole
   store, kept in the visitor's browser ten minutes — nothing per page) and draws them where the team said; and on any page it opens the
   popup for a link of the store's to #imagine-room / #imagine-piece (a banner, a menu). The popup itself (app/imagine-embed.js) is
   downloaded when somebody reaches for a button, not before. In the generated app/imagine-buttons.js only (tools/imagine/embed.mjs), after
   buttons.js; window.IBImagineLoader = { src: this script's own address, api: the project's }. */
// the popup's file is beside this one — but not beside a copy of it: WP Rocket's «Minify JS» serves its own from the store's /wp-content/cache/min/
const KIT = window.IBImagineLoader, HERE = KIT.src && !KIT.src.includes('/wp-content/') ? new URL('.', KIT.src).href : 'https://operation-system.ibtekr.club/', B = window.IBImagineButtons, LANG = /^en/i.test(document.documentElement.lang || '') ? 'en' : 'ar';
let coming = null;
// the popup's own file, once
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
// the popup's file did not come (no net): a word at the bottom of the screen, and the button is there to press again
function oops() {
  const p = document.createElement('div'); p.setAttribute('role', 'alert'); p.dir = LANG === 'en' ? 'ltr' : 'rtl';
  p.style.cssText = 'position:fixed;inset-inline:16px;bottom:88px;z-index:2147483600;width:fit-content;max-width:calc(100% - 32px);margin:0 auto;padding:12px 18px;border-radius:6px;background:#2E2A1B;color:#FFF7EF;font-size:14px;font-weight:600;line-height:1.5;text-align:center;box-shadow:0 6px 24px rgba(23,20,13,.28)';
  p.textContent = LANG === 'en' ? 'We couldn’t open it — check your connection and press again.' : 'مقدرناش نفتحها — اتأكد من النت ودوس تاني.'; document.body.append(p); setTimeout(() => p.remove(), 6000);
}
window.IBImagine = Object.assign(window.IBImagine || {}, { open });

/* ---- the buttons on a product's page ---- */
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
  // the theme draws the gallery and the form again when a colour is picked: the buttons come back to their place
  new MutationObserver(() => { if (!box.isConnected) put(root, r.look.place, box); }).observe(root, { childList: true, subtree: true });
  const at = (e) => e.composedPath().find((x) => x.dataset && x.dataset.imagine);
  box.shadowRoot.addEventListener('click', (e) => { const b = at(e); if (b && !b.hasAttribute('aria-busy')) open({ kind: b.dataset.imagine, product: id, variation: Number((root.querySelector('form.cart [name="variation_id"]') || {}).value) || 0 }, b); });
  for (const type of ['pointerenter', 'touchstart', 'focusin']) box.addEventListener(type, () => { load().catch(() => {}); }, { once: true, passive: true }); // a hand on the way: the file starts to come
}

/* ---- a link of the store's to a popup ---- */
const kindOf = (hash) => (/^#imagine-(room|piece)$/.exec(hash || '') || [])[1] || '';
const ours = () => !!document.getElementById('ibtekr-imagine'); // the page of «تخيّل» itself answers its own links
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href*="#imagine-"]'), k = a && kindOf(a.hash); if (!k || ours() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  if (a.host !== location.host || a.pathname !== location.pathname) return; // another page: it opens there
  e.preventDefault(); open({ kind: k });
});
// a banner that moves the page by script, or a page opened with the popup's address: the address goes back to what it was
let hash = kindOf(location.hash) ? '' : location.hash;
function byHash() { const k = kindOf(location.hash); if (!k || ours()) { hash = location.hash; return; } history.replaceState(history.state, '', location.pathname + location.search + hash); open({ kind: k }); }
window.addEventListener('hashchange', byHash);
const begin = () => { byHash(); product(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin); else begin();
