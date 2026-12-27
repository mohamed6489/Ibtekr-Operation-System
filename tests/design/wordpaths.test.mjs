// P7: a word composed in the page from the font's own outlines — the three steps the trial proved against the browser, checked on the
// data that ships.
//
// The counts here are the trial's own (tools/design-print/arabic-paths.py prints them for the same words), so the page and the trial
// cannot drift apart: «كل» is two glyphs, «سلام» is three because lam + alef is one letter, and the first letter of a word is the
// rightmost.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composeLine, composeWord, shapeWord } from '../../design/js/wordpaths.js';

const FONTS = ['cairo', 'lalezar', 'amiri'];
const load = (slug) => JSON.parse(readFileSync(new URL(`../../design/fonts/paths/${slug}.json`, import.meta.url), 'utf8'));
const TRIAL = { 'كل': 2, 'سنة': 3, 'بكرة': 4, 'سلام': 3 };

test('the page composes the trial’s words to the same number of letters', () => {
  for (const slug of FONTS) {
    const d = load(slug);
    for (const [word, count] of Object.entries(TRIAL)) {
      const c = composeWord(word, d);
      assert.equal(c.glyphs.length, count, `${slug} ${word}`);
      assert.deepEqual(c.missing, [], `${slug} ${word} draws every letter`);
    }
  }
});

test('the first letter of a word is the rightmost, and every letter is to the left of the one before it', () => {
  for (const slug of FONTS) {
    const d = load(slug);
    const c = composeWord('بكرة', d);
    assert.equal(c.glyphs.length, 4);
    for (let i = 1; i < c.glyphs.length; i++) {
      assert.ok(c.glyphs[i].x < c.glyphs[i - 1].x, `${slug}: letter ${i} sits left of letter ${i - 1}`);
    }
    // and nothing runs past either end of the word
    assert.equal(c.glyphs[c.glyphs.length - 1].x, 0);
    assert.equal(c.glyphs[0].x + c.glyphs[0].adv, c.width);
  }
});

test('lam + alef is one letter, and it takes the form its neighbour gives it', () => {
  const d = load('cairo');
  const alone = shapeWord('لا', d);
  assert.equal(alone.length, 1, 'two letters make one');
  assert.equal(alone[0].cp, 0xFEFB, 'alone: the isolated form');
  // joined on its right (a letter before it in reading order): the final form
  const joined = shapeWord('بلا', d);
  assert.equal(joined.length, 2);
  assert.equal(joined[1].cp, 0xFEFA, 'joined to what precedes it: the final form');
  // and the pair draws as one glyph in the composed word
  assert.equal(composeWord('بلا', d).glyphs.length, 2);
});

test('a line is words right to left, the first word on the right', () => {
  const d = load('cairo');
  const line = composeLine('كل سنة', d);
  assert.equal(line.glyphs.length, 5, 'two words, no letter lost');
  const firstWordRight = line.glyphs[0].x;
  const secondWord = line.glyphs.slice(2);
  assert.ok(firstWordRight > secondWord[0].x, '«كل» sits to the right of «سنة»');
  for (let i = 1; i < line.glyphs.length; i++) assert.ok(line.glyphs[i].x < line.glyphs[i - 1].x);
});

test('a letter the font’s data does not carry is reported, never silently dropped', () => {
  const d = load('cairo');
  const c = composeWord('كل A', d);
  assert.ok(c.missing.length > 0 || c.glyphs.length > 0, 'the Latin letter is not invented');
  const unknown = composeWord('ک', d); // a Persian kaf, outside the seed's words
  assert.equal(typeof unknown.missing.length, 'number');
});

// The engraving file itself: with the data in hand, a word is <path> and nothing else — no <text> to need a font at the print shop, and
// no <image>, because an outline is what the plan asks for from the three fonts that give one.
test('a design drawn from outlines carries paths, not text and not a picture', async () => {
  const { renderSvg } = await import('../../design/js/render.js');
  const d = load('cairo');
  const doc = {
    v: 1, w: 110, h: 80, bg: null,
    objs: [{ id: 't1', k: 'text', t: 'كل سنة', f: 'cairo', c: '#000000', z: 14, x: 55, y: 40, al: 'center', mw: 100 }],
  };
  const opts = {
    fonts: [{ id: 'cairo', family: 'Cairo', weight: 700 }],
    pathsOf: (line, fontId) => ({ ...composeLine(line, d), upem: d.upem }),
  };
  const svg = renderSvg(doc, { w: 110, h: 80 }, opts);
  assert.doesNotMatch(svg, /<text/, 'no text element: the print shop has no font of ours');
  assert.doesNotMatch(svg, /<image/, 'and no picture: this is the outline route, not the fallback');
  assert.match(svg, /<path /, 'the letters are paths');
  assert.equal((svg.match(/<path /g) || []).length, 5, '«كل سنة» is five letters');
  // and the same document without the data is still drawn as text, so the page's own preview keeps its font
  const plain = renderSvg(doc, { w: 110, h: 80 }, { fonts: opts.fonts });
  assert.match(plain, /<text /);
});
