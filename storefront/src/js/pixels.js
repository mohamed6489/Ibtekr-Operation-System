// pixels.js — سكريبتات المنصات (brief-SF-028 §3). **مش `track.js`**: الاسم ده محجوز لصفحة «تتبع أوردر» (SF-036).
// القواعد اللي بتحمي: بتتحمّل بعد أول لمسة أو 4 ثواني · الأحداث بتستنى في قايمة · خانة فاضية = ولا طلب ولا دومين ·
// كل منصة بتتنادى من كودها هنا (مفيش سكريبت مكتوب جوه الصفحة، `script-src 'self'`).

/** الأحداث اللي بنبعتها من المتصفح. */
export const EVENTS = ['PageView', 'ViewContent', 'Search', 'AddToCart', 'InitiateCheckout', 'Purchase'];

/** 4 ثواني: أقصى انتظار قبل تحميل السكريبتات لو مفيش لمسة. */
export const WAIT = 4000;

/**
 * الأرقام الشغّالة من مستند `tracking` — الخانة الفاضية مالهاش منصة.
 * @param {object} doc المستند `{both:{meta,tiktok,ga4,ads,ads_label,clarity,verify}}`.
 * @returns {object} الأرقام اللي فيها قيمة بس.
 */
export function live(doc) {
  const both = (doc && doc.both) || {};
  const out = {};
  for (const k of ['meta', 'tiktok', 'ga4', 'ads', 'clarity']) if (both[k]) out[k] = String(both[k]);
  return out;
}

/**
 * عناوين سكريبتات المنصات — بالمسار مش بالدومين (brief §3).
 * @param {object} ids من `live`.
 * @returns {string[]} العناوين.
 */
export function scripts(ids) {
  const out = [];
  if (ids.meta) out.push('https://connect.facebook.net/en_US/fbevents.js');
  if (ids.ga4) out.push('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ids.ga4));
  if (ids.tiktok) out.push('https://analytics.tiktok.com/i18n/pixel/events.js');
  if (ids.clarity) out.push('https://www.clarity.ms/tag/' + encodeURIComponent(ids.clarity));
  return out;
}

/**
 * الصفحة اللي السكريبت بيتحمّل عليها؟ الشكر بـ`fresh` بس، والممنوعة ستة.
 * @param {object} o `{ page, fresh }` — اسم الصفحة، وهل الشكر أول مرة.
 * @returns {boolean}
 */
export function allowed(o) {
  const page = String((o && o.page) || '');
  const banned = ['checkout', 'login', 'account', 'track', 'forms', 'preview'];
  if (banned.includes(page)) return false;
  if (page === 'thanks') return Boolean(o && o.fresh);
  return true;
}

/**
 * قايمة الانتظار: حدث قبل ما السكريبت يتحمّل بيتحفظ هنا وبعدين بيتبعت مرة واحدة.
 * @returns {{push: Function, take: Function, size: Function}}
 */
export function queue() {
  const items = [];
  return {
    push(e) {
      if (e && EVENTS.includes(e.name)) items.push(e);
    },
    take() {
      return items.splice(0, items.length);
    },
    size() {
      return items.length;
    },
  };
}

/**
 * حدث الشراء من المتصفح: `event_id` واحد مع السيرفر، ومرة واحدة بس.
 * @param {object} o `{ order, fresh }`.
 * @returns {object|null} الحدث، أو null لو مش أول مرة.
 */
export function purchase(o) {
  const order = (o && o.order) || {};
  if (!o || !o.fresh) return null; // الشكر اتفتح تاني = مفيش حدث تاني
  const number = String(order.number || '');
  if (!number) return null;
  return { name: 'Purchase', event_id: 'order-' + number, value: Number(order.total || 0), currency: 'EGP' };
}

/**
 * الحدث زي ما كل منصة بتستقبله. **كل منصة بتتنادى من هنا**، واللي مش محمّل بيتساب.
 * @param {object} win النافذة (فيها `fbq` · `ttq` · `gtag` لو السكريبتات حمّلت).
 * @param {object} e الحدث `{name, event_id, value, currency}`.
 * @returns {object} اللي اتبعت فعلًا: أسماء المنصات.
 */
export function send(win, e) {
  const sent = [];
  const params = { value: e.value, currency: e.currency };
  if (typeof win.fbq === 'function') {
    win.fbq('track', e.name, params, { eventID: e.event_id });
    sent.push('meta');
  }
  if (win.ttq && typeof win.ttq.track === 'function') {
    win.ttq.track(e.name, params, { event_id: e.event_id });
    sent.push('tiktok');
  }
  if (typeof win.gtag === 'function') {
    win.gtag('event', e.name, { ...params, transaction_id: e.event_id });
    sent.push('ga4');
  }
  return { sent };
}

/**
 * البداية: الوسم بيقرا أرقامه من نفسه، السكريبتات بتحمّل بعد أول لمسة أو 4 ثواني، والقايمة بتصبّ مرة واحدة.
 * كل حاجة بتتاخد من برّه (`deps`) عشان الحارس يقدر يشوف الطلب اللي بيتعمل، مش اللي بيترجع.
 * @param {object} deps `{ doc, win, wait }` — الاختياري: للاختبار.
 * @returns {object|null} الحالة (أو null لو مفيش وسم أو مفيش متصفح).
 */
export function start(deps = {}) {
  const doc = deps.doc || (typeof document === 'undefined' ? null : document);
  const win = deps.win || (typeof window === 'undefined' ? null : window);
  if (!doc || !win) return null;
  const tag = deps.tag || doc.querySelector('script[data-track]');
  if (!tag) return null;
  let ids = {};
  try {
    ids = JSON.parse(tag.getAttribute('data-track') || '{}');
  } catch {
    ids = {};
  }
  const urls = scripts(live({ both: ids }));
  const q = queue();
  const sent = [];
  const state = { ids, urls, started: false, loaded: false, queue: q, sent, wait: deps.wait || WAIT };

  const drain = () => {
    state.loaded = true;
    for (const e of q.take()) sent.push(...send(win, e).sent);
  };
  // التحميل مرة واحدة: سكريبت لكل منصة، وبعدهم القايمة بتصبّ
  state.load = () => {
    if (state.started) return urls;
    state.started = true;
    let left = urls.length;
    for (const u of urls) {
      const s = doc.createElement('script');
      s.async = true;
      s.src = u;
      s.addEventListener('load', () => {
        left -= 1;
        if (left <= 0) drain();
      });
      s.addEventListener('error', () => {
        left -= 1;
        if (left <= 0) drain();
      });
      (doc.head || doc.documentElement).appendChild(s);
    }
    if (!urls.length) drain();
    return urls;
  };
  // أول لمسة أو 4 ثواني، أيّهما أسبق
  const go = () => {
    state.load();
  };
  const touches = ['pointerdown', 'keydown', 'touchstart'];
  touches.forEach((t) => win.addEventListener(t, go, { capture: true, once: true, passive: true }));
  win.setTimeout(go, state.wait);

  // الشراء: صفحة الشكر بتبعت الحدث مرة واحدة، والوسم مش موجود على التانية أصلًا
  win.addEventListener('sf:purchase', (ev) => {
    const e = purchase({ order: (ev && ev.detail) || {}, fresh: true });
    if (!e) return;
    q.push(e); // مسار واحد للإرسال: القايمة، وبعدها `drain` — مش مسارين
    if (state.loaded) drain();
  });
  return state;
}

// في المتصفح بس: الموديول بيشتغل لما الصفحة تحمّله
if (typeof document !== 'undefined' && typeof window !== 'undefined') start();
