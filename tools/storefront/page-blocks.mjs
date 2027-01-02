// SF-013 · one old page → the blocks the new site draws for it. The pictures are taken out as numbered marks before
// the text is cleaned (cleanHtml drops an <img>, so a mark has to stand in its place first), and every same-site link
// becomes the address the new site serves.
import { readFileSync } from 'node:fs';
import { cleanHtml } from '../../storefront/lib/clean-html.js';
import { contentOf, sharedTemplates, widgetsInOrder } from './pages-html.mjs';
import { blockOfWidget } from './blocks-map.mjs';

const SITE = 'https://ibtekr.club';
const PIC_MARK = /\[\[pic:(\d+)\]\]/g;

/** The address the new site serves for a link of the old one: same site → its own path, another site → itself. */
export function addressOf(href) {
  const raw = String(href || '').trim();
  if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:')) return raw;
  if (!raw.startsWith(SITE)) return raw;
  const path = raw.slice(SITE.length) || '/';
  return path.startsWith('/') ? path : `/${path}`;
}

/** A link of the page, made the one the new site serves, and marked when it leaves the site. */
const linkTag = (tag) => {
  const href = (attrsOfTag(tag)['href'] || '').trim();
  if (!href) return tag;
  const to = addressOf(href);
  return tag.replace(/\shref\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, ` href="${to}"`) +
    (to.startsWith('http') && !to.startsWith(SITE) ? '' : '');
};

const attrsOfTag = (tag) => {
  const out = {};
  for (const found of String(tag).matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    out[found[1].toLowerCase()] = found[3] ?? found[4] ?? found[5] ?? '';
  }
  return out;
};

/**
 * The pictures of a piece of HTML, in the order they stand, each with the number that marks its place. The mark is
 * `[[pic:n]]`, written where the picture stood, so the words after cleaning still say a picture belongs there.
 */
export function picturesOf(html) {
  const pictures = [];
  const marked = String(html || '').replace(/<img\b[^>]*>/gi, (tag) => {
    const attrs = attrsOfTag(tag);
    const src = attrs.src || attrs['data-src'] || '';
    if (!src) return '';
    pictures.push({
      n: pictures.length + 1,
      src: addressOf(src),
      alt: attrs.alt || '',
      width: attrs.width || '',
      height: attrs.height || '',
    });
    return `[[pic:${pictures.length}]]`;
  });
  return { marked, pictures };
}

/**
 * The words of a block: its pictures marked, its links made the new site's, then cleaned as the site may show them.
 * A picture whose mark the cleaning drops (one that stood in a script or a comment) is not part of the block, and the
 * marks that are left are numbered again from one so they follow the list.
 */
export function wordsOfBlock(html, contact = {}) {
  const { marked, pictures } = picturesOf(html);
  const linked = maskContact(marked.replace(/<a\b[^>]*>/gi, linkTag), contact);
  const kept = cleanParts(linked).replace(/>\s+</g, '><').replace(/[ \t]*\n[ \t]*/g, '\n').trim();
  const alive = marksOf(kept);
  const again = new Map(alive.map((old) => [old, alive.indexOf(old) + 1]));
  const renumbered = kept.replace(PIC_MARK, (mark, n) => `[[pic:${again.get(Number(n))}]]`);
  const keptPictures = alive.map((old) => ({ ...pictures[old - 1], n: again.get(old) }));
  return { html: renumbered, pictures: keptPictures };
}

/**
 * The site's own phone and address taken out of a page's words (spec 13.6): a page holds `{contact.phone}` and
 * `{contact.mail}` and the value is filled when the block is drawn, so no number is stored in a page. Every shape the
 * same number is written in is masked, and a value the site does not have masks nothing.
 */
export function maskContact(html, contact = {}) {
  let out = String(html || '');
  for (const [value, mark] of [[contact.phone, '{contact.phone}'], [contact.mail, '{contact.mail}']]) {
    if (!value) continue;
    out = out.replace(patternOf(value), mark);
  }
  return out;
}

/**
 * The shape one contact value is written in: its digits, with whatever spaces, dashes and brackets the page put
 * between them, and a leading 0 or +20 accepted for a number the site keeps in one of those forms.
 */
