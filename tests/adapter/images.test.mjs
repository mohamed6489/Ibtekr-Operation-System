import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
import { stubClient, opsOf } from './stub-supabase.mjs';
// images.js (phase 5.4) against a stub IBSupabase: the ai-images bodies (generate / edit / create / probe), the answers and the
// refusals by status, the activity rows (the source, the slot or op, the model, the credits and the ids — never a prompt or a path),
// the buckets (signed URLs, downloads, the member's own deletes), «سجل الصور» from ai_runs, the image settings merged into the row
// «ai», this month's credits, the permissions.
const src = readFileSync(new URL('../../app/js/adapter/images.js', import.meta.url), 'utf8');
const plain = (v) => JSON.parse(JSON.stringify(v));
const SB = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
const ME = '00000000-0000-4000-8000-0000000000b2';
const fail = (status, body) => ({ data: null, error: { context: { status, json: async () => body } } });
function load({ responses = {}, perms = { 'products.add': 'F' }, admin = false, globals = {} } = {}) {
  const stub = stubClient({ responses });
  const logs = []; const events = [];
  const window = { IBSupabase: { client: stub.client }, IBDirectory: { perm: (k) => (admin ? 'F' : perms[k] || 'N'), me: () => ({ id: ME, role_id: admin ? 'admin' : 'ops', status: 'active' }) },
    IBActivity: { log: (action, detail, meta) => { logs.push([action, detail, meta]); return Promise.resolve(); } } };
  const document = { dispatchEvent: (e) => events.push(e.detail) };
  // no Image / canvas / URL here unless a case brings a fake browser (globals) — so the WebP step stays out of the other cases
  runInNewContext(src, { window, document, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }, Promise, Date, Number, String, Array, Object, JSON, Error, Intl, Math, Map, Uint8Array, ...globals });
  return { I: window.IBImages, stub, logs, events };
}
// a fake browser for the WebP step: a canvas whose toBlob writes `type` (image/webp — or image/png, Safari's way), an Image that loads
const browser = (type) => {
  const made = [];
  return { made, globals: {
    document: { dispatchEvent() {}, createElement: (tag) => { assert.equal(tag, 'canvas'); return { width: 0, height: 0, getContext: () => ({ drawImage() {} }), toBlob: (cb, t, q) => { made.push([t, q]); cb({ type, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }); } }; } },
    Image: class { set src(v) { this.naturalWidth = 4; this.naturalHeight = 4; Promise.resolve().then(() => this.onload && this.onload()); } },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
  } };
};
const OK = (extra) => ({ data: { result: 'ok', bucket: 'studio', path: SB + '/gen-0-0-abc.webp', paths: [SB + '/gen-0-0-abc.webp'], credits: 75, model: 'seedream-5-pro', run_id: 7, ...extra }, error: null });

test('generate: a slot (a number or a color) of a batch item, the model and size when given; the answer; logged with the slot, the model and the credits only', async () => {
  const { I, stub, logs } = load({ responses: { 'fn:ai-images': OK() } });
  const r = await I.generate(SB, 0, 0);
  assert.deepEqual(plain(r), { ok: true, result: 'ok', bucket: 'studio', path: SB + '/gen-0-0-abc.webp', paths: [SB + '/gen-0-0-abc.webp'], credits: 75, usd: 0, model: 'seedream-5-pro', runId: 7 });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args, ['ai-images', { body: { action: 'generate', batch_id: SB, index: 0, slot: 0 } }]);
  await I.generate(SB, 2, { color: 'bk' }, { model: 'seedream-5-lite', size: 'custom', width: '900', height: 1200 });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'generate', batch_id: SB, index: 2, slot: 'color:BK', model: 'seedream-5-lite', size: 'custom', width: 900, height: 1200 });
  assert.deepEqual(plain(logs), [['product.ai.image', 'studio · #1 · slot 1 · seedream-5-pro · 75 credits', { entity: 'studio_batches', entity_id: SB }],
    ['product.ai.image', 'studio · #3 · color BK · seedream-5-pro · 75 credits', { entity: 'studio_batches', entity_id: SB }]]);
  assert.ok(!JSON.stringify(logs).includes('gen-0-0'), 'no path in the activity');
});

test('edit: a studio image (its batch, index and path) or a site product (product_id); the op, the words and the options; a refusal logged as such', async () => {
  const { I, stub, logs } = load({ responses: { 'fn:ai-images': OK({ bucket: 'studio', path: SB + '/edit-0-x.webp', paths: [SB + '/edit-0-x.webp'], credits: 40 }) } });
  const r = await I.edit({ batchId: SB, index: 0, path: SB + '/gen-0-0-abc.webp' }, 'instruction', { prompt: 'lighter background' });
  assert.deepEqual([r.ok, r.bucket, r.path, r.credits], [true, 'studio', SB + '/edit-0-x.webp', 40]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'edit', op: 'instruction', prompt: 'lighter background', batch_id: SB, index: 0, path: SB + '/gen-0-0-abc.webp' });
  stub.responses['fn:ai-images'] = { data: { result: 'refused', model: 'seedream-5-pro', credits: 0, run_id: 8 }, error: null };
  const r2 = await I.edit({ productId: '4001' }, 'remove_bg', { options: { bg: 'white' }, model: 'gpt-image-2' });
  assert.deepEqual(plain(r2), { ok: true, result: 'refused', bucket: null, path: null, paths: [], credits: 0, usd: 0, model: 'seedream-5-pro', runId: 8 });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'edit', op: 'remove_bg', model: 'gpt-image-2', options: { bg: 'white' }, product_id: 4001 });
  assert.deepEqual(plain(logs), [['product.ai.image', 'edit · #1 · instruction · seedream-5-pro · 40 credits', { entity: 'studio_batches', entity_id: SB }],
    ['product.ai.image', 'edit · #4001 · remove_bg · seedream-5-pro · refused', { entity: 'products', entity_id: '4001' }]]);
  assert.ok(!JSON.stringify(logs).includes('lighter'), 'no prompt in the activity');
});

