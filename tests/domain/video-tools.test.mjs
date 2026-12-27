import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { VIDEO_MODELS } from '../../supabase/functions/_shared/mkt-video.js';
import { VIDEO_PROVIDERS, VEO_USD_PER_SECOND } from '../../supabase/functions/_shared/ai-providers.js';
import { loadUmd } from '../helpers/load-umd.mjs';

// Safwat 30 Nov — the campaign's video tool by choice (docs/superpowers/plans/2026-11-30-video-tools.md, phase A): one catalog for the
// page and the server, the tools in the menu, what each does, its models with their clip lengths, sound and price a second.
const page = new URL('../../app/js/pages/video-tools.js', import.meta.url); const server = new URL('../../supabase/functions/_shared/video-tools.js', import.meta.url);
const G = {}; G.globalThis = G; runInNewContext(readFileSync(page, 'utf8'), G); const V = G.IBVideoTools;
const W = loadUmd(new URL('../../app/js/pages/marketing-domain.js', import.meta.url));
const J = (x) => JSON.parse(JSON.stringify(x));

test('the page\'s file and the server\'s are the same, byte for byte', () => {
  assert.equal(readFileSync(page, 'utf8'), readFileSync(server, 'utf8'));
});

test('the tools in the menu\'s order (decisions 2 and 14): Magnific\'s Space and API, Higgsfield, Veo, fal.ai (phase B), Runway (phase D), Kling (phase E) — each with its unit, its account and what it does', () => {
  assert.deepEqual(J(V.TOOLS.map((t) => [t.id, t.unit, t.link])), [['space', 'free', 'magnific'], ['magnific', 'credits', 'magnific'], ['higgsfield', 'usd', 'higgsfield'], ['veo', 'usd', 'gemini'], ['fal', 'usd', 'fal'], ['runway', 'credits', 'runway'], ['kling', 'credits', 'kling']]);
  assert.deepEqual(J(V.TOOLS.map((t) => t.does)), [{ clips: true, voice: false, music: false }, { clips: true, voice: true, music: true }, { clips: true, voice: false, music: false }, { clips: true, voice: false, music: false }, { clips: true, voice: false, music: false }, { clips: true, voice: false, music: false }, { clips: true, voice: false, music: false }]);
  for (const t of V.TOOLS) for (const m of t.models) assert.ok(m.note && m.note.length > 10, t.id + ' ' + m.id + ': what it is best at (decision 9)');
  // an id on two tools' catalogs has the same clip lengths on both (the clip lengths are looked up by the id alone — clipOf)
  const seen = new Map(); for (const t of V.TOOLS.filter((x) => x.id !== 'space')) for (const m of t.models) { const was = seen.get(m.id); if (was) assert.deepEqual(J(m.clip), J(was), m.id + ' on ' + t.id); else seen.set(m.id, m.clip); }
  for (const t of V.TOOLS) { const ids = t.models.map((m) => m.id); assert.equal(new Set(ids).size, ids.length, t.id + ': no id twice'); }
});

test('Magnific (phase ح): before its live list the four we had by Magnific\'s own slugs (mkt-video VIDEO_MODELS — the page\'s old ids read as them, W.CLIP); the Space free, the credits priced by Magnific itself', () => {
  for (const id of ['space', 'magnific']) {
    const t = V.tool(id); assert.deepEqual(J(t.models.map((m) => m.id)), VIDEO_MODELS.map((m) => m.slug));
    for (const m of t.models) {
      const cat = VIDEO_MODELS.find((x) => x.slug === m.id);
      assert.deepEqual(J(m.clip), cat.fixed ? { fixed: cat.fixed } : { min: cat.min, max: cat.max }, m.id);
      assert.equal(m.audio, cat.audio, m.id + ' sound');
      assert.deepEqual(J(m.clip), J(W.CLIP[cat.id]), m.id + ' = the page\'s clip lengths');
      assert.equal(V.canon(id, cat.id), m.id, cat.id + ' (the page\'s id of before) = ' + m.id);
      assert.equal(m.rate, id === 'space' ? 0 : null, m.id + (id === 'space' ? ' free' : ' priced by Magnific (simulate_cost)'));
    }
  }
  assert.deepEqual(J(V.toolWays('space')), ['refimg', 'text', 'firstlast', 'image'], 'the Space: the ways its flow builds without a video (decision 58)');
  assert.deepEqual(J(V.toolWays('magnific')), ['refimg', 'text', 'firstlast', 'ref', 'image']);
  assert.equal(V.model('magnific', 'kling-2.5').mg.endNot[0], '720p', 'Kling 2.5\'s end frame is refused at 720p (its flags)');
});

test('Higgsfield\'s and Veo\'s models are the settings\' providers\' (VIDEO_PROVIDERS), Veo\'s rate is its USD a second', () => {
  // phase F: an old campaign's settings provider picks among a few of Higgsfield's (MiniMax H3 first — its default), the campaign's own tool among all
  for (const id of VIDEO_PROVIDERS.higgsfield.models) assert.ok(V.has('higgsfield', id), id);
  assert.equal(VIDEO_PROVIDERS.higgsfield.models[0], V.tool('higgsfield').def);
  assert.deepEqual(J(V.tool('veo').models.map((m) => m.id)), [...VIDEO_PROVIDERS.veo.models]);
  for (const m of V.tool('veo').models) assert.equal(m.rate, VEO_USD_PER_SECOND[m.id]);
  for (const m of V.tool('higgsfield').models) assert.equal(m.rate, null, 'Higgsfield quotes its own price');
});

