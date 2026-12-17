import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The owner 22 Nov («يبقوا اذكية كفاية من غير مخ خارجي … و يديوني معلومات حقيقة ١٠٠٪ و لو احتاجوا مخ خارجي يسالوني و كل واحد متخصص في
// الحتة بتاعتوا» · «المدير العام … يوجهة المستخدم للموظف الصح»): an assistant's chat answers from the system first — a number of its
// speciality as the server counted it, another assistant's handed over, a money entry as the system's popup — each kept in the
// chat and marked with the assistant's name (Safwat 25 Nov — «بدل من السيستم يبقا اسم المساعد»). What the system does not take goes to the assistant's outside
// AI at once (system-brain decision 16 — no card): the message alone first, then the data kinds it wants with it, said under the answer. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { agentRules: true, tickets: [{ id: 1, type: 'internal', title: 'عاجل', description: '', priority: 'urgent', assignee_role: 'مدير النظام', status: 'open' }] });
  mock.st.vault.anthropic = JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) }); mock.st.vault.openai = JSON.stringify({ key: 'sk-' + 'o'.repeat(40) });
  mock.mkt.siteChecks = [{ kind: 'pagespeed', checked_at: new Date().toISOString(), data: { score: 41 } }, { kind: 'wp_updates', checked_at: new Date().toISOString(), data: { updates: 0 } }];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai');
async function openAi(page, tab, as) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', as || ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="ai"]').click(); await expect(pg(page)).toBeVisible();
  // the tab is drawn selected in the same render as its own box: the box of the tab before it is there already, and a message typed
  // into that one is the other assistant's draft (CI 1370 / 1372 on 23 Nov: the first message went nowhere)
  await pg(page).getByRole('tab', { name: new RegExp(tab) }).click(); await expect(pg(page).getByRole('tab', { name: new RegExp(tab), selected: true })).toBeVisible();
  await expect(pg(page).locator('#mk-ask')).toBeVisible();
}
const send = async (page, text) => { await pg(page).locator('#mk-ask').fill(text); await pg(page).locator('[data-mk-ask]').click(); };
const lastAns = (page) => pg(page).locator('.mk-msg.ai[data-mk-turn]').last();
const asks = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.action === 'agent');

test('a number of its speciality is answered by the system — no model called, the answer kept in the chat and marked; a status ask lists what it watches', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'إيه سرعة الموقع دلوقتي؟');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المبرمج الذكي'); await expect(lastAns(page)).toContainText('درجة سرعة الموقع على الموبايل: 41 من 100.');
  await expect(lastAns(page)).toContainText('القاعدة متحققة: درجة سرعة الموقع على الموبايل — 50 من 100 أو أقل.'); await expect(lastAns(page)).toContainText('آخر تحديث:');
  expect(asks().length).toBe(0); expect(mock.mkt.agentMsgs.map((m) => [m.role, m.source])).toEqual([['user', 'system'], ['assistant', 'system']]);
  await send(page, 'إيه الأخبار؟'); await expect(lastAns(page)).toContainText('الأرقام اللي براقبها دلوقتي:'); await expect(lastAns(page)).toContainText('⚠ درجة سرعة الموقع على الموبايل: 41 من 100'); await expect(lastAns(page)).toContainText('• تحديثات ووردبريس مستنية: 0');
  expect(asks().length).toBe(0); expect(mock.mkt.agentChats.length).toBe(1);
  // opened again later: the turns come back from the server with their source
  await page.reload(); await expect(page.locator('#root')).toBeVisible(); await page.locator('.sidebar .nav-item[data-page="ai"]').click(); await pg(page).getByRole('tab', { name: /المبرمج/ }).click();
  await pg(page).locator('[data-mk-chat-item]').first().locator('.mk-agent-open').click(); await expect(pg(page).locator('.mk-msg.ai[data-mk-turn] [data-mk-src]')).toHaveText(['المبرمج الذكي', 'المبرمج الذكي']);
  await expect.poll(() => mock.activity.filter((a) => a.action === 'mkt.agent.system').map((a) => a.new_value)).toEqual(['dev', 'dev']);
});

test('another assistant’s number is handed over: «روح لـ…» opens its chat, it greets the member by name and answers the request at once (Safwat 25 Nov); a money entry is the system’s popup filled', async ({ page }) => {
  await openAi(page, 'المبرمج');
  mock.acc.dokan_withdrawals.push({ id: 501, woo_vendor_id: 1, vendor_id: null, amount: 900, charge: 0, receivable: 900, status: 'pending', method: 'bank', requested_at: '2026-11-21 12:00:00', synced_at: new Date().toISOString() });
  await send(page, 'في طلبات سحب مستنية؟');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المبرمج الذكي'); await expect(lastAns(page)).toContainText('ده تخصص «المحاسب الذكي»');
  expect(asks().length).toBe(0); await lastAns(page).locator('[data-mk-handoff-go]').click();
  // Safwat 25 Nov — «يكون بعتله الطلب و التاني يستقبلني اهلا يا "اسم المستخدم" عينيا حاضر و بيتدي يساعدني»: the accountant's chat greets
  // the member by name, the request is already sent, and the system answers it from its own number
  await expect(pg(page).locator('[data-mk-greet="accountant"]')).toHaveText(/^أهلا يا \S+، عينيا حاضر — «المبرمج الذكي» بعتلي طلبك وهبدأ فيه على طول\.$/);
  await expect(pg(page).locator('.mk-msg.user').last()).toHaveText('في طلبات سحب مستنية؟'); await expect(pg(page).locator('#mk-ask')).toHaveValue('');
  await expect(lastAns(page)).toContainText('طلبات سحب مستنية الموافقة: 1.'); await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المحاسب الذكي');
  // an expense said whole → the accounts page's own popup, filled, behind a button — nothing written
  await send(page, 'سجل سحب مرتبات 5000');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المحاسب الذكي'); await expect(lastAns(page).locator('[data-mk-form="expense_add"]')).toBeVisible();
  expect(asks().length).toBe(0); expect(mock.acc.acc_expenses.length).toBe(0);
  await lastAns(page).locator('[data-mk-form="expense_add"]').click(); await expect(page.locator('.modal')).toContainText('سحب مصروفات'); await expect(page.locator('.modal')).toContainText('المرتبات');
  await expect.poll(() => page.locator('.modal input').evaluateAll((els) => els.map((e) => e.value))).toContain('5000'); expect(mock.acc.acc_expenses.length).toBe(0);
});

// system-brain decision 16 (Safwat 30 Nov — «ولما يحتاج كلود يستخدمه و يعرفني عادي بس ميجبليش اختيار اني استخدم كلود او اي اداة ذكاء
// اصطناعي — متبقاش اوبشن اني اقول اه او لا» · «من غير أي سؤال خالص»): no card — the assistant's outside AI answers at once
test('what the system does not take goes to the outside AI at once — no card, no question: the message alone first, the kinds it wants sent with it right away, and the answer says who it is from and what was sent; the assistant\'s own company when set', async ({ page }) => {
  mock.mkt.agentAnswer = (req) => (/كابشن/.test(req.question) ? { text: 'كابشن: معمولة بالإيد.' } : { text: 'التأخير سببه مبتكر واحد.', reads: ['orders', 'vendors'] });
  await openAi(page, 'التشغيل');
  await send(page, 'حلل ليه الأوردرات بتتأخر');
  // the message alone first (the first linked company), the kinds it wants sent with the same message right away — nothing asked
  await expect(lastAns(page)).toContainText('التأخير سببه مبتكر واحد.'); await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('الرد من Claude');
  await expect(lastAns(page).locator('[data-mk-shared]')).toHaveText('اتبعتله: رسالتك + الأوردرات · المبتكرين');
  expect(asks().map((a) => [a.provider, a.share])).toEqual([['claude', []], ['claude', ['orders', 'vendors']]]);
  expect(asks().at(-1).history, 'the system’s own lines in this chat are not passed on').toBe(0);
  await expect(pg(page).locator('[data-mk-consent], [data-mk-need]')).toHaveCount(0);
  await expect(pg(page).locator('.mk-msg.user')).toHaveText(['حلل ليه الأوردرات بتتأخر']); // the question once — not again for the second send
  // words alone: no data sent
  await send(page, 'اكتبلي كابشن لمنتج جديد');
  await expect(lastAns(page)).toContainText('كابشن: معمولة بالإيد.'); await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('الرد من Claude');
  await expect(lastAns(page).locator('[data-mk-shared]')).toHaveText('اتبعتله: رسالتك بس — من غير بيانات من السيستم'); expect(asks().length).toBe(3); expect(asks().at(-1).share).toEqual([]);
  await expect.poll(() => mock.activity.filter((a) => a.action === 'mkt.agent.share').map((a) => a.new_value)).toEqual(['stock · claude · orders, vendors']);
});

// Safwat 15 Dec («اي بيانات حساسة انت متشوفهاش الا لما السيستم يسال علي موافقتي زي الحسابات»): the money, the team and the customers
// wait for the member's «وافق» on a card in the chat — the rest goes at once with them; «لأ» sends nothing more
test('sensitive data waits for «وافق»: a card names it, «وافق» sends the same message with it, «لأ» sends nothing; the normal kinds go along without asking', async ({ page }) => {
  mock.mkt.agentAnswer = () => ({ text: 'المبيعات كويسة الشهر ده.', reads: ['orders', 'sales'] });
  await openAi(page, 'المحاسب');
  await send(page, 'حلل المبيعات والأوردرات');
  const card = pg(page).locator('[data-ib-ask]').last();
  await expect(card).toContainText('محتاج يشوف: المبيعات'); await expect(card).toContainText('بيانات حساسة');
  expect(asks().map((a) => a.share)).toEqual([[]]); // nothing read yet
  await card.locator('[data-ib-ask-opt="وافق"]').click();
  await expect(lastAns(page)).toContainText('المبيعات كويسة الشهر ده.');
  await expect(lastAns(page).locator('[data-mk-shared]')).toHaveText('اتبعتله: رسالتك + الأوردرات · المبيعات');
  expect(asks().map((a) => a.share)).toEqual([[], ['orders', 'sales']]);
  await expect(pg(page).locator('.mk-msg.user')).toHaveText(['حلل المبيعات والأوردرات']); // the question once
  // «لأ»: nothing more goes out, the chat says so
  await send(page, 'حلل المبيعات تاني');
  await pg(page).locator('[data-ib-ask]').last().locator('[data-ib-ask-opt="لأ"]').click();
  await expect(lastAns(page)).toContainText('مابعتّش «المبيعات»'); expect(asks().length).toBe(3); expect(asks().at(-1).share).toEqual([]);
});

test('the assistant\'s own outside AI (its settings) answers — the other linked company is not called', async ({ page }) => {
  mock.settings.push({ section: 'ai', data: { agents: { stock: { brain: { provider: 'openai', model: 'gpt-5.2-mini' } } } } });
  mock.mkt.agentAnswer = () => ({ text: 'التأخير سببه مبتكر واحد.', reads: ['orders'] });
  await openAi(page, 'التشغيل');
  await send(page, 'حلل ليه الأوردرات بتتأخر');
  await expect(lastAns(page)).toContainText('التأخير سببه مبتكر واحد.'); await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('الرد من ChatGPT');
  await expect(lastAns(page).locator('[data-mk-shared]')).toHaveText('اتبعتله: رسالتك + الأوردرات');
  expect(asks().map((a) => [a.provider, a.share])).toEqual([['openai', []], ['openai', ['orders']]]);
});

