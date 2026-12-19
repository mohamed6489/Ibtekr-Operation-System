import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// a search, a filter and the columns in every «التفاصيل» popup (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-details-tools.md):
// «اي تفاصيل تقرير مختصر يبقا في البوباب فلتر و بحث و تحكم في ظهور الاعمدة». Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });
async function open(page, hash) {
  mock = await installSupabaseMock(page, {});
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}
const item = (page, id) => page.locator('main:not([hidden]) [data-sr-zone] [data-sr-item="' + id + '"]');
const rows = (sheet) => sheet.locator('.dt-table tbody tr:not(.dt-total)');
const firstCol = (sheet) => rows(sheet).evaluateAll((l) => l.map((r) => r.cells[0].textContent.trim()));
const heads = (sheet) => sheet.locator('.dt-table thead th').evaluateAll((l) => l.filter((x) => !x.hidden).map((x) => x.textContent.trim()));

test('a short report\'s details: «ابحث في التفاصيل» · «فلتر» · «الأعمدة» · «مسح الفلاتر»; the row\'s click stays; the columns kept for the member', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'makers'); await expect(item(page, 'مبتكرين نشطين')).toBeVisible();
  await item(page, 'مبتكرين نشطين').locator('.kpi-details').click();
  const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible();
  const tools = sheet.locator('[data-dt-tools]'); await expect(tools).toBeVisible();
  const all = await firstCol(sheet); expect(all.length).toBeGreaterThan(1);
  await expect(tools.locator('[data-dt-clear]')).toBeHidden();
  // the search: one maker's name
  await tools.locator('[data-dt-q]').fill(all[1]);
  await expect.poll(() => firstCol(sheet)).toEqual([all[1]]); await expect(sheet.locator('[data-dt-line]')).toHaveText('1 من ' + all.length + ' صفوف');
  await expect(tools.locator('[data-dt-clear]')).toBeVisible();
  await tools.locator('[data-dt-q]').fill('مفيش حد بالاسم ده'); await expect(sheet.locator('[data-dt-empty]')).toBeVisible();
  await tools.locator('[data-dt-clear]').click(); await expect.poll(() => firstCol(sheet)).toEqual(all); await expect(tools.locator('[data-dt-q]')).toHaveValue('');
  // the columns: hide «النسبة» — kept for the member, the popup opened again shows it so
  expect(await heads(sheet)).toContain('النسبة');
  await tools.locator('[data-dt-cols]').click();
  const form = page.locator('.modal', { hasText: 'أعمدة الجدول' }); await expect(form).toBeVisible();
  await form.getByRole('switch', { name: 'النسبة' }).click(); await form.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => heads(sheet)).not.toContain('النسبة');
  await expect.poll(() => (mock.prefs.find((p) => p.user_id === ADMIN_ID && p.key === 'table.cols') || {}).data).toMatchObject({ 'dt:مبتكرين نشطين': { hidden: ['النسبة'] } }); // the card's own name
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim')).toHaveCount(0);
  await item(page, 'مبتكرين نشطين').locator('.kpi-details').click(); await expect(sheet).toBeVisible();
  await expect.poll(() => heads(sheet)).not.toContain('النسبة');
  // Safwat 19 Dec: the maker's name opens his file
  await rows(sheet).first().locator('[data-am-name]').click(); await expect(page.locator('.scrim.sr-side')).toHaveCount(0);
});

test('Safwat 19 Dec — «المبتكرين النشطين»: each cell opens its own thing; «مؤكد جديد» products; totals of the open orders', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'makers'); await expect(item(page, 'مبتكرين نشطين')).toBeVisible();
  await item(page, 'مبتكرين نشطين').locator('.kpi-details').click();
  const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible();
  expect(await heads(sheet)).toEqual(['المبتكر', 'النسبة', 'أوردرات مفتوحة', 'منتجات «مؤكد جديد»', 'قابل للتأخير', 'إجمالي الأوردرات', 'نسبة ابتكر']);
  // the open-orders number opens his products (a photo each) over the list
  const btn = sheet.locator('[data-am-open]').first(); const n = Number(await btn.textContent()); expect(n).toBeGreaterThan(0);
  await btn.click(); const pop = page.locator('.modal[data-mlines="open"]'); await expect(pop).toBeVisible();
  await expect(pop.locator('tbody tr').first().locator('.vlo-prod')).toBeVisible(); await expect(sheet).toBeVisible();
  await pop.locator('.btn-text', { hasText: 'إغلاق' }).click();
  await sheet.locator('[data-am-new]').first().click(); await expect(page.locator('.modal[data-mlines="new"]')).toBeVisible();
  await page.locator('.modal[data-mlines="new"] .btn-text', { hasText: 'إغلاق' }).click();
  await sheet.locator('[data-am-late]').first().click(); await expect(page.locator('.modal[data-vlate="all"]')).toBeVisible();
  await page.locator('.modal[data-vlate="all"] .btn-text', { hasText: 'إغلاق' }).click();
  // Safwat 19 Dec («فلتر المبتكرين مش جايب غير النسبة»): the number columns get a «من / لحد» tab too
  await sheet.locator('[data-dt-filter]').click();
  const tabs = page.locator('[data-fm-tab]');
  await expect(tabs.filter({ hasText: 'إجمالي الأوردرات' })).toHaveCount(1);
  await expect(tabs.filter({ hasText: 'قابل للتأخير' })).toHaveCount(1);
  await tabs.filter({ hasText: 'إجمالي الأوردرات' }).click();
  await page.locator('[data-fm-span$=":0"]:visible').first().fill('1');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/dt-numfilter.png' });
  await page.locator('[data-fm-apply]:visible').first().click();
  await expect(sheet.locator('[data-dt-filter]')).toContainText('فلتر (1)');
});

