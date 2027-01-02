// wa-bridge (phase 6.4, decisions 21–22): the WhatsApp numbers by QR, like WhatsApp Web, through Baileys — any number whose kind is
// «qr» on the server (0216 — Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»: the list is asked every minute, a number joins or leaves),
// each number's kind of conversations (the customers', the makers' or the team's) its own row's (0215); the orders' number is gone.
// It holds no database key: every read and write goes through the cs-wa Edge Function with X-Bridge-Secret.
//
//   env  CS_WA_URL          https://<project>.supabase.co/functions/v1/cs-wa
//        WA_BRIDGE_SECRET   the same 32+ character secret as the Supabase secret of that name
//        WA_CHANNELS        only for a cs-wa older than 0216 (no «channels»): wa1,wa2 (default) — the makers' number alone: wa2
//        WA_DATA            the folder of the sessions (default /data — a Docker volume; keep it private)
//
// Per number: the QR (as SVG) goes to cs-wa while waiting to be scanned; once linked, every incoming message (and every message
// sent from the phone itself) goes to cs-wa «inbound», receipts to «receipt»; the queued replies of the inbox («outbox») are asked
// for the moment the database says «poke» on the instant line (live.js — 0225; once a minute besides, and every 3 s while the line
// is not proven), sent and reported («sent») — an automatic one (cs-wa gives one a call on a paced number) only to a number on WhatsApp, after
// 2–4 s of «typing…», then 20–45 s before the next automatic one; the campaigns are sent one at a time as cs-wa's rules allow — the gap,
// the rests, the hours, the caps («campaign_next» / «campaign_result» — on a customers' number that does the campaigns only) — after the
// same «typing…» (bridge 1.5.0 — Safwat 22 Dec).
// Deleting a message (bridge 1.4.0 — Safwat 19 Dec): what is deleted on the phone goes to cs-wa «deleted» by WhatsApp's ids (for
// everyone — ours, or the person's own — and «for me»; a whole chat cleared on the phone is not a message's delete), and the
// «مسح لدى الجميع» a member asked comes with «outbox» (`revokes`): our message is deleted on WhatsApp by its key, and «revoked» says
// how it ended.
// The old conversations («history»): when the admin asks for them the answer to «state» says for how many days; the number is
// unlinked by his «logout», scanned again, and what WhatsApp hands the newly linked device goes to cs-wa «history» in batches.
// A «logout» command from the admin (in the answer to «state») unlinks the number — nothing else ever logs a number out. A number
// that leaves the list (turned to Meta or removed — the server never lets a linked one go) ends its socket; its folder goes at once
// when it was never linked, else when the next read misses it too (sweep); a list that was not read keeps all. Nothing of a
// message is logged.
import fs from 'node:fs/promises';
import path from 'node:path';
import pino from 'pino';
import QRCode from 'qrcode';
import * as B from '@whiskeysockets/baileys';
import { RealtimeClient } from '@supabase/realtime-js';
import { api, inboundOf, revokedOf, deletedOf, revokeKey, replayedAtLink, mediaOf, plainOf, MEDIA_MAX, deliver, LINE_MAX, receiptOf, phoneOfUser, nextCampaignDelay, channelsOf, numbersOf, plan, sweep, typingMs, autoGapMs, inOrder, beatOf, retryMs, learnLid, hiddenOf, isHiddenJid, namesOf, historyOf, historyDone, HISTORY_BATCH, liveOf, waker, outboxWaitMs, missedPoke, beatWaitMs, numbersWaitMs, lookupOf, codeIdsOf, codeSentOf, codeTurnOf, codeWaitMs, CODE_GAP_MS } from './logic.js';
import { liveLine } from './live.js';

