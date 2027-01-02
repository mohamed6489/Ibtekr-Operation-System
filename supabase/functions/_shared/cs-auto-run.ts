// deno-lint-ignore-file no-explicit-any
// The auto-reply engine's database side (phase 6.5, decisions 6–12 of docs/superpowers/plans/2026-11-08-phase-6-5-autoreply.md).
// Shared by the cs-auto function (the cron tick, the admin's run / status) and the inbound paths of cs-channel / cs-whatsapp
// (a customer's first message, a message outside the hours), so every automatic send goes through one place:
//   the settings «cs».auto (live off = every rule is recorded skipped/off, nothing is sent) → the enabled rules → the events out of
//   our tables → the pure engine (_shared/cs-auto.js) decides → a cs_messages row of kind `auto` (queued → sent / failed, the
//   template name in meta.tpl) sent on the conversation's channel: a WhatsApp number on Meta's Cloud API — WhatsApp 1, and since
//   0214 any number linked there, each by its own link (free text inside the 24-hour window, the approved Meta template outside
//   it) —, Messenger / Instagram inside the window, a number on the QR bridge (WhatsApp 2; the orders' number wa3 is gone — 0215 — a template on
//   «واتساب الأوردرات», 2026-11-30-wa-orders.md) left queued for the bridge, which sends them as free text any time; who gets what
//   from which number: a customer on his conversation of a customers' number (else the customers' number — wa1 when linked), a
//   maker on his of a makers' number (else the makers' number — wa2 when linked: _shared/wa-numbers.js numberFor / conversationFor);
//   a hold (hours / delay / the daily cap / the per-tick pace) keeps the row with no delivery and meta.due_at until its time;
//   «ticket» opens a ticket for خدمة العملاء as the server; «assign» / «tag» touch the conversation; the run log (cs_auto_runs,
//   one live row a rule × entity) is what makes a rule fire once. Nothing here logs a phone, a token or a message's text.
import { CART_STATUSES, STATUS_CODES, channelLabel, VIRTUAL_STATUS, CART_REPEAT_DAYS, afterHoursEntity, autoSign, cairoClock, cartEvents, channelOfTemplate, decide, digits, entityFor, failCode, firstEntity, guestCartEvents, inHours, orderEvents, paceGap, productsText, ruleFires, sendMode, settingsOf, signEn, shipDateOf, silentFollowups, statusTo, subEvents, templateBody, transferEvents, varsFor, DAY, HOUR } from './cs-auto.js';
import { sentIdOf, textBody, waIdOfPhone, waPath, graphErrorCode } from './cs-whatsapp.js';
import { graphPath, sendBody } from './cs-channel.js';
import { delayRules, leadBy } from './delay.js';
import { LIVE_FROM, isLegacy } from './legacy.js'; // phase 9: no automatic message for an imported old order
import { askedOf, audienceOf, capOf as numberCap, conversationFor, doesUse, isWa, numberFor, secretName, waRows, windowOpen } from './wa-numbers.js';

type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: any; now: () => string; fetch?: typeof fetch; rand?: () => number; sleep?: (ms: number) => Promise<void> };
type Settings = ReturnType<typeof settingsOf>;
// the WhatsApp numbers (0214): their role, kind and state; each Meta number's link by its channel
export type Nums = Map<string, Json>;
export type Links = { wa: Record<string, { token: string; phone_id: string }>; page: { id: string; token: string } | null; nums: Nums };
export type Target = { channel: string; convId: string; externalId: string | null; phone: string | null; customerId: string | null; lastInAt: string | null };
type Ev = Json;

const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const LIMIT = 2000;
export const MAX_SENDS_PER_TICK = 8; // the random 20–60 s gaps must fit the function's run
const GRAPH_MS = 15_000;
export const AUTO_ACTOR = { name: 'الرد الآلي', role: 'النظام' };
const PAGES = ['messenger', 'instagram']; // the page's DMs; the WhatsApp numbers by their own kind (the team's never — 0215)
// a number on the QR bridge: the row stays queued, the bridge sends it and paces itself (wa2 when the number's row says nothing)
export const onBridge = (nums: Nums, channel: unknown) => { const n = nums.get(String(channel)); return n ? n.kind === 'qr' : channel === 'wa2'; };
const kindOf = (nums: Nums, channel: unknown) => (nums.get(String(channel))?.kind as string | undefined);
const audOf = (nums: Nums, channel: unknown) => (isWa(channel) ? audienceOf(nums.get(String(channel)) ?? { audience: channel === 'wa2' ? 'vendors' : 'customers' }) : 'customers');
export const quiet = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);

class GraphError extends Error { constructor(public code: string) { super(code); this.name = 'GraphError'; } }
async function graphPost(deps: Deps, url: string, token: string, body: Json): Promise<Json> {
  const f = deps.fetch ?? fetch; const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), GRAPH_MS);
  let res: Response;
  try { res = await f(url, { method: 'POST', headers: { accept: 'application/json', authorization: 'Bearer ' + token, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, redirect: 'manual' }); }
  catch (e) { throw new GraphError((e as Error)?.name === 'AbortError' ? 'graph_timeout' : 'graph_network'); }
  finally { clearTimeout(timer); }
  let out: unknown = null; try { out = await res.json(); } catch { out = null; }
  if (!res.ok) throw new GraphError(String(graphErrorCode(out) ?? res.status));
  return isObj(out) ? out : {};
}

// ---------------------------------------------------------------- the settings and the links
export async function autoSettings(deps: Deps): Promise<{ settings: Settings; delay: ReturnType<typeof delayRules> }> {
  const st = rows(await deps.db.from('settings').select('section, data').in('section', ['cs', 'makers']));
  const cs = st.find((r) => r.section === 'cs'); const mk = st.find((r) => r.section === 'makers');
  const settings = settingsOf(isObj(cs?.data) ? cs.data.auto : null);
  return { settings, delay: delayRules(isObj(mk?.data) ? mk.data.delay : null) }; // owner batch 2 decision 17
}
// the longest making days of each order's open lines (the product's own, else the maker's, else the rules' default)
const LINE_DONE = ['تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'ملغي'];
export async function orderLeads(deps: Deps, ids: string[], DR: ReturnType<typeof delayRules>): Promise<Map<string, number>> {
  const out = new Map<string, number>(); if (!ids.length) return out;
  const items = rows(await deps.db.from('order_items').select('order_id, vendor_id, product_id, status').in('order_id', ids.slice(0, LIMIT)).eq('removed', false).limit(10_000));
  const vids = [...new Set(items.map((i) => i.vendor_id).filter(Boolean).map(String))]; const pids = [...new Set(items.map((i) => i.product_id).filter((x) => x != null).map(String))];
  const V = new Map<string, unknown>(); for (const v of vids.length ? rows(await deps.db.from('vendors').select('id, lead_days').in('id', vids)) : []) V.set(String(v.id), v.lead_days);
  const P = new Map<string, unknown>(); for (let i = 0; i < pids.length; i += 500) for (const x of rows(await deps.db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 500)))) P.set(String(x.product_id), x.days);
  for (const it of items) {
    if (!it.vendor_id || LINE_DONE.includes(String(it.status ?? ''))) continue;
    const k = String(it.order_id); const l = leadBy(it.product_id != null ? P.get(String(it.product_id)) : null, V.get(String(it.vendor_id)), DR);
    out.set(k, Math.max(out.get(k) ?? 0, l));
  }
  return out;
}
async function secretJson(deps: Deps, name: string): Promise<Json | null> {
  try { const { data, error } = await deps.db.rpc('cs_secret_get', { p_name: name }); if (error || typeof data !== 'string' || !data) return null; const j = JSON.parse(data); return isObj(j) ? j : null; } catch { return null; }
}
// the two numbers every project has (0034) as they were before 0214, for a row that is not there (the orders' number wa3 is gone — 0215)
const BASE_NUMBERS: Record<string, Json> = { wa1: { id: 'wa1', audience: 'customers', kind: 'meta' }, wa2: { id: 'wa2', audience: 'vendors', kind: 'qr' } };
// what the sender picks a number with (0283 — Safwat 22 Dec): `prefer` the number asked for — the one the alert names, or a list in its
// order (the alert's own, then its kind's default — settings «notif_wa»); `use` the job the number has to do
export type Asked = string | null | Array<string | null>;
export type Pick = { prefer?: Asked; use?: 'alerts' | 'auto' };
export type SendOpt = { prefer?: Asked; short?: string }; // `short`: what a template's one variable carries when the text is too long for it (a report)
export async function numbersOf(deps: Deps): Promise<Nums> {
  const out: Nums = new Map(); for (const r of waRows(rows(await deps.db.from('cs_channels').select('id, audience, kind, status, cap_per_day, uses')))) out.set(String(r.id), r);
  for (const [id, r] of Object.entries(BASE_NUMBERS)) if (!out.has(id)) out.set(id, r);
  return new Map([...out.entries()].sort((a, b) => Number(a[0].slice(2)) - Number(b[0].slice(2))));
}
export async function linksOf(deps: Deps, numsIn?: Nums): Promise<Links> {
  const nums = numsIn ?? await numbersOf(deps);
  const pages = await secretJson(deps, 'meta_pages');
  const page = pages && isObj(pages.page) && typeof pages.page.token === 'string' && typeof pages.page.id === 'string' ? { id: String(pages.page.id), token: String(pages.page.token) } : null;
  const wa: Links['wa'] = {};
  for (const id of [...nums.values()].filter((n) => n.kind === 'meta').map((n) => String(n.id))) {
    const name = secretName(id); const j = name ? await secretJson(deps, name) : null;
    if (j && typeof j.token === 'string' && typeof j.phone_id === 'string') wa[id] = { token: j.token, phone_id: j.phone_id };
  }
  return { wa, page, nums };
}

