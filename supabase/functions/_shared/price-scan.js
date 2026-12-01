// «أسعار المنافسين» (Safwat 28 Nov — «مساعد التشغيل عايزك تضيفله جوجل لينس بحيث لو اديته منتجات يدوّر على تسعيرها … و يجيب اسعار
// المنافسين بجوجل لينس و يحطهم في شيت»; the plan docs/superpowers/plans/2026-12-01-price-scan.md). The pure part of mkt-publish
// `price_scan`: a product's photo asked of Google Lens through SerpApi (engine google_lens, the visual matches, Egypt) with the
// SerpApi key of «الربط بالمنصات», and what comes back as the competitors' prices.
//   · the products are the site's own (the mirror): the server reads each one's photo, name and price — the page sends their ids
//     only; or one photo the member uploaded in the chat (JPG / PNG / WebP by its bytes, 500 KB — SerpApi's own limit), never kept;
//   · a match is a competitor's only with a price: its shop, its product's name, the price and its currency, its link — a result of
//     our own site is left out. The lowest / highest / average are over the Egyptian pound alone; another currency is said as it is;
//   · every product is one search of the plan: a product read lately is answered from what is stored, a day has a cap, and what the
//     plan has left is asked of SerpApi first (its account API — free).
// Nothing here talks to a provider or a database, and the key is in no row and no log.
import { imageKind, siteImage } from './site-image.js';
export { serpState } from './mkt-rival-ads.js'; // SerpApi's own word: read · nothing found · the key · the plan · down

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// half an emoji (a cut in the middle of a pair, or a broken one in the text) is no text the database takes: it goes
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
const line = (v, n) => String(v ?? '').replace(LONE, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[\ud800-\udbff]$/, '').trim();

export const SCAN_MAX = 10; // the products of one request
export const SCAN_DAY_MAX = 10; // SerpApi searches a day (Cairo's day) for Lens — the free plan is 250 a month for everything
export const SCAN_CACHE_DAYS = 7; // a product read lately is answered from what is stored (prices do not move by the hour)
export const MATCH_MAX = 20; // the competitors kept for a product (the most alike first)
export const IMAGE_MAX = 500 * 1024; // SerpApi's Image API takes 500 KB
export const NAME_MAX = 120;
const SERP = 'https://serpapi.com/search.json';
export const SERP_IMAGE = 'https://serpapi.com/image';
export const SERP_ACCOUNT = 'https://serpapi.com/account.json';
const B64_MAX = Math.ceil(IMAGE_MAX / 3) * 4 + 4;

/**
 * price_scan { ids? | image?, fresh? } → { req: { ids, image, fresh } } | { error, field }: the site's products by their ids (1 to
 * SCAN_MAX, each once), or one uploaded photo { data: base64, name? }; `fresh` = search again though it was read lately.
 */
export function parseScan(b) {
  if (!isObj(b)) return { error: 'bad_request', field: 'body' };
  const hasIds = b.ids != null; const hasImage = b.image != null;
  if (hasIds === hasImage) return { error: 'bad_request', field: hasIds ? 'image' : 'ids' }; // the site's products, or one photo — one of them
  if (b.fresh != null && typeof b.fresh !== 'boolean') return { error: 'bad_request', field: 'fresh' };
  if (hasIds) {
    if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > SCAN_MAX) return { error: 'bad_request', field: 'ids' };
    if (b.ids.some((x) => typeof x !== 'number' && !(typeof x === 'string' && /^\d{1,15}$/.test(x)))) return { error: 'bad_request', field: 'ids' };
    const ids = b.ids.map(Number);
    if (ids.some((n) => !Number.isSafeInteger(n) || n < 1) || new Set(ids).size !== ids.length) return { error: 'bad_request', field: 'ids' };
    return { req: { ids, image: null, fresh: b.fresh === true } };
  }
  const im = b.image;
  if (!isObj(im) || typeof im.data !== 'string' || !im.data || im.data.length > B64_MAX || !/^[A-Za-z0-9+/]+={0,2}$/.test(im.data)) return { error: 'bad_request', field: 'image' };
  if (im.name != null && typeof im.name !== 'string') return { error: 'bad_request', field: 'image' };
  return { req: { ids: [], image: { data: im.data, name: line(im.name ?? '', NAME_MAX) || 'صورة مرفوعة' }, fresh: true } };
}

