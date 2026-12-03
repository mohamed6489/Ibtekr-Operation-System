import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 1 Dec — «ضيف الذكاء الاصطناعي كعنصر في التنبيهات بالتقسيمة المرفوعة و وزع تنبيهات المعلومات على مساعدين الذكاء الاصطناعي بحسب دور
// كل واحد فيهم … و كل تنبيهات التحديث تبقى عند المدير العام يعني تيجي من خلاله» (docs/superpowers/plans/2026-12-02-ai-alerts.md, 0197):
// the alert form's «الذكاء الاصطناعي» = «معلومات» (each state its assistant's) and «تحديث» (the general manager's); a rule saved on
// an id of the first division that moved reads as its new one, and one on a type his drawing does not hold is gone (Safwat 3 Dec «امسحها»
// — not listed, 0211 deletes it); the bell marks an alert with the assistant it comes from, and its popup opens his chat. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const M_AI = '00000000-0000-4000-8000-0000000097a1'; const S_MGR = '00000000-0000-4000-8000-0000000097a2'; const S_DEV = '00000000-0000-4000-8000-0000000097a3'; const S_OPS = '00000000-0000-4000-8000-0000000097a4';
const M_SYS = '00000000-0000-4000-8000-0000000097b1'; const S_OLD = '00000000-0000-4000-8000-0000000097b2';
const now = Date.now(); const iso = (min) => new Date(now - min * 60000).toISOString();
const R = (id, section_id, name, element, type, state, x) => ({ id, section_id, name, element, type, state, at: '00:00', repeat: '24h', show: 'until_read', hours: 2, roles: ['admin'], ...(x || {}) });
const TREE = {
  sections: [{ id: M_AI, parent_id: null, name: 'مساعدين الذكاء الاصطناعي', sort: 0 }, { id: S_MGR, parent_id: M_AI, name: 'المدير العام', sort: 0 }, { id: S_DEV, parent_id: M_AI, name: 'البرمجة', sort: 1 },
    { id: S_OPS, parent_id: M_AI, name: 'التشغيل', sort: 2 }, { id: M_SYS, parent_id: null, name: 'السيستم', sort: 1 }, { id: S_OLD, parent_id: M_SYS, name: 'الأعطال', sort: 0 }],
  rules: [R('r-upd', S_MGR, 'إضافة قاعدة', 'ai', 'update', 'rule_add'), R('r-faults', S_DEV, 'أعطال النظام', 'ai', 'info', 'faults', { show: 'fixed', hours: 72 }),
    R('r-sum', S_OPS, 'ملخص الفريق اليومي', 'ai', 'stock', 'summary'), // a type of the first division his drawing does not hold — gone (0211)
    R('r-old', S_OLD, 'وجود عطل', 'faults', 'fault', 'found', { show: 'fixed', hours: 72 }), // saved before 0197
    R('r-links', S_OLD, 'ربط منصة وقف', 'system', 'links', 'down', { show: 'until_state', hours: 0, at: '09:00' })],
};
const ALERTS = [
  { id: 901, at: iso(3), kind: 'rule:ai.info', title: 'أعطال النظام', body: 'مزامنة الموقع فشلت 3 مرة (orders)', role_id: null, user_id: ADMIN_ID, entity: 'settings-integrations', entity_id: 'fault:sync:7', read_at: null, rule_id: 'r-faults', section_id: S_DEV, hide_at: null,
    meta: { lv: 'critical', g: 'agent', gid: 'dev', gname: 'المبرمج الذكي', n: 3 } },
  // written before the engine named the assistant (and before 0197 moved its rule): the mark comes from its rule's state
  { id: 902, at: iso(9), kind: 'rule:faults.fault', title: 'وجود عطل', body: '2 خطأ على الشاشة عند علي', role_id: null, user_id: ADMIN_ID, entity: 'settings-activity', entity_id: 'fault:crash:1', read_at: null, rule_id: 'r-old', section_id: S_OLD, hide_at: null, meta: { lv: 'critical' } },
  { id: 903, at: iso(6), kind: 'rule:ai.update', title: 'إضافة قاعدة', body: 'قاعدة جديدة: مفيش إيموجي', role_id: null, user_id: ADMIN_ID, entity: 'ai-manager', entity_id: 'note:1', read_at: null, rule_id: 'r-upd', section_id: S_MGR, hide_at: null,
    meta: { lv: 'info', g: 'agent', gid: 'manager', gname: 'المدير العام' } },
];
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)),
    mktAiAgentsMore: [{ id: 'manager', name: 'المدير العام', icon: 'sliders', perm: 'tickets.view', sees: ['orders', 'tickets'], role: 'الإدارة', builtin: true }],
    agentNotes: [{ agent: 'manager', kind: 'update', title: 'قاعدة جديدة: مفيش إيموجي', body: 'اتضافت قاعدة «مفيش إيموجي» — القسم: البراند · لكل المساعدين.', ref: 'upd:rule:add:abc:20261202091500' }] });
  mock.alerts = JSON.parse(JSON.stringify(ALERTS)); mock.alertReads = [];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
  if (hash && /^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}
