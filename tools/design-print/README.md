# The print file's words, as paths (P7, first step)

PLAN section 7 says: before any of the four print files is built, try Arabic → SVG paths on two words and send the sample. This is
that trial, and it holds.

    python3 tools/design-print/arabic-paths.py الفتح سلام      # writes arabic-paths.trial.svg

It reads the page's own font file (`design/fonts/*.woff2`), gives each letter the form its neighbours give it, joins lam + alef into
one letter, and writes the outlines as `<path>` — no font, no library and no browser at print time. What it does with the words:

- **the letters join**: «كل سنة» comes out ك joined to ل, and س to ن to ة, not five separate letters;
- **the order is right**: the first word is the rightmost, and inside a word the first letter is the rightmost;
- **lam + alef is one letter**: «سلام» draws س + لا + م, and the ligature takes its final form when a letter joins it from the right.

## What is not done here, and must not be read as done

- This is a **build-time trial in Python**, not the page. For the print file the page needs the outlines as data: the same extraction
  can write one JSON per font (its joined forms' paths and advances, a few tens of KB) that the page ships beside the page's own files,
  the way the mug's warp map is shipped. The page then composes a word from that JSON — the same three steps as here, in JavaScript.
- Only the **presentation forms** are used: no GSUB feature beyond lam + alef (no «الله» ligature), and no GPOS, so **harakat** would
  not sit where they belong. A design with diacritics needs that before it can be printed as paths — and the fonts' harakat are not in
  the presentation forms at all.
- No **mixed direction**: a line that mixes Latin and Arabic is not ordered here; each word is laid out on its own.
- Only **Cairo** has been tried. The other five fonts have their own files and must be checked the same way before the renderer is
  built on this.
