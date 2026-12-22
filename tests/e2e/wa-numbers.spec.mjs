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
  await page.locator('#pg-settings [role=tab]', { hasText: 'واتساب' }).click();
}
const fbStub = (page) => page.route('https://connect.facebook.net/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.FB = { init: function () {}, login: function () {} }; setTimeout(function () { window.fbAsyncInit && window.fbAsyncInit(); }, 0);' }));

test('0214: a card per number after WhatsApp 1 — «+ رقم واتساب» adds wa4 for the makers on Meta, «ربط» opens wa-connect.html for it, the token links it there and its card says connected', async ({ page }) => {
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  // the makers' number by its kind; WhatsApp 1 keeps its own card; the orders' number is gone (0215)
  await expect(S.locator('[data-integ="wa"]')).toBeVisible();
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('رقم المبتكرين');
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR');
  await expect(S.locator('[data-integ="wa:wa3"]')).toHaveCount(0);
  await expect(S.locator('[data-wa-remove]')).toHaveCount(0); // WhatsApp 1 and 2 never go
  // «+ رقم واتساب»: the makers, a name
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last();
  await expect(f.locator('#aud')).toHaveText(/العملاء/);
  await f.locator('#aud').click(); await page.getByRole('option', { name: /^المبتكرين/ }).click();
  // the pick shows at once (Safwat 14 Dec — «مش عارف اختار اي حاجة»: the value changed but the popup never redrew)
  await expect(f.locator('#aud')).toHaveText(/المبتكرين/);
  await f.locator('#aud').click(); await page.getByRole('option', { name: /^الفريق/ }).click();
  await expect(f.locator('#aud')).toHaveText(/الفريق/);
  await f.locator('#aud').click(); await page.getByRole('option', { name: /^المبتكرين/ }).click();
  await f.locator('#name').fill('واتساب المصانع');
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
  // 0216: any number asks Meta or QR first — Meta (the default of a number on Meta) goes to wa-connect.html
  await page.locator('.modal').last().getByRole('button', { name: 'كمّل' }).click();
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
  await page.locator('#pg-settings [role=tab]', { hasText: 'واتساب' }).click();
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
  await e.locator('#aud').click(); await page.getByRole('option', { name: /^العملاء/ }).click();
  await e.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_set').map((w) => [w.id, w.audience, w.moved])).toEqual([['wa2', 'customers', before]]);
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('واتساب 2 · العملاء');
  await expect(S.locator('[data-integ="wa:wa2"]')).toContainText('رقم العملاء');
  expect(mock.cs.conversations.filter((v) => v.channel === 'wa2').every((v) => v.seg === 'customers')).toBe(true);
  // 0215: three kinds — the team's among them
  await S.locator('[data-wa-edit="wa2"]').click();
  await page.locator('.modal').last().locator('#aud').click();
  await expect(page.getByRole('option', { name: /^الفريق/ })).toBeVisible();
  await page.keyboard.press('Escape');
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
  // a number turned to QR is no «ربط رسمي من Meta» in «القنوات» (Safwat 19 Dec — docs/superpowers/plans/2026-12-19-wa1-qr.md decision 6)
  await page.evaluate(async () => { await window.IBCS.waNumberKind('wa4', 'qr'); location.hash = 'cs-channels'; });
  await expect(card).toContainText('رقم العملاء · بالـ QR من موبايل الرقم');
  await expect(card).not.toContainText('ربط رسمي من Meta');
});

