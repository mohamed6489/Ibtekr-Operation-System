// cs-wa (phase 6.3 + 6.4, decisions 21–24): the door of the wa-bridge service (the WhatsApp numbers by QR) and of the campaigns' sending.
// Each number's kind is its own row's (0215 — the customers', the makers' or the team's — docs/superpowers/plans/2026-12-05-wa-three-kinds.md),
// and any number may sit on the bridge (0216 — its cs_channels.kind «qr»; every call names a number the row says is there).
//
// * The bridge (X-Bridge-Secret = WA_BRIDGE_SECRET, constant time; it never holds a service key):
//     channels        the numbers it runs a session for: every WhatsApp number whose kind is «qr» (it asks every minute)
//     state           its state per channel (qr + the QR as SVG / connecting / connected / logged_out / offline) → cs_wa_state +
//                     cs_channels; the answer carries the admin's command (logout) once; down_since = when a linked number left
//                     «connected» (the bell's faults — decision 5 of 2026-11-30-wa-orders.md)
//     inbound         a message on a customers' number, a makers' or a team's (by the number's kind), or an echo of one sent from the
//                     phone → the customer (by the normalised phone; a new one «channel» when missing), the maker (by phone, else the
//                     number's own thread) or the member (by phone, else the number's own thread) + the conversation (one per channel
//                     and phone) + the message (dedupe on WhatsApp's id); «إيقاف» on a customers' number = the customer opts out
//     media           the bytes of a picture / a voice note / a file of a message «inbound» took (6 Dec): kept once in the private
//                     bucket cs-media (inbound/<message id>.<ext>) by the type the bytes say, and the path on the message's row
//     history         the old conversations WhatsApp hands a newly linked device, in batches — only while the admin's ask stands
//                     (cs_wa_state.history, the last 7 / 30 / 90 days): each chat's conversation (a new one closed, at its first
//                     message's time) and its messages at their own time (meta.history — no unread, no waiting, nothing automatic)
//     receipt         delivered / read on our messages and campaign sends
//     outbox          the queued outgoing messages of the channel (claimed two minutes, so a restart never sends one twice); on a paced
//                     number one automatic message a call and none older than 12 hours (2026-11-30-wa-orders.md decision 3)
//     sent            the outcome of one (sent + WhatsApp's id, or failed + a code)
//     deleted         what was deleted on the phone (19 Dec — 0272): ours for everyone and anything «for me» are gone here too; the
//                     person's own delete marks his message, which stays. This number's messages only
//     revoked         how a «مسح لدى الجميع» a member asked ended («outbox» hands those beside the replies — `revokes`): done = the
//                     message is gone here too; not done = the ask ends «failed» with its code
//     campaign_next   the next campaign message of the number when «إعدادات منع الحظر» let it send now (the random gap, the rests, the
//                     hour's and the day's caps of the whole number, the hours — _shared/campaign-safety.js, 22 Dec) and the last look
//                     at the customer holds nothing (cs_campaign_gate); a due «مجدولة» becomes «شغالة», an emptied one «خلصت»; nothing
//                     while settings «cs».live.campaigns is off, nor on a number without the job (0285)
//     campaign_result the outcome of one send → the recipient and the campaign's figures; the automatic stop reads them
// * The admin (member JWT): wa_status (the states + the QR + where an ask for the old conversations stands), wa_logout { channel }
//   and wa_history { channel, days } (the ask: the number is unlinked, and what comes after the next scan is kept).
// No message text, phone or QR is ever logged; activity_log cs.wa.* carries the channel only.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import {
  askWordIn, codeOf, codeHashOf, CODE_MINUTES, messageOf, openOf, sealOf, wordHashOf,
} from '../_shared/store-code.js';
import { deletedPlan, parseDeleted, revokePlan, isCodeEcho, HISTORY_DAYS, MEDIA_EXT, MEDIA_MAX, SEG_OF, campaignText, downSince, historyState, isBridgeId, isHiddenExt, isOptOut, jidOfExternal, jidOfPhone, kindMeta, normPhone, mediaTypeOf, outboxPlan, parseHistory, parseInbound, parseMedia, parseState, sameSecret } from '../_shared/cs-wa.js';
import { arInboundSafe } from '../_shared/ar-run.ts';
import { REPLY_DAYS, RUNNING, SCHEDULED, UNCERTAIN, answered, carries, factsOf, figures, gate, holdBack, lostClaim, markAnswered, optOut, rules, safetyOf, stopFor } from '../_shared/campaign-run.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = { env: Record<string, string | undefined>; db: Db; now: () => string; userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null> };

const BRIDGE = ['channels', 'poke', 'state', 'inbound', 'codes', 'code_sent', 'media', 'history', 'receipt', 'outbox', 'sent', 'deleted', 'revoked', 'campaign_next', 'campaign_result'];
const ADMIN = ['wa_status', 'wa_logout', 'wa_history'];
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f-]{36}$/i;
const ms = (iso: unknown) => { const t = Date.parse(String(iso ?? '')); return Number.isFinite(t) ? t : null; };
const iso = (t: number) => new Date(t).toISOString();
const fail = (where: string, e: { code?: string } | null) => { throw new Error(where + ': ' + (e?.code ?? 'error')); };

async function live(deps: Deps): Promise<{ wa: boolean; campaigns: boolean }> {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'cs').maybeSingle();
  const l = isObj(data) && isObj(data.data) && isObj(data.data.live) ? data.data.live : {};
  return { wa: l.wa === true, campaigns: l.campaigns === true };
}

// ---------------------------------------------------------------- the numbers (0216)

// a number the bridge names: its row (kind, audience) when it is a WhatsApp number in cs_channels, else null — a number removed (or the
// orders' wa3, 0215) is refused. A number on Meta's Cloud API (kind «meta» — decision 26, 0043; any number since 0214) is
// cs-whatsapp's: the bridge neither feeds it nor sends from it, and its session there is logged out
type NumberRow = { id: string; kind: string; audience: string | null; status: string | null; number: string | null; since: string | null };
const toNumberRow = (data: Json): NumberRow => ({ id: String(data.id), kind: String(data.kind), audience: data.audience ?? null, status: data.status ?? null, number: data.number ?? null, since: data.since ?? null });
async function numberRow(deps: Deps, channel: unknown): Promise<NumberRow | null> {
  if (!isBridgeId(channel)) return null;
  const { data } = await deps.db.from('cs_channels').select('id, kind, audience, status, number, since').eq('id', channel).maybeSingle();
  return isObj(data) ? toNumberRow(data) : null;
}
// One call for what a handler reads one by one (the usage plan's decision 30 — 0305, 24 Dec: the bridge's calls were ≈ 41% of the
// server's requests on a working day): the answer; null = the call says «no such number»; undefined = the function is not there
// (before 0305) or the call failed — the separate reads then, as before
async function oneRead(deps: Deps, fn: string, args: Json): Promise<Json | null | undefined> {
  const { data, error } = await deps.db.rpc(fn, args);
  if (error) { if (!noFn(error)) console.error(`${fn} failed (${error.code ?? 'error'})`); return undefined; }
  return isObj(data) ? data : null;
}
// the numbers waiting for a scan (the usage plan's step 3 — docs/superpowers/plans/2026-12-14-usage-architecture.md decision 18, 23 Dec):
// a QR number nobody linked (or the admin unlinked) kept its session on the bridge all day — a new QR every ~20 s, each a «state» call
// of 4–5 database requests: three such numbers (wa5 and wa4 from 20 Dec, wa6 from 22 Dec) doubled the server's requests (≈ 55K → 110K
// a day) and the logs with them. Now a number whose last state is «qr» / «logged_out» leaves «channels» (the bridge ends its session,
// silently — no state, no reconnect) unless an admin looked at the numbers in the last WANT_MS (wa_status: the settings' WhatsApp cards
// and the QR popup ask it every few seconds); the first look after a quiet time pokes the bridge to read its list at once («n»), so the
// QR comes in seconds. A linked number (connected · connecting · offline) is never parked, nor any number when a read fails.
export const WANT_MS = 15 * 60000; const WANT_WRITE_MS = 60000; export const QR_FRESH_MS = 60000;
const WAITS_SCAN = new Set(['qr', 'logged_out']);
async function wantedAt(deps: Deps): Promise<number | null | undefined> {
  const { data, error } = await deps.db.from('sync_state').select('value').eq('key', 'wa_wanted').maybeSingle();
  if (error) return undefined; // unknown — nothing is parked on a failed read
  return isObj(data) && isObj(data.value) ? ms(data.value.at) : null;
}
// the admin looks at the numbers: kept a minute at a time; after a quiet time the bridge reads its list at once
async function markWanted(deps: Deps) {
  const now = ms(deps.now())!; const at = await wantedAt(deps);
  if (at === undefined || (at !== null && now - at < WANT_WRITE_MS)) return;
  const { error } = await deps.db.from('sync_state').upsert({ key: 'wa_wanted', value: { at: deps.now() }, updated_at: deps.now() }, { onConflict: 'key' });
  if (error) { console.error(`wa_wanted write failed (${error.code ?? 'error'})`); return; }
  if (at === null || now - at >= WANT_MS) { const { error: pe } = await deps.db.rpc('wa_poke', { p_ch: 'n' }); if (pe) console.error(`wa_poke failed (${pe.code ?? 'error'})`); }
}
// the numbers the bridge runs: every WhatsApp number whose kind is «qr» (a number turned to Meta, or removed, leaves the list — the
// bridge ends its session; one turned to QR joins it in a minute) — but one waiting for a scan only while an admin looks (above)
async function onChannels(deps: Deps) {
  const { data, error } = await deps.db.from('cs_channels').select('id, kind').eq('kind', 'qr');
  // a read that failed is no list (the security review of phase B): an empty answer would end every number the bridge runs
  if (error || !Array.isArray(data)) return json(503, { error: 'unavailable' });
  let ids = data.map((r: Json) => String(r.id)).filter((id: string) => isBridgeId(id)).sort((a: string, b: string) => Number(a.slice(2)) - Number(b.slice(2)));
  if (ids.length) {
    const [st, at] = await Promise.all([deps.db.from('cs_wa_state').select('channel, status').in('channel', ids), wantedAt(deps)]);
    const wanted = at === undefined || (at !== null && ms(deps.now())! - at < WANT_MS);
    if (!wanted && !st.error && Array.isArray(st.data)) {
      const waiting = new Set((st.data as Json[]).filter((r) => WAITS_SCAN.has(String(r.status))).map((r) => String(r.channel)));
      ids = ids.filter((id: string) => !waiting.has(id));
    }
  }
  const line = await liveLine(deps);
  return json(200, { result: 'ok', channels: ids, ...(line ? { live: line } : {}) });
}
// the instant line (0225 — Safwat 6 Dec «ما نخليه لحظي»): where the bridge listens for the database's «poke» instead of asking every
// 3 seconds — the project's Realtime address, its public (anon) key and the secret topic of cs_wa_poke. No row yet (before 0225), or
// an address / key this function was not given = no line, and the bridge asks every 3 s as before
async function liveLine(deps: Deps): Promise<{ url: string; key: string; topic: string } | null> {
  const url = String(deps.env.SUPABASE_URL ?? '').replace(/\/+$/, ''); const key = String(deps.env.SUPABASE_ANON_KEY ?? '');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url) || key.length < 20) return null;
  const { data, error } = await deps.db.from('cs_wa_poke').select('topic').maybeSingle();
  const topic = !error && isObj(data) ? String(data.topic ?? '') : '';
  return /^wa-[0-9a-f]{64}$/.test(topic) ? { url, key, topic } : null;
}
// the line's test: the bridge names a nonce, the database broadcasts it on the topic, and the bridge trusts the line only while its
// own nonce comes back — so a line that is joined but silent never slows a reply
async function onPoke(deps: Deps, b: Json) {
  if (typeof b.nonce !== 'string' || !/^[a-z0-9]{8,32}$/.test(b.nonce)) return json(400, { error: 'bad_request' });
  const { error } = await deps.db.rpc('wa_poke', { p_ch: 't:' + b.nonce });
  if (error) return json(503, { error: 'unavailable' });
  return json(200, { result: 'ok' });
}

