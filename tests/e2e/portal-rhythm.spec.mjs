import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, TEST_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';
import { auditScreen } from './ui-audit.mjs';

// The system's layout rules (ui-audit.mjs — Safwat 23 Dec: «ال مسافات و ال align», and his tables' rule of 24 Dec) on the maker portal: ui-rhythm.spec.mjs walks the
// system's pages, the portal is a page of its own (portal/). And three of the portal's (docs/superpowers/plans/2026-12-23-maker-portal-v2.md
// decision 14), found by looking at it from 1440 to 390:
//   one edge — the sticky bar of a card (search · chips · lists) starts where the card's title starts: it touched the card's edge on a
//   computer, and a tablet cut the first letter of «الأقسام»;
//   the page scrolls — never a list in a box of its own: the system's .ord-table (the order reports' popup) limited the orders to 560px;
//   a value he doesn't have is «—», and a list with nothing in it says so.
const V2 = 'a0000000-0000-4000-8000-000000000002'; // Antikiano: no most-pieces limit, no withdrawal yet
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { dokanBalances: [{ vendor_id: V2, woo_vendor_id: 2377, balance: 2000, earning: 2000, sales: 3000, orders: 1, synced_at: '2026-11-08T10:00:00Z' }] });
  mock.portal.mp = { 9002: 1000 };
  // today's own: his accounts open on the half month that runs now, and on its first day (the 1st, the 16th) yesterday is the one before
  mock.portal.statement = [{ type: 'opening_balance', balance: 0 }, { type: 'dokan_orders', date: cairoDay(0), debit: 2000, credit: 0, ref: 777, order: '181668' }];
  // lists longer than the screen: his order line in every status he sees, and more products
  const line = mock.orderItems.find((x) => x.id === 5002);
  ['مؤكد', 'قيد التنفيذ', 'جاهز للشحن', 'جاهز للشحن من المبتكر للعميل', 'ملغي', 'مؤكد', 'قيد التنفيذ', 'مؤكد', 'مؤكد'].forEach((status, i) => mock.orderItems.push({ ...line, id: 5900 + i, status }));
  const prod = mock.products.find((x) => x.id === 9002);
  for (let i = 0; i < 9; i += 1) mock.products.push({ ...prod, id: 9900 + i, sku: 'IBTRHYTHM' + i, name: 'Macrame Curtain ' + i });
  ['pending', 'done', 'rejected'].forEach((status, i) => mock.portal.requests.push({ id: 700 + i, vendor_id: V2, kind: 'other', details: { title: 'طلب ' + i, text: 'تغيير صور منتج' }, summary: 'طلب ' + i, status, reply: null, created_at: new Date().toISOString(), decided_at: null }));
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page) {
  await page.goto('/portal/');
  await page.fill('#pt-user', 'antikiano'); await page.fill('#pt-pw', TEST_PW); await page.locator('[data-pt-login]').click();
  await page.fill('#pt-p1', 'MyOwn2026'); await page.fill('#pt-p2', 'MyOwn2026'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
}
// the side menu's own item (a phone shows the bottom bar instead: the same go())
const nav = async (page, label) => {
  await page.evaluate((l) => [...document.querySelectorAll('#portal .side-nav .nav-item')].find((b) => b.textContent.includes(l)).click(), label);
  await expect(page.locator('#portal .side-nav .nav-item[aria-current="page"]')).toContainText(label);
};
// px from the page's own edge to where each thing starts (right to left): the card's title, and what its sticky bar holds
const starts = (page) => page.evaluate(() => {
  const main = document.querySelector('#portal main.content'); const edge = main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight);
  const at = (sel, text) => { const e = [...main.querySelectorAll(sel)].find((x) => x.getClientRects().length); if (!e) return null; let r = e.getBoundingClientRect(); if (text) { const g = document.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); } return Math.round(edge - r.right); };
  const bar = ':is(.ord-tools,.prd-tools,.rh-tools)';
  return { title: at('.table-card h2', true), field: at(bar + ' .search-field'), chip: at(bar + ' .chip, .lf-car .chip'), tile: at(bar + ' .cat-tile'), list: at(bar + ' .select'),
    // a list that scrolls by itself inside the page
    inner: [...main.querySelectorAll('.table-card, .table-card *')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 60).map((e) => e.className) };
});

const SIZES = [{ name: 'desktop 1440', viewport: { width: 1440, height: 900 } }, { name: 'laptop 1280 (its tables are cards)', viewport: { width: 1280, height: 800 } }, { name: 'tablet 820', viewport: { width: 820, height: 1180 }, touch: true }, { name: 'phone 390', viewport: { width: 390, height: 844 }, touch: true }];
for (const S of SIZES) {
  test.describe(S.name, () => {
    test.use({ viewport: S.viewport, hasTouch: !!S.touch, isMobile: !!S.touch });
    test('the layout rules hold on every screen of the maker portal, each card has one edge, and the page is what scrolls', async ({ page }) => {
      test.setTimeout(90000);
      await signIn(page);
      const found = []; const take = async (at) => (await auditScreen(page)).forEach((f) => found.push(f.rule + ' · ' + at + ' · ' + f.where + ' — ' + f.what));
      await take('نظرة عامة');
      for (const label of ['الأوردرات', 'المنتجات', 'الحسابات', 'الطلبات']) {
        await nav(page, label);
        await expect(page.locator('#portal .table-card tbody tr').first()).toBeVisible();
        const p = await starts(page);
        for (const k of ['field', 'chip', 'tile', 'list']) if (p[k] != null && Math.abs(p[k] - p.title) > 1) found.push('one edge · ' + label + ' — the ' + k + ' starts at ' + p[k] + 'px, the title at ' + p.title + 'px');
        if (p.inner.length) found.push('the page scrolls · ' + label + ' — a list scrolls by itself: ' + p.inner.join(' | '));
        await take(label);
      }
      await nav(page, 'بيانات');
      for (const t of await page.locator('#portal .pf-nav [role=tab]').allTextContents()) {
        await page.locator('#portal .pf-nav [role=tab]', { hasText: t }).click(); await take('بيانات المبتكر › ' + t);
      }
      expect(found, found.join('\n')).toEqual([]);
    });
  });
}

test.describe('on the computer', () => {
  test.use({ viewport: { width: 1440, height: 800 } });
  test('a value he does not have is «—» in every place, an empty list says so, and the bar under the header gets its shadow while it sticks', async ({ page }) => {
    await signIn(page);
    await nav(page, 'بيانات');
    await expect(page.locator('#portal .pf-hero')).toContainText(/الحد الأقصى\s*—/); // it was blank: one «—» node, kept only by its last place
    await page.locator('#portal .pf-nav [role=tab]', { hasText: 'التصنيع' }).click();
    await expect(page.locator('#portal [role=tabpanel]:visible')).toContainText(/الحد الأقصى\s*—/);
    await nav(page, 'الحسابات');
    await expect(page.locator('#portal .table-card', { hasText: 'طلبات السحب' })).toContainText('مفيش طلبات سحب');
    await nav(page, 'الأوردرات');
    const bar = page.locator('#portal .ord-tools');
    await expect(bar).not.toHaveClass(/stuck/);
    await page.mouse.move(600, 600); await page.mouse.wheel(0, 300);
    await expect(bar).toHaveClass(/stuck/);
  });
});
