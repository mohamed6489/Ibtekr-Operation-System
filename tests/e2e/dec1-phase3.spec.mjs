import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 1 Dec — phase 3 of his prompt (docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3, 0194): the alert's send time.
// «الوقت» is no list of hours any more: «لحظي» (sent as it happens) or «في ميعاد» — the hour typed (1–12), the minute (00–59) and
// ص / م picked; a wrong value says the right form and nothing is saved. A report with a fixed time (a summary of the day, «تقرير»)
// has «في ميعاد» only. «التكرار» stays a list, never under 15 minutes. The saved times («9:00 ص») open as «في ميعاد» with the same
// time. The same component wherever a send time is picked: a role's daily summary, «ميعاد ملخصي اليومي» in «ملفي», the quiet hours.
// Safwat 3 Dec (docs/superpowers/plans/2026-12-03-alert-timing.md): in the alert form «وقت الإرسال» is one list — «لحظي» · «ميعاد محدد» ·
// «ميعاد ويوم محدد» (the hour and days of the month 1–29) — and «مرات التكرار» its own section under it. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007a1'; const S1 = '00000000-0000-4000-8000-0000000007a2'; const S2 = '00000000-0000-4000-8000-0000000007a3';
const RULE = (x) => ({ section_id: S1, repeat: '24h', show: 'until_state', hours: 0, roles: ['cs'], channels: ['bell'], mode: 'single', conds: [], ...x });
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'الأوردرات', sort: 0 }, { id: S2, parent_id: M1, name: 'التقارير', sort: 1 }],
  rules: [RULE({ id: 'r1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00' }), // saved before 0194: no `instant`
    RULE({ id: 'r2', name: 'أوردر جديد', element: 'orders', type: 'update', state: 'new', at: '00:00', show: 'until_read', hours: 2 }),
    RULE({ id: 'r3', section_id: S2, name: 'ملخص اليوم', element: 'daily', type: 'summary', state: 'day', at: '21:30', show: 'until_read', hours: 2 }),
    RULE({ id: 'r4', section_id: S2, name: 'متابعة كل نص ساعة', element: 'orders', type: 'delay', state: 'late', at: '10:00', repeat: '30m' })],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
  if (/^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}
