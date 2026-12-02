import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Team tickets on real data (phase 8, docs/superpowers/plans/2026-11-05-phase-8-tickets.md): the v2 page (block 28) on IBTickets
// (0045) — the list is what tickets_select lets the member read (F all, P their role's + the ones they opened), every change goes
// through ticket_create / ticket_act (the mock applies the v2 rules like the server), the buttons follow the member's ticket roles,
// attachments go into the bucket «tickets» under the member's folder, the reports tab is in the page. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001'; const OPS_ID = '00000000-0000-4000-8000-000000000002'; const ACC_ID = '00000000-0000-4000-8000-000000000004';
const V1 = 'a0000000-0000-4000-8000-000000000001';
const at = (h) => new Date(Date.now() - h * 3600000).toISOString();
const SEED = {
  tickets: [
    { id: 1, type: 'customer', title: 'العميلة مستنية الأوردر', description: 'اتصلت مرتين', priority: 'high', assignee_role: 'الحسابات', order_number: '181668', order_id: 181668, customer: 'سلوى زيتوني', reason: 'تأخير في التسليم',
      follow_up: '2026-10-01', created_by: OPS_ID, created_by_name: 'سارة أحمد', created_by_role: 'اللوجستيك والشحن', created_at: at(30), last_update: at(29) },
    { id: 2, type: 'internal', title: 'الكرتون خلص', description: 'محتاجين كرتون شحن', priority: 'normal', assignee_role: 'اللوجستيك والشحن', status: 'in_progress', created_at: at(20), last_update: at(20) },
    { id: 3, type: 'vendor', title: 'المبتكر مابيردش', description: 'بقاله 3 أيام', priority: 'low', assignee_role: 'متابعة المبتكرين', vendor_id: V1, vendor: 'Art Craft', reason: 'مش بيرد', status: 'resolved',
      resolution_outcome: 'اتحلت المشكلة', resolution_note: 'رد', resolved_by_name: 'صفوت كمال', resolved_at: at(5), created_at: at(48), last_update: at(5) }],
  ticketEvents: [
    { ticket_id: 1, kind: 'event', at: at(30), actor: OPS_ID, actor_name: 'سارة أحمد', actor_role: 'اللوجستيك والشحن', text: 'سارة أحمد أنشأ التذكرة وعيّنها لدور «الحسابات»' },
    { ticket_id: 1, kind: 'message', at: at(29.9), actor: OPS_ID, actor_name: 'سارة أحمد', actor_role: 'اللوجستيك والشحن', text: 'اتصلت مرتين' }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, SEED);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function signIn(page, email) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function openTickets(page, email = ADMIN) {
  await signIn(page, email);
  await page.locator('.sidebar .nav-item[data-page="tickets"]').click();
  await expect(page.locator('#tickets')).toBeVisible();
  await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click(); // the owner 11 Nov: «نظرة عامة» comes first
}
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
const drawer = (page) => page.locator('.drawer');
// 0113: the status is one dropdown in the drawer's head — the working states, «تم الحل», and «مغلق» / reopening for the opener and the admin
const setStatus = async (page, d, label) => { await d.locator('[data-tk-status]').click(); await page.getByRole('menuitem', { name: label }).click(); };
async function pick(page, scope, id, label) { await scope.locator('#' + id).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); }

// the owner 11 Nov: «نظرة عامة» is the first tab — the counts, the requests by kind, and who carries the work (the open requests on each
// member's role, the busiest first); «طلباتي» in «ملفي» lists the team requests the member opened, from the account menu too
test('the owner 11 Nov: «نظرة عامة» first — the counts, the kinds, and who has the most work', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="tickets"]').click();
  await expect(page.locator('#tickets [role=tab][aria-selected="true"]')).toHaveText('نظرة عامة');
  const ov = page.locator('#tickets [data-tk-ov]');
  await expect(ov.locator('.kpi', { hasText: 'طلبات مفتوحة' })).toContainText('2');
  await expect(ov.locator('.kpi', { hasText: 'كل الطلبات' })).toContainText('3');
  const kinds = page.locator('#tickets .sec', { hasText: 'الطلبات حسب النوع' });
  await expect(kinds.locator('.bar-row-label')).toHaveText(['طلب خاص', 'مشكلة عميل', 'مشكلة مبتكر']); // the open ones first, then by name
  const people = page.locator('#tickets .tk-people .bar-row-label');
  await expect(people).toHaveText(['سارة أحمد', 'محمد علي', 'منى حسن', 'صفوت كمال', 'هدى سمير']); // one open each on their role, then by what they solved
  await expect(page.locator('#tickets .tk-people .bar-row', { hasText: 'منى حسن' })).toContainText('1 مفتوح لدوره');
  await expect(page.locator('#tickets .tk-people')).not.toContainText('مشاهد تجريبي'); // a suspended member is not in the queue
  // Safwat 1 Dec («الجدول ده ال ui بتاعه مش مظبوط»): the card is a card — its green head and its rows as wide as it (the drawer's row «في
  // الطلب» has the same class name: its flex row had turned the card into one, the head sitting short at the side) — and in a narrow
  // column (three cards a row under 1680px) the value's sentence is whole, the bar under the name and the value
  const whoBox = () => page.locator('#tickets section.tk-people').evaluate((c) => { const w = (e) => Math.round(e.getBoundingClientRect().width); const row = c.querySelector('.bar-row'); const v = row.querySelector('.bar-row-val');
    return { display: getComputedStyle(c).display, card: w(c), head: w(c.querySelector('.sec-h')), body: w(c.querySelector('.sec-b')), cut: v.scrollWidth - v.clientWidth, wrap: getComputedStyle(row).flexWrap, bar: w(row.querySelector('.bar')), row: w(row) }; });
  const size = page.viewportSize();
  for (const [width, wrap] of [[1920, 'nowrap'], [1366, 'wrap'], [1024, 'wrap']]) {
    await page.setViewportSize({ width, height: 900 });
    const b = await whoBox();
    expect([width, b.display, b.cut, b.wrap]).toEqual([width, 'block', 0, wrap]);
    expect(b.card - b.head).toBeLessThanOrEqual(2); expect(b.card - b.body).toBeLessThanOrEqual(2);
    if (wrap === 'wrap') expect(b.bar).toBe(b.row); else expect(b.bar).toBeGreaterThan(100);
  }
  await page.setViewportSize(size);
  await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click();
  await expect(page.locator('#tickets tbody tr[data-id]')).toHaveCount(3); // the meeting of 23 Nov [#6]: no «مفتوحة» on by default
});

