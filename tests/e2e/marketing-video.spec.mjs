import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID, mktToolsGo } from './mkt-mock.mjs';
import MG_TOON from '../fixtures/magnific-video-models.mjs';
import { parseToon } from '../../supabase/functions/_shared/mcp-text.js';
import { normalize as mgNormalize } from '../../supabase/functions/_shared/magnific-models.js';
// phase ح (decision 56): Magnific's live video list as the server hands it (the 5 Dec fixture, normalized)
const LIVE_MG = mgNormalize(parseToon(MG_TOON));

// «التسويق» 9.5.5 (docs/superpowers/plans/2026-11-06-phase-9-5-marketing.md, decisions 57–66): a video piece in a campaign — the
// details (ratio, model, length), the scenes by Claude and a key frame a scene (images from the wallet), the review (the clips, the
// voice-over, the music, the cut and the mixes on the Magnific bridge as jobs the page polls, the final video, the approval), the
// publish step (a download), the «فيديو» tool; the bridge not linked. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
async function start(page, extra = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { mktCampaigns: [], mktTemplates: [], ...extra });
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function openMarketing(page, email = ADMIN) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  // a phone has no side menu (its bottom bar): the page by its link there
  if ((page.viewportSize() || { width: 1280 }).width < 768) await page.evaluate(() => { location.hash = 'marketing'; });
  else await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await expect(page.locator('#pg-marketing')).toBeVisible();
  await page.locator('#pg-marketing').getByRole('tab', { name: /إنشاء/ }).click();
}
const pg = (page) => page.locator('#pg-marketing');
// phase ز (Safwat 5 Dec — «خلي اداة التوليد دي تبقي ف دروب داون»): the tool is one dropdown — every tool of the catalog with its state,
// those that cannot make the way locked with the reason (the build step's card — cw-vt, step 1 — cw-md, «أداة تانية» — cw-vtp, a scene's
// own — cw-sp); its options by the tool's name
const TOOL_NAME = { space: 'Magnific (الـ Space — من غير كريدت)', magnific: 'Magnific (بكريدت الحساب)', higgsfield: 'Higgsfield', veo: 'Google Veo', fal: 'fal.ai', runway: 'Runway', kling: 'Kling' };
// The wizard reads the tools' list as it opens and draws itself again when the list lands — a menu opened just before that goes with
// the old page. So the dropdown is opened until its menu stays (a click only while no menu is open: a second one would close it).
const toolMenu = async (page, idp) => {
  const menu = page.locator('.menu[role=listbox]').last();
  await expect(async () => {
    if (!(await menu.isVisible())) await page.locator('#' + idp + '-tool').click({ timeout: 1000 });
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 8000 });
  return menu;
};
async function toolStates(page, idp) {
  let menu = null; let L = [];
  // … and a menu that went between its opening and its reading gives no options at all: read again
  await expect(async () => {
    menu = await toolMenu(page, idp);
    L = await menu.locator('[role=option]').evaluateAll((l) => l.map((x) => ({ name: ((x.querySelector('.opt-label') || x).textContent || '').trim(), locked: x.getAttribute('aria-disabled') === 'true', hint: ((x.querySelector('.opt-hint') || {}).textContent || '').trim() })));
    expect(L.length).toBeGreaterThan(0);
  }).toPass({ timeout: 10000 });
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0);
  return Object.fromEntries(Object.entries(TOOL_NAME).map(([id, n]) => [id, L.find((x) => x.name === n) || null]));
}
const onTools = async (page, idp) => { const S = await toolStates(page, idp); return Object.keys(TOOL_NAME).filter((id) => S[id] && !S[id].locked); };
async function pickTool(page, idp, tool) {
  await expect(async () => {
    const menu = await toolMenu(page, idp);
    await menu.locator('[role=option]').filter({ has: page.locator('.opt-label').getByText(TOOL_NAME[tool], { exact: true }) }).click({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}
// the way (phase ح decision 53 — Safwat's five in his order): «صور + برومت» · «برومت بس» · «صورة بداية + صورة نهاية» · «فيديو مرجعي»
// (then what is done with the video) · «صورة بداية بس»
const WAY_TOP = { refimg: 'صور + برومت', text: 'برومت بس', firstlast: 'صورة بداية + صورة نهاية', image: 'صورة بداية بس', edit: 'فيديو مرجعي', motion: 'فيديو مرجعي', ref: 'فيديو مرجعي' };
const WAY_SUB = { edit: 'يعدّل الفيديو نفسه', motion: 'ياخد حركته على صورة المنتج', ref: 'مرجع لمقطع جديد' };
async function pickWay(page, idp, way) {
  await page.locator('#' + idp + '-way').click(); await page.locator('.menu[role=listbox]').last().locator('[role=option]').filter({ has: page.locator('.opt-label').getByText(WAY_TOP[way], { exact: true }) }).click();
  if (WAY_SUB[way]) { await page.locator('#' + idp + '-vway').click(); await page.locator('.menu[role=listbox]').last().locator('[role=option]').filter({ has: page.locator('.opt-label').getByText(WAY_SUB[way], { exact: true }) }).click(); }
}
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
const toast = (page) => page.locator('.toast.show');
const made = () => mock.mkt.campaigns.at(-1);
const piece = () => (made().state.pieces || []).find((p) => p.id === 'V1');
// the mock finishes a job a poll («حدّث» while jobs are open; the page also polls on its own after each action)
async function waitStep(page, step, max = 8) {
  for (let i = 0; i < max; i++) {
    if ((await pg(page).locator('[data-cw-vstep]').getAttribute('data-cw-vstep')) === step) return;
    const btn = pg(page).locator('[data-cw-vpoll="V1"]');
    if (await btn.count()) await btn.click({ timeout: 1500 }).catch(() => {}); else await page.waitForTimeout(250);
  }
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', step);
}

test('the «فيديو» tool: a campaign with one video; the details (9:16, Seedance, 15 s) → the scenes by Claude → a key frame a scene → the review: clips, voice, music, the cut and the mixes polled to the final video → approval → a download in the schedule', async ({ page }) => {
  await start(page);
  await openMarketing(page);
  // the owner 12 Nov: no video card in «إنشاء» — a campaign with one video piece only (the posts and the carousel at 0)
  await expect(pg(page).locator('[data-mk-video]')).toHaveCount(0);
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await pg(page).locator('#cw-n-video').fill('1'); await pg(page).locator('#cw-n-video').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'بوستات' }).click();
  await pg(page).locator('#cw-n-post').fill('0'); await pg(page).locator('#cw-n-post').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pg(page).locator('#cw-n-carousel').fill('0'); await pg(page).locator('#cw-n-carousel').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('تفاصيل الكامبين');
  await expect(pg(page).locator('[data-cw-media="video"]')).toBeVisible();
  await pg(page).locator('#cw-idea').fill('ريل لمخدة بوهيمي من Art craft');
  await expect(pg(page).locator('[data-cw-est]')).toHaveAttribute('data-cw-est', '225'); // 3 scene images × 75
  await expect(pg(page)).toContainText('والفيديو بكريدت حساب Magnific المربوط (مش من رصيد الصور) — السعر من Magnific نفسه قبل «ولّد»'); // phase ح: its own price, never ours
  await pg(page).locator('#cw-dur').click(); await page.getByRole('option', { name: '10 ثانية' }).click();
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => mock.mkt.campaigns.length).toBe(1);
  expect(piece()).toMatchObject({ kind: 'فيديو', size: '9:16', model: 'seedance-2.5', dur: 10, sceneCount: 3, scenes: [] });
  // the scenes by Claude (no credit), with the durations of the length
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click(); // the owner 15 Nov: the instructions popup first
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(3);
  // the owner 16 Nov: the preview boxes take the chosen ratio (9:16) — the piece's and every scene's
  for (const box of await pg(page).locator('[data-cw-piece="V1"] .cw-pv').all()) {
    await expect(box).toHaveAttribute('data-cw-ar', '9 / 16');
    await expect.poll(() => box.evaluate((el) => { const b = el.getBoundingClientRect(); return b.height ? Math.abs(b.width / b.height - 9 / 16) < 0.02 : null; })).toBe(true); // once laid out
  }
  await expect(pg(page).locator('#b-V1-sc0')).toHaveValue('لقطة قريبة على نقشة المنتج');
  await expect(pg(page).locator('#b-V1-tx0')).toHaveValue('دفا الشتا');
  expect(piece().scenes.map((s) => s.d)).toEqual([4, 4, 4]); // Seedance: 4 s at least a clip (fitScenes)
  expect(mock.mkt.calls.some((c) => c.fn === 'ai-content' && c.task === 'scenes' && c.piece === 'V1')).toBe(true);
  // a key frame a scene: the image model at the ratio's size, from the wallet
  await pg(page).locator('[data-cw-scene-gen="V1-0"]').click();
  await modal(page, 'توليد صورة المشهد').getByRole('button', { name: /ولّد/ }).click();
  await expect(pg(page).locator('[data-cw-scene="V1-0"] img')).toBeVisible();
  const gen = mock.mkt.calls.find((c) => c.action === 'campaign'); expect([gen.piece, gen.slide, gen.model]).toEqual(['V1', 0, 'seedream-5-pro']);
  await pg(page).locator('[data-cw-scenes-all="V1"]').click();
  await modal(page, 'ولّد صور كل المشاهد').getByRole('button', { name: /ولّد/ }).click();
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  await expect.poll(() => piece().scenes.every((s) => s.img)).toBe(true);
  // the review: the timeline, the voice-over by AI, the music by type, the clips, the assembly chain polled to the final
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-tl]')).toHaveCount(3);
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '1');
  await pg(page).locator('#vo-V1').fill('الدفا الحقيقي من إيد صانعة مصرية');
  // video tools (phase A): the campaign's tool (Magnific's API here — an old campaign's settings provider) does the voice and the
  // music — its cost shown first and the member picks it (decision 5)
  await pg(page).locator('[data-cw-voice-gen="V1"]').click();
  await page.locator('[data-cw-vt-help="voice"] [data-cw-vt-via="magnific"]').click();
  await expect(toast(page)).toContainText('الصوت بيتعمل');
  await pg(page).locator('[data-cw-music-gen="V1"]').click();
  await page.locator('[data-cw-vt-help="music"] [data-cw-vt-via="magnific"]').click();
  await expect(pg(page).locator('[data-cw-job="music:running"], [data-cw-job="music:done"]')).toHaveCount(1);
  await pg(page).locator('[data-cw-clips="V1"]').click();
  // the cost before «ولّد» (decision 5): 3 clips × 4 s × 5 credits on Magnific's account
  await expect(page.locator('[data-cw-vt-quote="magnific"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '60');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip').map((c) => c.scene)).toEqual([0, 1, 2]);
  await waitStep(page, '2');
  await expect(pg(page).locator('[data-cw-clip="V1-2:done"]')).toHaveCount(1);
  await pg(page).locator('[data-cw-assemble="V1"]').click();
  await expect(toast(page)).toContainText('بيتجمّع');
  await waitStep(page, '3'); // the cut, then the voice mix, then the music mix
  const kinds = mock.mkt.videoJobs.map((j) => [j.kind, j.status, j.data.role || null]);
  expect(kinds).toEqual([['voice', 'done', null], ['music', 'done', null], ['clip', 'done', null], ['clip', 'done', null], ['clip', 'done', null], ['assemble', 'done', null], ['mix', 'done', 'voice'], ['mix', 'done', 'music']]);
  await expect.poll(() => piece().video || '').toMatch(new RegExp('^' + made().id + '/vid-V1-mix-'));
  expect(mock.mkt.videoJobs.every((j) => j.url == null || !JSON.stringify(mock.mkt.calls).includes(j.url))).toBe(true);
  // the player and the approval
  await pg(page).locator('[data-cw-watch="V1"]').click();
  await expect(page.locator('[data-cw-player="V1"] video')).toBeVisible();
  await page.locator('[data-vp-ok]').click();
  await expect(pg(page).locator('[data-cw-approved]')).toHaveAttribute('data-cw-approved', '1/1');
  // the schedule: a reel is a download (9.5.2 rule, until T30), the zip carries the video
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('النشر والتحميل');
  await pg(page).getByRole('checkbox', { name: 'حدد الكل' }).check(); // the owner 17 Nov: «تأكيد النشر» schedules the picked pieces only
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('[role=tab][aria-selected=true]')).toContainText('سجل النشر');
  const sch = mock.mkt.calls.find((c) => c.rpc === 'mkt_schedule');
  expect(sch.p_items.map((x) => [x.kind, x.how])).toEqual([['ريل', 'download'], ['ريل', 'download']]);
  expect(sch.p_items[0].images.length).toBe(4); expect(sch.p_items[0].images[0]).toMatch(/\.mp4$/); // the MP4 first, then the three key frames (decision 63)
  // the log: kinds and pieces, never the voice text or a link
  const logs = JSON.stringify(mock.activityRows.filter((r) => String(r.action).startsWith('mkt.video')));
  expect(logs).toContain('mkt.video.clip'); expect(logs).toContain('mkt.video.assemble');
  for (const secret of ['الدفا', 'pikaso', 'مخدة']) expect(logs).not.toContain(secret);
});


