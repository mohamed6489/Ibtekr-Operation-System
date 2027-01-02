import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { SHOP_FREE } from './imagine-mock.mjs';
import { auditScreen } from './ui-audit.mjs';

// The system's layout rules (CLAUDE.md «إيقاع الواجهة», R1–R7 — tests/e2e/ui-audit.mjs) on «تخيّل»'s two pages of their own, which
// ui-rhythm.spec.mjs does not open: the customer's page (app/imagine.html — the home, a design, the cart, the saved ones, every step of the
// two popups, the swap sheet) and the team's panel (app/imagine-admin.html — every page it leads to, a design's four steps, its sheets and
// questions, its bars), on a desktop, a tablet and a phone with a finger. docs/superpowers/plans/2026-12-23-imagine.md decision 23.
let mock = null;
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); mock = await installSupabaseMock(page, {}); });
test.describe.configure({ mode: 'parallel' });

const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002';
const SELL = { discount: 5, tiers: [{ min: 7000, pct: 15 }, { min: 15000, pct: 20 }, { min: 35000, pct: 25 }], coupon: 'imagine', whatsapp: '201040353675', oos: 'alt', name: { ar: 'تخيّل مع ابتكر', en: 'Imagine' }, disclaimer: { ar: 'تنويه', en: 'x' } };
const SIZES = [{ name: 'desktop 1440', viewport: { width: 1440, height: 900 } },
  { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true },
  { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }];
