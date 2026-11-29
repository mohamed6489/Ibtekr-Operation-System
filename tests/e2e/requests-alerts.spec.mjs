import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { hrToday } from './hr-mock.mjs';

// Safwat 29 Nov (docs/superpowers/plans/2026-11-29-requests-alerts.md): «الادرة هيا الادمن - و اقدر اقبل طلب لنفسي» (decision 1) · «ف البروفايل
// ف طلبات الفريق اقدر اغير حالة الطلب من برة في دروب داون — و التيكت كله اقدر ادوسي ف اي حتة افتحه — و اضافة ال 3 نقط علي الشمال» (decision 2) ·
// «ف التنبيهات اي طلب سحب … يكون فيه زر تفاصيل الطلب يفتحلي بوب اب التفاصيل و اقدر اخد اكشن منه» (decision 3) · «لما ادوس افتح في صفحة
// الاوردارات - يوديني علي صفحة الاودرارت و متلفترة بالاوردر ده اكني عامل عليه سيرش» (decision 4) · «الدروب داونز ال space اللي جمب السهم مش نفس
// ال space الناحية التانية» (decision 5). Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const V1 = 'a0000000-0000-4000-8000-000000000001'; // Art Craft
const M1 = '00000000-0000-4000-8000-0000000007a1'; const S1 = '00000000-0000-4000-8000-0000000007a2';
const M2 = '00000000-0000-4000-8000-0000000007b1'; const S2 = '00000000-0000-4000-8000-0000000007b2';
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'المبتكرين', sort: 0 }, { id: S1, parent_id: M1, name: 'طلبات السحب', sort: 0 },
    { id: M2, parent_id: null, name: 'الأوردرات', sort: 1 }, { id: S2, parent_id: M2, name: 'غير مؤكدة', sort: 0 }],
  rules: [{ id: 'r1', section_id: S1, name: 'طلب سحب', element: 'makers', type: 'accounts', state: 'withdraw', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] },
    { id: 'r2', section_id: S2, name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'] }],
};
const iso = (min) => new Date(Date.now() - min * 60000).toISOString();
let mock = null; let pageErrors = [];
test.beforeEach(() => { test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)'); });
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
}
const addDays = (d0, n) => { const d = new Date(d0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const workday = (n) => { let d = addDays(hrToday(), n); while ([5, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = addDays(d, 1); return d; };
const hrStatus = (id) => (mock.hr.requests.find((r) => 'HR-' + String(r.id).padStart(4, '0') === id) || {}).status;
// the arrow's drawn part is the middle half of its 16px icon (chevD: x 6 → 18 of 24): the air beside it counts with the padding
const gaps = (loc) => loc.evaluate((b) => { const r = b.getBoundingClientRect(); const ic = b.querySelector(':scope > .ic').getBoundingClientRect(); const v = b.querySelector(':scope > .val, :scope > .ph').getBoundingClientRect();
  return { arrow: Math.round(ic.left + ic.width / 4 - r.left), text: Math.round(r.right - v.right) }; });

test('decisions 1 and 2: the admin answers his own leave from its row in «ملفي › طلباتي» — the status a menu in the row, «⋮» at the row\'s end, a press elsewhere opens it over «ملفي»', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  await signIn(page);
  const a = await page.evaluate((d) => window.IBHR.request({ type: 'إجازة عارضة', from: d, to: d, note: '' }), workday(9));
  expect(a.ok).toBe(true); expect(a.ticket).toMatch(/^TKT-\d{4}$/);
  await expect.poll(() => page.evaluate((k) => { const r = (window.IBHR.data.requests || []).find((x) => x.id === k); return !!(r && r.ticket && window.IBTickets.get(r.ticket)); }, a.id)).toBe(true);
  await page.evaluate(() => { location.hash = 'profile-requests-all'; });
  const row = page.locator('#pg-profile [data-my-req="' + a.ticket + '"]'); await expect(row).toBeVisible();
  // «⋮» is the row's last cell, with the request's actions
  const more = row.locator('td.act-col button[aria-label="المزيد"]'); await expect(more).toBeVisible();
  expect(await row.evaluate((tr) => tr.lastElementChild.classList.contains('act-col'))).toBe(true);
  await more.click(); await expect(page.locator('[role=menu]', { hasText: 'نسخ رابط الطلب' })).toBeVisible();
  await more.click(); await expect(page.locator('[role=menu]', { hasText: 'نسخ رابط الطلب' })).toHaveCount(0);
  expect(await page.evaluate(() => !!document.querySelector('.drawer-h'))).toBe(false); // the menu never opened the request
  // his own request: he decides it (the admin) — its own states in the row's menu
  const trig = row.locator('.tk-row-ctl button[data-req-state="open"]'); await expect(trig).toBeVisible();
  await trig.click();
  await expect(page.locator('.tk-st-menu .tk-st-l')).toHaveText(['مفتوح', 'مقبول', 'مرفوض']);
  await page.locator('.tk-st-menu [data-tk-st="yes"]').click();
  await expect.poll(() => hrStatus(a.id)).toBe('موافق');
  await expect(row.locator('[data-req-state="yes"]')).toHaveText('مقبول');
  await expect(row.locator('button[data-req-state]')).toHaveCount(0); // decided: read only
  // a press anywhere else in the row opens it — its drawer over «ملفي», the address stays
  const hash = await page.evaluate(() => location.hash);
  await row.locator('td').nth(1).click();
  await expect(page.locator('.drawer-h [data-req-state="yes"]')).toHaveText('مقبول');
  expect(await page.evaluate(() => location.hash)).toBe(hash);
  await expect(page.locator('#pg-profile')).toBeVisible();
});

test('decision 1: the admin\'s own waiting leave — «موافقة» / «رفض» in its drawer and in the HR page\'s details', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  await signIn(page);
  const a = await page.evaluate((d) => window.IBHR.request({ type: 'إجازة عارضة', from: d, to: d, note: 'تجربة' }), workday(12));
  expect(a.ok).toBe(true);
  await expect.poll(() => page.evaluate((k) => { const r = (window.IBHR.data.requests || []).find((x) => x.id === k); return !!(r && r.ticket && window.IBTickets.get(r.ticket)); }, a.id)).toBe(true);
  await page.evaluate((c) => { location.hash = 'tickets/' + c; }, a.ticket);
  await expect(page.locator('.drawer-h button[data-req-state="open"]')).toBeVisible(); // his own: the menu is his
  await page.keyboard.press('Escape');
  await page.evaluate(() => { location.hash = 'hr'; });
  const wait = page.locator('#pg-hr .card', { hasText: 'مستني قرار' }); await expect(wait).toBeVisible();
  await wait.locator('tbody tr', { hasText: a.id }).click();
  const det = page.locator('.modal[role=dialog]', { hasText: 'تفاصيل طلب ' + a.id }); await expect(det).toBeVisible();
  await expect(det.getByRole('button', { name: 'موافقة' })).toBeVisible();
  await det.getByRole('button', { name: 'موافقة' }).click();
  await expect.poll(() => hrStatus(a.id)).toBe('موافق');
});

test('decision 2: the team requests\' table — the status a menu in the row, «⋮» last with the request\'s actions, a press elsewhere opens it', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { tickets: [{ id: 1, type: 'internal', title: 'الطابعة مش شغالة', description: 'الطابعة اللي في المخزن', priority: 'normal', assignee_role: 'مدير النظام', status: 'open' }] });
  await signIn(page, 'tickets');
  await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click();
  const row = page.locator('#tickets tr[data-id="TKT-0001"]'); await expect(row).toBeVisible();
  await expect(page.locator('#tickets thead th.act-col')).toHaveAttribute('aria-label', 'إجراءات');
  await row.locator('.tk-row-ctl button[data-tk-status="open"]').click();
  await page.locator('.tk-st-menu [data-tk-st="in_progress"]').click();
  await expect.poll(() => mock.tickets.find((t) => t.id === 1).status).toBe('in_progress');
  await expect(row.locator('[data-tk-status="in_progress"]').first()).toBeVisible();
  expect(await page.evaluate(() => !!document.querySelector('.drawer-h'))).toBe(false);
  // «⋮» → «تغيير الأولوية» (its own popup) — and decision 5 on the kit's dropdown there: the space by the arrow = the space by the words
  await row.locator('td.act-col button[aria-label="المزيد"]').click();
  await page.locator('[role=menu] [role=menuitem]', { hasText: 'تغيير الأولوية' }).click();
  const f = page.locator('.modal[role=dialog]', { hasText: 'تغيير الأولوية' }); await expect(f).toBeVisible();
  const g = await gaps(f.locator('#e-prio')); expect(Math.abs(g.arrow - g.text), JSON.stringify(g)).toBeLessThanOrEqual(1);
  await f.locator('#e-prio').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'عاجل' }).first().click();
  await f.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.tickets.find((t) => t.id === 1).priority).toBe('urgent');
  await row.locator('td.ttl').click();
  await expect(page.locator('.drawer-h')).toContainText('الطابعة مش شغالة');
});

