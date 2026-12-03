import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec («عايز اضيف جوه المستلم المبتكرين … و دايما اول ما المستخدم يختارهم السيستم يختار الواتساب اوتوماتك مع الجرس» · «المقصود
// بيها المبتكر صاحب الحدث مش كل المبتكرين» · «عمرها ما تتبعتلو علي الجرس» — docs/superpowers/plans/2026-12-03-maker-recipients.md):
// «المبتكرين» under the roles in «المستلم» — on an alert about one maker in «فردي» only; picking it checks WhatsApp and the bell; his own
// message (his variables only) in «قالب الرسالة» with how it reaches him; a rule for the makers alone has no role; the tree's card says
// «المبتكرين». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007d1'; const S1 = '00000000-0000-4000-8000-0000000007d2';
const BASE = { section_id: S1, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, channels: ['bell'], mode: 'single', conds: [] };
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'المبتكرين', sort: 0 }, { id: S1, parent_id: M1, name: 'متابعة', sort: 0 }],
  rules: [{ ...BASE, id: 'mk1', name: 'مبتكر متأخر', element: 'makers', type: 'making', state: 'late', roles: ['cs'] },
    { ...BASE, id: 'or1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs'], sort: 1 }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
async function edit(page, id) {
  await page.locator('[data-nr-tree] [data-nr-rule="' + id + '"]').locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
const box = (form, label) => form.locator('[data-nr-channels] [role=checkbox]', { hasText: label });
const sum = (form, k) => form.locator('[data-nr-summary] [data-nr-sum="' + k + '"] dd');

test('«المبتكرين» under the roles: picking it checks WhatsApp and the bell, his own message with his variables, saved with the rule', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'mk1');
  const mk = form.locator('[data-nr-makers]');
  await expect(mk).toHaveAttribute('data-nr-makers', 'off');
  await expect(mk).toContainText('المبتكر صاحب الحدث بس');
  await expect(box(form, 'واتساب')).toHaveAttribute('aria-checked', 'false');
  await expect(form.locator('[data-nr-maker-msg]')).toHaveCount(0);
  await mk.locator('[role=checkbox]').click();
  await expect(mk).toHaveAttribute('data-nr-makers', 'on');
  await expect(box(form, 'واتساب')).toHaveAttribute('aria-checked', 'true');
  await expect(box(form, 'الجرس')).toHaveAttribute('aria-checked', 'true');
  await expect(mk.locator('[role=checkbox]')).toBeFocused(); // the keyboard stays where it was
  // the summary and how it reaches him: WhatsApp 2 (not linked here), never the bell
  await expect(sum(form, 'roles')).toHaveText('خدمة العملاء + المبتكرين (صاحب الحدث)');
  await expect(form.locator('[data-nr-mk-how]')).toHaveText('المبتكر صاحب الحدث بتوصله رسالته على الواتساب (رقم المبتكرين) — مفيش رقم واتساب للمبتكرين مربوط لسه — والجرس للفريق بس.');
  // his message: a sample maker as it will reach him; his variables only — a customer's is not offered
  const msg = form.locator('[data-nr-maker-msg]');
  await expect(msg.locator('[data-nr-maker-prev] .nr-mprev-t')).toHaveText(/^أهلًا Art Craft\nأوردرات متأخرة · 3 أوردر فرعي · 5 قطع\nأرقام الأوردرات: 4512، 4520، 4533$/);
  await expect(msg.locator('[data-nr-mvar]')).toHaveText(['{المبتكر}', '{الوضع}', '{الأوردرات_الفرعية}', '{القطع}', '{الملخص}', '{أرقام_الأوردرات}']);
  await form.locator('#nr-mtpl').fill('أهلًا ');
  await msg.locator('[data-nr-mvar="المبتكر"]').click();
  await expect(form.locator('#nr-mtpl')).toHaveValue('أهلًا {المبتكر}');
  await expect(form.locator('#nr-mtpl')).toBeFocused();
  await expect(msg.locator('.nr-mprev-t')).toHaveText('أهلًا Art Craft');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  const r = mock.notif.rules.find((x) => x.id === 'mk1');
  expect([r.makers, r.maker_tpl, r.channels.slice().sort()]).toEqual([true, 'أهلًا {المبتكر}', ['bell', 'whatsapp']]);
  // the tree's card says it — and its last role can come off now
  const chips = page.locator('[data-nr-roles-of="mk1"]');
  await expect(chips.locator('[data-nr-makers-of="mk1"]')).toHaveText('المبتكرين');
  await expect(chips.locator('.nr-role .x').first()).toBeEnabled();
});

