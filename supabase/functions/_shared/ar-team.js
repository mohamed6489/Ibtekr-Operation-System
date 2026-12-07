/* Ibtekr — «الرد الآلي»'s answers to the team (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c — decisions 21, 29–32).
   Pure: which page permission an inquiry needs, which «{الوضع}» a message names, and the variables out of rows the runner
   (_shared/ar-read.ts teamAnswer) read with the server's client by the same rule as the page's RLS. No database.

     TEAM_ASKS['el.d']            → { perm, modes?, def?, dyn? } — the page's view permission (N = «ده مش من صلاحياتك»), the inquiry's modes
                                    ({ k, ar, en, re }), the default mode, or `dyn` (the modes come from the data — the follow-up labels)
     teamModeIn(spec, text, list) → the mode a message names ('' = none); a value mode («أكبر من 2000») carries its number: 'gt:2000'
     modeChoices(spec, list)      → [{ label, labelEn, to: 'mode:<k>' }] — «{الوضع}» asked for (decision 31)
     modeLabel(spec, k, en, list) → the mode's words for «{الوضع}»
     orderNums / subNums / names  → the numbers and names a line lists (10 at most, then «و N تانيين»)
     TEAM_EMPTY                   → the plain line when there is nothing to count (never «0 أوردر: .»)
   4c1 (decision 30): the daily summary, the orders, the sub-orders, the products' stock and updates, the makers without money, the stock
   room, the requests, the member's own attendance and notifications. No phone, no address, no amount of money but an order's value. */
import { money, norm, PERIOD_LABEL } from './ar-answer.js';

