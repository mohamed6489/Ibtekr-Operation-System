// The tiles: a picture and a name each, side by side, each one a link to its own list.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { onAttr } from './on.js';

/** The tiles of the shop: two lines of them that run under the finger on a phone, four in a line above it. */
export const tiles = (block) => {
  const all = (block.tiles || []).filter((tile) => tile && tile.label);
  if (!all.length) return '';
  const tilesHtml = all.map((tile) => {
    const drawnHtml = tile.pic ? picture(tile.pic, { alt: tile.label, sizes: '(max-width:1023px) 45vw, 270px' }) : '';
    return `<a class="sf-tile" href="${href(tile.to)}">${drawnHtml}<span class="sf-tile-n">${
      esc(tile.label)
    }</span></a>`;
  }).join('');
  return `<section class="sf-tiles" data-sf-block="tiles"${onAttr(block)}><div class="sf-wrap">
${block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : ''}
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<div class="sf-tiles-in">${tilesHtml}</div></div></section>`;
};