// Baileys 7 is an ES module (6 was CommonJS): its names sit on the namespace or on its default export, depending on the loader
const lib = B.useMultiFileAuthState ? B : B.default;
const makeWASocket = typeof lib.default === 'function' ? lib.default : lib.makeWASocket;
const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers, downloadMediaMessage } = lib;
const log = pino({ level: process.env.LOG_LEVEL || 'info' });
const quiet = pino({ level: 'silent' }); // Baileys' own logger: its debug lines carry message contents
const call = api({ url: process.env.CS_WA_URL, secret: process.env.WA_BRIDGE_SECRET });
const callBig = api({ url: process.env.CS_WA_URL, secret: process.env.WA_BRIDGE_SECRET, timeoutMs: 90000 }); // a file's bytes: a slower call
const DATA = process.env.WA_DATA || '/data';
const FALLBACK = channelsOf(process.env.WA_CHANNELS); // a cs-wa older than 0216 has no «channels»
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the instant line: a poke for a number wakes its outbox; a change of the line's state wakes them all (they pick their pace again)
// (0242) and a poke for a number's campaign / state, or the numbers' list, wakes that loop; a change of the line wakes them all too
const running = new Map();
const numbersWake = waker();
const codeIds = codeIdsOf(200); // the code messages we sent: their echo is never told as inbound or history
const line = liveLine({ Client: RealtimeClient, call, log,
  onPoke: (channel) => {
    for (const [ch, st] of running) if (!channel || ch === channel) { st.wake.poke(); if (!channel) { st.campWake.poke(); st.beatWake.poke(); } }
    if (!channel) numbersWake.poke();
  },
  onSignal: (p) => {
    if (p.numbers) { numbersWake.poke(); return; }
    for (const [ch, st] of running) {
      if (p.state === ch) st.beatWake.poke();
      if (p.codes === ch) st.codeWake.poke(); // a code waits at the page: its own line, not behind the inbox's sleep
      if ('campaign' in p && (p.campaign === null || p.campaign === ch)) st.campWake.poke();
    }
  } });

// the answer to «state»: the admin's command (logout) and the days of old conversations he asked for (null: none wanted);
// an answer that did not come says nothing (history: undefined — what was wanted stays)
async function report(channel, status, extra = {}) {
  try {
    const out = await call('state', { channel, status, ...extra });
    const days = out ? Number(out.history) : 0;
    return { command: out && out.command ? out.command : null, history: Number.isFinite(days) && days > 0 ? Math.min(days, 366) : null };
  } catch (e) { log.warn({ channel, status: e.status }, 'state not reported'); return { command: null, history: undefined }; }
}