test('0216: «ربط» on any number asks Meta or QR — QR turns the number to the bridge (cs_wa_number_kind) and shows its QR; linked, the card says so', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } }); // «ربط واتساب بالـ QR» on
  let polls = 0;
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  // a new number (on Meta, not linked): its card says «ربط» asks
  await S.locator('[data-wa-add]').click();
  const add = page.locator('.modal').last();
  await expect(add).toContainText('واختار: على Meta (رسمي');
  await add.locator('#aud').click(); await page.getByRole('option', { name: /^الفريق/ }).click();
  await add.getByRole('button', { name: 'إضافة الرقم' }).click();
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('واتساب 4 · الفريق');
  await expect(c4).toContainText('دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR');
  // «ربط» → «بالـ QR»: the number turns to the bridge first, then its QR shows (the bridge brings it in a minute)
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' } }, calls: [], script: (W) => {
    polls += 1;
    if (polls === 2 && W.states.wa4) W.states.wa4 = { status: 'qr', qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>' };
    if (polls >= 4 && W.states.wa4) { W.states.wa4 = { status: 'connected', phone: '01000000004' }; const r = mock.cs.channels.find((c) => c.id === 'wa4'); r.status = 'connected'; r.number = '01000000004'; }
  } };
  await c4.locator('[data-wa-link="wa4"]').click();
  const f = page.locator('.modal').last();
  await expect(f).toContainText('هتربطه إزاي؟');
  await f.getByText('بالـ QR', { exact: true }).click();
  await f.getByRole('button', { name: 'كمّل' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_kind').map((w) => [w.id, w.kind])).toEqual([['wa4', 'qr']]);
  expect(mock.cs.channels.find((c) => c.id === 'wa4').kind).toBe('qr');
  const qr = page.locator('[data-wa-qr="wa4"]');
  await expect(qr.locator('img.wa-qr-img')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.toast.show')).toContainText('اتربط', { timeout: 15000 });
});

// 0220 (Safwat 5 Dec — «عايز امكانية اني ابعت لاي رقم مش شرط اللي مسجله بس زي الواتساب العادي» · «ازاي ابعت لشخص مش مبتكر رسالة جديدة
// من المبتكرين»; docs/superpowers/plans/2026-12-05-wa-any-number.md): «رسالة جديدة» from a number linked by QR takes any WhatsApp
// number the member types — the number's own thread (the one the person's reply lands in), a maker's number his own thread; a Meta
// number has no such field
test('0220: «رسالة جديدة» from a QR number — a typed number opens its own thread and the message goes out; a maker\'s number takes his thread; never both a pick and a number', async ({ page }) => {
  mock.cs.channels.find((c) => c.id === 'wa2').status = 'connected';
  await signIn(page);
  await page.evaluate(() => { location.hash = 'cs-inbox'; });
  const P = page.locator('#pg-cs');
  await P.getByRole('button', { name: 'رسالة جديدة' }).click();
  let m = page.locator('.modal').last();
  await expect(m.locator('#num')).toHaveCount(0); // WhatsApp 1 is on Meta: a new number needs a template there
  await m.locator('#from').click(); await page.getByRole('option', { name: /واتساب 2 · المبتكرين/ }).click();
  await expect(m.locator('#num')).toBeVisible();
  await expect(m).toContainText('لحماية الرقم من الحظر');
  // a number that is no phone, then a pick and a number together: refused before anything is written
  await m.locator('#num').fill('12345'); await m.locator('#text').fill('أهلًا — ده رقم إبتكر للمبتكرين');
  await m.getByRole('button', { name: 'إرسال' }).click();
  await expect(m).toContainText('اكتب الرقم صح');
  await m.locator('#num').fill('0105 555 1234');
  await m.locator('#to').click(); await page.getByRole('option', { name: /Antikiano/ }).click();
  await m.getByRole('button', { name: 'إرسال' }).click();
  await expect(m).toContainText('مش الاتنين');
  expect(mock.csWrites.filter((w) => w.op === 'open_number').length).toBe(0);
  await m.getByRole('button', { name: 'إلغاء' }).click();
  // the number alone: its own thread on the makers' number, and the message queued in it
  await P.getByRole('button', { name: 'رسالة جديدة' }).click();
  m = page.locator('.modal').last();
  await m.locator('#from').click(); await page.getByRole('option', { name: /واتساب 2 · المبتكرين/ }).click();
  await m.locator('#num').fill('0105 555 1234'); await m.locator('#text').fill('أهلًا — ده رقم إبتكر للمبتكرين');
  await m.getByRole('button', { name: 'إرسال' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'open_number').length).toBe(1);
  const w = mock.csWrites.find((x) => x.op === 'open_number');
  expect(w).toMatchObject({ channel: 'wa2', external_id: '01055551234', seg: 'vendors', vendor_id: null });
  await expect.poll(() => mock.cs.messages.filter((x) => x.conversation_id === w.id && x.kind === 'out' && x.delivery === 'queued').length).toBe(1);
  await expect(P.locator('.cs-list .cv').filter({ hasText: '01055551234' })).toBeVisible(); // the inbox moved to «المبتكرين», on the thread
  // a maker's own number: the thread opened by hand for him takes the number (never a second one beside it)
  const before = mock.cs.conversations.length;
  const r = await page.evaluate(async () => { const x = await window.IBCS.openNumber('wa2', '+20 100 000 0003'); return { ok: x.ok, seg: x.conv && x.conv.seg, who: x.conv && x.conv.who }; });
  expect(r.ok).toBe(true); expect(r.seg).toBe('vendors'); expect(r.who).toBeTruthy();
  expect(mock.cs.conversations.length).toBe(before);
  expect(mock.csWrites.filter((x) => x.op === 'open_number' && x.took).length).toBe(1);
  // the adapter refuses a Meta number and a bad phone before the server
  const bad = await page.evaluate(async () => [await window.IBCS.openNumber('wa1', '01055551234'), await window.IBCS.openNumber('wa2', '0105')].map((x) => x.reason + ':' + (x.field || '')));
  expect(bad).toEqual(['invalid:channel', 'invalid:phone']);
});

// 0219 (Safwat 5 Dec — «عايز زرار لتحميل المحادثات القديمة»; docs/superpowers/plans/2026-12-05-wa-any-number.md decision 5): a number
// linked by QR has «تحميل المحادثات القديمة» on its card — the days, the warning, then the number is unlinked and its QR scanned
// again (the popup waits for the unlink, never closing on the old «connected»); the card says how the loading goes
test('0219: «تحميل المحادثات القديمة» on a QR number — the days and the warning, the ask (wa_history), the QR again, then the card counts what was loaded', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } });
  const wa2 = mock.cs.channels.find((c) => c.id === 'wa2'); wa2.status = 'connected'; wa2.number = '01000000002';
  let polls = 0; let asked = 0;
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'connected', phone: '01000000002' } }, calls: [], script: (W) => {
    if (!W.history) return; // nothing asked yet: linked as it was
    polls += 1; if (!asked) asked = polls;
    const n = polls - asked; const h = W.states.wa2.history;
    if (n === 2) W.states.wa2 = { status: 'logged_out', history: h };
    if (n === 3) W.states.wa2 = { status: 'qr', qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>', history: h };
    if (n >= 5) W.states.wa2 = { status: 'connected', phone: '01000000002', history: { days: 30, state: 'loading', count: 240, chats: 12 } };
  } };
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  const card = S.locator('[data-integ="wa:wa2"]');
  await expect(card).toContainText('متصل');
  await expect(S.locator('[data-integ="wa"] [data-wa-history], [data-wa-history="wa1"]')).toHaveCount(0); // WhatsApp 1 is on Meta: its history is Meta's
  await card.locator('[data-wa-history="wa2"]').click();
  const f = page.locator('.modal').last();
  await expect(f).toContainText('هتمسح الـ QR تاني');
  await expect(f).toContainText('كل اللي عنده صلاحيتها');
  await f.getByText('آخر 7 أيام', { exact: true }).click();
  await f.getByText('آخر 30 يوم', { exact: true }).click();
  await f.getByRole('button', { name: 'افصل وحمّل' }).click();
  await expect.poll(() => mock.wa.history).toEqual({ channel: 'wa2', days: 30 });
  // the popup: still «connected» from before the unlink — it waits, shows the QR, and closes on the new link only
  const qr = page.locator('[data-wa-qr="wa2"]');
  await expect(qr).toContainText('بنفصل الرقم');
  await expect(qr.locator('img.wa-qr-img')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.toast.show')).toContainText('المحادثات القديمة بتتحمّل', { timeout: 15000 });
  // the card: how the loading goes — by itself (decision 9 of 2026-12-03-wa-numbers.md) — and no second ask while it runs
  await expect(card).toContainText('المحادثات القديمة بتتحمّل (240 رسالة لحد دلوقتي)');
  await expect(card.locator('[data-wa-history]')).toHaveCount(0);
  // done: the card counts it, and the button is back
  mock.wa.script = null; // the bridge's story is over: the states stay as set here
  mock.wa.states.wa2.history = { days: 30, state: 'done', count: 1830, chats: 96 };
  await expect(card).toContainText('اتحمّل 1830 رسالة قديمة في 96 محادثة جديدة', { timeout: 15000 }); // the open tab counts them every 10 s
  await expect(card.locator('[data-wa-history="wa2"]')).toBeVisible();
  // a second ask while one runs is refused by the server with its words
  mock.wa.states.wa2.history = { days: 30, state: 'loading', count: 5, chats: 1 };
  const r = await page.evaluate(async () => { const x = await window.IBCS.waHistory('wa2', 7); return x.ok ? 'ok' : x.message; });
  expect(r).toContain('فيه تحميل شغّال');
});

