import { delayRules, isConfirmed, leadBy, lineDelayOf, lineElapsed } from './delay.js';
// The maker portal (phase 13 T4, docs/superpowers/plans/2026-11-09-phase-13-leftovers.md decision 10): the pure part of the Edge
// Function `portal` — the request shapes, the password rules (the server's copy of block 06's passwordIssues), the maker's order
// lines with the delay rule of block 29 (late after 11 days, at risk from 9 to 11) on the order's age, the account figures («الصافي»:
// Dokan's balance − deposits − transport ± the other moves), the masked bank account, the reset e-mail. No I/O; tested from node
// (tests/functions/portal.test.mjs). Nothing here ever carries a customer's phone or another maker's data: the function filters by
// the token's vendor id before anything reaches these helpers.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
const round2 = (n) => Math.round(n * 100) / 100;
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export const TOKEN_TTL_S = 12 * 3600; // a portal token lives 12 hours
export const RESET_TTL_MIN = 30;
export const ORDERS_MONTHS = 6; // the lines the maker sees: this month and the five before it, whole (his «مبيعاتك آخر 6 شهور»; it was 90 days, so the chart's first months were empty)
const CAIRO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
/** a moment's day on Cairo's clock, as the system shows it (an order placed at 00:30 is that day's, not UTC's day before); a plain date stays */
export const cairoDay = (v) => { const s = String(v ?? ''); if (!/T.*(Z|[+-]\d\d:?\d\d)$/.test(s)) return s.slice(0, 10); const t = Date.parse(s); return Number.isFinite(t) ? CAIRO.format(new Date(t)) : s.slice(0, 10); };
/** the first day of the orders he sees: the 1st of the month five months before this one (Cairo) */
export function ordersFrom(now) { const [y, m] = cairoDay(now).split('-').map(Number); return new Date(Date.UTC(y, m - ORDERS_MONTHS, 1)).toISOString().slice(0, 10); }
export const LOCK_TRIES = 5;
export const LOCK_MINUTES = 15;
export const DONE_STATUSES = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
export const OPEN_SUB = ['processing', 'pending', 'on-hold']; // block 29's OPEN: a sub-order still running
export const PORTAL_ACTOR = { name: 'بوابة المبتكر', role: 'بوابة المبتكر' };
export const DEFAULT_PORTAL_URL = 'https://operation-system.ibtekr.club/portal/';

/** the password rules of block 06 (passwordIssues), in the same words */
export function passwordIssues(p) {
  const s = String(p ?? ''); const out = [];
  if (s.length < 8) out.push('8 حروف على الأقل');
  if (!/[A-Za-z]/.test(s)) out.push('حرف إنجليزي');
  if (!/[0-9]/.test(s)) out.push('رقم');
  if (/[\s ]/.test(s)) out.push('من غير مسافات');
  if (s.length > 128) out.push('أقصى طول 128 حرف');
  return out;
}

/** { user, password } → trimmed, lower-cased user; { error, field } when a part is missing or absurd */
export function loginInput(args) {
  const a = isObj(args) ? args : {};
  const user = typeof a.user === 'string' ? a.user.trim().toLowerCase() : '';
  if (!user || user.length > 160) return { error: 'bad_request', field: 'user' };
  const password = typeof a.password === 'string' ? a.password : '';
  if (!password || password.length > 128) return { error: 'bad_request', field: 'password' };
  return { user, password };
}

/** whole days between the order's placing and now (never negative) */
export function ageDays(placedAt, nowIso) {
  const a = Date.parse(placedAt ?? ''), b = Date.parse(nowIso ?? '');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.max(0, Math.floor((b - a) / 86400000));
}
/** block 29's rule on an open line: late after 11 days, at risk from 9 to 11, else ok; a closed line is never late */
export function deliveryState(age, open) {
  if (!open) return 'ok';
  if (age > 11) return 'late';
  if (age >= 9) return 'risk';
  return 'ok';
}

/** the maker's lines: his order_items joined to their order and sub-order — no customer field is read or passed on. Phase 13 decision
 * 52: a line's delay counts from his notify date (expected_at; else the order's confirmation, nothing while not confirmed) against
 * the making days (leads: product id → days, else makerLead, else 7) — «قابل للتأخير» in the last 3, «متأخر» after */
