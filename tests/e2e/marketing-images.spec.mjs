import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// phase ي2 / ي3 (Safwat 6 Dec — «نفس المنطق بتاع الفيديوهات يتطبق علي فلو توليد البوستات و توليد الكاروسيل»;
// docs/superpowers/plans/2026-12-06-campaign-media-pass.md decisions 12+): a post's / carousel's type → tool → model → quality in
// «تفاصيل الكامبين», a piece's own tool, the price from the tool before «ولّد», an image the tool had not finished (pending → «هات
// الصورة»), «سلايدات متصلة» and «بانوراما متقسمة»; a test campaign spends nothing; none linked = the old «موديل الصور». Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
async function start(page, extra = {}) {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { mktCampaigns: [], mktTemplates: [], ...extra });
}
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function openMarketing(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if ((page.viewportSize() || { width: 1280 }).width < 768) await page.evaluate(() => { location.hash = 'marketing'; });
  else await page.locator('.sidebar .nav-item[data-page="marketing"]').click();
  await expect(page.locator('#pg-marketing')).toBeVisible();
  await page.locator('#pg-marketing').getByRole('tab', { name: /إنشاء/ }).click();
}
const pg = (page) => page.locator('#pg-marketing');
const toast = (page) => page.locator('.toast.show');
const made = () => mock.mkt.campaigns.at(-1);
const piece = (id) => (made().state.pieces || []).find((p) => p.id === id);
const LINKED = { linked: ['magnific', 'space', 'higgsfield', 'openai'] };
// a dropdown's options (the menu opened until it stays — the wizard draws itself again when the tools' list lands)
async function menuOf(page, id) {
  const menu = page.locator('.menu[role=listbox]').last();
  await expect(async () => {
    if (!(await menu.isVisible())) await page.locator('#' + id).click({ timeout: 1000 });
    await expect(menu).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 8000 });
  return menu;
}
async function options(page, id) {
  let L = [];
  await expect(async () => {
    const menu = await menuOf(page, id);
    L = await menu.locator('[role=option]').evaluateAll((l) => l.map((x) => ({ name: ((x.querySelector('.opt-label') || x).textContent || '').trim(), locked: x.getAttribute('aria-disabled') === 'true', hint: ((x.querySelector('.opt-hint') || {}).textContent || '').trim() })));
    expect(L.length).toBeGreaterThan(0);
  }).toPass({ timeout: 10000 });
  await page.keyboard.press('Escape');
  return L;
}
async function pick(page, id, name) {
  await expect(async () => {
    const menu = await menuOf(page, id);
    // an option is its name alone, or its name over its state (a tool) — Safwat 7 Dec: no hint under a type
    const byName = menu.locator('[role=option]').filter({ has: page.locator('.opt-label').getByText(name, { exact: true }) });
    await ((await byName.count()) ? byName : menu.getByRole('option', { name, exact: true })).click({ timeout: 1000 });
  }).toPass({ timeout: 10000 });
}
async function newCampaign(page, { posts = 1, carousels = 0 } = {}) {
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('#cw-n-post').fill(String(posts)); await pg(page).locator('#cw-n-post').press('Enter');
  if (carousels) { await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click(); await pg(page).locator('#cw-n-carousel').fill(String(carousels)); await pg(page).locator('#cw-n-carousel').press('Enter'); await pg(page).locator('[role=tab]', { hasText: 'بوستات' }).click(); }
  await pg(page).locator('#cw-idea').fill('بوست لمخدة بوهيمي');
}

test('phase ي2: step 1 for posts — type → tool (every tool with its state) → model → quality 2k; the build: its tool on the head, the price from the tool before «ولّد», the image on its piece', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page);
  // the new menus once the list says tools are linked — the type first, the first linked tool (Magnific) by default
  await expect(pg(page).locator('[data-cw-grp="model"]')).toContainText('نوع البوست والأداة');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'magnific');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'text'); // 27 Dec: no type picked = «تصميم بكلام»
  const groups = await pg(page).locator('[data-cw-media="post"] [data-cw-grp]').evaluateAll((l) => l.map((x) => x.getAttribute('data-cw-grp')));
  expect(groups.slice(0, 2)).toEqual(['model', 'counts']); // the type and tool first, like the video (phase ي1)
  await expect(pg(page).locator('#cw-it-post-q')).toContainText('2k');
  // the cost line: the image on its tool out of the old wallet's estimate — its price from the tool before «ولّد»
  await expect(pg(page).locator('[data-cw-est]')).toHaveAttribute('data-cw-est', '0');
  await expect(pg(page).locator('[data-cw-est-tools]')).toHaveAttribute('data-cw-est-tools', '1');
  await expect(pg(page).locator('[data-cw-est-tools]')).toContainText('صورة واحدة على Magnific — السعر من الأداة نفسها');
  // every tool with its state: Gemini not linked
  const tools = await options(page, 'cw-it-post-tool');
  expect(tools.map((t) => t.name)).toEqual(expect.arrayContaining(['Magnific (بكريدت الحساب)', 'Magnific (الـ Space — من غير كريدت)', 'Higgsfield', 'OpenAI (GPT Image)', 'Google Gemini (Nano Banana)']));
  expect(tools.find((t) => t.name === 'Google Gemini (Nano Banana)')).toMatchObject({ locked: true, hint: 'مش مربوط' });
  expect(tools.find((t) => t.name === 'OpenAI (GPT Image)')).toMatchObject({ locked: false, hint: 'مربوط' });
  // Safwat 27 Dec: «صورة فقط» (was «بمراجع») and «تصميم بكلام»; every model of the tool in the menu — the weak at words locked with why
  expect((await options(page, 'cw-it-post-type')).map((t) => t.name)).toEqual(['صورة فقط', 'تصميم بكلام']);
  const ms = await options(page, 'cw-it-post-model');
  expect(ms.length).toBe(await page.evaluate(() => window.IBImageTools.modelsOf('magnific').length));
  expect(ms.filter((m) => m.locked).length).toBeGreaterThan(0);
  expect(ms.filter((m) => m.locked).every((m) => m.hint === 'مش قوي في الكلام جوه الصورة')).toBe(true);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'text');
  await expect(pg(page).locator('[data-cw-it-note="text"]')).toBeVisible();
  // OpenAI: its one model, no quality menu (none of its own)
  await pick(page, 'cw-it-post-tool', 'OpenAI (GPT Image)');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-md', 'gpt-image-2');
  await expect(pg(page).locator('#cw-it-post-q')).toHaveCount(0);
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => made() && made().state.w.media.post).toMatchObject({ tool: 'openai', model: 'gpt-image-2', type: 'text' });
  await expect(pg(page).locator('[data-cw-it-pick]')).toHaveAttribute('data-cw-it-pick', 'openai|gpt-image-2');
  await expect(pg(page).locator('[data-cw-cost="P1"]')).toContainText('$0.17 (OpenAI)');
  // «ولّد»: the price from the tool first, then the image
  await pg(page).locator('[data-cw-gen="P1"]').click();
  const q = page.locator('.modal[role=dialog] [data-cw-it-quote="openai"]');
  await expect(q).toBeVisible(); await expect(q).toContainText('GPT Image 2'); await expect(q).toContainText('$0.17');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect.poll(() => piece('P1').img || '').toMatch(/\/gen-P1-/);
  const call = mock.mkt.calls.find((c) => c.action === 'campaign' && c.piece === 'P1');
  expect(call).toMatchObject({ tool: 'openai', pickModel: 'gpt-image-2', model: null, type: 'text' }); // the old model never sent on a tool's piece
  expect(mock.mkt.imgQuotes).toEqual([expect.objectContaining({ piece: 'P1', tool: 'openai' })]);
});

