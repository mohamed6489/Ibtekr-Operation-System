import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// ش40 (the owner 17 Nov — «اعملي في السيتينج في قسم الذكاء الاصطناعي المساعدين و قسمها المصمم الاصطناعي و المبرمج الاصطناعي و الميديا باير
// الاصطناعي و حط لكل واحد فيهم قواعد و سكيلز … و خلي القواعد اقدر اعملها قسم و الاسكيلز نفس الكلام» · «ياريت الستسنج دي [التاجز] تيبقا
// موجودة في المصمم الاصطناعي») and ش41 (HR «الفريق»: «شيل الدور من الصفحة عشان موجود في الفلتر"). Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page); });
test.afterEach(() => { expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}

test('«المساعدين» — a tab per assistant (+ مساعد جديد · أرشف): under it its own card, its outside brain, its rules and skills (an item says its assistants) and its sources; the designer\'s trend tags', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  // the nine of the system (the legal one since 0322), in their order: a tab each (the owner 22 Nov — «بدل ما المساعدين تحت بعض تفصلهم في تابس»)
  await expect(page.locator('[data-ag-tab]')).toHaveText(['الميديا باير الذكي', 'الديزاينر الذكي', 'المبرمج الذكي', 'التشغيل الذكي', 'خدمة العملاء الذكية', 'خدمة المبتكرين الذكية', 'المحاسب الذكي', 'الموارد البشرية الذكية', 'الشؤون القانونية']);
  // a new assistant: the name, the page that opens it, the data it reads — it opens on its own tab in «الذكاء الاصطناعي»
  await page.locator('[data-set-ag-add]').click();
  const md = page.locator('.modal[role=dialog]', { hasText: 'مساعد جديد' });
  await md.locator('input').first().fill('مساعد المنتجات');
  await md.locator('[data-ag-sees] .chip', { hasText: 'الأوردرات' }).click();
  await md.getByRole('button', { name: 'ضيف المساعد' }).click();
  await expect(page.locator('#pg-ai [role=tab][aria-selected=true]')).toContainText('مساعد المنتجات');
  const added = mock.mkt.aiAgents.find((a) => a.name === 'مساعد المنتجات');
  expect(added).toMatchObject({ perm: 'orders.view', sees: ['orders'], builtin: false });
  // back in the settings: a rule for two assistants, then one for all of them
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await expect(page.locator('[data-ag-tab]')).toContainText(['مساعد المنتجات']);
  await page.locator('[data-ag-tab="designer"]').click(); // a rule added in the designer's tab is his; the buyer is added to it
  await page.locator('[data-kb-add="rules"]').click();
  let f = page.locator('.modal[role=dialog]', { hasText: 'قاعدة جديدة' });
  await f.locator('input').nth(0).fill('البراند'); await f.locator('input').nth(1).fill('الألوان'); await f.locator('textarea').fill('أخضر غامق ودهبي');
  await expect(f.locator('[data-kb-agent="designer"]')).toHaveAttribute('aria-pressed', 'true'); await f.locator('[data-kb-agent="buyer"]').click();
  await f.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(page.locator('[data-kb="rules"] [data-kb-item]')).toContainText('الألوان');
  expect(mock.mkt.aiKb.filter((k) => k.kind === 'rules').map((k) => [k.section, k.title, k.agents])).toEqual([['البراند', 'الألوان', ['designer', 'buyer']]]);
  await expect(page.locator('[data-kb="rules"] [data-kb-to]')).toHaveText('الديزاينر الذكي · الميديا باير الذكي');
  await page.locator('[data-kb="rules"] [data-kb-add-item="rules:البراند"]').click();
  f = page.locator('.modal[role=dialog]', { hasText: 'قاعدة جديدة' });
  await f.locator('input').nth(1).fill('الكلام'); await f.locator('[data-kb-agent="all"]').click(); await f.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect.poll(() => mock.mkt.aiKb.filter((k) => k.kind === 'rules').map((k) => [k.title, k.agents])).toEqual([['الألوان', ['designer', 'buyer']], ['الكلام', []]]);
  // the accountant's tab: the one for all of them only, and a new skill added there is his
  await page.locator('[data-ag-tab="accountant"]').click();
  await expect(page.locator('[data-kb="rules"] [data-kb-item]')).toHaveCount(1);
  await expect(page.locator('[data-kb="rules"] [data-kb-to]')).toHaveText('كل المساعدين');
  await expect(page.locator('[data-trend-chips]')).toHaveCount(0); // the tags are the designer's
  await page.locator('[data-kb-add="skills"]').click();
  f = page.locator('.modal[role=dialog]', { hasText: 'سكيل جديدة' });
  await expect(f.locator('[data-kb-agent="accountant"]')).toHaveAttribute('aria-pressed', 'true');
  await f.locator('input').nth(0).fill('التحليل'); await f.locator('input').nth(1).fill('المصروفات الكبيرة');
  await f.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect.poll(() => mock.mkt.aiKb.filter((k) => k.kind === 'skills').map((k) => [k.section, k.agents])).toEqual([['التحليل', ['accountant']]]);
  // the accountant's own card, its outside brain (automatic until one is picked) and its shipped sources
  await expect(page.locator('[data-ag-row="accountant"]')).toContainText('الحسابات');
  await expect(page.locator('[data-ag-brain]')).toHaveAttribute('data-ag-brain', 'auto'); await expect(page.locator('#ag-brain-accountant')).toHaveText('تلقائي');
  await expect(page.locator('[data-ag-sources]')).toHaveAttribute('data-ag-sources', 'default');
  await expect(page.locator('[data-ag-srcs="accountant"] .ag-src b')).toContainText(['مصلحة الضرائب المصرية', 'Dokan Docs']);
  // «أرشف» the new assistant in its tab — gone from «الذكاء الاصطناعي», its tab marked, «رجّعه» there
  const tab = page.locator('[data-ag-tab]', { hasText: 'مساعد المنتجات' });
  await tab.click();
  await page.locator('#pg-settings').getByRole('button', { name: 'أرشف' }).click();
  await page.locator('.modal').getByRole('button', { name: 'أرشف' }).click();
  await expect.poll(() => !!mock.mkt.aiAgents.find((a) => a.name === 'مساعد المنتجات').archived_at).toBe(true);
  await expect(tab).toContainText('مؤرشف'); await expect(page.locator('#pg-settings').getByRole('button', { name: 'رجّعه' })).toBeVisible();
  // the designer's tags: several at once, the # dropped; two words become one tag with _; a mark that is no letter is refused in words
  await page.locator('[data-ag-tab="designer"]').click();
  await page.locator('[data-trend-add="tags"]').click();
  await page.locator('.modal input').first().fill('#Macrame، ديكور_منزلي');
  await page.locator('.modal').getByRole('button', { name: /حفظ|ضيف|تم/ }).last().click();
  await expect(page.locator('[data-trend-chips="tags"] .chip')).toHaveText(['#macrame ✕', '#ديكور_منزلي ✕']);
  expect(mock.mkt.trendCfg.tags).toEqual(['macrame', 'ديكور_منزلي']);
  await page.locator('[data-trend-add="tags"]').click();
  await page.locator('.modal input').first().fill('خصم!');
  await page.locator('.modal').getByRole('button', { name: /حفظ|ضيف|تم/ }).last().click();
  await expect(page.locator('body')).toContainText('التاج كلمة واحدة');
  expect(mock.mkt.trendCfg.tags).toEqual(['macrame', 'ديكور_منزلي']);
});