test('the owner 11 Nov: «طلباتي» — the team requests I opened, from the account menu, a click opens the request', async ({ page }) => {
  await signIn(page, OPS);
  await page.locator('.topbar .user-btn').click();
  await page.getByRole('menuitem', { name: 'طلباتي' }).click();
  await expect(page).toHaveURL(/#profile-requests-mine$/);
  const P = page.locator('#pg-profile');
  await expect(P.locator('#tab-requests')).toHaveAttribute('aria-selected', 'true');
  await expect(P.locator('#tab-mine')).toHaveAttribute('aria-selected', 'true'); // batch 2 decision 5: the account menu opens «طلباتي» (what I opened)
  await expect(P.locator('tr[data-my-req]')).toHaveCount(1); // ticket 2 was not opened by her
  await expect(P.locator('tr[data-my-req="TKT-0001"]')).toContainText('العميلة مستنية الأوردر');
  await P.locator('#tab-all').click(); // comments plan decision 7: «الكل» is the third tab — hers and the ones on her role, open or closed
  await expect(P.locator('tr[data-my-req="TKT-0001"]')).toHaveCount(1);
  // 2026-11-29-requests-alerts.md decision 2: a press on the row opens the request over «ملفي» — its drawer, the address stays
  const hash = await page.evaluate(() => location.hash);
  await P.locator('tr[data-my-req="TKT-0001"] td').nth(1).click();
  await expect(page.locator('.drawer')).toContainText('العميلة مستنية الأوردر');
  expect(await page.evaluate(() => location.hash)).toBe(hash);
});

// the owner's comment 7 on «نسخة التعليقات» (2026-11-15-comments.md): «وحدهم خليهم يبقوا - مطلوبة مني - طلباتي - الكل»
test('comment 7 — «ملفي › طلباتي»: one row of three tabs — «مطلوبة مني» · «طلباتي» · «الكل»; the first two list the open requests, «الكل» every request of the two (open or closed) with who opened it and who has it', async ({ page }) => {
  mock.tickets.find((t) => t.id === 2).status = 'resolved'; // on her role, closed: in «الكل» only
  await signIn(page, OPS);
  await page.evaluate(() => { location.hash = 'profile-requests'; });
  const P = page.locator('#pg-profile');
  const tabs = P.locator('[role=tablist][aria-label="الطلبات"] [role=tab]');
  await expect(tabs).toHaveCount(3);
  expect((await tabs.allTextContents()).map((x) => x.replace(/\d+/g, '').trim())).toEqual(['مطلوبة مني', 'طلباتي', 'الكل']);
  await expect(P.locator('.subtab')).toHaveCount(0); // the «المفتوحة / الكل» row is gone
  await expect(P.locator('#tab-forme .cnt')).toHaveText('0'); await expect(P.locator('tr[data-my-req]')).toHaveCount(0);
  await P.locator('#tab-mine').click();
  await expect(P.locator('#tab-mine .cnt')).toHaveText('1'); await expect(P.locator('tr[data-my-req]')).toHaveCount(1);
  await P.locator('#tab-all').click();
  await expect(P.locator('#tab-all .cnt')).toHaveText('2');
  await expect(P.locator('tr[data-my-req]')).toHaveCount(2);
  await expect(P.locator('table thead th')).toHaveText(['الرقم', 'العنوان', 'النوع', 'الحالة', 'فتحها', 'المسؤول', 'آخر تحديث', '']); // 2026-11-29-requests-alerts.md decision 2: «⋮» last
  await expect(P.locator('table thead th').last()).toHaveAttribute('aria-label', 'إجراءات');
  await expect(P.locator('tr[data-my-req="TKT-0002"]')).toContainText('الكرتون خلص');
  await page.evaluate(() => { location.hash = 'profile-requests-forme'; });
  await expect(P.locator('#tab-forme')).toHaveAttribute('aria-selected', 'true');
  await page.evaluate(() => { location.hash = 'profile-requests-all'; });
  await expect(P.locator('#tab-all')).toHaveAttribute('aria-selected', 'true');
});

test('«تذاكر الفريق» is open: the tickets from the database (the meeting of 23 Nov [#6]: the resolved one too — no filter by default), the v2 columns', async ({ page }) => {
  await openTickets(page);
  const rows = page.locator('#tickets tbody tr[data-id]');
  await expect(rows).toHaveCount(3);
  await expect(page.locator('#tickets tr[data-id="TKT-0001"]')).toContainText('العميلة مستنية الأوردر');
  await expect(page.locator('#tickets tr[data-id="TKT-0001"]')).toContainText('سلوى زيتوني');
  await expect(page.locator('#tickets tr[data-id="TKT-0003"]')).toHaveCount(1);
  await expect(page.locator('#tickets')).not.toContainText('الحالة: مفتوحة');
});

test('admin opens a ticket: ticket_create with the form, the drawer on the new ticket with the server\'s timeline, an activity row without the text', async ({ page }) => {
  await openTickets(page);
  await page.getByRole('button', { name: 'فتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await m.locator('#t-title').fill('الطابعة واقفة');
  await pick(page, m, 't-type', 'طلب خاص');
  await m.locator('#t-desc').fill('سر الوصف — محتاجين حبر');
  await pick(page, m, 't-role', 'اللوجستيك والشحن');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('الطابعة واقفة');
  await expect(drawer(page)).toContainText('أنشأ الطلب وعيّنه لدور «اللوجستيك والشحن»');
  await expect(drawer(page)).toContainText('سر الوصف — محتاجين حبر');
  const w = mock.ticketWrites.find((x) => x.fn === 'ticket_create');
  expect([w.type, w.title, w.assigneeRole, w.priority]).toEqual(['internal', 'الطابعة واقفة', 'اللوجستيك والشحن', 'normal']);
  expect(mock.tickets.at(-1)).toMatchObject({ id: 4, created_by: ADMIN_ID, created_by_role: 'مدير النظام', status: 'open' });
  await expect.poll(() => mock.activityRows.filter((r) => r.action === 'ticket.create').map((r) => r.new_value)).toEqual(['TKT-0004 · internal · اللوجستيك والشحن']);
  expect(JSON.stringify(mock.activityRows)).not.toContain('سر الوصف');
  // the owner 15 Nov (page-notes plan decision 3): the page's note stays through a redraw for the server's answer (its own ping about
  // this very write drew the page again without it); «إخفاء» takes it off for good
  const pnote = page.locator('#tickets [data-page-note]');
  await expect(pnote).toContainText('اتعمل الطلب TKT-0004');
  const ping = () => page.evaluate(() => { document.dispatchEvent(new CustomEvent('ib:tickets', { detail: {} })); });
  await ping(); await ping();
  await expect(pnote).toHaveCount(1); await expect(pnote).toContainText('اتعمل الطلب TKT-0004');
  await pnote.getByRole('button', { name: 'إخفاء' }).dispatchEvent('click'); // the drawer sits over the page
  await expect(pnote).toHaveCount(0);
  await ping();
  await expect(pnote).toHaveCount(0);
});

test('a customer ticket needs the order number and a reason (the v2 validation, before any call)', async ({ page }) => {
  await openTickets(page);
  await page.getByRole('button', { name: 'فتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await m.locator('#t-title').fill('x');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(m).toContainText('اكتب رقم الأوردر');
  await expect(m).toContainText('اختار سبب المشكلة');
  expect(mock.ticketWrites).toEqual([]);
});

test('accounts (P): only its role\'s ticket; works on it (status, reply, resolve) but cannot close it — not the opener', async ({ page }) => {
  await openTickets(page, ACCOUNTS);
  await expect(page.locator('#tickets tbody tr[data-id]')).toHaveCount(1);
  await page.locator('#tickets tr[data-id="TKT-0001"]').click();
  const d = drawer(page);
  await expect(d).toContainText('اتصلت مرتين');
  await setStatus(page, d, 'جاري العمل');
  await expect(d).toContainText('غيّر الحالة من «مفتوح» إلى «جاري العمل»');
  expect(mock.tickets[0].status).toBe('in_progress');
  await d.locator('.tk-reply textarea').fill('كلمنا المبتكر');
  await d.getByRole('button', { name: 'إرسال' }).click();
  await expect(d.locator('.tk-msg', { hasText: 'كلمنا المبتكر' })).toHaveCount(1);
  await d.locator('[data-tk-status]').click();
  await expect(page.locator('[data-tk-st="closed"]')).toHaveCount(0); // not the opener: no «إغلاق نهائي» in the list
  await page.locator('[data-tk-st="resolved"]').click();
  const r = modal(page, 'تم حل الطلب؟');
  await r.getByRole('button', { name: 'تأكيد الحل' }).click();
  await expect(r).toContainText('اختار نتيجة الحل');
  await pick(page, r, 'r-out', 'اتحلت المشكلة');
  await r.getByRole('button', { name: 'تأكيد الحل' }).click();
  await expect(d).toContainText('حوّل الطلب إلى «تم الحل» — اتحلت المشكلة');
  expect(mock.tickets[0]).toMatchObject({ status: 'resolved', resolved_by: ACC_ID });
  await expect(d.locator('button[data-tk-status]')).toHaveCount(0); // resolved and not the opener: nothing left to pick — the status is a plain pill
});

test('ops (the opener of TKT-0001, not its role): no work buttons, closes it, then reopens it with a reason', async ({ page }) => {
  await openTickets(page, OPS);
  await page.locator('#tickets tr[data-id="TKT-0001"]').click();
  const d = drawer(page);
  await expect(d).toContainText('العميلة مستنية الأوردر');
  await d.locator('[data-tk-status]').click();
  await expect(page.locator('[data-tk-st="in_progress"]')).toHaveCount(0); // the opener, not the role: no working states
  await expect(page.locator('[data-tk-st="resolved"]')).toHaveCount(0);
  await page.locator('[data-tk-st="closed"]').click();
  await modal(page, 'إغلاق نهائي').getByRole('button', { name: 'إغلاق نهائي' }).click();
  await expect(d).toContainText('قفل الطلب نهائيًا');
  await expect(d.locator('.tk-reply')).toHaveCount(0); // a closed ticket takes no reply
  await d.getByRole('button', { name: 'إعادة فتح' }).click(); // on the closed note (the opener / admin only)
  const o = modal(page, 'إعادة فتح الطلب');
  await o.getByRole('button', { name: 'إعادة الفتح' }).click();
  await expect(o).toContainText('اكتب سبب إعادة الفتح');
  await o.locator('#o-reason').fill('العميلة لسه ما استلمتش');
  await o.getByRole('button', { name: 'إعادة الفتح' }).click();
  await expect(d).toContainText('أُعيد فتحه (×1) — السبب: العميلة لسه ما استلمتش · رجع لدور «الحسابات»');
  expect(mock.tickets[0]).toMatchObject({ status: 'open', reopen_count: 1 });
  // ops works on its own roles' ticket (اللوجستيك والشحن)
  await d.getByRole('button', { name: 'إغلاق' }).first().click();
  await page.locator('#tickets tr[data-id="TKT-0002"]').click();
  await drawer(page).locator('[data-tk-status]').click();
  await expect(page.locator('[data-tk-st="resolved"]')).toBeVisible();
});

// comments decision 61 («و اضافة كل الفلاتر الناقصة في كل الويبسايت»): the requests filter also has «الموظف» — the member the request is
// with, or «كل الدور» — and «فاتح الطلب»; a pick narrows the table and shows as a chip, and «مسح الفلاتر» brings every request back
test('comment 61 — the requests filter: «الموظف» and «فاتح الطلب» narrow the table and show as chips', async ({ page }) => {
  const t2 = mock.tickets.find((t) => t.id === 2); t2.assignee_member = OPS_ID; t2.assignee_member_name = 'سارة أحمد';
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="tickets"]').click();
  await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click();
  const rows = page.locator('#tickets tbody tr[data-id]');
  await expect(rows).toHaveCount(3); // the meeting of 23 Nov [#6]: every request, no «مفتوحة» on by default
  await page.locator('#tickets [data-fm-btn]').first().click();
  const menu = page.locator('[data-fm-menu]');
  await expect(menu.locator('[data-fm-tab]')).toContainText(['الحالة', 'النوع', 'الأولوية', 'المسؤول', 'الموظف', 'فاتح الطلب']);
  await menu.locator('[data-fm-tab="member"]').click();
  await expect(menu.locator('[data-fm^="member:"]')).toHaveCount(2); // «كل الدور» and the one member a request is with
  await menu.locator('[data-fm="member:سارة أحمد"]').click();
  await menu.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(1);
  await expect(page.locator('#tickets tr[data-id="TKT-0002"]')).toBeVisible();
  await expect(page.locator('#tickets [data-af-chip="member:سارة أحمد"]')).toBeVisible();
  // who opened it: the customer request was opened by the ops member, the internal one by the admin
  await page.locator('#tickets [data-fm-btn]').first().click();
  await menu.locator('[data-fm-tab="member"]').click();
  await menu.locator('[data-fm="member:سارة أحمد"]').click();
  await menu.locator('[data-fm-tab="by"]').click();
  await menu.locator('[data-fm="by:سارة أحمد"]').click();
  await menu.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(rows).toHaveCount(1);
  await expect(page.locator('#tickets tr[data-id="TKT-0001"]')).toBeVisible();
  await expect(page.locator('#tickets [data-af-chip="by:سارة أحمد"]')).toBeVisible();
  await page.locator('#tickets [data-af-clear]').click();
  await expect(rows).toHaveCount(3); // every request — the resolved one too
});

test('bulk: priority for the selected tickets, one RPC each', async ({ page }) => {
  await openTickets(page);
  await page.locator('#tickets [data-bulk-box="TKT-0001"]').click();
  await page.locator('#tickets [data-bulk-box="TKT-0002"]').click();
  await page.locator('#tickets .bulk-bar').getByRole('button', { name: 'الأولوية' }).click(); // B5: the filter row has a «الأولوية» dropdown too
  const m = modal(page, 'تغيير الأولوية');
  await pick(page, m, 'v', 'عاجل');
  await m.getByRole('button', { name: 'طبّق' }).click();
  await expect.poll(() => mock.ticketWrites.filter((x) => x.action === 'update').map((x) => [x.id, x.priority])).toEqual([[1, 'urgent'], [2, 'urgent']]);
});

test('the reports tab: open / overdue / average from the loaded tickets, by role', async ({ page }) => {
  await openTickets(page);
  await page.getByRole('tab', { name: /التقارير/ }).click();
  const tiles = page.locator('#tickets .cards');
  await expect(tiles).toContainText('طلبات مفتوحة');
  await expect(tiles.locator('.kpi', { hasText: 'طلبات مفتوحة' })).toContainText('2');
  await expect(tiles.locator('.kpi', { hasText: 'متأخرة عن موعد المتابعة' })).toContainText('1');
  await expect(page.locator('#tickets')).toContainText('حسب المسؤول');
});

test('attachments: an image uploaded into tickets/<my uid>/, carried by the new ticket, shown in the drawer; an HTML file refused', async ({ page }) => {
  await openTickets(page);
  await page.getByRole('button', { name: 'فتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await m.locator('#t-title').fill('صورة الكسر');
  await pick(page, m, 't-type', 'طلب خاص');
  await m.locator('#t-desc').fill('الصورة مرفقة');
  await pick(page, m, 't-role', 'الحسابات');
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await m.locator('[data-tk-file]').setInputFiles([{ name: 'break.png', mimeType: 'image/png', buffer: PNG }, { name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<b>x</b>') }]);
  await expect(m.locator('.tk-file', { hasText: 'break.png' })).toBeVisible();
  await expect(m).toContainText('page.html');
  await expect(m).toContainText('أو PDF بس');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('مرفقات الطلب');
  const w = mock.ticketWrites.find((x) => x.fn === 'ticket_create');
  expect(w.attachments.length).toBe(1);
  expect(w.attachments[0].path).toMatch(new RegExp('^' + ADMIN_ID + '/[a-z0-9]+-break\\.png$'));
  expect([...mock.ticketObjects.keys()]).toEqual([w.attachments[0].path]);
  expect(mock.tickets.at(-1).attachments[0]).toMatchObject({ type: 'image/png', name: 'break.png' });
  await expect(drawer(page).locator('img.tk-thumb')).toHaveCount(1);
});

// ---------------------------------------------------------------- T6: the links (decisions 3 + 11) and the live bell (decision 9)
const bell = (page) => page.getByRole('dialog', { name: 'الإشعارات' });

test('orders: the open-ticket chip on the order opens its tickets; «افتح تذكرة» from the order menu fills the customer ticket', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="orders"]').click();
  const chip = page.locator('#orders [data-tk-order="181668"]').first();
  await expect(chip).toHaveText('1 طلب');
  await chip.click();
  await expect(page.locator('#tickets')).toBeVisible();
  await expect(page.locator('#tickets input[type=search]')).toHaveValue('181668');
  await expect(page.locator('#tickets tbody tr[data-id]')).toHaveCount(1);
  await page.locator('.sidebar .nav-item[data-page="orders"]').click();
  await page.locator('#orders [data-more="o:180686"]').first().click();
  await page.getByRole('menuitem', { name: 'افتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await expect(m.locator('#t-order')).toHaveValue('180686');
  await m.locator('#t-title').fill('العميلة عايزة تغيّر المقاس');
  await m.locator('#t-desc').fill('اتصلت النهارده');
  await pick(page, m, 't-reason', 'أخرى');
  await pick(page, m, 't-role', 'خدمة العملاء');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('العميلة عايزة تغيّر المقاس');
  expect(mock.tickets.at(-1)).toMatchObject({ type: 'customer', order_number: '180686', order_id: 180686, customer: 'هدير عميل' });
});

test('makers: «إنشاء تذكرة» from the maker drawer is a maker ticket on that maker; the drawer counts the open ones', async ({ page }) => {
  mock.tickets[2].status = 'open'; // TKT-0003 on Art Craft, open again
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'makers/' + 'a0000000-0000-4000-8000-000000000001'; });
  const vd = page.locator('.drawer');
  await expect(vd).toContainText('Art Craft');
  await vd.getByRole('tab', { name: /الأوردرات|البيانات|المعلومات/ }).first().click().catch(() => {});
  await expect(vd).toContainText('TKT-0003');
  await vd.getByRole('button', { name: 'إنشاء طلب' }).first().click(); // decision 66
  const m = modal(page, 'طلب جديد');
  await expect(m.locator('#t-vendor')).toContainText('Art Craft');
  await m.locator('#t-title').fill('الشحنة متأخرة');
  await m.locator('#t-desc').fill('بقالها أسبوع');
  await pick(page, m, 't-reason', 'تأخير تسليم');
  await pick(page, m, 't-role', 'متابعة المبتكرين');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('الشحنة متأخرة');
  expect(mock.tickets.at(-1)).toMatchObject({ type: 'vendor', vendor_id: V1, vendor: 'Art Craft', reason: 'تأخير تسليم' });
});

test('customer service: «تحويل لتذكرة» from the conversation links the customer and the conversation; the panel lists the customer\'s tickets', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  await page.evaluate(() => { location.hash = 'cs-inbox'; });
  const P = page.locator('#pg-cs');
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  await expect(P.locator('.cs-panel')).toContainText('الطلبات');
  await P.locator('.cs-ch').getByRole('button', { name: 'المزيد' }).click();
  await page.getByRole('menuitem', { name: 'تحويل لطلب' }).click();
  const m = modal(page, 'طلب جديد');
  await expect(m).toContainText('الطلب هيتربط بمحادثة خدمة العملاء مع سلوى زيتوني');
  await m.locator('#t-title').fill('سؤال عن ميعاد التسليم');
  await m.locator('#t-desc').fill('العميلة سألت على الشات');
  await pick(page, m, 't-reason', 'تأخير في التسليم');
  await pick(page, m, 't-role', 'متابعة المبتكرين');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('سؤال عن ميعاد التسليم');
  const t = mock.tickets.at(-1);
  expect([t.cs_conversation_id, t.order_number, t.customer]).toEqual([mock.cs.conversations[0].id, '181668', 'سلوى زيتوني']);
  expect(t.cs_customer_id).toBeTruthy();
  await expect(drawer(page).getByRole('button', { name: 'فتح المحادثة' })).toBeVisible();
  await drawer(page).getByRole('button', { name: 'فتح المحادثة' }).click();
  await expect(P.locator('.cs-panel')).toContainText(mock.tickets.at(-1).id === 4 ? 'TKT-0004' : 'TKT-');
});

test('the bell: a new ticket for my role and a reply by someone else reach it live; opening the ticket takes it off', async ({ page }) => {
  await openTickets(page, ACCOUNTS);
  await expect.poll(() => page.evaluate(() => window.IBTickets.state())).toBe('ready');
  expect(await page.evaluate(() => window.IBTickets.bell())).toEqual([]); // the baseline is now: the seeded history does not flood the bell
  expect(mock.prefs.filter((r) => r.key === 'tickets.seen')).toEqual([]); // and nothing is written for it at sign-in
  const now = new Date(Date.now() + 1000).toISOString();
  mock.tickets.push({ ...mock.tickets[0], id: 9, title: 'تذكرة جديدة للحسابات', created_by: OPS_ID, created_at: now, last_update: now, status: 'open', reopen_count: 0, follow_up: null, attachments: [] });
  mock.ticketEvents.push({ id: 90, ticket_id: 9, kind: 'event', at: now, actor: OPS_ID, actor_name: 'سارة أحمد', actor_role: 'اللوجستيك والشحن', text: 'سارة أحمد أنشأ التذكرة وعيّنها لدور «الحسابات»', old_value: null, new_value: null, attachments: [] },
    { id: 91, ticket_id: 1, kind: 'message', at: now, actor: OPS_ID, actor_name: 'سارة أحمد', actor_role: 'اللوجستيك والشحن', text: 'العميلة اتصلت تاني', old_value: null, new_value: null, attachments: [] });
  await page.evaluate(() => window.IBTickets.load()); // the live ping (no Realtime socket in the mock) = one load()
  await page.locator('.notif-btn').click();
  await bell(page).locator('.ntf-nav-item', { has: page.locator('.lbl', { hasText: /^طلبات الفريق$/ }) }).click(); // the owner 16 Nov: the team requests' own group
  await expect(bell(page).locator('.ntf-item', { hasText: 'TKT-0009' })).toContainText('طلب جديد لدور «الحسابات» من سارة أحمد');
  await expect(bell(page).locator('.ntf-item', { hasText: 'TKT-0001' }).first()).toContainText('رد من سارة أحمد: العميلة اتصلت تاني');
  await bell(page).locator('.ntf-item', { hasText: 'TKT-0009' }).click();
  await expect(drawer(page)).toContainText('تذكرة جديدة للحسابات');
  await expect.poll(() => page.evaluate(() => (window.IBPrefs.get('tickets.seen') || { ids: {} }).ids['9'])).toBe(90);
  await expect.poll(() => page.evaluate(() => window.IBTickets.bell().map((b) => b.id))).toEqual(['TKT-0001']);
});

test('decision 19: «رقم الأوردر» lists the matching orders as it is typed (number or customer); a pick fills the number and the customer', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item[data-page="orders"]').click(); // the orders are loaded
  await expect(page.locator('#orders [data-more="o:180686"]').first()).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="tickets"]').click();
  await page.getByRole('button', { name: 'فتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await m.locator('#t-order').fill('هدير');
  const opt = m.locator('[data-tk-pick="180686"]');
  await expect(opt).toContainText('هدير عميل');
  await expect(m.locator('[data-tk-pick]')).toHaveCount(1);
  await opt.click();
  await expect(m.locator('#t-order')).toHaveValue('180686');
  await expect(m.locator('[data-tk-pick]')).toHaveCount(0);
  await m.locator('#t-order').fill('1816');
  await expect(m.locator('[data-tk-pick="181668"]')).toBeVisible();
  await m.locator('#t-order').press('Enter');
  await expect(m.locator('#t-order')).toHaveValue('181668');
  await m.locator('#t-title').fill('اختيار من القايمة');
  await m.locator('#t-desc').fill('x');
  await pick(page, m, 't-reason', 'أخرى');
  await pick(page, m, 't-role', 'الحسابات');
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  await expect(drawer(page)).toContainText('اختيار من القايمة');
  expect(mock.ticketWrites.find((x) => x.fn === 'ticket_create')).toMatchObject({ orderId: '181668', customer: 'سلوى زيتوني' });
});

test('owner 16 Nov — the bell: «طلبات الفريق» is the requests\' group and «مهام» lists what the system asks of the member (the same as «ملفي › مهامي»)', async ({ page }) => {
  await openTickets(page, ADMIN); // the admin has system tasks (the unconfirmed orders, the open requests); a member without any sees no «مهام»
  await expect.poll(() => page.evaluate(() => window.IBTickets.state())).toBe('ready');
  const auto = await page.evaluate(() => window.IBPages.all().profile.api.autoTasks().map((t) => t.title));
  await page.locator('.notif-btn').click();
  const labels = await bell(page).locator('.ntf-nav-item .lbl').allTextContents();
  expect(labels).toContain('طلبات الفريق');
  expect(labels).toContain('مهام');
  expect(labels.indexOf('مهام')).toBe(labels.indexOf('طلبات الفريق') + 1);
  await bell(page).locator('.ntf-nav-item', { has: page.locator('.lbl', { hasText: /^مهام$/ }) }).click();
  expect(auto.length).toBeGreaterThan(0);
  await expect(bell(page).locator('.ntf-item').first()).toContainText(auto[0]);
});

// ---------------------------------------------------------------- 0113 (the owner 16 Nov): the request as a chat — a group, bubbles, voice
const groupTicket = (o) => Object.assign({}, mock.tickets[1], { id: 9, type: 'internal', title: 'جروب المرتجعات', description: 'نراجع المرتجعات سوا', priority: 'normal', assignee_role: 'خدمة العملاء', assignee_member: null, assignee_member_name: null,
  members: [ACC_ID], status: 'open', created_by: ADMIN_ID, created_by_name: 'صفوت كمال', created_by_role: 'مدير النظام', created_at: at(3), last_update: at(3), attachments: [], reopen_count: 0, resolution_outcome: null }, o || {});

test('0113 — a new request takes people (a group): «أعضاء في الطلب» goes to ticket_create', async ({ page }) => {
  await openTickets(page);
  await page.getByRole('button', { name: 'فتح طلب' }).click();
  const m = modal(page, 'طلب جديد');
  await m.locator('#t-title').fill('نراجع المرتجعات');
  await pick(page, m, 't-type', 'طلب خاص');
  await m.locator('#t-desc').fill('كلنا نشوفه');
  await pick(page, m, 't-role', 'الحسابات');
  await m.locator('[data-mp-btn="t-members"]').click();
  await page.locator('[data-mp-menu="t-members"] [data-mp-opt="' + OPS_ID + '"]').click();
  await page.locator('[data-mp-menu="t-members"] [data-mp-done]').click();
  await m.getByRole('button', { name: 'إنشاء الطلب' }).click();
  // the click sends the request; it reaches the server a moment later on a busy machine
  await expect.poll(() => (mock.ticketWrites.find((x) => x.fn === 'ticket_create') || {}).members).toEqual([OPS_ID]);
  expect(mock.tickets.at(-1).members).toEqual([OPS_ID]);
  await expect(drawer(page).locator('[data-tk-member="' + OPS_ID + '"]')).toContainText('سارة أحمد');
  await expect(drawer(page).locator('[data-tk-people]')).toHaveCSS('display', 'flex'); // the row «في الطلب» keeps its own layout (1 Dec)
  await expect(drawer(page)).toContainText('ضاف للطلب: سارة أحمد');
});

test('0113 — a member of the group (accounts, not the role) sees it, works it, adds people, cannot take others out or close it, and leaves', async ({ page }) => {
  mock.tickets.push(groupTicket());
  mock.ticketEvents.push({ id: 90, ticket_id: 9, kind: 'message', at: at(3), actor: ADMIN_ID, actor_name: 'صفوت كمال', actor_role: 'مدير النظام', text: 'نراجع المرتجعات سوا', old_value: null, new_value: null, attachments: [] });
  await openTickets(page, ACCOUNTS);
  await expect(page.locator('#tickets tbody tr[data-id]')).toHaveCount(2); // its role's + the group's
  await page.locator('#tickets tr[data-id="TKT-0009"]').click();
  const d = drawer(page);
  await expect(d.locator('[data-tk-member="' + ACC_ID + '"]')).toContainText('(أنت)');
  await setStatus(page, d, 'جاري العمل');
  await expect.poll(() => mock.tickets.find((t) => t.id === 9).status).toBe('in_progress');
  await d.locator('[data-tk-status]').click();
  await expect(page.locator('[data-tk-st="closed"]')).toHaveCount(0); // closing stays the opener's and the admin's
  await page.keyboard.press('Escape');
  await d.locator('[data-tk-add-members]').click();
  const a = modal(page, 'إضافة أعضاء للطلب');
  await a.locator('[data-mp-btn="tk-add-members"]').click();
  await page.locator('[data-mp-menu="tk-add-members"] [data-mp-opt="' + OPS_ID + '"]').click();
  await page.locator('[data-mp-menu="tk-add-members"] [data-mp-done]').click();
  await a.locator('[data-tk-add-ok]').click();
  await expect.poll(() => mock.tickets.find((t) => t.id === 9).members).toEqual([ACC_ID, OPS_ID]);
  await expect(d.locator('[data-tk-member="' + OPS_ID + '"]')).toBeVisible();
  await expect(d.locator('[data-tk-member="' + OPS_ID + '"] .icon-btn')).toHaveCount(0); // not the opener: no × on someone else
  await d.locator('[data-tk-member="' + ACC_ID + '"] .icon-btn').click();
  await modal(page, 'تخرج من الطلب؟').getByRole('button', { name: 'اخرج' }).click();
  await expect.poll(() => mock.tickets.find((t) => t.id === 9).members).toEqual([OPS_ID]);
  await expect(page.locator('#tickets tr[data-id="TKT-0009"]')).toHaveCount(0);
});

test('0113 — the chat: mine on the right in beige, the others on the left in green; a day line between days', async ({ page }) => {
  await openTickets(page);
  await page.locator('#tickets tr[data-id="TKT-0001"]').click();
  const d = drawer(page);
  const other = d.locator('.tk-bub.is-other', { hasText: 'اتصلت مرتين' });
  await expect(other).toBeVisible();
  await expect(other).toContainText('سارة أحمد');
  await d.locator('.tk-reply textarea').fill('هكلمها دلوقتي');
  await d.locator('[data-tk-send]').click();
  const mine = d.locator('.tk-bub.is-mine', { hasText: 'هكلمها دلوقتي' });
  await expect(mine).toBeVisible();
  const look = (l) => l.evaluate((el) => { const b = el.querySelector('.tk-bub-b'); const r = el.getBoundingClientRect(); const p = el.parentElement.getBoundingClientRect(); return { bg: getComputedStyle(b).backgroundColor, right: Math.round(p.right - r.right), left: Math.round(r.left - p.left) }; });
  const o = await look(other); const m2 = await look(mine);
  expect(o.bg).toBe('rgb(0, 86, 66)'); // green
  expect(m2.bg).toBe('rgb(245, 237, 220)'); // beige
  expect(m2.right).toBeLessThan(4); // mine hugs the right
  expect(o.left).toBeLessThan(4); // the others hug the left
  await expect(d.locator('.tk-day')).not.toHaveCount(0);
  await expect(mine).not.toContainText('صفوت كمال'); // no name on my own bubble
});

test('voice notes removed (the owner 17 Nov — «شيل الريكورد و الفويس نوتس من طلبات الفريق خالص»): no microphone, and an old voice note shows nothing', async ({ page }) => {
  await openTickets(page);
  await page.locator('#tickets tr[data-id="TKT-0001"]').click();
  const d = drawer(page);
  await expect(d.locator('[data-tk-send]')).toBeVisible();
  await expect(d.locator('[data-vr-start], [data-vr], [data-tk-take]')).toHaveCount(0);
  const before = await d.locator('.tk-bub').count();
  mock.ticketObjects.set(ADMIN_ID + '/old-voice.webm', { type: 'audio/webm', size: 3000, by: ADMIN_ID }); // a voice note sent before the recorder went
  const r = await page.evaluate((p) => window.IBTickets.reply('TKT-0001', '', [{ path: p, name: 'رسالة صوتية', type: 'audio/webm', size: 3000, duration: 4 }]), ADMIN_ID + '/old-voice.webm');
  expect(r.ok).toBe(true);
  await expect.poll(() => mock.ticketWrites.filter((x) => x.action === 'reply').length).toBe(1);
  await page.waitForTimeout(400);
  await expect(d.locator('.tk-bub')).toHaveCount(before); // a message that was only a voice note has no bubble
  await expect(d.locator('[data-voice], .vn')).toHaveCount(0);
});