// Safwat 28 Nov (docs/superpowers/plans/2026-11-28-agents-queue.md): «لو في اكتر من ٢ مستخدمين بيطلبوا حاجات في نفس الوقت خليه يقولو للمستخدم
// اللي طلب في الاخر ان مشغول بيعمل حاجة للمستخدم الاول هيخلصها و يبتدي في حاجته … و خليه يبين جنب الاعدادات عدد المستخدمين الان و مين هما».
// The mocked Supabase has no socket: the other member's line is handed to IBPresence the way the channel would.
const OPS_UID = '00000000-0000-4000-8000-000000000002';
test('the assistants\' queue: who uses the assistant now beside ⚙️; a question to it while another member\'s waits says whose and its place, asks nothing, and goes once that one is done; «إيقاف» takes it out of the line', async ({ page }) => {
  mock.mkt.agentAnswer = () => ({ text: 'التأخير سببه مبتكر واحد.' });
  await openAi(page, 'التشغيل');
  const users = pg(page).locator('[data-mk-users]'); await expect(users).toHaveAttribute('data-mk-users', '1'); // the member alone
  const peer = (phase) => page.evaluate(([u, ph]) => window.IBPresence._test.peers(ph ? [{ uid: u, ai: 'stock', busy: 'stock', phase: ph, since: new Date(Date.now() - 60000).toISOString() }] : []), [OPS_UID, phase]);
  await peer('run');
  await expect(users).toHaveAttribute('data-mk-users', '2'); await users.click();
  const menu = pg(page).locator('.mk-users-menu'); await expect(menu).toContainText('بيستخدموا التشغيل الذكي دلوقتي — 2');
  await expect(menu.locator('.mk-users-row')).toHaveCount(2); await expect(menu.locator('.mk-users-row').nth(0)).toContainText('أنت');
  await expect(menu.locator('.mk-users-row').nth(1)).toContainText('سارة أحمد'); await expect(menu.locator('.mk-users-row').nth(1)).toContainText('بيرد عليه دلوقتي');
  await page.keyboard.press('Escape');
  // my question waits behind hers — nothing is asked
  await send(page, 'حلل ليه الأوردرات بتتأخر');
  const wait = pg(page).locator('[data-mk-wait]'); await expect(wait).toHaveText('مشغول مع سارة أحمد — هخلّص طلبه وأبدأ في طلبك (أنت رقم 1 في الطابور).');
  await expect.poll(() => page.evaluate(() => window.IBPresence.mine())).toMatchObject({ busy: 'stock', phase: 'wait' });
  await page.waitForTimeout(500); expect(asks().length).toBe(0);
  // hers is done: mine goes by itself, and my line is free after it
  await peer(null);
  await expect(lastAns(page)).toContainText('التأخير سببه مبتكر واحد.'); expect(asks().length).toBe(1); await expect(wait).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.IBPresence.mine().busy)).toBe(null);
  // «إيقاف» while in the line: out of it, nothing asked, the question back in the box
  await peer('run');
  await send(page, 'ليه المبتكر ده بيتأخر');
  await expect(wait).toBeVisible();
  await pg(page).locator('[data-mk-stop]').click();
  await expect(wait).toHaveCount(0); await expect(pg(page).locator('#mk-ask')).toHaveValue('ليه المبتكر ده بيتأخر');
  await expect.poll(() => page.evaluate(() => window.IBPresence.mine().busy)).toBe(null);
  await peer(null); await page.waitForTimeout(500); expect(asks().length).toBe(1);
});

test('the general manager: where every assistant stands, from the system; no company linked → the chat says so and calls nothing', async ({ page }) => {
  mock.mkt.aiAgents.unshift({ id: 'manager', name: 'المدير العام', icon: 'sliders', perm: 'tickets.view', sees: ['orders', 'tickets'], role: 'مدير النظام', builtin: true, about: '', intro: '', instructions: '', suggestions: [], sort: 5, archived_at: null });
  delete mock.st.vault.anthropic; delete mock.st.vault.openai;
  await openAi(page, 'المدير العام');
  await send(page, 'ملخص الوضع النهارده');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المدير العام'); await expect(lastAns(page)).toContainText('الوضع دلوقتي عند كل مساعد:'); await expect(lastAns(page)).toContainText('⚠ المدير العام: طلبات عاجلة مفتوحة (1)'); await expect(lastAns(page)).toContainText('⚠ المبرمج الذكي: درجة سرعة الموقع على الموبايل (41 من 100)');
  await send(page, 'اقترح خطة للأسبوع الجاي'); await expect(lastAns(page)).toContainText('هحتاج مساعدة خارجية في ده، ومفيش مخ خارجي مربوط'); await expect(pg(page).locator('[data-mk-consent]')).toHaveCount(0);
  expect(asks().length).toBe(0);
});

// chat-flows phase 2 (Safwat 25 Nov — «في حالة طلب اي بيانات يقول بالرقم في الشات و يجيبلي لينك لبوب اب افتح فيه البيانات و اعملها
// مشاركة»): the number in the chat, «افتح التفاصيل» under it opens the rows behind it (read from the member's own pages), «مشاركة» and the page
test('a number from the system carries «افتح التفاصيل»: the rows behind it in a popup, «مشاركة» and its page; a status ask a link per number', async ({ page }) => {
  mock.mkt.aiAgents.unshift({ id: 'manager', name: 'المدير العام', icon: 'sliders', perm: 'tickets.view', sees: ['orders', 'tickets'], role: 'مدير النظام', builtin: true, about: '', intro: '', instructions: '', suggestions: [], sort: 5, archived_at: null });
  await openAi(page, 'المدير العام');
  await send(page, 'كام طلب عاجل مفتوح؟');
  await expect(lastAns(page)).toContainText('طلبات عاجلة مفتوحة: 1');
  const dets = pg(page).locator('[data-mk-dets]').last();
  await expect(dets.locator('[data-mk-det="tickets_urgent"]')).toHaveText('افتح التفاصيل'); await expect(dets.locator('[data-mk-det-go="tickets"]')).toBeVisible();
  await dets.locator('[data-mk-det="tickets_urgent"]').click();
  const pop = page.locator('.modal[data-ag-det="tickets_urgent"]'); await expect(pop).toBeVisible();
  await expect(pop.locator('.modal-h')).toContainText('الطلبات العاجلة المفتوحة');
  await expect(pop.locator('[data-ag-det-tbl] thead th')).toHaveText(['الرقم', 'العنوان', 'الأولوية', 'المسؤول', 'المتابعة']);
  await expect(pop.locator('[data-ag-det-tbl] tbody tr')).toHaveCount(1); await expect(pop.locator('[data-ag-det-tbl] tbody tr')).toContainText('عاجل');
  await pop.locator('[data-ag-det-share]').click(); await expect(page.locator('.modal', { hasText: 'Excel' }).last()).toBeVisible();
  expect(asks().length).toBe(0);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await expect(pop).toHaveCount(0);
  // Safwat 25 Nov (agent-chat-flows decision 3 — «عمرك ما تخرج من صفحة المساعد»): «افتح ‹الصفحة›» = a popup with the link; «إغلاق» = the chat
  await dets.locator('[data-mk-det-go="tickets"]').click();
  const lk = page.locator('.modal[data-mk-link]'); await expect(lk).toBeVisible(); await expect(page).toHaveURL(/#ai/);
  await lk.locator('[data-mk-link-close]').click(); await expect(lk).toHaveCount(0); await expect(page).toHaveURL(/#ai/); await expect(pg(page).locator('#mk-ask')).toBeVisible();
  // a status ask: a link per number that holds
  await send(page, 'إيه الأخبار؟'); await expect(lastAns(page)).toContainText('الوضع دلوقتي عند كل مساعد:');
  await expect(pg(page).locator('[data-mk-dets]').last().locator('[data-mk-det="tickets_urgent"]')).toContainText('تفاصيل: طلبات عاجلة مفتوحة');
  expect(asks().length).toBe(0);
});

// «إجراءات ذكية» (docs/superpowers/plans/2026-11-28-smart-actions.md — Safwat 28 Nov: «بدل طلبات و تقارير دروب داون اسمها إجراءات ذكية …
// اكتر ٥ طلبات و تقارير بتطلب منوا … إضافة طلب ذكي ، و طلب بشري»): the chat header's menu — the assistant's own five («التشغيل الذكي»:
// إضافة منتج · إضافة مبتكر · مبتكرين متأخرين …), an item runs at once in the chat; «إضافة طلب ذكي» = «طلب» (the kind × the element — every
// element) or «تقرير» (element × data type × states); «طلب بشري» = the team's «طلب جديد»; what the member asks the most comes first
test('«إجراءات ذكية»: the assistant\'s five, an item runs in the chat, «إضافة طلب ذكي» (طلب / تقرير), «طلب بشري»; the most asked first', async ({ page }) => {
  mock.tickets[0].follow_up = '2026-11-01';
  await openAi(page, 'التشغيل');
  const btn = pg(page).locator('[data-smart-btn="stock"]'); await expect(btn).toContainText('إجراءات ذكية');
  await expect(pg(page).locator('[data-ag-ready-btn]')).toHaveCount(0); // «طلبات وتقارير» is gone
  const menu = page.locator('[data-smart-menu="stock"]');
  await btn.click(); await expect(menu).toBeVisible();
  await expect(menu.locator('[data-smart-item]')).toHaveText(['إضافة منتج', 'إضافة مبتكر', 'مبتكرين متأخرين', 'أوردرات متأخرة', 'مرتجعات مستنية الفحص']);
  await expect(menu.locator('[data-smart-add]')).toHaveText('إضافة طلب ذكي'); await expect(menu.locator('[data-smart-human]')).toHaveText('طلب بشري');
  // an item runs at once: a report = the member's message, the answer with its link, and its table open
  await menu.locator('[data-smart-item]', { hasText: 'أوردرات متأخرة' }).click();
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible(); await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('تقرير: الأوردرات الرئيسية › حالة التأخير › متأخر');
  await expect(lastAns(page)).toContainText('البيانات جاهزة في اللينك ده.'); await expect(pg(page).locator('[data-mk-rep-open]').last()).toBeVisible();
  // «إضافة طلب ذكي» › «طلب»: every element is there; an order's edit = its steps in the chat
  await btn.click(); await menu.locator('[data-smart-add]').click();
  const pop = page.locator('.modal[data-smart]'); await expect(pop).toBeVisible();
  await pop.locator('[data-smart-go]').click(); await expect(pop).toContainText('اختار طلب ولا تقرير');
  await pop.locator('[data-smart-kind="request"]').click();
  for (const e of ['product', 'maker', 'money', 'category', 'member', 'order', 'sub', 'design', 'customer', 'hr', 'lot', 'brand']) await expect(pop.locator('[data-rqq-opt="element:' + e + '"]')).toBeVisible();
  await pop.locator('[data-rqq-opt="verb:edit"]').click(); await pop.locator('[data-smart-go]').click(); await expect(pop).toContainText('اختار العنصر');
  await pop.locator('[data-rqq-opt="element:order"]').click(); await pop.locator('[data-smart-go]').click(); await expect(pop).toHaveCount(0);
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('طلب: تعديل أوردر رئيسي');
  await expect(pg(page).locator('[data-cf="order"]')).toBeVisible(); expect(asks().length).toBe(0);
  await pg(page).locator('[data-cf="order"] [data-cf-cancel]').click();
  // «إضافة طلب ذكي» › «تقرير»: the element, the data type and the states — the table opens
  await btn.click(); await menu.locator('[data-smart-add]').click(); await expect(pop).toBeVisible();
  await pop.locator('[data-smart-kind="report"]').click(); await expect(pop.locator('[data-rq-part]')).toHaveCount(1);
  await pop.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'طلبات الفريق' }).click();
  await pop.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'تحديث' }).click(); // Safwat 29 Nov (his second drawing): «النوع» / «تحديث»
  await pop.locator('#rq-st-0').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="late"]').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  // decision 5: «الفترة» in the popup — the report opens on it
  await expect(pop.locator('[data-rq-ask-period]')).toContainText('كل الفترات');
  await pop.locator('[data-smart-go]').click(); await expect(pop).toHaveCount(0);
  await expect(rep).toBeVisible(); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1); await expect(rep.locator('[data-rq-tbl]')).toContainText('عاجل');
  await page.keyboard.press('Escape'); await expect(rep).toHaveCount(0);
  // «طلب بشري»: the team's «طلب جديد» over the chat — a «طلب خاص», the role picked in it
  await btn.click(); await menu.locator('[data-smart-human]').click();
  const tk = page.locator('.modal', { hasText: 'طلب جديد' }); await expect(tk).toBeVisible();
  await expect(tk.locator('#t-type')).toContainText('طلب خاص'); await expect(tk.locator('#t-role')).toBeVisible();
  await expect(pg(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(tk).toHaveCount(0);
  // what he asked comes first now — the latest before the older at one use each, the assistant's own after them
  await btn.click();
  await expect(menu.locator('[data-smart-item]')).toHaveText(['طلبات الفريق المتأخرة', 'تعديل أوردر رئيسي', 'أوردرات متأخرة', 'إضافة منتج', 'إضافة مبتكر']);
  await page.keyboard.press('Escape');
  const kept = mock.prefs.find((r) => r.key === 'ai.smart'); expect(Object.keys(kept.data.stock)).toEqual(expect.arrayContaining(['rq:edit.order', 'rp:orders.delay.late', 'rp:tickets.update.late']));
  // another assistant has its own five
  await pg(page).getByRole('tab', { name: /المحاسب/ }).click(); await pg(page).locator('[data-smart-btn="accountant"]').click();
  await expect(page.locator('[data-smart-menu="accountant"] [data-smart-item]')).toHaveText(['إضافة مصروف', 'إضافة حركة على حساب مبتكر', 'طلبات سحب مستنية', 'اشتراكات قرب ميعادها', 'تعديل رقم مالي']);
});

