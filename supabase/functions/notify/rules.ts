// notify — the rules of the notifications' new structure (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md, 0157).
// Every tick (15 minutes) runs the admin's rules (notif_rules) that are due: each names an element › a type › a state of the catalogue
// (_shared/notif-catalog.js); `entities()` below reads what is in that state now (a «state»), what happened since the rule's last run
// (an «event»), or the date coming (a «due»), and _shared/notif-engine.js writes the `alerts` rows for the rule's roles and hides the
// old ones by the rule's «تفاصيل الظهور». The bell draws the sections from notif_sections. The channels: a rule that names e-mail /
// WhatsApp also sends its new rows to each member (outboundPlan → index.ts sendOut), while the admin's switch of the channel is on
// (Safwat 24 Nov: e-mail on, WhatsApp off until its API is turned on). Nothing here logs a phone, an address or a text.
import { catalogue as CAT, customerPlan, dayExtras, fastRules, hidePlan, lateOrder, makerPlan, nowOf, orderExtras, outboundPlan, partKey, partOfKey, permOf, reportPlan, runsNow, windowSince, writePlan } from '../_shared/notif-engine.js';
import '../_shared/campaign-safety.js'; // 0285: why a campaign stopped by itself (globalThis.IBCampSafety.STOP_WHY — one file with the page's)
import { BUSY_MIN, cronSplit } from '../_shared/dev-check.js'; // 0235: the scheduler's «job startup timeout» is the database's, not the job's
import { STAGE_DONE, bostaDone } from '../_shared/bosta.js'; // Safwat 2 Dec: a finished shipment's COD refusal is no alert
import { slotOf } from '../_shared/bosta-cashout.js'; // the shipping plan task 6: Bosta's Wednesday transfer reminders
import { SHIP_STUCK_DAYS } from '../_shared/agent-facts.js'; // «حالة الشحن»: the «التتبع» tab's own «stuck»
import { LIVE_FROM } from '../_shared/legacy.js';
import { firstNameOf } from '../_shared/cs-wa.js'; // SF-035: the name of an order of the new shop comes from an open form // phase 9: the imported old orders raise nothing
import { KINDS as TEAM_KINDS, KIND_STATE as TEAM_STATE, KIND_WORD as TEAM_WORD, TEAM_LOG, eventsOf as teamEventsOf } from '../_shared/team-changes.js'; // «أعضاء الفريق › تحديث»: the members' own changes
import { delayRules, isConfirmed, leadBy, lineDelayOf, lineElapsed, lineIsOpen, orderDelayOf, orderElapsed } from '../_shared/delay.js';
import { conversationExtras, daysWord, makerExtras, memberExtras, minutesWord, productExtras, ticketExtras } from '../_shared/alert-extras.js'; // phase 6: every element's own variables
import { AR_LOG, KINDS as AR_KINDS, eventsOf as arEventsOf, lineOf as arLineOf, linkOf as arLinkOf } from '../_shared/ar-changes.js'; // «الرد الآلي › تحديث»: the engine's own look

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
// group / n / pcs / st: who the alert is about and its counts — the bell draws and groups by them (alerts.meta — the bell's redesign)
export type Group = { g: 'vendor' | 'member' | 'agent' | 'customer'; id: string; name: string };
// a batch of trends in one line: how many, by source, and the first one's title (0175 — the trends from free sources)
const TREND_PF: Record<string, string> = { youtube: 'يوتيوب', google: 'بحث جوجل', instagram: 'إنستجرام', tiktok: 'تيك توك', facebook: 'فيسبوك', web: 'مواقع' };
export function trendLine(l: Json[]): string {
  const by = new Map<string, number>(); for (const t of l) { const p = TREND_PF[String(t.platform ?? 'web')] ?? 'مواقع'; by.set(p, (by.get(p) ?? 0) + 1); }
  const parts = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([p, n]) => p + ' ' + n);
  return l.length + ' تريند جديد' + (by.size > 1 ? ' (' + parts.join(' · ') + ')' : by.size ? ' من ' + [...by.keys()][0] : '') + ' — ' + String(l[0].title ?? '').slice(0, 60);
}
export type Ent = { id: string; name?: string; ref?: string; state?: string; line?: string; entity?: string; users?: string[]; only?: boolean; perm?: [string, string]; per?: Json;
  group?: Group; n?: number; pcs?: number; st?: string; o?: OrderFacts;
  // a maker's alert (Safwat 25 Nov — the maker's card): his sub-orders' numbers to copy, and a short line of the state (an amount, a wait)
  nums?: string[]; sm?: string;
  // the system's variables' values (2026-12-05-alert-vars.md) — and a customer's message's (0217)
  x?: Record<string, string>;
  // «أوردر جديد» (0263): the order's products' value, no shipping — which of the customer's two messages; `placed` — the order's own time:
  // the message of one placed a moment ago does not wait for the end of the quiet hours (customerPlan — Safwat 26 Dec)
  val?: number; placed?: string;
  // what the element's variables are read by (phase 6 — withExtras): a request's id, a product's id or SKU; a maker / a member by `group`
  xk?: { t?: string; p?: string; sku?: string } };
// an order's alert (customer service — Safwat 25 Nov): its status, its delay, its sub-orders and the makers behind the delay
export type MakerRow = { n: string; p: number; s: string; d: string };
// x = the system's variables of the order (2026-12-05-alert-vars.md — notif-engine orderExtras): the total, the payment's kind, the
// governorate's name … never a phone or an address
export type OrderFacts = { status: string; dl: string; subs: number; late: string[]; risk: string[]; mk: MakerRow[]; x?: Record<string, string> };
type Ctx = { now: string; nowMs: number; cairo: { day: string; time: string } };

const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const D = 86400_000;
const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * D).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / D);
const monthEnd = (day: string) => { const [y, m] = day.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const money = (n: number) => Math.round(n).toLocaleString('en-US') + ' ج.م';
const cairoDay = (iso: string) => { try { return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch { return String(iso).slice(0, 10); } };
// a person's name for the bell (the auto-reply's alerts): never digits that may be a phone — a WhatsApp / Messenger profile name can be one
const safeName = (v: unknown, def: string) => { const t = String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60); return !t || /\d[\d\s()+-]{5,}\d/.test(t) ? def : t; };
const LIMIT = 2000;
const OPEN_ORDER = ['جاري التنفيذ', 'معلّق', 'جاهز للشحن', 'قيد الشحن'];
const NEW_OFF = new Set(['ملغي', 'فشل', 'استرجاع']); // «أوردر جديد» to the customer: never for an order already closed this way
const ITEM_DONE = ['تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'مرتجع للمورد', 'ملغي', 'اتسلم'];
const CUSTODY = 'أوبريشن'; // Safwat 24 Nov: the operations' custody = the «أوبريشن» account (0141)
const BASE_EXPENSES = ['المرتبات', 'الاشتراكات', 'الإعلانات'];

// ---------------------------------------------------------------- the people and the settings

type World = { members: Json[]; roles: Json[]; settings: Record<string, Json>; cache: Map<string, Promise<Ent[]>>; reads?: Map<string, Promise<unknown>> };
// usage plan decision 21: the tick already read the team, the roles and the settings (index.ts context — the same rows, the same columns
// and sections and more) — handed over, they are not read a second time; a caller without them (a test, the admin's preview) reads them here
export type Base = { roles: Json[]; members: Json[]; settings: Record<string, Json> };
async function world(db: Db, base?: Base | null): Promise<World> {
  if (base) return { roles: base.roles, members: base.members, settings: base.settings, cache: new Map(), reads: new Map() };
  const [roles, members, st] = await Promise.all([
    db.from('roles').select('id, name, permissions, level_perms').limit(200),
    db.from('profiles').select('id, name, role_id, extra_roles, level, custom_perms, manager_id, status').eq('status', 'active').limit(500),
    // «notif_eta» صف لوحده (Safwat 21 Dec) — من غيره وقت التوصيل بيتحسب بالافتراضي والمحرّك مابيشوفش اللي الأدمن حفظه
    db.from('settings').select('section, data').in('section', ['hr', 'cs', 'makers', 'system', 'bosta', 'notif_eta']),
  ]);
  const settings: Record<string, Json> = {}; for (const r of rows(st)) settings[String(r.section)] = isObj(r.data) ? r.data : {};
  return { roles: rows(roles), members: rows(members), settings, cache: new Map(), reads: new Map() };
}
// one read a tick of a table several rules ask the same way (usage plan decision 19 — the assistants' list was asked by every «الذكاء
// الاصطناعي» rule)
const onceA = <T>(w: World, key: string, read: () => Promise<T>): Promise<T> => {
  if (!w.reads) w.reads = new Map();
  const hit = w.reads.get(key) as Promise<T> | undefined; if (hit) return hit;
  const p = read(); w.reads.set(key, p); return p;
};
const rolesOfMember = (m: Json) => [m.role_id].concat(Array.isArray(m.extra_roles) ? m.extra_roles : []);
// the members of a team by its id or its current name (a request's «assignee_role» is the team's name — 0128)
function teamMembers(w: World, role: unknown): string[] {
  const r = w.roles.find((x) => x.id === role || String(x.name) === String(role)); const id = r ? r.id : null;
  return id ? w.members.filter((m) => rolesOfMember(m).includes(id)).map((m) => String(m.id)) : [];
}
const nameOf = (w: World, id: unknown) => { const m = w.members.find((x) => String(x.id) === String(id)); return m ? String(m.name) : 'عضو'; };
const mem = (w: World, id: unknown): Group => ({ g: 'member', id: String(id), name: nameOf(w, id) });
const ven = (v: Json | null | undefined, id?: unknown): Group | undefined => (v || id ? { g: 'vendor', id: String(v ? v.id : id), name: v ? String(v.name) : 'مبتكر' } : undefined);
// a team entity names the member it concerns and his manager (a partial «hr.view» sees no one else's)
const about = (w: World, id: unknown): string[] => { const m = w.members.find((x) => String(x.id) === String(id)); return [String(id)].concat(m && m.manager_id ? [String(m.manager_id)] : []); };

// ---------------------------------------------------------------- the orders and their lines (the delay — the settings' rules)

type OrdersRead = { O: Json[]; lines: Json[]; V: Map<string, Json>; orderState: Map<string, string>; lineState: Map<string, string>; subNo: Map<string, string>; states: Map<string, string>; eta: Map<string, string> };
async function ordersRead(db: Db, w: World, ctx: Ctx): Promise<OrdersRead> {
  const today = ctx.cairo.day; const DR = delayRules((w.settings.makers ?? {}).delay);
  // the total, the deposit, the payment, the source and the governorate: the alert's system variables (2026-12-05-alert-vars.md);
  // the governorates' names (woo_states) — a code's name, never the address
  const [o, v, gs] = await Promise.all([
    db.from('orders').select('id, number, customer_name, status, status_custom, woo_status, confirm, confirm_at, placed_at, updated_at, bosta_tracking, bosta_cod_error, total, deposit, payment_method, payment_title, customer_state, attr_type, utm_source, ad_platform').in('status', OPEN_ORDER).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(LIMIT),
    db.from('vendors').select('id, name, lead_days, status').limit(LIMIT),
    db.from('woo_states').select('code, name').limit(500),
  ]);
  const O = rows(o); const V = new Map(rows(v).map((x) => [String(x.id), x]));
  const states = new Map(rows(gs).map((x) => [String(x.code), String(x.name ?? '')]));
  const lines: Json[] = [];
  for (let i = 0; i < O.length; i += 300) lines.push(...rows(await db.from('order_items').select('id, order_id, sub_order_id, vendor_id, product_id, name, qty, status, expected_at, pulled').in('order_id', O.slice(i, i + 300).map((x) => x.id)).eq('removed', false).limit(10_000)));
  // the sub-orders' own status on the site — a line whose sub-order the site closed (shipped, completed …) is never late (lineIsOpen)
  // and their number on the site (the maker's card lists them to copy — Safwat 25 Nov)
  const SO = new Map<string, string>(); const subNo = new Map<string, string>();
  for (let i = 0; i < O.length; i += 300) for (const x of rows(await db.from('sub_orders').select('id, woo_status, woo_order_id').in('order_id', O.slice(i, i + 300).map((y) => y.id)).limit(10_000))) {
    SO.set(String(x.id), String(x.woo_status ?? '')); if (x.woo_order_id != null) subNo.set(String(x.id), String(x.woo_order_id)); }
  const pids = [...new Set(lines.map((x) => x.product_id).filter((x) => x != null))];
  const PL = new Map<string, number>(); for (let i = 0; i < pids.length; i += 500) for (const x of rows(await db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 500)))) PL.set(String(x.product_id), Number(x.days));
  const orderState = new Map<string, string>(); const lineState = new Map<string, string>();
  // «وقت التوصيل المتوقع» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-estimated-delivery.md): the longest making days of the
  // order's products (the product's own, else its maker's, else the default) + the shipping days — the text is the catalogue's (etaOf)
  const eta = new Map<string, string>(); const etaCfg = w.settings.notif_eta ?? {};
  for (const ord of O) {
    const ov = { confirm: ord.confirm, confirmAt: ord.confirm_at, placedAt: ord.placed_at };
    const mine = lines.filter((x) => String(x.order_id) === String(ord.id));
    const leadOf = (it: Json) => { const vd = it.vendor_id ? V.get(String(it.vendor_id)) : null; return leadBy(it.product_id != null ? PL.get(String(it.product_id)) : null, vd ? vd.lead_days : null, DR); };
    const open = mine.filter((x) => x.vendor_id && !ITEM_DONE.includes(String(x.status)) && lineIsOpen({ siteStatus: (x.sub_order_id != null && SO.get(String(x.sub_order_id))) || ord.woo_status, pulled: x.pulled, status: x.status }));
    const maxLead = open.length ? Math.max(...open.map(leadOf)) : null;
    const withMaker = mine.filter((x) => x.vendor_id);
    eta.set(String(ord.id), CAT.etaOf(withMaker.length ? Math.max(...withMaker.map(leadOf)) : null, etaCfg, today) as string);
    orderState.set(String(ord.id), orderDelayOf({ status: ord.status, elapsed: orderElapsed(ov, today, DR), maxLead }, DR) || 'ok');
    for (const it of open) lineState.set(String(it.id), lineDelayOf(lineElapsed({ notifiedAt: it.expected_at, ...ov }, today, DR), leadOf(it), true, DR, ord.status) || 'ok');
  }
  return { O, lines, V, orderState, lineState, subNo, states, eta };
}
// «وقت التوصيل المتوقع» for the customers' alerts (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-estimated-delivery.md): the longest
// making days of each order's products (the product's own, else its maker's, else the default) → the catalogue's text (etaOf) by order id —
// `today` (Cairo) is the day the message leaves, which the «تاريخين» shape counts its working days from.
// Items need `order_id`, `vendor_id` and `product_id`; an order with no maker's line takes the admin's default text.
async function etaByOrder(db: Db, w: World, items: Json[], today: string): Promise<Map<string, string>> {
  const DR = delayRules((w.settings.makers ?? {}).delay); const cfg = w.settings.notif_eta ?? {};
  const mine = items.filter((x) => x && x.vendor_id);
  const pids = [...new Set(mine.map((x) => x.product_id).filter((x) => x != null))];
  const vids = [...new Set(mine.map((x) => String(x.vendor_id)))].slice(0, 1000);
  const PL = new Map<string, number>();
  for (let i = 0; i < pids.length; i += 500) for (const x of rows(await db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 500)))) PL.set(String(x.product_id), Number(x.days));
  const V = new Map(vids.length ? rows(await db.from('vendors').select('id, lead_days').in('id', vids).limit(1000)).map((v) => [String(v.id), v.lead_days]) : []);
  const days = new Map<string, number>();
  for (const it of mine) { const n = leadBy(it.product_id != null ? PL.get(String(it.product_id)) ?? null : null, V.get(String(it.vendor_id)) ?? null, DR);
    const k = String(it.order_id); if (!days.has(k) || n > (days.get(k) as number)) days.set(k, n); }
  const out = new Map<string, string>();
  for (const id of new Set(items.map((x) => String(x.order_id)))) out.set(id, CAT.etaOf(days.get(id) ?? null, cfg, today) as string);
  return out;
}
// a maker's line's number: its sub-order's on the site, else its order's (an order of one maker has no sub-order)
const lineNo = (r: OrdersRead, it: Json): string => {
  const sub = it.sub_order_id != null ? r.subNo.get(String(it.sub_order_id)) : undefined; if (sub) return sub;
  const o = r.O.find((x) => String(x.id) === String(it.order_id)); return o ? String(o.number ?? o.id) : '';
};
const NUMS_MAX = 30;
const ref = (o: Json) => 'IB-' + String(o.number ?? o.id);
const ageOf = (o: Json, today: string) => daysBetween(String(o.placed_at ?? today).slice(0, 10), today);
// a sub-order = the lines of one maker in one order
function subsOf(r: OrdersRead, pick: (it: Json) => boolean): Map<string, { order: Json; vendor: Json | null; lines: Json[] }> {
  const out = new Map<string, { order: Json; vendor: Json | null; lines: Json[] }>();
  const byId = new Map(r.O.map((x) => [String(x.id), x]));
  for (const it of r.lines) {
    if (!it.vendor_id || !pick(it)) continue; const ord = byId.get(String(it.order_id)); if (!ord) continue;
    const k = String(it.order_id) + ':' + String(it.vendor_id); const g = out.get(k) ?? { order: ord, vendor: r.V.get(String(it.vendor_id)) ?? null, lines: [] }; g.lines.push(it); out.set(k, g);
  }
  return out;
}
const DELAY_WORD: Record<string, string> = { late: 'متأخر', risk: 'قابل للتأخير', ok: 'غير متأخر' };
// the customer an order's alert is about (the bell: his first letter, his phone read on the page under the member's own rights — never
// stored here) and the order's facts the card shows
function custOf(r: OrdersRead, o: Json): { group: Group; o: OrderFacts } {
  const mine = r.lines.filter((it) => String(it.order_id) === String(o.id) && it.vendor_id);
  const names = (st: string) => [...new Set(mine.filter((it) => r.lineState.get(String(it.id)) === st).map((it) => String(it.vendor_id)))].map((v) => String(r.V.get(v)?.name ?? 'مبتكر')).slice(0, 5);
  const late = names('late');
  return { group: { g: 'customer', id: String(o.id), name: String(o.customer_name ?? '').trim() || 'عميل' },
    o: { status: String(o.status_custom || o.status || ''), dl: r.orderState.get(String(o.id)) || 'ok', subs: new Set(mine.map((it) => String(it.vendor_id))).size, late, risk: names('risk').filter((n) => !late.includes(n)), mk: makerRows(r, mine),
      x: orderExtras(o, r.lines.filter((it) => String(it.order_id) === String(o.id)), r.states, r.eta.get(String(o.id))) } };
}
// a row per maker in the order (Safwat 25 Nov — «كل فيندور قداموا عدد القطع و حالة التسليم»): his pieces, the status most of his
// pieces are in, and the worst delay of his lines — the late first, then about to be, then by name
const DL_RANK: Record<string, number> = { late: 2, risk: 1 };
function makerRows(r: OrdersRead, mine: Json[]): MakerRow[] {
  const by = new Map<string, Json[]>(); for (const it of mine) { const k = String(it.vendor_id); if (!by.has(k)) by.set(k, []); by.get(k)!.push(it); }
  return [...by.entries()].map(([v, L]) => {
    const cnt = new Map<string, number>(); for (const it of L) { const s = String(it.status ?? '').trim(); if (s) cnt.set(s, (cnt.get(s) || 0) + (Number(it.qty) > 0 ? Number(it.qty) : 1)); }
    const s = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    const d = L.some((it) => r.lineState.get(String(it.id)) === 'late') ? 'late' : L.some((it) => r.lineState.get(String(it.id)) === 'risk') ? 'risk' : 'ok';
    return { n: String(r.V.get(v)?.name ?? 'مبتكر'), p: pcsOf(L), s, d };
  }).sort((a, b) => (DL_RANK[b.d] || 0) - (DL_RANK[a.d] || 0) || a.n.localeCompare(b.n)).slice(0, 8);
}
const pcsOf = (L: Json[]) => L.reduce((s, it) => s + (Number(it.qty) > 0 ? Number(it.qty) : 1), 0);

// ---------------------------------------------------------------- the events in the activity log since a time

