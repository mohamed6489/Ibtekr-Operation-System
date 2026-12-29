// deno-lint-ignore-file no-explicit-any
// design handler tests (docs/superpowers/plans/2026-12-23-design-editor.md, phase 1 — the link): who may call (our own pages, the store's
// signed calls, nobody else), a design opened by its id and token together, the number that works once, the lock after the order, and the
// same product in Arabic and English. The fake database of ../_test/fakes.ts; no network.
import { assertEquals, assertFalse, assertMatch } from 'jsr:@std/assert@1';
import { handler } from './index.ts';
import { storeSign } from '../_shared/design.js';
import { ENV, NOW, fakeDb } from '../_test/fakes.ts';

const PAGE = 'https://design.ibtekr.club';
const DP = '00000000-0000-4000-8000-0000000dd001', OFF = '00000000-0000-4000-8000-0000000dd002';
const EN = 9001, AR = 9002;

function setup({ env = {}, now = NOW, limit = true, storage = {} }: { env?: Record<string, string | undefined>; now?: string; limit?: boolean; storage?: Record<string, Uint8Array> } = {}) {
  const at = { now };
  // the limit's own answer, for the tests that are about it: a call that is not taken answers 429 (REVIEW items 3 and 21)
  const rate = { allowed: limit };
  const rules: any = {};
  const db: any = fakeDb({
    products: [
      { id: EN, name: 'Magic mug', price: 250, image_url: 'https://shop.test/wp-content/uploads/mug.webp', permalink: 'https://old-host.test/product/magic-mug/', translation_ids: { en: EN, ar: AR } },
      { id: AR, name: 'المج السحري', price: 250, image_url: null, permalink: 'https://old-host.test/ar/product/magic-mug/', translation_ids: { en: EN, ar: AR } },
      { id: 9003, name: 'Not for design', price: 10 },
    ],
    design_products: [{ id: DP, product_id: EN, shape: 'full', active: true }, { id: OFF, product_id: 9003, shape: 'full', active: false }],
  }, {
    rpc: {
      design_page_rules: () => rules,
      design_product_of: ({ p_product }: any) => ([EN, AR].includes(p_product) ? DP : null),
      // the limit's own table: this suite is not about the limit, and a limit that cannot be read now answers 503 (REVIEW 14)
      design_rate_take: () => rate.allowed,
      design_link_take: ({ p_hash, p_kind }: any) => {
        const l = db.row('design_links', p_hash, 'hash');
        // an edit link is good more than once (the SQL: `used_at is null or kind = 'edit'`), a cart link once
        if (!l || l.kind !== p_kind || (l.used_at && l.kind !== 'edit') || l.expires_at <= at.now) return null;
        if (l.kind !== 'edit') db.patch('design_links', p_hash, { used_at: at.now }, 'hash');
        return l.design_id;
      },
      // the sentence that fixes the copy (0331): the version on the screen must be the one that is saved
      design_confirm: ({ p_id, p_hash, p_version, p_notes }: any) => {
        const row = db.row('designs', p_id);
        if (!row || row.token_hash !== p_hash) return { ok: false, reason: 'design' };
        if (row.locked_at) return { ok: false, reason: 'locked' };
        if (Number(row.doc_version) !== Number(p_version)) return { ok: false, reason: 'version', version: row.doc_version };
        db.patch('designs', p_id, { confirmed_version: Number(p_version), confirmed_at: at.now, notes: p_notes ?? [] });
        return { ok: true };
      },
    },
    storage,
  });
  // `storage` is the fake's own files: a test that needs one writes it into this object, and the function removes it from here
  const deps: any = { env: { ...ENV, WOO_URL: 'https://shop.test', DESIGN_TRIAL: '1', ...env }, db, now: () => at.now };
  const send = async (body: unknown, headers: Record<string, string>, method = 'POST') => {
    const res = await handler(new Request('https://fn.test/design', { method, headers: { 'content-type': 'application/json', ...headers }, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }), deps);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, cors: res.headers.get('access-control-allow-origin') };
  };
  const page = (body: unknown, origin = PAGE) => send(body, { origin });
  // every signed call names the site it comes from (the linked store's own address); `site: 'x'` says another one, `site: null` says none
  const store = async (body: any, o: { secret?: string; time?: string; origin?: string; site?: string | null } = {}) => {
    const one = body && typeof body === 'object' ? { site: 'https://shop.test', ...body } : body;
    if (one && typeof one === 'object' && 'site' in o) { if (o.site === null) delete one.site; else one.site = o.site; }
    const raw = JSON.stringify(one), time = o.time ?? String(Math.floor(Date.parse(at.now) / 1000));
    return send(raw, { 'x-ibtekr-time': time, 'x-ibtekr-sign': await storeSign(o.secret ?? ENV.WOO_WEBHOOK_SECRET, time, raw), ...(o.origin ? { origin: o.origin } : {}) });
  };
  return { db, deps, at, rate, rules, files: storage, send, page, store };
}
const token43 = (c: string) => c.repeat(43);
const linkOf = (url: string) => new URL(url).searchParams.get('ibtekr-design');
// the sentence that fixes the copy is ticked before anything reaches the cart (P5, the review's design point 3)
const said = async (page: (b: unknown) => Promise<{ status: number; body: any }>, d: { id: string; token: string }) => {
  const r = await page({ action: 'confirm', id: d.id, token: d.token, version: 0 });
  if (r.status !== 200) throw new Error('confirm ' + r.status);
};