test('a clip\'s seconds as the model takes them: Veo 4 / 6 / 8 (the server\'s veoSeconds), Kling 5 / 10, the others within their range', () => {
  const veoSeconds = (s) => (s <= 5 ? 4 : s <= 7 ? 6 : 8); // providers/veo.ts
  for (let d = 1; d <= 12; d++) assert.equal(V.clipSeconds('veo', 'veo-3.1-generate-preview', d), veoSeconds(d), 'veo ' + d);
  assert.deepEqual([3, 7, 8, 12].map((d) => V.clipSeconds('magnific', 'kling-2.5', d)), [5, 5, 10, 10]);
  assert.deepEqual([2, 20, 40].map((d) => V.clipSeconds('higgsfield', 'bytedance/seedance-2.5/image-to-video', d)), [4, 20, 30]);
  assert.deepEqual([3, 7, 8, 12].map((d) => V.clipSeconds('higgsfield', 'minimax/hailuo-2.3/standard/image-to-video', d)), [6, 6, 6, 10]);
  assert.equal(V.clipSeconds('veo', 'unknown-model', 5), 4, 'an unknown model = the tool\'s first');
  assert.deepEqual(J(V.clipOf('kling-video/v3.0/pro/image-to-video')), { min: 3, max: 15 }); assert.equal(V.clipOf('nope'), null);
  assert.equal(V.audio('magnific', 'kling-2.5'), false); assert.equal(V.audio('veo', 'veo-3.1-fast-generate-preview'), true);
});

test('the cost before «ولّد» (decision 5): Magnific credits, Veo USD, the Space free, Higgsfield null (it quotes itself)', () => {
  assert.deepEqual(J(V.estimate('magnific', 'seedance-2.5', [5, 5, 5])), { unit: 'credits', amount: null }, 'Magnific prices each clip itself before «ولّد» (simulate_cost — phase ح decision 57)');
  assert.deepEqual(J(V.estimate('veo', 'veo-3.1-generate-preview', [5, 7, 9])), { unit: 'usd', amount: 7.2 }, '4 + 6 + 8 s × $0.40');
  assert.deepEqual(J(V.estimate('veo', 'veo-3.1-fast-generate-preview', [8])), { unit: 'usd', amount: 0.8 }, 'Fast $0.10 a second (decision 39)');
  assert.deepEqual(J(V.estimate('veo', 'veo-3.1-lite-generate-preview', [8])), { unit: 'usd', amount: 0.4 }, 'Lite $0.05 a second');
  assert.deepEqual(J(V.estimate('space', 'seedance-2.5', [10, 10])), { unit: 'free', amount: 0 });
  assert.deepEqual(J(V.estimate('higgsfield', 'kling-video/v3.0/pro/image-to-video', [5])), { unit: 'usd', amount: null });
  assert.deepEqual(J(V.estimate('nope', 'x', [5])), { unit: 'none', amount: null });
  assert.equal(V.unitText('usd', 7.2), '$7.2'); assert.equal(V.unitText('credits', 75), '75 كريدت'); assert.equal(V.unitText('free', 0), 'من غير كريدت');
  assert.equal(V.unitText('credits', null, null, 'Magnific'), 'السعر من Magnific قبل «ولّد»'); assert.equal(V.unitText('usd', null), 'السعر من الأداة قبل «ولّد»');
});

test('who does what the campaign\'s tool does not (decision 4), the linked tools, and an old campaign\'s tool', () => {
  assert.deepEqual(J(V.helpers('voice', ['elevenlabs', 'magnific', 'gemini']).map((x) => x.id)), ['magnific']); // Safwat 7 Dec: ElevenLabs out
  assert.deepEqual(J(V.helpers('voice', ['gemini']).map((x) => x.id)), []);
  assert.deepEqual(J(V.helpers('music', ['elevenlabs', 'magnific']).map((x) => x.id)), ['magnific']);
  assert.deepEqual(J(V.linkedTools(['gemini', 'higgsfield']).map((t) => t.id)), ['higgsfield', 'veo']);
  assert.deepEqual(J(V.linkedTools(['magnific']).map((t) => t.id)), ['space', 'magnific']);
  assert.equal(V.does('veo', 'voice'), false); assert.equal(V.does('magnific', 'music'), true);
  assert.deepEqual(['magnific', 'higgsfield', 'veo', undefined].map((x) => V.fromProvider(x)), ['magnific', 'higgsfield', 'veo', 'magnific']);
});