export function makerLines({ items, orders, subs, now, leads, makerLead, rules }) {
  const DR = delayRules(rules); // owner batch 2 decision 17: the settings' rules (start point, risk days, default making days)
  const byOrder = new Map((orders ?? []).filter(isObj).map((o) => [String(o.id), o]));
  const bySub = new Map((subs ?? []).filter(isObj).map((s) => [String(s.id), s]));
  const out = [];
  for (const it of items ?? []) {
    if (!isObj(it) || it.removed) continue;
    const o = byOrder.get(String(it.order_id)); if (!o || o.deleted_at) continue;
    const s = it.sub_order_id != null ? bySub.get(String(it.sub_order_id)) : null;
    const done = DONE_STATUSES.includes(String(o.status ?? ''));
    const open = !done && (s ? OPEN_SUB.includes(String(s.woo_status ?? '')) : true);
    const age = ageDays(o.placed_at, now); const today = cairoDay(now);
    const lead = leadBy(it.product_id != null && leads && typeof leads.get === 'function' ? leads.get(String(it.product_id)) : null, makerLead, DR);
    const elapsed = lineElapsed({ notifiedAt: it.expected_at, confirm: o.confirm, confirmAt: o.confirm_at, placedAt: o.placed_at }, today, DR);
    // 0245 (Safwat 12 Dec): the maker sees his line's special request (size · colour · price — the price is the line's value) and the
    // note to him with its pictures; the pictures go out as paths here — the function signs them (index.ts) and never passes a path on
    const sp = isObj(it.special) ? it.special : null;
    out.push({ id: Number(it.id), pid: it.product_id != null ? Number(it.product_id) : null, order: String(o.number ?? o.id), n: s && s.woo_order_id != null ? String(s.woo_order_id) : null, prod: String(it.name ?? ''), qty: num(it.qty) || 1,
      total: round2(num(it.special_total != null ? it.special_total : it.total)),
      special: sp ? { size: sp.size ? String(sp.size) : null, color: sp.color ? String(sp.color) : null, price: sp.price != null ? round2(num(sp.price)) : null } : null,
      specialFiles: sp && Array.isArray(sp.files) ? sp.files.filter((f) => typeof f === 'string').slice(0, 6) : [],
      note: it.comment ? String(it.comment).slice(0, 1000) : '', noteFiles: Array.isArray(it.note_files) ? it.note_files.filter((f) => typeof f === 'string').slice(0, 6) : [],
      // confirmed: the order is (مؤكد بعربون / بدون عربون) — a line nobody set yet is then «مؤكد جديد» for the maker (Safwat 23 Dec)
      confirmed: isConfirmed(o.confirm), ss: String(it.status ?? ''), exp: it.expected_at ? String(it.expected_at).slice(0, 10) : null, open, status: String(o.status ?? ''), delivery: lineDelayOf(elapsed, lead, open, DR, o.status), age, days: elapsed, lead, placed: cairoDay(o.placed_at) });
  }
  return out.sort((a, b) => (a.placed < b.placed ? 1 : a.placed > b.placed ? -1 : 0));
}

/** «الصافي» of the accounts page for one maker (0078): Dokan's balance − the moves not settled yet — a «سحب» deducts (عربون →
 *  deposits, مواصلات → transport, أخرى → other), a «إيداع» is a correction added to other — − the carry the last settlement left.
 *  A settled move (settled_by) was counted in an approved request: Dokan lowered its balance by the whole request already. */
export function makerLedger({ balance, moves, carry }) {
  let deposits = 0, transport = 0, other = 0;
  for (const m of moves ?? []) {
    if (!isObj(m) || m.voided_at || m.settled_by != null) continue;
    const a = num(m.amount); if (a <= 0) continue;
    if (m.direction !== 'withdraw') other += a; // a correction
    else if (m.kind === 'عربون') deposits += a;
    else if (m.kind === 'مواصلات') transport += a;
    else other -= a;
  }
  const dokan = round2(num(balance)); const c = round2(Math.max(0, num(carry)));
  const net = round2(dokan - deposits - transport + other - c);
  return { dokan, deposits: round2(deposits), transport: round2(transport), other: round2(other), carry: c, net, status: net > 0 ? 'ليك' : net < 0 ? 'عليك' : 'متصفّي' };
}

/** the last 4 of a number, the rest hidden (block 06's mask) */
export function maskTail(v) {
  const s = String(v ?? '').replace(/\s/g, ''); if (!s) return null;
  return (s.length > 8 ? '•••• •••• •••• ' : '•••• ') + s.slice(-4);
}
/** the bank account as the maker may see it: the method and the holder in clear, every number masked */
export function maskedBank(b) {
  if (!isObj(b)) return null;
  return { method: String(b.method ?? 'bank'), holder: b.holder ?? null, bankName: b.bank_name ?? null, iban: maskTail(b.iban), account: maskTail(b.account_number), wallet: maskTail(b.wallet) };
}