Deno.test('design: only our own pages from a browser, and never a wildcard', async () => {
  const { db, page, send } = setup();
  assertEquals((await page({ action: 'start', product: EN }, 'https://evil.test')), { status: 403, body: { error: 'origin' }, cors: null });
  assertEquals((await send({ action: 'start', product: EN }, {})).status, 403, 'no Origin at all: not a customer’s page');
  assertEquals(db.rows('designs').length, 0);
  const pre = await send(null, { origin: PAGE }, 'OPTIONS');
  assertEquals([pre.status, pre.cors], [204, PAGE]);
  assertEquals((await send(null, { origin: 'https://evil.test' }, 'OPTIONS')).status, 403);
  assertEquals((await send(null, { origin: PAGE }, 'GET')).status, 405);
  assertEquals((await page('{nope')).body, { error: 'bad_json' });
  assertEquals((await page({ action: 'drop' })).body, { error: 'unknown_action' });
  assertEquals((await page('x'.repeat(20_001))).status, 413);
});

Deno.test('design: the trial button starts a design — its token leaves once, and only its print stays', async () => {
  const { db, page } = setup();
  const r = await page({ action: 'start', product: AR, lang: 'ar', variation: '' });
  assertEquals(r.status, 200);
  assertMatch(r.body.token, /^[A-Za-z0-9_-]{43}$/);
  const [d] = db.rows('designs');
  assertEquals([d.id, d.design_product_id, d.lang, d.variation_id], [r.body.id, DP, 'ar', null], 'the Arabic product reaches the same row');
  assertMatch(d.token_hash, /^[0-9a-f]{64}$/);
  assertFalse(JSON.stringify(db.writes()).includes(r.body.token), 'the token itself is never written');
  assertEquals((await page({ action: 'start', product: 9003 })).body, { error: 'product' }, 'a product that is not switched on');
  for (const bad of [0, -1, 'x', null, { id: EN }]) assertEquals((await page({ action: 'start', product: bad })).status, 400);
  assertEquals((await page({ action: 'start', product: EN, variation: 'x' })).status, 400);
  assertEquals((await setup({ env: { DESIGN_TRIAL: undefined } }).page({ action: 'start', product: EN })).body, { error: 'off' }, 'closed anywhere but the trial copy');
});

