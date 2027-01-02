import { test, expect } from '@playwright/test';
import { LIVE } from './supabase-mock.mjs';
import { bundleSetup, openBundle, addPiece, next, toStep, seedPieces, seedPhotos, seedSaved, savedBundle, openSaved, PIECES, NUMBERS, OPS } from './bundle-walk.mjs';
import { setup, signIn } from './tour-walk.mjs';

// «الطقم (عرض مجمّع)» — B2 (28 Dec): pieces that already live on the site, sold together at one offer price. The screen had no browser
// test at all in v1 (the review, H6), so this one walks it as the member does: the search by name, the two pieces at least, the numbers
// of the brief's own prototype, the ceiling that refuses a discount above it, the save as a draft of type Bundle — on a desktop, a
// tablet and a phone — and the member without sensitive.commission, who sees no maker price and no Ibtekr share. Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });

// the popup is the one every batch starts from: the bundle's choice may not cost the other three theirs (CI 29 Dec — the type's two cards
// were a list inside the body's list, and the popup wrote «[object HTMLDivElement]» where Simple / Variable were)
test('«دفعة منتجات جديدة»: every other case still asks Simple or Variable; «طقم» says why it does not, and coming back from it asks again', async ({ page }) => {
  await bundleSetup(page);
  await page.evaluate(() => { location.hash = 'products-add'; });
  await page.getByRole('button', { name: /دفعة منتجات جديدة|ابدأ دفعة/ }).first().click();
  const m = page.locator('.modal'); const type = m.getByRole('radiogroup', { name: 'نوع المنتجات' });
  const both = async () => { await expect(type.getByRole('radio')).toHaveCount(2); await expect(m).not.toContainText('[object'); };
  await both();
  for (const c of [/^داتا على الواتساب/, /^صور وعايز شيت/, /^شيت جاهز/]) { await m.getByRole('radio', { name: c }).click(); await both(); }
  await type.getByRole('radio', { name: /^Variable/ }).click(); await expect(type.getByRole('radio', { name: /^Variable/ })).toHaveAttribute('aria-checked', 'true');
  await m.getByRole('radio', { name: /^طقم/ }).click();
  await expect(type).toHaveCount(0); await expect(m).toContainText('الطقم بيتحفظ نوعه «Bundle»'); await expect(m).not.toContainText('[object');
  await m.getByRole('radio', { name: /^شيت جاهز/ }).click(); await both();
});