// the filter and the total on any details popup: a column whose values repeat filters, the amounts add up again, «مشاركة» takes what shows
test('the filter: a pick of a repeating column keeps its rows; the total adds up the rows left (a percent left empty); «مشاركة» shares what is shown', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'dashboard');
  await page.evaluate(() => { window.__shared = null; window.IBShare = { open: (spec) => { window.__shared = spec; } };
    window.IBUI.DetailsModal({ title: 'مبيعات الفترة — 4', headers: ['المبتكر', 'القسم', 'الحالة', 'الأوردرات', 'النسبة', 'المبيعات'],
      rows: [['Art Craft', 'ديكور', 'مكتمل', 3, '40%', '1,000.00'], ['Bian eg', 'نسيج', 'مكتمل', 2, '35%', '2,500.50'], ['sala', 'ديكور', 'ملغي', 1, '40%', '300.00'], ['Glody', 'ديكور', 'مكتمل', 4, '45%', '700.00']],
      total: ['الإجمالي', '', '', 10, '40%', '4,500.50'] }, { label: 'مبيعات الفترة' }); });
  const sheet = page.locator('.modal[data-details]'); await expect(sheet).toBeVisible();
  const tools = sheet.locator('[data-dt-tools]');
  // Safwat 19 Dec: the kit's own «فلتر» — one button, the columns as tabs, ticks and «اعرض N صف»
  await tools.locator('[data-dt-filter]').click(); const box = page.locator('[data-fm-tab]').first().locator('xpath=ancestor::*[.//*[@data-fm-apply]][1]'); await expect(box).toBeVisible();
  await expect(box.locator('[data-fm-tab]')).toHaveCount(5); // القسم · الحالة · النسبة, then the numbers «من / لحد»: الأوردرات · المبيعات (not the maker — a name a row)
  await box.locator('[data-fm="1:ديكور"]').click(); await expect(box.locator('[data-fm-apply]')).toHaveText('اعرض 3 صف'); await box.locator('[data-fm-apply]').click();
  await expect(tools.locator('[data-dt-filter]')).toContainText('فلتر (1)');
  await expect.poll(() => firstCol(sheet)).toEqual(['Art Craft', 'sala', 'Glody']); await expect(sheet.locator('[data-dt-line]')).toHaveText('3 من 4 صفوف');
  const total = () => sheet.locator('.dt-table tr.dt-total td').evaluateAll((l) => l.filter((x) => !x.hidden).map((x) => x.textContent.trim()));
  await expect.poll(total).toEqual(['الإجمالي', '', '', '8', '', '2,000.00']);
  await tools.locator('[data-dt-q]').fill('SALA'); await expect.poll(() => firstCol(sheet)).toEqual(['sala']); // the search inside the filter's rows, any case
  await tools.locator('[data-dt-q]').fill('');
  await sheet.getByRole('button', { name: 'مشاركة' }).click();
  await expect.poll(() => page.evaluate(() => window.__shared && window.__shared.rows.map((r) => r[0]))).toEqual(['Art Craft', 'sala', 'Glody']);
  expect(await page.evaluate(() => window.__shared.total)).toEqual(['الإجمالي', '', '', '8', '', '2,000.00']);
  await tools.locator('[data-dt-clear]').click(); await expect.poll(() => firstCol(sheet)).toEqual(['Art Craft', 'Bian eg', 'sala', 'Glody']);
  await expect.poll(total).toEqual(['الإجمالي', '', '', '10', '40%', '4,500.50']); await expect(tools.locator('[data-dt-filter]')).toContainText('فلتر');
});