// Safwat 19 Dec («عايز اخلي العملاء يبقي بال QR» → «انقل واتساب 1 للـ QR»; docs/superpowers/plans/2026-12-19-wa1-qr.md): WhatsApp 1's
// card asks Meta or QR at link time like every number. The journey he makes on live: linked on Meta → «إلغاء الربط» (Meta's — it
// says the next link asks again) → «ربط» → the same-phone warning with the number's conversations → «بالـ QR» turns wa1 to the
// bridge and shows its QR → linked: the card says so by QR, with no «إيقاف مؤقت» (the pause holds Meta's key back) and no «تحميل
// المحادثات القديمة» (Meta's messages would come twice), and its «إلغاء الربط» ends the bridge's session — never Meta's unlink
test('WhatsApp 1 asks Meta or QR at link time: Meta\'s unlink says so, the popup warns about the same phone with the conversations\' count, QR turns wa1 to the bridge and shows its QR; linked by QR the card says it and «إلغاء الربط» ends the bridge\'s session', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } }); // «ربط واتساب بالـ QR» on
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'meta', status: 'connected', number: '+20 10 40353675', meta: { waba_id: '1', phone_id: '7' } });
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 10 40353675', calls: [] };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>';
  let polls = 0;
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' } }, calls: [], script: (W) => {
    const row = mock.cs.channels.find((c) => c.id === 'wa1'); if (row.kind !== 'qr') return; // the bridge runs a number once it is turned to QR
    polls += 1;
    if (polls === 2) W.states.wa1 = { status: 'qr', qr_svg: svg };
    if (polls >= 4 && !W.logout) { W.states.wa1 = { status: 'connected', phone: '01040353675' }; row.status = 'connected'; row.number = '01040353675'; }
  } };
  await signIn(page);
  // «خدمة العملاء › القنوات» first: on Meta the admin has the «واتساب 1 على Meta» section there (and the page keeps what it read)
  await page.evaluate(() => { location.hash = 'cs-channels'; });
  const P = page.locator('#pg-cs');
  await expect(P.locator('[data-wa-setup]')).toBeVisible();
  await social(page);
  const S = page.locator('#pg-settings'); const card = S.locator('[data-integ="wa"]');
  const had = await page.evaluate(() => window.IBCS.data.convs.filter((v) => v.channel === 'wa1').length);
  expect(had).toBeGreaterThan(0);
  // on Meta: connected with its number, the tag says Meta, and «إيقاف مؤقت» is its own
  await expect(card).toContainText('متصل · +20 10 40353675');
  await expect(card).toContainText('ربط: Meta (رسمي)');
  await expect(card.locator('[data-integ-pause="wa"]')).toBeVisible();
  // «إلغاء الربط» is Meta's, and says the next link asks again
  await card.locator('[data-integ-unlink="wa"]').click();
  const u = page.locator('.modal').last();
  await expect(u).toContainText('والربط الجاي بيسألك تاني: Meta ولا QR');
  await u.getByRole('button', { name: 'إلغاء الربط' }).click();
  await expect(card).toContainText('دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR');
  expect(mock.waCloud.calls).toContain('disconnect');
  // «ربط»: the choice — Meta first (the kind it has) — and the number's conversations with the same-phone warning
  await card.locator('[data-integ-connect="wa"]').click();
  const f = page.locator('.modal').last();
  await expect(f).toContainText('هتربطه إزاي؟');
  await expect(f.getByRole('radio', { name: /^على Meta/ })).toHaveAttribute('aria-checked', 'true');
  await expect(f.locator('[data-wa-same="wa1"]')).toContainText('على الرقم ده ' + had + ' محادثة في صندوق الرسايل');
  await expect(f.locator('[data-wa-same="wa1"]')).toContainText('محادثات الرقم كلها بتتمسح نهائي');
  await f.getByText('بالـ QR', { exact: true }).click();
  await expect(f.getByRole('radio', { name: /^بالـ QR/ })).toHaveAttribute('aria-checked', 'true');
  await expect(f.locator('[data-wa-same="wa1"]')).toBeVisible(); // the warning stays with the pick
  await f.getByRole('button', { name: 'كمّل' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_kind').map((w) => [w.id, w.kind])).toEqual([['wa1', 'qr']]);
  const qr = page.locator('[data-wa-qr="wa1"]');
  await expect(qr.locator('img.wa-qr-img')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.toast.show')).toContainText('اتربط', { timeout: 15000 });
  // linked by QR: the card says so by itself (decision 9 of 2026-12-03-wa-numbers.md — no «حدّث الحالة»), the tag is QR, no pause, no
  // old-conversations button — and the conversations are all there
  await expect(card).toContainText('متصل · 01040353675');
  await expect(card).toContainText('رقم العملاء · بالـ QR');
  await expect(card).toContainText('ربط: QR');
  await expect(card.locator('[data-integ-pause="wa"]')).toHaveCount(0);
  await expect(card.locator('[data-wa-history]')).toHaveCount(0);
  expect(await page.evaluate(() => window.IBCS.data.convs.filter((v) => v.channel === 'wa1').length)).toBe(had);
  // back in «القنوات» in the same visit: the number's card is the bridge's, and Meta's section is gone with it (decision 6 — the
  // page had read Meta's state while the number was on Meta)
  await page.evaluate(() => { location.hash = 'cs-channels'; });
  await expect(P.locator('[data-channel="wa1"]')).toContainText('01040353675');
  await expect(P.locator('[data-chan-disconnect="wa1"]')).toBeVisible();
  await expect(P.locator('[data-chan-settings="wa1"]')).toHaveCount(0);
  await expect(P.locator('[data-wa-setup]')).toHaveCount(0);
  await social(page);
  // «إلغاء الربط» now ends the bridge's session (wa_logout) — Meta's unlink is not asked again (the server would answer not_meta)
  const before = mock.waCloud.calls.filter((x) => x === 'disconnect').length;
  await card.locator('[data-integ-unlink="wa"]').click();
  const q = page.locator('.modal').last();
  await expect(q).toContainText('زي «تسجيل الخروج» من الأجهزة المرتبطة');
  await q.getByRole('button', { name: 'فصل', exact: true }).click();
  await expect.poll(() => mock.wa.logout).toBe('wa1');
  expect(mock.waCloud.calls.filter((x) => x === 'disconnect').length).toBe(before);
});

// 0283 (Safwat 22 Dec — «رقم الواتساب اللي يتضاف اقدر احدد اذا كان تنبيهات او رد الي او الاتنين سوا» ثم «اسم الرقم في الاول و بعدين
// اختار لمين من دروب داون و بعدين اختار الخط … دروب داون باختيار متعدد»): the popup's order and «بيشتغل في إيه؟» as a multi-pick
const jobs = async (page, id, picks) => { await page.locator('#' + id).click(); for (const j of picks) await page.locator('[data-mp-menu="' + id + '"] [data-mp-opt="' + j + '"]').click(); await page.locator('[data-mp-menu="' + id + '"] [data-mp-done]').click(); };

test('0283: a number is added with its job, and «تعديل» changes it — the card says which job it does', async ({ page }) => {
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last();
  // the name first, then «لمين» as a dropdown, then the job as a multi-pick — both jobs are the default
  await expect(f.locator('.field label, .field .flabel')).toContainText(['اسم الرقم', 'الرقم ده لمين؟', 'بيشتغل في إيه؟']);
  await expect(f.locator('#wa-add-uses')).toContainText('التنبيهات، الرد الآلي');
  await expect(f.locator('#aud')).toHaveText(/العملاء/);
  await f.locator('#name').fill('رقم التنبيهات');
  await jobs(page, 'wa-add-uses', ['auto']); // «الرد الآلي» off → alerts only
  await expect(f.locator('#wa-add-uses')).toHaveText('التنبيهات');
  await expect(f).toContainText('ومابيردّش لوحده');
  await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await expect.poll(() => mock.cs.channels.filter((c) => c.id === 'wa4').map((c) => [c.uses, c.name])).toEqual([['alerts', 'رقم التنبيهات']]);
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('تنبيهات بس');
  // «تعديل»: the job becomes the auto-reply's — the kind and the name stay as they are
  await S.locator('[data-wa-edit="wa4"]').click();
  const e = page.locator('.modal').last();
  await expect(e.locator('#wa-uses')).toHaveText('التنبيهات');
  await jobs(page, 'wa-uses', ['auto', 'alerts']); // both on, then «التنبيهات» off → the auto-reply's only
  await expect(e.locator('#wa-uses')).toHaveText('الرد الآلي');
  await e.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_uses').map((w) => [w.id, w.uses])).toEqual([['wa4', 'auto']]);
  await expect(c4).toContainText('رد آلي بس');
});

test('0283: a number with no job at all is refused — in the words of its kind', async ({ page }) => {
  await signIn(page);
  await social(page);
  await page.locator('#pg-settings [data-wa-add]').click();
  const f = page.locator('.modal').last();
  await jobs(page, 'wa-add-uses', ['alerts', 'auto']); // both off
  await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await expect(f).toContainText('اختار شغلانة واحدة على الأقل'); // the customers' number: three jobs (0285)
  await f.locator('#aud').click(); await page.getByRole('option', { name: 'المبتكرين' }).click();
  await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await expect(f).toContainText('اختار التنبيهات أو الرد الآلي أو الاتنين');
  expect(mock.cs.channels.some((c) => c.id === 'wa4')).toBe(false);
});

// 0285 (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md decision 8): «الحملات», a third job of a customers' number
test('0285: «الحملات» on a customers\' number alone — a number of its own for them, or beside the other jobs; turning it to another kind takes them off', async ({ page }) => {
  await signIn(page);
  await social(page);
  const S = page.locator('#pg-settings');
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last();
  await f.locator('#name').fill('رقم الحملات');
  await jobs(page, 'wa-add-uses', ['alerts', 'auto', 'camps']); // the campaigns alone
  await expect(f.locator('#wa-add-uses')).toHaveText('الحملات'); await expect(f).toContainText('للحملات بس');
  await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await expect.poll(() => mock.cs.channels.filter((c) => c.id === 'wa4').map((c) => [c.uses, c.campaigns])).toEqual([['none', true]]);
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]'); await expect(c4).toContainText('حملات بس');
  // beside the alerts: said on the card, with the word about a number of its own
  await S.locator('[data-wa-edit="wa4"]').click(); let e = page.locator('.modal').last(); await expect(e.locator('#wa-uses')).toHaveText('الحملات');
  await jobs(page, 'wa-uses', ['alerts']); await expect(e).toContainText('الأحسن رقم لوحده ليها'); await e.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.op === 'number_jobs').map((w) => [w.id, w.uses, w.campaigns])).toEqual([['wa4', 'none', true], ['wa4', 'alerts', true]]); await expect(c4).toContainText('تنبيهات + حملات');
  // the makers' numbers have no such job, and a number turned to them loses it
  await S.locator('[data-wa-edit="wa4"]').click(); e = page.locator('.modal').last(); await e.locator('#aud').click(); await page.getByRole('option', { name: 'المبتكرين' }).click();
  await e.locator('#wa-uses').click(); await expect(page.locator('[data-mp-menu="wa-uses"] [data-mp-opt]')).toHaveCount(2); await page.locator('[data-mp-menu="wa-uses"] [data-mp-done]').click(); await e.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.cs.channels.filter((c) => c.id === 'wa4').map((c) => [c.audience, c.uses, c.campaigns])).toEqual([['vendors', 'alerts', false]]); await expect(c4).toContainText('تنبيهات بس');
});

