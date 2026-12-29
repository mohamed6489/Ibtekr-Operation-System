import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { addDays, cairoDay } from './cairo.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md decision 36: what the shoppers meet, set by the team in the panel — «الزراير»
// (app/js/pages/imagine/buttons-page.js: which product pages carry which button, their words, look and place, with a product's page drawn
// beside them by the store's own code) and «الصور والتكلفة» (pictures.js: the two picture tools, the week's number and what it can cost).
const ADMIN = 'admin.dev@ibtekr.local', EDITOR = 'accounts.dev@ibtekr.local'; // the second is made an editor in its test: no page of the products or the marketing is hers
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function open(page, hash, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.goto('/imagine-admin.html#' + hash);
  await expect(page.locator(hash === 'admin-ai' ? '#px' : '#bp')).toBeVisible();
}
const saved = () => (mock.imagine.adminCalls || []).filter((c) => c[0] === 'imagine_settings_set').map((c) => c[1].p);
const pick = (page, id) => page.locator('label', { has: page.locator('#' + id) }).click(); // a choice is pressed by its picture and its word
const shot = (page) => page.locator('#bpShot button[data-imagine]'); // the preview's buttons (the store's own drawing, in its shadow)
const LAMP = 4112001, BED = 170390, SOFA = 173671;

test('«الزراير»: for every piece, a category, or one product — the nearest word wins, and the number of pieces follows as it is chosen', async ({ page }) => {
  await open(page, 'admin-buttons'); const tag = page.locator('#bpOn .tag');
  await expect(page.locator('.ptabs a[aria-current="page"]')).toHaveText(/الزراير/); await expect(page.locator('.page-h h1')).toHaveText('الزراير');
  await expect(page.locator('#bp-on')).not.toBeChecked(); await expect(tag).toHaveText('مقفولة — العميل مش شايفها.'); await expect(page.locator('#bpBar')).toBeHidden();
  await page.locator('#bp-on').check(); await expect(tag).toHaveText(/مفيش منتجات مختارة لسه/); await expect(page.locator('#bpBar')).toBeVisible();
  // every piece of the home the store sells now: seven — not the one that ran out, not the one off the site
  await expect(page.locator('#bpAllN')).toHaveText('(٧)');
  await page.selectOption('#bp-all', 'room'); await expect(tag).toHaveText('ظاهرة على ٧ منتج');
  await expect(page.locator('#bpOn .callout')).toHaveCount(0); // «ابني أوضتك» needs no picture tool
  // the furniture both, and «Beds» inside it none
  await expect(page.locator('#bp-c-241 option').first()).toHaveText('زي اللي فوقه — «ابني أوضتك» بس');
  await page.selectOption('#bp-c-241', 'both'); await expect(tag).toHaveText('ظاهرة على ٧ منتج');
  await expect(page.locator('#bpOn .callout')).toContainText('«جرّب منتجك» مش هيظهر للعميل لحد ما تختار أداة صور العملاء'); await expect(page.locator('#bpOn .callout a')).toHaveAttribute('href', '#admin-ai');
  await page.locator('#bp-t-241').click(); await expect(page.locator('#bp-c-5301 option').first()).toHaveText('زي اللي فوقه — الاتنين');
  await page.selectOption('#bp-c-5301', 'none'); await expect(tag).toHaveText('ظاهرة على ٦ منتج');
  await page.locator('#bp-t-241').click(); await expect(page.locator('.bp-c', { has: page.locator('#bp-c-241') })).toContainText('جواه أقسام ليها اختيارها'); // closed: still said
  // one product, found by its name: its own word over its category's
  await page.fill('#bpQ', 'خيزران'); await expect(page.locator('[data-bp-add]')).toHaveCount(2);
  await page.locator(`[data-bp-add="${LAMP}"]`).click(); await expect(page.locator(`#bp-p-${LAMP}`)).toHaveValue('both'); await expect(page.locator(`[data-bp-add="${LAMP}"]`)).toContainText('في القايمة');
  await page.selectOption(`#bp-p-${LAMP}`, 'none'); await expect(tag).toHaveText('ظاهرة على ٥ منتج');
  await page.fill('#bpQ', 'سرير'); await page.locator(`[data-bp-add="${BED}"]`).click(); await page.selectOption(`#bp-p-${BED}`, 'piece'); await expect(tag).toHaveText('ظاهرة على ٦ منتج');
  await page.locator(`[data-bp-unprod="${BED}"]`).click(); await expect(page.locator(`#bp-p-${BED}`)).toHaveCount(0); await expect(tag).toHaveText('ظاهرة على ٥ منتج');
  await page.fill('#bpQ', 'مفيش كده'); await expect(page.locator('#bpHits')).toContainText('مفيش قطعة بالاسم ده');
  // nothing reached the server before «احفظ»; then only what was chosen
  expect(saved()).toHaveLength(0);
  await page.locator('#bp-save').click(); await expect(page.locator('#bpBar')).toBeHidden();
  expect(saved()).toHaveLength(1); expect(saved()[0].buttons).toMatchObject({ on: true, all: 'room', cats: { 241: 'both', 5301: 'none' }, products: { [LAMP]: 'none' } });
  await page.reload(); await expect(tag).toHaveText('ظاهرة على ٥ منتج'); await expect(page.locator('#bp-c-241')).toHaveValue('both');
});