const str = (v) => String(v == null ? '' : v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const noPhone = (s) => str(s).replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
const M = (en) => (en ? (n) => 'EGP ' + Math.round(Number(n) || 0).toLocaleString('en-US') : (n) => money(Number(n) || 0));

// the order's base statuses (the page's nine) — «مفتوحة» = every one not done
const ORDER_OPEN = ['جاري التنفيذ', 'معلّق', 'جاهز للشحن', 'قيد الشحن', 'غير مؤكد', 'في انتظار الرد'];
const ORDER_DONE = ['مكتمل', 'ملغي', 'استرجاع', 'فشل'];
const m = (k, ar, en, re) => ({ k, ar, en, re });
export const TEAM_ASKS = {
  'daily.summary': { perm: 'orders.view' },
  'orders.delay': { perm: 'orders.view' },
  'orders.status': { perm: 'orders.view', def: 'open', modes: [
    m('open', 'مفتوحة', 'open', /مفتوح|open/), m('جاري التنفيذ', 'جاري التنفيذ', 'in progress', /جاري|تحت التنفيذ|in progress/),
    m('معلّق', 'معلّق', 'on hold', /معل[قّ]|on hold/), m('جاهز للشحن', 'جاهز للشحن', 'ready to ship', /جاهز/), m('قيد الشحن', 'قيد الشحن', 'shipping', /قيد الشحن|بيتشحن|shipping/),
    m('مكتمل', 'مكتملة', 'completed', /مكتمل|خلص|completed/), m('ملغي', 'ملغية', 'cancelled', /ملغي|اتلغ|cancel/), m('استرجاع', 'استرجاع', 'refunded', /استرجاع|refund/), m('فشل', 'فشل', 'failed', /فشل|failed/)] },
  'orders.confirm': { perm: 'orders.view', modes: [
    m('غير مؤكد', 'غير مؤكدة', 'not confirmed', /غير مؤكد|مش مؤكد|متأكدش|not confirmed|unconfirmed/), m('في انتظار الرد', 'في انتظار الرد', 'waiting for a reply', /انتظار الرد|مستني الرد|waiting/),
    m('مؤكد بعربون', 'مؤكدة بعربون', 'confirmed with a deposit', /بعربون|with (a )?deposit/), m('مؤكد بدون عربون', 'مؤكدة بدون عربون', 'confirmed without a deposit', /بدون عربون|من غير عربون|without (a )?deposit/)] },
  'orders.value': { perm: 'orders.view', def: 'all', value: true, modes: [m('all', 'كل الأوردرات', 'all orders', /^$/)] },
  'orders.shipping': { perm: 'orders.view', def: 'bosta', modes: [
    m('bosta', 'على بوسطة', 'on Bosta', /على بوسط|اتبعت لبوسط|on bosta/), m('no_bosta', 'جاهزة ومااتبعتش لبوسطة', 'ready and not sent to Bosta', /مااتبعت|متبعتش|مش متبعت|not sent/),
    m('cod_error', 'التحصيل مااتحدثش', 'COD not updated', /تحصيل|cod/)] },
  'orders.update': { perm: 'orders.view', def: 'new', modes: [
    m('new', 'أوردرات جديدة', 'new orders', /جديد|new/), m('edit', 'اتغيّرت حالتها', 'status changed', /اتغير|اتعدل|changed|edited/), m('delete', 'اتمسحت', 'deleted', /اتمسح|ممسوح|deleted/)] },
  'subs.status': { perm: 'orders.view', def: 'open', modes: [
    m('open', 'مفتوحة', 'open', /مفتوح|open/), m('مؤكد', 'مؤكدة', 'confirmed', /مؤكد|confirmed/), m('قيد التنفيذ', 'قيد التنفيذ', 'in progress', /قيد التنفيذ|in progress/),
    m('جاهز للشحن من المبتكر للعميل', 'جاهز للشحن للعميل', 'ready to ship to the customer', /للعميل/), m('جاهز للشحن من المبتكر للمخزن', 'جاهز للشحن للمخزن', 'ready to ship to the stock room', /للمخزن/)] },
  'subs.delay': { perm: 'orders.view' },
  'subs.update': { perm: 'orders.view', def: 'new', modes: [
    m('new', 'أوردرات فرعية جديدة', 'new sub-orders', /جديد|new/), m('edit', 'اتغيّرت حالتها', 'status changed', /اتغير|اتعدل|changed/), m('cancelled', 'اتلغت', 'cancelled', /اتلغ|ملغي|cancel/)] },
  'products.stock': { perm: 'products.view' },
  'products.update': { perm: 'products.view' },
  'makers.making': { perm: 'vendors.view', def: 'late', modes: [
    m('late', 'متأخر', 'late', /متأخر|late/), m('risk', 'قابل للتأخير', 'at risk', /قابل للتأخير|at risk/), m('cancelled', 'اتلغى', 'cancelled', /اتلغ|ملغي|cancel/)] },
  'makers.subs': { perm: 'vendors.view', def: 'any', modes: [
    m('any', 'مفتوحة', 'open', /مفتوح|open/), m('confirmed', 'مؤكد ولسه مااتبلّغش', 'confirmed, not notified yet', /مااتبلغ|متبلغش|اتبلغ|notified|مؤكد جديد/), m('in_progress', 'قيد التنفيذ', 'in progress', /قيد التنفيذ|in progress/)] },
  'makers.update': { perm: 'vendors.view', modes: [
    m('add', 'اتضافوا', 'added', /اتضاف|جداد|جديد|added|new/), m('delete', 'اتمسحوا', 'deleted', /اتمسح|deleted/), m('edit', 'اتعدّلت بياناتهم', 'edited', /اتعدل|بيانات|edited/),
    m('status', 'اتغيّرت حالتهم', 'status changed', /حالت|status/), m('brand', 'براندات', 'brands', /براند|brand/)] },
  'makers.label': { perm: 'vendors.view', def: 'any', dyn: true },
  'inventory.gather': { perm: 'inventory.view' },
  'inventory.lost': { perm: 'inventory.view' },
  'tickets.kind': { perm: 'tickets.view' },
  'tickets.update': { perm: 'tickets.view', def: 'new', modes: [
    m('new', 'جديدة', 'new', /جديد|new/), m('resolved', 'اتحلّت', 'resolved', /اتحل|resolved/), m('closed', 'اتقفلت', 'closed', /اتقفل|closed/), m('late', 'متأخرة', 'late', /متأخر|late/)] },
  'team.state': { perm: null },
  'mine.personal': { perm: null, def: 'unread', modes: [m('unread', 'مش مقروءة', 'unread', /مش مقروء|unread|جديد/), m('all', 'كلها', 'all', /كل|all/)] },
};
export const teamSpec = (el, d) => TEAM_ASKS[str(el) + '.' + str(d)] || null;

const modesOf = (spec, list) => (spec && spec.dyn ? (Array.isArray(list) ? list : []) : (spec && Array.isArray(spec.modes) ? spec.modes : []));
/** the mode a message names: its words, else nothing — a value mode («أكبر من 2000» / «أقل من 500») = 'gt:N' / 'lt:N' */
export function teamModeIn(spec, text, list) {
  if (!spec) return '';
  const raw = str(text); const t = norm(raw);
  if (spec.value) {
    const d = t.replace(/[,،]/g, '');
    const gt = /(اكبر من|اكتر من|فوق|more than|over|above)\s*(\d{2,7})/.exec(d); if (gt) return 'gt:' + gt[2];
    const lt = /(اقل من|اصغر من|تحت|less than|under|below)\s*(\d{2,7})/.exec(d); if (lt) return 'lt:' + lt[2];
    return '';
  }
  for (const x of modesOf(spec, list)) {
    if (!x) continue;
    const re = x.re instanceof RegExp ? x.re : null;
    if (re ? (re.test(t) || re.test(raw.toLowerCase())) : (norm(x.ar) && t.includes(norm(x.ar)))) return x.k;
  }
  return '';
}
export const modeChoices = (spec, list) => modesOf(spec, list).slice(0, 9).map((x) => ({ label: x.ar, labelEn: x.en, to: 'mode:' + x.k }));
export function modeLabel(spec, k, en, list) {
  const v = str(k);
  if (spec && spec.value) {
    const g = /^(gt|lt):(\d+)$/.exec(v); if (g) return (g[1] === 'gt' ? (en ? 'over ' : 'أكبر من ') : (en ? 'under ' : 'أقل من ')) + M(en)(Number(g[2]));
  }
  const x = modesOf(spec, list).find((y) => y && y.k === v);
  return x ? (en ? x.en : x.ar) : '';
}
export const CHOOSE_MODE = ['تقصد أنهي؟', 'Which one?'];
export const NO_PERM = ['ده مش من صلاحياتك يا {العضو} 🙏 لو محتاجه كلّم مديرك.', "That isn't within your permissions, {العضو} 🙏 ask your manager if you need it."];

// Arabic counts: 1 = «… واحد», 2 = the dual, 3–10 = the plural, 11+ = the singular — the templates say the noun themselves, so a count is its number
const more = (n, en) => (n > 0 ? (en ? ' and ' + n + ' more' : ' و' + n + ' تانيين') : '');
/** numbers as «#183871، #183870 …» (10 at most) */
export const numsOf = (keys, en) => { const K = [...new Set((Array.isArray(keys) ? keys : []).map(str).filter(Boolean))]; return K.slice(0, 10).map((k) => '#' + k).join(en ? ', ' : '، ') + more(K.length - 10, en); };
/** names counted by how often they come: the top ones first, 5 at most */
export function topNames(list, en, max = 5) {
  const c = new Map(); for (const n of (Array.isArray(list) ? list : []).map((x) => noPhone(x).slice(0, 40)).filter(Boolean)) c.set(n, (c.get(n) || 0) + 1);
  const L = [...c.entries()].sort((a, b) => b[1] - a[1]); return L.slice(0, max).map(([n]) => n).join(en ? ', ' : '، ') + more(L.length - max, en);
}
export const periodWord = (key, en) => (PERIOD_LABEL[key] || ['', ''])[en ? 1 : 0];
export const inDays = (iso, r) => { const d = str(iso).slice(0, 10); return !!r && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= r.from && d <= r.to; };
export const sumMoney = (rows, key, en) => M(en)((Array.isArray(rows) ? rows : []).reduce((s, r) => s + (Number(isObj(r) ? r[key] : 0) || 0), 0));

/** the order rows of a mode (orders.status / confirm / value / shipping): o = { status, confirm, total, bosta_tracking, bosta_cod_error, bosta_cod_due } */
export function orderInMode(d, k, o) {
  if (!isObj(o)) return false; const st = str(o.status);
  if (d === 'status') return k === 'open' ? !!st && !ORDER_DONE.includes(st) : st === k;
  if (d === 'confirm') return !ORDER_DONE.includes(st) && str(o.confirm) === k;
  if (d === 'value') { if (['ملغي', 'فشل'].includes(st)) return false; const g = /^(gt|lt):(\d+)$/.exec(str(k)); const t = Number(o.total) || 0; return !g ? true : g[1] === 'gt' ? t > Number(g[2]) : t < Number(g[2]); }
  if (d === 'shipping') {
    if (k === 'bosta') return !!o.bosta_tracking && !ORDER_DONE.includes(st);
    if (k === 'no_bosta') return st === 'جاهز للشحن' && !o.bosta_tracking;
    if (k === 'cod_error') return !!o.bosta_cod_error;
  }
  return false;
}
export { ORDER_OPEN, ORDER_DONE };

/** the member's attendance in a period: days = [{ day, mins }] (his sessions summed a day), work = the work days of the range up to today
 *  (his own week days, no holiday), leave = the days of an approved leave → { الساعات, المطلوب, الغياب } */
export function attendanceVars(days, work, leave, dayMinutes, en) {
  const D = new Map(); for (const x of Array.isArray(days) ? days : []) if (isObj(x)) D.set(str(x.day).slice(0, 10), (D.get(str(x.day).slice(0, 10)) || 0) + (Number(x.mins) || 0));
  const W = (Array.isArray(work) ? work : []).map(str); const L = new Set((Array.isArray(leave) ? leave : []).map(str));
  const mins = [...D.values()].reduce((s, v) => s + v, 0); const need = W.filter((d) => !L.has(d)).length * (Number(dayMinutes) || 480);
  const absent = W.filter((d) => !L.has(d) && !D.has(d)).length;
  const h = (n) => String(Math.round((n / 60) * 10) / 10);
  return { 'الساعات': h(mins), 'المطلوب': h(need), 'الغياب': absent ? (en ? absent + (absent === 1 ? ' day' : ' days') : absent === 1 ? 'يوم واحد' : absent === 2 ? 'يومين' : absent + ' أيام') : (en ? 'none 👌' : 'مفيش 👌') };
}

// nothing to count: one plain line instead of the template (decision 25's rule for the team too)
export const TEAM_EMPTY = {
  none: ['مفيش حاجة «{الوضع}» {الفترة} 👌', 'Nothing «{الوضع}» {الفترة} 👌'],
  nonow: ['مفيش حاجة «{الوضع}» دلوقتي 👌', 'Nothing «{الوضع}» right now 👌'],
  late: ['مفيش أوردرات متأخرة ولا قابلة للتأخير {الفترة} 👌', 'No late or at-risk orders {الفترة} 👌'],
  sublate: ['مفيش أوردرات فرعية متأخرة ولا قابلة للتأخير {الفترة} 👌', 'No late or at-risk sub-orders {الفترة} 👌'],
  stock: ['كل المنتجات اللي بنتابع كميتها متوفرة 👌', 'Every product we track stock for is available 👌'],
  gather: ['مفيش تجميعات مفتوحة في المخزن دلوقتي 👌', 'No open consolidations in the stock room right now 👌'],
  lost: ['مفيش قطع اتعلّمت مفقودة {الفترة} 👌', 'No pieces were marked lost {الفترة} 👌'],
  mine: ['مفيش إشعارات «{الوضع}» ليك {الفترة} 👌', 'No «{الوضع}» notifications for you {الفترة} 👌'],
};
