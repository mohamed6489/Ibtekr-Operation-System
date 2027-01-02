import { expect, test } from '@playwright/test';
import { LIVE } from './supabase-mock.mjs';
import { addPiece, bundleSetup, next, openBundle, PIECES, seedPieces } from './bundle-walk.mjs';
import { setup, signIn } from './tour-walk.mjs';

// SF-041 · 41.7 — زرار «انشر على الموقع»: مقفول على ووكومرس، بيفتح على نظامنا، وبيتحول لـ«حدّث على الموقع» بعد أول نشر.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});

async function toSummary(page) {
  await openBundle(page);
  for (const p of PIECES) await addPiece(page, p);
  await next(page, 1);
  await page.fill('#bndl-f-nameAr', 'طقم البامبو');
  await page.fill('#bndl-f-nameEn', 'Bamboo Set');
  // القسم: الطقم مالوش قسم = ناقص، والزرار بيفضل مقفول
  await page.locator('#bndlCat').click();
  await page.locator('.scrim .modal [data-cat-pick]').first().click({ force: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('#bndlCat')).not.toContainText('اختار القسم');
  await next(page, 2);
  await page.fill('#bndl-pct', '12');
  await next(page, 3);
  await next(page, 4);
  return page.locator('[data-bundle-publish]');
}

test('on WooCommerce the button stays locked, and says why', async ({ page }) => {
  await bundleSetup(page);
  const btn = await toSummary(page);
  await expect(btn).toBeDisabled();
  await expect(page.locator('.bndl-pub')).toContainText('النشر على الموقع على نظامنا بس');
});

// صف المنصة: نفس الطريقة اللي `sf025-product.spec.mjs` بيستعملها — صف في `mock.settings` **قبل الدخول**،
// والموك مابيبذرش صف، و«مفيش صف» = ووكومرس.
// **المُطفرات (اتشوفت وهي بتحمر):** (1) الطلب التاني بيتنسي `id` (`...(b.siteId ? { id: b.siteId } : {})` بيتشال) →
// «Expected: 100000401، Received: undefined» — يعني كان بيعمل طقم تاني. (2) العنوان مايتغيّرش لـ«حدّث على الموقع» →
// «toHaveText» بتحمر. (3) الزرار يتفتح على woo كمان (شيل `!onSite()`) → التست الأول بتحمر.
test('on our own system it publishes, and the second press updates instead of making a twin', async ({ page }) => {
  const mock = seedPieces(await setup(page));
  mock.settings.push({ section: 'store', data: { platform: 'system' } });
  await signIn(page);
  const btn = await toSummary(page);
  await expect(btn).toBeEnabled();
  await expect(btn).toHaveText('انشر على الموقع');
  await btn.click();
  await expect.poll(() => (mock.bundlesPublished || []).length).toBe(1);
  const sent = mock.bundlesPublished[0];
  expect(sent.bundle.pieces.length).toBe(3);
  expect(sent.bundle.discount).toBeGreaterThan(0);
  expect(sent.id).toBeUndefined(); // أول نشر = طقم جديد
  await expect(btn).toHaveText('حدّث على الموقع');
  await btn.click();
  await expect.poll(() => (mock.bundlesPublished || []).length).toBe(2);
  expect(mock.bundlesPublished[1].id).toBe(100000401); // تاني مرة = نفس الطقم
});
