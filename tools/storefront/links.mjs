// The link file of the live site (package storefront-0, output 1 —
// docs/superpowers/plans/2026-12-28-storefront-0.md).
//
//   node tools/storefront/links.mjs snapshot --dir <work dir>              reads the sitemap and the public lists once
//   node tools/storefront/links.mjs crawl    --dir <work dir> [--minutes 50] [--workers 3]   asks each link what it opens (goes on from where it stopped)
//   node tools/storefront/links.mjs inside   --dir <work dir>              the links inside the site's own pages that are none of these, and what they open
//   node tools/storefront/links.mjs write    --dir <work dir> --date 2026-12-28   → tests/fixtures/{urls-2026-12,urls-2026-12-out,redirects-2026-12}.txt
//   node tools/storefront/links.mjs check    --base https://<new site> [--sample 200]   the same links on another site (S7, the move day)
//
// GET and HEAD only, a few at a time, and it slows down when the site does. A HEAD makes WordPress resolve the link
// without drawing the page, and its Link header names the object the link opened; a page that comes from the site's
// cache is read whole (that costs the server nothing). A Cloudflare challenge or a refusal stops the run — it is
// never worked around.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as L from './links-core.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const UA = 'Mozilla/5.0 (compatible; storefront-inventory/1.0; read-only)';
const FIXTURES = fileURLToPath(new URL('../../tests/fixtures/', import.meta.url));

async function ask(url, method = 'GET') {
  const at = Date.now();
  const r = await fetch(url, {
    method,
    redirect: 'manual',
    headers: { 'User-Agent': UA },
    signal: AbortSignal.timeout(45000),
  });
  const body = method === 'HEAD' ? '' : await r.text();
  if (r.headers.get('cf-mitigated')) throw Object.assign(new Error('Cloudflare asked for a challenge'), { stop: true });
  return {
    status: r.status,
    to: r.headers.get('location'),
    by: r.headers.get('x-redirect-by'),
    link: r.headers.get('link'),
    total: Number(r.headers.get('x-wp-totalpages')) || null,
    count: Number(r.headers.get('x-wp-total') ?? NaN) || null,
    body,
    ms: Date.now() - at,
  };
}

/** A public REST list, page by page: the id, the link and the name of every published row. */
async function list(route, extra = '', sort = '&orderby=id&order=asc') {
  const out = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const r = await ask(
      `${L.HOST}/wp-json/${route}?per_page=100&page=${page}${sort}&_fields=id,link,shop_url,name,slug,count,title.rendered${extra}`,
    );
    if (r.status !== 200) throw new Error(`${route}${extra} page ${page}: HTTP ${r.status}`);
    pages = r.total ?? 1;
    out.push(...JSON.parse(r.body));
    await wait(300);
  }
  return out;
}

/**
 * The pages Google may index that are in no sitemap: a brand, a value of a product attribute, a category of the blog —
 * those with something in them.
 */
export async function archives() {
  const out = [], terms = async (route, lang) => (await list(route, lang, '')).filter((x) => x.count);
  const attributes = JSON.parse((await ask(`${L.HOST}/wp-json/wc/store/v1/products/attributes`)).body).filter((a) =>
    a.has_archives && L.ATTRIBUTES.includes(a.taxonomy.slice(3))
  );
  const brands = await terms('wp/v2/product_brand', '');
  for (const [lang, q] of [['', ''], ['/ar', '&lang=ar']]) {
    // one list for both languages: the Arabic address WPML names is a 404
    for (const b of brands) out.push({ id: b.id, path: `${lang}/brand/${b.slug}/`, name: L.plain(b.name) });
    for (const t of await terms('wp/v2/categories', q)) {
      out.push({ id: t.id, path: L.pathOf(t.link), name: L.plain(t.name) });
    }
    for (const a of attributes) {
      for (const t of await terms(`wc/store/v1/products/attributes/${a.id}/terms`, q)) {
        out.push({ id: t.id, path: `${lang}/${a.taxonomy.slice(3)}/${t.slug}/`, name: L.plain(t.name) });
      }
    }
  }
  return out;
}

