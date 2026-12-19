import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The customer-service page (phase 6, block 20 from the v2 prototype on IBCS / 0034): the inbox (list, chat, note, status, close with
// an outcome), the customers (from the orders + a lead; the profile), the segments (two-step creation), the campaigns (a draft), the
// channels (all disconnected), the performance, the reports tab and the bell group «رسايل». Mock only: the cases assert the mock's
// seed and the writes it recorded (mock.csWrites).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, id, hash = '#cs-inbox') {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  await page.evaluate((h) => { location.hash = h; }, hash);
  await expect(page.locator('#pg-cs')).toBeVisible();
}
const pg = (page) => page.locator('#pg-cs');
// owner batch 2 decision 12: the channels link, unlink and pause from «الإعدادات › الربط بالمنصات» — «القنوات» shows their state
async function fromSettings(page, attr, id) {
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: /^wa/.test(id) ? 'واتساب' : 'وسائل السوشيال ميديا' }).click();
  await page.locator('#pg-settings [' + attr + '="' + id + '"]').click();
}
const go = async (page, tab) => { await page.evaluate((t) => { location.hash = 'cs-' + t; }, tab); await expect(pg(page).locator('.cs-tab-' + tab)).toBeVisible(); };

test('inbox: the seeded conversation (customer, assignee, status tag, messages), a note, a status change, close with an outcome + mood + rating', async ({ page }) => {
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-list .cv')).toHaveCount(2); // the WhatsApp one (waiting, first) and the Messenger one (6.2, waiting for the customer)
  await expect(P.locator('.cs-list .cv .nm').first()).toHaveText('سلوى زيتوني');
  await expect(P.locator('.cs-list .cv').first()).toContainText('سارة أحمد');
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  await expect(P.locator('.cs-msgs .bub')).toHaveCount(2);
  await expect(P.locator('.cs-msgs .bub.b-in')).toContainText('181668');
  await expect(P.locator('.cs-msgs .bub.b-note')).toContainText('ملاحظة داخلية');
  await expect(P.locator('.cs-chat > .cs-bar')).toContainText('مستنية ردنا من'); // the SLA bar (18 minutes waiting)
  await expect(P.locator('.cs-panel')).toContainText('01200007052'); // the admin reads the phone
  await expect(P.locator('.cs-panel .ord')).toContainText('181668');
  await expect(P.locator('[data-chan-off]')).toBeVisible(); // no channel is connected: the reply is blocked, the note works
  await expect(P.locator('[data-cmp-send]')).toBeDisabled();
  await P.locator('.cmp-tab.note').click();
  await P.locator('#cs-ta').fill('اتصلت بالمبتكر');
  await P.locator('[data-cmp-send]').click();
  await expect(P.locator('.cs-msgs .bub.b-note')).toHaveCount(2);
  expect(mock.csWrites.filter((w) => w.table === 'cs_messages').map((w) => w.kind)).toEqual(['note']);
  // the conversation's status tag (a tag on the customer) from the card
  await P.locator('.cs-list .cv [data-status-pick]').first().click();
  await page.getByRole('option', { name: 'مستعجل' }).click();
  await expect(P.locator('.cs-ch [data-head-status]')).toContainText('مستعجل');
  expect(mock.cs.customers.find((c) => c.name === 'سلوى زيتوني').tags).toEqual(['مستعجل']);
  // close: outcome required, the mood and a rating ride along
  await P.locator('[data-close-chat]').click();
  const dlg = page.locator('.modal');
  await dlg.getByRole('button', { name: 'إنهاء المحادثة' }).click();
  await expect(dlg).toContainText('اختار نتيجة المحادثة');
  await dlg.getByRole('radio', { name: 'تم حل المشكلة' }).click();
  await dlg.locator('[data-cc-mood-v="سعيد"]').click();
  await dlg.locator('#cc-sat [data-star="5"]').click();
  await dlg.locator('#cc-manners [data-star="4"]').click();
  await dlg.getByRole('button', { name: 'إنهاء المحادثة' }).click();
  await expect(P.locator('.cs-ch')).toContainText('إعادة فتح');
  await expect(P.locator('.cs-msgs .evt').last()).toContainText('النتيجة: «تم حل المشكلة»');
  const conv = mock.cs.conversations[0]; expect(conv.status).toBe('اتحلت'); expect(conv.outcome).toBe('تم حل المشكلة');
  expect(mock.cs.customers.find((c) => c.name === 'سلوى زيتوني').mood).toBe('سعيد');
  expect(mock.cs.teamRatings.map((r) => [r.sat, r.manners])).toEqual([[5, 4]]);
  await expect(P.locator('.cs-panel')).toContainText('جيد'); // 1 Dec [#4]: the saved «سعيد» shows as «جيد»
});

test('customers: the list from the orders + the manual lead, KPIs, a new lead, the profile drawer with notes', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-customers');
  const P = pg(page);
  await expect(P.locator('.cs-cust tbody tr')).toHaveCount(5); // 4 phones in the seeded orders + the lead
  await expect(P.locator('.cs-cust')).toContainText('سلوى زيتوني');
  await expect(P.locator('.cs-cust')).toContainText('يوسف حامد');
  await expect(P.locator('.cards').first()).toContainText('5');
  // a lead by hand
  await P.getByRole('button', { name: 'إضافة عميل' }).click();
  const f = page.locator('.modal');
  await expect(f.locator('#name')).toBeFocused(); // the form focuses its first field a tick after it opens: typing before it lands the phone in the name (CI, 5 Nov)
  await f.locator('#name').fill('رحاب محمود'); await f.locator('#phone').fill('0101 112 2233'); await f.locator('#city').fill('القاهرة');
  await f.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(P.locator('.cs-cust tbody tr')).toHaveCount(6);
  expect(mock.csWrites.find((w) => w.table === 'cs_customers' && w.op === 'insert')).toMatchObject({ name: 'رحاب محمود', city: 'القاهرة', created_from: 'manual' });
  expect(JSON.stringify(mock.csWrites)).not.toContain('01011122233');
  // search then the profile
  await P.getByRole('button', { name: 'بحث في عملاء إبتكر' }).click(); // the owner 12 Nov: «بحث» opens the page's search in a row under the header
  await P.locator('#cust-q').fill('سلوى');
  await expect(P.locator('.cs-cust tbody tr')).toHaveCount(1);
  await P.locator('.cs-cust .who-cell').first().click();
  const d = page.locator('.drawer');
  await expect(d).toContainText('سلوى زيتوني');
  await expect(d).toContainText('بتحب التغليف كهدية'); // the seeded note
  await d.getByRole('button', { name: '+ ملاحظة' }).click();
  await page.locator('.modal #t').fill('عميلة مهمة');
  await page.locator('.modal').getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(d).toContainText('عميلة مهمة');
  expect(mock.cs.notes.length).toBe(2);
  await d.getByRole('tab', { name: /الأوردرات/ }).click();
  await expect(d).toContainText('181668');
});

test('segments: a two-step segment (rules → matching customers) is saved; its customers table; delete', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-segments');
  const P = pg(page);
  await expect(P).toContainText('VIP راضيين');
  await P.locator('[data-seg-new]').click();
  const f = page.locator('.modal');
  await f.locator('#name').fill('اشتروا مرة');
  // Safwat 1 Dec (dec1-requests 4.2): a segment's conditions are the customers' shared filters; Safwat 2 Dec (his drawing of the
  // customers): eleven of them — «عدد الأوردرات» typed «أكبر من» / «أصغر من»
  for (const name of ['القنوات', 'تقييم العميل', 'الحالة', 'إجمالي الشراء', 'عدد الأوردرات', 'التقييم', 'تقييم الفريق', 'آخر أوردر', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد'])
    await expect(f.locator('[data-sg-filters]').getByText(name, { exact: true }).first()).toBeVisible();
  await expect(f.locator('[data-sg-last]')).toHaveCount(0); // «تاريخ آخر أوردر» is one of the shared conditions now
  await f.locator('#sg-orders-gt').fill('0'); await f.locator('#sg-orders-lt').fill('2');
  await expect(f.locator('#sg-count')).toContainText('هيطلع');
  await f.getByRole('button', { name: 'التالي — العملاء' }).click();
  await expect(f.locator('[data-seg-step2]')).toBeVisible();
  const picked = await f.locator('[data-sg-picked]').getAttribute('data-sg-picked');
  expect(Number(picked)).toBeGreaterThan(0);
  await f.getByRole('button', { name: /أنشئ الشريحة/ }).click();
  await expect(P).toContainText('اشتروا مرة');
  const seg = mock.cs.segments.find((g) => g.name === 'اشتروا مرة');
  expect(seg).toMatchObject({ filters: { orders: ['gt:0', 'lt:2'] }, min_orders: null, remove_ids: [] });
  await expect(P.locator('[data-seg-back]')).toBeVisible(); // opened on the new segment
  await expect(P.locator('table tbody tr').first()).toBeVisible();
  await P.locator('[data-seg-back]').click();
  await expect(P.locator('table tbody tr')).toHaveCount(2);
});

test('6.3 hidden (decision 24): without settings «cs».live the last wizard step\'s «جدولة الحملة» and WhatsApp\'s «ربط» carry soon and stay disabled', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-campaigns');
  const P = pg(page);
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await P.locator('#wz-name').fill('حملة مخفية');
  await page.evaluate(() => { const S = window.IBPages.all().cs.api.state; S.wiz.src = 'filters'; S.wiz.picked = window.IBCS.data.customers.filter((c) => c.name === 'هدير عميل').map((c) => c.id); S.wiz.pickDesc = 'اختيار يدوي'; window.IBPages.render('cs'); });
  await P.locator('[data-wz-next]').click(); await P.locator('[data-wz-pick-template]').click(); await page.locator('.modal [data-tpl-pick] [data-tpl]').first().click(); await P.locator('[data-wz-next]').click(); await P.locator('[data-wz-next]').click(); // phase 13 T1: wa1 on Meta → a Meta template
  await expect(P.locator('[data-wz-next][data-soon]')).toBeDisabled();
  await expect(P.locator('[data-wz-next] .soon')).toHaveText('soon');
  await P.getByRole('tab', { name: 'القنوات' }).click();
  await expect(P.locator('[data-chan-connect="wa2"][data-soon]')).toBeDisabled();
  await expect(P.locator('[data-chan-settings="wa1"]')).toBeVisible(); // decision 26: WhatsApp 1 is on Meta, not the hidden QR — linked from the settings
  await expect(P.locator('[data-chan-settings="messenger"]')).toBeVisible();
});