/** An uploaded photo's bytes: base64 → { bytes, type } when it is a JPG / PNG / WebP by its own first bytes within SerpApi's size, else null. */
export function imageBytes(b64) {
  let bin;
  try { bin = atob(String(b64 ?? '')); } catch { return null; }
  if (!bin.length || bin.length > IMAGE_MAX) return null;
  const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  const type = imageKind(bytes);
  return type ? { bytes, type } : null;
}

/** A product's photo as Lens is given it: one of the site's own uploads (https, the site's host, an image by its name) — the address, or null. */
export function photoOf(raw, hosts) { const u = siteImage(raw, hosts); return u ? u.href : null; }

/**
 * The search's address: the visual matches of a photo in Egypt — by the photo's address, or by the id SerpApi's Image API gave an
 * uploaded one. SerpApi takes its key in the query only: this URL is never logged and never leaves the server.
 */
export function lensUrl(src, key) {
  const by = src && src.imageId ? { image_id: String(src.imageId) } : { url: String((src && src.url) ?? '') };
  return SERP + '?' + new URLSearchParams({ engine: 'google_lens', type: 'visual_matches', country: 'eg', hl: 'en', ...by, api_key: key }).toString();
}
export const accountUrl = (key) => SERP_ACCOUNT + '?' + new URLSearchParams({ api_key: key }).toString();
/** What the plan has left this month (SerpApi's account API — free, not a search): a whole number, or null when it does not say. */
export function accountLeft(status, body) {
  if (status !== 200 || !isObj(body)) return null;
  const n = Number(body.total_searches_left);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}
/** The id SerpApi's Image API gave an uploaded photo (it lives 10 minutes), or null. */
export function imageIdOf(status, body) {
  const id = status === 200 && isObj(body) && typeof body.image_id === 'string' ? body.image_id : '';
  return /^[A-Za-z0-9_-]{8,200}$/.test(id) ? id : null;
}

// the currency a price is in, as Google writes it (a code or a sign): the Egyptian pound first — «E£» before «£»
const CUR = [[/EGP|E£|(^|[^A-Za-z])L\.?E\.?([^A-Za-z]|$)|ج\.?\s?م|جنيه/, 'EGP'], [/SAR|ر\.?\s?س|﷼/, 'SAR'], [/AED|د\.?\s?إ/, 'AED'], [/KWD|د\.?\s?ك/, 'KWD'],
  [/CAD|CA\$|C\$/, 'CAD'], [/AUD|AU\$|A\$/, 'AUD'], [/USD|US\$|\$/, 'USD'], [/EUR|€/, 'EUR'], [/GBP|£/, 'GBP'], [/TRY|₺/, 'TRY'], [/INR|₹/, 'INR'], [/CNY|RMB|JPY|¥/, 'CNY']];
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latin = (s) => String(s ?? '').replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/٬/g, ',').replace(/٫/g, '.');
export function currencyOf(price) {
  const s = isObj(price) ? String(price.currency ?? '') + ' ' + String(price.value ?? '') : '';
  const hit = CUR.find(([re]) => re.test(s));
  if (hit) return hit[1];
  const raw = line(isObj(price) ? price.currency : '', 6);
  return raw || '?';
}
/** A price as a number: SerpApi's own extracted value, else the written one («1,250.00» · «١٬٢٥٠») — more than 0, else null. */
export function amountOf(price) {
  if (!isObj(price)) return null;
  let n = typeof price.extracted_value === 'number' ? price.extracted_value : NaN;
  if (!Number.isFinite(n) || n <= 0) {
    const t = (/\d[\d.,]*\d|\d/.exec(latin(price.value)) || [''])[0]; // the number itself («1,250 ج.م» ends in the currency's own dot)
    n = /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t) ? Number(t.replace(/,/g, '')) : /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  return Number.isFinite(n) && n > 0 && n < 100_000_000 ? Math.round(n * 100) / 100 : null;
}