test('ش41: HR «الفريق» has no «الدور» dropdown of its own — the role is in the head\'s «فلتر»', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'hr-team'; });
  await expect(page.locator('#pg-hr')).toBeVisible();
  await expect(page.locator('#hr-role')).toHaveCount(0);
  await expect(page.locator('#pg-hr')).not.toContainText('الدور: الكل');
});

test('ش42: «تعليمات الذكاء الاصطناعي» in tabs — the providers first, one section at a time', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const st = page.locator('#pg-settings');
  await expect(st.getByRole('tab')).toContainText(['مصادر الذكاء', 'الصور', 'الفيديو', 'المحتوى', 'المساعدين']);
  await expect(st.locator('[data-prov="text"]')).toBeVisible();
  await expect(st).not.toContainText('قواعد اللقطات');
  await st.getByRole('tab', { name: 'الصور', exact: true }).click();
  await st.getByRole('tab', { name: 'صور المنتجات' }).click(); // phase ي2: «الأدوات والافتراضي» (was «أدوات الكامبين») opens first
  await expect(st).toContainText('قواعد اللقطات');
  await expect(st.locator('[data-prov]')).toHaveCount(0);
  await st.getByRole('tab', { name: 'المساعدين' }).click();
  await expect(st.locator('[data-ag-tabs]')).toBeVisible();
  await expect(st).not.toContainText('قواعد اللقطات');
});