function startChannel(channel) {
  const dir = path.join(DATA, channel);
  const st = { sock: null, open: false, stopped: false, fails: 0, last: null, wake: waker(), campWake: waker(), beatWake: waker(), codeWake: waker() };
  // this number's reports go one after the other, and the last one is kept: the heartbeat says it again (never «offline» over a QR)
  const queue = inOrder(); st.queue = queue;
  const lids = new Map(); // hidden chat id → phone id, learned from the messages themselves (in memory: a restart learns again)
  const seen = { in: 0, mine: 0, hidden: 0, refused: 0, again: 0, media: 0, nomedia: 0, deleted: 0, revoked: 0, replayed: 0 }; let told = ''; // counts only — said in the log once a minute when they moved
  // the old conversations: wanted (days) as the server says with each state; armed once this run linked the device for them
  const hist = { days: null, armed: false, busy: 0, linkedAt: 0, lastAt: 0, sent: 0 };
  const say = async (status, extra = {}) => {
    st.last = { status, extra };
    const r = await queue(() => report(channel, status, extra));
    if (r.history !== undefined) { if (r.history && !hist.days) { hist.armed = false; hist.sent = 0; } hist.days = r.history; }
    return r.command;
  };

  // a message's picture / voice note / file: downloaded from WhatsApp (asked again once when its link ran out) and handed to cs-wa
  // «media». A failure costs the file only — the message is in the inbox already; nothing of it is logged but a count
  const inLine = inOrder(); let inWaiting = 0; // the incoming messages of this number, one after the other (a failed one is tried again)
  let mediaLine = Promise.resolve();
  async function sendMedia(sock, wm, id, replace = false) {
    try {
      const md = mediaOf(wm.message); if (!md || typeof downloadMediaMessage !== 'function') return;
      // the message out of its wrappers: Baileys' download does not open every one of them (an animated sticker's, a newer one)
      const buf = await downloadMediaMessage({ ...wm, message: plainOf(wm.message) }, 'buffer', {}, { logger: quiet, reuploadRequest: sock.updateMediaMessage });
      if (!buf || !buf.length || buf.length > MEDIA_MAX) { seen.nomedia += 1; return; }
      const r = await callBig('media', { channel, id, mime: md.mime, data: Buffer.from(buf).toString('base64'), ...(replace ? { replace: true } : {}) });
      if (r && r.result === 'ok') seen.media += 1; else seen.nomedia += 1;
    } catch (e) { seen.nomedia += 1; log.warn({ channel, status: e && e.status }, 'media not taken'); }
  }

  // what was deleted on the phone (19 Dec): told in the same line as the incoming messages — after the ones that came before it —
  // and tried again like them; ids only, never a text
  function tellDeleted(items) {
    for (let i = 0; i < items.length; i += 50) {
      const part = items.slice(i, i + 50);
      if (inWaiting >= LINE_MAX) { seen.refused += part.length; continue; }
      inWaiting += 1;
      inLine(async () => {
        try { await deliver(() => call('deleted', { channel, items: part }), { alive: () => !st.stopped, onRetry: () => { seen.again += 1; } }); seen.deleted += part.length; }
        catch (e) { seen.refused += part.length; log.warn({ channel, status: e && e.status }, 'deletions not taken'); }
        finally { inWaiting -= 1; }
      });
    }
  }

  async function connect() {
    if (st.stopped) return;
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(dir);
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));
    const sock = makeWASocket({ version, auth: state, logger: quiet, browser: Browsers.ubuntu('Ibtekr Ops'), markOnlineOnConnect: false, syncFullHistory: false });
    st.sock = sock;
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (u) => {
      if (st.stopped) return; // ended by the list: no report, no reconnect
      if (u.connection === 'connecting') await say('connecting');
      if (u.qr) { st.fails = 0; const svg = await QRCode.toString(u.qr, { type: 'svg', margin: 1 }); await say('qr', { qr_svg: svg }); } // WhatsApp was reached: the next QR comes 3 s after this one runs out
      if (u.isNewLogin && hist.days) hist.armed = true; // the QR was scanned while the old conversations are wanted: they come next
      if (u.isNewLogin) st.linkedNew = Date.now(); // …and WhatsApp's first sync replays the phone's old «delete for me» (below)
      if (u.connection === 'open') {
        st.open = true; st.fails = 0; hist.linkedAt = Date.now(); hist.lastAt = 0;
        const cmd = await say('connected', { phone: phoneOfUser(sock.user && sock.user.id) });
        if (cmd === 'logout') await sock.logout().catch(() => {});
      }
      if (u.connection === 'close') {
        st.open = false;
        const code = u.lastDisconnect && u.lastDisconnect.error && u.lastDisconnect.error.output ? u.lastDisconnect.error.output.statusCode : 0;
        if (code === DisconnectReason.loggedOut) {
          await say('logged_out');
          await fs.rm(dir, { recursive: true, force: true }); // a fresh QR next time
        } else await say('offline');
        // reconnect with a growing pause (3 s → 60 s) while WhatsApp cannot be reached
        if (!st.stopped) { st.fails += 1; await sleep(retryMs(st.fails)); connect().catch((e) => log.error({ channel, err: e.message }, 'reconnect failed')); }
      }
    });
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify' && type !== 'append') return;
      for (const wm of messages) {
        // our own sign-in code coming back: never a conversation, never the inbox (SF-019)
        if (wm && wm.key && wm.key.fromMe && codeIds.has(wm.key.id)) continue;
        const me = sock.user && sock.user.id;
        let body = inboundOf(channel, wm, lids, me);
        const lid = body ? null : hiddenOf(wm && wm.key);
        if (lid && wm.message) { // a hidden id with no phone beside it: WhatsApp's own map (Baileys keeps it with the session)
          const pn = await Promise.resolve().then(() => sock.signalRepository.lidMapping.getPNForLID(lid)).catch(() => null);
          if (pn && learnLid(lids, lid, pn)) body = inboundOf(channel, wm, lids, me);
          if (!body) { body = inboundOf(channel, wm, lids, me, { hidden: true }); if (body) seen.hidden += 1; } // no phone anywhere: the id's own thread
        }
        if (!body || !body.id) continue;
        // one line per number: a message the server did not take is tried again (deliver — about nine minutes), and the ones
        // after it wait their turn. Nothing of a message is logged — the status and the try's number only
        if (inWaiting >= LINE_MAX) { seen.refused += 1; continue; }
        inWaiting += 1; const sent = body;
        inLine(async () => {
          try {
            let again = 0;
            const took = await deliver(() => call('inbound', sent), { alive: () => !st.stopped, onRetry: (n, e) => { again = n; seen.again += 1; log.warn({ channel, status: e && e.status, try: n }, 'inbound not taken yet'); } });
            if (sent.fromMe) seen.mine += 1; else seen.in += 1;
            // a picture / a voice note / a file of a message the server just took: its bytes follow, one at a time (6 Dec). A
            // «duplicate» after a second try is the first try's own row (its answer was lost): its file was never sent
            // «copy» = the HD copy of a picture the server already has (7 Dec): no second message — its file is kept beside the first one's
            if (took && took.kind === 'copy') { if (!sent.fromMe && typeof took.id === 'string' && mediaOf(wm.message)) mediaLine = mediaLine.then(() => sendMedia(sock, wm, took.id, true)); }
            else if (!sent.fromMe && took && (took.kind !== 'duplicate' || again > 0) && mediaOf(wm.message)) mediaLine = mediaLine.then(() => sendMedia(sock, wm, sent.id));
          }
          catch (e) { seen.refused += 1; log.warn({ channel, status: e && e.status }, 'inbound not taken'); }
          finally { inWaiting -= 1; }
        });
      }
    });
    sock.ev.on('lid-mapping.update', (x) => { if (x) learnLid(lids, x.lid, x.pn); }); // WhatsApp's own «this hidden id is this phone»
    // what WhatsApp hands a newly linked device: the hidden ids' phones always; the messages only while the admin wants them
    sock.ev.on('messaging-history.set', async (h) => {
      if (!h) return;
      for (const x of h.lidPnMappings || []) learnLid(lids, x.lid, x.pn);
      if (!hist.days) return;
      hist.busy += 1;
      try {
        const me = sock.user && sock.user.id; const names = namesOf(h.contacts);
        const since = Math.floor(Date.now() / 1000) - hist.days * 86400;
        let items = [];
        const flush = async () => {
          if (!items.length) return true;
          const batch = items; items = [];
          try { await call('history', { channel, items: batch }); hist.sent += batch.length; return true; }
          catch (e) { if (e.status === 409) hist.days = null; log.warn({ channel, status: e.status }, 'history not taken'); return e.status !== 409; }
        };
        for (const wm of h.messages || []) {
          // a code sent before a re-link is not history
        if (wm && wm.key && wm.key.fromMe && codeIds.has(wm.key.id)) continue;
          let it = historyOf(channel, wm, lids, me, { names, since });
          const lid = it ? null : hiddenOf(wm && wm.key);
          if (lid && wm.message) {
            const pn = await Promise.resolve().then(() => sock.signalRepository.lidMapping.getPNForLID(lid)).catch(() => null);
            if (pn) learnLid(lids, lid, pn);
            it = historyOf(channel, wm, lids, me, { names, since, hidden: true });
          }
          if (!it) continue;
          items.push(it);
          if (items.length >= HISTORY_BATCH && !(await flush())) break;
        }
        await flush();
      } finally { hist.busy -= 1; hist.lastAt = Date.now(); }
    });
    sock.ev.on('messages.update', async (updates) => {
      const by = { delivered: [], read: [] };
      for (const x of updates) { const r = x.update && x.update.status != null ? receiptOf(x.update.status) : null; if (r && x.key && x.key.fromMe && x.key.id) by[r].push(x.key.id); }
      for (const [status, ids] of Object.entries(by)) if (ids.length) { try { await call('receipt', { channel, ids: ids.slice(0, 100), status }); } catch { /* the next receipt will do */ } }
      const gone = revokedOf(updates); if (gone.length) tellDeleted(gone); // deleted for everyone — by us (from the phone), or by the person
    });
    // deleted on the phone, for us only — but not the old ones WhatsApp's first sync replays right after a new link (no date comes
    // with them: told, messages deleted on the phone long ago would vanish from the system at every re-link)
    sock.ev.on('messages.delete', (d) => {
      const gone = deletedOf(d); if (!gone.length) return;
      if (replayedAtLink(st.linkedNew, Date.now())) { seen.replayed += gone.length; return; }
      tellDeleted(gone);
    });
  }

  // «typing…» for 2–4 s: an automatic message's and a campaign's
  const typing = async (jid) => { await st.sock.sendPresenceUpdate('composing', jid).catch(() => {}); await sleep(typingMs()); await st.sock.sendPresenceUpdate('paused', jid).catch(() => {}); };
  // the inbox's queued replies while linked: at the database's poke on a proven line (and once a minute); every 3 s without one
  async function outboxLoop() {
    let got = false; let asked = 0;
    while (!st.stopped) {
      const instant = line.instant();
      const why = await st.wake.wait(outboxWaitMs(instant, got));
      if (st.stopped || !st.open || !st.sock) { got = false; continue; }
      const since = Date.now() - asked; if (since < 1000) await sleep(1000 - since); // never more than one ask a second, whatever the line says
      asked = Date.now();
      try {
        const { items = [], revokes = [] } = await call('outbox', { channel });
        if (missedPoke({ why, instant, got, items: [...items, ...revokes] })) { log.warn({ channel }, 'a reply came with no poke'); line.doubt(); }
        got = items.length > 0 || revokes.length > 0;
        // «مسح لدى الجميع» a member asked (19 Dec): our own message is deleted on WhatsApp by its key — Baileys' own delete — and
        // cs-wa is told how it ended (tried again for a moment: a deletion that went through is never told as one that failed)
        for (const r of revokes) {
          const key = revokeKey(r); let done = false;
          try { if (key) { await st.sock.sendMessage(key.remoteJid, { delete: key }); done = true; } } catch { /* told below */ }
          const short = { waits: [3000, 10000], alive: () => !st.stopped };
          if (done) { seen.revoked += 1; await deliver(() => call('revoked', { id: r.id, ok: true }), short).catch(() => {}); }
          else await deliver(() => call('revoked', { id: r.id, ok: false, error: key ? 'send_failed' : 'bad_key' }), short).catch(() => {});
          await sleep(1000);
        }
        for (const m of items) {
          if (m.auto) { // an automatic message: a number on WhatsApp only, «typing…» first, then a pause before the next one
            const [on] = isHiddenJid(m.jid) ? [{ exists: true }] : await st.sock.onWhatsApp(m.jid).catch(() => [null]); // a hidden id wrote to us: it is on WhatsApp
            if (!on || !on.exists) { await call('sent', { id: m.id, ok: false, error: 'not_on_whatsapp' }).catch(() => {}); continue; }
            await typing(m.jid);
          }
          try { const r = await st.sock.sendMessage(m.jid, { text: m.text }); await call('sent', { id: m.id, ok: true, wa_id: r && r.key ? r.key.id : null }); }
          catch (e) { await call('sent', { id: m.id, ok: false, error: e && e.message === 'not_on_whatsapp' ? 'not_on_whatsapp' : 'send_failed' }).catch(() => {}); }
          await sleep(m.auto ? autoGapMs() : 1500);
        }
      } catch (e) { got = false; log.warn({ channel, status: e.status }, 'outbox'); }
    }
  }
  // the sign-in codes: their own loop, woken by the database's `k:<number>` poke, 3 s at most between one code and the
  // next (SF-019). A code is a person waiting at the page — it never waits behind the inbox's pause, and cs-wa builds
  // its text at the claim.
  async function codeLoop() {
    let got = false;
    while (!st.stopped) {
      await st.codeWake.wait(codeWaitMs(got));
      if (st.stopped || !st.open || !st.sock) {
        got = false;
        continue;
      }
      try {
        const turn = await codeTurnOf({
          call, channel, sleep, remember: (id) => codeIds.add(id),
          send: (jid, message) => st.sock.sendMessage(jid, message),
        });
        got = turn.sent + turn.failed > 0;
      } catch (e) {
        got = false;
        log.warn({ channel, status: e.status }, 'codes');
      }
    }
  }
  // the campaigns, one message at a time, when cs-wa's rules let the number send. How each ended is told again when cs-wa did not answer:
  // one nobody reported is given up there («uncertain») and never sent twice. A look-up WhatsApp did not answer is not «not on
  // WhatsApp» (1.5.0 — the number would have been left out of the campaigns for 90 days)
  async function campaignLoop() {
    const tell = (body) => deliver(() => call('campaign_result', body), { waits: [3000, 10000, 30000], alive: () => !st.stopped }).catch((e) => log.warn({ channel, status: e.status }, 'campaign result not said'));
    while (!st.stopped) {
      let wait = 15000;
      if (!st.stopped && st.open && st.sock) {
        try {
          const answer = await call('campaign_next', { channel });
          for (const it of answer.items || []) {
            const on = lookupOf(await st.sock.onWhatsApp(it.jid).catch(() => null));
            if (on !== 'yes') { await tell({ recipient_id: it.recipient_id, ok: false, error: on === 'no' ? 'not_on_whatsapp' : 'lookup_failed' }); continue; }
            await typing(it.jid);
            let r = null; try { r = (await st.sock.sendMessage(it.jid, { text: it.text })) || {}; } catch { /* told below */ }
            await tell(r ? { recipient_id: it.recipient_id, ok: true, wa_id: r.key ? r.key.id : null } : { recipient_id: it.recipient_id, ok: false, error: 'send_failed' });
          }
          wait = nextCampaignDelay(answer, line.instant());
        } catch (e) { log.warn({ channel, status: e.status }, 'campaign'); }
      }
      await st.campWake.wait(wait);
    }
  }
  // a heartbeat: the state every 5 minutes on a proven line, every minute without one, and at once when the admin asked something
  // (0242 — the logout, the old conversations); a number that is not linked says again what it said last
  async function heartbeat() {
    while (!st.stopped) {
      await st.beatWake.wait(beatWaitMs(line.instant()));
      if (st.stopped || !st.sock) continue;
      const b = beatOf(st.open, st.last, st.open ? phoneOfUser(st.sock.user && st.sock.user.id) : null);
      const cmd = await say(b.status, b.extra);
      // the old conversations are over: nothing came for a while after the device was linked for them
      if (historyDone({ wanted: hist.days, armed: hist.armed, busy: hist.busy, linkedAt: st.open ? hist.linkedAt : 0, lastAt: hist.lastAt, now: Date.now() })) {
        try { await call('history', { channel, items: [], done: true }); log.info({ channel, messages: hist.sent }, 'old conversations sent'); } catch (e) { log.warn({ channel, status: e.status }, 'history end not said'); }
        hist.days = null; hist.armed = false;
      }
      const now = JSON.stringify(seen); if (now !== told) { told = now; log.info({ channel, ...seen }, 'messages so far (in · from our phone · of them under a hidden id · not taken · tries again · files kept · files not kept · deleted on the phone · deleted for everyone from the inbox · old phone deletions a new link replayed, left alone)'); }
      if (cmd === 'logout' && st.open) await st.sock.logout().catch(() => {});
    }
  }

  connect().catch((e) => log.error({ channel, err: e.message }, 'start failed'));
  outboxLoop();
  campaignLoop();
  heartbeat();
  codeLoop();
  return st;
}
// a number that left the list (turned to Meta, or removed — never one linked by QR: the server refuses that, 0216): its socket ends,
// never logged out from here (the security review of phase B: a list the server got wrong must not unlink a phone — only the admin's
// «logout» does); whether it was ever linked decides when its folder goes (sweep), so an id taken again starts from a fresh QR
async function endChannel(channel, st) {
  st.stopped = true;
  for (const w of [st.wake, st.campWake, st.beatWake, st.codeWake]) w.poke();
  try { if (st.sock) st.sock.end(undefined); } catch { /* closed already */ }
  log.info({ channel }, 'session ended');
  return Boolean(st.open) || (await credsLinked(channel));
}
// a session folder whose creds carry the phone's account was linked once (Baileys writes `me` when the QR is scanned)
async function credsLinked(channel) {
  try { const c = JSON.parse(await fs.readFile(path.join(DATA, channel, 'creds.json'), 'utf8')); return Boolean(c && c.me && c.me.id); }
  catch { return false; }
}

