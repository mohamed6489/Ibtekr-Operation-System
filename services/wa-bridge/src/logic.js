// wa-bridge — the pure part (phase 6.4 decisions 21–22; any number since 0216): a Baileys message → the body cs-wa takes, the
// receipt statuses, the API client (fetch injected), the numbers to run and the pacing of the loops. No Baileys import here, so
// node --test runs it anywhere.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// WhatsApp's wrappers around a message (the list Baileys' own normalizeMessageContent opens, and the animated sticker's): a
// disappearing chat, view once, a file with a caption, an edit, a picture that belongs to another message (an album's, the HD copy —
// «associatedChildMessage»; Safwat 6 Dec: a picture reached the inbox as «[رسالة]» with no file)
const VIEW_ONCE = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];
const WRAPS = ['ephemeralMessage', ...VIEW_ONCE, 'documentWithCaptionMessage', 'editedMessage', 'associatedChildMessage', 'groupStatusMessage', 'groupStatusMessageV2', 'lottieStickerMessage'];
const innerOf = (x) => { for (const k of WRAPS) { const v = x[k]; if (isObj(v) && isObj(v.message)) return v.message; } return null; };
const unwrap = (m) => { // the wrappers → the inner message
  let x = m;
  for (let i = 0; i < 5 && isObj(x); i++) { const inner = innerOf(x); if (!inner) break; x = inner; }
  return x;
};
/** the message itself, out of its wrappers (what Baileys' download takes) */
export const plainOf = (message) => unwrap(message);
// A second copy of a message already sent (Safwat 7 Dec «الصورة اتكررت مرتين و انا بعتها مرة واحدة»): WhatsApp sends a picture
// light first, then its HD copy as a message of its own — wrapped in «associatedChildMessage», its messageContextInfo naming the
// first one (messageAssociation.parentMessageKey). The id of that first message, or null: not a wrapped child, no parent named, or
// an album's picture (its parent is the album's header, which is no message here).
const ALBUM = [1, 'MEDIA_ALBUM'];
export function copyOf(message) {
  let x = message; let wrapped = false; let parent = null;
  for (let i = 0; i < 6 && isObj(x); i++) {
    const a = isObj(x.messageContextInfo) ? x.messageContextInfo.messageAssociation : null;
    if (isObj(a) && isObj(a.parentMessageKey) && typeof a.parentMessageKey.id === 'string' && !ALBUM.includes(a.associationType)) parent = parent || a.parentMessageKey.id;
    if (isObj(x.associatedChildMessage) && isObj(x.associatedChildMessage.message)) wrapped = true;
    const inner = innerOf(x); if (!inner) break; x = inner;
  }
  return wrapped && parent && /^[A-Za-z0-9_.:-]{4,200}$/.test(parent) ? parent : null;
}
// what WhatsApp sends beside a chat's messages, that nobody reads as a message: an album's header (its pictures follow, each its
// own message), a pin, a kept message, a poll's vote
const SILENT = ['protocolMessage', 'reactionMessage', 'senderKeyDistributionMessage', 'albumMessage', 'pinInChatMessage', 'keepInChatMessage', 'pollUpdateMessage', 'encReactionMessage'];
/** the names of a message's parts (WhatsApp's own field names — never a value): what the inbox keeps beside a kind it does not
 *  know, so the shape can be told from the server */
