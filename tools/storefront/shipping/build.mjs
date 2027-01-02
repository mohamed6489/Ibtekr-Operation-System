// The shipping prices of the site as WooCommerce itself works them out — the golden cases of the new checkout's
// shipping rule (package storefront-0, docs/superpowers/plans/2026-12-28-storefront-0.md section 4 and decision 8:
// the owner sets the numbers, so the new «المتجر › الشحن» has the same boxes and the same numbers must give the same
// price).
//
//   node tools/storefront/shipping/build.mjs ask     <ask.json>       the input of engine.php
//   wp eval-file tools/storefront/shipping/engine.php <ask.json> <answers.json> --path=<the private WordPress of ../dokan/README.md>
//   node tools/storefront/shipping/build.mjs fixture <answers.json>   → tests/fixtures/shipping-2026-12.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../../../tests/fixtures/shipping-2026-12.json', import.meta.url));
const eg = (...n) => n.map((x) => 'EG-' + String(x).padStart(2, '0'));

/** The two shipping classes products carry: 79 heavy ones and 860 of a furniture maker. No class = «plain». */
export const KINDS = ['heavy', 'furniture'];

/** A zone's boxes, as WooCommerce has them (wc/v3/shipping/zones of the staging copy, read 28 Dec): `cost` is added to every cart, `plain`
 * is the «no shipping class» box, `sum` true = every class in the cart is added, false = the highest one only. null =
 * the box is blank.
 *  The last five are not zones of the site: settings the owner may write, so that every box is asked about. */
export const ZONES = [
  {
    key: 'cairo',
    name: 'القاهرة والجيزة',
    states: eg(1, 25),
    cost: 150,
    plain: 0,
    classes: { heavy: 245, furniture: 1000 },
    sum: false,
  },
  {
    key: 'alexandria',
    name: 'الإسكندرية والبحيرة',
    states: eg(2, 4),
    cost: null,
    plain: 160,
    classes: { heavy: 255, furniture: 800 },
    sum: true,
  },
  {
    key: 'delta',
    name: 'الدلتا والقناة',
    states: eg(5, 6, 7, 8, 9, 10, 11, 12, 13, 14),
    cost: null,
    plain: 166,
    classes: { heavy: 260, furniture: 800 },
    sum: false,
  },
  {
    key: 'upper-north',
    name: 'شمال الصعيد',
    states: eg(15, 16, 17, 18, 19),
    cost: null,
    plain: 182,
    classes: { heavy: 280, furniture: 1000 },
    sum: false,
  },
  {
    key: 'upper-south',
    name: 'جنوب الصعيد والبحر الأحمر ومطروح',
    states: eg(20, 21, 22, 23, 28),
    cost: null,
    plain: 200,
    classes: { heavy: 300, furniture: 1000 },
    sum: true,
  },
  {
    key: 'north-coast',
    name: 'الساحل الشمالي',
    states: eg(3),
    cost: null,
    plain: 206,
    classes: { heavy: 303, furniture: 1000 },
    sum: false,
  },
  {
    key: 'sinai',
    name: 'سيناء والوادي الجديد',
    states: eg(24, 26),
    cost: null,
    plain: 224,
    classes: { heavy: 321, furniture: 1000 },
    sum: false,
  },
  { key: 'made-cost-and-highest', cost: 50, plain: 100, classes: { heavy: 200, furniture: 300 }, sum: false },
  { key: 'made-cost-and-sum', cost: 50, plain: 100, classes: { heavy: 200, furniture: 300 }, sum: true },
  { key: 'made-blank-class-highest', cost: null, plain: 100, classes: { heavy: null, furniture: 300 }, sum: false },
  { key: 'made-blank-class-sum', cost: null, plain: null, classes: { heavy: 200, furniture: 300 }, sum: true },
  { key: 'made-all-blank', cost: null, plain: null, classes: { heavy: null, furniture: null }, sum: false },
];

/** Every mix of the three kinds, and quantities above one: a plain number in a box does not grow with the pieces. */
export const CARTS = [
  { plain: 1 },
  { plain: 3 },
  { heavy: 1 },
  { heavy: 2 },
  { furniture: 1 },
  { plain: 1, heavy: 1 },
  { plain: 2, furniture: 1 },
  { heavy: 1, furniture: 1 },
  { plain: 1, heavy: 1, furniture: 1 },
  { plain: 5, heavy: 2, furniture: 3 },
];

/** Free shipping is written in the seven zones and closed: from 20,000 before the coupon, or with a free-shipping coupon.
 *  One price for the cart however many makers it has: 343 orders of several makers from January to November 2026, none charged per maker. */
export const REST = { once_per_cart: true, free: { open: false, from: 20000, or_coupon: true, before_discount: true } };

/** the questions + WooCommerce's answers → the fixture; an answer missing or left over stops it */
export function fixtureOf({ woocommerce, answers }) {
  const prices = ZONES.flatMap((z) =>
    CARTS.map((cart) => {
      const at = answers.filter((a) => a.zone === z.key && JSON.stringify(a.cart) === JSON.stringify(cart));
      if (at.length !== 1) throw new Error(`${at.length} answers: ${z.key} ${JSON.stringify(cart)}`);
      return { zone: z.key, cart, price: at[0].price };
    })
  );
  if (answers.length !== prices.length) throw new Error(`${answers.length - prices.length} answers nobody asked for`);
  return { count: prices.length, engine: { woocommerce }, ...REST, kinds: KINDS, zones: ZONES, prices };
}

/** a zone or a price a line, so a change shows as the lines it changed */
export const textOf = ({ zones, prices, ...head }) => {
  const list = (rows) => `[\n${rows.map((r) => '    ' + JSON.stringify(r)).join(',\n')}\n  ]`;
  return JSON.stringify(head, null, 2).replace(
    /\n\}$/,
    `,\n  "zones": ${list(zones)},\n  "prices": ${list(prices)}\n}\n`,
  );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , what, file] = process.argv;
  if (what === 'ask' && file) writeFileSync(file, JSON.stringify({ kinds: KINDS, zones: ZONES, carts: CARTS }));
  else if (what === 'fixture' && file) {
    const f = fixtureOf(JSON.parse(readFileSync(file, 'utf8')));
    writeFileSync(FIXTURE, textOf(f));
    console.log(`${f.count} prices → tests/fixtures/shipping-2026-12.json`);
  } else {
    console.error('build: ask <file> | fixture <answers file>');
    process.exit(2);
  }
}
