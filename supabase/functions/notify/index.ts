// notify: the notifications engine (phase 11, decision 16 of docs/superpowers/plans/2026-11-07-phase-11-settings.md). Deployed with
// verify_jwt false; it authenticates each request itself.
//   POST { action: 'tick' } with X-Sync-Secret (the sync secret of 0008; cron notify-tick every 15 minutes, 0056) and no Authorization:
//     the live tables → the engine's items (the orders late / pending / unconfirmed / waiting, the makers late / at risk / their daily
//     and weekly reports / a contract ending, the payroll before its pay day, the makers' statements on their days, the subscriptions
//     ending / ended, the urgent and high tickets and the late follow-ups, the conversations waiting for us / late, a channel in
//     error, the team's requests / overtime / meetings, the stock (a consolidation / a photo lot / a return waiting), the waybills
//     needed / late / the daily summary, the company papers ending) → _shared/notify.js plan() with the settings row «notif», the
//     roles, the active members and alert_state → `alerts` rows (one per source × entity × role or member, in the bell at once),
//     alert_state upserts, the external sends (e-mail by Resend with the Vault key app_resend, WhatsApp from a team's number — 0215:
//     queued for the bridge on QR, on Meta free text in the 24-hour window else the approved template named in the settings) and the
//     digests. Each external send is counted — never a text, a number or an address.
//   POST { action: 'tick', fast: 'orders' | 'approvals' | 'makers' } with X-Sync-Secret (the database's own poke — 0276 / 0280, the triggers on `orders`
//     and `ar_approvals`, and `order_events` for the maker's sub-orders — at most one poke of each kind every 20 seconds, 60 for the
//     maker's): the same engine, on that event's «لحظي» rules alone — the order's customer gets his message the moment the order
//     comes in, the maker his the moment his product is confirmed, and the approval's alert the moment the request waits, instead
//     of at the next quarter of an hour. Nothing else of the round runs here (no reports, snapshots, clean-up or backup), and a poke that
//     finds a round in flight simply leaves: the round reads the same things since its own last run.
//     In the quiet hours a run (a poke's or a round's) sends one thing alone — «أوردر جديد» to the customer who has just ordered
//     (Safwat 26 Dec); every message that waits for their end keeps waiting.
//   POST { action } with a member's Authorization: Bearer <jwt>:
//     status  (the admin) → the last tick (sync_state «notify»), the channels' readiness (Resend key / WhatsApp link / template).
//     tick    (the admin, by hand) → the same as the cron; { dry: true } → the plan without any write or send (a preview).
//     rules   (the admin) → the assistants' own rules as they stand this moment: every assistant's rules in force, the number each
//             counts now and whether it holds (the settings card under «المساعدين») — read only, nothing written.
//     backup_start (the admin; or the scheduler's secret) → asks GitHub to start the backup's run now, whatever the hour — its word back.
//   The tick also runs the assistants' own rules (the owner 22 Nov — 0150, _shared/agent-rules.js on the numbers of
//   _shared/agent-facts.js): a rule that holds is a note of its assistant in the bell (ref «rule:<assistant>:<rule>»), a rule that
//   stopped holding takes its note, and the numbers are kept in ai_agent_state for the assistants' chats (ai_agent_facts()).
//   The same tick, once every 48 hours, runs the automatic clean-up (the owner 18 Nov — 0132, _shared/cleanup.js): the old logs, the
//   expired links, the read alerts, the deleted chats and the old files go; sync_state «cleanup» keeps the last run's counts.
//   And in Cairo's night hours the tick asks GitHub to start the database's backup (usage plan decision 16 — 15 Dec 2026,
//   _shared/backup-start.js): GitHub's own schedule never started it in the private backups repository, so the request goes from
//   here with the key of «الربط بالمنصات › GitHub», only while that night's backup is not made; sync_state «backup_start» keeps
//   what each try came to, as a word.
// Nothing here logs a token, a phone number, an e-mail address or a message text.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import Anthropic from 'npm:@anthropic-ai/sdk@1.3.0';
import { secretOf, vaultEnv } from '../_shared/secrets.js';
import { digestHour, emailHtml, waText } from '../_shared/notify.js';
import { HELD, digestBody, digestTitle } from '../_shared/agent-notify.js'; // 0324: the digest's own words (pure — the tick writes them)
import { cairoParts } from '../_shared/mkt-publish.js';
import { runRules, subsQuiet, subKey } from './rules.ts';
import { MAKER_CHANNELS, quietNow } from '../_shared/notif-engine.js';
import { tellDue } from '../_shared/design-tell.ts';
import { cairoClock, settingsOf as autoSettingsOf } from '../_shared/cs-auto.js'; // the WhatsApp numbers' daily caps
import { type Links, type Nums, autoSentToday, customerOptedOut, customerSend, linksOf, makerKey, makerNumbers, makerSend, numberCapOf, numbersOf, teamSend } from '../_shared/cs-auto-run.ts'; // 0214: the maker's number, QR or Meta; 0215: the team's; 0217: the order's customer's
import { audienceOf, defaultsOf, doesUse, waRows } from '../_shared/wa-numbers.js';
import { DEFAULT_PORTAL_URL } from '../_shared/portal.js'; // PW-001: the link the maker's welcome message carries
import { portalWelcome } from './welcome.ts'; // PW-001: the makers' welcome message on WhatsApp
import { LIVE_FROM } from '../_shared/legacy.js'; // phase 9: the imported old orders count in no assistant's rule
import { OPEN as TEAM_OPEN, teamNotes } from '../_shared/agent-team.js';
import { csLateNotes } from '../_shared/agent-actions.js';
import { DEV_PREFIX, MEDIA_LISTS, devDue, devNotes, mediaGone } from '../_shared/dev-check.js';
// 2026-12-23-ai-models-live.md decision 10: the image and video catalogs (the page runs the same files) — the platforms' kept lists set on
// them once a day, for the settings' default models still there
import '../_shared/image-tools.js';
import '../_shared/video-tools.js';
import { usageCfg, usageStep, usageView } from '../_shared/usage-meter.js';
import { START_SECRET, START_STATE, inWindow, linkOf, startBegin, startEnd, startPlan, startRequest, startResult } from '../_shared/backup-start.js';
import { OTHER_PROVIDERS, otherNews } from '../_shared/ai-routing.js';
import { CLEANUP_LIMIT, MEDIA_LIMIT, chunks, cleanupDue, cleanupIds, cleanupWork, mediaDue, mediaNames, trashNames } from '../_shared/cleanup.js';
import { evaluate, factsOf, statusOf } from '../_shared/agent-rules.js';
import { ORDER_CLOSED, countFacts, singleOf } from '../_shared/agent-facts.js';
import { SNAP_KEY, diff as aiDiff, notesOf as aiNotesOf, snapshotOf as aiSnapshotOf } from '../_shared/ai-changes.js';
import { TEAM_LOG, TEAM_SNAP, diff as teamDiff, logWith as teamLogWith, snapshotOf as teamSnapshotOf } from '../_shared/team-changes.js';
import { AR_LOG, AR_SNAP, arLiveOf, diff as arDiff, logWith as arLogWith, snapshotOf as arSnapshotOf } from '../_shared/ar-changes.js';
import { GAPS_KEY, LEARN_KEY, learnBatch } from '../_shared/ar-learn-run.ts'; // «السيستم يتعلّم من المحادثات» (0318 — once a week, in this round)
import { sendReports } from './reports.ts';
import { sameValue } from '../_shared/same-value.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; now: () => string; fetch?: typeof fetch;
  models?: (key: string) => Promise<string[]>; // the model ids Anthropic serves this key (the developer's check — read only)
  otherModels?: (provider: string, key: string) => Promise<string[]>; // the same of OpenAI / Gemini (model-routing decision 11)
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
};

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const quiet = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const D = 86400_000; const H = 3600_000;
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * D).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / D);
const num = (n: number) => String(n);
const LIMIT = 2000;

// ---------------------------------------------------------------- the settings and the people

type Ctx = { now: string; nowMs: number; cairo: { day: string; time: string }; notif: Json; roles: Json[]; members: Json[]; settings: Record<string, Json>; reads?: Map<string, Promise<unknown>> };
// usage plan decision 21: the team, the roles and the settings are read once a tick — with the rules engine's own columns and sections too
// (rules.ts world: extra_roles · custom_perms · hr · system · bosta · notif_eta), so it is handed them instead of reading them again
async function context(deps: Deps): Promise<Ctx> {
  const now = deps.now(); const nowMs = Date.parse(now); const cairo = cairoParts(nowMs);
  const [st, roles, members] = await Promise.all([
    deps.db.from('settings').select('section, data').in('section', ['notif', 'inventory', 'cs', 'makers', 'general', 'notif_wa', 'hr', 'system', 'bosta', 'notif_eta', 'woo', 'ar', 'portal']), // «portal»: the welcome message's text and switches (PW-001) // «woo»: the site's own keys, for the approved SEO change (0324) // «notif_wa»: the default numbers (sendOutside) // «ar» (0318)
    deps.db.from('roles').select('id, name, permissions, level_perms, sort').limit(200),
    deps.db.from('profiles').select('id, name, role_id, extra_roles, level, custom_perms, manager_id, status, email, phone').eq('status', 'active').limit(500), // 0096: level
  ]);
  const settings: Record<string, Json> = {}; for (const r of rows(st)) settings[String(r.section)] = isObj(r.data) ? r.data : {};
  return { now, nowMs, cairo, notif: settings.notif ?? {}, roles: rows(roles), members: rows(members), settings, reads: new Map() };
}
// decision 21: one read a tick of a table several of the tick's looks ask the same way (the union of their columns — each keeps its own
// rows and its own way of taking a failed read)
type Res = { data: unknown; error: unknown };
const onceT = (ctx: Ctx, key: string, read: () => PromiseLike<Res>): Promise<Res> => {
  if (!ctx.reads) ctx.reads = new Map();
  const hit = ctx.reads.get(key) as Promise<Res> | undefined; if (hit) return hit;
  const p = Promise.resolve(read()); ctx.reads.set(key, p); return p;
};
const AGENT_COLS = 'id, name, icon, perm, sees, role, about, intro, instructions, suggestions, access, archived_at';
const agentsRead = (deps: Deps, ctx: Ctx) => onceT(ctx, 'ai_agents', () => deps.db.from('ai_agents').select(AGENT_COLS).limit(200));
const aiSettingsRead = (deps: Deps, ctx: Ctx) => onceT(ctx, 'settings:ai', () => deps.db.from('settings').select('section, data').in('section', ['ai', 'store']));
const openTicketsRead = (deps: Deps, ctx: Ctx) => onceT(ctx, 'tickets:open', () => deps.db.from('tickets').select('id, title, priority, status, follow_up, created_at, last_update, assignee_member, assignee_member_name, assignee_role').in('status', TEAM_OPEN).limit(LIMIT));
const waitingRead = (deps: Deps, ctx: Ctx) => onceT(ctx, 'cs_conversations:waiting', () => deps.db.from('cs_conversations').select('id, seg, status, handle, platform, customer_id, waiting_since, snoozed_until').eq('status', 'مستنية ردنا').limit(LIMIT));
// decision 21: the tick's own memory rows (sync_state) in one request — each look takes its row from here; a read that failed (null)
// = each look reads its own row, as before
type Kept = Map<string, Json> | null;
async function keptRows(deps: Deps, keys: string[]): Promise<Kept> {
  try {
    const r = await deps.db.from('sync_state').select('key, value').in('key', keys);
    if (r?.error || !Array.isArray(r?.data)) return null;
    return new Map((r.data as Json[]).map((x) => [String(x.key), x]));
  } catch { return null; }
}
// a row the way `.maybeSingle()` answers it ({ data: { value } | null, error })
async function keptRow(deps: Deps, kept: Kept | undefined, key: string): Promise<{ data: Json | null; error: unknown }> {
  if (kept) { const x = kept.get(key); return { data: x ? { value: x.value } : null, error: null }; }
  return await deps.db.from('sync_state').select('value').eq('key', key).maybeSingle();
}

