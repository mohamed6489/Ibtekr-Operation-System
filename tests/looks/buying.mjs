// How the pages that buy look, in numbers (see measure.mjs for how a piece is written): the cart, the checkout, the
// thanks, the sign-in and the tracking, measured on the real shop. Every line has its source: a brief, a spec, the
// contract, or the pictures of the old site. An acceptance test: nothing here is changed to turn a page green.
const GREEN = 'rgb(0, 86, 66)';
const GOLD = 'rgb(195, 158, 87)';
const INK = 'rgb(46, 42, 27)';
const PRESS = { min: 44 }; // what a finger needs
const OLD_CART = 'docs/storefront/old-site/cart-*.webp';
const OLD_CHECKOUT = 'docs/storefront/old-site/checkout-*.webp';

const band = (height, from) => [
  { name: 'the band of the title', pick: '.sf-band', height, left: 0, 'background-color': GREEN, near: 4, from },
  { name: 'the one big title', pick: 'main h1', count: 1, from: 'rule D14' },
];
const STEPS = [
  { name: 'the three steps', pick: '.sf-steps > .sf-step', count: 3, from: 'brief-SF-016 §2, brief-SF-018 §2' },
  { name: 'a step', pick: '.sf-steps > .sf-step', 'list-style-type': 'none', from: OLD_CHECKOUT },
];

/** The cart with something in it. */
export const CART = [
  ...band([88, 64, 155], OLD_CART),
  ...STEPS,
  {
    name: 'the picture of a line',
    pick: '.sf-cart-pic',
    width: [100, 100, 80],
    height: [115, 110, 92],
    near: 4,
    from: OLD_CART,
  },
  { name: 'one more, one less', pick: '.sf-cart-line .sf-qty-b', width: PRESS, height: PRESS, from: 'the brief, §5' },
  {
    name: 'the button that takes a line out',
    pick: '[data-sf-remove]',
    pressed: true,
    height: PRESS,
    from: 'brief-SF-016 16.10',
  },
  {
    name: 'the box of the sums',
    pick: '.sf-cart-total',
    width: [360, 790, 385],
    'border-top-color': GOLD,
    near: 6,
    from: OLD_CART,
  },
  {
    name: 'the governorate in the sums',
    pick: '.sf-cart-total select[name="state"]',
    count: 1,
    height: PRESS,
    from: 'brief-SF-016 §2',
  },
  {
    name: 'the way to the checkout',
    pick: 'a.sf-cart-on',
    'background-color': GOLD,
    color: INK,
    'text-decoration-line': 'none',
    from: OLD_CART,
  },
  {
    name: 'the money of a line',
    pick: '.sf-cart-cash bdi',
    text: { like: '^[\\d,]+ EGP$' },
    from: 'contract §4',
  },
];

/** The cart with nothing in it. */
export const EMPTY_CART = [
  {
    name: 'the way back to the shop',
    pick: '.sf-cart a.sf-btn[href$="/shop/"]',
    count: 1,
    height: PRESS,
    from: 'docs/storefront/old-site/cart-empty-*.webp',
  },
];

/** The checkout. */
export const CHECKOUT = [
  ...band([72, 64, 155], OLD_CHECKOUT),
  ...STEPS,
  { name: 'the fields', pick: '.sf-fields', width: [358, null, 566], near: 10, from: OLD_CHECKOUT },
  { name: 'what is bought', pick: '.sf-summary', width: [358, null, 597], near: 10, from: OLD_CHECKOUT },
  { name: 'a field', pick: '.sf-input', 'font-size': '16px', height: PRESS, from: 'the brief, §5' },
  { name: 'the name of a field', pick: '.sf-co-field .sf-label', color: GREEN, from: OLD_CHECKOUT },
  { name: 'the email', pick: '#sf-email', 'attr:type': 'email', from: 'the brief, §5' },
  { name: 'the terms', pick: 'label.sf-terms', height: PRESS, from: 'the brief, §5' },
  { name: 'the words of the terms', pick: '.sf-terms a, .sf-terms button', count: 1, from: 'brief-SF-018 §2' },
  {
    name: 'the button that buys',
    pick: '[data-sf-go]',
    height: 48,
    'border-top-width': '0px',
    from: OLD_CHECKOUT,
  },
  { name: 'the whole sum', pick: '.sf-sum-total', text: { like: '^[^.]*$' }, from: 'contract §4: whole pounds' },
];

/** The page after the order. */
export const THANKS = [
  ...band([72, 64, 155], 'docs/storefront/old-site/thanks-*.webp'),
  {
    name: 'the thanks',
    pick: '.sf-thanks',
    width: [358, null, 800],
    near: 8,
    from: 'docs/storefront/old-site/thanks-en-1440-full.webp',
  },
  { name: 'the WhatsApp of the shop', pick: '.sf-thanks a[href*="wa.me"]', count: 1, from: 'brief-SF-018 §3' },
  {
    name: 'the way to my orders',
    pick: '.sf-thanks a[href$="/my-account/orders/"]',
    count: 1,
    from: 'brief-SF-018 §3',
  },
  { name: 'the number', pick: '.sf-number-value', text: { like: '^IB-\\d+$' }, from: 'contract §6' },
];

/** Signing in: the field of the phone. */
export const LOGIN = [
  {
    name: 'the field of the phone',
    pick: '.sf-login-input',
    'border-top-width': '1px',
    'font-size': '16px',
    height: PRESS,
    from: 'the brief, §5',
  },
  { name: 'the one big title', pick: 'main h1', count: 1, from: 'rule D14' },
];

/** Following an order without signing in. */
export const TRACK = [
  {
    name: 'the box around a field',
    pick: '.sf-track .sf-field',
    'border-top-width': '0px',
    from: 'the field of the checkout',
  },
  { name: 'the one big title', pick: 'main h1', count: 1, from: 'rule D14' },
];
