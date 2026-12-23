import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
// Safwat's requests of 1 Dec — phase 1 (docs/superpowers/plans/2026-12-01-dec1-requests.md): the look and the names on the whole system.
//   1.1 [#8]  every card of a side drawer: a green head band with the title in cream, the head's action the light button, a shadow always
//   1.2 [#17, #19] «تخصيص اللوحة» is «تخصيص التقارير»
//   1.3 [#4]  «تقييم العميل»: جيد / متوسط / غير جيد shown, the saved values as they were
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS_ID = '00000000-0000-4000-8000-000000000002'; const V1 = 'a0000000-0000-4000-8000-000000000001';
const at = (h) => new Date(Date.now() - h * 3600000).toISOString();
const SEED = {
  tickets: [
    { id: 1, type: 'customer', title: 'العميلة مستنية الأوردر', description: 'اتصلت مرتين', priority: 'high', assignee_role: 'الحسابات', order_number: '181668', order_id: 181668, customer: 'سلوى زيتوني', reason: 'تأخير في التسليم',
      created_by: OPS_ID, created_by_name: 'سارة أحمد', created_by_role: 'اللوجستيك والشحن', created_at: at(30), last_update: at(29) },
    { id: 3, type: 'vendor', title: 'المبتكر مابيردش', description: 'بقاله 3 أيام', priority: 'low', assignee_role: 'متابعة المبتكرين', vendor_id: V1, vendor: 'Art Craft', reason: 'مش بيرد', created_at: at(48), last_update: at(5) }],
  ticketEvents: [{ ticket_id: 1, kind: 'event', at: at(30), actor: OPS_ID, actor_name: 'سارة أحمد', actor_role: 'اللوجستيك والشحن', text: 'سارة أحمد أنشأ الطلب وعيّنه لدور «الحسابات»' }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, SEED);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});
