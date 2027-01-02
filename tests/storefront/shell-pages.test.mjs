// SF-008 · test v3 · on b16bfc7f · 2026-12-29 · its place in the repository: tests/storefront/shell-pages.test.mjs
// The shell, the acceptance test: whole pages asked of storefront/worker.js as a browser and Google ask for them,
// with the data given by the test. Held to tests/fixtures/shell-2026-12.json (the menus and the heads of the old
// site) and to the link file. How it looks and what a finger does to it is the browser's test:
// tests/e2e/storefront-shell.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { existsSync, readFileSync } from 'node:fs';
import worker from '../../storefront/worker.js';

const at = (f) => new URL('../../' + f, import.meta.url), text = (f) => readFileSync(at(f), 'utf8');
const old = JSON.parse(text('tests/fixtures/shell-2026-12.json')), SITE = old.site;
const table = (f) => text(f).split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('\t'));
const rows = table('tests/fixtures/urls-2026-12.txt').map(([status, kind, lang, id, , path, to, name]) => ({
  kind,
  lang,
  id: Number(id) || null,
  path,
  guest: status === '302' ? to : null,
  name: name || null,
}));
const redirects = table('tests/fixtures/redirects-2026-12.txt').map(([from, to]) => ({ from, to }));
const opens = new Set(rows.map((r) => r.path)),
  sent = new Set(redirects.map((r) => r.from)),
  path = (u) => (u ? u.replace(SITE, '') : null);
const headAt = (kind, lang) => old.heads.find((h) => h.kind === kind && h.lang === lang),
  other = (h) => path(h.hreflang?.[h.lang === 'ar' ? 'en' : 'ar']);

/** What the Worker reads, by the three names of the contract. `more` changes one page or the site's own lines. */
function envOf({ page = {}, site = {}, fail = [] } = {}) {
  const calls = [];
  const env = {
    SITE,
    calls,
    async read(name, args = {}) {
      calls.push(name);
      if (fail.includes(name)) throw new Error('secret-host.example refused the key 123');
      if (name === 'sf_links') return { rows, redirects };
      if (name === 'sf_site') {
        return { ...old.menus[args.lang], verify: old.verify, theme: old.theme, icon: old.icon, ...site };
      }
      if (name === 'sf_list') return emptyListOf(args);
      // SF-011: the product page is built — this fake has no product, so it answers with nothing at all
      if (name === 'sf_product') return null;
      if (name === 'sf_page') {
        const h = old.heads.find((x) => x.path === args.path);
        return h
          ? {
            title: h.title,
            description: h.description,
            heading: h.h1[0] ?? h.title,
            html: '<p>the words of the page</p>',
            image: null,
            other: other(h),
            index: !/noindex/.test(h.robots),
            ...page,
          }
          : null;
      }
      throw new Error('nobody defined ' + name);
    },
    ASSETS: {
      async fetch(req) {
        const f = 'storefront/public' + new URL(req.url).pathname;
        return existsSync(at(f))
          ? new Response(readFileSync(at(f)), {
            headers: {
              'content-type': /\.css$/.test(f)
                ? 'text/css'
                : /\.js$/.test(f)
                ? 'text/javascript'
                : /\.svg$/.test(f)
                ? 'image/svg+xml'
                : 'font/woff2',
            },
          })
          : new Response('', { status: 404 });
      },
    },
  };
  return env;
}
const ask = async (p, env = envOf(), init = {}) => {
  const r = await worker.fetch(new Request(SITE + p, { redirect: 'manual', ...init }), env);
  return {
    status: r.status,
    h: r.headers,
    to: r.headers.get('location')?.replace(SITE, '') ?? null,
    html: await r.text(),
  };
};

// ---- a page read without a browser ----
const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const said = (s) =>
  String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(
      /&(amp|lt|gt|quot|apos|nbsp);/g,
      (_, e) => CODES[e],
    ).replace(/\s+/g, ' ').trim();
