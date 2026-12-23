import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW, ART_LOGO, IMG } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// The notifications' new structure (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md, 0157): «الإعدادات › التنبيهات»
// is the tree the bell shows — the admin adds a main section, a sub-section under it and an alert (element › type › state, time, repeat,
// visibility, roles, message), and the bell shows the same groups and filters with the alerts the rules wrote: the new one with the
// green dot, the read below the unread, the read filter and the sort. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const M1 = '00000000-0000-4000-8000-0000000005a1'; const S1 = '00000000-0000-4000-8000-0000000005a2'; const M2 = '00000000-0000-4000-8000-0000000005b1'; const S2 = '00000000-0000-4000-8000-0000000005b2';
const now = Date.now(); const iso = (min) => new Date(now - min * 60000).toISOString();
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'غير مؤكدة', sort: 0 },
    { id: M2, parent_id: null, name: 'الفريق', sort: 1 }, { id: S2, parent_id: M2, name: 'الحضور والانصراف', sort: 0 }],
  rules: [{ id: 'r1', section_id: S1, name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin', 'cs'] },
    { id: 'r2', section_id: S2, name: 'لم يسجل انصراف', element: 'team', type: 'status', state: 'no_out', at: '23:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] }],
};
const ALERTS = [
  { id: 501, at: iso(5), kind: 'rule:orders.confirm', title: 'أوردر غير مؤكد — IB-180656', body: 'غير مؤكد · عمره 2 يوم', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'o:1', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null },
  { id: 502, at: iso(90), kind: 'rule:orders.confirm', title: 'أوردر غير مؤكد — IB-180651', body: 'غير مؤكد', role_id: null, user_id: ADMIN_ID, entity: 'orders/180651', entity_id: 'o:2', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null },
  { id: 503, at: iso(30), kind: 'hr.overtime', title: 'وقت إضافي محتاج قرارك', body: null, role_id: null, user_id: ADMIN_ID, entity: 'hr', entity_id: null, read_at: null, rule_id: null, section_id: null, hide_at: null },
  { id: 504, at: iso(400), kind: 'rule:orders.confirm', title: 'اتخفى', body: '', role_id: null, user_id: ADMIN_ID, entity: 'orders', entity_id: 'o:3', read_at: null, rule_id: 'r1', section_id: S1, hide_at: iso(60) },
];
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: { ...JSON.parse(JSON.stringify(TREE)) } });
  mock.alerts = JSON.parse(JSON.stringify(ALERTS)); mock.alertReads = [{ alert_id: 502, user_id: ADMIN_ID }];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
  // the settings page draws again once its data lands (block 17 on ib:settings) and a redraw closes the header's popovers — the bell
  // opened before that closed under the test (the 0164 flake on CI): wait for the data and the redraw after it
  if (hash && /^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}

test('the bell = the settings\' tree: its groups and filters, nothing more (a rule-less alert is nowhere — Safwat 25 Nov), the hidden one gone, the green dot, the read below the unread, the read filter, the sort', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  await expect(bell.locator('.ntf-nav-item')).toHaveText([/خدمة العملاء/, /الفريق/]);
  await expect(bell.locator('.ntf-nav-item').first().locator('.cnt')).toHaveText('1'); // 501 unread; 502 read; 504 hidden
  await expect(bell.locator('.tab')).toHaveText([/الكل \(2\)/, /غير مؤكدة \(2\)/]); // Safwat 24 Nov: no «غير مقروء» / «مقروء» tabs
  await expect(bell.locator('.ntf-item')).toHaveCount(2);
  await expect(bell.locator('.ntf-item').first()).toContainText('IB-180656'); await expect(bell.locator('.ntf-item').first().locator('.ntf-dot')).toBeVisible();
  await expect(bell.locator('.ntf-item').nth(1).locator('.ntf-dot')).toHaveCount(0);
  await expect(bell).not.toContainText('اتخفى');
  // the sort: the oldest first
  await bell.locator('#ntf-sort').click(); await expect(bell.locator('#ntf-sort')).toHaveAttribute('data-sort', 'old'); // the bell's redesign: one small button (newest ⇄ oldest)
  // … the unread one stays first all the same (Safwat 24 Nov — «المقروء … بينزل دايما تحت غير المقروء»)
  await expect(bell.locator('.ntf-item').first()).toContainText('IB-180656'); await expect(bell.locator('.ntf-item').nth(1)).toContainText('IB-180651');
  // the read filter beside the sort: الكل → غير مقروء → مقروء → الكل
  // a dropdown since 25 Nov («خلي الكل يبقا فيها دروب داون»): the button opens the three, the picked one ticked
  await bell.locator('#ntf-read').click(); await expect(bell.locator('#ntf-readmenu [role=menuitemradio]')).toHaveText(['الكل', 'غير مقروء', 'مقروء']);
  await expect(bell.locator('#ntf-readmenu [aria-checked=true]')).toHaveText('الكل');
  await bell.locator('[data-read-opt=unread]').click(); await expect(bell.locator('#ntf-read')).toHaveAttribute('data-read', 'unread'); await expect(bell.locator('#ntf-readmenu')).toBeHidden();
  await expect(bell.locator('.ntf-item')).toHaveCount(1); await expect(bell.locator('.ntf-item')).toContainText('IB-180656');
  await bell.locator('#ntf-read').click(); await bell.locator('[data-read-opt=read]').click(); await expect(bell.locator('#ntf-read')).toHaveAttribute('data-read', 'read');
  await expect(bell.locator('.ntf-item')).toHaveCount(1); await expect(bell.locator('.ntf-item')).toContainText('IB-180651');
  await bell.locator('#ntf-read').click(); await bell.locator('[data-read-opt=all]').click(); await expect(bell.locator('#ntf-read')).toHaveAttribute('data-read', 'all'); await expect(bell.locator('.ntf-item')).toHaveCount(2);
  // «الفريق»: the overtime alert written by the database (no rule) is not in the bell — only what the settings hold (Safwat 25 Nov — «لا أزيد
  // ولا أقل»); the group and its tab are there all the same, at zero
  await bell.locator('.ntf-nav-item', { hasText: 'الفريق' }).click();
  await expect(bell.locator('.tab')).toHaveText([/الكل \(0\)/, /الحضور والانصراف \(0\)/]); // 0163 (the bell by role): every tab there, even at zero
  await expect(bell.locator('.ntf-item')).toHaveCount(0);
  await expect(bell).not.toContainText('وقت إضافي محتاج قرارك');
});


