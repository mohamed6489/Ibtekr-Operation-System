import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { SHOP_FREE, SHOP_OPEN } from './imagine-mock.mjs'; // decision 33: the shoppers' pictures — a tool of their own and the week's number

// «تخيّل مع ابتكر» — the customer's page = the prototype as is (docs/superpowers/plans/2026-12-23-imagine.md part two, decisions 13 / 19)
// on the mock's `imagine` function (imagine-mock.mjs — catalog / shelf / config / track through the same rules as the server): the home
// with its ready designs, the quiz and «اخترنا لك», a look with its dots, pieces, cart and WhatsApp, the saved designs, the two popups over
// whatever is on the screen (decisions 31–32: «ابني أوضتك» to a furnished room in the cart, «جرّب القطعة في أوضتك» to its picture before
// and after), the page off, the request limit, and mobile first — eight sizes, no overflow, 44px taps.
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
const step = (page) => page.locator('.sp-b').getAttribute('class').then((c) => (/ v-(\w+)/.exec(c) || [])[1]);
// «ابني أوضتك» from its button to the design: one press on the room is an answer, the rest say «التالي»
async function buildRoom(page) {
  await page.locator('[data-st-start="room"]').first().click(); await expect(page.locator('.sp')).toBeVisible();
  await page.locator('[data-sp-room="living"]').click(); await expect(page.locator('.v-size')).toBeVisible();
  await page.locator('[data-sp-size="6x5"]').click(); await page.locator('#spNext').click();
  await page.locator('[data-sp-style="boho"]').click(); await page.locator('#spNext').click();
  await expect(page.locator('.v-budget #sbmin')).toBeVisible(); await page.locator('#spNext').click();
  await expect(page.locator('.v-result .board')).toBeVisible({ timeout: 10000 });
}
// Esc, then the page is loaded again: closing goes back over the popup's own steps (history.go), which ends a moment later — a reload or a
// goto asked before that is aborted by it (net::ERR_ABORTED on GitHub, 28 Dec)
const shutPopup = async (page) => { await page.keyboard.press('Escape'); await expect.poll(() => page.evaluate(() => (history.state && history.state.im) || 0)).toBe(0); };
// a photo of a room, made in the page (w × h)
const photoOf = async (page, w, h) => ({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: Buffer.from((await page.evaluate(([a, b]) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'); g.fillStyle = '#D9CBB3'; g.fillRect(0, 0, a, b); g.fillStyle = '#A9825A'; g.fillRect(0, b * 0.7, a, b * 0.3); return c.toDataURL('image/jpeg', 0.9); }, [w, h])).split(',')[1], 'base64') });

test('the home: the prototype\'s hero, the ready designs from the server, the room rail and the sort; the draft and the look with no piece left never show', async ({ page }) => {
  await page.goto('/imagine.html');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('تخيّل مع ابتكر');
  await expect(page.locator('[data-st-start="room"]')).toBeVisible();
  await expect(page.locator('[data-st-start="piece"]')).toHaveCount(0); // «جرّب قطعة في أوضتك» shows while shoppers' pictures are open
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

test('«ابني أوضتك» opens over the page and leaves it as it was: the steps, Back one step at a time, the design, a piece swapped, and the pieces in the cart', async ({ page }) => {
  await page.goto('/imagine.html'); await expect(page.locator('a[href^="#look-"]').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 240)); const url = page.url();
  const start = page.locator('[data-st-start="room"]').first(); await start.click();
  await expect(page.getByRole('dialog', { name: 'ابني أوضتك' })).toBeVisible();
  await expect.poll(() => mock.imagine.calls.some((c) => c.action === 'shelf')).toBe(true); // the store's pieces come when it opens, not before
  await expect(page.locator('#spNext')).toBeDisabled(); await expect(page.locator('#spBack')).toBeHidden();
  await page.locator('[data-sp-room="living"]').click(); await expect(page.locator('.v-size')).toBeVisible(); // one press is an answer
  await page.locator('[data-sp-size="3x3"]').click(); await expect(page.locator('.sp-plan svg')).toHaveAttribute('aria-label', /٩/);
  await page.locator('[data-sp-dim="L:0.5"]').click(); await expect(page.locator('#spL')).toHaveValue('3.5');
  await page.locator('#spL').fill('90'); await page.locator('#spL').blur(); await expect(page.locator('#spL')).toHaveValue('15'); // a room of a metre and a half to fifteen
  await page.locator('[data-sp-size="6x5"]').click(); await page.locator('#spNext').click();
  await expect(page.locator('#spNext')).toBeDisabled(); await page.locator('[data-sp-style="boho"]').click(); await expect(page.locator('[data-sp-pal][aria-pressed="true"]')).toHaveCount(1);
  await page.goBack(); expect(await step(page)).toBe('size'); await expect(page.locator('[data-sp-size="6x5"]')).toHaveAttribute('aria-pressed', 'true'); // the phone's Back = one step, what was chosen stays
  await page.locator('#spNext').click(); await expect(page.locator('[data-sp-style="boho"]')).toHaveAttribute('aria-pressed', 'true'); await page.locator('#spNext').click();
  await expect(page.locator('.v-budget #sbmin')).toBeVisible(); await page.locator('#spNext').click();
  await expect(page.locator('.v-result .board')).toBeVisible({ timeout: 10000 }); await expect(page.locator('.sp-list')).toContainText('كنبة بامبو عسلي');
  await expect(page.locator('[data-sp-view="real"]')).toHaveCount(0); // no weekly number: the real picture is not offered
  // a piece left out is not in the total nor in the cart; the sheet of other pieces is over the popup, and Escape closes it alone
  const n = await page.locator('[data-sp-ck]').count(); expect(n).toBeGreaterThan(2);
  const words = await page.locator('[data-sp-add]').innerText(); await page.locator('[data-sp-ck]').last().click(); await expect(page.locator('[data-sp-add]')).not.toHaveText(words);
  const swap = page.locator('[data-sp-swap]').first(); if (await swap.count()) { await swap.click(); await expect(page.locator('.sheet')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('.sheet')).toHaveCount(0); await expect(page.locator('.sp')).toBeVisible(); }
  await page.locator('[data-sp-view="plan"]').click(); await expect(page.locator('#planSvg')).toBeVisible();
  await page.locator('[data-sp-add]').click(); await expect(page.locator('.v-added')).toContainText('لسلتك'); await expect(page.locator('#cartBtn')).toContainText((n - 1).toLocaleString('ar-EG'));
  await page.locator('#spBack').click(); await expect(page.locator('.v-result')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('.sp')).toHaveCount(0);
  expect(page.url()).toBe(url); expect(await page.evaluate(() => [Math.round(scrollY), history.state])).toEqual([240, null]); await expect(start).toBeFocused();
  // opened again = where it was; «ابدأ من جديد» = the first step
  await start.click(); await expect(page.locator('.v-result .sp-list')).toBeVisible(); await page.locator('#spNew').click(); await expect(page.locator('.v-room')).toBeVisible(); await expect(page.locator('[data-sp-room][aria-pressed="true"]')).toHaveCount(0);
  await page.locator('[data-sp-x]').last().click(); await expect(page.locator('.sp')).toHaveCount(0);
  expect(['studio', 'cart_room', 'try', 'made', 'cart_piece'].map((k) => counted(k).length)).toEqual([2, 1, 0, 0, 0]);
});

test('«جرّب القطعة في أوضتك»: the piece, the shopper\'s photo, its place, and the picture before and after — then in the cart; the photo stays for the next piece', async ({ page }) => {
  mock.imagine.cfg = { ...SELL, ...SHOP_OPEN };
  await page.goto('/imagine.html'); await page.locator('[data-st-start="piece"]').first().click();
  await expect(page.getByRole('dialog', { name: 'جرّب القطعة في أوضتك' })).toBeVisible(); await expect(page.locator('.ptile').first()).toBeVisible();
  await page.fill('#spFind', 'كنبه بامبو'); await expect(page.locator('.ptile')).toHaveCount(1); // written with a ه: found
  await page.locator('[data-sp-pid="173671"]').click(); await expect(page.locator('.v-photo')).toBeVisible();
  await expect(page.locator('#spNext')).toBeDisabled(); await expect(page.locator('.v-photo')).toContainText('مابتتحفظش عندنا');
  await page.locator('[data-sp-photo]').first().setInputFiles(await photoOf(page, 900, 1600)); // a phone held upright: cut to 3 × 4
  await expect(page.locator('.v-place #spPiece')).toBeVisible();
  const at = () => page.locator('#spPiece').evaluate((e) => [parseFloat(e.style.left), parseFloat(e.style.top), parseFloat(e.style.width)]);
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))); // the step slides in: measured where it stops
  const from = await at(), b = await page.locator('#spCanvas').boundingBox(); expect(b.height / b.width).toBeCloseTo(4 / 3, 1);
  const p = await page.locator('#spPiece').boundingBox(); await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2); await page.mouse.down(); await page.mouse.move(p.x + p.width / 2 - b.width * 0.2, p.y + p.height / 2 + b.height * 0.1, { steps: 4 }); await page.mouse.up();
  const to = await at(); expect(Math.abs(from[0] - to[0] - 20)).toBeLessThan(1.5); expect(Math.abs(to[1] - from[1] - 10)).toBeLessThan(1.5);
  await page.locator('[data-sp-scale="4"]').click(); expect((await at())[2]).toBe(to[2] + 4);
  mock.imagine.shopSlow = 1200; await page.locator('#spNext').click(); await expect(page.locator('#spBusy')).toBeVisible();
  await expect(page.locator('#spBa input')).toBeVisible({ timeout: 15000 });
  const call = mock.imagine.shopCalls[0]; expect(mock.imagine.shopCalls.map((c) => c.action)).toEqual(['imagine_shop']);
  expect(call.items).toEqual([173671]); expect(call.shape).toBe('tall'); expect(call.photo).toMatch(/^data:image\/jpeg;base64,/); expect(call.room).toBeUndefined();
  expect(call.spot).toEqual({ x: (await page.evaluate((x) => x, to[0])), y: to[1], w: to[2] + 4 });
  // the line between «قبل» and «بعد» follows the finger
  await page.locator('#spBa input').evaluate((e) => { e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true })); }); expect(await page.locator('#spBa').evaluate((e) => e.style.getPropertyValue('--x'))).toBe('20%');
  await page.locator('[data-sp-add]').click(); await expect(page.locator('.v-added')).toContainText('قطعة واحدة اتضافت'); await expect(page.locator('#cartBtn')).toContainText('١');
  await shutPopup(page); await page.reload(); await page.locator('[data-st-start="piece"]').first().click();
  await page.locator('[data-sp-pid="170494"]').click(); await expect(page.locator('.v-photo .sp-photo img')).toBeVisible(); // the same tab: the photo is still here
  expect(['try', 'made', 'cart_piece', 'studio'].map((k) => counted(k).length)).toEqual([2, 1, 1, 0]);
});

