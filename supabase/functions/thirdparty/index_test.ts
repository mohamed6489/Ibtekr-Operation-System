// thirdparty: who may pull, and what a pull writes (T2 · Jumia). Jumia and Supabase are fakes — no key, no network. The pure reading of
// Jumia's answers is in tests/functions/tp-jumia.test.mjs, and the matching rules in tests/domain/tp-match.test.mjs.
import { assertEquals } from 'jsr:@std/assert@1';
import { handler, type Deps } from './index.ts';
import { fakeJumia, product } from '../_test/jumia.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

/** the tables the pull touches, and nothing else: a read answers from `seed`, a write is recorded */
function fakeDb(seed: { products?: Row[]; stock?: Row[]; state?: Row | null; secret?: string | null; pulled?: Row[] } = {}) {
  const writes: Row[] = [];
  const calls: string[] = [];
  const rowsOf = (t: string) => (t === 'products' ? seed.products ?? [] : t === 'product_stock' ? seed.stock ?? [] : t === 'tp_products' ? seed.pulled ?? [] : []);
  let stateRow: Row | null = seed.state ?? null; // tp_pull_state: the bookmark persists across presses, as it does in the database
  const q = (table: string) => {
    const filters: Record<string, unknown> = {};
    // deno-lint-ignore no-explicit-any
    const api: any = {
      select: () => api,
      order: () => api,
      not: () => api,
      or: () => api,
      limit: () => api,
      eq: (k: string, v: unknown) => { filters[k] = v; return api; },
      range: (a: number, b: number) => Promise.resolve({ data: rowsOf(table).filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)).slice(a, b + 1), error: null }),
      maybeSingle: () => Promise.resolve({ data: table === 'tp_stores' ? { id: 7, state: 'needs_link' } : table === 'tp_pull_state' ? stateRow : null, error: null }),
      update: (v: Row) => { calls.push('update:' + table); writes.push({ table, op: 'update', row: v }); return api; },
      upsert: (v: Row | Row[], o?: { onConflict?: string }) => {
        calls.push('upsert:' + table + ':' + (o?.onConflict ?? ''));
        for (const row of Array.isArray(v) ? v : [v]) writes.push({ table, op: 'upsert', row });
        if (table === 'tp_pull_state') stateRow = { ...(stateRow ?? {}), ...(Array.isArray(v) ? v[0] : v) };
        return Promise.resolve({ data: null, error: null });
      },
      then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve({ data: rowsOf(table).filter((r) => Object.entries(filters).every(([k, v]) => r[k] === v)), error: null }).then(ok, no),
    };
    return api;
  };
  // the pull's two statements (0353, review T2-v2 H1–H3) are kept for real here: a decided row (confirmed or refused) keeps its link
  // over the pull, and `gone` is judged by the cycle's own start — the fake the v2 tests had said «written» to anything (the D14 lesson)
  const pulled = new Map<string, Row>();
  for (const r of seed.pulled ?? []) if (r.channel_ref) pulled.set(String(r.channel_ref), { ...r });
  const pullWrite = (args?: Row) => {
    const counts: Row = {};
    for (const r of (args?.p_rows ?? []) as Row[]) {
      const ref = String(r.channel_ref ?? ''); if (!ref) continue;
      const cur = pulled.get(ref);
      const decided = !!cur && (cur.confirmed_at != null || cur.link_refused === true);
      const shop = { channel_sku: r.channel_sku ?? null, channel_name: r.channel_name ?? null, channel_image: r.channel_image ?? null,
        price: r.price ?? null, margin_pct: r.margin_pct ?? null, seen_at: args?.p_seen ?? null, gone: false };
      const link = decided ? { product_id: cur.product_id, variation_id: cur.variation_id, method: cur.method, state: cur.state }
        : { product_id: r.product_id ?? null, variation_id: r.variation_id ?? null, method: r.method ?? 'none', state: r.state ?? 'unmatched' };
      const next = { ...(cur ?? {}), ...shop, ...link, store_id: r.store_id ?? 7, channel_ref: ref,
        link_refused: cur?.link_refused === true, confirmed_at: cur?.confirmed_at ?? null };
      pulled.set(ref, next);
      counts[next.state] = (counts[next.state] ?? 0) + 1;
      writes.push({ table: 'tp_products', op: 'upsert', row: next });
    }
    return counts;
  };
  const pullGone = (args?: Row) => {
    let n = 0; const since = args?.p_since ?? null;
    for (const r of pulled.values()) {
      if (!r.channel_ref || r.gone) continue;
      if (r.seen_at == null || (since != null && String(r.seen_at) < String(since))) { r.gone = true; n += 1; }
    }
    return n;
  };
  return {
    writes, calls,
    from: (t: string) => { calls.push('from:' + t); return q(t); },
    rpc: (name: string, args?: Row) => {
      if (name === 'tp_pull_write') return Promise.resolve({ data: pullWrite(args), error: null });
      if (name === 'tp_pull_gone') return Promise.resolve({ data: pullGone(args), error: null });
      return Promise.resolve({
        data: name === 'app_secret_get' ? (seed.secret === undefined ? JSON.stringify({ client_id: 'cid', refresh_token: 'rt' }) : seed.secret)
          : name === 'sync_secret_matches' ? args?.candidate === 's3cret' // 0008's check: the database says whether it is the secret
          : null,
        error: null,
      });
    },
    written: (table: string) => writes.filter((w) => w.table === table && w.op === 'upsert').map((w) => w.row),
    pulled: () => [...pulled.values()],
  };
}