async function signIn(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const go = async (page, hash) => { await page.evaluate((x) => { location.hash = x; }, hash); };
const GREEN = 'rgb(0, 86, 66)'; const CREAM = 'rgb(255, 247, 239)'; const BEIGE = 'rgb(245, 237, 220)'; const DARK = 'rgb(46, 42, 27)';
const SIZES = [['desktop', 1440, 900], ['phone', 390, 844]];
// every card under `scope`: the kit's drawer card — the head band flush with the card's top and sides, green, the title cream, the head's
// buttons the light button (never green), the card lifted by the shadow; nothing wider than its drawer
async function cardsLook(scope) {
  return scope.evaluate((root) => [...root.querySelectorAll('.vsection')].filter((el) => el.offsetParent !== null).map((el) => {
    const cs = getComputedStyle(el); const hd = el.querySelector(':scope > .head'); const h3 = hd && hd.querySelector('h3'); const r = el.getBoundingClientRect(); const hr = hd ? hd.getBoundingClientRect() : r;
    const btns = hd ? [...hd.querySelectorAll('.btn, .btn-text')].map((b) => { const c = getComputedStyle(b); return c.backgroundColor + ' / ' + c.color; }) : [];
    const box = root.getBoundingClientRect();
    return { title: h3 ? h3.textContent.trim() : '', card: el.classList.contains('dcard'), shadow: cs.boxShadow !== 'none', head: hd ? getComputedStyle(hd).backgroundColor : '', color: h3 ? getComputedStyle(h3).color : '',
      flush: !!hd && Math.abs(hr.left - r.left) <= 1.5 && Math.abs(hr.right - r.right) <= 1.5 && Math.abs(hr.top - r.top) <= 1.5, inside: r.left >= box.left - 1 && r.right <= box.right + 1, btns };
  }));
}
function expectCards(cards, min = 1) {
  expect(cards.length).toBeGreaterThanOrEqual(min);
  for (const c of cards) {
    expect(c, c.title).toMatchObject({ card: true, shadow: true, head: GREEN, color: CREAM, flush: true, inside: true });
    for (const b of c.btns) expect(b, c.title + ' — the head\'s button').toBe(BEIGE + ' / ' + DARK);
  }
}

for (const [name, w, hgt] of SIZES) {
  test('1.1 — the maker\'s file (' + name + '): every card of every tab is the drawer card — green head, cream title, light «تعديل», shadow', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await signIn(page);
    await go(page, 'makers');
    await expect.poll(() => page.evaluate(() => (window.IBVendors.store.all() || []).length)).toBeGreaterThan(0);
    const id = await page.evaluate(() => window.IBVendors.store.all()[0].id);
    await go(page, 'makers/' + id);
    const d = page.locator('.drawer[aria-label^="ملف المبتكر"]'); await expect(d).toBeVisible();
    const first = await cardsLook(d); expectCards(first, 3);
    expect(first.map((c) => c.title)).toEqual(expect.arrayContaining(['الهوية', 'التواصل']));
    expect(first.find((c) => c.title === 'الهوية').btns).toEqual([BEIGE + ' / ' + DARK]); // «تعديل»: the light button on green
    for (const tab of ['المنتجات', 'الأوردرات', 'الحسابات', 'مفقودات']) {
      await d.getByRole('tab', { name: tab }).click();
      await expect.poll(async () => (await cardsLook(d)).length).toBeGreaterThan(0);
      expectCards(await cardsLook(d));
    }
    await expect(d.locator('[data-lost-tab] .vsection > .head h3')).toHaveText('مفقودات');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });

  test('1.1 — the customer\'s file (' + name + '): the drawer\'s cards, every tab', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await signIn(page);
    await go(page, 'cs-customers');
    await expect(page.locator('#pg-cs')).toBeVisible();
    await page.evaluate(() => { const S = window.IBCS.data; const cu = S.customers.find((c) => c.orders > 0) || S.customers[0]; window.IBPages.all().cs.api.peekCustomer(cu.id); });
    const d = page.locator('.drawer[aria-label^="ملف العميل"]'); await expect(d).toBeVisible();
    const cards = await cardsLook(d); expectCards(cards, 5);
    expect(cards.map((c) => c.title)).toEqual(expect.arrayContaining(['أرقام الشراء', 'التقييم', 'تقييم الفريق للعميل', 'بيانات التواصل والعناوين']));
    expect(cards.find((c) => c.title === 'بيانات التواصل والعناوين').btns).toEqual([BEIGE + ' / ' + DARK]);
    for (const tab of [/الأوردرات/, /المحادثات/, 'السجل']) { await d.getByRole('tab', { name: tab }).click(); expectCards(await cardsLook(d)); }
  });

  test('1.1 — a member\'s data (' + name + '): the HR drawer\'s cards', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await signIn(page);
    await go(page, 'hr');
    await page.locator('#pg-hr [role=tab]', { hasText: 'الفريق والحضور' }).click();
    await page.evaluate(() => { const a = document.querySelector('#pg-hr [data-member-link="M02"]'); a.scrollIntoView({ block: 'center' }); a.click(); });
    const d = page.locator('.drawer[data-member-drawer="M02"]'); await expect(d).toBeVisible();
    const cards = await cardsLook(d); expectCards(cards, 4);
    expect(cards.map((c) => c.title)).toEqual(expect.arrayContaining(['البيانات الأساسية', 'التواصل', 'النهارده']));
  });

  test('1.1 — a request (' + name + '): its context card is the drawer card, «فتح الأوردر» / «فتح المبتكر» the light button', async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await signIn(page);
    await go(page, 'tickets');
    await expect(page.locator('#tickets')).toBeVisible();
    await page.evaluate(() => window.IbtekrApp.openTicket('TKT-0001'));
    const d = page.locator('.drawer[aria-label^="الطلب"]'); await expect(d).toBeVisible();
    const ctx = d.locator('.vsection.tk-ctx'); await expect(ctx).toHaveCount(1);
    await expect(ctx.locator('.head h3')).toContainText('الأوردر 181668');
    await expect(ctx.locator('.head .links button', { hasText: 'فتح الأوردر' })).toBeVisible();
    const cards = await cardsLook(d); expectCards(cards, 1);
    expect(cards[0].btns.length).toBeGreaterThanOrEqual(1);
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.IbtekrApp.openTicket('TKT-0003'));
    await expect(d.locator('.vsection.tk-ctx .head h3')).toContainText('المبتكر Art Craft');
    expectCards(await cardsLook(d), 1);
  });
}

