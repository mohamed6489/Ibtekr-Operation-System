// SF-011 · the one cleaner: a description as WordPress holds it → the one the new site may put in its page. Moved here
// from _shared/woo-products.js with its rules unchanged: the allowed tags only (the same list the system saves), the
// direction of a paragraph kept, every sign in the text a sign, and nothing that runs. A tag it does not know goes and
// its words stay; a tag left open is closed; a closing tag that closes nothing is dropped. Twice cleaned, the same.
// Anyone who may write a description may write a hostile one, and this runs inside the products' pull: every step reads
// the text once, however it is made (80,000 « < » in a row took twelve seconds before). The copy in
// supabase/functions/_shared is byte for byte this one; tests/storefront/clean-html.test.mjs holds the two together.

/** The tags that may stay: the list the system already saves a description with. */
const OPEN_TAGS = new Set([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'h5',
  'span',
  'div',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'td',
  'th',
  'a',
]);
/** Tags with no end: past this many, what is left is text. */
const TAGS_LOST = 50;
/** The directions a paragraph may keep, and nothing else of its attributes. */
const DIRS = ['rtl', 'ltr', 'auto'];
const NAME = /<\s*(?:(\/)\s*)?([a-z][a-z0-9]*)/iy;
const ATTR = /(?<![a-z-])([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

/** A sign in the text stays a sign. */
const esc = (text) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The comments out. One that is never closed stays, and is looked for once. */
function noComments(html) {
  let out = '';
  let at = 0;
  for (;;) {
    const open = html.indexOf('<!--', at);
    const shut = open < 0 ? -1 : html.indexOf('-->', open + 4);
    if (shut < 0) return out + html.slice(at);
    out += html.slice(at, open);
    at = shut + 3;
  }
}

/** The four that go with their words, from the opening to its own closing. One never closed stays, looked for once. */
function noScripts(html) {
  const open = /<(script|style|template|noscript)\b/gi;
  const never = new Set();
  let out = '';
  let at = 0;
  let found;
  while ((found = open.exec(html))) {
    const name = found[1].toLowerCase();
    if (never.has(name)) continue;
    const head = html.indexOf('>', open.lastIndex);
    if (head < 0) break;
    const shut = new RegExp('</' + name + '\\s*>', 'gi');
    shut.lastIndex = head + 1;
    if (!shut.exec(html)) {
      never.add(name);
      continue;
    }
    out += html.slice(at, found.index);
    at = open.lastIndex = shut.lastIndex;
  }
  return out + html.slice(at);
}

/** The attributes of one tag, by their lower-case names. */
function attrsOf(tag) {
  const out = {};
  for (const found of tag.matchAll(ATTR)) out[found[1].toLowerCase()] = found[2] ?? found[3] ?? found[4] ?? '';
  return out;
}

/** Where a tag ends: at a > outside its quotes, so a quoted <script> inside an attribute is not the end of it. */
function endOfTag(text, from) {
  let at = from;
  let quote = null;
  while (at < text.length) {
    const sign = text[at];
    if (quote) {
      if (sign === quote) quote = null;
    } else if (sign === '"' || sign === "'") {
      quote = sign;
    } else if (sign === '>') {
      return at;
    }
    at += 1;
  }
  return -1;
}

/** The tags open at this point of the walk, and how many of each, so a closing that closes nothing is skipped. */
function stackOf() {
  const open = [];
  const held = new Map();
  return {
    push(name) {
      open.push(name);
      held.set(name, (held.get(name) || 0) + 1);
    },
    has: (name) => Boolean(held.get(name)),
    /** Every tag down to `name`, closed, as the text that closes them. */
    closeTo(name) {
      let out = '';
      let last = '';
      while (last !== name && open.length) {
        last = open.pop();
        held.set(last, held.get(last) - 1);
        out += '</' + last + '>';
      }
      return out;
    },
    /** What is still open at the end, closed. */
    closeAll() {
      let out = '';
      while (open.length) out += this.closeTo(open[open.length - 1]);
      return out;
    },
  };
}

/** One tag as the page may hold it: an allowed tag with its direction, a link to https, and nothing else. */
function tagHtml(name, attrs, closing, open) {
  if (closing) return open.has(name) ? open.closeTo(name) : '';
  if (!OPEN_TAGS.has(name)) return '';
  if (name === 'a') {
    if (typeof attrs.href !== 'string' || !/^https:\/\/[^"<>\s]+$/.test(attrs.href)) return '';
    open.push('a');
    return '<a href="' + attrs.href + '">';
  }
  const dir = DIRS.includes(attrs.dir) ? ' dir="' + attrs.dir + '"' : '';
  if (name !== 'br') open.push(name);
  return '<' + name + dir + '>';
}

/**
 * A description as the shop may show it: the allowed tags, their direction, and every sign of the text a sign.
 * Cleaned twice it is the same text.
 */
export function cleanHtml(html) {
  if (typeof html !== 'string' || !html.trim()) return '';
  const text = noScripts(noComments(html));
  const last = text.lastIndexOf('>');
  const open = stackOf();
  let out = '';
  let lost = 0;
  let at = 0;
  while (at < text.length) {
    const start = text.indexOf('<', at);
    // no tag can start here, or too many were left open: the rest is text
    if (start < 0 || start > last || lost > TAGS_LOST) return out + esc(text.slice(at)) + open.closeAll();
    out += esc(text.slice(at, start));
    NAME.lastIndex = start;
    const found = NAME.exec(text);
    if (!found) {
      out += '&lt;';
      at = start + 1;
      continue;
    }
    const end = endOfTag(text, NAME.lastIndex);
    if (end < 0) {
      lost += 1;
      out += '&lt;';
      at = start + 1;
      continue;
    }
    const name = found[2].toLowerCase();
    out += tagHtml(name, attrsOf(text.slice(NAME.lastIndex, end + 1)), Boolean(found[1]), open);
    at = end + 1;
  }
  return out + open.closeAll();
}