async function logSince(db: Db, actions: string[], since: string): Promise<Json[]> {
  return rows(await db.from('activity_log').select('id, at, actor, action, entity, entity_id, new_value').in('action', actions).gte('at', since).order('at', { ascending: true }).limit(500));
}
const textOf = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v ?? ''));
// the last two reports of one rule, per member — the ids of what each held (package report-01, brief §2.5): a state that was
// here last week says «من الأسبوع اللي فات», one that left and came back says «رجع». One read, ids only, a month back at most.
async function reportBefore(db: Db, ruleId: string, now: string): Promise<Map<string, { last: Set<string>; older: Set<string> }>> {
  const out = new Map<string, { last: Set<string>; older: Set<string> }>();
  const from = new Date(Date.parse(now) - 30 * 86400_000).toISOString();
  const list = rows(await db.from('alerts').select('user_id, meta, at').eq('rule_id', ruleId).eq('kind', 'rule:report').gte('at', from).order('at', { ascending: false }).limit(2000));
  const seen = new Map<string, number>();
  for (const a of list) {
    const uid = String(a.user_id ?? ''); if (!uid) continue;
    const n = seen.get(uid) ?? 0; seen.set(uid, n + 1);
    const ids = new Set<string>((isObj(a.meta) && Array.isArray(a.meta.items) ? a.meta.items : []).map((x: Json) => String((x && (x.id || x.e || x.t)) || '')).filter(Boolean));
    const cur = out.get(uid) || { last: new Set<string>(), older: new Set<string>() };
    if (n === 0) cur.last = ids; else for (const id of ids) cur.older.add(id);
    out.set(uid, cur);
  }
  return out;
}

// the orders' own status log since a time (order_events — a row per changed column, written by the tables' triggers alone: no page and
// no member writes it, so an alert may be decided on it — unlike the activity log)
// — read once a tick for every rule that ran from the same time (usage plan decision 22: the orders' and the makers' rules each asked it
// for their own kinds), each caller keeping its kinds and its first 1000 as before
const EVENT_KINDS = ['status', 'item_status', 'confirm'];
async function eventsSince(db: Db, w: World, kinds: string[], since: string): Promise<Json[]> {
  const cols = 'id, at, order_id, item_id, kind, old_value, new_value';
  if (kinds.some((k) => !EVENT_KINDS.includes(k))) return rows(await db.from('order_events').select(cols).in('kind', kinds).gte('at', since).order('at', { ascending: true }).limit(1000));
  const all = await onceA(w, 'order_events|' + since, async () => {
    const out: Json[] = [];
    for (let i = 0; i < 5000; i += 1000) {
      const page = rows(await db.from('order_events').select(cols).in('kind', EVENT_KINDS).gte('at', since).order('at', { ascending: true }).order('id', { ascending: true }).range(i, i + 999));
      out.push(...page); if (page.length < 1000) break;
    }
    return out;
  });
  return all.filter((e) => kinds.includes(String(e.kind))).slice(0, 1000);
}

// ---------------------------------------------------------------- the entities of a rule

// the team requests' kinds (Safwat 29 Nov): an internal request's kind is what is behind it — an HR request (its type) or an overtime,
// each linking its ticket (hr_requests / hr_overtime.ticket_id — 0071 / 0069); a ticket's own type for a problem. Ids and types only.
export async function reqKinds(db: Db, list: Json[]): Promise<Map<string, string>> {
  const ids = list.filter((t) => t.type !== 'customer' && t.type !== 'vendor').map((t) => t.id);
  const behind = new Map<string, Json>(); let leave: string[] = [];
  if (ids.length) {
    const [rq, ot, lt] = await Promise.all([
      db.from('hr_requests').select('ticket_id, type').in('ticket_id', ids).limit(1000),
      db.from('hr_overtime').select('ticket_id').in('ticket_id', ids).limit(1000),
      db.from('hr_leave_types').select('name').limit(100),
    ]);
    rows(rq).forEach((r) => behind.set(String(r.ticket_id), { type: r.type }));
    rows(ot).forEach((o) => behind.set(String(o.ticket_id), { ot: true }));
    leave = rows(lt).map((x) => String(x.name));
  }
  return new Map(list.map((t) => [String(t.id), String(CAT.reqKindOf(String(t.type ?? ''), behind.get(String(t.id)) ?? null, leave, t.title))]));
}
export async function entities(db: Db, w: World, ctx: Ctx, rule: Json, since: string): Promise<Ent[]> {
  const key = [rule.element, rule.type, rule.state, rule.sub ?? '', rule.param ?? '', CAT.kindOf(rule) === 'state' ? '' : since].join('|');
  const hit = w.cache.get(key); const p = hit ?? read(db, w, ctx, rule, since); if (!hit) w.cache.set(key, p);
  return withExtras(db, w, ctx, rule, await p);
}

// ---------------------------------------------------------------- every element's own variables (the auto-reply's phase 6)
// Safwat 13 Dec («كل العناصر»): an alert carries the auto-reply's variables of its element — a maker's balance, withdrawal, payout day,
// pickup, lost pieces, label and work in progress; a product's price, stock, SKU and maker; a request's kind, state, team and age; a
// member's role, manager and hours today. Read only when the rule's template names one of them (the alert keeps only those — metaOf),
// on copies of the entities (the cache is shared by the rules). Money (the balance, the withdrawal) leaves a member without
// «accounts.view» in writePlan (the catalogue's `perm`). Never a phone, an address, a bank account, a commission or a salary.
const VENDOR_KEYS = ['الرصيد', 'طلب_السحب', 'ميعاد_التحويل', 'ميعاد_البيك_أب', 'المفقودات', 'حالة_المتابعة', 'قيد_التنفيذ'];
const PRODUCT_KEYS = ['السعر', 'المخزون', 'SKU', 'مبتكر_المنتج'];
const TICKET_KEYS = ['نوع_الطلب', 'حالة_الطلب', 'الفريق_المسؤول', 'عمر_الطلب'];
const MEMBER_KEYS = ['الدور', 'المدير', 'ساعات_النهارده'];
export async function withExtras(db: Db, w: World, ctx: Ctx, rule: Json, ents: Ent[]): Promise<Ent[]> {
  if (!ents.length) return ents;
  const fit = new Set((CAT.extrasFor(rule) as Json[]).map((x) => String(x.key)));
  const want = new Set((CAT.tplExtras(CAT.templateOf(rule)) as string[]).filter((k) => fit.has(k)));
  const any = (L: string[]) => L.some((k) => want.has(k));
  if (!any(VENDOR_KEYS) && !any(PRODUCT_KEYS) && !any(TICKET_KEYS) && !any(MEMBER_KEYS)) return ents;
  const add = new Map<number, Record<string, string>>();
  const merge = (i: number, x: Json) => { const o = add.get(i) ?? {}; for (const k of Object.keys(x)) if (want.has(k) && x[k] != null) o[k] = String(x[k]); add.set(i, o); };
  const today = ctx.cairo.day;
  // ---- the makers (the entity's group g 'vendor')
  const vids = [...new Set(ents.map((e) => (e.group && e.group.g === 'vendor' ? String(e.group.id) : '')).filter(Boolean))].slice(0, 300);
  if (vids.length && any(VENDOR_KEYS)) {
    const need = (k: string) => want.has(k);
    const [bal, mv, set, wd, pay, pk, lost, lb, ex] = await Promise.all([
      need('الرصيد') ? db.from('dokan_balances').select('vendor_id, balance').in('vendor_id', vids).limit(1000) : null,
      need('الرصيد') ? db.from('acc_vendor_moves').select('vendor_id, direction, kind, amount, voided_at, settled_by').in('vendor_id', vids).is('voided_at', null).limit(20_000) : null,
      need('الرصيد') ? db.from('acc_vendor_settlements').select('id, vendor_id, carry_out').in('vendor_id', vids).order('id', { ascending: false }).limit(2000) : null,
      need('طلب_السحب') ? db.from('dokan_withdrawals').select('vendor_id, amount, status, requested_at').in('vendor_id', vids).order('requested_at', { ascending: false }).limit(2000) : null,
      need('ميعاد_التحويل') ? db.from('settings').select('data').eq('section', 'payments').limit(1) : null,
      need('ميعاد_البيك_أب') ? db.from('bosta_pickups').select('vendor_id, scheduled_date, slot, state').in('vendor_id', vids).gte('scheduled_date', today).neq('state', 'failed').order('scheduled_date', { ascending: true }).limit(1000) : null,
      need('المفقودات') ? db.from('inv_lots').select('vendor_id').in('vendor_id', vids).eq('status', 'مفقود').limit(5000) : null,
      need('حالة_المتابعة') ? db.from('vendors').select('id, label').in('id', vids).limit(1000) : null,
      need('قيد_التنفيذ') ? db.rpc('maker_exec_counts', {}) : null,
    ]);
    const first = (L: Json[], k = 'vendor_id') => { const m = new Map<string, Json>(); for (const r of L) { const v = String(r[k]); if (!m.has(v)) m.set(v, r); } return m; };
    const B = new Map(rows(bal ?? {}).map((r) => [String(r.vendor_id), r.balance])); const MV = rows(mv ?? {}); const S = first(rows(set ?? {})); const W = first(rows(wd ?? {})); const PK = first(rows(pk ?? {}));
    const payRow = rows(pay ?? {})[0]; const days = isObj(payRow?.data) && isObj(payRow.data.payout) && Array.isArray(payRow.data.payout.days) ? payRow.data.payout.days : [1, 16]; // the settings page's default
    const L = new Map<string, number>(); for (const r of rows(lost ?? {})) L.set(String(r.vendor_id), (L.get(String(r.vendor_id)) ?? 0) + 1);
    let labels = new Map<string, string>(); const LB = rows(lb ?? {});
    if (LB.some((v) => v.label)) labels = new Map(rows(await db.from('vendor_labels').select('id, name').limit(200)).map((x) => [String(x.id), String(x.name)]));
    const VL = new Map(LB.map((v) => [String(v.id), v.label ? labels.get(String(v.label)) ?? '' : '']));
    const EX = first(rows(ex ?? {}));
    ents.forEach((e, i) => { if (!e.group || e.group.g !== 'vendor') return; const v = String(e.group.id);
      merge(i, makerExtras({ balance: B.has(v) ? B.get(v) : null, moves: MV.filter((m) => String(m.vendor_id) === v), carry: S.get(v)?.carry_out ?? 0, withdrawal: W.get(v) ?? null,
        payDays: need('ميعاد_التحويل') ? days : undefined, pickup: PK.get(v) ?? null, lost: L.get(v) ?? 0, label: VL.get(v) ?? '', exec: EX.get(v) ?? null }, today)); });
  }
  // ---- the products (by id, else by SKU)
  if (any(PRODUCT_KEYS)) {
    const pids = [...new Set(ents.map((e) => e.xk?.p ?? '').filter((x) => /^\d+$/.test(x)))].slice(0, 300);
    const skus = [...new Set(ents.map((e) => e.xk?.sku ?? '').filter(Boolean))].slice(0, 300);
    const cols = 'id, sku, name, price, stock_status, stock_quantity, manage_stock, vendor_id';
    const P = [...(pids.length ? rows(await db.from('products').select(cols).in('id', pids.map(Number)).limit(1000)) : []), ...(skus.length ? rows(await db.from('products').select(cols).in('sku', skus).limit(1000)) : [])];
    if (P.length) {
      const vn = want.has('مبتكر_المنتج') ? new Map(rows(await db.from('vendors').select('id, name').in('id', [...new Set(P.map((p) => p.vendor_id).filter(Boolean).map(String))]).limit(1000)).map((v) => [String(v.id), String(v.name)])) : new Map<string, string>();
      const byId = new Map(P.map((p) => [String(p.id), p])); const bySku = new Map(P.filter((p) => p.sku).map((p) => [String(p.sku), p]));
      ents.forEach((e, i) => { const p = (e.xk?.p && byId.get(e.xk.p)) || (e.xk?.sku && bySku.get(e.xk.sku)); if (p) merge(i, productExtras(p, vn.get(String(p.vendor_id)) ?? '')); });
    }
  }
  // ---- the team's requests
  if (any(TICKET_KEYS)) {
    const tids = [...new Set(ents.map((e) => e.xk?.t ?? '').filter((x) => /^\d+$/.test(x)))].slice(0, 300);
    if (tids.length) {
      const T = rows(await db.from('tickets').select('id, type, title, status, assignee_role, created_at').in('id', tids.map(Number)).limit(1000));
      const kinds = want.has('نوع_الطلب') ? await reqKinds(db, T) : new Map<string, string>(); const byId = new Map(T.map((t) => [String(t.id), t]));
      ents.forEach((e, i) => { const t = e.xk?.t ? byId.get(e.xk.t) : null; if (t) merge(i, ticketExtras(t, kinds.get(String(t.id)) ?? '', today)); });
    }
  }
  // ---- the members (the entity's group g 'member')
  const mids = [...new Set(ents.map((e) => (e.group && e.group.g === 'member' ? String(e.group.id) : '')).filter(Boolean))].slice(0, 300);
  if (mids.length && any(MEMBER_KEYS)) {
    const att = want.has('ساعات_النهارده') ? rows(await db.from('hr_attendance').select('member_id, in_at, out_at').eq('day', today).in('member_id', mids).limit(2000)) : [];
    ents.forEach((e, i) => { if (!e.group || e.group.g !== 'member') return; const id = String(e.group.id); const m = w.members.find((x) => String(x.id) === id);
      const role = m ? w.roles.find((r) => r.id === m.role_id) : null;
      merge(i, memberExtras({ role: role ? String(role.name) : '', manager: m && m.manager_id ? nameOf(w, m.manager_id) : '', sessions: att.filter((a) => String(a.member_id) === id) }, ctx.nowMs)); });
  }
  return add.size ? ents.map((e, i) => (add.has(i) ? { ...e, x: { ...(e.x ?? {}), ...add.get(i) } } : e)) : ents;
}
let ordersMemo: { at: string; p: Promise<OrdersRead> } | null = null;
const orders = (db: Db, w: World, ctx: Ctx) => { if (!ordersMemo || ordersMemo.at !== ctx.now) ordersMemo = { at: ctx.now, p: ordersRead(db, w, ctx) }; return ordersMemo.p; };

