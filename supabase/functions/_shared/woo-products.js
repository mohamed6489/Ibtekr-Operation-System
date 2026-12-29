// What a member may change on a WooCommerce product (phase 5, plan decision 5), as pure functions shared by woo-sync's
// product actions and the node tests. Every field outside these lists is refused (400 before any call to the site);
// prices and quantities are numbers ≥ 0, a sale price above the regular one is refused, a name carries no `<` / `>`, and a
// description holds the allowed tags only (SAFE_TAG).

// the product itself (product_save)
export const EDIT_FIELDS = ['name', 'sku', 'status', 'regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status',
  'backorders', 'low_stock_amount', 'categories', 'brands', 'images', 'weight', 'short_description', 'description', 'featured', 'seo_title', 'seo_description'];
// the Arabic translation (WPML): its own name, descriptions and SEO
export const AR_FIELDS = ['name', 'short_description', 'description', 'seo_title', 'seo_description'];
// phase 5.1 (the SEO tab): the page title / description are Rank Math's own meta on the product (each language its own post);
// '' = Rank Math's default template. Plain text only. The only meta a member can write.
export const SEO_META = { seo_title: 'rank_math_title', seo_description: 'rank_math_description' };
// written on the translation too (WPML syncs them; writing the same value twice is harmless): status, prices, stock
export const SHARED_FIELDS = ['status', 'regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status', 'backorders', 'low_stock_amount'];
// the bulk bar (products_batch)
export const BATCH_FIELDS = [...SHARED_FIELDS, 'categories', 'brands'];
// an existing variation (price and stock only: no variation is added or removed here)
export const VARIATION_FIELDS = ['regular_price', 'sale_price', 'manage_stock', 'stock_quantity', 'stock_status', 'backorders'];

export const STATUSES = ['publish', 'draft', 'pending'];
const STOCK_STATUSES = ['instock', 'outofstock', 'onbackorder'];
const BACKORDERS = ['no', 'notify', 'yes'];
// A description may carry plain formatting tags with no attribute at all, and links whose only attribute is an https href;
// any other `<` (another tag, an attribute, a comment, an unclosed tag) refuses the text — an allow-list, not a blocklist:
// the API user can post unfiltered HTML, so nothing else reaches the shop's pages (security review, 28 Oct).
const SAFE_TAG = /<\/?(p|br|strong|b|em|i|u|ul|ol|li|h2|h3|h4|h5|span|div|blockquote|table|thead|tbody|tr|td|th)\s*\/?>|<a href="https:\/\/[^"<>\s]+">|<\/a>/gi;
const safeHtml = (v) => !v.replace(SAFE_TAG, '').includes('<');

// SF-005 · cleanHtml(html): a description as WordPress holds it → the one the new site may put in its page. The allowed tags only (the
// same list the system saves, SAFE_TAG), the direction of a paragraph kept, every sign in the text a sign, and nothing that runs: a
// script, a style, a comment, an attribute, an image, an iframe. A tag it does not know goes and its words stay; a tag left open is
// closed; a closing tag that closes nothing is dropped. Cleaned twice it is the same text.
// Anyone who may write a description may write a hostile one, and this runs inside the products' pull: every step reads the text once,
// however it is made (80,000 « < » in a row took twelve seconds before).
/** The comments out. One that is never closed stays, and is looked for once. */
function noComments(s) {
  let out = '', i = 0;
  for (;;) {
    const a = s.indexOf('<!--', i), z = a < 0 ? -1 : s.indexOf('-->', a + 4);
    if (z < 0) return out + s.slice(i);
    out += s.slice(i, a); i = z + 3;
  }
}
/** The four that go with their words, from the opening to its own closing. One that is never closed stays, and is looked for once. */
function noScripts(s) {
  const open = /<(script|style|template|noscript)\b/gi, never = new Set();
  let out = '', i = 0, m;
  while ((m = open.exec(s))) {
    const name = m[1].toLowerCase();
    if (never.has(name)) continue;
    const end = s.indexOf('>', open.lastIndex);
    if (end < 0) break;
    const shut = new RegExp('</' + name + '\\s*>', 'gi'); shut.lastIndex = end + 1;
    if (!shut.exec(s)) { never.add(name); continue; }
    out += s.slice(i, m.index); i = open.lastIndex = shut.lastIndex;
  }
  return out + s.slice(i);
}
const TAGS_LOST = 50; // tags with no end: past this many, what is left is text
const OPEN_TAGS = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'h5', 'span', 'div',
  'blockquote', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'a']);
