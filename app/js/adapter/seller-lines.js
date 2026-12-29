// IBSellerLines — «البائع الذكي»: the line the seller says about each product (0310; docs/superpowers/plans/2026-12-26-smart-seller.md task 1).
// Read under its RLS (an editor of «تخيّل» or anyone who sees the products); written through the RPCs only (seller_lines_put /
// seller_line_delete — imagine_can_edit). Every line kept with the fingerprint of the facts it speaks of (IBSellerLine.basisOf), so a line
// whose product changed is shown «محتاج مراجعة» and never said.
(function () {
  'use strict';
  const cl = () => (window.IBSupabase && window.IBSupabase.client) || null;
  const COLS = 'product_id, ar, en, source, basis, updated_at';
  const no = (reason, message, extra) => Object.assign({ ok: false, reason, message }, extra || {});
  const missing = (e) => !!e && (['42P01', 'PGRST205', '42883', 'PGRST202'].includes(String(e.code || '')));
  function refusal(e) {
    if (!e) return no('error', 'الحفظ ماتمش — جرّب تاني.');
    if (e.code === '42501') return no('forbidden', 'تعديل كلام البائع الذكي لنفس ناس «تخيّل» بس.');
    if (e.code === '22023') return no('invalid', 'الكلام من 1 لـ 600 حرف بالعربي، والإنجليزي لحد 600، من غير < >.');
    if (missing(e)) return no('not_ready', 'كلام البائع الذكي لسه مااتفعّلش على السيرفر.');
    return no('error', 'الحفظ ماتمش — جرّب تاني.');
  }
  const can = () => !!(window.IBImagineData && window.IBImagineData.can && window.IBImagineData.can() === true);
  const cache = new Map(); // product id → row | null (read, none)

  /** One product's line: { ok, row } (row null = none yet); reason not_ready before 0310. */
  async function get(id, fresh) {
    const n = Number(id); if (!Number.isInteger(n) || n <= 0) return no('invalid', 'منتج مش معروف.');
    if (!fresh && cache.has(n)) return { ok: true, row: cache.get(n) };
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { data, error } = await c.from('product_seller_lines').select(COLS).eq('product_id', n).maybeSingle();
    if (error) return refusal(error);
    cache.set(n, data || null); return { ok: true, row: data || null };
  }
  /** Many products' lines at once (≤ 1000 ids a call): { ok, rows: Map id → row }. */
  async function many(ids) {
    const list = [...new Set((ids || []).map(Number).filter((x) => Number.isInteger(x) && x > 0))];
    const out = new Map(); const c = cl(); if (!c) return no('network', 'مش متصل.');
    for (let i = 0; i < list.length; i += 1000) {
      const { data, error } = await c.from('product_seller_lines').select(COLS).in('product_id', list.slice(i, i + 1000));
      if (error) return refusal(error);
      for (const r of data || []) { out.set(Number(r.product_id), r); cache.set(Number(r.product_id), r); }
    }
    return { ok: true, rows: out };
  }
  /** A member's own words for one product (source «manual»), kept with the fingerprint of the product's facts now. */
  async function save(id, text, facts) {
    const ar = String((text && text.ar) || '').trim(); const en = String((text && text.en) || '').trim();
    if (!ar || ar.length > 600 || en.length > 600 || /[<>]/.test(ar + en)) return refusal({ code: '22023' });
    return put([{ id: Number(id), ar, en: en || null, source: 'manual', basis: window.IBSellerLine.basisOf(facts) }], true);
  }
  /** rows = [{ id, ar, en?, source, basis? }] — 500 a call; { ok, saved, kept, missing } summed over the calls. */
  async function put(rows, over) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const sum = { ok: true, saved: 0, kept: 0, missing: [] };
    for (let i = 0; i < rows.length; i += 500) {
      const { data, error } = await c.rpc('seller_lines_put', { p_rows: rows.slice(i, i + 500), p_over: !!over });
      if (error) return Object.assign(refusal(error), { saved: sum.saved });
      sum.saved += Number(data && data.saved) || 0; sum.kept += Number(data && data.kept) || 0; sum.missing = sum.missing.concat((data && data.missing) || []);
    }
    rows.forEach((r) => cache.delete(Number(r.id)));
    if (window.IBActivity && window.IBActivity.log) window.IBActivity.log('product.seller.lines', null, null, String(sum.saved));
    return sum;
  }
  /** The product's kept line taken off — the seller falls back to the line from its data. */
  async function remove(id) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { error } = await c.rpc('seller_line_delete', { p_id: Number(id) });
    if (error) return refusal(error);
    cache.delete(Number(id)); return { ok: true };
  }
  /** Every kept line (the page's «كلام المنتجات»): { ok, rows: [row] } — read 1000 at a time under the table's RLS. */
  async function all() {
    const c = cl(); if (!c) return no('network', 'مش متصل.'); const out = [];
    for (let from = 0; from < 50000; from += 1000) {
      const { data, error } = await c.from('product_seller_lines').select(COLS).order('product_id').range(from, from + 999);
      if (error) return refusal(error);
      for (const r of data || []) { out.push(r); cache.set(Number(r.product_id), r); }
      if (!data || data.length < 1000) break;
    }
    return { ok: true, rows: out };
  }

  // the seller's settings (the row «seller» — 0311): read by an editor of «تخيّل» or anyone who sees the products, written by an editor
  const setRefusal = (e) => {
    if (e && e.code === '42501') return no('forbidden', 'إعدادات البائع الذكي لنفس ناس «تخيّل» بس.');
    if (e && e.code === '22023') return no('invalid', 'فيه خانة مش مظبوطة — الكلام من غير < >، ولينك «تخيّل» يبدأ بـ https://.');
    if (missing(e)) return no('not_ready', 'صفحة البائع الذكي لسه مااتفعّلتش على السيرفر.');
    return no('error', 'الحفظ ماتمش — جرّب تاني.');
  };
  /** { ok, data (the saved row, raw), canEdit, at } */
  async function settings() {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const { data, error } = await c.rpc('seller_settings');
    if (error) return setRefusal(error);
    if (!data) return no('forbidden', 'الصفحة دي مش من صلاحياتك.');
    return { ok: true, data: data.data || {}, canEdit: data.can_edit === true, at: data.updated_at || null };
  }
  /** The whole row written (the page sends what it has — IBSellerSay.clean reads it back the same on the server). */
  async function settingsSet(row, at) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    // `p_at` is the updated_at the page read (0326 — «حد تاني عدّل»): a different row answers IBSTL and nothing is written
    const { data, error } = await c.rpc('seller_settings_set', { p: row, p_at: at || null });
    if (error) {
      if (String(error.code || '') === '40001' || /IBSTL/.test(String(error.message || ''))) return no('stale', 'حد تاني غيّر الكلام — اتحدّث قدامك.');
      return setRefusal(error);
    }
    return { ok: true, data: (data && data.data) || {}, canEdit: !!(data && data.can_edit), at: (data && data.updated_at) || null };
  }
  /** The English of the lines the page changed (Safwat 28 Dec — seller-words-0326-review §5b): one call, the light model, and the
   *  server answers only the lines whose blank survived the translation. Nothing is written here — the page saves both languages. */
  async function words(items) {
    const c = cl(); if (!c) return no('network', 'مش متصل.');
    const list = (Array.isArray(items) ? items : []).filter((x) => x && x.ar).slice(0, 20);
    if (!list.length) return { ok: true, items: [] };
    try {
      const { data, error } = await c.functions.invoke('ai-content', { body: { action: 'seller_words', items: list } });
      if (error) return no('failed', 'الترجمة ماتمتش — العربي هيتحفظ لوحده.');
      const r = data || {};
      if (r.error) return no('failed', r.error === 'busy' ? 'الموديل مشغول — جرّب بعد شوية' : 'الترجمة ماتمتش — العربي هيتحفظ لوحده');
      return { ok: true, items: Array.isArray(r.items) ? r.items : [] };
    } catch (e) { return no('network', 'مش متصل.'); }
  }
  window.IBSellerLines = { get, many, all, save, put, remove, can, settings, settingsSet, words };
})();
