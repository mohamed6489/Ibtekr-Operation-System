// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s reads (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — decisions 19–28): the data an inquiry's answer needs,
// read by the server for the person who wrote — 4a the customer's own: his orders (ar_customer_orders — by his number), their lines, his
// requests, and the published products; 4b the maker's own (the conversation's vendor): his sub-orders (new / late — the delay rules), his
// next pickup, his net balance, his last withdrawal, the payout day, his account's moves and his lost pieces in a period, his published
// products, the requests he opened. The pure part (what the message points at, the variables) is _shared/ar-answer.js.
//   answer(deps, q) → { vars, ctx } — the text's variables and what the conversation now talks about ({ product, order })
//                   · { vars, ctx, line: [ar, en] } — nothing to list: that line instead of the template (decision 25)
//                   · { need: 'product' } — no product named: ask for its name or link (decision 20)
//                   · { choose: [choices], about: 'order' | 'period' } — which open order (decision 19) / which period (decision 26)
//                   · null — the system can't answer it: the team does
// Never a phone, an address, a bank account, a commission, another maker's or another customer's row in what comes back.
import { orderDelayOf, orderElapsed, isConfirmed, leadBy } from './delay.js';
import { LIVE_FROM } from './legacy.js';
import { makerLedger, makerLines } from './portal.js';
import { teamAnswer } from './ar-read-team.ts';
import { shipDateOf } from './cs-auto.js';
import { autoSettings, orderLeads, type Deps } from './cs-auto-run.ts';
import './notif-catalog.js';
import { MAKER_EMPTY, PERIOD_CHOICES, TICKET_OPEN, abroad, balanceVars, govIn, lostVars, offersLine, makerProductVars, makerSubsVars, movesVars, orderNumberIn, orderVars, periodIn, periodRange,
  pickProduct, pickupVars, productQuery, productVars, ticketVars, transferVars, withdrawVars } from './ar-answer.js';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const CLOSED = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
const P_COLS = 'id, sku, name, lang, status, trashed_at, price, stock_status, stock_quantity, manage_stock, weight, attrs, permalink, translation_ids';

export type AskQuery = { aud: string; ask: { el: string; d: string; mode: string; retry?: boolean; period?: string; pick?: string }; text: string; en: boolean; today: string;
  customerId: string | null; vendorId?: string | null; memberId?: string | null; tpl?: string; nowIso?: string; state: Json; settings: Json; sheet?: boolean };
export type Answer = { vars: Json; ctx: Json; line?: string[] } | { need: 'product' | 'maker' } | { choose: Json[]; about?: string; pick?: string } | { deny: true } | null;

// a name's word as an ilike pattern: the folded letters (ا / ه / ي) match their every spelling (أ إ آ · ة · ى)
const pattern = (w: string) => '*' + w.replace(/[اهي]/g, '_') + '*';
// vendor: the maker's own products only (4b) — the published ones, his translation rows too (the move to another maker moves both)
async function findProduct(deps: Deps, text: string, en: boolean, lastId: unknown, vendor: string | null = null): Promise<Json | null> {
  const db = deps.db; const q = productQuery(text);
  const pub = () => { const b = db.from('products').select(P_COLS).eq('status', 'publish').is('trashed_at', null); return vendor ? b.eq('vendor_id', vendor) : b; };
  let cands: Json[] = [];
  if (q.sku) cands = rows(await pub().ilike('sku', q.sku.replace(/[%_*]/g, '') + '%').limit(20));
  if (!cands.length && q.slug) cands = rows(await pub().ilike('permalink', '%/product/' + encodeURIComponent(q.slug).toLowerCase().replace(/[%_]/g, (c) => (c === '%' ? '%' : '\\_')) + '%').limit(5));
  if (!cands.length && q.words.length) cands = rows(await pub().or(q.words.slice(0, 4).map((w: string) => 'name.ilike.' + pattern(w)).join(',')).limit(80));
  let p = pickProduct(cands, q);
  if (!p && lastId != null && lastId !== '' && !q.sku && !q.slug) p = rows(await pub().eq('id', lastId).limit(1))[0] ?? null; // «طب والمقاس؟» — the product talked about
  if (!p) return null;
  // the row in the language he wrote in (its translation), else the one found
  const want = en ? 'en' : 'ar'; const tr = isObj(p.translation_ids) ? p.translation_ids[want] : null;
  if (p.lang !== want && tr != null) { const t = rows(await pub().eq('id', tr).limit(1))[0]; if (t) return { ...t, _id: p.id }; }
  return { ...p, _id: p.id };
}

