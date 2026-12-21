// IBMakerAddresses — «عناوين المبتكر» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-maker-addresses.md; 0281 vendor_addresses).
// A maker has more than one pickup address; each may be registered on Bosta as a pickup location.
//   load({ quiet })            every address (the table is small; RLS: vendors.view)
//   of(vendorId)               a maker's addresses (the store / Dokan one first, then by date)
//   canEdit()                  the admin or vendors.edit F / P (the contact rule)
//   add(vendorId, input, opts) a row here (input: { name, first, last, phone, address, landmark, state, stateName, district,
//                              districtName, building, floor, apartment, store }); opts.bosta → registered on Bosta right after
//   update(id, input)          a row not on Bosta: written here; a row on Bosta: woo-sync vendor_address_update (Bosta first)
//   remove(id)                 not on Bosta: deleted here; on Bosta: woo-sync vendor_address_delete (Bosta, then the row)
//   toBosta(id)                woo-sync vendor_address_bosta — the row becomes a Bosta pickup location
//   link(vendorId, bostaId)    woo-sync vendor_address_link — a location already on Bosta becomes the maker's row
//   linked()                   Set of the Bosta ids any maker has
//   textOf(row)                the address in one line
//   stateName(code)            a Dokan address's governorate code («EG-25») by the site's own name for it (woo_states)
// Every write answers { ok, reason, field, message, row }. Writes are logged as vendor.address.* (ids and outcomes — no address).
(function () {
  'use strict';
  const COLS = 'id, vendor_id, name, first_name, last_name, phone, state, state_name, district, district_name, first_line, second_line, building, floor, apartment, is_store, bosta_id, bosta_at, created_at, updated_at';
  const c = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const uid = () => { const s = window.IBAuth && window.IBAuth.session(); return (s && s.user && s.user.id) || null; };
  let rows = []; let state = 'idle'; let loading = null;
  const emit = (detail) => { try { window.dispatchEvent(new CustomEvent('ib:maker-addresses', { detail: detail || {} })); } catch (e) { /* no DOM */ } };
  const log = (action, value) => { try { const K = window.IBKit; if (K && K.logEvent) K.logEvent(action, value); } catch (e) { /* the log never stops a write */ } };
  const str = (v) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  const phoneOf = (v) => str(v).replace(/[\s-]/g, '').replace(/^\+?20/, '0').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

  async function load(opts) {
    const cl = c(); if (!cl || !uid()) return rows;
    if (loading) return loading;
    if (!(opts && opts.quiet)) state = 'loading';
    loading = (async () => {
      try {
        const { data, error } = await cl.from('vendor_addresses').select(COLS).order('created_at', { ascending: true }).limit(2000);
        if (error) { if (!(opts && opts.quiet)) state = 'error'; return rows; }
        rows = (data || []).map(shape); state = 'ready'; emit({});
        return rows;
      } finally { loading = null; }
    })();
    return loading;
  }
  function shape(r) {
    return { id: r.id, vendorId: r.vendor_id, name: r.name, first: r.first_name, last: r.last_name, phone: r.phone, state: r.state, stateName: r.state_name || '', district: r.district, districtName: r.district_name || '',
      address: r.first_line, landmark: r.second_line || '', building: r.building || '', floor: r.floor || '', apartment: r.apartment || '', store: r.is_store === true,
      bostaId: r.bosta_id || null, bostaAt: r.bosta_at || null, createdAt: r.created_at };
  }
  const of = (vendorId) => rows.filter((r) => r.vendorId === vendorId).sort((a, b) => (b.store ? 1 : 0) - (a.store ? 1 : 0) || String(a.createdAt).localeCompare(String(b.createdAt)));
  const get = (id) => rows.find((r) => r.id === id) || null;
  const linked = () => new Set(rows.map((r) => r.bostaId).filter(Boolean));
  function canEdit() { const D = window.IBDirectory; try { const p = D && D.perm ? D.perm('vendors.edit') : 'N'; return p === 'F' || p === 'P'; } catch (e) { return false; } }
  function textOf(r) { if (!r) return ''; const bits = [r.address, r.building ? 'عمارة ' + r.building : '', r.floor ? 'الدور ' + r.floor : '', r.apartment ? 'شقة ' + r.apartment : '', r.districtName, r.stateName].filter(Boolean); return bits.join('، ') + (r.landmark ? ' — ' + r.landmark : ''); }

  // the page's input → the row's columns, or { field } (the same floor as the server's makerAddressOf)
  function columns(i) {
    const name = str(i.name); if (name.length < 2 || name.length > 60 || /[<>]/.test(name)) return { field: 'name' };
    const first = str(i.first); if (!first || first.length > 40 || /[<>]/.test(first)) return { field: 'first' };
    const last = str(i.last); if (!last || last.length > 40 || /[<>]/.test(last)) return { field: 'last' };
    const phone = phoneOf(i.phone); if (!/^01[0125][0-9]{8}$/.test(phone)) return { field: 'phone' };
    const address = str(i.address); if (address.length <= 5 || address.length > 200 || /[<>]/.test(address)) return { field: 'address' };
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(String(i.state || ''))) return { field: 'state' };
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(String(i.district || ''))) return { field: 'district' };
    const opt = (k, n) => { const v = str(i[k]); if (v.length > n || /[<>]/.test(v)) return undefined; return v || null; };
    const land = opt('landmark', 200); if (land === undefined) return { field: 'landmark' };
    const out = { name, first_name: first, last_name: last, phone, state: i.state, state_name: str(i.stateName).slice(0, 60) || null, district: i.district, district_name: str(i.districtName).slice(0, 80) || null, first_line: address, second_line: land };
    for (const k of ['building', 'floor', 'apartment']) { const v = opt(k, 20); if (v === undefined) return { field: k }; out[k] = v; }
    return { ok: out };
  }
  const fail = (reason, extra) => Object.assign({ ok: false, reason }, extra || {});
  async function syncCall(body) {
    const cl = c(); if (!cl || !uid()) return { status: -1 };
    try {
      const r = await cl.functions.invoke('woo-sync', { body });
      if (!r.error) return { data: r.data, status: 0 };
      let j = null; try { j = r.error.context && r.error.context.json ? await r.error.context.json() : null; } catch (e) { j = null; }
      return { status: (r.error.context && r.error.context.status) || 500, body: j && typeof j === 'object' ? j : {} };
    } catch (e) { return { status: -1 }; }
  }
  const syncFail = (r) => r.status === -1 ? fail('network') : r.status === 401 ? fail('forbidden') : fail((r.body && r.body.error) || 'refused', { field: r.body && r.body.field, message: r.body && r.body.message });

  async function add(vendorId, input, opts) {
    const cl = c(); if (!cl || !uid()) return fail('network');
    const col = columns(input || {}); if (col.field) return fail('invalid', { field: col.field });
    const row = Object.assign({ vendor_id: vendorId, is_store: !!(input && input.store) }, col.ok);
    const { data, error } = await cl.from('vendor_addresses').insert(row).select(COLS).single();
    if (error) return fail(error.code === '42501' ? 'forbidden' : error.code === '23505' ? 'store_taken' : 'invalid');
    const r = shape(data); rows.push(r); emit({ id: r.id }); log('vendor.address.add', vendorId + ':' + r.id);
    if (opts && opts.bosta) { const b = await toBosta(r.id); return Object.assign({ ok: true, row: get(r.id) || r, bosta: b }); }
    return { ok: true, row: r };
  }
  async function update(id, input) {
    const cur = get(id); if (!cur) return fail('missing');
    const col = columns(input || {}); if (col.field) return fail('invalid', { field: col.field });
    if (cur.bostaId) {
      const r = await syncCall({ action: 'vendor_address_update', id, name: col.ok.name, first: col.ok.first_name, last: col.ok.last_name, phone: col.ok.phone, address: col.ok.first_line,
        state: col.ok.state, district: col.ok.district, building: col.ok.building || '', floor: col.ok.floor || '', apartment: col.ok.apartment || '', landmark: col.ok.second_line || '' });
      if (r.status) return syncFail(r);
      const nr = shape(r.data.row); Object.assign(cur, nr); emit({ id }); log('vendor.address.edit', cur.vendorId + ':' + id + ':bosta');
      return { ok: true, row: cur };
    }
    const cl = c(); if (!cl) return fail('network');
    const { data, error } = await cl.from('vendor_addresses').update(col.ok).eq('id', id).select(COLS).maybeSingle();
    if (error || !data) return fail(error && error.code === '42501' ? 'forbidden' : 'invalid');
    Object.assign(cur, shape(data)); emit({ id }); log('vendor.address.edit', cur.vendorId + ':' + id);
    return { ok: true, row: cur };
  }
  async function remove(id) {
    const cur = get(id); if (!cur) return fail('missing');
    if (cur.bostaId) {
      const r = await syncCall({ action: 'vendor_address_delete', id });
      if (r.status) return syncFail(r);
    } else {
      const cl = c(); if (!cl) return fail('network');
      const { data, error } = await cl.from('vendor_addresses').delete().eq('id', id).select('id');
      if (error || !data || !data.length) return fail(error && error.code === '42501' ? 'forbidden' : 'invalid');
    }
    rows = rows.filter((r) => r.id !== id); emit({ id }); log('vendor.address.delete', cur.vendorId + ':' + id + (cur.bostaId ? ':bosta' : ''));
    return { ok: true };
  }
  async function toBosta(id) {
    const cur = get(id); if (!cur) return fail('missing');
    const r = await syncCall({ action: 'vendor_address_bosta', id });
    if (r.status) return syncFail(r);
    cur.bostaId = r.data.bosta_id; cur.bostaAt = new Date().toISOString(); emit({ id }); log('vendor.address.bosta', cur.vendorId + ':' + id);
    load({ quiet: true });
    return { ok: true, row: cur };
  }
  // the makers' locations on Bosta (woo-sync vendor_address_locations — never the warehouse or the pickup settings)
  async function bostaLocations() {
    const r = await syncCall({ action: 'vendor_address_locations' });
    if (r.status) return syncFail(r);
    return { ok: true, locations: Array.isArray(r.data.locations) ? r.data.locations : [] };
  }
  async function link(vendorId, bostaId) {
    const r = await syncCall({ action: 'vendor_address_link', vendor_id: vendorId, bosta_id: bostaId });
    if (r.status) return syncFail(r);
    const nr = shape(r.data.row); rows.push(nr); emit({ id: nr.id }); log('vendor.address.link', vendorId + ':' + nr.id);
    return { ok: true, row: nr };
  }

  // decision 10 (Safwat 21 Dec «خلي المحافظة تبان بالاسم»): the Dokan address keeps the governorate as the site's code («EG-25»); it is
  // shown by the site's own name for it (woo_states — what the orders and the customers show, read once a session), else as it is
  let stateNames = new Map(); let namesAsked = false;
  function stateName(code) {
    const k = str(code); if (!k) return '';
    if (!namesAsked) { namesAsked = true; const cl = c(); if (cl) Promise.resolve(cl.from('woo_states').select('code, name')).then((res) => { const d = res && !res.error && Array.isArray(res.data) ? res.data : []; d.forEach((x) => { const a = str(x && x.code); const n = str(x && x.name); if (a && n) stateNames.set(a, n); }); if (stateNames.size) emit({ names: true }); }, () => {}); }
    return stateNames.get(k) || k;
  }

  window.IBMakerAddresses = { load, of, get, add, update, remove, toBosta, link, bostaLocations, linked, canEdit, textOf, columns, stateName, state: () => state, all: () => rows.slice() };
})();