// ---------------------------------------------------------------- the outbound channels (Safwat 24 Nov)

// the admin's switches (settings «notif».channels — the settings › التنبيهات switches): e-mail on, WhatsApp off until its API is on
export const gatesOf = (notif: Json) => { const c = isObj(notif?.channels) ? notif.channels : {}; return { email: c.email === true, whatsapp: c.whatsapp === true }; };
async function sendEmail(deps: Deps, env: Record<string, string | undefined>, to: string, title: string, body: string, signature: string): Promise<string> {
  const key = (env.RESEND_API_KEY ?? '').trim(); if (!key) return 'not_linked';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return 'no_contact';
  try {
    const res = await (deps.fetch ?? fetch)('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: (env.RESEND_FROM ?? '').trim() || 'alerts@ibtekr.club', to: [to], subject: title.slice(0, 150), html: emailHtml(title, body, signature), text: body ? title + '\n' + body : title }), signal: AbortSignal.timeout(15_000) });
    return res.ok ? 'sent' : 'failed';
  } catch { return 'failed'; }
}
// the approved Meta template the system's alerts go out with outside the 24-hour window (settings «notif».whatsappTemplate) — its one variable the message
const waTemplateOf = (notif: Json) => (typeof notif?.whatsappTemplate === 'string' && /^[a-z0-9_]{1,120}$/.test(notif.whatsappTemplate) ? notif.whatsappTemplate : 'ibtekr_alert');
// the team's alerts on its numbers today (0215): the automatic rows marked «team» since Cairo's midnight, by the number they went on
async function teamUsedToday(deps: Deps, nowMs: number): Promise<Map<string, number>> {
  const c = cairoClock(nowMs); const [y, m, d] = c.day.split('-').map(Number); const start = new Date(Date.UTC(y, m - 1, d) - c.offset).toISOString();
  const mine = rows(await deps.db.from('cs_messages').select('conversation_id, meta').eq('kind', 'auto').gte('created_at', start).limit(5000)).filter((x) => isObj(x.meta) && x.meta.team === true);
  const out = new Map<string, number>(); if (!mine.length) return out;
  const ids = [...new Set(mine.map((x) => String(x.conversation_id)))]; const chOf = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 300) for (const v of rows(await deps.db.from('cs_conversations').select('id, channel').in('id', ids.slice(i, i + 300)))) chOf.set(String(v.id), String(v.channel));
  for (const x of mine) { const ch = chOf.get(String(x.conversation_id)); if (ch) out.set(ch, (out.get(ch) ?? 0) + 1); }
  return out;
}
// each message to its member's address (the profile's e-mail; WhatsApp from a team's number — 0215, teamSend: never a customers' or a
// makers' number, none of the team linked = not_linked), five at a time → the counts only; a team's number over its daily cap
// (numberCapOf — its own cap_per_day; WhatsApp 1 / 2 the auto-reply settings') leaves the rest unsent this tick (`capped`)
async function sendOut(deps: Deps, ctx: Ctx, out: Json[]): Promise<Json> {
  const counts: Json = { email: 0, whatsapp: 0, queued: 0, failed: 0, no_contact: 0, not_linked: 0, capped: 0 };
  const env = out.some((x) => x.ch === 'email') ? await vaultEnv(deps.db, deps.env) : deps.env;
  const template = waTemplateOf(ctx.notif);
  const signature = isObj(ctx.notif.quiet) && typeof ctx.notif.quiet.signature === 'string' && ctx.notif.quiet.signature.trim() ? ctx.notif.quiet.signature : ''; // empty → emailHtml's own line
  const people = new Map(ctx.members.map((m) => [String(m.id), m]));
  let links: Links | null = null; let room: ((ch: string) => boolean) | null = null; const used = new Map<string, number>();
  if (out.some((x) => x.ch === 'whatsapp')) {
    const nums = await numbersOf(deps); links = await linksOf(deps, nums);
    const settings = autoSettingsOf(isObj(ctx.settings.cs) ? ctx.settings.cs.auto : null);
    const auto = await autoSentToday(deps, ctx.nowMs); const team = await teamUsedToday(deps, ctx.nowMs);
    room = (ch: string) => { if (!used.has(ch)) used.set(ch, (team.get(ch) ?? 0) + (auto[ch] ?? 0)); return (used.get(ch) ?? 0) < numberCapOf(settings, nums, ch); };
  }
  // WhatsApp one at a time (the daily cap counts each), e-mail five at a time
  const mails = out.filter((x) => x.ch === 'email'); const was = out.filter((x) => x.ch === 'whatsapp');
  for (let i = 0; i < mails.length; i += 5) {
    const done = await Promise.all(mails.slice(i, i + 5).map((x) => { const m = people.get(String(x.member)); return m ? sendEmail(deps, env, String(m.email ?? ''), String(x.title), String(x.body ?? ''), signature) : Promise.resolve('no_contact'); }));
    done.forEach((st) => { if (st === 'sent') counts.email++; else counts[st] = (counts[st] ?? 0) + 1; });
  }
  for (const x of was) {
    const m = people.get(String(x.member)); if (!m || !links) { counts.no_contact++; continue; }
    // «تقرير» (package report-01): the report goes out as itself — the long shape on a free text, the short one inside a template —
    // never cut to the 900 characters of an alert's line
    const text = x.report === true ? String(x.body || '') : waText(String(x.title), String(x.body ?? ''));
    // «قالب واتساب للتقرير» (notif_rules.wa_tpl): the report's own approved template when it names one, else the system's alert template
    const tpl = typeof x.tpl === 'string' && x.tpl ? x.tpl : template;
    const r = await teamSend(deps, links, m, text, String(x.rule), tpl, 'ar', room, { prefer: typeof x.wa === 'string' ? x.wa : null, ...(typeof x.short === 'string' ? { short: x.short } : {}) }).catch(() => ({ status: 'failed', channel: null }));
    if ((r.status === 'sent' || r.status === 'queued') && r.channel) used.set(r.channel, (used.get(r.channel) ?? 0) + 1);
    if (r.status === 'sent' || r.status === 'queued') { counts.whatsapp++; if (r.status === 'queued') counts.queued++; } else counts[r.status] = (counts[r.status] ?? 0) + 1;
  }
  return counts;
}

// ---------------------------------------------------------------- the people outside the team (0213 — «المبتكرين» في المستلم)

