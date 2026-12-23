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

test('ز2 decisions 45–47 / ط1: the video tab — the default by «نوع الفيديو» saved with the row kept, the three tools with their state, «اختبار الربط» free (the Magnific plan)', async ({ page }) => {
  await start(page, { geminiVeo: ['veo-3.1-lite-generate-preview'] });
  mock.settings.push({ section: 'ai', data: { model: 'claude-sonnet-5-5', image_monthly_credits: 300 } });
  await login(page); await openVideoTab(page);
  const pgS = page.locator('#pg-settings');
  // the tab's first sub-tab is the tools and the default — the instructions' buttons are not over it (each card saves on its own)
  await expect(pgS.getByRole('tab', { name: 'الأدوات والافتراضي' })).toHaveAttribute('aria-selected', 'true');
  await expect(pgS.getByRole('button', { name: 'احفظ التعليمات' })).toHaveCount(0);
  await expect(pgS).not.toContainText('الموديل الافتراضي'); // the prototype's form (read nowhere) is gone
  await expect(page.locator('[data-vcap]')).toBeVisible(); // the monthly caps moved here from «مصادر الذكاء»
  // phase ط1 (decision 65): the three tools shown, in Safwat's order, each with its account's state
  const tools = page.locator('[data-vs-tools]');
  await expect(tools.locator('[data-vs-tool]')).toHaveCount(3);
  expect(await tools.locator('[data-vs-tool]').evaluateAll((l) => l.map((x) => x.getAttribute('data-vs-tool')))).toEqual(['magnific', 'space', 'higgsfield']);
  const state = (id) => tools.locator('[data-vs-tool="' + id + '"] [data-vs-state]').first();
  await expect(state('higgsfield')).toHaveAttribute('data-vs-state', 'on');
  await expect(state('space')).toHaveAttribute('data-vs-state', 'on');
  await expect(tools.locator('[data-vs-tool="higgsfield"]')).toContainText('سقف');
  await expect(tools.locator('[data-vs-tool="higgsfield"]')).toContainText('مشاهد متصلة');
  await expect(tools.locator('[data-vs-helper="voice"]')).toHaveCount(0); // Safwat 7 Dec: ElevenLabs out — no voice by AI
  await expect(page.locator('#pg-settings')).not.toContainText('ElevenLabs');
  // the default (phase ط1 — decision 64): «نوع الفيديو» — the three types («فيديو كامل» open from ط2 — decision 69); the three tools in the tool menu
  const T = await options(page, 'vs-way');
  expect(T.map((x) => [x.name, x.locked])).toEqual([['مشاهد متصلة', false], ['مشاهد منفصلة', false], ['فيديو كامل', false]]);
  expect(T[2].hint).not.toBe('قريبًا');
  await pick(page, 'vs-way', 'مشاهد متصلة');
  const L = await options(page, 'vs-tool');
  expect(L.map((x) => [x.name, x.locked, x.hint])).toEqual([['Magnific (بكريدت الحساب)', false, 'مربوط'], ['Magnific (الـ Space — من غير كريدت)', false, 'مربوط'], ['Higgsfield', false, 'مربوط']]);
  await pick(page, 'vs-tool', 'Higgsfield');
  await pick(page, 'vs-size', '1:1');
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'none');
  await expect(page.locator('[data-set-dirty]')).toBeHidden(); // the card saves on its own — not the page's «تغييرات مش محفوظة»
  await page.locator('[data-vs-save]').click();
  await expect(page.locator('.toast.show')).toContainText('«مشاهد متصلة»');
  await expect.poll(() => ai().video).toEqual({ way: 'firstlast', tool: 'higgsfield', model: 'minimax/h3/image-to-video', size: '1:1', voice: 'native' }); // Safwat 7 Dec: the model's own sound
  expect([ai().model, ai().image_monthly_credits]).toEqual(['claude-sonnet-5-5', 300]); // the row's other keys kept
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'same');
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
  mock.settings.push({ section: 'ai', data: { video: { way: 'firstlast', tool: 'higgsfield', model: 'bytedance/seedance-2.5/image-to-video', size: '9:16', voice: 'native' } } });
  await login(page);
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const block = page.locator('[data-prov="video"]');
  await expect(block.locator('[data-prov-video]')).toContainText('بنقرا أدوات الفيديو');
  mktToolsGo(mock.mkt);
  await expect(block).toHaveAttribute('data-prov-size', 'half');
  await expect(block.locator('[data-prov-video]')).toHaveAttribute('data-prov-video', 'higgsfield');
  await expect(block).toContainText('Higgsfield'); await expect(block).toContainText('«مشاهد متصلة»'); await expect(block).toContainText('Seedance 2.5'); await expect(block).toContainText('مربوط');
  await expect(page.locator('[data-vcap]')).toHaveCount(0); // the caps live in the video tab now
  await block.locator('[data-prov-video-open]').click();
  await expect(page.locator('[data-vs-default]')).toBeVisible();
  await expect(page.locator('[data-vs-saved]')).toHaveAttribute('data-vs-saved', 'same');
  await expect(page.locator('#vs-voice')).toHaveCount(0); // Safwat 7 Dec: the model's own sound, no choice
  const kinds = await page.evaluate(() => { const P = window.IBPages.all().settings.api.chatProviders(); return P ? P.kinds.map((k) => k.k) : null; });
  expect(kinds).toEqual(['text', 'voice']); // 2026-12-23-ai-models-live.md decision 11: the images\' place is their tab too
});