test('create (the tool): text or a photo (its preview stays in the page) or a product; count, size and model; the paths; logged with the count', async () => {
  const paths = [ME + '/abc-1.webp', ME + '/abc-2.webp'];
  const { I, stub, logs } = load({ perms: { 'products.edit': 'F' }, responses: { 'fn:ai-images': OK({ bucket: 'ai-images', path: paths[0], paths, credits: 100, model: 'seedream-5-lite' }) } });
  const r = await I.create({ source: 'text', prompt: 'a macrame bag', shape: 'home', size: '1080x1350', count: 2, model: 'seedream-5-lite' });
  assert.deepEqual([r.ok, r.bucket, r.paths, r.credits], [true, 'ai-images', paths, 100]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'create', source: 'text', shape: 'home', prompt: 'a macrame bag', count: 2, model: 'seedream-5-lite', size: '1080x1350' });
  await I.create({ source: 'image', shape: 'studio', image: { media_type: 'image/jpeg', data: 'QUJD', preview: 'data:image/jpeg;base64,QUJD' } });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'create', source: 'image', shape: 'studio', count: 1, image: { media_type: 'image/jpeg', data: 'QUJD' } });
  await I.create({ source: 'image', shape: 'detail', productId: 4001 });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'create', source: 'image', shape: 'detail', count: 1, product_id: 4001 });
  assert.deepEqual(plain(logs[0]), ['product.ai.image', 'tool · text · home · 2 images · seedream-5-lite · 100 credits', { entity: 'products', entity_id: null }]);
  assert.deepEqual(plain(logs[2]), ['product.ai.image', 'tool · image · detail · 2 images · seedream-5-lite · #4001 · 100 credits', { entity: 'products', entity_id: '4001' }]);
  assert.ok(!JSON.stringify(logs).includes('macrame') && !JSON.stringify(logs).includes('QUJD'), 'no prompt or image in the activity');
});

test('WebP (decision 7): a result that is not .webp is downloaded, re-encoded by the canvas (image/webp, 0.85) and handed back as action webp with the run id; the answer carries the new name; a .webp result is left alone; a browser that writes PNG keeps the original', async () => {
  const fn = ({ body }) => (body.action === 'webp' ? { data: { result: 'ok', bucket: body.bucket, path: body.path.replace(/\.png$/, '.webp') }, error: null }
    : { data: { result: 'ok', bucket: 'ai-images', path: ME + '/x-1.png', paths: [ME + '/x-1.png', ME + '/x-2.webp'], credits: 100, model: 'seedream-5-lite', run_id: 9 }, error: null });
  const chrome = browser('image/webp');
  const { I, stub, logs } = load({ globals: chrome.globals, responses: { 'fn:ai-images': fn, 'storage:ai-images:download': { data: { size: 3, type: 'image/png', arrayBuffer: async () => new Uint8Array([9]).buffer }, error: null } } });
  const r = await I.create({ source: 'text', prompt: 'a bag', shape: 'home', count: 2 });
  assert.deepEqual([r.ok, r.path, r.paths], [true, ME + '/x-1.webp', [ME + '/x-1.webp', ME + '/x-2.webp']]);
  const bodies = stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body);
  assert.deepEqual(bodies.map((b) => b.action), ['create', 'webp'], 'one webp call: the .webp result needs none');
  assert.deepEqual(bodies[1], { action: 'webp', bucket: 'ai-images', path: ME + '/x-1.png', run_id: 9, image: { data: 'AQID' } });
  assert.deepEqual(opsOf(stub.calls, 'storage:ai-images'), [{ op: 'download', args: [ME + '/x-1.png'] }]);
  assert.deepEqual(chrome.made, [['image/webp', 0.85]]);
  assert.equal(logs.length, 1, 'the conversion is not an activity row');
  // Safari: the canvas answers PNG → nothing sent, the provider's file stays
  const safari = browser('image/png');
  const s = load({ globals: safari.globals, responses: { 'fn:ai-images': fn, 'storage:ai-images:download': { data: { size: 3, type: 'image/png', arrayBuffer: async () => new Uint8Array([9]).buffer }, error: null } } });
  const r2 = await s.I.create({ source: 'text', prompt: 'a bag', shape: 'home', count: 2 });
  assert.deepEqual([r2.paths, s.stub.calls.filter((c) => c.op === 'invoke').length], [[ME + '/x-1.png', ME + '/x-2.webp'], 1]);
  // the server refusing the WebP (or a download failing) keeps the original too
  const refused = load({ globals: browser('image/webp').globals, responses: { 'fn:ai-images': (opts) => (opts.body.action === 'webp' ? fail(401, {}) : fn(opts)), 'storage:ai-images:download': { data: { size: 3, type: 'image/png', arrayBuffer: async () => new Uint8Array([9]).buffer }, error: null } } });
  assert.deepEqual((await refused.I.create({ source: 'text', prompt: 'a bag', shape: 'home' })).paths, [ME + '/x-1.png', ME + '/x-2.webp']);
});

test('the refusals by status: forbidden, invalid (+ field), missing, ai_cap, busy, not_configured, ai_error, network — nothing logged', async () => {
  const cases = [[401, {}, 'forbidden'], [400, { error: 'bad_request', field: 'slot' }, 'invalid'], [404, {}, 'missing'], [402, { error: 'ai_cap' }, 'ai_cap'],
    [429, { error: 'busy' }, 'busy'], [503, { error: 'not_configured' }, 'not_configured'], [502, { error: 'ai_error' }, 'ai_error'], [500, {}, 'network']];
  for (const [status, body, reason] of cases) {
    const { I, logs } = load({ responses: { 'fn:ai-images': fail(status, body) } });
    const r = await I.generate(SB, 0, 1);
    assert.deepEqual([r.ok, r.reason], [false, reason], String(status));
    assert.equal(logs.length, 0);
    if (status === 400) assert.equal(r.field, 'slot');
  }
  assert.equal((await load().I.create({ source: 'text', prompt: 'x', shape: 'studio' })).reason, 'network');
});

test('probe (the admin): the provider, the shape and the models as the server sent them', async () => {
  const { I } = load({ admin: true, responses: { 'fn:ai-images': { data: { result: 'ok', provider: 'magnific', shape: { credits: 'number' }, models: ['seedream-5-pro'] }, error: null } } });
  assert.deepEqual(plain(await I.probe()), { ok: true, provider: 'magnific', shape: { credits: 'number' }, models: ['seedream-5-pro'] });
});