test('2026-12-23-ai-models-live.md decisions 1–3: the campaign\'s image menus — each model\'s price from its platform under its name, «جديد» on a model first seen this week, Magnific API «رصيده خلص» still picked', async ({ page }) => {
  await start(page, { mktImageTools: { linked: ['magnific', 'space', 'higgsfield', 'magnific_api', 'openai', 'cloudflare'], low: ['magnific_api', 'cloudflare'], news: { higgsfield: ['marketing-studio/image/sunburst'] } } });
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'magnific');
  const tools = await options(page, 'cw-it-post-tool');
  expect(tools.find((t) => t.name === 'Magnific API (بمفتاح الـ API)')).toMatchObject({ locked: false, hint: 'رصيده خلص' });
  expect(tools.find((t) => t.name.startsWith('Cloudflare'))).toMatchObject({ locked: false, hint: 'نصيبه النهارده خلص' }); // 2026-12-23-imagine.md decision 37
  expect(tools.find((t) => t.name === 'Higgsfield')).toMatchObject({ locked: false, hint: 'مربوط' });
  // the account's models: the price Magnific itself gives (model_prices — the mock's 55 credits)
  await expect.poll(async () => ((await options(page, 'cw-it-post-model'))[0] || {}).hint, { timeout: 10000 }).toBe('≈ 55 كريدت');
  // Higgsfield: its dollars, and «جديد»
  await pick(page, 'cw-it-post-tool', 'Higgsfield');
  await expect.poll(async () => (await options(page, 'cw-it-post-model')).find((m) => /Sunburst/.test(m.name)) || null, { timeout: 10000 })
    .toMatchObject({ name: 'Marketing Studio Image 2.5 Sunburst — جديد', hint: '\u2066$0.04\u2069 للصورة' });
  // Magnific API: our estimate, said so
  await pick(page, 'cw-it-post-tool', 'Magnific API (بمفتاح الـ API)');
  // 27 Dec: on «تصميم بكلام» (a new post's type) Seedream is weak at words — shown locked with why; on «صورة فقط» its price
  expect((await options(page, 'cw-it-post-model')).find((m) => m.name === 'Seedream 5 Pro')).toMatchObject({ locked: true, hint: 'مش قوي في الكلام جوه الصورة' });
  await pick(page, 'cw-it-post-type', 'صورة فقط');
  expect((await options(page, 'cw-it-post-model')).find((m) => m.name === 'Seedream 5 Pro')).toMatchObject({ locked: false, hint: '≈ 75 كريدت (تقدير)' });
  expect(mock.priceCalls.map((c) => [c.kind, c.tool])).toEqual(expect.arrayContaining([['image', 'magnific'], ['image', 'higgsfield']]));
});

test('phase ي2: a piece takes its own tool («غيّر الأداة»), back to the others with «زي باقي القطع»; an image the tool had not finished comes with «هات الصورة» — nothing spent twice', async ({ page }) => {
  await start(page, { mktImageTools: LINKED, mktImgPending: true });
  await openMarketing(page);
  await newCampaign(page, { posts: 2 });
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'magnific');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await pg(page).locator('[data-cw-itp="P2"]').click();
  await pick(page, 'cw-itp-P2-tool', 'Higgsfield');
  await page.locator('[data-cw-itp-ok]').click();
  await expect(pg(page).locator('[data-cw-piece="P2"] [data-cw-it-pick]')).toHaveAttribute('data-cw-it-pick', /^higgsfield\|.+\|own$/);
  await expect(pg(page).locator('[data-cw-piece="P1"] [data-cw-it-pick]')).toHaveAttribute('data-cw-it-pick', /^magnific\|/);
  await expect.poll(() => piece('P2') && piece('P2').tool).toBe('higgsfield');
  // Higgsfield says no price for images before: its reserve held on its cap, said so in the popup (security review ي2)
  await pg(page).locator('[data-cw-gen="P2"]').click();
  await expect(page.locator('.modal[role=dialog] [data-cw-it-quote="higgsfield"] [data-cw-it-upto]')).toContainText('لحد $0.30');
  await expect(page.locator('.modal[role=dialog] [data-cw-it-quote="higgsfield"]')).toContainText('بيتحجز $0.30 للصورة');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  // pending: the run kept on the piece, «هات الصورة» in place of «ولّد»
  await expect(toast(page)).toContainText('لسه بتتعمل على Higgsfield');
  await expect(pg(page).locator('[data-cw-fetch="P2"]')).toBeVisible();
  await expect.poll(() => piece('P2').pend && piece('P2').pend.p).toBeTruthy();
  await pg(page).locator('[data-cw-fetch="P2"]').click();
  await expect(toast(page)).toContainText('لسه بتتعمل');
  mock.mkt.imgPending = false;
  await pg(page).locator('[data-cw-fetch="P2"]').click();
  await expect.poll(() => piece('P2').img || '').toMatch(/\/gen-P2-/);
  await expect(pg(page).locator('[data-cw-fetch="P2"]')).toHaveCount(0);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign' && c.piece === 'P2')).toHaveLength(1); // one generation, fetched twice
  // back to the others
  await pg(page).locator('[data-cw-itp="P2"]').click();
  await page.locator('[data-cw-itp-reset]').click();
  await expect(pg(page).locator('[data-cw-piece="P2"] [data-cw-it-pick]')).toHaveAttribute('data-cw-it-pick', /^magnific\|[^|]+$/);
});

