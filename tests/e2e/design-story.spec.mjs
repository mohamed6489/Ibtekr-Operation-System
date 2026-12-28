// «أسئلة» whose answers land on pages of the product's own: the storybook and the box of chocolates, as the prototype has them (page/book.js,
// page/choc.js). SHOTS=<folder> keeps a picture of every step.
import { expect, test } from '@playwright/test';
import { openProduct, optsOf, orderOf, saves, sheetsOf } from './design-kit.mjs';
import { pngOf } from './png.mjs';

const wide = (page) => page.setViewportSize({ width: 1440, height: 900 });
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }); } };
const on = (page) => page.locator('.quiz li.on'), next = (page) => page.locator('.quiz .qn .btn').last(), box = (page, key) => page.locator(`[data-q="${key}"]`);
const last = (calls) => saves(calls).at(-1)?.doc, sheet = (calls, id) => sheetsOf(last(calls)).find((x) => x.id === id), said = (s) => (s?.objs || []).filter((o) => o.k === 'text').map((o) => o.t);
const drop = async (page) => { const [f] = await Promise.all([page.waitForEvent('filechooser'), on(page).locator('.drop .btn').click()]); await f.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: pngOf(300, 240, (x) => (x < 150 ? [180, 90, 60] : [40, 110, 90])) }); };

test('the storybook: a boy or a girl, the name in every page, and what the questions say of them', async ({ page }) => {
  await wide(page); const { calls, errors } = await openProduct(page, 'book');
  await expect(on(page).getByText('ولد ولا بنت؟')).toBeVisible(); await expect(page.locator('.quiz .show .leaf img')).toHaveCount(2);
  // the name's place waits, dashed, on the cover itself
  await expect(page.locator('.leaf .high rect[stroke-dasharray]')).toHaveCount(1); await expect(page.locator('.leaf .high')).toContainText('اسم الطفل'); await shot(page, 'book-1-empty');
  await box(page, 'cover').fill('سارة'); await page.getByRole('button', { name: 'بنت' }).click(); await expect(page.locator('.leaf rect[stroke-dasharray]')).toHaveCount(0); await shot(page, 'book-1');
  await expect.poll(() => sheet(calls, 'book-cover')?.objs[0].tpl).toBe('book-cover-f'); expect(said(sheet(calls, 'book-cover'))).toEqual(['سارة', 'ومفتاح القمر']);
  await next(page).click(); await expect(on(page).locator('.of h2')).toHaveText('ساكنة فين؟'); await expect(box(page, 'city')).toHaveAttribute('placeholder', 'زي: المنصورة');
  await box(page, 'city').fill('المنصورة'); await shot(page, 'book-2');
  await expect.poll(() => said(sheet(calls, 'book-city')).join(' ')).toContain('لقت'); await expect.poll(() => said(sheet(calls, 'book-city'))).toEqual(expect.arrayContaining(['سارة', 'المنصورة']));
  await next(page).click(); await expect(on(page).locator('.of h2')).toHaveText('مين أعز أصحاب سارة؟'); await box(page, 'friend').fill('يوسف'); await shot(page, 'book-3'); await next(page).click();
  // two boxes in one question, and either of them opens the page
  await box(page, 'from').fill('بابا وماما'); await shot(page, 'book-4'); await expect.poll(() => orderOf(last(calls))).toEqual(['book-cover', 'book-city', 'book-friend', 'book-gift']); await expect.poll(() => said(sheet(calls, 'book-gift'))).toEqual(['بابا وماما']);
  await box(page, 'gift').fill('خليك دايمًا بتحلم'); await next(page).click(); await expect(on(page).locator('.of h2')).toHaveText('صورة البطلة'); await expect(page.getByText('من غيرها الكتاب بيتطبع من غير صفحة الصورة')).toBeVisible(); await shot(page, 'book-5');
  await drop(page); await expect.poll(() => sheet(calls, 'book-photo')?.objs.find((o) => o.k === 'frame')?.p, { timeout: 8000 }).toBeTruthy(); await shot(page, 'book-5-photo');
  // the name changed later is changed everywhere it is printed
  await page.locator('.quiz .qh').first().click(); await box(page, 'cover').fill('ليلى'); await expect.poll(() => sheetsOf(last(calls)).filter((s) => said(s).includes('ليلى')).length).toBe(4);
  await page.locator('.quiz .qh').last().click(); await next(page).click(); await expect(page.locator('.pv, .shot').first()).toBeVisible(); await expect(page.getByText('قصة ليلى')).toBeVisible(); await shot(page, 'book-6-preview');
  expect(errors).toEqual([]);
});