test('6.4 (decisions 21–22, live): «ربط» واتساب 2 shows the bridge\'s QR to the admin, closes once the number is linked', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: true } } });
  let polls = 0;
  mock.wa = { states: { wa1: { status: 'offline' }, wa2: { status: 'qr', qr_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1H0z"/></svg>' } }, calls: [], script: (W) => { polls += 1; if (polls >= 3) { W.states.wa2 = { status: 'connected', phone: '01000000002' }; mock.cs.channels.find((c) => c.id === 'wa2').status = 'connected'; } } };
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  await P.locator('[data-chan-connect="wa2"]').click();
  await expect(page.locator('.modal [data-wa-qr="wa2"] img.wa-qr-img')).toBeVisible();
  await expect(page.locator('.modal [data-wa-qr="wa2"]')).toContainText('الأجهزة المرتبطة');
  await expect(page.locator('.modal')).toHaveCount(0, { timeout: 15000 }); // linked → the window closes by itself
  expect(mock.wa.calls.filter((x) => x === 'wa_status').length).toBeGreaterThanOrEqual(3);
});

test('campaigns: the wizard saves a draft, then a scheduled campaign with a segment made from the picked customers', async ({ page }) => {
  mock.settings.push({ section: 'cs', data: { live: { wa: false, campaigns: true } } }); // decision 24: the sending is open in this test
  await signIn(page, ADMIN, '#cs-campaigns');
  const P = pg(page);
  await expect(P).toContainText('عرض العملاء المتكررين — أكتوبر');
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await P.locator('#wz-name').fill('الجمعة البيضاء');
  // the picked customers (two without an open complaint or a late order) — the wizard keeps them as a segment of its own
  await page.evaluate(() => { const S = window.IBPages.all().cs.api.state; S.wiz.src = 'filters'; S.wiz.picked = window.IBCS.data.customers.filter((c) => ['هدير عميل', 'أوردر قديم'].includes(c.name)).map((c) => c.id); S.wiz.pickDesc = 'اختيار يدوي'; window.IBPages.render('cs'); });
  await P.locator('[data-wz-next]').click();
  await expect(P.locator('#wz-text')).toBeVisible();
  await expect(P.locator('#wz-text')).toBeDisabled(); // phase 13 T1: wa1 on Meta — the text is the approved template's
  await P.locator('[data-wz-pick-template]').click(); await page.locator('.modal [data-tpl-pick] [data-tpl]').first().click();
  await P.locator('[data-wz-next]').click();
  await P.locator('[data-wz-next]').click(); // schedule step with defaults (3 days ahead, 7 pm)
  await P.getByRole('checkbox', { name: /راجعت النص/ }).click();
  await P.locator('[data-wz-next]').click();
  await page.locator('.modal').getByRole('button', { name: 'تأكيد وجدولة' }).click();
  await expect(P.locator('.stepper')).toHaveCount(0); // back to the list once saved
  await expect(P.locator('.who-cell', { hasText: 'الجمعة البيضاء' })).toBeVisible();
  const k = mock.cs.campaigns.find((x) => x.name === 'الجمعة البيضاء');
  expect(k).toMatchObject({ status: 'مجدولة', channel: 'wa1', body: mock.cs.templates[0].body, template_id: mock.cs.templates[0].id });
  expect(k.scheduled_at).toMatch(/^\d{4}-/);
  const made = mock.cs.segments.find((g) => g.name === 'الجمعة البيضاء'); expect(made).toBeTruthy(); expect(made.add_ids.length).toBe(2); expect(k.segment_id).toBe(made.id); expect(k.size).toBe(2);
  // decision 23: the audience frozen on the server (cs_campaign_schedule) — one queued recipient per picked customer
  expect(mock.csWrites.some((w) => w.op === 'schedule' && w.id === k.id && w.size === 2)).toBe(true);
  expect(mock.cs.recipients.filter((r) => r.campaign_id === k.id && r.status === 'queued').length).toBe(2);
  // a draft from the header action
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await P.locator('#wz-name').fill('مسودة تجريبية');
  await P.locator('[data-wz-draft]').click();
  await expect(P.locator('.stepper')).toHaveCount(0);
  await expect(P.locator('.who-cell', { hasText: 'مسودة تجريبية' })).toBeVisible();
  expect(mock.cs.campaigns.find((x) => x.name === 'مسودة تجريبية').status).toBe('مسودة');
});

test('channels (all disconnected; WhatsApp waits for the last stage; the admin sees the Meta setup rows), performance from the loaded conversations, reports tab, the bell group «رسايل»', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  await expect(P.locator('[data-channel]')).toHaveCount(5); // the orders' number (0180) is gone — 0215
  await expect(P.locator('[data-channel="wa1"]')).toContainText('غير متصلة');
  await expect(P.locator('[data-chan-connect="wa2"]')).toContainText('soon'); // decision 24: WhatsApp 2 (QR) hidden until the owner opens it
  await expect(P.locator('[data-chan-settings="wa1"]')).toHaveText('الربط من الإعدادات'); // decision 26: WhatsApp 1 links through Meta — from the settings (batch 2 decision 12)
  await expect(P.locator('[data-wa-setup]')).toContainText('META_WA_CONFIG_ID موجود ✓');
  await expect(P.locator('[data-wa-setup]')).toContainText('https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-whatsapp');
  await expect(P.locator('[data-meta-setup]')).toContainText('الأسرار موجودة ✓');
  await expect(P.locator('[data-meta-setup]')).toContainText('https://fsynculhaupcktzkfkdd.supabase.co/functions/v1/cs-channel');
  expect(mock.metaCalls.map((c) => c.action)).toEqual(['status']);
  await P.locator('[data-cs-settings]').click();
  await page.locator('.modal #slaWarn').fill('8'); await page.locator('.modal #slaLate').fill('12');
  await page.locator('.modal').getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(P).toContainText('12 دقيقة');
  expect(mock.settings.find((s) => s.section === 'cs').data).toMatchObject({ sla_warn: 8, sla_late: 12 });
  await page.evaluate(() => { location.hash = 'cs-performance'; }); // decision 63: «الأداء» is gone — its old link opens «نظرة عامة», where the performance now lives
  await expect(P.locator('.cs-tab-overview')).toBeVisible();
  await expect(P).toContainText('أداء الفريق');
  await expect(P.locator('.cs-tab-overview table').last()).toContainText('سارة أحمد');
  await expect(page.locator('#pg-cs [role=tab]')).toHaveText(['نظرة عامة', 'الرسايل', 'العملاء', 'شرايح العملاء', 'الحملات', 'القنوات', 'التقارير']);
  await expect(P.locator('.kpi[aria-label="رسايل واردة"]')).toBeVisible();
  await expect(P).toContainText('المحادثات حسب الحالة');
  await expect(P).toContainText('الترافيك حسب القناة');
  await expect(P.locator('[data-cs-days] .bar-row, [data-cs-days] > *')).toHaveCount(14);
  await go(page, 'reports');
  await expect(P.locator('.cs-tab-reports')).toContainText('فترة التقارير');
  // the bell: the waiting conversation under «رسايل»
  await page.getByRole('button', { name: 'الإشعارات' }).first().click();
  const bell = page.getByRole('dialog', { name: 'الإشعارات' });
  await bell.locator('.ntf-nav-item', { has: page.locator('.lbl', { hasText: /^رسايل$/ }) }).click();
  await expect(bell.locator('.ntf-item', { hasText: 'سلوى زيتوني' }).first()).toBeVisible();
  await expect(bell).toContainText('مستنية ردنا من');
  await expect(bell.getByRole('tab', { name: /متأخرة عن الرد/ })).toBeVisible(); // 18 minutes waiting: under «متأخرة» (the tabs do not overlap)
});

test('ops (reply without manage) sees the page without add / segment / campaign buttons; accounts (cs.view N) is told so', async ({ page }) => {
  await signIn(page, OPS, '#cs-customers');
  const P = pg(page);
  await expect(P.locator('.cs-cust tbody tr')).toHaveCount(5);
  await expect(P.getByRole('button', { name: 'إضافة عميل' })).toHaveCount(0);
  await go(page, 'segments');
  await expect(P.locator('[data-seg-new]')).toHaveCount(0);
  await go(page, 'campaigns');
  await expect(P.getByRole('button', { name: 'حملة جديدة' })).toHaveCount(0);
  await go(page, 'inbox');
  await expect(P.locator('[data-close-chat]')).toBeEnabled();
  // 29 Nov: on the comments the ✓ and «رد جماعي» (cs.reply F), never «مسح» (cs.manage F)
  await P.getByRole('tab', { name: /^التعليقات/ }).click();
  await P.locator('.cs-items .cv [data-bulk-box]').first().click();
  await expect(P.locator('[data-bulk="cs-comments"] [data-bulk-act="reply"]')).toHaveCount(1);
  await expect(P.locator('[data-bulk="cs-comments"] [data-bulk-act="delete"]')).toHaveCount(0);
});

test('accounts: cs.view = N — no «خدمة العملاء» in the menu, and its link lands on the dashboard (owner batch 14 Nov decision 15)', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', ACCOUNTS); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="cs"]')).toBeHidden();
  await page.evaluate(() => { location.hash = 'cs-inbox'; });
  await expect(page.locator('.toast.show')).toContainText('مش متاحة لدورك');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#dashboard');
  await expect(pg(page)).toBeHidden();
});

