import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The header's AI assistant (phase 12 T1, decision 8 in docs/superpowers/plans/2026-11-08-phase-12-followups.md): one ai-content
// `assistant` call a turn with the last turns and the screen context; the answer's text in the panel and its actions run through
// the page (a navigate / filter, a money entry as a confirm card that writes through IBAccounts only after the click); the AI not
// configured → the fixed commands; the monthly cap message; the activity row carries action names only. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  mock.st.vault.anthropic = JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) }); // Claude linked: the outside model the assistant uses when the system does not understand (system-brain decision 16 — at once, no card)
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, id) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.waitForFunction(() => window.OrdersApp && typeof window.OrdersApp.apply === 'function');
}
const panel = (page) => page.locator('.ai-panel');
const openLink = (page) => panel(page).locator('.ai-form-link').last().click();
// the owner 22 Nov: a message goes to the system's own engine first; what it does not understand goes to the outside model — at once,
// with no card (system-brain decision 16, Safwat 30 Nov); the data kinds its answer reads go with the same message again right away
async function say(page, text) { await page.fill('.ai-input', text); await page.locator('.ai-form').press('Enter'); }
// Safwat 15 Dec: the sensitive kinds (money, the team, customers) wait for «وافق» on a card — ask() approves it when it shows
async function ask(page, text) { await say(page, text); const yes = panel(page).locator('[data-ib-ask-opt="وافق"]:not([disabled])'); if (await yes.first().waitFor({ timeout: 2500 }).then(() => true, () => false)) await yes.last().click(); }

test('a question: one assistant call with the turns and the screen; the answer shown, its navigate + filter actions run on the orders page; logged without the text', async ({ page }) => {
  mock.aiAnswer = (action, req) => (action === 'assistant' ? { text: 'فيه أوردر واحد متأخر. فتحتلك الأوردرات عليه.', actions: [{ name: 'filter_orders', input: { clear: true, deliv: 'late' } }], tools: ['summary', 'orders'] } : null);
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).locator('.ai-msg.ai').first()).toContainText('أهلاً يا سارة');
  await expect(panel(page).locator('.ai-note')).toContainText('ولو محتاج مخ خارجي بيستخدمه');
  await ask(page, 'إيه رأيك في الأوردرات المتأخرة؟');
  await expect(panel(page).locator('.ai-msg.ai').last().locator('.ai-text')).toHaveText('فيه أوردر واحد متأخر. فتحتلك الأوردرات عليه.');
  // the first call took the message alone (no screen, no data kind); the one sent again at once carries the screen and the kinds
  const first = mock.aiCalls.find((c) => c.action === 'assistant'); expect(first.context).toEqual({}); expect(first.share).toEqual([]);
  const call = mock.aiCalls.filter((c) => c.action === 'assistant').pop(); expect(call.share).toEqual(['orders', 'summary']); // orders by itself, the summary after «وافق»
  expect(call.mode).toBe('chat'); expect(call.turns).toEqual([{ role: 'user', text: 'إيه رأيك في الأوردرات المتأخرة؟' }]); expect(call.context.page).toBe('dashboard');
  await expect(page.locator('#orders')).toBeVisible();
  await expect(page.locator('.sidebar .nav-item[data-page="orders"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#orders .afc-chip').filter({ hasText: 'متأخر' }).first()).toBeVisible();
  // the second turn carries the history
  mock.aiAnswer = () => ({ text: 'تمام.', actions: [] });
  await ask(page, 'وشكرًا');
  await expect(panel(page).locator('.ai-msg.ai').last().locator('.ai-text')).toHaveText('تمام.');
  // a new request starts clean: the earlier answer (and what was shared for it) is not passed on to the outside model
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').at(-1).turns.map((t) => t.role)).toEqual(['user']);
  expect(mock.aiRuns.map((r) => [r.action, r.source, r.status])).toEqual([['assistant', 'chat', 'ok'], ['assistant', 'chat', 'ok'], ['assistant', 'chat', 'ok']]); // the ask for data, the answer, the second request
  await expect.poll(() => mock.activity.filter((a) => a.action === 'assistant.chat').map((a) => a.new_value)).toEqual(['no action · asks for: summary, orders', 'filter_orders · data: summary, orders', 'no action · no data']);
  expect(JSON.stringify(mock.activity)).not.toContain('متأخر');
});

test('propose_entry: the confirm card from the server\'s action; nothing is written until «تأكيد التسجيل», then IBAccounts writes the expense', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'عرضتلك كارت التأكيد لسحب 5,000 ج.م مرتبات — أكّد عشان تتسجل.', actions: [{ name: 'propose_entry', input: { kind: 'expense', direction: 'withdraw', amount: 5000, category: 'المرتبات' } }], tools: [] } : null);
  await signIn(page, ADMIN); // accounts.add = F: the confirmed entry reaches acc_expenses through IBAccounts
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'اقترح قيد سحب مرتبات 5000'); // (an ask the system's own engine leaves to the outside model)
  await expect(panel(page).locator('.ai-msg.ai .kv').last()).toContainText('المرتبات');
  expect(mock.accWrites.length).toBe(0);
  await panel(page).getByRole('button', { name: 'تأكيد التسجيل' }).click();
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_expenses', op: 'insert', direction: 'withdraw', category: 'المرتبات', amount: 5000 });
  await expect(panel(page).locator('.ai-msg.ai').last()).toContainText('اتسجّلت');
  await expect(page.locator('.sidebar .nav-item[data-page="accounts"]')).toHaveAttribute('aria-current', 'page');
});

test('decision 40: an expense / an account move opens the accounts page\'s own «سحب / إيداع» popup filled — nothing written until «حفظ»', async ({ page }) => {
  let next = null; mock.aiAnswer = (action) => (action === 'assistant' ? next : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  // an expense withdrawal: the popup «سحب مصروفات» with the amount and the type the member said
  next = { text: 'فتحتلك بوب أب سحب المصروفات — كمّل واحفظ.', actions: [{ name: 'open_form', input: { form: 'expense_add', values: { direction: 'withdraw', amount: '1500', category: 'المصروفات' } } }] };
  await ask(page, 'سحب مصروفات 1500');
  await expect(panel(page).locator('.ai-form-link').last()).toContainText('سحب — المصروفات');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  const ex = page.locator('.modal[role=dialog]', { hasText: 'سحب مصروفات' }).last();
  await expect(ex.locator('#f-amount')).toHaveValue('1500');
  await expect(ex.locator('#f-cat')).toContainText('المصاريف'); // the kind «المصروفات» by the name it shows by (Safwat 2 Dec)
  await ex.getByRole('button', { name: 'إلغاء' }).click();
  expect(mock.accWrites.length).toBe(0);
  // a deposit on the actual account: «إيداع في الحساب» filled; «حفظ» writes it through IBAccounts
  next = { text: 'فتحتلك بوب أب الإيداع.', actions: [{ name: 'open_form', input: { form: 'account_move', values: { direction: 'deposit', amount: '2000', account: 'حساب البنك' } } }] };
  await ask(page, 'إيداع 2000 في حساب البنك');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  const dep = page.locator('.modal[role=dialog]', { hasText: 'إيداع في الحساب' }).last();
  await expect(dep.locator('#f-amount')).toHaveValue('2000');
  expect(mock.accWrites.length).toBe(0);
  await dep.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.accWrites.length).toBe(1);
  expect(mock.accWrites[0]).toMatchObject({ table: 'acc_account_moves', op: 'insert', direction: 'deposit', account: 'حساب البنك', amount: 2000 });
  // Safwat 25 Nov (agent-chat-flows decision 2): the popup was over the page the member is on — no page opened, the result in a toast
  await expect(page.locator('.sidebar .nav-item[data-page="dashboard"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.toast.show')).toContainText('اتسجّلت الحركة');
  // no direction → nothing opens, the panel says to pick one
  next = { text: 'تمام.', actions: [{ name: 'open_form', input: { form: 'vendor_move', values: { amount: '300' } } }] };
  await ask(page, 'حركة مبتكر 300');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  await expect(panel(page).locator('.ai-msg.ai').last()).toContainText('إيداع ولا سحب');
});

// the owner 22 Nov: the system's own engine answers first, with no model and no call; what it does not understand goes to the outside
// model at once — no «أستخدم مخ خارجي؟» card (system-brain decision 16, Safwat 30 Nov: «متبقاش اوبشن اني اقول اه او لا»)
test('the system answers first: a page, a filter with its count and a money popup with no call at all; an ask it does not understand goes to the outside model at once, no card; the outside model not set up and the monthly cap are said', async ({ page }) => {
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await expect(panel(page).locator('.ai-note')).toContainText('ولو محتاج مخ خارجي بيستخدمه');
  await say(page, 'افتح الأوردرات');
  const last = () => panel(page).locator('.ai-msg.ai').last();
  await expect(last().locator('.ai-text')).toHaveText('فتحت الأوردرات.'); await expect(last().locator('[data-ai-src]')).toHaveAttribute('data-ai-src', 'system');
  await expect(page.locator('.sidebar .nav-item[data-page="orders"]')).toHaveAttribute('aria-current', 'page');
  await say(page, 'افتح المخزن');
  await expect(last().locator('.ai-text')).toHaveText('فتحت «المخزون».'); await expect(page.locator('.sidebar .nav-item[data-page="inventory"]')).toHaveAttribute('aria-current', 'page');
  await say(page, 'كام أوردر متأخر؟');
  await expect(last().locator('.ai-text')).toHaveText(/^فلترت الأوردرات: التسليم = متأخر — \d+ أوردر\.$/);
  await say(page, 'سجل سحب مرتبات 5000');
  await expect(last().locator('.ai-form-link')).toContainText('سحب — المصروفات');
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'the system needed no model for any of these').toBe(0);
  expect(mock.aiRuns.length).toBe(0);
  // not understood: that message alone goes to the outside model at once — nothing asked; the answer says who it is from
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'المبيعات ماشية كويس.', actions: [] } : null);
  await say(page, 'إيه رأيك في مبيعات الشهر ده؟');
  await expect(last().locator('.ai-text')).toHaveText('المبيعات ماشية كويس.'); await expect(last().locator('[data-ai-src]')).toHaveText('الرد من Claude');
  await expect(panel(page).locator('[data-ai-consent], [data-ai-share]')).toHaveCount(0); await expect(panel(page)).not.toContainText('أستخدم مخ خارجي');
  const calls = mock.aiCalls.filter((c) => c.action === 'assistant'); expect(calls.length).toBe(1); expect(calls[0].provider).toBe('claude');
  expect(calls[0].turns.at(-1).text).toBe('إيه رأيك في مبيعات الشهر ده؟');
  // the outside model not set up on the server, then the monthly cap
  mock.aiFail = 'not_configured';
  await ask(page, 'اقترح خطة للأسبوع');
  await expect(last()).toContainText('المخ الخارجي مش متاح دلوقتي');
  mock.aiFail = 'ai_cap';
  await ask(page, 'إيه رأيك في الأوردرات؟');
  await expect(last()).toContainText('سقف الـ AI الشهري خلص');
});

