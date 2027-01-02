// منطق الاختيارات والتركيبات (SF-041 §2) — نقي، من غير DOM، عشان الحراس يختبروه من غير متصفح.
// الخصايص بتيجي من شاشة الكلمات (`shop_terms_list`)، والتركيبات بتتولد منها، واللي بيتحفظ هو نفس شكل
// `variations_add` في `product_save` (0488: `{ options, regular_price, sale_price, sku, picture }`).

/** حاصل ضرب الخصايص المختارة: كل تركيبة = خيار واحد من كل خاصية. `only` = تركيبات محددة بالاسم. */
export function buildVariations(attrs, only) {
  const picked = (Array.isArray(attrs) ? attrs : []).filter((a) =>
    a && a.key && Array.isArray(a.values) && a.values.length
  );
  if (!picked.length) return [];
  const keys = picked.map((a) => String(a.key));
  if (new Set(keys).size !== keys.length) return []; // خاصية مرتين = تركيبات مكررة
  let rows = [{}];
  for (const a of picked) {
    const next = [];
    for (const row of rows) for (const v of a.values) next.push({ ...row, [a.key]: String(v) });
    rows = next;
    if (rows.length > 100) return []; // سقف `variationsOf` في 0488: 100
  }
  if (Array.isArray(only) && only.length) {
    const want = new Set(only.map((o) => JSON.stringify(sortKeys(o))));
    rows = rows.filter((r) => want.has(JSON.stringify(sortKeys(r))));
  }
  // تركيبة جديدة بتبدأ **مش شغّالة**: صف من غير سعر ولا SKU مايتنشرش على الموقع من غير ما التاجر يقرر.
  return rows.map((r) => ({
    options: sortKeys(r),
    regular_price: '',
    sale_price: '',
    sku: '',
    picture: '',
    is_on: false,
  }));
}

const sortKeys = (o) => Object.fromEntries(Object.keys(o || {}).sort().map((k) => [k, o[k]]));

/** تعديل جماعي لعمود: القيمة بتتحط على الصفوف المختارة (أو الكل)، والمفتاح واحد من أعمدة الجدول. */
export const BULK = ['regular_price', 'sale_price', 'sku', 'picture', 'is_on'];
/** كلام أعمدة الجدول — نفس الكلمة في العنوان وفي قايمة التعديل الجماعي، عشان التاجر مايشوفش `regular_price`. */
export const FIELD_WORDS = {
  regular_price: { ar: 'السعر', en: 'Price' },
  sale_price: { ar: 'الخصم', en: 'Discount' },
  sku: { ar: 'SKU', en: 'SKU' },
  picture: { ar: 'صورة', en: 'Picture' },
  is_on: { ar: 'شغّالة', en: 'On' },
};
export function fieldLabel(field, lang) {
  const one = FIELD_WORDS[String(field || '')];
  return one ? one[lang === 'ar' ? 'ar' : 'en'] : String(field || '');
}
export function applyBulk(rows, field, value, picked) {
  if (!BULK.includes(field)) return rows;
  const on = Array.isArray(picked) && picked.length ? new Set(picked.map(Number)) : null;
  return (Array.isArray(rows) ? rows : []).map((
    r,
    i,
  ) => (on && !on.has(i) ? r : { ...r, [field]: field === 'is_on' ? !!value : String(value ?? '') }));
}

/** اللي بيتبعت لـ`product_save`: الجديد في `variations_add`، والمتمسوح في `variations_remove`، واللي اتغيّر ليه `id`. */
export function changesOf(before, after) {
  const old = Array.isArray(before) ? before : [];
  const now = Array.isArray(after) ? after : [];
  const same = (a, b) =>
    JSON.stringify([a.options, a.regular_price, a.sale_price, a.sku, a.picture, a.is_on]) ===
      JSON.stringify([b.options, b.regular_price, b.sale_price, b.sku, b.picture, b.is_on]);
  const add = now.filter((r) => !old.some((o) => o.id && o.id === r.id) && !old.some((o) => same(o, r)));
  const remove = old.filter((o) => o.id && !now.some((r) => r.id === o.id));
  const edit = now.filter((r) => r.id && old.some((o) => o.id === r.id && !same(o, r)));
  return { variations_add: add, variations_remove: remove.map((o) => o.id), variations_edit: edit };
}

/** «شغّالة»: تركيبة مقفولة (عليها أوردرات) مابتتمسحش — بتتقفل، والصف بيقول ليه. */
export function rowState(row, ordered) {
  if (ordered) return { deletable: false, why: 'ordered' };
  if (!String(row.regular_price || '').trim()) return { deletable: true, why: 'no_price' };
  return { deletable: true, why: null };
}