/** the note of a bank request, cleaned and capped */
export const bankNote = (v) => clean(v, 500);

/** the reset link the e-mail carries (the token in the hash: never sent to the server as a query string) */
export function resetLink(portalUrl, token) {
  const base = String(portalUrl ?? '').trim() || DEFAULT_PORTAL_URL;
  return base.split('#')[0] + '#portal-reset/' + token;
}
/** the reset e-mail: a subject and a plain body — no username, no password, the link only */
export function resetEmail(name, link) {
  const who = clean(name, 80) || 'مبتكر إبتكر';
  return { subject: 'استرجاع باسورد بوابة المبتكر — إبتكر', body: 'أهلاً ' + who + '،\nطلبت استرجاع الباسورد بتاع بوابة المبتكر. افتح اللينك ده خلال ' + RESET_TTL_MIN + ' دقيقة واختار باسورد جديد:\n' + link + '\n\nلو مش انت اللي طلبت، تجاهل الرسالة — الباسورد الحالي زي ما هو.' };
}

/** the token's claims */
export function tokenClaims(vendorId, scope, nowSec) {
  const iat = Math.floor(nowSec);
  return { sub: String(vendorId), scope: scope === 'first' ? 'first' : 'full', iat, exp: iat + TOKEN_TTL_S };
}
/** a reset token as the database makes it: 64 hex characters */
export const resetTokenOk = (t) => typeof t === 'string' && /^[0-9a-f]{64}$/.test(t);

// ---------------------------------------------------------------- the portal v2 (docs/superpowers/plans/2026-12-23-maker-portal-v2.md)
// Every change a maker makes is a request (Safwat 22 Dec): requestInput checks what the portal sent against the maker's own data the
// Edge Function read (ctx — his products, his making days, his balance) and returns the row's details and its one-line summary, or the
// first problem. Numbers and names only: never a phone, an address, a card or an IBAN in a request.
export const REQ_KINDS = ['newprod', 'price', 'stock', 'lead', 'capacity', 'delivery', 'withdraw', 'bank', 'other'];
export const REQ_REASONS = ['materials', 'cost', 'offer', 'fix', 'other'];
export const WITHDRAW_MIN = 500;
export const NEWPROD_MAX = 10; export const VARIANTS_MAX = 20; export const PICS_MAX = 40; export const PIC_BYTES = 2 * 1024 * 1024;
const money = (n) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
const pl = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many);
const prodsWord = (n) => pl(n, 'منتج واحد', 'منتجين', 'منتجات', 'منتج');
const posNum = (v) => { const n = Number(typeof v === 'string' ? v.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/,/g, '') : v); return Number.isFinite(n) ? n : NaN; };
const bad = (field) => ({ error: 'bad_request', field });
// no account, card or phone number in any free text of a request: every Unicode digit counts, separators between digits are ignored
const ARABIC_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;
export const longDigits = (v) => { // NFKC first (full-width and other look-alike digits), then any non-letter between digits is ignored (security review)
  const t = String(v ?? '').normalize('NFKC').replace(/[\p{Lm}\p{M}\p{Cf}]/gu, '').replace(ARABIC_DIGITS, '0').replace(/\p{Nd}/gu, '0');
  return /[0-9]{8,}/.test(t.replace(/(?<=[0-9])[^\p{L}\p{N}]+(?=[0-9])/gu, '')) || /\b[A-Z]{2}[0-9]{2}[A-Z0-9]{10,}\b/i.test(t.replace(/[^\p{L}\p{N}]+/gu, ''));
};
const stockText = (v) => (v == null ? 'تحت الطلب' : v === 0 ? 'خلص' : pl(v, 'قطعة واحدة', 'قطعتين', 'قطع', 'قطعة'));
const pick = (list, ctx) => {
  if (!Array.isArray(list) || !list.length || list.length > 200) return null;
  const out = []; const seen = new Set();
  for (const it of list) {
    const id = Number(isObj(it) ? it.id : NaN); const p = ctx.products && ctx.products.get(id);
    if (!p || seen.has(id)) return null; // a product that is not his (or twice): the whole request is refused
    seen.add(id); out.push({ it, p, id });
  }
  return out;
};

