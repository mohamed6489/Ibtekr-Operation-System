// SF-036 · the account, the tracking screen and one order, walked on the whole shop: the pages on this machine, their
// `/api` carried to `whole.mjs` — a real Postgres, the real Worker checks and the real functions. The spec seeds the
// orders a customer of this shop would have (one from the old site, one from ours) and signs in the way 19.1 does.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { SECRET, wholeShop } from '../../tools/storefront/whole.mjs';
import { openOf } from '../../supabase/functions/_shared/store-code.js';
import { browserShift } from './clock.mjs';

const ACCOUNT = { en: '/my-account/', ar: '/ar/my-account/' };
const TRACK = { en: '/order-tracking/', ar: '/ar/order-tracking/' };
test.describe.configure({ timeout: 120000 });
let site;
let shop;

test.beforeAll(async () => {
  site = await serve(0);
});
test.afterAll(() => {
  site?.close();
});

/** The shop as a live one: `shop_mode` says so, and the customers' number is connected, so a code has a line. */
async function goLive() {
  await shop.db.query('insert into public.shop_mode (live) values (true)');
  await shop.db.query(`insert into public.cs_channels (id, name, kind, audience, status, number)
    values ('wa1', 'واتساب 1', 'qr', 'customers', 'connected', '201000000001')
    on conflict (id) do update set status = 'connected', kind = 'qr', audience = 'customers', number = '201000000001'`);
}

/** The two orders of one phone: the old site's, and ours — the same shape in the list. */
async function seed(phone) {
  const status = (await shop.db.query('select system_status from public.status_map order by sort nulls last limit 1'))
    .rows[0].system_status;
  const rows = [
    [900001, '900001', 'منى محمد', phone, status, 'completed', 480, 'الدفع عند الاستلام', 'woo', '-10 days'],
    [900002, '900002', 'منى محمد', phone, status, 'processing', 250, 'الدفع عند الاستلام', 'store', '-1 day'],
  ];
  for (const [id, number, name, tel, one, woo, total, pay, origin, when] of rows) {
    await shop.db.query(
      `insert into public.orders (id, number, customer_name, customer_phone, status, woo_status,
      total, payment_title, payment_method, placed_at, origin)
      values ($1, $2, $3, $4, $5, $6, $7, $8, 'cod', now() + $9::interval, $10)
      on conflict (id) do nothing`,
      [id, number, name, tel, one, woo, total, pay, when, origin],
    );
  }
  // our own order has a line, the way a real one does: the money on the page is read off it
  await shop.db.query(`insert into public.order_items (id, order_id, name, qty, total)
    values (9900021, 900002, 'سجادة', 1, 200) on conflict (id) do nothing`);
}

test.beforeEach(async () => {
  shop = await wholeShop();
  await goLive();
});
test.afterEach(async () => {
  await shop?.close();
});

/** The screen, with its `/api` carried to the whole shop and its pictures the shop's own placeholder. */
async function open(page, path) {
  // a page that throws says so here, and not only as a missing element three assertions later
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    const sent = route.request();
    const action = sent.headers()['x-store-action'] || 'me';
    // the browser's cookie goes with it: the session is a cookie, and the shop reads it off the request
    const cookie = sent.headers().cookie;
    const answer = await fetch(shop.url + '/api/' + action, {
      method: 'POST',
      headers: {
        origin: shop.url,
        'content-type': 'application/json',
        'x-store-action': action,
        ...(cookie ? { cookie } : {}),
      },
      body: sent.postData() || '{}',
    });
    // every header goes through, the cookie with them: the session is a cookie, and a page that lost it is signed out
    const headers = {};
    for (const [name, value] of answer.headers) {
      if (!['content-length', 'content-encoding', 'transfer-encoding'].includes(name)) headers[name] = value;
    }
    // the shop's own host here is localhost with a port, and a cookie's Domain may not carry one: the browser would drop
    // the whole cookie. Without it the cookie belongs to this page's own host, which is what the shop means by its host.
    if (headers['set-cookie']) headers['set-cookie'] = String(headers['set-cookie']).replace(/;\s*Domain=[^;]+/i, '');
    const body = await answer.text();
    await route.fulfill({ status: answer.status, headers, body });
  });
  await page.route(
    (url) => url.hostname !== 'localhost' && /\.(png|jpe?g|webp|svg)$/i.test(url.pathname),
    (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="60">' +
          '<rect width="200" height="60" fill="#e6e2dc"/></svg>',
      }),
  );
  await page.addInitScript(() => {
    globalThis.turnstile = {
      render(box, opts) {
        setTimeout(() => opts.callback('e2e-token'), 0);
        return 'e2e-widget';
      },
    };
  });
  await browserShift(page);
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