test('6.2 — the admin links the Facebook page from «القنوات» (the dialog leaves the app, Meta comes back to meta-callback.html): Messenger + Instagram connected; a Messenger reply goes through the channel, a refused one is marked failed; comments: public reply, private reply, hide; disconnect; a spent state', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  // Facebook's dialog (mocked) sends the browser straight back with a code
  await page.route('https://www.facebook.com/**', (route) => { const u = new URL(route.request().url()); route.fulfill({ status: 302, headers: { location: 'http://localhost:4173/meta-callback.html?code=AQD-code-mock-1234&state=' + u.searchParams.get('state') } }); });
  await fromSettings(page, 'data-integ-connect', 'messenger');
  await expect(page).toHaveURL(/meta-callback\.html$/);
  await expect(page.locator('#cb-title')).toHaveText('اتربطت صفحة Ibtekr Club ✓');
  await expect(page.locator('#cb-text')).toContainText('@ibtekr.club');
  expect(mock.oauthStates.map((s) => [s.kind, s.used])).toEqual([['meta', true]]);
  expect(mock.meta.linked).toBe(true);
  expect(mock.cs.channels.find((c) => c.id === 'messenger')).toMatchObject({ status: 'connected', number: 'Ibtekr Club', meta: { page_id: '111', ig_username: 'ibtekr.club' } });
  expect(mock.cs.channels.find((c) => c.id === 'instagram')).toMatchObject({ status: 'connected', number: '@ibtekr.club' });
  expect(mock.metaCalls.map((c) => c.action).filter((a) => a !== 'status')).toEqual(['connect_start', 'connect_callback']);
  await page.locator('#cb-back').click();
  await expect(page).toHaveURL(/#settings-integrations$/); // batch 2 decision 12: the callback returns to the settings
  await go(page, 'channels');
  await expect(P.locator('[data-channel="messenger"]')).toContainText('متصلة');
  await expect(P.locator('[data-channel="messenger"]')).toContainText('Ibtekr Club');
  await expect(P.locator('[data-channel="instagram"]')).toContainText('@ibtekr.club');
  await expect(P.locator('[data-meta-setup]')).toContainText('Ibtekr Club · @ibtekr.club');
  await expect(P.locator('[data-chan-settings="messenger"]')).toBeVisible();
  // the Messenger thread (second in the list: waiting for the customer): the composer is live, the reply goes through the channel
  await go(page, 'inbox');
  await P.locator('.cs-list .cv').nth(1).click();
  await expect(P.locator('.cs-ch .sub-t')).toContainText('ماسنجر');
  await expect(P.locator('[data-chan-off]')).toHaveCount(0);
  await expect(P.locator('[data-cmp-send]')).toBeEnabled();
  await P.locator('#cs-ta').fill('المقاس 60×90 متاح وبيتشحن خلال 5 أيام');
  await P.locator('[data-cmp-send]').click();
  await expect(P.locator('.cs-msgs .bub.b-out').last()).toContainText('✓ اتبعتت');
  expect(mock.cs.messages.at(-1)).toMatchObject({ kind: 'out', delivery: 'sent', external_id: /^m_mock_/ });
  expect(mock.metaCalls.at(-1)).toMatchObject({ action: 'send', body: { message_id: mock.cs.messages.at(-1).id } });
  // a refusal (outside the 24-hour window on Meta's side): the row stays, marked failed, and the member is told
  await P.locator('#cs-ta').fill('ارفض الرسالة دي');
  await P.locator('[data-cmp-send]').click();
  await expect(page.locator('.toast.show')).toContainText('Meta رفضتها');
  await expect(P.locator('.cs-msgs .bub.b-out').last()).toContainText('فشل الإرسال');
  expect(mock.cs.messages.at(-1)).toMatchObject({ kind: 'out', delivery: 'failed', meta: { error: 'graph_10:2018278' } });
  // the comments segment: a public reply through the composer, a private reply, hiding the comment
  await P.getByRole('tab', { name: /^التعليقات/ }).click(); // «التعليقات 1» (the count rides along)
  await expect(P.locator('.cs-ch .who b')).toHaveText('Noha H');
  await expect(P.locator('.cs-msgs .bub.b-in')).toContainText('السعر كام؟');
  // decision 19: the post the comment is on — a card over the chat (caption + «افتح البوست ↗» to the post) and a line in the list
  await expect(P.locator('.cs-post')).toContainText('مراية خشب دهبي');
  await expect(P.locator('.cs-post')).toContainText('بوست صور · فيسبوك');
  await expect(P.locator('[data-post-link]')).toHaveAttribute('href', 'https://www.facebook.com/ibtekr/posts/1');
  await expect(P.locator('[data-post-link]')).toHaveAttribute('target', '_blank');
  await expect(P.locator('.cv [data-post-line]').first()).toContainText('على: مراية خشب دهبي');
  // decision 20: the «البوست» filter — the posts with their open count; one post = its conversations only; back to all
  await expect(P.locator('.cs-items .cv')).toHaveCount(2);
  await P.locator('[data-post-filter]').click();
  await expect(page.locator('.post-menu [data-post-opt]')).toHaveCount(2);
  await page.locator('.post-menu [data-post-opt="111_p2"]').click();
  await expect(P.locator('.cs-items .cv')).toHaveCount(1);
  await expect(P.locator('.cs-items .cv .nm')).toHaveText('Ali S');
  await expect(P.locator('[data-post-filter]')).toContainText('البوست: ترابيزة قهوة رخام');
  await P.locator('[data-post-filter]').click();
  await page.locator('.post-menu .opt').first().click();
  await expect(P.locator('.cs-items .cv')).toHaveCount(2);
  await P.locator('.cs-items .cv', { hasText: 'Noha H' }).click();
  await P.locator('#cs-ta').fill('950 جنيه والشحن مجاني');
  await P.locator('[data-cmp-send]').click();
  await expect(P.locator('.cs-msgs .bub.b-out').last()).toContainText('✓ اتبعتت');
  expect(mock.metaCalls.at(-1).action).toBe('send');
  await P.locator('[data-comment-private]').click();
  await page.locator('.modal #cs-private-ta').fill('بعتنالك الكتالوج كامل هنا');
  await page.locator('.modal [data-private-send]').click();
  await expect(page.locator('.toast.show')).toContainText('اتبعت الرد الخاص');
  expect(mock.cs.messages.at(-1)).toMatchObject({ kind: 'out', delivery: 'sent', meta: { private: true } });
  expect(mock.metaCalls.at(-1).action).toBe('comment_private');
  await P.locator('[data-comment-hide]').click();
  await page.getByRole('button', { name: 'إخفاء', exact: true }).last().click();
  await expect(P.locator('.cs-msgs .evt').last()).toContainText('اتخفى');
  expect(mock.cs.messages.at(-1)).toMatchObject({ kind: 'event', meta: { hidden: '111_c1' } });
  await expect.poll(() => mock.activityRows.filter((x) => x.action.startsWith('cs.channel.')).map((x) => x.action)).toEqual(['cs.channel.link', 'cs.channel.connect', 'cs.channel.send', 'cs.channel.failed', 'cs.channel.send', 'cs.channel.private', 'cs.channel.hide', 'cs.channel.hide']); // the member's link start, the server's connect, then the sends / hide (server + adapter)
  expect(JSON.stringify(mock.activityRows)).not.toContain('950 جنيه');
  // disconnect: both channels back, the secret gone on the server
  await fromSettings(page, 'data-integ-unlink', 'messenger');
  await page.getByRole('button', { name: 'إلغاء الربط', exact: true }).last().click();
  await expect.poll(() => mock.meta.linked).toBe(false);
  await go(page, 'channels');
  await expect(P.locator('[data-channel="messenger"]')).toContainText('غير متصلة');
  await expect(P.locator('[data-channel="instagram"]')).toContainText('غير متصلة');
  expect(mock.meta.linked).toBe(false);
  // a spent state on the callback page says so
  await page.goto('/meta-callback.html?code=AQD-code-mock-1234&state=' + mock.oauthStates[0].state);
  await expect(page.locator('#cb-text')).toContainText('انتهت صلاحية الربط');
});

test('6.2 — several pages on the account: the callback page lists them and the pick links the chosen one', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  mock.meta.pages.push({ id: '222', name: 'Side page', ig: null });
  await page.route('https://www.facebook.com/**', (route) => { const u = new URL(route.request().url()); route.fulfill({ status: 302, headers: { location: 'http://localhost:4173/meta-callback.html?code=AQD-code-mock-1234&state=' + u.searchParams.get('state') } }); });
  await fromSettings(page, 'data-integ-connect', 'instagram');
  await expect(page.locator('#cb-title')).toHaveText('اختار الصفحة');
  await expect(page.locator('[data-pick-page]')).toHaveCount(2);
  await page.locator('[data-pick-page="111"]').click();
  await expect(page.locator('#cb-title')).toHaveText('اتربطت صفحة Ibtekr Club ✓');
  expect(mock.meta.page.id).toBe('111');
  expect(mock.metaCalls.map((c) => c.action).filter((a) => a !== 'status')).toEqual(['connect_start', 'connect_callback', 'connect_pick']);
});