// Safwat 22 Dec («في صفحة الواتساب بالاعدادات ببقي مضطر اعمل Refresh عشان اشوف التغيير اللي عملته … لو عملت الغاء ربط بيفضل ظاهرلي متصل … مش
// بيغير اسم whatsapp business … لو ضفت رقم مبيظهرش»; docs/superpowers/plans/2026-12-03-wa-numbers.md decision 9): the page shows the numbers
// as they are now, with no refresh — the other services of the page may be slow, and an unlink by QR is an ask the bridge carries out later
const slow = (page, fn, ms) => page.route('**/functions/v1/' + fn, async (r) => { await new Promise((x) => setTimeout(x, ms)); await r.fallback(); });
const qrNumber = (id, name, number, more) => { const row = mock.cs.channels.find((c) => c.id === id); const next = Object.assign({ kind: 'qr', status: 'connected', number, name, since: '2026-12-20T09:00:00Z' }, more); if (row) Object.assign(row, next); else mock.cs.channels.push({ id, audience: 'customers', cap_per_day: 250, uses: 'both', campaigns: false, last_message_at: null, meta: {}, updated_at: '2026-12-20T09:00:00Z', ...next }); };

test('decision 9: «إلغاء الربط» of a number by QR — «بيتفصل…» at once, then «غير متصل» by itself when the bridge has done it; no refresh', async ({ page }) => {
  qrNumber('wa6', 'العملاء 2', '01000000006');
  let polls = 0;
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' }, wa6: { status: 'connected', phone: '01000000006' } }, calls: [], script: (W) => {
    if (W.logout !== 'wa6') return; polls += 1; // the bridge hears the ask, and a few seconds later the number has left
    if (polls === 3) { W.states.wa6 = { status: 'logged_out' }; Object.assign(mock.cs.channels.find((c) => c.id === 'wa6'), { status: 'disconnected', number: null, since: null }); }
  } };
  await signIn(page); await social(page);
  const card = page.locator('#pg-settings [data-integ="wa:wa6"]');
  await expect(card).toContainText('متصل · 01000000006');
  await card.locator('[data-wa-unlink="wa6"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'فصل', exact: true }).click();
  await expect.poll(() => mock.wa.logout).toBe('wa6');
  // the ask is on its way: the card says so, and offers neither «ربط» (it would answer «اتربط» — the session is still there) nor a second unlink
  await expect(card).toContainText('بيتفصل');
  await expect(card.locator('[data-wa-unlink], [data-wa-link]')).toHaveCount(0);
  await expect(card.locator('[data-wa-edit="wa6"]')).toBeVisible();
  // done: not linked, «ربط» again, and the page says it — nothing was pressed
  await expect(card.locator('[data-wa-link="wa6"]')).toBeVisible({ timeout: 20000 });
  await expect(card).toContainText('غير متصل'); await expect(card).not.toContainText('01000000006');
  await expect(page.locator('.toast.show')).toContainText('اتفصل العملاء 2');
  const asked = mock.wa.calls.filter((x) => x === 'wa_status').length;
  await page.waitForTimeout(4000); // it stops asking once the number has left
  expect(mock.wa.calls.filter((x) => x === 'wa_status').length).toBe(asked);
});

