// The head of every page: what Google and a shared link read today, of the page itself and in its own language
// (brief-SF-v3 §3).
import { esc, href, jsonLd } from './escape.js';
import { assets } from './assets.js';

const SITE_NAME = 'Ibtekr club';
const ROBOTS = 'index, follow, max-snippet:-1, max-video-preview:-1, max-image-preview:large';
/**
 * The page's pair, and x-default = English; a page with no pair names none (a link to a page that does not open is not
 * an address).
 */
const alternates = (page) =>
  Object.entries(page.hreflang || {}).map(([lang, address]) =>
    `<link rel="alternate" hreflang="${esc(lang)}" href="${href(address)}">`
  ).join('');
/** Organization · WebSite · WebPage · BreadcrumbList — the shapes in the file's `ld`, without the two faults of the old site (the
 *  `{sku[1]}` legalName and the author's Person). */
/** The shop itself: who it is, the site, and the page being read — the three every page carries. */
function baseGraph(page, site, lang, url) {
  return [
    {
      '@type': 'Organization',
      name: SITE_NAME,
      url: site.site,
      sameAs: (site.social || []).map((one) => one.to),
      logo: { '@type': 'ImageObject', url: site.logo || site.icon },
    },
    {
      '@type': 'WebSite',
      name: SITE_NAME,
      url: site.site,
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${site.site}/?s={search_term_string}&post_type=product` },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'WebPage',
      '@id': url,
      url,
      name: page.title,
      inLanguage: lang,
      isPartOf: { '@type': 'WebSite', url: site.site },
    },
  ];
}

/** The crumbs the page shows, as the list Google reads. */
function crumbsLd(page, site) {
  if (!page.breadcrumb || !page.breadcrumb.length) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: page.breadcrumb.map((one, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: one.label,
      item: site.site + one.to,
    })),
  };
}

/** What the page tells Google: the shop, the page, its own share when it has one, and the crumbs it shows. */
export function structured(page, site, lang, url) {
  const graph = baseGraph(page, site, lang, url);
  if (page.ld) graph.push(page.ld);
  const crumbs = crumbsLd(page, site);
  if (crumbs) graph.push(crumbs);
  return { '@context': 'https://schema.org', '@graph': graph };
}

/** The name the shop is known by on this product: its brand, else the store, and never nothing. */
const brandOf = (product) =>
  (product.brand && product.brand.name) || (product.store && product.store.name) || SITE_NAME;

/** What the shop will take for a product: the range when it wrote one, and the one price when it did not. */
function offersOf(product, year) {
  if (product.price == null) return null;
  const availability = { in: 'https://schema.org/InStock', order: 'https://schema.org/BackOrder',
    out: 'https://schema.org/OutOfStock' };
  const common = { priceCurrency: 'EGP', availability: availability[product.stock] || availability.in,
    itemCondition: 'https://schema.org/NewCondition', priceValidUntil: `${year}-12-31`,
    seller: { '@type': 'Organization', name: SITE_NAME } };
  if (product.to != null && product.to !== product.price) {
    return { '@type': 'AggregateOffer', lowPrice: product.price, highPrice: product.to,
      offerCount: (product.variations || []).length, ...common };
  }
  return { '@type': 'Offer', price: product.price, ...common };
}

/** How the product was rated, from the first review up, and nothing at all before that. */
function ratingOf(product) {
  const reviews = product.reviews || {};
  if (Number(reviews.count) < 1) return null;
  return { '@type': 'AggregateRating', ratingValue: reviews.average, reviewCount: reviews.count };
}

/** The product's own share of the graph: what the page says, the shop's brand, and the price the shop will take. */
export function productLd(product, site) {
  const images = (product.images || []).map((one) => one && one.src).filter(Boolean);
  const category = (product.up || []).map((one) => one.label).join(' > ');
  const out = {
    '@type': 'Product',
    name: product.name,
    description: product.description || '',
    sku: product.sku || '',
    brand: { '@type': 'Brand', name: brandOf(product) },
    url: (site.site || '') + product.path,
  };
  const offers = offersOf(product, new Date().getUTCFullYear() + 1);
  const rating = ratingOf(product);
  return { ...out, ...(category ? { category } : {}), ...(images.length ? { image: images } : {}),
    ...(offers ? { offers } : {}), ...(rating ? { aggregateRating: rating } : {}) };
}

/** What a search engine and a sharing card are told about an article: the kind, its two days, and its card. */
function articleMeta(page) {
  if (!page || !page.article) return '';
  const day = page.published ? `<meta property="article:published_time" content="${esc(page.published)}">` : '';
  const edited = page.modified ? `<meta property="article:modified_time" content="${esc(page.modified)}">` : '';
  return `<meta property="og:type" content="article">
<meta name="twitter:card" content="${page.image ? 'summary_large_image' : 'summary'}">
${day}${edited}`;
}

/**
 * وسم سكريبت المنصات (SF-028): بيظهر بس لما يكون فيه أرقام في المستند والصفحة مسموحة.
 * الأرقام بتتقرا من `data-track` — مفيش سكريبت مكتوب في الصفحة (`script-src 'self'`).
 */
function pixelTag(page, site) {
  const ids = (page && page.track) || (site && site.track) || null;
  if (!ids || !Object.keys(ids).length) return '';
  const files = assets.pixels(page.kind, page.fresh);
  if (!files.length) return '';
  return files.map((u) => `<script type="module" src="${href(u)}" data-track='${esc(JSON.stringify(ids))}'></script>`).join('\n');
}

export function headBits({ page, site, lang, url, index = true, css = [], js = [], preload = [] }) {
  const title = page.title || '', description = page.description || '';
  const icon = site.icon || '';
  return `
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ''}
<meta name="robots" content="${esc(index ? ROBOTS : 'noindex, follow')}">
${index ? `<link rel="canonical" href="${href(url)}">` : ''}
${index ? alternates(page) : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_AR' : 'en_US'}">
<meta property="og:site_name" content="${SITE_NAME}">
${page.image ? `<meta property="og:image" content="${esc(page.image)}">` : ''}
${articleMeta(page)}
${site.verify ? `<meta name="google-site-verification" content="${esc(site.verify)}">` : ''}
${icon ? `<link rel="icon" href="${href(icon)}">` : ''}
<meta name="theme-color" content="${esc(site.theme || '#fff3e6')}">
${css.map((u) => `<link rel="stylesheet" href="${href(u)}">`).join('\n')}
${preload.map((u) => `<link rel="modulepreload" href="${href(u)}">`).join('\n')}
${js.map((u) => `<script type="module" src="${href(u)}"></script>`).join('\n')}
${pixelTag(page, site)}
<script type="application/ld+json">${jsonLd(structured(page, site, lang, url))}</script>`;
}
