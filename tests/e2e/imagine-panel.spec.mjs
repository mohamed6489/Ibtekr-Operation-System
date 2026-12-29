import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md decisions 21 and 35: the team's panel (app/imagine-admin.html) on the system's session — its
// four places (نظرة عامة · التصميمات · الزراير · الإعدادات), the library, the ready designs, the discount; every edit written back through
// IBImagineData (imagineAdminRoute). The editor's four steps: imagine-editor.spec.mjs; «الزراير» and «الصور والتكلفة»: imagine-panel-shop.spec.mjs.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const calls = (fn) => (mock.imagine.adminCalls || []).filter((c) => c[0] === fn).map((c) => c[1]);
// a question of the panel's own (never the browser's box): its words, then the answer
async function answer(page, yes = true) { const box = page.locator('.sheet.ask'); await expect(box).toBeVisible({ timeout: 30000 }); const text = await box.innerText(); await box.locator(`[data-ask="${yes ? 1 : 0}"]`).click(); return text; }
const place = (page, name) => page.locator('.ptabs a', { hasText: name });

test('the panel: four places — the overview says what is missing, the settings are one page of cards, every old address still opens', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html');
  await expect(page).toHaveURL(/#admin-overview$/);
  await expect(page.locator('.ptabs a')).toHaveText([/نظرة عامة/, /التصميمات/, /الزراير/, /الإعدادات/]);
  await expect(page.locator('.kpis .kpi').first()).toContainText('٤'); // the four published (Arabic digits)
  // what is missing: each line goes to its page
  await expect(page.locator('.main')).toContainText('جاهز للعملاء؟');
  await page.locator('.main a[href="#admin-links"]').first().click();
  await expect(place(page, 'الإعدادات')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.stabs a[aria-current="page"]')).toHaveText(/اللينكات/);
  // «الإعدادات»: the cards of its six tabs
  await place(page, 'الإعدادات').click();
  await expect(page.locator('.hub a')).toHaveText([/الواجهة الرئيسية/, /الأسئلة والستايلات/, /المقاسات والأقسام/, /البيع والخصم/, /الصور والتكلفة/, /اللينكات/]);
  // the addresses the panel had before: each opens on its place
  for (const [old, area, h1] of [['queue', 'التصميمات', 'التصميمات'], ['library', 'التصميمات', 'التصميمات'], ['commerce', 'الإعدادات', 'بيانات البيع'], ['mapping', 'الإعدادات', 'الأقسام لكل غرفة'], ['palettes', 'الإعدادات', 'ألوان كل ستايل'], ['rules', 'الإعدادات', 'المقاسات والعدد'], ['questions', 'الإعدادات', 'الأسئلة والاختيارات'], ['ai', 'الإعدادات', 'الصور والتكلفة'], ['buttons', 'الزراير', 'الزراير']]) {
    await page.goto('/imagine-admin.html#admin-' + old);
    await expect(place(page, area), old).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.page-h h1'), old).toHaveText(h1);
  }
});

test('«التصميمات»: cards found by name, piece, room and state; one hidden from its ⋮; many published or hidden together', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html#admin-library');
  const cards = page.locator('.lbc'); await expect(cards).toHaveCount(5);
  await expect(page.locator('[data-lb-st]')).toHaveText([/الكل ٥/, /منشور ٤/, /مسودة ١/]);
  await page.locator('[data-lb-st="draft"]').click(); await expect(cards).toHaveCount(1); await expect(cards).toContainText('مسودة');
  await page.locator('[data-lb-st="all"]').click();
  await page.fill('#lbQ', 'خيزران'); await expect(cards).toHaveCount(1); await expect(cards).toContainText('صالة بوهو دافية'); // by a piece inside it
  await page.fill('#lbQ', 'مفيش كده'); await page.locator('[data-lb-clear]').click(); await expect(cards).toHaveCount(5);
  await page.selectOption('#lbRoom', 'bedroom'); await expect(cards).toHaveCount(1); await page.selectOption('#lbRoom', 'all');
  // ⋮ of a card: whole on the screen, by the keyboard too, and closed by Escape
  const boho = cards.filter({ hasText: 'صالة بوهو دافية' });
  await boho.locator('[data-menu]').click(); await expect(page.locator('.menu button')).toHaveText(['شوفه زي العميل', 'اعمل نسخة', 'اخفيه من الصفحة', 'احذفه']);
  expect(await page.evaluate(() => [...document.querySelectorAll('.menu button')].every((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }))).toBe(true);
  await page.keyboard.press('Escape'); await expect(page.locator('.menu')).toHaveCount(0);
  await boho.locator('[data-menu]').click(); await page.locator('.menu [data-act=hide]').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(1);
  expect(calls('imagine_look_save')[0].p).toMatchObject({ title: 'صالة بوهو دافية', status: 'hidden' });
  // two picked: published together — the one with no pieces the store sells is said, not published
  await page.locator('[data-lb-st="hidden"]').click(); await expect(cards).toHaveCount(1); await page.locator('[data-lb-st="all"]').click();
  await boho.locator('[data-lb-sel]').check(); await cards.filter({ hasText: 'أوضة نوم طبيعية' }).locator('[data-lb-sel]').check();
  await expect(page.locator('#lbBar')).toContainText('تصميمين');
  await page.locator('[data-lb-set="pub"]').click();
  await expect.poll(() => mock.imagine.looks.find((l) => l.title === 'صالة بوهو دافية').status).toBe('pub');
  await page.locator('[data-lb-none]').click(); await expect(page.locator('#lbBar')).toBeHidden();
  // deleted only after its question
  const n = mock.imagine.looks.length; await cards.filter({ hasText: 'مسودة' }).locator('[data-menu]').click(); await page.locator('.menu [data-act=del]').click();
  expect(await answer(page, false)).toContain('تحذف «مسودة»؟'); expect(mock.imagine.looks).toHaveLength(n);
  await cards.filter({ hasText: 'مسودة' }).locator('[data-menu]').click(); await page.locator('.menu [data-act=del]').click(); await answer(page);
  await expect.poll(() => mock.imagine.looks.length).toBe(n - 1); await expect(cards).toHaveCount(4);
});