test('the buckets: a signed URL cached and announced (ib:images), a download, and remove of the member\'s own paths in ai-images only', async () => {
  const { I, stub, events } = load({ responses: { 'storage:studio:createSignedUrl': { data: { signedUrl: 'https://x.supabase.co/sign/a?token=t' }, error: null },
    'storage:ai-images:download': { data: { size: 3, type: 'image/webp' }, error: null }, 'storage:ai-images:remove': { data: [], error: null } } });
  assert.equal(I.imageUrl('studio', SB + '/a.webp'), null, 'null while it loads');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(I.imageUrl('studio', SB + '/a.webp'), 'https://x.supabase.co/sign/a?token=t');
  assert.deepEqual(opsOf(stub.calls, 'storage:studio'), [{ op: 'createSignedUrl', args: [SB + '/a.webp', 3600] }], 'one request for two reads');
  assert.deepEqual(plain(events), [{ url: SB + '/a.webp', bucket: 'studio' }]);
  const d = await I.download('ai-images', ME + '/abc-1.webp');
  assert.deepEqual([d.ok, d.blob.size], [true, 3]);
  assert.deepEqual(plain(await I.remove([ME + '/abc-1.webp', 'other/x.webp'])), { ok: true });
  assert.deepEqual(opsOf(stub.calls, 'storage:ai-images').filter((x) => x.op === 'remove'), [{ op: 'remove', args: [[ME + '/abc-1.webp']] }], 'another member\'s path is never sent');
  assert.deepEqual(plain(await I.remove(['other/x.webp'])), { ok: false, reason: 'forbidden' });
  const missing = load({ responses: { 'storage:ai-images:download': { data: null, error: { message: 'Object not found' } } } });
  assert.deepEqual(plain(await missing.I.download('ai-images', ME + '/gone.webp')), { ok: false, reason: 'missing' });
});

// decision 14 of 2026-12-23-ai-models-live.md (found before the live picture of «سجل الصور», 24 Dec): a path the bucket would not sign
// was asked again at every drawing — the history popup draws again on every ib:images, so a row whose file was gone made a request
// loop (175 requests in 3 seconds for one image on the mock). Now the refusal is kept: «not found» ten minutes (urlGone), any other
// refusal or a dropped request a minute.
test('decision 14 — a refused signed link is not asked again at each drawing: the file gone («not found») waits ten minutes and urlGone says so; any other refusal or a dropped request a minute', async () => {
  let now = Date.parse('2026-12-24T10:00:00Z');
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const GONE = ME + '/gone.webp', BUSY = ME + '/busy.webp', DROP = ME + '/drop.webp', HERE = ME + '/here.webp';
  const { I, stub, events } = load({ globals: { Date: FakeDate }, responses: { 'storage:ai-images:createSignedUrl': ([p]) => {
    if (p === GONE) return { data: null, error: { message: 'Object not found', status: 400, statusCode: '404' } }; // the storage's own words for a deleted file
    if (p === BUSY) return { data: null, error: { message: 'Internal Server Error', status: 500, statusCode: '500' } };
    if (p === DROP) throw new Error('Failed to fetch'); // the request itself dropped
    return { data: { signedUrl: 'https://x.supabase.co/sign/here?token=t' }, error: null };
  } } });
  const signs = (p) => opsOf(stub.calls, 'storage:ai-images').filter((x) => x.op === 'createSignedUrl' && x.args[0] === p).length;
  // a page drawing again at every announcement (the history popup, the products page), n drawings
  const draw = async (n) => { for (let i = 0; i < n; i++) { [GONE, BUSY, DROP, HERE].forEach((p) => I.imageUrl('ai-images', p)); await new Promise((r) => setTimeout(r, 0)); } };
  await draw(10);
  assert.deepEqual([signs(GONE), signs(BUSY), signs(DROP), signs(HERE)], [1, 1, 1, 1], 'one request each for ten drawings — no loop');
  assert.equal(I.imageUrl('ai-images', HERE), 'https://x.supabase.co/sign/here?token=t');
  assert.deepEqual([I.imageUrl('ai-images', GONE), I.imageUrl('ai-images', BUSY), I.imageUrl('ai-images', DROP)], [null, null, null]);
  assert.deepEqual([I.urlGone('ai-images', GONE), I.urlGone('ai-images', BUSY), I.urlGone('ai-images', DROP), I.urlGone('ai-images', HERE), I.urlGone('ai-images', '')], [true, false, false, false, false], 'gone = the storage said «not found»');
  assert.deepEqual(plain(events).map((e) => e.url).sort(), [BUSY, GONE, HERE].sort(), 'each settled sign announced once (a dropped request is not)');
  now += 61 * 1000; await draw(3);
  assert.deepEqual([signs(GONE), signs(BUSY), signs(DROP), signs(HERE)], [1, 2, 2, 1], 'a minute on: the other refusals asked once again, the gone file not');
  now += 10 * 60 * 1000; await draw(3);
  assert.deepEqual([signs(GONE), signs(BUSY), signs(DROP), signs(HERE)], [2, 3, 3, 1], 'ten minutes on: the gone file once again (still gone), a good link still kept');
  assert.equal(I.urlGone('ai-images', GONE), true);
});

test('history: the good image runs from ai_runs, newest first (named columns, no select *), with their bucket and paths', async () => {
  const row = { id: 3, created_at: '2026-10-31T10:00:00Z', created_by: ME, source: 'tool', label: 'Mug', product_id: null, batch_id: null, item_index: null, model: 'seedream-5-pro', credits: 150, cost_usd: '0.300000', output: { bucket: 'ai-images', paths: [ME + '/a-1.webp', ME + '/a-2.webp'] } };
  const { I, stub } = load({ responses: { ai_runs: { data: [row, { ...row, id: 2, source: 'studio', batch_id: SB, item_index: 1, output: null }], error: null } } });
  const r = await I.history(10);
  assert.deepEqual(plain(r.rows[0]), { id: 3, at: '2026-10-31T10:00:00Z', by: ME, source: 'tool', tool: '', label: 'Mug', productId: null, batchId: null, index: null, model: 'seedream-5-pro', credits: 150, cost: 0.3, provider: '', bucket: 'ai-images', paths: [ME + '/a-1.webp', ME + '/a-2.webp'], place: 'tool', platform: '' });
  assert.deepEqual(plain([r.rows[1].batchId, r.rows[1].index, r.rows[1].bucket, r.rows[1].paths, r.rows[1].place]), [SB, 1, 'ai-images', [], 'studio']);
  // decision 13: the images only — the clips of a tool's cap (source «video», no image cap's key in tool) are left out by the query
  assert.deepEqual(opsOf(stub.calls, 'ai_runs').map((c) => [c.op, ...(c.args || [])]), [['select', 'id, created_at, created_by, source, tool, label, product_id, batch_id, item_index, model, credits, cost_usd, output'],
    ['eq', 'action', 'image'], ['eq', 'status', 'ok'], ['or', 'source.is.null,source.neq.video,tool.like.*_img'], ['order', 'created_at', { ascending: false }], ['limit', 10]]);
});

