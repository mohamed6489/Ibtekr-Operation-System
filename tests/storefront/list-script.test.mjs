// SF-010 · the list script's rules, the half that can be held without a browser: the form's entries become the same
// address the server would read back, so a visitor who filters and a visitor who opens the link see one list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addressOf, formQuery } from '../../storefront/src/js/list.js';

const form = (pairs) => pairs;

test("10.6 the form's entries become the address, in the one order, and an empty box is not a filter", () => {
  assert.equal(
    formQuery(form([['filter_color', 'red'], ['filter_color', 'beige'], ['min_price', '101']])),
    'min_price=100&filter_color=beige%2Cred',
  );
  assert.equal(formQuery(form([['min_price', ''], ['max_price', '  ']])), '', 'empty boxes ask for nothing');
  assert.equal(addressOf('/shop/', form([['filter_color', 'red']])), '/shop/?filter_color=red');
  assert.equal(addressOf('/shop/', form([])), '/shop/', 'nothing chosen is the list itself');
});

test('10.6 the same choices typed in another order are the same address', () => {
  assert.equal(
    addressOf('/shop/', form([['filter_color', 'red'], ['filter_style', 'boho']])),
    addressOf('/shop/', form([['filter_style', 'boho'], ['filter_color', 'red']])),
  );
});
