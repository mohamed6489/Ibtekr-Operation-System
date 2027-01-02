// SF-011 · the pictures: a strip that scrolls with the finger, one dot per picture, thumbnails under it, and a way to
// see one whole. One picture = no dots and no thumbnails; no picture = a box of the product's own shape (§2 rows 4–7).
import { bdi, esc, href } from '../escape.js';
import { picture } from '../picture.js';

/** The shape of the product's own picture, from the size the shop wrote first: 877x1002 becomes 877/1002. */
function ratioOf(images) {
  const set = (images[0] && images[0].set) || '';
  const found = /^(\d+)x(\d+)/.exec(String(set).trim());
  return found ? `${found[1]}/${found[2]}` : '877/1002';
}

/** One slide: the picture, its own alt, and the first one asked for before the rest. */
function slideHtml(image, index, product, words) {
  const alt = image.alt || words.alt(product.name, index + 1);
  const picHtml = picture({ src: image.src, set: image.set }, {
    alt,
    sizes: '(min-width:1024px) 50vw, 100vw',
    priority: index === 0,
  });
  return `<li class="sf-slide" data-sf-slide="${esc(index)}">${picHtml}</li>`;
}

/** One dot: which picture it goes to, and the first one marked. */
const dotHtml = (index, on) =>
  `<button class="sf-dot${on ? ' sf-dot-on' : ''}" type="button" data-sf-dot="${esc(index)}" aria-label="${
    esc(index + 1)
  }"></button>`;

/** The dots, and the counter when there are more pictures than dots (nine). */
function dotsHtml(count) {
  if (count < 2) return '';
  const ones = Array.from({ length: Math.min(count, 9) }, (_, i) => dotHtml(i, i === 0)).join('');
  const counterHtml = count > 9 ? `<p class="sf-count-pics" data-sf-pics>${esc('1 / ' + count)}</p>` : '';
  const dotsHtml = ones + counterHtml;
  return `<div class="sf-dots" data-sf-dots>${dotsHtml}</div>`;
}

/** One thumbnail: a link to the file itself, so it does something with no script at all. */
function thumbHtml(image, index, words) {
  const picHtml = picture({ src: image.src, set: image.set }, { alt: '', sizes: '122px' });
  return `<li class="sf-thumb${index === 0 ? ' sf-thumb-on' : ''}"><a class="sf-thumb-link" href="${
    href(image.src)
  }" data-sf-thumb="${esc(index)}" aria-label="${esc(words.thumb(index + 1))}">${picHtml}</a></li>`;
}

/** One badge: what it says, and which of the two it is. */
const badgeHtml = (kind, said) => `<span class="sf-pbadge sf-pbadge-${esc(kind)}">${bdi(said)}</span>`;

/** The badges over the picture: the discount, and sold out when the shop has none. */
function badgesHtml(product, words) {
  const offHtml = product.off != null && product.off >= 1 ? badgeHtml('off', words.off(product.off)) : '';
  const outHtml = product.stock === 'out' ? badgeHtml('out', words.soldOut) : '';
  return offHtml || outHtml ? `<div class="sf-pbadges">${offHtml}${outHtml}</div>` : '';
}

/** The box a product with no picture keeps, at the shape its page would have had. */
function noneHtml(ratio, words) {
  return `<div class="sf-shot sf-shot-none" data-sf-ratio="${esc(ratio)}"><p class="sf-none">${
    esc(words.noPicture)
  }</p></div>`;
}

/** The viewer the enlarge button opens: the picture whole, and the three ways on to the others and out. */
const viewerHtml = (words) =>
  `<dialog class="sf-viewer" data-sf-viewer aria-label="${esc(words.gallery)}">
<div class="sf-viewer-in"><img class="sf-viewer-img" data-sf-viewer-img src="" alt="">
<button class="sf-viewer-x" type="button" data-sf-viewer-close aria-label="${esc(words.viewerClose)}">×</button>
<button class="sf-viewer-b sf-viewer-prev" type="button" data-sf-viewer-prev aria-label="${
    esc(words.viewerPrev)
  }">‹</button><button class="sf-viewer-b sf-viewer-next" type="button" data-sf-viewer-next
aria-label="${esc(words.viewerNext)}">›</button></div></dialog>`;

/** The whole gallery: the strip, the dots, the thumbnails and the way to see one whole. */
export function gallery({ product, words }) {
  const images = (product.images || []).filter((one) => one && one.src);
  const ratio = ratioOf(images);
  if (!images.length) return `<div class="sf-gallery" data-sf-gallery>${noneHtml(ratio, words)}</div>`;
  const slidesHtml = images.map((image, i) => slideHtml(image, i, product, words)).join('');
  const thumbsHtml = images.length > 1
    ? `<ul class="sf-thumbs" data-sf-thumbs>${images.map((image, i) => thumbHtml(image, i, words)).join('')}</ul>`
    : '';
  const zoomHtml = `<a class="sf-zoom" href="${href(images[0].src)}" data-sf-zoom aria-label="${esc(words.enlarge)}">${
    esc(words.enlarge)
  }</a>`;
  return `<div class="sf-gallery" data-sf-gallery aria-label="${esc(words.gallery)}">${
    badgesHtml(product, words)
  }<div class="sf-shots" data-sf-shots><ul class="sf-slides" data-sf-slides
  data-sf-ratio="${esc(ratio)}">${slidesHtml}</ul></div>${zoomHtml}${dotsHtml(images.length)}${thumbsHtml}${
    viewerHtml(words)
  }</div>`;
}