test('history (decision 13): each image\'s place and platform — a run on a tool\'s cap (source «video») by its bucket and its image cap\'s key, a bare «magnific» with no claim on which way, the admin\'s connection test left out', async () => {
  const at = '2026-12-23T21:19:41Z'; const run = (id, x) => ({ id, created_at: at, created_by: ME, label: 'r' + id, product_id: null, batch_id: null, item_index: null, model: null, credits: 1, cost_usd: '0', ...x });
  const rows = [
    run(1, { source: 'video', tool: 'higgsfield_img', model: 'higgsfield-ai-soul-v2-standard', output: { provider: 'higgsfield', bucket: 'ai-images', paths: [ME + '/hf-1.webp'] } }),
    run(2, { source: 'video', tool: 'magnific_img', output: { provider: 'magnific', bucket: 'marketing', paths: ['c1/gen-1.png'] } }),
    run(3, { source: 'video', tool: 'higgsfield_img', output: { provider: 'higgsfield', bucket: 'marketing', paths: ['agents/' + ME + '/chat/a.png'] } }),
    run(4, { source: 'video', tool: 'higgsfield_img', output: { provider: 'higgsfield', bucket: 'studio', paths: [SB + '/s-1.webp'] } }),
    run(5, { source: 'video', tool: 'higgsfield_img', output: { provider: 'higgsfield', bucket: 'imagine', paths: ['looks/l.png'] } }),
    run(6, { source: 'video', tool: 'higgsfield_img', output: { provider: 'higgsfield' } }), // kept before the image had a path: no place
    run(7, { source: 'campaign', tool: null, output: { provider: 'magnific', bucket: 'marketing', paths: ['c1/gen-2.png'] } }), // a test run / before the catalog
    run(8, { source: 'import', tool: null, output: { bucket: 'marketing', paths: ['c1/gen-3.png'] } }),
    run(9, { source: 'tool', tool: null, output: { provider: 'magnific_api', bucket: 'ai-images', paths: [ME + '/m.webp'] } }),
    run(10, { source: 'tool', tool: null, output: { provider: 'openai', bucket: 'imagine', paths: ['looks/o.png'] } }), // «تخيّل»'s room through the tool
    run(11, { source: 'agent', tool: null, output: { provider: 'gemini', bucket: 'marketing', paths: ['agents/' + ME + '/chat/g.png'] } }),
    run(12, { source: 'edit', tool: null, output: { provider: 'magnific', bucket: 'ai-images', paths: [ME + '/e.webp'] } }),
    run(13, { source: 'weird', tool: null, output: null }), // a source this page does not know: no place, never the code
    run(14, { source: 'tool', tool: null, label: 'probe', output: { probe: true, configured: true } }), // «اختبار الاتصال»: no image
    run(15, { source: 'tool', tool: null, model: 'flux-2-klein-4b', output: { provider: 'cloudflare', bucket: 'imagine', paths: ['looks/c.png'] } }), // the free tool's own name, never «—»
  ];
  const { I } = load({ responses: { ai_runs: { data: rows, error: null } } });
  const r = await I.history(30);
  assert.deepEqual(plain(r.rows.map((x) => [x.id, x.place, x.platform])), [
    [1, 'tool', 'higgsfield'], [2, 'campaign', 'magnific'], [3, 'agent', 'higgsfield'], [4, 'studio', 'higgsfield'], [5, 'imagine', 'higgsfield'], [6, '', 'higgsfield'],
    [7, 'campaign', 'magnific_any'], [8, 'import', 'magnific_any'], [9, 'tool', 'magnific_api'], [10, 'imagine', 'openai'], [11, 'agent', 'gemini'], [12, 'edit', 'magnific_any'], [13, '', ''], [15, 'imagine', 'cloudflare']]);
  assert.deepEqual(plain([r.rows[0].tool, r.rows[0].provider, r.rows[0].model, r.rows[5].bucket]), ['higgsfield_img', 'higgsfield', 'higgsfield-ai-soul-v2-standard', 'ai-images']);
});

test('the image caps\' keys end with «_img» — «سجل الصور» keeps a capped image run by it (IBImages.history\'s or), a video tool\'s key never does', () => {
  const fn = readFileSync(new URL('../../supabase/functions/ai-images/index.ts', import.meta.url), 'utf8');
  const m = /const IMG_CAP_KEY: Record<string, string> = \{([^}]*)\}/.exec(fn); assert.ok(m, 'IMG_CAP_KEY is where this test reads it');
  const keys = [...m[1].matchAll(/:\s*'([a-z0-9_]+)'/g)].map((x) => x[1]);
  assert.deepEqual(keys, ['magnific_img', 'higgsfield_img']);
  assert.ok(keys.every((k) => /_img$/.test(k)), 'a new image cap\'s key ends with _img, or its images leave «سجل الصور»');
});

test('can: the studio with products.add, a site edit with products.edit, the tool with either, the settings the admin; credits and the USD estimate', () => {
  assert.deepEqual(plain(load({ perms: { 'products.add': 'F' } }).I.can()), { studio: true, edit: false, tool: true, settings: false });
  assert.deepEqual(plain(load({ perms: { 'products.edit': 'F' } }).I.can()), { studio: false, edit: true, tool: true, settings: false });
  assert.deepEqual(plain(load({ perms: { 'products.add': 'P' } }).I.can()), { studio: false, edit: false, tool: false, settings: false });
  assert.deepEqual(plain(load({ admin: true }).I.can()), { studio: true, edit: true, tool: true, settings: true });
  const { I } = load();
  assert.deepEqual([I.credits('seedream-5-pro', 1), I.credits('seedream-5-lite', 3), I.credits('unknown', 2), I.usd(75), I.DEFAULT_MODEL, I.MAX_COUNT], [75, 150, 150, 0.15, 'seedream-5-pro', 4]);
});

