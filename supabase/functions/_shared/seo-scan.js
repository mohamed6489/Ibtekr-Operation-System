// seo-scan: what a page says to a search engine, read from the page itself (the merged assistant's audit half — Safwat 26 Dec,
// «مسؤول إنه يطلع الموقع في نتائج أحسن»). Pure: it takes the HTML the tick fetched and returns the page's facts and its issues —
// no network, no database, no model. The crawl itself (the fetching, the budget, the politeness) lives in the tick.
//
//   planOf(urls, cap)              → what to fetch: deduped, normalised, capped (the budget is the tick's, the list is here)
//   parsePage(html, url, o)        → { url, title, description, h1, canonical, robots, schemaTypes, links, words, altsOk, altsTotal, hash }
//   issuesOf(page, o)              → [{ code, severity, detail }] — the closed set CODES, one row each
//   dupes(pages, field)            → the values two or more pages share (title_dupe / desc_dupe are a set's, not a page's)
//   severityOf(code)               → 'hot' | 'digest' | 'fyi' — the class before the live facts narrow it (agent-notify levelOf)
//   sameUrl(a, b)                  → the same page, whatever the trailing slash and the campaign parameters

export const CODES = Object.freeze(['http_4xx', 'http_5xx', 'noindex_live', 'canonical_off', 'title_missing', 'title_dupe',
  'desc_missing', 'desc_dupe', 'h1_missing', 'schema_missing', 'alt_missing', 'thin', 'orphan', 'redirect_chain', 'off_base']);
export const SCAN_CAP = 250;
export const THIN_WORDS = 250;

const SEV = Object.freeze({ http_4xx: 'hot', http_5xx: 'hot', noindex_live: 'hot', canonical_off: 'digest', title_missing: 'digest',
  title_dupe: 'digest', desc_missing: 'digest', desc_dupe: 'digest', h1_missing: 'digest', schema_missing: 'digest',
  alt_missing: 'fyi', thin: 'fyi', orphan: 'fyi', redirect_chain: 'digest', off_base: 'digest' });
export const severityOf = (code) => SEV[code] || 'fyi';

const str = (v) => String(v ?? '');
const one = (v) => str(v).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();

/** The page's address as one string: the host in lower case, no trailing slash, no campaign parameters, no fragment. */
export function normUrl(u) {
  const s = str(u).trim(); if (!s) return '';
  try {
    const x = new URL(s); x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|ref)/i.test(k)) x.searchParams.delete(k);
    x.hostname = x.hostname.toLowerCase();
    let out = x.toString(); if (out.endsWith('/') && x.pathname !== '/') out = out.slice(0, -1);
    return out;
  } catch (_e) { return s.split('#')[0].replace(/\/+$/, ''); }
}
export const sameUrl = (a, b) => !!normUrl(a) && normUrl(a) === normUrl(b);