// Safwat 2 Dec — «ضيفلي تعديل الكل كمقروء» (bell-redesign decision 21), then «طبقها فقط علي القسم اللي واقف فيه» (decision 22): under the
// three choices of the read list, one action marks the unread of where the member stands — «الكل» = the whole main section, a sub-section's
// tab = that sub-section only — in one write; the foot's «تعليم القسم كمقروء» is gone (it did the same)
test('«تعليم الكل كمقروء» in the read list: the tab the member is on — a sub-section alone, «الكل» its main section; other sections untouched; nothing unread = the action is off', async ({ page }) => {
  // a second sub-section under «خدمة العملاء» with its own unread alert, and another main section's unread one
  const S1B = '00000000-0000-4000-8000-0000000005a3';
  mock.notif.sections.push({ icon: null, id: S1B, parent_id: M1, name: 'في انتظار الرد', sort: 1 });
  mock.notif.rules.push({ sub: null, param: null, days: [], channels: ['bell'], template: null, active: true, sort: 0, instant: false, id: 'r3', section_id: S1B, name: 'في انتظار الرد', element: 'orders', type: 'confirm', state: 'في انتظار الرد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] });
  mock.alerts.push({ id: 506, at: iso(8), kind: 'rule:orders.confirm', title: 'في انتظار الرد — IB-180660', body: 'في انتظار الرد', role_id: null, user_id: ADMIN_ID, entity: 'orders/180660', entity_id: 'o:6', read_at: null, rule_id: 'r3', section_id: S1B, hide_at: null });
  mock.alerts.push({ id: 505, at: iso(12), kind: 'rule:team.status', title: 'لم يسجل انصراف — منة', body: 'آخر حضور 9:02 ص', role_id: null, user_id: ADMIN_ID, entity: 'hr', entity_id: 't:1', read_at: null, rule_id: 'r2', section_id: S2, hide_at: null });
  await signIn(page, 'dashboard');
  await expect(page.locator('.notif-badge')).toHaveText('3'); // 501, 506 and 505 (502 is read, 503 has no rule, 504 is hidden)
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif'); const all = bell.locator('#ntf-readmenu [data-read-all]');
  await expect(bell.locator('.ntf-foot')).not.toContainText('تعليم القسم كمقروء'); // the foot's button is gone
  // on a sub-section's tab: that sub-section only
  await bell.locator('.tab', { hasText: 'غير مؤكدة' }).click();
  await bell.locator('#ntf-read').click();
  await expect(all).toHaveText(/تعليم الكل كمقروء\s*1/); await expect(all).toBeEnabled(); await expect(all).toHaveAttribute('role', 'menuitem');
  await expect(all).toHaveAttribute('title', 'كل غير المقروء في «خدمة العملاء › غير مؤكدة»');
  await expect(bell.locator('#ntf-readmenu [role=separator]')).toHaveCount(1);
  await page.keyboard.press('ArrowUp'); await expect(all).toBeFocused(); // the keyboard reaches it after the three
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast', { hasText: 'اتعلّم 1 تنبيه في «خدمة العملاء › غير مؤكدة» كمقروء' })).toBeVisible();
  await expect(page.locator('.notif-badge')).toHaveText('2');
  await expect.poll(() => mock.alertReads.filter((r) => r.user_id === ADMIN_ID).map((r) => r.alert_id).sort()).toEqual([501, 502]);
  // «الكل»: the main section — the other sub-section's one, not «الفريق»'s
  await bell.locator('.tab', { hasText: 'الكل' }).click();
  await bell.locator('#ntf-read').click();
  await expect(all).toHaveText(/تعليم الكل كمقروء\s*1/); await expect(all).toHaveAttribute('title', 'كل غير المقروء في «خدمة العملاء»');
  await all.click();
  await expect(page.locator('.toast', { hasText: 'اتعلّم 1 تنبيه في «خدمة العملاء» كمقروء' })).toBeVisible();
  await expect(page.locator('.notif-badge')).toHaveText('1');
  await expect.poll(() => mock.alertReads.filter((r) => r.user_id === ADMIN_ID).map((r) => r.alert_id).sort()).toEqual([501, 502, 506]);
  await expect(bell.locator('.ntf-item .ntf-dot')).toHaveCount(0); await expect(bell.locator('.ntf-head .cnt')).toHaveText('كله مقروء');
  await expect(bell.locator('.ntf-nav-item .cnt')).toHaveText(['0', '1']);
  // nothing left unread here: the action is off and says so
  await bell.locator('#ntf-read').click();
  await expect(all).toBeDisabled(); await expect(all).toHaveAttribute('title', 'مفيش تنبيهات غير مقروءة في «خدمة العملاء»'); await expect(all).toHaveText('تعليم الكل كمقروء');
});

test('«الإعدادات › التنبيهات»: a main section, a sub-section and an alert by Safwat\'s form → the bell shows the new group and filter at once', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await expect(page.locator('[data-set-save]')).toHaveCount(0); // each change saves at once
  const tree = page.locator('[data-nr-tree]');
  // the main sections as tabs (Safwat 24 Nov — «في تابس اسهل من تحت بعضها»): one shown at a time, each tab with its alerts' count
  await expect(tree.locator('[data-nr-tab]')).toHaveCount(2);
  await expect(tree.locator('[data-nr-main]')).toHaveCount(1);
  await expect(tree.locator('[data-nr-tab]').first()).toHaveAttribute('aria-selected', 'true');
  await expect(tree.locator('[data-nr-rule]')).toHaveCount(1);
  await tree.locator('[data-nr-tab]').nth(1).click();
  await expect(tree.locator('[data-nr-tab]').nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tree.locator('[data-nr-rule]')).toHaveCount(1);
  // a new main section
  await page.locator('[data-nr-add-main]').click();
  await page.locator('#ns-name').fill('الحسابات'); await page.locator('.modal[role=dialog]').getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(tree.locator('[data-nr-tab]')).toHaveCount(3);
  await expect(tree.locator('[data-nr-tab]', { hasText: 'الحسابات' })).toHaveAttribute('aria-selected', 'true'); // the new one opens
  const acc = tree.locator('[data-nr-main]', { hasText: 'الحسابات' });
  // a sub-section under it
  await acc.locator('[data-nr-add-sub]').click();
  await page.locator('#ns-name').fill('العهدة'); await page.locator('.modal[role=dialog]').getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(acc.locator('[data-nr-sub]')).toHaveCount(1);
  // an alert: the form refuses without a name / the element, then saves
  await acc.locator('[data-nr-add]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.ferr')).toHaveText('اكتب اسم التنبيه');
  await form.locator('#nr-name').fill('العهدة قربت تخلص');
  await form.locator('#nr-el').click();
  await expect(page.getByRole('option', { name: 'الذكاء الاصطناعي' })).toHaveCount(0); // the assistants' element lives in their section only (Safwat 25 Nov)
  await page.getByRole('option', { name: 'عهدة التشغيل' }).click();
  await form.locator('#nr-type').click(); await page.getByRole('option', { name: 'الرصيد' }).click();
  await form.locator('#nr-state').click(); await page.getByRole('option', { name: 'العهدة قربت تخلص' }).click();
  await expect(form.locator('#nr-param')).toHaveValue('200'); // the state's number (the floor) with its default
  // e-mail and WhatsApp pickable (Safwat 24 Nov); their channels are off here (settings «notif».channels), and the label says so
  await expect(form.locator('[data-nr-channels] [role=checkbox]', { hasText: 'إيميل' })).toContainText('(مقفول)');
  await expect(form.locator('[data-nr-channels] [role=checkbox]', { hasText: 'واتساب' })).toContainText('(مقفول)'); // Safwat 21 Dec: الواتساب اشتغل — «(مقفول)» زي أي قناة مفتاحها واقف
  await form.locator('[data-nr-channels] [role=checkbox]', { hasText: 'إيميل' }).click();
  await form.locator('[data-nr-roles] [role=checkbox]', { hasText: 'حسابات' }).click();
  await form.locator('#nr-tpl').fill('الحق الفلوس قربت تخلص — {التفاصيل}');
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  const saved = mock.notif.rules.find((r) => r.name === 'العهدة قربت تخلص');
  expect([saved.element, saved.type, saved.state, saved.param, saved.roles, saved.channels, saved.show]).toEqual(['custody', 'balance', 'low', 200, ['accounts'], ['bell', 'email'], 'until_state']);
  await expect(acc.locator('[data-nr-rule]')).toContainText('عهدة التشغيل › الرصيد › العهدة قربت تخلص');
  // the bell: the new group with its filter, as it is in the settings
  await page.evaluate(() => window.IBAlerts.load());
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .ntf-nav-item')).toHaveText([/خدمة العملاء/, /الفريق/, /الحسابات/]);
  await page.locator('.menu.notif .ntf-nav-item', { hasText: 'الحسابات' }).click();
  await expect(page.locator('.menu.notif .tab')).toHaveText([/الكل \(0\)/, /العهدة \(0\)/]); // 0163 (the bell by role): the sub-section ready at zero
});

test('Safwat 28 Nov — «+ تنبيه» outlined under the filled «+ قسم فرعي»; the faults and the storage (80% by default) in the form — the developer\'s «معلومات» in the assistants\' section since 1 Dec (0197)', async ({ page }) => {
  const M9 = '00000000-0000-4000-8000-0000000005e1'; const S9 = '00000000-0000-4000-8000-0000000005e2';
  mock.notif.sections.push({ id: M9, parent_id: null, name: 'مساعدين الذكاء الاصطناعي', icon: null, sort: 9 }, { id: S9, parent_id: M9, name: 'البرمجة', icon: null, sort: 0 });
  await signIn(page, 'settings-notifications');
  const tree = page.locator('[data-nr-tree]');
  const add = tree.locator('[data-nr-add]').first(); const sub = tree.locator('[data-nr-add-sub]').first();
  await expect(add).toBeVisible();
  const bg = (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  // polled: the tree may be drawn again (the settings landing) while a style is read — a node taken off the page has no computed style («»)
  await expect.poll(() => bg(add)).toBe('rgba(0, 0, 0, 0)');
  await expect.poll(() => bg(sub)).toMatch(/^rgba?\((?!0, 0, 0, 0\))/);
  await expect.poll(() => add.evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('solid');
  await tree.locator('[data-nr-tab]', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  await tree.locator('[data-nr-add="' + S9 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-el').click(); await page.getByRole('option', { name: 'الذكاء الاصطناعي' }).click();
  await form.locator('#nr-type').click(); await page.getByRole('option', { name: 'معلومات' }).click();
  await form.locator('#nr-state').click(); await expect(page.getByRole('option', { name: 'أعطال النظام' })).toHaveCount(1); await page.getByRole('option', { name: 'أعطال النظام' }).click();
  await expect(form.locator('#nr-param')).toHaveCount(0);
  await form.locator('#nr-state').click(); await page.getByRole('option', { name: 'مساحة التخزين' }).click();
  await expect(form.locator('#nr-param')).toHaveValue('80');
});

// Safwat 29 Nov — his drawing: «طلبات الفريق»'s «نوع التنبيه» is the request's kind («كل الطلبات» first), each with «طلبات جديدة» /
// «طلبات متأخرة»; no separate «نوع الطلب» field; «أعضاء الفريق» as he drew it — saved as element › kind › state
test('Safwat 29 Nov — his second drawing in the alert form: «طلبات الفريق» = «النوع» + «تحديث»; «أعضاء الفريق» = حالة / تحديث (the attendance)', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-tree] [data-nr-add]').first().click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-el').click(); await page.getByRole('option', { name: 'طلبات الفريق', exact: true }).click();
  await form.locator('#nr-type').click();
  await expect(page.getByRole('option')).toHaveText(['النوع', 'تحديث']);
  await page.getByRole('option', { name: 'النوع' }).click();
  await form.locator('#nr-state').click(); await expect(page.getByRole('option')).toHaveText(['طلب إجازة', 'طلب سلفة', 'طلب فترة راحة', 'طلب خاص', 'طلب وقت إضافي']);
  await page.getByRole('option', { name: 'طلب إجازة' }).click();
  await expect(form.locator('#nr-sub')).toHaveCount(0); // the kind is the state — no «نوع الطلب» pick
  await form.locator('#nr-name').fill('طلبات إجازة جديدة');
  await form.locator('[data-nr-roles] [role=checkbox]', { hasText: 'حسابات' }).click();
  // the alert's own icon (0179 — «أيقونة التنبيه نفسه»): picked in «قالب الرسالة», on the card's preview; no stray «null» under it
  await form.locator('[data-nr-icon-pick="ticket"]').click();
  await expect(form.locator('[data-nr-icon-pick="ticket"]')).toHaveAttribute('aria-checked', 'true');
  await expect(form.locator('[data-nr-prev-icon="ticket"]')).toBeVisible();
  await expect(form.locator('[data-nr-form]')).not.toContainText('null');
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  const saved = mock.notif.rules.find((r) => r.name === 'طلبات إجازة جديدة');
  expect([saved.element, saved.type, saved.state, saved.sub || null, saved.icon]).toEqual(['tickets', 'kind', 'leave', null, 'ticket']);
  // «تحديث» as he drew it
  await page.locator('[data-nr-tree] [data-nr-add]').first().click();
  const f3 = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await f3.locator('#nr-el').click(); await page.getByRole('option', { name: 'طلبات الفريق', exact: true }).click();
  await f3.locator('#nr-type').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await f3.locator('#nr-state').click();
  await expect(page.getByRole('option')).toHaveText(['موافقة', 'تعديل طلب', 'جاري العمل', 'في انتظار الرد', 'تم الحل', 'طلبات متأخرة', 'طلبات جديدة', 'رفض']);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await expect(f3).toHaveCount(0);
  // «أعضاء الفريق»
  await page.locator('[data-nr-tree] [data-nr-add]').first().click();
  const f2 = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await f2.locator('#nr-el').click(); await page.getByRole('option', { name: 'أعضاء الفريق' }).click();
  await f2.locator('#nr-type').click(); await expect(page.getByRole('option')).toHaveText(['حالة', 'تحديث']); await page.getByRole('option', { name: 'حالة' }).click();
  await f2.locator('#nr-state').click(); await expect(page.getByRole('option')).toHaveText(['التقييم الشهري', 'لم يسجل حضور', 'بدء وقت إضافي', 'لم يسجل انصراف']);
  await page.getByRole('option', { name: 'التقييم الشهري' }).click();
  await f2.locator('#nr-type').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await f2.locator('#nr-state').click(); await expect(page.getByRole('option')).toHaveText(['تسجيل الحضور', 'تسجيل الانصراف', 'إضافة عضو', 'حذف عضو', 'تعديل عضو', 'وقف عضو', 'تنشيط عضو', 'تغيير صلاحيات']); // + the members' own changes (Safwat 2 Dec)
});


test('an alert switched off and deleted from the settings; a sub-section renamed', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-tab]').nth(1).click(); // r2 is under the second main section's tab
  const rule = page.locator('[data-nr-rule="r2"]');
  await rule.getByRole('switch').click();
  await expect.poll(() => mock.notif.rules.find((r) => r.id === 'r2').active).toBe(false);
  await expect(rule).toContainText('متوقف'); // the page read the tree again and drew it: a ⋮ opened before that closes with the redraw
  await rule.getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'حذف' }).click();
  await page.getByRole('button', { name: 'احذف' }).click();
  await expect.poll(() => mock.notif.rules.some((r) => r.id === 'r2')).toBe(false); await expect(rule).toHaveCount(0);
  await page.locator('[data-nr-tab="' + M1 + '"]').click();
  const sub = page.locator('[data-nr-sub="' + S1 + '"]');
  await sub.locator('.nr-sub-h').getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تغيير الاسم' }).click();
  await page.locator('#ns-name').fill('مستني تأكيد'); await page.locator('.modal[role=dialog]').getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(sub).toContainText('مستني تأكيد');
});

