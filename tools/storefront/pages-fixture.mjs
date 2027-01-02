// SF-013 · the fixture the pages are seeded from: every page of the old site, read into the blocks the new one draws.
// It writes tests/fixtures/pages-2026-12.json, which 0455 seeds from and the old-site test compares against.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { contentOf, sharedTemplates } from './pages-html.mjs';
import { blocksOfRegion, withoutArticleHead } from './page-blocks.mjs';
import { folderOf, headOf } from './words-of-pages.mjs';

const FIXTURE = fileURLToPath(new URL('../../tests/fixtures/pages-2026-12.json', import.meta.url));

const arg = (name, def = '') => {
  const at = process.argv.indexOf('--' + name);
  return at > 0 && process.argv[at + 1] ? process.argv[at + 1] : def;
};

/** What a document is: a post unless it is the blog's own listing, which the crawler filed with the posts. */
function kindOf(url, folder) {
  if (/^\/(ar\/)?blog\/?$/.test(new URL(url).pathname)) return 'page';
  if (folder === 'posts') return 'post';
  return folder === 'topics' ? 'topic' : 'page';
}

/** The day the fixture was read, in the shop's own day rather than the machine's. */
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });

/** The modified day a page declares, which the article's own line carries. */
const modifiedOf = (html) => {
  const found = /<meta\b[^>]*article:modified_time[^>]*>/i.exec(String(html));
  const content = found ? /content\s*=\s*"([^"]*)"/i.exec(found[0]) : null;
  return content ? content[1].slice(0, 10) : null;
};

/**
 * Whether a picture can stand for the page itself: not the author's small avatar, and not a spacer or an icon. The old
 * site writes the byline first, so its avatar would otherwise become every article's own picture.
 */
function standsForPage(one) {
  if (!one || !one.src || /^data:/.test(one.src)) return false;
  if (/avatar/i.test(one.alt || '')) return false;
  const width = Number(one.width) || 0;
  const height = Number(one.height) || 0;
  return width >= 200 || height >= 200;
}

/** The picture a page shows as its own: the first one of its blocks that can stand for the page. */
const ownPicture = (blocks) => {
  for (const block of blocks) {
    const found = (block.pictures || []).find(standsForPage);
    if (found) return found;
  }
  return null;
};

/** One document of the crawl, read into the page the new site serves at its address. */
function pageOf({ url, file }, shared, contact) {
  const html = readFileSync(file, 'utf8');
  const folder = file.split('/').slice(-2)[0];
  const kind = kindOf(url, folder);
  const head = headOf(html, url, kind);
  const region = contentOf(html, shared);
  // an article's own head - its topic, its title, its byline - is drawn by the page, so the import drops it
  const body = kind === 'post' ? withoutArticleHead(region.html) : region.html;
  const blocks = blocksOfRegion(body, contact);
  return {
    ...head,
    modified: modifiedOf(html) || head.date,
    from: region.from,
    picture: ownPicture(blocks),
    blocks,
  };
}

/** The address a section page links to, as the old site writes it. */
const LINKED = /href="https:\/\/ibtekr\.club(\/[^"#?]+)"/g;

/** The section page whose word names a section, in the article's own language. */
const sectionNamed = (pages, label, lang) =>
  pages.find((page) =>
    page.kind === 'topic' && page.lang === lang &&
    (page.heading === label || String(page.title).startsWith(label))
  );

/** An article whose own head named its section: the word becomes the address of the section's page. */
function topicsFromHeads(pages) {
  for (const page of pages) {
    if (page.kind !== 'post' || typeof page.topic !== 'string' || !page.topic) continue;
    const section = sectionNamed(pages, page.topic, page.lang);
    page.topic = section ? { label: page.topic, to: section.path } : null;
  }
}

/** The articles a section's own page lists, for the ones whose head named nothing. */
function topicsFromSections(pages, documents) {
  const byPath = new Map(pages.map((page) => [decodeURIComponent(page.path), page]));
  for (const [row, html] of documents) {
    const path = decodeURIComponent(new URL(row.url).pathname);
    const section = pages.find((page) => page.kind === 'topic' && decodeURIComponent(page.path) === path);
    if (!section) continue;
    for (const found of String(html).matchAll(LINKED)) {
      const page = byPath.get(decodeURIComponent(found[1]));
      if (page && page.kind === 'post' && !page.topic) page.topic = { label: section.heading, to: section.path };
    }
  }
}

/** The section each article sits in: its own head first, then the section pages for the rest. */
function fillTopics(pages, documents) {
  topicsFromHeads(pages);
  topicsFromSections(pages, documents);
  return pages;
}

/** Every page of a fetched folder, in the order the site's own index lists them. */
function pagesOf(dir, contact) {
  const rows = folderOf(dir);
  const documents = rows.map((one) => [one, readFileSync(one.file, 'utf8')]);
  const shared = sharedTemplates(documents.map(([, html]) => html));
  const pages = fillTopics(documents.map(([one]) => pageOf(one, shared, contact)), documents);
  return { pages, shared: [...shared] };
}

/** The count of each block kind, which the request quotes. */
const censusOf = (pages) => {
  const counts = new Map();
  for (const page of pages) {
    for (const block of page.blocks) counts.set(block.kind, (counts.get(block.kind) || 0) + 1);
  }
  return Object.fromEntries([...counts.entries()].sort((left, right) => right[1] - left[1]));
};

function main() {
  const dir = arg('from', '/workspace/sf013/html');
  const contact = { phone: arg('contact-phone'), mail: arg('contact-mail') };
  const { pages, shared } = pagesOf(dir, contact);
  const empty = pages.filter((one) => !one.blocks.length).map((one) => one.path);
  const fixture = {
    from: 'ibtekr.club crawl 2026-12',
    readAt: today(),
    contact: { phone: Boolean(contact.phone), mail: Boolean(contact.mail) },
    sharedTemplates: shared,
    totals: {
      pages: pages.length,
      empty: empty.length,
      blocks: pages.reduce((all, one) => all + one.blocks.length, 0),
    },
    census: censusOf(pages),
    pages,
  };
  if (process.argv.includes('--write')) writeFileSync(FIXTURE, JSON.stringify(fixture, null, 1) + '\n');
  console.log(JSON.stringify({ totals: fixture.totals, census: fixture.census, empty }, null, 1));
  if (process.argv.includes('--write')) console.log('written to', FIXTURE);
}

if (process.argv[1] && process.argv[1].endsWith('pages-fixture.mjs')) main();