export function nodesOf(message) {
  const m = unwrap(message); if (!isObj(m)) return '';
  return Object.keys(m).filter((k) => k !== 'messageContextInfo' && /^[A-Za-z0-9]{1,40}$/.test(k) && m[k] != null).slice(0, 3).join(',');
}
// the text and the kind of a WhatsApp message (media keep their caption, if any)
export function contentOf(message) {
  const m = unwrap(message);
  if (!isObj(m)) return null;
  if (typeof m.conversation === 'string') return { kind: 'text', text: m.conversation };
  if (isObj(m.extendedTextMessage)) return { kind: 'text', text: String(m.extendedTextMessage.text ?? '') };
  if (isObj(m.imageMessage)) return { kind: 'image', text: String(m.imageMessage.caption ?? '') };
  if (isObj(m.videoMessage)) return { kind: 'video', text: String(m.videoMessage.caption ?? '') };
  if (isObj(m.ptvMessage)) return { kind: 'video', text: '' }; // a video note (the round one)
  if (isObj(m.audioMessage)) return { kind: 'audio', text: '' };
  if (isObj(m.documentMessage)) return { kind: 'document', text: String(m.documentMessage.caption ?? m.documentMessage.fileName ?? '') };
  if (isObj(m.stickerMessage)) return { kind: 'sticker', text: '' };
  if (isObj(m.locationMessage) || isObj(m.liveLocationMessage)) return { kind: 'location', text: '' };
  if (isObj(m.contactMessage) || isObj(m.contactsArrayMessage)) return { kind: 'contact', text: '' };
  if (isObj(m.buttonsResponseMessage)) return { kind: 'text', text: String(m.buttonsResponseMessage.selectedDisplayText ?? '') };
  if (isObj(m.listResponseMessage)) return { kind: 'text', text: String(m.listResponseMessage.title ?? '') };
  if (SILENT.some((k) => m[k])) return null; // not a message a person reads
  return { kind: 'other', text: '' };
}
// WhatsApp addresses many 1:1 chats by a hidden id («…@lid») instead of the phone (5 Dec — the first linked number: what the other
// phone wrote never reached the inbox, the bridge kept phone ids only). A person's message in such a chat carries the phone beside it
// (Baileys 7: key.remoteJidAlt); it is kept per chat, and WhatsApp's own map of hidden ids (lidMapping) is asked for the rest. No
// phone known → skipped and counted.
const userOf = (j, server) => { const m = new RegExp('^(\\d{5,20})(?::\\d+)?@' + server + '$').exec(typeof j === 'string' ? j : ''); return m ? m[1] + '@' + server.replace(/\\/g, '') : null; };
const pnOf = (j) => userOf(j, 's\\.whatsapp\\.net');
const lidOf = (j) => userOf(j, 'lid');
export const LID_MAX = 5000;
/** keep «this hidden id is this phone» (the oldest goes when the map is full) */
export function learnLid(lids, lid, pn) {
  const l = lidOf(lid); const p = pnOf(pn);
  if (!lids || !l || !p) return false;
  if (!lids.has(l) && lids.size >= LID_MAX) lids.delete(lids.keys().next().value);
  lids.set(l, p); return true;
}
/** the hidden id of a message's chat when it has one (so the caller can ask WhatsApp's own map for its phone), else null */
export const hiddenOf = (key) => (isObj(key) ? lidOf(String(key.remoteJid ?? '')) : null);
/** is this WhatsApp id a hidden one (a reply to its thread goes to the id itself — there is no phone to check first) */
export const isHiddenJid = (jid) => lidOf(jid) !== null;
/** the phone id of a message's 1:1 chat, or null (a group, a broadcast, a hidden id whose phone is not known yet). The phone beside
 *  a hidden id: Baileys 7 «remoteJidAlt» (the other side's phone, also on what our own phone wrote), Baileys 6 «senderPn» (the
 *  sender's — so never on our own message). `me` = our own number: a chat is never with ourselves by mistake */
