// feed-row.js — سطر الفيد (brief-SF-028 §4). صافي: بياخد منتج من المِرور ويرجّع سطر، أو بيقول ليه لأ.
// القاعدة اللي بتحمي: **من غير سعر أو صورة، أو مخفي = مابيدخلش**، والقيم بتتهرّب للـXML، وحروف التحكم بتتشال
// (حرف واحد غلط بيرمي الملف كله عند جوجل).

/** حروف التحكم اللي XML 1.0 مابيقبلهاش — بتتشال قبل أي هروب. */
const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

/**
 * نص جاهز للـXML: حروف التحكم بتتشال، وبعدها `& < > " '`.
 * @param {*} v أي قيمة.
 * @returns {string} النص الآمن.
 */
export function xml(v) {
  return String(v == null ? '' : v).replace(CTRL, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/**
 * يدخل الفيد ولا لأ، وليه.
 * @param {object} p منتج من المِرور.
 * @returns {{ok: boolean, why?: string}}
 */
export function include(p) {
  if (!p) return { ok: false, why: 'no_product' };
  if (p.hidden || p.status === 'draft' || p.status === 'trash' || p.visibility === 'hidden') {
    return { ok: false, why: 'hidden' };
  }
  const price = Number(p.sale_price ?? p.regular_price ?? p.price);
  if (!Number.isFinite(price) || price <= 0) return { ok: false, why: 'no_price' };
  if (!p.image) return { ok: false, why: 'no_image' };
  return { ok: true };
}

/**
 * التوفر: خلصان من غير `backorders` = `out_of_stock`، وعليه = `in_stock`.
 * @param {object} p منتج من المِرور.
 * @returns {'in_stock'|'out_of_stock'}
 */
export function availability(p) {
  const out = p.stock_status === 'outofstock' || Number(p.stock_quantity) <= 0 && p.manage_stock === true;
  if (!out) return 'in_stock';
  return p.backorders && p.backorders !== 'no' ? 'in_stock' : 'out_of_stock';
}

/**
 * سطر الفيد بأعمدة جوجل (ونفس الأعمدة تنفع ميتا وتيك توك بالتحويل في `feeds.js`).
 * @param {object} p منتج من المِرور، و`o` `{ site, lang, brand, category }`.
 * @returns {object|null} السطر، أو null لو المنتج مابيدخلش.
 */
export function row(p, o) {
  const yes = include(p);
  if (!yes.ok) return null;
  const site = String((o && o.site) || '').replace(/\/+$/, '');
  const lang = (o && o.lang) === 'en' ? 'en' : 'ar';
  const price = Number(p.sale_price ?? p.regular_price ?? p.price);
  const was = p.sale_price != null && p.regular_price != null && Number(p.regular_price) > price
    ? Number(p.regular_price)
    : null;
  const pics = [p.image].concat(Array.isArray(p.images) ? p.images : []).filter(Boolean).slice(0, 10);
  return {
    id: String(p.sku || p.id),
    item_group_id: p.parent_id ? String(p.parent_id) : '',
    title: p.name,
    description: p.description || p.name,
    link: site + (lang === 'ar' ? '/ar' : '') + (p.permalink || '/'),
    image_link: pics[0],
    additional_image_link: pics.slice(1),
    availability: availability(p),
    price: price.toFixed(2) + ' EGP',
    sale_price: was != null ? price.toFixed(2) + ' EGP' : '',
    brand: (o && o.brand) || p.brand || '',
    condition: 'new',
    identifier_exists: 'no',
    google_product_category: (o && o.category) || p.category || '',
    color: p.color || '',
    size: p.size || '',
    material: p.material || '',
    style: p.style || '',
    language: lang,
  };
}

/**
 * السطر كـXML بترتيب الأعمدة.
 * @param {object} r سطر من `row`.
 * @returns {string} عنصر `<item>`.
 */
export function item(r) {
  const f = (k, v) => (v === '' || v == null ? '' : '<' + k + '>' + xml(v) + '</' + k + '>');
  const extra = (r.additional_image_link || []).map((u) => f('additional_image_link', u)).join('');
  return '<item>' + f('id', r.id) + f('item_group_id', r.item_group_id) + f('title', r.title) +
    f('description', r.description) + f('link', r.link) + f('image_link', r.image_link) + extra +
    f('availability', r.availability) + f('price', r.price) + f('sale_price', r.sale_price) +
    f('brand', r.brand) + f('condition', r.condition) + f('identifier_exists', r.identifier_exists) +
    f('google_product_category', r.google_product_category) +
    f('color', r.color) + f('size', r.size) + f('material', r.material) + f('style', r.style) + '</item>';
}
