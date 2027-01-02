// blog-publish: who may call it, and every gate it closes before WordPress is touched (0325 review #2 and #5). The site and Supabase
// are fakes — no key, no network. The article's own rules (pairCheck, wp, status) are the domain tests' (tests/domain/blog.test.mjs).
import { assertEquals } from 'jsr:@std/assert@1';
import { handler, type Deps } from './index.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;

const piece = { id: 'B1', kind: 'مقال', approved: true, cat: 'inspiration',
  langs: { ar: { title: 'عنوان', slug: 'anaser', meta: 'وصف', kw: 'كلمة', body: 'نص', cover: { path: 'c-1/cover-ar.jpg', alt: 'صورة' } },
           en: { title: 'Title', slug: 'title', meta: 'Meta', kw: 'word', body: 'Text', cover: { path: 'c-1/cover-ar.jpg', alt: 'cover' } } } };

function fakeDb(camp: Json | null, calls: string[] = []) {
  const one = (row: Json | null) => ({ select: () => one(row), eq: () => one(row), maybeSingle: () => Promise.resolve({ data: row, error: null }) });
  return {
    calls,
    from: (t: string) => { calls.push('from:' + t); return one(t === 'mkt_campaigns' ? camp : null); },
    rpc: (name: string) => { calls.push('rpc:' + name); return Promise.resolve({ data: false, error: null }); }, // integration_paused('woo') = false
    storage: { from: () => ({ download: () => Promise.resolve({ data: null, error: { message: 'x' } }) }) },
  };
}
const req = (body: unknown, auth = 'Bearer member') => new Request('http://x/blog-publish', { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });
function deps(db: Json, who: { user?: string | null; admin?: boolean; publish?: boolean }, env: Json = {}, fetched: string[] = []): Deps {
  const user = who.user === undefined ? 'u-1' : who.user;
  return {
    env, db, now: () => '2026-12-27T10:00:00Z',
    fetch: ((u: string) => { fetched.push(String(u)); return Promise.resolve(new Response('[]', { status: 200 })); }) as unknown as typeof fetch,
    userDb: () => ({ rpc: (name: string) => Promise.resolve({ data: name === 'is_admin' ? !!who.admin : name === 'has_perm' ? (who.publish ? 'F' : 'P') : null, error: null }) }),
    userId: () => Promise.resolve(user),
  };
}
const ON = { WOO_URL: 'https://site.test', WOO_WP_USER: 'editor', WOO_WP_APP_PASSWORD: 'pass', WOO_PUSH_ENABLED: '1' };
const camp = (over: Json = {}) => ({ id: 'c-1', archived_at: null, test_used: false, state: { pieces: [piece] }, ...over });

Deno.test('blog-publish: no token → 401, a member without «النشر على الموقع» → 403, nothing read', async () => {
  const db = fakeDb(camp());
  assertEquals((await handler(req({ action: 'cats' }, ''), deps(db, { user: null }))).status, 401);
  assertEquals((await handler(req({ action: 'cats' }), deps(db, { publish: false }))).status, 403);
  assertEquals(db.calls.length, 0);
});

Deno.test('blog-publish: GET 405, a bad body 400, an unknown action 400', async () => {
  const d = deps(fakeDb(camp()), { publish: true }, ON);
  assertEquals((await handler(new Request('http://x', { method: 'GET' }), d)).status, 405);
  assertEquals((await handler(new Request('http://x', { method: 'POST', body: 'x' }), d)).status, 400);
  assertEquals((await handler(req({ action: 'drop' }), d)).status, 400);
});

Deno.test('blog-publish: a paused link says «متوقف مؤقتًا» and never touches the site', async () => {
  const db = fakeDb(camp());
  db.rpc = (name: string) => Promise.resolve({ data: name === 'integration_paused', error: null });
  const fetched: string[] = [];
  const r = await handler(req({ action: 'cats' }), deps(db, { publish: true }, ON, fetched));
  assertEquals(r.status, 200);
  assertEquals((await r.json()).reason, 'paused');
  assertEquals(fetched.length, 0);
});

Deno.test('blog-publish: «السماح بالكتابة» مقفول → skipped, and the site is not called', async () => {
  const fetched: string[] = [];
  const r = await handler(req({ action: 'cats' }), deps(fakeDb(camp()), { publish: true }, { ...ON, WOO_PUSH_ENABLED: '0' }, fetched));
  assertEquals((await r.json()).reason, 'push_disabled');
  assertEquals(fetched.length, 0);
});

