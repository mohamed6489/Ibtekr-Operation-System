import { expect, test } from '@playwright/test';
import { DEV_PW, installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';
import { openDrawer } from './orders-ui.mjs';

// SF-035 · block 29: the «الموقع الجديد» badge on a store order's card and the answers line under the item name in the
// drawer, photographed at three widths. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
test.skip(LIVE, 'the mocked Supabase only');
const SIZES = [[1440, 900], [820, 1180], [390, 844]];

test('35.7 · a store order shows its badge and its answers at three widths', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    const mock = await installSupabaseMock(page);
    const at = cairoDay(-2) + 'T10:00:00Z';
    const one = mock.orders.find((o) => o.id === 180686) || mock.orders[0];
    mock.orders.push({
      ...one,
      id: 160001,
      number: '160001',
      customer_name: 'سلمى محمود',
      status: 'جاري التنفيذ',
      woo_status: 'processing',
      origin: 'store',
      total: 2650,
      placed_at: at,
      created_at: at,
      updated_at: at,
    });
    const line = mock.orderItems.find((i) => i.order_id === 180686) || mock.orderItems[0];
    mock.orderItems.push({
      ...line,
      id: 1600011,
      order_id: 160001,
      sub_order_id: null,
      name: 'لمبة',
      qty: 1,
      total: 2650,
      removed: false,
      answers: [{ field: 'name', label: 'اكتب اسمك', value: 'سلمى' }, {
        field: 'size',
        label: 'المقاس',
        value: { length: 100, width: 150 },
      }],
    });
    await page.goto('/');
    await page.fill('#lg-id', ADMIN);
    await page.fill('#lg-pw', DEV_PW);
    await page.getByRole('button', { name: 'دخول', exact: true }).click();
    await expect(page.locator('#root')).toBeVisible();
    await page.evaluate(() => {
      location.hash = 'orders';
    });
    const card = page.locator('#orders #list .card[data-o="160001"]');
    await expect(card).toBeVisible();
    await expect(card.locator('[data-newshop]')).toHaveText('الموقع الجديد');
    await page.screenshot({ path: '/downloads/sf035-list-' + w + '.png' });
    await openDrawer(page, '160001');
    await expect(page.locator('#orders .pt .el-ans').first()).toContainText('اكتب اسمك: سلمى');
    await page.screenshot({ path: '/downloads/sf035-card-' + w + '.png' });
    expect(errors).toEqual([]);
  }
});
