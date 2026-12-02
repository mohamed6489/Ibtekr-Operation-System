/* Ibtekr — when a saved report is sent (Safwat 1 Dec [#14, #15] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4.1):
   a report that is «ذكي» too has a fixed time — `send` = { at: 'HH:MM', repeat: 'daily' | 'weekly' | 'monthly', days, period }.
   The page (the report's form) and the server (notify — the step that sends them) read this one file:
   app/js/pages/report-send.js = supabase/functions/_shared/report-send.js, letter for letter (a test compares them). Pure.

     days    weekly: 1 = السبت … 7 = الجمعة (one or more)        monthly: the month's days 1–28 (one or more)        daily: none
     period  the days its rows take, counted from the day it is sent: today · yesterday · last7 · last14 · last28 · last30 ·
             thisWeek · lastWeek · thisMonth · lastMonth · max (every day)

     IBReportSend.error(send) → null | the Arabic line
     IBReportSend.due(send, now, last, since) → it goes out at this tick. now / last / since = { day: 'YYYY-MM-DD', min } in Cairo
       (last = when it last went out, since = when it was made or last changed — a report made after today's time waits for its next one)
     IBReportSend.range(send, day, weekStart) → { from, to } | null (every day). weekStart: 6 = Saturday (default), 0 = Sunday, 1 = Monday
     IBReportSend.text(send) → «كل يوم الساعة 9:05 ص · عن أمس» */
