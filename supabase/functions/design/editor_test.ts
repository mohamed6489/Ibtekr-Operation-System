// deno-lint-ignore-file no-explicit-any
// design, phase 2a (PLAN section 4, INSTRUCTIONS P2): the product's configuration, a design that starts behind Turnstile, saves by
// version, confirms, and uploads its own photos — and the server's own cleaning of the stored document. The fake database of
// ../_test/fakes.ts; no network (Turnstile's own test keys, and a fetch that stands in for Cloudflare).
import { assertEquals, assertFalse, assertMatch } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { netOf } from '../_shared/design-ai.js';
import { TEST_SECRET_ALWAYS, TEST_SECRET_FAILS } from '../_shared/design-turnstile.js';
import { storeSign } from '../_shared/design.js';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const PAGE = 'https://design.ibtekr.club';
const DP = '00000000-0000-4000-8000-0000000dd001';
const AREA = '00000000-0000-4000-8000-0000000aa001';
const EN = 9001, AR = 9002;

// a PNG header (IHDR) as the bytes of a real file start: 40 × 40
const png = (w = 40, h = 40) => {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52], 0);
  new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h);
  b.set([8, 6, 0, 0, 0], 24);
  return b;
};
const svg = () => new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

function setup({ env = {}, storage = {} }: { env?: Record<string, string | undefined>; storage?: Record<string, Uint8Array> } = {}) {
  const rates = new Map<string, number>(), rules: any = {};
  const db: any = fakeDb({
    products: [
      { id: EN, name: 'Magic mug', price: 250, image_url: 'https://shop.test/mug.webp', permalink: 'https://shop.test/product/magic-mug/', translation_ids: { en: EN, ar: AR } },
      { id: AR, name: 'المج السحري', price: 250, image_url: null, permalink: 'https://shop.test/ar/product/magic-mug/', translation_ids: { en: EN, ar: AR } },
    ],
    // 0336: the product's own names on the buttons, whether the hand beside the design is the mug's, and its ink note
    design_products: [{ id: DP, product_id: EN, shape: 'full', active: true, name_buttons: [], mug: false, ink_note: null }],
    design_areas: [
      { id: AREA, design_product_id: DP, side: 'front', name_ar: 'قدّام', name_en: 'Front', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 0, opt: null, opt_value: null, first_template: null, page_key: null, question: null },
      { id: '00000000-0000-4000-8000-0000000aa002', design_product_id: DP, side: 'back', name_ar: 'ضهر', name_en: 'Back', w_mm: 205, h_mm: 90, clip: 'rect', locked: false, extra_price: 0, position: 1, opt: null, opt_value: null, first_template: null, page_key: null, question: null },
    ],
    design_templates: [
      { id: 'mug-party', name_ar: 'بلالين', name_en: 'Balloons', occasions: ['birthday'], bg: '#FFF7EF', artwork: '<rect width="205" height="90" fill="#FFF7EF"/>', elements: [], position: 0, pinned: true, archived: false, used_count: 41 },
      { id: 'mug-arches', name_ar: 'قوسين', name_en: 'Two arches', occasions: ['love'], bg: '#F3D9CF', artwork: '<rect width="205" height="90" fill="#F3D9CF"/>', elements: [], position: 1, archived: false, used_count: 38 },
      { id: 'mug-old', name_ar: 'قديم', name_en: 'Old', occasions: [], bg: null, artwork: null, elements: [], archived: true, used_count: 0 },
    ],
    design_product_templates: [
      { design_product_id: DP, template_id: 'mug-party', active: true },
      { design_product_id: DP, template_id: 'mug-arches', active: true },
      { design_product_id: DP, template_id: 'mug-old', active: true },
    ],
    design_fonts: [
      { slug: 'cairo', name_ar: 'القاهرة', name_en: 'Cairo', family: 'Cairo', weight: 700, position: 0, active: true, is_default: false },
      { slug: 'aref-ruqaa', name_ar: 'عارف رقعة', name_en: 'Aref Ruqaa', family: 'Aref Ruqaa', weight: 700, position: 1, active: true, is_default: true },
      { slug: 'Off', name_ar: 'مقفول', name_en: 'Off', family: 'Off', weight: 400, position: 2, active: false, is_default: false },
    ],
    design_occasions: [{ slug: 'birthday', name_ar: 'عيد ميلاد', name_en: 'Birthday', position: 0, active: true }, { slug: 'love', name_ar: 'حب', name_en: 'Love', position: 1, active: true }],
  }, {
    storage,
    rpc: {
      design_page_rules: () => rules,
      design_seen: ({ p_id, p_hash }: any) => { if (db.row('designs', p_id)?.token_hash === p_hash) db.patch('designs', p_id, { viewed_at: NOW }); return null; },
      design_product_of: ({ p_product }: any) => ([EN, AR].includes(p_product) ? DP : null),
      design_rate_take: ({ p_key, p_action, p_limit }: any) => { const k = p_key + p_action; const n = (rates.get(k) ?? 0) + 1; rates.set(k, n); return n <= p_limit; },
      design_save: ({ p_id, p_hash, p_version, p_doc }: any) => {
        const d = db.row('designs', p_id);
        if (!d || d.token_hash !== p_hash) return { ok: false, reason: 'design' };
        if (d.locked_at) return { ok: false, reason: 'locked' };
        if (Number(d.doc_version) !== p_version) return { ok: false, reason: 'version', version: Number(d.doc_version) };
        db.patch('designs', p_id, { doc: p_doc, doc_version: p_version + 1 });
        return { ok: true, version: p_version + 1 };
      },
      // the number a link carries: once for a cart link, as often as asked for an edit link (0341)
      design_link_take: ({ p_hash, p_kind }: any) => {
        const l = db.row('design_links', p_hash, 'hash');
        if (!l || l.kind !== p_kind || (l.used_at && l.kind !== 'edit') || l.expires_at <= NOW) return null;
        if (l.kind !== 'edit') db.patch('design_links', p_hash, { used_at: NOW }, 'hash');
        return l.design_id;
      },
      design_confirm: ({ p_id, p_hash, p_version, p_notes }: any) => {
        const d = db.row('designs', p_id);
        if (!d || d.token_hash !== p_hash) return { ok: false, reason: 'design' };
        if (d.locked_at) return { ok: false, reason: 'locked' };
        if (Number(d.doc_version) !== p_version) return { ok: false, reason: 'version', version: Number(d.doc_version) };
        db.patch('designs', p_id, { confirmed_version: p_version, confirmed_at: NOW, notes: p_notes });
        return { ok: true, version: p_version };
      },
      // 0333 (the photo cap): one call locks the design, counts the photos that are on it and writes this one — the same transaction
      design_ai_take: ({ p_id, p_hash, p_max }: any) => {
        const d = db.row('designs', p_id), n = Number(d?.ai_n) || 0;
        if (!d || d.token_hash !== p_hash) return { ok: false, reason: 'design' };
        if (n >= p_max) return { ok: false, reason: 'max' };
        db.patch('designs', p_id, { ai_n: n + 1 }); return { ok: true, left: p_max - n - 1 };
      },
      design_ai_back: ({ p_id }: any) => { db.patch('designs', p_id, { ai_n: db.row('designs', p_id).ai_n - 1 }); return null; },
      design_photo_set: ({ p_id, p_hash, p_asset, p_w, p_h, p_on, p_max }: any) => {
        const d = db.row('designs', p_id);
        if (!d || d.token_hash !== p_hash) return { ok: false, reason: 'design' };
        if (d.locked_at) return { ok: false, reason: 'locked' };
        const rows = db.rows('design_assets').filter((a: any) => a.design_id === p_id);
        const asset = rows.find((a: any) => a.id === p_asset);
        if (!asset) return { ok: false, reason: 'photo' };
        const n = rows.filter((a: any) => a.id !== p_asset && a.w != null && a.removed_at == null).length;
        if (p_on) {
          if (n >= (p_max ?? 8)) return { ok: false, reason: 'photos', n };
          db.patch('design_assets', p_asset, { w: p_w ?? asset.w, h: p_h ?? asset.h, removed_at: null });
          return { ok: true, n: n + 1 };
        }
        db.patch('design_assets', p_asset, { removed_at: NOW });
        return { ok: true, n };
      },
    },
  });
  const deps: any = { env: { ...ENV, WOO_URL: 'https://shop.test', DESIGN_TRIAL: '1', ...env }, db, now: () => NOW };
  const send = async (body: unknown, headers: Record<string, string> = {}, method = 'POST') => {
    const res = await handler(new Request('https://fn.test/design', { method, headers: { 'content-type': 'application/json', ...headers }, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), deps);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  };
  const page = (body: unknown) => send(body, { origin: PAGE, 'cf-connecting-ip': '41.32.7.9' });
  const started = async (extra: Record<string, unknown> = {}) => (await page({ action: 'start', product: EN, lang: 'ar', ...extra })).body;
  return { db, deps, rates, rules, storage, page, started, send };
}

const doc = (over: any = {}) => ({ v: 1, w: 205, h: 90, bg: '#FFF7EF', objs: [{ id: 't1', k: 'text', t: 'كل سنة وانتي طيبة', f: 'cairo', c: '#005642', z: 12, al: 'center', x: 102, y: 45, mw: 180 }], ...over });

Deno.test('design editor: the page is given the product’s own areas, templates, fonts and occasions — nothing of the design', async () => {
  const { page } = setup();
  const r = await page({ action: 'config', product: AR, lang: 'ar' });
  assertEquals(r.status, 200);
  assertEquals(r.body.product.name, 'المج السحري', 'the customer’s language');
  assertEquals(r.body.areas.map((a: any) => [a.id, a.w, a.h]), [[AREA, 205, 90], ['00000000-0000-4000-8000-0000000aa002', 205, 90]]);
  // the order is the seed's own `position`, then the id — not the order the database happens to hand them back (REVIEW 6)
  assertEquals(r.body.templates.filter((t: any) => !t.part).map((t: any) => t.id), ['mug-party', 'mug-arches'], 'an archived template is not offered, and the rest keep their position');
  assertEquals(r.body.templates.filter((t: any) => t.part).map((t: any) => t.id), ['blank'], 'a place that names no template of its own may be started from scratch, after them');
  assertEquals(r.body.fonts.map((f: any) => f.id), ['cairo', 'aref-ruqaa'], 'a switched-off font is not offered');
  assertEquals(r.body.fonts.map((f: any) => f.family), ['Cairo', 'Aref Ruqaa'], 'the family the page draws with, not the slug');
  assertEquals(r.body.occasions.map((o: any) => o.id), ['birthday', 'love']);
  assertEquals(r.body.limits.photos, 8);
  assertEquals(JSON.stringify(r.body).includes('token_hash'), false);
  assertEquals((await page({ action: 'config', product: 4242 })).status, 404);
  assertEquals((await page({ action: 'config', product: 'x' })).status, 400);
});

Deno.test('design editor: Turnstile before a design starts — the official test keys, and the trial copy', async () => {
  const calls: string[] = [];
  const fetchImpl = (async (_url: string, init: any) => {
    const body = String(init.body);
    calls.push(body);
    const fails = body.includes(TEST_SECRET_FAILS);
    return new Response(JSON.stringify({ success: !fails }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const closed = setup({ env: { DESIGN_TRIAL: undefined } });
  assertEquals((await closed.page({ action: 'start', product: EN })).body, { error: 'off' }, 'no secret configured: nobody starts');
  const open = setup({ env: { DESIGN_TRIAL: undefined, TURNSTILE_SECRET: TEST_SECRET_ALWAYS, TURNSTILE_SITE_KEY: '1x00000000000000000000AA' } });
  open.deps.fetchImpl = fetchImpl;
  assertEquals((await open.page({ action: 'start', product: EN })).body, { error: 'turnstile', siteKey: '1x00000000000000000000AA' }, 'no token: the page is told the key to use');
  const good = await open.page({ action: 'start', product: EN, turnstile: 'tok_123' });
  assertEquals(good.status, 200);
  assertMatch(good.body.token, /^[A-Za-z0-9_-]{43}$/);
  assertEquals(calls.length, 1);
  assertEquals(calls[0].includes('remoteip=41.32.7.9'), true, 'the address goes with the check (and is only ever kept as a hash)');
  const bad = setup({ env: { DESIGN_TRIAL: undefined, TURNSTILE_SECRET: TEST_SECRET_FAILS } });
  bad.deps.fetchImpl = fetchImpl;
  assertEquals((await bad.page({ action: 'start', product: EN, turnstile: 'tok_123' })).status, 403);
  assertEquals(bad.db.rows('designs').length, 0, 'a failed check makes no design');
  // the trial copy (the reviewer’s) walks past the check, and nothing else does
  assertEquals((await setup().page({ action: 'start', product: EN })).status, 200);
});

Deno.test('design editor: a save is a version — two tabs never write over each other', async () => {
  const { page, started, db } = setup();
  const d = await started();
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: doc() })).body, { version: 1 });
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: doc({ bg: '#F3D9CF' }) })).body, { version: 2 });
  // the first tab is still on version 1: it is told, not written over
  assertEquals(await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: doc({ bg: '#000000' }) }), { status: 409, body: { error: 'version', version: 2 } });
  assertEquals(db.row('designs', d.id).doc.bg, '#F3D9CF', 'the second tab’s work stands');
  const other = await started();
  assertEquals((await page({ action: 'save', id: d.id, token: other.token, version: 2, area: AREA, doc: doc() })).status, 404, 'another design’s token opens nothing');
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 2, doc: doc() })).body, { version: 3 }, 'no area named: the design’s own area');
  db.patch('designs', d.id, { locked_at: NOW });
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 2, area: AREA, doc: doc() })).body, { error: 'locked' }, 'an ordered design does not change');
});

