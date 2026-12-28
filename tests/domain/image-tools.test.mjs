import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// phase ي2 / ي3 (Safwat 6 Dec — «نفس المنطق بتاع الفيديوهات يتطبق علي فلو توليد البوستات و توليد الكاروسيل»): one catalog for the
// page and the server — the post and carousel types, the tools in his order, every Higgsfield image workflow of its docs, the quality
// nearest to 2k, the ratio nearest to the piece's size, a panorama's wide ratio, Magnific's live list normalized, the admin's default.
const page = new URL('../../app/js/pages/image-tools.js', import.meta.url); const server = new URL('../../supabase/functions/_shared/image-tools.js', import.meta.url);
const load = () => { const G = {}; G.globalThis = G; runInNewContext(readFileSync(page, 'utf8'), G); return G.IBImageTools; };
const I = load();
const J = (x) => JSON.parse(JSON.stringify(x));
const REF = JSON.parse(readFileSync(new URL('../../docs/superpowers/reference/higgsfield-image-models.json', import.meta.url), 'utf8'));

test('the page\'s file and the server\'s are the same, byte for byte', () => {
  assert.equal(readFileSync(page, 'utf8'), readFileSync(server, 'utf8'));
});

test('the types are his answers: a post «صورة فقط» (27 Dec — was «بمراجع») · «تصميم بكلام»; a carousel «سلايدات متصلة» · «سلايدات منفصلة» · «بانوراما متقسمة»', () => {
  assert.deepEqual(J(I.TYPES.post.map((t) => [t.id, t.name])), [['ref', 'صورة فقط'], ['text', 'تصميم بكلام']]);
  assert.deepEqual(J(I.TYPES.carousel.map((t) => [t.id, t.name])), [['chain', 'سلايدات متصلة'], ['apart', 'سلايدات منفصلة'], ['pano', 'بانوراما متقسمة']]);
  assert.equal(I.typeOf('post', 'nope'), 'text'); assert.equal(I.typeOf('carousel', 'nope'), 'chain'); assert.equal(I.typeOf('carousel', 'pano'), 'pano'); // 27 Dec: a post with no type = «تصميم بكلام» (its words optional)
});

test('the tools in his order — Magnific on the account, the Space free, Higgsfield, Magnific API (2026-12-23-ai-models-live.md decision 3), Cloudflare (0321: the free engine), OpenAI, Gemini — each with its unit and account', () => {
  assert.deepEqual(J(I.TOOLS.map((t) => [t.id, t.unit, t.link])), [['magnific', 'credits', 'magnific'], ['space', 'free', 'magnific'], ['higgsfield', 'usd', 'higgsfield'], ['magnific_api', 'credits', 'magnific_api'], ['cloudflare', 'free', 'cloudflare'], ['openai', 'usd', 'openai'], ['gemini', 'usd', 'gemini']]);
  for (const t of I.TOOLS) { const ids = t.models.map((m) => m.id); assert.equal(new Set(ids).size, ids.length, t.id + ': no id twice'); }
  // the fixed prices are the direct APIs' (Magnific and Higgsfield price themselves before «ولّد»)
  // 0321: Cloudflare is priced 0 on purpose — its ceiling is the account's 10,000 free neurons a day, not a dollar
  for (const t of I.TOOLS) for (const m of t.models) assert.equal(m.usd != null, t.id === 'openai' || t.id === 'gemini' || t.id === 'cloudflare', t.id + ' ' + m.id);
});

test('the direct tools (OpenAI, Gemini): the catalog, the server\'s lists and prices, the provider\'s own list and the settings page say the same models', async () => {
  const { IMAGE_PROVIDERS, IMAGE_USD } = await import('../../supabase/functions/_shared/ai-providers.js');
  const text = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8'); const list = (src, re) => re.exec(src)[1].match(/'([^']+)'/g).map((x) => x.slice(1, -1));
  const own = { openai: list(text('supabase/functions/ai-images/providers/openai-image.ts'), /OPENAI_IMAGE_MODELS = \[([^\]]+)\]/), gemini: list(text('supabase/functions/ai-images/providers/gemini-image.ts'), /GEMINI_IMAGE_MODELS = \[([^\]]+)\]/) };
  const routing = text('app/js/pages/ai-routing.js');
  for (const t of ['openai', 'gemini']) {
    const m = I.tool(t).models; assert.deepEqual(J(m.map((x) => x.id)), IMAGE_PROVIDERS[t].models, t); assert.deepEqual(own[t], IMAGE_PROVIDERS[t].models, t);
    for (const x of m) { assert.equal(x.usd, IMAGE_USD[x.id], x.id); assert.ok(routing.includes("'" + x.id + "'"), x.id + ' in the settings page\'s list'); }
  }
  assert.equal(I.tool('gemini').models.slice().sort((a, b) => a.usd - b.usd)[0].id, 'gemini-nano-banana-3'); // what «تخيّل» starts a shopper's tool with (pictures.js): the cheapest
});

