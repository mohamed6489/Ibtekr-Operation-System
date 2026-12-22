import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 14 Dec — docs/superpowers/plans/2026-12-14-cs-head-card.md: (1) the customer's head in the CS panel — «تقييم العميل» is the kit's
// dropdown (its menu was cream on cream in the green head), the rows labelled, the actions on their own line; (2) a new-messages alert in
// the bell shows the last message, old / new customer and his short facts — read on the page from customer service's own data.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const CONV = 'd1000000-0000-4000-8000-000000000001'; const COMMENT = 'd1000000-0000-4000-8000-000000000004'; const MAKER_CONV = 'd1000000-0000-4000-8000-000000000002';
const M1 = '00000000-0000-4000-8000-0000000006a1'; const S1 = '00000000-0000-4000-8000-0000000006a2';
const TREE = { sections: [{ id: M1, parent_id: null, name: 'الرسايل', sort: 0 }, { id: S1, parent_id: M1, name: 'رسايل العملاء', sort: 0 }],
  rules: [{ id: 'rm', section_id: S1, name: 'رسايل عملاء جديدة', element: 'messages', type: 'customers', state: 'new', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin', 'cs'] },
    { id: 'rv', section_id: S1, name: 'رسايل مبتكرين جديدة', element: 'messages', type: 'vendors', state: 'new', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] }] };
const iso = (min) => new Date(Date.now() - min * 60000).toISOString();
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
  mock.alerts = [
    { id: 901, at: iso(3), kind: 'rule:messages.customers', title: 'رسايل عملاء جديدة', body: 'عميل · 2 رسالة جديدة · whatsapp', role_id: null, user_id: ADMIN_ID, entity: 'cs/' + CONV, entity_id: 'cin:1', read_at: null, rule_id: 'rm', section_id: S1, hide_at: null, meta: { g: 'customer', gid: CONV, gname: 'عميل' } },
    { id: 902, at: iso(9), kind: 'rule:messages.customers', title: 'رسايل عملاء جديدة', body: 'Noha H · 1 رسالة جديدة · facebook', role_id: null, user_id: ADMIN_ID, entity: 'cs/' + COMMENT, entity_id: 'cin:2', read_at: null, rule_id: 'rm', section_id: S1, hide_at: null, meta: { g: 'customer', gid: COMMENT, gname: 'Noha H' } },
    { id: 903, at: iso(5), kind: 'rule:messages.vendors', title: 'رسايل مبتكرين جديدة', body: 'مبتكر · 1 رسالة جديدة · whatsapp', role_id: null, user_id: ADMIN_ID, entity: 'cs/' + MAKER_CONV, entity_id: 'cin:3', read_at: null, rule_id: 'rv', section_id: S1, hide_at: null, meta: { g: 'customer', gid: MAKER_CONV, gname: 'مبتكر' } }];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}

test('the CS panel head: labelled rows, «تقييم العميل» the kit dropdown with readable options, the actions apart', async ({ page }) => {
  await signIn(page, '#cs-inbox'); await expect(page.locator('#pg-cs')).toBeVisible();
  const P = page.locator('#pg-cs');
  await P.locator('.cs-list .cv').first().click();
  const hero = P.locator('.cs-panel [data-pn-hero]'); await expect(hero).toBeVisible();
  await expect(hero.locator('[data-pn-kv] > .k')).toHaveText(['تقييم العميل', 'التاجز', 'التقييم', 'نجاح الاستلام']); // 0284: the Bosta rate under the rating
  const sel = hero.locator('.pn-mood button.select'); await expect(sel).toBeVisible();
  await expect(sel).toHaveAttribute('data-mood-pick', /.+/);
  await sel.click();
  const opts = hero.locator('.pn-mood [role=option]'); await expect(opts).toHaveCount(3);
  // the options read dark on their menu (they were cream on cream)
  const c = await opts.first().evaluate((o) => getComputedStyle(o).color); expect(c).not.toBe('rgb(255, 247, 239)');
  await opts.filter({ hasText: 'غير جيد' }).click();
  await expect.poll(() => mock.csWrites.some((w) => w.mood === 'متضايق')).toBe(true);
  await expect(hero.locator('.pn-acts')).toContainText('الملف الكامل');
});

