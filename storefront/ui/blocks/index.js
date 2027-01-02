// The blocks of a page: its kind, and the drawing of it. A kind nobody knows, and a block with nothing in it, are not
// drawn at all — the page around them is still whole.
import { banner } from './banner.js';
import { tiles } from './tiles.js';
import { make } from './make.js';
import { products } from './products.js';
import { brands } from './brands.js';
import { story } from './story.js';
import { club } from './club.js';
import { posts } from './posts.js';
import { photos } from './photos.js';
import { prose } from './prose.js';
import { feature } from './feature.js';
import { points } from './points.js';
import { team } from './team.js';
import { look } from './look.js';
import { video } from './video.js';
import { quotes } from './quotes.js';
import { faq } from './faq.js';
import { form } from './form.js';
import { coupons } from './coupons.js';
import { imagine } from './imagine.js';

const DRAW = {
  banner,
  tiles,
  make,
  products,
  brands,
  story,
  club,
  posts,
  photos,
  prose,
  feature,
  points,
  team,
  look,
  video,
  quotes,
  faq,
  form,
  coupons,
  imagine,
};

/** The drawing of one block, or '' when it has nothing to show. */
export const drawBlock = (block, lang, at) => {
  if (!block || typeof block !== 'object') return '';
  const draw = DRAW[block.kind];
  return draw ? draw(block, lang, at) : '';
};

/** Every block of a page, in its order, each in its own part of the page. */
export const drawBlocks = (blocks, lang) =>
  (Array.isArray(blocks) ? blocks : [])
    .map((block, i) => drawBlock(block, lang, i))
    .filter(Boolean)
    .join('');