test('phase ي3: carousels — «سلايدات متصلة» in order with its hint; «بانوراما متقسمة» one wide image cut into the cover and its slides (gen-… parts)', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page, { posts: 0, carousels: 1 });
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await expect(pg(page).locator('[data-cw-grp="model"]')).toContainText('نوع الكاروسيل والأداة');
  const types = await options(page, 'cw-it-carousel-type');
  expect(types.map((t) => t.name)).toEqual(['سلايدات متصلة', 'سلايدات منفصلة', 'بانوراما متقسمة']);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'chain');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect(pg(page).locator('[data-cw-it-hint="chain"]')).toContainText('كل صورة بتتولد من اللي قبلها');
  // Safwat 7 Dec: the whole carousel's button first (over the cover), and each image its own «توليد» — one image = one call
  const card = pg(page).locator('[data-cw-piece="C1"]');
  await expect(card.locator('.cw-ph + [data-cw-car-all="C1"] + .cw-grid')).toHaveCount(1); // under the head, before the cover
  await expect(card.locator('[data-cw-gen-one]')).toHaveCount(5);
  const before = mock.mkt.calls.filter((x) => x.action === 'campaign' && x.piece === 'C1').length;
  await card.locator('[data-cw-gen-one="C1:1"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('اتولدت الصورة 2');
  expect(mock.mkt.calls.filter((x) => x.action === 'campaign' && x.piece === 'C1').slice(before).map((x) => x.slide)).toEqual([1]);
  await expect.poll(() => (piece('C1').slides[1] || {}).img || '').toMatch(/\/gen-C1-s2-/);
  // the panorama
  await pg(page).locator('.wstepper .stp-b').first().click();
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pick(page, 'cw-it-carousel-type', 'بانوراما متقسمة');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'pano');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('[data-cw-it-hint="pano"]')).toContainText('بتتقسم على الغلاف و4 صور');
  await expect(pg(page).locator('[data-cw-pano="C1"]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-gen-one]')).toHaveCount(0); // one wide image: no image alone
  await pg(page).locator('[data-cw-pano="C1"]').click();
  await expect(page.locator('.modal[role=dialog]')).toContainText('بانوراما واحدة بتتقسم');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('اتقسمت على 5 صور');
  await expect.poll(() => (piece('C1').slides || []).every((s) => /-pano/.test(s.img || '')) && /-pano/.test(piece('C1').img || '')).toBe(true); // the save lands after the toast
  const c = piece('C1');
  expect(c.img).toMatch(/\/gen-C1-cv-pano/); expect(c.slides.map((s) => s.img)).toEqual(c.slides.map((_, k) => expect.stringMatching(new RegExp('/gen-C1-s' + (k + 1) + '-pano'))));
  const call = mock.mkt.calls.find((x) => x.action === 'campaign' && x.piece === 'C1' && x.pano);
  expect(call).toMatchObject({ slide: -1, pano: 5, tool: 'magnific' });
  // Safwat 7 Dec: the review shows the connected carousel whole on top (the cover then its 4 slides, edge to edge); «تعديل» = a popup of
  // every slide, each its own «تعديل» → the comments flow on that slide
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  const whole = pg(page).locator('[data-cw-whole="C1"]'); await expect(whole.locator('[data-cw-strip]')).toHaveCount(5);
  const [s0, s1] = [await whole.locator('[data-cw-strip="C1:-1"] .cw-pv').boundingBox(), await whole.locator('[data-cw-strip="C1:0"] .cw-pv').boundingBox()];
  expect(Math.abs(s0.y - s1.y)).toBeLessThan(2); expect(Math.abs(s1.x + s1.width - s0.x)).toBeLessThan(2); // RTL: the cover first, the slide right after it, no gap
  await whole.locator('[data-cw-edit-all="C1"]').click();
  const all = page.locator('.modal[role=dialog]').last(); await expect(all.locator('[data-cw-ea]')).toHaveCount(5);
  await all.locator('[data-cw-ea="C1:2"]').click();
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1);
  await expect(page.locator('.modal[role=dialog] .modal-h h2')).toContainText('صورة 3 — كاروسيل 1');
  await expect(page.locator('.modal[role=dialog] [data-pin-stage]')).toBeVisible();
});

test('phase ي2: the settings\' default starts a new campaign; a test campaign generates with no price popup; none linked = the old «موديل الصور»', async ({ page }) => {
  await start(page, { mktImageTools: { linked: ['openai', 'magnific'], def: { post: { type: 'text', tool: 'openai', model: 'gpt-image-2', res: '2k' }, carousel: null } }, mktTestMode: true });
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'text');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await pg(page).locator('#cw-test-sw').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'شغّل الاختبار' }).click();
  await expect(pg(page).locator('[data-cw-test="on"]')).toBeVisible();
  await expect(pg(page).locator('[data-cw-cost="P1"]')).toContainText('اختبار');
  await pg(page).locator('[data-cw-gen="P1"]').click();
  await expect.poll(() => piece('P1').img || '').toMatch(/\/gen-P1-/);
  expect(mock.mkt.imgQuotes).toEqual([]);
});

test('decision 59: a new campaign saved before the tools list comes (the test switch) still takes the default, and saves it — no «Magnific API القديم» line', async ({ page }) => {
  await start(page, { mktImageTools: { linked: ['openai', 'magnific'], def: { post: { type: 'text', tool: 'openai', model: 'gpt-image-2', res: '2k' }, carousel: null } }, mktTestMode: true });
  let release; mock.mkt.imageToolsWait = new Promise((r) => { release = r; }); // a slow read: the list not here yet
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await pg(page).locator('#cw-test-sw').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'شغّل الاختبار' }).click();
  await expect(pg(page).locator('[data-cw-test="on"]')).toBeVisible();
  await expect.poll(() => mock.mkt.campaigns.length).toBe(1); // saved before the list came
  await expect(pg(page).locator('[data-cw-it1]')).toHaveCount(0);
  release();
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'text');
  await expect(pg(page).locator('[data-cw-it-none]')).toHaveCount(0);
  await expect.poll(() => (((made().state || {}).w || {}).media || {}).post?.tool || null).toBe('openai'); // the saved campaign has it too
});

