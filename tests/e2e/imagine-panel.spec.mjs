import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-23-imagine.md decision 21: the team's panel = the prototype's admin (app/imagine-admin.html) on the
// system's session — the looks and settings from the server, every edit written back through IBImagineData (imagineAdminRoute).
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

test('the panel: the prototype admin on the server — overview, library, hide a look, the discount', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html');
  await expect(page).toHaveURL(/#admin-overview$/);
  await expect(page.locator('.admin .side')).toBeVisible();
  await expect(page.locator('.kpis .kpi').first()).toContainText('٤'); // the four published (Arabic digits)
  await page.locator('.admin .side a[href="#admin-library"]').click();
  const rows = page.locator('table.lib tbody tr');
  await expect(rows).toHaveCount(5);
  // hide the first look from ⋮ → saved on the server as «hidden»
  await rows.first().locator('[data-menu]').click();
  await page.locator('.menu [data-act=toggle]').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(1);
  expect(calls('imagine_look_save')[0].p.status).toBe('hidden');
  // decision 16 «إعدادات الخصم»: fixed values on the cart → settings «sell».tiers, then the site's coupons brought up to date
  await page.locator('.admin .side a[href="#admin-discounts"]').click();
  await expect(page.locator('.disc-row')).toHaveCount(3);
  await expect(page.locator('.disc-code code').first()).toHaveText('imagine-10000');
  await page.fill('#dpct-0', '6');
  await page.fill('#dmin-1', '5000'); // smaller than the row before → refused on the page
  await expect(page.locator('.disc-err')).toBeVisible();
  await expect(page.locator('#discSave')).toBeDisabled();
  await page.fill('#dmin-1', '25000');
  await page.locator('#discAdd').click();
  await expect(page.locator('.disc-row')).toHaveCount(4);
  await page.locator('#discSave').click();
  await expect.poll(() => calls('imagine_settings_set').map((b) => b.p).filter((p) => p.sell).length).toBeGreaterThan(0);
  const set = calls('imagine_settings_set').map((b) => b.p).find((p) => p.sell);
  expect(set.sell.tiers.map((t) => [t.min, t.pct])).toEqual([[10000, 6], [25000, 8], [40000, 12], [80000, 15]]);
  await expect.poll(() => mock.imagine.couponCalls || 0).toBeGreaterThan(0);
  await expect(page.locator('.admin')).toContainText('اتحدّثت');
});

