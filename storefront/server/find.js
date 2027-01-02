// SF-012 · the shop's words, read once and searched in memory: `sf_words` is asked once per language every ten minutes,
// two indexes are built from it, and a query never touches the database (spec §2, 12.7).
// the search file is one function that hands itself to the page as well as to a module: it is read, then taken
import '../lib/search-words.js';

const { indexOf, seek, plain } = globalThis.IBSearchWords;

/** How long the words are kept before they are read again: ten minutes, per language. */
const KEPT = 10 * 60 * 1000;

/** The indexes of one language: the names alone, and the names with the tags, the categories and the short text. */
const built = new Map();

/** A product's name with everything else the shop files it under, as the second index reads it. */
const wideOf = (product) => ({
  ...product,
  name: [product.name, ...(product.tags || []), ...(product.cats || []), product.short || ''].join(' '),
});

/** The indexes of one language, built from the words once and kept for their ten minutes. */
function indexOfWords(words, groups) {
  const list = Array.isArray(words) ? words.filter((one) => one && typeof one.name === 'string') : [];
  const byAll = indexOf(list.map(wideOf), groups);
  return { byName: indexOf(list, groups), byAll, at: Date.now() };
}

/** تطبيع الكلمة زي ما البحث بيعمل: حروف صغيرة، ومسافات مقلّمة. */
const norm = (one) => String(one == null ? '' : one).toLowerCase().trim();

/**
 * النتايج المثبّتة (SF-030): كلمة ← أرقام منتجات، لكل لغة. اللي مش في المنشور (مخفي أو ممسوح) مابيدخلش
 * أصلًا لأن الفهرس مبني من المنشور — فبيتساب من غير ما ندوّر عليه.
 */
const pinsOf = (site, lang) => {
  const list = site && site.pins && Array.isArray(site.pins[lang]) ? site.pins[lang] : [];
  return list
    .map((one) => ({
      words: norm(one && one.words),
      ids: String((one && one.ids) || '').split(/[,\s]+/).filter(Boolean),
    }))
    .filter((one) => one.words && one.ids.length);
};

/** المنتجات المثبّتة للكلمة دي، بترتيب اللي كتبه التاجر، واللي مش موجود في المنشور بيتشال. */
const pinnedOf = (indexes, text) => {
  const q = norm(text);
  if (!q) return [];
  const byId = new Map((indexes.list || []).map((one) => [String(one.id), one]));
  for (const pin of indexes.pins || []) {
    if (pin.words !== q) continue;
    return pin.ids.map((id) => byId.get(String(id))).filter(Boolean);
  }
  return [];
};

/** The groups the shop's own words come in, from the site's settings: every group is a list of words. */
const groupsOf = (site) => {
  const groups = site && Array.isArray(site.synonyms) ? site.synonyms : [];
  return groups.map((one) => (Array.isArray(one) ? { words: one } : one)).filter((one) => one && one.words);
};

/**
 * The indexes of one language: the ones kept when they are young enough, and a fresh read when they are not. A read
 * that fails leaves the old ones in place rather than losing the shop's search.
 */
export async function indexesOf(read, lang, site) {
  const kept = built.get(lang);
  if (kept && Date.now() - kept.at < KEPT) return kept;
  const words = await read('sf_words', { lang });
  if (!Array.isArray(words)) return kept || null;
  const made = indexOfWords(words, groupsOf(site));
  // النتايج المثبّتة والقايمة الخام: المثبّتة بتترجم لأرقام، والخام بيقول مين موجود في المنشور
  made.pins = pinsOf(site, lang);
  made.list = Array.isArray(words) ? words.filter((one) => one && one.id != null) : [];
  built.set(lang, made);
  return made;
}

/** Forgets what was built: the tests read the words again after this. */
export const forget = () => built.clear();

/**
 * One search: the SKU as typed, then the names, then the tags and categories and short text, then a beginning, a plural
 * and the one-letter repair — in that order, which is the spec's.
 * → { products, how: 'sku' | 'name' | 'near' | 'prefix' | 'repaired' | 'none', meant }
 */
export function searchOf(indexes, text) {
  if (!indexes) return { products: [], how: 'none', meant: [] };
  // المثبّتة الأول: التاجر قال إن الكلمة دي تجيب المنتجات دي قبل أي حاجة
  const pinned = pinnedOf(indexes, text);
  if (pinned.length) return { products: pinned, how: 'pinned', meant: [] };
  const coded = seek(indexes.byName, text);
  if (coded.how === 'sku') return coded;
  const named = plain(indexes.byName, text);
  if (named.length) return { products: named, how: 'name', meant: [] };
  const filed = plain(indexes.byAll, text);
  if (filed.length) return { products: filed, how: 'near', meant: [] };
  return seek(indexes.byName, text);
}