async function snapshot(dir) {
  const index = await ask(L.HOST + '/sitemap_index.xml'), rows = [], ids = {};
  for (const url of L.parseIndex(index.body)) {
    const r = await ask(url);
    for (const x of L.parseUrlset(r.body)) rows.push({ map: L.pathOf(url).slice(1), ...x });
    await wait(500);
  }
  const lists = [['product', 'wp/v2/product'], ['category', 'wp/v2/product_cat'], ['page', 'wp/v2/pages'], [
    'post',
    'wp/v2/posts',
  ]];
  await Promise.all(['', '&lang=ar'].map(async (lang) => {
    for (const [kind, route] of lists) {
      ids[kind + (lang ? ' ar' : ' en')] = (await list(route, lang)).map((x) => ({
        id: x.id,
        path: L.pathOf(x.link),
        name: L.plain(x.title?.rendered ?? x.name),
      }));
    }
  }));
  const stores = (await list('dokan/v1/stores', '', '')).map((x) => ({ id: x.id, path: L.pathOf(x.shop_url) }));
  for (const s of stores) {
    s.products = (await ask(`${L.HOST}/wp-json/dokan/v1/stores/${s.id}/products?per_page=1&_fields=id`)).count ?? 0;
    await wait(150);
  }
  writeFileSync(
    join(dir, 'snapshot.json'),
    JSON.stringify({ taken: new Date().toISOString(), rows, ids, stores, archives: await archives() }),
  );
  console.log(
    `sitemap rows ${rows.length} · different links ${new Set(rows.map((r) => r.loc)).size} · ` +
      Object.entries(ids).map(([k, v]) => `${k} ${v.length}`).join(' · ') + ` · stores ${stores.length}`,
  );
}

/**
 * The links to ask about: every different link of the sitemap, every published product it leaves out, every maker's
 * page (both languages),
 * the archives, and an Arabic page for what WordPress lists in Arabic under an English link: never translated, it opens
 * under /ar/ too;
 * with a translation that is not published it does not, and `write` leaves it out.
 */
export function linksOf(snap) {
  const known = new Map(); // path → { id, name } from WordPress' own lists
  for (const list of Object.values(snap.ids)) for (const x of list) known.set(x.path, x);
  const out = new Map();
  const add = (path, from, sitemap = '') => {
    if (!out.has(path)) {
      out.set(path, {
        path,
        lang: L.langOf(path),
        kind: L.kindOf(path, sitemap),
        id: known.get(path)?.id ?? null,
        name: known.get(path)?.name || null,
        from,
      });
    }
  };
  for (const r of snap.rows) add(L.pathOf(r.loc), 's', r.map);
  for (const [k, list] of Object.entries(snap.ids)) {
    if (k.startsWith('product ')) { for (const x of list) add(x.path, 'p'); }
  }
  const extra = (path, x) => {
    if (out.has(path)) return;
    add(path, 'i');
    Object.assign(out.get(path), { id: x.id, name: x.name });
  };
  for (const x of snap.archives ?? []) extra(x.path, x);
  for (const [k, list] of Object.entries(snap.ids)) {
    if (k.endsWith(' ar')) { for (const x of list) if (L.langOf(x.path) === 'en') extra('/ar' + x.path, x); }
  }
  for (const s of snap.stores) {
    for (const p of [s.path, '/ar' + s.path]) {
      add(p, s.products ? 'v' : 'e');
      out.get(p).id = s.id;
    }
  }
  return [...out.values()];
}

