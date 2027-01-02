// catalog-product.js — SF-025 §2 و§3: طلب المنتج زي ما الشاشة بتبعته ← الشكل اللي `shop_product_write` بتاخده.
// قاعدة صافية، بتشتغل في Deno وفي Node زي ما هي.
//
// الفرق الوحيد عن طلب ووكومرس: الصور بتيجي `pictures: [<رقم shop_media>]` بدل `paths` أو base64 — المتصفح بيرفع المقاسات
// الأول (SF-026)، والـ adapter هو اللي بيحوّل. والخانات الزيادة (`attributes` · `tags` · `slug` · `shipping_class` ·
// `chosen_category`) بتتقبل على `system` بس؛ على `woo` الـ adapter مابيبعتهاش، ولو وصلت بتترفض `bad_field`.
import { cleanHtml } from './clean-html.js';
import { seoVarsOk } from './woo-products.js';

/** الحقول اللي المنتج بياخدها في السيستم. `images` مش منها: الصور `pictures`. */
export const FIELDS = [
  'name',
  'sku',
  'status',
  'regular_price',
  'sale_price',
  'manage_stock',
  'stock_quantity',
  'stock_status',
  'backorders',
  'low_stock_amount',
  'categories',
  'brands',
  'pictures',
  'weight',
  'short_description',
  'description',
  'featured',
  'seo_title',
  'seo_description',
  'attributes',
  'tags',
  'slug',
  'shipping_class',
  'chosen_category',
];
/** حقول الترجمة العربية: اسمها ووصفها وعنوانها، وعنوانها في الموقع. */
export const AR_FIELDS = ['name', 'short_description', 'description', 'seo_title', 'seo_description', 'slug'];

const STATUSES = ['publish', 'draft', 'pending'];
const STOCK_STATUSES = ['instock', 'outofstock', 'onbackorder'];
const BACKORDERS = ['no', 'notify', 'yes'];
const MAX_PRICE = 10_000_000;
const PICTURE_MAX = 30;
const TAG_MAX = 30;
const TAG_LEN = 40;
const SLUG_MAX = 80;
const SLUG_OK = /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (typeof v === 'string' ? v : '');
const posId = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && String(v).trim() !== '' ? Number(v) : null);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const price = (v) => {
  if (v === '' || v === null || v === undefined) return '';
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d{1,2})?\s*$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE ? Math.round(n * 100) / 100 : undefined;
};
const int = (
  v,
  max,
) => (Number.isInteger(v) && v >= 0 && v <= max
  ? v
  : typeof v === 'string' && /^\s*\d+\s*$/.test(v) && Number(v) <= max
  ? Number(v)
  : undefined);
const ids = (
  v,
  max,
) => (Array.isArray(v) && v.length <= max && v.every((x) => posId(x) !== null)
  ? [...new Set(v.map(posId))]
  : undefined);
// **نص واحد مقروء** (SF-041 §6، 1 يناير): أحرف التحكم وعلامات الاتجاه بتتشال، والسطر والتاب بيتحولوا مسافة.
// من غير كده اسم فيه `\u202e` بيظهر **مقلوب** على صفحة عربية — المحفوظ مش اللي العميل بيقراه — واسم فيه سطر
// جديد بيكسر كل جدول بيوصل له.
const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const CTRL = /[\u0000-\u001f\u007f-\u009f]/g;
const plain = (v, max) => {
  if (typeof v !== 'string') return undefined;
  const out = v.replace(CTRL, ' ').replace(BIDI, '').replace(/\s+/g, ' ').trim();
  return out.length >= 1 && out.length <= max && !/[<>]/.test(out) ? out : undefined;
};
const seo = (v, max) => {
  const out = plain(v, max);
  return out !== undefined && seoVarsOk(out) ? out : undefined;
};
/** الوصف بيتنضّف وقت الحفظ (G1) — `cleanHtml` نفسها اللي الموقع بيستعملها، والحد على الناتج. */
const html = (v, max) => {
  if (typeof v !== 'string') return undefined;
  const out = cleanHtml(v);
  return out.length <= max ? out : undefined;
};
const slugOf = (v) => {
  if (typeof v !== 'string') return undefined;
  const out = v.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/[^\p{L}\p{N}-]+/gu, '').replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return out && out.length <= SLUG_MAX && SLUG_OK.test(out) ? out : undefined;
};
const tagsOf = (v) => {
  if (!Array.isArray(v) || v.length > TAG_MAX) return undefined;
  const out = [];
  for (const one of v) {
    const t = typeof one === 'string' ? one.trim() : '';
    if (!t || t.length > TAG_LEN || /[<>]/.test(t)) return undefined;
    if (!out.includes(t)) out.push(t);
  }
  return out;
};
const attributesOf = (v) => {
  if (!Array.isArray(v) || v.length > 30) return undefined;
  const out = [];
  for (const a of v) {
    if (!isObj(a) || typeof a.key !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/.test(a.key)) return undefined;
    const terms = ids(a.terms, 60);
    if (terms === undefined) return undefined;
    out.push({ key: a.key, terms, variation: a.variation === true });
  }
  return out;
};
const variationsOf = (v) => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 100) return undefined;
  const out = [];
  for (const one of v) {
    if (!isObj(one) || !isObj(one.options)) return undefined;
    const row = {
      regular_price: price(one.regular_price),
      sale_price: price(one.sale_price),
      manage_stock: one.manage_stock === true,
      stock_quantity: one.stock_quantity === undefined ? null : int(one.stock_quantity, 1_000_000),
      stock_status: STOCK_STATUSES.includes(one.stock_status) ? one.stock_status : 'instock',
      options: Object.fromEntries(
        Object.entries(one.options).filter(([, x]) => typeof x === 'string' && x.length <= 60),
      ),
    };
    if (row.regular_price === undefined || row.sale_price === undefined || row.stock_quantity === undefined) {
      return undefined;
    }
    if (posId(one.id) !== null) row.id = posId(one.id);
    if (typeof one.sku === 'string' && one.sku.trim() !== '') row.sku = one.sku.trim();
    out.push(row);
  }
  return out;
};