test('no photo at hand = a ready room; the week used up, the hour\'s limit and a refusal are each said, with the way on', async ({ page }) => {
  mock.imagine.cfg = { ...SELL, ...SHOP_OPEN, room_week: 1 };
  await page.goto('/imagine.html#imagine-piece'); await expect(page.locator('.sp')).toBeVisible(); expect(new URL(page.url()).hash).toBe(''); // a link to the popup opens it over the page
  await page.locator('[data-sp-pid="170494"]').click(); await page.locator('#spNoPhoto').click(); await page.locator('[data-sp-vroom="living"]').click();
  await page.locator('#spNext').click(); await expect(page.locator('.v-place')).toBeVisible(); await page.locator('#spNext').click();
  await expect(page.locator('#spBa img')).toHaveCount(1); await expect(page.locator('#spBa input')).toHaveCount(0); // no photo of the shopper's: nothing to compare
  expect(mock.imagine.shopCalls[0].room).toBe('living'); expect(mock.imagine.shopCalls[0].photo).toBeUndefined();
  await page.locator('#spMove').click(); await page.locator('[data-sp-scale="4"]').click(); await page.locator('#spNext').click();
  await expect(page.locator('.sp-side .callout')).toContainText('صور الأسبوع ده خلصت');
  await shutPopup(page); await page.goto('/imagine.html'); await page.evaluate(() => { location.hash = 'imagine-piece'; });
  await expect(page.locator('.sp')).toBeVisible();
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
  test(`mobile first ${w}×${h}: no sideways scroll on the home, a look and the popup; taps of 44px on phones`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const hash of ['', '#look-' + BOHO, '#imagine-room']) {
      await page.goto('/imagine.html' + hash);
      await page.waitForTimeout(400); if (hash === '#imagine-room') await expect(page.locator('.sp')).toBeVisible();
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

// phase 8 (decision 15): «صورة حقيقية» of the whole room, on the popup's result — only while the team's weekly number is set
test('«صورة حقيقية» of the room: made from its own pieces with no photo and no sign-in; made inside the shopper\'s photo when there is one; the week used up is said', async ({ page }) => {
  mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, SHOP_OPEN, { room_week: 2 });
  await page.goto('/imagine.html'); await buildRoom(page);
  await page.locator('[data-sp-view="real"]').click(); await expect(page.locator('.sp-ask')).toContainText('شوف تصميمك صورة حقيقية');
  // this visitor had his own day's pictures: said, and the way to try stays (another day)
  mock.imagine.shopDay = true; await page.locator('#spReal').click(); await expect(page.locator('.v-result')).toContainText('وصلت لآخر عدد صور النهارده — جرّب بكرة'); mock.imagine.shopDay = false; mock.imagine.shopCalls = [];
  await page.locator('#spReal').click(); await expect(page.locator('#spBa img')).toBeVisible(); await expect(page.locator('#spDown')).toBeVisible();
  const call = mock.imagine.shopCalls[0];
  expect(call.action).toBe('imagine_shop'); expect(call.room).toBe('living'); expect(call.items.length).toBeGreaterThan(0); expect(call.items.length).toBeLessThanOrEqual(5);
  expect(call.size).toEqual({ L: 6, W: 5 }); expect(call.photo).toBeUndefined(); expect(call.style).toBe('boho');
  // the design changed: the picture belongs to the one before it
  await page.locator('[data-sp-ck]').last().click(); await expect(page.locator('.sp-ask')).toBeVisible();
  await page.locator('.sp-where [data-sp-photo]').setInputFiles(await photoOf(page, 1600, 1200)); await expect(page.locator('.sp-thumb')).toBeVisible();
  await page.locator('#spReal').click(); await expect(page.locator('#spBa input')).toBeVisible();
  expect(mock.imagine.shopCalls[1].photo).toMatch(/^data:image\/jpeg/); expect(mock.imagine.shopCalls[1].shape).toBe('wide'); expect(mock.imagine.shopCalls[1].room).toBe('living');
  await page.locator('#spReal').click(); await expect(page.locator('.v-result')).toContainText('صور الأسبوع ده خلصت');
});
// decision 37: the free tool (Cloudflare) has a share of the day — used up, every shopper's picture stops until it is back, and that is what is said
test('the free tool\'s day is used up: said as the day (not the week) while a picture is asked for and when the page is opened after; the next day it is open again', async ({ page }) => {
  mock.imgTools = { linked: ['cloudflare'], low: [] }; mock.imagine.cfg = { ...SELL, ...SHOP_FREE }; mock.imagine.shopLow = true;
  await page.goto('/imagine.html#imagine-piece'); await page.locator('[data-sp-pid="170494"]').click(); await page.locator('#spNoPhoto').click(); await page.locator('[data-sp-vroom="living"]').click();
  await page.locator('#spNext').click(); await expect(page.locator('.v-place')).toBeVisible(); await page.locator('#spNext').click();
  await expect(page.locator('.sp-side .callout')).toHaveText('صور النهارده خلصت — جرّب بكرة.'); expect(mock.imagine.shopUsed).toBe(0); // the week's place came back
  await expect(page.locator('#spReal')).toHaveCount(0); await expect(page.locator('.sp-side #spToRoom')).toBeVisible(); // not «جرّب تاني»: the same answer until tomorrow
  // the same window: the steps of a photo are closed with the day's words
  await page.locator('#spBack').click(); await expect(page.locator('.v-place')).toBeVisible(); await expect(page.locator('#spNext')).toBeDisabled(); await page.locator('#spBack').click(); await expect(page.locator('.v-photo .empty b')).toHaveText('صور النهارده خلصت'); await expect(page.locator('.v-photo .empty p')).toContainText('كل يوم، وبترجع بكرة'); await expect(page.locator('.v-photo .empty')).not.toContainText('الأسبوع');
  // opened again the same day: the button is not promised, the link to it says why, and «ابني أوضتك» works without the picture
  await shutPopup(page); await page.goto('/imagine.html'); await expect(page.locator('[data-st-start="room"]').first()).toBeVisible(); await expect(page.locator('[data-st-start="piece"]')).toHaveCount(0);
  await page.evaluate(() => { location.hash = 'imagine-piece'; }); await expect(page.locator('.v-pick .empty b')).toHaveText('صور النهارده خلصت'); expect(mock.imagine.shopCalls).toHaveLength(1);
  await page.locator('#spToRoom').click(); await expect(page.locator('.v-room')).toBeVisible();
  // the next day
  mock.imgTools.low = []; mock.imagine.shopLow = false; await shutPopup(page); await page.reload(); await expect(page.locator('[data-st-start="piece"]').first()).toBeVisible();
});
test('the day used up while a room\'s picture is asked for, in English too; the pieces and the cart stay', async ({ page }) => {
  mock.imgTools = { linked: ['cloudflare'], low: [] }; mock.imagine.cfg = { ...SELL, ...SHOP_FREE }; mock.imagine.shopLow = true;
  await page.goto('/imagine.html'); await buildRoom(page); await page.locator('[data-sp-view="real"]').click(); await page.locator('#spReal').click();
  await expect(page.locator('.sp-ask .callout')).toHaveText('صور النهارده خلصت — جرّب بكرة.'); await expect(page.locator('#spReal')).toHaveCount(0); await expect(page.locator('[data-sp-add]')).toBeEnabled();
  await shutPopup(page); await page.evaluate(() => localStorage.setItem('imagine-v1', JSON.stringify({ lang: 'en', cart: [], favs: [], replaced: {} }))); await page.goto('about:blank'); await page.goto('/imagine.html#imagine-piece'); await expect(page.locator('.v-pick .empty b')).toHaveText('Today’s photos are used up'); await expect(page.locator('.v-pick .empty p')).toContainText('back tomorrow');
});
// … and its model takes four photos at a time: the design's main pieces are the ones in the picture, and the shopper is told how many
test('a design with more pieces than the picture takes: how many of them are in it is said; a picture with all of them says nothing', async ({ page }) => {
  mock.imgTools = { linked: ['cloudflare'], low: [] }; mock.imagine.cfg = { ...SELL, ...SHOP_FREE };
  await page.goto('/imagine.html'); await buildRoom(page); await expect(page.locator('[data-sp-ck]:checked')).toHaveCount(5);
  await page.locator('[data-sp-view="real"]').click(); await page.locator('#spReal').click(); await expect(page.locator('#spBa img')).toBeVisible();
  await expect(page.locator('#spSome')).toHaveText('الصورة فيها أهم ٤ قطع من ٥ في تصميمك.');
  // four pieces: all of them are in it
  await page.locator('[data-sp-ck]').last().click(); await expect(page.locator('.sp-ask')).toBeVisible(); await page.locator('#spReal').click(); await expect(page.locator('#spBa img')).toBeVisible(); await expect(page.locator('#spSome')).toHaveCount(0);
  // inside his own photo the photo is one of the four
  await page.locator('[data-sp-ck]').last().click(); await expect(page.locator('.sp-ask')).toBeVisible(); await page.locator('.sp-where [data-sp-photo]').setInputFiles(await photoOf(page, 1600, 1200)); await expect(page.locator('.sp-thumb')).toBeVisible();
  await page.locator('#spReal').click(); await expect(page.locator('#spBa input')).toBeVisible(); await expect(page.locator('#spSome')).toHaveText('الصورة فيها أهم ٣ قطع من ٥ في تصميمك.');
  expect(mock.imagine.shopCalls.map((c) => [c.items.length, !!c.photo])).toEqual([[5, false], [4, false], [5, true]]);
});
test('a picture still being made when the popup is closed: a word says it is ready and opens it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, SHOP_OPEN); mock.imagine.shopSlow = 2500;
  await page.goto('/imagine.html'); await buildRoom(page);
  await page.locator('[data-sp-view="real"]').click();
  const btn = page.locator('#spReal'); expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await btn.click(); await expect(page.locator('#spBusy')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('#toast')).toContainText('بنكمّل صورتك');
  await expect(page.locator('#toast')).toContainText('صورتك جاهزة', { timeout: 15000 }); await page.locator('#toast [data-sp-open]').click();
  await expect(page.locator('#spBa img')).toBeVisible();
  expect(mock.imagine.shopCalls.map((c) => c.action)).toEqual(['imagine_shop']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
test('the photo is cut to the shape the shoppers\' tool draws in (OpenAI: 3 × 2), so «قبل» and «بعد» lie on each other', async ({ page }) => {
  mock.imagine.cfg = { ...SHOP_OPEN, shop_ai: { tool: 'openai', model: 'gpt-image-2' } };
  await page.goto('/imagine.html#imagine-piece'); await page.locator('[data-sp-pid="173671"]').click(); await page.locator('[data-sp-photo]').first().setInputFiles(await photoOf(page, 1600, 1200)); await expect(page.locator('.v-place #spPiece')).toBeVisible();
  const b = await page.locator('#spCanvas').boundingBox(); expect(b.width / b.height).toBeCloseTo(1.5, 1); await page.locator('#spNext').click(); await expect(page.locator('#spBa input')).toBeVisible();
  const c = mock.imagine.shopCalls[0]; expect(c.shape).toBe('wide'); const size = await page.evaluate((u) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth / i.naturalHeight); i.src = u; }), c.photo); expect(size).toBeCloseTo(1.5, 2);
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