// on the server the header assistant's tools run on Claude alone (ai-content `brains`.assistant): another linked company answers in
// the assistants' own chats when it is theirs (agent-system.spec.mjs), not here
test('two companies linked: the header assistant uses Claude alone, at once (its tools run there); without Claude or with nothing linked the system says so and calls nothing; a maker\'s name by its sound, and two that fit are asked about', async ({ page }) => {
  mock.st.vault.openai = JSON.stringify({ key: 'sk-' + 'o'.repeat(40) });
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'تمام.', actions: [] } : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const last = () => panel(page).locator('.ai-msg.ai').last();
  await say(page, 'اقترح عرض للأسبوع الجاي');
  await expect(last().locator('[data-ai-src]')).toHaveText('الرد من Claude'); await expect(panel(page).locator('[data-ai-consent]')).toHaveCount(0);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').at(-1).provider).toBe('claude');
  // a name by its sound: the engine's own rule (the page's makers are the test data's)
  const got = await page.evaluate(() => { const B = window.IBBrain; const ctx = { vendors: ['antekama', 'Glastora', 'خشب وبس', 'خشب الورد'], today: '2026-11-22', pages: [] };
    return [B.understand('أوردرات المبتكر انتيكما جاري التنفيذ', ctx), B.understand('اوردرات المبتكر خشب', ctx), B.understand('حساب antekama وعدد الأوردرات الملغية', ctx), B.understand('كام أوردر متأخر؟', ctx)]; });
  expect(got[0]).toMatchObject({ type: 'ordersFilter', filter: { st: 'جاري التنفيذ', vendor: 'antekama' } });
  expect(got[1]).toMatchObject({ type: 'choose', options: ['خشب الورد', 'خشب وبس'] });
  expect(got[2]).toEqual({ type: 'unknown' }); expect(got[3]).toMatchObject({ type: 'ordersFilter', filter: { deliv: 'late' } });
  // ChatGPT alone linked: not the header assistant's company — no card, no call
  delete mock.st.vault.anthropic; await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const before = mock.aiCalls.length;
  await say(page, 'اقترح عرض للأسبوع الجاي');
  await expect(last().locator('.ai-text')).toContainText('مفيش مخ خارجي مربوط'); await expect(last().locator('[data-ai-consent]')).toHaveCount(0);
  // nothing linked: the same
  mock.st.vault = {}; await page.reload(); await expect(page.locator('#root')).toBeVisible();
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'اقترح عرض للأسبوع الجاي');
  await expect(last().locator('.ai-text')).toContainText('مفيش مخ خارجي مربوط'); await expect(last().locator('[data-ai-consent]')).toHaveCount(0);
  expect(mock.aiCalls.length).toBe(before);
});

// phase 13 decision 23 (owner 10 Nov): the chat keeps a short summary; «تفاصيل» opens the data the assistant read as a report popup with
// «مشاركة» on WhatsApp / email; the panel is dragged by its header and resized from its corner, and every open from the AI button puts it
// back to the medium size right under the button.
test('decision 23: «تفاصيل» opens the read data as a report (chips + tables) shared on WhatsApp or email; the panel drags, resizes and reopens at the medium size under the button', async ({ page }) => {
  await page.addInitScript(() => { window.__ibShareNoChat = true; }); // the wa.me path (a member without customer service — 2026-12-19-share-chat.md)
  await page.setViewportSize({ width: 1280, height: 800 });
  const report = [{ kind: 'orders', data: { period: { from: '2026-11-01', to: '2026-11-10' }, total: 2, totalEgp: 1450, byStatus: { 'جاري التنفيذ': 1, 'قيد الشحن': 1 },
    rows: [{ id: 'x1', number: 180672, customer: 'ريهام صفوت', status: 'جاري التنفيذ', total: 757, delivery: 'late' }, { id: 'x2', number: 181668, customer: 'سلوى زيتوني', status: 'قيد الشحن', total: 693, delivery: 'ok' }] } }];
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'عندك أوردرين في الفترة، واحد منهم متأخر.', actions: [], tools: ['orders'], report } : null);
  await signIn(page, OPS);
  const btn = page.getByRole('button', { name: 'مساعد AI' });
  await btn.click();
  const P = panel(page);
  // opened under the AI button at the medium size, resizable from the corner
  const b0 = await btn.boundingBox(); let p0 = await P.boundingBox();
  expect(Math.abs(p0.y - (b0.y + b0.height + 8))).toBeLessThanOrEqual(2); expect(p0.width).toBeGreaterThan(380); expect(p0.width).toBeLessThanOrEqual(421);
  expect(await P.evaluate((el) => getComputedStyle(el).resize)).toBe('both');
  await ask(page, 'حلل الأوردرات المتأخرة');
  await expect(P.locator('.ai-msg.ai').last()).toContainText('عندك أوردرين في الفترة');
  await P.locator('[data-ai-details]').last().click();
  const r = page.locator('.modal[data-ai-report]');
  await expect(r).toBeVisible();
  await expect(r.locator('.modal-h')).toContainText('تقرير: حلل الأوردرات المتأخرة');
  await expect(r).toContainText('الفترة: 01/11/2026 – 10/11/2026');
  await expect(r.locator('.dt-chip', { hasText: 'العدد' })).toContainText('2');
  await expect(r.locator('th', { hasText: 'رقم الأوردر' })).toBeVisible();
  await expect(r.locator('td', { hasText: 'ريهام صفوت' })).toBeVisible();
  await expect(r.locator('td', { hasText: 'متأخر' })).toBeVisible(); // late → متأخر
  await expect(r.locator('td', { hasText: '180672' })).toBeVisible(); // an order number has no thousands comma
  await expect(r.locator('th', { hasText: 'القيمة (ج.م)' })).toBeVisible(); // a row's total is its amount
  await expect(r.locator('th', { hasText: /^id$/ })).toHaveCount(0);
  // comments decision 30: «مشاركة» is the system's one share popup — the report's table as an Excel / a PDF by WhatsApp, e-mail or a download
  await r.getByRole('button', { name: 'مشاركة' }).click();
  const sh = page.locator('[data-share-modal]');
  await sh.locator('[data-sh-type="excel"]').click(); await sh.locator('[data-sh-via="whatsapp"]').click();
  page.on('popup', (p) => p.close().catch(() => {}));
  const [file] = await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  expect(await file.path()).toBeTruthy(); // the file itself is saved (this browser names an Arabic file «download» — the name asked for is below)
  const shared = await page.evaluate(() => window.__lastShare);
  expect(shared).toMatchObject({ type: 'excel', via: 'whatsapp' }); expect(shared.href.startsWith('https://wa.me/')).toBe(true);
  expect(shared.name).toMatch(/^تقرير حلل الأوردرات المتأخرة.*\.xlsx$/);
  expect(shared.title).toContain('حلل الأوردرات المتأخرة');
  await r.locator('.modal-f').getByRole('button', { name: 'إغلاق' }).click(); await expect(r).toBeHidden();
  // drag by the header: the panel moves with the pointer
  const head = P.locator('.ai-head'); const hb = await head.boundingBox();
  await page.mouse.move(hb.x + 120, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(hb.x - 200, hb.y + 200, { steps: 6 }); await page.mouse.up();
  const p1 = await P.boundingBox(); expect(Math.round(p1.y - p0.y)).toBeGreaterThan(150); expect(Math.round(p0.x - p1.x)).toBeGreaterThan(250);
  // a resize (as the corner handle would) then close and reopen from the button → back to the medium size under the button
  await P.evaluate((el) => { el.style.width = '640px'; el.style.height = '700px'; });
  await P.locator('.ai-head').getByRole('button', { name: 'إغلاق' }).click(); await expect(P).toBeHidden();
  await btn.click(); await expect(P).toBeVisible();
  p0 = await P.boundingBox(); expect(p0.width).toBeLessThanOrEqual(421); expect(Math.abs(p0.y - (b0.y + b0.height + 8))).toBeLessThanOrEqual(2);
  expect(JSON.stringify(mock.aiRuns.map((x) => x.output))).not.toContain('ريهام'); // the report never lands in ai_runs
});