test('1.1 — the customer\'s file beside the chat: the same card (a green head with the gold icon, the light action)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await go(page, 'cs-inbox');
  const panel = page.locator('#pg-cs .cs-panel'); await expect(panel).toBeVisible();
  await expect(panel.locator('[data-pn-card="أرقام الشراء"]')).toBeVisible();
  const cards = await cardsLook(panel); expectCards(cards, 3);
  expect(await panel.locator('[data-pn-card="أرقام الشراء"] > .head h3 svg').evaluate((el) => getComputedStyle(el).color)).toBe('rgb(230, 186, 101)');
  expect(cards.find((c) => c.title === 'بيانات التواصل').btns).toEqual([BEIGE + ' / ' + DARK]);
});

test('1.2 — «تخصيص التقارير»: the button on a page, the popup\'s title and the saved toast; nothing says «تخصيص اللوحة»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  // the dashboard's own button
  await expect(page.getByRole('button', { name: 'تخصيص التقارير', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'تخصيص التقارير', exact: true }).click();
  const dm = page.locator('.modal[role=dialog]'); await expect(dm.locator('h2, h3').first()).toHaveText('تخصيص التقارير');
  await dm.getByRole('button', { name: 'إلغاء' }).click();
  // a page's panel button
  await page.locator('.sidebar .nav-item[data-page="accounts"]').click();
  const btn = page.locator('#main [data-pn-custom^="accounts:"]'); await expect(btn).toHaveText('تخصيص التقارير');
  await btn.click();
  const m = page.locator('.modal[role=dialog]'); await expect(m).toContainText('تخصيص التقارير — الحسابات — نظرة عامة');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تخصيص التقارير' })).toBeVisible();
  // the reports page: one button a tab (phase 4.6 — the cards' own second button is gone, a tab with number cards of its own too)
  await page.locator('.sidebar .nav-item[data-page="reports"]').click();
  await expect(page.locator('[data-rp-custom]:visible')).toHaveText('تخصيص التقارير');
  await page.locator('[role=tab]:visible', { hasText: 'تقارير الطلبات' }).click();
  await expect(page.locator('#reports [data-pn-custom]:visible')).toHaveCount(1); await expect(page.locator('#reports [data-pn-custom]:visible')).toHaveText('تخصيص التقارير');
  await expect(page.locator('[data-kpi-custom]')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.innerText.includes('تخصيص اللوحة'))).toBe(false);
});

