import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID, mktToolsGo, mktPollGo } from './mkt-mock.mjs';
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
// phase ط1 (decision 68): the tool, its model and its sound are step 1's — back to it from the steps bar
async function toStep1(page) { await pg(page).locator('.wstepper .stp-b').first().click(); await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('تفاصيل الكامبين'); }
const modal = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
const toast = (page) => page.locator('.toast.show');
const made = () => mock.mkt.campaigns.at(-1);
const piece = () => (made().state.pieces || []).find((p) => p.id === 'V1');
// the mock finishes a job a poll (the worm line while jobs are open — 27 Dec, was «حدّث»; the page also polls on its own after each action)
async function waitStep(page, step, max = 8) {
  for (let i = 0; i < max; i++) {
    if ((await pg(page).locator('[data-cw-vstep]').getAttribute('data-cw-vstep')) === step) return;
    const btn = pg(page).locator('[data-cw-vpoll="V1"]');
    // Safwat 27 Dec: no «حدّث» button — the logo worm in a status line (a click on it reads now: the tests' quick way)
    if (await btn.count()) { const k = await btn.evaluate((e) => ({ tag: e.tagName, worm: !!e.querySelector('svg'), text: e.textContent })).catch(() => null); if (k) { expect(k.tag).toBe('SPAN'); expect(k.worm).toBe(true); expect(k.text).toContain('شغّال'); }
      await btn.dispatchEvent('click', {}, { timeout: 1500 }).catch(() => {}); await page.waitForTimeout(150); } else await page.waitForTimeout(250);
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
  // phase ط1 (decision 66): «مدة المشهد» — the model's own seconds (Seedance 2.5: 4 to 30); the video = 3 scenes of it
  await expect(pg(page).locator('#cw-dur')).toContainText('5 ثانية');
  await pg(page).locator('#cw-dur').click(); await page.getByRole('option', { name: '4 ثانية', exact: true }).click();
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => mock.mkt.campaigns.length).toBe(1);
  expect(piece()).toMatchObject({ kind: 'فيديو', size: '9:16', dur: 12, sceneCount: 3, scenes: [] });
  // the scenes by Claude (no credit), with the durations of the length
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click(); // the owner 15 Nov: the instructions popup first
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(3);
  // the owner 16 Nov: the preview boxes take the chosen ratio (9:16) — the piece's and every scene's
  for (const box of await pg(page).locator('[data-cw-piece="V1"] .cw-pv').all()) {
    await expect(box).toHaveAttribute('data-cw-ar', '9 / 16');
    await expect.poll(() => box.evaluate((el) => { const b = el.getBoundingClientRect(); return b.height ? Math.abs(b.width / b.height - 9 / 16) < 0.02 : null; })).toBe(true); // once laid out
  }
  // Safwat 7 Dec: the camera «اختيار تلقائي» and the move the AI picked written in the description
  await expect(pg(page).locator('#b-V1-sc0')).toHaveValue('لقطة قريبة على نقشة المنتج — الكاميرا: زوم بطيء');
  await expect(pg(page).locator('#b-V1-cam0')).toContainText('اختيار تلقائي');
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
  // Safwat 7 Dec: the sound is the model's own by default; a voice-over of his own is uploaded (no voice by AI — ElevenLabs is out)
  await expect(pg(page).locator('[data-cw-voice-pick="native"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(pg(page).locator('[data-cw-voice-gen], #vo-V1')).toHaveCount(0);
  await pg(page).locator('[data-cw-voice-pick="upload"]').click();
  await expect.poll(() => made().state.w.media.video.voice).toBe('upload');
  await pg(page).locator('#cw-au-voice-V1').setInputFiles({ name: 'vo.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0]) });
  await expect(pg(page).locator('[data-cw-voice-up]')).toContainText('صوت المقاطع بيتشال');
  // video tools (phase A): the campaign's tool (Magnific's API here — an old campaign's settings provider) does the music — its cost
  // shown first and the member picks it (decision 5)
  // Safwat 7 Dec: «أخرى» = his own music style — nothing asked while it is empty, then the prompt goes with the request
  // the review is drawn again while the voice upload's job is polled — the pick is tried again on the menu as it is then (the CI is slower)
  await expect(async () => { await pg(page).locator('#mu-V1').click({ timeout: 3000 }); await page.getByRole('option', { name: 'أخرى', exact: true }).click({ timeout: 3000 });
    expect(made().state.pieces.find((x) => x.id === 'V1').music.type).toBe('أخرى'); }).toPass({ timeout: 20000 });
  await expect(pg(page).locator('#mu-pr-V1')).toBeVisible();
  await pg(page).locator('[data-cw-music-gen="V1"]').click();
  await expect(page.locator('[data-cw-vt-help="music"]')).toHaveCount(0);
  await pg(page).locator('#mu-pr-V1').fill('بيانو هادي مع وتريات خفيفة');
  await expect.poll(() => made().state.pieces.find((x) => x.id === 'V1').music).toMatchObject({ type: 'أخرى', prompt: 'بيانو هادي مع وتريات خفيفة' });
  await pg(page).locator('[data-cw-music-gen="V1"]').click();
  await page.locator('[data-cw-vt-help="music"] [data-cw-vt-via="magnific"]').click();
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'video_music').map((c) => [c.type, c.prompt])).toEqual([['أخرى', 'بيانو هادي مع وتريات خفيفة']]);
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
  expect(kinds).toEqual([['upload', 'done', 'voice'], ['music', 'done', null], ['clip', 'done', null], ['clip', 'done', null], ['clip', 'done', null], ['assemble', 'done', null], ['mix', 'done', 'voice'], ['mix', 'done', 'music']]);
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
test('comments 33 and 65 — «مدة المشهد الواحد» beside the scenes count sets every scene and the video\'s length; each scene has its own seconds on its card, kept when the scenes are planned again; the seconds the model\'s own menus, no 30 s (phase ط1)', async ({ page }) => {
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
  // phase ط1 (decision 66): the seconds are menus of the model's own (Seedance 2.5 here: 4 to 30) — no 30 s for the video
  const secs = async (loc, n) => { await loc.click(); await page.getByRole('option', { name: n + ' ث', exact: true }).click(); };
  // 33 — beside the count: the seconds of one scene, and the video's length they make
  await expect(row.locator('#b-V1-n')).toHaveValue('3');
  await expect(row.locator('#b-V1-sd')).toContainText('5 ث');
  await row.locator('#b-V1-sd').click();
  const opts = await page.locator('.menu[role=listbox]').last().locator('[role=option]').allTextContents();
  expect([opts.length, opts[0].trim(), opts.at(-1).trim()]).toEqual([27, '4 ث', '30 ث']); await page.keyboard.press('Escape');
  await expect(total).toHaveText('15 ث');
  await secs(row.locator('#b-V1-sd'), 8);
  await expect(total).toHaveText('24 ث');
  await expect.poll(() => [piece().sceneDur, piece().dur, piece().scenes.map((s) => s.d)]).toEqual([8, 24, [8, 8, 8]]);
  // the count changes: the scenes wait for a new plan; its length follows the chosen seconds (no cap of ours: 5 × 8 s = 40 s)
  await row.locator('#b-V1-n').fill('5'); await row.locator('#b-V1-n').press('Enter');
  await expect(row.locator('#b-V1-sd')).toContainText('8 ث'); await expect(total).toHaveText('40 ث');
  await expect(pg(page).locator('[data-cw-replan]')).toBeVisible();
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(5);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[8, 8, 8, 8, 8], 40]);
  await expect(pg(page).locator('[data-cw-replan]')).toHaveCount(0);
  // back to three scenes of 7 s
  await row.locator('#b-V1-n').fill('3'); await row.locator('#b-V1-n').press('Enter');
  await secs(row.locator('#b-V1-sd'), 7);
  await expect.poll(() => [piece().sceneCount, piece().sceneDur, piece().dur]).toEqual([3, 7, 21]);
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(pg(page).locator('[data-cw-scene]')).toHaveCount(3);
  await expect.poll(() => piece().scenes.map((s) => s.d)).toEqual([7, 7, 7]);
  // 65 — each scene's own seconds on its card
  const d1 = pg(page).locator('[data-cw-scene="V1-1"] #b-V1-d1');
  await expect(d1).toContainText('7 ث');
  await secs(d1, 10);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[7, 10, 7], 24]);
  await expect(total).toHaveText('24 ث');
  await expect(pg(page).locator('[data-cw-total="V1"]')).toContainText('المشاهد مددها مختلفة');
  // no 30 s for the video any more: the second scene up to its model's 30
  await secs(d1, 25);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().dur]).toEqual([[7, 25, 7], 39]);
  await secs(d1, 10);
  await expect.poll(() => piece().scenes.map((s) => s.d)).toEqual([7, 10, 7]);
  // planned again: the scene's own seconds stay, the video's length is still their sum
  const plans = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.task === 'scenes').length; const before = plans();
  await pg(page).locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect.poll(plans).toBe(before + 1);
  await expect.poll(() => [piece().scenes.map((s) => s.d), piece().scenes[1].dh, piece().dur]).toEqual([[8, 10, 8], true, 26]);
  // «مدة المشهد الواحد» again: every scene the same
  await secs(row.locator('#b-V1-sd'), 5);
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
  await expect(pg(page).locator('[data-cw-method="V1"]')).toHaveCount(0); // phase ط1: no «طريقة التوليد»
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
  // phase ط1 (decision 68): no tool card in «البناء» — the tool, the model and the sound are step 1's
  await expect(pg(page).locator('[data-cw-vtool]')).toHaveCount(0);
  await toStep1(page);
  // an old campaign = the settings' provider (Magnific's API); the menu = the three tools shown (decision 65), the linked ones «مربوط»
  const card = pg(page).locator('[data-cw-vt1]');
  await expect(card).toHaveAttribute('data-cw-vt1', 'magnific');
  const S = await toolStates(page, 'cw-md');
  expect(Object.keys(S).filter((k) => S[k])).toEqual(['space', 'magnific', 'higgsfield']);
  expect(await onTools(page, 'cw-md')).toEqual(['space', 'magnific', 'higgsfield']);
  await pickTool(page, 'cw-md', 'higgsfield');
  await expect(card).toHaveAttribute('data-cw-vt1', 'higgsfield');
  // phase F: the campaign's Seedance 2.5 (Magnific's id) read as Higgsfield's own Seedance 2.5 «من صورة»; the company, then its models
  await expect(card).toHaveAttribute('data-cw-vt-md', 'bytedance/seedance-2.5/image-to-video');
  await pg(page).locator('#cw-md-co').click(); await page.getByRole('option', { name: 'Kling', exact: true }).click();
  await expect(card).toHaveAttribute('data-cw-vt-md', 'kling-video/v3.0/pro/image-to-video'); // the company's first «من صورة»
  // 2026-12-23-ai-models-live.md decision 2: an option's name carries its price a second («Kling 3.0 ⁦$0.04⁩ للثانية») once read — the model by its name alone
  await pg(page).locator('#cw-md-video').click(); await page.getByRole('option', { name: /^Kling 3\.0(?: [^A-Za-z0-9(].*)?$/ }).click();
  await expect(card).toHaveAttribute('data-cw-vt-md', 'kling-video/v3.0/std/image-to-video');
  await expect(pg(page).locator('#cw-vt-voice')).toHaveCount(0); // Safwat 7 Dec: no sound choice here — the model's own by default
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, m.way, V1().model, V1().method, V1().way]; }).toEqual(['higgsfield', 'kling-video/v3.0/std/image-to-video', undefined, 'image', 'kling-video/v3.0/std/image-to-video', 'separate', 'image']);
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  // the review: the model's own sound, picked by default
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-voice-pick="native"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(pg(page).locator('[data-cw-voice-gen="V1"]')).toHaveCount(0);
  // phase ط1: no «طريقة التوليد» — each scene its own clip, said on its line
  await expect(pg(page).locator('[data-cw-method="V1"]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-method-note]')).toHaveAttribute('data-cw-method-note', 'higgsfield');
  // Higgsfield's own price with no question (phase F — «السعر بس من غير سؤال»): 2 clips × $0.25 over its monthly cap ($0.90 + $0.50 > $1)
  // = said with the month, nothing made
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-fail="credit_cap"]')).toContainText('اتصرف $0.90 من $1 والمقاطع محتاجة ≈ $0.50');
  await expect(page.locator('[data-cw-vt-quote]')).toHaveCount(0); // no cost popup for Higgsfield
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]);
  // «أداة تانية» (decision 10): the three tools only — Magnific's credits, its own price before «ولّد»
  await page.locator('[data-cw-vt-other]').click();
  const SP = await toolStates(page, 'cw-vtp'); expect([SP.veo, SP.fal, SP.runway, SP.kling]).toEqual([null, null, null, null]);
  await pickTool(page, 'cw-vtp', 'magnific');
  await page.locator('[data-cw-pick-go]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'magnific');
  expect(mock.mkt.calls.filter((c) => c.action === 'video_clip')).toEqual([]); // nothing made before «ولّد»
  await page.locator('[data-cw-vt-go]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => j.scene)).toEqual([0, 1]);
  await expect.poll(() => saved().w.media.video.tool).toBe('magnific');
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
  const clipsOf = () => mock.mkt.videoJobs.filter((j) => j.kind === 'clip');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  // 2026-12-23-ai-models-live.md decision 2: no popup for Higgsfield («السعر بس من غير سؤال») — its exact price in the head before «ولّد»
  await expect(pg(page).locator('[data-cw-vcost="V1"]')).toContainText('$0.50 من Higgsfield (بالظبط)');
  expect(clipsOf()).toEqual([]); // asked for its price only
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

test('2026-12-23-ai-models-live.md decisions 1 and 2: the video models\' menu — each model\'s price a second from its platform under its name, «جديد» on one first seen this week (Higgsfield\'s catalog of today on the page)', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000002f';
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state: hfState(C, 'kling3_0') }], mktObjects: hfObjects(C),
    mktVideoTools: { linked: ['magnific', 'higgsfield'], news: { higgsfield: ['kling-video/v3.0/std/image-to-video'] } } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await toStep1(page);
  const read = async () => { let L = []; const menu = page.locator('.menu[role=listbox]').last();
    await expect(async () => { if (!(await menu.isVisible())) await page.locator('#cw-md-video').click({ timeout: 1000 }); await expect(menu).toBeVisible({ timeout: 1000 });
      L = await menu.locator('[role=option]').evaluateAll((l) => l.map((x) => ({ name: ((x.querySelector('.opt-label') || x).textContent || '').trim(), hint: ((x.querySelector('.opt-hint') || {}).textContent || '').trim(), locked: x.hasAttribute('data-opt-locked') }))); expect(L.length).toBeGreaterThan(0); }).toPass({ timeout: 10000 });
    await page.keyboard.press('Escape'); return L; };
  await expect.poll(async () => (await read()).filter((m) => /— جديد/.test(m.name)).map((m) => m.hint), { timeout: 15000 }).toEqual(['\u2066$0.04\u2069 للثانية']); // the one first seen this week, its price a second
  expect((await read()).filter((m) => !m.locked && !/— جديد/.test(m.name)).every((m) => m.hint === '\u2066$0.04\u2069 للثانية')).toBe(true); // every model priced (27 Dec: the ones locked for the type say why instead)
  expect(mock.priceCalls.map((c) => [c.kind, c.tool])).toEqual(expect.arrayContaining([['video', 'higgsfield']]));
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
  expect((await toolStates(page, 'cw-md')).higgsfield.hint).toBe('مربوط'); // decision 62: the state only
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
  expect(await set.locator('[data-cw-grp] .cw-grp-t').allTextContents()).toEqual(['نوع الفيديو والأداة', 'العدد والمقاس', 'الملفات والمراجع', 'التعليمات']); // phase ي1: the type and the tool first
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
    // decision 60 (Safwat 6 Dec — «الفيلد بتاع العدد عرض اوي اوي - ف قصره و زود عرض اللي جامبه»): the count box at its own width, the
    // menus beside it wider
    if (cols > 1) { const b = await boxes(counts); expect(b[0].w, w + ': the count narrow').toBeLessThanOrEqual(152); expect(b[1].w, w + ': the menu beside it wider').toBeGreaterThan(b[0].w * 1.5); }
    // the type's row above the tool's (decision 61: no words under the menus)
    const md = await boxes(['#cw-md-video']); const way = await boxes(['#cw-md-type']); const cnt = await boxes(['#cw-dur']);
    expect(way[0].top + way[0].h).toBeLessThan(md[0].top); expect(md[0].top + md[0].h).toBeLessThan(cnt[0].top); // phase ي1: the tool's row above the counts'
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
  await expect(set.locator('.cw-notes')).toHaveCount(0); // decision 61 (Safwat 6 Dec — «تفاصيل كتير ملهاش لازمة»)
  // decision 60 «ف كل الفلوهات»: the posts' and the carousels' counts the same — the counts narrow, the size menu the rest
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [tab, row] of [['بوستات', ['#cw-n-post', '#cw-sz-post']], ['كاروسيل', ['#cw-n-carousel', '#cw-sz-carousel', '#cw-slides']]]) {
    await pg(page).locator('[role=tab]', { hasText: tab }).click();
    const b = await page.evaluate((list) => list.map((s) => { const el = document.querySelector('#pg-marketing ' + s).closest('.counter, .field') || document.querySelector('#pg-marketing ' + s); const r = el.getBoundingClientRect(); return { top: Math.round(r.top), w: Math.round(r.width) }; }), row);
    expect(new Set(b.map((x) => x.top)).size, tab + ': one line').toBe(1);
    expect(b[0].w, tab + ': the count narrow').toBeLessThanOrEqual(152); expect(b[1].w, tab + ': the size wider').toBeGreaterThan(b[0].w * 1.5);
    if (b[2]) expect(b[2].w, tab + ': its slides a count too').toBeLessThanOrEqual(152);
  }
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
  await start(page, { mktVideoTools: { linked: ['higgsfield'], paused: { magnific: later } } });
  mock.magnific.linked = true; // the bar's own read of the account — the same account as the tools' list
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await toVideoOnly(page);
  // phase ط1 (decision 65): the three tools only, in Safwat's order; decision 62: the state only beside the name
  const S = await toolStates(page, 'cw-md');
  expect(Object.fromEntries(Object.entries(S).filter(([, x]) => x).map(([k, x]) => [k, x.locked]))).toEqual({ space: true, magnific: true, higgsfield: false });
  const menu0 = await toolMenu(page, 'cw-md');
  expect((await menu0.locator('[role=option] .opt-label').allTextContents()).map((x) => x.trim())).toEqual(['Higgsfield', 'Magnific (بكريدت الحساب)', 'Magnific (الـ Space — من غير كريدت)']); // the usable first, then Safwat's order
  await page.keyboard.press('Escape');
  expect([S.higgsfield.hint, S.space.hint, S.magnific.hint, S.veo, S.runway]).toEqual(['مربوط', 'موقوف مؤقتًا', 'موقوف مؤقتًا', null, null]);
  const menu = await toolMenu(page, 'cw-md'); // a locked one is never picked
  await menu.locator('[role=option][aria-disabled=true]').filter({ has: page.locator('.opt-label').getByText('Magnific (بكريدت الحساب)', { exact: true }) }).click({ force: true });
  await page.keyboard.press('Escape');
  await expect(pg(page).locator('#cw-md-tool .val')).not.toHaveText('Magnific (بكريدت الحساب)');
  await expect(pg(page).locator('[data-cw-media="video"] .cw-notes')).toHaveCount(0); // decision 61: no lines under the menus
  await pickTool(page, 'cw-md', 'higgsfield');
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveAttribute('data-cw-vt1', 'higgsfield');
  // the build step: no tool card (phase ط1 — decision 68), no helpers' card (decision 61); decision 63: no Magnific bar on Higgsfield
  await pg(page).locator('#cw-idea').fill('ريل لمخدة بوهيمي');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect(pg(page).locator('[data-cw-vtool]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-helpers]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-magnific]')).toHaveCount(0);
});
test('video tools (phase ز): a teammate (not the admin) sees the tools not linked locked and that the admin links them — no way to the settings', async ({ page }) => {
  await start(page, { mktVideoTools: { linked: ['magnific'] } });
  await openMarketing(page, 'ops.dev@ibtekr.local');
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('[role=tab]', { hasText: 'فيديو' }).click();
  const S = await toolStates(page, 'cw-md');
  expect([S.higgsfield.locked, S.higgsfield.hint]).toEqual([true, 'مش مربوط']);
  await expect(pg(page).locator('[data-cw-media="video"] .cw-notes')).toHaveCount(0);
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
  state.w.media.video.frame = { tool: 'magnific', model: 'imagen-nano-banana-2-1' }; // Safwat 27 Dec: the frames' model picked (another tool = its popup first)
  return { mktCampaigns: [{ id: H1C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktVideoTools: { linked: ['magnific', 'higgsfield'], live: LIVE_MG }, mktImageTools: { linked: ['magnific', 'higgsfield'] } };
}
test('video tools (phase ط1): «نوع الفيديو» — the types, the models of the type only, Magnific\'s live list; «مشاهد متصلة»: a scene\'s end = the next one\'s start; «زاوية الكاميرا» with «اختيار تلقائي»; the steps bar stays on top; Magnific\'s own price before «ولّد»', async ({ page }) => {
  const C = H1C;
  await start(page, h1Campaign());
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect(pg(page).locator('[data-cw-vtool]')).toHaveCount(0); // decision 68: no tool card in «البناء»
  // step 1: the types — an old campaign on «صورة بداية + صورة نهاية» = «مشاهد متصلة»; the three open (phase ط2)
  await toStep1(page);
  await expect(pg(page).locator('[data-cw-vt-fields]')).toHaveAttribute('data-cw-type', 'chain');
  await pg(page).locator('#cw-md-type').click(); const tm = page.locator('.menu[role=listbox]').last(); await expect(tm).toBeVisible();
  expect((await tm.locator('[role=option]').evaluateAll((l) => l.map((x) => ((x.querySelector('.opt-label') || x).textContent || '').trim())))).toEqual(['مشاهد متصلة', 'مشاهد منفصلة', 'فيديو كامل']); // the name only (Safwat 7 Dec — no words under it)
  await expect(tm.locator('[role=option][aria-disabled=true]')).toHaveCount(0); // «فيديو كامل» open from ط2 (decision 69)
  await page.keyboard.press('Escape'); await expect(tm).toHaveCount(0);
  // the models: the type's only — Magnific's live list (a model only the live list has), each one making a start + end frame
  await pg(page).locator('#cw-md-video').click(); const mm = page.locator('.menu[role=listbox]').last(); await expect(mm).toBeVisible();
  // Safwat 27 Dec: every model shows — the type's first and open, the rest locked with what they make
  const names = await mm.locator('[role=option]:not([data-opt-locked])').evaluateAll((l) => l.map((x) => ((x.querySelector('.opt-label') || x).textContent || '').trim()));
  const lockedN = await mm.locator('[role=option][data-opt-locked]').count();
  await page.keyboard.press('Escape'); await expect(mm).toHaveCount(0);
  const want = await page.evaluate(() => window.IBVideoTools.modelsFor('magnific', 'firstlast').map((m) => m.name + (window.IBVideoTools.audio('magnific', m.id) ? '' : ' (من غير صوت)'))); // Safwat 7 Dec: a silent model says so
  expect(names).toEqual(want); expect(want.length).toBeGreaterThan(1);
  expect(lockedN).toBe(await page.evaluate(() => window.IBVideoTools.menuFor('magnific', 'firstlast').filter((e) => e.why).length)); expect(lockedN).toBeGreaterThan(0); // the others shown locked
  // «مدة المشهد» = the model's seconds
  await pg(page).locator('#cw-dur').click(); const dm = page.locator('.menu[role=listbox]').last(); await expect(dm).toBeVisible();
  const durs = (await dm.locator('[role=option]').allTextContents()).map((x) => parseInt(x, 10));
  await page.keyboard.press('Escape');
  expect(durs).toEqual(await page.evaluate(() => window.IBVideoTools.durations('magnific', 'bytedance-seedance-pro-2.5')));
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  // «المشاهد (N)» (phase ي1 — not the count control's words again) and «زاوية الكاميرا» with «اختيار تلقائي» first
  await expect(pg(page).locator('[data-cw-piece="V1"] .cw-sub h3')).toHaveText('المشاهد (2)');
  await pg(page).locator('#b-V1-cam0').click(); const cm = page.locator('.menu[role=listbox]').last(); await expect(cm).toBeVisible();
  expect((await cm.locator('[role=option]').evaluateAll((l) => l.map((x) => ((x.querySelector('.opt-label') || x).textContent || '').trim())))[0]).toBe('اختيار تلقائي');
  await cm.getByRole('option', { name: 'اختيار تلقائي', exact: true }).click();
  await expect.poll(() => V1().scenes[0].cam).toBe('تلقائي');
  // «مشاهد متصلة»: scene 1 its two frames; its end made from its start; that end is scene 2's start
  const sc0 = pg(page).locator('[data-cw-scene="V1-0"]'); const sc1 = pg(page).locator('[data-cw-scene="V1-1"]');
  await expect(sc0).toHaveAttribute('data-cw-scene-way', 'firstlast');
  await expect(sc0.locator('[data-cw-frames="V1-0"] .cw-pv')).toHaveCount(2);
  await expect(sc1.locator('[data-cw-chain-start="V1-1"]')).toBeVisible();
  await expect(sc1.locator('[data-cw-frames="V1-1"]')).toContainText('صورة البداية = نهاية المشهد 1');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 1 محتاج صورته الأول');
  await sc0.locator('[data-cw-scene-gen="V1-0"]').click();
  await expect(modal(page, 'توليد صورة البداية').locator('[data-cw-it-quote]')).toHaveAttribute('data-cw-it-quote', 'magnific'); // Safwat 7 Dec: the frame on the video's own tool (its images), never the image API
  await modal(page, 'توليد صورة البداية').getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[0].img || '').toContain('/gen-V1-s1-');
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').at(-1).tool).toBe('magnific');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 1 محتاج صورة نهايته');
  await sc0.locator('[data-cw-end-gen="V1-0"]').click(); await modal(page, 'توليد صورة النهاية').getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[0].end || '').toContain('/end-V1-s1-');
  await expect.poll(() => V1().scenes[1].img).toBe(V1().scenes[0].end); // the next scene's start
  await expect(sc1.locator('[data-cw-frames="V1-1"] img')).toHaveCount(1);
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('المشهد 2 محتاج صورة نهايته');
  // the last scene's end uploaded — the video is ready
  await sc1.locator('#cw-up-V1-1-end').setInputFiles({ name: 'end.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
  await expect.poll(() => V1().scenes[1].end || '').not.toBe('');
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  // phase ي1: scene 2's start has no button of its own — it is scene 1's end, made or uploaded there; each frame named under it
  await expect(sc1.locator('#cw-up-V1-1, [data-cw-scene-gen="V1-1"]')).toHaveCount(0);
  await expect(sc1.locator('[data-cw-chain-start="V1-1"]')).toContainText('بدايته هي نهاية المشهد 1');
  await expect(sc0.locator('.cw-fr > small')).toHaveText(['البداية', 'النهاية (بداية المشهد 2)']);
  // Safwat 7 Dec: the two frames one under the other (the start on top); the frames' buttons one block, make | upload the same width
  const [f0, f1] = [await sc0.locator('.cw-fr').nth(0).boundingBox(), await sc0.locator('.cw-fr').nth(1).boundingBox()];
  expect(f1.y).toBeGreaterThan(f0.y + f0.height - 2); expect(Math.abs(f0.x - f1.x)).toBeLessThan(2);
  const acts = sc0.locator('[data-cw-scene-acts="V1-0"] > .acts-inline').first();
  const [g, u] = [await acts.locator('.btn').first().boundingBox(), await acts.locator('label.btn').boundingBox()];
  expect(Math.abs(g.width - u.width)).toBeLessThan(2); expect(Math.abs(g.y - u.y)).toBeLessThan(2);
  // a scene's «تعديل» under its frames — not on a linked scene (its start is the one before's end, edited there)
  await expect(sc0.locator('[data-cw-scene-edit="V1-0"]')).toBeVisible(); await expect(sc1.locator('[data-cw-scene-edit]')).toHaveCount(0);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').map((c) => [c.slide, !!c.end])).toEqual([[0, false], [0, true]]);
  // the steps bar stays under the top bar while the page scrolls (decision 68)
  await page.evaluate(() => window.scrollTo(0, 900));
  await expect.poll(() => pg(page).locator('.wstepper').evaluate((el) => Math.round(el.getBoundingClientRect().top))).toBeLessThan(80);
  await page.evaluate(() => window.scrollTo(0, 0));
  // the review: no «طريقة التوليد»; Magnific's own price before «ولّد» (the mock's 5 credits a second: 2 × 5 s × 5), then a clip a scene
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-method="V1"]')).toHaveCount(0);
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote="magnific"]');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '50');
  await expect(modal(page, 'قبل التوليد')).toContainText('الرقم من Magnific نفسه');
  await page.locator('[data-cw-vt-go]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.way])).toEqual([[0, 'firstlast'], [1, 'firstlast']]);
});

// phase ح on a phone (mobile.css §48): a scene's start and end frames side by side — the start first (on the right), not two tall frames
// stacked; their buttons each a touch target
test('video tools (phase ح; Safwat 7 Dec): on a phone a scene\'s start and end frames one under the other, the start on top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, h1Campaign());
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const frames = pg(page).locator('[data-cw-frames="V1-0"] .cw-pv');
  await expect(frames).toHaveCount(2);
  // the wizard reads its video tools as it opens and draws itself again when they come (decision 32) — the frames can be drawn anew under
  // the scroll, so it is tried again on the frames as they are then
  await expect(async () => { await frames.first().scrollIntoViewIfNeeded({ timeout: 2000 }); }).toPass({ timeout: 15000 });
  await expect.poll(async () => { const [a, b] = [await frames.nth(0).boundingBox(), await frames.nth(1).boundingBox()]; return !!(a && b) && b.y > a.y + a.height - 2 && Math.abs(a.x - b.x) < 2 && a.width <= 182; }).toBe(true);
  for (const b of await pg(page).locator('[data-cw-scene="V1-0"] .btn').all()) { const r = await b.boundingBox(); if (r) expect(r.height, await b.innerText()).toBeGreaterThanOrEqual(36); }
});