test('Higgsfield: every image workflow of its docs (docs/superpowers/reference/higgsfield-image-models.json) with its ratios, resolutions and reference field', () => {
  const H = I.tool('higgsfield').models;
  assert.deepEqual(J(H.map((m) => m.id).sort()), REF.models.map((m) => m.id).sort());
  for (const r of REF.models) {
    const m = H.find((x) => x.id === r.id);
    assert.deepEqual(J(m.ratios), (r.aspect_ratio || []).filter((x) => x !== 'auto'), r.id + ' ratios ("auto" left out: the server always sends the piece\'s own)');
    assert.deepEqual(J(m.res), r.resolution || [], r.id + ' resolutions');
    assert.equal(m.hf.img || null, r.image ? r.image.field : null, r.id + ' its reference field');
    assert.equal(m.refs, r.image ? r.image.max : 0, r.id + ' how many references');
  }
});

test('a type\'s models: «بمراجع» / «متصلة» the ones that take references, «تصميم بكلام» the ones good at words, a panorama a wide ratio (the Space always)', () => {
  for (const t of I.TOOLS) {
    for (const m of I.modelsFor(t.id, 'ref')) assert.ok(m.refs > 0, t.id + ' ' + m.id);
    for (const m of I.modelsFor(t.id, 'chain')) assert.ok(m.refs > 0, t.id + ' ' + m.id);
    for (const m of I.modelsFor(t.id, 'text')) assert.ok(m.text, t.id + ' ' + m.id);
    for (const m of I.modelsFor(t.id, 'pano')) assert.ok(t.id === 'space' || m.wide || m.ratios.some((r) => I.ratioNum(r) >= 2), t.id + ' ' + m.id);
  }
  assert.deepEqual(J(I.modelsFor('openai', 'pano')), []); // 3:2 at most — no panorama
  assert.ok(I.modelsFor('space', 'pano').length === 1);
  assert.deepEqual(J(I.toolTypes('openai', 'carousel')), ['chain', 'apart']);
});

test('the quality nearest to 2k (his default), the ratio nearest to the piece\'s size, a panorama\'s ratio for the cover and its slides', () => {
  assert.equal(I.resOf('higgsfield', 'higgsfield-ai/soul/standard'), '1080p');
  assert.equal(I.resOf('openai', 'gpt-image-2'), null); // none of its own
  const nb = I.tool('magnific').models[0];
  assert.equal(I.resOf('magnific', nb.id), nb.res.includes('2k') ? '2k' : I.resOf('magnific', nb.id));
  assert.equal(I.ratioOf('magnific', nb.id, '1080x1350'), '4:5');
  assert.equal(I.ratioOf('openai', 'gpt-image-2', '1080x1350'), '2:3');
  assert.equal(I.ratioOf('magnific', nb.id, '1080x1920'), '9:16');
  assert.equal(I.panoRatio('magnific', nb.id, '1080x1080', 5), '4:1'); // 5 squares → the nearest wide one it makes
  assert.equal(I.panoRatio('openai', 'gpt-image-2', '1080x1350', 4), null);
});

