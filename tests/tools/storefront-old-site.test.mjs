// The old site as it was measured (package storefront-0, outputs 2 and 3): the pictures and the numbers are whole,
// what needed a cart or an order was taken on the copy, that tool never writes to the live site, and nothing private
// is in any file of the package.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gridOf, isTracker, LANGS, matrix, plainError, SCREENS, WIDTHS } from '../../tools/storefront/pages.mjs';
import { FIVE, middle, missingOf, numbersOf, tapsOf } from '../../tools/storefront/perf.mjs';
import { GUEST, holdBack, refusal } from '../../tools/storefront/guest.mjs';
import { arabicNames, blindIn, fewIn, holds, linesOf, namedWith, textOf } from '../../tools/storefront/search.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), read = (f) => readFileSync(root + f, 'utf8');
const SHOTS = 'docs/storefront/old-site/';

test('the matrix: the six screens of the package and the empty cart, three widths, two languages', () => {
  const m = matrix();
  assert.equal(m.length, 42);
  assert.equal(new Set(m.map((x) => x.file)).size, 42);
  assert.deepEqual([SCREENS.length, WIDTHS, LANGS], [7, [390, 820, 1440], ['ar', 'en']]);
  assert.deepEqual(SCREENS.filter((s) => s.needs).map((s) => `${s.key} needs ${s.needs}`), [
    'cart needs cart',
    'checkout needs cart',
    'thanks needs order',
  ]);
  assert.ok(m.every((x) => x.lang === 'ar' === new URL(x.url).pathname.startsWith('/ar/')));
  assert.ok(isTracker('https://www.google-analytics.com/g/collect?v=2'));
  assert.ok(!isTracker('https://ibtekr.club/wp-content/uploads/a.webp'));
});

test('the pictures: all of them are here as they were taken — on the site itself, or on its copy where a cart or an order is needed', () => {
  const j = JSON.parse(read(SHOTS + 'shots.json')), readme = read(SHOTS + 'README.md');
  assert.deepEqual([j.wanted, j.have, j.shots.length, j.missing, j.site], [42, 42, 42, [], 'https://ibtekr.club']);
  for (const s of j.shots) {
    const u = new URL(s.url), needs = SCREENS.find((x) => x.key === s.screen).needs;
    assert.equal(u.host, needs ? 'stage.ibtekr.club' : 'ibtekr.club', `${s.screen}: where it was taken`);
    assert.equal(u.search, '');
    assert.doesNotMatch(u.pathname, /order-received\/\d/);
    assert.equal(s.status, 200);
    assert.equal(s.files.length, 2);
    for (const f of s.files) {
      const b = readFileSync(root + SHOTS + f.file);
      assert.equal(createHash('sha256').update(b).digest('hex'), f.sha256, f.file);
      assert.equal(b.toString('latin1', 8, 12), 'WEBP');
      assert.ok(readme.includes(f.file), f.file);
    }
  }
  assert.deepEqual(
    readdirSync(root + SHOTS).filter((f) => f.endsWith('.webp')).sort(),
    j.shots.flatMap((s) => s.files.map((f) => f.file)).sort(),
  );
  assert.equal(readme, gridOf(j.shots, { base: j.site, day: j.taken, missing: j.missing.length }));
});

test('the numbers: each measured page has all of them, from three runs', () => {
  const p = JSON.parse(read('tests/fixtures/perf-2026-12.json'));
  assert.match(p.network, /Slow 4G/);
  assert.deepEqual(p.missing, []);
  assert.deepEqual(
    p.rows.map((r) => `${r.screen} ${r.lang}`),
    [...FIVE, 'cart-empty'].flatMap((s) => LANGS.map((l) => `${s} ${l}`)),
  );
  for (const r of p.rows) {
    assert.equal(new URL(r.url).host, ['cart', 'checkout'].includes(r.screen) ? 'stage.ibtekr.club' : 'ibtekr.club');
    assert.equal(r.runs, 3);
    assert.equal(r.all_lcp_ms.length, 3);
    assert.ok(r.all_lcp_ms.includes(r.lcp_ms), `${r.screen} ${r.lang}: the middle run is one of the three`);
    for (const k of ['weight_kb', 'requests', 'lcp_ms', 'cls', 'inp_ms', 'ttfb_ms']) {
      assert.ok(Number.isFinite(r[k]), `${r.screen} ${r.lang}: ${k}`);
    }
    for (const k of ['performance', 'accessibility', 'best-practices', 'seo']) {
      assert.ok(r.scores[k] >= 0 && r.scores[k] <= 100, k);
    }
  }
  assert.deepEqual(missingOf([{ screen: 'home', lang: 'ar' }]).slice(0, 2), ['home en', 'category ar']);
});

