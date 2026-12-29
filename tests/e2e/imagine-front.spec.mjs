import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «الواجهة الرئيسية» and «لينكات الصفحة» in the team's panel (js/pages/imagine/front.js — decisions 27 and 28 in
// docs/superpowers/plans/2026-12-23-imagine.md): the sections of the customer's first page dragged, hidden and written with the page itself
// beside them, nothing saved before «احفظ», and only what differs from the original sent; and the page's fixed address on the store.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const BOHO = '0e0a0000-0000-4000-8000-000000000001', MODERN = '0e0a0000-0000-4000-8000-000000000002', BEDROOM = '0e0a0000-0000-4000-8000-000000000003';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page, email) {
  await page.goto('/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
const homes = () => (mock.imagine.adminCalls || []).filter((c) => c[0] === 'imagine_settings_set' && 'home' in c[1].p).map((c) => c[1].p.home);
const pv = (page) => page.frameLocator('#hsFrame');
const order = (page) => page.locator('[data-hk]').evaluateAll((all) => all.map((x) => x.dataset.hk));
async function openTab(page, email = ADMIN) { await signIn(page, email); await page.goto('/imagine-admin.html#admin-home'); await expect(page.locator('.hs-i')).toHaveCount(5); await expect(pv(page).locator('h1')).toBeVisible(); }

test('a word changed is seen in the page beside it before it is saved, and only that word goes to the server', async ({ page }) => {
  await openTab(page); expect(await order(page)).toEqual(['hero', 'tiers', 'how', 'rooms', 'designs']);
  await expect(page.locator('#hsBar')).toBeHidden(); await expect(page.locator('#hsOrig')).toBeDisabled();
  await expect(page.locator('[data-hk="tiers"]')).toContainText('الكوبونات لسه ماتعملتش'); // on, and the customer does not see it: why
  await page.locator('[data-hs-open="hero"]').first().click();
  await page.fill('#hs-hero-title2-ar', 'أوضتك في دقيقة'); await expect(pv(page).locator('h1 em')).toHaveText('أوضتك في دقيقة');
  await page.fill('#hs-hero-title-ar', 'تخيّل بيتك'); await expect(pv(page).locator('h1')).toContainText('تخيّل بيتك'); // over the feature's name …
  await page.fill('#hs-hero-title-ar', ''); await expect(pv(page).locator('h1')).toContainText('تخيّل مع ابتكر'); // … and back to it
  await page.fill('#hs-hero-eyebrow-en', '<b>New</b>'); await expect(page.locator('#hs-hero-eyebrow-en')).toHaveValue('bNew/b'); await page.fill('#hs-hero-eyebrow-en', 'New on Ibtekr'); // no tags; the original's word again
  await page.locator('[data-hs-lang="en"]').click(); await expect(pv(page).locator('h1 em')).toHaveText('Furnish your room to its real size');
  await page.locator('#hs-hero-cta2-on').uncheck(); await expect(pv(page).locator('.hero-go .btn')).toHaveCount(1);
  expect(homes()).toEqual([]); await expect(page.locator('#hsBar')).toBeVisible();
  await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(1);
  expect(homes()[0]).toEqual({ hero: { title2: { ar: 'أوضتك في دقيقة' }, cta2: { on: false } } });
  await expect(page.locator('#hsBar')).toBeHidden(); await expect(page.locator('#toast')).toContainText('اتحفظت');
  // the customer's own page has it, and it is what the tab opens on the next time
  await page.goto('/imagine.html'); await expect(page.locator('h1 em')).toHaveText('أوضتك في دقيقة'); await expect(page.locator('.hero-go .btn')).toHaveCount(1);
  await page.goto('/imagine-admin.html#admin-home'); await page.locator('[data-hs-open="hero"]').first().click(); await expect(page.locator('#hs-hero-title2-ar')).toHaveValue('أوضتك في دقيقة');
  // the original again: the key itself goes
  await page.locator('#hsOrig').click(); await expect(page.locator('#hsBar')).toBeVisible(); await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(2); expect(homes()[1]).toBeNull();
});

test('the sections: moved with the mouse and with the keyboard, hidden, and all of it taken back', async ({ page }) => {
  await openTab(page);
  const mid = async (sel) => { const r = await page.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [x, y] = await mid('[data-hs-grip="designs"]'); const [, y2] = await mid('[data-hs-grip="tiers"]');
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y2 - 30, { steps: 8 }); await page.mouse.up();
  await expect.poll(() => order(page)).toEqual(['hero', 'designs', 'tiers', 'how', 'rooms']);
  await expect.poll(() => pv(page).locator('[data-sec]').evaluateAll((all) => all.map((s) => s.dataset.sec))).toEqual(['hero', 'designs', 'how', 'rooms']); // (no coupons = no strip)
  await page.locator('[data-hs-grip="how"]').focus(); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  expect(await order(page)).toEqual(['hero', 'how', 'designs', 'tiers', 'rooms']); await expect(page.locator('[data-hs-grip="how"]')).toBeFocused(); await expect(page.locator('#hsSay')).toHaveText('قسم «إزاي بيشتغل» بقى رقم ٢ من ٥');
  await page.locator('[data-hs-show="rooms"]').uncheck(); await expect(pv(page).locator('[data-sec="rooms"]')).toHaveCount(0);
  await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(1); expect(homes()[0]).toEqual({ order: ['hero', 'how', 'designs', 'tiers', 'rooms'], off: ['rooms'] });
  await page.locator('[data-hs-show="how"]').uncheck(); await page.locator('[data-hs-undo]').click(); // back to the last saved, not to the original
  await expect(page.locator('[data-hs-show="how"]')).toBeChecked(); await expect(page.locator('[data-hs-show="rooms"]')).not.toBeChecked(); expect(homes().length).toBe(1);
  await page.goto('/imagine.html'); await expect(page.locator('[data-sec="designs"]')).toBeVisible(); await expect(page.locator('[data-sec="rooms"]')).toHaveCount(0);
});

test('a card open while it is dragged closes and comes to the pointer; a finger moves it too', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const page = await ctx.newPage(); page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {}); await signIn(page, ADMIN); await page.goto('/imagine-admin.html#admin-home'); await expect(page.locator('.hs-i')).toHaveCount(5);
  await page.locator('[data-hs-open="hero"]').first().tap(); await expect(page.locator('#hs-hero-title2-ar')).toBeVisible();
  await page.evaluate(() => { // a finger on the six dots of the open card, down over the two after it
    const g = document.querySelector('[data-hs-grip="hero"]'); const r = g.getBoundingClientRect(); const o = { pointerId: 7, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true };
    g.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: r.x + 10, clientY: r.y + 20 }));
    const t = document.querySelector('[data-hk="how"]').getBoundingClientRect(); window.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: r.x + 10, clientY: t.bottom + 8 })); window.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: r.x + 10, clientY: t.bottom + 8 }));
  });
  expect(await order(page)).toEqual(['tiers', 'how', 'hero', 'rooms', 'designs']); await expect(page.locator('#hs-hero-title2-ar')).toHaveCount(0);
  // the two panes of a narrow panel
  await expect(page.locator('#hsPv')).toBeHidden(); await page.locator('[data-hs-pane="see"]').tap(); await expect(page.locator('#hsList')).toBeHidden(); await expect(pv(page).locator('h1')).toBeVisible();
  await ctx.close();
});