test('three makers’ pieces: the numbers, the ceiling that refuses, and the save as a draft', async ({ page }) => {
  const mock = await bundleSetup(page);
  await openBundle(page);

  // one piece is not a bundle: the note says how many, and «التالي» is not there yet
  await addPiece(page, PIECES[0]);
  await expect(page.locator('[data-bundle-card]')).toContainText('ناقص قطعة — الطقم قطعتين على الأقل.');
  await expect(page.getByRole('button', { name: 'التالي: البيانات' })).toHaveCount(0);
  await addPiece(page, PIECES[1]);
  await expect(page.getByRole('button', { name: 'التالي: البيانات' })).toBeVisible();
  await addPiece(page, PIECES[2]);

  // the search box kept the caret it had (v1 lost it to the redraw after 300 ms)
  const q = page.locator('[data-bundle-q]');
  await q.fill('Bamboo');
  await page.waitForTimeout(450);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.id)).toBe('bndl-q');
  await q.fill('');

  // step 2: the copy, and the rail's title follows the Arabic name as it is typed
  await next(page, 1);
  await page.fill('#bndl-f-nameAr', 'طقم البامبو');
  await expect(page.locator('[data-bundle-rail]')).toContainText('طقم البامبو');
  await page.fill('#bndl-f-nameEn', 'Bamboo Set');
  await page.fill('#bndl-f-descAr', 'مراية ومفرش وفازة مع بعض.');
  await page.fill('#bndl-f-descEn', 'A mirror, a runner and a vase together.');

  // step 3: the ceiling from the pieces themselves, then 12% — the brief's prototype numbers, each where it is drawn
  await next(page, 2);
  await expect(page.locator('[data-bundle-card]')).toContainText('سقف الخصم');
  await expect(page.locator('[data-bundle-card]')).toContainText(NUMBERS.cap);
  await page.fill('#bndl-pct', '12');
  const facts = page.locator('[data-bundle-facts]');
  await expect(facts).toContainText(NUMBERS.total);   // the pieces at their offer prices
  await expect(facts).toContainText(NUMBERS.makers);  // what the makers are paid — the discount never touches it
  await expect(facts).toContainText(NUMBERS.ibtekr);  // Ibtekr's share before the discount
  const rail = page.locator('[data-bundle-rail]');
  await expect(rail).toContainText(NUMBERS.discount);     // 2,580 — the discount in pounds, whole tens down
  await expect(rail).toContainText(NUMBERS.price);        // 18,970 — what the customer pays
  await expect(rail).toContainText(NUMBERS.ibtekrAfter);  // 1,440 — what is left of Ibtekr's share
  await expect(rail).toContainText(NUMBERS.stock);        // the least of the pieces, 4

  // past the ceiling: refused, with the ceiling's own number
  await page.fill('#bndl-pct', '40');
  await expect(page.locator('[data-bundle-overcap]')).toContainText(NUMBERS.cap);
  await expect(page.getByRole('button', { name: 'التالي: الصور' })).toBeDisabled();
  // and back inside it: the note goes and the step opens
  await page.fill('#bndl-pct', '12');
  await expect(page.locator('[data-bundle-overcap]')).not.toContainText(NUMBERS.cap);
  await expect(page.getByRole('button', { name: 'التالي: الصور' })).toBeEnabled();

  // step 4 (one photo is optional) → step 5: the summary, and «حفظ كمسودة» — the site's button stays locked
  await next(page, 3);
  await expect(page.locator('.fl-card:has([data-bundle-card]) h2')).toContainText('صورة الطقم');
  await next(page, 4);
  await expect(page.locator('.fl-card:has([data-bundle-card]) h2')).toContainText('ملخص الطقم');
  await expect(page.locator('[data-bundle-publish]')).toBeDisabled();
  const save = page.locator('[data-bundle-save]');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.locator('.toast.show')).toContainText('اتحفظت كمسودة');

  // what was saved: a draft of type Bundle with the three pieces and their quantities — and no price written in the batch
  const batch = mock.studioBatches[mock.studioBatches.length - 1];
  expect(batch.type).toBe('Bundle');
  expect(batch.state.bundle.pieces.map((x) => [x.productId, x.qty])).toEqual(PIECES.map((p) => [p.id, 1]));
  expect(batch.state.bundle.nameAr).toBe('طقم البامبو');
  expect(batch.state.bundle.discountPct).toBe(12);
  expect(JSON.stringify(batch.state.bundle)).not.toMatch(/"(price|sale|total)"\s*:\s*\d/); // a bundle's money is never saved in the batch

  // …and it is found again by its own name, at its own step, on its own page (Safwat 29 Dec: «أشوف الحاجات اللي ضفتها منين») — whichever
  // way it was opened: «الشغل المحفوظ» says how many there are and takes the member there (B5)
  await expect(page.locator('#pg-products .page-head h1')).toHaveText('طقم البامبو — طقم (عرض مجمّع)');
  await page.getByRole('button', { name: 'اخرج' }).click();
  await expect(page).toHaveURL(/#bundles$/);
  const row = page.locator('#pg-bundles .bnp-table tbody tr', { hasText: 'طقم البامبو' });
  await expect(row).toContainText('3 قطع'); await expect(row).toContainText(NUMBERS.price); await expect(row).toContainText('ناقص: القسم');
  await page.evaluate(() => { location.hash = 'products-add'; });
  await expect(page.locator('#pg-products [data-bundle-saved]')).toContainText('عرض مجمّع واحد محفوظ');
  await expect(page.locator('#pg-products .panel tr', { hasText: 'طقم البامبو' })).toHaveCount(0);
  await page.locator('[data-bundle-saved-link]').click();
  await row.getByRole('button', { name: 'كمّل' }).click();
  await expect(page.locator('.fl-card:has([data-bundle-card]) h2')).toContainText('ملخص الطقم');
  expect(mock.unhandled).toEqual([]);
});

