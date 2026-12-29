// A page of the store for «تخيّل»'s embed (not a test file itself — tests/e2e/imagine-embed.spec.mjs; decisions 25 / 26 in
// docs/superpowers/plans/2026-12-23-imagine.md): what ibtekr.club really sends around a page's content — WoodMart's header, boxes with their
// paddings, footer, phone toolbar and side cart, jQuery with the theme's own handlers — and its cart: WooCommerce's Store API and the
// fragments call, answering the way the store did on 24 Dec. openStore(page, { lang, path }) → the store's state (cart, calls).
// openProduct(page, { id, … }) = a product's page as the store builds it (Elementor + WoodMart: gallery, price, form.cart, the bar that
// stays at the bottom, the products under it) with the one line it carries on every page — decision 34.
const PORT = 'http://localhost:4173';
// the few words of jQuery the page's code and the theme's handlers use
const JQ = `(() => { const hs = new WeakMap(); const reg = (el) => { if (!hs.has(el)) hs.set(el, []); return hs.get(el); };
  class Q { constructor(l) { this.l = l; this.length = l.length; l.forEach((e, i) => { this[i] = e; }); }
    on(types, sel, fn) { if (!fn) { fn = sel; sel = null; } for (const t of types.split(' ')) this.l.forEach((el) => { reg(el).push({ t, sel, fn }); if (t === 'click' || t.startsWith('pointer') || t.startsWith('touch')) el.addEventListener(t, (e) => { const at = sel ? e.target.closest && e.target.closest(sel) : el; if (at) fn.call(at, e); }); }); return this; }
    one(types, fn) { let done = false; return this.on(types, (e) => { if (!done) { done = true; fn(e); } }); }
    trigger(t, args) { this.l.forEach((el) => { for (let x = el; x; x = x.parentElement) for (const h of hs.get(x) || []) if (h.t === t && (!h.sel ? true : el.closest(h.sel))) h.fn.call(h.sel ? el.closest(h.sel) : x, { type: t, preventDefault() {} }, ...(args || [])); if (t === 'click') el.click(); }); return this; }
    first() { return new Q(this.l.slice(0, 1)); } replaceWith(h) { this.l.forEach((e) => { e.outerHTML = String(h).trim(); }); return this; } hasClass(c) { return this.l.some((e) => e.classList.contains(c)); } addClass(c) { this.l.forEach((e) => e.classList.add(c)); return this; } removeClass(c) { this.l.forEach((e) => e.classList.remove(c)); return this; } }
  window.jQuery = window.$ = (x) => (typeof x === 'string' ? new Q(x[0] === '<' ? [document.createElement('a')] : [...document.querySelectorAll(x)]) : new Q([x])); })();`;
const THEME = `(() => { const $ = window.jQuery, side = $('.cart-widget-side'), close = $('.wd-close-side');
  $(document.body).on('added_to_cart', (e, f) => { for (const [key, value] of Object.entries(f || {})) $(key.replace('_wd', '')).replaceWith(value); }); // woodmart 8.6.1 js/scripts/wc/updateCartFragmentsFix.js: the counter's key carries «_wd», so nothing but the theme writes it
  $(document.body).on('click wdOpenWidgetCart', '.cart-widget-opener', (e) => { e.preventDefault(); if (side.hasClass('wd-opened')) { side.removeClass('wd-opened'); close.removeClass('wd-close-side-opened'); } else setTimeout(() => { side.addClass('wd-opened'); close.addClass('wd-close-side-opened'); }, 10); });
  $(document.body).on('click', '.wd-close-side', () => { side.removeClass('wd-opened'); close.removeClass('wd-close-side-opened'); }); })();`;