Deno.test('design editor: the stored document is cleaned — known kinds, bounded numbers, hex colours, our fonts, this design’s photos', async () => {
  const { page, started, db } = setup();
  const d = await started();
  const cleaned = await page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: {
    v: 1, w: 999, h: 999, bg: '#ffffff',
    objs: [
      { id: 't1', k: 'text', t: 'سارة', f: 'Arial', c: 'red', z: 500, al: 'middle', x: 999, y: -5 },
      { id: 'x1', k: 'script', src: 'https://evil.test/x.js', x: 10, y: 10 },
      { id: 'p1', k: 'photo', p: '00000000-0000-4000-8000-00000000ffff', w: 50, h: 50, x: 20, y: 20 },
      { id: 'a1', k: 'art', tpl: 'mug-party', w: 205, h: 90, x: 102, y: 45 },
      { id: 'a2', k: 'art', tpl: 'not-a-template', w: 10, h: 10, x: 5, y: 5 },
    ],
  } });
  assertEquals(cleaned.status, 200);
  const stored = db.row('designs', d.id).doc;
  assertEquals([stored.w, stored.h, stored.bg], [205, 90, '#FFFFFF'], 'the area’s own size, and the colour in one shape');
  assertEquals(stored.objs.map((o: any) => o.k), ['text', 'art'], 'an unknown kind is dropped, and a template we do not have with it');
  const t = stored.objs[0];
  assertEquals([t.f, t.c, t.al], ['aref-ruqaa', '#2E2A1B', 'center'], 'a font of ours (the default), a colour, an alignment');
  assertEquals([t.z <= 81, t.x, t.y], [true, 205, 0], 'bounded inside the area');
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: { v: 1, w: 205, h: 90, bg: 'red', objs: [] } })).status, 400, 'a colour that is not a colour');
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: 'nope' })).status, 400);
  const many = Array.from({ length: 60 }, (_, i) => ({ id: 't' + i, k: 'text', t: 'x', f: 'cairo', c: '#005642', z: 10, al: 'center', x: 10, y: 10 }));
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: { v: 1, w: 205, h: 90, bg: null, objs: many } })).status, 400, 'more objects than a design may hold');
});

