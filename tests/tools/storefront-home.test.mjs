// The home page of the old site as data (package SF-009): every link opens a page of the new site, every picture
// names files that exist by the shape WordPress gives them, and a block carries its words put right with what the
// site says today beside them. The file is written by tools/storefront/home.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { langOf, readFile, readRedirects } from '../../tools/storefront/links-core.mjs';
import { BANNER, BEST, blocksOf, cardOf, pictureOf, SAID, SLIPS } from '../../tools/storefront/home.mjs';
import { textOf } from '../../tools/storefront/shell.mjs';
import { readTitles } from '../../tools/storefront/titles.mjs';

const read = (f) => readFileSync(new URL('../../tests/fixtures/' + f, import.meta.url), 'utf8'),
  SITE = 'https://ibtekr.club';
const text = read('home-2026-12.json'),
  d = JSON.parse(text),
  { rows } = readFile(read('urls-2026-12.txt')),
  sent = new Set(readRedirects(read('redirects-2026-12.txt')).map((r) => r.from)),
  empty = new Set(readTitles(read('titles-2026-12.txt')).filter((r) => r.found === 0).map((r) => r.path));
const walk = (v, see, key = '') => {
  see(v, key);
  if (Array.isArray(v)) v.forEach((x) => walk(x, see, key));
  else if (v && typeof v === 'object') { for (const [k, x] of Object.entries(v)) walk(x, see, k); }
};

test('ten blocks in both languages, in the order of the page, each with what it draws', () => {
  assert.equal(text, textOf(d) + '\n');
  const kinds = ['banner', 'tiles', 'make', 'products', 'brands', 'story', 'products', 'club', 'posts', 'photos'];
  for (const lang of ['en', 'ar']) {
    const b = d.blocks[lang], [banner, tiles, make, best, brands, story, own, club, posts, photos] = b;
    assert.deepEqual(b.map((x) => x.kind), kinds);
    assert.deepEqual(b.filter((x) => x.on).map((x) => [x.kind, x.on]), [['photos', 'wide']]);
    assert.ok(banner.slides.every((s) => s.label && s.wide.src !== s.phone.src));
    assert.equal(tiles.tiles.length, 8);
    assert.equal(make.cards.length, 2);
    assert.equal(best.lists.length, 4);
    assert.ok(brands.logos.length >= 10 && brands.logos.every((l) => l.label));
    assert.equal(own.lists.length, 1);
    assert.ok(
      story.words.length && club.lines.length === 3 && club.lines.flat().some((x) => x.gold) &&
        club.lines.flat().some((x) => x.pic),
    );
    assert.equal(posts.items.length, 3);
    assert.equal(photos.pics.length, 6);
    for (const x of posts.items) {
      assert.match(x.date, /^20\d\d-\d\d-\d\d$/);
      assert.ok(x.topic.label && x.topic.to);
    }
    for (const x of b) {
      for (const k of ['title', 'kicker', 'button']) if (k in x) assert.ok(x[k].trim(), `${x.kind}: ${k}`);
    }
  }
  assert.deepEqual(
    d.blocks.en.map((b) => Object.keys(b).filter((k) => k !== 'was').sort()),
    d.blocks.ar.map((b) => Object.keys(b).filter((k) => k !== 'was').sort()),
    'one shape, two languages',
  );
});

test('every link is a page of the link file that has something in it, in the language of its page; the pictures of Instagram go to Instagram', () => {
  const open = new Map(rows.map((r) => [r.path, r]));
  let n = 0;
  for (const lang of ['en', 'ar']) {
    walk(d.blocks[lang], (v, k) => {
      if (!['to', 'path'].includes(k) || typeof v !== 'string') return;
      n += 1;
      if (/^https:\/\/www\.instagram\.com\/[\w.]+\/$/.test(v)) return;
      assert.equal(open.get(v)?.status, 200, `${lang}: ${v}`);
      assert.ok(!sent.has(v) && !empty.has(v), v);
      const r = open.get(v);
      assert.ok(langOf(v) === lang || r.lang === lang || r.kind === 'product', `${lang}: ${v}`);
    });
  }
  assert.ok(n > 150, `${n} links`);
  assert.deepEqual(
    d.gone.map((g) => g.split('=').at(-1)),
    ['la-cadena', 'tbs', 'tbs', 'khoyot'],
    'four brands with nothing to sell are left out',
  );
});