export function peerOf(key, lids, me) {
  if (!isObj(key)) return null;
  const jid = String(key.remoteJid ?? '');
  if (/@s\.whatsapp\.net$/.test(jid)) return jid;
  const lid = lidOf(jid); if (!lid) return null;
  const alt = pnOf(key.remoteJidAlt) || (key.fromMe !== true ? pnOf(key.senderPn) : null);
  if (alt && alt !== pnOf(me)) { learnLid(lids, lid, alt); return alt; }
  return (lids && lids.get(lid)) || null;
}
// A picture, a voice note, a video or a file somebody sent (Safwat 6 Dec «الصور و ال voices مبتشتغلش لو حد بعتها»): what the bridge
// downloads from WhatsApp and hands to cs-wa «media» after the message itself. Only the kinds the inbox shows, only up to MEDIA_MAX
// (WhatsApp says the size before any download), never a view-once one (the sender meant it to be seen once, on the phone).
export const MEDIA_MAX = 8 * 1024 * 1024;
const MEDIA_NODES = ['imageMessage', 'audioMessage', 'videoMessage', 'ptvMessage', 'documentMessage', 'stickerMessage'];
const MEDIA_TYPES = /^(image\/(jpeg|png|webp|gif)|audio\/(ogg|mpeg|mp4|aac)|video\/mp4|application\/pdf)$/;
const sizeOf = (v) => { const n = Number(isObj(v) ? (v.low ?? NaN) + (v.high ? v.high * 4294967296 : 0) : v); return Number.isFinite(n) && n >= 0 ? n : null; };
/** the media of a WhatsApp message → { mime, size } (size null when WhatsApp did not say), or null: no media, a type the inbox
 *  does not show, a view-once message, or one bigger than MEDIA_MAX */
export function mediaOf(message) {
  if (!isObj(message)) return null;
  let x = message;
  for (let i = 0; i < 5 && isObj(x); i++) { // a view-once one at any depth is left alone
    if (VIEW_ONCE.some((k) => x[k])) return null;
    const inner = innerOf(x); if (!inner) break; x = inner;
  }
  const m = unwrap(message); if (!isObj(m)) return null;
  const node = MEDIA_NODES.map((k) => m[k]).find(isObj); if (!node || node.viewOnce === true) return null;
  const mime = String(node.mimetype ?? '').split(';')[0].trim().toLowerCase();
  if (!MEDIA_TYPES.test(mime)) return null;
  const size = sizeOf(node.fileLength);
  if (size != null && size > MEDIA_MAX) return null;
  return { mime, size };
}
// a Baileys WAMessage → the cs-wa «inbound» body, or null (groups, broadcasts, status, protocol messages)
// `hidden: true` (Safwat 5 Dec «يستقبل جميع الرسائل من جميع البشر»): a hidden id whose phone nobody knows goes as the id itself
// («…@lid») — cs-wa keeps it as that id's own thread, by the person's WhatsApp name — instead of being skipped
export function inboundOf(channel, wm, lids, me, { hidden = false } = {}) {
  if (!isObj(wm) || !isObj(wm.key)) return null;
  const jid = peerOf(wm.key, lids, me) || (hidden ? hiddenOf(wm.key) : null);
  if (!jid) return null;
  const c = contentOf(wm.message); if (!c) return null;
  const ts = Number(typeof wm.messageTimestamp === 'object' && wm.messageTimestamp ? wm.messageTimestamp.low ?? wm.messageTimestamp : wm.messageTimestamp);
  const out = { action: 'inbound', channel, jid, id: String(wm.key.id ?? ''), fromMe: wm.key.fromMe === true, name: wm.key.fromMe ? null : (wm.pushName || null), kind: c.kind, text: c.text, at: Number.isFinite(ts) && ts > 0 ? ts : null };
  if (c.kind === 'other') { const node = nodesOf(wm.message); if (node) out.node = node; } // a shape the bridge does not know: its parts' names go with it
  const of = copyOf(wm.message); if (of && of !== out.id) out.of = of; // another copy of a message already sent (the HD one): the server keeps one
  return out;
}
// The old conversations of a number (Safwat 5 Dec «عايز زرار لتحميل المحادثات القديمة»): WhatsApp hands a newly linked device the
// recent history once («messaging-history.set» — chats, their names, their messages). While the server wants it (the admin asked,
// then scanned the QR again) each 1:1 message goes to cs-wa «history» in batches: the same shape as «inbound», at its own time,
// by the chat's name; nothing older than the days asked for.
export const HISTORY_BATCH = 100;
/** the chats' names of one history delivery: phone id / hidden id → the name the phone shows (never a group's) */
export function namesOf(contacts) {
  const out = new Map();
  for (const c of Array.isArray(contacts) ? contacts : []) {
    if (!isObj(c)) continue;
    const name = typeof c.name === 'string' ? c.name.trim().slice(0, 120) : '';
    if (!name) continue;
    for (const j of [c.id, c.lid, c.phoneNumber]) { const k = pnOf(j) || lidOf(j); if (k && !out.has(k)) out.set(k, name); }
  }
  return out;
}
/** one message of the history → an item of cs-wa «history», or null (a group, a protocol message, no time, older than `since` —
 *  seconds). `hidden: true` keeps a hidden id whose phone nobody knows as the id's own thread, as «inbound» does */
