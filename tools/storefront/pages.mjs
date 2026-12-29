// The screens the new site is held against (package storefront-0, outputs 2 and 3 —
// docs/superpowers/plans/2026-12-28-storefront-0.md). One list for the pictures and the numbers, so a picture, a
// number and later the new screen are always of the same page.
export const SITE = 'https://ibtekr.club';
export const LANGS = ['ar', 'en'];
export const WIDTHS = [390, 820, 1440]; // phone · tablet · desktop, the three widths of every storefront check
export const HEIGHTS = { 390: 844, 820: 1180, 1440: 900 };

// `needs`: what must exist before the screen can be opened — nothing (a plain GET), a guest cart with one product, or
// an order that was just placed. Only the first kind is opened without the owner's approval: the other two write to
// WooCommerce (guest.mjs, on a copy of the site only).
export const SCREENS = [
  { key: 'home', name: 'الهوم', ar: '/ar/', en: '/', needs: null },
  {
    key: 'category',
    name: 'القسم',
    ar: '/ar/product-category/furniture-ar/',
    en: '/product-category/furniture/',
    needs: null,
  },
  {
    key: 'product',
    name: 'المنتج',
    needs: null, // variable, 4 variations, 9 pictures
    ar:
      '/ar/product/%d9%86%d8%ac%d9%81%d8%a9-%d9%85%d8%b9%d9%84%d9%82%d8%a9-%d9%81%d8%a7%d9%8a%d8%a8%d8%b1-%d8%ac%d9%84%d8%a7%d8%b3-a108/',
    en: '/product/fiberglass-pendant-light-a108/',
  },
  { key: 'cart', name: 'السلة', ar: '/ar/cart/', en: '/cart/', needs: 'cart' },
  { key: 'checkout', name: 'الدفع', ar: '/ar/checkout/', en: '/checkout/', needs: 'cart' },
  {
    key: 'thanks',
    name: 'شاشة الشكر',
    ar: '/ar/checkout/order-received/',
    en: '/checkout/order-received/',
    needs: 'order',
  },
  // beside the six the package asks for
  { key: 'cart-empty', name: 'السلة وهي فاضية', ar: '/ar/cart/', en: '/cart/', needs: null },
];

/**
 * Hosts whose requests are never sent while we look at the site: a check must not count as a visitor, an ad click or a
 * sale.
 */
export const TRACKERS = [
  'google-analytics.com',
  'analytics.google.com',
  'googletagmanager.com',
  'googleadservices.com',
  'doubleclick.net',
  'connect.facebook.net',
  'facebook.com/tr',
  'analytics.tiktok.com',
  'clarity.ms',
  'static.cloudflareinsights.com',
  'snap.licdn.com',
  'ct.pinterest.com',
  'bat.bing.com',
  'googlesyndication.com',
  'google.com/pagead',
  'google.com/ccm',
  'stats.wp.com',
  'pixel.wp.com',
];
export const isTracker = (url) => TRACKERS.some((t) => String(url).includes(t));

/**
 * An error as it may be printed: its first line, no query on an address, and the test order's number and key as zeros
 * (they open the order).
 */
export function plainError(text, order) {
  let t = String(text).split('\n')[0].replace(/(https?:\/\/[^\s?"]*)\?[^\s"]*/g, '$1');
  for (const v of [order?.key, order?.id]) if (v) t = t.replaceAll(String(v), '0'.repeat(String(v).length));
  return t;
}

/** The screens × languages × widths, in reading order; `file` is the picture's name. */
export function matrix(screens = SCREENS) {
  return screens.flatMap((s) =>
    LANGS.flatMap((lang) =>
      WIDTHS.map((width) => ({
        screen: s.key,
        name: s.name,
        lang,
        width,
        height: HEIGHTS[width],
        needs: s.needs,
        url: SITE + s[lang],
        file: `${s.key}-${lang}-${width}.webp`,
      }))
    )
  );
}

/**
 * The pictures on one page (the folder's README): a row a screen, a column a language and width; pressing one opens the
 * whole page.
 */
export function gridOf(shots, { base, day, missing }) {
  const show = { 390: 120, 820: 170, 1440: 260 },
    at = new Map(shots.map((s) => [`${s.screen}-${s.lang}-${s.width}`, s]));
  const head = LANGS.flatMap((l) => WIDTHS.map((w) => `${l === 'ar' ? 'عربي' : 'إنجليزي'} ${w}`));
  const cell = (s, l, w) => {
    const r = at.get(`${s.key}-${l}-${w}`);
    return r
      ? `<a href="${r.files[1].file}"><img src="${r.files[0].file}" width="${show[w]}" alt="${s.name} — ${l} ${w}"></a>`
      : '—';
  };
  // taken on the copy, not on the site itself
  const copied = (s) => shots.some((r) => r.screen === s.key && !r.url.startsWith(base + '/'));
  const rows = SCREENS.map((s) =>
    `| **${s.name}**${copied(s) ? '<br>(نسخة التجربة)' : ''} | ${
      LANGS.flatMap((l) => WIDTHS.map((w) => cell(s, l, w))).join(' | ')
    } |`
  );
  return `# شكل ${
    base.replace(/^https?:\/\//, '')
  } — ${day}\n\nالصورة = اللي بيفتح الأول، والضغطة عليها = الصفحة كلها. الموقع الجديد بيتصوّر بنفس الأمر (\`node tools/storefront/shots.mjs --base …\`) وبنفس الأسامي، فكل صورة بتتقارن باللي اسمها زيها. \`shots.json\` فيه البصمات والناقص.\n\n| الشاشة | ${
    head.join(' | ')
  } |\n|${' --- |'.repeat(head.length + 1)}\n${rows.join('\n')}\n${
    missing ? `\n**ناقص ${missing} شاشة** — محتاجين سلة فيها منتج أو أوردر، والاتنين كتابة على ووكومرس بموافقة.\n` : ''
  }${
    SCREENS.some(copied)
      ? '\nالشاشات اللي عليها «نسخة التجربة» اتصوّرت هناك بسلة زائر واحدة وأوردر تجربة واحد باسم وهمي (اتلغى بعدها): طريقة الدفع اللي باينة «عند الاستلام» بس، وعلى الحي بتبان معاها طرق Paymob. شريط «نسخة تجريبية» مخفي، ورقم الأوردر متغطي بأصفار.\n'
      : ''
  }`;
}