/** the request the portal sent → { kind, details, summary } | { error, field } (ctx: products Map id → { name, price, stock }, lead, cap,
 *  delivery { cairo, other }, available, pendingWithdraw) */
export function requestInput(kind, raw, ctx = {}) {
  if (!REQ_KINDS.includes(kind)) return bad('kind');
  const r = isObj(raw) ? raw : {};
  if (kind === 'price') {
    const rows = pick(r.items, ctx); if (!rows) return bad('items');
    const items = [];
    for (const { it, p, id } of rows) {
      if (p.price == null) return { error: 'no_price', field: 'items' }; // his price unknown (no rate on the system): the team sets it first
      const to = round2(posNum(it.to)); if (!(to > 0) || to > 10_000_000) return bad('to');
      if (to === round2(num(p.price))) return { error: 'same', field: 'to' };
      items.push({ id, name: clean(p.name, 120), from: round2(num(p.price)), to });
    }
    if (!REQ_REASONS.includes(r.reason)) return bad('reason');
    const why = r.reason === 'other' ? clean(r.reasonTxt, 300) : '';
    if (r.reason === 'other' && !why) return bad('reasonTxt');
    if (longDigits(why)) return bad('reasonTxt');
    const summary = items.length === 1 ? items[0].name + ' — من ' + money(items[0].from) + ' لـ ' + money(items[0].to) + ' ج.م' : prodsWord(items.length) + ' — أسعار جديدة';
    return { kind, details: { items, basis: 'maker', reason: r.reason, reasonTxt: why || null }, summary: summary.slice(0, 300) }; // basis: the prices are «سعر المبتكر»
  }
  if (kind === 'stock') {
    const rows = pick(r.items, ctx); if (!rows) return bad('items');
    const items = [];
    for (const { it, p, id } of rows) {
      const to = it.to == null ? null : posNum(it.to);
      if (to !== null && (!Number.isInteger(to) || to < 0 || to > 999)) return bad('to');
      const from = p.stock == null ? null : Number(p.stock);
      if (from !== to) items.push({ id, name: clean(p.name, 120), from, to });
    }
    if (!items.length) return { error: 'same', field: 'items' };
    const summary = items.length === 1 ? items[0].name + ' — من ' + stockText(items[0].from) + ' لـ ' + stockText(items[0].to) : prodsWord(items.length) + ' — ' + items.map((x) => x.name + ': ' + stockText(x.to)).join('، ');
    return { kind, details: { items }, summary: summary.slice(0, 300) };
  }
  if (kind === 'lead') {
    const n = posNum(r.days); if (!Number.isInteger(n) || n < 3 || n > 90) return bad('days');
    if (ctx.lead != null && n === Number(ctx.lead)) return { error: 'same', field: 'days' };
    return { kind, details: { from: ctx.lead ?? null, to: n }, summary: 'مدة التصنيع ' + n + ' يوم بدل ' + (ctx.lead ?? '—') };
  }
  if (kind === 'capacity') {
    const n = posNum(r.n); if (!Number.isInteger(n) || n < 1 || n > 500) return bad('n');
    const per = r.per === 'month' ? 'month' : r.per === 'week' ? 'week' : null; if (!per) return bad('per');
    return { kind, details: { n, per, from: ctx.cap ?? null }, summary: 'الحد الأقصى ' + n + ' قطعة في ' + (per === 'week' ? 'الأسبوع' : 'الشهر') };
  }
  if (kind === 'delivery') {
    const a = posNum(r.cairo), b = posNum(r.other);
    if (!(a >= 0) || a > 100000) return bad('cairo'); if (!(b >= 0) || b > 100000) return bad('other');
    const d = ctx.delivery || {};
    if (a === Number(d.cairo) && b === Number(d.other)) return { error: 'same', field: 'cairo' };
    const scope = r.scope === 'sel' ? 'sel' : 'all'; let ids = null;
    if (scope === 'sel') { const rows = pick((Array.isArray(r.ids) ? r.ids : []).map((id) => ({ id })), ctx); if (!rows) return bad('ids'); ids = rows.map((x) => x.id); }
    return { kind, details: { cairo: round2(a), other: round2(b), scope, ids }, summary: 'القاهرة والجيزة ' + money(a) + ' · باقي المحافظات ' + money(b) + ' ج.م' + (ids ? ' — ' + prodsWord(ids.length) : '') };
  }
  if (kind === 'withdraw') {
    if (ctx.pendingWithdraw) return { error: 'pending', field: 'amount' };
    const n = round2(posNum(r.amount)); const av = round2(num(ctx.available));
    if (!(n > 0)) return bad('amount'); if (n < WITHDRAW_MIN) return { error: 'min', field: 'amount' }; if (n > av) return { error: 'over', field: 'amount' };
    return { kind, details: { amount: n }, summary: 'سحب ' + money(n) + ' ج.م' };
  }
  if (kind === 'bank') {
    const note = clean(r.note, 500);
    if (longDigits(note)) return bad('note'); // the account itself goes through the team, never in a request
    return { kind, details: { note: note || null }, summary: note ? note.slice(0, 80) : 'تعديل بيانات الحساب البنكي' };
  }
  if (kind === 'other') {
    const subj = clean(r.subject, 80); const text = clean(r.text, 1000);
    if (text.length < 10 || longDigits(text)) return bad('text');
    if (longDigits(subj)) return bad('subject');
    return { kind, details: { subject: subj || null, text }, summary: ((subj ? subj + ' — ' : '') + text).slice(0, 120) };
  }
  // newprod: products with variants (Safwat 22 Dec — a card per product, each variant its own picture, colour, size and price)
  const list = Array.isArray(r.products) ? r.products : [];
  if (!list.length || list.length > NEWPROD_MAX) return bad('products');
  const products = []; let pics = 0;
  for (const p0 of list) {
    const p = isObj(p0) ? p0 : {};
    const name = clean(p.name, 120); if (!name) return bad('name');
    const cat = clean(p.cat, 120); if (!cat) return bad('cat');
    const vs = Array.isArray(p.vars) ? p.vars : []; if (!vs.length || vs.length > VARIANTS_MAX) return bad('vars');
    const vars = []; const seen = new Set();
    for (const v0 of vs) {
      const v = isObj(v0) ? v0 : {};
      const color = clean(v.color, 60), size = clean(v.size, 60);
      if (!color && !size) return bad('cs');
      const key = color.toLowerCase() + '|' + size.toLowerCase(); if (seen.has(key)) return { error: 'dup', field: 'vars' }; seen.add(key);
      const price = round2(posNum(v.price)); if (!(price > 0) || price > 10_000_000) return bad('price');
      const pic = Number(v.pic); if (!Number.isInteger(pic) || pic < 0 || pic >= (ctx.pics ?? 0)) return bad('pic');
      pics++; vars.push({ color: color || null, size: size || null, price, pic });
    }
    products.push({ name, cat, vars });
  }
  if (pics > PICS_MAX) return bad('pics');
  const summary = prodsWord(products.length) + ' جديد — ' + products.map((p) => p.name).join('، ');
  return { kind, details: { products }, summary: summary.slice(0, 300) };
}