const attrs = (s) =>
  Object.fromEntries(
    [...s.matchAll(/([a-z][\w:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/gi)].map((
      m,
    ) => [m[1].toLowerCase(), said(m[2] ?? m[3] ?? m[4] ?? '')]),
  );
const tags = (html, name) =>
  [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>(?:([\\s\\S]*?)</${name}>)?`, 'gi'))].map((m) => ({
    a: attrs(m[1]),
    text: said((m[2] ?? '').replace(/<(svg|style)\b[\s\S]*?<\/\1>/gi, ' ')),
    raw: m[2] ?? '',
  }));
const voids = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, 'gi'))].map((m) => attrs(m[1]));
const metaOf = (html, key) =>
    voids(html, 'meta').filter((m) => m.name === key || m.property === key).map((m) => m.content),
  linkOf = (html, rel) => voids(html, 'link').filter((l) => l.rel === rel);
const headOf = (html) => ({
  root: attrs(html.match(/<html\b([^>]*)>/i)?.[1] ?? ''),
  titles: tags(html.split(/<\/head>/i)[0], 'title').map((t) => t.text),
  canonical: linkOf(html, 'canonical').map((l) => l.href),
  hreflang: Object.fromEntries(linkOf(html, 'alternate').filter((l) => l.hreflang).map((l) => [l.hreflang, l.href])),
  h1: tags(html, 'h1').map((h) => h.text),
});
const BUILT = [
  headAt('home', 'en'),
  headAt('home', 'ar'),
  headAt('page', 'en'),
  headAt('page', 'ar'),
  headAt('page of a style', 'en'),
  headAt('page of a style', 'ar'),
];
const leaf = (list) => list.filter((x, i) => !(list[i + 1]?.d > x.d));

test('the head: what Google and a shared link read today, of the page itself and in its own language', async () => {
  for (const h of BUILT) {
    const r = await ask(h.path), g = headOf(r.html), say = `${h.kind} ${h.lang}`;
    assert.equal(r.status, 200, say);
    assert.match(r.h.get('content-type'), /^text\/html;\s*charset=utf-8$/i);
    assert.match(r.html, /^<!doctype html>/i);
    assert.deepEqual([g.root.lang, g.root.dir], h.lang === 'ar' ? ['ar', 'rtl'] : ['en', 'ltr'], say);
    assert.deepEqual([g.titles, metaOf(r.html, 'description'), g.canonical, g.hreflang], [
      [said(h.title)],
      [said(h.description)],
      [SITE + h.path],
      h.hreflang,
    ], say);
    assert.ok(!metaOf(r.html, 'robots').some((x) => /noindex/.test(x)), say);
    assert.match(
      metaOf(r.html, 'robots').join(),
      /max-image-preview:large/,
      'as today: Google may show its picture large',
    );
    assert.equal(g.h1.length, 1, `${say}: ${g.h1.length} h1`);
    assert.ok(g.h1[0]);
    assert.deepEqual(
      ['og:title', 'og:description', 'og:url', 'og:locale', 'og:site_name'].map((k) => metaOf(r.html, k)[0]),
      [said(h.title), said(h.description), SITE + h.path, h.lang === 'ar' ? 'ar_AR' : 'en_US', 'Ibtekr club'],
      say,
    );
    assert.deepEqual([metaOf(r.html, 'google-site-verification'), metaOf(r.html, 'viewport').length], [
      [old.verify],
      1,
    ]);
    assert.doesNotMatch(metaOf(r.html, 'viewport')[0], /user-scalable|maximum-scale/, 'a visitor may enlarge the page');
  }
});

test("the structured data: the shop and its search, whole, and nobody's account", async () => {
  for (const h of BUILT) {
    const { html } = await ask(h.path),
      nodes = tags(html, 'script').filter((s) => s.a.type === 'application/ld+json').flatMap((s) => {
        const j = JSON.parse(s.raw);
        return j['@graph'] ?? [j].flat();
      }),
      one = (t) => nodes.find((n) => [n['@type']].flat().includes(t));
    assert.ok(one('Organization')?.name && one('Organization').url && one('Organization').logo);
    assert.ok(one('Organization').sameAs?.length === 5, 'the five social pages');
    assert.deepEqual([one('WebPage')?.url, one('WebPage')?.name, one('WebPage')?.inLanguage], [
      SITE + h.path,
      h.title,
      h.lang,
    ], `${h.kind} ${h.lang}`);
    assert.match(JSON.stringify(one('WebSite')?.potentialAction ?? ''), /SearchAction.*\?s=\{search_term_string\}/);
    assert.doesNotMatch(JSON.stringify(nodes), /"Person"|\/author\/|\{sku|legalName/);
  }
});

test('the menus: every line of both languages, in its order, by its own address', async () => {
  for (const lang of ['en', 'ar']) {
    const { html } = await ask(headAt('page', lang).path),
      m = old.menus[lang],
      all = tags(html, 'a').map((x) => [
        x.text || x.a['aria-label'] || voids(x.raw, 'img').map((i) => i.alt).join(' '),
        x.a.href,
      ]);
    const missing = (list) => {
      let from = 0;
      return list.filter((x) => {
        const i = all.findIndex((y, k) => k >= from && y[1] === x.to && y[0].includes(x.label));
        if (i < 0) return true;
        from = i + 1;
        return false;
      }).map((x) => `${x.label} → ${x.to}`);
    };
    const turn = (x) => /^(English|العربية)$/.test(x.label);
    for (const k of ['top', 'nav', 'member', 'bottom', 'posts']) {
      assert.deepEqual(missing(leaf(m[k])), [], `${lang}: ${k}`);
    }
    // a line of the drawer is a link, or opens its list where it stands with the page's own link in it
    const openers = [...tags(html, 'button'), ...tags(html, 'summary')].map((b) => b.text);
    assert.deepEqual(
      m.drawer.filter((x) =>
        !turn(x) &&
        !all.some((y) => y[1] === x.to && (y[0].includes(x.label) || openers.some((o) => o.includes(x.label))))
      ).map((x) => x.label),
      [],
      `${lang}: drawer`,
    );
    for (const l of m.lists) {
      assert.deepEqual(missing(l.links), [], `${lang}: ${l.title}`);
      assert.ok(said(html).includes(l.title));
    }
    // a line with a list under it may open by a button; its own page still has a link
    for (const x of m.nav) assert.ok(all.some((y) => y[1] === x.to), `${lang}: nothing opens ${x.to}`);
    for (const s of m.social) {
      assert.equal(all.filter((y) => y[1] === s.to).length, 1, `${s.label}: once, in the footer`);
    }
    for (const t of [m.offer.text, m.offer.code, m.tagline, m.said]) assert.ok(said(html).includes(t), t);
    assert.deepEqual(
      all.filter((y) => !y[0]),
      [],
      'a link with a picture only says where it goes (alt, or aria-label)',
    );
  }
});

test('no link of a page leads to an old address, to nothing, or to a script', async () => {
  for (const p of [...BUILT.map((h) => h.path), '/there-is-no-such-page/', '/ar/there-is-no-such-page/']) {
    const { html } = await ask(p);
    const inside = tags(html, 'a').map((x) => x.a.href).filter((x) =>
      !/^https:\/\/(www\.(facebook|instagram|youtube|linkedin|tiktok)\.com|wa\.me)\//.test(x) &&
      !/^(#.+|tel:\+?\d+|mailto:.+)$/.test(x)
    );
    assert.deepEqual(inside.map((x) => path(x)).filter((x) => !opens.has(x) || sent.has(x)), [], p);
    for (const f of tags(html, 'form')) {
      assert.ok(
        ['/', '/ar/'].includes(path(f.a.action)) && voids(f.raw, 'input').some((i) => i.name === 's'),
        'the search asks the page the old one asked',
      );
    }
  }
});

test("the other language is the same page in it; a page that has none leads to that language's home", async () => {
  const turn = async (
    p,
    env,
  ) => [
    ...new Set(
      tags((await ask(p, env)).html, 'a').filter((x) => x.a.hreflang).map((x) => `${x.a.hreflang} ${path(x.a.href)}`),
    ),
  ];
  assert.deepEqual(await turn('/delivery-and-return/'), ['ar /ar/delivery-and-return/']);
  assert.deepEqual(await turn('/ar/delivery-and-return/'), ['en /delivery-and-return/']);
  assert.deepEqual(await turn('/rustic/', envOf({ page: { other: null } })), ['ar /ar/']);
  assert.deepEqual(
    headOf((await ask('/rustic/', envOf({ page: { other: null } }))).html).hreflang,
    {},
    'hreflang names a page that opens, or nothing',
  );
  const lost = envOf({ page: { other: '/ar/there-is-no-such-page/' } });
  assert.deepEqual(await turn('/rustic/', lost), ['ar /ar/'], 'the twin is a draft: its address is in no list');
  assert.deepEqual(headOf((await ask('/rustic/', lost)).html).hreflang, {});
});

test("an old address is one redirect, a page of a guest is a 302 nobody keeps, and what is not there is a 404 in the page's language", async () => {
  for (
    const [from, to] of [
      ['/about-us', '/about-us/'],
      ['/product-category/macrame/Wall-Hanger/?utm_source=x', '/product-category/decor/wall-hanger/?utm_source=x'],
      ['/help-centre/', '/help-center/'],
      ['/ar/membership/', redirects.find((r) => r.from === '/ar/membership/').to],
    ]
  ) {
    const r = await ask(from);
    assert.deepEqual([r.status, r.to], [301, to]);
    assert.match(r.h.get('cloudflare-cdn-cache-control') ?? '', /^public, max-age=[1-9]/, 'kept at the edge');
  }
  const g = await ask('/checkout/');
  assert.deepEqual([g.status, g.to], [200, null], 'SF-018: the checkout answers, it no longer sends the visitor back');
  assert.match(g.h.get('cache-control'), /no-store/);
  assert.match(g.html, /data-sf-checkout/, 'the checkout is the page the script fills');
  const thanks = await ask('/checkout/order-received/10148/');
  assert.equal(thanks.status, 200, 'SF-018: the thanks page answers for one order');
  assert.equal(thanks.h.get('referrer-policy'), 'no-referrer', '18.7: the token after the # never travels');
  assert.match(thanks.h.get('cache-control'), /no-store/);
  assert.match(thanks.html, /data-sf-thanks/, 'the thanks page is the page the script fills');
  // SF-019: the login screen answers in both languages, keeps nothing, and is never indexed
  for (const path of ['/login/', '/ar/login/']) {
    const login = await ask(path);
    assert.equal(login.status, 200, 'the login screen answers: ' + path);
    assert.match(login.h.get('cache-control'), /no-store/);
    assert.match(login.html, /data-sf-login/, 'the login screen is the page the script fills');
    assert.match(metaOf(login.html, 'robots').join(), /noindex/, 'a login screen is never indexed');
  }
  for (const lang of ['en', 'ar']) {
    const r = await ask(headAt('missing', lang).path), h = headOf(r.html);
    assert.equal(r.status, 404);
    assert.deepEqual([h.root.lang, h.canonical, h.hreflang, h.h1.length], [lang, [], {}, 1]);
    assert.match(metaOf(r.html, 'robots').join(), /noindex/);
    assert.equal(/[\u0600-\u06ff]/.test(h.h1[0]), lang === 'ar');
    assert.ok(tags(r.html, 'form').length);
    assert.ok(tags(r.html, 'a').some((x) => x.a.href === (lang === 'ar' ? '/ar/shop/' : '/shop/')));
  }
});

test('a page closed to Google stays closed, and a kind of page that is not built yet opens inside the shell and waits', async () => {
  // SF-036: the account is built now, so it is not in this list; the cart still is
  for (const kind of ['cart']) {
    for (const lang of ['en', 'ar']) {
      const r = await ask(headAt(kind, lang).path), g = headOf(r.html);
      assert.equal(r.status, 200, kind);
      assert.match(metaOf(r.html, 'robots').join(), /noindex/, `${kind} ${lang}`);
      assert.deepEqual([g.canonical, g.hreflang, g.h1.length], [[], {}, 1], `${kind} ${lang}`);
    }
  }
  // the product page is built now: with no answer from the catalogue it is the page that is not there, not a wait
  const gone = rows.find((r) => r.kind === 'product' && r.lang === 'ar');
  const missing = await ask(gone.path);
  assert.equal(missing.status, 404, 'product with no answer');
  // a topic the shop gathered into another one answers 301 by decision (SF-013 §3): the wait is for the others
  const sent = new Set(redirects.map((one) => one.from));
  // a topic is a blog page now (SF-013): with no answer from the catalogue the page waits rather than showing a blog
  // that says nothing — the same wait the shell gives any page whose data has not come yet
  for (const kind of ['topic']) {
    const row = rows.find((r) => r.kind === kind && r.lang === 'ar' && !sent.has(r.path));
    const r = await ask(row.path);
    assert.equal(r.status, 503, kind);
  }
});

test('words are words: nothing written in a title, a menu or an offer becomes a part of the page', async () => {
  // as a name typed in the dashboard might be
  const evil = '</script><script>alert(1)</script><img src=x onerror=alert(2)>"\'& <b>';
  const { html } = await ask(
    '/rustic/',
    envOf({
      page: { title: evil, heading: evil, description: evil },
      site: {
        tagline: evil,
        said: evil,
        offer: { text: evil, code: evil },
        top: [{ d: 0, label: evil, to: '/contact-us/' }],
      },
    }),
  );
  assert.doesNotMatch(html, /<script>alert|<img src=x|<b>/);
  assert.equal(headOf(html).titles[0].replace(/\s/g, ''), evil.replace(/<[^>]*>/g, (t) => t).replace(/\s/g, ''));
  assert.equal(headOf(html).h1.length, 1);
  for (const s of tags(html, 'script').filter((x) => /ld\+json/.test(x.a.type ?? ''))) JSON.parse(s.raw);
});

test('the data is asked for once, not with every page; when it does not answer the visitor is told, and nothing else is', async () => {
  const env = envOf();
  for (const p of ['/', '/about-us', '/delivery-and-return/', '/rustic/', '/nowhere/', '/shop/']) await ask(p, env);
  assert.equal(env.calls.filter((c) => c === 'sf_links').length, 1);
  assert.equal(env.calls.filter((c) => c === 'sf_site').length, 1);
  assert.ok(env.calls.filter((c) => c === 'sf_page').length <= 3, env.calls.join());
  for (const fail of [['sf_links'], ['sf_site'], ['sf_page']]) {
    for (const lang of ['en', 'ar']) {
      const r = await ask(headAt('page', lang).path, envOf({ fail }));
      assert.equal(r.status, 503, `${fail} ${lang}`);
      assert.ok(Number(r.h.get('retry-after')) > 0);
      assert.match(r.h.get('cache-control'), /no-store/);
      assert.equal(headOf(r.html).root.lang, lang);
      assert.doesNotMatch(r.html, /secret-host|123|Error|at .*\.js/);
    }
  }
  const fail = ['sf_links', 'sf_site'], later = envOf({ fail });
  await ask('/', later);
  fail.length = 0;
  assert.equal((await ask('/', later)).status, 200, 'a refusal is not kept');
});

test('what was read is good for a minute; then it is read again, and while the data does not answer the shop goes on with what it has', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T08:00:00Z') });
  const fail = [], env = envOf({ fail }), times = (n) => env.calls.filter((c) => c === n).length;
  await ask('/', env);
  t.mock.timers.tick(50 * 1000);
  await ask('/', env);
  assert.deepEqual([times('sf_links'), times('sf_site')], [1, 1], 'after fifty seconds');
  t.mock.timers.tick(20 * 1000);
  await ask('/', env);
  assert.deepEqual([times('sf_links'), times('sf_site')], [2, 2], 'after seventy');
  fail.push('sf_links', 'sf_site');
  t.mock.timers.tick(6 * 60 * 1000);
  const r = await ask('/', env);
  assert.equal(r.status, 200, 'the links and the menus it has are better than a closed shop');
  assert.ok(tags(r.html, 'a').some((x) => x.a.href === '/shop/'));
});

test('with no env.read the Worker asks Supabase itself, by the same three names — and once, not with every visit', async () => {
  const asked = [], say = { down: false }, site = envOf(), real = globalThis.fetch;
  globalThis.fetch = async (to, init) => {
    const q = new Request(to, init), name = new URL(q.url).pathname.replace('/rest/v1/rpc/', '');
    asked.push({
      name,
      url: q.url,
      method: q.method,
      key: q.headers.get('apikey'),
      type: q.headers.get('content-type'),
      args: await q.json(),
    });
    return say.down
      ? new Response('{"message":"secret-host.example: relation is gone"}', { status: 500 })
      : Response.json(await site.read(name, asked.at(-1).args));
  };
  try {
    const env = () => ({
        SITE,
        SUPABASE_URL: 'https://db.example',
        SUPABASE_ANON_KEY: 'the-public-key',
        ASSETS: site.ASSETS,
      }),
      of = (n) => asked.filter((a) => a.name === n); // a visit may bring an `env` of its own: the values are the same
    say.down = true;
    const shut = await ask('/', env());
    assert.equal(shut.status, 503);
    assert.doesNotMatch(shut.html, /secret-host|relation|500/);
    say.down = false;
    asked.length = 0;
    for (const p of ['/', '/delivery-and-return/', '/', '/ar/', '/there-is-no-such-page/']) await ask(p, env());
    assert.deepEqual(
      [of('sf_links').length, of('sf_site').map((a) => a.args.lang).sort()],
      [1, ['ar', 'en']],
      'the door is one for every visit, and so is what it keeps',
    );
    for (const a of asked) {
      assert.deepEqual([a.url, a.method, a.key, /^application\/json/.test(a.type)], [
        `https://db.example/rest/v1/rpc/${a.name}`,
        'POST',
        'the-public-key',
        true,
      ]);
    }
    assert.deepEqual(of('sf_page')[0].args, { path: '/' });
  } finally {
    globalThis.fetch = real;
  }
});