const req = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer member' }) =>
  new Request('http://x/thirdparty', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

function deps(db: Row, opts: { manager?: boolean; jumia?: ReturnType<typeof fakeJumia>; env?: Row } = {}): Deps {
  const j = opts.jumia ?? fakeJumia();
  return {
    env: opts.env ?? {}, db, now: () => '2026-12-29T10:00:00Z', fetch: j.fetch,
    userDb: () => ({ rpc: (name: string) => Promise.resolve({ data: name === 'has_perm' ? (opts.manager ? 'F' : 'N') : null, error: null }) }),
    userId: () => Promise.resolve('u-1'),
  };
}

const CATALOGUE = [
  product({ id: 'ps-1', name: 'كيس مكرمية', parentSku: 'IBT-1', variations: [{ id: 'v-1', sku: 'IBT-1', price: 250 }] }),
  product({ id: 'ps-2', name: 'وسادة كتان', parentSku: 'IBT-2', variations: [{ id: 'v-2', sku: 'OTHER-2' }] }),
  product({ id: 'ps-3', name: 'حاجة ملهاش علاقة', parentSku: 'IBT-3', variations: [{ id: 'v-3', sku: 'X-3' }] }),
];
const OURS = { products: [{ id: 501, sku: 'IBT-1', name: 'كيس مكرمية', image_url: 'https://ours/1.jpg' },
  { id: 502, sku: 'IBT-2', name: 'وسادة كتان', image_url: 'https://ours/2.jpg' },
  { id: 503, sku: 'IBT-9', name: 'سجادة', image_url: null }] };

Deno.test('thirdparty: not a manager → 403, and Jumia is never called', async () => {
  const db = fakeDb();
  const j = fakeJumia({ products: CATALOGUE });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: false, jumia: j }));
  assertEquals(r.status, 403);
  assertEquals(j.calls.length, 0);
  assertEquals(db.calls.length, 0);
});

Deno.test('thirdparty: the sync secret is a caller of its own (the cron) — the one every cron sends, asked of the database — and a wrong one is nobody', async () => {
  const db = fakeDb();
  const j = fakeJumia({ products: CATALOGUE });
  const good = await handler(req({ action: 'products_pull', store: 'jumia' }, { 'x-sync-secret': 's3cret' }), deps(db, { jumia: j }));
  assertEquals(good.status, 200);
  const bad = await handler(req({ action: 'products_pull', store: 'jumia' }, { 'x-sync-secret': 'nope' }), deps(fakeDb(), {}));
  assertEquals(bad.status, 403);
});

