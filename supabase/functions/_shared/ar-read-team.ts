// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s reads for the team (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c1 — decisions 21, 30–32): the data a
// member's inquiry needs, read by the server's client by the same rule as the page's RLS — the page's view permission of the member
// (member_perm_raw: N = «ده مش من صلاحياتك», nothing read), the requests he may see (ticket_can_see's rule), his own attendance and his
// own notifications. The pure part (the modes, the lines, the counts) is _shared/ar-team.js.
//   teamAnswer(deps, q) → { vars, ctx } · { vars, ctx, line } (nothing to count) · { deny: true } · { choose, about: 'mode' | 'period' } · null
// Never a phone, an address, a customer's name, a bank account, a commission, a salary — the only money is an order's value.
import { isConfirmed, orderDelayOf, orderElapsed } from './delay.js';
import { LIVE_FROM } from './legacy.js';
import { makerLines } from './portal.js';
import { autoSettings, orderLeads, type Deps } from './cs-auto-run.ts';
import { PERIOD_CHOICES, TICKET_OPEN, periodIn, periodRange } from './ar-answer.js';
import { MONEY_KEYS, moneyAnswer } from './ar-read-money.ts';
import { MORE_KEYS, moreAnswer } from './ar-read-more.ts';
import { CUST_TYPES, custAnswer, custChoices, custModeIn, custModeLabel, customerOf } from './ar-customers.js';
import { ORDER_DONE, TEAM_EMPTY, attendanceVars, inDays, modeChoices, modeLabel, numsOf, orderInMode, periodWord, sumMoney, teamModeIn, teamSpec, topNames } from './ar-team.js';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const MAX = 5000;
// the Cairo day of a moment (an order's placed_at, an event's at) — the period is days in Cairo (decision 21)
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const cairoDay = (iso: unknown) => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) ? DAY.format(new Date(t)) : ''; };
const addDay = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// a range's lower bound as a moment: the day before its first, so no Cairo hour is missed (filtered to the day after)
const since = (r: { from: string }) => addDay(r.from, -1) + 'T00:00:00Z';
async function pages(q: () => any, max = MAX): Promise<Json[]> {
  const out: Json[] = [];
  for (let i = 0; i < max; i += 1000) { const r = rows(await q().range(i, i + 999)); out.push(...r); if (r.length < 1000) break; }
  return out;
}
const settingsOf = async (deps: Deps, section: string): Promise<Json> => { const { data } = await deps.db.from('settings').select('data').eq('section', section).maybeSingle(); return isObj(data?.data) ? data.data : {}; };
const weekOf = (g: Json) => ({ 'السبت': 6, 'الأحد': 0, 'الاتنين': 1, 'الإثنين': 1 } as Record<string, number>)[String(g.week ?? '').trim()] ?? 6;

export type TeamQuery = { ask: { el: string; d: string; mode: string; period?: string; pick?: string; retry?: boolean }; text: string; en: boolean; today: string;
  memberId: string | null; tpl: string; state: Json; settings: Json; nowIso: string; sheet?: boolean;
  // a product named in a message (ar-read's own finder — the customers' rule: SKU · link · name), for «سعر منتج»
  findProduct?: ((text: string, en: boolean, lastId: unknown) => Promise<Json | null>) | null };
// `resolved` = the mode and period the answer used (kept for «محتاج شيت؟»), `sheet` = its rows as a table (asked with q.sheet — decision 29)
export type TeamAnswer = { vars: Json; ctx: Json; line?: string[]; resolved?: Json; sheet?: { title: string; rows: unknown[][] } } | { deny: true } | { need: 'product' | 'maker' } | { choose: Json[]; about: string; pick?: string } | null;