test('Magnific\'s live list: the private / unavailable / not text-to-image left out, references and words read, the recommended first, the replaced last', () => {
  const X = load();
  const n = X.setLive('magnific', [
    { slug: 'old-one', name: 'Old', tool: 'text-to-image', replacedBy: 'new-one', aspectRatios: ['1:1'], resolutions: ['1k'] },
    { slug: 'new-one', name: 'New', tool: 'text-to-image', supportsReferences: true, referenceTypes: ['image'], aspectRatios: ['1:1', '4:5', '21:9'], resolutions: ['1k', '2k', '4k'], agentRecommendation: { tier: 'sota', rank: 1, useFor: ['typography', 'product_visual'] } },
    { slug: 'hidden', private: true, tool: 'text-to-image' }, { slug: 'off', available: false, tool: 'text-to-image' }, { slug: 'vid', tool: 'image-to-video' }, { slug: 'auto', tool: 'text-to-image' },
    { slug: 'Bad Slug', tool: 'text-to-image' }]);
  assert.equal(n, 2);
  const L = X.modelsOf('magnific'); assert.deepEqual(J(L.map((m) => m.id)), ['new-one', 'old-one']);
  assert.deepEqual(J(L[0]), J({ id: 'new-one', name: 'New', note: 'كلام · منتجات', refs: 12, res: ['1k', '2k', '4k'], quality: [], ratios: ['1:1', '4:5', '21:9'], text: true, usd: null, rank: 1, old: false }));
  assert.equal(X.live('magnific'), true); assert.equal(X.setLive('magnific', []), 0); assert.equal(X.modelsOf('magnific')[0].id, 'new-one'); // an empty list keeps the last
  assert.equal(X.setLive('higgsfield', [{ slug: 'x', tool: 'text-to-image' }]), 0); // Magnific's only
});

test('the admin\'s default read against the catalog, and a piece\'s pick: its own tool, else its media type\'s, else none (an old campaign)', () => {
  assert.deepEqual(J(I.defaultOf({ post: { type: 'text', tool: 'openai', model: 'gpt-image-2', res: '4k' } }, 'post')), { type: 'text', tool: 'openai', model: 'gpt-image-2', res: null });
  assert.equal(I.defaultOf({ post: { tool: 'nope' } }, 'post'), null);
  assert.equal(I.defaultOf({ carousel: { type: 'pano', tool: 'openai' } }, 'carousel'), null); // OpenAI makes no panorama
  const md = { tool: 'magnific', model: I.tool('magnific').models[0].id, res: '2k', type: 'ref' };
  assert.deepEqual(J(I.pickOf({}, md)), { tool: 'magnific', model: md.model, res: '2k', type: 'ref' });
  assert.deepEqual(J(I.pickOf({ tool: 'gemini', model: 'gemini-2.5-flash-image' }, md)), { tool: 'gemini', model: 'gemini-2.5-flash-image', res: '2k', type: 'ref' });
  assert.equal(I.pickOf({ model: 'x' }, { model: 'imagen-nano-banana-2' }), null);
});

// Safwat 12 Dec (the flows' test on the live site — «اي مشكلة تظهر ف اي فلو صلحها»): a campaign opened on «المراجعة» before Magnific's
// live list landed named — and «تعديل» priced — the seed's first model, not the one picked. The pick is the model picked, in or out of
// the list: before the list lands, and gone from it (the server then refuses it — 409 model_gone — never another model)
test('a piece\'s pick keeps the model picked — before the live list lands, in it, and gone from it; never the list\'s first in its place', () => {
  const X = load();
  const md = (model) => ({ tool: 'magnific', model, res: '2k', type: 'ref' });
  assert.equal(X.pickOf({}, md('imagen-nano-banana-9')).model, 'imagen-nano-banana-9'); // before the list: kept, not the seed's first
  X.setLive('magnific', [{ slug: 'imagen-nano-banana-9', name: 'Google Nano Banana 9', tool: 'text-to-image', supportsReferences: true, referenceTypes: ['image'], aspectRatios: ['4:5'], resolutions: ['2k'] }]);
  assert.equal(X.pickOf({}, md('imagen-nano-banana-9')).model, 'imagen-nano-banana-9'); // in the list
  assert.equal(X.pickOf({}, md('imagen-gone-9')).model, 'imagen-gone-9'); // gone from it: still the one picked (the server refuses it)
  assert.equal(X.pickOf({ tool: 'openai', model: 'gpt-image-0' }, md('imagen-nano-banana-9')).model, 'gpt-image-0'); // a piece's own, the same
  assert.equal(X.pickOf({}, { tool: 'magnific', model: '', type: 'ref' }).model, 'imagen-nano-banana-9'); // none picked: the list's first
});

test('decision 3: Magnific API keeps its four models with the server\'s ids and credits (our estimate — `est`)', async () => {
  const { IMG_MODELS } = await import('../../supabase/functions/_shared/ai-images.js');
  const t = I.tool('magnific_api'); assert.equal(t.est, true);
  assert.deepEqual(J(t.models.map((m) => [m.id, m.credits])), IMG_MODELS.map((m) => [m.id, m.credits]));
});

