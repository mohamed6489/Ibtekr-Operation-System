// الصور في صفحة التصميم: الرفع الجماعي والزوم والأشكال والصورة الضعيفة، ورفض السيرفر (409 و429)، والسحب من الجهاز، والألبوم.
import { test, expect } from '@playwright/test';
import { FN, PX, STORE, objsOf, openProduct } from './design-kit.mjs';

const PHOTOS = { 'asset-1': STORE + '/wp-content/uploads/mine.png' };
const file = (i, o = {}) => ({ name: 'p' + i + '.png', mimeType: 'image/png', buffer: PX, ...o });
const photosOf = (doc) => objsOf(doc).filter((o) => o.k === 'photo' || (o.k === 'frame' && o.p));

test('المج: ٣ صور مرة واحدة — التلاتة في «صوري»، وكل واحدة في مكانها ومقاسها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'mug', { many: true });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('input[type=file]').last().setInputFiles([file(1), file(2), file(3)]);
  // التلاتة في «صوري» — واحدة لكل صورة رفعها العميل
  await expect(page.locator('.pi')).toHaveCount(3);
  // وكل واحدة نزلت في مكان على الورقة، ومكانها ومقاسها من القالب مش من عندنا
  await expect.poll(() => photosOf(design.doc).length, { timeout: 10000 }).toBe(3);
  const placed = photosOf(design.doc);
  expect(new Set(placed.map((o) => o.p)).size, 'كل صورة في مكان لوحدها').toBe(3);
  expect(placed.every((o) => o.w > 0 && o.h > 0), 'لكل مكان مقاسه').toBe(true);
  expect(errors).toEqual([]);
});

test('المج: الزوم والتحريك وأشكال الإطار الأربعة بيتحفظوا، والتصميم لما يتفتح تاني نفس الأرقام ونفس الشكل', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'mug', { photos: PHOTOS });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('.pi > button').first().click(); // الصورة على التصميم
  const picked = page.locator('.board > .m > svg [data-obj]').filter({ has: page.locator('image') }).first();
  await picked.click();
  const ranges = page.locator('input[type=range]');
  await expect(ranges).toHaveCount(3); // «قرّب الصورة» · «حرّكها يمين وشمال» · «حرّكها فوق وتحت»
  // السلايدر اللي مالوش مساحة يتحرّك فيها مقفول: من غير زوم مفيش حاجة بره المكان
  await expect(ranges.nth(1)).toBeDisabled();
  await expect(ranges.nth(2)).toBeDisabled();
  // الزوم بيتحفظ في المستند
  await ranges.first().fill('2');
  await expect.poll(() => (photosOf(design.doc)[0] || {}).zm || 1, { timeout: 8000 }).toBeGreaterThan(1.5);
  // وبعد الزوم بقى فيه مساحة، فالمحورين بيتحرّكوا وبيتحفظوا
  await expect(ranges.nth(1)).toBeEnabled();
  await ranges.nth(1).fill('0.2');
  await expect.poll(() => (photosOf(design.doc)[0] || {}).px, { timeout: 8000 }).not.toBe(0.5);
  const px = (photosOf(design.doc)[0] || {}).px, py = (photosOf(design.doc)[0] || {}).py;
  // الأربعة أشكال، كل واحد بيتحفظ
  for (const shape of ['circle', 'arch', 'heart', 'rect']) {
    await page.locator(`[data-shape="${shape}"]`).click();
    await expect.poll(() => (photosOf(design.doc)[0] || {}).sh || 'rect', { timeout: 8000 }).toBe(shape);
  }
  await page.locator('[data-shape="arch"]').click();
  await expect.poll(() => (photosOf(design.doc)[0] || {}).sh, { timeout: 8000 }).toBe('arch');
  // يتفتح تاني: نفس الأرقام ونفس الشكل
  await page.reload();
  await expect(page.locator('.board > .m > svg')).toBeVisible({ timeout: 15000 });
  const again = photosOf(design.doc)[0] || {};
  expect(again.zm).toBeCloseTo(2, 1);
  expect(again.px).toBeCloseTo(px, 3);
  expect(again.py).toBeCloseTo(py, 3);
  expect(again.sh || 'rect').toBe('arch');
  expect(errors).toEqual([]);
});

test('المج: صورة صغيرة على مكان كبير — «صورة ضعيفة» في المعاينة، ومتعلّمة في «صوري»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const r = await openProduct(page, 'mug', { photos: PHOTOS, answer: { photo_done: () => [200, { id: 'asset-1', w: 40, h: 30, url: STORE + '/wp-content/uploads/mine.png' }] } });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('input[type=file]').last().setInputFiles([file(1)]);
  await expect(page.locator('.pi')).toHaveCount(1);
  // «صوري» بتعلّمها إنها صغيرة
  await expect(page.locator('.pi button.bad')).toHaveCount(1);
  // والمعاينة بتقولها بجملة التنبيه نفسها
  await page.locator('.btn.gold').first().click();
  await expect(page.locator('.pvwrap')).toBeVisible();
  await expect(page.locator('body')).toContainText('صورة جودتها ضعيفة');
  expect(r.errors).toEqual([]);
});

