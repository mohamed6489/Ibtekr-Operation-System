// The WhatsApp numbers by QR through the wa-bridge service (phase 6.4 decisions 21–22; any number since 0216) and the campaigns' sending
// (6.3 decision 23): the pure part
// cs-wa uses — the phone of a WhatsApp id and back, the bridge's bodies checked, the campaign's text (its pace and its stop are
// campaign-safety.js's — 22 Dec). No I/O; tested from
// node (tests/functions/cs-wa.test.mjs) and used by supabase/functions/cs-wa.

import { CODE_HEAD } from './store-code.js';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const cut = (v, n) => Array.from(String(v ?? '').replace(LONE, '')).slice(0, n).join('');
// the numbers the bridge may serve: any WhatsApp number whose kind is «qr» (0216 — Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»; cs-wa
// checks the row on every call and answers the list on «channels»); the shape here, wa1 … wa99 (0214). Each number's kind of
// conversations is its own row's (cs_channels.audience — the customers', the makers' or the team's), SEG_OF the default when the row
// says nothing. The orders' number wa3 is gone (0215)
export const isBridgeId = (id) => typeof id === 'string' && /^wa[1-9][0-9]?$/.test(id);
export const SEG_OF = Object.freeze({ wa1: 'customers', wa2: 'vendors' });
export const STATES = ['offline', 'qr', 'connecting', 'connected', 'logged_out'];
export const MAX_TEXT = 4000;
export const CLAIM_MS = 2 * 60 * 1000; // an outgoing message / recipient handed to the bridge is its own for two minutes
// decision 3 of 2026-11-30-wa-orders.md: the bridge gets one automatic message a call (it checks the number, «types», then waits 20–45 s);
// an automatic one left waiting longer than STALE_AUTO_MS (the bridge was down) never goes out. Every number on the bridge since 0216
// (any number may sit there — the makers' alerts (0213), the team's (0215), the auto-reply's): a reply never waits behind a row of
// automatic messages, and one the bridge could not send for 12 hours stays unsent
export const STALE_AUTO_MS = 12 * 60 * 60 * 1000;
// A member's reply too (Safwat 19 Dec «اعمل التصليحين» — 2026-12-19-wa1-qr.md decision 11): the day the customers' number moved from
// Meta to the QR, a reply written 17 days before — its send on Meta never ran, so it sat «queued» — was about to go out to the
// customer by itself, a number on the bridge handing out every queued row. A reply that waited more than 12 hours (that, or the
// bridge down for a day) is marked «فشل الإرسال» and stays unsent: the member sees it and writes again if it still matters
export const STALE_OUT_MS = 12 * 60 * 60 * 1000;
/** the queued rows of a number on the bridge → { take: the rows to hand the bridge now, stale: the rows too old to send — never sent }
 *  (rows in their queue order: { id, kind, created_at, claimed_at, meta }; a row the bridge claimed less than CLAIM_MS ago is still its
 *  own; an automatic row's age counts from meta.queued_at — when a row held for the hours or the day's cap was let go — else from
 *  created_at; a member's reply's from created_at alone, whatever its meta says) */
export function outboxPlan(rows, { nowMs }) {
  const take = []; const stale = []; let autos = 0;
  for (const m of Array.isArray(rows) ? rows : []) {
    if (!isObj(m)) continue;
    const claimed = Date.parse(String(m.claimed_at ?? ''));
    if (Number.isFinite(claimed) && nowMs - claimed < CLAIM_MS) continue;
    if (m.kind === 'auto') {
      const made = Date.parse(String((isObj(m.meta) && m.meta.queued_at) || m.created_at || ''));
      if (Number.isFinite(made) && nowMs - made > STALE_AUTO_MS) { stale.push(m); continue; }
      if (autos >= 1) continue;
      autos += 1;
    } else {
      const written = Date.parse(String(m.created_at || ''));
      if (Number.isFinite(written) && nowMs - written > STALE_OUT_MS) { stale.push(m); continue; }
    }
    take.push(m);
  }
  return { take, stale };
}
/** decision 5: when a linked QR number went down — set the moment it leaves «connected», cleared when it is back, kept meanwhile */
export function downSince({ was, before, status, nowIso }) {
  if (status === 'connected') return null;
  if (was === 'connected') return before || nowIso;
  return before || null;
}
export const OPT_OUT = 'اكتب «إيقاف» لو مش عايز رسايل عروض.'; // block 19 CS.OPT_OUT, the same words

