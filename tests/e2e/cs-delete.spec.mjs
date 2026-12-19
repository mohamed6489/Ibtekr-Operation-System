import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 19 Dec — «ضيف مسح الرسايل من الشات اني احدد رسالة و امسحها و لو مسحتها من الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة
// من الجميع لو لسة في الوقت المسموح» (docs/superpowers/plans/2026-12-19-chat-delete.md — 0271): each message's ⋮ for the admin and
// cs.manage, «مسح من السيستم», «مسح لدى الجميع» on a QR number inside two days, the ticks and their bar, the marks, the chat popup,
// and the phone and tablet sizes.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const K = (n) => 'd1000000-0000-4000-8000-' + String(n).padStart(12, '0');
const CUST = K(1); const COMMENT = K(4); const MAKER = K(7);
const M = { in: K(71), out: K(72), old: K(73), failed: K(74), theirs: K(75), auto: K(76), note: K(77) };
const iso = (min) => new Date(Date.now() - min * 60000).toISOString();
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  // the makers' number, linked by QR and connected, with an open thread of every kind of message
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa2'), { status: 'connected', number: '01000000222' });
  mock.cs.conversations.push({ id: MAKER, seg: 'vendors', platform: 'whatsapp', channel: 'wa2', customer_id: null, vendor_id: null, member_id: null, handle: 'ورشة التجربة', external_id: '01055500011', status: 'مستنية ردنا',
    assignee: null, outcome: null, tags: [], last_in_at: iso(20), last_out_at: iso(30), waiting_since: iso(20), unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: iso(5000), updated_at: iso(20) });
  mock.cs.messages.push(
    { id: M.old, conversation_id: MAKER, kind: 'out', text: 'رد من تلات أيام', author: null, external_id: '3EB0OLD00001', delivery: 'read', meta: {}, created_at: iso(3 * 24 * 60) },
    { id: M.theirs, conversation_id: MAKER, kind: 'in', text: 'رسالة المبتكر مسحها من عنده', author: null, external_id: 'IN00THEIRS01', delivery: null, meta: { revoked: 'them', revoked_at: iso(100) }, created_at: iso(120) },
    { id: M.failed, conversation_id: MAKER, kind: 'out', text: 'رد المسح بتاعه فشل', author: null, external_id: '3EB0FAIL0001', delivery: 'delivered', meta: { revoke: 'failed', revoke_at: iso(80), revoke_error: 'timeout' }, revoke_state: 'failed', revoke_at: iso(80), created_at: iso(90) },
    { id: M.in, conversation_id: MAKER, kind: 'in', text: 'رسالة المبتكر العادية', author: null, external_id: 'IN00NORMAL01', delivery: null, meta: {}, created_at: iso(60) },
    { id: M.out, conversation_id: MAKER, kind: 'out', text: 'رد اتبعت من ساعة', author: null, external_id: '3EB0SENT0001', delivery: 'delivered', meta: {}, created_at: iso(50) },
    { id: M.auto, conversation_id: MAKER, kind: 'auto', text: 'رسالة تلقائية اتبعتت', author: null, external_id: '3EB0AUTO0001', delivery: 'sent', meta: { auto: true }, created_at: iso(40) },
    { id: M.note, conversation_id: MAKER, kind: 'note', text: 'ملاحظة داخلية على المحادثة', author: '00000000-0000-4000-8000-000000000001', external_id: null, delivery: null, meta: {}, created_at: iso(30) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, who = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', who); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
}
async function openConv(page, id) {
  await page.evaluate((x) => { location.hash = '#cs-inbox'; window.IBPages.all().cs.api.openConversation(x); }, id);
  const log = page.locator('#pg-cs .cs-chat > .cs-msgs'); await expect(log).toHaveAttribute('data-conv', id);
  return log;
}
const row = (log, id) => log.locator('.brow[data-mid="' + id + '"]');
const menuOf = async (page, log, id) => { await row(log, id).hover(); await row(log, id).getByRole('button', { name: 'إجراءات الرسالة' }).click(); return page.getByRole('menu'); };
const deletes = () => mock.csWrites.filter((w) => w.table === 'cs_messages' && w.op === 'delete');

test('«مسح من السيستم»: the ⋮ of a message, the confirm, and the message is gone from the chat — its row a hidden trace on the server', async ({ page }) => {
  await signIn(page); const log = await openConv(page, MAKER);
  await expect(log.locator('.brow[data-mid]')).toHaveCount(7);
  const menu = await menuOf(page, log, M.in);
  await expect(menu.getByRole('menuitem')).toHaveText([/مسح من السيستم/, /مسح لدى الجميع/, /تحديد رسايل/]);
  await menu.getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  const dlg = page.getByRole('dialog'); await expect(dlg).toContainText('تمسح الرسالة دي من السيستم؟');
  await expect(dlg).toContainText('مش هتتمسح من الموبايل ولا من عند المبتكر');
  await dlg.getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(row(log, M.in)).toHaveCount(0);
  await expect(log.locator('.brow[data-mid]')).toHaveCount(6);
  await expect(page.locator('.toast.show')).toContainText('الرسالة اتمسحت من السيستم');
  expect(deletes()).toEqual([{ table: 'cs_messages', op: 'delete', scope: 'system', gone: [M.in], queued: [], refused: [] }]);
  expect(mock.cs.messages.find((m) => m.id === M.in)).toMatchObject({ kind: 'gone', text: '—', meta: {}, external_id: 'IN00NORMAL01' });
  // a note no platform knows is deleted outright; «إلغاء» deletes nothing
  const m2 = await menuOf(page, log, M.note); await m2.getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'إلغاء' }).click();
  await expect(row(log, M.note)).toHaveCount(1);
  const m3 = await menuOf(page, log, M.note); await m3.getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(row(log, M.note)).toHaveCount(0);
  expect(mock.cs.messages.some((m) => m.id === M.note)).toBe(false);
  // after a reload the deleted messages stay gone
  await page.evaluate(() => window.IBCS.load());
  await page.waitForFunction(() => window.IBCS.state() === 'ready');
  await expect(page.locator('#pg-cs .cs-chat > .cs-msgs .brow[data-mid]')).toHaveCount(5);
});