// phase ط2 (Safwat 6 Dec — decisions 69–72): «فيديو كامل» — the product photos and a reference video (read by AI into words), the storyboard
// (a card a shot: its words, its camera with «اختيار تلقائي», its frame made or uploaded), its approval (asked again after any change),
// then the review: one clip from the frames and the product photos (its price first), no cut — «خلّص الفيديو» puts the sound over it
const H2C = 'c0000000-0000-4000-8000-0000000000a4';
function h2Campaign() {
  const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل الكنبة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'bytedance-seedance-pro-2.5', notes: '', use: [], ref: [], tool: 'magnific', type: 'full', way: 'refimg' }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'bytedance-seedance-pro-2.5', way: 'refimg', dur: 10, res: '1080p', sceneCount: 3, method: 'full', idea: 'الكنبة في الصالة', caption: 'كابشن', ref: [], use: [], gen: 0, approved: false, assembled: false, video: null,
      music: { src: 'none', type: 'سينمائي', file: '' }, voice: { mode: 'none', voice: 'm-eg-1', text: '', file: '' }, scenes: [] }], sched: {}, rtab: 'video' };
  state.w.media.video.frame = { tool: 'magnific', model: 'imagen-nano-banana-2-1' }; // Safwat 27 Dec: the frames' model picked (else its popup first)
  return { mktCampaigns: [{ id: H2C, name: 'ريل الكنبة', goal: 'منتج جديد', step: 2, state }], mktVideoTools: { linked: ['magnific', 'higgsfield'], live: LIVE_MG }, mktImageTools: { linked: ['magnific', 'higgsfield'] } };
}
test('phase ط2: «فيديو كامل» — the reference video read into words, the storyboard by AI, its frames, the approval asked again after a change, then one clip (scene null) and «خلّص الفيديو» with no cut', async ({ page }) => {
  await start(page, h2Campaign());
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H2C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H2C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-piece="V1"]');
  await expect(card).toHaveClass(/cw-full/);
  await expect(card.locator('[data-cw-shot]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('«اعمل الستوري بورد» الأول');
  // the reference video: uploaded, then read by AI into words (free) — the words editable
  await card.locator('#cw-fsrc-V1').setInputFiles({ name: 'ref.mp4', mimeType: 'video/mp4', buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]) });
  await expect.poll(() => (V1().src || {}).path || '').toMatch(/\/src-.+\.mp4$/);
  await card.locator('[data-cw-read="V1"]').click();
  await expect(card.locator('#b-V1-reftx')).toHaveValue(/لقطتين/);
  await expect.poll(() => V1().refText || '').toMatch(/لقطتين/);
  expect(mock.mkt.reads).toBe(1);
  // the storyboard by AI (the instructions popup first): a card a shot, no clip seconds of their own
  await card.locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(card.locator('[data-cw-shot]')).toHaveCount(3);
  await expect(card.locator('.cw-sub h3')).toHaveText('الستوري بورد — 3 لقطات');
  await expect(card.locator('[data-cw-board]')).toHaveAttribute('data-cw-board', 'V1:frames');
  await expect(card.locator('[data-cw-board-ok="V1"]')).toBeDisabled();
  // «زاوية الكاميرا» with «اختيار تلقائي» first
  await card.locator('#b-V1-cam0').click(); const cm = page.locator('.menu[role=listbox]').last(); await expect(cm).toBeVisible();
  await cm.getByRole('option', { name: 'اختيار تلقائي', exact: true }).click();
  await expect.poll(() => V1().scenes[0].cam).toBe('تلقائي');
  // the frames: one uploaded, the rest made together
  await card.locator('#cw-up-V1-0').setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
  await expect.poll(() => V1().scenes[0].img || '').not.toBe('');
  await card.locator('[data-cw-scenes-all="V1"]').click();
  await modal(page, 'ولّد صور الستوري بورد كلها').getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes.every((x) => x.img)).toBe(true);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').map((c) => c.slide)).toEqual([1, 2]);
  // the approval: then a change to a shot asks for it again
  await expect(card.locator('[data-cw-board]')).toHaveAttribute('data-cw-board', 'V1:wait');
  await card.locator('[data-cw-board-ok="V1"]').click();
  await expect.poll(() => (V1().board || {}).ok).toBe(true);
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  await card.locator('#b-V1-tx1').fill('خصم 20%');
  await expect.poll(() => (V1().board || {}).ok).toBe(false);
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('وافق على الستوري بورد');
  await page.keyboard.type('!'); await expect(card.locator('#b-V1-tx1')).toHaveValue('خصم 20%!'); // the box kept its focus and caret after the page was drawn again
  await expect.poll(() => V1().scenes[1].text).toBe('خصم 20%!');
  await card.locator('[data-cw-board-ok="V1"]').click();
  await expect.poll(() => (V1().board || {}).ok).toBe(true);
  // Safwat 7 Dec («فين اوبشن زر التعديل و علامة الكومنت هنا زي الصور»): a shot's «تعديل» — comments on its image, saved (the mark with
  // their number under it), then «ولّد بالتعديل» = an edit of that shot; the storyboard asked for again
  await card.locator('[data-cw-scene-edit="V1-0"]').click();
  const ed = modal(page, 'تعديل على الصورة — اللقطة 1'); await expect(ed.locator('#cw-e-t')).toHaveCount(0);
  await ed.locator('[data-pin-stage]').click({ position: { x: 30, y: 40 } }); await ed.locator('#pin-t-0').fill('خلي الإضاءة أدفى');
  await ed.getByRole('button', { name: 'احفظ بس' }).click();
  await expect(card.locator('[data-cw-pinmark="V1-0"]')).toContainText('1');
  await expect.poll(() => (V1().scenes[0].pins || []).length).toBe(1);
  const img0 = V1().scenes[0].img;
  await card.locator('[data-cw-scene-edit="V1-0"]').click(); await modal(page, 'تعديل على الصورة — اللقطة 1').locator('[data-cw-regen]').click();
  await modal(page, 'تعديل اللقطة 1').getByRole('button', { name: /ولّد/ }).click(); // its price first (75 credits — the image API)
  await expect.poll(() => mock.mkt.calls.filter((c) => c.action === 'campaign_edit').map((c) => [c.piece, c.slide, c.pins])).toEqual([['V1', 0, 1]]);
  await expect.poll(() => V1().scenes[0].img).not.toBe(img0);
  await expect.poll(() => [(V1().board || {}).ok, (V1().scenes[0].pins || []).length]).toEqual([false, 0]);
  await expect(card.locator('[data-cw-pinmark="V1-0"]')).toHaveCount(0);
  await card.locator('[data-cw-board-ok="V1"]').click();
  await expect.poll(() => (V1().board || {}).ok).toBe(true);
  // the review: one clip — its price first, then scene null; no cut: «خلّص الفيديو» = the clip is the video
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-method-note]')).toContainText('فيديو واحد بيتولد مرة واحدة');
  await expect(pg(page).locator('[data-cw-clips="V1"]')).toHaveText(/توليد الفيديو/);
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-quote="magnific"] [data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '50'); // 10 s × 5 (the mock's price)
  await page.locator('[data-cw-vt-go]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').map((j) => [j.scene, j.data.method])).toEqual([[null, 'full']]);
  await waitStep(page, '2');
  await expect(pg(page).locator('[data-cw-assemble="V1"]')).toHaveText(/خلّص الفيديو/);
  await pg(page).locator('[data-cw-assemble="V1"]').click();
  await waitStep(page, '3');
  expect(mock.mkt.videoJobs.filter((j) => j.kind === 'assemble')).toEqual([]); // no cut
  await expect.poll(() => V1().video || '').not.toBe('');
});

