// The alerts' element variables (the auto-reply's phase 6 — Safwat 13 Dec «كل العناصر»: docs/superpowers/plans/2026-12-06-autoreply-live.md
// decision 42). Each alert element carries the auto-reply's variables of the same element, filled here from the rows notify/rules.ts
// reads — the words the auto-reply's answers use (_shared/ar-answer.js), said about the maker / the member to the team (ليه / عليه, not
// ليك / عليك). Pure: no database. Never a phone, an address, a bank account, a commission or a salary — the maker's balance and his
// withdrawal are money: the catalogue marks them `perm` and notif-engine writePlan drops them for a member without «accounts.view».
import { pickupVars, productVars, transferVars, withdrawVars } from './ar-answer.js';
import { makerLedger } from './portal.js';
import './notif-catalog.js';

const C = globalThis.IBNotifCatalog;
const str = (v) => String(v == null ? '' : v);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const money = (n) => (Number.isFinite(Number(n)) ? Math.round(Number(n)).toLocaleString('en-US') + ' ج.م' : '');
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + many);
const clean = (s, max = 80) => str(s).replace(/[<>]/g, '').replace(/\+?[\d٠-٩][\d٠-٩\s-]{7,}[\d٠-٩]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const put = (x, k, v) => { const s = str(v).trim(); if (s) x[k] = s; return x; };

/** «دقيقة» / «دقيقتين» / «N دقايق» / «N دقيقة», and «N س M د» from an hour. */
export function minutesWord(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (m < 60) return count(m || 1, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
  const h = Math.floor(m / 60); const r = m % 60; return h + ' س' + (r ? ' ' + r + ' د' : '');
}
/** «من النهارده» / «من يوم» / «من يومين» / «من N أيام» / «من N يوم». */
export const sinceWord = (days) => { const d = Math.max(0, Math.round(Number(days) || 0)); return d === 0 ? 'من النهارده' : 'من ' + count(d, 'يوم', 'يومين', 'أيام', 'يوم'); };
/** «يوم» / «يومين» / «N أيام» / «N يوم». */
export const daysWord = (days) => { const d = Math.max(0, Math.round(Number(days) || 0)); return count(d || 1, 'يوم', 'يومين', 'أيام', 'يوم'); };

/**
 * A maker's variables — d: { balance (dokan_balances.balance or null — not read yet = no «الرصيد»), moves (acc_vendor_moves), carry
 * (the last settlement's carry_out), withdrawal (his latest dokan_withdrawals row), payDays (settings payments.payout.days), pickup (his
 * next bosta_pickups row), lost (his pieces marked «مفقود»), label (his follow-up label's name), exec ({ orders, pieces } in progress) };
 * today = Cairo's day (YYYY-MM-DD). Each key only from what was read — a missing input leaves its variable out.
 */
export function makerExtras(d, today) {
  const x = {}; if (!isObj(d)) return x;
  if (d.balance != null && Number.isFinite(Number(d.balance))) {
    const L = makerLedger({ balance: d.balance, moves: Array.isArray(d.moves) ? d.moves : [], carry: d.carry || 0 }); const n = Number(L.net);
    put(x, 'الرصيد', n > 0 ? money(n) + ' ليه' : n < 0 ? money(-n) + ' عليه' : 'صفر — حسابه متصفّي');
  }
  if (d.withdrawal) put(x, 'طلب_السحب', withdrawVars(d.withdrawal, false)['طلب_السحب']);
  if (Array.isArray(d.payDays)) put(x, 'ميعاد_التحويل', transferVars(d.payDays, today, false)['ميعاد_التحويل']);
  if (d.pickup) put(x, 'ميعاد_البيك_أب', pickupVars(d.pickup, false)['ميعاد_البيك_أب']);
  if (d.lost != null && Number(d.lost) > 0) put(x, 'المفقودات', C.pcsWord(Number(d.lost)));
  if (d.label) put(x, 'حالة_المتابعة', clean(d.label, 40));
  if (isObj(d.exec) && Number(d.exec.orders) > 0) put(x, 'قيد_التنفيذ', Math.round(Number(d.exec.orders)) + ' أوردر · ' + C.pcsWord(Number(d.exec.pieces) || 0));
  return x;
}

/** A product's variables — p: its products row (price · stock_status · manage_stock · stock_quantity · sku), maker: its maker's name. */
export function productExtras(p, maker) {
  const x = {}; if (!isObj(p)) return x;
  const v = productVars(p, false);
  put(x, 'السعر', v['السعر']); put(x, 'المخزون', v['المخزون']);
  put(x, 'SKU', str(p.sku).replace(/[^\w.-]/g, '').slice(0, 40));
  if (maker) put(x, 'مبتكر_المنتج', clean(maker, 60));
  return x;
}

const TICKET_WORD = { open: 'مفتوح', in_progress: 'جاري العمل', waiting: 'بانتظار الرد', resolved: 'تم الحل', closed: 'مغلق' };
const dayOf = (iso) => { try { return new Date(str(iso)).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch { return ''; } };
const between = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
/** A request's variables — t: its tickets row (status · assignee_role · created_at), kind: its kind's word (reqKinds), today. */
export function ticketExtras(t, kind, today) {
  const x = {}; if (!isObj(t)) return x;
  put(x, 'نوع_الطلب', clean(kind, 40));
  put(x, 'حالة_الطلب', TICKET_WORD[str(t.status)] || '');
  put(x, 'الفريق_المسؤول', clean(t.assignee_role, 40));
  const d = dayOf(t.created_at); if (/^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d{4}-\d{2}-\d{2}$/.test(str(today))) put(x, 'عمر_الطلب', sinceWord(between(d, today)));
  return x;
}

/**
 * A member's variables — role: his main role's name, manager: his manager's name, sessions: his hr_attendance rows of today
 * ({ in_at, out_at }; an open one counts to now), nowMs.
 */
export function memberExtras({ role, manager, sessions }, nowMs) {
  const x = {}; put(x, 'الدور', clean(role, 40)); put(x, 'المدير', clean(manager, 60));
  if (Array.isArray(sessions) && sessions.length) {
    let ms = 0; for (const s of sessions) { const a = Date.parse(str(s.in_at)); const b = s.out_at ? Date.parse(str(s.out_at)) : nowMs; if (Number.isFinite(a) && Number.isFinite(b) && b > a) ms += b - a; }
    if (ms > 0) put(x, 'ساعات_النهارده', minutesWord(ms / 60000));
  }
  return x;
}

const PLATFORM = { whatsapp: 'واتساب', messenger: 'ماسنجر', facebook: 'فيسبوك', instagram: 'إنستجرام', tiktok: 'تيك توك', site: 'الموقع', email: 'إيميل' };
/** A conversation's variables — its platform's word, and how long it has waited for our reply (minutes; null = not waiting). */
export function conversationExtras(platform, waitMin) {
  const x = {}; const p = str(platform).toLowerCase();
  put(x, 'المنصة', PLATFORM[p] || clean(p, 20));
  if (waitMin != null && Number.isFinite(Number(waitMin))) put(x, 'مستني_من', minutesWord(waitMin));
  return x;
}
