import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { mktToolsGo } from './mkt-mock.mjs';
import MG_TOON from '../fixtures/magnific-video-models.mjs';
import { parseToon } from '../../supabase/functions/_shared/mcp-text.js';
import { normalize as mgNormalize } from '../../supabase/functions/_shared/magnific-models.js';

// «الذكاء الاصطناعي › الفيديو › الأدوات والافتراضي» (video tools ز2 — docs/superpowers/plans/2026-11-30-video-tools.md decisions 45–50;
// Safwat 5 Dec: «كل حاجة ليها مكان ف الاعدادات متحطتش حاجات و خلاص» · «يبقي شغال فعلا مش شكل وهمي»): the campaigns' default (the way,
// the tool with its account's state, the model, the size, the sound — saved in settings «ai».video with the row's other keys kept),
// every tool of the catalog with its state and «اختبار الربط» (a free read: the Gemini key's Veo models, the Magnific account's plan
// and credits), the monthly caps moved here, the video line in «مصادر الذكاء», and a new campaign starting with the default. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
const KEYS = { gemini: JSON.stringify({ key: 'g'.repeat(32) }), higgsfield: JSON.stringify({ key: 'hf_' + 'h'.repeat(40) }) };
async function start(page, extra = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { mktCampaigns: [], mktTemplates: [], vault: KEYS, mktVideoTools: { linked: ['magnific', 'gemini', 'higgsfield'] }, ...extra });
  mock.magnific.linked = true; mock.magnific.account = { name: 'Ibtekr' };
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function login(page) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function openVideoTab(page) {
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'الفيديو', exact: true }).click();
  await expect(page.locator('[data-vs-default]')).toBeVisible();
}
const ai = () => (mock.settings.find((x) => x.section === 'ai') || {}).data || {};
const menuOf = async (page, id) => { await page.locator('#' + id).click(); const m = page.locator('.menu[role=listbox]').last(); await expect(m).toBeVisible(); return m; };
async function options(page, id) {
  const m = await menuOf(page, id);
  const L = await m.locator('[role=option]').evaluateAll((l) => l.map((x) => ({ name: ((x.querySelector('.opt-label') || x).textContent || '').trim(), locked: x.getAttribute('aria-disabled') === 'true', hint: ((x.querySelector('.opt-hint') || {}).textContent || '').trim() })));
  await page.keyboard.press('Escape'); await expect(m).toHaveCount(0); return L;
}
async function pick(page, id, name) { const m = await menuOf(page, id); await m.getByRole('option', { name, exact: false }).first().click(); await expect(m).toHaveCount(0); }

