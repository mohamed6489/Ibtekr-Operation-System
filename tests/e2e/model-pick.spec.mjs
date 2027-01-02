import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 2026-12-23-ai-models-live.md (Safwat 23 Dec — «خليني اختار الموقع و الاداة مش الاداة بس … الموديل اللي بيبان هنا مش كلهم … و الكريديت
// اللي هياخدها الموديل فعلا مش مكتوب»): the one picker «المنصة ← الموديل ← السعر» (IBModelPick) in «صورة القسم بالذكاء الاصطناعي» — the
// platforms with their state (مربوط · رصيده خلص · مش مربوط), the models with their price from the platform itself and «جديد», this image's
// price before «ولّد», the image made on the picked platform, and one that comes late (pending → fetched). Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function openNewCategory(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="products"]').click();
  await page.getByRole('tab', { name: /^الأقسام/ }).click();
  await page.locator('#pg-products [data-cat-new]').click();
  const dlg = page.getByRole('dialog', { name: 'قسم رئيسي جديد' });
  await dlg.locator('[data-cat-ai-pick]').click();
  const ai = page.locator('[data-cat-ai]'); await expect(ai).toBeVisible();
  return ai;
}

test('the platform first, then its model with its price, then this image\'s price; Magnific API «رصيده خلص» still picked; «جديد» on a model first seen this week; the image made on the picked platform and model', async ({ page }) => {
  mock.imgTools = { linked: ['magnific', 'space', 'higgsfield', 'magnific_api', 'cloudflare'], low: ['magnific_api', 'cloudflare'], news: { higgsfield: ['higgsfield-ai/soul/v2/standard'] } };
  const ai = await openNewCategory(page);
  // the first linked platform (the Space is never here — it is made on Magnific's own site)
  await expect(ai.locator('#cat-ai-tool')).toContainText('Magnific (بكريدت الحساب)');
  await expect(ai.locator('[data-mp-price]')).toContainText('السعر: 55 كريدت Magnific — صورة واحدة');
  await ai.locator('#cat-ai-tool').click();
  const menu = page.locator('.menu[role=listbox]').last();
  await expect(menu.getByRole('option', { name: /Higgsfield.*مربوط/ })).toBeVisible();
  await expect(menu.getByRole('option', { name: /Magnific API.*رصيده خلص/ })).toBeVisible();
  await expect(menu.getByRole('option', { name: /Cloudflare.*نصيبه النهارده خلص/ })).toBeVisible(); // 2026-12-23-imagine.md decision 37: the free one's day, no credit to charge
  await expect(menu.getByRole('option', { name: /OpenAI.*مش مربوط/ })).toHaveAttribute('aria-disabled', 'true');
  await expect(menu.getByRole('option', { name: /الـ Space/ })).toHaveCount(0);
  // Higgsfield: its models with the price Higgsfield gives (a dollar figure) and «جديد» on the one first seen this week
  await menu.getByRole('option', { name: /Higgsfield/ }).click();
  await expect(ai.locator('[data-mp-price]')).toContainText('السعر: \u2066$0.04\u2069 — صورة واحدة');
  await ai.locator('#cat-ai-model').click();
  const models = page.locator('.menu[role=listbox]').last();
  await expect(models.getByRole('option', { name: /Soul 2\.0 — جديد/ })).toBeVisible();
  await expect(models.getByRole('option', { name: /Soul 2\.0/ })).toContainText(/\$0\.04\u2069? للصورة/);
  await models.getByRole('option', { name: /Soul 2\.0/ }).click();
  expect(mock.priceCalls.filter((c) => c.tool === 'higgsfield').length).toBeGreaterThan(0); // the menus' prices from the platform (model_prices)
  await expect.poll(() => mock.imgPrices.at(-1)).toMatchObject({ tool: 'higgsfield', model: 'higgsfield-ai/soul/v2/standard', size: '1080x1080', refs: 0 });
  // «ولّد» on the picked platform and model
  await ai.locator('#cat-ai-prompt').fill('أباجورات خوص');
  await ai.locator('[data-cat-ai-go]').click();
  await expect(ai.locator('[data-cat-ai-prev]')).toBeVisible();
  expect(mock.imgCalls.filter((c) => c.action === 'create').map((c) => [c.tool, c.model, c.shape, c.count])).toEqual([['higgsfield', 'higgsfield-ai/soul/v2/standard', 'category', 1]]);
  expect(mock.aiRuns.at(-1)).toMatchObject({ status: 'ok', tool: 'higgsfield', model: 'higgsfield-ai/soul/v2/standard' });
  // a reference photo lists the models that take one (Soul 2.0 takes none: the platform's first that does)
  await ai.locator('[data-cat-ai-ref]').setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await expect(ai.locator('#cat-ai-model')).not.toContainText('Soul 2.0');
  await expect(ai.locator('[data-mp-price]')).toContainText('صورة واحدة');
  await expect.poll(() => mock.imgPrices.at(-1).refs).toBe(1);
});

