// SF-012 · the results page's own parts: the band, the word in a field, the repair line, and the nothing-found block
import test from 'node:test';
import assert from 'node:assert/strict';
import { bandHtml, fieldHtml, noneHtml, showingHtml } from '../../storefront/pages/search.js';

const EVIL = '"><script>alert(1)</script>';

test('the band says the word and the page, and a word full of script stays a word', () => {
  const band = bandHtml({ word: 'mirror' });
  assert.match(band, /Search results: “mirror”/);
  assert.match(bandHtml({ word: 'mirror', page: 2 }), /– Page 2/);
  const evil = bandHtml({ word: EVIL });
  assert.ok(!evil.includes('<script>'), evil);
  assert.ok(evil.includes('&lt;script&gt;'), evil);
});

test('the field carries the word, the form goes home, and post_type is beside it', () => {
  const en = fieldHtml({ word: 'mirror' });
  assert.match(en, /action="\/"/);
  assert.match(en, /name="s" value="mirror"/);
  assert.match(en, /name="post_type" value="product"/);
  assert.match(en, /type="search"/);
  assert.match(fieldHtml({ word: 'مراية', lang: 'ar' }), /action="\/ar\/"/);
  // a word with a quote in it cannot end the attribute
  assert.ok(!fieldHtml({ word: EVIL }).includes('value=""><script>'));
});

test('the repair line is there only when the word was repaired', () => {
  assert.equal(showingHtml({ how: 'name', meant: 'mirror' }), '');
  assert.match(showingHtml({ how: 'repaired', meant: 'mirror' }), /Showing results for “mirror”/);
  assert.equal(showingHtml({ how: 'repaired', meant: '' }), '');
});

test('nothing found: the word, the near words as searches, and at most three categories', () => {
  const cats = [1, 2, 3, 4, 5].map((n) => ({ label: `cat ${n}`, to: `/product-category/c${n}/` }));
  const none = noneHtml({ word: 'mirorr', meant: ['mirror'], children: cats });
  assert.match(none, /No products for “mirorr”/);
  assert.match(none, /href="\/\?s=mirror&amp;post_type=product"/);
  assert.equal((none.match(/sf-none-item/g) || []).length, 3);
  const arabic = noneHtml({ word: 'مرايا', lang: 'ar', meant: ['مراية'] });
  assert.match(arabic, /قصدك «مراية»؟/);
  assert.match(arabic, /href="\/ar\/\?s=/);
});

test('ten words of script and markup stay words, in the band, the field and the empty answer (12.5)', () => {
  const HOSTILE = [
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    "' onmouseover='alert(1)",
    '</h1><h1>no',
    '<svg/onload=alert(1)>',
    '{{7*7}}',
    '${alert(1)}',
    '<iframe src=//evil.example>',
    'javascript:alert(1)',
    '&#106;avascript:alert(1)',
  ];
  for (const word of HOSTILE) {
    for (
      const html of [
        bandHtml({ word }),
        fieldHtml({ word }),
        noneHtml({ word, meant: [word], children: [{ label: word, to: '/product-category/x/' }] }),
      ]
    ) {
      // every tag the word brought is text now: no raw opening tag of it, and the word itself never stands as written
      assert.ok(!/<script|<img|<iframe|<svg|<!\[CDATA/i.test(html), `${word} → ${html}`);
      if (/[<>&]/.test(word)) assert.equal(html.includes(word), false, `${word} stands as written`);
    }
  }
});

test('a word that is emoji, spaces or a percent sign is still a word (12.6)', () => {
  for (const word of ['😀😀', '   ', '%', '%25', 'مراية 🪞', 'a'.repeat(200)]) {
    const band = bandHtml({ word });
    assert.ok(band.includes('<h1'), word);
    assert.ok(!band.includes('<script'), word);
  }
});
