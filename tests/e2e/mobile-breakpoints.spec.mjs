import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The owner 13 Nov («راجع ال ui بتاع الموبايل و صلح الاخطاء … و اتاكد من ال breakpoints كلها سليمة في كل حاجة حتي ال popups»):
// docs/superpowers/plans/2026-11-13-mobile-review.md. Every page and its tabs at a phone, a tablet and the tablet-landscape edge (1024) — no
// page scrolls sideways; the pinned tabs are one row on a phone with the selected tab in view; a table card's head keeps «فلتر» whole and
// its controls inside the card; a wide popup and the order details popup stay inside the screen. Mock only.
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function signIn(page, size) {
  await page.setViewportSize(size);
  await page.goto('/');
  await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const go = async (page, hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(500); };
// the page's scroller is <body> on a desktop (page-scroll.js — the scroll bar on the left), the window below 1024: both are measured
const sideways = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth - innerWidth, document.body.scrollWidth - document.body.clientWidth));
// the visible pinned tab strip of the page that is open
const tabLabels = (page) => page.evaluate(() => { const l = Array.from(document.querySelectorAll('.content > .tabs')).find((x) => x.offsetParent !== null); return l ? Array.from(l.querySelectorAll('[role=tab]')).map((t) => t.textContent.trim()) : []; });
const clickTab = (page, label) => page.evaluate((t) => { const l = Array.from(document.querySelectorAll('.content > .tabs')).find((x) => x.offsetParent !== null); const b = l && Array.from(l.querySelectorAll('[role=tab]')).find((x) => x.textContent.trim() === t); if (b) b.click(); }, label);
// owner batch 2 (decision 35): the settings sections and the «ملفي» tab that batch changed are in the sweep too
const PAGES = ['dashboard', 'orders', 'makers', 'expenses', 'inventory', 'products', 'cs', 'autoreply', 'tickets', 'reports', 'marketing', 'hr', 'profile', 'settings-team', 'settings-data', 'settings-quick',
  'settings-makers', 'settings-payments', 'settings-hr', 'settings-security', 'settings-activity', 'settings-ai', 'settings-integrations', 'settings-lists', 'profile-requests'];

for (const [label, size] of [['phone 360', { width: 360, height: 740 }], ['tablet 768', { width: 768, height: 1024 }], ['tablet landscape 1024', { width: 1024, height: 768 }]]) {
  test('no page scrolls sideways — every page and tab (' + label + ')', async ({ page }) => {
    test.setTimeout(180000);
    await signIn(page, size);
    const bad = [];
    for (const pg of PAGES) {
      await go(page, pg);
      const tabs = await tabLabels(page);
      for (const t of tabs.length ? tabs : ['']) {
        if (t) { await clickTab(page, t); await page.waitForTimeout(250); }
        const s = await sideways(page); if (s > 1) bad.push(pg + ' › ' + t + ' +' + s + 'px');
      }
    }
    expect(bad).toEqual([]);
  });
}

test('phone: the pinned tabs are one row and the selected tab is in view; a table head keeps «فلتر» whole inside the card', async ({ page }) => {
  await signIn(page, { width: 360, height: 740 });
  await go(page, 'hr');
  const tabs = await tabLabels(page); expect(tabs.length).toBeGreaterThan(4);
  await clickTab(page, tabs[tabs.length - 1]); await page.waitForTimeout(300);
  const strip = await page.evaluate(() => { const l = Array.from(document.querySelectorAll('.content > .tabs')).find((x) => x.offsetParent !== null); const a = l.querySelector('[aria-selected="true"]'); const lr = l.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { h: lr.height, inView: ar.left >= lr.left - 1 && ar.right <= lr.right + 1, pinned: getComputedStyle(l).position }; });
  expect(strip.h).toBeLessThan(64); // one row (it wrapped into two or three before)
  expect(strip.inView).toBe(true);
  expect(strip.pinned).toBe('sticky');
  // a table card's head: search · filter · sort · columns («سجل المخزون»; the settings tables have no tools since the owner 14 Nov)
  await go(page, 'inventory'); await clickTab(page, 'سجل المخزون'); await page.waitForTimeout(300);
  const head = await page.evaluate(() => { const acts = Array.from(document.querySelectorAll('.sec-h .acts:has(.select)')).find((x) => x.offsetParent); const card = acts.closest('.card'); const cr = card.getBoundingClientRect(); const fm = acts.querySelector('[data-fm-btn]');
    return { fmWhole: fm.scrollWidth <= fm.clientWidth + 1, inside: Array.from(acts.children).every((c) => { const r = c.getBoundingClientRect(); return r.left >= cr.left - 1 && r.right <= cr.right + 1; }) }; });
  expect(head).toEqual({ fmWhole: true, inside: true });
});

