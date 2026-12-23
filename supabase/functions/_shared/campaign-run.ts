// deno-lint-ignore-file no-explicit-any
// The campaigns' sending — what the two senders share (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md decisions 5–7,
// 10, 11): cs-wa for the numbers by QR (the bridge asks for one message at a time) and cs-whatsapp for the ones on Meta (the cron's tick).
//   · the safety settings (settings «campaign_safety», the admin's) through campaign-safety.js — always inside its limits;
//   · the number: a customers' one the admin gave the campaigns (cs_channels.campaigns) — before 0285 the column is not there and nothing
//     is sent;
//   · the last look before each message (cs_campaign_gate) and the recipient it held back;
//   · a campaign's figures over every row of it (cs_campaign_counts), and its next status: stopped with why, finished, or as it was.
// The database's functions are service_role's. A sender of another channel goes through these before it sends anything.
import './campaign-safety.js';
import { cairoDayStart } from './cs-wa.js';

type Db = any;
type Json = Record<string, any>;
export type Safety = { on: boolean; gapMin: number; gapMax: number; batch: number; batchRest: number; rest50: number; rest100: number; perHour: number; perDay: number; errorWait: number; from: string; to: string; complaint: boolean; againDays: number; stopPct: number };
type Rules = { clean: (v: unknown) => Safety; hours: (nowMs: number, s: unknown) => { open: boolean; waitMs: number }; tomorrow: (nowMs: number, s: unknown) => number; pace: (facts: unknown, s: unknown, nowMs: number) => { ok: boolean; why?: string; waitMs?: number }; stopWhy: (run: unknown, s: unknown) => string | null };
export const rules = (globalThis as any).IBCampSafety as Rules;
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const failed = (where: string, e: { code?: string } | null) => new Error(where + ': ' + (e?.code ?? 'error'));
export const RUNNING = 'شغالة'; export const SCHEDULED = 'مجدولة'; export const PAUSED = 'متوقفة'; export const DONE = 'خلصت';
/** a message was handed over and nobody said how it ended: it may have gone, so it is never sent again */
export const UNCERTAIN = 'uncertain';

