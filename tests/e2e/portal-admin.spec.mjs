import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-maker-portal-v2.md phase 3: «بوابة المبتكرين» in the side menu — the makers' portal requests
// (0287 on the mock: RLS, portal_settings, portal_approvers_set, portal_request_decide), the portal's users and its settings.
const V2 = 'a0000000-0000-4000-8000-000000000002';
const ADMIN = 'admin.dev@ibtekr.local'; const VF = 'vf.dev@ibtekr.local';
let mock = null; let pageErrors = [];
const at = (d) => '2026-12-2' + d + 'T10:00:00Z';
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  mock.portalRequests = [
    { id: 11, vendor_id: V2, kind: 'price', status: 'pending', summary: 'Macrame Curtain — من 1,000 لـ 1,100 ج.م', reply: null, created_at: at(3), decided_at: null,
      details: { items: [{ id: 9002, name: 'Macrame Curtain', from: 1000, to: 1100 }], basis: 'maker', reason: 'cost', reasonTxt: null, note: 'الخامة زادت' } },
    { id: 12, vendor_id: V2, kind: 'bank', status: 'pending', summary: 'عايز التحويل على محفظة', reply: null, created_at: at(2), decided_at: null, details: { note: 'عايز التحويل على محفظة' } },
    { id: 13, vendor_id: V2, kind: 'lead', status: 'done', summary: 'مدة التصنيع 12 يوم بدل 7', reply: 'تمام', created_at: at(1), decided_at: at(2), details: { from: 7, to: 12 } },
  ];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const pg = (page) => page.locator('#pg-portal');

test('the admin: the page in the side menu; the pending requests with their details; «اتنفّذ» with a reply, «رفض» needs a reason; who decides; the users', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.locator('.sidebar .nav-item', { hasText: 'بوابة المبتكرين' }).click();
  await expect(page).toHaveURL(/#portal-requests$/);
  await expect(pg(page).locator('[role=tab]', { hasText: 'الطلبات' })).toContainText('(2)');
  const rows = pg(page).locator('.pa-table tbody tr');
  await expect(rows).toHaveCount(2); // the pending two (the bank one too — the admin)
  await expect(rows.first()).toContainText('Antikiano'); await expect(rows.first()).toContainText('تغيير السعر'); await expect(rows.first()).toContainText('فيه ملاحظة');
  // the details: his price from → to, the reason and his note; «اتنفّذ» with a reply
  await pg(page).locator('[data-pa-open="11"]').click();
  const pop = page.locator('.modal');
  await expect(pop).toContainText('1,000 ج.م ← 1,100 ج.م'); await expect(pop).toContainText('تكلفة التصنيع اتغيّرت'); await expect(pop).toContainText('الخامة زادت');
  await pop.locator('[data-pa-done="11"]').click();
  await page.locator('.modal textarea').fill('اتغيّر على الموقع');
  await page.locator('.modal .btn', { hasText: 'اتنفّذ' }).click();
  await expect(page.locator('.toast', { hasText: 'اتعلّم «اتنفّذ»' })).toBeVisible();
  expect([mock.portalRequests[0].status, mock.portalRequests[0].reply]).toEqual(['done', 'اتغيّر على الموقع']);
  await expect(rows).toHaveCount(1);
  // «رفض» asks for the reason first
  await pg(page).locator('[data-pa-open="12"]').click();
  await page.locator('.modal [data-pa-reject="12"]').click();
  await page.locator('.modal .btn', { hasText: 'رفض' }).click();
  await expect(page.locator('.modal')).toContainText('اكتب السبب');
  expect(mock.portalRequests[1].status).toBe('pending');
  await page.locator('.modal textarea').fill('كلّم الحسابات الأول'); await page.locator('.modal .btn', { hasText: 'رفض' }).click();
  await expect(page.locator('.toast', { hasText: 'اترفض الطلب' })).toBeVisible();
  expect([mock.portalRequests[1].status, mock.portalRequests[1].reply]).toEqual(['rejected', 'كلّم الحسابات الأول']);
  await pg(page).locator('[data-pa-f="all"]').click(); await expect(rows).toHaveCount(3);
  // الإعدادات: the link, who decides (the default «متابعة الموردين» at «مدير»), a press saves
  await pg(page).locator('[role=tab]', { hasText: 'الإعدادات' }).click();
  await expect(pg(page)).toContainText('/portal/');
  await expect(pg(page).locator('[data-pa-appr="vendors_followup:manager"]')).toHaveAttribute('aria-pressed', 'true');
  await pg(page).locator('[data-pa-appr="ops:manager"]').click();
  await expect(page.locator('.toast', { hasText: 'اتضاف مدير «عمليات»' })).toBeVisible();
  expect(mock.portalApprovers).toEqual({ vendors_followup: ['manager'], ops: ['manager'] });
  await pg(page).locator('[data-pa-appr-reset]').click(); await page.locator('.modal .btn', { hasText: 'رجّع' }).click();
  await expect(page.locator('.toast', { hasText: 'رجعت للافتراضي' })).toBeVisible();
  expect(mock.portalApprovers).toBeNull();
  // المستخدمين: the makers with a portal login
  await pg(page).locator('[role=tab]', { hasText: 'المستخدمين' }).click();
  await expect(pg(page).locator('.pa-users')).toContainText('antikiano');
  await pg(page).locator('[data-pa-user="' + V2 + '"]').click();
  await expect(page.locator('.drawer[aria-label^="ملف المبتكر"]')).toBeVisible();
});