const CHECK = {
  name: (v) => plain(v, 200),
  // **الـSKU مفتاح، مش نص عرض** (SF-041 §6، بعد مراجعة): لو التنضيف هيغيّره، بيترفض بدل ما يتكتب بشكل تاني —
  // وإلا الشيت بيدوّر على `S\u202e1` والكتالوج فيه `S1`، فالرفعة اللي بعدها بتعمل منتج تاني في صمت.
  sku: (v) => {
    if (typeof v !== 'string') return undefined;
    if (v.trim() === '') return '';
    const out = plain(v, 100);
    return out !== undefined && out === v.trim() ? out : undefined;
  },
  status: (v) => (STATUSES.includes(v) ? v : undefined),
  regular_price: price,
  sale_price: price,
  manage_stock: (v) => (typeof v === 'boolean' ? v : undefined),
  stock_quantity: (v) => int(v, 1_000_000),
  stock_status: (v) => (STOCK_STATUSES.includes(v) ? v : undefined),
  backorders: (v) => (BACKORDERS.includes(v) ? v : undefined),
  low_stock_amount: (v) => (v === null ? null : int(v, 5)),
  categories: (v) => ids(v, 20),
  brands: (v) => ids(v, 5),
  pictures: (
    v,
  ) => (Array.isArray(v) && v.length <= PICTURE_MAX && v.every((x) => typeof x === 'string' && uuid.test(x))
    ? [...new Set(v)]
    : undefined),
  weight: (
    v,
  ) => (v === '' ? '' : typeof v === 'string' && /^\s*\d{1,5}(\.\d{1,3})?\s*$/.test(v) ? v.trim() : undefined),
  short_description: (v) => html(v, 5000),
  description: (v) => html(v, 50000),
  featured: (v) => (typeof v === 'boolean' ? v : undefined),
  seo_title: (v) => seo(v, 200),
  seo_description: (v) => seo(v, 500),
  attributes: attributesOf,
  tags: tagsOf,
  // العنوان اللي العضو كتبه بيتقري زي ما هو: مسافة أو رمز = مرفوض، مش بيتصلّح
  slug: (
    v,
  ) => (typeof v === 'string' && v === v.trim().toLowerCase() && v.length <= SLUG_MAX && SLUG_OK.test(v)
    ? v
    : undefined),
  shipping_class: (v) => (v === '' ? '' : typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,59}$/.test(v) ? v : undefined),
  chosen_category: (v) => (v === null ? null : posId(v) === null ? undefined : posId(v)),
};

/**
 * الطلب زي ما الشاشة بتبعته ← `{ doc }` بالشكل اللي `shop_product_write` بتاخده، أو `{ error, field }`.
 * `doc` = `{ id, fields, ar, variations, vendor_id, why }` — و`null` للحقول اللي مابعتتش.
 * @param {{ id?: any, fields?: any, ar?: any, variations?: any, vendor_id?: any, why?: any }} body
 * @returns {{ doc: Record<string, any>, error: string | null, field: string | null }}
 */
