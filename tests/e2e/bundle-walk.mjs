import { expect } from '@playwright/test';
import { setup, signIn } from './tour-walk.mjs';

// «الطقم (عرض مجمّع)» (B2, 28 Dec) — the bundle inside «دفعة منتجات جديدة»: the screen's own five steps, walked as the member walks them.
// The three pieces are the brief's own prototype (the header of app/js/pages/bundle-rules.js): 14,500 at 18% · 6,500 at 20% · 550 at 20%,
// three makers → 21,550 · 12% = 2,580 off → 18,970 paid · Ibtekr's share 4,020 → 1,440 left · the ceiling 18.6%.
export const PIECES = [
  { id: 9201, sku: 'IBT-BNDL-001', name: 'Bamboo Mirror', price: 14500, rate: 18, vendor: 1, stock: 6 },
  { id: 9202, sku: 'IBT-BNDL-002', name: 'Linen Runner', price: 6500, rate: 20, vendor: 2, stock: 4 },
  { id: 9203, sku: 'IBT-BNDL-003', name: 'Clay Vase', price: 550, rate: 20, vendor: 3, stock: 10 }];
export const NUMBERS = { total: '21,550', makers: '17,530', ibtekr: '4,020', cap: '18.6%', discount: '2,580', price: '18,970', ibtekrAfter: '1,440', stock: '4' };
export const OPS = 'ops.dev@ibtekr.local'; // M02 — products.add = F, sensitive.commission = N: she may build a bundle, she may not see a share