// ---------------------------------------------------------------- the send (one path for every channel)
type Sent = { status: 'sent' | 'queued' | 'failed'; code?: string; messageId: string | null };
// a closed chat the system writes on opens again as «مستنية العميل» — before the row is written, so the bridge's outbox (it hands out
// the open chats' rows only) finds it the moment the database pokes it (0225). The alerts' sends below always did; the auto-reply's
// own road did not, and a line written hours after the person's message (a request's outcome — ar-approvals) on a chat closed
// meanwhile stayed `queued` on a QR number for good (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 1)
export async function reopen(deps: Deps, convId: string): Promise<void> {
  await deps.db.from('cs_conversations').update({ status: 'مستنية العميل' }).eq('id', convId).eq('status', 'اتحلت');
}
// the message row first (kind auto; a hold keeps delivery null + meta.due_at), then the channel
export async function sendAuto(deps: Deps, links: Links, t: Target, plan: { text: string; mode: string; params: string[]; template: Json | null; ruleId: string; dueAt?: string | null }, settings: Settings): Promise<Sent> {
  const now = deps.now();
  // «دايمًا ظاهر قدام المستلم» (صفوت 28 ديسمبر 07:16): كل رسالة آلية للعميل بتنتهي باسم «خدمة العملاء الذكية» وإنها آلية — نص حر بس
  // (قالب ميتا المعتمد نصه عندهم)، والمبتكر والفريق مش عملاء. النص المتوقّع/المتخزّن هو اللي بيتوقّع، فالرسالة المعلّقة بتنزل موقّعة.
  if (audOf(links.nums, t.channel) === 'customers' && plan.mode !== 'template') plan = { ...plan, text: autoSign(plan.text, signEn(plan.text)) };
  if (!plan.dueAt) await reopen(deps, t.convId); // a held line opens nothing till its time comes
  const meta: Json = { auto: true, rule_id: plan.ruleId, tpl: plan.template?.name ?? null, mode: plan.mode, params: plan.params, ...(plan.dueAt ? { due_at: plan.dueAt } : {}) };
  const { data: m, error } = await deps.db.from('cs_messages').insert({ conversation_id: t.convId, kind: 'auto', text: plan.text, author: null, delivery: plan.dueAt ? null : 'queued', meta, created_at: now }).select('id').single();
  if (error || !isObj(m)) throw new Error('cs_messages: ' + (error?.code ?? 'insert'));
  const id = String(m.id);
  if (plan.dueAt) return { status: 'queued', messageId: id };
  return await deliver(deps, links, t, id, plan, settings);
}
// the channel call for a queued auto row (a fresh one, or a held one whose time came)
export async function deliver(deps: Deps, links: Links, t: Target, id: string, plan: { text: string; mode: string; params: string[]; template: Json | null }, settings: Settings): Promise<Sent> {
  const fail = async (code: string): Promise<Sent> => { await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { auto: true, rule_id: (plan as any).ruleId ?? null, tpl: plan.template?.name ?? null, mode: plan.mode, error: code } }).eq('id', id); return { status: 'failed', code, messageId: id }; };
  if (onBridge(links.nums, t.channel)) return { status: 'queued', messageId: id }; // the bridge (cs-wa outbox) sends the queued rows of the QR numbers
  try {
    let externalId: string | null = null;
    if (isWa(t.channel)) { // a WhatsApp number on Meta: its own link (0214)
      const link = links.wa[t.channel]; if (!link) return await fail('not_linked');
      const waId = t.phone ? waIdOfPhone(t.phone) : null; if (!waId) return await fail('no_phone');
      const body = plan.mode === 'template' && plan.template?.wa_template ? templateBody(waId, plan.template.wa_template, settings.waLang, plan.params) : textBody(waId, plan.text);
      externalId = sentIdOf(await graphPost(deps, waPath.send(link.phone_id), link.token, body));
    } else if (t.channel === 'messenger' || t.channel === 'instagram') {
      if (!links.page) return await fail('not_linked');
      if (!t.externalId) return await fail('no_contact');
      const out = await graphPost(deps, graphPath.send(), links.page.token, sendBody(t.externalId, plan.text));
      externalId = typeof out.message_id === 'string' ? out.message_id.slice(0, 1000) : null;
    } else return await fail('channel');
    const { error } = await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: externalId }).eq('id', id);
    if (error && error.code !== '23505') throw new Error('cs_messages: ' + error.code);
    await deps.db.from('cs_conversations').update({ last_out_at: deps.now(), updated_at: deps.now() }).eq('id', t.convId);
    return { status: 'sent', messageId: id };
  } catch (e) {
    if (e instanceof GraphError) return await fail(e.code);
    throw e;
  }
}