Deno.test('design editor: the sentence that fixes the copy — and a photo that is not a picture is refused', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  await page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: doc() });
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 0, notes: [] })).status, 409, 'a version behind: not the copy that was read');
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 1, notes: [{ k: 'weak', id: 'p1', seen: true }, { k: 'nonsense' }] })).body, { confirmed: 1 });
  assertEquals(db.row('designs', d.id).notes, [{ k: 'weak', id: 'p1', seen: true }], 'only the alerts we know, and only what the customer saw');
  // a picture goes straight to its own link, and the server reads its bytes
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/svg+xml', bytes: 400 })).status, 400, 'an SVG is not a picture we take');
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 30 * 1024 * 1024 })).status, 400, 'over the size');
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 2048 });
  assertEquals(start.status, 200);
  assertMatch(start.body.url, /^https:\/\/signed\.test\/upload\/designs\//);
  const path = start.body.path;
  storage['designs/' + path] = svg();
  const refused = await page({ action: 'photo_done', id: d.id, token: d.token, path });
  assertEquals(refused.status, 400, 'named .png, but its bytes are an SVG');
  // the file goes, and the row stays marked: it still counts towards the design's twenty-four rows, and the cleanup can still
  // find it — deleting the row would leave a file nobody could name, because the upload link outlives it (his note, 27 Dec)
  assertEquals(storage['designs/' + path], undefined, 'the file goes');
  const marked = db.rows('design_assets')[0];
  assertEquals([marked.w, marked.removed_at != null], [null, true], 'its row stays, marked and with no width');
  const again = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: png(1200, 900).length });
  storage['designs/' + again.body.path] = png(1200, 900);
  const done = await page({ action: 'photo_done', id: d.id, token: d.token, path: again.body.path });
  assertEquals([done.status, done.body.w, done.body.h], [200, 1200, 900]);
  assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: '../other/x.png' })).status, 400, 'a path outside this design');
});

Deno.test('design editor: the limits answer 429, and a design that is not ours answers 404', async () => {
  const { page, started } = setup();
  const d = await started();
  let last = 0;
  // 600 saves an hour for one design (REVIEW 4): the 601st is the one the limit answers
  for (let i = 0; i < 601; i++) last = (await page({ action: 'save', id: d.id, token: d.token, version: i, area: AREA, doc: doc() })).status;
  assertEquals(last, 429, 'the per-design limit');
  for (const action of ['save', 'confirm', 'photo_start']) {
    assertEquals((await page({ action, id: '00000000-0000-4000-8000-00000000dead', token: 'a'.repeat(43), version: 0, area: AREA, doc: doc() })).status, 404, action);
  }
});

// ---------------------------------------------------------------- the review's own cases (P2-try4)

Deno.test('design editor: a template carries the millimetres it was drawn for, the units of its drawing, and both languages', async () => {
  const { page, db } = setup();
  db.patch('design_templates', 'mug-party', { w_mm: 205, h_mm: 90, size_w: 1230, size_h: 540, artwork_over: '<circle cx="10" cy="10" r="4"/>',
    elements: [{ k: 'text', t: { ar: 'كل سنة وانت طيب', en: 'Happy birthday' }, f: 'lalezar', c: '#005642', z: 14, x: 102.5, y: 73.33, al: 'center', mw: 93.33 }] });
  const ar = await page({ action: 'config', product: EN, lang: 'ar' });
  const en = await page({ action: 'config', product: EN, lang: 'en' });
  const one = ar.body.templates.find((t: any) => t.id === 'mug-party');
  const two = en.body.templates.find((t: any) => t.id === 'mug-party');
  assertEquals([one.w, one.h], [205, 90], 'the millimetres its elements are in');
  assertEquals([one.size.w, one.size.h], [1230, 540], 'the units its drawing was made in');
  assertEquals(one.objs[0].t, 'كل سنة وانت طيب', 'Arabic for the Arabic page');
  assertEquals(two.objs[0].t, 'Happy birthday', 'English for the English page — not the Arabic again');
  assertEquals(one.objs[0].f, 'lalezar', 'the font is the seed’s slug');
  assertEquals(typeof one.over, 'string', 'the drawing that sits over the photos reaches the page');
});

Deno.test('design editor: a photo that was never verified is not read and not saved (REVIEW 12)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 2048 });
  storage['designs/' + start.body.path] = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const row = db.rows('design_assets')[0];
  assertEquals(row.w, null, 'photo_done was never called: nothing looked at its bytes');
  const load = await page({ action: 'load', id: d.id, token: d.token });
  assertEquals(load.body.photos, {}, 'load does not hand out a link to it');
  const saved = await page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: { v: 1, w: 205, h: 90, bg: null,
    objs: [{ id: 'p1', k: 'photo', p: row.id, w: 50, h: 50, x: 20, y: 20 }] } });
  assertEquals(saved.status, 200);
  assertEquals(db.row('designs', d.id).doc.objs.length, 0, 'save drops a photo the server never checked');
});

Deno.test('design editor: the real size decides — a file bigger than it was announced, or than the setting, is refused (REVIEW 13)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const big = png(1200, 900);
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: big.length });
  storage['designs/' + start.body.path] = new Uint8Array([...big, ...new Uint8Array(10)]);
  assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path })).status, 400, 'ten bytes more than it said');
  assertEquals(storage['designs/' + start.body.path], undefined, 'the file goes');
  assertEquals(db.rows('design_assets')[0].removed_at != null, true, 'and its row stays marked, not deleted');
  const over = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 30 * 1024 * 1024 });
  assertEquals(over.status, 400, 'over the setting before it even starts');
});

Deno.test('design editor: a photo the customer deleted stops counting, comes back on undo, and its file goes with the confirm (REVIEW 11)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + start.body.path] = bytes;
  const done = await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path });
  assertEquals(done.status, 200);
  const asset = done.body.id;
  assertEquals((await page({ action: 'photo_remove', id: d.id, token: d.token, asset })).body, { removed: asset });
  assertEquals((await page({ action: 'load', id: d.id, token: d.token })).body.photos, {}, 'a deleted photo is not in the design’s photos');
  const removed = await page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: { v: 1, w: 205, h: 90, bg: null, objs: [{ id: 'p1', k: 'photo', p: asset, w: 50, h: 50, x: 20, y: 20 }] } });
  assertEquals(removed.status, 200);
  assertEquals(db.row('designs', d.id).doc.objs.length, 0, 'and a document may not name it');
  // undo: the same photo is the customer’s again
  assertEquals((await page({ action: 'photo_restore', id: d.id, token: d.token, asset })).body, { restored: asset });
  assertEquals(Object.keys((await page({ action: 'load', id: d.id, token: d.token })).body.photos), [asset]);
  // delete it again, save, and confirm: the file goes with the copy that gets printed
  await page({ action: 'photo_remove', id: d.id, token: d.token, asset });
  await page({ action: 'save', id: d.id, token: d.token, version: 1, area: AREA, doc: doc() });
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 2, notes: [] })).body, { confirmed: 2 });
  assertEquals(storage['designs/' + start.body.path], undefined, 'the deleted photo’s file is gone');
  // its row stays marked: the upload link lives two hours and can still put a file in the bucket, and a row that is gone cannot
  // name it (his review of P2-fix2, point 2)
  assertEquals(db.rows('design_assets').length, 1);
  assertEquals(db.rows('design_assets')[0].removed_at != null, true);
});

Deno.test('design editor: Turnstile on the save and on every photo, not only on the start (REVIEW 17)', async () => {
  const env = { DESIGN_TRIAL: undefined, TURNSTILE_SECRET: TEST_SECRET_ALWAYS, TURNSTILE_SITE_KEY: '1x00000000000000000000AA' };
  const ok = setup({ env });
  ok.deps.fetchImpl = (async () => new Response(JSON.stringify({ success: true }), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;
  const d = (await ok.page({ action: 'start', product: EN, turnstile: 'tok_start' })).body;
  assertEquals((await ok.page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: doc() })).status, 403, 'a save with no token is refused');
  assertEquals((await ok.page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 2048 })).status, 403, 'so is a photo');
  assertEquals((await ok.page({ action: 'save', id: d.id, token: d.token, version: 0, area: AREA, doc: doc(), turnstile: 'tok_save' })).body, { version: 1 }, 'and it goes through with one');
  assertEquals((await ok.page({ action: 'config', product: EN })).body.turnstile, '1x00000000000000000000AA', 'the page is told the key it needs');
  // the trial copy (the reviewer’s) has no check and no key
  assertEquals((await setup().page({ action: 'config', product: EN })).body.turnstile, null);
});

// ---------------------------------------------------------------- P3, before the shapes: the photo cap (his own review, 27 Dec)
// A finish is its own call; the eight are decided in one transaction; and a photo that would be the ninth never becomes one.