test('a member who is not an approver reads the requests (not the bank one) and cannot decide; once the admin adds his level he can', async ({ page }) => {
  await signIn(page, VF); // «متابعة الموردين» at «موظف»: vendors.view, no vendor_bank, not in the default approvers (مدير)
  await page.evaluate(() => { location.hash = 'portal-requests'; });
  const rows = pg(page).locator('.pa-table tbody tr');
  await expect(rows).toHaveCount(1); // the bank request is behind sensitive.vendor_bank
  await pg(page).locator('[data-pa-open="11"]').click();
  await expect(page.locator('.modal')).toContainText('القرار للي محددين');
  await expect(page.locator('.modal [data-pa-done]')).toHaveCount(0);
  await page.locator('.modal .btn', { hasText: 'إغلاق' }).click();
  await pg(page).locator('[role=tab]', { hasText: 'الإعدادات' }).click();
  await expect(pg(page)).toContainText('انت مش من اللي بيقرروا');
  await expect(pg(page).locator('[data-pa-appr]')).toHaveCount(0); // the admin sets it
});

// ---------------------------------------------------------------- PW-001 v1 — «رسالة الدخول على الواتساب» (docs/superpowers/plans/2026-12-29-portal-welcome.md)
// The card in «الإعدادات»: the two texts, their two switches, the preview, the errors that close the save with their reason, the
// draft that lives through a redraw, and who may edit (the admin alone — everyone else reads the same card).
const WLC = (page) => pg(page).locator('[data-pa-welcome]');
// the settings tab by its own hash: the sidebar is a scrollable list (and hidden on a phone), and this file is about the card
const openSettings = async (page) => { await signIn(page, ADMIN); await page.goto('/#portal-settings'); await expect(pg(page).locator('[role=tab]', { hasText: 'الإعدادات' })).toHaveAttribute('aria-selected', 'true'); };

test('PW-001: the admin writes the text — a variable lands where the caret is, the preview follows, and «حفظ الرسالة» saves the one text', async ({ page }) => {
  await openSettings(page);
  const card = WLC(page);
  await expect(card).toBeVisible();
  await expect(card.locator('[data-pa-wl-count]')).toHaveText('202 / 500'); // the default text of §3.3, letters and all
  await expect(card.locator('[data-pa-wl-save]')).toBeDisabled();
  await expect(card.locator('[data-pa-wl-save-why]')).toHaveText('مفيش تعديل لسه');
  // the text of «حساب جديد» as §3.3 wrote it, and the preview is the same text with the sample maker in it
  const ta = card.locator('#pa-wl-text-new');
  await expect(ta).toHaveValue(/^أهلًا \{المبتكر\}/);
  await expect(card.locator('[data-pa-wl-prev]')).toContainText('محمد علي');
  // a variable at the caret: the box keeps its letters
  await ta.click(); await ta.press('Control+Home'); // the caret at the very start of the box (the text is right to left)
  await card.locator('[data-pa-wl-var="اسم_الشركة"]').click();
  const withVar = await ta.inputValue();
  expect(withVar.startsWith('{اسم_الشركة}أهلًا')).toBe(true); // the token landed where the caret was, the letters kept
  await expect(card.locator('[data-pa-wl-count]')).toHaveText('214 / 500');
  await expect(card.locator('[data-pa-wl-save]')).toBeEnabled();
  await card.locator('[data-pa-wl-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظت رسالة الحساب الجديد' })).toBeVisible();
  expect(mock.welcomeWrites.length).toBe(1);
  expect(mock.welcomeWrites[0].welcome.new.text.startsWith('{اسم_الشركة}')).toBe(true);
  expect(mock.welcomeWrites[0].welcome.reset).toBeUndefined(); // the other text is not touched by this save (X15)
  // after the reload the stored text is the one in the box, and «رجّع الرسالة الأصلية» is there
  await expect(card.locator('[data-pa-wl-default]')).toBeVisible();
});