// ---------------------------------------------------------------- state

// the usage plan's decision 22 (24 Dec): a connected number's heartbeat that changes nothing writes its state row only when the row is
// BEAT_FRESH_MS old — and the channel's row only when its status / number / since move (nothing reads that row's updated_at: the CS page
// and the settings page show neither). Decision 23: 9 minutes — a proven line beats every 5 minutes, so every second beat writes (the
// row at most ≈ 10 minutes old), a line back on its one-minute beat every 9 minutes; notify's «silent bridge» reads updated_at against
// 16 minutes (WA_SILENT_MS), the only reader of a connected row's age (the QR stays fresh by its own writes — every new QR is one).
const BEAT_FRESH_MS = 9 * 60_000;
async function onState(deps: Deps, b: Json) {
  const s = parseState(b); if (!s) return json(400, { error: 'bad_request' });
  // the number and its state row in one call (decision 30 — a linked number beats every 5 minutes); before 0305 the two reads
  const both = isBridgeId(s.channel) ? await oneRead(deps, 'cs_wa_state_read', { p_channel: s.channel }) : null;
  const num = both === undefined ? await numberRow(deps, s.channel) : both && isObj(both.num) ? toNumberRow(both.num) : null;
  if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  // deno-lint-ignore no-explicit-any
  const before: any = both !== undefined ? (both && isObj(both.state) ? both.state : null)
    : (await deps.db.from('cs_wa_state').select('status, command, down_since, history, qr_svg, phone, updated_at').eq('channel', s.channel).maybeSingle()).data;
  const command = isObj(before) && before.command ? String(before.command) : null; const was0 = isObj(before) ? String(before.status) : 'offline';
  const row: Json = { status: s.status, qr_svg: s.qr_svg, command: null, updated_at: deps.now(),
    down_since: downSince({ was: was0, before: isObj(before) ? before.down_since ?? null : null, status: s.status, nowIso: deps.now() }) };
  if (s.status === 'connected' && was0 !== 'connected') row.logout_at = null; // linked again: the admin's last unlink is over
  if (s.status === 'connected') row.phone = s.phone; else if (s.status === 'logged_out') row.phone = null;
  // the old conversations (the admin asked): linked again → they are coming; the answer says the days while the ask stands
  let hs = historyState(isObj(before) ? before.history : null, ms(deps.now())!);
  if (hs.state === 'asked' && s.status === 'connected' && was0 !== 'connected') { row.history = { ...before.history, state: 'loading', linked_at: deps.now(), at: deps.now() }; hs = { wanted: hs.wanted, state: 'loading' }; }
  // a number turned to QR has its row from cs_wa_number_kind (0216); one the bridge reaches first gets it here
  const same = isObj(before) && s.status === 'connected' && was0 === 'connected' && !command && !row.history
    && (before.phone ?? null) === (row.phone ?? null) && (before.qr_svg ?? null) === (row.qr_svg ?? null) && (before.down_since ?? null) === (row.down_since ?? null);
  const fresh = same && ms(deps.now())! - (ms(before.updated_at) ?? 0) < BEAT_FRESH_MS;
  if (!fresh) {
    const { error } = isObj(before) ? await deps.db.from('cs_wa_state').update(row).eq('channel', s.channel) : await deps.db.from('cs_wa_state').insert({ channel: s.channel, ...row });
    if (error) fail('cs_wa_state', error);
  }
  if (num.kind === 'meta') return json(200, { result: 'ok', command: command ?? 'logout' }); // decision 26: a number on the Cloud API — the bridge's session goes
  const was = isObj(before) ? String(before.status) : 'offline';
  const chan = s.status === 'connected' ? 'connected' : s.status === 'offline' && was === 'connected' ? 'error' : 'disconnected';
  const patch: Json = { status: chan, updated_at: deps.now() };
  if (s.status === 'connected') { patch.number = s.phone; if (was !== 'connected') patch.since = deps.now(); }
  if (s.status === 'logged_out') { patch.number = null; patch.since = null; }
  const stored: Json = { status: num.status, number: num.number, since: num.since };
  if (Object.keys(patch).some((k) => k !== 'updated_at' && (patch[k] ?? null) !== (stored[k] ?? null))) await deps.db.from('cs_channels').update(patch).eq('id', s.channel);
  // unlinked — by the admin, or by WhatsApp itself: the campaigns running on it stop, with why. They never go on by themselves from
  // whatever is linked there next (22 Dec — the page had promised «فصل القناة» stops them)
  if (s.status === 'logged_out' && was !== 'logged_out') {
    const { data: runs } = await deps.db.from('cs_campaigns').select('id').eq('channel', s.channel).eq('status', RUNNING);
    if (Array.isArray(runs) && runs.length) { const safety = await safetyOf(deps.db); for (const k of runs) await stopFor(deps.db, String(k.id), 'logged_out', safety); }
  }
  return json(200, { result: 'ok', command, history: hs.wanted });
}

// ---------------------------------------------------------------- inbound