// ---------------------------------------------------------------- the data
const O_COLS = 'id, number, status, confirm, confirm_at, placed_at, total, deposit, archived_at, bosta_tracking, bosta_cod_error';
const ordersLive = (deps: Deps) => pages(() => deps.db.from('orders').select(O_COLS).gte('placed_at', LIVE_FROM).is('deleted_at', null).order('placed_at', { ascending: false }));
// the open orders' delay (the orders page's rule — the longest making days of their open lines): { order → ok | risk | late }
async function orderDelays(deps: Deps, O: Json[], today: string): Promise<Map<string, string>> {
  const open = O.filter((o) => !ORDER_DONE.includes(String(o.status ?? '')) && isConfirmed(o.confirm) && o.confirm_at);
  const out = new Map<string, string>(); if (!open.length) return out;
  const { delay: rules } = await autoSettings(deps); const leads = await orderLeads(deps, open.map((o) => String(o.id)), rules);
  for (const o of open) {
    const lead = leads.get(String(o.id)); if (lead == null) continue;
    out.set(String(o.id), orderDelayOf({ status: o.status, elapsed: orderElapsed({ confirm: o.confirm, confirmAt: o.confirm_at, placedAt: o.placed_at }, today, rules), maxLead: lead }, rules));
  }
  return out;
}
// every line of the live orders as the makers' portal reads them (one maker at a time — his own making days), the maker on each
async function lineWorld(deps: Deps, O: Json[], today: string): Promise<{ rows: Json[]; vendors: Map<string, string> }> {
  const db = deps.db; const ids = O.map((o) => String(o.id)); const items: Json[] = [];
  for (let i = 0; i < ids.length; i += 200) items.push(...rows(await db.from('order_items').select('id, order_id, sub_order_id, product_id, name, qty, total, status, expected_at, removed, vendor_id').in('order_id', ids.slice(i, i + 200)).eq('removed', false).is('dropped_at', null).limit(MAX)));
  const sids = [...new Set(items.map((it) => it.sub_order_id).filter((x) => x != null).map(String))]; const subs: Json[] = [];
  for (let i = 0; i < sids.length; i += 200) subs.push(...rows(await db.from('sub_orders').select('id, order_id, vendor_id, woo_order_id, woo_status').in('id', sids.slice(i, i + 200))));
  const pids = [...new Set(items.map((it) => it.product_id).filter((x) => x != null).map(String))]; const leads = new Map<string, number>();
  for (let i = 0; i < pids.length; i += 200) for (const x of rows(await db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 200)))) leads.set(String(x.product_id), Number(x.days));
  const vids = [...new Set(items.map((it) => it.vendor_id).filter(Boolean).map(String))];
  const V = vids.length ? rows(await db.from('vendors').select('id, name, lead_days').in('id', vids)) : [];
  const names = new Map(V.map((v) => [String(v.id), String(v.name ?? '')])); const lead = new Map(V.map((v) => [String(v.id), v.lead_days]));
  const mk = await settingsOf(deps, 'makers'); const out: Json[] = [];
  const byVendor = new Map<string, Json[]>(); for (const it of items) { const k = String(it.vendor_id ?? ''); if (!byVendor.has(k)) byVendor.set(k, []); byVendor.get(k)!.push(it); }
  const subById = new Map(subs.map((s) => [String(s.id), s])); const orderById = new Map(O.map((o) => [String(o.id), o]));
  const rulesRaw = isObj(mk.delay) ? mk.delay : null;
  for (const [v, its] of byVendor) for (const it of its) {
    // one line at a time (makerLines sorts its rows): the maker's own making days, the line's id and maker kept on its row
    const o = orderById.get(String(it.order_id)); if (!o) continue; const s = it.sub_order_id != null ? subById.get(String(it.sub_order_id)) : null;
    const r = makerLines({ items: [it], orders: [o], subs: s ? [s] : [], now: today + 'T12:00:00.000Z', leads, makerLead: lead.get(v) ?? null, rules: rulesRaw })[0];
    if (r) out.push({ ...r, vendor: v, item: String(it.id ?? ''), open: r.open && String(it.status ?? '') !== 'ملغي' });
  }
  return { rows: out, vendors: names };
}
const subKey = (r: Json) => String(r.n || r.order);

// the requests the member may see (0113's ticket_can_see on him): all with tickets.view F, else his roles' (main + extra), the ones he
// opened, the ones assigned to him or that have him in them
async function myTickets(deps: Deps, member: string, perm: string): Promise<{ list: Json[]; roles: string[] }> {
  const db = deps.db;
  const { data: p } = await db.from('profiles').select('role_id, extra_roles').eq('id', member).maybeSingle();
  const ids = [String(p?.role_id ?? ''), ...(Array.isArray(p?.extra_roles) ? p.extra_roles.map(String) : [])].filter(Boolean);
  const roles = ids.length ? rows(await db.from('roles').select('id, name').in('id', ids)).map((r) => String(r.name ?? '')).filter(Boolean) : [];
  const all = await pages(() => db.from('tickets').select('id, status, assignee_role, assignee_member, created_by, members, follow_up, created_at, resolved_at, closed_at').order('created_at', { ascending: false }), 3000);
  const see = (t: Json) => perm === 'F' || roles.includes(String(t.assignee_role ?? '')) || String(t.created_by ?? '') === member || String(t.assignee_member ?? '') === member
    || (Array.isArray(t.members) && t.members.map(String).includes(member));
  return { list: all.filter(see), roles };
}
const tkt = (t: Json) => 'TKT-' + String(t.id).padStart(4, '0');

