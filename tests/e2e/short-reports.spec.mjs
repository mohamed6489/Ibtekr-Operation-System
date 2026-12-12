import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «التقارير المختصرة» (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-short-reports.md): «انا عايز دايما التقارير المختصرة تظهر في اول
// الصفحة في منطقة اسمها التقارير المختصرة و في المنطقة دي اقدر انظم التقارير و احركها بالماوس اغير ترتيبها احطها في صف واحد او صفين او
// تلاتة بس خلي العادي صف واحد و بحد اقصي اربع تقرير مختصرة و لما ادوس عليه تفتحلي تفاصيل العنصر في بواب جانبي و لو زادو عن اربعة في
// الصف ينزلو صف تاني». One zone at the top of every page that has cards: four in a row, the rest wrap; arranged by the mouse or the
// keyboard, kept for the member (user_prefs «short.reports»); a click opens the details in a side sheet. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const RID = (n) => 'fa000000-0000-4000-8000-' + String(n).padStart(12, '0');
const SPEC = (element, type, states) => ({ parts: [{ element, type, states, items: [] }] });
const REP = (n, x) => ({ id: RID(900 + n), shape: 'table', scope: 'me', role_id: null, home: 'reports:orders', send: null, last_sent: null, created_by: ADMIN_ID, created_at: '2026-11-20T08:00:00Z', updated_at: '2026-11-20T08:00:00Z', ...x });
const REPS = [REP(1, { name: 'أوردرات معلّقة', shape: 'number', spec: SPEC('orders', 'status', ['معلّق']) }),
  REP(2, { name: 'الأوردرات حسب الحالة', shape: 'chart', spec: SPEC('orders', 'status', ['جاري التنفيذ', 'معلّق', 'مكتمل', 'ملغي']) }),
  REP(3, { name: 'جدول المتأخر', shape: 'table', spec: SPEC('orders', 'delay', ['late', 'risk']) })];
const SALES = ['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل', 'إجمالي الفترة'];
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'asserts on the mocked Supabase'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });
async function open(page, hash, opts, before) {
  mock = await installSupabaseMock(page, opts || {}); if (before) before(mock);
  await page.addInitScript(() => { window.__srDraws = 0; document.addEventListener('ib:accounts', () => { window.__srDraws += 1; }); });
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
  await settled(page);
}
// the tab is drawn again as each of its reads lands (ib:accounts — the period's sales, its orders …): act once they stopped, or a drag
// holds a card the next drawing replaced (its box reads null)
async function settled(page) {
  await expect(zone(page)).toBeVisible(); let last = -1; await expect.poll(async () => { const n = await page.evaluate(() => window.__srDraws); const same = n === last; last = n; return same; }, { intervals: [400] }).toBe(true);
}
const zone = (page) => page.locator('main:not([hidden]) [data-sr-zone]');
const item = (page, id) => zone(page).locator('[data-sr-item="' + id + '"]');
// the reports as they show: by their place (the grid's `order`), a row's first one marked «*»
const shown = (page) => zone(page).evaluate((z) => [...z.querySelectorAll('[data-sr-item]')].filter((e) => e.offsetParent).sort((a, b) => a.style.order - b.style.order).map((e) => e.dataset.srItem + (e.hasAttribute('data-sr-start') ? '*' : '')));
const pref = (key) => (mock.prefs.find((p) => p.user_id === ADMIN_ID && p.key === key) || {}).data;
const box = async (loc) => { const b = await loc.boundingBox(); return { x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.x + b.width), w: Math.round(b.width), h: Math.round(b.height) }; };
async function drag(page, from, to, where) {
  await expect(from).toBeVisible(); const a = await from.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 12, a.y + a.height / 2 - 8, { steps: 3 }); // past the few pixels a click may move: the drag is on
  if (!to) return () => page.mouse.up();
  const b = await to.boundingBox(); // read now: the line for a row of its own shows only while a card is dragged
  const x = where === 'before' ? b.x + b.width - 16 : where === 'after' ? b.x + 16 : b.x + b.width / 2; // RTL: the right half is «before»
  await page.mouse.move(x, b.y + b.height / 2, { steps: 8 }); return () => page.mouse.up();
}
// a box once it stands still (the side sheet slides in)
const still = async (loc) => { let last = null; await expect.poll(async () => { const b = await loc.boundingBox(); const k = b ? [b.x, b.y, b.width, b.height].map(Math.round).join() : ''; const same = k === last; last = k; return same; }).toBe(true); return loc.boundingBox(); };

