// «اعمل تصميمك» › the team's own tabs (0349) emulated for design-mock.mjs — not a test file itself. The rows (design-site.mjs puts them
// there) are handed over in the shape of design_setup(); the writes follow the RPCs' answers. Every write is kept in mock.design.calls as
// the page sent it, and a file sent to design-lib in mock.design.lib. Nothing here reads the disk: the comments' copy runs it in a page.

export const DESIGN = 'https://design.ibtekr.club', SITE = 'https://ibtekr.club/wp-content/uploads/design/';
export const DEFAULTS = { on: true, en: true, btn_ar: 'ابدأ التصميم', btn_en: 'Start designing', types: ['JPG', 'PNG', 'WebP'], mb: 20, sharp: 'normal', warn: { weak: 'tell', hole: 'stop', same: 'tell', out: 'tell', over: 'tell' }, sure_ar: 'راجعت التصميم، والكلام مكتوب صح', sure_en: 'I’ve checked my design, and the words are spelled right',
  review: 'all', late_h: 24, edits: 'both', agree: true, link_days: 7, nudge_days: 3, giveup_days: 5, after: 'deposit', dep: 50, file_min: 60, drafts_days: 30, originals_days: 90, say: { ok: true, printed: true }, chan: { wa: true, mail: true },
  can: { review: { cs: ['manager', 'employee'], ops: ['manager', 'employee'], designer: ['manager', 'employee'], vendors_followup: ['manager', 'employee'] }, products: { ops: ['manager', 'employee'], designer: ['manager', 'employee'] }, library: { designer: ['manager', 'employee'] } } };
const RULES = ['on', 'en', 'btn_ar', 'btn_en', 'types', 'mb', 'sharp', 'warn', 'sure_ar', 'sure_en'];
export const PRODUCTS = [['mug', 'المج السحري', 'Magic mug', 420], ['tee', 'تيشيرت مطبوع', 'Printed t-shirt', 390], ['cush', 'خدادية بالاسم', 'Name cushion', 450], ['book', 'كتاب حكايتي', 'My story book', 650], ['cal', 'نتيجة حائط', 'Wall calendar', 380], ['puz', 'بازل صورتك', 'Photo puzzle', 350], ['coast', 'كوسترات', 'Coasters', 300], ['wood', 'لوح محفور', 'Engraved board', 520]];

const nameOf = (id, i) => PRODUCTS.find((_, n) => 9201 + n === id)?.[i];

/** What the page is given: design_setup(). */
export function setupOf(mock) {
  const S = mock.design, T = S.setup; if (!T) return { products: [], templates: [], occasions: [], fonts: [], rules: {} };
  return { products: T.design_products.filter((p) => !p.gone).map((p, i) => { const m = mock.products.find((x) => x.id === p.product_id) || {}, a = mock.products.find((x) => x.id === p.product_id + 1000) || {}; return { ...p, name: a.name || m.name, name_site_en: m.name, sku: m.sku, price: m.price, regular: m.regular_price, type: m.type, image: m.image_url, maker: 'Art Craft', maker_id: m.vendor_id, permalink: m.permalink, permalink_ar: a.permalink, site: m.status, photos_site: [], attrs: m.attrs, made: p.active ? 40 - i * 9 : 0, sold: p.active ? 14 - i * 4 : 0, areas: T.design_areas.filter((x) => x.design_product_id === p.id), templates: T.design_product_templates.filter((l) => l.design_product_id === p.id && l.active && !T.design_templates.find((t) => t.id === l.template_id)?.gone && !T.design_templates.find((t) => t.id === l.template_id)?.page).map((l) => l.template_id), drawn: T.design_product_templates.filter((l) => l.design_product_id === p.id).map((l) => T.design_templates.find((t) => t.id === l.template_id)).filter((t) => t?.page).map((t) => ({ ...t, artwork: undefined, artwork_over: undefined, art: !!t.artwork, over: !!t.artwork_over, at: t.updated_at })) }; }),
    templates: T.design_templates.filter((t) => !t.gone && !t.page).map((t) => ({ id: t.id, name_ar: t.name_ar, name_en: t.name_en, occasions: t.occasions, bg: t.bg, elements: t.elements, pinned: t.pinned, archived: t.archived, w_mm: t.w_mm, h_mm: t.h_mm, size_w: t.size_w, size_h: t.size_h, position: t.position, at: t.updated_at, art: !!t.artwork, over: !!t.artwork_over, used: t.used_count || 0 })),
    occasions: T.design_occasions, fonts: T.design_fonts.filter((f) => !f.gone), rules: Object.fromEntries(RULES.map((k) => [k, S.all[k]])) };
}

