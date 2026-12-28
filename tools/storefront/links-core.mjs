// The rules of the link file (package storefront-0, output 1 — docs/superpowers/plans/2026-12-28-storefront-0.md): reading the
// sitemap, what a link is, what an answer of the site means, and the file's format. Pure — tests/tools/storefront-links.test.mjs.
export const HOST = 'https://ibtekr.club';

/** <sitemapindex> → the child sitemaps. */
export const parseIndex = (xml) => [...String(xml).matchAll(/<sitemap>[\s\S]*?<loc>([^<]*)<\/loc>/g)].map((m) => m[1].trim());

/** <urlset> → its links, each with its languages (hreflang). Repeated rows stay repeated: the count of rows is a finding. */
export const parseUrlset = (xml) => [...String(xml).matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({
  loc: (m[1].match(/<loc>([^<]*)<\/loc>/)?.[1] ?? '').trim(),
  alts: Object.fromEntries([...m[1].matchAll(/hreflang="([^"]*)" href="([^"]*)"/g)].map((a) => [a[1], a[2]])),
}));

export const pathOf = (url) => { const u = new URL(url, HOST); return u.pathname + u.search; };
export const langOf = (path) => (path === '/ar/' || path.startsWith('/ar/') ? 'ar' : 'en');

/** The kind of page a link names, from its own words. The site's answer is checked against it afterwards. */
export function kindOf(path, sitemap = '') {
  const p = langOf(path) === 'ar' ? path.slice(3) : path;
  if (p === '/') return 'home';
  const first = p.split('/')[1];
  if (first === 'product') return 'product';
  if (first === 'product-category') return 'category';
  if (first === 'store') return 'store';
  if (first === 'project-cat') return 'project';
  if (first === 'shop' && p === '/shop/') return 'shop';
  if (p === '/blog/') return 'page'; // the page that lists the posts: the sitemap puts it first among them
  return /^post-sitemap/.test(sitemap) ? 'post' : 'page';
}

/** 8 digits or more in a row (Latin, Arabic or Persian): a phone, not a name. Such a link is counted but never written. */
export const looksPhone = (path) => { let t = path; try { t = decodeURIComponent(path); } catch { /* as it is */ } return /[0-9٠-٩۰-۹]{8,}/.test(t); };

/** A shop whose name is a web address was opened by a bot, not a maker: counted by its id, its words never written. */
export const looksSpam = (path) => /^(\/ar)?\/store\/https?[^/]/i.test(path);

// What WordPress says a page is. A page built now carries it in the Link header (HEAD is enough); a page served from the
// site's page cache does not, and there the classes of <body> say the same.
const REST = { product: 'product', product_cat: 'category', pages: 'page', posts: 'post', 'project-cat': 'project', 'portfolio-cat': 'project', project: 'project' };
export function objectOfHeader(link) {
  const m = String(link ?? '').match(/\/wp-json\/wp\/v2\/([a-z_-]+)\/(\d+)>;[^,]*rel="alternate"/);
  return m ? { type: REST[m[1]] ?? m[1], id: Number(m[2]) } : null;
}
export function objectOfBody(html) {
  const body = String(html).match(/<body[^>]*class="([^"]*)"/)?.[1] ?? '';
  const has = (c) => new RegExp('(^|\\s)' + c + '(\\s|$)').test(body), num = (p) => Number(body.match(new RegExp('(?:^|\\s)' + p + '-(\\d+)(?:\\s|$)'))?.[1] ?? 0) || null;
  if (has('error404')) return { type: '404', id: null };
  if (has('single-product')) return { type: 'product', id: num('postid') };
  if (has('tax-product_cat')) return { type: 'category', id: num('term') };
  if (has('dokan-store')) return { type: 'store', id: null };
  if (has('single-post')) return { type: 'post', id: num('postid') };
  if (/(^|\s)tax-project-cat(\s|$)/.test(body)) return { type: 'project', id: num('term') };
  if (has('post-type-archive-product')) return { type: 'shop', id: null };
  if (has('page')) return { type: 'page', id: num('page-id') };
  if (has('blog')) return { type: 'page', id: null };
  return body ? { type: 'other', id: null } : null;
}
const CODES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
/** A name as the site prints it (tags and HTML codes) → plain words. */
export const plain = (html) => String(html ?? '').replace(/<[^>]*>/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => CODES[e]).replace(/\s+/g, ' ').trim();

