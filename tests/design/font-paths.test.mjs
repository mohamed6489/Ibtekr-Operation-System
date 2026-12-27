// P7: the page's own font as data, for the three fonts that give outlines.
//
// The engraving file must carry the words as paths for Cairo, Lalezar and Amiri, and as the plan's black-and-white fallback only for the
// other three. So the three have a JSON beside the page's font file: each Arabic letter in its four forms with its outline and advance,
// and lam + alef as one letter. This checks the data is really there — a font with a letter missing from its own data would print that
// letter in nothing at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const FONTS = ['cairo', 'lalezar', 'amiri'];
const FAILING = ['aref', 'reem', 'marhey'];
const load = (slug) => JSON.parse(readFileSync(new URL(`../../design/fonts/paths/${slug}.json`, import.meta.url), 'utf8'));
const FORMS = ['isolated', 'final', 'initial', 'medial'];

test('each of the three fonts has its own data, and the three that fail have none', () => {
  for (const slug of FONTS) {
    const d = load(slug);
    assert.ok(d.letters && Object.keys(d.letters).length > 80, slug + ' carries its letters');
    assert.equal(d.upem > 0, true, slug + ' says the units its outlines are drawn in');
    assert.match(d.file, /\.woff2$/, 'and which file it came from');
  }
  for (const slug of FAILING) {
    assert.equal(existsSync(new URL(`../../design/fonts/paths/${slug}.json`, import.meta.url)), false, slug + ' has no path data: its engraving file is the picture');
  }
});

test('every letter of «كل سنة» and «بكرة» is in all four forms', () => {
  // the words the trial was checked with, and the letters that went wrong once: kaf, lam, seen, noon, teh marbuta, kaf, reh
  const letters = ['0643', '0644', '0633', '0646', '0629', '0628', '0631', '0645'];
  for (const slug of FONTS) {
    const d = load(slug);
    for (const cp of letters) {
      const entry = d.letters[cp];
      assert.ok(entry, `${slug} has ${cp}`);
      for (const form of FORMS) {
        assert.ok(Array.isArray(entry[form]) && entry[form].length >= 1, `${slug} ${cp} ${form}`);
        for (const g of entry[form]) {
          assert.match(g.d, /^[MmLlHhVvCcSsQqTtAaZz0-9. ,-]+$/, 'an outline, not a font reference');
          assert.ok(g.adv >= 0);
        }
      }
    }
  }
});

test('lam + alef is one letter in the data, alone and joined', () => {
  for (const slug of FONTS) {
    const d = load(slug);
    const lig = d.letters.FEFB; // lam + alef, joined on its right side
    assert.ok(lig, slug + ' carries lam + alef');
    assert.ok(lig.isolated || lig.final, slug + ' draws it in the forms a word uses');
    const alef = d.letters.FEFC || d.letters.FEFA;
    assert.ok(alef, slug + ' carries the other side of the pair');
  }
});
