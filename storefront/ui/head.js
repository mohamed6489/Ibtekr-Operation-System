// The head of every page: what Google and a shared link read today, of the page itself and in its own language
// (brief-SF-v3 §3).
import { esc, jsonLd } from './escape.js';
import { assets } from './assets.js';

const SITE_NAME = 'Ibtekr club';
const ROBOTS = 'index, follow, max-snippet:-1, max-video-preview:-1, max-image-preview:large';
/**
 * The page's pair, and x-default = English; a page with no pair names none (a link to a page that does not open is not
 * an address).
 */
const alternates = (page) =>
  Object.entries(page.hreflang || {}).map(([lang, href]) =>
    `<link rel="alternate" hreflang="${esc(lang)}" href="${esc(href)}">`
  ).join('');
/** Organization · WebSite · WebPage · BreadcrumbList — the shapes in the file's `ld`, without the two faults of the old site (the
 *  `{sku[1]}` legalName and the author's Person). */
export function structured(page, site, lang, url) {
  const graph = [];
  graph.push({
    '@type': 'Organization',
    name: SITE_NAME,
    url: site.site,
    sameAs: (site.social || []).map((s) => s.to),
    logo: { '@type': 'ImageObject', url: site.logo || site.icon },
  });
  graph.push({
    '@type': 'WebSite',
    name: SITE_NAME,
    url: site.site,
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${site.site}/?s={search_term_string}&post_type=product` },
      'query-input': 'required name=search_term_string',
    },
  });
  graph.push({
    '@type': 'WebPage',
    '@id': url,
    url,
    name: page.title,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', url: site.site },
  });
  if (page.breadcrumb && page.breadcrumb.length) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: page.breadcrumb.map((x, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: x.label,
        item: site.site + x.to,
      })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}
export function headBits({ page, site, lang, url, index = true, css = [], js = [] }) {
  const title = page.title || '', description = page.description || '';
  const icon = site.icon || '';
  return `
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
${description ? `<meta name="description" content="${esc(description)}">` : ''}
<meta name="robots" content="${esc(index ? ROBOTS : 'noindex, follow')}">
${index ? `<link rel="canonical" href="${esc(url)}">` : ''}
${index ? alternates(page) : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_AR' : 'en_US'}">
<meta property="og:site_name" content="${SITE_NAME}">
${page.image ? `<meta property="og:image" content="${esc(page.image)}">` : ''}
${site.verify ? `<meta name="google-site-verification" content="${esc(site.verify)}">` : ''}
${icon ? `<link rel="icon" href="${esc(icon)}">` : ''}
<meta name="theme-color" content="${esc(site.theme || '#fff3e6')}">
${css.map((u) => `<link rel="stylesheet" href="${esc(u)}">`).join('\n')}
${js.map((u) => `<script src="${esc(u)}" defer></script>`).join('\n')}
<script type="application/ld+json">${jsonLd(structured(page, site, lang, url))}</script>`;
}
