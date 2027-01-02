// A picture at the size it is shown: its room kept, the smaller files offered, and the original — a megabyte
// sometimes — never the plain one the browser downloads without asking.
import { esc } from './escape.js';

const SIZE = /^(\d+)(?:x(\d+))?$/; // a width alone is a size too (SF-026 names its files by width: `…-640.webp`)
const scaled = (src, size) => src.replace(/(\.\w+)$/, `-${size}$1`);

/** The sizes of a picture, the original first, as the shop writes them. */
export const sizesOf = (set) => String(set || '').split(/\s+/).filter((one) => SIZE.test(one));

/** The width a file is picked by: the first number of its size. */
const widthOf = (size) => String(size).split('x')[0];

/** The files a picture offers, each with the width the browser picks it by: the original first, then the copies. */
const offeredOf = (src, sizes) =>
  sizes.map((size, i) => `${esc(i === 0 ? src : scaled(src, size))} ${widthOf(size)}w`).join(', ');

/** The largest copy that is not the original, or null when the shop has only the one file. */
const widestOf = (sizes) => (sizes.length ? sizes[sizes.length - 1] : null);

/** The phone's own file, offered to the screens under 1024: the sizes it was made in, its original among them. */
function phoneSource(phone, sizes) {
  const phoneSizes = phone && phone.src ? sizesOf(phone.set) : [];
  if (!phoneSizes.length) return '';
  return `<source media="(max-width:1023px)" srcset="${offeredOf(phone.src, phoneSizes)}" sizes="${esc(sizes)}">`;
}

/** The plain file and the room it keeps: the largest copy that is not the original, and its two numbers. */
function plainOf(pic, all) {
  const copies = all.length > 1 ? all.slice(1) : all;
  const widest = widestOf(copies);
  const [width, height] = (widest || all[0] || '1x1').split('x');
  // a size written as a width alone says nothing about the height, so the original's own height keeps the room it needs
  const original = String(all[0] || '').split('x')[1];
  return { plain: widest ? scaled(pic.src, widest) : pic.src, width, height: height || original || width };
}

/**
 * A picture: `{ src, set }` and the words that stand for it. `sizes` says how wide it is drawn on each screen,
 * `priority` is the one the visitor sees first, and `phone` the file the narrow screens get instead.
 */
export function picture(pic, { alt = '', sizes = '100vw', priority = false, className = '', phone = null } = {}) {
  if (!pic || !pic.src || !/^(https?:\/\/|\/)/i.test(String(pic.src))) return '';
  const all = sizesOf(pic.set);
  const room = plainOf(pic, all);
  const srcsetHtml = offeredOf(pic.src, all.length ? all : all.slice(1));
  return `<picture>${phoneSource(phone, sizes)}<img${className ? ` class="${esc(className)}"` : ''} src="${
    esc(room.plain)
  }" srcset="${srcsetHtml}"
    sizes="${esc(sizes)}" width="${esc(room.width)}" height="${esc(room.height)}" alt="${esc(alt)}"${
    priority ? ' fetchpriority="high"' : ' loading="lazy"'
  }></picture>`;
}