// phase 13 decision 36 (owner 10 Nov — «يقدر يضيف مبتكر أو موظف أو عميل… يسألني على البيانات اللي محتاجها ويفتحلي بيها بوب أب أملاها وبعد
// كده ياخد الأكشن ودايمًا يبعتلي أأكد»; the popup is the confirmation, the dangerous actions are not the assistant's): open_form opens the
// system's own popup filled with the member's values — nothing is written until its own button
test('decision 36: open_form vendor_add opens «إضافة مبتكر» filled — nothing saved until the member saves', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'فتحتلك بوب أب إضافة المبتكر — راجعه واحفظ.', actions: [{ name: 'open_form', input: { form: 'vendor_add', values: { name: 'خزف أسوان', phone: '01012345678', category: 'خزف' } } }] } : null);
  await signIn(page, ADMIN);
  const before = mock.vendors.length;
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'ضيف مبتكر اسمه خزف أسوان رقمه 01012345678');
  await expect(panel(page).locator('.ai-form-link')).toContainText('إضافة مبتكر'); await expect(page.locator('#v-name')).toHaveCount(0); // decision 41: a link, nothing opens by itself
  await openLink(page); // decision 41: the popup opens from the link under the answer
  await expect(page.locator('#v-name')).toHaveValue('خزف أسوان');
  await expect(page.locator('#v-phone')).toHaveValue('01012345678');
  await page.waitForTimeout(300);
  expect(mock.vendors.length).toBe(before); // the popup only — the member's save writes
});

test('decision 36: open_form customer_add / hr_leave / task_add open their forms filled; a viewer without the right gets a note, no popup', async ({ page }) => {
  let next = null; mock.aiAnswer = (action) => (action === 'assistant' ? next : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  next = { text: 'فتحتلك بوب أب العميل.', actions: [{ name: 'open_form', input: { form: 'customer_add', values: { name: 'منة', city: 'طنطا' } } }] };
  await ask(page, 'ضيف عميلة اسمها منة من طنطا');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  const cust = page.locator('.modal[role=dialog]', { hasText: 'إضافة عميل' }).last();
  await expect(cust.locator('#name')).toHaveValue('منة'); await expect(cust.locator('#city')).toHaveValue('طنطا');
  await cust.getByRole('button', { name: 'إلغاء' }).click();
  // owner batch 14 Nov decision 12: no manual task — «إضافة مهمة» opens a team request («طلب جديد») with the title
  next = { text: 'فتحتلك المهمة.', actions: [{ name: 'open_form', input: { form: 'task_add', values: { title: 'مراجعة فواتير' } } }] };
  await ask(page, 'ضيفلي مهمة مراجعة فواتير');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  await expect(page).toHaveURL(/#dashboard/); // Safwat 25 Nov (agent-chat-flows decision 2): over the page the member is on — no page opened behind it
  const req = page.locator('.modal[role=dialog]').last();
  await expect(req.locator('input[value="مراجعة فواتير"]')).toHaveCount(1);
  expect(mock.hr.tasks.some((t) => t.title === 'مراجعة فواتير')).toBe(false);
});

test('decision 36: open_form order_update asks once in a popup, then writes the confirmation; a viewer is told the right is missing', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'فتحتلك التأكيد.', actions: [{ name: 'open_form', input: { form: 'order_update', values: { order: '181668', confirm: 'مؤكد بدون عربون' } } }] } : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'أكّد أوردر 181668 من غير عربون');
  await openLink(page); // decision 41: the popup opens from the link under the answer
  const dlg = page.locator('.modal[role=dialog]', { hasText: 'تحديث الأوردر IB-181668' }).last();
  await expect(dlg).toContainText('مؤكد بدون عربون');
  await dlg.getByRole('button', { name: 'أكّد وسجّل' }).click();
  await expect.poll(() => page.evaluate(() => window.OrdersApp.query({ q: '181668' }, 1).rows[0].confirm)).toBe('مؤكد بدون عربون');
});

test('decision 42: a maker question is answered in the chat without changing the page; «تنزيل Excel» exports the read data; a file found comes as a download link; my words are green with beige text', async ({ page }) => {
  const OPS_ID = '00000000-0000-4000-8000-000000000002'; const FILE = OPS_ID + '/abc-photo.jpg';
  mock.ticketObjects.set(FILE, { type: 'image/jpeg', size: 1000 });
  const report = [{ kind: 'vendor', data: { vendor: 'Art Craft', status: 'active', period: { from: '2026-11-01', to: '2026-11-10' },
    orders: { total: 3, totalEgp: 2100, byStatus: { 'ملغي': 1, 'جاري التنفيذ': 2 }, cancelled: 1, late: 1, rows: [{ number: 180672, status: 'ملغي', total: 700 }] },
    account: { dokanBalance: 3000, deposits: 500, transport: 50, otherMoves: 0, net: 2450 } } },
  { kind: 'files', data: { total: 1, rows: [{ source: 'ticket', ref: FILE, name: 'صورة الكسر.jpg', label: 'مرفق طلب', owner: 'TKT-0007' }] } }];
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'Art Craft عنده 3 أوردرات، واحد ملغي، والصافي 2,450 ج.م. نزّل الصورة من هنا.', tools: ['vendor', 'files'], report,
    actions: [{ name: 'offer_file', input: { source: 'ticket', ref: FILE, name: 'صورة الكسر.jpg' } }] } : null);
  await signIn(page, OPS);
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'حساب Art Craft وعدد الأوردرات الملغية');
  const P = panel(page);
  await expect(P.locator('.ai-msg.ai').last()).toContainText('الصافي 2,450');
  // my bubble: the brand green with the beige text
  const mine = P.locator('.ai-msg.user').last();
  expect(await mine.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color])).toEqual(['rgb(0, 86, 66)', 'rgb(255, 247, 239)']);
  // the page did not move
  await expect(page.locator('.sidebar .nav-item[data-page="dashboard"]')).toHaveAttribute('aria-current', 'page');
  // «تنزيل Excel»: one sheet with the question, the answer and the read data
  await P.locator('[data-ai-excel]').last().click();
  await expect.poll(() => page.evaluate(() => window.__lastExport && window.__lastExport.filename)).toMatch(/^ibtekr-assistant-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect(await page.evaluate(() => window.__lastExport.rows)).toBeGreaterThan(10);
  // the file: a download link signed by the tickets adapter on the click
  const link = P.locator('[data-ai-file="ticket"]');
  await expect(link).toHaveText(/تنزيل «صورة الكسر.jpg»/);
  await link.click();
  await expect.poll(() => page.evaluate(() => window.__opened.length)).toBe(1);
  expect(await page.evaluate(() => window.__opened[0])).toContain('/object/sign/tickets/' + FILE);
  // a file the member cannot open: a note, nothing opened
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'نزّله من هنا.', tools: ['files'], actions: [{ name: 'offer_file', input: { source: 'ticket', ref: '00000000-0000-4000-8000-000000000009/x.pdf', name: 'x.pdf' } }] } : null);
  await ask(page, 'هات x.pdf');
  await P.locator('[data-ai-file="ticket"]').last().click();
  await expect(P.locator('.ai-msg.ai').last()).toContainText('ما قدرتش أجيب الملف');
  expect(await page.evaluate(() => window.__opened.length)).toBe(1);
});