test('ز2 decisions 45–47: the video tab — the default saved with the row kept, each tool with its state, «اختبار الربط» free (Veo on the key, the Magnific plan)', async ({ page }) => {
  await start(page, { geminiVeo: ['veo-3.1-lite-generate-preview'] });
  mock.settings.push({ section: 'ai', data: { model: 'claude-sonnet-5-5', image_monthly_credits: 300 } });
  await login(page); await openVideoTab(page);
  const pgS = page.locator('#pg-settings');
  // the tab's first sub-tab is the tools and the default — the instructions' buttons are not over it (each card saves on its own)
  await expect(pgS.getByRole('tab', { name: 'الأدوات والافتراضي' })).toHaveAttribute('aria-selected', 'true');
  await expect(pgS.getByRole('button', { name: 'احفظ التعليمات' })).toHaveCount(0);
  await expect(pgS).not.toContainText('الموديل الافتراضي'); // the prototype's form (read nowhere) is gone
  await expect(page.locator('[data-vcap]')).toBeVisible(); // the monthly caps moved here from «مصادر الذكاء»
  // every tool of the catalog with its account's state
  const tools = page.locator('[data-vs-tools]');
  await expect(tools.locator('[data-vs-tool]')).toHaveCount(7);
  const state = (id) => tools.locator('[data-vs-tool="' + id + '"] [data-vs-state]').first();
  await expect(state('veo')).toHaveAttribute('data-vs-state', 'on');
  await expect(state('higgsfield')).toHaveAttribute('data-vs-state', 'on');
  await expect(state('space')).toHaveAttribute('data-vs-state', 'on');
  await expect(state('runway')).toHaveAttribute('data-vs-state', 'off');
  await expect(tools.locator('[data-vs-tool="runway"] [data-vs-link]')).toBeVisible();
  await expect(tools.locator('[data-vs-tool="higgsfield"]')).toContainText('سقف');
  await expect(tools.locator('[data-vs-helper="voice"]')).toContainText('ElevenLabs');
  // the default (phase ح — Safwat's five ways): «فيديو مرجعي» → a tool that cannot make it locked with why (the Space makes no video
  // way); then «برومت بس» → Veo picked, its model, the size and the sound
  await pick(page, 'vs-way', 'فيديو مرجعي');
  let L = await options(page, 'vs-tool');
  const by = (n) => L.find((x) => x.name.startsWith(n));
  expect(by('Magnific (الـ Space').locked).toBe(true); expect(by('Magnific (الـ Space').hint).toBe('مابتعملش الطريقة دي'); // decision 62: the state only
  await pick(page, 'vs-way', 'برومت بس');
  L = await options(page, 'vs-tool');
  expect(by('Google Veo').locked).toBe(false);
  expect(by('Runway').locked).toBe(true); expect(by('Runway').hint).toBe('مش مربوط');
  expect(by('Google Veo').hint).toBe('مربوط');
  expect(by('Magnific (الـ Space').locked).toBe(false); // the Space makes «برومت بس» since phase ح (Seedance 2.5 from words)
  await pick(page, 'vs-tool', 'Google Veo');
  await pick(page, 'vs-model', 'Veo 3.1 Lite');
  await pick(page, 'vs-size', '1:1');
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'none');
  await expect(page.locator('[data-set-dirty]')).toBeHidden(); // the card saves on its own — not the page's «تغييرات مش محفوظة»
  await page.locator('[data-vs-save]').click();
  await expect(page.locator('.toast.show')).toContainText('الكامبين الجديدة هتبدأ بـ');
  await expect.poll(() => ai().video).toEqual({ way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'eleven' });
  expect([ai().model, ai().image_monthly_credits]).toEqual(['claude-sonnet-5-5', 300]); // the row's other keys kept
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'same');
  // «اختبار الربط»: the Gemini key's Veo models (one of the three on the key here) — a read, no clip, no spend
  await tools.locator('[data-vs-test="veo"]').click();
  const res = tools.locator('[data-vs-tool="veo"] [data-vs-result]');
  await expect(res).toHaveAttribute('data-vs-result', 'veo:ok');
  await expect(res).toContainText('Veo على المفتاح: Veo 3.1 Lite');
  await expect(res.locator('[data-vs-veo]')).toHaveAttribute('data-vs-veo', '1/3');
  await expect(res).toContainText('مش على المفتاح: Veo 3.1 · Veo 3.1 Fast');
  // the Magnific account through the bridge: its plan, Unlimited and its credits
  await tools.locator('[data-vs-test="space"]').click();
  const mg = tools.locator('[data-vs-tool="space"] [data-vs-result]');
  await expect(mg).toHaveAttribute('data-vs-result', 'space:ok');
  await expect(mg).toContainText('الباقة: Premium+'); await expect(mg).toContainText('Unlimited شغّال'); await expect(mg).toContainText('12,000');
  await expect(tools.locator('[data-vs-tool="magnific"] [data-vs-result]')).toHaveAttribute('data-vs-result', 'magnific:ok'); // the same account, said on both
  expect(mock.bridgeCalls.filter((x) => x.action === 'bridge_balance')).toHaveLength(1);
  expect(mock.mkt.videoJobs).toHaveLength(0); // no test clip
});

test('ز2 decision 48: «مصادر الذكاء» — the video block says the campaigns\' default and opens the video tab; the settings chat offers no video provider', async ({ page }) => {
  // the list held till the page is drawn (CI 5 Dec: it came after the drawing, and the line kept «بنقرا…» — no redraw handed by the line)
  await start(page, { mktVideoToolsHeld: true });
  mock.settings.push({ section: 'ai', data: { video: { way: 'text', tool: 'veo', model: 'veo-3.1-fast-generate-preview', size: '9:16', voice: 'native' } } });
  await login(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const block = page.locator('[data-prov="video"]');
  await expect(block.locator('[data-prov-video]')).toContainText('بنقرا أدوات الفيديو');
  mktToolsGo(mock.mkt);
  await expect(block).toHaveAttribute('data-prov-size', 'half');
  await expect(block.locator('[data-prov-video]')).toHaveAttribute('data-prov-video', 'veo');
  await expect(block).toContainText('Google Veo'); await expect(block).toContainText('Veo 3.1 Fast'); await expect(block).toContainText('مربوط');
  await expect(page.locator('[data-vcap]')).toHaveCount(0); // the caps live in the video tab now
  await block.locator('[data-prov-video-open]').click();
  await expect(page.locator('[data-vs-default]')).toBeVisible();
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'same');
  await expect(page.locator('#vs-voice')).toContainText('صوت الموديل نفسه');
  const kinds = await page.evaluate(() => { const P = window.IBPages.all().settings.api.chatProviders(); return P ? P.kinds.map((k) => k.k) : null; });
  expect(kinds).toEqual(['text', 'image', 'voice']);
});