Deno.test('blog-publish: a test campaign never publishes, and a piece nobody approved never publishes', async () => {
  const t = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }), deps(fakeDb(camp({ test_used: true })), { publish: true }, ON));
  assertEquals(t.status, 409);
  assertEquals((await t.json()).reason, 'test');
  const s = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }),
    deps(fakeDb(camp({ state: { pieces: [{ ...piece, approved: false }] } })), { publish: true }, ON));
  assertEquals(s.status, 409);
  assertEquals((await s.json()).reason, 'not_approved');
});

Deno.test('blog-publish: no bridge on the site → its own message, and nothing is uploaded or posted', async () => {
  const fetched: string[] = [];
  const d = deps(fakeDb(camp()), { publish: true }, ON, fetched);
  d.fetch = ((u: string) => { fetched.push(String(u)); return Promise.resolve(new Response(String(u).includes('/ibtekr/v1/') ? '{"code":"rest_no_route"}' : '[]', { status: String(u).includes('/ibtekr/v1/') ? 404 : 200 })); }) as unknown as typeof fetch;
  // deno-lint-ignore no-explicit-any
  const g = globalThis as any; const was = g.IBBlog; g.IBBlog = { ...was, pairCheck: () => ({ ready: true, blocks: 0, missing: [], ar: { blocks: 0 }, en: { blocks: 0 } }) };
  try {
    const r = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }), d);
    assertEquals(r.status, 200);
    const b = await r.json();
    assertEquals([b.result, b.reason], ['error', 'bridge_missing']);
    assertEquals(fetched.some((u) => u.includes('/wp/v2/media') || u.endsWith('/post')), false);
  } finally { g.IBBlog = was; }
});

Deno.test('blog-publish: a cover outside the campaign’s own folder is refused, not uploaded', async () => {
  const far = { ...piece, langs: { ...piece.langs, ar: { ...piece.langs.ar, cover: { path: 'other-campaign/cover.jpg', alt: '' } },
                                                    en: { ...piece.langs.en, cover: { path: 'other-campaign/cover.jpg', alt: '' } } } };
  const fetched: string[] = [];
  const r = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }),
    deps(fakeDb(camp({ state: { pieces: [far] } })), { publish: true }, ON, fetched));
  const b = await r.json();
  assertEquals(b.result, 'error');
  assertEquals(fetched.some((u) => u.includes('/wp/v2/media')), false); // nothing uploaded
});

// ---- a real press, against a fake site that answers as the bridge does (28 Dec: what the first run of the bridge on a real WordPress turned up —
// tools/wordpress/test checks the bridge itself)
const words = (n: number, w: string) => '<p>' + Array.from({ length: n }, () => w).join(' ') + '</p>';
const AR = { title: 'دليل تزيين الصالون بالمكرمية: أفكار ومقاسات', slug: 'دليل-تزيين-الصالون-بالمكرمية', kw: 'المكرمية', status: 'publish',
  meta: 'المكرمية بتغيّر شكل الصالون من غير تجديد: مقاسات، وترتيب، وأفكار تناسب كل ميزانية — دليل عملي من ابتكر.',
  body: '<p>المكرمية بتغيّر الصالون من غير تجديد.</p>' + words(320, 'كلمة') + '<h3>أ</h3><h3>ب</h3><h3>ج</h3>', cover: { path: 'c-1/cover.jpg', alt: 'لوحة مكرمية', width: 1200 } };
const EN = { title: 'How to Style Your Living Room with Macrame', slug: 'how-to-style-your-living-room-with-macrame', kw: 'macrame', status: 'publish',
  meta: 'Macrame changes a living room without renovating: sizes, placement and ideas for every budget — a practical Ibtekr guide.',
  body: '<p>Macrame changes a living room.</p>' + words(320, 'word') + '<h3>A</h3><h3>B</h3><h3>C</h3>', cover: { path: 'c-1/cover.jpg', alt: 'Macrame wall hanging', width: 1200 } };
const ready = camp({ state: { pieces: [{ id: 'B1', kind: 'مقال', approved: true, cat: 'inspiration', langs: { ar: AR, en: EN } }] } });