const options = (page) => page.getByRole('option');

test('the alert form in the assistants\' section: «معلومات» and «تحديث» only, his drawing\'s states in its order, and who each comes from — saved as ai › update › rule_delete', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  const tree = page.locator('[data-nr-tree]');
  await tree.locator('[data-nr-tab]', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  await tree.locator('[data-nr-add="' + S_MGR + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-el').click(); await expect(options(page)).toHaveText(['الذكاء الاصطناعي']); await options(page).first().click();
  await form.locator('#nr-type').click(); await expect(options(page)).toHaveText(['معلومات', 'تحديث']); await page.getByRole('option', { name: 'معلومات' }).click();
  await form.locator('#nr-state').click();
  await expect(options(page)).toHaveText(['آخر التريندات', 'إعلانات المنافسين', 'أعطال النظام', 'حالة البيكسل', 'تحديثات ووردبريس', 'أداء الحملات الإعلانية', 'مشاكل API', 'مساحة التخزين', 'كفاءة النظام', 'أداء المنشورات (السوشيال ميديا)', 'إيقاف حملة تلقائي']);
  await page.getByRole('option', { name: 'مساحة التخزين' }).click();
  await expect(form.locator('#nr-param')).toHaveValue('80'); // the storage's limit, as it was
  await expect(form.locator('[data-nr-owner="dev"]')).toContainText('بييجي من «المبرمج الذكي»');
  await form.locator('#nr-state').click(); await page.getByRole('option', { name: 'آخر التريندات' }).click();
  await expect(form.locator('[data-nr-owner="designer"]')).toContainText('الديزاينر الذكي'); await expect(form.locator('#nr-param')).toHaveCount(0);
  await form.locator('#nr-state').click(); await page.getByRole('option', { name: 'إعلانات المنافسين' }).click();
  await expect(form.locator('[data-nr-owner="buyer"]')).toContainText('الميديا باير الذكي');
  // «تحديث»: all through the general manager
  await form.locator('#nr-type').click(); await page.getByRole('option', { name: 'تحديث' }).click();
  await expect(form.locator('[data-nr-owner]')).toHaveCount(0); // no state yet
  await form.locator('#nr-state').click();
  await expect(options(page)).toHaveText(['إضافة قاعدة', 'حذف قاعدة', 'تعديل قاعدة', 'إضافة سكيل', 'حذف سكيل', 'تعديل سكيل', 'إضافة مساعد', 'تعديل مساعد', 'حذف مساعد', 'نشر بوست', 'تعديل بوست', 'حذف بوست']);
  await page.getByRole('option', { name: 'حذف قاعدة' }).click();
  await expect(form.locator('[data-nr-owner="manager"]')).toContainText('بييجي من «المدير العام»');
  await form.locator('#nr-name').fill('قاعدة اتمسحت');
  await form.locator('[data-nr-roles] [role=checkbox]').first().click();
  await form.locator('[data-nr-save]').click();
  await expect(form).toHaveCount(0);
  const saved = mock.notif.rules.find((r) => r.name === 'قاعدة اتمسحت');
  expect([saved.element, saved.type, saved.state, saved.section_id]).toEqual(['ai', 'update', 'rule_delete', S_MGR]);
  const row = tree.locator('[data-nr-rule="' + saved.id + '"]');
  await expect(row.locator('.nr-part')).toHaveText('الذكاء الاصطناعي › تحديث › حذف قاعدة'); await expect(row.locator('[data-nr-from="manager"]')).toHaveText('من «المدير العام»');
});

test('the rules saved before: one on a type his drawing does not hold is gone (Safwat 3 Dec «امسحها»); one on an id that moved reads as «معلومات» — the faults and the storage are no elements of their own', async ({ page }) => {
  await signIn(page, 'settings-notifications');
  const tree = page.locator('[data-nr-tree]');
  await tree.locator('[data-nr-tab]', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  // «ملخص الفريق اليومي» of the operations' assistant: no row (the page writes nothing on it — 0211 deletes it on the server)
  const faults = tree.locator('[data-nr-rule="r-faults"]'); await expect(faults).toBeVisible();
  await expect(tree.locator('[data-nr-rule="r-sum"]')).toHaveCount(0);
  // a rule's form offers the drawing's two types only
  await faults.getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const edit = page.locator('.modal[role=dialog]').filter({ has: page.locator('[data-nr-form]') });
  await edit.locator('#nr-type').click(); await expect(options(page)).toHaveText(['معلومات', 'تحديث']); await page.keyboard.press('Escape');
  await edit.locator('[data-nr-save]').click(); await expect(edit).toHaveCount(0);
  const kept = mock.notif.rules.find((r) => r.id === 'r-sum'); expect([kept.element, kept.type, kept.state]).toEqual(['ai', 'stock', 'summary']);
  // «أعطال النظام» under the developer's sub-section names him
  await expect(tree.locator('[data-nr-rule="r-faults"] [data-nr-from="dev"]')).toHaveText('من «المبرمج الذكي»');
  // the rule saved on the old element «الأعطال» (0197 not run yet): read as the developer's «معلومات»
  await tree.locator('[data-nr-tab]', { hasText: 'السيستم' }).click();
  const old = tree.locator('[data-nr-rule="r-old"]');
  await expect(old.locator('.nr-part')).toHaveText('الذكاء الاصطناعي › معلومات › أعطال النظام'); await expect(old.locator('[data-nr-from="dev"]')).toBeVisible();
  await expect(tree.locator('[data-nr-rule="r-links"] [data-nr-from]')).toHaveCount(0); // another element comes from no assistant
  // a new alert outside the assistants' section: no «الأعطال», no «مساحة التخزين», no «الذكاء الاصطناعي»
  await tree.locator('[data-nr-add="' + S_OLD + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await form.locator('#nr-el').click();
  const names = await options(page).allTextContents();
  expect(names).toContain('السيستم'); expect(names).not.toContain('الأعطال'); expect(names).not.toContain('مساحة التخزين'); expect(names).not.toContain('الذكاء الاصطناعي');
});

test('the bell: an assistant\'s alert carries his mark — named by the engine or by its rule — and its popup says who it is from and opens his chat on it', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const menu = page.locator('.menu.notif');
  await menu.locator('.ntf-nav-item', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  const fault = menu.locator('.ntf-item', { hasText: 'مزامنة الموقع فشلت' });
  await expect(fault.locator('.av.agent')).toBeVisible(); // the developer's mark, not the element's bell
  await expect(menu.locator('.ntf-item', { hasText: 'قاعدة جديدة: مفيش إيموجي' }).locator('.av.agent')).toBeVisible();
  // the old alert under «السيستم» (no assistant named in it): its rule's state says the developer
  await menu.locator('.ntf-nav-item', { hasText: 'السيستم' }).click();
  await expect(menu.locator('.ntf-item', { hasText: '2 خطأ على الشاشة' }).locator('.av.agent')).toBeVisible();
  // the popup of the developer's alert
  await menu.locator('.ntf-nav-item', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  await menu.locator('.ntf-item', { hasText: 'مزامنة الموقع فشلت' }).click();
  const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible();
  await expect(ap).toContainText('التنبيه — من «المبرمج الذكي»');
  await expect(ap.locator('[data-ap-act="page"]')).toBeVisible();
  const chat = ap.locator('[data-ap-act="chat"][data-ap-agent="dev"]'); await expect(chat).toHaveText(/كمّل مع المساعد/);
  await chat.click();
  await expect(ap.locator('[data-ap-view="chat"]')).toBeVisible();
  await ap.locator('#ap-ask').fill('إيه السبب؟'); await ap.locator('[data-ap-ask]').click();
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'agent').length).toBe(1);
  const call = mock.mkt.calls.find((c) => c.action === 'agent');
  expect(call.agent).toBe('dev'); expect(call.question).toBe('إيه السبب؟'); // the member's own words only — the alert's line (the system's data) stays on the screen
  await expect(ap.locator('[data-ap-chat] .ap-bub.in').first()).toContainText('مزامنة الموقع فشلت 3 مرة');
  await expect(ap.locator('[data-ap-chat] .ap-bub.in').last()).toContainText('سؤالك:');
  await expect(page).toHaveURL(/#dashboard/); // nothing left the page
});

test('«تحديث» in the bell: the general manager\'s note — its popup opens his chat on the note itself', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const menu = page.locator('.menu.notif');
  await menu.locator('.ntf-nav-item', { hasText: 'مساعدين الذكاء الاصطناعي' }).click();
  await menu.locator('.ntf-item', { hasText: 'قاعدة جديدة: مفيش إيموجي' }).click();
  const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible();
  await expect(ap).toContainText('التنبيه — من «المدير العام»');
  await expect(ap.locator('[data-ap-act="chat"]')).toHaveCount(1); // the note's own chat button — not a second one
  await ap.locator('[data-ap-act="chat"]').click();
  await expect(ap.locator('[data-ap-view="chat"]')).toBeVisible();
  await expect(ap.locator('[data-ap-chat] .ap-bub.in').first()).toContainText('قاعدة جديدة: مفيش إيموجي');
});

// Safwat 2 Dec («شوف على سبيل المثال اول اربع كروت إطار بحيث المستخدم يركز علي المعلومات بسهولة») and 3 Dec («شيل الاستروك الاخضر من كل
// الاماكن اللي حطتها في الصفحة خلي بس اول ٤ كروت هما اللي فيهم استروك اخضر» — 2026-12-02-alert-frames.md): the four numbers of
// «الإعدادات › التنبيهات» framed like a number card of «التقارير المختصرة» (a 2px green frame and the card's shadow); every other box its
// own 1px border — never the green frame — and the card's shadow; a channel that is on keeps its light border too (its «شغّال» and its
// switch say it)
test('the notifications page: the four numbers framed like the number cards; the channels (on or off), the quiet hours, a main section and its sub-sections without the green frame, with the card shadow', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await signIn(page, 'settings-notifications'); await expect(page.locator('.nr-stat').first()).toBeVisible();
  const lookOf = (e) => { const c = getComputedStyle(e); return [c.borderTopWidth, c.borderTopColor, c.boxShadow !== 'none'].join(' | '); };
  const look = (sel) => page.locator(sel).first().evaluate(lookOf);
  const kpi = await page.evaluate(() => { const e = document.createElement('div'); e.className = 'card kpi'; document.body.append(e); const c = getComputedStyle(e); const v = [c.borderTopWidth, c.borderTopColor, c.boxShadow !== 'none'].join(' | '); e.remove(); return v; });
  const stats = page.locator('.nr-stat'); await expect(stats).toHaveCount(4);
  for (const st of await stats.all()) expect(await st.evaluate(lookOf)).toBe(kpi);
  const green = kpi.split(' | ')[1];
  for (const sel of ['.nr-ch', '.nr-quiet', '.nr-main', '.nr-sub']) { const [w, c, sh] = (await look(sel)).split(' | '); expect([w, c === green, sh], sel).toEqual(['1px', false, 'true']); }
  expect(await page.locator('.nr-rule').first().evaluate((e) => getComputedStyle(e).boxShadow !== 'none')).toBe(true);
  expect(await page.locator('.nr-channels').first().evaluate((e) => getComputedStyle(e).boxShadow !== 'none')).toBe(true);
  // the e-mail on: its card's border is the one the channel that is off has — no light green any more
  await expect(page.locator('.nr-ch.on')).toHaveCount(0);
  await page.locator('#nr-out-email').click();
  const on = page.locator('.nr-ch.on'); await expect(on).toHaveCount(1); await expect(on).toContainText('شغّال');
  expect(await on.evaluate(lookOf)).toBe(await page.locator('.nr-ch:not(.on)').first().evaluate(lookOf));
});
