// SF-021 §3 · «البائع الذكي» on the new site: the same rules and the same bubble, with the product's number, price and
// stock off the page's own attributes, the cart off `sf:cart`, the shop's door for its one question, and its sheet as a
// file (the CSP has no inline `<style>`, and the sheet is written in the page's language).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildSellerStore } from '../../tools/imagine/embed.mjs';

const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const sha = (text) => createHash('sha256').update(text).digest('hex');
const made = buildSellerStore();

test('the build reads the new page, not the old store’s shape', () => {
  for (
    const [what, needle] of [
      ['the number', "document.querySelector('main[data-sf-product]')"],
      ['the price', 'main.dataset.sfPriceNow'],
      ['the stock', "main.dataset.sfStock === 'out'"],
      ['the cart', "localStorage.getItem('sf:cart')"],
      ['the door', "'/api?seller=' + id + '&lang=' + LANG"],
    ]
  ) assert.ok(made.code.includes(needle), what);
  for (const gone of ['postid-', 'woocommerce', 'functions/v1', 'elementor', '.summary .price']) {
    assert.ok(!made.code.includes(gone), 'still there: ' + gone);
  }
});

test('nothing inline: no <style>, no style=, and the sheet arrives as a link', () => {
  assert.ok(!made.code.includes('<style>'));
  assert.ok(!made.code.includes('style="'));
  assert.ok(made.code.includes("link.href = '/imagine/seller-' + LANG + '.css'"));
  assert.ok(made.code.includes('applyCss();'), 'the data-sf-css rules are applied after each draw');
});

test('two sheets, one for each language, and they are not the same file', () => {
  assert.ok(made.css.ar.includes('rtl'), 'the Arabic sheet runs right to left');
  assert.ok(made.css.en.includes('ltr'));
  assert.notEqual(sha(made.css.ar), sha(made.css.en));
});

test('the files on disk are the build, and the old site’s seller is untouched', () => {
  for (
    const [file, text] of [['storefront/public/imagine/seller.js', made.code], [
      'storefront/public/imagine/seller-ar.css',
      made.css.ar,
    ], ['storefront/public/imagine/seller-en.css', made.css.en]]
  ) {
    const onDisk = read(file);
    const [first, ...rest] = onDisk.split('\n');
    assert.match(first, /^\/\* [0-9a-f]{10} \*\/$/, file);
    assert.equal(rest.join('\n'), text, file + ' is old: node tools/imagine/embed.mjs --seller');
  }
  assert.equal(sha(read('app/smart-seller.js')).slice(0, 12), '943152f0c713', 'the old seller is the bytes it was');
});