// comments decisions 33 and 65 (the owner 15 Nov — «تزود بعد عدد المشاهد … اني احدد مدة المشهد الواحد» · «تعديل مدة المشهد الواحد لكل مشهد»)
test('comments 33 and 65 — «مدة المشهد الواحد» beside the scenes count sets every scene and the video\'s length; each scene has its own seconds on its card, kept when the scenes are planned again; a video stays within 30 s', async ({ page }) => {
  await start(page);
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await pg(page).locator('#cw-n-video').fill('1'); await pg(page).locator('#cw-n-video').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'بوستات' }).click();
  await pg(page).locator('#cw-n-post').fill('0'); await pg(page).locator('#cw-n-post').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pg(page).locator('#cw-n-carousel').fill('0'); await pg(page).locator('#cw-n-carousel').press('Enter');
  await pg(page).locator('#cw-idea').fill('ريل لمخدة بوهيمي');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => mock.mkt.campaigns.length).toBe(1);
  const row = pg(page).locator('[data-cw-scene-set="V1"]'); const total = pg(page).locator('[data-cw-total="V1"] b');
  // «متابعة للبناء» plans the scenes itself (comments decision 28): 15 s in 3 scenes
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(3);
  await expect(pg(page).locator('[data-cw-autofill]')).toHaveCount(0);
  await expect.poll(() => piece().scenes.map((s) => s.d)).toEqual([5, 5, 5]);
  // 33 — beside the count: the seconds of one scene, and the video's length they make
  await expect(row.locator('#b-V1-n')).toHaveValue('3');
  await expect(row.locator('#b-V1-sd')).toHaveValue('5');
  await expect(total).toHaveText('15 ث');
  await row.locator('#b-V1-sd').fill('8'); await row.locator('#b-V1-sd').press('Enter');
  await expect(total).toHaveText('24 ث');
  await expect.poll(() => [piece().sceneDur, piece().dur, piece().scenes.map((s) => s.d)]).toEqual([8, 24, [8, 8, 8]]);
  // the count changes: the scenes wait for a new plan; its length follows the chosen seconds within 30 s (5 × 8 s does not fit → 6 s)
  await row.locator('#b-V1-n').fill('5'); await row.locator('#b-V1-n').press('Enter');
  await expect(row.locator('#b-V1-sd')).toHaveValue('6'); await expect(total).toHaveText('30 ث');
  await expect(pg(page).locator('[data-cw-replan]')).toBeVisible();
  await expect(pg(page).locator('[data-num="b-V1-sd+"]')).toBeDisabled(); // no room for a longer scene
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(5);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[6, 6, 6, 6, 6], 30]);
  await expect(pg(page).locator('[data-cw-replan]')).toHaveCount(0);
  // back to three scenes of 7 s
  await row.locator('#b-V1-n').fill('3'); await row.locator('#b-V1-n').press('Enter');
  await row.locator('#b-V1-sd').fill('7'); await row.locator('#b-V1-sd').press('Enter');
  await expect.poll(() => [piece().sceneCount, piece().sceneDur, piece().dur]).toEqual([3, 7, 21]);
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(3);
  await expect.poll(() => piece().scenes.map((s) => s.d)).toEqual([7, 7, 7]);
  // 65 — each scene's own seconds on its card
  const d1 = pg(page).locator('[data-cw-scene="V1-1"] #b-V1-d1');
  await expect(d1).toHaveValue('7');
  await d1.fill('10'); await d1.press('Enter');
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[7, 10, 7], 24]);
  await expect(total).toHaveText('24 ث');
  await expect(pg(page).locator('[data-cw-total="V1"]')).toContainText('المشاهد مددها مختلفة');
  // within 30 s: the second scene can grow to 16 at most (30 − 7 − 7); a bigger figure is cut to it
  await d1.fill('25'); await d1.press('Enter');
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[7, 16, 7], 30]);
  await expect(pg(page).locator('[data-num="b-V1-d1+"]')).toBeDisabled();
  await d1.fill('10'); await d1.press('Enter');
  await expect.poll(() => piece().scenes.map((s) => s.d)).toEqual([7, 10, 7]);
  // planned again: the scene's own seconds stay, the video's length is still their sum
  const plans = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.task === 'scenes').length; const before = plans();
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect.poll(plans).toBe(before + 1);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().scenes[1].dh, piece().dur]).toEqual([[8, 10, 8], true, 26]);
  // «مدة المشهد الواحد» again: every scene the same
  await row.locator('#b-V1-sd').fill('5'); await row.locator('#b-V1-sd').press('Enter');
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[5, 5, 5], 15]);
  await expect(pg(page).locator('[data-cw-total="V1"]')).not.toContainText('المشاهد مددها مختلفة');
});
test('the bridge not linked: the clips are refused with the way to link; a failed job is shown; a member\'s own audio file goes up as a done upload job', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000a';
  const state = { w: { goal: 'منتج جديد', idea: 'ريل', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'kling-2.5', notes: '', use: [], ref: [] }, post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } }, extra: { count: 0, model: 'seedream-5-pro', notes: '', use: [], ref: [] } },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'kling-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: '', ref: [], use: [], gen: 0, approved: false, assembled: false, video: null, music: { src: 'none', type: '', file: '' }, voice: { mode: 'upload', voice: 'm-eg-1', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل', goal: 'منتج جديد', step: 3, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } }, mktBridge: false, mktVideoFail: 'clip' });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-method="V1"] [data-method="chained"]')).toBeDisabled(); // Kling: separate only
  await pg(page).locator('[data-cw-clips="V1"]').click();
  // video tools decision 6: only a linked tool — none = said, with where the admin links one
  await expect(toast(page)).toContainText('مفيش أداة فيديو مربوطة');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip' || c.action === 'video_quote')).toEqual([]);
  mock.mkt.bridge = true;
  // the member's own voice file: into the campaign's folder, then onto Magnific
  await pg(page).locator('#cw-au-voice-V1').setInputFiles({ name: 'my-voice.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('ID3 fake') });
  await expect(toast(page)).toContainText('اترفع الملف');
  await expect(pg(page).locator('[data-cw-job="upload:done"]')).toHaveCount(1);
  const up = mock.mkt.calls.find((c) => c.action === 'video_upload'); expect(up).toBeTruthy();
  expect([...mock.mkt.objects.keys()].some((k) => new RegExp('^' + C + '/vid-V1-up[0-9]{2}-').test(k))).toBe(true);
  // the clips: the first one fails on Magnific (the knob), the page shows it; the rest go on (the mock finishes both on the first poll).
  // Magnific linked meanwhile: the tools are read again before «مفيش» (vtEnsure), then the cost and «ولّد»
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-quote="magnific"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '20'); // Kling 2.5: 2 × 5 s × 2
  await page.locator('[data-cw-vt-go]').click();
  await expect(pg(page).locator('[data-cw-job="clip:failed"]')).toHaveCount(1);
  await expect(pg(page).locator('[data-cw-job="clip:done"]')).toHaveCount(1);
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '1'); // «المشهد 1» failed, so it has no clip; nothing is open, so no poll changes it
  // a clip started here that failed (decision 10): said once, «جرّب تاني» / «أداة تانية», nothing spent without the member
  await expect(page.locator('[data-cw-vt-fail="job"]')).toContainText('مقطع المشهد 1 ماطلعش من Magnific بالكريدت'); // decision 43: named for its credits
  const clips = mock.mkt.calls.filter((c) => c.action === 'video_clip').length;
  await page.locator('[data-cw-vt-retry]').click(); // «جرّب تاني» = the failed scene only, its cost first
  await expect(page.locator('[data-cw-vt-quote="magnific"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '10');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip').length).toBe(clips);
  await page.locator('[data-cw-vt-go]').click();
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'video_clip').map((c) => c.scene).slice(clips)).toEqual([0]);
  // «ولّد» polls right after it (vrun) and the mock finishes the new clip on that poll: both scenes have a clip → «جمّعها»
  await expect(pg(page).locator('[data-cw-job="clip:done"]')).toHaveCount(2);
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '2');
});