// Safwat 3 Dec («شيل القسم ده من صفحة تفاصيل التنبيهات و اعمل تاب تالتة سميها وقت الهدوء» — 2026-12-03-quiet-tab.md): the box
// «إرسال برّه الجرس» (the e-mail / WhatsApp switches and the quiet hours) is out of «تفاصيل التنبيهات»; the channels stay as they are
// saved in «notif».channels (nothing written), and the alert form still says which one is off
test('«إرسال برّه الجرس» is out of «تفاصيل التنبيهات»: no switches and no quiet line on the page; the saved channels are not touched', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
  await expect(page.locator('[data-nr-out], #nr-out-email, #nr-out-whatsapp, [data-nr-quiet], [data-nr-quiet-edit]')).toHaveCount(0);
  await expect(page.locator('#pg-settings')).not.toContainText('إرسال برّه الجرس');
  const before = mock.settings.filter((x) => x.section === 'notif').map((x) => JSON.stringify(x.data));
  expect(await page.evaluate(() => (window.IBSettings.section('notif') || {}).channels || null)).toBeFalsy(); // off as a whole here
  await page.locator('[data-nf-views] [data-nf-view="general"]').click(); await expect(page.locator('[data-nr-quiet]')).toBeVisible();
  await page.locator('[data-nf-views] [data-nf-view="details"]').click();
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
  expect(mock.settings.filter((x) => x.section === 'notif').map((x) => JSON.stringify(x.data))).toEqual(before); // the tabs write nothing
});

// the bell's redesign (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-bell-redesign.md): a maker's delay alerts are one card that
// opens his late orders (with «مشاركة»); the critical first with its tag; a member's alert carries his first letter. The maker's card
// (Safwat 25 Nov — decision 19, «الكارت ثابت و الحالات بس اللي تتغير»): his logo, his name and phone (copy / WhatsApp — read on the page,
// never in the alert), the states with their counts, his sub-orders and pieces, and every sub-order number to copy, «نسخ الكل» too
test('the bell\'s redesign: a maker\'s card — logo, phone, states, numbers to copy — opens his late orders; the critical first, the owner instead of the bell', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // his logo is the site's picture: answered here (never the real host — a host that does not resolve fails the image at once in CI
  // and the card falls back to his first letter, which made this check pass or fail on timing)
  await page.route(ART_LOGO, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(IMG.curtain.split(',')[1], 'base64') }));
  const ART = 'a0000000-0000-4000-8000-000000000001';
  const vm = (st, pcs, nums) => ({ lv: st === 'late' ? 'critical' : 'important', g: 'vendor', gid: ART, gname: 'Art Craft', n: nums.length, pcs, st, sk: st, nums, v: { n: 'Art Craft', s: st === 'late' ? 'متأخر' : 'قابل للتأخير' } });
  mock.alerts = [
    { id: 601, at: iso(10), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('late', 5, ['9101', '9102']) },
    { id: 603, at: iso(30), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'x1|mk:risk:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('risk', 2, ['9201']) },
    { id: 604, at: iso(1), kind: 'rule:orders.update', title: 'أوردر جديد — IB-9', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'orders/9', entity_id: 'onew:9', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'info' } },
    { id: 605, at: iso(5), kind: 'rule:team.status', title: 'لم يسجل انصراف', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'hr-team', entity_id: 'noout:1', read_at: null, rule_id: 'r2', section_id: S2, hide_at: null, meta: { lv: 'important', g: 'member', gid: 'm1', gname: 'سارة أحمد' } },
    // a confirmed order of his: the same card, its own state
    { id: 606, at: iso(40), kind: 'rule:makers.making', title: 'أوردر مؤكد جديد للمبتكر — IB-180656', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'mk:confirmed:1', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null,
      meta: { lv: 'info', g: 'vendor', gid: ART, gname: 'Art Craft', n: 1, pcs: 2, sk: 'confirmed', nums: ['180656'], v: { n: 'Art Craft', s: 'أوردر مؤكد' } } }];
  mock.alertReads = [];
  // 0178 (Safwat 29 Nov): his follow-up label now — read from IBVendors when the bell draws, never from the alert
  Object.assign(mock.vendors.find((x) => x.id === ART), { label: 'deposit', label_note: 'عربون 500 ج.م' });
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  await expect(bell.locator('.ntf-head.tree')).toContainText('4 محتاج تتصرف'); await expect(bell.locator('.ntf-head.tree')).toContainText('1 حرج');
  await expect(bell.locator('.ntf-nav-item').first().locator('.cnt.hot')).toBeVisible();
  const items = bell.locator('.ntf-item');
  await expect(items).toHaveCount(3); // the maker's late and about-to-be alerts = one card; the confirmed one its own card; the new order (info)
  const card = items.first();
  await expect(card).toHaveClass(/lv-critical/); await expect(card.locator('[data-ntf-name]')).toHaveText('Art Craft');
  await expect(card.locator('.ntf-lv')).toHaveText('حرج');
  await expect(card.locator('.av.img')).toHaveCount(1); // his logo
  await expect(card.locator('[data-ntf-state]')).toHaveText(['2 متأخر', '1 قابل للتأخير']);
  await expect(card.locator('[data-ntf-subs]')).toHaveText('3 أوردر فرعي'); await expect(card.locator('[data-ntf-chip]')).toContainText(['7 قطع']);
  await expect(card.locator('[data-ntf-phone]')).toHaveText('01000000003'); await expect(card.locator('[data-ntf-wa]')).toHaveAttribute('href', 'https://wa.me/201000000003');
  await expect(card.locator('[data-ntf-num]')).toHaveText(['#9101', '#9102', '#9201']);
  await expect(card.locator('[data-ntf-mlabel] .mlabel')).toHaveText('عربون'); await expect(card.locator('[data-ntf-mlabel]')).toContainText('عربون 500 ج.م'); // 0178
  await expect(card.locator('[data-ntf-num="9201"]')).toHaveClass(/risk/);
  await card.locator('[data-ntf-num-copy="9102"]').click(); // its copy mark copies it — the card stays (Safwat 28 Nov)
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('9102');
  await card.locator('[data-ntf-nums-all]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('9101\n9102\n9201');
  await expect(bell).toBeVisible();
  // the confirmed order: the same card — his name, phone and number — its state green
  const conf = items.filter({ has: page.locator('[data-ntf-state="ok"]') });
  await expect(conf.locator('[data-ntf-state]')).toHaveText('أوردر مؤكد'); await expect(conf.locator('[data-ntf-num]')).toHaveText(['#180656']); await expect(conf.locator('[data-ntf-phone]')).toHaveText('01000000003');
  await expect(conf.locator('[data-ntf-mlabel] .mlabel')).toHaveText('عربون'); // the same maker: the same label on each of his cards
  for (const a of mock.alerts) expect(JSON.stringify(a.meta || {})).not.toContain('01000000003'); // the phone is never in the alert
  // bell-redesign decision 20 (Safwat 28 Nov): a number not on the orders page says so; one that is opens its order over the page
  await card.locator('[data-ntf-num-open="9101"]').click(); await expect(page.getByRole('status').filter({ hasText: 'مش ظاهر في صفحة الأوردرات' })).toHaveCount(1);
  await conf.locator('[data-ntf-num-open="180656"]').click();
  await expect(page.locator('#orders #cdlg').first()).toBeVisible(); await expect(bell).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.locator('.notif-btn').click(); const bell2 = page.locator('.menu.notif'); await expect(bell2).toBeVisible();
  await bell.locator('.ntf-nav-item', { hasText: 'الفريق' }).click();
  await expect(bell.locator('.ntf-item').first().locator('.av.letter')).toHaveText('س');
  await bell.locator('.ntf-nav-item', { hasText: 'خدمة العملاء' }).click();
  await bell.locator('.ntf-item').first().locator('.txt>b').click();
  // Safwat 28 Nov (alert-popup decision 1): the card opens the one alert popup — his mark and card, his late orders and «مشاركة مع المبتكر» inside
  const pop = page.locator('.modal[data-alert-popup]'); await expect(pop).toBeVisible(); await expect(pop).toContainText('Art Craft');
  await expect(pop.locator('.ap-head .av')).toHaveCount(1); await expect(pop.locator('.ap-lv')).toHaveText('حرج');
  await expect(pop.locator('[data-ap-act="share"]')).toHaveCount(1); await expect(page).toHaveURL(/#dashboard/);
  // a number on his card inside the popup: one not on the orders page says so, and the popup stays on the alert
  await pop.locator('[data-ntf-num-open="9101"]').click(); await expect(page.getByRole('status').filter({ hasText: 'مش ظاهر في صفحة الأوردرات' }).first()).toBeVisible();
  await expect(pop.locator('[data-ap-view="main"]')).toBeVisible();
  await expect.poll(() => [601, 603].every((id) => mock.alertReads.some((r) => r.alert_id === id))).toBe(true);
});

