// deno-lint-ignore-file no-explicit-any
// mkt-publish handler tests (phase 9.5.2): the crons' auth and switch, publishing a row to Facebook (post / carousel / story) and
// Instagram (container → FINISHED → media_publish, a container still preparing kept for the next run), the failures as our codes
// (and the timed-out last call as «uncertain»), «انشر دلوقتي», deleting a live post, the numbers and the platform's own posts, the
// connection's status and the switch. No network: a fake fetch routes «METHOD path» of graph.facebook.com; the database is
// ../_test/fakes.ts with mkt_publish_claim / mkt_stats_put played by the test.
import { assert, assertEquals, assertFalse } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const U = { admin: '00000000-0000-4000-8000-0000000051d1', pub: '00000000-0000-4000-8000-0000000051d2', view: '00000000-0000-4000-8000-0000000051d3', none: '00000000-0000-4000-8000-0000000051d4' };
const MEMBERS: Record<string, { uid: string; admin?: boolean; view?: string; publish?: string; create?: string; agent?: boolean; products?: string; agents?: string[] }> = {
  'jwt-admin': { uid: U.admin, admin: true }, 'jwt-pub': { uid: U.pub, view: 'F', publish: 'F', create: 'F' }, 'jwt-view': { uid: U.view, view: 'F', publish: 'N' }, 'jwt-none': { uid: U.none, view: 'N', publish: 'N' },
  'jwt-noagent': { uid: '00000000-0000-4000-8000-0000000051d5', view: 'F', publish: 'N', agent: false }, // sees the page, does not work with the media buyer (0185)
  'jwt-ops': { uid: '00000000-0000-4000-8000-0000000051d6', view: 'N', products: 'F', agents: ['stock'] }, // the products and the ops assistant, no marketing
  'jwt-prod': { uid: '00000000-0000-4000-8000-0000000051d7', view: 'N', products: 'F', agents: [] }, // sees the products, does not work with the ops assistant
};
const META_ENV = { ...ENV, META_APP_ID: '1234567890', META_APP_SECRET: 'app-secret-0123456789abcdef' };
const PAGE = { id: '111', name: 'Ibtekr Club', token: 'EAAB'.repeat(12), ig: { id: '777', username: 'ibtekr.club' } };
const CID = '00000000-0000-4000-8000-00000000c051';
type Route = { status?: number; body?: unknown } | ((call: GraphCall) => { status?: number; body?: unknown } | Error);
type GraphCall = { method: string; path: string; query: Record<string, string>; auth: string | null; body: any; host: string; key: string | null };
function fakeGraph(routes: Record<string, Route> = {}) {
  const calls: GraphCall[] = [];
  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const h = new Headers(init.headers); const ct = h.get('content-type') ?? '';
    const body = !init.body ? undefined : init.body instanceof FormData ? Object.fromEntries([...init.body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : { type: v.type, size: v.size, name: v.name }]))
      : ct.includes('json') ? JSON.parse(String(init.body)) : Object.fromEntries(new URLSearchParams(String(init.body)));
    const call: GraphCall = { method: init.method ?? 'GET', path: url.pathname.replace(/^\/v21\.0\//, ''), query: Object.fromEntries(url.searchParams), auth: h.get('authorization'), body, host: url.host, key: h.get('x-goog-api-key') };
    calls.push(call);
    const r = routes[`${call.method} ${call.path}`]; const reply = typeof r === 'function' ? r(call) : r;
    if (reply instanceof Error) throw reply;
    if (!reply) return new Response(JSON.stringify({ error: { message: 'no route', code: 100 } }), { status: 404 });
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}
const timeout = () => Object.assign(new Error('aborted'), { name: 'AbortError' });
const post = (extra: Record<string, any> = {}) => ({ id: 5001, src: 'system', campaign_id: CID, piece: 'P1', kind: 'بوست', name: 'دفا الشتا', caption: 'كابشن', tags: '#إبتكر', images: [CID + '/pub-a.jpg'], platform: 'فيسبوك', day: '2026-10-24', time: '19:00', how: 'publish', status: 'مجدول', attempts: 0, ...extra });
type Opts = { posts?: any[]; routes?: Record<string, Route>; auto?: boolean | null; linked?: boolean | 'no_ig'; storage?: Record<string, Uint8Array>; env?: Record<string, string>; trends?: any; trendRows?: any[]; ai?: any; tables?: Record<string, any[]> };
function setup({ posts = [], routes = {}, auto = true, linked = true, storage, env = META_ENV, trends, trendRows = [], ai, tables = {} }: Opts = {}) {
  const ref: { db: any } = { db: null };
  const nowMs = Date.parse(NOW);
  const busy = (r: any) => r.claimed_at && nowMs - Date.parse(r.claimed_at) < 300_000;
  const page = linked === 'no_ig' ? { ...PAGE, ig: null } : PAGE;
  const serp = new Map<string, { day: string; n: number }>(); // the day's SerpApi count as the database holds it between two awaits
  const rpc = {
    cs_secret_get: ({ p_name }: any) => (p_name === 'meta_pages' && linked ? JSON.stringify({ page }) : null),
    sync_secret_matches: ({ candidate }: any) => candidate === 'sync-secret-ok',
    mkt_publish_claim: async ({ p_limit, p_id }: any) => {
      const all = ref.db.rows('mkt_posts');
      const pick = p_id ? all.filter((r: any) => r.id === p_id && r.src === 'system' && ['مجدول', 'فشل'].includes(r.status) && !busy(r))
        : all.filter((r: any) => r.src === 'system' && r.status === 'مجدول' && r.how === 'publish' && r.day <= '2026-10-25' && !busy(r)).slice(0, p_limit);
      for (const r of pick) await ref.db.from('mkt_posts').update({ claimed_at: NOW, attempts: (r.attempts ?? 0) + 1, ...(p_id ? { how: 'publish', status: 'مجدول', error: null, work: r.status === 'فشل' ? null : r.work } : {}) }).eq('id', r.id);
      return pick.map((r: any) => ref.db.row('mkt_posts', r.id));
    },
    serp_use_claim: async ({ p_feature, p_day, p_want, p_max }: any) => {
      const key = p_feature + '_use'; const row = ref.db.row('sync_state', key, 'key'); const held = serp.get(key);
      const n = held && held.day === p_day ? held.n : row && row.value?.day === p_day ? Number(row.value.n) || 0 : 0;
      const g = Math.max(0, Math.min(p_want, p_max - n)); serp.set(key, { day: p_day, n: n + g });
      await ref.db.from('sync_state').upsert({ key, value: { day: p_day, n: n + g }, updated_at: NOW }, { onConflict: 'key' });
      return g;
    },
    serp_use_refund: async ({ p_feature, p_day, p_n }: any) => {
      const key = p_feature + '_use'; const held = serp.get(key); if (!held || held.day !== p_day) return 0;
      held.n = Math.max(0, held.n - p_n);
      await ref.db.from('sync_state').upsert({ key, value: { day: p_day, n: held.n }, updated_at: NOW }, { onConflict: 'key' });
      return held.n;
    },
    mkt_stats_put: async ({ p_rows }: any) => { for (const x of p_rows) await ref.db.from('mkt_posts').update({ views: x.views, reach: x.reach, likes: x.likes, comments: x.comments, shares: x.shares, saves: x.saves, eng: x.eng, stats_at: NOW }).eq('id', x.id); return p_rows.length; },
  };
  const files = storage ?? Object.fromEntries(['pub-a.jpg', 'pub-b.jpg', 'pub-c.jpg', 'p.png'].map((f) => [`marketing/${CID}/${f}`, new Uint8Array([1])]));
  const settings = (auto == null ? [] : [{ section: 'marketing', data: { autopublish: auto, ...(trends ? { trends } : {}) } }]).concat(ai ? [{ section: 'ai', data: ai }] : []);
  const db = fakeDb({ mkt_posts: posts, settings, mkt_trends: trendRows, ...tables }, { rpc, storage: files });
  ref.db = db;
  const userDb = (jwt: string) => { const m = MEMBERS[jwt]; return fakeDb({}, { rpc: m ? { has_perm: ({ key }: any) => (key === 'marketing.view' ? m.view ?? 'N' : key === 'marketing.publish' ? m.publish ?? 'N' : key === 'marketing.create' ? m.create ?? 'N' : key === 'products.view' ? m.products ?? 'N' : 'N'), is_admin: () => !!m.admin,
    ai_agent_can: ({ p_agent }: any) => (m.agents ? m.agents.includes(p_agent) : m.agent ?? (!!m.admin || m.view === 'F')) } : {} }); };
  const g = fakeGraph(routes);
  const deps = { env, db, now: () => NOW, userDb, userId: async (jwt: string) => MEMBERS[jwt]?.uid ?? null, fetch: g.fetch, sleep: async () => {} };
  return { deps, db, graph: g };
}
async function call(deps: any, b: unknown, jwt: string | null = 'jwt-pub', secret: string | null = null) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (jwt) headers.authorization = 'Bearer ' + jwt; if (secret) headers['x-sync-secret'] = secret;
  const res = await handler(new Request('http://x/mkt-publish', { method: 'POST', headers, body: JSON.stringify(b) }), deps);
  return { res, body: await res.json() };
}
const cron = (deps: any, action: string, secret = 'sync-secret-ok') => call(deps, { action }, null, secret);

Deno.test('the crons: the sync secret only, due / stats only; the switch off → nothing claimed', async () => {
  const { deps, db } = setup({ posts: [post()], auto: false });
  assertEquals((await cron(deps, 'due', 'wrong')).res.status, 401);
  assertEquals((await cron(deps, 'status')).res.status, 401);
  const r = await cron(deps, 'due');
  assertEquals(r.body, { result: 'skipped', reason: 'off' });
  assertFalse(db.calls.some((c: any) => c.op === 'rpc' && c.name === 'mkt_publish_claim'));
  // no settings row at all = off too
  const s2 = setup({ posts: [post()], auto: null });
  assertEquals((await cron(s2.deps, 'due')).body.reason, 'off');
});

