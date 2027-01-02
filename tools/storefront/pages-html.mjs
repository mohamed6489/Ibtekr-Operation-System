// SF-013 · the old site's pages, read as a tree: the tokens of the HTML, the containers a page is built from, and the
// widgets inside each one. No DOM here (the tool runs on a machine with nothing installed), and no cleaning: the
// reading is kept apart from the cleaner so a page can be looked at before anything is thrown away.
const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
]);

/** One tag's attributes, from the text of the tag itself. */
export function attrsOf(tag) {
  const out = {};
  for (const found of String(tag).matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    out[found[1].toLowerCase()] = found[2] ?? found[3] ?? '';
  }
  return out;
}

/** The name of a tag: `div` for `<div …>`, and for a closing tag too. */
export const nameOf = (tag) => (/^<\/?\s*([a-zA-Z][a-zA-Z0-9-]*)/.exec(String(tag)) || [])[1]?.toLowerCase() || '';

/** Where the tag that starts at `from` ends: the first `>` that is not inside a quoted value. */
function endOfTag(text, from) {
  let quote = '';
  for (let at = from + 1; at < text.length; at += 1) {
    const sign = text[at];
    if (quote) {
      if (sign === quote) quote = '';
    } else if (sign === '"' || sign === "'") quote = sign;
    else if (sign === '>') return at + 1;
  }
  return text.length;
}