test('a banner: written, coloured, with a design\'s picture and a button to a room — and what is missing said on its field', async ({ page }) => {
  await openTab(page); await page.locator('#hs-ban').click(); await expect(page.locator('#hs-banners-b1-title-ar')).toBeFocused();
  await page.locator('#hs-save').click(); await expect(page.locator('#toast')).toContainText('عنوان البانر'); await expect(page.locator('#hs-banners-b1-title-ar')).toBeFocused(); expect(homes()).toEqual([]);
  await page.fill('#hs-banners-b1-title-ar', 'فرّش أوضة نومك'); await expect(page.locator('[data-hk="banner:b1"] [data-hs-sum]')).toHaveText('فرّش أوضة نومك');
  await page.fill('#hs-banners-b1-cta-ar', 'شوف التصميمات'); await page.locator('#hs-save').click(); await expect(page.locator('#toast')).toContainText('بيروح فين'); await expect(page.locator('#hs-banners-b1-to')).toBeFocused();
  await page.selectOption('#hs-banners-b1-to', 'room:bedroom'); await page.locator('#hs-banners-b1-tone-gold').click(); await expect(pv(page).locator('.ban.ban-gold a.btn')).toHaveAttribute('href', '#room-bedroom');
  await page.locator('#hs-banners-b1-img').click(); await page.locator('.sheet [data-hs-ref="look:' + BEDROOM + '"]').click(); await expect(page.locator('.sheet')).toHaveCount(0); await expect(pv(page).locator('.ban .ban-p img')).toBeVisible();
  for (let i = 0; i < 3; i++) { await page.locator('[data-hs-grip="banner:b1"]').focus(); await page.keyboard.press('ArrowUp'); }
  await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(1);
  expect(homes()[0]).toEqual({ order: ['hero', 'tiers', 'banner:b1', 'how', 'rooms', 'designs'], banners: [{ id: 'b1', title: { ar: 'فرّش أوضة نومك', en: '' }, cta: { ar: 'شوف التصميمات', en: '' }, to: 'room:bedroom', img: 'look:' + BEDROOM, tone: 'gold' }] });
  // a page of the store: another site refused, what is after ? or # left out
  await page.selectOption('#hs-banners-b1-to', 'web'); await expect(page.locator('#hs-banners-b1-to-url')).toBeFocused(); await page.fill('#hs-banners-b1-to-url', 'https://example.com/x'); await expect(page.locator('[data-hs-urlnote]')).toHaveText('اللينك لازم يكون لصفحة على ibtekr.club.');
  await page.locator('#hs-save').click(); expect(homes().length).toBe(1); await page.fill('#hs-banners-b1-to-url', 'https://ibtekr.club/ar/product-category/rugs/?orderby=price#x'); await page.locator('#hs-save').click();
  await expect.poll(() => homes().length).toBe(2); expect(homes()[1].banners[0].to).toBe('https://ibtekr.club/ar/product-category/rugs/');
  await page.locator('[data-hs-bandel="b1"]').click(); await expect(page.locator('.hs-i')).toHaveCount(5); await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(3); expect(homes()[2]).toBeNull();
});

