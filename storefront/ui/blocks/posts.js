// The last of what the shop wrote: a picture, a name, and the day it was written.
import { esc, href } from '../escape.js';
import { picture } from '../picture.js';
import { homeWords } from '../../words/home.js';
import { onAttr } from './on.js';

/** One article: its picture and its topic, its name, and the day it was written. */
const article = (item, words) => {
  const pictureHtml = item.pic ? picture(item.pic, { alt: item.name, sizes: '(max-width:1023px) 45vw, 300px' }) : '';
  const topicHtml = item.topic ? `<a class="sf-news-t" href="${href(item.topic.to)}">${esc(item.topic.label)}</a>` : '';
  const dayHtml = item.date ? `<time datetime="${esc(item.date)}">${esc(words.day(item.date))}</time>` : '';
  return `<article class="sf-news"><a class="sf-news-pic" href="${
    href(item.path)
  }">${pictureHtml}</a>${topicHtml}<h3 class="sf-news-h"><a href="${href(item.path)}">${
    esc(item.name)
  }</a></h3>${dayHtml}</article>`;
};

/** The last of what the shop wrote, and the way to the rest of it. */
export const posts = (block, lang) => {
  const items = (block.items || []).filter((item) => item && item.name);
  if (!items.length) return '';
  const words = homeWords(lang);
  const articlesHtml = items.map((item) => article(item, words)).join('');
  const buttonHtml = block.to
    ? `<a class="sf-see" href="${href(block.to)}">${esc(block.button || '')}</a>`
    : `<p class="sf-see">${esc(block.button || '')}</p>`;
  return `<section class="sf-posts" data-sf-block="posts"${onAttr(block)}><div class="sf-wrap">
${block.title ? `<h2 class="sf-h2">${esc(block.title)}</h2>` : ''}
<div class="sf-posts-in">${articlesHtml}</div>
${block.button ? buttonHtml : ''}</div></section>`;
};
