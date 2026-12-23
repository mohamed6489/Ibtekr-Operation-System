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
  await expect(pg(page)).toContainText('portal.html');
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
