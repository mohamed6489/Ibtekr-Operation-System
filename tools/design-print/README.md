# The print file's words, as paths (P7, first step)

PLAN section 7 says: before any of the four print files is built, try Arabic → SVG paths on two words and send the sample. This is
that trial, and it holds.

    python3 tools/design-print/arabic-paths.py الفتح سلام      # writes arabic-paths.trial.svg

It reads the page's own font file (`design/fonts/*.woff2`), gives each letter the form its neighbours give it, joins lam + alef into
one letter, and writes the outlines as `<path>` — no font, no library and no browser at print time. What it does with the words:

- **the letters join**: «كل سنة» comes out ك joined to ل, and س to ن to ة, not five separate letters;
- **the order is right**: the first word is the rightmost, and inside a word the first letter is the rightmost;
- **lam + alef is one letter**: «سلام» draws س + لا + م, and the ligature takes its final form when a letter joins it from the right.

Checked against the browser, the way the review asked: the same words drawn as live text in the page's own font and as paths, at the
same size and on the same canvas. «كل سنة», «بكرة» and «سلام» match in order and in form. Two things were wrong in the first trial and
are fixed here, both found by that comparison:

- the letters were drawn from their **bare codepoints**, not from their joined forms — «كل» came out with the lam before the kaf;
- the font is **variable** (weight on an axis), so the paths came out at the font's default 400 while the page shows 700. The tool now
  instances the weight the page uses.

## What is not done here, and must not be read as done

- This is a **build-time trial in Python**, not the page. For the print file the page needs the outlines as data: the same extraction
  can write one JSON per font (its joined forms' paths and advances, a few tens of KB) that the page ships beside the page's own files,
  the way the mug's warp map is shipped. The page then composes a word from that JSON — the same three steps as here, in JavaScript.
- Only the **presentation forms** are used: no GSUB feature beyond lam + alef (no «الله» ligature), and no GPOS, so **harakat** would
  not sit where they belong. A design with diacritics needs that before it can be printed as paths — and the fonts' harakat are not in
  the presentation forms at all.
- No **mixed direction**: a line that mixes Latin and Arabic is not ordered here; each word is laid out on its own.
- `tests/design/arabic-paths.test.mjs` holds the two that failed once: the first letter of a word is the rightmost, and lam + alef is
  one letter. It skips itself when python3 + fontTools + brotli are not on the machine.
- Only **Cairo** has been tried. The other five fonts have their own files and must be checked the same way before the renderer is
  built on this.