Deno.test('design editor: a photo of an ordered design is not finished, and a finish is not an upload (P3 · photo_done)', async () => {
  const { page, started, db, storage, rates } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + start.body.path] = bytes;
  const done = await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path });
  assertEquals([done.status, done.body.w, done.body.h], [200, 1200, 900]);
  // one picture is one of the forty uploads: the finish has a key of its own
  const upload = [...rates.keys()].find((k) => k.endsWith('photo'))!;
  assertEquals(rates.get(upload), 1, 'photo_done did not spend the upload’s own limit');
  assertEquals([...rates.keys()].some((k) => k.endsWith('photo_done')), true, 'and it counts on its own');
  // the same finish again: the server already looked at it, so its bytes are not fetched a second time
  delete storage['designs/' + start.body.path];
  assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path })).status, 200, 'answered from its own row');
  // the order went through: nothing about the design is the customer’s any more, a half-finished upload included
  const second = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + second.body.path] = bytes;
  db.patch('designs', d.id, { locked_at: NOW });
  assertEquals(await page({ action: 'photo_done', id: d.id, token: d.token, path: second.body.path }), { status: 409, body: { error: 'locked' } });
  assertEquals(db.rows('design_assets').find((a: any) => a.storage_path === second.body.path).w, null, 'and it was never written');
});

Deno.test('design editor: nine uploads finishing at the same moment — eight are the design’s, and the ninth lets go of its file', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  // nine rows, written the way nine tabs write them at once: each of them saw a design with room
  const paths = Array.from({ length: 9 }, (_, i) => `${d.id}/race-${i}.png`);
  for (const path of paths) {
    await db.from('design_assets').insert({ design_id: d.id, storage_path: path, mime: 'image/png', bytes: bytes.length, kind: 'original' });
    storage['designs/' + path] = bytes;
  }
  const answers = await Promise.all(paths.map((path) => page({ action: 'photo_done', id: d.id, token: d.token, path })));
  assertEquals(answers.filter((a: any) => a.status === 200).length, 8, 'eight are the design’s');
  assertEquals(answers.filter((a: any) => a.status === 409 && a.body.error === 'photos').length, 1, 'the ninth is refused');
  assertEquals(db.rows('design_assets').filter((a: any) => a.w != null && a.removed_at == null).length, 8, 'and the design holds eight');
  const refused = paths[answers.findIndex((a: any) => a.status === 409)];
  assertEquals(storage['designs/' + refused], undefined, 'its file went');
  const row = db.rows('design_assets').find((a: any) => a.storage_path === refused);
  assertEquals([!!row, row && row.removed_at != null, row && row.w], [true, true, null], 'its row stays marked, so the file’s name is still known');
});

Deno.test('design editor: delete, upload, then undo — the photo that would be the ninth stays deleted (P3 · photo_restore)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  const ids: string[] = [];
  for (let i = 0; i < 8; i++) {
    const path = `${d.id}/full-${i}.png`;
    await db.from('design_assets').insert({ design_id: d.id, storage_path: path, mime: 'image/png', bytes: bytes.length, w: 1200, h: 900, kind: 'original' });
    storage['designs/' + path] = bytes;
    ids.push(db.rows('design_assets').find((a: any) => a.storage_path === path).id);
  }
  // one goes: seven on the design
  assertEquals((await page({ action: 'photo_remove', id: d.id, token: d.token, asset: ids[0] })).body, { removed: ids[0] });
  // a new one takes its place
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + start.body.path] = bytes;
  assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path })).status, 200);
  // and «تراجع» on the deleted one would be the ninth: refused, and it stays deleted
  assertEquals(await page({ action: 'photo_restore', id: d.id, token: d.token, asset: ids[0] }), { status: 409, body: { error: 'photos' } });
  assertEquals(db.row('design_assets', ids[0]).removed_at != null, true, 'still deleted');
  assertEquals(db.rows('design_assets').filter((a: any) => a.w != null && a.removed_at == null).length, 8);
});

// ---------------------------------------------------------------- P2-fix2: a file that has no row left is a file nobody can delete
// The upload link keeps working after the row is gone, so photo_done never deletes a row on a storage failure, and a file it
// refuses leaves its row marked — found by the cleanup, and counted in the twenty-four.

Deno.test('design editor: a storage that cannot answer is a 503, and the row is left for the cleanup (P2-fix2)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + start.body.path] = bytes;
  const from = db.storage.from.bind(db.storage);
  db.storage.from = (bucket: string) => ({ ...from(bucket), info: async () => ({ data: null, error: { message: 'connection refused', statusCode: '500' } }) });
  assertEquals(await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path }), { status: 503, body: { error: 'storage' } });
  assertEquals(db.rows('design_assets').length, 1, 'the row stays where the cleanup can find it');
  assertEquals(storage['designs/' + start.body.path] !== undefined, true, 'and so does its file');
});

Deno.test('design editor: a file that has not arrived is a 400, and the row stays too (P2-fix2)', async () => {
  const { page, started, db } = setup();
  const d = await started();
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: png(1200, 900).length });
  // the fake's own answer for an object that is not in the bucket: «Object not found»
  assertEquals(await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path }), { status: 400, body: { error: 'photo' } });
  assertEquals(db.rows('design_assets').length, 1, 'not deleted: the row is what still knows the file’s name');
});

Deno.test('design editor: a download that fails is a 503, and the row stays (P2-fix2)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const bytes = png(1200, 900);
  const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + start.body.path] = bytes;
  const from = db.storage.from.bind(db.storage);
  db.storage.from = (bucket: string) => ({ ...from(bucket), download: async () => ({ data: null, error: { message: 'connection reset', statusCode: '502' } }) });
  assertEquals(await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path }), { status: 503, body: { error: 'storage' } });
  assertEquals(db.rows('design_assets').length, 1);
});

Deno.test('design editor: an upload link outlives its row only if the row is kept — the window is three hours (P2-fix2)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const path = `${d.id}/old.png`;
  // an upload that never finished, two and a half hours old: still inside the window (an upload link lives two hours, and the row
  // has to outlive it), so it is not swept and its file stays
  const twoHalf = new Date(Date.parse(NOW) - 150 * 60_000).toISOString();
  await db.from('design_assets').insert({ id: '00000000-0000-4000-8000-00000000a0f2', design_id: d.id, storage_path: path, mime: 'image/png', bytes: 3, kind: 'original', created_at: twoHalf });
  storage['designs/' + path] = new Uint8Array([1, 2, 3]);
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 3 })).status, 200);
  assertEquals(storage['designs/' + path] !== undefined, true, 'a link that may still be in use keeps its row and its file');
  // four hours old: past the window, and the file goes with the row
  const old = new Date(Date.parse(NOW) - 240 * 60_000).toISOString();
  db.patch('design_assets', '00000000-0000-4000-8000-00000000a0f2', { created_at: old });
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 3 })).status, 200);
  assertEquals(storage['designs/' + path], undefined, 'the file of a row that never finished is swept with it');
  assertEquals(db.rows('design_assets').some((a: any) => a.storage_path === path), false, 'and the row too');
});

// ---------------------------------------------------------------- P3: the six shapes, from the product's own rows
// A product with several pieces, faces or pages keeps one sheet per area, in the customer's order — and nothing in the function
// names a product: the shape, the tools, the ink and the limits are read from design_products.

Deno.test('design editor: several pieces or pages are one sheet per area, in the customer’s own order (P3 · pieces · pages)', async () => {
  const { page, started, db } = setup();
  const d = await started();
  const BACK = '00000000-0000-4000-8000-0000000aa002';
  const sheet = (id: string, text: string) => ({ id, bg: '#FFF7EF', objs: [{ id: 't1', k: 'text', t: text, f: 'cairo', c: '#005642', z: 12, al: 'center', x: 100, y: 40 }] });
  // the cover is the first page in the list: the customer's order, not the areas' own order
  const saved = await page({ action: 'save', id: d.id, token: d.token, version: 0, doc: { v: 2, areas: [sheet(BACK, 'الضهر'), sheet(AREA, 'الغلاف')] } });
  assertEquals(saved.status, 200);
  const stored = db.row('designs', d.id).doc;
  assertEquals(stored.v, 2);
  assertEquals(stored.areas.map((a: any) => a.id), [BACK, AREA], 'the order the customer put them in');
  assertEquals(stored.areas.map((a: any) => [a.w, a.h]), [[205, 90], [205, 90]], 'each sheet in its own area’s millimetres');
  // an area that belongs to another product, or the same page twice, is not a sheet of this design
  const odd = await page({ action: 'save', id: d.id, token: d.token, version: 1, doc: { v: 2, areas: [sheet(AREA, 'x'), sheet('00000000-0000-4000-8000-0000000aa9ff', 'y'), sheet(AREA, 'z')] } });
  assertEquals(odd.status, 200);
  assertEquals(db.row('designs', d.id).doc.areas.length, 1);
  // a page that cannot be read refuses the whole save: no page is quietly dropped
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 2, doc: { v: 2, areas: [sheet(AREA, 'x'), { id: BACK, objs: 'no' }] } })).status, 400);
  // and the one-area document of phase 2 still saves, unchanged
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 2, doc: doc() })).status, 200);
  assertEquals(db.row('designs', d.id).doc.v, 1);
});

