// نسخ التصميم الواحد (تيشيرت · كوستر) واتجاه الكانفس.
import { test, expect } from '@playwright/test';
import { openProduct, orderOf, saves, sheetsOf } from './design-kit.mjs';

const variantIds = (doc) => (doc && doc.v === 3 ? (doc.variants || []).map((v) => v.id) : []);
const activeV = (doc) => (doc && doc.v === 3 ? (doc.variants || []).find((v) => v.id === doc.active) : null);
const textsOf = (doc, i) => ((doc && doc.v === 3 ? (doc.variants || [])[i] : null)?.areas || []).flatMap((a) => (a.objs || []).filter((o) => o.k === 'text').map((o) => o.t));

test('التيشيرت: نسختين بتصميمين مختلفين — التنقل بينهم بيرجّع كل واحدة زي ما اتسابت، وعلى نفس الوش', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'tee');
  await expect(page.locator('.vars')).toBeVisible();
  // الكلام على النسخة الأولى
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  await page.locator('textarea').fill('النسخة الأولى');
  await page.locator('textarea').blur();
  await expect.poll(() => textsOf(design.doc, 0).join(' '), { timeout: 8000 }).toContain('النسخة الأولى');
  // نسخة تانية، وكلام مختلف
  await page.locator('.vars .addv').click();
  await expect.poll(() => variantIds(design.doc).length, { timeout: 8000 }).toBe(2);
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  await page.locator('textarea').fill('النسخة التانية');
  await page.locator('textarea').blur();
  await expect.poll(() => textsOf(design.doc, 1).join(' '), { timeout: 8000 }).toContain('النسخة التانية');
  // رجوع للأولى: كلامها زي ما اتساب، والتانية مااتغيّرتش
  await page.locator(`.vars [data-variant="${variantIds(design.doc)[0]}"]`).click();
  await expect.poll(() => textsOf(design.doc, 0).join(' '), { timeout: 8000 }).toContain('النسخة الأولى');
  expect(textsOf(design.doc, 0).join(' ')).not.toContain('النسخة التانية');
  expect(textsOf(design.doc, 1).join(' ')).toContain('النسخة التانية');
  expect(errors).toEqual([]);
});

test('التيشيرت: «طبّق التصميم ده على الكل» مع 3 نسخ — كلهم بنفس التصميم، وكل واحدة بلونها ومقاسها، و«تراجع» مرة واحدة بيرجّع الكل', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'tee');
  await page.locator('.vars .addv').click();
  await page.locator('.vars .addv').click();
  await expect.poll(() => variantIds(design.doc).length, { timeout: 8000 }).toBe(3);
  // كل نسخة ليها لونها (التيشيرت بيبدأ على لون، والتانية بتاخد أول لون محدش خده)
  const colours = (design.doc.variants || []).map((v) => (v.opts || {}).color);
  expect(new Set(colours).size, 'كل نسخة بلونها').toBe(3);
  // تصميم على النسخة الأولى (بنروحلها الأول)، وبعدين «طبّق على الكل»
  await page.locator(`.vars [data-variant="${variantIds(design.doc)[0]}"]`).click();
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  const area = page.locator('textarea').first();
  await area.fill('التصميم الواحد');
  await expect(area).toHaveValue('التصميم الواحد');
  await area.blur();
  await expect.poll(() => textsOf(design.doc, 0).join(' '), { timeout: 8000 }).toContain('التصميم الواحد');
  await page.locator('.vars .allv').click();
  await expect.poll(() => [0, 1, 2].every((i) => textsOf(design.doc, i).join(' ').includes('التصميم الواحد')), { timeout: 10000 }).toBe(true);
  // وكل واحدة فضلت بلونها
  expect((design.doc.variants || []).map((v) => (v.opts || {}).color)).toEqual(colours);
  // «تراجع» مرة واحدة بيرجّع الكل
  await page.getByRole('button', { name: 'تراجع' }).click();
  await expect.poll(() => [1, 2].every((i) => !textsOf(design.doc, i).join(' ').includes('التصميم الواحد')), { timeout: 10000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('التيشيرت: 6 نسخ — زرار الإضافة مقفول بجملته، ومسح نسخة بيفتحه', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'tee');
  for (let i = 0; i < 5; i += 1) { await page.locator('.vars .addv').click(); }
  await expect.poll(() => variantIds(design.doc).length, { timeout: 12000 }).toBe(6);
  const add = page.locator('.vars .addv');
  await expect(add).toBeDisabled();
  await expect(add).toContainText('وصلت لأقصى عدد نسخ');
  // مسح نسخة بيفتحه تاني
  await page.locator('.vars .vchip .x, .vars .vchip button[aria-label]').last().click();
  await expect.poll(() => variantIds(design.doc).length, { timeout: 8000 }).toBe(5);
  await expect(add).toBeEnabled();
  expect(errors).toEqual([]);
});

test('الكوستر: «عاين» بيسأل عن النسخ، وEscape بيقفل السؤال من غير ما حاجة تتغيّر ومن غير ما المعاينة تفتح', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { calls, design, errors } = await openProduct(page, 'coast');
  // كوستر واحد بس اللي اتصمّم: كلمة على القطعة الأولى
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  await page.locator('textarea').first().fill('اسم');
  await page.locator('textarea').first().blur();
  await expect.poll(() => JSON.stringify(design.doc), { timeout: 8000 }).not.toBe(JSON.stringify(null));
  await page.waitForTimeout(800);
  const before = JSON.stringify(design.doc);
  const savesBefore = saves(calls).length;
  await page.getByRole('button', { name: /عاين/ }).first().click();
  // سؤال النسخ: بيتقفل بـEscape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await expect(page.locator('.pvwrap')).toBeHidden();
  expect(JSON.stringify(design.doc), 'مفيش حاجة اتغيّرت').toBe(before);
  expect(saves(calls).length, 'ولا حفظ جديد').toBe(savesBefore);
  expect(errors).toEqual([]);
});

test('الكانفس: تغيير الاتجاه بعد ما العميل كتب — كلامه بيفضل، على قالب الاتجاه الجديد', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'canvas');
  await expect.poll(() => design.doc, { timeout: 10000 }).not.toBeNull();
  const words = () => sheetsOf(design.doc).flatMap((a) => (a.objs || []).filter((o) => o.k === 'text').map((o) => o.t)).join(' ');
  const shapeOf = () => { const a = sheetsOf(design.doc).find((x) => x.id === orderOf(design.doc)[0] && (x.objs || []).some((o) => o.t === 'كلام العميل')); return a ? Math.sign(a.w - a.h) : null; };
  // كلمة على اللوحة: القالب الأول صورة بس، فالكلام بيتضاف
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('.panel').getByRole('button', { name: 'ضيف كلام' }).first().click();
  await page.locator('textarea').first().fill('كلام العميل');
  await page.locator('textarea').first().blur();
  await expect.poll(words, { timeout: 8000 }).toContain('كلام العميل');
  expect(shapeOf(), 'اللوحة بتبدأ طولي').toBe(-1);
  // «عرضي» من اختيارات المنتج: كلامه بيفضل، وعلى لوحة بالعرض
  await page.locator('.tabs [data-tab=item]').click();
  await page.locator('.panel').getByRole('button', { name: 'عرضي' }).or(page.locator('.panel label', { hasText: 'عرضي' })).first().click();
  await expect.poll(shapeOf, { timeout: 8000 }).toBe(1);
  expect(errors).toEqual([]);
});
