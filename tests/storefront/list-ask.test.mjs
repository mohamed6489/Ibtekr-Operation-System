// SF-010 · the address of a list ⇄ the question sf_list is asked (brief §2, spec §3). The old site's names, the
// twelve values, the five groups, the fifty-pound step, and one address for one list.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as listAsk from '../../storefront/lib/list-ask.js';

const listModule = listAsk;

const at = (search, opts) => listModule.hrefOf('/shop/', listModule.askOf(search, opts).ask);

test('10.6 the price moves in fifties: the lowest down, the highest up', () => {
  assert.deepEqual(listModule.askOf('?min_price=101&max_price=149').ask.filters, { min: '100', max: '150' });
  assert.equal(at('?min_price=101&max_price=149'), at('?min_price=110&max_price=140'));
  assert.equal(at('?min_price=110&max_price=140'), '/shop/?min_price=100&max_price=150');
  assert.deepEqual(listModule.askOf('?min_price=x&max_price=-5').ask, {});
});

test('10.6 the same filters in another order are one address, and a filter keeps twelve values', () => {
  assert.equal(at('?filter_color=red,beige'), at('?filter_color=beige,red'));
  assert.equal(at('?filter_color=red&filter_color=beige'), '/shop/?filter_color=beige%2Cred');
  const many = Array.from({ length: 40 }, (_, i) => 'c' + String(i).padStart(2, '0'));
  const many40 = listModule.askOf('?filter_color=' + many.join(','));
  assert.equal(many40.ask.filters.terms.color.length, 12);
  assert.deepEqual(many40.cut, ['color']);
  const six = ['color', 'style', 'material', 'weight', 'dimensions', 'brand'];
  const query = six.map((tax) => `filter_${tax}=x`).join('&');
  assert.equal(Object.keys(listModule.askOf('?' + query).ask.filters.terms).length, 5);
});

test('the old names are the ask: orderby, the brands by name or by number, and the ignored ones', () => {
  assert.equal(listModule.askOf('?orderby=date').ask.sort, 'new');
  assert.equal(listModule.askOf('?orderby=price-desc').ask.sort, 'dear');
  assert.equal(listModule.askOf('?orderby=rating').ask.sort, undefined, 'rating is the default order');
  assert.deepEqual(listModule.askOf('?filter_brand=lamsa').ask.filters.terms, { brand: ['lamsa'] });
  assert.deepEqual(listModule.askOf('?filter_product_brand=30', { brandSlug: { 30: 'lamsa' } }).ask.filters.terms, {
    product_brand: ['lamsa'],
  });
  assert.equal(
    listModule.askOf('?filter_product_brand=31', { brandSlug: { 30: 'lamsa' } }).ask.filters,
    undefined,
    'a number with no slug is left out, never guessed',
  );
  const ignored = listModule.askOf('?per_page=100&paged=3&shop_view=list&add-to-cart=42');
  assert.deepEqual(ignored.ask, {});
  assert.equal(ignored.view, 'list');
  assert.equal(ignored.add, 42);
});

test('the address is written in one order: orderby, the price, the filters, the view', () => {
  const ask = listModule.askOf('?filter_color=red&shop_view=list&max_price=300&orderby=price&min_price=100').ask;
  assert.equal(
    listModule.hrefOf('/product-category/decor/', ask, 'list'),
    '/product-category/decor/?orderby=price&min_price=100&max_price=300&filter_color=red&shop_view=list',
  );
});

test("pages: /page/N/ is the list's page N, and page one is the list itself", () => {
  assert.equal(listModule.pageOf('/shop/page/2/'), 2);
  assert.equal(listModule.pageOf('/shop/'), 1);
  assert.equal(listModule.bareOf('/shop/page/3/'), '/shop/');
  assert.equal(listModule.pagePath('/shop/page/3/', 2), '/shop/page/2/');
  assert.equal(listModule.pagePath('/shop/page/2/', 1), '/shop/');
});