test('decision 3: a withdrawal request\'s alert — «تفاصيل الطلب» opens the request\'s own popup (the makers\' «تقرير مختصر» on its box) with «موافقة» / «رفض»', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)),
    dokanBalances: [{ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-10-27T10:00:00Z' }],
    dokanWithdrawals: [{ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: '2026-10-27T10:00:00Z' }] });
  mock.alerts = [{ id: 901, at: iso(3), kind: 'rule:makers.accounts', title: 'طلب سحب — Art Craft', body: 'Art Craft طلب سحب 1,200 ج.م', role_id: null, user_id: ADMIN_ID, entity: 'accounts-makers', entity_id: 'wd:501',
    read_at: null, rule_id: 'r1', section_id: S1, hide_at: null, meta: { lv: 'important', g: 'vendor', gid: V1, gname: 'Art Craft', sk: 'withdraw', sm: '1,200 ج.م' } }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  await page.locator('.notif-btn').click();
  const bell = page.locator('.menu.notif'); await bell.locator('.ntf-nav-item', { hasText: 'المبتكرين' }).click();
  await bell.locator('.ntf-item').first().click();
  const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible();
  await expect(ap.locator('[data-ap-act="withdraw"]')).toHaveText('تفاصيل الطلب');
  await expect(ap.locator('[data-ap-act="page"]')).toBeVisible(); // its page too, by its own button
  await ap.locator('[data-ap-act="withdraw"]').click();
  const brief = page.locator('.modal.vb-modal'); await expect(brief).toBeVisible();
  await expect(brief).toContainText('تقرير مختصر — Art Craft');
  await expect(brief).toContainText('طلب السحب #501 بمبلغ 1,200.00 ج.م على Dokan — توافق عليه دلوقتي؟');
  await expect(brief.locator('[data-vb-approve]')).toBeVisible();
  // decision 5 on a native dropdown: the same arrow on the same padding as the kit's
  const st = await brief.locator('[data-vb-acc]').evaluate((s) => { const c = getComputedStyle(s); return [c.appearance, c.paddingRight, c.paddingLeft, /svg/.test(c.backgroundImage)]; });
  expect(st).toEqual(['none', '12px', '32px', true]);
  expect([mock.approvals.length, mock.rejects.length]).toEqual([0, 0]); // only its buttons write
  await expect(page).toHaveURL(/#dashboard/);
});