Deno.test('design: a product with sizes or colours needs one chosen — the answer is the way back to its page', async () => {
  const { db, page } = setup();
  db.patch('products', EN, { type: 'variable' });
  assertEquals(await page({ action: 'start', product: EN, lang: 'en' }), { status: 409, body: { error: 'variation', url: 'https://shop.test/product/magic-mug/' }, cors: PAGE });
  assertEquals((await page({ action: 'start', product: AR, lang: 'ar' })).body.url, 'https://shop.test/ar/product/magic-mug/', 'in the customer’s language');
  assertEquals(db.rows('designs').length, 0);
  assertEquals((await page({ action: 'start', product: EN, variation: '9101' })).status, 200);
  assertEquals(db.rows('designs')[0].variation_id, 9101);
});

Deno.test('design: it opens with its id and its token together, never with one of them', async () => {
  const { page } = setup();
  const a = (await page({ action: 'start', product: EN, lang: 'en' })).body, b = (await page({ action: 'start', product: EN, lang: 'ar' })).body;
  // phase 2 adds what the editor needs to open the design: its print area, its document, the version it saves against, its photos
  // the load carries the page's own configuration with it (REVIEW: the load speed), so the page does not ask for it again
  // `load` no longer builds the configuration (review of p3-fix1, point 17): the page asks for it once, next to the load
  const first = (await page({ action: 'load', id: a.id, token: a.token })).body;
  assertEquals(first, { no: 1001, status: 'draft', locked: false, lang: 'en', variation: null,
    area: null, areas: [], group: null, version: 0, doc: null, photos: {},
    product: { name: 'Magic mug', price: 250, image: 'https://shop.test/wp-content/uploads/mug.webp', url: 'https://shop.test/product/magic-mug/' } });
  assertEquals(Object.keys((await page({ action: 'config', product: EN, lang: 'en' })).body).sort(), ['ai', 'areas', 'fonts', 'limits', 'occasions', 'product', 'rules', 'shape', 'templates', 'turnstile']);
  const ar = (await page({ action: 'load', id: b.id, token: b.token })).body.product;
  assertEquals([ar.name, ar.image, ar.url], ['المج السحري', 'https://shop.test/wp-content/uploads/mug.webp', 'https://shop.test/ar/product/magic-mug/']);
  const gone = { status: 404, body: { error: 'design' }, cors: PAGE };
  for (const bad of [{ id: a.id, token: b.token }, { id: b.id, token: a.token }, { id: a.id, token: token43('x') }, { id: a.id }, { token: a.token }, { id: a.id, token: null }, { id: `${a.id}' or 1=1`, token: a.token }]) {
    assertEquals(await page({ action: 'load', ...bad }), gone, JSON.stringify(bad));
    assertEquals(await page({ action: 'to_cart', ...bad }), gone);
  }
});

Deno.test('design: to the cart and back — the number works once, for ten minutes, and says the product in the customer’s language', async () => {
  const { db, at, page, store } = setup();
  const d = (await page({ action: 'start', product: AR, lang: 'ar', variation: 555 })).body;
  await said(page, d);
  const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
  assertEquals(new URL(url).origin + new URL(url).pathname, 'https://shop.test/ar/product/magic-mug/', 'the linked store, whatever host the mirror names');
  const n = linkOf(url)!;
  assertFalse(n === d.token);
  assertFalse(JSON.stringify(db.writes()).includes(n), 'its print only');
  // one line for a design made once, and the same line in `lines` (P5: the site adds a cart line per entry)
  const taken = (await store({ action: 'cart_take', token: n })).body;
  // one line, its own variant's key, the price the server worked out, and its own way back to it (P5, points 1, 6, 7)
  assertMatch(taken.lines[0].edit, /^https:\/\/design\.ibtekr\.club\/\?edit=[A-Za-z0-9_-]{43}&product=9002&lang=ar$/);
  // the price comes with its own signature, so the store charges what this function worked out and not what a browser sent
  assertMatch(taken.priceSig, /^[0-9a-f]{64}$/);
  const { edit: top, priceSig: topSig, ...rest } = taken;
  assertEquals({ ...rest, lines: taken.lines.map(({ edit, priceSig, ...line }: any) => ({ ...line, edit: typeof edit, priceSig: /^[0-9a-f]{64}$/.test(priceSig) })) },
    // `image`: P7's line picture (the preview the page draws and uploads). This design has none yet, so the line carries null — the field is
    // in the payload because the cart shows the picture when there is one, and a test that left it out would not notice it going missing
    { design: d.id, group: d.id, no: 1001, key: 'v1', lang: 'ar', product: AR, variation: 555, price: 250, label: '', opts: {}, words: [], image: null,
      lines: [{ design: d.id, group: d.id, no: 1001, key: 'v1', lang: 'ar', product: AR, variation: 555, price: 250, label: '', opts: {}, words: [], image: null, edit: 'string', priceSig: true }] });
  assertEquals(db.row('designs', d.id).status, 'in_cart');
  assertEquals((await store({ action: 'cart_take', token: n })).body, { error: 'link' }, 'once');
  // the customer goes back and adds again: a new number, the old state stays
  const again = linkOf((await page({ action: 'to_cart', id: d.id, token: d.token })).body.url)!;
  at.now = new Date(Date.parse(NOW) + 10 * 60_000 + 1000).toISOString();
  assertEquals((await store({ action: 'cart_take', token: again })).status, 404, 'ten minutes and it dies');
  for (const bad of ['', 'x', null, d.token, token43('a')]) assertEquals((await store({ action: 'cart_take', token: bad })).status, 404);
  const alone = setup({ env: { WOO_URL: undefined } });
  const e = (await alone.page({ action: 'start', product: EN })).body;
  await said(alone.page, e);
  assertEquals((await alone.page({ action: 'to_cart', id: e.id, token: e.token })).body, { error: 'not_linked' }, 'no store linked');
  assertEquals(alone.db.rows('design_links').length, 0);
});