async function customerOrder(deps: Deps, q: AskQuery): Promise<{ order: Json } | { choose: Json[] } | null> {
  if (!q.customerId) return null;
  const { data, error } = await deps.db.rpc('ar_customer_orders', { p_customer: q.customerId });
  if (error || !Array.isArray(data) || !data.length) return null;
  const mine = data as Json[];
  const num = orderNumberIn(q.text); const said = num ? mine.find((o) => String(o.number) === num) : null; // a number not his = not said
  if (said) return { order: said };
  const last = q.state?.ctx?.order != null ? mine.find((o) => String(o.id) === String(q.state.ctx.order)) : null;
  if (last) return { order: last };
  const open = mine.filter((o) => !o.archived && !CLOSED.includes(String(o.status ?? '')));
  if (open.length === 1) return { order: open[0] };
  if (open.length > 1) return { choose: open.slice(0, 5).map((o) => ({ label: '#' + String(o.number), to: 'pick:order:' + String(o.id) })) };
  return null; // no open order: the team answers about an old one
}

async function orderFacts(deps: Deps, o: Json, q: AskQuery): Promise<Json> {
  const db = deps.db;
  const lines = rows(await db.from('order_items').select('name, qty, status, expected_at').eq('order_id', o.id).eq('removed', false).is('dropped_at', null).limit(50));
  let shipIso = ''; let delay = '';
  if (isConfirmed(o.confirm) && o.confirm_at) {
    const { delay: rules } = await autoSettings(deps); const leads = await orderLeads(deps, [String(o.id)], rules); const lead = leads.get(String(o.id));
    const notified = lines.map((l) => l.expected_at).filter(Boolean).sort()[0] ?? null;
    if (lead != null) {
      shipIso = shipDateOf({ notified, confirmAt: o.confirm_at, placedAt: o.placed_at, leadDays: lead });
      delay = orderDelayOf({ status: o.status, elapsed: orderElapsed({ confirm: o.confirm, confirmAt: o.confirm_at, placedAt: o.placed_at }, q.today, rules), maxLead: lead }, rules);
    }
  }
  // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): his order's own shipment — its stage, company, tracking number and link
  // (order_tracking; the tracking link only from the company's own page — IBShipping.linkOf's rule)
  const t = (await db.from('order_tracking').select('company, tracking, link, stage, stage_at, started_at').eq('order_id', o.id).is('vendor_id', null).maybeSingle()).data; // 0268: the whole shipment
  let ship: Json | null = null;
  if (isObj(t)) { const co = (await db.from('shipping_companies').select('name, track_url').eq('id', String(t.company ?? '')).maybeSingle()).data;
    const trk = String(t.tracking ?? '').trim(); const url = isObj(co) ? String(co.track_url ?? '') : '';
    const built = url && /^https:\/\//.test(url) && /^[0-9A-Za-z_-]{1,40}$/.test(trk) ? (url.includes('{tracking}') ? url.split('{tracking}').join(encodeURIComponent(trk)) : url) : '';
    const own = typeof t.link === 'string' && /^https:\/\/[^\s<>"']+$/.test(t.link) ? t.link : '';
    ship = { stage: t.stage, company: isObj(co) ? co.name : '', tracking: /^[0-9A-Za-z_-]{1,40}$/.test(trk) ? trk : '', link: own || built, at: t.stage_at ?? t.started_at }; }
  return orderVars({ ...o, status_label: o.status_custom || o.status }, lines, { shipIso, delay, today: q.today, payMethods: q.settings?.payMethods, en: q.en, ship });
}

/** the customers' inquiries (4a): products · orders · their lines · their requests; the makers' (4b): makerAnswer below */
export async function answer(deps: Deps, q: AskQuery): Promise<Answer> {
  if (q.aud === 'makers') return await makerAnswer(deps, q);
  if (q.aud === 'team') return await teamAnswer(deps, { ask: q.ask, text: q.text, en: q.en, today: q.today, memberId: q.memberId ?? null, tpl: String(q.tpl ?? ''),
    state: q.state, settings: q.settings, nowIso: String(q.nowIso ?? new Date().toISOString()), sheet: !!q.sheet,
    findProduct: (text: string, en: boolean, lastId: unknown) => findProduct(deps, text, en, lastId) }); // 4c — _shared/ar-read-team.ts
  if (q.aud !== 'customers') return null;
  const el = q.ask.el; const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) };
  if (el === 'products') {
    const p = await findProduct(deps, q.text, q.en, q.ask.retry ? null : ctx.product);
    // (he sent the product's own link and it isn't in the shop any more: asking for «its name or its link» is no answer — the team)
    if (!p) return q.ask.retry || productQuery(q.text).slug ? null : { need: 'product' };
    return { vars: productVars(p, q.en), ctx: { ...ctx, product: p._id } };
  }
  if (el === 'orders' || el === 'subs') {
    const r = await customerOrder(deps, q); if (!r) return null;
    if ('choose' in r) return { choose: r.choose, about: 'order' };
    const vars = await orderFacts(deps, r.order, q);
    return { vars, ctx: { ...ctx, order: r.order.id } };
  }
  if (el === 'tickets') {
    if (!q.customerId) return null;
    const list = rows(await deps.db.from('tickets').select('id, type, status, created_at').eq('cs_customer_id', q.customerId).order('created_at', { ascending: false }).limit(10));
    const t = list.find((x) => TICKET_OPEN.includes(String(x.status))) ?? list[0]; if (!t) return null;
    return { vars: ticketVars(t, q.en), ctx };
  }
  return null;
}