// The owner 15 Nov (docs/superpowers/plans/2026-11-15-assistant-categories.md — «اعملي القسم كذا انجليزي و عربي و جواه قسم فرعي كذا و كذا …
// يبني levels الاقسام الفرعية علي حسب شرحي بس يوريني قبل ما يطبق عشان ممكن اعدل وراه و بعدين اعمل نشر»): plan_categories is a link under
// the answer; it opens «مراجعة الأقسام» on the categories tab — the tree edited, a row added and one taken out — and «نشر على الموقع»
// creates the rows in order through category_create, each child under the id the site gave its parent; a category already on the site
// is used as it is; a refusal stops there and «كمّل النشر» goes on without making anything twice.
test('plan_categories: the review popup edits the tree, then «نشر» creates the main category and what is under it in order', async ({ page }) => {
  const plan = { items: [{ level: 1, en: 'Home Decor', ar: 'ديكور المنزل' }, { level: 2, en: 'Vases', ar: 'فازات' }, { level: 3, en: 'Glass Vases', ar: 'فازات زجاج' }, { level: 2, en: 'Candles', ar: 'شموع' },
    { level: 1, en: 'هدايا', ar: 'هدايا' }, { level: 2, en: 'Gift Boxes', ar: 'علب هدايا' }] };
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'راجع الأقسام من هنا واضغط نشر.', actions: [{ name: 'plan_categories', input: plan }] } : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'اعملي قسم Home Decor ديكور المنزل وجواه Vases وتحتها Glass Vases، و Candles، وتحت هدايا Gift Boxes');
  const link = panel(page).locator('[data-ai-open="category_plan"]');
  await expect(link).toHaveText(/راجع الأقسام \(6\)/);
  expect(mock.categoriesCreated).toEqual([]); // nothing is made by the answer
  await link.click();
  await expect(page).toHaveURL(/#products-cats$/);
  const M = page.locator('.modal').filter({ hasText: 'مراجعة الأقسام' });
  await expect(M).toBeVisible();
  const rows = M.locator('[data-cp-row]');
  await expect(rows).toHaveCount(6);
  expect(await rows.evaluateAll((els) => els.map((el) => el.dataset.cpLevel))).toEqual(['1', '2', '3', '2', '1', '2']);
  await expect(M.locator('[data-cp="en:1"]')).toHaveValue('Home Decor'); await expect(M.locator('[data-cp="ar:3"]')).toHaveValue('فازات زجاج');
  // «هدايا» is already a main category of the site: used as it is, its Arabic name not asked
  await expect(M.locator('[data-cp-tag="5"]')).toHaveText('موجود على الموقع'); await expect(M.locator('[data-cp="ar:5"]')).toBeDisabled();
  await expect(M.locator('[data-cp-sum]')).toHaveText(/هيتعمل 5 أقسام على الموقع \(1 رئيسي · 4 فرعي\) · 1 موجود قبل كده/);
  // he edits behind the assistant: a name, a row out (with nothing under it), a sub-category added under the main one
  await M.locator('[data-cp="en:2"]').fill('Flower Vases');
  await M.locator('[data-cp-del="4"]').click();
  await expect(rows).toHaveCount(5);
  await M.locator('[data-cp-sub="1"]').click();
  await expect(rows).toHaveCount(6);
  expect(await rows.evaluateAll((els) => els.map((el) => el.dataset.cpLevel))).toEqual(['1', '2', '3', '2', '1', '2']); // the new row sits after the main one's subtree
  await expect(M.locator('[data-cp="en:4"]')).toBeFocused();
  // a new row needs both names: nothing is sent
  await M.getByRole('button', { name: 'نشر على الموقع', exact: true }).click();
  await expect(M.locator('[data-cp-err="en:4"]')).toHaveText('اكتب الاسم'); await expect(M.locator('[data-cp-err="ar:4"]')).toHaveText('اكتب الاسم');
  expect(mock.categoriesCreated).toEqual([]);
  await M.locator('[data-cp="en:4"]').fill('Mirrors'); await M.locator('[data-cp="ar:4"]').fill('مرايات');
  // the site refuses one: what was made stays, the rest waits
  mock.catCreateFail = (b) => b.name_en === 'Glass Vases';
  await M.getByRole('button', { name: 'نشر على الموقع', exact: true }).click();
  await expect(M.locator('[data-cp-tag="3"]')).not.toHaveText('');
  await expect(M.getByRole('button', { name: 'كمّل النشر', exact: true })).toBeVisible();
  expect(mock.categoriesCreated.map((c) => [c.name_en, c.name_ar, c.parent])).toEqual([['Home Decor', 'ديكور المنزل', 0], ['Flower Vases', 'فازات', 9504]]);
  await expect(M.locator('[data-cp-tag="1"]')).toHaveText('اتعمل'); await expect(M.locator('[data-cp="en:1"]')).toBeDisabled();
  await expect(page.locator('.busy-pill.err')).toContainText('وقفنا عند «Glass Vases»');
  // «كمّل النشر»: the rest, each under its parent's id — nothing twice; the site's «هدايا» (22) keeps its id for its new child
  mock.catCreateFail = null;
  await M.getByRole('button', { name: 'كمّل النشر', exact: true }).click();
  await expect(M).toBeHidden();
  expect(mock.categoriesCreated.map((c) => [c.name_en, c.name_ar, c.parent])).toEqual([['Home Decor', 'ديكور المنزل', 0], ['Flower Vases', 'فازات', 9504], ['Glass Vases', 'فازات زجاج', 9505], ['Mirrors', 'مرايات', 9504], ['Gift Boxes', 'علب هدايا', 22]]);
  await expect(page.locator('.busy-pill.ok')).toContainText('اتعمل 5 أقسام على الموقع');
  // the categories tab under the popup shows the new tree, opened
  await expect(page.locator('.cat-main[data-cat="9504"] .cat-main-h .cat-name')).toHaveText('Home Decor');
  await expect(page.locator('.cat-sub[data-cat="9506"]')).toContainText('Glass Vases');
  await expect(page.locator('.cat-sub[data-cat="9508"]')).toContainText('Gift Boxes');
  expect(mock.activityRows.filter((r) => r.action === 'product.category.create').length).toBe(5);
});

test('owner 16 Nov — «مراجعة الأقسام»: a square picture per category (pick or drop, × takes it off), sent with its category on «نشر»; a category the site has takes none', async ({ page }) => {
  const plan = { items: [{ level: 1, en: 'Home Decor', ar: 'ديكور المنزل' }, { level: 2, en: 'Vases', ar: 'فازات' }, { level: 1, en: 'هدايا', ar: 'هدايا' }] };
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'راجع الأقسام.', actions: [{ name: 'plan_categories', input: plan }] } : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'اعملي قسم Home Decor وتحته Vases');
  await panel(page).locator('[data-ai-open="category_plan"]').click();
  const M = page.locator('.modal').filter({ hasText: 'مراجعة الأقسام' });
  await expect(M.locator('.cp-head')).toContainText('الصورة');
  await expect(M.locator('[data-cp-img]')).toHaveCount(3);
  await expect(M.locator('[data-cp-img="3"]')).toBeDisabled(); // «هدايا» is on the site already
  const png = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#005642'; x.fillRect(0, 0, 60, 40);
    const b = await new Promise((r) => c.toBlob(r, 'image/png')); return [...new Uint8Array(await b.arrayBuffer())]; });
  const file = { name: 'decor.png', mimeType: 'image/png', buffer: Buffer.from(png) };
  await M.locator('[data-cp-img-input="1"]').setInputFiles(file);
  await expect(M.locator('[data-cp-img="1"] img')).toBeVisible();
  await M.locator('[data-cp-img-input="2"]').setInputFiles(file);
  await expect(M.locator('[data-cp-sum]')).toContainText('2 بصورة');
  await M.locator('[data-cp-img-x="2"]').click(); // taken back off
  await expect(M.locator('[data-cp-img="2"] img')).toHaveCount(0);
  await expect(M.locator('[data-cp-sum]')).toContainText('1 بصورة');
  await M.getByRole('button', { name: 'نشر على الموقع', exact: true }).click();
  await expect(M).toBeHidden();
  expect(mock.categoriesCreated.map((c) => [c.name_en, !!c.image])).toEqual([['Home Decor', true], ['Vases', false]]);
});

test('plan_categories: the tree under a category of the site; a member without «إضافة منتجات» gets a note, no popup', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'راجع الأقسام من هنا واضغط نشر.', actions: [{ name: 'plan_categories', input: { under: 'ديكور', items: [{ level: 1, en: 'Wall Art', ar: 'لوحات' }, { level: 2, en: 'Canvas', ar: 'كانفاس' }] } }] } : null);
  await signIn(page, ADMIN);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'تحت قسم ديكور اعمل Wall Art لوحات وجواه Canvas كانفاس');
  await panel(page).locator('[data-ai-open="category_plan"]').click();
  const M = page.locator('.modal').filter({ hasText: 'مراجعة الأقسام' });
  await expect(M).toBeVisible();
  await expect(M.locator('#cp-under')).toContainText('تحت: ديكور');
  await expect(M.locator('[data-cp-sum]')).toHaveText(/هيتعمل 2 قسم على الموقع \(0 رئيسي · 2 فرعي\)/);
  await M.getByRole('button', { name: 'نشر على الموقع', exact: true }).click();
  await expect(M).toBeHidden();
  expect(mock.categoriesCreated.map((c) => [c.name_en, c.parent])).toEqual([['Wall Art', 15], ['Canvas', 9504]]);
  // accounts: no products.add — the link says so and nothing opens
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.IBAuth.signOut())]); // the sign-out reloads the page (28: SIGNED_OUT → location.reload()): wait for that load, or the next step races the reload
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', 'accounts.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'اعمل قسم Wall Art');
  await panel(page).locator('[data-ai-open="category_plan"]').last().click();
  await expect(panel(page).locator('.ai-msg.ai').last()).toContainText('إضافة الأقسام لصلاحية «إضافة منتجات»');
  await expect(page.locator('.modal')).toHaveCount(0);
  expect(mock.categoriesCreated.length).toBe(2);
});

// ش45 decisions 3 and 4 (the owner 17 Nov — «الايه اي اللي في الهيدر ده المدير»): a programming question goes to the developer's chat
// (the marketing assistants open on it and the question is sent there); a content ask opens «كامبين جديدة» filled — nothing generated
// Safwat 2 Dec (docs/superpowers/plans/2026-12-02-ai-tabs.md — «لو كلمت المدير العام على تاسك يوديني جوه البوب أب للمساعد المسؤول»): the
// handoff opens the assistant's tab inside the header's popup — the member stays on his page (it was «الذكاء الاصطناعي» opening on it)
test('ش45 → Safwat 25 Nov → 2 Dec: the header\'s assistant hands a programming question to the developer — his tab opens inside the popup, he greets the member by name (from «المدير العام») and the request is sent at once', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'حوّلت سؤالك للمبرمج.', actions: [{ name: 'ask_agent', input: { agent: 'dev', question: 'ليه الموقع بطيء على الموبايل؟' } }] } : null);
  mock.mkt.aiAgents.find((a) => a.id === 'dev').access = { ops: ['employee'] }; // 0185: the developer is opened to ops' employees here
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'ليه الموقع بطيء على الموبايل؟');
  await expect(panel(page).getByRole('tab', { name: 'المبرمج الذكي', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#pg-ai')).toBeHidden();
  // the developer greets the member by name and the request is already sent — one call on a new chat
  const host = panel(page).locator('[data-ai-host]');
  await expect(host.locator('[data-mk-greet="dev"]')).toHaveText(/^أهلا يا \S+، عينيا حاضر — «المدير العام» بعتلي طلبك وهبدأ فيه على طول\.$/);
  await expect(host.locator('#mk-ask')).toHaveValue('');
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'agent').map((c) => [c.agent, c.chat]), { timeout: 10000 }).toEqual([['dev', null]]);
  await expect(host).toContainText('سؤالك: ليه الموقع بطيء على الموبايل؟');
  // the manager's own answer is on his tab
  await panel(page).getByRole('tab', { name: 'المدير العام', exact: true }).click();
  await expect(panel(page).locator('.ai-msg.ai').last().locator('.ai-text')).toHaveText('حوّلت سؤالك للمبرمج.');
});