// «اكتب بالذكاء الاصطناعي» (H3, review B2-v2): the instructions popup first, then the pieces go by their ids only — and the answer fills
// the boxes still empty: a name the member wrote stays his. (v2's adapter read the answer under a `fields` key the server never sends, so
// the button filled nothing — no test had pressed it.)
test('«اكتب بالذكاء الاصطناعي» sends the pieces by their ids and fills only the empty boxes', async ({ page }) => {
  const mock = await bundleSetup(page);
  await openBundle(page);
  await addPiece(page, PIECES[0]); await addPiece(page, PIECES[1]);
  await next(page, 1);
  await page.fill('#bndl-f-nameEn', 'My own name');
  await page.locator('[data-bundle-ai]').click();
  await expect(page.locator('[data-ai-ask]')).toBeVisible();
  await page.locator('[data-ai-ask] #ai-ask-notes').fill('خليه قصير');
  await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(page.locator('#bndl-f-nameAr')).toHaveValue('طقم ' + PIECES[0].name);
  await expect(page.locator('#bndl-f-descAr')).toHaveValue('قطع من المتجر بتتباع مع بعض.');
  await expect(page.locator('#bndl-f-nameEn')).toHaveValue('My own name'); // his own words stay
  expect(mock.bundleCalls.map((c) => [c.ids, c.qty])).toEqual([[[PIECES[0].id, PIECES[1].id], [1, 1]]]);
  expect(mock.unhandled).toEqual([]);
});

// «السعر (الأدمن بس — قرار صفوت 28 ديسمبر)» (the brief B2 §2.5): the step says who sets the discount, the rail and the save hold no ceiling, no
// discount and no share, and the draft is saved as usual — then the admin opens the same draft and puts the discount
test('a member who is not the admin builds the bundle and saves it: the price step is the admin\'s, with its reason — and the admin finishes the same draft', async ({ page }) => {
  const mock = await bundleSetup(page, { who: OPS });
  await openBundle(page);
  await toStep(page, 3);
  await expect(page.locator('[data-bundle-locked]')).toContainText('الخصم بيحطه الأدمن');
  await expect(page.locator('#bndl-pct')).toHaveCount(0); await expect(page.locator('[data-bundle-facts]')).toHaveCount(0);
  const rail = page.locator('[data-bundle-rail]');
  for (const w of ['سقف الخصم', 'نصيب ابتكر', 'سعر الطقم', NUMBERS.cap, NUMBERS.ibtekr]) await expect(rail).not.toContainText(w);
  await expect(rail).toContainText('الخصم بيحطه الأدمن'); await expect(rail).toContainText('المتاح');
  await next(page, 3); await next(page, 4);
  const card = page.locator('[data-bundle-card]'); await expect(card).toContainText('طقم البامبو'); await expect(card).toContainText('الخصم بيحطه الأدمن'); await expect(card).toContainText('الخصم (الأدمن)');
  await expect(page.locator('[data-bundle-facts]')).toHaveCount(0); await expect(card).not.toContainText('نصيب ابتكر');
  await page.locator('[data-bundle-save]').click();
  await expect.poll(() => mock.studioBatches[0].state.bundle.pieces.length).toBe(3);
  expect(mock.studioBatches[0].type).toBe('Bundle'); expect(mock.studioBatches[0].state.bundle.discountPct || 0).toBe(0);
  // the admin, on the same draft: his step is open, and what he sets is what is saved
  const id = mock.studioBatches[0].id;
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await signIn(page); await page.evaluate((x) => { location.hash = 'products-flow-' + x + '-3'; }, id);
  await expect(page.locator('#bndl-pct')).toBeVisible(); await expect(page.locator('[data-bundle-locked]')).toHaveCount(0);
  await page.fill('#bndl-pct', '12'); await expect(rail).toContainText(NUMBERS.price); await expect(rail).toContainText(NUMBERS.ibtekrAfter);
  await expect.poll(() => mock.studioBatches[0].state.bundle.discountPct).toBe(12);
  expect(mock.unhandled).toEqual([]);
});