// video tools phase B (2026-11-30-video-tools.md — fal.ai, read 1 Dec on each model's own page on fal.ai): the endpoint ids, their clip
// lengths, their sound and their USD a second at 720p — with its sound and silent (the campaign's «تعليق مصري»)
test('fal.ai\'s models: their fal endpoint ids, clip lengths, sound and USD a second as fal\'s pages say (silent lower where fal prices it so); the estimate follows the sound', () => {
  const t = V.tool('fal');
  assert.deepEqual(J(t.models.map((m) => [m.id, m.clip, m.audio, m.rate, m.mute ?? null])), [
    ['fal-ai/kling-video/v3/pro/image-to-video', { min: 3, max: 15 }, true, 0.168, 0.112],
    ['fal-ai/kling-video/v3/standard/image-to-video', { min: 3, max: 15 }, true, 0.126, 0.084],
    ['bytedance/seedance-2.0/image-to-video', { min: 4, max: 15 }, true, 0.3034, 0.3034],
    ['bytedance/seedance-2.0/fast/image-to-video', { min: 4, max: 15 }, true, 0.2419, 0.2419],
    ['fal-ai/veo3.1/image-to-video', { fixed: [4, 6, 8] }, true, 0.4, 0.2],
    ['fal-ai/veo3.1/fast/image-to-video', { fixed: [4, 6, 8] }, true, 0.15, 0.1],
    ['fal-ai/veo3.1/lite/image-to-video', { fixed: [4, 6, 8] }, true, 0.05, 0.03],
    ['xai/grok-imagine-video/image-to-video', { min: 1, max: 15 }, true, 0.07, null],
    ['fal-ai/kling-video/v2.5-turbo/pro/image-to-video', { fixed: [5, 10] }, false, 0.07, null]]);
  // the estimate: silent at the lower rate, with its sound at the full one; a model with one price = the same either way
  assert.deepEqual(J(V.estimate('fal', 'fal-ai/kling-video/v3/pro/image-to-video', [5, 5], { audio: false })), { unit: 'usd', amount: 1.12 });
  assert.deepEqual(J(V.estimate('fal', 'fal-ai/kling-video/v3/pro/image-to-video', [5, 5])), { unit: 'usd', amount: 1.68 });
  assert.deepEqual(J(V.estimate('fal', 'fal-ai/veo3.1/lite/image-to-video', [5], { audio: false })), { unit: 'usd', amount: 0.12 }, '5 s = Veo\'s 4 s clip × $0.03');
  assert.equal(V.estimate('fal', 'xai/grok-imagine-video/image-to-video', [10], { audio: false }).amount, 0.7);
  assert.equal(V.rateOf('fal', 'fal-ai/veo3.1/image-to-video', false), 0.2); assert.equal(V.rateOf('fal', 'fal-ai/veo3.1/image-to-video', true), 0.4);
  assert.equal(V.rateOf('higgsfield', 'kling-video/v3.0/pro/image-to-video', true), null, 'Higgsfield quotes itself');
  // the clip lengths by the id alone (the page's clip range on any tool's model) and the linked tools
  assert.deepEqual(J(V.clipOf('fal-ai/kling-video/v2.5-turbo/pro/image-to-video')), { fixed: [5, 10] });
  assert.deepEqual(J(V.linkedTools(['fal']).map((x) => x.id)), ['fal']);
  assert.deepEqual(J(V.helpers('voice', ['fal'])), [], 'fal.ai does no voice-over here: ElevenLabs or Magnific when linked');
});

// video tools phase D (2026-11-30-video-tools.md — Runway, read 1 Dec on docs.dev.runwayml.com: /api.md, /openapi.json, /guides/pricing.md):
// the model ids, their clip lengths, their sound and their credits a second (silent lower where Runway prices it so), a clip's least
// charge (Seedance 2.5) and its start frame's credit (Grok Imagine Lite), each clip charged in whole credits
test('Runway\'s models: their ids, clip lengths, sound and credits a second as Runway\'s pricing says; a clip\'s minimum and start-frame credit, rounded up a clip', () => {
  const t = V.tool('runway');
  assert.deepEqual(J(t.models.map((m) => [m.id, m.clip, m.audio, m.rate, m.mute ?? null, m.min ?? null, m.frame ?? null])), [
    ['gen4.5', { min: 2, max: 10 }, false, 12, null, null, null],
    ['gen4_turbo', { min: 2, max: 10 }, false, 5, null, null, null],
    ['kling_4', { min: 3, max: 30 }, true, 15.7, null, null, null],
    ['kling3.0_pro', { min: 3, max: 15 }, true, 17, 12, null, null],
    ['kling3.0_standard', { min: 3, max: 15 }, true, 13, 9, null, null],
    ['seedance2_5', { min: 4, max: 30 }, true, 30, null, 80, null],
    ['seedance2_5_flash', { min: 4, max: 30 }, true, 20, null, 52, null],
    ['veo3.1_fast', { fixed: [4, 6, 8] }, true, 15, 10, null, null],
    ['wan3', { min: 2, max: 30 }, true, 10, null, null, null],
    ['grok_imagine_1_5_lite', { min: 1, max: 15 }, false, 3, null, null, 1]]);
  // Kling 4.0 at 5 s = 78.5 → 79 credits (Runway rounds a clip up — its list price from 1 Dec)
  assert.equal(V.estimate('runway', 'kling_4', [5]).amount, 79);
  // Seedance 2.5: a 2 s scene is its 4 s clip (120 credits), never under its 80-credit least charge
  assert.equal(V.estimate('runway', 'seedance2_5', [2, 5]).amount, 270);
  assert.equal(V.estimate('runway', 'seedance2_5_flash', [4]).amount, 80); // 4 × 20 = 80 over its least 52
  // Grok Imagine Lite: 3 a second + 1 a start frame
  assert.equal(V.estimate('runway', 'grok_imagine_1_5_lite', [5, 5]).amount, 32);
  // Veo 3.1 Fast and Kling 3.0: silent at the lower rate
  assert.deepEqual([V.estimate('runway', 'veo3.1_fast', [5], { audio: false }).amount, V.estimate('runway', 'veo3.1_fast', [5]).amount], [40, 60]);
  assert.deepEqual([V.estimate('runway', 'kling3.0_standard', [5, 5], { audio: false }).amount, V.estimate('runway', 'kling3.0_standard', [5, 5]).amount], [90, 130]);
  // Magnific's clips are priced by Magnific itself (phase ح)
  assert.equal(V.estimate('magnific', 'seedance-2.5', [5, 5]).amount, null);
  assert.deepEqual(J(V.linkedTools(['runway']).map((x) => x.id)), ['runway']);
});