/** What to fetch: the list without its duplicates, capped. A URL that is not http(s) is dropped — nothing else is ever fetched. */
export function planOf(urls, cap = SCAN_CAP) {
  const out = []; const seen = new Set();
  for (const u of Array.isArray(urls) ? urls : []) {
    const n = normUrl(u); if (!n || !/^https?:\/\//i.test(n) || seen.has(n)) continue;
    seen.add(n); out.push({ url: n });
    if (out.length >= Math.max(1, cap)) break;
  }
  return out;
}

const attr = (tag, name) => { const m = new RegExp('\\b' + name + '\\s*=\\s*("([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(tag); return m ? str(m[2] ?? m[3] ?? m[4]) : ''; };
const metaOf = (html, name) => {
  const re = /<meta\b[^>]*>/gi; let m;
  while ((m = re.exec(html))) { const t = m[0]; if (attr(t, 'name').toLowerCase() === name || attr(t, 'property').toLowerCase() === name) return one(attr(t, 'content')); }
  return '';
};
const typesOf = (json) => {
  const out = [];
  const walk = (v) => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    const t = v['@type']; if (typeof t === 'string') out.push(t); else if (Array.isArray(t)) t.forEach((x) => typeof x === 'string' && out.push(x));
    if (v['@graph']) walk(v['@graph']);
    for (const k of Object.keys(v)) if (k !== '@type' && k !== '@graph' && typeof v[k] === 'object') walk(v[k]);
  };
  walk(json); return [...new Set(out)];
};

/** One page, as a search engine sees it. `o.status` is the response the tick got; everything else is read from the HTML. */
export function parsePage(html, url, o = {}) {
  const h = str(html); const page = { url: normUrl(url), status: Number.isFinite(Number(o.status)) ? Number(o.status) : null };
  page.title = one((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(h) || [])[1] || '');
  page.description = metaOf(h, 'description');
  page.robots = metaOf(h, 'robots').toLowerCase();
  page.h1 = (h.match(/<h1\b[^>]*>/gi) || []).length;
  const canon = /<link\b[^>]*>/gi; let c; page.canonical = '';
  while ((c = canon.exec(h))) { const t = c[0]; if (attr(t, 'rel').toLowerCase() === 'canonical') { page.canonical = normUrl(attr(t, 'href')); break; } }
  const ld = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi; const types = []; let j;
  while ((j = ld.exec(h))) { try { types.push(...typesOf(JSON.parse(j[1]))); } catch (_e) { /* a broken block is no types */ } }
  page.schemaTypes = [...new Set(types)].slice(0, 20);
  const host = (() => { try { return new URL(page.url).host; } catch (_e) { return ''; } })();
  let links = 0; const a = /<a\b[^>]*>/gi; let al;
  while ((al = a.exec(h))) { const href = attr(al[0], 'href'); if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) continue;
    if (href.startsWith('/') || (host && href.includes(host))) links++; }
  page.links = links;
  const imgs = h.match(/<img\b[^>]*>/gi) || [];
  page.altsTotal = imgs.length; page.altsOk = imgs.filter((t) => one(attr(t, 'alt')) !== '').length;
  const text = h.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  page.words = (text.replace(/&[a-z#0-9]+;/gi, ' ').match(/[\p{L}\p{N}]{2,}/gu) || []).length;
  page.hash = hashOf(page);
  return page;
}

/** The four fields that decide whether a page changed — the scan writes only when this differs. */
export const hashOf = (p) => [str(p.title), str(p.description), str(p.robots), str(p.canonical), (p.schemaTypes || []).join(',')].join('|').slice(0, 500);

/** One page's issues. `o.dupes` = { title: Set, desc: Set } the whole scan found (dupes() makes them). */
export function issuesOf(page, o = {}) {
  const p = page && typeof page === 'object' ? page : {}; const out = [];
  const add = (code, detail) => out.push({ code, severity: severityOf(code), detail: detail || {} });
  if (p.status !== null && p.status !== undefined) { if (p.status >= 500) add('http_5xx', { status: p.status }); else if (p.status >= 400) add('http_4xx', { status: p.status }); }
  if (p.status !== null && p.status !== undefined && p.status >= 400) return out;   // a page that did not answer has no other facts
  if (/noindex/.test(str(p.robots))) add('noindex_live', { robots: p.robots });
  if (p.canonical && !sameUrl(p.canonical, p.url)) add('canonical_off', { canonical: p.canonical });
  if (!str(p.title) || str(p.title).trim().length < 10) add('title_missing', { length: str(p.title).length });
  else if (o.dupes && o.dupes.title && o.dupes.title.has(str(p.title))) add('title_dupe', { title: p.title });
  if (!str(p.description) || str(p.description).trim().length < 20) add('desc_missing', { length: str(p.description).length });
  else if (o.dupes && o.dupes.desc && o.dupes.desc.has(str(p.description))) add('desc_dupe', { description: p.description });
  if (Number(p.h1) !== 1) add('h1_missing', { h1: Number(p.h1) || 0 });
  if (!Array.isArray(p.schemaTypes) || !p.schemaTypes.length) add('schema_missing', {});
  if (Number(p.altsTotal) > 0 && Number(p.altsOk) < Number(p.altsTotal)) add('alt_missing', { ok: Number(p.altsOk), total: Number(p.altsTotal) });
  if (Number(p.words) > 0 && Number(p.words) < THIN_WORDS && ['post', 'page'].includes(str(p.kind))) add('thin', { words: Number(p.words) });
  if (p.links === 0 && ['post', 'product'].includes(str(p.kind))) add('orphan', {});
  return out;
}

/** The values two or more pages share — the scan's set-level check (a duplicate is nobody's page alone). */
export function dupes(pages, field) {
  const seen = new Map();
  for (const p of Array.isArray(pages) ? pages : []) {
    const v = one(p && p[field]); if (!v) continue;
    seen.set(v, (seen.get(v) || 0) + 1);
  }
  return new Set([...seen.entries()].filter(([, n]) => n > 1).map(([v]) => v));
}