// Safwat 29 Nov («ارسال الرسايل من السيستم للعميل بطئ جدا و … لما ادوس enter او ارسال الرسالة اللي مكتوبة تتبعت و تتمسح من box الكتابة»,
// then «مش عايز يظهرلي اي loading … الرسالة تظهر في الشات و التحميل يبقي في الخلفية مشفهوش» — docs/superpowers/plans/2026-11-29-cs-send.md
// decisions 1 and 2): the reply shows in the chat and leaves the box the moment it is sent, while Meta still answers, with no loading
// to see; a second Enter on the empty box sends nothing; two sends go out in the order typed; a refused one comes back to the box
test('the composer: Enter puts the reply in the chat and empties the box at once, no loading in sight; sends go out in order; a refused one comes back', async ({ page }) => {
  Object.assign(mock.meta, { linked: true, page: { id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } } });
  for (const id of ['messenger', 'instagram']) Object.assign(mock.cs.channels.find((c) => c.id === id), { status: 'connected', since: new Date().toISOString() });
  let release; const gate = new Promise((r) => { release = r; }); // Meta answers slowly: each send waits for the test
  await page.route('**/functions/v1/cs-channel', async (route) => { const b = route.request().postDataJSON() || {}; if (b.action === 'send') await gate; return route.fallback(); });
  await signIn(page, ADMIN, '#cs-inbox');
  await page.evaluate(() => window.IBBusy.setDelay(0)); // any «بنحفظ…» pill would show at once
  const P = pg(page);
  await P.locator('.cs-list .cv').nth(1).click();
  await expect(P.locator('.cs-ch .sub-t')).toContainText('ماسنجر');
  const box = P.locator('#cs-ta'); const outs = P.locator('.cs-msgs .bub.b-out');
  await box.fill('أول رسالة'); await box.press('Enter');
  await expect(box).toHaveValue(''); // before Meta answered
  await expect(outs.last()).toContainText('أول رسالة');
  await box.fill('تاني رسالة'); await box.press('Enter');
  await expect(box).toHaveValue('');
  await expect(outs.last()).toContainText('تاني رسالة'); // in the chat at once, behind the first one still going
  await box.press('Enter'); // the empty box: nothing goes
  await expect(outs.last()).not.toContainText('اتبعتت'); // still on its way — and nothing says so
  await expect(outs.last()).not.toContainText('في الطابور');
  await expect(page.locator('.busy-stack .busy-pill')).toHaveCount(0);
  release();
  await expect(outs.filter({ hasText: 'أول رسالة' })).toContainText('✓ اتبعتت');
  await expect(outs.filter({ hasText: 'تاني رسالة' })).toContainText('✓ اتبعتت');
  await expect(page.locator('.busy-stack .busy-pill')).toHaveCount(0);
  expect(mock.cs.messages.filter((m) => m.kind === 'out' && /رسالة$/.test(m.text)).map((m) => [m.text, m.delivery])).toEqual([['أول رسالة', 'sent'], ['تاني رسالة', 'sent']]);
  await box.fill('ارفض الرسالة دي'); await box.press('Enter');
  await expect(page.locator('.toast.show')).toContainText('Meta رفضتها');
  await expect(outs.filter({ hasText: 'ارفض الرسالة دي' })).toContainText('فشل الإرسال');
  await expect(box).toHaveValue('ارفض الرسالة دي'); // back in the empty box, to send again
});

test('29 Nov — the comments: the tabs count the ones waiting for our reply; a ✓ on each + «تحديد الكل»; «رد جماعي» answers under each in the background; «مسح» deletes on Meta and off the list, a refused one comes back', async ({ page }) => {
  Object.assign(mock.meta, { linked: true, page: { id: '111', name: 'Ibtekr Club', ig: { id: '777', username: 'ibtekr.club' } } });
  for (const id of ['messenger', 'instagram']) Object.assign(mock.cs.channels.find((c) => c.id === id), { status: 'connected', since: new Date().toISOString() });
  const at = (m) => new Date(Date.now() - m * 60000).toISOString();
  const MONA = '0c5e0000-0000-4000-8000-000000000106';
  // a third thread on the comments, answered already (from Facebook itself): not counted; its comment says «ارفض» — Meta refuses its delete
  mock.cs.conversations.push({ id: MONA, seg: 'comments', platform: 'facebook', channel: 'messenger', customer_id: null, vendor_id: null, handle: 'Mona K', external_id: '111_p1:44', status: 'مستنية العميل', assignee: null, outcome: null, tags: [], last_in_at: at(90), last_out_at: at(80), waiting_since: null, unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: at(90), updated_at: at(80) });
  mock.cs.messages.push({ id: '0c5e0000-0000-4000-8000-000000000116', conversation_id: MONA, kind: 'in', text: 'ارفض ده لو سمحت', author: null, external_id: '111_c3', delivery: null, meta: { post_id: '111_p1', comment_id: '111_c3' }, created_at: at(90) },
    { id: '0c5e0000-0000-4000-8000-000000000117', conversation_id: MONA, kind: 'out', text: 'تمام', author: null, external_id: '111_c4', delivery: 'sent', meta: { echo: true, parent_id: '111_c3' }, created_at: at(80) });
  let release; const gate = new Promise((r) => { release = r; }); // Meta answers slowly: the replies wait for the test
  await page.route('**/functions/v1/cs-channel', async (route) => { const b = route.request().postDataJSON() || {}; if (b.action === 'send') await gate; return route.fallback(); });
  await signIn(page, ADMIN, '#cs-inbox');
  await page.evaluate(() => window.IBBusy.setDelay(0)); // any «بنحفظ…» pill would show at once
  const P = pg(page);
  await P.getByRole('tab', { name: /^التعليقات/ }).click();
  await expect(P.locator('[data-seg-count="comments"]')).toHaveText('2'); // Noha + Ali wait; Mona was answered
  await expect(P.locator('.ptab', { hasText: 'فيسبوك' }).locator('.cnt')).toHaveText('2');
  await expect(P.locator('.cs-items .cv')).toHaveCount(3);
  await expect(P.locator('.cs-items .cv [data-bulk-box]')).toHaveCount(3);
  // the ✓ picks without opening the thread (the one open stays open)
  const open = await P.locator('.cs-items .cv.sel .nm').textContent();
  await P.locator('.cs-items .cv', { hasText: 'Noha H' }).locator('[data-bulk-box]').click();
  await P.locator('.cs-items .cv', { hasText: 'Ali S' }).locator('[data-bulk-box]').click();
  await expect(P.locator('[data-bulk="cs-comments"]')).toContainText('محدد 2 تعليق');
  await expect(P.locator('.cs-items .cv.sel .nm')).toHaveText(open);
  await P.locator('[data-bulk="cs-comments"] [data-bulk-act="reply"]').click();
  const m = page.locator('.modal').last();
  await expect(m).toContainText('رد جماعي على 2 تعليق');
  await m.locator('textarea').fill('متاح يا فندم، كلمنا على الخاص');
  await m.getByRole('button', { name: 'ابعت للكل' }).click();
  await expect(P.locator('[data-bulk="cs-comments"]')).toHaveCount(0); // the bar goes with the popup
  await expect(page.locator('.busy-stack .busy-pill')).toHaveCount(0); // no loading in sight while Meta answers
  release();
  await expect(page.locator('.toast.show')).toContainText('اتبعت الرد على 2 تعليق');
  expect(mock.cs.messages.filter((x) => x.kind === 'out' && x.text === 'متاح يا فندم، كلمنا على الخاص').map((x) => x.delivery)).toEqual(['sent', 'sent']);
  await expect(P.locator('[data-seg-count="comments"]')).toHaveText('0'); // both answered now
  await expect(page.locator('.busy-stack .busy-pill')).toHaveCount(0);
  // «مسح»: all three — on Meta and off the list; Mona's comment Meta refuses, so her thread comes back
  await P.locator('[data-bulk-all="cs-comments"]').click();
  await expect(P.locator('[data-bulk="cs-comments"]')).toContainText('محدد 3 تعليق');
  await P.locator('[data-bulk="cs-comments"] [data-bulk-act="delete"]').click();
  const c = page.locator('.modal').last();
  await expect(c).toContainText('هتتمسح من على فيسبوك وإنستجرام نهائي ومن السيستم');
  await c.getByRole('button', { name: 'امسح', exact: true }).click();
  await expect(page.locator('.toast.show')).toContainText('اتمسح 2 تعليق، و1 Meta رفضت مسحهم');
  await expect(P.locator('.cs-items .cv')).toHaveCount(1);
  await expect(P.locator('.cs-items .cv .nm')).toHaveText('Mona K');
  expect(mock.commentDeletes.length).toBe(1);
  expect(mock.cs.conversations.filter((x) => x.seg === 'comments').map((x) => x.handle)).toEqual(['Mona K']);
  await expect.poll(() => mock.activityRows.filter((x) => x.action === 'cs.comment.delete').map((x) => x.new_value)).toContain('2 · 3');
});

test('decision 26: WhatsApp 1 on Meta — «ربط» opens wa-connect.html, Meta\'s SDK (faked) gives a code and the session info, the number is linked and the history asked for; a reply on wa1 goes through cs-whatsapp', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  // Meta's JavaScript SDK, faked: FB.login records its options, posts no session info (another origin's message is refused anyway) and answers a code
  await page.route('https://connect.facebook.net/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: "window.FB = { init: function (o) { window.__fbInit = o; }, login: function (cb, o) { window.__fbLogin = o; window.postMessage(JSON.stringify({ type: 'WA_EMBEDDED_SIGNUP', event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', data: { waba_id: '999' } }), '*'); cb({ authResponse: { code: 'code-123456' } }); } }; setTimeout(function () { window.fbAsyncInit && window.fbAsyncInit(); }, 0);" }));
  await fromSettings(page, 'data-integ-connect', 'wa');
  // WhatsApp 1 asks Meta or QR at link time like every number (Safwat 19 Dec — 2026-12-19-wa1-qr.md): Meta, the kind it has, is picked
  await expect(page.locator('.modal').last()).toContainText('هتربطه إزاي؟');
  await page.locator('.modal').last().getByRole('button', { name: 'كمّل' }).click();
  await expect(page).toHaveURL(/wa-connect\.html$/);
  await expect(page.locator('#wc-go')).toBeEnabled();
  expect(await page.evaluate(() => window.__fbInit.appId)).toBe('1234567890');
  await page.locator('#wc-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب', { timeout: 10000 });
  await expect(page.locator('#wc-text')).toContainText('آخر 6 شهور');
  const opts = await page.evaluate(() => window.__fbLogin);
  expect([opts.config_id, opts.response_type, opts.extras.featureType, opts.extras.version]).toEqual(['5550001112', 'code', 'whatsapp_business_app_onboarding', 'v4']);
  expect(mock.waCloud.calls).toEqual(expect.arrayContaining(['connect_start', 'connect_callback']));
  expect(mock.waCloud.last).toMatchObject({ sdk: true, code: 'code-123456' });
  expect(mock.waCloud.last.waba_id).toBeUndefined(); // a message from this page's own origin is not Meta's session info
  await page.goto('/index.html#cs-channels');
  const P2 = pg(page);
  await expect(P2.locator('[data-channel="wa1"]')).toContainText('متصلة');
  await expect(P2.locator('[data-wa-setup]')).toContainText('+20 100 000 0001');
  await expect(P2.locator('[data-wa-setup]')).toContainText('اتطلبت');
  // a reply on a wa1 conversation: queued, then sent by cs-whatsapp
  const conv = mock.cs.conversations.find((c) => c.channel === 'wa1'); conv.external_id = '01000000011'; conv.last_in_at = new Date().toISOString();
  const r = await page.evaluate(async (id) => { await window.IBCS.load(); return window.IBCS.send(id, 'أهلا من السيستم'); }, conv.id);
  expect(r.ok).toBe(true);
  const m = mock.cs.messages.find((x) => x.text === 'أهلا من السيستم');
  expect([m.delivery, /^wamid\./.test(m.external_id)]).toEqual(['sent', true]);
  expect(mock.waCloud.calls).toContain('send');
});