test('«البيع والخصم»: fixed values on the cart — refused when out of order, saved with the site\'s coupons; leaving with changes asks', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html#admin-settings');
  await page.locator('.hub a', { hasText: 'البيع والخصم' }).click();
  // decision 16: fixed values on the cart → settings «sell».tiers, then the site's coupons brought up to date
  await expect(page.locator('.disc-row')).toHaveCount(3);
  await expect(page.locator('.disc-code code').first()).toHaveText('imagine-10000');
  await page.fill('#dpct-0', '6');
  await page.fill('#dmin-1', '5000'); // smaller than the row before → refused on the page
  await expect(page.locator('.disc-err')).toBeVisible();
  await expect(page.locator('#discSave')).toBeDisabled();
  await page.fill('#dmin-1', '25000');
  await page.locator('#discAdd').click();
  await expect(page.locator('.disc-row')).toHaveCount(4);
  // to another page with the changes: the question, then back to them
  await place(page, 'نظرة عامة').click();
  await expect(page.locator('.sheet.ask')).toContainText('فيه تغييرات لسه ماتحفظتش');
  await page.keyboard.press('Escape'); await expect(page.locator('.sheet')).toHaveCount(0); await expect(page.locator('#dpct-0')).toHaveValue('6');
  await page.locator('#discSave').click();
  await expect.poll(() => calls('imagine_settings_set').map((b) => b.p).filter((p) => p.sell).length).toBeGreaterThan(0);
  const set = calls('imagine_settings_set').map((b) => b.p).find((p) => p.sell);
  expect(set.sell.tiers.map((t) => [t.min, t.pct])).toEqual([[10000, 6], [25000, 8], [40000, 12], [80000, 15]]);
  await expect.poll(() => mock.imagine.couponCalls || 0).toBeGreaterThan(0);
  await expect(page.locator('.admin')).toContainText('اتحدّثت');
  // saved: nothing to ask
  await place(page, 'نظرة عامة').click(); await expect(page.locator('.page-h h1')).toHaveText('نظرة عامة');
});