// ---------------------------------------------------------------- the customers (4c2b — decisions 36–37)
// the customer-service page's own figures read as the member (0233's ar_member_customers — no phone, no address) and its own filters
// (_shared/ar-customers.js): «{الوضع}» from his words, else the one he picked, else ask (the picked kinds) or «ابعتلي الرقم» (the typed
// ones); the period from his words, else ask — «آخر أوردر / آخر نشاط من N يوم أو أكتر» needs none.
async function customersAnswer(deps: Deps, q: TeamQuery, member: string, en: boolean): Promise<TeamAnswer> {
  const d = String(q.ask.d); const kind = CUST_TYPES[d as keyof typeof CUST_TYPES]; if (!kind) return null;
  const L = en ? 1 : 0;
  const picked = kind === 'pick' || kind === 'num' || kind === 'days';
  const mode = picked ? (custModeIn(d, q.text) || String(q.ask.pick ?? '') || (kind === 'days' ? 'within' : '')) : '';
  const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) };
  const word = picked ? custModeLabel(d, mode, en) : '';
  if (kind === 'pick' && !word) return { choose: custChoices(d), about: 'mode' };
  if (kind === 'num' && !word) return { vars: { 'الوضع': '', 'الفترة': '' }, ctx, line: TEAM_EMPTY.custnum };
  const ago = kind === 'days' && mode.startsWith('before:');
  const needP = /\{الفترة\}/.test(String(q.tpl ?? '')) && !ago;
  const pkey = periodIn(q.text) || String(q.ask.period ?? '');
  if (needP && !pkey) return { choose: PERIOD_CHOICES, about: 'period', pick: mode };
  const range = needP ? periodRange(pkey, q.today, weekOf(await settingsOf(deps, 'general'))) : null; if (needP && !range) return null;
  const P = ago ? (en ? 'up to today' : 'لحد النهارده') : needP ? periodWord(pkey, en) : '';
  const { data, error } = await deps.db.rpc('ar_member_customers', { p_member: member });
  if (error || !Array.isArray(data)) return null; // before 0233, or a read that failed: the manager answers
  const r = custAnswer((data as Json[]).map(customerOf), d, mode, range, q.today, en);
  const base: Json = { 'الوضع': word, 'الفترة': P };
  if (!r.n && kind !== 'all') return { vars: base, ctx, line: TEAM_EMPTY[kind === 'rating' ? 'custnone' : 'cust'] };
  return { vars: { ...base, ...r.vars }, ctx, resolved: { pick: mode, period: pkey },
    ...(q.sheet && r.rows.length > 1 ? { sheet: { title: (['العملاء', 'Customers'][L]) + (word ? ' — ' + word : ''), rows: r.rows } } : {}) };
}

