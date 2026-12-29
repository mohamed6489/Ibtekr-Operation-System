// A guest's cart and one test order, paid on delivery, on a copy of the site made for trying (package storefront-0,
// output 2 — docs/superpowers/plans/2026-12-28-storefront-0.md): what the cart, checkout and thank-you pictures need.
// Both are written to WooCommerce, so each needs the owner's approval first.
//
//   node tools/storefront/guest.mjs cart  --base https://<the copy> --file <session.json>   one product in a guest's cart
//   node tools/storefront/guest.mjs order --file <session.json>                             one order from that cart, never a second
//   node tools/storefront/shots.mjs --out docs/storefront/old-site --session <session.json> --only cart,checkout,thanks
//
// It refuses the live site, a page without the copy's own banner (the file that stops the copy's mail, webhooks and
// outgoing requests prints it), and a checkout that offers anything but cash on delivery. The browser talks to the
// copy only, so nothing is counted as a sale. That file stops what goes out through WordPress; a plugin with a way
// out of its own (the shop's WhatsApp messages may be one) is switched off on the copy before an order. Cancel the
// order afterwards. The session file opens the order: it stays out of the repository.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { plainError, SITE } from './pages.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
/** The product in the product pictures, one colour of it: one maker, no heavy shipping class. */
export const PRODUCT = 180085;
/** Nobody: no mail address, so there is nobody to write to either. */
export const GUEST = {
  billing_first_name: 'أوردر',
  billing_last_name: 'تجربة',
  billing_address_1: 'شارع التجربة 1',
  billing_phone: '0100000' + '0000',
};
export const STATE = 'EG-01'; // Cairo, by the site's own code

/** Why nothing may be written to this address, or null. */
export function refusal(base) {
  let u;
  try {
    u = new URL(base);
  } catch {
    return 'it is not an address';
  }
  if (u.protocol !== 'https:') return 'it is not https';
  return u.host.replace(/^www\./, '') === new URL(SITE).host ? 'it is the live site' : null;
}
/**
 * Why no order may be placed on this checkout, or null: the copy must be the silenced one, offer cash only, and hold
 * one line.
 */
export function holdBack({ banner, methods, lines, order }) {
  if (order) return 'this session already has its order';
  if (!banner) return "the copy's banner is not on the page, so its mail and webhooks may be on";
  if (methods.length !== 1 || methods[0] !== 'cod') {
    return `the checkout offers ${methods.join(', ') || 'nothing'}, not cash on delivery alone`;
  }
  return lines === 1 ? null : `the cart holds ${lines} lines, not one`;
}

async function main() {
  const what = process.argv[2],
    file = arg('file'),
    had = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {},
    base = arg('base', had.site);
  if (!['cart', 'order'].includes(what) || !file) {
    console.error('guest: cart | order, with --file <session.json> (and --base for the cart)');
    process.exit(2);
  }
  const no = refusal(base);
  if (no) {
    console.error(`guest: nothing is written to ${base}: ${no}`);
    process.exit(2);
  }
  const { chromium } = await import('@playwright/test'), sandboxChromium = '/opt/pw-browsers/chromium';
  const browser = await chromium.launch(existsSync(sandboxChromium) ? { executablePath: sandboxChromium } : {}),
    host = new URL(base).host;
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'ar-EG',
      timezoneId: 'Africa/Cairo',
      storageState: what === 'order' ? had.storage : undefined,
    });
    await ctx.route('**/*', (r) => (new URL(r.request().url()).host === host ? r.continue() : r.abort()));
    const page = await ctx.newPage(), go = (path) => page.goto(base + path, { waitUntil: 'load', timeout: 90000 });
    if (what === 'cart') {
      await go(`/cart/?add-to-cart=${arg('add', PRODUCT)}&quantity=1`);
      const lines = await page.locator('.woocommerce-cart-form .cart_item').count();
      if (lines !== 1) throw new Error(`the cart holds ${lines} lines, not one`);
      writeFileSync(file, JSON.stringify({ site: base, storage: await ctx.storageState() }));
      return console.log('one product in a guest cart');
    }
    await go('/ar/checkout/');
    const hold = holdBack(
      await page.evaluate(
        (order) => ({
          order,
          banner: !!document.querySelector('#ibtekr-quiet'),
          methods: [...document.querySelectorAll('input[name="payment_method"]')].map((i) => i.value),
          lines: document.querySelectorAll('.woocommerce-checkout-review-order-table .cart_item').length,
        }),
        had.order,
      ),
    );
    if (hold) throw new Error('no order: ' + hold);
    for (const [id, text] of Object.entries(GUEST)) await page.locator('#' + id).fill(text);
    await page.locator('#billing_state').selectOption(STATE, { force: true });
    await page.waitForFunction(
      () =>
        /\d/.test(
          document.querySelector('.woocommerce-checkout-review-order-table .shipping, .woocommerce-shipping-totals')
            ?.innerText ?? '',
        ) && !document.querySelector('.blockUI.blockOverlay'),
      null,
      { timeout: 45000 },
    );
    console.log(
      (await page.locator('.woocommerce-checkout-review-order-table tfoot').innerText()).replace(/\s+/g, ' '),
    );
    await page.locator('#terms').check({ force: true });
    if (arg('stop')) return console.log('everything is filled in; stopped before the button');
    await page.locator('#place_order').click();
    await Promise.race([
      page.waitForURL(/order-received/, { timeout: 90000 }),
      page.locator('.woocommerce-NoticeGroup-checkout, .woocommerce-error').first().waitFor({ timeout: 90000 }).then(
        async () => {
          throw new Error(
            'the site refused the order: ' +
              (await page.locator('.woocommerce-NoticeGroup-checkout, .woocommerce-error').first().innerText()).replace(
                /\s+/g,
                ' ',
              ),
          );
        },
      ),
    ]);
    const u = new URL(page.url()), id = Number(u.pathname.match(/order-received\/(\d+)/)[1]);
    writeFileSync(
      file,
      JSON.stringify({ site: base, storage: await ctx.storageState(), order: { id, key: u.searchParams.get('key') } }),
    );
    console.log(`order ${id} placed`);
  } finally {
    await browser.close();
  }
}
// what the browser says when it fails names the page it was on: after the order that address opens it
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main().catch((e) => {
    console.error('guest: ' + plainError(e.message));
    process.exit(1);
  });
}
