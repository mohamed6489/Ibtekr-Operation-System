import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 1 Dec — phase 4 of his prompt (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4, 0195): the reports.
//   4.1 one definition for the smart report (sent at its time, with its own period) and the custom one (shown in its page, on the page's
//       period) — both from the same report;
//   4.2 the customers' element, its six filters under the same names in the report, the customers' table and a segment's conditions;
//   4.3 «مبيعات» in the accounts element — the accounts page's own numbers;
//   4.4 «+ تقرير مخصص» from a form or from the words, a number / a chart / a table, no period asked, in its element's tab;
//   4.5 who sees a report: the admin — the company, a team, himself; a role's manager — his team, himself; an employee — himself;
//   4.6 ONE «تخصيص التقارير» a page: the drag list (the cards and the reports together), «+ تقرير مخصص» and «إضافة تقرير موجود».
// Mock only (made-up members and customers).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACC = 'accounts.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001'; const OPS_ID = '00000000-0000-4000-8000-000000000002';
// the customers' filters, under the same names in the table, its «فلتر» and a segment (Safwat 2 Dec — his drawing: eleven of them)
const FILTERS = ['القنوات', 'تقييم العميل', 'الحالة', 'عدد الأوردرات', 'إجمالي الشراء', 'آخر أوردر', 'التقييم', 'تقييم الفريق', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد'];
const CUST = (type, states) => ({ element: 'customers', type, states, items: [] });
const RID = (n) => 'fa000000-0000-4000-8000-' + String(n).padStart(12, '0');
const SPEC = (element, type, states, more) => ({ parts: [{ element, type, states, items: [], ...(more || {}) }] });
const REP = (n, x) => ({ id: RID(900 + n), shape: 'table', scope: 'me', role_id: null, home: 'reports:orders', send: null, last_sent: null, created_by: ADMIN_ID, created_at: '2026-11-20T08:00:00Z', updated_at: '2026-11-20T08:00:00Z', ...x });
let mock = null; let pageErrors = [];
async function install(page, opts) {
  mock = await installSupabaseMock(page, opts || {});
  return mock;
}
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
  if (hash && /^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}
const R = (page) => page.locator('#reports');
const kpi = (page, label) => page.locator('#rpanel .kpi[aria-label="' + label + '"]');
const custom = (page, title) => page.locator('.modal[role=dialog]', { hasText: title || 'تخصيص التقارير — ' });
const form = (page) => page.locator('.modal[data-rep-modal]');
const pick = async (page, sel, name) => { await page.locator(sel).click(); await page.getByRole('option', { name, exact: true }).click(); };
const pickStates = async (page, id, ids) => { await page.locator('#' + id).click(); for (const s of ids) await page.locator('[data-mp-menu="' + id + '"] [data-mp-opt="' + s + '"]').click(); await page.locator('[data-mp-menu="' + id + '"] [data-mp-done]').click(); };
const prefOf = (key, uid = ADMIN_ID) => (mock.prefs.find((p) => p.user_id === uid && p.key === key) || {}).data;
const saved = () => mock.st.reports;

test('4.6 + 4.4 — one «تخصيص التقارير» a tab: the drag list with «+ تقرير مخصص» and «إضافة تقرير موجود»; a number report made from the form (no period asked) shows as a number card in its element\'s tab, is a row of the list, counts in the eight and is hidden for me alone', async ({ page }) => {
  await install(page);
  await signIn(page, 'reports-orders');
  await expect(kpi(page, 'إجمالي الأوردرات')).toBeVisible();
  // ONE button — the cards' own second one is gone
  await expect(R(page).locator('[data-pn-custom]')).toHaveCount(1); await expect(R(page).locator('[data-pn-custom]')).toHaveText('تخصيص التقارير');
  await expect(page.locator('[data-kpi-custom]')).toHaveCount(0);
  await R(page).locator('[data-pn-custom]').click();
  const m = custom(page, 'تخصيص التقارير — تقارير الأوردرات');
  // the drag list: a grip, the name, its kind and a show switch for every row — the cards and the reports together
  const n = await m.locator('.dc-row').count(); expect(n).toBeGreaterThanOrEqual(10);
  await expect(m.locator('.dc-row [data-grip]')).toHaveCount(n); await expect(m.locator('.dc-row [role=switch]')).toHaveCount(n);
  expect([...new Set(await m.locator('.dc-row .dc-l small').allInnerTexts())].sort()).toEqual(['جدول', 'رسم', 'رقم'].sort());
  await expect(m.locator('[data-pn-kpis]')).toContainText('كروت الأرقام الظاهرة: 6 من 8');
  await expect(m.locator('[data-rep-extras] [data-rep-new]')).toContainText('تقرير مخصص'); await expect(m.locator('[data-rep-extras] [data-rep-existing]')).toContainText('إضافة تقرير موجود');
  // «+ تقرير مخصص» — from the form: the steps of «تفاصيل التقرير», no period (the page's own filter is its period)
  await m.locator('[data-rep-new]').click();
  const f = form(page); await expect(f).toBeVisible(); await expect(f).toContainText('تقرير مخصص');
  await expect(f.locator('[data-rep-mode="form"]')).toHaveAttribute('aria-checked', 'true'); await expect(f.locator('[data-rep-mode="words"]')).toHaveText('من المساعد');
  await expect(f.locator('[data-rq-ask-period]')).toHaveCount(0); await expect(f.locator('.rep-period-note')).toContainText('مربوط بفلتر الفترة بتاع الصفحة');
  await expect(f.locator('[data-rep-shape]')).toHaveText(['رقم', 'رسم', 'جدول']);
  // nothing picked: «حفظ» says what is missing and saves nothing
  await f.locator('[data-rep-save]').click(); await expect(f.locator('.note.error, [role=alert]').first()).toBeVisible(); expect(saved()).toEqual([]);
  await pick(page, '#rq-el-0', 'الأوردرات الرئيسية'); await pick(page, '#rq-ty-0', 'حالة الأوردر'); await pickStates(page, 'rq-st-0', ['معلّق']);
  await expect(f.locator('#rep-name')).toHaveValue('الأوردرات الرئيسية — معلّق'); // named after what it is until he types one
  await f.locator('[data-rep-shape="number"]').click(); await expect(f.locator('[data-rep-shape="number"]')).toHaveAttribute('aria-checked', 'true');
  await expect(f).toContainText('بيتحسب ضمن حد الـ 8 كروت');
  // the admin's «مين يشوفه»: the company, every team, himself
  await f.locator('#rep-scope').click();
  const scopes = await page.getByRole('option').allInnerTexts(); expect(scopes[0]).toBe('الشركة كلها'); expect(scopes[scopes.length - 1]).toBe('ليا بس'); expect(scopes.filter((s) => /^فريق: /.test(s)).length).toBeGreaterThanOrEqual(3);
  await page.getByRole('option', { name: 'الشركة كلها', exact: true }).click();
  await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير — هتلاقيه في «التقارير › تقارير الأوردرات»' })).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ name: 'الأوردرات الرئيسية — معلّق', shape: 'number', scope: 'company', role_id: null, home: 'reports:orders', send: null, created_by: ADMIN_ID, spec: SPEC('orders', 'status', ['معلّق']) });
  const id = saved()[0].id;
  // the popup opens again on the page drawn again: the report is a row of the list — «رقم», its maker's «تعديل» — and counts in the eight
  const m2 = custom(page, 'تخصيص التقارير — تقارير الأوردرات'); await expect(m2).toBeVisible();
  const row = m2.locator('.dc-row[data-pn-item="rep:' + id + '"]'); await expect(row.locator('.dc-l b')).toHaveText('الأوردرات الرئيسية — معلّق'); await expect(row.locator('.dc-l small')).toHaveText('رقم');
  await expect(row.locator('[data-rep-edit]')).toBeVisible(); await expect(m2.locator('[data-pn-kpis]')).toContainText('كروت الأرقام الظاهرة: 7 من 8');
  await m2.getByRole('button', { name: 'إلغاء' }).click();
  // in the tab: a number card beside the tab's own cards
  const card = R(page).locator('#rpanel .cards .kpi[data-rep="' + id + '"]'); await expect(card).toBeVisible();
  await expect(card).toContainText('الأوردرات الرئيسية — معلّق'); await expect(card).toContainText('أوردر');
  // hidden for me alone: the switch in the list — the report itself stays
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"] [role=switch]').click();
  await custom(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(R(page).locator('#rpanel .kpi[data-rep="' + id + '"]:visible')).toHaveCount(0);
  await expect.poll(() => ((prefOf('panel.prefs') || {})['reports:orders'] || {}).hidden).toContain('rep:' + id);
  expect(saved()).toHaveLength(1);
  // … and back from the same list
  await R(page).locator('[data-pn-custom]').click();
  await expect(custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"] [role=switch]')).toHaveAttribute('aria-checked', 'false');
  await custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"] [role=switch]').click();
  await custom(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(R(page).locator('#rpanel .cards .kpi[data-rep="' + id + '"]')).toBeVisible();
});

test('4.4 + 4.2 + 4.1 — «من المساعد»: the words become the report (the customers with their conditions) for him to review; a table; «ابعته كمان في ميعاد» makes the same report smart with its time, repeat and period; made from another tab\'s popup it shows there for its maker and in its element\'s tab; edit and delete', async ({ page }) => {
  await install(page);
  await signIn(page, 'reports-orders');
  await expect(kpi(page, 'إجمالي الأوردرات')).toBeVisible();
  await R(page).locator('[data-pn-custom]').click(); await custom(page).locator('[data-rep-new]').click();
  const f = form(page);
  await f.locator('[data-rep-mode="words"]').click();
  await expect(f.locator('#rep-words')).toBeVisible(); await expect(f).toContainText('من غير موديل خارجي');
  // words it cannot read: said, nothing built
  await f.locator('#rep-words').fill('حاجة كده'); await f.locator('[data-rep-build]').click(); await expect(f).toContainText('مافهمتش التقرير من الكلام ده');
  await f.locator('#rep-words').fill('العملاء اللي اشتروا أكتر من 1000 جنيه من واتساب'); await f.locator('[data-rep-build]').click();
  // the form filled for him to review — his drawing of 2 Dec: a part of «العملاء» for each condition said (العنصر › نوع البيانات › الوضع),
  // a typed state with what was said beside it
  await expect(f).toContainText('المساعد بنى التقرير من كلامك'); await expect(f.locator('[data-rq-part]')).toHaveCount(2);
  await expect(f.locator('#rq-el-0')).toContainText('العملاء'); await expect(f.locator('#rq-ty-0')).toContainText('القنوات'); await expect(f.locator('#rq-st-0')).toContainText('واتساب');
  await expect(f.locator('#rq-el-1')).toContainText('العملاء'); await expect(f.locator('#rq-ty-1')).toContainText('إجمالي الشراء'); await expect(f.locator('#rq-st-1')).toContainText('أكبر من');
  await expect(f.locator('#rq-cf-1-gt')).toHaveValue('1000'); await expect(f.locator('[data-rq-cust="0"]')).toBeHidden(); // a list of choices takes nothing typed
  await expect(f.locator('[data-rq-cust-note]')).toContainText('بتتطبق مع بعض على نفس العملاء');
  await f.locator('#rep-name').fill('عملاء واتساب المهمين');
  await expect(f.locator('[data-rep-shape="table"]')).toHaveAttribute('aria-checked', 'true');
  // the same report sent at its time too: Saturdays and Tuesdays 10:30 pm, about last week
  await expect(f.locator('[data-rep-send]')).toHaveCount(0);
  await f.locator('#rep-smart').click(); const send = f.locator('[data-rep-send]'); await expect(send).toBeVisible();
  await expect(send.locator('[data-st-mode="now"]')).toHaveCount(0); // a report has a fixed time: «في ميعاد» only
  await send.locator('#rep-at-h').fill('10'); await send.locator('#rep-at-m').fill('30'); await send.locator('[data-st-ap="م"]').click();
  await pick(page, '#rep-repeat', 'كل أسبوع');
  await expect(f.locator('[data-rep-day]')).toHaveText(['السبت', 'الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة']);
  // a week with no day picked is refused
  await f.locator('[data-rep-save]').click(); await expect(f).toContainText('اختار يوم واحد على الأقل من الأسبوع'); expect(saved()).toEqual([]);
  await f.locator('[data-rep-day="1"]').click(); await f.locator('[data-rep-day="4"]').click();
  await pick(page, '#rep-period', 'الأسبوع الماضي');
  await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير — هتلاقيه في «التقارير › تقارير خدمة العملاء»' })).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ name: 'عملاء واتساب المهمين', shape: 'table', scope: 'me', home: 'reports:cs', send: { at: '22:30', repeat: 'weekly', days: [1, 4], period: 'lastWeek' },
    spec: { parts: [CUST('chans', ['whatsapp']), CUST('total', ['gt:1000'])] } });
  const id = saved()[0].id;
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  // made from the orders tab's popup: there for its maker (his own prefs) …
  await expect.poll(() => prefOf('reports.placed')).toEqual({ 'reports:orders': ['rep:' + id] });
  const here = R(page).locator('#rpanel [data-rep="' + id + '"]'); await expect(here).toBeVisible(); await expect(here).toHaveAttribute('data-rep-placed', 'rep:' + id);
  await expect(here).toContainText('عملاء واتساب المهمين');
  // … the customer who bought more than 1,000 and talked on WhatsApp only — never a phone
  await expect(here.locator('tbody tr')).toHaveCount(1); await expect(here.locator('tbody tr').first()).toContainText('سلوى زيتوني');
  expect(await here.innerText()).not.toMatch(/01\d{9}/);
  // … and in its element's tab
  await page.evaluate(() => { location.hash = 'reports-cs'; });
  const home = R(page).locator('#rpanel [data-rep="' + id + '"]'); await expect(home).toBeVisible(); await expect(home.locator('tbody tr')).toHaveCount(1);
  // edit (its maker): the form opens on what it is; «مسح التقرير» asks first
  await R(page).locator('[data-pn-custom]').click();
  await custom(page).locator('[data-rep-edit="' + id + '"]').click();
  const e = form(page); await expect(e).toContainText('تعديل تقرير — عملاء واتساب المهمين'); await expect(e.locator('[data-rep-mode]')).toHaveCount(0);
  await expect(e.locator('#rep-name')).toHaveValue('عملاء واتساب المهمين'); await expect(e.locator('#rep-smart')).toHaveAttribute('aria-checked', 'true');
  await expect(e.locator('#rep-at-h')).toHaveValue('10'); await expect(e.locator('#rep-at-m')).toHaveValue('30'); await expect(e.locator('[data-rep-day="4"]')).toHaveAttribute('aria-pressed', 'true');
  await e.locator('#rep-name').fill('عملاء واتساب'); await e.locator('[data-rep-shape="number"]').click(); await e.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved()[0]).toMatchObject({ id, name: 'عملاء واتساب', shape: 'number', send: { at: '22:30', repeat: 'weekly', days: [1, 4], period: 'lastWeek' } });
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  const card = R(page).locator('#rpanel .kpi[data-rep="' + id + '"]'); await expect(card).toBeVisible(); await expect(card).toContainText('1'); await expect(card).toContainText('عميل');
  await R(page).locator('[data-pn-custom]').click(); await custom(page).locator('[data-rep-edit="' + id + '"]').click();
  await form(page).locator('[data-rep-delete]').click();
  const ask = page.locator('.modal[role=dialog]', { hasText: 'مسح التقرير «عملاء واتساب»؟' }); await expect(ask).toContainText('مش هيتبعت تاني في ميعاده');
  await ask.locator('[data-rep-delete-yes]').click();
  await expect(page.locator('.toast', { hasText: 'اتمسح التقرير' })).toBeVisible();
  expect(saved()).toEqual([]); await expect(R(page).locator('[data-rep="' + id + '"]')).toHaveCount(0);
  await expect.poll(() => prefOf('reports.placed')).toEqual({});
});

test('4.6 — «إضافة تقرير موجود» on the dashboard: a block of a reports tab (or a saved report) is put here for this member alone — computed on the page\'s own period, listed under «تقارير مضافة», taken off the page again', async ({ page }) => {
  await install(page, { reports: [REP(1, { name: 'أوردرات غير مؤكدة', shape: 'table', scope: 'company', spec: SPEC('orders', 'confirm', ['غير مؤكد']) })] });
  await signIn(page, 'dashboard');
  await page.getByRole('button', { name: 'تخصيص التقارير', exact: true }).click();
  const m = page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير' });
  await expect(m.locator('[data-rep-new]')).toBeVisible(); await expect(m.locator('[data-dash-reps]')).toHaveCount(0);
  await m.locator('[data-rep-existing]').click();
  const pk = page.locator('.modal[data-rep-pick-modal]'); await expect(pk).toContainText('بيتحسب على فترة الصفحة دي، وبيظهر عندك انت بس');
  // every saved report he reads and every block of the reports tabs
  await expect(pk.locator('[data-rep-pick-ref="rep:' + RID(901) + '"]')).toContainText('تقرير محفوظ');
  expect(await pk.locator('[data-rep-pick-ref^="tab:"]').count()).toBeGreaterThan(20);
  await pk.locator('[data-rep-pick-q]').fill('حالة التأكيد');
  await expect(pk.locator('[data-rep-pick-ref]')).toHaveCount(1); await expect(pk.locator('[data-rep-pick-ref]')).toContainText('رسم · تقارير الأوردرات');
  await pk.locator('[data-rep-pick-ref="tab:orders:حالة التأكيد"]').click();
  await expect(page.locator('.toast', { hasText: 'اتضاف «حالة التأكيد» للصفحة' })).toBeVisible();
  await expect.poll(() => prefOf('reports.placed')).toEqual({ dashboard: ['tab:orders:حالة التأكيد'] });
  // the popup again: the dashboard's own cards, then «تقارير مضافة» with what he put
  const m2 = page.locator('.modal[role=dialog]', { hasText: 'تقارير مضافة (1)' }); await expect(m2).toBeVisible();
  await expect(m2.locator('[data-dash-reps] .dc-row[data-pn-item="tab:orders:حالة التأكيد"] .dc-l small')).toHaveText('رسم');
  await m2.getByRole('button', { name: 'إلغاء' }).click();
  const zone = page.locator('[data-dash-reports]'); await expect(zone.locator('[data-rep="tab:orders:حالة التأكيد"]')).toBeVisible(); await expect(zone).toContainText('حالة التأكيد');
  // a saved report the same way — its table here, its home tab untouched
  await page.getByRole('button', { name: 'تخصيص التقارير', exact: true }).click();
  await page.locator('.modal[role=dialog] [data-rep-existing]').click();
  await page.locator('.modal[data-rep-pick-modal] [data-rep-pick-ref="rep:' + RID(901) + '"]').click();
  await page.locator('.modal[role=dialog]', { hasText: 'تقارير مضافة (2)' }).getByRole('button', { name: 'إلغاء' }).click();
  const tbl = zone.locator('[data-rep="' + RID(901) + '"]'); await expect(tbl).toBeVisible(); await expect(tbl).toContainText('أوردرات غير مؤكدة'); await expect(tbl.locator('tbody tr').first()).toBeVisible();
  // off the page again (his own choice — the report itself stays for everyone)
  await page.getByRole('button', { name: 'تخصيص التقارير', exact: true }).click();
  await page.locator('.modal[role=dialog] [data-rep-unplace="tab:orders:حالة التأكيد"]').click();
  await expect.poll(() => prefOf('reports.placed')).toEqual({ dashboard: ['rep:' + RID(901)] });
  await page.locator('.modal[role=dialog]', { hasText: 'تقارير مضافة (1)' }).getByRole('button', { name: 'إلغاء' }).click();
  await expect(zone.locator('[data-rep="tab:orders:حالة التأكيد"]')).toHaveCount(0); await expect(tbl).toBeVisible();
  expect(saved()).toHaveLength(1);
});

test('4.5 — who sees a report: a role\'s manager gives «فريقي» or «ليا بس», an employee «ليا بس» only (the server refuses the rest); a shared report is on by default for whoever it is shared with — he may hide it, never edit it; another member\'s own report is nowhere', async ({ page }) => {
  await install(page, { reports: [
    REP(1, { name: 'للشركة كلها', scope: 'company', spec: SPEC('orders', 'status', ['جاري التنفيذ']) }),
    REP(2, { name: 'لفريق العمليات', scope: 'role', role_id: 'ops', spec: SPEC('orders', 'confirm', ['غير مؤكد']) }),
    REP(3, { name: 'بتاع الأدمن لوحده', scope: 'me', spec: SPEC('orders', 'status', ['معلّق']) }),
    REP(4, { name: 'لفريق الحسابات', scope: 'role', role_id: 'accounts', spec: SPEC('orders', 'status', ['معلّق']) })] });
  mock.profiles.find((p) => p.id === OPS_ID).level = 'manager'; // «مدير» of her main role
  await signIn(page, 'reports-orders', OPS);
  await expect(kpi(page, 'إجمالي الأوردرات')).toBeVisible();
  // on by default: the company's and her team's — not the admin's own, not another team's
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeVisible(); await expect(R(page).locator('#rpanel [data-rep="' + RID(902) + '"]')).toBeVisible();
  await expect(R(page).locator('[data-rep="' + RID(903) + '"]')).toHaveCount(0); await expect(R(page).locator('[data-rep="' + RID(904) + '"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.IBReportDefs.all().map((r) => r.name).sort())).toEqual(['لفريق العمليات', 'للشركة كلها']);
  // she may hide a shared one for herself, never edit it
  await R(page).locator('[data-pn-custom]').click();
  const m = custom(page); const shared = m.locator('.dc-row[data-pn-item="rep:' + RID(901) + '"]');
  await expect(shared.locator('[role=switch]')).toHaveAttribute('aria-checked', 'true'); await expect(shared.locator('[data-rep-edit]')).toHaveCount(0);
  await shared.locator('[role=switch]').click(); await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]:visible')).toHaveCount(0);
  await expect.poll(() => ((prefOf('panel.prefs', OPS_ID) || {})['reports:orders'] || {}).hidden).toContain('rep:' + RID(901));
  expect(saved().find((r) => r.id === RID(901)).name).toBe('للشركة كلها');
  expect(await page.evaluate((id) => window.IBReportDefs.remove(id), RID(901))).toMatchObject({ ok: false, reason: 'notfound' }); // the server: its maker and the admin only
  expect(await page.evaluate((id) => window.IBReportDefs.save({ id, name: 'اتغيّر', spec: window.IBReportDefs.get(id).spec, shape: 'table', scope: 'company', home: 'reports:orders' }), RID(901))).toMatchObject({ ok: false, reason: 'notfound' });
  // a manager's «مين يشوفه»: her team and herself — the company is not hers to give
  await R(page).locator('[data-pn-custom]').click(); await custom(page).locator('[data-rep-new]').click();
  const f = form(page); await f.locator('#rep-scope').click();
  expect(await page.getByRole('option').allInnerTexts()).toEqual(['فريقي: ' + (mock.st.roles.find((r) => r.id === 'ops') || {}).name, 'ليا بس']);
  await page.getByRole('option').first().click();
  await pick(page, '#rq-el-0', 'الأوردرات الرئيسية'); await pick(page, '#rq-ty-0', 'حالة التأخير'); await pickStates(page, 'rq-st-0', ['late', 'risk']);
  await expect(f.locator('#rep-name')).toHaveValue('الأوردرات الرئيسية — متأخر وقابل للتأخير');
  await f.locator('[data-rep-shape="chart"]').click(); await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير' })).toBeVisible();
  const mine = saved().find((r) => r.created_by === OPS_ID); expect(mine).toMatchObject({ scope: 'role', role_id: 'ops', shape: 'chart', spec: SPEC('orders', 'delay', ['late', 'risk']) });
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  // two states: bars — a bar per state
  const chart = R(page).locator('#rpanel [data-rep="' + mine.id + '"]'); await expect(chart).toBeVisible(); await expect(chart.locator('.rep-chart, svg, .bars').first()).toBeVisible();
  await expect(chart).toContainText('متأخر'); await expect(chart).toContainText('قابل للتأخير');
  expect(await page.evaluate(() => window.IBReportDefs.save({ name: 'للكل', spec: { parts: [{ element: 'orders', type: 'status', states: ['معلّق'], items: [] }] }, shape: 'table', scope: 'company', home: 'reports:orders' }))).toMatchObject({ ok: false, reason: 'scope' });
  expect(await page.evaluate(() => window.IBReportDefs.save({ name: 'لفريق تاني', spec: { parts: [{ element: 'orders', type: 'status', states: ['معلّق'], items: [] }] }, shape: 'table', scope: 'role', roleId: 'accounts', home: 'reports:orders' }))).toMatchObject({ ok: false, reason: 'scope' });
  expect(saved()).toHaveLength(5);
});

test('4.5 — an employee: «ليا بس» is the only choice; the team\'s report shows for him by its role, the admin reads every report to manage them but another member\'s own is not in his pages', async ({ page }) => {
  await install(page, { reports: [REP(2, { name: 'لفريق الحسابات', scope: 'role', role_id: 'accounts', spec: SPEC('orders', 'status', ['جاري التنفيذ']) }),
    REP(5, { name: 'بتاع منى', scope: 'me', created_by: '00000000-0000-4000-8000-000000000004', spec: SPEC('orders', 'status', ['معلّق']) })] });
  await signIn(page, 'reports-orders', ACC);
  await expect(kpi(page, 'إجمالي الأوردرات')).toBeVisible();
  await expect(R(page).locator('#rpanel [data-rep="' + RID(902) + '"]')).toBeVisible(); await expect(R(page).locator('#rpanel [data-rep="' + RID(905) + '"]')).toBeVisible();
  await R(page).locator('[data-pn-custom]').click();
  await expect(custom(page).locator('[data-rep-edit="' + RID(905) + '"]')).toBeVisible(); await expect(custom(page).locator('[data-rep-edit="' + RID(902) + '"]')).toHaveCount(0);
  await custom(page).locator('[data-rep-new]').click();
  await form(page).locator('#rep-scope').click(); expect(await page.getByRole('option').allInnerTexts()).toEqual(['ليا بس']); await page.keyboard.press('Escape');
  await expect(form(page)).toContainText('التقرير ليك انت بس');
  expect(await page.evaluate(() => window.IBReportDefs.save({ name: 'لفريقي', spec: { parts: [{ element: 'orders', type: 'status', states: ['معلّق'], items: [] }] }, shape: 'table', scope: 'role', roleId: 'accounts', home: 'reports:orders' }))).toMatchObject({ ok: false, reason: 'scope' });
  // the admin: he reads every report (to manage them); another member's own is not in his pages
  await page.evaluate(() => window.IBAuth.signOut()); await expect(page.locator('#login')).toBeVisible();
  await signIn(page, 'reports-orders');
  await expect(R(page).locator('#rpanel')).toBeVisible();
  expect(await page.evaluate(() => window.IBReportDefs.all().map((r) => [r.name, r.canEdit, r.mine]).sort())).toEqual([['بتاع منى', true, false], ['لفريق الحسابات', true, true]].sort());
  await expect(R(page).locator('[data-rep="' + RID(905) + '"]')).toHaveCount(0);
});

test('4.2 — the customers\' table: a column for each filter of the drawing and the same ones under the same names in «فلتر» — the numbers typed «أكبر من» / «أصغر من», the days beside a period; the picks show as chips', async ({ page }) => {
  await install(page);
  await signIn(page, 'cs-customers');
  const P = page.locator('#pg-cs'); const rows = P.locator('table tbody tr'); await expect(rows).toHaveCount(5);
  const heads = await P.locator('table thead th').allInnerTexts(); for (const name of FILTERS.concat(['العنوان'])) expect(heads).toContain(name);
  await expect(rows.filter({ hasText: 'سلوى زيتوني' }).locator('[data-cust-stage]')).toHaveText('عميل'); await expect(rows.filter({ hasText: 'يوسف حامد' }).locator('[data-cust-stage]')).toHaveText('استفسار');
  await expect(rows.filter({ hasText: 'سلوى زيتوني' })).toContainText('الموقع'); // an order with no source known: «الموقع» is one of his channels
  // Safwat 2 Dec: how he paid and how his orders were confirmed (0199 — what his orders say), and his address
  await expect(rows.filter({ hasText: 'سلوى زيتوني' }).locator('[data-cust-pay]')).toHaveText('نقدًا عند الاستلام'); await expect(rows.filter({ hasText: 'يوسف حامد' }).locator('[data-cust-pay]')).toHaveText('—');
  await expect(rows.filter({ hasText: 'سلوى زيتوني' }).locator('[data-cust-confirm]')).toHaveCount(1); await expect(rows.filter({ hasText: 'سلوى زيتوني' }).locator('[data-cust-addr]')).toHaveCount(1);
  // the governorate in his address by its name (the website keeps its code — EG-01); a code the list has no name for shows as it is
  await expect(rows.filter({ hasText: 'سلوى زيتوني' }).locator('[data-cust-addr]')).toHaveText('شارع عباس العقاد، مدينة نصر، القاهرة');
  await expect(P.locator('table tbody [data-cust-addr]', { hasText: 'EG-14' })).toHaveCount(1); await expect(P.locator('table tbody [data-cust-addr]', { hasText: 'EG-01' })).toHaveCount(0);
  await P.locator('[data-fm-btn="cust"]').click(); const menu = page.locator('[data-fm-menu="cust"]'); await expect(menu).toBeVisible();
  const tabs = (await menu.locator('[data-fm-tab]').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '').trim()); expect(tabs).toEqual(FILTERS);
  // «إجمالي الشراء»: «أكبر من» / «أصغر من» a number typed — never equal
  await menu.locator('[data-fm-tab="total"]').click();
  await expect(menu.locator('[data-fm-key="total"] .fm-rf .t-small')).toHaveText(['أكبر من', 'أصغر من']); await expect(menu.locator('[data-fm^="total:"]')).toHaveCount(0);
  await menu.locator('[data-fm-span="total:0"]').fill('1000'); await expect(menu.locator('[data-fm-apply]')).toContainText('اعرض 2'); // 3,541 and 1,002
  await menu.locator('[data-fm-span="total:1"]').fill('3000'); await expect(menu.locator('[data-fm-apply]')).toContainText('اعرض 1'); // between them
  await menu.locator('[data-fm-span="total:1"]').fill(''); await menu.locator('[data-fm-span="total:0"]').fill('1002'); await expect(menu.locator('[data-fm-apply]')).toContainText('اعرض 1'); // more than — never equal
  // «عدد الأوردرات»: the same two
  await menu.locator('[data-fm-tab="orders"]').click();
  await expect(menu.locator('[data-fm-key="orders"] .fm-rf .t-small')).toHaveText(['أكبر من', 'أصغر من']); await expect(menu.locator('[data-fm^="orders:"]')).toHaveCount(0); // no five choices here: Safwat's own exception
  await menu.locator('[data-fm-span="orders:0"]').fill('0'); await menu.locator('[data-fm-span="orders:1"]').fill('4');
  await menu.locator('[data-fm-tab="chans"]').click(); await expect(menu.locator('[data-fm^="chans:"] .mp-l')).toHaveText(['إكس', 'سناب شات', 'فيسبوك', 'إنستجرام', 'تيك توك', 'جوجل', 'أورجانيك', 'واتساب', 'الموقع']);
  await menu.locator('[data-fm-tab="stages"]').click(); await expect(menu.locator('[data-fm^="stages:"] .mp-l')).toHaveText(['استفسار', 'مهتم', 'عميل', 'عميل متكرر', 'VIP']);
  await menu.locator('[data-fm-tab="moods"]').click(); await expect(menu.locator('[data-fm^="moods:"] .mp-l')).toHaveText(['جيد', 'متوسط', 'غير جيد']);
  await menu.locator('[data-fm-tab="stars"]').click(); await expect(menu.locator('[data-fm^="stars:"] .mp-l')).toHaveText(['من 1 إلى 3', 'من 3 إلى 4', 'من 4 إلى 5']);
  await menu.locator('[data-fm-tab="team"]').click(); await expect(menu.locator('[data-fm^="team:"] .mp-l')).toHaveText(['من 1 إلى 3', 'من 3 إلى 4', 'من 4 إلى 5']);
  await menu.locator('[data-fm-tab="pay"]').click(); await expect(menu.locator('[data-fm^="pay:"] .mp-l')).toHaveText(['نقدًا عند الاستلام', 'فيزا', 'سهولة (تسهيل نقدي)', 'تقسيط بنكي', 'محفظة إلكترونية']);
  await menu.locator('[data-fm-tab="confirm"]').click(); await expect(menu.locator('[data-fm^="confirm:"] .mp-l')).toHaveText(['بعربون', 'بدون عربون']);
  // «آخر أوردر» / «آخر نشاط»: «عدد الأيام قبل» typed, and a period from–to
  await menu.locator('[data-fm-tab="last_order"]').click();
  await expect(menu.locator('[data-fm-days="last_order"]')).toBeVisible(); await expect(menu.locator('[data-fm-key="last_order"]')).toContainText('عدد الأيام قبل'); await expect(menu.locator('[data-fm-key="last_order"]')).toContainText('خلال مدة محددة');
  await expect(menu.locator('[data-fm-range="last_order:0"]')).toBeVisible(); await expect(menu.locator('[data-fm-range="last_order:1"]')).toBeVisible();
  await menu.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText('سلوى زيتوني');
  await expect(P.locator('.af-chip .af-t')).toHaveText(['عدد الأوردرات: أكبر من 0 وأصغر من 4', 'إجمالي الشراء: أكبر من 1,002 ج.م']);
  // a chip off: its filter alone goes
  await P.locator('.af-chip', { hasText: 'إجمالي الشراء' }).click(); await expect(rows).toHaveCount(4);
  // the payment method: everyone who paid cash on delivery; «فيزا» nobody here
  await P.locator('[data-fm-btn="cust"]').click(); await page.locator('[data-fm-menu="cust"] [data-fm-tab="pay"]').click();
  await page.locator('[data-fm-menu="cust"] [data-fm="pay:card"]').click(); await expect(page.locator('[data-fm-menu="cust"] [data-fm-apply]')).toContainText('اعرض 0');
  await page.locator('[data-fm-menu="cust"] [data-fm="pay:card"]').click(); await page.locator('[data-fm-menu="cust"] [data-fm="pay:cod"]').click();
  await page.locator('[data-fm-menu="cust"] [data-fm-apply]').dispatchEvent('click');
  await expect(P.locator('.af-chip .af-t')).toHaveText(['عدد الأوردرات: أكبر من 0 وأصغر من 4', 'طريقة الدفع: نقدًا عند الاستلام']); await expect(rows).toHaveCount(4);
  // a wrong number is told and never filters
  await P.locator('[data-fm-btn="cust"]').click(); await page.locator('[data-fm-menu="cust"] [data-fm-tab="orders"]').click();
  await page.locator('[data-fm-menu="cust"] [data-fm-span="orders:0"]').fill('5'); await page.locator('[data-fm-menu="cust"] [data-fm-span="orders:1"]').fill('2');
  await page.locator('[data-fm-menu="cust"] [data-fm-apply]').dispatchEvent('click');
  await expect(page.locator('.toast', { hasText: '«أكبر من» لازم يكون أقل من «أصغر من»' })).toBeVisible();
});

test('before 0199 (the orders\' facts are not read yet): the register still opens — «طريقة الدفع» and «حالة التأكيد» show «—», an order is «الموقع» as it was', async ({ page }) => {
  await install(page); mock.csMoreOff = true;
  await signIn(page, 'cs-customers');
  const P = page.locator('#pg-cs'); const rows = P.locator('table tbody tr'); await expect(rows).toHaveCount(5);
  const row = rows.filter({ hasText: 'سلوى زيتوني' });
  await expect(row.locator('[data-cust-pay]')).toHaveText('—'); await expect(row.locator('[data-cust-confirm]')).toHaveText('—'); await expect(row).toContainText('الموقع');
  expect(await page.evaluate(() => window.IBCS.data.customers.every((c) => c.payments === undefined && c.sources === undefined))).toBe(true);
});

test('4.3 — «مبيعات» in the accounts element: the states together, a row each with the orders, the sales, Ibtekr\'s share and the makers\' — the accounts page\'s own numbers; «تحت التنفيذ (دلوقتي)» beside the period\'s total, never in it', async ({ page }) => {
  await install(page);
  await signIn(page, 'accounts');
  // the report's popup: «الحسابات › مبيعات» with its seven states
  await page.evaluate(() => { window.__spec = null; window.IBReportAsk.open({ onSend: (s) => { window.__spec = s; } }); });
  const pop = page.locator('[data-rq]'); await expect(pop).toBeVisible();
  await pick(page, '#rq-el-0', 'الحسابات'); await pick(page, '#rq-ty-0', 'مبيعات');
  await pop.locator('#rq-st-0').click();
  await expect(page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt]')).toHaveText(['مكتمل', 'مرتجع', 'ملغي', 'فشل', 'معلق', 'تحت التنفيذ', 'أوردرات الفترة']);
  for (const s of ['completed', 'refunded', 'in_progress']) await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="' + s + '"]').click();
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  await pop.locator('[data-rq-send]').click(); await expect(pop).toHaveCount(0);
  const spec = await page.evaluate(() => window.__spec); expect(spec.parts).toEqual([{ element: 'accounts', type: 'sales', states: ['completed', 'refunded', 'in_progress'], items: [] }]);
  // opened on the accounts page's own period
  const range = await page.evaluate(() => { const r = window.IBReportBlocks.rangeOf('accounts'); return { from: r.from, to: r.to }; });
  await page.evaluate(([s, r]) => window.IBReportAsk.result(Object.assign({}, s, { period: { preset: 'custom', from: r.from, to: r.to } })), [spec, range]);
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible();
  const tbl = rep.locator('[data-rq-tbl]'); await expect(tbl.locator('tbody tr')).toHaveCount(3);
  expect(await tbl.locator('thead th').allInnerTexts()).toEqual(expect.arrayContaining(['الوضع', 'عدد الأوردرات', 'إجمالي قيمة المبيعات', 'حصة إبتكر', 'حصة المبتكرين']));
  expect(await tbl.locator('tbody tr td:first-child').allInnerTexts()).toEqual(['مكتمل', 'مرتجع', 'تحت التنفيذ (دلوقتي)']);
  // the same numbers as the accounts page's own function for the same period, and the total = the period's groups only
  const want = await page.evaluate(async (r) => {
    const rows = await new Promise((res) => { const go = () => { const x = window.IBAccounts.sales(r.from, r.to); if (x) res(x); else setTimeout(go, 50); }; go(); });
    const seed = window.IbtekrDomain.liveSeed({ sales: rows }); const g = (k) => seed.sales.find((x) => x.group === k);
    return ['completed', 'refunded', 'in_progress'].map((k) => [g(k).orders, g(k).sales, g(k).share]);
  }, range);
  expect(want.some((x) => x[0] > 0)).toBe(true); // the seeded orders give the period something to say
  const num = (t) => Number(String(t).replace(/[^\d.-]/g, '')) || 0;
  const cells = await tbl.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText)));
  cells.forEach((c, i) => { expect(num(c[1])).toBe(want[i][0]); expect(num(c[2])).toBeCloseTo(want[i][1], 2); expect(num(c[3])).toBeCloseTo(want[i][2], 2); expect(num(c[4])).toBeCloseTo(want[i][1] - want[i][2], 2); });
  const foot = await tbl.locator('tfoot td, tfoot th').allInnerTexts();
  expect(num(foot[2])).toBeCloseTo(want[0][1] + want[1][1], 2); // completed + refunded — not «تحت التنفيذ (دلوقتي)»
  expect(num(foot[1])).toBe(want[0][0] + want[1][0]);
});