// ---------------------------------------------------------------- the answers
export async function teamAnswer(deps: Deps, q: TeamQuery): Promise<TeamAnswer> {
  const member = q.memberId ? String(q.memberId) : ''; if (!member) return null;
  const spec = teamSpec(q.ask.el, q.ask.d); if (!spec) return null; // an inquiry with no reader yet: the manager answers
  const db = deps.db; const en = q.en; const L = en ? 1 : 0; const key = q.ask.el + '.' + q.ask.d;
  let perm = 'F';
  if (spec.perm) {
    const { data, error } = await db.rpc('member_perm_raw', { p_member: member, key: spec.perm });
    perm = error ? 'N' : String(data ?? 'N'); if (perm === 'N' || (spec.full && perm !== 'F')) return { deny: true };
  }
  if (spec.cust) return await customersAnswer(deps, q, member, en);
  // «{الوضع}» (decision 31): his words, else the one he picked, else the inquiry's default, else ask
  let list: Json[] | null = null;
  if (spec.dyn) list = [{ k: 'any', ar: 'أي حالة متابعة', en: 'any follow-up label', re: /اي حاله|any/ },
    ...rows(await db.from('vendor_labels').select('id, name').order('sort', { ascending: true }).limit(30)).map((x) => ({ k: String(x.id), ar: String(x.name ?? ''), en: String(x.name ?? ''), re: null }))];
  const hasModes = !!(spec.modes || spec.dyn);
  const mode = hasModes ? (teamModeIn(spec, q.text, list) || String(q.ask.pick ?? '') || String(spec.def ?? '')) : '';
  if (hasModes && !mode) return { choose: modeChoices(spec, list), about: 'mode' };
  const word = hasModes ? modeLabel(spec, mode, en, list) : '';
  // the period (decision 21): his words, else the one he picked, else ask — only when the text says {الفترة}
  // a mode about «now» (4c2b2 — «في الدوام دلوقتي») needs no period: «{الفترة}» = «دلوقتي»
  const nowMode = Array.isArray(spec.now) && spec.now.includes(mode);
  const needP = /\{الفترة\}/.test(String(q.tpl ?? '')) && !nowMode;
  const pkey = periodIn(q.text) || String(q.ask.period ?? '');
  if (needP && !pkey) return { choose: PERIOD_CHOICES, about: 'period', pick: mode }; // the mode kept for the next message
  const weekStart = needP || key === 'accounts.subs' ? weekOf(await settingsOf(deps, 'general')) : 6;
  const range = needP ? periodRange(pkey, q.today, weekStart) : null; if (needP && !range) return null;
  const P = needP ? periodWord(pkey, en) : nowMode ? (en ? 'Right now' : 'دلوقتي') : '';
  const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) };
  const base: Json = { 'الوضع': word, 'الفترة': P };
  const resolved = { pick: mode, period: pkey };
  // rows: the answer's own list as a table (the sheet), its head first — only when the sheet was asked for
  const ok = (v: Json, rows?: unknown[][], title?: string) => ({ vars: { ...base, ...v }, ctx, resolved, ...(q.sheet && rows && rows.length > 1 ? { sheet: { title: title || key, rows } } : {}) });
  const empty = (k: keyof typeof TEAM_EMPTY, v: Json = {}) => ({ vars: { ...base, ...v }, ctx, line: TEAM_EMPTY[k].map((l: string) => (P ? l : l.replace(/\s*\(?\{الفترة\}\)?/g, ''))) });
  const inP = (iso: unknown) => !range || inDays(cairoDay(iso), range);
  const H = (...cols: [string, string][]) => cols.map((c) => c[L]); // a sheet's head in his language
  const oRows = (O: Json[]) => [H(['رقم الأوردر', 'Order'], ['الحالة', 'Status'], ['التأكيد', 'Confirmation'], ['القيمة', 'Value'], ['يوم الأوردر', 'Placed']),
    ...O.map((o) => ['#' + String(o.number ?? ''), String(o.status ?? ''), String(o.confirm ?? ''), Number(o.total) || 0, cairoDay(o.placed_at)])];

  // ---- 4c2b2: the messages, the assistants, the links, the team's updates (_shared/ar-read-more.ts — decision 40)
  if (MORE_KEYS.includes(key)) return await moreAnswer(deps, { key, mode, range, perm, member, en, ok, empty: empty as any, base, ctx, nowIso: q.nowIso });

  // ---- 4c2: the money (_shared/ar-read-money.ts)
  if (MONEY_KEYS.includes(key)) return await moneyAnswer(deps, { ...q, ask: { ...q.ask, sheet: !!q.sheet } }, { key, mode, pkey: String(pkey), range, perm, member, ok, empty: empty as any, ctx, weekStart, findProduct: q.findProduct ?? null });

  // ---- the orders
  if (key === 'daily.summary') {
    const O = await ordersLive(deps); const dl = await orderDelays(deps, O, q.today);
    const n = (s: string) => String([...dl.values()].filter((x) => x === s).length);
    const { data: me } = await db.from('profiles').select('role_id').eq('id', member).maybeSingle();
    const mine = me?.role_id === 'admin' ? null : rows(await db.from('profiles').select('id').eq('manager_id', member).limit(500)).map((x) => String(x.id));
    let wait = 0;
    if (mine === null || mine.length) {
      const b = db.from('hr_requests').select('id, member_id').in('status', ['جديد', 'قيد المراجعة']).limit(1000);
      wait = rows(await (mine === null ? b : b.in('member_id', mine))).filter((r) => String(r.member_id) !== member).length;
    }
    return ok({ 'الأوردرات_الجديدة': String(O.filter((o) => cairoDay(o.placed_at) === q.today).length), 'المتأخر': n('late'), 'القابل_للتأخير': n('risk'), 'المستني_موافقتك': String(wait) });
  }
  if (key === 'orders.delay') {
    const O = (await ordersLive(deps)).filter((o) => inP(o.placed_at)); const dl = await orderDelays(deps, O, q.today);
    const late = O.filter((o) => dl.get(String(o.id)) === 'late'); const risk = O.filter((o) => dl.get(String(o.id)) === 'risk');
    if (!late.length && !risk.length) return empty('late');
    const ids = [...late, ...risk].map((o) => String(o.id)); const vs: string[] = [];
    for (let i = 0; i < ids.length; i += 200) for (const it of rows(await db.from('order_items').select('vendor_id').in('order_id', ids.slice(i, i + 200)).eq('removed', false).limit(MAX))) if (it.vendor_id) vs.push(String(it.vendor_id));
    const names = new Map((vs.length ? rows(await db.from('vendors').select('id, name').in('id', [...new Set(vs)])) : []).map((v) => [String(v.id), String(v.name ?? '')]));
    return ok({ 'المتأخر': String(late.length), 'القابل_للتأخير': String(risk.length), 'أكتر_مبتكر': topNames(vs.map((v) => names.get(v) ?? ''), en, 1), 'أرقام_الأوردرات': numsOf([...late, ...risk].map((o) => o.number), en) },
      [H(['رقم الأوردر', 'Order'], ['التأخير', 'Delay'], ['الحالة', 'Status'], ['يوم الأوردر', 'Placed']),
        ...[...late, ...risk].map((o) => ['#' + String(o.number ?? ''), dl.get(String(o.id)) === 'late' ? (en ? 'late' : 'متأخر') : (en ? 'at risk' : 'قابل للتأخير'), String(o.status ?? ''), cairoDay(o.placed_at)])]);
  }
  if (key === 'orders.status' || key === 'orders.confirm' || key === 'orders.value' || key === 'orders.shipping') {
    const O = (await ordersLive(deps)).filter((o) => inP(o.placed_at) && orderInMode(q.ask.d, mode, o));
    if (!O.length) return empty('none');
    const n = O.length; const x: Json = { 'العدد': String(n), 'إجمالي_القيمة': sumMoney(O, 'total', en), 'أرقام_الأوردرات': numsOf(O.map((o) => o.number), en) };
    if (key === 'orders.confirm') x['العربون'] = sumMoney(O, 'deposit', en);
    if (key === 'orders.value') x['متوسط_الأوردر'] = sumMoney([{ v: O.reduce((s, o) => s + (Number(o.total) || 0), 0) / n }], 'v', en);
    if (key === 'orders.shipping') x['شركة_الشحن'] = en ? 'Bosta' : 'بوسطة';
    return ok(x, oRows(O));
  }
  if (key === 'orders.ship') {
    const DONE = ['delivered', 'returned', 'lost', 'damaged', 'cancelled']; const STUCK = 3; const now = Date.parse(q.nowIso) || Date.now();
    const cols = 'order_id, company, tracking, stage, carrier_state, stage_at, started_at, finished_at';
    const done = DONE.includes(mode);
    const T = done ? rows(await db.from('order_tracking').select(cols).eq('stage', mode).gte('stage_at', since(range ?? { from: addDay(q.today, -30) })).limit(MAX)).filter((t) => inP(t.stage_at))
      : rows(await db.from('order_tracking').select(cols).is('finished_at', null).limit(MAX));
    const daysIn = (t: Json) => { const ms = Date.parse(String(t.stage_at ?? t.started_at ?? '')); return Number.isFinite(ms) ? Math.max(0, Math.floor((now - ms) / 86400000)) : 0; };
    const hit = T.filter((t) => (mode === 'open' ? !DONE.includes(String(t.stage)) : mode === 'stuck' ? !DONE.includes(String(t.stage)) && (String(t.stage) === 'failed' || daysIn(t) > STUCK) : String(t.stage) === mode));
    if (!hit.length) return empty('none');
    const O = new Map<string, Json>(); const ids = hit.map((t) => String(t.order_id));
    for (let i = 0; i < ids.length; i += 200) for (const o of rows(await db.from('orders').select('id, number, placed_at, deleted_at').in('id', ids.slice(i, i + 200)).gte('placed_at', LIVE_FROM).is('deleted_at', null))) O.set(String(o.id), o);
    const L = hit.filter((t) => O.has(String(t.order_id))); if (!L.length) return empty('none');
    const cos = new Map(rows(await db.from('shipping_companies').select('id, name').limit(200)).map((c) => [String(c.id), String(c.name ?? '')]));
    const stageW = (k: string) => { const md = (spec.modes || []).find((x: Json) => x.k === k); return md ? String(en ? md.en : md.ar) : k; };
    return ok({ 'العدد': String(L.length), 'أرقام_الأوردرات': numsOf(L.map((t) => (O.get(String(t.order_id)) as Json).number), en), 'شركة_الشحن': topNames(L.map((t) => cos.get(String(t.company)) || String(t.company ?? '')), en, 2) },
      [H(['رقم الأوردر', 'Order'], ['شركة الشحن', 'Company'], ['رقم التتبع', 'Tracking'], ['المرحلة', 'Stage'], ['بقالها (يوم)', 'Days in stage']),
        ...L.map((t) => ['#' + String((O.get(String(t.order_id)) as Json).number ?? ''), cos.get(String(t.company)) || String(t.company ?? ''), String(t.tracking ?? ''), stageW(String(t.stage ?? '')), daysIn(t)])]);
  }
  if (key === 'orders.update') {
    let nums: unknown[] = [];
    if (mode === 'new') nums = (await ordersLive(deps)).filter((o) => inP(o.placed_at)).map((o) => o.number);
    else if (mode === 'delete') nums = rows(await db.from('orders').select('number, deleted_at').gte('placed_at', LIVE_FROM).not('deleted_at', 'is', null).gte('deleted_at', since(range!)).limit(MAX)).filter((o) => inP(o.deleted_at)).map((o) => o.number);
    else {
      const ev = await pages(() => db.from('order_events').select('order_id, at').eq('kind', 'status').gte('at', since(range!)));
      const ids = [...new Set(ev.filter((e) => inP(e.at)).map((e) => String(e.order_id)))];
      for (let i = 0; i < ids.length; i += 200) nums.push(...rows(await db.from('orders').select('number').in('id', ids.slice(i, i + 200)).gte('placed_at', LIVE_FROM).is('deleted_at', null)).map((o) => o.number));
    }
    const k = [...new Set(nums.map(String))]; if (!k.length) return empty('none');
    return ok({ 'العدد': String(k.length), 'أرقام_الأوردرات': numsOf(k, en) });
  }

  // ---- the sub-orders and the makers (the lines)
  if (key === 'subs.status' || key === 'subs.delay' || key === 'makers.making' || key === 'makers.subs' || key === 'subs.update') {
    const O = await ordersLive(deps); const W = await lineWorld(deps, O, q.today);
    const conf = new Set(O.filter((o) => isConfirmed(o.confirm)).map((o) => String(o.number ?? o.id)));
    let R = W.rows.filter((r) => inP(r.placed + 'T12:00:00Z'));
    const vname = (r: Json) => W.vendors.get(String(r.vendor)) ?? '';
    const subsOut = (L: Json[]) => [...new Set(L.map(subKey))];
    const lRows = (L: Json[]) => [H(['الأوردر الفرعي', 'Sub-order'], ['المبتكر', 'Maker'], ['المنتج', 'Product'], ['حالة المنتج', 'Product status'], ['التأخير', 'Delay'], ['تاريخ التبليغ', 'Notified']),
      ...L.map((r) => ['#' + subKey(r), vname(r), String(r.name ?? r.prod ?? ''), String(r.ss ?? ''), r.delivery === 'late' ? (en ? 'late' : 'متأخر') : r.delivery === 'risk' ? (en ? 'at risk' : 'قابل للتأخير') : '', String(r.exp ?? '').slice(0, 10)])];
    if (key === 'subs.status') {
      R = R.filter((r) => r.open && (mode === 'open' || r.ss === mode));
      const S = subsOut(R); if (!S.length) return empty('none');
      const waitN = subsOut(R.filter((r) => !r.exp));
      return ok({ 'العدد': String(S.length), 'المبتكرين': topNames(R.map(vname), en), 'مستني_التبليغ': String(waitN.length), 'أرقام_الأوردرات_الفرعية': numsOf(waitN.length ? waitN : S, en) }, lRows(R));
    }
    if (key === 'subs.delay') {
      const late = subsOut(R.filter((r) => r.open && r.delivery === 'late')); const risk = subsOut(R.filter((r) => r.open && r.delivery === 'risk' && !late.includes(subKey(r))));
      if (!late.length && !risk.length) return empty('sublate');
      return ok({ 'المتأخر': String(late.length), 'القابل_للتأخير': String(risk.length), 'المبتكرين': topNames(R.filter((r) => r.open && (r.delivery === 'late' || r.delivery === 'risk')).map(vname), en), 'أرقام_الأوردرات_الفرعية': numsOf([...late, ...risk], en) },
        lRows(R.filter((r) => r.open && (r.delivery === 'late' || r.delivery === 'risk'))));
    }
    if (key === 'subs.update') {
      let L: Json[];
      if (mode === 'new') L = R;
      else {
        const ev = await pages(() => db.from('order_events').select('item_id, new_value, at').eq('kind', 'item_status').gte('at', since(range!)));
        const hit = new Set(ev.filter((e) => inP(e.at) && (mode === 'edit' || String(e.new_value ?? '').replace(/"/g, '') === 'ملغي')).map((e) => String(e.item_id)));
        L = W.rows.filter((r) => hit.has(r.item));
      }
      const S = subsOut(L); if (!S.length) return empty('none');
      return ok({ 'العدد': String(S.length), 'المبتكرين': topNames(L.map(vname), en), 'أرقام_الأوردرات_الفرعية': numsOf(S, en) }, lRows(L));
    }
    if (key === 'makers.making') {
      const L = mode === 'cancelled' ? R.filter((r) => r.ss === 'ملغي') : R.filter((r) => r.open && r.delivery === mode);
      const S = subsOut(L); if (!S.length) return empty('none');
      const pcs = L.reduce((s, r) => s + (Number(r.qty) || 1), 0);
      return ok({ 'العدد': String(S.length), 'المبتكرين': topNames(L.map(vname), en), 'القطع': en ? pcs + (pcs === 1 ? ' piece' : ' pieces') : pcs === 1 ? 'قطعة واحدة' : pcs === 2 ? 'قطعتين' : pcs + (pcs <= 10 ? ' قطع' : ' قطعة') }, lRows(L));
    }
    // makers.subs: open · confirmed and not notified yet · in progress
    const L = R.filter((r) => r.open && (mode === 'any' || (mode === 'confirmed' && !r.exp && conf.has(String(r.order))) || (mode === 'in_progress' && r.ss === 'قيد التنفيذ')));
    const S = subsOut(L); if (!S.length) return empty('none');
    return ok({ 'العدد': String(S.length), 'المبتكرين': topNames(L.map(vname), en), 'أرقام_الأوردرات_الفرعية': numsOf(S, en) }, lRows(L));
  }
  if (key === 'makers.update') {
    const map: Record<string, string[]> = { add: ['vendor.create'], delete: ['vendor.delete', 'vendor.archive', 'vendor.remove'], edit: ['vendor.update', 'vendor.bank', 'vendor.contract', 'vendor.photo'],
      brand: ['vendor.brand', 'vendor.brand.site'], status: ['vendor.status'] };
    const logs = (await pages(() => db.from('activity_log').select('entity_id, at').in('action', map[mode] ?? []).gte('at', since(range!)), 2000)).filter((l) => inP(l.at));
    const ids = [...new Set(logs.map((l) => String(l.entity_id ?? '')).filter(Boolean))]; if (!ids.length) return empty('none');
    const names = rows(await db.from('vendors').select('id, name').in('id', ids.slice(0, 200))).map((v) => String(v.name ?? ''));
    return ok({ 'العدد': String(ids.length), 'المبتكرين': topNames(names, en) || (en ? 'makers removed since' : 'مبتكرين اتمسحوا') });
  }
  if (key === 'makers.label') {
    const V = rows(await db.from('vendors').select('id, name, label').is('archived_at', null).not('label', 'is', null).limit(MAX)).filter((v) => v.label && (mode === 'any' || String(v.label) === mode));
    if (!V.length) return empty('nonow');
    const lab = new Map((list ?? []).map((x) => [String(x.k), String(x.ar)]));
    return ok({ 'العدد': String(V.length), 'المبتكرين': topNames(V.map((v) => v.name), en, 8) }, [H(['المبتكر', 'Maker'], ['حالة المتابعة', 'Follow-up label']), ...V.map((v) => [String(v.name ?? ''), lab.get(String(v.label)) ?? String(v.label ?? '')])]);
  }

  // ---- the products and the stock room
  if (key === 'products.stock') {
    const Pr = await pages(() => db.from('products').select('name, lang, translation_ids, stock_status, stock_quantity, manage_stock').eq('status', 'publish').is('trashed_at', null), 20000);
    // one row a product: the non-Arabic one, or the Arabic one without an English twin (the products' register rule)
    const one = Pr.filter((p) => p.lang !== 'ar' || !(isObj(p.translation_ids) && p.translation_ids.en != null));
    const out = one.filter((p) => p.stock_status === 'outofstock'); const qty = (p: Json) => Number(p.stock_quantity);
    const left1 = one.filter((p) => p.manage_stock && p.stock_status === 'instock' && qty(p) === 1); const left3 = one.filter((p) => p.manage_stock && p.stock_status === 'instock' && qty(p) >= 2 && qty(p) <= 3);
    if (!out.length && !left1.length && !left3.length) return empty('stock');
    return ok({ 'نفد': String(out.length), 'باقي_قطعة': String(left1.length), 'قرب_يخلص': String(left3.length), 'المنتجات': topNames([...out, ...left1, ...left3].map((p) => p.name), en, 6) },
      [H(['المنتج', 'Product'], ['الوضع', 'State'], ['الكمية', 'Quantity']), ...out.map((p) => [String(p.name ?? ''), en ? 'out of stock' : 'نفد', 0]),
        ...left1.map((p) => [String(p.name ?? ''), en ? 'one left' : 'باقي قطعة', 1]), ...left3.map((p) => [String(p.name ?? ''), en ? 'running low' : 'قرب يخلص', Number(p.stock_quantity) || 0])]);
  }
  if (key === 'products.update') {
    const logs = (await pages(() => db.from('activity_log').select('action, entity_id, at').in('action', ['product.create', 'product.duplicate', 'product.save', 'product.bulk', 'product.images.add']).gte('at', since(range!)), 3000)).filter((l) => inP(l.at));
    const ids = (acts: string[]) => new Set(logs.filter((l) => acts.includes(String(l.action))).map((l) => String(l.entity_id ?? ''))).size;
    const wait = rows(await db.from('inv_lots').select('id').eq('reason', 'مرتجع').eq('status', 'بانتظار الفحص').is('closed_at', null).limit(MAX)).length;
    return ok({ 'اتنشر': String(ids(['product.create', 'product.duplicate'])), 'اتعدّل': String(ids(['product.save', 'product.bulk', 'product.images.add'])), 'مرتجع_مستني_الفحص': String(wait) });
  }
  if (key === 'inventory.gather') {
    const C = rows(await db.from('inv_consolidations').select('id').is('closed_at', null).limit(500)); if (!C.length) return empty('gather');
    const ci = rows(await db.from('inv_consolidation_items').select('consolidation_id, item_id').in('consolidation_id', C.map((c) => c.id)).limit(MAX));
    const items = [...new Set(ci.map((x) => String(x.item_id)))];
    const there = new Set<string>(); for (let i = 0; i < items.length; i += 200) for (const l of rows(await db.from('inv_lots').select('item_id').in('item_id', items.slice(i, i + 200)).is('closed_at', null))) there.add(String(l.item_id));
    const waiting = C.filter((c) => ci.some((x) => String(x.consolidation_id) === String(c.id) && !there.has(String(x.item_id)))).length;
    const arrived = items.filter((i) => there.has(i)).length;
    return ok({ 'تجميعات_مفتوحة': String(C.length), 'أوردرات_مستنية': String(waiting), 'القطع': en ? arrived + ' of ' + items.length + ' pieces in' : arrived + ' من ' + items.length + ' قطعة وصلت' });
  }
  if (key === 'inventory.lost') {
    const when = (l: Json) => [l.updated_at, l.created_at].filter(Boolean).map(String).sort().pop() ?? '';
    const lots = rows(await db.from('inv_lots').select('vendor_id, created_at, updated_at').eq('status', 'مفقود').limit(MAX)).filter((l) => inP(when(l)));
    if (!lots.length) return empty('lost');
    const vids = [...new Set(lots.map((l) => String(l.vendor_id ?? '')).filter(Boolean))];
    const names = new Map((vids.length ? rows(await db.from('vendors').select('id, name').in('id', vids)) : []).map((v) => [String(v.id), String(v.name ?? '')]));
    return ok({ 'المفقودات': String(lots.length), 'المبتكرين': topNames(lots.map((l) => names.get(String(l.vendor_id ?? '')) ?? ''), en) || (en ? 'no maker named' : 'من غير مبتكر') });
  }

  // ---- the requests, the member's own
  if (key === 'tickets.kind') {
    const { list, roles } = await myTickets(deps, member, perm); const open = list.filter((t) => TICKET_OPEN.includes(String(t.status)));
    const role = open.filter((t) => roles.includes(String(t.assignee_role ?? '')));
    const late = role.filter((t) => t.follow_up && String(t.follow_up) < q.today).length;
    return ok({ 'المفتوحة': String(role.length), 'المتأخرة': String(late), 'المستنياك': String(open.filter((t) => String(t.assignee_member ?? '') === member).length) });
  }
  if (key === 'tickets.update') {
    const { list } = await myTickets(deps, member, perm);
    const T = mode === 'new' ? list.filter((t) => inP(t.created_at)) : mode === 'resolved' ? list.filter((t) => t.resolved_at && inP(t.resolved_at))
      : mode === 'closed' ? list.filter((t) => t.closed_at && inP(t.closed_at)) : list.filter((t) => TICKET_OPEN.includes(String(t.status)) && t.follow_up && String(t.follow_up) < q.today && inP(t.created_at));
    if (!T.length) return empty('none');
    return ok({ 'العدد': String(T.length), 'أرقام_الطلبات': T.slice(0, 10).map(tkt).join(en ? ', ' : '، ') + (T.length > 10 ? (en ? ' and ' + (T.length - 10) + ' more' : ' و' + (T.length - 10) + ' تانيين') : '') },
      [H(['رقم الطلب', 'Request'], ['الحالة', 'Status'], ['الفريق', 'Team'], ['اتفتح', 'Opened']), ...T.map((t) => [tkt(t), String(t.status ?? ''), String(t.assignee_role ?? ''), cairoDay(t.created_at)])]);
  }
  if (key === 'team.state') {
    const att = rows(await db.from('hr_attendance').select('day, in_at, out_at').eq('member_id', member).gte('day', range!.from).lte('day', range!.to).limit(500));
    const now = Date.parse(q.nowIso);
    const days = att.map((a) => { const i = Date.parse(String(a.in_at ?? '')); const o = a.out_at ? Date.parse(String(a.out_at)) : (String(a.day) === q.today ? now : NaN);
      return { day: String(a.day), mins: Number.isFinite(i) && Number.isFinite(o) && o > i ? Math.round((o - i) / 60000) : 0 }; });
    const { data: dows } = await db.rpc('hr_member_dows', { p_member: member }); const W = Array.isArray(dows) ? dows.map(Number) : [1, 2, 3, 4, 7];
    const { data: dm } = await db.rpc('hr_day_minutes', { p_member: member });
    const hol = rows(await db.from('hr_holidays').select('day, days, status').eq('status', 'مؤكد').limit(200));
    const holiday = (d: string) => hol.some((h) => { const n = Math.max(1, Number(h.days) || 1); return d >= String(h.day) && d <= addDay(String(h.day), n - 1); });
    const work: string[] = []; for (let d = range!.from; d <= range!.to && d <= q.today; d = addDay(d, 1)) { const iso = new Date(d + 'T12:00:00Z').getUTCDay() || 7; if (W.includes(iso) && !holiday(d)) work.push(d); }
    const leave: string[] = [];
    for (const r of rows(await db.from('hr_requests').select('type, from_day, to_day, status').eq('member_id', member).eq('status', 'موافق').like('type', 'إجازة%').lte('from_day', range!.to).limit(200))) {
      for (let d = String(r.from_day); r.to_day && d <= String(r.to_day); d = addDay(d, 1)) leave.push(d);
    }
    return ok(attendanceVars(days, work, leave, Number(dm) || 480, en));
  }
  if (key === 'mine.personal') {
    // his own notifications (addressed to him); read = alerts.read_at or his row in alert_reads (0006)
    const A0 = rows(await db.from('alerts').select('id, title, at, read_at').eq('user_id', member).gte('at', since(range!)).order('at', { ascending: false }).limit(500)).filter((a) => inP(a.at));
    const seen = new Set<string>(); const aids = A0.map((a) => a.id);
    for (let i = 0; i < aids.length; i += 200) for (const r of rows(await db.from('alert_reads').select('alert_id').eq('user_id', member).in('alert_id', aids.slice(i, i + 200)))) seen.add(String(r.alert_id));
    const A = A0.filter((a) => mode === 'all' || (!a.read_at && !seen.has(String(a.id))));
    if (!A.length) return empty('mine');
    return ok({ 'العدد': String(A.length), 'آخر_إشعار': String(A[0].title ?? '').replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').slice(0, 80).trim() || (en ? 'a notification' : 'إشعار') },
      [H(['الإشعار', 'Notification'], ['إمتى', 'When']), ...A.map((a) => [String(a.title ?? '').replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').slice(0, 120).trim(), cairoDay(a.at)])]);
  }
  return null;
}