// Safwat 2 Dec — «راجع تصميم بوب اب تنبيهات المبتكرين و اتاكد انها مصممة بشكل احترافي و منظم … منسقة و سهلة التعامل» (alert-popup
// decisions 7–10): the head and the alert's card are one block and the maker's mark is a fixed circle whatever his photo's size (it
// took the whole popup); his late orders are cards by sub-order — the number opens the order inside the popup, each product with its
// picture and its status to change in place; a delay says itself by a word and an icon; a product's status is saved on ITS line (a
// sub-order of two products used to save the second one's change on the first)
test('the makers\' alert popup reviewed: one alert block with a 44px mark, his late orders as cards by sub-order, each product\'s status saved on its own line — here and in the order\'s view', async ({ page }) => {
  // his photo on the site at 600×600
  await page.route(ART_LOGO, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#888"/></svg>' }));
  const ART = 'a0000000-0000-4000-8000-000000000001';
  const vm = (st, pcs, nums) => ({ lv: st === 'late' ? 'critical' : 'important', g: 'vendor', gid: ART, gname: 'Art Craft', n: nums.length, pcs, st, sk: st, nums, v: { n: 'Art Craft', s: st === 'late' ? 'متأخر' : 'قابل للتأخير' } });
  mock.orderItems.find((i) => i.id === 5004).removed = false; // the second product of his order 180686 is on the order
  mock.alerts = [
    { id: 701, at: iso(10), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('late', 5, ['9101']) },
    { id: 703, at: iso(30), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'x1|mk:risk:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('risk', 3, ['180686']) }];
  mock.alertReads = [];
  await signIn(page, 'orders');
  await expect.poll(() => page.evaluate(() => !!(window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get('180686')))).toBe(true);
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item').first().locator('.txt>b').click();
  const pop = page.locator('.modal[data-alert-popup]'); await expect(pop).toBeVisible();
  // one block: the mark, his name, when, the level — then his card from the phone on (his name is in the head already)
  const alertBox = pop.locator('[data-ap-alert]'); await expect(alertBox).toHaveCount(1);
  await expect(alertBox.locator('.ap-head b')).toHaveText('Art Craft'); await expect(alertBox.locator('.ap-lv')).toHaveText('حرج');
  const mark = alertBox.locator('.ap-head .av'); await expect(mark).toHaveCount(1);
  await expect(mark.locator('img')).toHaveCount(1);
  await expect.poll(async () => { const b = await mark.boundingBox(); const i = await mark.locator('img').boundingBox(); return [Math.round(b.width), Math.round(b.height), i.width <= 44.5 && i.height <= 44.5]; }).toEqual([44, 44, true]);
  await expect(alertBox.locator('[data-ntf-name]')).toBeHidden();
  await expect(alertBox.locator('[data-ntf-phone]')).toHaveText('01000000003'); await expect(alertBox.locator('[data-ntf-copy]')).toBeVisible(); await expect(alertBox.locator('[data-ntf-wa]')).toHaveAttribute('href', 'https://wa.me/201000000003');
  await expect(alertBox.locator('[data-ntf-state]')).toHaveText(['1 متأخر', '1 قابل للتأخير']); await expect(alertBox.locator('[data-ntf-num]')).toHaveText(['#9101', '#180686']);
  await expect(pop.locator('.ap-sec', { hasText: 'التنبيه' }).filter({ hasNotText: 'أوردراته' })).toHaveCount(0); // no second «التنبيه» head under the popup's own
  // his late orders: one card for the sub-order, its two products each with a picture and its status
  const late = pop.locator('[data-ap-late]'); await expect(late).toHaveAttribute('data-ap-late', '1');
  const grp = late.locator('[data-ap-late-order="180686"]'); await expect(grp).toHaveCount(1);
  await expect(grp.locator('.ap-sc-h')).toContainText('#180686'); await expect(grp.locator('.ap-sc-h')).toContainText('هدير عميل'); await expect(grp.locator('.ap-sc-h')).toContainText(/عمره \d+ يوم/);
  const dl = grp.locator('.ap-sc-h [data-ap-dl]'); await expect(dl).toHaveText(/متأخر|قابل للتأخير/); await expect(dl.locator('svg')).toHaveCount(1); // the word and an icon — never the colour alone
  await expect(grp.locator('.ap-line')).toHaveCount(2); await expect(grp.locator('.ap-line .ap-pic')).toHaveCount(2);
  await expect(grp.locator('.ap-line .ap-lt > b')).toHaveText(['Cushion', 'Cushion Cover']); await expect(grp.locator('.ap-line .ap-fact').first()).toHaveText(/^الكمية \d+$/);
  await expect(grp.locator('.ap-ls-l')).toHaveText(['حالة المنتج', 'حالة المنتج']);
  const first = grp.locator('[data-ap-ss="5003"]'); const second = grp.locator('[data-ap-ss="5004"]');
  await expect(first).toHaveAttribute('aria-label', 'حالة المنتج — Cushion'); await expect(second).toHaveAttribute('aria-label', 'حالة المنتج — Cushion Cover');
  await expect(second).toHaveValue(''); // no status yet: said as it is, not as the list's first choice
  // the second product's status: saved on the second product
  await second.selectOption('قيد التنفيذ');
  await expect(page.locator('.toast', { hasText: 'حالة المنتج اتحفظت' }).first()).toBeVisible();
  await expect.poll(() => mock.orderItems.filter((i) => i.order_id === 180686).map((i) => [i.id, i.status || ''])).toEqual([[5003, ''], [5004, 'قيد التنفيذ']]);
  // Safwat 2 Dec (2026-12-02-sub-card.md): the card's foot — the orders page's own «تاريخ تبليغ المبتكر» and «ملاحظة», for the whole sub-order
  const foot = grp.locator('[data-ap-sc-foot]'); await expect(foot).toHaveCount(1);
  await expect(foot).toContainText('تاريخ تبليغ المبتكر'); await expect(foot).toContainText('ملاحظة');
  const exp = foot.locator('input[id^="ap-exp-"]'); await exp.fill('25/11/2026'); await exp.press('Tab');
  await expect(page.locator('.toast', { hasText: 'تاريخ تبليغ المبتكر اتحفظ' }).first()).toBeVisible();
  await expect.poll(() => mock.orderItems.filter((i) => i.order_id === 180686).map((i) => String(i.expected_at || '').slice(0, 10))).toEqual(['2026-11-25', '2026-11-25']);
  const note = foot.locator('textarea.ap-sc-note'); const save = foot.locator('[data-ap-cm-save]');
  await expect(save).toBeDisabled(); await note.fill('المبتكر قال هيسلّم الخميس'); await expect(save).toBeEnabled(); await save.click();
  await expect(page.locator('.toast', { hasText: 'الملاحظة اتحفظت' }).first()).toBeVisible(); await expect(save).toBeDisabled();
  await expect.poll(() => mock.orderItems.filter((i) => i.order_id === 180686).map((i) => i.comment || '')).toEqual(['المبتكر قال هيسلّم الخميس', 'المبتكر قال هيسلّم الخميس']);
  // the number opens the order inside the popup: the same lines, the same rule
  await grp.locator('[data-ap-order="180686"]').click();
  await expect(pop.locator('[data-ap-view="order"]')).toBeVisible(); await expect(pop.locator('.ap-head .av')).toHaveCount(1); // the head stays above «رجوع للتنبيه»
  await expect(pop.locator('[data-ap-ss="5004"]')).toHaveValue('قيد التنفيذ'); await expect(pop.locator('[data-ap-ss="5003"]')).toHaveValue('');
  const oc = pop.locator('[data-ap-view="order"] .ap-sc', { hasText: '#180686' }); await expect(oc).toContainText('2 منتجات');
  await expect(oc.locator('textarea.ap-sc-note')).toHaveValue('المبتكر قال هيسلّم الخميس'); // the same card, the same note
  await pop.locator('[data-ap-ss="5003"]').selectOption('مؤكد');
  await expect.poll(() => mock.orderItems.filter((i) => i.order_id === 180686).map((i) => [i.id, i.status || ''])).toEqual([[5003, 'مؤكد'], [5004, 'قيد التنفيذ']]);
  await pop.locator('[data-ap-back]').click(); await expect(pop.locator('[data-ap-view="main"]')).toBeVisible();
  await expect(pop.locator('[data-ap-act="share"]')).toBeEnabled(); await expect(pop.locator('[data-ap-act="maker"]')).toHaveCount(1);
});

// Safwat 3 Dec («مش كلهم شبه بعض»): a late sub-order's card is the same stacked card as an about-to-be one — its head on top, its products
// under it, its foot last, each the card's width. Its tone was the class `late`, and the page-wide `.late` (an inline red word) made it a
// row of three (head, products and foot side by side, «حالة المنتج» over the SKU)
test('the makers\' alert popup: a late sub-order\'s card stacks like any other — head, products, foot, each the card\'s width', async ({ page }) => {
  await page.route(ART_LOGO, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#888"/></svg>' }));
  const ART = 'a0000000-0000-4000-8000-000000000001';
  mock.orders.find((o) => o.id === 180686).confirm_at = cairoDay(-10); // confirmed 10 days ago: past the 7 days of making — late
  mock.orderItems.find((i) => i.id === 5004).removed = false;
  mock.alerts = [{ id: 701, at: iso(10), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null,
    meta: { lv: 'critical', g: 'vendor', gid: ART, gname: 'Art Craft', n: 1, pcs: 3, st: 'late', sk: 'late', nums: ['180686'], v: { n: 'Art Craft', s: 'متأخر' } } }];
  mock.alertReads = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'orders');
  await expect.poll(() => page.evaluate(() => !!(window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get('180686')))).toBe(true);
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item').first().locator('.txt>b').click();
  const pop = page.locator('.modal[data-alert-popup]'); await expect(pop).toBeVisible();
  const grp = pop.locator('[data-ap-late-order="180686"]'); await expect(grp).toHaveCount(1);
  await expect(grp).toHaveAttribute('data-ap-tone', 'late');
  await expect(grp.locator('.ap-sc-h [data-ap-dl]')).toHaveText(/متأخر/);
  const shape = await grp.evaluate((c) => { const r = (q) => c.querySelector(q).getBoundingClientRect(); const cs = getComputedStyle(c); const card = c.getBoundingClientRect();
    const hd = r('.ap-sc-h'); const ln = r('.ap-sc-lines'); const ft = r('.ap-sc-f');
    return { bare: c.classList.contains('late'), dir: cs.display + ' ' + cs.flexDirection, stacked: hd.bottom <= ln.top + 1 && ln.bottom <= ft.top + 1,
      wide: [hd, ln, ft].every((x) => Math.abs(x.width - (card.width - 5)) <= 2), color: getComputedStyle(c.querySelector('.ap-sc-f')).color !== getComputedStyle(c.querySelector('[data-ap-dl]')).color }; });
  expect(shape).toEqual({ bare: false, dir: 'flex column', stacked: true, wide: true, color: true });
  // the product's status sits beside the product, never over its SKU
  const over = await grp.locator('.ap-line').first().evaluate((l) => { const a = l.querySelector('.ap-sku').getBoundingClientRect(); const b = l.querySelector('.ap-ls').getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
  expect(over).toBe(false);
});

// the same popup on a phone: nothing off the screen, the status lists a finger wide
test('the makers\' alert popup on a phone (390): the alert block, the cards and the status lists fit — nothing off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route(ART_LOGO, (route) => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="#888"/></svg>' }));
  const ART = 'a0000000-0000-4000-8000-000000000001';
  const vm = (st, pcs, nums) => ({ lv: st === 'late' ? 'critical' : 'important', g: 'vendor', gid: ART, gname: 'Art Craft', n: nums.length, pcs, st, sk: st, nums, v: { n: 'Art Craft', s: st === 'late' ? 'متأخر' : 'قابل للتأخير' } });
  mock.orderItems.find((i) => i.id === 5004).removed = false;
  mock.alerts = [
    { id: 701, at: iso(10), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('late', 5, ['9101', '9102', '9103', '9104']) },
    { id: 703, at: iso(30), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'x1|mk:risk:a', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: vm('risk', 3, ['180686']) }];
  mock.alertReads = [];
  await signIn(page, 'orders');
  await expect.poll(() => page.evaluate(() => !!(window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get('180686')))).toBe(true);
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item').first().locator('.txt>b').click();
  const pop = page.locator('.modal[data-alert-popup]'); await expect(pop).toBeVisible();
  const fits = () => pop.evaluate((m) => { const W = window.innerWidth; const out = []; m.querySelectorAll('.ap-alert, .ap-head, .ap-card-in, .ntf-nums, .ntf-num, .ap-sc, .ap-sc-h, .ap-sc-f, .ap-sc-note, .ap-line, .ap-sel, .modal-f button').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && (r.left < -0.5 || r.right > W + 0.5)) out.push(el.className); }); return out; });
  expect(await fits()).toEqual([]);
  const mark = await pop.locator('.ap-head .av').boundingBox(); expect([Math.round(mark.width), Math.round(mark.height)]).toEqual([44, 44]);
  const selBox = await pop.locator('[data-ap-ss="5004"]').boundingBox(); expect(selBox.height).toBeGreaterThanOrEqual(36);
  const line = await pop.locator('.ap-line').first().boundingBox(); expect(selBox.width).toBeGreaterThan(line.width * 0.7); // the status takes its own row on a phone
  await pop.locator('[data-ap-order="180686"]').click(); await expect(pop.locator('[data-ap-view="order"]')).toBeVisible();
  expect(await fits()).toEqual([]);
});