/** «ملاحظات لفريق إبتكر» under any request (optional): plain text, 500 at most, never a run of digits (an account or a phone) */
export function requestNote(raw) {
  if (raw == null || raw === '') return { note: null };
  if (typeof raw !== 'string') return bad('note');
  const note = clean(raw, 500);
  if (longDigits(note)) return bad('note');
  return { note: note || null };
}

/** width × height from a PNG / JPEG / WebP header (null when the header does not say) — read before any decoding */
export const PIC_MAX_PIXELS = 25_000_000;
export function picSize(b) {
  if (!(b instanceof Uint8Array) || b.length < 30) return null;
  const u16 = (i) => (b[i] << 8) | b[i + 1]; const u32 = (i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const le16 = (i) => b[i] | (b[i + 1] << 8); const le24 = (i) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
  if (b[0] === 0x89 && b[1] === 0x50) return { w: u32(16), h: u32(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1]; if (m === 0xff) { i++; continue; }
      if (m === 0x00 || m === 0x01 || (m >= 0xd0 && m <= 0xda)) return null; // nothing a decoder accepts before the frame: fail closed
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: u16(i + 7), h: u16(i + 5) };
      const len = u16(i + 2); if (len < 2) return null;
      i += 2 + len;
    }
    return null;
  }
  const tag = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (tag === 'VP8X') return { w: le24(24) + 1, h: le24(27) + 1 };
  if (tag === 'VP8L') { const x = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24); return { w: (x & 0x3fff) + 1, h: ((x >> 14) & 0x3fff) + 1 }; }
  if (tag === 'VP8 ') return { w: le16(26) & 0x3fff, h: le16(28) & 0x3fff };
  return null;
}
export const picSizeOk = (b) => { const s = picSize(b); return !!s && s.w > 0 && s.h > 0 && s.w * s.h <= PIC_MAX_PIXELS; };

