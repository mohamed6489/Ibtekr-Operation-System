// cs-whatsapp: the WhatsApp numbers on Meta's WhatsApp Cloud API by coexistence — phase 6, decision 26 of
// docs/superpowers/plans/2026-11-02-phase-6-customer-service.md (the owner, 4 Nov: his WhatsApp Business number, with its chats,
// in the system), and since 0214 any count of them, each for the customers or the makers (Safwat 3 Dec — «أي عدد» · «أختار وقت
// الربط» · «تظهر برقمه» · «تتنقل معاه»; docs/superpowers/plans/2026-12-03-wa-numbers.md): every action takes `channel` (wa1 when
// none — the old calls stay as they were), each number has its own Vault secret (meta_wa for wa1, meta_wa_<channel> after), the
// webhook routes each event to its number by phone_number_id, a makers' number writes to the maker by the number (an unknown
// number = its own thread, by its number), and the makers' wa2 may be linked here instead of the QR bridge (its kind turns «meta»,
// back to «qr» on unlink). The number stays on the WhatsApp Business app on the phone; this function receives what Meta sends for
// it and sends the members' replies from it. Deployed with verify_jwt false; it authenticates each request itself:
//   GET  ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…   Meta's webhook verification (META_VERIFY_TOKEN).
//   POST with X-Hub-Signature-256 and no Authorization              a delivery of the WhatsApp product (object whatsapp_business_account;
//        HMAC-SHA256 with META_APP_SECRET, constant time) — only the linked account's entries (its WABA id), nothing before a link:
//        messages            a customer's message → the customer by phone (cs_customers; a new one `channel` named from the profile)
//                            + the contact → the conversation wa1 (one per phone) → an `in` message (the wamid: a redelivery is a
//                            duplicate); «إيقاف» = consent off; the statuses of ours → the delivery (sent → delivered → read, failed + code).
//        smb_message_echoes  a reply sent from the phone → an `out` message without an author.
//        history             the last six months the phone shares once after the link → the conversations (a new one closed) and their
//                            messages at their own time (meta.history — 0043's touch leaves unread / waiting alone), in batches;
//                            the progress / a declined share → cs_channels wa1 meta.history.
//        smb_app_state_sync  the phone's contacts → the name of a customer still called «عميل واتساب» (no customer is made from a contact).
//   POST { action, … } with a member's Authorization: Bearer <jwt>:
//     status           (cs.view ≠ N) → wa1's state; the admin also: configured (the app, META_WA_CONFIG_ID), the webhook url, the
//                      number (Graph: still on the Business app?) and the history progress.
//     connect_start    (the admin) → the Embedded Signup dialog (META_WA_CONFIG_ID, the WhatsApp Business app option), a state «wa_…»
//                      kept ten minutes (cs_oauth_states channel wa1).
//     connect_callback (the admin) { code, state } → the business token → its WABA (debug_token) → the number → the app subscribed to
//                      the WABA → Vault (meta_wa) → wa1 connected → the contacts and the history asked for (within Meta's 24 hours).
//     connect_token    (the admin) { token, waba_id?, phone_id? } → a number linked by hand with a System User token (the WABA and the
//                      number found from the token; several numbers → result 'choose'); a coexistence number gets the syncs asked for.
//     sync             (the admin) { type: 'history' | 'contacts' } → asked again (Meta answers once per number).
//     disconnect       (the admin) → the subscription removed (best effort), the secret removed, wa1 disconnected.
//     send             (cs.reply, on a wa1 conversation the member sees, their own queued row unless the admin) { message_id } →
//                      POST /{phone}/messages (text) → sent + the wamid; a refusal (e.g. 131047: past the 24 hours) → failed + code, 502.
//     media_url        (cs.view, on a conversation the member sees) { message_id } → a customer's media (meta.media_id) fetched from Meta
//                      once into the private bucket cs-media (inbound/<message id>), then a signed link (one hour) — phase 13 T3.
//     send with meta.media (phase 13 T3): the member's attachment in cs-media goes out as an image / document by a signed link.
//     campaign_test    (cs.manage) { template_id, phone, code?, channel? } → the approved Meta template to one number with sample values.
//     campaign_tick    (the admin; or the cron with X-Sync-Secret, every minute — 0063) → the campaigns of every customers' number here
//                      that does them (0285 — WhatsApp 1 alone before 22 Dec; phase 13 T1, docs/superpowers/plans/
//                      2026-11-09-phase-13-leftovers.md, and 2026-12-22-campaign-safety.md decision 10): nothing while settings
//                      «cs».live.campaigns is off or outside the campaigns' hours; a due «مجدولة» becomes «شغالة»; each running
//                      campaign sends up to perTick(min_delay_s) approved templates (cap_per_day by the Cairo day; the last look at each
//                      customer — cs_campaign_gate) as `auto` rows in his conversation (meta.campaign_id / recipient_id; the receipts
//                      update the row and the recipient); the automatic stop and an emptied queue end it (_shared/campaign-run.ts).
//                      Meta sets its own limits on a number: the gaps, the rests and the hour's cap are the QR numbers' only.
// Secrets: META_APP_ID, META_APP_SECRET, META_VERIFY_TOKEN (shared with cs-channel), META_WA_CONFIG_ID (the Embedded Signup
// configuration); the owner sets them. Nothing here logs a token, a phone or a message's text.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { EXTRAS, STATE_PREFIX, WA_GRAPH, WA_GRAPH_VERSION, businessIdsOf, graphErrorCode, scopeShapeOf, idsOf, mediaBody, parseWaWebhook, phoneOfWaId, phonesOf, pickNumber, sentIdOf, syncBody, textBody, tokenValidOf, waAuthUrl, waIdOfPhone, wabaIdsOf, waPath } from '../_shared/cs-whatsapp.js';
import { CLAIM_MS, isOptOut, normPhone } from '../_shared/cs-wa.js';
import { audienceOf, isWa, secretName, waRows } from '../_shared/wa-numbers.js';
import { settingsOf, templateBody } from '../_shared/cs-auto.js';
import { SAMPLE_VARS, TICK_BUDGET_MS, campaignParams, campaignPreview, perTick, recipientAfter, templateOk } from '../_shared/cs-campaign.js';
import { RUNNING, SCHEDULED, type Safety, answered, factsOf, figures, gate, holdBack, lostClaim, markAnswered, optOut, rules, safetyOf, stopFor } from '../_shared/campaign-run.ts';
import { arInboundSafe } from '../_shared/ar-run.ts';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
export type Deps = {
  env: Record<string, string | undefined>; db: Db; now: () => string;
  userDb?: (jwt: string) => Db; userId?: (jwt: string) => Promise<string | null>;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>; // the pause between two campaign sends (the tests pass a no-op)
};

const ACTIONS = ['status', 'connect_start', 'connect_callback', 'connect_token', 'sync', 'disconnect', 'send', 'campaign_test', 'campaign_tick', 'media_url'];
const MEDIA_BUCKET = 'cs-media'; const MEDIA_SIGN_SECONDS = 3600; const MEDIA_MAX = 10 * 1024 * 1024;
const REDIRECT_DEFAULT = 'https://operation-system.ibtekr.club/meta-callback.html';
const STATE_MINUTES = 10;
const GRAPH_MS = 15_000;
const BATCH = 200;
const DEFAULT_NAME = 'عميل واتساب';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const isObj = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const UUID = /^[0-9a-f-]{36}$/i;
const redirectUri = (env: Deps['env']) => { const v = (env.META_REDIRECT_URI ?? '').trim(); return /^https:\/\/[^\s]+$/.test(v) ? v : REDIRECT_DEFAULT; };
const appOf = (env: Deps['env']) => { const id = (env.META_APP_ID ?? '').trim(); const secret = (env.META_APP_SECRET ?? '').trim(); return /^\d{5,30}$/.test(id) && secret.length >= 16 ? { id, secret } : null; };
const configOf = (env: Deps['env']) => { const v = (env.META_WA_CONFIG_ID ?? '').trim(); return /^\d{5,30}$/.test(v) ? v : null; };
const webhookUrl = (env: Deps['env']) => (env.SUPABASE_URL ?? '').replace(/\/$/, '') + '/functions/v1/cs-whatsapp';
const errText = (e: unknown) => String((e as Error)?.message ?? 'error').replace(/[^\w: .-]/g, '').slice(0, 200);
const iso = (ms: number | null, deps: Deps) => (ms != null && Number.isFinite(ms) ? new Date(ms).toISOString() : deps.now());
export function randomText(bytes = 32) { const a = new Uint8Array(bytes); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }

// ---------------------------------------------------------------- the signature (constant time over the hex digests)
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hmac(bytes: Uint8Array, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, bytes as BufferSource));
}
export async function verifySignature(bytes: Uint8Array, header: string, secret: string): Promise<boolean> {
  const given = /^sha256=([0-9a-f]{64})$/i.exec(header.trim())?.[1]?.toLowerCase();
  if (!given) return false;
  const want = await hmac(bytes, secret);
  let diff = want.length ^ given.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
  return diff === 0;
}
export const signBody = async (bytes: Uint8Array, secret: string) => 'sha256=' + await hmac(bytes, secret);

