// SF-019 · the login walked on the whole shop: the login screen on this machine, its `/api` carried to `whole.mjs` — a
// real Postgres, the real Worker checks and the real function. The spec plays the bridge: it claims the waiting row
// and opens its seal, because that is what the WhatsApp bridge does on the other side.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { SECRET, wholeShop } from '../../tools/storefront/whole.mjs';
import { openOf } from '../../supabase/functions/_shared/store-code.js';
import { browserShift } from './clock.mjs';

const LOGIN = { en: '/login/', ar: '/ar/login/' };
test.describe.configure({ timeout: 90000 });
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
    on conflict (id) do update set status = 'connected', kind = 'qr'`);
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
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    const sent = route.request();
    const action = sent.headers()['x-store-action'] || 'me';
    const answer = await fetch(shop.url + '/api/' + action, {
      method: 'POST',
      headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
      body: sent.postData() || '{}',
    });
    await route.fulfill({
      status: answer.status,
      headers: { 'content-type': 'application/json' },
      body: await answer.text(),
    });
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
  // the human check, without the internet: the widget is a stub installed before the page's own scripts, so the page
  // never waits on a script that is not there. The real widget cannot be used here — this machine has no network.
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

for (const [lang, path] of Object.entries(LOGIN)) {
  test(
    '19.1 · a whole sign-in, ' + lang + ': phone, code, me, out, signed out again, at three widths',
    async ({ page }) => {
      const phone = lang === 'ar' ? '01098765432' : '01012345678';
      for (const width of [390, 820, 1440]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await open(page, path);
        await expect(page.locator('[data-sf-login]')).toBeVisible();
        // one centred column: the two side gaps are the same, the way the checkout's are
        const gaps = await page.evaluate(() => {
          const box = document.querySelector('[data-sf-login]').getBoundingClientRect();
          return { left: box.left, right: window.innerWidth - box.right };
        });
        expect(Math.abs(gaps.left - gaps.right), 'the login column is centred: ' + JSON.stringify(gaps))
          .toBeLessThanOrEqual(2);
        // and the heading sits on the card's own left edge, not the page's
        const edges = await page.evaluate(() => {
          const head = document.querySelector('.sf-login-title').getBoundingClientRect();
          const card = document.querySelector('[data-sf-login-phone]').getBoundingClientRect();
          return { head: head.left, card: card.left };
        });
        expect(Math.abs(edges.head - edges.card), 'the heading and the card share a left edge').toBeLessThanOrEqual(2);
        await page.screenshot({ path: '/downloads/sf019-login-' + lang + '-' + width + '-phone.png', fullPage: true });
        await page.fill('[data-sf-login-phone-input]', phone);
        await page.click('[data-sf-login-send]');
        await expect(page.locator('[data-sf-login-code]')).toBeVisible();
        // the code the bridge would have sent: the waiting row, opened the way the bridge opens it
        let code = null;
        await expect.poll(async () => {
          code = await codeFor(phone);
          return Boolean(code);
        }, { timeout: 5000 }).toBe(true);
        await page.fill('[data-sf-login-code-input]', code);
        await page.click('[data-sf-login-check]');
        await expect(page.locator('[data-sf-login-me]')).toBeVisible();
        await expect(page.locator('[data-sf-login-mine]')).toHaveText(phone);
        await page.screenshot({ path: '/downloads/sf019-login-' + lang + '-' + width + '-me.png', fullPage: true });
        await page.click('[data-sf-login-out]');
        await expect(page.locator('[data-sf-login-me]')).toBeHidden();
        await expect(page.locator('[data-sf-login-phone]')).toBeVisible();
        // the limits count a device's sends: a fresh shop for the next width, the way a new visit would be
        await shop.close();
        shop = await wholeShop();
        await goLive();
      }
    },
  );
}