test('4.1 — the smart report: sent at its time it sits under «التقارير الذكية» in the bell and opens on the days it was sent for; the saved reports are listed in «الإعدادات › التنبيهات» (open / edit / delete, «+ تقرير») and in «إجراءات ذكية»', async ({ page }) => {
  const M1 = '00000000-0000-4000-8000-0000000004a1'; const S1 = '00000000-0000-4000-8000-0000000004a2';
  await install(page, { notifTree: { sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'الأوردرات', sort: 0 }], rules: [] },
    reports: [REP(1, { name: 'معلّق كل يوم', shape: 'table', scope: 'company', spec: SPEC('orders', 'status', ['معلّق']), send: { at: '09:30', repeat: 'daily', period: 'yesterday' } }),
      REP(2, { name: 'أوردرات غير مؤكدة', shape: 'number', scope: 'me', spec: SPEC('orders', 'confirm', ['غير مؤكد']) })] });
  // what notify wrote at 9:30 for this member (the report's id and its days — never a number)
  mock.alerts = [{ id: 701, at: new Date(Date.now() - 5 * 60000).toISOString(), kind: 'report:smart', title: 'معلّق كل يوم', body: 'تقرير ذكي · عن أمس', role_id: null, user_id: ADMIN_ID, entity: null,
    entity_id: 'smart:' + RID(901) + ':2026-12-01T09:30', read_at: null, rule_id: null, section_id: null, hide_at: null, meta: { lv: 'normal', smart: RID(901), period: 'yesterday', from: '2020-01-01', to: '2020-01-02' } }];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click(); const bell = page.locator('.menu.notif');
  await expect(bell.locator('.ntf-nav-item')).toHaveText([/خدمة العملاء/, /التقارير الذكية/]);
  await bell.locator('.ntf-nav-item', { hasText: 'التقارير الذكية' }).click();
  await expect(bell.locator('.ntf-item')).toHaveCount(1); await expect(bell.locator('.ntf-item')).toContainText('معلّق كل يوم'); await expect(bell.locator('.ntf-item')).toContainText('تقرير ذكي · عن أمس');
  await bell.locator('.ntf-item').click();
  // one popup for any alert: «افتح التقرير» — on the days it was sent for
  const ap = page.locator('.modal[role=dialog]', { hasText: 'معلّق كل يوم' }).last(); await expect(ap.locator('[data-ap-smart="' + RID(901) + '"]')).toContainText('عن الفترة');
  await ap.locator('[data-ap-act="smart"]').click();
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible(); await expect(rep).toContainText('معلّق كل يوم');
  await expect(rep.locator('[data-rq-keep]')).toHaveCount(0); // it is saved already
  await expect(rep).toContainText('2020-01-01'); await expect(rep).toContainText('2020-01-02');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // «التقارير المحفوظة» in the settings, under the alerts' tree: the smart ones first with their time
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  const box = page.locator('[data-rep-settings]'); await expect(box).toBeVisible(); await expect(box).toContainText('التقارير المحفوظة');
  await expect(box.locator('[data-rep-set] b')).toHaveText(['معلّق كل يوم', 'أوردرات غير مؤكدة']);
  await expect(box.locator('[data-rep-set="' + RID(901) + '"] [data-rep-set-kind="smart"]')).toHaveText('ذكي — كل يوم الساعة 9:30 ص · عن أمس');
  await expect(box.locator('[data-rep-set="' + RID(901) + '"]')).toContainText('جدول · الشركة كلها');
  await expect(box.locator('[data-rep-set="' + RID(902) + '"] [data-rep-set-kind="custom"]')).toHaveText('مخصص — في «التقارير › تقارير الأوردرات»');
  await expect(box.locator('[data-rep-set="' + RID(902) + '"]')).toContainText('رقم · ليا بس');
  // open: the report in full; edit: its form; delete: asked first
  await box.locator('[data-rep-set-open="' + RID(902) + '"]').click(); await expect(page.locator('[data-rq-report]')).toContainText('أوردرات غير مؤكدة'); await page.keyboard.press('Escape');
  await box.locator('[data-rep-set-edit="' + RID(901) + '"]').click();
  const e = form(page); await expect(e).toContainText('تعديل تقرير — معلّق كل يوم'); await expect(e.locator('#rep-smart')).toHaveAttribute('aria-checked', 'true');
  await e.locator('#rep-smart').click(); await expect(e.locator('[data-rep-send]')).toHaveCount(0); await e.locator('[data-rep-save]').click(); // no time any more: a custom report only
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved().find((r) => r.id === RID(901)).send).toBe(null);
  await expect(box.locator('[data-rep-set="' + RID(901) + '"] [data-rep-set-kind="custom"]')).toBeVisible();
  await box.locator('[data-rep-set-del="' + RID(902) + '"]').click(); await page.locator('[data-rep-delete-yes]').click();
  await expect(box.locator('[data-rep-set]')).toHaveCount(1); expect(saved().map((r) => r.id)).toEqual([RID(901)]);
  await box.locator('[data-rep-set-add]').click(); await expect(form(page)).toContainText('تقرير مخصص'); await form(page).getByRole('button', { name: 'إلغاء' }).click();
  // «إجراءات ذكية» in an assistant's chat: «تقاريري المحفوظة»
  await page.evaluate(() => { location.hash = 'ai'; });
  const smartBtn = page.locator('#pg-ai [data-smart-btn]').first(); await expect(smartBtn).toBeVisible(); await smartBtn.click();
  const menu = page.locator('[data-smart-menu]').first(); await expect(menu).toContainText('تقاريري المحفوظة');
  await expect(menu.locator('[data-smart-saved]')).toHaveText(['معلّق كل يوم']);
  await menu.locator('[data-smart-saved="' + RID(901) + '"]').click();
  await expect(page.locator('[data-rq-report]')).toContainText('معلّق كل يوم');
});

