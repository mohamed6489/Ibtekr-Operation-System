import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { SHOP_OPEN } from './imagine-mock.mjs';
import { auditScreen } from './ui-audit.mjs';

// The system's layout rules (CLAUDE.md «إيقاع الواجهة», R1–R7 — tests/e2e/ui-audit.mjs) on «تخيّل»'s two pages of their own, which
// ui-rhythm.spec.mjs does not open: the customer's page (app/imagine.html — the home, a design, the cart, the saved ones, every step of the
// two popups, the swap sheet) and the team's panel (app/imagine-admin.html — every tab, a design's editor, the pieces' picker, the
// starting designs' box), on a desktop, a tablet and a phone with a finger. docs/superpowers/plans/2026-12-23-imagine.md decision 23.
let mock = null;
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); mock = await installSupabaseMock(page, {}); });
test.describe.configure({ mode: 'parallel' });

const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002';
const SELL = { discount: 5, tiers: [{ min: 7000, pct: 15 }, { min: 15000, pct: 20 }, { min: 35000, pct: 25 }], coupon: 'imagine', whatsapp: '201040353675', oos: 'alt', name: { ar: 'تخيّل مع ابتكر', en: 'Imagine' }, disclaimer: { ar: 'تنويه', en: 'x' } };
const SIZES = [{ name: 'desktop 1440', viewport: { width: 1440, height: 900 } },
  { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }];
// the prototype's class names: the stepper, the switch and the search box are one control each; a button that holds a picture is a card
const PAGE = { root: 'body',
  ctl: 'button, a.btn, a.wa, label.btn, .qty, .seg, .search, .sp-num, input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]), select',
  notCtl: '.qty button, .seg button, .search input, .dot, .tile, .ptile, .chip, .chip button, .tag, .tag button, [role=tab], [role=menuitem], .steps button, .crumbs *, button:has(img), a:has(img), .rail button, .path, .pal, .node, .opt, .sty, .switch, .bd, .sp-size, .sp-tier, .sp-pl, .sp-num button, .sp-num input, .sp-steps button, .sp-piece, .sp-ba input',
  skip: '.scrim, .drawer, .sheet, .menu, [role=menu], .sp-wrap, .sticky-buy, .cart-fab, .mbar, .toast, #toast' }; // the bars and the button that stay over the page are looked at on their own
const LAYER = (root) => ({ ...PAGE, root, skip: '.menu, [role=menu], #toast' });