const tree = (page) => page.locator('[data-nr-tree]');
const rule = (page, id) => tree(page).locator('[data-nr-rule="' + id + '"]');
async function edit(page, id) {
  await rule(page, id).locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
// «وقت الإرسال»: the list's choice by its name (the form draws again and the list keeps the focus)
async function when(page, form, label) {
  await form.locator('#nr-when').click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await expect(form.locator('#nr-when')).toContainText(label);
}
async function whenOptions(page, form) { await form.locator('#nr-when').click(); const t = await page.getByRole('option').allTextContents(); await page.keyboard.press('Escape'); return t.map((x) => x.trim()); }
const saved = (id) => mock.notif.rules.find((r) => r.id === id);

test('3.1 «تعديل التنبيه»: «وقت الإرسال» = «لحظي» · «ميعاد محدد» · «ميعاد ويوم محدد» — a saved «9:00 ص» opens as «ميعاد محدد» at the same time, the hour and the minute typed and ص / م picked; a wrong value says the right form and saves nothing', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  // the cards say when: a time, on the system's clock
  await expect(rule(page, 'r1').locator('[data-nr-when]')).toHaveAttribute('data-nr-when', '09:00');
  await expect(rule(page, 'r1').locator('[data-nr-when]')).toContainText('9:00 ص · كل 24 ساعة');
  const form = await edit(page, 'r1');
  // no list of hours: «وقت الإرسال» one list of three, «ميعاد محدد» on with the saved time in its three parts (no «لحظي / في ميعاد» buttons)
  await expect(form.locator('#nr-at')).toHaveCount(0);
  await expect(form.locator('#nr-when')).toContainText('ميعاد محدد');
  expect(await whenOptions(page, form)).toEqual(['لحظي', 'ميعاد محدد', 'ميعاد ويوم محدد']);
  await expect(form.locator('[data-st-mode]')).toHaveCount(0);
  await expect(form.locator('#nr-at-h')).toHaveValue('9'); await expect(form.locator('#nr-at-m')).toHaveValue('00');
  await expect(form.locator('[data-st-ap="ص"]')).toHaveAttribute('aria-checked', 'true');
  // «مرات التكرار» its own section under «وقت الإرسال» (not beside it), the list without the days of the month
  const secOf = (t) => form.locator('.nr-sec', { has: page.locator('.nr-sec-h b', { hasText: t }) });
  const [a, b] = [await secOf('وقت الإرسال').boundingBox(), await secOf('مرات التكرار').boundingBox()];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 1); expect(Math.abs(a.width - b.width)).toBeLessThan(2);
  await form.locator('#nr-repeat').click();
  await expect(page.getByRole('option')).toHaveText(['غير متكرر', 'كل 24 ساعة', 'كل 48 ساعة', 'أسبوعيًا', 'شهريًا']);
  await page.keyboard.press('Escape');
  // a wrong hour: the line under the fields says the right form, as it is typed; «حفظ» saves nothing and says it again
  await form.locator('#nr-at-h').fill('13');
  await expect(form.locator('[data-st-hint]')).toHaveText('الساعة لازم تكون رقم من 1 لـ 12 — الصيغة الصح زي 9:05 ص');
  await expect(form.locator('#nr-at-h')).toHaveAttribute('aria-invalid', 'true');
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.ferr')).toHaveText('الساعة لازم تكون رقم من 1 لـ 12 — الصيغة الصح زي 9:05 ص');
  expect(saved('r1').at).toBe('09:00');
  await expect(form.locator('#nr-at-h')).toHaveValue('13'); // what was typed stays to be corrected
  // letters never enter; a minute over 59 is refused the same way; Arabic digits read
  await form.locator('#nr-at-h').fill('٧'); await expect(form.locator('#nr-at-h')).toHaveValue('7');
  await form.locator('#nr-at-m').fill('61');
  await expect(form.locator('[data-st-hint]')).toHaveText('الدقيقة لازم تكون رقم من 00 لـ 59 — الصيغة الصح زي 9:05 ص');
  await form.locator('#nr-at-m').fill('ab'); await expect(form.locator('#nr-at-m')).toHaveValue('');
  await form.locator('#nr-at-m').fill('5'); await form.locator('#nr-at-m').blur();
  await expect(form.locator('#nr-at-m')).toHaveValue('05'); // one digit takes its zero
  await expect(form.locator('[data-st-hint]')).not.toHaveAttribute('role', 'alert');
  await form.locator('[data-st-ap="م"]').click();
  await expect(form.locator('[data-st-ap="م"]')).toHaveAttribute('aria-checked', 'true');
  await expect(form.locator('#nr-at-h')).toHaveValue('7'); // picking ص / م keeps what was typed
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  expect([saved('r1').at, saved('r1').instant]).toEqual(['19:05', false]);
  await expect(rule(page, 'r1').locator('[data-nr-when]')).toContainText('7:05 م · كل 24 ساعة');
  // 12 ص is midnight, 12 م is noon
  const again = await edit(page, 'r1');
  await again.locator('#nr-at-h').fill('12'); await again.locator('#nr-at-m').fill('00'); await again.locator('[data-st-ap="ص"]').click();
  await again.locator('[data-nr-save]').click(); await expect(again).toHaveCount(0);
  expect(saved('r1').at).toBe('00:00');
  const noon = await edit(page, 'r1');
  await expect(noon.locator('#nr-at-h')).toHaveValue('12'); await expect(noon.locator('[data-st-ap="ص"]')).toHaveAttribute('aria-checked', 'true');
  await noon.locator('[data-st-ap="م"]').click(); await noon.locator('#nr-at-m').fill('30');
  await noon.locator('[data-nr-save]').click(); await expect(noon).toHaveCount(0);
  expect(saved('r1').at).toBe('12:30');
});

