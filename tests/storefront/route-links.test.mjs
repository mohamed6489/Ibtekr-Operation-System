// SF-002 · test v4 · on 525b0c9c · 2026-12-29 · its place in the repository: tests/storefront/route-links.test.mjs
// storefront-2, the acceptance test: route() held to the whole link file of the old site — every link the ways a
// browser may send it, every redirect the ways it may be asked, and every row of «قواعد العناوين»
// (docs/superpowers/plans/2026-12-28-storefront-0.md §1). Reads the two fixtures only: a link or a redirect added to
// them is tested without a change here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const G = {};
G.globalThis = G;
runInNewContext(read('storefront/lib/route.js'), G);
const R = G.IBRoute;
const table = (f) => read(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));
// guest = where the old site sends a visitor who has no cart (/checkout/) or no account (the others), with a 302
const rows = table('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to]) => ({
  kind,
  lang,
  id: Number(id),
  path,
  guest: status === '302' ? to : null,
}));
const redirects = table('tests/fixtures/redirects-2026-12.txt').map(([from, to]) => ({ from, to }));
const T = R.tablesOf(rows, redirects);

const plain = (v) => JSON.parse(JSON.stringify(v));
const go = (path) => plain(R.route(path, T));
const dec = (p) => {
  try {
    return decodeURIComponent(p);
  } catch {
    return p;
  }
};
const octets = (p, f) => p.replace(/%[0-9a-f]{2}/gi, f);
const small = (x) => x.toLowerCase(), big = (x) => x.toUpperCase();
// a link that is in both files is a redirect
const sent = new Set(redirects.map((r) => dec(r.from).toLowerCase())), isSent = (p) => sent.has(dec(p).toLowerCase());
const open = rows.filter((r) => !isSent(r.path));
const lastOf = (p) => p.split('/').filter(Boolean).pop(), home = (lang) => (lang === 'ar' ? '/ar/' : '/');
/** Every case, and the first ones that fail are named with how many they are. */
function all(cases, say) {
  const bad = cases.map((c) => say(c)).filter(Boolean);
  assert.equal(bad.length, 0, `${bad.length} of ${cases.length}: ${bad.slice(0, 3).join(' | ')}`);
  assert.ok(cases.length > 0);
}
const opens = (path, r, more = {}) => {
  // SF-036: the shop answers its own screens itself, so the catalogue's old-site row for /my-account/ is not what opens
const OWN = { '/my-account/': 'account', '/ar/my-account/': 'account',
  '/my-account/orders/': 'account', '/ar/my-account/orders/': 'account' };
const mine = path === r.path ? OWN[r.path] : undefined;
const g = go(path), want = { kind: mine || r.kind, lang: r.lang, id: mine ? null : r.id, ...more };
  return Object.keys(want).every((k) => JSON.stringify(g[k]) === JSON.stringify(want[k])) && !g.redirect
    ? ''
    : `${path} → ${JSON.stringify(g)}`;
};
const goes = (path, to) => {
  const g = go(path);
  return g.code === 301 && g.redirect === to ? '' : `${path} → ${JSON.stringify(g)}, not ${to}`;
};

test('every link as it is written opens the same thing: its kind, its language and its number', () => {
  assert.deepEqual([rows.length, open.length], [7178, 7160]);
  all(open, (r) => opens(r.path, r));
});

test('the five pages that need a cart or an account say where a visitor without one goes; no other page does', () => {
  const G5 = open.filter((r) => r.guest);
  assert.equal(G5.length, 5);
  all(G5, (r) => opens(r.path, r, { guest: r.guest }));
  all(open.filter((r) => !r.guest), (r) => (go(r.path).guest ? r.path : ''));
});

test('the same link as a browser may send it — %D8 for %d8, or the letters — opens', () => {
  const ar = open.filter((r) => /%/.test(r.path));
  assert.ok(ar.length > 3000);
  all(ar, (r) => opens(octets(r.path, big), r) || opens(dec(r.path), r));
});

test('no last slash, capital letters, slashes too many: one redirect to the address itself', () => {
  const some = open.filter((r) => r.path.length > 1);
  all(some, (r) => goes(r.path.slice(0, -1), r.path) || goes('/' + r.path + '/', r.path));
  all(some.filter((r) => /[a-z]/.test(octets(r.path, () => ''))), (r) => {
    const shout = r.path.replace(/%[0-9a-f]{2}|[a-z]/g, (x) => (x.length > 1 ? x : big(x)));
    return goes(shout, r.path) || goes(shout.slice(0, -1) + '?utm_source=X&b=2', r.path + '?utm_source=X&b=2');
  });
});

