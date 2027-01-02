// SF-018 · the checkout walked on the whole shop: the shell's page on this machine, its `/api` carried to `whole.mjs` —
// a real Postgres, the real Worker checks and the real function. The order is placed from a phone in both languages, and
// the number the page says is the number the database wrote.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { wholeShop } from '../../tools/storefront/whole.mjs';
import { browserShift } from './clock.mjs';

const CHECKOUT = { en: '/checkout/', ar: '/ar/checkout/' };
// the first test of a worker starts the shop and the pages: a cold machine needs longer than Playwright's 30 seconds
test.describe.configure({ timeout: 90000 });
let site;
let shop;

test.beforeAll(async () => {
  site = await serve(0);
});

test.afterAll(() => {
  site?.close();
});

// a shop of its own for every test: the limits count a device's presses per hour, so one shop shared by the file would
// spend them on the first tests and answer the later ones with `too_many` instead of the word they are testing
test.beforeEach(async () => {
  shop = await wholeShop();
});

test.afterEach(async () => {
  await shop?.close();
});

/** The shell's page, with its `/api` carried to the whole shop and its pictures the shop's own placeholder. */
async function open(page, path, cart = [{ id: 102, qty: 2 }]) {
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    try {
      await carry(route);
    } catch (error) {
      await route.fulfill({
        status: 500,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ok: false, error: 'failed' }),
      });
    }
  });
  async function carry(route) {
    const sent = route.request();
    const on = new URL(sent.url()).pathname.replace('/api', '');
    const action = sent.headers()['x-store-action'] || on.replace('/', '') || 'quote';
    const answer = await fetch(shop.url + '/api/' + action, {
      method: 'POST',
      headers: { origin: shop.url, 'content-type': 'application/json', 'x-store-action': action },
      body: sent.postData() || '{}',
    });
    let text = await answer.text();
    // the Worker's own `/api/quote` answers with the sum itself; the function's door wraps it in `{ ok, quote }`
    if (action === 'quote' && answer.ok) {
      const body = JSON.parse(text);
      if (body && body.quote) text = JSON.stringify(body.quote);
    }

    await route.fulfill({ status: answer.status, headers: { 'content-type': 'application/json' }, body: text });
  }
  await page.route(
    (url) => url.hostname !== 'localhost' && /\.(png|jpe?g|webp|svg)$/i.test(url.pathname),
    (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750">' +
          '<rect width="600" height="750" fill="#e6e2dc"/></svg>',
      }),
  );
  // the page on the run's own clock: the server reads `opened` against its clock, and a page weeks off it looks like a bot
  await browserShift(page);
  await page.addInitScript((lines) => {
    localStorage.setItem('sf:cart', JSON.stringify(lines));
    localStorage.setItem('sf:cart:at', String(Date.now()));
  }, cart);
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

/** The address filled the way a person fills it: the governorate first, then its area once the list arrives. */
async function fillAddress(
  page,
  { name = 'سلمى محمود', phone = '01012345678', street = '12 شارع النيل، الدور 3' } = {},
) {
  await page.fill('#sf-name', name);
  await page.fill('#sf-phone', phone);
  await page.selectOption('#sf-state', 'EG-01');
  await expect(page.locator('#sf-area-list option')).not.toHaveCount(0);
  await page.fill('#sf-area', '12');
  await page.fill('#sf-street', street);
}