test('ز2 decision 46: a new campaign starts with the settings\' default — once, while not saved; an opened campaign keeps its own', async ({ page }) => {
  const C = '6b1a2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
  await start(page, { mktCampaigns: [{ id: C, name: 'كولكشن الشتا', goal: 'منتج جديد', step: 1, state: { w: { idea: 'كولكشن الشتا', media: { video: { count: 1, size: '9:16', dur: 15, model: 'minimax/h3/image-to-video', tool: 'higgsfield', way: 'image', notes: '', use: [], ref: [] },
    post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } } } } }] });
  mock.settings.push({ section: 'ai', data: { video: { way: 'firstlast', tool: 'higgsfield', model: 'bytedance/seedance-2.5/image-to-video', size: '1:1', voice: 'eleven' } } });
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
  await expect.poll(video).toEqual(['firstlast', 'higgsfield', 'bytedance/seedance-2.5/image-to-video', '1:1']);
  expect(await page.evaluate(() => window.IBPages.all().marketing.api.camp.w.media.video.type)).toBe('chain'); // phase ط1: its type
  // the member picks another way: the default is not put back on the next drawing (once)
  await page.evaluate(() => { const v = window.IBPages.all().marketing.api.camp.w.media.video; v.way = 'image'; v.type = 'apart'; v.tool = 'magnific'; window.IBPages.render('marketing'); });
  await page.evaluate(() => window.IBPages.render('marketing'));
  expect((await video()).slice(0, 2)).toEqual(['image', 'magnific']);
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

// 2026-12-23-ai-models-live.md decision 12: the linked Magnific account's credits all spent (the same credits make its clips) —
// «رصيده خلص» on its card, the Space on its link «مربوط», its test kept
test('2026-12-23-ai-models-live.md decision 12: the Magnific account out of credits — «رصيده خلص» on its card, the Space stays «مربوط», the test kept', async ({ page }) => {
  await start(page, { mktVideoTools: { linked: ['magnific', 'gemini', 'higgsfield'], low: ['magnific'] } });
  await login(page); await openVideoTab(page);
  const tools = page.locator('[data-vs-tools]');
  const state = (id) => tools.locator('[data-vs-tool="' + id + '"] [data-vs-state]').first();
  await expect(state('magnific')).toHaveAttribute('data-vs-state', 'low');
  await expect(tools.locator('[data-vs-tool="magnific"]')).toContainText('رصيده خلص');
  await expect(state('space')).toHaveAttribute('data-vs-state', 'on');
  await expect(tools.locator('[data-vs-test="magnific"]')).toBeVisible();
});