test('every redirect, however it is asked: one hop to its own target, which opens', () => {
  all(
    redirects,
    ({ from, to }) =>
      [
        from,
        octets(from, small),
        octets(from, big),
        dec(from),
        from.slice(0, -1),
        dec(from).slice(0, -1),
        from.replace(/%[0-9a-f]{2}|[A-Z]/gi, (x) => (x.length > 1 ? x : small(x))),
      ].map((p) => goes(p, to)).find(Boolean) ||
      goes(from + '?utm_source=x&utm_medium=y', to + '?utm_source=x&utm_medium=y') ||
      (go(to).kind && go(to).kind !== 'missing' ? '' : `${to} does not open`),
  );
  // Rank Math's own may carry a filter
  const T2 = R.tablesOf(rows, [...redirects, { from: '/old-offer/', to: '/shop/?filter_color=beige#list' }]);
  assert.equal(plain(R.route('/old-offer/?utm_source=x', T2)).redirect, '/shop/?filter_color=beige&utm_source=x#list');
});

test('a category is found by the last word of its path, whatever is before it: a redirect to its real address', () => {
  const cats = open.filter((r) => r.kind === 'category');
  assert.ok(cats.length > 370);
  all(
    cats,
    (r) =>
      ['whatever/', 'whatever/again/', r.lang === 'ar' ? 'decor-ar/x/' : 'decor/x/', ''].map((before) =>
        `${home(r.lang)}product-category/${before}${lastOf(r.path)}/`
      ).filter((p) => p !== r.path && !isSent(p)).map((p) =>
        goes(p, r.path) || goes(p + '?utm_source=x', r.path + '?utm_source=x')
      ).find(Boolean),
  );
  assert.equal(
    goes('/product-category/whatever/uncategorized/?utm_source=x', '/shop/?utm_source=x'),
    '',
    'a category that is itself sent on: one hop, not two',
  );
  assert.equal(go('/product-category/decor/no-such-category/').kind, 'missing');
});

test('/page/2/ of a list is the list, page 2; /page/1/ is a redirect to the list', () => {
  const lists = open.filter((r) =>
    ['shop', 'category', 'brand', 'attribute', 'store', 'topic'].includes(r.kind) || /^(\/ar)?\/blog\/$/.test(r.path)
  );
  assert.ok(lists.length > 800);
  all(
    lists,
    (r) =>
      opens(r.path + 'page/2/', r, { page: 2 }) || goes(r.path + 'page/1/', r.path) ||
      goes(r.path + 'page/12', r.path + 'page/12/'),
  );
});

test('/?p=<number> redirects to the product, the page or the post — as its address is written', () => {
  const some = open.filter((r) => ['product', 'page', 'post'].includes(r.kind));
  assert.ok(some.length > 6000);
  // a product never translated has one number for its two addresses
  const both = new Set(some.filter((r) => r.lang === 'en').map((r) => r.id));
  all(
    some.filter((r) => r.lang === 'en' || !both.has(r.id)),
    (r) => goes('/?p=' + r.id, r.path) || goes(`/?post_type=product&p=${r.id}&utm_source=x`, r.path + '?utm_source=x'),
  );
  all(some.filter((r) => r.lang === 'ar'), (r) => goes('/ar/?p=' + r.id, r.path));
  assert.equal(go('/?p=999999999').kind, 'missing');
  // a number belongs to a product, a page or a post: a category, a brand or a store counts its own, and the old site
  // has nothing at /?p= of theirs
  const posts = new Set(
      rows.filter((r) => ['product', 'page', 'post', 'shop', 'home'].includes(r.kind)).map((r) => r.id),
    ),
    others = rows.filter((r) => r.id && !posts.has(r.id));
  assert.ok(others.length > 800);
  all(
    others,
    (
      r,
    ) => (go(home(r.lang) + '?p=' + r.id).kind === 'missing'
      ? ''
      : `${home(r.lang)}?p=${r.id} is a ${r.kind}'s number → ${JSON.stringify(go(home(r.lang) + '?p=' + r.id))}`),
  );
});

// An address in an odd shape is the address itself, in one step: never the same page at two addresses, and never two
// redirects.
const shout = (p) => p.replace(/%[0-9a-f]{2}|[a-z]/g, (x) => (x.length > 1 ? x : big(x)));
const lists = open.filter((r) =>
  ['shop', 'category', 'brand', 'attribute', 'store', 'topic'].includes(r.kind) || /^(\/ar)?\/blog\/$/.test(r.path)
);
const cats = rows.filter((r) => r.kind === 'category'),
  sentTo = (r) => redirects.find((x) => dec(x.from).toLowerCase() === dec(r.path).toLowerCase()).to;