test('settings (decision 3): image_model / image_monthly_credits of the row «ai» with their defaults; saveSettings by the admin, merged into the row (the content keys stay), logged without secrets; estModel follows the read', async () => {
  const row = { data: { model: 'claude-sonnet-5-5', monthly_limit_usd: 20, image_model: 'gpt-image-2', image_monthly_credits: '5000' } };
  const { I, stub, logs } = load({ admin: true, responses: { settings: { data: row, error: null } } });
  assert.deepEqual(plain(await I.settings()), { ok: true, model: 'gpt-image-2', monthlyCredits: 5000, fromRow: ['image_model', 'image_monthly_credits'] });
  assert.equal(I.estModel(), 'gpt-image-2');
  assert.deepEqual(plain(await I.saveSettings({ model: 'dall-e', monthlyCredits: null })), { ok: false, reason: 'invalid', field: 'model' });
  assert.deepEqual(plain(await I.saveSettings({ model: 'seedream-5-pro', monthlyCredits: '12.5' })), { ok: false, reason: 'invalid', field: 'monthlyCredits' });
  assert.deepEqual(plain(await I.saveSettings({ model: 'seedream-5-pro', monthlyCredits: '8000' })), { ok: true });
  assert.deepEqual(opsOf(stub.calls, 'settings').filter((x) => x.op === 'upsert'), [{ op: 'upsert', args: [{ section: 'ai', data: { model: 'claude-sonnet-5-5', monthly_limit_usd: 20, image_model: 'seedream-5-pro', image_monthly_credits: 8000 } }, { onConflict: 'section' }] }]);
  assert.deepEqual(plain(logs), [['product.ai.image.settings', 'seedream-5-pro · 8000 credits', { entity: 'settings', entity_id: 'ai' }]]);
  assert.equal(I.estModel(), 'seedream-5-pro');
  assert.deepEqual(plain(await I.saveSettings({ model: 'gpt-image-2', monthlyCredits: '' })), { ok: true });
  assert.equal(opsOf(stub.calls, 'settings').filter((x) => x.op === 'upsert').at(-1).args[0].data.image_monthly_credits, null);
  const ops = load({ perms: { 'products.add': 'F' } });
  assert.deepEqual(plain(await ops.I.saveSettings({ model: 'gpt-image-2', monthlyCredits: null })), { ok: false, reason: 'forbidden' });
  assert.deepEqual(opsOf(ops.stub.calls, 'settings'), []);
  assert.deepEqual(plain(await load({ responses: { settings: { data: null, error: null } } }).I.settings()), { ok: true, model: 'seedream-5-pro', monthlyCredits: null, fromRow: [] });
});

test('monthCredits: ai_month_credits + this Cairo month\'s image runs by source (cap rows not counted)', async () => {
  const now = new Date().toISOString();
  const { I, stub } = load({ admin: true, responses: { 'rpc:ai_month_credits': { data: 225, error: null },
    ai_runs: { data: [{ source: 'studio', status: 'ok', credits: 75, created_at: now }, { source: 'tool', status: 'ok', credits: '150', created_at: now }, { source: 'tool', status: 'cap', credits: 0, created_at: now },
      { source: 'edit', status: 'ok', credits: 40, created_at: '2020-01-01T00:00:00Z' }], error: null } } });
  assert.deepEqual(plain(await I.monthCredits()), { ok: true, total: 225, usd: 0.45, runs: 2, studio: { runs: 1, credits: 75 }, tool: { runs: 1, credits: 150 }, edit: { runs: 0, credits: 0 } });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'rpc').map((c) => c.args), [['ai_month_credits', null]]);
  assert.deepEqual(opsOf(stub.calls, 'ai_runs').map((x) => x.op), ['select', 'eq', 'gte', 'limit']);
});

test('why: the two faces of not_configured and the provider\'s 402 get their own words; anything else none', () => {
  const { I } = load();
  assert.ok(I.why({ ok: false, reason: 'not_configured', configured: false }).includes('الإعدادات › الربط بالمنصات › Magnific API')) // ش37: the key is set from the settings page now, not Supabase;
  assert.ok(I.why({ ok: false, reason: 'not_configured', configured: true, status: 403 }).includes('(HTTP 403)'));
  assert.ok(I.why({ ok: false, reason: 'ai_error', status: 402 }).includes('402'));
  assert.equal(I.why({ ok: false, reason: 'ai_error', status: null }), '');
  assert.equal(I.why({ ok: true }), '');
});

test('decision 8 — the Magnific import queue: imports() reads the sets still to import (own rows, named columns); importRun(id) → action import, the answer with imported / failed / status, logged with the counts only; 409 → done', async () => {
  const rows = [{ id: 7, created_at: '2026-11-01T06:00:00Z', created_by: ME, source: 'magnific', folder: 'ابتكر', label: 'Cushion set', product_id: 4001, urls: ['https://pikaso.cdnpk.net/a.jpg', 'https://pikaso.cdnpk.net/b.jpg'], status: 'partial', paths: [ME + '/imp-1-1.webp', null], error: null }];
  const { I, stub, logs } = load({ responses: { image_imports: { data: rows, error: null }, 'fn:ai-images': { data: { result: 'ok', bucket: 'ai-images', path: ME + '/imp-1-1.webp', paths: [ME + '/imp-1-1.webp', ME + '/imp-1-2.webp'], credits: 0, model: '', run_id: 12, imported: 2, failed: 0, status: 'ok' }, error: null } } });
  const r = await I.imports();
  assert.deepEqual(plain(r), { ok: true, rows: [{ id: 7, at: '2026-11-01T06:00:00Z', by: ME, source: 'magnific', folder: 'ابتكر', label: 'Cushion set', productId: 4001, count: 2, done: 1, status: 'partial', error: null, target: 'tool', items: 0, batchType: 'Simple', batchId: null }] });
  assert.deepEqual(opsOf(stub.calls, 'image_imports').map((c) => [c.op, ...(c.args || [])]), [['select', 'id, created_at, created_by, source, folder, label, product_id, urls, status, paths, error, target, items, batch_type, batch_id'], ['in', 'status', ['pending', 'partial', 'error']], ['order', 'created_at', { ascending: false }], ['limit', 50]]);
  const out = await I.importRun(7);
  assert.deepEqual(plain(out), { ok: true, result: 'ok', bucket: 'ai-images', path: ME + '/imp-1-1.webp', paths: [ME + '/imp-1-1.webp', ME + '/imp-1-2.webp'], credits: 0, usd: 0, model: '', runId: 12, target: 'tool', batchId: null, items: 0, placed: 0, imported: 2, failed: 0, status: 'ok' });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'import', id: 7 });
  assert.deepEqual(plain(logs.at(-1)), ['product.ai.image', 'import · #7 · tool · 2 images', { entity: 'image_imports', entity_id: '7' }]);
  const done = load({ responses: { 'fn:ai-images': fail(409, { error: 'done' }) } });
  assert.deepEqual([(await done.I.importRun(7)).reason, done.logs.length], ['done', 0]);
});

