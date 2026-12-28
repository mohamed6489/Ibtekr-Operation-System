/* IBAgentProposals — what an assistant proposes and what he decides (Safwat 26 Dec — «يبعثوا لي تنبيهات وأنا أوافق عليها عشان
   ياخدوا»; 27 Dec — مساعد المحتوى والـSEO أول اللي بيكتب باقتراح). Not a block; the page and the popup read it, the server decides.
     IBAgentProposals.list()                 → { ok, rows } | { ok: false, reason }   (ai_proposals_list — the member's own rights)
     IBAgentProposals.decide(id, yes, note)  → { ok, status } | { ok: false, reason }  (ai_proposal_decide — idempotent)
     IBAgentProposals.previewOf(row)         → { title, where, lines[] } — the popup «موافق» opens, filled, before any write (pure)
     IBAgentProposals.apply(id)              → { ok, status, error } | { ok: false, reason }  (settings-admin proposal_apply — the ONLY write)
     IBAgentProposals.pendingOf(rows)        → the ones still waiting, hot first (pure)
     IBAgentProposals.statusWord(s)          → «مستني موافقتك» · «اتنفذ» · «مرفوض» · «انتهى» · «فشل» (pure)
     IBAgentProposals.levelWord(l)           → «مستعجل» · «في التجميعة» (pure)
   Every write goes through the RPC and returns a Promise of { ok, reason? } that never throws — the tickets adapter's shape
   (reason 'forbidden' 42501, 'notfound' P0002, 'same' = already decided, 'network'). Nothing here writes a row itself. */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.IBAgentProposals = api;
})(typeof self !== 'undefined' ? self : typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  const w = root || (typeof globalThis !== 'undefined' ? globalThis : {});
  const c = () => (w.IBSupabase && w.IBSupabase.client) || null;
  const S = (v) => String(v == null ? '' : v);
  const WORD = { pending: 'مستني موافقتك', approved: 'موافق — هيتنفذ', done: 'اتنفذ', failed: 'مش قادر ينفذ', rejected: 'مرفوض', expired: 'انتهى', cancelled: 'اتلغى' };
  const RANK = { hot: 0, digest: 1 };
  const OPEN = new Set(['pending', 'approved']);

  const statusWord = (s) => WORD[S(s)] || S(s);
  const levelWord = (l) => (S(l) === 'hot' ? 'مستعجل' : 'في التجميعة');
  /** The ones still waiting, the urgent first, then the newest — the order the card shows. */
  const pendingOf = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => r && OPEN.has(S(r.status)))
    .sort((a, b) => ((RANK[S(a.level)] ?? 9) - (RANK[S(b.level)] ?? 9)) || (S(b.created_at) < S(a.created_at) ? -1 : S(b.created_at) > S(a.created_at) ? 1 : 0));
  const why = (error) => {
    const code = S(error && error.code); if (code === '42501') return 'forbidden'; if (code === 'P0002') return 'notfound';
    if (code === '0A000') return 'notready'; return 'network';
  };

  async function list() {
    const cl = c(); if (!cl) return { ok: false, reason: 'offline', rows: [] };
    try {
      const { data, error } = await cl.rpc('ai_proposals_list');
      if (error) return { ok: false, reason: why(error), rows: [] };
      return { ok: true, rows: Array.isArray(data) ? data : [] };
    } catch (_e) { return { ok: false, reason: 'network', rows: [] }; }
  }

  async function decide(id, yes, note) {
    const cl = c(); if (!cl) return { ok: false, reason: 'offline' };
    if (!id) return { ok: false, reason: 'notfound' };
    try {
      const { data, error } = await cl.rpc('ai_proposal_decide', { p_id: id, p_yes: !!yes, p_note: S(note).slice(0, 300) || null });
      if (error) return { ok: false, reason: why(error) };
      const status = S(data);
      if (status === 'same') return { ok: true, status, same: true };   // pressed twice, or decided on another device
      return { ok: status === 'approved' || status === 'rejected', status };
    } catch (_e) { return { ok: false, reason: 'network' }; }
  }

  /** What the approval popup shows: the change's own words and where they go — read from the row, never re-typed by the page.
   *  «موافق» approves the row; nothing reaches the site until «طبّق» (apply) is pressed. */
  const previewOf = (row) => {
    const r = row && typeof row === 'object' ? row : {};
    const ch = r.change && typeof r.change === 'object' ? r.change : {};
    const lines = [];
    for (const k of ['title', 'description', 'alt', 'links', 'keyword', 'name', 'name_en', 'copy']) {
      const v = ch[k];
      if (typeof v === 'string' && v.trim()) lines.push({ field: k, value: v.slice(0, 1200) });
      else if (Array.isArray(v) && v.length) lines.push({ field: k, value: v.filter((x) => typeof x === 'string').slice(0, 10).join(' · ').slice(0, 1200) });
    }
    return { title: S(r.title), where: S(r.entity_type) + ' · ' + S(r.entity_id), why: S(r.why), lines };
  };

  /** The write itself — settings-admin's `proposal_apply`: the admin or a full «marketing.publish» member, the Vault's keys, and the
   *  site's own «السماح بالكتابة» + the pause. Called by «طبّق» alone; approving a row never calls it. */
  async function apply(id) {
    const cl = c(); if (!cl) return { ok: false, reason: 'offline' };
    if (!id) return { ok: false, reason: 'notfound' };
    if (!cl.functions || typeof cl.functions.invoke !== 'function') return { ok: false, reason: 'network' };
    try {
      const { data, error } = await cl.functions.invoke('settings-admin', { body: { action: 'proposal_apply', id: S(id) } });
      if (error) return { ok: false, reason: why(error) };
      const d = data && typeof data === 'object' ? data : {};
      if (d.error) return { ok: false, reason: S(d.error) };          // push_off · not_linked · not_approved · not_found
      return { ok: d.ok === true, status: d.status == null ? null : Number(d.status), error: S(d.error) };
    } catch (_e) { return { ok: false, reason: 'network' }; }
  }

  return { list, decide, apply, previewOf, pendingOf, statusWord, levelWord, _test: { WORD, OPEN, why } };
});