const esc = (t) => t.replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attrsOf = (t) => {
  const out = {};
  for (const m of t.matchAll(/(?<![a-z-])([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return out;
};
export function cleanHtml(html) {
  if (typeof html !== 'string' || !html.trim()) return '';
  const s = noScripts(noComments(html)), last = s.lastIndexOf('>'), start = /<\s*(?:(\/)\s*)?([a-z][a-z0-9]*)/iy;
  let out = '', lost = 0;
  const stack = [], held = new Map(); // held: how many of a name are open, so a closing that closes nothing is not looked for
  const push = (t) => { stack.push(t); held.set(t, (held.get(t) ?? 0) + 1); };
  const pop = () => { const t = stack.pop(); held.set(t, held.get(t) - 1); return '</' + t + '>'; };
  let i = 0;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0 || lt > last || lost > TAGS_LOST) { out += esc(s.slice(i)); break; } // no tag can start here: the rest is text
    out += esc(s.slice(i, lt));
    start.lastIndex = lt;
    const m = start.exec(s);
    if (!m) { out += '&lt;'; i = lt + 1; continue; } // a < that starts no tag is a sign in the text
    let j = start.lastIndex;
    let q = null; // the tag ends at a > outside its quotes, so a quoted <script> inside an attribute is not the end of it
    while (j < s.length) { const c = s[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break; j += 1; }
    if (j >= s.length) { lost += 1; out += '&lt;'; i = lt + 1; continue; }
    const name = m[2].toLowerCase();
    if (m[1] === '/') {
      if (held.get(name)) for (let t = ''; t !== name;) { t = stack.at(-1); out += pop(); }
    } else if (OPEN_TAGS.has(name)) {
      const attrs = attrsOf(s.slice(start.lastIndex, j + 1));
      if (name === 'a') {
        if (typeof attrs.href === 'string' && /^https:\/\/[^"<>\s]+$/.test(attrs.href)) { out += '<a href="' + attrs.href + '">'; push('a'); }
      } else {
        const dir = ['rtl', 'ltr', 'auto'].includes(attrs.dir) ? ' dir="' + attrs.dir + '"' : '';
        out += '<' + name + dir + '>';
        if (name !== 'br') push(name);
      }
    }
    i = j + 1;
  }
  while (stack.length) out += pop();
  return out;
}
const MAX_PRICE = 10_000_000;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const posId = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && String(v).trim() !== '' ? Number(v) : null);
const price = (v) => {
  if (v === '' || v === null) return '';
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d{1,2})?\s*$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE ? String(Math.round(n * 100) / 100) : undefined;
};
const int = (v, max) => (Number.isInteger(v) && v >= 0 && v <= max ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) && Number(v) <= max ? Number(v) : undefined);
const ids = (v, max) => (Array.isArray(v) && v.length <= max && v.every((x) => posId(x) !== null) ? [...new Set(v.map(posId))].map((id) => ({ id })) : undefined);
const text = (v, max) => (typeof v === 'string' && v.length <= max && safeHtml(v) ? v : undefined);
// a product's images: media ids already on the site ({ id }), or — the «الصور» sheet of «تعديل منتج» (Safwat 29 Nov,
// docs/superpowers/plans/2026-11-29-assistants-products.md) — a link to one of the site's own uploads ({ src }: https, /wp-content/uploads/,
// an image by its name), which WooCommerce itself takes into the media library; woo-sync checks the link's host is the site's
// (siteImage) before anything is sent. The order is kept (the first = the main image); a repeated id once.
const UPLOAD_SRC = /^https:\/\/[a-z0-9.-]+\/wp-content\/uploads\/[^?#<>"'\s\\]+\.(webp|jpe?g|png)$/i;
const images = (v) => {
  if (!Array.isArray(v) || v.length > 30) return undefined;
  const out = []; const seen = new Set();
  for (const x of v) {
    const id = posId(isObj(x) ? x.id : x);
    if (id !== null) { if (!seen.has(id)) { seen.add(id); out.push({ id }); } continue; }
    const src = isObj(x) && typeof x.src === 'string' ? x.src.trim() : '';
    if (!src || src.length > 500 || src.includes('..') || !UPLOAD_SRC.test(src)) return undefined;
    out.push({ src });
  }
  return out;
};
/** The links ({ src }) among a product's cleaned images — woo-sync checks each against the site's own hosts. */
export const imageSrcs = (list) => (Array.isArray(list) ? list.filter((x) => isObj(x) && typeof x.src === 'string').map((x) => x.src) : []);
// Rank Math expands %var% / %var(arg)% in the title and description on the public page (the argument may hold spaces),
// and some read any post meta (%customfield(_wc_cog_cost)%): with these exact variables taken out, every `%` left must be
// followed by a space or end the text («20% off» passes; %anything_else…, %customfield( x)% and 20%off are refused).
export const SEO_VARS = ['title', 'sep', 'sitename', 'sitedesc', 'excerpt', 'primary_category', 'category', 'wc_price', 'wc_sku', 'wc_brand', 'currentyear', 'currentmonth'];
const SEO_VAR_RE = new RegExp(`%(?:${SEO_VARS.join('|')})%`, 'g');
export const seoVarsOk = (v) => !/%\S/.test(v.replace(SEO_VAR_RE, ' '));
const plain = (v, max) => (typeof v === 'string' && v.trim().length <= max && !/[<>]/.test(v) ? v.trim() : undefined);
const seo = (v, max) => { const out = plain(v, max); return out !== undefined && seoVarsOk(out) ? out : undefined; };

const CHECK = {
  name: (v) => (typeof v === 'string' && v.trim().length >= 1 && v.trim().length <= 200 && !/[<>]/.test(v) ? v.trim() : undefined),
  sku: (v) => (typeof v === 'string' && v.trim().length <= 100 && !/[<>]/.test(v) ? v.trim() : undefined),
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
  images,
  weight: (v) => (v === '' ? '' : typeof v === 'string' && /^\s*\d{1,5}(\.\d{1,3})?\s*$/.test(v) ? v.trim() : undefined),
  short_description: (v) => text(v, 5000),
  description: (v) => text(v, 50000),
  featured: (v) => (typeof v === 'boolean' ? v : undefined),
  seo_title: (v) => seo(v, 200),
  seo_description: (v) => seo(v, 500),
};

/**
 * fields (an object from the body) → { payload } with the allowed, cleaned values, or { error: 'bad_field', field }.
 * An empty object is { payload: {} }. A sale price above the regular price (both given) → { error: 'sale_above_regular' }.
 * @returns {{ payload: Record<string, any>, error: string | null, field: string | null }}
 */
export function cleanFields(fields, allowed) {
  const refuse = (error, field) => ({ payload: {}, error, field });
  if (!isObj(fields)) return refuse('bad_field', null);
  const payload = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!allowed.includes(k) || !CHECK[k]) return refuse('bad_field', k);
    const out = CHECK[k](v);
    if (out === undefined) return refuse('bad_field', k);
    payload[k] = out;
  }
  if (payload.sale_price && payload.regular_price !== undefined && payload.regular_price !== '' && Number(payload.sale_price) > Number(payload.regular_price)) {
    return refuse('sale_above_regular', 'sale_price');
  }
  return { payload, error: null, field: null };
}

/** A cleaned payload as WooCommerce takes it: the SEO fields become their Rank Math meta_data entries. */
export function toWoo(payload) {
  const out = {}; const meta = [];
  for (const [k, v] of Object.entries(payload)) { if (SEO_META[k]) meta.push({ key: SEO_META[k], value: v }); else out[k] = v; }
  if (meta.length) out.meta_data = meta;
  return out;
}

/** The shared fields of a payload (what the Arabic translation gets too). */
export const sharedOf = (payload) => Object.fromEntries(Object.entries(payload).filter(([k]) => SHARED_FIELDS.includes(k)));

const pickStr = (v) => (typeof v === 'string' ? v : '');
const terms = (list) => (Array.isArray(list) ? list.filter(isObj).map((t) => ({ id: posId(t.id), name: pickStr(t.name) })).filter((t) => t.id !== null) : []);

const metaStr = (p, key) => { const m = (Array.isArray(p.meta_data) ? p.meta_data : []).find((x) => isObj(x) && x.key === key); return m && typeof m.value === 'string' ? m.value : ''; };

/** A wc/v3/products answer → what the edit page reads (an allow-list: of meta_data only the two SEO keys, no store address, no purchase note). */
export function editView(p) {
  if (!isObj(p)) return null;
  return {
    seo_title: metaStr(p, SEO_META.seo_title), seo_description: metaStr(p, SEO_META.seo_description),
    id: posId(p.id), name: pickStr(p.name), sku: pickStr(p.sku), status: pickStr(p.status), type: pickStr(p.type), lang: pickStr(p.lang),
    translations: isObj(p.translations) ? Object.fromEntries(Object.entries(p.translations).filter(([k, v]) => /^[a-z]{2}$/.test(k) && posId(v) !== null).map(([k, v]) => [k, posId(v)])) : {},
    permalink: pickStr(p.permalink).startsWith('https://') ? p.permalink : '',
    regular_price: pickStr(p.regular_price), sale_price: pickStr(p.sale_price), price: pickStr(p.price),
    manage_stock: p.manage_stock === true, stock_quantity: Number.isInteger(p.stock_quantity) ? p.stock_quantity : null, stock_status: pickStr(p.stock_status),
    backorders: pickStr(p.backorders), low_stock_amount: Number.isInteger(p.low_stock_amount) ? p.low_stock_amount : null,
    total_sales: Number.isFinite(Number(p.total_sales)) ? Number(p.total_sales) : 0, weight: pickStr(p.weight), featured: p.featured === true,
    categories: terms(p.categories), brands: terms(p.brands),
    images: Array.isArray(p.images) ? p.images.filter(isObj).map((i) => ({ id: posId(i.id), src: pickStr(i.src).startsWith('https://') ? i.src : '', name: pickStr(i.name) })).filter((i) => i.id !== null) : [],
    short_description: pickStr(p.short_description), description: pickStr(p.description), modified: pickStr(p.date_modified_gmt),
    store: isObj(p.store) ? { id: posId(p.store.id), shop_name: pickStr(p.store.shop_name) } : null,
    // decision 15 (the images tool's size drawing): the product's size attribute values (pa_size / «Size»), as the site holds them
    sizes: (Array.isArray(p.attributes) ? p.attributes : []).filter((a) => isObj(a) && (pickStr(a.slug) === 'pa_size' || /^size$/i.test(pickStr(a.name)) || pickStr(a.name) === 'المقاس'))
      .flatMap((a) => (Array.isArray(a.options) ? a.options : []).map((o) => pickStr(o).trim()).filter(Boolean)).slice(0, 10),
  };
}

// The brand in both places (the owner 15 Nov — docs/superpowers/plans/2026-11-15-comments.md decision 81: «المفروض البراند تسمع في
// مكانين علي الويب سايت … الاول اللي انت بتعد فيه حاليا و التاني الattribute اللي اسمه brand»): a product's WooCommerce brand (the
// `brands` taxonomy) is also its «Product Brand» attribute (pa_brand). Pure helpers for woo-sync's product writes.
const termText = (v) => pickStr(v).replace(/&amp;/g, '&').replace(/&#0?38;/g, '&').replace(/&#8211;|&ndash;/g, '–').replace(/&#8217;|&rsquo;/g, '’').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').trim();
const termKeyOf = (v) => termText(v).normalize('NFKC').toLowerCase();
/** The names of a product's WooCommerce brands, as plain text (the REST answer escapes «&»), no duplicates. */
export function brandNamesOf(product) {
  const out = []; const seen = new Set();
  for (const b of (isObj(product) && Array.isArray(product.brands) ? product.brands : [])) {
    const name = isObj(b) ? termText(b.name) : ''; const k = termKeyOf(name);
    if (name && name.length <= 200 && !/[<>]/.test(name) && !seen.has(k)) { seen.add(k); out.push(name); }
  }
  return out;
}
/**
 * A product's attributes with its brand attribute set to `names` (none → the attribute is taken off): the list WooCommerce takes
 * in a PUT — every other attribute goes back as the site returned it (a global one by its id, a custom one by its name; position,
 * visible, variation and options kept), the brand attribute keeps its place, or goes last when new. `null` when the brand
 * attribute already says exactly that (nothing to write) or `attrId` is not a positive id.
 */
export function withBrandAttr(attributes, attrId, names) {
  const id = posId(attrId); if (id === null) return null;
  const list = (Array.isArray(attributes) ? attributes : []).filter(isObj);
  const want = []; const seen = new Set();
  for (const n of (Array.isArray(names) ? names : [])) { const t = termText(n); const k = termKeyOf(t); if (t && !seen.has(k)) { seen.add(k); want.push(t); } }
  const cur = list.find((a) => posId(a.id) === id);
  const have = cur && Array.isArray(cur.options) ? cur.options.map(termKeyOf).filter(Boolean) : [];
  if (have.length === want.length && want.every((w) => have.includes(termKeyOf(w)))) return null;
  const keep = (a, k) => ({ ...(posId(a.id) !== null ? { id: posId(a.id) } : { name: pickStr(a.name) }), position: Number.isInteger(a.position) ? a.position : k,
    visible: a.visible !== false, variation: a.variation === true, options: (Array.isArray(a.options) ? a.options : []).map((o) => pickStr(o)).filter(Boolean) });
  const out = [];
  list.forEach((a, k) => {
    if (posId(a.id) !== id) { if (posId(a.id) !== null || pickStr(a.name)) out.push(keep(a, k)); return; }
    if (want.length) out.push({ ...keep(a, k), variation: false, options: want });
  });
  if (!cur && want.length) out.push({ id, position: out.length, visible: true, variation: false, options: want });
  return out;
}

/** A wc/v3/products/{id}/variations item → the edit page's row (attributes as «name: option», price and stock). */
export function variationView(v) {
  if (!isObj(v)) return null;
  return {
    id: posId(v.id), sku: pickStr(v.sku),
    attributes: Array.isArray(v.attributes) ? v.attributes.filter(isObj).map((a) => ({ name: pickStr(a.name), option: pickStr(a.option) })) : [],
    regular_price: pickStr(v.regular_price), sale_price: pickStr(v.sale_price), price: pickStr(v.price),
    manage_stock: v.manage_stock === true, stock_quantity: Number.isInteger(v.stock_quantity) ? v.stock_quantity : null,
    stock_status: pickStr(v.stock_status), backorders: pickStr(v.backorders),
    image: isObj(v.image) && pickStr(v.image.src).startsWith('https://') ? v.image.src : '',
  };
}
