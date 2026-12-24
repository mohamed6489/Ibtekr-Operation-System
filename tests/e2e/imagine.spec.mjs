import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';

// «تخيّل مع ابتكر» — the customer's page = the prototype as is (docs/superpowers/plans/2026-12-23-imagine.md part two, decisions 13 / 19)
// on the mock's `imagine` function (imagine-mock.mjs — catalog / shelf / config / track through the same rules as the server): the home
// with its ready designs, the quiz and «اخترنا لك», a look with its dots, pieces, cart and WhatsApp, the saved designs, the studio
// («فرّش غرفة كاملة») to a furnished room, the page off, the request limit, and mobile first — eight sizes, no overflow, 44px taps.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002';
// the discount is said only when its coupon is on the site (settings sell.coupon)
const SELL = { sell: { discount: 5, tiers: [{ min: 10000, pct: 5 }, { min: 20000, pct: 8 }, { min: 40000, pct: 12 }], coupon: 'imagine', whatsapp: '201040353675', oos: 'alt', name: { ar: 'تخيّل مع ابتكر', en: 'Imagine' }, disclaimer: { ar: 'تنويه', en: 'x' } } };
const counted = (kind) => mock.imagine.counts.filter((c) => c[0] === kind);

test('the home: the prototype\'s hero, the ready designs from the server, the room rail and the sort; the draft and the look with no piece left never show', async ({ page }) => {
  await page.goto('/imagine.html');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('تخيّل مع ابتكر');
  await expect(page.locator('[data-st-start="room"]')).toBeVisible();
  await expect(page.locator('[data-st-start="piece"]')).toBeVisible();
  await expect(page.locator('a.card[href^="#look-"], a[href^="#look-"]').first()).toBeVisible();
  const looks = await page.locator('a[href^="#look-"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
  expect(looks).toContain('#look-' + BOHO);
  expect(looks).not.toContain('#look-0e0a0000-0000-4000-8000-000000000004'); // the draft
  expect(looks).not.toContain('#look-0e0a0000-0000-4000-8000-000000000005'); // its only piece left the site
  expect(counted('open').length).toBe(1);
  // a room's card = its own link: its designs only, and the chip's × brings them all back
  await page.locator('a.room[href="#room-bedroom"]').click();
  await expect(page).toHaveURL(/#room-bedroom$/);
  await expect(page.locator('.grid a[href="#look-' + BOHO + '"]')).toHaveCount(0);
  await expect(page.locator('a.room[href="#room-dining"]')).toHaveCount(0); // a room with no design is not shown
  await page.locator('.toolbar a.chip.on').click();
  await expect(page.locator('.grid a[href="#look-' + BOHO + '"]').first()).toBeVisible();
  // fashion is «soon» with «بلّغني»
  await page.locator('[data-exp="fashion"]').click();
  await page.locator('#notifyMe').click();
  await expect(page.locator('#toast')).toContainText('شكرًا، وصلنا إنه يهمّك');
  expect(counted('notify').length).toBe(1);
});

test('a look: the dots, the pieces with the site\'s links, the complete-look discount, cart and WhatsApp; a shared link opens it; the counts carry names only', async ({ page }) => {
  mock.imagine.cfg = SELL;
  await page.goto('/imagine.html#look-' + BOHO);
  await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
  await expect(page.locator('.scene .dot')).toHaveCount(4);
  await expect(page.locator('a[href="https://ibtekr.club/ar/?p=1173671"]').first()).toBeVisible();
  await expect(page.locator('.tier-hint').first()).toBeVisible();
  const wa = page.locator('a.wa').first();
  await expect(wa).toHaveAttribute('href', /^https:\/\/wa\.me\/201040353675\?text=/);
  await page.locator('[data-addlook]').first().click();
  await expect(page.locator('#toast')).toContainText('للعربة');
  expect(counted('look').map((c) => c[1])).toContain(BOHO.replace(/-/g, ''));
  expect(counted('cart').map((c) => c[1])).toContain(BOHO.replace(/-/g, ''));
  // the cart keeps it after a reload (the shopper's browser only)
  await page.reload();
  await page.locator('#cartBtn').click();
  await expect(page.locator('.drawer')).toContainText('كنبة بامبو عسلي');
  // the share link is this page's
  await page.locator('[data-close]').first().click().catch(() => {});
  await expect(page.locator('a[href^="https://wa.me/?text="]').first()).toHaveAttribute('href', new RegExp('imagine\\.html%23look-' + BOHO));
  for (const c of mock.imagine.counts) expect(String(c[1])).toMatch(/^[a-z0-9_-]{0,40}$/);
});

test('saved designs: the heart keeps a design in «المحفوظات»', async ({ page }) => {
  await page.goto('/imagine.html');
  await page.locator(`[data-fav="${MODERN}"]`).first().click();
  await page.goto('/imagine.html#saved');
  await expect(page.locator('a[href="#look-' + MODERN + '"]').first()).toBeVisible();
  expect(counted('save').map((c) => c[1])).toContain(MODERN.replace(/-/g, ''));
});

test('the studio: «فرّش غرفة كاملة» from the room to a furnished room from the shelf the server hands', async ({ page }) => {
  await page.goto('/imagine.html');
  await page.locator('[data-st-start="room"]').click();
  await expect.poll(() => mock.imagine.calls.some((c) => c.action === 'shelf')).toBe(true);
  await page.locator('[data-st-room="living"]').click();
  for (let i = 0; i < 6 && !page.url().endsWith('#studio-room'); i++) {
    for (const sel of ['[data-st-path="room"]', '[data-st-style]', '[data-st-pal]', '[data-st-tier]']) { const l = page.locator(sel).first(); if (await l.count()) await l.click(); }
    await page.locator('#stNext').click();
    await page.waitForTimeout(300);
  }
  await expect(page).toHaveURL(/#studio-room$/, { timeout: 10000 });
  await expect(page.getByText('كنبة بامبو عسلي').first()).toBeVisible();
  expect(counted('studio').length).toBeGreaterThan(0);
});

test('the page off = «تخيّل جاي قريب»; the request limit = «في طلبات كتير»', async ({ page }) => {
  mock.imagine.on = false;
  await page.goto('/imagine.html');
  await expect(page.getByText('تخيّل جاي قريب')).toBeVisible();
  mock.imagine.on = true; mock.imagine.busy = true;
  await page.reload();
  await expect(page.getByText('في طلبات كتير دلوقتي')).toBeVisible();
});

const SIZES = [[360, 740], [390, 844], [414, 896], [768, 1024], [820, 1180], [1024, 768], [1280, 800], [1440, 900]];
for (const [w, h] of SIZES) {
  test(`mobile first ${w}×${h}: no sideways scroll on the home, a look and the studio; taps of 44px on phones`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['', '#look-' + BOHO, '#studio']) {
      await page.goto('/imagine.html' + hash);
      await page.waitForTimeout(400);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, hash + ' overflows').toBeLessThanOrEqual(1);
      if (w < 768) {
        const small = await page.evaluate(() => [...document.querySelectorAll('button, a.btn, a.wa, .icon-btn')].filter((el) => {
          const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; if (getComputedStyle(el).visibility === 'hidden') return false;
          return Math.min(r.width, r.height) < 44 && !el.closest('.dot, .seg, .crumbs, .hero-art');
        }).map((el) => (el.id || el.className || el.tagName) + ':' + Math.round(el.getBoundingClientRect().height)).slice(0, 12));
        expect(small, hash).toEqual([]);
      }
    }
  });
}