Deno.test('design: the store’s calls are signed — a customer, an old call or another secret gets nothing', async () => {
  const { db, page, store, send } = setup();
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  await said(page, d);
  const n = linkOf((await page({ action: 'to_cart', id: d.id, token: d.token })).body.url)!;
  for (const action of ['products', 'cart_take', 'lock']) {
    assertEquals((await page({ action, token: n, designs: [d.id] })).body, { error: 'signature' }, action);
    assertEquals((await store({ action, token: n, designs: [d.id] }, { secret: 'other' })).status, 401);
    assertEquals((await store({ action, token: n, designs: [d.id] }, { time: '1760000000' })).status, 401);
  }
  assertEquals((await send({ action: 'products' }, { 'x-ibtekr-time': '1', 'x-ibtekr-sign': 'a'.repeat(64) })).status, 401);
  assertEquals([db.row('designs', d.id).status, db.row('designs', d.id).locked_at], ['draft', null], 'nothing moved');
  assertEquals((await store({ action: 'cart_take', token: n })).status, 200, 'and the number is still good');
  assertEquals((await store({ action: 'products' })).body, { page: PAGE, btn: { ar: 'ابدأ التصميم', en: 'Start designing' }, ids: [EN, AR] });
  const none = setup({ env: { WOO_WEBHOOK_SECRET: undefined } });
  assertEquals((await none.store({ action: 'products' }, { secret: 'anything' })).status, 401, 'no secret configured: nobody is the store');
});

Deno.test('design: after the order it is locked — no way back to the cart, and a second lock changes nothing', async () => {
  const { db, at, page, store } = setup();
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  await said(page, d);
  const waiting = linkOf((await page({ action: 'to_cart', id: d.id, token: d.token })).body.url)!;
  assertEquals((await store({ action: 'lock', order: 77, designs: [d.id, 'nope', d.id] })).body, { locked: 1 });
  assertEquals(db.row('designs', d.id).locked_at, NOW);
  assertEquals(await page({ action: 'to_cart', id: d.id, token: d.token }), { status: 409, body: { error: 'locked' }, cors: PAGE });
  assertEquals((await store({ action: 'cart_take', token: waiting })).body, { error: 'locked' }, 'nor with a number made before it');
  assertEquals((await page({ action: 'load', id: d.id, token: d.token })).body.locked, true, 'the customer still sees it');
  at.now = new Date(Date.parse(NOW) + 60_000).toISOString();
  assertEquals((await store({ action: 'lock', designs: [d.id] })).body, { locked: 0 });
  assertEquals(db.row('designs', d.id).locked_at, NOW);
  assertEquals((await store({ action: 'lock', designs: [] })).status, 400);
});