test('9.5.5 decision 63: an assembled reel with the page linked and the switch on → «انشر» opens on Facebook / Instagram; the schedule sends its MP4 first (no JPEG copies), TikTok stays a download', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000b'; const V = C + '/vid-V1-mix-9.mp4';
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [] }, post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } }, extra: { count: 0, model: 'seedream-5-pro', notes: '', use: [], ref: [] } },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: true, assembled: true, video: V, music: { src: 'none', type: '', file: '' }, voice: { mode: 'none', voice: 'm-eg-1', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 4, state }], mktObjects: { [V]: { type: 'video/mp4', size: 4096 }, [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } }, mktConn: { autopublish: true } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('النشر والتحميل');
  await expect(pg(page).locator('[data-cw-state="V1"]')).toHaveAttribute('title', 'بيتنشر لوحده في ميعاده'); // published by itself where the platform can take it
  await pg(page).locator('[data-cw-pl="V1"] .chip', { hasText: 'تيك توك' }).click();
  await pg(page).getByRole('checkbox', { name: 'حدد الكل' }).check(); // the owner 17 Nov: «تأكيد النشر» schedules the picked pieces only
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('[role=tab][aria-selected=true]')).toContainText('سجل النشر');
  const sch = mock.mkt.calls.find((c) => c.rpc === 'mkt_schedule');
  expect(sch.p_items.map((x) => [x.platform, x.kind, x.how, x.images[0]]).sort()).toEqual([['انستجرام', 'ريل', 'publish', V], ['تيك توك', 'ريل', 'download', V], ['فيسبوك', 'ريل', 'publish', V]].sort());
  expect(sch.p_items.every((x) => x.images.length === 3)).toBe(true); // the MP4 then the two key frames
  expect([...mock.mkt.objects.keys()].some((k) => /\/pub-/.test(k))).toBe(false); // no JPEG copies for a reel
  await expect(pg(page).locator('.pub-tbl tbody tr')).toHaveCount(3);
});

// Safwat 30 Nov — «اقدر احدد الtool اللي هستخدمها في انشاء الفيديوهات» (docs/superpowers/plans/2026-11-30-video-tools.md, phase A)
test('video tools A: the campaign\'s tool among the linked ones, its model and sound in «البناء»; Higgsfield\'s own price over its monthly cap in dollars (phase F) = said, nothing made; «أداة تانية» → Veo in USD with the cost before «ولّد»; what Veo does not do asked with the linked tools that do it', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000c'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [] }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد مصرية', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } },
    mktVideoTools: { linked: ['magnific', 'higgsfield', 'gemini', 'elevenlabs'], caps: { higgsfield: { cap: 1, used: 0.9 } } } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  // an old campaign = the settings' provider (Magnific's API); the menu = the linked tools only (decisions 2, 6 and 14)
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card).toHaveAttribute('data-cw-vtool', 'magnific');
  // decision 34 / phase ز: every tool of the catalog in the dropdown with its account's state — the linked ones «مربوط», the others locked
  expect(Object.values(await toolStates(page, 'cw-vt')).every(Boolean)).toBe(true); // all seven
  expect(await onTools(page, 'cw-vt')).toEqual(['space', 'magnific', 'higgsfield', 'veo']);
  await pickTool(page, 'cw-vt', 'higgsfield');
  await expect(card).toHaveAttribute('data-cw-vtool', 'higgsfield');
  await expect(card.locator('[data-cw-vt-cap="higgsfield"]')).toContainText('اتصرف $0.90 من $1'); // its own monthly cap in dollars (phase F)
  // phase F: the campaign's Seedance 2.5 (Magnific's id) read as Higgsfield's own Seedance 2.5 «من صورة»; the company, then its models
  // with what each takes
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'bytedance/seedance-2.5/image-to-video');
  await expect(card.locator('[data-cw-way-help="image"]')).toContainText('كل مشهد من صورته'); // an old campaign: «من صورة + وصف»
  await pg(page).locator('#cw-vt-co').click(); await page.getByRole('option', { name: 'Kling', exact: true }).click();
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'kling-video/v3.0/pro/image-to-video'); // the company's first «من صورة»
  await expect(card.locator('[data-cw-vt-note]')).toContainText('حركة سينمائية'); // decision 9: what it is best at
  await pg(page).locator('#cw-vt-model').click(); await page.getByRole('option', { name: 'Kling 3.0 — من صورة', exact: true }).click();
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'kling-video/v3.0/std/image-to-video');
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: 'صوت الموديل نفسه' }).click(); // decision 8
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, m.way, V1().model, V1().method, V1().way]; }).toEqual(['higgsfield', 'kling-video/v3.0/std/image-to-video', 'native', 'image', 'kling-video/v3.0/std/image-to-video', 'separate', 'image']);
  // the review: the model's own sound = no voice-over row
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-voice-native]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-voice-gen="V1"]')).toHaveCount(0);
  // decision 35: the method is Magnific's API's (one call with every scene) — Higgsfield makes each scene alone, said on its line
  await expect(pg(page).locator('[data-cw-method="V1"]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-method-note]')).toHaveAttribute('data-cw-method-note', 'higgsfield');
  // Higgsfield's own price with no question (phase F — «السعر بس من غير سؤال»): 2 clips × $0.25 over its monthly cap ($0.90 + $0.50 > $1)
  // = said with the month, nothing made
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-fail="credit_cap"]')).toContainText('اتصرف $0.90 من $1 والمقاطع محتاجة ≈ $0.50');
  await expect(page.locator('[data-cw-vt-quote]')).toHaveCount(0); // no cost popup for Higgsfield
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  // «أداة تانية» (decision 10): Veo — 5 s scenes are Veo's 4 s clips, $0.40 a second, its cost before «ولّد»
  await page.locator('[data-cw-vt-other]').click();
  await pickTool(page, 'cw-vtp', 'veo');
  await page.locator('[data-cw-pick-go]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'veo');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '3.2');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]); // nothing made before «ولّد»
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Veo');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider])).toEqual([[0, 'veo'], [1, 'veo']]);
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, V1().scenes.map((x) => x.d), V1().dur]; }).toEqual(['veo', 'veo-3.1-generate-preview', [4, 4], 8]);
  // back to «البناء»: «تعليق مصري» — the voice-over row again; Veo does no voice-over and no music → asked with the linked tools that do (decision 4)
  await pg(page).locator('.wiz-foot').getByRole('button', { name: 'رجوع' }).click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: /تعليق مصري/ }).click();
  await expect.poll(() => saved().w.media.video.voice).toBe('eleven');
  await pg(page).locator('.cp-next').click();
  await pg(page).locator('[data-cw-voice-gen="V1"]').click();
  await expect(page.locator('.modal[role=dialog]', { hasText: 'Veo مابتعملش التعليق الصوتي' })).toBeVisible();
  await expect(page.locator('[data-cw-vt-help="voice"] [data-cw-vt-via]')).toHaveCount(2); // ElevenLabs by its key · Magnific's API
  await page.locator('[data-cw-vt-help="voice"] [data-cw-vt-via="eleven"]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'voice').map((j) => j.data.via)).toEqual(['eleven']);
  await pg(page).locator('[data-cw-music-gen="V1"]').click();
  await expect(page.locator('[data-cw-vt-help="music"] [data-cw-vt-via]')).toHaveCount(1);
  await page.locator('[data-cw-vt-help="music"] [data-cw-vt-via="magnific"]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'music').length).toBe(1);
});

