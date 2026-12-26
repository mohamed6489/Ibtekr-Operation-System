import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup, MORE_2B, seed2b } from './tour-walk.mjs';

// Safwat 26 Dec (docs/superpowers/plans/2026-12-23-ui-rhythm.md decision 8): «تمام» — words from the cell's start, amounts and counts at
// its end, statuses / chips centred. js/pages/table-align.js marks each column `data-al` and app.css aligns it on the computer.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

const cols = (page, sel) => page.locator(sel).first().evaluate((t) => {
  const hr = t.tHead.rows[0]; const r = [...t.tBodies[0].rows].find((x) => x.cells.length === hr.cells.length);
  return [...hr.cells].map((th, i) => ({ head: th.textContent.trim(), al: th.getAttribute('data-al') || '', cell: r ? r.cells[i].getAttribute('data-al') || '' : '', align: r ? getComputedStyle(r.cells[i]).textAlign : '' }));
});

test('subscriptions: names start, money ends, head and cells agree', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await page.getByRole('tab', { name: /^الاشتراكات/ }).click();
  await expect(page.locator('.subs-tbl')).toBeVisible();
  await expect.poll(async () => (await cols(page, '.subs-tbl')).some((c) => c.al)).toBe(true);
  const c = await cols(page, '.subs-tbl');
  for (const x of c) { expect(x.al, x.head).toBe(x.cell); if (x.al === 'n') expect(['end', 'left']).toContain(x.align); if (x.al === 't') expect(['start', 'right']).toContain(x.align); }
  expect(c.some((x) => x.al === 'n')).toBe(true);
  expect(c.some((x) => x.al === 't')).toBe(true);
});

test('on the phone the cards are untouched', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await page.getByRole('tab', { name: /^الاشتراكات/ }).click();
  const t = page.locator('.subs-tbl'); await expect(t).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const a = await t.evaluate((x) => { const r = x.tBodies[0].rows[0]; return [...r.cells].map((c) => getComputedStyle(c).textAlign); });
  expect(a.every((v) => v !== 'end' && v !== 'left')).toBe(true);
});