test('the zone: named «التقارير المختصرة» at the top of the tab, four in a row and the fifth on the next, the page\'s own row kept whole inside it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'sales'); const z = zone(page); await expect(z).toBeVisible();
  await expect(z.locator('.sr-title')).toHaveText('التقارير المختصرة'); await expect(z.locator('[data-sr-n]')).toHaveText('(7)'); await expect(z).toHaveAttribute('data-sr-zone', 'accounts:sales');
  expect(await shown(page)).toEqual(['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي*', 'فشل', 'إجمالي الفترة']); // nothing is hidden: seven are two rows
  await expect(z).toHaveAttribute('data-sr-rows', '2');
  // the top of the tab (under the period's bar): the tables are under it
  expect(await page.locator('#panel').evaluate((p) => [...p.children].map((c) => (c.hasAttribute('data-sr-zone') ? 'ZONE' : c.classList.contains('toolbar') ? 'bar' : c.classList.contains('source') ? 'src' : 'block')))).toEqual(['ZONE', 'block', 'block', 'src']);
  await expect(z.locator('.sales-cards [data-sr-item]')).toHaveCount(7); // the page's own row, whole (its cards are still its children)
  // four across: the first four on one line, the fifth under the first
  const b = []; for (const id of SALES) b.push(await box(item(page, id)));
  expect(new Set(b.slice(0, 4).map((x) => x.y)).size).toBe(1); expect(new Set(b.slice(4).map((x) => x.y)).size).toBe(1); expect(b[4].y).toBeGreaterThan(b[0].y + b[0].h - 1);
  expect(Math.abs(b[4].r - b[0].r)).toBeLessThanOrEqual(1); expect(new Set(b.map((x) => x.w)).size).toBe(1); // RTL: a row starts at the right; the cards are one width
  expect(b[0].x).toBeGreaterThan(b[1].x); expect(b[1].x).toBeGreaterThan(b[2].x); expect(b[2].x).toBeGreaterThan(b[3].x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // every page that has cards has it — and a page with none has no empty zone
  await page.evaluate(() => { location.hash = 'hr-overview'; }); await expect(zone(page)).toHaveAttribute('data-sr-zone', 'hr:overview'); await expect(zone(page).locator('[data-sr-n]')).toHaveText('(8)');
  await expect(zone(page).locator('[data-hr-today] [data-sr-item]')).toHaveCount(4); await expect(zone(page).locator('[data-hr-month] [data-sr-item]')).toHaveCount(4); // two rows of the page in one zone
  await page.evaluate(() => { location.hash = 'inventory-now'; }); await expect(page.locator('#pg-inventory .panel')).toBeVisible(); await expect(page.locator('#pg-inventory [data-sr-zone]')).toHaveCount(0);
});

