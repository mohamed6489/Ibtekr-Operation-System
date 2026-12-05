import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 0214 — WhatsApp numbers on Meta, any count, each for the customers or the makers (Safwat 3 Dec — «أي عدد» · «أختار وقت الربط» ·
// «تظهر برقمه» · «تتنقل معاه»; docs/superpowers/plans/2026-12-03-wa-numbers.md decision 8): «الإعدادات › الربط بالمنصات › وسائل
// التواصل» has a card per number after WhatsApp 1's; «+ رقم واتساب» adds one on Meta with its role; «ربط» goes to wa-connect.html for
// that number (the makers' number asks Meta or QR first); «تعديل» changes the role and the old conversations move with it; «حذف
// الرقم» removes an extra one never linked. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
}
async function social(page) {
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: 'وسائل التواصل' }).click();
}
const fbStub = (page) => page.route('https://connect.facebook.net/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.FB = { init: function () {}, login: function () {} }; setTimeout(function () { window.fbAsyncInit && window.fbAsyncInit(); }, 0);' }));

test('0214: a card per number after WhatsApp 1 — «+ رقم واتساب» adds wa4 for the makers on Meta, «ربط» opens wa-connect.html for it, the token links it there and its card says connected', async ({ page }) => {
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  // the makers' number and the orders' number by their roles; WhatsApp 1 keeps its own card
  await expect(S.locator('[data-integ="wa"]')).toBeVisible();
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('رقم المبتكرين');
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR');
  await expect(S.locator('[data-integ="wa:wa3"]')).toContainText('رقم العملاء — رسالة لكل أوردر جديد');
  await expect(S.locator('[data-wa-remove]')).toHaveCount(0); // the three numbers every project has never go
  // «+ رقم واتساب»: the makers, a name
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last();
  await f.getByText('المبتكرين', { exact: true }).click();
  await f.locator('input').last().fill('واتساب المصانع');
  await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_add').map((w) => [w.id, w.audience])).toEqual([['wa4', 'vendors']]);
  // «تربطه دلوقتي؟» — later: the card is there, not linked, with «حذف الرقم»
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('واتساب المصانع');
  await expect(c4).toContainText('رقم المبتكرين · على Meta');
  await expect(c4.locator('[data-wa-remove="wa4"]')).toBeVisible();
  // «ربط» → wa-connect.html?ch=wa4 → the token links it (the number on another of ours would be refused)
  await fbStub(page);
  await c4.locator('[data-wa-link="wa4"]').click();
  await expect(page).toHaveURL(/wa-connect\.html\?ch=wa4$/);
  await expect(page.locator('#wc-title')).toHaveText('ربط واتساب 4');
  await page.locator('#wc-manual > summary').click();
  await page.locator('#wc-token').fill('EAAT' + 'q'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب +20 10 00000004');
  expect(mock.waCloud.last).toMatchObject({ manual: true, channel: 'wa4' });
  expect(mock.cs.channels.find((c) => c.id === 'wa4')).toMatchObject({ kind: 'meta', status: 'connected' });
  expect(mock.cs.channels.find((c) => c.id === 'wa1').status).toBe('disconnected'); // WhatsApp 1 untouched
  // back in the settings: connected, its number, «إلغاء الربط» / «إيقاف مؤقت», no «حذف الرقم»
  await page.goto('/#settings-integrations');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  await page.locator('#pg-settings [role=tab]', { hasText: 'وسائل التواصل' }).click();
  await expect(c4).toContainText('متصل · +20 10 00000004');
  await expect(c4.locator('[data-wa-unlink="wa4"]')).toBeVisible();
  await expect(c4.locator('[data-integ-pause="wa:wa4"]')).toBeVisible();
  await expect(c4.locator('[data-wa-remove="wa4"]')).toHaveCount(0);
  // «إلغاء الربط» → disconnected again
  await c4.locator('[data-wa-unlink="wa4"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء الربط' }).click();
  await expect(c4).toContainText('غير متصل');
  expect(mock.waCloud.calls).toContain('disconnect');
});

