// SF-013 · the shop's words as pieces: the round trip on the shop's own texts (13.9), and fifteen pieces that are
// hostile or broken (13.10) — `ok` refuses them and `html` never makes a tag or a dangerous link out of one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { cleanHtml } from '../../storefront/lib/clean-html.js';
import { esc, href } from '../../storefront/ui/escape.js';

const sandbox = {};
sandbox.globalThis = sandbox;
for (const name of ['rich', 'rich-read']) {
  runInNewContext(readFileSync(new URL(`../../storefront/lib/${name}.js`, import.meta.url), 'utf8'), sandbox);
}
const rich = sandbox.IBRich;
const helpers = { esc, href };
/** The pieces as this realm's own: the sandbox has its own Array and Object, and a deep equal reads them apart. */
const plain = (value) => JSON.parse(JSON.stringify(value));
const said = (html) =>
  String(html).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();

test('the shop’s own thirty-one texts go to pieces and come back as the same words (13.9)', () => {
  const texts = JSON.parse(
    readFileSync(new URL('../../tests/fixtures/descriptions-2026-12.json', import.meta.url), 'utf8'),
  );
  assert.equal(texts.length, 31);
  for (const one of texts) {
    const pieces = plain(rich.of(cleanHtml(one.html), []));
    assert.ok(Array.isArray(pieces) && pieces.length > 0, 'pieces came back');
    assert.equal(rich.ok(pieces), null, 'the pieces are the shape they should be');
    const back = said(rich.html(pieces, helpers));
    assert.equal(back, said(one.html).replace(/\s+/g, ' ').trim().replace(/^ | $/g, ''), `text ${one.field}`);
  }
});

test('the pieces keep what the page draws: headings, lists, quotes, tables, pictures, marks and links', () => {
  const HTML = '<h3>one</h3><p>a <strong>b</strong> <em>c</em> <a href="https://x.example/">d</a></p>' +
    '<ul><li>e</li><li>f</li></ul><blockquote><p>g</p></blockquote><table><tr><td>h</td><td>i</td></tr></table>' +
    '<p>j[[pic:0]]k</p><p>l<br>m</p>';
  const pieces = plain(rich.of(cleanHtml(HTML), [{ src: '/p.jpg', set: '400w', alt: 'a picture' }]));
  assert.deepEqual(pieces[0], { h: 2, of: ['one'] }, 'an old h3 with no h2 above it is an h2');
  assert.deepEqual(pieces[1].p[1], { t: 'b', b: true, i: false, to: null });
  assert.equal(pieces[1].p[3].to, 'https://x.example/');
  assert.deepEqual(pieces[2], { list: 'ul', items: [['e'], ['f']] });
  assert.deepEqual(pieces[3], { quote: ['g'] }, 'a quote is one run of words');
  assert.deepEqual(pieces[4], { table: [[['h'], ['i']]] });
  assert.deepEqual(pieces[5], { p: ['j'] }, 'the words before the mark are a block of their own');
  assert.deepEqual(pieces[6], { pic: { src: '/p.jpg', set: '400w' }, alt: 'a picture' });
  assert.deepEqual(pieces[7], { p: ['k'] });
  assert.deepEqual(pieces[8], { p: ['l'] });
  assert.deepEqual(pieces[9], { p: ['m'] }, 'a paragraph broken by <br> is two paragraphs');
  // the words alone, for a search and for a description
  assert.equal(rich.text(pieces), 'one\na bcd\ne f\ng\nh i\nj\nk\nl\nm', 'the words alone, block by block');
});

test('fifteen pieces that are hostile or broken are refused, and drawing them makes no tag (13.10)', () => {
  const BAD = [
    { p: ['<script>alert(1)</script>'] },
    { p: [{ t: 'x', to: 'javascript:alert(1)' }] },
    { p: [{ t: 'x', to: 'JaVaScRiPt:alert(1)' }] },
    { p: ['<img src=x onerror=alert(1)>'] },
    { h: 1, of: ['a'] },
    { h: 2, of: [] },
    { p: [] },
    { p: [{ t: 'x', style: 'color:red' }] },
    { p: [{ to: '/shop/' }] },
    { list: 'ul', items: [] },
    { list: 'table', items: [['a']] },
    { table: [] },
    { pic: { src: '' } },
    { pic: { src: '/p.jpg', set: 4 } },
    { p: ['a'], img: 'x' },
  ];
  assert.equal(BAD.length, 15);
  for (const piece of BAD) {
    const why = rich.ok([piece]);
    assert.ok(why && why.error, `refused: ${JSON.stringify(piece)}`);
  }
  // and what does come through cannot make a tag or a dangerous link
  for (const piece of BAD) {
    const html = rich.html([piece], helpers);
    assert.ok(!/<(script|iframe|style)/i.test(html), html);
    assert.ok(!/<[a-z][^>]*\son[a-z]+\s*=/i.test(html), html);
    assert.ok(!/href="(?!\/|#|https?:|tel:|mailto:)/i.test(html), html);
  }
  assert.ok(rich.ok('not a list'), 'words are not pieces');
  assert.ok(rich.ok([]));
  assert.ok(rich.ok([{ p: ['a'] }], { most: 0 }) === null);
});