// the screen at the three sizes (the review's H6): the five steps walked on each, and on the phone the search is not pushed below the
// fold and the rail sits over the card rather than tearing the work down
for (const S of [{ name: 'desktop 1440', viewport: { width: 1440, height: 1000 } },
  { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }]) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    test('the bundle walks its five steps', async ({ page }) => {
      test.setTimeout(120000);
      const mock = await bundleSetup(page);
      await openBundle(page);
      const q = page.locator('[data-bundle-q]');
      await expect(q).toBeVisible();
      const box = await q.boundingBox();
      expect(box.y, 'the search box is on the first screen').toBeLessThan(S.viewport.height - 40);
      for (const p of PIECES) await addPiece(page, p);
      if (S.viewport.width <= 1024) { // the rail above the card on a narrow screen (v1 tore the work down under it)
        // read in the page at one moment: the rail is drawn again with every add, and a handle taken before it can be a detached one
        const ys = await page.evaluate(() => { const r = document.querySelector('[data-bundle-rail]'); const m = document.querySelector('.bndl-main');
          return r && m ? [r.getBoundingClientRect().top, m.getBoundingClientRect().top] : null; });
        expect(ys && ys[0] < ys[1], 'the rail above the card').toBe(true);
      }
      // the step's own name is whole (five equal parts of a phone left it «ا…»), one ring round the search, and the rail's line is drawn (2 Jan)
<<<<<<< HEAD
      expect(await page.locator('.stp-cur .stp-l').evaluate((e) => e.scrollWidth <= e.clientWidth), 'the step’s name is not cut').toBe(true);
      await q.focus(); expect(await q.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('none');
      expect(await page.locator('[data-bundle-rail]').evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('solid');
=======
      // — read at one moment too: the draft's save draws the step again, and the style of a detached box is '' (CI on main, 2 Jan)
      const look = await page.evaluate(() => { const at = (s) => document.querySelector(s); const name = at('.stp-cur .stp-l'); const box = at('[data-bundle-q]'); box.focus();
        return { nameIsWhole: name.scrollWidth <= name.clientWidth, ringOfItsOwn: getComputedStyle(box).outlineStyle, railLine: getComputedStyle(at('[data-bundle-rail]')).borderTopStyle }; });
      expect(look).toEqual({ nameIsWhole: true, ringOfItsOwn: 'none', railLine: 'solid' });
>>>>>>> origin/main
      await toStep(page, 5, { pct: 12, added: true });
      await expect(page.locator('.fl-card:has([data-bundle-card]) h2')).toContainText('ملخص الطقم');
      await page.locator('[data-bundle-save]').click();
      await expect(page.locator('.toast.show')).toContainText('اتحفظت كمسودة');
      expect(mock.unhandled).toEqual([]);
    });
  });
}