test('on a phone (390): the one popup, the report\'s form with its time, the cards in the tab and the saved reports\' list fit — nothing off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await install(page, { notifTree: { sections: [], rules: [] }, reports: [REP(1, { name: 'أوردرات معلّقة', shape: 'number', scope: 'company', spec: SPEC('orders', 'status', ['معلّق']) }),
    REP(2, { name: 'أوردرات غير مؤكدة كل أسبوع', shape: 'table', scope: 'me', spec: SPEC('orders', 'confirm', ['غير مؤكد']), send: { at: '09:30', repeat: 'weekly', days: [1], period: 'lastWeek' } })] });
  const fits = async (loc) => { const b = await loc.boundingBox(); expect(b, 'on the screen').not.toBeNull(); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(391); };
  const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await signIn(page, 'reports-orders');
  // the number card joins the tab's own row of cards (a row that is swiped on a phone); the table under them. 2 Dec («التقارير المختصرة»): the
  // row is in the short reports' zone — its box is the zone's line (the row itself has none: display contents)
  const card = R(page).locator('#rpanel .cards [data-rep="' + RID(901) + '"]'); await expect(card).toBeAttached(); await fits(R(page).locator('#rpanel [data-sr-grid]').first());
  await card.scrollIntoViewIfNeeded(); await expect(card).toBeVisible(); await fits(card);
  const tblCard = R(page).locator('#rpanel [data-rep="' + RID(902) + '"]'); await tblCard.scrollIntoViewIfNeeded(); await fits(tblCard); await noSideScroll();
  await R(page).locator('[data-pn-custom]').scrollIntoViewIfNeeded(); await R(page).locator('[data-pn-custom]').click();
  const m = custom(page); await expect(m).toBeVisible(); await fits(m);
  await fits(m.locator('[data-rep-new]')); await fits(m.locator('[data-rep-existing]'));
  const row = m.locator('.dc-row[data-pn-item="rep:' + RID(902) + '"]'); await row.scrollIntoViewIfNeeded(); await fits(row); await fits(row.locator('[role=switch]')); await fits(row.locator('[data-rep-edit]'));
  await m.locator('[data-rep-new]').scrollIntoViewIfNeeded(); await m.locator('[data-rep-new]').click();
  const f = form(page); await expect(f).toBeVisible(); await fits(f);
  // «العملاء › آخر أوردر»: its two typed states — the days typed and the period's list — fit under the row
  await pick(page, '#rq-el-0', 'العملاء'); await pick(page, '#rq-ty-0', 'آخر أوردر');
  await f.locator('#rq-st-0').click(); for (const op of ['before', 'within']) await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="' + op + '"]').click();
  await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  for (const id of ['#rep-name', '#rq-el-0', '#rq-ty-0', '#rq-st-0', '#rq-cf-0-before', '#rq-cf-0-within', '[data-rep-shape="table"]', '#rep-scope']) { await f.locator(id).scrollIntoViewIfNeeded(); await fits(f.locator(id)); }
  await f.locator('#rep-smart').scrollIntoViewIfNeeded(); await f.locator('#rep-smart').click();
  await pick(page, '#rep-repeat', 'كل شهر'); await expect(f.locator('[data-rep-day]')).toHaveCount(28);
  for (const id of ['#rep-at-h', '#rep-at-m', '#rep-repeat', '#rep-period', '[data-rep-day="1"]', '[data-rep-day="28"]', '[data-rep-save]']) { await f.locator(id).scrollIntoViewIfNeeded(); await fits(f.locator(id)); }
  await f.getByRole('button', { name: 'إلغاء' }).click();
  // the saved reports in the settings: a row each, its buttons under its name
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  const box = page.locator('[data-rep-settings]'); await expect(box.locator('[data-rep-set]')).toHaveCount(2);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // the page draws again once its data lands
  for (const id of [RID(901), RID(902)]) { const r = box.locator('[data-rep-set="' + id + '"]'); await expect(r).toBeVisible(); await fits(r); await fits(r.locator('[data-rep-set-open]')); await fits(r.locator('[data-rep-set-del]')); }
  await noSideScroll();
});