test('«مسح لدى الجميع»: ours on a connected QR number inside two days — asked, the message says so, and it goes when the bridge is done; every other message says why not', async ({ page }) => {
  await signIn(page); const log = await openConv(page, MAKER);
  // locked, each with its reason: the maker's own message, one older than two days, a note
  for (const [id, why] of [[M.in, 'دي رسالة المبتكر'], [M.old, 'عدّى يومين'], [M.note, 'ملاحظة داخلية']]) {
    const menu = await menuOf(page, log, id);
    const item = menu.getByRole('menuitem', { name: /مسح لدى الجميع/ });
    await expect(item).toHaveAttribute('aria-disabled', 'true'); await expect(item).toContainText(why);
    await item.click({ force: true }); await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  const menu = await menuOf(page, log, M.out);
  const item = menu.getByRole('menuitem', { name: /مسح لدى الجميع/ }); await expect(item).not.toHaveAttribute('aria-disabled', 'true');
  await item.click();
  const dlg = page.getByRole('dialog'); await expect(dlg).toContainText('تمسح الرسالة من عند الجميع؟'); await expect(dlg).toContainText('من عند المبتكر ومن الموبايل ومن السيستم');
  await dlg.getByRole('button', { name: 'مسح لدى الجميع' }).click();
  await expect(row(log, M.out).locator('[data-msg-revoke="pending"]')).toHaveText('بتتمسح من عند الجميع…');
  expect(deletes()).toEqual([{ table: 'cs_messages', op: 'delete', scope: 'everyone', gone: [], queued: [M.out], refused: [] }]);
  expect(mock.cs.messages.find((m) => m.id === M.out)).toMatchObject({ kind: 'out', revoke_state: 'queued', text: 'رد اتبعت من ساعة' });
  // asked already: the menu says it is on its way
  const again = await menuOf(page, log, M.out);
  await expect(again.getByRole('menuitem', { name: /مسح لدى الجميع/ })).toContainText('بتتمسح دلوقتي'); await page.keyboard.press('Escape');
  // the bridge did it (cs-wa «revoked»): the row is a trace, the thread's stamp moved — the next reload takes it out of the chat
  const conv = mock.cs.conversations.find((v) => v.id === MAKER);
  Object.assign(mock.cs.messages.find((m) => m.id === M.out), { kind: 'gone', text: '—', meta: {}, revoke_state: null, revoke_at: null });
  conv.updated_at = new Date(Date.parse(conv.updated_at) + 1).toISOString();
  await page.evaluate(() => window.IBCS.load({ light: true }));
  await expect(row(log, M.out)).toHaveCount(0);
  // an automatic message is ours too; the bridge could not: the message stays and says why, and may be asked again
  const m2 = await menuOf(page, log, M.auto); await m2.getByRole('menuitem', { name: /مسح لدى الجميع/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'مسح لدى الجميع' }).click();
  await expect(row(log, M.auto).locator('[data-msg-revoke="pending"]')).toBeVisible();
  const auto = mock.cs.messages.find((m) => m.id === M.auto);
  Object.assign(auto, { revoke_state: 'failed', meta: { ...auto.meta, revoke: 'failed', revoke_error: 'send_failed' } });
  conv.updated_at = new Date(Date.parse(conv.updated_at) + 1).toISOString();
  await page.evaluate(() => window.IBCS.load({ light: true }));
  await expect(row(log, M.auto).locator('[data-msg-revoke="failed"]')).toContainText('ماتمسحتش من عند المبتكر — واتساب مانفّذش المسح');
  const m3 = await menuOf(page, log, M.auto);
  await expect(m3.getByRole('menuitem', { name: /مسح لدى الجميع/ })).not.toHaveAttribute('aria-disabled', 'true');
});

test('the marks: the person\'s own delete stays in the chat, marked; a failed ask says why — for a member who cannot delete too, with no ⋮', async ({ page }) => {
  await signIn(page, OPS); const log = await openConv(page, MAKER);
  await expect(row(log, M.theirs)).toContainText('رسالة المبتكر مسحها من عنده');
  await expect(row(log, M.theirs).locator('[data-msg-revoked]')).toHaveText('المبتكر مسح الرسالة دي من عنده');
  await expect(row(log, M.failed).locator('[data-msg-revoke="failed"]')).toContainText('ماتمسحتش من عند المبتكر — جسر الواتساب ماردّش');
  await expect(log.locator('[data-msg-tools]')).toHaveCount(0);
  await expect(log.getByRole('button', { name: 'إجراءات الرسالة' })).toHaveCount(0);
  // the server says the same to a member who asks anyway
  const r = await page.evaluate((id) => window.IBCS.deleteMessages('d1000000-0000-4000-8000-000000000007', [id], 'system'), M.in);
  expect(r).toEqual({ ok: false, reason: 'forbidden' });
  expect(deletes()).toEqual([]);
});

test('«تحديد رسايل»: a tick on every message, the bar of the ticked ones, and one delete for them all', async ({ page }) => {
  await signIn(page); const log = await openConv(page, MAKER);
  const menu = await menuOf(page, log, M.in); await menu.getByRole('menuitem', { name: /تحديد رسايل/ }).click();
  const bar = page.locator('#pg-cs [data-msg-bar]'); await expect(bar).toContainText('محدد 1 رسالة');
  await expect(log.locator('[data-bulk-box]')).toHaveCount(7);
  await expect(log.getByRole('button', { name: 'إجراءات الرسالة' })).toHaveCount(0);
  await expect(row(log, M.in)).toHaveClass(/picked/);
  await row(log, M.old).locator('[data-bulk-box]').click(); await row(log, M.out).locator('[data-bulk-box]').click();
  await expect(bar).toContainText('محدد 3 رسالة');
  // «مسح لدى الجميع» for the ticked ones: only the one that can — the confirm says how many stay
  await bar.getByRole('button', { name: 'مسح لدى الجميع' }).click();
  const dlg = page.getByRole('dialog'); await expect(dlg).toContainText('تمسح الرسالة من عند الجميع؟'); await expect(dlg).toContainText('2 رسالة من المحدد مش هتتمسح من عند الجميع');
  await dlg.getByRole('button', { name: 'إلغاء' }).click();
  await expect(bar).toContainText('محدد 3 رسالة');
  await bar.getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(page.getByRole('dialog')).toContainText('تمسح 3 رسالة من السيستم؟');
  await page.getByRole('dialog').getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(log.locator('.brow[data-mid]')).toHaveCount(4);
  await expect(page.locator('#pg-cs [data-msg-bar]')).toHaveCount(0);
  await expect(log.getByRole('button', { name: 'إجراءات الرسالة' })).toHaveCount(4);
  const w = deletes(); expect(w).toHaveLength(1); expect(w[0].scope).toBe('system'); expect([...w[0].gone].sort()).toEqual([M.in, M.old, M.out].sort());
  // «إلغاء التحديد» ends it with nothing deleted
  const m2 = await menuOf(page, log, M.note); await m2.getByRole('menuitem', { name: /تحديد رسايل/ }).click();
  await page.locator('#pg-cs [data-msg-bar] [data-bulk-clear]').click();
  await expect(page.locator('#pg-cs [data-msg-bar]')).toHaveCount(0); await expect(log.locator('.brow[data-mid]')).toHaveCount(4);
});

test('a number on Meta, Messenger: «مسح من السيستم» only — «مسح لدى الجميع» says where it is done; a comments thread has no delete here; a refusal is told', async ({ page }) => {
  await signIn(page);
  let log = await openConv(page, CUST); // WhatsApp 1 on Meta in the mock
  const menu = await menuOf(page, log, K(11));
  await expect(menu.getByRole('menuitem', { name: /مسح لدى الجميع/ })).toHaveAttribute('aria-disabled', 'true'); await page.keyboard.press('Escape');
  log = await openConv(page, K(3)); // Messenger: our own reply
  const m2 = await menuOf(page, log, K(14));
  await expect(m2.getByRole('menuitem', { name: /مسح لدى الجميع/ })).toContainText('لأرقام واتساب المربوطة بالـ QR بس'); await page.keyboard.press('Escape');
  log = await openConv(page, COMMENT);
  await expect(log.locator('.brow[data-mid]')).toHaveCount(1); await expect(log.locator('[data-msg-tools]')).toHaveCount(0);
  // the server's «no» for a message on its way out: a reply written this second on a Meta number
  log = await openConv(page, K(3));
  mock.cs.messages.push({ id: K(78), conversation_id: K(3), kind: 'out', text: 'رد لسه بيتبعت', author: null, external_id: null, delivery: 'queued', meta: {}, created_at: new Date().toISOString() });
  const conv = mock.cs.conversations.find((v) => v.id === K(3)); conv.updated_at = new Date().toISOString();
  await page.evaluate(() => window.IBCS.load({ light: true }));
  await expect(row(log, K(78))).toHaveCount(1);
  const m3 = await menuOf(page, log, K(78)); await m3.getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(page.locator('.toast.show')).toContainText('الرسالة بتتبعت دلوقتي — جرّب بعد دقيقتين');
  await expect(row(log, K(78))).toHaveCount(1);
  // before 0271 the page says so and nothing breaks
  mock.csDeleteMissing = true;
  const m4 = await menuOf(page, log, K(13)); await m4.getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(page.locator('.toast.show')).toContainText('مسح الرسايل لسه ماتفعّلش على السيرفر');
  await expect(row(log, K(13))).toHaveCount(1);
});

test('the chat popup deletes the same way — over another page', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = '#dashboard'; });
  await page.evaluate((id) => window.IBChatOpen.conv(id), MAKER);
  const pop = page.locator('.modal.cs-pop-m'); await expect(pop).toBeVisible();
  const log = pop.locator('.cs-chat > .cs-msgs'); await expect(log.locator('.brow[data-mid]')).toHaveCount(7);
  await row(log, M.in).hover(); await row(log, M.in).getByRole('button', { name: 'إجراءات الرسالة' }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: /مسح من السيستم/ }).click();
  await page.getByRole('dialog').filter({ hasText: 'تمسح الرسالة دي من السيستم؟' }).getByRole('button', { name: 'مسح من السيستم' }).click();
  await expect(row(log, M.in)).toHaveCount(0);
  await expect(pop).toBeVisible();
  expect(deletes()).toHaveLength(1);
});