test('decision 59: the second new campaign of a visit takes the default too — the list read a moment ago is not read again', async ({ page }) => {
  await start(page, { mktImageTools: { linked: ['openai', 'magnific'], def: { post: { type: 'text', tool: 'openai', model: 'gpt-image-2', res: '2k' }, carousel: null } } });
  await openMarketing(page);
  await pg(page).locator('[data-mk-start]').click();
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await pg(page).getByRole('button', { name: 'اخرج', exact: true }).click();
  await expect(pg(page).locator('[data-mk-start]')).toBeVisible();
  await pg(page).locator('[data-mk-start]').click();
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await expect(pg(page).locator('[data-cw-it-none]')).toHaveCount(0);
  expect(mock.mkt.imageToolsCalls).toBe(1);
});

test('phase ي2: no image tool linked — step 1 keeps the old «موديل الصور»', async ({ page }) => {
  await start(page);
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('#cw-md-post')).toBeVisible();
  await expect(pg(page).locator('[data-cw-it1]')).toHaveCount(0);
});

test('phase ي2 (decision 18): «الإعدادات › الذكاء الاصطناعي › الصور › الأدوات والافتراضي» (was «أدوات الكامبين» — 2026-12-23 decision 11) — the posts\' and carousels\' default saved with the row kept, every tool with its state; «صور المنتجات» beside it', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  mock.settings.push({ section: 'ai', data: { model: 'claude-sonnet-5-5', image_monthly_credits: 300 } });
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const pgS = page.locator('#pg-settings');
  await pgS.getByRole('tab', { name: 'الصور', exact: true }).click();
  await expect(page.locator('[data-is-default]')).toBeVisible();
  await expect(pgS.getByRole('tab', { name: 'الأدوات والافتراضي' }).first()).toHaveAttribute('aria-selected', 'true');
  await expect(pgS.getByRole('button', { name: 'احفظ التعليمات' })).toHaveCount(0);
  const tools = page.locator('[data-is-tools]');
  expect(await tools.locator('[data-is-tool]').evaluateAll((l) => l.map((x) => x.getAttribute('data-is-tool')))).toEqual(['magnific', 'space', 'higgsfield', 'magnific_api', 'cloudflare', 'openai', 'gemini']); // Magnific API a platform with its state (2026-12-23 decision 3)
  await expect(tools.locator('[data-is-tool="gemini"] [data-is-state]')).toHaveAttribute('data-is-state', 'off');
  await expect(tools.locator('[data-is-tool="magnific_api"] [data-is-state]')).toHaveAttribute('data-is-state', 'off');
  await expect(tools.locator('[data-is-tool="openai"] [data-is-state]')).toHaveAttribute('data-is-state', 'on');
  await expect(tools.locator('[data-is-tool="magnific"]')).toContainText('سقف الصور لوحده');
  await expect(page.locator('[data-is-saved]')).toHaveAttribute('data-is-saved', 'none');
  await pick(page, 'is-post-type', 'تصميم بكلام');
  await pick(page, 'is-post-tool', 'OpenAI (GPT Image)');
  await pick(page, 'is-carousel-type', 'بانوراما متقسمة');
  await expect(page.locator('[data-is-kind="carousel"]')).toHaveAttribute('data-is-tool', 'magnific');
  await page.locator('[data-is-save]').click();
  await expect(toast(page)).toContainText('اتحفظ');
  const ai = () => (mock.settings.find((x) => x.section === 'ai') || {}).data || {};
  await expect.poll(() => ai().image_campaign && ai().image_campaign.post).toEqual({ type: 'text', tool: 'openai', model: 'gpt-image-2', res: null });
  expect(ai().image_campaign.carousel).toMatchObject({ type: 'pano', tool: 'magnific' });
  expect(ai().model).toBe('claude-sonnet-5-5'); // the row's other keys kept
  await expect(page.locator('[data-is-saved]')).toHaveAttribute('data-is-saved', 'same');
  // the campaign images' own month caps (Safwat 7 Dec): Magnific credits and Higgsfield dollars, apart from the video's; a bad value refused
  const caps = page.locator('[data-is-caps]'); await expect(caps).toBeVisible();
  await page.fill('#is-cap-magnific', 'كتير'); await caps.locator('[data-is-cap-save]').click();
  await expect(caps).toContainText('اكتب رقم صحيح');
  await page.fill('#is-cap-magnific', '١٥٠٠'); await page.fill('#is-cap-higgsfield', '12.5'); await caps.locator('[data-is-cap-save]').click();
  await expect(toast(page)).toContainText('اتحفظ سقف صور الكامبينات');
  await expect.poll(() => ai().image_caps).toEqual({ magnific: 1500, higgsfield: 12.5 });
  expect(ai().image_campaign.post.tool).toBe('openai'); expect(ai().video_credits).toBeUndefined(); // the video's caps untouched
  // the products' rules are the next sub-tab
  await pgS.getByRole('tab', { name: 'صور المنتجات' }).click();
  await expect(pgS).toContainText('قواعد اللقطات');
});