test('0214: the makers\' number asks Meta or QR at link time (QR with the switch off says so); «تعديل» moves its conversations with the role; an extra number never linked is removed', async ({ page }) => {
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  // «ربط» on WhatsApp 2 (by QR, not linked): the choice first
  await S.locator('[data-wa-link="wa2"]').click();
  const f = page.locator('.modal').last();
  await expect(f).toContainText('هتربطه إزاي؟');
  await expect(f).toContainText('وبفلوس على الرسالة');
  await f.getByText('بالـ QR', { exact: true }).click();
  await f.getByRole('button', { name: 'كمّل' }).click();
  await expect(page.locator('.toast.show')).toContainText('شغّل «ربط واتساب بالـ QR» الأول');
  // «تعديل» WhatsApp 2 → the customers: its makers' conversation moves (the mock seeds one on wa2)
  const before = mock.cs.conversations.filter((v) => v.channel === 'wa2').length;
  await S.locator('[data-wa-edit="wa2"]').click();
  const e = page.locator('.modal').last();
  await expect(e).toContainText('المحادثات القديمة بتتنقل معاه');
  await e.getByText('العملاء', { exact: true }).click();
  await e.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_set').map((w) => [w.id, w.audience, w.moved])).toEqual([['wa2', 'customers', before]]);
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('واتساب 2 · العملاء');
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('رقم العملاء');
  expect(mock.cs.conversations.filter((v) => v.channel === 'wa2').every((v) => v.seg === 'customers')).toBe(true);
  // the orders' number: its name only (no role choice)
  await S.locator('[data-wa-edit="wa3"]').click();
  await expect(page.locator('.modal').last()).toContainText('رقم الأوردرات للعملاء دايمًا');
  await expect(page.locator('.modal').last().getByText('المبتكرين', { exact: true })).toHaveCount(0);
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  // an extra number never linked: «حذف الرقم»
  await S.locator('[data-wa-add]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'إضافة الرقم' }).click();
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('واتساب 4 · العملاء');
  await c4.locator('[data-wa-remove="wa4"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'حذف الرقم' }).click();
  await expect(c4).toHaveCount(0);
  expect(mock.cs.channels.some((c) => c.id === 'wa4')).toBe(false);
});

test('0214: «خدمة العملاء» — a customers\' number added on Meta shows in «القنوات» with «الربط من الإعدادات»; a thread on the makers\' number with no maker shows by its number', async ({ page }) => {
  await signIn(page);
  await page.evaluate(async () => { await window.IBCS.waNumberAdd({ audience: 'customers', name: 'واتساب الفرع' }); });
  // a number that is no maker's writing on the makers' number: its own thread (0214 decision 3)
  mock.cs.conversations.push({ id: 'c0000000-0000-4000-8000-0000000002f4', seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: null, handle: 'ورشة النور', external_id: '01055555555', status: 'مستنية ردنا', assignee: null, outcome: null, tags: [], last_in_at: new Date().toISOString(), last_out_at: null, waiting_since: new Date().toISOString(), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  await page.evaluate(async () => { await window.IBCS.load(); });
  await page.evaluate(() => { location.hash = 'cs-channels'; });
  const P = page.locator('#pg-cs');
  const card = P.locator('[data-channel="wa4"]');
  await expect(card).toContainText('واتساب الفرع');
  await expect(card).toContainText('رقم العملاء · ربط رسمي من Meta');
  await expect(card.locator('[data-chan-settings="wa4"]')).toBeVisible();
  // the makers' inbox: the thread by its number
  await page.evaluate(() => { location.hash = 'cs-inbox'; });
  await P.locator('.seg-b', { hasText: 'المبتكرين' }).click();
  await expect(P.locator('.cs-list .cv').filter({ hasText: '01055555555' })).toContainText('ورشة النور · 01055555555');
  // «العقل الذكي»: the number added shows in «ميتا وواتساب» by its name and role (a new link takes its place there — systemsOf)
  await page.evaluate(() => { location.hash = 'brain'; });
  await page.locator('#pg-brain [data-sm-node="meta"]').click();
  const sh = page.locator('[data-sm-sheet="meta"]');
  await expect(sh).toContainText('واتساب الفرع');
  await expect(sh).toContainText('واتساب العملاء — رقم تاني');
  await expect(sh).toContainText('واتساب المبتكرين');
});
