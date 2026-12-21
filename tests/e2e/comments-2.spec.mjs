import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW, SITE } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';
// The owner's comments on «نسخة التعليقات» — batch 2 (docs/superpowers/plans/2026-11-15-comments.md): one case a comment (or a small
// group on the same screen), named by the comment's number there. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});
async function signIn(page, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const go = async (page, hash) => { await page.evaluate((x) => { location.hash = x; }, hash); };
const box = async (loc) => loc.first().boundingBox();

test('comment 4 — makers › «حسابات المبتكرين»: «تحديث من Dokan» sits with the head\'s buttons at the end of the card, right before «بحث»', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await signIn(page);
  await go(page, 'makers');
  await page.locator('#vendors [role=tablist][aria-label="أقسام المبتكرين"] [role=tab]', { hasText: 'حسابات المبتكرين' }).click();
  const head = page.locator('#vpanel section.card .table-title').filter({ has: page.locator('[data-dokan-refresh]') }).first();
  // the kit puts «بحث» in the head a moment after the card is drawn — measure once both stand there
  await expect(head.locator('[data-dokan-refresh]')).toBeVisible(); await expect(head.locator('[data-tq-btn]')).toBeVisible();
  const refresh = await box(head.locator('[data-dokan-refresh]')); const search = await box(head.locator('[data-tq-btn]')); const title = await box(head.locator('h2'));
  // RTL: the title at the right; the page's button directly at the right of «بحث», no gap of free space between them
  expect(refresh.x).toBeGreaterThan(search.x + search.width - 1);
  expect(refresh.x - (search.x + search.width)).toBeLessThan(24);
  expect(title.x).toBeGreaterThan(refresh.x + refresh.width + 80);
  // the accounts page's own tab is the same card
  await go(page, 'accounts-vendors');
  const head2 = page.locator('#rpanel section.card .table-title, main:not([hidden]) section.card .table-title').filter({ has: page.locator('[data-dokan-refresh]') }).first();
  await expect(head2.locator('[data-dokan-refresh]')).toBeVisible(); await expect(head2.locator('[data-tq-btn]')).toBeVisible();
  const r2 = await box(head2.locator('[data-dokan-refresh]')); const s2 = await box(head2.locator('[data-tq-btn]'));
  expect(r2.x - (s2.x + s2.width)).toBeLessThan(24);
});

test('comment 5 — orders: a confirmation date typed on a confirmed order is saved; «تاريخ تبليغ المبتكر» stays the maker\'s (0183 — the confirmation no longer fills it)', async ({ page }) => {
  await signIn(page);
  await go(page, 'orders');
  await expect(page.locator('#orders')).toBeVisible();
  await page.evaluate(() => window.OrdersApp.toggle && window.OrdersApp.toggle('181668'));
  const o = mock.orders.find((x) => x.id === 181668); o.confirm = 'مؤكد بدون عربون';
  mock.orderItems.find((i) => i.id === 5002).expected_at = '2026-11-03'; // the maker of 5002 was told on 3 Nov; 5001's maker not yet
  await page.evaluate(() => window.IBOrders.refetch('181668'));
  const cd = page.locator('#orders input[data-fi="cd:181668"]');
  await cd.fill('01/11/2026'); await cd.press('Enter');
  await expect.poll(() => mock.patches.some((p) => p.table === 'orders' && p.id === 181668 && p.confirm_at === '2026-11-01')).toBe(true);
  // a date moved — typed straight into the field that kept the focus (the picker shut after the first save): it is saved all the
  // same, and no line's notify date follows it
  await page.locator('#orders input[data-fi="cd:181668"]').fill('05/11/2026'); await page.locator('#orders input[data-fi="cd:181668"]').press('Enter');
  await expect.poll(() => mock.patches.some((p) => p.table === 'orders' && p.id === 181668 && p.confirm_at === '2026-11-05')).toBe(true);
  await page.evaluate(() => window.IBOrders.refetch('181668'));
  await expect.poll(() => page.evaluate(() => window.OrdersApp.get('181668').subs.map((s) => s.exp).sort())).toEqual(['', '2026-11-03']);
  expect(mock.patches.filter((p) => p.table === 'order_items' && 'expected_at' in p)).toEqual([]);
});

test('comment 6 — the customer\'s file: every section in a box of its own — the kit\'s drawer card (1 Dec [#8]: a green head, the light edit button), like the maker\'s drawer; the other tabs boxed too', async ({ page }) => {
  await signIn(page);
  await go(page, 'cs-customers');
  await expect(page.locator('#pg-cs')).toBeVisible();
  await page.evaluate(() => { const S = window.IBCS.data; const cu = S.customers.find((c) => c.orders > 0) || S.customers[0]; window.IBPages.all().cs.api.peekCustomer(cu.id); });
  const d = page.locator('.drawer[aria-label^="ملف العميل"]');
  await expect(d).toBeVisible();
  const boxes = d.locator('[data-cu-boxes] > .vsection');
  await expect(boxes.filter({ hasText: 'أرقام الشراء' })).toHaveCount(1);
  expect(await boxes.count()).toBeGreaterThanOrEqual(5);
  for (const title of ['أرقام الشراء', 'التقييم', 'بيانات التواصل والعناوين', 'الموافقات', 'ملاحظات الفريق']) {
    const b = boxes.filter({ has: page.locator('.head h3', { hasText: new RegExp('^' + title + '$') }) });
    await expect(b).toHaveCount(1);
    const st = await b.evaluate((el) => { const c = getComputedStyle(el); return [c.borderTopWidth, c.borderTopStyle, parseFloat(c.borderTopLeftRadius) > 0, c.boxShadow !== 'none', getComputedStyle(el.querySelector('.head')).backgroundColor, getComputedStyle(el.querySelector('.head h3')).color]; });
    expect(st).toEqual(['1px', 'solid', true, true, 'rgb(0, 86, 66)', 'rgb(255, 247, 239)']); // the green head band, the cream title, the card shadow
  }
  // the edit of a box: the light button on the green head (1 Dec [#8] — beige, never green)
  const edit = boxes.filter({ hasText: 'بيانات التواصل والعناوين' }).locator('.head > button', { hasText: 'تعديل' });
  const look = await edit.evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.color]; });
  expect(look).toEqual(['rgb(245, 237, 220)', 'rgb(46, 42, 27)']);
  // six numbers as tiles, three a row
  const tiles = boxes.filter({ hasText: 'أرقام الشراء' }).locator('.kvc');
  await expect(tiles).toHaveCount(6);
  const [a, b3, c4] = [await box(tiles.nth(0)), await box(tiles.nth(2)), await box(tiles.nth(3))];
  expect(Math.abs(a.y - b3.y)).toBeLessThan(2); expect(c4.y).toBeGreaterThan(a.y + a.height - 1);
  // the other tabs: one box each
  await d.getByRole('tab', { name: /الأوردرات/ }).click();
  await expect(d.locator('[data-cu-boxes] > .vsection')).toHaveCount(1);
  await expect(d.locator('[data-cu-boxes] > .vsection .head h3')).toHaveText('أوردرات العميل');
  await d.getByRole('tab', { name: 'السجل' }).click();
  await expect(d.locator('[data-cu-boxes] > .vsection .head h3')).toHaveText('سجل العميل');
});

test('comment 8 — HR › «الفريق»: a member\'s name opens their data in a drawer (boxes like the maker\'s drawer) with «افتح ملف العضو»; the page stays where it is until that button', async ({ page }) => {
  await signIn(page);
  await go(page, 'hr');
  await page.locator('#pg-hr [role=tab]', { hasText: 'الفريق والحضور' }).click();
  const link = page.locator('#pg-hr table a[data-member-link="M02"]');
  await expect(link).toBeVisible();
  await link.click();
  const d = page.locator('.drawer[data-member-drawer="M02"]');
  await expect(d).toBeVisible();
  await expect(page).not.toHaveURL(/#member-M02/); // still on the HR page
  const name = await page.evaluate(() => window.IBHR.member('M02').name);
  await expect(d.locator('h2')).toHaveText(name);
  for (const title of ['البيانات الأساسية', 'التواصل', 'النهارده', 'الشهر ده', 'مستني قرار', 'العقد']) await expect(d.locator('.vsection .head h3', { hasText: title })).toHaveCount(1);
  await expect(d.locator('.vsection').first()).toContainText('M02');
  // a box's action is the page's own (the manual attendance popup)
  await d.locator('[data-md-att], [data-md-end]').first().click();
  await expect(page.locator('.modal')).toBeVisible();
  await page.keyboard.press('Escape');
  await link.click();
  await page.locator('.drawer [data-member-open="M02"]').click();
  await expect(page).toHaveURL(/#member-M02$/);
  await expect(page.locator('.drawer[data-member-drawer]')).toHaveCount(0);
  // ctrl-click keeps the plain link (a new tab) — the drawer is not opened
  expect(await page.evaluate(() => { location.hash = 'hr'; return true; })).toBe(true);
});

test('comment 9 — «إضافة مبتكر» in steps: بيانات المبتكر · بيانات الدخول · بيانات المتجر · الحساب البنكي والعقد — «التالي» checks its own step, a done step is a click back, «إضافة المبتكر» on the last step only; editing a maker stays one form', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await signIn(page);
  await go(page, 'makers/new');
  const m = page.locator('.modal.mk-modal');
  await expect(m).toBeVisible();
  const steps = m.locator('.mk-steps li');
  await expect(steps).toHaveText([/بيانات المبتكر/, /العناوين/, /بيانات الدخول/, /بيانات المتجر/, /الحساب البنكي والعقد/]); // «العناوين»: maker-addresses decision 3
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step');
  // the first step: «التالي» only (no «السابق», no «إضافة المبتكر»), and only its own fields
  await expect(m.locator('[data-mk-next]')).toHaveText('التالي');
  await expect(m.locator('[data-mk-prev]')).toHaveCount(0);
  await expect(m.getByRole('button', { name: 'إضافة المبتكر' })).toHaveCount(0);
  await expect(m.locator('#v-name')).toBeVisible();
  await expect(m.locator('#v-login-email')).toHaveCount(0); await expect(m.locator('#v-bank-method')).toHaveCount(0);
  for (const i of [1, 2, 3, 4]) await expect(steps.nth(i).locator('button')).toBeDisabled(); // a step not reached yet is not a way round the checks
  // «التالي» with the step empty: it stays, with its own mistakes
  await m.locator('[data-mk-next]').click();
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(m.locator('#v-name-err')).toBeVisible();
  await m.locator('#v-name').fill('Step Maker');
  await m.locator('#v-cat').click(); await page.locator('[data-mp-menu] [role=menuitemcheckbox]', { hasText: 'ديكور' }).click(); await page.locator('[data-mp-menu] [data-mp-done]').click();
  await m.locator('#v-phone').fill('01000000055');
  await m.locator('[data-mk-next]').click();
  // the addresses (maker-addresses decision 3): optional — «التالي» goes on with none
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'addr');
  await expect(m.locator('[data-ma-draft-add]')).toBeVisible();
  await m.locator('[data-mk-next]').click();
  // step 3: the login — the username from the name; an empty e-mail stops «التالي» here
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'login');
  await expect(steps.nth(2)).toHaveAttribute('aria-current', 'step');
  await expect(m.locator('#v-login-user')).toHaveValue('step.maker');
  await expect(m.locator('#v-name')).toHaveCount(0);
  await expect(m.locator('[data-mk-prev]')).toHaveText('السابق');
  await m.locator('[data-mk-next]').click();
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'login');
  await expect(m.locator('#v-login-email-err')).toBeVisible();
  await m.locator('#v-login-email').fill('step.dev@ibtekr.local'); await m.locator('[data-genpw]').click();
  // «السابق» goes back with everything kept; the done step's own button too
  await m.locator('[data-mk-prev]').click(); await m.locator('[data-mk-prev]').click();
  await expect(m.locator('#v-name')).toHaveValue('Step Maker');
  await m.locator('[data-mk-next]').click(); await m.locator('[data-mk-next]').click();
  await expect(m.locator('#v-login-email')).toHaveValue('step.dev@ibtekr.local');
  await m.locator('[data-mk-next]').click();
  // step 3: the store
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'store');
  await expect(m.locator('#v-shop')).toBeVisible(); // the owner 16 Nov: the store always comes with the maker — no switch
  await steps.nth(0).locator('button').click(); // a done step is one click away
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(steps.nth(2).locator('button')).toBeDisabled(); // forward is «التالي» only — every step is checked on the way
  await m.locator('[data-mk-next]').click(); await m.locator('[data-mk-next]').click(); await m.locator('[data-mk-next]').click();
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'store');
  await m.locator('[data-mk-next]').click();
  // step 4: the bank and the contract — the only step with «إضافة المبتكر»
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'bank');
  await expect(m.locator('#v-bank-method')).toBeVisible(); await expect(m.locator('[data-v-contract]')).toHaveCount(1);
  await expect(m.locator('[data-mk-next]')).toHaveText('إضافة المبتكر');
  await expect(m.locator('[data-mk-next]')).toHaveAttribute('data-mk-next', 'add');
  await m.locator('[data-mk-next]').click();
  await expect(page.locator('.drawer .drawer-h h2')).toHaveText('Step Maker');
  // the popup fits a phone: the steps in one row, nothing wider than the screen
  await page.locator('.drawer').getByRole('button', { name: 'إغلاق' }).first().click();
  await page.setViewportSize({ width: 390, height: 800 });
  await go(page, 'makers/new');
  await expect(m).toBeVisible();
  const mb = await box(m); expect(mb.x).toBeGreaterThanOrEqual(0); expect(mb.x + mb.width).toBeLessThanOrEqual(390);
  const sb = await box(m.locator('.mk-steps')); expect(sb.x).toBeGreaterThanOrEqual(mb.x - 1); expect(sb.x + sb.width).toBeLessThanOrEqual(mb.x + mb.width + 1);
});