test('ش44: the media buyer\'s settings — the competitors (the same list) and the ad tags', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const st = page.locator('#pg-settings');
  await st.getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-ag-tab="buyer"]').click();
  await page.locator('[data-set-comp-add]').click();
  await page.locator('.modal #name').fill('Boho Corner');
  await page.getByRole('button', { name: 'ضيف المنافس' }).click();
  await expect(page.locator('[data-set-comp]')).toContainText(['Boho Corner']);
  expect(mock.mkt.competitors.map((c) => c.name)).toContain('Boho Corner');
  await page.locator('[data-ad-tag-add]').click();
  await page.locator('.modal input').first().fill('مكرمية، #ديكور   منزلي');
  await page.locator('.modal').getByRole('button', { name: /حفظ|ضيف|تم/ }).last().click();
  await expect(page.locator('[data-ad-tags] .chip')).toHaveText(['مكرمية ✕', 'ديكور منزلي ✕']);
  expect(mock.mkt.trendCfg.adTags).toEqual(['مكرمية', 'ديكور منزلي']);
});

// 0125 (agents-brain decisions 6 and 8 — «ريسيت او مسح لاكتر من قاعدة او اسكيلز»): the system's items carry «افتراضي» (and «متعدّل» once
// changed); pick several → «امسح المحدد» / «رجّع الافتراضي للمحدد»; «رجّع الافتراضي» in the head brings the kind back (the admin's own
// rows stay unless he ticks the box)
test('0125 — rules: pick two → delete; pick a changed default → back to its text; «رجّع الافتراضي» brings all back, the admin\'s own stays', async ({ page }) => {
  const DEF = [{ key: 'team.truth', kind: 'rules', section: 'الفريق كله', title: 'الأرقام من السيستم بس', text: 'نص أصلي 1' },
    { key: 'team.style', kind: 'rules', section: 'الفريق كله', title: 'طريقة الكلام', text: 'نص أصلي 2' }];
  mock = await installSupabaseMock(page, { mktAiKbDefaults: DEF, mktAiKb: [
    { kind: 'rules', section: 'الفريق كله', title: 'الأرقام من السيستم بس', text: 'نص أصلي 1', key: 'team.truth' },
    { kind: 'rules', section: 'الفريق كله', title: 'طريقة الكلام', text: 'متغيّر', key: 'team.style' },
    { kind: 'rules', section: 'بتاعتي', title: 'قاعدتي', text: 'نصي' }] });
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  const rules = page.locator('[data-kb="rules"]');
  await expect(rules.locator('[data-kb-def="default"]')).toHaveCount(1);
  await expect(rules.locator('[data-kb-def="changed"]')).toHaveCount(1);
  // the changed default back to its text
  await rules.locator('li', { hasText: 'طريقة الكلام' }).locator('[data-kb-pick]').check();
  await page.locator('[data-kb-reset-sel="rules"]').click();
  await expect(rules.locator('[data-kb-def="changed"]')).toHaveCount(0);
  expect(mock.mkt.aiKb.find((k) => k.key === 'team.style').text).toBe('نص أصلي 2');
  // pick two and delete them
  await rules.locator('li', { hasText: 'الأرقام من السيستم بس' }).locator('[data-kb-pick]').check();
  await rules.locator('li', { hasText: 'قاعدتي' }).locator('[data-kb-pick]').check();
  await expect(page.locator('[data-kb-bulk="rules"]')).toContainText('محدد 2');
  await page.locator('[data-kb-del-sel="rules"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'امسح' }).click();
  await expect(rules.locator('li')).toHaveCount(1);
  expect(mock.mkt.aiKb.filter((k) => k.kind === 'rules').map((k) => k.title)).toEqual(['طريقة الكلام']);
  expect(mock.mkt.aiKb.find((k) => k.title === 'طريقة الكلام').key).toBe('team.style');
  // «رجّع الافتراضي» for all: the deleted default comes back
  await page.locator('[data-kb-reset="rules"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'رجّع الافتراضي' }).click();
  await expect(rules.locator('li')).toHaveCount(2);
  expect(mock.mkt.writes.filter((w) => w.table === 'ai_agent_kb' && w.op === 'reset').map((w) => w.keys)).toEqual([['team.style'], 'all']);
});

test('the owner 17 Nov — «أعد الكتابة بالـ AI» in a rule\'s popup: the instructions popup, then the AI\'s title and details fill the form; «احفظ» saves them', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-kb-add="rules"]').click();
  const md = page.locator('.modal[role=dialog]', { hasText: 'جديدة' });
  await md.locator('input').nth(0).fill('الأرقام'); await md.locator('input').nth(1).fill('متخترعش');
  await md.locator('textarea').first().fill('ماتقولش رقم من دماغك');
  await md.locator('[data-kb-ai="rules"]').click();
  await page.locator('[data-ai-ask] textarea').fill('خليها أقصر');
  await page.locator('[data-ai-go]').click();
  await expect(md.locator('textarea').first()).toHaveValue('مكتوبة بالـ AI: ماتقولش رقم من دماغك');
  await expect(md.locator('input').nth(1)).toHaveValue('متخترعش (أوضح)');
  expect(mock.mkt.calls.find((c) => c.action === 'kb')).toMatchObject({ notes: 'خليها أقصر' });
  await md.getByRole('button', { name: 'ضيف' }).click();
  await expect.poll(() => mock.mkt.aiKb.some((k) => k.title === 'متخترعش (أوضح)' && /^مكتوبة بالـ AI/.test(k.text))).toBe(true);
});