// the prototype's class names: the stepper, the switch and the search box are one control each; a button that holds a picture is a card (.ed-t:
// a room's card in the editor — a room with no picture yet shows its icon there)
const PAGE = { root: 'body',
  ctl: 'button, a.btn, a.wa, label.btn, .qty, .seg, .search, .sp-num, input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]), select',
  notCtl: '.qty button, .seg button, .search input, .dot, .tile, .ptile, .chip, .chip button, .tag, .tag button, [role=tab], [role=menuitem], .steps button, .crumbs *, button:has(img), a:has(img), .ed-t, .rail button, .path, .pal, .node, .opt, .sty, .switch, .bd, .sp-size, .sp-tier, .sp-pl, .sp-num button, .sp-num input, .sp-steps button, .sp-piece, .sp-ba input',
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
      mock.imagine.cfg = Object.assign({}, mock.imagine.cfg, SHOP_FREE, { sell: SELL, home: { banners: [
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
      await page.locator('#spReal').click(); await expect(page.locator('#spSome')).toBeVisible(); await pop('ابني أوضتك › صورة بأهم القطع'); // the free tool's model takes fewer photos than the design has (decision 37)
      const sw = page.locator('[data-sp-swap]').first(); if (await sw.count()) { await sw.click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'ابني أوضتك › بدّل', LAYER('.sheet')); await page.locator('.sheet [data-close]').first().click(); }
      await page.locator('[data-sp-add]').click(); await expect(page.locator('.v-added')).toBeVisible(); await pop('ابني أوضتك › اتضافت'); await page.keyboard.press('Escape');
      await page.goto('/imagine.html'); await page.locator('[data-st-start="piece"]').first().click(); await expect(page.locator('.ptile').first()).toBeVisible(); await pop('جرّب القطعة › القطعة');
      await page.locator('[data-sp-pid="173671"]').click(); await expect(page.locator('.v-photo')).toBeVisible(); await pop('جرّب القطعة › الصورة'); await page.locator('#spNoPhoto').click(); await pop('جرّب القطعة › من غير صورة');
      const shot = { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#D9CBB3'; g.fillRect(0, 0, 1200, 900); return c.toDataURL(); })).split(',')[1], 'base64') };
      await page.locator('[data-sp-photo]').first().setInputFiles(shot); await expect(page.locator('.v-place')).toBeVisible(); await pop('جرّب القطعة › المكان');
      await page.locator('#spNext').click(); await expect(page.locator('#spBa input')).toBeVisible(); await pop('جرّب القطعة › قبل وبعد');
      // … and its day used up: while a picture is asked for, and the steps of a photo after it
      mock.imagine.shopLow = true; await page.locator('#spMove').click(); await page.locator('[data-sp-scale]').first().click(); await page.locator('#spNext').click(); await expect(page.locator('.sp-side .callout')).toBeVisible(); await pop('جرّب القطعة › صور النهارده خلصت');
      await page.locator('#spBack').click(); await page.locator('#spBack').click(); await expect(page.locator('.v-photo .empty')).toBeVisible(); await pop('جرّب القطعة › مقفولة لبكرة');
      done();
    });

    // the team's panel (decisions 27, 28, 35 and 36), in three: its pages · a design's four steps · «الزراير», «الصور والتكلفة» and the first page.
    // Its bars that stay on the screen are looked at on their own
    const PANEL = { ...PAGE, skip: PAGE.skip + ', .ptop, .hs-bar, #edFoot, #lbBar' }, P = '/imagine-admin.html#';
    const look = (page, at) => take(page, at, PANEL);
    const panel = async (page, hash = 'admin-overview') => {
      test.setTimeout(120000); mock.imgTools = { linked: ['gemini', 'higgsfield'] };
      await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
      await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
      await page.goto(P + hash); await expect(page.locator('.page-h h1, #ed').first()).toBeVisible();
    };

    test('the team\'s panel: every page, the library\'s bar, the sheets and the questions', async ({ page }) => {
      await panel(page); await expect(page.locator('.kpis .kpi').first()).toBeVisible(); await take(page, 'الشريط اللي فوق', LAYER('.ptop'));
      // every page the panel leads to: a new one is looked at the day it has a link
      const seen = new Set(), todo = ['admin-overview'];
      while (todo.length) {
        const t = todo.shift(); if (seen.has(t)) continue; seen.add(t); await page.goto(P + t); await expect(page.locator('.page-h h1')).toBeVisible(); await look(page, t);
        todo.push(...await page.evaluate(() => [...document.querySelectorAll('.ptabs a, .stabs a, .subs a, .hub a')].map((x) => x.getAttribute('href').slice(1))));
      }
      expect([...seen].sort()).toEqual(['admin-ai', 'admin-buttons', 'admin-commerce', 'admin-discounts', 'admin-home', 'admin-library', 'admin-links', 'admin-mapping', 'admin-overview', 'admin-palettes', 'admin-questions', 'admin-rules', 'admin-settings']);
      await page.goto(P + 'admin-library'); await page.locator('[data-lb-sel]').first().check(); await look(page, 'التصميمات › واحد متحدد'); await take(page, 'التصميمات › شريط التحديد', LAYER('#lbBar')); await page.locator('[data-lb-none]').click();
      await page.fill('#lbQ', 'مفيش كده'); await expect(page.locator('[data-lb-clear]')).toBeVisible(); await look(page, 'التصميمات › مفيش نتيجة'); await page.locator('[data-lb-clear]').click();
      await page.goto(P + 'admin-questions'); await page.locator('[data-opt="colors"][data-i="0"]').click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'الأسئلة › تعديل اختيار', LAYER('.sheet')); await page.keyboard.press('Escape');
      await page.locator('[data-opt="room"][data-i="-1"]').click(); await take(page, 'الأسئلة › اختيار جديد', LAYER('.sheet')); await page.keyboard.press('Escape');
      await page.goto(P + 'admin-palettes'); await page.locator('[data-paldel]').first().click(); await expect(page.locator('.sheet.ask')).toBeVisible(); await take(page, 'ألوان كل ستايل › سؤال الشيل', LAYER('.sheet')); await page.keyboard.press('Escape');
      const w = {}; vm.runInNewContext(readFileSync(new URL('../../app/js/pages/imagine/seed.js', import.meta.url), 'utf8'), { window: w });
      mock.imagine.looks = []; await page.goto(P + 'admin-overview'); await page.reload(); await expect(page.locator('[data-seed]')).toBeVisible(); await look(page, 'نظرة عامة › التصميمات الجاهزة'); await page.goto(P + 'admin-library'); await look(page, 'التصميمات › فاضية');
      done();
    });

    test('the team\'s panel: a design\'s four steps', async ({ page }) => {
      const foot = (n) => take(page, n, LAYER('#edFoot'));
      await panel(page, 'admin-new-room'); await expect(page.locator('[data-ed-room]').first()).toBeVisible(); await look(page, 'تصميم جديد › الأوضة'); await foot('تصميم جديد › الأوضة › الشريط');
      await page.locator('[data-ed-room="living"]').click(); await page.locator('[data-ed-style="boho"]').click(); await page.locator('[data-ed-color="warm"]').click(); await look(page, 'تصميم جديد › الأوضة متملّية');
      await page.locator('#edFoot [data-ed-step="2"]').click(); await expect(page.locator('#pkGrid [data-pk]').first()).toBeVisible(); await look(page, 'تصميم جديد › القطع'); await foot('تصميم جديد › القطع › من غير اختيار');
      await page.locator('[data-pk="173671"]').click(); await page.locator('[data-pk="170494"]').click(); await page.locator('[data-pk-cat="241"]').click(); await look(page, 'تصميم جديد › القطع › قسم'); await foot('تصميم جديد › القطع › الشريط');
      await page.locator('.tray [data-tr="170494"]').click(); await expect(page.locator('.tr-pop')).toBeVisible(); await foot('تصميم جديد › القطع › قطعة من الشريط'); await page.locator('[data-tr-close]').click();
      await page.locator('#pkF').click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'تصميم جديد › فلتر القطع', LAYER('.sheet')); await page.fill('#pfMax', '20000'); await page.locator('#pfGo').click(); await look(page, 'تصميم جديد › القطع › بفلتر');
      await page.fill('#pkQ', 'مفيش كده'); await look(page, 'تصميم جديد › القطع › مفيش نتيجة'); await page.locator('[data-pk-all]').click();
      await page.locator('#edFoot [data-ed-step="3"]').click(); await expect(page.locator('#upImg')).toBeAttached(); await look(page, 'تصميم جديد › الصورة › من غير أداة'); await foot('تصميم جديد › الصورة › الشريط');
      const shot = { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from((await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#D9CBB3'; g.fillRect(0, 0, 800, 600); return c.toDataURL(); })).split(',')[1], 'base64') };
      await page.locator('#upImg').setInputFiles(shot); await expect(page.locator('#scImg')).toBeVisible(); await look(page, 'تصميم جديد › النقط'); await page.locator('#genMore summary').click(); await look(page, 'تصميم جديد › غيّر الصورة');
      await page.locator('#edFoot [data-ed-step="4"]').click(); await expect(page.locator('#dtAr')).toBeVisible(); await look(page, 'تصميم جديد › النشر'); await foot('تصميم جديد › النشر › الشريط');
      await page.locator('[data-pv="desktop"]').click(); await take(page, 'تصميم جديد › المعاينة الكبيرة', LAYER('#edPv')); await page.locator('.hs-back').click();
      await page.locator('[data-ed-pub]').click(); await expect(page.locator('.sheet')).toContainText('التصميم بقى على الصفحة'); await take(page, 'تصميم جديد › اتنشر', LAYER('.sheet')); await page.locator('.sheet [data-close]').last().click();
      // a tool chosen: its card with the price on the button; and a design on the page with a change, and leaving it
      mock.imagine.ai = { tool: 'higgsfield', model: 'marketing-studio/image/sunburst' }; await page.goto(P + 'admin-edit-0e0a0000-0000-4000-8000-000000000004'); await page.reload(); await page.locator('.ed-st [data-ed-step="3"]').click(); await expect(page.locator('#ed')).toBeVisible(); await look(page, 'مسودة › الصورة بأداة');
      await page.goto(P + 'admin-edit-' + BOHO); await expect(page.locator('#ed')).toBeVisible(); await look(page, 'تصميم منشور'); await page.locator('.ed-st [data-ed-step="4"]').click(); await page.fill('#dtAr', 'اسم تاني'); await foot('تصميم منشور › شريط الحفظ');
      await page.locator('.ptabs a').first().click(); await expect(page.locator('.sheet.ask')).toBeVisible(); await take(page, 'الخروج من غير حفظ', LAYER('.sheet'));
      done();
    });

    test('the team\'s panel: «الزراير», «الصور والتكلفة», the first page and the links', async ({ page }) => {
      mock.imagine.cfg = { buttons: { on: true, all: 'both', cats: { 241: 'piece' }, products: { 173671: 'both', 4112001: 'none' } }, room_week: 100, shop_ai: { tool: 'gemini', model: 'gemini-2.5-flash-image' } }; mock.imagine.ai = { tool: 'openai', model: 'gpt-image-2' };
      const bar = (n) => take(page, n, LAYER('.hs-bar'));
      await panel(page, 'admin-buttons'); await page.locator('#bp-t-241').click(); await page.fill('#bpQ', 'خيزران'); await expect(page.locator('[data-bp-add]').first()).toBeVisible(); await look(page, 'الزراير'); await page.selectOption('#bp-all', 'room'); await bar('الزراير › شريط الحفظ');
      const eye = page.locator('[data-bp-pane="see"]'); if (await eye.isVisible()) { await eye.click(); await look(page, 'الزراير › المعاينة'); }
      await page.locator('[data-bp-pv="desktop"]').click(); await take(page, 'الزراير › المعاينة الكبيرة', LAYER('#bpPv')); await page.locator('.hs-back').click(); await page.evaluate(() => { document.querySelector('[data-bp-undo]').click(); });
      await page.goto(P + 'admin-ai'); await expect(page.locator('#px-week')).toBeVisible(); await look(page, 'الصور والتكلفة'); await page.selectOption('#px-shop', ''); await look(page, 'الصور والتكلفة › صور العملاء مقفولة'); await bar('الصور والتكلفة › شريط الحفظ'); await page.locator('#pxUndo').click();
      // the free tool (decision 37) for both kinds of pictures: its lines, then its day used up
      mock.imgTools = { linked: ['cloudflare', 'gemini'] }; mock.imagine.ai = SHOP_FREE.shop_ai; await page.reload(); await page.selectOption('#px-shop', 'cloudflare'); await expect(page.locator('#px-free')).toBeVisible(); await look(page, 'الصور والتكلفة › Cloudflare'); await page.locator('#pxUndo').click();
      mock.imgTools.low = ['cloudflare']; mock.imagine.cfg = { ...mock.imagine.cfg, ...SHOP_FREE }; await page.reload(); await expect(page.locator('#pxShop .callout')).toBeVisible(); await look(page, 'الصور والتكلفة › نصيب النهارده خلص');
      // «الواجهة الرئيسية» with each of its sections open, a banner, the picture picker, the bar of «احفظ», and the page beside it (front.js)
      await page.goto(P + 'admin-home'); await expect(page.locator('.hs-i')).toHaveCount(5);
      for (const k of ['hero', 'tiers', 'how', 'rooms', 'designs']) { await page.locator(`[data-hs-open="${k}"]`).first().click(); await expect(page.locator('.hs-b')).toHaveCount(1); await look(page, 'الواجهة الرئيسية › ' + k); }
      await page.locator('#hs-ban').click(); await page.selectOption('#hs-banners-b1-to', 'web'); await look(page, 'الواجهة الرئيسية › بانر'); await bar('الواجهة الرئيسية › شريط الحفظ');
      await page.locator('#hs-banners-b1-img').click(); await expect(page.locator('.sheet')).toBeVisible(); await take(page, 'الواجهة الرئيسية › اختار الصورة', LAYER('.sheet')); await page.locator('.sheet [data-close]').first().click();
      const see = page.locator('[data-hs-pane="see"]'); if (await see.isVisible()) { await see.click(); await look(page, 'الواجهة الرئيسية › المعاينة'); }
      await page.locator('[data-hs-view="desktop"]').click(); await take(page, 'الواجهة الرئيسية › المعاينة الكبيرة', LAYER('#hsPv')); await page.locator('.hs-back').click(); await page.evaluate(() => { document.querySelector('[data-hs-undo]').click(); });
      await page.goto(P + 'admin-links'); await page.locator('#lk-on').check(); await look(page, 'لينكات الصفحة › ناقصة'); await page.fill('#lk-ar', 'https://ibtekr.club/ar/imagine/'); await page.fill('#lk-en', 'https://ibtekr.club/imagine/'); await page.locator('#lk-save').click(); await expect(page.locator('.tag.b-ok').first()).toBeVisible(); await look(page, 'لينكات الصفحة › على الموقع');
      done();
    });
  });
}