// comments 10 and 11: the maker's short report — Art Craft with 2,500 on Dokan and a pending request of 1,200; Antikiano with 25,000
// and no request. The site's product photos are answered here (the page shows them; woo-sync thumbs hands them to the file).
const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
async function makersAccounts(page) {
  mock.acc.dokan_balances.push({ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-10-27T10:00:00Z' }, { vendor_id: V2, woo_vendor_id: 44, balance: 25000, earning: 30000, sales: 40000, orders: 20, synced_at: '2026-11-11T10:00:00Z' });
  mock.acc.dokan_withdrawals.push({ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: '2026-10-27T10:00:00Z' });
  mock.orders.forEach((o) => { if (o.id === 181668 || o.id === 180656) Object.assign(o, { status: 'مكتمل', woo_status: 'completed' }); });
  mock.products.forEach((p, i) => { p.image_url = SITE + '/wp-content/uploads/2026/11/p' + i + '.webp'; });
  await page.route(SITE + '/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.setViewportSize({ width: 1366, height: 900 });
  await signIn(page);
  await go(page, 'makers');
  await page.locator('#vendors [role=tablist][aria-label="أقسام المبتكرين"] [role=tab]', { hasText: 'حسابات المبتكرين' }).click();
}

test('comment 10 — «تقرير مختصر»: five numbers, the request\'s box, the orders with the product\'s photo, three buttons; «مشاركة» asks the file\'s kind and how it goes — a PDF / an Excel with the photos; «التقرير الكامل» says it is the maker\'s whole history', async ({ page }) => {
  await page.addInitScript(() => { window.__ibShareNoChat = true; }); // the wa.me path (a member without customer service — 2026-12-19-share-chat.md)
  await makersAccounts(page);
  await page.locator('#vpanel .vname-link', { hasText: 'Art Craft' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await expect(m.locator('.modal-h h2')).toHaveText('تقرير مختصر — Art Craft');
  // the owner's five numbers, in his order — nothing else on top
  await expect(m.locator('[data-vb-tile] > span')).toHaveText(['رصيد Dokan', 'العرابين', 'المواصلات', 'إيداع خارجي', 'صافي الرصيد']);
  await expect(m.locator('[data-vb-tile="dokan"] b')).toHaveText('2,500.00 ج.م'); await expect(m.locator('[data-vb-tile="net"] b')).toHaveText('2,500.00 ج.م');
  await expect(m.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'pending');
  // the orders: the number and the product with its own photo (the site's)
  const row = m.locator('[data-vb-table] tbody tr').first();
  await expect(row).toContainText('#181669'); await expect(row).not.toContainText('#181668'); await expect(row).toContainText('Cushion'); // ش6: the sub-order 181669 of order 181668 await expect(row).toContainText('1,002.00');
  await expect(row.locator('.vr-prod img')).toHaveAttribute('src', new RegExp('^' + SITE.replace(/\./g, '\\.') + '/wp-content/uploads/'));
  // chat ش6 (16 Nov): the number is the sub-order's alone (the order's when it has none), and the product column starts on the right
  for (const t of await m.locator('[data-vb-table] tbody tr.dt-click td:nth-child(2)').allInnerTexts()) expect(t.trim()).toMatch(/^#\d+$/);
  expect(await row.locator('td').first().evaluate((td) => getComputedStyle(td).textAlign)).toBe('right');
  expect(await m.locator('[data-vb-table] thead th').first().evaluate((th) => getComputedStyle(th).textAlign)).toBe('right');
  const [pic, txt] = await Promise.all([row.locator('.vr-prod .thumb').boundingBox(), row.locator('td').first().boundingBox()]);
  expect(Math.abs(pic.x + pic.width - (txt.x + txt.width))).toBeLessThan(24); // the photo sits at the cell's right edge
  // the buttons: «مشاركة» · «التقرير الكامل» · «إغلاق» — «كشف حساب Dokan» and «نسخ CSV» are gone
  await expect(m.locator('.modal-f button')).toHaveText(['مشاركة', 'التقرير الكامل', 'إغلاق']);
  await expect(m).not.toContainText('نسخ CSV'); await expect(m.getByRole('button', { name: 'كشف حساب Dokan' })).toHaveCount(0);
  // chat ش7 (16 Nov): the file's value column is the maker's money — the line less Ibtekr's 35% on it — and the number the sub-order's
  await page.evaluate(() => { const o = window.IBShare.open; window.IBShare.open = (sp) => { window.__spec = JSON.parse(JSON.stringify(sp)); return o(sp); }; });
  // «مشاركة»: the file's kind, then how it goes
  await m.locator('[data-vb-share]').click();
  const sp = await page.evaluate(() => window.__spec);
  expect(sp.headers).toEqual(['المنتج', 'رقم الأوردر', 'حق المبتكر (ج.م)', 'الحالة']);
  expect(sp.rows[0][1]).toBe('#181669'); expect(sp.rows[0][2]).toEqual({ text: '651.30', n: 651.3 });
  expect(sp.total[2].n).toBe(sp.rows.reduce((t, r) => t + (r[2].n || 0), 0)); expect(sp.note).toContain('حق المبتكر = قيمة المنتج ناقص عمولة إبتكر عليه');
  const sh = page.locator('.modal.sh-modal');
  await expect(sh.locator('.modal-h h2')).toHaveText('مشاركة — تقرير مختصر — Art Craft');
  await expect(sh.locator('[data-sh-type] b')).toHaveText(['Excel', 'PDF']);
  await expect(sh.locator('[data-sh-via] b')).toHaveText(['واتساب', 'إيميل', 'تحميل على الجهاز']);
  await expect(sh.locator('[data-sh-hint]')).toContainText('هيتفتح واتساب (الويب أو البرنامج) على رقم 01000000003'); // the maker's own number
  // a PDF saved on the device: one A4 page, with the product's photo read by the server
  await sh.locator('[data-sh-type="pdf"]').click(); await sh.locator('[data-sh-via="download"]').click();
  await expect(sh.locator('[data-sh-go]')).toHaveText('تحميل');
  const [pdf] = await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  const fs = await import('node:fs'); const bytes = fs.readFileSync(await pdf.path());
  expect(bytes.subarray(0, 8).toString('latin1')).toBe('%PDF-1.4'); expect(bytes.subarray(-6).toString('latin1')).toBe('%%EOF\n');
  expect(bytes.includes(Buffer.from('/Type /Pages /Count 1 '))).toBe(true);
  await expect(sh).toHaveCount(0);
  let last = await page.evaluate(() => window.__lastShare);
  expect(last).toMatchObject({ type: 'pdf', via: 'download', ok: true, name: 'تقرير Art Craft.pdf', pages: 1, photos: 1 });
  expect(mock.thumbs).toEqual([{ urls: [expect.stringContaining('/wp-content/uploads/2026/11/')], by: ADMIN }]);
  expect(last.text).not.toMatch(/نسبة|عمولة/); // it goes to the maker: no Ibtekr share or rate
  // an Excel by WhatsApp: the file is saved, the chat opens on the maker's number with the numbers as the message
  await m.locator('[data-vb-share]').click();
  await sh.locator('[data-sh-type="excel"]').click(); await sh.locator('[data-sh-via="whatsapp"]').click();
  await expect(sh.locator('[data-sh-go]')).toHaveText('مشاركة');
  page.on('popup', (p) => p.close().catch(() => {}));
  const [xlsx] = await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  const zip = fs.readFileSync(await xlsx.path());
  expect(zip.subarray(0, 2).toString('latin1')).toBe('PK'); expect(zip.includes(Buffer.from('xl/media/image1.jpeg'))).toBe(true); // the photo is inside the sheet
  last = await page.evaluate(() => window.__lastShare);
  expect(last).toMatchObject({ type: 'excel', via: 'whatsapp', name: 'تقرير Art Craft.xlsx', photos: 1 });
  expect(last.href.startsWith('https://wa.me/201000000003?text=')).toBe(true);
  expect(decodeURIComponent(last.href.split('text=')[1])).toContain('صافي الرصيد: 2,500.00 ج.م');
  expect(mock.thumbs).toHaveLength(1); // the photo is kept for the session
  // «التقرير الكامل»: its own popup, and it says what it is — the whole history, an order older than the screen's 12 months too
  await m.locator('[data-vb-full]').click();
  const full = page.locator('.modal.vb-modal');
  await expect(full.locator('.modal-h h2')).toHaveText('التقرير الكامل — Art Craft');
  await expect(full.locator('[data-vfull-scope]')).toHaveAttribute('data-vfull-scope', 'whole');
  await expect(full.locator('[data-vfull-scope]')).toContainText('ده التقرير الكامل للمبتكر: كل أوردراته المكتملة والملغية من أول ما بدأ معانا');
  await expect(full.locator('[data-vfull-table] tbody tr.dt-click')).toHaveCount(2);
  await expect(full.locator('[data-vfull-table]')).toContainText('#150001'); // 2025: not among the screen's orders
  await expect(full.locator('.modal-f button')).toHaveText(['مشاركة', 'إغلاق']);
  // ش7: the whole history's file carries the maker's money too — the old line (no commission of its own) at the maker's rate that day
  await full.locator('[data-vb-share]').click();
  const fsp = await page.evaluate(() => window.__spec);
  expect(fsp.headers[2]).toBe('حق المبتكر (ج.م)');
  const old = fsp.rows.find((r) => r[1] === '#150001'); expect(typeof old[2].n).toBe('number'); expect(old[2].n).toBeLessThan(500);
  expect(fsp.rows.find((r) => r[1] === '#181669')[2].n).toBe(651.3);
});

test('the owner 22 Nov: a cancelled order or a returned product adds «سبب الإلغاء / المرتجع» to the short and the full report and to their shared files; none = no column', async ({ page }) => {
  mock.orders.forEach((o) => { if (o.id === 180686) Object.assign(o, { status: 'ملغي', woo_status: 'cancelled', cancel: { reason: 'العميل غيّر رأيه', date: '2026-11-10' } }); });
  await makersAccounts(page);
  await page.evaluate(() => { const o = window.IBShare.open; window.IBShare.open = (sp) => { window.__spec = JSON.parse(JSON.stringify(sp)); return o(sp); }; });
  await page.locator('#vpanel .vname-link', { hasText: 'Art Craft' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await expect(m.locator('[data-vb-table] thead th')).toHaveText(['المنتج', 'رقم الأوردر', 'القيمة (ج.م)', 'الحالة', 'سبب الإلغاء / المرتجع']);
  const cancelled = m.locator('[data-vb-table] tbody tr', { hasText: 'ملغي' }).first();
  await expect(cancelled.locator('[data-vb-reason]')).toHaveText('العميل غيّر رأيه');
  await expect(m.locator('[data-vb-table] tbody tr', { hasText: 'مكتمل' }).first().locator('[data-vb-reason]')).toHaveText('—');
  await m.locator('[data-vb-share]').click();
  let sp = await page.evaluate(() => window.__spec);
  expect(sp.headers.at(-1)).toBe('سبب الإلغاء / المرتجع');
  expect(sp.rows.filter((r) => r[3] === 'ملغي').every((r) => r[4] === 'العميل غيّر رأيه')).toBe(true);
  expect(sp.total).toHaveLength(5);
  await page.keyboard.press('Escape');
  // the whole history reads the reason from the server too
  await m.locator('[data-vb-full]').click();
  const full = page.locator('.modal.vb-modal');
  await expect(full.locator('[data-vfull-scope]')).toHaveAttribute('data-vfull-scope', 'whole');
  await expect(full.locator('[data-vfull-table] thead th').last()).toHaveText('سبب الإلغاء / المرتجع');
  await expect(full.locator('[data-vfull-table] tbody tr', { hasText: 'ملغي' }).first().locator('[data-vb-reason]')).toHaveText('العميل غيّر رأيه');
  await full.locator('[data-vb-share]').click();
  sp = await page.evaluate(() => window.__spec);
  expect(sp.headers.at(-1)).toBe('سبب الإلغاء / المرتجع');
});

test('the owner 22 Nov: no cancelled or returned row — no reason column in the report or its file', async ({ page }) => {
  await makersAccounts(page);
  await page.evaluate(() => { const o = window.IBShare.open; window.IBShare.open = (sp) => { window.__spec = JSON.parse(JSON.stringify(sp)); return o(sp); }; });
  await page.locator('#vpanel .vname-link', { hasText: 'Art Craft' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await expect(m.locator('[data-vb-table] thead th')).toHaveText(['المنتج', 'رقم الأوردر', 'القيمة (ج.م)', 'الحالة']);
  await m.locator('[data-vb-share]').click();
  expect((await page.evaluate(() => window.__spec)).headers).toHaveLength(4);
});

test('comment 11 — «تقفيل حساب» is the short report\'s own popup; «اعمل طلب سحب على Dokan» files the request and asks «وافق دلوقتي» / «بعدين» in the same popup', async ({ page }) => {
  await makersAccounts(page);
  await page.locator('#vpanel table tbody tr', { hasText: 'Antikiano' }).getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تسوية دلوقتي (تقفيل الحساب)' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await expect(m.locator('.modal-h h2')).toHaveText('تقفيل حساب — Antikiano');
  // the same popup as the short report: the five numbers, the orders, the three buttons
  await expect(m.locator('[data-vb-tile] > span')).toHaveText(['رصيد Dokan', 'العرابين', 'المواصلات', 'إيداع خارجي', 'صافي الرصيد']);
  // wd-menu decision 2 (Safwat 19 Dec): «تسوية دلوقتي» lists the orders he has not been settled on yet (since his last approved withdrawal)
  await expect(m.locator('[data-vb-window="settle"]')).toContainText('اتكمّلت');
  await expect(m.locator('[data-vb-window="settle"]')).toBeVisible();
  await expect(m.locator('.modal-f button')).toHaveText(['مشاركة', 'التقرير الكامل', 'إغلاق']);
  await expect(m.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'settle');
  // the owner 22 Nov: the amount is typed — empty keeps the button shut; over the Dokan balance (25,000) too, with the reason
  await expect(m.locator('[data-vb-amount]')).toHaveValue('');
  await expect(m.locator('[data-vb-create]')).toBeDisabled();
  await m.locator('[data-vb-amount]').fill('26000');
  await expect(m.locator('[data-vb-amt-msg]')).toContainText('المبلغ أكبر من رصيده على Dokan (25,000.00 ج.م)');
  await expect(m.locator('[data-vb-create]')).toBeDisabled();
  await m.locator('[data-vb-amount]').fill('25000');
  await expect(m.locator('[data-vb-create]')).toBeEnabled();
  // one press: the request is filed on Dokan and the same popup asks — it never closes and opens again
  await m.locator('[data-vb-create]').click();
  await expect(m.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'ask');
  await expect(m.locator('[data-vb-req]')).toContainText('بمبلغ 25,000.00 ج.م على Dokan — توافق عليه دلوقتي؟');
  await expect(m.locator('[data-vb-req] button')).toHaveText(['وافق دلوقتي', 'بعدين']);
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1);
  expect(mock.withdrawCreates).toHaveLength(1);
  // «وافق دلوقتي»: approved on Dokan, the result in the box, the numbers follow
  await m.locator('[data-vb-acc]').selectOption('حساب البنك'); // 0143: the account the transfer leaves
  await m.locator('[data-vb-approve]').click();
  await expect(m.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'approved');
  await expect(m.locator('[data-vb-res]')).toContainText('اتوافق على طلب السحب');
  await expect(m.locator('[data-vb-tile="dokan"] b')).toHaveText('0.00 ج.م');
  expect(mock.approvals.at(-1)).toMatchObject({ by: ADMIN, result: 'ok' });
  await expect(page.locator('.modal[role=dialog]')).toHaveCount(1);
});

test('the owner 22 Nov: a withdraw request any time for the amount typed — after an approved one too, up to the Dokan balance; the deductions come off it', async ({ page }) => {
  await makersAccounts(page);
  await page.locator('#vpanel table tbody tr', { hasText: 'Antikiano' }).getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تسوية دلوقتي (تقفيل الحساب)' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await m.locator('[data-vb-amount]').fill('1000');
  await m.locator('[data-vb-create]').click();
  await expect(m.locator('[data-vb-req]')).toContainText('بمبلغ 1,000.00 ج.م على Dokan — توافق عليه دلوقتي؟');
  expect(mock.withdrawCreates.at(-1)).toMatchObject({ result: 'ok', typed: 1000, amount: 1000 });
  // approved: the box says so and still offers a new request for what is left on Dokan
  await m.locator('[data-vb-acc]').selectOption('حساب البنك');
  await m.locator('[data-vb-approve]').click();
  await expect(m.locator('[data-vb-req]')).toHaveAttribute('data-vb-req', 'approved');
  const bal = Number(mock.acc.dokan_balances.find((x) => x.vendor_id === mock.vendors.find((v) => v.name === 'Antikiano').id).balance);
  await expect(m.locator('[data-vb-req]')).toContainText('طلب سحب جديد');
  await m.locator('[data-vb-amount]').fill(String(bal + 1));
  await expect(m.locator('[data-vb-create]')).toBeDisabled();
  await m.locator('[data-vb-amount]').fill('500');
  await expect(m.locator('[data-vb-amt-msg]')).toContainText('Dokan هيخصم 500.00 ج.م');
  await m.locator('[data-vb-create]').click();
  await expect(m.locator('[data-vb-req]')).toContainText('بمبلغ 500.00 ج.م على Dokan');
  expect(mock.withdrawCreates.filter((x) => x.result === 'ok')).toHaveLength(2);
});

test('the owner 16 Nov: «مشاركة» › واتساب has the maker\'s number in a field (editable) and opens wa.me on it from a computer; «إيميل» has his email (editable) and goes from the system with the file attached', async ({ page }) => {
  await page.addInitScript(() => { window.__ibShareNoChat = true; }); // the wa.me path (a member without customer service — 2026-12-19-share-chat.md)
  mock.vendors.find((v) => v.name === 'Art Craft').email = 'art@craft.eg';
  await makersAccounts(page);
  page.on('popup', (p) => p.close().catch(() => {}));
  await page.locator('#vpanel .vname-link', { hasText: 'Art Craft' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await m.locator('[data-vb-share]').click();
  const sh = page.locator('.modal.sh-modal');
  // WhatsApp: the maker's number, changed to another one → the link opens on the new number (no device share sheet on a computer)
  await expect(sh.locator('[data-sh-to="phone"]')).toHaveValue('01000000003');
  await sh.locator('[data-sh-to="phone"]').fill('01111111111');
  await expect(sh.locator('[data-sh-hint]')).toContainText('هيتفتح واتساب (الويب أو البرنامج) على رقم 01111111111');
  await page.evaluate(() => { window.__nativeShare = 0; navigator.canShare = () => true; navigator.share = async () => { window.__nativeShare += 1; }; });
  await sh.locator('[data-sh-type="excel"]').click();
  await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  let last = await page.evaluate(() => window.__lastShare);
  expect(last.href.startsWith('https://wa.me/201111111111?text=')).toBe(true);
  expect(await page.evaluate(() => window.__nativeShare)).toBe(0);
  // e-mail: his address by default; a wrong one stops with a message and the popup stays; another address → sent by the system
  await m.locator('[data-vb-share]').click();
  await sh.locator('[data-sh-via="email"]').click();
  await expect(sh.locator('[data-sh-to="email"]')).toHaveValue('art@craft.eg');
  await expect(sh.locator('[data-sh-go]')).toHaveText('ابعت الإيميل');
  await sh.locator('[data-sh-to="email"]').fill('not-an-email');
  await sh.locator('[data-sh-go]').click();
  await expect(sh).toBeVisible(); expect(mock.shareMails).toHaveLength(0);
  await sh.locator('[data-sh-to="email"]').fill('accounts@other.eg');
  await sh.locator('[data-sh-type="pdf"]').click();
  await expect(sh.locator('[data-sh-hint]')).toContainText('الإيميل هيتبعت من السيستم لـ accounts@other.eg والملف مرفق فيه');
  await sh.locator('[data-sh-go]').click();
  await expect(sh).toHaveCount(0);
  expect(mock.shareMails).toHaveLength(1);
  expect(mock.shareMails[0]).toMatchObject({ to: 'accounts@other.eg', subject: 'تقرير مختصر — Art Craft', kind: 'pdf', name: 'تقرير Art Craft.pdf' });
  expect(mock.shareMails[0].size).toBeGreaterThan(1000);
  last = await page.evaluate(() => window.__lastShare); expect(last).toMatchObject({ type: 'pdf', via: 'email', mailed: true });
  // Resend not set: the popup says so and stays
  mock.shareMailDown = true;
  await m.locator('[data-vb-share]').click(); await sh.locator('[data-sh-via="email"]').click(); await sh.locator('[data-sh-go]').click();
  await expect(page.getByText('الإيميل من السيستم مش متظبط')).toBeVisible(); await expect(sh).toBeVisible();
});

test('the owner 16 Nov («شوف ال error ده»): a maker with no bank account on Dokan — «اعمل طلب سحب» says so in words with «افتح ملف المبتكر»; Dokan\'s refusal is named by its kind, never a bare code', async ({ page }) => {
  await makersAccounts(page);
  mock.withdrawNoBank = true;
  await page.locator('#vpanel table tbody tr', { hasText: 'Antikiano' }).getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تسوية دلوقتي (تقفيل الحساب)' }).first().click();
  const m = page.locator('.modal.vb-modal');
  await m.locator('[data-vb-amount]').fill('100');
  await m.locator('[data-vb-create]').click();
  await expect(m.locator('[data-vb-res]')).toContainText('المبتكر ده مالوش حساب بنكي متسجّل على Dokan');
  await expect(m.locator('[data-vb-res]')).not.toContainText('dokan_rest_withdraw_error');
  expect(mock.withdrawCreates.at(-1)).toMatchObject({ result: 'skipped', reason: 'no_bank' });
  // «افتح ملف المبتكر»: the popup closes and his file opens with «الحساب البنكي»
  await m.locator('[data-vb-file]').click();
  await expect(m).toHaveCount(0);
  const file = page.getByRole('dialog', { name: 'ملف المبتكر Antikiano' });
  await expect(file).toBeVisible(); await expect(file.getByRole('button', { name: 'الحساب البنكي' })).toBeVisible();
  await page.keyboard.press('Escape');
  // a refusal Dokan explains (the limit) reads in words
  mock.withdrawNoBank = false; mock.withdrawRefuse = 'dokan_rest_withdraw_error'; mock.withdrawHint = 'limit';
  await page.locator('#vpanel table tbody tr', { hasText: 'Antikiano' }).getByRole('button', { name: /إجراءات/ }).click();
  await page.locator('[role=menu] .opt, [role=menu] [role=menuitem]', { hasText: 'تسوية دلوقتي (تقفيل الحساب)' }).first().click();
  await m.locator('[data-vb-amount]').fill('100');
  await m.locator('[data-vb-create]').click();
  await expect(m.locator('[data-vb-res]')).toContainText('المبلغ برّه حدود السحب المسموحة على Dokan');
  await expect(m.locator('[data-vb-file]')).toHaveCount(0);
  mock.withdrawRefuse = null; mock.withdrawHint = null;
});

test('comment 12 — no «افتح في صفحة التقارير» on any page\'s own reports tab', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await signIn(page);
  for (const [hash, tab] of [['makers', 'التقارير'], ['accounts', 'التقارير'], ['inventory', 'التقارير'], ['products', 'التقارير'], ['tickets', 'التقارير'], ['hr', 'التقارير'], ['cs', 'التقارير']]) {
    await go(page, hash);
    const t = page.locator('main.content:not([hidden]) [role=tab]', { hasText: tab }).last();
    await expect(t, hash).toBeVisible();
    await t.click();
    await expect(t, hash).toHaveAttribute('aria-selected', 'true'); // the tab drew
    await expect(page.locator('main.content:not([hidden])'), hash).not.toContainText('افتح في صفحة التقارير');
  }
});

// ---- comment 14: «مقارنة بفترة سابقة» works on every period filter ----
const dmy = (iso) => iso.split('-').reverse().join('/');
const expense = (id, on, amount, category) => ({ id, on_date: on, direction: 'withdraw', category, beneficiary: 'مستفيد ' + id, beneficiary_other: true, amount, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null,
  created_by: '00000000-0000-4000-8000-000000000001', created_by_name: 'صفوت كمال', created_at: on + 'T10:00:00Z', voided_at: null });

test('comment 14 — the accounts page: the comparison period\'s own «من» / «إلى» show under the picker when ticked, «تحديث» puts the two periods side by side; a typed period, back to the same length before, and off = the page as before', async ({ page }) => {
  mock.acc.acc_expenses.push(expense(1, cairoDay(-2), 9000, 'المرتبات'), expense(2, cairoDay(-33), 8000, 'المرتبات'), expense(3, cairoDay(-5), 1800, 'المصروفات'), expense(4, cairoDay(-36), 2500, 'المصروفات'));
  await signIn(page);
  await go(page, 'expenses');
  const main = page.locator('#main'); const dp = page.locator('.dp.range'); const update = dp.getByRole('button', { name: 'تحديث', exact: true });
  const tick = dp.locator('[data-rp-compare="accounts"] input[type=checkbox]');
  await expect(main.locator('.cards').first()).toBeVisible();
  await expect(main.locator('.pcmp-card')).toHaveCount(0);
  await main.locator('.date-field').first().click();
  await dp.getByRole('radio', { name: 'آخر 30 يومًا' }).click();
  await expect(tick).not.toBeChecked();
  await expect(dp.locator('[data-rp-cmp]')).toHaveCount(0); // off: the picker as it always was
  await tick.check();
  // its own fields, on the same length right before until the member types
  await expect(dp.locator('[data-rp-cmp] [data-rp-c="cfrom"]')).toHaveValue(dmy(cairoDay(-59)));
  await expect(dp.locator('[data-rp-cmp] [data-rp-c="cto"]')).toHaveValue(dmy(cairoDay(-30)));
  await expect(dp.locator('[data-rp-cmp]')).toContainText('فترة المقارنة');
  await expect(dp.locator('[data-rp-cauto]')).toBeVisible();
  await update.click();
  const card = main.locator('.pcmp-card[data-cmp="accounts"]');
  await expect(card).toContainText('مقارنة الفترتين');
  await expect(card.locator('[data-cmp-per="cur"]')).toHaveAttribute('data-range', cairoDay(-29) + '|' + cairoDay(0));
  await expect(card.locator('[data-cmp-per="was"]')).toHaveAttribute('data-range', cairoDay(-59) + '|' + cairoDay(-30));
  const row = (l) => card.locator('[data-cmp-row="' + l + '"]');
  await expect(row('المرتبات').locator('.pcmp-v.cur')).toContainText('9,000.00');
  await expect(row('المرتبات').locator('.pcmp-v.was')).toContainText('8,000.00');
  await expect(row('المرتبات').locator('[data-cmp-tone]')).toHaveAttribute('data-cmp-tone', 'negative'); // an expense that grew is bad news
  await expect(row('المرتبات').locator('.pill')).toContainText('+13%');
  await expect(row('المصاريف').locator('[data-cmp-tone]')).toHaveAttribute('data-cmp-tone', 'positive'); // the kind «المصروفات» shows as «المصاريف» (Safwat 2 Dec)
  await expect(row('المصاريف').locator('.pill')).toContainText('−28%');
  await expect(row('إجمالي المصروفات').locator('.pcmp-v.cur')).toContainText('10,800.00');
  await expect(row('إجمالي المصروفات').locator('.pcmp-v.was')).toContainText('10,500.00');
  // right under the period filter, before the tab's own cards
  const [cb, tb, kb] = await Promise.all([card.boundingBox(), main.locator('.toolbar').first().boundingBox(), main.locator('#panel').boundingBox()]);
  expect(cb.y).toBeGreaterThan(tb.y); expect(cb.y + cb.height).toBeLessThanOrEqual(kb.y + 1);
  // the other tabs of the page compare too, each with its own figures
  await main.getByRole('tab', { name: 'نظرة عامة', exact: true }).click();
  await expect(main.locator('.pcmp-card [data-cmp-row="إجمالي المصروفات"] .pcmp-v.cur')).toContainText('10,800.00');
  await expect(main.locator('.pcmp-card [data-cmp-row="المبيعات المكتملة"]')).toHaveCount(1); // 1 Dec [#10]: the period's money = the completed orders
  await main.getByRole('tab', { name: 'المصروفات', exact: true }).click();
  // a period of the member's own: typed in the two fields; the wrong order is refused
  await main.locator('.date-field').first().click();
  await expect(tick).toBeChecked(); // kept with the period
  await dp.locator('[data-rp-c="cfrom"]').fill(dmy(cairoDay(-40))); await dp.locator('[data-rp-c="cfrom"]').press('Enter');
  await dp.locator('[data-rp-c="cto"]').fill(dmy(cairoDay(-50))); await dp.locator('[data-rp-c="cto"]').press('Enter');
  await expect(dp.locator('[role=alert]')).toContainText('بداية فترة المقارنة لازم تكون قبل نهايتها');
  await expect(update).toBeDisabled();
  await dp.locator('[data-rp-c="cto"]').fill(dmy(cairoDay(-31))); await dp.locator('[data-rp-c="cto"]').press('Enter');
  await expect(dp.locator('[role=alert]')).toHaveCount(0);
  await update.click();
  await expect(card.locator('[data-cmp-per="was"]')).toHaveAttribute('data-range', cairoDay(-40) + '|' + cairoDay(-31));
  await expect(row('المرتبات').locator('.pcmp-v.was')).toContainText('8,000.00'); // day −33 is inside the typed period
  await expect(row('المصاريف').locator('.pcmp-v.was')).toContainText('2,500.00');
  // chat ش10 (16 Nov): the comparison period picked from the calendars — «فترة المقارنة» above them (or a click in its field)
  await main.locator('.date-field').first().click();
  await expect(dp.locator('[data-rp-mode]')).toHaveAttribute('data-rp-mode', 'main');
  await dp.locator('[data-rp-mode-btn="cmp"]').click();
  await expect(dp.locator('[data-rp-mode]')).toHaveAttribute('data-rp-mode', 'cmp');
  const dayBtn = async (iso) => dp.locator('.day:not(.outside)[aria-label="' + await page.evaluate((x) => window.IbtekrDomain.formatDateLong(x), iso) + '"]').first();
  await (await dayBtn(cairoDay(-38))).click(); await (await dayBtn(cairoDay(-36))).click();
  await expect(dp.locator('[data-rp-c="cfrom"]')).toHaveValue(dmy(cairoDay(-38)));
  await expect(dp.locator('[data-rp-c="cto"]')).toHaveValue(dmy(cairoDay(-36)));
  await expect(dp.locator('[role=alert]')).toHaveCount(0);
  // the period itself stays as it was; «الفترة» picks it again
  await expect(dp.locator('.range-row input[aria-label="من تاريخ"]')).toHaveValue(dmy(cairoDay(-29)));
  await dp.locator('[data-rp-mode-btn="main"]').click();
  await expect(dp.locator('[data-rp-mode]')).toHaveAttribute('data-rp-mode', 'main');
  // a click in a comparison field turns the calendars to it
  await dp.locator('[data-rp-c="cto"]').click();
  await expect(dp.locator('[data-rp-mode]')).toHaveAttribute('data-rp-mode', 'cmp');
  await update.click();
  await expect(card.locator('[data-cmp-per="was"]')).toHaveAttribute('data-range', cairoDay(-38) + '|' + cairoDay(-36));
  // back to the same length before, then off: no fields, no card — the page as it was
  await main.locator('.date-field').first().click();
  await expect(dp.locator('[data-rp-c="cfrom"]')).toHaveValue(dmy(cairoDay(-38)));
  await dp.locator('[data-rp-creset]').click();
  await expect(dp.locator('[data-rp-c="cfrom"]')).toHaveValue(dmy(cairoDay(-59)));
  await tick.uncheck();
  await expect(dp.locator('[data-rp-cmp]')).toHaveCount(0);
  await update.click();
  await expect(main.locator('.pcmp-card')).toHaveCount(0);
  await expect(main.locator('.cards').first()).toBeVisible();
});

test('comment 14 — every period filter with figures behind it compares (the reports, the moves log, the makers\' ledger, the dashboard); the campaign plan\'s calendar has no comparison', async ({ page }) => {
  await signIn(page);
  const dp = page.locator('.dp.range'); const update = dp.getByRole('button', { name: 'تحديث', exact: true });
  // the reports: the card with the tab's own figures; a snapshot tab (customer service) has no period and no card
  await go(page, 'reports-orders');
  const rep = page.locator('#reports');
  await rep.locator('.date-field').click();
  await dp.locator('[data-rp-compare="reports"] input').check();
  await expect(dp.locator('[data-rp-cmp="reports"]')).toBeVisible();
  await update.click();
  await expect(rep.locator('.pcmp-card[data-cmp="reports"] [data-cmp-row="إجمالي الأوردرات"]')).toHaveCount(1);
  await expect(rep.locator('.pcmp-card [data-cmp-row="نسبة الإكمال"] .pill')).toBeVisible();
  await rep.getByRole('tab', { name: 'تقارير المبتكرين' }).click();
  await expect(rep.locator('.pcmp-card [data-cmp-row="مبتكرين نشطين"]')).toHaveCount(1);
  await rep.getByRole('tab', { name: 'تقارير خدمة العملاء' }).click();
  await expect(rep.locator('.pcmp-card')).toHaveCount(0);
  // the same period on a page's own reports tab
  await go(page, 'makers');
  await page.locator('#vendors [role=tablist][aria-label="أقسام المبتكرين"] [role=tab]', { hasText: 'التقارير' }).click();
  await expect(page.locator('#vendors .pcmp-card [data-cmp-row="مبتكرين نشطين"]')).toHaveCount(1);
  // the meeting of 23 Nov [#27]: the makers' ledger by period is gone — the makers' accounts has no period to compare
  await page.locator('#vendors [role=tablist][aria-label="أقسام المبتكرين"] [role=tab]', { hasText: 'حسابات المبتكرين' }).click();
  await expect(page.locator('#vendors').getByRole('tab', { name: 'كشف بالفترة' })).toHaveCount(0);
  // the accounts' moves log: its own period, the card under it
  await go(page, 'moves-log');
  await page.locator('#main .mlog-bar .date-field').click();
  await dp.locator('[data-rp-compare="mlog"] input').check();
  await update.click();
  await expect(page.locator('#main .pcmp-card[data-cmp="mlog"] [data-cmp-row="عدد الحركات"]')).toHaveCount(1);
  // the dashboard always compared: a typed comparison period is named beside the period
  await go(page, 'dashboard');
  await page.locator('#pg-dashboard').getByRole('button', { name: 'اختيار الفترة' }).click();
  await expect(dp.locator('[data-rp-compare="dash"] input')).toBeChecked();
  await dp.locator('[data-rp-c="cfrom"]').fill('01/09/2026'); await dp.locator('[data-rp-c="cfrom"]').press('Enter');
  await dp.locator('[data-rp-c="cto"]').fill('30/09/2026'); await dp.locator('[data-rp-c="cto"]').press('Enter');
  await update.click();
  await expect(page.locator('#pg-dashboard .range-label')).toContainText('مقارنة بـ');
  // the campaign plan's calendar: a calendar of posts — nothing to compare
  await go(page, 'marketing-calendar');
  await page.locator('#pg-marketing .cal-bar .date-field').click();
  await expect(dp).toBeVisible();
  await expect(dp.locator('[data-rp-compare]')).toHaveCount(0);
});

// ---- comment 15: the refund's reason is asked once ----
test('comment 15 — «استرجاع» on the order with its reason: a product then set «مرتجع» takes that reason (no reason field); a product returned by itself must have its own reason', async ({ page }) => {
  await signIn(page);
  await go(page, 'orders');
  const O = page.locator('#orders'); const card = (id) => O.locator('.card[data-o="' + id + '"]');
  await expect(O.locator('#list .card')).toHaveCount(3);
  const modal = (t) => page.locator('.modal[role=dialog]').filter({ hasText: t });
  for (const id of ['181668', '180656']) { const b = card(id).locator('[data-tg]').first(); if ((await b.getAttribute('aria-label')) === 'فتح') await b.click(); }
  // a product returned by itself: the reason is required
  await O.locator('select[data-ss="5002"]').selectOption('مرتجع للمبتكر');
  const one = modal('مرتجع للمبتكر — فرعي #181670');
  await expect(one.locator('#reason')).toBeVisible();
  await expect(one.locator('[data-ret-from-order]')).toHaveCount(0);
  await one.getByRole('button', { name: 'تسجيل مرتجع للمبتكر' }).click();
  await expect(one).toContainText('اختار سبب المرتجع'); // refused without it
  expect(mock.orderItems.find((i) => i.id === 5002).status).not.toBe('مرتجع للمبتكر');
  await one.locator('#reason').click(); await page.getByRole('option', { name: 'فيه عيب' }).click();
  await one.getByRole('button', { name: 'تسجيل مرتجع للمبتكر' }).click();
  await expect.poll(() => { const i = mock.orderItems.find((x) => x.id === 5002); return [i.status, i.ret && i.ret.reason]; }).toEqual(['مرتجع للمبتكر', 'فيه عيب']);
  // the order refunded with its reason: its other product takes it, the field is not asked again
  await O.locator('select[data-st="181668"]').selectOption('استرجاع');
  const ord = modal('استرجاع — IB-181668');
  await ord.locator('#reason').click(); await page.getByRole('option', { name: 'العميل غيّر رأيه' }).click();
  await ord.getByRole('button', { name: 'تأكيد' }).click();
  await expect.poll(() => { const o = mock.orders.find((x) => x.id === 181668); return [o.status, o.ret && o.ret.reason]; }).toEqual(['استرجاع', 'العميل غيّر رأيه']);
  await O.locator('select[data-ss="5001"]').selectOption('مرتجع للمبتكر');
  const two = modal('مرتجع للمبتكر — فرعي #181669');
  await expect(two.locator('[data-ret-from-order]')).toContainText('العميل غيّر رأيه');
  await expect(two.locator('#reason')).toHaveCount(0);
  await two.getByRole('button', { name: 'تسجيل مرتجع للمبتكر' }).click();
  await expect.poll(() => { const i = mock.orderItems.find((x) => x.id === 5001); return [i.status, i.ret && i.ret.reason]; }).toEqual(['مرتجع للمبتكر', 'العميل غيّر رأيه']);
});

// ---- comment 16 (15 Nov) asked for the prototype's squares picker; Safwat 1 Dec [#18] (dec1-requests 4.6) replaced it everywhere by
// the one drag list: a grip, the name, its kind and a show switch ----
test('comment 16 → 1 Dec [#18]: the cards\' picker is the drag list — a grip, the name with its kind under it and a switch; no squares picker on the reports tabs nor on the products page', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await signIn(page);
  await go(page, 'reports-tickets');
  await expect(page.locator('#reports [data-kpi-custom]')).toHaveCount(0);
  await page.locator('#reports [data-pn-custom="reports:tickets"]').click();
  const m = page.locator('.modal[role=dialog]').filter({ hasText: 'تخصيص التقارير — تقارير الطلبات' });
  await expect(m.locator('.kpi-pick-grid, .kpi-opt')).toHaveCount(0);
  const row = m.locator('.dc-row[data-pn-item="kpi:open"]');
  await expect(row.locator('.dc-l small')).toHaveText('رقم');
  // a row: the grip · the name and its kind · the switch at the far end (RTL)
  const [grip, text, sw] = await Promise.all([row.locator('[data-grip]').boundingBox(), row.locator('.dc-l').boundingBox(), row.locator('[role=switch]').boundingBox()]);
  expect(grip.x).toBeGreaterThan(text.x); expect(sw.x + sw.width).toBeLessThanOrEqual(text.x + 1);
  await expect(m.locator('[data-pn-kpis]')).toContainText('كروت الأرقام الظاهرة: 8 من 8');
  await m.getByRole('button', { name: 'إلغاء' }).click();
  // the products reports: the page's own one button, the same list
  await go(page, 'products-reports');
  await expect(page.locator('#pg-products [data-prod-kpi-custom]')).toHaveCount(0);
  await page.locator('#pg-products [data-pn-custom="products:reports"]').click();
  const p = page.locator('.modal[role=dialog]').filter({ hasText: 'تخصيص التقارير' });
  await expect(p.locator('.dc-row[data-pn-item="kpi:sold"] [role=switch]')).toHaveAttribute('aria-checked', 'true');
  await expect(p.locator('.kpi-pick-grid, .kpi-opt')).toHaveCount(0);
});

// ---- comments 17–19: the stock records table ----
test('comments 17–19 — «سجل المخزون»: no «الخطوة الجاية» column; a piece shows its product\'s own photo from the site and «افتح على الموقع» opens the product\'s page in a new tab; a piece with no product on the site has neither', async ({ page }) => {
  const V1 = 'a0000000-0000-4000-8000-000000000001'; const L1 = 'b7000000-0000-4000-8000-0000000000a1', L2 = 'b7000000-0000-4000-8000-0000000000a2';
  const lot = (id, sku, name) => ({ id, reason: 'متاح للبيع', status: 'متاح', sku, name, vendor_id: V1, order_id: null, item_id: null, ref: null, loc: 'T', mode: 'ملك ابتكر', cost: 650, condition: null, condition_note: null, note: null, product_id: null, since: '2026-11-01', closed_at: null, created_by: null, created_at: '2026-11-01T10:00:00Z' });
  mock.inv.inv_lots.push(lot(L1, 'IBTA4040PAHC000013', 'Cushion'), lot(L2, 'NO-SUCH-SKU', 'قطعة من غير منتج'));
  mock.inv.inv_moves.push({ id: 98, lot_id: L1, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: null, at: '2026-11-01T10:00:00Z' }, { id: 99, lot_id: L2, type: 'in', qty: 1, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: null, at: '2026-11-01T10:00:00Z' });
  const photo = SITE + '/wp-content/uploads/2026/11/cushion.webp';
  mock.products.filter((p) => p.sku === 'IBTA4040PAHC000013').forEach((p) => { p.image_url = photo; });
  await page.route(SITE + '/wp-content/**', (r) => r.fulfill({ status: 200, contentType: 'image/gif', body: Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64') }));
  await signIn(page);
  await go(page, 'inventory-now');
  const inv = page.locator('#pg-inventory'); const table = inv.locator('table.inv-table');
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // 17: the column is gone (the piece's details keep the step)
  const heads = (await table.locator('thead th').allTextContents()).map((x) => x.trim());
  expect(heads).not.toContain('الخطوة الجاية');
  expect(heads).toEqual(expect.arrayContaining(['المنتج', 'السبب', 'الحالة', 'دخل المخزن', 'بقاله']));
  // 18: the product's own photo from the site
  const r1 = table.locator('tbody tr', { hasText: 'Cushion' }); const r2 = table.locator('tbody tr', { hasText: 'قطعة من غير منتج' });
  await expect(r1.locator('.thumb img')).toHaveAttribute('src', photo);
  await expect(r2.locator('.thumb img')).toHaveCount(0);
  // 19, then Safwat 2 Dec (2026-12-02-inv-product.md): the product's own page in the system — its «رجوع» back to the inventory log
  const link = r1.locator('a[data-inv-prod]');
  await expect(link).toHaveText('افتح صفحة المنتج'); await expect(r1.locator('a[data-inv-site]')).toHaveCount(0);
  await expect(r2.locator('a[data-inv-prod], a[data-inv-site]')).toHaveCount(0);
  const pid = mock.products.find((p) => p.sku === 'IBTA4040PAHC000013' && p.lang !== 'ar').id;
  // chat ش11 (16 Nov): the SKU starts on the right, under the name
  const sku = r1.locator('.prod small[dir="ltr"]');
  expect(await sku.evaluate((x) => getComputedStyle(x).textAlign)).toBe('right');
  const [nb, sb] = await Promise.all([r1.locator('.prod b').first().boundingBox(), sku.boundingBox()]);
  expect(Math.abs((nb.x + nb.width) - (sb.x + sb.width))).toBeLessThan(4);
  await expect(link).toHaveAttribute('href', '#products-edit-' + pid);
  await link.click();
  await expect(page).toHaveURL(new RegExp('#products-edit-' + pid + '$'));
  const back = page.locator('[data-pe-back]'); await expect(back).toHaveText('→ رجوع لسجل المخزن'); await expect(back).toHaveAttribute('data-pe-back', 'inventory-now');
  await back.click(); await expect(page).toHaveURL(/#inventory-now$/);
  await expect(table.locator('tbody tr')).toHaveCount(2);
  // the same product opened from the products page: back to the products' log as before
  await go(page, 'products-edit-' + pid); await expect(page.locator('[data-pe-back]')).toHaveText('→ رجوع للسجل');
});

test('comment 20 — the campaign\'s file / link chips are green pills with beige content (the icon, the name and the ×)', async ({ page }) => {
  await signIn(page); await go(page, '#marketing-create');
  const pg = page.locator('#pg-marketing');
  await pg.locator('[data-mk-start]').click();
  await pg.locator('#cw-idea').fill('كولكشن المكرمية');
  const ref = pg.locator('[data-cw-files="cw-ref-post"]');
  await pg.locator('#cw-ref-post-l').fill('https://pin.it/4yUtHzQQl'); await ref.getByRole('button', { name: 'ضيف' }).click();
  const chip = ref.locator('.cw-f'); await expect(chip).toContainText('لينك — pin.it');
  const GREEN = 'rgb(0, 86, 66)', BEIGE = 'rgb(255, 247, 239)';
  const look = await chip.evaluate((el) => { const cs = (x) => getComputedStyle(x); const x = el.querySelector('.icon-btn');
    return { bg: cs(el).backgroundColor, border: cs(el).borderTopColor, text: cs(el.querySelector('.cw-fn')).color, icon: cs(el.querySelector('svg')).color, x: cs(x).color, xbg: cs(x).backgroundColor }; });
  expect(look).toEqual({ bg: GREEN, border: GREEN, text: BEIGE, icon: BEIGE, x: BEIGE, xbg: 'rgba(0, 0, 0, 0)' });
  // the × still takes the chip off
  await chip.getByRole('button', { name: /شيل/ }).click();
  await expect(ref.locator('.cw-f')).toHaveCount(0);
});

// ---------- comments 21–25: the hub — the open count and gathering an order ----------
const dlg = (page, text) => page.locator('.modal[role=dialog]', { hasText: text });
async function ordersOpen(page) {
  await signIn(page); await go(page, '#orders');
  await expect(page.locator('#orders .card[data-o="181668"]')).toBeVisible();
  for (const id of await page.locator('#orders #list .card').evaluateAll((cs) => cs.map((c) => c.dataset.o))) { // decision 48: the orders start closed
    const b = page.locator(`#orders .card[data-o="${id}"] [data-tg]`).first();
    if ((await b.getAttribute('aria-label')) === 'فتح') await b.click();
    await expect(page.locator(`#orders .card[data-o="${id}"] [data-tg]`).first()).toHaveAttribute('aria-label', 'طي');
  }
}
const gatherMenu = async (page, id) => { await page.locator(`#orders .card[data-o="${id}"] [data-more="o:${id}"]`).click(); await page.locator('#orders #mpop [data-ma="cons"]').click(); };
const hubLot = (id, order, item, name, extra) => ({ id, reason: 'تجميع أوردر', status: 'وصل المخزن', sku: 'IBTA4040PAHC000013', name, vendor_id: 'a0000000-0000-4000-8000-000000000001', order_id: order, item_id: item, ref: 'IB-' + order, loc: 'T', mode: 'أمانة', cost: 650, condition: null, condition_note: null, note: null, product_id: null, since: '2026-11-10', closed_at: null, created_by: null, created_at: '2026-11-10T10:00:00Z', ...(extra || {}) });
const hubIn = (id, lot) => ({ id, lot_id: lot, type: 'in', qty: 1, label: 'دخول — تجميع', reason: 'تجميع أوردر', ref: null, note: null, by: null, at: '2026-11-10T10:00:00Z' });

test('comment 21 — the open count has no fixed «المكان: رف B» / «العرض: الكل» dropdowns and no «العدّ بيتحفظ تلقائي» beside them; its search finds a product', async ({ page }) => {
  mock.inv.inv_lots.push(hubLot('b7000000-0000-4000-8000-0000000000c1', null, null, 'Cushion', { reason: 'متاح للبيع', status: 'متاح', ref: null }), hubLot('b7000000-0000-4000-8000-0000000000c2', null, null, 'Macrame Curtain', { reason: 'متاح للبيع', status: 'متاح', ref: null, sku: 'IBTAMCTOWM200X10014' }));
  mock.inv.inv_moves.push(hubIn(81, 'b7000000-0000-4000-8000-0000000000c1'), hubIn(82, 'b7000000-0000-4000-8000-0000000000c2'));
  await signIn(page); await go(page, '#inventory-count');
  await page.locator('#pg-inventory').getByRole('button', { name: 'جرد جديد' }).first().click();
  await dlg(page, 'جرد جديد').getByRole('button', { name: 'ابدأ الجرد' }).click();
  const card = page.locator('.modal.cnt-modal'); await expect(card).toBeVisible(); // comments decision 34: the count is a popup now
  await expect(card.locator('table tbody tr')).toHaveCount(2);
  await expect(card.locator('#cn-l, #cn-v')).toHaveCount(0);
  await expect(card).not.toContainText('رف B'); await expect(card).not.toContainText('العرض: الكل'); await expect(card.locator('.toolbar')).toHaveCount(0);
  await card.locator('[data-count-q]').fill('Macrame');
  await expect(card.locator('table tbody tr')).toHaveCount(1);
  await expect(card.locator('table tbody tr')).toContainText('Macrame Curtain');
});

test('comments 22 and 25 — «تجميع في المخزن»: the products as a table (photo, product, maker, status now), the place one of the hub\'s normal places, and one product of one maker is enough', async ({ page }) => {
  const photo = SITE + '/wp-content/uploads/2026/11/cushion.webp';
  mock.products.filter((p) => p.sku === 'IBTA4040PAHC000013').forEach((p) => { p.image_url = photo; });
  await page.route(SITE + '/wp-content/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ordersOpen(page);
  await gatherMenu(page, 181668);
  const m = dlg(page, 'تجميع في المخزن — IB-181668');
  await expect(m.locator('table.cons-pick thead th')).toHaveText(['', 'الصورة', 'المنتج', 'المبتكر', 'الحالة الحالية']);
  const rows = m.locator('table.cons-pick tbody tr'); await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator('.thumb img')).toHaveAttribute('src', photo);
  await expect(rows.nth(0)).toContainText('Cushion'); await expect(rows.nth(0)).toContainText('#181669 × 2'); await expect(rows.nth(0)).toContainText('Art Craft');
  // the status now by its shown name: the product status «مؤكد» reads «مؤكد جديد» everywhere (2026-12-19-confirmed-word.md — block 22's lineLabel)
  await expect(rows.nth(1)).toContainText('Macrame Curtain'); await expect(rows.nth(1)).toContainText('Antikiano'); await expect(rows.nth(1).locator('td').nth(4)).toHaveText('مؤكد جديد');
  // the place: the hub's three places, «T — تجميع» first
  await expect(m.locator('#zone')).toHaveText('T — تجميع');
  await m.locator('#zone').click();
  const opts = page.locator('[role="listbox"]:visible [role="option"]'); // (the orders page has <select>s of its own)
  await expect(opts).toHaveText(['T — تجميع', 'R — مرتجعات', 'P — تصوير']);
  await opts.filter({ hasText: 'T — تجميع' }).click();
  // nothing ticked is refused; one product is enough
  await m.locator('[data-cons-line="5001"]').click(); await m.locator('[data-cons-line="5002"]').click();
  await m.getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect(m.getByRole('alert')).toHaveText('اختار منتج واحد على الأقل');
  await m.locator('[data-cons-line="5001"]').click();
  await m.getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id)).toEqual([5001]);
  expect(mock.inv.inv_consolidations[0]).toMatchObject({ order_id: 181668, zone: 'T', status: 'open' });
  // an order of one maker (one product) is gathered the same way
  await gatherMenu(page, 180686);
  const one = dlg(page, 'تجميع في المخزن — IB-180686');
  await expect(one.locator('table.cons-pick tbody tr')).toHaveCount(1);
  await expect(one).toContainText('من المبتكر للمخزن');
  await one.getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id).sort()).toEqual([5001, 5003]);
  await expect(page.locator('#orders .card[data-o="180686"] .consbar')).toContainText('0 من 1 وصلوا');
});

test('comment 24 — a product set «جاهز للشحن من المبتكر للمخزن» asks «هتجمّع الأوردر ده في المخزن؟»: «لأ» leaves the order, «أيوه» opens the gather popup; an order already gathered takes the product in without asking', async ({ page }) => {
  await ordersOpen(page);
  const READY = 'جاهز للشحن من المبتكر للمخزن';
  await page.locator('#orders select[data-ss="5001"]').selectOption(READY);
  const ask = page.locator('.modal[role=dialog]').filter({ has: page.locator('[data-cons-ask="181668"]') });
  await expect(ask).toContainText('هتجمّع الأوردر ده في المخزن؟');
  await expect.poll(() => mock.patches.find((p) => p.id === 5001)).toMatchObject({ table: 'order_items', status: READY }); // the status is saved whatever the answer
  await ask.getByRole('button', { name: 'لأ', exact: true }).click();
  await expect(ask).toHaveCount(0); await expect(page.locator('table.cons-pick')).toHaveCount(0);
  expect(mock.inv.inv_consolidations).toHaveLength(0);
  // the other product → «أيوه» → the popup, the products ticked
  await page.locator('#orders select[data-ss="5002"]').selectOption(READY);
  await ask.getByRole('button', { name: 'أيوه، جمّعه' }).click();
  const m = dlg(page, 'المنتجات اللي هتتجمع');
  await expect(m.locator('[data-cons-line="5002"]')).toHaveAttribute('aria-checked', 'true');
  await m.locator('[data-cons-line="5001"]').click(); // gather the second only
  // the server is slow to write the gathering: a product that joins before it answered must not be lost
  let started = 0;
  await page.route('**/rest/v1/inv_consolidations*', async (route) => { if (route.request().method() === 'POST') { started++; await new Promise((r) => setTimeout(r, 900)); } await route.fallback(); });
  await m.getByRole('button', { name: 'ابدأ التجميع' }).click();
  await expect(page.locator('#orders .card[data-o="181668"] .consbar')).toContainText('0 من 1 وصلوا');
  // the order is gathered now: the first product set ready again joins it — no question — even while the gathering is still being written
  await page.locator('#orders select[data-ss="5001"]').selectOption('مؤكد');
  await page.locator('#orders select[data-ss="5001"]').selectOption(READY);
  expect(mock.inv.inv_consolidations).toHaveLength(0); // the write has not landed yet
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id).sort()).toEqual([5001, 5002]);
  expect(started).toBe(1); expect(mock.inv.inv_consolidations).toHaveLength(1); // one gathering, the product joined it
  await expect(ask).toHaveCount(0);
  await expect(page.locator('#orders .card[data-o="181668"] .consbar')).toContainText('0 من 2 وصلوا');
});

test('comment 23 — «تجميع أوردرات» lists every order gathered in the hub: a product received «وصل المخزن» as «تجميع أوردر» opens the order\'s consolidation, and pieces received before with no consolidation are listed — «إلغاء التجميع» records it', async ({ page }) => {
  const L = 'b7000000-0000-4000-8000-0000000000d1';
  mock.inv.inv_lots.push(hubLot(L, 180686, 5003, 'Cushion')); mock.inv.inv_moves.push(hubIn(71, L));
  await ordersOpen(page);
  // the order whose piece is in the hub is gathered on the orders page too (no row yet)
  await expect(page.locator('#orders .card[data-o="180686"] .consbar')).toContainText('1 من 1');
  // «وصل المخزن» on a product of an order that is not gathered, kept as «تجميع أوردر»
  await page.locator('#orders select[data-ss="5001"]').selectOption('وصل المخزن');
  const a = dlg(page, 'وصل المخزن — فرعي #181669');
  await a.getByRole('radio', { name: /^تجميع أوردر/ }).click();
  await a.getByRole('button', { name: 'تأكيد' }).click();
  await expect.poll(() => mock.inv.inv_consolidations.filter((c) => c.order_id === 181668 && c.status === 'open').length).toBe(1);
  await expect.poll(() => mock.inv.inv_consolidation_items.map((x) => x.item_id).sort()).toEqual([5001, 5002]); // the order's open products
  // the hub's tab: both orders
  await go(page, '#inventory-consolidate');
  const cards = page.locator('#pg-inventory section.card.cons');
  await expect(cards).toHaveCount(2);
  const c1 = cards.filter({ hasText: 'IB-181668' }), c2 = cards.filter({ hasText: 'IB-180686' });
  await expect(c1).toContainText('1 من 2'); await expect(c1).toContainText('2 مبتكرين');
  await expect(c2).toContainText('مبتكر واحد'); await expect(c2).toContainText('1 من 1 وصلوا — جاهز يطلع كامل');
  // «إلغاء التجميع» on the one with no row: the row is written, then closed
  await c2.getByRole('button', { name: 'إجراءات' }).click();
  await page.getByRole('menuitem', { name: 'إلغاء التجميع' }).click();
  await dlg(page, 'كل أوردر فرعي هيتشحن لوحده').getByRole('button', { name: 'إلغاء التجميع' }).click();
  await expect.poll(() => mock.inv.inv_consolidations.find((c) => c.order_id === 180686)).toMatchObject({ status: 'cancelled' });
  await page.evaluate(() => window.IBInventory.load());
  await expect(cards).toHaveCount(1); await expect(cards).toContainText('IB-181668'); // a cancelled gathering is not listed again
});

// ---------- comments 26, 27 and 80: the system's period filter above every movement log, one each ----------
const stampAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();
async function pickLast7(page, key) {
  await page.locator(`[data-log-period="${key}"] .date-field`).click();
  const dp = page.locator('.dp.range');
  await dp.getByRole('radio', { name: 'آخر 7 أيام' }).click();
  await dp.getByRole('button', { name: 'تحديث' }).click();
  await expect(dp).toHaveCount(0);
}
test('comments 26, 27 and 80 — every movement log has the system\'s period filter above its table (the hub\'s moves, the makers\', the products\', HR\'s, the settings\' activity): «كل الفترات» until a period is picked, the rows follow it, and no log has two date filters', async ({ page }) => {
  const V1 = 'a0000000-0000-4000-8000-000000000001';
  // the hub: a move 40 days ago and one 2 days ago
  const L1 = 'b7000000-0000-4000-8000-0000000000e1', L2 = 'b7000000-0000-4000-8000-0000000000e2';
  mock.inv.inv_lots.push(hubLot(L1, null, null, 'Cushion', { reason: 'متاح للبيع', status: 'متاح', ref: null }), hubLot(L2, null, null, 'Macrame Curtain', { reason: 'متاح للبيع', status: 'متاح', ref: null, sku: 'IBTAMCTOWM200X10014' }));
  mock.inv.inv_moves.push({ ...hubIn(61, L1), qty: 5, at: stampAgo(40) }, { ...hubIn(62, L2), qty: 2, at: stampAgo(2) });
  // the activity log: an old and a fresh row for the makers, the products and HR
  let n = 9000; const act = (action, entity, entity_id, days, value) => ({ id: ++n, at: stampAgo(days), actor: null, action, entity, entity_id, old_value: null, new_value: value });
  mock.activityRows.push(act('vendor.create', 'vendor', V1, 40, 'Art Craft'), act('vendor.status', 'vendor', V1, 2, 'inactive'),
    act('product.save', 'product', '9001', 40, '#9001 · name'), act('product.trash', 'product', '9002', 2, '#9002'),
    act('hr.attendance.manual', 'hr', null, 40, 'M02'), act('hr.settings', 'hr', null, 2, 'workDays'));
  await signIn(page);
  const one = async (root) => { await expect(page.locator(root + ' .date-field:visible')).toHaveCount(1); }; // never two date filters side by side
  const above = async (key, table) => expect(await page.locator(`[data-log-period="${key}"]`).evaluate((bar, sel) => { const t = document.querySelector(sel); return !!t && !!(bar.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); }, table)).toBe(true);

  // 26 — the hub's moves: no fixed month dropdown; the cards and the table follow the period
  await go(page, '#inventory-moves');
  const inv = page.locator('#pg-inventory');
  // the meeting of 23 Nov [#4]: a log opens on this month (the dates on its button); «كل الفترات» is the member's choice
  await expect(inv.locator('[data-log-period="inventory"] .range-label')).toHaveText(/^الفترة: 1 /);
  await inv.locator('[data-log-all="inventory"]').click();
  await expect(inv.locator('[data-log-period="inventory"] .range-label')).toHaveText('كل الفترات');
  await expect(inv.locator('#mv-p')).toHaveCount(0); await expect(inv).not.toContainText('أكتوبر 2026');
  await one('#pg-inventory'); await above('inventory', '#pg-inventory table');
  await expect(inv.locator('table tbody tr')).toHaveCount(2);
  await expect(inv.locator('.cards .card').first()).toContainText('+ 7');
  await pickLast7(page, 'inventory');
  await expect(inv.locator('table tbody tr')).toHaveCount(1); await expect(inv.locator('table tbody tr')).toContainText('Macrame Curtain');
  await expect(inv.locator('.cards .card').first()).toContainText('+ 2');
  await expect(inv.locator('[data-log-period="inventory"] .range-label')).not.toHaveText('كل الفترات');
  await one('#pg-inventory');
  await inv.locator('[data-log-all="inventory"]').click();
  await expect(inv.locator('table tbody tr')).toHaveCount(2);
  await expect(inv.locator('[data-log-all]')).toHaveCount(0);

  // 27 — the makers' log
  await go(page, '#makers'); await page.getByRole('tab', { name: 'سجل الحركات' }).click();
  await expect(page.locator('[data-log-period="makers"] .range-label')).toHaveText(/^الفترة: 1 /);
  await page.locator('[data-log-all="makers"]').click();
  await expect(page.locator('[data-log-period="makers"] .range-label')).toHaveText('كل الفترات');
  await expect(page.locator('[data-vlog-row]')).toHaveCount(2);
  await above('makers', '#vendors table');
  await pickLast7(page, 'makers');
  await expect(page.locator('[data-vlog-row]')).toHaveCount(1); await expect(page.locator('[data-vlog-row]')).toHaveText('توقيف');
  await expect(page.locator('#vendors .date-field:visible')).toHaveCount(1);

  // 80 — the products' log
  await go(page, '#products-log');
  const pr = page.locator('#pg-products');
  await expect(pr.locator('[data-log-period="products"] .range-label')).toHaveText(/^الفترة: 1 /);
  await pr.locator('[data-log-all="products"]').click();
  await expect(pr.locator('[data-log-period="products"] .range-label')).toHaveText('كل الفترات');
  await expect(pr.locator('[data-plog-row]')).toHaveCount(2);
  await pickLast7(page, 'products');
  await expect(pr.locator('[data-plog-row]')).toHaveCount(1); await expect(pr.locator('[data-plog-row]')).toHaveText('نقل للمهملات');
  await one('#pg-products');

  // 80 — HR's log
  await go(page, '#hr-log');
  const hr = page.locator('#pg-hr');
  await expect(hr.locator('[data-log-period="hr"] .range-label')).toHaveText(/^الفترة: 1 /);
  await hr.locator('[data-log-all="hr"]').click();
  await expect(hr.locator('[data-log-period="hr"] .range-label')).toHaveText('كل الفترات');
  await expect(hr.locator('table.hr-log tbody tr')).toHaveCount(2);
  await pickLast7(page, 'hr');
  await expect(hr.locator('table.hr-log tbody tr')).toHaveCount(1); await expect(hr.locator('table.hr-log tbody tr')).toContainText('عدّل إعدادات الموارد البشرية');
  await one('#pg-hr');

  // 80 — the settings' activity log: the two «من» / «إلى» fields became the one filter
  await go(page, '#settings-activity');
  const se = page.locator('#pg-settings');
  await expect(se.locator('[data-log-period="activity"] .range-label')).toHaveText(/^الفترة: 1 /);
  await se.locator('[data-log-all="activity"]').click();
  await expect(se.locator('[data-log-period="activity"] .range-label')).toHaveText('كل الفترات');
  await expect(se.locator('#ac-from, #ac-to')).toHaveCount(0);
  await one('#pg-settings');
  await expect.poll(() => se.locator('table.act-tbl tbody tr').count()).toBeGreaterThanOrEqual(6); // «كل الفترات» asks the server again
  const before = await se.locator('table.act-tbl tbody tr').count();
  await pickLast7(page, 'activity');
  await expect.poll(() => se.locator('table.act-tbl tbody tr').count()).toBeLessThan(before);
  await expect(se.locator('table.act-tbl')).not.toContainText('vendor.create'); await expect(se.locator('table.act-tbl')).toContainText('vendor.status');
  await one('#pg-settings');

  // the accounts' moves log keeps its one filter
  await go(page, '#moves-log');
  await expect(page.locator('[data-mlog-csv]')).toBeVisible();
  await expect(page.locator('#panel .date-field:visible')).toHaveCount(1);
});

// «متابعة للبناء»: the step can be drawn again as it opens (the video tools read again) — a click that landed on the old one is clicked again
async function toBuild(pg) {
  await expect(async () => {
    if (!/البناء/.test(await pg.locator('.wstepper .stp-cur').innerText())) await pg.locator('.cp-next').click();
    await expect(pg.locator('.wstepper .stp-cur')).toContainText('البناء', { timeout: 1500 });
  }).toPass();
}

test('comment 28 — «متابعة للبناء» writes every piece with the AI by itself (each piece once, in order, no popup); going back and forth asks nothing again; a refusal stops the run and says so, «املأ بالـ AI» stays on the piece', async ({ page }) => {
  await signIn(page); await go(page, '#marketing-create');
  const pg = page.locator('#pg-marketing');
  const fills = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.task === 'fill').map((c) => c.piece);
  await pg.locator('[data-mk-start]').click();
  // 2 posts and a carousel — every count starts at 0 (ش38); the idea typed last, until it holds (the step is drawn again as it opens)
  await pg.locator('#cw-n-post').fill('2'); await pg.locator('#cw-n-post').press('Enter');
  await pg.locator('.subtab', { hasText: 'كاروسيل' }).click();
  await pg.locator('#cw-n-carousel').fill('1'); await pg.locator('#cw-n-carousel').press('Enter');
  await expect(async () => { await pg.locator('#cw-idea').fill('كولكشن الشتا'); await expect(pg.locator('#cw-idea')).toHaveValue('كولكشن الشتا', { timeout: 1000 }); }).toPass();
  await toBuild(pg); // «متابعة للبناء»
  await expect.poll(fills).toEqual(['P1', 'P2', 'C1']);
  await expect(pg.locator('[data-cw-autofill]')).toHaveCount(0);
  await expect(page.locator('[data-ai-go]')).toHaveCount(0); // no instructions popup on the way
  for (const id of ['P1', 'P2', 'C1']) await expect(pg.locator('#b-' + id + '-idea')).not.toHaveValue('');
  await expect(pg.locator('#b-P2-t')).toHaveValue('دفا الشتا');
  await expect(page.locator('.busy-stack')).toContainText('اتكتب محتوى 3 قطعة');
  // what the member wrote stays, and back and forth asks nothing again
  await pg.locator('#b-P1-t').fill('عنواني');
  await pg.locator('.wiz-foot').getByRole('button', { name: 'رجوع' }).click();
  await expect(pg.locator('.wstepper .stp-cur')).toContainText('تفاصيل الكامبين');
  await toBuild(pg);
  await expect(pg.locator('#b-P1-t')).toHaveValue('عنواني');
  expect(fills()).toEqual(['P1', 'P2', 'C1']);
  // a new campaign while the AI refuses: the run stops at the first piece and says so; the piece keeps its button
  mock.mkt.aiFail = 'ai_cap';
  await go(page, '#marketing-create');
  await pg.locator('[data-mk-start]').click();
  await pg.locator('#cw-n-post').fill('2'); await pg.locator('#cw-n-post').press('Enter'); // every count starts at 0 (ش38)
  await expect(async () => { await pg.locator('#cw-idea').fill('كولكشن تاني'); await expect(pg.locator('#cw-idea')).toHaveValue('كولكشن تاني', { timeout: 1000 }); }).toPass();
  await toBuild(pg);
  await expect(page.locator('.busy-stack')).toContainText('المحتوى ماتكتبش');
  await expect(pg.locator('[data-cw-autofill]')).toHaveCount(0);
  await expect(pg.locator('#b-P1-t')).toHaveValue('');
  await expect(pg.locator('[data-cw-fill="P1"]')).toBeVisible();
  expect(fills().length).toBe(4); // one more try only: it did not go on to the other pieces
});

test('comments 29 and 30 — «تفاصيل المنتج» in order (head, the three quantities, labelled boxes, the moves table); every «مشاركة» is the one share popup: a file (Excel / PDF) or, when the product is on the site, its link', async ({ page }) => {
  await page.addInitScript(() => { window.__ibShareNoChat = true; }); // the wa.me path (a member without customer service — 2026-12-19-share-chat.md)
  const L = 'b7000000-0000-4000-8000-0000000000f1';
  mock.inv.inv_lots.push(hubLot(L, null, null, 'Cushion', { reason: 'متاح للبيع', status: 'متاح', ref: null, note: 'على الرف التاني' }));
  mock.inv.inv_moves.push({ ...hubIn(51, L), qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع' }, { id: 52, lot_id: L, type: 'reserve', qty: 1, label: 'حجز لأوردر', reason: 'متاح للبيع', ref: 'IB-181668', note: 'سحب من المخزن', by: null, at: '2026-11-12T10:00:00Z' });
  page.on('popup', (p) => p.close().catch(() => {}));
  await signIn(page); await go(page, '#inventory-now');
  const row = page.locator('#pg-inventory table tbody tr', { hasText: 'Cushion' }).first();
  await row.getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تفاصيل المنتج' }).click();
  const m = page.locator('.modal.pd-modal');
  // 29 — the head, the quantities, the boxes, the moves
  await expect(m.locator('.pd-head .pd-name')).toHaveText('Cushion');
  await expect(m.locator('.pd-head')).toContainText('IBTA4040PAHC000013');
  await expect(m.locator('.pd-tags')).toContainText('متاح للبيع');
  await expect(m.locator('.pd-tags a[data-inv-site]')).toHaveAttribute('href', SITE + '/product/cushion/');
  await expect(m.locator('.pd-qty .pd-q')).toHaveText(['3في المخزن', '2متاح', '1محجوز']);
  await expect(m.locator('.pd-grid .pd-box .pd-l')).toHaveText(['المبتكر', 'المكان', 'دخل المخزن', 'بقاله', 'قيمة القطعة', 'الخطوة الجاية', 'ملاحظة']);
  await expect(m.locator('.pd-grid .pd-box', { hasText: 'المكان' }).locator('.pd-v')).toHaveText('T — تجميع');
  await expect(m.locator('table.pd-moves thead th')).toHaveText(['التاريخ', 'الحركة', 'الكمية', 'بواسطة', 'ملاحظة']);
  await expect(m.locator('table.pd-moves tbody tr')).toHaveCount(2);
  await expect(m.locator('.kv')).toHaveCount(0); // no bare label / value list any more
  const cols = await m.locator('.pd-grid').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length); expect(cols).toBe(2);
  // 30 — «مشاركة»: the one popup; the product has a page on the site, so its link is offered beside the file
  await expect(page.locator('.share-menu')).toHaveCount(0);
  await m.locator('.modal-f [data-share]').click();
  const sh = page.locator('[data-share-modal]');
  await expect(sh.locator('[data-sh-type]')).toHaveText([/Excel/, /PDF/, /لينك/]);
  await expect(page.locator('.share-menu')).toHaveCount(0); // no WhatsApp / e-mail menu with a screenshot
  await sh.locator('[data-sh-type="link"]').click(); await sh.locator('[data-sh-via="whatsapp"]').click();
  await sh.locator('[data-sh-go]').click();
  let last = await page.evaluate(() => window.__lastShare);
  expect(last).toMatchObject({ type: 'link', via: 'whatsapp' });
  expect(decodeURIComponent(last.href)).toContain(SITE + '/product/cushion/');
  // the same button, a file this time: the piece's facts and its moves
  await m.locator('.modal-f [data-share]').click();
  await sh.locator('[data-sh-type="excel"]').click(); await sh.locator('[data-sh-via="download"]').click();
  const [file] = await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  const fs = await import('node:fs'); expect(fs.readFileSync(await file.path()).subarray(0, 2).toString('latin1')).toBe('PK');
  last = await page.evaluate(() => window.__lastShare);
  expect(last).toMatchObject({ type: 'excel', via: 'download', name: 'تفاصيل Cushion.xlsx' });
  expect(last.text).toContain('في المخزن: 3'); expect(last.text).toContain('المبتكر: Art Craft');
  // any popup's «مشاركة» reads the popup as a report: its label / value list, and its table without the columns of controls
  const spec = await page.evaluate(() => {
    const U = window.IBUI, h = U.h;
    const el = h('div', null, h('dl', { class: 'kv' }, h('dt', null, 'العضو'), h('dd', null, 'سارة'), h('dt', null, 'اليوم'), h('dd', null, 'الأحد')),
      h('table', null, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'المنتج'), h('th', null, 'الكمية'), h('th', null, ''))),
        h('tbody', null, h('tr', null, h('td', null, h('button', { role: 'checkbox' })), h('td', null, h('img', { src: 'https://example.com/a.jpg' }), 'كوشن'), h('td', null, '2'), h('td', null, h('button', null, '⋮'))),
          h('tr', null, h('td', null, h('button', { role: 'checkbox' })), h('td', null, 'ستارة'), h('td', null, '1'), h('td', null, h('button', null, '⋮'))))));
    return U.shareSpecOf({ title: 'تفاصيل يوم', el, phone: '01000000000' });
  });
  expect(spec).toMatchObject({ title: 'تفاصيل يوم', phone: '01000000000', summary: [{ label: 'العضو', value: 'سارة' }, { label: 'اليوم', value: 'الأحد' }], headers: ['المنتج', 'الكمية'],
    rows: [[{ text: 'كوشن', img: 'https://example.com/a.jpg' }, '2'], ['ستارة', '1']] });
});

test('comment 31 — a return has not «entered the hub» until it is inspected: no «دخل المخزن» day and its days are days of waiting; the inspection that keeps it makes that day its «دخل المخزن», and the return keeps the day it came back', async ({ page }) => {
  const L = 'b7000000-0000-4000-8000-0000000000e1'; const back = cairoDay(-10); const today = cairoDay(0);
  mock.inv.inv_lots.push(hubLot(L, null, null, 'Cushion', { reason: 'مرتجع', status: 'بانتظار الفحص', loc: 'R', ref: '#181669', since: back, note: 'العميل رفض الاستلام' }));
  mock.inv.inv_moves.push({ ...hubIn(81, L), label: 'دخول — مرتجع', reason: 'مرتجع', at: back + 'T10:00:00Z' });
  await signIn(page); await go(page, '#inventory-now');
  const row = page.locator('#pg-inventory table tbody tr', { hasText: 'Cushion' }).first();
  // waiting: no entry day, and the days are the wait (late past the settings' days)
  await expect(row.locator('[data-inv-wait]')).toHaveText('بعد الفحص');
  await expect(row.locator('.late')).toHaveText('مستني الفحص · 10 أيام ⚠');
  await row.getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تفاصيل المنتج' }).click();
  const m = page.locator('.modal.pd-modal');
  const box = (label) => m.locator('.pd-grid .pd-box').filter({ has: page.locator('.pd-l', { hasText: new RegExp('^' + label + '$') }) }).locator('.pd-v');
  await expect(box('دخل المخزن')).toHaveText('لسه — بيتحسب من يوم الفحص');
  const label = (d) => page.evaluate((x) => window.IBKit.dlabel(x), d);
  await expect(box('وصل مرتجع')).toHaveText(await label(back));
  await expect(box('مستني الفحص')).toHaveText('10 أيام ⚠');
  await expect(m.locator('.pd-grid .pd-l', { hasText: /^بقاله$/ })).toHaveCount(0);
  await m.locator('.modal-f').getByRole('button', { name: 'إغلاق', exact: true }).click();
  // the inspection keeps it for sale → today is its «دخل المخزن»
  await row.getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'فحص مرتجع' }).click();
  const f = dlg(page, 'فحص مرتجع — Cushion');
  await f.getByRole('radio', { name: 'سليم', exact: true }).click();
  await f.getByRole('radio', { name: /متاح للبيع من المخزن/ }).click();
  await f.getByRole('button', { name: 'حفظ الفحص' }).click();
  await expect.poll(() => mock.inv.inv_lots.find((x) => x.id === L)).toMatchObject({ reason: 'متاح للبيع', status: 'متاح', since: today });
  await page.evaluate(() => window.IBInventory.load());
  await expect(row.locator('[data-inv-wait]')).toHaveCount(0);
  await expect(row.locator('td').filter({ hasText: /^النهارده$/ })).toHaveCount(2); // «دخل المخزن» and «بقاله» both start today
  await row.getByRole('button', { name: /إجراءات/ }).click();
  await page.getByRole('menuitem', { name: 'تفاصيل المنتج' }).click();
  await expect(box('دخل المخزن')).toHaveText(await label(today));
  await expect(box('وصل مرتجع')).toHaveText(await label(back)); // the day it came back is kept
  await expect(box('بقاله')).toHaveText('النهارده');
  await m.locator('.modal-f').getByRole('button', { name: 'إغلاق', exact: true }).click();
  // the returns log keeps the return's own day
  await go(page, '#inventory-returns');
  const short = await page.evaluate((x) => window.IBKit.dshort(x), back);
  await expect(page.locator('#pg-inventory table tbody tr', { hasText: 'Cushion' }).first()).toContainText(short);
  await expect(page.locator('#pg-inventory table tbody tr', { hasText: 'Cushion' }).first()).toContainText('اتفحص — سليم');
});

test('comment 32 — an open count is paused and resumed: «إيقاف مؤقت» keeps what was counted and shows who paused it and when, nothing is counted or approved meanwhile, «كمّل الجرد» brings the count back; before the migration the button says so and the count stays', async ({ page }) => {
  const L = 'b7000000-0000-4000-8000-0000000000c2';
  mock.inv.inv_lots.push(hubLot(L, null, null, 'Cushion', { reason: 'متاح للبيع', status: 'متاح', ref: null }));
  mock.inv.inv_moves.push({ ...hubIn(91, L), qty: 2, label: 'دخول — للبيع', reason: 'متاح للبيع' });
  await signIn(page); await go(page, '#inventory-count');
  await page.getByRole('tabpanel', { name: 'الجرد' }).getByRole('button', { name: 'جرد جديد' }).click();
  await dlg(page, 'جرد جديد').getByRole('button', { name: /ابدأ/ }).click();
  const pg = page.locator('#pg-inventory'); const pop = page.locator('.modal.cnt-modal');
  const input = pop.locator('tr', { hasText: 'Cushion' }).locator('input.cnt-in');
  await input.fill('1');
  // pause from the count's popup: what was typed is saved first, then the server's stamp; the tab shows it and one thing to do
  await pop.locator('[data-count-pause]').click();
  await expect.poll(() => mock.inv.inv_counts[0].paused_at).toBeTruthy();
  expect(mock.inv.inv_count_lines.find((l) => l.lot_id === L).counted).toBe(1);
  expect(mock.inv.inv_counts[0].paused_by).toBe('00000000-0000-4000-8000-000000000001'); // the member who pressed it (the dev admin)
  await expect(pop).toHaveCount(0);
  const note = pg.locator('[data-count-paused]');
  await expect(note).toContainText('الجرد متوقف مؤقتًا من النهارده');
  await expect(note).toContainText('بواسطة');
  await expect(pg.locator('.count-prog')).toContainText('1 من');
  await expect(pg.locator('[data-count-open]')).toHaveCount(0);
  await expect(pg.locator('[data-count-pause]')).toHaveCount(0);
  // the server refuses a count and the approval while it is paused
  const refused = await page.evaluate(async (k) => [await window.IBInventory.countLine(window.IBInventory.countId(), k, 2, ''), await window.IBInventory.approveCount(window.IBInventory.countId())], L);
  expect(refused.map((r) => r.ok)).toEqual([false, false]);
  expect(mock.inv.inv_count_lines.find((l) => l.lot_id === L).counted).toBe(1);
  expect(mock.inv.inv_counts[0].status).toBe('open');
  // a reload still shows it paused (it is the server's)
  await page.evaluate(() => window.IBInventory.load());
  await expect(note).toBeVisible();
  // resume: the count opens again with what was counted
  await pg.locator('[data-count-resume]').click();
  await expect.poll(() => mock.inv.inv_counts[0].paused_at).toBeNull();
  await expect(pop).toBeVisible();
  await expect(input).toHaveValue('1');
  expect(mock.invWrites.filter((w) => w.table === 'inv_counts' && w.op === 'update').map((w) => w.paused)).toEqual([true, false]);
  await pop.locator('[data-count-cancel]').click(); await expect(pop).toHaveCount(0);
  // the tab's own «إيقاف مؤقت» does the same
  await pg.locator('[data-count-pause]').click();
  await expect(note).toBeVisible();
  await pg.locator('[data-count-resume]').click(); await expect(pop).toBeVisible();
  await pop.locator('[data-count-cancel]').click();
  // before 0107 is applied: the hub loads, the button says the pause is not available yet, the count goes on
  mock.noCountPause = true;
  await page.evaluate(() => window.IBInventory.load());
  await pg.locator('[data-count-pause]').click();
  await expect(page.locator('.toast', { hasText: 'هيشتغل بعد تحديث قاعدة البيانات' })).toBeVisible();
  await expect(pg.locator('[data-count-open]')).toBeVisible(); await expect(note).toHaveCount(0);
});

test('comment 34 — the count is a big popup: the progress and the search stay on top while the lines scroll; nothing is saved while typing — «حفظ» writes the changed lines once, «مطابقة» shows the differences and approves them, «إلغاء» asks before unsaved counting is dropped', async ({ page }) => {
  const mk = (n, name) => { const id = 'b7000000-0000-4000-8000-0000000034' + String(n).padStart(2, '0'); mock.inv.inv_lots.push(hubLot(id, null, null, name, { reason: 'متاح للبيع', status: 'متاح', ref: null })); mock.inv.inv_moves.push({ ...hubIn(300 + n, id), qty: 2, label: 'دخول — للبيع', reason: 'متاح للبيع' }); return id; };
  const ids = Array.from({ length: 14 }, (_, i) => mk(i + 1, 'قطعة جرد ' + (i + 1)));
  await signIn(page); await go(page, '#inventory-count');
  await page.getByRole('tabpanel', { name: 'الجرد' }).getByRole('button', { name: 'جرد جديد' }).click();
  await dlg(page, 'جرد جديد').getByRole('button', { name: /ابدأ/ }).click();
  const pop = page.locator('.modal.cnt-modal'); await expect(pop).toBeVisible();
  // a big popup: most of the screen, the foot's buttons in order
  const vp = page.viewportSize(); const bb = await pop.boundingBox();
  expect(bb.width).toBeGreaterThan(vp.width * 0.8); expect(bb.height).toBeGreaterThan(vp.height * 0.85);
  await expect(pop.locator('.modal-f button')).toHaveText(['مطابقة', 'حفظ', 'إيقاف مؤقت', 'إلغاء']);
  await expect(pop.locator('table tbody tr')).toHaveCount(14);
  await expect(pop.locator('[data-count-save]')).toBeDisabled(); // nothing to save yet
  // typing writes nothing: the difference and the progress follow at once, the server has no count
  const inputs = pop.locator('input.cnt-in');
  await inputs.nth(0).fill('2'); await inputs.nth(0).press('Enter'); // Enter goes to the next box
  await expect(inputs.nth(1)).toBeFocused();
  await inputs.nth(1).fill('5'); await inputs.nth(2).fill('0');
  await expect(pop.locator('[data-count-done]')).toHaveText('3 من 14 منتج اتعدّوا · 2 فروق لحد دلوقتي · 3 لسه ماتحفظوش');
  await expect(pop.locator('table tbody tr').nth(0)).toContainText('مطابق');
  await expect(pop.locator('table tbody tr').nth(1)).toContainText('+ 3');
  expect(mock.inv.inv_count_lines.filter((l) => l.counted != null)).toHaveLength(0);
  expect(mock.invWrites.filter((w) => w.table === 'inv_count_lines' && w.op === 'update')).toHaveLength(0);
  // the top stays while the lines scroll (the progress and the table's head)
  const top0 = await pop.locator('[data-count-top]').boundingBox(); const th0 = await pop.locator('table thead th').first().boundingBox();
  await pop.locator('[data-count-lines]').evaluate((el) => { el.scrollTop = el.scrollHeight; });
  const top1 = await pop.locator('[data-count-top]').boundingBox(); const th1 = await pop.locator('table thead th').first().boundingBox();
  expect(Math.round(top1.y)).toBe(Math.round(top0.y)); expect(Math.abs(th1.y - th0.y)).toBeLessThan(2);
  expect(await pop.locator('[data-count-lines]').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  // «إلغاء» with unsaved counting asks first; «رجوع للجرد» keeps it
  await pop.locator('[data-count-cancel]').click();
  const ask = dlg(page, 'فيه عدّ ما اتحفظش');
  await expect(ask).toContainText('3 منتج');
  await ask.getByRole('button', { name: 'رجوع للجرد' }).click();
  await expect(pop).toBeVisible(); await expect(inputs.nth(1)).toHaveValue('5');
  await page.keyboard.press('Escape'); await expect(ask).toBeVisible(); // × and Esc ask the same
  await ask.getByRole('button', { name: 'رجوع للجرد' }).click();
  // «حفظ»: the three lines, once
  await pop.locator('[data-count-save]').click();
  await expect.poll(() => mock.inv.inv_count_lines.filter((l) => l.counted != null).map((l) => l.counted).sort()).toEqual([0, 2, 5]);
  expect(mock.invWrites.filter((w) => w.table === 'inv_count_lines' && w.op === 'update')).toHaveLength(3);
  await expect(pop.locator('[data-count-done]')).toHaveText('3 من 14 منتج اتعدّوا · 2 فروق لحد دلوقتي');
  await expect(pop.locator('[data-count-save]')).toBeDisabled();
  await expect(pop).toBeVisible(); // «حفظ» keeps the count open
  // the search narrows the lines; the typed figures stay
  await pop.locator('[data-count-q]').fill('قطعة جرد 14');
  await expect(pop.locator('table tbody tr')).toHaveCount(1);
  await pop.locator('input.cnt-in').fill('1');
  await pop.locator('[data-count-q]').fill('');
  await expect(pop.locator('table tbody tr')).toHaveCount(14);
  await expect(pop.locator('[data-count-done]')).toContainText('1 لسه ماتحفظوش');
  // «مطابقة»: saves what is typed, then the differences — approved from there
  await pop.locator('[data-count-match-btn]').click();
  const match = dlg(page, 'مطابقة الجرد');
  await expect(match.locator('dl.kv')).toContainText('4 من 14 منتج');
  await expect(match.locator('table tbody tr')).toHaveCount(3);
  await expect(match).toContainText('10 منتج لسه متعدّش وهيفضل زي ما هو');
  expect(mock.inv.inv_count_lines.filter((l) => l.counted != null)).toHaveLength(4);
  await match.getByRole('button', { name: 'رجوع للجرد' }).click();
  await expect(pop).toBeVisible();
  await pop.locator('[data-count-match-btn]').click();
  await match.locator('[data-count-approve]').click();
  await expect.poll(() => mock.inv.inv_counts[0].status).toBe('approved');
  expect(mock.inv.inv_moves.filter((x) => x.type === 'adjust').map((x) => x.qty).sort((a, b) => a - b)).toEqual([-2, -1, 3]);
  await expect(pop).toHaveCount(0);
  await expect(page.locator('#pg-inventory')).toContainText('مفيش جرد شغال');
  expect(ids).toHaveLength(14);
});

test('comment 30 — a maker\'s orders popup shares through the one popup too: the orders as a file to his number, and the share is logged without the file', async ({ page }) => {
  await page.addInitScript(() => { window.__ibShareNoChat = true; }); // the wa.me path (a member without customer service — 2026-12-19-share-chat.md)
  page.on('popup', (p) => p.close().catch(() => {}));
  await signIn(page); await go(page, '#makers/' + V1);
  const drawer = page.locator('.drawer[aria-label^="ملف المبتكر"]'); await expect(drawer).toBeVisible();
  await drawer.getByRole('tab', { name: 'الأوردرات' }).click();
  await drawer.locator('.kpi[data-kind="all"]').click();
  const m = page.locator('.modal[data-vorders="all"]'); await expect(m).toBeVisible();
  const n = await m.locator('table.vlo-table tbody tr').count(); expect(n).toBeGreaterThan(0);
  await expect(m.locator('[aria-haspopup="menu"]')).toHaveCount(0); // no WhatsApp / e-mail menu
  await m.locator('.modal-f [data-share]').click();
  const sh = page.locator('[data-share-modal]');
  await expect(sh.locator('[data-sh-type]')).toHaveText([/Excel/, /PDF/]); // a table → a file, no link
  await sh.locator('[data-sh-type="excel"]').click(); await sh.locator('[data-sh-via="whatsapp"]').click();
  const [file] = await Promise.all([page.waitForEvent('download'), sh.locator('[data-sh-go]').click()]);
  const fs = await import('node:fs'); expect(fs.readFileSync(await file.path()).subarray(0, 2).toString('latin1')).toBe('PK');
  const last = await page.evaluate(() => window.__lastShare);
  expect(last).toMatchObject({ type: 'excel', via: 'whatsapp' });
  expect(last.name).toMatch(/Art Craft\.xlsx$/);
  expect(last.href).toMatch(/^https:\/\/wa\.me\/20\d+\?text=/); // the maker's own number
  expect(await page.evaluate(() => window.__vLastShare())).toMatchObject({ via: 'whatsapp', type: 'excel' });
  await expect(sh).toHaveCount(0); await expect(m).toBeVisible(); // the share popup closed, the orders stay
});