Deno.test('design editor: the shape, the tools, the ink and the limits come from the product’s row (P3 · engrave · album)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  db.patch('design_products', DP, { print: 'engrave', ink: '#5A3416', tools: ['tpl', 'text'], copy: false, gate: 20, pages: 11, photos: 1, letters: 40, safe: 2 });
  const c = (await page({ action: 'config', product: EN })).body;
  assertEquals([c.shape.name, c.shape.print, c.shape.ink], ['full', 'engrave', '#5A3416']);
  assertEquals(c.shape.tools, ['tpl', 'text'], 'the page is given the tabs this product has');
  assertEquals([c.limits.photos, c.limits.chars, c.limits.safe], [1, 40, 2], 'the product’s own limits, not the plan’s');
  assertEquals([c.shape.gate, c.shape.pages], [20, 11]);
  // the photo cap is the row’s number: the second photo of a one-photo product is refused
  const bytes = png(1200, 900);
  const one = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  storage['designs/' + one.body.path] = bytes;
  assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: one.body.path })).status, 200);
  const two = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
  assertEquals(two, { status: 409, body: { error: 'photos', max: 1 } }, 'the product says one photo, and says which number');
});

Deno.test('design editor: several variants at once are one group of designs (P3 · options)', async () => {
  const { page, started, db } = setup();
  const a = await started({ multi: true, variation: 9101 });
  assertMatch(String(a.group), /^[0-9a-f-]{36}$/, 'the first variant makes the group');
  assertEquals(db.row('designs', a.id).variant_group, a.group);
  // the next one joins the same group: same product, its own design and its own token — and it proves it is in the group by the
  // id and token of a design already in it (REVIEW point 24), so a group id on its own joins nothing
  assertEquals((await page({ action: 'start', product: EN, variation: 9102, group: a.group })).status, 400, 'a group alone joins nothing');
  assertEquals((await page({ action: 'start', product: EN, variation: 9102, group: a.group, id: a.id, token: 'x'.repeat(43) })).status, 403, 'a wrong token');
  const b = (await page({ action: 'start', product: EN, variation: 9102, group: a.group, id: a.id, token: a.token })).body;
  assertEquals(b.group, a.group);
  assertFalse(b.token === a.token);
  assertEquals(db.rows('designs').filter((x: any) => x.variant_group === a.group).length, 2);
  // a group of another product is not this product's
  assertEquals((await page({ action: 'start', product: EN, variation: 9103, group: '00000000-0000-4000-8000-0000000aa777', id: a.id, token: a.token })).status, 404);
  // and one design without the flag has no group at all
  const alone = (await page({ action: 'start', product: EN, variation: 9104 })).body;
  assertEquals(alone.group, null);
});

// ---------------------------------------------------------------- his review of P2-fix2 (three «لازم» points, plus the product's own cap)
// The upload link outlives its row, so a row is the last thing to go; and a page that closed mid-upload must not hold a photo's place
// for three hours.

Deno.test('design editor: eight uploads that never arrived do not fill the design (P2-fix2 review · point 1)', async () => {
  const { page, started, db } = setup();
  const d = await started();
  const bytes = png(1200, 900).length;
  for (let i = 0; i < 8; i++) {
    const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes });
    assertEquals(start.status, 200, 'upload ' + (i + 1) + ' starts');
    // the file never arrives: the server says so, and that upload stops taking one of the design's photo places at once
    assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path })).status, 400);
  }
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes })).status, 200,
    'the ninth upload is allowed: a file that never arrived is not a photo of this design');
  assertEquals(db.rows('design_assets').length, 9, 'and every one of those rows is still there for the cleanup');
});

Deno.test('design editor: the row ceiling answers «rows», not «delete a photo» (P2-fix2 review · point 1)', async () => {
  const { page, started, db } = setup();
  const d = await started();
  // a mug takes eight photos, so its design may hold twenty-four rows; twenty-four young marked rows fill that ceiling without one
  // photo being on the design
  for (let i = 0; i < 24; i++) {
    await db.from('design_assets').insert({ design_id: d.id, storage_path: `${d.id}/r${i}.png`, mime: 'image/png', bytes: 3, w: 1200, h: 900, kind: 'original', removed_at: NOW });
  }
  assertEquals(await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 3 }),
    { status: 409, body: { error: 'rows' } }, 'its own code, so the page says «try again» and not «delete a photo»');
});

Deno.test('design editor: confirm keeps the young rows marked and drops only the old ones (P2-fix2 review · point 2)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  const young = `${d.id}/young.png`, old = `${d.id}/old.png`;
  const at = (hours: number) => new Date(Date.parse(NOW) - hours * 60 * 60_000).toISOString();
  await db.from('design_assets').insert({ design_id: d.id, storage_path: young, mime: 'image/png', bytes: 3, w: 1200, h: 900, kind: 'original', removed_at: NOW, created_at: at(1) });
  await db.from('design_assets').insert({ design_id: d.id, storage_path: old, mime: 'image/png', bytes: 3, w: 1200, h: 900, kind: 'original', removed_at: NOW, created_at: at(5) });
  storage['designs/' + young] = new Uint8Array([1, 2, 3]);
  storage['designs/' + old] = new Uint8Array([1, 2, 3]);
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 0, notes: [] })).body, { confirmed: 0 });
  assertEquals(storage['designs/' + young], undefined, 'both files go with the copy that gets printed');
  assertEquals(storage['designs/' + old], undefined);
  const left = db.rows('design_assets').map((a: any) => a.storage_path);
  assertEquals(left, [young], 'the row younger than the upload link’s life stays marked, the older one goes');
});

Deno.test('design editor: a row is deleted only when its file really went — in photo_start and in confirm (P2-fix2 review · point 3)', async () => {
  const broken = () => {
    const s = setup();
    const from = s.db.storage.from.bind(s.db.storage);
    s.db.storage.from = (bucket: string) => ({ ...from(bucket), remove: async () => ({ data: null, error: { message: 'storage down', statusCode: '500' } }) });
    return s;
  };
  // the sweep in photo_start
  const a = broken();
  const da = await a.started();
  const stale = `${da.id}/stale.png`;
  await a.db.from('design_assets').insert({ design_id: da.id, storage_path: stale, mime: 'image/png', bytes: 3, kind: 'original', created_at: new Date(Date.parse(NOW) - 4 * 60 * 60_000).toISOString() });
  a.storage['designs/' + stale] = new Uint8Array([1, 2, 3]);
  assertEquals((await a.page({ action: 'photo_start', id: da.id, token: da.token, mime: 'image/png', bytes: 3 })).status, 200);
  assertEquals(a.db.rows('design_assets').some((r: any) => r.storage_path === stale), true, 'the file did not go, so its row stays');
  // the confirm
  const b = broken();
  const db2 = await b.started();
  const gone = `${db2.id}/gone.png`;
  await b.db.from('design_assets').insert({ design_id: db2.id, storage_path: gone, mime: 'image/png', bytes: 3, w: 1200, h: 900, kind: 'original', removed_at: NOW, created_at: new Date(Date.parse(NOW) - 5 * 60 * 60_000).toISOString() });
  b.storage['designs/' + gone] = new Uint8Array([1, 2, 3]);
  assertEquals((await b.page({ action: 'confirm', id: db2.id, token: db2.token, version: 0, notes: [] })).status, 200);
  assertEquals(b.db.rows('design_assets').length, 1, 'the row stays: it is the only thing that still names the file');
});