async function customerByPhone(deps: Deps, phone: string, name: string | null): Promise<string> {
  const { data: had } = await deps.db.from('cs_customers').select('id, merged_into').eq('phone', phone).maybeSingle();
  if (isObj(had)) return String(had.merged_into || had.id);
  const { data: made, error } = await deps.db.from('cs_customers').insert({ phone, name: name || 'عميل واتساب', created_from: 'channel', source: 'واتساب', created_by: null, created_at: deps.now() }).select('id').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_customers').select('id, merged_into').eq('phone', phone).maybeSingle(); if (isObj(again)) return String(again.merged_into || again.id); }
  if (error || !isObj(made)) fail('cs_customers', error);
  await deps.db.from('cs_contacts').insert({ customer_id: made.id, platform: 'whatsapp', external_id: phone, handle: name, created_at: deps.now() });
  return String(made.id);
}
async function vendorByPhone(deps: Deps, phone: string): Promise<string | null> {
  const { data } = await deps.db.from('vendors').select('id, phone, alt_phone');
  const v = (Array.isArray(data) ? data : []).find((r: Json) => normPhone(r.phone) === phone || (r.alt_phone && normPhone(r.alt_phone) === phone));
  return v ? String(v.id) : null;
}
// a team's number (0215): the member by the phone on his profile — an active one first
async function memberByPhone(deps: Deps, phone: string): Promise<string | null> {
  const { data } = await deps.db.from('profiles').select('id, phone, status');
  const L = (Array.isArray(data) ? data : []).filter((r: Json) => r.phone && normPhone(r.phone) === phone);
  const m = L.find((r: Json) => r.status === 'active') ?? L[0];
  return m ? String(m.id) : null;
}
// `party`: who the thread already names (its customer / maker / member and its handle) as it was read — a «take its X since» that
// would change nothing is not sent (decision 30: on every message, in or ours from the phone); unknown = sent as before
type Thread = { id: string; status: string; fresh: boolean; party?: Json };
async function conversation(deps: Deps, row: Json, made0?: { status: string; at: string }): Promise<Thread> {
  const { data: found } = await deps.db.from('cs_conversations').select('id, status, customer_id, vendor_id, member_id, handle').eq('channel', row.channel).eq('external_id', row.external_id).maybeSingle();
  if (isObj(found)) return { id: String(found.id), status: String(found.status), fresh: false, party: found };
  // a thread a member opened by hand has no external id yet: the person's first message takes that thread, not a second one
  // (5 Dec — a maker's reply landed in a new thread beside the one it answered)
  const party: [string, unknown] | null = row.vendor_id ? ['vendor_id', row.vendor_id] : row.member_id ? ['member_id', row.member_id] : row.customer_id ? ['customer_id', row.customer_id] : null;
  if (party) {
    const { data: open } = await deps.db.from('cs_conversations').select('id, status').eq('channel', row.channel).eq('seg', row.seg).eq(party[0], party[1]).is('external_id', null).order('created_at', { ascending: false }).limit(1);
    const mine = Array.isArray(open) && isObj(open[0]) ? open[0] : null;
    if (mine) {
      const { error: e1 } = await deps.db.from('cs_conversations').update({ external_id: row.external_id }).eq('id', mine.id).is('external_id', null);
      if (!e1) return { id: String(mine.id), status: String(mine.status), fresh: false, party: { [party[0]]: party[1] } };
    }
  }
  // made0 (the old conversations): a new thread is closed, at its first message's time
  const { data: made, error } = await deps.db.from('cs_conversations').insert({ ...row, status: made0?.status ?? 'جديدة', created_by: null, created_at: made0?.at ?? deps.now(), updated_at: made0?.at ?? deps.now() }).select('id, status').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, status').eq('channel', row.channel).eq('external_id', row.external_id).maybeSingle(); if (isObj(again)) return { id: String(again.id), status: String(again.status), fresh: false }; }
  if (error || !isObj(made)) fail('cs_conversations', error);
  return { id: String(made.id), status: made0?.status ?? 'جديدة', fresh: true, party: row };
}
// a thread names that already (its value as read) — the update «take it since» would change nothing
const hasParty = (t: Thread, col: string) => !!(t.party && t.party[col]);
// the kind of a number's conversations (0214 / 0215): its own audience in cs_channels (the admin changes it — the old ones move with it),
// the bridge's default when the row says nothing
// — read with the number's row itself (usage plan decision 22: a second read of the same row on every outbox / inbound)
function audienceOf(num: NumberRow): 'customers' | 'vendors' | 'team' {
  const a = num.audience;
  return a === 'vendors' || a === 'customers' || a === 'team' ? a : SEG_OF[num.id as keyof typeof SEG_OF] === 'vendors' ? 'vendors' : 'customers';
}
// A picture / a voice note / a file of a message «inbound» already took (Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»): the
// bytes the bridge downloaded from WhatsApp, kept once in the private bucket cs-media as inbound/<message id>.<ext> — the path the
// inbox may sign for a member who sees the thread (cs_media_visible, 0064). The type is what the bytes say; a type we do not keep, a
// message of another number, one that is not a person's incoming message: nothing is stored. Never logged, never in a row but its path.
const MEDIA_BUCKET = 'cs-media';
const COPY_MS = 120000; const COPY_SKEW_MS = 5000; // the HD copy follows its picture within seconds
async function onMedia(deps: Deps, b: Json) {
  const m = parseMedia(b); if (!m) return json(400, { error: 'bad_request' });
  const num = await numberRow(deps, m.channel); if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  if (num.kind === 'meta') return json(200, { result: 'ignored', reason: 'cloud_channel' });
  const { data: row } = await deps.db.from('cs_messages').select('id, conversation_id, kind, meta').eq('external_id', m.id).maybeSingle();
  if (!isObj(row) || row.kind !== 'in') return json(200, { result: 'ignored', reason: 'no_message' });
  const { data: conv } = await deps.db.from('cs_conversations').select('id, channel').eq('id', row.conversation_id).maybeSingle();
  if (!isObj(conv) || conv.channel !== m.channel) return json(200, { result: 'ignored', reason: 'no_message' });
  const meta = isObj(row.meta) ? row.meta : {};
  // kept once. The HD copy of a picture («replace», bridge 1.2.3) is kept BESIDE the light file — inbound/<message id>.hd.<ext>,
  // meta.hd_path — once; the first file is never overwritten or removed (what the sender first sent stays on record)
  const had = typeof meta.media_path === 'string' && meta.media_path ? meta.media_path : null;
  const beside = m.replace && !!had;
  if (had && (!beside || (typeof meta.hd_path === 'string' && meta.hd_path))) return json(200, { result: 'ok', kind: 'duplicate' });
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0)); } catch { return json(400, { error: 'bad_request', field: 'data' }); }
  if (bytes.length > MEDIA_MAX) return json(413, { error: 'too_large' });
  const type = mediaTypeOf(bytes, m.mime);
  if (!type) return json(200, { result: 'ignored', reason: 'type' });
  if (beside && type.split('/')[0] !== String(meta.mime ?? '').split('/')[0]) return json(200, { result: 'ignored', reason: 'type' }); // a picture's copy is a picture
  const path = 'inbound/' + String(row.id) + (beside ? '.hd.' : '.') + MEDIA_EXT[type as keyof typeof MEDIA_EXT];
  const up = await deps.db.storage.from(MEDIA_BUCKET).upload(path, bytes, { contentType: type, upsert: true });
  if (up.error) return json(500, { error: 'failed' });
  const { error } = await deps.db.from('cs_messages').update({ meta: beside ? { ...meta, hd_path: path, hd_mime: type } : { ...meta, media_path: path, mime: type } }).eq('id', row.id);
  if (error) fail('cs_messages', error);
  return json(200, { result: 'ok', type });
}
const ANSWERED = 'مستنية العميل'; // the thread's status once we wrote last
// did the person write at that moment or after it (WhatsApp's own times, to the second)? A read that failed counts as «yes»: the
// thread is not moved on what is not known (the reply's row is kept either way — a 500 here would only have the bridge tell it again)
async function wroteSince(deps: Deps, convId: string, at: string): Promise<boolean> {
  const { data, error } = await deps.db.from('cs_messages').select('id').eq('conversation_id', convId).eq('kind', 'in').gte('created_at', at).limit(1);
  return !!error || (Array.isArray(data) && data.length > 0);
}
// A campaign's message among the conversations (22 Dec — 2026-12-22-campaign-safety.md decision 9). The phone tells back every message its
// number sends, and one of a campaign was kept as a reply typed on the phone: a customer waiting for us left «مستنية ردنا», the
// auto-reply went quiet, and each receiver would have got a thread of his own. It is «رسالة حملة» now (an automatic row).
//   campaignEcho    the recipient a message of ours is, or null. Its text always carries «إيقاف», so nothing else is looked for. Known by
//                   WhatsApp's id once campaign_result named it; before that, the one handed over to that phone minutes ago with that very
//                   text — something typed on the phone to the same person meanwhile is not it
//   keepCampaign    kept in the customer's thread on this number when he has one; with none, no thread is made …
//   campaignBefore  … until he answers: then it goes before his answer, at its own time
const ECHO_MS = 10 * 60 * 1000; const flat = (t: unknown) => String(t ?? '').replace(/\s+/g, ' ').trim();
async function campaignEcho(deps: Deps, ev: Json): Promise<{ id: number; campaign: string } | null> {
  if (!ev.phone || !/إيقاف/.test(ev.text)) return null;
  const { data } = await deps.db.from('cs_campaign_recipients').select('id, campaign_id, customer_id, status, error, wa_id, claimed_at').eq('phone', ev.phone).order('id', { ascending: false }).limit(10);
  const L: Json[] = Array.isArray(data) ? data : []; const nowMs = ms(deps.now())!;
  const known = L.find((r) => r.wa_id === ev.id);
  const r = known ?? L.find((x) => !x.wa_id && (x.status === 'queued' || x.error === UNCERTAIN) && ms(x.claimed_at) != null && nowMs - ms(x.claimed_at)! < ECHO_MS);
  if (!r) return null;
  const { data: k } = await deps.db.from('cs_campaigns').select('id, channel, body, discount_code').eq('id', r.campaign_id).maybeSingle();
  if (!isObj(k) || k.channel !== ev.channel) return null;
  if (!known) {
    if (flat(await campaignWords(deps, k, r.customer_id)) !== flat(ev.text)) return null;
    // it went: the id is kept, and one given up as «uncertain» counts as sent after all
    await deps.db.from('cs_campaign_recipients').update({ wa_id: ev.id, ...(r.error === UNCERTAIN ? { status: 'sent', error: null } : {}) }).eq('id', r.id).is('wa_id', null);
  }
  return { id: Number(r.id), campaign: String(k.id) };
}
async function campaignWords(deps: Deps, k: Json, customer: unknown): Promise<string> {
  const { data: cu } = customer ? await deps.db.from('cs_customers').select('name').eq('id', customer).maybeSingle() : { data: null };
  return campaignText(k.body, { name: isObj(cu) ? cu.name : null, code: k.discount_code });
}
const campaignRow = (convId: string, text: string, id: string | null, at: string, campaign: string, recipient: number, delivery: string) =>
  ({ conversation_id: convId, kind: 'auto', text, author: null, external_id: id, delivery, meta: { campaign_id: campaign, recipient_id: recipient, kind: 'text' }, created_at: at });