test('decision 9 — a studio-target set: imports() carries the target, the items count, the type and the batch; importRun answers the batch and skips the WebP step (the studio\'s references stay as they came); logged with the counts only', async () => {
  const BATCH = '0b6f2f5e-1d2c-4a8b-9e3f-000000000009';
  const rows = [{ id: 8, created_at: '2026-11-01T07:00:00Z', created_by: ME, source: 'magnific', folder: 'ابتكر', label: 'دفعة', product_id: null, urls: ['https://pikaso.cdnpk.net/a.jpg'], status: 'pending', paths: null, error: null, target: 'studio', items: [{ nameEn: 'Mug' }, { nameEn: 'Tray' }], batch_type: 'Variable', batch_id: null }];
  const chrome = browser('image/webp');
  const { I, stub, logs } = load({ globals: chrome.globals, responses: { image_imports: { data: rows, error: null }, 'fn:ai-images': { data: { result: 'ok', target: 'studio', bucket: 'studio', batch_id: BATCH, path: BATCH + '/row1-main-x.jpg', paths: [BATCH + '/row1-main-x.jpg'], credits: 0, model: '', run_id: 13, imported: 1, failed: 0, status: 'ok', items: 2 }, error: null } } });
  const r = await I.imports();
  assert.deepEqual(plain(r.rows[0]), { id: 8, at: '2026-11-01T07:00:00Z', by: ME, source: 'magnific', folder: 'ابتكر', label: 'دفعة', productId: null, count: 1, done: 0, status: 'pending', error: null, target: 'studio', items: 2, batchType: 'Variable', batchId: null });
  const out = await I.importRun(8);
  assert.deepEqual([out.ok, out.target, out.batchId, out.items, out.imported, out.paths, chrome.made.length], [true, 'studio', BATCH, 2, 1, [BATCH + '/row1-main-x.jpg'], 0]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body.action), ['import'], 'no webp call for a studio set');
  assert.deepEqual(plain(logs.at(-1)), ['product.ai.image', 'import · #8 · studio · 1 images · 2 items', { entity: 'studio_batches', entity_id: BATCH }]);
});

test('decision 10 — share(batchId) sends the batch to the server (logged with the counts only); shares(batchId) reads the rows by batch with the pending / sent counts; a batch-target import answers the batch and the placed count and skips the WebP step', async () => {
  const BATCH = '0b6f2f5e-1d2c-4a8b-9e3f-000000000009';
  const rows = [{ id: 1, item_index: 0, name: 'Mug.jpg', path: BATCH + '/row1-main-a.jpg', status: 'sent', creation_ref: 'AbC', created_at: '2026-11-01T07:00:00Z', sent_at: '2026-11-01T07:30:00Z' }, { id: 2, item_index: 1, name: 'Tray.jpg', path: BATCH + '/row2-main-a.jpg', status: 'pending', creation_ref: null, created_at: '2026-11-01T07:00:00Z', sent_at: null }];
  const chrome = browser('image/webp');
  const { I, stub, logs } = load({ globals: chrome.globals, responses: { image_shares: { data: rows, error: null }, 'fn:ai-images': ({ body }) => (body.action === 'share' ? { data: { result: 'ok', batch_id: BATCH, shared: 2, skipped: 1 }, error: null }
    : { data: { result: 'ok', target: 'batch', bucket: 'studio', batch_id: BATCH, path: BATCH + '/gen-0-imp-x-1.jpg', paths: [BATCH + '/gen-0-imp-x-1.jpg'], credits: 0, model: '', run_id: 14, imported: 1, failed: 0, status: 'ok', placed: 1 }, error: null }) } });
  assert.deepEqual(plain(await I.share(BATCH)), { ok: true, shared: 2, skipped: 1 });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'share', batch_id: BATCH });
  assert.deepEqual(plain(logs.at(-1)), ['product.ai.image', 'share · 2 photos · 1 skipped', { entity: 'studio_batches', entity_id: BATCH }]);
  const sh = await I.shares(BATCH);
  assert.deepEqual([sh.ok, sh.pending, sh.sent, sh.failed, sh.rows.map((x) => [x.index, x.name, x.status, x.ref])], [true, 1, 1, 0, [[0, 'Mug.jpg', 'sent', 'AbC'], [1, 'Tray.jpg', 'pending', null]]]);
  assert.deepEqual(opsOf(stub.calls, 'image_shares').map((c) => [c.op, ...(c.args || [])]), [['select', 'id, item_index, name, path, status, creation_ref, created_at, sent_at'], ['eq', 'batch_id', BATCH], ['order', 'created_at', { ascending: false }], ['limit', 500]]);
  const out = await I.importRun(9);
  assert.deepEqual([out.target, out.batchId, out.placed, out.paths, chrome.made.length], ['batch', BATCH, 1, [BATCH + '/gen-0-imp-x-1.jpg'], 0]);
  assert.deepEqual(plain(logs.at(-1)), ['product.ai.image', 'import · #9 · batch · 1 images · 1 placed', { entity: 'studio_batches', entity_id: BATCH }]);
});

test('decision 11 — the bridge: status (a member sees linked only), link (the admin; the url; logged), callback (the code + state; the account logged), unlink, upload (counts; not_linked told apart) and fetch (counts; logged without links)', async () => {
  const { I, stub, logs } = load({ responses: { 'fn:ai-images': { data: { result: 'ok', linked: false, project: 'f3b8e918-1fac-49a7-9196-8d22ca637a8e' }, error: null } } });
  assert.deepEqual(plain(await I.bridgeStatus()), { ok: true, linked: false, account: null, configured: true, redirect: null, project: 'f3b8e918-1fac-49a7-9196-8d22ca637a8e' });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'bridge_status' });
  assert.deepEqual(plain(await I.bridgeLink()), { ok: false, reason: 'forbidden' }, 'a member never asks for the sign-in link');
  assert.deepEqual(plain(await I.bridgeUnlink()), { ok: false, reason: 'forbidden' });
  stub.responses['fn:ai-images'] = fail(503, { error: 'not_linked', status: null, detail: null });
  const up = await I.bridgeUpload(SB);
  assert.deepEqual([up.ok, up.reason, I.why(up).includes('مش مربوط')], [false, 'not_linked', true]);
  stub.responses['fn:ai-images'] = { data: { result: 'ok', batch_id: SB, uploaded: 2, failed: 1, skipped: 0, stopped: null }, error: null };
  assert.deepEqual(plain(await I.bridgeUpload(SB, [0, 1, 2])), { ok: true, uploaded: 2, failed: 1, skipped: 0, stopped: null });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'bridge_upload', batch_id: SB, indexes: [0, 1, 2] });
  stub.responses['fn:ai-images'] = { data: { result: 'ok', target: 'batch', batch_id: SB, paths: [SB + '/gen-0-imp-x-1.png'], found: 4, placed: 3, unmatched: 1, imported: 3, failed: 0, status: 'ok', import_id: 9 }, error: null };
  assert.deepEqual(plain(await I.bridgeFetch(SB)), { ok: true, found: 4, placed: 3, unmatched: 1, imported: 3, failed: 0, status: 'ok', importId: 9 });
  assert.deepEqual(plain(logs), [['product.ai.image', 'bridge upload · 2 photos · 1 failed', { entity: 'studio_batches', entity_id: SB }], ['product.ai.image', 'bridge fetch · 4 found · 3 placed · 1 unmatched', { entity: 'studio_batches', entity_id: SB }]]);
  assert.ok(!JSON.stringify(logs).includes('gen-0-imp'), 'no path in the activity');
  // the admin: the link, the callback and the unlink
  const A = load({ admin: true, responses: { 'fn:ai-images': { data: { result: 'ok', url: 'https://auth.magnific.com/realms/mcp/auth?state=s1' }, error: null } } });
  assert.deepEqual(plain(await A.I.bridgeLink()), { ok: true, url: 'https://auth.magnific.com/realms/mcp/auth?state=s1' });
  A.stub.responses['fn:ai-images'] = { data: { result: 'ok', url: 'javascript:alert(1)' }, error: null };
  assert.deepEqual(plain(await A.I.bridgeLink()), { ok: false, reason: 'network' }, 'only an https link is followed');
  A.stub.responses['fn:ai-images'] = { data: { result: 'ok', linked: true, account: 'owner@ibtekr.club' }, error: null };
  assert.deepEqual(plain(await A.I.bridgeCallback('code-1', 'state-1')), { ok: true, linked: true, account: 'owner@ibtekr.club' });
  assert.deepEqual(A.stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'bridge_callback', code: 'code-1', state: 'state-1' });
  A.stub.responses['fn:ai-images'] = fail(400, { error: 'refused', status: 400, detail: 'invalid_grant' });
  assert.equal((await A.I.bridgeCallback('code-1', 'state-1')).reason, 'refused');
  A.stub.responses['fn:ai-images'] = { data: { result: 'ok', linked: false }, error: null };
  assert.deepEqual(plain(await A.I.bridgeUnlink()), { ok: true, linked: false });
  assert.deepEqual(plain(A.logs), [['product.ai.bridge.link', 'start', { entity: 'settings', entity_id: 'magnific' }], ['product.ai.bridge.link', 'linked · owner@ibtekr.club', { entity: 'settings', entity_id: 'magnific' }], ['product.ai.bridge.link', 'unlinked', { entity: 'settings', entity_id: 'magnific' }]]);
  assert.ok(!JSON.stringify(A.logs).includes('code-1') && !JSON.stringify(A.logs).includes('state-1'), 'no code or state in the activity');
});

