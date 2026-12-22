/* قواعد منع الحظر للحملات (صفوت 22 ديسمبر — «زود اعدادات منع الحظر دي»؛ docs/superpowers/plans/2026-12-22-campaign-safety.md، القرارات 4–7).
   ملف واحد بنسختين بالحرف: app/js/pages/campaign-safety.js (الصفحة) = supabase/functions/_shared/campaign-safety.js (المرسِل) —
   tests/functions/campaign-safety.test.mjs بيقارنهم. من غير أي قراية ولا إرسال.
     DEFAULTS / LIMITS   البداية الهادية وحدود كل خانة · clean(v) المحفوظ → أرقام جوه الحدود دايمًا (السيرفر بيقص) · errors(v) رسايل الفورم
     pace(facts, v, now) الرقم يبعت دلوقتي؟ { ok } أو { ok: false, why, waitMs } — why: hours · day · hour · rest · error · gap
                         facts = cs_campaign_pace (0285): { day, hour, hour_at, sent_at, last_id, last_at, last_bad, claimed_at }
     hours(now, v) / tomorrow(now, v)  جوه المواعيد؟ وفاضل قد إيه على أول ميعاد (بكرة)
     stopWhy(run, v)     الحملة تقف لوحدها؟ streak · numbers · stops · refused — run = cs_campaign_counts().run: { tried, refused, stops,
                         streak, misses } · STOP_WHY كلام كل سبب (الصفحة والجرس)
     estimate(n, v, o)   هتاخد قد إيه · describe(v) الإعدادات بالكلام · human(seconds) «5 دقايق» · t12('22:00') «10:00 م» */
