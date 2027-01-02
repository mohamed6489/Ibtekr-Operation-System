// SF-023 §1 · the panel writes rich text with the same rule the site draws it with: one file, two homes, the same bytes.
// A copy that drifts is a panel that says «تم» to something the page will refuse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { esc } from '../../storefront/ui/escape.js';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const NAMES = ['rich', 'rich-read']; // drawn, and read out of HTML: two files of one name, IBRich
const one = NAMES.map((name) => read(`storefront/lib/${name}.js`)).join('\n');

test("the panel's and the functions' rich rules are the site's rules, byte for byte", () => {
  for (const name of NAMES) {
    const rule = read(`storefront/lib/${name}.js`);
    assert.equal(read(`app/js/pages/store-lib-${name}.js`), rule, name);
    assert.equal(read(`supabase/functions/_shared/${name}.js`), rule, name);
  }
});

test('the rule keeps what the contract calls rich and drops the rest', () => {
  const R = new Function(one + '\nreturn globalThis.IBRich;')();
  // the contract's own shape is a sound document
  const rich = [
    { h: 2, of: ['عنوان'] },
    { p: ['كلام ', { t: 'غامق', b: true }, { t: 'لينك', to: '/shop/' }] },
    { list: 'ul', items: [['أول'], ['تاني']] },
    { quote: ['اقتباس'] },
    { pic: { src: '/media/2027/01/x-0123abcd.webp', set: '640x427' }, alt: 'صورة' },
  ];
  assert.equal(R.ok(rich), null, JSON.stringify(R.ok(rich))); // null = sound, the same answer doc-shapes gives
  // html goes in and comes out as pieces: the words stay, the tag goes
  const fromHtml = R.of('<p>hello <b>there</b></p><script>alert(1)</script>');
  assert.equal(/<script/.test(JSON.stringify(fromHtml)), false);
  assert.match(JSON.stringify(fromHtml), /hello/);
  // and drawing it back with the page's own escaper gives escaped html, never a tag from the text
  // (`html()` takes its escaper from the caller — that is how the Worker and the panel draw the same pieces)
  const html = R.html([{ p: ['<script>alert(1)</script>'] }], { esc });
  assert.equal(/<script/.test(html), false);
  assert.match(html, /&lt;script&gt;/);
});