// chat-flows phase 4 (Safwat 25 Nov — «عايز المساعد ببساطة يجيب خطوات اي حاجة بطلبها جوه السيستم لو كانت اضافة او تعديل او حذف في شكل
// اختيارات جوه الشات … بحسب الدور»): an add / edit / delete asked without what its popup needs is that popup's questions in the chat, one
// at a time, «غيّر» on an answered one; the last step opens the system's own popup filled over the chat — nothing is written from the chat
test('chat-flows phase 4 — «ضيف مصروف»: the popup\'s questions one at a time, a wrong amount refused, «غيّر», then «سحب / إيداع» filled over the chat', async ({ page }) => {
  await openAi(page, 'المحاسب');
  await send(page, 'ضيف مصروف');
  const card = pg(page).locator('[data-cf="expense"]'); await expect(card).toBeVisible();
  await expect(lastAns(page)).toContainText('هسألك كام سؤال'); await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المحاسب الذكي');
  expect(asks().length).toBe(0); // the system's own steps: no model asked
  await expect(card.locator('[data-cf-done="direction"]')).toContainText('سحب'); // «مصروف» = money out, already said
  await expect(card).toContainText('نوع المصروف إيه؟'); await card.locator('[data-cf-opt="المصروفات"]').click();
  await expect(card).toContainText('المبلغ كام؟'); await expect(card.locator('[data-cf-in]')).toBeFocused(); // its box takes the focus when its step comes
  // …and never on a redraw: the member typing in the chat's own box keeps it
  await pg(page).locator('#mk-ask').click(); await pg(page).locator('#mk-ask').pressSequentially('ab');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('ib:marketing'))); await page.waitForTimeout(150);
  await expect(pg(page).locator('#mk-ask')).toBeFocused(); await pg(page).locator('#mk-ask').fill('');
  await card.locator('[data-cf-in]').fill('كتير'); await card.locator('[data-cf-next]').click(); await expect(card).toContainText('اكتب رقم أكبر من صفر');
  await card.locator('[data-cf-in]').fill('1500'); await card.locator('[data-cf-in]').press('Enter');
  await expect(card).toContainText('اتصرف على إيه؟'); await card.locator('[data-cf-skip="details"]').click();
  await card.locator('[data-cf-back="amount"]').click(); await expect(card).toContainText('المبلغ كام؟'); // «غيّر» asks that one again
  await card.locator('[data-cf-in]').fill('1750'); await card.locator('[data-cf-next]').click();
  await expect(card.locator('[data-cf-done="amount"]')).toContainText('1750');
  const hash = await page.evaluate(() => location.hash);
  await card.locator('[data-cf-open="expense"]').click();
  await expect(page.locator('.modal')).toContainText('سحب مصروفات');
  await expect.poll(() => page.locator('.modal input').evaluateAll((els) => els.map((e) => e.value))).toContain('1750');
  expect(await page.evaluate(() => location.hash)).toBe(hash); expect(mock.acc.acc_expenses.length).toBe(0); // the chat stays; only the popup's «حفظ» writes
  await expect(card.locator('[data-cf-open="expense"]')).toHaveText('افتحه تاني');
  await page.keyboard.press('Escape'); await expect(page.locator('.modal')).toHaveCount(0);
  await send(page, 'إيه الأخبار؟'); // the next message: the opened flow is done — its card goes, the answer comes under the turns
  await expect(pg(page).locator('[data-cf]')).toHaveCount(0); await expect(lastAns(page)).toContainText('الأرقام اللي براقبها دلوقتي');
});

test('chat-flows phase 4 — «امسح منتج»: a new message mid-steps asks first; the product by its name (added when the products land), then the products page\'s own confirmation over the chat', async ({ page }) => {
  await openAi(page, 'التشغيل');
  // the products start loading with the steps; held here so the one «دوّر» meets them still on their way (CI 26 Nov: a press that came
  // before the list waited on another press)
  let land; const gate = new Promise((r) => { land = r; });
  await page.route('**/rest/v1/products*', async (route) => { await gate; await route.fallback(); });
  await send(page, 'امسح منتج');
  const card = pg(page).locator('[data-cf="trash"]'); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await send(page, 'إيه الأخبار؟'); // the switch question (decision 1): «كمّل اللي كنا فيه» puts the message back in the box
  await expect(pg(page).locator('[data-mk-switch="flow"]')).toContainText('لسه في نص خطوات «مسح منتج»');
  await pg(page).locator('[data-mk-sw-keep]').click(); await expect(pg(page).locator('#mk-ask')).toHaveValue('إيه الأخبار؟');
  await pg(page).locator('#mk-ask').fill('');
  await card.locator('[data-cf-in]').fill('Cushion'); await card.locator('[data-cf-search]').click();
  await expect(card.locator('[data-cf-loading]')).toContainText('بنحمّل المنتجات'); await expect(card.locator('[data-cf-in]')).toBeFocused();
  land(); // the list lands: its one match is added by itself — no second press — and the box keeps the focus (several products: Safwat 3 Dec)
  await expect(card.locator('[data-cf-pcard="9001"]')).toContainText('Cushion'); await expect(card.locator('[data-cf-loading]')).toHaveCount(0);
  await expect(card.locator('[data-cf-in]')).toBeFocused();
  await card.locator('[data-cf-next="product"]').click(); await expect(card.locator('[data-cf-done="product"]')).toContainText('Cushion');
  await card.locator('[data-cf-open="trash"]').click();
  await expect(page.locator('.modal')).toContainText('مسح المنتج؟'); // the page's own confirmation — nothing sent before its button
  expect(mock.products.find((x) => x.id === 9001).status).not.toBe('trash');
});