export function historyOf(channel, wm, lids, me, { names = null, since = 0, hidden = false } = {}) {
  const b = inboundOf(channel, wm, lids, me, { hidden });
  if (!b || !b.id || b.at == null || b.at < since || b.of) return null; // a second copy of a message (its HD one) adds nothing to the history
  const chat = isObj(wm.key) ? lidOf(String(wm.key.remoteJid ?? '')) : null;
  const name = names ? names.get(b.jid) || (chat ? names.get(chat) : null) || null : null;
  return { jid: b.jid, id: b.id, fromMe: b.fromMe, name: name || b.name || null, kind: b.kind, text: b.text, at: b.at };
}
/** the history's end: the device was linked for this history, and nothing came for a while (3 minutes after the last delivery,
 *  10 when none came at all) */
export function historyDone({ wanted, armed, busy, linkedAt, lastAt, now }) {
  if (!wanted || !armed || busy || !linkedAt) return false;
  return lastAt ? now - lastAt > 180000 : now - linkedAt > 600000;
}
// Deleting a message (Safwat 19 Dec «لو مسحتها من الموبايل تتمسح من السيستم و كمان اقدر امسح رسالة من الجميع» — bridge 1.4.0):
//   the phone → the server: what was deleted on the phone goes to cs-wa «deleted» by WhatsApp's own ids — a message deleted for
//     everyone (Baileys «messages.update» with the REVOKE stub on the deleted message's id; the key's fromMe = who deleted — in a
//     chat of two, only a message's writer deletes it for everyone), and one deleted «for me» («messages.delete» { keys } — the
//     phone's own app-state action). A whole chat cleared or deleted on the phone ({ jid, all }) is no message's delete: the
//     conversation in the inbox is not wiped by it;
//   the server → the phone: «outbox» hands the revokes a member asked beside the replies; each is sent as Baileys' own delete of
//     our message's key, and cs-wa «revoked» is told how it ended.
// A chat of two only (a phone id or a hidden one) — never a group or a broadcast. No text is read for any of it.
const REVOKE = [1, 'REVOKE']; // WAProto WebMessageInfo.StubType.REVOKE
const waId = (v) => (typeof v === 'string' && /^[A-Za-z0-9_.:-]{4,200}$/.test(v) ? v : null);
const chatOfTwo = (jid) => pnOf(jid) !== null || lidOf(jid) !== null;
/** Baileys «messages.update» → the messages deleted for everyone: [{ id, scope: 'everyone', by: 'us' | 'them' }] */
export function revokedOf(updates) {
  const out = [];
  for (const x of Array.isArray(updates) ? updates : []) {
    if (!isObj(x) || !isObj(x.key) || !isObj(x.update)) continue;
    if (!REVOKE.includes(x.update.messageStubType) || x.update.message != null) continue;
    const id = waId(x.key.id); if (!id || !chatOfTwo(x.key.remoteJid)) continue;
    out.push({ id, scope: 'everyone', by: x.key.fromMe === true ? 'us' : 'them' });
  }
  return out;
}
/** Baileys «messages.delete» → the messages deleted on the phone for us only: [{ id, scope: 'me' }] ({ jid, all } = nothing) */
export function deletedOf(d) {
  const out = [];
  for (const k of isObj(d) && Array.isArray(d.keys) ? d.keys : []) {
    const id = isObj(k) ? waId(k.id) : null; if (!id || !chatOfTwo(k.remoteJid)) continue;
    out.push({ id, scope: 'me' });
  }
  return out;
}
/** WhatsApp's first sync after a new link replays every «delete for me» the phone ever made — Baileys emits messages.delete for
 *  each, with no date. Told to cs-wa, messages deleted on the phone long before would vanish from the system at the next re-link
 *  (the old conversations' download asks for one). So a «for me» deletion that comes inside FRESH_LINK_MS of the QR's scan is one
 *  of those and is not told; a session that only reconnected (linkedNew empty) tells what was deleted while it was away. */