// Safwat 29 Nov («فين واتساب 1 ده» — docs/superpowers/plans/2026-11-29-wa1-card.md decision 1): the «WhatsApp Business» card in
// «الإعدادات › الربط بالمنصات» reads WhatsApp 1 from cs-whatsapp's status (Meta's Cloud API), not from the page's channels or the QR bridge
test('the WhatsApp 1 card in the settings: its state and number from cs-whatsapp — not linked = «غير متصل» + «ربط»; linked = «متصل» with the number', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: 'واتساب' }).click();
  const card = page.locator('#pg-settings [data-integ="wa"]');
  await expect(card).toContainText('غير متصل');
  await expect(card).toContainText('دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR'); // any number asks at link time — WhatsApp 1 too (2026-12-19-wa1-qr.md)
  await expect(card.locator('[data-integ-connect="wa"]')).toBeVisible();
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 10 40353675', calls: [] };
  await page.locator('#pg-settings [data-integ-refresh]').click();
  await expect(card).toContainText('واتساب 1 متصل · +20 10 40353675');
  await expect(card).not.toContainText('غير متصل');
  await expect(card.locator('[data-integ-connect="wa"]')).toHaveCount(0);
  expect(mock.waCloud.calls).toContain('status');
});

test('decision 26 (App Review): the admin links the test number by hand on wa-connect.html — WABA id, phone number id and a token from API Setup; the token field is cleared', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  await page.route('https://connect.facebook.net/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.FB = { init: function () {}, login: function () {} }; setTimeout(function () { window.fbAsyncInit && window.fbAsyncInit(); }, 0);' }));
  await page.goto('/wa-connect.html');
  await expect(page.locator('#wc-manual')).toBeVisible();
  await page.locator('#wc-manual > summary').click();
  await page.locator('#wc-adv > summary').click();
  await page.locator('#wc-waba').fill('772702332337903'); await page.locator('#wc-phone').fill('883530021516888'); await page.locator('#wc-token').fill('EAAT' + 'x'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب +1 555 161 0811');
  await expect(page.locator('#wc-text')).not.toContainText('المحادثات القديمة'); // a test number: no sync
  await expect(page.locator('#wc-token')).toHaveValue('');
  expect(mock.waCloud.last).toMatchObject({ manual: true, waba_id: '772702332337903', phone_id: '883530021516888', token_len: 64 });
  expect(mock.cs.channels.find((c) => c.id === 'wa1').status).toBe('connected');
});