Deno.test('due: a Facebook post — signed link, the stage saved before the publishing call, the post id and its link back on the row', async () => {
  const stages: string[] = [];
  const { deps, db, graph } = setup({ posts: [post()], routes: {
    'POST 111/photos': (c) => { stages.push(db.row('mkt_posts', 5001).work?.stage ?? 'none'); return { body: { id: '9001', post_id: '111_9001' }, ...(c.body.published === 'true' ? {} : { status: 400 }) }; },
    'GET 111_9001': { body: { permalink_url: 'https://www.facebook.com/111/posts/9001' } },
  } });
  const r = await cron(deps, 'due');
  assertEquals(r.body, { result: 'ok', published: 1, failed: 0, waiting: 0 });
  assertEquals(stages, ['publishing']);
  const p = graph.calls.find((c) => c.path === '111/photos')!;
  assertEquals(p.body.message, 'كابشن\n\n#إبتكر'); assert(p.body.url.startsWith('https://signed.test/marketing/' + CID + '/pub-a.jpg'));
  assertEquals(p.auth, 'Bearer ' + PAGE.token);
  const row = db.row('mkt_posts', 5001);
  assertEquals([row.status, row.external_id, row.post_url, row.error, row.work, row.claimed_at], ['اتنشر', '111_9001', 'https://www.facebook.com/111/posts/9001', null, null, null]);
  assertEquals(row.published_at, NOW);
});

Deno.test('due: a Facebook carousel = hidden photos then one feed post; a story = a hidden photo then a photo story', async () => {
  let n = 0;
  const { deps, db, graph } = setup({ posts: [post({ kind: 'كاروسيل', images: [CID + '/pub-a.jpg', CID + '/pub-b.jpg', CID + '/pub-c.jpg'] }), post({ id: 5002, piece: 'X1', kind: 'ستوري' })], routes: {
    'POST 111/photos': () => ({ body: { id: String(8000 + ++n) } }),
    'POST 111/feed': { body: { id: '111_7000' } },
    'POST 111/photo_stories': { body: { success: true, post_id: '111_7100' } },
  } });
  const r = await cron(deps, 'due');
  assertEquals(r.body.published, 2);
  const photos = graph.calls.filter((c) => c.path === '111/photos');
  assert(photos.slice(0, 3).every((c) => c.body.published === 'false' && c.body.temporary === 'true'));
  assertEquals(graph.calls.find((c) => c.path === '111/feed')!.body, { message: 'كابشن\n\n#إبتكر', attached_media: [{ media_fbid: '8001' }, { media_fbid: '8002' }, { media_fbid: '8003' }] });
  assertEquals(graph.calls.find((c) => c.path === '111/photo_stories')!.body, { photo_id: '8004' });
  assertEquals(db.row('mkt_posts', 5001).external_id, '111_7000'); assertEquals(db.row('mkt_posts', 5002).external_id, '111_7100');
});

Deno.test('due: Instagram — the container, FINISHED, media_publish; still preparing → kept for the next run, published then without uploading again', async () => {
  let ready = false;
  const { deps, db, graph } = setup({ posts: [post({ platform: 'انستجرام' })], routes: {
    'POST 777/media': { body: { id: '4400' } },
    'GET 4400': () => ({ body: { status_code: ready ? 'FINISHED' : 'IN_PROGRESS' } }),
    'POST 777/media_publish': { body: { id: '17890001' } },
    'GET 17890001': { body: { permalink: 'https://www.instagram.com/p/abc/' } },
  } });
  let r = await cron(deps, 'due');
  assertEquals(r.body, { result: 'ok', published: 0, failed: 0, waiting: 1 });
  let row = db.row('mkt_posts', 5001);
  assertEquals([row.status, row.work, row.claimed_at], ['مجدول', { stage: 'container', container: '4400' }, null]);
  assertEquals(graph.calls.filter((c) => c.path === '4400').length, 6); // polled, then left
  ready = true;
  r = await cron(deps, 'due');
  assertEquals(r.body.published, 1);
  assertEquals(graph.calls.filter((c) => c.path === '777/media').length, 1, 'the image was not uploaded twice');
  assertEquals(graph.calls.find((c) => c.path === '777/media')!.body, { image_url: graph.calls.find((c) => c.path === '777/media')!.body.image_url, caption: 'كابشن\n\n#إبتكر' });
  assertEquals(graph.calls.find((c) => c.path === '777/media_publish')!.body, { creation_id: '4400' });
  row = db.row('mkt_posts', 5001);
  assertEquals([row.status, row.external_id, row.post_url], ['اتنشر', '17890001', 'https://www.instagram.com/p/abc/']);
});

Deno.test('due: an Instagram carousel = its children, then the carousel with their ids; a story has no caption', async () => {
  let k = 0;
  const { deps, graph } = setup({ posts: [post({ platform: 'انستجرام', kind: 'كاروسيل', images: [CID + '/pub-a.jpg', CID + '/pub-b.jpg'] }), post({ id: 5002, piece: 'X1', platform: 'انستجرام', kind: 'ستوري' })], routes: {
    'POST 777/media': (c) => ({ body: { id: c.body.media_type === 'CAROUSEL' ? '4500' : String(4600 + ++k) } }),
    'GET 4500': { body: { status_code: 'FINISHED' } }, 'GET 4601': { body: { status_code: 'FINISHED' } }, 'GET 4602': { body: { status_code: 'FINISHED' } }, 'GET 4603': { body: { status_code: 'FINISHED' } },
    'POST 777/media_publish': (c) => ({ body: { id: c.body.creation_id === '4500' ? '1801' : '1802' } }),
  } });
  assertEquals((await cron(deps, 'due')).body.published, 2);
  const media = graph.calls.filter((c) => c.path === '777/media').map((c) => c.body);
  assertEquals(media[0].is_carousel_item, 'true'); assertEquals(media[1].is_carousel_item, 'true');
  assertEquals([media[2].media_type, media[2].children, media[2].caption], ['CAROUSEL', '4601,4602', 'كابشن\n\n#إبتكر']);
  assertEquals([media[3].media_type, media[3].caption], ['STORIES', undefined]);
});

Deno.test('9.5.5 due: a Facebook reel = start (video id), the MP4 by its signed link on rupload (OAuth), finish with the text; an Instagram reel = a REELS container with video_url then media_publish', async () => {
  const reel = (extra: Record<string, any> = {}) => post({ kind: 'ريل', images: [CID + '/vid-V1-mix-1.mp4', CID + '/gen-V1-s1-a.png'], ...extra });
  const stages: string[] = [];
  const { deps, db, graph } = setup({ posts: [reel(), reel({ id: 5002, piece: 'V1', platform: 'انستجرام' })], storage: { [`marketing/${CID}/vid-V1-mix-1.mp4`]: new Uint8Array([1]), [`marketing/${CID}/gen-V1-s1-a.png`]: new Uint8Array([1]) }, routes: {
    'POST 111/video_reels': (c) => { stages.push(db.row('mkt_posts', 5001).work?.stage ?? 'none'); return c.body.upload_phase === 'start' ? { body: { video_id: '9500', upload_url: 'https://rupload.facebook.com/video-upload/v21.0/9500' } } : { body: { success: true, post_id: '111_9500' } }; },
    'POST /video-upload/v21.0/9500': { body: { success: true } }, // rupload keeps its own path (the fake strips graph's /v21.0/ prefix only)
    'POST 777/media': { body: { id: '4500' } }, 'GET 4500': { body: { status_code: 'FINISHED' } }, 'POST 777/media_publish': { body: { id: '17900' } }, 'GET 17900': { body: { permalink: 'https://www.instagram.com/reel/abc/' } },
  } });
  const r = await cron(deps, 'due');
  assertEquals(r.body, { result: 'ok', published: 2, failed: 0, waiting: 0 });
  assertEquals(stages, ['none', 'publishing']); // start before any stage; finish is the publishing call (a timeout there = «uncertain»)
  const up = graph.calls.find((c) => c.path === '/video-upload/v21.0/9500')!;
  assertEquals(up.auth, 'OAuth ' + PAGE.token);
  const fin = graph.calls.filter((c) => c.path === '111/video_reels')[1];
  assertEquals(fin.body, { upload_phase: 'finish', video_id: '9500', video_state: 'PUBLISHED', description: 'كابشن\n\n#إبتكر' });
  const fb = db.row('mkt_posts', 5001);
  assertEquals([fb.status, fb.external_id, fb.post_url, fb.work], ['اتنشر', '111_9500', 'https://www.facebook.com/reel/9500', null]);
  const ig = graph.calls.find((c) => c.path === '777/media')!;
  assertEquals([ig.body.media_type, ig.body.share_to_feed, ig.body.caption], ['REELS', 'true', 'كابشن\n\n#إبتكر']);
  assert(ig.body.video_url.startsWith('https://signed.test/marketing/' + CID + '/vid-V1-mix-1.mp4')); assertEquals(ig.body.image_url, undefined);
  assertEquals([db.row('mkt_posts', 5002).status, db.row('mkt_posts', 5002).external_id], ['اتنشر', '17900']);
  // a reel whose first file is not a video fails before any call
  const s2 = setup({ posts: [reel({ images: [CID + '/gen-V1-s1-a.png'] })] });
  await cron(s2.deps, 'due');
  assertEquals([s2.db.row('mkt_posts', 5001).status, s2.db.row('mkt_posts', 5001).error], ['فشل', 'video']); assertEquals(s2.graph.calls.length, 0);
});

