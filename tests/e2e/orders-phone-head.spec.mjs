import { test, expect } from '@playwright/test';
import { LIVE, setup, signIn, MORE_2B, seed2b } from './tour-walk.mjs';
import { openPage } from './ui-audit.mjs';

// Item 10 (Instinct's review, Safwat 26 Dec — docs/superpowers/plans/2026-12-26-instinct-items.md): on a phone the orders head is three
// lines — the title and the sync; the search field always open beside «فلتر» and the sort; the period and «الملفات» — and the field
// still searches. A wider screen keeps it under the head behind «بحث».
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

test('a phone: the search field sits in the head, open, and finds an order; a wider screen puts it back', async ({ page }) => {
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await openPage(page, 'orders'); await page.waitForTimeout(800);
  const box = (sel) => page.evaluate((s) => { const r = document.getElementById('orders').shadowRoot.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
  expect(await page.evaluate(() => document.getElementById('orders').shadowRoot.getElementById('qrow').parentNode.classList.contains('ph'))).toBe(true);
  const q = await box('.ph .sq'); const f = await box('#fbtn'); const per = await box('#perb'); const qb = await box('#qbtn');
  expect(q.w).toBeGreaterThan(120); expect(qb.w).toBe(0);
  expect(Math.abs((q.y + q.h / 2) - (f.y + f.h / 2))).toBeLessThan(6); // the field and «فلتر» on one line
  expect(per.y).toBeGreaterThan(f.y + f.h - 1); // the period under them
  const n0 = await page.locator('#orders #list .card').count();
  await page.locator('#orders #oq').fill('181668'); await page.waitForTimeout(500);
  const n1 = await page.locator('#orders #list .card').count();
  expect(n1).toBeGreaterThan(0); expect(n1).toBeLessThanOrEqual(n0);
  await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById('orders').shadowRoot.getElementById('qrow').parentNode.classList.contains('ph'))).toBe(false);
  expect(mock.unhandled).toEqual([]);
});
