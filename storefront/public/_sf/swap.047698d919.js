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

export function usable(response) {
  if (!response || response.ok !== true) return false;
  if (response.redirected === true) return false;
  const type = String((response.headers && response.headers.get('content-type')) || '');
  return /^text\/html\b/i.test(type);
}

export function partOf(html, name, parse = defaultParse) {
  const doc = parse(html);
  if (!doc) return null;
  return doc.querySelector(`[data-sf-${name}]`);
}

function defaultParse(html) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return doc && doc.querySelector('main') ? doc : null;
}

export function fragmentParse(html) {
  if (typeof DOMParser === 'undefined') return null;
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return doc && doc.body ? doc : null;
}

let latest = null;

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