for (
  const [shape, run] of Object.entries({
    'a page of a list, typed with capitals': () =>
      all(lists, (r) => goes(shout(r.path) + 'page/2/?b=2', r.path + 'page/2/?b=2')),
    'a page of a list, with a slash too many': () =>
      all(lists, (r) =>
        goes('/' + r.path + 'page/2/?b=2', r.path + 'page/2/?b=2') ||
        goes(r.path + '/page/2/?b=2', r.path + 'page/2/?b=2')),
    '/page/02/ is /page/2/, and /page/0/ is the list': () =>
      all(lists, (r) => goes(r.path + 'page/02/', r.path + 'page/2/') || goes(r.path + 'page/0/', r.path)),
    'a page of a category, with other words before its last': () =>
      all(
        cats.filter((r) => !isSent(r.path)),
        (r) => goes(`${home(r.lang)}product-category/whatever/${lastOf(r.path)}/page/2/`, r.path + 'page/2/'),
      ),
    'a page of a category that is itself sent on goes where the category goes': () =>
      all(
        cats.filter((r) => isSent(r.path)),
        (r) => goes(r.path + 'page/1/', sentTo(r)) || goes(r.path + 'page/2/', sentTo(r)),
      ),
    'the reviews of a store, with no last slash or with capitals': () =>
      all(
        open.filter((r) => r.kind === 'store'),
        (r) =>
          goes(r.path + 'reviews', r.path + 'reviews/') ||
          goes(shout(r.path) + 'reviews/?b=2', r.path + 'reviews/?b=2'),
      ),
    // SF-036: the account's own addresses are the shop's now, so a capitalised one is one hop to the address it writes;
    // the old site's checkout links still open as they were typed
    'a link of an account or an order, typed with capitals, opens (as on the old site)': () => {
      assert.equal(goes('/My-Account/orders/', '/my-account/orders/'), '');
      assert.equal(opens('/CHECKOUT/order-received/9/?key=wc_order_X',
        rows.find((r) => r.path === '/checkout/'), { rest: ['order-received', '9'] }), '');
    },
    '/ar?p=<number> is the product at once, not /ar/ first; /?p= with no number is the home': () => {
      all(open.filter((r) => r.lang === 'ar' && r.kind === 'product'), (r) => goes('/ar?p=' + r.id, r.path));
      assert.equal(go('/?p=').kind, 'home');
    },
    // test v3: two odd things at once, and what comes after an address that is no list
    'a slash too many, with anything else that is odd': () => {
      all(
        open.filter((r) => r.path.length > 1),
        (r) => goes('/' + r.path.slice(0, -1) + '?b=2', r.path + '?b=2') || goes('/' + shout(r.path), r.path),
      );
      all(redirects, ({ from, to }) => goes('/' + from, to));
      all(lists, (r) => goes('/' + r.path + 'page/02', r.path + 'page/2/'));
      all(
        cats.filter((r) => !isSent(r.path)),
        (r) => goes(`/${home(r.lang)}product-category/whatever//${lastOf(r.path)}/`, r.path),
      );
      all(open.filter((r) => r.kind === 'store'), (r) => goes('/' + shout(r.path) + 'reviews', r.path + 'reviews/'));
    },
    '/?p=<number>, with a slash too many or a capital': () =>
      all(
        open.filter((r) => r.kind === 'product' && r.lang === 'ar'),
        (r) => goes('//ar/?p=' + r.id, r.path) || goes('/AR/?p=' + r.id, r.path),
      ),
    '/?p=<number> of the shop and of the home page, in both languages': () => {
      all(
        open.filter((r) => ['shop', 'home'].includes(r.kind)),
        (r) => goes(home(r.lang) + '?p=' + r.id + '&b=2', r.path + '?b=2'),
      );
    },
    'a page number after what is no list — a product, a post, a page, the home — is that address': () =>
      all(
        open.filter((r) =>
          ['product', 'post', 'page', 'home'].includes(r.kind) && !lists.includes(r) &&
          !/^(\/ar)?\/(my-account|checkout|dashboard|dashboard-ar)\/$/.test(r.path)
        ),
        (r) => goes(r.path + 'page/2/?b=2', r.path + '?b=2') || goes(r.path + 'page/1/', r.path),
      ),
    'the Arabic brand pages, as they name their next pages to Google': () =>
      all(
        open.filter((r) => r.kind === 'brand' && r.lang === 'ar'),
        (r) => goes(`/ar/${encodeURIComponent('العلامة التجارية')}/${lastOf(r.path)}/page/3/`, r.path + 'page/3/'),
      ),
    "the next pages of a store's reviews open, and any other word after its name is the store": () =>
      all(
        open.filter((r) => r.kind === 'store'),
        (r) =>
          opens(r.path + 'reviews/page/2/', r, { rest: ['reviews', 'page', '2'] }) ||
          goes(r.path + 'reviews/page/1/', r.path + 'reviews/') || goes(r.path + 'section/7/', r.path) ||
          goes(r.path + 'toc', r.path),
      ),
    'the letters themselves, with no last slash or with capitals: the address as the table writes it': () =>
      all(
        open.filter((r) => /%/.test(r.path)),
        (r) =>
          goes(dec(r.path).slice(0, -1), r.path) ||
          (/[a-z]/.test(dec(r.path)) ? goes(dec(r.path).toUpperCase(), r.path) : ''),
      ),
  })
) test('in one step: ' + shape, run);

