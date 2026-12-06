/* Ibtekr — «الرد الآلي»'s answers from the system's data (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — decisions 19–23).
   Pure: what a message points at and the variables an inquiry's text needs, out of rows the runner (_shared/ar-read.ts) read. No database.

     productQuery(text)                 → { sku, slug, words } — a SKU, a product link's slug, the words left to search a name by
     pickProduct(rows, q)               → the one published product the message names, or null (two that tie = null: ask — decision 20)
     productVars(p, mode, en)           → { المنتج, السعر, المقاسات, الألوان, الخامة, الوزن, الستايل, المخزون }
     orderNumberIn(text)                → the order's number written in the message (4–9 digits), or ''
     orderVars(o, lines, ctx)           → { رقم_الأوردر, حالة_الأوردر, حالة_التأكيد, تاريخ_التأكيد, ميعاد_الشحن, المنتجات, إجمالي_الأوردر,
                                           العربون, المتبقي, حالة_المنتجات, التأخير, طرق_الدفع } — the customer's own order, never a phone
     ticketVars(t, en)                  → { رقم_الطلب, نوع_الطلب, حالة_الطلب } — the words the page shows
     fillAll(tpl, vars)                 → { text, missing } — a variable without a value is `missing`: the runner hands the message to the team
                                           rather than send a broken line
   Only what the person may hear: the customer's own orders, a published product's public facts — no phone, no address, no maker. */

const str = (v) => String(v == null ? '' : v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const norm = (s) => str(s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\s+/g, ' ').trim();
export const money = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString('en-US') + ' ج.م' : '');
const moneyEn = (n) => (Number.isFinite(Number(n)) ? 'EGP ' + Math.round(Number(n)).toLocaleString('en-US') : '');
export const arDay = (iso, en) => { const t = Date.parse(str(iso)); return Number.isFinite(t) ? new Intl.DateTimeFormat(en ? 'en-GB' : 'ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long' }).format(new Date(t)) : ''; };
// a run of digits like a phone never passes (a product's name or a gateway's title) — a size like «40×180» stays
const noPhone = (s) => str(s).replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

// the words that say what is asked, not which product — they never pick a product by name
const STOP = new Set(['بكام', 'بكم', 'سعر', 'السعر', 'سعره', 'تمن', 'كام', 'المقاس', 'مقاس', 'مقاسات', 'المقاسات', 'مقاسه', 'ابعاد', 'الابعاد', 'لون', 'الوان', 'الالوان',
  'لونه', 'الوانه', 'خامه', 'الخامه', 'خامته', 'معمول', 'وزن', 'الوزن', 'وزنه', 'ستايل', 'الستايل', 'متاح', 'متوفر', 'موجود', 'خلص', 'عايز', 'عاوز', 'عايزه', 'ممكن',
  'لو', 'سمحت', 'سمحتي', 'ده', 'دي', 'دا', 'هو', 'هي', 'ايه', 'اي', 'كام', 'في', 'من', 'على', 'علي', 'عن', 'و', 'يا', 'بتاع', 'بتاعه', 'بتاعت', 'المنتج', 'منتج',
  'القطعه', 'قطعه', 'الحاجه', 'حاجه', 'لسه', 'كده', 'كدا', 'اعرف', 'اسال', 'سؤال', 'price', 'how', 'much', 'cost', 'size', 'color', 'colors', 'colour', 'material',
  'weight', 'style', 'available', 'stock', 'the', 'this', 'is', 'of', 'a', 'please', 'want', 'what', 'product', 'item', 'do', 'you', 'have', 'in']);
