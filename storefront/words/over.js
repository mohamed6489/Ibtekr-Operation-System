// The words the owner changed in the panel (brief-SF-038-v1 §4) laid over the words the code ships.
//
// The Worker reads `sf_site.data.texts` once per request and puts it on `globalThis.IBWordOver` as
// { en: { 'cart.title': '…' }, ar: { … } } — the changed keys only, which is all the panel stores. Every module in this
// folder passes its own tree through `over(name, tree, lang)`, and a leaf whose key is in the map is replaced. With no map
// (a test, or a page read before the site answered) the tree comes back exactly as it was.
//
// A key is the module and the path inside it: `cart.title`, `cart.steps[1]`, `shell.missing.heading` — the same keys
// tools/storefront/words.mjs writes, so the panel edits exactly what the site reads.
export function over(name, tree, lang) {
  const map = globalThis.IBWordOver && globalThis.IBWordOver[lang === 'ar' ? 'ar' : 'en'];
  if (!map) return tree;
  const walk = (value, at) => {
    if (typeof value === 'string') {
      const key = `${name}.${at}`;
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : value;
    }
    if (Array.isArray(value)) return value.map((one, i) => walk(one, `${at}[${i}]`));
    if (value && typeof value === 'object') {
      const out = {};
      for (const [k, one] of Object.entries(value)) out[k] = walk(one, at ? `${at}.${k}` : k);
      return out;
    }
    return value;
  };
  return walk(tree, '');
}
