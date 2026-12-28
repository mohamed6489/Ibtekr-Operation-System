import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The chat popup (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-chat-popup.md): a customer's / a maker's WhatsApp button and a
// message alert open customer service's own chat in a popup over the page — the head (status, assignee, «إنهاء المحادثة»), the
// messages, the composer and the person's file beside it — never wa.me; the order's customer with no thread gets one (0261 —
// cs_conv_open_for); the page behind never changes. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000005a1'; const S1 = '00000000-0000-4000-8000-0000000005a2';
const CONV1 = 'd1000000-0000-4000-8000-000000000001'; // the mock's WhatsApp conversation of سلوى زيتوني (order 181668)
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: { sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'رسايل العملاء', sort: 0 }],
    rules: [{ id: 'r1', section_id: S1, name: 'رسالة عميل', element: 'messages', type: 'customers', state: 'new', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] }] } });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, id, hash) {
  await page.goto('/');
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}

test('the order drawer\'s WhatsApp opens the customer\'s thread in the chat popup over it — chat, file, composer; a note from it; close = back on the order, what was typed in it kept', async ({ page }) => {
  await signIn(page, ADMIN, 'orders');
  await page.waitForFunction(() => window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get(181668));
  await page.evaluate(() => window.OrdersApp.details('181668'));
  const drawer = page.locator('#orders #cdlg.odr'); const note = drawer.locator('textarea[data-f="note"]');
  await note.fill('كلّمتها وهترد بكرة'); // typed in the order, not saved yet
  const wa = drawer.locator('.owa[data-wa-chat="181668"]') /* the drawer's customer row */; await expect(wa).toBeVisible();
  await wa.click();
  const pop = page.locator('.modal[data-chat-popup]'); await expect(pop).toBeVisible();
  await expect(pop).toHaveAttribute('data-chat-popup', CONV1);
  await expect(page).toHaveURL(/#orders/); // the page behind never changes
  await expect(drawer).toHaveCount(1); // the order stays open under the chat (PR-A: it closed, and what was typed in it was lost without a word)
  await expect(pop.locator('.cs-ch')).toContainText('سلوى زيتوني');
  await expect(pop.locator('.cs-msgs')).toContainText('لو سمحت الأوردر 181668 اتأخر ليه؟');
  await expect(pop.locator('[data-close-chat]')).toBeVisible();
  await expect(pop.locator('.cs-panel')).toBeVisible(); // the customer's file beside the chat
  await expect(pop.locator('.back-m')).toBeHidden();
  // a note from the popup: the inbox's own write
  await pop.locator('.cmp-tab.note').click();
  await pop.locator('#cs-ta').fill('اتكلمت معاها من البوب أب');
  await pop.locator('[data-cmp-send]').click();
  await expect.poll(() => mock.cs.messages.some((m) => m.conversation_id === CONV1 && m.kind === 'note' && m.text === 'اتكلمت معاها من البوب أب')).toBe(true);
  await expect(pop.locator('.cs-msgs')).toContainText('اتكلمت معاها من البوب أب');
  await pop.locator('.modal-h [aria-label="إغلاق"]').click();
  await expect(pop).toHaveCount(0); await expect(page).toHaveURL(/#orders/);
  await expect(drawer).toBeVisible(); await expect(note).toHaveValue('كلّمتها وهترد بكرة'); expect(mock.patches).toEqual([]);
  expect(mock.csWrites.filter((w) => w.op === 'open_for')).toEqual([]); // his thread was there: nothing made
});

test('0261: the order\'s customer with no thread — one is made on the customers\' number and opens; again = the same thread', async ({ page }) => {
  await signIn(page, ADMIN, 'dashboard');
  await page.evaluate(() => window.IBChatOpen.order('180686'));
  const pop = page.locator('.modal[data-chat-popup]'); await expect(pop).toBeVisible();
  const made = mock.csWrites.filter((w) => w.op === 'open_for'); expect(made).toHaveLength(1);
  expect(made[0]).toMatchObject({ kind: 'order', channel: 'wa1', seg: 'customers' });
  await expect(pop).toHaveAttribute('data-chat-popup', made[0].id);
  await expect(page).toHaveURL(/#dashboard/);
  await pop.locator('.modal-h [aria-label="إغلاق"]').click();
  await page.evaluate(() => window.IBChatOpen.order('180686'));
  await expect(pop).toHaveAttribute('data-chat-popup', made[0].id);
  expect(mock.csWrites.filter((w) => w.op === 'open_for')).toHaveLength(1);
});

test('a customer\'s message alert opens its conversation in the chat popup right away; the page stays where it was', async ({ page }) => {
  mock.alerts = [{ id: 951, at: new Date().toISOString(), kind: 'rule:messages.customers', title: 'رسالة جديدة من سلوى', body: '', role_id: null, user_id: ADMIN_ID, entity: 'cs/' + CONV1, entity_id: 'm:1', read_at: null, rule_id: 'r1', section_id: S1, hide_at: null }];
  mock.alertReads = [];
  await signIn(page, ADMIN, 'dashboard');
  await page.locator('.notif-btn').click();
  await page.locator('.menu.notif .ntf-item', { hasText: 'رسالة جديدة من سلوى' }).click();
  const pop = page.locator('.modal[data-chat-popup]'); await expect(pop).toBeVisible();
  await expect(pop).toHaveAttribute('data-chat-popup', CONV1);
  await expect(page.locator('.modal[data-alert-popup]')).toHaveCount(0);
  await expect(page).toHaveURL(/#dashboard/);
});

test('on a phone (390) the chat popup is the whole screen with the reply box in it; the file opens as the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await signIn(page, ADMIN, 'dashboard');
  await page.evaluate((id) => window.IBChatOpen.conv(id), CONV1);
  const pop = page.locator('.modal[data-chat-popup]'); await expect(pop).toBeVisible();
  const box = await pop.boundingBox(); expect(box.width).toBeGreaterThan(380);
  await expect(pop.locator('#cs-ta')).toBeInViewport();
  await expect(pop.locator('.modal-h [aria-label="إغلاق"]')).toBeInViewport();
  const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); expect(over).toBe(false);
});

test('a member without customer service keeps the wa.me link — no chat popup', async ({ page }) => {
  await page.goto('/'); await page.fill('#lg-id', ACCOUNTS); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  expect(await page.evaluate(() => !!(window.IBChatOpen && window.IBChatOpen.can()))).toBe(false);
});
