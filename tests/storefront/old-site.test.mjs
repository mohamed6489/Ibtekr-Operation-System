// SF-013 · D2: the words of a cleaned article are the words of the old one. Three old posts kept beside the test (an
// English one, another English one, and an Arabic one) are read the way the import reads them, and every visible word
// that comes out has to be the words that went in — nothing lost, nothing written twice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { contentOf } from '../../tools/storefront/pages-html.mjs';
import { blocksOfRegion, marksOf, withoutArticleHead } from '../../tools/storefront/page-blocks.mjs';

const DIR = new URL('../fixtures/old-site/', import.meta.url);
const FILES = readdirSync(DIR).filter((one) => one.endsWith('.html')).sort();

/** What a piece of HTML says, with its tags gone and its spacing made one: the words a reader sees. */
const words = (html) =>
  String(html || '')
    .replace(/\[\[pic:\d+\]\]/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#(\d+);/g, (mark, number) => String.fromCharCode(Number(number)))
    .replace(/\s+/g, ' ').trim();

test('the three old posts are there to read', () => {
  assert.equal(FILES.length, 3, FILES.join(' '));
});

for (const file of FILES) {
  test(`${file}: the cleaned article says what the old one said, word for word`, () => {
    const html = readFileSync(new URL(file, DIR), 'utf8');
    const region = contentOf(html, new Set());
    assert.ok(region.html.length > 2000, `${file}: the article was found (${region.from})`);
    const body = withoutArticleHead(region.html);
    assert.doesNotMatch(words(body), /Posted by|نشر بواسطة/, `${file}: the old byline is not part of the article`);
    const blocks = blocksOfRegion(body, {});
    assert.ok(blocks.length > 0, `${file}: the article became blocks`);
    const got = words(blocks.map((one) => one.html).join(' '));
    const want = words(body);
    assert.equal(got, want, `${file}: every word that went in came out`);
    // and the pictures are marks that stand for pictures, never a mark left over
    for (const block of blocks) {
      assert.equal(marksOf(block.html).length, block.pictures.length, `${file}: ${block.kind} keeps its pictures`);
    }
  });
}
