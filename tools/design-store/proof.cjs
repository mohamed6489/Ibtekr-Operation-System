// «اعمل تصميمك» from the product page to the system, with a real browser on the local store: store.sh proof [scenario ...]
const { chromium } = require('playwright'); const { execFileSync, execSync } = require('child_process'), crypto = require('crypto'), fs = require('fs'), DIR = process.env.STORE_DIR, ID = JSON.parse(fs.readFileSync(DIR + '/ids.json', 'utf8')), STORE = __dirname + '/store.sh', PG = `${process.env.STORE_PG}/${process.env.STORE_DB}`;
const S = 'https://ibtekr.test', D = 'https://design.ibtekr.test', G = 'https://localtest.supabase.co', HOST = 'ibtekr.test'; // HOST: the linked store's own host, no scheme
const MUG = '/product/magic-mug/', BOARD = '/product/engraved-board/', TEE = '/product/t-shirt/', CANDLE = '/product/plain-candle/', MUG_AR = '/product/' + encodeURIComponent('المج-السحري').toLowerCase() + '/';
let bad = 0; const ok = (c, what, more = '') => { console.log((c ? '  ok   ' : '  FAIL ') + what + (c || !more ? '' : ' — ' + (typeof more === 'string' ? more : JSON.stringify(more)))); if (!c) bad++; return c; };
const sql = (q) => { const o = execFileSync('psql', [PG, '-At', '-c', `select coalesce(json_agg(t), '[]') from (${q}) t`]).toString().trim(); return JSON.parse(o); };
const wp = (...a) => execFileSync(STORE, ['wp', ...a], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
// WP_HOME is fixed in the local wp-config.php, so `wp option update home` changes nothing: another address is defined before the config loads
const wpAt = (home, code) => wp('eval', code, `--exec=define( 'WP_HOME', '${home}' );`).split('\n').pop().trim();
const deliver = () => wp('action-scheduler', 'run', '--force');                                       // the site's queue: this is when the webhooks leave
const wait = (n) => new Promise((r) => setTimeout(r, n));
const down = async (fn) => execSync(`curl -sk --noproxy '*' ${G}/_down/${fn}`).toString();
const meta = (order) => JSON.parse(wp('eval', `$out = array(); foreach ( array_merge( array( wc_get_order( ${order} ) ), wc_get_orders( array( 'parent' => ${order}, 'limit' => -1 ) ) ) as $o ) { $l = array(); foreach ( $o->get_items() as $i ) { $l[] = array( 'item' => $i->get_id(), 'product' => $i->get_product_id(), 'variation' => $i->get_variation_id(), 'total' => $i->get_total(), 'design' => $i->get_meta( '_ibtekr_design_id' ), 'no' => $i->get_meta( '_ibtekr_design_no' ) ); } $out[] = array( 'id' => $o->get_id(), 'parent' => $o->get_parent_id(), 'seller' => (int) $o->get_meta( '_dokan_vendor_id' ), 'lines' => $l, 'utm' => array( $o->get_meta( '_wc_order_attribution_source_type' ), $o->get_meta( '_wc_order_attribution_utm_source' ), $o->get_meta( '_wc_order_attribution_utm_campaign' ) ) ); } echo wp_json_encode( $out );`));
let browser;
// the store's own markup: a simple product draws «ابدأ التصميم» inside <div class="cart ibtekr-design-cart">, a product with options inside
// the variation form. Neither is a form.cart: a simple product has no form there, and the button was never inside one.
const BTN = '.ibtekr-design-cart [data-ibtekr-design], .variations_button [data-ibtekr-design]';
const btn = (p) => p.locator(BTN).first();
const popupOf = (p) => p.locator('[data-ibtekr-design-popup]');
const frameOf = (p) => p.frameLocator('[data-ibtekr-design-popup] iframe');
const designFrame = (p) => p.frames().find((f) => f.url().startsWith(D));
// the page confirms the saved copy before it asks for the cart: the raw calls here do the same (an unconfirmed copy never reaches a cart)
const confirmed = async (p, mine) => { const at = async (data) => (await p.request.post(G + '/functions/v1/design', { data, headers: { Origin: D } })).json(); const now = await at({ action: 'load', ...mine }); await at({ action: 'confirm', ...mine, version: now.version ?? now.doc_version ?? 0, notes: [] }); };
const pair = async (p) => [await popupOf(p).locator('.x').boundingBox(), await p.locator('#ibtekr-quiet').boundingBox()];
const clear = (a, b) => !a || !b || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5 || a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5;
const behind = (p) => p.evaluate(() => [...document.body.children].filter((el) => !el.hasAttribute('data-ibtekr-design-popup') && !/^(SCRIPT|STYLE)$/.test(el.tagName)).map((el) => el.inert));
const fresh = async () => { const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ar-EG' }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e))); return p; };
const numberOf = async (p) => { const ids = await designFrame(p).evaluate(() => Object.values(JSON.parse(localStorage['ibtekr-design'] || '{}')).map((x) => x.id)); return 'D-' + sql(`select no from designs where id in (${ids.map((x) => `'${String(x).replace(/[^0-9a-f-]/g, '')}'`)}) order by created_at desc limit 1`)[0].no; };
const design = async (p, path, { again = false } = {}) => { // product page → «ابدأ التصميم» → the popup → a design → the cart
  await p.goto(S + path, { waitUntil: 'load' }); await btn(p).click();
  const f = frameOf(p);
  // the design opens on its own, on the first template; the way out is «عاين المج», the sentence, then «أضف للسلة»
  if (again) await f.getByRole('button', { name: /Start a new design|ابدأ تصميم جديد/ }).click();
  await f.locator('.tabs [role=tab]').first().waitFor();
  await f.getByRole('button', { name: /Preview|عاين/ }).click();
  await f.locator('.pv input[type=checkbox]').check();
  // the price is on the cart button itself (REVIEW item 17); the design's number is the order's to say, so it is read from the system
  const no = await numberOf(p);
  const price = (await f.locator('.pv .btn.gold').innerText()).trim();
  const add = f.getByRole('button', { name: /Add to cart|أضف للسلة/ }); await add.waitFor(); await p.waitForTimeout(150);
  await add.click(); await p.waitForURL(S + '/cart/**'); return { no, price };
};
const cart = async (p) => p.locator('tr.cart_item, .cart_item').evaluateAll((r) => r.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
const checkout = async (p, name = 'Test') => {
  await p.goto(S + '/checkout/', { waitUntil: 'load' });
  for (const [k, v] of Object.entries({ billing_first_name: name, billing_last_name: 'Customer', billing_address_1: 'Street 1', billing_city: 'Cairo', billing_postcode: '11511', billing_phone: '01000000000', billing_email: 'buyer@example.test' })) { const f = p.locator('#' + k); if (await f.count()) await f.fill(v); }
  await p.waitForTimeout(1200); await p.locator('.blockUI').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await p.click('#place_order'); await p.waitForURL(/order-received\/(\d+)/, { timeout: 40000 });
  return Number(/order-received\/(\d+)/.exec(p.url())[1]);
};
const inSystem = (order) => ({ order: sql(`select id, status, customer_name, total::float, utm_source, utm_campaign, attr_type from orders where id = ${order}`)[0],
  lines: sql(`select i.id, i.product_id, i.design_id, i.total::float, v.name maker, s.woo_order_id sub, d.no, d.status, d.locked_at is not null locked, d.order_id, d.copied_from, d.lang, d.design_product_id from order_items i left join vendors v on v.id = i.vendor_id left join sub_orders s on s.id = i.sub_order_id left join designs d on d.order_item_id = i.id where i.order_id = ${order} order by i.id`) });

const T = {
  async one() { // one maker, two designs of one product, the ad it came from
    const p = await fresh(); await p.goto(S + MUG + '?utm_source=ig&utm_medium=paid&utm_campaign=120211111&utm_content=77', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const a = await design(p, MUG); ok(/^D-\d{4,}$/.test(a.no), 'a design is made: ' + a.no); ok(/250/.test(a.price), 'its price is shown from the store: ' + a.price);
    const b = await design(p, MUG, { again: true }); ok(b.no !== a.no, 'a second design of the same product: ' + b.no);
    const rows = await cart(p); ok(rows.length === 2 && rows.some((r) => r.includes(a.no)) && rows.some((r) => r.includes(b.no)), 'two lines in the cart, each with its number', rows);
    const id = await checkout(p); const page = await p.locator('body').innerText(); ok(page.includes(a.no) && page.includes(b.no), 'the order page names both designs');
    const m = meta(id); ok(m[0].lines.length === 2 && m[0].lines.every((l) => /^[0-9a-f-]{36}$/.test(l.design)), 'the order has the designs on its lines', m[0].lines); ok(m[0].utm.join() === 'utm,ig,120211111', 'the ad is still on the order', m[0].utm);
    const early = sql(`select no, locked_at is not null locked, order_id from designs where no in (${a.no.slice(2)}, ${b.no.slice(2)})`); ok(early.every((d) => d.locked && !d.order_id), 'both designs locked the moment the order was placed', early);
    ok(!inSystem(id).order, 'the system has not heard of the order yet'); deliver();
    const s = inSystem(id); ok(s.order && s.order.total === 500, 'the webhook brought the order: 500', s.order); ok(s.order?.utm_source === 'ig' && s.order?.utm_campaign === '120211111', 'its ad is in the system', s.order);
    ok(s.lines.length === 2 && s.lines.every((l) => l.design_id && l.no && l.status === 'pending_review' && l.locked && l.order_id === id), 'each line holds its design, waiting for review', s.lines); ok(s.lines.map((l) => 'D-' + l.no).sort().join() === [a.no, b.no].sort().join(), 'the right numbers');
    await p.goto(`${D}/?product=${ID.mug_en}&lang=en`); await p.getByRole('heading', { name: 'This design is ordered' }).waitFor(); ok(await p.locator('.tabs [role=tab]').count() === 0, 'the ordered design cannot go to the cart again'); ok(!p.errs.length, 'no script errors', p.errs); return id;
  },
  async two(sync = false) { // two makers + a plain product; Dokan's sub-orders
    if (sync) await down('woo-webhook'); const p = await fresh();
    const a = await design(p, MUG), b = await design(p, BOARD); await p.goto(S + CANDLE); await p.click('.single_add_to_cart_button'); await p.waitForLoadState();
    const id = await checkout(p); const m = meta(id); ok(m[0].lines.length === 3 && m.length === 3, `order ${id}: three lines, two sub-orders by Dokan`, m);
    const subs = m.slice(1); for (const s of subs) for (const l of s.lines) { const top = m[0].lines.find((x) => x.product === l.product); ok(l.design === top.design && String(l.no) === String(top.no), `Dokan's sub-order ${s.id} carries ${l.no ? 'D-' + l.no : 'no design'} on product ${l.product}`, l); }
    try { deliver(); } catch { /* the deliveries fail when the webhook is down */ }
    if (sync) { ok(!inSystem(id).order, 'the webhook is down: the order is not in the system'); await down('woo-webhook'); console.log('  sync', execFileSync(STORE, ['sync', '{"action":"orders"}']).toString().split('\n')[0].slice(0, 200)); }
    const s = inSystem(id); ok(!!s.order, `the ${sync ? 'backup sync' : 'webhook'} brought the order`, s); const by = Object.fromEntries(s.lines.map((l) => [l.product_id, l]));
    ok('D-' + by[ID.mug_en]?.no === a.no && by[ID.mug_en]?.status === 'pending_review' && by[ID.mug_en]?.maker === 'ورشة نور' && by[ID.mug_en]?.sub, 'the mug: its design, its maker, its sub-order', by[ID.mug_en]); ok('D-' + by[ID.board]?.no === b.no && by[ID.board]?.maker === 'بيت الخشب' && by[ID.board]?.sub, 'the board: its design, its maker, its sub-order', by[ID.board]);
    ok(by[ID.plain] && !by[ID.plain].design_id && !by[ID.plain].no, 'the plain candle has no design', by[ID.plain]); ok(sql(`select 1 from woo_sync_log where entity = 'design' and result = 'error'`).length === 0, 'nothing wrong in the sync log'); return id;
  },
  async sync() { return T.two(true); },
  async langs() { // Arabic and English reach the same design product
    const p = await fresh(); const a = await design(p, MUG_AR); ok(true, 'the Arabic product: ' + a.no + ' ' + a.price); const id = await checkout(p); deliver(); const s = inSystem(id).lines[0];
    const en = sql(`select design_product_id from designs where lang = 'en' and design_product_id = (select id from design_products where product_id = ${ID.mug_en}) limit 1`)[0];
    ok(s.product_id === ID.mug_ar && s.lang === 'ar' && s.design_product_id === en?.design_product_id, 'the Arabic line and the English line: one design product', s);
  },
  async forged() {
    const p = await fresh(); const notice = async () => (await p.locator('.woocommerce-error, .woocommerce-message, .wc-block-components-notice-banner').allInnerTexts()).join(' ').replace(/\s+/g, ' '); const n = async () => { await p.goto(S + '/cart/'); return (await cart(p)).length; };
    await p.goto(S + MUG + '?ibtekr-design=' + 'A'.repeat(43)); ok(/works once/.test(await notice()) && !p.url().includes('ibtekr-design='), 'a made-up number is refused', await notice()); ok(await n() === 0, 'the cart is empty');
    await p.goto(S + '/?add-to-cart=' + ID.mug_en); ok(/designed first/.test(await notice()), 'adding straight to the cart is refused', await notice()); ok(await n() === 0, 'the cart is still empty');
    await p.goto(S + MUG); const api = await p.evaluate(async (id) => { const c = await fetch('/wp-json/wc/store/v1/cart', { credentials: 'include' }); const r = await fetch('/wp-json/wc/store/v1/cart/add-item', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Nonce: c.headers.get('nonce') }, body: JSON.stringify({ id, quantity: 1 }) }); return [r.status, (await r.text()).slice(0, 160)]; }, ID.mug_en); ok(api[0] === 400 && await n() === 0, "the store's own cart API refuses it too: " + api[0], api);
    await p.goto(S + MUG); await btn(p).click(); const f = frameOf(p); await f.locator('.tabs [role=tab]').first().waitFor(); await f.getByRole('button', { name: 'Preview' }).click(); await f.locator('.pv input[type=checkbox]').check(); await f.getByRole('button', { name: 'Add to cart' }).waitFor(); const mine = await designFrame(p).evaluate((id) => JSON.parse(localStorage['ibtekr-design'])[id], ID.mug_en); await confirmed(p, mine);
    const call = (body, headers = {}) => p.request.post(G + '/functions/v1/design', { data: body, headers }); const url = (await (await call({ action: 'to_cart', ...mine }, { Origin: D })).json()).url;
    ok((await call({ action: 'load', id: mine.id, token: 'B'.repeat(43) }, { Origin: D })).status() === 404, "somebody else's token does not open the design"); ok((await call({ action: 'load', ...mine }, { Origin: 'https://evil.example' })).status() === 403, 'another site cannot call the function'); ok((await call({ action: 'cart_take', token: 'x' })).status() === 401, 'an unsigned call from «a store» is refused');
    await p.goto(url); ok(p.url().startsWith(S + '/cart') && (await cart(p)).length === 1, 'the real number works'); const q = await fresh(); await q.goto(url); ok(/works once/.test((await q.locator('body').innerText())), 'the same number again, by somebody else: refused'); await q.goto(S + '/cart/'); ok((await cart(q)).length === 0, 'and his cart is empty');
    const rows = sql(`select hash, used_at is not null used from design_links where kind = 'cart' order by created_at desc limit 1`)[0]; ok(rows.used && !url.includes(rows.hash), 'we keep the number as a fingerprint only');
  },
  async options() { // a product with sizes: the size travels with the page, and a product with no print area yet says so
    const p = await fresh(); await p.goto(S + TEE, { waitUntil: 'load' }); await btn(p).click(); await frameOf(p).getByRole('heading', { name: 'Choose the options first' }).waitFor(); ok(true, 'no size chosen: the page asks for it'); await frameOf(p).getByRole('link', { name: 'Back to the product' }).click(); await popupOf(p).waitFor({ state: 'detached' }); ok(p.url().startsWith(S + TEE), 'and the way back closes the popup, not the product page', p.url());
    await p.selectOption('#size', 'L'); await p.waitForTimeout(500); await btn(p).click(); await popupOf(p).locator('iframe').waitFor(); const vsrc = await popupOf(p).locator('iframe').getAttribute('src'); ok(vsrc.includes('variation=' + ID.tee_L), 'the chosen size travels with the page in the popup', vsrc);
    // the t-shirt has no print area until P3: the page says so instead of opening an editor with nothing to design on (REVIEW items
    // 15 and 17). Its cart line at the size's price is P3's to prove, when the product has somewhere to print.
    await frameOf(p).getByRole('heading', { name: /no print area|مكان طباعة/ }).waitFor();
    ok(await frameOf(p).locator('.tabs [role=tab]').count() === 0, 'no editor for a product with nothing to design on');
    ok(!p.errs.length, 'no script errors', p.errs);
  },
  async places() { // every place a theme draws the button; the cached page is thrown away when a product opens or closes
    const p = await fresh(); for (const [path, n] of [[MUG, 2], [TEE, 2], [CANDLE, 0]]) { await p.goto(S + path + '?sticky=1'); const c = [await p.locator('[data-ibtekr-design]').count(), await p.locator('.single_add_to_cart_button').count(), await p.locator('#sticky [data-ibtekr-design]').count()]; ok(c[0] === n && c[1] === (n ? 0 : 2) && c[2] === (n ? 1 : 0), `${path} the page and the theme's own bar: ${n ? '«Start designing» twice, no «Add to cart»' : 'as they were'}`, c); }
    const log = DIR + '/www/wp-content/purged.log', open = (on) => execFileSync('psql', [PG, '-qc', `update design_products set active = ${on} where product_id = ${ID.mug_en}`]); const refresh = () => { fs.writeFileSync(log, ''); wp('eval', 'ibtekr_design_refresh();'); return [...new Set(fs.readFileSync(log, 'utf8').trim().split('\n').filter(Boolean))].sort().join(); };
    refresh(); ok(refresh() === '', 'nothing changed: no page is rebuilt'); open(false); const off = refresh(); await p.goto(S + MUG); const back = await p.locator('.single_add_to_cart_button').count(); open(true); const on = refresh();
    const two = [ID.mug_en, ID.mug_ar].map(String).sort().join(); ok(off === two && on === two, 'the mug closed then opened: only its two pages are rebuilt', [off, on]); ok(back === 1, 'closed: the usual «Add to cart» is back'); await p.goto(S + MUG); ok(await p.locator('[data-ibtekr-design]').count() === 1, 'opened again: «Start designing»');
  },
  async blocks() { // the other checkout of WooCommerce (the Store API)
    const p = await fresh(); const a = await design(p, MUG); const r = await p.evaluate(async () => { const c = await fetch('/wp-json/wc/store/v1/cart', { credentials: 'include' }); const at = { first_name: 'Test', last_name: 'Customer', address_1: 'Street 1', city: 'Cairo', state: 'EGC', postcode: '11511', country: 'EG', phone: '01000000000' }; const x = await fetch('/wp-json/wc/store/v1/checkout', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', Nonce: c.headers.get('nonce') }, body: JSON.stringify({ billing_address: { ...at, email: 'buyer@example.test' }, shipping_address: at, payment_method: 'cod' }) }); return [x.status, await x.json()]; });
    const id = r[1].order_id; ok(r[0] === 200 && id > 0, 'an order by the blocks checkout', r); const m = meta(id)[0].lines[0]; ok('D-' + m.no === a.no && !!m.design, 'its line carries the design', m); await wait(300); ok(sql(`select locked_at is not null l from designs where no = ${a.no.slice(2)}`)[0].l, 'the design is locked at once'); deliver(); ok(inSystem(id).lines[0]?.status === 'pending_review', 'and the system has it');
  },
  async outage() { // our server is down: the store stands
    const p = await fresh(); await p.goto(S + MUG); await btn(p).click(); const f = frameOf(p); await f.locator('.tabs [role=tab]').first().waitFor(); await f.getByRole('button', { name: 'Preview' }).click(); await f.locator('.pv input[type=checkbox]').check(); await f.getByRole('button', { name: 'Add to cart' }).waitFor(); const mine = await designFrame(p).evaluate((id) => JSON.parse(localStorage['ibtekr-design'])[id], ID.mug_en); await confirmed(p, mine);
    const url = (await (await p.request.post(G + '/functions/v1/design', { data: { action: 'to_cart', ...mine }, headers: { Origin: D } })).json()).url; await down('design'); wp('eval', '$l = get_option( "ibtekr_design_list" ); $l["at"] = 1; update_option( "ibtekr_design_list", $l );');
    try { const t0 = Date.now(); await p.goto(S + MUG); ok(await p.locator('[data-ibtekr-design]').count() === 1, `the product page still opens with its button (${Date.now() - t0} ms)`); await p.goto(url); ok(/could not add your design/.test(await p.locator('body').innerText()), 'adding to the cart says «try again»'); await p.goto(`${D}/?product=${ID.mug_en}&lang=en`); await p.getByRole('heading', { name: 'We could not open your design' }).waitFor(); ok(true, 'the design page says so too'); } finally { await down('design'); }
    await p.getByRole('button', { name: 'Try again' }).click(); await p.locator('.tabs [role=tab]').first().waitFor(); await p.getByRole('button', { name: 'Preview' }).click(); await p.locator('.pv input[type=checkbox]').check(); await p.getByRole('button', { name: 'Add to cart' }).click(); await p.waitForURL(S + '/cart/**'); ok((await cart(p)).length === 1, 'back up: the same design goes to the cart');
  },
  // ---------------------------------------------------------------- P1: the popup, the site's name, the quiet copy

  async popup() { // a computer: «ابدأ التصميم» opens the page over the product; the close button, Escape and the back button give it back
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, locale: 'ar-EG' }), p = await c.newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
    await p.goto(S + MUG, { waitUntil: 'load' }); await btn(p).click(); await popupOf(p).locator('iframe').waitFor();
    ok(p.url().startsWith(S + MUG), 'the product page is still the page under the popup', p.url());
    const src = await popupOf(p).locator('iframe').getAttribute('src'); ok(src.startsWith(D + '/'), 'the popup holds the design page', src);
    const f = frameOf(p); await f.locator('.tabs [role=tab]').first().waitFor();
    const box = await popupOf(p).locator('.box').boundingBox(); ok(box.width <= 1180 && box.height <= 900, 'a popup on a computer, not the whole screen', box);
    ok(!!(await popupOf(p).locator('.over').getAttribute('aria-label')), 'the dialog has a name', await popupOf(p).locator('.over').getAttribute('aria-label'));
    ok(clear(...await pair(p)), 'the staging banner covers none of the close button', await pair(p));
    await popupOf(p).locator('.x').click(); await popupOf(p).waitFor({ state: 'detached' });
    ok(await p.evaluate(() => document.activeElement === document.querySelector('.ibtekr-design-cart [data-ibtekr-design]')), 'the focus goes back to the button that opened it');
    ok((await behind(p)).every((v) => v === false), 'and the page behind is not inert any more', await behind(p));
    await btn(p).click(); await popupOf(p).locator('iframe').waitFor(); await p.keyboard.press('Escape');
    await popupOf(p).waitFor({ state: 'detached' }); ok(true, 'Escape closes it');
    await btn(p).click(); const g = frameOf(p); await g.locator('.tabs [role=tab]').first().waitFor();
    await g.locator('.tabs [data-tab=photo]').click(); await p.keyboard.press('Escape');
    await popupOf(p).waitFor({ state: 'detached' }); ok(true, 'Escape still closes it after a click inside the design page');
    await btn(p).click(); await popupOf(p).locator('iframe').waitFor(); await p.goBack();
    await popupOf(p).waitFor({ state: 'detached' }); ok(p.url().startsWith(S + MUG), 'the back button closes the popup and the product page stays', p.url());
    ok(!p.errs.length, 'no script errors', p.errs); await c.close();
  },
  async popupTablet() { // a tablet: the whole screen, the banner leaves the close button whole, and Tab stays inside the popup
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 820, height: 1180 }, hasTouch: true, locale: 'ar-EG' }), p = await c.newPage();
    p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e)));
    await p.goto(S + MUG, { waitUntil: 'load' }); await btn(p).tap(); await popupOf(p).locator('iframe').waitFor();
    const box = await popupOf(p).locator('.box').boundingBox(), bar = await p.locator('#ibtekr-quiet').boundingBox();
    ok(box.width === 820, 'the whole width on a tablet', box);
    ok(Math.abs(box.y - (bar ? bar.y + bar.height : 0)) <= 1, 'the popup starts under the staging banner, so the design page keeps its own head', [box.y, bar]);
    ok(clear(...await pair(p)), 'and the close button is whole', await pair(p));
    ok(await popupOf(p).locator('.x').evaluate((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }), 'the close button is a 44px target');
    const inert = await behind(p);
    ok(inert.length > 0 && inert.every((v) => v === true), 'the rest of the page is inert while it is open', inert);
    let out = false;
    for (let i = 0; i < 12 && !out; i++) { await p.keyboard.press('Tab'); out = await p.evaluate(() => { const a = document.activeElement; return !!(a && a.closest && a.closest('a[href]') && !a.closest('[data-ibtekr-design-popup]')); }); }
    ok(!out, 'Tab never leaves the popup for the page behind');
    await p.keyboard.press('Escape'); await popupOf(p).waitFor({ state: 'detached' });
    ok((await behind(p)).every((v) => v === false), 'and the page comes back as it was when the popup closes', await behind(p));
    ok(!p.errs.length, 'no script errors', p.errs); await c.close();
  },
  async popupMobile() { // a phone: the page is the whole screen, and the page inside hands the store the cart
    const p = await fresh(); await p.goto(S + MUG, { waitUntil: 'load' }); await btn(p).tap(); await popupOf(p).locator('iframe').waitFor();
    const box = await popupOf(p).locator('.box').boundingBox(), bar = await p.locator('#ibtekr-quiet').boundingBox();
    ok(box.width === 390 && Math.abs(box.height - (844 - (bar ? bar.height : 0))) <= 1, 'the whole screen on a phone, under the staging banner', [box, bar]);
    ok(clear(...await pair(p)), 'the close button is whole on a phone too', await pair(p));
    await popupOf(p).locator('.x').click(); await popupOf(p).waitFor({ state: 'detached' });
    ok(p.url().startsWith(S + MUG), 'closed: back on the product page', p.url());
    await btn(p).tap(); const f = frameOf(p);
    await f.locator('.tabs [role=tab]').first().waitFor(); await f.getByRole('button', { name: /Preview|عاين/ }).click(); await f.locator('.pv input[type=checkbox]').check(); await f.getByRole('button', { name: /Add to cart|أضف للسلة/ }).click();
    await p.waitForURL(S + '/cart/**'); ok(await popupOf(p).count() === 0, 'the store’s own page went to the cart, not the frame'); ok(!p.errs.length, 'no script errors', p.errs);
  },
  async popupBroken() { // the file did not load: the button is a plain link, and the design still reaches the cart
    const p = await fresh(); await p.route('**/js/popup.js', (r) => r.abort());
    await p.goto(S + MUG, { waitUntil: 'load' }); await btn(p).tap(); await p.waitForURL(D + '/**');
    ok(p.url().startsWith(D + '/'), 'without the file the button opens the page itself', p.url()); ok(await popupOf(p).count() === 0, 'and there is no popup');
    await p.locator('.tabs [role=tab]').first().waitFor(); await p.getByRole('button', { name: /Preview|عاين/ }).click(); await p.locator('.pv input[type=checkbox]').check(); await p.getByRole('button', { name: /Add to cart|أضف للسلة/ }).click(); await p.waitForURL(S + '/cart/**');
    ok((await cart(p)).length === 1, 'and the plain page still carries the design to the cart');
  },
  async wrongSite() { // a copy of the site with the same secret does not speak in its name, and its button goes away
    const keys = Object.fromEntries(fs.readFileSync(DIR + '/keys', 'utf8').split('\n').map((l) => l.trim().replace(/^export /, '')).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
    const call = (body) => { const raw = JSON.stringify(body), t = String(Math.floor(Date.now() / 1000)), sign = crypto.createHmac('sha256', keys.HOOK).update(`ibtekr-design.v1\n${t}\n${raw}`).digest('hex');
      const out = execFileSync('curl', ['-sk', '--noproxy', '*', '-w', '\n%{http_code}', '-X', 'POST', '-H', 'content-type: application/json', '-H', 'x-ibtekr-time: ' + t, '-H', 'x-ibtekr-sign: ' + sign, '--data-binary', '@-', G + '/functions/v1/design'], { input: raw }).toString().trim().split('\n');
      return [Number(out.pop()), JSON.parse(out.join('\n'))]; };
    ok(call({ action: 'products', site: 'https://' + HOST })[0] === 200, 'the linked site’s own call: 200');
    for (const site of [undefined, '', 'https://stage.' + HOST, 'https://www.' + HOST, 'https://' + HOST + '.evil.example']) {
      const r = call({ action: 'products', ...(site === undefined ? {} : { site }) });
      ok(r[0] === 403 && r[1].error === 'site', 'a call naming ' + (site === undefined ? 'no site' : site) + ': 403', r);
    }
    const ids = () => JSON.parse(wp('eval', 'echo wp_json_encode( get_option( "ibtekr_design_list" ) );'));
    ok(ids().ids.length > 0, 'the store has its design products', ids());
    await down('design'); // the server is down: the last list stays, and the button with it
    try { wp('eval', 'ibtekr_design_refresh();'); } finally { await down('design'); }
    ok(ids().ids.length > 0, 'a server that is down changes nothing', ids());
    wpAt('https://' + HOST + '.evil.example', 'ibtekr_design_refresh();'); // the same site's code, another address: the server says 403
    const refused = ids();
    ok(refused.ids.length === 0 && refused.page === '', 'the server refused the copy (403): the list is empty', refused);
    const p = await fresh(); await p.goto(S + MUG, { waitUntil: 'load' });
    ok(await p.locator('[data-ibtekr-design]').count() === 0 && await p.locator('.single_add_to_cart_button').count() >= 1, 'so the product shows the store’s own «Add to cart», not a button to the live page');
    wp('eval', 'ibtekr_design_refresh();'); // back on the linked address: the list comes back
    ok(ids().ids.length > 0, 'and the linked address gets it back', ids());
  },
  async quiet() { // the staging copy says nothing to the outside world
    const say = (code) => wp('eval', code).trim();
    ok(say('echo has_filter( "pre_wp_mail" ) ? "yes" : "no";') === 'yes', 'every email is answered «sent» and stops there');
    ok(say('$r = wp_remote_get( "https://example.com/" ); echo is_wp_error( $r ) ? "blocked" : "passed";') === 'blocked', 'a request to any other server is blocked');
    ok(say('$r = wp_remote_get( "https://localtest.supabase.co/functions/v1/design" ); echo is_wp_error( $r ) ? "blocked" : "passed";') === 'passed', 'the staging server is still reachable');
    ok(say('echo apply_filters( "woocommerce_webhook_delivery_url", "https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/woo-webhook", 1 );') === '', 'a webhook to the live system is blanked');
    ok(say('echo apply_filters( "woocommerce_webhook_delivery_url", "https://localtest.supabase.co/functions/v1/woo-webhook", 1 );') === 'https://localtest.supabase.co/functions/v1/woo-webhook', 'a webhook to the staging server stays, and the filter reads the two values WooCommerce passes');
    ok(say('echo implode( ",", array_keys( (array) apply_filters( "woocommerce_available_payment_gateways", array( "cod" => 1, "paymob" => 1 ) ) ) );') === 'cod', 'the checkout offers cash on delivery alone');
    ok(say('echo (int) get_option( "blog_public" );') === '0', 'the site is not public');
    ok(say('echo in_array( "ibtekr.club", ibtekr_quiet_hosts(), true ) ? "yes" : "no";') === 'no', 'the live name is not in the allowed list at all');
    ok(say('$_SERVER["HTTP_HOST"] = "ibtekr.club"; echo ibtekr_quiet_here() ? "live" : "quiet";') === 'quiet', 'the decision comes from the site’s own address, not from the Host header');
    const p = await fresh(); await p.goto(S + MUG, { waitUntil: 'load' });
    ok((await p.locator('#ibtekr-quiet').innerText()).includes('نسخة تجريبية'), 'every page carries the banner');
    const named = execFileSync('curl', ['-sk', '--noproxy', '*', '-o', '-', '-w', '\n%{http_code}', '-H', 'Host: ibtekr.club', '-H', 'X-Forwarded-Proto: https', 'http://127.0.0.1:8080' + MUG]).toString().trim().split('\n');
    const code = Number(named.pop()), body = named.join('\n');
    ok(code === 200 ? body.includes('نسخة تجريبية') : (code >= 300 && code < 400), 'a request that names the live host is still the quiet copy (or sent back to the staging address)', code);
    const head = execFileSync('curl', ['-sk', '--noproxy', '*', '-I', S + MUG]).toString().toLowerCase(); ok(/x-robots-tag:\s*noindex/.test(head), 'the pages say noindex to every crawler');
  },
  async quietLive() { // the same file, loaded, with the site set to the live names: nothing at all
    const say = (code) => wp('eval', code).trim();
    const left = 'global $wp_filter; $n = array( "pre_wp_mail" => "ibtekr_quiet_mail", "pre_http_request" => "ibtekr_quiet_http", "woocommerce_webhook_delivery_url" => "ibtekr_quiet_webhook", "woocommerce_available_payment_gateways" => "ibtekr_quiet_gateways", "wp_body_open" => "ibtekr_quiet_banner" ); $k = 0; foreach ( $n as $tag => $fn ) { if ( has_filter( $tag, $fn ) ) { $k++; } } echo $k . "/" . count( $n ) . "/" . ( function_exists( "ibtekr_quiet_banner" ) ? "def" : "nodef" );';
    ok(say(left) === '5/5/def', 'on the staging address the file is on: five hooks and its functions', say(left));
    ok(say('echo ibtekr_quiet_live( "ibtekr.club" ) && ibtekr_quiet_live( "www.ibtekr.club" ) ? "live" : "no";') === 'live', 'the file knows the two live names');
    for (const live of ['https://ibtekr.club', 'https://www.ibtekr.club']) {
      ok(wpAt(live, 'echo home_url();') === live, 'the site is ' + live + ' for this check', wpAt(live, 'echo home_url();'));
      ok(wpAt(live, 'echo function_exists( "ibtekr_quiet_live" ) ? "loaded" : "missing";') === 'loaded', 'the file is there');
      const there = wpAt(live, left); ok(there.startsWith('0/5/'), 'and registers nothing at all', there);
    }
    ok(say(left) === '5/5/def', 'back on the staging address: the file is on again', say(left));
  },
  async again() { // «اطلب تاني» → a copy of its own
    const pass = require('crypto').randomBytes(9).toString('hex'); wp('eval', `$u = get_user_by( "login", "buyer" ); $u ? wp_set_password( "${pass}", $u->ID ) : wp_insert_user( array( "user_login" => "buyer", "user_pass" => "${pass}", "user_email" => "buyer@example.test", "role" => "customer" ) );`);
    const p = await fresh(); await p.goto(S + '/my-account/'); await p.fill('#username', 'buyer'); await p.fill('#password', pass); await p.click('[name=login]'); await p.waitForLoadState(); const a = await design(p, MUG); const id = await checkout(p); deliver(); wp('eval', `wc_get_order( ${id} )->update_status( 'completed' );`); deliver();
    await p.goto(S + '/my-account/view-order/' + id + '/'); await p.getByRole('link', { name: 'Order again' }).click(); await p.waitForURL(S + '/cart/**'); const r = await cart(p); ok(r.length === 1 && r[0].includes(a.no), 'order again: the same design in the cart', r); const id2 = await checkout(p); deliver(); const s = inSystem(id2).lines[0], f = inSystem(id).lines[0];
    ok(s.no && s.no !== f.no && s.copied_from === f.design_id && s.status === 'pending_review', `a copy of its own: D-${f.no} → D-${s.no}`, s);
  },
};
(async () => {
  browser = await chromium.launch({ args: ['--no-proxy-server'], ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}) }); const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(T);
  // what is proved here is the way to the cart and back: the template's empty photo place is said and does not stop it («وضوح الصورة وأماكنها», the settings)
  execFileSync('psql', [PG, '-qc', `insert into settings (section, data) values ('design', '{"warn":{"hole":"tell"}}') on conflict (section) do update set data = coalesce(settings.data, '{}') || excluded.data`]);
  execFileSync('psql', [PG, '-qc', "update design_products set print = 'engrave' where shape = 'engrave'"]); // an engraved board opens with words on it: an empty face does not go to the cart
  for (const n of names) { console.log(n); try { const r = await T[n](); if (r) console.log('  order', r); } catch (e) { bad++; console.log('  FAIL ' + n + ' stopped: ' + String(e.message).split('\n').slice(0, 6).join(' | ')); for (const c of browser.contexts()) for (const p of c.pages()) { console.log('   at', p.url()); await p.screenshot({ path: `${DIR}/run/${n}.png` }).catch(() => {}); } } for (const c of browser.contexts()) await c.close(); }
  await browser.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})();