test('2026-12-23-ai-models-live.md decisions 1–3, 8 and 11: «الصور › الأدوات والافتراضي» — the products\' default (the one picker) saved in settings «ai».image_products; each platform\'s models with their prices and «جديد»; Magnific API «رصيده خلص»; «حدّث القوايم» reads the lists again; «مصادر الذكاء» says where the images start', async ({ page }) => {
  const LIVE_NOW = { linked: ['magnific', 'space', 'higgsfield', 'magnific_api', 'cloudflare'], low: ['magnific_api', 'cloudflare'], news: { higgsfield: ['marketing-studio/image/sunburst'] } };
  await start(page, { mktImageTools: LIVE_NOW });
  mock.imgTools = { linked: ['magnific', 'higgsfield', 'magnific_api'], low: ['magnific_api'], news: LIVE_NOW.news }; // the products' picker (place «products»)
  mock.settings.push({ section: 'ai', data: { model: 'claude-sonnet-5-5' } });
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  const pgS = page.locator('#pg-settings');
  await pgS.getByRole('tab', { name: 'الصور', exact: true }).click();
  const tools = page.locator('[data-is-tools]'); await expect(tools).toBeVisible();
  await expect(tools.locator('[data-is-tool="magnific_api"] [data-is-state]')).toHaveAttribute('data-is-state', 'low');
  await expect(tools.locator('[data-is-tool="magnific_api"]')).toContainText('رصيده خلص');
  await expect(tools.locator('[data-is-tool="cloudflare"] [data-is-state]')).toHaveText('نصيبه النهارده خلص'); // 2026-12-23-imagine.md decision 37: the free one's day
  await expect(tools.locator('[data-is-new="higgsfield"]')).toContainText('1 جديد');
  // a platform's models with their prices from the platform itself and «جديد»
  await tools.locator('[data-is-models="higgsfield"]').click();
  const list = page.locator('[data-is-models-list="higgsfield"]'); await expect(list).toBeVisible();
  const sun = list.locator('[data-is-model="marketing-studio/image/sunburst"]');
  await expect(sun.locator('[data-is-model-new]')).toBeVisible();
  await expect(sun.locator('[data-is-model-price]')).toContainText('$0.04');
  await page.keyboard.press('Escape'); await expect(list).toHaveCount(0);
  // «حدّث القوايم»: the lists read again now (fresh)
  await tools.locator('[data-is-fresh]').click();
  await expect(toast(page)).toContainText('اتقرت القوايم');
  expect(mock.mkt.imageToolsFresh).toBe(1);
  // the products' default: the first linked platform until one is saved, saved with the row's other keys kept
  const card = page.locator('[data-is-prod]'); await expect(card).toBeVisible();
  await expect(card.locator('#is-prod-tool')).toContainText('Magnific (بكريدت الحساب)');
  await expect(card.locator('[data-is-prod-saved]')).toHaveAttribute('data-is-prod-saved', 'none');
  await pick(page, 'is-prod-tool', 'Higgsfield');
  await expect(card.locator('[data-is-prod-saved]')).toHaveAttribute('data-is-prod-saved', 'none');
  await expect(card.locator('[data-mp-price]')).toContainText('صورة واحدة');
  const first = await page.evaluate(() => window.IBImageTools.modelsOf('higgsfield')[0].id);
  await card.locator('[data-is-prod-save]').click();
  await expect(toast(page)).toContainText('اتحفظ — صور المنتجات هتبدأ بـ');
  const ai = () => (mock.settings.find((x) => x.section === 'ai') || {}).data || {};
  await expect.poll(() => ai().image_products).toEqual({ tool: 'higgsfield', model: first });
  expect(ai().model).toBe('claude-sonnet-5-5'); // the row's other keys kept
  await expect(card.locator('[data-is-prod-saved]')).toHaveAttribute('data-is-prod-saved', 'same');
  // «مصادر الذكاء»: the image block says where the products and the new posts start — no company per tool any more
  await pgS.getByRole('tab', { name: 'مصادر الذكاء' }).click();
  const ptr = page.locator('[data-prov="image"]'); await expect(ptr).toBeVisible();
  await expect(ptr.locator('[data-prov-image-products]')).toHaveAttribute('data-prov-image-products', 'higgsfield');
  await expect(ptr).toContainText('صور المنتجات بتبدأ بـ: Higgsfield');
  await expect(ptr.locator('#prov-image-studio')).toHaveCount(0);
  await ptr.locator('[data-prov-image-open]').click();
  await expect(page.locator('[data-is-prod]')).toBeVisible();
});

test('Safwat 7 Dec: «تعديل على الصورة» on a piece of a campaign tool = that tool — its price from the tool (edit: true) before «ولّد بالتعديل», the edit-… image back on its piece', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'magnific');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await pg(page).locator('[data-cw-gen="P1"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect.poll(() => piece('P1').img || '').toMatch(/\/gen-P1-/);
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await pg(page).locator('[data-cw-edit="بوست 1"]').click();
  const dlg = page.locator('.modal[role=dialog]').last();
  await expect(dlg.locator('[data-cw-regen]')).toHaveText(/^ولّد بالتعديل$/); // no API credits on a tool's piece
  await dlg.locator('[data-pin-stage]').click({ position: { x: 40, y: 40 } });
  await dlg.locator('#pin-t-0').fill('خلي المخدة لونها بيج');
  await dlg.locator('[data-cw-regen]').click();
  const q = page.locator('.modal[role=dialog] [data-cw-it-quote="magnific"]');
  await expect(q).toBeVisible(); await expect(q).toContainText('سقف صور الكامبينات');
  expect(mock.mkt.imgQuotes.at(-1)).toMatchObject({ piece: 'P1', tool: 'magnific', edit: true });
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect.poll(() => piece('P1').img || '').toMatch(/\/edit-P1-/);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign_edit').at(-1)).toMatchObject({ tool: 'magnific', piece: 'P1' });
  await expect(toast(page)).toContainText('بالتعديل');
});