// a SKU: letters then a digit somewhere (IBTANTCH010-BUR) — «price» or «size» never is one
const SKU_RE = /\b([A-Z]{2,}[A-Z0-9]*\d[A-Z0-9]*(?:-[A-Z0-9]+)*)\b/i;
export function productQuery(text) {
  const raw = str(text);
  const sku = (SKU_RE.exec(raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) || [])[1] || '';
  let slug = '';
  const link = /https?:\/\/\S+/i.exec(raw);
  if (link) { const m = /\/product\/([^/?#\s]+)/i.exec(link[0]); if (m) { try { slug = decodeURIComponent(m[1]).toLowerCase(); } catch { slug = m[1].toLowerCase(); } } }
  const rest = norm(raw.replace(/https?:\/\/\S+/gi, ' ').replace(sku ? new RegExp(sku.replace(/[-]/g, '\\-'), 'ig') : /$^/, ' '))
    .replace(/[^؀-ۿa-z0-9 ]+/g, ' ');
  const words = [...new Set(rest.split(' ').map((w) => (/^ال[؀-ۿ]{3,}$/.test(w) ? w.slice(2) : w)).filter((w) => w.length >= 3 && !STOP.has(w) && !STOP.has('ال' + w) && !/^\d+$/.test(w)))].slice(0, 8);
  return { sku: sku.toUpperCase(), slug, words };
}
const bare = (s) => norm(s).replace(/[^؀-ۿa-z0-9 ]+/g, ' ').split(' ').map((w) => (/^ال[؀-ۿ]{3,}$/.test(w) ? w.slice(2) : w)).join(' ');
const pathOf = (u) => { try { return decodeURIComponent(new URL(str(u)).pathname).toLowerCase(); } catch { return ''; } };
/** rows: products ({ id, sku, name, permalink, status, trashed_at }); the SKU, then the link, then the name (most of his words, in one product only) */
export function pickProduct(rows, q) {
  const L = (Array.isArray(rows) ? rows : []).filter((p) => isObj(p) && p.status === 'publish' && !p.trashed_at);
  if (!L.length || !q) return null;
  if (q.sku) { const s = q.sku.toUpperCase(); const hit = L.find((p) => str(p.sku).toUpperCase() === s) || L.find((p) => s.startsWith(str(p.sku).toUpperCase()) && str(p.sku).length >= 6); if (hit) return hit; }
  if (q.slug) { const hit = L.find((p) => pathOf(p.permalink).replace(/\/$/, '').endsWith('/' + q.slug.replace(/\/$/, ''))); if (hit) return hit; }
  const W = Array.isArray(q.words) ? q.words : [];
  if (!W.length) return null;
  const scored = L.map((p) => { const n = ' ' + bare(p.name) + ' '; const hit = W.filter((w) => n.includes(' ' + w + ' ') || (w.length >= 4 && n.includes(w))).length; return { p, hit }; })
    .filter((x) => x.hit >= Math.min(2, W.length) && x.hit >= Math.ceil(W.length / 2));
  if (!scored.length) return null;
  // one product holds the most words — two or more = he didn't say which (decision 20 asks again)
  const max = Math.max(...scored.map((x) => x.hit)); const top = scored.filter((x) => x.hit === max);
  return top.length === 1 ? top[0].p : null;
}
const list = (v) => (Array.isArray(v) ? v.map((x) => noPhone(x)).filter(Boolean).slice(0, 12).join(' · ') : '');
const STOCK = { instock: ['متاح', 'is available'], onbackorder: ['متاح بالطلب', 'is available to order'], outofstock: ['خلص حاليًا', 'is out of stock right now'] };
export function productVars(p, en) {
  if (!isObj(p)) return {};
  const a = isObj(p.attrs) ? p.attrs : {}; const L = en ? 1 : 0;
  const qty = Number(p.stock_quantity); const few = p.stock_status === 'instock' && p.manage_stock && Number.isFinite(qty) && qty > 0 && qty <= 3;
  const w = list(a.weight) || (Number(p.weight) > 0 ? str(Number(p.weight)) + (en ? ' kg' : ' كيلو') : '');
  return {
    'المنتج': noPhone(p.name).slice(0, 80), 'السعر': Number(p.price) > 0 ? (en ? moneyEn(p.price) : money(p.price)) : '',
    'المقاسات': list(a.size), 'الألوان': list(a.colors), 'الخامة': list(a.material), 'الوزن': w, 'الستايل': list(a.style),
    'المخزون': STOCK[str(p.stock_status)] ? STOCK[str(p.stock_status)][L] + (few ? (en ? ' — only ' + qty + ' left' : '، وفاضل منه ' + qty) : '') : '',
  };
}
export function orderNumberIn(text) {
  const t = str(text).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  // an order's number: 4–9 digits on their own (a phone — 10 digits and more, or a leading 0 / +20 — never)
  for (const m of t.matchAll(/(?:^|[^\d+])(\d{4,9})(?!\d)/g)) { if (!/^0/.test(m[1])) return m[1]; }
  return '';
}
const DL_WORD = { ok: ['في ميعاده', 'on time'], risk: ['في ميعاده', 'on time'], late: ['اتأخر شوية عن ميعاده', 'a little late'] };
/** o: the order row; lines: its live lines ({ name, qty, status }); ctx: { shipIso, delay: ok | risk | late, today, payMethods, en } */
export function orderVars(o, lines, ctx = {}) {
  if (!isObj(o)) return {};
  const x = {}; const put = (k, v) => { const s = str(v).trim(); if (s) x[k] = s; }; const en = !!ctx.en; const M = en ? moneyEn : money;
  put('رقم_الأوردر', o.number ? '#' + str(o.number) : '');
  put('حالة_الأوردر', str(o.status_label || o.status)); put('حالة_التأكيد', str(o.confirm));
  if (o.confirm_at && /^مؤكد/.test(str(o.confirm))) put('تاريخ_التأكيد', arDay(o.confirm_at, en));
  const total = Number(o.total); const dep = Number(o.deposit) > 0 ? Number(o.deposit) : 0;
  if (Number.isFinite(total) && total > 0) { put('إجمالي_الأوردر', M(total)); put('المتبقي', M(Math.max(0, total - dep))); put('العربون', M(dep)); }
  const L = (Array.isArray(lines) ? lines : []).filter((it) => isObj(it) && it.name);
  const q = (it) => (Number(it.qty) > 1 ? ' × ' + Math.round(Number(it.qty)) : '');
  if (L.length) {
    put('المنتجات', L.slice(0, 6).map((it) => noPhone(it.name).slice(0, 40) + q(it)).join('، ') + (L.length > 6 ? ' و' + (L.length - 6) + ' تانيين' : ''));
    put('حالة_المنتجات', L.slice(0, 6).map((it) => noPhone(it.name).slice(0, 40) + (str(it.status).trim() ? ' — ' + str(it.status).trim() : '')).join('، '));
  }
  // the ship day only ahead of today — a day gone by would promise what didn't happen (the team answers that)
  if (ctx.shipIso && (!ctx.today || str(ctx.shipIso).slice(0, 10) >= ctx.today)) put('ميعاد_الشحن', arDay(ctx.shipIso, en));
  if (ctx.delay && DL_WORD[ctx.delay] && ctx.delay !== 'late') put('التأخير', DL_WORD[ctx.delay][en ? 1 : 0]);
  put('طرق_الدفع', noPhoneless(ctx.payMethods));
  return x;
}
// the admin's own line for the customers (decision 23) — it may carry the wallet's number on purpose, so it passes as written (≤ 300)
const noPhoneless = (s) => str(s).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
// a request's words as the page shows them (the tickets' domain — block 05: TYPES / STATUSES)
const T_TYPE = { customer: ['مشكلة عميل', 'customer issue'], vendor: ['مشكلة مبتكر', 'maker issue'], internal: ['طلب داخلي', 'internal request'] };
const T_STATUS = { open: ['مفتوح', 'open'], in_progress: ['جاري العمل', 'in progress'], waiting: ['بانتظار الرد', 'waiting for a reply'], resolved: ['تم الحل', 'resolved'], closed: ['مغلق', 'closed'] };
export const TICKET_OPEN = ['open', 'in_progress', 'waiting'];
export const ticketVars = (t, en) => (isObj(t) ? { 'رقم_الطلب': t.id != null ? 'TKT-' + str(t.id).padStart(4, '0') : '',
  'نوع_الطلب': (T_TYPE[str(t.type)] || [])[en ? 1 : 0] || '', 'حالة_الطلب': (T_STATUS[str(t.status)] || [])[en ? 1 : 0] || '' } : {});
/** fills every {variable} of the text; one without a value → `missing` (the runner hands it to the team) */
export function fillAll(tpl, vars) {
  const v = isObj(vars) ? vars : {}; const missing = [];
  const text = str(tpl).replace(/\{([^{}\s]{1,30})\}/g, (m, k) => { const x = v[k]; if (x == null || str(x).trim() === '') { if (!missing.includes(k)) missing.push(k); return ''; } return str(x); })
    .replace(/[ \t]+([،,.!؟?])/g, '$1').replace(/ {2,}/g, ' ').trim();
  return { text, missing };
}
export const ASK_PRODUCT = ['ابعتلي اسم المنتج أو لينكه من الموقع 🙏', "Send me the product's name or its link from the site 🙏"];
export const CHOOSE_ORDER = ['عندك أكتر من أوردر مفتوح — تقصد أنهي؟', 'You have more than one open order — which one?'];