test('a picture is its original and the smaller files beside it: its own size first, the others of the same shape', () => {
  // a name that carries a size is allowed alone: the page shows that one file and never names its original
  const pics = [];
  walk(d.blocks, (v) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && ('set' in v || 'src' in v)) pics.push(v);
  });
  assert.ok(pics.length > 150);
  for (const p of pics) {
    const src = p.src ?? p.image, [own, ...rest] = p.set.split(' ').map((s) => s.split('x').map(Number));
    assert.ok(
      src.startsWith(`${SITE}/wp-content/uploads/`) && /\.(webp|png|jpe?g)$/.test(src) &&
        (!/-\d+x\d+\.\w+$/.test(src) || !rest.length),
      src,
    );
    assert.ok(own.every((x) => x > 0));
    for (const [w, h] of rest) {
      assert.ok(w < own[0], `${src}: ${w}`);
      assert.ok(Math.abs(w / h - own[0] / own[1]) < 0.04 || w < 100, `${src}: ${w}x${h}`);
    }
  }
  assert.deepEqual(
    pictureOf({
      src: 'https://a/b-400x171.webp',
      set:
        'https://a/b-400x171.webp 400w, https://a/b.webp 1800w, https://a/b-150x150.webp 150w, https://a/b-medium.webp 768w',
      w: 400,
      h: 171,
    }),
    { src: 'https://a/b.webp', set: '1800x770 400x171' },
  );
  assert.deepEqual(pictureOf({ src: 'https://a/b.png', set: null, w: 60, h: 60 }), {
    src: 'https://a/b.png',
    set: '60x60',
  });
});

test("the best sellers are the shop's own lists of them, the most sold first, and a card says nothing a visitor may not know", () => {
  const keys = ['choose', 'custom', 'id', 'image', 'name', 'off', 'path', 'price', 'set', 'stock', 'to', 'was'];
  for (const lang of ['en', 'ar']) {
    const best = d.blocks[lang][3];
    best.lists.forEach((l, i) => {
      const r = rows.find((x) => x.path === l.to);
      assert.ok(l.to.endsWith(`/best-seller/${BEST[lang][i]}/`));
      assert.deepEqual(l.ask, { kind: 'category', id: r.id, sort: 'popular', per: 8 });
    });
    assert.equal(d.blocks[lang][6].lists[0].ask.kind, 'brand');
    for (const c of d.blocks[lang].filter((b) => b.lists).flatMap((b) => b.lists).flatMap((l) => l.items)) {
      assert.ok(Object.keys(c).every((k) => keys.includes(k)), Object.keys(c).join());
      assert.ok(c.id && c.name && c.price > 0, c.name);
      if (c.was) {
        assert.ok(c.was > c.price);
        assert.ok(Math.abs(c.off - Math.round((1 - c.price / c.was) * 100)) <= 1, `${c.name}: ${c.off}`);
      }
      if (c.to) assert.ok(c.to > c.price);
    }
    for (const l of d.blocks[lang].flatMap((b) => b.lists ?? [])) {
      assert.equal(l.items.length, 8);
      assert.equal(new Set(l.items.map((c) => c.id)).size, 8);
    }
  }
  assert.deepEqual(
    cardOf({
      id: 1,
      href: 'https://ibtekr.club/product/a/',
      name: 'A',
      pic: { src: 'https://a/b.png', set: null, w: 7, h: 8 },
      price: 5,
      to: null,
      was: null,
      off: null,
      choose: false,
      stock: true,
    }),
    {
      id: 1,
      path: '/product/a/',
      name: 'A',
      image: 'https://a/b.png',
      set: '7x8',
      price: 5,
      choose: false,
      custom: false,
      stock: true,
    },
  );
});

test("the words are the page's own, put right, and what it says today is kept beside them", () => {
  const now = [],
    today = (
      v,
    ) => (Array.isArray(v) ? v.map(today) : v && typeof v === 'object'
      ? Object.fromEntries(
        Object.entries(v).filter(([k, x]) => k !== 'was' || typeof x === 'number').map(([k, x]) => [k, today(x)]),
      )
      : v),
    said = today(d.blocks);
  walk(said, (v, k) => {
    if (
      typeof v === 'string' &&
      ['title', 'kicker', 'label', 'words', 'button', 'heading', 'quote', 'text', 'name'].includes(k)
    ) now.push(v);
  });
  const was = [];
  for (const lang of ['en', 'ar']) {
    for (const b of d.blocks[lang]) {
      walk(b.was ?? {}, (v) => {
        if (typeof v === 'string') was.push(v);
      });
    }
  }
  assert.ok(was.length > 10);
  const wrong = Object.entries(SAID).filter(([a, b]) => a !== b).map(([a]) => a), kept = JSON.stringify(said);
  for (const w of wrong) assert.ok(!kept.includes(JSON.stringify(w)), `still said: ${w}`);
  for (const [a] of SLIPS) assert.ok(!kept.includes(a), a);
  assert.ok(now.every((t) => !/\u0640|\s{2}/.test(t)), 'no stretched letter');
  for (const [to, label] of Object.entries(BANNER)) {
    assert.ok(d.blocks.en.concat(d.blocks.ar).some((b) => b.slides?.some((s) => s.to === to && s.label === label)), to);
  }
  assert.throws(
    () => blocksOf([{ kind: 'unknown', widgets: ['x'] }], { lang: 'en', opens: () => null, rows: rows }),
    /nobody knows/,
  );
});