async function crawl(dir) {
  const snap = JSON.parse(readFileSync(join(dir, 'snapshot.json'), 'utf8')), file = join(dir, 'answers.jsonl');
  const done = new Map(
    existsSync(file)
      ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => {
        const x = JSON.parse(l);
        return [x.path, x];
      })
      : [],
  );
  const todo = linksOf(snap).filter((r) => {
    const d = done.get(r.path);
    return !d || d.verdict === 'error';
  });
  const until = Date.now() + Number(arg('minutes', 50)) * 60000;
  let workers = Number(arg('workers', 3)), slow = 0, stop = null, n = 0;
  const times = [];
  console.log(`${done.size} answered, ${todo.length} to ask, ${workers} at a time`);
  const one = async (row) => {
    let seen;
    try {
      const h = await ask(L.HOST + row.path, 'HEAD');
      let object = L.objectOfHeader(h.link), head = null;
      if (h.status === 200 && !object && row.kind !== 'store') {
        const g = await ask(L.HOST + row.path);
        object = L.objectOfBody(g.body);
        head = L.headOf(g.body);
        h.status = g.status;
        h.to = g.to;
      }
      seen = { status: h.status, to: h.to, by: h.by, object, ms: h.ms, ...(head ? { head } : {}) };
    } catch (e) {
      if (e.stop) stop = e.message;
      seen = { status: 0, error: String(e.message).slice(0, 80), ms: 45000 };
    }
    const v = L.verdictOf(row, seen);
    appendFileSync(
      file,
      JSON.stringify({
        path: row.path,
        status: seen.status,
        ...v,
        ms: seen.ms,
        ...(seen.by ? { by: seen.by } : {}),
        ...(seen.object ? { object: seen.object } : {}),
        ...(seen.head ? { head: seen.head } : {}),
        ...(seen.error ? { error: seen.error } : {}),
      }) + '\n',
    );
    times.push(seen.ms);
    if (times.length > 30) times.shift();
    if ([403, 429, 503].includes(seen.status) || seen.status >= 520) {
      slow++;
      await wait(Math.min(60000, 5000 * slow));
      if (slow > 12) stop = `the site refused ${slow} times (last ${seen.status})`;
    } else slow = Math.max(0, slow - 1);
    if (++n % 250 === 0) {
      console.log(
        `${new Date().toISOString().slice(11, 19)} ${done.size + n} · median ${
          [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)]
        } ms`,
      );
    }
  };
  await Promise.all(Array.from({ length: workers }, async () => {
    while (todo.length && !stop && Date.now() < until) {
      await one(todo.shift());
      const mid = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0;
      await wait(mid > 4000 ? 4000 : 150);
    }
  }));
  console.log(stop ? 'stopped: ' + stop : todo.length ? `${todo.length} left — run it again` : 'all answered');
  process.exitCode = stop ? 1 : 0;
}

/**
 * The links inside the site's own pages (every page and post, some of the rest) that are none of ours, and what each
 * opens. Buttons, filters and page numbers are rules, not links.
 */
async function inside(dir) {
  const { rows } = answersOf(dir),
    known = new Set(rows.map((r) => r.path.toLowerCase())),
    open = rows.filter((r) => r.answer?.verdict === 'ok');
  const some = (kind, n) =>
    ['en', 'ar'].flatMap((lang) => {
      const l = open.filter((r) => r.kind === kind && r.lang === lang);
      return Array.from({ length: Math.min(n, l.length) }, (_, i) =>
        l[Math.floor((i + 0.5) * l.length / Math.min(n, l.length))].path);
    });
  const todo = [...L.KINDS.flatMap((k) => some(k, { page: 999, post: 999, product: 12, category: 8 }[k] ?? 4))],
    pages = todo.length,
    found = new Map();
  const each = (list, fn) =>
    Promise.all(Array.from({ length: Number(arg('workers', 3)) }, async () => {
      for (let x = list.shift(); x; x = list.shift()) {
        await fn(x);
        await wait(100);
      }
    }));
  await each(todo, async (page) => {
    for (const l of L.linksIn((await ask(L.HOST + page)).body, page)) {
      if (!known.has(l.toLowerCase())) found.set(l, (found.get(l) ?? new Set()).add(page));
    }
  });
  const out = [...found].map(([path, on]) => ({ path, on: on.size, hops: [] }));
  await each([...out], async (x) => {
    for (let u = x.path; u && x.hops.length < 4;) {
      const r = await ask(new URL(u, L.HOST), 'HEAD');
      x.hops.push([r.status, r.to ? L.pathOf(r.to) : null]);
      x.object = L.objectOfHeader(r.link);
      u = r.to && new URL(r.to, L.HOST).origin === L.HOST ? r.to : null;
    }
  });
  writeFileSync(join(dir, 'inside.json'), JSON.stringify(out));
  console.log(
    `${pages} pages read · ${out.length} other links in them · ${
      out.filter((x) => x.hops.at(-1)[0] !== 200).length
    } of these do not open`,
  );
}

