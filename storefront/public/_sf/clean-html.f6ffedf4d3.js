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

const TAGS_LOST = 50;

const DIRS = ['rtl', 'ltr', 'auto'];
const NAME = /<\s*(?:(\/)\s*)?([a-z][a-z0-9]*)/iy;
const ATTR = /(?<![a-z-])([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;

const esc = (text) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;');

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

function attrsOf(tag) {
  const out = {};
  for (const found of tag.matchAll(ATTR)) out[found[1].toLowerCase()] = found[2] ?? found[3] ?? found[4] ?? '';
  return out;
}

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

function stackOf() {
  const open = [];
  const held = new Map();
  return {
    push(name) {
      open.push(name);
      held.set(name, (held.get(name) || 0) + 1);
    },
    has: (name) => Boolean(held.get(name)),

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

    closeAll() {
      let out = '';
      while (open.length) out += this.closeTo(open[open.length - 1]);
      return out;
    },
  };
}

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
