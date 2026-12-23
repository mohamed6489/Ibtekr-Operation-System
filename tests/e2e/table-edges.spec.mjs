import { test, expect } from '@playwright/test';
import { LIVE, signIn, setup, MORE_2B, seed2b } from './tour-walk.mjs';

// Safwat 24 Dec (docs/superpowers/plans/2026-12-23-ui-rhythm.md decision 5): «في كل الجداول في السيستم دايما لو فيه 3 نقط في اخر عمود ف
// العمود ده يبقي ثابت … اول عمود و اخر عمود اللي فيه ال 3 نقط دول دايما ثابتين — و لو الجدول فيه سكرول عرفني بشادو ايفيكت بسيط».
// js/pages/table-edges.js: the ⋮ column pinned at the table's end, the first column (with the one after the checkbox) at its start, and
// the box's data-xs — "s" / "e" — the soft shadow on the side that still has more, at the pinned columns' inner edge.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

const open = async (page, width) => {
  await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ reducedMotion: 'reduce' }); // the shadow without its fade (read at once)
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  await page.getByRole('tab', { name: /^الاشتراكات/ }).click();
  const box = page.locator('main.content .scroll-x:has(.subs-tbl)'); await expect(box).toBeVisible();
  return { mock, box };
};
const state = (box) => box.evaluate((b) => {
  const t = b.querySelector('table'); const hr = t.tHead.rows[0]; const n = hr.cells.length;
  const at = (i) => Math.round(hr.cells[i].getBoundingClientRect().left);
  return {
    xs: b.getAttribute('data-xs'), so: b.style.getPropertyValue('--xs-so'), eo: b.style.getPropertyValue('--xs-eo'),
    pos: [getComputedStyle(hr.cells[0]).position, getComputedStyle(hr.cells[1]).position, getComputedStyle(hr.cells[n - 1]).position, getComputedStyle(t.tBodies[0].rows[0].cells[n - 1]).position],
    first: at(1), last: at(n - 1), widths: Math.round(hr.cells[0].getBoundingClientRect().width + hr.cells[1].getBoundingClientRect().width), lastW: Math.round(hr.cells[n - 1].getBoundingClientRect().width),
    start: getComputedStyle(b, '::before').opacity, end: getComputedStyle(b, '::after').opacity, max: b.scrollWidth - b.clientWidth,
  };
});

test('a table wider than its box: the checkbox and the first column stay at its start, ⋮ at its end, a shadow where more is', async ({ page }) => {
  const { mock, box } = await open(page, 1100);
  await expect.poll(async () => (await state(box)).xs).toBe('e'); // at its start: more at the end only
  let s = await state(box);
  expect(s.max).toBeGreaterThan(40);
  expect(s.pos).toEqual(['sticky', 'sticky', 'sticky', 'sticky']);
  expect(Math.abs(parseFloat(s.so) - s.widths)).toBeLessThanOrEqual(1); // the start shadow at the pinned columns' inner edge
  expect(Math.abs(parseFloat(s.eo) - s.lastW)).toBeLessThanOrEqual(1); // the end shadow at ⋮'s inner edge
  expect([s.start, s.end]).toEqual(['0', '1']);
  const { first, last } = s;
  // slid half way: more on both sides, both shadows; the first column and ⋮ never moved
  await box.evaluate((b) => { b.scrollLeft = -Math.round((b.scrollWidth - b.clientWidth) / 2); });
  await expect.poll(async () => (await state(box)).xs).toBe('s e');
  s = await state(box); expect([s.start, s.end]).toEqual(['1', '1']); expect(s.first).toBe(first); expect(s.last).toBe(last);
  // at its end: more at the start only
  await box.evaluate((b) => { b.scrollLeft = -(b.scrollWidth - b.clientWidth); });
  await expect.poll(async () => (await state(box)).xs).toBe('s');
  s = await state(box); expect([s.start, s.end]).toEqual(['1', '0']); expect(s.first).toBe(first);
  expect(mock.unhandled).toEqual([]);
});

test('a table that fits its box: ⋮ is still pinned, no shadow at all', async ({ page }) => {
  const { mock, box } = await open(page, 1920);
  await expect.poll(async () => (await state(box)).max).toBeLessThanOrEqual(1);
  const s = await state(box);
  expect(s.xs).toBeNull(); expect(s.pos[2]).toBe('sticky');
  expect(mock.unhandled).toEqual([]);
});

// the live check 24 Dec (decision 6): an open ⋮ menu is above the pinned ⋮ cells of the rows under it — its last item takes the click
// (the next rows' cells, at the same level and later, covered it: «… intercepts pointer events»)
test('an open ⋮ menu stays over the pinned ⋮ cells of the rows under it', async ({ page }) => {
  const { box } = await open(page, 1100);
  await box.locator('tbody tr').first().locator('[aria-haspopup="menu"]').click();
  const items = page.locator('.menu[role=menu] [role=menuitem]'); await expect(items.first()).toBeVisible();
  // every item, at its two ends and its middle, is the top element there
  const covered = await page.evaluate(() => [...document.querySelectorAll('.menu[role=menu] [role=menuitem]')].flatMap((el) => {
    const r = el.getBoundingClientRect(); return [r.left + 6, r.left + r.width / 2, r.right - 6].map((x) => { const top = document.elementFromPoint(x, r.top + r.height / 2); return top && el.contains(top) ? null : el.textContent.trim() + ' @' + Math.round(x); });
  }).filter(Boolean));
  expect(covered).toEqual([]);
  await page.keyboard.press('Escape');
});