// ---------------------------------------------------------------- the people and their conversations
async function customersByPhone(deps: Deps, phones: string[]): Promise<Map<string, Json>> {
  const keys = [...new Set(phones.map(digits).filter(Boolean))]; const out = new Map<string, Json>();
  for (let i = 0; i < keys.length; i += 200) {
    for (const c of rows(await deps.db.from('cs_customers').select('id, phone, name, consent, auto_consent, blocked_at, merged_into').in('phone', keys.slice(i, i + 200)))) out.set(String(c.phone), c);
  }
  return out;
}
const custCtx = (c: Json | null) => (c ? { blocked: !!c.blocked_at, merged: !!c.merged_into, autoConsent: c.auto_consent !== false, consent: c.consent !== false } : { blocked: false, merged: false, autoConsent: true, consent: true });
// the customer the auto-reply does not write to: blocked, merged into another, «الرسايل التلقائية» off (decide in cs-auto.js)
const optedOut = (c: { blocked: boolean; merged: boolean; autoConsent: boolean }) => c.blocked || c.merged || !c.autoConsent;
// the same «no» on every road to the order's customer (0217): his e-mail asks it too — a phone we keep no customer for has said nothing
export async function customerOptedOut(deps: Deps, order: Json): Promise<boolean> {
  const phone = digits(order?.customer_phone); if (!phone) return false;
  return optedOut(custCtx((await customersByPhone(deps, [phone])).get(phone) ?? null));
}
// the team alert's own maker on WhatsApp (0213 — notify; 0214 — any makers' number): on his conversation of a makers' number
// (vendorTarget — made by his phone when he has none; a closed one opens again: the bridge's outbox skips «اتحلت»), an automatic row:
// on a QR number left queued for the bridge (one at a time, «typing…» first — like before); on a number on Meta sent now by that number's
// link — free text inside the 24-hour window after his last message, else the approved template `template` with the message its one
// variable (Meta charges it — Safwat chose Meta at link time). → { status: queued | sent | failed | no_contact | not_linked, channel }
export async function makerSend(deps: Deps, links: Links, vendor: Json, text: string, ruleId: string, template: string, lang = 'ar', opt: SendOpt = {}): Promise<{ status: string; channel: string | null }> {
  const t = await vendorTarget(deps, links.nums, vendor, true, { prefer: opt.prefer, use: 'alerts' }); if (!t) return { status: 'no_contact', channel: null };
  await deps.db.from('cs_conversations').update({ status: 'مستنية العميل' }).eq('id', t.convId).eq('status', 'اتحلت');
  const bridge = onBridge(links.nums, t.channel);
  const mode = bridge || windowOpen(t.lastInAt, Date.parse(deps.now())) ? 'text' : 'template';
  const meta: Json = { auto: true, notif: ruleId, mode, ...(mode === 'template' ? { tpl: template } : {}) };
  const { data: m, error } = await deps.db.from('cs_messages').insert({ conversation_id: t.convId, kind: 'auto', text, author: null, delivery: 'queued', meta, created_at: deps.now() }).select('id').single();
  if (error || !isObj(m)) return { status: 'failed', channel: t.channel };
  if (bridge) return { status: 'queued', channel: t.channel };
  const fail = async (code: string) => { await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...meta, error: code } }).eq('id', m.id); return { status: code === 'not_linked' ? 'not_linked' : code === 'no_phone' ? 'no_contact' : 'failed', channel: t.channel }; };
  const link = links.wa[t.channel]; if (!link) return await fail('not_linked');
  const waId = t.phone ? waIdOfPhone(t.phone) : null; if (!waId) return await fail('no_phone');
  try {
    const body = mode === 'template' ? templateBody(waId, template, lang, [text]) : textBody(waId, text);
    const externalId = sentIdOf(await graphPost(deps, waPath.send(link.phone_id), link.token, body));
    const { error: e2 } = await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: externalId }).eq('id', m.id);
    if (e2 && e2.code !== '23505') throw new Error('cs_messages: ' + e2.code);
    await deps.db.from('cs_conversations').update({ last_out_at: deps.now(), updated_at: deps.now() }).eq('id', t.convId);
    return { status: 'sent', channel: t.channel };
  } catch (e) {
    if (e instanceof GraphError) return await fail(e.code);
    throw e;
  }
}
// the team's alerts on WhatsApp (0215 — Safwat 5 Dec «تنبيهات + محادثات»; docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 3): a
// member's message goes out on a team's number — his thread on a linked team's number (the latest), else the team's number (numberFor:
// its first linked one); no team's number linked → not_linked, nothing made (never a customers' or a makers' number). On QR left queued for the bridge
// (paced, one at a time); on Meta free text inside the 24-hour window after his last message, else the system's alert template
// (`template`, the message its one variable — Meta charges it). The row is the member's thread's — the admin's to read (0215).
// → { status: queued | sent | failed | no_contact | not_linked, channel }
export async function teamSend(deps: Deps, links: Links, member: Json, text: string, ruleId: string, template: string, lang = 'ar', room: ((channel: string) => boolean) | null = null, opt: SendOpt = {}): Promise<{ status: string; channel: string | null }> {
  // none of the team's numbers linked (or none at all) → nothing is made: no thread, no row (0215 decision 3 — «مابيتبعتش»)
  const pick: Pick = { prefer: opt.prefer, use: 'alerts' };
  const home = numberFor([...links.nums.values()], 'team', pick); if (!home || links.nums.get(home)?.status !== 'connected') return { status: 'not_linked', channel: null };
  const found = await memberTarget(deps, links.nums, member, false, pick); const ch = found ? found.channel : home;
  if (room && !room(ch)) return { status: 'capped', channel: ch }; // the number's daily cap: nothing made, the rest waits for another tick
  const t = await memberTarget(deps, links.nums, member, true, pick); if (!t) return { status: 'no_contact', channel: null };
  await deps.db.from('cs_conversations').update({ status: 'مستنية العميل' }).eq('id', t.convId).eq('status', 'اتحلت');
  const bridge = onBridge(links.nums, t.channel);
  const mode = bridge || windowOpen(t.lastInAt, Date.parse(deps.now())) ? 'text' : 'template';
  const meta: Json = { auto: true, team: true, notif: ruleId, mode, ...(mode === 'template' ? { tpl: template } : {}) };
  const { data: m, error } = await deps.db.from('cs_messages').insert({ conversation_id: t.convId, kind: 'auto', text, author: null, delivery: 'queued', meta, created_at: deps.now() }).select('id').single();
  if (error || !isObj(m)) return { status: 'failed', channel: t.channel };
  if (bridge) return { status: 'queued', channel: t.channel };
  const fail = async (code: string) => { await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...meta, error: code } }).eq('id', m.id); return { status: code === 'not_linked' ? 'not_linked' : code === 'no_phone' ? 'no_contact' : 'failed', channel: t.channel }; };
  const link = links.wa[t.channel]; if (!link) return await fail('not_linked');
  const waId = t.phone ? waIdOfPhone(t.phone) : null; if (!waId) return await fail('no_phone');
  try {
    const body = mode === 'template' ? templateBody(waId, template, lang, [opt.short || text]) : textBody(waId, text);
    const externalId = sentIdOf(await graphPost(deps, waPath.send(link.phone_id), link.token, body));
    const { error: e2 } = await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: externalId }).eq('id', m.id);
    if (e2 && e2.code !== '23505') throw new Error('cs_messages: ' + e2.code);
    await deps.db.from('cs_conversations').update({ last_out_at: deps.now(), updated_at: deps.now() }).eq('id', t.convId);
    return { status: 'sent', channel: t.channel };
  } catch (e) {
    if (e instanceof GraphError) return await fail(e.code);
    throw e;
  }
}
// «العملاء» in the alerts (0217 — Safwat 3 Dec «تتبعت للعميل مباشرة»; docs/superpowers/plans/2026-12-05-customer-alerts.md decisions 3–4):
// the order's own customer on WhatsApp, from a customers' number only («من اي رقم متضاف في السيستم تحت "رقم العملاء"») — his thread on a
// linked customers' number (the latest — conversationFor), else the customers' number's (numberFor: WhatsApp 1 when linked, else the first
// linked) thread with his phone, else a new one; none of the customers' numbers linked → not_linked, nothing made (never a makers' or a
// team's number, never Messenger / Instagram). The customer the auto-reply does not write to (blocked, merged, «الرسايل التلقائية» off —
// decide in cs-auto.js) → opted_out, nothing made. On QR left queued for the bridge (paced, one at a time); on Meta free text inside the
// 24-hour window after his last message, else the system's alert template (`template`, the message its one variable — Meta charges it).
// `order` is the server's own row (customer_phone — the full one, read here only). → { status: queued | sent | failed | no_contact |
// not_linked | opted_out | capped, channel }
export async function customerSend(deps: Deps, links: Links, order: Json, text: string, ruleId: string, template: string, lang = 'ar', room: ((channel: string) => boolean) | null = null, opt: SendOpt = {}): Promise<{ status: string; channel: string | null }> {
  const pick: Pick = { prefer: opt.prefer, use: 'alerts' };
  const home = numberFor([...links.nums.values()], 'customers', pick); if (!home || links.nums.get(home)?.status !== 'connected') return { status: 'not_linked', channel: null };
  const phone = digits(order?.customer_phone) || null; if (!phone) return { status: 'no_contact', channel: null };
  const customer = (await customersByPhone(deps, [phone])).get(phone) ?? null; if (!customer) return { status: 'no_contact', channel: null };
  if (optedOut(custCtx(customer))) return { status: 'opted_out', channel: null };
  const found = await customerWaTarget(deps, links.nums, customer, phone, false, pick); const ch = found ? found.channel : home;
  if (room && !room(ch)) return { status: 'capped', channel: ch }; // the number's daily cap: nothing made, the rest waits for another tick
  const t = found ?? await customerWaTarget(deps, links.nums, customer, phone, true, pick); if (!t) return { status: 'no_contact', channel: null };
  await deps.db.from('cs_conversations').update({ status: 'مستنية العميل' }).eq('id', t.convId).eq('status', 'اتحلت');
  const bridge = onBridge(links.nums, t.channel);
  const mode = bridge || windowOpen(t.lastInAt, Date.parse(deps.now())) ? 'text' : 'template';
  const meta: Json = { auto: true, customer: true, notif: ruleId, mode, ...(mode === 'template' ? { tpl: template } : {}) };
  const { data: m, error } = await deps.db.from('cs_messages').insert({ conversation_id: t.convId, kind: 'auto', text, author: null, delivery: 'queued', meta, created_at: deps.now() }).select('id').single();
  if (error || !isObj(m)) return { status: 'failed', channel: t.channel };
  if (bridge) return { status: 'queued', channel: t.channel };
  const fail = async (code: string) => { await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...meta, error: code } }).eq('id', m.id); return { status: code === 'not_linked' ? 'not_linked' : code === 'no_phone' ? 'no_contact' : 'failed', channel: t.channel }; };
  const link = links.wa[t.channel]; if (!link) return await fail('not_linked');
  const waId = t.phone ? waIdOfPhone(t.phone) : null; if (!waId) return await fail('no_phone');
  try {
    const body = mode === 'template' ? templateBody(waId, template, lang, [text]) : textBody(waId, text);
    const externalId = sentIdOf(await graphPost(deps, waPath.send(link.phone_id), link.token, body));
    const { error: e2 } = await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: externalId }).eq('id', m.id);
    if (e2 && e2.code !== '23505') throw new Error('cs_messages: ' + e2.code);
    await deps.db.from('cs_conversations').update({ last_out_at: deps.now(), updated_at: deps.now() }).eq('id', t.convId);
    return { status: 'sent', channel: t.channel };
  } catch (e) {
    if (e instanceof GraphError) return await fail(e.code);
    throw e;
  }
}
// a customer's WhatsApp thread on a customers' number (0217): his on a linked one (the latest — conversationFor), else the customers'
// number's thread with his phone (one with no customer yet takes him — the phone is his: cs_customers.phone is unique), else a new one
async function customerWaTarget(deps: Deps, nums: Nums, customer: Json, phone: string, make: boolean, pick: Pick = {}): Promise<Target | null> {
  const rowsOf = [...nums.values()]; const cid = String(customer.id);
  const mine = rows(await deps.db.from('cs_conversations').select('id, channel, external_id, last_in_at, updated_at').eq('customer_id', cid).eq('seg', 'customers').limit(40));
  const c = conversationFor(mine, rowsOf, 'customers', pick);
  if (isObj(c)) return { channel: String(c.channel), convId: String(c.id), externalId: c.external_id ? String(c.external_id) : phone, phone, customerId: cid, lastInAt: c.last_in_at ?? null };
  const home = numberFor(rowsOf, 'customers', pick); if (!home) return null;
  const { data: byNumber } = await deps.db.from('cs_conversations').select('id, customer_id, last_in_at').eq('channel', home).eq('external_id', phone).maybeSingle();
  if (isObj(byNumber)) {
    if (!byNumber.customer_id && make) await deps.db.from('cs_conversations').update({ customer_id: cid }).eq('id', byNumber.id);
    return { channel: home, convId: String(byNumber.id), externalId: phone, phone, customerId: cid, lastInAt: byNumber.last_in_at ?? null };
  }
  if (!make) return null;
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ seg: 'customers', platform: 'whatsapp', channel: home, customer_id: cid, external_id: phone, status: 'مستنية العميل', created_by: null, created_at: deps.now(), updated_at: deps.now() }).select('id').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, last_in_at').eq('channel', home).eq('external_id', phone).maybeSingle(); if (isObj(again)) return { channel: home, convId: String(again.id), externalId: phone, phone, customerId: cid, lastInAt: again.last_in_at ?? null }; }
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { channel: home, convId: String(made.id), externalId: phone, phone, customerId: cid, lastInAt: null };
}
// a member's thread on a team's number: his on a linked one (the latest — conversationFor), else the team's number's thread with his
// phone (one with no member yet takes him), else a new one when he has a phone
async function memberTarget(deps: Deps, nums: Nums, member: Json, make: boolean, pick: Pick = {}): Promise<Target | null> {
  const rowsOf = [...nums.values()]; const phone = member.phone ? digits(member.phone) : null;
  const mine = rows(await deps.db.from('cs_conversations').select('id, channel, external_id, last_in_at, updated_at').eq('member_id', member.id).eq('seg', 'team').limit(40));
  const c = conversationFor(mine, rowsOf, 'team', pick);
  if (isObj(c)) return { channel: String(c.channel), convId: String(c.id), externalId: c.external_id ? String(c.external_id) : phone, phone, customerId: null, lastInAt: c.last_in_at ?? null };
  const home = numberFor(rowsOf, 'team', pick);
  if (!home || !phone) return null;
  const { data: byNumber } = await deps.db.from('cs_conversations').select('id, member_id, last_in_at').eq('channel', home).eq('external_id', phone).maybeSingle();
  if (isObj(byNumber) && (!byNumber.member_id || String(byNumber.member_id) === String(member.id))) {
    if (!byNumber.member_id && make) await deps.db.from('cs_conversations').update({ member_id: member.id }).eq('id', byNumber.id);
    return { channel: home, convId: String(byNumber.id), externalId: phone, phone, customerId: null, lastInAt: byNumber.last_in_at ?? null };
  }
  if (!make || isObj(byNumber)) return null; // the number's thread is another member's: never his alerts there
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ seg: 'team', platform: 'whatsapp', channel: home, member_id: member.id, external_id: phone, status: 'مستنية العميل', created_by: null, created_at: deps.now(), updated_at: deps.now() }).select('id').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, last_in_at').eq('channel', home).eq('external_id', phone).maybeSingle(); if (isObj(again)) return { channel: home, convId: String(again.id), externalId: phone, phone, customerId: null, lastInAt: again.last_in_at ?? null }; }
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { channel: home, convId: String(made.id), externalId: phone, phone, customerId: null, lastInAt: null };
}
// the number a maker's message would go out on now (no conversation made): his conversation of a makers' number, else the makers' number
export const makerKey = (vendorId: string, prefer?: Asked) => String(vendorId) + '|' + askedOf(prefer).join('>');
export async function makerNumbers(deps: Deps, nums: Nums, items: Array<string | { vendor: string; prefer?: Asked }>): Promise<Map<string, string | null>> {
  const rowsOf = [...nums.values()]; const out = new Map<string, string | null>();
  const list = items.map((it) => (typeof it === 'string' ? { vendor: String(it), prefer: null as Asked } : { vendor: String(it.vendor), prefer: it.prefer ?? null }));
  const uniq = [...new Map(list.map((it) => [makerKey(it.vendor, it.prefer), it])).values()];
  const ids = [...new Set(uniq.map((it) => it.vendor))]; const convs: Json[] = [];
  for (let i = 0; i < ids.length; i += 100) convs.push(...rows(await deps.db.from('cs_conversations').select('id, channel, vendor_id, updated_at').in('vendor_id', ids.slice(i, i + 100)).limit(2000)));
  for (const it of uniq) {
    const pick: Pick = { prefer: it.prefer, use: 'alerts' };
    out.set(makerKey(it.vendor, it.prefer), conversationFor(convs.filter((c) => String(c.vendor_id) === it.vendor), rowsOf, 'vendors', pick)?.channel ?? numberFor(rowsOf, 'vendors', pick));
  }
  return out;
}
// how many automatic messages a number sent today (Cairo): the auto-replies' runs on it (cs_auto_runs code «<channel>:…»)
export async function autoSentToday(deps: Deps, nowMs: number): Promise<Record<string, number>> { return await sentToday(deps, nowMs); }
export const numberCapOf = (settings: Settings, nums: Nums, channel: string) => capOf(settings, nums, channel);