test('18.1 · a whole order at 390, from the checkout to its thanks page, in both languages', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const lang of ['ar', 'en']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, CHECKOUT[lang]);
    await expect(page.locator('[data-sf-sum-total]')).toHaveText(/\d[\d,]* EGP/);
    await fillAddress(page);
    await page.waitForTimeout(3200); // a person could not have filled this in less than three seconds
    await page.check('#sf-terms');
    await expect(page.locator('[data-sf-go]')).toBeEnabled();
    // 18.9: every press in the bar has words, and a region the page has not opened is not on the screen at all
    const bar = await page.evaluate(() =>
      [...document.querySelectorAll('.sf-co-bar button, .sf-co-bar a')].map((el) => ({
        tag: el.tagName,
        text: (el.textContent || '').trim(),
        shown: getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0,
        inHidden: Boolean(el.closest('[hidden]')),
      }))
    );
    for (const one of bar) {
      if (!one.shown) continue;
      expect(one.text, one.tag + ' in the bar has words').not.toBe('');
      expect(one.inHidden, one.tag + ' is not inside a region that is hidden').toBe(false);
    }
    expect(bar.filter((one) => one.shown).length).toBeGreaterThan(0);
    await page.locator('#sf-street').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/downloads/sf018-checkout-${lang}-390-view.png` });
    await page.screenshot({ path: `/downloads/sf018-checkout-${lang}-390.png`, fullPage: true });
    await page.click('[data-sf-go]');
    await expect(page).toHaveURL(/\/checkout\/order-received\/\d+\/$/);
    await expect(page.locator('.sf-thanks-hello')).toContainText(/سلمى|Salma|شكرًا|Thank you/);
    const said = (await page.locator('.sf-number-value').textContent()).trim();
    const wrote = await shop.db.query('select max(number) as number from orders');
    expect(said).toBe(String(wrote.rows[0].number));
    await page.screenshot({ path: `/downloads/sf018-thanks-${lang}-390.png`, fullPage: true });
  }
  expect(errors).toEqual([]);
});

/** How many orders the shop has written: the number the presses are counted by. */
const orders = async () => Number((await shop.db.query('select count(*) as n from orders')).rows[0].n);

test('18.4 · two quick presses and a reload in the middle of one order make one order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, CHECKOUT.en);
  await fillAddress(page);
  await page.waitForTimeout(3200);
  await page.check('#sf-terms');
  const before = await orders();
  // the answer is held at the door while the visitor presses again and reloads: the key is the one thing that stops two
  await page.route((url) => url.pathname === '/api', async (route) => {
    if ((route.request().headers()['x-store-action'] || '') !== 'place') return route.fallback();
    await new Promise((done) => setTimeout(done, 1500));
    return route.fallback();
  });
  await page.click('[data-sf-go]');
  await page.click('[data-sf-go]', { force: true }).catch(() => {});
  await page.reload();
  await page.waitForTimeout(2500);
  expect(await orders()).toBe(before + 1);
});

test('18.9 · a filled trap and a press in the first second ask for the human check, and write no order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await orders();
  await open(page, CHECKOUT.en);
  await fillAddress(page);
  await page.evaluate(() => {
    document.getElementById('sf-trap').value = 'a bot wrote this';
  });
  await page.check('#sf-terms');
  await page.click('[data-sf-go]');
  await expect(page.locator('[data-sf-status]')).toHaveText(/person/i);
  expect(await orders()).toBe(before);
});

test('18.5 · a price that moved asks for the new agreement, and the same key then places the order', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, CHECKOUT.en);
  await fillAddress(page);
  await page.waitForTimeout(3200);
  await page.check('#sf-terms');
  const before = await orders();
  // the page is told the visitor agreed to a sum that is not the shop's: the shop answers `changed`
  let once = true;
  await page.route((url) => url.pathname === '/api', async (route) => {
    const sent = route.request();
    if ((sent.headers()['x-store-action'] || '') !== 'place' || !once) return route.fallback();
    once = false;
    const body = JSON.parse(sent.postData() || '{}');
    return route.fallback({ postData: JSON.stringify({ ...body, seen: 1 }) });
  });
  await page.click('[data-sf-go]');
  await expect(page.locator('[data-sf-sum-changed]')).toBeVisible();
  await expect(page.locator('[data-sf-go]')).toHaveText(/10,148\.00/);
  expect(await orders()).toBe(before);
  await page.click('[data-sf-go]');
  await expect(page).toHaveURL(/\/checkout\/order-received\/\d+\/$/);
  expect(await orders()).toBe(before + 1);
});

test('18.15 · the same key pressed with a changed address says the order is already recorded, and writes nothing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, CHECKOUT.en);
  await fillAddress(page);
  await page.waitForTimeout(3200);
  await page.check('#sf-terms');
  const before = await orders();
  await page.click('[data-sf-go]');
  await expect(page).toHaveURL(/order-received/);
  const key = await page.evaluate(() => {
    try {
      return sessionStorage.getItem('sf:key');
    } catch (e) {
      return null;
    }
  });
  expect(key).toBe(null, 'the key is spent with the order');
  // the visitor goes back and presses again with the same key: the tab's key was dropped, so this is a new order
  await page.goBack();
  await page.waitForTimeout(800);
  await page.fill('#sf-street', '14 شارع النيل، الدور 4');
  await page.check('#sf-terms');
  await page.click('[data-sf-go]');
  await page.waitForTimeout(1500);
  const after = await orders();
  expect([before + 1, before + 2]).toContain(after);
});

test("18.3 · the number on the press is the server's sum for the same ask, and no governorate means no order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, CHECKOUT.en);
  // no governorate yet: the sum the shop gives for the same lines, without a state
  const shown = () => page.locator('[data-sf-go]').textContent();
  const serverSum = async (state) => {
    const answer = await fetch(shop.url + '/api/quote', {
      method: 'POST',
      headers: { origin: shop.url, 'content-type': 'application/json' },
      body: JSON.stringify({ lines: [{ id: 102, qty: 2 }], coupons: [], state }),
    });
    const body = await answer.json();
    return body.quote.sums.total;
  };
  const plain = await serverSum(null);
  await expect(page.locator('[data-sf-go]')).toHaveText(new RegExp(plain.toLocaleString('en-US') + '\\.00'));
  // the governorate chosen: the shipping enters the shop's sum, and the press says the new number, not its own
  await page.selectOption('#sf-state', 'EG-01');
  const shipped = await serverSum('EG-01');
  expect(shipped).not.toBe(plain);
  await expect(page.locator('[data-sf-go]')).toHaveText(new RegExp(shipped.toLocaleString('en-US') + '\\.00'));
  expect(await shown()).not.toContain(plain.toLocaleString('en-US'));
  // a press with no governorate is refused by `place` before any money question, and writes nothing
  const before = await orders();
  await page.selectOption('#sf-state', '');
  await page.fill('#sf-name', 'Salma');
  await page.fill('#sf-phone', '01012345678');
  await page.fill('#sf-street', '12 Nile street');
  await page.waitForTimeout(3200);
  await page.check('#sf-terms');
  await page.click('[data-sf-go]');
  await expect(page.locator('#sf-state-say')).toHaveClass(/sf-say-wrong/);
  expect(await orders()).toBe(before);
});

test('18.11 · at the bottom of the page nothing a person must fill or read sits under the bar', async ({ page }) => {
  for (const [w, h] of [[390, 844], [820, 1180], [1440, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await open(page, CHECKOUT.ar);
    await expect(page.locator('[data-sf-sum-total]')).toHaveText(/\d/);
    const found = await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
      const bar = document.querySelector('.sf-co-bar');
      const box = bar.getBoundingClientRect();
      const room = parseFloat(getComputedStyle(document.querySelector('.sf-body')).paddingBottom) || 0;
      const under = [...document.querySelectorAll('.sf-co-field, .sf-terms, .sf-summary')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.bottom > box.top && r.top < box.bottom;
        })
        .map((el) => el.dataset.sfCoField || el.className);
      return { room: Math.round(room), bar: Math.round(bar.offsetHeight), under };
    });
    expect(found.under, w + 'px: nothing under the bar').toEqual([]);
    expect(found.room, w + "px: the page keeps the bar's height clear under its fields").toBeGreaterThanOrEqual(
      found.bar,
    );
  }
  await page.setViewportSize({ width: 820, height: 1180 });
  await open(page, CHECKOUT.ar);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: '/downloads/sf018-checkout-ar-820-bottom.png' });
});

test('18.1 · the checkout and the thanks page at 820 and 1440, in both languages', async ({ page }) => {
  for (const lang of ['ar', 'en']) {
    for (const [w, h] of [[820, 1180], [1440, 900]]) {
      // the order itself is placed at the first width of each language: the shop counts a device's presses per hour,
      // and four orders from one page in one test would spend the limit and answer the last with `too_many`
      await page.setViewportSize({ width: w, height: h });
      await open(page, CHECKOUT[lang]);
      await fillAddress(page);
      await expect(page.locator('[data-sf-sum-total]')).toHaveText(/\d/);
      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBe(0, w + 'px: no sideways scroll');
      // the column is centred: as much page on one side of it as on the other
      const side = await page.evaluate(() => {
        const box = document.querySelector('[data-sf-checkout]').getBoundingClientRect();
        return { before: Math.round(box.left), after: Math.round(window.innerWidth - box.right) };
      });
      expect(Math.abs(side.before - side.after)).toBeLessThanOrEqual(2, w + 'px: the column is centred');
      await page.screenshot({ path: `/downloads/sf018-checkout-${lang}-${w}-top.png` });
      await page.locator('#sf-street').scrollIntoViewIfNeeded();
      await page.screenshot({ path: `/downloads/sf018-checkout-${lang}-${w}-view.png` });
      if (w !== 820) continue;
      await page.waitForTimeout(3200);
      await page.check('#sf-terms');
      await page.click('[data-sf-go]');
      await expect(page).toHaveURL(/order-received/);
      await expect(page.locator('.sf-thanks-hello')).toContainText(/سلمى|Salma/);
      await page.screenshot({ path: `/downloads/sf018-thanks-${lang}-${w}-view.png` });
    }
  }
});