function answersOf(dir) {
  const snap = JSON.parse(readFileSync(join(dir, 'snapshot.json'), 'utf8')), last = new Map();
  for (const l of readFileSync(join(dir, 'answers.jsonl'), 'utf8').split('\n').filter(Boolean)) {
    const x = JSON.parse(l);
    last.set(x.path, x);
  }
  // the verdict is worked out again from what the site answered, so a better rule also counts for the answers already
  // in
  const again = (
    r,
    a,
  ) => (a
    ? {
      status: a.status,
      by: a.by ?? null,
      head: a.head ?? null,
      ...L.verdictOf(r, { status: a.status, to: a.to, object: a.object }),
    }
    : null);
  return { snap, rows: linksOf(snap).map((r) => ({ ...r, answer: again(r, last.get(r.path)) })) };
}

function write(dir) {
  const { snap, rows } = answersOf(dir), date = arg('date', snap.taken.slice(0, 10)), month = date.slice(0, 7);
  const not = rows.filter((r) => !r.answer || ['error', 'unsure'].includes(r.answer.verdict));
  if (not.length) {
    console.error(`${not.length} links have no clear answer yet, e.g. ${not.slice(0, 3).map((r) => r.path).join(' ')}`);
    process.exitCode = 1;
    return;
  }
  const left = rows.filter((r) => L.looksPhone(r.path) || L.looksSpam(r.path)),
    none = rows.filter((r) => r.from === 'i' && r.answer.verdict === 'dead'),
    rest = rows.filter((r) => !left.includes(r) && !none.includes(r));
  const isOut = (r) => ['dead', 'wrong'].includes(r.answer.verdict) || r.from === 'e';
  const row = (r, to) => ({
    status: r.answer.status,
    kind: r.kind,
    lang: r.lang,
    id: r.answer.id ?? r.id,
    from: r.from,
    path: r.path,
    to,
    name: r.name,
  });
  const live = rest.filter((r) => !isOut(r)).map((r) => row(r, r.answer.to ?? null));
  const out = rest.filter(isOut).map((r) =>
    row(
      r,
      r.answer.got
        ? `opens ${r.answer.got.type} ${r.answer.got.id ?? ''}`.trim()
        : r.from === 'e'
        ? 'nothing published'
        : 'does not open',
    )
  );
  const opens = new Set(live.filter((r) => r.status === 200).map((r) => r.path)),
    own = new Map(
      Object.entries(snap.ids).flatMap(([k, l]) =>
        l.map((x) => [`${k.split(' ')[0]} ${x.id} ${L.langOf(x.path)}`, x.path])
      ),
    );
  const inner = existsSync(join(dir, 'inside.json')) ? JSON.parse(readFileSync(join(dir, 'inside.json'), 'utf8')) : [],
    planned = L.PLANNED.filter((r) => opens.has(r.from));
  const sent = [
    ...new Map(
      inner.map((x) => L.aliasOf(x, (type, id, lang) => own.get(`${type} ${id} ${lang}`), opens)).filter((r) =>
        r && !opens.has(r.from)
      ).map((r) => [r.from.toLowerCase(), r]),
    ).values(),
  ].sort((a, b) => (a.from < b.from ? -1 : 1));
  const ids = (f) => [...new Set(left.filter((r) => f(r.path)).map((r) => r.id))].sort((a, b) => a - b).join(' ');
  const by = 'Written by tools/storefront/links.mjs — never by hand.';
  writeFileSync(
    join(FIXTURES, `urls-${month}.txt`),
    L.writeFile(live, [
      `The public links of ibtekr.club that the new site must open (package storefront-0, output 1), one snapshot taken ${date}. ${by}`,
      'from: s = in the live sitemap · p = a published product the sitemap leaves out · v = the page of a maker who has published products · i = a page Google may index that the sitemap leaves out',
      '(a brand, a colour, material or style, a category of the blog, the Arabic page of a product that was never translated). id = the WordPress id the link opens.',
      'status 302 = the site sends a visitor without a cart or an account elsewhere.',
    ]),
  );
  writeFileSync(
    join(FIXTURES, `urls-${month}-out.txt`),
    L.writeFile(out, [
      `Links of ibtekr.club that are not carried over as they are (package storefront-0), taken ${date}: the last column says why. ${by}`,
      'from: s = the live sitemap lists it · e = the page of a maker who has nothing published.',
      `not written: ${left.length} links — makers ${
        ids(L.looksSpam)
      } are shops opened by bots (a web address as the name), and the address of maker ${
        ids(L.looksPhone)
      } is a phone number.`,
      `${none.length} published English products open nothing in Arabic (their translation is not published): no link, so nothing to carry.`,
    ]),
  );
  writeFileSync(
    join(FIXTURES, `redirects-${month}.txt`),
    L.writeRedirects([...planned, ...sent], [
      `The redirect table of the new ibtekr.club (package storefront-0), taken ${date}: the only addresses that answer 301, besides the rules (capitals, the last slash). ${by}`,
      "First what the owner decided (questions 1 and 14), then the old addresses found inside the site's own pages. Rank Math's own table is still to be added: it can only be exported from the WordPress admin.",
    ]),
  );
  const broken = inner.filter((x) => x.hops.at(-1)[0] !== 200);
  console.log(
    `redirects ${planned.length} decided + ${sent.length} found inside the pages · inner links that do not open ${broken.length}: ${
      broken.map((x) => x.path).join(' ')
    }`,
  );
  console.log(
    `links ${live.length} (${JSON.stringify(L.countsOf(live))}) · not 200: ${
      live.filter((r) => r.status !== 200).length
    } · out ${out.length} · not written ${left.length} · no Arabic page ${none.length}`,
  );
}

