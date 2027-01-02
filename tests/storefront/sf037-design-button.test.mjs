// SF-037 §2 · the design button on a product page: on a product the shop prints a design on, the button opens the design page
// with the product, the variation the customer picked, the language and the site; with no design page in the settings the product
// is bought the ordinary way, because a button that goes nowhere is not a button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buy, designHref } from '../../storefront/ui/product/buy.js';
import { productWords } from '../../storefront/words/product.js';

const WORDS = productWords('en');
const SITE = { site: 'https://ibtekr.club', design_page: 'https://design.ibtekr.club/', eta: null, contact: {} };
const PRODUCT = (extra = {}) => ({
  id: 9001,
  name: 'Mug',
  path: '/product/mug/',
  price: 250,
  was: null,
  stock: 'in',
  one: false,
  days: 3,
  short: '',
  sku: 'M-1',
  options: [],
  fields: [],
  variations: [],
  design: false,
  ...extra,
});
const VARIATION = { id: 555, price: 250, sku: 'M-1', options: [] };

test('SF-037 · a design product opens the design page, with the product, the variation, the language and the site', () => {
  const url = designHref(PRODUCT({ design: true }), VARIATION, SITE, 'ar');
  const at = new URL(url);
  assert.equal(at.origin + at.pathname, 'https://design.ibtekr.club/');
  assert.equal(at.searchParams.get('product'), '9001');
  assert.equal(at.searchParams.get('variation'), '555');
  assert.equal(at.searchParams.get('lang'), 'ar');
  assert.equal(at.searchParams.get('site'), 'new', 'the design knows which site started it');
});

test('SF-037 · the page carries that link instead of the add button, and the product without a design keeps its button', () => {
  const html = (product, site = SITE, variation = null) =>
    buy({ product, answer: { variation }, site, today: '2027-01-01', words: WORDS, lang: 'en' });
  const designed = html(PRODUCT({ design: true }));
  assert.match(designed, /data-sf-design[ >]/, 'the design button is there');
  assert.match(designed, /href="https:\/\/design\.ibtekr\.club\/\?product=9001&amp;lang=en&amp;site=new"/);
  assert.equal(
    /data-sf-add=/.test(designed),
    false,
    "and the add button is not (the message box's own `data-sf-design-added` is not it)",
  );
  assert.match(designed, /Design it yourself/);
  // a product that is not designed is untouched
  assert.match(html(PRODUCT()), /data-sf-add=/);
  assert.equal(/data-sf-design[ >]/.test(html(PRODUCT())), false);
});

test('SF-037 · a design product with no design page in the settings is still bought, not left with a dead button', () => {
  const html = buy({
    product: PRODUCT({ design: true }),
    answer: { variation: null },
    site: { ...SITE, design_page: '' },
    today: '2027-01-01',
    words: WORDS,
    lang: 'en',
  });
  assert.equal(/data-sf-design[ >]/.test(html), false);
  assert.match(html, /data-sf-add=/, 'the ordinary button is the fallback');
  assert.equal(
    designHref(PRODUCT({ design: true }), null, { design_page: 'not a url' }, 'en'),
    null,
    'a broken address is no address',
  );
});
