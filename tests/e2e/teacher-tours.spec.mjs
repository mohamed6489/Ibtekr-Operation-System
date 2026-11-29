import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «المعلم الذكي» (docs/superpowers/plans/2026-11-28-teacher.md): every tour walks from the dashboard to its last screen on the admin's
// system — each step's thing is on the screen and pressing it brings the next (the test presses what the member would). Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
async function signIn(page) {
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
async function walk(page, id) {
  // a settings tour that ended on «حفظ» leaves its change unsaved — dropped first, as the member would («تجاهل التغييرات»)
  await page.evaluate(() => { const d = document.querySelector('[data-set-discard]'); if (d) d.click(); });
  // (a URL already on #dashboard while another page shows — a replaceState — gets its hashchange by hand)
  await page.evaluate(() => { if (location.hash === '#dashboard') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = 'dashboard'; });
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  await page.evaluate(() => { document.querySelectorAll('.scrim').forEach((s) => s.remove()); });
  // the next tour starts once the dashboard is the page (CI 29 Nov — «step 2 of 6: nothing on the screen»): started while the last
  // tour's page (a settings sub-page) was still showing, its «افتح …» step passed by itself and the next one rang that page's thing,
  // which the dashboard then took away
  await page.waitForFunction(() => window.IBPages && window.IBPages.current === 'dashboard', null, { timeout: 5000 });
  const ok = await page.evaluate((x) => window.IBTour.start(x), id); if (!ok) return 'no tour';
  for (let k = 0; k < 14; k += 1) {
    let st = null;
    for (let t = 0; t < 40; t += 1) { st = await page.evaluate(() => window.IBTour._test.now()); if (st && (st.found || st.done)) break; await page.waitForTimeout(150); }
    if (!st) return 'stopped';
    if (st.done) { await page.evaluate(() => window.IBTour.stop()); return 'ok'; } // the last step was the member's own press («حذف» with «تراجع»)
    if (!st.found) return 'step ' + (st.i + 1) + ' of ' + st.n + ': nothing on the screen';
    if (st.end) { await page.evaluate(() => window.IBTour.stop()); return 'ok'; }
    await page.evaluate(() => { const el = window.IBTour._test.el(); el.scrollIntoView({ block: 'center' }); el.click(); });
    await page.waitForTimeout(450);
  }
  await page.evaluate(() => window.IBTour.stop()); return 'too many steps';
}

test('every tour reaches its last screen, step by step, on the admin\'s system', async ({ page }) => {
  test.setTimeout(240000);
  // the things a tour walks through: a pending withdrawal, an expense, a campaign, a piece in the hub
  const V1 = 'a0000000-0000-4000-8000-000000000001'; const L1 = 'b7000000-0000-4000-8000-000000000001';
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const mock = await installSupabaseMock(page, { tickets: [{ id: 1, type: 'internal', title: 'طلب', description: '', priority: 'normal', assignee_role: 'مدير النظام', status: 'open' }],
    dokanBalances: [{ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-10-27T10:00:00Z' }],
    dokanWithdrawals: [{ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: '2026-10-27T10:00:00Z' }],
    invLots: [{ id: L1, reason: 'متاح للبيع', status: 'متاح', sku: 'IBT-AR-0999', name: 'سلة كروشيه', vendor_id: V1, loc: 'A', cost: 260, mode: 'أمانة' }],
    invMoves: [{ lot_id: L1, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع' }],
    mktCampaigns: [{ id: 'c0000000-0000-4000-8000-000000000001', name: 'كولكشن الشتا', goal: 'منتج جديد', step: 2, state: { w: { idea: 'كولكشن الشتا' } } }],
    // the settings' tours (2026-11-29-settings-chat.md): a linked platform (to pause / unlink) and the alerts' tree with a rule
    vault: { resend: JSON.stringify({ key: 're_test_key_123456', from: 'alerts@example.test' }) },
    // phase 2: a quick action (to edit / delete) and an assistant the admin added (to archive)
    quickActions: [{ id: '9a000000-0000-4000-8000-000000000001', name: 'أوردرات مستنية تأكيد', link: '#orders', icon: 'link', scope: 'all', role_id: null, owner: null, active: true, sort: 1 }],
    mktAiAgentsMore: [{ id: 'c_0000000001', name: 'مساعد المنتجات', icon: 'package', perm: 'products.view', sees: ['products'], role: null, builtin: false }],
    notifTree: { sections: [{ id: 'e0000000-0000-4000-8000-000000000001', parent_id: null, name: 'الأوردرات', sort: 0 }, { id: 'e0000000-0000-4000-8000-000000000002', parent_id: 'e0000000-0000-4000-8000-000000000001', name: 'متأخرة', sort: 0 }],
      rules: [{ id: 'e0000000-0000-4000-8000-000000000101', section_id: 'e0000000-0000-4000-8000-000000000002', name: 'أوردرات متأخرة', element: 'orders', type: 'delay', state: 'late', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], mode: 'single', conds: [] }] } });
  mock.acc.acc_expenses.push({ id: 90, on_date: day, direction: 'withdraw', category: 'المصروفات', beneficiary: 'إيجار', beneficiary_other: true, amount: 900, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: day + 'T08:00:00Z', voided_at: null });
  await signIn(page);
  const ids = await page.evaluate(() => window.IBTourSteps.ids());
  const res = {};
  for (const id of ids) res[id] = await walk(page, id);
  const bad = Object.entries(res).filter(([, v]) => v !== 'ok');
  expect(bad, JSON.stringify(res, null, 1)).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});