// the conversation an automatic customer message goes on: his conversation on a customers' WhatsApp number (a linked one first, the
// latest), else the latest on Messenger / Instagram; none → a new one on the customers' number (wa1 when linked — 0214 numberFor)
// when the customer has a phone
async function customerTarget(deps: Deps, nums: Nums, customer: Json | null, phone: string | null, make: boolean, pick: Pick = { use: 'auto' }): Promise<Target | null> {
  const cid = customer ? String(customer.id) : null; const rowsOf = [...nums.values()];
  const p = phone ?? (customer?.phone ? String(customer.phone) : null);
  if (cid) {
    const mine = rows(await deps.db.from('cs_conversations').select('id, channel, external_id, last_in_at, updated_at').eq('customer_id', cid).limit(40));
    const c = conversationFor(mine, rowsOf, 'customers', pick) ?? mine.filter((x) => PAGES.includes(String(x.channel))).sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))[0];
    if (c) return { channel: String(c.channel), convId: String(c.id), externalId: c.external_id ? String(c.external_id) : null, phone: p, customerId: cid, lastInAt: c.last_in_at ?? null };
  }
  const home = numberFor(rowsOf, 'customers', pick) ?? 'wa1';
  if (!make || !p || !cid) return null;
  const { data: found } = await deps.db.from('cs_conversations').select('id, last_in_at').eq('channel', home).eq('external_id', p).maybeSingle();
  if (isObj(found)) return { channel: home, convId: String(found.id), externalId: p, phone: p, customerId: cid, lastInAt: found.last_in_at ?? null };
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ seg: 'customers', platform: 'whatsapp', channel: home, customer_id: cid, external_id: p, status: 'مستنية العميل', created_by: null, created_at: deps.now(), updated_at: deps.now() }).select('id').single();
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { channel: home, convId: String(made.id), externalId: p, phone: p, customerId: cid, lastInAt: null };
}
// a maker's: his conversation on a makers' number (a linked one first, the latest), else the makers' number (wa2 when linked) — the
// number's own thread with no maker yet (0214 — «تظهر برقمه») takes him; none → a new one when he has a phone
async function vendorTarget(deps: Deps, nums: Nums, vendor: Json, make: boolean, pick: Pick = { use: 'auto' }): Promise<Target | null> {
  const rowsOf = [...nums.values()]; const phone = vendor.phone ? digits(vendor.phone) : null;
  const mine = rows(await deps.db.from('cs_conversations').select('id, channel, external_id, last_in_at, updated_at').eq('vendor_id', vendor.id).limit(40));
  const c = conversationFor(mine, rowsOf, 'vendors', pick);
  if (isObj(c)) return { channel: String(c.channel), convId: String(c.id), externalId: c.external_id ? String(c.external_id) : phone, phone, customerId: null, lastInAt: c.last_in_at ?? null };
  const home = numberFor(rowsOf, 'vendors', pick) ?? 'wa2';
  if (!phone) return null;
  const { data: byNumber } = await deps.db.from('cs_conversations').select('id, vendor_id, last_in_at').eq('channel', home).eq('external_id', phone).maybeSingle();
  // the number's thread — his, with no maker yet (0214 — «تظهر برقمه»), or another maker's on the same phone (two rows, one WhatsApp:
  // the message reaches the right phone, and the thread keeps its maker — Safwat 21 Dec, his alert used to die silently)
  if (isObj(byNumber)) {
    if (!byNumber.vendor_id && make) await deps.db.from('cs_conversations').update({ vendor_id: vendor.id }).eq('id', byNumber.id);
    return { channel: home, convId: String(byNumber.id), externalId: phone, phone, customerId: null, lastInAt: byNumber.last_in_at ?? null };
  }
  if (!make) return null;
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ seg: 'vendors', platform: 'whatsapp', channel: home, vendor_id: vendor.id, external_id: phone, status: 'مستنية العميل', created_by: null, created_at: deps.now(), updated_at: deps.now() }).select('id').single();
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { channel: home, convId: String(made.id), externalId: phone, phone, customerId: null, lastInAt: null };
}
// the customer's conversation on one channel (a template's own number — decision 2 of 2026-11-30-wa-orders.md): his, else the number's,
// else a new one when the customer has a phone. A channel that is no number of ours (the orders' number, gone — 0215) finds nothing and
// makes nothing: its template sends nothing
async function channelTarget(deps: Deps, nums: Nums, channel: string, customer: Json | null, phone: string | null, make: boolean): Promise<Target | null> {
  if (!nums.has(channel)) return null;
  const cid = customer ? String(customer.id) : null; const p = phone ?? (customer?.phone ? String(customer.phone) : null);
  const pick = (c: Json): Target => ({ channel, convId: String(c.id), externalId: c.external_id ? String(c.external_id) : p, phone: p ?? (c.external_id ? String(c.external_id) : null), customerId: cid, lastInAt: c.last_in_at ?? null });
  if (cid) { const { data } = await deps.db.from('cs_conversations').select('id, external_id, last_in_at').eq('channel', channel).eq('customer_id', cid).limit(1); if (Array.isArray(data) && isObj(data[0])) return pick(data[0]); }
  if (p) { const { data: found } = await deps.db.from('cs_conversations').select('id, external_id, last_in_at').eq('channel', channel).eq('external_id', p).maybeSingle(); if (isObj(found)) return pick(found); }
  if (!make || !p || !cid) return null;
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ seg: 'customers', platform: 'whatsapp', channel, customer_id: cid, external_id: p, status: 'مستنية العميل', created_by: null, created_at: deps.now(), updated_at: deps.now() }).select('id').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, external_id, last_in_at').eq('channel', channel).eq('external_id', p).maybeSingle(); if (isObj(again)) return pick(again); } // the bridge made it meanwhile
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { channel, convId: String(made.id), externalId: p, phone: p, customerId: cid, lastInAt: null };
}
// the tracking link of a Bosta waybill (the order line's waybill json) — the first line with one
const trackingOf = (items: Json[]) => { for (const it of items) { const w = it.waybill; if (!isObj(w)) continue; const u = typeof w.tracking_url === 'string' ? w.tracking_url : typeof w.url === 'string' ? w.url : null; if (u && /^https:\/\//.test(u)) return u; const n = w.tracking_number ?? w.number ?? w.id; if (n) return 'https://bosta.co/tracking-shipment/?track_num=' + encodeURIComponent(String(n)); } return ''; };
const arDay = (iso: unknown) => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) ? new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' }).format(new Date(t)) : ''; };
const payLabel = (o: Json) => (/cod|cash|كاش|نقد/i.test(String(o.payment_method ?? '') + ' ' + String(o.payment_title ?? '')) ? 'كاش' : 'أونلاين');

// ---------------------------------------------------------------- the tickets the engine opens (as the server)
export async function openTicket(deps: Deps, t: { title: string; description: string; orderNumber?: string | null; orderId?: number | null; customerName?: string | null; customerId?: string | null; convId?: string | null }): Promise<number | null> {
  const row = { type: 'customer', title: t.title.slice(0, 80), description: t.description.slice(0, 5000), priority: 'normal', assignee_role: 'خدمة العملاء', order_number: t.orderNumber ? String(t.orderNumber).slice(0, 20) : null,
    order_id: t.orderId ?? null, customer: t.customerName ? String(t.customerName).slice(0, 80) : null, cs_customer_id: t.customerId ?? null, cs_conversation_id: t.convId ?? null,
    created_by: null, created_by_name: AUTO_ACTOR.name, created_by_role: AUTO_ACTOR.role, status: 'open', created_at: deps.now(), last_update: deps.now() };
  const { data, error } = await deps.db.from('tickets').insert(row).select('id').single();
  if (error || !isObj(data)) throw new Error('tickets: ' + (error?.code ?? 'insert'));
  await deps.db.from('ticket_events').insert([
    { ticket_id: data.id, kind: 'event', actor: null, actor_name: AUTO_ACTOR.name, actor_role: AUTO_ACTOR.role, text: AUTO_ACTOR.name + ' فتح الطلب وعيّنه لدور «خدمة العملاء»', at: deps.now() },
    { ticket_id: data.id, kind: 'message', actor: null, actor_name: AUTO_ACTOR.name, actor_role: AUTO_ACTOR.role, text: t.description.slice(0, 7000), at: deps.now() },
  ]);
  return Number(data.id);
}

// ---------------------------------------------------------------- the run log
async function runRow(deps: Deps, r: Json): Promise<boolean> {
  const { error } = await deps.db.from('cs_auto_runs').insert({ ...r, at: deps.now() });
  if (!error) return true;
  if (error.code === '23505') return false; // the same rule on the same entity already has a live row
  throw new Error('cs_auto_runs: ' + (error.code ?? 'insert'));
}
async function sentToday(deps: Deps, nowMs: number): Promise<Record<string, number>> {
  const c = cairoClock(nowMs); const [y, m, d] = c.day.split('-').map(Number); const start = new Date(Date.UTC(y, m - 1, d) - c.offset).toISOString();
  const out: Record<string, number> = { wa1: 0, wa2: 0, messenger: 0, instagram: 0 };
  for (const r of rows(await deps.db.from('cs_auto_runs').select('code').eq('result', 'sent').gte('at', start).limit(5000))) { const ch = String(r.code ?? '').split(':')[0]; if (ch in out || isWa(ch)) out[ch] = (out[ch] ?? 0) + 1; }
  // «الرد الآلي»'s engine (ar-run.ts — 2026-12-06-autoreply-live.md phase 3): each run sent `meta.n` lines on its channel
  for (const r of rows(await deps.db.from('ar_runs').select('channel, meta').in('result', ['sent', 'queued']).gte('at', start).limit(5000))) { const ch = String(r.channel ?? ''); if (ch in out || isWa(ch)) out[ch] = (out[ch] ?? 0) + Math.max(1, Number(r.meta?.n) || 1); }
  return out;
}
// a WhatsApp number's daily cap: the auto-reply settings' for wa1 / wa2, a number added later its own row's (0214)
const capOf = (settings: Settings, nums: Nums, channel: string) => (isWa(channel) ? numberCap(settings.daily, nums.get(channel) ?? channel) : 100_000);
export const autoCap = capOf; // «الرد الآلي»'s runner (ar-run.ts) on the same caps

// ---------------------------------------------------------------- the tick
export type TickResult = { result: string; at: string; since: string; live: boolean; events: number; sent: number; held: number; skipped: number; failed: number; tickets: number; assigned: number; tagged: number; due: number; silent: number; by: Record<string, number>; preview?: Json[] };
export async function tick(deps: Deps, opts: { dry?: boolean } = {}): Promise<TickResult> {
  const now = deps.now(); const nowMs = Date.parse(now);
  const { settings, delay } = await autoSettings(deps);
  // usage plan decision 21: the rules read once — the enabled ones fire, any with «no answer in 24 hours» may still open its ticket
  const all = rows(await deps.db.from('cs_auto_rules').select('*').limit(500));
  const rules = all.filter((r) => r.enabled === true);
  // … and with no rule enabled, none asking for the silence's ticket and the switch off nothing here can happen (no event fires, nothing
  // held is sent): the tick reads and writes nothing more (decision 22 — decision 21 still wrote its time every 5 minutes)
  const working = all.filter((r) => r.enabled === true || r.ticket_if_silent === true);
  if (!working.length && !settings.live) {
    const idle: TickResult = { result: opts.dry ? 'dry' : 'ok', at: now, since: now, live: settings.live, events: 0, sent: 0, held: 0, skipped: 0, failed: 0, tickets: 0, assigned: 0, tagged: 0, due: 0, silent: 0, by: {} };
    if (opts.dry) idle.preview = [];
    return idle;
  }
  const { data: last } = await deps.db.from('sync_state').select('value').eq('key', 'cs-auto').maybeSingle();
  const stored = isObj(last?.value) && typeof last.value.at === 'string' && Number.isFinite(Date.parse(last.value.at)) ? last.value.at : null;
  // back from an idle stretch: every rule that makes this tick work changed (a member enabled it — the guard stamps updated_at) after the
  // last tick that worked — the events start at the earliest of those changes, never at a tick hours or days before (decision 22)
  const woke = working.map((r) => Date.parse(String(r.updated_at ?? ''))).filter(Number.isFinite);
  const wokeAt = woke.length === working.length && woke.length ? Math.min(...woke) : NaN;
  const since = stored && Number.isFinite(wokeAt) && wokeAt > Date.parse(stored) ? new Date(wokeAt).toISOString()
    : stored ?? new Date(nowMs - 6 * HOUR).toISOString();
  const n: TickResult = { result: opts.dry ? 'dry' : 'ok', at: now, since, live: settings.live, events: 0, sent: 0, held: 0, skipped: 0, failed: 0, tickets: 0, assigned: 0, tagged: 0, due: 0, silent: 0, by: {} };
  const preview: Json[] = [];
  const has = (ev: string) => rules.some((r) => r.event === ev);
  const tplIds = [...new Set(rules.map((r) => r.template_id).filter(Boolean))];
  const templates = new Map<string, Json>(); for (const t of tplIds.length ? rows(await deps.db.from('cs_templates').select('*').in('id', tplIds)) : []) templates.set(String(t.id), t);
  const nums = await numbersOf(deps);
  const links: Links = settings.live && !opts.dry ? await linksOf(deps, nums) : { wa: {}, page: null, nums };
  // the events
  const events: Ev[] = []; const today = cairoClock(nowMs).day;
  const ORDER_COLS = 'id, number, customer_name, customer_phone, status, confirm, confirm_at, payment_method, payment_title, total, placed_at, updated_at, deleted_at';
  if (has('status') || has('cart')) {
    const byId = new Map<string, Json>();
    const add = (list: Json[]) => { for (const o of list) byId.set(String(o.id), o); };
    if (has('status')) add(rows(await deps.db.from('orders').select(ORDER_COLS).gte('updated_at', since).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(LIMIT)));
    if (rules.some((r) => r.event === 'status' && VIRTUAL_STATUS.includes(statusTo(r.event_to)))) add(rows(await deps.db.from('orders').select(ORDER_COLS).eq('status', 'جاري التنفيذ').is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(LIMIT)));
    if (has('status')) { const list = [...byId.values()]; const leads = await orderLeads(deps, list.filter((o) => !delay.stop.includes(String(o.status ?? ''))).map((o) => String(o.id)), delay); events.push(...orderEvents(list, { sinceIso: since, today, rules: delay, leads } as any)); }
    if (has('cart')) {
      const recent = rows(await deps.db.from('orders').select(ORDER_COLS).gte('placed_at', new Date(nowMs - 7 * DAY).toISOString()).is('deleted_at', null).limit(LIMIT));
      events.push(...cartEvents(recent, { nowMs, afterMin: settings.cart.afterMin } as any));
      // phase 12 T7: the visitor's cart from the site's snippet (cs_carts, the last 48 hours the sync keeps) — a phone is needed to reach them
      const carts = rows(await deps.db.from('cs_carts').select('cart_id, phone, name, total, items, status, unsubscribed, url, site_updated_at').eq('status', 'normal').eq('unsubscribed', false).neq('phone', '').gte('site_updated_at', new Date(nowMs - 2 * DAY).toISOString()).limit(LIMIT));
      events.push(...guestCartEvents(carts, recent, { nowMs, afterMin: settings.cart.afterMin } as any));
    }
  }
  if (has('sub')) {
    // phase 9: a sub-order of an imported old order (its parent placed before LIVE_FROM) sends the maker nothing
    const subs = rows(await deps.db.from('sub_orders').select('id, order_id, vendor_id, woo_order_id, woo_status, total, updated_at').gte('updated_at', since).limit(LIMIT));
    const oids = [...new Set(subs.map((x) => x.order_id).filter((x) => x != null))]; const old = new Set<string>();
    for (let i = 0; i < oids.length; i += 200) for (const o of rows(await deps.db.from('orders').select('id, placed_at').in('id', oids.slice(i, i + 200)))) if (isLegacy(o.placed_at)) old.add(String(o.id));
    events.push(...subEvents(subs.filter((x) => !old.has(String(x.order_id))), since));
  }
  if (has('transfer')) events.push(...transferEvents(rows(await deps.db.from('dokan_withdrawals').select('id, vendor_id, amount, status, synced_at').eq('status', 'approved').gte('synced_at', since).limit(LIMIT)), since));
  // the pairs (rule × entity) without a live run row
  const pairs: { rule: Json; ev: Ev; entity: string }[] = [];
  for (const ev of events) for (const rule of rules) if (rule.event === ev.type) pairs.push({ rule, ev, entity: entityFor(rule, ev) });
  const entities = [...new Set(pairs.map((p) => p.entity))]; const live = new Set<string>();
  for (let i = 0; i < entities.length; i += 200) for (const r of rows(await deps.db.from('cs_auto_runs').select('rule_id, entity, result').in('entity', entities.slice(i, i + 200)).limit(5000))) if (r.result !== 'failed') live.add(r.rule_id + '|' + r.entity);
  let todo = pairs.filter((p) => !live.has(p.rule.id + '|' + p.entity));
  // a guest cart (phase 12 T7): the number is unverified input from the site's checkout form, so one cart message a number in
  // CART_REPEAT_DAYS whatever the cart ids — a number that got one (any cart rule) is skipped with code «recent»
  const guest = todo.filter((p) => isObj(p.ev.cart));
  if (guest.length) {
    const phones = [...new Set(guest.map((p) => String(p.ev.phone)))];
    const recentCust = new Set<string>();
    const custByPhone = await customersByPhone(deps, phones);
    const ids = [...new Set([...custByPhone.values()].map((c) => String(c.id)))];
    for (let i = 0; i < ids.length; i += 200) for (const r of rows(await deps.db.from('cs_auto_runs').select('customer_id, entity').in('customer_id', ids.slice(i, i + 200)).in('result', ['sent', 'held']).gte('at', new Date(nowMs - CART_REPEAT_DAYS * DAY).toISOString()).limit(5000))) if (String(r.entity).startsWith('cart:c')) recentCust.add(String(r.customer_id));
    const drop = new Set(guest.filter((p) => { const c = custByPhone.get(String(p.ev.phone)); return c && recentCust.has(String(c.id)); }));
    if (drop.size) {
      if (!opts.dry) for (const p of drop) { const c = custByPhone.get(String(p.ev.phone)); await runRow(deps, { rule_id: p.rule.id, entity: p.entity, customer_id: c ? c.id : null, conversation_id: null, result: 'skipped', code: 'recent' }); n.skipped++; }
      todo = todo.filter((p) => !drop.has(p));
    }
  }
  // the context: customers, lines, open tickets, makers
  const orderIds = [...new Set(todo.map((p) => p.ev.order?.id).filter((x) => x != null))];
  const customers = await customersByPhone(deps, todo.map((p) => p.ev.order?.customer_phone ?? p.ev.phone).filter(Boolean));
  const items = new Map<string, Json[]>(); for (let i = 0; i < orderIds.length; i += 200) for (const it of rows(await deps.db.from('order_items').select('id, order_id, vendor_id, name, qty, status, expected_at, waybill').in('order_id', orderIds.slice(i, i + 200)).eq('removed', false).limit(10_000))) { const k = String(it.order_id); items.set(k, [...(items.get(k) ?? []), it]); }
  const openTickets = new Set<string>(); for (let i = 0; i < orderIds.length; i += 200) for (const t of rows(await deps.db.from('tickets').select('order_id').in('order_id', orderIds.slice(i, i + 200)).in('status', ['open', 'in_progress', 'waiting']).limit(5000))) openTickets.add(String(t.order_id));
  const vendorIds = [...new Set([...todo.map((p) => p.ev.vendorId), ...[...items.values()].flat().map((it) => it.vendor_id)].filter(Boolean).map(String))];
  const vendors = new Map<string, Json>(); for (let i = 0; i < vendorIds.length; i += 200) for (const v of rows(await deps.db.from('vendors').select('id, name, phone, lead_days').in('id', vendorIds.slice(i, i + 200)))) vendors.set(String(v.id), v);
  const members = new Map<string, string>(); // role → a member of it (the first active) for «assign»
  for (const m of rows(await deps.db.from('profiles').select('id, role_id').eq('status', 'active').limit(500))) if (m.role_id && !members.has(String(m.role_id))) members.set(String(m.role_id), String(m.id));
  const today$ = await sentToday(deps, nowMs); let sendsLeft = MAX_SENDS_PER_TICK; let ruleRuns: Record<string, number> = {};
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (const { rule, ev, entity } of todo) {
    const o = isObj(ev.order) ? ev.order : null; const lines = o ? items.get(String(o.id)) ?? [] : [];
    const vendor = ev.vendorId ? vendors.get(String(ev.vendorId)) ?? null : lines[0]?.vendor_id ? vendors.get(String(lines[0].vendor_id)) ?? null : null;
    const g = isObj(ev.cart) ? ev.cart : null; const evPhone = o ? digits(o.customer_phone) || null : g ? (ev.phone as string) ?? null : null;
    const customer = evPhone ? customers.get(evPhone) ?? null : null;
    const template = rule.template_id ? templates.get(String(rule.template_id)) ?? null : null;
    const want = ev.type === 'sub' || ev.type === 'transfer' ? null : channelOfTemplate(template); // the orders' number: its own templates
    const target = ev.type === 'sub' || ev.type === 'transfer' ? (vendor ? await vendorTarget(deps, nums, vendor, false) : null) : want ? await channelTarget(deps, nums, want, customer, evPhone, false) : await customerTarget(deps, nums, customer, evPhone, false);
    const condCtx: Json = { 'القناة': target ? channelLabel(target.channel) : want ? channelLabel(want) : 'واتساب 1', 'الدفع': o ? payLabel(o) : '', 'الحالة': ev.to ?? '', 'الإجمالي': o ? Number(o.total) || 0 : g ? Number(g.total) || 0 : 0,
      'عمر_الأوردر': ev.age ?? 0, 'المبتكر': vendor?.name ?? '', consents: customer ? [...(customer.auto_consent !== false ? ['auto'] : []), ...(customer.consent !== false ? ['marketing'] : [])] : ['auto', 'marketing'], has: o && openTickets.has(String(o.id)) ? ['طلب مفتوح', 'تذكرة مفتوحة'] : [] /* «طلب مفتوح» (comments decision 13); a rule saved with «تذكرة مفتوحة» still matches */ };
    if (!ruleFires(rule, ev, condCtx)) continue;
    n.events++; n.by[ev.type] = (n.by[ev.type] || 0) + 1;
    const expected = lines.map((it) => it.expected_at).filter(Boolean).sort()[0] ?? null;
    const shipDate = o ? arDay(shipDateOf({ notified: expected, confirmAt: o.confirm_at, placedAt: o.placed_at, leadDays: vendor?.lead_days })) : '';
    const siteUrl = (deps.env.WOO_URL ?? '').replace(/\/$/, '');
    const vars = varsFor(ev, { customerName: customer?.name ?? o?.customer_name ?? g?.name, trackingUrl: trackingOf(lines), shipDate, vendorName: vendor?.name ?? '', productName: lines[0]?.name ?? '', deliveryDate: shipDate,
      orderNumbers: o?.number ? String(o.number) : '', cartUrl: g && g.url ? String(g.url) : siteUrl ? siteUrl + '/checkout/' : '', products: productsText(lines) });
    const home = ev.type === 'sub' || ev.type === 'transfer' ? numberFor([...nums.values()], 'vendors', { use: 'auto' }) ?? 'wa2' : want ?? numberFor([...nums.values()], 'customers', { use: 'auto' }) ?? 'wa1';
    const chan = target?.channel ?? ((ev.type === 'sub' || ev.type === 'transfer' ? vendor?.phone : customer?.phone || evPhone) ? home : null);
    const ctx = { channel: chan, kind: kindOf(nums, chan), aud: chan ? audOf(nums, chan) : undefined, lastInAt: target?.lastInAt ?? null, customer: custCtx(customer), vars, sentToday: today$[chan ?? home] ?? 0, cap: capOf(settings, nums, chan ?? home) };
    let d: any = decide({ rule, template, ev, ctx, settings, nowMs });
    if (d.result === 'sent' && sendsLeft <= 0 && !onBridge(nums, chan)) d = { ...d, result: 'held', code: 'pace', dueAt: now }; // the bridge paces its own
    const base: Json = { rule_id: rule.id, entity, customer_id: customer?.id ?? null, conversation_id: target?.convId ?? null };
    if (opts.dry) { preview.push({ rule: rule.name, entity, result: d.result, code: d.code ?? null }); (n as any)[d.result === 'ticket' ? 'tickets' : d.result] = ((n as any)[d.result === 'ticket' ? 'tickets' : d.result] || 0) + 1; continue; }
    if (d.result === 'skipped') { await runRow(deps, { ...base, result: 'skipped', code: d.code }); n.skipped++; continue; }
    if (d.result === 'ticket') {
      if (!(await runRow(deps, { ...base, result: 'ticket', code: null }))) continue;
      await openTicket(deps, { title: ('قاعدة «' + rule.name + '» — ' + (o ? 'أوردر ' + o.number : entity)).slice(0, 80), description: 'الرد الآلي فتح الطلب ده من قاعدة «' + rule.name + '»' + (ev.to ? ' لما الأوردر بقى «' + ev.to + '»' : '') + '.', orderNumber: o?.number, orderId: o?.id ?? null, customerName: customer?.name ?? o?.customer_name, customerId: customer?.id ?? null, convId: target?.convId ?? null });
      n.tickets++; ruleRuns[rule.id] = (ruleRuns[rule.id] || 0) + 1; continue;
    }
    if (d.result === 'assigned' || d.result === 'tagged') {
      if (!target) { await runRow(deps, { ...base, result: 'skipped', code: 'no_conversation' }); n.skipped++; continue; }
      if (!(await runRow(deps, { ...base, result: d.result, code: null }))) continue;
      if (d.result === 'assigned') { const uid = members.get(String(rule.role_id)); if (uid) await deps.db.from('cs_conversations').update({ assignee: uid, updated_at: now }).eq('id', target.convId); n.assigned++; }
      else { const { data: c } = await deps.db.from('cs_conversations').select('tags').eq('id', target.convId).maybeSingle(); const tags = isObj(c) && Array.isArray(c.tags) ? c.tags : []; if (!tags.includes(rule.tag)) await deps.db.from('cs_conversations').update({ tags: [...tags, rule.tag].slice(0, 20), updated_at: now }).eq('id', target.convId); n.tagged++; }
      ruleRuns[rule.id] = (ruleRuns[rule.id] || 0) + 1; continue;
    }
    // a send (now or held): the conversation is made when the customer / maker has a number and none exists yet
    const t = target ?? (ev.type === 'sub' || ev.type === 'transfer' ? (vendor ? await vendorTarget(deps, nums, vendor, true) : null) : want ? await channelTarget(deps, nums, want, customer, evPhone, true) : await customerTarget(deps, nums, customer, evPhone, true));
    if (!t) { await runRow(deps, { ...base, result: 'skipped', code: 'no_channel' }); n.skipped++; continue; }
    const plan = { text: d.text as string, mode: d.mode as string, params: (d as any).params ?? [], template, ruleId: String(rule.id), dueAt: d.result === 'held' ? d.dueAt : null };
    const r = await sendAuto(deps, links, t, plan, settings);
    const code = d.result === 'held' ? d.code : r.status === 'failed' ? r.code ?? 'failed' : t.channel + ':' + plan.mode;
    const result = d.result === 'held' ? 'held' : r.status === 'failed' ? 'failed' : 'sent';
    if (!(await runRow(deps, { ...base, conversation_id: t.convId, message_id: r.messageId, result, code, due_at: d.result === 'held' ? d.dueAt : null }))) continue;
    (n as any)[result]++; ruleRuns[rule.id] = (ruleRuns[rule.id] || 0) + 1;
    if (result === 'sent') { today$[t.channel] = (today$[t.channel] ?? 0) + 1; if (!onBridge(nums, t.channel)) { sendsLeft--; await sleep(paceGap(settings, (deps.rand ?? Math.random)())); } }
  }
  if (!opts.dry) {
    n.due = await sendDue(deps, settings, links, nowMs, today$, sendsLeft, sleep);
    n.silent = await silentTickets(deps, nowMs, all);
    for (const [id, k] of Object.entries(ruleRuns)) { const r = rules.find((x) => String(x.id) === id); if (r) await deps.db.from('cs_auto_rules').update({ runs: (Number(r.runs) || 0) + k, last_run_at: now }).eq('id', id); }
    ruleRuns = {};
    const { result: _r, preview: _p, ...value } = { ...n } as any;
    await deps.db.from('sync_state').upsert({ key: 'cs-auto', value, updated_at: now }, { onConflict: 'key' });
  } else n.preview = preview.slice(0, 50);
  return n;
}
// the held rows whose time came: live still on, the hours open, the cap not reached → the channel call (the message row waits with meta.due_at)
async function sendDue(deps: Deps, settings: Settings, links: Links, nowMs: number, today$: Record<string, number>, sendsLeft: number, sleep: (ms: number) => Promise<void>): Promise<number> {
  if (!settings.live) return 0;
  const due = rows(await deps.db.from('cs_auto_runs').select('id, rule_id, entity, conversation_id, message_id, code').eq('result', 'held').lte('due_at', deps.now()).order('due_at').limit(20));
  let done = 0;
  for (const r of due) {
    if (!r.message_id || !r.conversation_id) { await deps.db.from('cs_auto_runs').update({ result: 'skipped', code: 'lost' }).eq('id', r.id); continue; }
    const { data: m } = await deps.db.from('cs_messages').select('id, text, meta').eq('id', r.message_id).maybeSingle();
    const { data: c } = await deps.db.from('cs_conversations').select('id, channel, external_id, customer_id, vendor_id, last_in_at').eq('id', r.conversation_id).maybeSingle();
    if (!isObj(m) || !isObj(c)) { await deps.db.from('cs_auto_runs').update({ result: 'skipped', code: 'lost' }).eq('id', r.id); continue; }
    const channel = String(c.channel); const cap = capOf(settings, links.nums, channel);
    if (!inHours(settings, nowMs) && r.code !== 'delay') continue; // still outside the hours: wait
    if ((today$[channel] ?? 0) >= cap) { await deps.db.from('cs_auto_runs').update({ due_at: new Date(nowMs + DAY).toISOString(), code: 'cap' }).eq('id', r.id); continue; }
    if (sendsLeft <= 0 && !onBridge(links.nums, channel)) break;
    const meta = isObj(m.meta) ? m.meta : {}; const tplId = typeof meta.rule_id === 'string' ? meta.rule_id : null;
    let template: Json | null = null; if (meta.tpl) { const { data: rule } = await deps.db.from('cs_auto_rules').select('template_id').eq('id', tplId).maybeSingle(); if (isObj(rule) && rule.template_id) { const { data: t } = await deps.db.from('cs_templates').select('*').eq('id', rule.template_id).maybeSingle(); template = isObj(t) ? t : null; } }
    let phone: string | null = c.external_id && /^\d{6,15}$/.test(String(c.external_id)) ? String(c.external_id) : null;
    if (!phone && c.customer_id) { const { data: cu } = await deps.db.from('cs_customers').select('phone').eq('id', c.customer_id).maybeSingle(); phone = isObj(cu) && cu.phone ? String(cu.phone) : null; }
    if (!phone && c.vendor_id) { const { data: v } = await deps.db.from('vendors').select('phone').eq('id', c.vendor_id).maybeSingle(); phone = isObj(v) && v.phone ? digits(v.phone) : null; }
    const mode = sendMode({ channel, kind: kindOf(links.nums, channel), lastInAt: c.last_in_at ?? null, template, nowMs });
    if (!mode) { await deps.db.from('cs_auto_runs').update({ result: 'skipped', code: 'window' }).eq('id', r.id); await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...meta, error: 'window' } }).eq('id', m.id); continue; }
    await reopen(deps, String(c.id)); // closed since it was held: open again before the row is the bridge's to take
    await deps.db.from('cs_messages').update({ delivery: 'queued', meta: { ...meta, mode, due_at: null, queued_at: deps.now() } }).eq('id', m.id); // the bridge's 12-hour age counts from here
    const t: Target = { channel, convId: String(c.id), externalId: c.external_id ? String(c.external_id) : null, phone, customerId: c.customer_id ? String(c.customer_id) : null, lastInAt: c.last_in_at ?? null };
    const out = await deliver(deps, links, t, String(m.id), { text: String(m.text), mode, params: Array.isArray(meta.params) ? meta.params : [], template }, settings);
    await deps.db.from('cs_auto_runs').update({ result: out.status === 'failed' ? 'failed' : 'sent', code: out.status === 'failed' ? out.code ?? 'failed' : channel + ':' + mode, due_at: null }).eq('id', r.id);
    if (out.status !== 'failed') { done++; today$[channel] = (today$[channel] ?? 0) + 1; if (!onBridge(links.nums, channel)) { sendsLeft--; await sleep(paceGap(settings, (deps.rand ?? Math.random)())); } }
  }
  return done;
}
// «no answer in 24 hours → a ticket» (decision 7)
async function silentTickets(deps: Deps, nowMs: number, all: Json[]): Promise<number> {
  const rules = all.filter((r) => r.ticket_if_silent === true).slice(0, 200); // the tick's own read of the rules (decision 21)
  if (!rules.length) return 0;
  const byId: Record<string, Json> = Object.fromEntries(rules.map((r) => [String(r.id), r]));
  const runs = rows(await deps.db.from('cs_auto_runs').select('id, rule_id, entity, customer_id, conversation_id, result, at').in('rule_id', rules.map((r) => r.id)).eq('result', 'sent').gte('at', new Date(nowMs - 3 * DAY).toISOString()).lte('at', new Date(nowMs - DAY).toISOString()).limit(500));
  const convIds = [...new Set(runs.map((r) => r.conversation_id).filter(Boolean))];
  const convs: Record<string, Json> = {}; for (let i = 0; i < convIds.length; i += 200) for (const c of rows(await deps.db.from('cs_conversations').select('id, last_in_at, customer_id').in('id', convIds.slice(i, i + 200)))) convs[String(c.id)] = c;
  let made = 0;
  for (const f of silentFollowups(runs, byId, convs, nowMs)) {
    if (!(await runRow(deps, { rule_id: f.rule.id, entity: f.entity, customer_id: f.run.customer_id ?? null, conversation_id: f.run.conversation_id, result: 'ticket', code: 'silent' }))) continue;
    const order = /^order:(\d+)/.exec(String(f.run.entity))?.[1] ?? null;
    let customerName: string | null = null; if (f.run.customer_id) { const { data: cu } = await deps.db.from('cs_customers').select('name').eq('id', f.run.customer_id).maybeSingle(); customerName = isObj(cu) ? String(cu.name) : null; }
    await openTicket(deps, { title: ('مردّش في 24 ساعة — ' + (order ? 'أوردر ' + order : 'محادثة')).slice(0, 80), description: 'الرد الآلي بعت رسالة قاعدة «' + f.rule.name + '» من 24 ساعة ومفيش رد من العميل.', orderId: order ? Number(order) : null, customerName, customerId: f.run.customer_id ?? null, convId: f.run.conversation_id });
    made++;
  }
  return made;
}