// a paste (a sheet's column copied): the box's own paste event with the clipboard's text
const paste = (loc, text) => loc.evaluate((el, t) => { el.focus(); const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
// Safwat 3 Dec («نفس الكلام في اجراءات حذف او تعديل لأي بيانات للمنتج بحيث المستخدم يقدر يرفع شيت او يضيف اكتر من sku»)
test('«امسح منتج» — several at once: SKUs pasted from a sheet\'s column or typed with commas, a sheet of SKUs («قايمة منتجات» alone), what was not found said; the page\'s own confirmation for all of them', async ({ page }) => {
  mock.pushEnabled = true;
  await openAi(page, 'التشغيل');
  await send(page, 'امسح منتج');
  const card = pg(page).locator('[data-cf="trash"]'); await expect(card).toBeVisible(); const box = card.locator('[data-cf-in]');
  // a column pasted (its «SKU» header too): every SKU added at once, the one the site does not hold said, the box as it was
  await paste(box, 'SKU\nIBTA4040PAHC000013\nIBTB0CSW6RFTM\nNOPE-404\n');
  await expect(card.locator('[data-cf-pcard]')).toHaveCount(2);
  await expect(card.locator('[data-cf-many="2"]')).toContainText('اتضاف 2 منتجات');
  await expect(card.locator('[data-cf-missing="1"]')).toContainText('NOPE-404'); await expect(card.locator('[data-cf-missing]')).toContainText('اكتب SKU المنتج نفسه');
  await expect(box).toHaveValue(''); await expect(box).toBeFocused();
  // typed with a comma: the same — one picked already is said, never twice
  await box.fill('ibta4040pahc000013, IBTK20035BBLM000003214'); await box.press('Enter');
  await expect(card.locator('[data-cf-pcard]')).toHaveCount(3); await expect(box).toHaveValue('');
  await expect(card.locator('[data-cf-many="1"]')).toContainText('اتضاف 1 منتج · منتج كان متضاف قبل كده');
  // a sheet: the list of SKUs alone (a delete changes nothing else) — its template, then the file; any other column left
  await card.locator('[data-cf-sheet]').click();
  await expect(card.locator('[data-cf-sheet-kind]')).toHaveCount(0); await expect(card.locator('[data-cf-sheet-one="list"]')).toContainText('عمود SKU');
  await expect(card.locator('[data-cf-sheet-tpl="list"]')).toBeVisible();
  await card.locator('[data-cf-sheet-file]').setInputFiles({ name: 'list.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,SKU\nCurtain,IBTAMCTOWM200X10014\nMirror,IBTK20035BBLM000003214\n') });
  await expect(card.locator('[data-cf-sheet-panel]')).toHaveCount(0); // back to the search with its products picked
  await expect(card.locator('[data-cf-pcard]')).toHaveCount(4); await expect(card.locator('[data-cf-many="1"]')).toContainText('اتضاف 1 منتج من الشيت · منتج كان متضاف قبل كده');
  await card.locator('[data-cf-unpick="9004"]').click(); await expect(card.locator('[data-cf-next="product"]')).toHaveText('التالي (3 منتجات)');
  await card.locator('[data-cf-next="product"]').click();
  await expect(card.locator('[data-cf-done="product"]')).toContainText('3 منتجات: Cushion، Macrame Feathers، Macrame Curtain');
  await card.locator('[data-cf-open="trash"]').click();
  const m = page.locator('.modal[role=dialog]', { hasText: 'مسح 3 منتجات؟' }); await expect(m).toBeVisible(); // the page's own, with their names
  await expect(m).toContainText('Macrame Curtain');
  expect(mock.products.filter((x) => [9001, 9002, 9003].includes(x.id)).some((x) => x.status === 'trash')).toBe(false); // nothing before its button
  await m.getByRole('button', { name: 'انقل للمهملات' }).click(); await expect(m).toHaveCount(0);
  await expect.poll(() => (mock.productWrites || []).filter((w) => w.action === 'products_trash').flatMap((w) => w.ids).sort()).toEqual([9001, 9002, 9003]);
  expect(mock.products.find((x) => x.id === 9004).status).not.toBe('trash'); // the one taken off stays
  expect(asks().length).toBe(0); // the system's own steps — no model
});

test('chat-flows — «كمّل اللي كنا فيه» gives the chat box its focus back only while the focus is free: a field the member moved to before that frame keeps it and what is typed in it (CI 1604, 28 Nov)', async ({ page }) => {
  await openAi(page, 'التشغيل');
  await send(page, 'امسح منتج');
  const card = pg(page).locator('[data-cf="trash"]'); await expect(card).toBeVisible();
  await send(page, 'إيه الأخبار؟'); await expect(pg(page).locator('[data-mk-switch="flow"]')).toBeVisible();
  // the frame after «كمّل» comes late (a busy machine): the member is in the card's search box before it
  await page.evaluate(() => { window.__raf = window.requestAnimationFrame; window.__late = []; window.requestAnimationFrame = (fn) => { window.__late.push(fn); return 0; }; });
  await pg(page).locator('[data-mk-sw-keep]').click(); await expect(pg(page).locator('#mk-ask')).toHaveValue('إيه الأخبار؟');
  await card.locator('[data-cf-in]').focus();
  await page.evaluate(() => { window.requestAnimationFrame = window.__raf; window.__late.splice(0).forEach((fn) => fn(performance.now())); });
  await expect(card.locator('[data-cf-in]')).toBeFocused();
  await page.keyboard.type('Cushion');
  await expect(card.locator('[data-cf-in]')).toHaveValue('Cushion'); await expect(pg(page).locator('#mk-ask')).toHaveValue('إيه الأخبار؟');
});

// 1 Dec: the page drawn again while the member types in the chat's own box (a list landing, the live line, the team's presence) — the
// box is a new element each time. It kept the focus, but its caret went to the end and a selection was dropped: a typo fixed in the
// middle of a message was typed at its end, and a fill (select, then the text by a second message) added to the text instead of
// replacing it. The box drawn in its place takes what the old one had — the caret, a selection, its own scroll — and the page stays
// where it is; the focus is handed over only while it is free; and a text the redraw itself put in the box has its caret at its end
test('the chat\'s own box keeps its caret and its selection through a redraw of the page — a letter typed mid-text lands there, text typed over a selection replaces it; the box\'s scroll and the page\'s stay, no other field loses the focus, a message put back has its caret at its end', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 520 }); // a short window: with the page at its top the box is under the fold
  await openAi(page, 'التشغيل');
  const ask = pg(page).locator('#mk-ask');
  const sel = () => ask.evaluate((el) => [el.selectionStart, el.selectionEnd, el.selectionDirection]);
  // the page drawn again, as when a list lands: the box in the page after it is a new element
  const redraw = async () => { const old = await ask.elementHandle(); await page.evaluate(() => { document.dispatchEvent(new CustomEvent('ib:marketing')); }); expect(await old.evaluate((el) => el.isConnected)).toBe(false); };
  await ask.click(); await page.keyboard.type('abcd');
  // the caret in the middle: the next letter lands there, and the one after it right behind
  await ask.evaluate((el) => el.setSelectionRange(2, 2)); await redraw(); await expect(ask).toBeFocused(); await page.keyboard.type('X');
  await expect(ask).toHaveValue('abXcd'); await redraw(); await page.keyboard.type('Y'); await expect(ask).toHaveValue('abXYcd');
  // a part of it selected, with the side the selection grows from: the same letters, and what is typed replaces them
  await ask.evaluate((el) => el.setSelectionRange(1, 3, 'backward')); await redraw(); expect(await sel()).toEqual([1, 3, 'backward']);
  await page.keyboard.type('-'); await expect(ask).toHaveValue('a-Ycd');
  // what a fill does — all of it selected, then the text — with the redraw in between: typed over it, not added to it
  await ask.selectText(); await redraw(); await page.keyboard.insertText('new'); await expect(ask).toHaveValue('new'); await expect(ask).toBeFocused();
  await ask.selectText(); await redraw(); await page.keyboard.press('Delete'); await expect(ask).toHaveValue(''); // …and a fill('') — select, then Delete — empties it
  // a long message, scrolled inside the box to the line being fixed: that line stays in view — the box's own scroll, with the caret
  const long = Array.from({ length: 14 }, (_, i) => 'سطر ' + (i + 1)).join('\n'); const mid = long.indexOf('سطر 7') + 2;
  await page.keyboard.insertText(long); await expect(ask).toHaveValue(long);
  await ask.evaluate((el, n) => { el.setSelectionRange(n, n); el.scrollTop = 100; }, mid); await redraw();
  await expect.poll(() => ask.evaluate((el) => [el.scrollTop, el.clientHeight, el.selectionStart, el.selectionEnd])).toEqual([100, 132, mid, mid]);
  // the page is not moved either: scrolled back to its top (the wheel leaves the focus in the box, its end now under the fold), it stays there
  await page.evaluate(() => window.scrollTo(0, 0)); expect(await ask.evaluate((el) => el.getBoundingClientRect().bottom - window.innerHeight)).toBeGreaterThan(40);
  await redraw(); await expect(ask).toBeFocused(); expect(await page.evaluate(() => window.scrollY)).toBe(0); expect((await sel()).slice(0, 2)).toEqual([mid, mid]);
  await ask.fill(''); expect(asks().length).toBe(0); // typed only: nothing sent
  // the focus is handed over only while it is free: a field given it in the same task as the redraw (a step's box here) keeps it
  await send(page, 'امسح منتج'); const card = pg(page).locator('[data-cf="trash"]'); await expect(card.locator('[data-cf-in]')).toBeFocused();
  await ask.click(); await page.keyboard.type('لحظة');
  await page.evaluate(() => { document.dispatchEvent(new CustomEvent('ib:marketing')); document.querySelector('#pg-ai [data-cf-in]').focus(); });
  await expect(card.locator('[data-cf-in]')).toBeFocused(); await page.keyboard.type('Cushion');
  await expect(card.locator('[data-cf-in]')).toHaveValue('Cushion'); await expect(ask).toHaveValue('لحظة');
  // a text the redraw itself puts in the box is not the member's caret: «كمّل اللي كنا فيه» pressed with the focus still in the (emptied)
  // box — a browser whose buttons take no focus on a click — puts the message back with the caret at its end, to type on from there
  await send(page, 'إيه الأخبار؟'); await expect(pg(page).locator('[data-mk-switch="flow"]')).toBeVisible();
  await ask.click(); await expect(ask).toBeFocused(); await expect(ask).toHaveValue('');
  await page.evaluate(() => document.querySelector('#pg-ai [data-mk-sw-keep]').click());
  const back = 'إيه الأخبار؟'; await expect(ask).toHaveValue(back); await expect(ask).toBeFocused(); expect((await sel()).slice(0, 2)).toEqual([back.length, back.length]);
  await page.keyboard.type(' يا باشا'); await expect(ask).toHaveValue(back + ' يا باشا');
  expect(asks().length).toBe(0); // the system's own steps and a message waiting in the box: no model asked
});

test('chat-flows phase 4 — by the member\'s rights: ops asks for an expense (no accounts.add) and is told so; a request is its steps by type', async ({ page }) => {
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «التشغيل الذكي» opened to ops' employees here
  await openAi(page, 'التشغيل', 'ops.dev@ibtekr.local');
  await send(page, 'ضيف مصروف');
  await expect(lastAns(page)).toContainText('«مصروف جديد» مش من صلاحياتك'); await expect(pg(page).locator('[data-cf]')).toHaveCount(0);
  // not his to do, nor the operations' work (2026-11-28-agent-specialties.md): its team's request only — no assistant to go to
  await expect(lastAns(page).locator('[data-mk-scope="team"] [data-mk-scope-team]')).toHaveText('افتح طلب لفريق الحسابات');
  await expect(lastAns(page).locator('[data-mk-scope-go]')).toHaveCount(0);
  await send(page, 'افتح طلب');
  const card = pg(page).locator('[data-cf="request"]'); await expect(card).toBeVisible();
  await card.locator('[data-cf-opt="customer"]').click(); await expect(card).toContainText('رقم الأوردر؟');
  await card.locator('[data-cf-skip="orderId"]').click();
  await card.locator('[data-cf-in]').fill('العميل عايز يغيّر العنوان'); await card.locator('[data-cf-next]').click();
  await card.locator('[data-cf-opt="high"]').click();
  await card.locator('[data-cf-open="request"]').click();
  await expect(page.locator('.modal')).toBeVisible();
  await expect.poll(() => page.locator('.modal input, .modal textarea').evaluateAll((els) => els.map((e) => e.value))).toContain('العميل عايز يغيّر العنوان');
});

// part 2 (26 Nov — «وبعدها الباقي»): a maker's money and one product's edit, the same way — the steps, then the system's own popup
test('chat-flows phase 4 part 2 — «سجل عربون»: the maker, the amount, then the accounts\' «سحب من رصيد المبتكر» filled over the chat', async ({ page }) => {
  await openAi(page, 'المحاسب');
  await send(page, 'سجل عربون');
  const card = pg(page).locator('[data-cf="makerMove"]'); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await expect(card.locator('[data-cf-done="direction"]')).toContainText('سحب'); await expect(card.locator('[data-cf-done="type"]')).toContainText('عربون'); // said
  await expect(card).toContainText('أنهي مبتكر؟'); await card.locator('#cf-maker').click(); await page.getByRole('option', { name: 'Art Craft', exact: true }).click();
  await expect(card).toContainText('المبلغ كام؟'); await card.locator('[data-cf-in]').fill('350'); await card.locator('[data-cf-in]').press('Enter');
  await card.locator('[data-cf-skip="note"]').click();
  await card.locator('[data-cf-open="makerMove"]').click();
  const m = page.locator('.modal'); await expect(m).toContainText('سحب من رصيد المبتكر');
  await expect(m.locator('#f-vendor')).toContainText('Art Craft'); await expect(m.locator('#f-type')).toContainText('عربون'); await expect(m.locator('#f-amount')).toHaveValue('350');
  expect(mock.acc.acc_vendor_moves.length).toBe(0); // only the popup's «حفظ» writes
});