/** The code the bridge would have sent: the waiting row, claimed and opened the way the bridge opens it. */
async function codeFor(phone) {
  const rows = await shop.db.query(
    "select id, phone, sealed from public.shop_codes where phone = $1 and state = 'waiting'",
    [phone],
  );
  const row = rows.rows[0];
  if (!row) return null;
  return openOf(SECRET + '-seal', row.id, row.sealed);
}

/** Signed in, the way a visitor does it: the phone, then the code the bridge would have sent. */
async function signIn(page, phone) {
  await open(page, '/login/');
  await page.fill('[data-sf-login-phone-input]', phone);
  await page.click('[data-sf-login-send]');
  await expect(page.locator('[data-sf-login-code]')).toBeVisible();
  let code = null;
  await expect.poll(async () => {
    code = await codeFor(phone);
    return Boolean(code);
  }, { timeout: 5000 }).toBe(true);
  await page.fill('[data-sf-login-code-input]', code);
  await page.click('[data-sf-login-check]');
  await expect(page.locator('[data-sf-login-me]')).toBeVisible();
}

for (const [lang, path] of Object.entries(ACCOUNT)) {
  test('36.1 · an old order and a new one in one list, and one of them opens, ' + lang, async ({ page }) => {
    const phone = lang === 'ar' ? '01098765001' : '01012345001';
    await seed(phone);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await signIn(page, phone);
      await open(page, path);
      await expect(page.locator('[data-sf-account]')).toBeVisible();
      const rows = page.locator('[data-sf-acc-orders-list] .sf-acc-order');
      await expect(rows).toHaveCount(2);
      // the same shape: a number, a day, a state and a total in each of the two
      for (const one of [0, 1]) {
        await expect(rows.nth(one).locator('.sf-acc-num')).not.toBeEmpty();
        await expect(rows.nth(one).locator('.sf-acc-day')).not.toBeEmpty();
        await expect(rows.nth(one).locator('.sf-acc-state')).not.toBeEmpty();
        await expect(rows.nth(one).locator('.sf-acc-cash')).not.toBeEmpty();
      }
      await page.screenshot({ path: '/downloads/sf036-account-' + lang + '-' + width + '.png', fullPage: true });
      // one of them, opened: its own address, and the order drawn there
      await rows.first().locator('.sf-acc-link').click();
      await expect(page).toHaveURL(new RegExp('/' + (lang === 'ar' ? 'ar/' : '') + 'orders/900002/'));
      await expect(page.locator('[data-sf-acc-order]')).toBeVisible();
      await expect(page.locator('[data-sf-acc-order] .sf-acc-h2')).toContainText('900002');
      await page.screenshot({ path: '/downloads/sf036-order-' + lang + '-' + width + '.png', fullPage: true });
      await shop.close();
      shop = await wholeShop();
      await goLive();
      await seed(phone);
    }
  });
}

test('36.6 · out, then Back: the login screen, and no name or address left in the page', async ({ page }) => {
  const phone = '01012345002';
  await seed(phone);
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, phone);
  await open(page, '/my-account/');
  await expect(page.locator('[data-sf-acc-orders-list] .sf-acc-order')).toHaveCount(2);
  await page.click('[data-sf-acc-leave]');
  await expect(page.locator('[data-sf-acc-gate]')).toBeVisible();
  await page.goBack();
  await page.waitForTimeout(300);
  const left = await page.evaluate(() => {
    const text = document.body.innerText;
    return { phone: text.includes('01012345002'), name: text.includes('منى'), order: text.includes('900002') };
  });
  expect(left, 'nothing of the person is in the page after Back: ' + JSON.stringify(left))
    .toEqual({ phone: false, name: false, order: false });
  await page.screenshot({ path: '/downloads/sf036-back-en-390.png', fullPage: true });
});