test('it is asked for politely: HEAD is the page without its words, anything but a read is refused, a public page may be kept at the edge', async () => {
  const h = await ask('/delivery-and-return/', envOf(), { method: 'HEAD' });
  assert.deepEqual([h.status, h.html], [200, '']);
  assert.equal((await ask('/', envOf(), { method: 'POST', body: 'x' })).status, 405);
  const r = await ask('/');
  assert.match(r.h.get('cache-control'), /^public, max-age=\d+$/);
  assert.match(
    r.h.get('cloudflare-cdn-cache-control'),
    /^public, max-age=[1-9]\d*, stale-while-revalidate=[1-9]\d*, stale-if-error=[1-9]\d*$/,
    'an old page is given while the new one is read, and while the data is down: s-maxage would forbid both',
  );
  assert.equal(r.h.get('set-cookie'), null);
  assert.equal(r.h.get('x-content-type-options'), 'nosniff');
  assert.ok(r.h.get('referrer-policy'));
});

test('light, and all of it ours: no other host, no script written in the page, one style sheet for both directions', async () => {
  const env = envOf(),
    kb = (b) => gzipSync(b).length / 1024,
    own = (u) => {
      assert.match(
        u,
        /^\/_sf\/[\w-]+\.[0-9a-f]{8,}\.(css|js|woff2|svg|webp)$/,
        `${u}: ours, and its name changes with its content`,
      );
      return u;
    };
  const get = async (u) => {
    const r = await worker.fetch(new Request(SITE + u), env);
    assert.equal(r.status, 200, u);
    assert.match(r.headers.get('cache-control'), /immutable/, u);
    return Buffer.from(await r.arrayBuffer());
  };
  for (const p of ['/', '/ar/']) {
    const { html } = await ask(p, env),
      css = linkOf(html, 'stylesheet').map((l) => own(l.href)),
      scripts = tags(html, 'script'),
      js = scripts.filter((s) => s.a.src).map((s) => own(s.a.src));
    assert.deepEqual(
      scripts.filter((s) => !s.a.src && s.a.type !== 'application/ld+json'),
      [],
      'a script in the page itself',
    );
    assert.doesNotMatch(html, /<[a-z][^>]*\son[a-z]+\s*=/i);
    assert.doesNotMatch(html, /<style\b/i);
    for (const i of voids(html, 'img')) {
      assert.ok(/^\/_sf\//.test(i.src) || i.src.startsWith(SITE + '/wp-content/uploads/'), i.src);
      assert.ok(i.width && i.height && 'alt' in i, `${i.src}: its place is kept, and it says what it is`);
    }
    const sheets = (await Promise.all(css.map(get))).map(String),
      sheet = sheets.join('\n'),
      fonts = [
        ...new Set(
          [...sheet.matchAll(/url\((["']?)([^)"']+)\1\)/g)].map((m) => m[2]).filter((u) => !u.startsWith('data:')).map((
            u,
          ) => own(u.startsWith('/') ? u : '/_sf/' + u.replace(/^\.\//, ''))),
        ),
      ].filter((u) => u.endsWith('woff2'));
    assert.ok(kb(html) <= 25, `html ${kb(html)}`);
    assert.ok(sheets.reduce((n, s) => n + kb(s), 0) <= 25, 'css');
    assert.ok((await Promise.all(js.map(get))).reduce((n, s) => n + kb(s), 0) <= 15, 'js');
    const weigh = (await Promise.all(fonts.map(get))).reduce((n, b) => n + b.length / 1024, 0);
    assert.ok(fonts.length > 0 && weigh <= 60, `the fonts weigh ${Math.round(weigh)} KB`);
    assert.match(sheet, /font-display:\s*swap/);
    const sides = sheet.replace(/\/\*[\s\S]*?\*\//g, '').match(
      /(?:margin|padding|border)-(?:left|right)\b|[;{]\s*(?:left|right)\s*:|text-align\s*:\s*(?:left|right)|float\s*:/g,
    );
    assert.equal(sides, null, 'start and end, not left and right');
  }
});

test('a page closed to Google is open to its visitor: its words are in it', async () => {
  for (const p of ['/rustic/', '/ar/rustic/']) {
    const r = await ask(p, envOf({ page: { index: false } }));
    assert.equal(r.status, 200);
    assert.match(metaOf(r.html, 'robots').join(), /noindex/);
    assert.ok(r.html.includes('<p>the words of the page</p>'), p);
    assert.doesNotMatch(r.html, /still being built|لسه بتتبني/i);
  }
});



test('the list of addresses is put in order once, not with every visit', async () => {
  let read = 0;
  const env = envOf(),
    real = env.read,
    list = rows.map((r) => ({ ...r })),
    at = list.findIndex((r) => r.kind === 'product'),
    path = list[at].path;
  Object.defineProperty(list[at], 'path', {
    enumerable: true,
    get() {
      read += 1;
      return path;
    },
  });
  env.read = async (name, args) => (name === 'sf_links' ? { rows: list, redirects } : real.call(env, name, args));
  await ask('/', env);
  const first = read;
  assert.ok(first > 0);
  for (const p of ['/', '/ar/', '/delivery-and-return/', '/about-us', '/', '/']) await ask(p, env);
  assert.equal(read, first, '7,178 rows are read again with every visit');
});

test("the head has the shop's icon, the page's picture when it has one, and the way to it from the home", async () => {
  for (const lang of ['en', 'ar']) {
    const home = lang === 'ar' ? '/ar/' : '/',
      h = headAt('page', lang),
      pic = SITE + '/wp-content/uploads/2026/04/a-picture.webp',
      r = await ask(h.path, envOf({ page: { image: pic } })),
      plain = await ask(home);
    for (const x of [r, plain]) {
      const icons = linkOf(x.html, 'icon').map((l) => l.href);
      assert.equal(icons.length, 1);
      assert.ok(/^\/_sf\/[\w-]+\.[0-9a-f]{8,}\.(svg|png|ico)$/.test(icons[0]) || icons[0] === old.icon, icons[0]);
    }
    assert.deepEqual([metaOf(r.html, 'og:image'), metaOf(plain.html, 'og:image')], [[pic], []]);
    const nodes = (x) =>
      tags(x.html, 'script').filter((s) => s.a.type === 'application/ld+json').flatMap((s) => {
        const j = JSON.parse(s.raw);
        return j['@graph'] ?? [j].flat();
      });
    const way = nodes(r).find((n) => n['@type'] === 'BreadcrumbList')?.itemListElement ?? [],
      url = (x) => (typeof x.item === 'string' ? x.item : x.item?.['@id']);
    assert.deepEqual([way.map(url), way.map((x) => x.position), way.at(-1)?.name ?? way.at(-1)?.item?.name], [
      [SITE + home, SITE + h.path],
      [1, 2],
      said(h.h1[0] ?? h.title),
    ]);
    assert.ok(!nodes(plain).some((n) => n['@type'] === 'BreadcrumbList'));
  }
});

test('ready for its place: a redirect stays on the host it was asked on, a file that is not there is not kept, and the edge is told to keep the rest', async () => {
  for (const p of ['/about-us', '/help-centre/']) {
    const r = await worker.fetch(new Request('https://preview.example' + p, { redirect: 'manual' }), envOf());
    assert.match(r.headers.get('location'), /^\/[^/]/, `${p}: on a trial address the old site must not open`);
  }
  const gone = await ask('/_sf/shell.0000000000.css');
  assert.equal(gone.status, 404);
  assert.doesNotMatch(
    gone.h.get('cache-control') ?? '',
    /immutable|max-age=[1-9]/,
    'a page of the version before would never find it again',
  );
  const kept = text('storefront/public/_headers').split(/\n(?=\S)/).find((b) => b.startsWith('/_sf/*'));
  assert.match(
    kept ?? '',
    /\n\s+cache-control:\s*public, max-age=31536000, immutable/i,
    'Cloudflare gives a file of `assets` without asking the Worker',
  );
  assert.match(
    text('wrangler.toml'),
    /\[cache\]\s*\n\s*enabled\s*=\s*true/,
    'without it nothing is kept in front of a Worker, whatever its headers say',
  );
});

test("the colours are the system's own, written once by the tool", async () => {
  const { html } = await ask('/'),
    css = (await Promise.all(
      linkOf(html, 'stylesheet').map(async (l) => (await worker.fetch(new Request(SITE + l.href), envOf())).text()),
    )).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, ''),
    six = (h) => (h.length < 6 ? [...h.slice(0, 3)].map((c) => c + c).join('') : h.slice(0, 6)).toLowerCase();
  const own = new Set(
      [...text('app/css/app.css').match(/:root\s*\{[\s\S]*?\}/)[0].matchAll(/#([0-9a-f]{3,8})\b/gi)].map((m) =>
        six(m[1])
      ).concat('ffffff', '000000'),
    ),
    used = new Set([...css.matchAll(/#([0-9a-f]{3,8})\b/gi)].map((m) => six(m[1])));
  assert.deepEqual([...used].filter((c) => !own.has(c)), []);
  assert.match(css, /--color-brand-default:\s*#005642/i);
  assert.match(css, /var\(--color-brand-default\)/);
});

// SF-036: these addresses are the account's own screen now, not the catalogue's page, so the page is not read at all —
// what a visitor types is still not a new read, and none of them is ever indexed
test("what comes after an address of the account is that screen: it opens, stays closed to Google, and reads no page", async () => {
  const env = envOf(), real = env.read, asked = [];
  env.read = (name, args) => {
    if (name === 'sf_page') asked.push(args.path);
    return real.call(env, name, args);
  };
  for (
    const p of [
      '/my-account/orders/',
      '/my-account/',
      '/my-account/edit-address/billing/',
      ...Array.from({ length: 30 }, (_, i) => `/my-account/view-order/${i}/`),
    ]
  ) {
    const r = await ask(p, env);
    assert.equal(r.status, 200, p);
    assert.match(metaOf(r.html, 'robots').join(), /noindex/, p);
  }
  assert.deepEqual(asked, [], 'the account screen reads no page of the catalogue, however it is typed');
});

test("a page runs the shop's own files and nothing else, whatever is written in it", async () => {
  for (
    const [p, env] of [['/', envOf()], ['/ar/cart/', envOf()], ['/nowhere/', envOf()], ['/about-us', envOf()], [
      '/',
      envOf({ fail: ['sf_links'] }),
    ]]
  ) {
    const rule = (await ask(p, env)).h.get('content-security-policy') ?? '';
    for (
      const part of [
        "default-src 'self'",
        "script-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ]
    ) assert.ok(rule.split(/;\s*/).includes(part), `${p}: ${part}`);
    assert.doesNotMatch(rule, /unsafe|\*/);
  }
});

test('a line typed in the dashboard is an address, or it leads nowhere: no script, no other kind, no other host by the back door', async () => {
  const line = (to) => ({ d: 0, label: 'typed', to }),
    menus = (to) => ({
      top: [line(to)],
      member: [line(to)],
      nav: [line(to)],
      drawer: [line(to)],
      bottom: [line(to)],
      lists: [{ title: 'typed', links: [line(to)] }],
      posts: [{ ...line(to), image: old.menus.en.posts[0].image }],
      social: [{ d: 0, label: 'Facebook', to }],
    });
  const led = async (to) =>
    tags((await ask('/rustic/', envOf({ site: menus(to) }))).html, 'a').filter((x) =>
      x.text === 'typed' || x.a['aria-label'] === 'Facebook'
    ).map((x) => x.a.href);
  for (
    const to of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'java\nscript:alert(1)',
      '\u0001javascript:alert(1)',
      'data:text/html,x',
      'vbscript:x',
      '//evil.example/',
      '/\\evil.example/',
    ]
  ) {
    const all = await led(to);
    assert.ok(all.length >= 8, `${all.length} lines`);
    assert.deepEqual([...new Set(all)], ['#'], JSON.stringify(to));
  }
  for (const to of ['/rustic/', '#top', 'https://www.facebook.com/ibtekr', 'tel:16000', 'mailto:shop@example.com']) {
    assert.deepEqual([...new Set(await led(to))], [to]);
  }
  assert.deepEqual(
    [[...new Set(await led(' /ar/a b/ '))], await led('')],
    [['/ar/a%20b/'], []],
    'a space is a part of an address; a line with none is not drawn',
  );
});