// 0034 norm_phone / block 19 normPhone: Arabic-Indic digits → ASCII, digits only, 0020… / 20… (12 digits) → local, 1xxxxxxxxx → 01xxxxxxxxx
export function normPhone(v) {
  const AR = '٠١٢٣٤٥٦٧٨٩'; const FA = '۰۱۲۳۴۵۶۷۸۹';
  let d = String(v ?? '').replace(/[٠-٩۰-۹]/g, (c) => String(AR.includes(c) ? AR.indexOf(c) : FA.indexOf(c))).replace(/\D/g, '');
  if (d.startsWith('0020')) d = d.slice(4); else if (d.startsWith('20') && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d[0] === '1') d = '0' + d;
  return d;
}
// a person's WhatsApp id → our phone (groups, broadcasts and status updates are not people: null)
export function phoneOfJid(jid) {
  const m = /^(\d{6,15})(?::\d+)?@s\.whatsapp\.net$/.exec(String(jid ?? ''));
  if (!m) return null;
  const p = normPhone(m[1]);
  return /^\d{6,15}$/.test(p) ? p : null;
}
// our phone → the WhatsApp id the bridge sends to (an Egyptian local 01xxxxxxxxx → 201xxxxxxxxx)
export function jidOfPhone(phone) {
  const p = normPhone(phone); if (!/^\d{6,15}$/.test(p)) return null;
  const intl = p.length === 11 && p.startsWith('01') ? '2' + p : p;
  return intl + '@s.whatsapp.net';
}

// A chat WhatsApp gives by a hidden id only («…@lid» — the person's phone never reaches a linked device; Safwat 5 Dec «عايزه يستقبل
// جميع الرسائل من جميع البشر»): its thread is the id's own, external_id «lid:<digits>», shown by the person's WhatsApp name; a reply
// goes back to the same id. No phone is ever made up from it.
export const isHiddenExt = (v) => typeof v === 'string' && /^lid:\d{5,20}$/.test(v);
export function hiddenOfJid(jid) {
  const m = /^(\d{5,20})(?::\d+)?@lid$/.exec(String(jid ?? ''));
  return m ? 'lid:' + m[1] : null;
}
/** a thread's external id → the WhatsApp id the bridge sends to: the hidden id itself, else the phone's */
export const jidOfExternal = (ext) => (isHiddenExt(ext) ? ext.slice(4) + '@lid' : jidOfPhone(ext));