// video tools phase F (Safwat 3 Dec — Higgsfield from its MCP to its API key): an old campaign's MCP-era model id read as its API model;
// its own price said with the start (no question — «السعر بس من غير سؤال») on its own monthly cap in dollars; the clips waiting in
// Higgsfield's queue with «إلغاء» that reaches Higgsfield (its dollars back on the cap); one that started already says so
const hfState = (C, model) => { const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  return { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model, notes: '', use: [], ref: [], tool: 'higgsfield' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model, dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'none', type: 'سينمائي', file: '' }, voice: { mode: 'none', voice: 'm-eg-1', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' }; };
const hfObjects = (C) => ({ [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } });
test('video tools F: Higgsfield by its API — an MCP-era model id read as its API model, its price said with the start on its own cap in dollars, «إلغاء» in its queue reaching Higgsfield (the dollars back), one that started said', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000001f';
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state: hfState(C, 'kling3_0') }], mktObjects: hfObjects(C),
    mktVideoTools: { linked: ['magnific', 'higgsfield'], caps: { higgsfield: { cap: 5, used: 1 } } }, mktVideoDelay: 99 });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card).toHaveAttribute('data-cw-vtool', 'higgsfield');
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'kling-video/v3.0/std/image-to-video'); // the MCP era's «kling3_0»
  await expect(card.locator('[data-cw-vt-cap="higgsfield"]')).toContainText('اتصرف $1 من $5');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Higgsfield — ≈ $0.50 من رصيده');
  await expect(page.locator('[data-cw-vt-quote]')).toHaveCount(0); // its price said, no question
  const clips = () => mock.mkt.videoJobs.filter((j) => j.kind === 'clip');
  await expect.poll(() => clips().map((j) => [j.scene, j.data.provider, j.data.model, j.data.usd])).toEqual([[0, 'higgsfield', 'kling-video/v3.0/std/image-to-video', 0.25], [1, 'higgsfield', 'kling-video/v3.0/std/image-to-video', 0.25]]);
  await expect.poll(() => V1().model).toBe('kling-video/v3.0/std/image-to-video'); // the campaign keeps the API's id
  expect(mock.mkt.vcaps.higgsfield.used).toBe(1.5); // $0.50 on its own cap
  // the queue: «في طابور Higgsfield» and «إلغاء» — reaching Higgsfield, its dollars back
  await expect(pg(page).locator('[data-cw-jobs]')).toContainText('في طابور Higgsfield');
  const [a, b] = clips();
  await pg(page).locator('[data-cw-vcancel="' + a.id + '"]').click();
  await expect(toast(page)).toContainText('اتلغى على Higgsfield — من غير صرف');
  expect([a.status, a.error]).toEqual(['failed', 'canceled']);
  expect(mock.mkt.vcaps.higgsfield.used).toBe(1.25);
  await expect(pg(page).locator('[data-cw-vcancel="' + a.id + '"]')).toHaveCount(0);
  // one that started on Higgsfield already cannot be cancelled — said, it stays
  mock.mkt.hfStarted = true;
  await pg(page).locator('[data-cw-vcancel="' + b.id + '"]').click();
  await expect(toast(page)).toContainText('بدأ يتعمل على Higgsfield خلاص');
  expect(b.status).toBe('running');
  await expect(pg(page).locator('[data-cw-vcancel="' + b.id + '"]')).toHaveCount(0);
});
// phase F: a model «من فيديو» takes each scene's source video — refused before it is there; an MP4 from the device (up to 50 MB) or a
// video the campaign has already; Genjutsu's styles read from Higgsfield, the campaign keeps the style's id
test('video tools F: a model «من فيديو» — each scene\'s source video before «ولّد» (an MP4 uploaded, or one of the campaign\'s); Genjutsu\'s styles from Higgsfield', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000002f';
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state: hfState(C, 'kling-video/o3/video-edit') }], mktObjects: hfObjects(C),
    mktVideoTools: { linked: ['magnific', 'higgsfield'] }, mktVideoDelay: 99 });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'kling-video/o3/video-edit');
  await expect(card.locator('[data-cw-way-help="edit"]')).toContainText('بيعدّل فيديو'); // an old campaign on a video-edit model: «يعدّل الفيديو نفسه» (phase ز)
  await expect(pg(page).locator('[data-cw-src="V1-0:none"]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-src="V1-1:none"]')).toBeVisible();
  // before the sources the review stays shut, the line saying what the scene lacks (phase ز — a scene is ready with what its way
  // takes); nothing asked of the server
  await expect(pg(page).locator('.cp-next')).toBeDisabled();
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toHaveText('فيديو 1 — المشهد 1 محتاج الفيديو اللي هيتعدّل — ارفعه أو اختاره تحت المشهد — عشان تكمّل للمراجعة.');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip' || c.action === 'video_quote')).toEqual([]);
  // an MP4 from the device for scene 1, then the same video for scene 2 from the campaign's own
  await pg(page).locator('#cw-src-V1-0').setInputFiles({ name: 'original.mp4', mimeType: 'video/mp4', buffer: Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0]) });
  await expect(toast(page)).toContainText('اترفع الفيديو اللي هيتعدّل للمشهد 1');
  await expect(pg(page).locator('[data-cw-src="V1-0:set"]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 2 محتاج الفيديو اللي هيتعدّل');
  const up =[...mock.mkt.objects.keys()].find((k) => new RegExp('^' + C + '/src-[a-z0-9]+\\.mp4$').test(k));
  expect(up).toBeTruthy();
  await pg(page).locator('#cw-srcpick-V1-1').click(); await page.getByRole('option', { name: /فيديو مرفوع/ }).click();
  await expect.poll(() => V1().scenes.map((x) => x.src && x.src.path)).toEqual([up, up]);
  // now «ولّد»: the price said, the clips made
  await pg(page).locator('.cp-next').click();
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Higgsfield');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.model])).toEqual([[0, 'kling-video/o3/video-edit'], [1, 'kling-video/o3/video-edit']]);
  // Genjutsu: its styles read from Higgsfield, the campaign keeps the style's id
  await pg(page).locator('.wiz-foot').getByRole('button', { name: 'رجوع' }).click();
  await pg(page).locator('#cw-vt-co').click(); await page.getByRole('option', { name: 'Higgsfield (Cinema Studio · Genjutsu)' }).click();
  await pg(page).locator('#cw-vt-model').click(); await page.getByRole('option', { name: 'Genjutsu — ستايل جديد' }).click();
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'higgsfield/genjutsu/restyle/v1.0');
  await pg(page).locator('#cw-vt-preset').click(); await page.getByRole('option', { name: 'Anime' }).click();
  await expect.poll(() => saved().w.media.video.preset).toBe('0a1b2c3d-1111-4222-8333-444455556666');
});

// video tools phase B (2026-11-30-video-tools.md — Safwat 30 Nov: «fal.ai الأول»): fal.ai with its key from «الربط بالمنصات» — its
// models in the campaign's menu with what each is best at and its USD a second (silent lower than with its own sound), the cost before
// «ولّد» on the AI budget, the clips made on fal (no bridge needed for them) and finished by the poll
test('video tools B: fal.ai linked — its models in the menu, the price a second with its sound or silent, the USD cost before «ولّد», the clips on fal finished by the poll', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000f'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [], tool: 'magnific' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد مصرية', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } },
    mktVideoTools: { linked: ['magnific', 'fal'] } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  expect(await onTools(page, 'cw-vt')).toEqual(['space', 'magnific', 'fal']); // the linked ones «مربوط» (decision 34)
  await pickTool(page, 'cw-vt', 'fal');
  await expect(card).toHaveAttribute('data-cw-vtool', 'fal');
  await pg(page).locator('#cw-vt-model').click();
  await expect(page.getByRole('option')).toHaveText(['Kling 3.0 Pro', 'Kling 3.0', 'Seedance 2.0', 'Seedance 2.0 Fast', 'Veo 3.1', 'Veo 3.1 Fast', 'Veo 3.1 Lite', 'Grok Imagine', 'Kling 2.5 Turbo Pro']);
  await page.getByRole('option', { name: 'Kling 3.0 Pro' }).click();
  const note = card.locator('[data-cw-vt-note]');
  await expect(note).toHaveAttribute('data-cw-vt-note', 'fal-ai/kling-video/v3/pro/image-to-video');
  await expect(note).toContainText('$0.112 للثانية'); // «تعليق مصري» = the clips silent: fal's lower price
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: 'صوت الموديل نفسه' }).click();
  await expect(note).toContainText('$0.168 للثانية'); // with its own sound
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: /تعليق مصري/ }).click();
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, V1().model, V1().method, V1().scenes.map((x) => x.d)]; })
    .toEqual(['fal', 'fal-ai/kling-video/v3/pro/image-to-video', 'eleven', 'fal-ai/kling-video/v3/pro/image-to-video', 'separate', [5, 5]]);
  // the review: the cost before «ولّد» — 2 clips × 5 s × $0.112 = $1.12 on the AI budget; nothing made before it
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'fal');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '1.12');
  await expect(page.locator('.modal[role=dialog]', { hasText: 'قبل التوليد' })).not.toContainText('null'); // no cap line = nothing in its place
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('fal.ai');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider, j.data.audio, j.data.usd])).toEqual([[0, 'fal', false, 0.56], [1, 'fal', false, 0.56]]);
  // the poll finishes them (the page asks on its own while they are open)
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip' && j.status === 'done').length, { timeout: 20000 }).toBe(2);
});

