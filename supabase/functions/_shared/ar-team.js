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
// a segment's conversations (4c2b2): new (unread or still new) · waiting for our reply · late (waiting past the SLA — not the comments)
function CONV_MODES(late) {
  return [m('new', 'جديدة', 'new', /جديد|مش مقروء|new|unread/), ...(late ? [m('late', 'متأخرة', 'late', /متاخر|اتاخر|late/)] : []),
    m('waiting', 'مستنية ردنا', 'waiting for our reply', /مستني|مستنيه|رد|waiting/)];
}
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
  // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the shipments (order_tracking) by stage — the open ones now, a stage that
  // ends one (delivered · returned · lost · damaged · cancelled) by the day it entered it in the period; «stuck» = a failed attempt or > 3 days
  'orders.ship': { perm: 'orders.view', def: 'open', now: ['open', 'label', 'waiting', 'picked', 'transit', 'out', 'failed', 'returning', 'stuck'], modes: [
    m('open', 'كل الشحنات المفتوحة', 'every open shipment', /مفتوح|كل الشحنات|open/), m('label', 'لسه مفيش بيك أب', 'no pickup asked yet', /بيك ?أب|بوليص|pickup|waybill/),
    m('waiting', 'مستني المندوب', 'waiting for the courier', /مستني المندوب|المندوب لسه|waiting/), m('picked', 'اتستلمت منا', 'picked up', /اتستلم|picked/),
    m('transit', 'في الطريق', 'in transit', /في الطريق|transit/), m('out', 'خرجت للتوصيل', 'out for delivery', /خرجت|للتوصيل|out for/),
    m('delivered', 'اتسلّمت للعميل', 'delivered', /اتسلم|وصلت|delivered/), m('failed', 'محاولة فاشلة / مؤجل', 'failed attempt', /فاشل|مؤجل|failed/),
    m('returning', 'مرتجع في الطريق', 'returning', /مرتجع في الطريق|راجعه|returning/), m('returned', 'رجعتلنا', 'returned', /رجعت|رجعتلنا|returned/),
    m('lost', 'ضاعت', 'lost', /ضاعت|lost/), m('damaged', 'تالفة', 'damaged', /تالف|اتلفت|damaged/), m('cancelled', 'اتلغت', 'cancelled', /اتلغت|ملغيه|cancel/),
    m('stuck', 'متأخر / مشكلة', 'stuck or a problem', /واقف|متاخر|مشكل|stuck|problem/)] },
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
  // ---- 4c2 (decision 30): the money — the accounts page's own view permission (P = without «المرتبات», as the page), the salaries'
  // sheet by sensitive.salaries (F only), a product's maker price by sensitive.commission (F only — else only its selling price)
  'makers.accounts': { perm: 'accounts.view', need: 'maker' },
  'accounts.sales': { perm: 'accounts.view' },
  'accounts.expenses': { perm: 'accounts.view' },
  'accounts.payroll': { perm: 'sensitive.salaries', full: true },
  'accounts.subs': { perm: 'accounts.view', def: 'due', modes: [
    m('due', 'قرب يتجدد', 'renewing soon', /يتجدد|التجديد|تجديد|renew/), m('withdraw', 'اتدفع', 'paid', /اتدفع|دفعنا|اتحول|paid/)] },
  'accounts.ads': { perm: 'accounts.view' },
  'accounts.makers': { perm: 'accounts.view' },
  'accounts.actual': { perm: 'accounts.view', modes: [
    m('حساب البنك', 'حساب البنك', 'the bank account', /بنك|bank/), m('حساب بوسطة', 'حساب بوسطة', 'the Bosta account', /بوسط|bosta/),
    m('حساب باي موب', 'حساب باي موب', 'the PayMob account', /باي ?موب|paymob/), m('محفظة إلكترونية', 'المحفظة الإلكترونية', 'the e-wallet', /محفظ|wallet/), m('حساب انستاباي', 'حساب انستاباي', 'the InstaPay account', /ا[نِ]?ستا ?باي|انستباي|instapay|insta pay/i),
    m('أوبريشن', 'عهدة التشغيل (أوبريشن)', 'the operations custody', /اوبريشن|عهد|operation|custody/)] },
  'accounts.summary': { perm: 'accounts.view' },
  'custody.balance': { perm: 'accounts.view' },
  'products.details': { perm: 'products.view' },
  // 4c2b — the customers (decisions 36–37): the customer-service page's own filters on ar_member_customers (0233) — _shared/ar-customers.js
  ...Object.fromEntries(['all', 'rating', 'chans', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm'].map((d) => ['customers.' + d, { perm: 'cs.view', cust: true }])),
  // 4c2b2 (decision 40): the messages — the conversations he may see (0247's ar_member_convs: cs.view P = his own) — no name, no words
  'messages.customers': { perm: 'cs.view', def: 'waiting', conv: 'customers', modes: CONV_MODES(true) },
  'messages.vendors': { perm: 'cs.view', def: 'waiting', conv: 'vendors', modes: CONV_MODES(true) },
  'messages.comments': { perm: 'cs.view', def: 'waiting', conv: 'comments', modes: CONV_MODES(false) },
  // the assistants: their own notes in the bell — the assistant of the mode, seen by him (0247's ar_member_agent_can)
  'ai.info': { perm: null, agents: true, modes: [
    m('trends', 'آخر التريندات', 'the latest trends', /ترند|trend/), m('rival_ads', 'إعلانات المنافسين', "the competitors' ads", /منافس|competitor|rival/),
    m('posts', 'أداء المنشورات', "the posts' performance", /منشور|بوست|post/), m('campaigns', 'أداء الحملات الإعلانية', "the campaigns' performance", /حمل|كامبين|campaign/),
    m('pixel', 'حالة البيكسل', "the pixel's state", /بيكسل|pixel/), m('faults', 'أعطال النظام', "the system's faults", /عطل|اعطال|fault|error/),
    m('wp', 'تحديثات ووردبريس', 'WordPress updates', /ووردبريس|وورد بريس|wordpress/), m('storage', 'مساحة التخزين', 'the storage space', /مساح|تخزين|storage/),
    m('speed', 'كفاءة النظام', "the system's speed", /كفاء|سرع|speed|performance/)] },
  'ai.update': { perm: null, agents: true, modes: [
    m('rule', 'القواعد', 'the rules', /قاعد|قواعد|rule/), m('skill', 'السكيلز', 'the skills', /سكيل|skill/), m('agent', 'المساعدين', 'the assistants', /مساعد|agent|assistant/),
    m('post', 'البوستات', 'the posts', /بوست|منشور|post/)] },
  // the platforms' links (the settings' «الربط بالمنصات» — the admin's page): what stopped and what was paused
  'system.links': { perm: 'settings.view', def: 'down', modes: [
    m('paused', 'الموقوف مؤقتًا', 'links paused', /مؤقت|paused/), m('down', 'الربط الواقف', 'links that stopped', /واقف|وقف|stopped|down/)] },
  // the team's own updates (HR's page — hr.view P = him and the ones he manages): the attendance and the members' changes
  'team.update': { perm: 'hr.view', def: 'on_shift', now: ['on_shift'], modes: [
    m('on_shift', 'في الدوام دلوقتي', 'on shift now', /في الدوام|حاضر|دلوقتي|on shift|now/), m('clock_in', 'سجّلوا حضور', 'clocked in', /سجل حضور|حضور|clock(ed)? in/),
    m('clock_out', 'سجّلوا انصراف', 'clocked out', /انصراف|مشي|clock(ed)? out/), m('member_add', 'اتضافوا للفريق', 'added to the team', /جديد|اتضاف|added|new/),
    m('member_delete', 'اتحذفوا من الفريق', 'removed from the team', /اتحذف|اتمسح|removed|deleted/), m('member_edit', 'اتعدّلت بياناتهم', 'edited', /اتعدل|بيانات|edited/),
    m('member_suspend', 'اتوقفوا', 'suspended', /اتوقف|وقف|suspend/), m('member_activate', 'اتفعّلوا', 'activated', /اتفعل|تفعيل|activat/)] },
};
// the accounts' own five (0141 — «أوبريشن» = the operations' custody, notify/rules.ts CUSTODY)
export const ACCOUNTS = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'حساب انستاباي', 'أوبريشن'];
export const CUSTODY = 'أوبريشن';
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
export const ASK_MAKER = ['ابعتلي اسم المبتكر 🙏', 'Send me the maker\'s name 🙏'];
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
export { M as moneyOf };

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
  // 4c2
  sales: ['مفيش مبيعات اتحسبت {الفترة} 👌', 'No sales counted {الفترة} 👌'],
  expenses: ['مفيش مصاريف اتسجلت {الفترة} 👌', 'No expenses recorded {الفترة} 👌'],
  ads: ['مفيش صرف إعلانات {الفترة} 👌', 'No ad spend {الفترة} 👌'],
  subs: ['مفيش اشتراكات «{الوضع}» {الفترة} 👌', 'No subscriptions «{الوضع}» {الفترة} 👌'],
  moves: ['مفيش حركات على الحسابات {الفترة} 👌', 'No moves on the accounts {الفترة} 👌'],
  payroll: ['لسه مفيش كشف مرتبات اتفتح 👌', 'No payroll sheet opened yet 👌'],
  // 4c2b — the customers
  cust: ['مفيش عملاء «{الوضع}» {الفترة} 👌', 'No customers «{الوضع}» {الفترة} 👌'],
  custnone: ['مفيش عملاء ليهم نشاط {الفترة} 👌', 'No customers active {الفترة} 👌'],
  custnum: ['ابعتلي الرقم 🙏 زي «أكبر من 5000» أو «أصغر من 3».', 'Send me the number 🙏 like «over 5000» or «under 3».'],
  maker: ['مالقيتش مبتكر بالاسم ده 🙏 ابعتلي اسمه زي ما هو على السيستم.', "I couldn't find a maker by that name 🙏 send his name as it is on the system."],
};
// a maker named in a message: the longest name it says (folded letters), else null
export function makerIn(list, text) {
  const t = norm(text); let best = null;
  for (const v of Array.isArray(list) ? list : []) { const n = norm(v && v.name); if (n.length >= 2 && t.includes(n) && (!best || n.length > norm(best.name).length)) best = v; }
  return best;
}
/** the sum of the money of rows: deposit +, withdraw − (a move's direction) */
export const netOf = (rows) => (Array.isArray(rows) ? rows : []).reduce((s, r) => s + (isObj(r) ? (r.direction === 'deposit' ? 1 : -1) * (Number(r.amount) || 0) : 0), 0);
/** a Dokan withdrawal's state in the page's words (VD.WD_STATUS — 0152) */
export const WD_STATE = { pending: ['طلب جديد', 'new'], approved: ['تم الدفع', 'paid'], paid: ['تم الدفع', 'paid'], cancelled: ['تم الرفض', 'rejected'], rejected: ['تم الرفض', 'rejected'] };
/** the payroll sheet's state words (hr_payroll.status) */
export const PAY_STATE = { 'مسودة': ['مسودة', 'draft'], 'مراجعة': ['في المراجعة', 'in review'], 'معتمد': ['اتعتمد', 'approved'], 'مدفوع': ['اتحوّل', 'paid'] };
/** a product's admin commission (the products page's commissionParams, decision 12 / 0121): the product's own, else its store's — for a
 *  category_based store the nearest category (or ancestor, in English) with a figure — → { rate, fee } or null */