// Safwat 30 Nov (his screenshot: «عايز احساب انتيكاما» in the media buyer's chat went to the outside AI — «المفروض احنا خلينا السيستم ذكي
// كفاية انه يتشغل لوحده من غير كلود»): «احساب» as typed is a maker's closing, the system's own — the media buyer says it is not his work,
// and at the accountant's the steps start with the maker picked by the sound of his name («انتيكيانو» = Antikiano); no model anywhere
test('«عايز احساب انتيكيانو» asked of the media buyer: «ده مش اختصاصي», then the accountant\'s closing with the maker by its sound — no model', async ({ page }) => {
  await openAi(page, 'الميديا باير');
  await send(page, 'عايز احساب انتيكيانو');
  const card = lastAns(page).locator('[data-mk-scope="accountant"]'); await expect(card).toBeVisible();
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «حركة على حساب مبتكر» شغل المحاسب الذكي'); expect(asks().length).toBe(0);
  await card.locator('[data-mk-scope-go]').click();
  await expect(pg(page).getByRole('tab', { name: /المحاسب/, selected: true })).toBeVisible();
  const flow = pg(page).locator('[data-cf="makerMove"]').last(); await expect(flow).toBeVisible();
  await expect(flow.locator('[data-cf-done="direction"]')).toContainText('تقفيل حساب');
  await expect(flow.locator('[data-cf-done="vendor"]')).toContainText('Antikiano'); // «انتيكيانو» by its sound
  expect(asks().length).toBe(0);
});

// decision 7 (Safwat 28 Nov — «في الحركة علي حساب مبتكر تضيف موافقة علي طلب سحب و تقفيل حساب»): a maker's account in the chat — the four
// choices; «تقفيل حساب» = the maker, then the makers' accounts' own «تقفيل حساب» popup over the chat; «موافقة على طلب سحب» lists the makers
// with a pending request only, then the brief with the request's box («وافق دلوقتي») — nothing is written from the chat
test('decision 7 — «قفّل حساب Art Craft» / «موافقة على طلب سحب»: the maker\'s account popup over the chat, the approval only for a pending request', async ({ page }) => {
  const V1 = 'a0000000-0000-4000-8000-000000000001';
  mock.acc.dokan_balances.push({ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: new Date().toISOString() });
  mock.acc.dokan_withdrawals.push({ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: new Date().toISOString() });
  await openAi(page, 'المحاسب');
  await send(page, 'قفل حساب Art Craft');
  let card = pg(page).locator('[data-cf="makerMove"]').last(); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await expect(card.locator('[data-cf-done="direction"]')).toContainText('تقفيل حساب'); await expect(card.locator('[data-cf-done="vendor"]')).toContainText('Art Craft'); // said
  await card.locator('[data-cf-open="makerMove"]').click();
  let m = page.locator('.modal.vb-modal'); await expect(m).toBeVisible(); await expect(m).toContainText('تقفيل حساب — Art Craft');
  await expect(pg(page)).toBeVisible(); // the chat stays behind it
  await m.getByRole('button', { name: 'إغلاق' }).first().click(); await expect(m).toHaveCount(0);
  await send(page, 'سحب للمبتكر');
  card = pg(page).locator('[data-cf="makerMove"]').last(); await expect(card).toBeVisible();
  await card.locator('[data-cf-back="direction"]').click(); // «غيّر»: the four choices
  for (const k of ['withdraw', 'deposit', 'approve', 'settle']) await expect(card.locator('[data-cf-opt="' + k + '"]')).toBeVisible();
  await card.locator('[data-cf-opt="approve"]').click();
  await card.locator('#cf-maker').click(); await expect(page.getByRole('option', { name: 'Antikiano', exact: true })).toHaveCount(0); // no pending request
  await page.getByRole('option', { name: 'Art Craft', exact: true }).click();
  await card.locator('[data-cf-open="makerMove"]').click();
  m = page.locator('.modal.vb-modal'); await expect(m).toContainText('تقرير مختصر — Art Craft');
  await expect(m).toContainText('طلب السحب #501 بمبلغ 1,200.00 ج.م على Dokan — توافق عليه دلوقتي؟'); await expect(m.locator('[data-vb-approve]')).toBeVisible(); // straight on the approval
  expect([mock.approvals.length, mock.withdrawCreates.length, mock.rejects.length]).toEqual([0, 0, 0]); // only its buttons write
});

