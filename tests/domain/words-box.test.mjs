// SF-023 §2 · the rich box writes `rich`, never HTML: what it shows is `IBRich.html` with the site's own escaper, and what
// it stores is what `IBRich.of` gives back — so a paste from Word cannot put a tag in a page, and the panel and the site
// draw the same pieces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const rich = ['rich', 'rich-read'].map((name) => read(`storefront/lib/${name}.js`)).join('\n');
const box = read('app/js/pages/store-words-box.js');
const win = {
  IBRich: new Function(rich + '\nreturn globalThis.IBRich;')(),
  IBUI: { h: () => null, Button: () => null },
};
new Function('window', 'document', box)(win, { execCommand() {} });
const B = win.IBStoreWordsBox;

test('23.4 · what is shown is escaped, and what is stored is rich again', () => {
  const doc = [{ h: 2, of: ['عنوان'] }, { p: ['كلام ', { t: 'غامق', b: true }] }, { list: 'ul', items: [['أول']] }];
  const html = B.toHtml(doc);
  assert.match(html, /<h2>عنوان<\/h2>/);
  assert.match(html, /<strong|b>/);
  // a tag written inside a text piece is shown as text, not run
  assert.match(B.toHtml([{ p: ['<b>x</b>'] }]), /&lt;b&gt;x&lt;\/b&gt;/);
  const back = B.toRich(html);
  assert.ok(Array.isArray(back) && back.length >= 3, JSON.stringify(back));
  assert.equal(JSON.stringify(back).includes('<h2>'), false); // pieces, not html
});

test('23.4 · a paste that carries a script stores the words of the page, and nothing of the script', () => {
  const back = B.toRich('<p>hello</p><script>alert(1)</script>');
  assert.equal(/<script/.test(JSON.stringify(back)), false);
  assert.match(JSON.stringify(back), /hello/);
  assert.equal(/alert/.test(JSON.stringify(back)), false); // a program is not words
});

test('23.4 · nothing in, nothing out, and never a crash', () => {
  assert.deepEqual(B.toRich(''), []);
  assert.deepEqual(B.toRich(null), []);
  assert.equal(B.toHtml(null), '');
  assert.equal(B.toHtml([]), '');
});
