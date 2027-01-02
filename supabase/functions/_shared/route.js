// Which page a path opens: the kind, the language and the id — or a redirect with its code, or «مش موجود». No network
// and no database: the tables are built once from the catalogue (tablesOf), so this file is pure and testable. The
// shapes and the rules are the live site's own — docs/superpowers/plans/2026-12-28-storefront-0.md, §1 «قواعد
// العناوين».
//   · a file (/wp-content/…) is read first and keeps its capitals; the addresses are compared after decoding %XX and
//     folding the capitals, and only an ASCII capital typed is a 301
//   · a redirect's target comes from the tables, never what was typed: // and \ collapse, and it is one hop
//   · a category is found by the last word of its path, a brand by «العلامة التجارية», /?p=<n> by its number and
//     language, and /page/<n>/ is the listing's page n
//   · the query travels with every redirect (with «&» when the target has one of its own)
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const dec = (p) => {
    try {
      return decodeURIComponent(p);
    } catch (e) {
      return p;
    }
  };
  const lower = (s) => String(s == null ? '' : s).toLowerCase();
  const tidy = (p) => {
    const v = String(p == null ? '/' : p).replace(/\\/g, '/').replace(/\/{2,}/g, '/');
    return v || '/';
  }; // nothing typed is the home
  const segsOf = (p) => dec(p).split('/').filter(Boolean);
  const join = (lang, parts) => (lang === 'ar' ? '/ar/' : '/') + parts.join('/') + (parts.length ? '/' : '');
  const langOf = (segs) => (lower(segs[0]) === 'ar' ? 'ar' : 'en');
  const isFile = (p) => /^\/wp-content\//i.test(p);
  // the kinds a page number belongs to: every list of things. A product, a post, a page and the home are one address
  // each
  const ONE_ADDRESS = ['product', 'post', 'page', 'home'];
  // the kinds a word turns into a search when they are asked with one
  // SF-039: a collection is a list too — `/collection/<slug>/page/2/` is its second page, and a word asked on it is a
  // search of the whole shop, the same as every other list
  const LISTS = ['shop', 'category', 'brand', 'attribute', 'store', 'collection'];
  const AR_BRAND = 'العلامة التجارية';
  // ?p=<n> names a product, a page, a post, a shop or the home — nothing else
  const BY_ID_KINDS = ['product', 'page', 'post', 'shop', 'home'];
  // the shop's own screens, by the words after the language: a Map, not an object — `constructor` is not one (SF-036)
  const OWN = new Map([['my-account/orders', 'account'], ['edit-address', 'edit-address'],
    ['order-tracking', 'track'], ['imagine', 'imagine']]);
  // the rest of the link after a redirect: the target's own query first, then what the visitor sent, and the hash last
  function withQuery(target, query, hash) {
    const t = String(target || '');
    const h = hash || '';
    if (!query) return t + h;
    const at = t.indexOf('#');
    const base = at < 0 ? t : t.slice(0, at);
    const frag = at < 0 ? h : t.slice(at) + h;
    return base + (base.includes('?') ? '&' : '?') + query + frag;
  }
  const splitOf = (raw) => {
    const s = String(raw == null ? '/' : raw);
    const h = s.indexOf('#');
    const noHash = h < 0 ? s : s.slice(0, h);
    const hash = h < 0 ? '' : s.slice(h);
    const q = noHash.indexOf('?');
    return { pathname: q < 0 ? noHash : noHash.slice(0, q), query: q < 0 ? '' : noHash.slice(q + 1), hash };
  };

  /**
   * The tables: every address (folded), every redirect (folded), every number → its address, and the categories by
   * their last word.
   */
  function tablesOf(rows, redirects) {
    const T = {
      paths: new Map(),
      redirects: new Map(),
      byId: new Map(),
      catLast: { en: new Map(), ar: new Map() },
      rest: new Map(),
    };
    for (const r of Array.isArray(rows) ? rows : []) {
      if (!isObj(r) || !r.path) continue;
      const lang = r.lang === 'ar' ? 'ar' : 'en';
      // the address as the file writes it
      const entry = { kind: r.kind, lang, id: r.id == null ? null : r.id, path: r.path };
      if (r.guest) entry.guest = r.guest;
      const key = lower(tidy(r.path));
      T.paths.set(key, entry);
      T.paths.set(lower(dec(key)), entry); // the letters themselves, and the %XX either case
      const bare = key.replace(/\/$/, '');
      if (bare && !T.paths.has(bare)) T.paths.set(bare, entry);
      const bareDec = lower(dec(key)).replace(/\/$/, '');
      if (bareDec && !T.paths.has(bareDec)) T.paths.set(bareDec, entry);
      if (entry.kind === 'category') {
        const last = lower(segsOf(r.path).pop() || '');
        if (last) T.catLast[lang].set(last, r.path);
      }
      if (r.id != null && BY_ID_KINDS.includes(r.kind)) {
        const k = String(r.id);
        if (!T.byId.has(k)) T.byId.set(k, {});
        T.byId.get(k)[lang] = r.path;
      }
    }
    for (const x of Array.isArray(redirects) ? redirects : []) {
      if (!isObj(x) || !x.from || !x.to) continue;
      const k = lower(tidy(x.from));
      const dk = lower(dec(k));
      T.redirects.set(k, x.to);
      T.redirects.set(dk, x.to);
      T.redirects.set(k.replace(/\/$/, ''), x.to);
      T.redirects.set(dk.replace(/\/$/, ''), x.to);
    }
    return T;
  }
  /**
   * The address a redirect ends at: one hop, following the tables (and the folded address of a page), never what was
   * typed.
   */
  function finalOf(T, target, seen) {
    const t = tidy(target);
    const k = lower(t);
    if (T.redirects.has(k) && !(seen && seen.has(k))) {
      const next = new Set(seen || []);
      next.add(k);
      return finalOf(T, T.redirects.get(k), next);
    }
    return t;
  }
  const answer = (entry, lang) => {
    const out = { kind: entry.kind, lang: entry.lang || lang, id: entry.id == null ? null : entry.id };
    if (entry.guest) out.guest = entry.guest;
    return out;
  };

  /** The answer: { kind, lang, id, page?, rest?, guest? } · { redirect, code: 301 } · { kind: 'missing' }. */
  function route(path, tables) {
    const T = isObj(tables)
      ? tables
      : { paths: new Map(), redirects: new Map(), byId: new Map(), catLast: { en: new Map(), ar: new Map() } };
    const { pathname: rawPath, query, hash } = splitOf(path);
    const clean = tidy(rawPath); // // and \ are one / before anything is read
    const res = resolve(T, clean, query, hash);
    // ONE comparison, at the end: what was typed against the address the tables write. A shape that is a redirect of
    // its own is one already; a file keeps its name; the account and order links open as they were typed.
    const typed = rawPath || '/'; // nothing typed is the home, not a redirect to it
    if (!res.keep && res.want && dec(res.want) !== dec(typed)) {
      return { redirect: withQuery(res.want, query, hash), code: 301 };
    }
    const out = { ...res };
    delete out.want;
    delete out.keep;
    return out;
  }
  /** The reading of one address: what it opens, or the redirect it is — and `want`, the address the tables write. */
  function resolve(T, clean, query, hash) {
    // a file is read as it is written — its capitals are the file's name
    if (isFile(clean)) return { kind: 'file', lang: 'en', id: null, keep: true };
    const segs = segsOf(clean);
    const lang = langOf(segs);
    const rest = lower(segs[0]) === 'ar' ? segs.slice(1) : segs;
    // the shop's own screens first, whatever the catalogue or the redirect table says (SF-036): the account and its
    // orders, the address form, the tracking form, and one order — ours, in both languages
    const own = rest.map(lower).join('/').replace(/\/$/, '');
    const ord = /^orders\/(?:ib-)?(\d{1,12})$/.exec(own);
    if (ord) return { kind: 'order', lang, id: ord[1], keep: true };
    const one = own === 'my-account' ? 'account' : OWN.get(own);
    if (one) return { kind: one, lang, id: null, want: join(lang, [own]) };
    // the order pages that went out in emails (my-account/…, checkout/…, dashboard/…) are the page itself, with the
    // rest kept — read before the redirect table, whose «an empty checkout goes to the cart» would take them
    if (rest.length >= 2 && ['my-account', 'checkout', 'dashboard', 'dashboard-ar'].includes(lower(rest[0]))) {
      const page = T.paths.get(lower(join(lang, [lower(rest[0])])));
      if (page) {
        const tail = rest.slice(1);
        const out = { kind: page.kind, lang, id: page.id };
        // the makers' dashboard is the one whose link carries a guest; an order key is enough for the shop's own pages
        if (page.guest && /^dashboard/.test(lower(rest[0]))) out.guest = page.guest;
        if (tail.length) out.rest = tail;
        // the account and order links open as they were typed, capitals and all (they are closed to Google)
        out.keep = true;
        return out;
      }
    }
    // the redirect table wins: one hop, the query with it
    const key = lower(clean);
    if (T.redirects.has(key)) return { redirect: withQuery(finalOf(T, T.redirects.get(key)), query, hash), code: 301 };
    const noSlash = key.replace(/\/$/, '');
    if (noSlash && T.redirects.has(noSlash)) {
      return { redirect: withQuery(finalOf(T, T.redirects.get(noSlash)), query, hash), code: 301 };
    }
    // ---- ?p=<number>: the product, the page or the post, in the language asked, as its address is written
    // ?p=<n> is the old site's short link on the home page, not a query on a page of its own
    const pId = rest.length ? null : /(?:^|&)p=(\d+)/.exec(query);
    if (pId) {
      const at = T.byId.get(pId[1]);
      const target = at && (at[lang] || at.en || at.ar);
      if (!target) return { kind: 'missing', lang, id: null };
      const keep = query.split('&').filter((x) => x && !/^p=/.test(x) && !/^post_type=/.test(x)).join('&');
      return { redirect: withQuery(target, keep, hash), code: 301 };
    }
    // ---- a page of a search: /page/N/?s=… is that page of the same search, and page 1 is the search itself
    if (/(?:^|&)s=/.test(query) && rest[0] === 'page' && /^\d+$/.test(rest[1] || '')) {
      const which = Number(rest[1]);
      if (which > 1) return { kind: 'search', lang, id: null, page: which, keep: true };
      return { redirect: withQuery((lang === 'ar' ? '/ar/' : '/') + '?' + query, '', hash), code: 301 };
    }
    // ---- a listing's page: /page/1/ is the listing, /page/n/ its page n, and ONE address per page — anything typed
    // that is not exactly the row's path is a 301 to it. /page/02/ is page 2, /page/0/ the list.
    const pn = rest.lastIndexOf('page');
    if (pn >= 0 && /^\d+$/.test(rest[pn + 1] || '')) {
      const head = join(lang, rest.slice(0, pn));
      let hit = T.paths.get(lower(head)) || null;
      let rowPath = hit ? hit.path : null;
      // a category is named by the last word before the page — the words before it are the old site's nesting, not a
      // second guess
      if (!hit && lower(rest[0]) === 'product-category' && pn >= 2) {
        const target = T.catLast[lang].get(lower(rest[pn - 1]));
        if (target) {
          hit = T.paths.get(lower(target)) || null;
          rowPath = target;
        }
      }
      // the Arabic brand pages name their next pages to Google: /ar/العلامة التجارية/<brand>/page/3/ is the brand's
      // page 3
      if (!hit && pn >= 2 && lower(dec(rest[0])) === lower(AR_BRAND)) {
        const brand = T.paths.get(lower(join(lang, ['brand', rest[pn - 1]])));
        if (brand) {
          hit = brand;
          rowPath = brand.path;
        }
      }
      // the blog's own page lists the posts, so it takes a page number like the lists do
      const isList = (h, p0) => !ONE_ADDRESS.includes(h.kind) || /^(\/ar)?\/blog\/$/.test(String(p0 || ''));
      if (hit && rowPath && !isList(hit, rowPath)) {
        // not a list: the page number is not a page of it — the address itself, once
        return { redirect: withQuery(finalOf(T, rowPath), query, hash), code: 301 };
      }
      if (hit && rowPath) {
        const n = Number(rest[pn + 1]);
        const base = finalOf(T, rowPath);
        // the list itself: page 1, page 0, or a list that is sent on anyway — one hop, and the page goes with it
        if (n <= 1 || T.redirects.has(lower(rowPath))) return { redirect: withQuery(base, query, hash), code: 301 };
        const want = base.replace(/\/$/, '') + '/page/' + n + '/';
        return { kind: hit.kind, lang, id: hit.id, page: n, want };
      }
    }
    // ---- the old site's /search/<word>/ names the search in its og:url: one hop to the search itself
    if (lower(rest[0]) === 'search' && rest.length >= 2 && rest[1] !== 'page') {
      const last = rest.lastIndexOf('page');
      const which = last > 1 && /^\d+$/.test(rest[last + 1] || '') ? Number(rest[last + 1]) : 1;
      const home = lang === 'ar' ? '/ar' : '';
      const where = which > 1 ? `${home}/page/${which}/` : `${home}/`;
      return { redirect: `${where}?s=${encodeURIComponent(dec(rest[1]))}&post_type=product`, code: 301 };
    }
    // ---- a search: the home page asked with ?s= (before the address itself, which the home page also is)
    if (!rest.length && /(?:^|&)s=/.test(query)) return { kind: 'search', lang, id: null, keep: true };
    // ---- the address itself
    const hit = T.paths.get(key) || T.paths.get(lower(dec(key))) || T.paths.get(noSlash);
    // a list asked with a word is the search: the shop and the categories the old site linked that way
    const wordy = /(?:^|&)s=/.test(query) && hit && LISTS.includes(hit.kind);
    if (wordy) return { kind: 'search', lang, id: null, keep: true, want: hit.path };
    if (hit) return { ...answer(hit, lang), want: hit.path };
    // ---- a store's reviews, and the order pages that went out in emails: the page, and what follows it
    if (lower(rest[0]) === 'store' && rest.length >= 2) {
      const store = T.paths.get(lower(join(lang, ['store', rest[1]])));
      if (store) {
        const storePath = String(store.path || join(lang, ['store', rest[1]]));
        if (lower(rest[2]) === 'reviews') {
          const want = storePath.replace(/\/$/, '') + '/reviews/';
          // page 1 of the reviews is the reviews themselves; page 2 opens as its own page of them
          if (rest.length >= 4 && lower(rest[3]) === 'page' && /^\d+$/.test(rest[4] || '')) {
            const n = Number(rest[4]);
            if (n <= 1) return { redirect: withQuery(want, query, hash), code: 301 };
            return { kind: store.kind, lang, id: store.id, rest: rest.slice(2), want: want + 'page/' + n + '/' };
          }
          return { kind: store.kind, lang, id: store.id, rest: rest.slice(2), want };
        }
        // any other word after the store's name is the store: one address per store
        return { redirect: withQuery(storePath, query, hash), code: 301 };
      }
    }
    // ---- the Arabic brand pages, as the old site named them to Google
    if (rest[0] === AR_BRAND && rest.length === 2) {
      const brand = T.paths.get(lower(join(lang, ['brand', rest[1]])));
      if (brand) return { redirect: withQuery(brand.path || join(lang, ['brand', rest[1]]), query, hash), code: 301 };
    }
    // ---- a category by the last word of its path, whatever came before it
    if (rest[0] === 'product-category' && rest.length >= 2) {
      // the last word of the path is the one that names it — what came before it is the old site's nesting, not a
      // second guess
      const target = T.catLast[lang].get(lower(rest[rest.length - 1]));
      if (target) return { redirect: withQuery(finalOf(T, target), query, hash), code: 301 };
    }
    // ---- the tags and the authors: noindexed, and nothing links to them — the shop and the blog take them
    if (rest[0] === 'product-tag') return { redirect: withQuery(join(lang, ['shop']), query, hash), code: 301 };
    if (rest[0] === 'tag' || rest[0] === 'author') {
      return { redirect: withQuery(join(lang, ['blog']), query, hash), code: 301 };
    }
    // ---- the home, with a query of its own
    if (!rest.length) {
      const home = T.paths.get(join(lang, []));
      if (home) return { kind: home.kind, lang, id: home.id, want: home.path || join(lang, []) };
      return { kind: 'home', lang, id: null, want: join(lang, []) };
    }
    return { kind: 'missing', lang, id: null, keep: true };
  }
  const api = { route, tablesOf, decode: dec };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBRoute = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