// B2b (29 Dec — brief-B2b-v1): «ولّد من صور القطع» in the bundle's «الصور» step — one picture made by the AI from the pieces' own photos on
// the site. The page sends the pieces' ids and the member's words, never a photo and never a price; the server reads the photos itself
// (supabase/functions/ai-images/index_test.ts covers that half).
const [MIRROR, RUNNER, VASE] = PIECES.map((p) => p.id);
async function aiPopup(page, o = {}) {
  const mock = seedPieces(await setup(page));
  for (const [i, id] of (o.more || []).entries()) mock.products.push({ ...mock.products.find((p) => p.id === MIRROR), id, sku: 'IBT-BNDL-1' + i, name: 'Extra ' + (i + 1), raw: { id }, translation_ids: { en: id, ar: null } });
  const ids = [MIRROR, RUNNER, VASE].concat(o.more || []);
  await seedPhotos(page, mock, o.photos || ids);
  mock.imgTools = o.tools || { linked: ['higgsfield'] };
  seedSaved(mock, ids);
  await signIn(page);
  await openSaved(page, 4);
  await page.locator('[data-bndl-ai-open]').click();
  const pop = page.locator('[data-bndl-ai]'); await expect(pop).toBeVisible();
  return { mock, pop, piece: (id) => pop.locator('[data-bndl-ai-piece="' + id + '"]') };
}
const creates = (mock) => mock.imgCalls.filter((c) => c.action === 'create');

test('B2b: a picture from the pieces\' photos — the ids alone go, the price is said first, it lands in the step and the draft, and only another piece in the bundle makes it an old one', async ({ page }) => {
  const { mock, pop, piece } = await aiPopup(page, { photos: [MIRROR, RUNNER] });
  // the pieces with a photo are marked; the one the site has no photo of is shut and says why, and the popup says it will not be in it
  await expect(piece(MIRROR)).toHaveAttribute('aria-checked', 'true'); await expect(piece(RUNNER)).toHaveAttribute('aria-checked', 'true');
  await expect(piece(VASE)).toBeDisabled(); await expect(piece(VASE)).toContainText('مالهاش صورة على الموقع');
  await expect(pop).toContainText('القطع اللي هتظهر في الصورة (2 من 3)');
  await expect(pop.locator('[data-bndl-ai-left]')).toHaveText('القطع اللي من غير علامة مش هتبان في الصورة.');
  // this picture's own price, before «ولّد»: its size and how many photos go with it
  await expect(pop.locator('[data-mp-price]')).toContainText('السعر: \u2066$0.04\u2069 — صورة واحدة');
  await expect.poll(() => mock.imgPrices.at(-1)).toMatchObject({ tool: 'higgsfield', size: '700x800', refs: 2 });
  await pop.locator('#bndl-ai-style').fill('أوضة نوم بيج ونور دافي');
  await pop.locator('[data-bndl-ai-go]').click();
  await expect(pop.locator('[data-bndl-ai-prev]')).toBeVisible();
  const sent = creates(mock); expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ source: 'image', shape: 'bundle', product_ids: [MIRROR, RUNNER], bundle_name: 'طقم البامبو', prompt: 'أوضة نوم بيج ونور دافي', size: '700x800', count: 1, tool: 'higgsfield' });
  expect(JSON.stringify(sent[0])).not.toMatch(/https?:|14500|6500/); // no photo's address and no price leaves the page
  expect(mock.aiRuns.at(-1)).toMatchObject({ status: 'ok', tool: 'higgsfield', label: 'صورة طقم · طقم البامبو' });
  // «استخدم الصورة»: the step shows it, the draft keeps it with the bundle's pieces at that moment
  await pop.locator('[data-bndl-ai-use]').click();
  await expect(pop).toHaveCount(0);
  const card = page.locator('[data-bundle-card]'); const old = card.getByText('الصورة فيها قطع غير اللي في الطقم دلوقتي');
  await expect(card.locator('.bndl-photo img')).toBeVisible();
  await expect.poll(() => savedBundle(mock).main).toMatch(/\/bundle-main-[^/]+\.webp$/);
  expect(savedBundle(mock).ai).toEqual({ main: savedBundle(mock).main, pieces: [MIRROR, RUNNER, VASE] });
  expect(mock.studioObjects.has(savedBundle(mock).main)).toBe(true);
  await expect(old).toHaveCount(0); // the vase was in the bundle then as it is now: a piece left out of the picture is no change
  // a piece out of the bundle: the picture has one that is not in it
  await openSaved(page, 1);
  await page.locator('.bndl-pieces').getByRole('button', { name: 'شيل' }).first().click();
  await openSaved(page, 4); await expect(old).toBeVisible();
  // a picture of the member's own says nothing about the pieces
  const chooser = page.waitForEvent('filechooser'); await card.getByRole('button', { name: 'بدّل الصورة' }).click();
  await (await chooser).setFiles({ name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await expect(old).toHaveCount(0);
  await expect(card.locator('.bndl-photo img')).toBeVisible();
  expect(mock.unhandled).toEqual([]);
});

