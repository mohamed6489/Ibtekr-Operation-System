// SF-013 · one article: the band that leads back to the blog, the topic, the title, the day it was published, its
// picture, its body in pieces of `rich`, and the two ways on — newer, older — with two more of its topic under it
// (spec §2 elements 11–19). No tags, no comments, no author box, no contents list.
import '../lib/rich.js'; // registers IBRich
import { esc, href } from '../ui/escape.js';
import { picture } from '../ui/picture.js';
import { postWords } from '../words/post.js';
import { cardHtml } from './posts.js';
import { drawBlocks } from '../ui/blocks/index.js';
import { marksHtml } from '../ui/blocks/marks.js';

const { html: richHtml } = globalThis.IBRich;

/** The band over the article: the word Blog, as a link, and never a second heading. */
function bandHtml({ lang, words }) {
  const blog = lang === 'ar' ? '/ar/blog/' : '/blog/';
  return `<div class="sf-band sf-band-post"><a class="sf-band-back" href="${href(blog)}">${
    esc(words.blogTitle)
  }</a></div>`;
}

/** The topic of the article, as its own link, under the band. */
function topicHtml({ topic, words }) {
  if (!topic || !topic.to) return '';
  return `<a class="sf-post-topic sf-post-topic-head" href="${href(topic.to)}">${esc(topic.label)}</a>`;
}

/** "Posted by Ibtekr club on April 28, 2026" — the only date the page shows, and no comment bubble beside it. */
function metaHtml({ post, words }) {
  const day = post && post.date ? words.fullDay(post.date) : '';
  const whenHtml = day
    ? ` <span class="sf-post-on">${esc(words.on)}</span> <time datetime="${esc(post.date)}">${esc(day)}</time>`
    : '';
  return `<p class="sf-post-meta sf-post-meta-head">${esc(words.postedBy)} ${esc(words.author)}${whenHtml}</p>`;
}

/** The article's own picture, at the column's width, with its room kept so the page does not move. */
function featureHtml({ pic, title }) {
  if (!pic || !pic.src) return '';
  return `<figure class="sf-post-feature">${
    picture(pic, {
      alt: title || '',
      priority: true,
      sizes: '(min-width:1024px) 720px, 100vw',
      className: 'sf-post-feature-pic',
    })
  }</figure>`;
}

/**
 * One block of the body. A block the import read carries its cleaned html and its pictures; one the catalogue writes
 * carries `rich` pieces. Both are drawn the same way, and a kind that is not prose draws as its own block.
 */
function blockHtml(block, lang) {
  if (!block || typeof block !== 'object') return '';
  if (block.kind !== 'prose') return drawBlocks([block], lang);
  const headHtml = block.title ? `<h2>${esc(block.title)}</h2>` : '';
  const kickerHtml = block.kicker ? `<p class="sf-kicker">${esc(block.kicker)}</p>` : '';
  const bodyHtml = block.html
    ? marksHtml(block.html, block.pictures, '(min-width:1024px) 720px, 100vw')
    : richHtml(block.rich || [], { esc, href, picture });
  return `<section class="sf-prose" data-sf-block="prose">${kickerHtml}${headHtml}${bodyHtml}</section>`;
}

/** The body of the article: its blocks, in the order the page keeps them. */
export function bodyHtml({ blocks = [], lang = 'en' }) {
  const bodyHtml = (blocks || []).map((block) => blockHtml(block, lang)).filter(Boolean).join('');
  return bodyHtml ? `<div class="sf-post-body">${bodyHtml}</div>` : '';
}

/** The two ways on: newer, the list, older — a middle button that leads back to the blog in both directions. */
function waysHtml({ post, lang, words }) {
  const blog = lang === 'ar' ? '/ar/blog/' : '/blog/';
  const one = (at, label, cls) => {
    if (!at || !at.to) return '';
    const saidHtml = at.label ? ` <span>${esc(at.label)}</span>` : '';
    return `<a class="${esc(cls)}" href="${href(at.to)}">${esc(label)}${saidHtml}</a>`;
  };
  const newerHtml = one(post && post.newer, words.newer, 'sf-way sf-way-newer');
  const olderHtml = one(post && post.older, words.older, 'sf-way sf-way-older');
  if (!newerHtml && !olderHtml) return '';
  const listHtml = `<a class="sf-way sf-way-list" href="${href(blog)}">${esc(words.back)}</a>`;
  return `<nav class="sf-ways" aria-label="${esc(words.blogTitle)}">${newerHtml}${listHtml}${olderHtml}</nav>`;
}

/** The two newest other articles of the same topic, as the list's own cards. */
function relatedHtml({ post, lang, words }) {
  const items = (post && post.related) || [];
  if (!items.length) return '';
  const cardsHtml = items.slice(0, 2).map((item) => cardHtml({ item, words })).join('');
  return `<section class="sf-related"><h2 class="sf-related-h">${
    esc(words.related)
  }</h2><ul class="sf-posts">${cardsHtml}</ul></section>`;
}

/** One article, whole: the band, the head of it, its picture, its body, the ways on and its topic's other articles. */
export function draw({ page, post = null, blocks = [], lang = 'en' }) {
  const words = postWords(lang);
  const title = (page && page.heading) || (page && page.title) || '';
  const topicLineHtml = topicHtml({ topic: post && post.topic, words });
  const metaLineHtml = metaHtml({ post, words });
  return `<article class="sf-post-page">
${bandHtml({ lang, words })}
<header class="sf-post-head">${topicLineHtml}<h1 class="sf-post-title">${esc(title)}</h1>${metaLineHtml}</header>
${featureHtml({ pic: page && page.picture, title })}
${bodyHtml({ blocks, lang })}
${waysHtml({ post, lang, words })}
${relatedHtml({ post, lang, words })}</article>`;
}