async function keepCampaign(deps: Deps, ev: Json, camp: { id: number; campaign: string }, at: string) {
  const { data: conv } = await deps.db.from('cs_conversations').select('id').eq('channel', ev.channel).eq('external_id', ev.phone).maybeSingle();
  if (isObj(conv)) {
    const { error } = await deps.db.from('cs_messages').insert(campaignRow(String(conv.id), ev.text, ev.id, at, camp.campaign, camp.id, 'sent'));
    if (error && error.code !== '23505') fail('cs_messages', error);
  }
  return json(200, { result: 'ok', kind: 'campaign' });
}
async function campaignBefore(deps: Deps, convId: string, channel: string, r: Json, customer: string) {
  if (r.wa_id) { const { data: had } = await deps.db.from('cs_messages').select('id').eq('external_id', r.wa_id).maybeSingle(); if (isObj(had)) return; }
  const { data: k } = await deps.db.from('cs_campaigns').select('id, channel, body, discount_code').eq('id', r.campaign_id).maybeSingle();
  if (!isObj(k) || k.channel !== channel) return; // sent from another number: that number's thread
  const { error } = await deps.db.from('cs_messages').insert(campaignRow(convId, await campaignWords(deps, k, customer), r.wa_id ?? null, String(r.at), String(k.id), Number(r.id), 'read'));
  if (error && error.code !== '23505') fail('cs_messages', error);
}
// ---------------------------------------------------------------- the sign-in code (SF-019 — the shop's login)
// A word that comes back («دخول <الكلمة>») is answered by a new code on the same row, and the codes' loop sends it to
// that number — one reply per word, and the message opens no thread, no customer and no inbox row. Our own code coming
// back is not a reply at all: it is dropped here, the way the bridge drops it by id.

/** The shop's two secrets for the codes, or null: without them nothing is claimed and nothing is unsealed. */
function codeSecrets(deps: Deps): { secret: string; seal: string } | null {
  const secret = (deps.env.STORE_CODE_SECRET ?? '').trim();
  const seal = (deps.env.STORE_SEAL_SECRET ?? '').trim();
  return secret && seal ? { secret, seal } : null;
}

/** «دخول <الكلمة>»: a new code on the row that word belongs to, when the number asking is the row's own. */
async function answerWord(deps: Deps, ev: { phone: string | null; text: string }, word: string): Promise<Response> {
  const keys = codeSecrets(deps);
  if (!keys) return json(200, { result: 'ignored', reason: 'no_secret' });
  const wordHash = await wordHashOf(keys.secret, word);
  const { data: row } = await deps.db.rpc('shop_code_asked', { p_word_hash: wordHash });
  if (!isObj(row)) return json(200, { result: 'ignored', reason: 'no_word' });
  // the ask only answers its own number: a word forwarded to someone else's chat makes no code for them
  if (normPhone(row.phone) !== normPhone(ev.phone)) return json(200, { result: 'ignored', reason: 'other_phone' });
  const code = codeOf();
  await deps.db.rpc('shop_code_word', {
    p_word_hash: wordHash,
    p_code_hash: await codeHashOf(keys.secret, row.id, code),
    p_sealed: await sealOf(keys.seal, row.id, code),
    p_minutes: CODE_MINUTES,
  });
  return json(200, { result: 'ok', reason: 'word' });
}

/** One claimed row as the bridge takes it: the code opened from its seal and the text built now, never stored. */
async function codeItemOf(keys: { seal: string }, row: Json): Promise<Json | null> {
  const code = await openOf(keys.seal, row.id, row.sealed);
  const jid = jidOfPhone(row.phone);
  if (!code || !jid) return null;
  return { id: row.id, jid, text: messageOf(row.lang === 'ar' ? 'ar' : 'en', code) };
}

/** The codes a number waits for: each row is claimed here, and a row that cannot be opened is told failed. */
async function onCodes(deps: Deps, body: Json) {
  const num = await numberRow(deps, body.channel);
  if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  const keys = codeSecrets(deps);
  if (num.kind !== 'qr' || !keys) return json(200, { result: 'ok', items: [] });
  const { data } = await deps.db.rpc('shop_code_claim', { p_most: 5 });
  const items: Json[] = [];
  for (const row of Array.isArray(data) ? data : []) {
    const item = await codeItemOf(keys, row);
    if (!item) {
      await deps.db.rpc('shop_code_sent', { p_id: row.id, p_ok: false, p_channel: num.id });
      continue;
    }
    items.push(item);
  }
  return json(200, { result: 'ok', items });
}

/** How one code ended: sent, or failed — and the sealed code is dropped either way. */
async function onCodeSent(deps: Deps, body: Json) {
  const id = typeof body.id === 'string' && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  if (!id) return json(400, { error: 'bad_request', field: 'id' });
  const num = await numberRow(deps, body.channel);
  await deps.db.rpc('shop_code_sent', { p_id: id, p_ok: body.ok === true, p_channel: num ? num.id : null });
  return json(200, { result: 'ok' });
}