test('arranged by the mouse: a card dropped before another one, then on a row of its own — kept for me (user_prefs «short.reports») and after a reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'sales'); await expect(item(page, 'إجمالي الفترة')).toBeVisible();
  await expect(zone(page).locator('[data-sr-hint]')).toBeVisible(); await expect(zone(page).locator('[data-sr-new]')).toBeHidden();
  let up = await drag(page, item(page, 'إجمالي الفترة'), item(page, 'مكتملة'), 'before');
  await expect(item(page, 'إجمالي الفترة')).toHaveClass(/sr-drag/); await expect(zone(page).locator('[data-sr-mark]')).toBeVisible(); await expect(zone(page).locator('[data-sr-new]')).toBeVisible();
  await up(); await expect(item(page, 'إجمالي الفترة')).not.toHaveClass(/sr-drag/);
  expect(await shown(page)).toEqual(['إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع*', 'ملغي', 'فشل']);
  await expect.poll(() => pref('short.reports')).toEqual({ 'accounts:sales': { order: ['إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل'], rows: [] } });
  await expect(page.locator('.scrim')).toHaveCount(0); // the drop is no click: no details open
  await expect(zone(page).locator('.sr-live')).toHaveText('«إجمالي الفترة» — الصف 1 من 2، المكان 1');
  // a row of its own: the dashed line under the rows
  up = await drag(page, item(page, 'مكتملة'), zone(page).locator('[data-sr-new]')); await expect(zone(page).locator('[data-sr-new]')).toHaveClass(/on/); await up();
  expect(await shown(page)).toEqual(['إجمالي الفترة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع*', 'ملغي', 'فشل', 'مكتملة*']);
  await expect(zone(page)).toHaveAttribute('data-sr-rows', '3'); await expect(zone(page).locator('[data-sr-new]')).toBeHidden();
  await expect.poll(() => pref('short.reports')['accounts:sales'].rows).toEqual([['إجمالي الفترة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)'], ['مرتجع', 'ملغي', 'فشل'], ['مكتملة']]);
  const first = await box(item(page, 'إجمالي الفترة')); const alone = await box(item(page, 'مكتملة')); expect(Math.abs(alone.r - first.r)).toBeLessThanOrEqual(1); expect(alone.w).toBe(first.w); // its row starts at the right, one cell wide
  // three rows are the most by hand: the line is not offered to a card that is alone on the third
  up = await drag(page, item(page, 'مكتملة'), null); await expect(item(page, 'مكتملة')).toHaveClass(/sr-drag/); await expect(zone(page).locator('[data-sr-new]')).toBeHidden(); await up();
  expect((await shown(page)).slice(-1)).toEqual(['مكتملة*']); // dropped on nothing: it stays
  // the page drawn again (another tab and back) and a reload: the same arrangement
  await page.evaluate(() => { location.hash = 'expenses'; }); await expect(zone(page)).toHaveAttribute('data-sr-zone', 'accounts:expenses');
  await page.evaluate(() => { location.hash = 'sales'; }); await expect(zone(page)).toHaveAttribute('data-sr-zone', 'accounts:sales');
  const kept = await shown(page); expect(kept.slice(0, 1)).toEqual(['إجمالي الفترة']); expect(kept.filter((x) => x.endsWith('*')).length).toBe(2);
  await page.reload(); await expect(page.locator('#root')).toBeVisible(); await expect(zone(page)).toHaveAttribute('data-sr-zone', 'accounts:sales');
  await expect.poll(() => shown(page)).toEqual(kept);
});

test('arranged by the keyboard: the card\'s grip — right and left along the sequence, up and down a row; said aloud', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'hr-overview'); await expect(item(page, 'حاضرين دلوقتي')).toBeVisible();
  const grip = zone(page).locator('[data-sr-grip="حاضرين دلوقتي"]'); await expect(grip).toHaveAttribute('aria-label', /رتّب «حاضرين دلوقتي»/);
  await grip.focus(); await page.keyboard.press('ArrowLeft'); // RTL: left = later
  expect((await shown(page)).slice(0, 2)).toEqual(['أنهوا الدوام', 'حاضرين دلوقتي']); await expect(grip).toBeFocused();
  await expect(zone(page).locator('.sr-live')).toHaveText('«حاضرين دلوقتي» — الصف 1 من 2، المكان 2');
  await page.keyboard.press('ArrowRight'); expect((await shown(page)).slice(0, 2)).toEqual(['حاضرين دلوقتي', 'أنهوا الدوام']);
  await page.keyboard.press('ArrowDown'); // the row under it is full: a trade with the card under it
  expect(await shown(page)).toEqual(['ساعات الشهر', 'أنهوا الدوام', 'إجازة / غياب', 'طلبات مستنية', 'حاضرين دلوقتي*', 'وقت إضافي الشهر', 'طلبات الشهر', 'أيام إجازة الشهر']);
  await page.keyboard.press('ArrowDown'); // under the last row: a row of its own
  await expect(zone(page)).toHaveAttribute('data-sr-rows', '3'); expect((await shown(page)).slice(-1)).toEqual(['حاضرين دلوقتي*']);
  await page.keyboard.press('ArrowDown'); await expect(zone(page)).toHaveAttribute('data-sr-rows', '3'); // never a fourth
  await expect.poll(() => pref('short.reports')['hr:overview'].rows.map((r) => r.length)).toEqual([4, 3, 1]);
});

