// The instant line (0225 — Safwat 6 Dec «ليه بيسأل؟ ما نخليه لحظي»): one Realtime socket on which the database says «poke» the moment
// a message is queued for a number, so the bridge asks cs-wa «outbox» then — not every 3 seconds. The line carries a number's id
// only (never a message, a phone or a name), on a secret topic cs-wa hands over with the «channels» answer; the bridge still holds no
// database key (the key here is the project's public one).
// The line is trusted only while it proves itself: once joined, and every few minutes, the bridge asks cs-wa «poke» with a nonce and
// the database broadcasts it back. No proof (not joined, a test that did not come back, a reply the line missed) = every number asks
// every 3 s again, exactly as before the line.
import { proof, pokeOf } from './logic.js';

/**
 * @param Client   the Realtime client's class (@supabase/realtime-js — given by main.js, so the tests need no socket)
 * @param call     the cs-wa client (logic.js `api`)
 * @param onPoke   (channel | null) → wake that number's outbox, or every number's (null: the line's state changed)
 * @param onSignal ({ campaign } | { state } | { numbers }) → wake that number's campaign loop / heartbeat, or the numbers' list (0242)
 */
export function liveLine({ Client, call, log, onPoke, onSignal = () => {}, now = Date.now, testEveryMs = 5 * 60000, timers = { set: setInterval, clear: clearInterval } }) {
  let cfg = null; let client = null; let ch = null; let said = null; let late = null;
  const pr = proof();
  const up = () => { try { return Boolean(client && ch && ch.state === 'joined' && client.isConnected()); } catch { return false; } };
  const instant = () => up() && pr.ok(now());
  const say = (quiet = false) => {
    const on = instant(); if (on === said) return; const was = said; said = on;
    if (was === true && !on && !quiet) onPoke(null); // the line went off: every loop sleeping on 15 minutes picks its pace again now
    if (on) log.info('the instant line is on — the outbox is asked when the database says so'); else log.warn('the instant line is off — the outbox is asked every 3 s');
  };
  async function test() {
    if (!up()) { say(); return; }
    const nonce = pr.ask(now());
    try { await call('poke', { nonce }); } catch (e) { log.warn({ status: e && e.status }, 'the line test was not sent'); }
    clearTimeout(late); late = setTimeout(() => { late = null; if (cfg) say(); }, 61000); if (late && typeof late.unref === 'function') late.unref(); // no answer in a minute = off
  }
  function close() {
    clearTimeout(late); late = null;
    const old = client; client = null; ch = null; pr.drop();
    try { if (old) old.disconnect(); } catch { /* closed already */ }
  }
  /** the «channels» answer's line (logic.js `liveOf`), or null: the same one is kept, another replaces it, none closes it */
  function set(next) {
    if (next && cfg && next.url === cfg.url && next.key === cfg.key && next.topic === cfg.topic) return;
    if (!next && !cfg) return;
    close(); cfg = next || null; say(true); onPoke(null);
    if (!cfg) return;
    client = new Client(cfg.url.replace(/^http/, 'ws') + '/realtime/v1', { params: { apikey: cfg.key } });
    ch = client.channel(cfg.topic, { config: { broadcast: { self: false, ack: false }, private: false } });
    const mine = ch;
    ch.on('broadcast', { event: 'poke' }, (m) => {
      if (mine !== ch) return;
      const p = pokeOf(m && m.payload); if (!p) return;
      if (p.test) { if (pr.got(p.test, now())) say(); return; }
      if (p.channel) { onPoke(p.channel); return; }
      onSignal(p);
    });
    ch.subscribe((status) => {
      if (mine !== ch) return;
      if (status === 'SUBSCRIBED') { test(); return; }
      pr.drop(); say(true); onPoke(null); // dropped: every number goes back to asking every 3 s until the line proves itself again
    });
  }
  // 1.5.1 (usage plan decision 31 — 26 Dec: the socket closed at 06:09 UTC and the Realtime client never opened it again; for hours
  // both numbers asked every 3 s, ≈ 2,200 requests an hour): a line that is still not instant one whole test period after a tick
  // found it off — closed and not coming back, or joined and silent — is thrown away and opened anew, the way another topic would be.
  // Once a period at most; a line that came back by itself in between is left alone.
  let offSince = null;
  function watch() {
    if (!cfg) { offSince = null; return; }
    if (instant()) { offSince = null; return; }
    const t = now();
    if (offSince === null) { offSince = t; return; }
    if (t - offSince < testEveryMs * 0.9) return; // a timer a moment early still counts as the whole period
    offSince = null; log.warn('the instant line did not come back — opening it again');
    const again = cfg; cfg = null; set(again);
  }
  const timer = timers.set(() => { watch(); if (cfg) { say(); test(); } }, testEveryMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  return {
    set, instant, test,
    /** a reply the line did not announce: not trusted until its next test comes back (asked now) */
    doubt() { pr.drop(); say(true); onPoke(null); test(); },
    stop() { timers.clear(timer); close(); cfg = null; },
  };
}