Deno.test('thirdparty: GET 405, a bad body 400, an unknown action 400, and a shop that is not jumia says so', async () => {
  const d = deps(fakeDb(), { manager: true });
  assertEquals((await handler(new Request('http://x', { method: 'GET' }), d)).status, 405);
  assertEquals((await handler(new Request('http://x', { method: 'POST', body: 'x' }), d)).status, 400);
  assertEquals((await handler(req({ action: 'drop', store: 'jumia' }), d)).status, 400);
  assertEquals((await handler(req({ action: 'products_pull', store: 'moon' }), d)).status, 400);
  const noon = await handler(req({ action: 'products_pull', store: 'noon' }), d);
  assertEquals(noon.status, 400);
  assertEquals((await noon.json()).error, 'not_supported');
});

Deno.test('thirdparty: no key in the Vault → «needs_link», and nothing is asked of Jumia', async () => {
  const db = fakeDb({ secret: null });
  const j = fakeJumia({ products: CATALOGUE });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 400);
  assertEquals((await r.json()).error, 'needs_link');
  assertEquals(j.calls.length, 0);
});

Deno.test('thirdparty: a pull writes one row per shop row — SKU matched, a name alone for review, nothing = unmatched', async () => {
  const db = fakeDb({ ...OURS, state: null });
  const j = fakeJumia({ products: CATALOGUE });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const body = await r.json();
  assertEquals([body.matched, body.review, body.unmatched], [1, 1, 1]);
  assertEquals(body.stopped, 'done');
  const rows = db.written('tp_products');
  assertEquals(rows.length, 3);
  const byRef = Object.fromEntries(rows.map((x) => [x.channel_ref, x]));
  assertEquals([byRef['v-1'].state, byRef['v-1'].product_id, byRef['v-1'].channel_sku], ['matched', 501, 'IBT-1']);
  assertEquals([byRef['v-2'].state, byRef['v-2'].method], ['review', 'name']);
  assertEquals([byRef['v-3'].state, byRef['v-3'].product_id], ['unmatched', null]);
  assertEquals(byRef['v-1'].channel_image, null); // the fake product carries no image
  assertEquals(byRef['v-1'].store_id, 7);
  // the bookmark says the list ended, and the shop is marked read
  assertEquals(db.written('tp_pull_state')[0].done, true);
  assertEquals(db.writes.some((w) => w.table === 'tp_stores' && w.op === 'update' && w.row.state === 'connected'), true);
  // nothing was written to Jumia: the only POST is the token
  assertEquals(j.writes().length, 0);
});