// Safwat 3 Dec («المقصود بيها المبتكر صاحب الحدث مش كل المبتكرين» · «عمرها ما تتبعتلو علي الجرس … بتروح بس للقنوات المتاحة عند
// المستلمين» · «انا اقدر اختار كده كده الواتساب»): the alert's own maker gets his own message on the channels open to him — e-mail while
// its switch is on; WhatsApp while a makers' number is linked (WhatsApp 2 by QR or on Meta, or another makers' number on Meta — 0214)
// — the team's WhatsApp switch waits on Meta's API (Safwat 24 Nov), not his number; never the bell. A channel closed now plans nothing
// (an old event never floods him later). The order's own customer («العملاء» — 0217, Safwat 3 Dec) the same way: e-mail while its
// switch is on (to the order's address when it was made from an account on the site — sendOutside), WhatsApp while a customers' number
// is linked («من اي رقم متضاف في السيستم تحت "رقم العملاء"»); never a makers' or a team's number.
type Outside = { makers: string[]; customers: string[] };
async function outsideChannels(deps: Deps, gates: { email: boolean; whatsapp: boolean }): Promise<Outside> {
  const nums = waRows(rows(await deps.db.from('cs_channels').select('id, audience, status')));
  const on = (aud: string) => nums.some((r) => audienceOf(r) === aud && r.status === 'connected');
  const of = (aud: string) => [...(gates.email ? ['email'] : []), ...(on(aud) ? ['whatsapp'] : [])];
  return { makers: of('vendors'), customers: of('customers') };
}
// the messages the rules planned this tick: kept first (notif_ext_out — the engine's memory and the quiet hours' wait), sent after
// — a maker's row names its maker (vendor_id), a customer's its order (order_id — 0217), never both; each kind in its own inserts (one batch
// one set of columns: a maker's never names order_id). → how many were kept, and the rows of the ones that go out even in the quiet
// hours (`atOnce` — «أوردر جديد» of an order just placed, customerPlan; Safwat 26 Dec): the caller sends those rows alone then
async function keepOutside(deps: Deps, ext: Json[]): Promise<{ n: number; atOnce: number[] }> {
  let n = 0; const atOnce: number[] = [];
  const kinds: [Json[], boolean][] = [[ext.filter((x) => x.atOnce), true], [ext.filter((x) => x.order_id == null), false], [ext.filter((x) => x.order_id != null && !x.atOnce), false]];
  for (const [list, now] of kinds) {
    for (let i = 0; i < list.length; i += 200) {
      const part = list.slice(i, i + 200).map((x) => ({ rule_id: x.rule_id, entity_id: x.entity_id, ...(x.order_id != null ? { order_id: x.order_id } : { vendor_id: x.vendor_id }), ch: x.ch, title: String(x.title ?? '').slice(0, 150), body: String(x.body).slice(0, 1000), at: x.at }));
      const put = deps.db.from('notif_ext_out').insert(part);
      const r = await (now ? put.select('id') : put); if (r.error) throw new Error('db notif_ext_out ' + (r.error.code ?? '')); n += part.length;
      if (now) atOnce.push(...rows(r).map((x) => Number(x.id)));
    }
  }
  return { n, atOnce };
}
// a makers' number's daily cap is shared with the auto-replies on it (settings «cs».auto.daily for wa1–wa3, the number's own
// cap_per_day after — 0214): the makers' messages that went out on it since Cairo's midnight (notif_ext_out.channel — before 0214 every
// one was WhatsApp 2's) + cs-auto's sends on it today
async function waUsedToday(deps: Deps, nowMs: number, channel: string, auto: Record<string, number>): Promise<number> {
  const c = cairoClock(nowMs); const [y, m, d] = c.day.split('-').map(Number); const start = new Date(Date.UTC(y, m - 1, d) - c.offset).toISOString();
  const mine = rows(await deps.db.from('notif_ext_out').select('channel, result').eq('ch', 'whatsapp').in('result', ['queued', 'sent']).gte('sent_at', start).limit(5000));
  return mine.filter((r) => String(r.channel ?? 'wa2') === channel).length + (auto[channel] ?? 0);
}
// the waiting messages (in the quiet hours `only` the rows the caller names — «أوردر جديد» just kept, Safwat 26 Dec; nothing that waited
// from before is even read): each claimed first (sent_at — two ticks never send one twice), then sent
// on its channel if that channel is still open; older than OUTSIDE_STALE_H = never (a message days late helps nobody); WhatsApp over its
// number's daily cap waits for tomorrow (`capped`) → counts only. Each channel read apart, so a capped WhatsApp never holds an e-mail back.
// WhatsApp goes out on the maker's number (0214 — makerSend): queued for the bridge on a QR number, sent now on a number on Meta. The
// order's customer's (0217 — customerSend) on a customers' number — the customer the auto-reply does not write to = opted_out; his e-mail
// only when the order was made from an account on the site (accountMail) — the order's own address, read at the send, kept nowhere — and
// never to the customer who said «no» (customerOptedOut — opted_out on the e-mail too)
export const OUTSIDE_STALE_H = 72; const OUTSIDE_TICK = 60;
// the customer's e-mail (0217 decision 3): WooCommerce's customer_id > 0 (the order made from an account) → the order's billing address
export const accountMail = (o: Json) => {
  const raw = isObj(o?.raw) ? o.raw : {}; const mail = isObj(raw.billing) && typeof raw.billing.email === 'string' ? raw.billing.email.trim() : '';
  return Number(raw.customer_id) > 0 && mail.length <= 200 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(mail) ? mail : '';
};
async function sendOutside(deps: Deps, ctx: Ctx, open: Outside, only: number[] | null = null): Promise<Json> {
  const counts: Json = { queued: 0, sent: 0, failed: 0, no_contact: 0, not_linked: 0, off: 0, stale: 0, capped: 0, opted_out: 0 };
  let orderCol = true; // before 0217 notif_ext_out has no order_id: the makers' rows still go
  const waitOf = async (ch: string) => {
    const q = (cols: string) => { const w = deps.db.from('notif_ext_out').select(cols).eq('ch', ch).is('sent_at', null); return (only ? w.in('id', only) : w).order('at', { ascending: true }).limit(OUTSIDE_TICK); };
    const r = await q('id, ch, rule_id, vendor_id, order_id, at'); if (!r.error) return rows(r);
    orderCol = false; return rows(await q('id, ch, rule_id, vendor_id, at'));
  };
  const [mails, was] = await Promise.all([waitOf('email'), waitOf('whatsapp')]);
  // the number each rule names (0283 — Safwat 22 Dec), then its kind's default (settings «notif_wa» — «رقم التنبيه الافتراضي», the same
  // day): the message goes out from the first of them that is one of the recipient's kind and linked; else from another number of the same
  // kind, as before (wa-numbers.js preferOf). No column yet (before 0283) → every rule goes by the default
  const waNum = new Map<string, string>();
  { const ids = [...new Set(was.map((x) => String(x.rule_id ?? '')).filter(Boolean))];
    if (ids.length) for (const r of rows(await deps.db.from('notif_rules').select('id, wa_number').in('id', ids).limit(OUTSIDE_TICK))) if (typeof r.wa_number === 'string' && r.wa_number) waNum.set(String(r.id), r.wa_number); }
  const staleBefore = ctx.nowMs - OUTSIDE_STALE_H * H;
  const live = (x: Json) => Date.parse(String(x.at)) >= staleBefore;
  const cu = (x: Json) => x.order_id != null; // the order's customer's (0217); else the alert's maker's (0213)
  const def = defaultsOf(ctx.settings.notif_wa);
  const prefOf = (x: Json) => [waNum.get(String(x.rule_id ?? '')) ?? null, cu(x) ? def.customers : def.vendors];
  const wantMk = open.makers.includes('whatsapp') && was.some((x) => !cu(x) && live(x));
  const wantCu = open.customers.includes('whatsapp') && was.some((x) => cu(x) && live(x));
  let nums: Nums | null = null; let waTake = was; const left = new Map<string, number>(); const cuNums: string[] = [];
  if (wantMk || wantCu) {
    nums = await numbersOf(deps); const N = nums;
    const settings = autoSettingsOf(isObj(ctx.settings.cs) ? ctx.settings.cs.auto : null);
    const auto = await autoSentToday(deps, ctx.nowMs);
    const room = async (ch: string) => { if (!left.has(ch)) left.set(ch, Math.max(0, numberCapOf(settings, N, ch) - await waUsedToday(deps, ctx.nowMs, ch, auto))); return left.get(ch) ?? 0; };
    if (wantCu) for (const r of N.values()) if (audienceOf(r) === 'customers' && r.status === 'connected' && doesUse(r, 'alerts')) { cuNums.push(String(r.id)); await room(String(r.id)); }
    const numOf = wantMk ? await makerNumbers(deps, N, was.filter((x) => !cu(x) && live(x)).map((x) => ({ vendor: String(x.vendor_id), prefer: prefOf(x) }))) : new Map<string, string | null>();
    waTake = [];
    for (const x of was) {
      if (!live(x)) { waTake.push(x); continue; } // stale → its result below
      if (cu(x)) { if (!wantCu || cuNums.some((ch) => (left.get(ch) ?? 0) > 0)) waTake.push(x); continue; } // every customers' number full today → waits
      const ch = wantMk ? numOf.get(makerKey(String(x.vendor_id), prefOf(x))) ?? null : null;
      if (!ch) { waTake.push(x); continue; } // no makers' number → its result below
      const n = await room(ch); if (n <= 0) continue;
      left.set(ch, n - 1); waTake.push(x);
    }
  }
  counts.capped = was.length - waTake.length;
  const wait = mails.concat(waTake);
  if (!wait.length) return counts;
  const got = rows(await deps.db.from('notif_ext_out').update({ sent_at: ctx.now }).in('id', wait.map((x) => x.id)).is('sent_at', null).select(orderCol ? 'id, rule_id, vendor_id, order_id, ch, title, body, at' : 'id, rule_id, vendor_id, ch, title, body, at'));
  if (!got.length) return counts;
  const vIds = [...new Set(got.filter((x) => !cu(x)).map((x) => String(x.vendor_id)))];
  const V = new Map(vIds.length ? rows(await deps.db.from('vendors').select('id, phone, email, archived_at').in('id', vIds)).map((v) => [String(v.id), v]) : []);
  const oIds = [...new Set(got.filter(cu).map((x) => Number(x.order_id)))];
  const withRaw = got.some((x) => cu(x) && x.ch === 'email'); // the order's raw only when an e-mail needs its account and address
  const O = new Map(oIds.length ? rows(await deps.db.from('orders').select('id, customer_phone, deleted_at' + (withRaw ? ', raw' : '')).in('id', oIds)).map((o) => [String(o.id), o]) : []);
  const env = got.some((x) => x.ch === 'email') ? await vaultEnv(deps.db, deps.env) : deps.env;
  const signature = isObj(ctx.notif.quiet) && typeof ctx.notif.quiet.signature === 'string' && ctx.notif.quiet.signature.trim() ? ctx.notif.quiet.signature : '';
  const template = waTemplateOf(ctx.notif); let links: Links | null = null;
  const roomNow = (ch: string) => (left.get(ch) ?? 0) > 0;
  for (const x of got) {
    let channel: string | null = null; let res: string;
    if (Date.parse(String(x.at)) < staleBefore) res = 'stale';
    else if (!(cu(x) ? open.customers : open.makers).includes(String(x.ch)) || !MAKER_CHANNELS.includes(String(x.ch))) res = 'off';
    else if (cu(x)) {
      const o = O.get(String(x.order_id));
      if (!o || o.deleted_at) res = 'no_contact';
      else if (x.ch === 'email') { // his account's address — and the auto-reply's «no» holds here too (customerOptedOut, like customerSend)
        const to = accountMail(o); res = !to ? 'no_contact' : await customerOptedOut(deps, o) ? 'opted_out' : await sendEmail(deps, env, to, String(x.title || ''), String(x.body), signature);
      }
      else {
        links ??= await linksOf(deps, nums ?? await numbersOf(deps));
        const r = await customerSend(deps, links, o, String(x.body), String(x.rule_id), template, 'ar', roomNow, { prefer: prefOf(x) }).catch(() => ({ status: 'failed', channel: null }));
        channel = r.channel; res = r.status;
        if ((res === 'sent' || res === 'queued') && channel) left.set(channel, (left.get(channel) ?? 1) - 1);
      }
    } else {
      const v = V.get(String(x.vendor_id));
      if (!v || v.archived_at) res = 'no_contact';
      else if (x.ch === 'email') res = await sendEmail(deps, env, String(v.email ?? ''), String(x.title || ''), String(x.body), signature);
      else {
        links ??= await linksOf(deps, nums ?? await numbersOf(deps));
        const r = await makerSend(deps, links, v, String(x.body), String(x.rule_id), template, 'ar', { prefer: prefOf(x) }).catch(() => ({ status: 'failed', channel: null }));
        channel = r.channel; res = r.status;
      }
    }
    if (res === 'capped') { await deps.db.from('notif_ext_out').update({ sent_at: null }).eq('id', x.id); counts.capped++; continue; } // his number full today: back in line
    // a message that never went out says so in the log — the rule and the reason only, never a phone or a body (Safwat 21 Dec)
    if (res !== 'sent' && res !== 'queued') console.error('notify outside ' + String(x.ch) + ' ' + res + ' rule ' + String(x.rule_id ?? '').slice(0, 8) + (cu(x) ? ' customer' : ' maker'));
    await deps.db.from('notif_ext_out').update({ result: res, ...(channel ? { channel } : {}) }).eq('id', x.id);
    counts[res] = (counts[res] ?? 0) + 1;
  }
  return counts;
}

// ---------------------------------------------------------------- the night's backup (usage plan decisions 15–16 — 15 Dec 2026)

// GitHub's scheduler started none of the backup's runs in the private backups repository (six slots the first night, while every
// run asked for through the API started at once), so the night's backup is asked for from here: the same «Run workflow» request, with
// the key and the repository the admin saved in «الإعدادات › الربط بالمنصات › GitHub». _shared/backup-start.js holds the rules —
// Cairo's quiet hours, only while that day's backup is not made, a few tries a gap apart; the workflow itself skips a backup already
// made. A try is kept before the request goes out (a tick that cannot write does not ask) and then with what GitHub answered: a word
// and the HTTP status in sync_state «backup_start» — never the key, never a text. Outside the hours this reads nothing.
// force (the action «backup_start» — the admin, or the scheduler's secret): ask now whatever the hour and the tries — the way to
// prove a key just linked, end to end; the run it starts still skips a backup already made (auto).
async function backupStart(deps: Deps, ctx: Ctx, opts: { force?: boolean } = {}): Promise<Json | null> {
  if (!opts.force && !inWindow(ctx.cairo.time)) return null;
  const read = await deps.db.from('sync_state').select('key, value').in('key', ['db_backup', START_STATE]);
  if (read.error) return null; // the state unread: nothing is asked on a guess
  const of = (k: string): Json | null => { const r = rows(read).find((x) => x.key === k); return r && isObj(r.value) ? r.value : null; };
  const kept = of(START_STATE);
  if (!opts.force && !startPlan(ctx.cairo, ctx.nowMs, of('db_backup'), kept).go) return null;
  const keep = (value: Json) => deps.db.from('sync_state').upsert({ key: START_STATE, value, updated_at: ctx.now }, { onConflict: 'key' });
  const begun = startBegin(kept, ctx.cairo.day, ctx.now) as Json;
  const link = linkOf(await secretOf(deps.db, START_SECRET)) as { key?: string; repo?: string; error?: string };
  if (link.error) { await keep(startEnd(begun, link.error)); return { status: link.error }; } // no key or no repository saved: said once a gap, nothing asked
  const held = await keep(begun); if (held.error) return null;
  const rq = startRequest(link) as { url: string; method: string; headers: Record<string, string>; body: string };
  let status = 'failed'; let http: number | undefined;
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 10_000);
  try {
    const res = await (deps.fetch ?? fetch)(rq.url, { method: rq.method, headers: rq.headers, body: rq.body, signal: ctl.signal });
    http = res.status; status = startResult(res.status);
    try { await res.body?.cancel(); } catch { /* nothing to read */ }
  } catch { status = 'failed'; } finally { clearTimeout(timer); }
  await keep(startEnd(begun, status, http));
  return { status };
}