// the server's list of QR numbers (every minute; every 15 on a proven line, and at once when the database says a number changed — 0242) → start the new ones, end the ones that left; an answer that did not come keeps what
// runs (cs-wa answers 503 when its own read failed), and a linked number's folder goes only when two reads in a row miss it
let misses = new Map();
async function syncNumbers() {
  let wanted = null;
  try { const answer = await call('channels'); wanted = numbersOf(answer); if (wanted) line.set(liveOf(answer)); } // the line comes with the list (none: an older cs-wa)
  catch (e) {
    if (e.status === 400 && !running.size) wanted = FALLBACK; // cs-wa older than 0216
    else log.warn({ status: e.status }, 'numbers not read');
  }
  if (!wanted) return;
  const p = plan([...running.keys()], wanted);
  for (const ch of p.start) running.set(ch, startChannel(ch));
  const ended = [];
  for (const ch of p.stop) { const st = running.get(ch); running.delete(ch); ended.push({ channel: ch, linked: await endChannel(ch, st) }); }
  const s = sweep(misses, wanted, ended); misses = s.misses;
  for (const ch of s.remove) { await fs.rm(path.join(DATA, ch), { recursive: true, force: true }).catch(() => {}); log.info({ channel: ch }, 'session folder removed'); }
  if (p.start.length || p.stop.length) log.info({ channels: [...running.keys()] }, 'numbers');
}

// the version (package.json) said once at the start: `docker compose logs | grep starting` tells which build runs
const VERSION = await fs.readFile(new URL('../package.json', import.meta.url), 'utf8').then((t) => String(JSON.parse(t).version || '')).catch(() => '');
log.info({ version: VERSION }, 'wa-bridge starting');
let stopping = false;
(async () => {
  while (!stopping) {
    await syncNumbers().catch((e) => log.warn({ err: e.message }, 'numbers'));
    await numbersWake.wait(numbersWaitMs(line.instant()));
  }
})();
// «offline» goes through each number's own report queue (a «connected» still waiting there never lands after it), all together and
// for 10 s at most — a cs-wa that does not answer does not hold the exit
const stop = async () => {
  stopping = true; numbersWake.poke(); line.stop();
  const said = [...running].map(([ch, st]) => { st.stopped = true; return (st.queue || ((fn) => fn()))(() => report(ch, 'offline')); });
  await Promise.race([Promise.allSettled(said), sleep(10000)]); process.exit(0);
};
process.on('SIGTERM', stop); process.on('SIGINT', stop);
