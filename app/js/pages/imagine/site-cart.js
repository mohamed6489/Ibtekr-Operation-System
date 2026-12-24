/* «تخيّل مع ابتكر» — «أضف للعربة» inside a page of the store (decision 26 in docs/superpowers/plans/2026-12-23-imagine.md): the pieces go
   into the store's own cart — the one its header shows and its checkout reads — through WooCommerce's public Store API (wc/store/v1, the
   shopper's own cookie: same page, same cart), then the theme's counter and side cart are shown the way its own buttons show them.
   Quick on purpose, because every call costs the store about three seconds: the cart's key and a piece's colours are asked for while the
   shopper looks at the design, not at the tap; and the whole design is one call (/batch) of /cart/items, which answers with the piece alone
   — /cart/add-item hands the whole cart back after every piece (eight pieces: 3 seconds this way, 11 to 36 that way — measured 24 Dec).
   The discount (decision 16) = one coupon of ours on the cart, the highest value it reaches, in the same call; a coupon the shopper put
   there is never touched. Nothing on WordPress is changed. In the generated app/imagine-embed.js only (tools/imagine/embed.mjs), after app.js. */
const shopApi = (() => { const l = document.querySelector('link[rel="https://api.w.org/"]'); return String((l && l.href) || location.origin + '/wp-json/').replace(/\/+$/, '') + '/wc/store/v1'; })();
let shopNonce = '';
async function shopCall(path, body) {
  try {
    const res = await fetch(shopApi + path, { method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json', Nonce: shopNonce } : {}, body: body ? JSON.stringify(body) : undefined });
    const n = res.headers.get('Nonce'); if (n) shopNonce = n;
    let out = null; try { out = await res.json(); } catch (e) { out = null; }
    return { ok: res.ok, status: res.status, body: out };
  } catch (e) { return { ok: false, status: 0, body: null }; }
}
const plain = (html) => { const d = new DOMParser().parseFromString(String(html || ''), 'text/html'); return (d.body.textContent || '').trim(); };
const cash = (v, unit) => Number(v || 0) / 10 ** Number(unit || 0);

// the shopper's cart as the store last told it: what it is worth and the coupons on it (asked again after anyone changes it)
let shopHas = null, shopAsked = null;
const readCart = (c) => { if (c && c.totals) shopHas = { worth: cash(c.totals.total_items, c.totals.currency_minor_unit), codes: (c.coupons || []).map((x) => String(x.code || '').toLowerCase()) }; };
const shopReady = () => shopAsked || (shopAsked = shopCall('/cart').then((r) => { if (r.ok) readCart(r.body); else shopAsked = null; return r; }));

// a piece in colours or sizes: what the store sells of it now ([{ id, name, price, img, on }]), and the one the shopper picks
const optAsked = new Map();
function shopOptions(p) {
  if (!optAsked.has(p.id)) {
    optAsked.set(p.id, shopCall('/products?type=variation&per_page=50&parent=' + (isAr() && p.arId ? p.arId : p.id)).then((r) => {
      if (!Array.isArray(r.body)) { optAsked.delete(p.id); return null; }
      return r.body.map((v) => { const m = v.prices || {}; const img = (v.images || [])[0] || {};
        return { id: Number(v.id), name: plain(v.variation) || pname(p), price: cash(m.price, m.currency_minor_unit), img: String(img.thumbnail || img.src || ''), on: v.is_purchasable !== false && v.is_in_stock !== false }; }).filter((v) => v.id > 0);
    }));
  }
  return optAsked.get(p.id);
}
let picked = null;
async function pickOption(p) {
  let list; const t = L10(), wait = shopOptions(p), head = sheetHead('opt', isAr() ? 'اختار اللون أو المقاس' : 'Pick the colour or size', esc(pname(p)));
  const show = (inner) => { const b = layer.querySelector('[data-opts]'); if (b) b.innerHTML = inner; else openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="opt">${head}<div class="sheet-body"><div class="alts" data-opts>${inner}</div></div></div></div>`); };
  const slow = setTimeout(() => show('<div class="skel" style="height:72px"></div>'.repeat(3)), 250); // the store is still answering
  let gone = false; onLayerClose = () => { gone = true; if (picked) picked(0); };
  list = await wait; clearTimeout(slow); if (gone) return null;
  const had = S.chosen && S.chosen[p.id] && (list || []).find((v) => v.id === S.chosen[p.id] && v.on); if (had) { onLayerClose = null; if (layer.innerHTML) closeLayer(); return had; } // picked already, on the product's own page
  const on = (list || []).filter((v) => v.on);
  if (!on.length || list.length === 1) { onLayerClose = null; if (layer.innerHTML) closeLayer(); return on[0] || { none: true }; }
  show(list.map((v) => `<button data-shop-opt="${v.id}" ${v.on ? '' : 'disabled'}>${/^https:\/\//.test(v.img) ? `<img src="${esc(v.img)}" alt="" loading="lazy">` : '<span></span>'}<span><b>${esc(v.name)}</b><span class="pr">${money(v.price)}</span></span>${v.on ? '' : `<span class="tag b-err">${t.oos}</span>`}</button>`).join(''));
  return new Promise((done) => { picked = (id) => { picked = null; onLayerClose = null; if (layer.innerHTML) closeLayer(); done(list.find((v) => v.id === id) || null); }; });
}
F.on('click', (e) => { const b = e.target.closest && e.target.closest('[data-shop-opt]'); if (b && picked) picked(Number(b.dataset.shopOpt)); });

// something can be bought on the screen (a design's page, the popup's last screens): the cart's key and the colours of its pieces are asked for now
warmUp = (ids) => { shopReady(); for (const id of ids) { const p = P(id); if (p && p.opts && !p.oos) shopOptions(p); } };
const renderShop = render;
render = function () { renderShop(); const r = route(), L = r.startsWith('look-') && lookById(r.slice(5)); if (L) warmUp(lookItems(L).map((x) => x.id)); };

// the theme's own way of showing a changed cart: the header's counter, then its side cart (a page with no «أضف للسلة» of the theme's does not
// carry the script that opens it, so it is opened here by the theme's own event)
// — `quiet`: the counter only (the popup says what was added, and a side cart sliding over it would hide it)
async function shopShow(quiet) {
  const $ = window.jQuery, at = (window.wc_cart_fragments_params && window.wc_cart_fragments_params.wc_ajax_url) || (window.wc_add_to_cart_params && window.wc_add_to_cart_params.wc_ajax_url); if (!$ || !at) return false;
  try {
    const res = await fetch(String(at).replace('%%endpoint%%', 'get_refreshed_fragments'), { method: 'POST', credentials: 'same-origin', cache: 'no-store' }); const f = await res.json(); if (!f || !f.fragments) return false;
    if (quiet) { for (const [sel, html] of Object.entries(f.fragments)) $(sel.replace('_wd', '')).replaceWith(html); return true; } // as the theme's own script does: its counter's key carries «_wd» (updateCartFragmentsFix.js)
    $(document.body).trigger('added_to_cart', [f.fragments, f.cart_hash, $('<a></a>')]);
    await new Promise((ok) => setTimeout(ok, 60));
    const side = $('.cart-widget-side'); if (side.length && !side.hasClass('wd-opened')) { $('.cart-widget-opener').first().trigger('wdOpenWidgetCart'); await new Promise((ok) => setTimeout(ok, 60)); }
    if (!side.length || !side.hasClass('wd-opened')) return false;
    // and it closes by itself after the seconds the team gave the theme, unless the shopper is in it
    const m = window.woodmart_settings || {}, secs = m.add_to_cart_action_timeout === 'yes' ? Number(m.add_to_cart_action_timeout_number) : 0;
    if (secs > 0) { // it closes by itself unless the shopper is in it — a hand that moves there; the panel sliding in under a mouse at rest is not one
      let used = false; const el = side[0]; const on = (e) => { if (e.type !== 'pointermove' || e.movementX || e.movementY) used = true; }; const kinds = ['pointermove', 'pointerdown', 'wheel'];
      kinds.forEach((k) => el.addEventListener(k, on, { passive: true }));
      setTimeout(() => { kinds.forEach((k) => el.removeEventListener(k, on)); if (!used && side.hasClass('wd-opened')) $('.wd-close-side').trigger('click'); }, secs * 1000);
    }
    return true;
  } catch (e) { return false; }
}
const cartHref = () => (window.wc_add_to_cart_params && window.wc_add_to_cart_params.cart_url) || (window.woodmart_settings && window.woodmart_settings.cart_url) || STORE + (isAr() ? '/ar' : '') + '/cart/';
// the theme's scripts come after the page (and only once the visitor touches it): jQuery is waited for, five seconds at most
const shopFirst = (async () => { for (let i = 0; i < 300 && !window.jQuery; i++) await new Promise((ok) => setTimeout(ok, 200)); const $ = window.jQuery; if ($) $(document.body).on('removed_from_cart updated_cart_totals', () => { shopAsked = null; }); })();

// what goes with the pieces: ours (<prefix>-<value>) for the value the cart reaches with them, and a lower one of ours comes off
function shopCoupons(more) {
  const pre = String((S.settings && S.settings.coupon) || ''); if (!/^[a-z0-9_]{3,20}$/.test(pre) || !shopHas) return [];
  const ours = new RegExp('^' + pre + '-\\d+$'); if (shopHas.codes.some((c) => !ours.test(c))) return []; // the shopper's own coupon stays alone
  const i = cartTierAt(shopHas.worth + more), want = i < 0 ? '' : pre + '-' + Math.round(tiersNow()[i].min); if (!want || shopHas.codes.includes(want)) return [];
  return [...shopHas.codes.map((code) => ['remove-coupon', { code }]), ['apply-coupon', { code: want }]];
}
const callOf = ([path, body]) => ({ path: '/wc/store/v1/cart/' + path, method: 'POST', headers: { Nonce: shopNonce }, body });

openCart = () => { location.href = cartHref(); };
let buying = false, buyNo = 0;
buy = async (all, lookId, btn, quiet) => { // the answer: { n, ids, sum, failed } — what went in (our ids), and the names that did not
  if (buying || !all.length) return; buying = true; const no = ++buyNo;
  const t = L10(), was = btn && btn.innerHTML; const busy = (on) => { if (btn && btn.isConnected) { btn.disabled = on; btn.innerHTML = on ? `<span class="spin"></span>${isAr() ? 'بنضيف للعربة…' : 'Adding…'}` : was; } };
  let open = true; const end = () => { if (open) { open = false; buying = false; busy(false); } }; // the button is the shopper's again as soon as the store has answered — not after the side cart has opened
  busy(true);
  try {
    const want = [], failed = [];
    for (const it of all) {
      const p = P(it.id); if (!p.opts) { want.push({ id: it.id, own: it.id, qty: it.qty, name: pname(p), price: p.price }); continue; }
      const v = await pickOption(p); if (!v) { toast(isAr() ? 'ماضفناش حاجة للعربة' : 'Nothing was added'); return; } // the sheet was closed
      if (v.none) failed.push(pname(p)); else want.push({ id: v.id, own: it.id, qty: it.qty, name: pname(p), price: v.price });
    }
    let got = []; const into = [];
    if (want.length) {
      const send = async () => { const first = await shopReady(); if (!first.ok) return first; const more = want.reduce((s, w) => s + w.price * w.qty, 0);
        return shopCall('/batch', { requests: [...want.map((w) => ['items', { id: w.id, quantity: w.qty }]), ...shopCoupons(more)].map(callOf) }); };
      const read = (r) => (r.body && Array.isArray(r.body.responses) ? r.body.responses : []);
      let r = await send(); got = read(r);
      if (got.length && got.every((x) => x.status === 401 || x.status === 403)) { shopAsked = null; r = await send(); got = read(r); } // the page was open longer than the key lives
      want.forEach((w, i) => { const x = got[i]; if (x && x.status >= 200 && x.status < 300) into.push(w); else failed.push(w.name + (x && x.body && x.body.message ? ' — ' + plain(x.body.message).replace(/[.\s]+$/, '') : '')); });
      const last = got[got.length - 1]; if (last && last.headers && last.headers.Nonce) shopNonce = last.headers.Nonce;
      if (last && last.body && last.body.totals && last.status < 300) readCart(last.body); else shopAsked = null; // the next one asks the store again
    }
    const n = into.reduce((s, x) => s + x.qty, 0), out = { n, ids: into.map((x) => x.own), sum: into.reduce((s, x) => s + x.price * x.qty, 0), failed };
    if (!into.length) { toast((isAr() ? 'المتجر ماضفش: ' : 'The store did not add: ') + failed.join('، '), 7000); return out; }
    if (quiet) { shopFirst.then(() => shopShow(true)); return out; }
    toast(failed.length ? (isAr() ? 'الباقي اتضاف، ودي لأ: ' : 'The rest was added, except: ') + failed.join('، ') : n === 1 ? t.addedOne : t.added(nf(n)), failed.length ? 7000 : 6000); end();
    await Promise.race([shopFirst, new Promise((ok) => setTimeout(ok, 5000))]);
    const shown = await shopShow(); if (no !== buyNo) return out; // pressed again meanwhile: the line on the screen is that one's
    if (shown) { if (!failed.length) F.id('toast').hidden = true; } // the side cart says it now
    else { const a = document.createElement('a'); a.href = cartHref(); a.textContent = isAr() ? 'افتح العربة' : 'Open the cart'; F.id('toast').append(' · ', a); }
    return out;
  } finally { end(); }
};
