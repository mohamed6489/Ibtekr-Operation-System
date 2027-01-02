// maps.js — الـsitemap وrobots.txt (brief-SF-029 §2). الملف نفسه بيتولّد من `sf_map` في الداتابيز،
// والكاش زي العقد §8 بالحرف: المتصفح 5 دقايق، والحافة ساعة، والقديم لو الداتا وقعت يوم.

/** هيدرز الـsitemap وrobots — نفس صف العقد §8. */
export const MAP_HEADERS = {
  'content-type': 'application/xml; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'cloudflare-cdn-cache-control': 'public, max-age=3600, stale-if-error=86400',
};

/** الهروب اللي XML بيطلبه — `&` الأول، وإلا كل هروب بعده بيتهرّب تاني. */
export const xmlEsc = (v) =>
  String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** اللينك الكامل من مسار نسبي، والموقع من غير شرطة في آخره. */
const abs = (site, path) => `${String(site || '').replace(/\/+$/, '')}${path}`;

/**
 * ملف واحد من صفوف `sf_map`: `[{path, at, twin}]`.
 * `xhtml:link` بيظهر بس لما يكون فيه نظير — والنظير نفسه متبادل من الداتابيز (guard 29.2).
 * @param rows صفوف `sf_map`.
 * @param site عنوان الموقع.
 * @returns XML.
 */
export function urlSet(rows, site) {
  const list = (Array.isArray(rows) ? rows : []).map((one) => {
    const loc = abs(site, one && one.path);
    const lastmod = one && one.at ? new Date(one.at) : null;
    const stamp = lastmod && !Number.isNaN(lastmod.getTime())
      ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>`
      : '';
    const twin = one && one.twin
      ? `<xhtml:link rel="alternate" hreflang="${one.path.startsWith('/ar/') ? 'en' : 'ar'}" href="${
        xmlEsc(abs(site, one.twin))
      }"/>`
      : '';
    return `<url><loc>${xmlEsc(loc)}</loc>${stamp}${twin}</url>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${list}</urlset>`;
}

/**
 * فهرس الـsitemaps: ملف لكل نوع زي أسامي Rank Math.
 * @param files `[{name, count}]`.
 * @param site عنوان الموقع.
 */
export function sitemapIndex(files, site) {
  const list = (Array.isArray(files) ? files : [])
    .filter((one) => one && Number(one.count) > 0)
    .map((one) => `<sitemap><loc>${xmlEsc(abs(site, '/' + one.name + '.xml'))}</loc></sitemap>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${list}</sitemapindex>`;
}

/** الصفحات اللي robots بيقفلها دايمًا — نفس تعريف `shop_map_banned` في الداتابيز. */
export const ROBOTS_CLOSED = ['/cart/', '/checkout/', '/my-account/', '/account/', '/search/', '/wishlist/'];

/**
 * robots.txt. في التجربة بيقفل كل حاجة ومفيش sitemap خالص (brief §2 · 29.9).
 * @param o `{ site, trial }`.
 */
export function robotsTxt(o) {
  const site = String((o && o.site) || '').replace(/\/+$/, '');
  if (o && o.trial) return 'User-agent: *\nDisallow: /\n';
  const lines = [
    'User-agent: *',
    ...ROBOTS_CLOSED.map((p) => `Disallow: ${p}`),
    'Disallow: /*?filter_',
    'Disallow: /api/',
    'Disallow: /*?preview=',
    'Allow: /',
  ];
  return `${lines.join('\n')}\n\nSitemap: ${site}/sitemap_index.xml\n`;
}

/**
 * الرد كامل: هيدرز العقد §8 + الجسم.
 * @param body النص.
 * @param type `xml` أو `text`.
 */
export function mapAnswer(body, type = 'xml') {
  return new Response(body, {
    status: 200,
    headers: {
      ...MAP_HEADERS,
      'content-type': type === 'text' ? 'text/plain; charset=utf-8' : MAP_HEADERS['content-type'],
    },
  });
}
