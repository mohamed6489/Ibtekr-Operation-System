// SF-013 · one page of the site that is not a list and not an article: its band, its one h1, and the blocks the
// import read out of the old page, in the order the old page kept them (spec §5).
import { esc, href } from '../ui/escape.js';
import { drawBlocks } from '../ui/blocks/index.js';
import { pageWords } from '../words/page.js';

/** The band over the page: the way back to the home in its own language, and never a second heading. */
function bandHtml({ lang, words }) {
  const home = lang === 'ar' ? '/ar/' : '/';
  return `<div class="sf-band sf-band-page"><a class="sf-band-home" href="${href(home)}">${esc(words.home)}</a></div>`;
}

/** The page whole: the band, the heading the old page had, and its blocks under it. */
export function draw({ page, blocks = [], lang = 'en', withHeading = true }) {
  const words = pageWords(lang);
  const heading = (page && (page.heading || page.title)) || '';
  const blocksHtml = drawBlocks(blocks, lang);
  return `<article class="sf-page-body">
${bandHtml({ lang, words })}
${withHeading ? `<h1 class="sf-page-h">${esc(heading)}</h1>` : ''}
${blocksHtml}</article>`;
}
