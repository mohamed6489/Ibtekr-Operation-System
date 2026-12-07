/* Ibtekr — «الرد الآلي»'s answers to the team about the customers (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c2b — decisions
   36–37). Pure: a member asks «العملاء اللي اشتروا أكتر من 5000 الشهر ده» on WhatsApp and gets the customer-service page's own count — the
   same eleven filters (_shared/customer-filters.js = app/js/pages/customer-filters.js letter for letter, a test compares them), the same
   stage and rating (customerStage / customerRating — block 19's own, a test compares them) — on the rows 0233's ar_member_customers read as
   that member. No database here.

     CUST_TYPES                     → the inquiry's data type (customers.<d>) → its kind: 'all' · 'rating' · 'pick' · 'num' · 'days'
     customerOf(row)                → the page's customer shape out of a row of ar_member_customers (no phone, no address — never read)
     custModeIn(d, text)            → the state a message names: 'facebook' · 'VIP' · '4-5' · 'gt:5000' · 'before:30' · 'within' — '' = none
     custChoices(d)                 → [{ label, labelEn, to: 'mode:<state>' }] — the states to pick from (the picked kinds)
     custModeLabel(d, mode, en)     → the state's words for «{الوضع}»
     custAnswer(list, d, mode, range, today, en) → { vars, rows, n } — the count, the names (5 at most), the sheet's rows
   Decision 36 (Safwat 7 Dec): the period = the customers whose last activity is in it; «كل العملاء» = all of them and the new ones made in
   it; «آخر أوردر» / «آخر نشاط» take the period as their own «خلال مدة محددة» (and «من N يوم أو أكتر» needs none). */
import './customer-filters.js';
import { norm } from './ar-answer.js';

const F = globalThis.IBCustomerFilters;
const str = (v) => String(v == null ? '' : v);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const arr = (v) => (Array.isArray(v) ? v : []);
const noPhone = (s) => str(s).replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();

// ---- block 19's stage and rating (IbtekrCS.customerStage / customerRating — the filters read them through IbtekrCS), letter for letter
function customerStage({ orders = 0, total = 0, conversations = 1 }) {
    if (orders >= 10 || total >= 10000) return 'VIP';
    if (orders >= 2) return 'عميل متكرر';
    if (orders === 1) return 'عميل';
    return conversations >= 2 ? 'مهتم' : 'استفسار';
  }
const r1 = (n) => Math.round(n * 10) / 10;
function customerRating({ orders = 0, refused = 0, returned = 0, openComplaints = 0, lateOpen = 0 }) {
    if (!orders) return null;
    const parts = [{ key: 'refused', label: 'رفض استلام', count: refused, delta: -1 * refused }, { key: 'returned', label: 'مرتجع', count: returned, delta: r1(-0.4 * returned) }, { key: 'complaints', label: 'شكاوى مفتوحة', count: openComplaints, delta: r1(-0.2 * openComplaints) }, { key: 'late', label: 'أوردر مفتوح متأخر', count: lateOpen, delta: r1(-0.2 * lateOpen) }];
    const value = r1(Math.min(5, Math.max(1, 5 + parts.reduce((a, p) => a + p.delta, 0))));
    return { value, stars: Math.round(value), parts: parts.map((p) => Object.assign(p, { delta: p.delta === 0 ? 0 : p.delta })) };
  }
if (!globalThis.IbtekrCS) globalThis.IbtekrCS = { customerStage, customerRating };
export { customerStage, customerRating };

export const CUST_TYPES = { all: 'all', rating: 'rating', chans: 'pick', stages: 'pick', stars: 'pick', team: 'pick', pay: 'pick', confirm: 'pick',
  total: 'num', orders: 'num', last_order: 'days', last_active: 'days' };