test('decision 12 — shotCategories / shotPrompts (reads), promptsSync (the admin; logged with counts), bridgeFlow (the url and counts; nothing_sent told apart; logged without links)', async () => {
  const rows = [{ id: 1, category: 'كرسي', shot: 1, name: 'كرسي 1 — تركيز على المنتج', prompt: 'P1', negative: null, model: 'imagen-nano-banana-2', aspect: '3:4', resolution: '1k', updated_at: 't' }, { id: 2, category: 'كرسي', shot: 2, name: 'n2', prompt: 'P2', negative: 'people', model: null, aspect: null, resolution: null, updated_at: 't' }, { id: 3, category: 'مرآة', shot: 1, name: 'm1', prompt: 'M1', negative: null, model: null, aspect: null, resolution: null, updated_at: 't' }];
  const { I, stub, logs } = load({ responses: { shot_prompts: { data: rows, error: null }, 'fn:ai-images': { data: { result: 'ok', batch_id: SB, url: 'https://www.magnific.com/app/spaces/a3', space_id: 'a3', page_id: 'page-1', photos: 2, category: 'كرسي', prompts: 3 }, error: null } } });
  assert.deepEqual(plain(await I.shotCategories()), { ok: true, rows: [{ category: 'كرسي', shots: 2 }, { category: 'مرآة', shots: 1 }] });
  const one = await I.shotPrompts('كرسي');
  assert.deepEqual(plain(one.rows.map((r) => [r.shot, r.prompt, r.negative, r.model])), [[1, 'P1', '', 'imagen-nano-banana-2'], [2, 'P2', 'people', ''], [1, 'M1', '', '']], 'the stub answers every row; the server filters by category');
  assert.deepEqual(stub.calls.filter((c) => c.op === 'eq').at(-1).args, ['category', 'كرسي']);
  assert.deepEqual(plain(await I.promptsSync()), { ok: false, reason: 'forbidden' }, 'a member never syncs');
  assert.deepEqual(plain(await I.bridgeFlow(SB, 'كرسي')), { ok: true, url: 'https://www.magnific.com/app/spaces/a3', photos: 2, prompts: 3, category: 'كرسي', pageId: 'page-1' });
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body, { action: 'bridge_flow', batch_id: SB, category: 'كرسي' });
  stub.responses['fn:ai-images'] = fail(409, { error: 'nothing_sent' });
  assert.equal((await I.bridgeFlow(SB, 'كرسي')).reason, 'nothing_sent');
  assert.deepEqual(plain(logs), [['product.ai.image', 'bridge flow · كرسي · 2 photos · 3 prompts', { entity: 'studio_batches', entity_id: SB }]]);
  const A = load({ admin: true, responses: { 'fn:ai-images': { data: { result: 'ok', template_space: 'a24c0027-cdcc-461c-bc94-74a2a275c599', categories: 38, rows: 112 }, error: null } } });
  assert.deepEqual(plain(await A.I.promptsSync('')), { ok: true, categories: 38, rows: 112, templateSpace: 'a24c0027-cdcc-461c-bc94-74a2a275c599' });
  assert.deepEqual(plain(A.stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body), { action: 'bridge_prompts_sync' }, 'no template id → the server\'s default');
  await A.I.promptsSync('b24c0027-cdcc-461c-bc94-74a2a275c599');
  assert.equal(A.stub.calls.filter((c) => c.op === 'invoke').at(-1).args[1].body.template_space, 'b24c0027-cdcc-461c-bc94-74a2a275c599');
  assert.deepEqual(plain(A.logs)[0], ['product.ai.bridge.prompts', '38 categories · 112 prompts', { entity: 'settings', entity_id: 'magnific' }]);
});

