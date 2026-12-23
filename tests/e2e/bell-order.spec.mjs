import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec («تقسم التنبيهات لاتنين تاب تفاصيل التنبيهات و تاب واجهة التنبيهات و خلي اي حد من الادارة يقدر يتحكم في ترتيب اقسام
// الاشعارات الرئيسية و الفرعية في ترتيب الظهور في الدروب داون بتاع الهيدر» — docs/superpowers/plans/2026-12-03-bell-order.md):
// «الإعدادات › التنبيهات» has two tabs — «تفاصيل التنبيهات» (the tree and its alerts, as it was) and «واجهة التنبيهات»: the bell's
// order — the main sections, a picked one's sub-sections («الكل» always first) and the bell as it will show — each dragged by its six
// dots (or ↑ ↓ on them) and saved at once (notif_section_order — the admin's); the header's bell follows the new order. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const id = (n) => '00000000-0000-4000-8000-0000000009' + String(n).padStart(2, '0');
const [M1, M2, M3, S1A, S1B, S1C, S2A, S3A] = [1, 2, 3, 11, 12, 13, 21, 31].map(id);
const RULE = (k, sec, roles) => ({ id: 'b' + k, section_id: sec, name: 'تنبيه ' + k, element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: roles || ['admin', 'ops'], channels: ['bell'], mode: 'single', conds: [] });
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: M2, parent_id: null, name: 'الفريق', sort: 1 }, { id: M3, parent_id: null, name: 'المخزن', sort: 2 },
    { id: S1A, parent_id: M1, name: 'غير مؤكدة', sort: 0 }, { id: S1B, parent_id: M1, name: 'متابعة', sort: 1 }, { id: S1C, parent_id: M1, name: 'مرتجعات', sort: 2 },
    { id: S2A, parent_id: M2, name: 'الحضور', sort: 0 }, { id: S3A, parent_id: M3, name: 'التجميع', sort: 0 }],
  rules: [RULE(1, S1A), RULE(2, S1B), RULE(3, S1C), RULE(4, S2A), RULE(5, S3A)],
};
let mock = null; let pageErrors = [];
test.beforeEach(() => { test.skip(LIVE, 'asserts on the mocked Supabase'); });
async function open(page) {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  // the settings page draws again once its data lands (block 17 on ib:settings): wait for it and the redraw after it
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
const done = () => { expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); };
const sortOf = (x) => (mock.notif.sections.find((s) => s.id === x) || {}).sort;
const ids = (page, sel, attr) => page.locator(sel).evaluateAll((L, a) => L.map((e) => e.getAttribute(a)), attr);
const face = (page) => page.locator('[data-nf-face]');
async function toFace(page) {
  await page.locator('[data-nf-views] [data-nf-view="face"]').click();
  await expect(face(page)).toBeVisible();
}
// a key on the grip in the hand, and the face drawn again after the save (the old one marked first) — the next key only then
async function upAndSaved(page) {
  await page.evaluate(() => { document.querySelector('[data-nf-face]').setAttribute('data-old', ''); });
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('[data-nf-face][data-old]')).toHaveCount(0);
}
// the bell's main sections as the header shows them (read once the alerts' tree is read again)
const bellLabels = (page) => page.evaluate(() => (window.IBNotifRoles && window.IBNotifRoles.viewSections ? window.IBNotifRoles.viewSections() : []).map((s) => s.label));

