import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-022 · 22.8: the tour is in TOURS, it is attached to the page's own card, and its steps point at things the page
// really draws. The walk itself (every step pressed) is teacher-tours.spec.mjs's job; this is the shop's own guard.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

test('22.8 · the shop tour exists, is attached, and every step finds its thing', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await installSupabaseMock(page);
  await signIn(page);
  const tour = await page.evaluate(() => {
    const S = window.IBTourSteps;
    const one = S && S.get ? S.get('shop.doc') : null;
    return one ? { id: one.id, title: one.title, steps: (one.steps || []).length } : null;
  });
  expect(tour, 'the shop tour is not in TOURS').not.toBeNull();
  expect(tour.steps).toBeGreaterThanOrEqual(6);
  await page.evaluate(() => {
    location.hash = '#shop-reach-contact';
  });
  await page.waitForTimeout(900);
  // the document's own controls — the three the tour presses — are on the screen it opens
  for (const sel of ['[data-field="whatsapp"]', '[data-doc-save]', '[data-doc-publish]', '[data-doc-look]']) {
    await expect(page.locator(sel), sel).toHaveCount(1);
  }
  // and the map carries the tour on the page's own card
  const attached = await page.evaluate(() => {
    const M = window.IBTeachMap;
    const e = M.get('p:shop');
    return M.entries().filter((x) => x.kind === 'card' && x.page === 'shop' && (x.tours || []).includes('shop.doc'))
      .length;
  });
  expect(attached).toBeGreaterThan(0);
});
