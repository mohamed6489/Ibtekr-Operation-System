// SF-039 §3 · the `made` product layout: for the made-to-order piece — the steps, the lead time and the customisation come
// above the buy column (the caller puts them there), because what the buyer needs to know first is «هيتعمل إمتى وإزاي».
// The desktop arrangement is one column with the pictures first; the phone is the same page as the other two.
export const made = ({ galleryHtml, sideHtml }) =>
  `<div class="sf-product-top" data-sf-layout="made">${galleryHtml}<div class="sf-product-side">${sideHtml}</div></div>`;