/** a customer's reply / request text (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 2): the variables its text names, read for
 *  him only — his one open order (or the one talked about / picked), its products, the product talked about, his open request.
 *  `choose` = several open orders and the text is a request about one of them. What isn't known is just not in `vars` (trimAll). */
export async function customerFill(deps: Deps, q: AskQuery, tpl: string, req: boolean): Promise<{ vars: Json; ctx: Json; order?: string; choose?: Json[]; need?: 'gov' }> {
  const wants = (k: string) => tpl.includes('{' + k + '}'); const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) }; const out: { vars: Json; ctx: Json; order?: string } = { vars: {}, ctx };
  if (wants('رقم_الأوردر') || wants('المنتجات') || wants('طريقة_الدفع')) {
    const r = await customerOrder(deps, q);
    if (r && 'choose' in r) { if (req) return { ...out, choose: r.choose }; }
    else if (r) {
      const v = await orderFacts(deps, r.order, q); const lines = rows(await deps.db.from('order_items').select('name').eq('order_id', r.order.id).eq('removed', false).is('dropped_at', null).limit(2));
      out.vars = { ...v }; ctx.order = r.order.id; out.order = String(r.order.number ?? '');
      if (lines.length === 1 && lines[0].name) out.vars['المنتج'] = String(lines[0].name).replace(/[<>{}]/g, '').slice(0, 80);
      if (wants('طريقة_الدفع')) { const { data: o } = await deps.db.from('orders').select('payment_title').eq('id', r.order.id).maybeSingle();
        const t = String(isObj(o) ? o.payment_title ?? '' : '').replace(/[<>{}]/g, '').replace(/\+?[0-9٠-٩][0-9٠-٩\s-]{7,}[0-9٠-٩]/g, '').trim().slice(0, 40); if (t) out.vars['طريقة_الدفع'] = t; }
    }
  }
  if (wants('المنتج') && !out.vars['المنتج'] && (ctx.product != null || productQuery(q.text).slug)) {
    const p = await findProduct(deps, productQuery(q.text).slug ? q.text : '', q.en, ctx.product); if (p) out.vars['المنتج'] = productVars(p, q.en)['المنتج'];
  }
  // «معلومات إبتكر» (decisions 7 and 8): the shipping of the governorate he named (what the site charged there lately — ar_ship_cost), how long
  // the product takes (the same line the orders' alerts say — settings «notif_eta») and what is on sale now
  if (wants('سعر_الشحن')) {
    const g = govIn(q.text, q.en); if (!g && !q.ask.retry && !abroad(q.text)) return { ...out, need: 'gov' };
    if (g) { const { data: c } = await deps.db.rpc('ar_ship_cost', { p_state: g.code }); if (Number(c) > 0) { out.vars['المحافظة'] = g.name; out.vars['سعر_الشحن'] = q.en ? 'EGP ' + Math.round(Number(c)) : Math.round(Number(c)) + ' ج.م'; } }
  }
  if (wants('مدة_التوصيل') || wants('العروض')) {
    const asked = productQuery(q.text); const p = ctx.product != null || asked.slug || asked.sku ? await findProduct(deps, asked.slug || asked.sku ? q.text : '', q.en, ctx.product) : null;
    const row = p ? rows(await deps.db.from('products').select('id, vendor_id, regular_price, sale_price').eq('id', p._id ?? p.id).limit(1))[0] ?? null : null;
    if (p) out.vars['المنتج'] = productVars(p, q.en)['المنتج'];
    if (wants('مدة_التوصيل')) {
      const { delay: rules } = await autoSettings(deps); const days = row ? rows(await deps.db.from('product_lead_days').select('days').eq('product_id', row.id).limit(1))[0]?.days : null;
      const v = row?.vendor_id ? rows(await deps.db.from('vendors').select('lead_days').eq('id', row.vendor_id).limit(1))[0]?.lead_days : null;
      const line = String((globalThis as any).IBNotifCatalog.etaOf(leadBy(days, v, rules), { ...(await settingsOf(deps, 'notif_eta')), mode: 'days' }, q.today) ?? '');
      out.vars['مدة_التوصيل'] = q.en ? line.replace(/^من (\d+) لـ (\d+) يوم عمل$/, '$1 to $2 working days').replace(/^(\d+) يوم عمل$/, '$1 working days') : line;
    }
    if (wants('العروض')) { const { data: n } = await deps.db.rpc('ar_sale_count', {}); const line = offersLine(row && p ? { ...p, ...row, name: p.name } : null, n, q.en); if (line) out.vars['العروض'] = line; }
  }
  if ((wants('رقم_الطلب') || wants('حالة_الطلب')) && q.customerId) {
    const t = rows(await deps.db.from('tickets').select('id, type, status, created_at').eq('cs_customer_id', q.customerId).order('created_at', { ascending: false }).limit(10)).find((x) => TICKET_OPEN.includes(String(x.status)));
    if (t) out.vars = { ...out.vars, ...ticketVars(t, q.en) };
  }
  return out;
}