test('1.3 — «تقييم العميل»: the column, the picker (جيد / متوسط / غير جيد), the saved value kept, the filter and its chip, the drawer\'s «التقييم» card, the lists page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await go(page, 'cs-customers');
  const P = page.locator('#pg-cs'); await expect(P).toBeVisible();
  const table = P.locator('.card', { hasText: 'عملاء إبتكر' }).locator('table').first();
  await expect(table.locator('thead th', { hasText: 'تقييم العميل' })).toHaveCount(1);
  const name = 'سلوى زيتوني'; const row = table.locator('tbody tr', { hasText: name });
  // the picker: the shown names; choosing «غير جيد» saves the value the table keeps («متضايق»)
  const pick = row.locator('[data-mood-pick]'); await expect(pick).toHaveAttribute('aria-label', /^تقييم العميل: /);
  await pick.click();
  const opts = page.locator('.menu [role=option]'); await expect(opts).toHaveText(['جيد', 'متوسط', 'غير جيد']);
  await opts.filter({ hasText: 'غير جيد' }).click();
  await expect(page.locator('.toast', { hasText: 'تقييم ' + name + ' بقى «غير جيد»' })).toBeVisible();
  await expect.poll(() => mock.cs.customers.find((c) => c.name === name).mood).toBe('متضايق');
  await expect(table.locator('tbody tr', { hasText: name }).locator('[data-mood-pick]')).toContainText('غير جيد');
  // the filter: the group is the column's name, its choices the shown names, the chip says «تقييم العميل: غير جيد»
  await P.locator('[data-fm-btn="cust"]').click();
  const fm = page.locator('[data-fm-menu="cust"]');
  await expect(fm.locator('[data-fm-tab="moods"]')).toContainText('تقييم العميل');
  await fm.locator('[data-fm-tab="moods"]').click();
  await expect(fm.locator('[data-fm^="moods:"] .mp-l')).toHaveText(['جيد', 'متوسط', 'غير جيد']);
  await fm.locator('[data-fm="moods:متضايق"]').click();
  await fm.locator('[data-fm-apply]').dispatchEvent('click');
  await expect(P.locator('.chip, .af-chip', { hasText: 'تقييم العميل: غير جيد' }).first()).toBeVisible();
  await expect(table.locator('tbody tr')).toHaveCount(1);
  // the drawer: «التقييم» — the stars (counted by itself) and «تقييم العميل» (the member's) each in its place; «تقييم الفريق للعميل» apart
  await page.evaluate((n) => { const cu = window.IBCS.data.customers.find((c) => c.name === n); window.IBPages.all().cs.api.peekCustomer(cu.id); }, name);
  const d = page.locator('.drawer[aria-label^="ملف العميل"]'); await expect(d).toBeVisible();
  const card = d.locator('.vsection').filter({ has: page.locator('.head h3', { hasText: /^التقييم$/ }) });
  await expect(card).toHaveCount(1);
  await expect(card.locator('[data-profile-stars] .t-label')).toHaveText('التقييم (النجوم — بيتحسب لوحده)');
  await expect(card.locator('[data-profile-mood] .t-label')).toHaveText('تقييم العميل');
  await expect(card.locator('[data-profile-mood] p')).toHaveText('الموظف بيحددها من تعامله مع العميل: جيد / متوسط / غير جيد.');
  await expect(card.locator('[data-profile-mood] [data-mood-pick]')).toContainText('غير جيد');
  await expect(d.locator('.vsection > .head h3', { hasText: 'تقييم الفريق للعميل' })).toHaveCount(1);
  await expect(d).not.toContainText('حالة العميل'); await expect(d).not.toContainText('متضايق');
  await page.keyboard.press('Escape');
  // the inbox: the priority sort's name
  await go(page, 'cs-inbox');
  await P.locator('.cs-filt button[aria-label="الترتيب"]').click();
  await expect(page.locator('.menu [role=option]', { hasText: 'الأولوية (VIP + تقييم غير جيد أولاً)' })).toBeVisible();
  await page.keyboard.press('Escape');
  // «القوائم والحالات»: the list is «تقييم العميل», its values shown by the new names (the value itself is what the row carries)
  await go(page, 'settings-lists');
  const nav = page.locator('.lst-nav'); await expect(nav.locator('[data-list-group="cs"] [data-list-tab]').first()).toContainText('تقييم العميل');
  await nav.locator('[data-list-group="cs"] [data-list-tab]').first().click();
  await expect(page.locator('[data-fixed-label="mood:سعيد"]')).toHaveText('جيد');
  await expect(page.locator('[data-fixed-label="mood:متوسط"]')).toHaveText('متوسط');
  await expect(page.locator('[data-fixed-label="mood:متضايق"]')).toHaveText('غير جيد');
  expect(await page.evaluate(() => ['سعيد', 'متوسط', 'متضايق'].map((v) => window.IBSettings.statusLabel('mood', v)))).toEqual(['جيد', 'متوسط', 'غير جيد']);
});