// video tools phase E (2026-11-30-video-tools.md — Kling direct, kling.ai/document-api read 1 Dec): Kling's own model ids (its API
// paths), their clip lengths, their sound (Kling 4.0 / 4.0 Flash / 3.0 Turbo always with it; 3.0 with it or silent; 2.6 with it only at
// 1080p — its price) and their Units a second at 720p; Units come in fractions and a clip's estimate is rounded up to a whole Unit; the
// account calls its credits «Unit» (the tool's word)
test('Kling\'s models: their API ids, clip lengths, sound and Units a second as Kling\'s pricing says; rounded up to a whole Unit a clip; its word «Unit»', () => {
  const t = V.tool('kling');
  assert.equal(t.word, 'Unit');
  assert.deepEqual(J(t.models.map((m) => [m.id, m.clip, m.audio, m.rate, m.mute ?? null])), [
    ['kling-4.0', { min: 3, max: 30 }, true, 1, null],
    ['kling-4.0-flash', { min: 3, max: 20 }, true, 0.6, null],
    ['kling-3.0-turbo', { min: 3, max: 15 }, true, 0.8, null],
    ['kling-3.0', { min: 3, max: 15 }, true, 0.9, 0.6],
    ['kling-2.6', { fixed: [5, 10] }, true, 1, 0.3],
    ['kling-2.5-turbo', { fixed: [5, 10] }, false, 0.3, null]]);
  // Kling 4.0: a 7 s clip = 7 Units; a 40 s scene is its 30 s clip
  assert.deepEqual([V.estimate('kling', 'kling-4.0', [7]).amount, V.estimate('kling', 'kling-4.0', [40]).amount], [7, 30]);
  // Kling 2.6 silent at 720p: 5 s × 0.3 = 1.5 → 2 Units a clip; with its sound (1080p): 5 a clip
  assert.deepEqual([V.estimate('kling', 'kling-2.6', [5, 5], { audio: false }).amount, V.estimate('kling', 'kling-2.6', [5]).amount], [4, 5]);
  // Kling 3.0: silent 0.6 (3 Units for 5 s), with its sound 0.9 (4.5 → 5)
  assert.deepEqual([V.estimate('kling', 'kling-3.0', [5], { audio: false }).amount, V.estimate('kling', 'kling-3.0', [5]).amount], [3, 5]);
  // Kling 2.5 Turbo: 10 s × 0.3 = 3 (whole), a 7 s scene is its 5 s clip (1.5 → 2)
  assert.deepEqual([V.estimate('kling', 'kling-2.5-turbo', [10]).amount, V.estimate('kling', 'kling-2.5-turbo', [7]).amount], [3, 2]);
  // the word in the cost text; the other credits tools keep «كريدت»
  assert.equal(V.unitText('credits', 5, t.word), '5 Unit'); assert.equal(V.unitText('credits', 5), '5 كريدت');
  assert.deepEqual(J(V.linkedTools(['kling']).map((x) => x.id)), ['kling']);
});