test('the box of chocolates: a look in pictures, the name on the lid and a letter on every piece', async ({ page }) => {
  await wide(page); const { calls, errors } = await openProduct(page, 'choc');
  await expect(page.locator('.looks button > svg')).toHaveCount(4); await expect(page.locator('.looks [aria-pressed=true]')).toHaveText('زليج'); await shot(page, 'choc-1');
  await page.locator('.looks button', { hasText: 'قلوب' }).click(); await expect.poll(() => optsOf(last(calls)).lid).toBe('b'); await next(page).click();
  await expect(page.locator('.leaf .tile')).toHaveCount(3); await box(page, 'open').fill('منى'); await shot(page, 'choc-2');
  await expect.poll(() => said(sheet(calls, 'choc-open'))).toEqual(['م', 'ن', 'ى']); const l = sheet(calls, 'choc-open').objs; expect(l[0].x, 'read from the right').toBeGreaterThan(l[2].x); expect(sheet(calls, 'choc-open').bg).toBe('#8C1F33');
  expect(said(sheet(calls, 'choc-lid'))).toEqual(['منى']);
  await box(page, 'open').fill('Christina'); await expect(page.locator('.leaf .tile')).toHaveCount(9); await shot(page, 'choc-2-long'); await expect.poll(() => said(sheet(calls, 'choc-open')).join('')).toBe('CHRISTINA'); const m = sheet(calls, 'choc-open').objs; expect(m[0].x).toBeLessThan(m[1].x); expect(m[8].y).toBeGreaterThan(m[0].y);
  await box(page, 'open').fill('منى'); await next(page).click(); await box(page, 'card').fill('كل سنة وانتي طيبة'); await box(page, 'from').fill('كريم'); await shot(page, 'choc-3'); await next(page).click();
  await expect(on(page).locator('.of h2')).toHaveText('صورة تفاجئ منى'); await drop(page); await expect.poll(() => sheet(calls, 'choc-snap')?.objs.length, { timeout: 8000 }).toBeGreaterThan(3); await shot(page, 'choc-4');
  await page.locator('.quiz .qh').first().click(); await shot(page, 'choc-1-name'); await page.locator('.quiz .qh').last().click(); await next(page).click(); await expect(page.getByText('باسم منى · قلوب')).toBeVisible(); await shot(page, 'choc-5-preview');
  expect(errors).toEqual([]);
});

test('the size of the words is the page’s own number, from half to twice of it, and it stays with the design', async ({ page }) => {
  await wide(page); const { calls } = await openProduct(page, 'book'); await box(page, 'cover').fill('سارة');
  const size = page.locator('.qsz input'), z = () => sheet(calls, 'book-cover')?.objs.find((o) => o.t === 'سارة')?.z; await expect(size).toHaveValue('96'); await expect.poll(z).toBeTruthy(); const was = z();
  await size.fill('48'); await size.press('Enter'); await expect.poll(z).toBeCloseTo(was / 2, 0); await size.fill('900'); await size.press('Enter'); await expect(size).toHaveValue('192');
  await expect.poll(() => optsOf(last(calls))['cover:z']).toBe('192'); await page.reload(); await expect(size).toHaveValue('192'); await expect(box(page, 'cover')).toHaveValue('سارة');
});

test('the words stop at the letters a page has room for, and undo in the box is the box’s own', async ({ page }) => {
  await wide(page); await openProduct(page, 'book'); await box(page, 'cover').click(); await page.keyboard.type('عبدالرحمن الطويل جدا'); expect((await box(page, 'cover').inputValue()).length).toBe(12);
  await box(page, 'cover').fill(''); await page.keyboard.type('سا'); await page.keyboard.press('Control+z'); await expect(box(page, 'cover')).not.toHaveValue('سا'); await expect(page.locator('.quiz')).toBeVisible();
});

for (const [w, h] of [[1440, 900], [820, 1180], [390, 844]]) test(`on ${w}: the question and its page are both in sight, and nothing is wider than the screen`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  for (const key of ['book', 'choc']) {
    await openProduct(page, key); await shot(page, `${key}-${w}`);
    for (const x of [page.locator('.quiz .qf'), page.locator('.quiz .pgbox')]) await expect(x).toBeInViewport({ ratio: 0.5 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (w >= 1024) { const [a, b] = await Promise.all(['.quiz .ask', '.quiz .show'].map((s) => page.locator(s).boundingBox())); expect(Math.round(a.width + b.width), 'no empty column').toBeGreaterThanOrEqual(w - 2); }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});

test('in English the book opens from the left, and its words are English', async ({ page }) => {
  await wide(page); const { calls } = await openProduct(page, 'book', { lang: 'en' }); await expect(page.locator('.leaf.flip')).toHaveCount(0); await box(page, 'cover').fill('Omar'); await next(page).click(); await box(page, 'city').fill('Cairo'); await shot(page, 'book-en');
  await expect.poll(() => said(sheet(calls, 'book-city')).join(' ')).toContain('found a shining key');
});