Deno.test('design editor: an album reaches its forty photos, and the forty-first is refused with its own number (P2-fix2 review)', async () => {
  const { page, started, db, storage } = setup();
  const d = await started();
  db.patch('design_products', DP, { photos: 40 });
  const bytes = png(1200, 900);
  for (let i = 0; i < 40; i++) {
    const start = await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length });
    assertEquals(start.status, 200, 'photo ' + (i + 1) + ' starts');
    storage['designs/' + start.body.path] = bytes;
    assertEquals((await page({ action: 'photo_done', id: d.id, token: d.token, path: start.body.path })).status, 200, 'photo ' + (i + 1) + ' is the design’s');
  }
  assertEquals(db.rows('design_assets').filter((a: any) => a.w != null && a.removed_at == null).length, 40, 'forty on the album');
  assertEquals(await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: bytes.length }),
    { status: 409, body: { error: 'photos', max: 40 } }, 'the forty-first, with the product’s own number');
  // and a mug is still eight
  const mug = setup();
  assertEquals((await mug.page({ action: 'config', product: EN })).body.limits.photos, 8);
});

// ---------------------------------------------------------------- his review of bdc1276a, the cart's lines (P5)
// Three variants of one design are three lines of the cart. Each line belongs to its variant — its own number, its own price, its own
// document, its own way back — and a variant that is deleted leaves the cart with its row.

const cartCall = async (send: (b: unknown, h?: Record<string, string>) => Promise<any>, body: any) => {
  const raw = JSON.stringify({ site: 'https://shop.test', ...body });
  const time = String(Math.floor(Date.parse(NOW) / 1000));
  return send(raw, { 'x-ibtekr-time': time, 'x-ibtekr-sign': await storeSign(ENV.WOO_WEBHOOK_SECRET, time, raw) });
};

Deno.test('design editor: three variants are three cart lines — each keeps its number, its price and its way back (P5 · the cart’s lines)', async () => {
  const { db, page, send } = setup();
  // the product is made in two colours, and the black one costs fifteen more: the price of a line is the product's plus its own choice
  db.patch('design_products', DP, { fields: [{ key: 'colour', ar: 'اللون', en: 'Colour', choices: [{ value: 'white', price: 0 }, { value: 'black', price: 15 }] }] });
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  const three = (ids: string[], colour: Record<string, string>) => ({ v: 3, active: ids[0], w: 205, h: 90, bg: '#FFF7EF',
    variants: ids.map((id) => ({ id, opts: { colour: colour[id] }, areas: [{ id: AREA, bg: '#FFF7EF', objs: [] }] })) });
  const save = async (doc: any, version: number) => {
    const r = await page({ action: 'save', id: d.id, token: d.token, version, doc });
    assertEquals(r.status, 200, JSON.stringify(r.body));
    return Number(r.body.version);
  };
  const say = async (version: number) => {
    const r = await page({ action: 'confirm', id: d.id, token: d.token, version });
    assertEquals(r.status, 200, JSON.stringify(r.body));
  };
  const take = async () => {
    const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
    const n = new URL(url).searchParams.get('ibtekr-design')!;
    const r = await cartCall(send, { action: 'cart_take', token: n });
    assertEquals(r.status, 200, JSON.stringify(r.body));
    return r.body.lines;
  };
  const rowsOf = () => db.rows('designs').filter((x: any) => x.variant_key != null);

  // three variants, the second one black
  const one = await save(three(['v1', 'v2', 'v3'], { v1: 'white', v2: 'black', v3: 'white' }), 0);
  await say(one);
  const first = await take();
  assertEquals(first.map((l: any) => [l.key, l.price]), [['v1', 250], ['v2', 265], ['v3', 250]],
    'a line for each variant, its own price');
  assertEquals(new Set(first.map((l: any) => l.no)).size, 3, 'a number of its own for each line');
  assertEquals(new Set(first.map((l: any) => l.design)).size, 3, 'three rows, not one row three times');
  // and the first row is not every variant: each row carries only its own (point 4 — otherwise the maker prints v2 twice)
  for (const l of first) {
    const doc = db.row('designs', l.design).doc;
    assertEquals([doc.variants.length, doc.variants[0].id, doc.active], [1, l.key, l.key], 'one variant, its own');
  }
  assertEquals(db.row('designs', d.id).doc.variants.length, 3, 'the customer’s own design still holds all three');
  // a second press — two tabs, or the customer pressing twice — writes the same three rows and never a fourth: the rows are found by
  // the variant’s own key, inside one call that locks the design (point 8)
  const again = await take();
  assertEquals(again.map((l: any) => [l.key, l.no, l.design]), first.map((l: any) => [l.key, l.no, l.design]), 'the same rows, the same numbers');
  assertEquals(rowsOf().length, 3, 'and still three rows');

  // the customer edits one variant: it keeps its row, its number and its place, and its price follows its own choice
  const two = await save(three(['v1', 'v2', 'v3'], { v1: 'white', v2: 'white', v3: 'white' }), one);
  await say(two);
  const second = await take();
  assertEquals(second.map((l: any) => [l.key, l.no, l.design]), first.map((l: any) => [l.key, l.no, l.design]),
    'the same three rows, each with the number it had');
  assertEquals(second.map((l: any) => l.price), [250, 250, 250], 'the black one is now white, and its price is the product’s again');

  // a variant is deleted: it leaves the cart, and cart_take does not bring it back
  const third = await save(three(['v1', 'v2'], { v1: 'white', v2: 'white' }), two);
  await say(third);
  const last = await take();
  assertEquals(last.map((l: any) => [l.key, l.no]), second.filter((l: any) => l.key !== 'v3').map((l: any) => [l.key, l.no]),
    'two lines, with the numbers they had, and never three');
  assertEquals(rowsOf().map((r: any) => r.variant_key).sort(), ['v1', 'v2'], 'the third variant’s row is gone');
  assertEquals(rowsOf().every((r: any) => r.order_id == null), true);

  // every line has its own way back to its own variant
  const edits = last.map((l: any) => new URL(l.edit).searchParams.get('edit'));
  assertEquals(new Set(edits).size, 2, 'a different number for each line');
  for (const l of last) {
    const mine = db.rows('design_links').filter((x: any) => x.design_id === l.design && x.kind === 'edit');
    assertEquals(mine.length >= 1, true, 'a link that opens this line’s own variant');
    assertEquals(mine.every((x: any) => x.expires_at > NOW), true, 'and it works later than today');
  }
});

Deno.test('design editor: a photo another line still uses is not deleted with this one (P5 · the cart’s lines, point 5)', async () => {
  const storage: Record<string, Uint8Array> = {};
  const { db, page, send } = setup({ storage });
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  // one photo, on the design, and a document with two variants that both have it
  const asset = '00000000-0000-4000-8000-0000000ff001';
  const path = `${d.id}/one.png`;
  const put = await db.from('design_assets').insert({ id: asset, design_id: d.id, storage_path: path, mime: 'image/png', bytes: 33, w: 40, h: 40, kind: 'original', created_at: NOW });
  assertEquals(put.error ?? null, null);

  storage[`designs/${path}`] = png();
  const two = (withPhoto: boolean) => ({ v: 3, active: 'v1', w: 205, h: 90, bg: '#FFF7EF',
    variants: ['v1', 'v2'].map((id) => ({ id, areas: [{ id: AREA, bg: '#FFF7EF', objs: withPhoto ? [{ id: 'p1', k: 'photo', p: asset, x: 10, y: 10, w: 40, h: 40 }] : [] }] })) });
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 0, doc: two(true) })).body, { version: 1 });
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 1 })).status, 200);
  const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
  assertEquals((await cartCall(send, { action: 'cart_take', token: new URL(url).searchParams.get('ibtekr-design') })).status, 200, 'the link is made');
  const rows = db.rows('designs').filter((x: any) => x.variant_key != null);
  assertEquals(rows.length, 2, 'two rows, and each one’s document has the photo');
  assertEquals(rows.every((r: any) => JSON.stringify(r.doc).includes(asset)), true, 'each row’s document has the design’s own photo');

  // the customer deletes the photo on their own design and ticks the sentence again: the rows still name it, so the file stays
  assertEquals((await page({ action: 'photo_remove', id: d.id, token: d.token, asset })).status, 200);
  const v = Number(db.row('designs', d.id).doc_version);
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: v })).status, 200);
  assertEquals(storage[`designs/${path}`] !== undefined, true, 'the file another line uses is still there');
  assertEquals(db.rows('design_assets').some((a: any) => a.id === asset), true, 'and its row is not gone either');
});