// phase ط3 (Safwat 6 Dec — decisions 73–77): «وضع الاختبار» — the admin's card in «الربط بالمنصات»; while on, a campaign's «خليها اختبار»;
// a test campaign says so on top and in «آخر الشغل», its prices say «اختبار — مفيش صرف» (no wallet popup), and its publish step is
// downloads only (the server refuses its schedule too); taken back while nothing was made in it
test('phase ط3 / ي1: «وضع الاختبار» a switch on the campaign — on: its bar, «اختبار» on its costs, its publish locked; off at any time: what the test made taken out, a real campaign again', async ({ page }) => {
  const c = h1Campaign(); const st = c.mktCampaigns[0].state;
  Object.assign(st.w.media.video, { type: 'apart', way: 'image' }); Object.assign(st.pieces[0], { way: 'image' }); st.pieces[0].scenes.forEach((s) => { s.img = H1C + '/gen-V1-s' + s.n + '-a.png'; });
  await start(page, { ...c, mktTestMode: true });
  const V1 = () => mock.mkt.campaigns.find((x) => x.id === H1C).state;
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const sw = pg(page).locator('#cw-test-sw');
  await expect(pg(page).locator('[data-cw-test="off"]')).toBeVisible();
  await expect(sw).toHaveAttribute('role', 'switch'); await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'شغّل الاختبار' }).click();
  await expect(pg(page).locator('[data-cw-test="on"]')).toBeVisible(); await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => V1().test).toBe(true);
  expect(mock.mkt.testCalls).toEqual(['on']);
  await expect(pg(page).locator('[data-cw-cost="V1"]')).toContainText('اختبار');
  // its costs: the video's price says nothing is spent
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect(page.locator('[data-cw-vt-test]')).toBeVisible();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'إلغاء' }).click();
  // the publish step: downloads only, «تأكيد النشر» locked with its reason
  await page.evaluate(() => { location.hash = 'marketing-campaign-4'; });
  await expect(pg(page).locator('[data-cw-pub-test]')).toBeVisible();
  await expect(pg(page).locator('.cp-next')).toBeDisabled();
  await expect(pg(page).locator('[data-cw-zip="all"]')).toBeEnabled();
  // «آخر الشغل»: the badge
  await page.evaluate(() => { location.hash = 'marketing-create'; });
  await expect(pg(page).locator('[data-mk-test="' + H1C + '"]')).toBeVisible();
  // the server made something in it (used): off still at any time — the files the test made taken out, the texts kept
  const cam = mock.mkt.campaigns.find((x) => x.id === H1C); cam.test_used = true;
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'اقفل الاختبار' }).click();
  await expect(pg(page).locator('[data-cw-test="off"]')).toBeVisible();
  await expect(toast(page)).toContainText('اتشال 2 ملف');
  await expect.poll(() => V1().test).toBe(false);
  expect(V1().pieces[0].scenes.map((s) => s.img)).toEqual([null, null]);
  expect(V1().pieces[0].scenes[0].idea).toBe('مخدة على كنبة في الشمس');
  await page.evaluate(() => { location.hash = 'marketing-campaign-2'; });
  await expect(pg(page).locator('[data-cw-cost="V1"]')).toContainText('هيصرف'); await expect(pg(page).locator('[data-cw-cost="V1"]')).not.toContainText('اختبار');
  expect(mock.mkt.testCalls).toEqual(['on', 'off']);
});