test('«الزراير»: the words, the colour, the shape and the place show at once on a product\'s page; «ارجع للمحفوظ»; leaving asks', async ({ page }) => {
  mock.imagine.cfg = { buttons: { on: true, all: 'both' } };
  await open(page, 'admin-buttons');
  await expect(shot(page)).toHaveCount(2); await expect(shot(page).first()).toHaveText('جرّبها في أوضتك'); await expect(shot(page).nth(1)).toHaveText('ابني أوضتك حواليها');
  // the words: a change is on the preview as it is typed; an angle bracket is never taken, and the last letters are counted
  await page.fill('#bp-piece-text-ar', 'شوفها <b>عندك'); await expect(page.locator('#bp-piece-text-ar')).toHaveValue('شوفها bعندك');
  await page.fill('#bp-piece-text-ar', 'شوفها في أوضتك'); await expect(shot(page).first()).toHaveText('شوفها في أوضتك');
  await page.fill('#bp-piece-text-en', 'See this piece standing in your own room'); await expect(page.locator('#bp-piece-text-en-c')).toHaveText('٤٠ / ٤٠');
  await page.locator('[data-bp-lang="en"]').click(); await expect(shot(page).first()).toHaveText('See this piece standing in your own room'); await page.locator('[data-bp-lang="ar"]').click();
  await page.fill('#bp-piece-text-en', ''); // empty = the word it started with
  // the colour, the icon, the shape, the size, one over the other, a line under them
  await pick(page, 'bp-piece-look-gold'); await expect(shot(page).first()).toHaveClass('k-gold');
  await expect(shot(page).first().locator('svg')).toHaveCount(1); await page.locator('#bp-piece-icon').uncheck(); await expect(shot(page).first().locator('svg')).toHaveCount(0);
  await pick(page, 'bp-shape-round'); await page.locator('#bp-size-l').click(); await page.locator('#bp-layout-stack').click(); await expect(page.locator('#bpShot .b')).toHaveClass('b l-stack s-round z-l');
  await page.fill('#bp-note-ar', 'شوفها قبل ما تشتري'); await expect(page.locator('#bpShot .w p')).toHaveText('شوفها قبل ما تشتري');
  // the place: before «أضف للسلة», under the price, on the picture
  const where = () => page.evaluate(() => { const s = document.querySelector('#bpShot .bp-slot'), a = document.querySelector('#bpShot .bps-c').getBoundingClientRect(), r = s.getBoundingClientRect(); return s.closest('.bps-pic') ? 'gallery' : r.bottom <= a.top + 1 ? 'before' : 'after'; });
  expect(await where()).toBe('after'); await pick(page, 'bp-place-before'); await expect.poll(where).toBe('before'); await pick(page, 'bp-place-gallery'); await expect.poll(where).toBe('gallery'); await pick(page, 'bp-place-price'); await expect.poll(where).toBe('before');
  // the same page on a computer, and back by Escape
  await page.locator('[data-bp-pv="desktop"]').click(); await expect(page.locator('#bpPv')).toHaveClass(/big/); await expect(page.locator('#bpShot .bps')).toHaveClass(/wide/); await page.keyboard.press('Escape'); await expect(page.locator('#bpPv')).not.toHaveClass(/big/);
  // another product of the ones that carry them
  const name = await page.locator('#bpWhat b').innerText(); await page.locator('#bpNext').click(); await expect(page.locator('#bpWhat b')).not.toHaveText(name);
  // leaving with a change asks: stay by saving, or drop it
  await page.locator('.ptabs a', { hasText: 'نظرة عامة' }).click(); await expect(page.locator('.sheet.ask')).toContainText('الزراير على الموقع لسه بالشكل القديم'); await page.locator('.sheet.ask [data-close]').first().click(); await expect(page).toHaveURL(/#admin-buttons$/);
  await expect(page.locator('#bp-note-ar')).toHaveValue('شوفها قبل ما تشتري');
  await page.locator('.ptabs a', { hasText: 'نظرة عامة' }).click(); await page.locator('.sheet.ask [data-lv="save"]').click(); await expect(page).toHaveURL(/#admin-overview$/);
  expect(saved()).toHaveLength(1); expect(saved()[0].buttons).toMatchObject({ place: 'price', layout: 'stack', shape: 'round', size: 'l', piece: { text: { ar: 'شوفها في أوضتك' }, look: 'gold', icon: false }, note: { ar: 'شوفها قبل ما تشتري' } });
  // and a change put back to what is saved leaves nothing to ask about
  await page.goto('/imagine-admin.html#admin-buttons'); await page.fill('#bp-room-text-ar', 'غيّرها'); await page.locator('[data-bp-undo]').click(); await expect(page.locator('#bpBar')).toBeHidden(); await expect(page.locator('#bp-room-text-ar')).toHaveValue('ابني أوضتك حواليها');
  await page.locator('.ptabs a', { hasText: 'التصميمات' }).click(); await expect(page).toHaveURL(/#admin-library$/); expect(saved()).toHaveLength(1);
});

test('«الزراير»: what the customers did with them, the store\'s one line and the links — copied whole', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const d = addDays(cairoDay(), -2), s = (kind, key, n) => ({ day: d, kind, key, n });
  mock.imagine.stats = [s('try', '', 9), s('try', String(SOFA), 6), s('try', String(LAMP), 2), s('made', String(SOFA), 5), s('cart_piece', String(SOFA), 3), s('studio', '', 11), s('cart_room', '', 4)];
  mock.imagine.cfg = { buttons: { on: true, all: 'both' }, room_week: 100, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' } }; mock.imgTools = { linked: ['gemini'] };
  await open(page, 'admin-buttons');
  await expect(page.locator('#bpPiece')).toContainText('١٧ فتحوها · ٥ صورة · ٣ ضافوا للعربة'); await expect(page.locator('#bpRoom')).toContainText('١١ فتحوها · ٤ ضافوا للعربة');
  await expect(page.locator('#bpTop .bar')).toHaveText([/كنبة بامبو عسلي\s*٦/, /أباجورة خيزران\s*٢/]);
  await expect(page.locator('#bpOn .callout')).toHaveCount(0); // the shoppers' pictures are open: nothing to warn about
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await page.getByRole('button', { name: 'انسخ السطر' }).click(); await expect.poll(copied).toBe('<script src="https://operation-system.ibtekr.club/imagine-buttons.js" data-cfasync="false" data-no-minify="1" nowprocket defer></' + 'script>');
  const links = page.locator('.bp-links .row.between').first(); await links.getByRole('button', { name: 'العربي' }).click(); await expect.poll(copied).toBe('https://ibtekr.club/ar/#imagine-piece'); await links.getByRole('button', { name: 'جوه الموقع' }).click(); await expect.poll(copied).toBe('#imagine-piece');
});

test('«الصور والتكلفة»: the designs\' tool with its price; the shoppers\' tool opens on a hundred a week and says the most it can cost; closing it', async ({ page }) => {
  mock.imgTools = { linked: ['gemini', 'higgsfield'], paused: { openai: '2099-01-01T00:00:00Z' }, prices: { higgsfield: { 'marketing-studio/image/sunburst': 0.17 } } };
  await open(page, 'admin-ai'); const card = page.locator('#pxShop'); await expect(page.locator('.stabs a[aria-current="page"]')).toHaveText(/الصور والتكلفة/);
  // a tool that is not linked says so and cannot be chosen
  await expect(page.locator('#px-tool option', { hasText: 'OpenAI' })).toHaveText(/موقوفة مؤقتًا/); await expect(page.locator('#px-tool option', { hasText: 'OpenAI' })).toBeDisabled(); await expect(page.locator('#px-shop option')).toHaveCount(4);
  await page.selectOption('#px-tool', 'higgsfield'); await expect(page.locator('#px-model')).toBeVisible();
  await page.selectOption('#px-model', 'marketing-studio/image/sunburst'); await expect(page.locator('#pxTeam')).toContainText('$0.17');
  // the shoppers': closed until a tool is chosen; then a hundred a week, four for one visitor in an hour
  await expect(card.locator('.tag').first()).toHaveText('مقفولة'); await expect(page.locator('#px-week')).toHaveCount(0);
  await page.selectOption('#px-shop', 'gemini'); await expect(page.locator('#px-smodel')).toHaveValue('gemini-nano-banana-3'); await expect(page.locator('#px-week')).toHaveValue('100'); await expect(page.locator('#px-each')).toHaveValue('4');
  await expect(page.locator('#px-cost')).toHaveText('$3.40'); await expect(card).toContainText('والعميل الواحد ليه ١٢ في اليوم بالكتير');
  await page.fill('#px-week', '250'); await page.locator('#px-week').blur(); await expect(page.locator('#px-cost')).toHaveText('$8.50');
  await page.fill('#px-each', '99'); await page.locator('#px-each').blur(); await expect(page.locator('#px-each')).toHaveValue('20'); await page.fill('#px-each', '3'); await page.locator('#px-each').blur();
  await expect(card.locator('.tag').first()).toHaveText('مقفولة'); // still what the server has
  await page.locator('#pxSave').click(); await expect(card.locator('.tag').first()).toHaveText('شغّالة'); await expect(page.locator('#pxBar')).toBeHidden();
  expect(saved()).toEqual([{ ai: { tool: 'higgsfield', model: 'marketing-studio/image/sunburst' }, shop_ai: { tool: 'gemini', model: 'gemini-nano-banana-3' }, room_week: 250, shop_each: 3 }]);
  // what the week used so far
  mock.imagine.shopUsed = 40; await page.reload(); await expect(card).toContainText('٤٠ من ٢٥٠');
  // closed again: no tool, no number — and the shoppers' button goes with it
  await page.selectOption('#px-shop', ''); await expect(page.locator('#px-week')).toHaveCount(0); await page.locator('#pxSave').click(); await expect(card.locator('.tag').first()).toHaveText('مقفولة');
  expect(saved()[1]).toEqual({ shop_ai: null, room_week: 0 });
});

test('«الصور والتكلفة»: a tool that stopped is said where it matters — here, on the overview and beside the button; «جرّب تاني» when the tools could not be read', async ({ page }) => {
  mock.imagine.cfg = { room_week: 100, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' }, buttons: { on: true, all: 'piece' } }; mock.imgTools = { linked: ['higgsfield'] };
  await open(page, 'admin-ai'); const card = page.locator('#pxShop');
  await expect(card.locator('.tag').first()).toContainText('مش مربوطة'); await expect(card.locator('.callout')).toContainText('لسه مش مربوطة — حط مفتاحها في «الربط بالمنصات»'); await expect(card.locator('.callout a')).toHaveCount(2); await expect(card.locator('.callout a').first()).toHaveAttribute('href', 'index.html#settings-integrations');
  await page.goto('/imagine-admin.html#admin-buttons'); await expect(page.locator('#bpOn .callout')).toContainText('مش هيعمل صور للعميل'); await expect(page.locator('#bpOn .callout')).toContainText('مش مربوطة');
  await page.goto('/imagine-admin.html#admin-overview'); await expect(page.locator('.main')).toContainText('مش مربوطة');
  // the read itself fails once: said, with a way to ask again
  let fail = true; await page.route('**/functions/v1/ai-images', async (r) => { const b = r.request().postDataJSON() || {}; if (fail && b.action === 'image_tools') return r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"error":"server"}' }); return r.fallback(); });
  await page.goto('/imagine-admin.html#admin-ai'); await page.reload(); await expect(page.locator('#pxErr')).toContainText('مقدرناش نقرا الأدوات المربوطة'); fail = false; await page.locator('#pxAgain').click(); await expect(page.locator('#pxErr .callout')).toHaveCount(0);
});

test('«الصور والتكلفة»: none of the shoppers\' three tools was ever linked = closed, and the way to open it is said: the free one, where the paid one\'s key is made, where a key goes', async ({ page }) => {
  mock.imgTools = { linked: ['higgsfield'] }; await open(page, 'admin-ai'); const say = page.locator('#pxShop .callout');
  await expect(page.locator('#px-shop')).toHaveValue(''); for (const t of ['cloudflare', 'gemini', 'openai']) await expect(page.locator(`#px-shop option[value="${t}"]`)).toBeDisabled();
  await expect(say).toContainText('حط مفتاح واحدة منهم في «الربط بالمنصات»'); await expect(say).toContainText('Cloudflare مجانية بنصيب كل يوم'); await expect(say).toContainText('مالهاش باقة مجانية');
  await expect(say.locator('a').first()).toHaveAttribute('href', 'index.html#settings-integrations'); await expect(say.locator('a').nth(1)).toHaveAttribute('href', 'https://aistudio.google.com/apikey');
  // linked meanwhile: the words go and the tool can be chosen
  mock.imgTools = { linked: ['higgsfield', 'gemini'] }; await page.reload(); await expect(page.locator('#px-shop option[value="gemini"]')).toBeEnabled(); await expect(say).toHaveCount(0);
  // the only one with a key is stopped for a while: that is what is said, not «no key»
  mock.imgTools = { linked: ['higgsfield'], paused: { cloudflare: '2099-01-01T00:00:00Z' } }; await page.reload(); await expect(say).toContainText('Cloudflare موقوفة مؤقتًا');
});

// decision 37 (Safwat, 29 Dec: «ضيف Cloudflare المجانية»): a tool with no price, a share of the day the account shares with the designs' own pictures
test('«الصور والتكلفة»: Cloudflare for the shoppers — free, the day\'s share and how many pieces a picture takes are said, and it is saved like the others', async ({ page }) => {
  mock.imgTools = { linked: ['cloudflare', 'higgsfield'] }; await open(page, 'admin-ai'); const card = page.locator('#pxShop');
  await expect(page.locator('#px-shop option[value="cloudflare"]')).toBeEnabled(); await expect(page.locator('#px-shop option').nth(1)).toHaveText('Cloudflare (FLUX — مجاني)'); // the linked one first
  await page.selectOption('#px-shop', 'cloudflare'); await expect(page.locator('#px-smodel')).toHaveValue('flux-2-klein-4b'); await expect(page.locator('#px-smodel option[value="flux-1-schnell"]')).toBeDisabled(); // it draws from words only
  await expect(page.locator('#px-week')).toHaveValue('100'); await expect(page.locator('#px-cost')).toHaveText('مجاني'); await expect(card).not.toContainText('$');
  await expect(page.locator('#px-refs')).toHaveText('الموديل ده بياخد ٤ صور في المرة: صورة الأوضة و٣ قطع بالكتير — التصميم الأكبر بتظهر فيه القطع الأساسية بس.');
  await expect(page.locator('#px-free')).toContainText('نصيب Cloudflare المجاني بيتجدد كل يوم الساعة'); await expect(page.locator('#px-free')).toContainText(/الساعة [٢٣] ص: من ٤٠ لـ ٦٠ صورة تقريبًا/); await expect(page.locator('#px-free')).toContainText('Workers Paid');
  await page.locator('#pxSave').click(); await expect(card.locator('.tag').first()).toHaveText('شغّالة');
  expect(saved()).toEqual([{ shop_ai: { tool: 'cloudflare', model: 'flux-2-klein-4b' }, room_week: 100 }]);
  // a tool with a price takes more photos: its own words come back
  mock.imgTools = { linked: ['cloudflare', 'gemini'] }; await page.reload(); await page.selectOption('#px-shop', 'gemini'); await expect(page.locator('#px-cost')).toHaveText('$3.40'); await expect(page.locator('#px-refs')).toHaveCount(0); await expect(page.locator('#px-free')).toHaveCount(0);
  // the designs' pictures by it: free too, no price to say
  await page.selectOption('#px-tool', 'cloudflare'); await expect(page.locator('#pxTeam')).toContainText('الصورة مجانية من نصيب Cloudflare كل يوم'); await expect(page.locator('#pxTeam')).not.toContainText('$');
});

test('«الصور والتكلفة»: Cloudflare\'s share of the day used up — said as that, with the hour it comes back, here, on the overview and beside the button; never «charge it»', async ({ page }) => {
  mock.imagine.cfg = { room_week: 100, shop_ai: { tool: 'cloudflare', model: 'flux-2-klein-4b' }, buttons: { on: true, all: 'piece' } }; mock.imgTools = { linked: ['cloudflare'], low: ['cloudflare'] };
  await open(page, 'admin-ai'); const card = page.locator('#pxShop');
  await expect(card.locator('.tag').first()).toHaveText('Cloudflare نصيبها النهارده خلص'); await expect(card.locator('.callout')).toHaveText(/^نصيب Cloudflare المجاني النهارده خلص — الصور بترجع لوحدها الساعة [٢٣] ص\.$/); await expect(card).not.toContainText('اشحن');
  await page.goto('/imagine-admin.html#admin-buttons'); await expect(page.locator('#bpOn .callout')).toContainText('Cloudflare نصيبها النهارده خلص');
  await page.goto('/imagine-admin.html#admin-overview'); await expect(page.locator('.main')).toContainText('Cloudflare نصيبها النهارده خلص');
  // the next day: nothing to press
  mock.imgTools = { linked: ['cloudflare'] }; await page.goto('/imagine-admin.html#admin-ai'); await page.reload(); await expect(card.locator('.tag').first()).toHaveText('شغّالة'); await expect(card.locator('.callout')).toHaveCount(0);
});

test('«الصور والتكلفة»: an editor who is not the admin chooses the designs\' tool only — what the shoppers\' pictures cost is there to read', async ({ page }) => {
  mock.imagine.editors = { accounts: ['manager', 'employee', 'viewer'] }; mock.imagine.cfg = { room_week: 100, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' } }; mock.imgTools = { linked: ['gemini', 'higgsfield'] };
  await open(page, 'admin-ai', EDITOR);
  await expect(page.locator('#px-shop')).toBeDisabled(); await expect(page.locator('#px-week')).toBeDisabled(); await expect(page.locator('#pxShop')).toContainText('دي للأدمن بس');
  await page.selectOption('#px-tool', 'gemini'); await page.locator('#pxSave').click(); await expect(page.locator('#pxBar')).toBeHidden();
  expect(saved()).toHaveLength(1); expect(Object.keys(saved()[0])).toEqual(['ai']); expect(saved()[0].ai.tool).toBe('gemini');
});

for (const [w, h] of [[390, 844], [820, 1180]]) {
  test.describe(w + 'px under a finger', () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    test(`«الزراير» and «الصور والتكلفة» on ${w}px: nothing wider than the screen, the preview one press away, every press 44px`, async ({ page }) => {
      mock.imagine.cfg = { buttons: { on: true, all: 'both', cats: { 241: 'piece' }, products: { [LAMP]: 'none' } }, room_week: 100, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' } }; mock.imgTools = { linked: ['gemini', 'higgsfield'] };
      await open(page, 'admin-buttons');
      // the height a finger has: the control's own, or the switch it stands in when the press reaches its edges
      const small = () => page.evaluate(() => [...document.querySelectorAll('.main button, .main select, .main input:not([type=radio]):not([type=checkbox]):not([type=file]), .main a.btn')].filter((e) => {
        const seg = e.closest('.seg'); if (seg) { seg.scrollIntoView({ block: 'center' }); const b = seg.getBoundingClientRect(), r = e.getBoundingClientRect(), at = (y) => e.contains(document.elementFromPoint(r.left + r.width / 2, y)); if (b.height >= 43.5 && at(b.top + 2) && at(b.bottom - 2)) return false; }
        const r = e.getBoundingClientRect(); return r.width && r.height && r.height < 43.5; }).map((e) => (e.id || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().height)));
      const over = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      expect(await over()).toBeLessThanOrEqual(0); expect(await small()).toEqual([]);
      const see = page.locator('[data-bp-pane="see"]'); if (await see.isVisible()) { await expect(page.locator('#bpShot')).toBeHidden(); await see.tap(); }
      await expect(shot(page).first()).toBeVisible(); expect(await over()).toBeLessThanOrEqual(0); expect(await small()).toEqual([]);
      await page.goto('/imagine-admin.html#admin-ai'); await expect(page.locator('#px-week')).toBeVisible(); expect(await over()).toBeLessThanOrEqual(0); expect(await small()).toEqual([]);
    });
  });
}