test('the bell: a new-messages alert shows the name, old customer or not registered, the channel, his facts and the last message', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  const card = bell.locator('[data-ntf-conv="' + CONV + '"]'); await expect(card).toBeVisible();
  await expect(card.locator('[data-ntf-kind]')).toHaveText('عميل قديم');
  await expect(card.locator('[data-ntf-plat]')).toHaveText('واتساب');
  await expect(card.locator('[data-ntf-facts]')).toContainText('أوردر');
  await expect(card.locator('[data-ntf-last] .tx')).toHaveText('لو سمحت الأوردر 181668 اتأخر ليه؟');
  await expect(card.locator('[data-ntf-last] small')).toContainText('2 رسايل جديدة');
  await expect(card).not.toContainText(/01\d{9}/); // never a phone on the card
  const cm = bell.locator('[data-ntf-conv="' + COMMENT + '"]');
  await expect(cm.locator('[data-ntf-kind]')).toHaveText('تعليق'); await expect(cm.locator('[data-ntf-last] .tx')).toHaveText('السعر كام؟');
  await expect(cm.locator('[data-ntf-facts]')).toHaveCount(0);
});

// Safwat 15 Dec (2026-12-15-chat-popup.md decision 3): a message alert opens customer service's own chat in a popup — the messages, the
// composer (a note here: the mock's numbers are not linked) — over the page
test('the message alert opens the chat popup: its messages and customer service\'s composer, over the page', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif [data-ntf-conv="' + CONV + '"]').click();
  const m = page.locator('.modal[data-chat-popup="' + CONV + '"]'); await expect(m).toBeVisible();
  await expect(m.locator('.cs-msgs')).toContainText('لو سمحت الأوردر 181668 اتأخر ليه؟');
  await m.locator('.cmp-tab.note').click();
  await m.locator('#cs-ta').fill('هنراجع مع المبتكر ونرد عليه');
  await m.locator('[data-cmp-send]').click();
  await expect(m.locator('.cs-msgs')).toContainText('هنراجع مع المبتكر ونرد عليه');
  await expect(page).toHaveURL(/#dashboard/);
});

// Safwat 14 Dec (decision 4): «تنبيهات رسايل … للمبتكرين يبان اسم المبتكر و حالة اوردراته و حسابه زي نبذه عنوا و الرسالة اللي باعتها»
test('the bell: a maker\'s message shows his name, account status, his orders and his account in short — and opens his chat with his file', async ({ page }) => {
  await signIn(page, 'dashboard');
  await page.waitForFunction(() => window.IBMakerMoney && window.IBVendors && window.IBVendors.statsOf);
  await page.locator('.notif-btn').click();
  const card = page.locator('.menu.notif [data-ntf-conv="' + MAKER_CONV + '"]'); await expect(card).toBeVisible();
  await expect(card.locator('[data-ntf-name]')).toHaveText('Art Craft'); // his name from the makers' page, not «مبتكر»
  await expect(card.locator('[data-ntf-kind]')).toHaveText('مبتكر');
  await expect(card.locator('[data-ntf-mstatus]')).toHaveText('نشط');
  await expect(card.locator('[data-ntf-maker-pic]')).toBeVisible();
  await expect(card.locator('[data-ntf-orders]')).toContainText('الأوردرات');
  await expect(card.locator('[data-ntf-acct]')).toContainText('الصافي');
  await expect(card).not.toContainText(/01\d{9}/); // never a phone
  await card.click(); // 2026-12-15-chat-popup.md: his chat in the popup, his file beside it
  const m = page.locator('.modal[data-chat-popup="' + MAKER_CONV + '"]'); await expect(m).toBeVisible();
  await expect(m.locator('.cs-panel')).toContainText('Art Craft');
});
