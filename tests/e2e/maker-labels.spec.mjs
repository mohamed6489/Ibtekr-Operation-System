import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 0178 «حالة المتابعة» (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md): a label on a maker, nothing else. The maker's
// status is one button with a dropdown of two sections — «حالة الحساب» (the account's moves) and «حالة المتابعة» («من غير حالة», the
// labels, «إضافة حالة جديدة») —; a label asks an optional note; it shows in the makers' table (a column and a filter), the drawer (the
// note under the name), the settings («القوائم والحالات › حالات المبتكر» — add / rename / delete with the makers' count), the makers'
// reports; it never touches the account status. Mock only (its seed and the RPC calls it recorded).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const VF = 'vf.dev@ibtekr.local';
const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002'; // Art Craft, Antikiano
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the RPC calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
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
const drawer = (page) => page.locator('.drawer[aria-label^="ملف المبتكر"]');
async function openMaker(page, email, id) {
  await signIn(page, email);
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + id);
  await expect(drawer(page)).toBeVisible();
  return drawer(page);
}

test('the admin: one status button, two sections; «عربون» with a note — the account status untouched; the table column and its filter; «من غير حالة» clears it', async ({ page }) => {
  const d = await openMaker(page, ADMIN, V1);
  const btn = d.locator('[data-mstatus]');
  await expect(btn).toContainText('نشط');
  await btn.click();
  const menu = page.locator('[data-mstatus-menu]');
  await expect(menu.locator('.opt-group')).toHaveText(['حالة الحساب', 'حالة المتابعة']);
  await expect(menu.locator('[data-mstatus-account]')).toHaveCount(3);
  await expect(menu.locator('[data-mstatus-label]')).toHaveText(['من غير حالة', 'عنده تأخير', 'عربون', 'منتج مفقود', 'استبدال', 'إصدار بوليصة', 'منتجات جديدة', 'تغيير سعر']);
  await expect(menu.locator('[data-mstatus-add]')).toBeVisible();
  await menu.locator('[data-mstatus-label="deposit"]').click();
  const m = page.locator('.modal').last();
  await expect(m).toContainText('عربون');
  await m.locator('textarea').fill('عربون 500 ج.م لأوردر 181668');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect(d.locator('[data-mstatus] [data-mlabel="deposit"]')).toHaveText('عربون');
  await expect(d.locator('[data-mlabel-note]')).toContainText('عربون 500 ج.م لأوردر 181668');
  const set = mock.labelCalls.filter((c) => c.fn === 'vendor_label_set');
  expect(set.at(-1)).toMatchObject({ p_vendor: V1, p_label: 'deposit', p_note: 'عربون 500 ج.م لأوردر 181668' });
  const v = mock.vendors.find((x) => x.id === V1);
  expect([v.status, v.label, v.label_note]).toEqual(['active', 'deposit', 'عربون 500 ج.م لأوردر 181668']); // the account status untouched
  expect(mock.activityRows.filter((r) => r.action === 'vendor.label').map((r) => r.new_value)).toEqual(['deposit']); // the key only, never the note
  // the table: the column after «الحالة», the filter group
  await page.keyboard.press('Escape');
  await page.locator('#vendors [role=tab]', { hasText: 'سجل المبتكرين' }).click();
  const th = page.locator('#vendors table thead th');
  await expect(th.filter({ hasText: 'حالة المتابعة' })).toHaveCount(1);
  await expect(page.locator(`#vendors tr[data-id="${V1}"] [data-mlabel="deposit"]`)).toHaveText('عربون');
  await page.locator('#vendors [data-fm-btn="vendors"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm-tab="label"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm="label:deposit"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm-apply]').dispatchEvent('click');
  await expect(page.locator('#vendors table tbody tr[data-id]')).toHaveCount(1);
  // «من غير حالة»: the label and its note go
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + V1);
  await expect(drawer(page)).toBeVisible();
  await drawer(page).locator('[data-mstatus]').click();
  await page.locator('[data-mstatus-menu] [data-mstatus-label=""]').click();
  await expect(drawer(page).locator('[data-mstatus] [data-mlabel]')).toHaveCount(0);
  expect(mock.vendors.find((x) => x.id === V1).label).toBe(null);
});

