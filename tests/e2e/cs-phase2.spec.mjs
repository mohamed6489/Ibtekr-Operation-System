import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «خدمة العملاء» — phase 2 (docs/superpowers/plans/2026-11-29-cs-phase-2.md): a Messenger picture in the chat (straight from Meta's
// link, opened big over the page, a dead link said so), the platform tabs of the linked channels only, no status on the comments, the
// green panel, the search and its filters, and the admin's Instagram DMs check. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  // Meta's CDN (mocked): one host answers the picture, the other one let it die
  await page.route('https://scontent.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.route('https://dead.test/**', (r) => r.fulfill({ status: 404, body: '' }));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, id, hash = '#cs-inbox') {
  await page.goto('/'); await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  await page.evaluate((h) => { location.hash = h; }, hash); await expect(page.locator('#pg-cs')).toBeVisible();
}
const pg = (page) => page.locator('#pg-cs');
const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
const messengerThread = () => mock.cs.conversations.find((c) => c.platform === 'messenger').id;

test('decision 1 — a Messenger picture shows in the chat (no «[صورة]» under it), opens big over the page with ‹ › between the message\'s pictures, and a dead link says «الصورة مابقتش متاحة»', async ({ page }) => {
  mock.cs.messages.push({ id: 'c0000000-0000-4000-8000-0000000000a1', conversation_id: messengerThread(), kind: 'in', text: '[صورة]', author: null, external_id: 'm.9', delivery: null,
    meta: { attachments: [{ type: 'image', url: 'https://scontent.test/a.jpg' }, { type: 'image', url: 'https://scontent.test/b.jpg' }, { type: 'image', url: 'https://dead.test/c.jpg' }, { type: 'video', url: 'https://scontent.test/v.mp4' }] }, created_at: ago(5) });
  await signIn(page, ADMIN);
  const P = pg(page);
  await P.locator('.cs-list .cv', { hasText: 'هدير' }).first().click();
  const bub = P.locator('.cs-msgs .bub', { has: page.locator('[data-bub-pics]') });
  await expect(bub.locator('.bub-pic')).toHaveCount(2); // the dead one turned into its note
  await expect(bub.locator('[data-pic-gone]')).toHaveCount(1);
  await expect(bub.locator('[data-pic-gone]')).toHaveText('الصورة مابقتش متاحة');
  await expect(bub.locator('.tx')).toHaveCount(0); // «[صورة]» stays out
  await expect(bub.locator('a.bub-file')).toHaveText(['فيديو']); // a video stays a link
  // nothing kept: the picture's address is Meta's own
  expect(await bub.locator('.bub-pic img').first().getAttribute('src')).toBe('https://scontent.test/a.jpg');
  await bub.locator('.bub-pic').first().click();
  const v = page.locator('.modal:has([data-pic-viewer])');
  await expect(v).toBeVisible();
  await expect(v.locator('[data-pv-count]')).toHaveText('1 من 3');
  await expect(v.locator('.pv-img')).toHaveAttribute('src', 'https://scontent.test/a.jpg');
  await expect(v.locator('[data-pv-prev]')).toBeDisabled();
  await page.keyboard.press('ArrowLeft'); // RTL: the next one
  await expect(v.locator('[data-pv-count]')).toHaveText('2 من 3');
  await v.locator('[data-pv-next]').click();
  await expect(v.locator('[data-pv-count]')).toHaveText('3 من 3');
  await expect(v.locator('[data-pic-gone]')).toBeVisible(); // the dead link in the viewer too
  await expect(v.locator('[data-pv-next]')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(v).toHaveCount(0);
  // the page behind never moved
  await expect(page).toHaveURL(/#cs-inbox$/);
});

test('decision 2 — the platform tabs: a linked channel or one with conversations here; TikTok (neither) is not a tab, Instagram comes once linked', async ({ page }) => {
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.ptab')).toHaveText([/الكل/, /واتساب/, /ماسنجر/]);
  await P.locator('.seg-b', { hasText: 'التعليقات' }).click();
  await expect(P.locator('.ptab')).toHaveText([/الكل/, /فيسبوك/]);
  // Instagram linked: its tab comes back on both lists (no conversation needed)
  mock.cs.channels.find((c) => c.id === 'instagram').status = 'connected';
  await page.evaluate(() => window.IBCS.load());
  await expect(P.locator('.ptab')).toHaveText([/الكل/, /فيسبوك/, /إنستجرام/]);
  await P.locator('.seg-b', { hasText: 'العملاء' }).click();
  await expect(P.locator('.ptab')).toHaveText([/الكل/, /واتساب/, /ماسنجر/, /إنستجرام/]);
  await expect(P.locator('.ptab', { hasText: 'تيك توك' })).toHaveCount(0);
  // Alt+4 = the fourth tab on the screen
  await P.locator('.cs-search input').focus(); await page.keyboard.press('Alt+4');
  await expect(P.locator('.ptab[aria-selected="true"]')).toContainText('إنستجرام');
});

test('decision 3 — the comments have no status: no «+ حالة» on the list or the chat, the thread\'s own state shows; «العرض» has no tags there; the customers keep theirs', async ({ page }) => {
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-list .cv [data-status-pick]').first()).toBeVisible(); // customers: as before
  await P.locator('.seg-b', { hasText: 'التعليقات' }).click();
  await expect(P.locator('.cs-list .cv')).toHaveCount(2);
  await expect(P.locator('.cs-list [data-status-pick]')).toHaveCount(0);
  await expect(P.locator('.cs-list .cv').first().locator('.cv-r3 .tg')).toHaveCount(1); // the thread's state («جديدة» / «متأخرة عن الرد»)
  await P.locator('.cs-list .cv').first().click();
  await expect(P.locator('.cs-ch [data-head-status]')).toHaveCount(0);
  await P.locator('[data-cs-view]').click();
  await expect(page.locator('.view-menu [data-view-state]')).toHaveCount(2);
  await expect(page.locator('.view-menu [data-view-tag]')).toHaveCount(0);
});

test('decision 4 — the panel beside the chat: a green head (the customer, the tags, the rating) and a card per section with its title; a comment\'s writer gets the head too', async ({ page }) => {
  await signIn(page, ADMIN);
  const P = pg(page);
  await P.locator('.cs-list .cv').first().click();
  const hero = P.locator('.cs-panel [data-pn-hero]');
  await expect(hero).toBeVisible();
  await expect(hero).toHaveCSS('background-color', 'rgb(0, 86, 66)'); // retried: the panel draws again when the customer's orders arrive (a one-shot read could land on the detached node)
  await expect(hero.locator('.pn-who b')).not.toBeEmpty();
  await expect(P.locator('.cs-panel [data-pn-card]')).toHaveCount(await P.locator('.cs-panel .pn-card').count());
  expect(await P.locator('.cs-panel [data-pn-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-pn-card')))).toEqual(expect.arrayContaining(['بيانات التواصل', 'أرقام الشراء', 'الأوردرات', 'إجراءات سريعة']));
  await expect(P.locator('.cs-panel [data-pn-card="أرقام الشراء"] .head h3 svg')).toHaveCount(1);
  await P.locator('.seg-b', { hasText: 'التعليقات' }).click();
  await P.locator('.cs-list .cv').first().click();
  await expect(P.locator('.cs-panel [data-pn-hero]')).toContainText('Noha H');
  await expect(P.locator('.cs-panel [data-link-customer]')).toBeVisible();
});

test('decision 5 — the search: one box with «مسح» while there are words, «العرض» and «الترتيب» side by side, the post on the comments; the «⋮» of the channels is gone', async ({ page }) => {
  await signIn(page, ADMIN);
  const P = pg(page);
  const box = P.locator('[data-cs-find]');
  await expect(box.locator('[data-cs-q]')).toBeVisible();
  await expect(box.locator('[data-cs-q-clear]')).toBeHidden();
  await expect(P.locator('[aria-label="فلاتر المحادثات"]')).toHaveCount(0);
  const two = await box.locator('.cs-filt > .pop-anchor').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(two.length).toBe(2); expect(two[0]).toBe(two[1]); // one row
  await box.locator('[data-cs-q]').fill('سلوى');
  await expect(P.locator('.cs-list .cv')).toHaveCount(1);
  await expect(box.locator('[data-cs-q-clear]')).toBeVisible();
  await box.locator('[data-cs-q-clear]').click();
  await expect(box.locator('[data-cs-q]')).toHaveValue('');
  await expect(P.locator('.cs-list .cv')).toHaveCount(2);
  await expect(box.locator('[data-cs-q-clear]')).toBeHidden();
  await P.locator('.seg-b', { hasText: 'التعليقات' }).click();
  await expect(P.locator('[data-cs-find] [data-post-filter]')).toBeVisible();
});

test('decision 6 — the admin\'s Instagram DMs check in «القنوات»: a line per cause with ✓ / ✗ and its step, «افحص تاني» asks again; a member sees none of it', async ({ page }) => {
  mock.meta.linked = true; mock.meta.page = { id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } };
  mock.cs.channels.forEach((c) => { if (c.id === 'messenger' || c.id === 'instagram') c.status = 'connected'; });
  mock.meta.igProbe = { app: { subscribed: false, messages: false, fields: [], callback_ok: null }, conversations: { error: 'graph_10' }, last_at: null };
  await signIn(page, ADMIN, '#cs-channels');
  const box = pg(page).locator('[data-ig-probe]');
  await expect(box).toBeVisible();
  await expect(box.locator('[data-ig-row="bad"]')).toHaveCount(3);
  await expect(box).toContainText('Webhooks › اختار «Instagram»');
  await expect(box).toContainText('السماح بالوصول للرسايل');
  await expect(box).toContainText('ماوصلش ولا رسالة من إنستجرام');
  await expect(box).toContainText('instagram_manage_messages');
  // after the fixes: subscribed, the conversations read, a delivery came
  mock.meta.igProbe = { app: { subscribed: true, messages: true, fields: ['messages'], callback_ok: true }, conversations: { ok: true, count: 1 }, last_at: ago(30) };
  const before = mock.metaCalls.filter((c) => c.action === 'status').length;
  await pg(page).locator('[data-ig-recheck]').click();
  await expect(box.locator('[data-ig-row="ok"]')).toHaveCount(3);
  await expect(box.locator('[data-ig-row="bad"]')).toHaveCount(0);
  expect(mock.metaCalls.filter((c) => c.action === 'status').length).toBe(before + 1);
});