// video tools phase F (Safwat 3 Dec — «عايز ابدل mcp ب api» · «حطلي موديلات الفيديوهات بس»): every video workflow of Higgsfield's API as
// its page on docs.higgsfield.ai lists it (read 3 Dec — the facts in docs/superpowers/reference/higgsfield-video-models.json)
const HF_REF = JSON.parse(readFileSync(new URL('../../docs/superpowers/reference/higgsfield-video-models.json', import.meta.url), 'utf8')).models;
test('Higgsfield (phase F): the 67 video workflows of the API as 74 rows — an endpoint that takes a video too is its own «مرجع لمقطع جديد» row (phase ز, Cinema Studio phase ح) — by company, MiniMax H3 «صورة بداية بس» by default', () => {
  const t = V.tool('higgsfield'); const M = t.models;
  assert.equal(M.length, 74); assert.deepEqual(J([...new Set(M.map((m) => m.ep))].sort()), HF_REF.map((r) => r.id).sort(), 'the docs\' video workflows, no more and no less');
  assert.equal(new Set(M.map((m) => m.id)).size, 74, 'a row id each — an endpoint taking a video too is its own row («#video»)');
  for (const m of M) assert.equal(m.ep, m.id.split('#')[0], m.id);
  // phase ح: each way's models (decision 55)
  assert.deepEqual(J(V.WAY_LIST.map((w) => V.modelsFor('higgsfield', w).length)), [12, 23, 14, 6, 5, 10, 23]);
  assert.equal(t.unit, 'usd'); assert.equal(t.cap, 'usd'); assert.equal(V.model('higgsfield', 'nope').id, 'minimax/h3/image-to-video', 'the default (Safwat\'s pick)');
  assert.deepEqual(J(V.companies('higgsfield').map((c) => c.id)), ['minimax', 'bytedance', 'kling', 'alibaba', 'xai', 'lightricks', 'pixverse', 'higgsfield']);
  assert.deepEqual(J(V.companies('fal')), [], 'the other tools keep one list');
  assert.equal(V.label(V.model('higgsfield', 'minimax/h3/image-to-video')), 'MiniMax H3 — من صورة');
  assert.equal(V.label(V.model('higgsfield', 'kling-video/o3/image-reference')), 'Kling O3 — بصور مرجعية', 'the menu is a way\'s models: what they take is the way itself');
  assert.equal(V.label(V.model('higgsfield', 'bytedance/seedance-2.5/video-edit')), 'Seedance 2.5 — تعديل فيديو');
  for (const m of M) assert.ok(m.note && m.note.length > 10 && m.co && m.way, m.id);
});
test('Higgsfield (phase F): each model\'s input = its page\'s schema — the frame, the source video, the seconds, the qualities, the shapes, the sound switch', () => {
  for (const m of V.tool('higgsfield').models) {
    const r = HF_REF.find((x) => x.id === m.ep); const F = r.fields; const S = m.hf;
    // the frame's field and the source video's are fields of the page; a model that needs them = the page requires them (or says so)
    if (S.img) assert.ok(F.includes(S.img), m.id + ' ' + S.img);
    if (S.vid) assert.ok(F.includes(S.vid), m.id + ' ' + S.vid);
    if (S.end) assert.ok(F.includes(S.end), m.id + ' ' + S.end);
    if (S.imgs) assert.ok(F.includes(S.imgs) && S.rmax > 0, m.id + ' ' + S.imgs);
    for (const f of r.required) if (f !== 'prompt' && f !== 'duration' && f !== 'preset_id') assert.ok(f === S.img || f === S.vid || f === S.imgs, m.id + ' requires ' + f);
    // phase ح (decision 55): a workflow from a start frame whose page takes an end frame says its field — and makes «صورة بداية + صورة نهاية»
    const endField = ['end_image_url', 'last_image_url', 'last_frame_url'].find((f) => F.includes(f));
    if (m.ways.includes('image') && !S.vid) assert.equal(S.end, endField || null, m.id + ' end frame');
    assert.equal(m.ways.includes('firstlast'), !!S.end, m.id + ' «صورة بداية + صورة نهاية» = an end frame field');
    // its reference images: image_urls when it makes «صور + برومت»
    if (m.ways.includes('refimg')) assert.equal(S.imgs, 'image_urls', m.id + ' references');
    if (r.required.includes('preset_id')) assert.equal(S.preset, true, m.id + ' needs a style');
    // the seconds: the page's enum, or its range — none sent for a model that takes them from its source video
    const d = r.duration;
    if (m.clip.source) assert.equal(d, null, m.id + ' takes no duration');
    else if (d && d.enum) assert.deepEqual(J(m.clip), { fixed: d.enum }, m.id);
    else if (d) assert.deepEqual(J(m.clip), { min: d.minimum, max: d.maximum }, m.id);
    // the qualities and the shapes as the page lists them (the order may differ)
    if (r.resolution) assert.deepEqual([...S.res].sort(), [...r.resolution].sort(), m.id + ' qualities'); else assert.equal(S.res, null, m.id);
    if (S.ar) assert.deepEqual([...S.ar].sort(), [...r.aspect_ratio].sort(), m.id + ' shapes');
    // the sound: its switch is a field of the page, and a model with none is silent (Grok Imagine always has its own)
    assert.ok([null, 'generate_audio', 'sound', 'keep'].includes(S.snd), m.id + ' ' + S.snd);
    if (S.snd === 'generate_audio') assert.ok(F.includes('generate_audio'), m.id);
    if (S.snd === 'sound') assert.ok(F.includes('sound'), m.id);
    if (S.snd === 'keep') assert.ok(F.includes('keep_original_sound'), m.id);
    if (!S.snd) assert.ok(!F.includes('generate_audio') && !F.includes('sound'), m.id + ' has a sound switch');
    assert.equal(m.audio, !!S.snd || m.id.startsWith('xai/'), m.id + ' sound');
  }
});
test('Higgsfield (phase F): the quality is 720p unless picked (or the model\'s only one), the shape the campaign\'s nearest — «auto» when the clip follows the frame', () => {
  assert.equal(V.quality('higgsfield', 'bytedance/seedance-2.5/image-to-video'), '720p');
  assert.equal(V.quality('higgsfield', 'bytedance/seedance-2.5/image-to-video', '1080p'), '1080p');
  assert.equal(V.quality('higgsfield', 'bytedance/seedance-2.5/image-to-video', '4k'), '720p', 'a quality the model has not = 720p');
  assert.equal(V.quality('higgsfield', 'minimax/h3/image-to-video', '720p'), '2K', 'MiniMax H3 is 2K only');
  assert.equal(V.quality('higgsfield', 'kling-video/v3.0/pro/image-to-video', '720p'), null, 'its endpoint fixes it');
  assert.equal(V.shape('higgsfield', 'minimax/h3/text-to-video', '9:16', false), '9:16');
  assert.equal(V.shape('higgsfield', 'minimax/h3/reference-to-video', '9:16', true), 'auto');
  assert.equal(V.shape('higgsfield', 'alibaba/wan-3.0/image-to-video', '4:5', true), 'adaptive');
  assert.equal(V.shape('higgsfield', 'kling-video/v2.6/pro/image-to-video', '4:5', true), '1:1', '4:5 is nearest 1:1 of 16:9 · 9:16 · 1:1');
  assert.equal(V.shape('higgsfield', 'bytedance/seedance-2.5/text-to-video', '4:5', false), '3:4');
  assert.equal(V.shape('higgsfield', 'bytedance/seedance-2.5/image-to-video', '9:16', true), null, 'it follows the frame');
});
test('the build step\'s seconds of one scene follow any tool\'s model (phase F — W.clipOpts, with the catalog on the page)', () => {
  const P = {}; P.globalThis = P; P.window = P; runInNewContext(readFileSync(page, 'utf8'), P);
  runInNewContext(readFileSync(new URL('../../app/js/pages/marketing-domain.js', import.meta.url), 'utf8'), P); const WP = P.IbtekrCampWiz;
  assert.deepEqual(J(WP.clipOpts('kling-video/v2.6/pro/image-to-video', 30)), [5, 10]);
  assert.deepEqual(J(WP.clipOpts('wan/v2.6/image-to-video', 12)), [5, 10]);
  assert.deepEqual(J(WP.clipOpts('seedance-2.5', 8)), [4, 5, 6, 7, 8]);
});