test('ش45: a content ask opens «كامبين جديدة» filled from the header (the goal, the idea, the counts) — nothing saved or generated', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'فتحتلك الكامبين متملّية — راجعها واضغط توليد.', actions: [{ name: 'open_campaign', input: { goal: 'عرض / خصم', idea: 'خصم 20% على المكرمية للشتا', post: 3, carousel: 1, slides: 5, video: 0 } }] } : null);
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'عايز محتوى لعرض المكرمية: 3 بوستات وكاروسيل');
  await expect(page.locator('#pg-marketing')).toBeVisible();
  const pg = page.locator('#pg-marketing');
  await expect(pg.locator('[data-cw-goal] [aria-checked="true"]')).toHaveText('عرض / خصم');
  await expect(pg.locator('textarea').first()).toHaveValue('خصم 20% على المكرمية للشتا');
  expect(mock.mkt.campaigns.length, 'nothing saved').toBe(0);
  expect(mock.mkt.calls.filter((c) => ['marketing', 'campaign', 'campaign_edit', 'video_clip'].includes(c.action)).length, 'nothing generated').toBe(0);
});

test('ش45: a member without marketing gets no developer assistant — the panel says so', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'حوّلت سؤالك للمبرمج.', actions: [{ name: 'ask_agent', input: { agent: 'dev', question: 'سؤال' } }] } : null);
  await signIn(page, 'accounts.dev@ibtekr.local');
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'سؤال برمجة');
  await expect(panel(page)).toContainText('ما قدرتش أفتح المساعد');
  await expect(page.locator('#pg-ai')).toBeHidden();
});

// the owner 17 Nov — «المدير يكون ذكي كفاية لما اديلو مجموعة تاسكات يوزعهم و يقسمهم صح علي الفريق و يبعت تنبيهة للدور»: plan_requests is a
// link under the answer; the review lists each request (the role, the member or the whole role, the priority) and each goes only on its «ابعت»
test('plan_requests: «راجع الطلبات» lists the split requests; one «ابعت» sends one team request, nothing before it', async ({ page }) => {
  const items = [{ title: 'صوّر الكراسي الجديدة', details: 'قبل الخميس', role: 'خدمة العملاء', member: '', priority: 'high' }, { title: 'رد على شكاوى الأسبوع', details: '', role: 'خدمة العملاء', member: '', priority: 'normal' }];
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'قسمتهملك — راجعهم.', actions: [{ name: 'plan_requests', input: { items } }] } : null);
  await signIn(page, ADMIN);
  const n0 = mock.tickets.length;
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'وزّع المهام دي على الفريق');
  const link = panel(page).locator('[data-ai-open="request_plan"]');
  await expect(link).toHaveText(/راجع الطلبات \(2\)/);
  expect(mock.tickets.length).toBe(n0); // nothing sent by the answer
  await link.click();
  const M = page.locator('.modal').filter({ hasText: 'توزيع المهام على الفريق' });
  await expect(M.locator('[data-req-plan="0"]')).toContainText('لـ خدمة العملاء · كل الدور · عالي');
  await M.locator('[data-req-send="0"]').click();
  await expect(M.locator('[data-req-plan="0"] [data-req-result="ok"]')).toContainText('اتبعت');
  expect(mock.tickets.length).toBe(n0 + 1);
  await expect(M.locator('[data-req-plan="1"] [data-req-result]')).toHaveCount(0);
});

// the owner 18 Nov («كل المساعدين يتعاملوا بنفس الطريقة … لو عايزني اختار حاجة يجيبها جوه الشات … لو محتاجين بيانات يديني بوباب»): the
// header's assistant asks with ask_choice — buttons under its answer (the pressed one is the next message) or a popup of fields
test('the owner 18 Nov — ask_choice: the manager\'s options are buttons in the chat, its fields a popup; each answer goes as the next message', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'إيداع ولا سحب؟', actions: [{ name: 'ask_choice', input: { question: 'نوع الحركة', options: ['إيداع', 'سحب'], fields: [] } }] } : null);
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'ساعدني في حاجة'); // not an add / edit / delete (those are the request popup's now — 2026-11-28-ask-popups.md)
  const card = panel(page).locator('[data-ib-ask]').last();
  await expect(card.locator('[data-ib-ask-opt]')).toHaveCount(2);
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'محتاج التفاصيل', actions: [{ name: 'ask_choice', input: { question: 'التفاصيل', options: [], fields: [{ label: 'المبلغ', kind: 'number' }, { label: 'السبب', kind: 'long' }] } }] } : null);
  await card.locator('[data-ib-ask-opt="سحب"]').click();
  await expect.poll(() => mock.aiCalls.filter((c) => c.action === 'assistant').at(-1).turns.at(-1)).toEqual({ role: 'user', text: 'سحب' });
  await expect(panel(page).locator('[data-ib-ask-opt="إيداع"]')).toBeDisabled();
  mock.aiAnswer = () => ({ text: 'تمام.', actions: [] });
  await panel(page).locator('[data-ib-ask-form]').last().click();
  const md = page.locator('[data-ib-ask-popup]');
  await md.locator('#ib-ask-0').fill('500'); await md.locator('#ib-ask-1').fill('مواصلات');
  await md.locator('[data-ib-ask-send]').click();
  await expect.poll(() => mock.aiCalls.filter((c) => c.action === 'assistant').at(-1).turns.at(-1).text).toBe('المبلغ: 500\nالسبب: مواصلات');
});

// The owner 22 Nov («اي مخ خارجي … من غير ما يكون عندوا كل معلومات الشركة»): the outside model gets the message alone first; the data
// kinds it wants go with the same message again at once (system-brain decision 16 — Safwat 30 Nov, «من غير أي سؤال خالص»), said under the answer.
test('the outside model gets the message alone first: an answer that needs data gets the kinds at once — no card; words alone need none; the settings list what never leaves and what was sent', async ({ page }) => {
  mock.aiAnswer = (action, req) => (action !== 'assistant' ? null : /كابشن/.test(req.question) ? { text: 'كابشن: معمولة بالإيد.', actions: [], tools: [] } : { text: 'عندك أوردرين، واحد منهم متأخر.', actions: [], tools: ['orders', 'sales'] });
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  const last = panel(page).locator('.ai-msg.ai').last(); const calls = () => mock.aiCalls.filter((c) => c.action === 'assistant' && c.mode === 'chat');
  // the message alone first (no context, no data kind) — it names orders and sales: the same message again at once with those kinds
  await say(page, 'حلل أداء الشهر ده وقولي رأيك');
  // Safwat 15 Dec: «المبيعات» is sensitive — a card asks first («وافق» / «لأ»), the orders go with it without asking
  const consent = panel(page).locator('[data-ib-ask]').last(); await expect(consent).toContainText('محتاج يشوف: المبيعات'); expect(calls().length).toBe(1);
  await consent.locator('[data-ib-ask-opt="وافق"]').click();
  await expect(last.locator('.ai-text')).toHaveText('عندك أوردرين، واحد منهم متأخر.'); await expect(last.locator('[data-ai-src]')).toHaveText('الرد من Claude');
  await expect(last.locator('[data-ai-shared]')).toHaveAttribute('data-ai-shared', 'orders sales'); await expect(last.locator('[data-ai-shared]')).toHaveText('اتبعتله: رسالتك + الأوردرات · المبيعات');
  await expect(panel(page).locator('[data-ai-need], [data-ai-share], [data-ai-consent]')).toHaveCount(0);
  await expect(panel(page).locator('.ai-msg.user', { hasText: 'حلل أداء الشهر ده وقولي رأيك' })).toHaveCount(1); // the question once
  expect(calls().length).toBe(2); expect(calls()[0].share).toEqual([]); expect(calls()[0].context).toEqual({}); expect(calls()[0].turns.map((t) => t.text)).toEqual(['حلل أداء الشهر ده وقولي رأيك']);
  expect(calls()[1].share).toEqual(['orders', 'sales']); expect(calls()[1].turns.map((t) => t.text)).toEqual(['حلل أداء الشهر ده وقولي رأيك']);
  // words alone: no data, and the line says the message went alone; the earlier answer (with its numbers) is not passed on
  await say(page, 'اكتبلي كابشن لمنتج جديد');
  await expect(last.locator('.ai-text')).toHaveText('كابشن: معمولة بالإيد.'); await expect(last.locator('[data-ai-shared]')).toHaveText('اتبعتله: رسالتك بس — من غير بيانات من السيستم');
  expect(calls().length).toBe(3); expect(calls()[2].share).toEqual([]); expect(calls()[2].turns.map((t) => t.text)).toEqual(['اكتبلي كابشن لمنتج جديد']);
  // the log: the company and the kinds only
  await expect.poll(() => mock.activity.filter((a) => a.action === 'assistant.share').map((a) => a.new_value)).toEqual(['claude · orders, sales']);
  // the settings: what never leaves, and the last send
  await page.keyboard.press('Escape'); await page.evaluate(() => { location.hash = 'settings-ai'; });
  const card = page.locator('[data-brain-share]'); await expect(card).toContainText('المخ الخارجي بياخد رسالتك الأول'); await expect(card).toContainText('بيسألك عليهم الأول');
  await expect(card.locator('[data-bs-never] li')).toHaveText(['تليفونات العملاء', 'عناوين العملاء', 'الحسابات البنكية', 'المرتبات', 'نسب العمولة', 'المفاتيح والباسوردات']);
  await expect(card.locator('[data-bs-log]')).toHaveCount(1); await expect(card.locator('[data-bs-log]')).toContainText('Claude'); await expect(card.locator('[data-bs-log]')).toContainText('الأوردرات · المبيعات');
});

