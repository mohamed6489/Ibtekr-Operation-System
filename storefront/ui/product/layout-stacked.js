// SF-039 §3 · the `stacked` product layout: the pictures at full width, one under another, and the buy column under them.
// On the phone all three layouts are the same page — this file only changes the desktop arrangement, so nothing here is
// hidden or repeated by width; the grid in product.css does the work.
export const stacked = ({ galleryHtml, sideHtml }) =>
  `<div class="sf-product-top" data-sf-layout="stacked">${galleryHtml}<div class="sf-product-side">${sideHtml}</div></div>`;