// The owner 22 Nov («اختار الموديل لكل مساعد او اعمل اختيار تلقائي … زي المزودين» · «اضف لكل مساعد مصادر مختلفة»)
test('an assistant\'s outside brain — automatic, or a company and model from the linked companies\' tabs — and its sources: the shipped ones, a new one, an edit, a delete, back to the shipped', async ({ page }) => {
  mock.st.vault.anthropic = JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) }); mock.st.vault.openai = JSON.stringify({ key: 'sk-' + 'o'.repeat(40) });
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-ag-tab="cs"]').click();
  const aiRow = () => ((mock.settings.find((x) => x.section === 'ai') || {}).data || {});
  // the brain: «تلقائي» above the tabs; a tab per linked company; one choice, saved for this assistant alone
  await expect(async () => { await page.keyboard.press('Escape'); await page.locator('#ag-brain-cs').click({ timeout: 1500 }); await expect(page.locator('.cm-menu [data-cm-tab]')).toHaveText(['Claude', 'ChatGPT'], { timeout: 1000 });
    await page.locator('.cm-menu [data-cm-tab="openai"]').click({ timeout: 1500 }); await page.locator('.cm-menu [data-cm="openai:gpt-5.2-mini"]').click({ timeout: 1500 }); }).toPass();
  await expect.poll(() => ((aiRow().agents || {}).cs || {}).brain).toEqual({ provider: 'openai', model: 'gpt-5.2-mini' });
  await expect(page.locator('#ag-brain-cs')).toHaveText('ChatGPT — GPT-5.2 mini'); await expect(page.locator('#pg-settings .save-bar')).toHaveCount(0);
  await page.locator('[data-ag-tab="hr"]').click(); await expect(page.locator('#ag-brain-hr')).toHaveText('تلقائي'); // another assistant keeps its own
  await page.locator('[data-ag-tab="cs"]').click();
  await expect(async () => { await page.keyboard.press('Escape'); await page.locator('#ag-brain-cs').click({ timeout: 1500 }); await page.locator('.cm-menu [data-cm=""]').click({ timeout: 1500 }); }).toPass();
  await expect.poll(() => (aiRow().agents || {}).cs).toBeUndefined();
  // the sources: the shipped list until it is changed
  const srcs = page.locator('[data-ag-srcs="cs"] .ag-src');
  await expect(srcs).toHaveCount(5); await expect(srcs.first()).toContainText('WhatsApp Business Platform'); await expect(srcs.first().locator('a')).toHaveAttribute('href', 'https://developers.facebook.com/docs/whatsapp');
  await page.locator('[data-ag-src-add]').click();
  const f = page.locator('.modal[role=dialog]', { hasText: 'مصدر جديد' });
  await f.locator('#name').fill('دليل الرد'); await f.locator('#url').fill('http://example.com/guide'); await f.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(f).toContainText('لينك https صحيح'); // https only
  await f.locator('#url').fill('https://example.com/guide'); await f.locator('#note').fill('طريقة الرد على الشكاوى'); await f.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(srcs).toHaveCount(6); await expect(page.locator('[data-ag-sources]')).toHaveAttribute('data-ag-sources', 'own');
  expect(aiRow().agents.cs.sources.at(-1)).toEqual({ name: 'دليل الرد', url: 'https://example.com/guide', note: 'طريقة الرد على الشكاوى' });
  await srcs.last().getByRole('button', { name: /إجراءات/ }).click(); await page.getByRole('menuitem', { name: 'امسح' }).click(); await page.locator('.modal').getByRole('button', { name: 'امسح' }).click();
  await expect(srcs).toHaveCount(5);
  await page.locator('[data-ag-src-reset]').click(); await page.locator('.modal').getByRole('button', { name: 'رجّع', exact: true }).click();
  await expect(page.locator('[data-ag-sources]')).toHaveAttribute('data-ag-sources', 'default'); await expect.poll(() => (aiRow().agents || {}).cs).toBeUndefined();
  await expect.poll(() => mock.activity.filter((r) => r.action === 'settings.ai.agent').map((r) => r.new_value)).toEqual(expect.arrayContaining(['cs · brain=openai:gpt-5.2-mini', 'cs · brain=auto', 'cs · sources=6', 'cs · sources=default']));
  expect(JSON.stringify(mock.activity.filter((r) => r.action === 'settings.ai.agent'))).not.toContain('example.com'); // no link in the log
});

