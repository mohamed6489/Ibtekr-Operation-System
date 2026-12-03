import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec (docs/superpowers/plans/2026-12-03-alert-timing.md, 0212): «وقت الإرسال» one list — «لحظي» · «ميعاد محدد» · «ميعاد ويوم
// محدد» (the hour and days of the month from 1 to 29, sent on each of them every month) — and «مرات التكرار» its own section under it; the
// monthly evaluation has no «قبلها بكام يوم» (a new one starts on day 28); after the roles «المستوى» — «الكل» · «مدير» · «موظف», «الكل» for
// every alert saved before — on the card when it is not everyone, and the bell shows a member the sub-sections whose rules reach him at
// his level. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS_ID = '00000000-0000-4000-8000-000000000002';
const M1 = '00000000-0000-4000-8000-0000000007b1'; const S1 = '00000000-0000-4000-8000-0000000007b2'; const S2 = '00000000-0000-4000-8000-0000000007b3';
const RULE = (x) => ({ section_id: S1, repeat: '24h', show: 'until_state', hours: 0, roles: ['ops'], channels: ['bell'], mode: 'single', conds: [], ...x });
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'العمليات والشحن', sort: 0 }, { id: S1, parent_id: M1, name: 'جاهز للشحن', sort: 0 }, { id: S2, parent_id: M1, name: 'التجميع', sort: 1 }],
  rules: [RULE({ id: 'r1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', roles: ['admin', 'ops'] }),
    RULE({ id: 'r2', section_id: S2, name: 'تجميع أوردر عدّى مدته', element: 'inventory', type: 'consolidation', state: 'late', at: '10:00', roles: ['admin', 'ops'] })],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, who, hash) {
  await page.goto('/');
  await page.fill('#lg-id', who); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (!hash) return;
  await page.evaluate((x) => { location.hash = x; }, hash);
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}
const rule = (page, id) => page.locator('[data-nr-tree] [data-nr-rule="' + id + '"]');
async function edit(page, id) {
  await rule(page, id).locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
async function pick(page, form, id, label) {
  await form.locator('#' + id).click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await expect(form.locator('#' + id)).toContainText(label);
}
const saved = (id) => mock.notif.rules.find((r) => r.id === id);

test('«ميعاد ويوم محدد»: the hour and days of the month 1–29 (more than one), «مرات التكرار» says every month; none picked = nothing saved; back to «ميعاد محدد» = every 24 hours', async ({ page }) => {
  await signIn(page, ADMIN, 'settings-notifications');
  const form = await edit(page, 'r1');
  await pick(page, form, 'nr-when', 'ميعاد ويوم محدد');
  await expect(form.locator('#nr-when')).toBeFocused(); // the form drew again and the list kept the focus
  const days = form.locator('[data-nr-days] [data-nr-day]');
  await expect(days).toHaveCount(29);
  await expect(days.first()).toHaveText('1'); await expect(days.last()).toHaveText('29'); // no 30 or 31: every month has them
  await expect(form.locator('#nr-at-h')).toHaveValue('9'); // the hour stays
  await expect(form.locator('#nr-repeat')).toHaveCount(0);
  await expect(form.locator('[data-nr-repeat-day]')).toHaveText('كل شهر — في الأيام اللي اخترتها فوق.');
  await expect(form.locator('[data-nr-how]')).toHaveText('بيتبعت لكل حاجة في الوضع ده في الأيام اللي اخترتها، طول ما هي فيه.');
  // no day picked: the save says it and nothing changes
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.ferr')).toHaveText('اختار أيام الشهر (من 1 لـ 29)');
  expect(saved('r1').repeat).toBe('24h');
  for (const d of ['15', '1']) await form.locator('[data-nr-day="' + d + '"]').click();
  await expect(form.locator('[data-nr-day="15"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(form.locator('[data-nr-day="1"]')).toBeFocused(); // the form drew again and the day kept the focus
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect([saved('r1').repeat, saved('r1').days, saved('r1').instant, saved('r1').at]).toEqual(['days', [1, 15], false, '09:00']);
  await expect(rule(page, 'r1').locator('[data-nr-when]')).toContainText('9:00 ص · يوم 1، 15 كل شهر');
  // it opens as it was saved; «ميعاد محدد» brings «مرات التكرار» back with «كل 24 ساعة» and the days go
  const again = await edit(page, 'r1');
  await expect(again.locator('#nr-when')).toContainText('ميعاد ويوم محدد');
  await expect(again.locator('[data-nr-day="15"]')).toHaveAttribute('aria-pressed', 'true');
  await pick(page, again, 'nr-when', 'ميعاد محدد');
  await expect(again.locator('#nr-repeat')).toContainText('كل 24 ساعة');
  await again.locator('[data-nr-save]').click(); await expect(again).toHaveCount(0);
  expect([saved('r1').repeat, saved('r1').days]).toEqual(['24h', []]);
  await expect(rule(page, 'r1').locator('[data-nr-when]')).toContainText('9:00 ص · كل 24 ساعة');
  // «لحظي» has no days: on the page and on the server
  const out = await page.evaluate(async (S) => {
    const r = await window.IBSettings.notifRuleSave({ section_id: S, name: 'لحظي بأيام', element: 'orders', type: 'update', state: 'new', at: '09:00', instant: true, repeat: 'days', days: [5], show: 'until_read', hours: 2, roles: ['ops'], channels: ['bell'], template: '' });
    const r30 = await window.IBSettings.notifRuleSave({ section_id: S, name: 'يوم 30', element: 'orders', type: 'update', state: 'new', at: '09:00', repeat: 'days', days: [30], show: 'until_read', hours: 2, roles: ['ops'], channels: ['bell'], template: '' });
    return [r.message, r30.message];
  }, S1);
  expect(out).toEqual(['«لحظي» مالوش أيام — اختار «ميعاد ويوم محدد»', 'اختار أيام الشهر (من 1 لـ 29)']);
});

test('the monthly evaluation: no «قبلها بكام يوم» — a new one starts on «ميعاد ويوم محدد» day 28', async ({ page }) => {
  await signIn(page, ADMIN, 'settings-notifications');
  await page.locator('[data-nr-add="' + S1 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await expect(form).toBeVisible();
  await pick(page, form, 'nr-el', 'أعضاء الفريق');
  await pick(page, form, 'nr-type', 'حالة');
  await pick(page, form, 'nr-state', 'التقييم الشهري');
  await expect(form.locator('#nr-param')).toHaveCount(0);
  await expect(form.locator('#nr-when')).toContainText('ميعاد ويوم محدد');
  await expect(form.locator('[data-nr-day="28"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(form.locator('[data-nr-days] [aria-pressed="true"]')).toHaveCount(1);
});

test('«المستوى» after the roles: «الكل» for every alert saved before; «مدير» / «موظف» say who, are saved, and show on the card', async ({ page }) => {
  await signIn(page, ADMIN, 'settings-notifications');
  await expect(rule(page, 'r1').locator('[data-nr-aud]')).toHaveCount(0); // «الكل»: no tag
  const form = await edit(page, 'r1');
  const aud = form.locator('[data-nr-audience]');
  await expect(aud).toHaveAttribute('data-nr-audience', 'all');
  await expect(aud.getByRole('radio')).toHaveText(['الكل', 'مدير', 'موظف']);
  await expect(aud.getByRole('radio', { name: 'الكل' })).toHaveAttribute('aria-checked', 'true');
  await expect(form.locator('[data-nr-aud-help]')).toHaveText('كل أعضاء الأدوار دي — المديرين والموظفين والمشاهدين.');
  // it sits after the roles, in the same section
  const [roles, lv] = [await form.locator('[data-nr-roles]').boundingBox(), await aud.boundingBox()];
  expect(lv.y).toBeGreaterThan(roles.y);
  await aud.getByRole('radio', { name: 'مدير' }).click();
  await expect(aud).toHaveAttribute('data-nr-audience', 'manager');
  await expect(aud.getByRole('radio', { name: 'مدير' })).toBeFocused();
  await expect(form.locator('[data-nr-aud-help]')).toContainText('المديرين بس');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(saved('r1').audience).toBe('manager');
  await expect(rule(page, 'r1').locator('[data-nr-aud="manager"]')).toHaveText('للمديرين بس');
  const f2 = await edit(page, 'r1');
  await f2.locator('[data-nr-audience]').getByRole('radio', { name: 'موظف' }).click();
  await f2.locator('[data-nr-save]').click(); await expect(f2).toHaveCount(0);
  await expect(rule(page, 'r1').locator('[data-nr-aud="employee"]')).toHaveText('للموظفين بس');
  expect(saved('r1').audience).toBe('employee');
});

test('the bell by level: an employee does not see a sub-section whose only rule goes to the managers; a manager does', async ({ page }) => {
  saved('r1').audience = 'manager'; // «جاهز للشحن» for the managers only; «التجميع» for everyone
  await signIn(page, 'ops.dev@ibtekr.local');
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  await expect(bell.locator('.tab')).toHaveText([/الكل \(0\)/, /التجميع \(0\)/]);
  await page.keyboard.press('Escape');
  // the same member as the role's manager
  const me = (mock.profiles || []).find((x) => x.id === OPS_ID); expect(me).toBeTruthy(); me.level = 'manager';
  await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .tab')).toHaveText([/الكل \(0\)/, /جاهز للشحن \(0\)/, /التجميع \(0\)/]);
});