// ---------------------------------------------------------------- Graph (the token in the header, never in a url or a log)
class GraphError extends Error { constructor(public code: string, public status: number | null = null) { super(code); this.name = 'GraphError'; } }
async function graph(deps: Deps, method: 'GET' | 'POST' | 'DELETE', url: string, opts: { token?: string | null; body?: Json } = {}): Promise<Json> {
  const f = deps.fetch ?? fetch; const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), GRAPH_MS);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (opts.token) headers.authorization = 'Bearer ' + opts.token;
  if (opts.body) headers['content-type'] = 'application/json';
  let res: Response;
  try { res = await f(url, { method, headers, body: opts.body ? JSON.stringify(opts.body) : undefined, signal: ctl.signal, redirect: 'manual' }); }
  catch (e) { throw new GraphError((e as Error)?.name === 'AbortError' ? 'graph_timeout' : 'graph_network'); }
  finally { clearTimeout(timer); }
  let out: unknown = null;
  try { out = await res.json(); } catch { out = null; }
  if (!res.ok) throw new GraphError(graphErrorCode(out), res.status);
  return isObj(out) ? out : {};
}
const graphFail = (e: unknown) => { if (e instanceof GraphError) return json(502, { error: e.code, status: e.status }); throw e; };

type Link = { token: string; waba_id: string; phone_id: string; display: string | null; name: string | null; linked_by?: string; linked_at?: string };
// each number its own secret (0214): meta_wa for wa1, meta_wa_<channel> for another — a paused number reads as none (0099)
async function linkOf(deps: Deps, channel = 'wa1'): Promise<Link | null> {
  const name = secretName(channel); if (!name) return null;
  const { data, error } = await deps.db.rpc('cs_secret_get', { p_name: name });
  if (error || typeof data !== 'string' || !data) return null;
  try { const j = JSON.parse(data); return isObj(j) && typeof j.token === 'string' && typeof j.waba_id === 'string' && typeof j.phone_id === 'string' ? j as Link : null; } catch { return null; }
}
async function linkSet(deps: Deps, channel: string, v: Link | null) {
  const name = secretName(channel); if (!name) throw new Error('vault: channel');
  const { error } = await deps.db.rpc('cs_secret_set', { p_name: name, p_value: v === null ? null : JSON.stringify(v) });
  if (error) throw new Error('vault: ' + (error.code ?? 'error'));
}
// the WhatsApp numbers (cs_channels wa1 … wa99): their role (audience), kind (meta / qr), state and the ids Meta gave (meta)
type Chan = { id: string; name: string; audience: string; kind: string; status: string; number: string | null; since: string | null; last_message_at: string | null; meta: Json };
const CHAN_COLS = 'id, name, audience, kind, status, number, since, last_message_at, meta';
const toChan = (r: Json): Chan => ({ ...r, meta: isObj(r.meta) ? r.meta : {} } as Chan);
async function chanOf(deps: Deps, id: unknown): Promise<Chan | null> {
  if (!isWa(id)) return null;
  const { data } = await deps.db.from('cs_channels').select(CHAN_COLS).eq('id', id).maybeSingle();
  return isObj(data) ? toChan(data) : null;
}
async function waChans(deps: Deps): Promise<Chan[]> {
  const { data } = await deps.db.from('cs_channels').select(CHAN_COLS);
  return waRows(Array.isArray(data) ? data : []).map(toChan);
}
// the number an action is for: `channel` (any WhatsApp number — the orders' number wa3 is gone, 0215), wa1 when none
// a number linked by QR keeps a phone on its bridge session (cs_wa_state) until it is logged out — offline or not (0216)
async function qrLinked(deps: Deps, id: string): Promise<boolean> {
  const { data } = await deps.db.from('cs_wa_state').select('phone').eq('channel', id).maybeSingle();
  return isObj(data) && !!data.phone;
}
async function targetOf(deps: Deps, args: Json): Promise<Chan | 'bad'> {
  const id = args.channel === undefined || args.channel === null || args.channel === '' ? 'wa1' : args.channel;
  const ch = await chanOf(deps, id);
  return !ch ? 'bad' : ch;
}

// ---------------------------------------------------------------- auth of a member
type Who = { uid: string; admin: boolean; view: boolean; viewAll: boolean; reply: boolean; manage: boolean };
async function whoIs(req: Request, deps: Deps): Promise<Who | null> {
  const jwt = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!jwt || !deps.userDb || !deps.userId) return null;
  const member = deps.userDb(jwt);
  const perm = async (key: string) => { const { data, error } = await member.rpc('has_perm', { key }); return error ? 'N' : String(data ?? 'N'); };
  const { data: adminData, error: adminErr } = await member.rpc('is_admin');
  const admin = !adminErr && adminData === true;
  const uid = await deps.userId(jwt);
  if (!uid) return null;
  const view = admin ? 'F' : await perm('cs.view');
  return { uid, admin, view: view !== 'N', viewAll: view === 'F', reply: admin || (await perm('cs.reply')) === 'F', manage: admin || (await perm('cs.manage')) === 'F' };
}
// the cron's door (0063): the sync secret of 0008, compared on the server
async function syncAllowed(deps: Deps, secret: string) { const { data, error } = await deps.db.rpc('sync_secret_matches', { candidate: secret }); return !error && data === true; }
// settings «cs»: the live switches (decision 24 of phase 6) and the auto-reply sending settings (the templates' language)
async function csSettings(deps: Deps) {
  const { data } = await deps.db.from('settings').select('data').eq('section', 'cs').maybeSingle();
  const d = isObj(data) && isObj(data.data) ? data.data : {}; const l = isObj(d.live) ? d.live : {};
  return { live: { wa: l.wa === true, campaigns: l.campaigns === true }, auto: settingsOf(d.auto) };
}
// a team's thread (0215 — the alerts a member gets on WhatsApp are kept in it): the admin's only
const canSee = (who: Who, conv: Json) => (conv.seg === 'team' ? who.admin === true : who.viewAll || (who.view && conv.assignee === who.uid));
async function logActivity(deps: Deps, who: Who, action: string, entityId: string, value: string | null) {
  try { await deps.db.from('activity_log').insert({ at: deps.now(), actor: who.uid, action, entity: 'cs_channel', entity_id: entityId, new_value: value }); } catch { /* never blocks */ }
}
async function logEvent(deps: Deps, row: Json) {
  try { await deps.db.from('cs_channel_events').insert({ received_at: deps.now(), ...row }); } catch { console.error('cs_channel_events insert failed'); }
}
async function channelMeta(deps: Deps, channel: string): Promise<Json> {
  const { data } = await deps.db.from('cs_channels').select('meta').eq('id', channel).maybeSingle();
  return isObj(data) && isObj(data.meta) ? data.meta : {};
}
async function patchMeta(deps: Deps, channel: string, patch: Json) {
  const meta = { ...(await channelMeta(deps, channel)), ...patch };
  await deps.db.from('cs_channels').update({ meta, updated_at: deps.now() }).eq('id', channel);
}

// ---------------------------------------------------------------- the webhook → our rows
type Summary = Record<string, number>;
const bump = (s: Summary, k: string, n = 1) => { s[k] = (s[k] ?? 0) + n; };