// The owner 22 Nov («السيستم لوحدوا يقدر يبعت تنبيهات و ياخد قرارت … بناء علي القواعد … اللي مكاتبها لكل مساعد»): the rules that run by
// themselves — a number of the system against a limit; while one holds its assistant's note sits in the bell's «المساعدين».
test('«قواعد بتشتغل لوحدها» — an assistant\'s shipped rules with the number each counts now; the one that holds has its note in the bell; switch off · edit the limit · a new rule · delete · back to the default', async ({ page }) => {
  mock.mkt.rulesOn = true; mock.mkt.siteChecks = [{ kind: 'pagespeed', checked_at: new Date().toISOString(), data: { score: 41 } }, { kind: 'wp_updates', checked_at: new Date().toISOString(), data: { updates: 0 } }];
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-ag-tab="dev"]').click();
  const card = page.locator('[data-ag-rules]'); const rule = (id) => card.locator('[data-ag-rule="' + id + '"]'); const rules = () => ((((mock.settings.find((x) => x.section === 'ai') || {}).data || {}).agents || {}).dev || {}).rules;
  const notes = () => mock.mkt.agentNotes.filter((n) => String(n.ref || '').startsWith('rule:dev:')).map((n) => n.kind + ' · ' + n.title);
  await expect(card).toHaveAttribute('data-ag-rules', 'default'); await expect(card.locator('.ag-rule')).toHaveCount(2);
  await expect(rule('site_speed')).toContainText('درجة سرعة الموقع على الموبايل — 50 من 100 أو أقل'); await expect(rule('site_speed').locator('[data-ag-rule-now]')).toHaveText('41 من 100');
  await expect(rule('site_speed')).toHaveAttribute('data-firing', 'yes'); await expect(rule('site_speed')).toContainText('متحققة — في الجرس');
  await expect(rule('site_updates')).toHaveAttribute('data-firing', 'no'); await expect(rule('site_updates')).toContainText('تمام');
  expect(notes()).toEqual(['problem · درجة سرعة الموقع على الموبايل: 41 من 100']);
  // the bell: the note under «المساعدين», by the developer
  await page.locator('.notif-btn').click(); const bell = page.getByRole('dialog', { name: 'الإشعارات' });
  await bell.locator('.ntf-nav-item', { has: page.locator('.lbl', { hasText: /^المساعدين$/ }) }).click();
  await expect(bell.locator('.ntf-item', { hasText: 'درجة سرعة الموقع على الموبايل: 41 من 100' })).toHaveCount(1); await page.keyboard.press('Escape'); await expect(bell).toHaveCount(0);
  // switched off: saved as the admin's own list, no «unsaved» bar, and its note leaves the bell
  await rule('site_speed').locator('[data-ag-rule-sw]').click();
  await expect.poll(() => (rules() || []).map((r) => r.id + ':' + r.on)).toEqual(['site_speed:false', 'site_updates:true']);
  await expect(rule('site_speed')).toHaveAttribute('data-on', 'false'); await expect(rule('site_speed')).toContainText('موقوفة'); await expect(card).toHaveAttribute('data-ag-rules', 'own');
  await expect(page.locator('#pg-settings .save-bar')).toHaveCount(0); await expect.poll(notes).toEqual([]);
  await rule('site_speed').locator('[data-ag-rule-sw]').click(); await expect(rule('site_speed')).toHaveAttribute('data-firing', 'yes'); await expect.poll(notes).toEqual(['problem · درجة سرعة الموقع على الموبايل: 41 من 100']);
  // the limit edited under the number: the rule no longer holds
  await rule('site_speed').getByRole('button', { name: 'إجراءات القاعدة' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
  const md = page.locator('.modal'); await expect(md).toContainText('دلوقتي: 41 من 100'); await md.locator('#value').fill('x'); await md.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(md).toContainText('رقم صحيح من 0 لـ 1,000,000'); await md.locator('#value').fill('40'); await md.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(rule('site_speed')).toContainText('40 من 100 أو أقل'); await expect(rule('site_speed')).toHaveAttribute('data-firing', 'no'); await expect.poll(notes).toEqual([]);
  // a new rule on one of the developer's numbers — as a suggestion
  await card.locator('[data-ag-rule-add]').click(); await expect(md).toContainText('قاعدة جديدة');
  await md.locator('#value').fill('60'); await md.locator('#kind').click(); await page.getByRole('option', { name: 'اقتراح' }).click(); await md.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(card.locator('.ag-rule')).toHaveCount(3); await expect.poll(() => (rules() || []).length).toBe(3);
  const added = rules()[2]; expect(added).toMatchObject({ metric: 'site_speed', op: 'lte', value: 60, kind: 'idea', on: true });
  await expect(rule(added.id)).toHaveAttribute('data-firing', 'yes'); await expect.poll(notes).toEqual(['idea · درجة سرعة الموقع على الموبايل: 41 من 100']);
  // deleted, then the shipped ones back
  await rule(added.id).getByRole('button', { name: 'إجراءات القاعدة' }).click(); await page.getByRole('menuitem', { name: 'امسح' }).click(); await page.locator('.modal').getByRole('button', { name: 'امسح', exact: true }).click();
  await expect(card.locator('.ag-rule')).toHaveCount(2); await expect.poll(notes).toEqual([]);
  await card.locator('[data-ag-rule-reset]').click(); await page.locator('.modal').getByRole('button', { name: 'رجّع', exact: true }).click();
  await expect(card).toHaveAttribute('data-ag-rules', 'default'); await expect.poll(() => rules()).toBeUndefined(); await expect(rule('site_speed')).toContainText('50 من 100 أو أقل');
  // another assistant has its own rules; the log names the assistant and the count only
  await page.locator('[data-ag-tab="cs"]').click(); await expect(card.locator('.ag-rule')).toHaveCount(4); await expect(card).toContainText('محادثات مستنية ردنا — 3 أو أكتر');
  const logged = mock.activity.filter((a) => a.action === 'settings.ai.agent').map((a) => a.new_value); expect(logged).toContain('dev · rules=3'); expect(logged).toContain('dev · rules=default');
});

test('before the rules reach the server (no ai_agent_rules_status) the assistant\'s tab has no rules card and nothing breaks', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click(); await page.locator('[data-ag-tab="dev"]').click();
  await expect(page.locator('[data-ag-sources]')).toBeVisible(); await expect(page.locator('[data-ag-rules]')).toHaveCount(0);
});