test('decision 9: an unlink the bridge never carries out — the card goes back to «متصل» and says why', async ({ page }) => {
  await page.addInitScript(() => { window.IB_WA_OUT_MS = 5000; }); // two minutes on live
  qrNumber('wa6', 'العملاء 2', '01000000006');
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' }, wa6: { status: 'connected', phone: '01000000006' } }, calls: [], script: null };
  await signIn(page); await social(page);
  const card = page.locator('#pg-settings [data-integ="wa:wa6"]');
  await card.locator('[data-wa-unlink="wa6"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'فصل', exact: true }).click();
  await expect(card).toContainText('بيتفصل');
  await expect(card.locator('[data-wa-unlink="wa6"]')).toBeVisible({ timeout: 20000 });
  await expect(card).toContainText('متصل · 01000000006');
  await expect(page.locator('.toast.show')).toContainText('لسه ماتفصلش');
});

test('decision 9: the first card carries the number\'s own name — an edit shows at once, everywhere on the page', async ({ page }) => {
  qrNumber('wa1', 'واتساب 1 · العملاء', '01040353675');
  mock.wa = { states: { wa1: { status: 'connected', phone: '01040353675' }, wa2: { status: 'offline' } }, calls: [], script: null };
  await signIn(page); await social(page);
  const S = page.locator('#pg-settings'); const card = S.locator('[data-integ="wa"]');
  await expect(card.locator('b').first()).toHaveText('واتساب 1 · العملاء');
  await expect(card).toContainText('رقم العملاء · بالـ QR · تنبيهات + رد آلي'); // the words every number has
  await expect(card).toContainText('متصل · 01040353675');
  await expect(S).not.toContainText('WhatsApp Business');
  await card.locator('[data-wa-edit="wa1"]').click();
  const f = page.locator('.modal').last();
  await f.locator('#name').fill('خدمة العملاء'); await f.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(card.locator('b').first()).toHaveText('خدمة العملاء', { timeout: 2000 });
  await expect(S.locator('.cards').first()).toContainText('خدمة العملاء'); // «منصات متصلة» names it too
  // the unlink popup and the pages after it use the same name
  await card.locator('[data-integ-unlink="wa"]').click();
  await expect(page.locator('.modal').last()).toContainText('فصل خدمة العملاء؟');
});

test('decision 9: a number added, renamed and removed shows at once — even while the page\'s other services are still answering', async ({ page }) => {
  await slow(page, 'mkt-ads', 9000); await slow(page, 'ai-images', 9000); // the page waited for the slowest of seven, and dropped a read asked for meanwhile
  await signIn(page); await social(page);
  const S = page.locator('#pg-settings');
  // the numbers are the page's own data: there before the services answer
  await expect(S.locator('[data-integ="wa:wa2"]')).toBeVisible({ timeout: 3000 });
  await expect(S.locator('[data-integ="wa"]')).toBeVisible();
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last();
  await f.locator('#name').fill('العملاء 2'); await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('العملاء 2', { timeout: 3000 });
  await page.locator('.modal').last().getByRole('button', { name: 'إلغاء' }).click();
  await c4.locator('[data-wa-edit="wa4"]').click();
  await page.locator('.modal').last().locator('#name').fill('عروض'); await page.locator('.modal').last().getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(c4.locator('b').first()).toHaveText('عروض', { timeout: 3000 });
  await c4.locator('[data-wa-remove="wa4"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'حذف الرقم' }).click();
  await expect(c4).toHaveCount(0, { timeout: 3000 });
  // the slow answers land after it all, and bring nothing old back
  await expect(S.locator('[data-itabs] [role=tab]').first()).toHaveText(/\d/, { timeout: 15000 }); // the other tabs count once the services answered
  await expect(c4).toHaveCount(0); await expect(S.locator('[data-integ="wa:wa2"]')).toBeVisible();
});

test('decision 9: after the QR is scanned the card says «متصل» by itself, and «+ رقم واتساب» asks the way of linking like «ربط» does', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } });
  let polls = 0; const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>';
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'offline' } }, calls: [], script: (W) => {
    const row = mock.cs.channels.find((c) => c.id === 'wa4'); if (!row || row.kind !== 'qr') return; polls += 1;
    if (polls === 1) W.states.wa4 = { status: 'qr', qr_svg: svg };
    if (polls >= 3) { W.states.wa4 = { status: 'connected', phone: '01000000004' }; row.status = 'connected'; row.number = '01000000004'; }
  } };
  await signIn(page); await social(page);
  const S = page.locator('#pg-settings');
  await S.locator('[data-wa-add]').click();
  const f = page.locator('.modal').last(); await f.locator('#name').fill('العملاء 2'); await f.getByRole('button', { name: 'إضافة الرقم' }).click();
  await page.locator('.modal').last().getByRole('button', { name: 'ربط دلوقتي' }).click();
  const how = page.locator('.modal').last();
  await expect(how).toContainText('هتربطه إزاي؟');
  await how.getByText('بالـ QR', { exact: true }).click(); await how.getByRole('button', { name: 'كمّل' }).click();
  await expect(page.locator('[data-wa-qr="wa4"] img.wa-qr-img')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.toast.show')).toContainText('اتربط', { timeout: 15000 });
  const c4 = S.locator('[data-integ="wa:wa4"]');
  await expect(c4).toContainText('متصل · 01000000004', { timeout: 3000 });
  await expect(c4.locator('[data-wa-unlink="wa4"]')).toBeVisible();
});