function liveDb(rows: Json[] = []) {
  const jpg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8])]);
  const from = (t: string) => {
    const q: Json = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve({ data: t === 'mkt_campaigns' ? ready : null, error: null }),
      upsert: (r: Json) => { const at = rows.findIndex((x) => x.lang === r.lang); if (at < 0) rows.push({ ...r }); else rows[at] = { ...rows[at], ...r }; return Promise.resolve({ error: null }); },
      then: (ok: (v: Json) => unknown) => Promise.resolve({ data: t === 'mkt_blog_posts' ? rows.map((r) => ({ ...r })) : null, error: null }).then(ok) };
    return q;
  };
  return { rows, from, rpc: () => Promise.resolve({ data: false, error: null }), storage: { from: () => ({ download: () => Promise.resolve({ data: jpg, error: null }) }) } };
}
function fakeSite(posts: Json[] = [], answer: Json = {}) {
  const sent: Json[] = []; let last = 500;
  const fetcher = (u: string, init: RequestInit = {}) => {
    const url = new URL(String(u)); const p = url.pathname.replace('/wp-json', '');
    const out = (b: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(b), { status }));
    if (p === '/wp/v2/posts') return out(url.searchParams.get('page') === '1' ? posts.filter((x) => x.lang === url.searchParams.get('lang')) : []);
    if (p === '/ibtekr/v1/check') return out({ ok: true, ver: '1.1.0', default: 'en', langs: ['en', 'ar'] });
    if (p === '/wp/v2/media') return out({ id: 77 }, 201);
    if (p === '/ibtekr/v1/term') { sent.push(JSON.parse(String(init.body))); return out([]); }
    if (p !== '/ibtekr/v1/post') return out({}, 404);
    const b = JSON.parse(String(init.body)); sent.push(b);
    const id = b.id ?? ++last;
    return out({ id, link: 'https://site.test/' + id, status: b.status, lang: b.lang, trid: 9, linked: b.translation_of ? true : null, ...answer });
  };
  return { sent, fetcher };
}
const press = async (db: Json, site: ReturnType<typeof fakeSite>, body: Json = { action: 'post', campaign_id: 'c-1', piece_id: 'B1' }) => {
  const d = deps(db, { publish: true }, ON); d.fetch = site.fetcher as unknown as typeof fetch;
  return await (await handler(req(body), d)).json();
};

Deno.test('blog-publish: one press makes the two versions — the site’s own language first, the other linked to it, each with its ref', async () => {
  const db = liveDb(); const site = fakeSite();
  const b = await press(db, site);
  assertEquals(b.result, 'ok', JSON.stringify(b));
  assertEquals(site.sent.map((x) => [x.lang, x.id ?? null, x.translation_of ?? 0, x.ref, x.featured_media]), [
    ['en', null, 0, 'c-1:B1:en', 77], ['ar', null, 501, 'c-1:B1:ar', 77]]);
  assertEquals(db.rows.map((r) => [r.lang, r.wp_id, r.wp_status, r.error]), [['en', 501, 'publish', null], ['ar', 502, 'publish', null]]);
});

Deno.test('blog-publish: the second press updates the same two articles — their own links on the site are not duplicates', async () => {
  const db = liveDb([{ lang: 'en', wp_id: 501, cover_path: 'c-1/cover.jpg', cover_media: 77 }, { lang: 'ar', wp_id: 502, cover_path: 'c-1/cover.jpg', cover_media: 77 }]);
  const site = fakeSite([{ id: 501, lang: 'en', slug: EN.slug, title: { rendered: EN.title } }, { id: 502, lang: 'ar', slug: encodeURIComponent(AR.slug).toLowerCase(), title: { rendered: AR.title } }]);
  const b = await press(db, site);
  assertEquals(b.result, 'ok', JSON.stringify(b));
  assertEquals(site.sent.map((x) => [x.lang, x.id, x.translation_of ?? 0]), [['en', 501, 0], ['ar', 502, 501]]);
});

Deno.test('blog-publish: another article already has the link → refused, in Arabic too (the site answers it encoded)', async () => {
  for (const taken of [{ id: 9, lang: 'en', slug: EN.slug }, { id: 9, lang: 'ar', slug: encodeURIComponent(AR.slug).toLowerCase() }]) {
    const site = fakeSite([taken]); const b = await press(liveDb(), site);
    assertEquals([b.result, b.reason, b.review], ['error', 'seo_blocked', taken.lang === 'ar' ? { ar: 1, en: 0 } : { ar: 0, en: 1 }]);
    assertEquals(site.sent.length, 0);
  }
});

Deno.test('blog-publish: a version WPML did not link is said, and its number is kept for the next press', async () => {
  const db = liveDb(); const site = fakeSite([], { linked: false });
  const b = await press(db, site);
  assertEquals(b.result, 'partial');
  assertEquals(/ماترابطش/.test(b.message), true, b.message);
  assertEquals(db.rows.map((r) => [r.lang, r.wp_id, !!r.error]), [['en', 501, true], ['ar', 502, true]]);
});

