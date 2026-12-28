import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoAt, cairoDay, cairoStamp } from './cairo.mjs';

// The images tool (phase 5.4 T8, docs/superpowers/plans/2026-10-31-phase-5-4-images.md): the «الصور» card and the product page's
// «ولّد صور بالذكاء الاصطناعي» open it; words → images, a product's photo → images, an edit of a product's photo; the credits
// before the call; «احفظ على المنتج» through product_images_add after a confirmation; «سجل الصور»; the admin's image settings; the
// permissions. Mock only: the cases assert what the mock recorded (imgCalls, aiRuns, productWrites, imgObjects).
const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local'; const ADMIN = 'admin.dev@ibtekr.local';
const OPS_ID = '00000000-0000-4000-8000-000000000002';
const SKU = 'IBTA4040PAHC000013'; // the mirror's Cushion (9001)
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  mock.products.find((p) => p.id === 9001).image_url = 'https://ibtekr.stage.test/wp-content/uploads/cushion.jpg'; // an https photo the server may fetch
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function openProducts(page, email = OPS) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="products"]').click();
  await page.locator('#pg-products [role=tab]', { hasText: 'سجل المنتجات' }).click(); // decision 62: the page opens on «نظرة عامة»
  await expect(page.locator('#pg-products .pr-table')).toBeVisible();
}
const openTool = async (page) => { await page.getByRole('tab', { name: 'إضافة' }).click(); await page.locator('[data-tool="images"]').click(); await expect(page).toHaveURL(/#products-tool-images$/); };

test('words → images: the card opens the tool; the shape, the count and the model → one create call with the credits shown first; the results under the member; «احفظ على المنتج» by SKU after a confirmation → product_images_add; the history', async ({ page }) => {
  await openProducts(page);
  await openTool(page);
  await expect(page.locator('#pg-products')).toContainText('لسه مفيش صور');
  await page.getByRole('tab', { name: 'نص لصورة' }).click();
  await page.locator('[data-igrun]').click();
  await expect(page.locator('[data-igprob]')).toHaveText('اكتب وصف الصورة'); // nothing sent without words
  expect(mock.imgCalls).toEqual([]);
  await page.fill('#ig-prompt', 'a macrame bag on a rattan chair');
  await page.locator('[data-igshape="home"]').click(); await page.locator('[data-igcount="2"]').click();
  // 2026-12-23-ai-models-live.md: the platform (Magnific API here), its model and this image's price before «اعمل الصور» (the one picker)
  await expect(page.locator('#ig-tool')).toContainText('Magnific API');
  await expect(page.locator('[data-mp-price]')).toContainText('75 كريدت Magnific API (تقدير) — صورة واحدة');
  await page.locator('#ig-model').click(); await page.getByRole('option', { name: /Seedream 5 Lite/ }).click();
  await expect(page.locator('[data-mp-price]')).toContainText('50 كريدت Magnific API');
  await page.locator('[data-igrun]').click();
  await expect(page.locator('.ig-it')).toHaveCount(2);
  const one = { action: 'create', by: OPS, source: 'text', shape: 'home', prompt: 'a macrame bag on a rattan chair', count: 1, model: 'seedream-5-lite', tool: 'magnific_api', size: '700x800' };
  expect(mock.imgCalls).toEqual([one, one]); // the picked platform makes one image a request
  expect([...mock.imgObjects.keys()].every((k) => k.startsWith(OPS_ID + '/'))).toBe(true);
  // decision 7: the browser re-encoded both PNG results as WebP and handed them back (action webp, with the run) — the originals are gone
  expect(mock.webpCalls.map((c) => [c.by, c.bucket, /\.png$/.test(c.path), c.bytes > 12, c.run_id])).toEqual([[OPS, 'ai-images', true, true, 1], [OPS, 'ai-images', true, true, 2]]);
  expect([...mock.imgObjects.keys()].map((k) => k.slice(-5))).toEqual(['.webp', '.webp']);
  expect(mock.aiRuns.flatMap((r) => r.output.paths)).toEqual([...mock.imgObjects.keys()]);
  await expect(page.locator('#pg-products')).toContainText('100 كريدت');
  await expect(page.locator('.ig-it img').first()).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/ai-images\//); // the signed URL landed
  // save on a product: the SKU names it, the confirmation, then one product_images_add with the two paths
  await page.locator('[data-igsave]').click();
  await expect(page.locator('.toast, [role=status]').last()).toContainText('اكتب SKU');
  await page.fill('#ig-sku', SKU);
  await expect(page.locator('#pg-products')).toContainText('Cushion');
  await page.locator('[data-igsave]').click();
  await expect(page.locator('.modal')).toContainText('تحفظ 2 صورة على «Cushion»');
  await page.locator('.modal [role=checkbox]').click(); // «خليها في الأول»
  await page.locator('[data-igsave-ok]').click();
  await expect.poll(() => (mock.productWrites || []).map((w) => [w.action, w.by, w.id, w.paths.length, w.first])).toEqual([['product_images_add', OPS, 9001, 2, true]]);
  expect(mock.productWrites[0].paths).toEqual([...mock.imgObjects.keys()]);
  expect(mock.products.find((p) => p.id === 9001).image_count).toBe(5);
  await expect.poll(() => mock.activityRows.filter((x) => x.action === 'product.images.add').map((x) => x.new_value)).toEqual(['#9001 · 2 images first']);
  // «سجل الصور»: the run with its credits; «افتح» brings the images back
  await page.locator('[data-ihistory]').click();
  await expect(page.locator('.modal')).toContainText('a macrame bag');
  await expect(page.locator('.modal')).toContainText('50');
  await page.locator('.modal [data-ihopen="1"]').click();
  await expect(page.locator('.ig-it')).toHaveCount(1);
});

test('a product\'s photo → images (source image + product_id), an edit of the product\'s photo (upscale → one image), a refusal shown, the product page button opens the tool on the product', async ({ page }) => {
  await openProducts(page);
  await openTool(page);
  // the SKU found in the mirror first: a run before it is refused on the page (CI, 5 Nov); typed again while the tool's first renders
  // settle (CI, 12 Nov: a render right after the tool opened left the field empty once)
  await expect(async () => { await page.fill('#ig-sku', SKU); await expect(page.locator('.field:has(#ig-sku) .help')).toContainText('Cushion', { timeout: 1500 }); }).toPass({ timeout: 10000 });
  await page.locator('[data-igshape="detail"]').click();
  await page.locator('[data-igrun]').click();
  await expect(page.locator('.ig-it')).toHaveCount(1);
  expect(mock.imgCalls.at(-1)).toEqual({ action: 'create', by: OPS, source: 'image', shape: 'detail', count: 1, model: 'seedream-5-pro', tool: 'magnific_api', size: '700x800', product_id: 9001 });
  await expect(page.locator('#pg-products')).toContainText('لـ «Cushion»');
  // the edit tab on the same product
  await page.getByRole('tab', { name: 'تعديل الصورة' }).click();
  await page.locator('[data-igop="upscale"]').click();
  await expect(page.locator('[data-igcost]')).toContainText('75 كريدت');
  await page.locator('[data-igrun]').click();
  await expect(page.locator('.ig-it')).toHaveCount(1);
  expect(mock.imgCalls.at(-1)).toEqual({ action: 'edit', by: OPS, op: 'upscale', model: 'seedream-5-pro', options: { scale: 2 }, product_id: 9001 });
  expect(mock.aiRuns.map((r) => [r.action, r.source, r.product_id, r.status, r.credits])).toEqual([['image', 'tool', 9001, 'ok', 75], ['image', 'edit', 9001, 'ok', 75]]);
  // the AI refusing → the message, nothing stored
  mock.imgFail = 'refused';
  await page.locator('[data-igrun]').click();
  await expect(page.locator('#pg-products')).toContainText('الـ AI رفض الطلب ده');
  expect(mock.imgObjects.size).toBe(2);
  mock.imgFail = null;
  // from the product page: «ولّد صور بالذكاء الاصطناعي» in the images tab opens the tool on that product
  await page.evaluate(() => { location.hash = 'products-edit-9001-images'; });
  await expect(page).toHaveURL(/#products-edit-9001-images$/);
  await expect(page.locator('[data-pimg]')).toBeVisible();
  await page.locator('[data-pimg]').click();
  await expect(page).toHaveURL(/#products-tool-images-9001$/);
  await expect(page.locator('#ig-sku')).toHaveValue(SKU);
  await expect(page.locator('#pg-products')).toContainText('Cushion');
});

test('decision 15 — «صورة المقاس» in the tool: a site product by SKU, its sizes read from the site (product_get) and editable, the dimension-drawing call (shape size + sizes + product_id) with the member\'s notes; letters alone are refused before any call', async ({ page }) => {
  await openProducts(page);
  await openTool(page);
  await page.getByRole('tab', { name: 'صورة المقاس' }).click();
  await page.locator('[data-igrun]').click();
  await expect(page.locator('[data-igprob]')).toHaveText('اكتب SKU منتج موجود على الموقع');
  await page.fill('#ig-sku', SKU);
  await expect(page.locator('#ig-sizes')).toHaveValue('50×50 cm'); // the site's size, read once
  await page.fill('#ig-sizes', 'M, L');
  await page.locator('[data-igrun]').click();
  await expect(page.locator('[data-igprob]')).toHaveText('اكتب المقاس بالأرقام: عرض × ارتفاع (× عمق)');
  expect(mock.imgCalls).toEqual([]);
  await page.fill('#ig-sizes', '40×180×30, 30×120');
  await page.fill('#ig-prompt', 'وضّح الحزام');
  await page.locator('[data-igrun]').click();
  await expect(page.locator('.ig-it')).toHaveCount(1);
  expect(mock.imgCalls.at(-1)).toEqual({ action: 'create', by: OPS, source: 'image', shape: 'size', sizes: ['40×180×30', '30×120'], prompt: 'وضّح الحزام', count: 1, model: 'seedream-5-pro', tool: 'magnific_api', size: '700x800', product_id: 9001 });
  await expect(page.locator('#pg-products')).toContainText('لـ «Cushion»');
  expect(mock.aiRuns.map((r) => [r.action, r.source, r.product_id, r.label])).toEqual([['image', 'tool', 9001, 'Cushion — المقاس']]);
});

test('permissions and settings: accounts sees «محتاج صلاحية» and an empty tool; the admin\'s «إعدادات الصور» shows the month\'s credits and saves the default model and the credit cap into the row «ai»', async ({ page }) => {
  await openProducts(page, ACCOUNTS);
  await page.getByRole('tab', { name: 'إضافة' }).click();
  await expect(page.locator('[data-tool="images"]')).toContainText('محتاج صلاحية');
  await page.goto('/#products-tool-images');
  await expect(page.locator('#pg-products')).toContainText('مش مسموحلك تستخدم أداة الصور');
  // a sign-out this page did not start through the shell makes block 28 reload the page (the SIGNED_OUT listener): wait for that reload
  // before the next page.goto — racing it fails with «interrupted by another navigation» (CI, 11 Nov)
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => window.IBAuth && window.IBAuth.signOut ? window.IBAuth.signOut() : null).catch(() => {})]);
  await openProducts(page, ADMIN);
  await openTool(page);
  await page.locator('[data-img-settings]').click();
  await expect(page.locator('.modal [data-img-spend]')).toContainText('كريدت الشهر ده');
  await page.locator('[data-img-probe]').click();
  await expect(page.locator('[data-img-probe-out]')).toContainText('متصل ✓'); // the provider's account shape, keys only
  await expect(page.locator('[data-img-probe-out]')).toContainText('"credits":"number"');
  await page.locator('.modal #img-def-model').click(); await page.getByRole('option', { name: /Gemini 2.5 Flash/ }).click();
  await page.fill('.modal #img-cap', '5000');
  await page.locator('[data-img-save]').click();
  await expect(page.locator('.modal')).toBeHidden();
  expect(mock.settings.find((s) => s.section === 'ai').data).toEqual({ image_model: 'gemini-2-5-flash', image_monthly_credits: 5000 });
  await expect(page.locator('#ig-model')).toContainText('Gemini 2.5 Flash'); // the tool's model follows
  await expect.poll(() => mock.activityRows.filter((x) => x.action === 'product.ai.image.settings').map((x) => x.new_value)).toEqual(['gemini-2-5-flash · 5000 credits']);
});

test('not_configured told apart: the secret missing on the server names the secret; the provider refusing the key names the HTTP status (the studio slot and the tool)', async ({ page }) => {
  await openProducts(page, ADMIN);
  await openTool(page);
  await page.getByRole('tab', { name: 'نص لصورة' }).click();
  await page.fill('#ig-prompt', 'a mug');
  mock.imgFail = 'not_configured';
  await page.locator('[data-igrun]').click();
  await expect(page.locator('#pg-products')).toContainText('مفتاح Magnific API مش متحط (الإعدادات › الربط بالمنصات › Magnific API)');
  mock.imgFail = 'key_refused';
  await page.locator('[data-igrun]').click();
  await expect(page.locator('#pg-products')).toContainText('Magnific رفض المفتاح (HTTP 401)');
  await page.locator('[data-img-settings]').click();
  await page.locator('[data-img-probe]').click();
  await expect(page.locator('[data-img-probe-out]')).toContainText('Magnific رفض المفتاح (HTTP 401)');
  mock.imgFail = null;
});

test('decision 8 — «وارد من Magnific»: a set queued from the site (image_imports) shows on the tool; «استورد» fetches its links into the member\'s folder (0 credits, a run row of source import), the bad link stays out (partial), the results become WebP, «احفظ على المنتج» takes them; an imported set answers done', async ({ page }) => {
  mock.imageImports.push({ id: 1, created_at: '2026-11-01T06:00:00.000Z', created_by: OPS_ID, source: 'magnific', folder: 'ابتكر', label: 'Cushion set', product_id: 9001,
    urls: ['https://pikaso.cdnpk.net/private/production/1/a.jpg?token=exp=1~hmac=x', 'https://pikaso.cdnpk.net/private/production/1/b.png?token=t', 'https://evil.test/c.jpg'], refs: ['A', 'B', 'C'], status: 'pending', paths: null, error: null, run_id: null, done_at: null });
  mock.imageImports.push({ id: 3, created_at: '2026-10-31T06:20:00.000Z', created_by: OPS_ID, source: 'magnific', folder: 'ابتكر', label: 'Failed set', product_id: null, urls: ['https://pikaso.cdnpk.net/private/production/1/q.jpg'], refs: ['Q'], status: 'error', paths: [null], error: 'import_failed', run_id: null, done_at: null });
  mock.imageImports.push({ id: 2, created_at: '2026-11-01T06:10:00.000Z', created_by: '00000000-0000-4000-8000-000000000003', source: 'magnific', folder: 'ابتكر', label: 'Someone else\'s', product_id: null, urls: ['https://pikaso.cdnpk.net/private/production/1/z.jpg'], refs: ['Z'], status: 'pending', paths: null, error: null, run_id: null, done_at: null });
  await openProducts(page);
  await openTool(page);
  await expect(page.locator('#pg-products')).toContainText('وارد من Magnific');
  await expect(page.locator('#pg-products')).toContainText('Cushion set');
  await expect(page.locator('#pg-products')).not.toContainText('Someone else'); // another member's row is not read
  await page.locator('[data-igimport="1"]').click();
  await expect(page.locator('.ig-it')).toHaveCount(2);
  expect(mock.importCalls).toEqual([{ by: OPS, id: 1, target: 'tool' }]);
  expect(mock.imgCalls).toEqual([]); // no provider call, no credits
  await expect(page.locator('#pg-products')).toContainText('وارد من موقع Magnific');
  await expect(page.locator('#pg-products')).toContainText('لـ «Cushion»');
  expect([mock.imageImports[0].status, mock.imageImports[0].paths.length, mock.imageImports[0].paths[2]]).toEqual(['partial', 3, null]);
  expect(mock.aiRuns.map((r) => [r.source, r.credits, r.status, r.output.import_id, r.output.failed])).toEqual([['import', 0, 'ok', 1, 1]]);
  // decision 7 on imports too: the two PNGs became WebP under the member, the run row and the queue row follow
  await expect.poll(() => mock.webpCalls.length).toBe(2);
  expect([...mock.imgObjects.keys()].every((k) => k.startsWith(OPS_ID + '/imp-') && k.endsWith('.webp'))).toBe(true);
  expect(mock.aiRuns[0].output.paths).toEqual([...mock.imgObjects.keys()]);
  // the set stays listed as ناقصة (the bad link); «احفظ على المنتج» works like any result
  await expect(page.locator('#pg-products')).toContainText('ناقصة');
  await page.locator('[data-igsave]').click();
  await expect(page.locator('.modal')).toContainText('تحفظ 2 صورة على «Cushion»');
  await page.locator('[data-igsave-ok]').click();
  await expect.poll(() => (mock.productWrites || []).map((w) => [w.action, w.id, w.paths.length])).toEqual([['product_images_add', 9001, 2]]);
  expect(mock.productWrites[0].paths).toEqual([...mock.imgObjects.keys()]);
  // «سجل الصور» names the source
  await page.locator('[data-ihistory]').click();
  await expect(page.locator('.modal')).toContainText('وارد من Magnific');
  await page.locator('.modal').getByRole('button', { name: 'قفل' }).click();
  // a failed set offers «جرّب تاني» (listed again after the import); one imported in full meanwhile answers done
  await expect(page.locator('[data-igimport="3"]')).toHaveText('جرّب تاني');
  mock.imageImports[1].status = 'ok';
  await page.locator('[data-igimport="3"]').click();
  await expect(page.locator('.toast, [role=status]').last()).toContainText('اتستوردت قبل كده');
});

test('decision 9 — a Magnific set queued for the studio (its items read from the images\' names): «استورد للاستوديو» makes a studio batch with the brand, the items and their photos (no credits, no WebP for the studio\'s references); «افتح الدفعة» lands on step 2 with the products; a partial set is listed as ناقصة', async ({ page }) => {
  const brand = mock.brands[0];
  mock.imageImports.push({ id: 4, created_at: '2026-11-01T07:00:00.000Z', created_by: OPS_ID, source: 'magnific', folder: 'ابتكر', label: 'دفعة أرت كرافت', product_id: null,
    urls: ['https://pikaso.cdnpk.net/private/production/1/a.jpg?token=t', 'https://pikaso.cdnpk.net/private/production/1/b.png?token=t', 'https://evil.test/c.jpg'], refs: ['A', 'B', 'C'], status: 'pending', paths: null, error: null, run_id: null, done_at: null,
    target: 'studio', items: [{ nameEn: 'Boho Cushion', nameAr: 'مخدة بوهيمي', vendorPrice: 350, colors: ['Beige'], sizes: ['45×45'], material: 'Cotton', images: [0, 1] }, { nameEn: 'Stripe Pillow', nameAr: 'مخدة مخططة', vendorPrice: 280, colors: ['Black'], sizes: [], images: [2] }], brand_id: brand.id, vendor_id: null, batch_type: 'Simple', batch_id: null });
  await openProducts(page);
  await openTool(page);
  await expect(page.locator('#pg-products')).toContainText('الاستوديو — 2 منتج · Simple');
  await page.locator('[data-igimport="4"]').click();
  await expect(page.locator('.toast, [role=status]').last()).toContainText('اتعملت دفعة في الاستوديو بـ 2 منتج و2 صورة — 1 صورة ماتنزّلتش');
  expect(mock.importCalls).toEqual([{ by: OPS, id: 4, target: 'studio' }]);
  expect(mock.webpCalls).toEqual([]); // the studio's photos stay as they came (the provider's references are JPG / PNG)
  const batch = mock.studioBatches[0];
  expect([batch.type, batch.brand_id, batch.step, batch.status, batch.created_by, batch.state.brandName, batch.state.items.length]).toEqual(['Simple', brand.id, 2, 'draft', OPS_ID, brand.name, 2]);
  expect(batch.state.items.map((it) => [it.nameEn, it.nameAr, it.vendorPrice, it.colors, it.sizes, !!it.main, it.refs.length])).toEqual([['Boho Cushion', 'مخدة بوهيمي', 350, ['BE'], ['45×45'], true, 1], ['Stripe Pillow', 'مخدة مخططة', 280, ['BK'], [], false, 0]]);
  expect([...mock.studioObjects.keys()].filter((k) => k.startsWith(batch.id + '/')).map((k) => k.replace(/-[a-z0-9]+\.png$/, ''))).toEqual([batch.id + '/row1-main', batch.id + '/row2-ref']);
  expect(mock.aiRuns.map((r) => [r.source, r.credits, r.batch_id, r.output.items, r.output.failed])).toEqual([['import', 0, batch.id, 2, 1]]);
  expect([mock.imageImports[0].status, mock.imageImports[0].batch_id]).toEqual(['partial', batch.id]);
  // the note with the batch, the row still listed as ناقصة; «افتح الدفعة» → the studio's intake step with the products and their photos
  await expect(page.locator('#pg-products')).toContainText('ناقصة');
  await page.locator('[data-igbatch]').click();
  await expect(page).toHaveURL(new RegExp('#products-studio-' + batch.id + '-2$'));
  await expect(page.locator('#pg-products')).toContainText('Boho Cushion');
  await expect(page.locator('#pg-products')).toContainText('Stripe Pillow');
  await expect(page.locator('#pg-products')).toContainText('متطابق ✓'); // Boho Cushion with its photo
  await expect(page.locator('#pg-products')).toContainText('ناقص صورة'); // Stripe Pillow: its link failed
});

test('decision 10 (c) — the site\'s results back into the batch they were made for: «استورد للدفعة» puts them in the products\' empty image slots (no credits, no WebP), «افتح الدفعة» lands on the images step with them', async ({ page }) => {
  const SB = '0b6f2f5e-1d2c-4a8b-9e3f-000000000077';
  mock.studioObjects.set(SB + '/row1-main-x.jpg', { type: 'image/jpeg', size: 10 }); mock.studioObjects.set(SB + '/row2-main-x.jpg', { type: 'image/jpeg', size: 10 });
  mock.studioBatches.unshift({ id: SB, title: 'Art Craft — Simple · 2026-11-01', brand_id: mock.brands[0].id, vendor_id: null, type: 'Simple', step: 6, status: 'draft', result: null, created_by: OPS_ID, updated_at: '2026-11-01T07:00:00.000Z', archived_at: null,
    state: { v: 1, type: 'Simple', vary: ['color'], mode: 'photos', brandId: mock.brands[0].id, brandName: 'Art Craft', vendorId: null, vendorName: '', rate: 30, fee: null, sheet: null, imgCount: 4,
      items: [{ key: 'k1', nameEn: 'Boho Cushion', nameAr: 'مخدة بوهيمي', vendorPrice: 350, colors: ['BE'], unknownColors: [], sizes: [], material: 'Cotton', style: '', weight: '', stock: null, onDemand: false, shortDesc: '', shortDescAr: '', categories: [], main: SB + '/row1-main-x.jpg', refs: [], slots: [SB + '/row1-main-x.jpg'], colorImages: {}, variations: [], sheetVariations: null },
        { key: 'k2', nameEn: 'Stripe Pillow', nameAr: 'مخدة مخططة', vendorPrice: 280, colors: ['BK'], unknownColors: [], sizes: [], material: '', style: '', weight: '', stock: null, onDemand: false, shortDesc: '', shortDescAr: '', categories: [], main: SB + '/row2-main-x.jpg', refs: [], slots: [], colorImages: {}, variations: [], sheetVariations: null }] } });
  mock.imageImports.push({ id: 5, created_at: '2026-11-01T08:00:00.000Z', created_by: OPS_ID, source: 'magnific', folder: 'ابتكر', label: 'نتائج Magnific — Art Craft', product_id: null,
    urls: ['https://pikaso.cdnpk.net/private/production/1/r1.jpg?token=t', 'https://pikaso.cdnpk.net/private/production/1/r2.jpg?token=t', 'https://pikaso.cdnpk.net/private/production/1/r3.jpg?token=t'], refs: ['R1', 'R2', 'R3'], status: 'pending', paths: null, error: null, run_id: null, done_at: null,
    target: 'batch', items: [{ index: 0, images: [0, 1] }, { index: 1, images: [2] }], brand_id: null, vendor_id: null, batch_type: 'Simple', batch_id: SB });
  await openProducts(page);
  await openTool(page);
  await expect(page.locator('#pg-products')).toContainText('دفعة موجودة — 2 منتج');
  await page.locator('[data-igimport="5"]').click();
  await expect(page.locator('.toast, [role=status]').last()).toContainText('اتحطت 3 صورة في خانات منتجات الدفعة');
  expect(mock.importCalls).toEqual([{ by: OPS, id: 5, target: 'batch' }]);
  expect(mock.webpCalls.map((c) => [c.bucket, /\.png$/.test(c.path)])).toEqual([['studio', true], ['studio', true], ['studio', true]]); // decision 14: the results end 700×800 WebP
  const batch = mock.studioBatches.find((b) => b.id === SB);
  expect(batch.state.items[0].slots.length).toBe(3); expect(batch.state.items[0].slots[0]).toBe(SB + '/row1-main-x.jpg');
  expect(batch.state.items[0].slots.slice(1).map((k) => k.replace(/-[a-z0-9]+-(\d)\.webp$/, '-$1'))).toEqual([SB + '/gen-0-imp-1', SB + '/gen-0-imp-2']);
  expect(batch.state.items[1].slots.map((k) => k.replace(/-[a-z0-9]+-(\d)\.webp$/, '-$1'))).toEqual([SB + '/gen-1-imp-3']);
  expect([mock.imageImports.at(-1).status, mock.aiRuns.at(-1).source, mock.aiRuns.at(-1).output.placed]).toEqual(['ok', 'import', 3]);
  // «افتح الدفعة» → the images step, the slots filled
  await page.locator('[data-igbatch]').click();
  await expect(page).toHaveURL(new RegExp('#products-studio-' + SB + '-6$'));
  await expect(page.locator('#pg-products .tot-bar')).toContainText('3 من 8'); // the intake photo left slot 1 (the owner, 1 Nov): the three results only
});

test('decision 11 — the admin links the system\'s Magnific account from «إعدادات الصور»: the sign-in link leaves the app, Magnific comes back to magnific-callback.html, the code becomes the link; then the settings show the account and unlink', async ({ page }) => {
  await openProducts(page, ADMIN);
  await openTool(page);
  await page.locator('[data-img-settings]').click();
  await expect(page.locator('.modal [data-img-bridge]')).toContainText('مش مربوط');
  // Magnific's sign-in (mocked) sends the browser straight back with a code
  await page.route('https://auth.mock/**', (route) => { const u = new URL(route.request().url()); route.fulfill({ status: 302, headers: { location: 'http://localhost:4173/magnific-callback.html?code=code-mock-1234&state=' + u.searchParams.get('state') } }); });
  // owner batch 2 decision 12: the account links from «الإعدادات › الربط بالمنصات» — the tool's box points there
  await page.locator('.modal [data-img-bridge-settings]').click();
  await expect(page).toHaveURL(/#settings-integrations$/);
  await page.locator('#pg-settings [role=tab]', { hasText: 'الذكاء الاصطناعي' }).click();
  await page.locator('#pg-settings [data-integ-bridge]').click();
  await expect(page).toHaveURL(/magnific-callback\.html$/);
  await expect(page.locator('#cb-title')).toHaveText('اتربط حساب Magnific ✓');
  await expect(page.locator('#cb-text')).toContainText('owner@ibtekr.club');
  expect(mock.oauthStates.map((s) => s.used)).toEqual([true]);
  expect(mock.magnific.linked).toBe(true);
  expect(mock.bridgeCalls.map((c) => c.action).filter((a) => a !== 'bridge_status' && a !== 'bridge_tool_last')).toEqual(['bridge_link', 'bridge_callback']);
  await page.locator('#cb-back').click();
  await expect(page).toHaveURL(/#settings-integrations$/); // batch 2 decision 12: the callback returns to the settings
  await page.evaluate(() => { location.hash = 'products-tool-images'; });
  await expect(page.locator('[data-img-settings]')).toBeVisible();
  await page.locator('[data-img-settings]').click();
  await expect(page.locator('.modal [data-img-bridge]')).toContainText('مربوط بحساب');
  await expect(page.locator('.modal [data-img-bridge]')).toContainText('owner@ibtekr.club');
  // decision 12: the category prompts read from the owner's template (the mock adds a category and refreshes a prompt)
  await page.locator('[data-img-prompts-sync]').click();
  await expect(page.locator('[data-img-prompts-out]')).toHaveText('اتقرت 3 فئة · 7 برومبت');
  expect(mock.shotPrompts.find((x) => x.category === 'كرسي' && x.shot === 1).prompt).toBe('CHAIR FOCUS PROMPT v2');
  expect(mock.bridgeCalls.at(-1).action).toBe('bridge_prompts_sync');
  await expect.poll(() => mock.activityRows.filter((x) => x.action === 'product.ai.bridge.prompts').map((x) => x.new_value)).toEqual(['3 categories · 7 prompts']);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = 'settings-integrations'; });
  await page.locator('#pg-settings [role=tab]', { hasText: 'الذكاء الاصطناعي' }).click();
  await page.locator('#pg-settings [data-integ-bridge-unlink]').click();
  await page.getByRole('button', { name: 'إلغاء الربط', exact: true }).last().click();
  await expect.poll(() => mock.magnific.linked).toBe(false);
  // a spent or wrong state on the callback page says so
  await page.goto('/magnific-callback.html?code=code-mock-1234&state=' + mock.oauthStates[0].state);
  await expect(page.locator('#cb-text')).toContainText('انتهت صلاحية الربط');
});

// 2026-12-23-ai-models-live.md decision 12 (the live test on the site, 23 Dec): Higgsfield's image read «1 كريدت (≈ $0.00)» — its run
// holds cents: the footer and the history say its dollars; the linked Magnific account's credits all spent read «الـ AI مارجّعش صورة
// سليمة» — now its own words, nothing spent, and «رصيده خلص» beside the platform at once (no new read of the list)
test('decision 12 — Higgsfield\'s image costs its dollars in the footer and the history; the Magnific account out of credits says so and shows «رصيده خلص» at once', async ({ page }) => {
  mock.imgTools = { linked: ['magnific', 'higgsfield'] };
  await openProducts(page);
  await openTool(page);
  await page.getByRole('tab', { name: 'نص لصورة' }).click();
  await page.fill('#ig-prompt', 'a macrame bag on a rattan chair');
  await page.locator('#ig-tool').click(); await page.locator('.menu[role=listbox]').last().getByRole('option', { name: /^Higgsfield/ }).click();
  await expect(page.locator('#ig-tool')).toContainText('Higgsfield');
  await page.locator('[data-igrun]').click();
  await expect(page.locator('.ig-it')).toHaveCount(1);
  await expect(page.locator('[data-ig-cost]')).toHaveText('$0.04');
  await expect(page.locator('#pg-products')).not.toContainText('كريدت (≈');
  await page.locator('[data-ihistory]').click();
  await expect(page.locator('.modal')).toContainText('$0.04');
  await page.locator('.modal').getByRole('button', { name: 'قفل' }).click();
  // the account: Magnific refuses for its credits — its words, no credit spent, the platform «رصيده خلص» without another read
  await page.locator('#ig-tool').click(); await page.locator('.menu[role=listbox]').last().getByRole('option', { name: /^Magnific \(بكريدت الحساب\)/ }).click();
  await expect(page.locator('#ig-tool')).toContainText('Magnific (بكريدت الحساب)');
  mock.imgFail = 'credits_low'; const reads = mock.imgToolsCalls;
  await page.locator('[data-igrun]').click();
  await expect(page.locator('#pg-products')).toContainText('رصيد كريدت حساب Magnific خلص');
  expect(mock.aiRuns.at(-1)).toMatchObject({ status: 'error', error: 'credits_low', credits: 0, tool: 'magnific' });
  await page.locator('#ig-tool').click();
  await expect(page.locator('.menu[role=listbox]').last().getByRole('option', { name: /^Magnific \(بكريدت الحساب\).*رصيده خلص/ })).toBeVisible();
  expect(mock.imgToolsCalls).toBe(reads); // the state came with the refusal itself
  await page.keyboard.press('Escape');
});

// 2026-12-23-ai-models-live.md decision 13 (Safwat 24 Dec — «صلّح سجل الصور»): the log said «video» beside an image made on a tool's
// cap (ai_video_credits_start writes source «video» — 0187) and «campaign» beside a campaign's piece, and it listed the video clips
// too. Now: where each image was made and the platform that made it, in Arabic, the model under the platform; the clips left out.
// The rows are seeded as the server keeps them (a capped run: source «video», its image cap's key in tool).
test('decision 13 — «سجل الصور»: «المكان» and «المنصة» in Arabic (a capped run by its bucket, the model under the platform), never «video» / «campaign»; the video clips left out', async ({ page }) => {
  const at = (min) => new Date(Date.now() - min * 60000).toISOString();
  const run = (id, min, x) => ({ id, created_at: at(min), created_by: OPS_ID, action: 'image', status: 'ok', error: null, product_id: null, batch_id: null, item_index: null, credits: 0, cost_usd: 0, ...x });
  mock.imgObjects.set(OPS_ID + '/hf-1.webp', { type: 'image/webp', size: 1, by: 'ai' });
  mock.mkt.objects.set('c1/gen-1.png', { type: 'image/png' });
  mock.aiRuns.push(
    run(901, 1, { source: 'video', tool: 'higgsfield_img', label: 'مخدة مكرمية بيج', model: 'higgsfield-ai-soul-v2-standard', credits: 1, output: { provider: 'higgsfield', bucket: 'ai-images', paths: [OPS_ID + '/hf-1.webp'] } }),
    run(902, 2, { source: 'campaign', tool: null, label: 'اختبار · بوست 1', model: 'seedream-5-pro', output: { provider: 'magnific', bucket: 'marketing', paths: ['c1/gen-1.png'] } }),
    run(903, 3, { source: 'video', tool: 'higgsfield', label: 'فيديو 1 · المشهد 1', model: null, credits: 30, output: { job: 'j-1', credits: 30 } }),
    run(904, 4, { source: 'video', tool: null, label: 'اختبار · فيديو 1 · التجميع', model: null, output: { job: 'j-2' } }));
  await openProducts(page);
  await openTool(page);
  await page.locator('[data-ihistory]').click();
  const modal = page.locator('.modal');
  await expect(modal.locator('th')).toContainText(['المكان', 'المنصة']);
  await expect(modal.locator('tbody tr')).toHaveCount(2); // the two images; the clip and the assembly are not in the image log
  const hf = modal.locator('tbody tr', { has: page.locator('[data-ih-platform="higgsfield"]') });
  await expect(hf.locator('[data-ih-place="tool"]')).toHaveText('أداة الصور'); // kept in ai-images: made in the images tool
  await expect(hf.locator('[data-ih-platform]')).toContainText('Higgsfield');
  await expect(hf.locator('[data-ih-platform]')).toContainText('Soul 2.0'); // the catalog's name of the model the run kept
  await expect(hf).toContainText('$0.01');
  await expect(hf.locator('.thumb img')).toHaveCount(1); // its picture drawn in once its signed link lands (ib:images) — not the empty frame
  const camp = modal.locator('tbody tr', { has: page.locator('[data-ih-place="campaign"]') });
  await expect(camp.locator('[data-ih-place]')).toHaveText('الكامبين');
  await expect(camp.locator('[data-ih-platform="magnific_any"]')).toContainText('Magnific');
  await expect(modal).not.toContainText('video');
  await expect(modal).not.toContainText('campaign');
  await expect(modal).not.toContainText('المشهد 1');
  await expect(modal).not.toContainText('التجميع');
  // the query asked for the images only (IBImages.history's or — the mock refuses any other)
  await page.locator('.modal').getByRole('button', { name: 'قفل' }).click();
});

// decision 14 (found before the live picture of «سجل الصور», 24 Dec): a row whose file is gone (the storage's «not found» — the log
// outlives its files: the cleanup after 30 days, the images deleted after a test) was asked for its link again at every drawing of the
// popup — a request loop, 175 requests in 3 seconds for one image. Now one request; the row says «الصورة مش موجودة» with nothing to open.
test('decision 14 — «سجل الصور»: an image whose file is gone is asked for once while the popup stays open (no request loop), says «الصورة مش موجودة» and has no «افتح»', async ({ page }) => {
  const at = (min) => new Date(Date.now() - min * 60000).toISOString();
  const run = (id, min, x) => ({ id, created_at: at(min), created_by: OPS_ID, action: 'image', status: 'ok', error: null, product_id: null, batch_id: null, item_index: null, credits: 0, cost_usd: 0, ...x });
  mock.imgObjects.set(OPS_ID + '/here-1.webp', { type: 'image/webp', size: 1, by: 'ai' });
  mock.aiRuns.push(
    run(911, 1, { source: 'video', tool: 'higgsfield_img', label: 'صورة ملفها اتمسح', model: 'higgsfield-ai-soul-v2-standard', credits: 1, output: { provider: 'higgsfield', bucket: 'ai-images', paths: [OPS_ID + '/gone-1.webp'] } }),
    run(912, 2, { source: 'tool', tool: null, label: 'صورة موجودة', model: 'seedream-5-pro', credits: 75, output: { provider: 'magnific', bucket: 'ai-images', paths: [OPS_ID + '/here-1.webp'] } }));
  const signs = { gone: 0, here: 0 };
  // the sign itself is a POST (the picture's own GET on the signed link is no sign)
  page.on('request', (r) => { const u = r.url(); if (r.method() !== 'POST' || !u.includes('/storage/v1/object/sign/ai-images/')) return; if (u.includes('gone-1.webp')) signs.gone += 1; if (u.includes('here-1.webp')) signs.here += 1; });
  await openProducts(page);
  await openTool(page);
  await page.locator('[data-ihistory]').click();
  const modal = page.locator('.modal');
  const gone = modal.locator('tbody tr', { hasText: 'صورة ملفها اتمسح' });
  await expect(gone.locator('[data-ih-gone]')).toHaveText('الصورة مش موجودة'); // said in words, not a frame that looks like it still loads
  await expect(gone.locator('[data-ihopen]')).toHaveCount(0); // nothing to open
  await expect(gone.locator('[data-ih-place]')).toHaveText('أداة الصور'); // the row itself stays (decision 13)
  const here = modal.locator('tbody tr', { hasText: 'صورة موجودة' });
  await expect(here.locator('.thumb img')).toHaveCount(1);
  await expect(here.locator('[data-ihopen]')).toHaveCount(1);
  await page.waitForTimeout(1500); // the popup stays open: the loop asked about a hundred times in this while
  expect(signs).toEqual({ gone: 1, here: 1 });
  await modal.getByRole('button', { name: 'قفل' }).click();
});

// 2026-12-23-ai-models-live.md decision 15 (Safwat 24 Dec — «صلّح الوقت»): the time column wrote the instant's UTC slice («2026-12-23 21:19» was 11:19 PM in
// Cairo). Now Cairo's day and clock in the house words — «اليوم …» · «أمس …» · «14 ديسمبر 12:30 ص» (with the year when it is not
// this one), the 12-hour clock — in «سجل الصور» and in «وارد من Magnific». Every row sits where UTC's day is not Cairo's.
test('decision 15 — «سجل الصور» and «وارد من Magnific»: the time on Cairo\'s clock in the house words (today, yesterday, a day, another year in summer), never the UTC slice', async ({ page }) => {
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const words = (day) => Number(day.slice(8)) + ' ' + MON[Number(day.slice(5, 7)) - 1] + (day.slice(0, 4) !== cairoDay().slice(0, 4) ? ' ' + day.slice(0, 4) : '');
  const past = cairoDay(-10); // a day of this month: the e2e clock keeps a run on days 11–21
  const run = (id, at, label) => ({ id, created_at: at, created_by: OPS_ID, action: 'image', status: 'ok', error: null, product_id: null, batch_id: null, item_index: null, credits: 75, cost_usd: 0,
    source: 'tool', tool: null, label, model: 'seedream-5-pro', output: { provider: 'magnific', bucket: 'ai-images', paths: [OPS_ID + '/t-' + id + '.webp'] } });
  [921, 922, 923, 924].forEach((id) => mock.imgObjects.set(OPS_ID + '/t-' + id + '.webp', { type: 'image/webp', size: 1, by: 'ai' }));
  mock.aiRuns.push(
    run(921, cairoStamp(0, '00:05'), 'صورة النهارده'), // 22:05 of yesterday on UTC's clock
    run(922, cairoStamp(-1, '23:30'), 'صورة امبارح'),
    run(923, cairoAt(past, '00:30'), 'صورة بعد نص الليل'),
    run(924, cairoAt('2025-07-20', '01:15'), 'صورة الصيف اللي فات')); // summer (+3): 22:15 of 19 July on UTC's clock
  mock.imageImports.push({ id: 7, created_at: cairoAt(past, '00:30'), created_by: OPS_ID, source: 'magnific', folder: 'ابتكر', label: 'Night set', product_id: null,
    urls: ['https://pikaso.cdnpk.net/private/production/1/n.jpg'], refs: ['N'], status: 'pending', paths: null, error: null, run_id: null, done_at: null });
  await openProducts(page);
  await openTool(page);
  await expect(page.locator('#pg-products tr', { hasText: 'Night set' }).locator('[data-ig-when]')).toHaveText(words(past) + ' 12:30 ص'); // «وارد من Magnific»
  await page.locator('[data-ihistory]').click();
  const modal = page.locator('.modal');
  const when = (label) => modal.locator('tbody tr', { hasText: label }).locator('[data-ig-when]');
  await expect(when('صورة النهارده')).toHaveText('اليوم 12:05 ص');
  await expect(when('صورة امبارح')).toHaveText('أمس 11:30 م');
  await expect(when('صورة بعد نص الليل')).toHaveText(words(past) + ' 12:30 ص');
  await expect(when('صورة الصيف اللي فات')).toHaveText('20 يوليو 2025 1:15 ص');
  await expect(modal.locator('tbody')).not.toContainText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/); // no instant's slice left
  await modal.getByRole('button', { name: 'قفل' }).click();
});

