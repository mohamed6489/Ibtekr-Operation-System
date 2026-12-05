import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import MG_TOON from '../fixtures/magnific-video-models.mjs';
import { parseToon } from '../../supabase/functions/_shared/mcp-text.js';
import { normalize, skipOf, clipOf, DEFAULT_SLUG } from '../../supabase/functions/_shared/magnific-models.js';

// Video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decision 56 — Safwat 5 Dec: «متحدثين باستمرار بكل الادوات»):
// Magnific's live video catalog (video_models_list — its MCP's TOON text; the fixture = the list as it answered on 5 Dec) read whole,
// normalized to the shared catalog's models, and set as the Magnific tools' models (IBVideoTools.setLive).
const LIST = MG_TOON;
const J = (x) => JSON.parse(JSON.stringify(x));
const loadCatalog = () => { const G = {}; G.globalThis = G; runInNewContext(readFileSync(new URL('../../app/js/pages/video-tools.js', import.meta.url), 'utf8'), G); return G.IBVideoTools; };

test('parseToon: scalars, nested objects, inline lists (quoted items as JSON strings), tables and lists of objects — nested where they stand', () => {
  const d = parseToon([
    'models[2]:',
    '  - slug: a-1',
    '    name: "Model: A"',
    '    durations[3]: 4,5,6',
    '    aspectRatios[2]: "16:9","9:16"',
    '    prompt:',
    '      required: true',
    '      maxLength: 2500',
    '    references[2]{type,allowed,limit}:',
    '      image,true,3',
    '      video,false,1',
    '  - slug: b-2',
    '    references[1]:',
    '      - type: image',
    '        limit: 30',
    '        prohibitedWith[2]: keyframes.start,keyframes.end',
    'instruction: "Prefer x: then y"',
  ].join('\n'));
  assert.deepEqual(J(d), { models: [
    { slug: 'a-1', name: 'Model: A', durations: [4, 5, 6], aspectRatios: ['16:9', '9:16'], prompt: { required: true, maxLength: 2500 }, references: [{ type: 'image', allowed: true, limit: 3 }, { type: 'video', allowed: false, limit: 1 }] },
    { slug: 'b-2', references: [{ type: 'image', limit: 30, prohibitedWith: ['keyframes.start', 'keyframes.end'] }] }],
  instruction: 'Prefer x: then y' });
  assert.equal(parseToon(''), null);
  assert.deepEqual(J(parseToon('[3]: a,b,c')), ['a', 'b', 'c']);
  // the fixture: every model with its own references, a table nested in a model kept in it
  const L = parseToon(LIST).models;
  assert.equal(L.length, 52);
  assert.deepEqual(J(L.find((m) => m.slug === 'kling-motion-control').references), [{ type: 'video', allowed: true, limit: 1 }]);
  assert.equal(L.find((m) => m.slug === DEFAULT_SLUG).references.find((r) => r.type === 'image').limit, 30);
});

