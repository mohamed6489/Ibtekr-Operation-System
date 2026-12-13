// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s reads for the team's money (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2 — decisions 30, 33–36): the
// accounts page's own numbers for a member who may read them (accounts.view — P without «المرتبات», as the page), the salaries' sheet
// for sensitive.salaries = F only, a maker's balance by the accounts page's net rule (makerLedger), and a product's maker price for
// sensitive.commission = F only. The sales are accounts_sales itself, read as the member (ar_member_sales — 0232).
// Never a phone, an address, a bank account, a member's salary — the payroll is its state, its day and its head count.
//   moneyAnswer(deps, q, h) → the same answers as teamAnswer (h: the inquiry's mode, period and helpers, from teamAnswer)
import { makerLedger } from './portal.js';
import { balanceVars } from './ar-answer.js';
import { ACCOUNTS, CUSTODY, PAY_STATE, TEAM_EMPTY, WD_STATE, commissionOn, makerIn, makerPriceOf, moneyOf, netOf } from './ar-team.js';
import type { Deps } from './cs-auto-run.ts';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const addDay = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dayWord = (iso: string, en: boolean) => { const [, m, d] = String(iso).slice(0, 10).split('-').map(Number); return m ? (en ? MONTHS_EN[m - 1] + ' ' + d : d + ' ' + MONTHS[m - 1]) : ''; };
const monthWord = (iso: string, en: boolean) => { const [y, m] = String(iso).slice(0, 7).split('-').map(Number); return m ? (en ? MONTHS_EN[m - 1] + ' ' + y : MONTHS[m - 1] + ' ' + y) : ''; };
const PLATFORM: Record<string, [string, string]> = { meta: ['ميتا', 'Meta'], tiktok: ['تيك توك', 'TikTok'], google: ['جوجل', 'Google'], manual: ['مصروف بالإيد', 'entered by hand'] };
async function pages(q: () => any, max = 20000): Promise<Json[]> {
  const out: Json[] = [];
  for (let i = 0; i < max; i += 1000) { const r = rows(await q().range(i, i + 999)); out.push(...r); if (r.length < 1000) break; }
  return out;
}
const settingsOf = async (deps: Deps, section: string): Promise<Json> => { const { data } = await deps.db.from('settings').select('data').eq('section', section).maybeSingle(); return isObj(data?.data) ? data.data : {}; };
// the period's days ahead (a renewal «قرب يتجدد»): from today to the end of the period said — the month's or the week's end, two weeks on
function aheadOf(key: string, today: string, weekStart: number): { from: string; to: string } {
  if (key === 'month') { const [y, m] = today.split('-').map(Number); return { from: today, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }; }
  if (key === 'week') { const dow = new Date(today + 'T12:00:00Z').getUTCDay(); const start = addDay(today, -((dow - weekStart + 7) % 7)); return { from: today, to: addDay(start, 6) }; }
  if (key === 'two_weeks') return { from: today, to: addDay(today, 13) };
  return { from: today, to: today };
}

export type MoneyHelp = { key: string; mode: string; pkey: string; range: { from: string; to: string } | null; perm: string; member: string;
  ok: (v: Json, rows?: unknown[][], title?: string) => any; empty: (k: string, v?: Json) => any; ctx: Json; weekStart: number;
  findProduct: ((text: string, en: boolean, lastId: unknown) => Promise<Json | null>) | null };
export const MONEY_KEYS = ['makers.accounts', 'accounts.sales', 'accounts.expenses', 'accounts.payroll', 'accounts.subs', 'accounts.ads', 'accounts.makers',
  'accounts.actual', 'accounts.summary', 'custody.balance', 'products.details'];

// a maker's net balance now (the accounts page and the portal: Dokan's balance − what is not settled yet ± the corrections − the carry)
async function ledgerOf(deps: Deps, vendor: string): Promise<number | null> {
  const db = deps.db;
  const [{ data: bal }, { data: moves }, { data: sets }] = await Promise.all([
    db.from('dokan_balances').select('vendor_id, balance').eq('vendor_id', vendor).maybeSingle(),
    db.from('acc_vendor_moves').select('direction, kind, amount, voided_at, settled_by').eq('vendor_id', vendor).is('voided_at', null).limit(5000),
    db.from('acc_vendor_settlements').select('id, carry_out').eq('vendor_id', vendor).order('id', { ascending: false }).limit(1)]);
  if (!isObj(bal)) return null;
  const st = Array.isArray(sets) ? sets : [];
  const l = makerLedger({ balance: bal.balance, moves: Array.isArray(moves) ? moves : [], carry: st.length ? st[0].carry_out : 0 });
  return isObj(l) && Number.isFinite(Number(l.net)) ? Number(l.net) : null;
}

