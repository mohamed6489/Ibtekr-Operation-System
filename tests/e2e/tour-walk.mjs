import { expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';
import { AR_SEED } from './ar-mock.mjs';

// The teacher's tours walked as a member would (tests/e2e/teacher-tours.spec.mjs and dec1-phase5.spec.mjs): each step's thing is on the
// screen and doing it brings the next — presses, a field the tour rings filled, rows ticked, a card looked at («التالي»). Nothing here
// is the app's: the walker only does what the tip asks for.
export { LIVE };
export const ADMIN = 'admin.dev@ibtekr.local';
export async function signIn(page, who) {
  await page.goto('/'); await page.fill('#lg-id', who || ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await expect(page.locator('#root')).toBeVisible();
}
const now = (page) => page.evaluate(() => window.IBTour._test.now());
// a value the member would type in the field the tour rings (by its type, its label, its placeholder)
async function fillRinged(page) {
  const h = await page.evaluateHandle(() => window.IBTour._test.el());
  const el = h.asElement(); if (!el) return 'none';
  const info = await el.evaluate((c) => {
    const R = c.getRootNode ? c.getRootNode() : document; const l = c.id && R.querySelector ? R.querySelector('label[for="' + c.id + '"]') : null;
    const f = c.closest('.field'); const lab = ((l && l.textContent) || (f && f.querySelector('label') && f.querySelector('label').textContent) || c.getAttribute('aria-label') || c.getAttribute('placeholder') || '');
    return { tag: c.tagName, cls: c.className || '', type: c.getAttribute('type') || '', mode: c.getAttribute('inputmode') || '', ph: c.getAttribute('placeholder') || '', lab, role: c.getAttribute('role') || '' };
  });
  if (/(^|\s)select(\s|$)/.test(info.cls) && info.tag === 'BUTTON') { // the kit's dropdown: open it, take its first option
    await el.click(); await page.waitForTimeout(200);
    if (process.env.TOUR_DEBUG) console.log('select pop', await page.evaluate(() => { const p = [...document.querySelectorAll('.menu, .mp-list, [data-popover-root] .menu')].filter((x) => x.getBoundingClientRect().width > 1).pop(); return p ? p.outerHTML.slice(0, 700) : 'none'; }));
    const opt = page.locator('[role="option"]:visible').first(); const tick = page.locator('.mp-list [role="menuitemcheckbox"]:visible, .mp-list [role="checkbox"]:visible').first(); // a list, or a multi-pick's ticks
    if (await opt.count()) await opt.click(); else if (await tick.count()) { await tick.click(); await page.keyboard.press('Escape'); } else await page.keyboard.press('Escape');
    await page.waitForTimeout(250); return 'select';
  }
  if (info.tag === 'LABEL') { await page.evaluate(() => window.IBTour._test.next()); return 'skip-file'; }
  if (info.role === 'checkbox') { await el.click(); return 'tick'; }
  if (info.tag === 'SELECT') { await el.evaluate((c) => { const o = [...c.options].find((x) => x.value); if (o) { c.value = o.value; c.dispatchEvent(new Event('change', { bubbles: true })); } c.blur(); }); return 'native'; }
  // a box already holding something, the member's focus in it (a Tab landed there): he leaves it — the ring goes to the next
  if ((info.tag === 'INPUT' || info.tag === 'TEXTAREA') && (await el.evaluate((c) => !!String(c.value || '').trim()))) { await el.evaluate((c) => c.blur()); await page.waitForTimeout(120); return 'left'; }
  if (info.tag !== 'INPUT' && info.tag !== 'TEXTAREA') { if (process.env.TOUR_DEBUG) console.log('odd field', JSON.stringify(info)); await page.evaluate(() => window.IBTour._test.next()); return 'skip-odd'; }
  const L = info.lab + ' ' + info.ph;
  const day = cairoDay().split('-').reverse().join('/');
  const v = info.type === 'email' || /إيميل|الايميل|email/i.test(L) ? 'tour.test@example.test' : info.type === 'tel' || /موبايل|تليفون|هاتف|واتساب|رقم التواصل/.test(L) ? '01012345678'
    : info.type === 'password' ? 'Tour-Pass-2026!' : info.type === 'url' || /لينك|رابط|url/i.test(L) ? 'https://example.test/x' : /dd\/mm|yyyy/.test(info.ph) ? day
      : /نسبة|%/.test(L) ? '20' : /أيام|يوم|المدة|مدة/.test(L) ? '7' : info.type === 'number' || /numeric|decimal/.test(info.mode) || /مبلغ|سعر|كمية|الكمية|عدد|أيام|المدة|الرصيد|رسوم/.test(L) ? '150'
        : /slug/i.test(L) ? 'tour-test' : /SKU|كود/i.test(L) ? 'TST' : /الإنجليزي|English|EN\b/i.test(L) ? 'Tour Test' : 'تجربة الشرح';
  // a words box («اكتب كلمة ودوس Enter» — the auto-reply's keywords): the member presses Enter, as its placeholder says
  if (/Enter/.test(info.ph)) { await el.fill(v); await el.press('Enter'); await page.waitForTimeout(200); return 'typed'; }
  await el.fill(v); await el.press('Tab'); await page.waitForTimeout(150);
  if (process.env.TOUR_DEBUG) console.log('typed', JSON.stringify(info), '→', await page.evaluate(() => { const e = window.IBTour._test.el(); return e ? (e.id || e.tagName) + '=' + (e.value || '') + ' focus=' + (document.activeElement && document.activeElement.id) : 'none'; }));
  return 'typed';
}
// the step's thing pressed as the member would — gone between the read and the press (CI 3 Dec, PR #157: the settings page drew itself
// again once its data landed and the tour looked for its thing anew, `el()` null) = nothing pressed: the walk reads the step again
const press = (page) => page.evaluate(() => { const el = window.IBTour._test.el(); if (!el || !el.isConnected) return false; el.scrollIntoView({ block: 'center' }); el.click(); return true; });
export async function walk(page, id, o) {
  // a settings tour that ended on «حفظ» leaves its change unsaved — dropped first, as the member would («تجاهل التغييرات»)
  await page.evaluate(() => { const d = document.querySelector('[data-set-discard]'); if (d) d.click(); });
  // what the last tour left open is closed before the move to the dashboard, as the member would (CI 1 Dec — the wait below timed
  // out after «تعديل مبتكر»): a file's close writes its page's own address (the maker's: replaceState('#makers')), and closed after
  // the move it took the address back — on a busy machine the Escape (input) is handled ahead of the hashchange still waiting, so
  // the router read «#makers» and the dashboard never came. Closed first, the move's address is the last one written.
  // One press closes one layer (2026-12-02-layer-keys — a popup over a file no longer takes the file with it): pressed until nothing
  // of the kit's is open, twice at least (the orders page's own popups are not the kit's).
  for (let k = 0; k < 6 && (k < 2 || (await page.locator('.scrim').count())); k += 1) await page.keyboard.press('Escape');
  await page.evaluate(() => { document.querySelectorAll('.scrim').forEach((s) => s.remove()); const o = document.getElementById('orders'); const d = o && o.shadowRoot && o.shadowRoot.querySelector('#cdlg'); if (d && d.parentElement) d.parentElement.remove(); });
  // (a URL already on #dashboard while another page shows — a replaceState — gets its hashchange by hand)
  await page.evaluate(() => { if (location.hash === '#dashboard') window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = 'dashboard'; });
  // the next tour starts once the dashboard is the page (CI 29 Nov — «step 2 of 6: nothing on the screen»)
  await page.waitForFunction(() => window.IBPages && window.IBPages.current === 'dashboard', null, { timeout: 5000 });
  const ok = await page.evaluate((x) => window.IBTour.start(x), id); if (!ok) return 'no tour';
  let fields = 0; let lastLine = ''; // the same field asked for right after the walker filled it = it took nothing
  for (let k = 0; k < 90; k += 1) {
    let st = null;
    for (let t = 0; t < 45; t += 1) { st = await now(page); if (st && (st.found || st.done || st.waiting)) break; await page.waitForTimeout(150); }
    if (!st) return 'stopped';
    if (process.env.TOUR_DEBUG) console.log(id, JSON.stringify(st), await page.evaluate(() => location.hash + ' | ' + [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' / ') + ' | ' + ((document.querySelector('#cw-idea') || {}).value || '') + ' | errs: ' + [...document.querySelectorAll('main .err-msg, main [role=alert], main .inote.error, main .note-error')].map((e) => e.textContent).join(' / ') + ' | n: ' + [...document.querySelectorAll('[id^="cw-n-"]')].map((i) => i.id + '=' + i.value).join(',')));
    const done = async (why) => { await page.evaluate(() => window.IBTour.stop()); return why || 'ok'; };
    if (st.done) return done(); // the last step was the member's own press («حذف» with «تراجع», a save that waited)
    if (st.waiting) { for (let t = 0; t < 70; t += 1) { await page.waitForTimeout(150); const x = await now(page); if (!x || !x.waiting) break; } continue; }
    if (!st.found) return 'step ' + (st.i + 1) + ' of ' + st.n + ' (' + st.kind + '): nothing on the screen';
    if (st.end) return done();
    // the studio's files are the member's own (a file chooser): the walk ends at them (teacher.spec takes a batch to «ارفع على الموقع»)
    // (and the photo searched with, in the customer service assistant's chat — photo-search.spec walks that one to its end with a file)
    // (and the bundle's search: its pieces are the member's own choice of products — bundle-flow.spec walks the five screens to the save)
    if (await page.evaluate(() => { const el = window.IBTour._test.el(); return !!(el && el.matches && el.matches('[data-flow-sheet], [data-flow-photos], [data-flow-screens], [data-mk-photo], [data-bundle-q]')); })) return done();
    // «الخطوات مطابقة للشاشة» (1 Dec phase 5): every name the step quotes is on the screen while the step is the one
    if (o && o.names) { const miss = await page.evaluate(() => { const tip = document.querySelector('[data-tour-text]'); const text = tip ? tip.textContent : '';
      const seen = [...document.body.children].filter((c) => !c.matches('.ibt-tip, .ibt-hole, script, style')).map((c) => c.innerText || '').join('\n').replace(/\s+/g, ' ');
      const labels = [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' | ');
      return [...text.matchAll(/«([^»]+)»/g)].map((m) => m[1].replace(/^\+\s*/, '').replace(/\s+/g, ' ').trim()).filter((n) => n && n !== '⋮' && !seen.includes(n) && !labels.includes(n)); });
      if (miss.length) { await page.evaluate(() => window.IBTour.stop()); return 'step ' + (st.i + 1) + ' of ' + st.n + ': «' + miss.join('» «') + '» not on the screen'; } }
    if (st.kind === 'look') { await page.evaluate(() => window.IBTour._test.next()); await page.waitForTimeout(200); continue; }
    if (st.kind === 'type') { // a search left as it is; a box the next step needs filled (the campaign's idea) gets the member's words
      const box = await page.evaluateHandle(() => { const el = window.IBTour._test.el(); const search = !el || el.type === 'search' || el.id === 'gq' || !!el.closest('[data-tq-row]') || el.hasAttribute('data-cat-q');
        return el && el.matches && el.matches('input, textarea') && !search && !String(el.value || '').replace(/^0$/, '').trim() ? el : null; }); // a count at 0 = nothing yet
      if (box.asElement()) { const num = await box.asElement().evaluate((e) => /numeric|decimal/.test(e.getAttribute('inputmode') || '') || e.type === 'number');
        // 0323 review: the assistant's chat box (#mk-ask) is sent, not just left — the tour's own example sentence («…») is what the
        // member would type there, so a walk types that, not the generic campaign words (which are not product talk)
        const quoted = await page.evaluate(() => { const tip = document.querySelector('[data-tour-text]'); const m = (tip ? tip.textContent : '').match(/«([^»]{6,160})»/); return m ? m[1] : ''; });
        const isAsk = await box.asElement().evaluate((e) => e.id === 'mk-ask');
        await box.asElement().fill(num ? '1' : isAsk && quoted ? quoted : 'كولكشن جديد للشتا'); await box.asElement().press('Tab'); await page.waitForTimeout(250); continue; }
      await page.evaluate(() => window.IBTour._test.next()); await page.waitForTimeout(250); continue;
    }
    if (st.kind === 'pick') {
      // one row (a bulk price is one maker's products); two for «في انتظار المراجعة» (the first may be there already)
      if (st.next && st.picked >= (id === 'bulk.pending' ? 2 : 1)) { await page.evaluate(() => window.IBTour._test.next()); await page.waitForTimeout(300); continue; }
      if (st.next && st.picked >= 1 && !(await page.evaluate(() => { const el = window.IBTour._test.el(); return !!el && el.getAttribute('aria-checked') !== 'true'; }))) { await page.evaluate(() => window.IBTour._test.next()); await page.waitForTimeout(300); continue; }
      if (!(await press(page))) { await page.waitForTimeout(200); continue; } await page.waitForTimeout(300); continue;
    }
    // a wizard's «التالي» / «متابعة» the page keeps shut until the member's own work (the campaign's pictures): the walk ends at it
    if (await page.evaluate(() => { const el = window.IBTour._test.el(); return !!(el && el.disabled && el.matches && el.matches('.cp-next, [data-flow-next]')); })) return done();
    if (st.kind === 'form' && st.field) {
      if (++fields > 45) return 'step ' + (st.i + 1) + ': a form that never ends (' + st.line + ')';
      // a box that took nothing the walker typed (a links box that keeps a link only, a picker): left empty — «التالي», as the member would
      if (st.line === lastLine) { lastLine = ''; await page.evaluate(() => window.IBTour._test.next()); await page.waitForTimeout(150); continue; }
      lastLine = st.line; await fillRinged(page); continue;
    }
    if (st.kind === 'form' && st.primary && st.last && !/«(التالي|متابعة)/.test(st.line)) return done(); // the tour's own save — the member's
    if (!(await press(page))) { await page.waitForTimeout(200); continue; }
    await page.waitForTimeout(450);
  }
  await page.evaluate(() => window.IBTour.stop()); return 'too many steps';
}
export const REPORT_RULE = 'e0000000-0000-4000-8000-000000000102';
// … and that report in the bell, unread («report.read»)
export function seedReport(mock) {
  mock.alerts.push({ id: 802, at: new Date().toISOString(), kind: 'rule:report', title: 'تقرير الأسبوع — 2', body: 'أوردرين متأخرين الأسبوع ده', role_id: null, user_id: ADMIN_UID, entity: 'report', entity_id: 'report:' + REPORT_RULE,
    read_at: null, rule_id: REPORT_RULE, section_id: 'e0000000-0000-4000-8000-000000000002', hide_at: null,
    meta: { report: true, n: 2, items: [{ p: 'الأوردرات', t: 'أوردر متأخر — IB-180686', b: 'متأخر 3 أيام', g: '', e: 'orders/180686' }, { p: 'الأوردرات', t: 'أوردر متأخر — IB-180685', b: 'متأخر يوم', g: '', e: 'orders/180685' }] } });
  return mock;
}
export async function setup(page, more) {
  // the things a tour walks through: a pending withdrawal, an expense, a campaign, a piece in the hub
  const V1 = 'a0000000-0000-4000-8000-000000000001'; const L1 = 'b7000000-0000-4000-8000-000000000001';
  const day = cairoDay();
  const mock = await installSupabaseMock(page, { photos: true, tickets: [{ id: 1, type: 'internal', title: 'طلب', description: '', priority: 'normal', assignee_role: 'مدير النظام', status: 'open' }],
    dokanBalances: [{ vendor_id: V1, woo_vendor_id: 2376, balance: 2500, earning: 9000, sales: 11000, orders: 12, synced_at: '2026-10-27T10:00:00Z' }],
    dokanWithdrawals: [{ id: 501, woo_vendor_id: 2376, vendor_id: V1, amount: 1200, charge: 0, receivable: 1200, status: 'pending', method: 'bank', requested_at: '2026-10-25 12:00:00', synced_at: '2026-10-27T10:00:00Z' }],
    invLots: [{ id: L1, reason: 'متاح للبيع', status: 'متاح', sku: 'IBT-AR-0999', name: 'سلة كروشيه', vendor_id: V1, loc: 'A', cost: 260, mode: 'أمانة' }],
    invMoves: [{ lot_id: L1, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع' }],
    mktCampaigns: [{ id: 'c0000000-0000-4000-8000-000000000001', name: 'كولكشن الشتا', goal: 'منتج جديد', step: 2, state: { w: { idea: 'كولكشن الشتا' } } }],
    hrRequests: [{ member_id: '00000000-0000-4000-8000-000000000001', type: 'إجازة سنوية', from_day: day, to_day: day, ticket_id: 1 }],
    // the settings' tours (2026-11-29-settings-chat.md): a linked platform (to pause / unlink) and the alerts' tree with a rule
    vault: { resend: JSON.stringify({ key: 're_test_key_123456', from: 'alerts@example.test' }) },
    // phase 2: a quick action (to edit / delete) and an assistant the admin added (to archive)
    quickActions: [{ id: '9a000000-0000-4000-8000-000000000001', name: 'أوردرات مستنية تأكيد', link: '#orders', icon: 'link', scope: 'all', role_id: null, owner: null, active: true, sort: 1 }],
    mktAiAgentsMore: [{ id: 'c_0000000001', name: 'مساعد المنتجات', icon: 'package', perm: 'products.view', sees: ['products'], role: null, builtin: false }],
    // «الرد الآلي» (2026-12-06-teacher-everything.md phase 2): a message the system learned from (its «راجع اللي اتعلّمه»)
    // (and the auto-reply enabled for the three tabs — a tab it isn't enabled for has its switches shut, and «ar.toggle» walks one)
    autoreply: { settings: { ...AR_SEED.settings, liveFor: ['customers', 'makers', 'team'] }, learned: [{ id: 1, aud: 'customers', message: 'عندكم شحن للصعيد؟', how: 'human', reply: 'أيوه بنشحن لكل المحافظات', suggestion: { kind: 'reply', words: ['شحن للصعيد'] } }] }, ...(more || {}),
    notifTree: { sections: [{ id: 'e0000000-0000-4000-8000-000000000001', parent_id: null, name: 'الأوردرات', sort: 0 }, { id: 'e0000000-0000-4000-8000-000000000002', parent_id: 'e0000000-0000-4000-8000-000000000001', name: 'متأخرة', sort: 0 }],
      rules: [{ id: 'e0000000-0000-4000-8000-000000000101', section_id: 'e0000000-0000-4000-8000-000000000002', name: 'أوردرات متأخرة', element: 'orders', type: 'delay', state: 'late', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], mode: 'single', conds: [] },
        // 0320: the weekly report the «report.*» tours open, stop and share — the tree marks its row «تقرير»
        { id: REPORT_RULE, section_id: 'e0000000-0000-4000-8000-000000000002', name: 'تقرير الأسبوع', element: 'orders', type: 'delay', state: 'late', at: '10:00', repeat: 'weekly', show: 'until_state', hours: 0, roles: ['admin'], mode: 'report', conds: [], channels: ['bell'], users: [], scope: 'own' }] } });
  // the campaigns' tours (22 Dec — 2026-12-22-campaign-safety.md): their own number and the sending on, a segment with somebody to get one
  // (he waits for no order), and a campaign that is running
  const K0 = mock.cs.campaigns[0]; mock.cs.segments[0].add_ids = mock.cs.customers.filter((c) => c.name === 'أوردر قديم').map((c) => c.id);
  mock.cs.channels.push({ ...mock.cs.channels[0], id: 'wa6', name: 'رقم الحملات', audience: 'customers', kind: 'qr', status: 'connected', number: '201000000006', uses: 'none', campaigns: true });
  mock.cs.campaigns.push({ ...K0, id: 'c1000000-0000-4000-8000-000000000042', name: 'عرض أول السنة', channel: 'wa6', status: 'شغالة', size: 3, scheduled_at: new Date().toISOString(), stats: { sent: 1, delivered: 1, queued: 2 } });
  if (!mock.settings.some((x) => x.section === 'cs')) mock.settings.push({ section: 'cs', data: { live: { wa: false, campaigns: true } } });
  mock.acc.acc_expenses.push({ id: 90, on_date: day, direction: 'withdraw', category: 'المصروفات', beneficiary: 'إيجار', beneficiary_other: true, amount: 900, note: null, sub_name: null, sub_is_other: false, sub_ends: null, sub_alerts: [], sub_note: null, created_by: '00000000-0000-4000-8000-000000000001', created_at: day + 'T08:00:00Z', voided_at: null });
  return mock;
}
// phase 2b (2026-12-06-teacher-everything.md) — its walk alone: a stopped subscription and a member with a salary (MORE_2B, at the
// sign-in), then two subscriptions' payments (Canva running, Notion stopped), a completed order of this month and one in the archive,
// and an unread alert under the alerts' tree (seed2b)
const ADMIN_UID = '00000000-0000-4000-8000-000000000001'; const OPS_UID = '00000000-0000-4000-8000-000000000002';
export const MORE_2B = {
  accSubs: [{ name_key: 'notion', name: 'Notion', status: 'paused', hold_until: null, cycle: null, deleted_at: null, price_usd: null, plan: null, kind: null, ends: null, prior_usd: null, note: null }],
  hrMembers: [{ member_id: OPS_UID, hire_date: '2024-05-12' }], hrPay: [{ member_id: OPS_UID, salary: 12000, holdback: 1500, allowances: 500 }],
};
export function seed2b(mock) {
  const subPay = (id, name, ends) => ({ id, on_date: cairoDay(-30), direction: 'withdraw', category: 'الاشتراكات', beneficiary: name, beneficiary_other: false, amount: 1200, note: null, sub_name: name, sub_is_other: false,
    sub_ends: ends, sub_alerts: ['month', 'week', 'day'], sub_note: 'سنوي', details: null, staff_kind: null, reason: null, account: null, created_by: ADMIN_UID, created_at: cairoDay(-30) + 'T08:00:00Z', voided_at: null });
  mock.acc.acc_expenses.push(subPay(91, 'Canva', cairoDay(20)), subPay(92, 'Notion', cairoDay(120)));
  // the archive tab opens on «آخر 60 يومًا», the current orders read the last 12 months
  const order = (id, name, status, woo, placed, archived) => { const at = placed + 'T10:00:00Z';
    return { id, number: String(id), customer_name: name, customer_phone: '0100000' + String(id).slice(-4), status, status_custom: null, woo_status: woo, customer_state: null, customer_city: null, customer_address: null,
      payment_method: 'cod', payment_title: 'الدفع عند الاستلام', confirm: 'غير مؤكد', confirm_at: null, confirm_note: null, deposit: 0, total: 300, currency: 'EGP', note: null, customer_note: null, cancel: null, ret: null,
      bosta_tracking: null, bosta_state: null, bosta_delivery: null, bosta_cod: null, bosta_cod_due: false, bosta_cod_error: null, bosta_district: null, address_set_at: null, raw: { id },
      placed_at: at, woo_updated_at: at, synced_at: at, created_at: at, updated_at: at, archived_at: archived ? archived + 'T10:00:00Z' : null }; };
  mock.orders.push(order(150003, 'أوردر مكتمل', 'مكتمل', 'completed', cairoDay(-20), null), order(150002, 'أوردر في الأرشيف', 'ملغي', 'cancelled', cairoDay(-25), cairoDay(-10)));
  mock.alerts.push({ id: 801, at: new Date().toISOString(), kind: 'rule:orders.delay', title: 'أوردر متأخر — IB-180686', body: 'متأخر', role_id: null, user_id: ADMIN_UID,
    entity: 'orders/180686', entity_id: 'o:180686', read_at: null, rule_id: 'e0000000-0000-4000-8000-000000000101', section_id: 'e0000000-0000-4000-8000-000000000002', hide_at: null });
  return mock;
}