export const headOf = (html) => ({
  canonical: String(html).match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? null,
  lang: (String(html).match(/<html[^>]*\blang="([a-z]{2})/i)?.[1] ?? '').toLowerCase() || null,
  title: plain(String(html).match(/<title>([\s\S]*?)<\/title>/)?.[1]) || null,
  h1: [...String(html).matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => plain(m[1])).filter(Boolean),
});

/**
 * One link's verdict. `row` { path, kind, id } — id = the WordPress id the public lists give this link, when they do.
 * `seen` { status, to, object } — the site's answer. ok = it opens with its own content; moved = it sends to `to`;
 * dead = 404 / 410; wrong = it opens, with something else; error = the site didn't answer properly (asked again later).
 */
export function verdictOf(row, seen) {
  const st = Number(seen?.status) || 0;
  if (st >= 300 && st < 400) return { verdict: 'moved', to: seen.to ? pathOf(seen.to) : null };
  if (st === 404 || st === 410) return { verdict: 'dead' };
  if (st !== 200) return { verdict: 'error' };
  const o = seen.object;
  if (!o) return { verdict: row.kind === 'store' || row.kind === 'shop' || row.kind === 'home' ? 'ok' : 'unsure' };
  if (o.type === '404') return { verdict: 'dead' };
  const same = o.type === row.kind || (['home', 'shop', 'page'].includes(row.kind) && ['page', 'shop', 'home'].includes(o.type));
  if (!same) return { verdict: 'wrong', got: o };
  if (row.id && o.id && row.id !== o.id) return { verdict: 'wrong', got: o };
  return { verdict: 'ok', id: o.id ?? row.id ?? null };
}

// Letters and digits only: WordPress prints a typed - " ' x as – “ ” ’ ×, and the new site will print them as typed.
const letters = (t) => String(t ?? '').normalize('NFKC').replace(/×/g, 'x').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const words = (path) => { try { return decodeURIComponent(path); } catch { return path; } };
/** The kinds whose page must carry the old name. The rest (home, cart, account …) may be worded anew. */
export const NAMED = ['product', 'category', 'post'];

/**
 * Why a link does not open as it should on another address, or null (question 14: the same page under the same link).
 * `row` from the link file · `seen` { status, to } · `head` = headOf(page) · `plan` = where the redirect table sends it, if it is there.
 */
export function whyNot(row, seen, head = {}, plan = null) {
  const to = seen.to ? words(pathOf(seen.to)) : null;
  if (plan && seen.status === 301) return to === words(plan) ? null : `goes to ${to}, planned ${words(plan)}`;
  if (seen.status !== row.status) return `HTTP ${seen.status}, expected ${row.status}${plan ? ' or a 301 to ' + words(plan) : ''}`;
  if (row.status !== 200) return to === words(row.to) ? null : `goes to ${to}, expected ${words(row.to)}`;
  if (head.lang !== row.lang) return `language ${head.lang}`;
  if (!head.canonical || words(pathOf(head.canonical)) !== words(row.path)) return `canonical ${head.canonical && words(pathOf(head.canonical))}`;
  if (row.name && NAMED.includes(row.kind) && ![head.title, ...(head.h1 ?? [])].some((t) => letters(t).includes(letters(row.name)))) return `called «${head.h1?.[0] ?? head.title}», expected «${row.name}»`;
  return null;
}

/** The redirect table: from, to and why, one a line. */
export const readRedirects = (text) => String(text).split('\n').filter((l) => l && !l.startsWith('#')).map((l) => { const [from, to, why] = l.split('\t'); return { from, to, why }; });

export const KINDS = ['home', 'shop', 'category', 'product', 'page', 'post', 'project', 'store'];
const order = (r) => KINDS.indexOf(r.kind) * 2 + (r.lang === 'ar' ? 1 : 0);

/** The rows as the file: comments with the pinned counts, then one tab-separated line a link. */
export function writeFile(rows, notes = []) {
  const list = [...rows].sort((a, b) => order(a) - order(b) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const by = countsOf(list);
  return [...notes.map((n) => '# ' + n), '# count: ' + list.length, ...Object.entries(by).map(([k, n]) => `# count ${k}: ${n}`), '# status\tkind\tlang\tid\tfrom\tpath\ttarget\tname',
    ...list.map((r) => [r.status, r.kind, r.lang, r.id ?? '-', r.from, r.path, r.to ?? '-', r.name ?? '-'].join('\t').replace(/(\t-)+$/, ''))].join('\n') + '\n';
}
export function countsOf(rows) {
  const by = {};
  for (const k of KINDS) for (const l of ['en', 'ar']) { const n = rows.filter((r) => r.kind === k && r.lang === l).length; if (n) by[`${k} ${l}`] = n; }
  return by;
}
export function readFile(text) {
  const lines = String(text).split('\n'), counts = {};
  for (const l of lines) { const m = l.match(/^# count(?: ([a-z]+ [a-z]{2}))?: (\d+)$/); if (m) counts[m[1] ?? 'all'] = Number(m[2]); }
  const rows = lines.filter((l) => l && !l.startsWith('#')).map((l) => { const [status, kind, lang, id, from, path, to, name] = l.split('\t'); return { status: Number(status), kind, lang, id: id === '-' ? null : Number(id), from, path, ...(to && to !== '-' ? { to } : {}), ...(name && name !== '-' ? { name } : {}) }; });
  return { counts, rows };
}