for (const [name, size] of [['a phone (390)', { width: 390, height: 844 }], ['a tablet (820)', { width: 820, height: 1180 }]]) {
  test('on ' + name + ': the ⋮ of a message is there without a mouse, its menu and the confirm stay inside the screen', async ({ page }) => {
    await page.setViewportSize(size);
    await signIn(page); const log = await openConv(page, MAKER);
    const btn = row(log, M.out).getByRole('button', { name: 'إجراءات الرسالة' });
    await btn.scrollIntoViewIfNeeded(); await expect(btn).toBeVisible();
    const box = await btn.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(Number(await btn.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0.5);
    await btn.click();
    const menu = page.getByRole('menu'); await expect(menu).toBeVisible();
    // (on a phone the kit's menu is a sheet that slides up from the bottom: measured once it has settled)
    await expect.poll(async () => { const b = await menu.boundingBox(); return b ? b.y + b.height : Infinity; }).toBeLessThanOrEqual(size.height + 1);
    const mb = await menu.boundingBox(); expect(mb.x).toBeGreaterThanOrEqual(0); expect(mb.x + mb.width).toBeLessThanOrEqual(size.width + 1); expect(mb.y).toBeGreaterThanOrEqual(0);
    await menu.getByRole('menuitem', { name: /تحديد رسايل/ }).click();
    const bar = page.locator('#pg-cs [data-msg-bar]'); await expect(bar).toBeVisible();
    const bb = await bar.boundingBox(); expect(bb.x).toBeGreaterThanOrEqual(0); expect(bb.x + bb.width).toBeLessThanOrEqual(size.width + 1);
    await bar.getByRole('button', { name: 'مسح من السيستم' }).click();
    const dlg = page.getByRole('dialog'); await expect(dlg).toBeVisible();
    const db = await dlg.boundingBox(); expect(db.x).toBeGreaterThanOrEqual(0); expect(db.x + db.width).toBeLessThanOrEqual(size.width + 1);
    await dlg.getByRole('button', { name: 'مسح من السيستم' }).click();
    await expect(row(log, M.out)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