Deno.test('blog-publish: a long Arabic category key reaches the bridge whole', async () => {
  const key = encodeURIComponent('ديكور-البيت-والمكتب-والمحلات').toLowerCase(); const site = fakeSite();
  const b = await press(liveDb(), site, { action: 'term', op: 'delete', term: { key } });
  assertEquals([b.result, key.length > 80, site.sent[0].key], ['ok', true, key]);
});

Deno.test('blog-publish: ping (OA-002) — the bridge’s version and languages, a site without it, wrong site keys, and a paused link is said, not hidden', async () => {
  const ask = async (routes: (u: string) => Response, paused = false, env: Json = ON) => {
    const db = fakeDb(camp()); if (paused) db.rpc = (name: string) => Promise.resolve({ data: name === 'integration_paused', error: null });
    const d = deps(db, { publish: true }, env); d.fetch = ((u: string) => Promise.resolve(routes(String(u)))) as unknown as typeof fetch;
    return await (await handler(req({ action: 'ping' }), d)).json();
  };
  const on = (u: string) => (u.includes('/ibtekr/v1/check') ? Response.json({ ok: true, ver: '1.1.0', langs: ['ar', 'en'], default: 'en' }) : Response.json([]));
  const off = (u: string) => (u.includes('/ibtekr/v1/') ? Response.json({ code: 'rest_no_route' }, { status: 404 }) : Response.json([]));
  assertEquals(await ask(on), { result: 'ok', bridge: true, ver: '1.1.0', langs: ['ar', 'en'], default: 'en', push: true, paused: false });
  const held = await ask(on, true); assertEquals([held.bridge, held.paused], [true, true]);
  const shut = await ask(on, false, { ...ON, WOO_PUSH_ENABLED: '0' }); assertEquals([shut.bridge, shut.push], [true, false]);
  const none = await ask(off); assertEquals([none.reason, none.push, none.paused], ['bridge_missing', true, false]);
  assertEquals((await ask(() => Response.json({}, { status: 401 }))).reason, 'auth');
  assertEquals((await ask(on, false, {})).reason, 'not_configured');
});

// SF-023 §4 · on a `system` site there is no WordPress to link: the article becomes a page document of ours, and the site
// is never called. An absent `site_mode` keeps every other test in this file on the `woo` path, which is the point.
Deno.test('blog-publish: on a system site the article becomes our own page and WordPress is never called', async () => {
  const calls: string[] = [];
  const one = (row: Json | null) => ({ select: () => one(row), eq: () => one(row), maybeSingle: () => Promise.resolve({ data: row, error: null }) });
  const db: Json = {
    calls,
    from: (t: string) => { calls.push('from:' + t); return one(t === 'mkt_campaigns' ? camp() : t === 'settings' ? { data: { site_mode: 'system' } } : null); },
    rpc: (name: string) => { calls.push('rpc:' + name); return Promise.resolve({ data: name === 'shop_page_put' ? { no: 1001, path: '/blog/title/', ar_path: '/ar/blog/title/' } : false, error: null }); },
    storage: { from: () => ({ download: () => Promise.resolve({ data: null, error: { message: 'x' } }) }) },
  };
  const fetched: string[] = [];
  const r = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }), deps(db, { publish: true }, ON, fetched));
  const body = await r.json();
  assertEquals(r.status, 200);
  assertEquals(body.mode, 'system');
  assertEquals(body.result, 'published');
  assertEquals(body.path, '/blog/title/');
  assertEquals(calls.includes('rpc:shop_page_put'), true);
  assertEquals(fetched.length, 0); // no bridge, no WordPress, no cover upload
});

Deno.test('blog-publish: the same press with no site_mode goes to WordPress, not to our pages', async () => {
  const calls: string[] = [];
  const db = fakeDb(camp(), calls);
  const fetched: string[] = [];
  const r = await handler(req({ action: 'post', campaign_id: 'c-1', piece_id: 'B1' }), deps(db, { publish: true }, ON, fetched));
  const body = await r.json();
  assertEquals(calls.includes('rpc:shop_page_put'), false); // the system branch never ran
  assertEquals(body.mode === 'system', false);
  assertEquals(fetched.length > 0 || body.reason === 'bridge_missing', true); // it tried the site, as it always did
});
