import { expect, test } from '@playwright/test';
import { installSupabaseMock, LIVE } from './supabase-mock.mjs';
import { signIn } from './tour-walk.mjs';

// SF-024 · دهبي واحد في كل شاشة مستند: النشر. «احفظ كمسودة» بقى ستاندر — نفس القاعدة اللي على صفحة المنتج.
// الشاشة المشتركة (`store-doc.js`) هي اللي بترسم الأربعة، فالتغيير فيها بيسري على كل نوع.
test.beforeEach(() => {
  test.skip(LIVE, 'the mocked Supabase only');
});
const open = async (page, hash) => {
  await page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await page.waitForTimeout(800);
};

test('SF-024 · one gold per document screen, and it is publish', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await installSupabaseMock(page);
  await signIn(page);
  await open(page, '#shop');
  // التلاتة اللي بيتركبوا في المتقلّد: «التواصل» و«الشحن» و«الدفع». محرّر الصفحة مش بيركب هنا (المقلّد مابيرجّعش
  // مستند الصفحة)، فمش مدّعي إنه اتشاف — الشاشة المشتركة هي اللي بترسمه، ونفس الفحص بيتطبق عليه.
  const screens = [['#shop-reach-contact', 'contact'], ['#shop-sell-shipping', 'shipping'], [
    '#shop-sell-checkout',
    'checkout',
  ]];
  for (const [hash, name] of screens) {
    await open(page, hash);
    await expect(page.locator('[data-doc-save]').first()).toBeVisible();
    // the publish button is the primary, the save is not, and they sit in one bar where publish is the only gold
    await expect(page.locator('[data-doc-publish]').first()).toHaveClass(/btn-primary/);
    await expect(page.locator('[data-doc-save]').first()).not.toHaveClass(/btn-primary/);
    const golds = await page.evaluate(() => {
      const pub = document.querySelector('[data-doc-publish]');
      const bar = pub && pub.parentElement;
      return bar ? bar.querySelectorAll('.btn-primary').length : -1;
    });
    expect(golds, name + ': one gold in the bar').toBe(1);
    await page.screenshot({ path: `/downloads/sf024-doc-${name}.png` });
  }
});