test('the server has the same file, letter for letter', () => {
  assert.equal(read('supabase/functions/_shared/route.js'), read('storefront/lib/route.js'));
});

test('the rows of the table that are one shape', () => {
  const brands = open.filter((r) => r.kind === 'brand' && r.lang === 'ar'),
    stores = open.filter((r) => r.kind === 'store');
  all(
    brands.map((r) => ({ r, p: `/ar/${encodeURIComponent('العلامة التجارية')}/${lastOf(r.path)}/` })).filter(({ p }) =>
      !isSent(p)
    ),
    ({ r, p }) => goes(p, r.path) || goes(octets(p, small), r.path),
  ); // the address the Arabic brand pages name to Google
  all(stores, (r) => opens(r.path + 'reviews/', r, { rest: ['reviews'] }));
  for (
    const p of [
      '/wp-content/uploads/2026/03/Cushion-Cover-IBT-BG-01.webp',
      '/wp-content/uploads/2025/01/Catalogue.PDF',
      '/wp-content/uploads/woo-feed/google/xml/Feed.xml',
    ]
  ) assert.deepEqual([go(p).kind, go(p).redirect], ['file', undefined], p); // a file's name keeps its capitals
  for (
    const [p, page, rest] of [
      ['/my-account/view-order/9/', '/my-account/', ['view-order', '9']],
      ['/checkout/order-pay/9/?pay_for_order=true&key=wc_order_X', '/checkout/', ['order-pay', '9']],
      ['/checkout/order-received/9/?key=wc_order_X', '/checkout/', ['order-received', '9']],
      ['/ar/checkout/order-received/9/?key=wc_order_X', '/ar/checkout/', ['order-received', '9']],
      // SF-036: the orders list is the account screen's own address now, so it is not the old page plus a tail
      ['/my-account/view-order/9/', '/my-account/', ['view-order', '9']],
    ]
  ) {
    assert.equal(opens(p, rows.find((r) => r.path === page), { rest }), '');
    assert.equal(go(p).guest, undefined, p + ': the key in the link is enough');
  }
  for (
    const [p, page] of [['/dashboard/orders/?order_id=9', '/dashboard/'], [
      '/ar/dashboard-ar/products/',
      '/ar/dashboard-ar/',
    ]]
  ) {
    const r = rows.find((x) => x.path === page);
    assert.equal(opens(p, r, { guest: r.guest }), '');
  } // Dokan's links, in the makers' mail
  for (
    const [p, to] of [
      ['/product-tag/x/', '/shop/'],
      ['/ar/product-tag/x/?utm_source=y', '/ar/shop/?utm_source=y'],
      ['/tag/x/', '/blog/'],
      ['/ar/tag/x/', '/ar/blog/'],
      ['/author/x/', '/blog/'],
      ['/ar/author/x/', '/ar/blog/'],
    ]
  ) assert.equal(goes(p, to), '');
  for (const lang of ['en', 'ar']) {
    assert.equal(go(home(lang) + '?s=x&post_type=product').kind, 'search');
    assert.equal(go(home(lang) + '?s=x').lang, lang);
    assert.equal(go(home(lang) + '?utm_source=x').kind, 'home');
  }
  for (const q of ['filter_brand=x&min_price=100', 'add-to-cart=12', 'orderby=price', 'p=12']) {
    assert.equal(opens('/shop/?' + q, rows.find((r) => r.path === '/shop/')), '', q);
  }
});

