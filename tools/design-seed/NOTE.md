# NOTE — what changed when the seed moved to the customer's page

The shape (faces, their names, the cut, the first template of every face, the options, the ink, the tabs, the note, the gate and the
templates) comes from `page/products.js` and `page/range.js`. The limits the team sets (photos, letters, safe margin, dpi, file,
size in millimetres) come from `src/data.js`, which is where the page reads them (`page/any.js`: `pics: c.photos, chars:
c.letters, safe: c.margin`). `gate` is the least a product needs and `photos` the most it takes.

## Differences, product by product
- **wood**: dpi 0 → 600
- **glass**: dpi 0 → 600
- **nb**: dpi 0 → 600
- **pen**: dpi 0 → 600
- **neck**: dpi 0 → 600
- **brace**: dpi 0 → 600
- **choc**: size 200×140 → 200×200 mm
- **memo**: photos 1 → 12 · size 60×60 → 224×168 mm

## The cups' white engraving (review of p3-fix1, second review, point 5)

The prototype puts the product's own picture under the design (`page/app.js`, the layers), so the etched glass reads white against
the glass and not against the page's cream. The page here has no product picture under the design yet; it belongs to P5 (the preview
and the cart), so it is written here and not done now.