// Safwat 27 Dec (docs/superpowers/plans/2026-12-27-products-fixes.md decision 4): «ابعت لـ Magnific» in the images tool
test('«ابعت لـ Magnific» in the images tool: the category suggested, the shots picked, one press sends and builds the flow; the last flow stays after a reload and «هات النتائج» brings its images to «الناتج»', async ({ page }) => {
  mock.magnific.linked = true; mock.products.find((p) => p.id === 9001).name = 'Rattan chair';
  await openProducts(page, ADMIN); await openTool(page);
  const card = page.locator('[data-mg-tool]'); await expect(card).toBeVisible();
  await card.locator('[data-mg-tool-send]').click(); await expect(page.locator('.toast.show')).toContainText('ارفع صورة أو اكتب SKU'); // nothing sent
  await page.fill('#ig-sku', SKU); await page.locator('[data-igcount="2"]').click();
  await expect(card.locator('#mg-cat')).toContainText('كرسي');
  await card.locator('[data-mg-shot="shape"] [role=checkbox]').click(); await card.locator('[data-mg-shot="words"] [role=checkbox]').click();
  await page.fill('#mg-words', 'on a wooden table');
  await card.locator('[data-mg-tool-send]').click();
  await expect(card.locator('[data-mg-last]')).toContainText('آخر فلو — Rattan chair');
  const sent = mock.bridgeCalls.filter((c) => c.action === 'bridge_tool'); expect(sent).toHaveLength(1);
  expect(sent[0].body).toMatchObject({ source: 'image', product_id: 9001, count: 2, size: '700x800', shots: { category: 'كرسي', shape: 'studio', prompt: 'on a wooden table' } });
  await expect(card.locator('[data-mg-tool-open]')).toHaveAttribute('href', /^https:\/\/www\.magnific\.com\//);
  await card.locator('[data-mg-tool-fetch]').click(); await expect(page.locator('.toast.show')).toContainText('شغّل الفلو (Run)');
  mock.magnific.toolResults = 2;
  await card.locator('[data-mg-tool-fetch]').click();
  await expect(page.locator('.ig-it')).toHaveCount(2); await expect(page.locator('#pg-products')).toContainText('من غير كريدت');
  await expect(page.locator('[data-igsave]')).toContainText('(2)');
  for (const [tab, field] of [['نص لصورة', '#ig-prompt'], ['صورة المقاس', '#ig-sizes'], ['تعديل الصورة', '#mg-edit']]) { await page.getByRole('tab', { name: tab }).click(); await expect(page.locator(field)).toBeVisible(); await expect(card.locator('[data-mg-tool-send]')).toBeVisible(); }
});