export function commissionOn(p, o) {
  const own = isObj(o.own) ? o.own : null;
  if (own && own.rate != null) return own.type === 'flat' ? { rate: 0, fee: Number(own.rate) || 0 } : { rate: Number(own.rate) || 0, fee: Number(own.fee) || 0 };
  const v = isObj(o.vendorRate) ? o.vendorRate : null; if (!v) return null;
  let rate = v.rate == null ? null : Number(v.rate); let fee = Number(v.flat) || 0;
  if (v.commission_type === 'category_based') {
    const cats = o.cats instanceof Map ? o.cats : new Map(); const byCat = o.catRates instanceof Map ? o.catRates : new Map();
    const en = (id) => { const n = Number(id); if (cats.has(n)) return n; for (const c of cats.values()) if (Number(c.ar_id) === n) return Number(c.id); return null; };
    for (const raw of Array.isArray(p.category_ids) ? p.category_ids : []) {
      let cur = cats.get(en(raw)); const seen = new Set(); let hit = null;
      while (cur && !seen.has(cur.id) && !hit) { seen.add(cur.id); const c = byCat.get(Number(cur.id)); if (c && c.rate != null) hit = c; cur = cur.parent_id ? cats.get(Number(cur.parent_id)) : null; }
      if (hit) { rate = Number(hit.rate); fee = Number(hit.flat) || 0; break; }
    }
  }
  return rate == null ? null : { rate, fee };
}
export const makerPriceOf = (sale, c) => (sale == null || !c ? null : Math.round((Number(sale) - (Number(sale) * c.rate / 100 + c.fee)) * 100) / 100);