export function cleanProduct(body) {
  const refuse = (field) => ({ doc: {}, error: 'bad_field', field });
  if (!isObj(body)) return refuse(null);
  const given = body.fields === undefined ? {} : body.fields;
  const ar = body.ar === undefined ? {} : body.ar;
  if (!isObj(given) || !isObj(ar)) return refuse(isObj(given) ? 'ar' : 'fields');
  const fields = {};
  for (const [k, v] of Object.entries(given)) {
    if (!FIELDS.includes(k) || !CHECK[k]) return refuse(k);
    const out = CHECK[k](v);
    if (out === undefined) return refuse(k);
    fields[k] = out;
  }
  const arabic = {};
  for (const [k, v] of Object.entries(ar)) {
    if (!AR_FIELDS.includes(k) || !CHECK[k]) return refuse(`ar.${k}`);
    const out = CHECK[k](v);
    if (out === undefined) return refuse(`ar.${k}`);
    arabic[k] = out;
  }
  if (
    fields.sale_price !== undefined && fields.sale_price !== '' && fields.regular_price !== undefined &&
    fields.regular_price !== '' &&
    fields.sale_price >= fields.regular_price
  ) {
    return { doc: {}, error: 'sale_above_regular', field: 'sale_price' };
  }
  const variations = variationsOf(body.variations);
  if (variations === undefined) return refuse('variations');
  const id = body.id === undefined || body.id === null || body.id === '' ? null : posId(body.id);
  if (body.id !== undefined && body.id !== null && body.id !== '' && id === null) return refuse('id');
  const vendor = body.vendor_id === undefined || body.vendor_id === null || body.vendor_id === ''
    ? null
    : str(body.vendor_id);
  if (vendor !== null && !uuid.test(vendor)) return refuse('vendor_id');
  const doc = { id, fields, ar: arabic, variations, vendor_id: vendor };
  if (typeof body.why === 'string' && body.why.trim() !== '') doc.why = body.why.trim().slice(0, 200);
  return { doc, error: null, field: null };
}

/** عنوان المنتج من اسمه: حروف وأرقام و`-`، والمسافات والرموز بتتحول. `product` لو الاسم مافيهوش حاجة تنفع. */
export function slugOfName(name) {
  return slugOf(name) ?? 'product';
}

/**
 * المنتج المخزّن ← نفس شكل `editView` في `woo-products.js` مفتاح بمفتاح، عشان الشاشة تفضل زي ما هي على المنصتين.
 * `doc` هو اللي بترجّعه `shop_product_doc` (fields + ar + photos + variations).
 * @param {Record<string, any>} doc
 * @returns {Record<string, any> | null}
 */
export function editViewOf(doc) {
  if (!isObj(doc) || !isObj(doc.fields)) return null;
  const f = doc.fields;
  const terms = (
    list,
  ) => (Array.isArray(list) ? list.map((id) => ({ id: posId(id), name: '' })).filter((t) => t.id !== null) : []);
  const photos = Array.isArray(doc.photos) ? doc.photos : [];
  return {
    seo_title: str(f.seo_title),
    seo_description: str(f.seo_description),
    id: posId(doc.id),
    name: str(f.name),
    sku: str(f.sku),
    status: str(f.status),
    type: str(doc.type ?? f.type),
    lang: 'en',
    translations: isObj(doc.ids) ? doc.ids : { en: posId(doc.id), ar: posId(doc.ar_id) },
    permalink: str(doc.permalink),
    regular_price: f.regular_price == null ? '' : String(f.regular_price),
    sale_price: f.sale_price == null ? '' : String(f.sale_price),
    price: f.sale_price ?? f.regular_price ?? '',
    manage_stock: f.manage_stock === true,
    stock_quantity: Number.isInteger(f.stock_quantity) ? f.stock_quantity : null,
    stock_status: str(f.stock_status),
    backorders: str(f.backorders),
    low_stock_amount: Number.isInteger(f.low_stock_amount) ? f.low_stock_amount : null,
    total_sales: Number.isFinite(Number(doc.total_sales)) ? Number(doc.total_sales) : 0,
    weight: str(f.weight),
    featured: f.featured === true,
    categories: terms(f.categories),
    brands: terms(f.brands),
    images: photos.filter((x) => isObj(x)).map((x) => ({ id: null, src: str(x.src), name: str(x.name) })),
    short_description: str(f.short_description),
    description: str(f.description),
    modified: str(doc.modified),
    store: isObj(doc.store) ? { id: posId(doc.store.id), shop_name: str(doc.store.shop_name) } : null,
    sizes: Array.isArray(doc.sizes) ? doc.sizes : [],
  };
}

/** تركيبة مخزّنة ← شكل `variationView` في `woo-products.js` (الخيارات بتتحول لأسامي وقيم). */
export function variationViewOf(one) {
  if (!isObj(one)) return null;
  const options = isObj(one.options) ? one.options : {};
  return {
    id: posId(one.id),
    sku: str(one.sku),
    attributes: Object.entries(options).map(([name, option]) => ({ name, option: str(option) })),
    regular_price: one.regular_price == null ? '' : String(one.regular_price),
    sale_price: one.sale_price == null ? '' : String(one.sale_price),
    price: one.sale_price ?? one.regular_price ?? '',
    manage_stock: one.manage_stock === true,
    stock_quantity: Number.isInteger(one.stock_quantity) ? one.stock_quantity : null,
    stock_status: str(one.stock_status),
    backorders: str(one.backorders),
    image: '',
  };
}