Deno.test('the failures: Meta\'s refusal as our code, the bad row before any call, the timed-out last call «uncertain», no page / no Instagram', async () => {
  const s1 = setup({ posts: [post()], routes: { 'POST 111/photos': { status: 400, body: { error: { code: 190, message: 'expired' } } } } });
  await cron(s1.deps, 'due');
  assertEquals([s1.db.row('mkt_posts', 5001).status, s1.db.row('mkt_posts', 5001).error], ['فشل', 'token']);
  const s2 = setup({ posts: [post({ platform: 'انستجرام' })], routes: { 'POST 777/media': { status: 400, body: { error: { code: 9004, error_subcode: 2207052, message: 'fetch' } } } } });
  await cron(s2.deps, 'due');
  assertEquals(s2.db.row('mkt_posts', 5001).error, 'image');
  const s3 = setup({ posts: [post({ platform: 'انستجرام', images: [CID + '/p.png'] }), post({ id: 5002, piece: 'V1', kind: 'ريل' })] });
  await cron(s3.deps, 'due');
  assertEquals([s3.db.row('mkt_posts', 5001).error, s3.db.row('mkt_posts', 5002).error], ['images', 'video']); // 9.5.5: a reel without its MP4
  assertEquals(s3.graph.calls.length, 0, 'nothing reached Meta');
  const s4 = setup({ posts: [post()], routes: { 'POST 111/photos': () => timeout() } });
  await cron(s4.deps, 'due');
  assertEquals(s4.db.row('mkt_posts', 5001).error, 'uncertain');
  const s5 = setup({ posts: [post()], linked: false });
  await cron(s5.deps, 'due');
  assertEquals(s5.db.row('mkt_posts', 5001).error, 'not_linked');
  const s6 = setup({ posts: [post({ platform: 'انستجرام' })], linked: 'no_ig' });
  await cron(s6.deps, 'due');
  assertEquals(s6.db.row('mkt_posts', 5001).error, 'no_instagram');
  // a missing image in the bucket: no signed link → «images», nothing sent
  const s7 = setup({ posts: [post({ images: [CID + '/gone.jpg'] })] });
  await cron(s7.deps, 'due');
  assertEquals(s7.db.row('mkt_posts', 5001).error, 'images'); assertEquals(s7.graph.calls.length, 0);
});

Deno.test('publish_now: marketing.publish and the switch; a waiting or failed row published now (its day and hour now); busy / status / missing', async () => {
  const routes = { 'POST 111/photos': { body: { post_id: '111_9100' } }, 'GET 111_9100': { body: { permalink_url: 'https://www.facebook.com/111/posts/9100' } } };
  const { deps, db } = setup({ posts: [post({ day: '2026-11-20', time: '21:00', status: 'فشل', error: 'rate' }), post({ id: 5002, piece: 'P2', status: 'اتنشر' })], routes });
  assertEquals((await call(deps, { action: 'publish_now', id: 5001 }, 'jwt-view')).res.status, 401);
  const r = await call(deps, { action: 'publish_now', id: 5001 });
  assertEquals(r.res.status, 200); assertEquals(r.body, { result: 'ok', status: 'اتنشر', url: 'https://www.facebook.com/111/posts/9100' });
  const row = db.row('mkt_posts', 5001);
  assertEquals([row.status, row.error, row.day, row.time.length], ['اتنشر', null, '2026-10-25', 5]);
  assertEquals((await call(deps, { action: 'publish_now', id: 5002 })).body.error, 'status');
  assertEquals((await call(deps, { action: 'publish_now', id: 9999 })).res.status, 404);
  assert(db.rows('activity_log').some((l: any) => l.action === 'mkt.post.publish' && l.new_value === 'فيسبوك · بوست · ok' && l.actor === U.pub));
  // a row being published right now
  const s2 = setup({ posts: [post({ claimed_at: NOW })], routes });
  assertEquals((await call(s2.deps, { action: 'publish_now', id: 5001 })).body, { error: 'busy' });
  // the switch off
  const s3 = setup({ posts: [post()], routes, auto: false });
  assertEquals((await call(s3.deps, { action: 'publish_now', id: 5001 })).res.status, 409);
  // Meta refuses → 502 with the code, the row «فشل»
  const s4 = setup({ posts: [post()], routes: { 'POST 111/photos': { status: 400, body: { error: { code: 200, message: 'perm' } } } } });
  const r4 = await call(s4.deps, { action: 'publish_now', id: 5001 });
  assertEquals([r4.res.status, r4.body.error, s4.db.row('mkt_posts', 5001).status], [502, 'permission', 'فشل']);
});

Deno.test('delete: a live post removed on Meta then «اتحذف» (was_live); gone already counts; a refusal keeps it live', async () => {
  const live = (extra = {}) => post({ status: 'اتنشر', external_id: '111_9001', ...extra });
  const s1 = setup({ posts: [live()], routes: { 'DELETE 111_9001': { body: { success: true } } } });
  const r1 = await call(s1.deps, { action: 'delete', id: 5001 });
  assertEquals(r1.body, { result: 'ok', status: 'اتحذف' });
  const row = s1.db.row('mkt_posts', 5001);
  assertEquals([row.status, row.was_live, row.deleted_by], ['اتحذف', true, U.pub]);
  const s2 = setup({ posts: [live()], routes: { 'DELETE 111_9001': { status: 400, body: { error: { code: 100, error_subcode: 33, message: 'gone' } } } } });
  assertEquals((await call(s2.deps, { action: 'delete', id: 5001 })).body.status, 'اتحذف');
  const s3 = setup({ posts: [live()], routes: { 'DELETE 111_9001': { status: 400, body: { error: { code: 10, message: 'no' } } } } });
  const r3 = await call(s3.deps, { action: 'delete', id: 5001 });
  assertEquals([r3.res.status, r3.body.error, s3.db.row('mkt_posts', 5001).status], [502, 'permission', 'اتنشر']);
  const s4 = setup({ posts: [post()] });
  assertEquals((await call(s4.deps, { action: 'delete', id: 5001 })).body.error, 'status'); // not published
  assertEquals((await call(s4.deps, { action: 'delete', id: 5001 }, 'jwt-view')).res.status, 401);
});

Deno.test('stats: the platform\'s own posts (old enough, not known), the numbers in one call, a post gone from the platform', async () => {
  const known = post({ id: 5001, status: 'اتنشر', external_id: '111_9001', published_at: '2026-10-20T10:00:00.000Z' });
  const ig = post({ id: 5002, piece: 'P2', platform: 'انستجرام', status: 'اتنشر', external_id: '1801', published_at: '2026-10-21T10:00:00.000Z' });
  const gone = post({ id: 5003, piece: 'P3', status: 'اتنشر', external_id: '111_9002', published_at: '2026-10-22T10:00:00.000Z' });
  const { deps, db } = setup({ posts: [known, ig, gone], routes: {
    'GET 111/published_posts': { body: { data: [
      { id: '111_9001', message: 'من السيستم', created_time: '2026-10-20T10:00:00+0000' },
      { id: '111_9500', message: 'بوست من الصفحة\nسطر تاني', created_time: '2026-10-23T08:00:00+0000', permalink_url: 'https://www.facebook.com/111/posts/9500', full_picture: 'https://scontent.test/p.jpg', attachments: { data: [{ media_type: 'album' }] } },
      { id: '111_9600', message: 'لسه طازة', created_time: '2026-10-25T11:55:00+0000' },
    ] } },
    'GET 777/media': { body: { data: [{ id: '1890', caption: 'ريل', media_type: 'VIDEO', media_product_type: 'REELS', thumbnail_url: 'https://cdn.test/t.jpg', permalink: 'https://www.instagram.com/reel/x/', timestamp: '2026-10-22T09:00:00+0000' },
      { id: '1700', caption: 'قديم', media_type: 'IMAGE', media_url: 'https://cdn.test/old.jpg', timestamp: '2026-08-01T09:00:00+0000' }] } }, // older than 30 days: not taken
    'GET 111_9001': { body: { reactions: { summary: { total_count: 40 } }, comments: { summary: { total_count: 5 } }, shares: { count: 3 } } },
    'GET 111_9001/insights': { body: { data: [{ name: 'post_media_view', values: [{ value: 1200 }] }, { name: 'post_total_media_view_unique', values: [{ value: 900 }] }] } },
    'GET 1801': { body: { like_count: 10, comments_count: 2 } },
    'GET 1801/insights': { body: { data: [{ name: 'views', values: [{ value: 700 }] }, { name: 'saved', values: [{ value: 4 }] }, { name: 'total_interactions', values: [{ value: 19 }] }] } },
    'GET 111_9002': { status: 400, body: { error: { code: 100, error_subcode: 33, message: 'gone' } } },
  } });
  const r = await cron(deps, 'stats');
  assertEquals([r.body.result, r.body.added, r.body.numbers, r.body.gone], ['ok', 2, 2, 1]);
  const platform = db.rows('mkt_posts').filter((x: any) => x.src === 'platform');
  assertEquals(platform.map((x: any) => [x.platform, x.external_id, x.kind, x.name, x.status]), [['فيسبوك', '111_9500', 'كاروسيل', 'بوست من الصفحة', 'اتنشر'], ['انستجرام', '1890', 'ريل', 'ريل', 'اتنشر']]);
  assertEquals([platform[0].day, platform[0].time, platform[0].thumb, platform[0].campaign_id], ['2026-10-23', '11:00', 'https://scontent.test/p.jpg', null]);
  const k = db.row('mkt_posts', 5001);
  assertEquals([k.views, k.reach, k.likes, k.comments, k.shares, k.saves, k.eng], [1200, 900, 40, 5, 3, null, 48]);
  const i = db.row('mkt_posts', 5002);
  assertEquals([i.views, i.likes, i.comments, i.saves, i.eng], [700, 10, 2, 4, 19]);
  assertEquals([db.row('mkt_posts', 5003).status, db.row('mkt_posts', 5003).was_live], ['اتحذف', true]);
  // a second run brings nothing back twice
  const r2 = await cron(deps, 'stats');
  assertEquals(r2.body.added, 0);
});