test('the rule\'s roles: green labels with ×, and «+» adds one — saved at once', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  const rule = page.locator('[data-nr-rule="r1"]'); const roles = rule.locator('[data-nr-roles-of="r1"]');
  await expect(roles.locator('.nr-role')).toHaveCount(2);
  await roles.locator('.nr-role', { hasText: 'خدمة العملاء' }).locator('.x').click();
  await expect.poll(() => (mock.notif.rules.find((r) => r.id === 'r1') || {}).roles).toEqual(['admin']);
  await expect(page.locator('[data-nr-roles-of="r1"] .nr-role')).toHaveCount(1);
  await expect(page.locator('[data-nr-roles-of="r1"] .nr-role .x')).toBeDisabled(); // the last role stays
  await page.locator('[data-nr-roles-of="r1"] .nr-role-add').click();
  await page.getByRole('menuitem', { name: 'خدمة العملاء' }).click();
  await expect.poll(() => (mock.notif.rules.find((r) => r.id === 'r1') || {}).roles).toEqual(['admin', 'cs']);
});

test('0162 several elements in one alert: «+ عنصر تاني» with its own lists and ×, «طريقة التنبيه» فردي / تقرير — saved as conds + mode; the card says them', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-rule="r1"] > .pop-anchor [aria-haspopup=menu]').click();
  await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await form.locator('[data-nr-cond-add]').click();
  await expect(form.locator('[data-nr-cond]')).toHaveCount(1);
  await form.locator('[data-nr-save]').click();
  await expect(form.locator('.ferr')).toHaveText('اختار العنصر (العنصر 2)');
  await form.locator('#nr-el-2').click(); await page.getByRole('option', { name: 'الأوردرات الرئيسية' }).click();
  await form.locator('#nr-type-2').click(); await page.getByRole('option', { name: 'حالة التأخير' }).click();
  await form.locator('#nr-state-2').click(); await page.getByRole('option', { name: 'متأخر', exact: true }).click();
  await expect(form.locator('[data-nr-level]')).toHaveAttribute('data-nr-level', 'critical'); // the highest of its elements
  // a third one, then × takes it off
  await form.locator('[data-nr-cond-add]').click(); await expect(form.locator('[data-nr-cond]')).toHaveCount(2);
  await form.locator('[data-nr-cond-x="1"]').click(); await expect(form.locator('[data-nr-cond]')).toHaveCount(1);
  await expect(form.locator('[data-nr-mode-pick="single"]')).toHaveAttribute('aria-checked', 'true');
  await form.locator('[data-nr-mode-pick="report"]').click(); await expect(form.locator('[data-nr-mode-pick="report"]')).toHaveAttribute('aria-checked', 'true');
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  const r1 = mock.notif.rules.find((r) => r.id === 'r1');
  expect([r1.mode, r1.conds]).toEqual(['report', [{ element: 'orders', type: 'delay', state: 'late', sub: null, param: null }]]);
  const card = page.locator('[data-nr-rule="r1"]');
  await expect(card).toContainText('الأوردرات الرئيسية › حالة التأكيد › غير مؤكد + الأوردرات الرئيسية › حالة التأخير › متأخر');
  await expect(card.locator('[data-nr-mode="report"]')).toHaveText('تقرير');
  await expect(card).toHaveClass(/lv-critical/); // the highest level of its elements on the card's edge
  await expect(page.locator('[data-nr-stats]')).toContainText('حرج');
});