Deno.test('design editor: «عدّل التصميم» opens that line’s own variant, and it opens more than once (P5 · the cart’s lines, point 6)', async () => {
  const { db, page, send } = setup();
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  const two = (bg1: string, bg2: string) => ({ v: 3, active: 'v1', w: 205, h: 90, bg: '#FFF7EF',
    variants: [{ id: 'v1', areas: [{ id: AREA, bg: bg1, objs: [] }] }, { id: 'v2', areas: [{ id: AREA, bg: bg2, objs: [] }] }] });
  assertEquals((await page({ action: 'save', id: d.id, token: d.token, version: 0, doc: two('#FFF7EF', '#111111') })).body, { version: 1 });
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 1 })).status, 200);
  const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
  const lines = (await cartCall(send, { action: 'cart_take', token: new URL(url).searchParams.get('ibtekr-design') })).body.lines;
  const second = lines.find((l: any) => l.key === 'v2');
  const editToken = new URL(second.edit).searchParams.get('edit')!;
  // the link opens the line's own variant, with a token for this visit
  const opened = await page({ action: 'open_link', token: editToken });
  assertEquals(opened.status, 200);
  assertEquals([opened.body.id, opened.body.doc.variants[0].id, opened.body.doc.variants[0].areas[0].bg], [second.design, 'v2', '#111111']);
  assertMatch(opened.body.token, /^[A-Za-z0-9_-]{43}$/);
  assertEquals((await page({ action: 'load', id: opened.body.id, token: opened.body.token })).status, 200, 'and that token opens it');
  // and the cart's link is not spent: the customer can come back to it
  assertEquals((await page({ action: 'open_link', token: editToken })).status, 200);
  for (const bad of ['', 'x', d.token, 'z'.repeat(43)]) assertEquals((await page({ action: 'open_link', token: bad })).status, 404, String(bad));
});

// P5 · the sentence that fixes the copy: it fixes a version, and any edit after it cancels it — the cart will not take a design that
// changed after the customer read it (his review of bdc1276a, the design group's point 3, and P5's own «خلص لما»)
Deno.test('design editor: the sentence fixes a version, and an edit after it cancels it', async () => {
  const { db, page } = setup();
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  const save = async (bg: string, version: number) => (await page({ action: 'save', id: d.id, token: d.token, version, doc: doc({ bg }) })).body;
  assertEquals(await save('#FFF7EF', 0), { version: 1 });
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).body, { error: 'confirm', version: 1 }, 'nothing reaches the cart before the sentence');
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 1 })).status, 200);
  assertEquals(db.row('designs', d.id).confirmed_version, 1);
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).status, 200, 'read and ticked: it goes');
  // an edit after the sentence: the copy on the screen is not the copy that was read any more
  assertEquals(await save('#F3D9CF', 1), { version: 2 });
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).body, { error: 'confirm', version: 2 }, 'the edit cancels it');
  // ticking it again on the new copy lets it go
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 2 })).status, 200);
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).status, 200);
  // and a sentence ticked on an older copy is refused: the version must be the one on the screen
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 1 })).status, 409);
});

// P5 · the AI preview without the tool linked: the door answers 403 `off`, and nothing is called and nothing is written
Deno.test('design editor: the AI preview is closed — 403 off, with no call and no row touched', async () => {
  const { db, page, deps } = setup();
  const calls: string[] = [];
  deps.fetchImpl = (async (url: unknown) => { calls.push(String(url)); return new Response('{}', { status: 200 }); }) as unknown as typeof fetch;
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  const before = db.rows('designs').length;
  const r = await page({ action: 'ai_preview', id: d.id, token: d.token, area: AREA, prompt: 'a birthday mug' });
  assertEquals([r.status, r.body], [403, { error: 'off' }]);
  assertEquals(calls, [], 'no network call at all');
  assertEquals(db.rows('designs').length, before, 'and no row written');
  // it is a customer's action, not the store's: the store's signed door does not take it either
  assertEquals((await page({ action: 'ai_preview' })).status, 403, 'closed with or without a design');
});

// decision 58 · the AI preview on Cloudflare's free allowance: only where the team picked it, three for a design, a day's ceiling under
// what is free, a picture that did not come out is not counted, and the store's keys and the customer's words never leave with it
const jpg = (w: number, h: number) => { const b = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9]); return 'data:image/jpeg;base64,' + btoa(String.fromCharCode(...b)); };
const CF = { CF_AI_ACCOUNT: 'a'.repeat(32), CF_AI_TOKEN: 'cf-token-of-the-test-only-000000' };
Deno.test('design editor: the AI preview — picked for the product, three for a design, and a failed one is given back', async () => {
  const { db, page, deps } = setup({ env: CF });
  const calls: { url: string; auth: string; form: FormData }[] = []; let reply = () => new Response(JSON.stringify({ result: { image: jpg(1024, 448).split(',')[1] }, success: true }));
  deps.fetchImpl = (async (url: unknown, o: any) => { if (!/api\.cloudflare\.com/.test(String(url))) return new Response('{"success":true}'); calls.push({ url: String(url), auth: o.headers.Authorization, form: o.body }); return reply(); }) as unknown as typeof fetch;
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body, ask = (pic: unknown = jpg(504, 221)) => page({ action: 'ai_preview', id: d.id, token: d.token, pic });
  assertEquals([d.config.ai, (await ask()).status], [false, 403], 'not picked for this product'); assertEquals(calls.length, 0);
  db.patch('design_products', DP, { ai: true }); assertEquals((await page({ action: 'config', product: EN })).body.ai, true);
  for (const bad of [null, 'x', jpg(512, 200), jpg(20, 20), 'data:image/png;base64,' + btoa('x'), 'data:image/jpeg;base64,' + 'A'.repeat(118_000)]) assertEquals((await ask(bad)).status, 400, String(bad).slice(0, 40));
  assertEquals((await page({ action: 'ai_preview', id: d.id, token: 'x'.repeat(43), pic: jpg(504, 221) })).status, 404, 'somebody else’s design'); assertEquals(calls.length, 0);
  const one = await ask(); assertEquals([one.status, one.body.left], [200, 2]); assertMatch(one.body.image, /^data:image\/jpeg;base64,/);
  assertMatch(calls[0].url, /accounts\/a{32}\/ai\/run\/@cf\/black-forest-labs\/flux-2-klein-4b$/); assertEquals(calls[0].auth, 'Bearer ' + CF.CF_AI_TOKEN);
  assertEquals([calls[0].form.get('width'), calls[0].form.get('height')], ['1024', '448']); assertMatch(String(calls[0].form.get('prompt')), /Magic mug/); assertEquals((calls[0].form.get('input_image_0') as File).type, 'image/jpeg');
  reply = () => new Response('oops', { status: 500 }); assertEquals([(await ask()).status, db.row('designs', d.id).ai_n], [502, 1], 'not counted');
  reply = () => new Response('{"result":{"image":"PHN2Zz4="}}'); assertEquals([(await ask()).status, db.row('designs', d.id).ai_n], [502, 1], 'not a picture');
  reply = () => new Response('{"errors":[{"message":"daily free allocation of 10,000 neurons"}]}', { status: 403 }); const over = await ask(); assertEquals([over.status, over.body.error, db.row('designs', d.id).ai_n], [429, 'day', 1]);
  reply = () => new Response(JSON.stringify({ result: { image: jpg(1024, 448).split(',')[1] } })); assertEquals((await ask()).body.left, 1); assertEquals((await ask()).body.left, 0);
  const n = calls.length, last = await ask(); assertEquals([last.status, last.body.error, calls.length], [429, 'max', n], 'the fourth asks nobody');
});
Deno.test('design editor: the AI preview is stopped by the day, by the network, and on an ordered design', async () => {
  const { db, page, deps } = setup({ env: CF }); let calls = 0; deps.fetchImpl = (async (url: unknown) => { if (/api\.cloudflare/.test(String(url))) calls += 1; return new Response('{"success":true}'); }) as unknown as typeof fetch;
  db.patch('design_products', DP, { ai: true }); const d = (await page({ action: 'start', product: EN, lang: 'en' })).body, ask = () => page({ action: 'ai_preview', id: d.id, token: d.token, pic: jpg(400, 400) });
  for (let i = 0; i < 8; i += 1) assertEquals((await ask()).status, 502); const ninth = await ask(); assertEquals([ninth.status, ninth.body.error, calls], [429, 'day', 8], 'a try that failed is still a try');
  const e = (await page({ action: 'start', product: EN, lang: 'en' })).body, more = () => page({ action: 'ai_preview', id: e.id, token: e.token, pic: jpg(400, 400) });
  assertEquals([(await more()).status, (await more()).status, calls], [502, 429, 9], 'another design from the same network');
  deps.fetchImpl = (async (url: unknown) => { if (/api\.cloudflare/.test(String(url))) calls += 1; return new Response('{"success":false}'); }) as unknown as typeof fetch;
  deps.env = { ...deps.env, DESIGN_TRIAL: undefined, TURNSTILE_SECRET: TEST_SECRET_FAILS };
  const robot = await more(); assertEquals([robot.status, robot.body.error, calls], [403, 'turnstile', 9], 'not a person: nothing is asked for');
  assertEquals([netOf('2001:db8:0:12:aa::1'), netOf('2001:0db8::12:1:2:3:4'), netOf('1.2.3.4'), netOf('::ffff:1.2.3.4'), netOf('')], ['2001:db8:0:12::/64', '2001:db8:0:12::/64', '1.2.3.4', '1.2.3.4', 'unknown']);
  db.patch('designs', d.id, { locked_at: NOW }); assertEquals((await ask()).status, 409);
});

