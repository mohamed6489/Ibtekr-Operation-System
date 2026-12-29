import { test, expect } from '@playwright/test';
import { LIVE } from './supabase-mock.mjs';
import { bundleSetup, openBundle, addPiece, next, toStep, PIECES, NUMBERS, OPS } from './bundle-walk.mjs';
import { signIn } from './tour-walk.mjs';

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
      await toStep(page, 5, { pct: 12, added: true });
      await expect(page.locator('.fl-card:has([data-bundle-card]) h2')).toContainText('ملخص الطقم');
      await page.locator('[data-bundle-save]').click();
      await expect(page.locator('.toast.show')).toContainText('اتحفظت كمسودة');
      expect(mock.unhandled).toEqual([]);
    });
  });
}

// B2b (29 Dec — brief-B2b-v1): «ولّد من صور القطع» in the bundle's «الصور» step. The popup lists the set's pieces with their photos, a
// piece the site has no photo of is shut with its reason, and nothing is generated until at least one piece is picked (the server refuses
// the whole request when one reference cannot be read — the Deno test of create covers that half).
test('B2b: the AI picture popup — the pieces, the shut ones with their reason, and no generation without a picked piece', async ({ page }) => {
  await bundleSetup(page);
  await openBundle(page);
  await toStep(page, 4);
  const ai = page.locator('[data-bundle-ai]');
  await expect(ai).toBeVisible();
  await ai.click();
  const pop = page.locator('[data-bndl-ai]');
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('القطع اللي هتظهر في الصورة');
  // the walk's three pieces carry no photo on the site: each row is shut and says why, and «ولّد الصورة» waits for a picked piece
  await expect(pop.locator('[data-bndl-ai-piece]')).toHaveCount(PIECES.length);
  await expect(pop.locator('[data-bndl-ai-piece][disabled]')).toHaveCount(PIECES.length);
  await expect(pop).toContainText('مالهاش صورة على الموقع');
  await expect(pop.locator('[data-bndl-ai-go]')).toBeDisabled();
  await expect(pop).toContainText('الصورة بتتعمل من صور القطع نفسها على الموقع');
});