// phase ي1 (0231): on over a campaign with posts in the plan — those posts paused (the switch says so first)
test('phase ي1: the test turned on over posts in the plan pauses them', async ({ page }) => {
  const c = h1Campaign();
  await start(page, { ...c, mktTestMode: true, mktPosts: [{ campaign_id: H1C, piece: 'V1', kind: 'ريل', name: 'ريل', platform: 'فيسبوك', day: '2099-01-01', time: '19:00', status: 'مجدول', images: [] }] });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await pg(page).locator('#cw-test-sw').click();
  await expect(page.locator('.modal[role=dialog]')).toContainText('هتتوقف');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'شغّل الاختبار' }).click();
  await expect(toast(page)).toContainText('اتوقف 1 بوست');
  expect(mock.mkt.posts.find((x) => x.campaign_id === H1C).status).toBe('متوقف');
});

test('phase ط3: the admin\'s card «وضع الاختبار» in «الربط بالمنصات › الذكاء الاصطناعي و API» saves the settings row «test»', async ({ page }) => {
  await start(page, {});
  await openMarketing(page);
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: 'الذكاء الاصطناعي' }).click();
  const card = page.locator('#pg-settings [data-integ="test-mode"]');
  await expect(card).toHaveAttribute('data-test-mode', 'off');
  await card.locator('[data-test-mode-flip="on"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'شغّله' }).click();
  await expect.poll(() => { const r = (mock.settings || []).find((x) => x.section === 'test'); return r && r.data && r.data.on; }).toBe(true);
  await expect(page.locator('#pg-settings [data-integ="test-mode"]')).toHaveAttribute('data-test-mode', 'on');
});

