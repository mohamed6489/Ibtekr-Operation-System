import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 0185 «صلاحية الطلبات الذكية» (Safwat 30 Nov — «اللي يقدر يعمل و يشتغل علي الحاجات بتاعت ال ai دي كلها مستوى مدير الدور و الدور يبقي
// مناسب للطلب و ادمن» · «يضيف ف الاعدادات حاجة اسمها صلاحية الطلبات الذكية اقدر احدد مين الادوار اللي تقدر تشتغل ف الاكشن ده و المستوى»;
// docs/superpowers/plans/2026-11-30-ai-access.md): each assistant works with the admin and its roles × levels — by default its team's
// manager; the card in its tab sets it, each press saved. The header assistant and «المعلم الذكي» stay open to everyone. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ACC = 'accounts.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, who) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', who); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const accessWrites = () => mock.mkt.writes.filter((w) => w.table === 'ai_agents' && w.op === 'access').map((w) => ({ id: w.id, access: w.access }));

test('the card in the assistant\'s tab: the default is its team\'s manager; a press adds a level (saved at once, the card «متعدّلة»); «رجّع الافتراضي» puts it back; the admin\'s row is fixed; a level without the page is marked', async ({ page }) => {
  mock = await installSupabaseMock(page);
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-ag-tab="accountant"]').click();
  const card = page.locator('[data-ag-access]'); await expect(card).toHaveAttribute('data-ag-access', 'default');
  await expect(card).toContainText('صلاحية الطلبات الذكية'); await expect(card).toContainText('دلوقتي الافتراضي: مدير فريق «حسابات»');
  await expect(card.locator('[data-ag-acc-role="admin"]')).toContainText('دايمًا');
  await expect(card.locator('[data-ag-acc-role="admin"] [data-ag-acc]')).toHaveCount(0); // the admin is always in — nothing to press
  await expect(card.locator('[data-ag-acc="accounts:manager"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.locator('[data-ag-acc="accounts:employee"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(card.locator('[data-ag-acc="designer:manager"]')).toHaveClass(/warn/); // the designer has no «عرض» on the accounts
  await expect(card.locator('[data-ag-acc="accounts:manager"]')).not.toHaveClass(/warn/);
  await expect(card.locator('[data-ag-access-reset]')).toHaveCount(0);
  // a press: the accounts' employees too — saved at once
  await card.locator('[data-ag-acc="accounts:employee"]').click();
  await expect.poll(accessWrites).toEqual([{ id: 'accountant', access: { accounts: ['manager', 'employee'] } }]);
  await expect(page.locator('[data-ag-access]')).toHaveAttribute('data-ag-access', 'custom');
  await expect(page.locator('[data-ag-acc="accounts:employee"]')).toHaveAttribute('aria-pressed', 'true');
  // a press again takes the manager off (the row keeps the employee)
  await page.locator('[data-ag-acc="accounts:manager"]').click();
  await expect.poll(() => accessWrites().length).toBe(2);
  expect(accessWrites()[1]).toEqual({ id: 'accountant', access: { accounts: ['employee'] } });
  // back to the default by a confirmation
  await page.locator('[data-ag-access-reset]').click();
  const md = page.locator('.modal[role=dialog]', { hasText: 'للافتراضي' }); await expect(md).toContainText('مدير فريق «حسابات»');
  await md.getByRole('button', { name: 'رجّع', exact: true }).click();
  await expect.poll(() => accessWrites().length).toBe(3);
  expect(accessWrites()[2]).toEqual({ id: 'accountant', access: null });
  await expect(page.locator('[data-ag-access]')).toHaveAttribute('data-ag-access', 'default');
  // the developer's chat lists it among the assistant's parts (its page's link — like the outside brain and the sources)
  expect(await page.evaluate(() => !!window.IBAgentsSet.accessCard)).toBe(true);
});

test('a member works with an assistant only when its access holds them: the accounts\' employee sees no «المحاسب الذكي» (the teacher stays), its manager does, and an employee once the admin opened it', async ({ page }) => {
  mock = await installSupabaseMock(page);
  await signIn(page, ACC);
  await page.locator('.sidebar .nav-item[data-page="ai"]').click();
  await expect(page.locator('#pg-ai [role=tab]', { hasText: 'المعلم الذكي' })).toBeVisible(); // open to everyone
  await expect(page.locator('#pg-ai [role=tab]', { hasText: 'المحاسب الذكي' })).toHaveCount(0);
  // the server says the same (ai_agent_can — what the chat, the notes and the ready requests ask)
  expect(await page.evaluate(async () => (await window.IBSupabase.client.rpc('ai_agent_can', { p_agent: 'accountant' })).data)).toBe(false);
});

test('the accounts\' manager works with its team\'s assistant by default; another team\'s stays closed', async ({ page }) => {
  mock = await installSupabaseMock(page);
  mock.profiles.find((p) => p.email === ACC).level = 'manager';
  await signIn(page, ACC);
  await page.locator('.sidebar .nav-item[data-page="ai"]').click();
  await expect(page.locator('#pg-ai [role=tab]', { hasText: 'المحاسب الذكي' })).toBeVisible();
  await expect(page.locator('#pg-ai [role=tab]', { hasText: 'التشغيل الذكي' })).toHaveCount(0);
});

test('the admin opened it to the accounts\' employees: the employee works with it', async ({ page }) => {
  mock = await installSupabaseMock(page, { mktAiAccess: { accountant: { accounts: ['employee'] } } });
  await signIn(page, ACC);
  await page.locator('.sidebar .nav-item[data-page="ai"]').click();
  await expect(page.locator('#pg-ai [role=tab]', { hasText: 'المحاسب الذكي' })).toBeVisible();
});