async function customerOf(deps: Deps, phone: string, name: string | null): Promise<string> {
  const { data: had } = await deps.db.from('cs_customers').select('id, merged_into, name').eq('phone', phone).maybeSingle();
  if (isObj(had)) {
    if (name && had.name === DEFAULT_NAME) await deps.db.from('cs_customers').update({ name }).eq('id', had.id); // the profile names an unnamed one
    return String(had.merged_into || had.id);
  }
  const { data: made, error } = await deps.db.from('cs_customers').insert({ phone, name: name || DEFAULT_NAME, created_from: 'channel', source: 'واتساب', created_by: null, created_at: deps.now() }).select('id').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_customers').select('id, merged_into').eq('phone', phone).maybeSingle(); if (isObj(again)) return String(again.merged_into || again.id); }
  if (error || !isObj(made)) throw new Error('cs_customers: ' + (error?.code ?? 'insert'));
  const c = await deps.db.from('cs_contacts').insert({ customer_id: made.id, platform: 'whatsapp', external_id: phone, handle: name, created_at: deps.now() });
  if (c.error && c.error.code !== '23505') throw new Error('cs_contacts: ' + c.error.code);
  return String(made.id);
}
// the maker of a number (his phone or his second one; an archived maker only when no other has it) — null: nobody we know
async function vendorByPhone(deps: Deps, phone: string): Promise<string | null> {
  const { data } = await deps.db.from('vendors').select('id, phone, alt_phone, archived_at');
  const list = (Array.isArray(data) ? data : []).filter((v: Json) => normPhone(v.phone) === phone || (v.alt_phone && normPhone(v.alt_phone) === phone));
  const v = list.find((x: Json) => !x.archived_at) ?? list[0];
  return v ? String(v.id) : null;
}
// a team's number (0215): the member by the phone on his profile — an active one first; null: nobody of the team
async function memberByPhone(deps: Deps, phone: string): Promise<string | null> {
  const { data } = await deps.db.from('profiles').select('id, phone, status');
  const list = (Array.isArray(data) ? data : []).filter((m: Json) => m.phone && normPhone(m.phone) === phone);
  const m = list.find((x: Json) => x.status === 'active') ?? list[0];
  return m ? String(m.id) : null;
}
// who a number's thread is with: a customers' number → the customer (made when missing); a makers' number → the maker by the number,
// or nobody (decision 3 of 0214 — «تظهر برقمه»: the thread shows by its number, with the WhatsApp profile name when Meta gives one);
// a team's number (0215) → the member by the number, or nobody the same way — the admin's to read
type Party = { seg: 'customers'; customerId: string } | { seg: 'vendors'; vendorId: string | null; handle: string | null } | { seg: 'team'; memberId: string | null; handle: string | null };
async function partyOf(deps: Deps, ch: Chan, phone: string, name: string | null): Promise<Party> {
  const aud = audienceOf(ch);
  if (aud === 'vendors') return { seg: 'vendors', vendorId: await vendorByPhone(deps, phone), handle: name ? String(name).slice(0, 120) : null };
  if (aud === 'team') return { seg: 'team', memberId: await memberByPhone(deps, phone), handle: name ? String(name).slice(0, 120) : null };
  return { seg: 'customers', customerId: await customerOf(deps, phone, name) };
}
async function conversationOf(deps: Deps, ch: Chan, phone: string, party: Party, init: { status: string; at?: string } = { status: 'جديدة' }): Promise<{ id: string; status: string; fresh: boolean }> {
  const { data: found } = await deps.db.from('cs_conversations').select('id, status, vendor_id, member_id, handle').eq('channel', ch.id).eq('external_id', phone).maybeSingle();
  if (isObj(found)) {
    // a makers' / team's thread by its number gets its maker / member once one is registered with that number, and its profile name once known
    if (party.seg === 'vendors' && !found.vendor_id && party.vendorId) await deps.db.from('cs_conversations').update({ vendor_id: party.vendorId }).eq('id', found.id);
    else if (party.seg === 'vendors' && !found.vendor_id && !found.handle && party.handle) await deps.db.from('cs_conversations').update({ handle: party.handle }).eq('id', found.id);
    else if (party.seg === 'team' && !found.member_id && party.memberId) await deps.db.from('cs_conversations').update({ member_id: party.memberId }).eq('id', found.id);
    else if (party.seg === 'team' && !found.member_id && !found.handle && party.handle) await deps.db.from('cs_conversations').update({ handle: party.handle }).eq('id', found.id);
    return { id: String(found.id), status: String(found.status), fresh: false };
  }
  const who = party.seg === 'customers' ? { seg: 'customers', customer_id: party.customerId, handle: null }
    : party.seg === 'team' ? { seg: 'team', member_id: party.memberId, handle: party.memberId ? null : party.handle }
    : { seg: 'vendors', vendor_id: party.vendorId, handle: party.vendorId ? null : party.handle };
  const row = { ...who, platform: 'whatsapp', channel: ch.id, external_id: phone, status: init.status, created_by: null, created_at: deps.now(), updated_at: init.at ?? deps.now() };
  const { data: made, error } = await deps.db.from('cs_conversations').insert(row).select('id, status').single();
  if (error?.code === '23505') { const { data: again } = await deps.db.from('cs_conversations').select('id, status').eq('channel', ch.id).eq('external_id', phone).maybeSingle(); if (isObj(again)) return { id: String(again.id), status: String(again.status), fresh: false }; }
  if (error || !isObj(made)) throw new Error('cs_conversations: ' + (error?.code ?? 'insert'));
  return { id: String(made.id), status: init.status, fresh: true };
}
async function setStatus(deps: Deps, convId: string, status: string) {
  const { error } = await deps.db.from('cs_conversations').update({ status, snoozed_until: null, updated_at: deps.now() }).eq('id', convId);
  if (error) throw new Error('cs_conversations: ' + (error.code ?? 'update'));
}
async function put(deps: Deps, row: Json): Promise<boolean> {
  const { error } = await deps.db.from('cs_messages').insert(row);
  if (!error) return true;
  if (error.code === '23505') return false;
  throw new Error('cs_messages: ' + (error.code ?? 'insert'));
}

async function onIn(deps: Deps, ch: Chan, ev: Json, s: Summary) {
  const phone = phoneOfWaId(ev.waId); if (!phone) { bump(s, 'ignored:bad_phone'); return; }
  const party = await partyOf(deps, ch, phone, ev.name);
  const conv = await conversationOf(deps, ch, phone, party);
  if (!(await put(deps, { conversation_id: conv.id, kind: 'in', text: ev.text, author: null, external_id: ev.id, delivery: null, meta: { kind: ev.kind, reply_to: ev.replyTo, at: ev.at, ...(isObj(ev.media) ? { media_id: ev.media.media_id, mime: ev.media.mime } : {}) }, created_at: iso(ev.at, deps) }))) { bump(s, 'duplicates'); return; }
  // «إيقاف» (22 Dec) asks for silence: his thread does not wait for us (a new one is closed, another stays as it was) and the auto-reply
  // does not answer it
  const stop = party.seg === 'customers' && isOptOut(ev.text);
  const next = stop ? (conv.fresh ? 'اتحلت' : conv.status) : conv.fresh ? 'جديدة' : 'مستنية ردنا';
  if (next !== conv.status) await setStatus(deps, conv.id, next);
  if (party.seg === 'customers') { // a makers' / team's number: no campaigns
    // a message within three days of a campaign send is its reply (phase 13 T1 — as the bridge counts it); «إيقاف»: no more campaigns for
    // this customer, and it counts against the one he answers. Before the auto-reply, which waits its own time first (22 Dec)
    const customerId = party.customerId; const hits = await answered(deps.db, customerId, deps.now());
    if (stop) await optOut(deps.db, customerId, conv.id, deps.now());
    await markAnswered(deps.db, hits, String(ev.text ?? ''), stop);
    if (stop) { bump(s, 'messages'); return; }
  }
  // «الرد الآلي» (2026-12-06-autoreply-live.md phase 3): every number — the customers', the makers' and the team's — by its conversation
  await arInboundSafe(deps, { conversationId: conv.id, channel: ch.id, text: String(ev.text ?? ''), messageId: ev.id ? String(ev.id) : null });
  bump(s, 'messages');
}
async function onEcho(deps: Deps, ch: Chan, ev: Json, s: Summary) {
  const phone = phoneOfWaId(ev.waId); if (!phone) { bump(s, 'ignored:bad_phone'); return; }
  const conv = await conversationOf(deps, ch, phone, await partyOf(deps, ch, phone, null), { status: 'مستنية العميل' });
  if (!(await put(deps, { conversation_id: conv.id, kind: 'out', text: ev.text, author: null, external_id: ev.id, delivery: 'sent', meta: { echo: true, kind: ev.kind, at: ev.at }, created_at: iso(ev.at, deps) }))) { bump(s, 'ignored'); return; }
  if (!conv.fresh && conv.status !== 'مستنية العميل' && conv.status !== 'اتحلت') await setStatus(deps, conv.id, 'مستنية العميل');
  bump(s, 'echoes');
}
const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3 };
async function onStatus(deps: Deps, ev: Json, s: Summary) {
  const { data: m } = await deps.db.from('cs_messages').select('id, delivery, meta').eq('external_id', ev.id).in('kind', ['out', 'auto']).maybeSingle();
  if (!isObj(m)) { bump(s, 'ignored:status'); return; }
  if (ev.status === 'failed') { if (m.delivery !== 'read') await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...(isObj(m.meta) ? m.meta : {}), error: ev.error ?? 'wa_failed' } }).eq('id', m.id); await recipientStatus(deps, m, 'failed', ev.error); bump(s, 'failed'); return; }
  if ((RANK[ev.status] ?? -1) > (RANK[String(m.delivery)] ?? -1) && m.delivery !== 'failed') await deps.db.from('cs_messages').update({ delivery: ev.status }).eq('id', m.id);
  await recipientStatus(deps, m, String(ev.status), null);
  bump(s, ev.status === 'read' ? 'reads' : ev.status === 'delivered' ? 'deliveries' : 'sent');
}
// a receipt on a campaign message (meta.recipient_id) moves its recipient along too, never backwards; the campaign's figures follow
async function recipientStatus(deps: Deps, m: Json, delivery: string, error: unknown) {
  const meta = isObj(m.meta) ? m.meta : {}; const rid = Number(meta.recipient_id);
  if (!Number.isInteger(rid) || rid <= 0) return;
  const { data: r } = await deps.db.from('cs_campaign_recipients').select('id, campaign_id, status').eq('id', rid).maybeSingle();
  if (!isObj(r)) return;
  const next = recipientAfter(String(r.status), delivery); if (!next) return;
  await deps.db.from('cs_campaign_recipients').update(next === 'failed' ? { status: 'failed', error: String(error ?? 'wa_failed').replace(/[^\w:.-]/g, '').slice(0, 60) } : { status: next }).eq('id', rid);
  await figures(deps.db, String(r.campaign_id), await safetyOf(deps.db)); // a finished campaign keeps counting its deliveries and replies
}
async function onContact(deps: Deps, ch: Chan, ev: Json, s: Summary) {
  const phone = phoneOfWaId(ev.waId);
  if (!phone || !ev.name || ev.action === 'remove') { bump(s, 'ignored:contact'); return; }
  if (audienceOf(ch) === 'vendors') { // a makers' number: the phone's contact names a thread with no maker yet (never a maker)
    const { data } = await deps.db.from('cs_conversations').update({ handle: String(ev.name).slice(0, 120) }).eq('channel', ch.id).eq('external_id', phone).is('vendor_id', null).select('id');
    bump(s, Array.isArray(data) && data.length ? 'contacts_named' : 'contacts'); return;
  }
  if (audienceOf(ch) === 'team') { // a team's number (0215): the contact names a thread with no member yet (never a member's profile)
    const { data } = await deps.db.from('cs_conversations').update({ handle: String(ev.name).slice(0, 120) }).eq('channel', ch.id).eq('external_id', phone).is('member_id', null).select('id');
    bump(s, Array.isArray(data) && data.length ? 'contacts_named' : 'contacts'); return;
  }
  const { data } = await deps.db.from('cs_customers').update({ name: ev.name }).eq('phone', phone).eq('name', DEFAULT_NAME).select('id');
  bump(s, Array.isArray(data) && data.length ? 'contacts_named' : 'contacts');
}
// the history of one delivery, grouped by thread: the customer + conversation once (a new one closed, at its first message's time),
// then the messages not kept yet in batches (a race with a redelivery falls back to one by one)
async function onHistory(deps: Deps, ch: Chan, events: Json[], s: Summary) {
  const byPhone = new Map<string, Json[]>();
  for (const ev of events) { const p = phoneOfWaId(ev.waId); if (!p) { bump(s, 'ignored:bad_phone'); continue; } if (!byPhone.has(p)) byPhone.set(p, []); byPhone.get(p)!.push(ev); }
  for (const [phone, list] of byPhone) {
    list.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    const conv = await conversationOf(deps, ch, phone, await partyOf(deps, ch, phone, null), { status: 'اتحلت', at: iso(list[0].at, deps) });
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH);
      const { data: had } = await deps.db.from('cs_messages').select('external_id').in('external_id', chunk.map((e) => e.id));
      const known = new Set((Array.isArray(had) ? had : []).map((r: Json) => String(r.external_id)));
      const rows = chunk.filter((e) => !known.has(e.id)).map((e) => ({ conversation_id: conv.id, kind: e.out ? 'out' : 'in', text: e.text, author: null, external_id: e.id, delivery: e.out ? 'sent' : null, meta: { history: true, kind: e.kind, at: e.at }, created_at: iso(e.at, deps) }));
      bump(s, 'duplicates', chunk.length - rows.length);
      if (!rows.length) continue;
      const { error } = await deps.db.from('cs_messages').insert(rows);
      if (!error) { bump(s, 'history', rows.length); continue; }
      if (error.code !== '23505') throw new Error('cs_messages: ' + (error.code ?? 'insert'));
      for (const r of rows) bump(s, (await put(deps, r)) ? 'history' : 'duplicates');
    }
  }
}
async function onHistoryMeta(deps: Deps, ch: Chan, ev: Json, s: Summary) {
  const cur = await channelMeta(deps, ch.id); const h = isObj(cur.history) ? cur.history : {};
  const next = ev.error ? { ...h, error: ev.error, at: deps.now() } : { ...h, phase: ev.phase, progress: ev.progress, at: deps.now(), ...(ev.phase === 2 && ev.progress === 100 ? { done: true } : {}) };
  await deps.db.from('cs_channels').update({ meta: { ...cur, history: next }, updated_at: deps.now() }).eq('id', ch.id);
  bump(s, ev.error ? 'history_declined' : 'history_chunks');
}