export function setupRoute({ fn, b, u, isAdmin, json, mock }) {
  const S = mock.design, T = S.setup, may = (k) => isAdmin(u) || S.all?.can?.[k]?.[u.role_id]?.includes(u.level || 'employee'), denied = () => json(403, { code: '42501', message: 'denied', details: null, hint: null }), ok = (x) => json(200, { ok: true, ...x }), no = (reason, x) => json(200, { ok: false, reason, ...x }), now = () => new Date().toISOString();
  if (!/^design_(setup|settings_all|settings_save|numbers|space|product_save|product_set|template_save|template_set|occasion_save|occasion_drop|library_order|font_add|font_set)$/.test(fn)) return null;
  if (!T) return fn === 'design_setup' ? (isAdmin(u) ? json(200, setupOf(mock)) : denied()) : denied();
  if (['design_settings_all', 'design_settings_save', 'design_numbers', 'design_space'].includes(fn)) {
    if (!isAdmin(u)) return fn === 'design_settings_all' ? json(200, null) : denied();
    if (fn === 'design_settings_all') return json(200, S.all);
    if (fn === 'design_settings_save') { Object.assign(S.all, b.p); Object.assign(S.cfg, Object.fromEntries(Object.keys(S.cfg).map((k) => [k, S.all[k]]))); return ok({ data: S.all }); }
    if (fn === 'design_space') return json(200, { designs: 2.4e9, 'design-print': 9.1e8, 'design-lib': 6e7, limit_mb: 102400 });
    return json(200, { ...S.stats, products: Object.fromEntries(T.design_products.filter((p) => p.active).map((p, i) => [p.id, { made: 40 - i * 9, sold: 14 - i * 4, sales: 5600 - i * 1700 }])), templates: Object.fromEntries(T.design_templates.slice(0, 6).map((t, i) => [t.id, 20 - i * 3])) });
  }
  if (fn === 'design_setup') return may('products') || may('library') ? json(200, setupOf(mock)) : denied();
  if (!may(/product/.test(fn) ? 'products' : 'library')) return denied();
  if (fn === 'design_product_save') {
    const p = b.p, m = mock.products.find((x) => x.id === Number(p.product_id)); if (!m) return no('product');
    let r = T.design_products.find((x) => x.product_id === Number(p.product_id) && !x.gone); if (!r) { r = { id: 'c1000000-0000-4000-8000-0000000000' + (10 + T.design_products.length), product_id: Number(p.product_id), name_buttons: [] }; T.design_products.push(r); }
    const { areas, templates, product_id: _, active, ...rest } = p; Object.assign(r, rest); const missing = (areas || []).some((a) => !a.off && !(a.w_mm > 0 && a.h_mm > 0)) ? ['size'] : []; r.active = !!active && !missing.length;
    T.design_areas = T.design_areas.filter((a) => a.design_product_id !== r.id).concat((areas || []).map((a, i) => ({ id: 'a2000000-0000-4000-8000-' + String(r.product_id).padStart(8, '0') + String(1000 + i), design_product_id: r.id, position: i, clip: 'rect', ...a })));
    T.design_product_templates = T.design_product_templates.filter((l) => l.design_product_id !== r.id).concat((templates || []).map((t) => ({ design_product_id: r.id, template_id: t, active: true })));
    return ok({ id: r.id, active: r.active, missing });
  }
  if (fn === 'design_product_set') { const r = T.design_products.find((x) => x.id === b.p_id && !x.gone); if (!r) return no('product'); if (b.p_what === 'drop') { r.gone = true; r.active = false; } else r.active = b.p_what === 'on'; return ok(); }
  if (fn === 'design_template_save') {
    const p = b.p; let t = p.id && T.design_templates.find((x) => x.id === p.id && !x.gone); if (p.id && !t) return no('template');
    if (!t) { t = { id: 't-' + (T.design_templates.length + 1), elements: [], position: -1, used_count: 0, archived: true }; T.design_templates.push(t); }
    Object.assign(t, { name_ar: p.name_ar, name_en: p.name_en, occasions: p.occasions || t.occasions, pinned: !!p.pinned, archived: !p.on, updated_at: now() }); if (p.doc) Object.assign(t, { elements: p.doc.objs, w_mm: p.doc.w, h_mm: p.doc.h, bg: p.doc.bg });
    if (p.art?.path) Object.assign(t, { artwork: `<image href="design-lib:${p.art.path}" width="${p.art.w}" height="${p.art.h}"/>`, artwork_over: null, size_w: p.art.w, size_h: p.art.h }); else if (p.art?.from) { const o = T.design_templates.find((x) => x.id === p.art.from); Object.assign(t, { artwork: o.artwork, artwork_over: o.artwork_over, size_w: o.size_w, size_h: o.size_h }); } else if (p.art && !('over' in p.art)) Object.assign(t, { artwork: null, artwork_over: null });
    if (typeof p.art?.over === 'boolean' && !t.artwork !== !t.artwork_over) Object.assign(t, p.art.over ? { artwork: null, artwork_over: t.artwork_over || t.artwork } : { artwork: t.artwork || t.artwork_over, artwork_over: null });
    if (p.products) T.design_product_templates = T.design_product_templates.filter((l) => l.template_id !== t.id).concat(p.products.map((d) => ({ design_product_id: d, template_id: t.id, active: true })));
    return ok({ id: t.id });
  }
  if (fn === 'design_template_set') { const t = T.design_templates.find((x) => x.id === b.p_id); if (!t) return no('template'); if (b.p_what === 'drop') t.gone = true; else if (/pin/.test(b.p_what)) t.pinned = b.p_what === 'pin'; else t.archived = b.p_what === 'off'; return ok(); }
  if (fn === 'design_occasion_save') { const p = b.p; if (T.design_occasions.some((o) => o.name_ar === p.name_ar && o.slug !== p.slug)) return no('taken'); let o = p.slug && T.design_occasions.find((x) => x.slug === p.slug); if (!o) { o = { slug: 'o-' + (T.design_occasions.length + 1), active: true, position: 99 }; T.design_occasions.push(o); } Object.assign(o, { name_ar: p.name_ar, name_en: p.name_en, starts_on: p.starts_on, ends_on: p.ends_on }); return ok({ slug: o.slug }); }
  if (fn === 'design_occasion_drop') { if (T.design_templates.some((t) => !t.gone && (t.occasions || []).includes(b.p_slug))) return no('used'); T.design_occasions = T.design_occasions.filter((o) => o.slug !== b.p_slug); return ok(); }
  if (fn === 'design_library_order') { const [l, k] = b.p_what === 'fonts' ? [T.design_fonts, 'slug'] : b.p_what === 'occasions' ? [T.design_occasions, 'slug'] : [T.design_templates, 'id']; l.sort((x, y) => b.p_ids.indexOf(x[k]) - b.p_ids.indexOf(y[k])); return ok(); }
  if (fn === 'design_font_add') { const p = b.p; if (T.design_fonts.some((f) => !f.gone && f.family.toLowerCase() === p.family.toLowerCase())) return no('taken'); T.design_fonts.push({ slug: 'f-' + (T.design_fonts.length + 1), name_ar: p.name, name_en: p.family, family: p.family, weight: p.weight, file_path: p.path, source: p.source, latin: p.latin, active: true, is_default: false }); return ok({ slug: 'f-' + T.design_fonts.length }); }
  const f = T.design_fonts.find((x) => x.slug === b.p_slug); if (!f) return no('font'); if (f.is_default && ['off', 'drop'].includes(b.p_what)) return no('default');
  if (b.p_what === 'default') T.design_fonts.forEach((x) => { x.is_default = x === f; if (x === f) x.active = true; }); else if (b.p_what === 'drop') f.gone = true; else f.active = b.p_what === 'on'; return ok();
}