// video tools phase D (2026-11-30-video-tools.md — Runway): its models in the menu with Runway's credits a second, the month against
// its cap in the card and before «ولّد», the clips on Runway (no bridge needed for them) finished by the poll
test('video tools D: Runway linked — its models, credits a second with its sound or silent, its monthly cap in the card and the cost before «ولّد», the clips on Runway finished by the poll', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000e'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [], tool: 'magnific' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد مصرية', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } },
    mktVideoTools: { linked: ['magnific', 'runway'], caps: { runway: { cap: 500, used: 120 } } } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  expect(await onTools(page, 'cw-vt')).toEqual(['space', 'magnific', 'runway']);
  await pickTool(page, 'cw-vt', 'runway');
  await expect(card).toHaveAttribute('data-cw-vtool', 'runway');
  await expect(card.locator('[data-cw-vt-cap="runway"]')).toContainText('اتصرف 120 من 500'); // decision 12: its month against its cap
  await pg(page).locator('#cw-vt-model').click();
  await expect(page.getByRole('option')).toHaveText(['Gen-4.5', 'Gen-4 Turbo', 'Kling 4.0', 'Kling 3.0 Pro', 'Kling 3.0', 'Seedance 2.5', 'Seedance 2.5 Flash', 'Veo 3.1 Fast', 'Wan 3.0', 'Grok Imagine 1.5 Lite']);
  await page.getByRole('option', { name: 'Kling 3.0', exact: true }).click();
  const note = card.locator('[data-cw-vt-note]');
  await expect(note).toHaveAttribute('data-cw-vt-note', 'kling3.0_standard');
  await expect(note).toContainText('9 كريدت للثانية'); // silent («تعليق مصري»)
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: 'صوت الموديل نفسه' }).click();
  await expect(note).toContainText('13 كريدت للثانية'); // with its own sound
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: /تعليق مصري/ }).click();
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, V1().model, V1().method]; }).toEqual(['runway', 'kling3.0_standard', 'eleven', 'kling3.0_standard', 'separate']);
  // the cost before «ولّد»: 2 clips × 5 s × 9 = 90 credits, the month 120 of 500 — within it; nothing made before it
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'runway');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '90');
  const dlg = page.locator('.modal[role=dialog]', { hasText: 'قبل التوليد' });
  await expect(dlg).toContainText('اتصرف 120 من 500'); await expect(dlg).toContainText('على حساب Runway'); await expect(dlg).not.toContainText('null');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('Runway');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider, j.data.audio, j.data.credits])).toEqual([[0, 'runway', false, 45], [1, 'runway', false, 45]]);
  await expect.poll(() => mock.mkt.vcaps.runway.used).toBe(210); // 120 + 2 × 45 reserved on its cap
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip' && j.status === 'done').length, { timeout: 20000 }).toBe(2);
});

// video tools phase E (2026-11-30-video-tools.md — Kling direct): Kling's own models with Units a second (its account's word), the
// month against its cap in the card and before «ولّد», the clips on Kling finished by the poll; a WebP frame refused with the way out
test('video tools E: Kling linked — its models, Units a second with its sound or silent, its monthly cap in Units, the cost before «ولّد», the clips on Kling finished by the poll; an uploaded WebP frame refused', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000d'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [], tool: 'magnific' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد مصرية', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } },
    mktVideoTools: { linked: ['magnific', 'kling'], caps: { kling: { cap: 50, used: 4 } } } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  expect(await onTools(page, 'cw-vt')).toEqual(['space', 'magnific', 'kling']);
  await pickTool(page, 'cw-vt', 'kling');
  await expect(card).toHaveAttribute('data-cw-vtool', 'kling');
  await expect(card.locator('[data-cw-vt-cap="kling"]')).toContainText('اتصرف 4 من 50 Unit'); // decision 12, in the account's own word
  await pg(page).locator('#cw-vt-model').click();
  await expect(page.getByRole('option')).toHaveText(['Kling 4.0', 'Kling 4.0 Flash', 'Kling 3.0 Turbo', 'Kling 3.0', 'Kling 2.6', 'Kling 2.5 Turbo']);
  await page.getByRole('option', { name: 'Kling 3.0', exact: true }).click();
  const note = card.locator('[data-cw-vt-note]');
  await expect(note).toHaveAttribute('data-cw-vt-note', 'kling-3.0');
  await expect(note).toContainText('0.6 Unit للثانية'); // silent («تعليق مصري»)
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: 'صوت الموديل نفسه' }).click();
  await expect(note).toContainText('0.9 Unit للثانية'); // with its own sound
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: /تعليق مصري/ }).click();
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, V1().model, V1().method]; }).toEqual(['kling', 'kling-3.0', 'eleven', 'kling-3.0', 'separate']);
  // the cost before «ولّد»: 2 clips × 5 s × 0.6 = 6 Units, the month 4 of 50 — within it; nothing made before it
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'kling');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '6');
  const dlg = page.locator('.modal[role=dialog]', { hasText: 'قبل التوليد' });
  await expect(dlg).toContainText('6 Unit'); await expect(dlg).toContainText('اتصرف 4 من 50 Unit'); await expect(dlg).toContainText('على حساب Kling'); await expect(dlg).not.toContainText('null');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('Kling');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider, j.data.audio, j.data.credits])).toEqual([[0, 'kling', false, 3], [1, 'kling', false, 3]]);
  await expect.poll(() => mock.mkt.vcaps.kling.used).toBe(10); // 4 + 2 × 3 reserved on its cap
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip' && j.status === 'done').length, { timeout: 20000 }).toBe(2);
});

test('video tools E: a scene frame uploaded as WebP — Kling takes JPEG / PNG only: the clip is refused before anything is spent, and the popup says how', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000c'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 5, model: 'kling-4.0', notes: '', use: [], ref: [], tool: 'kling' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'kling-4.0', dur: 5, res: '1080p', sceneCount: 1, method: 'separate', idea: 'المخدة', caption: 'كابشن', ref: [], use: [], gen: 1, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/up-frame.webp', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 3, state }], mktObjects: { [C + '/up-frame.webp']: { type: 'image/webp' } },
    mktVideoTools: { linked: ['magnific', 'kling'], caps: { kling: { cap: 50, used: 0 } } } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await page.locator('[data-cw-vt-go]').click();
  await expect(page.locator('[data-cw-vt-fail]')).toContainText('JPG أو PNG');
  expect(mock.mkt.videoJobs.filter((j) => j.kind === 'clip')).toEqual([]);
  expect(mock.mkt.vcaps.kling.used).toBe(0); // nothing reserved
});

// video tools decision 12 (Safwat 30 Nov — «سقف كريدت شهري»): a monthly credits cap for each video tool billed in credits, in the settings
test('video tools decision 12: «سقف كريدت الفيديو الشهري» in the video tab (decision 45 — it was in «مصادر الذكاء») — Magnific\'s API, Runway (phase D) and Kling in Units (phase E), Higgsfield in dollars of its own (phase F), empty = no cap, a bad figure refused; saved in settings «ai».video_credits / video_usd with the row\'s other keys kept', async ({ page }) => {
  await start(page);
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'الفيديو', exact: true }).click(); // ز2 (decision 45): the caps live with the tools
  const card = page.locator('[data-vcap]');
  await expect(card).toBeVisible();
  await expect(card.locator('#vcap-higgsfield')).toHaveCount(0); // Higgsfield in credits no more (phase F)
  await expect(card.locator('#vcap-usd-higgsfield')).toHaveValue('');
  await card.locator('#vcap-magnific').fill('abc');
  await card.locator('#vcap-usd-higgsfield').fill('12.345'); // three decimals
  await card.locator('[data-vcap-save]').click();
  await expect(card).toContainText('اكتب رقم صحيح');
  await expect(card).toContainText('اكتب مبلغ بالدولار');
  const ai = () => (mock.settings.find((x) => x.section === 'ai') || {}).data || {};
  const before = Object.keys(ai()).filter((k) => k !== 'video_credits' && k !== 'video_usd');
  await card.locator('#vcap-usd-higgsfield').fill('$٥٠٫٥'); // Arabic digits and decimal sign are read, «$» dropped
  await card.locator('#vcap-magnific').fill('2,000');
  await card.locator('#vcap-runway').fill('3000');
  await expect(card).toContainText('سقف Kling (Unit في الشهر)'); // its account's own word
  await card.locator('#vcap-kling').fill('80');
  await card.locator('[data-vcap-save]').click();
  await expect(toast(page)).toContainText('اتحفظ سقف كريدت الفيديو');
  expect([ai().video_credits, ai().video_usd]).toEqual([{ magnific: 2000, runway: 3000, kling: 80 }, { higgsfield: 50.5 }]);
  expect(Object.keys(ai()).filter((k) => k !== 'video_credits' && k !== 'video_usd')).toEqual(before);
  // empty again = no cap
  await page.locator('[data-vcap] #vcap-magnific').fill('');
  await page.locator('[data-vcap] #vcap-usd-higgsfield').fill('');
  await page.locator('[data-vcap] [data-vcap-save]').click();
  await expect.poll(() => [ai().video_credits, ai().video_usd]).toEqual([{ runway: 3000, kling: 80 }, {}]);
});