// The owner 22 Nov — «الفلتر بالكلام علي الداتا عيزو يبقا من ضمن السيستم»: a list of another page filtered by words — the system opens the
// list's tab and works its own «فلتر» (the choices the words name) and «بحث» (the words that are no choice); no model is called.
test('a list filtered by words: the makers by their status, then by a word searched — the page\'s own filter and search, said back with the count, from the system', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  const last = panel(page).locator('.ai-msg.ai').last(); const makers = mock.vendors.filter((v) => !v.archived_at);
  const inactive = makers.filter((v) => v.status === 'inactive').length; const active = makers.filter((v) => v.status === 'active');
  await say(page, 'اعرض المبتكرين الموقوفين');
  await expect(last.locator('.ai-text')).toHaveText('فلترت المبتكرين: الحالة = غير نشط — ' + inactive + ' مبتكر.'); await expect(last.locator('[data-ai-src]')).toHaveText('من السيستم');
  await expect(page.locator('main.content:not([hidden]) [data-fm-btn="vendors"]')).toBeVisible(); await expect(page.locator('main.content:not([hidden]) [role=tab][aria-selected=true]').first()).toContainText('سجل المبتكرين');
  await expect(page.locator('main.content:not([hidden]) [data-fm-btn="vendors"]')).toHaveAttribute('aria-label', /1 مختار/);
  // a word that is no choice of the filter is searched for in the table, inside what the filter left
  const name = active[0].name; await say(page, 'اعرض المبتكرين النشطين ' + name.split(' ')[0]);
  await expect(last.locator('.ai-text')).toHaveText(new RegExp('^فلترت المبتكرين: الحالة = نشط، وبحثت عن «' + name.split(' ')[0] + '» — \\d+ صف\\.$'));
  await expect(page.locator('main.content:not([hidden]) [data-tq-row] input')).toHaveValue(name.split(' ')[0]);
  // nothing the filter knows and nothing to search: the page is open, and the system says so
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model was called').toBe(0);
});

// The owner 22 Nov — «لو طلبت حساب مبتكر منتج او موظف او تقرير معين»: the system reads it out itself — the numbers the pages hold,
// in the chat, with «تفاصيل» and «تنزيل Excel» — no model called and the page left where it was.
test('read-outs from the system: a maker\'s account, a period\'s orders and expenses, a product and a member — in the chat, no model, the page unchanged', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  const last = panel(page).locator('.ai-msg.ai').last(); const hash = await page.evaluate(() => location.hash);
  const maker = mock.vendors.find((v) => !v.archived_at && v.status === 'active');
  await say(page, 'حساب ' + maker.name);
  await expect(last.locator('.ai-text')).toHaveText(new RegExp('^حساب ' + maker.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ': .*أوردراته المفتوحة \\d+')); await expect(last.locator('[data-ai-src]')).toHaveText('من السيستم');
  await expect(last.locator('[data-ai-details]')).toBeVisible();
  await say(page, 'كام أوردر الشهر ده'); await expect(last.locator('.ai-text')).toHaveText(/^أوردرات .+: \d+ أوردر بإجمالي [\d,]+ ج\.م — مكتمل \d+، ملغي \d+، محتاج إجراء \d+\.$/);
  await say(page, 'مصروفات الشهر ده'); await expect(last.locator('.ai-text')).toHaveText(/^مصروفات .+: المصروفات [\d,]+ ج\.م في \d+ حركة/);
  // «تفاصيل»: the part the system built — its chips and its table
  await last.locator('[data-ai-details]').click(); const modal = page.locator('.modal').last();
  await expect(modal).toContainText('المصروفات'); await expect(modal).toContainText('عدد الحركات'); await modal.getByRole('button', { name: 'إغلاق' }).last().click(); await expect(page.locator('.modal')).toHaveCount(0);
  // a product by a word of its name or its SKU; several that fit are asked about
  const prod = (mock.products || []).find((p) => p.sku && p.lang !== 'ar');
  if (prod) { await say(page, 'المنتج ' + prod.sku); await expect(last.locator('.ai-text')).toContainText('(' + prod.sku + '): السعر'); }
  await say(page, 'المنتج zzzznothing'); await expect(last.locator('.ai-text')).toHaveText(/^مالقيتش منتج بـ «zzzznothing»/);
  // a member of the team by a word of the name
  const me = await page.evaluate(() => window.IBHR.everyone()[0].name);
  await say(page, 'الموظف ' + me); await expect(last.locator('.ai-text')).toHaveText(/الدور .*، الحالة .*، رصيد الإجازات \d+ يوم.* طلبات موارد بشرية مستنية: \d+، طلبات فريق معاه: \d+\.$/);
  expect(await page.evaluate(() => location.hash), 'the page did not move').toBe(hash);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model was called').toBe(0);
});

// The owner 22 Nov — «كل الاكشنز اللي ليها علاقة بالسيستم ادخال او اخراج او تعديل بيانات»: an add or an edit said in words opens the
// system's own popup filled, from the system — no model called, nothing written until the popup's own button.
test('add / edit by words from the system: a customer, a team request, an expense, an order to confirm — the popup filled, no model, nothing written before its button', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  const last = panel(page).locator('.ai-msg.ai').last(); const writes = () => [(mock.cs && mock.cs.customers) || [], mock.tickets || [], (mock.acc && mock.acc.acc_expenses) || []].map((x) => x.length).join(',') + '|' + mock.orders.map((x) => x.status + x.confirm).join(''); // the rows the popups would write
  const w0 = writes();
  await say(page, 'ضيف عميل أحمد سامي 01001234567 من طنطا'); await expect(last.locator('[data-ai-src]')).toHaveText('من السيستم'); await openLink(page);
  const cust = page.locator('.modal[role=dialog]', { hasText: 'إضافة عميل' }).last();
  await expect(cust.locator('#name')).toHaveValue('أحمد سامي'); await expect(cust.locator('#phone')).toHaveValue('01001234567'); await expect(cust.locator('#city')).toHaveValue('طنطا');
  await cust.getByRole('button', { name: 'إلغاء' }).click();
  await say(page, 'افتح طلب الطابعة بايظة عاجل'); await openLink(page); await expect(page).toHaveURL(/#dashboard/); // decision 9: over the page
  const req = page.locator('.modal[role=dialog]').last(); await expect(req.locator('input[value="الطابعة بايظة"]')).toHaveCount(1); await req.getByRole('button', { name: 'إلغاء' }).click();
  await say(page, 'سجل مصروف 500 كهربا'); await expect(last.locator('.ai-form-link')).toContainText('سحب — المصروفات'); await openLink(page);
  const exp = page.locator('.modal[role=dialog]').last(); await expect(exp.locator('#f-amount')).toHaveValue('500'); await expect(exp.locator('#f-details')).toHaveValue('كهربا'); await exp.getByRole('button', { name: 'إلغاء' }).click();
  // an order: with a deposit or without is asked; a cancel is sent to the orders page (its reason)
  const o = mock.orders.find((x) => !x.deleted_at && x.status === 'جاري التنفيذ'); const no = String(o.woo_order_id || o.number || o.id).replace(/\D/g, '');
  await say(page, 'أكد الأوردر ' + no); await expect(last.locator('.ai-text')).toHaveText('تأكيد الأوردر #' + no + ' — بعربون ولا من غير؟'); await expect(last.locator('[data-ai-pick] button')).toHaveText(['مؤكد بعربون', 'مؤكد بدون عربون']);
  await say(page, 'خلي الأوردر ' + no + ' ملغي'); await expect(last.locator('.ai-text')).toHaveText(new RegExp('^الإلغاء والاسترجاع والفشل ليهم بوب أب بسبب — افتح الأوردر #' + no));
  expect(writes(), 'nothing was written').toBe(w0);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model was called').toBe(0);
});

// the system first (2026-11-22-system-brain.md decision 14): the orders' «فلتر بالذكاء الاصطناعي» is the system's own parser when it took
// anything from the description — no model; a description it took nothing from goes to the model alone, without the makers' names
test('the orders filter by description: the system\'s own parser first (no model); only what it took nothing from is asked of the model — the words alone, never the makers\' names', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'orders'; }); await expect(page.locator('#orders')).toBeVisible(); await expect.poll(() => page.evaluate(() => !!(window.IbtekrApp && window.IbtekrApp.aiFilter))).toBe(true);
  const run = (text) => page.evaluate((t) => window.IbtekrApp.aiFilter(t), text);
  const calls = () => mock.aiCalls.filter((c) => c.action === 'assistant' && c.mode === 'filter');
  const a = await run('الأوردرات المتأخرة وأكتر من 5000');
  expect(a.mode).toBe('local'); expect(a.filter.items.map((x) => x.f)).toEqual(['deliv', 'tot']); expect(calls().length).toBe(0);
  mock.aiAnswer = (action, b) => (action === 'assistant' && b.mode === 'filter' ? { text: '', actions: [{ name: 'set_filter', input: { op: 'and', items: [{ f: 'note', op: 'has', v: 'هدية' }] } }] } : null);
  const b = await run('اللي عليها ملحوظة هدية');
  expect(b.mode).toBe('ai'); expect(b.filter.items).toEqual([{ f: 'note', op: 'has', v: 'هدية' }]);
  expect(calls().length).toBe(1); expect(calls()[0].context.vendors).toEqual([]); expect(calls()[0].turns).toEqual([{ role: 'user', text: 'اللي عليها ملحوظة هدية' }]);
});