// CLAUDE.md R7 (Safwat 24 Dec) on the panel's table — js/pages/table-edges.js, the system's own script, on the panel's styles
test('the library\'s table: ⋮ stays at its end, its menu whole in the first row and the last; where it slides, both ends stay and a shadow says there is more', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.setViewportSize({ width: 1140, height: 860 });
  await page.goto('/imagine-admin.html#admin-library');
  const rows = page.locator('table.lib tbody tr'); await expect(rows).toHaveCount(5);
  const state = () => page.evaluate(() => {
    const t = document.querySelector('table.lib'); const b = t.closest('.tbl-w'); const c = [...t.tHead.rows[0].cells]; const R = (e) => e.getBoundingClientRect();
    return { more: b.getAttribute('data-xs'), first: getComputedStyle(c[0]).position, last: getComputedStyle(c.at(-1)).position,
      firstIn: R(c[0]).right <= R(b).right + 1 && R(c[0]).left >= R(b).left, lastIn: R(c.at(-1)).left >= R(b).left - 1 && R(c.at(-1)).right <= R(b).right };
  });
  // what a press at each item's middle reaches: a click() here would scroll a cut menu into sight and hide the fault
  const reach = () => page.evaluate(() => [...document.querySelectorAll('.menu button')].map((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }));
  const menuWhole = async (row) => { await row.locator('[data-menu]').click(); await expect.poll(reach).toEqual([true, true, true, true]); await page.keyboard.press('Escape'); await expect(page.locator('.menu')).toHaveCount(0); };
  await menuWhole(rows.first()); await menuWhole(rows.last());
  await expect.poll(state).toMatchObject({ more: null, last: 'sticky' });
  // a box narrower than its columns
  await page.evaluate(() => { document.querySelector('table.lib').closest('.tbl-w').style.width = '480px'; });
  await expect.poll(state).toEqual({ more: 'e', first: 'sticky', last: 'sticky', firstIn: true, lastIn: true });
  await menuWhole(rows.first());
  await page.evaluate(() => { document.querySelector('table.lib').closest('.tbl-w').scrollLeft = -9999; });
  await expect.poll(state).toEqual({ more: 's', first: 'sticky', last: 'sticky', firstIn: true, lastIn: true });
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
    await expect(page.locator('table.lib tbody tr').first()).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(over).toBeLessThanOrEqual(1);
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

test('the panel: edit a look (title, a dot) and a new look with its picture → written to the server', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.goto('/imagine-admin.html#admin-edit-0e0a0000-0000-4000-8000-000000000001');
  await page.fill('#dtAr', 'صالة بوهو جديدة');
  await page.locator('#saveDraft').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(1);
  const p = calls('imagine_look_save')[0].p;
  expect(p.title).toBe('صالة بوهو جديدة');
  expect(p.id).toBe('0e0a0000-0000-4000-8000-000000000001');
  expect(p.items.find((x) => x.id === 173671)).toMatchObject({ x: 48, y: 62, qty: 1 });
  await expect(page).toHaveURL(/#admin-library$/);
  // a new look: two pieces, an uploaded picture → upload to the bucket, then a save without an id
  await page.goto('/imagine-admin.html#admin-new-room');
  await page.fill('#dtAr', 'لوك جديد');
  await page.locator('#openPicker').click();
  await page.locator('[data-pk="170494"]').first().click();
  await page.locator('[data-pk="132414"]').first().click();
  await page.locator('[data-close]').first().click();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#upImg').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: png });
  await page.locator('#saveDraft').click();
  await expect.poll(() => calls('imagine_look_save').length).toBe(2);
  const n = calls('imagine_look_save')[1].p;
  expect(n.id).toBeNull(); expect(n.title).toBe('لوك جديد'); expect(n.items.map((x) => x.id).sort()).toEqual([132414, 170494]);
  expect(n.image_path).toMatch(/^looks\//);
  expect((mock.imagine.adminCalls || []).some((c) => c[0] === 'upload')).toBe(true);
  // the new look stays: its new id is not taken for a removed look (the flush used to delete it right after the save)
  await page.waitForTimeout(300);
  expect(calls('imagine_look_delete')).toHaveLength(0);
  expect(mock.imagine.looks.some((l) => l.title === 'لوك جديد')).toBe(true);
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
  let asked = '';
  page.on('dialog', (d) => { asked = d.message(); d.accept(); });
  await page.goto('/imagine-admin.html');
  const card = page.locator('[data-seed]');
  await expect(card).toContainText('ابدأ بـ ٢٤ تصميم جاهز');
  await expect(card).toContainText('أربع تصميمات لكل غرفة');
  await expect(card).toContainText('Higgsfield');
  const model = await page.evaluate(() => window.IBImageTools.modelFor('higgsfield', 'ref').id);
  await page.locator('#seedGo').click();
  await expect.poll(() => pubs().length, { timeout: 60000 }).toBe(24);
  await expect(card).toContainText('اتعمل ٢٤ تصميم');
  // the tool: none chosen → the system's Higgsfield and its model for references, saved as «تخيّل»'s
  expect(calls('imagine_settings_set').map((b) => b.p).find((p) => p.ai).ai).toEqual({ tool: 'higgsfield', model });
  // one price for all the pictures (each design quoted, summed: 24 × $0.17), asked once
  expect(gens('imagine_quote')).toHaveLength(24);
  expect(asked).toContain('٢٤ صورة'); expect(asked).toContain('$4.08'); expect(asked).toContain('أنشر');
  // each picture once, under its own number, from its design's first five pieces (the hero first) and its English description
  const made = gens('imagine_room'); expect(made).toHaveLength(24); expect(paidFor()).toBe(24);
  expect(new Set(made.map((g) => g.key)).size).toBe(24);
  const first = made.find((g) => g.items[0] === 160246);
  expect(first).toMatchObject({ room: 'living', styles: ['boho', 'natural'], colors: ['warm'], items: [160246, 170491, 132414, 181877, 157850] });
  expect(first.notes).toMatch(/^A cosy living room/);
  // the designs: the seed's own, in its order, with their quantities, published
  const L = mock.imagine.looks.find((l) => l.title === 'صالة بوهو دافية');
  expect(L).toMatchObject({ title_en: 'Warm boho living room', room: 'living', light: 'macrame', hero: 160246, status: 'pub' });
  expect(L.items.find((x) => x.id === 132124).qty).toBe(2);
  expect(mock.imagine.looks.map((l) => l.title)).toEqual(SEED.LOOKS.map((x) => x.title.ar));
  // what stays in the bucket is light: two copies a picture, the tool's own heavy file gone — and nothing left to be asked for again
  for (const l of mock.imagine.looks) { expect(l.image_path).toMatch(/^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/); expect(mock.imagine.objects.has(l.image_path.replace('-l.', '-s.'))).toBe(true); }
  expect([...mock.imagine.objects.keys()].filter((k) => !/-[ls]\.(webp|jpg)$/.test(k))).toEqual([]);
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
  let asked = '';
  page.on('dialog', (d) => { asked = d.message(); d.accept(); });
  await page.goto('/imagine-admin.html');
  const card = page.locator('[data-seed]');
  await expect(card).toContainText('١٢ تصميم جاهز لسه مش عندك');
  await expect(card).toContainText('ومعاهم ١٢ عندك لسه من غير صورة');
  await expect(page.locator('#seedGo')).toHaveText('ضيفهم');
  await page.locator('#seedGo').click();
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
  page.once('dialog', (d) => d.dismiss());
  await page.goto('/imagine-admin.html');
  await expect(page.locator('[data-seed]')).toContainText('OpenAI');
  await page.locator('#seedGo').click();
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
  const asks = []; page.on('dialog', (d) => { asks.push(d.message()); d.accept(); });
  // the first two are still being made when the page is closed
  mock.imagine.gen = { pending: 100000 };
  await page.goto('/imagine-admin.html');
  await page.locator('#seedGo').click();
  await expect.poll(paidFor).toBe(2);
  await expect.poll(() => gens('imagine_fetch').length).toBeGreaterThan(1);
  await page.reload();
  // opened again: those two are asked for by their numbers, the price is for the other two only
  mock.imagine.runs.forEach((r) => { r.left = 1; }); mock.imagine.gen = { lost: 1, fail: 0 };
  await expect(page.locator('#seedGo')).toHaveText('كمّل');
  const before = gens('imagine_quote').length;
  await page.locator('#seedGo').click();
  await expect.poll(() => pubs().length, { timeout: 30000 }).toBe(4);
  expect(gens('imagine_quote').length - before).toBe(2);
  expect(asks[1]).toContain('٢ صورة'); expect(asks[1]).toContain('٢ اتعملوا قبل كده هييجوا من غير صرف');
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
  page.on('dialog', (d) => d.accept());
  await page.goto('/imagine-admin.html');
  await page.locator('#seedGo').click();
  await expect(page.locator('#seedMsg')).toContainText('اتنشر ٣ تصميم، و١ لسه من غير صورة', { timeout: 30000 });
  await expect(page.locator('#seedGo')).toHaveText('كمّل');
  await page.locator('#seedGo').click();
  await expect.poll(() => pubs().length, { timeout: 30000 }).toBe(4);
  expect(paidFor()).toBe(4);
});

// decision 24: «ولّد بالذكاء» in an open design — the picture lands on the open copy too, so «احفظ» keeps it with the words typed meanwhile
test('the editor: a picture made while the design is open stays with the words typed meanwhile — saved together, the server\'s copy never erased', async ({ page }) => {
  await FAST(page, 60); await signIn(page, ADMIN);
  const L = mock.imagine.looks[3]; L.image = null; L.image_path = null; L.title_en = 'Draft'; L.items = [{ id: 173671, qty: 1, x: null, y: null }, { id: 170494, qty: 1, x: null, y: null }]; // the draft with no picture
  mock.imagine.ai = { tool: 'higgsfield', model: null }; mock.imagine.gen = { pending: 12 };
  page.on('dialog', (d) => d.accept());
  await page.goto('/imagine-admin.html#admin-edit-' + L.id);
  await page.locator('#genOne').click();
  await expect.poll(paidFor).toBe(1);
  await page.locator('#dtAr').fill('صالة اتكتب اسمها والصورة بتتعمل'); // typed while the tool is still working
  await expect(page.locator('#edScene img')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('#dtAr')).toHaveValue('صالة اتكتب اسمها والصورة بتتعمل'); await expect(page.locator('#dtAr')).toBeFocused();
  await page.locator('#saveDraft').click();
  await expect(page).toHaveURL(/#admin-library$/);
  await expect.poll(() => mock.imagine.looks[3].title).toBe('صالة اتكتب اسمها والصورة بتتعمل');
  expect(mock.imagine.looks[3].image_path).toMatch(/^looks\/[0-9a-f-]{36}-l\.(webp|jpg)$/);
  expect(paidFor()).toBe(1);
  // its picture is the small copy in the library's list
  await expect(page.locator('table.lib tbody tr').nth(3).locator('img.mini')).toHaveAttribute('src', /-s\.(webp|jpg)\?/);
});
