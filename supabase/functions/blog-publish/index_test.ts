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
