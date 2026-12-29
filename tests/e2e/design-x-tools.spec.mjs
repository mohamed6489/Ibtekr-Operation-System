// الكيبورد والزوم وترتيب الصفحات والطبقات في صفحة التصميم.
import { test, expect } from '@playwright/test';
import { openProduct, objsOf, sheetsOf, waitSheets } from './design-kit.mjs';

const firstText = async (page) => page.locator('.board > .m > svg [data-obj]').first();
// الكلام اللي على الورقة (مش الرسمة اللي فوقه): مكانه بالمليمتر
const posOf = (doc) => { const o = objsOf(doc).find((x) => x.k === 'text') || {}; return { x: Math.round((o.x ?? 0) * 100) / 100, y: Math.round((o.y ?? 0) * 100) / 100 }; };

test('الكيبورد: الأسهم وShift مع الأسهم وDelete وEscape وCtrl+Z وCtrl+Y على المج', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'mug');
  await expect.poll(() => design.doc, { timeout: 10000 }).not.toBeNull();
  // الكلام بيتعلّم من قايمة الكلام (الرسمة فوقه على اللوحة فبتاخد الضغطة)
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  const was = posOf(design.doc);
  // الأسهم بتنقل خطوة، وShift مع السهم أكبر
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => posOf(design.doc).x, { timeout: 6000 }).toBeGreaterThan(was.x);
  const one = posOf(design.doc).x;
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => posOf(design.doc).x, { timeout: 6000 }).toBeGreaterThan(one);
  const two = posOf(design.doc).x;
  // Ctrl+Z بيرجّع
  await page.keyboard.press('Control+z');
  await expect.poll(() => posOf(design.doc).x, { timeout: 6000 }).toBeLessThan(two);
  // Ctrl+Y بيعيد
  await page.keyboard.press('Control+y');
  await expect.poll(() => posOf(design.doc).x, { timeout: 6000 }).toBe(two);
  // Escape بيسيب الاختيار
  await page.keyboard.press('Escape');
  await expect(page.locator('.sel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('الكيبورد وهو بيكتب في خانة: ولا اختصار بيشتغل — الكتابة بتوصل زي ما هي', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'mug');
  const t = await firstText(page);
  const box = await t.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  const area = page.locator('textarea').first();
  await area.click();
  const was = posOf(design.doc);
  // الأسهم وDelete وCtrl+Z جوه الخانة = كتابة، مش أوامر
  await area.press('End');
  await area.type(' ABC');
  await area.press('Control+z');
  await area.press('Delete');
  await expect(area).toHaveValue(/ABC|AB|A$/);
  expect(posOf(design.doc), 'التصميم ماتحرّكش').toEqual(was);
  expect(errors).toEqual([]);
});

test('الزوم: الأزرار وحدودها، والرجوع للمقاس الأصلي', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug');
  const zoomIn = page.getByRole('button', { name: 'كبّر' }).first();
  const zoomOut = page.getByRole('button', { name: 'صغّر' }).first();
  // في البداية: «صغّر» مقفول (مفيش أصغر من 100%)
  await expect(zoomOut).toBeDisabled();
  await zoomIn.click();
  await expect(zoomOut).toBeEnabled();
  // لحد الحد الأقصى
  for (let i = 0; i < 8; i += 1) { if (await zoomIn.isDisabled()) break; await zoomIn.click(); }
  await expect(zoomIn).toBeDisabled();
  // الرجوع للمقاس الأصلي: «صغّر» لحد 100% (المحرر مالوش زرار «رجّعه لمقاسه»؛ ده بتاع المعاينة)
  for (let i = 0; i < 8; i += 1) { if (await zoomOut.isDisabled()) break; await zoomOut.click(); }
  await expect(zoomOut).toBeDisabled();
  expect(errors).toEqual([]);
});

test('ترتيب الصفحات: بالأسهم في العربي — التركيز بيفضل على نفس العنصر', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openProduct(page, 'cal');
  await page.locator('.arrange-open').click();
  // أماكن الصفحات وأساميها ثابتة، واللي بيتنقل هو اللي عليها (زي البروتوتايب)
  const onPages = () => sheetsOf(design.doc).map((a) => (a.objs || []).map((o) => o.id).join());
  await waitSheets(() => sheetsOf(design.doc));
  const was = onPages();
  expect(was[1]).not.toBe(was[2]);
  // في العربي الصفحات من اليمين للشمال: السهم اليمين بيقدّم الصفحة مكان
  await page.locator('.arrange .pgo .grip').nth(2).press('ArrowRight');
  await expect.poll(onPages, { timeout: 8000 }).toEqual([was[0], was[2], was[1], ...was.slice(3)]);
  await expect(page.locator('.arrange .pgo .grip').nth(1), 'التركيز فضل على الصفحة اللي اتحرّكت').toBeFocused();
  expect(errors).toEqual([]);
});

test('الزوم بعجلة الماوس مع Ctrl — بيكبّر، ومن غير Ctrl مابيعملش حاجة', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug');
  const pct = () => page.locator('.tools .num').first().innerText();
  const before = await pct();
  const board = page.locator('.board');
  const b = await board.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.wheel(0, -240); // من غير Ctrl
  await page.waitForTimeout(300);
  expect(await pct(), 'من غير Ctrl مابيكبّرش').toBe(before);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -240);
  await page.keyboard.up('Control');
  await page.waitForTimeout(400);
  expect(await pct(), 'بـCtrl بيكبّر').not.toBe(before);
  expect(errors).toEqual([]);
});

test('الطبقات: بالماوس على 1440، وبالأسهم على 390 — الترتيب بيتغيّر والتركيز بيفضل', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openProduct(page, 'mug');
  await page.locator('.tabs [data-tab=layers]').click();
  const rows = page.locator('.lay li');
  const n = await rows.count();
  expect(n).toBeGreaterThan(1);
  const names = await rows.allTextContents();
  // بالماوس: من المقبض بتاع الطبقة (سحب لتحت)
  const grip = page.locator('.lay [data-grip]').first();
  const g = await grip.boundingBox(), second = await rows.nth(1).boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + (second.y + second.height - g.y) * i / 10);
  await page.mouse.up();
  await page.waitForTimeout(600);
  const after = await page.locator('.lay li').allTextContents();
  expect(after, 'الترتيب اتغيّر بالسحب').not.toEqual(names);
  // على 390: بالأسهم
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const grip2 = page.locator('.lay [data-grip]').first();
  await grip2.focus();
  const id = await grip2.getAttribute('data-grip');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  const focused = await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-grip'));
  expect(focused, 'التركيز فضل على نفس الطبقة').toBe(id);
  expect(errors).toEqual([]);
});
