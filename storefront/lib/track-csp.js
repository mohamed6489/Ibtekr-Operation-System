// track-csp.js — الـ CSP بتاع التتبّع (brief-SF-028 §3). **قايمة مكتوبة**: كل منصة بمسارها، مش بدومين مفتوح.
// **VERIFY:** عناوين `connect-src`/`img-src`/`frame-src` لكل منصة من دليل الـCSP الرسمي بتاعها — الأسامي بتتغيّر.

/** المسارات اللي مسموح تتفتح لما المنصة شغّالة. خانة فاضية = مفيش سطر خالص. */
export const TRACK = {
  meta: {
    script: ['https://connect.facebook.net/en_US/fbevents.js', 'https://connect.facebook.net/signals/'],
    connect: ['https://www.facebook.com/tr/', 'https://connect.facebook.net/'],
    img: ['https://www.facebook.com/tr/'],
    frame: ['https://www.facebook.com/'],
  },
  ga4: {
    script: ['https://www.googletagmanager.com/gtag/js'],
    connect: ['https://www.google-analytics.com/', 'https://region1.google-analytics.com/'],
    img: ['https://www.google-analytics.com/'],
    frame: [],
  },
  tiktok: {
    script: ['https://analytics.tiktok.com/i18n/pixel/'],
    connect: ['https://analytics.tiktok.com/'],
    img: ['https://analytics.tiktok.com/'],
    frame: [],
  },
  clarity: {
    script: ['https://www.clarity.ms/tag/'],
    connect: ['https://www.clarity.ms/', 'https://c.clarity.ms/', 'https://scripts.clarity.ms/'],
    img: ['https://c.clarity.ms/'],
    frame: ['https://www.clarity.ms/'],
  },
};

/** تحويلات إعلانات جوجل: بتتضاف لما `ads` مكتوب (من نفس دليل جوجل). */
export const ADS_EXTRA = [
  'https://googleads.g.doubleclick.net/',
  'https://www.googleadservices.com/',
  'https://googleads.g.doubleclick.net/pagead/viewthroughconversion/',
];

/**
 * الزيادات اللي بتتحط على السياسة لصفحة فيها تتبّع.
 * @param {object} ids الأرقام الشغّالة من مستند `tracking`.
 * @returns {string[]} التوجيهات (بدون `default-src`)، أو [] لو مفيش حاجة شغّالة.
 */
export function trackCsp(ids) {
  const on = Object.keys(TRACK).filter((k) => ids && ids[k]);
  if (!on.length) return [];
  const script = new Set();
  const connect = new Set();
  const img = new Set();
  const frame = new Set();
  for (const k of on) {
    TRACK[k].script.forEach((u) => script.add(u));
    TRACK[k].connect.forEach((u) => connect.add(u));
    TRACK[k].img.forEach((u) => img.add(u));
    TRACK[k].frame.forEach((u) => frame.add(u));
  }
  if (ids && ids.ads) {
    ADS_EXTRA.forEach((u) => {
      connect.add(u);
      img.add(u);
    });
  }
  const out = [];
  if (script.size) out.push("script-src 'self' " + [...script].join(' '));
  if (connect.size) out.push("connect-src 'self' " + [...connect].join(' '));
  if (img.size) out.push("img-src 'self' " + [...img].join(' '));
  if (frame.size) out.push("frame-src 'self' " + [...frame].join(' '));
  return out;
}