test('decision 6: Higgsfield\'s catalog of today — our rows whose endpoint is still there, then the new ones as the server built them', () => {
  const G = load(); const known = G.modelsOf('higgsfield').map((m) => m.id);
  const add = [{ id: 'meta/muse-image-2.0/edit', name: 'Muse Image 2.0 — تعديل', note: 'x', refs: 10, res: ['1k', '2k'], quality: [], ratios: ['auto', '1:1', '16:9'], text: false, hf: { img: 'image_urls', list: true, need: 1 } },
    { id: 'meta/muse-image-2.0/text-to-image', name: 'Muse Image 2.0', refs: 0, res: ['1k', '2k'], ratios: ['1:1'], hf: { img: null } },
    { id: 'bad id', name: 'x', hf: {} }, { id: 'not/in/today', name: 'x', hf: {} }];
  const ids = known.filter((x) => x !== 'z-image/turbo').concat(['meta/muse-image-2.0/edit', 'meta/muse-image-2.0/text-to-image']);
  assert.equal(G.setLive('higgsfield', { ids, add }), known.length - 1 + 2);
  assert.equal(G.live('higgsfield'), true);
  assert.ok(!G.modelsOf('higgsfield').some((m) => m.id === 'z-image/turbo'), 'gone from the catalog = gone from the menu');
  const e = G.model('higgsfield', 'meta/muse-image-2.0/edit');
  assert.deepEqual(J([e.refs, e.ratios, e.hf]), [10, ['1:1', '16:9'], { img: 'image_urls', list: true, need: 1 }]);
  assert.equal(G.supports('higgsfield', 'meta/muse-image-2.0/edit', 'text'), false, 'a model that needs its references is no «تصميم بكلام»');
  assert.equal(G.setLive('higgsfield', { ids: [], add }), 0); assert.equal(G.live('higgsfield'), false, 'an empty reading leaves our own rows');
});

// Safwat 27 Dec («كلها والمش مناسب مقفول»): why a model cannot make a type — the menus lock it with this
test('whyNot: null for a fit model, a reason in words for the unfit (no references · weak at words · no wide ratio)', () => {
  const fit = I.modelsFor('magnific', 'text')[0]; assert.equal(I.whyNot('magnific', fit.id, 'text'), null);
  assert.equal(I.whyNot('magnific', 'recraft-v4-1', 'ref'), 'مابياخدش صور مرجعية (صورة المنتج)');
  assert.equal(I.whyNot('magnific', 'flux-2-max', 'text'), 'مش قوي في الكلام جوه الصورة');
  assert.equal(I.whyNot('magnific', 'no-such-model', 'ref'), 'مش متاح دلوقتي');
  // every model of a tool is either fit or has a reason — none is left out of a menu
  for (const t of ['magnific', 'higgsfield', 'gemini']) for (const ty of ['ref', 'text', 'chain', 'apart', 'pano'])
    I.modelsOf(t).forEach((m) => assert.equal(I.supports(t, m.id, ty), I.whyNot(t, m.id, ty) === null, t + ' ' + m.id + ' ' + ty));
});
// Safwat 27 Dec («الموديل ده انا مخترتوش» · «يسألني الأول»): the frames' model is his pick — never the list's first
test('framePickOf: the video\'s own frame pick, else the post model of the same tool, else { need } — never the first model', () => {
  assert.deepEqual(J(I.framePickOf('higgsfield', null, null)), { tool: 'higgsfield', model: null, res: null, type: 'ref', need: true });
  assert.deepEqual(J(I.framePickOf('higgsfield', { tool: 'magnific', model: 'gpt-2-6' }, null)).need, true);
  const own = I.framePickOf('higgsfield', { tool: 'higgsfield', model: 'marketing-studio/image' }, { tool: 'higgsfield', model: 'higgsfield/ads-studio/v1.0' });
  assert.equal(own.model, 'higgsfield/ads-studio/v1.0'); assert.ok(!own.need);
  assert.equal(I.framePickOf('higgsfield', { tool: 'higgsfield', model: 'marketing-studio/image' }, null).model, 'marketing-studio/image');
  assert.equal(I.framePickOf('higgsfield', null, { tool: 'higgsfield', model: 'gone/model' }).model, 'gone/model', 'a model gone from the list stays the pick');
  assert.equal(I.framePickOf('space', null, null), null);
});