async function webhook(req: Request, deps: Deps): Promise<Response> {
  const secret = (deps.env.META_APP_SECRET ?? '').trim();
  if (!secret) { await logEvent(deps, { object: 'whatsapp', status: 'error', error: 'not_configured' }); return json(500, { error: 'not_configured' }); }
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (!(await verifySignature(bytes, req.headers.get('x-hub-signature-256') ?? '', secret))) { await logEvent(deps, { object: 'whatsapp', status: 'error', error: 'bad_signature' }); return json(401, { error: 'bad_signature' }); }
  let body: unknown;
  try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { await logEvent(deps, { object: 'whatsapp', status: 'error', error: 'bad_json' }); return json(200, { status: 'ignored' }); }
  const parsed = parseWaWebhook(body);
  if (!parsed) { await logEvent(deps, { object: 'whatsapp', status: 'ignored', error: 'unknown_object' }); return json(200, { status: 'ignored' }); }
  // the linked numbers on Meta (their secrets are the truth: a paused or unlinked number reads as none — nothing written for it)
  const live: { ch: Chan; link: Link }[] = [];
  for (const c of (await waChans(deps)).filter((x) => x.kind === 'meta')) { const l = await linkOf(deps, c.id); if (l) live.push({ ch: c, link: l }); }
  if (!live.length) { await logEvent(deps, { object: 'whatsapp', status: 'ignored', error: 'not_linked', summary: { entries: parsed.entries.length } }); return json(200, { status: 'ignored' }); }
  let failed = false;
  for (const entry of parsed.entries) {
    const s: Summary = {}; let error: string | null = null;
    const here = live.filter((x) => x.link.waba_id === entry.id);
    if (!here.length) { await logEvent(deps, { object: 'whatsapp', entry_id: entry.id.slice(0, 80), status: 'ignored', error: 'other_account', summary: { events: entry.events.length } }); continue; }
    // each event to its number (its change's phone_number_id; an event with none goes to the account's only linked number)
    const route = (pid: unknown) => (typeof pid === 'string' && pid ? here.find((x) => x.link.phone_id === pid) : here.length === 1 ? here[0] : null) ?? null;
    if (entry.events.length && entry.events.every((ev: Json) => !route(ev.phoneId ?? entry.phoneId))) { await logEvent(deps, { object: 'whatsapp', entry_id: entry.id.slice(0, 80), status: 'ignored', error: 'other_account', summary: { events: entry.events.length } }); continue; }
    const history = new Map<string, { ch: Chan; list: Json[] }>();
    for (const ev of entry.events) {
      const to = route((ev as Json).phoneId ?? entry.phoneId);
      if (!to) { bump(s, 'ignored:other_number'); continue; }
      try {
        if (ev.type === 'in') await onIn(deps, to.ch, ev, s);
        else if (ev.type === 'echo') await onEcho(deps, to.ch, ev, s);
        else if (ev.type === 'status') await onStatus(deps, ev, s);
        else if (ev.type === 'history') { if (!history.has(to.ch.id)) history.set(to.ch.id, { ch: to.ch, list: [] }); history.get(to.ch.id)!.list.push(ev); }
        else if (ev.type === 'history_meta') await onHistoryMeta(deps, to.ch, ev, s);
        else if (ev.type === 'contact') await onContact(deps, to.ch, ev, s);
        else bump(s, 'ignored:' + String(ev.field ?? 'other').replace(/[^a-z_]/g, '').slice(0, 30));
      } catch (e) { failed = true; bump(s, 'errors'); error = errText(e); console.error('cs-whatsapp webhook: ' + error); }
    }
    for (const h of history.values()) { try { await onHistory(deps, h.ch, h.list, s); } catch (e) { failed = true; bump(s, 'errors'); error = errText(e); console.error('cs-whatsapp history: ' + error); } }
    const handled = Object.keys(s).some((k) => !k.startsWith('ignored') && !['duplicates', 'errors'].includes(k));
    await logEvent(deps, { object: 'whatsapp', entry_id: entry.id.slice(0, 80), status: error ? 'error' : handled ? 'ok' : 'ignored', error, summary: s });
  }
  return failed ? json(500, { status: 'error' }) : json(200, { status: 'ok' });
}

// ---------------------------------------------------------------- the members' actions
const chanShape = (c: Chan) => ({ id: c.id, name: c.name, audience: c.audience, kind: c.kind, status: c.status, number: c.number ?? null, since: c.since ?? null, last_message_at: c.last_message_at ?? null,
  history: isObj(c.meta.history) ? c.meta.history : null, contacts: isObj(c.meta.contacts) ? c.meta.contacts : null });