export const FRESH_LINK_MS = 10 * 60 * 1000;
export const replayedAtLink = (linkedNew, nowMs) => !!linkedNew && nowMs - linkedNew < FRESH_LINK_MS;
/** a revoke cs-wa handed ({ jid, wa_id }) → the key of our own message to delete for everyone, or null (a bad id, not a chat of two) */
export function revokeKey(r) {
  const id = isObj(r) ? waId(r.wa_id) : null;
  if (!id || !chatOfTwo(r.jid)) return null;
  return { remoteJid: String(r.jid), fromMe: true, id };
}
// Baileys' message status (2 server ack, 3 delivered, 4 read, 5 played) → ours
export const receiptOf = (status) => (status >= 4 ? 'read' : status === 3 ? 'delivered' : null);
// the linked number of the session (sock.user.id = '2010…:12@s.whatsapp.net')
export const phoneOfUser = (id) => { const m = /^(\d{6,15})/.exec(String(id ?? '')); return m ? m[1] : null; };

// the cs-wa client: one POST per call with the bridge secret; never logs a body
export function api({ url, secret, fetch: f = fetch, timeoutMs = 20000 }) {
  if (!/^https:\/\//.test(url || '') && !/^http:\/\/(127\.0\.0\.1|localhost)/.test(url || '')) throw new Error('CS_WA_URL must be https');
  if (!secret || secret.length < 32) throw new Error('WA_BRIDGE_SECRET must be 32+ characters');
  return async (action, body = {}) => {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await f(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-bridge-secret': secret }, body: JSON.stringify({ action, ...body }), signal: ctl.signal });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) { const e = new Error('cs-wa ' + action + ' ' + res.status + ' ' + (out.error || '')); e.status = res.status; throw e; }
      return out;
    } finally { clearTimeout(t); }
  };
}
// the numbers this bridge runs (0216 — Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»): the server's list — every WhatsApp number whose
// kind is «qr», asked every minute («channels»); a number turned to QR joins, one turned to Meta or removed leaves. WA_CHANNELS only
// when cs-wa is older than 0216 (it answers «channels» with 400). The orders' number wa3 is gone (0215)
export const MAX_NUMBERS = 30;
const isNumberId = (id) => typeof id === 'string' && /^wa[1-9][0-9]?$/.test(id);
export const channelsOf = (env) => String(env || 'wa1,wa2').split(',').map((s) => s.trim()).filter((c, i, a) => isNumberId(c) && a.indexOf(c) === i).slice(0, MAX_NUMBERS);
/** cs-wa's «channels» answer → the numbers to run (unique, by their shape, at most MAX_NUMBERS), or null when it is no such answer */
export function numbersOf(answer) {
  if (!answer || !Array.isArray(answer.channels)) return null;
  return answer.channels.filter((c, i, a) => isNumberId(c) && a.indexOf(c) === i).slice(0, MAX_NUMBERS);
}
/** the sessions to start and to end: the server's list against the running ones */
export function plan(running, wanted) {
  const have = new Set(running); const want = new Set(wanted);
  return { start: [...want].filter((c) => !have.has(c)), stop: [...have].filter((c) => !want.has(c)) };
}
/** the session folders of the numbers that left the list (the security review of phase B): one never linked goes at once; a linked
 *  one only when the next read misses it too — a list the server got wrong once never wipes a phone's session — and a number back
 *  on the list keeps its folder. `misses`: channel → reads that missed it; `ended`: [{ channel, linked }] of this read */
export function sweep(misses, wanted, ended = []) {
  const next = new Map(misses); const want = new Set(wanted); const remove = [];
  for (const e of ended) next.set(e.channel, e.linked ? 1 : 2);
  for (const [ch, n] of [...next]) {
    if (want.has(ch)) next.delete(ch);
    else if (n >= 2) { remove.push(ch); next.delete(ch); }
    else next.set(ch, n + 1);
  }
  return { remove, misses: next };
}
// the state reports of one number (5 Dec — the QR kept vanishing from «ربط»: the heartbeat said «offline» every minute over a QR that
// waited to be scanned, and a slow «connecting» could land after the QR that followed it)
/** one call after the other, in the order asked */
export function inOrder() {
  let tail = Promise.resolve();
  return (fn) => { const run = tail.then(fn); tail = run.catch(() => {}); return run; };
}
/** A message cs-wa did not take is tried again (Safwat 6 Dec «جربت و مفيش رد وصل»: the server was slow for seven minutes, the one
 *  try ran out after 20 s and the message was dropped — it never reached the inbox). A try that got no answer (a timeout, the
 *  network), a 5xx or a 429 waits and goes again: 3 s, 10 s, 30 s, 60 s, 120 s, 300 s — about nine minutes in all; a 4xx is the
 *  server's «no» and is final. The server keeps a message once by its id, so a try whose answer was lost is a «duplicate» the
 *  second time, never a second message. Throws the last error when every try failed */
export const DELIVER_WAITS = [3000, 10000, 30000, 60000, 120000, 300000];
export const againAfter = (e) => { const s = e && Number(e.status); return !(s >= 400 && s < 500 && s !== 408 && s !== 429); };
export async function deliver(send, { waits = DELIVER_WAITS, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), alive = () => true, onRetry = () => {} } = {}) {
  for (let i = 0; ; i += 1) {
    try { return await send(); }
    catch (e) {
      if (i >= waits.length || !againAfter(e) || !alive()) throw e;
      onRetry(i + 1, e);
      await sleep(waits[i]);
      if (!alive()) throw e;
    }
  }
}
/** the messages of a number wait their turn behind one that is being tried again (their order is kept, and a slow server is not
 *  hit by all of them at once); more than LINE_MAX waiting are not kept — the count says so in the log */