async function read(db: Db, w: World, ctx: Ctx, rule: Json, since: string): Promise<Ent[]> {
  const today = ctx.cairo.day; const el = String(rule.element); const ty = String(rule.type); const st = String(rule.state);
  const param = rule.param == null ? null : Number(rule.param);
  const def = (CAT.stateOf(el, ty, st, null) || {}).param; const P = param ?? (def ? Number(def.def) : null);
  switch (el + '.' + ty) {
    // ---- the daily report: one per day, its line per member (what he can see is open now)
    case 'daily.summary': {
      const r = await orders(db, w, ctx);
      const late = [...r.orderState.values()].filter((x) => x === 'late').length; const unconf = r.O.filter((o) => o.confirm === 'غير مؤكد').length;
      const lateLines = [...r.lineState.values()].filter((x) => x === 'late').length;
      const tk = rows(await db.from('tickets').select('id, assignee_role, status').in('status', ['open', 'in_progress', 'waiting']).limit(LIMIT));
      // the team's threads (0215) are the admin's only — never the customer service's «waiting for our reply»
      const conv = rows(await db.from('cs_conversations').select('id').eq('status', 'مستنية ردنا').neq('seg', 'team').limit(LIMIT)).length;
      return [{ id: 'daily:' + today, name: 'ملخص اليوم', ref: today, line: '', entity: 'dashboard', per: { orders: r.O.length, late, unconf, lateLines, tk, conv } }];
    }
    // ---- the operations' custody («أوبريشن»)
    case 'custody.balance': {
      if (st === 'low') {
        const mv = rows(await db.from('acc_account_moves').select('direction, amount').eq('account', CUSTODY).is('voided_at', null).limit(20_000));
        const bal = mv.reduce((s, m) => s + (m.direction === 'deposit' ? 1 : -1) * Number(m.amount || 0), 0);
        return bal < (P ?? 200) ? [{ id: 'custody:low', name: 'عهدة التشغيل', state: 'قربت تخلص', line: 'الرصيد ' + money(bal) + ' — أقل من ' + money(P ?? 200), entity: 'accounts', x: { 'المبلغ': money(bal), 'الحساب': 'عهدة التشغيل' } }] : [];
      }
      return rows(await db.from('acc_account_moves').select('id, direction, amount, note, created_at').eq('account', CUSTODY).eq('direction', st).is('voided_at', null).gte('created_at', since).limit(200))
        .map((m) => ({ id: 'custody:' + m.id, name: 'عهدة التشغيل', state: st === 'deposit' ? 'إيداع' : 'سحب', line: (st === 'deposit' ? 'إيداع ' : 'سحب ') + money(Number(m.amount)), entity: 'accounts', x: { 'المبلغ': money(Number(m.amount)), 'الحساب': 'عهدة التشغيل' } }));
    }
    // ---- the team
    case 'team.status': {
      if (st === 'eval_due') {
        // Safwat 3 Dec («شيل من تنبيه التقييم الشهري "قبلها بكام يوم"» — 2026-12-03-alert-timing.md decision 4): no gate of its own, the
        // rule's time says when (its days of the month); one alert a month (a due date is never written twice for the same thing)
        const end = monthEnd(today); const left = daysBetween(today, end);
        return [{ id: 'eval:' + today.slice(0, 7), name: 'التقييم الشهري', ref: today.slice(0, 7), line: left === 0 ? 'جه وقت تقييم الشهر' : 'فاضل ' + left + ' يوم على تقييم الشهر', entity: 'hr-evals' }];
      }
      if (st === 'no_out') {
        const hr = w.settings.hr ?? {}; const to = /^\d{2}:\d{2}$/.test(String(hr.workTo)) ? String(hr.workTo) : '17:00';
        const lateDay = ctx.cairo.time >= addMin(to, 60);
        return rows(await db.from('hr_attendance').select('id, member_id, day, in_at, out_at').is('out_at', null).lte('day', today).limit(LIMIT))
          .filter((a) => String(a.day) < today || lateDay)
          .map((a) => ({ id: 'noout:' + a.id, name: nameOf(w, a.member_id), state: 'لم يسجل انصراف', line: nameOf(w, a.member_id) + ' مسجّلش انصراف يوم ' + String(a.day), entity: 'hr-team', users: about(w, a.member_id), group: mem(w, a.member_id) }));
      }
      if (st === 'no_in') {
        const hr = w.settings.hr ?? {}; const from = (m: Json) => scheduleFrom(hr, m) ?? (/^\d{2}:\d{2}$/.test(String(hr.workFrom)) ? String(hr.workFrom) : '09:00');
        const due = w.members.filter((m) => m.role_id !== 'admin' && ctx.cairo.time >= addMin(from(m), P ?? 60));
        if (!due.length) return [];
        const ids = due.map((m) => m.id);
        const [att, req, hol] = await Promise.all([
          db.from('hr_attendance').select('member_id').eq('day', today).in('member_id', ids).limit(LIMIT),
          db.from('hr_requests').select('member_id, from_day, to_day').eq('status', 'موافق').lte('from_day', today).gte('to_day', today).in('member_id', ids).limit(LIMIT),
          db.rpc('hr_holiday_days'),
        ]);
        if (Array.isArray(hol?.data) && hol.data.map(String).includes(today)) return [];
        const seen = new Set(rows(att).map((a) => String(a.member_id)).concat(rows(req).map((a) => String(a.member_id))));
        const out: Ent[] = [];
        for (const m of due) {
          if (seen.has(String(m.id))) continue;
          const wd = await db.rpc('hr_member_workday', { p_member: m.id, p_day: today }); if (wd?.data === false) continue;
          out.push({ id: 'noin:' + m.id + ':' + today, name: String(m.name), state: 'لم يسجل حضور', line: String(m.name) + ' مسجّلش حضور لحد دلوقتي (ميعاده ' + from(m) + ')', entity: 'hr-team', users: about(w, m.id), group: mem(w, m.id) });
        }
        return out;
      }
      if (st === 'ot_start') {
        return rows(await db.from('hr_attendance').select('id, member_id, ot_from').gte('ot_from', since).limit(200))
          .map((a) => ({ id: 'ot:' + a.id, name: nameOf(w, a.member_id), state: 'بدأ وقت إضافي', line: nameOf(w, a.member_id) + ' خلص ساعات العمل وبدأ وقت إضافي', entity: 'hr-team', users: about(w, a.member_id), group: mem(w, a.member_id) }));
      }
      return [];
    }
    case 'team.update': {
      // Safwat 29 Nov (his second drawing — docs/superpowers/plans/2026-11-29-alerts-reports.md decision 1): the attendance only; the
      // requests a member files are «طلبات الفريق › النوع» (tickets.kind)
      // … and the members' own changes (Safwat 2 Dec: إضافة · حذف · تعديل · وقف · تنشيط عضو) from the engine's own log of its looks at the
      // team (sync_state «team_changes» — index.ts teamChangeLog), since this rule's last run
      if (TEAM_KINDS.includes(st)) {
        const lg = await onceA(w, 'sync:' + TEAM_LOG, async () => await db.from('sync_state').select('value').eq('key', TEAM_LOG).maybeSingle()); // decision 21: once a tick
        return (teamEventsOf(lg?.data?.value ?? null, st, since) as Json[]).map((e) => ({ id: 'tm:' + st + ':' + String(e.id) + ':' + String(e.at), name: String(e.name), state: (TEAM_STATE as Record<string, string>)[st], line: String(e.name) + ' — ' + (TEAM_WORD as Record<string, string>)[st],
          entity: 'hr-team', users: about(w, e.id), group: { g: 'member', id: String(e.id), name: String(e.name) } as Group }));
      }
      if (st !== 'clock_in' && st !== 'clock_out') return [];
      const col = st === 'clock_in' ? 'in_at' : 'out_at';
      return rows(await db.from('hr_attendance').select('id, member_id, in_at, out_at').gte(col, since).limit(300))
        .map((a) => ({ id: st + ':' + a.id, name: nameOf(w, a.member_id), state: st === 'clock_in' ? 'سجّل حضور' : 'سجّل انصراف', line: nameOf(w, a.member_id) + (st === 'clock_in' ? ' سجّل حضور' : ' سجّل انصراف'), entity: 'hr-team', users: about(w, a.member_id), group: mem(w, a.member_id) }));
    }
    // ---- the main orders
    case 'orders.confirm': case 'orders.status': {
      const r = await orders(db, w, ctx);
      return r.O.filter((o) => ty === 'confirm' ? String(o.confirm) === st : (String(o.status) === st || String(o.status_custom ?? '') === st))
        .map((o) => ({ id: 'o:' + o.id, name: String(o.customer_name ?? '').trim(), ref: ref(o), state: st, line: st + ' · عمره ' + ageOf(o, today) + ' يوم', entity: 'orders/' + String(o.number ?? o.id), ...custOf(r, o) }));
    }
    case 'orders.delay': {
      const r = await orders(db, w, ctx);
      return r.O.filter((o) => (r.orderState.get(String(o.id)) || 'ok') === st)
        .map((o) => ({ id: 'o:' + o.id, name: String(o.customer_name ?? '').trim(), ref: ref(o), state: DELAY_WORD[st], line: 'أوردر ' + DELAY_WORD[st] + ' · ' + String(o.status), entity: 'orders/' + String(o.number ?? o.id), ...custOf(r, o) }));
    }
    // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the order's shipment (order_tracking — Bosta and the manual companies)
    // in the stage: an open stage while it stands in it (an entity per order × stage × the time it entered — a new entry alerts again), a
    // stage that ends one (delivered · returned · lost · cancelled) only when it entered it since the last run, and «stuck» = open and a
    // failed attempt or more than SHIP_STUCK_DAYS days in its stage. The order's own card (custOf) and its variables; never a phone
    case 'orders.ship': {
      const done = STAGE_DONE as readonly string[]; const wanted = st === 'stuck' || !done.includes(st);
      const T = wanted ? rows(await db.from('order_tracking').select('order_id, company, tracking, stage, carrier_state, stage_at, started_at, finished_at').is('finished_at', null).limit(LIMIT))
        : rows(await db.from('order_tracking').select('order_id, company, tracking, stage, carrier_state, stage_at, started_at, finished_at').eq('stage', st).gte('stage_at', since).limit(LIMIT));
      const daysIn = (t: Json) => { const ms = Date.parse(String(t.stage_at ?? t.started_at ?? '')); return Number.isFinite(ms) ? Math.max(0, Math.floor((ctx.nowMs - ms) / D)) : 0; };
      const hit = T.filter((t) => (st === 'stuck' ? !done.includes(String(t.stage)) && (String(t.stage) === 'failed' || daysIn(t) > SHIP_STUCK_DAYS) : String(t.stage) === st));
      if (!hit.length) return [];
      const r = await orders(db, w, ctx); const inR = new Map(r.O.map((o) => [String(o.id), o]));
      const miss = hit.map((t) => String(t.order_id)).filter((id) => !inR.has(id));
      const more: Json[] = []; const moreLines: Json[] = [];
      for (let i = 0; i < miss.length; i += 300) {
        more.push(...rows(await db.from('orders').select('id, number, customer_name, status, status_custom, confirm, confirm_at, placed_at, updated_at, bosta_tracking, total, deposit, payment_method, payment_title, customer_state, attr_type, utm_source, ad_platform, deleted_at')
          .in('id', miss.slice(i, i + 300)).is('deleted_at', null).gte('placed_at', LIVE_FROM)));
      }
      for (let i = 0; i < more.length; i += 300) moreLines.push(...rows(await db.from('order_items').select('id, order_id, sub_order_id, vendor_id, product_id, name, qty, status, expected_at, pulled').in('order_id', more.slice(i, i + 300).map((x) => x.id)).eq('removed', false).limit(5000)));
      const all = new Map([...inR, ...more.map((o) => [String(o.id), o] as [string, Json])]); const r2: OrdersRead = { ...r, lines: r.lines.concat(moreLines) };
      const cos = new Map(rows(await db.from('shipping_companies').select('id, name').limit(200)).map((c) => [String(c.id), String(c.name ?? '')]));
      const word = new Map<string, string>(CAT.statesOf('orders', 'ship').map((x: Json) => [String(x.id), String(x.label)] as [string, string]));
      return hit.filter((t) => all.has(String(t.order_id))).map((t) => { const o = all.get(String(t.order_id)) as Json; const stage = String(t.stage ?? '');
        const co = cos.get(String(t.company)) || String(t.company ?? ''); const days = daysIn(t); const sw = word.get(stage) || String(t.carrier_state ?? stage);
        const c = custOf(r2, o);
        return { id: (st === 'stuck' ? 'shipstuck:' : 'ship:') + o.id + ':' + stage + ':' + String(t.stage_at ?? ''), name: String(o.customer_name ?? '').trim(), ref: ref(o), state: st === 'stuck' ? String(word.get('stuck')) : sw,
          line: co + ' · ' + sw + (days ? ' · بقالها ' + daysWord(days) : '') + (t.tracking ? ' · ' + String(t.tracking).replace(/[^\w-]/g, '').slice(0, 30) : ''), entity: 'orders/' + String(o.number ?? o.id), group: c.group,
          o: c.o, x: { ...(c.o.x as Record<string, string>), 'رقم_التتبع': String(t.tracking ?? '').replace(/[^\w-]/g, '').slice(0, 30), 'حالة_الشحن': sw, 'شركة_الشحن': co.slice(0, 40), 'أيام_في_المرحلة': days ? daysWord(days) : 'النهارده' } } as Ent; });
    }
    case 'orders.update': {
      if (st === 'new') return rows(await db.from('orders').select('id, number, customer_name, created_at, deleted_at').gte('created_at', since).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(300))
        .map((o) => ({ id: 'onew:' + o.id, name: firstNameOf(String(o.customer_name ?? '')), ref: ref(o), state: 'أوردر جديد', line: 'أوردر جديد ' + ref(o), entity: 'orders/' + String(o.number ?? o.id) }));
      if (st === 'delete') return rows(await db.from('orders').select('id, number, customer_name, deleted_at, delete_reason').gte('deleted_at', since).limit(300))
        .map((o) => ({ id: 'odel:' + o.id, name: String(o.customer_name ?? '').trim(), ref: ref(o), state: 'اتمسح', line: 'اتمسح ' + ref(o) + (o.delete_reason ? ' — ' + String(o.delete_reason).slice(0, 80) : ''), entity: 'orders' }));
      return (await logSince(db, ['order.patch', 'order.status', 'order.confirm', 'order.edit', 'order.address'], since))
        .map((l) => ({ id: 'oedit:' + l.id, name: 'IB-' + String(l.entity_id ?? ''), ref: 'IB-' + String(l.entity_id ?? ''), state: 'تعديل', line: 'اتعدّل أوردر IB-' + String(l.entity_id ?? '') + ' بواسطة ' + nameOf(w, l.actor), entity: 'orders' }));
    }
    // ---- «العملاء» (0217 — Safwat 3 Dec, docs/superpowers/plans/2026-12-05-customer-alerts.md): the order's own customer — his order (or a
    // product of it) moved into the state since the last run, read from the orders' own status log (never the activity log); still in it
    // now, not deleted, from LIVE_FROM. An entity per order × status (a product's: per sub-order × status) — its `group` the order (g
    // 'customer'), `x` his message's values; no phone, no address, no e-mail (read when the message goes out — index.ts)
    case 'customers.order_status': case 'customers.sub_status': if (!(ty === 'order_status' && st === 'new')) {
      const main = ty === 'order_status';
      const E = await eventsSince(db, w, [main ? 'status' : 'item_status'], since);
      const first = new Map<string, string>(); const last = new Map<string, Json>();
      for (const e of E) { const k = main ? String(e.order_id ?? '') : e.item_id == null ? '' : String(e.item_id); if (!k) continue; if (!first.has(k)) first.set(k, String(e.old_value ?? '')); last.set(k, e); }
      const moved = [...last.entries()].filter(([k, e]) => String(e.new_value ?? '') === st && first.get(k) !== st).map(([k]) => Number(k)).filter((n) => Number.isFinite(n));
      if (!moved.length) return [];
      const lines = main ? [] : rows(await db.from('order_items').select('id, order_id, vendor_id, product_id, sub_order_id, name, qty, status').in('id', moved).eq('removed', false).limit(5000)).filter((x) => String(x.status) === st);
      const oids = main ? moved : [...new Set(lines.map((x) => Number(x.order_id)))];
      if (!oids.length) return [];
      const O = new Map(rows(await db.from('orders').select('id, number, customer_name, status, status_custom, total, deposit, payment_method, payment_title, customer_state, attr_type, utm_source, ad_platform, bosta_tracking, placed_at, confirm_at, deleted_at')
        .in('id', oids).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(1000)).map((o) => [String(o.id), o]));
      if (!O.size) return [];
      const all = rows(await db.from('order_items').select('id, order_id, vendor_id, product_id, name, qty, status').in('order_id', [...O.keys()].map(Number)).eq('removed', false).limit(5000));
      const eta = await etaByOrder(db, w, all, ctx.cairo.day);
      const states = new Map(rows(await db.from('woo_states').select('code, name').limit(500)).map((x) => [String(x.code), String(x.name)]));
      const ent = (o: Json, id: string, L: Json[]): Ent => ({ id, name: String(o.customer_name ?? '').trim(), ref: String(o.number ?? o.id), state: st, line: 'رسالة للعميل · ' + st + ' · ' + ref(o),
        entity: 'orders/' + String(o.number ?? o.id), group: { g: 'customer', id: String(o.id), name: String(o.customer_name ?? '').trim() }, x: { ...orderExtras(o, L, states, eta.get(String(o.id))), ...dayExtras(today) } as Record<string, string> });
      if (main) return oids.map((id) => O.get(String(id))).filter((o): o is Json => !!o && (String(o.status) === st || String(o.status_custom ?? '') === st))
        .map((o) => ent(o, 'cus:o:' + o.id + ':' + st, all.filter((x) => String(x.order_id) === String(o.id) && String(x.status) !== 'ملغي')));
      const by = new Map<string, Json[]>();
      for (const x of lines) { if (!O.has(String(x.order_id))) continue; const k = String(x.order_id) + ':' + String(x.sub_order_id ?? 'v' + String(x.vendor_id ?? '')); const L = by.get(k) ?? []; L.push(x); by.set(k, L); }
      return [...by.entries()].map(([k, L]) => ent(O.get(k.split(':')[0]) as Json, 'cus:s:' + k + ':' + st, L));
    }
    // «أوردر جديد» of «حالة الأوردر الرئيسي» (Safwat 15 Dec, 0263) goes on to the new orders right under
    // Safwat 14 Dec («رسالة تاكيد الاوردرات … من خلال التنبيهات» · «أول ما الأوردر يوصل»): «أوردر جديد» — an order that came in since
    // the last run (our row's own insert time), from LIVE_FROM, not deleted, not cancelled / failed / refunded by now: one entity per order
    // Safwat 15 Dec (0263): it is the first state of «حالة الأوردر الرئيسي» (customers.order_status.new — the case above falls through);
    // its message splits by the value of the order's products, no shipping (`val` — each line's own value, a special request's price first)
    // Safwat 26 Dec (decision 9): an order that came in more than a day after it was placed says nothing (lateOrder); `placed` — its own
    // time — lets the message of the one just placed out in the quiet hours (customerPlan)
    // falls through
    case 'customers.order_new': {
      const O = rows(await db.from('orders').select('id, number, customer_name, status, status_custom, total, deposit, payment_method, payment_title, customer_state, attr_type, utm_source, ad_platform, bosta_tracking, placed_at, confirm_at, created_at, deleted_at')
        .gte('created_at', since).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(300)).filter((o) => !NEW_OFF.has(String(o.status)) && !lateOrder(o));
      if (!O.length) return [];
      const all = rows(await db.from('order_items').select('id, order_id, vendor_id, product_id, name, qty, status, total, special_total').in('order_id', O.map((o) => Number(o.id))).eq('removed', false).limit(5000));
      const eta = await etaByOrder(db, w, all, ctx.cairo.day);
      const states = new Map(rows(await db.from('woo_states').select('code, name').limit(500)).map((x) => [String(x.code), String(x.name)]));
      const valOf = (id: unknown) => all.filter((x) => String(x.order_id) === String(id) && String(x.status) !== 'ملغي').reduce((n, x) => n + (Number(x.special_total ?? x.total) || 0), 0);
      return O.map((o) => ({ id: 'cus:o:' + o.id + ':new', val: valOf(o.id), placed: o.placed_at, name: String(o.customer_name ?? '').trim(), ref: String(o.number ?? o.id), state: 'أوردر جديد', line: 'رسالة للعميل · أوردر جديد · ' + ref(o),
        entity: 'orders/' + String(o.number ?? o.id), group: { g: 'customer', id: String(o.id), name: String(o.customer_name ?? '').trim() },
        x: { ...orderExtras(o, all.filter((x) => String(x.order_id) === String(o.id) && String(x.status) !== 'ملغي'), states, eta.get(String(o.id))), ...dayExtras(today) } as Record<string, string> } as Ent));
    }
    // ---- the sub-orders (a maker's lines in an order)
    case 'subs.status': {
      const r = await orders(db, w, ctx);
      return [...subsOf(r, (it) => String(it.status) === st).entries()].map(([k, g]) => ({ id: 's:' + k + ':' + st, name: g.vendor ? String(g.vendor.name) : 'مبتكر', ref: ref(g.order), state: st,
        line: (g.vendor ? String(g.vendor.name) : 'مبتكر') + ' · ' + g.lines.length + ' منتج · ' + st, entity: 'orders/' + String(g.order.number ?? g.order.id), group: ven(g.vendor, k.split(':')[1]), n: 1, pcs: pcsOf(g.lines), x: orderExtras(g.order, g.lines, r.states, r.eta.get(String(g.order.id))) }));
    }
    case 'subs.delay': {
      const r = await orders(db, w, ctx);
      return [...subsOf(r, (it) => r.lineState.get(String(it.id)) === st).entries()].map(([k, g]) => ({ id: 's:' + k, name: g.vendor ? String(g.vendor.name) : 'مبتكر', ref: ref(g.order), state: DELAY_WORD[st],
        line: 'أوردر فرعي ' + DELAY_WORD[st] + ' · ' + (g.vendor ? String(g.vendor.name) : 'مبتكر') + ' · ' + g.lines.length + ' منتج', entity: 'orders/' + String(g.order.number ?? g.order.id), group: ven(g.vendor, k.split(':')[1]), n: 1, pcs: pcsOf(g.lines), st, x: orderExtras(g.order, g.lines, r.states, r.eta.get(String(g.order.id))) }));
    }
    case 'subs.update': {
      if (st === 'new') {
        const fresh = rows(await db.from('orders').select('id, number, created_at').gte('created_at', since).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(300)); if (!fresh.length) return [];
        const its = rows(await db.from('order_items').select('order_id, vendor_id').in('order_id', fresh.map((o) => o.id)).limit(3000));
        const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
        const seen = new Set<string>(); const out: Ent[] = [];
        for (const it of its) { const k = it.order_id + ':' + it.vendor_id; if (!it.vendor_id || seen.has(k)) continue; seen.add(k); const o = fresh.find((x) => String(x.id) === String(it.order_id))!;
          out.push({ id: 'snew:' + k, name: vs.get(String(it.vendor_id)) ?? 'مبتكر', ref: ref(o), state: 'أوردر فرعي جديد', line: 'أوردر فرعي جديد لـ ' + (vs.get(String(it.vendor_id)) ?? 'مبتكر') + ' في ' + ref(o), entity: 'orders/' + String(o.number ?? o.id) }); }
        return out;
      }
      const acts = st === 'delete' ? ['suborder.delete', 'order.line_delete'] : ['suborder.status', 'suborder.site_status', 'suborder.edit', 'order.line_qty', 'order.line_add'];
      return (await logSince(db, acts, since)).map((l) => ({ id: 'sact:' + l.id, name: 'IB-' + String(l.entity_id ?? ''), ref: 'IB-' + String(l.entity_id ?? ''), state: st === 'delete' ? 'حذف' : 'تعديل',
        line: (st === 'delete' ? 'اتمسح من أوردر فرعي في ' : 'اتعدّل أوردر فرعي في ') + 'IB-' + String(l.entity_id ?? '') + ' بواسطة ' + nameOf(w, l.actor), entity: 'orders' }));
    }
    // ---- the products
    case 'products.stock': {
      const ps = rows(await db.from('products').select('id, sku, name, status, lang, manage_stock, stock_quantity, stock_status').eq('status', 'publish').limit(20_000))
        .filter((p) => p.lang !== 'ar' && (p.manage_stock === true || p.stock_status === 'outofstock'));
      const q = (p: Json) => (p.stock_status === 'outofstock' && p.manage_stock !== true ? 0 : Number(p.stock_quantity ?? 0));
      const hit = ps.filter((p) => st === 'out' ? q(p) <= 0 : st === 'left1' ? q(p) === 1 : q(p) >= 2 && q(p) <= 3);
      return hit.slice(0, 200).map((p) => ({ id: 'p:' + p.id + ':' + st, name: String(p.name ?? p.sku), ref: String(p.sku ?? ''), state: (CAT.stateOf(el, ty, st, null) || {}).label,
        line: String(p.name ?? p.sku).slice(0, 80) + ' · ' + (q(p) <= 0 ? 'نفدت' : 'باقي ' + q(p)), entity: 'products', xk: { p: String(p.id) } }));
    }
    case 'products.update': {
      // «تحديث › مرتجع يحتاج فحص» (Safwat 5 Dec — «المرتجعات» was its own type; 0218 moved the saved rule): a return in the stock waiting
      // for its inspection — a state, the same ids as before («ret:<lot>») so a moved rule's alerts stay its own
      if (st === 'wait') {
        return rows(await db.from('inv_lots').select('id, sku, name, since, status').eq('reason', 'مرتجع').eq('status', 'بانتظار الفحص').is('closed_at', null).limit(LIMIT))
          .map((l) => ({ id: 'ret:' + l.id, name: String(l.name ?? l.sku), ref: String(l.sku ?? ''), state: 'مرتجع يحتاج فحص', line: 'مرتجع ' + String(l.name ?? l.sku).slice(0, 80) + ' مستني الفحص من ' + daysBetween(String(l.since ?? today).slice(0, 10), today) + ' يوم', entity: 'inventory', xk: { sku: String(l.sku ?? '') } }));
      }
      const map: Record<string, string[]> = { trash: ['product.trash'], batch: ['product.create', 'product.duplicate'], draft: ['product.save', 'product.bulk'], edit: ['product.save', 'product.bulk', 'product.images.add'],
        move: ['product.bulk'], cat_add: ['product.category.create'], cat_delete: ['product.category.delete'], cat_edit: ['product.category.update', 'product.category.order'] };
      let L = await logSince(db, map[st] ?? [], since);
      if (st === 'move') L = L.filter((l) => /\bvendor\b/.test(textOf(l.new_value)));
      if (st === 'draft') L = L.filter((l) => /\bstatus\b/.test(textOf(l.new_value)));
      const word = (CAT.stateOf(el, ty, st, null) || {}).label;
      return L.map((l) => ({ id: 'pact:' + st + ':' + l.id, name: word, ref: String(l.entity_id ?? ''), state: word, line: word + ' — ' + textOf(l.new_value).replace(/["\\]/g, '').slice(0, 120) + ' · ' + nameOf(w, l.actor), entity: 'products',
        ...(/^\d+$/.test(String(l.entity_id ?? '')) ? { xk: { p: String(l.entity_id) } } : {}) }));
    }
    // ---- the accounts
    case 'accounts.expenses': case 'accounts.payroll': case 'accounts.subs': case 'accounts.ads': {
      if (st === 'due' && ty === 'payroll') {
        const payDay = Math.min(28, Math.max(1, Number((w.settings.hr ?? {}).payDay) || 28));
        const [y, m, d] = today.split('-').map(Number); const pd = d > payDay ? new Date(Date.UTC(y, m, payDay)) : new Date(Date.UTC(y, m - 1, payDay)); const date = pd.toISOString().slice(0, 10);
        const left = daysBetween(today, date); if (left > (P ?? 2)) return [];
        const sheet = rows(await db.from('hr_payroll').select('month, status').eq('month', date.slice(0, 7) + '-01').limit(1))[0];
        if (sheet && sheet.status === 'مدفوع') return [];
        return [{ id: 'payroll:' + date.slice(0, 7), name: 'المرتبات', ref: date, state: 'قبل يوم الصرف', line: 'يوم الصرف ' + date + ' — فاضل ' + left + ' يوم', entity: 'hr-payroll', perm: ['sensitive.salaries', 'F'] }];
      }
      if (st === 'due' && ty === 'subs') {
        const subs = rows(await db.from('acc_expenses').select('id, sub_name, sub_ends').eq('category', 'الاشتراكات').is('voided_at', null).lte('sub_ends', addDays(today, P ?? 3)).gte('sub_ends', today).limit(LIMIT));
        // 0203 (Safwat 2 Dec): a subscription stopped, held or deleted on the accounts' page has no alert; one already renewed (a later
        // payment ends after this one) neither
        const quiet = await subsQuiet(db, today);
        const names = [...new Set(subs.map((s) => String(s.sub_name ?? '')).filter(Boolean))];
        const latest = new Map<string, string>();
        if (names.length) for (const a of rows(await db.from('acc_expenses').select('sub_name, sub_ends').eq('category', 'الاشتراكات').is('voided_at', null).in('sub_name', names).limit(LIMIT))) {
          const k = subKey(a.sub_name); const e = String(a.sub_ends ?? '').slice(0, 10); if (e > (latest.get(k) ?? '')) latest.set(k, e); }
        const seen = new Set<string>(); const out: Ent[] = [];
        for (const s of subs.sort((a, b) => String(b.sub_ends).localeCompare(String(a.sub_ends)))) { const n = String(s.sub_name ?? 'اشتراك'); if (seen.has(n)) continue; seen.add(n);
          if (quiet.has(subKey(n)) || (latest.get(subKey(n)) ?? '') > String(s.sub_ends).slice(0, 10)) continue;
          out.push({ id: 'sub:' + n + ':' + String(s.sub_ends).slice(0, 10), name: n, ref: String(s.sub_ends).slice(0, 10), state: 'قرب يتجدد', line: 'اشتراك ' + n + ' بيتجدد يوم ' + String(s.sub_ends).slice(0, 10), entity: 'accounts' }); }
        return out;
      }
      const cat = ty === 'payroll' ? 'المرتبات' : ty === 'subs' ? 'الاشتراكات' : ty === 'ads' ? 'الإعلانات' : null;
      let q = db.from('acc_expenses').select('id, category, direction, amount, beneficiary, sub_name, created_at').eq('direction', st).is('voided_at', null).gte('created_at', since);
      if (cat) q = q.eq('category', cat);
      return rows(await q.limit(300)).filter((x) => cat || !BASE_EXPENSES.includes(String(x.category)))
        .map((x) => ({ ...(ty === 'payroll' ? { perm: ['sensitive.salaries', 'F'] as [string, string] } : {}), id: 'exp:' + x.id, name: String(x.category), ref: '', state: st === 'deposit' ? 'إيداع' : 'سحب', line: String(x.category) + ' · ' + (st === 'deposit' ? 'إيداع ' : 'سحب ') + money(Number(x.amount)) + (x.sub_name ? ' · ' + String(x.sub_name) : x.beneficiary ? ' · ' + String(x.beneficiary).slice(0, 40) : ''), entity: 'accounts', x: { 'المبلغ': money(Number(x.amount)) } }));
    }
    case 'accounts.makers': {
      if (st === 'close_due') {
        const end = monthEnd(today); const left = daysBetween(today, end);
        return left <= (P ?? 2) ? [{ id: 'close:' + today.slice(0, 7), name: 'حسابات المبتكرين', ref: end, state: 'قبل التقفيل', line: 'تقفيل حسابات المبتكرين يوم ' + end + (left ? ' — فاضل ' + left + ' يوم' : ' — النهارده'), entity: 'accounts-makers' }] : [];
      }
      const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      return rows(await db.from('acc_vendor_moves').select('id, vendor_id, direction, kind, kind_name, amount, created_at').eq('direction', st).is('voided_at', null).gte('created_at', since).limit(300))
        .map((x) => ({ id: 'vmove:' + x.id, name: vs.get(String(x.vendor_id)) ?? 'مبتكر', state: st === 'deposit' ? 'إيداع' : 'سحب', line: (vs.get(String(x.vendor_id)) ?? 'مبتكر') + ' · ' + String(x.kind_name ?? x.kind) + ' ' + money(Number(x.amount)), entity: 'accounts-makers',
          // the amount for his own message (0213 — «المبتكرين» في المستلم): the fixed kind word (عربون · مواصلات) and the money — never the
          // team's own title of a correction
          sm: (st === 'withdraw' && (x.kind === 'عربون' || x.kind === 'مواصلات') ? x.kind + ' ' : '') + money(Number(x.amount)), x: { 'المبلغ': money(Number(x.amount)) },
          group: { g: 'vendor', id: String(x.vendor_id), name: vs.get(String(x.vendor_id)) ?? 'مبتكر' } as Group }));
    }
    case 'accounts.real': {
      // the bell's redesign decision 5: an account whose balance went under zero
      if (st === 'negative') {
        const mv = rows(await db.from('acc_account_moves').select('account, direction, amount').is('voided_at', null).limit(50_000)); const bal = new Map<string, number>();
        for (const m of mv) bal.set(String(m.account), (bal.get(String(m.account)) ?? 0) + (m.direction === 'deposit' ? 1 : -1) * Number(m.amount || 0));
        return [...bal.entries()].filter(([, b]) => b < 0).map(([a, b]) => ({ id: 'neg:' + a, name: a, state: 'بالسالب', line: 'حساب ' + a + ' رصيده ' + money(b), entity: 'accounts', x: { 'المبلغ': money(b), 'الحساب': a } }));
      }
      return rows(await db.from('acc_account_moves').select('id, account, direction, amount, created_at').eq('direction', st).is('voided_at', null).gte('created_at', since).limit(300))
        .map((x) => ({ id: 'amove:' + x.id, name: String(x.account), state: st === 'deposit' ? 'إيداع' : 'سحب', line: String(x.account) + ' · ' + (st === 'deposit' ? 'إيداع ' : 'سحب ') + money(Number(x.amount)), entity: 'accounts', x: { 'المبلغ': money(Number(x.amount)), 'الحساب': String(x.account) } }));
    }
    // the shipping plan task 6 (decision 13 — 0240): Bosta's Wednesday transfer, 10 AM Wednesday then 6 PM every day until «حولت» —
    // each reminder its own entity (an event, written once); nothing when the week had no Bosta money or the transfer is recorded
    case 'accounts.bosta': {
      const at = slotOf(today, ctx.cairo.time, (w.settings.bosta ?? {}).cashout); if (!at) return []; // 0267: weekly / daily (the Bosta card)
      const { data: info, error } = await db.rpc('bosta_cashout_info', { p_week: at.week });
      // 0279: the reminder when Bosta holds money for us (the whole «حساب بوسطة» through the day before, past transfers out)
      if (error || !info || info.recorded || !(Number(info.amount) > 0)) return [];
      return [{ id: 'bcash:' + at.week + ':' + at.slot, name: 'بوسطة', ref: at.week, state: 'بوسطة حولت',
        line: 'بوسطة حولت ' + money(Number(info.amount)) + ' — شحنات ' + (info.from ? String(info.from) : 'من الأول') + ' لحد ' + String(info.to) + ' (' + Number(info.shipments) + ' شحنة)',
        entity: 'bosta-cashout/' + at.week, x: { 'المبلغ': money(Number(info.amount)) } }];
    }
    // 0268 (ship-money-pickup ب5 — decision 13): an order its maker's courier collected left «مكتمل» after the automatic Dokan request
    // (the collection settled) — one alert an order × maker: the order, the maker, the collection and what the request took. Nothing undone.
    case 'accounts.collect': {
      const ev = (await eventsSince(db, w, ['status'], since)).filter((e) => String(e.old_value ?? '') === 'مكتمل' && String(e.new_value ?? '') !== 'مكتمل' && !e.item_id);
      if (!ev.length) return [];
      const ids = [...new Set(ev.map((e) => Number(e.order_id)))];
      const mv = rows(await db.from('acc_vendor_moves').select('id, vendor_id, order_id, amount, settled_by').eq('kind', 'تحصيل المبتكر').is('voided_at', null).not('settled_by', 'is', null).in('order_id', ids).limit(300));
      if (!mv.length) return [];
      const W = new Map(rows(await db.from('dokan_withdrawals').select('id, amount').in('id', mv.map((m) => m.settled_by)).limit(300)).map((w) => [String(w.id), Number(w.amount) || 0]));
      const V = new Map(rows(await db.from('vendors').select('id, name').in('id', [...new Set(mv.map((m) => m.vendor_id))]).limit(300)).map((v) => [String(v.id), v]));
      return mv.map((m) => { const v = V.get(String(m.vendor_id)); const took = W.get(String(m.settled_by)) ?? 0; const label = 'IB-' + String(m.order_id);
        return { id: 'cback:' + m.order_id + ':' + m.vendor_id, name: label, ref: label, state: 'أوردر رجع من مكتمل بعد خصم المبتكر',
          line: label + ' رجع من «مكتمل» — ' + (v ? String(v.name) : 'المبتكر') + ' حصّل ' + money(Number(m.amount)) + ' وطلب Dokan التلقائي خد ' + money(took) + ' — صلّح الحساب بالإيد',
          entity: 'orders/' + String(m.order_id), group: ven(v, m.vendor_id), x: { 'المبلغ': money(Number(m.amount)) } }; });
    }
    case 'accounts.summary': {
      const [ex, am] = await Promise.all([
        db.from('acc_expenses').select('direction, amount').eq('on_date', today).is('voided_at', null).limit(5000),
        db.from('acc_account_moves').select('direction, amount').eq('on_date', today).is('voided_at', null).limit(5000),
      ]);
      const all = rows(ex).concat(rows(am)); if (!all.length) return [];
      const sum = (d: string) => all.filter((x) => x.direction === d).reduce((s, x) => s + Number(x.amount || 0), 0);
      return [{ id: 'accsum:' + today, name: 'الحركة المالية', ref: today, state: 'ملخص اليوم', line: 'إيداعات ' + money(sum('deposit')) + ' · سحوبات ' + money(sum('withdraw')) + ' · ' + all.length + ' حركة', entity: 'accounts' }];
    }
    // ---- the team's requests (Safwat 29 Nov — his second drawing, decision 1): «النوع» = a new request of one kind (leave · advance · rest ·
    // special · ot — the catalogue's reqKindOf, reqKinds above `entities`); «تحديث» = «طلبات جديدة» / «طلبات متأخرة» (every kind), «موافقة» /
    // «رفض» (an HR request or an overtime decided — 0046 decided_at) and the request's own changes (its events)
    case 'tickets.kind': case 'tickets.update': {
      const users = (t: Json) => [...new Set(teamMembers(w, t.assignee_role).concat(t.assignee_member ? [String(t.assignee_member)] : [], t.created_by ? [String(t.created_by)] : []))];
      const code = (id: unknown) => 'TKT-' + String(id).padStart(4, '0');
      if (ty === 'kind' || st === 'new') {
        const list = rows(await db.from('tickets').select('id, type, title, assignee_role, assignee_member, created_by, created_at').gte('created_at', since).limit(300));
        const k = ty === 'kind' ? await reqKinds(db, list) : null;
        return list.filter((t) => !k || k.get(String(t.id)) === st)
          .map((t) => ({ id: 't:' + t.id, name: String(t.title ?? '').slice(0, 80), ref: code(t.id), state: 'طلب جديد', line: 'طلب جديد لـ ' + String(t.assignee_role) + ': ' + String(t.title ?? '').slice(0, 80), entity: 'tickets/' + code(t.id), users: users(t), only: true, xk: { t: String(t.id) } }));
      }
      if (st === 'late') {
        const stale = new Date(ctx.nowMs - 48 * 3600_000).toISOString();
        return rows(await db.from('tickets').select('id, type, title, assignee_role, assignee_member, created_by, status, follow_up, last_update').in('status', ['open', 'in_progress', 'waiting']).limit(LIMIT))
          .filter((t) => (typeof t.follow_up === 'string' && t.follow_up.slice(0, 10) < today) || (t.last_update && String(t.last_update) < stale))
          .map((t) => ({ id: 'tl:' + t.id, name: String(t.title ?? '').slice(0, 80), ref: code(t.id), state: 'حالته ماتغيّرتش', line: 'طلب حالته ماتغيّرتش: ' + String(t.title ?? '').slice(0, 80), entity: 'tickets/' + code(t.id), users: users(t), only: true, xk: { t: String(t.id) } }));
      }
      if (st === 'approve' || st === 'reject') { // the member it is about and his manager (a partial «tickets.view» sees no one else's)
        const ok = st === 'approve'; const word = ok ? 'اتوافق عليه' : 'اترفض';
        const [rq, ot] = await Promise.all([
          db.from('hr_requests').select('id, member_id, type, ticket_id, decided_by, decided_at').eq('status', ok ? 'موافق' : 'مرفوض').gte('decided_at', since).limit(300),
          db.from('hr_overtime').select('id, member_id, kind, ticket_id, decided_by, decided_at').eq('status', ok ? 'اتضاف' : 'اترفض').gte('decided_at', since).limit(300),
        ]);
        const one = (x: Json, what: string, key: string): Ent => ({ id: (ok ? 'ok:' : 'no:') + key + ':' + x.id, name: nameOf(w, x.member_id), ref: x.ticket_id ? code(x.ticket_id) : undefined, state: word,
          line: nameOf(w, x.member_id) + ' — ' + what + ' ' + word + (x.decided_by ? ' · ' + nameOf(w, x.decided_by) : ''), entity: x.ticket_id ? 'tickets/' + code(x.ticket_id) : 'hr',
          users: about(w, x.member_id), group: mem(w, x.member_id), ...(x.ticket_id ? { xk: { t: String(x.ticket_id) } } : {}) });
        return rows(rq).map((r) => one(r, String(r.type ?? 'طلب'), 'rq')).concat(rows(ot).map((o) => one(o, o.kind === 'rest_day' ? 'شغل يوم راحة' : 'وقت إضافي', 'ot')));
      }
      const want: Record<string, (e: Json) => boolean> = { in_progress: (e) => e.new_value === 'in_progress', waiting: (e) => e.new_value === 'waiting', resolved: (e) => e.new_value === 'resolved',
        edit: (e) => e.kind === 'event' && !['open', 'in_progress', 'waiting', 'resolved', 'closed'].includes(String(e.new_value)) };
      const ev = rows(await db.from('ticket_events').select('id, ticket_id, kind, actor, new_value, at').gte('at', since).limit(500)).filter(want[st] ?? (() => false));
      if (!ev.length) return [];
      const tk = new Map(rows(await db.from('tickets').select('id, title, assignee_role, assignee_member, created_by').in('id', [...new Set(ev.map((e) => e.ticket_id))]).limit(500)).map((t) => [String(t.id), t]));
      const word = (CAT.stateOf(el, ty, st, null) || {}).label;
      return ev.map((e) => { const t = tk.get(String(e.ticket_id)); if (!t) return null; const c = code(t.id);
        return { id: 'te:' + e.id, name: String(t.title ?? '').slice(0, 80), ref: c, state: word, line: c + ' — ' + word + ' · ' + nameOf(w, e.actor), entity: 'tickets/' + c,
          users: users(t).filter((u) => u !== String(e.actor)), only: true, xk: { t: String(t.id) } } as Ent; })
        .filter(Boolean) as Ent[];
    }
    // ---- the messages
    // «الرسايل › تقييم العملاء» is gone (Safwat 2 Dec: «شيل تقييم العملاء من التقارير و التنبيهات») — a rule saved on it reads nothing
    case 'messages.customers': case 'messages.vendors': case 'messages.comments': {
      const seg = ty; const sla = Number((w.settings.cs ?? {}).sla_late_min) || 60;
      // a conversation with an assignee reaches him and the members who see all the conversations (cs.view F)
      const scope = (c: Json): Partial<Ent> => (c.assignee ? { users: w.members.filter((m) => String(m.id) === String(c.assignee) || permOf(m, w.roles, 'cs.view') === 'F').map((m) => String(m.id)) } : { perm: ['cs.view', 'F'] });
      const who = (c: Json) => String(c.handle ?? (seg === 'vendors' ? 'مبتكر' : 'عميل')).slice(0, 60);
      if (st === 'new') {
        const msgs = rows(await db.from('cs_messages').select('id, conversation_id, kind, created_at').eq('kind', 'in').gte('created_at', since).limit(1000)); if (!msgs.length) return [];
        const convs = rows(await db.from('cs_conversations').select('id, seg, handle, platform, assignee').in('id', [...new Set(msgs.map((m) => m.conversation_id))]).eq('seg', seg).limit(500));
        return convs.map((c) => { const mine = msgs.filter((m) => String(m.conversation_id) === String(c.id)); const last = mine[mine.length - 1];
          return { id: 'cin:' + c.id + ':' + last.id, name: who(c), state: 'رسالة جديدة', line: who(c) + ' · ' + mine.length + ' رسالة جديدة · ' + String(c.platform), entity: 'cs/' + c.id, ...scope(c), group: { g: 'customer', id: String(c.id), name: who(c) }, x: conversationExtras(c.platform, null) } as Ent; });
      }
      // decision 21: the conversations waiting for us read once a tick for the three «الرسايل» rules (each keeps its own kind)
      const convs = (await onceA(w, 'cs_conversations:waiting', async () => rows(await db.from('cs_conversations').select('id, seg, handle, platform, assignee, waiting_since, status').eq('status', 'مستنية ردنا').limit(LIMIT)))).filter((c) => c.seg === seg);
      return convs.map((c) => ({ c, min: Math.max(0, Math.round((ctx.nowMs - Date.parse(String(c.waiting_since ?? ctx.now))) / 60_000)) }))
        .filter((x) => st === 'waiting' || x.min >= sla)
        .map(({ c, min }) => ({ id: 'cw:' + c.id, name: who(c), state: st === 'waiting' ? 'مستني ردنا' : 'متأخر عن الرد', line: who(c) + ' مستني ردنا من ' + min + ' دقيقة · ' + String(c.platform), entity: 'cs/' + c.id, ...scope(c), group: { g: 'customer', id: String(c.id), name: who(c) }, x: conversationExtras(c.platform, min) } as Ent));
    }
    // ---- the assistants (their notes reach the members who see that assistant — ai_agents.perm)
    // Safwat 1 Dec (his drawing — 2026-12-02-ai-alerts.md): «معلومات» = each state the alert of the assistant it belongs to (the
    // designer's trends · the media buyer's campaigns, competitors' ads and pixel · the developer's faults, WordPress, API, storage
    // and speed) and «تحديث» = what the general manager says changed in the assistants' own setup (ai-changes.js writes his notes)
    // (the first division's types — each built-in assistant's own, the designer's «بناء حملة», «باقي المساعدين» — are gone: Safwat 3 Dec
    // «امسحها»; a rule saved on one is no rule — CAT.standing — and 0211 deletes it)
    case 'ai.info': case 'ai.update': {
      const agents = await onceA(w, 'ai_agents', async () => rows(await db.from('ai_agents').select('id, name, perm').limit(100))); const agentPerm = (id: string) => { const a = agents.find((x) => x.id === id); return a && typeof a.perm === 'string' ? a.perm : 'marketing.view'; };
      const agentName = (id: string) => { const a = agents.find((x) => x.id === id); return a ? String(a.name) : CAT.ownerName(id) || id; };
      const G = (id: string): Group => ({ g: 'agent', id, name: agentName(id) }); // the assistant the alert comes from
      const seers = (perm: string) => w.members.filter((m) => permOf(m, w.roles, perm) !== 'N').map((m) => String(m.id)); // who sees that assistant
      const mkt = seers('marketing.view');
      // decision 21: the rules that ran on the same tick share their `since` — the notes are read once a tick for each assistant (the
      // twelve «تحديث» rules all read the general manager's), not once a rule; each rule still keeps only its own refs
      const notes = async (agent: string | null, test: (n: Json) => boolean): Promise<Ent[]> => {
        const list = await onceA(w, 'ai_agent_notes|' + since + '|' + (agent ?? ''), async () => {
          let q = db.from('ai_agent_notes').select('id, agent, kind, title, body, ref, link, created_at').gte('created_at', since); if (agent) q = q.eq('agent', agent);
          return rows(await q.limit(300));
        });
        return list.filter(test).map((n) => ({ id: 'note:' + n.id, name: agentName(String(n.agent)), state: String(n.kind), line: String(n.title), entity: n.link ? String(n.link) : 'ai-' + String(n.agent), users: seers(agentPerm(String(n.agent))),
          group: G(String(n.agent)) }));
      };
      // «آخر التريندات» (0175 — the trends from free sources): a batch of new trends since the last run — what each source brought
      // (YouTube · Google's searches · Instagram …) and the first title; the popup opens the batch (alert-popup.js)
      const trends = async (agent: string): Promise<Ent[]> => {
        const tr = rows(await db.from('mkt_trends').select('id, batch, title, platform, found_at').gte('found_at', since).limit(300)); if (!tr.length) return [];
        const batches = new Map<string, Json[]>(); for (const t of tr) { const k = String(t.batch ?? t.id); const l = batches.get(k) ?? []; l.push(t); batches.set(k, l); }
        return [...batches.entries()].map(([k, l]) => ({ id: 'tr:' + k, name: 'آخر التريندات', state: 'تريندات جديدة', line: trendLine(l), entity: 'ai-' + agent, users: mkt, group: G(agent) }));
      };
      if (ty === 'update') { // the general manager's notes of a change (ref «upd:<rule|skill|agent|post>:<add|delete|edit|publish>:…»)
        const m = /^(rule|skill|agent|post)_(add|delete|edit|publish)$/.exec(st); if (!m) return [];
        const head = 'upd:' + m[1] + ':' + m[2] + ':'; return notes('manager', (n) => String(n.ref ?? '').startsWith(head));
      }
      if (ty === 'info') {
        if (st === 'trends') return trends('designer');
        // «أداء المنشورات (السوشيال ميديا)» (Safwat 2 Dec — his second drawing): one digest a day of the page's posts of the last 7 days
        // with their numbers (mkt_posts — the system's and the platform's own), to the media buyer
        if (st === 'posts') { const day = ctx.cairo.day; const from = new Date(ctx.nowMs - 7 * 864e5).toISOString();
          const ps = rows(await db.from('mkt_posts').select('id, views, reach, likes, comments, shares, eng').eq('status', 'اتنشر').gte('published_at', from).limit(500));
          const d = postsDigest(ps); if (!d) return [];
          return [{ id: 'posts:' + day, name: 'أداء المنشورات', state: 'أداء المنشورات', line: d, entity: 'marketing-publog', users: mkt, group: G('buyer') }]; }
        if (st === 'pixel') return notes('buyer', (n) => /^pixel:/.test(String(n.ref)));
        if (st === 'campaigns') return (await notes('buyer', (n) => /^(daily|rule):/.test(String(n.ref)))).concat(rows(await db.from('mkt_suggestions').select('id, platform, kind, campaign_name, title, status, created_at').gte('created_at', since).limit(200))
          .map((s) => ({ id: 'sg:' + s.id, name: String(s.campaign_name ?? 'حملة'), state: String(s.kind), line: String(s.title ?? s.kind) + ' — ' + String(s.campaign_name ?? ''), entity: 'ai-buyer', users: mkt, group: G('buyer') })));
        // the competitors' ads the system stored since the last run (mkt_rival_ads — 0191; before it the table is not there = nothing)
        if (st === 'rival_ads') return rivalAds(rows(await db.from('mkt_rival_ads').select('id, page_name, title, found_at').gte('found_at', since).limit(500))).map((e) => ({ ...e, users: mkt, group: G('buyer') }));
        if (st === 'wp') return notes('dev', (n) => /^dev:wp:/.test(String(n.ref)));
        if (st === 'speed') return notes('dev', (n) => /^dev:speed:/.test(String(n.ref)));
        if (st === 'api') return notes('dev', (n) => /^dev:/.test(String(n.ref)) && !/^dev:(wp|speed):/.test(String(n.ref)));
        // a fault since the rule's last run (Safwat 28 Nov: «يعرفني انو حصل حتي لو اتحل او مانت تهنيجة») — each source once per run
        if (st === 'faults') return (await faultsSince(db, w, since, ctx.nowMs)).map((e) => ({ ...e, group: G('dev') }));
        // the project's space against the plan (Safwat 28 Nov — the Free plan: 500 MB of database, 1 GB of files)
        if (st === 'storage') { const u = await db.rpc('storage_usage'); if (u.error || !isObj(u.data)) return [];
          return storageFull(u.data, (w.settings.system ?? {}).storage, P ?? 80).map((e) => ({ ...e, group: G('dev') })); }
        return [];
      }
      return [];
    }
    // ---- the makers
    // ---- «اعمل تصميمك» (P8): the design's own state — the queue the team works from, and the one that waited over its hours
    case 'designs.status': {
      if (st === 'late') {
        // ours to do: over the settings' hours (or the alert's own). The customer's to answer: over «ننبّه الفريق بعد», from the day we asked
        const c0 = (await db.rpc('design_cfg')).data, cfg = isObj(c0) ? c0 : {};
        const hours: number = Number.isFinite(P) && (P as number) > 0 ? (P as number) : Number(cfg.late_h) || 24, days = Number(cfg.giveup_days) || 5;
        const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString(), cut = ago(hours), cutAsk = ago(days * 24);
        const all = rows(await db.from('designs').select('id, no, status, wait, sent_at, status_at, order_id').in('status', ['pending_review', 'needs_changes']).lt('status_at', cut).limit(LIMIT));
        const his = (x: Json) => x.status === 'needs_changes' && ['edit', 'agree'].includes(String(x.wait)) && !!x.sent_at;
        const quiet = all.filter((x) => his(x) && String(x.sent_at) < cutAsk).map((x) => ({ id: 'design:' + x.id, name: 'D-' + x.no, state: 'متأخر', line: 'العميل ماردّش من ' + days + ' يوم — كلّموه، أو اطبعوه زي ما هو' + (x.order_id ? ' — أوردر #' + x.order_id : ''), entity: 'designs', ref: String(x.no) }));
        const d = all.filter((x) => !his(x));
        return [...quiet, ...d.map((x) => ({ id: 'design:' + x.id, name: 'D-' + x.no, state: 'متأخر', line: 'مستني من أكتر من ' + hours + ' ساعة' + (x.order_id ? ' — أوردر #' + x.order_id : ''), entity: 'designs', ref: String(x.no) }))];
      }
      const d = rows(await db.from('designs').select('id, no, status, order_id').eq('status', st).limit(LIMIT));
      const word = (CAT.stateOf('designs', 'status', st, null) || {}).label || st;
      return d.map((x) => ({ id: 'design:' + x.id, name: 'D-' + x.no, state: word, line: x.order_id ? 'أوردر #' + x.order_id : 'لسه ماوصلش أوردر', entity: 'designs', ref: String(x.no) }));
    }
    case 'makers.making': {
      if (st === 'late' || st === 'risk') {
        const r = await orders(db, w, ctx); const per = new Map<string, Set<string>>(); const pcs = new Map<string, number>(); const nos = new Map<string, Set<string>>();
        for (const it of r.lines) { if (r.lineState.get(String(it.id)) !== st || !it.vendor_id) continue; const s = per.get(String(it.vendor_id)) ?? new Set(); s.add(String(it.order_id)); per.set(String(it.vendor_id), s);
          pcs.set(String(it.vendor_id), (pcs.get(String(it.vendor_id)) ?? 0) + pcsOf([it]));
          const no = lineNo(r, it); if (no) { const L = nos.get(String(it.vendor_id)) ?? new Set(); L.add(no); nos.set(String(it.vendor_id), L); } }
        return [...per.entries()].map(([vid, s]) => { const v = r.V.get(vid); const n = v ? String(v.name) : 'مبتكر';
          return { id: 'mk:' + st + ':' + vid, name: n, state: DELAY_WORD[st], line: n + ' · ' + s.size + ' أوردر ' + (st === 'late' ? 'متأخر' : 'قابل للتأخير') + ' · ' + (pcs.get(vid) ?? 0) + ' قطعة', entity: 'makers',
            group: ven(v, vid), n: s.size, pcs: pcs.get(vid) ?? 0, st, nums: [...(nos.get(vid) ?? [])].slice(0, NUMS_MAX) }; });
      }
      // Safwat 21 Dec (0278 — docs/superpowers/plans/2026-12-21-sub-status-alerts.md): «أوردرات مؤكدة جديدة» and «أوردرات ملغية» are gone
      // from here — a product's status is its own state under «المبتكرين › الأوردرات الفرعية» («مؤكد» moved there in 0204, «ملغي» now)
      return [];
    }
    // «المبتكرين › الأوردرات الفرعية» (Safwat 2 Dec — his drawing, docs/superpowers/plans/2026-12-02-maker-subs.md): a maker's products in an
    // order whose status («حالة المنتج» — order_items.status) moved since the last run — a state for every status the system has (Safwat
    // 21 Dec) — from the orders' own status log (order_events — never the activity log). «مؤكد جديد» is also the
    // order itself confirmed («مؤكد بعربون» / «مؤكد بدون عربون» from anything else — «حالة التصنيع › أوردرات مؤكدة جديدة» moved here, 0202):
    // each of its makers. A move back where it started in the window, or a line / an order no longer so now, says nothing; one alert a
    // maker and order (his card), its id the order's and the maker's for «مؤكد جديد» (told once however it came)
    case 'makers.subs': {
      // Safwat 21 Dec (0278): the state is the product status itself («مؤكد» · «قيد التنفيذ» · «ملغي» · any status the system has, the
      // admin's added ones too); «مؤكد» alone also means the order itself was confirmed
      const want = st; const isConf = st === 'مؤكد'; if (!want) return [];
      const E = await eventsSince(db, w, isConf ? ['item_status', 'confirm'] : ['item_status'], since);
      const first = new Map<string, string>(); const last = new Map<string, Json>(); const conf = new Map<string, number>();
      for (const e of E) {
        if (e.kind === 'confirm') { const was = String(e.old_value ?? ''), now = String(e.new_value ?? ''); const oid = String(e.order_id);
          if (isConfirmed(now) && !isConfirmed(was)) conf.set(oid, Number(e.id)); else if (!isConfirmed(now)) conf.delete(oid); continue; }
        if (e.item_id == null) continue; const k = String(e.item_id); if (!first.has(k)) first.set(k, String(e.old_value ?? '')); last.set(k, e);
      }
      const moved = [...last.entries()].filter(([k, e]) => { const now = String(e.new_value ?? ''); return now !== first.get(k) && now === want; });
      if (!moved.length && !conf.size) return [];
      const ev = new Map(moved.map(([k, e]) => [k, e]));
      const lineIds = moved.map(([k]) => Number(k)).filter((n) => Number.isFinite(n)); const confIds = [...conf.keys()].map(Number).filter((n) => Number.isFinite(n));
      const its: Json[] = [
        ...(lineIds.length ? rows(await db.from('order_items').select('id, order_id, vendor_id, sub_order_id, qty, status').in('id', lineIds).eq('removed', false).limit(5000)) : [])
          .filter((x) => String(x.status) === String((ev.get(String(x.id)) ?? {}).new_value ?? '')).map((x): Json => ({ ...x, ev: Number((ev.get(String(x.id)) ?? {}).id) || 0 })),
        ...(confIds.length ? rows(await db.from('order_items').select('id, order_id, vendor_id, sub_order_id, qty, status').in('order_id', confIds).eq('removed', false).limit(5000)) : [])
          .filter((x) => String(x.status) !== 'ملغي' && !ev.has(String(x.id))).map((x): Json => ({ ...x, ev: conf.get(String(x.order_id)) ?? 0, byOrder: true }))].filter((x) => x.vendor_id);
      if (!its.length) return [];
      const oids = [...new Set(its.map((x) => Number(x.order_id)))];
      const O = new Map(rows(await db.from('orders').select('id, number, status, confirm, deleted_at, placed_at').in('id', oids).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(1000)).map((o) => [String(o.id), o]));
      const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      const sids = [...new Set(its.map((x) => x.sub_order_id).filter((x) => x != null))];
      const subNo = new Map(sids.length ? rows(await db.from('sub_orders').select('id, woo_order_id').in('id', sids).limit(3000)).map((x) => [String(x.id), x.woo_order_id == null ? '' : String(x.woo_order_id)]) : []);
      const by = new Map<string, Json[]>();
      for (const x of its) { const o = O.get(String(x.order_id)); if (!o) continue;
        if (x.byOrder && (!isConfirmed(o.confirm) || String(o.status) === 'ملغي')) continue; // the order not confirmed any more / cancelled since
        const k = String(x.order_id) + '|' + String(x.vendor_id); const L = by.get(k) ?? []; L.push(x); by.set(k, L); }
      const word = isConf ? 'مؤكد جديد' : st;
      return [...by.entries()].map(([k, L]) => { const [oid, vid] = k.split('|'); const o = O.get(oid) as Json; const n = vs.get(vid) ?? 'مبتكر';
        const e = Math.max(...L.map((x) => Number(x.ev) || 0)); const sts = [...new Set(L.filter((x) => !x.byOrder).map((x) => String(x.status)))]; const byOrder = L.some((x) => x.byOrder);
        const so = L.find((x) => x.sub_order_id != null && subNo.get(String(x.sub_order_id))); const no = (so && subNo.get(String(so.sub_order_id))) || String(o.number ?? o.id);
        const what = isConf ? (byOrder ? 'اتأكد أوردر ' + ref(o) : (L.length === 1 ? 'منتج' : L.length + ' منتجات') + ' بقى «مؤكد» في أوردر ' + ref(o))
          : (L.length === 1 ? 'منتج' : L.length + ' منتجات') + ' بقى «' + sts.join('» / «') + '» في أوردر ' + ref(o);
        return { id: isConf ? 'mks:confirmed:' + oid + ':' + vid : 'mks:' + st + ':' + e + ':' + vid, name: n, ref: ref(o), state: word || sts.join(' · '), line: n + ' · ' + what,
          entity: 'orders/' + String(o.number ?? o.id), group: { g: 'vendor', id: vid, name: n }, n: 1, pcs: pcsOf(L), nums: no ? [no] : [],
          sm: isConf ? (byOrder ? 'أوردر اتأكد' : 'بقى «مؤكد»') : 'بقى «' + sts.join('» / «') + '»' } as Ent; });
    }
    case 'makers.accounts': {
      const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      if (st === 'withdraw') return rows(await db.from('dokan_withdrawals').select('id, vendor_id, amount, status, requested_at, synced_at').eq('status', 'pending').gte('synced_at', since).limit(200))
        .map((x) => ({ id: 'wd:' + x.id, name: vs.get(String(x.vendor_id)) ?? 'مبتكر', state: 'طلب سحب', line: (vs.get(String(x.vendor_id)) ?? 'مبتكر') + ' طلب سحب ' + money(Number(x.amount)), entity: 'accounts-makers',
          group: { g: 'vendor', id: String(x.vendor_id), name: vs.get(String(x.vendor_id)) ?? 'مبتكر' }, sm: money(Number(x.amount)) }));
      // the bell's redesign decision 5: a withdrawal request still waiting on Dokan after P days (2)
      if (st === 'withdraw_wait') {
        const limit = new Date(ctx.nowMs - (P ?? 2) * D).toISOString();
        return rows(await db.from('dokan_withdrawals').select('id, vendor_id, amount, status, requested_at').eq('status', 'pending').lte('requested_at', limit).limit(200))
          .map((x) => { const n = vs.get(String(x.vendor_id)) ?? 'مبتكر'; const d = Math.max(1, Math.floor((ctx.nowMs - Date.parse(String(x.requested_at))) / D));
            return { id: 'wdw:' + x.id, name: n, state: 'طلب سحب مستني', line: n + ' · طلب سحب ' + money(Number(x.amount)) + ' مستني من ' + d + ' يوم', entity: 'accounts-makers', group: { g: 'vendor', id: String(x.vendor_id), name: n },
              sm: money(Number(x.amount)) + ' · مستني من ' + d + ' يوم' } as Ent; });
      }
      return rows(await db.from('acc_vendor_settlements').select('id, vendor_id, cash, created_at').gte('created_at', since).limit(200))
        .map((x) => ({ id: 'settle:' + x.id, name: vs.get(String(x.vendor_id)) ?? 'مبتكر', state: 'اتقفل حسابه', line: 'اتقفل حساب ' + (vs.get(String(x.vendor_id)) ?? 'مبتكر') + ' — اتحوّل ' + money(Number(x.cash)), entity: 'accounts-makers',
          group: { g: 'vendor', id: String(x.vendor_id), name: vs.get(String(x.vendor_id)) ?? 'مبتكر' }, sm: 'اتحوّل ' + money(Number(x.cash)) }));
    }
    // the maker portal v2 (phase 3 — docs/superpowers/plans/2026-12-23-maker-portal-v2.md): a request a maker sent from the portal (0287),
    // new since the last run, or still pending after P days (2). The maker's card with the kind; a bank request's note never goes out
    // (it is the team's to read under vendor_bank) — the other kinds' summary is the maker's own line (no customer, no account number)
    case 'makers.portal': {
      const KIND: Record<string, string> = { newprod: 'إضافة منتجات جديدة', price: 'تغيير السعر', stock: 'تحديث المخزون', lead: 'مدة التصنيع', capacity: 'الحد الأقصى للتصنيع', delivery: 'قيمة التوصيل', withdraw: 'طلب سحب', bank: 'تعديل الحساب البنكي', other: 'طلب آخر' };
      if (st !== 'new' && st !== 'wait') return [];
      let q = db.from('portal_requests').select('id, vendor_id, kind, summary, status, created_at').eq('status', 'pending');
      q = st === 'new' ? q.gte('created_at', since) : q.lte('created_at', new Date(ctx.nowMs - (P ?? 2) * D).toISOString());
      const R = rows(await q.order('created_at', { ascending: true }).limit(200));
      if (!R.length) return [];
      const vs = new Map(rows(await db.from('vendors').select('id, name').in('id', [...new Set(R.map((r) => String(r.vendor_id)))]).limit(500)).map((v) => [String(v.id), String(v.name)]));
      return R.map((r) => {
        const n = vs.get(String(r.vendor_id)) ?? 'مبتكر'; const k = KIND[String(r.kind)] ?? 'طلب'; const sum = r.kind === 'bank' ? '' : String(r.summary ?? '').slice(0, 120);
        const age = Math.max(1, Math.floor((ctx.nowMs - Date.parse(String(r.created_at))) / D));
        return { id: (st === 'new' ? 'preq:' : 'preqw:') + r.id, name: n, ref: 'REQ-' + r.id, state: st === 'new' ? 'طلب جديد من البوابة' : 'طلب مستني قرار',
          line: n + ' · ' + k + (sum ? ' — ' + sum : '') + (st === 'wait' ? ' · مستني من ' + age + ' يوم' : ''), entity: 'portal-requests',
          group: { g: 'vendor', id: String(r.vendor_id), name: n } as Group, sm: k + (st === 'wait' ? ' · مستني من ' + age + ' يوم' : '') } as Ent;
      });
    }
    case 'makers.update': {
      const map: Record<string, string[]> = { add: ['vendor.create'], delete: ['vendor.delete', 'vendor.archive', 'vendor.remove'], edit: ['vendor.update', 'vendor.bank', 'vendor.contract', 'vendor.photo'],
        brand: ['vendor.brand', 'vendor.brand.site'], move: ['product.bulk'], status: ['vendor.status'] };
      let L = await logSince(db, map[st] ?? [], since);
      if (st === 'move') L = L.filter((l) => /\bvendor\b/.test(textOf(l.new_value)));
      const word = (CAT.stateOf(el, ty, st, null) || {}).label;
      const vs = st === 'move' ? new Map<string, string>() : new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      return L.map((l) => { const vn = vs.get(String(l.entity_id ?? ''));
        return { id: 'vact:' + st + ':' + l.id, name: word, ref: String(l.entity_id ?? ''), state: word, line: word + ' · ' + nameOf(w, l.actor), entity: st === 'move' ? 'products' : 'makers',
          ...(vn ? { group: { g: 'vendor', id: String(l.entity_id), name: vn } as Group, sm: 'بواسطة ' + nameOf(w, l.actor) } : {}) } as Ent; });
    }
    // 0178 (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md): a follow-up label put on a maker — «any» or the rule's
    // own key; the maker's card with «بواسطة ‹العضو›». vendor_label_set logs the key only, so the note (it may hold a phone) never reaches
    // alerts.meta; a label cleared (an empty key) is no alert
    case 'makers.label': {
      const L = (await logSince(db, ['vendor.label'], since)).filter((l) => { const k = textOf(l.new_value); return !!k && k !== '""' && (st === 'any' || k === st); });
      if (!L.length) return [];
      const names = new Map(rows(await db.from('vendor_labels').select('id, name').limit(200)).map((x) => [String(x.id), String(x.name)]));
      const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      return L.map((l) => {
        const vid = String(l.entity_id ?? ''); const vn = vs.get(vid) ?? 'مبتكر'; const word = names.get(textOf(l.new_value)) ?? 'حالة متابعة'; const by = nameOf(w, l.actor);
        return { id: 'vlabel:' + l.id, name: vn, ref: vid, state: word, line: vn + ' · ' + word + ' · بواسطة ' + by, entity: 'makers', group: { g: 'vendor', id: vid, name: vn } as Group, sm: 'بواسطة ' + by } as Ent;
      });
    }
    // 0246 (Safwat 13 Dec — docs/superpowers/plans/2026-12-13-maker-exec.md): «حدود التنفيذ» — the events woo-sync wrote since the last run
    // (exec_tick: near / paused / back; exec_resume: resumed): his «قيد التنفيذ» orders and pieces against his limits; the maker's card,
    // one alert an event (its id the event's). Numbers only — never a product or a customer
    case 'makers.exec': {
      if (!['near', 'paused', 'back', 'resumed'].includes(st)) return [];
      // the four kinds' rules read the events once a tick (usage plan decision 22), each its own kind
      const E = (await onceA(w, 'maker_exec_events|' + since, async () => rows(await db.from('maker_exec_events').select('id, vendor_id, kind, orders, pieces, o_max, p_max, products, at').in('kind', ['near', 'paused', 'back', 'resumed']).gte('at', since).order('at', { ascending: true }).limit(2000))))
        .filter((e) => e.kind === st).slice(0, 500);
      if (!E.length) return [];
      const vs = new Map(rows(await db.from('vendors').select('id, name').in('id', [...new Set(E.map((e) => String(e.vendor_id)))]).limit(500)).map((v) => [String(v.id), String(v.name)]));
      const word: Record<string, string> = { near: 'قرّب من الحد الأقصى للتنفيذ', paused: 'وصل للحد الأقصى — منتجاته اتقفلت', back: 'نزل تحت الحد — ترجّع منتجاته؟', resumed: 'منتجاته رجعت' };
      return E.map((e) => { const vid = String(e.vendor_id); const n = vs.get(vid) ?? 'مبتكر';
        const nums = Number(e.orders) + ' / ' + (e.o_max ?? '—') + ' أوردر · ' + Number(e.pieces) + ' / ' + (e.p_max ?? '—') + ' قطعة قيد التنفيذ';
        const tail = st === 'paused' ? ' · ' + Number(e.products) + ' منتج اتحوّل درافت' : st === 'resumed' ? ' · ' + Number(e.products) + ' منتج رجع منشور' : st === 'back' ? ' · ' + Number(e.products) + ' منتج مستني' : '';
        return { id: 'mx:' + st + ':' + e.id, name: n, ref: vid, state: word[st], line: n + ' · ' + word[st] + ' · ' + nums + tail, entity: 'makers', group: { g: 'vendor', id: vid, name: n } as Group, sm: nums + tail } as Ent; });
    }
    // ---- the bell's redesign decision 5 — the shipping, the stock and the links
    case 'orders.shipping': {
      const r = await orders(db, w, ctx);
      if (st === 'no_bosta') {
        const limit = new Date(ctx.nowMs - (P ?? 1) * D).toISOString();
        return r.O.filter((o) => String(o.status) === 'جاهز للشحن' && !o.bosta_tracking && String(o.updated_at ?? o.placed_at) <= limit)
          .map((o) => ({ id: 'nb:' + o.id, name: String(o.customer_name ?? '').trim(), ref: ref(o), state: 'مااتبعتش لبوسطة', line: 'جاهز للشحن ومااتبعتش لبوسطة · عمره ' + ageOf(o, today) + ' يوم', entity: 'orders/' + String(o.number ?? o.id) }));
      }
      // the COD bosta refused to change (0144) — any order, open or not; a shipment Bosta finished (delivered / back …) can't change any
      // more, so no alert for it (Safwat 2 Dec — bostaDone)
      return rows(await db.from('orders').select('id, number, customer_name, bosta_tracking, bosta_state, bosta_cod_error').not('bosta_cod_error', 'is', null).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(300))
        .filter((o) => !bostaDone(o.bosta_state)).map((o) => ({ id: 'cod:' + o.id, name: String(o.customer_name ?? '').trim(), ref: ref(o), state: 'التحصيل مااتحدثش', line: 'بوسطة رفضت تعديل التحصيل · ' + String(o.bosta_tracking ?? ''), entity: 'orders/' + String(o.number ?? o.id) }));
    }
    case 'inventory.consolidation': {
      const inv = rows(await db.from('settings').select('data').eq('section', 'inventory').limit(1))[0]; const days = P ?? (Number(isObj(inv?.data) ? inv.data.consolidationAlert : null) || 5);
      const cons = rows(await db.from('inv_consolidations').select('id, order_id, since, status, closed_at').is('closed_at', null).limit(500))
        .filter((c) => daysBetween(String(c.since ?? today).slice(0, 10), today) >= days);
      if (!cons.length) return [];
      const ords = new Map(rows(await db.from('orders').select('id, number, customer_name').in('id', cons.map((c) => c.order_id)).limit(500)).map((o) => [String(o.id), o]));
      return cons.map((c) => { const o = ords.get(String(c.order_id)) as Json | undefined; const d = daysBetween(String(c.since ?? today).slice(0, 10), today);
        return { id: 'cons:' + c.id, name: String(o?.customer_name ?? '').trim(), ref: o ? ref(o) : '', state: 'عدّى مدته', line: 'تجميع ' + (o ? ref(o) : '') + ' في المخزن بقاله ' + d + ' يوم', entity: 'inventory-consolidate', x: { 'أيام_التجميع': daysWord(d) } } as Ent; });
    }
    case 'inventory.lost': {
      const vs = new Map(rows(await db.from('vendors').select('id, name').limit(LIMIT)).map((v) => [String(v.id), String(v.name)]));
      // a lot turns «مفقود» from the return's inspection (updated_at) or is written so from the orders page (0154 — created_at only)
      const when = (l: Json) => [l.updated_at, l.created_at].filter(Boolean).map(String).sort().pop() ?? '';
      return rows(await db.from('inv_lots').select('id, sku, name, vendor_id, ref, created_at, updated_at').eq('status', 'مفقود').order('created_at', { ascending: false }).limit(500))
        .filter((l) => when(l) >= since).slice(0, 200)
        .map((l) => { const n = l.vendor_id ? vs.get(String(l.vendor_id)) ?? 'مبتكر' : null;
          return { id: 'lost:' + l.id, name: String(l.name ?? l.sku), ref: String(l.sku ?? ''), state: 'مفقود', line: 'اتعلّمت مفقود: ' + String(l.name ?? l.sku).slice(0, 80) + (l.ref ? ' · ' + String(l.ref) : ''), entity: 'inventory-returns', xk: { sku: String(l.sku ?? '') },
            ...(n ? { group: { g: 'vendor', id: String(l.vendor_id), name: n } as Group } : {}) } as Ent; });
    }
    // a link that stopped: a channel the admin connected now in error, an ads account with an error code, or the site's sync failing
    // three times in a row in the last hour — names and codes only
    case 'system.links': {
      const out: Ent[] = [];
      // Meta refused a send in the last day because its token died (OAuth code 190): the page / WhatsApp link needs connecting again
      const dead = rows(await db.from('cs_messages').select('conversation_id, meta').eq('delivery', 'failed').gte('created_at', new Date(ctx.nowMs - D).toISOString()).limit(500))
        .filter((m) => isObj(m.meta) && /^graph_190(:|$)/.test(String(m.meta.error ?? '')));
      if (dead.length) out.push({ id: 'link:meta', name: 'Meta', state: 'وقف', line: 'ربط Meta (الصفحة أو واتساب) انتهى — اربطه تاني من الإعدادات', entity: 'settings-integrations' });
      for (const a of rows(await db.from('mkt_ad_objects').select('platform, id, name, meta').eq('kind', 'account').limit(20)))
        if (isObj(a.meta) && a.meta.error) out.push({ id: 'link:ads:' + a.platform, name: String(a.platform), state: 'وقف', line: 'حساب إعلانات ' + String(a.platform) + ' مش بيتقري (' + String(a.meta.error).slice(0, 40) + ')', entity: 'settings-integrations' });
      const last = rows(await db.from('woo_sync_log').select('result, at').eq('direction', 'in').gte('at', new Date(ctx.nowMs - 3600_000).toISOString()).order('at', { ascending: false }).limit(3));
      if (last.length === 3 && last.every((x) => String(x.result) === 'error')) out.push({ id: 'link:woo', name: 'الموقع', state: 'وقف', line: 'مزامنة الموقع فشلت 3 مرات ورا بعض في آخر ساعة', entity: 'settings-integrations' });
      return out;
    }
    // ---- «الرد الآلي» (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): each type its own table; an approval reaches
    // the members who may decide it (its roles × level — «@self» = the requester's own role — and the admin), the team's own things the
    // admin only; never a customer's words, a reply's text or a phone — the channel by its name, the person by his
    case 'autoreply.approvals': {
      const cols = 'id, aud, title, roles, level, member_id, customer_id, vendor_id, status, timeout_at, decided_by, decided_at, created_at';
      // one look first for the five states' rules (usage plan decision 22): nothing pending or approved, decided or timed out since then =
      // no state has anything (a look that failed reads on as before)
      const any = await onceA(w, 'ar_approvals:any|' + since, async () => { const r = await db.from('ar_approvals').select('id').or('status.eq.pending,status.eq.approved,decided_at.gte.' + since + ',timeout_at.gte.' + since).limit(1); return r.error ? null : (Array.isArray(r.data) ? r.data : []); });
      if (Array.isArray(any) && !any.length) return [];
      const q = () => db.from('ar_approvals').select(cols);
      const minutes = (P ?? (st === 'near' ? 10 : 30)) * 60_000;
      const L = rows(st === 'new' ? await q().eq('status', 'pending').gte('created_at', since).limit(300)
        : st === 'near' ? await q().eq('status', 'pending').gte('timeout_at', ctx.now).lte('timeout_at', new Date(ctx.nowMs + minutes).toISOString()).limit(300)
        : st === 'expired' ? await q().in('status', ['pending', 'expired']).gte('timeout_at', since).lte('timeout_at', ctx.now).limit(300)
        : st === 'unsaved' ? await q().eq('status', 'approved').lte('decided_at', new Date(ctx.nowMs - minutes).toISOString()).limit(300)
        : st === 'rejected' ? await q().eq('status', 'rejected').gte('decided_at', since).limit(300) : { data: [] });
      if (!L.length) return [];
      const ids = (k: string) => [...new Set(L.map((a) => a[k]).filter((x) => x != null).map(String))];
      const [cu, vn] = await Promise.all([ids('customer_id').length ? db.from('cs_customers').select('id, name').in('id', ids('customer_id')).limit(500) : { data: [] },
        ids('vendor_id').length ? db.from('vendors').select('id, name').in('id', ids('vendor_id')).limit(500) : { data: [] }]);
      const cuName = new Map(rows(cu).map((x) => [String(x.id), String(x.name ?? '').trim()])); const vnName = new Map(rows(vn).map((x) => [String(x.id), String(x.name ?? '').trim()]));
      const roleName = (id: string) => { const r = w.roles.find((x) => x.id === id); return r ? String(r.name) : id; };
      const label = (CAT.stateOf(el, ty, st, null) || {}).label;
      return L.map((a) => {
        const self = a.member_id ? (w.members.find((m) => String(m.id) === String(a.member_id)) ?? {}).role_id : null;
        const roles = (Array.isArray(a.roles) ? a.roles : []).map((r: string) => (r === '@self' ? self : r)).filter(Boolean) as string[];
        const audience = a.level === 'manager' || a.level === 'employee' ? a.level : 'all';
        const deciders = w.members.filter((m) => String(m.id) !== String(a.member_id ?? '') && CAT.reaches({ roles, audience }, m)).map((m) => String(m.id));
        const group: Group | undefined = a.customer_id ? { g: 'customer', id: String(a.customer_id), name: safeName(cuName.get(String(a.customer_id)), 'عميل') }
          : a.vendor_id ? { g: 'vendor', id: String(a.vendor_id), name: safeName(vnName.get(String(a.vendor_id)), 'مبتكر') } : a.member_id ? mem(w, a.member_id) : undefined;
        const who = group ? group.name : 'حد';
        const title = String(a.title ?? 'طلب').replace(/[<>]/g, '').slice(0, 80);
        const left = Math.max(0, Math.round((Date.parse(String(a.timeout_at ?? ctx.now)) - ctx.nowMs) / 60_000));
        const by = a.decided_by ? nameOf(w, a.decided_by) : '';
        const line = st === 'new' ? title + ' — من ' + who + '، مستني موافقة ' + (roles.map(roleName).join(' · ') || 'الإدارة') + (audience === 'manager' ? ' (المدير)' : '') + (a.timeout_at ? ' · المهلة ' + left + ' دقيقة' : '')
          : st === 'near' ? title + ' — من ' + who + ': فاضل ' + left + ' دقيقة على المهلة ومحدش وافق'
          : st === 'expired' ? title + ' — من ' + who + ': المهلة خلصت ومحدش وافق'
          : st === 'unsaved' ? title + ' — من ' + who + ': اتوافق عليه' + (by ? ' (' + by + ')' : '') + ' ولسه محدش داس «حفظ»'
          : title + ' — من ' + who + ': اترفض' + (by ? ' · ' + by : '');
        const users = [...new Set(deciders.concat(a.decided_by && (st === 'unsaved' || st === 'rejected') ? [String(a.decided_by)] : []))];
        // phase 6: who asked (a name only) and the minutes left while it still waits
        const x: Record<string, string> = group ? { 'صاحب_الطلب': who } : {};
        if ((st === 'new' || st === 'near') && a.timeout_at && a.status === 'pending') x['المهلة'] = minutesWord(left);
        return { id: 'ar' + st + ':' + a.id, name: title, state: label, line, entity: 'autoreply-approvals', users, only: true, ...(group ? { group } : {}), x } as Ent;
      });
    }
    case 'autoreply.learned': {
      const WHO: Record<string, string> = { customers: 'عميل', makers: 'مبتكر', team: 'عضو في الفريق' };
      const HOW: Record<string, string> = { ai: 'المساعد فهمها ورد', menu: 'اتبعتله القايمة', human: 'اتحوّلت للفريق', mgr: 'اتبعتت لمدير دوره', ext: 'المساعد الخارجي رد' };
      const tab = (a: unknown) => (a === 'makers' || a === 'team' ? String(a) : 'customers');
      const scope = (a: unknown): Partial<Ent> => (a === 'team' ? { users: [], only: true } : {}); // the team's own: the admin only
      if (st === 'unknown') {
        return rows(await db.from('ar_learned').select('id, aud, how, created_at').gte('created_at', since).order('created_at', { ascending: true }).limit(300))
          .map((x) => ({ id: 'arl:' + x.id, name: 'رسالة من ' + WHO[tab(x.aud)], state: 'رسالة محدش فهمها', line: 'رسالة من ' + WHO[tab(x.aud)] + ' مالهاش كلمة مفتاحية — ' + (HOW[String(x.how)] ?? 'اتسجّلت'),
            entity: 'autoreply-' + tab(x.aud), ...scope(x.aud) } as Ent));
      }
      if (st === 'pending') {
        const n: Record<string, number> = { customers: 0, makers: 0, team: 0 };
        for (const x of rows(await db.from('ar_learned').select('id, aud').eq('status', 'pending').limit(5000))) n[tab(x.aud)]++;
        const out: Ent[] = []; const cs = n.customers + n.makers;
        if (cs) out.push({ id: 'arlp:cs', name: 'السيستم اتعلّم', state: 'مستنية قرارك', line: cs + ' اقتراح مستني قرارك في «السيستم اتعلّم» — العملاء ' + n.customers + ' · المبتكرين ' + n.makers, entity: 'autoreply-' + (n.customers ? 'customers' : 'makers') });
        if (n.team) out.push({ id: 'arlp:team', name: 'السيستم اتعلّم', state: 'مستنية قرارك', line: n.team + ' اقتراح من أسئلة الفريق مستني قرارك في «السيستم اتعلّم»', entity: 'autoreply-team', users: [], only: true });
        return out;
      }
      return [];
    }
    case 'autoreply.sending': {
      // the engine's log (ar_runs — the contract of the plan): held = «held» with no later row for the same conversation and reply,
      // its code why (hours · cap · gap); failed = «failed» and its short code; «handoff» / «ext» = what happened in the conversation
      const RUN_WHY: Record<string, string> = { asked: 'طلب يكلّم حد', not_understood: 'المساعد مافهمش', meaning: 'سأل «قصدك: …؟»', not_customer: 'مبتكر أو عضو بيكتب على رقم العملاء (مااتردّش)', upset: 'عميل متضايق — راح للفريق على طول', need_gov: 'سأل عن المحافظة', file: 'صورة أو فويس أو لينك من غير كلام', info: 'عنوان أو رقم أو كلام مع الفريق — مش سؤال', bot: 'رسالة آلية من شركة تانية (مااتردّش)', no_words: 'إيموجي أو ستيكر', later: 'استفسار أو طلب لسه الرد الآلي مابيجاوبهوش', no_data: 'السيستم مالقاش بيانات الاستفسار', need_product: 'سأل على اسم المنتج', need_maker: 'سأل على اسم المبتكر', sheet_no: 'قال مش محتاج شيت', sheet_fail: 'الشيت ماتعملش', choose_order: 'سأل أنهي أوردر', choose_period: 'سأل أنهي فترة', choose_mode: 'سأل يقصد أنهي', no_perm: 'مش من صلاحياته', party: 'الرقم مش لشخص واحد بس (مااتردّش)', req_limit: 'وصل لحد الطلبات في اليوم', repeat: 'نفس الرد اتبعتله من شوية', nothing: 'جاوب إن مفيش حاجة', complaint: 'شكوى', out_of_role: 'مش من شغل دوره', no_reply: 'محدش رد في المهلة', link: 'لينك للسيستم', chan_off: 'الرقم مقفول عليه الرد الآلي', human_only: 'شكوى أو فلوس أو أوردر متأخر — راح لبشري مش للرد الآلي', answered: 'حد من الفريق رد قبله', newer: 'كتب تاني — الرد على كلامه كله مرة واحدة', stale: 'المحادثة اتحركت قبل ما الرد المستني يطلع', lost: 'المحادثة أو الرسالة المستنية اتشالت' };
      const FAIL_WHY: Record<string, string> = { window: 'برّه نافذة الـ 24 ساعة ومفيش قالب', not_linked: 'الرقم مش مربوط', blocked: 'قافل الرسايل التلقائية', cap: 'الحد اليومي خلص' };
      const HELD_WHY: Record<string, string> = { hours: 'برّه المواعيد', cap: 'بعد الحد اليومي', gap: 'مستنية دورها' };
      const failWhy = (c: unknown) => { const k = String(c ?? '').replace(/[^\w.:-]/g, '').slice(0, 30); return FAIL_WHY[k] ?? (k ? 'الكود ' + k : ''); };
      const chans = new Map(rows(await onceA(w, 'cs_channels:names', async () => await db.from('cs_channels').select('id, name, audience').limit(200))).map((c) => [String(c.id), c])); // decision 21: once a tick
      const chName = (id: unknown) => { const c = chans.get(String(id ?? '')); return c ? String(c.name ?? c.id) : 'الرقم'; }; // its name — never its number
      const teamOnly = (aud: unknown): Partial<Ent> => (aud === 'team' ? { users: [], only: true } : {});
      const conv = async (L: Json[]) => {
        const ids = [...new Set(L.map((r) => r.conversation_id).filter((x) => x != null).map(String))]; const out = new Map<string, Json>(); if (!ids.length) return out;
        const cs = rows(await db.from('cs_conversations').select('id, seg, handle, customer_id, vendor_id, member_id, assignee').in('id', ids).limit(500));
        const cuIds = [...new Set(cs.map((c) => c.customer_id).filter(Boolean).map(String))]; const vnIds = [...new Set(cs.map((c) => c.vendor_id).filter(Boolean).map(String))];
        const [cu, vn] = await Promise.all([cuIds.length ? db.from('cs_customers').select('id, name').in('id', cuIds).limit(500) : { data: [] }, vnIds.length ? db.from('vendors').select('id, name').in('id', vnIds).limit(500) : { data: [] }]);
        const cuN = new Map(rows(cu).map((x) => [String(x.id), String(x.name ?? '').trim()])); const vnN = new Map(rows(vn).map((x) => [String(x.id), String(x.name ?? '').trim()]));
        for (const c of cs) {
          const group: Group = c.seg === 'team' ? (c.member_id ? mem(w, c.member_id) : { g: 'member', id: String(c.id), name: safeName(c.handle, 'عضو') })
            : c.vendor_id ? { g: 'vendor', id: String(c.vendor_id), name: safeName(vnN.get(String(c.vendor_id)), 'مبتكر') }
            : { g: 'customer', id: String(c.id), name: safeName((c.customer_id ? cuN.get(String(c.customer_id)) : '') || c.handle, c.seg === 'vendors' ? 'مبتكر' : 'عميل') };
          // a conversation with an assignee reaches him and the members who see all the conversations (cs.view F) — like «الرسايل»
          const scope: Partial<Ent> = c.seg === 'team' ? { users: [], only: true } : c.assignee ? { users: w.members.filter((m) => String(m.id) === String(c.assignee) || permOf(m, w.roles, 'cs.view') === 'F').map((m) => String(m.id)) } : { perm: ['cs.view', 'F'] };
          out.set(String(c.id), { group, scope });
        }
        return out;
      };
      const label = (CAT.stateOf(el, ty, st, null) || {}).label;
      const at = (r: Json) => String(r.at ?? ctx.now);
      if (st === 'held') {
        const day = rows(await db.from('ar_runs').select('id, at, aud, channel, conversation_id, item_id, result, code').gte('at', new Date(ctx.nowMs - D).toISOString()).order('at', { ascending: true }).limit(5000));
        const key = (r: Json) => String(r.conversation_id ?? '') + '|' + String(r.item_id ?? '');
        const after = new Map<string, string>(); for (const r of day) if (r.result !== 'held') { const k = key(r); if (at(r) > (after.get(k) ?? '')) after.set(k, at(r)); }
        const per = new Map<string, { aud: string; why: Map<string, number>; n: number }>();
        for (const r of day) { if (r.result !== 'held' || (after.get(key(r)) ?? '') > at(r)) continue; const ch = String(r.channel ?? '');
          const g = per.get(ch) ?? { aud: String(r.aud ?? ''), why: new Map(), n: 0 }; const w0 = HELD_WHY[String(r.code ?? '')] ?? 'محجوزة'; g.why.set(w0, (g.why.get(w0) ?? 0) + 1); g.n++; per.set(ch, g); }
        return [...per.entries()].map(([ch, g]) => ({ id: 'arheld:' + (ch || 'none'), name: chName(ch), state: label, line: g.n + ' رسالة محجوزة على ' + chName(ch) + ' — ' + [...g.why.entries()].map(([k, v]) => v + ' ' + k).join(' · '),
          entity: 'autoreply-reports', ...teamOnly(g.aud) } as Ent));
      }
      // decision 21: the engine's rows since the last run, read once a tick for the four rules (failed · cap · handoff · ext) — each keeps
      // its own in memory, the way its filter asked the database before
      const since$ = await onceA(w, 'ar_runs|' + since, async () => rows(await db.from('ar_runs').select('id, at, aud, channel, conversation_id, item_id, what, result, code').gte('at', since).order('at', { ascending: true }).limit(5000)));
      if (st === 'cap') {
        const per = new Map<string, Json>(); for (const r of since$.filter((x) => x.result === 'held' && x.code === 'cap').slice(0, 1000)) { const k = String(r.channel ?? '') + '|' + cairoDay(at(r)); if (!per.has(k)) per.set(k, r); }
        return [...per.entries()].map(([k, r]) => ({ id: 'arcap:' + k.replace('|', ':'), name: chName(r.channel), state: label, line: 'الحد اليومي لـ ' + chName(r.channel) + ' خلص — الرسايل الباقية بتتبعت بكرة',
          entity: 'settings-autoreply-channels', ...teamOnly(r.aud) } as Ent));
      }
      // decision 15 of 2026-12-06-autoreply-live.md: a row the switch kept from happening (`skipped`) tells nobody; an inquiry / a request
      // handed over because its answer waits for phases 4–5 (`later`) or the system found none of its data (`no_data` — phase 4) is a handoff too
      const HANDOFF = ['handoff', 'ask', 'req', 'approval'];
      const L = (st === 'failed' ? since$.filter((r) => r.result === 'failed')
        : st === 'handoff' ? since$.filter((r) => HANDOFF.includes(String(r.what)) && r.result !== 'skipped')
        : st === 'ext' ? since$.filter((r) => r.what === 'ext' && r.result !== 'skipped') : []).slice(0, 1000)
        .filter((r) => st !== 'handoff' || r.what === 'handoff' || r.code === 'later' || r.code === 'no_data');
      if (!L.length) return [];
      const info = await conv(L);
      // one alert a conversation: its last run since — how many times, if more than once
      const last = new Map<string, { r: Json; n: number }>(); for (const r of L) { const k = r.conversation_id != null ? 'c' + r.conversation_id : 'r' + r.id; const x = last.get(k); last.set(k, { r, n: (x ? x.n : 0) + 1 }); }
      return [...last.values()].map(({ r, n }) => {
        const c = r.conversation_id != null ? info.get(String(r.conversation_id)) : null; const who = c ? c.group.name : r.aud === 'makers' ? 'مبتكر' : r.aud === 'team' ? 'عضو' : 'عميل';
        const line = st === 'failed' ? (n > 1 ? n + ' رسايل آلية' : 'رسالة آلية') + ' مااتبعتتش لـ ' + who + ' على ' + chName(r.channel) + (failWhy(r.code) ? ' — ' + failWhy(r.code) : '')
          : st === 'handoff' ? 'محادثة ' + who + ' على ' + chName(r.channel) + ' اتحوّلت للفريق' + (RUN_WHY[String(r.code ?? '')] ? ' — ' + RUN_WHY[String(r.code)] : '')
          : 'المساعد الخارجي رد على ' + who + ' على ' + chName(r.channel);
        return { id: 'ar' + st + ':' + r.id, name: who, state: label, line, entity: r.conversation_id != null ? 'cs/' + r.conversation_id : 'autoreply-reports',
          ...(c ? c.scope : teamOnly(r.aud)), ...(c ? { group: c.group } : {}) } as Ent;
      });
    }
    case 'autoreply.update': {
      // the engine's own look at the replies and the master switch (index.ts arChangeLog — sync_state «ar_changes»), since this rule's last run
      if (!(AR_KINDS as string[]).includes(st)) return [];
      // decision 21: the seven «تحديث» rules read the log once a tick (each filters its own kind since its own last run)
      const lg = await onceA(w, 'sync:' + AR_LOG, async () => await db.from('sync_state').select('value').eq('key', AR_LOG).maybeSingle());
      const label = (CAT.stateOf(el, ty, st, null) || {}).label;
      return (arEventsOf(lg?.data?.value ?? null, st, since) as Json[]).map((e) => ({ id: 'arupd:' + st + ':' + String(e.id) + ':' + String(e.at), name: String(e.name), state: label, line: String(arLineOf(e)),
        entity: String(arLinkOf(e)), ...(e.a === 'team' ? { users: [], only: true } : {}) } as Ent));
    }
  }
  return [];
}
// ---- 0203 (Safwat 2 Dec): the subscriptions the accounts' page stopped, held (until a day still to come) or deleted — their names, lower
// and trimmed (acc_subscriptions.name_key); before the migration none
export const subKey = (n: unknown) => String(n ?? '').trim().toLowerCase();
export async function subsQuiet(db: Db, today: string): Promise<Set<string>> {
  // 0209: a lifetime one («مدى الحياة») is never renewed either
  const r = await db.from('acc_subscriptions').select('name_key, status, hold_until, deleted_at, cycle').limit(1000);
  return new Set(rows(r).filter((x) => x.deleted_at || x.status === 'paused' || x.cycle === 'life' || (x.status === 'hold' && String(x.hold_until ?? '').slice(0, 10) > today)).map((x) => String(x.name_key)));
}
// ---- the faults: the screen's errors (app.crash — the members it happened to, never its text), the site's sync, Bosta, the scheduled
// jobs, a message our channels could not send, an AI call that failed and a QR WhatsApp number down — counts and names only.
// Bosta is its own fault (1 Dec — its rows sat under «مزامنة الموقع», and a rejected key was no row at all): the key rejected says so
// and where to put it back (woo-sync checked it by a neutral read — bad_key), an edit refused while the key could not be checked says
// that (unverified), anything else is «refused». Its cron runs every 5 minutes, so each kind is told once a day (the id carries the
// day), not once a run.
export async function faultsSince(db: Db, w: World, since: string, nowMs = Date.now()): Promise<Ent[]> {
  const out: Ent[] = []; const at = since.slice(0, 16).replace('T', ' ');
  // the scheduled jobs once an hour, on the first run of a new hour (Safwat 12 Dec — dev_cron_health scans cron.job_run_details, ~1 s on
  // the small instance, every 15 minutes): the last hour from its start, so a job's error in any quarter of it is told on the hour
  const sinceMs = Date.parse(since); const hourMs = 3600000;
  const cronDue = !Number.isFinite(sinceMs) || Math.floor(sinceMs / hourMs) !== Math.floor(nowMs / hourMs);
  const cronSince = Number.isFinite(sinceMs) ? new Date(Math.floor(sinceMs / hourMs) * hourMs).toISOString() : since;
  // runs that were missed (the database busy, 9–10 Dec): the window reaches back to the last run's hour, up to a day
  const cronHours = Number.isFinite(sinceMs) ? Math.min(24, Math.max(1, Math.ceil((nowMs - Math.floor(sinceMs / hourMs) * hourMs) / hourMs))) : 1;
  const [crash, sync, cron, sent, ai] = await Promise.all([
    db.from('activity_log').select('id, actor').eq('action', 'app.crash').gte('at', since).limit(500),
    db.from('woo_sync_log').select('id, at, kind, entity, action, detail').eq('result', 'error').gte('at', since).order('at', { ascending: true }).limit(500),
    cronDue ? db.rpc('dev_cron_health', { p_hours: cronHours }) : Promise.resolve({ data: null, error: null }),
    db.from('cs_messages').select('id').eq('delivery', 'failed').gte('created_at', since).limit(500),
    db.from('ai_runs').select('id').eq('status', 'error').gte('created_at', since).limit(500),
  ]);
  const C = rows(crash);
  if (C.length) { const who = [...new Set(C.map((x) => nameOf(w, x.actor)))]; const first = C[0].id;
    out.push({ id: 'fault:crash:' + first, name: 'خطأ على الشاشة', state: 'وجود عطل', n: C.length, line: C.length + ' خطأ على الشاشة عند ' + who.slice(0, 4).join('، ') + (who.length > 4 ? ' و' + (who.length - 4) + ' غيرهم' : '') + ' — سجل النشاط فيه مكانه', entity: 'settings-activity' }); }
  const isBosta = (x: Json) => /^bosta_/.test(String(x.action ?? ''));
  const S = rows(sync).filter((x) => !isBosta(x)); const B = rows(sync).filter(isBosta);
  // decision 35 in the shipping plan (19 Dec): a stop of a cancelled order's shipment Bosta refused (or never answered STOP_TRIES runs) is
  // its own kind — the pull gave it up and a person stops it on Bosta — counted by the shipments given up, never by run; Bosta not
  // answering is no refusal
  const why = (x: Json) => { const r = isObj(x.detail) ? x.detail.reason : null; return r === 'bad_key' || r === 'unverified' || r === 'unreachable' ? String(r) : r === 'stop_refused' ? 'stop' : 'refused'; };
  const dayOf = (x: Json) => String(x.at ?? since).slice(0, 10);
  const gaveUp = (R: Json[]) => R.reduce((n, x) => n + (isObj(x.detail) && Array.isArray(x.detail.gave_up) ? x.detail.gave_up.length : 0), 0);
  const BOSTA_LINE: Record<string, (n: number) => string> = {
    bad_key: () => 'بوسطة رفضت مفتاح الربط — تعديل التحصيل والبوالص واقفين لحد ما يتحط مفتاح شغّال في «الإعدادات › الربط بالمنصات › بوسطة»',
    unverified: () => 'بوسطة رفضت تعديل تحصيل والسيستم ماقدرش يتأكد من المفتاح — الأوردرات لسه مستنية وبيجرّب تاني لوحده',
    unreachable: (n) => 'بوسطة ماردّتش على السيستم ' + n + ' مرة — بيجرّب تاني لوحده',
    stop: (n) => 'بوسطة ماقبلتش إلغاء ' + n + ' شحنة لأوردرات ملغية — ألغيها من لوحة بوسطة قبل ما المندوب يعدّي عليها (تاب «التتبع» في الأوردرات)',
    refused: (n) => 'بوسطة رفضت طلبات من السيستم ' + n + ' مرة — السبب على رقم التتبع في الأوردر',
  };
  for (const k of ['bad_key', 'unverified', 'stop', 'unreachable', 'refused']) { const R = B.filter((x) => why(x) === k); if (!R.length) continue;
    const n = k === 'stop' ? Math.max(1, gaveUp(R)) : R.length;
    out.push({ id: 'fault:bosta:' + k + ':' + dayOf(R[0]), name: 'بوسطة', state: 'وجود عطل', n, line: BOSTA_LINE[k](n), entity: k === 'bad_key' ? 'settings-integrations' : 'orders' }); }
  if (S.length) { const parts = [...new Set(S.map((x) => String(x.entity || x.kind || '')).filter(Boolean))].slice(0, 4);
    out.push({ id: 'fault:sync:' + S[0].id, name: 'مزامنة الموقع', state: 'وجود عطل', n: S.length, line: 'مزامنة الموقع فشلت ' + S.length + ' مرة' + (parts.length ? ' (' + parts.join('، ') + ')' : ''), entity: 'settings-integrations' }); }
  // 0235 (Safwat 6 Dec — review of the developer's alerts): a job the scheduler could not start («job startup timeout» — the database had
  // no room that minute, every job alike) is no fault of that job: one «قاعدة البيانات مشغولة» for the hour once it held BUSY_MIN minutes
  // (a one-minute blip says nothing — the jobs run again the next minute), and a fault per job for its own errors only
  const { jobs: J, busy } = cronSplit(isObj(cron.data) ? cron.data : null);
  if (busy.minutes >= BUSY_MIN && busy.last && String(busy.last) >= cronSince)
    out.push({ id: 'fault:cron:busy:' + String(busy.first ?? busy.last).slice(0, 13), name: 'قاعدة البيانات', state: 'وجود عطل', n: busy.minutes, line: 'قاعدة البيانات كانت مشغولة ' + busy.minutes + ' دقيقة في آخر ساعة والمهام المجدولة ماقدرتش تبدأ — بترجع تشتغل لوحدها', entity: 'settings-activity' });
  for (const j of J) if (j.real > 0 && j.realAt && String(j.realAt) >= cronSince)
    out.push({ id: 'fault:cron:' + String(j.name) + ':' + String(j.realAt).slice(0, 16), name: 'مهمة مجدولة', state: 'وجود عطل', n: j.real, line: 'المهمة المجدولة «' + String(j.name).slice(0, 40) + '» فشلت ' + j.real + ' مرة', entity: 'settings-activity' });
  const M = rows(sent);
  if (M.length) out.push({ id: 'fault:send:' + M[0].id, name: 'إرسال رسايل', state: 'وجود عطل', n: M.length, line: M.length + ' رسالة ماتبعتتش للعملاء', entity: 'cs-inbox' });
  const A = rows(ai);
  if (A.length) out.push({ id: 'fault:ai:' + A[0].id, name: 'الذكاء الاصطناعي', state: 'وجود عطل', n: A.length, line: A.length + ' طلب للذكاء الاصطناعي فشل', entity: 'settings-ai' });
  // a campaign that stopped by itself (Safwat 22 Dec — 2026-12-22-campaign-safety.md decision 7): one fault a run of it (its id carries when
  // that run began — the figures of a stopped one still move with the receipts), with why. A member's own «إيقاف مؤقت» is none
  const camps = await db.from('cs_campaigns').select('id, name, stats, run_from').eq('status', 'متوقفة').gte('updated_at', since).limit(100);
  const STOP_WHY: Record<string, string> = (globalThis as Json).IBCampSafety.STOP_WHY;
  for (const k of rows(camps)) { const why = isObj(k.stats) ? STOP_WHY[String(k.stats.stopped ?? '')] : undefined; if (!why) continue;
    out.push({ id: 'fault:campaign:' + String(k.id) + ':' + String(k.run_from ?? '').slice(0, 19), name: 'الحملات', state: 'وجود عطل', n: 1, line: 'حملة «' + String(k.name ?? '').slice(0, 60) + '» وقفت لوحدها: ' + why + ' — اللي فاضلين لسه مستنيين', entity: 'cs-campaigns' }); }
  // the QR numbers (2026-11-30-wa-orders.md decision 5): a linked number down, or a bridge that stopped answering
  const [st, ch] = await Promise.all([db.from('cs_wa_state').select('channel, status, updated_at, down_since, logout_at'), db.from('cs_channels').select('id, name, kind')]);
  out.push(...waFaults(rows(st), rows(ch), nowMs));
  return out.map((e) => ({ ...e, ref: at }));
}
// a QR number (the wa-bridge) down for WA_DOWN_MS — unlinked, banned or its phone — or connected on paper while the bridge has not said a
// word for WA_DOWN_MS (the server stopped): one fault an outage (its id carries when it began); the admin's own «فصل الرقم» is none — told
// by cs_wa_state.logout_at, which only cs-wa writes (the outage began at most WA_LOGOUT_MS after it), never by activity_log a member writes
export const WA_DOWN_MS = 10 * 60 * 1000;
export const WA_LOGOUT_MS = 10 * 60 * 1000;
// the bridge says «I am alive» every 5 minutes on a proven line (0242 — every minute before): silent = more than three beats missed
export const WA_SILENT_MS = 16 * 60 * 1000;
export function waFaults(states: Json[], chans: Json[], nowMs: number): Ent[] {
  const out: Ent[] = []; const nameOf = (id: string) => String((chans.find((c) => String(c.id) === id) ?? {}).name || id);
  const qr = new Set(chans.filter((c) => c.kind === 'qr').map((c) => String(c.id)));
  for (const s of states) {
    const id = String(s.channel ?? ''); if (!qr.has(id)) continue;
    const down = Date.parse(String(s.down_since ?? '')); const seen = Date.parse(String(s.updated_at ?? ''));
    if (Number.isFinite(down) && nowMs - down >= WA_DOWN_MS) {
      const asked = Date.parse(String(s.logout_at ?? '')); if (Number.isFinite(asked) && down >= asked && down - asked <= WA_LOGOUT_MS) continue; // «فصل الرقم» from the system
      const why = s.status === 'logged_out' || s.status === 'qr' ? 'الرقم اتفك من «الأجهزة المرتبطة» — امسح الـ QR تاني من «خدمة العملاء › القنوات»' : 'افتح واتساب على الموبايل اللي عليه الرقم واتأكد إنه شغّال ومش محظور';
      out.push({ id: 'fault:wa:' + id + ':' + String(s.down_since).slice(0, 16), name: nameOf(id), state: 'وجود عطل', n: 1, line: '«' + nameOf(id) + '» فاصل من ' + Math.round((nowMs - down) / 60000) + ' دقيقة — ' + why, entity: 'cs-channels' });
    } else if (s.status === 'connected' && Number.isFinite(seen) && nowMs - seen >= WA_SILENT_MS) {
      out.push({ id: 'fault:wa:' + id + ':silent:' + String(s.updated_at).slice(0, 16), name: nameOf(id), state: 'وجود عطل', n: 1, line: 'جسر واتساب مابيردّش من ' + Math.round((nowMs - seen) / 60000) + ' دقيقة — السيرفر اللي عليه «' + nameOf(id) + '» واقف؟', entity: 'cs-channels' });
    }
  }
  return out;
}
// ---- the competitors' ads stored since the last run: one alert a page and day — how many, and the first one's title (names only)
export function rivalAds(list: Json[]): Ent[] {
  const by = new Map<string, Json[]>(); for (const a of list) { const k = String(a.page_name ?? '').trim(); if (!k) continue; const l = by.get(k) ?? []; l.push(a); by.set(k, l); }
  return [...by.entries()].map(([name, l]) => { const first = l.slice().sort((x, y) => (String(x.found_at) < String(y.found_at) ? -1 : 1))[0]; const t = String((l.find((x) => x.title) ?? {}).title ?? '').slice(0, 60);
    return { id: 'rad:' + String(first.id) + ':' + String(first.found_at ?? '').slice(0, 10), name: name.slice(0, 80), state: 'إعلانات جديدة', n: l.length,
      line: (l.length === 1 ? 'إعلان جديد' : l.length === 2 ? 'إعلانين جداد' : l.length + ' إعلانات جديدة') + ' عند «' + name.slice(0, 60) + '»' + (t ? ' — ' + t : ''), entity: 'ai-buyer' } as Ent; });
}
// ---- «أداء المنشورات (السوشيال ميديا)»: the page's posts of the last 7 days in one line — how many, their views, interaction and its
// rate (numbers only — no caption, no link); nothing published = no alert
export function postsDigest(list: Json[]): string | null {
  if (!list.length) return null; const v = (p: Json, k: string) => Number(p[k]) || 0; const sum = (f: (p: Json) => number) => list.reduce((a, p) => a + f(p), 0);
  // each post its own interaction (eng, else its likes + comments + shares) over its own reach (else its views) — as the report reads it
  const views = sum((p) => v(p, 'views')); const eng = sum((p) => v(p, 'eng') || v(p, 'likes') + v(p, 'comments') + v(p, 'shares')); const base = sum((p) => v(p, 'reach') || v(p, 'views'));
  const n = list.length; const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
  return (n === 1 ? 'منشور واحد' : n === 2 ? 'منشورين' : n + ' منشورات') + ' آخر 7 أيام · ' + fmt(views) + ' مشاهدة · ' + fmt(eng) + ' تفاعل' + (base > 0 ? ' · نسبة التفاعل ' + ((eng / base) * 100).toFixed(1) + '%' : '');
}
// ---- the space: the database and the files each against its limit (settings «system».storage { db_mb, files_mb } — the Free plan's by default)
export const STORAGE_LIMITS = { db_mb: 500, files_mb: 1024 };
export function storageFull(u: Json, set: unknown, pct: number): Ent[] {
  const lim = { ...STORAGE_LIMITS, ...(isObj(set) ? set : {}) }; const out: Ent[] = []; const p = pct > 0 && pct <= 100 ? pct : 80;
  const mb = (b: unknown) => Number(b || 0) / 1048576; const fmt = (n: number) => (n >= 1024 ? (n / 1024).toFixed(1) + ' جيجا' : Math.round(n) + ' ميجا');
  for (const [k, used, max, name] of [['db', mb(u.db_bytes), Number(lim.db_mb), 'قاعدة البيانات'], ['files', mb(u.files_bytes), Number(lim.files_mb), 'الملفات المرفوعة']] as [string, number, number, string][]) {
    if (!(max > 0)) continue; const r = Math.round((used / max) * 100);
    if (r >= p) out.push({ id: 'storage:' + k, name, state: 'التخزين امتلأ', n: r, line: name + ' ' + fmt(used) + ' من ' + fmt(max) + ' (' + r + '%)', entity: 'settings' });
  }
  return out;
}
const addMin = (hhmm: string, min: number) => { const t = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) + min; const c = Math.min(t, 23 * 60 + 59); return String(Math.floor(c / 60)).padStart(2, '0') + ':' + String(c % 60).padStart(2, '0'); };
// a member's own start time: his schedule, else his primary role's (settings «hr».schedules — 0087 / 0101)
function scheduleFrom(hr: Json, m: Json): string | null {
  const s = isObj(hr.schedules) ? hr.schedules : {}; const ok = (x: unknown) => (isObj(x) && /^\d{2}:\d{2}$/.test(String(x.from)) ? String(x.from) : null);
  return ok(isObj(s.member) ? s.member[m.id] : null) ?? ok(isObj(s.role) ? s.role[m.role_id] : null);
}

// the daily report's line for one member: what his pages show open now (null = nothing for him — no alert)
function dailyLine(e: Ent, m: Json, w: World): string | null {
  const p = e.per ?? {}; const parts: string[] = [];
  if (permOf(m, w.roles, 'orders.view') !== 'N') { parts.push(p.orders + ' أوردر مفتوح'); if (p.late) parts.push(p.late + ' متأخر'); if (p.unconf) parts.push(p.unconf + ' غير مؤكد'); }
  if (permOf(m, w.roles, 'vendors.view') !== 'N' && p.lateLines) parts.push(p.lateLines + ' منتج متأخر عند المبتكرين');
  if (permOf(m, w.roles, 'cs.view') !== 'N' && p.conv) parts.push(p.conv + ' محادثة مستنية ردنا');
  if (permOf(m, w.roles, 'tickets.view') !== 'N') {
    const tk = (p.tk ?? []).filter((t: Json) => m.role_id === 'admin' || teamMembers(w, t.assignee_role).includes(String(m.id)));
    if (tk.length) parts.push(tk.length + ' طلب مفتوح');
  }
  return parts.length ? parts.join(' · ') : null;
}

// ---------------------------------------------------------------- the tick of the rules

// opts.quiet (Safwat 1 Dec [#13]): the quiet hours — the bell's rows are written, no e-mail / WhatsApp goes out (`held` counts what
// waited); opts.heldSince: the first tick after them sends what was written since with its own
// opts.outside (0213 — «المبتكرين» في المستلم, Safwat 3 Dec): the channels open to the makers now (e-mail · WhatsApp — WhatsApp 2 linked);
// the alert's own maker's messages come back as `ext` (index.ts keeps them in notif_ext_out and sends them — after the quiet hours)
// opts.customers (0217 — «العملاء»): the channels open to the customers now (e-mail · WhatsApp — a customers' number linked); the order's own
// customer's messages come back as `ext` too (their order_id; `atOnce` on «أوردر جديد» of an order just placed — index.ts sends it in the
// quiet hours too)
export async function runRules(db: Db, ctx: Ctx, opts: { dry?: boolean; gates?: { email?: boolean; whatsapp?: boolean }; quiet?: boolean; heldSince?: string | null; outside?: string[]; customers?: string[]; only?: string | null; base?: Base | null } = {}): Promise<Json> {
  ordersMemo = null;
  const COLS = 'id, section_id, name, element, type, state, sub, param, at, repeat, days, show, hours, roles, channels, template, active, last_run, updated_at';
  let rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers, wa_number, users, scope, wa_tpl, empty').limit(500); // 0283: the number the alert goes out from; 0320: the report's recipients, scope, template and quiet week
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant, audience, makers, maker_tpl, customer_tpl, customer_min, customer_tpl_low, customer_tiers').limit(500); // before 0283; 0263 / 0277: «أوردر جديد»'s value tiers and their messages
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant, audience, makers, maker_tpl, customer_tpl').limit(500); // before 0263; 0217: the customer's message
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant, audience, makers, maker_tpl').limit(500); // before 0217; 0213: the alert's own maker
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant, audience').limit(500); // before 0213; 0212: the recipients' level
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level, instant').limit(500); // before 0212 (everyone in the roles); 0194: «لحظي»
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds, level').limit(500); // before 0194; 0165: the level the admin picked
  if (rl.error) rl = await db.from('notif_rules').select(COLS + ', mode, conds').limit(500); // before 0165
  if (rl.error) rl = await db.from('notif_rules').select(COLS).limit(500); // before 0162 (one element, «فردي»)
  if (rl.error) return { skipped: 'no_rules' }; // before 0157
  // a rule saved before a drawing reads as its moved ids (the faults and the storage are «الذكاء الاصطناعي › معلومات» — 0197 moves the
  // saved rows; until it runs they work the same)
  // a rule on a type taken out of the system (the catalogue's GONE — «تقييم العملاء», Safwat 2 Dec) is not run at all
  let rules = rows(rl).filter((r) => CAT.standing(r)).map((r) => CAT.movedRule(r) as Json);
  // opts.only (Safwat 20 Dec — «التنبيه يتبعت لحظة الحدث»): the database poked us the moment the thing happened, so this run is that
  // event's instant rules alone; everything else waits for the round, which still reads the same things since its own last run
  if (opts.only) rules = fastRules(rules, opts.only) as Json[];
  if (!rules.length) return { rules: 0 };
  const w = await world(db, opts.base);
  const sum = { rules: rules.length, ran: 0, written: 0, replaced: 0, hidden: 0, failed: 0 };
  const ids = rules.map((r) => r.id);
  // the bell's alerts still showing — read 1000 at a time (Safwat 14 Dec: the API stops at 1000 rows; with 2008 showing, a rule whose
  // alerts were past the first 1000 never had them hidden — «ربط منصة وقف» stayed after its link came back)
  const shown: Json[] = [];
  for (let i = 0; i < 20_000; i += 1000) {
    const page = rows(await db.from('alerts').select('id, rule_id, entity_id, user_id, at, hide_at').in('rule_id', ids).is('hide_at', null).order('id').range(i, i + 999));
    shown.push(...page); if (page.length < 1000) break;
  }
  // the reads of those alerts: every read since the oldest of them, a page of 1000 at a time (usage plan decision 22 — they were asked
  // 500 alert ids a read: 3,868 showing = 8 reads a tick, while the reads of the whole window are ≈ 1,200 rows); a read is always after
  // its alert, so none of theirs is older than that
  const reads = new Map<string, string>();
  const shownSet = new Set(shown.map((a) => String(a.id)));
  const oldestMs = shown.reduce((m, a) => { const t = Date.parse(String(a.at ?? '')); return Number.isFinite(t) && t < m ? t : m; }, Infinity);
  if (shownSet.size) {
    const from = new Date(Number.isFinite(oldestMs) ? oldestMs : 0).toISOString();
    for (let i = 0; i < 200_000; i += 1000) {
      const page = rows(await db.from('alert_reads').select('alert_id, user_id, read_at').gte('read_at', from).order('alert_id').order('user_id').range(i, i + 999));
      for (const r of page) if (shownSet.has(String(r.alert_id))) reads.set(String(r.alert_id), String(r.read_at));
      if (page.length < 1000) break;
    }
  }
  const inserts: Json[] = []; const retired: number[] = []; const hides: Json[] = []; const ranIds: string[] = []; const ext: Json[] = [];
  for (const rule of rules) {
    try {
      const mine = shown.filter((a) => a.rule_id === rule.id);
      const due = runsNow(rule, ctx.cairo, ctx.nowMs);
      // a «تقرير» rule that has not run yet reports its repeat's own length, not the engine's twenty minutes (0320 — windowSince)
      const since = rule.last_run ?? windowSince(rule, ctx.nowMs, rule.updated_at ?? ctx.now);
      const parts: Json[] = CAT.partsOf(rule); // the rule's own element + its extra ones (0162 — Safwat 24 Nov)
      const lineOf = (p: Json) => (p.element === 'daily' ? (e: Ent, m: Json) => dailyLine(e, m, w) : undefined);
      let allDue = true; let found = false; // every part a «due» one, and whether one of them found something due
      if (rule.mode === 'report') {
        // «تقرير»: one alert per member and run with all the parts' things; the run renews it (the old one leaves the bell)
        if (due && rule.active !== false) {
          const got = []; for (const p of parts) got.push({ rule: p, ents: await entities(db, w, ctx, p, since), lineFor: lineOf(p) });
          const before = await reportBefore(db, rule.id, ctx.now); // the last two reports' ids — the message's «من الأسبوع اللي فات» / «رجع»
          inserts.push(...reportPlan({ rule, parts: got, members: w.members, roles: w.roles, now: ctx.now, lists: {}, scope: rule.scope, from: since, to: ctx.cairo.day, previous: before }));
          const old = mine.filter((a) => !a.hide_at).map((a) => a.id); retired.push(...old); ranIds.push(rule.id); sum.ran++; sum.replaced += old.length;
        }
        hides.push(...hidePlan({ rule, alerts: mine.filter((a) => !retired.includes(a.id)), inState: null, reads, now: ctx.now }));
      } else for (const p of parts) {
        // «فردي»: each part as its own rule (its kind, its entities); an extra part's entity ids carry «x<part>|»
        const kind = CAT.kindOf(p); const its = mine.filter((a) => partOfKey(a.entity_id) === p.part);
        if (kind !== 'due') allDue = false;
        const needState = rule.active !== false && kind === 'state' && (due || (rule.show === 'until_state' && its.length > 0));
        const raw = due || needState ? await entities(db, w, ctx, p, since) : null;
        const ents = raw ? raw.map((e) => (p.part ? { ...e, id: partKey(p.part, e.id) } : e)) : null;
        if (due && ents && CAT.customerRule(p)) {
          // «العملاء» (0217): the order's own customer alone — never the bell; once per thing and channel (notif_ext_out)
          if (ents.length) found = true;
          if ((opts.customers ?? []).length && ents.length) {
            const ids = ents.map((e) => e.id).slice(0, 500);
            const sent = rows(await db.from('notif_ext_out').select('entity_id, order_id, ch').eq('rule_id', rule.id).in('entity_id', ids).limit(20_000));
            ext.push(...customerPlan({ rule: p, ents, sent, now: ctx.now, channels: opts.customers ?? [] }));
          }
        } else if (due && ents) {
          if (ents.length) found = true;
          // usage plan decision 19: nothing in the state / no event this tick = nothing to write, so the rule's alerts are not asked for
          const existing = ents.length ? rows(await db.from('alerts').select('id, entity_id, user_id, at, hide_at').eq('rule_id', rule.id).in('entity_id', ents.map((e) => e.id).slice(0, 500)).limit(20_000)) : [];
          const plan = writePlan({ rule: p, ents, existing, members: w.members, roles: w.roles, now: ctx.now, lineFor: lineOf(p), clock: nowOf(ctx.cairo, ctx.nowMs) });
          inserts.push(...plan.inserts); retired.push(...plan.retire); sum.replaced += plan.retire.length;
          // the alert's own maker (0213): his message on the channels open to him — never the bell; his messages before keep it once
          // per thing (an event) or by the repeat (a state)
          if (rule.makers === true && (opts.outside ?? []).length && CAT.makerOwned(p.element, p.type, p.state)) {
            const ids = ents.map((e) => e.id).slice(0, 500);
            const sent = ids.length ? rows(await db.from('notif_ext_out').select('entity_id, vendor_id, ch, at').eq('rule_id', rule.id).in('entity_id', ids).limit(20_000)) : [];
            ext.push(...makerPlan({ rule: p, ents, sent, now: ctx.now, clock: nowOf(ctx.cairo, ctx.nowMs), channels: opts.outside ?? [] }));
          }
        }
        const inState = kind === 'state' && ents ? new Set(ents.map((e) => e.id)) : null;
        hides.push(...hidePlan({ rule: p, alerts: its.filter((a) => !retired.includes(a.id)), inState, reads, now: ctx.now }));
      }
      // a «due» rule (a date that comes near) counts as run — its `last_run` — only when something was due: «شهريًا» is the first tick of
      // the month that finds it, not the 1st at its time (the three monthly rules never wrote an alert — Safwat 3 Dec, the plan's decision 5)
      if (due && rule.mode !== 'report' && (found || !allDue)) { ranIds.push(rule.id); sum.ran++; }
    } catch (e) { sum.failed++; console.error('notify rule ' + String(rule.id).slice(0, 8) + ': ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 120)); }
  }
  // the alerts of a rule the admin deleted keep their sub-section and lose the rule: they leave the bell
  const orphans = rows(await db.from('alerts').select('id').is('rule_id', null).not('section_id', 'is', null).is('hide_at', null).limit(5000));
  hides.push(...orphans.map((a) => ({ id: a.id, hide_at: ctx.now })));
  hides.push(...retired.map((id) => ({ id, hide_at: ctx.now })));
  sum.written = inserts.length; sum.hidden = hides.length;
  // the outbound channels (e-mail / WhatsApp): the messages of this tick's new rows, sent by the caller (index.ts) — never stored.
  // In the quiet hours none goes out — the rows wait in the bell —, and the first tick after them sends the ones written since
  // (still showing) in the same message per member and rule as its own
  let waited: Json[] = [];
  const outIds = rules.filter((r) => r.active !== false && (Array.isArray(r.channels) ? r.channels : []).some((c: string) => c === 'email' || c === 'whatsapp')).map((r) => r.id);
  if (!opts.quiet && opts.heldSince && outIds.length) {
    waited = rows(await db.from('alerts').select('rule_id, user_id, title, body, at, hide_at, meta').in('rule_id', outIds).gte('at', opts.heldSince).order('at', { ascending: true }).limit(5000)) // this tick's own rows are not written yet
      // a report written in the quiet hours goes out as the report itself, not its one-line summary (its items live in `meta`), and a
      // quiet week's row is hidden the moment it is written (`hide_at = now`) — it still goes out, as «مفيش جديد»
      .filter((a) => (!a.hide_at || String(a.hide_at) > ctx.now) || (isObj(a.meta) && a.meta.empty === true));
  }
  const planned = outboundPlan({ rules, inserts: waited.concat(inserts), gates: opts.gates || {} });
  const outbound = opts.quiet ? [] : planned; const held = opts.quiet ? planned.length : 0;
  if (opts.dry) return { ...sum, out: outbound.length, ...(held ? { held } : {}), ...(ext.length ? { ext: ext.length } : {}), preview: inserts.slice(0, 50).map((a) => ({ title: a.title, to: a.user_id, rule: a.rule_id })) };
  for (let i = 0; i < inserts.length; i += 500) { const { error } = await db.from('alerts').insert(inserts.slice(i, i + 500)); if (error) throw new Error('db alerts ' + (error.code ?? '')); }
  const byTime = new Map<string, number[]>(); for (const h of hides) { const l = byTime.get(h.hide_at) ?? []; l.push(h.id); byTime.set(h.hide_at, l); }
  for (const [at, list] of byTime) for (let i = 0; i < list.length; i += 500) await db.from('alerts').update({ hide_at: at }).in('id', list.slice(i, i + 500));
  if (ranIds.length) await db.from('notif_rules').update({ last_run: ctx.now }).in('id', ranIds);
  return { ...sum, outbound, ext, ...(held ? { held } : {}) };
}