test('4.2 [#2] — a customers\' report asked of the assistant: it builds it with the conditions said (no model), shows it, and saves it only after «احفظ التقرير» — never before', async ({ page }) => {
  await install(page);
  await signIn(page, 'dashboard');
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const panel = page.locator('.ai-panel'); const last = () => panel.locator('.ai-msg.ai').last();
  await page.fill('.ai-input', 'عايز تقرير عن العملاء اللي اشتروا أكتر من 1000 جنيه'); await page.locator('.ai-form').press('Enter');
  await expect(last()).toContainText('املا التفاصيل من اللينك ده'); await last().locator('[data-ai-rep-ask]').click();
  // built from the words: the customers' element with its filters — his to review
  const pop = page.locator('[data-rq]'); await expect(pop.locator('#rq-el-0')).toContainText('العملاء');
  await expect(pop.locator('#rq-ty-0')).toContainText('إجمالي الشراء'); await expect(pop.locator('#rq-st-0')).toContainText('أكبر من'); await expect(pop.locator('#rq-cf-0-gt')).toHaveValue('1000');
  // «نوع البيانات» is the drawing's own list
  await pop.locator('#rq-ty-0').click();
  await expect(page.getByRole('option')).toHaveText(['كل العملاء', 'القنوات', 'تقييم العميل', 'حالة العميل', 'إجمالي الشراء', 'عدد الأوردرات', 'التقييم التلقائي', 'تقييم الفريق', 'آخر أوردر', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد']);
  await page.keyboard.press('Escape');
  await pop.locator('[data-rq-send]').click();
  await expect(panel.locator('.ai-msg.user').last()).toContainText('العملاء › إجمالي الشراء › أكبر من 1,000 ج.م');
  // shown: the two customers who bought more than 1,000 — nothing saved yet
  await expect(last()).toContainText('البيانات جاهزة في اللينك ده'); await last().locator('[data-ai-rep-open]').click();
  const rep = page.locator('[data-rq-report]'); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(2);
  expect(await rep.locator('[data-rq-tbl] tbody tr td:first-child').allInnerTexts()).toEqual(['سلوى زيتوني', 'هدير عميل']);
  expect(await rep.innerText()).not.toMatch(/01\d{9}/);
  expect(saved()).toEqual([]);
  // «احفظ التقرير»: his approval — the form with what was built; saved on «حفظ التقرير» only
  await rep.locator('[data-rq-keep]').click();
  const f = form(page); await expect(f).toBeVisible(); await expect(f.locator('#rq-el-0')).toContainText('العملاء'); await expect(f.locator('#rq-ty-0')).toContainText('إجمالي الشراء'); await expect(f.locator('#rq-cf-0-gt')).toHaveValue('1000');
  await expect(f.locator('#rep-name')).toHaveValue('العملاء — إجمالي الشراء: أكبر من 1,000 ج.م');
  expect(saved()).toEqual([]);
  await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ التقرير — هتلاقيه في «التقارير › تقارير خدمة العملاء»' })).toBeVisible();
  expect(saved()).toHaveLength(1);
  expect(saved()[0]).toMatchObject({ name: 'العملاء — إجمالي الشراء: أكبر من 1,000 ج.م', shape: 'table', scope: 'me', home: 'reports:cs', send: null, spec: { parts: [CUST('total', ['gt:1000'])] } });
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model').toBe(0);
});