/** a picture the portal sent for «إضافة منتجات جديدة»: a data: URL of a PNG / JPEG / WebP ≤ 2 MB → { type, ext, bytes } | null */
export function picOf(dataUrl) {
  const m = /^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!m) return null;
  let bin; try { bin = atob(m[3]); } catch { return null; }
  if (!bin.length || bin.length > PIC_BYTES) return null;
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  // the bytes say what they are (the type the browser claimed is not enough)
  const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = bin.slice(0, 4) === 'RIFF' && bin.slice(8, 12) === 'WEBP';
  const type = png ? 'image/png' : jpg ? 'image/jpeg' : webp ? 'image/webp' : null;
  if (!type) return null;
  if (!picSizeOk(bytes)) return null; // a huge canvas in a small file (a decompression bomb) never reaches the team's browser
  return { type, ext: png ? 'png' : jpg ? 'jpg' : 'webp', bytes };
}

/** a request as the maker sees it (his own): no team member's name, the reply as written */
export function requestView(row) {
  return { id: Number(row.id), kind: String(row.kind), status: String(row.status), summary: String(row.summary ?? ''), reply: row.reply ?? null,
    at: row.created_at ?? null, decidedAt: row.decided_at ?? null, details: isObj(row.details) ? row.details : {} };
}

/** the deepest category of a product with its parent's name: { leaf, par } (cats: id → { name, parent }) */
function catPath(ids, cats) {
  if (!cats || !ids.length) return null;
  const depth = (id) => { let d = 0, c = cats.get(id); while (c && c.parent && d < 6) { d++; c = cats.get(c.parent); } return d; };
  const known = ids.filter((id) => cats.has(id)); if (!known.length) return null;
  const leaf = known.sort((a, b) => depth(b) - depth(a))[0]; const c = cats.get(leaf); const p = c.parent ? cats.get(c.parent) : null;
  return { leaf: String(c.name ?? ''), par: p ? String(p.name ?? '') : String(c.name ?? '') };
}
/** the maker's products as the portal shows them: one row per product (the English row — WPML's Arabic twin is not a second product) */
export function productsView(rows, ready, cats) {
  const out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!isObj(r) || r.lang === 'ar' || r.status === 'trash') continue;
    const sku = r.sku ? String(r.sku) : null;
    out.push({ id: Number(r.id), sku, name: String(r.name ?? ''), img: r.image_url ?? null, price: r.price == null ? null : round2(num(r.price)),
      status: String(r.status ?? ''), cats: Array.isArray(r.category_ids) ? r.category_ids.map(Number) : [], sold: num(r.total_sales), url: typeof r.permalink === 'string' && /^https:\/\//.test(r.permalink) ? r.permalink : null,
      cat: catPath(Array.isArray(r.category_ids) ? r.category_ids.map(Number) : [], cats),
      stock: sku && ready && ready.has(sku) ? ready.get(sku) : null });
  }
  return out;
}

/**
 * The maker's statement for a range (portal v2 decision 8 — the accounts page's own numbers): Dokan's rows (his share of each completed
 * order, his approved withdrawals) + our moves on him (عربون · مواصلات · تحصيل المبتكر · أخرى, a «إيداع» correction adds). Each row is
 * signed for the maker; a transfer counts what reached him (the request less the moves it settled — acc_vendor_settlements.cash), so
 * the running balance is «الصافي» (0078). His share only, never a rate or a commission (decision 9); a move's note never goes out.
 * statement: woo-sync statementRows' rows; moves: acc_vendor_moves rows of the maker; cashOf: withdraw id → cash; orderOf: a Dokan
 * order id (his sub-order) → our order number.
 */
