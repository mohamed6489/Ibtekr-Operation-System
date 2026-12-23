import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { parseDocs, liveOf, MIN_IDS } from '../../supabase/functions/_shared/higgsfield-catalog.js';

// docs/superpowers/plans/2026-12-23-ai-models-live.md decision 6: Higgsfield's catalog read by the system each day — every endpoint id
// of its documentation, and the models we do not know built from their page's JSON schema. The sample is the documentation of 23 Dec:
// ten pages in full (the new ones of that day, a draft to finish, an ad workflow with no images answer) and every other id.
const DOCS = readFileSync(new URL('../fixtures/higgsfield-docs-sample.txt', import.meta.url), 'utf8');
const load = (f) => { const G = {}; G.globalThis = G; runInNewContext(readFileSync(new URL('../../app/js/pages/' + f, import.meta.url), 'utf8'), G); return G; };
const IT = load('image-tools.js').IBImageTools; const VT = load('video-tools.js').IBVideoTools;
const known = () => ({ image: IT.modelsOf('higgsfield').map((m) => m.id), video: [...new Set(VT.tool('higgsfield').models.map((m) => m.ep))] });
const E = parseDocs(DOCS);
const J = (x) => JSON.parse(JSON.stringify(x));

test('every endpoint id of the pages, its model and workflow from the title, and what it answers', () => {
  assert.equal(E.length, 102);
  const e = E.find((x) => x.id === 'alibaba/happy-wan/image-to-video');
  assert.deepEqual([e.model, e.flow, e.kind], ['Happy Wan', 'Image to video', 'video']);
  assert.equal(E.find((x) => x.id === 'meta/muse-image-2.0/edit').kind, 'image');
  // a page we have only the first lines of is still an id (a row we wrote by hand is not taken for gone)
  const stub = E.find((x) => x.id === 'minimax/h3/image-to-video'); assert.deepEqual([stub.kind, stub.schema], [null, null]);
  // an ad workflow that answers no «images» list: there, with no kind
  assert.equal(E.find((x) => x.id === 'higgsfield/ads-studio/v1.0').kind, null);
});

test('our rows stay; the new models of the day are built from their schema', () => {
  const L = liveOf(E, known());
  assert.equal(L.image.ids.length, 102);
  assert.deepEqual(J(L.image.add.map((m) => m.id)), ['meta/muse-image-2.0/edit', 'meta/muse-image-2.0/text-to-image']);
  const ed = L.image.add[0];
  assert.deepEqual(J([ed.refs, ed.res, ed.hf]), [10, ['1k', '2k'], { img: 'image_urls', list: true, need: 1 }]);
  assert.ok(!ed.ratios.includes('auto'), 'the server always sends the piece\'s own ratio');
  const ids = L.video.add.map((r) => r[0]);
  assert.deepEqual(ids, ['alibaba/happy-wan/image-to-video', 'alibaba/happy-wan/reference-to-video', 'alibaba/happy-wan/reference-to-video#video', 'alibaba/happy-wan/text-to-video',
    'alibaba/happy-wan/video-edit', 'kling-video/v4.5-preview/image-to-video', 'meta/muse-video-2.0/reference-to-video', 'meta/muse-video-2.0/reference-to-video#video']);
});

test('a video row as the hand-written ones: its way, its lengths, its sound and the fields the request takes', () => {
  const rows = Object.fromEntries(liveOf(E, known()).video.add.map((r) => [r[0], r]));
  const i2v = rows['alibaba/happy-wan/image-to-video'];
  assert.deepEqual(J(i2v.slice(1, 6)), ['alibaba', 'Happy Wan', 'i2v', { min: 2, max: 45 }, 'ga']);
  assert.deepEqual(J([i2v[7].img, i2v[7].need, i2v[7].end, i2v[7].res]), ['image_url', true, 'end_image_url', ['480p', '720p', '1080p']]);
  // «reference-to-video» is a reference way (its page's path and title read each on its own — together they read «video reference»)
  const ref = rows['alibaba/happy-wan/reference-to-video'];
  assert.deepEqual(J([ref[3], ref[7].imgs, ref[7].rmax]), ['ref', 'image_urls', 50]);
  assert.equal(ref[7].ways, undefined, 'Happy Wan has its own text-to-video: no «برومت بس» on its reference row');
  assert.deepEqual(J([rows['alibaba/happy-wan/reference-to-video#video'][3], rows['alibaba/happy-wan/reference-to-video#video'][7].vid]), ['vref', 'video_urls']);
  // a workflow on a video with no length of its own: the source's
  assert.deepEqual(J(rows['alibaba/happy-wan/video-edit'][4]), { min: 1, max: 30, source: true });
  // Meta is a company of its own
  assert.equal(rows['meta/muse-video-2.0/reference-to-video'][1], 'meta');
});

test('a draft to finish (its draft id) and a page with no answer of images or a video are left out — never sent half-filled', () => {
  const L = liveOf(E, known());
  assert.ok(!L.video.add.some((r) => r[0].includes('finalize-draft')));
  assert.ok(!L.image.add.some((m) => m.id.includes('ads-studio')));
});

test('a reading with too few endpoints is not taken (the pages changed shape — the kept list stays)', () => {
  assert.equal(liveOf(E.slice(0, MIN_IDS - 1), known()), null);
  assert.deepEqual(parseDocs('nothing here'), []);
  assert.deepEqual(parseDocs(null), []);
});

test('the catalogs take the reading: our rows on today\'s endpoints and the new ones (IBVideoTools / IBImageTools .setLive)', () => {
  const V = load('video-tools.js').IBVideoTools; const I = load('image-tools.js').IBImageTools;
  const L = liveOf(E, known());
  const before = V.tool('higgsfield').models.length;
  assert.equal(V.setLive('higgsfield', L.video), before + L.video.add.length);
  assert.equal(V.live('higgsfield'), true);
  const m = V.model('higgsfield', 'alibaba/happy-wan/image-to-video');
  assert.deepEqual(J([m.ways, m.kind, m.audio, m.hf.snd]), [['firstlast', 'image'], 'image', true, 'generate_audio']);
  assert.ok(V.companies('higgsfield').some((c) => c.id === 'meta' && c.name === 'Meta (Muse)'));
  // a row that does not hold is left out (a field the request has no place for)
  const bad = ['x/y/z', 'x', 'X', 'i2v', { min: 2, max: 5 }, null, '', { img: 'video_url' }];
  assert.equal(V.setLive('higgsfield', { ids: L.video.ids.concat(['x/y/z']), add: L.video.add.concat([bad]) }), before + L.video.add.length);
  assert.equal(I.setLive('higgsfield', L.image), I.modelsOf('higgsfield').length);
  assert.ok(I.modelsOf('higgsfield').some((x) => x.id === 'meta/muse-image-2.0/edit'));
});