async function channelOf(deps: Deps, id = 'wa1') { const c = await chanOf(deps, id); return c ? chanShape(c) : null; }
// the numbers' state (cs.view): every WhatsApp number with its role, kind, state and whether its Meta link is there; the admin also
// the app's configuration and each linked number on Meta (still on the Business app? its display and verified name). `channel` /
// `linked` / `number` stay WhatsApp 1's, as before 0214.
async function status(deps: Deps, who: Who) {
  if (!who.view) return json(401, { error: 'unauthorized' });
  const chans = await waChans(deps); const links = new Map<string, Link | null>();
  for (const c of chans) links.set(c.id, c.kind === 'meta' ? await linkOf(deps, c.id) : null);
  const numbers: Json[] = chans.map((c) => ({ ...chanShape(c), linked: !!links.get(c.id) }));
  const wa1 = chans.find((c) => c.id === 'wa1');
  const out: Json = { result: 'ok', linked: !!links.get('wa1'), channel: wa1 ? chanShape(wa1) : null, numbers };
  if (who.admin) {
    out.configured = !!appOf(deps.env); out.config_id = !!configOf(deps.env); out.verify_configured = !!(deps.env.META_VERIFY_TOKEN ?? '').trim(); out.webhook_url = webhookUrl(deps.env); out.redirect = redirectUri(deps.env);
    for (const n of numbers) {
      const link = links.get(String(n.id)); if (!link) continue;
      n.meta_number = { display: link.display, name: link.name, waba_id: link.waba_id };
      try { const p = phonesOf({ data: [await graph(deps, 'GET', waPath.phone(link.phone_id), { token: link.token })] })[0]; n.meta_number.biz_app = p?.biz_app ?? null; n.meta_number.platform = p?.platform ?? null; } catch (e) { n.number_error = e instanceof GraphError ? e.code : 'error'; }
      if (n.id === 'wa1') { out.number = n.meta_number; if (n.number_error) out.number_error = n.number_error; }
    }
  }
  return json(200, out);
}
async function connectStart(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const ch = await targetOf(deps, args); if (ch === 'bad') return json(400, { error: 'bad_request', field: 'channel' });
  if (ch.kind === 'qr' && (ch.status === 'connected' || await qrLinked(deps, ch.id))) return json(409, { error: 'qr_linked' }); // a number linked by QR (even offline now — 0216): unlink it there first
  const app = appOf(deps.env); const config = configOf(deps.env);
  if (!app || !config) return json(503, { error: 'not_configured', configured: !!app, config_id: !!config });
  const state = STATE_PREFIX + randomText();
  const { error } = await deps.db.from('cs_oauth_states').insert({ state, verifier: randomText(48), channel: ch.id, created_by: who.uid, created_at: deps.now() });
  if (error) return json(500, { error: 'failed' });
  // the sign-in runs through Meta's JavaScript SDK on app/wa-connect.html (FB.login with the configuration — the plain dialog url
  // answers 500 for Embedded Signup, seen live 4 Nov); the url stays for reference. app id and config id are public (Meta puts both
  // in its own landing page url), nothing secret leaves here.
  return json(200, { result: 'ok', state, channel: ch.id, url: waAuthUrl(app.id, redirectUri(deps.env), state, config), sdk: { app_id: app.id, config_id: config, version: WA_GRAPH_VERSION, extras: EXTRAS } });
}
async function requestSync(deps: Deps, channel: string, link: Link, type: 'history' | 'contacts') {
  const key = type === 'history' ? 'history' : 'contacts';
  try { const r = await graph(deps, 'POST', waPath.sync(link.phone_id), { token: link.token, body: syncBody(type) }); await patchMeta(deps, channel, { [key]: { requested_at: deps.now(), request_id: typeof r.request_id === 'string' ? r.request_id.slice(0, 80) : null } }); return { ok: true }; }
  catch (e) { const code = e instanceof GraphError ? e.code : 'error'; await patchMeta(deps, channel, { [key]: { requested_at: deps.now(), error: code } }); return { ok: false, code }; }
}
// a number Meta gave is linked to one of our numbers only (0214): the other channel it already sits on, else null
async function takenBy(deps: Deps, phoneId: string, except: string): Promise<Chan | null> {
  return (await waChans(deps)).find((c) => c.id !== except && c.kind === 'meta' && c.status !== 'disconnected' && String(c.meta.phone_id ?? '') === phoneId) ?? null;
}
// the app stays subscribed to a WhatsApp account (WABA) while another of our numbers is linked on it
async function wabaShared(deps: Deps, wabaId: string, except: string): Promise<boolean> {
  return (await waChans(deps)).some((c) => c.id !== except && c.kind === 'meta' && c.status !== 'disconnected' && String(c.meta.waba_id ?? '') === wabaId);
}
// the link written for a number (Embedded Signup or a token): the old WABA unsubscribed when no other number needs it, the secret,
// the row (kind «meta» — the makers' wa2 leaves the QR bridge while linked here — connected, the number, the ids)
async function saveLink(deps: Deps, ch: Chan, link: Link, meta: Json) {
  const before = await linkOf(deps, ch.id);
  if (before && before.waba_id !== link.waba_id && !(await wabaShared(deps, before.waba_id, ch.id))) { try { await graph(deps, 'DELETE', waPath.subscribe(before.waba_id), { token: before.token }); } catch { /* the old token may be gone */ } }
  await linkSet(deps, ch.id, link);
  const now = deps.now();
  await deps.db.from('cs_channels').update({ kind: 'meta', status: 'connected', number: link.display, since: now, meta, updated_at: now }).eq('id', ch.id);
}
async function connectCallback(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const app = appOf(deps.env); if (!app) return json(503, { error: 'not_configured' });
  const code = typeof args.code === 'string' && /^[A-Za-z0-9._~#-]{8,2048}$/.test(args.code) ? args.code : null;
  const state = typeof args.state === 'string' && /^wa_[A-Za-z0-9_-]{32,125}$/.test(args.state) ? args.state : null;
  if (!code) return json(400, { error: 'bad_request', field: 'code' });
  if (!state) return json(400, { error: 'bad_request', field: 'state' });
  const { data: found } = await deps.db.from('cs_oauth_states').select('state, channel, created_at, used_at').eq('state', state).maybeSingle();
  const row = isObj(found) && isWa(found.channel) ? { createdAt: String(found.created_at ?? ''), used: !!found.used_at, channel: String(found.channel) } : null;
  if (row && !row.used) await deps.db.from('cs_oauth_states').update({ used_at: deps.now() }).eq('state', state);
  if (!row || row.used || Date.parse(deps.now()) - Date.parse(row.createdAt) > STATE_MINUTES * 60_000) return json(400, { error: 'bad_request', field: 'state' });
  const ch = await chanOf(deps, row.channel); if (!ch) return json(400, { error: 'bad_request', field: 'state' });
  let link: Link;
  try {
    // a code from the JavaScript SDK (FB.login) is exchanged without a redirect_uri; one from the dialog with ours
    const t = await graph(deps, 'GET', (args.sdk === true ? waPath.tokenExchangeSdk(app.id, code) : waPath.tokenExchange(app.id, redirectUri(deps.env), code)) + encodeURIComponent(app.secret));
    const token = typeof t.access_token === 'string' ? t.access_token : '';
    if (!token) throw new GraphError('graph_no_token');
    // the WABA: the token's own scopes; the session info the SDK page saw (waba_id) is a hint only — it is used when the token can read it
    const hint = typeof args.waba_id === 'string' && /^\d{5,30}$/.test(args.waba_id) ? args.waba_id : null;
    const scoped = wabaIdsOf(await graph(deps, 'GET', waPath.debugToken(token), { token: app.id + '|' + app.secret }));
    const wabas = hint && !scoped.includes(hint) ? [hint, ...scoped] : scoped;
    if (!wabas.length) return json(400, { error: 'no_account' });
    let picked: { waba: string; phone: ReturnType<typeof phonesOf>[number] } | null = null;
    for (const waba of wabas) {
      let list: ReturnType<typeof phonesOf> = [];
      try { list = phonesOf(await graph(deps, 'GET', waPath.phones(waba), { token })); } catch (e) { if (waba === hint && !scoped.includes(hint)) continue; throw e; } // a hint the token cannot read is skipped
      const want = typeof args.phone_id === 'string' && /^\d{5,30}$/.test(args.phone_id) ? args.phone_id : null;
      const p = (want && list.find((x: Json) => x.id === want)) || list[0];
      if (p) { picked = { waba, phone: p }; break; }
    }
    if (!picked) return json(400, { error: 'no_number' });
    const other = await takenBy(deps, picked.phone.id, ch.id); if (other) return json(409, { error: 'number_taken', channel: other.id, name: other.name });
    await graph(deps, 'POST', waPath.subscribe(picked.waba), { token });
    link = { token, waba_id: picked.waba, phone_id: picked.phone.id, display: picked.phone.display, name: picked.phone.name, linked_by: who.uid, linked_at: deps.now() };
  } catch (e) { return graphFail(e); }
  await saveLink(deps, ch, link, { waba_id: link.waba_id, phone_id: link.phone_id, name: link.name });
  // Meta shares the contacts and the history once, within 24 hours of the link: asked for now (contacts first, as Meta documents)
  const contacts = await requestSync(deps, ch.id, link, 'contacts');
  const history = await requestSync(deps, ch.id, link, 'history');
  await logActivity(deps, who, 'cs.channel.connect', ch.id, link.name ?? 'whatsapp');
  return json(200, { result: 'ok', linked: true, channel_id: ch.id, number: { display: link.display, name: link.name }, sync: { contacts: contacts.ok ? 'requested' : contacts.code, history: history.ok ? 'requested' : history.code }, channel: await channelOf(deps, ch.id) });
}
// the admin links a number by hand with a token (2 Dec — the owner's coexistence number sits in the business portfolio of the app
// itself, so Embedded Signup refuses it: #3441128; a System User token with the WABA assigned is Meta's way for that). The token
// alone is enough: its WABAs from debug_token (the WhatsApp scopes, else the business_management portfolios' owned / client WABAs —
// read only), their numbers, then the one asked for / the only one / the only one on the WhatsApp Business app; more than one →
// { result: 'choose', numbers } (ids, display, name — the page asks again with phone_id). waba_id / phone_id stay optional (the
// App Review test number of 4 Nov from API Setup). The app is subscribed to the WABA, the link goes to Vault like the Embedded
// Signup one, and a number on the WhatsApp Business app gets the contacts then the history asked for (a refusal is kept with its
// code — Meta answers within 24 hours of the onboarding only); a test number gets none. The token never comes back, never reaches a log.
const NUM_RE = /^\d{5,30}$/;
const optId = (v: unknown) => (v === undefined || v === null || (typeof v === 'string' && !v.trim()) ? '' : typeof v === 'string' && NUM_RE.test(v.trim()) ? v.trim() : null);
async function wabasOfToken(deps: Deps, token: string): Promise<string[] | 'bad_token'> {
  const app = appOf(deps.env);
  const dbg = await graph(deps, 'GET', waPath.debugToken(token), { token: app ? app.id + '|' + app.secret : token });
  if (tokenValidOf(dbg) === false) return 'bad_token';
  const direct = wabaIdsOf(dbg);
  if (direct.length) return direct;
  // what the token said, for the next look (scope names and id counts only — never the token, never an id)
  await logEvent(deps, { object: 'whatsapp', entry_id: 'connect_token', status: 'ignored', error: 'no_waba_scope', summary: scopeShapeOf(dbg) });
  const out = new Set<string>();
  for (const biz of businessIdsOf(dbg).slice(0, 5)) {
    for (const kind of ['owned', 'client']) {
      try { for (const id of idsOf(await graph(deps, 'GET', waPath.businessWabas(biz, kind), { token }))) out.add(id); } catch { /* a portfolio edge the token cannot read is skipped */ }
    }
  }
  return [...out];
}
async function connectToken(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const ch = await targetOf(deps, args); if (ch === 'bad') return json(400, { error: 'bad_request', field: 'channel' });
  if (ch.kind === 'qr' && (ch.status === 'connected' || await qrLinked(deps, ch.id))) return json(409, { error: 'qr_linked' });
  const token = typeof args.token === 'string' && /^[A-Za-z0-9_-]{40,1024}$/.test(args.token.trim()) ? args.token.trim() : null;
  const waba = optId(args.waba_id); const phoneId = optId(args.phone_id);
  if (!token) return json(400, { error: 'bad_request', field: 'token' });
  if (waba === null) return json(400, { error: 'bad_request', field: 'waba_id' });
  if (phoneId === null) return json(400, { error: 'bad_request', field: 'phone_id' });
  let link: Link; let bizApp = false;
  try {
    const found = waba ? [waba] : await wabasOfToken(deps, token);
    if (found === 'bad_token') return json(400, { error: 'bad_token' });
    if (!found.length) return json(400, { error: 'no_account' });
    const numbers: { waba: string; phone: ReturnType<typeof phonesOf>[number] }[] = [];
    for (const w of found.slice(0, 10)) {
      try { for (const p of phonesOf(await graph(deps, 'GET', waPath.phones(w), { token }))) numbers.push({ waba: w, phone: p }); }
      catch (e) { if (waba) throw e; } // a WABA named by hand must be readable; one found on the token that is not is skipped
    }
    if (!numbers.length) return json(400, { error: 'no_number' });
    // a number already linked to another of our numbers is never picked by itself (0214); the admin's choice names where it sits
    const taken = new Map<string, Chan>(); for (const n of numbers) { const t = await takenBy(deps, n.phone.id, ch.id); if (t) taken.set(n.phone.id, t); }
    const free = numbers.filter((n) => !taken.has(n.phone.id));
    const picked = phoneId ? pickNumber(numbers, phoneId) : pickNumber(free, null);
    if (!picked && phoneId) return json(400, { error: 'no_number' });
    if (!picked) return json(200, { result: 'choose', numbers: numbers.map((n) => ({ id: n.phone.id, waba_id: n.waba, display: n.phone.display, name: n.phone.name, biz_app: n.phone.biz_app, taken: taken.has(n.phone.id) ? { channel: taken.get(n.phone.id)!.id, name: taken.get(n.phone.id)!.name } : null })) });
    const other = taken.get(picked.phone.id); if (other) return json(409, { error: 'number_taken', channel: other.id, name: other.name });
    await graph(deps, 'POST', waPath.subscribe(picked.waba), { token });
    bizApp = picked.phone.biz_app;
    link = { token, waba_id: picked.waba, phone_id: picked.phone.id, display: picked.phone.display, name: picked.phone.name, linked_by: who.uid, linked_at: deps.now() };
  } catch (e) { return graphFail(e); }
  await saveLink(deps, ch, link, { waba_id: link.waba_id, phone_id: link.phone_id, name: link.name, manual: true, biz_app: bizApp });
  // a coexistence number: the contacts then the history, as connectCallback (a test number off the app has neither)
  let syncOut: Json | null = null;
  if (bizApp) {
    const contacts = await requestSync(deps, ch.id, link, 'contacts');
    const history = await requestSync(deps, ch.id, link, 'history');
    syncOut = { contacts: contacts.ok ? 'requested' : contacts.code, history: history.ok ? 'requested' : history.code };
  }
  await logActivity(deps, who, 'cs.channel.connect', ch.id, 'manual · ' + (link.name ?? 'whatsapp') + (syncOut ? ' · sync ' + syncOut.contacts + '/' + syncOut.history : ''));
  return json(200, { result: 'ok', linked: true, manual: true, channel_id: ch.id, number: { display: link.display, name: link.name, biz_app: bizApp }, sync: syncOut, channel: await channelOf(deps, ch.id) });
}
async function sync(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const type = args.type === 'history' ? 'history' : args.type === 'contacts' ? 'contacts' : null;
  if (!type) return json(400, { error: 'bad_request', field: 'type' });
  const ch = await targetOf(deps, args); if (ch === 'bad') return json(400, { error: 'bad_request', field: 'channel' });
  const link = await linkOf(deps, ch.id); if (!link) return json(503, { error: 'not_linked' });
  const r = await requestSync(deps, ch.id, link, type);
  await logActivity(deps, who, 'cs.channel.sync', ch.id, type + (r.ok ? '' : ' · ' + r.code));
  return r.ok ? json(200, { result: 'ok', type }) : json(502, { error: r.code, type });
}
// a number unlinked: the app's subscription to its WABA goes only when no other of our numbers is linked there; the makers' wa2 goes
// back to the QR bridge's kind (the next link chooses again — Safwat «أختار وقت الربط»)
async function disconnect(deps: Deps, who: Who, args: Json) {
  if (!who.admin) return json(401, { error: 'unauthorized' });
  const ch = await targetOf(deps, args); if (ch === 'bad') return json(400, { error: 'bad_request', field: 'channel' });
  if (ch.kind !== 'meta') return json(409, { error: 'not_meta' });
  const link = await linkOf(deps, ch.id);
  if (link && !(await wabaShared(deps, link.waba_id, ch.id))) { try { await graph(deps, 'DELETE', waPath.subscribe(link.waba_id), { token: link.token }); } catch { /* best effort */ } }
  await linkSet(deps, ch.id, null);
  await deps.db.from('cs_channels').update({ status: 'disconnected', number: null, since: null, meta: {}, ...(ch.id === 'wa2' ? { kind: 'qr' } : {}), updated_at: deps.now() }).eq('id', ch.id);
  await logActivity(deps, who, 'cs.channel.disconnect', ch.id, link ? link.name ?? 'whatsapp' : null);
  return json(200, { result: 'ok', linked: false, channel_id: ch.id, channel: await channelOf(deps, ch.id) });
}
async function send(deps: Deps, who: Who, args: Json) {
  if (!who.reply) return json(401, { error: 'unauthorized' });
  const id = typeof args.message_id === 'string' && UUID.test(args.message_id) ? args.message_id : null;
  if (!id) return json(400, { error: 'bad_request', field: 'message_id' });
  const { data: m } = await deps.db.from('cs_messages').select('id, conversation_id, kind, text, author, delivery, meta').eq('id', id).maybeSingle();
  if (!isObj(m)) return json(404, { error: 'not_found' });
  if (m.kind !== 'out' || m.delivery !== 'queued') return json(409, { error: 'not_queued', delivery: m.delivery ?? null });
  if (!who.admin && m.author && m.author !== who.uid) return json(401, { error: 'unauthorized' });
  const { data: v } = await deps.db.from('cs_conversations').select('id, seg, channel, external_id, customer_id, vendor_id, member_id, assignee').eq('id', m.conversation_id).maybeSingle();
  if (!isObj(v) || !canSee(who, v)) return json(404, { error: 'not_found' });
  const ch = await chanOf(deps, v.channel); // any WhatsApp number on Meta (0214), the customers' or the makers'
  if (!ch || ch.kind !== 'meta') return json(400, { error: 'bad_request', field: 'channel' });
  // a thread goes out from a number of its own kind only (0215 — the security review): the team's number to the team's threads, the
  // makers' to the makers', the customers' to the customers' — a thread left on a number whose kind changed stays unsent
  if (audienceOf(ch) !== (v.seg === 'team' || v.seg === 'vendors' ? v.seg : 'customers')) {
    await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...(isObj(m.meta) ? m.meta : {}), error: 'wrong_number' } }).eq('id', m.id);
    return json(409, { error: 'wrong_number', delivery: 'failed' });
  }
  let phone = v.external_id ? String(v.external_id) : null;
  if (!phone && v.customer_id) { const { data: cu } = await deps.db.from('cs_customers').select('phone').eq('id', v.customer_id).maybeSingle(); phone = isObj(cu) && cu.phone ? String(cu.phone) : null; }
  if (!phone && v.vendor_id) { const { data: vd } = await deps.db.from('vendors').select('phone').eq('id', v.vendor_id).maybeSingle(); phone = isObj(vd) && vd.phone ? normPhone(vd.phone) : null; }
  if (!phone && v.member_id) { const { data: pm } = await deps.db.from('profiles').select('phone').eq('id', v.member_id).maybeSingle(); phone = isObj(pm) && pm.phone ? normPhone(pm.phone) : null; }
  const waId = phone ? waIdOfPhone(phone) : null;
  if (!waId) return json(409, { error: 'no_phone' });
  const link = await linkOf(deps, ch.id); if (!link) return json(503, { error: 'not_linked' });
  const meta = isObj(m.meta) ? m.meta : {};
  // phase 13 T3: an attachment of the member (cs-media/<their uid>/…) goes out by a signed link; the caption is the row's text unless it is the placeholder
  let body: Json = textBody(waId, String(m.text));
  if (isObj(meta.media) && typeof meta.media.path === 'string') {
    if (!meta.media.path.startsWith((m.author ?? '') + '/') && !who.admin) return json(401, { error: 'unauthorized' });
    const { data: sg } = await deps.db.storage.from(MEDIA_BUCKET).createSignedUrl(meta.media.path, MEDIA_SIGN_SECONDS);
    if (!sg?.signedUrl) return json(409, { error: 'no_media' });
    body = mediaBody(waId, meta.media, sg.signedUrl, String(m.text).startsWith('📎') ? '' : String(m.text));
  }
  try {
    const wamid = sentIdOf(await graph(deps, 'POST', waPath.send(link.phone_id), { token: link.token, body }));
    const { error } = await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: wamid }).eq('id', m.id);
    if (error) throw new Error('cs_messages: ' + (error.code ?? 'update'));
    await logActivity(deps, who, 'cs.channel.send', String(v.id), 'whatsapp' + (ch.id === 'wa1' ? '' : ' · ' + ch.id));
    return json(200, { result: 'ok', delivery: 'sent', external_id: wamid });
  } catch (e) {
    if (!(e instanceof GraphError)) throw e;
    await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { ...meta, error: e.code } }).eq('id', m.id);
    await logActivity(deps, who, 'cs.channel.failed', String(v.id), e.code);
    return json(502, { error: e.code, status: e.status, delivery: 'failed' });
  }
}