test('3.1 «لحظي»: the time fields go, the lines say «أول ما الحاجة تحصل» and that e-mail and WhatsApp wait for the quiet hours; saved as instant with its old time kept; back to «ميعاد محدد» brings the time back', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  const form = await edit(page, 'r2');
  await expect(form.locator('[data-nr-how]')).toHaveText('بيتبعت مع كل حدث جديد من الوقت ده كل يوم.');
  await when(page, form, 'لحظي');
  await expect(form.locator('[data-st-time]')).toHaveCount(0);
  await expect(form.locator('[data-nr-now]')).toContainText('أول ما الحاجة تحصل');
  await expect(form.locator('[data-nr-now]')).toContainText('الإيميل والواتساب بيستنوا لآخر وقت الهدوء');
  await expect(form.locator('[data-nr-how]')).toHaveText('بيتبعت أول ما الحدث يحصل — في أي وقت.');
  await expect(form.locator('#nr-when')).toBeFocused(); // the form drew again and the list kept the focus
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect([saved('r2').instant, saved('r2').at]).toEqual([true, '00:00']);
  await expect(rule(page, 'r2').locator('[data-nr-when]')).toHaveAttribute('data-nr-when', 'now');
  await expect(rule(page, 'r2').locator('[data-nr-when]')).toContainText('لحظي · كل 24 ساعة');
  // a state's alert says how «لحظي» and the repeat go together
  const st = await edit(page, 'r1');
  await when(page, st, 'لحظي');
  await expect(st.locator('[data-nr-how]')).toHaveText('بيتبعت لكل حاجة أول ما تدخل الوضع ده، ويتجدد بالتكرار طول ما هي فيه.');
  // back to «ميعاد محدد»: the time it had
  await when(page, st, 'ميعاد محدد');
  await expect(st.locator('#nr-at-h')).toHaveValue('9'); await expect(st.locator('#nr-at-m')).toHaveValue('00');
  await st.getByRole('button', { name: 'إلغاء', exact: true }).click();
  expect(saved('r1').instant).not.toBe(true);
});

test('3.1 a report with a fixed time has no «لحظي»: the day\'s summary, and any alert turned «تقرير» — «لحظي» is not offered and never saved; the server refuses it too', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await expect(rule(page, 'r3')).toBeVisible(); // the tree may draw again as the settings land — the row's own menu click scrolls to it
  const form = await edit(page, 'r3');
  expect(await whenOptions(page, form)).toEqual(['ميعاد محدد', 'ميعاد ويوم محدد']);
  await expect(form.locator('[data-nr-fixed]')).toHaveText('ده تقرير بميعاد ثابت — مفيش «لحظي».');
  await expect(form.locator('#nr-at-h')).toHaveValue('9'); await expect(form.locator('#nr-at-m')).toHaveValue('30'); await expect(form.locator('[data-st-ap="م"]')).toHaveAttribute('aria-checked', 'true');
  await form.getByRole('button', { name: 'إلغاء', exact: true }).click();
  // an instant alert turned «تقرير»: «لحظي» goes and the report is saved «في ميعاد»
  const f2 = await edit(page, 'r2');
  await when(page, f2, 'لحظي');
  await f2.locator('[data-nr-mode-pick="report"]').click();
  await expect(f2.locator('#nr-when')).toContainText('ميعاد محدد');
  expect(await whenOptions(page, f2)).toEqual(['ميعاد محدد', 'ميعاد ويوم محدد']);
  await expect(f2.locator('#nr-at-h')).toHaveValue('12');
  await f2.locator('[data-nr-save]').click(); await expect(f2).toHaveCount(0);
  expect([saved('r2').mode, saved('r2').instant]).toEqual(['report', false]);
  // the rule's own checks (the page's and the server's): «لحظي» on a report, a repeat under 15 minutes, a time that is none
  const out = await page.evaluate(async (S) => {
    const base = { section_id: S, name: 'تجربة', element: 'orders', type: 'update', state: 'new', at: '09:00', repeat: '24h', days: [], show: 'until_read', hours: 2, roles: ['cs'], channels: ['bell'], template: '' };
    const say = async (x) => { const r = await window.IBSettings.notifRuleSave({ ...base, ...x }); return r.ok ? 'ok' : r.message; };
    return [await say({ instant: true, mode: 'report' }), await say({ element: 'daily', type: 'summary', state: 'day', instant: true }), await say({ repeat: '10m' }), await say({ at: '9:00 ص' }), await say({ repeat: '15m', name: 'كل ربع ساعة' })];
  }, S1);
  expect(out).toEqual(['التقرير ده بميعاد ثابت — اختار «ميعاد محدد» أو «ميعاد ويوم محدد» واكتب الساعة', 'التقرير ده بميعاد ثابت — اختار «ميعاد محدد» أو «ميعاد ويوم محدد» واكتب الساعة', 'أقل تكرار مسموح 15 دقيقة',
    'اكتب الميعاد صح: الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 وبعدها ص أو م — زي 9:05 ص', 'ok']);
  expect(mock.notif.rules.filter((r) => r.name === 'تجربة')).toEqual([]);
  // a saved «كل N دقيقة» keeps its own line on the card and in the list
  await expect(rule(page, 'r4').locator('[data-nr-when]')).toContainText('10:00 ص · كل 30 دقيقة');
  const f4 = await edit(page, 'r4');
  await f4.locator('#nr-repeat').click();
  await expect(page.getByRole('option')).toHaveText(['غير متكرر', 'كل 24 ساعة', 'كل 48 ساعة', 'أسبوعيًا', 'شهريًا', 'كل 30 دقيقة']);
});

