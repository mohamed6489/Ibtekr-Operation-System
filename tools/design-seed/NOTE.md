# NOTE — what changed when the seed moved to the customer's page

The shape (faces, their names, the cut, the first template of every face, the options, the ink, the tabs, the note, the gate and the
templates) comes from `page/products.js` and `page/range.js`. The limits the team sets (photos, letters, safe margin, dpi, file,
size in millimetres) come from `src/data.js`, which is where the page reads them (`page/any.js`: `pics: c.photos, chars:
c.letters, safe: c.margin`). `gate` is the least a product needs and `photos` the most it takes.

## Differences, product by product
- **book**: dpi 300 → —
- **pillow**: size 450×430 → 455×430 mm
- **baby**: photos — → 8 · letters — → 60 · dpi — → —
- **canvas**: photos — → 8 · letters — → 60 · dpi — → —
- **choc**: dpi 300 → — · size 200×140 → 210×210 mm
- **doll**: photos — → 8 · letters — → 60 · dpi — → —
- **memo**: photos 1 → 12 · size 60×60 → 224×168 mm
