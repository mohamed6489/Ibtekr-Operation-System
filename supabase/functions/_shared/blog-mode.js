// The blog's mode (SF-023 §4): is this shop a `system` site — its pages are ours, no WordPress behind them — or a `woo`
// one? The brief never names the selector, so the package introduces one setting and keeps its absence meaning what every
// site does today: `site_mode` in the site's settings row, and **absent = `woo`**. So nothing changes on the day this
// ships, and only a site that has been switched over takes the system branch.
//
// The branch is the point: on `system` there is no WordPress to link, so the article becomes a page document in our own
// database (`shop_page_put`), and the push/link checks never run. On `woo` — and on an absent value — the function behaves
// exactly as it did before this package.

/** The mode a settings row names: `system` only when it says so, `woo` for anything else (including nothing at all). */
export const modeOf = (row) => {
  const data = row && typeof row === 'object' ? (row.data && typeof row.data === 'object' ? row.data : row) : {};
  return String(data.site_mode || '').trim().toLowerCase() === 'system' ? 'system' : 'woo';
};

/** Whether this mode publishes into our own pages. */
export const isSystem = (mode) => mode === 'system';

/** The address of one article in one language: `/blog/<slug>/` and `/ar/blog/<slug>/`. */
export const pathOf = (lang, slug) =>
  (lang === 'ar' ? '/ar/blog/' : '/blog/') + String(slug || '').replace(/^\/+|\/+$/g, '') + '/';

/** The title a piece's own language carries, and its words. */
const sideOf = (
  piece,
  lang,
) => (piece && piece.langs && typeof piece.langs === 'object' && piece.langs[lang] &&
    typeof piece.langs[lang] === 'object'
  ? piece.langs[lang]
  : {});

/**
 * One article as a page document (`shop_docs` kind `page`): the address from the English slug, a title in each language,
 * and one `prose` block per language carrying the piece's own words. A language the piece has nothing for is left out —
 * the page then shows what it has, and the publish check has already refused a half pair.
 */
export function pageDocOf(piece, { no = null, path = '', day = '', topic = '' } = {}) {
  const en = sideOf(piece, 'en');
  const ar = sideOf(piece, 'ar');
  const slug = String(en.slug || ar.slug || '').replace(/^\/+|\/+$/g, '');
  const doc = {
    no: Number(no) || null,
    both: { path: path || pathOf('en', slug) },
    en: {},
    ar: {},
  };
  if (day) doc.both.day = String(day).slice(0, 10);
  if (topic) doc.both.topic = String(topic).slice(0, 40);
  // a picture in a document is its address (doc-shapes' `pic` is a string); its sizes come from `shop_media` at read time,
  // the same way the product page gets them
  const cover = (en.cover && en.cover.src) || (ar.cover && ar.cover.src) || '';
  if (cover) doc.both.image = String(cover);
  for (const [lang, side] of [['en', en], ['ar', ar]]) {
    const title = String(side.title || side.name || '').trim();
    if (!title) continue;
    const words = side.rich || side.body || '';
    doc[lang] = {
      title: title.slice(0, 120),
      name: String(side.name || title).slice(0, 80),
      seo_description: String(side.description || '').slice(0, 300),
      blocks: [{ kind: 'prose', title: title.slice(0, 120), rich: typeof words === 'string' ? words : '' }].filter((
        b,
      ) => b.rich || b.title),
    };
  }
  return doc;
}