// Safwat 22 Dec (2026-12-22-category-ai.md decision 4): a category's image — shape category, square — is framed 800×800 by the WebP step,
// never cropped to the products' 7:8
test('category-ai: create with shape category keeps the image square (frameOf with SQUARE → 800×800); the other shapes stay 700×800', async () => {
  assert.deepEqual(plain(runInNewContext(src + ';window.IBImages.frameOf(1080, 1080, window.IBImages.SQUARE)', { window: {}, document: {}, Promise, Date, Number, String, Array, Object, JSON, Error, Intl, Math, Map, Uint8Array })), { sx: 0, sy: 0, sw: 1080, sh: 1080, w: 800, h: 800 });
  const sizes = [];
  const chrome = browser('image/webp');
  const make = chrome.globals.document.createElement; chrome.globals.document.createElement = (tag) => { const cv = make(tag); sizes.push(cv); return cv; };
  const fn = ({ body }) => (body.action === 'webp' ? { data: { result: 'ok', bucket: body.bucket, path: body.path.replace(/\.png$/, '.webp') }, error: null }
    : { data: { result: 'ok', bucket: 'ai-images', path: ME + '/c-1.png', paths: [ME + '/c-1.png'], credits: 20, model: 'gemini-2-5-flash', run_id: 3 }, error: null });
  const { I, stub } = load({ globals: chrome.globals, responses: { 'fn:ai-images': fn, 'storage:ai-images:download': { data: { size: 3, type: 'image/png', arrayBuffer: async () => new Uint8Array([9]).buffer }, error: null } } });
  const r = await I.create({ source: 'text', shape: 'category', prompt: 'wicker lamps', size: '1080x1080', count: 1, model: 'gemini-2-5-flash' });
  assert.deepEqual([r.ok, r.paths], [true, [ME + '/c-1.webp']]);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke').map((c) => c.args[1].body.action), ['create', 'webp']);
  assert.deepEqual(stub.calls.filter((c) => c.op === 'invoke')[0].args[1].body, { action: 'create', source: 'text', shape: 'category', prompt: 'wicker lamps', count: 1, model: 'gemini-2-5-flash', size: '1080x1080' });
  assert.deepEqual(sizes.map((c) => [c.width, c.height]), [[800, 800]], 'square, not 7:8');
  sizes.length = 0;
  await I.create({ source: 'text', shape: 'home', prompt: 'a bag' });
  assert.deepEqual(sizes.map((c) => [c.width, c.height]), [[700, 800]]);
});

// 2026-12-23-ai-models-live.md decision 12 (the live test of 23 Dec): the linked account's credits all spent — 402 credits_low read as its
// own reason and words (not the images' cap); it and Magnific API's 402 mark «رصيده خلص» on the kept list at once and tell the pickers
// (ib:images { low }); another refusal marks nothing
test('decision 12: credits_low is its own reason and words; it and the API key\'s 402 mark the platform low on the kept list and tell the pickers', async () => {
  let answer = { data: { result: 'ok', linked: ['magnific', 'higgsfield', 'magnific_api'], low: [], paused: {}, news: {} }, error: null };
  const fn = ({ body }) => (body.action === 'image_tools' ? answer : body.tool === 'magnific' ? fail(402, { error: 'credits_low', provider: 'magnific' })
    : body.tool === 'magnific_api' ? fail(502, { error: 'ai_error', provider: 'magnific_api', status: 402 }) : fail(502, { error: 'mcp_error', provider: 'higgsfield' }));
  const { I, events } = load({ responses: { 'fn:ai-images': fn } });
  assert.deepEqual(plain((await I.tools()).low), []);
  const r = await I.create({ source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific', model: 'flux', count: 1 });
  assert.deepEqual([r.ok, r.reason, r.provider], [false, 'credits_low', 'magnific']);
  assert.ok(I.why(r).includes('رصيد كريدت حساب Magnific خلص'), I.why(r));
  assert.ok(!I.why(r).includes('سقف'), 'never the images\' cap');
  assert.deepEqual(plain((await I.tools()).low), ['magnific'], 'the kept list says it now — no new read');
  assert.deepEqual(plain(events.filter((e) => e && e.low).map((e) => e.low)), ['magnific']);
  await I.create({ source: 'text', shape: 'home', prompt: 'a bag', tool: 'magnific_api', model: 'seedream-5-lite', count: 1 });
  assert.deepEqual(plain((await I.tools()).low), ['magnific', 'magnific_api']);
  await I.create({ source: 'text', shape: 'home', prompt: 'a bag', tool: 'higgsfield', model: 'x', count: 1 });
  assert.deepEqual(plain(events.filter((e) => e && e.low).map((e) => e.low)), ['magnific', 'magnific_api'], 'another refusal marks nothing');
  answer = { data: { result: 'ok', linked: ['magnific'], low: [], paused: {}, news: {} }, error: null };
  assert.deepEqual(plain((await I.tools({ fresh: true })).low), [], 'the server\'s next list is the word');
});

// 2026-12-23-imagine.md decision 37: Cloudflare is free by a share of the day — used up is no account to charge: its own words, and the hour
// it comes back (00:00 UTC) on Cairo's clock, winter and summer
test('decision 37: beside its name in the pickers the free one\'s share of the day is used up — never «رصيده», which asks for a charge', () => {
  const { I } = load({ responses: {} });
  assert.equal(I.lowWord('cloudflare'), 'نصيبه النهارده خلص');
  for (const id of ['magnific', 'magnific_api', 'higgsfield', 'openai', 'gemini']) assert.equal(I.lowWord(id), 'رصيده خلص', id);
});
test('decision 37: Cloudflare\'s free share of the day used up is said as that, with the hour it comes back in Cairo — and marks Cloudflare, not Magnific', async () => {
  const at = async (iso) => {
    const now = Date.parse(iso); class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
    const fn = ({ body }) => (body.action === 'image_tools' ? { data: { result: 'ok', linked: ['cloudflare', 'magnific'], low: [], paused: {}, news: {} }, error: null } : fail(402, { error: 'credits_low', provider: 'cloudflare' }));
    const { I, events } = load({ responses: { 'fn:ai-images': fn }, globals: { Date: Clock } }); await I.tools();
    const r = await I.create({ source: 'text', shape: 'home', prompt: 'a bag', tool: 'cloudflare', model: 'flux-2-klein-4b', count: 1 });
    assert.deepEqual([r.ok, r.reason, r.provider], [false, 'credits_low', 'cloudflare']);
    assert.deepEqual(plain((await I.tools()).low), ['cloudflare']); assert.deepEqual(plain(events.filter((e) => e && e.low).map((e) => e.low)), ['cloudflare']);
    return I.why(r);
  };
  const winter = await at('2026-12-29T21:40:00Z'); // 11:40 in the evening in Cairo
  assert.ok(winter.startsWith('نصيب Cloudflare المجاني النهارده خلص — بيتجدد لوحده الساعة ٢ ص'), winter); assert.ok(!/Magnific|كريدت|اشحن/.test(winter), winter);
  assert.ok((await at('2026-12-30T00:00:00Z')).includes('الساعة ٢ ص'), 'the very moment it comes back: the next one');
  assert.ok((await at('2026-07-10T09:00:00Z')).includes('الساعة ٣ ص'), 'an hour later on the summer clock');
});