test('a click on a report opens its details in a side sheet — the card itself and its own «التفاصيل»; a card with none is no button', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'sales'); await expect(item(page, 'مكتملة')).toBeVisible();
  await expect(item(page, 'مكتملة')).toHaveClass(/sr-open/);
  await item(page, 'مكتملة').locator('.t-h3').click(); // the number itself, not the link
  const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible(); await expect(sheet).toHaveAttribute('role', 'dialog'); await expect(sheet).toHaveAttribute('aria-modal', 'true');
  const b = await still(sheet); expect(Math.round(b.y)).toBe(0); expect(Math.round(b.height)).toBe(1000); expect(Math.round(b.width)).toBe(720); expect(Math.round(b.x + b.width)).toBe(1440); // the screen's side, its whole height
  await expect(sheet.locator('.modal-h')).toContainText('مكتملة'); await expect(sheet.getByRole('button', { name: 'إغلاق', exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim')).toHaveCount(0);
  await item(page, 'مرتجع').locator('.kpi-details').click(); await expect(page.locator('.scrim.sr-side > .modal[data-details]')).toBeVisible(); // its own link: the same sheet
  await page.locator('.scrim.sr-side .modal-h').getByRole('button', { name: 'إغلاق' }).click(); await expect(page.locator('.scrim')).toHaveCount(0);
  // a popup opened from elsewhere stays in the middle
  await page.evaluate(() => { location.hash = 'cs-overview'; }); await expect(zone(page)).toHaveAttribute('data-sr-zone', 'cs:overview');
  await expect(item(page, 'رسايل واردة')).not.toHaveClass(/sr-open/); await item(page, 'رسايل واردة').locator('.t-h3').click(); await expect(page.locator('.scrim')).toHaveCount(0); // no details behind it: nothing opens
  await page.locator('[data-pn-custom="cs:overview"]').click(); await expect(page.locator('.scrim:not(.sr-side) > .modal', { hasText: 'تخصيص التقارير' })).toBeVisible();
});

test('a saved report put on a page as a number or a chart is a short report: in the zone, its details in the side sheet; its table stays in the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'reports', { reports: REPS }); const z = zone(page); await expect(z).toHaveAttribute('data-sr-zone', 'reports:orders');
  await expect(item(page, 'rep:' + RID(902))).toBeVisible();
  await expect.poll(() => shown(page)).toEqual(['إجمالي الأوردرات', 'مكتملة', 'متوسط قيمة الأوردر', 'أوردرات تحتاج تدخّل', 'أوردرات ملغية*', 'أوردرات مرتجعة', 'rep:' + RID(901), 'rep:' + RID(902)]);
  await expect(z.locator('[data-sr-grid] > .chart-card')).toHaveCount(1); await expect(z.locator('[data-sr-grid] > .chart-card')).toContainText('الأوردرات حسب الحالة');
  const num = await box(item(page, 'أوردرات ملغية')); const ch = await box(item(page, 'rep:' + RID(902))); expect(ch.w).toBe(num.w); expect(ch.y).toBe(num.y); // one cell like the cards
  // the page's own charts and the saved table are not in the zone
  await expect(page.locator('#rpanel > .charts .chart-card')).toHaveCount(4); await expect(z.locator('[data-rep="' + RID(903) + '"]')).toHaveCount(0); await expect(page.locator('#rpanel [data-rep="' + RID(903) + '"]')).toBeVisible();
  expect(await page.locator('#rpanel').evaluate((p) => p.firstElementChild.hasAttribute('data-sr-zone'))).toBe(true);
  // the chart: a click anywhere on it → the report's own popup, in the side sheet
  await z.locator('[data-sr-grid] > .chart-card .chart-head').click();
  const sheet = page.locator('.scrim.sr-side > .modal.rq-modal'); await expect(sheet).toBeVisible(); await expect(sheet.locator('.modal-h')).toContainText('الأوردرات حسب الحالة');
  await page.keyboard.press('Escape'); await expect(page.locator('.scrim')).toHaveCount(0);
  await item(page, 'rep:' + RID(901)).locator('.t-h3').click(); await expect(page.locator('.scrim.sr-side > .modal.rq-modal')).toBeVisible(); await page.keyboard.press('Escape');
  // it moves like any card
  const up = await drag(page, item(page, 'rep:' + RID(902)), item(page, 'إجمالي الأوردرات'), 'before'); await up();
  expect((await shown(page)).slice(0, 2)).toEqual(['rep:' + RID(902), 'إجمالي الأوردرات']); await expect(page.locator('.scrim')).toHaveCount(0);
});