const https = (u, max) => (typeof u === 'string' && u.length <= max && /^https:\/\/[^\s<>"]+$/.test(u) ? u : null);
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const GTHUMB = /^https:\/\/encrypted-tbn\d\.gstatic\.com\/images\?q=tbn:[A-Za-z0-9_-]{10,200}(&s(=\d{0,3})?)?$/; // Google's own thumbnail of the match
/** Is the host ours (the site's own, or under it)? `own` = the site's hosts (imageHosts). */
export function isOwn(host, own) {
  const h = String(host ?? '').toLowerCase().replace(/^www\./, ''); if (!h) return false;
  for (const o of own || []) { const x = String(o).toLowerCase().replace(/^www\./, ''); if (x && (h === x || h.endsWith('.' + x))) return true; }
  return false;
}

/**
 * SerpApi's answer → { matches, seen }: the competitors with a price — { source, title, link, price, currency, stock, thumb } — the
 * most alike first (Lens' own order) up to MATCH_MAX, then the Egyptian pound before the rest and the cheapest first; `seen` =
 * { all: the matches Lens gave, own: ours left out, unpriced: the ones with no price }.
 */
export function matchesOf(body, own) {
  const L = isObj(body) && Array.isArray(body.visual_matches) ? body.visual_matches : [];
  const out = []; const links = new Set(); let ours = 0; let unpriced = 0;
  for (const m of L) {
    if (!isObj(m)) continue;
    const link = https(m.link, 600); if (!link) continue;
    const host = hostOf(link); if (!host) continue;
    if (isOwn(host, own)) { ours += 1; continue; }
    const price = amountOf(m.price); if (price == null) { unpriced += 1; continue; }
    if (links.has(link)) continue; links.add(link);
    if (out.length >= MATCH_MAX) continue;
    out.push({ source: line(m.source, 80) || host, title: line(m.title, 200) || host, link, price, currency: currencyOf(m.price),
      stock: m.in_stock === true ? true : m.in_stock === false ? false : null, thumb: typeof m.thumbnail === 'string' && GTHUMB.test(m.thumbnail) ? m.thumbnail : null });
  }
  out.sort((a, b) => (a.currency === 'EGP' ? 0 : 1) - (b.currency === 'EGP' ? 0 : 1) || a.currency.localeCompare(b.currency) || a.price - b.price);
  return { matches: out, seen: { all: L.length, own: ours, unpriced } };
}

/** The lowest, the highest and the average of the matches in Egyptian pounds — { n, min, max, avg } — or null when there is none. */
export function statsOf(matches) {
  const p = (Array.isArray(matches) ? matches : []).filter((m) => isObj(m) && m.currency === 'EGP' && Number.isFinite(Number(m.price)) && Number(m.price) > 0).map((m) => Number(m.price));
  if (!p.length) return null;
  return { n: p.length, min: Math.min(...p), max: Math.max(...p), avg: Math.round(p.reduce((a, x) => a + x, 0) / p.length) };
}
/** Our price beside the average: how many percent over (+) or under (−) it, a whole number — null without both. */
export function gapOf(ours, stats) {
  const o = Number(ours); if (!stats || !Number.isFinite(o) || o <= 0 || !(stats.avg > 0)) return null;
  return Math.round(((o - stats.avg) / stats.avg) * 100);
}
/** A stored row's matches as they are answered: the shape checked again (a row is never trusted whole). */
export function storedMatches(v) {
  return (Array.isArray(v) ? v : []).filter((m) => isObj(m) && https(m.link, 600) && Number.isFinite(Number(m.price)) && Number(m.price) > 0).slice(0, MATCH_MAX)
    .map((m) => ({ source: line(m.source, 80), title: line(m.title, 200), link: m.link, price: Number(m.price), currency: line(m.currency, 6) || '?',
      stock: m.stock === true ? true : m.stock === false ? false : null, thumb: typeof m.thumb === 'string' && GTHUMB.test(m.thumb) ? m.thumb : null }));
}

const n0 = (v) => Math.round(Number(v) || 0).toLocaleString('en-US');
export const STATE_WORD = Object.freeze({ not_linked: 'SerpApi مش مربوط لسه', unauthorized: 'مفتاح SerpApi مرفوض', quota: 'باقة SerpApi خلصت الشهر ده',
  waiting: 'حد النهارده خلص — كمّل بكرة', provider: 'SerpApi ماردّش', failed: 'SerpApi ماردّش', missing: 'المنتج ده مش ظاهر عندي', no_image: 'المنتج ده مالوش صورة على الموقع',
  image: 'الصورة دي ماتنفعش — JPG أو PNG أو WebP لحد 500 كيلو' });
export const LENS_NOTE = 'النتايج منتجات شبهه بالصورة من جوجل لينس — مش لازم نفس المنتج بالظبط، والسعر زي ما المحل كاتبه.';
/** One product's line in the answer. `it` = { name, sku, price (ours), state, matches, stats, seen }. */
export function itemLine(it) {
  const head = '• ' + it.name + (it.sku ? ' (' + it.sku + ')' : '') + (it.price ? ' — سعرنا ' + n0(it.price) + ' ج.م' : '') + ': ';
  if (it.state !== 'ok' && it.state !== 'cached') return head + (STATE_WORD[it.state] || STATE_WORD.failed);
  const M = Array.isArray(it.matches) ? it.matches : []; const s = it.stats; const other = M.filter((m) => m.currency !== 'EGP').length;
  if (!M.length) return head + 'مالقيتش منافسين بسعر' + (it.seen && it.seen.unpriced ? ' (' + n0(it.seen.unpriced) + ' نتيجة شبهه من غير سعر)' : '');
  const gap = gapOf(it.price, s);
  return head + (s ? n0(s.n) + ' منافس بالجنيه — أقل ' + n0(s.min) + ' · أعلى ' + n0(s.max) + ' · متوسط ' + n0(s.avg)
    + (gap == null ? '' : gap === 0 ? ' (سعرنا زي المتوسط)' : ' (سعرنا ' + (gap > 0 ? 'أعلى' : 'أقل') + ' من المتوسط بـ ' + n0(Math.abs(gap)) + '%)') : 'مفيش سعر بالجنيه')
    + (other ? ' · ' + n0(other) + ' بعملة تانية' : '');
}
/**
 * The answer's text. `items` as itemLine takes them, `state` = the whole read's ('ok' or why nothing was read), `left` = what the
 * plan has left after it (null unknown).
 */
export function answerText(items, state, left) {
  const L = Array.isArray(items) ? items : [];
  const read = L.filter((it) => it.state === 'ok' || it.state === 'cached');
  if (!read.length) {
    // nothing read: one reason for all = that reason (and where to fix it); different ones = each product's own
    if (L.length > 1 && new Set(L.map((it) => it.state)).size > 1) return ['مادوّرتش على حاجة:', ...L.map(itemLine)].join('\n').slice(0, 3900);
    const why = STATE_WORD[state] || STATE_WORD.failed;
    return why + (state === 'not_linked' ? ' — المفتاح المجاني بيتحط من «الإعدادات › الربط بالمنصات › SerpApi».' : '.');
  }
  const head = 'دوّرت على ' + (read.length === 1 ? 'منتج واحد' : n0(read.length) + ' منتجات') + ' بجوجل لينس (مصر):';
  return [head, ...L.map(itemLine), '\n' + LENS_NOTE, left == null ? '' : 'باقي ' + n0(left) + ' بحث في باقة SerpApi الشهر ده.'].filter(Boolean).join('\n').slice(0, 3900);
}
