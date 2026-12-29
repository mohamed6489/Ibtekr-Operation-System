# Trial copies — not reviewed, not for `main`

What the acceptance tests of the storefront packages were checked against, kept here so it is not lost with the machine it was written on.

| Package | What | Where |
|---|---|---|
| SF-006 | the read functions (0381, without the words of 0383) and its test | `trial/sf-006/` |
| SF-007 | the maker's book: the tables, the writer, both tests | `trial/sf-007/` |
| SF-009 | the home page: `storefront/ui/{picture,card,blocks}.js`, `storefront/src/{blocks.css,shop.js}`, and its two tests in their places | the tree itself |
| SF-010 … SF-013 | the four other browsing screens of the old site, read element by element (`<screen>.md`), and what a second reader found wrong or missing in each (`<screen>-check.md` — it wins over the first) | `trial/specs/` |
| the tests of SF-009 | the 63 ways the trial was broken to see that the tests notice (`breaks.py`), and the scripts that measure and picture a page | `trial/sf-009/` |