Deno.test('design: a failing database answers 500 with no detail', async () => {
  const db = fakeDb({}, { rpc: { design_rate_take: () => true, design_product_of: () => { throw Object.assign(new Error('secret detail'), { code: 'XX000' }); } } });
  const res = await handler(new Request('https://fn.test/design', { method: 'POST', headers: { origin: PAGE }, body: JSON.stringify({ action: 'start', product: 1 }) }), { env: { DESIGN_TRIAL: '1' }, db, now: () => NOW });
  assertEquals([res.status, await res.json()], [500, { error: 'failed' }]);
});

Deno.test('design: a limit that cannot be read answers 503 — it is not «allowed» (REVIEW 14)', async () => {
  const db = fakeDb({}, { rpc: { design_rate_take: () => { throw Object.assign(new Error('column reference "n" is ambiguous'), { code: '42702' }); } } });
  const res = await handler(new Request('https://fn.test/design', { method: 'POST', headers: { origin: PAGE }, body: JSON.stringify({ action: 'start', product: 1 }) }), { env: { DESIGN_TRIAL: '1' }, db, now: () => NOW });
  assertEquals([res.status, await res.json()], [503, { error: 'limit' }], 'a broken limit is not a yes');
});

Deno.test('design: the store’s call names its own site — a copy carrying the same secret does not speak in its name', async () => {
  const { page, store } = setup();
  const d = (await page({ action: 'start', product: EN, lang: 'en' })).body;
  await said(page, d);
  const n = linkOf((await page({ action: 'to_cart', id: d.id, token: d.token })).body.url)!;
  assertEquals((await store({ action: 'products' })).body, { page: PAGE, btn: { ar: 'ابدأ التصميم', en: 'Start designing' }, ids: [EN, AR] }, 'the linked site');
  for (const site of [null, '', 'https://stage.shop.test', 'https://www.shop.test', 'https://shop.test.evil.test', 'https://evil.test/?u=https://shop.test']) {
    for (const action of ['products', 'cart_take', 'lock']) {
      const r = await store({ action, token: n, designs: [d.id] }, { site });
      assertEquals([r.status, r.body], [403, { error: 'site' }], action + ' ' + String(site));
    }
  }
  assertEquals((await store({ action: 'products' }, { site: 'https://stage.shop.test' })).status, 403, 'a signed call still names its own host');
  // the address is inside the signed body: saying another one without signing it again is not a call at all
  const raw = JSON.stringify({ action: 'products', site: 'https://shop.test' }), time = String(Math.floor(Date.parse(NOW) / 1000));
  const sign = await storeSign(ENV.WOO_WEBHOOK_SECRET, time, raw);
  const { send } = setup();
  assertEquals((await send(raw.replace('shop.test', 'stage.shop.test'), { 'x-ibtekr-time': time, 'x-ibtekr-sign': sign })).status, 401);
});

// ---------------------------------------------------------------- the try4 review, items 3, 5 and 6 (P2-try6)
// These three need deno, which the delivery environment did not have: they are written and NOT run here (REPORT/ADDENDUM says
// «مااتجرّبش»).

Deno.test('design: a locked design keeps its photos, and each photo call has its own limit (REVIEW 3)', async () => {
  const { db, page } = setup();
  const d = (await page({ action: 'start', product: EN })).body;
  const asset = '00000000-0000-4000-8000-00000000a001';
  // an open design with no such photo: the row is what is missing, not the lock
  assertEquals((await page({ action: 'photo_remove', id: d.id, token: d.token, asset })).status, 404);
  // the order went through: neither taking a photo away nor putting it back is the customer's any more
  db.patch('designs', d.id, { locked_at: NOW });
  for (const action of ['photo_remove', 'photo_restore']) {
    assertEquals(await page({ action, id: d.id, token: d.token, asset }), { status: 409, body: { error: 'locked' }, cors: PAGE }, action);
  }
  // and the limit: a call that cannot be taken answers 429, not a silent pass
  const over = setup();
  const e = (await over.page({ action: 'start', product: EN })).body;
  over.rate.allowed = false;
  for (const action of ['photo_remove', 'photo_restore']) {
    assertEquals(await over.page({ action, id: e.id, token: e.token, asset }), { status: 429, body: { error: 'rate' }, cors: PAGE }, action + ' over the limit');
  }
});

