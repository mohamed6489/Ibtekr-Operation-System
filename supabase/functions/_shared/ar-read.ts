// deno-lint-ignore-file no-explicit-any
// «الرد الآلي»'s reads (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — decisions 19–23): the data an inquiry's answer needs,
// read by the server for the person who wrote — 4a the customer's own: his orders (ar_customer_orders — by his number), their lines, his
// requests, and the published products. The pure part (what the message points at, the variables) is _shared/ar-answer.js.
//   answer(deps, q) → { vars, ctx } — the text's variables and what the conversation now talks about ({ product, order })
//                   · { need: 'product' } — no product named: ask for its name or link (decision 20)
//                   · { choose: [choices] } — more than one open order and no number: which one (decision 19)
//                   · null — the system can't answer it: the team does
// Never a phone, an address, a maker or another customer's order in what comes back.
import { orderDelayOf, orderElapsed, isConfirmed } from './delay.js';
import { shipDateOf } from './cs-auto.js';
import { autoSettings, orderLeads, type Deps } from './cs-auto-run.ts';
import { TICKET_OPEN, orderNumberIn, orderVars, pickProduct, productQuery, productVars, ticketVars } from './ar-answer.js';

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const CLOSED = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
const P_COLS = 'id, sku, name, lang, status, trashed_at, price, stock_status, stock_quantity, manage_stock, weight, attrs, permalink, translation_ids';

export type AskQuery = { aud: string; ask: { el: string; d: string; mode: string; retry?: boolean }; text: string; en: boolean; today: string;
  customerId: string | null; state: Json; settings: Json };
export type Answer = { vars: Json; ctx: Json } | { need: 'product' } | { choose: Json[] } | null;

// a name's word as an ilike pattern: the folded letters (ا / ه / ي) match their every spelling (أ إ آ · ة · ى)
const pattern = (w: string) => '*' + w.replace(/[اهي]/g, '_') + '*';
async function findProduct(deps: Deps, text: string, en: boolean, lastId: unknown): Promise<Json | null> {
  const db = deps.db; const q = productQuery(text); const pub = () => db.from('products').select(P_COLS).eq('status', 'publish').is('trashed_at', null);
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
  return orderVars({ ...o, status_label: o.status_custom || o.status }, lines, { shipIso, delay, today: q.today, payMethods: q.settings?.payMethods, en: q.en });
}

/** the customers' inquiries (4a): products · orders · their lines · their requests */
export async function answer(deps: Deps, q: AskQuery): Promise<Answer> {
  if (q.aud !== 'customers') return null; // the makers' (4b) and the team's (4c) come next
  const el = q.ask.el; const ctx: Json = { ...(isObj(q.state?.ctx) ? q.state.ctx : {}) };
  if (el === 'products') {
    const p = await findProduct(deps, q.text, q.en, q.ask.retry ? null : ctx.product);
    if (!p) return q.ask.retry ? null : { need: 'product' };
    return { vars: productVars(p, q.en), ctx: { ...ctx, product: p._id } };
  }
  if (el === 'orders' || el === 'subs') {
    const r = await customerOrder(deps, q); if (!r) return null;
    if ('choose' in r) return { choose: r.choose };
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