test('the dashboard: its tiles and the reports I put on it in one zone over the cards; another member\'s dashboard shows the zone with nothing to arrange', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, null, { reports: REPS }, (m) => m.prefs.push({ user_id: ADMIN_ID, key: 'reports.placed', data: { dashboard: ['rep:' + RID(901), 'rep:' + RID(902), 'rep:' + RID(903)] } }));
  const z = zone(page); await expect(z).toHaveAttribute('data-sr-zone', 'dashboard'); await expect(item(page, 'rep:' + RID(902))).toBeVisible();
  // (polled: the dashboard draws itself again as its data lands)
  await expect.poll(() => shown(page)).toEqual(['المبيعات المكتملة', 'صافي الفترة', 'أوردرات مفتوحة', 'متأخرة / قابلة للتأخير', 'الحساب الفعلي*', 'rep:' + RID(901), 'rep:' + RID(902)]);
  await expect(z.locator('.dash-kpis .kpi')).toHaveCount(6); // the five tiles and the saved number, in the dashboard's own row
  // the zone, then the cards' grid, then the saved table
  expect(await page.locator('[data-dash-reports]').evaluate((r) => [...r.children].filter((c) => !c.hidden).map((c) => (c.hasAttribute('data-sr-zone') ? 'ZONE' : c.classList.contains('dash-grid') ? 'grid' : c.hasAttribute('data-rep') ? 'rep' : c.className)))).toEqual(['ZONE', 'grid', 'rep']);
  // «تخصيص التقارير» lists the reports I put here only — the tiles are the dashboard's own
  await page.getByRole('button', { name: 'تخصيص التقارير' }).click(); const m = page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير' });
  await expect(m.locator('[data-dash-reps] [data-pn-item]')).toHaveCount(3); await expect(m.locator('[data-pn-item="المبيعات المكتملة"]')).toHaveCount(0);
  // the order saved there keeps the tiles before the reports
  await m.getByRole('button', { name: 'حفظ', exact: true }).click(); await expect(m).toHaveCount(0);
  await expect.poll(() => (pref('panel.prefs') || {}).dashboard).toEqual({ order: ['المبيعات المكتملة', 'صافي الفترة', 'أوردرات مفتوحة', 'متأخرة / قابلة للتأخير', 'الحساب الفعلي', 'rep:' + RID(901), 'rep:' + RID(902), 'rep:' + RID(903)], hidden: [] });
  await expect.poll(async () => (await shown(page)).slice(0, 5)).toEqual(['المبيعات المكتملة', 'صافي الفترة', 'أوردرات مفتوحة', 'متأخرة / قابلة للتأخير', 'الحساب الفعلي*']);
  // a tile's details: the side sheet
  await item(page, 'أوردرات مفتوحة').locator('.t-h3').click(); await expect(page.locator('.scrim.sr-side > .modal[data-details]')).toBeVisible(); await page.keyboard.press('Escape');
  // another member's dashboard (the admin's «عرض كـ»): the same zone, his tiles, none of my reports, no grips
  await page.locator('#dash-viewas').click(); await page.getByRole('option').nth(1).click();
  await expect(page.locator('.dash-viewing')).toBeVisible(); await expect(zone(page)).toBeVisible(); await expect(zone(page).locator('[data-sr-grip]')).toHaveCount(0); await expect(zone(page).locator('[data-rep]')).toHaveCount(0);
  await expect(zone(page).locator('[data-sr-hint]')).toBeHidden();
});