// «backup_start»: the request for the backup's run, now — its word back (started · no_key · no_repo · bad_key · forbidden · not_found ·
// refused · failed), or «unread» when the state could not be read or the try could not be kept
async function backupNow(deps: Deps): Promise<Response> {
  const now = deps.now(); const nowMs = Date.parse(now);
  const got = await backupStart(deps, { now, nowMs, cairo: cairoParts(nowMs) } as Ctx, { force: true });
  return json(200, { result: 'ok', backup: got ?? { status: 'unread' } });
}

// ---------------------------------------------------------------- the tick

// one engine run at a time (decision 5 of the instant alerts' plan — Safwat 20 Dec): a poke's run leaves if a round is in flight, and
// a round waits a few seconds for a poke's run and then goes anyway (a round is never skipped). Before 0276 there is no claim: every
// run goes as it always did.
async function runClaim(deps: Deps, kind: string, tries: number): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    try { const r = await deps.db.rpc('notify_run_claim', { p_kind: kind }); if (r.error) return false; if (r.data === true) return true; } catch { return false; }
    if (i + 1 < tries) await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}
const runFree = async (deps: Deps) => { try { await deps.db.rpc('notify_run_free'); } catch { /* before 0276, or the claim went with its ttl */ } };

// PW-001: the welcome messages waiting on vendor_logins, up to three passes of twenty rows (a pass that took twenty may have more)
async function runWelcome(deps: Deps, ctx: Ctx): Promise<Json> {
  const settings = autoSettingsOf(isObj(ctx.settings.cs) ? ctx.settings.cs.auto : null);
  const nums = await numbersOf(deps);
  const auto = await autoSentToday(deps, ctx.nowMs);
  const tools = {
    cap: async (ch: string) => Math.max(0, numberCapOf(settings, nums, ch) - await waUsedToday(deps, ctx.nowMs, ch, auto)),
    template: waTemplateOf(ctx.notif),
    prefer: [null, defaultsOf(ctx.settings.notif_wa).vendors] as (string | null)[],
    portalUrl: (deps.env?.PORTAL_URL ?? '').trim() || DEFAULT_PORTAL_URL,
  };
  const total: Record<string, number> = { picked: 0, sent: 0, queued: 0, failed: 0, no_phone: 0, not_linked: 0, no_password: 0, disabled: 0, capped: 0 };
  for (let i = 0; i < 3; i += 1) {
    const one = await portalWelcome(deps, { now: ctx.now, nowMs: ctx.nowMs, settings: ctx.settings }, tools);
    for (const k of Object.keys(total)) total[k] += Number((one as unknown as Record<string, number>)[k] || 0);
    if (one.picked < 20) break;
  }
  return total;
}

export async function tick(deps: Deps, opts: { dry?: boolean; fast?: string | null } = {}): Promise<Response> {
  const fast = typeof opts.fast === 'string' && opts.fast ? opts.fast : null;
  if (opts.dry) return await runTick(deps, opts); // a preview writes nothing, so it holds nothing
  // PW-001 §2 decision 2: the welcome message leaves within the minute, even while the quarter's round is working — the row's own
  // conditional update is the lock, so this needs no round claim
  if (fast === 'portal') { const ctx = await context(deps); const welcome = await runWelcome(deps, ctx); return json(200, { result: 'ok', fast: 'portal', at: ctx.now, welcome }); }
  const claimed = await runClaim(deps, fast ? 'fast' : 'tick', fast ? 1 : 3);
  if (fast && !claimed) return json(200, { result: 'skipped', reason: 'busy', fast }); // the round is working: it reads this event too
  try { return await runTick(deps, opts); } finally { if (claimed) await runFree(deps); }
}

// 0324's digest (28 Dec — the gap the package left): digestBody/digestTitle were built and nothing called them, so the one row that
// says what is waiting for him was never written — the release only let the held notes through one by one. It is written here, at the
// digest's own hour and before that release (a held note is one the digest still has to count), once a day per assistant:
// `ref = 'digest:<cairo day>'` is the unique key, so a second round in the same hour updates the same row instead of piling another.
// Per assistant because a note is seen by whoever may see its assistant (ai_agent_notes' own policy, 0150) — one row carrying every
// assistant's items would show one assistant's work to a member who may not see it. A note that carries a page's permission stays out
// of the summary for the same reason: the row has no page of its own, so its numbers would reach a member without that page. And the
// title is the builder's «N محتاجين موافقتك», so only an assistant with a pending proposal gets the row — a note with no approval
// beside it is already in the bell, released, and a row saying «0 محتاجين موافقتك» would be a lie. A database before 0324 answers an
// error on the first read and nothing is written: the notes are then visible as they always were.
async function digestDue(deps: Deps, ctx: Ctx): Promise<number> {
  const day = ctx.cairo.day;
  let held: Json[] = [];
  try { held = rows(await deps.db.from('ai_agent_notes').select('agent, title, body, perm, level, show_at').eq('level', 'digest').gte('show_at', HELD).limit(2000)); } catch { return 0; }
  let props: Json[] = [];
  try { props = rows(await deps.db.from('ai_proposals').select('agent, kind, title, why, impact, status').eq('status', 'pending').limit(500)); } catch { props = []; }
  const agents = [...new Set(props.map((p) => String(p.agent || '')).filter(Boolean))];
  let wrote = 0;
  for (const agent of agents) {
    const mine = held.filter((n) => n.agent === agent && n.perm == null);
    const theirs = props.filter((p) => p.agent === agent);
    const body = digestBody(mine, theirs);
    if (!body) continue;
    try {
      await deps.db.rpc('ai_agent_note_add', { p_agent: agent, p_kind: 'report', p_title: digestTitle(theirs.length, day), p_body: body, p_ref: 'digest:' + day, p_link: null, p_perm: null });
      wrote += 1;
    } catch (e) { console.error('notify digest: ' + quiet(e)); }
  }
  return wrote;
}

// 0324 review (the blocker): nothing here writes to the site. An approved change goes out when a member presses «طبّق» —
// settings-admin's `proposal_apply`, with the Vault's keys and the site's own «السماح بالكتابة» — never by this round.

