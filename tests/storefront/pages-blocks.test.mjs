// SF-013 · the import half: which old widget becomes which block, the pictures kept as numbered marks before the text
// is cleaned, the site's own frame left out, and the contact details masked (spec §5, §13.6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockOfWidget, passesThrough } from '../../tools/storefront/blocks-map.mjs';
import { sharedTemplates } from '../../tools/storefront/pages-html.mjs';
import { addressOf, blocksOfPage, marksOf, maskContact, picturesOf } from '../../tools/storefront/page-blocks.mjs';
import { drawBlocks } from '../../storefront/ui/blocks/index.js';

/** A page of the site: the frame it shares with every other page, and the box that belongs to this one alone. */
const page = (inside, at = 0) =>
  `<html><body>
<div data-elementor-type="header" data-elementor-id="111"><div data-widget_type="heading.default">
<h2>Shared header</h2></div></div>
<div data-elementor-type="wp-page" data-elementor-id="${200 + at}">${inside}</div>
</body></html>`;

/** A page of the site with nothing of the frame in it, for the tests that are about the words alone. */
const bare = (inside) =>
  `<html><body><div data-elementor-type="wp-page" data-elementor-id="900">${inside}</div>
</body></html>`;

const box = (kind, inside) =>
  `<div data-elementor-type="wp-post" data-elementor-id="333">
<div data-widget_type="${kind}">${inside}</div></div>`;

test('the frame the site renders on every page is not the page', () => {
  const docs = Array.from({ length: 8 }, (whole, at) => page(box('heading.default', `<h1>Page ${at}</h1>`), at));
  const shared = sharedTemplates(docs);
  assert.ok(shared.has('111'), 'the header the site renders everywhere is shared');
  assert.ok(!shared.has('200'), 'the box of one page alone is not shared');
  const blocks = blocksOfPage(docs[0], shared);
  assert.ok(blocks.length > 0);
  assert.ok(!blocks.some((one) => /Shared header/.test(one.html)), 'the shared header came out as a block');
  assert.ok(blocks.some((one) => /Page 0/.test(one.html)));
});

test('a picture stands as a numbered mark before the text is cleaned', () => {
  const { marked, pictures } = picturesOf('<p>one <img src="https://ibtekr.club/a.webp" alt="a"> two</p>');
  assert.equal(pictures.length, 1);
  assert.equal(pictures[0].src, '/a.webp', 'a picture of the site is its own path');
  assert.match(marked, /\[\[pic:1\]\]/);
  const blocks = blocksOfPage(bare(box('text-editor.default', marked)), new Set());
  assert.deepEqual(marksOf(blocks[0].html), [1]);
  assert.equal(blocks[0].pictures.length, 1, 'the picture the mark names is kept with the block');
});

test('a picture the cleaning drops is not part of the block', () => {
  const html = box('text-editor.default', '<script><img src="/x.webp"></script><p>words</p>');
  const blocks = blocksOfPage(bare(html), new Set());
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].pictures.length, 0);
  assert.deepEqual(marksOf(blocks[0].html), []);
});

test('the contact details of the site are masked, and a value it does not have masks nothing', () => {
  const contact = { phone: '+201012345678', mail: 'hello@ibtekr.club' };
  assert.equal(maskContact('<p>01012345678</p>', contact), '<p>{contact.phone}</p>');
  assert.equal(maskContact('<p>+20 101 234 5678</p>', contact), '<p>{contact.phone}</p>');
  assert.equal(maskContact('<p>hello@ibtekr.club</p>', contact), '<p>{contact.mail}</p>');
  assert.equal(maskContact('<p>01012345678</p>', {}), '<p>01012345678</p>');
});

test('a link of the old site becomes the address the new one serves', () => {
  assert.equal(addressOf('https://ibtekr.club/blog/a/'), '/blog/a/');
  assert.equal(addressOf('https://elsewhere.example/x'), 'https://elsewhere.example/x');
  assert.equal(addressOf('mailto:a@b.c'), 'mailto:a@b.c');
});

test('a wrapper is read through and a widget the new site does not draw makes no block', () => {
  assert.equal(blockOfWidget('wd_marquee.default'), 'skip');
  assert.ok(passesThrough('shortcode.default'));
  assert.equal(blockOfWidget('heading.default'), 'prose');
  assert.equal(blockOfWidget('wd_timeline.default'), 'points');
  assert.equal(blockOfWidget('wd_something_new.default'), 'unknown', 'an unknown widget is not guessed');
});

test('every one of the nine kinds draws a filled block and nothing for an empty one', () => {
  const filled = {
    prose: { kind: 'prose', title: 'A title', rich: '<p>words</p>' },
    feature: { kind: 'feature', title: 'One thing', rich: '<p>words</p>', price: '100 EGP' },
    points: { kind: 'points', items: [{ n: '1', title: 'First', words: 'one' }] },
    team: { kind: 'team', items: [{ name: 'A maker', role: 'Macrame' }] },
    look: { kind: 'look', pic: { src: '/p.webp', set: '400x300' }, spots: [{ x: 40, y: 60, id: 7 }] },
    video: { kind: 'video', id: 'abc123', pic: { src: '/v.webp', set: '400x300' } },
    quotes: { kind: 'quotes', items: [{ words: 'Lovely', name: 'A buyer' }] },
    faq: { kind: 'faq', groups: [{ tab: 'Delivery', items: [{ q: 'When?', rich: '<p>Soon</p>' }] }] },
    form: { kind: 'form', form: { fields: [{ name: 'email', label: 'E-mail', kind: 'email' }] } },
  };
  for (const [kind, block] of Object.entries(filled)) {
    const html = drawBlocks([block], 'en');
    assert.match(html, new RegExp(`data-sf-block="${kind}"`), `${kind} drew nothing`);
    assert.ok(!/\[\[pic:\d+\]\]/.test(html), `${kind} left a picture mark in the page`);
    assert.ok(!/\sstyle\s*=/i.test(html), `${kind} wrote a style attribute`);
    assert.equal(drawBlocks([{ kind }], 'en'), '', `${kind} drew an empty block`);
  }
});

test('a spot stands at the step of five nearest its stored percent, without a style attribute', () => {
  const html = drawBlocks(
    [{ kind: 'look', pic: { src: '/p.webp', set: '400x300' }, spots: [{ x: 41, y: 63, id: 7 }] }],
    'en',
  );
  assert.match(html, /sf-x-40/);
  assert.match(html, /sf-y-65/);
  assert.match(html, /href="\/product\/7\/"/);
});
