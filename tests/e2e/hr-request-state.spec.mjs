import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday } from './hr-mock.mjs';

// Safwat 28 Nov (docs/superpowers/plans/2026-11-28-hr-requests.md decisions 2 and 3): «في حالة طلبات الاجازة او السلفة او الراحة بتبقا الحالات
// مفتوح و مرفوض و مقبول و المفروض اي طلب يحصل علي السيستم بناء علي الادورار يجي في التنبيهات و يبقا فيه موافقة او رفض» · «و هنا المفروض يبان
// قبول او رفض … و هنا بدل افتح طلبات الفريق تبقا افتح تفاصيل الطلب و لو كان مشكلة اقدر اغير حالتو و لو طلب في موافقة او رفض يطلعولي بحيث
// المستخدم يقدر ياخد اكشن علي حالة الطلبات ايناكان نوعها». An HR request's team request reads «مفتوح / مقبول / مرفوض» (the list, «ملفي ›
// طلباتي», the drawer), its decider answers from the drawer's status menu and from the alert's popup; a problem's status is set from the
// popup too. Mock only.
const OPS = 'ops.dev@ibtekr.local'; const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(() => { test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)'); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const switchTo = async (page, email) => { await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.IBAuth.signOut('local'); })]); await signIn(page, email); };
const modal = (page, title) => page.locator('.modal[role=dialog]', { hasText: title }).last();
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const workday = (n) => { let d = addDays(hrToday(), n); while ([5, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = addDays(d, 1); return d; }; // not a Friday / Saturday
// a leave filed by the signed-in member (the HR page's own write — its team request opens for the direct manager's role)
async function fileLeave(page, day, note) {
  const r = await page.evaluate(([d, n]) => window.IBHR.request({ type: 'إجازة عارضة', from: d, to: d, note: n }), [day, note || '']);
  expect(r.ok).toBe(true); expect(r.ticket).toMatch(/^TKT-\d{4}$/); return r;
}
const hrSeen = (page, id) => expect.poll(() => page.evaluate((k) => !!(window.IBHR.data.requests || []).find((r) => r.id === k && r.ticket) && !!window.IBTickets.get((window.IBHR.data.requests || []).find((r) => r.id === k).ticket), id)).toBe(true);

test('decision 2: an HR request\'s team request reads «مفتوح» → «مقبول» / «مرفوض» in the list, «ملفي › طلباتي» and the drawer; its decider answers from the drawer\'s status menu', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  await signIn(page, OPS);
  const a = await fileLeave(page, workday(9)); const b = await fileLeave(page, workday(16), 'تاني');
  await hrSeen(page, a.id); await hrSeen(page, b.id);
  // her own requests: «مفتوح» in the list and in «طلباتي»; her drawer shows the state with no menu (she does not decide it)
  await page.evaluate(() => { location.hash = 'tickets'; }); await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click();
  await expect(page.locator('#tickets tr[data-id="' + a.ticket + '"] [data-req-state]')).toHaveText('مفتوح');
  await page.evaluate((c) => { location.hash = 'tickets/' + c; }, a.ticket);
  await expect(page.locator('.drawer-h [data-req-state="open"]')).toHaveText('مفتوح');
  await expect(page.locator('.drawer-h button[data-req-state]')).toHaveCount(0);
  await expect(page.locator('.drawer-h [data-tk-status="open"]').first()).toHaveText('مفتوح');
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = 'profile-requests-mine'; });
  await expect(page.locator('#pg-profile [data-my-req="' + a.ticket + '"] [data-req-state]')).toHaveText('مفتوح');
  // her manager (the admin): the menu has the request's own states, not the team request's
  await switchTo(page, ADMIN); await hrSeen(page, a.id);
  await page.evaluate((c) => { location.hash = 'tickets/' + c; }, a.ticket);
  const trig = page.locator('.drawer-h button[data-req-state="open"]'); await expect(trig).toBeVisible(); await trig.click();
  await expect(page.locator('.tk-st-menu .tk-st-l')).toHaveText(['مفتوح', 'مقبول', 'مرفوض']);
  await expect(page.locator('.tk-st-menu [data-tk-st="in_progress"]')).toHaveCount(0);
  await page.locator('.tk-st-menu [data-tk-st="yes"]').click();
  await expect.poll(() => mock.hr.requests.find((r) => 'HR-' + String(r.id).padStart(4, '0') === a.id).status).toBe('موافق');
  await expect(page.locator('.drawer-h [data-req-state="yes"]')).toHaveText('مقبول');
  await expect(page.locator('.drawer-h button[data-req-state]')).toHaveCount(0); // decided: read only
  await page.keyboard.press('Escape'); await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click();
  await expect(page.locator('#tickets tr[data-id="' + a.ticket + '"] [data-req-state]')).toHaveText('مقبول');
  // the second: «مرفوض» asks the HR page's own reason, then reads «مرفوض»
  await page.evaluate((c) => { location.hash = 'tickets/' + c; }, b.ticket);
  await page.locator('.drawer-h button[data-req-state="open"]').click(); await page.locator('.tk-st-menu [data-tk-st="no"]').click();
  const f = modal(page, 'رفض طلب ' + b.id); await expect(f).toBeVisible();
  await f.locator('#reason').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'الفريق هيبقى ناقص' }).first().click();
  await f.getByRole('button', { name: 'رفض الطلب' }).click();
  await expect.poll(() => mock.hr.requests.find((r) => 'HR-' + String(r.id).padStart(4, '0') === b.id).status).toBe('مرفوض');
  await expect(page.locator('.drawer-h [data-req-state="no"]')).toHaveText('مرفوض');
});

