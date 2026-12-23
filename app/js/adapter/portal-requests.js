// IBPortalRequests — the makers' portal requests (0287) for the team: read under RLS (vendors.view; the bank kind behind vendor_bank),
// decided through portal_request_decide only, and the pictures of a «إضافة منتجات جديدة» request read from the private bucket
// «portal-files» (its select policy: vendors.view or the admin). Docs: docs/superpowers/plans/2026-12-23-maker-portal-v2.md.
(function () {
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const BUCKET = 'portal-files';
  const COLS = 'id, vendor_id, kind, details, summary, status, reply, created_at, decided_at, decided_by';
  async function list(opt = {}) {
    const c = cl(); if (!c) return { ok: false, reason: 'offline', rows: [] };
    let q = c.from('portal_requests').select(COLS).order('created_at', { ascending: false }).limit(opt.limit || 500);
    if (opt.status) q = q.eq('status', opt.status);
    const { data, error } = await q;
    return error ? { ok: false, reason: 'failed', rows: [] } : { ok: true, rows: Array.isArray(data) ? data : [] };
  }
  async function decide(id, decision, reply) {
    const c = cl(); if (!c) return { ok: false, reason: 'offline' };
    const { data, error } = await c.rpc('portal_request_decide', { p_id: id, p_decision: decision, p_reply: reply || null });
    if (error) return { ok: false, reason: error.code === '42501' ? 'forbidden' : error.code === 'P0002' ? 'missing' : 'invalid', message: error.message };
    return { ok: true, row: data };
  }
  /** the pictures' bytes, in the order of paths (null for one that did not read) */
  async function pictures(paths) {
    const c = cl(); const out = [];
    for (const p of Array.isArray(paths) ? paths : []) {
      if (!c || typeof p !== 'string' || !/^[0-9a-f-]{36}\/[\w.-]+\.(png|jpg|webp)$/i.test(p)) { out.push(null); continue; }
      try { const { data, error } = await c.storage.from(BUCKET).download(p); out.push(error || !data ? null : new Uint8Array(await data.arrayBuffer())); } catch (e) { out.push(null); }
    }
    return out;
  }
  window.IBPortalRequests = { list, decide, pictures, BUCKET };
})();