const EN_STATE = { x: 'X', snapchat: 'Snapchat', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', google: 'Google', organic: 'Organic', whatsapp: 'WhatsApp', site: 'the site',
  'استفسار': 'inquiry', 'مهتم': 'interested', 'عميل': 'customer', 'عميل متكرر': 'repeat customer', VIP: 'VIP', '1-3': '1 to 3', '3-4': '3 to 4', '4-5': '4 to 5',
  cod: 'cash on delivery', card: 'card', souhoola: 'Souhoola', installments: 'bank installments', wallet: 'e-wallet', deposit: 'with a deposit', nodeposit: 'without a deposit' };
const typeOf = (d) => F.TYPES.find((t) => t.id === d) || null;

/** the page's customer out of a row of ar_member_customers (0233) — adapter/cs.js toCustomer + withMore + the channels */
export function customerOf(r) {
  const x = r && typeof r === 'object' ? r : {};
  const cu = { id: str(x.id), name: noPhone(x.name).slice(0, 60), mood: x.mood || null, createdFrom: x.created_from || 'manual', since: x.created_at || '',
    orders: num(x.orders), total: num(x.total), lastOrderAt: x.last_order_at || null, refused: num(x.refused), returned: num(x.returned),
    openComplaints: num(x.open_complaints), lateOpen: num(x.late_open), conversations: num(x.conversations), lastActive: x.last_active_at || x.created_at || '',
    ratingSat: x.rating_sat == null ? null : Number(x.rating_sat), ratingManners: x.rating_manners == null ? null : Number(x.rating_manners), ratingCount: num(x.rating_count),
    manualRating: x.override_stars == null ? null : Number(x.override_stars), channels: arr(x.channels).map(str), orderList: [] };
  // the orders' facts: only when they were read (orders.view) — else the filters fall back to «جه من أوردر» like the page
  if (Array.isArray(x.sources)) cu.sources = x.sources.map(str);
  if (Array.isArray(x.payments)) cu.payments = x.payments.map(str);
  if (Array.isArray(x.confirms)) cu.confirms = x.confirms.map(str);
  return cu;
}

const RANGE_RE = /(?:^|\s)(?:من\s*)?([1-4])\s*(?:-|الي|إلى|لحد|ل|to)\s*([3-5])(?:\s|$)/;
/** the state a message names ('' = none) */
export function custModeIn(d, text) {
  const k = CUST_TYPES[d]; const raw = str(text); const t = norm(raw).replace(/[,،٬]/g, '');
  if (k === 'num') {
    const gt = /(اكبر من|اكتر من|فوق|اعلي من|more than|over|above)\s*(\d{1,9})/.exec(t); if (gt) return 'gt:' + Number(gt[2]);
    const lt = /(اقل من|اصغر من|تحت|less than|under|below)\s*(\d{1,9})/.exec(t); if (lt) return 'lt:' + Number(lt[2]);
    return '';
  }
  if (k === 'days') {
    const b = /(?:من|قبل|since|over)\s*(\d{1,4})\s*(?:يوم|ايام|days?)/.exec(t); return b ? 'before:' + Number(b[1]) : '';
  }
  if (k !== 'pick') return '';
  const T = typeOf(d); if (!T) return '';
  if (d === 'stars' || d === 'team') { const m = RANGE_RE.exec(t); if (m) { const id = m[1] + '-' + m[2]; if (T.states.some((s) => s[0] === id)) return id; } }
  for (const [id, label] of T.states) if (norm(label) && t.includes(norm(label))) return id;
  const f = F.fromText(raw)[d]; return Array.isArray(f) && f.length ? str(f[0]) : '';
}
export const custChoices = (d) => (CUST_TYPES[d] === 'pick' && typeOf(d) ? typeOf(d).states.slice(0, 9).map(([id, label]) => ({ label, labelEn: EN_STATE[id] || label, to: 'mode:' + id })) : []);
export function custModeLabel(d, mode, en) {
  const k = CUST_TYPES[d]; const m = str(mode);
  if (k === 'pick') { const T = typeOf(d); const s = T && T.states.find((x) => x[0] === m); return s ? (en ? EN_STATE[m] || s[1] : s[1]) : ''; }
  if (k === 'num') { const g = /^(gt|lt):(\d+)$/.exec(m); if (!g) return ''; const n = Number(g[2]).toLocaleString('en-US'); const unit = d === 'total' ? (en ? ' EGP' : ' ج.م') : '';
    return en ? (g[1] === 'gt' ? 'over ' : 'under ') + n + unit + (d === 'orders' ? ' orders' : '') : (g[1] === 'gt' ? 'أكبر من ' : 'أصغر من ') + n + unit + (d === 'orders' ? ' أوردر' : ''); }
  if (k === 'days') { const b = /^before:(\d+)$/.exec(m); if (b) return en ? b[1] + ' days ago or more' : 'من ' + b[1] + ' يوم أو أكتر'; return en ? 'within the period' : 'في الفترة'; }
  return '';
}