test('a picture of the team\'s own: two light copies kept, on the page at once, and the one it replaces dropped after the save', async ({ page }) => {
  await openTab(page); await page.locator('[data-hs-open="rooms"]').first().click();
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1600; const g = c.getContext('2d'); g.fillStyle = '#c39e57'; g.fillRect(0, 0, 2400, 1600); return c.toDataURL('image/png').split(',')[1]; });
  const put = async () => { await page.locator('#hs-rooms-items-living-img').click(); await page.locator('#hsFile').setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await expect(page.locator('.sheet')).toHaveCount(0); };
  const files = (k) => mock.imagine.adminCalls.filter((c) => c[0] === k).map((c) => c[1]);
  await put(); expect(files('upload').length).toBe(2); expect(files('upload').every((p) => /^home\/[0-9a-f-]+-[ls]\.(webp|jpg)$/.test(p))).toBe(true); const first = files('upload').find((p) => p.includes('-l.'));
  await expect(pv(page).locator('.room[href="#room-living"] img')).toHaveAttribute('src', new RegExp(first.replace('-l.', '-s.').replace(/[.]/g, '\\.')));
  await page.fill('#hs-rooms-items-living-name-ar', 'ليفنج'); await expect(pv(page).locator('.room[href="#room-living"]')).toContainText('ليفنج'); await page.locator('#hs-rooms-items-bedroom-on').uncheck(); await expect(pv(page).locator('.room')).toHaveCount(1);
  await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(1); expect(homes()[0]).toEqual({ rooms: { items: [{ v: 'living', name: { ar: 'ليفنج', en: '' }, img: first }, { v: 'bedroom', on: false }] } }); expect(files('remove')).toEqual([]);
  await put(); expect(files('remove')).toEqual([]); await page.locator('#hs-save').click(); await expect.poll(() => files('remove').sort()).toEqual([first, first.replace('-l.', '-s.')].sort());
  await put(); const third = files('upload').slice(-2); await page.locator('[data-hs-undo]').click(); await expect.poll(() => files('remove').slice(-2).sort()).toEqual(third.sort()); // never saved: gone with «ارجع للمحفوظ»
});