// Safwat 7 Dec: «ارفع صورة» on a big screen moved the whole page up (the label focused its hidden file input and <html> — which never
// scrolls — scrolled to it); «زاوية الكاميرا» showed no choice taken (saved, never drawn again)
test('Safwat 7 Dec: «ارفع صورة» leaves the page where it is; «زاوية الكاميرا» shows the choice', async ({ page }) => {
  await page.setViewportSize({ width: 1869, height: 1037 });
  await start(page, h2Campaign());
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H2C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H2C + '"]').click();
  const card = pg(page).locator('[data-cw-piece="V1"]');
  await card.locator('[data-cw-plan="V1"]').click(); await page.locator('[data-ai-go]').click();
  await expect(card.locator('[data-cw-shot]')).toHaveCount(3);
  await card.locator('#b-V1-cam1').click(); await page.locator('.menu[role=listbox]').last().getByRole('option', { name: 'زوم بطيء', exact: true }).click();
  await expect(card.locator('#b-V1-cam1')).toContainText('زوم بطيء');
  await expect.poll(() => V1().scenes[1].cam).toBe('زوم بطيء');
  const lab = page.locator('label[for="cw-up-V1-2"]'); await lab.scrollIntoViewIfNeeded();
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), lab.click()]);
  expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  await fc.setFiles({ name: 'shot.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]) });
  await expect.poll(() => V1().scenes[2].img || '').not.toBe('');
  expect(await page.evaluate(() => document.documentElement.scrollTop)).toBe(0);
  await expect(page.locator('.topbar')).toBeInViewport();
});

// Safwat 7 Dec: «وضع الاختبار» turned on in the settings while «التسويق» was open — the campaign's switch never showed (asked once a session)
test('Safwat 7 Dec: the test switch shows on a campaign opened after the admin turned «وضع الاختبار» on', async ({ page }) => {
  await start(page);
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await expect(pg(page).locator('.wstepper')).toBeVisible();
  await expect(pg(page).locator('[data-cw-test]')).toHaveCount(0);
  mock.mkt.testMode = true; // the admin's card in the settings (another tab or this one)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('ib:test-mode', { detail: { on: true } })));
  await expect(pg(page).locator('[data-cw-test="off"]')).toBeVisible();
  await expect(pg(page).locator('#cw-test-sw')).toBeEnabled();
});

// Safwat 7 Dec (his pick — a clash looked for, no AI): «زاوية الكاميرا» picked by hand while the description names another = said under
// the field, gone on «اختيار تلقائي»; «عدّل الوصف بالـ AI» rewrites the description with the camera asked for (the instructions first)
test('Safwat 7 Dec: a hand-picked camera against the scene\'s description is said, and «عدّل الوصف بالـ AI» rewrites it', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000b';
  const state = { w: { goal: 'منتج جديد', idea: 'ريل', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'kling-2.5', notes: '', use: [], ref: [] }, post: { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] }, carousel: { count: 0, slides: 4, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] } }, extra: { count: 0, model: 'seedream-5-pro', notes: '', use: [], ref: [] } },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'kling-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: '', ref: [], use: [], gen: 0, approved: false, assembled: false, video: null, music: { src: 'none', type: '', file: '' }, voice: { mode: 'none', text: '', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'المخدة على الكنبة والكاميرا بتعمل زوم بطيء', text: '', cam: 'تلقائي', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'تلقائي', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل', goal: 'منتج جديد', step: 2, state }] });
  const S0 = () => mock.mkt.campaigns.find((c) => c.id === C).state.pieces[0].scenes[0];
  mock.mkt.aiAnswer = (req) => ({ text: 'المخدة على الكنبة ولقطة من فوق' });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  const warn = pg(page).locator('[data-cw-camwarn="V1-0"]');
  await expect(warn).toBeHidden(); // «اختيار تلقائي»: the description decides
  await pg(page).locator('#b-V1-cam0').click(); await page.locator('.menu[role=listbox]').last().getByRole('option', { name: 'من فوق', exact: true }).click();
  await expect(warn).toBeVisible(); await expect(warn).toContainText('«زوم»'); await expect(warn).toContainText('«من فوق»');
  await pg(page).locator('[data-cw-camfix="V1-0"]').click(); await page.locator('[data-ai-go]').click();
  await expect.poll(() => S0().idea).toBe('المخدة على الكنبة ولقطة من فوق');
  const call = mock.mkt.calls.filter((c) => c.task === 'rewrite').pop();
  expect([call.kind, call.piece, call.slide]).toEqual(['idea', 'V1', 0]); expect(call.notes).toContain('«من فوق»');
  await expect(warn).toBeHidden();
  // typing a clash back says it at once
  await pg(page).locator('#b-V1-sc0').fill('المخدة والكاميرا بتلف حوالين الكنبة');
  await expect(warn).toBeVisible(); await expect(warn).toContainText('«من فوق»');
});

// Safwat 7 Dec («انا مختار هيكسفيلد ليه كاتبلي سطر ماجنفيك … ليه بتولد من ماجنفيك»): a video on Higgsfield makes its scenes' frames on
// Higgsfield's images — the price from Higgsfield before «ولّد», no «Magnific API» line, the frame made there
test('Safwat 7 Dec: a video on Higgsfield — its scene frames priced and made on Higgsfield\'s images, never the old Magnific API', async ({ page }) => {
  const o = h1Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart';
  o.mktCampaigns[0].state.pieces[0].way = 'image'; o.mktImageTools = { linked: ['magnific', 'higgsfield'], usd: { higgsfield: 0.04 } };
  await start(page, o);
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H1C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const gen = pg(page).locator('[data-cw-scene-gen="V1-0"]'); await expect(gen).toBeVisible();
  await expect(gen).not.toContainText('كريديت');
  await expect(pg(page).locator('[data-cw-balance]')).toHaveCount(0); // no image-API wallet for a video on a tool
  // Safwat 27 Dec («الموديل ده انا مخترتوش» · «يسألني الأول»): no frames' model picked = its popup first — every model of Higgsfield, the
  // ones taking no reference locked; nothing asked of the server until he picks
  await expect(pg(page).locator('[data-cw-frame-model]')).toContainText('لسه ماتختارش');
  await expect(async () => { await gen.click({ timeout: 2000 }); await expect(page.locator('[data-cw-frame-pop]')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 15000 });
  expect(mock.mkt.imgQuotes.length).toBe(0);
  await page.locator('#cw-frame-model').click(); const fm = page.locator('.menu[role=listbox]').last(); await expect(fm).toBeVisible();
  expect(await fm.locator('[role=option]').count()).toBe(await page.evaluate(() => window.IBImageTools.modelsOf('higgsfield').length));
  await expect(fm.locator('[role=option][data-opt-locked]').first()).toContainText('مابياخدش صور مرجعية');
  await fm.getByRole('option', { name: 'Marketing Studio Image 2.0', exact: false }).first().click();
  await page.locator('[data-cw-frame-ok]').click();
  await expect.poll(() => (mock.mkt.campaigns.find((c) => c.id === H1C).state.w.media.video.frame || {}).model).toBe('marketing-studio/image');
  await expect(page.locator('[data-cw-it-quote]')).toBeVisible();
  const m = page.locator('.modal').filter({ has: page.locator('[data-cw-it-quote]') });
  await expect(m.locator('[data-cw-it-quote]')).toHaveAttribute('data-cw-it-quote', 'higgsfield');
  await expect(m).not.toContainText('Magnific API');
  await m.getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[0].img || '').toContain('/gen-V1-s1-');
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').at(-1).tool).toBe('higgsfield');
});