// agent-chat-flows decision 6 (Safwat 28 Nov — «كمل الباقي»): the header's assistant walks the same steps as the assistants' chat —
// an add / edit said without what its popup needs = the step card in the panel, then the system's popup filled over the page; a new
// message ends the steps not finished; a member without the right is told, no card
test('decision 6: «سجل عربون» in the header — the step card in the panel, the maker and the amount, then the accounts\' popup filled over the page; nothing written, no model', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'سجل عربون');
  const card = panel(page).locator('[data-cf="makerMove"]'); await expect(card).toBeVisible();
  await expect(panel(page).locator('.ai-msg.ai').last().locator('[data-ai-src]')).toHaveText('من السيستم');
  await expect(card.locator('[data-cf-done="type"]')).toContainText('عربون');
  await card.locator('#cf-maker').click(); await page.getByRole('option', { name: 'Art Craft', exact: true }).click();
  await card.locator('[data-cf-in]').fill('250'); await card.locator('[data-cf-in]').press('Enter');
  await card.locator('[data-cf-skip="note"]').click();
  await card.locator('[data-cf-open="makerMove"]').click();
  const m = page.locator('.modal[role=dialog]').last(); await expect(m).toContainText('سحب من رصيد المبتكر');
  await expect(m.locator('#f-vendor')).toContainText('Art Craft'); await expect(m.locator('#f-amount')).toHaveValue('250');
  await expect(page).toHaveURL(/#dashboard/); // over the page the member is on
  await m.getByRole('button', { name: 'إلغاء' }).click();
  // a new message ends the steps not finished
  // the card puts the focus in its own box on its next frame: the next message is typed after that, else its Enter lands in the card's
  // box and is never sent (CI 30 Nov — the test typed inside that frame)
  await say(page, 'عدل منتج'); const c2 = panel(page).locator('[data-cf="productEdit"]'); await expect(c2).toBeVisible(); await expect(c2.locator('#cf-in')).toBeFocused();
  await say(page, 'افتح الأوردرات'); await expect(panel(page).locator('[data-cf="productEdit"]')).toHaveCount(0); await expect(panel(page).locator('[data-ai-flow-off]')).toHaveCount(1);
  expect((mock.acc && mock.acc.acc_vendor_moves || []).length).toBe(0);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model').toBe(0);
});

test('decision 6: a member without the accounts\' «إضافة» asking for a maker\'s money in the header is told it is not his — no card', async ({ page }) => {
  await signIn(page, 'vf.dev@ibtekr.local'); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'سجل عربون');
  await expect(panel(page).locator('.ai-msg.ai').last()).toContainText('مش من صلاحياتك'); await expect(panel(page).locator('[data-cf]')).toHaveCount(0);
});

// ask-popups decision 1 (Safwat 28 Nov): a report asked in the header = the same link and popup; the sales / expenses read-outs stay the engine's
test('ask popups A: «تقرير الأوردرات المتأخرة» in the header — the link, the popup filled, «ابعت», then «افتح التقرير»; «تقرير المبيعات» stays the system\'s read-out', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'تقرير الأوردرات المتأخرة');
  const last = () => panel(page).locator('.ai-msg.ai').last();
  await expect(last()).toContainText('املا التفاصيل من اللينك ده'); await last().locator('[data-ai-rep-ask]').click();
  const pop = page.locator('[data-rq]'); await expect(pop.locator('#rq-st-0')).toContainText('متأخر');
  await pop.locator('[data-rq-send]').click();
  await expect(panel(page).locator('.ai-msg.user').last()).toContainText('تقرير: الأوردرات الرئيسية › حالة التأخير › متأخر');
  await expect(last()).toContainText('البيانات جاهزة في اللينك ده'); await last().locator('[data-ai-rep-open]').click();
  await expect(page.locator('[data-rq-report]')).toBeVisible(); await page.locator('[data-rq-report]').getByRole('button', { name: 'اقفل' }).click();
  await say(page, 'تقرير المبيعات الشهر ده'); await expect(last().locator('[data-ai-rep-ask]')).toHaveCount(0);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model').toBe(0);
});

// ask-popups decision 2 (phase B): the header's assistant asks the same way — the kind and the element, then the steps in its panel
test('ask popups B: «عايز أعدّل» in the header — the popup, «منتج» = the product-edit steps in the panel; a viewer gets «مش من صلاحياتك»', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'عايز أعدّل');
  const last = () => panel(page).locator('.ai-msg.ai').last();
  await expect(last()).toContainText('املا البيانات دي من اللينك ده'); await last().locator('[data-ai-rqa-ask]').click();
  const pop = page.locator('[data-rqq]'); await pop.locator('[data-rqq-opt="element:product"]').click(); await pop.locator('[data-rqq-go]').click();
  await expect(panel(page).locator('.ai-msg.user').last()).toContainText('طلب: تعديل منتج');
  await expect(panel(page).locator('[data-cf="productEdit"]')).toBeVisible();
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model').toBe(0);
});

// «كيف / خطوات…» (2026-11-28-faults-howto.md, phase B): the header's assistant answers the same way, from the system — «إزاي» / «how»
// itself is the teacher's live tour now (2026-11-28-teacher.md decision 2 — tests/e2e/teacher.spec.mjs)
test('«كيف…» in the header — «كيف أعمل تصميم جديد» = the campaign\'s steps with their screens, no model', async ({ page }) => {
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await say(page, 'كيف أعمل تصميم جديد');
  const card = panel(page).locator('.ai-msg.ai').last().locator('[data-howto="add.design"]');
  await expect(card).toBeVisible(); await expect(card.locator('[data-ht-step]')).toHaveCount(2); await expect(card).toContainText('ابدأ كامبين');
  await expect.poll(() => card.locator('img').first().evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(100);
  expect(mock.aiCalls.filter((c) => c.action === 'assistant').length, 'no model').toBe(0);
});

// Safwat 15 Dec (2026-12-15-assistants-consent-learning.md decision 3): what the system does not understand = «قصدك: …؟» from the
// system's own requests; the pick is learned (the next time the same words go straight to it), «لأ، حاجة تانية» = the outside AI and
// the admin's list
test('«قصدك: …؟»: a pick is learned and runs; the same words next time need no question; «لأ، حاجة تانية» goes to the outside AI', async ({ page }) => {
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'رد من بره.', actions: [], tools: [] } : null);
  await signIn(page, ADMIN); await page.getByRole('button', { name: 'مساعد AI' }).click();
  const calls = () => mock.aiCalls.filter((c) => c.action === 'assistant' && c.mode === 'chat');
  await say(page, 'فلوس الصنايعية');
  const card = panel(page).locator('[data-ib-ask]').last(); await expect(card).toContainText('قصدك');
  await expect(card.locator('[data-ib-ask-opt="افتح حسابات المبتكرين"]')).toBeVisible(); expect(calls().length).toBe(0);
  await card.locator('[data-ib-ask-opt="افتح حسابات المبتكرين"]').click();
  await expect.poll(() => (mock.aiPhrases || []).map((x) => [x.phrase, x.meaning, x.status])).toEqual([['فلوس الصنايعيه', 'افتح حسابات المبتكرين', 'learned']]);
  await expect(page).toHaveURL(/#(vendors|accounts)/);
  // the same words again: straight to it, no question and no outside AI
  const asks0 = await panel(page).locator('[data-ib-ask]').count();
  await page.evaluate(() => { location.hash = '#dashboard'; }); await expect(page).toHaveURL(/#dashboard/);
  await say(page, 'فلوس الصنايعية'); await expect(page).toHaveURL(/#(vendors|accounts)/);
  await expect(panel(page).locator('[data-ib-ask]')).toHaveCount(asks0); expect(calls().length).toBe(0);
  // «لأ، حاجة تانية»: the outside AI, and the words wait in the admin's list
  await say(page, 'فلوس النقل للمخزن');
  await panel(page).locator('[data-ib-ask]').last().locator('[data-ib-ask-opt="لأ، حاجة تانية"]').click();
  await expect(panel(page).locator('.ai-msg.ai').last().locator('.ai-text')).toHaveText('رد من بره.');
  expect(calls().at(-1).turns.at(-1).text).toBe('فلوس النقل للمخزن');
  await expect.poll(() => (mock.aiPhrases || []).filter((x) => x.status === 'review').map((x) => x.phrase)).toEqual(['فلوس النقل للمخزن']);
});

test('AM-004 v3: «إحنا محتاجين نبيع بكام» comes back as a sheet — the plan\'s own tables with Arabic headers, the break-even above them, and the file', async ({ page }) => {
  // the accountant's plan read, as the server hands it over (0438 — planData): the period's own figures, the recommendation, the break-even
  const data = {
    today: '2027-01-02', period: { from: '2002-12-01', to: '2002-12-31' }, horizon: { from: '2027-01-03', to: '2027-02-01', days: 30 },
    actual: { inflow: 2000, outflow: 0, net: 2000, marginPct: 20, orders: 10, sales: 10000,
      months: [{ month: '2002-11', inflow: 2000, outflow: 3700, net: -1700 }],
      range: { months: 1, outflowMin: 3700, outflowAvg: 3700, outflowMax: 3700, inflowMin: 2000, inflowAvg: 2000, inflowMax: 2000 },
      lines: [{ line: 'الإعلانات', kind: 'variable', months: [0, 0, 1000], avg: 1000 }, { line: 'المرتبات', kind: 'fixed', months: [0, 0, 2400], avg: 2400 }] },
    recommended: { lines: [{ line: 'الإعلانات', amount: 1000, rule: 'avg_months', from: 1000, deferrable: false, deferAmount: 0 },
      { line: 'المرتبات', amount: 2400, rule: 'avg_months', from: 2400, deferrable: false, deferAmount: 0 }],
      inflowBasis: 2000, inflowBasisMonths: '2002-09 – 2002-11', plannedOutflow: 3700, headroom: -1700, covers: false, cutNeeded: 1700,
      deferrableTotal: 0, afterDefer: -1700, cutFirst: [] },
    breakEven: { basis: 'avg_months', from: '2002-09', to: '2002-11', months: 1, coverTotal: 3400,
      coverLines: [{ line: 'المرتبات', amount: 2400 }, { line: 'الإعلانات', amount: 1000 }], perOrderCosts: 300,
      margin: { contributionPct: 0.17, perOrder: 170, avgOrder: 1000, orders: 10, sales: 10000, contribution: 1700 },
      sales: 20000, orders: 20, above: -10000, profit: -1700, partial: false, note: 'التعادل = اللي لازم يتغطى ÷ مساهمة الأوردر' },
    upcoming: [], missing: ['مصاريف بوابات الدفع مش مسجلة في أي جدول'], rules: ['avg_months: كل بند = متوسط التلات شهور'],
  };
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'محتاجين نبيع بـ 20,000 ج.م في الشهر — يعني 20 أوردر، إحنا في 10.', actions: [], tools: ['plan'], report: [{ kind: 'plan', data }] } : null);
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const P = panel(page);
  await ask(page, 'إحنا محتاجين نبيع بكام؟');
  await expect(P.locator('.ai-msg.ai').last()).toContainText('20 أوردر');
  await P.locator('[data-ai-details]').last().click();
  const r = page.locator('.modal[data-ai-report]');
  await expect(r).toBeVisible();
  await expect(r.locator('.modal-h')).toContainText('تقرير: إحنا محتاجين نبيع بكام؟');
  await expect(r).toContainText('خطة الصرف'); // the kind's own name, not the raw key
  await expect(r.locator('.dt-chip', { hasText: 'اللي لازم يتغطى (ج.م)' })).toContainText('3,400');
  await expect(r.locator('.dt-chip', { hasText: 'الشهر واقف فين من التعادل' })).toContainText('-10,000');
  await expect(r.locator('th', { hasText: 'البند' }).first()).toBeVisible();
  await expect(r.locator('.dt-chip', { hasText: 'الخطة — الخارج (ج.م)' })).toContainText('3,700'); // an Arabic label, never `plannedOutflow`
  await expect(r.locator('td', { hasText: 'الإعلانات' }).first()).toBeVisible();
  // and the sheet leaves the chat as a file
  await expect(r.getByRole('button', { name: 'تنزيل Excel' })).toBeVisible();
});

