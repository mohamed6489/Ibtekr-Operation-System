// SF-007 · test v1 (Deno) · on 1fd9d592 · 2026-12-29 · its place in the repository: supabase/functions/_shared/maker_book_test.ts
// The writer of the makers' book (_shared/maker-book.js): from an order of the site and the rates as the system keeps them, to what mk_order is
// told. The rule itself is SF-001's; here is which rate reaches it: the one of the order's day, by the chosen category, the parent's where a
// category has none of its own, the site's for who has none — and one that nobody knows is said, never written as zero.
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { fakeDb } from '../_test/fakes.ts';
import { bookOrder, sharesOf } from './maker-book.js';

type Row = Record<string, any>;
const A = '00000000-0000-4000-8000-00000000000a',
  B = '00000000-0000-4000-8000-00000000000b',
  DAY = '2026-12-29',
  RULES = { wait_days: 14, least: 100, due: ['completed'], cod_excluded: false, shipping_to: 'admin' };
const CATS = [
  { id: 4144, name: 'Decor', slug: 'decor', parent_id: null, ar_id: 4145 },
  { id: 4110, name: 'Mirrors', slug: 'mirrors', parent_id: 4144, ar_id: 4111 },
  { id: 4120, name: 'Walls', slug: 'walls', parent_id: 4144, ar_id: 4121 },
  { id: 4200, name: 'Lighting', slug: 'lighting', parent_id: null, ar_id: 4201 },
];
const rate = (vendor_id: string, r: number | null, more: Row = {}) => ({
    vendor_id,
    rate: r,
    flat: null,
    since: '2026-01-01',
    commission_type: 'fixed',
    ...more,
  }),
  cat = (vendor_id: string, woo_category_id: number, r: number | null, more: Row = {}) => ({
    vendor_id,
    woo_category_id,
    rate: r,
    flat: null,
    since: '2026-01-01',
    ...more,
  });