function patternOf(value) {
  const raw = String(value).trim();
  if (raw.includes('@')) return new RegExp(raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('20') ? digits.slice(2) : digits;
  const body = local.split('').join('[\\s()+-]*');
  return new RegExp(`(?:\\+?20[\\s()+-]*)?0?${body}(?!\\d)`, 'g');
}

/**
 * The words cleaned a piece at a time. A whole article in one call loses its tail: the cleaner gives up on a page with
 * too many tags left open, and an old article always has some. Each paragraph, heading, list and figure is cleaned on
 * its own, so nothing of the article is dropped, and what is not one of those stands as it is.
 */
export function cleanParts(html) {
  const text = String(html || '');
  const PARTS = /<(p|h[1-6]|ul|ol|li|blockquote|figure|table)\b[\s\S]*?<\/\1>/gi;
  const out = [];
  let at = 0;
  for (const found of text.matchAll(PARTS)) {
    if (found.index > at) out.push(cleanHtml(text.slice(at, found.index)));
    out.push(cleanHtml(found[0]));
    at = found.index + found[0].length;
  }
  if (at < text.length) out.push(cleanHtml(text.slice(at)));
  return out.join('').trim();
}

/**
 * A post's words without the old theme's article head: the topic, the title and the byline with its avatar and its
 * comment count. The new page draws all of that itself, so keeping it would print it twice.
 */
export function withoutArticleHead(html) {
  const text = String(html || '');
  // the theme writes the byline in a span of its own: a bare mention of it in a script is not the article's head
  const at = text.search(/<span[^>]*>\s*(?:Posted by|نشر بواسطة)\s*<\/span>/);
  if (at < 0) return text;
  // the byline sits in a box of its own: the head ends where that box closes
  const after = text.slice(at);
  const close = after.search(/<\/div>\s*<\/div>/);
  if (close < 0) return text;
  return after.slice(close + '</div></div>'.length).trim();
}

/** The pictures a block's own words name, in the order of their marks. */
export function marksOf(html) {
  return [...String(html || '').matchAll(PIC_MARK)].map((found) => Number(found[1]));
}

/** Whether a piece of HTML says anything once its tags are gone. */
const hasWords = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().length > 0;

/** What a wrapper holds: its own words without the tag that wraps them, so reading it again cannot meet itself. */
const innerOf = (html) => String(html || '').replace(/^\s*<[^>]*>/, '');

/**
 * Every widget of one page that becomes a block, in the order it stands. A wrapper is read through, and a widget the
 * new site does not draw is left out.
 */
/** Every block of one region of a page, in the order it stands: the region read, without asking where it is. */
export function blocksOfRegion(regionHtml, contact = {}) {
  const blocks = [];
  const walk = (region, depth) => {
    for (const widget of widgetsInOrder(region)) {
      const kind = blockOfWidget(widget.kind, widget.html);
      if (kind === 'through' && depth < 6) walk(innerOf(widget.html), depth + 1);
      else if (kind !== 'skip' && kind !== 'through') {
        blocks.push({ kind, source: widget.kind, ...wordsOfBlock(widget.html, contact) });
      }
    }
  };
  walk(regionHtml, 0);
  if (!blocks.length && hasWords(regionHtml)) {
    blocks.push({ kind: 'prose', source: 'article', ...wordsOfBlock(regionHtml, contact) });
  }
  return blocks;
}

/** Every widget of one page that becomes a block, in the order it stands: the region found first, then read. */
export function blocksOfPage(html, shared = new Set(), contact = {}, depth = 0) {
  const blocks = [];
  const walk = (region) => {
    for (const widget of widgetsInOrder(region)) {
      const kind = blockOfWidget(widget.kind, widget.html);
      if (kind === 'through' && depth < 6) walk(innerOf(widget.html));
      else if (kind !== 'skip' && kind !== 'through') {
        blocks.push({ kind, source: widget.kind, ...wordsOfBlock(widget.html, contact) });
      }
    }
  };
  const region = contentOf(html, shared);
  walk(region.html);
  // a page the site wrote without its builder keeps its words in the theme's own <article>: one piece of prose, with
  // its pictures marked like any other block
  if (!blocks.length && region.from === 'article' && hasWords(region.html)) {
    blocks.push({ kind: 'prose', source: 'article', ...wordsOfBlock(region.html, contact) });
  }
  return blocks;
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.log('usage: node tools/storefront/page-blocks.mjs <file.html>');
    return;
  }
  const blocks = blocksOfPage(readFileSync(file, 'utf8'));
  const kinds = new Map();
  for (const block of blocks) kinds.set(block.kind, (kinds.get(block.kind) || 0) + 1);
  console.log(blocks.length, 'blocks', [...kinds.entries()].map(([one, many]) => `${one}:${many}`).join(' '));
  for (const block of blocks.slice(0, 6)) {
    console.log(
      '--',
      block.kind,
      '| pictures',
      block.pictures.length,
      '| marks',
      marksOf(block.html).join(','),
      '|',
      block.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90),
    );
  }
}

if (process.argv[1] && process.argv[1].endsWith('page-blocks.mjs')) main();