// ---------------------------------------------------------------- a customer's media (phase 13 T3, decision 6)
// Meta's media links need the token, so the browser cannot open them: the function fetches the bytes once (≤ 10 MB) into the private
// bucket under inbound/<message id> and answers a signed link; a second ask signs the kept file. Nothing about the file is logged.
async function graphBytes(deps: Deps, url: string, token: string): Promise<{ bytes: Uint8Array; type: string }> {
  const f = deps.fetch ?? fetch; const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), GRAPH_MS * 2);
  let res: Response;
  try { res = await f(url, { headers: { authorization: 'Bearer ' + token }, signal: ctl.signal, redirect: 'follow' }); }
  catch (e) { throw new GraphError((e as Error)?.name === 'AbortError' ? 'graph_timeout' : 'graph_network'); }
  finally { clearTimeout(timer); }
  if (!res.ok) throw new GraphError('graph_media_' + res.status, res.status);
  // the size is checked before anything is read (Content-Length), then while streaming — a body past MEDIA_MAX is dropped mid-way
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MEDIA_MAX) { try { await res.body?.cancel(); } catch { /* nothing to free */ } throw new GraphError('media_too_large'); }
  const buf = await readCapped(res, MEDIA_MAX);
  return { bytes: buf, type: (res.headers.get('content-type') ?? '').split(';')[0].trim() };
}
async function readCapped(res: Response, max: number): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(); const parts: Uint8Array[] = []; let total = 0;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    total += value.byteLength; if (total > max) { try { await reader.cancel(); } catch { /* already closed */ } throw new GraphError('media_too_large'); }
    parts.push(value);
  }
  const out = new Uint8Array(total); let at = 0; for (const p of parts) { out.set(p, at); at += p.byteLength; } return out;
}
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/amr': 'amr' };
async function mediaUrl(deps: Deps, who: Who, args: Json) {
  if (!who.view) return json(401, { error: 'unauthorized' });
  const id = typeof args.message_id === 'string' && UUID.test(args.message_id) ? args.message_id : null;
  if (!id) return json(400, { error: 'bad_request', field: 'message_id' });
  const { data: m } = await deps.db.from('cs_messages').select('id, conversation_id, kind, author, meta').eq('id', id).maybeSingle();
  if (!isObj(m)) return json(404, { error: 'not_found' });
  const { data: v } = await deps.db.from('cs_conversations').select('id, seg, channel, assignee').eq('id', m.conversation_id).maybeSingle();
  if (!isObj(v) || !canSee(who, v)) return json(404, { error: 'not_found' });
  const meta = isObj(m.meta) ? m.meta : {};
  const sign = async (path: string) => { const { data: sg } = await deps.db.storage.from(MEDIA_BUCKET).createSignedUrl(path, MEDIA_SIGN_SECONDS); return sg?.signedUrl ? json(200, { result: 'ok', url: sg.signedUrl, type: meta.mime ?? null }) : json(409, { error: 'no_media' }); };
  // only a path tied to this row is ever signed (security review): the server's own inbound/<id>.<ext> on a customer's message, or the
  // author's own folder on a member's message — a meta that points anywhere else is treated as no media
  const inboundPath = typeof meta.media_path === 'string' && m.kind === 'in' && meta.media_path.startsWith('inbound/' + id + '.') && /^inbound\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/.test(meta.media_path) ? meta.media_path : null;
  if (inboundPath) return await sign(inboundPath);
  const ownPath = isObj(meta.media) && typeof meta.media.path === 'string' && m.kind === 'out' && typeof m.author === 'string' && m.author && meta.media.path.startsWith(m.author + '/') && !meta.media.path.includes('..') ? meta.media.path : null;
  if (ownPath) return await sign(ownPath);
  const mediaId = m.kind === 'in' && typeof meta.media_id === 'string' && /^\d{5,40}$/.test(meta.media_id) ? meta.media_id : null;
  if (!mediaId) return json(409, { error: 'no_media' });
  const link = isWa(v.channel) ? await linkOf(deps, String(v.channel)) : null; if (!link) return json(503, { error: 'not_linked' });
  try {
    const info = await graph(deps, 'GET', WA_GRAPH + '/' + mediaId, { token: link.token });
    const url = typeof info.url === 'string' && /^https:\/\//.test(info.url) ? info.url : null; if (!url) throw new GraphError('graph_no_media');
    if (Number(info.file_size ?? 0) > MEDIA_MAX) throw new GraphError('media_too_large'); // Meta's own size before any download
    const got = await graphBytes(deps, url, link.token);
    const type = typeof info.mime_type === 'string' && info.mime_type ? String(info.mime_type).split(';')[0] : got.type || String(meta.mime ?? 'application/octet-stream');
    const path = 'inbound/' + id + '.' + (EXT[type] ?? 'bin');
    const up = await deps.db.storage.from(MEDIA_BUCKET).upload(path, got.bytes, { contentType: type, upsert: true });
    if (up.error) return json(500, { error: 'failed' });
    await deps.db.from('cs_messages').update({ meta: { ...meta, media_path: path, mime: type } }).eq('id', id);
    return await sign(path);
  } catch (e) { return graphFail(e); }
}

