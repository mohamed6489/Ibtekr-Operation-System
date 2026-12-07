// The e2e mock for the shipping companies (0237 — the shipping plan task 2): the table shipping_companies (read by members who see
// orders or accounts) and the admin's RPCs shipping_company_save / _delete / _order, with the same rules as the migration.
const ACCOUNTS = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'أوبريشن'];
const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/; const URL_RE = /^https:\/\/[^\s<>"']+$/;
const BOSTA = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };

export function shippingState(opts = {}) {
  return { rows: (opts.shippingCompanies || [BOSTA]).map((r) => ({ ...r })), inUse: new Set(opts.shippingInUse || []), seq: 0,
    track: (opts.tracking || []).map((r) => ({ link: null, note: null, carrier_state: null, stage_at: null, started_at: null, finished_at: null, tracking: null, ...r })) }; // 0236's order_tracking (task 3)
}

export function shippingRoute(c) {
  const { method, path, u, hasPerm, isAdmin, json, mock } = c; const S = mock.ship; if (!S) return null;
  // 0236 (task 3): order_tracking — read by whoever sees the orders (orders.view ≠ N); the server writes it
  if (path === '/rest/v1/order_tracking') {
    if (!u) return json(401, { code: '42501', message: 'permission denied' });
    if (method !== 'GET') return json(403, { code: '42501', message: 'permission denied' });
    return json(200, isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' ? S.track.map((r) => ({ ...r })) : []);
  }
  const table = path === '/rest/v1/shipping_companies';
  const rpc = /^\/rest\/v1\/rpc\/(shipping_company_save|shipping_company_delete|shipping_company_order)$/.exec(path);
  if (!table && !rpc) return null;
  const refuse = (status, code, message) => json(status, { code, details: null, hint: null, message });
  if (!u) return refuse(401, '42501', 'permission denied');
  const sorted = () => S.rows.slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  if (table) {
    if (method !== 'GET') return refuse(403, '42501', 'permission denied');
    const sees = isAdmin(u) || hasPerm(u, 'orders.view') !== 'N' || hasPerm(u, 'accounts.view') !== 'N';
    return json(200, sees ? sorted() : []);
  }
  if (!isAdmin(u)) return refuse(403, '42501', 'not allowed');
  const b = c.body() || {};
  if (rpc[1] === 'shipping_company_save') {
    const p = b.p || {}; const id = p.id ? String(p.id) : null;
    const name = String(p.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 40 || /[<>]/.test(name)) return refuse(400, '22023', 'invalid: name');
    const url = p.track_url ? String(p.track_url).trim() : null; if (url && (url.length > 300 || !URL_RE.test(url))) return refuse(400, '22023', 'invalid: track_url');
    const acc = p.account || 'حساب البنك'; if (!ACCOUNTS.includes(acc)) return refuse(400, '22023', 'invalid: account');
    const logo = p.logo || null; if (logo && (logo.length > 40000 || !LOGO_RE.test(logo))) return refuse(400, '22023', 'invalid: logo');
    if (S.rows.some((r) => r.name.trim().toLowerCase() === name.toLowerCase() && r.id !== id)) return refuse(409, '23505', 'invalid: name taken');
    const on = p.active !== false;
    if (!id) {
      const nid = 'c' + String(++S.seq).padStart(6, '0');
      S.rows.push({ id: nid, name, kind: 'manual', logo, track_url: url, account: acc, active: on, builtin: false, sort: S.rows.reduce((m, r) => Math.max(m, r.sort + 1), 0) });
      return json(200, nid);
    }
    const r = S.rows.find((x) => x.id === id); if (!r) return refuse(404, 'P0002', 'not found');
    Object.assign(r, { name, logo, track_url: url, account: acc, active: on });
    return json(200, id);
  }
  if (rpc[1] === 'shipping_company_delete') {
    const id = String(b.p_id || ''); const r = S.rows.find((x) => x.id === id); if (!r) return refuse(404, 'P0002', 'not found');
    if (r.builtin) return refuse(400, '22023', 'invalid: builtin');
    if (S.inUse.has(id)) return refuse(409, '23503', 'in_use');
    S.rows = S.rows.filter((x) => x.id !== id); return json(204, null);
  }
  const ids = Array.isArray(b.p_ids) ? b.p_ids : []; if (!ids.length) return refuse(400, '22023', 'invalid: ids');
  ids.forEach((id, i) => { const r = S.rows.find((x) => x.id === id); if (r) r.sort = i; });
  return json(204, null);
}