// CI 1 Dec (PR #93, one run of two): the video tools list answers whenever the server does, and its redraw came at once — between a
// button's press and its release it took the pressed button away and the click was lost («متابعة للبناء» stayed on «تفاصيل الكامبين»),
// between a counter's typed digits and their Enter it took the box. The list is read as the wizard opens now, and its redraw waits for
// the member's hands: no box being typed in, no press going on, no list or popup open — then it is drawn by itself.
const toolsLanded = (page) => page.waitForResponse((r) => /\/functions\/v1\/ai-images/.test(r.url()) && /video_tools/.test(r.request().postData() || ''));
test('video tools: the list landing under the member\'s hands waits — the box being typed in stays, the list is drawn once they leave it', async ({ page }) => {
  await start(page, { mktVideoToolsHeld: true });
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await expect.poll(() => mock.mkt.toolsWait.length).toBe(1); // read as the wizard opens
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'loading'); // before the list: a line (phase ز — no Magnific-only menu)
  const idea = pg(page).locator('#cw-idea'); await idea.fill('ريل لمخدة بوهيمي'); await idea.evaluate((el) => { el.dataset.held = '1'; });
  const landed = toolsLanded(page); mktToolsGo(mock.mkt); await landed; await page.waitForTimeout(400);
  await expect(pg(page).locator('#cw-idea[data-held]')).toHaveCount(1); // the same box: no redraw under the typing
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'loading');
  await idea.evaluate((el) => el.blur()); // leaving the box takes nothing of its own (the idea is kept as typed): the list comes by itself
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'magnific');
  await expect(pg(page).locator('#cw-idea')).toHaveValue('ريل لمخدة بوهيمي');
});
test('video tools: the list landing while «متابعة للبناء» is pressed keeps the button and its click', async ({ page }) => {
  await start(page, { mktVideoToolsHeld: true });
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await expect.poll(() => mock.mkt.toolsWait.length).toBe(1);
  await pg(page).locator('#cw-n-post').fill('1'); await pg(page).locator('#cw-n-post').press('Enter');
  await pg(page).locator('#cw-idea').fill('بوست لمخدة بوهيمي');
  const next = pg(page).locator('.cp-next'); await next.evaluate((el) => { el.dataset.held = '1'; });
  const b = await next.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  const landed = toolsLanded(page); mktToolsGo(mock.mkt); await landed; await page.waitForTimeout(400); // the answer lands under the press
  await expect(pg(page).locator('.cp-next[data-held]')).toHaveCount(1); // the same button
  await page.mouse.up();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => mock.mkt.campaigns.length).toBe(1);
});

// decision 32 (Safwat 5 Dec — «حطيت المفتاح بس مش ظاهر هنا»): the list of video tools was read once a session, so a key linked while the
// system was open never showed. It is read on the wizard's drawings at most once a minute, and at once after the settings say a link
// changed («ib:settings-links» — the admin's «ربط» / «فصل» / «إيقاف مؤقت» in «الربط بالمنصات»); drawn again only when it changed.
test('video tools: a key linked while the system is open shows without a reload — a minute later on the next drawing, at once after the settings say so', async ({ page }) => {
  await start(page, { mktVideoTools: { linked: ['magnific'] } });
  let reads = 0;
  page.on('request', (r) => { if (/\/functions\/v1\/ai-images/.test(r.url()) && /video_tools/.test(r.postData() || '')) reads++; });
  await page.clock.install();
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'magnific');
  const tools = () => onTools(page, 'cw-md'); // the dropdown's tools «مربوط» (decision 34 — phase ز: one dropdown)
  const flip = async () => { await pg(page).locator('[role=tab]', { hasText: 'بوستات' }).click(); await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click(); };
  expect(await tools()).toEqual(['space', 'magnific']);
  expect((await toolStates(page, 'cw-md')).higgsfield).toMatchObject({ locked: true, hint: expect.stringContaining('مش مربوط') });
  expect(reads).toBe(1);
  mock.mkt.videoTools.linked = ['magnific', 'higgsfield']; // Higgsfield linked from another tab
  await flip(); await page.waitForTimeout(300);
  expect(reads).toBe(1); // within the minute: no read on every drawing
  await page.clock.fastForward('01:01'); await flip();
  await expect.poll(tools).toContain('higgsfield'); // the next drawing after a minute reads it — no reload
  expect((await toolStates(page, 'cw-md')).higgsfield.hint).toContain('مربوط · بالدولار');
  expect(reads).toBe(2);
  // unlinked in the settings of this tab: the settings' event reads it at once, with nothing else drawn
  mock.mkt.videoTools.linked = ['magnific'];
  await page.evaluate(() => document.dispatchEvent(new Event('ib:settings-links')));
  await expect.poll(() => reads).toBe(3);
  await expect.poll(tools).not.toContain('higgsfield');
});

// decision 33 (Safwat 5 Dec — «ال ui مش مظبوط هنا حسنه بشكل احترافي ومنظم»): a media type's settings in four groups, every box of a row
// on one line at one height (the count's joined box too), what the model is good at a line of its own under its row — at 1440, 820, 390
test('the campaign\'s media settings: four groups, a row\'s boxes on one line at one height, the model\'s words under its row — desktop, upright tablet, phone', async ({ page }) => {
  await start(page, { mktVideoTools: { linked: ['magnific', 'higgsfield'] } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await expect(pg(page).locator('[data-cw-vt1]')).toBeVisible();
  await pickTool(page, 'cw-md', 'higgsfield');
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'higgsfield');
  const set = pg(page).locator('[data-cw-media="video"]');
  await expect(set.locator('[data-cw-grp]')).toHaveCount(4);
  expect(await set.locator('[data-cw-grp] .cw-grp-t').allTextContents()).toEqual(['العدد والمقاس', 'الطريقة والأداة', 'الملفات والمراجع', 'التعليمات']);
  const boxes = (ids) => page.evaluate((list) => list.map((s) => { const el = document.querySelector('#pg-marketing ' + s); const r = el.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), x: Math.round(r.left), w: Math.round(r.width) }; }), ids);
  const counts = ['[data-cw-counts] .cnt-ctl', '#cw-sz-video', '#cw-dur'];
  const model = ['#cw-md-tool', '#cw-md-co', '#cw-md-video']; // phase ز: the way a row above them, then the tool, its company and its model
  for (const [w, cols] of [[1440, 3], [820, 3], [390, 1]]) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(150);
    for (const row of [counts, model]) {
      const b = await boxes(row);
      expect(new Set(b.map((x) => x.h)).size, w + ': one height').toBe(1);
      if (cols > 1) expect(new Set(b.map((x) => x.top)).size, w + ': one line').toBe(1);
      else { expect(new Set(b.map((x) => x.x)).size, w + ': one column').toBe(1); expect(new Set(b.map((x) => x.w)).size).toBe(1); }
    }
    // the model's words under its row, not under one box; the way's row above the tool's
    const note = await boxes(['[data-cw-md-note]']); const md = await boxes(['#cw-md-video']); const way = await boxes(['#cw-md-way']);
    expect(note[0].top).toBeGreaterThan(md[0].top + md[0].h);
    expect(way[0].top + way[0].h).toBeLessThan(md[0].top);
    await expect(set.locator('#cw-md-video').locator('xpath=ancestor::div[contains(@class,"field")][1]').locator('.help')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), w + ': no sideways scroll').toBe(true);
    // decision 36 (Safwat 5 Dec — «ال alighment لسه مش مظبوط»): the two files rows the same «ارفع · the link · ضيف» under each other —
    // «من قوالب التصميم» on its field's label line, not squeezing the second row's link
    const files = await page.evaluate(() => [...document.querySelectorAll('#pg-marketing [data-cw-media="video"] .cw-add')].map((r) => {
      const i = r.querySelector('.input').getBoundingClientRect(); const b = [...r.querySelectorAll('button')].pop().getBoundingClientRect();
      return { il: Math.round(i.left), iw: Math.round(i.width), bl: Math.round(b.left), bw: Math.round(b.width) }; }));
    expect(files.length).toBe(2);
    expect(files[1], w + ': the files rows on one line under each other').toEqual(files[0]);
  }
  await expect(set.locator('.cw-fhead [data-tpl-from="cw-ref-video"]')).toHaveText('من قوالب التصميم');
  await expect(set.locator('.cw-add [data-tpl-from]')).toHaveCount(0);
  await expect(set.locator('[data-cw-md-note]')).toContainText('على Higgsfield');
});