test('chat-flows phase 4 part 2 — «غير سعر منتج Cushion»: the product found by itself, «السعر» picked as said, then the products page\'s price popup; «عدّل منتج» offers what its product allows', async ({ page }) => {
  await openAi(page, 'التشغيل');
  await send(page, 'غير سعر منتج Cushion');
  const card = pg(page).locator('[data-cf="productEdit"]'); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await expect(card.locator('[data-cf-in]')).toHaveValue('Cushion'); // the name said is searched — the matches come when the list lands
  await card.locator('[data-cf-product="9001"]').click(); // a pick adds it (Safwat 29 Nov — several products), «التالي» goes on
  await expect(card.locator('[data-cf-pcard="9001"]')).toContainText('IBTA4040PAHC000013'); await expect(card.locator('[data-cf-pcard="9001"] img')).toHaveCount(1);
  await card.locator('[data-cf-next="product"]').click();
  await expect(card.locator('[data-cf-done="what"]')).toContainText('السعر'); // said, and this product has a price to change
  await card.locator('[data-cf-open="productEdit"]').click();
  await expect(page.locator('.modal')).toContainText('تعديل سعر منتج'); await expect(pg(page)).toBeVisible(); // over the chat
  await page.keyboard.press('Escape'); await expect(page.locator('.modal')).toHaveCount(0);
  await send(page, 'إيه الأخبار؟'); await expect(pg(page).locator('[data-cf]')).toHaveCount(0); // the opened flow ends with the next message
  // nothing said about what: its choices — the price, «تحويل لمسودة» (it is published), the brand, the maker, its page
  await send(page, 'عدل منتج');
  const c2 = pg(page).locator('[data-cf="productEdit"]'); await c2.locator('[data-cf-in]').fill('IBTA4040'); await c2.locator('[data-cf-search]').click();
  await expect(c2.locator('[data-cf-pcard="9001"]')).toBeVisible(); await c2.locator('[data-cf-next="product"]').click(); // one match: added by the search itself
  await expect(c2.locator('[data-cf-opt]')).toHaveText([/السعر/, /تحويل لمسودة/, /القسم/, /المخزون/, /البراند/, /المبتكر/, /باقي البيانات/]);
  await c2.locator('[data-cf-opt="brand"]').click(); await c2.locator('[data-cf-open="productEdit"]').click();
  await expect(page.locator('.modal')).toContainText('نقل منتج لبراند تاني'); await page.keyboard.press('Escape');
  await expect(c2.locator('[data-cf-back]')).toHaveCount(2); // opened: «غيّر» stays on each answer (Safwat 30 Nov) — a new message starts the next one
  await send(page, 'عدل المنتج Cushion');
  const c3 = pg(page).locator('[data-cf="productEdit"]'); await c3.locator('[data-cf-product="9001"]').click(); await c3.locator('[data-cf-next="product"]').click();
  await c3.locator('[data-cf-opt="page"]').click(); await c3.locator('[data-cf-open="productEdit"]').click();
  const link = page.locator('.modal[data-mk-link]'); await expect(link).toContainText('صفحة المنتج'); // its page only by the member's press inside
  await link.locator('[data-mk-link-go]').click(); await expect(page).toHaveURL(/#products-edit-9001/);
});

// part 2b (agent-chat-flows decision 5, Safwat 28 Nov — «كمل الباقي»): a maker's data — the maker said picked, the part said picked,
// then his file in place with that part's own «تعديل» popup over the chat; the other parts offered when none was said
// Safwat 29 Nov (docs/superpowers/plans/2026-11-29-assistants-products.md decision 2): several products — Enter adds the SKU said, a pick adds
// one, × takes it off, each with its photo, name and SKU — then the bulk bar's own popup; or «أو ارفع شيت»: its kind, its template, the file
// checked against it and a review before «طبّق» writes

// Safwat 30 Nov («عايز يبقي فيه حاجة اقدر ارجع او اعدل عشان اعدل الايرور ده»): the products page's own refusal (editWhy) shows in the
// card before its popup, with «غيّر» on every answer — even after the popup opened
test('«تعديل منتج» on two makers\' products: «السعر» says one maker at a time; the refusal shows in the card with «غيّر» — a product taken off, the price popup opens; «غيّر» stays after it opened', async ({ page }) => {
  await openAi(page, 'التشغيل');
  await send(page, 'عدل منتج');
  const card = pg(page).locator('[data-cf="productEdit"]'); await expect(card).toBeVisible();
  await card.locator('[data-cf-in]').fill('IBTA4040'); await card.locator('[data-cf-search]').click(); await expect(card.locator('[data-cf-pcard="9001"]')).toBeVisible();
  await card.locator('[data-cf-in]').fill('Boho'); await card.locator('[data-cf-search]').click(); await expect(card.locator('[data-cf-pcard="9004"]')).toBeVisible();
  await card.locator('[data-cf-next="product"]').click();
  await expect(card.locator('[data-cf-opt="price"]')).toContainText('لمنتجات مبتكر واحد في المرة'); // two makers' products
  await card.locator('[data-cf-opt="price"]').click();
  await expect(card).toContainText('حدد منتجات مبتكر واحد بس'); await expect(card).toContainText('دوس «غيّر» جنب «المنتجات»');
  await expect(card.locator('[data-cf-done="what"]')).toHaveCount(0); await expect(page.locator('.modal')).toHaveCount(0); // nothing picked, nothing opened
  // «غيّر» on the products: the two picked stay — one taken off, then the price opens the products page's own popup
  await card.locator('[data-cf-back="product"]').click();
  await expect(card.locator('[data-cf-pcard]')).toHaveCount(2); await card.locator('[data-cf-unpick="9004"]').click();
  await card.locator('[data-cf-next="product"]').click(); await card.locator('[data-cf-opt="price"]').click();
  await card.locator('[data-cf-open="productEdit"]').click();
  await expect(page.locator('.modal')).toContainText('تعديل سعر منتج'); await page.keyboard.press('Escape'); await expect(page.locator('.modal')).toHaveCount(0);
  // opened: «غيّر» stays on its answers — the edit asked again
  await expect(card).toContainText('ولو عايز تغيّر حاجة دوس «غيّر» جنبها فوق');
  await card.locator('[data-cf-back="what"]').click(); await expect(card.locator('[data-cf-opt="brand"]')).toBeVisible();
  expect(asks().length).toBe(0); // the system's own steps — no model
});
test('«تعديل منتج» — several products (Enter / a pick adds, × takes off) then the bulk popup; a prices sheet checked and reviewed before it is written', async ({ page }) => {
  mock.pushEnabled = true;
  await openAi(page, 'التشغيل');
  await send(page, 'عدل منتج');
  const card = pg(page).locator('[data-cf="productEdit"]'); await expect(card).toBeVisible();
  await card.locator('[data-cf-in]').fill('IBTA4040PAHC000013'); await card.locator('[data-cf-in]').press('Enter'); // the SKU said exactly: added at once
  await expect(card.locator('[data-cf-pcard="9001"]')).toContainText('Cushion');
  await card.locator('[data-cf-in]').fill('Macrame'); await card.locator('[data-cf-in]').press('Enter'); // two matches: the list, a pick adds
  await expect(card.locator('.cf-res [data-cf-product]')).toHaveCount(2); await card.locator('[data-cf-product="9003"]').click();
  await card.locator('[data-cf-in]').fill('Boho'); await card.locator('[data-cf-in]').press('Enter'); await expect(card.locator('[data-cf-pcard="9004"]')).toBeVisible();
  await card.locator('[data-cf-unpick="9004"]').click(); await expect(card.locator('[data-cf-pcard]')).toHaveCount(2); // × takes it off
  await expect(card.locator('[data-cf-next="product"]')).toHaveText('التالي (2 منتجات)'); await card.locator('[data-cf-next="product"]').click();
  await expect(card.locator('[data-cf-done="product"]')).toContainText('2 منتجات: Cushion، Macrame Feathers');
  await expect(card.locator('[data-cf-opt="page"]')).toHaveCount(0); // one product's page only
  await card.locator('[data-cf-opt="publish"]').click(); await card.locator('[data-cf-open="productEdit"]').click();
  await expect(page.locator('.modal')).toBeVisible(); await expect(pg(page)).toBeVisible(); await page.keyboard.press('Escape');
  // the sheet: its kind first, the template, then the file — checked against it, reviewed, then «طبّق»
  await send(page, 'عدل منتج');
  const c2 = pg(page).locator('[data-cf="productEdit"]').last(); await c2.locator('[data-cf-sheet]').click();
  await expect(c2.locator('[data-cf-sheet-file]')).toHaveCount(0); // the kind first
  await c2.locator('[data-cf-sheet-kind="prices"]').click(); await expect(c2.locator('[data-cf-sheet-tpl="prices"]')).toBeVisible();
  await expect(c2).toContainText('SKU · Regular Price · Sale Price');
  // a column of another kind refuses the sheet («يتراجع مع القوالب»)
  await c2.locator('[data-cf-sheet-file]').setInputFiles({ name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('SKU,Regular Price,image1\nIBTA4040PAHC000013,600,x\n') });
  await expect(c2.locator('[data-cf-sheet-err]')).toContainText('مش في قالب «الأسعار»: image1');
  await c2.locator('[data-cf-sheet-file]').setInputFiles({ name: 'p.csv', mimeType: 'text/csv', buffer: Buffer.from('SKU,Regular Price,Sale Price\nIBTA4040PAHC000013,700,650\nNOPE-1,1,1\n') });
  await expect(c2.locator('[data-cf-done="product"]')).toContainText('شيت «الأسعار» — 1 منتج'); await expect(c2.locator('[data-cf-opt]')).toHaveCount(0); // no «التعديل» for a sheet
  await c2.locator('[data-cf-open="productEdit"]').click();
  const rev = page.locator('[data-psheet-review="prices"]'); await expect(rev).toBeVisible();
  await expect(rev.locator('[data-psheet-row="IBTA4040PAHC000013"]')).toContainText('سعر البيع'); await expect(rev.locator('[data-psheet-missing]')).toContainText('NOPE-1');
  const before = (mock.productWrites || []).length;
  await page.locator('[data-psheet-apply]').click(); await expect(rev).toHaveCount(0);
  const w = (mock.productWrites || []).slice(before); expect(w.map((x) => x.action)).toEqual(['products_batch']);
  expect(w[0].update).toEqual([{ id: 9001, regular_price: '700', sale_price: '650' }]);
});
test('«تعديل منتج» — a sheet of SKUs («قايمة منتجات», first of the kinds) picks the products, then the edit is asked as for picked ones', async ({ page }) => {
  await openAi(page, 'التشغيل');
  await send(page, 'عدل منتج');
  const card = pg(page).locator('[data-cf="productEdit"]'); await expect(card).toBeVisible();
  await card.locator('[data-cf-sheet]').click();
  await expect(card.locator('[data-cf-sheet-kind]')).toHaveCount(5); await expect(card.locator('[data-cf-sheet-kind]').first()).toContainText('قايمة منتجات');
  await card.locator('[data-cf-sheet-kind="list"]').click(); await expect(card).toContainText('عمود واحد: SKU');
  await card.locator('[data-cf-sheet-file]').setInputFiles({ name: 'mine.csv', mimeType: 'text/csv', buffer: Buffer.from('SKU,Regular Price\nIBTA4040PAHC000013,1\nIBTB0CSW6RFTM,\n') });
  await expect(card.locator('[data-cf-pcard]')).toHaveCount(2); await expect(card.locator('[data-cf-many="2"]')).toContainText('اتضاف 2 منتجات من الشيت');
  await card.locator('[data-cf-next="product"]').click();
  await expect(card.locator('[data-cf-done="product"]')).toContainText('2 منتجات: Cushion، Macrame Feathers');
  await expect(card.locator('[data-cf-opt="publish"]')).toBeVisible(); // its edits asked — nothing of the sheet's other columns written
  await card.locator('[data-cf-opt="publish"]').click(); await card.locator('[data-cf-open="productEdit"]').click();
  await expect(page.locator('.modal')).toBeVisible(); await page.keyboard.press('Escape');
  expect((mock.productWrites || []).length).toBe(0); expect(asks().length).toBe(0);
});
// a redraw keeps what the member types in a step's box (IBChatFlow keepBox — CI 30 Nov): the products landing draws the card again and
// adds the SKU Enter was pressed on while they loaded — only that text leaves the box; what was typed on since stays, with the focus
test('«تعديل منتج» — Enter before the products landed: that product is added when they land, and what was typed in the box since stays', async ({ page }) => {
  await openAi(page, 'التشغيل');
  let land; const gate = new Promise((r) => { land = r; });
  await page.route('**/rest/v1/products*', async (route) => { await gate; await route.fallback(); }); // the products held on their way
  await send(page, 'عدل منتج');
  const card = pg(page).locator('[data-cf="productEdit"]'); const box = card.locator('[data-cf-in]'); await expect(card).toBeVisible();
  await box.fill('IBTA4040PAHC000013'); await box.press('Enter'); // its SKU said exactly, the list not there yet
  await expect(card.locator('[data-cf-loading]')).toContainText('بنحمّل المنتجات'); await expect(box).toBeFocused();
  await box.fill('Boho'); // the next one typed meanwhile
  land();
  await expect(card.locator('[data-cf-pcard="9001"]')).toContainText('Cushion'); // added by itself, as Enter asked
  await expect(box).toHaveValue('Boho'); await expect(box).toBeFocused(); // …and the box keeps what is being typed, and its focus
  await box.press('Enter'); await expect(card.locator('[data-cf-pcard="9004"]')).toBeVisible(); await expect(box).toHaveValue('');
  expect(asks().length).toBe(0);
});

test('chat-flows phase 4 part 2b — «غير تليفون المبتكر Art Craft»: the maker and «بيانات الاتصال» picked, his file\'s contact popup over the chat', async ({ page }) => {
  await openAi(page, 'خدمة المبتكرين');
  await send(page, 'غير تليفون المبتكر Art Craft');
  const card = pg(page).locator('[data-cf="makerEdit"]'); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await expect(card.locator('[data-cf-done="vendor"]')).toContainText('Art Craft'); await expect(card.locator('[data-cf-done="what"]')).toContainText('بيانات الاتصال');
  const at = await page.evaluate(() => location.hash);
  await card.locator('[data-cf-open="makerEdit"]').click();
  const m = page.locator('.modal[role=dialog]', { hasText: 'بيانات الاتصال — Art Craft' }); await expect(m).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe(at); // the chat's page — his file opened where you are
  await m.getByRole('button', { name: 'إلغاء' }).click(); await expect(m).toHaveCount(0);
  await expect(page.locator('.drawer')).toHaveCount(0); // his file went with the popup — the chat as it was
  // nothing said: the maker asked, then the parts
  await send(page, 'عدل بيانات المبتكر');
  const c2 = pg(page).locator('[data-cf="makerEdit"]'); await expect(c2).toContainText('أنهي مبتكر؟');
  await c2.locator('#cf-maker').click(); await page.getByRole('option', { name: 'Art Craft', exact: true }).click();
  await expect(c2.locator('[data-cf-opt]')).toHaveText([/بيانات الهوية/, /بيانات الاتصال/, /الاتفاق التجاري/, /الحساب البنكي/]);
  await c2.locator('[data-cf-opt="identity"]').click(); await c2.locator('[data-cf-open="makerEdit"]').click();
  const idm = page.locator('.modal[role=dialog]', { hasText: 'بيانات الهوية — Art Craft' }); await expect(idm).toBeVisible();
  await idm.getByRole('button', { name: 'حفظ', exact: true }).click(); await expect(idm).toHaveCount(0); // the file's own save
  await expect(page.locator('.drawer')).toHaveCount(0); await expect(pg(page).locator('#mk-ask')).toBeVisible();
});

// the ask popups (2026-11-28-ask-popups.md, phase A — Safwat 28 Nov): a report asked = «املا التفاصيل من اللينك ده»; its popup picks the
// element, the data type, one state or more and the makers (none = all); «ابعت» = the member's line and «البيانات جاهزة في اللينك ده»,
// whose popup lists the rows from his own pages — no model
test('ask popups A — «عايز تقرير بالأوردرات المتأخرة»: the link, the popup filled from the words, a second state and a maker, then «افتح التقرير» with the rows', async ({ page }) => {
  await openAi(page, 'التشغيل');
  await send(page, 'عايز تقرير بالأوردرات المتأخرة');
  await expect(lastAns(page)).toContainText('املا التفاصيل من اللينك ده'); expect(asks().length).toBe(0);
  await lastAns(page).locator('[data-mk-rep-ask]').click();
  const pop = page.locator('[data-rq]'); await expect(pop).toBeVisible();
  await expect(pop.locator('#rq-el-0')).toContainText('الأوردرات الرئيسية'); await expect(pop.locator('#rq-ty-0')).toContainText('حالة التأخير');
  await expect(pop.locator('#rq-st-0')).toContainText('متأخر');
  await pop.locator('#rq-st-0').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="risk"]').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  await expect(pop.locator('#rq-it-0')).toContainText('كل المبتكرين');
  await pop.locator('[data-rq-send]').click(); await expect(pop).toHaveCount(0);
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('تقرير: الأوردرات الرئيسية › حالة التأخير › متأخر، قابل للتأخير');
  await expect(lastAns(page)).toContainText('البيانات جاهزة في اللينك ده');
  const want = await page.evaluate(() => window.OrdersApp.query({}, 100000).rows.filter((o) => !['مكتمل', 'ملغي', 'استرجاع', 'فشل'].includes(o.status) && (o.delivery === 'late' || o.delivery === 'risk')).length);
  await lastAns(page).locator('[data-mk-rep-open]').click();
  const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible();
  expect(want).toBeGreaterThan(0); if (want) await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(want); else await expect(rep.locator('[data-rq-empty]')).toBeVisible();
  // the report popup (2026-11-28-smart-actions.md, report — Safwat 28 Nov): every column of the orders, a search, the filter, the period
  // (the system's own picker — «كل الفترات» to begin) and the money totals over the rows kept
  await expect(rep.locator('[data-rq-tbl] thead th')).toContainText(['رقم الأوردر', 'المحافظة', 'تاريخ الأوردر', 'تاريخ التأكيد', 'المبتكرين', 'القطع', 'التأخير', 'العربون', 'الإجمالي']);
  await expect(rep.locator('[data-rq-period]')).toContainText('كل الفترات'); await expect(rep.locator('[data-rq-total]')).toContainText('إجمالي النتايج');
  const first = ((await rep.locator('[data-rq-tbl] tbody tr').first().locator('td').first().textContent()) || '').trim();
  await rep.locator('[data-rq-q]').fill('zzqq'); await expect(rep.locator('[data-rq-empty]')).toContainText('مفيش صفوف بالفلتر ده');
  await expect(rep.locator('[data-rq-line]')).toContainText('0 من ' + want); await expect(rep.locator('[data-rq-q]')).toBeFocused(); // the box keeps its focus as the table redraws
  await rep.locator('[data-rq-q]').fill(first.replace('#', '')); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(1);
  await rep.locator('[data-rq-clear]').click(); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(want);
  if (await rep.locator('[data-rq-filter]').count()) { await rep.locator('[data-rq-filter]').click(); await expect(rep.locator('[data-rq-filters]')).toBeVisible(); }
  // a period with no late order in it: the note says so, «مسح الفلاتر» brings them back
  await rep.locator('[data-rq-period]').click(); const dp = page.locator('.dp.range'); await expect(dp).toBeVisible();
  await dp.getByLabel('من تاريخ').fill('01/01/2020'); await dp.getByLabel('من تاريخ').press('Tab'); await dp.getByLabel('إلى تاريخ').fill('02/01/2020'); await dp.getByLabel('إلى تاريخ').press('Tab');
  await dp.getByRole('button', { name: 'تحديث' }).click(); await expect(dp).toBeHidden();
  await expect(rep.locator('[data-rq-empty]')).toContainText('مفيش صفوف بالفلتر ده'); await expect(rep.locator('[data-rq-period]')).not.toContainText('كل الفترات');
  await rep.locator('[data-rq-clear]').click(); await expect(rep.locator('[data-rq-tbl] tbody tr')).toHaveCount(want);
  await rep.getByRole('button', { name: 'اقفل' }).click();
  // a maker picked: his orders only, and a second element in the same report
  await send(page, 'تقرير'); await lastAns(page).locator('[data-mk-rep-ask]').click();
  const p2 = page.locator('[data-rq]'); await p2.locator('#rq-el-0').click(); await page.getByRole('option', { name: 'الأوردرات الرئيسية', exact: true }).click();
  await p2.locator('#rq-ty-0').click(); await page.getByRole('option', { name: 'حالة التأخير', exact: true }).click();
  await p2.locator('#rq-st-0').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-opt="risk"]').click(); await page.locator('[data-mp-menu="rq-st-0"] [data-mp-done]').click();
  const maker = await page.evaluate(() => { const o = window.OrdersApp.query({}, 100000).rows.find((x) => x.delivery === 'risk' && x.vendors.length); return o ? o.vendors[0] : window.IBVendors.store.all()[0].name; });
  await p2.locator('#rq-it-0').click(); await page.locator('[data-mp-menu="rq-it-0"] [data-mp-opt="' + maker + '"]').click(); await page.locator('[data-mp-menu="rq-it-0"] [data-mp-done]').click();
  await p2.locator('[data-rq-more]').click(); await expect(p2.locator('[data-rq-part]')).toHaveCount(2);
  await p2.locator('[data-rq-send]').click(); await expect(p2.locator('.inline-note, [role=alert]').first()).toContainText('اختار العنصر'); // the second row is empty
  await p2.locator('[data-rq-x="1"]').click(); await p2.locator('[data-rq-send]').click();
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('— ' + maker);
  const mine = await page.evaluate((mk) => window.OrdersApp.query({}, 100000).rows.filter((o) => !['مكتمل', 'ملغي', 'استرجاع', 'فشل'].includes(o.status) && o.delivery === 'risk' && o.vendors.includes(mk)).length, maker);
  await lastAns(page).locator('[data-mk-rep-open]').click();
  expect(mine).toBeGreaterThan(0); const r2 = page.locator('[data-rq-report]'); if (mine) await expect(r2.locator('[data-rq-tbl] tbody tr')).toHaveCount(mine); else await expect(r2.locator('[data-rq-empty]')).toBeVisible();
  expect(asks().length).toBe(0);
});

