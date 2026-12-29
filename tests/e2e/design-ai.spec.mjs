// «معاينة بالذكاء الاصطناعي» (القرار 58): الزرار بيبان للمنتج اللي الفريق اختارها له بس، والصورة بتتعمل بضغطة العميل، وتلاتة لكل تصميم،
// ولو ماطلعتش التصميم والسلة زي ما هم. SHOTS=<folder> بيحفظ صورة كل خطوة.
import { expect, test } from '@playwright/test';
import { CONFIG, openProduct, prodOf } from './design-kit.mjs';
import { pngOf } from './png.mjs';

const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOTS + '/' + name + '.png' }); } };
const DOC = { v: 1, w: 205, h: 90, bg: '#F3D9CF', objs: [{ id: 't1', k: 'text', t: 'سارة', x: 102.5, y: 45, w: 60, z: 14, f: 'cairo', c: '#2E2A1B', a: 0 }] };
const PIC = 'data:image/png;base64,' + pngOf(640, 420, (x, y) => (x > 220 && x < 420 && y > 90 && y < 340 ? [200, 90, 60] : [236, 224, 200])).toString('base64');
/** المنتج مفتوح والمعاينة شغّالة له: الإعداد بييجي من السيرفر مع التصميم. */
const openAi = async (page, key, answer, { lang = 'ar', ...more } = {}) => {
  const x = prodOf(key), conf = { ...CONFIG(lang, x.rows, x.shape, { name: x.p.ar, price: 250 }), ai: true, turnstile: null }, start = (b, design) => [200, { id: design.id, no: design.no, token: design.token, design: { no: design.no, status: 'draft', locked: false, lang, variation: null, area: x.rows.areas[0], areas: x.rows.areas, version: design.version, doc: design.doc, photos: {}, product: { name: x.p.ar, price: 250 } },
    config: conf }];
  return openProduct(page, key, { lang, doc: DOC, ...more, answer: { start, config: () => [200, conf], ...(answer ? { ai_preview: answer } : {}) } });
};
const view = async (page) => { await page.getByRole('button', { name: /عاين|Preview/ }).first().click(); await expect(page.locator('.pvs h1')).toBeVisible(); };
const asked = (calls) => calls.filter((c) => c.action === 'ai_preview');

test('العميل يدوس: صورة صغيرة من تصميمه بتتبعت، والصورة اللي رجعت بتبان، والتالتة آخر واحدة', async ({ page }) => {
  let left = 3; const { calls, errors } = await openAi(page, 'white', () => [200, { image: PIC, left: (left -= 1) }]);
  await view(page); const box = page.locator('.pvs .ai'), go = box.getByRole('button'); await expect(box).toContainText('نسخة تجريبية'); await expect(box).toContainText('Cloudflare'); await expect(box.locator('.ai-b')).toBeHidden(); await shot(page, 'ai-1');
  expect(asked(calls), 'من غير ضغطة مفيش حاجة بتتبعت').toHaveLength(0);
  await go.click(); await expect(box.locator('img')).toHaveAttribute('alt', 'تصميمك على صورة المنتج'); await expect(box).toContainText('الصورة دي للتخيّل. اللي هيتطبع هو تصميمك زي ما عملته.'); await expect(go).toHaveText('اعملها تاني'); await shot(page, 'ai-2');
  const sent = asked(calls)[0]; expect(Object.keys(sent).sort()).toEqual(['action', 'id', 'pic', 'token', 'turnstile']); expect(sent.pic).toMatch(/^data:image\/jpeg;base64,/); expect(sent.pic.length).toBeLessThan(90000);
  const size = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, sent.pic); expect(Math.max(...size)).toBeLessThan(512); expect(Math.min(...size)).toBeGreaterThanOrEqual(64);
  // التعليم على «راجعت التصميم» مابيمسحش الصورة
  await page.locator('#ok').check(); await expect(box.locator('img')).toBeVisible();
  await go.click(); await expect.poll(() => asked(calls).length).toBe(2); await expect(go).toBeEnabled(); await expect(go).not.toHaveAttribute('aria-disabled', 'true'); await go.click();
  await expect(go).toHaveCount(0); await expect(box).toContainText('عملنا كل الصور المتاحة للتصميم ده.'); await expect(box.locator('img')).toBeVisible(); expect(errors).toEqual([]);
});

test('ماطلعتش: الكلام بيقول ليه، والسلة شغّالة', async ({ page }) => {
  const say = [[502, { error: 'ai' }], [429, { error: 'day' }]]; const { errors } = await openAi(page, 'white', () => say.shift()); await view(page); const box = page.locator('.pvs .ai'), go = box.getByRole('button');
  await go.click(); await expect(box).toContainText('الصورة ماطلعتش. جرّب تاني.'); await expect(box.locator('.ai-b')).toBeHidden(); await go.click(); await expect(box).toContainText('صور النهارده خلصت.'); await expect(go).toHaveCount(0);
  await page.locator('#ok').check(); await expect(page.locator('.pvs .btn.gold')).toHaveAttribute('aria-disabled', 'false'); expect(errors).toEqual([]);
});

test('المنتج اللي ماتختارتش له: مفيش زرار', async ({ page }) => {
  await openProduct(page, 'white', { doc: DOC }); await view(page); await expect(page.locator('.pvs .ai')).toHaveCount(0);
});

// كل مقاس اختبار لوحده: أربع مرات فتح في مهلة واحدة كانت بتخلص على جهاز من غير كارت شاشة
for (const [w, h, lang] of [[1440, 900, 'ar'], [820, 1180, 'en'], [390, 844, 'ar'], [390, 844, 'en']]) {
  test(`${w} ${lang}: الكارت جوه الشاشة والزرار بمقاس الإيد`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h }); await openAi(page, 'white', () => [200, { image: PIC, left: 2 }], { lang }); await view(page); const box = page.locator('.pvs .ai'), go = box.getByRole('button');
    await go.scrollIntoViewIfNeeded(); expect((await go.boundingBox()).height).toBeGreaterThanOrEqual(44); await go.click(); await expect(box.locator('img')).toBeVisible(); await box.scrollIntoViewIfNeeded(); await shot(page, `ai-${w}-${lang}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); if (lang === 'en') expect(await box.innerText()).not.toMatch(/[\u0600-\u06FF]/);
  });
}