// Safwat 12 Dec (the flows' test on the live site — «جرّب الأنواع كلها - و اي مشكلة تظهر ف اي فلو صلحها و كمل»; plan
// 2026-12-06-campaign-media-pass.md decisions 43+): a carousel «سلايدات منفصلة» — no order to say, «توليد الكاروسيل» priced once for
// the cover and its slides then each made alone (no slide the reference of the next — the server's imageRefFiles), one slide alone
test('Safwat 12 Dec: «سلايدات منفصلة» — no order hint; «توليد الكاروسيل» priced once, the cover then each slide made alone; a slide alone', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page, { posts: 0, carousels: 1 });
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pick(page, 'cw-it-carousel-type', 'سلايدات منفصلة');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'apart');
  await expect(pg(page).locator('.page-head h1')).toHaveText('كامبين جديدة'); // a new one, saved as it is made, keeps the word
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const card = pg(page).locator('[data-cw-piece="C1"]');
  await expect(card.locator('[data-cw-it-hint]')).toHaveCount(0); // «متصلة» and «بانوراما» say an order; «منفصلة» has none
  await expect(card.locator('[data-cw-gen-one]')).toHaveCount(5);
  await card.locator('[data-cw-gen="C1"]').click();
  const q = page.locator('.modal[role=dialog] [data-cw-it-quote="magnific"]'); await expect(q).toBeVisible();
  await expect(q).toContainText('× 5'); // one price for the five images
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('اتولد الغلاف و4 صور');
  const calls = mock.mkt.calls.filter((x) => x.action === 'campaign' && x.piece === 'C1');
  expect(calls.map((x) => x.slide)).toEqual([-1, 0, 1, 2, 3]);
  expect(calls.every((x) => x.type === 'apart' && x.tool === 'magnific')).toBe(true);
  expect(mock.mkt.imgQuotes.filter((x) => x.piece === 'C1')).toHaveLength(1);
  await expect.poll(() => /\/gen-C1-/.test(piece('C1').img || '') && (piece('C1').slides || []).every((s, k) => new RegExp('/gen-C1-s' + (k + 1) + '-').test(s.img || ''))).toBe(true);
  // one slide alone made again: one call, that slide
  await card.locator('[data-cw-gen-one="C1:2"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('اتولدت الصورة 3');
  expect(mock.mkt.calls.filter((x) => x.action === 'campaign' && x.piece === 'C1').slice(5).map((x) => x.slide)).toEqual([2]);
});

// the R3 run (Safwat 14 Dec — «جربهم الاتنين على Higgsfield»): Higgsfield had not finished the carousel's cover in its request and «ولّد الكل»
// stopped there — the slides were never asked. An image still on its way is not a refusal: the run goes on with the others, «هات الصورة»
// brings it and nothing asks it twice; «سلايدات متصلة» stops its own chain there (each slide is made from the one before)
const callsOf = (from) => mock.mkt.calls.filter((x) => x.action === 'campaign').slice(from).map((x) => x.piece + ':' + (x.slide == null ? '-' : x.slide));
test('Safwat 14 Dec (the R3 run): an image the tool is still making does not stop «ولّد الكل» — the others are made, «هات الصورة» brings it, nothing asked twice', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page, { posts: 1, carousels: 1 });
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await pick(page, 'cw-it-carousel-type', 'سلايدات منفصلة');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect.poll(() => (made().state.pieces || []).length === 2 && made().state.pieces.every((p) => !!p.idea)).toBe(true); // the texts written on the way in
  mock.mkt.imgPendingWhen = (x) => x.piece === 'C1' && x.slide === -1;
  const from = mock.mkt.calls.filter((x) => x.action === 'campaign').length;
  await pg(page).locator('[data-cw-genall]').click();
  if (await page.locator('[data-ai-go]').isVisible().catch(() => false)) await page.locator('[data-ai-go]').click();
  await expect(page.locator('[data-cw-genall-tool="magnific"]')).toContainText('6 صورة');
  await page.locator('.modal[role=dialog]').getByRole('button', { name: 'ولّد الكل' }).click();
  await expect(toast(page)).toContainText('اتولد الباقي — صورة لسه بتتعمل على الأداة');
  expect(callsOf(from)).toEqual(['P1:-', 'C1:-1', 'C1:0', 'C1:1', 'C1:2', 'C1:3']); // the slides after the cover still on its way
  await expect.poll(() => (piece('C1').slides || []).every((s) => !!s.img) && !!piece('P1').img && !piece('C1').img).toBe(true);
  await expect.poll(() => (piece('C1').pend || {})['-1'] || null).toBeTruthy();
  const card = pg(page).locator('[data-cw-piece="C1"]');
  // «هات الصورة» on the carousel's head (in place of «توليد الكاروسيل» — nothing made twice) and under the cover itself
  await expect(card.locator('[data-cw-fetch="C1:-1"]')).toHaveCount(2);
  await expect(pg(page).locator('[data-cw-genall]')).toHaveCount(0); // nothing left to ask: the cover is on its way
  // «هات الصورة» — the cover on its piece, no second generation
  mock.mkt.imgPendingWhen = null;
  await card.locator('[data-cw-fetch="C1:-1"]').first().click();
  await expect(toast(page)).toContainText('وصلت الصورة');
  await expect.poll(() => piece('C1').img || '').toMatch(/\/gen-C1-cv-/);
  await expect(pg(page).locator('[data-cw-genall]')).toHaveAttribute('data-cw-genall', 'done');
  expect(callsOf(from)).toHaveLength(6);
});

test('Safwat 14 Dec (the R3 run): «سلايدات متصلة» — a cover still on its way stops its own slides (each is made from the one before); «هات الصورة» brings it', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page, { posts: 0, carousels: 1 });
  await pg(page).locator('[role=tab]', { hasText: 'كاروسيل' }).click();
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'chain');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  mock.mkt.imgPendingWhen = (x) => x.piece === 'C1' && x.slide === -1;
  const from = mock.mkt.calls.filter((x) => x.action === 'campaign').length;
  const card = pg(page).locator('[data-cw-piece="C1"]');
  await card.locator('[data-cw-gen="C1"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('لسه بتتعمل');
  await expect(card.locator('[data-cw-fetch="C1:-1"]')).toHaveCount(2);
  expect(callsOf(from)).toEqual(['C1:-1']); // no slide without the one before it
  expect((piece('C1').slides || []).some((s) => !!s.img)).toBe(false);
  mock.mkt.imgPendingWhen = null;
  await card.locator('[data-cw-fetch="C1:-1"]').first().click();
  await expect.poll(() => piece('C1').img || '').toMatch(/\/gen-C1-cv-/);
  expect(callsOf(from)).toEqual(['C1:-1']);
});

