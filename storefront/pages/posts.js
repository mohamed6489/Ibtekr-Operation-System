// SF-013 · the blog list and a topic's list: ten articles a page, newest first, each a picture with its date and its
// topic on it, the title, and the way to read it — and nothing of the old site's (no excerpt, no search box, no
// comment counter, no author picture) (spec §2 elements 1–10).
import { esc, href } from '../ui/escape.js';
import { picture } from '../ui/picture.js';
import { postWords } from '../words/post.js';

/** How many articles one page of the blog holds. */
export const PER_PAGE = 10;

/** The day as the card carries it: the words of the day, in a <time> that says the whole date to a machine. */
function dayHtml({ date, words }) {
  if (!date) return '';
  return `<time class="sf-post-day" datetime="${esc(date)}">${esc(words.day(date))}</time>`;
}

/** The topic on the picture's foot: its own link, and a target a finger can hit. */
function topicHtml({ topic, words }) {
  if (!topic || !topic.to) return '';
  return `<a class="sf-post-topic" href="${href(topic.to)}">${esc(topic.label || words.blogTitle)}</a>`;
}

/** One card: the picture that opens the article, the day and the topic on it, the title, and the button. */
export function cardHtml({ item, words }) {
  if (!item || !item.path) return '';
  const picHtml = item.pic && item.pic.src
    ? picture(item.pic, { alt: item.name || '', sizes: '(min-width:769px) 320px, 100vw', className: 'sf-post-pic' })
    : '<span class="sf-post-pic sf-post-pic-none" aria-hidden="true"></span>';
  return `<li class="sf-post-card" data-sf-post="${esc(item.id)}">
<article class="sf-post-in">
<div class="sf-post-frame"><a class="sf-post-link" href="${href(item.path)}" tabindex="-1" aria-hidden="true"
>${picHtml}</a>${dayHtml({ date: item.date, words })}${topicHtml({ topic: item.topic, words })}</div>
<p class="sf-post-meta">${esc(words.postedBy)} ${esc(words.author)}</p>
<h2 class="sf-post-name"><a class="sf-post-name-a" href="${href(item.path)}">${esc(item.name)}</a></h2>
<a class="sf-post-more" href="${href(item.path)}" aria-label="${esc(words.readMoreOf(item.name || ''))}">${
    esc(words.readMore)
  }</a>
</article></li>`;
}

/** One page number, the current one said so. */
function pageLinkHtml({ n, page, path, words }) {
  const at = n > 1 ? `${path}page/${n}/` : path;
  const here = n === page;
  const clsHtml = esc(here ? 'sf-page sf-page-on' : 'sf-page');
  const currentHtml = here ? ' aria-current="page"' : '';
  return `<a class="${clsHtml}" href="${href(at)}"${currentHtml}>${esc(n)}</a>`;
}

/** The way back a page and on a page, when there is one: two real links with the words the screen uses. */
function arrowHtml({ at, cls, rel, label }) {
  if (!at) return '';
  return `<a class="${esc(cls)}" href="${href(at)}" rel="${esc(rel)}">${esc(label)}</a>`;
}

/** The page numbers: real links, the current one said so, and nothing at all when there is one page. */
export function pagerHtml({ list, path, words }) {
  const pages = Number(list.pages) || 1;
  const page = Number(list.page) || 1;
  if (pages < 2) return '';
  const at = (n) => (n > 1 ? `${path}page/${n}/` : path);
  const links = [];
  links.push(arrowHtml({ at: page > 1 ? at(page - 1) : '', cls: 'sf-pager-prev', rel: 'prev', label: words.prev }));
  for (let n = 1; n <= pages; n += 1) links.push(pageLinkHtml({ n, page, path, words }));
  links.push(arrowHtml({ at: page < pages ? at(page + 1) : '', cls: 'sf-pager-next', rel: 'next', label: words.next }));
  const allHtml = links.join('');
  return `<nav class="sf-pager" aria-label="${esc(words.pagesLabel)}">${allHtml}</nav>`;
}

/** The list itself: the cards, or the sentence a list with nothing in it says. */
export function listHtml({ list, lang = 'en' }) {
  const words = postWords(lang);
  const items = (list && list.items) || [];
  if (!items.length) return `<p class="sf-posts-empty">${esc(words.empty)}</p>`;
  const cardsHtml = items.slice(0, PER_PAGE).map((item) => cardHtml({ item, words })).join('');
  return `<ul class="sf-posts">${cardsHtml}</ul>`;
}

/**
 * The blog's page, or a topic's: its band, the cards and the page numbers. The region the script swaps is the whole of
 * it, so a page change is one answer (element 10).
 */
export function draw({ list, lang = 'en', path = '/blog/', title = '' }) {
  const words = postWords(lang);
  const heading = title || (list && list.head && list.head.name) || words.blogTitle;
  // the articles and the pager stand in one part of the page: that is what the script swaps when a page is asked for
  return `<div class="sf-posts-page" data-sf-region="posts">
${headingHtml({ heading, lang, words })}
<div data-sf-posts>${listHtml({ list, lang })}
${pagerHtml({ list, path, words })}</div></div>`;
}

/** The band over the list: one h1, and on the blog the way back to the home in its own language. */
function headingHtml({ heading, lang, words }) {
  const home = lang === 'ar' ? '/ar/' : '/';
  const backHtml = heading === words.blogTitle
    ? `<a class="sf-band-home" href="${href(home)}">${esc(words.home)}</a>`
    : '';
  return `<div class="sf-band sf-band-posts">${backHtml}<h1 class="sf-band-h">${esc(heading)}</h1></div>`;
}