test("the search words: each group is one meaning, held to the shop's own product names", () => {
  const file = read('tests/fixtures/search-2026-12.json'),
    d = JSON.parse(file),
    all = d.groups.flatMap((g) => Object.keys(g.words)),
    names = arabicNames(read('tests/fixtures/urls-2026-12.txt'));
  assert.equal(file, textOf(d));
  assert.deepEqual([d.site, d.lang, names.length], ['https://ibtekr.club', 'ar', 3133]);
  assert.ok(all.length >= 50, 'the brief asks for fifty words');
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.every((w) => w.length > 1 && !/[,،]/.test(w)));
  for (const g of d.groups) {
    const words = Object.keys(g.words);
    assert.ok(words.length > 1);
    assert.ok(g.named > 0);
    assert.equal(g.named, namedWith(names, words).length, `${words[0]}: the products named with a word of the group`);
    for (const [w, n] of Object.entries(g.words)) {
      assert.ok(n.length === 3 && n.every(Number.isInteger) && n[1] <= n[2], w);
    }
  }
  for (
    const [name, word] of [
      ['مرآة حائط', 'مراة'],
      ['طقم المرايا', 'مرايا'],
      ['مكرميه بالرف', 'رف'],
      ['صائد احلام كبير', 'صائد الأحلام'],
      ['Macrame Shelf', 'macrame'],
      ['Macramé Wall Décor', 'macrame'],
      ['2مكرمية معلقة', 'مكرمية'],
    ]
  ) assert.ok(holds(name, word), `${name} ← ${word}`);
  for (const [name, word] of [['امرأة', 'مرآة'], ['مزهرية', 'زهرية'], ['مفرش', 'رف'], ['كوبري', 'كوب']]) {
    assert.ok(!holds(name, word), `${name} is not ${word}`);
  }
  // the plan's numbers
  assert.deepEqual([all.length, d.groups.length, d.groups.flatMap(fewIn).length, d.groups.flatMap(blindIn).length], [
    100,
    20,
    52,
    22,
  ]);
  const group = { named: 9, words: { مزهرية: [7, 3, 3], فاظة: [319, 0, 3], رف: [0, 0, 0] } };
  assert.deepEqual([blindIn(group), fewIn(group)], [['فاظة', 'رف'], ['رف']]);
  assert.equal(linesOf([group, { words: { لوحة: [97, 3, 3], تابلوه: [2, 1, 1] } }]), 'مزهرية, فاظة, رف\nلوحة, تابلوه');
});

test('one Lighthouse result → our numbers; the middle run is a whole run', () => {
  const n = numbersOf({
    audits: {
      'total-byte-weight': { numericValue: 819200 },
      'network-requests': {
        details: { items: [{ url: 'https://a/' }, { url: 'data:image/svg+xml,x' }, { url: 'https://b/' }] },
      },
      'largest-contentful-paint': { numericValue: 2704.4 },
      'cumulative-layout-shift': { numericValue: 0.01234 },
    },
    categories: { performance: { score: 0.949 }, seo: { score: null } },
  });
  assert.deepEqual([n.weight_kb, n.requests, n.lcp_ms, n.cls, n.scores, n.tbt_ms], [800, 2, 2704, 0.012, {
    performance: 95,
    seo: null,
  }, null]);
  assert.deepEqual(
    numbersOf({
      audits: {
        'network-requests': {
          details: {
            items: [{ url: 'https://js.stripe.com/v3/', statusCode: -1 }, {
              url: 'https://www.google-analytics.com/g',
              statusCode: -1,
            }, { url: 'https://b/', statusCode: 200 }],
          },
        },
      },
      categories: {},
    }).not_loaded,
    ['js.stripe.com'],
    'an outside script that did not load is named; an analytics one we block is not',
  );
  for (const key of ['cart', 'checkout']) {
    assert.ok(
      tapsOf(SCREENS.find((s) => s.key === key)).every((q) =>
        !/place_order|toolbar|checkout-button|update_cart/.test(q)
      ),
      `${key}: no tap sends or leaves`,
    );
  }
  const runs = [{ lcp_ms: 3, weight_kb: 1 }, { lcp_ms: 1, weight_kb: 9 }, { lcp_ms: 2, weight_kb: 5 }];
  assert.deepEqual(middle(runs), runs[2]);
});