Deno.test('thirdparty: a variation’s SKU is that variation, never the parent product', async () => {
  const db = fakeDb({ products: [{ id: 601, sku: 'IBT-77', name: 'سجادة', image_url: null, type: 'variable', status: 'publish' },
    { id: 602, sku: 'IBT-77-RED', name: 'سجادة', image_url: null, type: 'variation', status: 'publish', raw: { parent_id: 601 } }], state: null });
  const j = fakeJumia({ products: [product({ id: 'ps-7', name: 'سجادة', parentSku: 'IBT-77', variations: [{ id: 'v-77', sku: 'IBT-77-RED' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const row = db.written('tp_products')[0];
  assertEquals([row.product_id, row.variation_id, row.method, row.state], [601, '602', 'sku', 'matched']);
});

Deno.test('thirdparty: a 429 stops the run where it is, and the next one goes on from the same page', async () => {
  const many = Array.from({ length: 250 }, (_, i) => product({ id: 'ps-' + i, name: 'منتج ' + i, variations: [{ id: 'v-' + i, sku: 'S-' + i }] }));
  // the 2nd call is /shops, so the catalogue's first page is the 3rd: the 4th (the second page) is refused
  const j = fakeJumia({ products: many, fail: { 4: { status: 429, headers: { 'retry-after': '20' } } } });
  const db = fakeDb({ ...OURS, state: null });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 429);
  const body = await r.json();
  assertEquals(body.stopped, 'rate');
  assertEquals(body.retry_after, 20);
  const saved = db.written('tp_pull_state')[0];
  assertEquals([saved.cursor, saved.done], ['100', false]); // the page that was refused is the one the next run asks for
  assertEquals(db.written('tp_products').length, 100);      // the page that did arrive was written, not thrown away
});

Deno.test('thirdparty: the pages of one call are bounded, and a run that stops early keeps its place', async () => {
  const many = Array.from({ length: 500 }, (_, i) => product({ id: 'ps-' + i, name: 'منتج ' + i, variations: [{ id: 'v-' + i, sku: 'S-' + i }] }));
  const db = fakeDb({ ...OURS, state: null });
  const j = fakeJumia({ products: many });
  const r = await handler(req({ action: 'products_pull', store: 'jumia', pages: 2 }), deps(db, { manager: true, jumia: j }));
  const body = await r.json();
  assertEquals([body.pages, body.stopped, body.next], [2, 'more', '200']);
  assertEquals(db.written('tp_pull_state').at(-1).cursor, '200');
});

Deno.test('thirdparty: a shop that is not the one asked for is refused before anything is read', async () => {
  const db = fakeDb({ ...OURS, state: null });
  const j = fakeJumia({ products: CATALOGUE });
  const r = await handler(req({ action: 'products_pull', store: 'jumia', shop: 'shop-other' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 400);
  assertEquals((await r.json()).error, 'no_shop');
  assertEquals(db.written('tp_products').length, 0);
});

// review T2-v1 — the rows a page writes, the bookmark a refused resume keeps, and the products a row may be matched to
Deno.test('thirdparty: a ref twice on a page is written once, and a row with no ref of its own is not kept', async () => {
  const twice = product({ id: 'ps-d', name: 'كيس مكرمية', variations: [{ id: 'v-d', sku: 'IBT-1' }, { id: 'v-d', sku: 'IBT-1' }] });
  const bare = { name: 'من غير رقم', parentSku: 'P-0', shop: { id: 'shop-eg' }, images: [], variations: [] }; // no id, no variation
  const db = fakeDb({ ...OURS, state: null });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: fakeJumia({ products: [twice, bare] }) }));
  assertEquals(r.status, 200);
  const rows = db.written('tp_products');
  assertEquals(rows.map((x) => x.channel_ref), ['v-d']);
  assertEquals((await r.json()).matched, 1);
});

Deno.test('thirdparty: a resumed page the shop refuses starts the bookmark over — a stale token would refuse every press after', async () => {
  // call 1 = the token, 2 = /shops, 3 = the page the bookmark asks for
  const j = fakeJumia({ products: CATALOGUE, fail: { 3: { status: 400, body: { message: 'invalid token' } } } });
  const db = fakeDb({ ...OURS, state: { cursor: '100', page: 1, done: false } });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 502);
  assertEquals((await r.json()).restart, true);
  assertEquals(db.written('tp_pull_state')[0].cursor, null);
  // the first page refused (no bookmark) keeps nothing to start over from: the cursor stays null too, and says it is no restart
  const j2 = fakeJumia({ products: CATALOGUE, fail: { 3: { status: 500, body: null } } });
  const db2 = fakeDb({ ...OURS, state: null });
  const r2 = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db2, { manager: true, jumia: j2 }));
  assertEquals((await r2.json()).restart, false);
});

Deno.test('thirdparty: only the register\'s own products are matched — the English copy, never its Arabic twin, the trash or a variation row', async () => {
  const db = fakeDb({ state: null, products: [
    { id: 700, sku: 'IBT-5', name: 'كيس', lang: 'ar', translation_ids: { en: 701, ar: 700 }, type: 'simple', status: 'publish' }, // the twin, first by id
    { id: 701, sku: 'IBT-5', name: 'Bag', lang: 'en', translation_ids: { en: 701, ar: 700 }, type: 'simple', status: 'publish' },
    { id: 703, sku: 'IBT-6', name: 'قديم', lang: 'en', type: 'simple', status: 'trash' },
    { id: 704, sku: 'IBT-7', name: 'تركيبة', lang: 'en', type: 'variation', status: 'publish' },
  ] });
  const j = fakeJumia({ products: [
    product({ id: 'ps-5', name: 'Bag', variations: [{ id: 'v-5', sku: 'IBT-5' }] }),
    product({ id: 'ps-6', name: 'x6', variations: [{ id: 'v-6', sku: 'IBT-6' }] }),
    product({ id: 'ps-7', name: 'x7', variations: [{ id: 'v-7', sku: 'IBT-7' }] }),
  ] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const by = Object.fromEntries(db.written('tp_products').map((x) => [x.channel_ref, x]));
  assertEquals([by['v-5'].product_id, by['v-5'].state], [701, 'matched']);
  assertEquals([by['v-6'].product_id, by['v-6'].state], [null, 'unmatched']);
  assertEquals([by['v-7'].product_id, by['v-7'].state], [null, 'unmatched']);
});

Deno.test('thirdparty: a row the admin refused is seen, and never linked again', async () => {
  const db = fakeDb({ products: [{ id: 501, sku: 'IBT-1', name: 'كيس', image_url: null, type: 'simple', status: 'publish' }],
    pulled: [{ store_id: 7, channel_ref: 'v-1', link_refused: true }], state: null });
  const j = fakeJumia({ products: [product({ id: 'ps-1', name: 'كيس', variations: [{ id: 'v-1', sku: 'IBT-1' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const row = db.written('tp_products')[0];
  assertEquals([row.channel_ref, row.product_id, row.state], ['v-1', undefined, undefined]); // seen, and nothing else touched
  assertEquals(typeof row.seen_at, 'string');
});

Deno.test('thirdparty: a variation of ours is a candidate for its parent, from our own products rows', async () => {
  const db = fakeDb({ products: [
      { id: 601, sku: 'IBT-77', name: 'سجادة', image_url: null, type: 'variable', status: 'publish', lang: null },
      { id: 602, sku: 'IBT-77-RED', name: 'سجادة', image_url: null, type: 'variation', status: 'publish', lang: null, raw: { parent_id: 601 } },
    ], state: null });
  const j = fakeJumia({ products: [product({ id: 'ps-7', name: 'سجادة', parentSku: 'IBT-77', variations: [{ id: 'v-77', sku: 'IBT-77-RED' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const row = db.written('tp_products')[0];
  assertEquals([row.product_id, row.variation_id, row.method, row.state], [601, '602', 'sku', 'matched']);
});

Deno.test('thirdparty: the run that reached the end marks the rows it did not see — and never deletes one', async () => {
  // a row of an earlier cycle, and one seen in this one: the run that reaches the end marks the first and leaves the second
  const db = fakeDb({ products: [{ id: 501, sku: 'IBT-1', name: 'كيس', image_url: null, type: 'simple', status: 'publish' }], state: null,
    pulled: [{ store_id: 7, channel_ref: 'old-1', product_id: null, variation_id: null, method: 'none', state: 'unmatched',
      seen_at: '2026-12-28T09:00:00Z', gone: false, link_refused: false, confirmed_at: null }] });
  const j = fakeJumia({ products: [product({ id: 'ps-1', name: 'كيس', variations: [{ id: 'v-1', sku: 'IBT-1' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  const body = await r.json();
  assertEquals([r.status, body.stopped, body.gone], [200, 'done', 1]);
  assertEquals(db.pulled().find((x) => x.channel_ref === 'old-1')?.gone, true); // a row not seen in this cycle is `gone`, kept
  assertEquals(db.pulled().find((x) => x.channel_ref === 'v-1')?.gone, false);
  assertEquals(db.writes.some((w) => w.table === 'tp_products' && w.op === 'delete'), false);
});

Deno.test('thirdparty: a pull after «أكّد المطابقة» leaves the row the member decided (review T2-v2 H1)', async () => {
  // the shop lists the same SKU again; the admin had already confirmed this row by hand
  const db = fakeDb({ products: [{ id: 501, sku: 'IBT-1', name: 'كيس', image_url: null, type: 'simple', status: 'publish' }], state: null,
    pulled: [{ store_id: 7, channel_ref: 'v-1', channel_sku: 'IBT-1', product_id: 501, variation_id: null, method: 'manual', state: 'matched',
      seen_at: '2026-12-28T09:00:00Z', gone: false, link_refused: false, confirmed_at: '2026-12-28T09:00:00Z' }] });
  const j = fakeJumia({ products: [product({ id: 'ps-1', name: 'كيس', variations: [{ id: 'v-1', sku: 'IBT-1' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  assertEquals(r.status, 200);
  const row = db.pulled().find((x) => x.channel_ref === 'v-1');
  assertEquals([row?.state, row?.method, row?.product_id], ['matched', 'manual', 501]); // the member's decision, not the rule's
  assertEquals(row?.confirmed_at, '2026-12-28T09:00:00Z');
});

Deno.test('thirdparty: a refused row in the page is written like the rest (review T2-v2 H2)', async () => {
  // «فك» left this row refused; the page also carries a row the rules matched — one statement writes both
  const db = fakeDb({ products: [{ id: 501, sku: 'IBT-1', name: 'كيس', image_url: null, type: 'simple', status: 'publish' }], state: null,
    pulled: [{ store_id: 7, channel_ref: 'v-1', channel_sku: 'IBT-1', product_id: null, variation_id: null, method: 'none', state: 'unmatched',
      seen_at: '2026-12-28T09:00:00Z', gone: false, link_refused: true, confirmed_at: null }] });
  const j = fakeJumia({ products: [product({ id: 'ps-1', name: 'كيس', variations: [{ id: 'v-1', sku: 'IBT-1' }] })] });
  const r = await handler(req({ action: 'products_pull', store: 'jumia' }), deps(db, { manager: true, jumia: j }));
  const body = await r.json();
  assertEquals([r.status, body.unmatched, body.matched], [200, 1, 0]); // counted by what was really saved
  const row = db.pulled().find((x) => x.channel_ref === 'v-1');
  assertEquals([row?.state, row?.method, row?.product_id, row?.link_refused], ['unmatched', 'none', null, true]);
  assertEquals(row?.seen_at, '2026-12-29T10:00:00Z'); // the pull only says it saw it
});

Deno.test('thirdparty: a shop walked in several presses marks nothing gone until its cycle ends (review T2-v2 H3)', async () => {
  const products = [{ id: 501, sku: 'IBT-1', name: 'أ', image_url: null, type: 'simple', status: 'publish' },
    { id: 502, sku: 'IBT-2', name: 'ب', image_url: null, type: 'simple', status: 'publish' },
    { id: 503, sku: 'IBT-3', name: 'ج', image_url: null, type: 'simple', status: 'publish' }];
  const db = fakeDb({ products, state: null });
  const j = fakeJumia({ products: [product({ id: 'ps-1', name: 'أ', variations: [{ id: 'v-1', sku: 'IBT-1' }] }),
    product({ id: 'ps-2', name: 'ب', variations: [{ id: 'v-2', sku: 'IBT-2' }] }),
    product({ id: 'ps-3', name: 'ج', variations: [{ id: 'v-3', sku: 'IBT-3' }] })], size: 1 });
  const d = deps(db, { manager: true, jumia: j });
  const first = await (await handler(req({ action: 'products_pull', store: 'jumia', size: 1, pages: 1 }), d)).json();
  const second = await (await handler(req({ action: 'products_pull', store: 'jumia', size: 1, pages: 1 }), d)).json();
  const third = await (await handler(req({ action: 'products_pull', store: 'jumia', size: 1, pages: 1 }), d)).json();
  assertEquals([first.stopped, second.stopped, third.stopped], ['more', 'more', 'done']);
  assertEquals([first.gone, second.gone, third.gone], [0, 0, 0]); // the first press's row is not «اتشال من المتجر»
  assertEquals(db.pulled().filter((x) => x.gone).length, 0);
  assertEquals(db.written('tp_pull_state').at(-1).cycle_at, null); // the cycle closed with the last press
});