// Safwat 3 Dec (2026-12-03-quiet-tab.md): the quiet time out of the tree's tab — the same typed time, the rest days, and its «حفظ» (on
// once something changed); e-mail and WhatsApp wait for its end, the bell shows at once. In «عام» since 22 Dec (2026-12-22-alert-wa-number.md)
test('3.1 «وقت الهدوء» in «عام»: what it is now, the same typed time and the rest days, «حفظ» once something changed — a wrong hour says the right form', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(page.locator('[data-nf-views] [data-nf-view="general"]')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-nr-tree]')).toHaveCount(0); // the tree stays on «تفاصيل التنبيهات»
  const box = page.locator('[data-nr-quiet]');
  await expect(page.locator('#pg-settings .nr-quiet-tab .nr-intro')).toContainText('الإيميل والواتساب بيستنوا ويتبعتوا أول ما يخلص');
  await expect(box.locator('[data-nr-quiet-text]')).toHaveText('دلوقتي: من 11:00 م إلى 9:00 ص · الجمعة اليوم كله');
  await expect(box.locator('[data-st-mode]')).toHaveCount(0); // the time alone: no «في ميعاد» above it, there is no other choice (Safwat 22 Dec — «منظم»)
  await expect(box.locator('#nq-from-h')).toHaveValue('11'); await expect(box.locator('#nq-to-h')).toHaveValue('9');
  const save = box.locator('[data-nq-save]');
  await expect(save).toBeDisabled(); // nothing changed yet
  await box.locator('#nq-to-h').fill('0');
  await expect(save).toBeEnabled();
  // its own «حفظ»: typing here is no unsaved change of the settings page — no save bar, no «تغييرات مش محفوظة»
  await expect(page.locator('#pg-settings .save-bar')).toHaveCount(0); await expect(page.locator('[data-set-dirty]')).toBeHidden();
  await save.click();
  await expect(box.locator('.ferr')).toHaveText('الساعة لازم تكون رقم من 1 لـ 12 — الصيغة الصح زي 9:05 ص');
  expect(mock.settings.find((x) => x.section === 'notif')).toBeFalsy(); // nothing saved
  await box.locator('#nq-to-h').fill('8'); await box.locator('#nq-to-m').fill('30');
  await expect(box.locator('#nq-to-m')).toBeFocused(); // the tab keeps the field it is typed in
  await box.locator('#nq-days').click(); await page.getByRole('option', { name: 'الجمعة والسبت' }).click();
  await expect(page.locator('#pg-settings .save-bar')).toHaveCount(0);
  await save.click();
  await expect(box.locator('[data-nr-quiet-text]')).toHaveText('دلوقتي: من 11:00 م إلى 8:30 ص · الجمعة والسبت اليوم كله');
  await expect(box.locator('.ferr')).toHaveCount(0);
  await expect(save).toBeDisabled(); // saved: nothing to save again
  const q = mock.settings.find((x) => x.section === 'notif').data.quiet;
  expect([q.hours, q.days]).toEqual(['من 11:00 م إلى 8:30 ص', 'الجمعة والسبت']);
  // the same start and end: refused before the server
  await box.locator('#nq-to-h').fill('11'); await box.locator('#nq-to-m').fill('00'); await box.locator('[data-send-time="nq-to"] [data-st-ap="م"]').click();
  await save.click();
  await expect(box.locator('.ferr')).toHaveText('بداية وقت الهدوء ونهايته نفس الميعاد — غيّر واحد منهم.');
  expect(mock.settings.find((x) => x.section === 'notif').data.quiet.hours).toBe('من 11:00 م إلى 8:30 ص');
});