// the ask popups, phase B (Safwat 28 Nov): «عايز أضيف حاجة» = «املا البيانات دي من اللينك ده»; the popup picks the kind and the element;
// a pick with steps runs them in the chat, a pick without = its page behind a link popup
// Safwat 28 Nov («حط في البوباب بتاع التقرير التحكم في الاعمدة عشان المستخدم يقدر يرتب و يظهر و يخفي الاعمدة اللي تعجبوا»): «الأعمدة» in
// the report popup = the system's own «أعمدة الجدول» — a switch hides a column, the grip moves one (the first stays); it is the member's
// (user_prefs «table.cols», per report kind) and «مشاركة / تحميل» takes the same columns in the same order
test('the report popup\'s «الأعمدة»: hide one and move one, kept for the member; «رجوع للافتراضي»; the shared file has the same columns', async ({ page }) => {
  await openAi(page, 'التشغيل');
  const spec = { parts: [{ element: 'orders', type: 'delay', states: ['late', 'risk'], items: [] }] };
  const open = async () => { await page.evaluate((s) => window.IBReportAsk.result(s), spec); const rep = page.locator('[data-rq-report]'); await expect(rep).toBeVisible(); return rep; };
  let rep = await open();
  const heads = async () => (await rep.locator('[data-rq-tbl] thead th:not([hidden])').allTextContents()).map((x) => x.trim());
  const before = await heads(); expect(before).toContain('المحافظة'); expect(before[before.length - 1]).toBe('الإجمالي');
  await rep.locator('[data-rq-cols]').click();
  const form = page.locator('.modal', { hasText: 'أعمدة الجدول — تقرير الأوردرات الرئيسية › حالة التأخير' }); await expect(form).toBeVisible();
  await expect(form.locator('[data-col-item]').first()).toContainText('ثابت'); // the first column stays
  await form.locator('[data-col-item="المحافظة"] [role="switch"]').click(); await expect(form.locator('[data-col-item="المحافظة"] [role="switch"]')).toHaveAttribute('aria-checked', 'false');
  await form.locator('[data-col-item="الإجمالي"] [data-grip]').focus(); await page.keyboard.press('ArrowUp'); // «الإجمالي» before «العربون»
  await form.getByRole('button', { name: 'حفظ' }).click(); await expect(form).toHaveCount(0);
  const after = await heads(); expect(after).not.toContain('المحافظة');
  expect(after.indexOf('الإجمالي')).toBe(after.indexOf('العربون') - 1);
  await expect(rep.locator('[data-rq-tbl] tbody tr').first().locator('td:not([hidden])')).toHaveCount(after.length); // the rows follow their heads
  // «مشاركة / تحميل»: the same columns, in the same order (the totals too)
  await page.evaluate(() => { window.__rqShare = null; window.IBShare.open = (x) => { window.__rqShare = x; }; });
  await rep.locator('[data-rq-share]').click();
  const shared = await page.evaluate(() => window.__rqShare);
  expect(shared.headers).toEqual(after); expect(shared.rows[0].length).toBe(after.length); if (shared.total) expect(shared.total.length).toBe(after.length);
  // the member's own: the popup again (and his user_prefs) has it
  await rep.getByRole('button', { name: 'اقفل' }).click(); rep = await open();
  expect(await heads()).toEqual(after);
  await expect.poll(() => page.evaluate(() => { const v = window.IBPrefs && window.IBPrefs.get('table.cols'); return !!(v && v['rq:orders.delay']); })).toBe(true);
  // «رجوع للافتراضي»
  await rep.locator('[data-rq-cols]').click(); await page.locator('.modal [data-col-reset]').click();
  await expect.poll(heads).toEqual(before);
});