test('«إضافة حالة جديدة» from the dropdown (vendors.edit = F): the label is added, put on the maker, and listed in «القوائم والحالات › حالات المبتكر»; the admin renames and deletes it there (the count of its makers asked first)', async ({ page }) => {
  const d = await openMaker(page, VF, V2);
  await d.locator('[data-mstatus]').click();
  await page.locator('[data-mstatus-menu] [data-mstatus-add]').click();
  let m = page.locator('.modal').last();
  await m.locator('input').fill('مستني صور');
  await m.getByRole('button', { name: 'إضافة' }).click();
  m = page.locator('.modal').last();
  await expect(m).toContainText('مستني صور');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect(drawer(page).locator('[data-mstatus] .mlabel')).toHaveText('مستني صور');
  expect(mock.vendorLabels.map((l) => l.name)).toContain('مستني صور');
  // the admin: the settings list shows it with its maker; rename, then delete — «على 1 مبتكر»
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.IBAuth.signOut())]); // the sign-out reloads the page (28: SIGNED_OUT → location.reload()): wait for that load, or the next step races the reload
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'settings-lists'; });
  const body = page.locator('#pg-settings');
  await body.getByRole('tab', { name: 'حالات المبتكر' }).click();
  await expect(body.locator('[data-list-kind="mixed"]')).toBeVisible();
  const row = body.locator('tr').filter({ has: page.locator('[data-mlabel-row]', { hasText: 'مستني صور' }) });
  await expect(row).toContainText('1 مبتكر');
  await row.locator('button[aria-haspopup=menu]').click();
  await page.getByRole('menuitem', { name: 'تغيير الاسم' }).click();
  m = page.locator('.modal').last(); await m.locator('input').fill('مستني صور المنتجات'); await m.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(body.locator('[data-mlabel-row]', { hasText: 'مستني صور المنتجات' })).toBeVisible();
  const row2 = body.locator('tr').filter({ has: page.locator('[data-mlabel-row]', { hasText: 'مستني صور المنتجات' }) });
  await row2.locator('button[aria-haspopup=menu]').click();
  await page.getByRole('menuitem', { name: 'حذف' }).click();
  m = page.locator('.modal').last(); await expect(m).toContainText('على 1 مبتكر');
  await m.getByRole('button', { name: 'احذف' }).click();
  await expect(page.locator('[data-mlabel-row]', { hasText: 'مستني صور' })).toHaveCount(0);
  expect(mock.vendors.find((x) => x.id === V2).label).toBe(null);
});

test('ops (vendors.edit P): sets a label but adds none; the account section is not his (no vendors.toggle)', async ({ page }) => {
  const d = await openMaker(page, OPS, V2);
  await d.locator('[data-mstatus]').click();
  const menu = page.locator('[data-mstatus-menu]');
  await expect(menu.locator('.opt-group')).toHaveText(['حالة المتابعة']);
  await expect(menu.locator('[data-mstatus-add]')).toHaveCount(0);
  await menu.locator('[data-mstatus-label="late"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'حفظ' }).click();
  await expect(drawer(page).locator('[data-mstatus] [data-mlabel="late"]')).toHaveText('عنده تأخير');
  expect(mock.labelCalls.filter((c) => c.fn === 'vendor_label_set').at(-1)).toMatchObject({ p_vendor: V2, p_label: 'late', p_note: null });
});

test('before 0178 (no labels on the server): the drawer shows the account status as before, no column breaks', async ({ page }) => {
  mock.noLabels = true;
  const d = await openMaker(page, ADMIN, V1);
  await expect(d.locator('[data-mstatus]')).toContainText('نشط');
  await d.locator('[data-mstatus]').click();
  await expect(page.locator('[data-mstatus-menu] .opt-group')).toHaveText(['حالة الحساب']);
});

// Safwat 19 Dec (confirmed-word decision 10): «المتابعة» under «الحالة» in «الهوية»; a maker's products to draft asks to put him on
// «متوقف مؤقتًا» (added to the list when missing), back on the shop asks «تم التنشيط» — nothing changes without «أيوه»
test('decision 10: the follow-up row in «الهوية»; draft → «متوقف مؤقتًا» and publish → «تم التنشيط» only after «أيوه»', async ({ page }) => {
  const d = await openMaker(page, ADMIN, V1);
  await expect(d.locator('[data-v-follow]')).toBeVisible();
  // «لأ، سيبها» changes nothing
  await page.evaluate((id) => window.IBMakerLabels.askAfter(id, 'paused'), V1);
  let m = page.locator('.modal', { hasText: 'متوقف مؤقتًا' }); await expect(m).toBeVisible();
  const before = mock.labelCalls.length;
  await m.getByRole('button', { name: 'لأ، سيبها' }).click(); await expect(m).toHaveCount(0);
  expect(mock.labelCalls.length).toBe(before);
  // «أيوه»: the label added (not in the list) then put on him
  await page.evaluate((id) => window.IBMakerLabels.askAfter(id, 'paused'), V1);
  m = page.locator('.modal', { hasText: 'متوقف مؤقتًا' }); await m.getByRole('button', { name: 'أيوه، حوّلها' }).click();
  await expect.poll(() => mock.labelCalls.filter((c) => c.fn === 'vendor_label_add').map((c) => c.p_name)).toContain('متوقف مؤقتًا');
  await expect.poll(() => mock.labelCalls.filter((c) => c.fn === 'vendor_label_set' && c.p_vendor === V1).length).toBeGreaterThan(0);
  await page.evaluate((id) => window.IBMakerLabels.askAfter(id, 'active'), V1);
  m = page.locator('.modal', { hasText: 'تم التنشيط' }); await expect(m).toBeVisible();
  await m.getByRole('button', { name: 'أيوه، حوّلها' }).click();
  await expect.poll(() => mock.labelCalls.filter((c) => c.fn === 'vendor_label_add').map((c) => c.p_name)).toContain('تم التنشيط');
});