for (const S of SIZES) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    const res = [];
    const take = async (page, at, opt) => { (await auditScreen(page, opt || PAGE)).forEach((f) => res.push(f.rule + ' · ' + at + ' · ' + f.where + ' — ' + f.what)); };
    const done = () => { const all = res.splice(0); if (process.env.UI_AUDIT_PRINT) { console.log('\n' + S.name + '\n' + all.join('\n') + '\n'); return; } expect(all, all.join('\n')).toEqual([]); expect(mock.unhandled).toEqual([]); };

    test('the customer\'s page', async ({ page }) => {
      test.setTimeout(180000);
      // every section the first page can have: the discount (its coupon is on the site), and a banner of each colour, with a picture and without
      mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, SHOP_OPEN, { room_week: 1, sell: SELL, home: { banners: [
        { id: 'b1', title: { ar: 'فرّش أوضة نومك' }, text: { ar: 'تصميمات أوض نوم كاملة من قطع صنّاع ابتكر.' }, cta: { ar: 'شوف التصميمات' }, to: 'room:bedroom', img: 'look:' + MODERN },
        { id: 'b2', title: { ar: 'شغل يدوي مصري' }, tone: 'beige' }, { id: 'b3', title: { ar: 'اطلب من واتساب' }, text: { ar: 'فريقنا بيساعدك تختار.' }, cta: { ar: 'روح للمتجر' }, to: 'https://ibtekr.club/shop/', tone: 'gold' }] } });
      await page.goto('/imagine.html'); await expect(page.locator('a[href^="#look-"]').first()).toBeVisible(); await expect(page.locator('.ban')).toHaveCount(3); await take(page, 'الرئيسية');
      await page.goto('/imagine.html#room-bedroom'); await expect(page.locator('a.room[aria-current="true"]')).toBeVisible(); await take(page, 'الرئيسية › غرفة');
      await page.locator('[data-exp="fashion"]').click(); await take(page, 'الرئيسية › الفاشون'); await page.locator('[data-exp="room"]').click();
      await page.goto('/imagine.html#look-' + BOHO); await expect(page.locator('.scene .dot').first()).toBeVisible(); await take(page, 'تصميم'); if (S.touch) await take(page, 'تصميم › الشريط الثابت', LAYER('.sticky-buy'));
      await page.locator('[data-swap]').first().click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'تصميم › بدّل', LAYER('.sheet'));
      await page.locator('.sheet [data-close]').first().click();
      await page.locator('[data-addlook]:visible').first().click(); await page.locator('#cartBtn').click(); await expect(page.locator('.drawer')).toBeVisible(); await take(page, 'العربة', LAYER('.drawer'));
      await page.goto('/imagine.html'); await page.locator(`[data-fav="${MODERN}"]`).first().click();
      await page.goto('/imagine.html#saved'); await expect(page.locator('a[href="#look-' + MODERN + '"]').first()).toBeVisible(); await take(page, 'المحفوظات');
      // the two popups (decisions 31–32), every step: the head and the foot are looked at with the step, the sheet over them alone
      const POP = LAYER('.sp'), pop = (n) => take(page, n, POP);
      await page.goto('/imagine.html'); await page.locator('[data-st-start="room"]').first().click(); await expect(page.locator('.v-room .opt').first()).toBeVisible(); await pop('ابني أوضتك › الغرفة');
      await page.locator('[data-sp-room="living"]').click(); await expect(page.locator('.v-size')).toBeVisible(); await pop('ابني أوضتك › المقاس'); await page.locator('[data-sp-size="6x5"]').click(); await page.locator('#spNext').click();
      await pop('ابني أوضتك › الستايل'); await page.locator('[data-sp-style="boho"]').click(); await pop('ابني أوضتك › الألوان'); await page.locator('#spNext').click();
      await expect(page.locator('#sbmin')).toBeVisible(); await pop('ابني أوضتك › الميزانية'); await page.locator('#spNext').click(); await expect(page.locator('.v-result .board')).toBeVisible({ timeout: 10000 }); await page.waitForTimeout(700); await pop('ابني أوضتك › التصميم');
      await page.locator('[data-sp-view="plan"]').click(); await pop('ابني أوضتك › المخطط'); await page.locator('[data-sp-view="real"]').click(); await pop('ابني أوضتك › صورة حقيقية');
      const sw = page.locator('[data-sp-swap]').first(); if (await sw.count()) { await sw.click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'ابني أوضتك › بدّل', LAYER('.sheet')); await page.locator('.sheet [data-close]').first().click(); }
      await page.locator('[data-sp-add]').click(); await expect(page.locator('.v-added')).toBeVisible(); await pop('ابني أوضتك › اتضافت'); await page.keyboard.press('Escape');
      await page.goto('/imagine.html'); await page.locator('[data-st-start="piece"]').first().click(); await expect(page.locator('.ptile').first()).toBeVisible(); await pop('جرّب القطعة › القطعة');
      await page.locator('[data-sp-pid="173671"]').click(); await expect(page.locator('.v-photo')).toBeVisible(); await pop('جرّب القطعة › الصورة'); await page.locator('#spNoPhoto').click(); await pop('جرّب القطعة › من غير صورة');
      const shot = { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#D9CBB3'; g.fillRect(0, 0, 1200, 900); return c.toDataURL(); })).split(',')[1], 'base64') };
      await page.locator('[data-sp-photo]').first().setInputFiles(shot); await expect(page.locator('.v-place')).toBeVisible(); await pop('جرّب القطعة › المكان');
      await page.locator('#spNext').click(); await expect(page.locator('#spBa input')).toBeVisible(); await pop('جرّب القطعة › قبل وبعد');
      done();
    });

    test('the team\'s panel', async ({ page }) => {
      test.setTimeout(180000);
      await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
      await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
      await page.goto('/imagine-admin.html'); await expect(page.locator('.kpis .kpi').first()).toBeVisible();
      const tabs = await page.evaluate(() => [...new Set([...document.querySelectorAll('.side a[href^="#admin-"]')].map((x) => x.getAttribute('href').slice(1)))]);
      expect(tabs.length).toBeGreaterThan(9);
      for (const t of tabs) { await page.goto('/imagine-admin.html#' + t); await take(page, t); }
      // «الواجهة الرئيسية» with each of its sections open, a banner, the picture picker, the bar of «احفظ», and the page beside it (front.js)
      await page.goto('/imagine-admin.html#admin-home'); await expect(page.locator('.hs-i')).toHaveCount(5);
      for (const k of ['hero', 'tiers', 'how', 'rooms', 'designs']) { await page.locator(`[data-hs-open="${k}"]`).first().click(); await expect(page.locator('.hs-b')).toHaveCount(1); await take(page, 'الواجهة الرئيسية › ' + k); }
      await page.locator('#hs-ban').click(); await page.selectOption('#hs-banners-b1-to', 'web'); await take(page, 'الواجهة الرئيسية › بانر'); await take(page, 'الواجهة الرئيسية › شريط الحفظ', LAYER('.hs-bar'));
      await page.locator('#hs-banners-b1-img').click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'الواجهة الرئيسية › اختار الصورة', LAYER('.sheet')); await page.locator('.sheet [data-close]').first().click();
      const see = page.locator('[data-hs-pane="see"]'); if (await see.isVisible()) { await see.click(); await take(page, 'الواجهة الرئيسية › المعاينة'); }
      await page.locator('[data-hs-view="desktop"]').click(); await take(page, 'الواجهة الرئيسية › المعاينة الكبيرة', LAYER('#hsPv')); await page.locator('.hs-back').click(); await page.evaluate(() => { document.querySelector('[data-hs-undo]').click(); });
      await page.goto('/imagine-admin.html#admin-links'); await page.locator('#lk-on').check(); await take(page, 'لينكات الصفحة › ناقصة'); await page.fill('#lk-ar', 'https://ibtekr.club/ar/imagine/'); await page.fill('#lk-en', 'https://ibtekr.club/imagine/'); await page.locator('#lk-save').click(); await expect(page.locator('.tag.b-ok').first()).toBeVisible(); await take(page, 'لينكات الصفحة › على الموقع');
      await page.goto('/imagine-admin.html#admin-edit-' + BOHO); await expect(page.locator('#dtAr')).toBeVisible(); await take(page, 'تعديل التصميم');
      await page.locator('#openPicker').click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'تعديل التصميم › أضف منتجات', LAYER('.sheet'));
      const w = {}; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/seed.js', import.meta.url), 'utf8'), { window: w });
      mock.imagine.looks = []; await page.goto('/imagine-admin.html#admin-overview'); await page.reload(); await expect(page.locator('[data-seed]')).toBeVisible(); await take(page, 'نظرة عامة › التصميمات الجاهزة');
      done();
    });
  });
}