test('ask popups B — «عايز أضيف حاجة»: the popup, «رقم مالي» › «حركة على حساب مبتكر» = the maker-money steps; «امسح قسم» (both said, no popup) = the categories page by a link', async ({ page }) => {
  await openAi(page, 'المحاسب');
  await send(page, 'عايز أضيف حاجة');
  await expect(lastAns(page)).toContainText('املا البيانات دي من اللينك ده'); expect(asks().length).toBe(0);
  await lastAns(page).locator('[data-mk-rqa-ask]').click();
  const pop = page.locator('[data-rqq]'); await expect(pop.locator('[data-rqq-opt="verb:add"]')).toHaveAttribute('aria-checked', 'true'); // said
  await pop.locator('[data-rqq-go]').click(); await expect(pop).toContainText('اختار العنصر');
  await pop.locator('[data-rqq-opt="element:money"]').click(); await pop.locator('[data-rqq-opt="sub:makerMove"]').click(); await pop.locator('[data-rqq-go]').click();
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('طلب: إضافة رقم مالي — حركة على حساب مبتكر');
  const card = pg(page).locator('[data-cf="makerMove"]'); await expect(card).toBeVisible(); await expect(card).toContainText('عايز تعمل إيه على حساب المبتكر؟');
  // no steps for this one yet: its page behind the link popup — the chat stays
  await send(page, 'امسح قسم'); await pg(page).getByRole('button', { name: 'ألغي ونبتدي في الجديد' }).click(); // the steps still open ask first (decision 1)
  // a category is the operations' work, not the accountant's (2026-11-28-agent-specialties.md): «روح للتشغيل الذكي» — he takes the pick
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «حذف قسم» شغل التشغيل الذكي');
  await lastAns(page).locator('[data-mk-scope="stock"] [data-mk-scope-go]').click();
  await expect(pg(page).locator('[data-mk-greet="stock"]')).toContainText('أنا عرفت طلبك من «المحاسب الذكي»');
  // the kind and the element both said: no popup between — the answer for that pick straight away
  await expect(lastAns(page)).toContainText('تاب «الأقسام» في المنتجات'); await expect(lastAns(page).locator('[data-mk-rqa-ask]')).toHaveCount(0);
  const at = await page.evaluate(() => location.hash);
  await lastAns(page).locator('[data-mk-rqa-page="products-cats"]').click(); await expect(page.locator('[data-mk-link]')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe(at);
  expect(asks().length).toBe(0);
});

// «كيف / اشرحلي…» (2026-11-28-faults-howto.md, phase B — Safwat 28 Nov): a «how do I» in any assistant = the ready answer — numbered steps
// with the system's screens (a click opens one big) — before the steps and the popups; a «how» it doesn't name = the guides as chips.
// «إزاي» itself goes to «المعلم الذكي» (2026-11-28-teacher.md decision 2 — «لو حد سال ازاي لاي مساعد تاني يوديه للمعلم الذكي»)
test('«إزاي أضيف مبتكر» = «روح للمعلم الذكي», not the add-maker steps; «كيف أضيف مبتكر» = the steps with their screens; «اشرحلي…» = the guides to pick', async ({ page }) => {
  await openAi(page, 'المحاسب');
  await send(page, 'إزاي أضيف مبتكر');
  await expect(lastAns(page).locator('[data-mk-handoff="teacher"]')).toBeVisible(); await expect(pg(page).locator('[data-cf]')).toHaveCount(0);
  await send(page, 'كيف أضيف مبتكر');
  const card = lastAns(page).locator('[data-howto="add.maker"]');
  await expect(card).toBeVisible(); await expect(card.locator('[data-ht-step]')).toHaveCount(3);
  await expect(card.locator('[data-ht-step="1"]')).toContainText('إضافة مبتكر');
  await expect.poll(() => card.locator('[data-ht-step="1"] img').evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(100); // the screen loads
  await expect(pg(page).locator('[data-cf]')).toHaveCount(0); // not the add-maker steps
  await card.locator('[data-ht-step="2"] .ht-shot').click(); await expect(page.locator('[data-ht-big]')).toBeVisible();
  await page.keyboard.press('Escape');
  await send(page, 'اشرحلي أستخدم السيستم');
  const menu = lastAns(page).locator('[data-howto-menu]'); await expect(menu).toBeVisible();
  await menu.locator('[data-ht-pick="settle.maker"]').click();
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('إزاي أحاسب مبتكر');
  await expect(lastAns(page).locator('[data-howto="settle.maker"] [data-ht-step]')).toHaveCount(4);
  expect(asks().length).toBe(0); // no model
});

// the specialties (2026-11-28-agent-specialties.md — Safwat 28 Nov: «لو طلبت تصميم من المبرمج … يقولي ده مش اختصصي ويسالني افتح تيكت
// للديزاينر البشري او روح للديزانر الذكي … و الديزاينر يقولي "انا عرفت طلبك" … و يبتدي يديني الاختيارت علي حيسب الطلب»): another
// assistant's work is a card — «افتح طلب لفريق …» (the team's own «طلب جديد» over the chat, filled) and «روح لـ…» (its chat greets
// «أنا عرفت طلبك» and starts the same steps at once, no model)
test('specialties — «اعمل بوست» asked of the developer: «ده مش اختصاصي»; the team\'s «طلب جديد» filled, or «روح للديزاينر الذكي» = «أنا عرفت طلبك» and the post steps', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'اعمل بوست');
  const card = lastAns(page).locator('[data-mk-scope="designer"]'); await expect(card).toBeVisible();
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «بوست جديد» شغل الديزاينر الذكي');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('المبرمج الذكي');
  await expect(pg(page).locator('[data-cf]')).toHaveCount(0); expect(asks().length).toBe(0); // not run here, and no model
  // the human team: «طلب جديد» of «طلبات الفريق» over the chat, the designer's team and the request in it
  await expect(card.locator('[data-mk-scope-team]')).toHaveText('افتح طلب لفريق ديزاينر'); await card.locator('[data-mk-scope-team]').click();
  const tk = page.locator('.modal', { hasText: 'طلب جديد' }); await expect(tk).toBeVisible();
  await expect(tk.locator('#t-role')).toContainText('ديزاينر'); await expect(tk.locator('#t-title')).toHaveValue('اعمل بوست');
  await expect(tk.locator('#t-desc')).toHaveValue('اعمل بوست\nاتبعت من شات «المبرمج الذكي».'); // «الوصف» is required there: filled too
  await expect(pg(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(tk).toHaveCount(0);
  expect(mock.tickets.length).toBe(1); // only its own «ابعت» writes
  // the AI one: its chat, «أنا عرفت طلبك», the member's line, then the post's steps at once
  await expect(card.locator('[data-mk-scope-go]')).toHaveText('روح للديزاينر الذكي'); await card.locator('[data-mk-scope-go]').click();
  await expect(pg(page).getByRole('tab', { name: /الديزاينر/, selected: true })).toBeVisible();
  await expect(pg(page).locator('[data-mk-greet="designer"]')).toHaveText(/^أهلا يا \S+، أنا عرفت طلبك من «المبرمج الذكي» — يلا نبدأ على طول\.$/);
  await expect(pg(page).locator('.mk-msg.user').last()).toHaveText('اعمل بوست');
  await expect(pg(page).locator('[data-cf="post"]')).toBeVisible(); await expect(lastAns(page)).toContainText('هسألك كام سؤال');
  await expect(lastAns(page).locator('[data-mk-src]')).toHaveText('الديزاينر الذكي'); expect(asks().length).toBe(0);
  // its own work stays here: «اعمل بوست» to the designer is his steps, no card
  await pg(page).locator('[data-cf="post"] [data-cf-cancel]').click();
  await send(page, 'اعمل بوست'); await expect(pg(page).locator('[data-cf="post"]')).toBeVisible(); await expect(pg(page).locator('[data-mk-scope]')).toHaveCount(0);
});

// Safwat 29 Nov — «لو دخلت عند الديزاينر الذكي و طلبت منه تغيير حالة اوردر - يقولي لا ده مش اختصاصي ده اختصاص التشغيل و يفتحلي شات التشغيل
// بالطلب اللي طلبته» (docs/superpowers/plans/2026-11-29-assistants-products.md decision 1): the request said in the first person too
test('specialties — «عايز اغير حالة الاوردر» asked of the designer: «ده مش اختصاصي — شغل التشغيل الذكي», then its chat with the order\'s steps', async ({ page }) => {
  await openAi(page, 'الديزاينر');
  await send(page, 'عايز اغير حالة الاوردر 180656');
  const card = lastAns(page).locator('[data-mk-scope="stock"]'); await expect(card).toBeVisible();
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «تعديل أوردر» شغل التشغيل الذكي');
  await expect(pg(page).locator('[data-cf]')).toHaveCount(0); expect(asks().length).toBe(0); // not run at the designer, and no model
  await card.locator('[data-mk-scope-go]').click();
  await expect(pg(page).getByRole('tab', { name: /التشغيل/, selected: true })).toBeVisible();
  await expect(pg(page).locator('[data-mk-greet="stock"]')).toContainText('أنا عرفت طلبك من «الديزاينر الذكي»');
  await expect(pg(page).locator('.mk-msg.user').last()).toHaveText('عايز اغير حالة الاوردر 180656');
  await expect(pg(page).locator('[data-cf="order"]')).toBeVisible(); expect(asks().length).toBe(0);
});

test('specialties — a pick from «إجراءات ذكية» goes the same way: «إضافة مصروف» from the designer = «روح للمحاسب الذكي» and its steps; the menu\'s five are the assistant\'s own work', async ({ page }) => {
  await openAi(page, 'الديزاينر');
  const btn = pg(page).locator('[data-smart-btn="designer"]'); const menu = page.locator('[data-smart-menu="designer"]');
  await btn.click(); await expect(menu).toBeVisible();
  await expect(menu.locator('[data-smart-item]')).toHaveText(['إضافة تصميم', 'تعديل تصميم', 'طلبات الفريق الجديدة']);
  await menu.locator('[data-smart-add]').click();
  const pop = page.locator('.modal[data-smart]'); await expect(pop).toBeVisible();
  await pop.locator('[data-smart-kind="request"]').click(); await pop.locator('[data-rqq-opt="verb:add"]').click();
  await pop.locator('[data-rqq-opt="element:money"]').click(); await pop.locator('[data-rqq-opt="sub:expense"]').click(); await pop.locator('[data-smart-go]').click();
  await expect(pop).toHaveCount(0);
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('طلب: إضافة رقم مالي — مصروف');
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «إضافة مصروف» شغل المحاسب الذكي'); await expect(pg(page).locator('[data-cf]')).toHaveCount(0);
  await lastAns(page).locator('[data-mk-scope="accountant"] [data-mk-scope-go]').click();
  await expect(pg(page).locator('[data-mk-greet="accountant"]')).toContainText('أنا عرفت طلبك من «الديزاينر الذكي»');
  await expect(pg(page).locator('.mk-msg.user').last()).toContainText('طلب: إضافة رقم مالي — مصروف'); // the pick itself, not its words guessed again
  await expect(pg(page).locator('[data-cf="expense"]')).toBeVisible(); expect(asks().length).toBe(0);
  // it counts with the one whose work it is: the accountant's five keep it first
  await pg(page).locator('[data-cf="expense"] [data-cf-cancel]').click();
  const kept = mock.prefs.find((r) => r.key === 'ai.smart'); expect(Object.keys((kept && kept.data.accountant) || {})).toContain('rq:add.money.expense');
  expect(Object.keys((kept && kept.data.designer) || {})).not.toContain('rq:add.money.expense');
});

// the shipping plan task 8 (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decision 15): «التشغيل الذكي» answers the
// shipments from the system (the stuck one with its rows behind «افتح التفاصيل»), and a manual shipment's stage is the chat's steps then the
// «التتبع» tab's own popup filled — its «حفظ» is the member's; a Bosta shipment is not offered (Bosta moves its own)
test('task 8 — «التشغيل الذكي»: the shipments by number and their rows; «غيّر مرحلة الشحنة» = the steps then the tab\'s popup filled, saved by the member', async ({ page }) => {
  const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
  mock.ship.rows.push({ id: 'cuber', name: 'أوبر', kind: 'manual', logo: null, track_url: null, account: 'محفظة إلكترونية', active: true, builtin: false, sort: 1 });
  mock.ship.track.push({ order_id: 181668, company: 'cuber', tracking: null, link: null, note: null, carrier_state: null, stage: 'transit', stage_at: ago(5), started_at: ago(6), finished_at: null },
    { order_id: 180686, company: 'bosta', tracking: '70123457', link: null, note: null, carrier_state: 'Out for delivery', stage: 'out', stage_at: ago(0), started_at: ago(1), finished_at: null });
  await openAi(page, 'التشغيل الذكي');
  await send(page, 'فيه شحنات واقفة؟');
  await expect(lastAns(page)).toContainText('شحنات واقفة أو فيها مشكلة: 1'); expect(asks().length).toBe(0);
  await pg(page).locator('[data-mk-dets]').last().locator('[data-mk-det="ship_stuck"]').click();
  const pop = page.locator('.modal[data-ag-det="ship_stuck"]'); await expect(pop).toBeVisible();
  await expect(pop.locator('[data-ag-det-tbl] tbody tr')).toHaveCount(1); await expect(pop.locator('[data-ag-det-tbl] tbody tr')).toContainText('IB-181668');
  await expect(pop.locator('[data-ag-det-tbl] tbody tr')).toContainText('أوبر');
  await page.keyboard.press('Escape'); await expect(pop).toHaveCount(0);

  await send(page, 'غير مرحلة الشحنة');
  const card = pg(page).locator('[data-cf="shipStage"]'); await expect(card).toBeVisible(); expect(asks().length).toBe(0);
  await card.locator('#cf-pick').click();
  await expect(page.getByRole('option', { name: /IB-180686/ })).toHaveCount(0); // Bosta's shipment: Bosta moves its stage
  await page.getByRole('option', { name: /IB-181668/ }).click();
  await expect(card).toContainText('المرحلة الجديدة؟'); await expect(card.locator('[data-cf-opt="transit"]')).toHaveCount(0); // its stage now
  await card.locator('[data-cf-opt="out"]').click();
  await expect(card).toContainText('ملاحظة على المرحلة؟'); await card.locator('[data-cf-skip="note"]').click();
  await card.locator('[data-cf-open="shipStage"]').click();
  const dlg = page.locator('.modal[role=dialog]', { hasText: 'مرحلة شحنة IB-181668' }); await expect(dlg).toBeVisible();
  await expect(dlg.locator('#stage')).toContainText('خرجت للتوصيل'); // the stage the chat picked, filled
  expect(mock.ship.calls.filter((c) => c.fn === 'tracking_stage_set').length).toBe(0); // nothing written from the chat
  await dlg.getByRole('button', { name: 'حفظ' }).click(); await expect(dlg).toBeHidden();
  expect(mock.ship.calls.find((c) => c.fn === 'tracking_stage_set').args).toMatchObject({ p_order: 181668, p_stage: 'out' });
});