test('decision 4: «افتح في صفحة الأوردرات» from an order\'s alert — the orders page filtered on that order, its number in the search', async ({ page }) => {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
  mock.alerts = [{ id: 902, at: iso(5), kind: 'rule:orders.confirm', title: 'أوردر غير مؤكد — IB-180656', body: 'غير مؤكد · عمره 2 يوم', role_id: null, user_id: ADMIN_ID, entity: 'orders/180656', entity_id: 'o:1',
    read_at: null, rule_id: 'r2', section_id: S2, hide_at: null }];
  mock.alertReads = [];
  await signIn(page, 'dashboard');
  const openIt = async () => {
    await page.locator('.notif-btn').click();
    const bell = page.locator('.menu.notif'); await bell.locator('.ntf-nav-item', { hasText: 'الأوردرات' }).click();
    await bell.locator('.ntf-item', { hasText: 'IB-180656' }).click();
    const ap = page.locator('.modal[data-alert-popup]'); await expect(ap).toBeVisible(); return ap;
  };
  // from the alert's first screen: straight to the page — no «روح للصفحة» step in between
  let ap = await openIt();
  await ap.locator('[data-ap-act="orders-page"]').click();
  await expect(ap).toHaveCount(0); await expect(page).toHaveURL(/#orders/);
  await expect(page.locator('#gq')).toHaveValue('180656');
  await expect(page.locator('#orders #oq')).toHaveValue('180656');
  await expect(page.locator('#orders #cn')).toHaveText('1');
  await expect(page.locator('#orders #list .card')).toHaveCount(1);
  // … and from the order's details inside the popup
  await page.evaluate(() => { location.hash = 'dashboard'; });
  ap = await openIt();
  await ap.locator('[data-ap-act="order"]').click(); await expect(ap.locator('[data-ap-view="order"]')).toContainText('IB-180656');
  await ap.locator('[data-ap-act="orders-page"]').click();
  await expect(ap).toHaveCount(0); await expect(page).toHaveURL(/#orders/);
  await expect(page.locator('#orders #oq')).toHaveValue('180656');
  await expect(page.locator('#orders #list .card')).toHaveCount(1);
});
