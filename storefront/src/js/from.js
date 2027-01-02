// from.js — مصدر الزيارة (brief-SF-028 §2 · العقد §7 `sf:from`).
// آخِر زيارة من إعلان بتكسب وبتفضل 30 يوم، والزيارة العادية مابتمسحهاش.
// بيقرا `location.search` **قبل** أي حاجة تشيله، وبيتكتب في `sf:from` (والدفع بيقراه ويبعت `source`).

/** مفاتيح الإعلانات اللي بنعرفها — والقيمة بتتحفظ زي ما هي. */
export const AD_KEYS = ['fbclid', 'gclid', 'gbraid', 'wbraid', 'ttclid', 'msclkid'];

/** 30 يوم بالميلي ثانية. */
export const KEEP = 30 * 24 * 60 * 60 * 1000;

/**
 * يقرا الزيارة من نص الاستعلام.
 * @param {string} search زي `location.search` (بعلامة `?` أو من غيرها).
 * @returns {{ad: boolean, platform: string, click: object, utm: object}}
 */
export function read(search) {
  const q = new URLSearchParams(String(search == null ? '' : search).replace(/^\?/, ''));
  const click = {};
  for (const k of AD_KEYS) if (q.get(k)) click[k] = q.get(k);
  const utm = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
    if (q.get(k)) utm[k] = q.get(k);
  }
  const platform = click.fbclid
    ? 'meta'
    : click.gclid || click.gbraid || click.wbraid
    ? 'google'
    : click.ttclid
    ? 'tiktok'
    : click.msclkid
    ? 'microsoft'
    : '';
  return { ad: Object.keys(click).length > 0, platform, click, utm };
}

/**
 * القرار: الجديد بيحل محل القديم لو كان إعلان؛ والزيارة العادية مابتلمسش إعلان قديم.
 * @param {object|null} old اللي محفوظ.
 * @param {object} next اللي اتقرا دلوقتي.
 * @param {number} now الوقت (للاختبار).
 * @returns {object|null} اللي يتخزن، أو null لو مفيش حاجة تتغير.
 */
export function merge(old, next, now = Date.now()) {
  const live = old && old.at && now - old.at < KEEP ? old : null;
  if (next && next.ad) return { ...next, at: now };
  if (live) return null; // زيارة عادية: الإعلان القديم بيفضل
  if (next && (next.utm && Object.keys(next.utm).length)) return { ...next, at: now };
  return null;
}

/**
 * يقرا الزيارة ويكتبها في التخزين (نفس دالة القرار).
 * @param {object} o `{ search, store, now }` — `store` حاجة بـ`getItem/setItem` (أو null في الاختبار).
 * @returns {object|null} اللي بقى محفوظ.
 */
export function remember(o) {
  const store = o && o.store;
  if (!store) return null;
  let old = null;
  try {
    old = JSON.parse(store.getItem('sf:from') || 'null');
  } catch (e) {
    old = null;
  }
  const next = merge(old, read(o.search), (o && o.now) || Date.now());
  if (next) {
    try {
      store.setItem('sf:from', JSON.stringify(next));
    } catch (e) { /* نافذة خاصة */ }
  }
  return next || (old && old.at ? old : null);
}