// decisions 34 and 35 (Safwat 5 Dec — «تبقي ظاهرة كل الادوات اللي ممكن اربطها و يبقي مكتوب مربوط او مش مربوط و لما يتربط يبان مربوط» and
// the build step's cards): every video tool of the catalog a card with its account's state; one not linked is not picked and says where it
// is linked (the admin: a popup to «الربط بالمنصات»); the helpers' states under the build card; the Magnific bar says what goes to the Space
const toVideoOnly = async (page) => {
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  await pg(page).locator('#cw-n-video').fill('1'); await pg(page).locator('#cw-n-video').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'بوستات' }).click();
  await pg(page).locator('#cw-n-post').fill('0'); await pg(page).locator('#cw-n-post').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pg(page).locator('#cw-n-carousel').fill('0'); await pg(page).locator('#cw-n-carousel').press('Enter');
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
};
test('video tools (phase ز): every tool in one dropdown — «مربوط» · «موقوف مؤقتًا» · «مش مربوط» locked with the reason; the admin\'s line to «الربط بالمنصات»; the helpers\' states; the Magnific bar follows the tool', async ({ page }) => {
  const later = new Date(Date.now() + 5 * 3600e3).toISOString();
  await start(page, { mktVideoTools: { linked: ['magnific', 'higgsfield'], paused: { kling: later } } });
  mock.magnific.linked = true; // the bar's own read of the account — the same account as the tools' list
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await toVideoOnly(page);
  // the whole catalog in the dropdown; those that cannot make the way locked with the reason beside them
  const S = await toolStates(page, 'cw-md');
  expect(Object.values(S).every(Boolean)).toBe(true);
  expect(Object.fromEntries(Object.entries(S).map(([k, x]) => [k, x.locked]))).toEqual({ space: false, magnific: false, higgsfield: false, veo: true, fal: true, runway: true, kling: true });
  expect(S.kling.hint).toContain('موقوف مؤقتًا لحد'); expect(S.runway.hint).toContain('مش مربوط — اربطه من «الإعدادات › الربط بالمنصات»');
  expect(S.higgsfield.hint).toContain('مربوط · بالدولار · 23 موديل'); // its models «صورة بداية بس» (phase ح: the others of its 74 by their own ways)
  // a locked one is never picked; the line under the menu says which are not linked, with the admin's way to link them
  const menu = await toolMenu(page, 'cw-md');
  await menu.locator('[role=option][aria-disabled=true]').filter({ has: page.locator('.opt-label').getByText('Runway', { exact: true }) }).click({ force: true });
  await page.keyboard.press('Escape');
  await expect(pg(page).locator('#cw-md-tool .val')).not.toHaveText('Runway');
  const off = pg(page).locator('[data-cw-media="video"] [data-cw-vt-off]');
  await expect(off).toHaveAttribute('data-cw-vt-off', 'veo fal runway kling');
  await expect(off.locator('[data-cw-vt-link]')).toHaveText('افتح الربط بالمنصات');
  await pickTool(page, 'cw-md', 'higgsfield');
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'higgsfield');
  // the build step: the same dropdown, the helpers' states, the Magnific bar says the clips are Higgsfield's (the Space takes the images)
  await pg(page).locator('#cw-idea').fill('ريل لمخدة بوهيمي');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('[data-cw-vtool="higgsfield"]')).toBeVisible();
  expect(await onTools(page, 'cw-vt')).toEqual(['space', 'magnific', 'higgsfield']);
  const helpers = pg(page).locator('[data-cw-vtool] [data-cw-helpers]');
  const states = (what) => helpers.locator('[data-cw-helper="' + what + '"] [data-cw-link-state]').evaluateAll((l) => l.map((x) => x.dataset.cwLinkState));
  expect([await states('voice'), await states('music'), await states('cut')]).toEqual([['off', 'on'], ['on'], ['on']]); // ElevenLabs not linked · Magnific
  await expect(helpers.locator('[data-cw-helper="voice"]')).toContainText('ElevenLabs');
  await expect(pg(page).locator('[data-cw-mg-link]')).toHaveAttribute('data-cw-mg-link', 'on');
  await expect(pg(page).locator('[data-cw-mg-clips="higgsfield"]')).toContainText('بتتعمل بـ Higgsfield');
  // the Space tool: the clips go to the Space — said in its steps, no «بتتعمل بـ» line
  await pickTool(page, 'cw-vt', 'space');
  await expect(pg(page).locator('[data-cw-mg-clips]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-magnific]')).toContainText('ومقطع بعد كل مشهد فيديو');
});
test('video tools (phase ز): a teammate (not the admin) sees the tools not linked locked and that the admin links them — no way to the settings', async ({ page }) => {
  await start(page, { mktVideoTools: { linked: ['magnific'] } });
  await openMarketing(page, 'ops.dev@ibtekr.local');
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  const S = await toolStates(page, 'cw-md');
  expect([S.higgsfield.locked, S.higgsfield.hint]).toEqual([true, 'مش مربوط — الأدمن يربطه من «الإعدادات › الربط بالمنصات»']);
  const off = pg(page).locator('[data-cw-media="video"] [data-cw-vt-off]');
  await expect(off).toContainText('الأدمن يربطها من الإعدادات');
  await expect(off.locator('[data-cw-vt-link]')).toHaveCount(0);
});

// phase ز (Safwat 5 Dec — «لو الموديل بيقبل صورة و برومت اعملي فلو ليه لو تيكست بس اعملي فلو ليه»): the way first — «من وصف بس» locks the
// tools that do not make it (the Space, Magnific's API) with the reason and leaves Higgsfield and Veo; a scene from its words has no frame
// and is ready once its words are there (the review opens as they are typed); Veo Lite's price before «ولّد», the clips with no image
test('video tools (phase ز): «برومت بس» — the tools that do not make a way locked with why; Veo Lite; the scenes built from their words with no frame; the cost in USD and the clips with no image', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-0000000000a1'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [], tool: 'magnific' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 0, approved: false, assembled: false, video: null,
      music: { src: 'none', type: 'سينمائي', file: '' }, voice: { mode: 'none', voice: 'm-eg-1', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'مخدة على كنبة في الشمس', text: '', cam: 'ثابتة', img: null, ref: [], use: [] }, { n: 2, d: 5, idea: '', text: '', cam: 'ثابتة', img: null, ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktVideoTools: { linked: ['magnific', 'higgsfield', 'gemini'] } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card).toHaveAttribute('data-cw-vtool', 'magnific');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 1 محتاج صورته الأول');
  // «يعدّل الفيديو نفسه»: Magnific does not make it (a video changed is its video_modify, not a clip) → the first linked tool that does
  // (Higgsfield), on the same model's workflow
  await pickWay(page, 'cw-vt', 'edit');
  await expect(card).toHaveAttribute('data-cw-vtool', 'higgsfield');
  let S = await toolStates(page, 'cw-vt');
  expect([S.space.hint, S.magnific.hint]).toEqual(['مابتعملش «يعدّل الفيديو نفسه» لسه', 'مابتعملش «يعدّل الفيديو نفسه» لسه']);
  // «برومت بس»: Higgsfield makes it (the same model «من كلام») — and Magnific too since phase ح (Seedance 2.5 from words)
  await pickWay(page, 'cw-vt', 'text');
  await expect(card).toHaveAttribute('data-cw-vtool', 'higgsfield');
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'bytedance/seedance-2.5/text-to-video');
  await expect(card.locator('[data-cw-way-help="text"]')).toContainText('كل مشهد من وصفه بس');
  S = await toolStates(page, 'cw-vt');
  expect(Object.fromEntries(Object.entries(S).map(([k, x]) => [k, x.locked]))).toEqual({ space: false, magnific: false, higgsfield: false, veo: false, fal: true, runway: true, kling: true });
  expect(S.fal.hint).toContain('مش مربوط');
  // Veo, then its Lite ($0.05 a second): the scenes' seconds as Veo takes them
  await pickTool(page, 'cw-vt', 'veo');
  await pg(page).locator('#cw-vt-model').click(); await page.getByRole('option', { name: 'Veo 3.1 Lite', exact: true }).click();
  await expect.poll(() => { const m = saved().w.media.video; return [m.way, m.tool, m.model, V1().way, V1().model, V1().scenes.map((x) => x.d)]; }).toEqual(['text', 'veo', 'veo-3.1-lite-generate-preview', 'text', 'veo-3.1-lite-generate-preview', [4, 4]]);
  // a scene from its words: no frame and no image buttons; the one with no words is said and the review stays shut till it is written
  await expect(pg(page).locator('[data-cw-scene="V1-0"]')).toHaveAttribute('data-cw-scene-way', 'text');
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-scenes-all="V1"]')).toHaveCount(0);
  await expect(pg(page).locator('.cp-next')).toBeDisabled();
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toHaveText('فيديو 1 — المشهد 2 من وصفه بس — اكتب «فكرة المشهد» الأول — عشان تكمّل للمراجعة.');
  await pg(page).locator('#b-V1-sc1').fill('قعدة دافية بالليل');
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  await expect(pg(page).locator('#b-V1-sc1')).toBeFocused(); // drawn again under the member's hands: the box and its words stay
  await expect(pg(page).locator('#b-V1-sc1')).toHaveValue('قعدة دافية بالليل');
  // the review: Veo Lite's price before «ولّد» (2 clips × 4 s × $0.05), then the clips from the words alone
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-quote="veo"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '0.4');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Veo');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider, j.data.way, j.data.model])).toEqual([[0, 'veo', 'text', 'veo-3.1-lite-generate-preview'], [1, 'veo', 'text', 'veo-3.1-lite-generate-preview']]);
});

