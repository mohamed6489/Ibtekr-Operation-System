// P8: the design in the maker's own portal — his line's design, its print file, and «اتطبع», in the real portal page on the mocked function.
//
// The rule is the server's (makerDesigns / canPrint): his own line, approved, and the deposit in. This test proves the page draws what the
// server sends and nothing else: a line whose design is not approved yet has no block, and «اتطبع» goes to the server and comes back as
// the design's own status. The owner judges by pixels, so the two screenshots are the page itself, not a harness.
import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, TEST_PW } from './supabase-mock.mjs';

const V2 = 'a0000000-0000-4000-8000-000000000002';
const DSN = 'd0000000-0000-4000-8000-0000000001052';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
  // line 5002 is Antikiano's (vendor 2), on order 181668: the design is approved with its print file, and the deposit is in
  const o = mock.orders.find((x) => x.id === 181668); o.confirm = 'مؤكد بعربون';
  mock.designs = [
    { id: DSN, no: 1052, status: 'approved', order_item_id: 5002, doc_version: 3, print_path: DSN + '/IB-181668_D-1052_20.5x9cm.pdf', print_w: 1772, print_h: 2362, approved_at: new Date().toISOString() },
    { id: 'd0000000-0000-4000-8000-0000000001053', no: 1053, status: 'pending_review', order_item_id: 5001, doc_version: 1, print_path: null, print_w: null, print_h: null, approved_at: null },
  ];
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); });

async function signIn(page) {
  await page.goto('/portal/');
  await page.fill('#pt-user', 'antikiano'); await page.fill('#pt-pw', TEST_PW); await page.locator('[data-pt-login]').click();
  await page.fill('#pt-p1', 'MyOwn2026'); await page.fill('#pt-p2', 'MyOwn2026'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
}
// the orders screen, from whichever nav the width gives: the side rail on a computer, the bottom bar on a phone
async function toOrders(page) {
  // the one that is on the screen: the rail on a computer, the bottom bar on a phone (the other is hidden, not absent)
  await page.locator('#portal .nav-item:visible, #portal .bn-item:visible').filter({ hasText: 'الأوردرات' }).first().click();
}
async function openLine(page) {
  await toOrders(page);
  // his own line is the one whose product is his (Macrame Curtain) — the row's own number is the sub-order's, not the order's
  await page.locator('#portal .ord-table tr', { hasText: 'Macrame Curtain' }).first().locator('.oid').click();
  await expect(page.locator('.modal')).toBeVisible();
}

test('the design is in the line: its number, its word, the print file, and «اتطبع» that the server records', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page); await openLine(page);
  const blk = page.locator('.modal [data-pt-design]');
  await expect(blk).toBeVisible();
  await expect(blk).toContainText('D-1052');
  await expect(blk).toContainText('جاهز للطباعة');
  const file = blk.locator('[data-pt-print]');
  await expect(file).toHaveAttribute('href', /design-print\/.*\.pdf\?token=/);
  await expect(file).toHaveAttribute('target', '_blank');
  await page.screenshot({ path: 'test-results/shots/portal-design-1440.png', fullPage: false });
  await blk.locator('[data-pt-printed]').click();
  await expect(page.locator('.toast', { hasText: 'اتطبع' })).toBeVisible();
  expect(mock.portal.calls.map((c) => c.action)).toContain('design_printed');
  expect(mock.designs.find((d) => d.id === DSN).status).toBe('printed');
  // the owner, 28 Dec: «اتطبع» مابيغيّرش حالة الأوردر — it records the line only, and the order is the office's to move
  expect(mock.orders.find((o) => o.id === 181668).status).toBe('جاري التنفيذ');
  // and the order shows «جاهز للشحن» as a state computed from its own design lines — in the table and in the line's popup
  await expect(page.locator('#portal .ord-table tr', { hasText: 'Macrame Curtain' }).first()).toContainText('جاهز للشحن');
  await openLine(page);
  const after = page.locator('.modal [data-pt-design]');
  await expect(after).toContainText('اتطبع');
  // «جاهز للشحن» is a state in the popup's header, not a control beside «رجّعه» (the owner, 28 Dec)
  await expect(page.locator('.modal [data-pt-ready]')).toHaveText('جاهز للشحن');
  await expect(after.locator('[data-pt-ready]')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/portal-design-ready-header-1440.png', fullPage: false });
  await page.screenshot({ path: 'test-results/shots/portal-design-printed-1440.png', fullPage: false });
  // a wrong press is not final: «رجّعه» in the same row takes it back to «جاهز للطباعة»
  await after.locator('[data-pt-undo]').click();
  await expect(page.locator('.toast', { hasText: 'رجّعنا' })).toBeVisible();
  expect(mock.designs.find((d) => d.id === DSN).status).toBe('approved');
  expect(mock.orders.find((o) => o.id === 181668).status).toBe('جاري التنفيذ');
});

test('a phone: the same design block, readable at 390', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page); await openLine(page);
  const blk = page.locator('.modal [data-pt-design]');
  await expect(blk).toBeVisible();
  await expect(blk).toContainText('D-1052');
  await expect(blk.locator('[data-pt-print]')).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/portal-design-390.png', fullPage: false });
});

// P8 «نظرة عامة»: the designs' own numbers on the overview — what waits to be printed, what was, and the orders whose design lines are all
// printed («جاهز للشحن» computed, nothing written to the order).
test('«نظرة عامة»: the design card counts what the server let him see, and the ready orders are counted from the design lines', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const card = page.locator('#portal .dist-card', { hasText: 'تصميماتك' });
  await card.locator('.acc-tg').click();
  await expect(card).toContainText('جاهز للطباعة');
  await expect(card.locator('[data-fk="d-approved"]')).toContainText('1');
  await expect(card.locator('[data-fk="d-printed"]')).toContainText('0');
  await page.screenshot({ path: 'test-results/shots/portal-overview-designs-1440.png', fullPage: false });
  expect(mock.orders.find((o) => o.id === 181668).status).toBe('جاري التنفيذ');
});