test('Higgsfield (phase F): a campaign\'s model id from before — the page\'s Magnific ids and the MCP era\'s — read as its API model (canon); unknown = the default, other tools untouched', () => {
  const t = V.tool('higgsfield');
  Object.values(t.old).forEach((id) => assert.ok(V.has('higgsfield', id), id + ' is a catalog id'));
  assert.equal(V.canon('higgsfield', 'kling3_0'), 'kling-video/v3.0/std/image-to-video');
  assert.equal(V.canon('higgsfield', 'seedance-2.5'), 'bytedance/seedance-2.5/image-to-video');
  assert.equal(V.canon('higgsfield', 'minimax/h3/image-to-video'), 'minimax/h3/image-to-video');
  assert.equal(V.canon('higgsfield', 'nope'), null);
  assert.equal(V.canon('higgsfield', 'constructor'), null); // never an inherited key
  assert.equal(V.model('higgsfield', 'kling3_0').id, 'kling-video/v3.0/std/image-to-video');
  assert.equal(V.model('higgsfield', 'nope').id, 'minimax/h3/image-to-video');
  assert.equal(V.has('higgsfield', 'kling3_0'), false); // has() stays the catalog's own ids
  assert.equal(V.canon('veo', 'kling3_0'), null);
  assert.equal(V.canon('magnific', 'seedance-2.5'), 'bytedance-seedance-pro-2.5', 'Magnific\'s page ids of before = its own slugs (phase ح)');
});

// decision 34 (Safwat 5 Dec — «تبقي ظاهرة كل الادوات اللي ممكن اربطها و يبقي مكتوب مربوط او مش مربوط … لو ضيفت اداة جديدة … تتضاف»): every
// account a tool or a helper needs has the name of its card in «الإعدادات › الربط بالمنصات» (the page says where it is linked) — the
// settings' own catalog's names; a new tool's account without its card here fails
test('LINKS: every tool\'s and helper\'s account names its card in the settings, as the settings\' catalog (CARDS) names it; the cut is Magnific\'s', async () => {
  const { CARDS } = await import('../../supabase/functions/_shared/settings-link.js');
  const accounts = new Set([...V.TOOLS.map((t) => t.link), ...Object.values(V.HELPERS).flat().map((x) => x.link)]);
  assert.deepEqual([...accounts].sort(), Object.keys(V.LINKS).sort());
  for (const [link, name] of Object.entries(V.LINKS)) {
    const card = CARDS.find((c) => c.id === link);
    assert.ok(card, link + ': a card in the settings');
    assert.equal(name, card.name, link + ': the card\'s own name');
  }
  assert.deepEqual(J(V.HELPERS.cut.map((x) => x.link)), ['magnific']);
  assert.equal(V.WHAT.cut, 'تجميع المشاهد');
});