// the R3 run (Safwat 14 Dec — «جربهم الاتنين على Higgsfield»): the scene count set to 2 after 3 scenes were planned, and «ولّد الكل» made
// the 3 old scenes' frames — scenes waiting for «وزّع المشاهد تاني» get no frame (their buttons wait, the build line says why, the review
// stays shut) and «ولّد الكل» plans them again first; a frame Higgsfield had not finished = «هات الصورة» on its own scene, passed over by
// «ولّد صور كل المشاهد», never asked twice
test('Safwat 14 Dec (the R3 run): scene frames on Higgsfield — one still on its way = «هات الصورة» on its scene, the others made, nothing asked twice; a changed scene count = no frames for the old scenes, «ولّد الكل» plans them again first', async ({ page }) => {
  const o = h1Campaign(); const st = o.mktCampaigns[0].state; const vm = st.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart';
  vm.frame = { tool: 'higgsfield', model: 'marketing-studio/image' }; // Safwat 27 Dec: the frames' model picked (else the popup asks first)
  st.pieces[0].way = 'image'; o.mktImageTools = { linked: ['magnific', 'higgsfield'], usd: { higgsfield: 0.04 } };
  // a post already made beside it («ولّد الكل» is there for two pieces or more)
  const P = H1C + '/gen-P1-r3.png'; st.w.media.post = { count: 1, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  st.pieces.push({ id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', model: 'seedream-5-pro', idea: 'المخدة', caption: 'كابشن', title: 'دفا', sub: '', badge: '', ref: [], use: [], img: P, gen: 1, approved: false });
  o.mktObjects = { [P]: { type: 'image/png' } };
  await start(page, o);
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H1C).state.pieces.find((x) => x.id === 'V1');
  const frames = (from) => mock.mkt.calls.filter((c) => c.action === 'campaign').slice(from).map((c) => c.slide);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const card = pg(page).locator('[data-cw-piece="V1"]');
  await expect(card.locator('[data-cw-scenes-all="V1"]')).toBeVisible();
  // the first frame still on its way, the second made
  mock.mkt.imgPendingWhen = (x) => x.piece === 'V1' && x.slide === 0;
  const from = mock.mkt.calls.filter((c) => c.action === 'campaign').length;
  await expect(async () => { await card.locator('[data-cw-scenes-all="V1"]').click({ timeout: 2000 }); await expect(page.locator('[data-cw-it-quote]')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 15000 });
  await page.locator('.modal').filter({ has: page.locator('[data-cw-it-quote]') }).getByRole('button', { name: /ولّد/ }).click();
  await expect.poll(() => V1().scenes[1].img || '').toContain('/gen-V1-s2-');
  expect(frames(from)).toEqual([0, 1]);
  await expect.poll(() => (V1().pend || {})['0'] || null).toBeTruthy();
  await expect(card.locator('[data-cw-scene="V1-0"] [data-cw-fetch="V1:0"]')).toBeVisible();
  await expect(card.locator('[data-cw-scene-gen="V1-0"]')).toHaveCount(0); // «هات الصورة» in its place — never a second one
  await expect(card.locator('[data-cw-scenes-all="V1"]')).toHaveCount(0); // nothing left to make
  mock.mkt.imgPendingWhen = null;
  await card.locator('[data-cw-fetch="V1:0"]').click();
  await expect.poll(() => V1().scenes[0].img || '').toContain('/gen-V1-s1-');
  expect(frames(from)).toEqual([0, 1]);
  // the count changed after the scenes were planned: no frame for the old scenes, the build line says why, the review shut
  await card.locator('[data-num="b-V1-n+"]').click();
  await expect(card.locator('[data-cw-replan]')).toBeVisible();
  await expect(card.locator('[data-cw-scene-gen="V1-0"]')).toBeDisabled();
  await expect(card.locator('[data-cw-scene-gen="V1-0"]')).toHaveAttribute('title', 'عدد المشاهد اتغيّر — «وزّع المشاهد تاني» الأول');
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('عدد المشاهد اتغيّر');
  await expect(pg(page).locator('.cp-next')).toBeDisabled();
  // «ولّد الكل» plans the scenes again first, then the new count's frames
  const plans = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.task === 'scenes').length; const p0 = plans();
  const from2 = mock.mkt.calls.filter((c) => c.action === 'campaign').length;
  await pg(page).locator('[data-cw-genall]').click();
  await page.locator('[data-ai-go]').click(); // the scenes are written on the way: the instructions first
  await expect(page.locator('[data-cw-genall-tool="higgsfield"]')).toContainText('3 صورة');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'ولّد الكل' }).click();
  await expect(toast(page)).toContainText('اتولدت كل القطع');
  expect(plans()).toBe(p0 + 1);
  expect(frames(from2)).toEqual([0, 1, 2]);
  await expect.poll(() => V1().scenes.length === 3 && V1().scenes.every((s) => /\/gen-V1-s\d-/.test(s.img || ''))).toBe(true);
  await expect(card.locator('[data-cw-replan]')).toHaveCount(0);
  await expect(pg(page).locator('.cp-next')).toBeEnabled();
});

test('Safwat 7 Dec («ميظهرش ف حاجة خاصة بهيكسفيلد»): a Magnific video says nothing of Higgsfield — its frame\'s price popup is Magnific\'s account, its review says the cut is on Magnific; a Higgsfield video\'s review says the system puts it together', async ({ page }) => {
  const o = h1Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'magnific'; vm.way = 'image'; vm.type = 'apart';
  vm.frame = { tool: 'magnific', model: 'imagen-nano-banana-2-1' }; // Safwat 27 Dec: the frames' model picked
  o.mktCampaigns[0].state.pieces[0].way = 'image'; o.mktImageTools = { linked: ['magnific', 'higgsfield'], usd: { higgsfield: 0.04 } };
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const gen = pg(page).locator('[data-cw-scene-gen="V1-0"]'); await expect(gen).toBeVisible();
  await expect(async () => { await gen.click({ timeout: 2000 }); await expect(page.locator('[data-cw-it-quote]')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 15000 });
  const m = page.locator('.modal').filter({ has: page.locator('[data-cw-it-quote]') });
  await expect(m.locator('[data-cw-it-quote]')).toHaveAttribute('data-cw-it-quote', 'magnific');
  await expect(m).not.toContainText('Higgsfield');
  await m.getByRole('button', { name: 'إلغاء' }).click().catch(() => {});
  // the review: where the cut is made, said by the tool
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const note = pg(page).locator('[data-cw-method-note]').first(); await expect(note).toBeVisible();
  await expect(note).toContainText('بيتجمعوا على Magnific'); await expect(note).not.toContainText('Higgsfield');
});

test('Safwat 7 Dec («متسخدمش ماجنفيك»): a Higgsfield video\'s review says the system puts its clips together — no Magnific in the line', async ({ page }) => {
  const o = h1Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart';
  o.mktCampaigns[0].state.pieces[0].way = 'image'; o.mktImageTools = { linked: ['magnific', 'higgsfield'], usd: { higgsfield: 0.04 } };
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const n2 = pg(page).locator('[data-cw-method-note]').first(); await expect(n2).toBeVisible();
  await expect(n2).toContainText('السيستم بيجمعهم في فيديو واحد'); await expect(n2).not.toContainText('Magnific');
});

test('Safwat 14 Dec («عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات»): several Higgsfield clips — no clip sound in the video: «من غير فويس», «من غير» music says the video comes out silent, the music upload MP3 / M4A laid on the system, the line says one track under it all', async ({ page }) => {
  const o = h1Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart'; vm.voice = 'native';
  const p0 = o.mktCampaigns[0].state.pieces[0]; p0.way = 'image'; p0.music = { src: 'none', type: 'دافية هادية', file: '' };
  o.mktImageTools = { linked: ['magnific', 'higgsfield'], usd: { higgsfield: 0.04 } };
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const note = pg(page).locator('[data-cw-method-note]').first(); await expect(note).toBeVisible();
  await expect(note).toContainText('من غير صوت المقاطع نفسها، والمزيكا مقطوعة واحدة على الفيديو كله'); await expect(note).not.toContainText('Magnific');
  await expect(pg(page).locator('[data-cw-voice-pick="native"]')).toHaveText('من غير فويس');
  const mu = pg(page).locator('[data-cw-music="V1"]');
  await expect(mu.locator('[data-cw-music-none="V1"]')).toContainText('الفيديو هيطلع صامت');
  await mu.getByRole('button', { name: 'ارفع', exact: true }).click();
  await expect(mu).toContainText('ارفع ملف (MP3 / M4A)'); await expect(mu).not.toContainText('WAV');
  await expect(mu.locator('input[type=file]')).toHaveAttribute('accept', 'audio/mpeg,audio/mp4,audio/x-m4a');
});

test('Safwat 12 Dec («المزيكا مش ماشية»): a one-take Higgsfield video — its music is the model\'s own (no «ولّد الموسيقى» on Magnific); several Higgsfield clips and a Magnific video keep it', async ({ page }) => {
  const o = h2Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'higgsfield'; vm.model = 'bytedance/seedance-2.5/reference-to-video';
  const p0 = o.mktCampaigns[0].state.pieces[0]; p0.model = 'bytedance/seedance-2.5/reference-to-video'; p0.music = { src: 'library', type: 'شرقي حديث', file: '' };
  o.mktCampaigns[0].state.w.media.video.voice = 'native';
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H2C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const mu = pg(page).locator('[data-cw-music="V1"]'); await expect(mu).toBeVisible();
  await expect(mu.locator('[data-cw-music-model="V1"]')).toContainText('بيعملها الموديل جوه الفيديو نفسه');
  await expect(mu.locator('[data-cw-music-gen]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-method-note]').first()).toContainText('والموسيقى بيعملها الموديل جواه');
  await expect(pg(page).locator('[data-cw-method-note]').first()).not.toContainText('Magnific');
});

test('Safwat 12 Dec: the music of several Higgsfield clips (and of a Magnific video) is still made and mixed as before — «ولّد الموسيقى» there', async ({ page }) => {
  const o = h1Campaign(); const vm = o.mktCampaigns[0].state.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart';
  const p0 = o.mktCampaigns[0].state.pieces[0]; p0.way = 'image'; p0.music = { src: 'library', type: 'شرقي حديث', file: '' };
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const mu = pg(page).locator('[data-cw-music="V1"]'); await expect(mu).toBeVisible();
  await expect(mu.locator('[data-cw-music-gen="V1"]')).toBeVisible();
  await expect(mu.locator('[data-cw-music-model]')).toHaveCount(0);
});

// Safwat 12 Dec: a piece switched to «فيديو كامل» after its scenes were put together — the old cut is not its video: the review asks
// for «توليد الفيديو» (the poll had shown the old cut as ready and «خلّص الفيديو» never came back); the one-take clip made, then
// «خلّص الفيديو» = that clip is the video
test('Safwat 12 Dec: switched to «فيديو كامل» after a cut of the scenes — the old cut never shown as its video; the one take made, «خلّص الفيديو» back', async ({ page }) => {
  const o = h2Campaign(); const st = o.mktCampaigns[0].state; const vm = st.w.media.video; vm.tool = 'higgsfield'; vm.model = 'bytedance/seedance-2.5/reference-to-video'; vm.voice = 'native';
  const p0 = st.pieces[0]; p0.model = 'bytedance/seedance-2.5/reference-to-video'; p0.sceneCount = 2; p0.board = { ok: true, at: '2026-12-12T08:00:00Z' };
  const F = (n) => H2C + '/' + n; p0.scenes = [{ n: 1, d: 5, idea: 'الإيدين', text: '', cam: 'ماكرو', img: F('gen-V1-s1-a.png') }, { n: 2, d: 5, idea: 'الصالة', text: '', cam: 'زوم بطيء', img: F('gen-V1-s2-b.png') }];
  p0.video = F('vid-V1-cut-old.mp4'); p0.assembled = true; // the cut of before, kept on the piece
  const done = { status: 'done', campaign_id: H2C, piece: 'V1', bytes: 4096, done_at: '2026-12-07T22:00:00Z' };
  o.mktVideoJobs = [{ ...done, kind: 'clip', scene: 0, path: F('vid-V1-s1-old.mp4'), data: { provider: 'higgsfield' } }, { ...done, kind: 'clip', scene: 1, path: F('vid-V1-s2-old.mp4'), data: { provider: 'higgsfield' } },
    { ...done, kind: 'assemble', path: F('vid-V1-cut-old.mp4'), data: { plan: { clips: [F('vid-V1-s1-old.mp4'), F('vid-V1-s2-old.mp4')], voice: null, music: null, steps: ['concat'] }, final: true, local: true } }];
  await start(page, o);
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H2C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H2C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '1');
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveText('الفيديو لسه ما اتولدش');
  await expect(pg(page).locator('[data-cw-clips="V1"]')).toHaveText(/توليد الفيديو/);
  await expect(pg(page).locator('[data-cw-watch="V1"]')).toBeDisabled();
  await expect.poll(() => [V1().video, V1().assembled]).toEqual([null, false]); // the old cut taken off the piece
  // the one take: made, then «خلّص الفيديو» (no cut — the clip is the video)
  await pg(page).locator('[data-cw-clips="V1"]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip' && j.scene == null).length).toBe(1);
  await waitStep(page, '2');
  await expect(pg(page).locator('[data-cw-assemble="V1"]')).toHaveText(/خلّص الفيديو/);
  await pg(page).locator('[data-cw-assemble="V1"]').click();
  await waitStep(page, '3');
  const clip = mock.mkt.videoJobs.find((j) => j.kind === 'clip' && j.scene == null);
  await expect.poll(() => V1().video).toBe(clip.path);
  // the player of a one take: «الفيديو», not «الفيديو المجمّع» (nothing was put together)
  await pg(page).locator('[data-cw-watch="V1"]').click();
  await expect(page.locator('.modal[role=dialog] .modal-title, .modal[role=dialog] h2, .modal[role=dialog] h3').first()).toHaveText('الفيديو — فيديو 1');
});

