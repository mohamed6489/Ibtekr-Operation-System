// The screens the new site is held against (package storefront-0, outputs 2 and 3 —
// docs/superpowers/plans/2026-12-28-storefront-0.md). One list for the pictures and the numbers, so a picture, a number and
// later the new screen are always of the same page.
export const SITE = 'https://ibtekr.club';
export const LANGS = ['ar', 'en'];
export const WIDTHS = [390, 820, 1440]; // phone · tablet · desktop, the three widths of every storefront check
export const HEIGHTS = { 390: 844, 820: 1180, 1440: 900 };

// `needs`: what must exist before the screen can be opened — nothing (a plain GET), a guest cart with one product, or an
// order that was just placed. Only the first kind is opened without the owner's approval: the other two write to WooCommerce.
export const SCREENS = [
  { key: 'home', name: 'الهوم', ar: '/ar/', en: '/', needs: null },
  { key: 'category', name: 'القسم', ar: '/ar/product-category/furniture-ar/', en: '/product-category/furniture/', needs: null },
  {
    key: 'product', name: 'المنتج', needs: null, // variable, 4 variations, 9 pictures
    ar: '/ar/product/%d9%86%d8%ac%d9%81%d8%a9-%d9%85%d8%b9%d9%84%d9%82%d8%a9-%d9%81%d8%a7%d9%8a%d8%a8%d8%b1-%d8%ac%d9%84%d8%a7%d8%b3-a108/',
    en: '/product/fiberglass-pendant-light-a108/',
  },
  { key: 'cart', name: 'السلة', ar: '/ar/cart/', en: '/cart/', needs: 'cart' },
  { key: 'checkout', name: 'الدفع', ar: '/ar/checkout/', en: '/checkout/', needs: 'cart' },
  { key: 'thanks', name: 'شاشة الشكر', ar: '/ar/checkout/order-received/', en: '/checkout/order-received/', needs: 'order' },
];

/** Hosts whose requests are never sent while we look at the site: a check must not count as a visitor, an ad click or a sale. */
export const TRACKERS = ['google-analytics.com', 'analytics.google.com', 'googletagmanager.com', 'googleadservices.com', 'doubleclick.net',
  'connect.facebook.net', 'facebook.com/tr', 'analytics.tiktok.com', 'clarity.ms', 'static.cloudflareinsights.com', 'snap.licdn.com', 'ct.pinterest.com', 'bat.bing.com'];
export const isTracker = (url) => TRACKERS.some((t) => String(url).includes(t));

/** The screens × languages × widths, in reading order; `file` is the picture's name. */
export function matrix(screens = SCREENS) {
  return screens.flatMap((s) => LANGS.flatMap((lang) => WIDTHS.map((width) => ({
    screen: s.key, name: s.name, lang, width, height: HEIGHTS[width], needs: s.needs, url: SITE + s[lang], file: `${s.key}-${lang}-${width}.webp`,
  }))));
}