test('PW-001: a text that is wrong closes the save with its reason, and a text without the password only warns', async ({ page }) => {
  await openSettings(page);
  const card = WLC(page);
  const ta = card.locator('#pa-wl-text-new');
  await ta.fill('أهلًا {المبتكر} {غريب}');
  await expect(card.locator('[data-pa-wl-err]')).toHaveText('{غريب} مش من المتغيرات. المتاح: {المبتكر}، {اسم_الشركة}، {لينك_البوابة}، {اسم_المستخدم}، {الإيميل}، {الباسورد}');
  await expect(card.locator('[data-pa-wl-save]')).toBeDisabled();
  await expect(card.locator('[data-pa-wl-save-why]')).toHaveText('صلّح الغلط اللي فوق الأول');
  await ta.fill('أهلًا {المبتكر}\n{لينك_البوابة}');
  await expect(card.locator('[data-pa-wl-err]')).toHaveText('');
  await expect(card.locator('[data-pa-wl-warn]')).toHaveText('الرسالة من غير {الباسورد}، فالمبتكر مش هيعرف يدخل.');
  await expect(card.locator('[data-pa-wl-save]')).toBeEnabled(); // a warning never closes the save
  await ta.fill('أهلًا <b>');
  await expect(card.locator('[data-pa-wl-err]')).toHaveText('ماينفعش < أو >');
});

test('PW-001: the switch saves on its own with the stored text, and the draft stays where it is through a redraw', async ({ page }) => {
  await openSettings(page);
  const card = WLC(page);
  const ta = card.locator('#pa-wl-text-new');
  await ta.fill('مسودة لسه ماتحفظتش {المبتكر} {الباسورد}');
  // the switch: the stored text goes with it, not the draft
  await card.locator('#pa-wl-on-new').click();
  await expect(page.locator('.toast', { hasText: 'اتقفلت رسالة الحساب الجديد' })).toBeVisible();
  expect(mock.welcomeWrites[0].welcome.new.on).toBe(false);
  expect(mock.welcomeWrites[0].welcome.new.text).toBe(null); // the stored text is still the default one
  // the redraw kept the draft
  await expect(card.locator('#pa-wl-text-new')).toHaveValue('مسودة لسه ماتحفظتش {المبتكر} {الباسورد}');
  // the other text has its own draft and its own switch
  await card.locator('[data-pa-wl-kind="reset"]').click();
  await expect(card.locator('#pa-wl-text-reset')).toHaveValue(/عملنالك باسورد مؤقت جديد/);
  await card.locator('[data-pa-wl-kind="new"]').click();
  await expect(card.locator('#pa-wl-text-new')).toHaveValue('مسودة لسه ماتحفظتش {المبتكر} {الباسورد}');
});

test('PW-001: «رجّع الرسالة الأصلية» asks first and then puts the default back', async ({ page }) => {
  const pset = { section: 'portal', data: { welcome: { new: { on: true, text: 'نص متعدّل {المبتكر} {الباسورد} {لينك_البوابة}' } } }, updated_at: new Date().toISOString(), updated_by: null };
  const prow = mock.settings.find((x) => x.section === 'portal'); if (prow) prow.data = pset.data; else mock.settings.push(pset);
  await openSettings(page);
  const card = WLC(page);
  await expect(card.locator('#pa-wl-text-new')).toHaveValue('نص متعدّل {المبتكر} {الباسورد} {لينك_البوابة}');
  await card.locator('[data-pa-wl-default]').click();
  await expect(page.locator('.modal')).toContainText('النص اللي اتكتب هيتمسح وترجع رسالة «حساب جديد» الأصلية.');
  await page.locator('.modal .btn', { hasText: 'رجّع الأصلية' }).click();
  await expect(page.locator('.toast', { hasText: 'رجعت رسالة الحساب الجديد الأصلية' })).toBeVisible();
  expect(mock.welcomeWrites[0].welcome.new.text).toBe(null);
  await expect(card.locator('#pa-wl-text-new')).toHaveValue(/^أهلًا \{المبتكر\}/);
  await expect(card.locator('[data-pa-wl-default]')).toHaveCount(0); // the stored text is the default again
});

test('PW-001: a member reads the card only — the switches closed, no text, no buttons, and the note says why', async ({ page }) => {
  await signIn(page, VF);
  await page.goto('/#portal-settings');
  const card = WLC(page);
  await expect(card).toContainText('الأدمن بس اللي يعدّل الرسالة.');
  await expect(card.locator('#pa-wl-text-new')).toHaveCount(0);
  await expect(card.locator('[data-pa-wl-save]')).toHaveCount(0);
  await expect(card.locator('#pa-wl-on-new')).toBeDisabled();
  await expect(card.locator('[data-pa-wl-prev]')).toContainText('محمد علي'); // the preview is for everyone
});

test('PW-001: before 0410 the card says it will work after the database update, and nothing else', async ({ page }) => {
  mock.no0410 = true;
  await openSettings(page);
  await expect(WLC(page)).toHaveCount(0);
  await expect(pg(page)).toContainText('الإعداد ده هيشتغل بعد تحديث قاعدة البيانات.');
});

test('PW-001: the card on a phone (390) — the text box, the chips and the save in one column, nothing cut', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSettings(page);
  const card = WLC(page);
  await expect(card).toBeVisible();
  const box = await card.boundingBox(); expect(box.width).toBeLessThanOrEqual(390);
  await expect(card.locator('[data-pa-wl-save]')).toBeVisible();
  await card.locator('[data-pa-wl-kind="reset"]').scrollIntoViewIfNeeded();
  await expect(card.locator('[data-pa-wl-kind="reset"]')).toBeInViewport();
});