test('decision 9: «خدمة العملاء › القنوات» follows the same way — «فصل الرقم» says «بيتفصل…» and then «غير متصلة»', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } });
  qrNumber('wa2', 'واتساب 2 · المبتكرين', '01000000002');
  let polls = 0;
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'connected', phone: '01000000002' } }, calls: [], script: (W) => {
    if (W.logout !== 'wa2') return; polls += 1;
    if (polls === 2) { W.states.wa2 = { status: 'logged_out' }; Object.assign(mock.cs.channels.find((c) => c.id === 'wa2'), { status: 'disconnected', number: null, since: null }); }
  } };
  await signIn(page);
  await page.evaluate(() => { location.hash = 'cs-channels'; });
  const card = page.locator('#pg-cs [data-channel="wa2"]');
  await expect(card).toContainText('متصلة');
  await card.locator('[data-chan-disconnect="wa2"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'فصل', exact: true }).click();
  await expect(card).toContainText('بيتفصل');
  await expect(card.locator('[data-chan-disconnect="wa2"]')).toHaveCount(0);
  await expect(card).toContainText('غير متصلة', { timeout: 20000 });
  await expect(card.locator('[data-chan-connect="wa2"]')).toBeVisible();
});

test('decision 9: on a phone the page redraws itself and «واتساب» stays the tab in view; the new number\'s card is there', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page); await social(page);
  const S = page.locator('#pg-settings'); const on = S.locator('[data-itabs] [role=tab][aria-selected="true"]');
  const inView = () => on.evaluate((a) => { const l = a.closest('.tabs').getBoundingClientRect(); const r = a.getBoundingClientRect(); return r.left >= l.left - 1 && r.right <= l.right + 1; });
  await expect(on).toHaveText(/واتساب/); await expect.poll(inView).toBe(true);
  const id = await page.evaluate(async () => (await window.IBCS.waNumberAdd({ audience: 'customers', name: 'العملاء 2' })).id); // the page hears of it
  await expect(S.locator('[data-integ="wa:' + id + '"]')).toContainText('العملاء 2'); await expect(on).toHaveText('واتساب · 3'); expect(await inView()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('decision 9: «إيقاف مؤقت» then «كمّل» on a Meta number — it is «متصل» again by itself (the server called it not linked while it was paused)', async ({ page }) => {
  qrNumber('wa4', 'العملاء 2', '+20 10 00000004', { kind: 'meta', meta: { waba_id: '1', phone_id: '70000004' } });
  await signIn(page); await social(page);
  const S = page.locator('#pg-settings'); const card = S.locator('[data-integ="wa:wa4"]');
  await expect(card).toContainText('متصل · +20 10 00000004');
  await card.locator('[data-integ-pause="wa:wa4"]').click();
  await page.locator('.modal').last().getByRole('button', { name: 'إيقاف', exact: true }).click();
  await expect(card).toContainText('موقوف مؤقتًا'); await expect(card.locator('.tg-orange')).toHaveText('موقوف مؤقتًا');
  await S.locator('[data-integ-refresh]').click(); await expect(card).toContainText('موقوف لحد');
  await card.locator('[data-integ-resume="wa:wa4"]').click();
  await expect(card).toContainText('متصل · +20 10 00000004');
  await expect(card.locator('[data-wa-unlink="wa4"]')).toBeVisible();
});
