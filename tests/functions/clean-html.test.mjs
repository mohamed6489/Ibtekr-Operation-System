// SF-005 · test v1 · on 525b0c9c · 2026-12-29 · its place in the repository: tests/functions/clean-html.test.mjs
// cleanHtml(html) of supabase/functions/_shared/woo-products.js: a description as WordPress holds it → the one the new site may put in its
// page. Held to every shape the published descriptions come in (tests/fixtures/descriptions-2026-12.json: 31 samples of the 6,431 on the
// staging copy, their words replaced), and to what no description may bring in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanHtml } from '../../supabase/functions/_shared/woo-products.js';

const samples = JSON.parse(readFileSync(new URL('../fixtures/descriptions-2026-12.json', import.meta.url), 'utf8'));
const TAGS = 'p|br|strong|b|em|i|u|ul|ol|li|h2|h3|h4|h5|span|div|blockquote|table|thead|tbody|tr|td|th'; // the list the system itself saves (SAFE_TAG)
const ALLOWED = new RegExp(`<(?:${TAGS})(?: dir="(?:rtl|ltr|auto)")?>|</(?:${TAGS.replace('br|', '')}|a)>|<a href="https://[^"<>\\s]+">`, 'g');
const ANY = /<\/?[a-z][a-z0-9-]*(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const named = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#038': '&', '#8211': '–', '#8216': '‘', '#8217': '’', '#8220': '“', '#8221': '”', '#8230': '…', '#215': '×', '#39': "'" };
const words = (h) => h.replace(ANY, ' ').replace(/&([a-z]+|#\d+);/gi, (x, k) => named[k.toLowerCase()] ?? x).replace(/[\s\u00a0]+/g, ' ').trim();
/** What is wrong with a cleaned text: a tag or a sign that may not be there, a tag left open or closed twice. '' = nothing. */
function wrong(out) {
  if (/[<>]/.test(out.replace(ALLOWED, ''))) return 'left in it: ' + out.replace(ALLOWED, '·').match(/.{0,30}[<>].{0,30}/s)[0];
  const open = [];
  for (const m of out.matchAll(/<(\/?)([a-z0-9]+)[^>]*>/g)) { if (m[2] === 'br') continue; if (!m[1]) open.push(m[2]); else if (open.pop() !== m[2]) return `</${m[2]}> closes nothing, or another tag`; }
  return open.length ? 'left open: ' + open.join(' ') : '';
}

test('every shape the site has: allowed tags only, each one closed, and not a word more or less', () => {
  assert.equal(samples.length, 31);
  for (const s of samples) {
    const out = cleanHtml(s.html), of = `${s.field}, ${s.products} products: ${s.html.slice(0, 90)}`;
    assert.equal(wrong(out), '', of);
    assert.equal(words(out), words(s.html), of);
    assert.equal(cleanHtml(out), out, 'cleaned again it is the same — ' + of);
  }
});

test('the direction of a paragraph stays: 117 products say it in English, then in Arabic', () => {
  assert.equal(cleanHtml('<p dir="ltr" class="x">word</p><p style="color:red" dir="rtl">كلمة</p>'), '<p dir="ltr">word</p><p dir="rtl">كلمة</p>');
  assert.equal(cleanHtml('<p dir="x">word</p>'), '<p>word</p>');
});

test('the page has one h1, the product\'s name; an unknown tag goes and its words stay', () => {
  assert.doesNotMatch(cleanHtml('<h1 class="x">word</h1><h6>word</h6>'), /<h[16]/);
  assert.equal(words(cleanHtml('<section><font color="red">word</font> <mark>word</mark></section>')), 'word word');
});

test('a sign in the text stays a sign', () => {
  assert.equal(cleanHtml('<p>كلمة > كلمة</p>'), '<p>كلمة &gt; كلمة</p>');
  assert.equal(words(cleanHtml('<p>5 < 6 &amp; 7</p>')), '5 < 6 & 7');
  assert.equal(cleanHtml('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>'), '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
});

test('what no description may bring into the page', () => {
  for (const [html, want] of [
    ['<script>alert(1)</script><p>a</p>', '<p>a</p>'], ['<style>p{color:red}</style><p>a</p>', '<p>a</p>'], ['<!-- <p>x</p> --><p>a</p>', '<p>a</p>'],
    ['<p onclick="x()" onmouseover=\'y()\'>a</p>', '<p>a</p>'], ['<p style="background:url(javascript:1)">a</p>', '<p>a</p>'],
    ['<p>a<img src=x onerror=alert(1)></p>', '<p>a</p>'], ['<p>a</p><iframe src="https://x.example/"></iframe>', '<p>a</p>'],
    ['<a href="https://ibtekr.club/shop/" target="_blank" onclick="x()">a</a>', '<a href="https://ibtekr.club/shop/">a</a>'],
    ['<a href="javascript:alert(1)">a</a>', 'a'], ['<a href="//x.example/">a</a>', 'a'], ['<A HREF="JaVaScRiPt:alert(1)">a</A>', 'a'],
  ]) assert.equal(cleanHtml(html), want, html);
  for (const html of ['<scr<script>ipt>alert(1)</script>', '<svg><script>alert(1)</script></svg>', '<p', '<p title="<script>alert(1)</script>">a</p>', '</p></div></span>a', '<div><p>a', '<<p>>a', '<p/onclick=x()>a</p>', '<a href="https://x.example/"onclick="x()">a</a>', '<b><i>a</b></i>'])
    { assert.equal(wrong(cleanHtml(html)), '', html); assert.doesNotMatch(cleanHtml(html).replace(/&[a-z]+;/g, ''), /<script|onclick=[^&]*>/i, html); }
  for (const none of [null, undefined, '', '  ', 12, {}]) assert.equal(cleanHtml(none), '');
});

test('a hostile description is read once, however it is made: it runs inside the pull of the products', () => {
  const n = 200_000, of = (x) => x.repeat(Math.ceil(n / x.length)), made = { signs: of('<') + '>', quotes: of('<"') + '>', open: of('<a "') + '>', half: of('<a ') + '">', comments: of('<!--'), scripts: of('<script>'), styles: of('<style '), 'one name': '<a ' + of('a') + '>', deep: of('<div>') + of('</p>'), closings: of('</script '), 'a script in each': of('<script>1</script>'),
    'a sign and spaces': '<' + of(' ') + '>', 'a closing and spaces': '</' + of(' ') + '>', 'signs and spaces': of('<' + ' '.repeat(2000)) + '>', 'a name and spaces': '<a ' + of('b' + ' '.repeat(2000)) + '>', 'a closing never closed': '<script>' + of('</script' + ' '.repeat(2000)) };
  for (const [name, text] of Object.entries(made)) { const at = performance.now(), out = cleanHtml(text), took = performance.now() - at; assert.ok(took < 1500, `${name}: ${Math.round(took)} ms`); assert.doesNotMatch(out, /<(?!\/?(?:p|br|strong|b|em|i|u|ul|ol|li|h[2-5]|span|div|blockquote|table|thead|tbody|tr|td|th|a)[ >])/, name); }
});