test('the designs that come first, picked in their order', async ({ page }) => {
  await openTab(page); await page.locator('[data-hs-open="designs"]').first().click(); await page.locator('#hs-first-add').click();
  await page.locator('[data-hs-firstset="' + BEDROOM + '"]').click(); await expect(page.locator('[data-hs-firstset="' + BEDROOM + '"]')).toContainText('رقم ١'); await page.locator('[data-hs-firstset="' + MODERN + '"]').click(); await page.locator('.sheet-foot [data-close]').click();
  const cards = () => pv(page).locator('[data-sec="designs"] .grid a[href^="#look-"]').evaluateAll((all) => [...new Set(all.map((a) => a.getAttribute('href').slice(6)))].slice(0, 3));
  await expect.poll(cards).toEqual([BEDROOM, MODERN, BOHO]); await page.locator('#hs-fu-1').click(); await expect.poll(cards).toEqual([MODERN, BEDROOM, BOHO]);
  await page.locator('#hs-save').click(); await expect.poll(() => homes().length).toBe(1); expect(homes()[0]).toEqual({ designs: { first: [MODERN, BEDROOM] } });
});

test('leaving with changes asks first; a section pressed in the page opens here; the big preview goes back', async ({ page }) => {
  await openTab(page); await pv(page).locator('[data-sec="how"]').click(); await expect(page.locator('#hs-how-steps-0-title-ar')).toBeVisible(); await expect(page).toHaveURL(/#admin-home$/);
  await pv(page).locator('[data-st-start="room"]').first().click(); await expect(page.locator('#hs-hero-title2-ar')).toBeVisible(); // its own buttons do nothing but this
  await page.fill('#hs-hero-title2-ar', 'كلام جديد'); await page.locator('.ptabs a[href="#admin-library"]').click(); await expect(page.getByRole('alertdialog')).toContainText('لسه ماتحفظتش'); await expect(page).toHaveURL(/#admin-home$/);
  await page.keyboard.press('Escape'); await expect(page.getByRole('alertdialog')).toHaveCount(0); await expect(page.locator('#hs-hero-title2-ar')).toHaveValue('كلام جديد');
  await page.locator('.ptabs a[href="#admin-library"]').click(); await page.locator('[data-lv="save"]').click(); await expect(page).toHaveURL(/#admin-library$/); expect(homes()).toEqual([{ hero: { title2: { ar: 'كلام جديد' } } }]);
  await expect(page.locator('h1')).toHaveText('التصميمات'); // the page, not its address: back before it is drawn, «hero» is still open and the press below closes it
  await page.goto('/imagine-admin.html#admin-home'); await page.locator('[data-hs-open="hero"]').first().click(); await page.fill('#hs-hero-title2-ar', 'حاجة تانية'); await page.locator('.stabs a[href="#admin-links"]').click(); await page.locator('[data-lv="drop"]').click(); await expect(page.locator('h1')).toHaveText('لينكات الصفحة'); expect(homes().length).toBe(1);
  await page.locator('.stabs a[href="#admin-home"]').click(); await page.locator('[data-hs-view="desktop"]').click(); const w = await page.locator('#hsDev').boundingBox(); expect(w.width).toBeGreaterThan(900); await expect(pv(page).locator('h1 em')).toHaveText('كلام جديد');
  await page.keyboard.press('Escape'); await expect(page.locator('#hsPv')).not.toHaveClass(/big/);
});

test('the page\'s links: copied in each language, the store\'s address the admin\'s alone, and the old address going to it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']); const clip = () => page.evaluate(() => navigator.clipboard.readText());
  await signIn(page, ADMIN); await page.goto('/imagine-admin.html#admin-links'); await expect(page.locator('h1')).toHaveText('لينكات الصفحة');
  await page.getByRole('button', { name: 'انسخ لينك غرفة معيشة' }).click(); expect(await clip()).toMatch(/\/imagine\.html#room-living$/); await expect(page.locator('#lk-save')).toBeDisabled();
  await page.locator('#lk-on').check(); await expect(page.locator('.err-t')).toHaveText('اكتب لينك الصفحة العربي الأول.'); await page.fill('#lk-ar', 'https://operation-system.ibtekr.club/x/'); await expect(page.locator('.err-t')).toHaveText('اللينك لازم يكون لصفحة على ibtekr.club.'); await expect(page.locator('#lk-save')).toBeDisabled();
  await page.fill('#lk-ar', 'https://ibtekr.club/ar/imagine/?x=1'); await page.fill('#lk-en', 'https://ibtekr.club/imagine/'); await page.locator('#lk-save').click();
  await expect.poll(() => mock.imagine.cfg && mock.imagine.cfg.site).toEqual({ on: true, ar: 'https://ibtekr.club/ar/imagine/', en: 'https://ibtekr.club/imagine/' }); await expect(page.locator('.tag.b-ok')).toHaveText('شغّالة على الموقع');
  await page.getByRole('button', { name: 'انسخ لينك صالة بوهو دافية', exact: true }).click(); expect(await clip()).toBe('https://ibtekr.club/ar/imagine/#look-' + BOHO);
  await page.getByRole('button', { name: 'انسخ لينك صالة بوهو دافية بالإنجليزي' }).click(); expect(await clip()).toBe('https://ibtekr.club/imagine/#look-' + BOHO);
  // whoever has the old address lands on the store's page, on the same design; the language they used last keeps
  await page.route('https://ibtekr.club/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>the store</title>' }));
  await page.goto('/imagine.html#look-' + BOHO); await expect(page).toHaveURL('https://ibtekr.club/ar/imagine/#look-' + BOHO);
  await page.goto('/imagine-admin.html#admin-home'); await expect(pv(page).locator('h1')).toBeVisible(); // the panel's preview stays the page itself
  await page.evaluate(() => localStorage.setItem('imagine-v1', JSON.stringify({ lang: 'en' }))); await page.goto('/imagine.html#room-living'); await expect(page).toHaveURL('https://ibtekr.club/imagine/#room-living');
});

test('an editor who is not the admin sees the address and cannot change it', async ({ page }) => {
  mock.imagine.editors = { ops: ['manager', 'employee'] }; await signIn(page, OPS); await page.goto('/imagine-admin.html#admin-links');
  await expect(page.locator('h1')).toHaveText('لينكات الصفحة'); await expect(page.locator('#lk-ar')).toBeDisabled(); await expect(page.locator('#lk-save')).toHaveCount(0); await expect(page.locator('main')).toContainText('الأدمن بس');
});

test('the tab asks nothing from the network that costs, and the embed knows nothing of it', () => {
  const code = readFileSync(new URL('../../app/js/pages/imagine/front.js', import.meta.url), 'utf8'); expect(code).not.toMatch(/roomMake|roomQuote|ai-images/);
  expect(readFileSync(new URL('../../app/imagine-embed.js', import.meta.url), 'utf8')).not.toContain('hs-list');
});