export function ledgerView({ statement, moves, cashOf, orderOf, from, to }) {
  const day = (v) => String(v ?? '').slice(0, 10);
  const rows = []; let dokanOpen = null;
  for (const r of Array.isArray(statement) ? statement : []) {
    if (!isObj(r)) continue;
    if (r.type === 'opening_balance') { dokanOpen = r.balance == null ? null : num(r.balance); continue; }
    const d = day(r.date); if (d < from || d > to) continue;
    const ref = r.ref == null ? null : Number(r.ref);
    if (r.type === 'dokan_orders') rows.push({ date: d, kind: 'share', amount: round2(num(r.debit)), order: ref != null && orderOf && orderOf.has(ref) ? orderOf.get(ref) : null, sub: ref });
    else if (r.type === 'dokan_withdraw') { const c = cashOf && cashOf.has(ref) ? num(cashOf.get(ref)) : num(r.credit); rows.push({ date: d, kind: 'payout', amount: -round2(c), wd: ref }); }
  }
  const signed = (m) => (m.direction === 'deposit' ? num(m.amount) : -num(m.amount));
  const KIND = { 'عربون': 'deposit', 'مواصلات': 'transport', 'تحصيل المبتكر': 'external' };
  let before = 0;
  for (const m of Array.isArray(moves) ? moves : []) {
    if (!isObj(m) || m.voided_at) continue;
    const d = day(m.on_date);
    if (d < from) { const open = !m.settled_at || day(m.settled_at) >= from; if (open) before += signed(m); continue; } // still on him when the range starts
    if (d > to) continue;
    rows.push({ date: d, kind: m.direction === 'deposit' ? 'other' : (KIND[m.kind] || 'other'), amount: round2(signed(m)), order: m.order_id != null ? String(m.order_id) : null,
      title: m.kind === 'أخرى' ? clean(m.kind_name, 80) || null : null });
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind === 'payout') - (b.kind === 'payout')));
  const opening = dokanOpen == null ? null : round2(dokanOpen + before);
  let run = opening;
  for (const r of rows) { if (run !== null) run = round2(run + r.amount); r.balance = run; }
  return { opening, rows, dokan: dokanOpen !== null };
}

/** decision 11 (Safwat 23 Dec): the maker moves his own open line between «قيد التنفيذ» and «جاهز للشحن» (0288) — the team then says
 *  «للعميل» / «للمخزن»; from «مؤكد» he can start it. Anything else (shipped, cancelled, returned, the team's routes) is the team's. */
// P8: the design the maker is given, and the two things that must be true before he starts the line. The plan's own words (P8): «المبتكر
// مابيشوفش حاجة قبل الموافقة والعربون» و««قيد التنفيذ» مرفوضة من السيرفر قبلهم». So a design is his to see when it is approved (its print
// file is made from the reviewed version) and the order's deposit is in — «مؤكد بعربون» is the system's own word for that, not a column
// invented here. Nothing in these rows is the customer's: no name, no phone, no address, no note.
export const DESIGN_SEEN = ['approved', 'printed'];
export const DEPOSIT_CONFIRM = 'مؤكد بعربون';
export const DESIGN_WORDS = { approved: 'جاهز للطباعة', printed: 'اتطبع' };

/** The money the maker waits for (decision 28 of the plan, and the settings' «الملف يوصل للمبتكر بعد»): the deposit — and an order paid
 *  in full online has no deposit to wait for —, the whole amount, or the confirmation alone. `after` rides on the order row. */
export function designPaid(order) {
  if (!isObj(order)) return false;
  const c = String(order.confirm ?? ''), full = !!order.date_paid_gmt && String(order.payment_method ?? '') !== 'cod';
  if (order.after === 'confirmed') return c.startsWith('مؤكد') || full;
  if (order.after === 'paid') return full;
  return c === DEPOSIT_CONFIRM || full;
}
/** approved, and the money is in: the two the maker waits for */
export function designReady(d, order) {
  return isObj(d) && DESIGN_SEEN.includes(String(d.status ?? '')) && designPaid(order);
}
/** Every print file of an approved design, once each (print_files; print_path for a row with none), with the face it is for. */
export function printPaths(d) {
  const list = (Array.isArray(d?.print_files) ? d.print_files : []).map((f) => String(f?.path ?? '')).filter(Boolean);
  return [...new Set(list.length ? list : d?.print_path ? [String(d.print_path)] : [])];
}

/**
 * Why the line may not start yet, or null. A line with no design waits for nothing (an ordinary line is the maker's as it always was);
 * a design that is not approved yet is «design»; approved but the deposit is still out is «deposit». The page says which, so the maker
 * knows whether to wait on the review or on the customer.
 */
export function startRefusal(design, order) {
  if (!isObj(design)) return null;
  if (!DESIGN_SEEN.includes(String(design.status ?? ''))) return 'design';
  if (!designPaid(order)) return 'deposit';
  return null;
}

/** «اتطبع»: the maker printed it — approved, the deposit in, and the print file of the reviewed version is on the row (no file, nothing to print) */
export function canPrint(d, order) {
  return designReady(d, order) && typeof d.print_path === 'string' && d.print_path !== '';
}

