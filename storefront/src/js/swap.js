// SF-010 · the one place that puts HTML into the page: it asks for one of our own addresses, takes the part it needs
// from the answer, and swaps it in. Anything else — another site, a redirect, an answer that is not HTML, a failure —
// leaves the page exactly as it was and the visitor walks the link as usual (brief §2, 10.5).
//   · `ownPath` keeps a link to our own origin and to nothing else; `//host` and `http://elsewhere` are not ours
//   · `usable` is what the answer must be: ok, not redirected, and `text/html`
//   · the request in flight is abandoned when a newer one arrives, so a late answer never writes over a new one

/** The path of one of our own addresses, or null: the same origin, a path that starts with one slash, no host. */
export function ownPath(href, origin = '') {
  const text = String(href == null ? '' : href).trim();
  if (!text || /[\u0000-\u001f]/.test(text)) return null;
  let url = null;
  try {
    url = new URL(text, origin || 'http://localhost');
  } catch (e) {
    return null;
  }
  if (origin && url.origin !== origin) return null;
  return `${url.pathname}${url.search}`;
}

/** Whether the answer may be swapped in: ours, whole, and HTML. */
export function usable(response) {
  if (!response || response.ok !== true) return false;
  if (response.redirected === true) return false;
  const type = String((response.headers && response.headers.get('content-type')) || '');
  return /^text\/html\b/i.test(type);
}

/** The part of an answer's HTML that carries `data-sf-<name>`, or null when it is not there. */
export function partOf(html, name, parse = defaultParse) {
  const doc = parse(html);
  if (!doc) return null;
  return doc.querySelector(`[data-sf-${name}]`);
}

/** A string of HTML → a document, in a browser; null anywhere the parser is missing. */
function defaultParse(html) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return doc && doc.querySelector('main') ? doc : null;
}

/** A string of HTML → a document, whether it is a whole page or one fragment of one: a panel has no `<main>`. */
export function fragmentParse(html) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return doc && doc.body ? doc : null;
}

/** One swap at a time: a newer address abandons the older request, and its answer is thrown away. */
let latest = null;

/**
 * Ask for `href`, take its `data-sf-<name>` part, and put it where the current one is. Answers whether the page
 * changed: false means the visitor walks the link.
 */
/** The answer's part, or null: asked with `redirect: 'error'`, and thrown away when a newer swap arrived. */
async function partFor(path, { name, doFetch, parse, controller, here }) {
  try {
    const asked = doFetch || fetch;
    const response = await asked(path, { redirect: 'error', signal: controller ? controller.signal : undefined });
    if (here && here !== latest) return null;
    if (!usable(response)) return null;
    return partOf(await response.text(), name, parse);
  } catch (e) {
    return null;
  }
}

export async function swap(href, { name = 'list', origin = '', doFetch = null, parse = defaultParse } = {}) {
  const path = ownPath(href, origin);
  if (!path) return false;
  const here = latest;
  const controller = typeof AbortController === 'undefined' ? null : new AbortController();
  latest = controller;
  try {
    const part = await partFor(path, { name, doFetch, parse, controller, here });
    const current = part ? document.querySelector(`[data-sf-${name}]`) : null;
    if (!current) return false;
    current.replaceWith(document.importNode(part, true));
    return true;
  } finally {
    if (latest === controller) latest = null;
  }
}
