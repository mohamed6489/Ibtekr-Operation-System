// العناصر المثبّتة في القالب: `hold: 'pos'` بيتكتب فيها ومابتتحرّكش، و`hold: 'all'` مابتتلمسش خالص.
import { test, expect } from '@playwright/test';
import { PAGE, objsOf, open, prodOf } from './design-kit.mjs';
const objsOfDoc = (doc) => objsOf(doc);

// المج بقالب واحد فيه الاتنين: كلام مثبّت في مكانه، ومكان صورة مابتتلمسش
const mug = prodOf('mug');
const TPL = {
  id: 'hold-one', name_ar: 'قالب مثبّت', name_en: 'Held', occasions: [], bg: '#FFFFFF', artwork: '', artwork_over: '',
  w_mm: 205, h_mm: 90, size_w: 1230, size_h: 540,
  elements: [
    { k: 'text', t: { ar: 'كلام ثابت', en: 'Fixed words' }, f: 'cairo', c: '#2E2A1B', z: 10, x: 60, y: 45, al: 'center', a: 0, mw: 70, hold: 'pos' },
    { k: 'text', t: { ar: 'كلام مقفول', en: 'Locked words' }, f: 'cairo', c: '#8E0A07', z: 9, x: 60, y: 75, al: 'center', a: 0, mw: 70, hold: 'all' },
    { k: 'frame', sh: 'rect', x: 150, y: 45, w: 40, h: 40, a: 0, hold: 'pos' },
  ],
};
const rowsHold = { ...mug.rows, templates: [TPL] };
const openHold = async (page, opts = {}) => {
  const r = await open(page, { rows: rowsHold, shape: mug.shape, product: { name: mug.p.ar, price: 250 }, ...opts });
  await page.goto(PAGE + '?product=16&lang=' + (opts.lang || 'ar'));
  await expect(page.locator('.board')).toBeVisible({ timeout: 15000 });
  return r;
};

test('hold: pos على كلام — بيتكتب وبيتغيّر، ومابيتحرّكش بالماوس ولا بالأسهم، ومن غير مقابض', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openHold(page);
  const g = page.locator('.board > .m > svg [data-obj]').first();
  const box = await g.boundingBox();
  // بيتعلّم وينكتب فيه
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('textarea').first().fill('كلام جديد');
  await page.locator('textarea').first().blur();
  await expect(page.locator('.board > .m > svg')).toContainText('كلام جديد');
  // ومابيتحرّكش بالماوس
  const was = await g.boundingBox();
  await page.mouse.move(was.x + was.width / 2, was.y + was.height / 2);
  await page.mouse.down();
  await page.mouse.move(was.x + was.width / 2 + 80, was.y + was.height / 2 + 40, { steps: 8 });
  await page.mouse.up();
  const now = await g.boundingBox();
  expect(Math.abs(now.x - was.x), 'ماتحرّكش بالماوس').toBeLessThan(2);
  // ولا بالأسهم
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  const after = await g.boundingBox();
  expect(Math.abs(after.x - was.x), 'ماتحرّكش بالأسهم').toBeLessThan(2);
  // ومن غير مقابض
  await page.mouse.click(after.x + after.width / 2, after.y + after.height / 2);
  expect(await page.locator('.sel .h').count(), 'مفيش مقابض تحريك').toBe(0);
  expect(errors).toEqual([]);
});

test('hold: all — الضغطة عليه مابتعلّمش حاجة، ومش في «الطبقات» ولا في قايمة «كلام»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors } = await openHold(page);
  const locked = page.locator('.board > .m > svg [data-obj]').nth(1); // «كلام مقفول»
  const box = await locked.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator('.sel'), 'ماتعلّمش').toBeHidden();
  // مش في الطبقات
  await page.locator('.tabs [data-tab=layers]').click();
  const layers = await page.locator('.lay li').allTextContents();
  expect(layers.join(' '), 'مش في الطبقات').not.toContain('كلام مقفول');
  // ولا في قايمة الكلام
  await page.locator('.tabs [data-tab=text]').click();
  const words = await page.locator('[data-words]').allTextContents();
  expect(words.join(' '), 'الكلام المثبّت في القايمة').toContain('كلام ثابت');
  expect(words.join(' '), 'والمقفول مش في القايمة').not.toContain('كلام مقفول');
  expect(errors).toEqual([]);
});

test('hold: بعد الحفظ وإعادة الفتح نفس المنع، وعلامة القالب المختار بتبان حتى لو القالب من غير رسمة', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { design, errors } = await openHold(page);
  // علامة القالب المختار على القالب اللي مالوش رسمة (قالب الاختبار `artwork: ''`)
  await page.locator('.tabs [data-tab=tpl]').click();
  await expect(page.locator('.tp[aria-pressed=true], .tp.on, .tp[aria-selected=true]')).toHaveCount(1);
  // الحفظ، وبعدها إعادة الفتح: الكلام المثبّت مابيتحرّكش برضه
  await expect.poll(() => design.doc, { timeout: 10000 }).not.toBeNull();
  await page.waitForTimeout(1600);
  await page.reload();
  await expect(page.locator('.board')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => design.doc, { timeout: 10000 }).not.toBeNull();
  const before = JSON.stringify(objsOfDoc(design.doc).find((o) => o.k === 'text' && o.hold === 'pos') || {});
  await page.locator('.tabs [data-tab=text]').click();
  await page.locator('[data-words]').first().click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(600);
  const after = JSON.stringify(objsOfDoc(design.doc).find((o) => o.k === 'text' && o.hold === 'pos') || {});
  expect(after, 'بعد إعادة الفتح برضه مابيتحرّكش').toBe(before);
  expect(errors).toEqual([]);
});