/** «رجّعه»: a printed design the maker takes back — same conditions as printing it, and it has to be printed first */
export function canUndo(d, order) {
  return isObj(d) && String(d.status ?? '') === 'printed' && canPrint({ ...d, status: 'approved' }, order);
}

/**
 * «جاهز للشحن» as the order's own computed state (the owner, 28 Dec): every line of the order that carries a design has been printed, and
 * there is at least one — the maker sees it, and nothing is written to the order: the office moves the order by hand, not this page.
 */
export function readyToShip(lines) {
  const withDesign = (lines ?? []).filter((l) => isObj(l) && l.design);
  return withDesign.length > 0 && withDesign.every((l) => String(l.design.status ?? '') === 'printed');
}

/** The maker's designs: his own lines' only, approved and paid, of an order that still runs; the print file as a path here (the function signs it) */
export function makerDesigns({ designs, items, orders }) {
  const byItem = new Map((items ?? []).filter(isObj).map((it) => [String(it.id), it]));
  const byOrder = new Map((orders ?? []).filter(isObj).map((o) => [String(o.id), o]));
  const out = [];
  for (const d of designs ?? []) {
    if (!isObj(d) || d.order_item_id == null) continue;
    const it = byItem.get(String(d.order_item_id));
    if (!it || it.removed || it.dropped_at) continue;
    const o = byOrder.get(String(it.order_id));
    if (!o || o.deleted_at || o.archived_at || DONE_STATUSES.includes(String(o.status ?? ''))) continue;
    if (!designReady(d, o)) continue;
    out.push({ id: String(d.id), no: 'D-' + String(d.no ?? ''), line: Number(it.id), order: String(o.number ?? o.id), prod: String(it.name ?? ''),
      status: String(d.status), word: DESIGN_WORDS[String(d.status)] ?? String(d.status), version: d.doc_version != null ? Number(d.doc_version) : null,
      print: d.print_path ? String(d.print_path) : null, prints: printPaths(d),
      approved: d.approved_at ?? null });
  }
  return out.sort((a, b) => (a.no < b.no ? 1 : a.no > b.no ? -1 : 0));
}

export const MAKER_SET = ['قيد التنفيذ', 'جاهز للشحن'];
export const MAKER_FROM = ['مؤكد', 'قيد التنفيذ', 'جاهز للشحن'];
// Safwat 23 Dec (the pilot — «زود مؤكد جديد»): a line nobody set yet (empty or «غير مؤكد») on a confirmed order is «مؤكد جديد» too —
// the system's own meaning (the notify «مؤكد جديد»: the order confirmed, or the product moved to «مؤكد») — so he can start it
export const MAKER_FROM_CONFIRMED = ['', 'غير مؤكد'];
export function lineStatusOk(from, to, confirmed) {
  const f = String(from ?? '');
  return MAKER_SET.includes(to) && f !== to && (MAKER_FROM.includes(f) || (confirmed === true && MAKER_FROM_CONFIRMED.includes(f)));
}

/**
 * «سعر المبتكر» of a product (decision 9: the maker sees his share, never the rate): the sale price less Ibtekr's commission — the
 * product's own commission (product_commissions), else the store's rate, else for «حسب القسم» the nearest category of the product
 * (or one above it) with a rate of its own, + the fixed fee — the system's own rule (IBProducts.commissionParams). null when unknown.
 * own: { rate, type, fee } | null · vendor: { rate, flat, type } | null · catRates: category id → { rate, flat } · parentOf: id → parent id
 */
export function makerPriceOf(price, cats, { own, vendor, catRates, parentOf }) {
  const sale = Number(price); if (!Number.isFinite(sale) || sale <= 0) return null;
  let rate = null, fee = 0;
  if (own && own.rate != null) { if (own.type === 'flat') { rate = 0; fee = num(own.rate); } else { rate = num(own.rate); fee = num(own.fee); } }
  else if (vendor && vendor.rate != null) {
    rate = num(vendor.rate); fee = num(vendor.flat);
    if (vendor.type === 'category_based' && catRates) {
      for (const c0 of Array.isArray(cats) ? cats : []) {
        let c = Number(c0); const seen = new Set(); let hit = null;
        while (c && !seen.has(c) && !hit) { seen.add(c); const r = catRates.get(c); if (r && r.rate != null) hit = r; c = parentOf ? parentOf.get(c) : null; }
        if (hit) { rate = num(hit.rate); fee = num(hit.flat); break; }
      }
    }
  }
  if (rate == null) return null;
  return round2(sale - (sale * rate / 100 + fee));
}