test('a wide popup stays inside a tablet screen; the order details drawer on a phone keeps its head and its fields don\'t overlap', async ({ page }) => {
  await signIn(page, { width: 768, height: 1024 });
  // the kit's widest popup (.modal.xl, 960px) on a 768px screen
  await page.evaluate(() => { const U = window.IBUI; const m = U.Modal({ title: 'بوب أب عريض', body: [U.h('p', null, 'نص')], footer: [U.Button({ label: 'إغلاق' })] }); const d = document.querySelector('.modal[role=dialog]:last-of-type'); if (d) d.classList.add('xl'); return !!m; });
  const box = await page.locator('.modal.xl[role=dialog]').last().boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(768);
  await page.keyboard.press('Escape');
  // the order details popup (the orders' own, in its shadow root) at 360
  await page.setViewportSize({ width: 360, height: 740 });
  await go(page, 'orders');
  await page.waitForFunction(() => window.OrdersApp && window.OrdersApp.query({}, 1).rows.length > 0);
  await page.evaluate(() => { const A = window.OrdersApp; const o = A.query({}, 50).rows.find((r) => (r.subs || []).length > 1) || A.query({}, 1).rows[0]; A.details(o.id, 'subs'); });
  await expect(page.locator('#orders #cdlg')).toBeVisible();
  const d = await page.evaluate(() => { const root = document.querySelector('#orders').shadowRoot; const dl = root.querySelector('#cdlg'); const head = dl.querySelector('.dch');
    const fields = Array.from(dl.querySelectorAll('.ost .g2')).slice(0, 1).flatMap((r) => Array.from(r.children).map((f) => f.getBoundingClientRect()));
    const overlap = fields.some((a, i) => fields.some((b, j) => i < j && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
    return { headH: head.getBoundingClientRect().height, overlap }; });
  expect(d.headH).toBeGreaterThanOrEqual(40); // the head never shrinks to a sliver under the body
  expect(d.overlap).toBe(false);
});

test('owner batch 2 (decision 35): its popups stay inside a phone screen — the deposit rule, the statement preview, a custom work time', async ({ page }) => {
  await signIn(page, { width: 360, height: 740 });
  const inside = () => page.evaluate(() => { const m = Array.from(document.querySelectorAll('.modal[role=dialog]')).pop(); if (!m) return 'no popup'; const r = m.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && document.documentElement.scrollWidth - innerWidth <= 1 ? 'ok' : 'out ' + Math.round(r.left) + '–' + Math.round(r.right); });
  await go(page, 'settings-makers'); await page.locator('[data-dep-add]').click(); expect(await inside()).toBe('ok'); await page.keyboard.press('Escape');
  await go(page, 'settings-payments'); await page.locator('[data-stmt-preview]').click(); expect(await inside()).toBe('ok'); await page.keyboard.press('Escape');
  await go(page, 'settings-hr'); await page.locator('[data-hs-sched-add]').click(); expect(await inside()).toBe('ok');
  expect(await page.evaluate(() => { const m = Array.from(document.querySelectorAll('.modal[role=dialog]')).pop(); const c = m && m.querySelector('[data-hs-s-days] .chips'); return c ? c.scrollWidth <= c.clientWidth + 1 : false; })).toBe(true); // the day chips wrap
});

// Safwat's own review of 27 Dec at 390 and 375 (docs/superpowers/plans/2027-01-02-look.md decision 5)
for (const width of [390, 375]) test('the review of 27 Dec at ' + width + ': the save dialog is inside the screen, the dashboard\'s period has a line of its own, the accounts\' money tiles are two in a row', async ({ page }) => {
  await signIn(page, { width, height: 844 });
  await go(page, 'orders'); await page.evaluate(() => window.OrdersApp.peek('181668'));
  const words = page.locator('#orders textarea[data-ce]').first(); await words.fill('مش هتتحفظ'); await words.press('Escape');
  const dlg = page.locator('#orders #udlg'); await expect(dlg).toContainText('فيه بيانات محتاجة تتحفظ');
  const box = await dlg.boundingBox(); expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
  await dlg.locator('[data-ud]').click(); await expect(dlg).toHaveCount(0);
  await go(page, 'dashboard');
  const head = await page.evaluate(() => { const a = [...document.querySelectorAll('.dash-head .actions')].find((e) => e.getClientRects().length); const r = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top) }; };
    return { period: r(a.querySelector('.date-field')), rest: [...a.children].filter((e) => !e.matches('.dash-period')).map(r), slides: a.scrollWidth > a.clientWidth + 1 }; });
  expect(head.slides).toBe(false); expect(head.period.r - head.period.l).toBeGreaterThan(width - 48); expect(head.rest.every((x) => x.t > head.period.t && x.l >= 0 && x.r <= width)).toBe(true);
  await go(page, 'acc-overview');
  const tiles = await page.evaluate(() => [...document.querySelectorAll('.acc-ov-tile')].filter((e) => e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); const k = e.querySelector('.kpi').getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), k: Math.round(k.bottom) }; }));
  expect(tiles.length).toBeGreaterThan(3); expect(tiles.every((x) => x.l >= 0 && x.r <= width)).toBe(true);
  const rows = [...new Set(tiles.map((x) => x.t))].map((t) => tiles.filter((x) => x.t === t)); expect(rows.slice(0, -1).every((r) => r.length === 2 && r[0].k === r[1].k)).toBe(true); // two in a row, their cards end together
});