// Safwat 12 Dec (the flows' test on the live site — «جرّب الأنواع كلها - و اي مشكلة تظهر ف اي فلو صلحها و كمل»; plan
// 2026-12-06-campaign-media-pass.md decisions 43+): several Higgsfield clips with their frames made — the seed of the two tests below
function hfClipsCampaign() {
  const o = h1Campaign(); const st = o.mktCampaigns[0].state; const vm = st.w.media.video; vm.tool = 'higgsfield'; vm.way = 'image'; vm.type = 'apart';
  const p0 = st.pieces[0]; p0.way = 'image'; const F = (n) => H1C + '/' + n;
  p0.scenes[0].img = F('gen-V1-s1-a.png'); p0.scenes[1].img = F('gen-V1-s2-a.png');
  o.mktObjects = { [F('gen-V1-s1-a.png')]: { type: 'image/png' }, [F('gen-V1-s2-a.png')]: { type: 'image/png' } };
  return o;
}

test('Safwat 12 Dec: a test campaign\'s Higgsfield clips start says the test — its real price for knowing, nothing spent, no cap asked', async ({ page }) => {
  const o = hfClipsCampaign(); o.mktCampaigns[0].state.test = true;
  await start(page, { ...o, mktTestMode: true, mktVideoTools: { ...o.mktVideoTools, caps: { higgsfield: { cap: 0.1, used: 0.1, unit: 'usd' } } } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  await expect(pg(page).locator('[data-cw-clips="V1"]')).toBeVisible();
  await pg(page).locator('[data-cw-clips="V1"]').click();
  // it said «≈ $0.50 من رصيده» on a test (nothing is spent there), and a full cap stopped it
  await expect(toast(page)).toContainText('المشاهد بتتعمل بـ Higgsfield — اختبار: مفيش صرف (السعر الحقيقي ≈ $0.50)');
  await expect(toast(page)).not.toContainText('من رصيده');
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').length).toBe(2);
});

test('Safwat 12 Dec: music picked but not made is said before the cut — «ارجع» makes nothing, «كمّل من غير موسيقى» cuts, its line names no music', async ({ page }) => {
  const o = hfClipsCampaign(); o.mktCampaigns[0].state.pieces[0].music = { src: 'library', type: 'شرقي حديث', file: '' };
  const done = { status: 'done', campaign_id: H1C, piece: 'V1', bytes: 4096, done_at: '2026-12-12T09:00:00Z', data: { provider: 'higgsfield' } };
  o.mktVideoJobs = [{ ...done, kind: 'clip', scene: 0, creation_ref: 'hf-clip-1', path: H1C + '/vid-V1-s1-a.mp4' }, { ...done, kind: 'clip', scene: 1, creation_ref: 'hf-clip-2', path: H1C + '/vid-V1-s2-a.mp4' }];
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '2');
  await expect(pg(page).locator('[data-cw-vstep]')).not.toContainText('بالموسيقى'); // none made: the line names none
  const cut = pg(page).locator('[data-cw-assemble="V1"]'); await expect(cut).toHaveText(/تجميع المشاهد/);
  const assembles = () => mock.mkt.videoJobs.filter((j) => j.kind === 'assemble' || j.kind === 'mix').length;
  await cut.click();
  const ask = page.locator('.modal[role=dialog]', { hasText: 'الموسيقى لسه ما اتعملتش' });
  await expect(ask).toBeVisible(); await expect(ask).toContainText('شرقي حديث');
  await ask.getByRole('button', { name: 'ارجع' }).click();
  await expect(ask).toHaveCount(0);
  expect(assembles()).toBe(0);
  await cut.click();
  await page.locator('.modal[role=dialog]', { hasText: 'الموسيقى لسه ما اتعملتش' }).getByRole('button', { name: 'كمّل من غير موسيقى' }).click();
  await expect.poll(assembles).toBe(1);
});

// the R3 run (Safwat 14 Dec): the music uploaded, «تجميع المشاهد» pressed a moment later said «لسه مفيش ملف اترفع» (the poll after the
// upload was not back yet) — and the cut the system made waited for a poll that came back late, so the review kept «جمّعها». The job a
// call made counts at once, and a cut finished in its answer is the video at once
test('Safwat 14 Dec (the R3 run): «تجميع المشاهد» right after the music upload — no «لسه مفيش ملف اترفع»; the cut the system made is the video at once, the poll late', async ({ page }) => {
  const o = hfClipsCampaign(); o.mktCampaigns[0].state.pieces[0].music = { src: 'upload', type: 'دافية هادية', file: '' };
  const done = { status: 'done', campaign_id: H1C, piece: 'V1', bytes: 4096, done_at: '2026-12-14T09:00:00Z', data: { provider: 'higgsfield' } };
  o.mktVideoJobs = [{ ...done, kind: 'clip', scene: 0, creation_ref: 'hf-clip-1', path: H1C + '/vid-V1-s1-a.mp4' }, { ...done, kind: 'clip', scene: 1, creation_ref: 'hf-clip-2', path: H1C + '/vid-V1-s2-a.mp4' }];
  await start(page, o);
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  const vs = pg(page).locator('[data-cw-vstep]'); await expect(vs).toHaveAttribute('data-cw-vstep', '2');
  mock.mkt.pollHeld = true; // every poll from here waits
  await pg(page).locator('#cw-au-music-V1').setInputFiles({ name: 'warm.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from([0xff, 0xfb, 0x90, 0x64, ...new Array(400).fill(0)]) });
  await expect(toast(page)).toContainText('اترفع الملف');
  const cut = pg(page).locator('[data-cw-assemble="V1"]'); await expect(cut).toHaveText(/تجميع المشاهد/);
  await cut.click();
  await expect(page.locator('.modal[role=dialog]', { hasText: 'الموسيقى لسه ما اتعملتش' })).toHaveCount(0); // the upload counts at once
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'assemble').length).toBe(1);
  const cutJob = mock.mkt.videoJobs.find((j) => j.kind === 'assemble');
  expect(cutJob.data.plan.music).toMatch(/\/vid-V1-up/); expect(cutJob.data.local).toBe(true);
  await expect(vs).toHaveAttribute('data-cw-vstep', '3'); // the video at once — the poll after it still held
  await expect(pg(page).locator('[data-cw-watch="V1"]')).toBeEnabled();
  mktPollGo(mock.mkt);
  await expect(vs).toHaveAttribute('data-cw-vstep', '3');
});

// Safwat 12 Dec (the flows' test on the live site): «ولّد المقاطع تاني» on a test campaign said «وده بيصرف تاني», and after it the jobs'
// line kept the last round — «التجميع خلص» next to «جمّعها». The line says this round only now: the newest of each part, no cut older
// than the newest clip (the server keeps every job)
test('Safwat 12 Dec: «ولّد المقاطع تاني» on a test campaign says nothing is spent; after it the jobs say this round only — the old cut gone', async ({ page }) => {
  const o = hfClipsCampaign(); o.mktCampaigns[0].state.test = true; const F = (n) => H1C + '/' + n;
  const done = { status: 'done', campaign_id: H1C, piece: 'V1', bytes: 4096, done_at: '2026-12-12T09:00:00Z', data: { provider: 'higgsfield' } };
  o.mktVideoJobs = [{ ...done, kind: 'clip', scene: 0, creation_ref: 'hf-clip-1', path: F('vid-V1-s1-a.mp4') }, { ...done, kind: 'clip', scene: 1, creation_ref: 'hf-clip-2', path: F('vid-V1-s2-a.mp4') },
    { ...done, kind: 'assemble', path: F('vid-V1-cut-a.mp4'), data: { final: true, local: true, plan: { clips: [F('vid-V1-s1-a.mp4'), F('vid-V1-s2-a.mp4')], voice: null, music: null, steps: ['concat'] } } }];
  await start(page, { ...o, mktTestMode: true });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-scene-gen="V1-0"]')).toBeVisible();
  await page.evaluate(() => { location.hash = 'marketing-campaign-3'; });
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '3'); // the cut of these clips is the video
  await expect(pg(page).locator('[data-cw-job="assemble:done"]')).toHaveCount(1);
  await pg(page).locator('[data-cw-clips-again="V1"]').click();
  const ask = page.locator('.modal[role=dialog]', { hasText: 'تولّد المقاطع تاني؟' });
  await expect(ask).toContainText('اختبار: مفيش صرف'); await expect(ask).not.toContainText('بيصرف');
  await ask.getByRole('button', { name: 'ولّد تاني' }).click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').length).toBe(4);
  await expect(pg(page).locator('[data-cw-vstep]')).toHaveAttribute('data-cw-vstep', '2'); // new clips: cut them again
  await expect(pg(page).locator('[data-cw-job="assemble:done"]')).toHaveCount(0); // the old cut is not this round's
  await expect(pg(page).locator('[data-cw-jobs]')).toHaveAttribute('data-cw-jobs', '2'); // a clip per scene, the newest
  await expect(pg(page).locator('[data-cw-job="clip:done"]')).toHaveCount(2);
});