// AM-012 v2 (answer-AM-012-v1, notes 9, 10 and 12): any answer's data is a sheet — a table per kind, its own search and pick
// filters above it, «تنزيل Excel» and «مشاركة» taking the rows the filter left, and the filters gone when the popup closes.
test('a report is a sheet: each table searches on its own, Excel takes the filtered rows, and the filters go on close', async ({ page }) => {
  const report = [
    { kind: 'buyers', data: { period: { from: '2026-12-01', to: '2026-12-31' }, filters: { confirm: 'الكل', customer: 'الكل' },
      summary: { orders: 2, buyers: 2, totalEgp: 1500, withDeposit: 1, withoutDeposit: 1, unconfirmed: 0, firstBuyers: 1, repeatBuyers: 1 },
      rows: [{ name: 'منى', phone: '010••••0001', order: 'IB-1001', total: 1000, deposit: 200, date: '2026-12-02', confirm: 'مؤكد بعربون', status: 'مكتمل', buyer: 'repeat', ordersAll: 3, paid: 'deposit' },
        { name: 'أحمد', phone: '010••••0002', order: 'IB-1002', total: 500, deposit: 0, date: '2026-12-03', confirm: 'مؤكد بدون عربون', status: 'قيد الشحن', buyer: 'first', ordersAll: 1, paid: 'nodeposit' }],
      more: false, phoneShown: 'masked' } },
    { kind: 'orders', data: { period: { from: '2026-12-01', to: '2026-12-31' },
      rows: [{ id: 1, number: 180672, customer: 'ريهام صفوت', status: 'مكتمل', total: 757 },
        { id: 2, number: 181668, customer: 'سلوى زيتوني', status: 'قيد الشحن', total: 693 }] } },
  ];
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'شيت المشترين جاهز — صفين.', actions: [], tools: ['buyers', 'orders'], report } : null);
  await signIn(page, OPS); await page.getByRole('button', { name: 'مساعد AI' }).click();
  await ask(page, 'حضّر لي شيت بالعملاء اللي دفعوا بعربون');
  const P = panel(page);
  await expect(P.locator('[data-ai-details]').last()).toBeVisible();
  await P.locator('[data-ai-details]').last().click();
  const r = page.locator('.modal[data-ai-report]');
  await expect(r).toBeVisible();
  await expect(r.locator('[data-air-tbl]')).toHaveCount(2); // a table per kind
  const t1 = r.locator('[data-air-tbl]').nth(0); const t2 = r.locator('[data-air-tbl]').nth(1);
  await expect(t1.locator('tbody tr')).toHaveCount(2); await expect(t2.locator('tbody tr')).toHaveCount(2);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-1440.png' }); await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: process.env.SHOT + '-390.png' }); await page.setViewportSize({ width: 1440, height: 900 }); }
  // the whole sheet, before any filter
  await r.getByRole('button', { name: 'تنزيل Excel' }).click();
  const all = await page.evaluate(() => window.__lastExport && window.__lastExport.rows);
  // note 9: the search is the table's own — typing in the second table filters the second one and the caret stays in its box
  await t2.locator('[data-air-q]').fill('سلوى');
  await expect(t2.locator('tbody tr')).toHaveCount(1);
  await expect(t1.locator('tbody tr')).toHaveCount(2);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-air-q') !== null)).toBe(true);
  await expect(t2.locator('[data-air-n]')).toHaveText('1 من 2');
  // the download is what the filters left, not the whole table
  await r.getByRole('button', { name: 'تنزيل Excel' }).click();
  const kept = await page.evaluate(() => window.__lastExport && window.__lastExport.rows);
  expect(kept).toBeLessThan(all);
  // «مشاركة» is the system's one share popup, on the same rows
  await r.getByRole('button', { name: 'مشاركة' }).click();
  await expect(page.locator('[data-share-modal]')).toBeVisible();
  await page.locator('[data-share-modal]').getByRole('button', { name: 'إغلاق' }).first().click().catch(() => {});
  // note 10: closing the sheet clears its filters — opening it again shows every row, with an empty search
  await r.locator('.modal-f').getByRole('button', { name: 'إغلاق' }).click(); await expect(r).toBeHidden();
  await P.locator('[data-ai-details]').last().click();
  const r2 = page.locator('.modal[data-ai-report]');
  await expect(r2).toBeVisible();
  await expect(r2.locator('[data-air-tbl]').nth(1).locator('tbody tr')).toHaveCount(2);
  await expect(r2.locator('[data-air-tbl]').nth(1).locator('[data-air-q]')).toHaveValue('');
});

// AM-010 v4 (Claude 2 Jan 2027 — comment 10): «إيه أكتر سبب مرتجع؟» — the reasons come back as a sheet with Arabic names: each kind
// counted on its own, the reason in the team's own words, and the orders that closed with nothing written named — never a guess.
test('AM-010 v4: «إيه أكتر سبب مرتجع؟» comes back as a sheet — the reasons by kind, the most frequent first, and the orders with nothing written', async ({ page }) => {
  const data = {
    period: { from: '2026-12-01', to: '2026-12-31' },
    basis: 'السبب من سجل المرتجعات والإلغاءات (returns) — بيتكتب لما حالة الأوردر أو السطر بتتغيّر بسبب.',
    totals: { cancel: 4, refund: 3, itemToStock: 2, itemToVendor: 1, ordersClosed: 9, withoutReason: 2 },
    cancel: { count: 4, withoutReason: 1, missingSample: ['IB-2210'],
      byReason: [{ reason: 'العميل مش بيرد / مش متاح', count: 2, orders: 2 }, { reason: 'أوردر مكرر', count: 1, orders: 1 }] },
    refund: { count: 3, withoutReason: 1, missingSample: ['IB-2211'],
      byReason: [{ reason: 'العميل رفض الاستلام', count: 2, orders: 2 }, { reason: 'فيه عيب', count: 1, orders: 1 }] },
    items: { count: 3, byReason: [{ kind: 'item_to_stock', reason: 'العميل رفض الاستلام', count: 2, orders: 1 }] },
    recent: [{ order: 'IB-2212', kind: 'order_cancel', label: 'سبب الإلغاء', reason: 'أوردر مكرر', date: '2026-12-28' }],
  };
  mock.aiAnswer = (action) => (action === 'assistant' ? { text: 'أكتر سبب إلغاء «العميل مش بيرد» (٢)، وأكتر سبب استرجاع «رفض الاستلام» (٢).', actions: [], tools: ['returns'], report: [{ kind: 'returns', data }] } : null);
  await signIn(page, OPS);
  await page.getByRole('button', { name: 'مساعد AI' }).click();
  const P = panel(page);
  await ask(page, 'إيه أكتر سبب مرتجع؟');
  await expect(P.locator('.ai-msg.ai').last()).toContainText('العميل مش بيرد');
  await P.locator('[data-ai-details]').last().click();
  const r = page.locator('.modal[data-ai-report]');
  await expect(r).toBeVisible();
  await expect(r).toContainText('أسباب المرتجعات والإلغاءات'); // the kind's Arabic name, not `returns`
  await expect(r).toContainText('حسب السبب'); // the reasons table, in Arabic
  await expect(r).toContainText('من غير سبب مسجّل'); // what closed with nothing written, said in words
  await expect(r.locator('td', { hasText: 'العميل مش بيرد' }).first()).toBeVisible();
  await expect(r.locator('td', { hasText: 'العميل رفض الاستلام' }).first()).toBeVisible(); // the return's reason, apart from the cancellation's
  await expect(r).toContainText('IB-2210'); // the order that closed with no reason is named, never given one
  await expect(r.getByRole('button', { name: 'تنزيل Excel' })).toBeVisible();
});