async function runTick(deps: Deps, opts: { dry?: boolean; fast?: string | null } = {}): Promise<Response> {
  // «التنبيه يتبعت لحظة الحدث» (Safwat 20 Dec): a poke's run is that event's instant rules alone — no reports, no snapshots, no
  // clean-up and no backup; the round that comes after still does all of those
  const fast = typeof opts.fast === 'string' && opts.fast ? opts.fast : null;
  const ctx = await context(deps);
  // usage plan decision 16 (15 Dec): the night's backup is asked for from here, before anything below can fail (a dry run asks nothing)
  const backup = opts.dry || fast ? null : await backupStart(deps, ctx).catch((e) => { console.error('notify backup start: ' + quiet(e)); return null; });
  // 0324 (Safwat 26 Dec — «التنبيهات تيجي في تجميعة واحدة معقولة في اليوم، ما عدا المستعجل يبان على طول»): an assistant's note that is not
  // hot is written held (ai_agent_notes.show_at = HELD, _shared/agent-notify.js) and the bell does not show it; at the digest's own hour
  // this one update releases them together, once a day, inside the round that is already running. A database before 0324 answers an
  // error and nothing happens — the notes are then visible as they always were. (No writer holds a note yet and the bell does not read
  // show_at: the two parts wait for the package that connects them — content-seo plan, «اللي لسه مااتوصّلش».)
  // review 27 Dec: cairoParts gives `time` («HH:MM»), not `hour` — the hour is read from it
  if (!fast) { try {
    // 28 Dec: this guard read `ctx.cairo.hour`, and cairoParts carries no hour (only the day and «HH:MM») — so it was always false and
    // neither the digest nor the release ever ran. The hour is the clock's own first two digits.
    const dh = digestHour((ctx.settings.notif ?? {}) as Json, 'admin');
    const hour = Number(String(ctx.cairo.time || '').slice(0, 2)) || 0;
    if (hour >= dh && hour < dh + 1) {
      await digestDue(deps, ctx).catch((e) => { console.error('notify digest: ' + quiet(e)); return 0; }); // the row that says what is waiting, before the release
      await deps.db.rpc('ai_agent_notes_release');
    }
  } catch { /* before 0324 */ } }
  // and the light pass: at most one a week, on Friday at ten, asked of the gate that refuses a second one in seven days. Nothing
  // else in this package runs on a clock, and the full check is only ever started by him.
  if (!fast && ctx.cairo.time >= '10:00' && ctx.cairo.time < '10:15' && new Date(ctx.cairo.day + 'T00:00:00Z').getUTCDay() === 5) {
    try { await deps.db.rpc('seo_run_open', { p_mode: 'weekly' }); } catch { /* before 0324 */ }
  }
  // the notifications' new structure (Safwat 24 Nov — 0157): the admin's rules → the bell's rows (rules.ts); the old types, roles'
  // matrix, escalation and digests are no longer read. The quiet hours (settings «notif».quiet — Safwat 1 Dec [#13]: «الواتساب والإيميل
  // يستنوا لآخر ساعات الهدوء»): the bell's rows are written at once, the e-mail / WhatsApp messages wait — sync_state «notify_held»
  // keeps when the wait began, and the first tick after the quiet hours sends what was written since. One message does not wait: the
  // customer's «أوردر جديد» while he has just ordered (Safwat 26 Dec — «على طول دايمًا»; below)
  const quietOn = quietNow(ctx.notif.quiet, ctx.cairo);
  // decision 21: a round's memory rows in one request (a poke's run reads only the wait's)
  const kept = fast ? null : await keptRows(deps, ['notify_held', TEAM_SNAP, TEAM_LOG, AR_SNAP, AR_LOG, SNAP_KEY, 'dev_check', 'cleanup', 'cs_media_expire', LEARN_KEY, GAPS_KEY]);
  const heldRow = await keptRow(deps, kept, 'notify_held');
  const heldSince = isObj(heldRow?.data?.value) && typeof heldRow.data.value.since === 'string' ? String(heldRow.data.value.since) : null;
  // «أعضاء الفريق › تحديث» (Safwat 2 Dec): what changed in the team since the last look goes in the engine's own log first — the rules
  // below read it, so an instant rule tells a member added, edited, suspended … on this same tick (a dry run writes nothing)
  const members = opts.dry || fast ? null : await teamChangeLog(deps, ctx, kept).catch((e) => { console.error('notify team changes: ' + quiet(e)); return null; });
  // «الرد الآلي › تحديث» (Safwat 6 Dec): the replies and the master switch the same way (sync_state «ar_changes»)
  const autoreply = opts.dry || fast ? null : await arChangeLog(deps, ctx, kept).catch((e) => { console.error('notify ar changes: ' + quiet(e)); return null; });
  const gates = gatesOf(ctx.notif); const outside = await outsideChannels(deps, gates).catch((): Outside => ({ makers: [], customers: [] })); // 0213: the makers' channels open now; 0217: the customers'
  const rules = await runRules(deps.db, { now: ctx.now, nowMs: ctx.nowMs, cairo: ctx.cairo }, { dry: opts.dry, gates, quiet: quietOn, heldSince: fast ? null : heldSince, outside: outside.makers, customers: outside.customers, only: fast, base: { roles: ctx.roles, members: ctx.members, settings: ctx.settings } });
  if (opts.dry) return json(200, { result: 'dry', at: ctx.now, ...rules });
  if (quietOn && Number(rules.held) > 0 && !heldSince) await deps.db.from('sync_state').upsert({ key: 'notify_held', value: { since: ctx.now }, updated_at: ctx.now }, { onConflict: 'key' });
  if (!fast && !quietOn && heldSince) await deps.db.from('sync_state').upsert({ key: 'notify_held', value: {}, updated_at: ctx.now }, { onConflict: 'key' }); // the waiting ones are the round's to send
  // the outbound channels: the rules' messages of this tick (e-mail / WhatsApp, each behind its switch) — counts kept, never a text
  const outbound = Array.isArray(rules.outbound) ? rules.outbound : []; delete rules.outbound;
  if (outbound.length) rules.sent = await sendOut(deps, ctx, outbound).catch((e) => { console.error('notify send: ' + quiet(e)); return { failed: outbound.length }; });
  // the alert's own maker (0213) and the order's own customer (0217): this tick's messages kept, then the waiting ones sent — after the quiet hours, as the team's;
  // in them only the rows this very run kept for an order just placed (`atOnce` — Safwat 26 Dec), so nothing that waits from before goes with them
  const ext = Array.isArray(rules.ext) ? rules.ext : []; delete rules.ext;
  const mine: { n: number; atOnce: number[] } = ext.length ? await keepOutside(deps, ext).catch((e) => { console.error('notify outside: ' + quiet(e)); return { n: 0, atOnce: [] }; }) : { n: 0, atOnce: [] };
  if (ext.length) rules.planned = mine.n;
  if (!quietOn || mine.atOnce.length) { const out = await sendOutside(deps, ctx, outside, quietOn ? mine.atOnce : null).catch((e) => { console.error('notify outside send: ' + quiet(e)); return null; }); if (out && Object.values(out).some((n) => Number(n) > 0)) rules.outside = out; }
  if (fast) return json(200, { result: 'ok', fast, at: ctx.now, notif: rules });
  // the saved reports that are «ذكي» too (0195 — Safwat 1 Dec, dec1-requests 4.1): each reaches its people's bell at its time
  const smart = await sendReports(deps.db, { now: ctx.now, nowMs: ctx.nowMs, cairo: ctx.cairo, week: (ctx.settings.general ?? {}).week }).catch((e) => { console.error('notify reports: ' + quiet(e)); return null; });
  const team = await teamAgentNotes(deps, ctx); // decision 10: each team's assistant — its daily summary and what is late
  const ready = await readyActionNotes(deps, ctx, ctx.nowMs); // decision 7 / T7: the assistant prepares the action (a late reply written)
  const dev = await devCheckNotes(deps, ctx, kept).catch((e) => { console.error('notify dev check: ' + quiet(e)); return null; }); // decision 5 «طريقة أ»: the developer's daily check — a note per problem with its fix
  const clean = await autoCleanup(deps, ctx, kept).catch((e) => { console.error('notify cleanup: ' + quiet(e)); return null; });
  const dsnClean = await designCleanup(deps, ctx, kept).catch((e) => { console.error('notify design cleanup: ' + quiet(e)); return null; }); // P8 (0347) // the owner 18 Nov: the clean-up every 48 hours (0132)
  // the customers' own designs (0349): what the settings say by themselves, and one reminder — never inside the quiet hours
  const designs = opts.dry || quietOn ? null : await tellDue({ env: deps.env, db: deps.db, now: () => ctx.now, fetch: deps.fetch ?? fetch }).catch((e) => { console.error('notify design tell: ' + quiet(e)); return null; });
  const media = await mediaExpire(deps, ctx, kept).catch((e) => { console.error('notify media expire: ' + quiet(e)); return null; }); // Safwat 7 Dec: the chats' incoming files go after 3 days (0234)
  const learn = await learnBatch(deps, ctx, kept).catch((e) => { console.error('notify ar learn: ' + quiet(e)); return null; }); // Safwat 27 Dec: the week's questions the system could not answer (0318)
  const agentRules = await agentRuleNotes(deps, ctx).catch((e) => { console.error('notify rules: ' + quiet(e)); return null; }); // the owner 22 Nov: the assistants' own rules (0150)
  const aiChanges = await aiChangeNotes(deps, ctx, kept).catch((e) => { console.error('notify ai changes: ' + quiet(e)); return null; }); // Safwat 1 Dec: «تحديث» through the general manager
  // PW-001: the welcome messages a missed poke left behind — the round picks them up (the poke's own path covers the minute)
  const welcome = await runWelcome(deps, ctx).catch((e) => { console.error('notify welcome: ' + quiet(e)); return null; });
  // the assistants' notes written this tick become the bell's rows on the next one (their rules — «ai» elements — read them since)
  const value = { at: ctx.now, notif: rules, team, ready, ...(backup ? { backup } : {}), ...(dev ? { dev } : {}), ...(clean ? { clean } : {}), ...(designs && designs.due ? { designs } : {}), ...(media ? { media } : {}), ...(learn ? { learn } : {}), ...(agentRules ? { rules: agentRules } : {}), ...(aiChanges ? { ai: aiChanges } : {}), ...(members ? { members } : {}), ...(autoreply ? { autoreply } : {}), ...(smart ? { smart } : {}), ...(welcome && Object.values(welcome).some((n) => Number(n) > 0) ? { welcome } : {}) };
  await deps.db.from('sync_state').upsert({ key: 'notify', value, updated_at: ctx.now }, { onConflict: 'key' });
  return json(200, { result: 'ok', ...value });
}
// the owner 22 Nov («السيستم لوحدوا يقدر يبعت تنبيهات … بناء علي القواعد … اللي مكاتبها لكل مساعد» — 0150): the numbers the assistants
// watch, counted from the live tables (a table that did not answer leaves its numbers unread = its rules' notes stay as they are);
// no bank account, phone number or text is read for it — the makers without an account come counted from the database
type RuleRead = { facts: Json; agents: Json[]; ai: Json; single: boolean };
async function ruleRead(deps: Deps, ctx: Ctx): Promise<RuleRead | null> {
  const got = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Json[] | null> => { try { const r = await q; return r.error || !Array.isArray(r.data) ? null : r.data as Json[]; } catch { return null; } };
  const agents = await got(agentsRead(deps, ctx)); // decision 21: the tick's one read of the assistants
  if (!agents || !agents.length) return null; // before 0120: no registry = no rules
  const closed = '(' + (ORDER_CLOSED as string[]).map((x) => '"' + x + '"').join(',') + ')';
  const weekAgo = addDays(ctx.cairo.day, -6);
  const [st, orders, vendors, bank, lots, tickets, convs, wd, subs, hrq, ot, sg, ads, posts, checks, ships, newCust] = await Promise.all([
    got(aiSettingsRead(deps, ctx)),
    got(deps.db.from('orders').select('id, status, confirm, confirm_at, placed_at').not('status', 'in', closed).is('deleted_at', null).gte('placed_at', LIVE_FROM).limit(LIMIT)),
    got(deps.db.from('vendors').select('id, status, lead_days').limit(LIMIT)),
    (async () => { try { const r = await deps.db.rpc('ai_agent_bankless'); return r.error || typeof r.data !== 'number' ? null : r.data as number; } catch { return null; } })(),
    got(deps.db.from('inv_lots').select('id, reason, status, closed_at').eq('reason', 'مرتجع').is('closed_at', null).limit(LIMIT)),
    got(openTicketsRead(deps, ctx)),
    got(waitingRead(deps, ctx)),
    got(deps.db.from('dokan_withdrawals').select('id, status').eq('status', 'pending').limit(LIMIT)),
    got(deps.db.from('acc_expenses').select('id, sub_name, sub_ends, voided_at').eq('category', 'الاشتراكات').is('voided_at', null).gte('sub_ends', ctx.cairo.day).limit(LIMIT))
      .then(async (l) => { if (!l) return l; const q = await subsQuiet(deps.db, ctx.cairo.day); return l.filter((x) => !q.has(subKey(x.sub_name))); }), // 0203: stopped / held / deleted ones count in no rule
    got(deps.db.from('hr_requests').select('id, status').in('status', ['جديد', 'قيد المراجعة']).limit(LIMIT)),
    got(deps.db.from('hr_overtime').select('id, status').eq('status', 'مستني').limit(LIMIT)),
    got(deps.db.from('mkt_suggestions').select('id, status').eq('status', 'pending').limit(LIMIT)),
    got(deps.db.from('mkt_ad_stats').select('level, day, spend').eq('level', 'campaign').gte('day', weekAgo).limit(10_000)),
    got(deps.db.from('mkt_posts').select('id, status, deleted_at').eq('status', 'فشل').limit(LIMIT)),
    got(deps.db.from('site_checks').select('kind, data').in('kind', ['pagespeed', 'wp_updates'])),
    // task 8: the open shipments to the customers — the stage and its day only (before 0236 the table is not there: unread)
    got(deps.db.from('order_tracking').select('stage, stage_at, started_at, finished_at').is('finished_at', null).limit(LIMIT)),
    // the owner 27 Dec (the live test, cause 3 — «كام عميل جديد الشهر ده؟»): a count of this month's new customers, the merged ones
    // not among them. A count, never a row: no name, no phone, nothing of a customer leaves the database.
    (async () => { try { const r = await deps.db.from('cs_customers').select('id', { count: 'exact', head: true }).is('merged_into', null).gte('created_at', ctx.cairo.day.slice(0, 7) + '-01'); return r.error || typeof r.count !== 'number' ? null : r.count as number; } catch { return null; } })(),
  ]);
  const O = orders ?? [];
  const items = orders ? (O.length ? await got(deps.db.from('order_items').select('order_id, vendor_id, product_id, status, removed, expected_at').in('order_id', O.map((o) => o.id)).eq('removed', false).limit(10_000)) : []) : null;
  const productLead: Record<string, number> = {};
  const pids = [...new Set((items ?? []).map((it) => it.product_id).filter((x) => x != null))];
  for (let i = 0; i < pids.length; i += 500) { const r = await got(deps.db.from('product_lead_days').select('product_id, days').in('product_id', pids.slice(i, i + 500))); for (const x of r ?? []) productLead[String(x.product_id)] = Number(x.days); }
  const sec: Record<string, Json> = {}; for (const r of st ?? []) sec[String(r.section)] = isObj(r.data) ? r.data : {};
  const single = singleOf(sec.store) as boolean;
  const design = agents.find((a) => a.id === 'designer' && !a.archived_at);
  // 0324 (Safwat 27 Dec — مساعد المحتوى والـSEO): its eleven numbers in one call; a database before the migration answers an error and
  // they stay unread (their rules keep their notes rather than clearing them). No table is scanned twice and no page is fetched here.
  const seo = await (async () => { try { const r = await deps.db.rpc('seo_counts'); return r.error || !isObj(r.data) ? null : r.data as Json; } catch { return null; } })();
  const facts = countFacts({ delay: (ctx.settings.makers ?? {}).delay, orders, items, vendors, productLead, bankless: bank, lots, tickets, designRole: design ? String(design.role ?? '') : '',
    convs, withdrawals: wd, subs, hrRequests: hrq, overtime: ot, suggestions: sg, adStats: ads, posts, checks, ships, seo,
    membersActive: Array.isArray(ctx.members) ? ctx.members.length : null, newCustomers: newCust }, ctx.cairo.day, ctx.nowMs) as Json; // the team the tick already read (context) — no second look
  // the settings row did not answer = the admin's own rules are not known: nothing is judged this time
  return st ? { facts, agents, ai: sec.ai ?? {}, single } : null;
}
// usage plan decision 19: a tick writes an assistant's note only when it is new, changed, or due for its weekly renewal (ai_agent_note_add
// renews a note older than 7 days: it comes back unread) — the rows already there are read once for the batch. A read that failed →
// every note is written, as before. The title and body are compared the way the function stores them (btrim, 120 / 4000 characters).
const NOTE_RENEW_MS = 7 * 864e5;
type NoteArgs = { p_agent: string; p_kind: string; p_title: string; p_body: string; p_ref: string | null; p_link: string | null; p_perm?: string | null };
const chars = (v: unknown, n: number) => Array.from(String(v ?? '')).slice(0, n).join('');
async function notesWhere(deps: Deps, narrow: (q: any) => any): Promise<Map<string, Json> | null> {
  try {
    const r = await narrow(deps.db.from('ai_agent_notes').select('agent, ref, kind, title, body, link, perm, created_at')).limit(2000);
    if (r?.error || !Array.isArray(r?.data)) return null;
    return new Map((r.data as Json[]).map((x) => [String(x.agent) + '|' + String(x.ref), x]));
  } catch { return null; }
}
const noteSame = (old: Json | undefined, a: NoteArgs, nowMs: number): boolean => !!old && String(old.kind ?? '') === String(a.p_kind ?? '')
  && String(old.title ?? '') === chars(String(a.p_title ?? '').replace(/^ +| +$/g, ''), 120) && String(old.body ?? '') === chars(a.p_body, 4000)
  && (old.link ?? null) === (a.p_link ?? null) && (old.perm ?? null) === (a.p_perm ?? null)
  && Date.parse(String(old.created_at ?? '')) >= nowMs - NOTE_RENEW_MS;