// a saved campaign on a model of Magnific's live list (Safwat 12 Dec — the live site's «كاروسيل 1 · الغلاف · تعديل» was priced and made
// on «Google Nano Banana 2.1», the seed's first, under a campaign on «Nano Banana 3»)
const NB9 = { id: 'imagen-nano-banana-9', name: 'Google Nano Banana 9', note: '', refs: 12, res: ['1k', '2k', '4k'], quality: [], ratios: ['1:1', '4:5', '3:4', '9:16', '16:9'], text: true, usd: null };
const C9 = 'c0000000-0000-4000-8000-0000000000b9';
function nbCampaign(model, step, img) {
  const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const state = { w: { goal: 'منتج جديد', idea: 'بوست المخدة', mediaTab: 'post', media: { video: { ...off, size: '9:16', dur: 15, model: 'seedance-2.5' }, post: { count: 1, size: '1080x1350', model, tool: 'magnific', type: 'ref', res: '2k', notes: '', use: [], ref: [] }, carousel: { ...off, slides: 4 } }, extra: off },
    pieces: [{ id: 'P1', kind: 'بوست', n: 1, size: '1080x1350', model, idea: 'المخدة', caption: 'كابشن', title: 'دفا', sub: '', badge: '', ref: [], use: [], img, gen: img ? 1 : 0, approved: false }], sched: {}, rtab: 'post' };
  return { mktCampaigns: [{ id: C9, name: 'بوست المخدة', goal: 'منتج جديد', step, state }], ...(img ? { mktObjects: { [img]: { type: 'image/png' } } } : {}) };
}

test('Safwat 12 Dec: a campaign opened on «المراجعة» names its model from Magnific\'s live list (never the list\'s first), and «تعديل» is priced and made on it', async ({ page }) => {
  await start(page, { mktImageTools: { ...LINKED, live: { magnific: [NB9] } }, ...nbCampaign(NB9.id, 3, C9 + '/gen-P1-a.png') });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C9 + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  await expect(pg(page).locator('.page-head h1')).toHaveText('بوست المخدة'); // its own name on top, not «كامبين جديدة» (the live run)
  const head = pg(page).locator('[data-cw-rev="P1"] .cw-meta');
  await expect(head).toContainText('Google Nano Banana 9'); // the tools' list read on this step too (it was read on step 1 only)
  await expect(head).not.toContainText('Nano Banana 2.1');
  await pg(page).locator('[data-cw-edit="بوست 1"]').click();
  const dlg = page.locator('.modal[role=dialog]').last();
  await dlg.locator('[data-pin-stage]').click({ position: { x: 40, y: 40 } });
  await dlg.locator('#pin-t-0').fill('خلي المخدة لونها بيج');
  await dlg.locator('[data-cw-regen]').click();
  const q = page.locator('.modal[role=dialog] [data-cw-it-quote="magnific"]');
  await expect(q).toBeVisible(); await expect(q).toContainText('Google Nano Banana 9');
  expect(mock.mkt.imgQuotes.at(-1)).toMatchObject({ piece: 'P1', tool: 'magnific', model: NB9.id, edit: true });
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect.poll(() => piece('P1').img || '').toMatch(/\/edit-P1-/);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign_edit').at(-1)).toMatchObject({ tool: 'magnific', pickModel: NB9.id, piece: 'P1' });
});

test('Safwat 12 Dec: a model its tool no longer lists — the head says so, «ولّد» = the server\'s refusal said (pick another), nothing priced or made', async ({ page }) => {
  await start(page, { mktImageTools: { ...LINKED, live: { magnific: [NB9] } }, ...nbCampaign('imagen-gone-9', 2, null) });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C9 + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  await expect(pg(page).locator('[data-cw-piece="P1"] [data-cw-it-pick]')).toHaveAttribute('data-cw-it-pick', 'magnific|imagen-gone-9');
  await expect(pg(page).locator('[data-cw-piece="P1"] .cw-meta')).toContainText('موديل مش متاح دلوقتي');
  await pg(page).locator('[data-cw-gen="P1"]').click();
  await expect(toast(page)).toContainText('الموديل اللي مختاره مش في قايمة Magnific دلوقتي');
  await expect(page.locator('.modal[role=dialog] [data-cw-it-quote]')).toHaveCount(0);
  expect(mock.mkt.calls.filter((c) => c.action === 'campaign')).toEqual([]);
  // step 1: a model of the list picked = the campaign makes images again
  await pg(page).locator('.wstepper .stp-b').first().click();
  await pick(page, 'cw-it-post-model', 'Google Nano Banana 9');
  await expect.poll(() => made().state.w.media.post.model).toBe(NB9.id);
});

test('Safwat 12 Dec: a test campaign\'s «ابعت لـ Magnific» (the Space) says nothing went to Magnific — no «افتح الـ Space»', async ({ page }) => {
  const o = nbCampaign('space', 2, null); const st = o.mktCampaigns[0].state; st.w.media.post.tool = 'space'; st.pieces[0].model = 'space'; st.test = true;
  await start(page, { mktImageTools: LINKED, mktTestMode: true, ...o });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C9 + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  const bar = pg(page).locator('[data-cw-magnific]'); await expect(bar).toBeVisible();
  await bar.locator('[data-cw-mg-send]').click();
  await expect(toast(page)).toContainText('اختبار — مفيش حاجة اتبعتت لـ Magnific');
  expect(mock.mkt.calls.filter((c) => c.action === 'bridge_campaign').pop()).toMatchObject({ test: true, targets: 1 });
  await expect(bar.locator('[data-cw-mg-open]')).toHaveCount(0);
});