test('Safwat 28 Nov — any alert opens one popup in the middle: an order\'s details editable inside it (the order page\'s own confirm), «رجوع للتنبيه»; a page only by «روح للصفحة»', async ({ page }) => {
  mock.alerts = [
    { id: 801, at: iso(2), kind: 'rule:orders.confirm', title: 'أوردر في انتظار الرد — IB-180656', body: 'في انتظار الرد · عمره 10 يوم', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'o:180656', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'important' } },
    { id: 802, at: iso(4), kind: 'rule:team.status', title: 'لم يسجل انصراف', body: 'سارة مسجّلتش انصراف', role_id: null, user_id: ADMIN_ID, entity: 'hr-team', entity_id: 'noout:9', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'important' } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' }).click();
  const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible();
  await expect(page.locator('.menu.notif')).toHaveCount(0); await expect(page).toHaveURL(/#dashboard/);
  await expect.poll(() => mock.alertReads.some((r) => r.alert_id === 801)).toBe(true); // read as it opens
  await expect(ap.locator('[data-ap-view="main"]')).toContainText('عمره 10 يوم');
  await ap.locator('[data-ap-act="order"]').click();
  await expect(ap.locator('[data-ap-view="order"]')).toContainText('IB-180656');
  await expect(ap.locator('[data-ap-view="order"]')).toContainText('<img src=x'); // the customer's name is text
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  // Safwat 28 Nov («نحط صور المنتجات في تفاصيل الاوردرات … منظم و احترافي»): the money in one strip, the products by sub-order, each with
  // its picture (the site's image of the SKU, else a mark) — one line per product
  await expect(ap.locator('[data-ap-money]')).toContainText('المتبقي');
  const lines = ap.locator('[data-ap-line]'); const n = await lines.count(); expect(n).toBeGreaterThan(0);
  await expect(ap.locator('.ap-line .ap-pic')).toHaveCount(n);
  expect(await ap.locator('.ap-sc').count()).toBeGreaterThan(0);
  const srcs = await ap.locator('.ap-pic img').evaluateAll((els) => els.map((e) => e.getAttribute('src')));
  expect(srcs.every((s) => /^(https:|data:image\/)/.test(s))).toBe(true);
  // editable: the confirm status — the order page's own confirmation, then its write
  await ap.locator('#ap-cf').selectOption('غير مؤكد');
  const ok = page.locator('.modal[role=dialog]', { hasText: 'تحديث الأوردر IB-180656' }); await expect(ok).toBeVisible();
  await ok.getByRole('button', { name: 'أكّد وسجّل' }).click();
  await expect.poll(() => mock.orders.find((o) => o.id === 180656).confirm).toBe('غير مؤكد');
  await ap.locator('[data-ap-back]').click(); await expect(ap.locator('[data-ap-view="main"]')).toBeVisible();
  await ap.getByRole('button', { name: 'إغلاق', exact: true }).last().click(); await expect(ap).toHaveCount(0);
  // another alert: a page — its name in the action, a view inside the popup, and the page only by «روح للصفحة»
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'لم يسجل انصراف' }).click();
  await ap.locator('[data-ap-act="page"]').click();
  await expect(ap.locator('[data-ap-page="hr-team"]')).toBeVisible(); await expect(page).toHaveURL(/#dashboard/);
  await ap.locator('[data-ap-goto]').click(); await expect(ap).toHaveCount(0); await expect(page).toHaveURL(/#hr-team/);
});

test('0162 a «تقرير» alert in the bell opens one table with every thing of its elements — a chip per element filters it, a row opens its order, «مشاركة»', async ({ page }) => {
  const items = [{ p: 'الأوردرات الرئيسية › غير مؤكد', t: 'أوردر غير مؤكد — IB-180656', b: 'غير مؤكد · عمره 2 يوم', e: 'orders/180656', g: null },
    { p: 'الأوردرات الرئيسية › غير مؤكد', t: 'أوردر غير مؤكد — IB-180651', b: 'غير مؤكد', e: 'orders/180651', g: null },
    { p: 'المبتكرين › أوردرات متأخرة', t: 'أوردر فرعي متأخر — IB-7', b: 'Art Craft · 2 منتج', e: 'orders/7', g: 'Art Craft' }];
  mock.alerts = [{ id: 701, at: iso(3), kind: 'rule:report', title: 'الشغل المتأخر — 3', body: '2 الأوردرات الرئيسية › غير مؤكد · 1 المبتكرين › أوردرات متأخرة', role_id: null, user_id: ADMIN_ID, entity: null, entity_id: 'report', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'critical', report: true, n: 3, items } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item').first().click();
  const pop = page.locator('.modal[data-alert-popup]', { has: page.locator('[data-alert-report]') });
  await expect(pop).toContainText('الشغل المتأخر');
  await expect(pop.locator('[data-ar-row]')).toHaveCount(3);
  await expect(pop.locator('thead th')).toHaveText(['العنصر', 'التنبيه', 'التفاصيل', 'صاحبه']);
  await pop.locator('[data-ar-part="المبتكرين › أوردرات متأخرة"]').click();
  await expect(pop.locator('[data-ar-row]')).toHaveCount(1); await expect(pop.locator('[data-ar-row]')).toContainText('Art Craft');
  await pop.locator('[data-ar-part=""]').click(); await expect(pop.locator('[data-ar-row]')).toHaveCount(3);
  await expect(pop.locator('[data-ap-act="share"]')).toBeEnabled();
  // Safwat 28 Nov: a row opens its order inside the same popup, «رجوع للتنبيه» brings the table back
  await pop.locator('[data-ar-row]').first().click();
  const ap = page.locator('.modal[data-alert-popup]'); // the same popup (the table is not in this view)
  await expect(ap.locator('[data-ap-view="order"]')).toBeVisible(); await expect(page).toHaveURL(/#dashboard/);
  await ap.locator('[data-ap-back]').click(); await expect(ap.locator('[data-ar-row]')).toHaveCount(3);
});

test('0163 the bell by role: a member sees only the main sections whose rules go to his roles, with all their sub-sections even at zero', async ({ page }) => {
  const M3 = '00000000-0000-4000-8000-0000000005c1'; const S3 = '00000000-0000-4000-8000-0000000005c2'; const S4 = '00000000-0000-4000-8000-0000000005c3';
  mock.notif.sections.push({ id: M3, parent_id: null, name: 'العمليات والشحن', icon: 'truck', sort: 2 }, { id: S3, parent_id: M3, name: 'جاهز للشحن للمخزن', icon: null, sort: 0 }, { id: S4, parent_id: M3, name: 'التجميع', icon: null, sort: 1 });
  mock.notif.rules.push({ id: 'r3', section_id: S3, name: 'جاهز للشحن للمخزن', element: 'subs', type: 'status', state: 'ready_hub', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin', 'ops'], channels: ['bell'], active: true, sub: null, param: null, days: [], template: null, sort: 0 },
    { id: 'r4', section_id: S4, name: 'تجميع أوردر عدّى مدته', element: 'inventory', type: 'consolidation', state: 'late', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin', 'ops'], channels: ['bell'], active: true, sub: null, param: null, days: [], template: null, sort: 0 });
  mock.alerts = [{ id: 801, at: iso(5), kind: 'rule:subs.status', title: 'جاهز للشحن للمخزن — IB-5', body: 'x', role_id: null, user_id: '00000000-0000-4000-8000-000000000002', entity: 'orders/5', entity_id: 'x:5', read_at: null, rule_id: 'r3', section_id: S3, hide_at: null, meta: { lv: 'important' } }];
  mock.alertReads = [];
  await page.goto('/');
  await page.fill('#lg-id', 'ops.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  await expect(bell.locator('.ntf-nav-item')).toHaveText([/العمليات والشحن/]); // not «خدمة العملاء» (cs) nor «الفريق» (admin)
  await expect(bell.locator('.tab')).toHaveText([/الكل \(1\)/, /جاهز للشحن للمخزن \(1\)/, /التجميع \(0\)/]); // «التجميع» there at zero
});

// 0164 (Safwat 24 Nov — «اي تعديلات اعملها في اعدادات التبيهات تسمع في البوب اب بتاع التنبيهات بمجرد الحفظ»): the rule's element changed in
// its form → its old alerts leave the bell at once, without a reload
test('0164 a rule\'s element changed in the settings: its old alerts leave the bell the moment it is saved', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' })).toHaveCount(1);
  await page.keyboard.press('Escape');
  await page.locator('[data-nr-rule="r1"]').getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await form.locator('#nr-el').click(); await page.getByRole('option', { name: 'عهدة التشغيل' }).click();
  await form.locator('#nr-type').click(); await page.getByRole('option', { name: 'الرصيد' }).click();
  await form.locator('#nr-state').click(); await page.getByRole('option', { name: 'العهدة قربت تخلص' }).click();
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  await expect.poll(() => mock.alerts.find((a) => a.id === 501).hide_at).not.toBeNull();
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' })).toHaveCount(0);
});

// Safwat 24 Nov — «لما ادوس علي التابس اللي جوه التنبيهات تبطل تتنقل لاول الكاروسيل لوحدها»: a chip far along the strip pressed → the
// strip stays where it was (the picked chip in view), it never jumps back to its start
test('the bell\'s sub-section chips: pressing one far along the strip keeps the strip where it was', async ({ page }) => {
  const subs = Array.from({ length: 9 }, (_, i) => ({ id: '00000000-0000-4000-8000-0000000005c' + i, parent_id: M1, name: 'قسم فرعي طويل شوية رقم ' + (i + 1), sort: i + 1 }));
  mock.notif.sections.push(...subs);
  mock.notif.rules.push(...subs.map((x, i) => ({ id: 'rx' + i, section_id: x.id, name: 'x' + i, element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], sub: null, param: null, days: [], channels: ['bell'], template: null, active: true, sort: 0 })));
  await page.setViewportSize({ width: 1100, height: 800 });
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const strip = page.locator('.menu.notif .ntf-chiptabs');
  await expect(strip.locator('.tab')).toHaveCount(11);
  const far = strip.locator('.tab').nth(8);
  await far.scrollIntoViewIfNeeded();
  const before = await strip.evaluate((x) => x.scrollLeft);
  expect(Math.abs(before)).toBeGreaterThan(50); // the strip did move
  await far.click();
  await expect(strip.locator('.tab').nth(8)).toHaveAttribute('aria-selected', 'true');
  const after = await page.locator('.menu.notif .ntf-chiptabs').evaluate((x) => x.scrollLeft);
  expect(Math.abs(after - before)).toBeLessThan(40);
  await expect(page.locator('.menu.notif .ntf-chiptabs .tab').nth(8)).toBeInViewport();
});

// 0165 (Safwat 24 Nov — «خلي المستخدم يقدر يختار اهمية التنبية … حرج … مهم … عادي … للمعرفة»): four levels in the alert's form, the
// state's own picked till the admin picks; saved with the rule, on its card, and the bell's alerts follow it
test('0165 the alert\'s level: four to pick in its form — saved with the rule, on its card and in the bell', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-rule="r1"]').getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  const pick = form.locator('[data-nr-level-pick]');
  await expect(pick).toHaveText([/حرج/, /مهم/, /عادي/, /للمعرفة/]);
  await expect(form.locator('[data-nr-level-pick="important"]')).toHaveAttribute('aria-checked', 'true'); // the state's own
  await expect(form.locator('[data-nr-level]')).toContainText('تلقائي من الوضع');
  await form.locator('[data-nr-level-pick="normal"]').click();
  await expect(form.locator('[data-nr-level-pick="normal"]')).toHaveAttribute('aria-checked', 'true');
  await expect(form.locator('[data-nr-level]')).toContainText('اخترتها إنت');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(mock.notif.rules.find((r) => r.id === 'r1').level).toBe('normal');
  await expect(page.locator('[data-nr-rule="r1"] .nr-lv')).toHaveText('عادي');
  // the bell: an alert of that level carries «عادي», below the important ones
  mock.alerts.find((a) => a.id === 501).meta = { lv: 'normal' };
  await page.evaluate(() => window.IBAlerts.load());
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' }).locator('.ntf-lv')).toHaveText('عادي');
});

// Safwat 25 Nov — «كل تنبيهات المساعدين بتيجي جوه المساعدين بس»: in the assistants' main section a new alert's element is «الذكاء الاصطناعي»
// and nothing else
test('0167 the assistants\' section: a new alert there offers the assistants\' element only', async ({ page }) => {
  const M9 = '00000000-0000-4000-8000-0000000005d1'; const S9 = '00000000-0000-4000-8000-0000000005d2';
  mock.notif.sections.push({ id: M9, parent_id: null, name: 'مساعدين الذكاء الاصطناعي', icon: null, sort: 9 }, { id: S9, parent_id: M9, name: 'التصميم', icon: null, sort: 0 });
  await signIn(page, 'settings-notifications');
  const tree = page.locator('[data-nr-tree]');
  await tree.locator('[data-nr-tab]', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  await tree.locator('[data-nr-add="' + S9 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-el').click();
  await expect(page.getByRole('option')).toHaveText(['الذكاء الاصطناعي']);
});

// Safwat 25 Nov — «في تنبيهات خدمة العملاء عايز … اول حرف من اسم العميل و رقم تليفونه و اقدر اخدوا كوبي او اروح علي الواتساب و تحتيها
// حالة الاوردر و لو متاخر او قابل للتاخير يبقا محتاج للمتابعة و عدد الاوردرات الفرعية و المورد المتأخر»: the order alert's card
test('customer service\'s order alert: the customer\'s first letter, the phone (copy / WhatsApp), the status, «محتاج متابعة», the sub-orders and the late maker', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  mock.alerts = [{ id: 601, at: iso(3), kind: 'rule:orders.confirm', title: 'أوردر غير مؤكد — IB-180686', body: 'غير مؤكد · عمره 8 يوم', role_id: null, user_id: ADMIN_ID, entity: 'orders/180686', entity_id: 'o:180686', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null,
    meta: { lv: 'important', g: 'customer', gid: '180686', gname: 'هدير عميل', ost: 'جاري التنفيذ', dl: 'late', subs: 2, lm: ['Art Craft'], rm: ['Antikiano'],
      mk: [{ n: 'Art Craft', p: 3, s: 'جاري التنفيذ', d: 'late' }, { n: 'Antikiano', p: 1, s: 'جاهز للشحن من المبتكر للمخزن', d: 'risk' }] } }];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const card = page.locator('.menu.notif .ntf-item.cust');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.av.letter')).toHaveText('ه');
  await expect(card.locator('[data-ntf-phone]')).toHaveText('01000007030');
  await expect(card.locator('[data-ntf-wa]')).toHaveAttribute('href', 'https://wa.me/201000007030');
  // Safwat 25 Nov — «انا عايز اسم العميل و شيل حالة الاوردر الرئيسي بس عدد الاوردرات الفرعية و كل فيندور قداموا عدد القطع و حالة التسليم»
  await expect(card.locator('[data-ntf-name]')).toHaveText('هدير عميل');
  await expect(card.locator('[data-ntf-chip]')).toHaveText(['2 أوردر فرعي']);
  await expect(card).not.toContainText('جاري التنفيذ · محتاج');
  await expect(card.locator('[data-ntf-follow]')).toHaveText('محتاج متابعة');
  const rows = card.locator('[data-ntf-maker]');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-ntf-maker', 'late');
  await expect(rows.nth(0)).toContainText('Art Craft'); await expect(rows.nth(0).locator('[data-ntf-pcs]')).toHaveText('3 قطع'); await expect(rows.nth(0)).toContainText('متأخر · جاري التنفيذ');
  await expect(rows.nth(1)).toHaveAttribute('data-ntf-maker', 'risk'); await expect(rows.nth(1).locator('[data-ntf-pcs]')).toHaveText('قطعة'); await expect(rows.nth(1)).toContainText('قابل للتأخير');
  // «نسخ» copies the number and leaves the bell open (the card's own click is the order)
  await card.locator('[data-ntf-copy]').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('01000007030');
  await expect(page.locator('.menu.notif')).toBeVisible();
});

// the template is the card (Safwat 25 Nov — «خليه قوالب التنبيهات ذكية بنفس الشكل اللي ظاهر عشان المستخدم لو عايز يعدل يقدر يعدل»): the
// order rule's form shows the card under its template as it is typed, and «حط القالب الأساسي» fills the default
test('the order rule\'s template: the card under it as it is typed; the default one button away', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-rule="r1"]').getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await form.locator('[data-nr-tpl-default]').click();
  await expect(form.locator('#nr-tpl')).toHaveValue(/\{التليفون\}/);
  const prev = form.locator('[data-nr-card-prev]');
  await expect(prev.locator('[data-ntf-phone]')).toHaveText('01012345678');
  await expect(prev.locator('[data-ntf-follow]')).toHaveText('محتاج متابعة');
  await expect(prev.locator('[data-ntf-maker]')).toHaveCount(2);
  await form.locator('#nr-tpl').fill('{العميل} · {حالة_الأوردر}');
  await expect(form.locator('[data-nr-card-prev] [data-ntf-chip]')).toHaveText(['جاري التنفيذ']);
  await expect(form.locator('[data-nr-card-prev] [data-ntf-phone]')).toHaveCount(0);
  await expect(form.locator('[data-nr-card-prev] [data-ntf-maker]')).toHaveCount(0);
  await expect(form.locator('[data-nr-vars]')).toContainText('{المبتكرين}');
  await expect(form.locator('[data-nr-vars]')).toContainText('{المبتكر_القابل_للتأخير}');
});

// bell-redesign decision 20 (Safwat 28 Nov — «في فيندورز اللوجو بتاعهم م ظاهر»): a maker with his photo in the system and no store logo on
// the site shows that photo (its signed link), not his letter
test('decision 20 — a maker\'s photo in the system is his mark in the bell', async ({ page }) => {
  const v = mock.vendors.find((x) => x.name === 'Art Craft'); v.logo_url = null; v.photo_path = v.id + '/photo.png'; mock.vendorPhotos.set(v.photo_path, { type: 'image/png', bytes: Buffer.alloc(0) });
  mock.alerts = [{ id: 701, at: iso(5), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:p', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null,
    meta: { lv: 'critical', g: 'vendor', gid: v.id, gname: 'Art Craft', n: 1, pcs: 1, st: 'late', sk: 'late', nums: ['9101'], v: { n: 'Art Craft', s: 'متأخر' } } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const item = page.locator('.menu.notif .ntf-item').first();
  await expect(item.locator('.av.img img')).toHaveAttribute('src', /vendor-photos/);
});

// 0179 (Safwat 29 Nov — «اقدر اغير الايقونة» → «أيقونة التنبيه نفسه»): the icon the admin picked for the rule is its alerts' mark in the bell,
// over who it is about
test('0179 — the alert\'s own icon picked in its form is its mark in the bell', async ({ page }) => {
  const v = mock.vendors.find((x) => x.name === 'Art Craft');
  mock.notif.rules.find((r) => r.id === 'r1').icon = 'truck';
  mock.alerts = [{ id: 702, at: iso(5), kind: 'rule:makers.making', title: 'أوردر فرعي متأخر', body: 'x', role_id: null, user_id: ADMIN_ID, entity: 'makers', entity_id: 'mk:late:q', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null,
    meta: { lv: 'critical', g: 'vendor', gid: v.id, gname: 'Art Craft', n: 1, pcs: 1, st: 'late', sk: 'late', nums: ['9102'], v: { n: 'Art Craft', s: 'متأخر' } } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const item = page.locator('.menu.notif .ntf-item').first();
  await expect(item.locator('.av.critical svg')).toHaveCount(1); await expect(item.locator('.av.letter, .av.img')).toHaveCount(0);
});

// 0186 (Safwat 30 Nov — «ضيف امكانية اني اقدر ارفع ايقونة من عندي»): an icon of the admin's own in the alert's form — drawn to 64×64 and
// kept on the rule as a data: URI; no SVG; it is the alert's mark in the bell
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
test('0186 — «ارفع أيقونة» in the alert\'s form: the picture on its tile and the card\'s preview, saved on the rule, the mark in the bell; an SVG is refused', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  await page.locator('[data-nr-rule="r1"]').getByRole('button', { name: /إجراءات/ }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' }); await expect(form).toBeVisible();
  // an SVG: refused, nothing changes
  await form.locator('[data-nr-icon-file]').setInputFiles({ name: 'icon.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
  await expect(page.locator('.toast.show')).toContainText('PNG أو JPG أو WebP'); await expect(form.locator('[data-nr-icon-img]')).toHaveCount(0);
  // a PNG: drawn to 64×64, its tile picked, «تلقائي» not, the card's preview shows it
  await form.locator('[data-nr-icon-file]').setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: PNG1 });
  await expect(form.locator('[data-nr-icon-img]')).toHaveAttribute('aria-checked', 'true'); await expect(form.locator('[data-nr-icon-pick=""]')).toHaveAttribute('aria-checked', 'false');
  await expect(form.locator('[data-nr-icons]')).toHaveAttribute('data-nr-icons', 'img'); await expect(form.locator('[data-nr-icon-upload]')).toContainText('غيّرها');
  await expect(form.locator('[data-nr-prev-icon="img"] img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  expect(await form.locator('[data-nr-icon-img] img').evaluate((im) => new Promise((ok) => { const x = new Image(); x.onload = () => ok([x.naturalWidth, x.naturalHeight]); x.src = im.src; }))).toEqual([64, 64]);
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  const r1 = mock.notif.rules.find((r) => r.id === 'r1');
  expect(r1.icon_img).toMatch(/^data:image\/png;base64,/); expect(r1.icon_img.length).toBeLessThanOrEqual(20000); expect(r1.icon || null).toBe(null);
  // the bell: the alert's mark is the picture
  await page.evaluate(() => { location.hash = 'dashboard'; }); await page.locator('.notif-btn').click();
  const item = page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' }).first();
  await expect(item.locator('.av.img img')).toHaveAttribute('src', /^data:image\/png;base64,/);
  // a kit icon picked again takes its place (the picture goes)
  await page.keyboard.press('Escape'); await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.locator('[data-nr-rule="r1"]').getByRole('button', { name: /إجراءات/ }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  await expect(form.locator('[data-nr-icon-img]')).toHaveCount(1); await form.locator('[data-nr-icon-pick="truck"]').click();
  await expect(form.locator('[data-nr-icon-img]')).toHaveCount(0); await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect([r1.icon, r1.icon_img]).toEqual(['truck', null]);
});

// the trends from free sources (0175 — Safwat 28 Nov: «في الجرس تنبيهات الترندات بتيجي في المساعدين»): «آخر التريندات» opens its batch in
// the same popup — each trend a link to its post — with the assistant's chat and its page from there
test('0175 — a «آخر التريندات» alert opens its batch in the popup: each trend a link, «كمّل مع المساعد» and «كل التريندات»', async ({ page }) => {
  const B = 'b0000000-0000-4000-8000-00000000a175'; const now = new Date().toISOString();
  mock.mkt.trends = [
    { id: 91, batch: B, title: 'فيديو مكرمية الأكتر مشاهدة', summary: null, source: 'YouTube', url: 'https://www.youtube.com/watch?v=AAAAAAAAAA1', kind: 'video', platform: 'youtube', tag: 'مكرمية', thumb: null, author: 'قناة الهاند ميد', views: 52000, likes: null, comments: null, posted_at: now, external_id: 'AAAAAAAAAA1', found_at: now },
    { id: 92, batch: B, title: 'مكرمية حائط', summary: 'طالع +250% في بحث جوجل في مصر', source: 'Google Trends', url: 'https://trends.google.com/trends/explore?geo=EG&q=x', kind: 'search', platform: 'google', tag: 'مكرمية', thumb: null, author: null, views: null, likes: null, comments: null, posted_at: null, external_id: 'gt-2026-11-28-0a1b2c3d', found_at: now },
    { id: 93, batch: 'b0000000-0000-4000-8000-00000000a170', title: 'دفعة تانية', summary: null, source: 'Later', url: 'https://later.com/x', kind: 'image', platform: 'web', tag: null, thumb: null, author: null, views: null, likes: null, comments: null, posted_at: null, external_id: null, found_at: now }];
  mock.alerts = [{ id: 811, at: iso(2), kind: 'rule:ai.designer', title: 'آخر التريندات', body: '2 تريند جديد (يوتيوب 1 · بحث جوجل 1) — فيديو مكرمية الأكتر مشاهدة', role_id: null, user_id: ADMIN_ID, entity: 'ai-designer', entity_id: 'tr:' + B, read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'normal' } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'آخر التريندات' }).click();
  const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible();
  const list = ap.locator('[data-ap-trends] .ap-trends-l li');
  await expect(list).toHaveCount(2); // the batch's own, not the other one
  await expect(ap.locator('[data-ap-trend="youtube"]')).toHaveAttribute('href', 'https://www.youtube.com/watch?v=AAAAAAAAAA1');
  await expect(list.nth(0)).toContainText('52,000 مشاهدة');
  await expect(list.nth(1)).toContainText('طالع +250%');
  await expect(ap.locator('[data-ap-act="chat"]')).toBeVisible();
  await ap.locator('[data-ap-act="page"]').click();
  await expect(ap.locator('[data-ap-view="page"]')).toBeVisible(); await expect(page).toHaveURL(/#dashboard/); // the page only by its own button
});

test('Safwat 12 Dec — the order\'s «تعليق خدمة العملاء» in the alert popup: written or changed there, saved on the order (the orders page\'s own note)', async ({ page }) => {
  mock.alerts = [{ id: 811, at: iso(2), kind: 'rule:orders.confirm', title: 'أوردر في انتظار الرد — IB-180656', body: 'في انتظار الرد', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'o:180656', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'important' } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' }).click();
  const ap = page.locator('.modal[data-alert-popup]');
  await ap.locator('[data-ap-act="order"]').click();
  const box = ap.locator('[data-ap-note]');
  await expect(box).toContainText('تعليق خدمة العملاء');
  const save = box.locator('[data-ap-note-save]'); await expect(save).toBeDisabled();
  await box.locator('textarea').fill('العميل طلب يتصل بيه بعد الساعة 5');
  await expect(save).toBeEnabled(); await save.click();
  await expect.poll(() => mock.orders.find((o) => o.id === 180656).note).toBe('العميل طلب يتصل بيه بعد الساعة 5');
  await expect(save).toBeDisabled();
});

test('Safwat 13 Dec — the alert popup\'s order status has every main status; «ملغي» opens the reason popup over it and saves the order cancelled', async ({ page }) => {
  mock.alerts = [{ id: 812, at: iso(2), kind: 'rule:orders.confirm', title: 'أوردر في انتظار الرد — IB-180656', body: 'في انتظار الرد', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'o:180656', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'important' } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'IB-180656' }).click();
  const ap = page.locator('.modal[data-alert-popup]');
  await ap.locator('[data-ap-act="order"]').click();
  const st = ap.locator('#ap-st');
  const opts = await st.locator('option').allTextContents();
  for (const x of ['ملغي', 'استرجاع', 'فشل']) expect(opts).toContain(x);
  const before = await st.inputValue();
  // «إلغاء» on the reason popup: nothing saved, the list goes back
  await st.selectOption('ملغي');
  const reason = page.locator('.modal', { hasText: 'إلغاء — IB-180656' });
  await expect(reason).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(reason).toHaveCount(0);
  await expect(st).toHaveValue(before);
  expect(mock.orders.find((o) => o.id === 180656).status).not.toBe('ملغي');
  // a reason: the order is cancelled
  await st.selectOption('ملغي');
  await expect(reason).toBeVisible();
  await reason.locator('#reason').click();
  await page.locator('[role=option]').first().click();
  await reason.getByRole('button', { name: 'تأكيد' }).click();
  await expect.poll(() => mock.orders.find((o) => o.id === 180656).status).toBe('ملغي');
});

// Safwat 22 Dec («عايز لو اخترت تاب معينة بعد ال scroll يثبت عنده و ميرجعنيش لاول تاب ويحطلي scroll bar رفيع» —
// docs/superpowers/plans/2026-12-22-tab-row.md): his thirteen main sections make a row longer than the page. Every press draws the page
// again, and the row used to start over from its first tab — the chosen one out of sight, and nothing to scroll the row with
const MANY = ['متابعة المبتكرين', 'العمليات والشحن', 'الرسائل', 'الرد الآلي', 'الحسابات', 'طلبات الفريق', 'المنتجات', 'المخزون', 'مساعدين الذكاء الاصطناعي', 'التقارير الذكية', 'التصميم والتصوير'];
const manySections = (notif) => MANY.forEach((name, i) => notif.sections.push({ id: '00000000-0000-4000-8000-0000000006' + String(i).padStart(2, '0'), parent_id: null, name, icon: null, sort: i + 2 }));
// the row found and read (or moved) in one step on the page: a redraw between finding it and reading it would read the old one
const tabRow = (page, q = '[data-nr-tabs]') => page.evaluate((sel) => { const l = document.querySelector(sel); const a = l.querySelector('[aria-selected="true"]'); const r = a.getBoundingClientRect(); const L = l.getBoundingClientRect(); const b = getComputedStyle(l, '::-webkit-scrollbar');
  return { x: Math.round(l.scrollLeft), on: a.textContent.replace(/\d+$/, '').trim(), inView: r.left >= L.left - 1 && r.right <= L.right + 1, more: l.scrollWidth - l.clientWidth, bar: [getComputedStyle(l).scrollbarWidth, b.display, b.height] }; }, q);
const moveRow = (page, x, q = '[data-nr-tabs]') => page.evaluate(([sel, to]) => { const l = document.querySelector(sel); l.scrollLeft = to === 'end' ? -l.scrollWidth : to; return Math.round(l.scrollLeft); }, [q, x]);

test('tab row: a section chosen far along the row keeps the row where it was; a redraw by itself, a half-hidden tab, coming back from «عام» and ← →; a slim bar under it', async ({ page }) => {
  manySections(mock.notif);
  await signIn(page, 'settings-notifications');
  const row = page.locator('[data-nr-tabs]'); await expect(row.getByRole('tab')).toHaveCount(13);
  const r0 = await tabRow(page); expect(r0.more).toBeGreaterThan(300); // longer than its place
  expect(r0.bar).toEqual(['auto', 'block', '12px']); // the slim bar, for a mouse
  // scrolled to its end, a tab there pressed: it opens and the row does not move
  const end = await moveRow(page, 'end'); expect(end).toBeLessThan(-300);
  await row.getByRole('tab', { name: 'التقارير الذكية' }).click();
  await expect.poll(async () => { const r = await tabRow(page); return [r.on, r.inView, Math.abs(r.x - end) <= 2]; }).toEqual(['التقارير الذكية', true, true]);
  // looking along the row while the page draws itself (a setting read again): the row stays under the member's eyes
  await moveRow(page, -120);
  expect(await page.evaluate(() => { const was = document.querySelector('[data-nr-tabs]'); document.dispatchEvent(new CustomEvent('ib:settings')); return was.isConnected; })).toBe(false); // drawn again
  expect(await tabRow(page)).toMatchObject({ x: -120, on: 'التقارير الذكية', inView: false });
  // a tab cut in half by the edge, pressed on the half that shows: it comes in whole, and the row moves by what that needs only
  const cut = await page.evaluate(() => { const l = document.querySelector('[data-nr-tabs]'); l.scrollLeft = 0; const L = l.getBoundingClientRect(); const t = [...l.querySelectorAll('[role=tab]')].find((x) => x.getBoundingClientRect().left < L.left - 20); let r = t.getBoundingClientRect();
    l.scrollLeft += r.left + r.width / 2 - L.left; r = t.getBoundingClientRect(); return { name: t.textContent.replace(/\d+$/, '').trim(), x: Math.round(l.scrollLeft), w: r.width, half: Math.round(r.left - L.left + r.width / 2), at: [L.left + r.width / 4, r.top + r.height / 2] }; });
  expect(Math.abs(cut.half)).toBeLessThanOrEqual(1); // half of it is out
  await page.mouse.click(cut.at[0], cut.at[1]);
  await expect.poll(async () => { const r = await tabRow(page); return [r.on, r.inView]; }).toEqual([cut.name, true]);
  const moved = Math.abs((await tabRow(page)).x - cut.x); expect(moved).toBeGreaterThan(cut.w / 2 - 2); expect(moved).toBeLessThan(cut.w / 2 + 40);
  // another view and back: the chosen section is the one in sight, not the first
  await row.getByRole('tab', { name: 'التقارير الذكية' }).click(); await expect.poll(async () => (await tabRow(page)).on).toBe('التقارير الذكية');
  await page.locator('[data-nf-view="general"]').click(); await expect(row).toHaveCount(0);
  await page.locator('[data-nf-view="details"]').click(); await expect(row).toBeVisible(); expect(await tabRow(page)).toMatchObject({ on: 'التقارير الذكية', inView: true });
  // the arrows go on from tab to tab, the focus with them (RTL: → is the one before)
  await row.getByRole('tab', { name: 'التقارير الذكية' }).focus();
  for (const name of ['مساعدين الذكاء الاصطناعي', 'المخزون']) { await page.keyboard.press('ArrowRight'); await expect(row.getByRole('tab', { name })).toBeFocused(); expect(await tabRow(page)).toMatchObject({ on: name, inView: true }); }
});

test('tab row on a phone: no bar, the row swiped as before — and a list chosen far along «القوائم والحالات» stays in sight', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, locale: 'ar-EG', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const m = await installSupabaseMock(page, { notifTree: { ...JSON.parse(JSON.stringify(TREE)) } }); manySections(m.notif);
  await signIn(page, 'settings-notifications');
  const row = page.locator('[data-nr-tabs]'); await expect(row.getByRole('tab')).toHaveCount(13);
  expect((await tabRow(page)).bar.slice(0, 2)).toEqual(['none', 'none']);
  await moveRow(page, 'end');
  await row.getByRole('tab', { name: 'المخزون' }).tap(); await expect.poll(async () => { const r = await tabRow(page); return [r.on, r.inView]; }).toEqual(['المخزون', true]);
  await page.evaluate(() => { location.hash = 'settings-lists'; }); const nav = page.locator('[data-lists-nav]'); await expect(nav).toBeVisible();
  await moveRow(page, 'end', '[data-lists-nav]'); const last = nav.getByRole('tab').last(); const id = await last.getAttribute('data-list-tab');
  await last.tap(); await expect(nav.locator('[data-list-tab="' + id + '"]')).toHaveAttribute('aria-selected', 'true');
  await expect.poll(async () => (await tabRow(page, '[data-lists-nav]')).inView).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(errors).toEqual([]); expect(m.unhandled).toEqual([]); await ctx.close();
});