// → how many notes are there as they should be (written now, or already so)
async function addNotes(deps: Deps, list: NoteArgs[], nowMs: number, there?: Map<string, Json> | null): Promise<number> {
  const refs = [...new Set(list.map((a) => a.p_ref).filter((r): r is string => typeof r === 'string' && r !== ''))];
  const have = there !== undefined ? there : refs.length ? await notesWhere(deps, (q) => q.in('ref', refs.slice(0, 500))) : new Map<string, Json>();
  let n = 0;
  for (const a of list) {
    if (have && a.p_ref && noteSame(have.get(a.p_agent + '|' + a.p_ref), a, nowMs)) { n++; continue; }
    const { error } = await deps.db.rpc('ai_agent_note_add', a);
    if (!error) n++;
  }
  return n;
}
// the rules that hold → one note each for its assistant (the same row while it keeps holding, its number in the title); a rule that
// stopped holding, was switched off or deleted → its note goes; the numbers are kept for the assistants' chats. Nothing is executed.
async function agentRuleNotes(deps: Deps, ctx: Ctx): Promise<Json | null> {
  const r = await ruleRead(deps, ctx); if (!r) return null;
  const live = r.agents.filter((a) => !a.archived_at);
  const { notes, keep } = evaluate(r.ai, live, r.facts, { single: r.single }) as { notes: Json[]; keep: string[] };
  // decision 19: the rules' notes already there, read once — the same note is not written again, and an assistant with nothing to take
  // away is not asked to clear
  const there = await notesWhere(deps, (q) => q.like('ref', 'rule:%'));
  // the note is seen with its number's page in full (p_perm)
  const n = await addNotes(deps, notes.map((x) => ({ p_agent: x.agent, p_kind: x.kind, p_title: x.title, p_body: x.body, p_ref: x.ref, p_link: null, p_perm: x.perm || null })), ctx.nowMs, there);
  let cleared = 0;
  for (const a of live) {
    const mine = 'rule:' + String(a.id) + ':'; const stay = notes.filter((x) => x.agent === a.id).map((x) => String(x.ref)).concat(keep.filter((k) => k.startsWith(mine)));
    if (there && ![...there.values()].some((x) => x.agent === a.id && !stay.includes(String(x.ref)))) continue;
    try { const { data: c, error } = await deps.db.rpc('ai_agent_note_clear', { p_agent: a.id, p_prefix: 'rule:', p_keep: stay }); if (!error && typeof c === 'number') cleared += c; } catch { /* before 0130: nothing cleared */ }
  }
  // before 0150 the table is not there: the notes above still went out
  const snap = factsOf(r.ai, live, r.facts, { single: r.single }, ctx.now) as Json;
  try { await deps.db.from('ai_agent_state').upsert({ id: true, facts: snap, at: ctx.now }, { onConflict: 'id' }); } catch { /* not there yet */ }
  return { notes: n, cleared, unread: keep.length };
}
// Safwat 1 Dec («كل تنبيهات التحديث تبقى عند المدير العام يعني تيجي من خلاله» — 2026-12-02-ai-alerts.md): what changed in the assistants'
// own setup since the last look — a rule (written, or one that runs by itself), a skill or an assistant added, edited or deleted —
// is a note of «المدير العام» each; the rules «الذكاء الاصطناعي › تحديث» make them the bell's rows on the next tick. The look compares a
// snapshot (sync_state «ai_snapshot» — names and hashes, never a text) with what the tables hold now; the first look keeps it and
// says nothing, and a table that did not answer is not compared at all.
async function aiChangeNotes(deps: Deps, ctx: Ctx, kept0?: Kept): Promise<Json | null> {
  const got = async (q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Json[] | null> => { try { const r = await q; return r.error || !Array.isArray(r.data) ? null : r.data as Json[]; } catch { return null; } };
  // the posts of the last 30 days (created, published or changed — Safwat 2 Dec: «نشر / تعديل / حذف بوست» through the general manager);
  // a read that failed = the posts are left out of this look (their notes wait for the next one)
  const month = new Date(ctx.nowMs - 30 * 864e5).toISOString();
  const [agents, kb, st, posts] = await Promise.all([
    got(agentsRead(deps, ctx)),
    got(deps.db.from('ai_agent_kb').select('id, kind, section, title, body, agents, def_key, sort').order('kind', { ascending: true }).order('sort', { ascending: true }).order('id', { ascending: true }).limit(1000)),
    got(aiSettingsRead(deps, ctx)),
    got(deps.db.from('mkt_posts').select('id, name, caption, tags, images, kind, platform, day, time, status, src, published_at, deleted_at')
      .or('created_at.gte.' + month + ',updated_at.gte.' + month + ',published_at.gte.' + month + ',deleted_at.gte.' + month).order('id', { ascending: true }).limit(800)),
  ]);
  if (!agents || !agents.length || !kb || !st) return null; // before 0120 / 0185, or a read that failed
  const sec: Record<string, Json> = {}; for (const r of st) sec[String(r.section)] = isObj(r.data) ? r.data : {};
  const cur = aiSnapshotOf({ agents, kb, ai: sec.ai ?? {}, single: singleOf(sec.store) as boolean, posts, now: ctx.now }) as Json | null; if (!cur) return null;
  const kept = await keptRow(deps, kept0, SNAP_KEY);
  if (kept?.error) return null; // the last look is not known: nothing is compared, nothing is replaced
  const events = aiDiff(isObj(kept?.data?.value) ? kept.data.value : null, cur) as Json[];
  let n = 0;
  for (const x of aiNotesOf(events, ctx.now) as Json[]) {
    const { error } = await deps.db.rpc('ai_agent_note_add', { p_agent: x.agent, p_kind: x.kind, p_title: x.title, p_body: x.body, p_ref: x.ref, p_link: x.link });
    if (!error) n++;
  }
  // the posts not read this time: the last look's posts stay as they were, so their changes are told on the next look that reads them
  const prevSnap = isObj(kept?.data?.value) ? kept.data.value : null;
  if (!posts && prevSnap && isObj(prevSnap.posts)) { cur.posts = prevSnap.posts; cur.t = prevSnap.t ?? null; }
  await deps.db.from('sync_state').upsert({ key: SNAP_KEY, value: cur, updated_at: ctx.now }, { onConflict: 'key' });
  return { changes: events.length, notes: n };
}
// Safwat 2 Dec («ناقص في الوضع اضافة عضو و حذف عضو و تعديل عضو و وقف عضو و تنشيط عضو» — 2026-12-02-reports-catalogue.md): the members as
// they are now against the look before (sync_state «team_snapshot» — a name, a status and a fingerprint each, never a phone or an
// e-mail); what changed is added to a short log (sync_state «team_changes») the rules «أعضاء الفريق › تحديث» read. The first look
// keeps the snapshot and says nothing; a team that could not be read is not compared at all (nobody is «deleted» by a failed read).
async function teamChangeLog(deps: Deps, ctx: Ctx, kept0?: Kept): Promise<Json | null> {
  const r = await deps.db.from('profiles').select('id, name, email, phone, role_id, title, manager_id, status, custom_perms, extra_roles, level').limit(2000);
  if (r?.error || !Array.isArray(r?.data) || !r.data.length) return null;
  const cur = teamSnapshotOf(r.data) as Json | null; if (!cur) return null;
  const [kept, log] = await Promise.all([keptRow(deps, kept0, TEAM_SNAP), keptRow(deps, kept0, TEAM_LOG)]);
  if (kept?.error || log?.error) return null; // the last look is not known: nothing is compared, nothing is replaced
  const prev = isObj(kept?.data?.value) ? kept.data.value : null;
  const events = teamDiff(prev, cur) as Json[];
  if (events.length) await deps.db.from('sync_state').upsert({ key: TEAM_LOG, value: teamLogWith(isObj(log?.data?.value) ? log.data.value : null, events, ctx.now), updated_at: ctx.now }, { onConflict: 'key' });
  // decision 21: the look is kept again only when the team changed (it has no time of its own)
  if (!prev || !sameValue(prev, cur)) await deps.db.from('sync_state').upsert({ key: TEAM_SNAP, value: cur, updated_at: ctx.now }, { onConflict: 'key' });
  return { changes: events.length };
}
// Safwat 6 Dec («نعمل قسم تنبيهات للرد الالي» — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): the auto-reply's replies, inquiries
// and requests (a name and a fingerprint each — never their text) and its master switch as they are now against the look before
// (sync_state «ar_snapshot»); what changed is added to a short log (sync_state «ar_changes») the rules «الرد الآلي › تحديث» read. The
// first look keeps the snapshot and says nothing; a table that could not be read is not compared at all (nothing is «deleted» by a failed
// read), and the switch is compared only when its row was read.
async function arChangeLog(deps: Deps, ctx: Ctx, kept0?: Kept): Promise<Json | null> {
  const [items, st] = await Promise.all([deps.db.from('ar_items').select('id, aud, kind, name, spec, active').limit(5000), deps.db.from('settings').select('data').eq('section', 'ar').maybeSingle()]);
  if (items?.error || !Array.isArray(items?.data)) return null; // before 0222, or a read that failed
  const cur = arSnapshotOf(items.data, st?.error ? undefined : arLiveOf(st?.data?.data)) as Json | null; if (!cur) return null; // on for anybody (live / liveFor)
  const [kept, log] = await Promise.all([keptRow(deps, kept0, AR_SNAP), keptRow(deps, kept0, AR_LOG)]);
  if (kept?.error || log?.error) return null; // the last look is not known: nothing is compared, nothing is replaced
  const prev = isObj(kept?.data?.value) ? kept.data.value : null;
  if (cur.live == null && prev && (prev.live === 0 || prev.live === 1)) cur.live = prev.live; // the switch not read this time: the last one stays
  const events = arDiff(prev, cur) as Json[];
  if (events.length) await deps.db.from('sync_state').upsert({ key: AR_LOG, value: arLogWith(isObj(log?.data?.value) ? log.data.value : null, events, ctx.now), updated_at: ctx.now }, { onConflict: 'key' });
  if (!prev || !sameValue(prev, cur)) await deps.db.from('sync_state').upsert({ key: AR_SNAP, value: cur, updated_at: ctx.now }, { onConflict: 'key' }); // decision 21: only when it changed
  return { changes: events.length };
}
// the admin's card: the same numbers and rules as they stand this moment (nothing written)
async function rulesStatus(deps: Deps): Promise<Response> {
  const ctx = await context(deps); const r = await ruleRead(deps, ctx);
  if (!r) return json(200, { result: 'ok', at: ctx.now, on: false, agents: {} });
  return json(200, { result: 'ok', ...(statusOf(r.ai, r.agents, r.facts, { single: r.single }, ctx.now) as Json) });
}
// agents-brain decision 10: the assistants with a team (ai_agents.role) write that team a daily summary and a late alert in the bell
// (ai_agent_note_add — one row per day each, updated through the day); before 0120 there is no registry = nothing
async function teamAgentNotes(deps: Deps, ctx: Ctx): Promise<number> {
  const ag = rows(await agentsRead(deps, ctx)); // decision 21: the tick's one read of the assistants and of the open requests
  if (!ag.length) return 0;
  const tk = rows(await openTicketsRead(deps, ctx));
  const byTeam: Record<string, Json[]> = {};
  for (const r of ctx.roles) byTeam[String(r.name)] = ctx.members.filter((m) => m.role_id === r.id).map((m) => ({ id: m.id, name: m.name }));
  return await addNotes(deps, (teamNotes(ag, tk, byTeam, ctx.cairo) as Json[]).map((x) => ({ p_agent: x.agent, p_kind: x.kind, p_title: x.title, p_body: x.body, p_ref: x.ref, p_link: x.link })), ctx.nowMs);
}
// agents-brain decision 7 / T7: the customer-service assistant writes a ready reply for every customer conversation waiting for us past the
// SLA (the setting «sla_late_min», 60 by default) — the bell's click opens the conversation with the reply in its box; nothing is sent
async function readyActionNotes(deps: Deps, ctx: Ctx, now: number): Promise<number> {
  const ag = rows(await agentsRead(deps, ctx)).filter((a) => a.id === 'cs'); // decision 21: the tick's one read of the assistants
  if (!ag.length || ag[0].archived_at) return 0;
  const convs = rows(await waitingRead(deps, ctx)).filter((c) => c.seg === 'customers'); // … and of the conversations waiting for us
  const ids = [...new Set(convs.map((c) => c.customer_id).filter((x) => typeof x === 'string'))];
  const names: Record<string, string> = {};
  if (ids.length) for (const c of rows(await deps.db.from('cs_customers').select('id, name').in('id', ids.slice(0, 200)))) names[String(c.id)] = String(c.name ?? '');
  return await addNotes(deps, (csLateNotes(convs, names, now, Number((ctx.settings.cs ?? {}).sla_late_min) || 60) as Json[]).map((x) => ({ p_agent: x.agent, p_kind: x.kind, p_title: x.title, p_body: x.body, p_ref: x.ref, p_link: x.link })), ctx.nowMs);
}
// agents-brain decision 5, «طريقة أ» (the owner 18 Nov): once a day from 9 Cairo the developer assistant reads the system's health — the
// screen's errors, the sync with the site, the scheduled jobs, the site's speed and updates, the links — and writes a note per problem
// (_shared/dev-check.js); a problem gone loses its note. Nothing is fixed here: the code fixes go to the Claude Code session by hand.
async function devCheckNotes(deps: Deps, ctx: Ctx, kept?: Kept): Promise<Json | null> {
  const last = await keptRow(deps, kept, 'dev_check');
  const lastDay = isObj(last?.data) && isObj(last.data.value) ? last.data.value.day : null;
  if (!devDue(ctx.cairo, lastDay)) return null;
  const ag = rows(await deps.db.from('ai_agents').select('id, archived_at').eq('id', 'dev').limit(1));
  if (!ag.length || ag[0].archived_at) return null;
  const since = new Date(ctx.nowMs - D).toISOString();
  const got = async (q: PromiseLike<{ data: unknown; error: unknown }>) => { try { const r = await q; return r.error ? null : r.data; } catch { return null; } };
  // the owner 22 Nov: Claude's served models against the list the routing knows (ids only; no key = not linked = nothing to say;
  // a read that failed = null, so yesterday's notes stay)
  const served = async (): Promise<string[] | null> => {
    try {
      const key = String((await vaultEnv(deps.db, deps.env)).ANTHROPIC_API_KEY ?? '').trim();
      if (!key) return [];
      return deps.models ? await deps.models(key) : null;
    } catch { return null; }
  };
  // decision 11: the other linked text companies' lists the same way, each against its first read (sync_state «dev_models»)
  const OTHER_ENV: Record<string, string> = { openai: 'OPENAI_API_KEY', gemini: 'GEMINI_API_KEY' };
  const others = async (): Promise<{ seen: Json; lists: Json }> => {
    const kept = await got(deps.db.from('sync_state').select('value').eq('key', 'dev_models').maybeSingle());
    const seen: Json = isObj(kept) && isObj((kept as Json).value) ? (kept as Json).value : {};
    const lists: Json = {};
    let env: Record<string, string | undefined> | null = null;
    try { env = await vaultEnv(deps.db, deps.env); } catch { env = null; }
    for (const p of OTHER_PROVIDERS as readonly string[]) {
      const key = env ? String(env[OTHER_ENV[p]] ?? '').trim() : '';
      let served: string[] | null = null;
      if (env && !key) served = []; // not linked: nothing to say, and its notes go
      else if (key && deps.otherModels) { try { served = await deps.otherModels(p, key); } catch { served = null; } }
      lists[p] = { served, baseline: Array.isArray(seen[p]) ? seen[p] : null };
    }
    return { seen, lists };
  };
  // decision 10 (2026-12-23-ai-models-live.md): the image and video platforms' lists ai-images keeps, and the settings row «ai» (the defaults)
  const mediaOf = async (): Promise<Json | null> => {
    const [kept, ai] = await Promise.all([got(deps.db.from('sync_state').select('key, value').in('key', Object.keys(MEDIA_LISTS))), got(deps.db.from('settings').select('data').eq('section', 'ai').maybeSingle())]);
    if (!Array.isArray(kept)) return null;
    const lists: Json = {}; for (const r of kept as Json[]) lists[String(r.key)] = isObj(r.value) ? r.value : null;
    const IT = (globalThis as any).IBImageTools; const VT = (globalThis as any).IBVideoTools;
    const mi = lists.magnific_image_models; const mv = lists.magnific_video_models; const hf = lists.higgsfield_models;
    if (isObj(mi) && Array.isArray(mi.models)) IT.setLive('magnific', mi.models);
    if (isObj(mv) && Array.isArray(mv.models)) VT.setLive('magnific', mv.models);
    IT.setLive('higgsfield', isObj(hf) ? hf.image : null); VT.setLive('higgsfield', isObj(hf) ? hf.video : null);
    return { lists, gone: isObj(ai) && isObj((ai as Json).data) ? mediaGone((ai as Json).data, IT, VT) : [] };
  };
  const [crashes, sync, cron, checks, channels, ads, models, other, meter, media] = await Promise.all([
    got(deps.db.from('activity_log').select('at, actor, new_value').eq('action', 'app.crash').gte('at', since).limit(LIMIT)),
    got(deps.db.from('woo_sync_log').select('at, kind, direction, entity, action, detail').eq('result', 'error').gte('at', since).order('at', { ascending: true }).limit(LIMIT)),
    got(deps.db.rpc('dev_cron_health', { p_hours: 24 })),
    got(deps.db.from('site_checks').select('kind, data, checked_at').in('kind', ['pagespeed', 'wp_updates'])),
    got(deps.db.from('cs_channels').select('id, name, kind, status')),
    got(deps.db.from('mkt_ad_objects').select('platform, id, name, status, meta').eq('kind', 'account').limit(50)),
    served(), others(),
    // 0258 (Safwat 14 Dec): the requests PostgREST served each role so far, what was kept yesterday, the backup's beat and the plan's
    // limits — one read; before the migration the function is missing = both sources unread, their notes stay
    got(deps.db.rpc('usage_read')),
    mediaOf(),
  ]);
  // decision 16: what the system's own request for last night's backup came to (a word) — a row not there = it never asked; unread = null
  let start: Json | null = null;
  try { const r = await deps.db.from('sync_state').select('value').eq('key', START_STATE).maybeSingle(); if (!r.error) start = isObj(r.data) && isObj(r.data.value) ? r.data.value : {}; } catch { start = null; }
  // the day's requests = this reading less the one kept (usage-meter.js); the new reading is kept for tomorrow
  let usage: Json | null = null; let backup: Json | null = null;
  if (isObj(meter)) {
    const step = usageStep(isObj(meter.kept) ? meter.kept : null, meter, ctx.cairo.day) as unknown as { value: Json; write: boolean; blind: boolean };
    if (step.write) await deps.db.from('sync_state').upsert({ key: 'usage_meter', value: step.value, updated_at: ctx.now }, { onConflict: 'key' });
    usage = step.blind ? null : (usageView(step.value, usageCfg(meter.cfg), ctx.cairo.day) as unknown as Json | null);
    backup = isObj(meter.backup) ? meter.backup : {};
  }
  const byKind: Record<string, Json> = {}; for (const r of Array.isArray(checks) ? checks as Json[] : []) byKind[String(r.kind)] = r;
  const r = devNotes({ now: ctx.nowMs, crashes: Array.isArray(crashes) ? crashes : null, sync: Array.isArray(sync) ? sync : null, cron: isObj(cron) ? cron : null,
    checks: Array.isArray(checks) ? byKind : null, channels: Array.isArray(channels) ? channels : null, ads: Array.isArray(ads) ? ads : null, models, others: other.lists, backup, usage, start, day: ctx.cairo.day, media }) as unknown as { notes: Json[]; refs: string[]; keep: string[] };
  // a company's first read becomes its baseline (text model ids only — nothing else is kept)
  const first: Json = {};
  for (const p of OTHER_PROVIDERS as readonly string[]) { const o = other.lists[p]; if (Array.isArray(o.served) && o.served.length && !Array.isArray(o.baseline)) { const b = otherNews(p, o.served, null).baseline; if (Array.isArray(b) && b.length) first[p] = b; } }
  if (Object.keys(first).length) await deps.db.from('sync_state').upsert({ key: 'dev_models', value: { ...other.seen, ...first }, updated_at: ctx.now }, { onConflict: 'key' });
  let n = 0;
  for (const x of r.notes) {
    const { error } = await deps.db.rpc('ai_agent_note_add', { p_agent: 'dev', p_kind: x.kind, p_title: x.title, p_body: x.body, p_ref: x.ref, p_link: x.link });
    if (!error) n++;
  }
  // a problem gone takes its note (a source not read keeps its notes; before 0130 the clear is missing = nothing cleared)
  let cleared = 0;
  const held = rows(await deps.db.from('ai_agent_notes').select('ref').eq('agent', 'dev').like('ref', DEV_PREFIX + '%').limit(500)).map((x) => String(x.ref))
    .filter((ref) => r.keep.some((k) => ref.startsWith(k)));
  const { data: c, error: ce } = await deps.db.rpc('ai_agent_note_clear', { p_agent: 'dev', p_prefix: DEV_PREFIX, p_keep: r.refs.concat(held) });
  if (!ce && typeof c === 'number') cleared = c;
  const value = { day: ctx.cairo.day, notes: n, cleared, unread_sources: r.keep };
  await deps.db.from('sync_state').upsert({ key: 'dev_check', value, updated_at: ctx.now }, { onConflict: 'key' });
  return value;
}
// the owner 18 Nov («تنظيف اتوماتيك للdatabase كل 48 ساعة للحاجة اللي ملهاش لازمة»): once every 48 hours the old logs, the expired
// links, the read alerts, the assistants' old notes, the deleted chats, the archived studio batches, the images tool's old files and
// the finished video jobs go (supabase/migrations/0132_auto_cleanup.sql has the rules). The files first through the Storage API, then
// the rows whose files went (data_cleanup checks each one again); a run that hit the limit goes on at the next tick. Before 0132 = nothing.
async function autoCleanup(deps: Deps, ctx: Ctx, kept?: Kept): Promise<Json | null> {
  const last = await keptRow(deps, kept, 'cleanup');
  if (!cleanupDue(ctx.nowMs, isObj(last?.data) ? last.data.value : null)) return null;
  const { data: plan, error } = await deps.db.rpc('cleanup_plan', { p_limit: CLEANUP_LIMIT });
  if (error) return null; // 0132 not applied yet
  const work = cleanupWork(plan, CLEANUP_LIMIT) as unknown as { buckets: Record<string, string[]>; rows: Json[]; full: boolean };
  const failed = new Set<string>(); let files = 0;
  for (const [bucket, list] of Object.entries(work.buckets)) {
    for (const part of chunks(list)) {
      try {
        const { error: re } = await deps.db.storage.from(bucket).remove(part);
        if (re) part.forEach((f: string) => failed.add(bucket + '/' + f)); else files += part.length;
      } catch { part.forEach((f: string) => failed.add(bucket + '/' + f)); }
    }
  }
  const ids = cleanupIds(work.rows, failed) as unknown as { studio: string[]; jobs: number[]; chats: string[] };
  const { data: counts, error: de } = await deps.db.rpc('data_cleanup', { p_studio: ids.studio, p_jobs: ids.jobs, p_chats: ids.chats });
  if (de) throw new Error('db data_cleanup ' + (de.code ?? ''));
  const value = { last_at: ctx.now, more: work.full, files, files_failed: failed.size, rows: isObj(counts) ? counts : {} };
  await deps.db.from('sync_state').upsert({ key: 'cleanup', value, updated_at: ctx.now }, { onConflict: 'key' });
  return value;
}
// P8 (0347): the design's own files — a customer's photo the design no longer names, and a print file whose design is gone — go the same
// road as every other file: the Storage API first (SQL may not delete an object), then the rows. A design that never left the cart and
// sat 90 days goes with them; one that took an order is never deleted (0346's trigger). Once every 48 hours, its own key in sync_state.
async function designCleanup(deps: Deps, ctx: Ctx, kept?: Kept): Promise<Json | null> {
  const last = await keptRow(deps, kept, 'design_cleanup');
  if (!cleanupDue(ctx.nowMs, isObj(last?.data) ? last.data.value : null)) return null;
  const { data: plan, error } = await deps.db.rpc('design_files_plan', { p_limit: CLEANUP_LIMIT });
  if (error) return null; // 0347 not applied yet
  const work = cleanupWork(plan, CLEANUP_LIMIT) as unknown as { buckets: Record<string, string[]>; rows: Json[]; full: boolean };
  const failed = new Set<string>(); let files = 0;
  for (const [bucket, list] of Object.entries(work.buckets)) {
    for (const part of chunks(list)) {
      try {
        const { error: re } = await deps.db.storage.from(bucket).remove(part);
        if (re) part.forEach((f: string) => failed.add(bucket + '/' + f)); else files += part.length;
      } catch { part.forEach((f: string) => failed.add(bucket + '/' + f)); }
    }
  }
  const rowsGone = (isObj(plan) && Array.isArray((plan as Json).designs) ? (plan as Json).designs : []).map(String)
    .filter((id: string) => ![...failed].some((f) => f.startsWith('design-print/' + id + '/')));
  const { data: counts, error: de } = await deps.db.rpc('design_files_done', { p_designs: rowsGone });
  if (de) throw new Error('db design_files_done ' + (de.code ?? ''));
  // the originals of what was printed long enough ago (0349): the row goes with its file, never before it
  const olds = (isObj(plan) && Array.isArray((plan as Json).originals) ? (plan as Json).originals : []).map(String).filter((f: string) => !failed.has('designs/' + f));
  if (olds.length) await deps.db.rpc('design_originals_done', { p_paths: olds });
  const value = { last_at: ctx.now, more: work.full, files, files_failed: failed.size, originals: olds.length, rows: isObj(counts) ? counts : {} };
  await deps.db.from('sync_state').upsert({ key: 'design_cleanup', value, updated_at: ctx.now }, { onConflict: 'key' });
  return value;
}
// Safwat 7 Dec («اخلي الصور تتمسح بعد اد ايه» → «3 ايام» — 0234): once an hour the incoming files of the chats past their days go —
// through the Storage API (SQL may not delete an object), then cs_media_expired_done lets their messages go of them (the message
// stays, with its text). Counts only in sync_state «cs_media_expire» — never a name. Before 0234 = nothing.
async function mediaExpire(deps: Deps, ctx: Ctx, kept?: Kept): Promise<Json | null> {
  const last = await keptRow(deps, kept, 'cs_media_expire');
  if (!mediaDue(ctx.nowMs, isObj(last?.data) ? last.data.value : null)) return null;
  const { data, error } = await deps.db.rpc('cs_media_expired', { p_limit: MEDIA_LIMIT });
  if (error) return null; // 0234 not applied yet
  // what the deleted messages left (Safwat 19 Dec — 0272): the files their hidden traces name, first. Before 0272 the function is
  // not there, and the run is as it was
  let left: string[] = [];
  try { const t = await deps.db.rpc('cs_media_trash', { p_limit: MEDIA_LIMIT }); if (!t.error) left = trashNames(t.data) as string[]; } catch { /* the next hour */ }
  const names = [...new Set([...left, ...(mediaNames(data) as string[])])];
  const removed: string[] = []; let failed = 0;
  for (const part of chunks(names)) {
    try {
      const { error: re } = await deps.db.storage.from('cs-media').remove(part);
      if (re) failed += part.length; else removed.push(...part);
    } catch { failed += part.length; }
  }
  let cleared = 0;
  if (removed.length) {
    const { data: n, error: de } = await deps.db.rpc('cs_media_expired_done', { p_names: removed });
    if (de) throw new Error('db cs_media_expired_done ' + (de.code ?? ''));
    cleared = Number(n) || 0;
  }
  const trash = left.filter((n) => removed.includes(n)).length;
  const value = { last_at: ctx.now, more: names.length >= MEDIA_LIMIT && failed === 0, files: removed.length, files_failed: failed, messages: cleared, ...(trash ? { trash } : {}) };
  await deps.db.from('sync_state').upsert({ key: 'cs_media_expire', value, updated_at: ctx.now }, { onConflict: 'key' });
  return names.length ? value : null;
}
// the admin's status: the last tick's counts and the rules' catalogue (the channels: the bell only for now — Safwat 24 Nov)
async function status(deps: Deps): Promise<Response> {
  const last = await deps.db.from('sync_state').select('value, updated_at').eq('key', 'notify').maybeSingle();
  const ctx = await context(deps); const g = gatesOf(ctx.notif);
  // the WhatsApp readiness (package report-01): the team's linked numbers, the template in force, and the recipients with no mobile
  // — ids, a name and a count, never a number and never an address. It is the answer to «ليه الرسالة ماجاتش؟» without a guess.
  let wa: Json | null = null;
  if (g.whatsapp) {
    const team = rows(await deps.db.from('cs_channels').select('id, name, audience, status, uses').limit(100))
      .filter((r) => audienceOf(r) === 'team' && r.status === 'connected' && doesUse(r, 'alerts')).map((r) => ({ id: String(r.id), name: String(r.name ?? r.id) }));
    wa = { team, template: waTemplateOf(ctx.notif), no_phone: ctx.members.filter((m) => !String(m.phone ?? '').trim()).length };
  }
  return json(200, { result: 'ok', last: isObj(last?.data) ? last.data.value ?? null : null, channels: ['bell'].concat(g.email ? ['email'] : [], g.whatsapp ? ['whatsapp'] : []), ...(wa ? { wa } : {}) });
}

// ---------------------------------------------------------------- auth + handler

async function adminOf(req: Request, deps: Deps): Promise<string | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const { data, error } = await deps.userDb(jwt).rpc('is_admin'); if (error || data !== true) return null;
  return await deps.userId(jwt);
}
async function syncAllowed(deps: Deps, secret: string) { const { data, error } = await deps.db.rpc('sync_secret_matches', { candidate: secret }); return !error && data === true; }

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method' });
  let parsed: unknown; try { parsed = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(parsed) ? parsed : {}; const action = typeof args.action === 'string' ? args.action : '';
  const syncSecret = req.headers.get('x-sync-secret');
  if (syncSecret && !req.headers.get('authorization')) {
    if ((action !== 'tick' && action !== 'backup_start') || !(await syncAllowed(deps, syncSecret))) return json(401, { error: 'unauthorized' });
    try { return action === 'backup_start' ? await backupNow(deps) : await tick(deps, { fast: typeof args.fast === 'string' ? args.fast : null }); } catch (e) { console.error('notify ' + action + ': ' + quiet(e)); return json(500, { error: 'failed' }); }
  }
  const admin = await adminOf(req, deps); if (!admin) return json(401, { error: 'unauthorized' });
  if (action !== 'tick' && action !== 'status' && action !== 'rules' && action !== 'backup_start') return json(400, { error: 'unknown_action' });
  try { return action === 'status' ? await status(deps) : action === 'rules' ? await rulesStatus(deps) : action === 'backup_start' ? await backupNow(deps) : await tick(deps, { dry: args.dry === true }); }
  catch (e) { console.error('notify ' + action + ': ' + quiet(e)); return json(500, { error: 'failed' }); }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return {
    env, db: service, now: () => new Date().toISOString(), fetch: globalThis.fetch,
    // GET /v1/models with the linked key, every page (the SDK's list iterates them) — ids only, nothing is written anywhere
    models: async (key) => { const ids: string[] = []; for await (const m of new Anthropic({ apiKey: key, timeout: 20_000, maxRetries: 1 }).models.list({ limit: 100 })) ids.push(String(m.id)); return ids; },
    // the same of OpenAI (GET /v1/models) and Gemini (GET v1beta/models) — the key in a header, ids only, nothing written anywhere
    otherModels: async (provider, key) => {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20_000);
      try {
        const res = provider === 'openai' ? await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + key }, signal: ctl.signal })
          : await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', { headers: { 'x-goog-api-key': key }, signal: ctl.signal });
        if (!res.ok) throw new Error('http ' + res.status);
        const j = await res.json();
        const list = provider === 'openai' ? j?.data : j?.models;
        return (Array.isArray(list) ? list : []).map((m: Json) => String(provider === 'openai' ? m?.id ?? '' : m?.name ?? '')).filter(Boolean);
      } finally { clearTimeout(t); }
    },
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
  };
}
if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