test('the panel: a member who does not edit «تخيّل» sees the refusal, not the panel', async ({ page }) => {
  await signIn(page, 'ops.dev@ibtekr.local');
  mock.imagine.editors = {};
  await page.goto('/imagine-admin.html');
  await expect(page.locator('#app')).toContainText('مش من صلاحياتك');
  await expect(page.locator('.admin')).toHaveCount(0);
});

for (const w of [390, 820]) test.describe(`${w}px under a finger`, () => {
  test.use({ viewport: { width: w, height: 860 }, hasTouch: true, isMobile: true });
  test(`the panel on ${w}px: no sideways scroll`, async ({ page }) => {
    await signIn(page, ADMIN);
    await page.goto('/imagine-admin.html#admin-library');
    await expect(page.locator('.lbc').first()).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(1);
    for (const sel of ['.ptabs a', '.lbc [data-menu]', '.lbc-ck']) { const b = await page.locator(sel).first().boundingBox(); expect(Math.min(b.width, b.height), sel).toBeGreaterThanOrEqual(44); } // under a finger
    // «إعدادات الخصم» (decision 16): no sideways scroll, the inputs, the coupon's name and the delete button one height — a 44px tap
    await page.goto('/imagine-admin.html#admin-discounts');
    await expect(page.locator('.disc-row')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const del = await page.locator('.disc-del').first().boundingBox();
    expect(Math.min(del.width, del.height)).toBeGreaterThanOrEqual(44);
    const hs = await page.locator('.disc-row').first().locator('input, code, .disc-del').evaluateAll((es) => es.map((e) => Math.round(e.getBoundingClientRect().height)));
    expect(new Set(hs).size, hs.join(' ')).toBe(1);
    await page.screenshot({ path: `test-results/disc-${w}.png`, fullPage: true });
    // the starting looks' card (decision 18) on an empty library: in the screen, its button a 44px tap
    seedShelf();
    await page.goto('/imagine-admin.html#admin-overview'); await page.reload();
    await expect(page.locator('[data-seed]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    const go = await page.locator('#seedGo').boundingBox();
    expect(go.height).toBeGreaterThanOrEqual(44);
    await page.locator('[data-seed]').screenshot({ path: `test-results/seed-${w}.png` });
  });
});

// decisions 18 and 24: the ready designs of app/js/pages/imagine/seed.js (24 — four for every room) — offered on the overview for the ones the
// library does not have; the tool saved when none was chosen, the drafts, one price for all the pictures, then two made at a time and each
// design published. A picture is made and paid for once under its own number: a page closed half way brings it again for nothing.
const SEED = (() => { const w = {}; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/seed.js', import.meta.url), 'utf8'), { window: w }); return w.IBImagineSeed; })();
const FAST = (page, ms = 15) => page.addInitScript((n) => { window.IB_IMAGINE_WAIT_MS = n; }, ms); // the wait between two asks for a picture
function seedShelf() {
  mock.imagine.looks = []; mock.imagine.ai = null;
  const pic = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#cba"/></svg>');
  for (const id of SEED.ids()) if (!mock.imagine.products.some((p) => p.id === id)) {
    mock.imagine.products.push({ id, name: 'Piece ' + id, price: 1000 + (id % 9) * 500, regular_price: 2000, image_url: null, _img: pic, permalink: `https://ibtekr.club/product/p-${id}/`,
      status: 'publish', stock_status: 'instock', translation_ids: { ar: id + 1000000 }, _ar: 'قطعة ' + id, _maker: 'Zana', category_ids: [241], attrs: {} });
  }
}
// a ready design as the team's library already has it: a draft of ours with no picture (the 12 of 23 Dec on live)
const seedRow = (x, n) => ({ id: '0e0a0000-0000-4000-9000-' + String(n).padStart(12, '0'), title: x.title.ar, title_en: x.title.en, descr: x.desc.ar, descr_en: x.desc.en, room: x.room, light: x.light, hero: x.hero,
  styles: x.styles, colors: x.colors, items: x.items.map((it) => ({ id: it.id, qty: it.qty, x: null, y: null })), status: 'draft', sort: n, image_path: null });
const gens = (action) => (mock.imagine.genCalls || []).filter((g) => g.action === action);
const pubs = () => mock.imagine.looks.filter((l) => l.status === 'pub');
const paidFor = () => (mock.imagine.runs || new Map()).size;

test('the ready designs: the empty library offers 24, four for every room — the tool saved, one price for all, then made two at a time and published', async ({ page }) => {
  await FAST(page); await signIn(page, ADMIN);
  seedShelf();
  expect(Object.values(SEED.LOOKS.reduce((o, x) => ({ ...o, [x.room]: (o[x.room] || 0) + 1 }), {}))).toEqual([4, 4, 4, 4, 4, 4]);
  await page.goto('/imagine-admin.html');
  const card = page.locator('[data-seed]');
  await expect(card).toContainText('ابدأ بـ ٢٤ تصميم جاهز');
  await expect(card).toContainText('أربع تصميمات لكل غرفة');
  await expect(card).toContainText('Higgsfield');
  const model = await page.evaluate(() => window.IBImageTools.modelFor('higgsfield', 'ref').id);
  await page.locator('#seedGo').click();
  const asked = await answer(page);
  await expect.poll(() => pubs().length, { timeout: 60000 }).toBe(24);
  await expect(card).toContainText('اتعمل ٢٤ تصميم');
  // the tool: none chosen → the system's Higgsfield and its model for references, saved as «تخيّل»'s
  expect(calls('imagine_settings_set').map((b) => b.p).find((p) => p.ai).ai).toEqual({ tool: 'higgsfield', model });
  // one price for all the pictures (each design quoted, summed: 24 × $0.17), asked once
  expect(gens('imagine_quote')).toHaveLength(24);
  expect(asked).toContain('٢٤ صورة'); expect(asked).toContain('$4.08'); expect(asked).toContain('كل تصميم بيتنشر أول ما صورته تيجي');
  // each picture once, under its own number, from its design's first five pieces (the hero first) and its English description
  const made = gens('imagine_room'); expect(made).toHaveLength(24); expect(paidFor()).toBe(24);
  expect(new Set(made.map((g) => g.key)).size).toBe(24);
  const first = made.find((g) => g.items[0] === 160246);
  expect(first).toMatchObject({ room: 'living', styles: ['boho', 'natural'], colors: ['warm'], items: [160246, 170491, 132414, 181877, 157850] });
  expect(first.notes).toMatch(/^A cosy living room/);
  // each piece's count rides beside items (plan 2026-12-26): the seed's two of 164465 (its second piece) reach the tool
  const two = made.find((g) => (g.pieces || []).some((x) => x.id === 164465));
  expect(two.pieces.find((x) => x.id === 164465).qty).toBe(2);
  expect(made.every((g) => (g.pieces || []).every((x) => Number.isInteger(x.qty) && x.qty >= 1 && x.qty <= 9))).toBe(true);
  // the designs: the seed's own, in its order, with their quantities, published
  const L = mock.imagine.looks.find((l) => l.title === 'صالة بوهو دافية');
  expect(L).toMatchObject({ title_en: 'Warm boho living room', room: 'living', light: 'macrame', hero: 160246, status: 'pub' });
  expect(L.items.find((x) => x.id === 132124).qty).toBe(2);
  expect(mock.imagine.looks.map((l) => l.title)).toEqual(SEED.LOOKS.map((x) => x.title.ar));
  // what stays in the bucket is light: two copies a picture, the tool's own heavy file gone — and nothing left to be asked for again
  for (const l of mock.imagine.looks) { expect(l.image_path).toMatch(/^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/); expect(mock.imagine.objects.has(l.image_path.replace('-l.', '-s.'))).toBe(true); }
  await expect.poll(() => [...mock.imagine.objects.keys()].filter((k) => !/-[ls]\.(webp|jpg)$/.test(k))).toEqual([]); // the run does not wait for the last one's removal
  expect(await page.evaluate(() => localStorage.getItem('ib.imagine.pend') || '{}')).toBe('{}');
  expect(calls('imagine_settings_set').map((b) => b.p).find((p) => p.seeded).seeded.slice().sort()).toEqual(SEED.LOOKS.map((x) => x.key).slice().sort());
  // done: the card goes, the library has the 24 — and one the team deletes is not offered again
  await page.reload();
  await expect(page.locator('.kpis .kpi').first()).toContainText('٢٤');
  await expect(page.locator('[data-seed]')).toHaveCount(0);
  mock.imagine.looks.pop();
  await page.reload();
  await expect(page.locator('.kpis .kpi').first()).toContainText('٢٣');
  await expect(page.locator('[data-seed]')).toHaveCount(0);
});

test('the ready designs next to the team\'s own: only the missing ones are added, and the drafts with no picture get theirs — one price', async ({ page }) => {
  await FAST(page); await signIn(page, ADMIN);
  const own = Object.assign(JSON.parse(JSON.stringify(mock.imagine.looks[0])), { title: 'صالة من شغل الفريق' });
  seedShelf();
  mock.imagine.ai = { tool: 'higgsfield', model: null };
  mock.imagine.looks = [own, ...SEED.LOOKS.slice(0, 12).map((x, i) => seedRow(x, i + 1))]; // the live library of 24 Dec: the 12 of 23 Dec, still drafts
  await page.goto('/imagine-admin.html');
  const card = page.locator('[data-seed]');
  await expect(card).toContainText('١٢ تصميم جاهز لسه مش عندك');
  await expect(card).toContainText('ومعاهم ١٢ تصميم عندك لسه من غير صورة');
  await expect(page.locator('#seedGo')).toHaveText('ضيفهم');
  await page.locator('#seedGo').click();
  const asked = await answer(page);
  await expect.poll(() => pubs().length, { timeout: 60000 }).toBe(25);
  expect(asked).toContain('٢٤ صورة');
  expect(mock.imagine.looks).toHaveLength(25); // no design twice
  expect(new Set(mock.imagine.looks.map((l) => l.title)).size).toBe(25);
  expect(paidFor()).toBe(24);
  expect(mock.imagine.looks.find((l) => l.id === own.id).title).toBe(own.title); // the team's own untouched
});

test('the ready designs: «لا» at the price = the drafts kept, nothing made; «كمّل» offers the ones without a picture', async ({ page }) => {
  await signIn(page, ADMIN);
  seedShelf();
  mock.imagine.ai = { tool: 'openai', model: 'gpt-image-2' };
  await page.goto('/imagine-admin.html');
  await expect(page.locator('[data-seed]')).toContainText('OpenAI');
  await page.locator('#seedGo').click();
  await answer(page, false);
  await expect(page.locator('[data-seed]')).toContainText('مفيش صرف');
  expect(mock.imagine.looks).toHaveLength(24);
  expect(mock.imagine.looks.every((l) => l.status === 'draft' && !l.image_path)).toBe(true);
  expect(gens('imagine_room')).toHaveLength(0);
  expect(calls('imagine_settings_set').some((b) => b.p.ai)).toBe(false); // a chosen tool is kept as it is
  await page.reload();
  await expect(page.locator('[data-seed]')).toContainText('كمّل صور التصميمات الجاهزة');
  await expect(page.locator('#seedGo')).toHaveText('كمّل');
});

test('a picture is paid for once: the page closed half way, an answer that never came, a refusal — «كمّل» brings what was made for nothing', async ({ page }) => {
  await FAST(page, 40); await signIn(page, ADMIN);
  seedShelf();
  mock.imagine.ai = { tool: 'higgsfield', model: null };
  mock.imagine.looks = SEED.LOOKS.slice(0, 4).map((x, i) => seedRow(x, i + 1)); mock.imagine.cfg = { seeded: SEED.LOOKS.map((x) => x.key) };
  // the first two are still being made when the page is closed
  mock.imagine.gen = { pending: 100000 };
  await page.goto('/imagine-admin.html');
  await page.locator('#seedGo').click(); await answer(page);
  await expect.poll(paidFor).toBe(2);
  await expect.poll(() => gens('imagine_fetch').length).toBeGreaterThan(1);
  await page.reload();
  // opened again: those two are asked for by their numbers, the price is for the other two only
  mock.imagine.runs.forEach((r) => { r.left = 1; }); mock.imagine.gen = { lost: 1, fail: 0 };
  await expect(page.locator('#seedGo')).toHaveText('كمّل');
  const before = gens('imagine_quote').length;
  await page.locator('#seedGo').click(); const asked = await answer(page);
  await expect.poll(() => pubs().length, { timeout: 30000 }).toBe(4);
  expect(gens('imagine_quote').length - before).toBe(2);
  expect(asked).toContain('تولّد صورتين؟'); expect(asked).toContain('٢ اتعملوا قبل كده هييجوا من غير صرف');
  // (one of the new two answered into the void: it was asked for by its number, not made again)
  expect(paidFor()).toBe(4);
  expect(new Set(gens('imagine_room').map((g) => g.key)).size).toBe(4);
});

test('one the tool refuses does not stop the others: it is said, its design stays a draft, and «كمّل» makes it', async ({ page }) => {
  await FAST(page); await signIn(page, ADMIN);
  seedShelf();
  mock.imagine.ai = { tool: 'higgsfield', model: null };
  mock.imagine.looks = SEED.LOOKS.slice(0, 4).map((x, i) => seedRow(x, i + 1)); mock.imagine.cfg = { seeded: SEED.LOOKS.map((x) => x.key) };
  mock.imagine.gen = { fail: 1 };
  await page.goto('/imagine-admin.html');
  await page.locator('#seedGo').click(); await answer(page);
  await expect(page.locator('#seedMsg')).toContainText('اتنشر ٣ تصميمات، وتصميم واحد لسه من غير صورة', { timeout: 30000 });
  await expect(page.locator('#seedGo')).toHaveText('كمّل');
  await page.locator('#seedGo').click(); expect(await answer(page)).toContain('تولّد صورة «');
  await expect.poll(() => pubs().length, { timeout: 30000 }).toBe(4);
  expect(paidFor()).toBe(4);
});

// decision 37: Cloudflare's share of the day is one answer for every picture still to make — the run stops at it, with the hour it comes back
test('the free tool\'s day used up stops the run: no ask after the two made at the same time, its own words (never a cap, never «charge it»), and «كمّل» stays for tomorrow', async ({ page }) => {
  await FAST(page); await signIn(page, ADMIN);
  seedShelf();
  mock.imagine.ai = { tool: 'cloudflare', model: 'flux-2-klein-4b' }; mock.imgTools = { linked: ['cloudflare'] };
  mock.imagine.looks = SEED.LOOKS.slice(0, 4).map((x, i) => seedRow(x, i + 1)); mock.imagine.cfg = { seeded: SEED.LOOKS.map((x) => x.key) };
  mock.imagine.gen = { low: true };
  await page.goto('/imagine-admin.html');
  await page.locator('#seedGo').click(); expect(await answer(page)).toContain('من غير صرف');
  await expect(page.locator('#seedMsg')).toContainText(/نصيب Cloudflare المجاني النهارده خلص — بيتجدد لوحده الساعة [٢٣] ص/, { timeout: 30000 }); await expect(page.locator('#seedMsg')).not.toContainText(/سقف|اشحن/);
  expect(gens('imagine_room').length).toBe(2); expect(pubs().length).toBe(0); await expect(page.locator('#seedGo')).toHaveText('كمّل');
  mock.imagine.gen = {}; mock.imgTools.low = []; await page.locator('#seedGo').click(); await answer(page);
  await expect.poll(() => pubs().length, { timeout: 30000 }).toBe(4); expect(gens('imagine_room').length).toBe(6);
});