const html = ({ lang, inner, head = '', mobileBar, cls = '', end = '' }) => `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>صفحة من المتجر</title>
<link rel="https://api.w.org/" href="${PORT}/${lang === 'ar' ? 'ar/' : ''}wp-json/">
<style>*{box-sizing:border-box}body{margin:0;font-family:Tahoma,sans-serif;font-size:14px;line-height:1.6;color:#333;background:#FFF3E6}h1,h2,h3{font-size:44px;color:red;margin:0 0 30px;text-transform:uppercase}button,.btn{background:#C00;color:#fff;border-radius:0;padding:20px;border:3px solid #000}img{border:5px solid red}a{color:blue}
header{height:120px;background:#F1E9D5;position:relative;z-index:390}.main-page-wrapper{min-height:450px}.container{max-width:900px;margin:0 auto;padding:40px 15px}footer{height:260px;background:#EFE5CF}
.wd-toolbar{position:fixed;inset:auto 0 0 0;height:55px;background:#fff;z-index:350;display:${mobileBar ? 'block' : 'none'}}.cart-widget-side{position:fixed;inset:0 auto 0 0;width:320px;background:#fff;z-index:500;transform:translateX(-110%)}.cart-widget-side.wd-opened{transform:none}.wd-close-side{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:400;display:none}.wd-close-side-opened{display:block}
.chat-bubble{position:fixed;inset:auto 20px 70px auto;width:54px;height:54px;border-radius:50%;background:#25D366;z-index:99999999}</style>${head}</head>
<body class="${lang === 'ar' ? 'rtl ' : ''}${cls}"><div class="website-wrapper"><header class="whb-header"><div class="wd-header-cart cart-widget-opener"><a href="#">العربة <span class="wd-cart-number">0</span></a></div></header>
<div class="wd-page-content main-page-wrapper"><main id="main-content" class="wd-content-layout container" role="main"><div class="wd-content-area"><article class="entry-content">${inner}</article></div></main></div><footer>فوتر المتجر</footer></div>
<div class="wd-toolbar">شريط الموبايل</div><div class="cart-widget-side"><div class="widget_shopping_cart_content"></div></div><div class="wd-close-side"></div><div class="chat-bubble"></div>
<script>window.wc_cart_fragments_params = { wc_ajax_url: '/?wc-ajax=%%endpoint%%' }; window.wc_add_to_cart_params = { cart_url: '${PORT}/cart/' }; window.woodmart_settings = { add_to_cart_action: 'widget', add_to_cart_action_timeout: 'yes', add_to_cart_action_timeout_number: '5' };</script>
<script>${JQ}</script><script>${THEME}</script>${end}</body></html>`;
export const TWO_LINES = '<div id="ibtekr-imagine"></div>\n<script src="/imagine-embed.js" data-cfasync="false" data-no-minify="1" nowprocket defer></script>';

export const ONE_LINE = '<script src="/imagine-buttons.js" data-cfasync="false" data-no-minify="1" nowprocket defer></script>';

// the product's page: what stands around the place of the buttons, and what the script must not take for the page's own (the next product's
// price in the arrows over the name, the bar at the bottom with a form of its own, the cards under it)
const SHOT = (n) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 800"><rect width="700" height="800" fill="hsl(${30 + n * 40},35%,82%)"/><rect x="150" y="330" width="400" height="220" rx="16" fill="hsl(${30 + n * 40},30%,62%)"/></svg>`);
const PRODUCT = ({ id, name, price, form, options }) => `<style>.single-product-page .cols{display:flex;gap:30px;flex-wrap:wrap}.single-product-page .cols>div{flex:1 1 320px;min-width:0}.single-product-page h1{font-size:28px;color:#333;text-transform:none;margin:0 0 12px}.single-product-page .price{color:#C39E57;font-weight:700;font-size:20px;margin:0 0 16px}
.woocommerce-product-gallery img{width:100%;display:block;border:0}form.cart{display:flex;gap:10px;align-items:center}form.cart button{flex:1;min-height:42px;padding:5px 20px;border:0;border-radius:6px;background:#C39E57;font-weight:700}.wd-sticky-btn{position:fixed;inset:auto 0 0 0;height:60px;background:#fff;z-index:340;transform:translateY(100%)}.wd-products-nav .price{display:none}</style>
<div id="product-${id}" class="single-product-page product type-product post-${id}"><div class="cols"><div><div class="elementor-widget-wd_single_product_gallery"><div class="woocommerce-product-gallery images"><div class="wd-gallery-images"><img src="${SHOT(0)}" alt=""></div></div></div></div>
<div><div class="wd-products-nav"><a href="#next"><span class="price">1 ج.م</span></a></div><h1 class="product_title">${name}</h1><div class="elementor-widget elementor-widget-wd_single_product_price"><p class="price">${price} ج.م</p></div>
${form ? `<div class="elementor-widget elementor-widget-wd_single_product_add_to_cart"><div class="elementor-widget-container"><form class="cart${options ? ' variations_form' : ''}" method="post">${options ? `<select id="colour"><option value="">اختار اللون</option>${options.map((o) => `<option value="${o.id}">${o.variation}</option>`).join('')}</select><input type="hidden" name="variation_id" value="0">` : ''}<button type="button" class="single_add_to_cart_button">إضافة إلى السلة</button></form></div></div>` : ''}<p id="after">تقسيط من غير فوايد</p></div></div>
<div class="wd-sticky-btn"><form class="cart"><button type="button">إضافة إلى السلة</button></form></div><div class="related"><div class="product-grid-item"><p class="price">900 ج.م</p><form class="cart"></form></div></div></div>
<script>(() => { const s = document.getElementById('colour'); if (s) s.addEventListener('change', () => { document.querySelector('[name=variation_id]').value = s.value || 0; document.querySelector('.wd-gallery-images').innerHTML = '<img src="${SHOT(2)}" alt="">'; }); })();</script>`; // a colour picked: the theme writes its number and draws the gallery again
export const openProduct = (page, { id, lang = 'ar', name = 'منتج من المتجر', price = 18500, form = true, options = null, slug = 'p', ...more } = {}) => openStore(page, { lang, path: `/${lang === 'ar' ? 'ar/' : ''}product/${slug}/`,
  inner: PRODUCT({ id, name, price, form, options }), cls: `single single-product postid-${id}`, end: ONE_LINE, ...more, ...(options ? { options: { [more.parent || id]: options } } : {}) });