test('B2b: a picture the platform had not finished comes by itself, then by «هات الصورة» — a cut line does not lose it — and every one is the products\' own 700×800', async ({ page }) => {
  await page.addInitScript(() => { window.IB_FOLLOW_MS = 30; });
  // each result as the page stores it again (WebP, framed): its real size, read back in the page
  const webps = []; page.on('request', (r) => { if (r.method() !== 'POST' || !/\/functions\/v1\/ai-images$/.test(r.url())) return; const b = r.postDataJSON(); if (b.action === 'webp') webps.push(b.image.data); });
  const sizes = () => page.evaluate((all) => Promise.all(all.map((d) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im.naturalWidth + '×' + im.naturalHeight); im.onerror = () => ok('unread'); im.src = 'data:image/webp;base64,' + d; }))), webps);
  const { mock, pop } = await aiPopup(page, { tools: { linked: ['magnific'], pending: 3 } });
  await pop.locator('[data-bndl-ai-go]').click();
  await expect(pop.locator('[data-bndl-ai-prev]')).toBeVisible(); // pending on the call and twice asked again, then the picture
  mock.imgTools.pending = 0; await pop.locator('[data-bndl-ai-again]').click(); // and one ready within its own request
  await expect.poll(() => webps.length).toBe(2); await expect(pop.locator('[data-bndl-ai-prev]')).toBeVisible();
  expect(await sizes()).toEqual(['700×800', '700×800']);
  // still not ready after a minute and a half of asking: «هات الصورة» — and «ولّد الصورة» does not pay for a second one meanwhile
  mock.imgTools.pending = 99; await pop.locator('[data-bndl-ai-again]').click();
  const bring = pop.locator('[data-bndl-ai-fetch]'); await expect(bring).toBeVisible({ timeout: 15000 });
  await expect(pop.locator('[data-bndl-ai-go]')).toBeDisabled();
  const runs = creates(mock).length;
  let cut = true; await page.route('**/functions/v1/ai-images', (r) => (cut && r.request().method() === 'POST' && r.request().postDataJSON().action === 'image_fetch' ? r.abort() : r.fallback()));
  await bring.click();
  await expect(pop).toContainText('في مشكلة في الاتصال — جرّب تاني'); await expect(bring).toBeEnabled(); // the run is kept
  cut = false; mock.imgTools.pending = 0; await bring.click();
  await expect(pop.locator('[data-bndl-ai-prev]')).toBeVisible(); await expect(pop).not.toContainText('في مشكلة في الاتصال');
  expect(creates(mock)).toHaveLength(runs); // the same picture, not another one
});