// phase ز (Safwat 5 Dec — «لكل مشهد»): a scene its own way, tool and model by «طريقة المشهد» — «حركته على صورة المنتج» on Higgsfield asks the
// scene's motion video; «من وصف بس» on Veo has no frame; the cost a part a tool and each clip on its own; «زي الكامبين» puts it back
test('video tools (phase ز): «طريقة المشهد» — a scene of its own way, tool and model: its motion video asked, then Veo from its words; the cost a part a tool; the clips each on its own; «زي الكامبين» puts it back', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-0000000000a2';
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state: hfState(C, 'bytedance/seedance-2.5/image-to-video') }], mktObjects: hfObjects(C),
    mktVideoTools: { linked: ['magnific', 'higgsfield', 'gemini'] } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const sway = (k) => pg(page).locator('[data-cw-sway="V1-' + k + '"]');
  await expect(sway(1)).toHaveAttribute('data-way', 'image');
  await expect(sway(1)).toContainText('(زي الكامبين)');
  // scene 2: «حركته على صورة المنتج» — Higgsfield makes it (Kling's motion control); its motion video asked under the scene
  await sway(1).click();
  const pop = page.locator('.modal[role=dialog]', { hasText: 'طريقة المشهد 2 — فيديو 1' });
  await expect(pop).toBeVisible();
  await pickWay(page, 'cw-sp', 'motion');
  await expect(pop.locator('[data-cw-pick] [data-cw-way]')).toHaveAttribute('data-cw-way', 'motion');
  await pop.locator('[data-cw-pick-go]').click();
  await expect(pop).toHaveCount(0);
  await expect(sway(1)).toHaveClass(/own/); await expect(sway(1)).toContainText('للمشهد ده');
  await expect(pg(page).locator('[data-cw-scene="V1-1"]')).toHaveAttribute('data-cw-scene-way', 'motion');
  await expect(pg(page).locator('[data-cw-src="V1-1:none"]')).toContainText('فيديو الحركة');
  await expect(pg(page).locator('[data-cw-src^="V1-0:"]')).toHaveCount(0); // scene 1 stays the campaign's «من صورة»
  await expect.poll(() => V1().scenes[1].pick).toEqual({ way: 'motion', tool: 'higgsfield', model: 'kling-video/v3/motion-control/pro' });
  await expect(pg(page).locator('[data-cw-vtool] [data-cw-vt-own]')).toHaveAttribute('data-cw-vt-own', '1');
  await expect(pg(page).locator('.cp-next')).toBeDisabled();
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 2 محتاج فيديو الحركة');
  // then Veo from its words: no frame, no video
  await sway(1).click();
  await pickWay(page, 'cw-sp', 'text');
  await pickTool(page, 'cw-sp', 'veo');
  await pop.locator('[data-cw-pick-go]').click();
  await expect(pg(page).locator('[data-cw-scene="V1-1"]')).toHaveAttribute('data-cw-scene-way', 'text');
  await expect(pg(page).locator('[data-cw-src^="V1-1:"]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-scene-gen="V1-1"]')).toHaveCount(0);
  await expect.poll(() => [V1().scenes[1].pick, V1().scenes.map((x) => x.d), V1().dur]).toEqual([{ way: 'text', tool: 'veo', model: 'veo-3.1-generate-preview' }, [5, 4], 9]);
  // the review: the cost a part a tool — scene 1 on Higgsfield ($0.25 its own price), scene 2 on Veo (4 s × $0.40) — then each clip on its own
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-quote="higgsfield"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '0.25');
  await expect(page.locator('[data-cw-vt-quote="veo"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '1.6');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  await page.locator('[data-cw-vt-go]').click();
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Higgsfield وVeo');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.provider, j.data.way, j.data.model])).toEqual([[0, 'higgsfield', 'image', 'bytedance/seedance-2.5/image-to-video'], [1, 'veo', 'text', 'veo-3.1-generate-preview']]);
  // «زي الكامبين»: the scene back on the campaign's way, tool and model
  await pg(page).locator('.wiz-foot').getByRole('button', { name: 'رجوع' }).click();
  await sway(1).click();
  await pop.locator('[data-cw-pick-reset]').click();
  await expect(sway(1)).toContainText('(زي الكامبين)');
  await expect.poll(() => V1().scenes[1].pick).toBeUndefined();
});

// video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decisions 53–59 — Safwat 5 Dec: «صور + برومت · برومت فقط · صور
// بداية + صورة نهاية · فيديو مرجعي · صورة بداية فقط — كلهم + برومت» · «متحدثين باستمرار بكل الادوات»): the five ways in his order;
// Magnific's models from its live list; «صورة بداية + صورة نهاية» a scene's two frames (the end made from the start); «صور + برومت» the
// scene's reference images; Magnific's own price before «ولّد»
// phase ح: a reel of two scenes on «صورة بداية + صورة نهاية» (Magnific's credits, the live list), at the build step
const H1C = 'c0000000-0000-4000-8000-0000000000a3';
function h1Campaign() {
  const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'bytedance-seedance-pro-2.5', notes: '', use: [], ref: [], tool: 'magnific', way: 'firstlast' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'bytedance-seedance-pro-2.5', way: 'firstlast', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 0, approved: false, assembled: false, video: null,
      music: { src: 'none', type: 'سينمائي', file: '' }, voice: { mode: 'none', voice: 'm-eg-1', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'مخدة على كنبة في الشمس', text: '', cam: 'ثابتة', img: null, ref: [], use: [] }, { n: 2, d: 5, idea: 'قعدة دافية بالليل', text: '', cam: 'ثابتة', img: null, ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  return { mktCampaigns: [{ id: H1C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktVideoTools: { linked: ['magnific', 'higgsfield'], live: LIVE_MG } };
}
test('video tools (phase ح): the five ways in Safwat\'s order; Magnific\'s live models; a scene\'s end frame made from its start frame; a scene\'s reference images; Magnific\'s own price before «ولّد»', async ({ page }) => {
  const C = H1C;
  await start(page, h1Campaign());
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card).toHaveAttribute('data-cw-vtool', 'magnific');
  // the ways in Safwat's order — «فيديو مرجعي» three under it
  await pg(page).locator('#cw-vt-way').click(); const wm = page.locator('.menu[role=listbox]').last(); await expect(wm).toBeVisible();
  expect((await wm.locator('[role=option] .opt-label').allTextContents()).map((x) => x.trim())).toEqual(['صور + برومت', 'برومت بس', 'صورة بداية + صورة نهاية', 'فيديو مرجعي', 'صورة بداية بس']);
  await page.keyboard.press('Escape'); await expect(wm).toHaveCount(0);
  // Magnific's models = its live list (a model only the live list has, by its name)
  await pg(page).locator('#cw-vt-model').click(); const mm = page.locator('.menu[role=listbox]').last(); await expect(mm).toBeVisible();
  await expect(mm.getByRole('option', { name: 'Wan 3.0', exact: true })).toHaveCount(1);
  await page.keyboard.press('Escape'); await expect(mm).toHaveCount(0);
  // «صورة بداية + صورة نهاية»: a scene's two frames; the start first, then the end made from it into its own end- file
  const sc0 = pg(page).locator('[data-cw-scene="V1-0"]');
  await expect(sc0).toHaveAttribute('data-cw-scene-way', 'firstlast');
  await expect(sc0.locator('[data-cw-frames="V1-0"] .cw-pv')).toHaveCount(2);
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 1 محتاج صورته الأول');
  await sc0.locator('[data-cw-end-gen="V1-0"]').click(); await modal(page, 'توليد صورة النهاية').getByRole('button', { name: /ولّد/ }).click();
  await expect(toast(page)).toContainText('ولّد أو ارفع صورة البداية الأول');
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign')).toEqual([]);
  await sc0.locator('[data-cw-scene-gen="V1-0"]').click(); await modal(page, 'توليد صورة البداية').getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[0].img || '').toContain('/gen-V1-s1-');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 1 محتاج صورة نهايته');
  await sc0.locator('[data-cw-end-gen="V1-0"]').click(); await modal(page, 'توليد صورة النهاية').getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[0].end || '').toContain('/end-V1-s1-');
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').map((c) => [c.slide, !!c.end])).toEqual([[0, false], [0, true]]);
  await expect(sc0.locator('[data-cw-frames="V1-0"] img')).toHaveCount(2);
  // scene 2 on «صور + برومت» (its own way): its reference images — none anywhere = said; one uploaded = its own, the scene ready
  await pg(page).locator('[data-cw-sway="V1-1"]').click();
  await pickWay(page, 'cw-sp', 'refimg');
  await page.locator('[data-cw-pick-go]').click();
  const sc1 = pg(page).locator('[data-cw-scene="V1-1"]');
  await expect(sc1).toHaveAttribute('data-cw-scene-way', 'refimg');
  await expect(sc1.locator('[data-cw-refs]')).toHaveAttribute('data-cw-refs', 'V1-1:none');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 2 محتاج صورة مرجعية واحدة على الأقل');
  await sc1.locator('#b-V1-rf1-f').setInputFiles({ name: 'pillow.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
  await expect(sc1.locator('[data-cw-refs]')).toHaveAttribute('data-cw-refs', 'V1-1:own');
  await expect.poll(() => (V1().scenes[1].refs || []).map((f) => f.t)).toEqual(['file']);
  expect(V1().scenes[1].pick).toEqual({ way: 'refimg', tool: 'magnific', model: 'bytedance-seedance-pro-2.5' });
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  // the review: Magnific's own price before «ولّد» (the mock's 5 credits a second: 2 × 5 s × 5), then the clips each by its way
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote="magnific"]');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '50');
  await expect(quote).toContainText('التكلفة (من Magnific)');
  await expect(modal(page, 'قبل التوليد')).toContainText('الرقم من Magnific نفسه');
  await page.locator('[data-cw-vt-go]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.way])).toEqual([[0, 'firstlast'], [1, 'refimg']]);
});

// phase ح on a phone (mobile.css §48): a scene's start and end frames side by side — the start first (on the right), not two tall frames
// stacked; their buttons each a touch target
test('video tools (phase ح): on a phone a scene\'s start and end frames side by side, the start first', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, h1Campaign());
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const frames = pg(page).locator('[data-cw-frames="V1-0"] .cw-pv');
  await expect(frames).toHaveCount(2);
  // the build step can draw itself again right after it opens, and a frame taken out of the page in the middle of the scroll stops
  // it («Element is not attached to the DOM») — so the scroll is tried until the page rests
  await expect(async () => { await frames.first().scrollIntoViewIfNeeded({ timeout: 1000 }); }).toPass({ timeout: 5000 });
  await expect.poll(async () => { const [a, b] = [await frames.nth(0).boundingBox(), await frames.nth(1).boundingBox()]; return !!(a && b) && Math.abs(a.y - b.y) < 2 && a.x > b.x && a.width < 200; }).toBe(true);
  for (const b of await pg(page).locator('[data-cw-scene="V1-0"] .btn').all()) { const r = await b.boundingBox(); if (r) expect(r.height, await b.innerText()).toBeGreaterThanOrEqual(36); }
});