// P5 · the extra a product charges for a second face: the price of a line is the product's, plus its choices, plus the faces the customer
// opened that the product prices — worked out here and signed, never in the browser (his review of bdc1276a, the cart's point 7)
Deno.test('design editor: a face the product charges for is in the line’s price, and a face that is closed is not', async () => {
  const { db, page, send } = setup();
  // the back of the mug costs 25
  db.patch('design_areas', '00000000-0000-4000-8000-0000000aa002', { extra_price: 25 });
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  const doc = (open: string[]) => ({ v: 3, active: 'v1', w: 205, h: 90, bg: '#FFF7EF',
    variants: [{ id: 'v1', order: open, areas: open.map((id) => ({ id, bg: '#FFF7EF', objs: [] })) }] });
  const front = '00000000-0000-4000-8000-0000000aa001', back = '00000000-0000-4000-8000-0000000aa002';
  const save = async (open: string[], version: number) => (await page({ action: 'save', id: d.id, token: d.token, version, doc: doc(open) })).body;
  const priceNow = async (open: string[], version: number) => {
    assertEquals(await save(open, version), { version: version + 1 });
    assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: version + 1 })).status, 200);
    const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
    const taken = (await cartCall(send, { action: 'cart_take', token: new URL(url).searchParams.get('ibtekr-design') })).body;
    return taken.lines[0].price;
  };
  // the front alone: the product's own price
  assertEquals(await priceNow([front], 0), 250);
  // the back opened: the product's price plus the back's own 25, and the browser never named either
  assertEquals(await priceNow([front, back], 1), 275);
  // the team closes the back since (0349): a design that is on it still prints it, and still pays for it
  db.patch('design_areas', back, { off: true });
  assertEquals(await priceNow([front, back], 2), 275);
  // and closed by the customer: back to the product's price
  assertEquals(await priceNow([front], 3), 250);
});

// ---------------------------------------------------------------- the settings and what the team closes («الإعدادات» · «المنتجات» · «القوالب»)
Deno.test('design editor: the settings steer the page — closed, Arabic only, the photo’s size and kind', async () => {
  const s = setup();
  Object.assign(s.rules, { mb: 5, types: ['PNG'], sure_ar: 'راجعته', warn: { weak: 'stop' }, en: false });
  const d = await s.started({ lang: 'en' });
  assertEquals(d.design.lang, 'ar', 'the page is in Arabic alone');
  assertEquals([d.config.limits.maxBytes, d.config.rules.types, d.config.rules.sure.ar, d.config.rules.warn.weak, d.config.rules.en], [5 * 1024 * 1024, ['PNG'], 'راجعته', 'stop', false]);
  const photo = (mime: string, bytes: number) => s.page({ action: 'photo_start', id: d.id, token: d.token, mime, bytes });
  assertEquals((await photo('image/jpeg', 1000)).status, 400, 'a kind that is closed');
  assertEquals((await photo('image/png', 5 * 1024 * 1024 + 1)).status, 400, 'over the size');
  assertEquals((await photo('image/png', 1000)).status, 200);
  s.rules.on = false;
  assertEquals((await s.page({ action: 'start', product: EN, lang: 'ar' })).body, { error: 'off' }, 'no new design');
  assertEquals((await s.page({ action: 'load', id: d.id, token: d.token })).status, 200, 'and the one that is made goes on');
});
Deno.test('design editor: a place, a template or a font that was closed stays with the design that holds it, and with nobody else', async () => {
  const s = setup();
  const d = await s.started();
  const held = doc({ objs: [{ id: 'a', k: 'art', tpl: 'mug-party', x: 100, y: 45, w: 100, h: 40 }, { id: 't1', k: 'text', t: 'أهلا', f: 'cairo', c: '#005642', z: 12, al: 'center', x: 102, y: 45 }] });
  const v3 = { v: 3, active: 'v1', variants: [{ id: 'v1', order: [AREA], areas: [{ id: AREA, bg: null, objs: held.objs }] }] };
  assertEquals((await s.page({ action: 'save', id: d.id, token: d.token, version: 0, doc: v3 })).status, 200);
  s.db.patch('design_templates', 'mug-party', { archived: true }); s.db.patch('design_fonts', 'cairo', { active: false }, 'slug'); s.db.patch('design_areas', AREA, { off: true });
  const mine = (await s.page({ action: 'config', product: EN, lang: 'ar', id: d.id, token: d.token })).body, other = (await s.page({ action: 'config', product: EN, lang: 'ar' })).body;
  assertEquals([mine.areas.length, other.areas.length], [2, 1]);
  assertEquals([mine.templates.find((t: any) => t.id === 'mug-party')?.hid, other.templates.some((t: any) => t.id === 'mug-party')], [true, false]);
  assertEquals([mine.fonts.find((f: any) => f.id === 'cairo')?.hid, other.fonts.some((f: any) => f.id === 'cairo')], [true, false]);
  assertEquals((await s.page({ action: 'save', id: d.id, token: d.token, version: 1, doc: v3 })).status, 200);
  assertEquals(s.db.row('designs', d.id).doc.variants[0].areas[0].objs.map((o: any) => o.tpl ?? o.f), ['mug-party', 'cairo'], 'nothing of it was dropped');
});
Deno.test('design editor: a file of ours is named by its place and given by its address; «عاين» is marked once', async () => {
  const s = setup({ env: { SUPABASE_URL: 'https://db.test' } });
  s.db.patch('design_templates', 'mug-party', { artwork: '<image href="design-lib:templates/a.webp" x="0" y="0" width="8" height="6"/>' });
  s.db.patch('design_fonts', 'cairo', { source: 'google', file_path: 'design-lib/fonts/x.ttf' }, 'slug');
  s.db.patch('design_areas', AREA, { pic: 'design-lib:products/m.webp', pic_w: 800, pic_h: 600, img_x: 0.1, img_y: 0.2, img_w: 0.5, img_h: 0.4 });
  const d = await s.started(), lib = 'https://db.test/storage/v1/object/public/design-lib/';
  assertEquals(d.config.templates.find((t: any) => t.id === 'mug-party').art.includes(lib + 'templates/a.webp'), true);
  assertEquals([d.config.fonts.find((f: any) => f.id === 'cairo').url, d.config.fonts.find((f: any) => f.id === 'aref-ruqaa').url], [lib + 'fonts/x.ttf', null]);
  assertEquals(d.config.areas[0].pic, { url: lib + 'products/m.webp', w: 800, h: 600, x: 0.1, y: 0.2, bw: 0.5, bh: 0.4, dark: false });
  assertEquals((await s.page({ action: 'look', id: d.id, token: 'x'.repeat(43) })).status, 404);
  assertEquals((await s.page({ action: 'look', id: d.id, token: d.token })).status, 200);
  assertEquals(s.db.row('designs', d.id).viewed_at, NOW);
});