test('2 Dec (#3441128): the System User token alone — several numbers → the admin picks one, the token held for the pick only; the coexistence number linked with the old chats asked for; the card says connected', async ({ page }) => {
  mock.waCloud = { configured: true, configId: true, linked: false, calls: [], tokenNumbers: [
    { id: '1111122222', waba_id: '772702332337903', display: '+20 10 40353675', name: 'Ibtekr Club Customer Service', biz_app: true },
    { id: '3333344444', waba_id: '772702332337903', display: '+20 11 00000000', name: 'Other', biz_app: true }] };
  await signIn(page, ADMIN, '#cs-channels');
  await page.route('https://connect.facebook.net/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.FB = { init: function () {}, login: function () {} }; setTimeout(function () { window.fbAsyncInit && window.fbAsyncInit(); }, 0);' }));
  await page.goto('/wa-connect.html');
  await page.locator('#wc-manual > summary').click();
  await expect(page.locator('#wc-manual')).toContainText('#3441128');
  // a short paste: the answer is right under the button (not only at the top of the card)
  await page.locator('#wc-token').fill('EAAT123');
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-mmsg')).toBeVisible();
  await expect(page.locator('#wc-mmsg')).toContainText('الزق التوكن كامل');
  // something not digits in «متقدّم» (a browser auto-fill): it opens on the field and says to clear it
  await page.locator('#wc-adv > summary').click(); await page.locator('#wc-waba').fill('admin@x'); await page.locator('#wc-adv > summary').click();
  await page.locator('#wc-token').fill('EAAT' + 'y'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-mmsg')).toContainText('امسح الخانتين');
  await expect(page.locator('#wc-waba')).toBeVisible();
  await page.locator('#wc-waba').fill('');
  await page.locator('#wc-token').fill('EAAT' + 'y'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-pick input[type=radio]')).toHaveCount(2);
  await expect(page.locator('#wc-mmsg')).toContainText('اختار الرقم');
  await expect(page.locator('#wc-token')).toHaveValue(''); // cleared right after the first call
  expect(mock.waCloud.linked).toBe(false);
  await page.locator('#wc-pick label', { hasText: '+20 10 40353675' }).click();
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب +20 10 40353675');
  await expect(page.locator('#wc-text')).toContainText('المحادثات القديمة (آخر 6 شهور) وجهات الاتصال اتطلبوا');
  expect(mock.waCloud.last).toMatchObject({ manual: true, phone_id: '1111122222', token_len: 64 });
  // a System User token on «all assets»: no WABA in it → «متقدّم» opens on the WABA id; the WABA alone links
  mock.waCloud = { configured: true, configId: true, linked: false, calls: [], noScope: true, tokenNumbers: [{ id: '1111122222', waba_id: '772702332337903', display: '+20 10 40353675', name: 'Ibtekr', biz_app: true }] };
  await page.goto('/wa-connect.html');
  await page.locator('#wc-manual > summary').click();
  await page.locator('#wc-token').fill('EAAT' + 'w'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-mmsg')).toContainText('Messaging account ID (WABA)');
  await expect(page.locator('#wc-waba')).toBeFocused();
  await page.locator('#wc-waba').fill('772702332337903');
  await page.locator('#wc-token').fill('EAAT' + 'w'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب +20 10 40353675');
  // past Meta's 24 hours: the refusal is said, the link stands
  mock.waCloud = { configured: true, configId: true, linked: false, calls: [], historyRefused: 'graph_2593107', tokenNumbers: [{ id: '1111122222', waba_id: '772702332337903', display: '+20 10 40353675', name: 'Ibtekr', biz_app: true }] };
  await page.goto('/wa-connect.html');
  await page.locator('#wc-manual > summary').click();
  await page.locator('#wc-token').fill('EAAT' + 'z'.repeat(60));
  await page.locator('#wc-manual-go').click();
  await expect(page.locator('#wc-title')).toContainText('اتربط واتساب +20 10 40353675');
  await expect(page.locator('#wc-text')).toContainText('graph_2593107');
  // the card in «الربط بالمنصات»
  await page.goto('/#settings-integrations');
  await page.locator('#pg-settings [role=tab]', { hasText: 'واتساب' }).click();
  await expect(page.locator('#pg-settings [data-integ="wa"]')).toContainText('واتساب 1 متصل · +20 10 40353675');
});

test('phase 13 T1: a campaign on WhatsApp 1 (on Meta) is an approved Meta template — picked from the library, the text locked, a test send, the template kept on the scheduled row; the admin flips the sending switch from the channels tab', async ({ page }) => {
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 100 000 0001', calls: [] };
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  // the switch: off by default (decision 24) → the admin turns the campaigns on with a confirmation
  await expect(P.locator('[data-live-switch="campaigns"]')).toHaveAttribute('aria-pressed', 'false');
  await P.locator('[data-live-switch="campaigns"]').click();
  await page.locator('.modal').getByRole('button', { name: 'تشغيل' }).click();
  await expect(P.locator('[data-live-switch="campaigns"]')).toHaveAttribute('aria-pressed', 'true');
  expect(mock.settings.find((s) => s.section === 'cs').data.live).toMatchObject({ campaigns: true, wa: false });
  await expect(P.locator('[data-chan-connect="wa2"][data-soon]')).toBeDisabled(); // the QR switch stays off
  // the wizard on wa1 (kind meta in the mock)
  await go(page, 'campaigns');
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await P.locator('#wz-name').fill('حملة بقالب');
  await page.evaluate(() => { const S = window.IBPages.all().cs.api.state; S.wiz.src = 'filters'; S.wiz.picked = window.IBCS.data.customers.filter((c) => c.name === 'هدير عميل').map((c) => c.id); S.wiz.pickDesc = 'اختيار يدوي'; window.IBPages.render('cs'); });
  await P.locator('[data-wz-next]').click();
  await expect(P.locator('[data-wz-template]')).toContainText('بقالب معتمد');
  await expect(P.locator('#wz-text')).toBeDisabled();
  await P.locator('[data-wz-next]').click(); // without a template: refused
  await expect(P.locator('[data-wz-template] .err-msg')).toContainText('قالب Meta معتمد');
  await P.locator('[data-wz-pick-template]').click();
  await page.locator('.modal [data-tpl-pick] [data-tpl]').first().click();
  await expect(P.locator('[data-wz-template]')).toContainText('order_confirmed_v1');
  await expect(P.locator('#wz-text')).toHaveValue(/أوردرك/);
  // the test send → cs-whatsapp campaign_test with the template and the number
  await P.locator('[data-wz-test]').click();
  await page.locator('.modal #phone').fill('01011112222');
  await page.locator('.modal').getByRole('button', { name: 'ابعت التجربة' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(mock.waCloud.calls).toContain('campaign_test');
  expect(mock.waCloud.last.test).toMatchObject({ template: 'order_confirmed_v1', phone_len: 11 });
  await P.locator('[data-wz-next]').click();
  await P.locator('[data-wz-next]').click();
  await P.getByRole('checkbox', { name: /راجعت النص/ }).click();
  await P.locator('[data-wz-next]').click();
  await page.locator('.modal').getByRole('button', { name: 'تأكيد وجدولة' }).click();
  await expect(P.locator('.stepper')).toHaveCount(0);
  const k = mock.cs.campaigns.find((x) => x.name === 'حملة بقالب');
  expect(k).toMatchObject({ status: 'مجدولة', channel: 'wa1' });
  expect(k.template_id).toBe(mock.cs.templates[0].id);
});

test('phase 13 T3: an attachment goes out on WhatsApp 1 through the channel (the bubble shows it); the pay link of a pending order; an order made from the chat lands as a pay link in the composer; a channel thread without a customer is linked to one', async ({ page }) => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 100 000 0001', calls: [] };
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'meta', status: 'connected', number: '+20 100 000 0001', since: new Date().toISOString() });
  const conv = mock.cs.conversations.find((c) => c.channel === 'wa1'); conv.external_id = '01200007052'; conv.last_in_at = new Date().toISOString();
  const salwa = mock.cs.customers.find((c) => c.name === 'سلوى زيتوني'); const youssef = mock.cs.customers.find((c) => c.name === 'يوسف حامد');
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  // the attachment: the box's text is its caption; the row carries meta.media; the channel sent it; the bubble shows the image
  await P.locator('#cs-ta').fill('شوفي الصورة دي');
  await P.locator('[data-cmp-file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await expect(P.locator('.cs-msgs .bub img.bub-img')).toBeVisible();
  // the bubble shows as soon as the row is queued; the channel's answer («sent») lands a moment later — wait for it, not race it
  await expect.poll(() => { const x = mock.cs.messages.find((y) => y.meta && y.meta.media); return x ? [x.kind, x.text, x.delivery, x.meta.media.type] : null; })
    .toEqual(['out', 'شوفي الصورة دي', 'sent', 'image/png']);
  expect([...mock.csMedia.keys()].every((k) => k.endsWith('-photo.png'))).toBe(true);
  expect(mock.waCloud.calls).toContain('send');
  await expect(P.locator('#cs-ta')).toHaveValue('');
  // the pay link: her open order is «جاري التنفيذ» — not waiting for a payment
  await P.locator('[data-pay-link]').click();
  await page.locator('.modal [data-pay-pick] .pick-row').first().click();
  await expect(page.locator('.toast.show')).toContainText('مش مستني دفع');
  // an order from the chat: a product from the mirror, pending on the shop, the pay link in the composer
  await P.locator('[data-new-order]').click();
  await page.locator('.modal #co-q').fill('Cushion');
  await page.locator('.modal [data-order-found] .pick-row').first().click();
  await expect(page.locator('.modal [data-order-item]')).toHaveCount(1);
  await page.locator('.modal [data-order-submit]').click();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(mock.orderCreates[0]).toMatchObject({ customer_id: salwa.id, items: [{ product_id: 9001, qty: 1 }], conversation_id: conv.id });
  expect(mock.orders.find((o) => o.id === 190001)).toMatchObject({ status: 'قيد الانتظار', customer_name: 'سلوى زيتوني' });
  await expect(P.locator('#cs-ta')).toHaveValue(/أوردرك #190001 اتعمل ✅ ادفع من هنا: https:\/\/ibtekr\.stage\.test\/checkout\/order-pay\/190001\//);
  // the pending order's pay link, for its customer only
  const pl = await page.evaluate((cid) => window.IBCS.payLink(190001, cid), salwa.id);
  expect([pl.ok, /order-pay\/190001\//.test(pl.url)]).toEqual([true, true]);
  const other = await page.evaluate((cid) => window.IBCS.payLink(190001, cid), youssef.id);
  expect(other.ok).toBe(false);
  // the comments thread of «Noha H» has no customer: linked to an existing one from the panel
  await page.evaluate(() => { const S = window.IBPages.all().cs.api.state; S.seg = 'comments'; window.IBPages.render('cs'); });
  await P.locator('.cs-list .cv', { hasText: 'Noha H' }).click();
  await expect(P.locator('[data-link-customer]')).toBeVisible();
  await P.locator('[data-link-customer]').click();
  await page.locator('.modal #lk-q').fill('يوسف');
  await page.locator('.modal [data-link-pick] .pick-row').first().click();
  await expect(page.locator('.toast.show')).toContainText('اتربطت المحادثة');
  expect(mock.cs.conversations.find((c) => c.handle === 'Noha H').customer_id).toBe(youssef.id);
  expect(mock.csWrites.some((w) => w.op === 'link' && w.customer_id === youssef.id)).toBe(true);
});

// Safwat 19 Dec (the customers' number by QR — docs/superpowers/plans/2026-12-19-wa1-qr.md decision 9): a number linked by QR sends
// text only (the bridge), so an attachment from the chat would stay here while the customer got «📎 name» alone. It is refused with
// the reason before anything is uploaded or queued, and the words in the box stay for the member to send as text
test('an attachment on a WhatsApp number linked by QR is refused with the reason — nothing uploaded, nothing queued; the text still goes out', async ({ page }) => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  mock.settings.push({ section: 'cs', data: { live: { wa: true, campaigns: false } } });
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'qr', status: 'connected', number: '01040353675', since: new Date().toISOString() });
  const conv = mock.cs.conversations.find((c) => c.channel === 'wa1'); conv.external_id = '01200007052'; conv.last_in_at = new Date().toISOString();
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  const before = mock.cs.messages.length;
  await P.locator('#cs-ta').fill('شوفي الصورة دي');
  // «مرفق» says why before a file is picked (no file dialog opens) …
  let asked = false; page.on('filechooser', () => { asked = true; });
  await P.locator('[data-cmp-tool="مرفق"]').click();
  await expect(page.locator('.toast.show')).toContainText('الرقم ده مربوط بالـ QR — الصور والملفات لسه مابتتبعتش منه من السيستم');
  expect(asked).toBe(false);
  await expect(page.locator('.toast.show')).toHaveCount(0, { timeout: 15000 });
  // … and a file that reaches the adapter any other way is refused there too, before the upload
  await P.locator('[data-cmp-file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.locator('.toast.show')).toContainText('الرقم ده مربوط بالـ QR — الصور والملفات لسه مابتتبعتش منه من السيستم');
  expect(mock.csMedia.size).toBe(0);
  expect(mock.cs.messages.length).toBe(before);
  await expect(P.locator('#cs-ta')).toHaveValue('شوفي الصورة دي');
  // the words alone: queued for the bridge as before
  await P.locator('#cs-ta').press('Enter');
  await expect.poll(() => { const x = mock.cs.messages.find((y) => y.conversation_id === conv.id && y.text === 'شوفي الصورة دي'); return x ? [x.kind, x.delivery, !!(x.meta && x.meta.media)] : null; }).toEqual(['out', 'queued', false]);
});

// phase 13 decision 64: the customers table's mood picker and channel buttons are styled (no browser button box)
test('decision 64: the mood picker is a tag + chevron with no grey box, the channel button a 32px bordered icon', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'cs-customers'; });
  const mood = page.locator('#pg-cs [data-mood-pick]').first(); await expect(mood).toBeVisible();
  const m = await mood.evaluate((b) => { const c = getComputedStyle(b); return [c.backgroundColor, c.borderTopColor, Math.round(b.getBoundingClientRect().height)]; });
  expect(m[0]).toBe('rgba(0, 0, 0, 0)'); expect(m[1]).toBe('rgba(0, 0, 0, 0)'); expect(m[2]).toBe(32);
  const ch = page.locator('#pg-cs .chan-btn').first(); await expect(ch).toBeVisible();
  const c = await ch.evaluate((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), getComputedStyle(b).backgroundColor]; });
  expect(c.slice(0, 2)).toEqual([32, 32]); expect(c[2]).not.toBe('rgb(239, 239, 239)'); // not the browser's grey
});

// 0215 (Safwat 5 Dec «شيل رقم الاوردرات» — docs/superpowers/plans/2026-12-05-wa-three-kinds.md): the orders' number is gone — no card in
// «القنوات», no campaign channel; the auto-reply is untouched (Safwat reviews it): its template channel «واتساب الأوردرات» stays as it is
test('0215: no orders\' number — no «واتساب الأوردرات» card, never a campaign channel; the auto-reply\'s template form as it was', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-channels');
  const P = pg(page);
  await expect(P.locator('[data-channel="wa1"]')).toBeVisible();
  await expect(P.locator('[data-channel="wa3"]')).toHaveCount(0);
  await expect(P).not.toContainText('واتساب الأوردرات');
  // the auto-reply's template form keeps its channels (untouched)
  await page.evaluate(() => { location.hash = '#settings-autoreply-templates'; }); // the templates' editor lives in «الإعدادات › الرد الآلي › القوالب» (auto-reply live phase 2)
  await page.getByRole('button', { name: 'قالب جديد' }).click();
  const m = page.locator('.modal').last();
  await m.locator('#tp-body').fill('أهلاً ');
  await m.getByRole('button', { name: '{المنتجات}' }).click();
  await expect(m.locator('#tp-body')).toHaveValue('أهلاً {المنتجات}');
  await m.getByRole('button', { name: 'إلغاء' }).click();
  // never a campaign's channel
  await page.evaluate(() => { location.hash = '#cs-campaigns'; });
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await P.locator('#wz-name').fill('حملة');
  await page.evaluate(() => { const S = window.IBPages.all().cs.api.state; S.wiz.src = 'filters'; S.wiz.picked = window.IBCS.data.customers.filter((c) => c.name === 'هدير عميل').map((c) => c.id); S.wiz.pickDesc = 'اختيار يدوي'; window.IBPages.render('cs'); });
  await P.locator('[data-wz-next]').click();
  await expect(P.locator('.chan-opt').first()).toBeVisible();
  await expect(P.locator('.chan-opt', { hasText: 'واتساب الأوردرات' })).toHaveCount(0);
  await expect(P.locator('.chan-opt', { hasText: 'المبتكرين' })).toHaveCount(0); // a customers' number only
  expect(await page.evaluate(() => window.IBPages.all().cs.api.state.wiz.chans)).not.toContain('wa3');
});