test('the makers alone have no role; neither a role nor the makers, a customer\'s variable or no WhatsApp / e-mail are refused beside «حفظ»', async ({ page }) => {
  await signIn(page);
  let form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await form.locator('[data-nr-roles] [role=checkbox]', { hasText: 'خدمة العملاء' }).click(); // the only role off
  await expect(sum(form, 'roles')).toHaveText('المبتكرين (صاحب الحدث)');
  // a customer's variable in his message
  await form.locator('#nr-mtpl').fill('أهلًا {العميل}');
  await form.locator('[data-nr-save]').click();
  const err = form.locator('.modal-f .nr-foot-err');
  await expect(err).toHaveText('رسالة المبتكر بمتغيرات المبتكر بس — {العميل} مش منهم');
  await form.locator('#nr-mtpl').fill('');
  // WhatsApp off and no e-mail: he gets nothing — refused
  await box(form, 'واتساب').click();
  await expect(form.locator('[data-nr-mk-how]')).toHaveText('اختار الواتساب أو الإيميل عشان المبتكر يوصله حاجة — الجرس للفريق بس.');
  await form.locator('[data-nr-save]').click();
  await expect(err).toHaveText('المبتكر بيوصله على الواتساب أو الإيميل بس — اختار واحد منهم');
  await box(form, 'إيميل').click();
  await expect(form.locator('[data-nr-mk-how]')).toContainText('إيميله');
  // the makers taken off too: no recipient
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await form.locator('[data-nr-save]').click();
  await expect(err).toHaveText('اختار المستلم (دور واحد على الأقل أو المبتكرين)');
  // back on: the makers alone are saved
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  const r = mock.notif.rules.find((x) => x.id === 'mk1');
  expect([r.roles, r.makers, r.maker_tpl]).toEqual([[], true, null]);
  await expect(page.locator('[data-nr-roles-of="mk1"] [data-nr-makers-of="mk1"]')).toBeVisible();
  form = await edit(page, 'mk1');
  await expect(form.locator('[data-nr-makers]')).toHaveAttribute('data-nr-makers', 'on');
});

test('his WhatsApp waits on WhatsApp 2 being linked only — not the team\'s WhatsApp switch (Meta\'s API); his e-mail on the e-mail switch', async ({ page }) => {
  // the team's switches off (no row): WhatsApp 2 not linked is what his WhatsApp waits on; the e-mail is closed
  await signIn(page);
  let form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await expect(form.locator('[data-nr-mk-how]')).toHaveText('المبتكر صاحب الحدث بتوصله رسالته على الواتساب (رقم المبتكرين) — مفيش رقم واتساب للمبتكرين مربوط لسه — والجرس للفريق بس.');
  await box(form, 'إيميل').click();
  await expect(form.locator('[data-nr-mk-how]')).toHaveText('المبتكر صاحب الحدث بتوصله رسالته على الواتساب (رقم المبتكرين) — مفيش رقم واتساب للمبتكرين مربوط لسه وإيميله — مقفول دلوقتي — والجرس للفريق بس.');
  await form.getByRole('button', { name: 'إلغاء', exact: true }).click();
  // WhatsApp 2 linked: nothing waits on WhatsApp — the team's WhatsApp switch still off
  mock.cs.channels.find((c) => c.id === 'wa2').status = 'connected';
  await page.evaluate(() => window.IBSettings.notifTree(true));
  form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await expect(form.locator('[data-nr-mk-how]')).toHaveText('المبتكر صاحب الحدث بتوصله رسالته على الواتساب (رقم المبتكرين) — والجرس للفريق بس.');
});

test('«المبتكرين» on an alert about a maker in «فردي» only — not on an order\'s alert, gone in «تقرير»', async ({ page }) => {
  await signIn(page);
  let form = await edit(page, 'or1');
  await expect(form.locator('[data-nr-makers]')).toHaveCount(0);
  await form.getByRole('button', { name: 'إلغاء', exact: true }).click();
  form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await form.locator('[data-nr-mode-pick="report"]').click();
  await expect(form.locator('[data-nr-makers]')).toHaveCount(0);
  await expect(form.locator('[data-nr-maker-msg]')).toHaveCount(0);
  await form.locator('[data-nr-mode-pick="single"]').click();
  await expect(form.locator('[data-nr-makers]')).toHaveAttribute('data-nr-makers', 'off'); // «تقرير» took it off
});

test('a phone (390): the makers\' choice and his message stay in the column, nothing off the screen', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  await form.locator('[data-nr-maker-msg]').scrollIntoViewIfNeeded();
  const out = await form.evaluate((m) => ({ sw: document.documentElement.scrollWidth, vw: innerWidth,
    wide: [...m.querySelectorAll('.modal-b *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length,
    tap: m.querySelector('[data-nr-makers] [role=checkbox]').getBoundingClientRect().height }));
  expect([out.sw, out.vw, out.wide]).toEqual([390, 390, 0]);
  expect(out.tap).toBeGreaterThanOrEqual(24);
});