// ---------------------------------------------------------------- the inbound hooks (cs-channel / cs-whatsapp call this after an `in` row)
export type Inbound = { conversationId: string; customerId: string | null; channel: string; fresh: boolean };
// a first message on a new conversation → the «first» rules; a message outside the hours → the «afterhours» rules (once a night a conversation)
export async function onInbound(deps: Deps, ev: Inbound): Promise<{ sent: number; skipped: number }> {
  const out = { sent: 0, skipped: 0 };
  const nums = await numbersOf(deps);
  // the page's DMs and a customers' WhatsApp number (not the orders' number, not a makers' one — 0214: by the number's own role)
  if (isWa(ev.channel) ? audOf(nums, ev.channel) !== 'customers' || !doesUse(nums.get(ev.channel), 'auto') : !PAGES.includes(ev.channel)) return out;
  const { settings } = await autoSettings(deps); if (!settings.live) return out;
  const now = deps.now(); const nowMs = Date.parse(now); const outside = !inHours(settings, nowMs);
  const rules = rows(await deps.db.from('cs_auto_rules').select('*').eq('enabled', true).in('event', ['first', 'afterhours']).limit(100))
    .filter((r) => (r.event === 'first' && ev.fresh) || (r.event === 'afterhours' && outside));
  if (!rules.length) return out;
  const links = await linksOf(deps, nums);
  const { data: conv } = await deps.db.from('cs_conversations').select('id, channel, external_id, customer_id, last_in_at').eq('id', ev.conversationId).maybeSingle();
  if (!isObj(conv)) return out;
  const customer = conv.customer_id ? (await deps.db.from('cs_customers').select('id, phone, name, consent, auto_consent, blocked_at, merged_into').eq('id', conv.customer_id).maybeSingle()).data : null;
  const phone = conv.external_id && /^\d{6,15}$/.test(String(conv.external_id)) ? String(conv.external_id) : isObj(customer) && customer.phone ? String(customer.phone) : null;
  const t: Target = { channel: String(conv.channel), convId: String(conv.id), externalId: conv.external_id ? String(conv.external_id) : null, phone, customerId: conv.customer_id ? String(conv.customer_id) : null, lastInAt: conv.last_in_at ?? now };
  const today$ = await sentToday(deps, nowMs); const replySettings = { ...settings, hours: { from: 0, to: 24 } }; // a reply goes now, whatever the hours
  for (const rule of rules) {
    const entity = rule.event === 'first' ? firstEntity(conv.id) : afterHoursEntity(conv.id, cairoClock(nowMs).day);
    const template = rule.template_id ? (await deps.db.from('cs_templates').select('*').eq('id', rule.template_id).maybeSingle()).data ?? null : rule.event === 'afterhours' ? { id: null, name: 'خارج المواعيد', lib: 'customers', active: true, body: settings.afterHoursText, wa_template: null, wa_vars: [] } : null;
    const vars = varsFor({ type: rule.event }, { customerName: isObj(customer) ? customer.name : null });
    const d: any = decide({ rule: { ...rule, delay_min: 0 }, template, ev: { type: rule.event, entity }, ctx: { channel: t.channel, kind: kindOf(nums, t.channel), aud: audOf(nums, t.channel), lastInAt: t.lastInAt, customer: custCtx(isObj(customer) ? customer : null), vars, sentToday: today$[t.channel] ?? 0, cap: capOf(settings, nums, t.channel) }, settings: replySettings, nowMs });
    const base = { rule_id: rule.id, entity, customer_id: t.customerId, conversation_id: t.convId };
    if (d.result !== 'sent') { if (await runRow(deps, { ...base, result: d.result === 'held' ? 'skipped' : d.result, code: d.code ?? null })) out.skipped++; continue; }
    const { data: had } = await deps.db.from('cs_auto_runs').select('id').eq('rule_id', rule.id).eq('entity', entity).neq('result', 'failed').limit(1);
    if (Array.isArray(had) && had.length) continue;
    const r = await sendAuto(deps, links, t, { text: d.text as string, mode: d.mode as string, params: (d as any).params ?? [], template, ruleId: String(rule.id) }, settings);
    if (await runRow(deps, { ...base, message_id: r.messageId, result: r.status === 'failed' ? 'failed' : 'sent', code: r.status === 'failed' ? r.code ?? 'failed' : t.channel + ':' + d.mode })) { if (r.status !== 'failed') { out.sent++; today$[t.channel] = (today$[t.channel] ?? 0) + 1; } }
    await deps.db.from('cs_auto_rules').update({ runs: (Number(rule.runs) || 0) + 1, last_run_at: now }).eq('id', rule.id);
  }
  return out;
}
// the inbound hook never breaks a webhook: errors become a code on the console only
export async function inboundSafe(deps: Deps, ev: Inbound): Promise<void> {
  try { await onInbound(deps, ev); } catch (e) { console.error('cs-auto inbound: ' + quiet(e)); }
}
export const STATUS_LIST = STATUS_CODES; export const CART = CART_STATUSES;