test('«تخصيص التقارير» and the zone are one choice: a card hidden there leaves the zone, the order saved there is the zone\'s, «رجوع للافتراضي» clears the arrangement', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'sales'); await expect(item(page, 'مكتملة')).toBeVisible();
  let up = await drag(page, item(page, 'إجمالي الفترة'), item(page, 'مكتملة'), 'before'); await up();
  up = await drag(page, item(page, 'فشل'), zone(page).locator('[data-sr-new]')); await up();
  expect(await shown(page)).toEqual(['إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع*', 'ملغي', 'فشل*']);
  const m = page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير' });
  await page.locator('[data-pn-custom="accounts:sales"]').click(); await expect(m).toContainText('بتترتّب كمان بالسحب من مكانها في «التقارير المختصرة»');
  await m.locator('[data-pn-item="مرتجع"]').getByRole('switch').click(); // hide one
  // the list shows the cards as I arranged them in the zone
  expect((await m.locator('[data-pn-item]').evaluateAll((l) => l.map((x) => x.getAttribute('data-pn-item')))).slice(0, 7)).toEqual(['إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل']);
  for (let i = 0; i < 5; i += 1) await m.locator('[data-pn-item="ملغي"] [data-grip]').press('ArrowUp'); // «ملغي» to the top of the list (the list is drawn again after each step)
  expect((await m.locator('[data-pn-item]').evaluateAll((l) => l.map((x) => x.getAttribute('data-pn-item')))).slice(0, 2)).toEqual(['ملغي', 'إجمالي الفترة']);
  await m.getByRole('button', { name: 'حفظ', exact: true }).click(); await expect(m).toHaveCount(0);
  await expect(zone(page).locator('[data-sr-n]')).toHaveText('(6)'); await expect(item(page, 'مرتجع')).toHaveCount(0);
  // the popup's sequence, in the zone's own places and rows: «فشل» stays alone on its row, and the hidden one keeps its place for when it is shown again
  const now = await shown(page); expect(now).toEqual(['ملغي', 'إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)*', 'فشل*']);
  expect(pref('short.reports')['accounts:sales']).toEqual({ order: ['ملغي', 'إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'فشل'], rows: [['ملغي', 'إجمالي الفترة', 'مكتملة', 'تحت التنفيذ (دلوقتي)'], ['معلق (دلوقتي)', 'مرتجع'], ['فشل']] });
  // back to the default: the page's own order, the plain flow, nothing kept
  await page.locator('[data-pn-custom="accounts:sales"]').click(); await m.locator('[data-pn-reset]').click(); await expect(m).toHaveCount(0);
  await expect.poll(() => shown(page)).toEqual(['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي*', 'فشل', 'إجمالي الفترة']);
  await expect.poll(() => pref('short.reports')).toEqual({});
});

for (const [name, vp] of [['an upright tablet (820)', { width: 820, height: 1100 }], ['a phone (390)', { width: 390, height: 800 }]]) {
  test('the zone on ' + name + ': the cards keep the small screen\'s own shape, in my order; the details take the screen', async ({ page }) => {
    await page.setViewportSize(vp); const phone = vp.width < 768;
    await open(page, 'sales', {}, (m) => m.prefs.push({ user_id: ADMIN_ID, key: 'short.reports', data: { 'accounts:sales': { order: [], rows: [['إجمالي الفترة', 'مكتملة'], ['تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)'], ['مرتجع', 'ملغي', 'فشل']] } } }));
    const z = zone(page); await expect(z).toBeVisible(); await expect(z.locator('.sr-title')).toHaveText('التقارير المختصرة'); await expect(z.locator('[data-sr-hint]')).toBeHidden();
    expect((await shown(page))[0]).toBe('إجمالي الفترة'); // my order holds
    const first = await box(item(page, 'إجمالي الفترة')); const second = await box(item(page, 'مكتملة')); const third = await box(item(page, 'تحت التنفيذ (دلوقتي)'));
    expect(second.y).toBe(first.y); expect(third.y).toBe(first.y); // the rows I made are the wide screen's: here the cards flow (my second row would start at the third card)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true); // the page never scrolls sideways
    if (phone) { expect(await z.locator('[data-sr-grid]').evaluate((g) => g.scrollWidth > g.clientWidth && getComputedStyle(g).overflowX === 'auto')).toBe(true); expect(first.w).toBeGreaterThan(140); } // one sliding line
    else expect(await z.locator('[data-sr-grid]').evaluate((g) => g.scrollWidth <= g.clientWidth + 1)).toBe(true); // full rows
    const grip = z.locator('[data-sr-grip="مكتملة"]'); const gb = await grip.boundingBox(); const cb = await item(page, 'مكتملة').boundingBox();
    expect(gb.x).toBeGreaterThan(cb.x); expect(gb.x + gb.width).toBeLessThan(cb.x + cb.width); expect(gb.y).toBeGreaterThanOrEqual(cb.y); expect(gb.y - cb.y).toBeLessThan(8); // the grip sits in its own card's top
    await item(page, 'مكتملة').locator('.kpi-details').click(); const sheet = page.locator('.scrim.sr-side > .modal[data-details]'); await expect(sheet).toBeVisible();
    const sb = await still(sheet); expect(Math.round(sb.height)).toBe(vp.height); expect(Math.round(sb.width)).toBe(phone ? 390 : 720);
    await sheet.getByRole('button', { name: 'إغلاق', exact: true }).last().click(); await expect(page.locator('.scrim')).toHaveCount(0);
  });
}

test('nothing is added inside a page\'s card: the grips are the zone\'s own layer — a card that is a button itself (my profile\'s tiles) keeps its own click', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'profile'); const z = zone(page); await expect(z).toHaveAttribute('data-sr-zone', 'profile:overview'); await expect(z.locator('[data-sr-n]')).toHaveText('(10)');
  await expect(z.locator('[data-sr-grips] > [data-sr-grip]')).toHaveCount(10); await expect(z.locator('[data-sr-item] [data-sr-grip]')).toHaveCount(0); await expect(z).toHaveAttribute('data-sr-rows', '3');
  await expect(z.locator('[data-sr-grips]')).toHaveAttribute('role', 'group'); await expect(z.locator('[data-sr-grips]')).toHaveAttribute('aria-label', 'ترتيب التقارير المختصرة');
  // each grip sits on its own card's top, and shows when the pointer is on the card
  const gb = await z.locator('[data-sr-grip="مهامي"]').boundingBox(); const cb = await item(page, 'مهامي').boundingBox();
  expect(Math.abs((gb.x + gb.width / 2) - (cb.x + cb.width / 2))).toBeLessThanOrEqual(1); expect(Math.round(gb.y - cb.y)).toBe(2);
  await item(page, 'مهامي').hover(); await expect(z.locator('[data-sr-grip="مهامي"]')).toHaveClass(/on/); await expect(z.locator('[data-sr-grip="طلباتي"]')).not.toHaveClass(/on/);
  const up = await drag(page, item(page, 'طلباتي'), item(page, 'مهامي'), 'before'); await up();
  expect((await shown(page)).slice(0, 2)).toEqual(['طلباتي', 'مهامي']); await expect(page.locator('#pg-profile [role=tab][aria-selected=true]')).toContainText('نظرة عامة'); // the drop did not press it
  await item(page, 'مهامي').click(); await expect(page.locator('#pg-profile [role=tab][aria-selected=true]')).toContainText('مهامي'); // its own click
});