Deno.test('design: an upload that never finished lets go of its file before its row (REVIEW 5)', async () => {
  const files: Record<string, Uint8Array> = {};
  const { db, page } = setup({ storage: files });
  const d = (await page({ action: 'start', product: EN })).body;
  const path = `${d.id}/unfinished.png`;
  // an upload that started and never said it was done: no width, and older than the three hours it is given
  await db.from('design_assets').insert({ id: '00000000-0000-4000-8000-00000000a005', design_id: d.id, storage_path: path, mime: 'image/png', bytes: 3, kind: 'original', created_at: new Date(Date.parse(NOW) - 4 * 60 * 60_000).toISOString() });
  files[`designs/${path}`] = new Uint8Array([1, 2, 3]);
  assertEquals((await page({ action: 'photo_start', id: d.id, token: d.token, mime: 'image/png', bytes: 3 })).status, 200);
  assertEquals(files[`designs/${path}`], undefined, 'the file of the row that never finished is gone from the bucket');
  assertEquals(db.rows('design_assets').some((a: any) => a.storage_path === path), false, 'and its row is gone too');
});

Deno.test('design: the templates come back in the same order on every call, from their position (REVIEW 6)', async () => {
  const { db, page } = setup();
  // three templates written down out of order on purpose: the answer is the position's order, not the database's own
  for (const [id, position] of [['tpl-c', 2], ['tpl-a', 0], ['tpl-b', 1]] as [string, number][]) {
    await db.from('design_templates').insert({ id, name_ar: id, name_en: id, position });
    await db.from('design_product_templates').insert({ design_product_id: DP, template_id: id, active: true });
  }
  const ids = async () => (await page({ action: 'config', product: EN })).body.templates.map((t: any) => t.id);
  assertEquals(await ids(), ['tpl-a', 'tpl-b', 'tpl-c']);
  assertEquals(await ids(), ['tpl-a', 'tpl-b', 'tpl-c'], 'the same order on the next call');
});

Deno.test('design: the cart refuses a design nobody confirmed, or one that changed after the sentence (P5)', async () => {
  const { db, page, store } = setup();
  const d = (await page({ action: 'start', product: AR, lang: 'ar' })).body;
  // nothing confirmed yet: no way to the cart
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).status, 409);
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).body, { error: 'confirm', version: 0 });
  // the sentence ticked on the version that is saved
  assertEquals((await page({ action: 'confirm', id: d.id, token: d.token, version: 0, notes: [] })).body, { confirmed: 0 });
  const url = (await page({ action: 'to_cart', id: d.id, token: d.token })).body.url;
  assertEquals(new URL(url).pathname, '/ar/product/magic-mug/');
  // a change after the sentence: the cart closes again until the customer reads it once more
  db.patch('designs', d.id, { doc_version: 1 });
  assertEquals((await page({ action: 'to_cart', id: d.id, token: d.token })).body, { error: 'confirm', version: 1 });
  // and the door the site comes through says the same
  assertEquals((await store({ action: 'cart_take', token: 'x'.repeat(43) })).status, 404, 'an unknown token is not a design');
  assertEquals(db.row('designs', d.id).status, 'draft');
});

Deno.test('design: the store is told the button’s words, and no products while the button is off', async () => {
  const s = setup();
  s.rules.btn_ar = 'صمّمه بنفسك';
  const on = (await s.store({ action: 'products' })).body;
  assertEquals([on.ids.length, on.btn], [2, { ar: 'صمّمه بنفسك', en: 'Start designing' }]);
  s.rules.on = false;
  assertEquals((await s.store({ action: 'products' })).body.ids, []);
});