test('an image the platform had not finished within the request: «بنجيبها أول ما تخلص» — asked again by itself, then shown; still running after that = «هات الصورة» by hand', async ({ page }) => {
  await page.addInitScript(() => { window.IB_FOLLOW_MS = 30; });
  mock.imgTools = { linked: ['magnific'], pending: 3 };
  const ai = await openNewCategory(page);
  await expect(ai.locator('#cat-ai-tool')).toContainText('Magnific (بكريدت الحساب)');
  await ai.locator('#cat-ai-prompt').fill('أباجورات خوص');
  await ai.locator('[data-cat-ai-go]').click();
  await expect(ai.locator('[data-cat-ai-prev]')).toBeVisible(); // pending on the call and twice asked again, then the image
  const run = mock.aiRuns.at(-1); expect([run.status, run.tool, run.output.bucket]).toEqual(['ok', 'magnific', 'ai-images']);
  // still running after a minute and a half of asking: «هات الصورة» brings it later
  mock.imgTools.pending = 99;
  await ai.locator('[data-cat-ai-again]').click();
  await expect(ai.locator('[data-cat-ai-fetch]')).toBeVisible({ timeout: 15000 });
  await expect(ai.locator('[data-cat-ai-wait]')).toContainText('دوس «هات الصورة» كمان شوية');
  mock.imgTools.pending = 0;
  await ai.locator('[data-cat-ai-fetch]').click();
  await expect(ai.locator('[data-cat-ai-prev]')).toBeVisible();
  await expect(ai.locator('[data-cat-ai-fetch]')).toHaveCount(0);
});

test('no linked platform: «ولّد» says so and asks nothing', async ({ page }) => {
  mock.imgTools = { linked: [] };
  const ai = await openNewCategory(page);
  await expect(ai.locator('#cat-ai-tool')).toContainText('مفيش منصة مربوطة');
  await ai.locator('#cat-ai-prompt').fill('أباجورات خوص');
  await ai.locator('[data-cat-ai-go]').click();
  await expect(ai).toContainText('مفيش منصة مربوطة — الأدمن يربط واحدة من الإعدادات › الربط بالمنصات');
  expect(mock.imgCalls.filter((c) => c.action === 'create')).toHaveLength(0);
});

// the live test on the site (23 Dec): Higgsfield picked, its models' menu opened while its prices were still landing — the picker drew
// its box again and the menu shut under the member's hand. The redraw now waits for the menu to close.
test('a menu of the picker stays open while the prices land; they show once it closes', async ({ page }) => {
  mock.imgTools = { linked: ['magnific', 'higgsfield'] };
  let release = null; mock.priceHold = new Promise((r) => { release = r; });
  const ai = await openNewCategory(page);
  await ai.locator('#cat-ai-tool').click();
  await page.locator('.menu[role=listbox]').last().getByRole('option', { name: /^Higgsfield/ }).click();
  await expect(ai.locator('#cat-ai-tool')).toContainText('Higgsfield');
  await expect.poll(() => (mock.priceCalls || []).filter((c) => c.tool === 'higgsfield').length).toBeGreaterThan(0); // its prices asked — and held
  await ai.locator('#cat-ai-model').click();
  const menu = page.locator('.menu[role=listbox]').last();
  await expect(menu.getByRole('option', { name: /^Soul 2\.0/ })).toBeVisible();
  release(); mock.priceHold = null;
  await page.waitForTimeout(1200); // the prices land behind the open menu
  await expect(menu.getByRole('option', { name: /^Soul 2\.0/ })).toBeVisible(); // still open under the hand
  await page.keyboard.press('Escape'); await expect(page.locator('.menu[role=listbox]')).toHaveCount(0);
  // once closed, the box is drawn again with the prices
  await ai.locator('#cat-ai-model').click();
  await expect(page.locator('.menu[role=listbox]').last().getByRole('option', { name: /^Soul 2\.0/ })).toContainText(/\$0\.04\u2069? للصورة/);
});