export async function safetyOf(db: Db): Promise<Safety> {
  const { data } = await db.from('settings').select('data').eq('section', 'campaign_safety').maybeSingle();
  return rules.clean(isObj(data) ? data.data : null);
}
/** does this number carry the campaigns now? (a customers' WhatsApp number with the job; an error — before 0285 — is no) */
export async function carries(db: Db, channel: string): Promise<boolean> {
  const { data, error } = await db.from('cs_channels').select('id, audience, campaigns').eq('id', channel).maybeSingle();
  return !error && isObj(data) && data.campaigns === true && (data.audience ?? 'customers') === 'customers';
}
/** what went out on the number for all its campaigns (rules.pace reads it) */
export async function factsOf(db: Db, channel: string, now: string): Promise<Json> {
  const { data, error } = await db.rpc('cs_campaign_pace', { p_channel: channel, p_day: cairoDayStart(now), p_now: now });
  if (error || !isObj(data)) throw failed('cs_campaign_pace', error);
  return data;
}
/** null: the message goes; else why this customer does not get it (a look that failed sends nothing) */
export async function gate(db: Db, recipient: number, s: Safety): Promise<string | null> {
  const { data, error } = await db.rpc('cs_campaign_gate', { p_recipient: recipient, p_complaint: s.complaint, p_again_days: s.againDays });
  if (error) throw failed('cs_campaign_gate', error);
  return typeof data === 'string' && data ? data : null;
}
/** the recipient that does not get it: «opted_out» said no himself; anything else is «skipped» with its reason */
export async function holdBack(db: Db, recipient: number, why: string, now: string) {
  await db.from('cs_campaign_recipients').update(why === 'opted_out' ? { status: 'opted_out', error: null, at: now, claimed_at: null } : { status: 'skipped', error: why, at: now, claimed_at: null }).eq('id', recipient).eq('status', 'queued');
}
/** handed over longer ago than the claim holds, with no word since: not sent again (it was, two minutes later — the same person twice) */
export async function lostClaim(db: Db, row: Json) {
  await db.from('cs_campaign_recipients').update({ status: 'failed', error: UNCERTAIN, at: row.claimed_at }).eq('id', row.id).eq('status', 'queued').eq('claimed_at', row.claimed_at);
}
/** the campaign's figures from the database, and where they leave it while it runs: stopped by the rules (why on its figures), or finished */
export async function figures(db: Db, campaign: string, s: Safety): Promise<{ stats: Json; status: string; stopped: string | null }> {
  const { data: c, error } = await db.rpc('cs_campaign_counts', { p_campaign: campaign });
  if (error || !isObj(c)) throw failed('cs_campaign_counts', error);
  const by: Json = isObj(c.by) ? c.by : {}; const n = (k: string) => Number(by[k]) || 0;
  const read = n('read') + n('replied') + n('ordered'); const delivered = n('delivered') + read;
  const stats: Json = { sent: n('sent') + delivered, delivered, read, replies: n('replied'), failed: n('failed'), opted_out: n('opted_out'), skipped: n('skipped'), stops: Number(c.stops) || 0, queued: n('queued') };
  const runs = c.status === RUNNING; const why = runs ? rules.stopWhy(c.run, s) : null;
  if (why || c.stopped) stats.stopped = why ?? c.stopped;
  const next = why ? PAUSED : runs && !stats.queued ? DONE : null;
  let moved = false;
  if (next) { const { data: got } = await db.from('cs_campaigns').update({ stats, status: next }).eq('id', campaign).eq('status', RUNNING).select('id'); moved = Array.isArray(got) && got.length > 0; }
  if (!moved) await db.from('cs_campaigns').update({ stats }).eq('id', campaign);
  return { stats, status: moved ? next! : String(c.status), stopped: moved ? why : null };
}
/** a campaign that cannot go on for a reason of its own (the number unlinked, its template gone): stopped, with the reason */
export async function stopFor(db: Db, campaign: string, why: string, s: Safety) {
  const { stats } = await figures(db, campaign, s);
  await db.from('cs_campaigns').update({ status: PAUSED, stats: { ...stats, stopped: why } }).eq('id', campaign).eq('status', RUNNING);
}
/** a customer's message within three days of a campaign's one is its reply — the recipients it answers, the latest first */
export const REPLY_DAYS = 3;
export async function answered(db: Db, customer: string, now: string): Promise<Json[]> {
  const since = new Date(Date.parse(now) - REPLY_DAYS * 864e5).toISOString();
  const { data } = await db.from('cs_campaign_recipients').select('id, campaign_id, wa_id, at').eq('customer_id', customer).in('status', ['sent', 'delivered', 'read']).gte('at', since).order('at', { ascending: false }).limit(20);
  return Array.isArray(data) ? data : [];
}
/** «إيقاف»: no more campaigns for this customer, from any number — what still waits for him too — and his thread says so */
export async function optOut(db: Db, customer: string, conv: string, now: string) {
  await db.from('cs_customers').update({ consent: false }).eq('id', customer);
  await db.from('cs_campaign_recipients').update({ status: 'opted_out', at: now }).eq('customer_id', customer).eq('status', 'queued');
  await db.from('cs_messages').insert({ conversation_id: conv, kind: 'event', text: 'العميل طلب إيقاف رسايل العروض — اتشال من الحملات', author: null, delivery: null, meta: { opt_out: true }, created_at: now });
}
/** … marked with what he wrote («إيقاف» counts against the campaign — the automatic stop reads it), and the figures follow */
export async function markAnswered(db: Db, rows: Json[], text: string, stop: boolean) {
  if (!rows.length) return;
  await db.from('cs_campaign_recipients').update({ status: 'replied', reply: text.slice(0, 500), error: stop ? 'stop' : null }).in('id', rows.map((r) => r.id)).in('status', ['sent', 'delivered', 'read']);
  const s = await safetyOf(db);
  for (const id of new Set(rows.map((r) => String(r.campaign_id)))) await figures(db, id, s);
}
