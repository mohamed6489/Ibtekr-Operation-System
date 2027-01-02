// What a page tells a search engine, read out of the HTML that is sent: its head, its facts in schema.org's words, and
// the addresses of a map.
import { elementsOf, openTagsOf } from '../storefront/read-html.mjs';

const CODES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&#39;': "'" };
const decoded = (text) => text.replace(/&(amp|lt|gt|quot|apos|#39);/g, (code) => CODES[code]);

/** The head of a page: its names, its language, whether it may be found, where it lives, and its twins by language. */
export function headOf(html) {
  const metas = openTagsOf(html, 'meta');
  const links = openTagsOf(html, 'link');
  const meta = (wanted) => metas.filter(({ name }) => name === wanted).map(({ content }) => content);
  const twins = links.filter(({ rel, hreflang }) => rel === 'alternate' && hreflang);
  const [page = {}] = openTagsOf(html, 'html');
  return {
    lang: page.lang,
    dir: page.dir,
    titles: elementsOf(html, 'title').map(({ text }) => text),
    descriptions: meta('description'),
    robots: meta('robots').join(', '),
    canonical: links.filter(({ rel }) => rel === 'canonical').map(({ href }) => href),
    twins: Object.fromEntries(twins.map(({ hreflang, href }) => [hreflang, href])),
    h1: elementsOf(html, 'h1').map(({ text }) => text),
  };
}

/** The facts of a page by their kind: { Product: {…}, BreadcrumbList: {…} }. A fact that is not JSON throws. */
export function factsOf(html) {
  const scripts = elementsOf(html, 'script').filter(({ a }) => a.type === 'application/ld+json');
  const all = scripts.flatMap(({ raw }) => {
    const read = JSON.parse(raw);
    return read['@graph'] ?? [read];
  });
  return Object.fromEntries(all.map((fact) => [fact['@type'], fact]));
}

/** The addresses a map lists, of pages or of other maps. */
export const mapOf = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, address]) => decoded(address.trim()));