test('two tabs: «تفاصيل التنبيهات» first (the tree as it was), «واجهة التنبيهات» the bell\'s order — a main section dragged by its six dots is saved at once and the bell follows', async ({ page }) => {
  await open(page);
  const views = page.locator('[data-nf-views] [role="tab"]');
  await expect(views).toHaveText(['تفاصيل التنبيهات', 'واجهة التنبيهات', 'عام']); // the third: «وقت الهدوء» from 3 Dec, «عام» since 22 Dec (2026-12-22-alert-wa-number.md)
  await expect(views.first()).toHaveAttribute('aria-selected', 'true');
  await toFace(page);
  await expect(page.locator('[data-nr-tree]')).toHaveCount(0);
  await expect(page.locator('[data-nf-views] [data-nf-view="face"]')).toHaveAttribute('aria-selected', 'true');
  // the main sections in the bell's order, each with its count; the first one picked and its sub-sections («الكل» first, fixed)
  expect(await ids(page, '[data-nf-mains] [data-nf-main]', 'data-nf-main')).toEqual([M1, M2, M3]);
  await expect(page.locator('[data-nf-main="' + M1 + '"] .nf-n')).toHaveText('3 فرعي · 3 تنبيه');
  await expect(page.locator('[data-nf-pick="' + M1 + '"]')).toHaveAttribute('aria-pressed', 'true');
  const subs = page.locator('[data-nf-subs="' + M1 + '"] .nf-row');
  await expect(subs).toHaveCount(4);
  await expect(subs.first()).toHaveAttribute('data-nf-all', '');
  await expect(subs.first().locator('[data-grip]')).toHaveCount(0); // «الكل» never moves
  expect(await ids(page, '[data-nf-subs] [data-nf-sub]', 'data-nf-sub')).toEqual([S1A, S1B, S1C]);
  // the bell beside them, as it will show: the green list of main sections and the picked one's tabs
  expect(await ids(page, '[data-nf-preview] [data-nf-pv-main]', 'data-nf-pv-main')).toEqual([M1, M2, M3]);
  await expect(page.locator('[data-nf-preview] .nf-pv-t')).toHaveText(['الكل', 'غير مؤكدة', 'متابعة', 'مرتجعات']);
  // «المخزن» dragged above «خدمة العملاء»
  const g = await page.locator('[data-nf-main="' + M3 + '"] [data-grip]').boundingBox();
  const t = await page.locator('[data-nf-main="' + M1 + '"]').boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, t.y + 4, { steps: 12 }); await page.mouse.up();
  await expect.poll(() => [sortOf(M3), sortOf(M1), sortOf(M2)]).toEqual([0, 1, 2]);
  await expect(page.locator('.toast', { hasText: 'اتحفظ ترتيب الجرس' })).toBeVisible();
  await expect.poll(() => ids(page, '[data-nf-mains] [data-nf-main]', 'data-nf-main')).toEqual([M3, M1, M2]);
  expect(await ids(page, '[data-nf-preview] [data-nf-pv-main]', 'data-nf-pv-main')).toEqual([M3, M1, M2]);
  await expect(page.locator('[data-nf-pick="' + M1 + '"]')).toHaveAttribute('aria-pressed', 'true'); // the picked one stays picked
  // the header's bell: the same order
  await expect.poll(() => bellLabels(page)).toEqual(['المخزن', 'خدمة العملاء', 'الفريق']);
  await page.locator('.notif-btn').click();
  await expect(page.locator('.menu.notif .ntf-nav-item .lbl')).toHaveText(['المخزن', 'خدمة العملاء', 'الفريق']);
  await page.keyboard.press('Escape');
  // «تفاصيل التنبيهات»: the tree and its tabs in the new order too
  await page.locator('[data-nf-views] [data-nf-view="details"]').click();
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
  expect(await ids(page, '[data-nr-tabs] [data-nr-tab]', 'data-nr-tab')).toEqual([M3, M1, M2]);
  done();
});

