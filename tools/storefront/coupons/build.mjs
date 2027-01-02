// What a coupon takes off, as WooCommerce itself works it out: the golden cases of the money rules (package SF-015).
//
//   node tools/storefront/coupons/build.mjs ask     <ask.json>       the input of engine.php
//   wp eval-file tools/storefront/coupons/engine.php <ask.json> <answers.json> --skip-plugins=dokan-lite
//                                                                    on the private WordPress of ../dokan/README.md
//   node tools/storefront/coupons/build.mjs fixture <answers.json>   → tests/fixtures/coupons-2026-12.json
//
// The site's nine coupons are here by their shape alone. Their codes are never written in the repository: it is public,
// and a code is money.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FIXTURE = fileURLToPath(new URL('../../../tests/fixtures/coupons-2026-12.json', import.meta.url));

/** The departments a coupon may name. */
export const GROUPS = ['wall', 'light', 'rug'];

/** The products of the carts. `was` makes a product one that is on sale. */
export const PRODUCTS = {
  lamp: { price: 2650, groups: ['light'] },
  mirror: { price: 719, groups: ['wall'] },
  shelf: { price: 333, groups: ['wall'] },
  sale: { price: 350, was: 450, groups: ['rug'] },
  pin: { price: 1, groups: ['wall'] },
  sofa: { price: 21000, groups: ['rug'] },
  chair: { price: 4999, groups: ['light', 'rug'] },
};

/** The shapes of the site's own coupons (one to seven), then the settings the owner may write. */
export const COUPONS = {
  big: { kind: 'percent', amount: 20, alone: true, least: 20000 },
  middle: { kind: 'percent', amount: 15, alone: true, least: 10000, most: 19999 },
  small: { kind: 'percent', amount: 10, alone: true, least: 2000, most: 9999 },
  ten: { kind: 'percent', amount: 10 },
  tenalone: { kind: 'percent', amount: 10, alone: true },
  walls: { kind: 'percent', amount: 10, groups: ['wall'] },
  thousand: { kind: 'cart', amount: 1000 },
  seven: { kind: 'percent', amount: 7.5 },
  third: { kind: 'percent', amount: 33 },
  whole: { kind: 'percent', amount: 100 },
  old: { kind: 'percent', amount: 10, old: true },
  usedup: { kind: 'percent', amount: 10, uses: 5, used: 5 },
  nosale: { kind: 'percent', amount: 10, no_sale: true },
  notrugs: { kind: 'percent', amount: 10, not_groups: ['rug'] },
  onlylamp: { kind: 'percent', amount: 10, products: ['lamp'] },
  hundred: { kind: 'cart', amount: 100 },
  wallsum: { kind: 'cart', amount: 100, groups: ['wall'] },
  sumleast: { kind: 'cart', amount: 250, least: 1000 },
  sumnosale: { kind: 'cart', amount: 100, no_sale: true },
  sumnotrugs: { kind: 'cart', amount: 100, not_groups: ['rug'] },
};

const CARTS = [
  [['lamp', 1]],
  [['mirror', 1]],
  [['mirror', 3]],
  [['shelf', 1], ['mirror', 1]],
  [['shelf', 3], ['mirror', 2], ['lamp', 1]],
  [['sale', 1]],
  [['sale', 2], ['shelf', 1]],
  [['pin', 7]],
  [['pin', 2], ['lamp', 1]],
  [['sofa', 1]],
  [['chair', 2], ['mirror', 1]],
  [['chair', 2]],
  [['lamp', 1], ['chair', 1], ['shelf', 1], ['sale', 1]],
];

const TOGETHER = [
  ['ten', 'seven'],
  ['seven', 'ten'],
  ['ten', 'walls'],
  ['ten', 'hundred'],
  ['hundred', 'ten'],
  ['thousand', 'ten'],
  ['ten', 'tenalone'],
  ['tenalone', 'ten'],
  ['third', 'whole'],
  ['walls', 'wallsum'],
  ['old', 'ten'],
  ['ten', 'seven', 'hundred'],
];

/** Every cart with every coupon alone, and with the pairs that tell which one goes first. */
export function cases() {
  const alone = Object.keys(COUPONS).map((code) => [code]);
  return CARTS.flatMap((cart) => [[], ...alone, ...TOGETHER].map((coupons) => ({ cart, coupons })));
}

const ASK = () => ({ groups: GROUPS, products: PRODUCTS, coupons: COUPONS, cases: cases() });

/** The file the rules are judged by: a line for each case, so a change of one of them shows alone. */
export function fixture(answers) {
  const rows = cases().map((one, i) => JSON.stringify({ ...one, ...answers.answers[i] }));
  const head = {
    source: `WooCommerce ${answers.woocommerce}, its own cart on a private copy`,
    settings: { decimals: 0, sequential: false },
    groups: GROUPS,
    products: PRODUCTS,
    coupons: COUPONS,
  };
  return `${JSON.stringify(head, null, 1).slice(0, -2)},\n "cases": [\n  ${rows.join(',\n  ')}\n ]\n}\n`;
}

function main([what, path]) {
  if (what === 'ask') writeFileSync(path, JSON.stringify(ASK()));
  if (what === 'fixture') writeFileSync(FIXTURE, fixture(JSON.parse(readFileSync(path, 'utf8'))));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