async function onInbound(deps: Deps, b: Json) {
  const ev = parseInbound(b); if (!ev) return json(400, { error: 'bad_request' });
  const num = await numberRow(deps, ev.channel); if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  if (num.kind === 'meta') return json(200, { result: 'ignored', reason: 'cloud_channel' });
  // our own sign-in code coming back is not a message: no thread, no inbox row (SF-019)
  if (ev.fromMe && isCodeEcho(ev.text)) return json(200, { result: 'ignored', reason: 'code_echo' });
  // «دخول <الكلمة>» is caught before anything is looked up: it opens nothing, and it is answered once per word
  const loginWord = ev.fromMe ? null : askWordIn(ev.text);
  if (loginWord && ev.phone) return await answerWord(deps, ev, loginWord);
  const at = ev.at != null ? iso(ev.at) : deps.now();
  let conv: Thread; let customerId: string | null = null;
  // a customers' number: the customer, his thread and whether a campaign reached him, in one call (decision 30 — 0305); undefined =
  // the separate reads as before
  let thread: Json | null | undefined;
  const aud = audienceOf(num);
  const camp = ev.fromMe && aud === 'customers' ? await campaignEcho(deps, ev) : null;
  if (camp) return await keepCampaign(deps, ev, camp, at); // a campaign's message told back: no thread is opened or moved for it
  const who = ev.fromMe ? null : ev.name; // the person's WhatsApp name — all a hidden id shows of him
  // a thread our own phone starts (we wrote first to a number with none) is answered from its first row — nobody waits for us there
  const ours = ev.fromMe ? { status: ANSWERED, at: deps.now() } : undefined;
  if (!ev.phone) { // a hidden id (no phone reaches a linked device): the id's own thread on the number's side — no customer, maker or member is guessed
    conv = await conversation(deps, { seg: aud, platform: 'whatsapp', channel: ev.channel, external_id: ev.hidden, handle: who }, ours);
    if (who && !hasParty(conv, 'handle')) await deps.db.from('cs_conversations').update({ handle: who }).eq('id', conv.id).is('handle', null);
  } else if (aud === 'customers') { // a customers' number by QR
    thread = await oneRead(deps, 'cs_wa_thread', { p_channel: ev.channel, p_phone: ev.phone, p_since: iso(ms(deps.now())! - REPLY_DAYS * 864e5) });
    customerId = thread && thread.customer ? String(thread.customer) : await customerByPhone(deps, ev.phone, ev.fromMe ? null : ev.name);
    conv = thread && isObj(thread.conv) ? { id: String(thread.conv.id), status: String(thread.conv.status), fresh: false, party: thread.conv }
      : await conversation(deps, { seg: 'customers', platform: 'whatsapp', channel: ev.channel, customer_id: customerId, external_id: ev.phone, handle: null }, ours);
    if (!hasParty(conv, 'customer_id')) await deps.db.from('cs_conversations').update({ customer_id: customerId }).eq('id', conv.id).is('customer_id', null); // a thread a member opened by the number (0220): its customer since
  } else if (aud === 'team') { // a team's number (0215): the member by the number, else the number's own thread — the admin's to read
    const memberId = await memberByPhone(deps, ev.phone);
    conv = await conversation(deps, { seg: 'team', platform: 'whatsapp', channel: ev.channel, member_id: memberId, external_id: ev.phone, handle: memberId || ev.fromMe ? null : ev.name }, ours);
    if (memberId && !hasParty(conv, 'member_id')) await deps.db.from('cs_conversations').update({ member_id: memberId }).eq('id', conv.id).is('member_id', null); // registered since: the thread takes its member
  } else { // the makers' number: the maker by the number, else the number's own thread (0214 — Safwat «تظهر برقمه»)
    const vendorId = await vendorByPhone(deps, ev.phone);
    conv = await conversation(deps, { seg: 'vendors', platform: 'whatsapp', channel: ev.channel, vendor_id: vendorId, external_id: ev.phone, handle: vendorId || ev.fromMe ? null : ev.name }, ours);
    if (vendorId && !hasParty(conv, 'vendor_id')) await deps.db.from('cs_conversations').update({ vendor_id: vendorId }).eq('id', conv.id).is('vendor_id', null); // registered since: the thread takes its maker
  }
  // Another copy of a message this thread already has (Safwat 7 Dec «الصورة اتكررت مرتين و انا بعتها مرة واحدة» — WhatsApp sends
  // a picture light, then its HD copy as a message of its own): no second message, no second answer of the auto-reply. The bridge
  // then hands the copy's file to sit beside the first one («media» with replace). «of» is what the sender's phone says, so it
  // counts only as WhatsApp itself does it: the same thread, direction and kind, the same caption, within COPY_MS of the first —
  // anything else is its own message, and nothing of the first is ever removed
  if (ev.of && (ev.kind === 'image' || ev.kind === 'video')) {
    const { data: first } = await deps.db.from('cs_messages').select('id, conversation_id, kind, text, meta, created_at').eq('external_id', ev.of).maybeSingle();
    // the copy of a picture that was deleted here (0272 — its row is a hidden trace now): it does not come back as a new message
    if (isObj(first) && first.kind === 'gone' && first.conversation_id === conv.id) return json(200, { result: 'ok', kind: 'duplicate' });
    const gap = isObj(first) ? Date.parse(at) - Date.parse(String(first.created_at ?? '')) : NaN;
    if (isObj(first) && first.conversation_id === conv.id && first.kind === (ev.fromMe ? 'out' : 'in') && isObj(first.meta) && first.meta.kind === ev.kind
      && first.text === ev.text && gap >= -COPY_SKEW_MS && gap <= COPY_MS) return json(200, { result: 'ok', kind: 'copy', id: ev.of });
  }
  if (ev.fromMe) { // sent from the phone itself, or the echo of our own send: our claimed row with that text takes the id
    // (an automatic row too — 19 Dec: its echo can come before its «sent»; taken here it is no second row and no reply of a person)
    const { data: mine } = await deps.db.from('cs_messages').select('id').eq('conversation_id', conv.id).in('kind', ['out', 'auto']).eq('text', ev.text).is('external_id', null).not('claimed_at', 'is', null).limit(1);
    if (Array.isArray(mine) && isObj(mine[0])) { await deps.db.from('cs_messages').update({ external_id: ev.id, delivery: 'sent' }).eq('id', mine[0].id); return json(200, { result: 'ok', kind: 'own' }); }
    const { error } = await deps.db.from('cs_messages').insert({ conversation_id: conv.id, kind: 'out', text: ev.text, author: null, external_id: ev.id, delivery: 'sent', meta: { echo: true, ...kindMeta(ev) }, created_at: at });
    if (error?.code === '23505') return json(200, { result: 'ok', kind: 'echo' }); // known already (our own send after its «sent», or told twice): nothing moves
    if (error) fail('cs_messages', error);
    // Safwat 19 Dec «اعمل التصليحين» (2026-12-19-wa1-qr.md decision 10 — the customers' number moved to the QR and the team answers
    // from the phone): a reply written on the phone answers the thread as one from the system does, and as a Meta number's echo
    // does (cs-whatsapp onEcho) — it was left «مستنية ردنا», so the inbox's list of the unanswered grew with answered chats. Not a
    // closed thread, and not while the customer's own message is as new as the reply or newer (an old reply told late — the
    // bridge back after a break): his message still waits for us
    if (!conv.fresh && conv.status !== ANSWERED && conv.status !== 'اتحلت' && !(await wroteSince(deps, conv.id, at))) {
      await deps.db.from('cs_conversations').update({ status: ANSWERED, snoozed_until: null, updated_at: deps.now() }).eq('id', conv.id).in('status', ['جديدة', 'مستنية ردنا', 'مؤجلة']);
    }
    return json(200, { result: 'ok', kind: 'echo' });
  }
  const { error } = await deps.db.from('cs_messages').insert({ conversation_id: conv.id, kind: 'in', text: ev.text, author: null, external_id: ev.id, delivery: null, meta: kindMeta(ev), created_at: at });
  if (error?.code === '23505') return json(200, { result: 'ok', kind: 'duplicate' });
  if (error) fail('cs_messages', error);
  // «إيقاف» (22 Dec) asks for silence: his thread is not one that waits for us (a new one is closed, another stays as it was) and the
  // auto-reply does not answer it — its menu after a «no» is what gets a number reported
  const stop = customerId != null && isOptOut(ev.text);
  const next = stop ? (conv.fresh ? 'اتحلت' : conv.status) : conv.fresh ? 'جديدة' : 'مستنية ردنا';
  if (next !== conv.status) await deps.db.from('cs_conversations').update({ status: next, snoozed_until: null, updated_at: deps.now() }).eq('id', conv.id);
  if (customerId) {
    // a message within three days of a campaign's is its answer: marked on its recipient, with the campaign's message before it when the
    // thread did not hold it; «إيقاف» stops the campaigns for this customer and counts against the one he answers. Before the auto-reply,
    // which waits its own time first (22 Dec: the «no» was written after it)
    // (the one call said whether any campaign message reached him in those days: none = nothing to read — a customer it did not
    // know is a new one, with none)
    const hits = !thread || (thread.hits === true && thread.customer) ? await answered(deps.db, customerId, deps.now()) : [];
    if (hits.length) await campaignBefore(deps, conv.id, ev.channel, hits[0], customerId);
    if (stop) await optOut(deps.db, customerId, conv.id, deps.now());
    await markAnswered(deps.db, hits, ev.text, stop);
    if (stop) return json(200, { result: 'ok', kind: 'in' });
  }
  await arInboundSafe(deps, { conversationId: conv.id, channel: ev.channel, text: ev.text, messageId: ev.id ? String(ev.id) : null }); // «الرد الآلي» (2026-12-06-autoreply-live.md phase 3)
  return json(200, { result: 'ok', kind: 'in' });
}

// ---------------------------------------------------------------- the old conversations (history)

// one batch of what WhatsApp handed the newly linked device — only while the admin's ask stands (409 otherwise: the bridge stops).
// Per chat: its conversation as «inbound» finds it (a new one closed, at its first message's time), then the messages not kept yet
// at their own time (meta.history: 0043's touch leaves unread / waiting alone). Nothing automatic follows: no reply, no opt-out, no
// campaign mark. The ask's row counts what was kept.
async function onHistory(deps: Deps, b: Json) {
  const ev = parseHistory(b); if (!ev) return json(400, { error: 'bad_request' });
  const num = await numberRow(deps, ev.channel); if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  if (num.kind !== 'qr') return json(409, { error: 'not_wanted' });
  const { data: st } = await deps.db.from('cs_wa_state').select('history').eq('channel', ev.channel).maybeSingle();
  const h: Json | null = isObj(st) && isObj(st.history) ? st.history : null; const nowMs = ms(deps.now())!;
  const hs = historyState(h, nowMs);
  if (!h || !hs.wanted) return json(409, { error: 'not_wanted' });
  const since = (ms(h.asked_at) ?? nowMs) - hs.wanted * 864e5;
  const aud = audienceOf(num);
  const byChat = new Map<string, Json[]>();
  for (const it of ev.items as Json[]) { if (it.at < since || it.at > nowMs + 864e5) continue; if (!byChat.has(it.ext)) byChat.set(it.ext, []); byChat.get(it.ext)!.push(it); }
  let kept = 0; let chats = 0;
  for (const [ext, list] of byChat) {
    list.sort((x, y) => x.at - y.at);
    const first = list[0]; const name = (list.find((x) => !x.fromMe && x.name) ?? list.find((x) => x.name) ?? {}).name ?? null;
    const made0 = { status: 'اتحلت', at: iso(first.at) };
    let conv: { id: string; status: string; fresh: boolean };
    if (!first.phone) conv = await conversation(deps, { seg: aud, platform: 'whatsapp', channel: ev.channel, external_id: ext, handle: name }, made0);
    else if (aud === 'customers') {
      const customerId = await customerByPhone(deps, first.phone, name);
      conv = await conversation(deps, { seg: 'customers', platform: 'whatsapp', channel: ev.channel, customer_id: customerId, external_id: ext, handle: null }, made0);
      await deps.db.from('cs_conversations').update({ customer_id: customerId }).eq('id', conv.id).is('customer_id', null);
    } else if (aud === 'team') {
      const memberId = await memberByPhone(deps, first.phone);
      conv = await conversation(deps, { seg: 'team', platform: 'whatsapp', channel: ev.channel, member_id: memberId, external_id: ext, handle: memberId ? null : name }, made0);
    } else {
      const vendorId = await vendorByPhone(deps, first.phone);
      conv = await conversation(deps, { seg: 'vendors', platform: 'whatsapp', channel: ev.channel, vendor_id: vendorId, external_id: ext, handle: vendorId ? null : name }, made0);
    }
    if (conv.fresh) chats += 1;
    const { data: had } = await deps.db.from('cs_messages').select('external_id').in('external_id', list.map((x) => x.id));
    const known = new Set((Array.isArray(had) ? had : []).map((r: Json) => String(r.external_id)));
    const rows = list.filter((x) => !known.has(x.id)).map((x) => ({ conversation_id: conv.id, kind: x.fromMe ? 'out' : 'in', text: x.text, author: null, external_id: x.id, delivery: x.fromMe ? 'sent' : null, meta: { history: true, kind: x.kind }, created_at: iso(x.at) }));
    if (!rows.length) continue;
    const { error } = await deps.db.from('cs_messages').insert(rows);
    if (!error) { kept += rows.length; continue; }
    if (error.code !== '23505') fail('cs_messages', error);
    for (const r of rows) { const { error: e1 } = await deps.db.from('cs_messages').insert(r); if (!e1) kept += 1; else if (e1.code !== '23505') fail('cs_messages', e1); } // a message that came live in the same moment
  }
  const next: Json = { ...h, state: ev.done ? 'done' : 'loading', at: deps.now(), count: (Number(h.count) || 0) + kept, chats: (Number(h.chats) || 0) + chats, ...(ev.done ? { done_at: deps.now() } : {}) };
  await deps.db.from('cs_wa_state').update({ history: next }).eq('channel', ev.channel);
  return json(200, { result: 'ok', kept, chats });
}