export const LINE_MAX = 500;
/** the heartbeat's report: a linked number says «connected» with its phone; one that is not linked says again what it said last
 *  (the QR it shows, «connecting», «offline», «logged_out») — never «offline» over a QR that waits */
export function beatOf(open, last, phone) {
  if (open) return { status: 'connected', extra: { phone: phone ?? null } };
  const was = last && typeof last.status === 'string' && last.status !== 'connected' ? last : null;
  return was ? { status: was.status, extra: was.extra || {} } : { status: 'offline', extra: {} };
}
/** the pause before the next try: 3 s → 60 s while WhatsApp cannot be reached; a QR that came means it was reached (fails = 0 again),
 *  so a QR nobody scanned in time is followed by a new one after 3 s, not after a minute */
export const retryMs = (fails) => Math.min(60000, 3000 * 2 ** Math.min(5, Math.max(0, (Number(fails) || 1) - 1)));
// decision 3 (the number's safety): an automatic message shows «typing…» 2–4 s first, then 20–45 s pass before the next automatic one
const within = (lo, hi, rand) => Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, Number(rand) || 0)));
export const typingMs = (rand = Math.random()) => within(2000, 4000, rand);
export const autoGapMs = (rand = Math.random()) => within(20000, 45000, rand);
/** WhatsApp's answer about a number: 'yes' | 'no' (an empty list: it has none) | 'failed' (no answer at all — nothing is known) */
export const lookupOf = (found) => (!Array.isArray(found) ? 'failed' : found[0] && found[0].exists ? 'yes' : 'no');
// the next pause of the campaign loop: what cs-wa asked (wait_ms), from 2 s up to a minute — on a proven line up to 15 minutes (1.5.0:
// a rest between batches is slept through, not asked about every minute); 5 s after a send. Nothing a campaign can do on this number now
// (not live, not a campaigns' number, no campaign running or scheduled — `idle`, 0242): on a proven line the database pokes the number
// when a campaign is scheduled or turns live, so a check every 15 minutes is enough; without one, once a minute as before
export const IDLE_MS = 15 * 60000;
export const nextCampaignDelay = (answer, instant = false) => {
  const w = Number(answer && answer.wait_ms);
  if (answer && Array.isArray(answer.items) && answer.items.length) return 5000;
  if (answer && (answer.reason === 'not_live' || answer.reason === 'audience' || answer.reason === 'idle')) return instant ? IDLE_MS : 60000;
  return Number.isFinite(w) && w > 0 ? Math.min(instant ? IDLE_MS : 60000, Math.max(2000, w)) : 15000;
};

