/* Ibtekr — «الرد الآلي»'s answers from the system's data (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4 — decisions 19–23).
   Pure: what a message points at and the variables an inquiry's text needs, out of rows the runner (_shared/ar-read.ts) read. No database.

     productQuery(text)                 → { sku, slug, words } — a SKU, a product link's slug, the words left to search a name by
     pickProduct(rows, q)               → the one published product the message names, or null (two that tie = null: ask — decision 20)
     productVars(p, mode, en)           → { المنتج, السعر, المقاسات, الألوان, الخامة, الوزن, الستايل, المخزون }
     orderNumberIn(text)                → the order's number written in the message (4–9 digits), or ''
     orderVars(o, lines, ctx)           → { رقم_الأوردر, حالة_الأوردر, حالة_التأكيد, تاريخ_التأكيد, ميعاد_الشحن, المنتجات, إجمالي_الأوردر,
                                           العربون, المتبقي, حالة_المنتجات, التأخير, طرق_الدفع } — the customer's own order, never a phone
     ticketVars(t, en)                  → { رقم_الطلب, نوع_الطلب, حالة_الطلب } — the words the page shows
     trimAll(tpl, vars, en)             → a customer's reply or request with what is known — a variable without a value takes its phrase with it
     fillAll(tpl, vars)                 → { text, missing } — a variable without a value is `missing`: the runner hands the message to the team
                                           rather than send a broken line
   4b — the makers' own (decisions 25–28):
     periodIn(text) / periodRange(key, today, weekStart) / PERIOD_CHOICES / CHOOSE_PERIOD — «النهارده» · «الشهر ده» · «آخر أسبوعين» …
     makerSubsVars(rows, confirmed, en) → { fresh, late, vars: { الجديد, أرقام_الأوردرات, المتأخر, أرقام_المتأخر } }
     pickupVars · balanceVars («الصافي») · withdrawVars · transferVars («دورية التحويل») · movesVars · lostVars · makerProductVars
     govIn(text, en) · abroad(text) · offersLine(p, count, en) — «معلومات إبتكر» for the customers (2026-12-23-autoreply-customers.md)
     MAKER_EMPTY — the plain line when there is nothing to list (never «عندك 0 …: .»)
   Only what the person may hear: the customer's own orders, a published product's public facts — no phone, no address, no maker; the
   maker's own rows — no customer, no bank account, no commission. */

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
  'weight', 'style', 'available', 'stock', 'the', 'this', 'is', 'of', 'a', 'please', 'want', 'what', 'product', 'item', 'do', 'you', 'have', 'in',
  'منتجي', 'منتجاتي', 'بتاعي', 'كميه', 'الكميه', 'فاضل', 'المخزون', 'مخزون', 'my']);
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
  // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): his order's shipment — the stage in the system's words, the company,
  // the tracking number and its link (order_tracking; nothing when the order isn't shipped yet — the team answers that)
  const sh = isObj(ctx.ship) ? ctx.ship : null;
  if (sh) {
    if (['label', 'waiting'].includes(str(sh.stage))) x['لسه_ماخرجش'] = '1';
    put('حالة_الشحن', (SHIP_WORD[str(sh.stage)] || [])[en ? 1 : 0] || ''); put('شركة_الشحن', str(sh.company).slice(0, 40)); put('رقم_التتبع', str(sh.tracking));
    put('لينك_التتبع', /^https:\/\/[^\s<>"']+$/.test(str(sh.link)) ? str(sh.link).slice(0, 300) : '');
    const ms = Date.parse(str(sh.at)); const now = ctx.today ? Date.parse(ctx.today + 'T12:00:00Z') : Date.now();
    if (Number.isFinite(ms)) { const d = Math.max(0, Math.floor((now - ms) / 86400000)); put('أيام_في_المرحلة', d ? (en ? d + (d === 1 ? ' day' : ' days') : d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + (d <= 10 ? ' أيام' : ' يوم')) : (en ? 'today' : 'النهارده')); }
  }
  return x;
}
// the shipment's stages in the customer's words (= «القوائم والحالات › مراحل الشحن» — DEF_SHOWN.ship in block 17)
export const SHIP_WORD = { label: ['لسه مفيش بيك أب', 'no courier asked for yet'], waiting: ['مستني المندوب', 'waiting for the courier'], picked: ['اتستلمت منا', 'picked up from us'],
  transit: ['في الطريق', 'in transit'], out: ['خرجت للتوصيل', 'out for delivery'], delivered: ['اتسلّمت', 'delivered'], failed: ['محاولة توصيل اتأجلت', 'a delivery attempt was postponed'],
  returning: ['راجعة لينا', 'on its way back to us'], returned: ['رجعتلنا', 'back with us'], lost: ['فيها مشكلة والفريق بيتابعها', 'has a problem — our team is on it'], damaged: ['فيها مشكلة والفريق بيتابعها', 'has a problem — our team is on it'], cancelled: ['اتلغت', 'cancelled'] };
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
/** a customer's text with what the system knows (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 2): a variable without a value
 *  takes its small phrase with it — never a hole («أوردرك :  .») — and the sentence stays whole: «({المنتجات})» and «: {المنتجات}» go,
 *  {المنتج} reads «المنتج», the order's number is left out, «يا {الاسم}» goes with the name, and a phrase with any other hole is dropped.
 *  '' = nothing left to say. */
const NEUTRAL = { 'المنتج': ['المنتج', 'the item'] };
export function trimAll(tpl, vars, en = false) {
  const v = isObj(vars) ? vars : {}; const has = (k) => v[k] != null && str(v[k]).trim() !== ''; const VAR = /\{([^{}\s]{1,30})\}/g;
  const hole = (s) => { for (const m of s.matchAll(VAR)) if (!has(m[1])) return true; return false; };
  const put = (s) => s.replace(VAR, (_m, k) => str(v[k]));
  let t = str(tpl); if (!hole(t)) return put(t).trim();
  // «تقدر تتابعه من هنا: {لينك}» goes whole with its link
  t = t.replace(/[^.،—\n🚚]*(?:من هنا|here)\s*:\s*\{[^{}\s]{1,30}\}/gu, (m) => (hole(m) ? '' : m)).replace(/\s*\([^()]*\)/g, (m) => (hole(m) ? '' : m))
    .replace(/\s*(?:يا\s+)?\{(?:الاسم|العميل|العضو)\}/g, (m) => (hole(m) ? '' : m))
    .replace(/\{(المنتج)\}/g, (m, k) => (has(k) ? m : NEUTRAL[k][en ? 1 : 0])).replace(/لـ\s*المنتج/g, 'للمنتج')
    .replace(/\s*\{رقم_الأوردر\}/g, (m) => (hole(m) ? '' : m))
    .replace(/:\s*\{([^{}\s]{1,30})\}(?=\s*[.،؟!]|\s*$)/gm, (m, k, at, all) => {
      // «المقاسات: {المقاسات}» on a line of its own goes with its label; after a sentence («… من أوردرك: {المنتجات}.») only the list goes
      const from = all.lastIndexOf('\n', at) + 1; return has(k) || !all.slice(from, at).trim().includes(' ') ? m : ''; });
  return t.split('\n').map((line) => {
    if (!line.trim()) return line;
    const kept = (line.match(/[^.؟?!،—🙏👋👌🚚✅]+[.؟?!،—🙏👋👌🚚✅\s]*|[.؟?!،—🙏👋👌🚚✅\s]+/gu) || [line]).filter((p) => !hole(p)).join('');
    return /[\p{L}\p{N}]/u.test(kept) ? put(kept) : null;
  }).filter((x) => x !== null).join('\n').replace(/[ \t]+([،,.!؟?])/g, '$1').replace(/ {2,}/g, ' ').replace(/[ \t]*[،—][ \t]*$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
export const ASK_PRODUCT = ['ابعتلي اسم المنتج أو لينكه من الموقع 🙏', "Send me the product's name or its link from the site 🙏"];
export const CHOOSE_ORDER = ['عندك أكتر من أوردر مفتوح — تقصد أنهي؟', 'You have more than one open order — which one?'];

// ---------------------------------------------------------------- 4b — the makers' own (decisions 25–28)
// «النهارده» · «الشهر ده» · «آخر أسبوعين» — and the other words a period is said by (decision 26 = the team's decision 21)
const PERIOD_WORDS = [
  ['last_month', /الشهر (اللي|الي) فات|الشهر الماضي|last month/], ['two_weeks', /(اخر|آخر) (اسبوعين|أسبوعين)|last (two|2) weeks/],
  ['yesterday', /امبارح|إمبارح|البارح|yesterday/], ['week', /(الاسبوع|الأسبوع) (ده|دا|دي)|هذا الاسبوع|this week/],
  ['month', /(الشهر) (ده|دا)|هذا الشهر|this month/], ['today', /النهارده|انهارده|النهاردة|انهاردة|اليوم|today/],
];
export const PERIOD_LABEL = { today: ['النهارده', 'today'], yesterday: ['إمبارح', 'yesterday'], week: ['الأسبوع ده', 'this week'], two_weeks: ['آخر أسبوعين', 'the last two weeks'],
  month: ['الشهر ده', 'this month'], last_month: ['الشهر اللي فات', 'last month'] };
export const PERIOD_CHOICES = [{ label: 'النهارده', labelEn: 'Today', to: 'period:today' }, { label: 'الشهر ده', labelEn: 'This month', to: 'period:month' },
  { label: 'آخر أسبوعين', labelEn: 'The last two weeks', to: 'period:two_weeks' }];
export const CHOOSE_PERIOD = ['عايز تعرف عن أنهي فترة؟', 'For which period?'];
/** the period a message names ('' = none): today · yesterday · week · two_weeks · month · last_month */
export function periodIn(text) {
  const t = str(text).toLowerCase().replace(/[أإآ]/g, (c) => (c === 'آ' ? 'آ' : 'ا')).replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const u = str(text).toLowerCase();
  for (const [k, re] of PERIOD_WORDS) if (re.test(t) || re.test(u)) return k;
  return '';
}
const addDay = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** the period's days (Cairo, both ends in): { from, to } — week = from the week's first day (weekStart: 0 Sunday … 6 Saturday) */
export function periodRange(key, today, weekStart = 6) {
  const t = str(today).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  if (key === 'today') return { from: t, to: t };
  if (key === 'yesterday') { const y = addDay(t, -1); return { from: y, to: y }; }
  if (key === 'week') { const dow = new Date(t + 'T12:00:00Z').getUTCDay(); return { from: addDay(t, -((dow - weekStart + 7) % 7)), to: t }; }
  if (key === 'two_weeks') return { from: addDay(t, -13), to: t };
  if (key === 'month') return { from: t.slice(0, 8) + '01', to: t };
  if (key === 'last_month') { const first = t.slice(0, 8) + '01'; const end = addDay(first, -1); return { from: end.slice(0, 8) + '01', to: end }; }
  return null;
}
const inRange = (day, r) => { const d = str(day).slice(0, 10); return !!r && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= r.from && d <= r.to; };
// Arabic counts: 1 = «… واحدة», 2 = the dual, 3–10 = the plural, 11+ = the singular
const countAr = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many);
const countEn = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const numsLine = (keys, en) => keys.slice(0, 10).map((k) => '#' + k).join('، ') + (keys.length > 10 ? (en ? ' and ' + (keys.length - 10) + ' more' : ' و' + (keys.length - 10) + ' تانيين') : '');
// a line that is done with: shipped / returned / cancelled — never «new», never late
const LINE_OVER = /^(تم الشحن|مرتجع|ملغي)/;
/** rows: the maker's lines as _shared/portal.js makerLines() returns them (each { order, n, open, ss, exp, delivery }); confirmed: the
 *  numbers of his orders that are confirmed. New = a confirmed, open sub-order of his he was not told about yet (no notify date —
 *  decision 25); late = an open line «متأخر» by the delay rules. One sub-order counts once (its number, else the order's). */
export function makerSubsVars(rows, confirmed, en) {
  const L = (Array.isArray(rows) ? rows : []).filter((r) => isObj(r) && r.open && !LINE_OVER.test(str(r.ss)));
  const C = confirmed instanceof Set ? confirmed : new Set(Array.isArray(confirmed) ? confirmed.map(String) : []);
  const key = (r) => str(r.n || r.order);
  const fresh = [...new Set(L.filter((r) => !r.exp && C.has(str(r.order))).map(key))];
  const late = [...new Set(L.filter((r) => r.delivery === 'late').map(key))];
  return { fresh, late, vars: { 'الجديد': String(fresh.length), 'أرقام_الأوردرات': fresh.length ? numsLine(fresh, en) : '', 'المتأخر': String(late.length), 'أرقام_المتأخر': late.length ? numsLine(late, en) : '' } };
}
const SLOT = { '10:00 to 13:00': ['من 10 الصبح لـ 1 الضهر', '10 AM – 1 PM'], '13:00 to 16:00': ['من 1 الضهر لـ 4 العصر', '1 PM – 4 PM'] };
const dayName = (iso, en) => { const d = str(iso).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Intl.DateTimeFormat(en ? 'en-GB' : 'ar-EG', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00Z')) : ''; };
const dayOnly = (iso, en) => { const d = str(iso).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Intl.DateTimeFormat(en ? 'en-GB' : 'ar-EG', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(new Date(d + 'T12:00:00Z')) : ''; };
/** p: the maker's next bosta_pickups row (scheduled today or later, not failed) → { ميعاد_البيك_أب } */
export function pickupVars(p, en) {
  if (!isObj(p) || !p.scheduled_date) return {};
  const slot = SLOT[str(p.slot)]; const day = dayName(p.scheduled_date, en);
  return { 'ميعاد_البيك_أب': day + (slot ? (en ? ', ' : '، ') + slot[en ? 1 : 0] : '') };
}
/** ledger: _shared/portal.js makerLedger() — «الصافي» as the accounts page and the portal show it (decision 27) */
export function balanceVars(ledger, en) {
  if (!isObj(ledger) || !Number.isFinite(Number(ledger.net))) return {};
  const n = Number(ledger.net); const M = en ? moneyEn : money;
  const v = n > 0 ? M(n) + (en ? ' in your favour' : ' ليك') : n < 0 ? M(-n) + (en ? ' owed by you' : ' عليك') : (en ? 'zero — your account is settled' : 'صفر — حسابك متصفّي');
  return { 'الرصيد': v };
}
const WD_WORD = { pending: ['طلب جديد — مستني الموافقة', 'new — waiting for approval'], approved: ['تم الدفع', 'paid'], paid: ['تم الدفع', 'paid'],
  rejected: ['اترفض', 'rejected'], cancelled: ['اترفض', 'rejected'] };
/** w: his latest dokan_withdrawals row → { مبلغ_الطلب, حالة_الطلب, تاريخ_الطلب, طلب_السحب } (the date as Dokan wrote it — the site's day) */
export function withdrawVars(w, en) {
  if (!isObj(w) || !(Number(w.amount) > 0)) return {};
  const M = en ? moneyEn : money; const st = (WD_WORD[str(w.status)] || [])[en ? 1 : 0] || ''; const day = dayOnly(w.requested_at, en);
  const x = { 'مبلغ_الطلب': M(w.amount), 'حالة_الطلب': st, 'تاريخ_الطلب': day };
  if (st) x['طلب_السحب'] = M(w.amount) + ' — ' + st + (day ? ' (' + day + ')' : '');
  return x;
}
/** days: «دورية التحويل» (settings payments.payout.days — the days of the month); today → { ميعاد_التحويل } the nearest one, today included (decision 28) */
export function transferVars(days, today, en) {
  const D = [...new Set((Array.isArray(days) ? days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 31))].sort((a, b) => a - b);
  const t = str(today).slice(0, 10); if (!D.length || !/^\d{4}-\d{2}-\d{2}$/.test(t)) return {};
  const [y, m, d] = t.split('-').map(Number);
  const last = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate(); // mm 1-based
  const pick = (yy, mm, from) => { const L2 = last(yy, mm); for (const x of D) { const day = Math.min(x, L2); if (day >= from) return day; } return 0; };
  let yy = y, mm = m; let day = pick(yy, mm, d);
  if (!day) { mm += 1; if (mm > 12) { mm = 1; yy += 1; } day = pick(yy, mm, 1); }
  const iso = yy + '-' + String(mm).padStart(2, '0') + '-' + String(day).padStart(2, '0');
  return { 'ميعاد_التحويل': iso === t ? (en ? 'today' : 'النهارده') : (en ? 'on ' : 'يوم ') + dayOnly(iso, en) };
}
/** moves: his acc_vendor_moves (not voided); r: the period → { الفترة, الحركات, العرابين, المواصلات } and n (none = the empty line) */
export function movesVars(moves, key, r, en) {
  const L = (Array.isArray(moves) ? moves : []).filter((m) => isObj(m) && !m.voided_at && inRange(m.on_date, r) && Number(m.amount) > 0);
  const M = en ? moneyEn : money; const sum = (k) => L.filter((m) => m.direction === 'withdraw' && m.kind === k).reduce((s, m) => s + Number(m.amount), 0);
  const n = L.length;
  return { n, vars: { 'الفترة': (PERIOD_LABEL[key] || ['', ''])[en ? 1 : 0], 'الحركات': n ? (en ? countEn(n, 'entry', 'entries') : countAr(n, 'حركة واحدة', 'حركتين', 'حركات', 'حركة')) : '',
    'العرابين': M(sum('عربون')), 'المواصلات': M(sum('مواصلات')) } };
}
/** lots: his inv_lots «مفقود» (day = since, else created_at); r: the period → { الفترة, المفقودات, المنتجات } and n */
export function lostVars(lots, key, r, en) {
  const L = (Array.isArray(lots) ? lots : []).filter((l) => isObj(l) && l.status === 'مفقود' && inRange(l.since || l.created_at, r));
  const n = L.length;
  return { n, vars: { 'الفترة': (PERIOD_LABEL[key] || ['', ''])[en ? 1 : 0], 'المفقودات': n ? (en ? countEn(n, 'piece', 'pieces') : countAr(n, 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة')) : '',
    'المنتجات': L.slice(0, 6).map((l) => noPhone(l.name).slice(0, 40)).filter(Boolean).join('، ') + (n > 6 ? (en ? ' and ' + (n - 6) + ' more' : ' و' + (n - 6) + ' تانيين') : '') } };
}
/** the maker's product (published, his own): { منتج_المبتكر, القيمة } — the value the inquiry asks (d details + mode, or d stock) */
export function makerProductVars(p, d, mode, en) {
  const v = productVars(p, en); if (!v['المنتج']) return {};
  const KEY = { price: 'السعر', size: 'المقاسات', colors: 'الألوان', material: 'الخامة', weight: 'الوزن', style: 'الستايل' };
  const val = d === 'stock' ? v['المخزون'] : v[KEY[mode] || 'السعر'];
  return { ...v, 'منتج_المبتكر': v['المنتج'], 'القيمة': val || '' };
}
// nothing to list: one plain line instead of the template (a count of 0 with an empty list would read broken) — decision 25
export const MAKER_EMPTY = {
  new: ['مفيش أوردرات فرعية جديدة ليك دلوقتي 👌', 'You have no new sub-orders right now 👌'],
  late: ['مفيش أوردرات فرعية متأخرة عندك دلوقتي 👌', 'You have no late sub-orders right now 👌'],
  pickup: ['مفيش بيك أب متحدد ليك لسه — هنبلغك أول ما يتحدد.', 'No pickup is booked for you yet — we will tell you as soon as one is.'],
  withdraw: ['مفيش طلب سحب ليك لسه.', 'You have no withdrawal request yet.'],
  moves: ['مفيش حركات اتسجّلت على حسابك {الفترة}.', 'No entries on your account {الفترة}.'],
  lost: ['مفيش قطع اتعلّمت مفقودة ليك {الفترة} 👌', 'No pieces of yours were marked lost {الفترة} 👌'],
};

// ---------------------------------------------------------------- «معلومات إبتكر» (2026-12-23-autoreply-customers.md decisions 7 and 8)
// the governorates as a customer writes them (woo_states' codes): [code, his name for it, the words — folded by norm(); a city says its governorate]
const GOV = [
  ['EG-23', 'البحر الأحمر', 'البحر الاحمر|الغردقه|الجونه|سفاجا|القصير|مرسي علم|راس غارب|red sea|hurghada|gouna'],
  ['EG-26', 'جنوب سيناء', 'جنوب سينا(?:ء)?|شرم(?: الشيخ)?|دهب|نويبع|طابا|سانت كاترين|sharm|dahab|south sinai'],
  ['EG-03', 'الساحل الشمالي', 'الساحل(?: الشمالي)?|مارينا|العلمين|north coast|sahel'],
  ['EG-28', 'مطروح', 'مطروح|مرسي مطروح|سيوه|الضبعه|matrouh|matruh|siwa'],
  ['EG-24', 'الوادي الجديد', 'الوادي الجديد|الخارجه|الداخله|new valley'],
  ['EG-06', 'القليوبية', 'القليوبيه|قليوبيه|بنها|شبرا الخيمه|قليوب|الخانكه|العبور|طوخ|القناطر|qalyubia|kalioubia|banha|obour'],
  ['EG-02', 'الإسكندرية', 'الاسكندريه|اسكندريه|سكندريه|العجمي|سموحه|برج العرب|alex|alexandria|eskendereya|iskandariya'],
  ['EG-25', 'الجيزة', 'الجيزه|جيزه|اكتوبر|الشيخ زايد|زايد|المهندسين|الدقي|الهرم|فيصل|العجوزه|امبابه|حدائق الاهرام|البدرشين|نيو جيزه|giza|october|zayed|haram|dokki|mohandessin'],
  ['EG-01', 'القاهرة', 'القاهره|قاهره|مدينه نصر|التجمع|مصر الجديده|المعادي|الرحاب|مدينتي|الشروق|بدر|حلوان|المقطم|الزمالك|شبرا|عين شمس|المرج|المطريه|الزيتون|العباسيه|وسط البلد|المنيل|النزهه|cairo|nasr city|maadi|tagamo3?|new cairo|rehab|madinaty|heliopolis|shorouk|zamalek|mokattam'],
  ['EG-05', 'الدقهلية', 'الدقهليه|دقهليه|المنصوره|ميت غمر|طلخا|dakahlia|mansoura'],
  ['EG-07', 'الغربية', 'الغربيه|غربيه|طنطا|المحله(?: الكبري)?|كفر الزيات|gharbia|tanta|mahalla'],
  ['EG-09', 'المنوفية', 'المنوفيه|منوفيه|شبين(?: الكوم)?|السادات|منوف|اشمون|قويسنا|monufia|menoufia|sadat'],
  ['EG-10', 'الشرقية', 'الشرقيه|شرقيه|الزقازيق|العاشر(?: من رمضان)?|بلبيس|sharqia|zagazig|10th of ramadan'],
  ['EG-04', 'البحيرة', 'البحيره|بحيره|دمنهور|كفر الدوار|رشيد|behira|beheira|damanhour'],
  ['EG-08', 'كفر الشيخ', 'كفر الشيخ|دسوق|بلطيم|kafr el ?sheikh|kafr alsheikh'],
  ['EG-14', 'دمياط', 'دمياط|راس البر|damietta|domyat'], ['EG-11', 'الإسماعيلية', 'الاسماعيليه|اسماعيليه|ismailia'], ['EG-12', 'السويس', 'السويس|سويس|العين السخنه|السخنه|suez|sokhna'],
  ['EG-13', 'بورسعيد', 'بورسعيد|بور سعيد|بورفؤاد|port ?said'], ['EG-15', 'الفيوم', 'الفيوم|فيوم|fayoum'], ['EG-16', 'بني سويف', 'بني سويف|beni suef|bani suif'], ['EG-19', 'المنيا', 'المنيا|منيا|ملوي|menya|minya'],
  ['EG-17', 'أسيوط', 'اسيوط|assuit|assiut'], ['EG-18', 'سوهاج', 'سوهاج|sohag'], ['EG-20', 'قنا', 'قنا|qena'], ['EG-22', 'الأقصر', 'الاقصر|اقصر|luxor'], ['EG-21', 'أسوان', 'اسوان|aswan'],
].map(([code, ar, w]) => ({ code, ar, re: new RegExp('(?:^|[^\u0600-\u06FFa-z0-9])(?:و|ب|ل|في)?(?:' + w.split('|').concat(w.split('|').filter((x) => /^ال/.test(x)).map((x) => 'ل' + x.slice(1))).join('|') + ')(?=$|[^\u0600-\u06FFa-z0-9])') }));
/** the governorate a message names → { code, name }, or null */
export function govIn(text, en) { const t = norm(text).replace(/[؟،؛]/g, ' '); const g = GOV.find((x) => x.re.test(t)); return g ? { code: g.code, name: en ? GOV_EN[g.code] : g.ar } : null; }
const GOV_EN = { 'EG-01': 'Cairo', 'EG-02': 'Alexandria', 'EG-03': 'the North Coast', 'EG-04': 'Beheira', 'EG-05': 'Dakahlia', 'EG-06': 'Qalyubia', 'EG-07': 'Gharbia', 'EG-08': 'Kafr El Sheikh', 'EG-09': 'Monufia', 'EG-10': 'Sharqia', 'EG-11': 'Ismailia',
  'EG-12': 'Suez', 'EG-13': 'Port Said', 'EG-14': 'Damietta', 'EG-15': 'Fayoum', 'EG-16': 'Beni Suef', 'EG-17': 'Assiut', 'EG-18': 'Sohag', 'EG-19': 'Minya', 'EG-20': 'Qena', 'EG-21': 'Aswan', 'EG-22': 'Luxor', 'EG-23': 'the Red Sea', 'EG-24': 'the New Valley', 'EG-25': 'Giza', 'EG-26': 'South Sinai', 'EG-28': 'Matrouh' };
/** the message asks about a country outside Egypt («بتشحنوا للسعودية؟» · «shipping to UAE») — no governorate to ask him for */
export const abroad = (text) => ABROAD.test(norm(text).replace(/[؟،؛]/g, ' ').replace(/(^|\s)(?:ال|و|ب|ل)*(?:شارع|ش|ميدان|محور) \S+/g, '$1')); // «شارع السودان» · «ميدان لبنان» are in Giza
const ABROAD = /(?:^|[^\u0600-\u06FFa-z0-9])(?:(?:و|ب|ل)?(?:ال|لل)?(?:سعوديه|كويت|امارات|بحرين|اردن|سودان|عراق|جزائر|يمن|خليج|رياض)|للمغرب|(?:ل|(?:دوله|الي|في) )قطر|(?:و|ب|ل)?(?:دبي|ابوظبي|ابو ظبي|جده|سلطنه عمان|عمان|ليبيا|لبنان|تونس|فلسطين|سوريا|تركيا|المانيا|ايطاليا|فرنسا|انجلترا|لندن|امريكا|كندا|استراليا|اوروبا)|(?:بره|برا|خارج) (?:مصر|البلد)|دولي(?:ه)?|(?:saudi|ksa|uae|dubai|abu dhabi|kuwait|qatar|bahrain|oman|jordan|usa|u\.s|uk|europe|germany|canada|abroad|overseas|international(?:ly)?|worldwide)|outside (?:of )?egypt)(?=$|[^\u0600-\u06FFa-z0-9])/;
/** «العروض»: the product talked about when it is on sale now, else how many the shop has on sale — '' when none */
export function offersLine(p, count, en) {
  const M = en ? moneyEn : money; const was = isObj(p) ? Number(p.regular_price) : 0; const now = isObj(p) ? Number(p.sale_price) || 0 : 0;
  if (now > 0 && was > now) return en ? '«' + noPhone(p.name).slice(0, 80) + '» is on sale now: ' + M(now) + ' instead of ' + M(was) : '«' + noPhone(p.name).slice(0, 80) + '» عليه خصم دلوقتي: ' + M(now) + ' بدل ' + M(was);
  const n = Math.round(Number(count)); if (!(n > 0)) return '';
  return en ? n.toLocaleString('en-US') + ' products are on sale right now' : 'دلوقتي فيه ' + n.toLocaleString('en-US') + ' منتج عليهم خصم على الموقع';
}

// ---- the customer's birth date (Safwat 27 Dec — one optional question at the end of the welcome, kept on his profile)
// The profile keeps the shape the site's seller already writes for a visitor's birthday (`seller-say.js` memOf, `site-seller.js`
// bd-save): 'MM-DD'. The day and the month only — a greeting needs nothing more, and a year is a thing he was never asked for.
const BDAYS_AR = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر']; // as norm() writes them
const BDAYS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const BDAYS_NO = /^(?:لا|لأ|لاء|بلاش|مش عايز|مش عايزه|مش عايزة|مش دلوقتي|لا شكرا|مش مهم|no|nope|not now|skip|no thanks)$/;
const pad2 = (n) => String(n).padStart(2, '0');
const bdDigits = (s) => str(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
const bdDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]; // the 29th of February is a date
const bdMonth = (w) => { const a = BDAYS_AR.indexOf(w); if (a >= 0) return a + 1; const e = BDAYS_EN.indexOf(w); return e >= 0 ? e + 1 : 0; };
/** the birth date a message gives — 'MM-DD', or '' when it gives none («15 سبتمبر» · «١٥/٩» · «سبتمبر 15») */
export function bdayOf(text) {
  const t = norm(bdDigits(text)).replace(/[،؛.,]/g, ' ').split(/\s+/).filter((w) => w && w !== 'من' && w !== 'شهر' && w !== 'يوم').join(' ').trim().slice(0, 60);
  if (!t) return '';
  const num = /(?:^|\s)(\d{1,2})\s*[/\-]\s*(\d{1,2})(?=\s|$|[/\-.])/.exec(t); // 15/9 · 15-9 · 15-9-1990 — the day first, as he writes it here
  if (num) { const d = Number(num[1]); const m = Number(num[2]); return m >= 1 && m <= 12 && d >= 1 && d <= bdDays[m - 1] ? pad2(m) + '-' + pad2(d) : ''; }
  const w = t.split(' ');
  for (let i = 0; i < w.length; i++) {
    const m = bdMonth(w[i]); if (!m) continue;
    const d = /^\d{1,2}$/.test(w[i - 1] || '') ? Number(w[i - 1]) : /^\d{1,2}$/.test(w[i + 1] || '') ? Number(w[i + 1]) : 0;
    if (d >= 1 && d <= bdDays[m - 1]) return pad2(m) + '-' + pad2(d);
  }
  return '';
}
/** he said no to the question — a no is kept as no birthday, never as one */
export const bdayNo = (text) => BDAYS_NO.test(norm(bdDigits(text)).replace(/[!،.]/g, '').trim());
/** 'MM-DD' → the day in words, for the line that says we saved it */
export function bdayWords(bday, en) {
  const m = /^(\d{2})-(\d{2})$/.exec(str(bday)); if (!m) return '';
  const mo = Number(m[1]); const d = Number(m[2]); if (!(mo >= 1 && mo <= 12)) return '';
  return en ? BDAYS_EN[mo - 1].replace(/^./, (c) => c.toUpperCase()) + ' ' + d : d + ' ' + BDAYS_AR[mo - 1];
}