// 0168 (Safwat 25 Nov — «مدة تخزين المحادثات … ٢٤ ساعة او ٤٨ ساعة او ٧٢ ساعة او اسبوع او شهر او ٣ شهور … و خلي الديفولت ٤٨ ساعة»): each
// assistant's tab has its own time, 48 hours until the admin picks; saved in agents.<id>.keep (hours), the default left out
test('0168 how long an assistant\'s chats stay: 48 hours by default, the admin picks per assistant', async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'المساعدين' }).click();
  await page.locator('[data-ag-tab="designer"]').click();
  await expect(page.locator('[data-ag-keep]')).toHaveAttribute('data-ag-keep', '48');
  await page.locator('#ag-keep-designer').click();
  await expect(page.getByRole('option')).toHaveText(['24 ساعة', '48 ساعة (الافتراضي)', '72 ساعة', 'أسبوع', 'شهر', '3 شهور']);
  await page.getByRole('option', { name: 'أسبوع' }).click();
  const keepOf = (id) => { const r = (mock.settings || []).find((x) => x.section === 'ai'); return r && r.data && r.data.agents && r.data.agents[id] ? r.data.agents[id].keep : undefined; };
  await expect.poll(() => keepOf('designer')).toBe(168);
  await expect(page.locator('[data-ag-keep]')).toHaveAttribute('data-ag-keep', '168');
  // another assistant keeps its own (the default)
  await page.locator('[data-ag-tab="dev"]').click();
  await expect(page.locator('[data-ag-keep]')).toHaveAttribute('data-ag-keep', '48');
  // back to the default: the key goes
  await page.locator('[data-ag-tab="designer"]').click(); await page.locator('#ag-keep-designer').click(); await page.getByRole('option', { name: '48 ساعة (الافتراضي)' }).click();
  await expect.poll(() => keepOf('designer')).toBeUndefined();
});
