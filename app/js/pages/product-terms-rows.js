// صفوف شاشة الكلمات (SF-040 §2): الكلمة · لونها · عدد المنتجات · «مالهاش عربي» · «شبه بعض».
// المنطق هنا نقي ومفصول عن الـDOM، عشان الحراس يختبروه من غير متصفح.
/**
 * @param {Array} list صفوف `shop_terms_list()`
 * @param {{ taxonomy?: string, q?: string }} [opts]
 * @returns {Array<{ id: number, taxonomy: string, name: string, name_ar: string, color: string|null,
 *   uses: number, no_ar: boolean, similar: boolean, similar_key: number|null }>}
 */
export function rowsOf(list, opts = {}) {
  const rows = (Array.isArray(list) ? list : [])
    .filter((t) => !opts.taxonomy || t.taxonomy === opts.taxonomy)
    .filter((t) => {
      const q = String(opts.q || '').trim().toLowerCase();
      if (!q) return true;
      return String(t.name_en || '').toLowerCase().includes(q) || String(t.name_ar || '').includes(q);
    })
    .map((t) => ({
      id: Number(t.id),
      taxonomy: String(t.taxonomy || ''),
      name: String(t.name_en || ''),
      name_ar: String(t.name_ar || ''),
      color: t.color || null,
      uses: Number(t.uses) || 0,
      // «مالهاش عربي» = الاسم العربي فاضي أو هو هو الإنجليزي (كلمة اتكتبت مرة واحدة)
      no_ar: !String(t.name_ar || '').trim() || String(t.name_ar).trim() === String(t.name_en || '').trim(),
      similar: t.similar_key != null,
      similar_key: t.similar_key == null ? null : Number(t.similar_key),
    }));
  return rows.sort((a, b) => (a.taxonomy === b.taxonomy ? a.id - b.id : a.taxonomy < b.taxonomy ? -1 : 1));
}

/** عدّاد الشاشة: كام كلمة، وكام واحدة مالهاش عربي، وكام شبه بعض — بالأرقام اللي الشاشة بتعرضها. */
export function countsOf(rows) {
  const all = Array.isArray(rows) ? rows : [];
  return {
    terms: all.length,
    no_ar: all.filter((r) => r.no_ar).length,
    similar: all.filter((r) => r.similar).length,
    used: all.filter((r) => r.uses > 0).length,
  };
}
