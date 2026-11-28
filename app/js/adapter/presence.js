// Who is online (phase 12 T5, docs/superpowers/plans/2026-11-08-phase-12-followups.md decisions 5 and 12): one private Realtime
// Presence channel «presence» (0061) every active member joins with the sign-in (IBDirectory.load → join) and leaves with the
// sign-out (clear → leave). Each tab tracks { uid, at } and its assistants' line (below) — nothing else travels — and reads who else is there; online() is the
// set of member uids present, isOnline(uid) answers for one. The dashboard's «الفريق دلوقتي» (block 25) shows the dot and the
// inbox (IBCS.agents) uses it for «متاح» and the round-robin. Without a socket (IB_CONFIG.realtime === false — the mock) or
// before the channel is up, only the signed-in member counts online, and ready() says the channel is live. ib:presence on change.
// The assistants' queue (Safwat 28 Nov — «لو في اكتر من ٢ مستخدمين بيطلبوا حاجات في نفس الوقت خليه يقولو للمستخدم اللي طلب في الاخر ان
// مشغول بيعمل حاجة للمستخدم الاول هيخلصها و يبتدي في حاجته … و خليه يبين جنب الاعدادات عدد المستخدمين الان و مين هما»;
// docs/superpowers/plans/2026-11-28-agents-queue.md): a tab also tracks the assistant it has open (ai) and the one its question waits on
// (busy, phase run | wait, since) — the assistant's id and a time, nothing else. agentPeers(ai) = the others on that assistant;
// ahead(ai, since) = the others whose question to it came first (one answering, then the waiting in their order).
(function () {
  'use strict';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const myUid = () => { const s = window.IBAuth && window.IBAuth.session ? window.IBAuth.session() : null; return s && s.user ? s.user.id : null; };
  let channel = null; let live = false; let set = new Set();
  let mine = { ai: null, busy: null, phase: null, since: null }; let peers = []; // the others' assistant lines (the channel's, or the test's)
  const AGENT_OK = (v) => v == null || (typeof v === 'string' && /^[a-z][a-z0-9_]{1,30}$/.test(v));
  const payload = (me) => ({ uid: me, at: new Date().toISOString(), ai: mine.ai, busy: mine.busy, phase: mine.phase, since: mine.since });
  const emit = () => { if (typeof document !== 'undefined') quiet(() => document.dispatchEvent(new CustomEvent('ib:presence', { detail: { online: online() } }))); };
  const uidOk = (v) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
  function sync() {
    const st = channel && typeof channel.presenceState === 'function' ? quiet(() => channel.presenceState()) : null;
    // a key counts only when every payload tracked under it names the same uid (a tab tracking { uid } under another member's key
    // is dropped); the key itself is the client's choice, so the set is a hint for the dot and the inbox's suggestion — an
    // assignment is still the member's to change, and nothing here grants anything
    const obj = st && typeof st === 'object' ? st : {};
    const next = new Set(Object.keys(obj).filter((k) => uidOk(k) && Array.isArray(obj[k]) && obj[k].length > 0 && obj[k].every((p) => p && p.uid === k)));
    const me = myUid(); if (me) next.add(me);
    // the assistants' lines: every tab of every other member (a member with two tabs counts once per assistant — the earliest question)
    peers = [...next].filter((k) => k !== me).flatMap((k) => obj[k].filter((p) => AGENT_OK(p.ai) && AGENT_OK(p.busy) && (p.ai || p.busy))
      .map((p) => ({ uid: k, ai: p.ai || null, busy: p.busy || null, phase: p.phase === 'run' ? 'run' : 'wait', since: typeof p.since === 'string' ? p.since : null })));
    set = next; emit();
  }
  function join() {
    const cl = c(); const me = myUid(); const cfg = window.IB_CONFIG || {};
    if (!me) return;
    if (!cl || cfg.realtime === false) { set = new Set([me]); live = false; emit(); return; }
    if (channel) return;
    set = new Set([me]); emit();
    try {
      const ch = cl.channel('presence', { config: { private: true, presence: { key: me } } });
      channel = ch.on('presence', { event: 'sync' }, sync).subscribe((status) => {
        if (status === 'SUBSCRIBED') { live = true; quiet(() => Promise.resolve(ch.track(payload(me))).catch(() => {})); sync(); }
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { live = false; const dead = channel; channel = null; if (dead) quiet(() => Promise.resolve(cl.removeChannel(dead)).catch(() => {})); set = new Set([me]); emit(); }
      });
    } catch (e) { channel = null; live = false; }
  }
  // my own line: the assistant open in my tab and the one my question waits on — tracked again on a change only
  function retrack() { const me = myUid(); if (channel && live && me) quiet(() => Promise.resolve(channel.track(payload(me))).catch(() => {})); emit(); }
  function setAgent(ai) { const v = AGENT_OK(ai) ? ai || null : null; if (mine.ai === v) return; mine = Object.assign({}, mine, { ai: v }); retrack(); }
  function setBusy(ai, phase, since) {
    const v = AGENT_OK(ai) ? ai || null : null; const ph = v ? (phase === 'run' ? 'run' : 'wait') : null; const at = v ? since || mine.since || new Date().toISOString() : null;
    if (mine.busy === v && mine.phase === ph && mine.since === at) return; mine = Object.assign({}, mine, { busy: v, phase: ph, since: at }); retrack();
  }
  const sameAgent = (p, ai) => p.ai === ai || p.busy === ai;
  // the others on an assistant: one row per member (the first that asks it, else the one that has it open)
  function agentPeers(ai) {
    const by = new Map();
    peers.filter((p) => sameAgent(p, ai)).forEach((p) => { const cur = by.get(p.uid); const asks = p.busy === ai;
      if (!cur || (asks && (cur.busy !== ai || String(p.since || '') < String(cur.since || '')))) by.set(p.uid, { uid: p.uid, asks, phase: asks ? p.phase : null, since: asks ? p.since : null }); });
    return [...by.values()];
  }
  // who comes before my question (asked at «since»): the one being answered, then the waiting that asked first
  function ahead(ai, since) {
    const mineAt = String(since || ''); const me = myUid() || '';
    return agentPeers(ai).filter((p) => p.asks && (p.phase === 'run' || !mineAt || String(p.since || '') < mineAt || (String(p.since || '') === mineAt && p.uid < me))) // a tie: the smaller uid first, the same on every tab
      .sort((x, y) => (x.phase === 'run' ? 0 : 1) - (y.phase === 'run' ? 0 : 1) || String(x.since || '').localeCompare(String(y.since || '')));
  }
  function leave() {
    const cl = c(); const dead = channel; channel = null; live = false; set = new Set(); peers = []; mine = { ai: null, busy: null, phase: null, since: null };
    if (dead) { quiet(() => Promise.resolve(dead.untrack && dead.untrack()).catch(() => {})); if (cl) quiet(() => Promise.resolve(cl.removeChannel(dead)).catch(() => {})); }
    emit();
  }
  const online = () => [...set];
  const isOnline = (uid) => set.has(uid);
  window.IBPresence = { join, leave, online, isOnline, ready: () => live, count: () => set.size, setAgent, setBusy, agentPeers, ahead, mine: () => Object.assign({}, mine),
    // the mocked Supabase has no socket: a test hands the others' lines here (a live channel's sync replaces them)
    _test: { peers: (list) => { if (live) return; peers = (Array.isArray(list) ? list : []).map((p) => Object.assign({ ai: null, busy: null, phase: 'wait', since: null }, p)); emit(); } } };
})();