// ---------------------------------------------------------------- receipts, outbox, sent

async function onReceipt(deps: Deps, b: Json) {
  const ids = Array.isArray(b.ids) ? b.ids.filter((x: unknown) => typeof x === 'string' && /^[A-Za-z0-9_.:-]{4,200}$/.test(x)).slice(0, 100) : [];
  const to = b.status === 'read' ? 'read' : b.status === 'delivered' ? 'delivered' : null;
  if (!ids.length || !to || !isBridgeId(b.channel)) return json(400, { error: 'bad_request' });
  // the number, the messages and the campaigns' recipients in one call (decision 30 — ≈ 2 receipts a message we send); before 0305
  // the three requests
  const one = await oneRead(deps, 'cs_wa_receipt', { p_channel: b.channel, p_ids: ids, p_status: to });
  if (one === null) return json(400, { error: 'bad_request' });
  let ks: Set<string>;
  if (one) ks = new Set((Array.isArray(one.campaigns) ? one.campaigns : []).map(String));
  else {
    if (!(await numberRow(deps, b.channel))) return json(400, { error: 'bad_request' });
    const from = to === 'read' ? ['sent', 'delivered'] : ['sent'];
    await deps.db.from('cs_messages').update({ delivery: to }).in('external_id', ids).eq('kind', 'out').in('delivery', from);
    const { data: moved } = await deps.db.from('cs_campaign_recipients').update({ status: to }).in('wa_id', ids).in('status', from).select('campaign_id');
    ks = new Set((Array.isArray(moved) ? moved : []).map((r: Json) => String(r.campaign_id)));
  }
  if (ks.size) { const s = await safetyOf(deps.db); for (const k of ks) await figures(deps.db, k, s); } // the campaign's figures follow (they stood still after its last message)
  return json(200, { result: 'ok' });
}
async function phoneOfConv(deps: Deps, c: Json): Promise<string | null> {
  if (isHiddenExt(c.external_id)) return String(c.external_id); // a hidden id's thread answers to the id itself
  if (c.external_id && /^\d{6,15}$/.test(String(c.external_id))) return String(c.external_id);
  if (c.seg === 'vendors' && c.vendor_id) { const { data } = await deps.db.from('vendors').select('phone').eq('id', c.vendor_id).maybeSingle(); return isObj(data) && data.phone ? normPhone(data.phone) || null : null; }
  if (c.seg === 'team' && c.member_id) { const { data } = await deps.db.from('profiles').select('phone').eq('id', c.member_id).maybeSingle(); return isObj(data) && data.phone ? normPhone(data.phone) || null : null; }
  if (c.customer_id) { const { data } = await deps.db.from('cs_customers').select('phone').eq('id', c.customer_id).maybeSingle(); return isObj(data) && data.phone ? String(data.phone) : null; }
  return null;
}
// The revokes a member asked on this number's threads («مسح لدى الجميع» — Safwat 19 Dec, 0272): the rows the bridge is to delete on
// WhatsApp, each by its thread's WhatsApp id and its own; the oldest ask first. A closed thread too — a revoke is no message. An ask
// left too long, a message past WhatsApp's window, one with no id of the bridge's (whatever its number: those are the row's own
// facts), a thread with no number to name: the ask ends «failed» (0272's function — the member sees it). Before 0272 the column is
// not there: nothing to revoke.
// `pre` (decision 30): what cs_wa_outbox_read already read — the asks, and this number's threads among theirs
async function revokesOf(deps: Deps, channel: string, aud: string, pre?: { asked: Json[]; convs: Json[] }): Promise<Json[]> {
  let asked: Json[];
  if (pre) asked = pre.asked;
  else {
    const { data, error } = await deps.db.from('cs_messages').select('id, conversation_id, kind, external_id, created_at, revoke_at').eq('revoke_state', 'queued').in('kind', ['out', 'auto']).order('revoke_at').limit(200);
    if (error || !Array.isArray(data)) return [];
    asked = data;
  }
  if (!asked.length) return [];
  const plan = revokePlan(asked, { nowMs: ms(deps.now())! });
  const failed = new Map<string, string[]>();
  const fails = (id: unknown, code: string) => { if (!failed.has(code)) failed.set(code, []); failed.get(code)!.push(String(id)); };
  for (const f of plan.failed) fails(f.id, f.code);
  const out: Json[] = [];
  if (plan.take.length) {
    const take = new Set(plan.take.map((m: Json) => String(m.conversation_id)));
    const convs = pre ? pre.convs.filter((c: Json) => take.has(String(c.id)))
      : (await deps.db.from('cs_conversations').select('id, seg, customer_id, vendor_id, member_id, external_id').eq('channel', channel).in('id', [...take])).data;
    const byId = new Map((Array.isArray(convs) ? convs : []).map((c: Json) => [String(c.id), c]));
    for (const m of plan.take as Json[]) {
      const conv = byId.get(String(m.conversation_id)); if (!conv) continue; // another number's thread: its own outbox takes it
      const phone = conv.seg === aud ? await phoneOfConv(deps, conv) : null; // a number writes to the threads of its own kind only (0215)
      const jid = phone ? jidOfExternal(phone) : null;
      if (!jid) { fails(m.id, conv.seg === aud ? 'no_phone' : 'audience'); continue; }
      out.push({ id: m.id, jid, wa_id: m.external_id });
    }
  }
  for (const [code, ids] of failed) await deps.db.rpc('cs_messages_revoke_failed', { p_ids: ids, p_error: code });
  return out;
}
async function onOutbox(deps: Deps, b: Json) {
  // the number, the revokes asked and the messages waiting with their threads, in one call (decision 30 — the bridge asks every 15
  // minutes for each number, and on every poke; the old reads took every open thread of the number each time); before 0305 the
  // separate reads
  const pack = isBridgeId(b.channel) ? await oneRead(deps, 'cs_wa_outbox_read', { p_channel: b.channel }) : null;
  const num = pack === undefined ? await numberRow(deps, b.channel) : pack && isObj(pack.num) ? toNumberRow(pack.num) : null;
  if (!num) return json(400, { error: 'bad_request' });
  if (num.kind === 'meta') return json(200, { result: 'ok', items: [] });
  // a number writes to the threads of its own kind only (0215 — the security review): a thread left on a number whose kind changed
  // stays unsent
  const aud = audienceOf(num);
  // (the one call's rows only when its kind of threads is audienceOf's — 0305 reads SEG_OF's default in SQL)
  const read = pack && pack.aud === aud && Array.isArray(pack.revokes) && Array.isArray(pack.rconvs) && Array.isArray(pack.queued) ? pack : null;
  const revokes = await revokesOf(deps, b.channel, aud, read ? { asked: read.revokes, convs: read.rconvs } : undefined);
  const answer = (items: Json[]) => json(200, { result: 'ok', items, ...(revokes.length ? { revokes } : {}) });
  let byId: Map<string, Json>; let rows: Json[];
  if (read) {
    rows = read.queued as Json[];
    byId = new Map(rows.map((m) => [String(m.conversation_id), { id: m.conversation_id, seg: m.seg, customer_id: m.customer_id, vendor_id: m.vendor_id, member_id: m.member_id, external_id: m.conv_external }]));
    if (!rows.length) return answer([]);
  } else {
    const { data: convs } = await deps.db.from('cs_conversations').select('id, seg, customer_id, vendor_id, member_id, external_id').eq('channel', b.channel).eq('seg', aud).neq('status', 'اتحلت');
    byId = new Map((Array.isArray(convs) ? convs : []).map((c: Json) => [String(c.id), c]));
    if (!byId.size) return answer([]);
    const { data } = await deps.db.from('cs_messages').select('id, conversation_id, kind, text, meta, created_at, claimed_at').in('kind', ['out', 'auto']).eq('delivery', 'queued').in('conversation_id', [...byId.keys()]).order('created_at').limit(20);
    rows = Array.isArray(data) ? data : [];
  }
  const plan = outboxPlan(rows, { nowMs: ms(deps.now())! });
  // every write below names a row that still waits (19 Dec — 0272): one a member deleted since it was read — a hidden trace now, or
  // gone — is neither marked nor handed out
  const waits = (q: Db, id: unknown) => q.eq('id', id).in('kind', ['out', 'auto']).eq('delivery', 'queued');
  for (const m of plan.stale) await waits(deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...(isObj(m.meta) ? m.meta : {}), error: 'stale' } }), m.id);
  const items: Json[] = [];
  for (const m of plan.take) {
    const phone = await phoneOfConv(deps, byId.get(String(m.conversation_id)) ?? {});
    const jid = phone ? jidOfExternal(phone) : null;
    if (!jid) { await waits(deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...(isObj(m.meta) ? m.meta : {}), error: 'no_phone' } }), m.id); continue; }
    const { data: mine } = await waits(deps.db.from('cs_messages').update({ claimed_at: deps.now() }), m.id).select('id');
    if (!Array.isArray(mine) || !mine.length) continue; // it was deleted, or sent by another road, a moment ago
    items.push({ id: m.id, jid, text: m.text, ...(m.kind === 'auto' ? { auto: true } : {}) });
  }
  return answer(items);
}
async function onSent(deps: Deps, b: Json) {
  if (typeof b.id !== 'string' || !UUID.test(b.id)) return json(400, { error: 'bad_request' });
  const waId = typeof b.wa_id === 'string' && /^[A-Za-z0-9_.:-]{4,200}$/.test(b.wa_id) ? b.wa_id : null;
  const patch: Json = b.ok === true ? { delivery: 'sent', external_id: waId } : { delivery: 'failed', meta: { error: String(b.error ?? 'send_failed').replace(/[^\w:.-]/g, '').slice(0, 60) } };
  const { error } = await deps.db.from('cs_messages').update(patch).eq('id', b.id).in('kind', ['out', 'auto']);
  if (error && error.code !== '23505') fail('cs_messages', error);
  return json(200, { result: 'ok' });
}