Deno.test('status: the link, the scopes through debug_token, the switch — publishing and numbers per platform, what is missing', async () => {
  const { deps, graph } = setup({ routes: { 'GET debug_token': { body: { data: { is_valid: true, scopes: ['pages_show_list', 'pages_manage_posts', 'read_insights', 'instagram_basic'] } } } } });
  const r = await call(deps, { action: 'status' }, 'jwt-view');
  assertEquals(r.body.autopublish, true);
  assertEquals(r.body.facebook, { linked: true, name: 'Ibtekr Club', publish: true, insights: true });
  assertEquals(r.body.instagram, { linked: true, name: '@ibtekr.club', publish: false, insights: false });
  assertEquals(r.body.missing, ['instagram_content_publish', 'instagram_manage_insights']);
  assertEquals(graph.calls[0].auth, 'Bearer 1234567890|app-secret-0123456789abcdef');
  assertFalse(JSON.stringify(r.body).includes(PAGE.token));
  assertEquals((await call(deps, { action: 'status' }, 'jwt-none')).res.status, 401);
  const s2 = setup({ linked: false });
  const r2 = await call(s2.deps, { action: 'status' }, 'jwt-view');
  assertEquals([r2.body.facebook.linked, r2.body.instagram.linked, r2.body.facebook.publish], [false, false, false]);
});

Deno.test('autopublish: the admin only; the settings row written (merged) and logged', async () => {
  const { deps, db } = setup({ auto: null });
  assertEquals((await call(deps, { action: 'autopublish', on: true }, 'jwt-pub')).res.status, 401);
  assertEquals((await call(deps, { action: 'autopublish', on: 'yes' }, 'jwt-admin')).res.status, 400);
  assertEquals((await call(deps, { action: 'autopublish', on: true }, 'jwt-admin')).body, { result: 'ok', autopublish: true });
  assertEquals(db.row('settings', 'marketing', 'section').data, { autopublish: true });
  assert(db.rows('activity_log').some((l: any) => l.action === 'mkt.autopublish' && l.new_value === 'on'));
  await call(deps, { action: 'autopublish', on: false }, 'jwt-admin');
  assertEquals(db.row('settings', 'marketing', 'section').data.autopublish, false);
});

Deno.test('ش39 trends_ig: marketing.create; each tag through Instagram\'s hashtag search (the token in the header), its most liked posts stored once with their CDN picture; a post met again skipped; no tags / no Instagram / Meta\'s refusal say so and write nothing', async () => {
  const media = (code: string, likes: number, type = 'IMAGE') => ({ id: '1789' + likes, media_type: type, media_url: 'https://scontent-cai1-1.cdninstagram.com/v/' + code + '.jpg', permalink: 'https://www.instagram.com/' + (type === 'VIDEO' ? 'reel' : 'p') + '/' + code + '/', caption: 'بوست ' + code + '\n#macrame', like_count: likes, comments_count: 3, timestamp: '2026-11-15T10:00:00+0000' });
  const routes: Record<string, Route> = {
    'GET ig_hashtag_search': (c) => ({ body: { data: [{ id: c.query.q === 'macrame' ? '17841562' : '17841999' }] } }),
    'GET 17841562/top_media': { body: { data: [media('AAAAA1', 50), media('BBBBB2', 900, 'VIDEO'), { id: 'x', permalink: 'https://evil.example/p/1/' }] } },
    'GET 17841999/top_media': { body: { data: [media('AAAAA1', 50)] } },
  };
  const old = [{ id: 7, batch: '00000000-0000-4000-8000-0000000000b1', title: 'قديم', source: 'Instagram', url: 'https://www.instagram.com/p/BBBBB2/', kind: 'video', platform: 'instagram', external_id: 'BBBBB2', found_at: NOW }];
  const { deps, db, graph } = setup({ routes, trends: { tags: ['macrame', 'decor'] }, trendRows: old });
  assertEquals((await call(deps, { action: 'trends_ig' }, 'jwt-view')).res.status, 401, 'marketing.view is not create');
  const r = await call(deps, { action: 'trends_ig' }, 'jwt-pub');
  assertEquals([r.res.status, r.body.result, r.body.count, r.body.found], [200, 'ok', 1, 2]);
  assertEquals(graph.calls.map((c) => c.path), ['ig_hashtag_search', '17841562/top_media', 'ig_hashtag_search', '17841999/top_media']);
  assertEquals([graph.calls[0].query.user_id, graph.calls[0].query.q, graph.calls[0].auth], ['777', 'macrame', 'Bearer ' + PAGE.token]);
  assert(!graph.calls.some((c) => Object.values(c.query).includes(PAGE.token)), 'the token never in a link');
  const rows = db.rows('mkt_trends');
  assertEquals(rows.length, 2);
  const a = rows.find((x: any) => x.external_id === 'AAAAA1');
  assertEquals([a.platform, a.kind, a.tag, a.likes, a.title, a.thumb_src], ['instagram', 'image', 'macrame', 50, 'بوست AAAAA1', 'https://scontent-cai1-1.cdninstagram.com/v/AAAAA1.jpg']);
  assert(db.rows('activity_log').some((l: any) => l.action === 'mkt.trends.ig' && l.new_value.count === 1));
  // no tags, no Instagram account, Meta's refusal (the feature not granted)
  assertEquals((await call(setup({ trends: { tags: [] } }).deps, { action: 'trends_ig' }, 'jwt-pub')).body, { result: 'no_tags', count: 0 });
  assertEquals((await call(setup({ linked: 'no_ig', trends: { tags: ['macrame'] } }).deps, { action: 'trends_ig' }, 'jwt-pub')).body, { result: 'not_linked', count: 0 });
  const refused = setup({ trends: { tags: ['macrame'] }, routes: { 'GET ig_hashtag_search': { status: 400, body: { error: { code: 10, message: 'Application does not have permission' } } } } });
  const no = await call(refused.deps, { action: 'trends_ig' }, 'jwt-pub');
  assertEquals([no.body.result, no.body.code, refused.db.rows('mkt_trends').length], ['unavailable', 'permission', 0]);
});