// Safwat 21 Dec: «زود زرار تفعيل و اغلاق لاوقات الهدوء» — the switch saves at once (settings «notif».quiet.on), the box says it is off,
// and the times stay as they are, ready for when it is turned on again
test('3.1 «وقت الهدوء» switch: on and off saved at once, the box says which, and the hours are kept', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  const box = page.locator('[data-nr-quiet]');
  const sw = box.locator('#nq-on');
  await expect(sw).toHaveAttribute('aria-checked', 'true'); // on unless the admin turned it off
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(box.locator('[data-nr-quiet-text]')).toHaveText('متوقف — مفيش وقت هدوء');
  await expect(box.locator('[data-nq-switch]')).toContainText('بيتبعتوا على طول في أي وقت');
  const saved = () => mock.settings.find((x) => x.section === 'notif').data.quiet;
  expect(saved().on).toBe(false);
  expect(saved().hours).toBe('من 11:00 م إلى 9:00 ص'); // the times are kept
  await expect(box.locator('#nq-from-h')).toHaveValue('11');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(box.locator('[data-nr-quiet-text]')).toHaveText('دلوقتي: من 11:00 م إلى 9:00 ص · الجمعة اليوم كله');
  expect(saved().on).toBe(true);
});

test('3.1 the same component wherever a send time is picked: a role\'s daily summary («في ميعاد» only) and «ميعاد ملخصي اليومي» in «ملفي» («زي ميعاد الدور» or a typed time)', async ({ page }) => {
  await signIn(page, 'settings-team');
  await page.evaluate(() => { const api = window.IBPages.all().settings.api; api.rolePopup('خدمة العملاء', api.roleIndex('خدمة العملاء')); });
  const pop = page.locator('.modal[role=dialog]', { hasText: 'إعدادات الدور' });
  await pop.getByRole('tab', { name: 'التنبيهات', exact: true }).click();
  const at = pop.locator('[data-send-time="rp-at"]');
  await expect(at.locator('[data-st-mode]')).toHaveText(['في ميعاد']);
  await expect(at).toContainText('ساعة الإرسال');
  await expect(pop.locator('#rp-at-h')).toHaveValue('12'); await expect(pop.locator('#rp-at-m')).toHaveValue('00'); // «12:00 ص» as it was saved
  await pop.locator('#rp-at-h').fill('14');
  await pop.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(pop).toBeVisible(); // a wrong time keeps the popup open
  await expect(at.locator('[data-st-hint]')).toHaveText('الساعة لازم تكون رقم من 1 لـ 12 — الصيغة الصح زي 9:05 ص');
  await pop.locator('#rp-at-h').fill('8'); await pop.locator('#rp-at-m').fill('45');
  await pop.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(pop).toHaveCount(0);
  expect(await page.evaluate(() => window.IBKit.store.roleDigestAt['خدمة العملاء'])).toBe('8:45 ص');
  // «ملفي › تنبيهاتي»
  await page.evaluate(() => { location.hash = 'profile-alerts'; });
  const mine = page.locator('[data-send-time="np-dg"]');
  await expect(mine.locator('[data-st-mode]')).toHaveText(['زي ميعاد الدور', 'في ميعاد']);
  await expect(mine.locator('[data-st-mode="now"]')).toHaveAttribute('aria-checked', 'true');
  await expect(mine.locator('[data-st-time]')).toHaveCount(0);
  await mine.locator('[data-st-mode="at"]').click();
  await page.locator('#np-dg-h').fill('7'); await page.locator('#np-dg-m').fill('15'); await mine.locator('[data-st-ap="م"]').click();
  await expect(mine).toHaveAttribute('data-st-value', '19:15');
});

test('3.1 on a phone (390): the send time fits the form — the hour and the minute and ص / م on one line, nothing wider than the popup', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'settings-notifications');
  await expect(rule(page, 'r1')).toBeVisible();
  const form = await edit(page, 'r1');
  const box = form.locator('[data-send-time="nr-at"]');
  await box.scrollIntoViewIfNeeded();
  const fit = await form.evaluate((m) => { const w = m.getBoundingClientRect(); const out = [...m.querySelectorAll('[data-send-time="nr-at"] *')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < w.left - 1 || r.right > w.right + 1); }).length;
    const t = m.querySelector('[data-st-time]').getBoundingClientRect(); const a = m.querySelector('[data-st-ap="م"]').getBoundingClientRect(); const hInp = m.querySelector('#nr-at-h');
    return { out, oneLine: Math.abs(t.top - a.top) < 12 || (a.top >= t.top && a.bottom <= t.bottom + 1), font: parseFloat(getComputedStyle(hInp).fontSize), scroll: m.scrollWidth <= m.clientWidth + 1 }; });
  expect(fit.out).toBe(0); expect(fit.oneLine).toBe(true); expect(fit.scroll).toBe(true);
  expect(fit.font).toBeGreaterThanOrEqual(16); // a typed field on a phone: no zoom on focus
  await when(page, form, 'لحظي');
  await expect(form.locator('[data-st-time]')).toHaveCount(0);
});