/** Every token of the text, in order: a tag as it stands, and the words between two tags as they stand. */
export function tokensOf(html) {
  const out = [];
  const text = String(html || '');
  let at = 0;
  while (at < text.length) {
    const open = text.indexOf('<', at);
    if (open < 0) break;
    if (open > at) out.push({ text: text.slice(at, open) });
    const end = endOfTag(text, open);
    const tag = text.slice(open, end);
    out.push({ tag, name: nameOf(tag), closing: /^<\//.test(tag), open: !/^<\//.test(tag) && !/\/>$/.test(tag) });
    at = end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Whether a tag opens a container the page is built from: the Elementor box the shop's sections sit in. */
export const isBox = (token) =>
  Boolean(
    token.open && token.tag &&
      /elementor-element/.test(attrsOf(token.tag).class || '') &&
      /(?:^|\s)(?:e-con|elementor-section|elementor-column)(?:\s|$)/.test(attrsOf(token.tag).class || ''),
  );

/** Whether a tag opens a widget: one thing the page shows, with its own kind written on it. */
export const isWidget = (token) =>
  Boolean(
    token.open && token.tag &&
      attrsOf(token.tag)['data-widget_type'],
  );

/** One widget of the page: its kind, and the whole of its own tag up to its closing one. */
function widgetAt(tokens, at, token) {
  const close = closeOf(tokens, at, token.name);
  const html = tokens.slice(at, close).map((one) => one.tag || one.text).join('');
  return { widget: { kind: attrsOf(token.tag)['data-widget_type'], html }, next: close };
}

/** Whether a closing tag ends a box, and whether a box opens here: the two things the walk needs to know. */
const endsBox = (token) => token.name === 'article' || token.name === 'main' || isBox(token);

/** One token of the walk: a widget taken whole, a box opened, or nothing. `next` is where reading goes on. */
function stepOf({ stack, tokens, at }) {
  const token = tokens[at];
  const now = stack[stack.length - 1];
  if (token.closing) {
    if (endsBox(token) && stack.length > 1) stack.pop();
    return at + 1;
  }
  if (isWidget(token)) {
    const { widget, next } = widgetAt(tokens, at, token);
    now.widgets.push(widget);
    return next;
  }
  if (isBox(token) && !VOID.has(token.name)) {
    const box = { box: attrsOf(token.tag), widgets: [], boxes: [] };
    now.boxes.push(box);
    stack.push(box);
  }
  return at + 1;
}

/** The widgets and the boxes of one region, nested: `{ box, widgets: [...], boxes: [...] }`. */
export function treeOf(html) {
  const tokens = tokensOf(html);
  const top = { box: null, widgets: [], boxes: [] };
  const stack = [top];
  for (let at = 0; at < tokens.length; at = stepOf({ stack, tokens, at })) {
    // the walk moves itself: a widget is taken whole, a box is pushed, a closing box is popped
  }
  return top;
}

/** Where the tag opened at `at` ends: the index after its own closing tag, or the end of the list. */
export function closeOf(tokens, at, name) {
  let depth = 0;
  for (let i = at; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token.tag || token.name !== name) continue;
    if (token.closing) {
      depth -= 1;
      if (depth === 0) return i + 1;
    } else if (token.open) depth += 1;
  }
  return tokens.length;
}

/** The region a page keeps its own words in: what stands inside <article>, or inside <main> when there is none. */
/** The types the site writes on a box that holds a page's own content. */
const OWN = ['wp-page', 'wp-post', 'archive', 'single'];

/**
 * The ids of the templates the site renders on many documents at once: its header, its footer, its announcement bar.
 * They are the same box on every page, so a box whose id is shared is the frame and not the page.
 */
export function sharedTemplates(documents) {
  const seen = new Map();
  for (const html of documents) {
    for (const id of new Set([...String(html).matchAll(/data-elementor-id="(\d+)"/g)].map((found) => found[1]))) {
      seen.set(id, (seen.get(id) || 0) + 1);
    }
  }
  const many = Math.max(5, Math.round(documents.length / 20));
  return new Set([...seen.entries()].filter(([, count]) => count > many).map(([id]) => id));
}

/**
 * The region a page keeps its own words in. The site declares it: the boxes it marks `wp-page`, `wp-post`, `archive`
 * or `single` whose template id belongs to this document alone. A page built without those boxes keeps its words in
 * the theme's own `<article class="entry-content">`, which is the second thing the site declares. `shared` is the set
 * `sharedTemplates` found, so the frame is left out by its own id.
 */
export function contentOf(html, shared = new Set()) {
  const text = String(html || '');
  const tokens = tokensOf(text);
  // an article that carries the words keeps them: a post written in the old editor has its text in the article and
  // nothing in the builder's boxes, and reading the boxes instead would take the theme's page around it
  const article = regionOf(tokens, 'article');
  if (articleWords(article.html) > 400) return { html: article.html, from: 'article' };
  const own = ownBoxes(tokens, shared);
  if (own.length) return { html: own.join('\n'), from: 'own' };
  if (article.html) return { html: article.html, from: 'article' };
  return { html: '', from: 'nothing' };
}

/** How much an article actually says, once its tags are gone: the measure of whether it is the page's words. */
const articleWords = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().length;

/** The inside of every box the site marked as a page's own content, in the order they stand. */
function ownBoxes(tokens, shared) {
  const found = [];
  let done = 0;
  for (let at = 0; at < tokens.length; at += 1) {
    // a box that stands inside one already taken is part of it, not a second region
    if (at < done) continue;
    const token = tokens[at];
    if (!token.tag || !token.open || token.closing) continue;
    const type = /data-elementor-type\s*=\s*"([^"]*)"/.exec(token.tag);
    const id = /data-elementor-id\s*=\s*"(\d+)"/.exec(token.tag);
    if (!type || !OWN.includes(type[1]) || !id || shared.has(id[1])) continue;
    const end = closeOf(tokens, at, token.name);
    done = end;
    found.push(tokens.slice(at, end).map((one) => one.tag || one.text).join(''));
  }
  return found;
}

/** How many widgets stand in a piece of HTML: the measure of which region holds the page. */
const countMarks = (html) => (String(html).match(/data-widget_type=/g) || []).length;

/** The inside of the first `<name>` of the text, as the page wrote it. */
function regionOf(tokens, name) {
  const at = tokens.findIndex((one) => one.tag && one.name === name && one.open && !one.closing);
  if (at < 0) return { name, html: '' };
  const end = closeOf(tokens, at, name);
  return { name, html: tokens.slice(at, end).map((one) => one.tag || one.text).join('') };
}

/** The inside of the first box that carries a mark of its own, whatever its tag is called. */
function regionOfBox(tokens, mark) {
  const at = tokens.findIndex((one) => one.tag && one.open && new RegExp(`\\s${mark}\\s*=`).test(one.tag));
  if (at < 0) return { name: mark, html: '' };
  const end = closeOf(tokens, at, tokens[at].name);
  return { name: mark, html: tokens.slice(at, end).map((one) => one.tag || one.text).join('') };
}

/** Every widget of a page, in the order it stands, with the box it sits in. */
export function widgetsInOrder(html) {
  const tree = treeOf(html);
  const out = [];
  const walk = (node, depth) => {
    for (const widget of node.widgets) out.push({ ...widget, depth });
    for (const box of node.boxes) walk(box, depth + 1);
  };
  walk(tree, 0);
  return out;
}