// ---------------------------------------------------------------- the instant line (0225 — Safwat 6 Dec «ما نخليه لحظي»)
// The bridge asked cs-wa «outbox» every 3 s for each number. Now the database broadcasts «poke» { ch } on a Realtime topic when a
// message is queued, and the bridge asks at once; without a proven line it asks every 3 s as before, with one once a minute.

/** cs-wa's «channels» answer → where to listen ({ url, key, topic }), or null: no line (an older cs-wa, or one before 0225) */
export function liveOf(answer) {
  const l = answer && answer.live;
  if (!l || typeof l !== 'object') return null;
  const url = String(l.url || '').replace(/\/+$/, ''); const key = String(l.key || ''); const topic = String(l.topic || '');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(url) || key.length < 20 || key.length > 4000 || !/^wa-[0-9a-f]{64}$/.test(topic)) return null;
  return { url, key, topic };
}
/** a broadcast's payload → { channel } (a number has something to send), { test } (the line's own test coming back), and — from
 *  0242 (Safwat 12 Dec: the free plan's egress) — { campaign } (a campaign of that number, or of every number: null, was scheduled or
 *  turned live), { state } (the admin asked that number something: unlink, the old conversations) or { numbers } (a number was added,
 *  removed or turned QR / Meta); else null */
export function pokeOf(payload) {
  const ch = payload && typeof payload.ch === 'string' ? payload.ch : '';
  if (isNumberId(ch)) return { channel: ch };
  const t = /^t:([a-z0-9]{8,32})$/.exec(ch);
  if (t) return { test: t[1] };
  if (ch === 'n') return { numbers: true };
  if (ch === 'c') return { campaign: null };
  const k = /^([csk]):(.+)$/.exec(ch);
  if (k && isNumberId(k[2])) {
    if (k[1] === 'k') return { codes: k[2] }; // a sign-in code waits (SF-019): its own line, not behind the inbox
    return k[1] === 'c' ? { campaign: k[2] } : { state: k[2] };
  }
  return null;
}
/** a wait that a poke ends early: wait(ms) → 'poke' | 'time'; a poke that came while nobody waited ends the next wait at once */
export function waker() {
  let pending = false; let release = null;
  return {
    poke() { if (release) { const r = release; release = null; r('poke'); } else pending = true; },
    wait(ms) {
      if (pending) { pending = false; return Promise.resolve('poke'); }
      return new Promise((resolve) => {
        const t = setTimeout(() => { if (release === done) release = null; resolve('time'); }, ms);
        const done = (why) => { clearTimeout(t); resolve(why); };
        release = done;
      });
    },
  };
}
/** the line's proof: trusted only while the bridge's own test came back lately (ttlMs) — a line that is joined but silent is not */
export function proof({ ttlMs = 11 * 60000, lateMs = 60000, random = Math.random } = {}) {
  let nonce = null; let at = 0; let askedAt = 0;
  return {
    ask(now = Date.now()) { let n = ''; while (n.length < 16) n += Math.floor(random() * 36 ** 6).toString(36); if (!nonce) askedAt = now; nonce = n.slice(0, 16); return nonce; },
    got(n, now) { if (!nonce || n !== nonce) return false; nonce = null; at = now; return true; },
    drop() { nonce = null; at = 0; },
    // a test that has not come back in lateMs: the line went silent — not trusted (the loops on 15 minutes are woken, live.js)
    ok(now) { return at > 0 && now - at < ttlMs && !(nonce && now - askedAt >= lateMs); },
  };
}
/** how long before the next «outbox»: 15 minutes on a proven line with nothing in hand (the line is tested every 5 — a dead one sends
 *  every number back to 3 s; 0242), 3 s without one, or right after a send */