// Safwat 12 Dec (the type × tool test on the live site — the plan's decision 50): a video on the Space has its frames made on the Space
// with it — no «ولّد» on its scenes (it had made them on the image API's credits, then the Space made them again), the build says so, and
// «ابعت لـ Magnific» says the images and the clips apart; a send takes what is missing — a scene with its frame and no clip goes for its
// clip alone, its frame kept; «فيديو كامل» after its approval sends its clip alone (the storyboard's frames stay the ones reviewed)
function spaceCampaign(type) {
  const o = h1Campaign(); const st = o.mktCampaigns[0].state; const vm = st.w.media.video;
  Object.assign(vm, { tool: 'space', type, way: type === 'full' ? 'refimg' : type === 'chain' ? 'firstlast' : 'image' });
  Object.assign(st.pieces[0], { way: vm.way, method: type === 'full' ? 'full' : 'separate' });
  return o;
}
test('Safwat 12 Dec: a Space video — no «ولّد» on its frames, the build says the Space makes them; the send says images and clips apart; a frame kept for a clip sent again', async ({ page }) => {
  await start(page, spaceCampaign('chain')); mock.magnific.linked = true;
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H1C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-frames-space="V1"]')).toContainText('بتتعمل على الـ Space');
  await expect(pg(page).locator('[data-cw-scene-gen]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-scenes-all]')).toHaveCount(0);
  await expect(pg(page).locator('[data-cw-genall]')).toHaveCount(0); // nothing of «ولّد الكل» is left: the frames are the Space's
  await expect(pg(page).locator('[data-cw-miss="scene"]')).toContainText('صورته بتيجي من الـ Space');
  const bar = pg(page).locator('[data-cw-magnific]');
  await expect(bar.locator('[data-cw-mg-state]')).toContainText('صورتين في الكامبين');
  await bar.locator('[data-cw-mg-send]').click();
  await expect(toast(page)).toContainText('اتبعت صورتين ومقطعين فيديو لـ Magnific');
  const sent = () => mock.mkt.calls.filter((c) => c.action === 'bridge_campaign').at(-1);
  expect([sent().images, sent().videos, sent().wanted.map((w) => [w.slide, !!w.kept])]).toEqual([2, 2, [[0, false], [1, false]]]);
  await bar.locator('[data-cw-mg-fetch]').click();
  await expect.poll(() => (V1().scenes || []).map((s) => !!s.img)).toEqual([true, true]);
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').length).toBe(2);
  // made: «متابعة للمراجعة» on — the last linked scene asks no end frame on the Space (it stayed off on the live site, 12 Dec)
  await expect(pg(page).locator('[data-cw-built]')).toHaveAttribute('data-cw-built', '1/1');
  await expect(pg(page).locator('.cp-next')).toBeEnabled();
  expect(V1().scenes[1].end || null).toBe(null);
  const frames = V1().scenes.map((s) => s.img);
  // scene 2's clip failed on the Space: the send takes it alone, with its frame — no new image over it
  mock.mkt.videoJobs.find((j) => j.kind === 'clip' && j.scene === 1).status = 'failed';
  await bar.locator('[data-cw-mg-send]').click();
  await expect(toast(page)).toContainText('اتبعت مقطع فيديو لـ Magnific');
  expect([sent().images, sent().videos, sent().wanted.map((w) => [w.slide, !!w.kept])]).toEqual([0, 1, [[1, true]]]);
  await bar.locator('[data-cw-mg-fetch]').click();
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip').length).toBe(3);
  expect(V1().scenes.map((s) => s.img)).toEqual(frames);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').length).toBe(0); // the image API never asked
});

// the S2 run (Safwat 14 Dec — the type × tool test on the live site): every piece on the Space and a post's text still empty — «ولّد الكل»
// writes the texts only (the Space makes the images). It said «· 0 كريديت», its popup «هتأكد الكريدت» and a confirm of 0 credits came;
// now no price word, no confirm, and the toast says the images come from the Space. A test campaign with priced images says it spends nothing
function spaceTextsCampaign() {
  const o = spaceCampaign('chain'); const st = o.mktCampaigns[0].state;
  st.w.media.post = { ...st.w.media.post, count: 1, tool: 'space' };
  st.pieces.push({ id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', model: 'seedream-5-pro', idea: '', caption: '', title: '', sub: '', badge: '', ref: [], use: [], gen: 0, approved: false, img: null });
  return o;
}
test('the S2 run (Safwat 14 Dec): every piece on the Space — «ولّد الكل» writes the texts only, with no credit words and no price popup', async ({ page }) => {
  await start(page, spaceTextsCampaign()); mock.magnific.linked = true;
  const P1 = () => mock.mkt.campaigns.find((c) => c.id === H1C).state.pieces.find((x) => x.id === 'P1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const gen = pg(page).locator('[data-cw-genall]');
  await expect(gen).toHaveText('ولّد الكل بالـ AI'); // no «· 0 كريديت»
  await gen.click();
  const ask = page.locator('.modal[role=dialog]').last();
  await expect(ask).toContainText('الكلام الفاضي في القطع بيتكتب الأول بالتعليمات دي.');
  await expect(ask).not.toContainText('كريدت'); await expect(ask).not.toContainText('التكلفة');
  await ask.locator('[data-ai-go]').click();
  await expect(toast(page)).toContainText('اتكتب الكلام الفاضي في القطع — الصور بتيجي من الـ Space');
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(0); // no confirm of 0 credits
  await expect.poll(() => P1().idea || '').not.toBe('');
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign').length).toBe(0); // no image asked of the image API
});
test('the S2 run (Safwat 14 Dec): a test campaign — «ولّد الكل»\'s popup says the images spend nothing (not «هتأكد الكريدت»)', async ({ page }) => {
  const o = spaceTextsCampaign(); const st = o.mktCampaigns[0].state; st.test = true; st.w.media.post.tool = 'magnific';
  await start(page, { ...o, mktTestMode: true }); mock.magnific.linked = true;
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  const gen = pg(page).locator('[data-cw-genall]');
  await expect(gen).toContainText('اختبار');
  await gen.click();
  const ask = page.locator('.modal[role=dialog]').last();
  await expect(ask).toContainText('وبعدها الصور (اختبار — من غير صرف).');
  await expect(ask).not.toContainText('كريدت');
});

test('Safwat 12 Dec: «فيديو كامل» on the Space — after the storyboard\'s approval «ابعت تاني» sends its clip alone; the frames reviewed stay', async ({ page }) => {
  const o = spaceCampaign('full'); const F = (n) => H1C + '/' + n; const st = o.mktCampaigns[0].state; const p = st.pieces[0];
  p.scenes.forEach((s, k) => { s.img = F('gen-V1-s' + (k + 1) + '-a.png'); }); p.board = { ok: true };
  o.mktObjects = Object.fromEntries(p.scenes.map((s) => ['marketing/' + s.img, { type: 'image/png' }]));
  await start(page, o); mock.magnific.linked = true;
  const V1 = () => mock.mkt.campaigns.find((c) => c.id === H1C).state.pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + H1C + '"]').click();
  await expect(pg(page).locator('[data-cw-frames-space="V1"]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-scene-gen]')).toHaveCount(0);
  const bar = pg(page).locator('[data-cw-magnific]');
  await bar.locator('[data-cw-mg-send]').click();
  await expect(toast(page)).toContainText('اتبعت مقطع فيديو لـ Magnific');
  const sent = mock.mkt.calls.filter((c) => c.action === 'bridge_campaign').at(-1);
  expect([sent.images, sent.videos, sent.wanted.map((w) => [w.slide, !!w.full])]).toEqual([0, 1, [[null, true]]]);
  await bar.locator('[data-cw-mg-fetch]').click();
  await expect(toast(page)).toContainText('اتحطت مقطع فيديو واحد من Magnific'); // the clip with no scene was dropped by the adapter: «النتايج ما اتنزّلتش»
  await expect.poll(() => mock.mkt.videoJobs.filter((j) => j.kind === 'clip' && j.scene == null).length).toBe(1);
  expect(V1().scenes.map((s) => s.img)).toEqual([F('gen-V1-s1-a.png'), F('gen-V1-s2-a.png')]);
});