// ---- the free trend sources (docs/superpowers/plans/2026-11-28-trends-free.md — Safwat 28 Nov)
const YT_KEY = 'AIzaSy' + 'A'.repeat(33); const SERP_KEY = 'f'.repeat(64);
const FREE_ENV = { ...META_ENV, YOUTUBE_API_KEY: YT_KEY, SERPAPI_API_KEY: SERP_KEY };
const AI_SOURCES = { agents: { designer: { sources: [{ name: 'منافس محلي', url: 'https://www.instagram.com/rival.eg/', note: '' }, { name: 'موقع', url: 'https://example.com/', note: '' }] }, buyer: { sources: [] } } };
const vid = (id: string, views: number, at = '2026-10-24T08:00:00Z', dur = 'PT45S') => ({ id, snippet: { title: 'فيديو ' + id, channelTitle: 'قناة ' + id, publishedAt: at, description: 'وصف ' + id + '\nسطر تاني', thumbnails: { high: { url: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' } } },
  statistics: { viewCount: String(views), likeCount: '10', commentCount: '2' }, contentDetails: { duration: dur } });
const FREE_ROUTES: Record<string, Route> = {
  'GET /youtube/v3/search': (c) => ({ body: { items: c.query.q === 'مكرمية' ? [{ id: { videoId: 'AAAAAAAAAA1' } }, { id: { videoId: 'BBBBBBBBBB2' } }] : [{ id: { videoId: 'BBBBBBBBBB2' } }, { id: { videoId: 'CCCCCCCCCC3' } }] } }),
  'GET /youtube/v3/videos': { body: { items: [vid('AAAAAAAAAA1', 900), vid('BBBBBBBBBB2', 5000, '2026-10-23T08:00:00Z', 'PT4M2S'), vid('CCCCCCCCCC3', 70, '2026-10-01T08:00:00Z')] } },
  'GET /search.json': (c) => ({ body: c.query.q === 'مكرمية' ? { related_queries: { rising: [{ query: 'مكرمية حائط', value: '+250%', link: 'https://trends.google.com/trends/explore?q=x&geo=EG' }, { query: 'macrame plant hanger', value: 'Breakout' }] } } : { error: "Google Trends hasn't returned any results for this query." } }),
  'GET 777': (c) => ({ body: { business_discovery: { username: 'rival.eg', media: { data: [
    { id: '1', media_type: 'IMAGE', media_url: 'https://scontent-cai1-1.cdninstagram.com/v/r1.jpg', permalink: 'https://www.instagram.com/p/RIVAL01/', caption: 'كوليكشن جديد\n#macrame', like_count: 320, comments_count: 4, timestamp: '2026-10-24T10:00:00+0000' },
    { id: '2', media_type: 'IMAGE', media_url: 'https://scontent-cai1-1.cdninstagram.com/v/r2.jpg', permalink: 'https://www.instagram.com/p/RIVAL02/', caption: 'قديم', like_count: 999, comments_count: 1, timestamp: '2026-09-01T10:00:00+0000' }] } }, fields: c.query.fields } }),
};

Deno.test('trends_free: marketing.view; YouTube by its key in a header (Arabic = Egypt), Google Trends by SerpApi, the competitors\' Instagram posts by Business Discovery — the new rows one batch, each source\'s state, no key in any row or log', async () => {
  const { deps, db, graph } = setup({ routes: FREE_ROUTES, env: FREE_ENV, trends: { tags: ['مكرمية'] }, ai: AI_SOURCES });
  assertEquals((await call(deps, { action: 'trends_free' }, 'jwt-none')).res.status, 401, 'marketing.view = N');
  assertEquals((await call(deps, { action: 'trends_free', days: 99 }, 'jwt-view')).res.status, 400);
  const r = await call(deps, { action: 'trends_free' }, 'jwt-view');
  assertEquals([r.res.status, r.body.result, r.body.days], [200, 'ok', 3]);
  assertEquals(r.body.words, ['مكرمية', 'macrame']);
  assertEquals(r.body.states, { youtube: 'ok', google: 'ok', instagram: 'ok' });
  const yt = graph.calls.filter((c) => c.host === 'www.googleapis.com');
  assertEquals(yt.map((c) => c.path), ['/youtube/v3/search', '/youtube/v3/search', '/youtube/v3/videos']);
  assertEquals([yt[0].query.q, yt[0].query.regionCode, yt[0].query.relevanceLanguage, yt[0].query.order, yt[0].key], ['مكرمية', 'EG', 'ar', 'viewCount', YT_KEY]);
  assertEquals([yt[1].query.q, yt[1].query.regionCode], ['macrame', undefined], 'an English word: the world');
  assert(!yt.some((c) => Object.values(c.query).includes(YT_KEY)), 'the YouTube key never in a link');
  const gt = graph.calls.filter((c) => c.host === 'serpapi.com');
  assertEquals(gt.map((c) => [c.query.engine, c.query.q, c.query.geo, c.query.date, c.query.data_type]), [['google_trends', 'مكرمية', 'EG', 'now 7-d', 'RELATED_QUERIES'], ['google_trends', 'macrame', 'EG', 'now 7-d', 'RELATED_QUERIES']]);
  const bd = graph.calls.find((c) => c.path === '777')!;
  assert(bd.query.fields.startsWith('business_discovery.username(rival.eg)'), 'the competitor from the sources');
  assertEquals(bd.auth, 'Bearer ' + PAGE.token);
  const rows = db.rows('mkt_trends');
  assertEquals(rows.map((x: any) => x.platform + ':' + x.external_id).sort(), ['google:' + rows.find((x: any) => x.title === 'macrame plant hanger').external_id, 'google:' + rows.find((x: any) => x.title === 'مكرمية حائط').external_id, 'instagram:RIVAL01', 'youtube:AAAAAAAAAA1', 'youtube:BBBBBBBBBB2'].sort(),
    'the video older than the window and the competitor\'s old post are left out');
  assertEquals(new Set(rows.map((x: any) => x.batch)).size, 1, 'one batch');
  const a1 = rows.find((x: any) => x.external_id === 'AAAAAAAAAA1'); const b2 = rows.find((x: any) => x.external_id === 'BBBBBBBBBB2');
  assertEquals([a1.url, a1.kind, a1.author, a1.views, a1.tag, a1.thumb_src], ['https://www.youtube.com/shorts/AAAAAAAAAA1', 'video', 'قناة AAAAAAAAAA1', 900, 'مكرمية', 'https://i.ytimg.com/vi/AAAAAAAAAA1/hqdefault.jpg']);
  assertEquals(b2.url, 'https://www.youtube.com/watch?v=BBBBBBBBBB2', 'a video over a minute is not a Short');
  const g1 = rows.find((x: any) => x.title === 'مكرمية حائط');
  assertEquals([g1.kind, g1.source, g1.url, g1.thumb_tries], ['search', 'Google Trends', 'https://trends.google.com/trends/explore?q=x&geo=EG', 2]);
  assert(/^gt-2026-10-2[45]-[0-9a-f]{8}$/.test(g1.external_id));
  const ig = rows.find((x: any) => x.external_id === 'RIVAL01');
  assertEquals([ig.author, ig.likes], ['@rival.eg', 320]); assert(ig.summary.startsWith('منافس: منافس محلي'));
  // the most seen first — a like counts as 20 views (a post's likes are ≈ 2–5% of who saw it): 320 likes before 5,000 views
  assertEquals(r.body.rows.map((x: any) => x.external_id).slice(0, 3), ['RIVAL01', 'BBBBBBBBBB2', 'AAAAAAAAAA1']); assertEquals(r.body.count, 5);
  assert(r.body.text.startsWith('لقيت 5 تريند آخر 3 أيام'));
  const blob = JSON.stringify(db.rows('mkt_trends')) + JSON.stringify(db.rows('activity_log')) + JSON.stringify(db.rows('sync_state'));
  assertFalse(blob.includes(YT_KEY) || blob.includes(SERP_KEY), 'no key in a row or a log');
  assert(db.rows('activity_log').some((l: any) => l.action === 'mkt.trends.free' && l.new_value.count === 5 && l.new_value.youtube === 'ok'));
  // asked again now: answered from what is stored — no second search, Google Trends once a day
  const before = graph.calls.length;
  const again = await call(deps, { action: 'trends_free' }, 'jwt-view');
  assertEquals(graph.calls.length, before, 'no call on a fresh keyword');
  assertEquals([again.body.count, again.body.rows.length >= 4], [0, true]);
});

Deno.test('trends_free: no key = «not_linked» for that source (the others still read); no competitor on Instagram = «none»; a refused key = its code', async () => {
  const s = setup({ routes: FREE_ROUTES, env: META_ENV, trends: { tags: ['مكرمية'] }, ai: { agents: { designer: { sources: [] }, buyer: { sources: [] } } } });
  const r = await call(s.deps, { action: 'trends_free' }, 'jwt-view');
  assertEquals(r.body.states, { youtube: 'not_linked', google: 'not_linked', instagram: 'none' });
  assertEquals([r.body.rows.length, s.graph.calls.length], [0, 0]);
  assert(r.body.text.includes('مش مربوط لسه') && r.body.text.includes('الربط بالمنصات'));
  const bad = setup({ routes: { ...FREE_ROUTES, 'GET /youtube/v3/search': { status: 403, body: { error: { code: 403 } } }, 'GET /search.json': { status: 401, body: { error: 'Invalid API key.' } } }, env: FREE_ENV, trends: { tags: ['مكرمية'] }, ai: AI_SOURCES, linked: 'no_ig' });
  const b = await call(bad.deps, { action: 'trends_free', q: 'المكرمية' }, 'jwt-view');
  assertEquals(b.body.states, { youtube: 'unauthorized', google: 'unauthorized', instagram: 'not_linked' });
  assertEquals(bad.graph.calls.filter((c) => c.host === 'www.googleapis.com').length, 1, 'a refused key: no next keyword');
});

Deno.test('trends_free: the day\'s searches are capped (the free plans) — over the cap the source says «quota» and nothing is asked', async () => {
  const s = setup({ routes: FREE_ROUTES, env: FREE_ENV, trends: { tags: ['مكرمية'] }, ai: { agents: { designer: { sources: [] }, buyer: { sources: [] } } },
    tables: { sync_state: [{ key: 'trends_free', value: { last: {}, use: { day: '2026-10-25', yt: 60, gt: 6 } }, updated_at: NOW }] } });
  const r = await call(s.deps, { action: 'trends_free', q: 'كروشيه' }, 'jwt-view');
  assertEquals([r.body.states.youtube, r.body.states.google], ['quota', 'quota']);
  assertEquals(s.graph.calls.filter((c) => c.host === 'www.googleapis.com' || c.host === 'serpapi.com').length, 0);
  assert(r.body.text.includes('الباقة خلصت النهارده'));
  // a new day starts over
  s.deps.now = () => '2026-10-26T12:00:00.000Z';
  const n = await call(s.deps, { action: 'trends_free', q: 'كروشيه' }, 'jwt-view');
  assertEquals([n.body.states.youtube, n.body.states.google], ['ok', 'ok']);
  assertEquals(s.db.rows('sync_state').find((x: any) => x.key === 'trends_free').value.use, { day: '2026-10-26', yt: 2, gt: 2 });
});

Deno.test('trends_daily: the cron with the sync secret, from 9 Cairo time, once a day; the admin by hand any time', async () => {
  const s = setup({ routes: FREE_ROUTES, env: FREE_ENV, trends: { tags: ['مكرمية'] }, ai: AI_SOURCES });
  assertEquals((await cron(s.deps, 'trends_daily', 'wrong')).res.status, 401);
  assertEquals((await call(s.deps, { action: 'trends_daily' }, 'jwt-pub')).res.status, 401, 'by hand: the admin only');
  // NOW is 2026-10-25 … — the hour decides
  const early = setup({ routes: FREE_ROUTES, env: FREE_ENV, trends: { tags: ['مكرمية'] } }); early.deps.now = () => '2026-10-25T04:00:00.000Z'; // 07:00 Cairo
  assertEquals((await cron(early.deps, 'trends_daily')).body, { result: 'skipped', reason: 'hour' });
  s.deps.now = () => '2026-10-25T08:30:00.000Z'; // 11:30 Cairo
  const r = await cron(s.deps, 'trends_daily');
  assertEquals([r.body.result, r.body.day, r.body.count], ['ok', '2026-10-25', 5]);
  assertEquals(s.db.rows('sync_state').find((x: any) => x.key === 'trends_daily').value.day, '2026-10-25');
  assertEquals((await cron(s.deps, 'trends_daily')).body, { result: 'skipped', reason: 'done' });
  const hand = await call(s.deps, { action: 'trends_daily' }, 'jwt-admin');
  assertEquals(hand.body.result, 'ok', 'the admin runs it again by hand');
});

Deno.test('stats (the meeting of 23 Nov phase 8, 0156): a platform post\'s picture is kept in the bucket while its link is fresh; an older one asks Meta for its picture now; never a dead link', async () => {
  const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const old = { id: 6001, src: 'platform', kind: 'بوست', name: 'قديم', caption: '', platform: 'انستجرام', status: 'اتنشر', how: 'publish', external_id: '1650', day: '2026-08-01', time: '11:00',
    thumb: 'https://scontent-fra5-1.cdninstagram.com/dead.jpg', published_at: '2026-08-01T09:00:00.000Z' };
  const { deps, db } = setup({ posts: [old], storage: {}, routes: {
    'GET 111/published_posts': { body: { data: [{ id: '111_9500', message: 'جديد', created_time: '2026-10-23T08:00:00+0000', full_picture: 'https://scontent-fra3-1.xx.fbcdn.net/v/p.jpg?oe=1' }] } },
    'GET 777/media': { body: { data: [] } },
    'GET 1650': { body: { media_type: 'IMAGE', media_url: 'https://scontent-fra5-1.cdninstagram.com/new.jpg' } },
  } });
  const inner = deps.fetch; const cdn: string[] = [];
  deps.fetch = (async (input: any, init?: any) => {
    const u = String(input instanceof Request ? input.url : input);
    if (/cdninstagram\.com|fbcdn\.net/.test(u)) { cdn.push(u); assertEquals(init?.redirect, 'manual'); return new Response(JPG, { status: 200 }); }
    return inner(input, init);
  }) as typeof fetch;
  const r = await cron(deps, 'stats');
  assertEquals([r.body.result, r.body.added, r.body.pinned], ['ok', 1, 2]);
  assertEquals(db.rows('mkt_posts').find((x: any) => x.external_id === '111_9500').thumb_path, 'platform/fb/111_9500.jpg');
  assertEquals([db.row('mkt_posts', 6001).thumb_path, db.row('mkt_posts', 6001).thumb], ['platform/ig/1650.jpg', 'https://scontent-fra5-1.cdninstagram.com/new.jpg']);
  assertFalse(cdn.includes('https://scontent-fra5-1.cdninstagram.com/dead.jpg'));
  // kept once: the next run fetches no picture again
  cdn.length = 0; await cron(deps, 'stats'); assertEquals(cdn, []);
});

// ---------------------------------------------------------------- the competitors' ads (2026-12-01-rival-ads.md)

const AD = (id: string, o: Record<string, unknown> = {}) => ({ ad_archive_id: id, details_link: 'https://evil.example/x', is_active: true, start_date: '2026-10-24', publisher_platforms: ['facebook', 'instagram'],
  page_id: '104212345678901', page_name: 'Homzmart', display_format: 'image', title: 'كنبة مودرن', body: 'خصم 20% على الكنب', link: 'https://homzmart.com/sofa', call_to_action: 'Shop now',
  images: [{ resized_image: 'https://scontent.xx.fbcdn.net/v/a_600.jpg?oe=1' }], ...o });
const RIVALS = [{ id: 1, name: 'Homzmart', page_id: '104212345678901', keyword: null, archived_at: null, created_at: '2026-10-01T00:00:00Z' },
  { id: 2, name: 'Decobate', page_id: null, keyword: null, archived_at: null, created_at: '2026-10-02T00:00:00Z' },
  { id: 3, name: 'Old One', page_id: null, keyword: null, archived_at: '2026-10-10T00:00:00Z', created_at: '2026-10-03T00:00:00Z' }];
const ADS_ROUTES: Record<string, Route> = { 'GET /search.json': (c) => (c.query.engine !== 'meta_ad_library' ? { status: 400, body: { error: 'wrong engine' } }
  : c.query.page_id === '104212345678901' ? { body: { search_information: { total_results: 17 }, ads: [AD('1702938977100376'), AD('1702938977100377', { start_date: '2026-09-01', title: 'قديم' }), AD('1702938977100378', { start_date: '2026-10-25', display_format: 'video', images: [], videos: [{ video_preview_image: 'https://scontent.xx.fbcdn.net/v/p.jpg' }] })] } }
  : c.query.q === 'Decobate' ? { body: { ads: [AD('500500500', { page_name: 'Decobate - ديكوبيت', page_id: '555666777', start_date: '2026-10-23' }), AD('600600600', { page_name: 'Some Reseller', page_id: '111222333' })] } }
  : { body: { error: "Meta Ad Library hasn't returned any results for this query." } }) };

Deno.test('rival_ads: marketing.view and the media buyer\'s access; a search a competitor (the page\'s number, else his name kept to his page), the ads kept by their number, the window\'s ads back with each competitor\'s count; no key in a row or a log', async () => {
  const { deps, db, graph } = setup({ routes: ADS_ROUTES, env: FREE_ENV, tables: { mkt_competitors: RIVALS, mkt_rival_ads: [], sync_state: [] } });
  assertEquals((await call(deps, { action: 'rival_ads' }, 'jwt-none')).res.status, 401, 'marketing.view = N');
  assertEquals((await call(deps, { action: 'rival_ads' }, 'jwt-noagent')).res.status, 401, 'the page alone is not the assistant (0185)');
  assertEquals((await call(deps, { action: 'rival_ads', days: 99 }, 'jwt-view')).res.status, 400);
  assertEquals(graph.calls.length, 0, 'nothing asked before the request is right');
  const r = await call(deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const asked = graph.calls.filter((c) => c.host === 'serpapi.com');
  assertEquals(asked.map((c) => [c.query.engine, c.query.country, c.query.active_status, c.query.sort_by, c.query.page_id ?? null, c.query.q ?? null]),
    [['meta_ad_library', 'EG', 'active', 'most_recent', null, 'Decobate'], ['meta_ad_library', 'EG', 'active', 'most_recent', '104212345678901', null]], 'the listed competitors only — the archived one is not asked');
  assertEquals(asked.every((c) => c.query.api_key === SERP_KEY), true);
  assertEquals([r.body.result, r.body.state, r.body.days], ['ok', 'ok', 3]);
  // the window (3 days back from 25 Oct): two of Homzmart's three, Decobate's own one — the reseller's ad is no one's
  assertEquals(r.body.rows.map((x: any) => x.ad_id).sort(), ['1702938977100376', '1702938977100378', '500500500']);
  assertEquals(r.body.groups.map((g: any) => [g.name, g.fresh, g.total, g.state, g.hint ?? null]).sort(), [['Decobate', 1, null, 'ok', null], ['Homzmart', 2, 17, 'ok', null]]);
  const row = r.body.rows.find((x: any) => x.ad_id === '1702938977100378');
  assertEquals([row.video, row.thumb, row.url, row.page_name], [true, 'https://scontent.xx.fbcdn.net/v/p.jpg', 'https://www.facebook.com/ads/library/?id=1702938977100378', 'Homzmart']);
  assert(/لقيت 3 إعلان جديد للمنافسين آخر 3 أيام/.test(r.body.text), r.body.text); assert(/• Homzmart: 2 جديد · 17 شغّال دلوقتي/.test(r.body.text));
  // kept: every ad read (the old one too), by its number; the page's number learned for the one asked by name; the day's count
  assertEquals(db.rows('mkt_rival_ads').map((x: any) => [x.ad_id, x.competitor_id, x.seen_at]).sort(), [['1702938977100376', 1, NOW], ['1702938977100377', 1, NOW], ['1702938977100378', 1, NOW], ['500500500', 2, NOW]]);
  const st = db.row('sync_state', 'rival_ads', 'key').value;
  assertEquals([st.pages, st.totals, st.use ?? null, Object.keys(st.last).sort(), db.row('sync_state', 'rival_ads_use', 'key').value], [{ '2': '555666777' }, { '1': 17 }, null, ['1', '2'], { day: '2026-10-25', n: 2 }], 'the day\'s count is its own row (0192), never written back with the rest');
  const log = db.rows('activity_log').filter((x: any) => x.action === 'mkt.rivals.ads').at(-1);
  assertEquals(log.new_value, { days: 3, rivals: 2, searched: 2, found: 3, state: 'ok' });
  assertFalse(JSON.stringify([db.rows('mkt_rival_ads'), db.rows('sync_state'), db.rows('activity_log'), r.body]).includes(SERP_KEY), 'the key is in no row, no log and no answer');
  // asked again: answered from the table (no search), a wider window brings the old ad; one competitor by the member's words
  const again = await call(deps, { action: 'rival_ads', days: 30, q: 'homzmart' }, 'jwt-view');
  assertEquals(graph.calls.filter((c) => c.host === 'serpapi.com').length, 2, 'read lately = no second search');
  assertEquals([again.body.groups.map((g: any) => [g.name, g.state, g.fresh]), again.body.rows.length], [[['Homzmart', 'cached', 2]], 2]);
  assertEquals((await call(deps, { action: 'rival_ads', days: 30, id: 1 }, 'jwt-view')).body.rows.length, 2, '2026-09-01 is outside 30 days of 25 Oct');
  assertEquals((await call(deps, { action: 'rival_ads', q: 'ikea' }, 'jwt-view')).body.state, 'no_match');
  // 13 hours on: the stored read is old — asked again by the learned page number, the same ads updated in place (no second row)
  deps.now = () => '2026-10-26T01:30:00.000Z';
  const later = await call(deps, { action: 'rival_ads', id: 2 }, 'jwt-view');
  assertEquals(graph.calls.filter((c) => c.host === 'serpapi.com').at(-1)!.query.page_id, '555666777');
  assertEquals([later.body.groups[0].state, db.rows('mkt_rival_ads').length], ['ok', 4]);
});

Deno.test('rival_ads: no key = «not_linked»; no competitor = «none»; the day\'s cap = «waiting» for the rest (the one read longest ago goes first); a refused key is said and not counted; nothing found is no failure', async () => {
  const none = setup({ routes: ADS_ROUTES, env: FREE_ENV, tables: { mkt_competitors: [], mkt_rival_ads: [], sync_state: [] } });
  const n = await call(none.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals([n.body.state, n.body.rows, none.graph.calls.length], ['none', [], 0]); assert(/لسه مفيش منافسين/.test(n.body.text));
  const off = setup({ routes: ADS_ROUTES, env: META_ENV, tables: { mkt_competitors: RIVALS, mkt_rival_ads: [], sync_state: [] } });
  const o = await call(off.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals([o.body.state, o.body.groups.map((g: any) => g.state), off.graph.calls.length], ['not_linked', ['not_linked', 'not_linked'], 0]); assert(/SerpApi مش مربوط لسه/.test(o.body.text));
  // the day's cap: five searches already spent, two competitors stale — the one never read is asked, the other waits for tomorrow
  const capped = setup({ routes: ADS_ROUTES, env: FREE_ENV, tables: { mkt_competitors: RIVALS, mkt_rival_ads: [], sync_state: [{ key: 'rival_ads', value: { last: { '1': '2026-10-20T00:00:00Z' } } }, { key: 'rival_ads_use', value: { day: '2026-10-25', n: 5 } }] } });
  const c = await call(capped.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals(c.body.groups.map((g: any) => [g.name, g.state]), [['Decobate', 'ok'], ['Homzmart', 'waiting']]);
  assertEquals([capped.graph.calls.filter((x) => x.host === 'serpapi.com').length, capped.db.row('sync_state', 'rival_ads_use', 'key').value.n], [1, 6]);
  assert(/Homzmart: الباقة خلصت النهارده/.test(c.body.text), c.body.text);
  const full = await call(capped.deps, { action: 'rival_ads', id: 1 }, 'jwt-view');
  assertEquals([full.body.state, capped.graph.calls.filter((x) => x.host === 'serpapi.com').length], ['quota', 1], 'the cap holds whatever the members ask');
  // a new day: the count starts again
  capped.deps.now = () => '2026-10-26T09:00:00.000Z';
  assertEquals((await call(capped.deps, { action: 'rival_ads', id: 1 }, 'jwt-view')).body.groups[0].state, 'ok');
  // a refused key: said for every competitor asked, nothing kept and nothing counted in the day's cap (fixed = asked again at once)
  const bad = setup({ routes: { 'GET /search.json': { status: 401, body: { error: 'Invalid API key.' } } }, env: FREE_ENV, tables: { mkt_competitors: RIVALS, mkt_rival_ads: [], sync_state: [] } });
  const b = await call(bad.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals([b.body.state, b.body.groups.map((g: any) => g.state), bad.graph.calls.length], ['unauthorized', ['unauthorized', 'unauthorized'], 2]); assert(/مفتاح SerpApi مرفوض/.test(b.body.text));
  const bst = bad.db.row('sync_state', 'rival_ads', 'key').value;
  assertEquals([bad.db.row('sync_state', 'rival_ads_use', 'key').value.n, bst.last, bad.db.rows('mkt_rival_ads').length], [0, {}, 0], 'the two claimed searches went back');
  // the library has nothing for him: read, zero — no failure
  const empty = setup({ routes: { 'GET /search.json': { body: { error: "Meta Ad Library hasn't returned any results for this query." } } }, env: FREE_ENV, tables: { mkt_competitors: RIVALS.slice(0, 1), mkt_rival_ads: [], sync_state: [] } });
  const e = await call(empty.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals([e.body.state, e.body.groups.map((g: any) => [g.state, g.total, g.fresh, g.hint ?? null]), e.body.rows], ['ok', [['ok', 0, 0, null]], []]); assert(/مفيش إعلانات جديدة للمنافسين/.test(e.body.text));
  // read by his name and only another advertiser's ads came back: none is kept as his, the word's count is not his, and the answer
  // says his page's number is what makes the read exact
  const lost = setup({ routes: { 'GET /search.json': { body: { search_information: { total_results: 900 }, ads: [AD('700700700', { page_name: 'Some Reseller', page_id: '111222333' })] } } }, env: FREE_ENV,
    tables: { mkt_competitors: RIVALS.slice(1, 2), mkt_rival_ads: [], sync_state: [] } });
  const l = await call(lost.deps, { action: 'rival_ads' }, 'jwt-view');
  assertEquals([l.body.groups.map((g: any) => [g.name, g.state, g.total, g.fresh, g.hint]), lost.db.rows('mkt_rival_ads').length, lost.db.row('sync_state', 'rival_ads', 'key').value.pages], [[['Decobate', 'ok', null, 0, 'page']], 0, {}]);
  assert(/Decobate: مالقيتش إعلانات باسم صفحته/.test(l.body.text), l.body.text);
});

// ---------------------------------------------------------------- price_scan (2026-12-01-price-scan.md — the ops assistant's «أسعار المنافسين»)
const SHOP_ENV = { ...FREE_ENV, WOO_URL: 'https://ibtekr.club' };
const PRODUCTS = [{ id: 501, sku: 'IBT-MAC-0999', name: 'Macrame Wall Hanging', image_url: 'https://ibtekr.club/wp-content/uploads/2026/11/Macrame-IBT-MAC-0999-01.webp', price: 1500, trashed_at: null },
  { id: 502, sku: 'IBT-GLS-1000', name: 'Glass Vase', image_url: 'https://ibtekr.club/wp-content/uploads/2026/11/Vase-01.webp', price: 800, trashed_at: null },
  { id: 503, sku: 'IBT-OLD-1', name: 'No photo', image_url: null, price: 100, trashed_at: null },
  { id: 504, sku: 'IBT-TR-1', name: 'Trashed', image_url: 'https://ibtekr.club/wp-content/uploads/t.webp', price: 100, trashed_at: '2026-10-01T00:00:00Z' },
  { id: 505, sku: 'IBT-OFF-1', name: 'Photo elsewhere', image_url: 'https://cdn.evil.example/wp-content/uploads/x.webp', price: 100, trashed_at: null }];
const TBN = 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQy7mF3nQQiZafFX38ND1jafGT';
const VM = (link: string, value: number | null, cur = 'EGP', o: Record<string, unknown> = {}) => ({ position: 1, title: 'Macrame Hanging', link, source: new URL(link).hostname, ...(value == null ? {} : { price: { value: cur + ' ' + value, extracted_value: value, currency: cur } }), in_stock: true, thumbnail: TBN, ...o });
const LENS_ROUTES = (left: number | null = 212): Record<string, Route> => ({
  'GET /account.json': () => (left == null ? { status: 500, body: null } : { body: { total_searches_left: left, searches_per_month: 250 } }),
  'GET /search.json': (c) => (c.query.engine !== 'google_lens' ? { status: 400, body: { error: 'wrong engine' } }
    : c.query.url === PRODUCTS[0].image_url ? { body: { visual_matches: [VM('https://a.example.com/p1', 1250), VM('https://ibtekr.club/product/macrame', 1500), VM('https://b.example.com/p2', 900), VM('https://etsy.example.com/l/1', 34, '$'), VM('https://c.example.com/p3', null)] } }
    : c.query.image_id === 'xokJFnic22FmYZ6SbJZm' ? { body: { visual_matches: [VM('https://a.example.com/p9', 400)] } }
    : { body: { error: "Google Lens hasn't returned any results for this query." } }),
  'POST /image': (c) => (c.body?.image?.type === 'image/png' ? { body: { message: 'Image uploaded successfully.', image_id: 'xokJFnic22FmYZ6SbJZm' } } : { body: { error: 'Invalid image format. Supported format: jpg, jpeg, png, webp' } }),
});
const PNG1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

Deno.test('price_scan: products.view and the ops assistant\'s access; each product\'s own photo asked of Lens (Egypt), the priced matches kept without ours, the pound\'s lowest / highest / average; no key in a row or a log', async () => {
  const { deps, db, graph } = setup({ routes: LENS_ROUTES(), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  assertEquals((await call(deps, { action: 'price_scan', ids: [501] }, 'jwt-view')).res.status, 401, 'marketing alone is not the products');
  assertEquals((await call(deps, { action: 'price_scan', ids: [501] }, 'jwt-prod')).res.status, 401, 'the page alone is not the assistant (0185)');
  assertEquals((await call(deps, { action: 'price_scan' }, 'jwt-ops')).res.status, 400);
  assertEquals((await call(deps, { action: 'price_scan', ids: [501], image: { data: PNG1 } }, 'jwt-ops')).res.status, 400);
  assertEquals((await call(deps, { action: 'price_scan', image: { data: btoa('<svg xmlns="http://www.w3.org/2000/svg"/>') } }, 'jwt-ops')).body, { error: 'bad_request', field: 'image' });
  assertEquals(graph.calls.length, 0, 'nothing asked before the request is right');
  const r = await call(deps, { action: 'price_scan', ids: [501, 502, 503, 504, 505, 999] }, 'jwt-ops');
  assertEquals(r.res.status, 200, JSON.stringify(r.body));
  const asked = graph.calls.filter((c) => c.host === 'serpapi.com');
  assertEquals(asked.map((c) => [c.method, c.path, c.query.engine ?? null, c.query.type ?? null, c.query.country ?? null, c.query.url ?? null]), [['GET', '/account.json', null, null, null, null],
    ['GET', '/search.json', 'google_lens', 'visual_matches', 'eg', PRODUCTS[0].image_url], ['GET', '/search.json', 'google_lens', 'visual_matches', 'eg', PRODUCTS[1].image_url]], 'the site\'s own photos only — no photo, a trashed one and a photo off the site are not asked');
  assertEquals(asked.every((c) => c.query.api_key === SERP_KEY), true);
  assertEquals(r.body.items.map((x: any) => [x.id, x.state, x.matches.length]), [[501, 'ok', 3], [502, 'ok', 0], [503, 'no_image', 0], [504, 'missing', 0], [505, 'no_image', 0], [999, 'missing', 0]]);
  const it = r.body.items[0];
  assertEquals([it.sku, it.name, it.price, it.img, it.at], ['IBT-MAC-0999', 'Macrame Wall Hanging', 1500, PRODUCTS[0].image_url, NOW]);
  assertEquals(it.matches.map((m: any) => [m.source, m.price, m.currency, m.stock, m.thumb]), [['b.example.com', 900, 'EGP', true, TBN], ['a.example.com', 1250, 'EGP', true, TBN], ['etsy.example.com', 34, 'USD', true, TBN]]);
  assertEquals([it.stats, it.seen], [{ n: 2, min: 900, max: 1250, avg: 1075 }, { all: 5, own: 1, unpriced: 1 }]);
  assertEquals([r.body.state, r.body.left], ['ok', 210]);
  assert(/دوّرت على 2 منتجات بجوجل لينس/.test(r.body.text), r.body.text); assert(/سعرنا 1,500 ج\.م: 2 منافس بالجنيه — أقل 900 · أعلى 1,250 · متوسط 1,075 \(سعرنا أعلى من المتوسط بـ 40%\) · 1 بعملة تانية/.test(r.body.text));
  assert(/Glass Vase \(IBT-GLS-1000\) — سعرنا 800 ج\.م: مالقيتش منافسين بسعر/.test(r.body.text)); assert(/باقي 210 بحث في باقة SerpApi/.test(r.body.text));
  // kept: a row a product read (the one with nothing found too — it is not asked again tomorrow), our price then; the day's count
  assertEquals(db.rows('price_scans').map((x: any) => [x.product_id, x.sku, x.our_price, x.matches.length, x.scanned_at]).sort(), [[501, 'IBT-MAC-0999', 1500, 3, NOW], [502, 'IBT-GLS-1000', 800, 0, NOW]]);
  assertEquals(db.row('sync_state', 'price_scan_use', 'key').value, { day: '2026-10-25', n: 2 });
  const log = db.rows('activity_log').filter((x: any) => x.action === 'product.prices.scan').at(-1);
  assertEquals(log.new_value, { asked: 6, searched: 2, cached: 0, found: 3, state: 'ok' });
  assertFalse(JSON.stringify([db.rows('price_scans'), db.rows('sync_state'), db.rows('activity_log'), r.body]).includes(SERP_KEY), 'the key is in no row, no log and no answer');
  // asked again: answered from the table (no search, the plan not even asked); «دوّر تاني» searches again and replaces the row
  const before = graph.calls.length;
  const again = await call(deps, { action: 'price_scan', ids: [501] }, 'jwt-ops');
  assertEquals([graph.calls.length - before, again.body.items[0].state, again.body.items[0].matches.length, again.body.items[0].stats, again.body.left], [0, 'cached', 3, { n: 2, min: 900, max: 1250, avg: 1075 }, null]);
  const fresh = await call(deps, { action: 'price_scan', ids: [501], fresh: true }, 'jwt-ops');
  assertEquals([fresh.body.items[0].state, db.rows('price_scans').length, db.row('sync_state', 'price_scan_use', 'key').value.n], ['ok', 2, 3]);
  // 8 days on: the stored read is old — asked again
  deps.now = () => '2026-11-02T12:00:00.000Z';
  assertEquals((await call(deps, { action: 'price_scan', ids: [501] }, 'jwt-admin')).body.items[0].state, 'ok', 'the admin too');
});

Deno.test('price_scan: an uploaded photo goes to SerpApi\'s Image API and is never kept; no key = «not_linked»; the day\'s cap and the plan\'s rest hold; a refused key is said', async () => {
  const up = setup({ routes: LENS_ROUTES(), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const u = await call(up.deps, { action: 'price_scan', image: { data: PNG1, name: 'كنبة العميل' } }, 'jwt-ops');
  assertEquals(u.res.status, 200, JSON.stringify(u.body));
  const sent = up.graph.calls.find((c) => c.method === 'POST' && c.path === '/image')!;
  assertEquals([sent.host, sent.body.api_key, sent.body.image.type, sent.body.image.name], ['serpapi.com', SERP_KEY, 'image/png', 'photo.png']);
  assertEquals(up.graph.calls.at(-1)!.query.image_id, 'xokJFnic22FmYZ6SbJZm');
  assertEquals(u.body.items.map((x: any) => [x.id, x.name, x.uploaded, x.state, x.price, x.matches.map((m: any) => m.price)]), [[null, 'كنبة العميل', true, 'ok', null, [400]]]);
  assertEquals([up.db.rows('price_scans').length, up.db.row('sync_state', 'price_scan_use', 'key').value.n], [0, 1], 'a photo has no row, and is a search of the day');
  // no key: said, nothing asked
  const off = setup({ routes: LENS_ROUTES(), env: { ...META_ENV, WOO_URL: 'https://ibtekr.club' }, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const o = await call(off.deps, { action: 'price_scan', ids: [501, 502] }, 'jwt-ops');
  assertEquals([o.body.state, o.body.items.map((x: any) => x.state), off.graph.calls.length], ['not_linked', ['not_linked', 'not_linked'], 0]); assert(/SerpApi مش مربوط لسه/.test(o.body.text));
  // the day's cap: nine searches already spent — one product is asked, the other waits for tomorrow
  const capped = setup({ routes: LENS_ROUTES(), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [{ key: 'price_scan_use', value: { day: '2026-10-25', n: 9 } }] } });
  const c = await call(capped.deps, { action: 'price_scan', ids: [501, 502] }, 'jwt-ops');
  assertEquals([c.body.items.map((x: any) => x.state), capped.db.row('sync_state', 'price_scan_use', 'key').value.n], [['ok', 'waiting'], 10]); assert(/Glass Vase.*حد النهارده خلص/.test(c.body.text), c.body.text);
  assertEquals((await call(capped.deps, { action: 'price_scan', ids: [502] }, 'jwt-ops')).body.state, 'waiting', 'the cap holds whatever the members ask');
  // the plan has one search left this month: one product is asked, the other says the plan is spent
  const low = setup({ routes: LENS_ROUTES(1), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const l = await call(low.deps, { action: 'price_scan', ids: [501, 502] }, 'jwt-ops');
  assertEquals([l.body.items.map((x: any) => x.state), l.body.left, low.graph.calls.filter((x) => x.path === '/search.json').length], [['ok', 'quota'], 0, 1]); assert(/باقة SerpApi خلصت الشهر ده/.test(l.body.text));
  // the plan does not say what is left (its account API down): the day's cap alone holds
  const blind = setup({ routes: LENS_ROUTES(null), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const b = await call(blind.deps, { action: 'price_scan', ids: [501] }, 'jwt-ops');
  assertEquals([b.body.items[0].state, b.body.left], ['ok', null]);
  // a refused key: said for every product, nothing searched and nothing counted
  const bad = setup({ routes: { 'GET /account.json': { status: 401, body: { error: 'Invalid API key.' } } }, env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const x = await call(bad.deps, { action: 'price_scan', ids: [501, 502] }, 'jwt-ops');
  assertEquals([x.body.state, x.body.items.map((i: any) => i.state), bad.graph.calls.length, bad.db.rows('sync_state').length], ['unauthorized', ['unauthorized', 'unauthorized'], 1, 0]); assert(/مفتاح SerpApi مرفوض/.test(x.body.text));
  // a photo SerpApi does not take
  const odd = setup({ routes: { ...LENS_ROUTES(), 'POST /image': { body: { error: 'Invalid image format. Supported format: jpg, jpeg, png, webp' } } }, env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const d = await call(odd.deps, { action: 'price_scan', image: { data: PNG1 } }, 'jwt-ops');
  assertEquals([d.body.state, d.body.items[0].state, odd.db.row('sync_state', 'price_scan_use', 'key').value.n], ['image', 'image', 0]);
});

Deno.test('the day\'s cap of SerpApi searches is claimed, not read and written back (0192): two requests at the same moment cannot both take the last search; a database without the claim = not_ready', async () => {
  // one search left today (9 of 10): two members ask for a product each at the same moment — one is searched, the other waits
  const p = setup({ routes: LENS_ROUTES(), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [{ key: 'price_scan_use', value: { day: '2026-10-25', n: 9 } }] } });
  const [a, b] = await Promise.all([call(p.deps, { action: 'price_scan', ids: [501] }, 'jwt-ops'), call(p.deps, { action: 'price_scan', ids: [502] }, 'jwt-admin')]);
  assertEquals([a.body.items[0].state, b.body.items[0].state].sort(), ['ok', 'waiting']);
  assertEquals([p.graph.calls.filter((c) => c.path === '/search.json').length, p.db.row('sync_state', 'price_scan_use', 'key').value.n], [1, 10]);
  // the same for the competitors' ads: one search left (5 of 6), two requests for a competitor each
  const r = setup({ routes: ADS_ROUTES, env: FREE_ENV, tables: { mkt_competitors: RIVALS, mkt_rival_ads: [], sync_state: [{ key: 'rival_ads_use', value: { day: '2026-10-25', n: 5 } }] } });
  const [x, y] = await Promise.all([call(r.deps, { action: 'rival_ads', id: 1 }, 'jwt-view'), call(r.deps, { action: 'rival_ads', id: 2 }, 'jwt-admin')]);
  assertEquals([x.body.groups[0].state, y.body.groups[0].state].sort(), ['ok', 'waiting']);
  assertEquals([r.graph.calls.filter((c) => c.host === 'serpapi.com').length, r.db.row('sync_state', 'rival_ads_use', 'key').value.n], [1, 6]);
  // a search that failed gives its claim back: the day is not spent on a provider that is down
  const down = setup({ routes: { ...LENS_ROUTES(), 'GET /search.json': { status: 503, body: null } }, env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const d = await call(down.deps, { action: 'price_scan', ids: [501, 502] }, 'jwt-ops');
  assertEquals([d.body.items.map((i: any) => i.state), down.db.row('sync_state', 'price_scan_use', 'key').value.n], [['provider', 'provider'], 0]);
  // the claim itself missing (the migration not applied yet): nothing is searched
  const old = setup({ routes: LENS_ROUTES(), env: SHOP_ENV, tables: { products: PRODUCTS, price_scans: [], sync_state: [] } });
  const inner = old.deps.db.rpc.bind(old.deps.db);
  old.deps.db.rpc = (name: string, args: unknown) => (name.startsWith('serp_use_') ? Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'no function' } }) : inner(name, args));
  const o = await call(old.deps, { action: 'price_scan', ids: [501] }, 'jwt-ops');
  assertEquals([o.res.status, o.body, old.graph.calls.filter((c) => c.path === '/search.json').length], [503, { error: 'not_ready' }, 0]);
});

// phase ط3 (decision 75): a test campaign's post never goes out — «فشل» test, nothing asked of Meta (a row from before the switch, a hand-sent request)
Deno.test('publish_now / due: a post of a test campaign (state.test or test_used) fails «test» with nothing sent to Meta; a real campaign\'s goes', async () => {
  const routes = { 'POST 111/photos': { body: { post_id: '111_9100' } }, 'GET 111_9100': { body: { permalink_url: 'https://www.facebook.com/111/posts/9100' } } };
  for (const camp of [{ id: CID, state: { test: true }, test_used: false }, { id: CID, state: {}, test_used: true }]) {
    const { deps, db, asked } = setup({ posts: [post()], routes, tables: { mkt_campaigns: [camp] } }) as any;
    const r = await call(deps, { action: 'publish_now', id: 5001 });
    assertEquals([db.row('mkt_posts', 5001).status, db.row('mkt_posts', 5001).error], ['فشل', 'test'], JSON.stringify(r.body));
    if (Array.isArray(asked)) assertEquals(asked.filter((x: any) => /photos/.test(String(x.path ?? x.url ?? ''))).length, 0);
  }
  const ok = setup({ posts: [post()], routes, tables: { mkt_campaigns: [{ id: CID, state: {}, test_used: false }] } });
  assertEquals((await call(ok.deps, { action: 'publish_now', id: 5001 })).body.status, 'اتنشر');
});