export const outboxWaitMs = (instant, got) => (instant && !got ? IDLE_MS : 3000);
/** the heartbeat («state»): every 5 minutes on a proven line (the admin's unlink and old-conversations ask come by a poke), every
 *  minute without one — notify's «silent bridge» fault waits 16 minutes (WA_SILENT_MS) */
export const BEAT_MS = 5 * 60000;
export const beatWaitMs = (instant) => (instant ? BEAT_MS : 60000);
/** the numbers' list («channels»): every 15 minutes on a proven line (a number added, removed or turned comes by a poke), every
 *  minute without one */
export const numbersWaitMs = (instant) => (instant ? IDLE_MS : 60000);
/** the periodic ask found a member's reply that no poke announced: the line missed it — trust it no more until it proves itself */
export const missedPoke = ({ why, instant, got, items }) => why === 'time' && instant === true && !got && Array.isArray(items) && items.some((m) => m && !m.auto);


// ---------------------------------------------------------------- the sign-in codes (SF-019 — the shop's login by WhatsApp)
// A code is a person waiting at the page, so it does not queue behind the inbox: its own loop, woken by the database's
// `k:<number>` poke, and 3 s at most between one code and the next. Without a poke the loop still asks every 15 s — a
// poke that never came must not leave a code unsent.

/** The gap between one code and the next: the contract's 3 s, not the inbox's 20–45 s pause. */
export const CODE_GAP_MS = 3000;

/** How long the codes' loop waits: a second after something came, 15 s when nothing did. */
export const codeWaitMs = (got) => (got ? 1000 : 15000);

/**
 * The ids of the code messages this bridge sent: their echo comes back as an outbound message and is never told as
 * inbound or history (the other half of the guard is cs-wa's, by the message's own first line). Kept to the last
 * `max`, oldest out.
 */
export function codeIdsOf(max = 200) {
  const seen = new Set();
  const add = (id) => {
    if (!id) return;
    seen.add(String(id));
    while (seen.size > max) seen.delete(seen.values().next().value);
  };
  return { add, has: (id) => Boolean(id) && seen.has(String(id)), get size() { return seen.size; } };
}

/**
 * One turn of the codes' line: claim what waits, send each one, and tell cs-wa how it ended. It asks `codes` and nothing
 * else — the inbox's queued messages are not in its way, which is the whole point of the separate loop (SF-019). `send`
 * is the socket's own `sendMessage`, `sleep` the pause between two codes (3 s at most, CODE_GAP_MS).
 */
export async function codeTurnOf({ call, send, channel, sleep = async () => {}, remember = () => {} }) {
  const { items = [] } = await call('codes', { channel });
  const out = { sent: 0, failed: 0 };
  for (const m of items) {
    if (!m.jid || isHiddenJid(m.jid)) {
      await call('code_sent', codeSentOf(m, false, null, 'no_phone')).catch(() => {});
      out.failed += 1;
      continue;
    }
    try {
      const made = await send(m.jid, { text: m.text });
      const id = made && made.key ? made.key.id : null;
      remember(id); // its echo comes back as our own message: remembered, never told as inbound
      await call('code_sent', codeSentOf(m, true, id));
      out.sent += 1;
    } catch (error) {
      const why = error && error.message === 'not_on_whatsapp' ? 'not_on_whatsapp' : 'send_failed';
      await call('code_sent', codeSentOf(m, false, null, why)).catch(() => {});
      out.failed += 1;
    }
    await sleep(CODE_GAP_MS);
  }
  return out;
}

/** How one code ended, as cs-wa's `code_sent` takes it: sent with WhatsApp's id, or the word that stopped it. */
export const codeSentOf = (item, ok, waId = null, error = null) => (ok
  ? { action: 'code_sent', id: item.id, ok: true, wa_id: waId || null }
  : { action: 'code_sent', id: item.id, ok: false, error: error || 'send_failed' });
