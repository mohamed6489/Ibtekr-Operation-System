import { test, expect } from '@playwright/test';
import { LIVE, setup, signIn, MORE_2B, seed2b } from './tour-walk.mjs';
import { openPage } from './ui-audit.mjs';

// Instinct's order drawer (docs/superpowers/plans/2026-12-26-order-drawer.md): «تفاصيل الأوردر» is a side drawer of rows, its record
// from order_events (never a note's text), with no sideways scroll at any size; and the card head is one line at 1280.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
const R = (page, fn, arg) => page.evaluate(([f, a]) => new Function('R', 'a', 'return (' + f + ')(R, a)')(document.getElementById('orders').shadowRoot, a), [String(fn), arg]);

for (const [w, h] of [[1280, 900], [820, 1180], [390, 844]]) {
  test(`${w}px: the drawer — rows in order, the record by name and kind, no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
    await openPage(page, 'orders'); await page.waitForTimeout(600);
    await page.evaluate(() => window.OrdersApp.details('181668'));
    const dlg = page.locator('#orders #cdlg.odr'); await expect(dlg).toBeVisible();
    const rows = await R(page, (r) => [...r.querySelectorAll('#cdlg .cb > .orow, #cdlg .cb .omakers > .orow')].map((x) => x.className.split(' ')[1]));
    expect(rows.slice(0, 2)).toEqual(['ocust', 'ost']);
    expect(rows.slice(-3)).toEqual(['oship', 'onotes', 'olog']);
    await expect(dlg.locator('[data-orow="cust"]')).toHaveAttribute('aria-expanded', 'false');
    await expect(dlg.locator('[data-orow="ship"]')).toContainText('لسه ما اتشحنتش');
    const log = dlg.locator('[data-dlog]');
    await expect(log).toContainText('حالة المنتج بقت «قيد التنفيذ»');
    await expect(log).toContainText('التأكيد بقى «غير مؤكد»');
    await expect(log).toContainText('تعليق خدمة العملاء اتعدّل');
    await expect(log).not.toContainText('secret'); // a note's text never comes back
    await expect(log).toContainText('الموقع');
    await expect(log).toContainText('الأوردر اتعمل على الموقع');
    const box = await dlg.boundingBox();
    if (w < 720) expect(Math.round(box.width)).toBe(w); else expect(Math.round(box.width)).toBe(520);
    expect(Math.round(box.height)).toBe(h);
    expect(await R(page, (r) => [...r.querySelectorAll('#cdlg *')].filter((x) => x.scrollWidth - x.clientWidth > 1 && getComputedStyle(x).overflowX !== 'visible' && !x.matches('textarea,select,input')).map((x) => x.className).slice(0, 3))).toEqual([]);
    await dlg.locator('[data-orow="cust"]').click();
    await expect(dlg.locator('.ocust .orow-b')).toBeVisible();
    expect(mock.unhandled).toEqual([]);
  });
}

test('1280px: the order card head is one line', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await openPage(page, 'orders'); await page.waitForTimeout(600);
  const lines = await R(page, (r) => { const oh = r.querySelector('.card[data-o] .oh'); return new Set([...oh.children].filter((k) => k.offsetWidth).map((k) => Math.round(k.getBoundingClientRect().bottom))).size; });
  expect(lines).toBe(1);
  expect(mock.unhandled).toEqual([]);
});