// phase 8 (decision 15): «الصورة الحقيقية» on the studio's result — only while the team's weekly limit is set
async function toRoom(page) {
  await page.goto('/imagine.html');
  await page.locator('[data-st-start="room"]').click();
  await page.locator('[data-st-room="living"]').click();
  for (let i = 0; i < 6 && !page.url().endsWith('#studio-room'); i++) {
    for (const sel of ['[data-st-path="room"]', '[data-st-style]', '[data-st-pal]', '[data-st-tier]']) { const l = page.locator(sel).first(); if (await l.count()) await l.click(); }
    await page.locator('#stNext').click();
    await page.waitForTimeout(300);
  }
  await expect(page).toHaveURL(/#studio-room$/, { timeout: 10000 });
}
test('«الصورة الحقيقية»: hidden with no weekly limit; with one — the picture made from the design (no sign-in), the week used up said', async ({ page }) => {
  await toRoom(page);
  await expect(page.locator('[data-sview="real"]')).toHaveCount(0);
  mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, { room_week: 1 });
  await toRoom(page);
  await page.locator('[data-sview="real"]').click();
  await expect(page.locator('.real-box')).toContainText('شوف تصميمك صورة حقيقية');
  await page.locator('#stReal').click();
  await expect(page.locator('.canvas.real img')).toBeVisible();
  const call = mock.imagine.shopCalls[0];
  expect(call.action).toBe('imagine_shop'); expect(call.room).toBe('living'); expect(call.items.length).toBeGreaterThan(0); expect(call.items.length).toBeLessThanOrEqual(5);
  expect(call.size).toBeTruthy(); expect(call.photo).toBeUndefined();
  await expect(page.locator('.canvas.real + .row a[download]')).toBeVisible();
  // another picture: the week is used up
  await page.locator('#stReal').click();
  await expect(page.locator('.real-box')).toContainText('صور الأسبوع ده خلصت');
});
test('«الصورة الحقيقية» still running: brought by its key; works on a phone with 44px taps', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, { room_week: 5 }); mock.imagine.shopPending = true;
  await toRoom(page);
  await page.locator('[data-sview="real"]').click();
  const btn = page.locator('#stReal'); expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await btn.click();
  await expect(page.locator('.canvas.real img')).toBeVisible({ timeout: 15000 });
  expect(mock.imagine.shopCalls.map((c) => c.action)).toEqual(['imagine_shop', 'imagine_shop_fetch']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

// phase 9 (decision 17): «كمّل الشراء» = WooCommerce's own shareable checkout link with every piece (and the look's coupon when the cart
// holds the whole look and the team set one) — the site itself is not reached in the test
test('decision 16: the discount\'s fixed values on the home, and the cart says how far the next one is', async ({ page }) => {
  await page.goto('/imagine.html');
  await expect(page.locator('a[href^="#look-"]').first()).toBeVisible();
  await expect(page.locator('.tiers-strip')).toHaveCount(0); // no coupon on the site yet: no discount promised
  mock.imagine.cfg = SELL; await page.reload();
  await expect(page.locator('.tiers-strip .tier-chip')).toHaveCount(3);
  await page.evaluate(() => { localStorage.setItem('imagine-v1', JSON.stringify({ lang: 'ar', cart: [{ id: 170494, qty: 2, look: null }], favs: [], replaced: {} })); });
  await page.reload();
  await page.locator('#cartBtn').click();
  await expect(page.locator('.drawer .tier-hint')).toContainText('٥٪');
});

test('«كمّل الشراء»: the checkout link carries every piece and its quantity; the coupon of the value the cart reaches', async ({ page }) => {
  mock.imagine.cfg = SELL;
  const went = [];
  await page.route('https://ibtekr.club/checkout-link/**', (r) => { went.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'text/html', body: '<p>checkout</p>' }); });
  await page.goto('/imagine.html#look-' + BOHO);
  await page.locator('[data-addlook]').first().click();
  await page.locator('#cartBtn').click();
  await page.locator('#checkout').click();
  await expect.poll(() => went.length).toBe(1);
  const u = new URL(went[0]);
  expect(u.searchParams.get('products').split(',').sort()).toEqual(['132414:1', '133025:1', '170494:1', '173671:1']);
  expect(u.searchParams.get('coupon')).toBe('imagine-20000'); // the look = 28,400 → the 20,000 value (decision 16 — fixed values on the cart)
  expect(counted('checkout').length).toBe(1);
  // a cart under the first value (8,400): no coupon
  await page.goto('/imagine.html#look-' + BOHO);
  await page.evaluate(() => { localStorage.setItem('imagine-v1', JSON.stringify({ lang: 'ar', cart: [{ id: 170494, qty: 2, look: null }], favs: [], replaced: {} })); });
  await page.reload();
  await page.locator('#cartBtn').click();
  await page.locator('#checkout').click();
  await expect.poll(() => went.length).toBe(2);
  const v = new URL(went[1]);
  expect([v.searchParams.get('products'), v.searchParams.get('coupon')]).toEqual(['170494:2', null]);
});