test('normalize: the models our ways can use — the left-out ones with their reason; the ways from Magnific\'s own flags; Seedance 2.5 first', () => {
  const raw = parseToon(LIST).models; const L = normalize({ models: raw });
  assert.equal(L.length, 42);
  const skipped = Object.fromEntries(raw.filter((m) => skipOf(m)).map((m) => [m.slug, skipOf(m)]));
  assert.deepEqual(skipped, { 'happy-horse-1-edit': 'edit', 'magnific-tsukuyomai': 'private', 'kling-motion-control': 'motion', 'kling-motion-control-30': 'motion', 'bytedance-omnihuman-lipsync': 'lipsync',
    'runway-act-two': 'edit', 'veed-fabric-1.0': 'lipsync', 'veed-fabric-1.0-fast': 'lipsync', 'veed-sync-2-v2v': 'lipsync', 'wan-2-2-animate': 'motion' });
  assert.equal(L[0].id, DEFAULT_SLUG);
  const by = (id) => L.find((m) => m.id === id);
  assert.deepEqual(J(by(DEFAULT_SLUG).ways), ['refimg', 'text', 'firstlast', 'ref', 'image']);
  assert.deepEqual([by(DEFAULT_SLUG).rmax, by(DEFAULT_SLUG).mg.vrefs, by(DEFAULT_SLUG).mg.noMusic, by(DEFAULT_SLUG).mg.multishot], [30, 10, true, true]);
  assert.deepEqual(J(by('kling-25').ways), ['text', 'firstlast', 'image']); assert.deepEqual(J(by('kling-25').mg.endNot), ['720p'], 'its end frame is refused at 720p');
  assert.deepEqual(J(by('cinematic-video').ways), ['refimg', 'text'], 'no start frame on its flags');
  assert.deepEqual(J(by('minimax-video-2_3-fast').ways), ['image']);
  assert.deepEqual(J(by('google-veo3_1').ways), ['refimg', 'text', 'firstlast', 'image']); assert.equal(by('google-veo3_1').rmax, 3);
  assert.equal(by('minimax-video-3_0-max').mg.soundRequired, true);
  assert.deepEqual(J(by('kling-omni3').mg.refTypes), ['image', 'product', 'character']); assert.equal(by('kling-omni3').rmax, 4, 'a count rule with a video and no limit = 4');
  assert.deepEqual(J(by('bytedance-seedance-pro-2.0').clip), { min: 4, max: 15 }); assert.deepEqual(J(by('pixverse-5-5').clip), { fixed: [5, 8, 10] });
  assert.equal(by(DEFAULT_SLUG).note, 'الأفضل عمومًا · واقعي · حركة سريعة — 4 لـ 30 ث بصوت');
  assert.equal(by('wan-3-0').note, '2 لـ 30 ث بصوت', 'no recommendation = its lengths and sound');
  for (const m of L) assert.ok(m.note && m.name && m.ways.length && m.res.length && !m.res.some((r) => /draft/i.test(r)), m.id); // a draft is no quality
  // the clip lengths: a run = a range, else the list; over 30 s left out
  assert.deepEqual([clipOf([5, 10]), clipOf([4, 5, 6]), clipOf([3, 30, 120]), clipOf([])], [{ fixed: [5, 10] }, { min: 4, max: 6 }, { fixed: [3, 30] }, null]);
  assert.deepEqual(normalize(null), []); assert.deepEqual(normalize([{ slug: 'x', durations: [5] }]), [], 'no prompt = no way of ours');
  assert.deepEqual(J(normalize([{ slug: 'x', prompt: {}, durations: [5] }]).map((m) => m.ways)), [['text']], 'a prompt and no frame needed = «برومت بس»');
});

test('the catalog takes the live list (setLive): both Magnific tools — the Space its ways without a video, free; the credits priced by Magnific; the old ids read; a list that does not hold leaves the four', () => {
  const V = loadCatalog(); const L = normalize(parseToon(LIST));
  assert.equal(V.live('magnific'), false); assert.equal(V.tool('magnific').models.length, 4);
  assert.equal(V.setLive('magnific', J(L)), 42);
  assert.equal(V.live('magnific'), true); assert.equal(V.live('space'), true); assert.equal(V.live('higgsfield'), false);
  assert.equal(V.tool('magnific').models.length, 42);
  for (const m of V.tool('magnific').models) assert.equal(m.rate, null, m.id);
  for (const m of V.tool('space').models) { assert.equal(m.rate, 0); assert.ok(m.ways.every((w) => ['refimg', 'text', 'firstlast', 'image'].includes(w)), m.id); }
  assert.deepEqual(J(V.toolWays('magnific')), ['refimg', 'text', 'firstlast', 'ref', 'image']);
  assert.equal(V.canon('magnific', 'kling-2.5'), 'kling-25'); assert.equal(V.model('space', 'nope').id, DEFAULT_SLUG);
  assert.equal(V.model('magnific', 'wan-3-0').name, 'Wan 3.0'); assert.deepEqual(J(V.clipOf('wan-3-0')), { min: 2, max: 30 });
  assert.equal(V.modelFor('magnific', 'refimg', 'kling-25'), DEFAULT_SLUG, 'Kling 2.5 takes no references: the default that does');
  assert.equal(V.refsMax('magnific', 'google-veo3_1'), 3); assert.equal(V.quality('magnific', 'kling-40-flash', '1080p'), '720p', 'its only one');
  // what the catalog keeps of a model = what normalize made (a test against the server's side)
  assert.deepEqual(J(V.cleanLive(J(L[0]))), J({ ...L[0] }));
  // a broken entry is dropped, a broken list leaves the catalog's own four
  assert.equal(V.setLive('magnific', [{ id: 'Bad Slug!', name: 'x', clip: { min: 1, max: 5 }, ways: ['text'] }, { id: 'ok-1', name: 'OK', clip: { min: 3, max: 2 }, ways: ['text'] }]), 0);
  assert.equal(V.live('magnific'), false); assert.equal(V.tool('magnific').models.length, 4);
  assert.equal(V.setLive('magnific', [{ id: 'ok-1', name: 'OK', clip: { fixed: [5] }, ways: ['text', 'nope'] }]), 1);
  assert.deepEqual(J(V.tool('magnific').models.map((m) => [m.id, m.ways])), [['ok-1', ['text']]]);
  assert.equal(V.setLive('magnific', null), 0); assert.equal(V.tool('magnific').models[0].id, DEFAULT_SLUG);
});