test('ز2 decision 46: a new campaign starts with the settings\' default — once, while not saved; an opened campaign keeps its own', async ({ page }) => {
  const C = '6b1a2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  await start(page, { mktCampaigns: [{ id: C, name: 'كولكشن الشتا', goal: 'منتج جديد', step: 1, state: { w: { idea: 'كولكشن الشتا', media: { video: { count: 1, size: '9:16', dur: 15, model: 'minimax/h3/image-to-video', tool: 'higgsfield', way: 'image', notes: '', use: [], ref: [] },
    post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } } } } }] });
  mock.settings.push({ section: 'ai', data: { video: { way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'eleven' } } });
  await login(page);
  await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await page.locator('#pg-marketing').getByRole('tab', { name: /إنشاء/ }).click();
  const video = () => page.evaluate(() => { const v = window.IBPages.all().marketing.api.camp.w.media.video; return [v.way, v.tool, v.model, v.size]; });
  // an opened campaign keeps its own tool, way and size
  await page.locator('[data-mk-open="' + C + '"]').click();
  await expect(page.locator('#pg-marketing [data-mk-draft]')).toBeVisible();
  await expect.poll(async () => (await video())[1]).toBe('higgsfield');
  expect((await video())[3]).toBe('9:16');
  // a new one takes the default as the list comes
  await page.evaluate(() => { location.hash = 'marketing-create'; });
  await page.locator('[data-mk-start]').click();
  await expect.poll(video).toEqual(['text', 'veo', 'veo-3.1-lite-generate-preview', '1:1']);
  // the member picks another way: the default is not put back on the next drawing (once)
  await page.evaluate(() => { const v = window.IBPages.all().marketing.api.camp.w.media.video; v.way = 'image'; v.tool = 'higgsfield'; window.IBPages.render('marketing'); });
  await page.evaluate(() => window.IBPages.render('marketing'));
  expect((await video()).slice(0, 2)).toEqual(['image', 'higgsfield']);
});

// video tools phase ح (decision 56 — Safwat 5 Dec: «متحدثين باستمرار بكل الادوات»): the Magnific tools on Magnific's own list — how many
// models and when it was read, and the admin's «حدّث القايمة» (read from Magnific now, not the day's kept list)
test('phase ح decision 56: Magnific\'s models from its live list — the count and when, «حدّث القايمة» for the admin; before a list the four', async ({ page }) => {
  const LIVE_MG = mgNormalize(parseToon(MG_TOON));
  await start(page, { mktVideoTools: { linked: ['magnific', 'gemini', 'higgsfield'], live: LIVE_MG } });
  await login(page); await openVideoTab(page);
  const tools = page.locator('[data-vs-tools]');
  const line = tools.locator('[data-vs-tool="magnific"] [data-vs-live]');
  await expect(line).toHaveAttribute('data-vs-live', 'magnific:live');
  await expect(line).toContainText('قايمة الموديلات من Magnific نفسه: 42 موديل');
  await expect(tools.locator('[data-vs-tool="space"] [data-vs-live]')).toContainText('موديل'); // the Space on the same list (its ways)
  await expect(tools.locator('[data-vs-tool="space"] [data-vs-fresh]')).toHaveCount(0); // one «حدّث القايمة», on the credits tool
  expect(mock.mkt.toolsFresh || 0).toBe(0);
  await line.locator('[data-vs-fresh]').click();
  await expect.poll(() => mock.mkt.toolsFresh || 0).toBe(1);
  await expect(line).toHaveAttribute('data-vs-live', 'magnific:live');
  // no list from Magnific yet: the catalog's four, said
  mock.mkt.videoTools.live = null; await line.locator('[data-vs-fresh]').click();
  await expect(line).toHaveAttribute('data-vs-live', 'magnific:base');
  await expect(line).toContainText('الأربعة الأساسية');
});
