import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID } from './mkt-mock.mjs';
import { PLAN_ID } from './plans-mock.mjs';
import { cairoDay } from './cairo.mjs';

// AM-001 «الخطط والأفكار» (docs/superpowers/plans/2026-12-29-marketing-assistants.md, 0400): the second view inside «الخطة الإعلانية» —
// the list, its search and statuses, a plan written by hand, its moves, and the one campaign it becomes. Mock only (plans-mock.mjs).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const NAME = 'كامبين لوحات المكرمية للصالون وغرف النوم قبل افتتاح معرض تراثنا وعلى مدار شهر يناير كله بعرض أول أسبوع';
const SEED = {
  mktCampaigns: [{ id: MKT_ID(1), name: 'كولكشن الشتا القديم', goal: 'منتج جديد', step: 1, state: {} }, { id: MKT_ID(2), name: 'كامبين اتشالت', goal: 'منتج جديد', step: 1, state: {}, archived_at: '2026-12-01T10:00:00.000Z' }],
  mktPlans: [
    { id: PLAN_ID(1), code: 'خطة-301226-1-k7q9', status: 'draft', name: NAME, idea: 'لوحة مكرمية كبيرة فوق الكنبة', why: 'ترند', goal: 'منتج جديد', sources: [{ title: 'ترند المكرمية', url: 'https://example.com/trend' }], budget: 3000,
      audience: 'ستات 25–45 في القاهرة', regions: ['EG-01'], from_day: '2026-12-30', to_day: '2027-01-10', pieces: { post: 2, video: 1 }, agent_id: 'buyer', updated_at: '2026-12-29T12:00:05.000Z' },
    { id: PLAN_ID(2), code: 'خطة-291226-2-bb22', kind: 'event', name: 'فكرة معرض أحمد', why: 'معرض في يناير', created_by: '00000000-0000-4000-8000-000000000002', updated_at: '2026-12-29T12:00:04.000Z' },
    { id: PLAN_ID(3), code: 'خطة-291226-3-cc33', kind: 'blog', status: 'approved', name: 'مقال الشتا', goal: 'وعي بخدمة', idea: 'ديكور دافي بقطع صغيرة', budget: 500, from_day: '2027-01-02', updated_at: '2026-12-29T12:00:03.000Z' },
    { id: PLAN_ID(4), code: 'خطة-281226-1-dd44', status: 'dropped', name: 'خطة قديمة', updated_at: '2026-12-28T12:00:00.000Z' }],
};
let mock = null; let errors = []; let reads = 0;
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the writes it recorded)');
  errors = []; reads = 0; page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { if (r.method() === 'GET' && /\/rest\/v1\/mkt_plans\?/.test(r.url())) reads += 1; });
  mock = await installSupabaseMock(page, SEED);
});
test.afterEach(() => { if (LIVE) return; expect(errors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const pg = (page) => page.locator('#pg-marketing'); const rows = (page) => page.locator('.plans-tbl tbody tr'); const modal = (page) => page.locator('.modal[role=dialog]');
const chip = (page, st) => page.locator('[data-plans-status] [data-status="' + st + '"]'); const planOf = (n) => mock.mkt.plans.find((x) => x.id === PLAN_ID(n));
// the system's own search: closed in the table's head until «بحث» opens it
const search = async (page) => { await page.locator('#pg-marketing [data-tq-btn]').click(); await expect(page.locator('#plans-q')).toBeFocused(); };
const puts = () => mock.mkt.calls.filter((c) => c.rpc === 'mkt_plan_put').map((c) => c.p);
async function open(page, email = ADMIN, perms = null) {
  if (perms) mock.profiles.find((x) => x.email === email).custom_perms = perms;
  await page.goto('/#marketing-plans'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-plans'; }); await expect(page.locator('[data-plans-bar]')).toBeVisible();
}
const detail = async (page, n) => { await page.locator('[data-plan-open="' + PLAN_ID(n) + '"]').click(); await expect(modal(page)).toBeVisible(); };

test('the list: names not codes, a word typed letter by letter, the statuses with their counts, and an address of its own', async ({ page }) => {
  await open(page);
  await expect(rows(page)).toHaveCount(3); // the dropped one is under «اتشالت»
  const first = rows(page).first();
  for (const t of [NAME, 'خطة-301226-1-k7q9', 'كامبين', 'مسودة', '3,000', '30 ديسمبر 2026', '10 يناير 2027', 'الميديا باير الذكي']) await expect(first).toContainText(t);
  await expect(rows(page).nth(1)).toContainText('سارة أحمد'); // written by a member: her name
  await expect(chip(page, 'all')).toHaveText('الكل (3)'); await expect(chip(page, 'dropped')).toHaveText('اتشالت (1)');
  // typed key by key: the box keeps the focus and every letter, and «احمد» finds «أحمد»
  await search(page); await page.keyboard.type('احمد', { delay: 40 });
  await expect(page.locator('#plans-q')).toHaveValue('احمد'); await expect(rows(page)).toHaveCount(1); await expect(rows(page)).toContainText('فكرة معرض أحمد');
  await page.locator('#plans-q').fill('مفيش كده'); await expect(pg(page)).toContainText('مفيش خطة بالاختيار ده');
  await page.locator('#plans-q').fill(''); await chip(page, 'dropped').click(); await expect(rows(page)).toHaveCount(1); await expect(rows(page)).toContainText('خطة قديمة');
  // «الأسابيع» and back: each has its address
  await page.getByRole('tab', { name: 'الأسابيع' }).click(); await expect(page).toHaveURL(/#marketing-calendar$/); await expect(page.locator('[data-plans-bar]')).toHaveCount(0);
  await page.getByRole('tab', { name: 'الخطط والأفكار' }).click(); await expect(page).toHaveURL(/#marketing-plans$/); await expect(page.locator('[data-plans-bar]')).toBeVisible();
});

test('a list that cannot be read says so and is read again by its button; an empty one starts the first plan', async ({ page }) => {
  mock.mkt.plansDown = true; mock.mkt.plans = [];
  await open(page);
  await expect(page.locator('[data-plans-err]')).toContainText('الخطط ماتحمّلتش');
  mock.mkt.plansDown = false; await page.locator('[data-plans-err] button').click();
  await expect(pg(page)).toContainText('لسه مفيش خطط ولا أفكار'); await expect(page.locator('[data-plans-err]')).toHaveCount(0);
});

test('a plan by hand: what is missing is said by its field, it is saved as a draft, and an approved one that changes its money goes back to a draft', async ({ page }) => {
  await open(page);
  await page.locator('[data-plans-add]').click(); const m = modal(page);
  await m.locator('#budget').fill('كتير'); await m.locator('#plan-src-u0').fill('example.com');
  await m.getByRole('button', { name: 'احفظ', exact: true }).click();
  await expect(m).toContainText('اكتب اسم للخطة'); await expect(m).toContainText('اكتب رقم من 0 لمليون'); await expect(m).toContainText('محتاج لينك بيبدأ بـ https'); expect(puts()).toEqual([]);
  await m.locator('#name').fill('خطة الشتا'); await m.locator('#budget').fill('٣٬٥٠٠'); await m.locator('#idea').fill('ديكور دافي بميزانية صغيرة');
  await m.locator('[data-plan-kind] [data-v="blog"]').click(); await m.locator('[data-plan-goal] [data-v="وعي بخدمة"]').click();
  await m.locator('#plan-src-t0').fill('ترند'); await m.locator('#plan-src-u0').fill('https://example.com/winter');
  await m.locator('#plan-regions').click(); await page.locator('.mp-list').getByText('القاهرة', { exact: true }).click(); await page.keyboard.press('Escape');
  await expect(m.locator('#name')).toHaveValue('خطة الشتا'); // the picks drew the form again: nothing typed was lost
  await m.getByRole('button', { name: 'احفظ', exact: true }).click(); await expect(m).toHaveCount(0);
  const [p] = puts(); expect(p).toMatchObject({ name: 'خطة الشتا', kind: 'blog', status: 'draft', goal: 'وعي بخدمة', budget: 3500, regions: ['EG-01'], sources: [{ title: 'ترند', url: 'https://example.com/winter' }] });
  expect('agent' in p).toBe(false); await expect(rows(page).first()).toContainText('خطة الشتا'); await expect(rows(page).first()).toContainText('مسودة');
  // the approved one: 500 → 900
  await detail(page, 3); await page.locator('[data-plan-edit]').click(); await expect(m).toContainText('تعديل «مقال الشتا»');
  await m.locator('#budget').fill('900'); await m.getByRole('button', { name: 'احفظ التعديل' }).click();
  await expect(page.locator('.toast.show')).toContainText('رجعت مسودة'); expect(planOf(3)).toMatchObject({ status: 'draft', budget: 900, goal: 'وعي بخدمة', from_day: '2027-01-02' });
  // a teammate saved it while this form was open: nothing is written, the form and what was typed stay
  await detail(page, 3); await page.locator('[data-plan-edit]').click(); planOf(3).updated_at = new Date(Date.now() + 5000).toISOString(); planOf(3).idea = 'كلام زميل';
  await m.locator('#idea').fill('كلامي أنا'); await m.getByRole('button', { name: 'احفظ التعديل' }).click();
  await expect(page.locator('.toast.show')).toContainText('حد تاني عدّل الخطة'); await expect(m.locator('#idea')).toHaveValue('كلامي أنا'); expect(planOf(3).idea).toBe('كلام زميل');
});

test('the details and the moves — «اعتمد» for who may publish, and a member who only looks has no button that writes', async ({ page }) => {
  await open(page, OPS, { 'marketing.view': 'F', 'marketing.create': 'F', 'marketing.publish': 'N' });
  await detail(page, 1); const m = modal(page);
  for (const t of ['لوحة مكرمية كبيرة فوق الكنبة', 'ستات 25–45 في القاهرة', 'القاهرة', '2 بوست · 1 فيديو', '3,000 ج.م', 'ترند المكرمية', 'الميديا باير الذكي']) await expect(m).toContainText(t);
  await expect(m).not.toContainText('EG-01'); await expect(m.locator('[data-plan-move="approved"]')).toHaveCount(0); await expect(m.locator('[data-plan-camp]')).toHaveCount(0);
  await m.locator('[data-plan-move="dropped"]').click(); await expect(m).toHaveCount(0); expect(planOf(1).status).toBe('dropped'); await expect(rows(page)).toHaveCount(2);
  expect(await page.evaluate((id) => window.IBPlans.setStatus(id, 'approved').then((r) => r.reason), PLAN_ID(3))).toBe('forbidden'); // and the server says the same
});
test('who only looks: the list, the search and the details — no «خطة جديدة», no edit, no move', async ({ page }) => {
  await open(page, OPS, { 'marketing.view': 'P', 'marketing.create': 'N', 'marketing.publish': 'N' });
  await expect(rows(page)).toHaveCount(3); await expect(page.locator('[data-plans-add]')).toHaveCount(0);
  await detail(page, 3); await expect(modal(page).locator('.modal-f button')).toHaveCount(0); await page.keyboard.press('Escape');
  await rows(page).first().getByRole('button', { name: /إجراءات/ }).click(); await expect(page.locator('[role=menu] [role=menuitem]')).toHaveCount(1);
});

test('one campaign for a plan: the approved plan opens it filled, the first save ties them, and the next press opens the same one', async ({ page }) => {
  await open(page); const idea = pg(page).locator('#cw-idea'); const camp = () => modal(page).locator('[data-plan-camp]');
  await detail(page, 1); await expect(camp()).toHaveCount(0); // not approved yet
  await modal(page).locator('[data-plan-move="approved"]').click(); await expect(modal(page)).toHaveCount(0);
  await detail(page, 1); await expect(camp()).toHaveText('افتح كامبين من الخطة'); await camp().click();
  await expect(idea).toHaveValue('لوحة مكرمية كبيرة فوق الكنبة'); await expect(pg(page).locator('[data-cw-goal] [aria-checked=true]')).toHaveText('منتج جديد');
  const before = mock.mkt.campaigns.length; await pg(page).locator('[data-mk-draft]').click();
  await expect.poll(() => planOf(1).campaign_id).toBeTruthy(); expect(mock.mkt.campaigns.length).toBe(before + 1); const own = planOf(1).campaign_id;
  await page.evaluate(() => { location.hash = 'marketing-plans'; }); await detail(page, 1); await expect(camp()).toHaveText('افتح الكامبين'); await camp().click();
  await expect(idea).toHaveValue('لوحة مكرمية كبيرة فوق الكنبة'); expect(mock.mkt.campaigns.length).toBe(before + 1);
  // the campaign is deleted: the plan opens a new one, and is tied to that
  await page.evaluate(() => { location.hash = 'marketing-plans'; }); mock.mkt.campaigns.find((x) => x.id === own).archived_at = new Date().toISOString();
  await detail(page, 1); await camp().click(); await expect(idea).toHaveValue('لوحة مكرمية كبيرة فوق الكنبة'); await pg(page).locator('[data-mk-draft]').click();
  await expect.poll(() => planOf(1).campaign_id).not.toBe(own); expect(mock.mkt.campaigns.length).toBe(before + 2);
});
test('a campaign opened from a plan and left unsaved leaves nothing behind: the next campaign from scratch is not the plan\'s', async ({ page }) => {
  await open(page); await detail(page, 3); await modal(page).locator('[data-plan-camp]').click(); await expect(pg(page).locator('#cw-idea')).toHaveValue('ديكور دافي بقطع صغيرة');
  await page.evaluate(() => { location.hash = 'marketing-create'; }); await pg(page).locator('[data-mk-start]').click(); await expect(pg(page).locator('#cw-idea')).toHaveValue('');
  await pg(page).locator('#cw-idea').fill('كامبين تانية خالص'); const before = mock.mkt.campaigns.length; await pg(page).locator('[data-mk-draft]').click();
  await expect.poll(() => mock.mkt.campaigns.length).toBe(before + 1); await expect(page.locator('.toast').first()).toBeVisible();
  expect(planOf(3).campaign_id).toBe(null); expect(mock.mkt.calls.filter((c) => c.rpc === 'mkt_plan_attach')).toEqual([]);
});

test('a teammate\'s change shows by itself and costs one read; a campaign\'s own saves cost none', async ({ page }) => {
  await open(page); await expect(rows(page)).toHaveCount(3); const at = reads;
  await page.evaluate(() => { for (let i = 0; i < 10; i += 1) document.dispatchEvent(new CustomEvent('ib:marketing')); }); await page.waitForTimeout(1800); expect(reads).toBe(at);
  planOf(2).name = 'معرض تراثنا — اسم زميل'; await search(page); await page.locator('#plans-q').fill('معرض'); await expect(page.locator('#plans-q')).toBeFocused();
  await page.evaluate(() => { for (let i = 0; i < 5; i += 1) document.dispatchEvent(new CustomEvent('ib:mkt-plans')); });
  await expect(rows(page).filter({ hasText: 'اسم زميل' })).toHaveCount(1); expect(reads).toBe(at + 1); await expect(page.locator('#plans-q')).toBeFocused();
});

test('1440 · 820 · 390: no sideways page, the long name inside its card, and every button of the details inside the popup', async ({ page }) => {
  await open(page);
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]]) {
    await page.setViewportSize({ width, height }); await expect(page.locator('[data-plan-open="' + PLAN_ID(1) + '"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), width + ': the page').toBeLessThanOrEqual(1);
    for (const n of [1, 3]) {
      await detail(page, n);
      const out = await modal(page).evaluate((d) => { const b = d.getBoundingClientRect(); return [...d.querySelectorAll('button, .kvc, .plans-text, .plans-list')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && (r.left < b.left - 1 || r.right > b.right + 1); }).map((x) => x.className + ' ' + x.textContent.trim().slice(0, 40)); });
      expect(out, width + ': the details').toEqual([]); await page.keyboard.press('Escape'); await expect(modal(page)).toHaveCount(0);
    }
  }
  expect(cairoDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

// AM-002 (answer-AM-v1 §5، actions-QUEUE-v1 §6): the campaign plan the media buyer hands the page — a card under the answer with the
// member's own moves. «احفظ الخطة» writes it to mkt_plans (nothing spent, nothing published), a second number in the same chat edits the
// SAME plan (the plan is tied to the chat, not to the answer), a hand edit brings «اعمل نسخة جديدة» / «عدّل على الموجود», and «افتح
// الكامبين» saves it and opens a campaign with the plan's pieces waiting in «البناء».
const PLAN_CARD = { kind: 'campaign', name: 'كامبين المكرمية', idea: 'لوحة مكرمية فوق الكنبة', why: 'ترند المكرمية', goal: 'منتج جديد',
  budget: 3000, audience: 'ستات 25–45', regions: ['EG-01'], products: [7], from_day: '2026-12-30', to_day: '2027-01-10',
  pieces: { post: 2, video: 1 }, sources: [{ title: 'ترند المكرمية', url: 'https://example.com/trend' }], steps: [] };
async function openBuyer(page) {
  mock.st.vault.anthropic = JSON.stringify({ key: 'sk-ant-' + 'a'.repeat(40) }); // Claude linked: the assistant answers at once (no card)
  await page.goto('/#ai'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'ai'; }); await expect(page.locator('#pg-ai')).toBeVisible();
  await page.locator('#pg-ai').getByRole('tab', { name: /الميديا باير/ }).click();
  await expect(page.locator('#pg-ai #mk-ask')).toHaveAttribute('placeholder', /الميديا باير/);
}
const askBuyer = async (page, q) => { const i = page.locator('#pg-ai #mk-ask'); await i.fill(q); await i.press('Enter'); };

test('AM-002: the plan under the buyer\'s answer — save it, the same chat\'s second number edits the same plan, a hand edit asks, and «افتح الكامبين» opens it filled', async ({ page }) => {
  mock.mkt.agentAnswer = (req) => ({ text: 'الخطة تحت إجابتك — راجعها واحفظها أو افتحها كامبين.', campaignPlan: { ...PLAN_CARD, budget: /5000/.test(req.question) ? 5000 : 3000 } });
  await openBuyer(page);
  const cards = page.locator('#pg-ai [data-mk-cplan]'); const card = () => cards.last();
  await askBuyer(page, 'اعمل خطة كامبين للمكرمية بـ3000');
  await expect(cards).toHaveCount(1);
  await expect(card()).toContainText('كامبين المكرمية');
  await expect(card()).toContainText('3,000');
  await expect(card()).toContainText('2 بوست · 1 فيديو');
  await expect(card()).toContainText('30 ديسمبر 2026'); await expect(card()).toContainText('10 يناير 2027');
  await expect(card()).toContainText('القاهرة'); // the governorate by its name, so a wrong one is seen before it is saved
  await expect(card()).toContainText('المتوقع'); // no ads read in this seed: the number stays «—», never a zero
  expect(mock.mkt.calls.filter((c) => c.rpc === 'mkt_plan_put')).toEqual([]); // nothing saved by itself
  await card().locator('[data-mk-cplan-save]').click();
  await expect.poll(() => puts().length).toBe(1);
  expect(puts()[0].agent).toBe('buyer'); expect(puts()[0].name).toBe('كامبين المكرمية'); expect(puts()[0].budget).toBe(3000);
  await expect(card()).toContainText('الخطة محفوظة في السيستم');
  const id = mock.mkt.plans[mock.mkt.plans.length - 1].id;
  // «خليها 5000» in the same chat: the same plan, not a second one
  await askBuyer(page, 'خليها 5000');
  await expect(cards).toHaveCount(2); await expect(card()).toContainText('5,000');
  await expect(cards.first().getByRole('button')).toHaveCount(0); await expect(cards.first()).toContainText('فيه نسخة أحدث'); // the old numbers cannot go back over the new ones
  await expect(card().locator('[data-mk-cplan-new]')).toHaveCount(1); // another campaign in the same chat is kept as its own plan
  for (const [vw, vh] of [[1440, 900], [390, 844]]) { await page.setViewportSize({ width: vw, height: vh }); await card().scrollIntoViewIfNeeded(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/am2-' + vw + '.png' }); expect(await card().evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true); }
  await page.setViewportSize({ width: 1440, height: 900 });
  await card().locator('[data-mk-cplan-save]').click();
  await expect.poll(() => puts().length).toBe(2);
  expect(puts()[1].id).toBe(id);
  await expect.poll(() => mock.mkt.plans.find((x) => x.id === id).budget).toBe(5000);
  expect(mock.mkt.plans.filter((x) => x.name === 'كامبين المكرمية').length).toBe(1);
  // «افتح الكامبين»: the plan is saved and its campaign opens filled, with its pieces, on «البناء» — nothing written on the site
  await expect(card().locator('[data-mk-cplan-save]')).toHaveCount(0); // saved as it stands: nothing to save again
  const wrote = puts().length;
  await card().locator('[data-mk-cplan-open]').click();
  await expect(page).toHaveURL(/#marketing-campaign-1$/);
  expect(puts().length).toBe(wrote); // opened, not written a second time
  await expect(page.locator('#cw-idea')).toHaveValue('لوحة مكرمية فوق الكنبة');
  await expect(page.locator('[data-cw-goal] [aria-checked="true"]')).toHaveText('منتج جديد');
  await expect(page.locator('#cw-n-post')).toHaveValue('2');
  await page.locator('#pg-marketing').getByRole('tab', { name: /^فيديو/ }).first().click();
  await expect(page.locator('#cw-n-video')).toHaveValue('1');
  expect(mock.mkt.campaigns.length).toBe(SEED.mktCampaigns.length); // nothing saved until the member presses «احفظ»
  // back to the chat: a member edited the row by hand, so the assistant's next write is refused and the card offers both answers
  await page.evaluate(() => { location.hash = 'ai'; }); await expect(page.locator('#pg-ai')).toBeVisible();
  await askBuyer(page, 'تمام، خليها 5000 برضه'); await expect(cards).toHaveCount(3);
  const again = page.locator('#pg-ai [data-mk-cplan]').last(); await expect(again).toHaveCount(1);
  const live = mock.mkt.plans.find((x) => x.id === id); live.updated_at = new Date(Date.now() + 60000).toISOString();
  await again.locator('[data-mk-cplan-save]').click();
  await expect(again.locator('[data-mk-cplan-keep]')).toHaveCount(1);
  await expect(again.locator('[data-mk-cplan-save]')).toContainText('اعمل نسخة جديدة'); await expect(again.locator('[data-mk-cplan-open]')).toHaveCount(0);
  const before = puts().length;
  await again.locator('[data-mk-cplan-keep]').click();
  await expect.poll(() => puts().length).toBe(before + 1);
  // the member's own write: no agent (the server writes over the member's edit), and the stamp it was written for came back with «edited»
  const keep = puts()[puts().length - 1]; expect(keep.agent).toBeUndefined(); expect(keep.id).toBe(id); expect(typeof keep.seen).toBe('string');
  await expect(again.locator('[data-mk-cplan-keep]')).toHaveCount(0);
  await expect.poll(() => mock.mkt.plans.find((x) => x.id === id).budget).toBe(5000);
});
