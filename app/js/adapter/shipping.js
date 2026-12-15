// The shipping companies (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 2, decision 9; 0237).
// A row a company: its name, its logo (a small data: image), API (Bosta — built in) or by hand, its tracking link (https, with
// {tracking} where the number goes), the account its money lands in, on / off and its place. Members who see orders or accounts
// read the rows; the admin writes them by RPC only (shipping_company_save / _delete / _order). The old free list «شركات الشحن» in
// «القوائم والحالات» (settings.lists.shipping) is another thing and stays as it is (Safwat: «تفضل زي ما هي لوحدها»).
// Every write answers { ok, reason, message } and never throws. The «settings» live signal reads the rows again.
(function () {
  'use strict';
  const ACCOUNTS = Object.freeze(['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'حساب انستاباي', 'أوبريشن']); // = 0237's check (= block 02 ACCOUNTS)
  // the 11 shipping stages (= order_tracking.stage — 0236 / _shared/bosta.js STAGES); their shown names come from «القوائم والحالات › مراحل
  // الشحن» (IBSettings.statusLabel('ship', key) — decision 6); the last four with «اتسلّمت» end a shipment
  const STAGES = Object.freeze(['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled']);
  const STAGE_DONE = Object.freeze(['delivered', 'returned', 'lost', 'damaged', 'cancelled']);
  const stageName = (k) => { const S0 = window.IBSettings; return (S0 && S0.statusLabel ? quiet(() => S0.statusLabel('ship', k)) : null) || k; };
  const NAME_MIN = 2; const NAME_MAX = 40; const URL_MAX = 300; const LOGO_MAX = 40000;
  const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/; const URL_RE = /^https:\/\/[^\s<>"']+$/;
  const MESSAGES = { forbidden: 'ده للأدمن بس.', notfound: 'الشركة دي مابقتش موجودة — اتحدّثت القايمة قدامك.', exists: 'فيه شركة شحن بالاسم ده.',
    in_use: 'الشركة دي عليها شحنات — وقّفها بدل ما تمسحها.', builtin: 'بوسطة مربوطة بالسيستم — تقدر توقّفها بس.',
    name: 'اكتب اسم الشركة (من ' + NAME_MIN + ' لـ ' + NAME_MAX + ' حرف، من غير < أو >).', track_url: 'لينك التتبع لازم يبدأ بـ https:// ومن غير مسافات.',
    account: 'اختار الحساب من القايمة.', logo: 'اللوجو PNG أو JPG أو WebP بس.', network: 'تعذّر الحفظ — جرّب تاني.' };
  const no = (reason, message) => ({ ok: false, reason, message: message || MESSAGES[reason] || MESSAGES.network });
  const quiet = (fn) => { try { return fn(); } catch (e) { return undefined; } };
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const emit = () => quiet(() => document.dispatchEvent(new CustomEvent('ib:shipping')));
  const log = (action, id) => { const L = window.IBActivity; if (L && L.log) quiet(() => L.log('settings.ship.' + action, '', { entity: 'shipping_company', entity_id: id == null ? null : String(id) })); };

  let rows = []; let loaded = false; let loading = null;
  const shape = (r) => ({ id: String(r.id), name: String(r.name || ''), kind: r.kind === 'api' ? 'api' : 'manual', logo: typeof r.logo === 'string' && LOGO_RE.test(r.logo) ? r.logo : '',
    trackUrl: typeof r.track_url === 'string' && URL_RE.test(r.track_url) ? r.track_url : '', account: ACCOUNTS.includes(r.account) ? r.account : ACCOUNTS[0],
    active: r.active !== false, builtin: !!r.builtin, sort: Number(r.sort) || 0 });

  function load() {
    const cl = c(); if (!cl) return Promise.resolve(rows);
    if (loading) return loading;
    loading = (async () => {
      try {
        const { data, error } = await cl.from('shipping_companies').select('id, name, kind, logo, track_url, account, active, builtin, sort').order('sort').order('name');
        if (!error && Array.isArray(data)) { rows = data.map(shape); loaded = true; emit(); }
      } catch (e) { /* the last rows stay */ }
      loading = null; return rows;
    })();
    return loading;
  }
  const list = () => rows.slice();
  const active = () => rows.filter((r) => r.active);
  const get = (id) => rows.find((r) => r.id === id) || null;
  // the tracking link of a shipment: the company's link with the number in {tracking} (or at its end), else ''
  function linkOf(id, tracking) {
    const r = get(id); const t = String(tracking == null ? '' : tracking).trim();
    if (!r || !r.trackUrl || !t || !/^[0-9A-Za-z_-]{1,40}$/.test(t)) return '';
    return r.trackUrl.includes('{tracking}') ? r.trackUrl.split('{tracking}').join(encodeURIComponent(t)) : r.trackUrl;
  }
  // the page's check before the server's (the same rules as 0237)
  function check(input) {
    const name = String((input && input.name) || '').replace(/\s+/g, ' ').trim();
    if (name.length < NAME_MIN || name.length > NAME_MAX || /[<>]/.test(name)) return 'name';
    const url = String((input && input.trackUrl) || '').trim(); if (url && (url.length > URL_MAX || !URL_RE.test(url))) return 'track_url';
    if (input && input.account && !ACCOUNTS.includes(input.account)) return 'account';
    const logo = String((input && input.logo) || ''); if (logo && (logo.length > LOGO_MAX || !LOGO_RE.test(logo))) return 'logo';
    if (rows.some((r) => r.id !== (input && input.id) && r.name.trim().toLowerCase() === name.toLowerCase())) return 'exists';
    return null;
  }
  const failOf = (error) => {
    const code = String((error && error.code) || ''); const msg = String((error && error.message) || '');
    if (code === '42501') return no('forbidden'); if (code === 'P0002') return no('notfound'); if (code === '23505') return no('exists');
    if (code === '23503' || /in_use/.test(msg)) return no('in_use');
    const f = /invalid: (\w+)/.exec(msg); if (f) return no(f[1] === 'builtin' ? 'builtin' : f[1]);
    return no('network');
  };
  async function save(input) {
    const bad = check(input); if (bad) return no(bad);
    const cl = c(); if (!cl) return no('network');
    const p = { id: input.id || null, name: String(input.name).replace(/\s+/g, ' ').trim(), logo: input.logo || null, track_url: String(input.trackUrl || '').trim() || null,
      account: input.account || ACCOUNTS[0], active: input.active !== false };
    try {
      const { data, error } = await cl.rpc('shipping_company_save', { p }); if (error) return failOf(error);
      log(input.id ? 'edit' : 'add', data); await load(); return { ok: true, id: String(data) };
    } catch (e) { return no('network'); }
  }
  async function remove(id) {
    const r = get(id); if (r && r.builtin) return no('builtin');
    const cl = c(); if (!cl) return no('network');
    try { const { error } = await cl.rpc('shipping_company_delete', { p_id: String(id) }); if (error) return failOf(error); log('delete', id); await load(); return { ok: true }; } catch (e) { return no('network'); }
  }
  async function order(ids) {
    const cl = c(); if (!cl) return no('network');
    try { const { error } = await cl.rpc('shipping_company_order', { p_ids: ids.map(String) }); if (error) return failOf(error); await load(); return { ok: true }; } catch (e) { return no('network'); }
  }
  const setActive = (id, on) => { const r = get(id); return r ? save(Object.assign({}, r, { active: !!on })) : Promise.resolve(no('notfound')); };

  // the live signal: a change by another admin (or another tab) shows here
  quiet(() => { if (window.IBLive && window.IBLive.on) window.IBLive.on('settings', () => (loaded ? load() : null)); });

  window.IBShipping = { ACCOUNTS, STAGES, STAGE_DONE, stageName, NAME_MAX, URL_MAX, LOGO_MAX, MESSAGES, load, list, active, get, linkOf, check, save, remove, order, setActive, ready: () => loaded };
})();