test('a redirect never leaves the site: its target comes from the tables, not from what was typed', () => {
  for (
    const p of [
      '//evil.example/x',
      '//evil.example/',
      '//EVIL.example/x/',
      '/\\evil.example/x',
      '///evil.example',
      '//evil.example//',
      '/%2F%2Fevil.example/x',
      '//evil.example/%2e%2e',
      '/https://evil.example/x',
      '//evil.example/?p=1',
    ]
  ) {
    const g = go(p);
    assert.ok(!g.redirect || /^\/(?![/\\])/.test(g.redirect), `${p} → ${JSON.stringify(g)}`);
  }
});

test('what is not there is missing, and nothing typed throws', () => {
  for (
    const p of [
      '/no-such-page/',
      '/No-Such-Page',
      '/product/no-such-product/',
      '/ar/product/no-such-product/',
      '/store/no-such-store/',
      '/store/no-such-store/reviews/',
      '/wp-login.php',
      '/%E0%A4%A/',
      '/%',
      '/constructor/',
      '/__proto__/',
      '/product/constructor/',
    ]
  ) assert.deepEqual([go(p).kind, go(p).redirect], ['missing', undefined], p);
  for (const p of ['', null, undefined, '?', '/?', '/?p=', '/?p=abc']) {
    assert.ok(['home', 'missing'].includes(plain(R.route(p, T)).kind), JSON.stringify(p));
  }
});

// SF-012 · the addresses a search arrives on, and the page of one
test('a search is one address, and every other way in is one hop to it', () => {
  const home = go('/?s=mirror');
  assert.deepEqual([home.kind, home.page, home.redirect], ['search', undefined, undefined]);
  assert.deepEqual(go('/ar/?s=mirror').lang, 'ar');
  // the second page of a search is its own address, and the first page is the search itself
  const second = go('/page/2/?s=mirror&post_type=product');
  assert.deepEqual([second.kind, second.page], ['search', 2]);
  assert.deepEqual([go('/ar/page/3/?s=mirror').lang, go('/ar/page/3/?s=mirror').page], ['ar', 3]);
  const first = go('/page/1/?s=mirror&post_type=product');
  assert.deepEqual([first.redirect, first.code], ['/?s=mirror&post_type=product', 301]);
  assert.deepEqual(go('/ar/page/1/?s=mirror').redirect, '/ar/?s=mirror');
  // a list asked with a word is the search, and keeps the word
  const shop = go('/shop/?s=mirror');
  assert.deepEqual([shop.kind, shop.redirect], ['search', undefined]);
  assert.deepEqual(go('/ar/shop/?s=mirror').lang, 'ar');
  assert.deepEqual(go('/product-category/best-seller/?s=mirror').kind, 'search');
  // the old site's own search address is one hop, in either language, at any page
  const old = go('/search/mirror/');
  assert.deepEqual([old.redirect, old.code], ['/?s=mirror&post_type=product', 301]);
  const arabic = go('/ar/search/%D9%85%D8%B1%D8%A7%D9%8A%D8%A9/');
  assert.deepEqual(arabic.redirect, '/ar/?s=%D9%85%D8%B1%D8%A7%D9%8A%D8%A9&post_type=product');
  assert.deepEqual(go('/search/mirror/page/2/').redirect, '/page/2/?s=mirror&post_type=product');
  // a list with no word is still the list, and a page of one is still that page
  assert.deepEqual(go('/shop/').kind, 'shop');
  assert.deepEqual([go('/shop/page/2/').kind, go('/shop/page/2/').page], ['shop', 2]);
  // and a page of a list that does not exist is still a 404, word or no word
  assert.deepEqual(go('/no-such-list/page/2/?s=mirror').kind, 'missing');
});

test('39.6 · a collection is one address per language, its pages count, and a word on it is a search', () => {
  const mine = R.tablesOf([
    { kind: 'collection', lang: 'en', id: 11, path: '/collection/boho-under-1000/' },
    { kind: 'collection', lang: 'ar', id: 11, path: '/ar/collection/boho-taht-1000/' },
    { kind: 'product', lang: 'en', id: 900, path: '/product/a-lamp/' },
  ], []);
  const at = (path) => plain(R.route(path, mine));
  assert.deepEqual([at('/collection/boho-under-1000/').kind, at('/collection/boho-under-1000/').lang], ['collection', 'en']);
  assert.deepEqual([at('/ar/collection/boho-taht-1000/').kind, at('/ar/collection/boho-taht-1000/').lang],
    ['collection', 'ar']);
  // a collection is a list: its second page is the second page, not a missing address
  const two = at('/collection/boho-under-1000/page/2/');
  assert.equal(two.kind, 'collection');
  assert.equal(two.page, 2);
  // and a word asked on it is a search, the same as on a category
  assert.equal(at('/collection/boho-under-1000/?s=lamp').kind, 'search');
});