const KIND_LABEL = { image: '[صورة]', video: '[فيديو]', audio: '[رسالة صوتية]', document: '[ملف]', sticker: '[ستيكر]', location: '[موقع]', contact: '[جهة اتصال]', other: '[رسالة]' };
// the bridge's «inbound» body → a checked event, or null
export function parseInbound(b) {
  if (!isObj(b) || !isBridgeId(b.channel)) return null;
  const phone = phoneOfJid(b.jid); const hidden = phone ? null : hiddenOfJid(b.jid);
  if (!phone && !hidden) return null;
  const id = str(b.id, 200); if (!/^[A-Za-z0-9_.:-]{4,200}$/.test(id)) return null;
  const kind = typeof b.kind === 'string' && KIND_LABEL[b.kind] ? b.kind : 'text';
  const t = cut(b.text, MAX_TEXT).replace(/\u0000/g, '').trim();
  const text = t || (kind !== 'text' ? KIND_LABEL[kind] : '') || '[رسالة]';
  const at = Number.isFinite(Number(b.at)) && Number(b.at) > 0 ? Number(b.at) : null;
  // a kind the bridge does not know («other» — the inbox shows «[رسالة]»): the names of the message's parts, WhatsApp's own field
  // names and nothing else (bridge 1.2.2), kept beside it so the shape can be told
  const node = kind === 'other' && typeof b.node === 'string' && /^[A-Za-z0-9]{1,40}(,[A-Za-z0-9]{1,40}){0,2}$/.test(b.node) ? b.node : null;
  // another copy of a message already sent (WhatsApp sends a picture light, then its HD copy as its own message — bridge 1.2.3):
  // the id of the first one. The server keeps one message (same thread, direction, kind and caption, within two minutes) and the
  // copy's file is kept beside the first one — which is never overwritten or removed
  const of = typeof b.of === 'string' && /^[A-Za-z0-9_.:-]{4,200}$/.test(b.of) && b.of !== id ? b.of : null;
  return { channel: b.channel, jid: String(b.jid), phone, hidden, ext: phone || hidden, id, fromMe: b.fromMe === true, name: cut(b.name, 120).trim() || null, kind, node, of, text, at: at == null ? null : at < 1e11 ? at * 1000 : at };
}
/** what a message's row keeps of its kind: the kind, and an unknown kind's parts' names */
export const kindMeta = (ev) => (ev.node ? { kind: ev.kind, node: ev.node } : { kind: ev.kind });
// A picture, a voice note or a file somebody sent to a QR number (Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»): the
// bridge downloads it from WhatsApp and hands the bytes to «media», after the message itself («inbound»). The server keeps the type
// the BYTES say — never the declared one alone — in the private bucket cs-media, inbound/<message id>.<ext>, and nothing else of it.
export const MEDIA_MAX = 8 * 1024 * 1024;
export const MEDIA_EXT = Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'video/mp4': 'mp4', 'application/pdf': 'pdf' });
const baseType = (v) => String(v ?? '').split(';')[0].trim().toLowerCase();
/** the type a file's first bytes say, of the ones we keep — null for anything else. `declared` only tells an audio MP4 from a video one */
export function mediaTypeOf(bytes, declared) {
  const b = bytes; if (!b || typeof b.length !== 'number' || b.length < 12) return null;
  const at = (i, t) => { for (let k = 0; k < t.length; k++) if (b[i + k] !== t.charCodeAt(k)) return false; return true; };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && at(1, 'PNG') && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'image/gif';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(0, '%PDF-')) return 'application/pdf';
  if (at(0, 'OggS')) return 'audio/ogg';
  if (at(4, 'ftyp')) return /^audio\//.test(baseType(declared)) ? 'audio/mp4' : 'video/mp4';
  if (at(0, 'ID3')) return 'audio/mpeg';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'audio/aac';                       // ADTS: 12 sync bits, layer 00
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0) return 'audio/mpeg'; // an MPEG audio frame, layer 1–3
  return null;
}
/** the bridge's «media» body → { channel, id, mime (declared), data (base64) }, or null. The size is checked on the text first */
export function parseMedia(b) {
  if (!isObj(b) || !isBridgeId(b.channel)) return null;
  const id = str(b.id, 200); if (!/^[A-Za-z0-9_.:-]{4,200}$/.test(id)) return null;
  const data = typeof b.data === 'string' ? b.data : '';
  if (data.length < 16 || data.length > Math.ceil(MEDIA_MAX / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return null;
  return { channel: b.channel, id, mime: baseType(b.mime).slice(0, 80), data, replace: b.replace === true };
}

// Deleting a message (Safwat 19 Dec «ضيف مسح الرسايل من الشات … و لو مسحتها من الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة من
// الجميع لو لسة في الوقت المسموح» — 0272, docs/superpowers/plans/2026-12-19-chat-delete.md). Two roads on a number by QR:
//   the phone → here: the bridge reports what was deleted on the phone («deleted») — for everyone (by us, or by the person: his own
//     message), or for us only;
//   here → the phone: a member asks «مسح لدى الجميع» on a message of ours (0272 keeps the ask on the row), «outbox» hands it to the
//     bridge beside the replies, and the bridge says how it ended («revoked»).
const WA_ID = /^[A-Za-z0-9_.:-]{4,200}$/;
export const REVOKE_WINDOW_MS = 48 * 60 * 60 * 1000; // WhatsApp's own window for «delete for everyone» — 0272 cs_revoke_hours()
export const REVOKE_WAIT_MS = 20 * 60 * 1000;        // an ask the bridge did not take in that long has failed — 0272 «pending»
export const DELETED_MAX = 50;                        // deletions a report
/** the bridge's «deleted» body → { channel, items: [{ id, scope: 'everyone' | 'me', by: 'us' | 'them' | null }] }, or null (no
 *  number of the bridge's, nothing left once checked). An id is WhatsApp's own; «everyone» names who did it; nothing else is read */
export function parseDeleted(b) {
  if (!isObj(b) || !isBridgeId(b.channel) || !Array.isArray(b.items)) return null;
  const items = []; const seen = new Set();
  for (const x of b.items) {
    if (items.length >= DELETED_MAX) break;
    if (!isObj(x)) continue;
    const id = str(x.id, 200); if (!WA_ID.test(id)) continue;
    const scope = x.scope === 'everyone' || x.scope === 'me' ? x.scope : null; if (!scope) continue;
    const by = scope === 'everyone' ? (x.by === 'us' || x.by === 'them' ? x.by : null) : null;
    if (scope === 'everyone' && !by) continue;
    const key = id + ' ' + scope + ' ' + by; if (seen.has(key)) continue; seen.add(key);
    items.push({ id, scope, by });
  }
  return items.length ? { channel: b.channel, items } : null;
}
/** what the phone's deletions do here → { gone: [row ids], marked: [row ids] } (rows: the number's own messages by those ids —
 *  { id, kind, external_id, meta }):
 *    the person deleted his own message for everyone → it stays, marked (Safwat: «تفضل بعلامة «العميل مسحها»») — an incoming row only;
 *    we deleted ours for everyone, from the phone → our row is gone;
 *    deleted on the phone for us only → gone, whoever wrote it.
 *  A row that is no message any more (a trace), or never was one (an event), is not touched */
export function deletedPlan(rows, items) {
  const byExt = new Map((Array.isArray(rows) ? rows : []).filter(isObj).map((r) => [String(r.external_id), r]));
  const gone = new Set(); const marked = new Set();
  for (const it of Array.isArray(items) ? items : []) {
    const r = isObj(it) ? byExt.get(it.id) : null; if (!r) continue;
    const ours = r.kind === 'out' || r.kind === 'auto';
    if (it.scope === 'everyone' && it.by === 'them') { if (r.kind === 'in' && !(isObj(r.meta) && r.meta.revoked === 'them')) marked.add(String(r.id)); }
    else if (it.scope === 'everyone') { if (ours) gone.add(String(r.id)); }
    else if (ours || r.kind === 'in') gone.add(String(r.id));
  }
  for (const id of gone) marked.delete(id);
  return { gone: [...gone], marked: [...marked] };
}
/** the revokes asked on a number's threads → { take: the rows to hand the bridge, failed: [{ id, code }] } (rows: { id, kind,
 *  external_id, created_at, revoke_at }): an ask older than REVOKE_WAIT_MS was never taken («timeout» — the member was told it
 *  failed, so it is not done behind his back); a message past WhatsApp's window is not deleted for everyone any more («late»); one
 *  with no WhatsApp id of the bridge's — none, or a Meta-days «wamid.…» — has nothing to name («no_id») */
export function revokePlan(rows, { nowMs }) {
  const take = []; const failed = [];
  for (const m of Array.isArray(rows) ? rows : []) {
    if (!isObj(m)) continue;
    const ext = typeof m.external_id === 'string' ? m.external_id : '';
    const asked = Date.parse(String(m.revoke_at ?? '')); const written = Date.parse(String(m.created_at ?? ''));
    if (!WA_ID.test(ext) || /^wamid\./.test(ext)) failed.push({ id: m.id, code: 'no_id' });
    else if (!Number.isFinite(asked) || nowMs - asked > REVOKE_WAIT_MS) failed.push({ id: m.id, code: 'timeout' });
    else if (!Number.isFinite(written) || nowMs - written > REVOKE_WINDOW_MS) failed.push({ id: m.id, code: 'late' });
    else take.push(m);
  }
  return { take, failed };
}

// The old conversations of a number linked by QR (Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»): the admin asks for the last
// 7 / 30 / 90 days (WhatsApp hands a newly linked device about three months), the number is unlinked and scanned again, and the
// bridge sends what WhatsApp hands it in batches. The ask lives on the number's bridge row (cs_wa_state.history):
//   { days, asked_at, by, state: asked → loading (linked again) → done, linked_at, at (the last batch), count, chats, done_at }
export const HISTORY_DAYS = Object.freeze([7, 30, 90]);
export const HISTORY_MAX = 200;                 // messages a call
export const HISTORY_ASK_MS = 2 * 3600e3;       // an ask nobody scanned the QR for is over after two hours
export const HISTORY_QUIET_MS = 20 * 60e3;      // linked, and nothing came for twenty minutes: over
/** what an ask says at `nowMs`: the days still wanted (null: none) and where it stands (asked · loading · done · expired · null) */
export function historyState(h, nowMs) {
  if (!isObj(h) || !HISTORY_DAYS.includes(Number(h.days))) return { wanted: null, state: null };
  const days = Number(h.days);
  if (h.state === 'done') return { wanted: null, state: 'done' };
  if (h.state === 'loading') {
    const last = Date.parse(String(h.at || h.linked_at || ''));
    return Number.isFinite(last) && nowMs - last <= HISTORY_QUIET_MS ? { wanted: days, state: 'loading' } : { wanted: null, state: 'done' };
  }
  const asked = Date.parse(String(h.asked_at || ''));
  return Number.isFinite(asked) && nowMs - asked <= HISTORY_ASK_MS ? { wanted: days, state: 'asked' } : { wanted: null, state: 'expired' };
}
/** the bridge's «history» body → { channel, done, items } (each item checked as an inbound one, with its own time), or null */
export function parseHistory(b) {
  if (!isObj(b) || !isBridgeId(b.channel)) return null;
  const raw = Array.isArray(b.items) ? b.items : null;
  if (!raw || raw.length > HISTORY_MAX) return null;
  const items = [];
  for (const it of raw) { const ev = isObj(it) ? parseInbound({ ...it, channel: b.channel }) : null; if (ev && ev.at != null) items.push(ev); }
  return { channel: b.channel, done: b.done === true, items };
}
// the bridge's «state» body → a checked state, or null; the QR is an SVG the bridge drew — kept only when it is one, no scripts
export function parseState(b) {
  if (!isObj(b) || !isBridgeId(b.channel) || !STATES.includes(b.status)) return null;
  const svg = typeof b.qr_svg === 'string' && b.qr_svg.length <= 60000 && /^<svg[\s>]/.test(b.qr_svg.trim()) && !/<script|on\w+\s*=|javascript:|<foreignObject/i.test(b.qr_svg) ? b.qr_svg.trim() : null;
  const phone = b.phone ? normPhone(b.phone) : null;
  return { channel: b.channel, status: b.status, qr_svg: b.status === 'qr' ? svg : null, phone: phone && /^\d{6,15}$/.test(phone) ? phone : null };
}
// a customer's message asking to stop the campaigns: «إيقاف» / «stop» — and as people write it: «إيقاف العروض», «وقف الرسايل»,
// «إلغاء الاشتراك» (22 Dec: one who asked and is still written to is one who reports the number). A word about an order is none
const OFFERS = '(?:الرسايل|الرسائل|العروض|الإعلانات|الاعلانات)';
const STOPS = new RegExp('^\\s*(?:(?:إيقاف|ايقاف|stop|unsubscribe)(?:\\s+' + OFFERS + ')?|(?:أوقف|اوقف|أوقفوا|اوقفوا|وقف|وقفوا)\\s+' + OFFERS + '|(?:إلغاء|الغاء)\\s+الاشتراك)\\s*[.!]?\\s*$', 'i');
export const isOptOut = (text) => STOPS.test(String(text ?? ''));

// the name a campaign calls a customer by: his first name when it is one (letters only), else «عميلنا» — a customer the chat made with no
// name («عميل واتساب») and one whose name is a number or a link are not called by it (22 Dec)
const NO_NAME = ['عميل', 'عميل واتساب', 'عميل ماسنجر', 'عميل إنستجرام'];
export function firstNameOf(name) {
  const n = String(name ?? '').trim(); const first = n.split(/\s+/)[0] || '';
  return !n || NO_NAME.includes(n) || !/^[\p{L}\p{M}'’-]{2,30}$/u.test(first) ? 'عميلنا' : first;
}
// the campaign's text for one customer: {اسم_العميل} → the first name, {كود_الخصم} → the code; the opt-out line added when missing
export function campaignText(body, { name, code } = {}) {
  const t = String(body ?? '').replace(/\{([^{}]+)\}/g, (m, k) => (k === 'اسم_العميل' ? firstNameOf(name) : k === 'كود_الخصم' ? String(code ?? '') : m)).trim();
  return /إيقاف/.test(t) ? t : t + '\n\n' + OPT_OUT;
}
// Cairo's midnight before `nowIso`, as an ISO instant (Egypt changes its offset in summer: read it, never assume +2)
export function cairoDayStart(nowIso) {
  const now = new Date(nowIso);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  const offset = asUtc - Math.floor(now.getTime() / 1000) * 1000; // Cairo − UTC in ms
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset).toISOString();
}
// constant-time comparison of the bridge's secret
export function sameSecret(given, want) {
  const a = String(given ?? ''); const b = String(want ?? '');
  if (!b || b.length < 32) return false;
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= b.charCodeAt(i) ^ (a.charCodeAt(i) || 0);
  return diff === 0;
}

// ---------------------------------------------------------------- the sign-in code (SF-019)
/**
 * Whether an outbound message is our own sign-in code coming back. The bridge remembers the ids it sent on the live
 * socket; this covers a re-link and a second device, where the ids are new. The code message's first line says it, in
 * both languages — nothing else the shop sends starts with it.
 */
export function isCodeEcho(text, heads = Object.values(CODE_HEAD)) {
  const first = String(text == null ? '' : text).split('\n')[0].trim().toLowerCase();
  if (!first) return false;
  return heads.some((one) => first.startsWith(String(one).toLowerCase()));
}