// Safwat 19 Dec (confirmed-word decision 7): the makers with «مؤكد جديد» products as a short report, the dues «منذ البداية», and the same
// products in the maker's chat panel — «ابعت في الشات» puts their list in the reply box (nothing is sent by itself)
test('Safwat 19 Dec — «مؤكد جديد» makers card, dues from the start, and the maker chat panel sends the list to the reply box', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'makers'); await expect(item(page, 'عندهم منتجات «مؤكد جديد» — الآن')).toBeVisible();
  await expect(item(page, 'إجمالي مستحقات المبتكرين — منذ البداية')).toBeVisible();
  await item(page, 'عندهم منتجات «مؤكد جديد» — الآن').locator('.kpi-details').click();
  const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible();
  expect(await heads(sheet)).toEqual(['المبتكر', 'منتجات «مؤكد جديد»', 'في أوردرات', 'القيمة', 'أقدمها']);
  await sheet.locator('[data-nw-open]').first().click();
  const pop = page.locator('.modal[data-mlines="new"]'); await expect(pop).toBeVisible();
  await expect(pop.locator('tbody tr')).not.toHaveCount(0); await expect(pop.locator('[data-mlines-send]')).toHaveCount(0); // no chat here
  await pop.locator('.btn-text', { hasText: 'إغلاق' }).click(); await page.keyboard.press('Escape');
  // the maker's chat: his panel shows the products and sends their list to the reply box
  const vid = await page.evaluate(() => (window.IBVendors.store.all().find((v) => window.IBMakerLines.of(v.id, 'new').length) || {}).id);
  expect(vid).toBeTruthy();
  const name = await page.evaluate((id) => window.IBVendors.store.get(id).name, vid);
  mock.cs.conversations.push({ id: 'c0000000-0000-4000-8000-0000000002f9', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: vid, handle: null, external_id: null, status: 'مستنية ردنا', assignee: null, outcome: null, tags: [], last_in_at: new Date().toISOString(), last_out_at: null, waiting_since: new Date().toISOString(), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  await page.evaluate(async () => { await window.IBCS.load(); location.hash = 'cs-inbox'; });
  const P = page.locator('#pg-cs');
  await P.locator('.seg-b', { hasText: 'المبتكرين' }).click();
  await P.locator('.cs-list .cv').filter({ hasText: name }).first().click();
  const row = P.locator('[data-new-conf]'); await expect(row).toBeVisible();
  await row.click(); const pop2 = page.locator('.modal[data-mlines="new"]'); await expect(pop2.locator('[data-mlines-send]')).toBeVisible();
  await pop2.locator('[data-mlines-send]').click(); await expect(pop2).toHaveCount(0);
  await expect(P.locator('textarea').first()).toHaveValue(/مؤكد جديد/);
});

// Safwat 19 Dec (docs/superpowers/plans/2026-12-19-share-chat.md): an orders report is organized and as wide as its table; «مشاركة»
// opens the maker's chat in the system with the file uploaded and its link waiting in the box (the member presses «إرسال»)
test('Safwat 19 Dec — orders report: the numbers on top, sized to its table; «مشاركة» → «واتساب من السيستم» → the maker\'s chat with the file\'s link', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'makers'); await expect(item(page, 'مبتكرين نشطين')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state && window.IBCS.state() === 'ready');
  await item(page, 'مبتكرين نشطين').locator('.kpi-details').click();
  const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible();
  await sheet.locator('[data-am-open]').first().click();
  const pop = page.locator('.modal.ord-rep[data-mlines="open"]'); await expect(pop).toBeVisible();
  await expect(pop.locator('[data-ord-kpis] .ord-kpi')).not.toHaveCount(0);
  await expect(pop.locator('[data-ord-kpis]')).toContainText('الأوردرات');
  const box = await pop.boundingBox(); expect(box.width).toBeLessThanOrEqual(1100); expect(box.x).toBeGreaterThanOrEqual(0);
  if (process.env.SHOT) await pop.screenshot({ path: process.env.SHOT + '/ord-rep.png' });
  await pop.locator('[data-share]').click();
  const sh = page.locator('.modal[data-share-modal]'); await expect(sh).toBeVisible();
  await expect(sh.locator('[data-sh-via="chat"]')).toHaveAttribute('aria-checked', 'true'); // the system's chat is the WhatsApp choice
  await expect(sh.locator('[data-sh-via="whatsapp"]')).toHaveCount(0);
  await expect(sh.locator('[data-sh-who="target"]')).toHaveAttribute('aria-checked', 'true'); // the maker the report is about
  await sh.locator('[data-sh-type="excel"]').click();
  if (process.env.SHOT) await sh.screenshot({ path: process.env.SHOT + '/share-chat.png' });
  await sh.locator('[data-sh-go]').click();
  const chat = page.locator('.modal[data-chat-popup]'); await expect(chat).toBeVisible({ timeout: 15000 });
  await expect(sh).toHaveCount(0);
  const ta = chat.locator('textarea').first();
  await expect(ta).toHaveValue(/📎 .+\.xlsx/); await expect(ta).toHaveValue(/\/object\/sign\/cs-media\/.+\/share\//); await expect(ta).toHaveValue(/7 أيام/);
  await expect.poll(() => mock.csMedia.size).toBeGreaterThan(0);
  if (process.env.SHOT) await chat.screenshot({ path: process.env.SHOT + '/share-chat-open.png' });
});