// ---------------------------------------------------------------- deleting a message (Safwat 19 Dec — 0272, 2026-12-19-chat-delete.md)

// The bridge's word on one revoke («outbox» handed it): done → the message is gone here too; not done → the ask ends «failed» with
// its code, and the message stays. Only a row that was asked about — «queued», or «failed» by the wait and done after all (WhatsApp
// deleted it: it must not stay here as if it had not)
// (0272's functions not on the database yet — this function deployed ahead of its migration: the bridge is answered «not_ready»,
// final, instead of a 500 it would tell again for minutes with the number's incoming line waiting behind it)
const noFn = (e: { code?: string } | null) => !!e && (e.code === 'PGRST202' || e.code === '42883');
const notReady = () => json(200, { result: 'ignored', reason: 'not_ready' });
async function onRevoked(deps: Deps, b: Json) {
  if (typeof b.id !== 'string' || !UUID.test(b.id)) return json(400, { error: 'bad_request' });
  const { data: row } = await deps.db.from('cs_messages').select('id, kind, revoke_state').eq('id', b.id).maybeSingle();
  const asked = isObj(row) && (row.kind === 'out' || row.kind === 'auto') ? row.revoke_state : null;
  if (b.ok === true) {
    if (asked !== 'queued' && asked !== 'failed') return json(200, { result: 'ignored', reason: 'not_asked' });
    const { error } = await deps.db.rpc('cs_messages_gone', { p_ids: [b.id] });
    if (noFn(error)) return notReady();
    if (error) fail('cs_messages_gone', error);
    return json(200, { result: 'ok', kind: 'gone' });
  }
  if (asked !== 'queued') return json(200, { result: 'ignored', reason: 'not_asked' });
  const code = String(b.error ?? '').replace(/[^\w:.-]/g, '').slice(0, 60) || 'failed';
  const { error } = await deps.db.rpc('cs_messages_revoke_failed', { p_ids: [b.id], p_error: code });
  if (noFn(error)) return notReady();
  if (error) fail('cs_messages_revoke_failed', error);
  return json(200, { result: 'ok', kind: 'failed' });
}
// What was deleted on the phone (Safwat: «لو مسحتها من الموبايل تتمسح من السيستم»): the messages by WhatsApp's ids — this number's
// threads only (a report never reaches another number's messages). Ours deleted for everyone, and anything deleted «for me», are
// gone here (0272 cs_messages_gone: a hidden trace keeps the id from coming back); the person's own delete marks his message, which
// stays (his answer: «تفضل بعلامة «العميل مسحها»»). A message that is not here, a trace, an event: nothing. Never logged.
async function onDeleted(deps: Deps, b: Json) {
  const num = await numberRow(deps, b.channel); if (!num) return json(400, { error: 'bad_request' });
  if (num.kind === 'meta') return json(200, { result: 'ignored', reason: 'cloud_channel' });
  const ev = parseDeleted(b); if (!ev) return json(400, { error: 'bad_request' });
  const { data: rows, error } = await deps.db.from('cs_messages').select('id, conversation_id, kind, external_id, meta').in('external_id', ev.items.map((x: Json) => x.id));
  if (error) fail('cs_messages', error);
  const list: Json[] = Array.isArray(rows) ? rows : [];
  if (!list.length) return json(200, { result: 'ok', gone: 0, marked: 0 });
  const { data: convs, error: e1 } = await deps.db.from('cs_conversations').select('id').eq('channel', ev.channel).in('id', [...new Set(list.map((r) => String(r.conversation_id)))]);
  if (e1) fail('cs_conversations', e1);
  const mine = new Set((Array.isArray(convs) ? convs : []).map((c: Json) => String(c.id)));
  const plan = deletedPlan(list.filter((r) => mine.has(String(r.conversation_id))), ev.items);
  if (plan.gone.length) { const { error: e2 } = await deps.db.rpc('cs_messages_gone', { p_ids: plan.gone }); if (noFn(e2)) return notReady(); if (e2) fail('cs_messages_gone', e2); }
  if (plan.marked.length) { const { error: e3 } = await deps.db.rpc('cs_messages_revoked', { p_ids: plan.marked }); if (noFn(e3)) return notReady(); if (e3) fail('cs_messages_revoked', e3); }
  return json(200, { result: 'ok', gone: plan.gone.length, marked: plan.marked.length });
}

// ---------------------------------------------------------------- campaigns

