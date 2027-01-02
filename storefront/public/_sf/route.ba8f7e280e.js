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

  const ONE_ADDRESS = ['product', 'post', 'page', 'home'];

  const LISTS = ['shop', 'category', 'brand', 'attribute', 'store', 'collection'];
  const AR_BRAND = 'العلامة التجارية';

  const BY_ID_KINDS = ['product', 'page', 'post', 'shop', 'home'];

  const OWN = new Map([['my-account/orders', 'account'], ['edit-address', 'edit-address'],
    ['order-tracking', 'track'], ['imagine', 'imagine']]);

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

  function route(path, tables) {
    const T = isObj(tables)
      ? tables
      : { paths: new Map(), redirects: new Map(), byId: new Map(), catLast: { en: new Map(), ar: new Map() } };
    const { pathname: rawPath, query, hash } = splitOf(path);
    const clean = tidy(rawPath); // // and \ are one / before anything is read
    const res = resolve(T, clean, query, hash);

    const typed = rawPath || '/'; // nothing typed is the home, not a redirect to it
    if (!res.keep && res.want && dec(res.want) !== dec(typed)) {
      return { redirect: withQuery(res.want, query, hash), code: 301 };
    }
    const out = { ...res };
    delete out.want;
    delete out.keep;
    return out;
  }

  function resolve(T, clean, query, hash) {

    if (isFile(clean)) return { kind: 'file', lang: 'en', id: null, keep: true };
    const segs = segsOf(clean);
    const lang = langOf(segs);
    const rest = lower(segs[0]) === 'ar' ? segs.slice(1) : segs;

    const own = rest.map(lower).join('/').replace(/\/$/, '');
    const ord = /^orders\/(?:ib-)?(\d{1,12})$/.exec(own);
    if (ord) return { kind: 'order', lang, id: ord[1], keep: true };
    const one = own === 'my-account' ? 'account' : OWN.get(own);
    if (one) return { kind: one, lang, id: null, want: join(lang, [own]) };

    if (rest.length >= 2 && ['my-account', 'checkout', 'dashboard', 'dashboard-ar'].includes(lower(rest[0]))) {
      const page = T.paths.get(lower(join(lang, [lower(rest[0])])));
      if (page) {
        const tail = rest.slice(1);
        const out = { kind: page.kind, lang, id: page.id };

        if (page.guest && /^dashboard/.test(lower(rest[0]))) out.guest = page.guest;
        if (tail.length) out.rest = tail;

        out.keep = true;
        return out;
      }
    }

    const key = lower(clean);
    if (T.redirects.has(key)) return { redirect: withQuery(finalOf(T, T.redirects.get(key)), query, hash), code: 301 };
    const noSlash = key.replace(/\/$/, '');
    if (noSlash && T.redirects.has(noSlash)) {
      return { redirect: withQuery(finalOf(T, T.redirects.get(noSlash)), query, hash), code: 301 };
    }

    const pId = rest.length ? null : /(?:^|&)p=(\d+)/.exec(query);
    if (pId) {
      const at = T.byId.get(pId[1]);
      const target = at && (at[lang] || at.en || at.ar);
      if (!target) return { kind: 'missing', lang, id: null };
      const keep = query.split('&').filter((x) => x && !/^p=/.test(x) && !/^post_type=/.test(x)).join('&');
      return { redirect: withQuery(target, keep, hash), code: 301 };
    }

    if (/(?:^|&)s=/.test(query) && rest[0] === 'page' && /^\d+$/.test(rest[1] || '')) {
      const which = Number(rest[1]);
      if (which > 1) return { kind: 'search', lang, id: null, page: which, keep: true };
      return { redirect: withQuery((lang === 'ar' ? '/ar/' : '/') + '?' + query, '', hash), code: 301 };
    }

    const pn = rest.lastIndexOf('page');
    if (pn >= 0 && /^\d+$/.test(rest[pn + 1] || '')) {
      const head = join(lang, rest.slice(0, pn));
      let hit = T.paths.get(lower(head)) || null;
      let rowPath = hit ? hit.path : null;

      if (!hit && lower(rest[0]) === 'product-category' && pn >= 2) {
        const target = T.catLast[lang].get(lower(rest[pn - 1]));
        if (target) {
          hit = T.paths.get(lower(target)) || null;
          rowPath = target;
        }
      }

      if (!hit && pn >= 2 && lower(dec(rest[0])) === lower(AR_BRAND)) {
        const brand = T.paths.get(lower(join(lang, ['brand', rest[pn - 1]])));
        if (brand) {
          hit = brand;
          rowPath = brand.path;
        }
      }

      const isList = (h, p0) => !ONE_ADDRESS.includes(h.kind) || /^(\/ar)?\/blog\/$/.test(String(p0 || ''));
      if (hit && rowPath && !isList(hit, rowPath)) {

        return { redirect: withQuery(finalOf(T, rowPath), query, hash), code: 301 };
      }
      if (hit && rowPath) {
        const n = Number(rest[pn + 1]);
        const base = finalOf(T, rowPath);

        if (n <= 1 || T.redirects.has(lower(rowPath))) return { redirect: withQuery(base, query, hash), code: 301 };
        const want = base.replace(/\/$/, '') + '/page/' + n + '/';
        return { kind: hit.kind, lang, id: hit.id, page: n, want };
      }
    }

    if (lower(rest[0]) === 'search' && rest.length >= 2 && rest[1] !== 'page') {
      const last = rest.lastIndexOf('page');
      const which = last > 1 && /^\d+$/.test(rest[last + 1] || '') ? Number(rest[last + 1]) : 1;
      const home = lang === 'ar' ? '/ar' : '';
      const where = which > 1 ? `${home}/page/${which}/` : `${home}/`;
      return { redirect: `${where}?s=${encodeURIComponent(dec(rest[1]))}&post_type=product`, code: 301 };
    }

    if (!rest.length && /(?:^|&)s=/.test(query)) return { kind: 'search', lang, id: null, keep: true };

    const hit = T.paths.get(key) || T.paths.get(lower(dec(key))) || T.paths.get(noSlash);

    const wordy = /(?:^|&)s=/.test(query) && hit && LISTS.includes(hit.kind);
    if (wordy) return { kind: 'search', lang, id: null, keep: true, want: hit.path };
    if (hit) return { ...answer(hit, lang), want: hit.path };

    if (lower(rest[0]) === 'store' && rest.length >= 2) {
      const store = T.paths.get(lower(join(lang, ['store', rest[1]])));
      if (store) {
        const storePath = String(store.path || join(lang, ['store', rest[1]]));
        if (lower(rest[2]) === 'reviews') {
          const want = storePath.replace(/\/$/, '') + '/reviews/';

          if (rest.length >= 4 && lower(rest[3]) === 'page' && /^\d+$/.test(rest[4] || '')) {
            const n = Number(rest[4]);
            if (n <= 1) return { redirect: withQuery(want, query, hash), code: 301 };
            return { kind: store.kind, lang, id: store.id, rest: rest.slice(2), want: want + 'page/' + n + '/' };
          }
          return { kind: store.kind, lang, id: store.id, rest: rest.slice(2), want };
        }

        return { redirect: withQuery(storePath, query, hash), code: 301 };
      }
    }

    if (rest[0] === AR_BRAND && rest.length === 2) {
      const brand = T.paths.get(lower(join(lang, ['brand', rest[1]])));
      if (brand) return { redirect: withQuery(brand.path || join(lang, ['brand', rest[1]]), query, hash), code: 301 };
    }

    if (rest[0] === 'product-category' && rest.length >= 2) {

      const target = T.catLast[lang].get(lower(rest[rest.length - 1]));
      if (target) return { redirect: withQuery(finalOf(T, target), query, hash), code: 301 };
    }

    if (rest[0] === 'product-tag') return { redirect: withQuery(join(lang, ['shop']), query, hash), code: 301 };
    if (rest[0] === 'tag' || rest[0] === 'author') {
      return { redirect: withQuery(join(lang, ['blog']), query, hash), code: 301 };
    }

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