// 0215 (Safwat 5 Dec «تنبيهات + محادثات»): a team's number — its threads in «الفريق» for the admin only (the member by his profile's
// phone, the team panel); the admin opens one with a member from «رسالة جديدة»; a member with cs.view never sees the tab nor the threads
test('0215: the team\'s numbers — «الفريق» in the inbox for the admin (the member\'s name, the team panel, a thread opened by hand); none for a member', async ({ page }) => {
  const SARA = '00000000-0000-4000-8000-000000000002';
  mock.cs.channels.push({ id: 'wa5', name: 'واتساب 5 · الفريق', audience: 'team', kind: 'meta', status: 'connected', number: '+20 100 000 0005', cap_per_day: 250, since: null, last_message_at: null, meta: { phone_id: '7000005' }, updated_at: null });
  mock.cs.conversations.push({ id: 'c5000000-0000-4000-8000-000000000215', seg: 'team', platform: 'whatsapp', channel: 'wa5', customer_id: null, vendor_id: null, member_id: SARA, handle: null, external_id: '01000000002', status: 'مستنية ردنا', assignee: null, outcome: null, tags: [], last_in_at: new Date().toISOString(), last_out_at: null, waiting_since: new Date().toISOString(), unread: 1, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  mock.cs.messages.push({ id: 'c6000000-0000-4000-8000-000000000215', conversation_id: 'c5000000-0000-4000-8000-000000000215', kind: 'auto', text: 'طلب سلفة مستني قرارك', author: null, external_id: null, delivery: 'sent', meta: { auto: true, team: true }, created_at: new Date().toISOString() });
  await signIn(page, ADMIN);
  const P = pg(page);
  const tab = P.locator('.seg-b', { hasText: 'الفريق' });
  await expect(tab).toBeVisible();
  await expect(P.locator('.cs-list .cv')).toHaveCount(2); // the customers' threads only — the team's under its own tab
  await tab.click();
  await expect(P.locator('.cs-list .cv')).toHaveCount(1);
  await expect(P.locator('.cs-list .cv .nm').first()).toHaveText('سارة أحمد');
  await expect(P.locator('[data-team-panel]')).toContainText('عضو في الفريق');
  await expect(P.locator('.cmp-tab').first()).toHaveText('رد على العضو');
  // the auto-reply's numbers never count the team's alerts
  expect(await page.evaluate(() => window.IBCS.data.convs.filter((c) => c.seg === 'team').length)).toBe(1);
  // a thread opened by hand with a member, from «رسالة جديدة» on the team's number
  await page.evaluate(() => { window.IBPages.all().cs.api.state.seg = 'customers'; });
  await P.getByRole('button', { name: 'رسالة جديدة' }).click();
  const m = page.locator('.modal').last();
  await m.locator('#from').click(); await page.getByRole('option', { name: /واتساب 5 · الفريق/ }).click();
  await m.locator('#to').click(); await page.getByRole('option', { name: /محمد علي/ }).click();
  await m.locator('#text').fill('تمام');
  await m.getByRole('button', { name: 'إرسال' }).click();
  await expect.poll(() => mock.csWrites.filter((w) => w.table === 'cs_conversations' && w.op === 'insert' && w.seg === 'team').length).toBe(1);
  expect(mock.csWrites.find((w) => w.table === 'cs_conversations' && w.seg === 'team').member_id).toBeTruthy();
});

test('0215: a member with cs.view never sees «الفريق» nor a team\'s thread', async ({ page }) => {
  mock.cs.channels.push({ id: 'wa5', name: 'واتساب 5 · الفريق', audience: 'team', kind: 'meta', status: 'connected', number: null, cap_per_day: 250, since: null, last_message_at: null, meta: {}, updated_at: null });
  mock.cs.conversations.push({ id: 'c5000000-0000-4000-8000-000000000216', seg: 'team', platform: 'whatsapp', channel: 'wa5', customer_id: null, vendor_id: null, member_id: '00000000-0000-4000-8000-000000000002', handle: null, external_id: '01000000002', status: 'مستنية ردنا', assignee: null, outcome: null, tags: [], last_in_at: null, last_out_at: null, waiting_since: null, unread: 0, snoozed_until: null, closed_at: null, closed_by: null, created_by: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  await signIn(page, OPS);
  const P = pg(page);
  await expect(P.locator('.seg-b').first()).toBeVisible();
  await expect(P.locator('.seg-b', { hasText: 'الفريق' })).toHaveCount(0);
  expect(await page.evaluate(() => window.IBCS.data.convs.some((c) => c.seg === 'team'))).toBe(false);
});

// Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها» (2026-12-06-wa-incoming-media.md): an incoming file kept on the server shows
// in the bubble itself — a picture, a voice note with its player — and a Meta number's picture is fetched as the bubble comes into view
test('incoming media: a picture and a voice note kept on the server show in the bubble (the same player across a redraw); a Meta picture is fetched by itself', async ({ page }) => {
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 100 000 0001', calls: [] };
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'meta', status: 'connected', number: '+20 100 000 0001', since: new Date().toISOString() });
  const conv = mock.cs.conversations.find((c) => c.channel === 'wa1'); conv.external_id = '01200007052'; conv.last_in_at = new Date().toISOString();
  const at = (s) => new Date(Date.now() - s * 1000).toISOString();
  const VOICE = 'c7000000-0000-4000-8000-000000000a01'; const PIC = 'c7000000-0000-4000-8000-000000000a02'; const META = 'c7000000-0000-4000-8000-000000000a03'; const FOREIGN = 'c7000000-0000-4000-8000-000000000a04';
  // the HD copy of a picture sits beside the first file (7 Dec): the page shows it — and only when it is this message's own
  const HD = 'c7000000-0000-4000-8000-000000000a05'; const HDBAD = 'c7000000-0000-4000-8000-000000000a06';
  mock.csMedia.set('inbound/' + HD + '.jpg', { type: 'image/jpeg', size: 1, by: null });
  mock.csMedia.set('inbound/' + HD + '.hd.jpg', { type: 'image/jpeg', size: 1, by: null });
  mock.csMedia.set('inbound/' + HDBAD + '.jpg', { type: 'image/jpeg', size: 1, by: null });
  mock.csMedia.set('inbound/' + VOICE + '.ogg', { type: 'audio/ogg', size: 1, by: null });
  mock.csMedia.set('inbound/' + PIC + '.jpg', { type: 'image/jpeg', size: 1, by: null });
  mock.cs.messages.push(
    { id: VOICE, conversation_id: conv.id, kind: 'in', text: '[رسالة صوتية]', author: null, external_id: 'wa-v1', delivery: null, meta: { kind: 'audio', media_path: 'inbound/' + VOICE + '.ogg', mime: 'audio/ogg' }, created_at: at(40) },
    { id: PIC, conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wa-p1', delivery: null, meta: { kind: 'image', media_path: 'inbound/' + PIC + '.jpg', mime: 'image/jpeg' }, created_at: at(30) },
    { id: META, conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wamid.m1', delivery: null, meta: { kind: 'image', media_id: '998877665544', mime: 'image/jpeg' }, created_at: at(20) },
    // a path that is not this message's own is no media (the server's rule, kept by the page too)
    { id: HD, conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wa-p2', delivery: null, meta: { kind: 'image', media_path: 'inbound/' + HD + '.jpg', mime: 'image/jpeg', hd_path: 'inbound/' + HD + '.hd.jpg', hd_mime: 'image/jpeg' }, created_at: at(16) },
    { id: HDBAD, conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wa-p3', delivery: null, meta: { kind: 'image', media_path: 'inbound/' + HDBAD + '.jpg', mime: 'image/jpeg', hd_path: 'inbound/' + HD + '.hd.jpg', hd_mime: 'image/jpeg' }, created_at: at(14) },
    { id: FOREIGN, conversation_id: conv.id, kind: 'in', text: '[ملف]', author: null, external_id: 'wa-f1', delivery: null, meta: { kind: 'document', media_path: 'inbound/' + PIC + '.jpg', mime: 'image/jpeg' }, created_at: at(10) });
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  const voice = P.locator('[data-media-in="' + VOICE + '"] audio.bub-audio');
  // the link is asked for when the bubble comes into view — not for every file of a long chat at once
  await voice.scrollIntoViewIfNeeded();
  await expect(voice).toHaveAttribute('src', /cs-media\/inbound\/c7000000-0000-4000-8000-000000000a01\.ogg/);
  await expect(voice).toHaveAttribute('controls', '');
  await P.locator('[data-media-in="' + PIC + '"]').scrollIntoViewIfNeeded();
  await expect(P.locator('[data-media-in="' + PIC + '"] img.bub-img')).toHaveAttribute('src', /inbound\/c7000000-0000-4000-8000-000000000a02\.jpg/);
  // the placeholders the server keeps as text stay out when the media shows; a message with no media of its own keeps its text
  await expect(P.locator('.cs-msgs .tx', { hasText: '[رسالة صوتية]' })).toHaveCount(0);
  await expect(P.locator('.cs-msgs .tx', { hasText: '[صورة]' })).toHaveCount(0);
  await expect(P.locator('.cs-msgs .tx', { hasText: '[ملف]' })).toHaveCount(1);
  await expect(P.locator('[data-media-in="' + FOREIGN + '"]')).toHaveCount(0);
  await P.locator('[data-media-in="' + HD + '"]').scrollIntoViewIfNeeded();
  await expect(P.locator('[data-media-in="' + HD + '"] img.bub-img')).toHaveAttribute('src', /inbound\/c7000000-0000-4000-8000-000000000a05\.hd\.jpg/);
  await P.locator('[data-media-in="' + HDBAD + '"]').scrollIntoViewIfNeeded();
  await expect(P.locator('[data-media-in="' + HDBAD + '"] img.bub-img')).toHaveAttribute('src', /inbound\/c7000000-0000-4000-8000-000000000a06\.jpg/);
  // a Meta number's picture: fetched once from the channel when its bubble shows, then the server's own path
  await P.locator('[data-media-in="' + META + '"]').scrollIntoViewIfNeeded();
  await expect(P.locator('[data-media-in="' + META + '"] img.bub-img')).toHaveAttribute('src', /inbound\/c7000000-0000-4000-8000-000000000a03\.jpg/);
  expect(mock.cs.messages.find((m) => m.id === META).meta.media_path).toBe('inbound/' + META + '.jpg');
  // a redraw of the chat (a note written) puts the same player back: a voice note that plays goes on playing
  await voice.evaluate((el) => { el.dataset.same = '1'; });
  await P.locator('.cmp-tab.note').click();
  await P.locator('#cs-ta').fill('ملاحظة بعد الفويس');
  await P.locator('[data-cmp-send]').click();
  await expect(P.locator('.cs-msgs .bub', { hasText: 'ملاحظة بعد الفويس' })).toBeVisible();
  await expect(P.locator('[data-media-in="' + VOICE + '"] audio.bub-audio')).toHaveAttribute('data-same', '1');
});

// Safwat 7 Dec — docs/superpowers/plans/2026-12-07-cs-chat-steady.md
test('7 Dec: a live reload is one redraw and the chat keeps its place (no jump to the top and back); an incoming file shows when it is on the server — never «[صورة]» first', async ({ page }) => {
  mock.waCloud = { configured: true, configId: true, linked: true, number: '+20 100 000 0001', calls: [] };
  Object.assign(mock.cs.channels.find((c) => c.id === 'wa1'), { kind: 'meta', status: 'connected', number: '+20 100 000 0001', since: new Date().toISOString() });
  const conv = mock.cs.conversations.find((c) => c.channel === 'wa1'); conv.external_id = '01200007052'; conv.last_in_at = new Date().toISOString();
  const at = (s) => new Date(Date.now() - s * 1000).toISOString();
  const uid = (n) => 'c7100000-0000-4000-8000-' + String(n).padStart(12, '0');
  for (let i = 0; i < 40; i++) mock.cs.messages.push({ id: uid(i), conversation_id: conv.id, kind: 'in', text: 'رسالة قديمة رقم ' + (i + 1), author: null, external_id: 'wa-old-' + i, delivery: null, meta: { kind: 'text' }, created_at: at(4000 - i * 10) });
  await signIn(page, ADMIN);
  const P = pg(page);
  await expect(P.locator('.cs-ch .who b')).toHaveText('سلوى زيتوني');
  await expect(P.locator('.cs-msgs .tx', { hasText: 'رسالة قديمة رقم 40' })).toBeVisible();
  const place = () => page.evaluate(() => { const l = document.querySelector('#pg-cs .cs-chat > .cs-msgs'); return { top: l.scrollTop, gap: l.scrollHeight - l.scrollTop - l.clientHeight, tall: l.scrollHeight > l.clientHeight + 200 }; });
  await expect.poll(async () => (await place()).gap).toBeLessThan(2);
  expect((await place()).tall).toBe(true);
  // a light reload (what a live signal and the 10 s check run): ONE redraw, not one when it starts and one when it ends
  const redraws = await page.evaluate(async () => { let n = 0; const on = () => { n += 1; }; document.addEventListener('ib:cs', on); await window.IBCS.load({ light: true }); document.removeEventListener('ib:cs', on); return n; });
  expect(redraws).toBe(1);
  // a redraw of a chat at its end: the new log is at its end in the same task — never a frame at its top
  const atEnd = await page.evaluate(() => { const old = document.querySelector('#pg-cs .cs-chat > .cs-msgs'); document.dispatchEvent(new CustomEvent('ib:cs')); const l = document.querySelector('#pg-cs .cs-chat > .cs-msgs'); return { fresh: l !== old, gap: l.scrollHeight - l.scrollTop - l.clientHeight }; });
  expect(atEnd.fresh).toBe(true); expect(atEnd.gap).toBeLessThan(2);
  // read higher up: a redraw leaves the chat where it was — in the same task and after the page settled
  const up = await page.evaluate(() => { const old = document.querySelector('#pg-cs .cs-chat > .cs-msgs'); old.scrollTop = 120; document.dispatchEvent(new CustomEvent('ib:cs')); return document.querySelector('#pg-cs .cs-chat > .cs-msgs').scrollTop; });
  expect(up).toBe(120);
  await page.waitForTimeout(150);
  expect((await place()).top).toBe(120);
  // … and the list of conversations too
  const listKept = await page.evaluate(() => { const l = document.querySelector('#pg-cs .cs-items'); if (l.scrollHeight <= l.clientHeight + 30) return true; l.scrollTop = 30; document.dispatchEvent(new CustomEvent('ib:cs')); return document.querySelector('#pg-cs .cs-items').scrollTop === 30; });
  expect(listKept).toBe(true);
  // a note of ours takes the chat to its end — and (decision 5) the reload after a write on the thread reads no customers' list again
  const lists = []; page.on('request', (r) => { if (/\/rpc\/cs_customers_(list|more)/.test(r.url())) lists.push(r.url()); });
  await P.locator('.cmp-tab.note').click();
  await P.locator('#cs-ta').fill('ملاحظة تنزّل الشات لآخره');
  await P.locator('[data-cmp-send]').click();
  await expect(P.locator('.cs-msgs .bub', { hasText: 'ملاحظة تنزّل الشات لآخره' })).toBeVisible();
  await expect.poll(async () => (await place()).gap).toBeLessThan(2);
  await page.evaluate(() => window.IBCS.load({ light: true }));
  expect(lists).toEqual([]);

  // a picture of a QR number: its row lands first, its file seconds later — nothing shows until the file is there
  const PIC = uid(901); const OLD = uid(902);
  mock.cs.messages.push(
    { id: PIC, conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wa-new-pic', delivery: null, meta: { kind: 'image' }, created_at: at(3) },
    // one whose file never came (older than the wait): its text, as before
    { id: OLD, conversation_id: conv.id, kind: 'in', text: '[ملصق]', author: null, external_id: 'wa-old-sticker', delivery: null, meta: { kind: 'sticker' }, created_at: at(600) },
    // a file past its 3 days (0234): the server removed it and marked the message — it reads as what happened
    { id: uid(903), conversation_id: conv.id, kind: 'in', text: '[صورة]', author: null, external_id: 'wa-gone-pic', delivery: null, meta: { kind: 'image', mime: 'image/jpeg', media_gone: true }, created_at: at(5000) });
  const n0 = await P.locator('.cs-msgs .brow').count();
  await page.evaluate(() => window.IBCS.load({ light: false }));
  await expect(P.locator('.cs-msgs .tx', { hasText: '[ملصق]' })).toHaveCount(1);
  await expect(P.locator('.cs-msgs .tx', { hasText: 'صورة — الملف اتمسح (ملفات الشات بتتحفظ 3 أيام)' })).toHaveCount(1);
  await expect(P.locator('.cs-msgs .tx', { hasText: '[صورة]' })).toHaveCount(0);
  await expect(P.locator('.cs-msgs .brow')).toHaveCount(n0 + 2);
  await expect(P.locator('.cv.sel .pv, .cs-items [aria-current] .pv, .cs-items .sel .pv').first()).not.toHaveText('[صورة]');
  // the file is on the server: the picture shows, with no text beside it
  mock.csMedia.set('inbound/' + PIC + '.jpg', { type: 'image/jpeg', size: 1, by: null });
  Object.assign(mock.cs.messages.find((m) => m.id === PIC), { meta: { kind: 'image', media_path: 'inbound/' + PIC + '.jpg', mime: 'image/jpeg' } });
  await page.evaluate(() => window.IBCS.load({ light: false }));
  await P.locator('[data-media-in="' + PIC + '"]').scrollIntoViewIfNeeded();
  await expect(P.locator('[data-media-in="' + PIC + '"] img.bub-img')).toHaveAttribute('src', /inbound\/c7100000-0000-4000-8000-000000000901\.jpg/);
  await expect(P.locator('.cs-msgs .tx', { hasText: '[صورة]' })).toHaveCount(0);
});


test('19 Dec: the campaign picker filters with the customers page «فلتر», chips and a tidy row each', async ({ page }) => {
  await signIn(page, ADMIN, '#cs-campaigns');
  await page.getByRole('button', { name: 'حملة جديدة' }).first().click();
  await pg(page).getByText('فلاتر من العملاء', { exact: true }).first().click();
  await page.locator('[data-pick-open]').click();
  const m = page.locator('.modal').last();
  await expect(m.locator('[data-camp-picker]')).toBeVisible();
  const all = Number(await m.locator('[data-cpk-count]').getAttribute('data-cpk-count'));
  await m.locator('[data-fm-btn="cust-camp"]').click();
  const menu = page.locator('[data-fm-menu="cust-camp"]');
  await expect(menu.locator('[data-fm-tab] .fm-tl')).toHaveText(['القنوات', 'تقييم العميل', 'الحالة', 'عدد الأوردرات', 'إجمالي الشراء', 'آخر أوردر', 'التقييم', 'تقييم الفريق', 'آخر نشاط', 'طريقة الدفع', 'حالة التأكيد']);
  await menu.locator('[data-fm-tab]').filter({ hasText: 'تقييم العميل' }).click();
  await menu.locator('[data-fm^="moods:"]').filter({ hasText: 'متوسط' }).first().click();
  await menu.locator('[data-fm-apply]').click();
  await expect(m.locator('[data-af-chip]')).toHaveCount(1);
  const n = Number(await m.locator('[data-cpk-count]').getAttribute('data-cpk-count'));
  expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(all);
  await m.locator('[data-cpk-row]').first().click();
  await expect(m.locator('[data-cpk-picked]')).toHaveAttribute('data-cpk-picked', '1');
  await m.locator('[data-cpk-ok]').click();
  await expect(pg(page).locator('[data-picked-count]')).toContainText('1 عميل مختار');
});