// phase ز (Safwat 5 Dec — «لو الموديل بيقبل صورة و برومت اعملي فلو ليه لو تيكست بس اعملي فلو ليه لو فيديو مرجعي اعملي فلو ليه»):
// the way first (decision 37), «من فيديو مرجعي» three ways (decision 42), Veo from a frame or words alone (decision 39)
test('the ways (phase ح — Safwat\'s order, decision 53): every model\'s ways, what a way takes from the scene, the tools that make each way', () => {
  assert.deepEqual(J(V.WAY_LIST), ['refimg', 'text', 'firstlast', 'edit', 'motion', 'ref', 'image']); assert.deepEqual(J(V.VIDEO_WAYS), ['edit', 'motion', 'ref']);
  assert.deepEqual(J(V.WAY_TOP.map((x) => [x.id, x.label, x.ways])), [['refimg', 'صور + برومت', ['refimg']], ['text', 'برومت بس', ['text']], ['firstlast', 'صورة بداية + صورة نهاية', ['firstlast']],
    ['video', 'فيديو مرجعي', ['edit', 'motion', 'ref']], ['image', 'صورة بداية بس', ['image']]]);
  assert.deepEqual([V.topOf('motion'), V.topOf('image')], ['video', 'image']);
  for (const w of V.WAY_LIST) assert.ok(V.WAYS[w] && V.NEEDS[w], w);
  assert.deepEqual(J(V.WAY_LIST.map((w) => V.NEEDS[w])), [{ img: false, end: false, refs: true, src: false }, { img: false, end: false, refs: false, src: false }, { img: true, end: true, refs: false, src: false },
    { img: false, end: false, refs: false, src: true }, { img: true, end: false, refs: false, src: true }, { img: false, end: false, refs: false, src: true }, { img: true, end: false, refs: false, src: false }]);
  for (const t of V.TOOLS) for (const m of t.models) { const W = V.waysOf(t.id, m.id); assert.ok(W.length && W.every((w) => V.WAY_LIST.includes(w)), t.id + ' ' + m.id); }
  assert.deepEqual(J(V.toolWays('higgsfield')), ['refimg', 'text', 'firstlast', 'edit', 'motion', 'ref', 'image']);
  assert.deepEqual(J(V.toolWays('veo')), ['text', 'image']);
  for (const id of ['fal', 'runway', 'kling']) assert.deepEqual(J(V.toolWays(id)), ['image'], id + ' — from the start frame (its other ways: phases ح2 / ح3)');
  // Higgsfield (decision 55): a reference-to-video = «صور + برومت» (+ «برومت بس» when the model has no text-to-video of its own)
  assert.deepEqual(J(V.waysOf('higgsfield', 'bytedance/seedance-2.5/reference-to-video')), ['refimg']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'kling-video/o3/image-reference')), ['refimg', 'text']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'xai/grok-imagine-video/v1.5/reference-to-video')), ['refimg', 'text', 'image'], 'Grok 1.5: its references, a start frame or its prompt alone');
  assert.deepEqual(J(V.waysOf('higgsfield', 'bytedance/seedance-2.5/image-to-video')), ['firstlast', 'image'], 'it takes an end frame');
  assert.deepEqual(J(V.waysOf('higgsfield', 'minimax/hailuo-2.3/standard/image-to-video')), ['image'], 'no end frame on its page');
  assert.deepEqual(J(V.waysOf('higgsfield', 'kling-video/o3/first-last-frame')), ['firstlast', 'image']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'bytedance/seedance-2.5/video-edit')), ['edit']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'higgsfield/genjutsu/object-swap/v1.0')), ['edit'], 'the product swapped into the video = the video itself changed');
  assert.deepEqual(J(V.waysOf('higgsfield', 'kling-video/v3/motion-control/pro')), ['motion']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'bytedance/seedance-2.5/reference-to-video#video')), ['ref']);
  assert.deepEqual(J(V.waysOf('higgsfield', 'higgsfield/cinema-studio/4.0#video')), ['ref'], 'Cinema Studio takes video references too');
  assert.deepEqual(J(V.companies('higgsfield', 'motion').map((c) => c.id)), ['kling', 'higgsfield']);
  assert.equal(V.endpoint(V.model('higgsfield', 'minimax/h3/reference-to-video#video')), 'minimax/h3/reference-to-video');
  assert.equal(V.endpoint(V.model('veo', 'veo-3.1-lite-generate-preview')), 'veo-3.1-lite-generate-preview');
  // the reference images (decision 54): each model's limit as its page says; what a scene needs beyond its way
  assert.deepEqual(['bytedance/seedance-2.5/reference-to-video', 'minimax/h3/reference-to-video', 'wan/v2.7/reference-to-video#video', 'kling-video/o3/video-reference', 'minimax/h3/image-to-video'].map((id) => [V.refsMin('higgsfield', id), V.refsMax('higgsfield', id)]),
    [[1, 30], [1, 9], [0, 4], [0, 4], [0, 0]]);
  assert.deepEqual([V.takesRefs('higgsfield', 'kling-video/o3/video-edit', 'edit'), V.takesRefs('higgsfield', 'kling-video/v3/motion-control/pro', 'motion'), V.takesRefs('higgsfield', 'minimax/h3/text-to-video', 'text')], [true, false, false]);
  assert.deepEqual(J(V.needsOf('higgsfield', 'higgsfield/genjutsu/object-swap/v1.0', 'edit')), { img: true, end: false, refs: false, src: true }, 'the product to swap in = its frame');
  assert.deepEqual(J(V.needsOf('higgsfield', 'bytedance/seedance-2.5/video-edit', 'edit')), { img: false, end: false, refs: false, src: true }, 'its references optional');
  assert.deepEqual(J(V.needsOf('higgsfield', 'minimax/h3/reference-to-video', 'refimg')), { img: false, end: false, refs: true, src: false });
  assert.deepEqual(J(V.needsOf('veo', 'veo-3.1-generate-preview', 'firstlast')), J(V.NEEDS.firstlast));
});

test('the ways (phase ز): a model for a way — the same model\'s workflow, its company\'s, the default, the first; the way of an old campaign', () => {
  assert.equal(V.modelFor('higgsfield', 'text', 'bytedance/seedance-2.5/image-to-video'), 'bytedance/seedance-2.5/text-to-video', 'Seedance from a frame → Seedance from words');
  assert.equal(V.modelFor('higgsfield', 'ref', 'bytedance/seedance-2.5/image-to-video'), 'bytedance/seedance-2.5/reference-to-video#video');
  assert.equal(V.modelFor('higgsfield', 'motion', 'kling-video/v3.0/pro/image-to-video'), 'kling-video/v3/motion-control/pro', 'Kling\'s own');
  assert.equal(V.modelFor('higgsfield', 'image', 'minimax/h3/text-to-video'), 'minimax/h3/image-to-video');
  assert.equal(V.modelFor('higgsfield', 'image', 'minimax-h3'), 'minimax/h3/image-to-video', 'an old id read as its API model');
  assert.equal(V.modelFor('higgsfield', 'image', ''), 'minimax/h3/image-to-video', 'the default');
  assert.equal(V.modelFor('veo', 'text', 'veo-3.1-lite-generate-preview'), 'veo-3.1-lite-generate-preview');
  assert.equal(V.modelFor('fal', 'text', ''), null, 'fal.ai makes no scene from words yet'); assert.equal(V.modelFor('nope', 'image', ''), null);
  // an old campaign (no way of its own): «من صورة» when its model makes it — its clips were all from the scene's frame
  assert.equal(V.wayOf('higgsfield', 'xai/grok-imagine-video/v1.5/reference-to-video'), 'image');
  assert.equal(V.wayOf('higgsfield', 'minimax/h3/text-to-video'), 'text');
  assert.equal(V.wayOf('higgsfield', 'kling-video/v3/motion-control/pro', 'image'), 'motion');
  assert.equal(V.wayOf('veo', 'veo-3.1-generate-preview', 'text'), 'text');
  assert.equal(V.wayOf('magnific', 'seedance-2.5', 'text'), 'text', 'Magnific makes a scene from its prompt alone (phase ح)');
  assert.equal(V.wayOf('higgsfield', 'minimax/h3/reference-to-video', 'image'), 'refimg', 'a ز1 campaign on a reference-to-video = its references now');
  assert.equal(V.modelFor('higgsfield', 'firstlast', 'minimax/hailuo-2.3/standard/image-to-video'), 'minimax/h3/image-to-video', 'Hailuo takes no end frame: MiniMax\'s that does');
});