// Safwat 12 Dec (the flows' test on the live site): a carousel's picture made again says «نسخة 2» in «المراجعة» — it was drawn as a bar
// across the picture's column (a tag straight in the fields' flex column stretched to its width)
test('Safwat 12 Dec: «نسخة 2» on a carousel\'s cover and picture in «المراجعة» is a tag of its own size, not a bar across the column', async ({ page }) => {
  const C = 'c0000000-0000-4000-8000-0000000000c1'; const img = (n) => C + '/gen-' + n + '.png';
  const off = { count: 0, size: '1080x1350', model: 'seedream-5-pro', notes: '', use: [], ref: [] };
  const slide = (k, v) => ({ idea: 'تفصيلة ' + (k + 1), title: '', sub: '', badge: '', ref: [], use: [], img: img('C1-s' + (k + 1)), approved: false, ...(v ? { v } : {}) });
  const state = { w: { goal: 'منتج جديد', idea: 'كاروسيل المخدة', mediaTab: 'carousel', media: { video: { ...off, size: '9:16', dur: 15, model: 'seedance-2.5' }, post: { ...off }, carousel: { ...off, count: 1, slides: 2 } }, extra: off },
    pieces: [{ id: 'C1', kind: 'كاروسيل', n: 1, size: '1080x1350', model: 'seedream-5-pro', idea: 'المخدة', caption: 'كابشن', title: '', sub: '', badge: '', ref: [], use: [], img: img('C1'), v: 2, gen: 1, approved: false, slides: [slide(0, 2), slide(1)] }],
    sched: {}, rtab: 'carousel' };
  await start(page, { mktCampaigns: [{ id: C, name: 'كاروسيل المخدة', goal: 'منتج جديد', step: 3, state }], mktObjects: Object.fromEntries(['C1', 'C1-s1', 'C1-s2'].map((n) => [img(n), { type: 'image/png' }])) });
  await openMarketing(page);
  await pg(page).locator('[data-mk-open="' + C + '"]').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('المراجعة');
  for (const id of ['C1--1', 'C1-0']) { // the cover and the first picture, both a second take
    const fields = pg(page).locator('[data-cw-rev="' + id + '"] .cw-fields');
    const tag = fields.locator(':scope > .tg', { hasText: 'نسخة 2' }); await expect(tag).toBeVisible();
    // measured again until the page settles (it draws the step once more after it opens — a box read in between came back null, 1 in 12)
    await expect(async () => { const [tb, fb] = [await tag.boundingBox(), await fields.boundingBox()]; expect(!!(tb && fb)).toBe(true); expect(tb.width).toBeLessThan(fb.width / 3); }).toPass({ timeout: 10000 }); // was the column's whole width
  }
  await expect(pg(page).locator('[data-cw-rev="C1-1"] .cw-fields > .tg')).toHaveCount(0); // a first take has none
});

// 2026-12-23-ai-models-live.md decision 12 (the live test of 23 Dec — the linked account's credits all spent): «رصيده خلص» is the
// account's own — the Space on the same link stays «مربوط» — and its test button stays (a read that finds credits takes the state away)
test('2026-12-23-ai-models-live.md decision 12: the Magnific account out of credits says «رصيده خلص» on its card; the Space on its link stays «مربوط»; the test kept', async ({ page }) => {
  await start(page, { mktImageTools: { linked: ['magnific', 'space', 'higgsfield'], low: ['magnific'] } });
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-ai'; });
  await page.locator('#pg-settings').getByRole('tab', { name: 'الصور', exact: true }).click();
  const tools = page.locator('[data-is-tools]'); await expect(tools).toBeVisible();
  await expect(tools.locator('[data-is-tool="magnific"] [data-is-state]')).toHaveAttribute('data-is-state', 'low');
  await expect(tools.locator('[data-is-tool="magnific"]')).toContainText('رصيده خلص');
  await expect(tools.locator('[data-is-tool="space"] [data-is-state]')).toHaveAttribute('data-is-state', 'on');
  await expect(tools.locator('[data-is-test="magnific"]')).toBeVisible();
});

// decision 12 in the campaign: the account refusing for its credits — its own words (no «سقف الشهر»), and «رصيده خلص» beside the tool
// in the piece's menu at once (the refusal itself says it — no new read of the list)
test('2026-12-23-ai-models-live.md decision 12: a campaign image refused for the Magnific account\'s credits — its words, and «رصيده خلص» beside the tool at once', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'magnific');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  mock.mkt.imgFail = 'credits_low'; const reads = mock.mkt.imageToolsCalls;
  await pg(page).locator('[data-cw-gen="P1"]').click();
  await page.locator('.modal[role=dialog]').getByRole('button', { name: /^ولّد/ }).click();
  await expect(toast(page)).toContainText('رصيد كريدت حساب Magnific خلص');
  expect(mock.mkt.imageToolsCalls).toBe(reads);
  await pg(page).locator('.wstepper .stp-b').first().click();
  const tools = await options(page, 'cw-it-post-tool');
  expect(tools.find((t) => t.name === 'Magnific (بكريدت الحساب)')).toMatchObject({ locked: false, hint: 'رصيده خلص' });
  expect(tools.find((t) => t.name === 'Magnific (الـ Space — من غير كريدت)')).toMatchObject({ hint: 'مربوط' });
});

// Safwat 27 Dec («صورة فقط ولا تصميم بكلام — كل حاجة فيهم حالة مختلفة واعدادات مختلفة» · «نفس الكلام بس الكلام اختياري»)
test('27 Dec: «تصميم بكلام» its optional words and «مكان الكلام»; «صورة فقط» no words; each type keeps its own tool and model', async ({ page }) => {
  await start(page, { mktImageTools: LINKED });
  await openMarketing(page);
  await newCampaign(page);
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'text');
  await pick(page, 'cw-it-post-tool', 'OpenAI (GPT Image)');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  // each type its own tool: «صورة فقط» on Higgsfield, «تصميم بكلام» back on OpenAI as it was
  await pick(page, 'cw-it-post-type', 'صورة فقط');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it-type', 'ref');
  await pick(page, 'cw-it-post-tool', 'Higgsfield');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'higgsfield');
  await pick(page, 'cw-it-post-type', 'تصميم بكلام');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await pick(page, 'cw-it-post-type', 'صورة فقط');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'higgsfield');
  await pick(page, 'cw-it-post-type', 'تصميم بكلام');
  await expect(pg(page).locator('[data-cw-it1]')).toHaveAttribute('data-cw-it1', 'openai');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('.wstepper .stp-cur')).toContainText('البناء');
  // the words: optional, with where they sit
  await expect(pg(page).locator('#b-P1-t')).toBeVisible();
  await expect(pg(page).locator('[data-cw-piece="P1"]')).toContainText('عنوان رئيسي (اختياري)');
  await pick(page, 'b-P1-pos', 'تحت');
  await expect.poll(() => piece('P1').textPos).toBe('bottom');
  await pg(page).locator('#b-P1-t').fill('دفا الشتا'); await pg(page).locator('#b-P1-t').blur();
  await expect.poll(() => piece('P1').title).toBe('دفا الشتا');
  // «صورة فقط»: no word fields — what was written stays on the piece for «تصميم بكلام»
  await pg(page).locator('.wstepper .stp-b').first().click();
  await pick(page, 'cw-it-post-type', 'صورة فقط');
  await pg(page).locator('.cp-next').click();
  await expect(pg(page).locator('[data-cw-no-words="P1"]')).toBeVisible();
  await expect(pg(page).locator('#b-P1-t')).toHaveCount(0);
  expect(piece('P1').title).toBe('دفا الشتا');
});