test('the sub-sections of a picked main section by the keyboard: ↑ on the six dots saves at once and keeps the focus; the first one stays under «الكل»; the bell\'s tabs follow', async ({ page }) => {
  await open(page);
  await toFace(page);
  // another main section picked: its sub-sections; back to «خدمة العملاء» — the focus stays on its button
  await page.locator('[data-nf-pick="' + M2 + '"]').click();
  await expect(page.locator('[data-nf-subs="' + M2 + '"]')).toBeVisible();
  expect(await ids(page, '[data-nf-subs] [data-nf-sub]', 'data-nf-sub')).toEqual([S2A]);
  await expect(page.locator('[data-nf-preview] .nf-pv-t')).toHaveText(['الكل', 'الحضور']);
  await page.locator('[data-nf-pick="' + M1 + '"]').click();
  await expect(page.locator('[data-nf-subs="' + M1 + '"]')).toBeVisible();
  await expect(page.locator('[data-nf-pick="' + M1 + '"]')).toBeFocused();
  // «مرتجعات» up twice
  const grip = page.locator('[data-nf-sub="' + S1C + '"] [data-grip]');
  await expect(grip).toHaveAttribute('aria-label', 'اسحب لترتيب مرتجعات (أو استعمل فوق وتحت)');
  await grip.focus(); await upAndSaved(page);
  await expect.poll(() => [sortOf(S1A), sortOf(S1C), sortOf(S1B)]).toEqual([0, 1, 2]);
  await expect.poll(() => ids(page, '[data-nf-subs] [data-nf-sub]', 'data-nf-sub')).toEqual([S1A, S1C, S1B]);
  await expect(page.locator('[data-nf-sub="' + S1C + '"] [data-grip]')).toBeFocused(); // drawn again, the same dots in the hand
  await upAndSaved(page);
  await expect.poll(() => [sortOf(S1C), sortOf(S1A), sortOf(S1B)]).toEqual([0, 1, 2]);
  await expect.poll(() => ids(page, '[data-nf-subs] [data-nf-sub]', 'data-nf-sub')).toEqual([S1C, S1A, S1B]);
  await expect(page.locator('[data-nf-sub="' + S1C + '"] [data-grip]')).toBeFocused();
  // the first one: ↑ moves nothing — «الكل» stays first
  const writes = mock.notif.sections.map((s) => s.sort).join(',');
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(300);
  expect(mock.notif.sections.map((s) => s.sort).join(',')).toBe(writes);
  await expect(page.locator('[data-nf-subs] .nf-row').first()).toHaveAttribute('data-nf-all', '');
  await expect(page.locator('[data-nf-preview] .nf-pv-t')).toHaveText(['الكل', 'مرتجعات', 'غير مؤكدة', 'متابعة']);
  // the header's bell: «خدمة العملاء» and its tabs in the new order
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif');
  await bell.locator('.ntf-nav-item', { has: page.locator('.lbl', { hasText: /^خدمة العملاء$/ }) }).click();
  await expect(bell.locator('.tab')).toHaveText([/^الكل/, /^مرتجعات/, /^غير مؤكدة/, /^متابعة/]);
  done();
});

test('a phone (390): the two tabs, then the main sections, their sub-sections and the bell one under the other — nothing off the screen, the six dots a thumb\'s size', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, locale: 'ar-EG', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await open(page);
  await toFace(page);
  const box = await page.evaluate(() => {
    const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), r: Math.round(b.right), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
    const cols = [...document.querySelectorAll('[data-nf-face] .nf-col')].map((c) => { const b = c.getBoundingClientRect(); return { x: Math.round(b.left), r: Math.round(b.right), y: Math.round(b.top) }; });
    return { vw: window.innerWidth, sw: document.documentElement.scrollWidth, cols, grip: r('[data-nf-main] [data-grip]'), pick: r('[data-nf-pick]'), tabs: r('[data-nf-views]') };
  });
  expect(box.sw).toBeLessThanOrEqual(box.vw); // no sideways scroll
  expect(box.cols).toHaveLength(3);
  for (const c of box.cols) { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.r).toBeLessThanOrEqual(box.vw); }
  expect(box.cols[1].y).toBeGreaterThan(box.cols[0].y); expect(box.cols[2].y).toBeGreaterThan(box.cols[1].y); // stacked, in order
  expect(box.grip.h).toBeGreaterThanOrEqual(44); expect(box.grip.w).toBeGreaterThanOrEqual(44);
  expect(box.pick.h).toBeGreaterThanOrEqual(44);
  expect(box.tabs.r).toBeLessThanOrEqual(box.vw);
  await ctx.close();
  done();
});