test('B2b, on a phone: a photo gone since the page loaded is named and can be left out; the cap and a refusal say what they are, not «جرّب تاني»; and whatever happened comes into view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { mock, pop, piece } = await aiPopup(page);
  mock.products.find((p) => p.id === RUNNER).image_url = null; // on the site, after the page read it
  await pop.locator('[data-bndl-ai-go]').click();
  const gone = pop.getByText('صورة Linen Runner ماتقرتش من الموقع — شيل علامتها أو غيّر صورتها على الموقع، وجرّب تاني');
  await expect(gone).toBeInViewport({ ratio: 0.9 }); // under the fields, below the fold: brought up by itself
  expect(mock.aiRuns.filter((r) => /طقم/.test(r.label || ''))).toHaveLength(0); // nothing made, nothing paid
  await piece(RUNNER).click(); await expect(piece(RUNNER)).toHaveAttribute('aria-checked', 'false');
  mock.imgFail = 'ai_cap'; await pop.locator('[data-bndl-ai-go]').click();
  await expect(pop).toContainText('سقف صور الذكاء الاصطناعي للشهر ده خلص'); await expect(pop).not.toContainText('ماتقرتش');
  mock.imgFail = 'refused'; await pop.locator('[data-bndl-ai-go]').click();
  await expect(pop).toContainText('الذكاء الاصطناعي رفض الطلب ده — غيّر القطع أو المكان وجرّب تاني');
  mock.imgFail = null; await pop.locator('[data-bndl-ai-go]').click();
  await expect(pop.locator('[data-bndl-ai-prev]')).toBeInViewport({ ratio: 0.9 });
  expect(creates(mock).at(-1).product_ids).toEqual([MIRROR, VASE]);
  // nothing is written until «استخدم الصورة»: closed here, the draft has no picture
  await pop.getByRole('button', { name: 'إلغاء' }).click(); await expect(pop).toHaveCount(0);
  expect(savedBundle(mock).main).toBeNull();
});

test('B2b: five pieces — four go, the popup says which are left out, and a model that takes fewer photos than that is locked with how many it takes', async ({ page }) => {
  const { mock, pop, piece } = await aiPopup(page, { more: [880001, 880002] });
  const all = pop.locator('[data-bndl-ai-piece]'); await expect(all).toHaveCount(5);
  await expect(pop.locator('[data-bndl-ai-piece][aria-checked=true]')).toHaveCount(4);
  await expect(piece(880002)).toContainText('الحد 4 صور — شيل واحدة الأول');
  await expect(pop.locator('[data-bndl-ai-left]')).toHaveText('الصورة بتاخد 4 قطع بالكتير. القطع اللي من غير علامة مش هتبان في الصورة.');
  await piece(880002).click(); await expect(piece(880002)).toHaveAttribute('aria-checked', 'false');
  // the platform hands a model its first photos only: one that takes three would leave the fourth piece out in silence
  const menu = async () => { await pop.locator('#bndl-ai-model').click(); const m = page.locator('.menu[role=listbox]').last(); await expect(m).toBeVisible(); return m; };
  const three = (m) => m.getByRole('option', { name: /Qwen Image 3 — تعديل/ });
  let m = await menu();
  await expect(three(m)).toHaveAttribute('aria-disabled', 'true'); await expect(three(m)).toContainText('بياخد 3 صور بس');
  await expect(m.getByRole('option', { name: /Ideogram 4\.0/ })).toContainText('بياخد صورة واحدة بس');
  await page.keyboard.press('Escape'); await expect(page.locator('.menu[role=listbox]')).toHaveCount(0);
  // one fewer and it opens; the freed place takes the fifth
  await piece(RUNNER).press('Space'); await expect(piece(RUNNER)).toHaveAttribute('aria-checked', 'false'); await expect(piece(RUNNER)).toBeFocused();
  m = await menu(); await expect(three(m)).toBeVisible(); await expect(three(m)).not.toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape'); await expect(page.locator('.menu[role=listbox]')).toHaveCount(0);
  await piece(880002).click(); await expect(piece(880002)).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => mock.imgPrices.at(-1).refs).toBe(4);
  await pop.locator('[data-bndl-ai-go]').click(); await expect(pop.locator('[data-bndl-ai-prev]')).toBeVisible();
  expect(creates(mock)[0].product_ids).toEqual([MIRROR, VASE, 880001, 880002]); // in the bundle's order, whatever order they were marked in
  // none marked: nothing to make a picture of
  for (const id of [MIRROR, VASE, 880001, 880002]) await piece(id).click();
  await expect(pop.locator('[data-bndl-ai-again]')).toBeDisabled();
});