// ---------------------------------------------------------------- the campaigns (phase 13 T1; any customers' number here since 22 Dec)
const campaignTemplate = async (deps: Deps, id: unknown) => { if (typeof id !== 'string' || !UUID.test(id)) return null; const { data } = await deps.db.from('cs_templates').select('id, name, body, wa_template, wa_vars, active').eq('id', id).maybeSingle(); return templateOk(data) ? data as Json : null; };
// one template send: the row in the customer's conversation on this number first (queued, automatic: the thread's status, its waiting and
// the auto-reply stay as they were; a new one is closed until he answers), then Graph; the row and the recipient follow
type Target = { cu: Json; phone: string; waId: string; params: string[] };
// who gets this recipient's send: the last look (cs_campaign_gate — said no, blocked, merged, left out, waiting for an order …), then a
// phone and a value for every variable of the template — without them the recipient fails and nothing is sent
async function campaignTarget(deps: Deps, k: Json, tpl: Json, r: Json, safety: Safety): Promise<Target | 'opted_out' | 'skipped' | 'failed'> {
  const now = deps.now();
  const why = await gate(deps.db, Number(r.id), safety);
  if (why) { await holdBack(deps.db, Number(r.id), why, now); return why === 'opted_out' ? 'opted_out' : 'skipped'; }
  const { data } = await deps.db.from('cs_customers').select('id, name, phone').eq('id', r.customer_id).maybeSingle(); const cu: Json = isObj(data) ? data : { id: r.customer_id };
  const phone = String(r.phone || cu.phone || ''); const waId = phone ? waIdOfPhone(phone) : null;
  const fail = async (code: string) => { await deps.db.from('cs_campaign_recipients').update({ status: 'failed', error: code, at: now, claimed_at: null }).eq('id', r.id); return 'failed' as const; };
  if (!waId) return fail('no_phone');
  const { params, missing } = campaignParams(tpl, { name: cu.name, code: k.discount_code });
  if (missing.length) return fail('missing_var');
  return { cu, phone, waId, params };
}
async function sendCampaignOne(deps: Deps, ch: Chan, link: Link, k: Json, tpl: Json, r: Json, lang: string, t: Target): Promise<'sent' | 'failed'> {
  const now = deps.now(); const { cu, phone, waId, params } = t;
  const fail = async (code: string) => { await deps.db.from('cs_campaign_recipients').update({ status: 'failed', error: code, at: now, claimed_at: null }).eq('id', r.id); return 'failed' as const; };
  const conv = await conversationOf(deps, ch, phone, { seg: 'customers', customerId: String(cu.id) }, { status: 'اتحلت' });
  const { data: made, error } = await deps.db.from('cs_messages').insert({ conversation_id: conv.id, kind: 'auto', text: campaignPreview(tpl, { name: cu.name, code: k.discount_code }), author: null, delivery: 'queued', meta: { campaign_id: k.id, recipient_id: r.id, tpl: tpl.wa_template }, created_at: now }).select('id').single();
  if (error || !isObj(made)) throw new Error('cs_messages: ' + (error?.code ?? 'insert'));
  try {
    const wamid = sentIdOf(await graph(deps, 'POST', waPath.send(link.phone_id), { token: link.token, body: templateBody(waId, tpl.wa_template, lang, params) }));
    await deps.db.from('cs_messages').update({ delivery: 'sent', external_id: wamid }).eq('id', made.id);
    await deps.db.from('cs_campaign_recipients').update({ status: 'sent', wa_id: wamid, at: now, error: null, claimed_at: null }).eq('id', r.id);
    return 'sent';
  } catch (e) {
    if (!(e instanceof GraphError)) throw e;
    await deps.db.from('cs_messages').update({ delivery: 'failed', meta: { campaign_id: k.id, recipient_id: r.id, tpl: tpl.wa_template, error: e.code } }).eq('id', made.id);
    return fail(e.code);
  }
}
// one number's campaigns in this tick
async function numberTick(deps: Deps, ch: Chan, link: Link, lang: string, safety: Safety, startMs: number, s: Summary) {
  const now = deps.now(); const nowMs = Date.parse(now); const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)));
  const { data: running } = await deps.db.from('cs_campaigns').select('id, template_id, discount_code, cap_per_day, min_delay_s').eq('channel', ch.id).eq('status', RUNNING).order('scheduled_at');
  if (!Array.isArray(running) || !running.length) return;
  const facts = await factsOf(deps.db, ch.id, now); const today: Json = isObj(facts.by) ? facts.by : {};
  for (const k of running) {
    const tpl = await campaignTemplate(deps, k.template_id);
    if (!tpl) { await stopFor(deps.db, String(k.id), 'no_template', safety); bump(s, 'no_template'); continue; }
    // a tick may still be sending when the next minute's fires: a row claimed within CLAIM_MS is another tick's (counted against the
    // cap as in flight), and the claim itself is conditional — a row somebody claimed first is skipped, never sent twice (paid sends).
    // One claimed longer ago ended with no word: it may have gone, so it is given up («uncertain»), not sent again (22 Dec)
    const stale = new Date(nowMs - CLAIM_MS).toISOString();
    const { data: queuedAll } = await deps.db.from('cs_campaign_recipients').select('id, customer_id, phone, claimed_at').eq('campaign_id', k.id).eq('status', 'queued').order('id');
    const all: Json[] = [];
    for (const r of Array.isArray(queuedAll) ? queuedAll : []) { if (r.claimed_at && String(r.claimed_at) < stale) { await lostClaim(deps.db, r); bump(s, 'uncertain'); } else all.push(r); }
    const inFlight = all.filter((r) => r.claimed_at).length;
    const room = Math.min(perTick(k.min_delay_s), (Number(k.cap_per_day) || 300) - (Number(today[k.id]) || 0) - inFlight);
    if (!all.length) { await figures(deps.db, String(k.id), safety); bump(s, 'finished'); continue; }
    if (room <= 0) { bump(s, 'cap'); continue; }
    let calls = 0; let looks = 0;
    for (const r of all.filter((x) => !x.claimed_at)) { // the ones held back are not sends: the tick goes on to the next (40 looks at most)
      if (calls >= room || looks >= 40) break;
      if (Date.parse(deps.now()) - startMs > TICK_BUDGET_MS) { bump(s, 'budget'); break; }
      looks += 1;
      const { data: got } = await deps.db.from('cs_campaign_recipients').update({ claimed_at: deps.now() }).eq('id', r.id).eq('status', 'queued').is('claimed_at', null).select('id');
      if (!Array.isArray(got) || !got.length) { bump(s, 'raced'); continue; } // another tick took it
      const t = await campaignTarget(deps, k, tpl, r, safety);
      if (typeof t === 'string') { bump(s, t); continue; } // no Graph call: no pause
      if (calls > 0) await sleep((Number(k.min_delay_s) || 20) * 1000);
      bump(s, await sendCampaignOne(deps, ch, link, k, tpl, r, lang, t)); calls += 1;
    }
    await figures(deps.db, String(k.id), safety);
  }
}
export async function campaignTick(deps: Deps): Promise<Json> {
  const startMs = Date.parse(deps.now()); const s: Summary = {};
  const cfg = await csSettings(deps);
  if (!cfg.live.campaigns) return { result: 'ok', skipped: 'off' };
  // the customers' numbers on Meta that do the campaigns (0285; before it the column is not there: none). One by QR is cs-wa's
  const { data: rows, error } = await deps.db.from('cs_channels').select(CHAN_COLS).eq('kind', 'meta').eq('campaigns', true);
  const nums = error ? [] : waRows(Array.isArray(rows) ? rows : []).filter((c: Json) => audienceOf(c) === 'customers').map(toChan);
  if (!nums.length) return { result: 'ok', skipped: 'no_number' };
  const safety = await safetyOf(deps.db); const now = deps.now(); const open = rules.hours(Date.parse(now), safety).open; let held = '';
  for (const ch of nums) {
    await deps.db.from('cs_campaigns').update({ status: RUNNING }).eq('channel', ch.id).eq('status', SCHEDULED).lte('scheduled_at', now);
    const link = ch.status === 'connected' ? await linkOf(deps, ch.id) : null;
    const why = !open ? 'hours' : ch.status !== 'connected' ? 'disconnected' : !link ? 'not_linked' : '';
    if (why) { held = why; continue; }
    await numberTick(deps, ch, link!, cfg.auto.waLang, safety, startMs, s); bump(s, 'numbers');
  }
  if (!s.numbers) return { result: 'ok', skipped: held };
  delete s.numbers;
  await logEvent(deps, { object: 'whatsapp', status: 'ok', summary: { campaign_tick: 1, ...s } });
  return { result: 'ok', ...s };
}
async function campaignTest(deps: Deps, who: Who, args: Json) {
  if (!who.manage) return json(401, { error: 'unauthorized' });
  const tpl = await campaignTemplate(deps, args.template_id); if (!tpl) return json(400, { error: 'bad_request', field: 'template_id' });
  const waId = typeof args.phone === 'string' ? waIdOfPhone(args.phone) : null; if (!waId) return json(400, { error: 'bad_request', field: 'phone' });
  const code = typeof args.code === 'string' && args.code.trim() ? args.code.trim().slice(0, 40) : SAMPLE_VARS['كود_الخصم'];
  const ch = await chanOf(deps, args.channel ?? 'wa1'); if (!ch || audienceOf(ch) !== 'customers' || ch.kind !== 'meta') return json(400, { error: 'bad_request', field: 'channel' }); // the campaign's own number
  const link = await linkOf(deps, ch.id); if (!link) return json(503, { error: 'not_linked' });
  const { params, missing } = campaignParams(tpl, { name: SAMPLE_VARS['اسم_العميل'], code });
  if (missing.length) return json(400, { error: 'bad_request', field: 'wa_vars' });
  const cfg = await csSettings(deps);
  try {
    const wamid = sentIdOf(await graph(deps, 'POST', waPath.send(link.phone_id), { token: link.token, body: templateBody(waId, tpl.wa_template, cfg.auto.waLang, params) }));
    await logActivity(deps, who, 'cs.campaign.test', String(tpl.id), tpl.wa_template);
    return json(200, { result: 'ok', external_id: wamid, template: tpl.wa_template });
  } catch (e) {
    if (!(e instanceof GraphError)) throw e;
    await logActivity(deps, who, 'cs.campaign.test_failed', String(tpl.id), e.code);
    return json(502, { error: e.code, status: e.status });
  }
}