// the pieces on the site, their commissions and their stock in the hub (the mock's own tables)
export function seedPieces(mock) {
  const T = '2026-01-01T00:00:00Z';
  for (const p of PIECES) {
    mock.products.push({ id: p.id, sku: p.sku, name: p.name, image_url: null, permalink: 'https://ibtekr.club/product/' + p.sku.toLowerCase() + '/',
      vendor_id: p.vendor, price: p.price, status: 'publish', raw: { id: p.id }, updated_at: T, lang: null, translation_ids: { en: p.id, ar: null },
      type: 'simple', regular_price: p.price, sale_price: null, stock_quantity: p.stock, stock_status: 'instock', manage_stock: true, backorders: 'no',
      low_stock_amount: null, total_sales: 0, category_ids: [], brand_ids: [], image_count: 0, weight: null, featured: false, desc_filled: true,
      short_desc_filled: true, woo_modified_at: null, trashed_at: null, attrs: {} });
    mock.productCommissions.push({ product_id: p.id, rate: p.rate, type: 'percentage', fee: 0, updated_at: T });
  }
  mock.productStock = (mock.productStock || []).concat(PIECES.map((p) => ({ sku: p.sku, maker_ready: p.stock, site_sync: false, when_out: 'demand' })));
  return mock;
}
// B2b: the pieces' own photos on the site (the AI picture is made from them) — served here, so a piece is seen in the popup too
export async function seedPhotos(page, mock, ids) {
  for (const id of ids) mock.products.find((p) => p.id === id).image_url = 'https://ibtekr.club/wp-content/uploads/p' + id + '.jpg';
  await page.route('https://ibtekr.club/wp-content/uploads/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#8a6"/></svg>' }));
}
// a bundle already saved, and its own address at a step — a case about one step does not walk the ones before it
export const SAVED = '0b6f2f5e-1d2c-4a8b-9e3f-000000000b2b';
export function seedSaved(mock, ids, bundle = {}) {
  mock.studioBatches.push({ id: SAVED, title: 'طقم البامبو — طقم (عرض مجمّع)', brand_id: null, vendor_id: null, type: 'Bundle', step: 4, status: 'draft', result: null, updated_at: '2026-01-01T00:00:00Z', archived_at: null,
    state: { flow: 2, case: 'bundle', type: 'Bundle', bundle: { pieces: ids.map((id) => ({ productId: id, qty: 1 })), nameAr: 'طقم البامبو', nameEn: 'Bamboo Set', descAr: '', descEn: '', categoryId: null, discountPct: 0, main: null, ...bundle } } });
}
export const savedBundle = (mock) => mock.studioBatches.find((x) => x.id === SAVED).state.bundle;
export async function openSaved(page, step) {
  await page.evaluate((h) => { location.hash = h; }, 'products-flow-' + SAVED + '-' + step);
  await expect(page.locator('[data-bundle-card]')).toBeVisible();
}
// the mock, the pieces and the admin signed in — the three specs that walk the bundle start here
export async function bundleSetup(page, opts = {}) {
  const mock = seedPieces(await setup(page));
  if (opts.photos) await seedPhotos(page, mock, PIECES.map((p) => p.id));
  await signIn(page, opts.who);
  return mock;
}
// «المنتجات › إضافة» → «دفعة منتجات جديدة» → «طقم (عرض مجمّع)» → «ابدأ» — the screen at step 1
export async function openBundle(page) {
  // the menu is a drawer on the phone: the page by its address there, by the menu where the menu shows
  const nav = page.locator('.sidebar .nav-item[data-page="products"]');
  if (await nav.isVisible()) await nav.click(); else await page.evaluate(() => { location.hash = 'products'; });
  await page.locator('#pg-products [role=tab]', { hasText: 'إضافة' }).click();
  await page.getByRole('button', { name: 'استوديو المنتجات — ابدأ دفعة' }).click();
  const m = page.locator('.modal'); await expect(m).toContainText('دفعة منتجات جديدة');
  await m.getByRole('radio', { name: /طقم/ }).click();
  await m.locator('[data-flow-start]').click();
  await expect(page).toHaveURL(/#products-flow-[\w-]+-1$/);
  await expect(page.locator('[data-bundle-card]')).toBeVisible();
}
// the search finds the piece by its name, «ضيف» puts it in — and the box keeps the caret it had (H2)
export async function addPiece(page, p) {
  const q = page.locator('[data-bundle-q]');
  await q.fill(p.name);
  const row = page.locator('[data-bundle-found] li', { hasText: p.sku });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'ضيف' }).click();
  // the pieces step has no money table (it is the price step's): the piece shows in the step's own table, by its name
  await expect(page.locator('.bndl-pieces')).toContainText(p.name);
}
// the five steps, one press each
export const NEXT = { 1: 'التالي: البيانات', 2: 'التالي: السعر', 3: 'التالي: الصور', 4: 'التالي: الحفظ' };
export async function next(page, from) {
  const b = page.getByRole('button', { name: NEXT[from] });
  await expect(b).toBeEnabled();
  await b.click();
  await expect(page).toHaveURL(new RegExp('#products-flow-[\\w-]+-' + (from + 1) + '$'));
  await expect(page.locator('[data-bundle-card]')).toBeVisible();
}
// to step n with the three pieces in (1 → 5); the copy is written at step 2 unless a case leaves it out
export async function toStep(page, n, o = {}) {
  if (!o.added) for (const p of PIECES) await addPiece(page, p); // added: the case put them in itself
  for (let s = 1; s < n; s += 1) {
    if (s === 2 && !o.blank) {
      await page.fill('#bndl-f-nameAr', 'طقم البامبو');
      await page.fill('#bndl-f-nameEn', 'Bamboo Set');
      await page.fill('#bndl-f-descAr', 'مراية ومفرش وفازة مع بعض.');
      await page.fill('#bndl-f-descEn', 'A mirror, a runner and a vase together.');
    }
    if (s === 3 && o.pct != null) { await page.fill('#bndl-pct', String(o.pct)); await page.waitForTimeout(150); }
    await next(page, s);
  }
  if (n === 3 && o.pct != null) { await page.fill('#bndl-pct', String(o.pct)); await page.waitForTimeout(150); }
}