test('decision 3: a request\'s alert — «موافقة» / «رفض» on its first screen for its decider and «افتح تفاصيل الطلب» (no «افتح طلبات الفريق»); a problem\'s status changes from its details', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { tickets: [{ id: 1, type: 'internal', title: 'الطابعة مش شغالة', description: 'الطابعة اللي في المخزن', priority: 'high', assignee_role: 'مدير النظام', status: 'open' }] });
  await signIn(page, OPS);
  const a = await fileLeave(page, workday(9)); await hrSeen(page, a.id);
  // her own request's alert: no decision for her, she can take it back
  const openAlert = (al) => page.evaluate((x) => window.IBAlertPopup.open(x, { lv: 'important', when: 'من 5 دقايق' }), al);
  const leaveAlert = { id: 'al-1', title: 'طلب إجازة — سارة أحمد', entity: 'tickets', entityId: 'req:' + Number(a.id.slice(3)), body: 'سارة أحمد طلب إجازة عارضة' };
  await openAlert(leaveAlert);
  let pop = page.locator('[data-alert-popup="al-1"]');
  await expect(pop.locator('[data-ap-req="open"]')).toContainText('مفتوح'); await expect(pop.locator('[data-ap-approve]')).toHaveCount(0);
  await pop.locator('[data-ap-act="request"]').click(); await expect(pop.locator('[data-ap-cancel]')).toBeVisible(); await expect(pop).toContainText('مستني قرار المدير المباشر');
  await page.keyboard.press('Escape'); await expect(pop).toHaveCount(0);
  // her manager: the decision on the first screen
  await switchTo(page, ADMIN); await hrSeen(page, a.id);
  await openAlert(leaveAlert);
  pop = page.locator('[data-alert-popup="al-1"]');
  await expect(pop.locator('[data-ap-req="open"]')).toContainText('إجازة عارضة');
  await expect(pop.locator('[data-ap-approve]')).toHaveText('موافقة'); await expect(pop.locator('[data-ap-reject]')).toHaveText('رفض');
  await expect(pop.getByRole('button', { name: 'افتح تفاصيل الطلب' })).toBeVisible(); await expect(pop.getByText('افتح «طلبات الفريق»')).toHaveCount(0);
  await pop.locator('[data-ap-act="request"]').click();
  await expect(pop.locator('[data-ap-request]')).toContainText(a.ticket); await expect(pop.locator('.ap-kv')).toContainText('إجازة عارضة');
  await pop.locator('[data-ap-approve]').click();
  await expect.poll(() => mock.hr.requests.find((r) => 'HR-' + String(r.id).padStart(4, '0') === a.id).status).toBe('موافق');
  await expect(pop.locator('[data-ap-request] .ap-chip').first()).toHaveText('مقبول'); await expect(pop.locator('[data-ap-approve]')).toHaveCount(0); // the popup follows the decision
  await page.keyboard.press('Escape');
  // a problem: «افتح تفاصيل الطلب» is the first action; its status from the details, then the whole request over the page
  await openAlert({ id: 'al-2', title: 'طلب جديد لـ مدير النظام', entity: 'tickets/TKT-0001', entityId: 't:1', body: 'الطابعة مش شغالة' });
  pop = page.locator('[data-alert-popup="al-2"]');
  await expect(pop.locator('[data-ap-approve]')).toHaveCount(0);
  await expect(pop.locator('[data-ap-act="request"]')).toHaveText('افتح تفاصيل الطلب');
  await pop.locator('[data-ap-act="request"]').click();
  await expect(pop.locator('[data-ap-request]')).toContainText('الطابعة مش شغالة'); await expect(pop.locator('.ap-kv')).toContainText('مدير النظام');
  await pop.locator('#ap-tk-st').selectOption('in_progress');
  await expect.poll(() => mock.tickets.find((t) => t.id === 1).status).toBe('in_progress');
  await expect(pop.locator('#ap-tk-st')).toHaveValue('in_progress');
  await pop.locator('#ap-tk-st').selectOption('resolved'); // «تم الحل» asks its outcome first
  const res = modal(page, 'تم حل الطلب TKT-0001'); await res.locator('#outcome').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'اتحلت المشكلة' }).first().click();
  await res.getByRole('button', { name: 'تأكيد الحل' }).click();
  await expect.poll(() => mock.tickets.find((t) => t.id === 1).status).toBe('resolved');
  const hash = await page.evaluate(() => location.hash);
  await pop.locator('[data-ap-full]').click(); await expect(pop).toHaveCount(0);
  await expect(page.locator('.drawer-h')).toContainText('الطابعة مش شغالة'); // its drawer over the page the member is on
  expect(await page.evaluate(() => location.hash)).toBe(hash);
});
