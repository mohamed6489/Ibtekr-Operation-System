// SF-037 §3 · the kit's block: its pieces with their own prices, the kit's price and «وفّرت», from the same rules file the cart and
// the order are priced with. A piece that is out says so and the kit stays on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kitHtml } from '../../storefront/ui/product/bundle.js';
import { productWords } from '../../storefront/words/product.js';

const WORDS = productWords('en');
const KIT = (pieces, discount = 10) => ({ id: 6991, name: 'Kit', bundle: { discount, pieces } });
const PIECE = (extra = {}) => ({
  product: 6992,
  qty: 1,
  price: 60,
  was: 80,
  rate: 20,
  fee: 0,
  stock: 9,
  out: false,
  vendor: 'a',
  name: 'Mug',
  ...extra,
});

test("SF-037 · the block draws the pieces, the kit's price and what the customer saves", () => {
  const html = kitHtml(KIT([PIECE(), PIECE({ product: 6993, price: 50, was: 50, qty: 2, name: 'Bag' })]), WORDS);
  assert.match(html, /data-sf-kit/);
  assert.match(html, /Mug/, 'a piece by its name');
  assert.match(html, /Bag ×2/, 'and how many the kit holds of it');
  // 60 + 50×2 = 160, the discount is 10% off Ibtekr's share: the customer pays what the rules say, and the page shows that number
  assert.match(html, /data-sf-kit-price/);
  assert.match(html, /data-sf-kit-save/, 'the saving is drawn');
  assert.match(html, /You save/);
});

test('SF-037 · a piece that is out says «مش متاح مؤقتًا» and the kit stays on the page', () => {
  const html = kitHtml(KIT([PIECE({ out: true, stock: 0 }), PIECE({ product: 6993, price: 50 })]), WORDS);
  assert.match(html, /data-sf-kit-out/, 'the piece is marked');
  assert.match(html, /Out of stock for now/, 'with its own word');
  assert.match(html, /data-sf-kit-price/, 'and the kit is still there');
});

test('SF-037 · a product that is not a kit draws nothing, and so does one the rules cannot price', () => {
  assert.equal(kitHtml({ id: 1, name: 'Mug' }, WORDS), '');
  assert.equal(kitHtml({ id: 1, bundle: { discount: 10, pieces: [] } }, WORDS), '');
  // a piece whose rate nobody knows: the rules answer unknown, and the page shows no price rather than a guess
  assert.equal(kitHtml(KIT([PIECE({ rate: null })]), WORDS), '');
});

test('SF-037 · the numbers on the card tie: the struck list total minus the kit is the saving, and every struck piece is drawn', () => {
  const pieces = [PIECE({ price: 60, was: 80 }), PIECE({ product: 6993, price: 50, was: 50, qty: 2, name: 'Bag' })];
  const html = kitHtml(KIT(pieces), WORDS);
  // the list total the saving is measured against is on the block itself
  const list = Number(/data-sf-kit-list="([0-9.]+)"/.exec(html)[1]);
  const kit = Number(/data-sf-kit-price[^>]*>([0-9,.]+) EGP/.exec(html)[1].replace(/,/g, ''));
  const saving = Number(/data-sf-kit-save[^>]*>You save ([0-9,.]+) EGP/.exec(html)[1].replace(/,/g, ''));
  assert.equal(list, 80 + 50 * 2, 'the list prices of the pieces, times what the kit holds of each');
  assert.equal(
    Math.round(list - kit),
    Math.round(saving),
    'the sum a reader does on the card is the saving printed on it',
  );
  // a piece with a list price higher than its price is struck; one without is not
  assert.equal((html.match(/data-sf-kit-was/g) || []).length, 1, 'only the piece that has something to strike');
  assert.match(
    html,
    /<del class="sf-kit-was" data-sf-kit-was>80<\/del>/,
    "the struck price is the piece's own list price, and the currency is on the price beside it, once",
  );
});
