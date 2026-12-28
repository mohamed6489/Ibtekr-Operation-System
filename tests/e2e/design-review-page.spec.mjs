// P6/P7: «تصميمات العملاء» in the real page — the four lists, and the design's popup on top of them, drawn by the app's own shell and
// styles (not a harness). Mocked Supabase only.
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { NOTE_TEXT } from '../../design/js/notes.js';

const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  const at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const order = mock.orders[0];
  // P9: the design itself — a document the same render.js draws, its print place, and the font it names
  // P9 §5: a product with two faces, so «كل أوجه المنتج» has something to be: the design sits on the front one
  mock.designAreas = [
    { id: 'a0000000-0000-4000-8000-0000000000a1', design_product_id: 'b0000000-0000-4000-8000-000000000001', side: 'front', name_ar: 'الوش', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', position: 0 },
    { id: 'a0000000-0000-4000-8000-0000000000a2', design_product_id: 'b0000000-0000-4000-8000-000000000001', side: 'back', name_ar: 'الضهر', name_en: 'Back', w_mm: 205, h_mm: 90, clip: 'rect', position: 1 },
  ];
  mock.designFonts = [{ id: 'f1', family: 'Cairo', weight: 700, active: true }];
  const DOC = { w: 205, h: 90, bg: '#FFFFFF', objs: [{ k: 'text', x: 30, y: 55, w: 145, z: 8, t: 'كركديه ساقع', font: 'f1', color: '#2E2A1B' }] };
  mock.designs = [
    { id: 'd0000000-0000-4000-8000-000000000001', no: 1052, design_product_id: 'b0000000-0000-4000-8000-000000000001', doc: DOC, area_id: 'a0000000-0000-4000-8000-0000000000a1', variation_id: null, lang: 'ar', status: 'pending_review', order_id: order.id, order_item_id: 5001, notes: [{ k: 'cut', id: 'o1', level: 'error', fix: 'clamp', area: 'a0000000-0000-4000-8000-0000000000a1' }, { k: 'weak', id: 'o2', level: 'warning', fix: 'photos', area: 'a0000000-0000-4000-8000-0000000000a1' }], copied_from: null, locked_at: null, created_at: at(40), updated_at: at(30), status_at: at(30), doc_version: 4, confirmed_version: 4, preview_path: null, print_path: null, approved_at: null },
    { id: 'd0000000-0000-4000-8000-000000000002', no: 1053, design_product_id: 'b0000000-0000-4000-8000-000000000001', variation_id: null, lang: 'ar', status: 'needs_changes', order_id: order.id, order_item_id: 5002, notes: [], copied_from: null, locked_at: null, created_at: at(10), updated_at: at(3), status_at: at(3), doc_version: 2, confirmed_version: 2, preview_path: null, print_path: null, approved_at: null },
    { id: 'd0000000-0000-4000-8000-000000000003', no: 1050, design_product_id: 'b0000000-0000-4000-8000-000000000001', variation_id: null, lang: 'ar', status: 'approved', order_id: order.id, order_item_id: 5003, notes: [], copied_from: null, locked_at: null, created_at: at(20), updated_at: at(6), status_at: at(6), doc_version: 3, confirmed_version: 3, preview_path: null, print_path: 'x/y.pdf', approved_at: at(6) },
  ];
});
test.afterEach(() => { expect(pageErrors).toEqual([]); });

async function signIn(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
async function openReview(page) {
  await page.evaluate(() => { location.hash = 'design-review'; });
  await expect(page.locator('#pg-design-review')).toBeVisible();
  await expect(page.locator('#pg-design-review .dlist')).toHaveCount(4);
}

test('the four lists in the real page: separate lists under their own headings, and «مفيش حاجة هنا» only where a list is empty', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page); await openReview(page);
  const names = await page.locator('#pg-design-review .dlist-head h3').allTextContents();
  expect(names).toEqual(['مستني المراجعة', 'مستني العميل', 'جاهز للطباعة', 'اتطبع']);
  // the counts and the rows are the designs' own status
  const counts = await page.locator('#pg-design-review .count').allTextContents();
  expect(counts).toEqual(['1', '1', '1', '0']);
  // the empty list says so, and only it
  expect(await page.locator('#pg-design-review .empty').count()).toBe(1);
  expect(await page.locator('#pg-design-review [data-list="printed"] .empty').count()).toBe(1);
  // «متأخر» is on the design that has waited 30 hours, in words
  await expect(page.locator('#pg-design-review [data-list="review"] .late')).toHaveText('متأخر');
  await page.screenshot({ path: 'test-results/shots/design-review-1440.png', fullPage: false });
});