// The campaigns of a number by QR, one message a call and only when the number may send now (22 Dec — 2026-12-22-campaign-safety.md
// decisions 5–7). What holds it is answered with how long (`why`, `wait_ms`); 15 minutes or more is «idle» too, so a bridge of any
// version sleeps instead of asking every minute — the database pokes it when a campaign is scheduled, the number gets the job, or the
// settings change (0242 / 0285).
const IDLE_MS = 15 * 60000; const LOOKS = 40;
const hold = (why: string, waitMs: number) => json(200, { result: 'ok', items: [], why, wait_ms: Math.max(1000, Math.round(waitMs)), ...(waitMs >= IDLE_MS ? { reason: 'idle' } : {}) });
async function onCampaignNext(deps: Deps, b: Json) {
  const num = await numberRow(deps, b.channel); if (!num) return json(400, { error: 'bad_request' });
  // one look first (usage plan decision 22): no campaign scheduled or running on this number = «idle» — the bridge waits for the poke
  // on «idle», «not_live» and «audience» alike, so the switch and the number's job are read only when there is one
  const { data: any, error: anyErr } = await deps.db.from('cs_campaigns').select('id').eq('channel', num.id).in('status', [SCHEDULED, RUNNING]).limit(1);
  if (!anyErr && Array.isArray(any) && !any.length) return json(200, { result: 'ok', items: [], reason: 'idle' });
  if (!(await live(deps)).campaigns) return json(200, { result: 'ok', items: [], reason: 'not_live' });
  if (num.kind === 'meta' || !(await carries(deps.db, num.id))) return json(200, { result: 'ok', items: [], reason: 'audience' }); // a customers' number that does the campaigns (0285)
  const db = deps.db; const now = deps.now(); const nowMs = ms(now)!;
  await db.from('cs_campaigns').update({ status: RUNNING }).eq('channel', num.id).eq('status', SCHEDULED).lte('scheduled_at', now);
  const { data: running, error: runErr } = await db.from('cs_campaigns').select('id, body, discount_code, cap_per_day').eq('channel', num.id).eq('status', RUNNING).order('scheduled_at');
  if (runErr) fail('cs_campaigns', runErr); // a failed read is no «idle»: the bridge asks again soon
  if (!Array.isArray(running) || !running.length) { // nothing running: «idle», or until the next one's time
    const { data: later, error: laterErr } = await db.from('cs_campaigns').select('scheduled_at').eq('channel', num.id).eq('status', SCHEDULED).order('scheduled_at').limit(1);
    if (laterErr) fail('cs_campaigns', laterErr);
    const at = Array.isArray(later) && later.length ? ms(later[0].scheduled_at) : null;
    return at == null ? json(200, { result: 'ok', items: [], reason: 'idle' }) : hold('scheduled', at - nowMs);
  }
  const s = await safetyOf(db); const facts = await factsOf(db, num.id, now);
  const p = rules.pace(facts, s, nowMs); if (!p.ok) return hold(String(p.why), Number(p.waitMs));
  const by: Json = isObj(facts.by) ? facts.by : {}; let looks = 0; let capped = false;
  for (const k of running) {
    if ((Number(by[k.id]) || 0) >= (Number(k.cap_per_day) || 200)) { capped = true; continue; } // this campaign's own cap of the day
    for (;;) {
      const { data: queued, error: qErr } = await db.from('cs_campaign_recipients').select('id, customer_id, phone, claimed_at').eq('campaign_id', k.id).eq('status', 'queued').order('id').limit(20);
      if (qErr) fail('cs_campaign_recipients', qErr);
      if (!Array.isArray(queued) || !queued.length) { await figures(db, String(k.id), s); break; } // through all of them: finished
      for (const r of queued) {
        if (looks >= LOOKS) return hold('looking', 2000); // a long run of customers held back: the rest at the next ask
        looks += 1;
        if (r.claimed_at) { await lostClaim(db, r); continue; } // handed over, and no word for two minutes (a newer one holds the pace)
        const jid = jidOfPhone(r.phone);
        if (!jid) { await db.from('cs_campaign_recipients').update({ status: 'failed', error: 'no_phone', at: now }).eq('id', r.id).eq('status', 'queued'); continue; }
        const why = await gate(db, Number(r.id), s);
        if (why) { await holdBack(db, Number(r.id), why, now); continue; }
        const text = await campaignWords(deps, k, r.customer_id);
        const { data: mine } = await db.from('cs_campaign_recipients').update({ claimed_at: now }).eq('id', r.id).eq('status', 'queued').is('claimed_at', null).select('id');
        if (!Array.isArray(mine) || !mine.length) continue; // another ask took it
        return json(200, { result: 'ok', items: [{ recipient_id: r.id, campaign_id: k.id, jid, text }] });
      }
    }
  }
  return hold(capped ? 'cap' : 'next', capped ? rules.tomorrow(nowMs, s) : 2000);
}
async function onCampaignResult(deps: Deps, b: Json) {
  const id = Number(b.recipient_id); if (!Number.isInteger(id) || id <= 0) return json(400, { error: 'bad_request' });
  const waId = typeof b.wa_id === 'string' && /^[A-Za-z0-9_.:-]{4,200}$/.test(b.wa_id) ? b.wa_id : null;
  const { data: r } = await deps.db.from('cs_campaign_recipients').select('campaign_id').eq('id', id).maybeSingle();
  if (!isObj(r)) return json(404, { error: 'not_found' });
  const now = deps.now();
  // (a receipt or an answer that came first is not taken back, and neither is a «sent» whose word was told twice)
  await deps.db.from('cs_campaign_recipients').update(b.ok === true ? { status: 'sent', ...(waId ? { wa_id: waId } : {}), error: null, at: now, claimed_at: null }
    : { status: 'failed', error: String(b.error ?? 'send_failed').replace(/[^\w:.-]/g, '').slice(0, 60) || 'send_failed', at: now, claimed_at: null }).eq('id', id).in('status', ['queued', 'failed']);
  const out = await figures(deps.db, String(r.campaign_id), await safetyOf(deps.db));
  return json(200, { result: 'ok', stopped: out.stopped != null });
}

// ---------------------------------------------------------------- the admin

async function adminOf(req: Request, deps: Deps): Promise<string | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const { data, error } = await deps.userDb(jwt).rpc('is_admin');
  if (error || data !== true) return null;
  return await deps.userId(jwt);
}
async function onAdmin(deps: Deps, uid: string, action: string, b: Json) {
  if (action === 'wa_status') {
    await markWanted(deps); // the numbers waiting for a scan run again while the admin looks (decision 18 of the usage plan)
    const { data } = await deps.db.from('cs_wa_state').select('channel, status, qr_svg, phone, updated_at, history');
    const nowMs = ms(deps.now())!;
    // a QR is good for seconds (the bridge sends a new one every ~20 s): one older than QR_FRESH_MS is dead — a parked number's last one —
    // so the number reads «connecting» while its session starts again, never an old QR that fails when scanned
    const fresh = (r: Json) => (ms(r.updated_at) ?? 0) >= nowMs - QR_FRESH_MS;
    // where an ask for the old conversations stands: its days, state and counts only
    const hist = (h: unknown) => { const x = historyState(h, nowMs); return isObj(h) && x.state ? { days: Number(h.days), state: x.state, count: Number(h.count) || 0, chats: Number(h.chats) || 0 } : null; };
    return json(200, { result: 'ok', live: await live(deps), states: (Array.isArray(data) ? data : []).map((r: Json) => ({ channel: r.channel, status: r.status === 'qr' && !fresh(r) ? 'connecting' : r.status, qr_svg: r.status === 'qr' && fresh(r) ? r.qr_svg : null, phone: r.phone, updated_at: r.updated_at, history: hist(r.history) })) });
  }
  const num = await numberRow(deps, b.channel); if (!num) return json(400, { error: 'bad_request', field: 'channel' });
  if (num.kind !== 'qr') return json(409, { error: 'not_qr' }); // a number on Meta is unlinked there (cs-whatsapp)
  if (action === 'wa_history') {
    // the ask: the days, then the number is unlinked (the admin's own unlink — no fault) so the next scan brings the history
    const days = Number(b.days); if (!HISTORY_DAYS.includes(days)) return json(400, { error: 'bad_request', field: 'days' });
    const { data: cur } = await deps.db.from('cs_wa_state').select('status, history').eq('channel', b.channel).maybeSingle();
    if (!isObj(cur)) return json(409, { error: 'no_bridge' }); // the bridge never reached this number
    const st0 = historyState(cur.history, ms(deps.now())!).state;
    if (st0 === 'asked' || st0 === 'loading') return json(409, { error: 'busy' });
    const history = { days, asked_at: deps.now(), by: uid, state: 'asked', count: 0, chats: 0 };
    const { error } = await deps.db.from('cs_wa_state').update({ history, command: 'logout', logout_at: deps.now(), updated_at: deps.now() }).eq('channel', b.channel);
    if (error) fail('cs_wa_state', error);
    try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: uid, action: 'cs.wa.history', entity: 'cs_channel', entity_id: b.channel, new_value: String(days) }); } catch { /* never blocks */ }
    return json(200, { result: 'ok', days });
  }
  // logout_at (0180): the outage this unlink starts is no fault — kept on the server's own row, never trusted from activity_log
  await deps.db.from('cs_wa_state').update({ command: 'logout', logout_at: deps.now(), updated_at: deps.now() }).eq('channel', b.channel);
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: uid, action: 'cs.wa.logout', entity: 'cs_channel', entity_id: b.channel, new_value: null }); } catch { /* never blocks */ }
  return json(200, { result: 'ok' });
}

// ---------------------------------------------------------------- entry

export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const b: Json = isObj(body) ? body : {}; const action = typeof b.action === 'string' ? b.action : '';
  try {
    const secret = req.headers.get('x-bridge-secret');
    if (secret != null) {
      if (!sameSecret(secret, (deps.env.WA_BRIDGE_SECRET ?? '').trim())) return json(401, { error: 'unauthorized' });
      if (!BRIDGE.includes(action)) return json(400, { error: 'unknown_action' });
      if (action === 'channels') return await onChannels(deps);
      if (action === 'poke') return await onPoke(deps, b);
      if (action === 'state') return await onState(deps, b);
      if (action === 'inbound') return await onInbound(deps, b);
      if (action === 'codes') return await onCodes(deps, b);
      if (action === 'code_sent') return await onCodeSent(deps, b);
      if (action === 'media') return await onMedia(deps, b);
      if (action === 'history') return await onHistory(deps, b);
      if (action === 'receipt') return await onReceipt(deps, b);
      if (action === 'outbox') return await onOutbox(deps, b);
      if (action === 'sent') return await onSent(deps, b);
      if (action === 'deleted') return await onDeleted(deps, b);
      if (action === 'revoked') return await onRevoked(deps, b);
      if (action === 'campaign_next') return await onCampaignNext(deps, b);
      return await onCampaignResult(deps, b);
    }
    if (!ADMIN.includes(action)) return json(400, { error: 'unknown_action' });
    const uid = await adminOf(req, deps); if (!uid) return json(401, { error: 'unauthorized' });
    return await onAdmin(deps, uid, action, b);
  } catch (e) {
    console.error('cs-wa ' + action + ': ' + String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200));
    return json(500, { error: 'failed' });
  }
}

const NO_SESSION = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
let service: Db = null;
function realDeps(): Deps {
  const env = Deno.env.toObject();
  service ??= createClient(env.SUPABASE_URL ?? '', env.SUPABASE_SERVICE_ROLE_KEY ?? '', NO_SESSION);
  return {
    env, db: service, now: () => new Date().toISOString(),
    userDb: (jwt) => createClient(env.SUPABASE_URL ?? '', env.SUPABASE_ANON_KEY ?? '', { ...NO_SESSION, global: { headers: { Authorization: `Bearer ${jwt}` } } }),
    userId: async (jwt) => { const { data, error } = await service.auth.getUser(jwt); return error ? null : data?.user?.id ?? null; },
  };
}

if (import.meta.main || 'EdgeRuntime' in globalThis) Deno.serve((req) => handler(req, realDeps()));