const more = (n, en) => (n > 0 ? (en ? ' and ' + n + ' more' : ' و' + n + ' تانيين') : '');
const day = (iso) => { const t = Date.parse(str(iso)); return Number.isFinite(t) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(t)) : ''; };
const inR = (iso, r) => { const d = day(iso); return !!r && !!d && d >= r.from && d <= r.to; };
const HEAD = [['الاسم', 'Name'], ['الحالة', 'Stage'], ['تقييم العميل', 'Customer rating'], ['عدد الأوردرات', 'Orders'], ['إجمالي الشراء', 'Total bought'], ['آخر أوردر', 'Last order'], ['آخر نشاط', 'Last active']];
const MOOD_EN = { 'سعيد': 'Good', 'متوسط': 'Average', 'متضايق': 'Not good' };
function sheetOf(list, en) {
  const L = en ? 1 : 0;
  return [HEAD.map((h) => h[L]), ...list.map((cu) => [cu.name || (en ? 'Customer' : 'عميل'), F.stageOf(cu), en ? MOOD_EN[F.moodOf(cu)] || F.moodOf(cu) : F.moodLabel(F.moodOf(cu)),
    cu.orders, cu.total, day(cu.lastOrderAt), day(cu.lastActive)])];
}
const namesOf = (list, en) => { const N = list.map((cu) => cu.name).filter(Boolean); return N.slice(0, 5).join(en ? ', ' : '، ') + more(N.length - 5, en); };
const byActive = (a, b) => str(b.lastActive).localeCompare(str(a.lastActive));

/** list: customerOf rows · d: the data type · mode: its state · range: { from, to } the period (null = none asked) → { n, vars, rows } */
export function custAnswer(list, d, mode, range, today, en) {
  const all = arr(list); const k = CUST_TYPES[d];
  if (k === 'all') {
    const fresh = all.filter((cu) => inR(cu.since, range)).sort((a, b) => str(b.since).localeCompare(str(a.since)));
    return { n: all.length, vars: { 'العدد': String(all.length), 'الجداد': String(fresh.length), 'العملاء': namesOf(fresh, en) }, rows: sheetOf(fresh.length ? fresh : all.slice().sort(byActive), en) };
  }
  // decision 36: the customers active in the period — the two dates' own kinds take it as their filter instead
  const active = k === 'days' || !range ? all : all.filter((cu) => inR(cu.lastActive, range));
  if (k === 'rating') {
    const c = { 'سعيد': 0, 'متوسط': 0, 'متضايق': 0 }; for (const cu of active) c[F.moodOf(cu)] = (c[F.moodOf(cu)] || 0) + 1;
    return { n: active.length, vars: { 'العدد': String(active.length), 'جيد': String(c['سعيد']), 'متوسط': String(c['متوسط']), 'غير_جيد': String(c['متضايق']) }, rows: sheetOf(active.slice().sort(byActive), en) };
  }
  const f = F.blank();
  if (k === 'days') f[d] = [str(mode).startsWith('before:') ? str(mode) : range ? 'within:' + range.from + '..' + range.to : ''].filter(Boolean);
  else f[d] = [str(mode)].filter(Boolean);
  const hit = active.filter((cu) => F.match(cu, f, today)).sort(byActive);
  return { n: hit.length, vars: { 'العدد': String(hit.length), 'العملاء': namesOf(hit, en) }, rows: sheetOf(hit, en) };
}