/** The same links on another address: the new site before the move, or the live domain right after it. */
async function check() {
  const base = String(arg('base', '')).replace(/\/+$/, ''),
    sample = Number(arg('sample', 0)),
    month = arg('month', '2026-12');
  if (!/^https?:\/\//.test(base)) {
    console.error('check: --base https://… is required');
    process.exitCode = 2;
    return;
  }
  let { rows } = L.readFile(readFileSync(join(FIXTURES, `urls-${month}.txt`), 'utf8'));
  if (sample) rows = rows.filter((_, i) => i % Math.ceil(rows.length / sample) === 0);
  const plan = new Map(
      L.readRedirects(readFileSync(join(FIXTURES, `redirects-${month}.txt`), 'utf8')).map((r) => [r.from, r.to]),
    ),
    bad = [],
    todo = [...rows];
  await Promise.all(Array.from({ length: Number(arg('workers', 3)) }, async () => {
    for (let r = todo.shift(); r; r = todo.shift()) {
      const a = await ask(base + r.path).catch((e) => ({ status: 0, body: '', error: e.message })),
        why = L.whyNot(r, a, L.headOf(a.body), plan.get(r.path));
      if (why) bad.push(`${r.path} — ${why}`);
    }
  }));
  console.log(`${rows.length - bad.length} / ${rows.length} open as they should`);
  for (const b of bad.slice(0, 50)) console.log('  ' + b);
  process.exitCode = bad.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = arg('dir'), what = process.argv[2];
  if (what !== 'check' && !dir) {
    console.error('links: snapshot | crawl | inside | write need --dir <work dir>; check needs --base');
    process.exit(2);
  }
  if (dir) mkdirSync(dir, { recursive: true });
  await ({
    snapshot: () => snapshot(dir),
    crawl: () => crawl(dir),
    inside: () => inside(dir),
    write: () => write(dir),
    check,
  }[what] ?? (() => {
    console.error('links: snapshot | crawl | inside | write | check');
    process.exitCode = 2;
  }))();
}