// ---------------------------------------------------------------- entry
export async function handler(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    const u = new URL(req.url); const token = (deps.env.META_VERIFY_TOKEN ?? '').trim();
    if (u.searchParams.get('hub.mode') === 'subscribe' && token && u.searchParams.get('hub.verify_token') === token && u.searchParams.get('hub.challenge')) {
      return new Response(String(u.searchParams.get('hub.challenge')).slice(0, 200), { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }
    return json(403, { error: 'verify_failed' });
  }
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (!req.headers.get('authorization') && req.headers.get('x-hub-signature-256')) return webhook(req, deps);
  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'bad_json' }); }
  const args: Json = isObj(body) ? body : {};
  const action = typeof args.action === 'string' ? args.action : '';
  const syncSecret = req.headers.get('x-sync-secret');
  if (syncSecret && !req.headers.get('authorization')) { // the cron (0063): campaign_tick only
    if (action !== 'campaign_tick' || !(await syncAllowed(deps, syncSecret))) return json(401, { error: 'unauthorized' });
    try { return json(200, await campaignTick(deps)); } catch (e) { console.error('cs-whatsapp campaign_tick: ' + errText(e)); return json(500, { error: 'failed' }); }
  }
  const who = await whoIs(req, deps);
  if (!who) return json(401, { error: 'unauthorized' });
  if (!ACTIONS.includes(action)) return json(400, { error: 'unknown_action' });
  try {
    if (action === 'status') return await status(deps, who);
    if (action === 'campaign_test') return await campaignTest(deps, who, args);
    if (action === 'media_url') return await mediaUrl(deps, who, args);
    if (action === 'campaign_tick') return who.admin ? json(200, await campaignTick(deps)) : json(401, { error: 'unauthorized' });
    if (action === 'connect_start') return await connectStart(deps, who, args);
    if (action === 'connect_callback') return await connectCallback(deps, who, args);
    if (action === 'connect_token') return await connectToken(deps, who, args);
    if (action === 'sync') return await sync(deps, who, args);
    if (action === 'disconnect') return await disconnect(deps, who, args);
    return await send(deps, who, args);
  } catch (e) {
    console.error('cs-whatsapp ' + action + ': ' + errText(e));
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