test('المج: photo_start رد 409 { error: photos } في نص الرفع — اللي اترفع بيفضل، والباقي مابيتبعتش، والصفحة بتقول الرقم', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let starts = 0;
  const { calls, errors } = await openProduct(page, 'mug', {
    many: true,
    answer: { photo_start: () => (++starts >= 2 ? [409, { error: 'photos' }] : [200, { url: FN + '/upload/x/p.png', path: 'x/p.png', headers: {} }]) },
  });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('input[type=file]').last().setInputFiles([file(1), file(2), file(3)]);
  // الصورة الأولى عدّت، والتانية جت 409، فالتالتة مابتدأش ليها رفع أصلًا
  await expect.poll(() => calls.filter((c) => c.action === 'photo_start').length, { timeout: 10000 }).toBe(2);
  await expect(page.locator('.pi')).toHaveCount(1);
  await expect(page.locator('body')).toContainText('وصلت لأقصى عدد صور');
  expect(errors).toEqual([]);
});

test('المج: photo_start رد 429 — «فيه طلبات كتير دلوقتي»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug', { answer: { photo_start: () => [429, { error: 'rate' }] } });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('input[type=file]').last().setInputFiles([file(1)]);
  await expect(page.locator('body')).toContainText('فيه طلبات كتير دلوقتي');
  expect(errors).toEqual([]);
});

test('المج: صورة اتسحبت من الجهاز على اللوحة بتدخل التصميم — وعلى منتج محفور (wood) مابتدخلش والصفحة تفضل مكانها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const drop = async (b64) => page.evaluate((data) => {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], 'dropped.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, b64);
  const b64 = PX.toString('base64');
  // المج: الصورة بتدخل «صوري» وبتبقى على التصميم
  const mugRun = await openProduct(page, 'mug', { many: true });
  await page.locator('.tabs [data-tab=photo]').click();
  await drop(b64);
  await expect(page.locator('.pi')).toHaveCount(1);
  await expect.poll(() => photosOf(mugRun.design.doc).length, { timeout: 10000 }).toBe(1);
  // wood محفور: مفيش دخول، والصفحة زي ما هي
  const wood = await openProduct(page, 'wood', { many: true });
  await drop(b64);
  await page.waitForTimeout(1200);
  expect(await page.locator('.pi').count(), 'المحفور مابياخدش صورة مسحوبة').toBe(0);
  expect(photosOf(wood.design.doc).length, 'ولا حاجة دخلت التصميم').toBe(0);
  await expect(page.locator('.board, .panel').first()).toBeVisible();
  expect(wood.errors).toEqual([]);
});

test('الألبوم: «ارفع صورك كلها مرة واحدة» خطوة «تراجع» واحدة، والعدد «من … مكان فيه صورة» صح قبلها وبعدها', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors, p } = await openProduct(page, 'album', { many: true });
  // البوابة بتطلب صوره الأول، و«ارفع صورك كلها مرة واحدة» فيها
  await expect(page.locator('.gate')).toBeVisible();
  const files = Array.from({ length: p.gate }, (_, i) => file(i + 1));
  await page.locator('.gate input[type=file]').first().setInputFiles(files);
  // العدد بيزيد مع كل صورة لحد ما يبقى «٢٠ من ٢٠ صورة»
  await expect(page.locator('.gate')).toContainText(`${p.gate} من ${p.gate}`, { timeout: 20000 });
  // «وزّعهم» بتفتح اللوحة وكل الصور على الصفحات
  await page.locator('.gate .btn.gold').click();
  await expect(page.locator('.board')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => photosOf(design.doc).length, { timeout: 15000 }).toBeGreaterThan(0);
  const placed = photosOf(design.doc).length;
  // «تراجع» مرة واحدة بترجّع الرفع كله — مش صورة صورة
  await page.getByRole('button', { name: 'تراجع' }).click();
  await expect.poll(() => photosOf(design.doc).length, { timeout: 10000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('المج: ملف مش صورة أو أكبر من الحد — مفيش أي طلب للسيرفر', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await openProduct(page, 'mug', {});
  await page.locator('.tabs [data-tab=photo]').click();
  const input = page.locator('input[type=file]').last();
  await input.setInputFiles([{ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }]);
  await page.waitForTimeout(800);
  expect(calls.filter((c) => c.action === 'photo_start').length, 'ملف مش صورة').toBe(0);
  await input.setInputFiles([{ name: 'huge.png', mimeType: 'image/png', buffer: Buffer.alloc(21 * 1024 * 1024, 1) }]);
  await page.waitForTimeout(800);
  expect(calls.filter((c) => c.action === 'photo_start').length, 'أكبر من الحد').toBe(0);
  expect(errors).toEqual([]);
});

test('المج: photo_restore رد 409 { error: photos } بعد «تراجع» — الصورة بتتشال من كل الأوشاش، وبنفس الجملة بالرقم', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, errors } = await openProduct(page, 'mug', { photos: PHOTOS, answer: { photo_restore: () => [409, { error: 'photos' }] } });
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('.pi > button').first().click(); // الصورة على التصميم، فبقى لـ«تراجع» حاجة يرجّعها
  await page.locator('.tabs [data-tab=photo]').click();
  await page.locator('.pi > button.x').first().click(); // مسح الصورة
  await expect(page.locator('.pi')).toHaveCount(0);
  await page.getByRole('button', { name: 'تراجع' }).click(); // والسيرفر بيرفض الرجوع
  await expect.poll(() => calls.some((c) => c.action === 'photo_restore'), { timeout: 8000 }).toBe(true);
  await page.waitForTimeout(800);
  await page.locator('.tabs [data-tab=photo]').click();
  await expect(page.locator('.pi'), 'الصورة مش راجعة في «صوري»').toHaveCount(0);
  await expect(page.locator('body')).toContainText('وصلت لأقصى عدد صور');
  expect(errors).toEqual([]);
});