test('decision 6 — a member (ops) on «القنوات»: no Instagram check', async ({ page }) => {
  mock.meta.linked = true; mock.meta.page = { id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } };
  mock.meta.igProbe = { app: { subscribed: false, messages: false, fields: [], callback_ok: null }, conversations: { error: 'graph_10' }, last_at: null };
  await signIn(page, OPS, '#cs-channels');
  await expect(pg(page).locator('[data-channel="instagram"]')).toBeVisible();
  await expect(pg(page).locator('[data-ig-probe]')).toHaveCount(0);
});

test('Safwat 12 Dec — «بيانات التواصل»: the customer\'s address has a copy button like the number', async ({ page }) => {
  mock.cs.customers.forEach((c) => { c.address = c.address || 'ش التحرير، الدقي'; });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page, ADMIN);
  const P = pg(page);
  await P.locator('.cs-list .cv').first().click();
  const card = P.locator('.cs-panel [data-pn-card="بيانات التواصل"]');
  const row = card.locator('.info-row', { hasText: 'العنوان' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'نسخ العنوان' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(await row.locator('.val .t-body').innerText());
});

test('Safwat 12 Dec — what we send in the chat is green with beige words (its time and state too)', async ({ page }) => {
  mock.cs.messages.push({ id: 'c0000000-0000-4000-8000-0000000000b7', conversation_id: messengerThread(), kind: 'out', text: 'تجربة اللون', author: null, external_id: 'm.out7', delivery: 'read', meta: {}, created_at: ago(1) });
  await signIn(page, ADMIN);
  const P = pg(page);
  await P.locator('.cs-list .cv', { hasText: 'هدير' }).first().click();
  const b = P.locator('.cs-msgs .bub.b-out').last();
  await expect(b).toHaveCSS('background-color', 'rgb(0, 86, 66)');
  await expect(b).toHaveCSS('color', 'rgb(255, 247, 239)');
  await expect(b.locator('.meta')).toHaveCSS('color', 'rgb(255, 247, 239)');
});