export async function moneyAnswer(deps: Deps, q: { text: string; en: boolean; today: string; ask: Json; state: Json }, h: MoneyHelp): Promise<any> {
  const db = deps.db; const en = q.en; const L = en ? 1 : 0; const M = moneyOf(en); const r = h.range;
  const inR = (d: unknown) => !!r && String(d ?? '').slice(0, 10) >= r.from && String(d ?? '').slice(0, 10) <= r.to;
  const signed = (n: number) => (n < 0 ? (en ? 'minus ' : 'بالسالب ') + M(-n) : M(n));
  const H = (...cols: [string, string][]) => cols.map((c) => c[L]);

  if (h.key === 'makers.accounts') {
    const V = await pages(() => db.from('vendors').select('id, name').is('archived_at', null).order('name'), 5000);
    // his words, else the maker he asked about last (the sheet of the same answer reads it again with no words)
    const v = makerIn(V, q.text) || (h.ctx.maker ? V.find((x) => String(x.id) === String(h.ctx.maker)) ?? null : null);
    if (!v) return q.ask.retry ? { vars: {}, ctx: h.ctx, line: TEAM_EMPTY.maker } : { need: 'maker' };
    const net = await ledgerOf(deps, String(v.id)); if (net == null) return null; // Dokan's balance not read for him yet: the manager
    const WL = rows(await db.from('dokan_withdrawals').select('amount, status, requested_at').eq('vendor_id', v.id).order('requested_at', { ascending: false }).limit(50)); const w = WL[0];
    h.ctx.maker = String(v.id);
    const st = w ? ((WD_STATE as Json)[String(w.status)] || ['', ''])[L] : '';
    return h.ok({ 'المبتكر': String(v.name ?? ''), ...balanceVars({ net }, en), 'طلب_السحب': w ? M(Number(w.amount) || 0) : (en ? 'none' : 'مفيش'),
      'حالة_الطلب': w ? st || String(w.status ?? '') : (en ? 'he has not asked yet' : 'لسه ما طلبش') },
      [H(['طلب السحب', 'Withdrawal'], ['الحالة', 'Status'], ['اليوم', 'Day']), ...WL.map((x) => [Number(x.amount) || 0, ((WD_STATE as Json)[String(x.status)] || [String(x.status), String(x.status)])[L], String(x.requested_at ?? '').slice(0, 10)])],
      String(v.name ?? ''));
  }
  if (h.key === 'accounts.sales') {
    const { data, error } = await db.rpc('ar_member_sales', { p_member: h.member, p_from: r!.from, p_to: r!.to });
    if (error) return null; // before 0232, or the database said no: the manager
    const S = Array.isArray(data) ? data as Json[] : []; const g = (k: string) => S.find((x) => x.grp === k) || null;
    const done = g('completed'); const back = g('refunded');
    if (!done && !back) return h.empty('sales');
    return h.ok({ 'المبيعات_المكتملة': M(Number(done?.sales) || 0), 'عدد_الأوردرات': String(Number(done?.orders) || 0), 'المرتجع': M(Number(back?.sales) || 0) });
  }
  if (h.key === 'accounts.expenses' || h.key === 'accounts.ads') {
    // 0250: an expense that came back from a maker («مصاريف مستردة») is no expense
    // (before 0250 the column is not there: the read goes on without it — never an empty «no expenses»)
    const rec = !(await db.from('acc_expenses').select('recovered_at').limit(1)).error;
    const E = (await pages(() => { const q = db.from('acc_expenses').select('category, direction, amount, on_date').is('voided_at', null); return (rec ? q.is('recovered_at', null) : q).gte('on_date', r!.from).lte('on_date', r!.to); }))
      .filter((e) => h.perm === 'F' || String(e.category) !== 'المرتبات'); // P = without the salaries, as the page
    // the platforms' daily spend (0153 — the accounts page shows it as «الإعلانات» by itself)
    const ads = await pages(() => db.from('mkt_ad_stats').select('platform, spend, day').eq('level', 'campaign').gte('day', r!.from).lte('day', r!.to));
    const byPlat = new Map<string, number>(); for (const a of ads) byPlat.set(String(a.platform), (byPlat.get(String(a.platform)) || 0) + (Number(a.spend) || 0));
    if (h.key === 'accounts.ads') {
      const manual = -netOf(E.filter((e) => e.category === 'الإعلانات')); if (manual > 0) byPlat.set('manual', manual);
      const total = [...byPlat.values()].reduce((s, n) => s + n, 0); if (!(total > 0)) return h.empty('ads');
      const names = [...byPlat.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([k, n]) => (PLATFORM[k] || [k, k])[L] + ' ' + M(n));
      return h.ok({ 'صرف_الإعلانات': M(total), 'المنصات': names.join(en ? ', ' : '، ') },
        [H(['المنصة', 'Platform'], ['الصرف', 'Spend']), ...[...byPlat.entries()].filter(([, n]) => n > 0).map(([k, n]) => [(PLATFORM[k] || [k, k])[L], Math.round(n * 100) / 100])]);
    }
    const lists = await settingsOf(deps, 'lists'); const lab = isObj(lists.labels) && isObj(lists.labels.expense) ? lists.labels.expense : {};
    const shown = (c: string) => String(lab[c] || (c === 'المصروفات' ? 'المصاريف' : c)); // = IBSettings.statusLabel('expense', …) — SHOWN_DEF
    const by = new Map<string, number>(); for (const e of E) by.set(String(e.category), (by.get(String(e.category)) || 0) + (e.direction === 'deposit' ? -1 : 1) * (Number(e.amount) || 0)); // a deposit = money back
    const adSpend = [...byPlat.values()].reduce((s, n) => s + n, 0); if (adSpend > 0) by.set('الإعلانات', (by.get('الإعلانات') || 0) + adSpend);
    const total = [...by.values()].reduce((s, n) => s + n, 0); if (!(total > 0)) return h.empty('expenses');
    const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
    return h.ok({ 'إجمالي_المصاريف': M(total), 'أكبر_نوع': shown(top[0]) + ' (' + M(top[1]) + ')' },
      [H(['النوع', 'Kind'], ['المبلغ', 'Amount']), ...[...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [shown(k), Math.round(n * 100) / 100])]);
  }
  if (h.key === 'accounts.payroll') {
    if (h.perm !== 'F') return { deny: true };
    const month = q.today.slice(0, 8) + '01';
    let sheet = rows(await db.from('hr_payroll').select('month, status').eq('month', month).limit(1))[0];
    if (!sheet) sheet = rows(await db.from('hr_payroll').select('month, status').order('month', { ascending: false }).limit(1))[0];
    if (!sheet) return h.empty('payroll');
    const n = rows(await db.from('hr_payroll_lines').select('member_id').eq('month', sheet.month).limit(2000)).length;
    const hr = await settingsOf(deps, 'hr'); const payDay = Math.min(28, Math.max(1, Number(hr.payDay) || 28));
    return h.ok({ 'الشهر': monthWord(String(sheet.month), en), 'حالة_الكشف': ((PAY_STATE as Json)[String(sheet.status)] || [String(sheet.status), String(sheet.status)])[L],
      'يوم_الصرف': dayWord(String(sheet.month).slice(0, 8) + String(payDay).padStart(2, '0'), en), 'عدد_الموظفين': String(n) });
  }
  if (h.key === 'accounts.subs') {
    const S = await pages(() => db.from('acc_expenses').select('sub_name, sub_ends, amount, on_date').eq('category', 'الاشتراكات').is('voided_at', null), 5000);
    const quiet = new Set(rows(await db.from('acc_subscriptions').select('name_key, status, hold_until, deleted_at, cycle').limit(1000))
      .filter((x) => x.deleted_at || x.status === 'paused' || x.cycle === 'life' || (x.status === 'hold' && String(x.hold_until ?? '').slice(0, 10) > q.today)).map((x) => String(x.name_key)));
    const key = (n: unknown) => String(n ?? '').trim().toLowerCase();
    let list: Json[];
    if (h.mode === 'withdraw') list = S.filter((s) => inR(s.on_date));
    else {
      // the latest payment of each one still running (0203 — not stopped, held or deleted), its end inside the days ahead
      const ahead = aheadOf(h.pkey, q.today, h.weekStart); const last = new Map<string, Json>();
      for (const s of S) { const k = key(s.sub_name); if (!k) continue; const cur = last.get(k); if (!cur || String(s.sub_ends ?? '') > String(cur.sub_ends ?? '')) last.set(k, s); }
      list = [...last.entries()].filter(([k, s]) => !quiet.has(k) && String(s.sub_ends ?? '').slice(0, 10) >= ahead.from && String(s.sub_ends ?? '').slice(0, 10) <= ahead.to).map(([, s]) => s);
    }
    if (!list.length) return h.empty('subs');
    const next = [...list].filter((s) => s.sub_ends && String(s.sub_ends).slice(0, 10) >= q.today).sort((a, b) => String(a.sub_ends).localeCompare(String(b.sub_ends)))[0];
    return h.ok({ 'العدد': String(list.length), 'إجمالي_القيمة': M(list.reduce((s, x) => s + (Number(x.amount) || 0), 0)),
      'أقرب_تجديد': next ? String(next.sub_name ?? '') + ' — ' + dayWord(String(next.sub_ends), en) : (en ? 'none ahead' : 'مفيش جاي') },
      [H(['الاشتراك', 'Subscription'], ['المبلغ', 'Amount'], ['يوم الدفع', 'Paid on'], ['بيخلص', 'Ends']), ...list.map((x) => [String(x.sub_name ?? ''), Number(x.amount) || 0, String(x.on_date ?? '').slice(0, 10), String(x.sub_ends ?? '').slice(0, 10)])]);
  }
  if (h.key === 'accounts.makers') {
    const B = rows(await db.from('dokan_balances').select('vendor_id').limit(5000)); let sum = 0; let n = 0; const per: [string, number][] = [];
    for (const b of B) { const net = await ledgerOf(deps, String(b.vendor_id)); if (net != null) { sum += net; n++; per.push([String(b.vendor_id), net]); } }
    const W = (await pages(() => db.from('dokan_withdrawals').select('amount, status, requested_at').gte('requested_at', r!.from + 'T00:00:00').lte('requested_at', r!.to + 'T23:59:59'), 5000));
    const wsum = W.reduce((s, w) => s + (Number(w.amount) || 0), 0);
    return h.ok({ 'أرصدة_المبتكرين': signed(sum) + (en ? ' (' + n + ' makers)' : ' (' + n + ' مبتكر)'),
      'طلبات_السحب': W.length ? (en ? W.length + ' requests for ' + M(wsum) : W.length + ' طلب بـ ' + M(wsum)) : (en ? 'none' : 'مفيش') },
      q.ask.sheet ? [H(['المبتكر', 'Maker'], ['الرصيد', 'Balance']), ...await (async () => { const names = new Map(rows(await db.from('vendors').select('id, name').in('id', per.map((x) => x[0]).slice(0, 2000))).map((v) => [String(v.id), String(v.name ?? '')]));
        return per.filter(([, x]) => Math.abs(x) >= 1).sort((a, b) => b[1] - a[1]).map(([id, x]) => [names.get(id) ?? '', Math.round(x * 100) / 100]); })()] : undefined);
  }
  if (h.key === 'accounts.actual' || h.key === 'custody.balance') {
    const acc = h.key === 'custody.balance' ? CUSTODY : h.mode; if (!ACCOUNTS.includes(acc)) return null;
    const mv = await pages(() => db.from('acc_account_moves').select('id, direction, amount, on_date').eq('account', acc).is('voided_at', null), 50000);
    const bal = netOf(mv);
    if (h.key === 'accounts.actual') return h.ok({ 'الحساب': h.mode === CUSTODY ? (en ? 'operations custody' : 'عهدة التشغيل') : acc, 'الرصيد': signed(bal) });
    const last = [...mv].sort((a, b) => String(b.on_date).localeCompare(String(a.on_date)) || Number(b.id) - Number(a.id))[0];
    return h.ok({ 'رصيد_العهدة': signed(bal), 'آخر_حركة': last ? (last.direction === 'deposit' ? (en ? 'in ' : 'إيداع ') : (en ? 'out ' : 'سحب ')) + M(Number(last.amount) || 0) + (en ? ' on ' : ' يوم ') + dayWord(String(last.on_date), en) : (en ? 'none' : 'مفيش') });
  }
  if (h.key === 'accounts.summary') {
    // the transfers between our own accounts (pair_id — 0143) are no money in or out
    const mv = (await pages(() => db.from('acc_account_moves').select('account, direction, amount, pair_id').is('voided_at', null).gte('on_date', r!.from).lte('on_date', r!.to))).filter((m) => m.pair_id == null);
    if (!mv.length) return h.empty('moves');
    const inn = mv.filter((m) => m.direction === 'deposit').reduce((s, m) => s + (Number(m.amount) || 0), 0); const out = mv.filter((m) => m.direction !== 'deposit').reduce((s, m) => s + (Number(m.amount) || 0), 0);
    return h.ok({ 'الإيداع': M(inn), 'السحب': M(out), 'الصافي': signed(inn - out) },
      [H(['الحساب', 'Account'], ['الإيداع', 'In'], ['السحب', 'Out']), ...ACCOUNTS.map((a) => { const m = mv.filter((x) => x.account === a); return [a, m.filter((x) => x.direction === 'deposit').reduce((t, x) => t + (Number(x.amount) || 0), 0), m.filter((x) => x.direction !== 'deposit').reduce((t, x) => t + (Number(x.amount) || 0), 0)]; }).filter((r) => r[1] || r[2])]);
  }
  if (h.key === 'products.details') {
    if (!h.findProduct) return null;
    const p0 = await h.findProduct(q.text, en, q.ask.retry ? null : h.ctx.product);
    if (!p0) return q.ask.retry ? null : { need: 'product' };
    const p = rows(await db.from('products').select('id, sku, name, price, regular_price, sale_price, vendor_id, category_ids').eq('id', p0.id).limit(1))[0] ?? p0;
    const sale = p.sale_price != null ? Number(p.sale_price) : p.price != null ? Number(p.price) : null;
    let maker = en ? 'not within your permissions' : 'مش من صلاحياتك';
    const { data: cp } = await db.rpc('member_perm_raw', { p_member: h.member, key: 'sensitive.commission' });
    if (String(cp ?? 'N') === 'F') {
      const id = Number(p0._id ?? p.id);
      const own = rows(await db.from('product_commissions').select('rate, type, fee').eq('product_id', id).limit(1))[0] ?? null;
      const vr = p.vendor_id ? rows(await db.from('vendor_rates').select('rate, flat, commission_type, since').eq('vendor_id', p.vendor_id).lte('since', q.today).order('since', { ascending: false }).order('id', { ascending: false }).limit(1))[0] ?? null : null;
      let cats = new Map<number, Json>(); const catRates = new Map<number, Json>();
      if (vr?.commission_type === 'category_based') {
        cats = new Map(rows(await db.from('woo_categories').select('id, parent_id, ar_id').limit(5000)).map((c) => [Number(c.id), c]));
        for (const c of rows(await db.from('vendor_category_rates').select('woo_category_id, rate, flat, since').eq('vendor_id', p.vendor_id).lte('since', q.today).order('since', { ascending: false }).limit(2000)))
          if (!catRates.has(Number(c.woo_category_id))) catRates.set(Number(c.woo_category_id), c);
      }
      const price = makerPriceOf(sale, commissionOn(p, { own, vendorRate: vr, cats, catRates }));
      maker = price == null ? (en ? 'no commission on record' : 'مفيش عمولة متسجلة') : M(price);
    }
    return { vars: { 'المنتج': String(p0.name ?? p.name ?? ''), 'SKU': String(p.sku ?? p0.sku ?? ''), 'السعر': sale == null ? (en ? 'no price' : 'مالوش سعر') : M(sale), 'سعر_المبتكر': maker },
      ctx: { ...h.ctx, product: p0._id ?? p0.id } };
  }
  return null;
}