test('the design popup opens from its row, with the six actions its status allows, and closes', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page); await openReview(page);
  await page.locator('#pg-design-review [data-list="review"] [data-act]').click();
  const pop = page.locator('#pg-design-review .dr-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('h2')).toContainText('D-1052');
  const acts = await pop.locator('[data-do]').allTextContents();
  expect(acts).toEqual(['وافق عليه', 'اطلب تعديل', 'عدّله إنت', 'اطبعه زي ما هو']);
  // P9 (the owner, 28 Dec): the design itself is in the popup, drawn at the print's own aspect — a reviewer approves what he can see
  const draw = pop.locator('[data-pt-draw]');
  await expect(draw).toBeVisible();
  await expect(draw.locator('svg')).toHaveCount(1);
  await expect(draw).toContainText('كركديه ساقع');
  await expect(pop.locator('.dr-view-cap')).toContainText('205×90 سم');
  // P9 §5: the order, the customer and the maker, each labelled — the maker is the line's own vendor (5001 → Art Craft)
  await expect(pop.locator('[data-fact="order"]')).toContainText('#181668');
  await expect(pop.locator('[data-fact="customer"]')).toContainText('سلوى زيتوني');
  await expect(pop.locator('[data-fact="maker"]')).toContainText('Art Craft');
  // §5 «كل أوجه المنتج»: both faces, at their own shape, and the design's own one says so and carries the drawing
  const faces = pop.locator('[data-face]');
  await expect(faces).toHaveCount(2);
  const own = pop.locator('[data-face][data-own="1"]');
  await expect(own).toHaveAttribute('data-face', 'a0000000-0000-4000-8000-0000000000a1');
  await expect(own).toContainText('التصميم هنا');
  await expect(own.locator('svg')).toHaveCount(1);
  const other = pop.locator('[data-face][data-own="0"]');
  await expect(other).toContainText('الضهر');
  await expect(other.locator('svg')).toHaveCount(0);
  // §5 «الملاحظات اللي العميل شافها وكمّل»: the customer's own sentences, with what stopped him and what only warned him
  const notes = pop.locator('[data-note]');
  await expect(notes).toHaveCount(2);
  await expect(pop.locator('[data-note="cut"]')).toContainText(NOTE_TEXT.ar.cut);
  await expect(pop.locator('[data-note="cut"]')).toHaveAttribute('data-lv', 'error');
  await expect(pop.locator('[data-note="weak"]')).toContainText(NOTE_TEXT.ar.weak);
  await expect(pop.locator('[data-note="weak"]')).toHaveAttribute('data-lv', 'warning');
  // the drawing is the area's own millimetres: the viewBox is 0 0 205 90 exactly, and the element keeps that ratio (no stretch — the root
  // svg carries no preserveAspectRatio, so it is the default xMidYMid meet)
  const vb = await draw.locator('svg').getAttribute('viewBox');
  expect(vb).toBe('0 0 205 90');
  expect(await draw.locator('svg').getAttribute('preserveAspectRatio')).toBeNull();
  const box = await draw.locator('svg').boundingBox();
  expect(Math.abs(box.width / box.height - 205 / 90)).toBeLessThan(0.02);
  await page.screenshot({ path: 'test-results/shots/design-review-popup-1440.png', fullPage: false });
  await pop.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.locator('#pg-design-review .dr-pop')).toHaveCount(0);
});

// P9 §5 at the two widths the owner judges by: the popup's faces and notes are read on a tablet and on a phone, and the card never
// pushes sideways out of the screen
test('the design popup at 820 and on a phone: the faces, the notes and the drawing stay inside the card', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await signIn(page); await openReview(page);
  await page.locator('#pg-design-review [data-list="review"] [data-act]').click();
  const pop = page.locator('#pg-design-review .dr-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('[data-face]')).toHaveCount(2);
  await expect(pop.locator('[data-note]')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/shots/design-review-popup-820.png', fullPage: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(pop.locator('[data-face]')).toHaveCount(2);
  await expect(pop.locator('[data-note]')).toHaveCount(2);
  await expect(pop.locator('[data-fact="maker"]')).toContainText('Art Craft');
  const over = await pop.locator('.dr-card').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/shots/design-review-popup-390.png', fullPage: false });
});

test('a phone: the lists stack and stay readable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page); await openReview(page);
  await expect(page.locator('#pg-design-review .dlist')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/shots/design-review-390.png', fullPage: true });
});

// P6/P7: the hand-off the owner asked for — «افتح التصميم» in the order's own popup opens the review's popup for that design, and backing
// out of it leaves the lists. The order's popup is block 29's shadow tree in the real page; nothing here is a harness.
test('the order popup hands its design to the review popup, and backing out leaves the lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const orderId = mock.orders[0].id;
  // the app's own door to the order's popup (OrdersApp.details), so this is the real dialog and not a harness
  await page.evaluate((id) => { location.hash = 'orders'; }, orderId);
  await expect(page.locator('[data-o="' + orderId + '"]').first()).toBeVisible();
  await page.evaluate((id) => window.OrdersApp.details(id, 'info'), orderId);
  const row = page.locator('[data-dsn-row]').first();
  await expect(row).toBeVisible();
  await expect(row).toContainText('D-1052');
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/shots/order-popup-design-1440.png', fullPage: false });
  await page.locator('[data-dreview="d0000000-0000-4000-8000-000000000001"]').first().click();
  const pop = page.locator('#pg-design-review .dr-pop');
  await expect(pop).toBeVisible();
  await expect(pop.locator('h2')).toContainText('D-1052');
  await page.screenshot({ path: 'test-results/shots/design-open-from-order-1440.png', fullPage: false });
  await pop.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.locator('#pg-design-review .dr-pop')).toHaveCount(0);
  await expect(page.locator('#pg-design-review .dlist')).toHaveCount(4);
});

test('the order popup with its design row on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const orderId = mock.orders[0].id;
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('[data-o="' + orderId + '"]').first()).toBeVisible();
  await page.evaluate((id) => window.OrdersApp.details(id, 'info'), orderId);
  const row = page.locator('[data-dsn-row]').first();
  await expect(row).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/shots/order-popup-design-390.png', fullPage: false });
});
