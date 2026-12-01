import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { MKT_ID, mktToolsGo } from './mkt-mock.mjs';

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
  await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await expect(page.locator('#pg-marketing')).toBeVisible();
  await page.locator('#pg-marketing').getByRole('tab', { name: /إنشاء/ }).click();
}
const pg = (page) => page.locator('#pg-marketing');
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
  await expect(pg(page)).toContainText('والفيديو ≈ 75 كريديت على حساب Magnific');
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
  await expect(page.locator('[data-cw-vt-fail="job"]')).toContainText('مقطع المشهد 1 ماطلعش من Magnific API');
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
test('video tools A: the campaign\'s tool among the linked ones, its model and sound in «البناء»; the cost before «ولّد» (Higgsfield\'s own quote — over its monthly cap = no «ولّد»); «أداة تانية» → Veo in USD; what Veo does not do asked with the linked tools that do it', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-00000000000c'; const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'ريل المخدة', mediaTab: 'video', media: { video: { count: 1, size: '9:16', dur: 10, model: 'seedance-2.5', notes: '', use: [], ref: [] }, post: off, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'V1', kind: 'فيديو', n: 1, size: '9:16', model: 'seedance-2.5', dur: 10, res: '1080p', sceneCount: 2, method: 'separate', idea: 'المخدة', caption: 'كابشن الريل', ref: [], use: [], gen: 2, approved: false, assembled: false, video: null,
      music: { src: 'library', type: 'سينمائي', file: '' }, voice: { mode: 'ai', voice: 'm-eg-1', text: 'الدفا الحقيقي من إيد مصرية', file: '' },
      scenes: [{ n: 1, d: 5, idea: 'لقطة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s1-a.png', ref: [], use: [] }, { n: 2, d: 5, idea: 'القعدة', text: '', cam: 'ثابتة', img: C + '/gen-V1-s2-a.png', ref: [], use: [] }] }], sched: {}, rtab: 'video' };
  await start(page, { mktCampaigns: [{ id: C, name: 'ريل المخدة', goal: 'منتج جديد', step: 2, state }], mktObjects: { [C + '/gen-V1-s1-a.png']: { type: 'image/png' }, [C + '/gen-V1-s2-a.png']: { type: 'image/png' } },
    mktVideoTools: { linked: ['magnific', 'higgsfield', 'gemini', 'elevenlabs'], caps: { higgsfield: { cap: 100, used: 90 } } } });
  const saved = () => mock.mkt.campaigns.find((c) => c.id === C).state; const V1 = () => saved().pieces.find((x) => x.id === 'V1');
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  // an old campaign = the settings' provider (Magnific's API); the menu = the linked tools only (decisions 2, 6 and 14)
  const card = pg(page).locator('[data-cw-vtool]');
  await expect(card).toHaveAttribute('data-cw-vtool', 'magnific');
  await pg(page).locator('#cw-vt-tool').click();
  await expect(page.getByRole('option')).toHaveText(['Magnific (الـ Space — من غير كريدت)', 'Magnific (الـ API — بالكريدت)', 'Higgsfield', 'Google Veo']);
  await page.getByRole('option', { name: 'Higgsfield' }).click();
  await expect(card).toHaveAttribute('data-cw-vtool', 'higgsfield');
  await expect(card.locator('[data-cw-vt-cap="higgsfield"]')).toContainText('اتصرف 90 من 100'); // decision 12: its month against its cap
  await pg(page).locator('#cw-vt-model').click(); await page.getByRole('option', { name: /Kling 3\.0/ }).click();
  await expect(card.locator('[data-cw-vt-note]')).toHaveAttribute('data-cw-vt-note', 'kling3_0');
  await expect(card.locator('[data-cw-vt-note]')).toContainText('حركة سينمائية'); // decision 9: what it is best at
  await pg(page).locator('#cw-vt-voice').click(); await page.getByRole('option', { name: 'صوت الموديل نفسه' }).click(); // decision 8
  await expect.poll(() => { const m = saved().w.media.video; return [m.tool, m.model, m.voice, V1().model, V1().method]; }).toEqual(['higgsfield', 'kling3_0', 'native', 'kling3_0', 'separate']);
  // the review: the model's own sound = no voice-over row
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('[data-cw-voice-native]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-voice-gen="V1"]')).toHaveCount(0);
  // the cost before «ولّد» (decision 5): Higgsfield's own quote, 2 clips × 9 — over its monthly cap (90 + 18 > 100), so no «ولّد»
  await pg(page).locator('[data-cw-clips="V1"]').click();
  const quote = page.locator('[data-cw-vt-quote]');
  await expect(quote).toHaveAttribute('data-cw-vt-quote', 'higgsfield');
  await expect(quote.locator('[data-cw-vt-cost]')).toHaveAttribute('data-cw-vt-cost', '18');
  await expect(page.locator('[data-cw-vt-go]')).toBeDisabled();
  await expect(page.locator('.modal[role=dialog]', { hasText: 'قبل التوليد' })).toContainText('هيعدّي سقف Higgsfield الشهري');
  // «أداة تانية» (decision 10): Veo — 5 s scenes are Veo's 4 s clips, $0.40 a second
  await page.locator('[data-cw-vt-other]').click();
  await page.locator('#cw-vtp-tool').click(); await page.getByRole('option', { name: 'Google Veo' }).click();
  await page.locator('[data-cw-vtp-go]').click();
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
  await pg(page).locator('#cw-vt-tool').click();
  await expect(page.getByRole('option')).toHaveText(['Magnific (الـ Space — من غير كريدت)', 'Magnific (الـ API — بالكريدت)', 'fal.ai']); // the linked ones only
  await page.getByRole('option', { name: 'fal.ai' }).click();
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
  await pg(page).locator('#cw-vt-tool').click();
  await expect(page.getByRole('option')).toHaveText(['Magnific (الـ Space — من غير كريدت)', 'Magnific (الـ API — بالكريدت)', 'Runway']);
  await page.getByRole('option', { name: 'Runway' }).click();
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
  await pg(page).locator('#cw-vt-tool').click();
  await expect(page.getByRole('option')).toHaveText(['Magnific (الـ Space — من غير كريدت)', 'Magnific (الـ API — بالكريدت)', 'Kling']);
  await page.getByRole('option', { name: 'Kling' }).click();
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
test('video tools decision 12: «سقف كريدت الفيديو الشهري» in «مصادر الذكاء» — Higgsfield, Magnific\'s API, Runway (phase D) and Kling in Units (phase E), empty = no cap, a bad figure refused; saved in settings «ai».video_credits with the row\'s other keys kept', async ({ page }) => {
  await start(page);
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const card = page.locator('[data-vcap]');
  await expect(card).toBeVisible();
  await expect(card.locator('#vcap-higgsfield')).toHaveValue('');
  await card.locator('#vcap-higgsfield').fill('abc');
  await card.locator('[data-vcap-save]').click();
  await expect(card).toContainText('اكتب رقم صحيح');
  const ai = () => (mock.settings.find((x) => x.section === 'ai') || {}).data || {};
  const before = Object.keys(ai()).filter((k) => k !== 'video_credits');
  await card.locator('#vcap-higgsfield').fill('٥٠٠'); // Arabic digits are read
  await card.locator('#vcap-magnific').fill('2,000');
  await card.locator('#vcap-runway').fill('3000');
  await expect(card).toContainText('سقف Kling (Unit في الشهر)'); // its account's own word
  await card.locator('#vcap-kling').fill('80');
  await card.locator('[data-vcap-save]').click();
  await expect(toast(page)).toContainText('اتحفظ سقف كريدت الفيديو');
  expect(ai().video_credits).toEqual({ higgsfield: 500, magnific: 2000, runway: 3000, kling: 80 });
  expect(Object.keys(ai()).filter((k) => k !== 'video_credits')).toEqual(before);
  // empty again = no cap
  await page.locator('[data-vcap] #vcap-magnific').fill('');
  await page.locator('[data-vcap] [data-vcap-save]').click();
  await expect.poll(() => ai().video_credits).toEqual({ higgsfield: 500, runway: 3000, kling: 80 });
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
  await expect(pg(page).locator('#cw-md-video')).toBeVisible(); // before the list: Magnific's models
  const idea = pg(page).locator('#cw-idea'); await idea.fill('ريل لمخدة بوهيمي'); await idea.evaluate((el) => { el.dataset.held = '1'; });
  const landed = toolsLanded(page); mktToolsGo(mock.mkt); await landed; await page.waitForTimeout(400);
  await expect(pg(page).locator('#cw-idea[data-held]')).toHaveCount(1); // the same box: no redraw under the typing
  await expect(pg(page).locator('[data-cw-vt1]')).toHaveCount(0);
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