(function (root) {
  'use strict';
  const DEFAULTS = Object.freeze({ on: true, gapMin: 25, gapMax: 60, batch: 20, batchRest: 300, rest50: 600, rest100: 1200, perHour: 40, perDay: 200, errorWait: 120, from: '09:00', to: '22:00', complaint: true, againDays: 7, stopPct: 5 });
  const LIMITS = Object.freeze({ gapMin: [20, 600], gapMax: [20, 900], batch: [5, 100], batchRest: [0, 7200], rest50: [0, 7200], rest100: [0, 14400], perHour: [1, 200], perDay: [1, 1000], errorWait: [5, 3600], againDays: [0, 60], stopPct: [1, 20] });
  const FLOOR = 20;                 // ثواني: أقل فاصل بين رسالتين، والحماية مقفولة كمان
  const STOP_MIN = 20;              // رسايل: النسبة بتتحسب بعدها
  const STREAK = 3;                 // رسايل ورا بعض واتساب رفضها
  const MISSES = 10;                // أرقام ورا بعض طلعت مش على واتساب
  // ليه الحملة وقفت لوحدها (cs_campaigns.stats.stopped)
  const STOP_WHY = Object.freeze({ streak: STREAK + ' رسايل ورا بعض ما اتبعتوش', numbers: MISSES + ' أرقام ورا بعض طلعوا مش على واتساب', stops: 'اللي كتبوا «إيقاف» عدّوا النسبة المسموحة', refused: 'الرسايل اللي ما اتبعتتش عدّت النسبة المسموحة', logged_out: 'الرقم اتفصل من واتساب', no_template: 'قالب الحملة مابقاش معتمد من Meta' });
  const HOUR = 3600e3; const FLIGHT_MS = 120e3; const DAY_S = 86400;
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const intOf = (v) => { if (v === '' || v == null || typeof v === 'boolean') return null; const n = Math.round(Number(v)); return Number.isFinite(n) ? n : null; };
  const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const minOf = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const msOf = (v) => { const t = typeof v === 'number' ? v : Date.parse(String(v == null ? '' : v)); return Number.isFinite(t) ? t : null; };
  const count = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

  function clean(v) {
    const x = isObj(v) ? v : {}; const o = {};
    Object.keys(DEFAULTS).forEach((k) => {
      if (LIMITS[k]) { const n = intOf(x[k]); o[k] = n == null ? DEFAULTS[k] : Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], n)); }
      else if (k === 'from' || k === 'to') o[k] = isTime(x[k]) ? x[k] : DEFAULTS[k];
      else o[k] = typeof x[k] === 'boolean' ? x[k] : DEFAULTS[k];
    });
    if (o.gapMax < o.gapMin) o.gapMax = o.gapMin;
    if (minOf(o.from) >= minOf(o.to)) { o.from = DEFAULTS.from; o.to = DEFAULTS.to; }
    return o;
  }

  // ---- الكلام ----
  const many = (n, one, two, few, lots) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + lots);
  function human(seconds) {
    let s = Math.max(0, Math.round(Number(seconds) || 0)); if (!s) return 'من غير';
    const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
    return [h ? many(h, 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : '', m ? many(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة') : '', s ? many(s, 'ثانية', 'ثانيتين', 'ثواني', 'ثانية') : ''].filter(Boolean).join(' و');
  }
  const t12 = (t) => { const m = isTime(t) ? minOf(t) : 0; const h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (h < 12 ? ' ص' : ' م'); };
  function errors(v) {
    const x = isObj(v) ? v : {}; const e = {};
    Object.keys(LIMITS).forEach((k) => { const n = intOf(x[k]); const [lo, hi] = LIMITS[k]; const raw = String(x[k] == null ? '' : x[k]).trim();
      if (n == null || !/^\d+$/.test(raw)) e[k] = 'اكتب رقم'; else if (n < lo || n > hi) e[k] = 'من ' + lo + ' لـ ' + hi.toLocaleString('en-US'); });
    if (!e.gapMin && !e.gapMax && Number(x.gapMax) < Number(x.gapMin)) e.gapMax = 'لازم يبقى قد الحد الأدنى أو أكتر';
    if (!isTime(x.from)) e.from = 'اختار الميعاد'; if (!isTime(x.to)) e.to = 'اختار الميعاد';
    if (!e.from && !e.to && minOf(x.from) >= minOf(x.to)) e.to = 'لازم يبقى بعد أول ميعاد';
    return e;
  }
  function describe(v) {
    const s = clean(v); const out = [];
    if (!s.on) out.push('الحماية مقفولة: ' + FLOOR + ' ثانية بين كل رسالتين بس، من غير راحات ولا حد في الساعة أو اليوم');
    else {
      out.push(s.gapMin === s.gapMax ? s.gapMin + ' ثانية بين كل رسالتين' : 'من ' + s.gapMin + ' لـ ' + s.gapMax + ' ثانية عشوائي بين كل رسالتين');
      if (s.batchRest) out.push('راحة ' + human(s.batchRest) + ' بعد كل ' + s.batch + ' رسالة');
      const more = [s.rest50 > s.batchRest ? human(s.rest50) + ' بعد 50' : '', s.rest100 > Math.max(s.batchRest, s.rest50) ? human(s.rest100) + ' بعد 100' : ''].filter(Boolean);
      if (more.length) out.push('وراحة أطول: ' + more.join(' · '));
      out.push(s.perHour + ' رسالة في الساعة و' + s.perDay + ' في اليوم من الرقم بالكتير');
    }
    out.push('من ' + t12(s.from) + ' لـ ' + t12(s.to));
    return out;
  }

  // ---- الوقت بالقاهرة ----
  const FMT = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  function secOfDay(nowMs) { const p = {}; FMT.formatToParts(new Date(nowMs)).forEach((x) => { p[x.type] = Number(x.value); }); return p.hour * 3600 + p.minute * 60 + p.second; }
  // جوه المواعيد؟ وإلا فاضل قد إيه على أول ميعاد جاي
  function hours(nowMs, v) {
    const s = clean(v); const t = secOfDay(nowMs); const from = minOf(s.from) * 60; const to = minOf(s.to) * 60;
    if (t >= from && t < to) return { open: true, waitMs: 0 };
    return { open: false, waitMs: (t < from ? from - t : DAY_S - t + from) * 1000 };
  }
  // أول ميعاد بكرة
  const tomorrow = (nowMs, v) => (DAY_S - secOfDay(nowMs) + minOf(clean(v).from) * 60) * 1000;

  // ---- السرعة ----
  // فاصل عشوائي ثابت لنفس الرسالة: الجسر بيسأل كذا مرة قبل ما الفاصل يخلص، والرقم لازم مايتغيّرش بين سؤال والتاني
  function gapOf(seed, v) {
    const s = clean(v); if (!s.on) return FLOOR;
    let h = 2166136261; const t = String(seed == null ? '' : seed); for (let i = 0; i < t.length; i += 1) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15;
    return s.gapMin + ((h >>> 0) % (s.gapMax - s.gapMin + 1));
  }
  // الراحة بعد الرسالة رقم n في اليوم (0 = مفيش) — الأطول بيكسب
  function restOf(n, v) {
    const s = clean(v); if (!s.on || !(n > 0)) return 0;
    return Math.max(n % s.batch === 0 ? s.batchRest : 0, n % 50 === 0 ? s.rest50 : 0, n % 100 === 0 ? s.rest100 : 0);
  }
  function pace(facts, v, nowMs) {
    const s = clean(v); const f = isObj(facts) ? facts : {}; const no = (why, waitMs) => ({ ok: false, why, waitMs: Math.max(1000, Math.round(waitMs)) });
    const h = hours(nowMs, s); if (!h.open) return no('hours', h.waitMs);
    const day = count(f.day); const inHour = count(f.hour);
    if (s.on && day >= s.perDay) return no('day', tomorrow(nowMs, s));
    if (s.on && inHour >= s.perHour) { const first = msOf(f.hour_at); return no('hour', first == null ? 60e3 : first + HOUR - nowMs); }
    const flight = msOf(f.claimed_at); if (flight != null && nowMs - flight < FLIGHT_MS) return no('gap', flight + gapOf(f.last_id, s) * 1000 - nowMs);
    const last = msOf(f.last_at); const sent = msOf(f.sent_at);
    const gap = gapOf(f.last_id, s); const bad = f.last_bad === true ? s.errorWait : 0; const rest = restOf(day, s);
    const near = last == null ? 0 : last + Math.max(gap, bad) * 1000 - nowMs; const far = sent == null ? 0 : sent + rest * 1000 - nowMs;
    if (near <= 0 && far <= 0) return { ok: true };
    return far > near ? no('rest', far) : no(bad > gap ? 'error' : 'gap', near);
  }
  function stopWhy(run, v) {
    const s = clean(v); const r = isObj(run) ? run : {}; const tried = count(r.tried); const refused = count(r.refused); const stops = count(r.stops);
    if (count(r.streak) >= STREAK) return 'streak';
    if (count(r.misses) >= MISSES) return 'numbers';
    if (tried >= STOP_MIN && ((refused + stops) / tried) * 100 > s.stopPct) return stops > refused ? 'stops' : 'refused';
    return null;
  }
  // محاكاة بالمتوسطات: n رسالة من o.startMs (وإلا دلوقتي) بحد الحملة في اليوم o.cap واللي الرقم بعته النهارده o.sentToday
  // → { days: رسايل كل يوم, seconds: من أول رسالة لآخر واحدة }
  function estimate(n, v, o) {
    const s = clean(v); const x = isObj(o) ? o : {}; const total = Math.min(20000, Math.max(0, Math.round(Number(n) || 0))); if (!total) return { days: [], seconds: 0 };
    const cap = Math.max(1, Number(x.cap) > 0 ? Number(x.cap) : Infinity); const from = minOf(s.from) * 60; const to = minOf(s.to) * 60;
    const gap = (s.on ? (s.gapMin + s.gapMax) / 2 : FLOOR) + 5; // والإرسال نفسه
    let d = 0; let t = secOfDay(msOf(x.startMs) == null ? Date.now() : msOf(x.startMs)); let mine = 0; let all = count(x.sentToday); let hour = []; const days = [];
    let first = null; let last = 0; const next = () => { d += 1; t = from; mine = 0; all = 0; hour = []; };
    for (let i = 0; i < total; i += 1) {
      for (let g = 0; g < 6; g += 1) {
        if (t < from) t = from;
        if (t >= to || mine >= cap || (s.on && all >= s.perDay)) { next(); continue; }
        if (s.on) { hour = hour.filter((z) => z > t - 3600); if (hour.length >= s.perHour) { t = hour[0] + 3600; continue; } }
        break;
      }
      while (days.length <= d) days.push(0);
      days[d] += 1; mine += 1; all += 1; hour.push(t); last = d * DAY_S + t; if (first == null) first = last;
      t += Math.max(gap, restOf(all, s));
    }
    return { days: days.filter((z) => z > 0), seconds: last - first };
  }

  const api = { DEFAULTS, LIMITS, FLOOR, STOP_MIN, STREAK, MISSES, STOP_WHY, clean, errors, human, t12, describe, hours, tomorrow, gapOf, restOf, pace, stopWhy, estimate };
  root.IBCampSafety = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