// ---------------------------------------------------------------- 4c2b2 (decision 40)
/** a platform's word (a conversation's / a comment's) */
export const PLATFORM_WORD = { whatsapp: ['واتساب', 'WhatsApp'], messenger: ['ماسنجر', 'Messenger'], facebook: ['فيسبوك', 'Facebook'], instagram: ['إنستجرام', 'Instagram'],
  tiktok: ['تيك توك', 'TikTok'], email: ['الإيميل', 'e-mail'], site: ['الموقع', 'the site'] };
export const platformsOf = (list, en) => [...new Set((Array.isArray(list) ? list : []).map(str).filter(Boolean))]
  .map((p) => (PLATFORM_WORD[p] || [p, p])[en ? 1 : 0]).join(en ? ', ' : ' · ');
/** how long ago, in words: «45 دقيقة» · «ساعتين» · «3 أيام» (never 0 — «دقيقة» at least) */
export function agoWords(mins, en) {
  const n = Math.max(1, Math.round(Number(mins) || 0));
  if (n < 60) return en ? n + (n === 1 ? ' minute' : ' minutes') : n === 1 ? 'دقيقة' : n === 2 ? 'دقيقتين' : n + (n <= 10 ? ' دقايق' : ' دقيقة');
  const h = Math.round(n / 60); if (h < 24) return en ? h + (h === 1 ? ' hour' : ' hours') : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h <= 10 ? ' ساعات' : ' ساعة');
  const d = Math.round(h / 24); return en ? d + (d === 1 ? ' day' : ' days') : d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + (d <= 10 ? ' أيام' : ' يوم');
}
/** a conversation in a mode: c = { status, unread, waiting_since } — new = unread or still «جديدة», waiting = «مستنية ردنا», late = waiting ≥ the SLA */
export function convInMode(mode, c, nowMs, slaMin) {
  if (!isObj(c) || str(c.status) === 'اتحلت') return false;
  if (mode === 'new') return str(c.status) === 'جديدة' || Number(c.unread) > 0;
  if (str(c.status) !== 'مستنية ردنا') return false;
  if (mode === 'waiting') return true;
  if (mode === 'late') { const t = Date.parse(str(c.waiting_since)); return Number.isFinite(t) && (Number(nowMs) - t) / 60000 >= (Number(slaMin) > 0 ? Number(slaMin) : 60); }
  return false;
}
/** the assistant a mode of «معلومات» belongs to (the catalogue's `agent` — notify's case 'ai.info'); «تحديث» = the general manager */
export const INFO_AGENT = { trends: 'designer', rival_ads: 'buyer', posts: 'buyer', campaigns: 'buyer', pixel: 'buyer', faults: 'dev', wp: 'dev', storage: 'dev', speed: 'dev' };
export const UPDATE_AGENT = 'manager';
/** an assistant's note under a mode (its ref — the engines' own prefixes) */
export function noteInMode(d, mode, ref) {
  const r = str(ref);
  if (d === 'update') return r.startsWith('upd:' + mode + ':');
  if (mode === 'pixel') return /^pixel:/.test(r);
  if (mode === 'campaigns') return /^(daily|rule):/.test(r);
  if (mode === 'wp') return /^dev:wp:/.test(r);
  if (mode === 'speed') return /^dev:speed:/.test(r);
  if (mode === 'faults') return /^dev:/.test(r) && !/^dev:(wp|speed):/.test(r);
  return false;
}
/** the project's space against its plan (storage_usage — notify's storageFull): «قاعدة البيانات 120 ميجا من 500 (24%) · …» */
export function storageWords(u, set, en) {
  const lim = { db_mb: 500, files_mb: 1024, ...(isObj(set) ? set : {}) }; const out = [];
  const mb = (b) => Number(b || 0) / 1048576;
  const fmt = (n) => (n >= 1024 ? (n / 1024).toFixed(1) + (en ? ' GB' : ' جيجا') : Math.round(n) + (en ? ' MB' : ' ميجا'));
  for (const [used, max, ar, eng] of [[mb(isObj(u) ? u.db_bytes : 0), Number(lim.db_mb), 'قاعدة البيانات', 'the database'], [mb(isObj(u) ? u.files_bytes : 0), Number(lim.files_mb), 'الملفات', 'the files']]) {
    if (!(max > 0)) continue; out.push((en ? eng : ar) + ' ' + fmt(used) + (en ? ' of ' : ' من ') + fmt(max) + ' (' + Math.round((used / max) * 100) + '%)');
  }
  return out.join(' · ');
}
Object.assign(TEAM_EMPTY, {
  convs: ['مفيش محادثات «{الوضع}» دلوقتي 👌', 'No «{الوضع}» conversations right now 👌'],
  notes: ['مفيش حاجة «{الوضع}» عند المساعد {الفترة} 👌', 'Nothing «{الوضع}» from the assistant {الفترة} 👌'],
  links: ['كل الربط بالمنصات شغّال دلوقتي 👌', 'Every platform link is working right now 👌'],
  paused: ['مفيش ربط موقوف مؤقتًا دلوقتي 👌', 'No link is paused right now 👌'],
  pausedList: ['موقوف مؤقتًا: {المنصات_الواقفة} — لحد {من_إمتى} ⏸️', 'Paused: {المنصات_الواقفة} — until {من_إمتى} ⏸️'],
  shift: ['مفيش حد في الدوام دلوقتي 👌', 'Nobody is on shift right now 👌'],
});