const item = (id: number, chosen: number[] = [], category_ids: number[] = chosen, lang = 'en') => ({
  products: { id, name: `P${id}`, lang, category_ids },
  sf_products: { product_id: id, chosen_categories: chosen },
});
function shop(seed: Row = {}, opts: Row = {}) {
  const items: Row[] = seed.items ?? [], sent: Row[] = [];
  const db = fakeDb({
    settings: [{ section: 'maker_book', data: RULES }],
    vendors: [{ id: A, woo_vendor_id: 501, name: 'A' }, { id: B, woo_vendor_id: 502, name: 'B' }],
    woo_categories: CATS,
    products: items.map((x) => x.products),
    sf_products: items.map((x) => x.sf_products),
    ...Object.fromEntries(Object.entries(seed).filter(([k]) => k !== 'items')),
  } as any, {
    mirror: true,
    rpc: {
      mk_order: (a: any) => {
        sent.push(a.p);
        return opts.answer ?? { written: a.p.orders.flatMap((o: Row) => o.parts).length, kept: 0 };
      },
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  } as any);
  const ctx = { db, now: () => '2026-12-29T10:00:00.000Z', env: {} };
  return {
    db,
    sent,
    book: (o: Row): Promise<any> => bookOrder(ctx as any, o as any),
    shares: (o: Row): Promise<any> => sharesOf(ctx as any, o as any),
  };
}
const line = (id: number, product: number, price: number, more: Row = {}) => ({ id, product, price, qty: 1, ...more });
const order = (lines: Row[], more: Row = {}) => ({
  main: 9001,
  day: DAY,
  cash: true,
  orders: [{ id: 9001, vendor: A, lines }],
  ...more,
});
const said = (s: Row) =>
  s.orders.flatMap((o: Row) =>
    o.parts.map((p: Row) =>
      `${p.part}: ${p.ibtekr} + ${p.maker} · ${p.rate ?? '-'}% ${p.flat || ''}${p.from ?? ''} ${p.category ?? ''}`
        .trim()
    )
  );

Deno.test('what mk_order is told: the order, its day, and a part for each line with its rate, where it is from and its category', async () => {
  const s = shop({
    vendor_rates: [rate(A, 40), rate(B, 30, { flat: 5 })],
    items: [item(101, [4110]), item(102, [4200])],
  });
  const r = await s.book({
    main: 9001,
    day: DAY,
    cash: true,
    shipping: 95,
    orders: [{ id: 9002, vendor: A, lines: [line(501, 101, 719)] }, {
      id: 9003,
      vendor: B,
      lines: [line(502, 102, 300, { qty: 2 })],
    }],
  });
  assertEquals(r, { ok: true, written: 2, kept: 0, unknown: [] });
  assertEquals(s.sent, [{
    main: 9001,
    day: DAY,
    cash: true,
    orders: [{
      id: 9002,
      vendor: A,
      parts: [{ part: '501', total: 719, ibtekr: 288, maker: 431, rate: 40, flat: 0, from: 'vendor', category: 4110 }],
    }, {
      id: 9003,
      vendor: B,
      parts: [{ part: '502', total: 600, ibtekr: 190, maker: 410, rate: 30, flat: 5, from: 'vendor', category: 4200 }],
    }],
  }], 'one question for the whole order');
  assertEquals(s.db.calls.filter((c: any) => c.op !== 'select' && c.op !== 'rpc'), [], 'it writes by mk_order only');
});

Deno.test('the rate of the day of the order: not one that came after it, not one that is still to come, and a new one from its own day', async () => {
  const s = shop({
    vendor_rates: [rate(A, 40), rate(A, 35, { since: '2026-12-20' }), rate(A, 20, { since: '2026-12-30' })],
    vendor_category_rates: [],
    items: [item(101, [4110])],
  });
  const at = async (day: string) => said(await s.shares(order([line(1, 101, 1000)], { day })))[0];
  assertEquals([await at('2026-12-19'), await at('2026-12-20'), await at(DAY), await at('2026-12-30')], [
    '1: 400 + 600 · 40% vendor 4110',
    '1: 350 + 650 · 35% vendor 4110',
    '1: 350 + 650 · 35% vendor 4110',
    '1: 200 + 800 · 20% vendor 4110',
  ]);
});

Deno.test("by category: the number written on it, zero written too; the parent's where it has none; the maker's own for the others", async () => {
  const by = { commission_type: 'category_based' },
    items = [item(101, [4144]), item(102, [4110]), item(103, [4120]), item(104, [4200])],
    ask = (s: ReturnType<typeof shop>) =>
      s.shares(order([line(1, 101, 1000), line(2, 102, 1000), line(3, 103, 1000), line(4, 104, 1000)])).then(said);
  assertEquals(
    await ask(
      shop({
        vendor_rates: [rate(A, 35, by)],
        vendor_category_rates: [
          cat(A, 4144, 25),
          cat(A, 4120, 0),
          cat(A, 4120, 50, { since: '2027-01-01' }),
          cat(B, 4200, 60),
        ],
        items,
      }),
    ),
    [
      '1: 250 + 750 · 25% vendor 4144',
      '2: 250 + 750 · 25% vendor 4110',
      '3: 0 + 1000 · 0% vendor 4120',
      '4: 350 + 650 · 35% vendor 4200',
    ],
  );
  assertEquals(
    (await ask(shop({ vendor_rates: [rate(A, 35)], vendor_category_rates: [cat(A, 4144, 25)], items })))[0],
    '1: 350 + 650 · 35% vendor 4144',
    'numbers left from before he went back to one rate say nothing',
  );
});

Deno.test("which category: the first chosen one, before all that are on the product; an Arabic product's by its English twin; with none chosen, by their names", async () => {
  const by = { commission_type: 'category_based' },
    s = shop({
      vendor_rates: [rate(A, 35, by)],
      vendor_category_rates: [cat(A, 4110, 10), cat(A, 4120, 20), cat(A, 4200, 30)],
      items: [
        item(1, [4120, 4110], [4110, 4120, 4200]),
        item(2, [4111], [4111], 'ar'),
        item(3, [], [4200, 4144, 4120, 4110]),
        item(4, [], [4201], 'ar'),
      ],
    });
  assertEquals(said(await s.shares(order([1, 2, 3, 4].map((n) => line(n, n, 1000))))), [
    '1: 200 + 800 · 20% vendor 4120',
    '2: 100 + 900 · 10% vendor 4110',
    '3: 100 + 900 · 10% vendor 4110',
    '4: 300 + 700 · 30% vendor 4200',
  ]);
});

Deno.test("the product's own before its maker's, a sum or a percent, zero too; the site's for a maker who has none, of that day; his zero is a rate", async () => {
  const s = shop({
    vendor_rates: [rate(A, 40), rate(B, 0)],
    product_commissions: [
      { product_id: 1, rate: 15, type: 'percentage', fee: 10 },
      { product_id: 2, rate: 70, type: 'flat' },
      { product_id: 3, rate: 0, type: 'fixed' },
      { product_id: 4, rate: null },
    ],
    site_rates: [{ since: '2025-01-01', rate: 25, flat: null }, { since: '2026-12-01', rate: 30, flat: 3 }, {
      since: '2027-01-01',
      rate: 50,
      flat: null,
    }],
    items: [1, 2, 3, 4].map((n) => item(n, [4110])),
  });
  assertEquals(said(await s.shares(order([1, 2, 3, 4].map((n) => line(n, n, 1000))))), [
    '1: 160 + 840 · 15% 10product 4110',
    '2: 70 + 930 · 0% 70product 4110',
    '3: 0 + 1000 · 0% product 4110',
    '4: 400 + 600 · 40% vendor 4110',
  ]);
  assertEquals(said(await s.shares(order([], { orders: [{ id: 9001, vendor: B, lines: [line(1, 4, 1000)] }] }))), [
    '1: 0 + 1000 · 0% vendor 4110',
  ], 'a maker at zero is not a maker with none');
  const none = shop({
    site_rates: [{ since: '2025-01-01', rate: 25, flat: null }, { since: '2026-12-01', rate: 30, flat: 3 }, {
      since: '2027-01-01',
      rate: 50,
      flat: null,
    }],
    items: [item(4, [4110])],
  });
  assertEquals([
    said(await none.shares(order([line(1, 4, 1000)]))),
    said(await none.shares(order([line(1, 4, 1000)], { day: '2026-11-30' }))),
  ], [['1: 303 + 697 · 30% 3global 4110'], ['1: 250 + 750 · 25% global 4110']]);
});

Deno.test('a rate that nobody knows: the line is said and not written, the others are; never a zero', async () => {
  const s = shop({
    vendor_rates: [rate(B, 30)],
    product_commissions: [{ product_id: 1, rate: 15, type: 'percentage' }],
    items: [item(1, [4110]), item(2, [4110])],
  });
  const r = await s.book({
    main: 9001,
    day: DAY,
    cash: false,
    orders: [{ id: 9002, vendor: A, lines: [line(501, 1, 100), line(502, 2, 100)] }, {
      id: 9003,
      vendor: B,
      lines: [line(503, 2, 100)],
    }],
  });
  assertEquals([r, s.sent[0].orders.map((o: Row) => o.parts.map((p: Row) => p.part)), s.sent[0].cash], [
    { ok: true, written: 2, kept: 0, unknown: [{ order: 9002, line: 502, product: 2, vendor: A }] },
    [['501'], ['503']],
    false,
  ]);
  const all = shop({ items: [item(2, [4110])], site_rates: [{ since: '2027-01-01', rate: 30, flat: null }] }),
    x = await all.book(order([line(502, 2, 100)]));
  assertEquals([x, all.sent], [{
    ok: true,
    written: 0,
    kept: 0,
    unknown: [{ order: 9001, line: 502, product: 2, vendor: A }],
  }, []], 'nothing known, nothing asked');
});

Deno.test("the shipping and a fee of an order: on one maker's order, to whom the settings say; on an order of two, nobody's", async () => {
  const seed = { vendor_rates: [rate(A, 40), rate(B, 40)], items: [item(1, [4110])] },
    one = order([line(1, 1, 1000)], { shipping: 95, fee: 20 }),
    extra = (s: Row) => s.orders.flatMap((o: Row) => o.parts.slice(1));
  assertEquals(extra(await shop(seed).shares(one)).map((p: Row) => [p.part, p.total, p.ibtekr, p.maker]), [[
    'shipping',
    95,
    95,
    0,
  ], ['fee', 20, 20, 0]]);
  assertEquals(
    extra(
      await shop({ ...seed, settings: [{ section: 'maker_book', data: { ...RULES, shipping_to: 'seller' } }] }).shares(
        one,
      ),
    ).map((p: Row) => [p.part, p.total, p.ibtekr, p.maker]),
    [['shipping', 95, 0, 95], ['fee', 20, 20, 0]],
  );
  assertEquals(
    extra(
      await shop(seed).shares({ ...one, orders: [one.orders[0], { id: 9009, vendor: B, lines: [line(2, 1, 100)] }] }),
    ),
    [],
  );
});

Deno.test('what is missing is said: no settings, no day, a database that does not answer — and nothing is written', async () => {
  const s = shop({ settings: [], vendor_rates: [rate(A, 40)], items: [item(1)] });
  assertEquals([await s.book(order([line(1, 1, 100)])), s.sent], [{
    ok: false,
    error: 'settings',
    written: 0,
    kept: 0,
    unknown: [],
  }, []]);
  const late = shop({ vendor_rates: [rate(A, 40)], items: [item(1)] }, { answer: { error: 'settings' } });
  assertEquals((await late.book(order([line(1, 1, 100)]))).ok, false, 'the book says the same');
  const t = shop({ vendor_rates: [rate(A, 40)], items: [item(1)] });
  await assertRejects(() => t.book(order([line(1, 1, 100)], { day: undefined })));
  assertEquals(t.sent, []);
  for (
    const table of [
      'vendor_rates',
      'vendor_category_rates',
      'site_rates',
      'product_commissions',
      'sf_products',
      'products',
      'woo_categories',
      'settings',
    ]
  ) {
    const d = shop({ vendor_rates: [rate(A, 40)], items: [item(1)] }, {
      fail: (c: any) => (c.table === table ? { code: '57014', message: 'timeout' } : null),
    });
    await assertRejects(
      () => d.book(order([line(1, 1, 100)])),
      Error,
      undefined,
      `${table}: a rate that could not be read is not a rate that is not there`,
    );
    assertEquals(d.sent, [], table);
  }
});

Deno.test('forty lines are read with as many questions as one', async () => {
  const items = Array.from({ length: 40 }, (_, i) => item(i + 1, [4110])),
    count = async (n: number) => {
      const s = shop({ vendor_rates: [rate(A, 40)], items });
      await s.book(order(items.slice(0, n).map((x, i) => line(i + 1, x.products.id, 100))));
      return s.db.calls.length;
    };
  assertEquals(await count(40), await count(1));
  assert(await count(40) <= 12);
});

Deno.test("Dokan's own answers, with the rates where the system keeps them: 47 of the golden cases, line by line", async () => {
  const file = JSON.parse(
    await Deno.readTextFile(new URL('../../../tests/fixtures/ledger/dokan.json', import.meta.url)),
  );
  let cases = 0, lines = 0;
  for (const c of file.cases) {
    if (!['general', 'category', 'fee', 'discount', 'split'].includes(c.group) || c.given.site?.by_category) continue; // the site has one general rate
    const g = c.given,
      names = Object.keys(g.categories ?? {}).sort().reverse(),
      id = (n: string) => 5000 + names.indexOf(n),
      makers = g.makers ?? { A: {} },
      key: Row = { A, B },
      seed: Row = {
        vendor_rates: [],
        vendor_category_rates: [],
        product_commissions: [],
        site_rates: g.site ? [{ since: '2026-01-01', rate: g.site.percent ?? null, flat: g.site.fee ?? null }] : [],
        woo_categories: names.map((n) => ({
          id: id(n),
          name: n,
          slug: n,
          parent_id: g.categories[n] ? id(g.categories[n]) : null,
        })),
        items: [],
        settings: [{ section: 'maker_book', data: { ...RULES, shipping_to: g.shipping_to ?? 'admin' } }],
      };
    for (const [k, m] of Object.entries(makers) as [string, Row][]) {
      if (m.percent != null || m.fee != null || m.by_category) {
        seed.vendor_rates.push(
          rate(key[k], m.percent ?? 0, {
            flat: m.fee ?? null,
            commission_type: m.by_category ? 'category_based' : 'fixed',
          }),
        );
      }
      for (const [n, r] of Object.entries(m.by_category ?? {}) as [string, Row][]) {
        seed.vendor_category_rates.push(cat(key[k], id(n), r.percent ?? 0, { flat: r.fee ?? null }));
      }
    }
    const e = g.events[0], orders = c.expect.orders[e.id];
    let n = 0;
    const o = {
      main: 9001,
      day: DAY,
      cash: true,
      shipping: e.shipping,
      fee: e.fee,
      orders: orders.map((w: Row, i: number) => ({
        id: 9001 + i,
        vendor: key[w.maker_key],
        lines: e.lines.filter((l: Row) => (l.maker ?? w.maker_key) === w.maker_key).map((l: Row) => {
          n += 1;
          seed.items.push(item(n, (l.chosen ?? []).map(id), (l.categories ?? []).map(id)));
          if (l.own) {
            seed.product_commissions.push({
              product_id: n,
              rate: l.own.percent ?? 0,
              type: 'fixed',
              fee: l.own.fee ?? null,
            });
          }
          return {
            id: n,
            product: n,
            price: l.price,
            qty: l.qty,
            discount: l.discount,
            discount_from: l.discount_from,
            shared: l.shared,
            shared_type: l.shared_type,
          };
        }),
      })),
    };
    const s = await shop(seed).shares(o);
    cases += 1;
    if (c.id === 'general-nothing-set') {
      assertEquals([s.orders, s.unknown.length], [[], 1], 'Dokan gives the maker everything; here nobody knows');
      continue;
    }
    if (c.id === 'category-parent-number-only') {
      assertEquals(
        said(s),
        ['1: 400 + 600 · 40% vendor ' + id('Lamps')],
        "the shop's own rule: a number on the parent is its children's",
      );
      continue;
    }
    orders.forEach((w: Row, i: number) => {
      const parts = s.orders[i].parts, own = parts.filter((p: Row) => /^\d+$/.test(p.part));
      assertEquals(
        own.map((p: Row) => [p.ibtekr, p.maker, p.from]),
        w.lines.map((l: Row) => [l.ibtekr, l.maker, l.from]),
        c.id,
      );
      assertEquals(
        [
          parts.reduce((x: number, p: Row) => x + p.ibtekr, 0),
          parts.reduce((x: number, p: Row) => x + p.maker, 0),
        ],
        [w.ibtekr, w.maker],
        c.id,
      );
      lines += own.length;
    });
  }
  assertEquals([cases, lines], [47, 51]);
});