(function (root) {
  'use strict';
  const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const REPEATS = [['daily', 'كل يوم'], ['weekly', 'كل أسبوع'], ['monthly', 'كل شهر']];
  const WEEK = [[1, 'السبت'], [2, 'الأحد'], [3, 'الاتنين'], [4, 'الثلاثاء'], [5, 'الأربعاء'], [6, 'الخميس'], [7, 'الجمعة']];
  const PERIODS = [['today', 'اليوم'], ['yesterday', 'أمس'], ['last7', 'آخر 7 أيام'], ['last14', 'آخر 14 يومًا'], ['last28', 'آخر 28 يومًا'], ['last30', 'آخر 30 يومًا'],
    ['thisWeek', 'هذا الأسبوع'], ['lastWeek', 'الأسبوع الماضي'], ['thisMonth', 'هذا الشهر'], ['lastMonth', 'الشهر الماضي'], ['max', 'كل الفترات']];
  const MONTH_MAX = 28;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const ints = (v, max) => arr(v).map(Number).filter((n, i, a) => Number.isInteger(n) && n >= 1 && n <= max && a.indexOf(n) === i).sort((a, b) => a - b);
  /** The schedule in its kept shape, or null when it is not one. */
  function clean(send) {
    if (!send || typeof send !== 'object' || !HHMM.test(String(send.at || ''))) return null;
    const repeat = REPEATS.some(([k]) => k === send.repeat) ? send.repeat : null; if (!repeat) return null;
    const period = PERIODS.some(([k]) => k === send.period) ? send.period : null; if (!period) return null;
    const days = repeat === 'weekly' ? ints(send.days, 7) : repeat === 'monthly' ? ints(send.days, MONTH_MAX) : [];
    if (repeat !== 'daily' && !days.length) return null;
    return repeat === 'daily' ? { at: send.at, repeat, period } : { at: send.at, repeat, days, period };
  }
  function error(send) {
    if (!send || typeof send !== 'object') return 'اختار ميعاد الإرسال';
    if (!HHMM.test(String(send.at || ''))) return 'اكتب ساعة الإرسال صح: الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 وبعدها ص أو م — زي 9:05 ص';
    if (!REPEATS.some(([k]) => k === send.repeat)) return 'اختار التكرار (كل يوم / كل أسبوع / كل شهر)';
    if (send.repeat === 'weekly' && !ints(send.days, 7).length) return 'اختار يوم واحد على الأقل من الأسبوع';
    if (send.repeat === 'monthly' && !ints(send.days, MONTH_MAX).length) return 'اختار يوم واحد على الأقل من الشهر (من 1 لـ 28)';
    if (!PERIODS.some(([k]) => k === send.period)) return 'اختار فترة التقرير';
    return null;
  }
  const atMin = (at) => Number(String(at).slice(0, 2)) * 60 + Number(String(at).slice(3, 5));
  // the week's day of a date, 1 = Saturday … 7 = Friday
  const satDay = (day) => ((new Date(Date.parse(String(day) + 'T00:00:00Z')).getUTCDay() + 1) % 7) + 1;
  function dayOn(send, day) {
    if (send.repeat === 'daily') return true;
    if (send.repeat === 'weekly') return ints(send.days, 7).includes(satDay(day));
    return ints(send.days, MONTH_MAX).includes(Number(String(day).slice(8, 10)));
  }
  function due(send0, now, last, since) {
    const send = clean(send0); if (!send || !now || !now.day) return false;
    const t = atMin(send.at); if (Number(now.min) < t) return false;
    if (!dayOn(send, now.day)) return false;
    if (last && last.day && (last.day > now.day || (last.day === now.day && Number(last.min) >= t))) return false; // today's went out
    if (since && since.day === now.day && Number(since.min) > t) return false; // made / changed after today's time
    return true;
  }
  const addDays = (day, n) => new Date(Date.parse(String(day) + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  function range(send0, day, weekStart) {
    const send = clean(send0); if (!send || send.period === 'max' || !/^\d{4}-\d{2}-\d{2}$/.test(String(day))) return null;
    const ws = weekStart === 0 || weekStart === 1 ? weekStart : 6; // getUTCDay of the week's first day
    const dow = new Date(Date.parse(day + 'T00:00:00Z')).getUTCDay(); const into = (dow - ws + 7) % 7; // days since the week began
    const y = Number(day.slice(0, 4)); const m = Number(day.slice(5, 7)); const iso = (yy, mm, dd) => yy + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
    switch (send.period) {
      case 'today': return { from: day, to: day };
      case 'yesterday': return { from: addDays(day, -1), to: addDays(day, -1) };
      case 'last7': return { from: addDays(day, -6), to: day };
      case 'last14': return { from: addDays(day, -13), to: day };
      case 'last28': return { from: addDays(day, -27), to: day };
      case 'last30': return { from: addDays(day, -29), to: day };
      case 'thisWeek': return { from: addDays(day, -into), to: day };
      case 'lastWeek': { const s = addDays(day, -into - 7); return { from: s, to: addDays(s, 6) }; }
      case 'thisMonth': return { from: iso(y, m, 1), to: day };
      case 'lastMonth': { const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1; return { from: iso(py, pm, 1), to: iso(py, pm, new Date(Date.UTC(py, pm, 0)).getUTCDate()) }; }
      default: return null;
    }
  }
  const t12 = (at) => { const m = HHMM.exec(String(at || '')); if (!m) return ''; const H = Number(m[1]); return (H % 12 || 12) + ':' + m[2] + ' ' + (H < 12 ? 'ص' : 'م'); };
  const periodName = (k) => (PERIODS.find((x) => x[0] === k) || [k, k])[1];
  function text(send0) {
    const send = clean(send0); if (!send) return '';
    const when = send.repeat === 'daily' ? 'كل يوم' : send.repeat === 'weekly' ? 'كل ' + send.days.map((d) => (WEEK.find((x) => x[0] === d) || [d, d])[1]).join(' و')
      : 'يوم ' + send.days.join(' و') + ' من كل شهر';
    return when + ' الساعة ' + t12(send.at) + ' · عن ' + periodName(send.period);
  }
  const api = { REPEATS, WEEK, PERIODS, MONTH_MAX, clean, error, due, range, text, periodName, satDay, t12 };
  root.IBReportSend = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
