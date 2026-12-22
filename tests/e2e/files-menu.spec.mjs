import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// «الملفات» on every page (Safwat 22 Dec — docs/superpowers/plans/2026-11-16-data-page.md decision 7): «استيراد من Excel / CSV / Google Sheets»
// and «قالب الاستيراد (Excel)» crashed from every page's menu — the settings' api still named `modesOf`, a helper the data page's rebuild
// had removed — while «الإعدادات › البيانات» itself, the only place tested, kept working. Here: from each page the menu opens both, on the
// sheets of that page, and an import from a page's own menu is written and shows there. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const modal = (page) => page.locator('.modal').last();
const IMPORT = 'استيراد من Excel / CSV / Google Sheets'; const TEMPLATE = 'قالب الاستيراد (Excel)';

// the page (its place in the side menu, or its address) · its «الملفات» button · the sheet the import opens on
const PAGES = [
  ['orders', '#orders', '#orders #actbtn', 'orderEdit'],
  ['vendors', '#makers', '#vendors [data-actions]', 'vendors'],
  ['accounts', null, '#main [data-actions]', 'expenses'],
  ['inventory', '#inventory', '#pg-inventory [data-actions]', 'stock'],
  ['cs', '#cs-customers', '#pg-cs [data-actions]', 'customers'],
  ['tickets', '#tickets', '#tickets [data-actions]', 'tickets'],
  ['reports', '#reports', '#reports [data-actions]', 'vendors'],
];
const openPage = async (page, key, hash) => { if (hash) await page.evaluate((x) => { location.hash = x; }, hash); else await page.locator('.sidebar .nav-item[data-page="' + key + '"]').click(); };
for (const [key, hash, button, sheet] of PAGES) {
  test('«الملفات» on «' + key + '»: the import and its template open, on the page\'s own sheets', async ({ page }) => {
    await signIn(page);
    await openPage(page, key, hash);
    const files = page.locator(button).first();
    await expect(files).toBeVisible();
    // the page's sheets that write, as its menu offers them (the orders' menu names them itself)
    const ids = await files.evaluate((el) => el.dataset.actions || '');
    const sheets = await page.evaluate((x) => (x ? x.split(',') : window.IBDataActions.PAGES.orders).map((id) => window.IBData.group(id)).filter((g) => g && g.apply).map((g) => [g.id, g.label]), ids);
    expect(sheets.map(([id]) => id)).toContain(sheet);
    // the import: the wizard on its first step, with the page's sheets to pick from
    await files.click(); await page.getByRole('menuitem', { name: IMPORT }).click();
    await expect(modal(page)).toHaveAttribute('data-import-wizard', sheet);
    await expect(modal(page).locator('[data-dx-drop]')).toBeVisible();
    await expect(modal(page).locator('#x-sheet')).toHaveCount(sheets.length > 1 ? 1 : 0);
    if (sheets.length > 1) { // another sheet of the page: the wizard opens again on it
      const other = sheets.find(([id]) => id !== sheet);
      await modal(page).locator('#x-sheet').click();
      const opts = page.locator('[role=listbox] [role=option]'); // the popup's own list (the orders page keeps hidden selects of its own)
      await expect(opts).toHaveText(sheets.map(([, l]) => l));
      await opts.filter({ hasText: other[1] }).last().click();
      await expect(modal(page)).toHaveAttribute('data-import-wizard', other[0]);
    }
    await modal(page).getByRole('button', { name: 'إلغاء', exact: true }).click();
    await expect(page.locator('.modal')).toHaveCount(0);
    // the template: its columns, and the Excel file
    await files.click(); await page.getByRole('menuitem', { name: TEMPLATE }).click();
    await expect(modal(page)).toHaveAttribute('data-template', sheet);
    expect(await modal(page).locator('table.dx-cols tbody tr').count()).toBeGreaterThan(1);
    const [dl] = await Promise.all([page.waitForEvent('download'), modal(page).locator('[data-tpl-go]').click()]);
    expect(dl.suggestedFilename()).toMatch(new RegExp('^ibtekr-' + sheet + '-(data|template)-\\d{4}-\\d{2}-\\d{2}\\.xlsx$'));
  });
}

test('an import from «الحسابات»\'s own menu: the rows are reviewed, written through the page\'s adapter, and show on the page', async ({ page }) => {
  await signIn(page);
  await openPage(page, 'accounts', null);
  await page.locator('#main [data-actions]').click(); await page.getByRole('menuitem', { name: IMPORT }).click();
  const wz = modal(page);
  await wz.locator('.dx-paste summary').click();
  await wz.locator('#imp-paste').fill(['التاريخ\tالمبلغ (ج.م)\tالنوع\tالتفاصيل', cairoDay() + '\t437\tالمصاريف\tكراتين شحن'].join('\n'));
  await wz.getByRole('button', { name: 'التالي', exact: true }).click();
  await wz.getByRole('button', { name: 'التالي: المراجعة' }).click();
  await expect(wz.locator('[data-dx-show="new"] b')).toHaveText('1');
  await wz.locator('[data-imp-go]').click();
  await expect(wz.locator('.dx-stat.success b')).toHaveText('1');
  await expect.poll(() => mock.accWrites.filter((w) => w.table === 'acc_expenses' && w.op === 'insert').map((w) => Number(w.amount))).toEqual([437]);
  await wz.locator('.btn-text', { hasText: 'إغلاق' }).click(); // (its × has the same name)
  await expect(page.locator('.modal')).toHaveCount(0);
  await page.locator('#main [role=tab]', { hasText: 'المصروفات' }).first().click();
  await expect(page.locator('#main')).toContainText('437');
});