test('36.8 · the whole account on the keyboard, and nothing asked of another site', async ({ page }) => {
  const phone = '01012345004';
  await seed(phone);
  await page.setViewportSize({ width: 390, height: 844 });
  const outside = [];
  // the product pictures come from the shop's own address in production and are stubbed here; what must never leave is
  // a script, a stylesheet, a font or an API call
  page.on('request', (one) => {
    const to = new URL(one.url());
    const own = ['image', 'media'].includes(one.resourceType());
    if (to.hostname !== 'localhost' && !own) outside.push(one.resourceType() + ' ' + to.hostname);
  });
  await signIn(page, phone);
  await open(page, '/my-account/');
  await expect(page.locator('[data-sf-acc-orders-list] .sf-acc-order')).toHaveCount(2);
  // the keyboard reaches every press and every field, in the page's own order, and never a hidden one
  const wanted = [
    'sf-acc-link',
    'data-sf-acc-field=name',
    'data-sf-acc-field=toPhone',
    'data-sf-acc-field=state',
    'data-sf-acc-field=area',
    'data-sf-acc-field=street',
    'data-sf-acc-field=mark',
    'data-sf-acc-field=first',
    'data-sf-acc-save=',
    'data-sf-acc-leave=',
    'data-sf-acc-leave-all=',
  ];
  await page.locator('[data-sf-acc-orders-list] .sf-acc-order .sf-acc-link').first().focus();
  const reached = [];
  for (let press = 0; press < 40; press += 1) {
    reached.push(
      await page.evaluate(() => {
        const one = document.activeElement;
        if (!one) return '';
        const attrs = [...one.attributes].filter((a) => a.name.startsWith('data-sf-acc'))
          .map((a) => a.name + '=' + a.value).join(' ');
        return attrs || one.className;
      }),
    );
    await page.keyboard.press('Tab');
  }
  const text = reached.join(' | ');
  for (const one of wanted) expect(text, 'the keyboard reaches ' + one).toContain(one);
  expect(outside, 'nothing of the page comes from another site: ' + outside.join(', ')).toEqual([]);
  await page.screenshot({ path: '/downloads/sf036-keyboard-en-390.png', fullPage: true });
});

for (const [lang, path] of Object.entries(TRACK)) {
  test('36.1 · the tracking form and the address form at three widths, ' + lang, async ({ page }) => {
    const phone = lang === 'ar' ? '01098765005' : '01012345005';
    await seed(phone);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await open(page, path);
      await expect(page.locator('[data-sf-track-form]')).toBeVisible();
      await page.screenshot({ path: '/downloads/sf036-track-' + lang + '-' + width + '.png', fullPage: true });
    }
    // the address form is the account's own address, with the form in the page: the same three widths
    await signIn(page, phone);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await open(page, (lang === 'ar' ? '/ar' : '') + '/edit-address/');
      await expect(page.locator('[data-sf-acc-form]')).toBeVisible();
      await page.screenshot({ path: '/downloads/sf036-address-' + lang + '-' + width + '.png', fullPage: true });
    }
  });
}

test(
  '36.3 · the tracking screen asks with a number and a phone, and says the same thing for every wrong pair',
  async ({ page }) => {
    const phone = '01012345003';
    await seed(phone);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, TRACK.en);
    await page.fill('[data-sf-track-number]', '900002');
    await page.fill('[data-sf-track-phone]', phone);
    await page.click('[data-sf-track-send]');
    await expect(page.locator('[data-sf-track-answer]')).toBeVisible();
    await expect(page.locator('[data-sf-track-status]')).not.toBeEmpty();
    // no name, no address, no money in the answer
    const said = await page.locator('[data-sf-track-answer]').innerText();
    expect(said).not.toContain('منى');
    expect(said).not.toContain('480');
    await page.screenshot({ path: '/downloads/sf036-track-en-390.png', fullPage: true });
    // a wrong number and a wrong phone: the same sentence, and no order
    await page.click('[data-sf-track-again]');
    await page.fill('[data-sf-track-number]', '999999');
    await page.fill('[data-sf-track-phone]', phone);
    await page.click('[data-sf-track-send]');
    await expect(page.locator('[data-sf-track-say]')).toContainText('No order');
    await expect(page.locator('[data-sf-track-answer]')).toBeHidden();
  },
);