// ---------------------------------------------------------------- 4b — the maker's own (decisions 25–28)
const DONE = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
const settingsOf = async (deps: Deps, section: string): Promise<Json> => { const { data } = await deps.db.from('settings').select('data').eq('section', section).maybeSingle(); return isObj(data?.data) ? data.data : {}; };
// his lines on the orders the engines act on (LIVE_FROM on — an imported old order is history), open orders only, with the delay rules
async function makerRows(deps: Deps, vendor: string, today: string): Promise<{ rows: Json[]; confirmed: Set<string> }> {
  const db = deps.db;
  const items = rows(await db.from('order_items').select('id, order_id, sub_order_id, product_id, name, qty, total, status, expected_at, removed').eq('vendor_id', vendor).eq('removed', false).is('dropped_at', null).limit(5000));
  const ids = [...new Set(items.map((it) => it.order_id).filter((x) => x != null).map(String))];
  const ords: Json[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    for (const o of rows(await db.from('orders').select('id, number, status, confirm, confirm_at, placed_at, deleted_at, archived_at').in('id', ids.slice(i, i + 200)).gte('placed_at', LIVE_FROM).is('deleted_at', null).is('archived_at', null))) {
      if (!DONE.includes(String(o.status ?? ''))) ords.push(o);
    }
  }
  if (!ords.length) return { rows: [], confirmed: new Set() };
  const live = new Set(ords.map((o) => String(o.id))); const mine = items.filter((it) => live.has(String(it.order_id)));
  const sids = [...new Set(mine.map((it) => it.sub_order_id).filter((x) => x != null).map(String))];
  const subs = sids.length ? rows(await db.from('sub_orders').select('id, order_id, vendor_id, woo_order_id, woo_status').in('id', sids.slice(0, 1000))) : [];
  const pids = [...new Set(mine.map((it) => it.product_id).filter((x) => x != null).map(String))];
  const leads = new Map<string, number>();
  for (let i = 0; i < pids.length; i += 200) for (const x of rows(await db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 200)))) leads.set(String(x.product_id), Number(x.days));
  const { data: me } = await db.from('vendors').select('lead_days').eq('id', vendor).maybeSingle();
  const mk = await settingsOf(deps, 'makers');
  const out = makerLines({ items: mine, orders: ords, subs, now: today + 'T12:00:00.000Z', leads, makerLead: isObj(me) ? me.lead_days : null, rules: isObj(mk.delay) ? mk.delay : null });
  return { rows: out, confirmed: new Set(ords.filter((o) => isConfirmed(o.confirm)).map((o) => String(o.number ?? o.id))) };
}
// the period he named, else the one he picked from the choices, else ask (decision 26)
const periodOf = (q: AskQuery) => periodIn(q.text) || String(q.ask.period ?? '');
const weekOf = (g: Json) => ({ 'السبت': 6, 'الأحد': 0, 'الاتنين': 1, 'الإثنين': 1 } as Record<string, number>)[String(g.week ?? '').trim()] ?? 6;
async function makerAnswer(deps: Deps, q: AskQuery): Promise<Answer> {
  const vendor = q.vendorId ? String(q.vendorId) : ''; if (!vendor) return null; // a number nobody of the makers has: the team
  const db = deps.db; const el = q.ask.el; const d = q.ask.d; const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) };
  const empty = (k: keyof typeof MAKER_EMPTY, vars: Json = {}) => ({ vars, ctx, line: MAKER_EMPTY[k] });
  if (el === 'subs' && (d === 'status' || d === 'delay')) {
    const { rows: r, confirmed } = await makerRows(deps, vendor, q.today); const x = makerSubsVars(r, confirmed, q.en);
    if (d === 'status') return x.fresh.length ? { vars: x.vars, ctx } : empty('new');
    return x.late.length ? { vars: x.vars, ctx } : empty('late');
  }
  if (el === 'subs' && d === 'shipping') {
    const p = rows(await db.from('bosta_pickups').select('scheduled_date, slot, state').eq('vendor_id', vendor).gte('scheduled_date', q.today).neq('state', 'failed').order('scheduled_date', { ascending: true }).limit(1))[0];
    return p ? { vars: pickupVars(p, q.en), ctx } : empty('pickup');
  }
  if (el === 'accounts' && d === 'balance') {
    const [{ data: bal }, { data: moves }, { data: sets }] = await Promise.all([
      db.from('dokan_balances').select('vendor_id, balance').eq('vendor_id', vendor).maybeSingle(),
      db.from('acc_vendor_moves').select('direction, kind, amount, voided_at, settled_by').eq('vendor_id', vendor).is('voided_at', null).limit(5000),
      db.from('acc_vendor_settlements').select('id, carry_out').eq('vendor_id', vendor).order('id', { ascending: false }).limit(1)]);
    if (!isObj(bal)) return null; // Dokan's balance not read for him yet: the team
    const st = Array.isArray(sets) ? sets : [];
    return { vars: balanceVars(makerLedger({ balance: bal.balance, moves: Array.isArray(moves) ? moves : [], carry: st.length ? st[0].carry_out : 0 }), q.en), ctx };
  }
  if (el === 'accounts' && d === 'withdraw') {
    const w = rows(await db.from('dokan_withdrawals').select('amount, status, requested_at').eq('vendor_id', vendor).order('requested_at', { ascending: false }).limit(1))[0];
    return w ? { vars: withdrawVars(w, q.en), ctx } : empty('withdraw');
  }
  if (el === 'accounts' && d === 'transfer') {
    const pay = await settingsOf(deps, 'payments'); const days = isObj(pay.payout) && Array.isArray(pay.payout.days) ? pay.payout.days : [1, 16]; // the settings page's default
    return { vars: transferVars(days, q.today, q.en), ctx };
  }
  if ((el === 'accounts' && d === 'moves') || (el === 'inventory' && d === 'lost')) {
    const key = periodOf(q); if (!key) return { choose: PERIOD_CHOICES, about: 'period' };
    const range = periodRange(key, q.today, weekOf(await settingsOf(deps, 'general'))); if (!range) return null;
    if (el === 'accounts') {
      const m = movesVars(rows(await db.from('acc_vendor_moves').select('direction, kind, amount, on_date, voided_at').eq('vendor_id', vendor).is('voided_at', null).gte('on_date', range.from).lte('on_date', range.to).limit(1000)), key, range, q.en);
      return m.n ? { vars: m.vars, ctx } : empty('moves', m.vars);
    }
    const lots = rows(await db.from('inv_lots').select('name, status, since, created_at').eq('vendor_id', vendor).eq('status', 'مفقود').limit(1000));
    const x = lostVars(lots, key, range, q.en); return x.n ? { vars: x.vars, ctx } : empty('lost', x.vars);
  }
  if (el === 'products' && (d === 'details' || d === 'stock')) {
    const p = await findProduct(deps, q.text, q.en, q.ask.retry ? null : ctx.product, vendor);
    if (!p) return q.ask.retry ? null : { need: 'product' };
    return { vars: makerProductVars(p, d, q.ask.mode, q.en), ctx: { ...ctx, product: p._id } };
  }
  if (el === 'tickets') {
    // the requests he opened (the portal's, the auto-reply's on his behalf — no member wrote them): never a request the team opened about him
    const list = rows(await db.from('tickets').select('id, type, status, created_at, created_by').eq('vendor_id', vendor).is('created_by', null).order('created_at', { ascending: false }).limit(10));
    const t = list.find((x) => TICKET_OPEN.includes(String(x.status))) ?? list[0]; if (!t) return null;
    const v = ticketVars(t, q.en); return { vars: { ...v, 'حالة_الطلب_الفريق': v['حالة_الطلب'] }, ctx };
  }
  return null;
}