export async function openStore(page, { lang = 'ar', path = '/ar/imagine/', hash = '', inner = TWO_LINES, head = '', cls = '', end = '', mobileBar = false, refuse = {}, options = {}, coupons = [], cart = [], codes = [], nonce = 'n1', slowShow = 0 } = {}) { // slowShow: how long the theme takes to answer what its side cart shows
  const st = { cart: cart.map((x) => ({ ...x })), codes: [...codes], calls: [], batches: [], nonce, refuse, options, coupons, price: (id) => (st.prices || {})[id] || 1000 };
  const totals = () => ({ total_items: String(st.cart.reduce((s, x) => s + x.price * x.qty, 0)), currency_minor_unit: 0 });
  const whole = () => ({ items: st.cart.map((x) => ({ id: x.id, quantity: x.qty })), items_count: st.cart.reduce((s, x) => s + x.qty, 0), coupons: st.codes.map((code) => ({ code })), totals: totals() });
  const one = (q) => { // one call inside the batch
    if (q.headers.Nonce !== st.nonce) return { status: 401, headers: {}, body: { code: 'woocommerce_rest_invalid_nonce', message: 'Nonce is invalid.' } };
    const p = q.path.replace('/wc/store/v1/cart/', ''), b = q.body || {}, bad = (code, message) => ({ status: 400, headers: {}, body: { code, message } });
    if (p === 'items') { if (st.refuse[b.id]) return bad('woocommerce_rest_product_out_of_stock', st.refuse[b.id]); st.cart.push({ id: b.id, qty: b.quantity, price: st.price(b.id) }); return { status: 201, headers: {}, body: { id: b.id, quantity: b.quantity } }; }
    if (p === 'remove-coupon') { st.codes = st.codes.filter((c) => c !== b.code); return { status: 200, headers: { Nonce: st.nonce }, body: whole() }; }
    if (p === 'apply-coupon') { if (!st.coupons.includes(b.code)) return bad('woocommerce_rest_cart_coupon_error', 'القسيمة غير موجودة.'); st.codes.push(b.code); return { status: 200, headers: { Nonce: st.nonce }, body: whole() }; }
    return bad('rest_no_route', p);
  };
  const json = (r, body, headers = {}, status = 200) => r.fulfill({ status, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  await page.route(/\/(ar\/)?wp-json\/wc\/store\/v1\//, async (r) => {
    const q = r.request(), u = new URL(q.url()), p = u.pathname.replace(/^.*\/wc\/store\/v1/, ''); st.calls.push(q.method() + ' ' + (u.pathname.startsWith('/ar/') ? 'ar ' : 'en ') + p + u.search);
    if (st.down) return json(r, { code: 'down' }, {}, 500);
    if (p === '/cart') return json(r, whole(), { Nonce: st.nonce });
    if (p === '/products') return json(r, st.options[u.searchParams.get('parent')] || []);
    if (p === '/batch') { const b = q.postDataJSON(); st.batches.push(b.requests.map((x) => [x.path.replace('/wc/store/v1/cart/', ''), x.body])); return json(r, { responses: b.requests.map(one) }, {}, 207); }
    return json(r, { code: 'rest_no_route' }, {}, 404);
  });
  await page.route(/wc-ajax=get_refreshed_fragments/, async (r) => { st.calls.push('fragments'); if (slowShow) await new Promise((ok) => setTimeout(ok, slowShow)); const c = whole(); return json(r, { fragments: { 'span.wd-cart-number_wd': `\t\t<span class="wd-cart-number wd-tools-count">${c.items_count}</span>\n`, 'div.widget_shopping_cart_content': `<div class="widget_shopping_cart_content">${c.items.map((x) => `<p data-side="${x.id}">${x.id} × ${x.quantity}</p>`).join('')}</div>` }, cart_hash: 'h' }); });
  await page.route((u) => u.origin === PORT && u.pathname === path, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html({ lang, inner, head, mobileBar, cls, end }) }));
  await page.goto(path + hash); return st;
}
export const variation = (id, name, price, on = true) => ({ id, name: 'x', variation: name, prices: { price: String(price), currency_minor_unit: 0 }, images: [], is_purchasable: on, is_in_stock: on });