// video tools ز2 (decision 46): the admin's default for new campaigns read against the catalog — one rule for the server and the pages
test('ز2: defaultOf reads the default for new campaigns against the catalog — a known tool, a way it makes, its model for the way, one of the four sizes, the sound the model\'s own (Safwat 7 Dec)', () => {
  const plain = (x) => JSON.parse(JSON.stringify(x)); // the catalog runs in its own realm
  assert.deepEqual(plain(V.defaultOf({ way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'native' })), { way: 'text', tool: 'veo', model: 'veo-3.1-lite-generate-preview', size: '1:1', voice: 'native' });
  assert.deepEqual(plain(V.defaultOf({ way: 'motion', tool: 'magnific', model: 'x', size: '3:2' })), { way: 'image', tool: 'magnific', model: 'bytedance-seedance-pro-2.5', size: '9:16', voice: 'native' }, 'a way the tool does not make = «صورة بداية بس»; an unknown model = its default; a size not of the four = 9:16');
  assert.deepEqual(plain(V.defaultOf({ way: 'text', tool: 'magnific', model: 'kling-2.5' })).model, 'kling-25', 'a page id of before = its slug');
  assert.equal(V.defaultOf({ way: 'motion', tool: 'higgsfield', model: 'bytedance/seedance-2.5/image-to-video' }).model, V.modelFor('higgsfield', 'motion', 'bytedance/seedance-2.5/image-to-video'));
  assert.equal(V.defaultOf({ tool: 'veo', model: 'veo-3.1-generate-preview', voice: 'eleven' }).voice, 'native', 'Safwat 7 Dec: the model\'s own sound by default — no ElevenLabs');
  for (const bad of [null, undefined, 'veo', [], {}, { tool: 'sora' }, { tool: 5 }]) assert.equal(V.defaultOf(bad), null);
  assert.deepEqual(plain(V.SIZES), ['9:16', '1:1', '4:5', '16:9']);
});

// phase ط1 (Safwat 6 Dec — decisions 64–66): the video's type instead of its way, the three tools shown, a model's durations
test('ط1: the three types on their ways, an old campaign\'s type, the tools shown in Safwat\'s order, a model\'s durations', () => {
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(V.TYPES).map((t) => [t.id, t.label, t.way, t.soon]), [['chain', 'مشاهد متصلة', 'firstlast', false], ['apart', 'مشاهد منفصلة', 'image', false], ['full', 'فيديو كامل', 'refimg', false]]);
  assert.deepEqual(['chain', 'apart', 'full', 'nope', undefined].map(V.typeWay), ['firstlast', 'image', 'refimg', 'image', 'image']);
  // an old campaign: chained clips or a start + end frame = connected, the rest separate; «فيديو كامل» open from ط2 (decision 69)
  assert.deepEqual([{ method: 'chained' }, { way: 'firstlast' }, { way: 'refimg' }, { way: 'text' }, {}, null, { type: 'apart', method: 'chained' }, { type: 'chain' }, { type: 'full' }].map(V.typeOf),
    ['chain', 'chain', 'apart', 'apart', 'apart', 'apart', 'apart', 'chain', 'full']);
  assert.deepEqual(plain(V.SHOWN), ['magnific', 'space', 'higgsfield']);
  assert.deepEqual(['magnific', 'space', 'higgsfield', 'veo', 'fal', 'runway', 'kling'].map(V.shown), [true, true, true, false, false, false, false]);
  for (const id of V.SHOWN) for (const t of V.TYPES.filter((x) => !x.soon)) assert.ok(V.modelsFor(id, t.way).length, id + ' makes ' + t.id);
  assert.deepEqual(plain(V.durations('magnific', 'kling-25')), [5, 10], 'fixed lengths');
  assert.deepEqual(plain(V.durations('higgsfield', 'minimax/h3/image-to-video')), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 'every second of its range');
  assert.deepEqual(plain(V.durations('higgsfield', 'minimax/hailuo-2.3/standard/image-to-video')), [6, 10]);
  assert.deepEqual(plain(V.durations('nope', 'x')), []);
  // every duration is one clipSeconds keeps as it is
  for (const id of V.SHOWN) for (const m of V.tool(id).models) for (const d of V.durations(id, m.id)) assert.equal(V.clipSeconds(id, m.id, d), d, id + ' ' + m.id + ' ' + d);
});

// Safwat 27 Dec («هنا مش ظاهر كل الموديلز اللي موجودة»): the menu shows every model of the tool — the unfit locked with what they make
test('menuFor: the models of the way first, then every other model once (by its name) locked with what it makes', () => {
  for (const way of ['image', 'text', 'firstlast', 'refimg']) {
    const L = V.menuFor('higgsfield', way); const ok = L.filter((e) => !e.why);
    assert.equal(ok.length, V.modelsFor('higgsfield', way).length, way);
    assert.ok(L.slice(0, ok.length).every((e) => !e.why), 'the usable first');
    const keys = L.map((e) => e.m.co + '|' + e.m.name); assert.equal(new Set(keys).size, keys.length, 'each name once');
    L.filter((e) => e.why).forEach((e) => assert.match(e.why, /^بيعمل «.+» بس$/));
  }
  assert.deepEqual(J(V.menuFor('no-such-tool', 'image')), []);
});
