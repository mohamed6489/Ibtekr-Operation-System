import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';

// «تخيّل مع ابتكر» — the customer's page (docs/superpowers/plans/2026-12-23-imagine.md, phase 2) on the mock's `imagine` function
// (imagine-mock.mjs): room first, then style and colours, the budget last, the looks best fit first, a look with its numbered pieces and
// their links to the site; the anonymous counts; the page off; the request limit; and the eight screen sizes with no overflow and 44px taps.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002';

test('the journey: room → style → colours → budget → the looks best fit first → a look with its pieces and their links; the counts carry names only', async ({ page }) => {
  await page.goto('/imagine.html');
  await expect(page.getByRole('heading', { name: 'تخيّل مع ابتكر' })).toBeVisible();
  // fashion is «soon»
  await page.locator('[data-im-fashion]').click();
  await expect(page.locator('[data-im-soon]')).toBeVisible();
  await page.locator('[data-im-start]').click();

  await expect(page.getByRole('heading', { name: 'أنهي غرفة بتفكر فيها؟' })).toBeVisible();
  await expect(page.locator('[data-im-next]')).toBeDisabled();
  await page.locator('[data-im-room="living"]').click();
  await expect(page.locator('[data-im-room="living"]')).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-im-next]').click();

  await expect(page.getByRole('heading', { name: 'إيه الطابع اللي بتحبه؟' })).toBeVisible();
  await page.locator('[data-im-style="boho"]').click();
  await page.locator('[data-im-next]').click();
  await expect(page.getByRole('heading', { name: 'أنهي ألوان بترتاحلها؟' })).toBeVisible();
  await page.locator('[data-im-color="warm"]').click();
  await page.locator('[data-im-next]').click();

  await expect(page.getByRole('heading', { name: 'ميزانيتك قد إيه؟' })).toBeVisible(); // the budget is the last question
  await page.locator('[data-im-budget="value"]').click();
  await expect(page.locator('[data-im-next]')).toHaveText(/اعرض التصميمات/);
  await page.locator('[data-im-next]').click();

  await expect(page.getByRole('heading', { name: 'اخترنا لك' })).toBeVisible();
  const cards = page.locator('[data-im-look]');
  await expect(cards).toHaveCount(2); // the draft never shows; the look whose only piece left the site neither
  await expect(cards.nth(0)).toHaveAttribute('data-im-look', BOHO);
  await expect(cards.nth(0)).toContainText('١٠٠٪');
  await expect(cards.nth(1)).toHaveAttribute('data-im-look', MODERN);
  const q = mock.imagine.calls.find((c) => c.action === 'looks').q;
  expect(q).toEqual({ room: 'living', styles: ['boho'], colors: ['warm'], budget: 'value' });

  await cards.nth(0).locator('h3 a').click();
  await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
  await expect(page.locator('[data-im-dot]')).toHaveCount(4);
  await expect(page.locator('[data-im-item]')).toHaveCount(4);
  await expect(page.locator('[data-im-item]').first()).toContainText('كنبة بامبو عسلي'); // the Arabic name
  const link = page.locator('[data-im-product="173671"]');
  await expect(link).toHaveAttribute('href', 'https://ibtekr.club/product/p-173671/');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await expect(page.locator('.im-note')).toContainText('مولّدة بالذكاء الاصطناعي');
  await page.locator('[data-im-dot="132414"]').click();
  await expect(page.locator('[data-im-item="132414"]')).toHaveClass(/hl/);
  await page.evaluate(() => { document.querySelector('[data-im-product="173671"]').addEventListener('click', (e) => e.preventDefault(), { once: true }); });
  await link.click();

  // back to the list, then the other look: its out-of-stock piece says «نفد»
  await page.locator('[data-im-backlist]').click();
  await page.locator(`[data-im-look="${MODERN}"] h3 a`).click();
  await expect(page.locator('[data-im-item="165226"]')).toContainText('نفد');

  await expect.poll(() => mock.imagine.counts).toEqual(expect.arrayContaining([
    ['open', ''], ['room', 'living'], ['style', 'boho'], ['color', 'warm'], ['budget', 'value'], ['look', BOHO.replace(/-/g, '')], ['product', '173671']]));
  // nothing typed ever leaves the page as a count
  for (const [, key] of mock.imagine.counts) expect(key).toMatch(/^[a-z0-9_-]*$/);
});

test('a shared look link opens on its own (the room from the link), and an unknown one goes back to the list', async ({ page }) => {
  await page.goto('/imagine.html#look/living/' + BOHO);
  await expect(page.getByRole('heading', { name: 'صالة بوهو دافية' })).toBeVisible();
  await page.goto('/imagine.html#look/living/0e0a0000-0000-4000-8000-0000000000ff');
  await expect(page.getByRole('heading', { name: 'اخترنا لك' })).toBeVisible();
});

test('the page off: «تخيّل جاي قريب» and a link to the shop, nothing else answers', async ({ page }) => {
  mock.imagine.on = false;
  await page.goto('/imagine.html#q/room');
  await expect(page.getByRole('heading', { name: 'تخيّل جاي قريب' })).toBeVisible();
  await expect(page.locator('a[href="https://ibtekr.club/shop/"]')).toBeVisible();
  expect(mock.imagine.counts).toEqual([]);
});

test('over the request limit: the page says so and «جرّب تاني» tries again', async ({ page }) => {
  mock.imagine.busy = true;
  await page.goto('/imagine.html');
  await expect(page.getByRole('alert')).toContainText('في طلبات كتير');
  mock.imagine.busy = false;
  await page.getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(page.getByRole('heading', { name: 'تخيّل مع ابتكر' })).toBeVisible();
});

test('a room with no looks says so and offers to change the answers', async ({ page }) => {
  await page.goto('/imagine.html#q/room');
  await page.locator('[data-im-room="kids"]').click();
  for (let i = 0; i < 4; i++) await page.locator('[data-im-next]').click();
  await expect(page.getByText('لسه مفيش تصميمات للغرفة دي.')).toBeVisible();
});

// the eight sizes: no horizontal overflow on any screen of the journey; on the phone every tap target is 44px or more
for (const w of [360, 390, 768, 1024, 1280, 1366, 1440, 1600]) {
  test(`sizes: ${w}px — no overflow, and 44px taps on the phone`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 860 });
    const screens = ['', '#q/room', '#q/styles', '#q/colors', '#q/budget', '#results', '#look/living/' + BOHO];
    await page.goto('/imagine.html');
    await expect(page.locator('[data-im-start]')).toBeVisible();
    for (const s of screens) {
      if (s === '#q/room') { await page.evaluate(() => { location.hash = 'q/room'; }); await page.locator('[data-im-room="living"]').click(); continue; }
      await page.evaluate((h) => { location.hash = h; }, s.slice(1));
      await page.waitForTimeout(80);
      if (s === '#results') await expect(page.locator('[data-im-look]').first()).toBeVisible();
      if (s.startsWith('#look')) await expect(page.locator('[data-im-item]').first()).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, 'overflow on ' + (s || 'start')).toBeLessThanOrEqual(0);
      if (w <= 767) {
        const small = await page.evaluate(() => [...document.querySelectorAll('#imagine button, #imagine a')].filter((el) => {
          const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44);
        }).map((el) => (el.getAttribute('data-im-dot') ? 'dot' : el.textContent.trim().slice(0, 30)) + ' ' + Math.round(el.getBoundingClientRect().width) + '×' + Math.round(el.getBoundingClientRect().height)));
        expect(small, 'small taps on ' + (s || 'start')).toEqual([]);
      }
    }
  });
}