test('the guest: nothing is written to the live site, and an order only on a silenced copy, for cash, once', () => {
  for (
    const u of ['https://ibtekr.club', 'https://www.ibtekr.club/ar/', 'http://stage.ibtekr.club', 'ibtekr', undefined]
  ) assert.ok(refusal(u), String(u));
  assert.equal(refusal('https://stage.ibtekr.club'), null);
  const ok = { banner: true, methods: ['cod'], lines: 1 };
  assert.equal(holdBack(ok), null);
  for (
    const bad of [
      { banner: false },
      { methods: [] },
      { methods: ['cod', 'paymob-main'] },
      { methods: ['paymob-main'] },
      { lines: 0 },
      { lines: 2 },
      { order: { id: 1 } },
    ]
  ) assert.ok(holdBack({ ...ok, ...bad }), JSON.stringify(bad));
  // what the browser says when a page fails holds its address, and an order's address opens the order
  const order = { id: 987654, key: 'wc_' + 'order_Ab12Cd34Ef56' },
    said = plainError(
      `page.goto: net::ERR_TIMED_OUT at https://a.club/checkout/order-received/${order.id}/?key=${order.key}\nCall log: ${order.key}`,
      order,
    );
  assert.equal(said, 'page.goto: net::ERR_TIMED_OUT at https://a.club/checkout/order-received/000000/');
  assert.equal(
    plainError(`sends to /x/${order.id}/${order.key}`, order),
    'sends to /x/000000/' + '0'.repeat(order.key.length),
  );
  assert.equal(plainError('no cart', undefined), 'no cart');
  assert.ok(!Object.keys(GUEST).some((k) => /email/.test(k)), 'nobody to write to');
  assert.match(GUEST.billing_phone, /^01(0)\1{8}$/);
});

// a number nobody has: 1234567 in a row, or the same digit five times
const MADE_UP = /1234567|(\d)\1{4}/;

test('no phone, mail address or key in any file of the package', () => {
  const walk = (
    p,
  ) => (statSync(root + p).isDirectory() ? readdirSync(root + p).flatMap((f) => walk(p + '/' + f)) : [p]);
  const migrations = readdirSync(root + 'supabase/migrations').filter((name) =>
    /^(03[89]\d|041[1-9]|042\d)_/.test(name)
  );
  const files = [
    ...walk('tools/storefront'),
    ...walk('docs/storefront'),
    ...walk('tests/fixtures/ledger'),
    ...(existsSync(root + 'supabase/seed') ? walk('supabase/seed') : []),
    ...readdirSync(root + 'tests/fixtures').filter((f) =>
      /^(urls|redirects|perf|search|shipping|descriptions|shell|titles|twins|home|coupons|fields|pictures|pages|catalog)-/
        .test(f)
    ).map((f) => 'tests/fixtures/' + f),
    // what a tool writes into the database from the old site: read before it reaches a public repository
    ...migrations.map((name) => `supabase/migrations/${name}`),
    'docs/superpowers/plans/2026-12-28-storefront-0.md',
    'docs/superpowers/plans/2026-12-29-storefront-rules.md',
    'docs/superpowers/plans/2026-12-29-storefront-contract.md',
  ].filter((f) => !f.endsWith('.webp') && existsSync(root + f));
  assert.ok(files.length > 12);
  const bad = [];
  for (const f of files) {
    const t = read(f).replace(/%[0-9a-f]{2}/gi, (x) => x.toLowerCase());
    let plain = t;
    try {
      plain = decodeURIComponent(t.replace(/%(?![0-9a-f]{2})/g, '%25'));
    } catch { /* read as it is */ }
    const latin = plain.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); // an Egyptian mobile in any digits, alone
    const phones = latin.match(/(?<![\dA-Za-z.])(?:\+?20|0)?1[0125]\d{8}(?!\d)/g) ?? [];
    if (phones.some((one) => !MADE_UP.test(one))) bad.push(`${f}: a phone`);
    for (const m of plain.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []) {
      // «logo@2x.png» is a picture for a sharp screen, not an address
      if (!/@(example\.com|[\w-]+\.test$|playwright|2x[\w-]*\.(png|webp))/.test(m)) {
        bad.push(`${f}: ${m.replace(/^[^@]+/, '…')}`);
      }
    }
    if (
      /\bwc_order_[A-Za-z0-9]{8,}|\b(ck|cs)_[0-9a-f]{20,}|\beyJ[\w-]{20,}|\bsk-[\w-]{20,}|\bsb_secret_|-----BEGIN/.test(
        t,
      )
    ) bad.push(`${f}: a key`);
  }
  assert.deepEqual(bad, []);
});
