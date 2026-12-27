import { test } from 'node:test'; import assert from 'node:assert/strict';
import {
  VIDEO_MODELS, modelOf, ratioOf, resolutionOf, clipSeconds, splitScenes, fitScenes, scenePrompt, toolPrompt, musicStyle, clipArgs, chainedArgs, VOICES, ttsArgs, musicArgs, MUSIC_TYPES, mixPlan, nextMix,
  videoPath, videoPathOk, parseVideo, jobView, scenesRequest, cleanScenes, MAX_SHOTS, CAMS, boardScene, boardPrompt, READ_QUESTION, readText, currentFinal,
} from '../../supabase/functions/_shared/mkt-video.js';
// The AI video's pure part (phase 9.5.5, decisions 57–61): the catalog models and their limits, the scenes and their fitting, the clip
// and multi-shot prompts, the voice and music calls, the mix plan, the stored names, the requests, Claude's scenes.
const C = 'f0000000-0000-4000-8000-000000000001';

test('the models: the catalog slugs; the ratio and resolution each takes (4:5 → 3:4, a ratio Kling lacks → 9:16); the clip seconds (Kling 5 / 10, the others clamped)', () => {
  assert.deepEqual(VIDEO_MODELS.map((m) => m.slug), ['bytedance-seedance-pro-2.5', 'bytedance-seedance-pro-2.0', 'kling-25', 'minimax-video-3_0-max']);
  assert.equal(modelOf('nope').id, 'seedance-2.5');
  assert.equal(ratioOf('4:5', 'seedance-2.5'), '3:4'); assert.equal(ratioOf('4:5', 'kling-2.5'), '9:16'); assert.equal(ratioOf('16:9', 'kling-2.5'), '16:9');
  assert.equal(resolutionOf('4K', 'seedance-2.5'), '1080p'); assert.equal(resolutionOf('4K', 'seedance-2.0'), '4K'); assert.equal(resolutionOf(null, 'minimax-h3'), '768p');
  assert.deepEqual([clipSeconds(3, 'kling-2.5'), clipSeconds(8, 'kling-2.5'), clipSeconds(2, 'seedance-2.5'), clipSeconds(40, 'seedance-2.5'), clipSeconds(20, 'seedance-2.0'), clipSeconds(3, 'minimax-h3')], [5, 10, 4, 30, 15, 5]);
});

test('splitScenes: whole seconds summing to the length, the first scenes take the rest, the old texts kept; fitScenes per model', () => {
  const s = splitScenes(15, 4, [{ idea: 'قديم', cam: 'ماكرو' }]);
  assert.deepEqual(s.map((x) => x.d), [4, 4, 4, 3]); assert.equal(s[0].idea, 'قديم'); assert.equal(s[0].cam, 'ماكرو'); assert.equal(s[3].text, '');
  assert.equal(splitScenes(50, 20).length, 8); assert.equal(splitScenes(50, 20).reduce((a, x) => a + x.d, 0), 50); assert.equal(splitScenes(300, 8).reduce((a, x) => a + x.d, 0), 240); // phase ط1: 8 × 30 s at most
  assert.deepEqual(fitScenes(splitScenes(15, 3), 'kling-2.5').map((x) => x.d), [5, 5, 5]);
  assert.deepEqual(fitScenes(splitScenes(10, 4), 'seedance-2.5').map((x) => x.d), [4, 4, 4, 4]); // 3 and 2 → the model's minimum 4
});

test('scenePrompt / clipArgs: the product as it is and no text, the camera in English, the campaign and scene ideas in Arabic, ambient sound only on an audio model; the key frame', () => {
  const w = { goal: 'منتج جديد', idea: 'كولكشن الشتا من Art craft' }; const piece = { idea: 'المخدة في القعدة' }; const scene = { d: 5, idea: 'لقطة قريبة على النقشة', cam: 'زوم بطيء', text: 'دفا' };
  const pr = scenePrompt(scene, piece, w, { notes: 'نور عصاري', audio: true });
  assert.ok(pr.includes('launching a new product') && pr.includes('«كولكشن الشتا من Art craft»') && pr.includes('This scene (in Arabic): «لقطة قريبة على النقشة»') && pr.includes('Camera: slow push-in') && pr.includes('MANDATORY instructions (in Arabic)') && pr.includes('this video\'s instructions «نور عصاري»') && pr.includes('ambient sounds only'));
  assert.ok(pr.includes('No text, captions') && !pr.includes('دفا'));
  const a = clipArgs({ model: 'seedance-2.5', size: '9:16', res: '1080p', scene, piece, w, imageRef: 'img-ref-1', folder: 'proj-1' });
  assert.deepEqual([a.slug, a.duration, a.aspectRatio, a.resolution, a.withSoundEffects, a.noMusic, a.folderReference], ['bytedance-seedance-pro-2.5', 5, '9:16', '1080p', true, true, 'proj-1']);
  // MiniMax: sound on, but «من غير موسيقى» is Seedance's switch only — Magnific refuses noMusic on it (the campaign flow fell on it, 24 Nov)
  const mm = clipArgs({ model: 'minimax-h3', size: '9:16', scene: { d: 5 }, piece: {}, w: {} });
  assert.deepEqual([mm.slug, mm.withSoundEffects, 'noMusic' in mm], ['minimax-video-3_0-max', true, false]);
  assert.deepEqual(a.keyframes, { start: { type: 'image', url: 'img-ref-1' } });
  const k = clipArgs({ model: 'kling-2.5', size: '4:5', scene: { d: 7 }, piece, w });
  assert.deepEqual([k.slug, k.duration, k.aspectRatio, k.withSoundEffects, k.keyframes], ['kling-25', 5, '9:16', undefined, undefined]);
  assert.ok(!k.prompt.includes('ambient'));
  assert.equal(clipArgs({ model: 'minimax-h3', scene: { d: 7 }, piece, w }).withSoundEffects, true);
});

test('chainedArgs: one multi-shot call on Seedance (a shot a scene, the extra scenes join the last, at most 6), the first frame a reference; none on Kling', () => {
  const scenes = Array.from({ length: 8 }, (_, i) => ({ d: 3, idea: 'مشهد ' + (i + 1), cam: 'ثابتة' }));
  const a = chainedArgs({ model: 'seedance-2.5', size: '9:16', scenes, piece: {}, w: {}, imageRef: 'ref-1' });
  assert.equal(a.multi_prompt.length, MAX_SHOTS); assert.equal(a.multi_prompt[5].duration, 12); assert.ok(a.multi_prompt[5].prompt.includes('مشهد 6 ثم مشهد 7 ثم مشهد 8'));
  assert.equal(a.duration, 30); assert.deepEqual(a.references, [{ type: 'image', url: 'ref-1' }]); assert.equal(a.prompt, undefined);
  assert.equal(chainedArgs({ model: 'kling-2.5', scenes, piece: {}, w: {} }), null);
  assert.equal(chainedArgs({ model: 'seedance-2.5', scenes: [], piece: {}, w: {} }), null);
});

test('the voice and the music: the catalog ids, ElevenLabs v3 with the text as written (≤ 1500), Lyria 3 with the type\'s prompt', () => {
  assert.equal(VOICES.length, 5); assert.equal(ttsArgs({ text: '  ', voice: 'm-eg-1' }), null);
  const t = ttsArgs({ text: 'الدفا الحقيقي من إيد صانعة مصرية', voice: 'f-ar-1', folder: 'p' });
  assert.deepEqual([t.voiceId, t.model, t.source, t.folderReference, t.text], [352, 'eleven_v3', 'catalog', 'p', 'الدفا الحقيقي من إيد صانعة مصرية']);
  assert.equal(ttsArgs({ text: 'x', voice: 'nope' }).voiceId, 1171);
  const m = musicArgs({ type: 'شرقي حديث' }); assert.equal(m.model, 'google-lyria-3'); assert.ok(m.prompt.includes('oud') && m.prompt.includes('no vocals'));
  assert.ok(musicArgs({ type: 'x' }).prompt.includes('acoustic')); assert.equal(MUSIC_TYPES.length, 4);
});

test('mixPlan local (Safwat 7 Dec — a video of another tool cut on our own server): the clips by their files in scene order, no Magnific creation needed; the music and the voice-over by their files when kept here (14 Dec)', () => {
  const C2 = C + '/vid-V1-s';
  const J = [{ kind: 'clip', scene: 0, status: 'done', path: C2 + '1-a.mp4', creation_ref: null }, { kind: 'clip', scene: 1, status: 'done', path: C2 + '2-b.mp4', creation_ref: null }];
  assert.deepEqual(mixPlan(J, [{}, {}], 'separate', { native: true, local: true }), { clips: [C2 + '1-a.mp4', C2 + '2-b.mp4'], voice: null, music: null, steps: ['concat'], mute: true });
  assert.deepEqual(mixPlan(J, [{}, {}], 'separate', { native: true }), { error: 'clips' }, 'the Magnific plan wants their creations');
  assert.deepEqual(mixPlan([J[0], { ...J[1], path: null }], [{}, {}], 'separate', { local: true }), { error: 'clips' }, 'a clip not kept here');
  // a music made on Magnific and kept here: its file (laid on our server); one never kept here: its creation (mixed on Magnific)
  const M = [...J, { kind: 'music', status: 'done', creation_ref: 'mu-1', path: C + '/vid-V1-mu-x.mp3' }];
  assert.deepEqual(mixPlan(M, [{}, {}], 'separate', { native: true, local: true }), { clips: [C2 + '1-a.mp4', C2 + '2-b.mp4'], voice: null, music: C + '/vid-V1-mu-x.mp3', steps: ['concat', 'music'], mute: true });
  assert.equal(mixPlan([...J, { kind: 'music', status: 'done', creation_ref: 'mu-1', path: null }], [{}, {}], 'separate', { local: true }).music, 'mu-1');
  // an upload kept here only (no Magnific creation): its file
  const U = [...J, { kind: 'upload', status: 'done', creation_ref: null, path: C + '/vid-V1-up12-y.m4a', data: { role: 'music' } }];
  assert.equal(mixPlan(U, [{}, {}], 'separate', { local: true }).music, C + '/vid-V1-up12-y.m4a');
});

test('Safwat 14 Dec («عايز المزيكا تبقي واحدة ف الفيديو كامل ف كل الحالات»): a video of several clips is muted — one music under it all; a one-take video keeps its own sound', () => {
  const two = [{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'c0' }, { kind: 'clip', scene: 1, status: 'done', creation_ref: 'c1' }];
  const mu = { kind: 'music', status: 'done', creation_ref: 'mu' }; const vo = { kind: 'upload', status: 'done', creation_ref: 'vo', data: { role: 'voice' } };
  // several clips, the music only: the music alone at its own level over the muted cut
  const A = mixPlan([...two, mu], [{}, {}], 'separate', { native: true });
  assert.deepEqual(A, { clips: ['c0', 'c1'], voice: null, music: 'mu', steps: ['concat', 'music'], mute: true });
  assert.deepEqual(nextMix(['concat', 'music'], 0, A), { step: 1, audio: 'mu', audioVolume: 100, videoVolume: 0, role: 'music' });
  // several clips with a voice-over: the clips at 0 under it (whatever the sound option), the music then under the voice
  const B = mixPlan([...two, mu, vo], [{}, {}], 'separate', {});
  assert.equal(B.silent, true); assert.equal(B.mute, true);
  assert.equal(nextMix(['cut', 'voice', 'music'], 0, B).videoVolume, 0, 'no clip\'s own sound under the voice-over');
  assert.deepEqual(nextMix(['cut', 'voice', 'music'], 1, B), { step: 2, audio: 'mu', audioVolume: 35, videoVolume: 100, role: 'music' }, 'the music under the voice');
  // several clips with nothing over them: muted all the same (the cut keeps no clip's sound)
  assert.equal(mixPlan(two, [{}, {}], 'chained', {}).mute, undefined, 'chained = one clip: not joined');
  assert.equal(mixPlan(two, [{}, {}], 'separate', {}).mute, true);
  // a one-take video (one clip): its own sound kept — the music under it as before
  const one = [{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'c0' }, mu];
  const O = mixPlan(one, [{}], 'separate', { native: true });
  assert.equal('mute' in O, false); assert.deepEqual(nextMix(['cut', 'music'], 0, O), { step: 1, audio: 'mu', audioVolume: 35, videoVolume: 100, role: 'music' });
  assert.equal('mute' in mixPlan([{ kind: 'clip', scene: null, status: 'done', creation_ref: 'all' }, mu], [{}, {}, {}], 'full'), false, '«فيديو كامل» is one take');
});

test('mixPlan: the clips in scene order (the last done one a scene), the voice and the music when they are done; chained = the whole clip; a missing clip = error', () => {
  const J = [{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'c0a' }, { kind: 'clip', scene: 0, status: 'done', creation_ref: 'c0b' }, { kind: 'clip', scene: 1, status: 'done', creation_ref: 'c1' },
    { kind: 'voice', status: 'done', creation_ref: 'v1' }, { kind: 'music', status: 'failed', creation_ref: 'm0' }, { kind: 'upload', status: 'done', creation_ref: 'u1', data: { role: 'music' } }];
  assert.deepEqual(mixPlan(J, [{}, {}], 'separate'), { clips: ['c0b', 'c1'], voice: 'v1', music: 'u1', steps: ['concat', 'voice', 'music'], mute: true, silent: true });
  assert.deepEqual(mixPlan(J, [{}, {}, {}], 'separate'), { error: 'clips' });
  assert.deepEqual(mixPlan([{ kind: 'clip', scene: null, status: 'done', creation_ref: 'all' }], [{}, {}], 'chained'), { clips: ['all'], voice: null, music: null, steps: [] });
  assert.deepEqual(mixPlan([{ kind: 'clip', scene: 0, status: 'running', creation_ref: 'x' }], [{}], 'separate'), { error: 'clips' });
  // video tools decision 8 (Safwat 30 Nov): «تعليق مصري (ElevenLabs) فوق مقاطع صامتة» — the clips muted under the voice-over only
  const P = mixPlan(J, [{}, {}], 'separate', { silent: true }); assert.equal(P.silent, true);
  assert.equal(nextMix(['cut', 'voice', 'music'], 0, P).videoVolume, 0); assert.equal(nextMix(['cut', 'voice', 'music'], 1, P).videoVolume, 100, 'the music over the mixed video');
  assert.equal(nextMix(['cut', 'voice'], 0, mixPlan(J, [{}, {}], 'separate')).videoVolume, 0, 'Safwat 14 Dec: several clips — never their own sound, even under the voice');
  const J1 = [{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'c0' }, { kind: 'voice', status: 'done', creation_ref: 'v1' }];
  assert.equal(nextMix(['cut', 'voice'], 0, mixPlan(J1, [{}], 'separate')).videoVolume, 60, 'one clip: the model\'s own sound under the voice, as before');
  assert.equal('silent' in mixPlan([{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'c' }], [{}], 'separate', { silent: true }), false, 'no voice-over = nothing muted');
  // «صوت الموديل نفسه»: no voice-over mixed in (a done one stays out), the music still on top
  assert.deepEqual(mixPlan(J, [{}, {}], 'separate', { native: true }), { clips: ['c0b', 'c1'], voice: null, music: 'u1', steps: ['concat', 'music'], mute: true });
});

test('the stored names and the requests: vid-<piece>-<part>-<stamp>.<ext> inside the campaign; parseVideo per action; jobView without the link', () => {
  assert.equal(videoPath(C, 'V1', 's2', 'ab12', 'mp4'), C + '/vid-V1-s2-ab12.mp4');
  assert.ok(videoPathOk(C, C + '/vid-V1-mix-ab12.mp4') && videoPathOk(C, C + '/vid-V12-up1-x_y.m4a') && !videoPathOk(C, C + '/gen-P1-1.png') && !videoPathOk('other', C + '/vid-V1-mix-1.mp4'));
  assert.equal(parseVideo('clip', { campaign_id: 'x', piece: 'V1' }).field, 'campaign_id');
  assert.equal(parseVideo('clip', { campaign_id: C, piece: 'P1' }).field, 'piece');
  assert.equal(parseVideo('clip', { campaign_id: C, piece: 'V1', scene: 8 }).field, 'scene');
  assert.deepEqual(parseVideo('clip', { campaign_id: C.toUpperCase(), piece: 'V1' }).req, { campaignId: C, piece: 'V1', scene: null });
  assert.equal(parseVideo('voice', { campaign_id: C, piece: 'V1', voice: 'm-eg-1', text: ' ' }).field, 'text');
  assert.equal(parseVideo('voice', { campaign_id: C, piece: 'V1', voice: 'x', text: 'y' }).field, 'voice');
  assert.equal(parseVideo('music', { campaign_id: C, piece: 'V1', type: 'روك' }).field, 'type');
  assert.equal(parseVideo('upload', { campaign_id: C, piece: 'V1', path: C + '/vid-V1-up1-a.mp3', role: 'voice' }).req.role, 'voice');
  assert.equal(parseVideo('upload', { campaign_id: C, piece: 'V1', path: 'x', role: 'voice' }).field, 'path');
  assert.equal(parseVideo('nope', { campaign_id: C, piece: 'V1' }).field, 'action');
  assert.deepEqual(jobView({ id: '3', kind: 'clip', scene: 1, status: 'done', creation_ref: 'r', url: 'https://secret', path: 'p', bytes: '10', error: null, data: { model: 'x' }, created_at: 't', done_at: null }), { id: 3, kind: 'clip', scene: 1, status: 'done', ref: 'r', path: 'p', bytes: 10, error: null, data: { model: 'x' }, createdAt: 't', doneAt: null });
});

test('the scenes by Claude: the request carries the campaign and the count, the schema the camera moves; cleanScenes keeps the count and the fitted durations, tames the text', () => {
  const r = scenesRequest({ model: 'm', effort: 'low', w: { goal: 'منتج جديد', idea: 'كولكشن الشتا' }, piece: { idea: 'المخدة' }, n: 3, dur: 15, voice: true, notes: 'نور دافي' });
  const t = r.messages[0].content[0].text;
  assert.ok(t.includes('Campaign idea: كولكشن الشتا') && t.includes('Scenes: 3') && t.includes('Write exactly 3 scenes for a 15-second video, and the voice-over script.') && t.includes('Instructions: نور دافي'));
  assert.deepEqual(r.output_config.format.schema.properties.scenes.items.properties.cam.enum, CAMS);
  assert.ok(scenesRequest({ model: 'm', effort: 'low', n: 2, dur: 10, voice: false }).messages[0].content[0].text.includes('no voice-over'));
  // Safwat 12 Dec: the storyboard writer keeps a logo, a sign or words out of the idea (the video model drew «ibtekr.club» wrong)
  assert.ok(scenesRequest({ model: 'm', effort: 'low', n: 2, dur: 10 }).system[0].text.includes('never a logo, a sign or written words in the picture: those go in text'));
  const c = cleanScenes({ scenes: [{ idea: 'أ', text: 'كلام طويل جدًا '.repeat(10), cam: 'زوم بطيء' }, { idea: 'ب', text: '', cam: 'x' }], voice: 'الدفا' }, { n: 3, dur: 15, model: 'kling-2.5' });
  assert.deepEqual(c.scenes.map((s) => [s.n, s.d, s.idea, s.cam]), [[1, 5, 'أ', 'زوم بطيء'], [2, 5, 'ب', 'ثابتة'], [3, 5, '', 'ثابتة']]);
  assert.ok(c.scenes[0].text.length <= 60); assert.equal(c.voice, 'الدفا');
  assert.equal(cleanScenes(null, { n: 1, dur: 5, model: 'seedance-2.5' }).scenes[0].d, 5);
});

// comments decisions 33 and 65: the page sets a scene's seconds itself — its rule must be the server's
test('the page\'s scene seconds are the server\'s: the same clip range a model, the same nearest seconds, the same 30 s a video', async () => {
  const { loadUmd } = await import('../helpers/load-umd.mjs');
  const W = loadUmd(new URL('../../app/js/pages/marketing-domain.js', import.meta.url));
  const { MAX_DUR } = await import('../../supabase/functions/_shared/mkt-video.js');
  assert.equal(W.VIDEO_MAX, MAX_DUR);
  assert.deepEqual(Object.keys(W.CLIP).sort(), VIDEO_MODELS.map((m) => m.id).sort());
  for (const m of VIDEO_MODELS) {
    assert.deepEqual(JSON.parse(JSON.stringify(W.CLIP[m.id])), m.fixed ? { fixed: m.fixed } : { min: m.min, max: m.max }, m.id);
    for (let d = 0; d <= 40; d++) assert.equal(W.clipSeconds(d, m.id), clipSeconds(d, m.id), m.id + ' ' + d);
  }
});

// Video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decisions 56–57 — Safwat 5 Dec: «صور + برومت · برومت فقط ·
// صور بداية + صورة نهاية · فيديو مرجعي · صورة بداية فقط — كلهم + برومت»): one scene's video_generate arguments on Magnific by its way
test('mgArgs: a scene by its way — the start (and end) frame as keyframes, the reference images typed and up to the model\'s count, a reference video first, words alone; never keyframes with references; 720p unless picked and never a quality the end frame is refused at; null when the way lacks what it needs', async () => {
  const { mgArgs } = await import('../../supabase/functions/_shared/mkt-video.js');
  const { loadUmd } = await import('../helpers/load-umd.mjs');
  const V = loadUmd(new URL('../../app/js/pages/video-tools.js', import.meta.url));
  const SD = V.model('magnific', 'bytedance-seedance-pro-2.5'); const KL = V.model('magnific', 'kling-25'); const MM = V.model('magnific', 'minimax-video-3_0-max');
  const scene = { n: 1, d: 5, idea: 'المخدة على الكنبة', cam: 'زوم بطيء' }; const piece = { idea: 'ريل الشتا' }; const w = { idea: 'كولكشن الشتا' };
  const at = (spec, way, keys, extra = {}) => mgArgs({ spec, way, size: '9:16', quality: undefined, scene, piece, w, notes: '', keys, folder: 'proj-1', ...extra });
  const refs = Array.from({ length: 12 }, (_, i) => ({ type: i ? 'image' : 'product', url: 'cr-' + i }));
  // «صورة بداية بس»: the start frame, no references
  const a = at(SD, 'image', { start: 'cr-start', refs });
  assert.deepEqual([a.slug, a.duration, a.aspectRatio, a.resolution, a.keyframes, a.references, a.withSoundEffects, a.noMusic, a.folderReference],
    ['bytedance-seedance-pro-2.5', 5, '9:16', '720p', { start: { type: 'image', url: 'cr-start' } }, undefined, true, true, 'proj-1']);
  assert.ok(a.prompt.includes('«المخدة على الكنبة»'));
  // «صورة بداية + صورة نهاية»: both frames — Kling 2.5 refuses an end frame at 720p, so 1080p
  const f = at(KL, 'firstlast', { start: 'cr-start', end: 'cr-end' });
  assert.deepEqual([f.keyframes, f.resolution, f.duration, f.withSoundEffects], [{ start: { type: 'image', url: 'cr-start' }, end: { type: 'image', url: 'cr-end' } }, '1080p', 5, undefined]);
  assert.equal(at(KL, 'image', { start: 'cr-start' }).resolution, '720p', 'its start frame alone at 720p');
  assert.equal(at(KL, 'firstlast', { start: 'cr-start', end: 'cr-end' }, { quality: '1080p' }).resolution, '1080p');
  // «صور + برومت»: the references by their own type (one the model has not = image), up to its count; no keyframes
  const r = at(SD, 'refimg', { start: 'cr-start', refs });
  assert.deepEqual([r.keyframes, r.references.length, r.references[0], r.references[1]], [undefined, 12, { type: 'product', url: 'cr-0' }, { type: 'image', url: 'cr-1' }]);
  const mm = at(MM, 'refimg', { refs });
  assert.deepEqual([mm.references.length, mm.references[0].type, mm.resolution, mm.withSoundEffects], [9, 'image', '768p', true], 'MiniMax: nine, no product type, its sound required');
  // «برومت بس»: the words alone
  const t = at(SD, 'text', { start: 'cr-start', refs });
  assert.deepEqual([t.keyframes, t.references], [undefined, undefined]);
  // «مرجع لمقطع جديد»: the video first, then the references
  const v = at(SD, 'ref', { video: 'cr-vid', refs: refs.slice(0, 2) });
  assert.deepEqual(v.references, [{ type: 'video', url: 'cr-vid' }, { type: 'product', url: 'cr-0' }, { type: 'image', url: 'cr-1' }]);
  // what the way needs and has not got — and a way Magnific does not make (a video changed = video_modify, not this)
  assert.deepEqual([at(SD, 'image', {}), at(SD, 'firstlast', { start: 'cr-start' }), at(SD, 'refimg', { start: 'cr-start' }), at(SD, 'ref', { refs }), at(KL, 'ref', { video: 'cr-vid' }),
    at(SD, 'edit', { video: 'cr-vid' }), at(SD, 'motion', { start: 'cr-start', video: 'cr-vid' }), mgArgs({ spec: null, way: 'text', keys: {} })], [null, null, null, null, null, null, null, null]);
  // the seconds the model takes; the ratio nearest the size (4:5 → 3:4; one it has not → 9:16)
  assert.deepEqual([at(KL, 'image', { start: 's' }, { scene: { ...scene, d: 8 } }).duration, at(SD, 'image', { start: 's' }, { scene: { ...scene, d: 40 } }).duration], [10, 30]);
  assert.deepEqual([at(SD, 'text', {}, { size: '4:5' }).aspectRatio, at(KL, 'text', {}, { size: '4:5' }).aspectRatio], ['3:4', '9:16']);
});

// phase ط2 (Safwat 6 Dec — decisions 69–72): «فيديو كامل» — the storyboard as one scene, its prompt, one clip, the reference video read
test('ط2: boardScene — the shots\' frames first in order then the product files (no repeat), the piece\'s seconds; a shot with no frame = null', () => {
  const p = { dur: 12, refText: 'لقطة قريبة بطيئة', use: [{ t: 'file', path: C + '/p1.png' }, { t: 'product', id: 55 }, { t: 'link', url: 'https://x' }],
    scenes: [{ img: C + '/s1.png', idea: 'الكنبة من بعيد', text: 'جديد', cam: 'زووم إن' }, { img: C + '/s2.png', idea: 'القماش قريب', cam: 'تلقائي' }] };
  const vs = boardScene(p, { use: [{ t: 'file', path: C + '/s1.png' }, { t: 'file', path: C + '/m.png' }] });
  assert.deepEqual(vs.refs, [{ t: 'file', path: C + '/s1.png' }, { t: 'file', path: C + '/s2.png' }, { t: 'file', path: C + '/p1.png' }, { t: 'product', id: 55 }, { t: 'file', path: C + '/m.png' }]);
  assert.equal(vs.d, 12); assert.equal(vs.cam, 'تلقائي'); assert.equal(vs.refText, 'لقطة قريبة بطيئة');
  assert.deepEqual(vs.board, [{ idea: 'الكنبة من بعيد', text: 'جديد', cam: 'زووم إن' }, { idea: 'القماش قريب', text: '', cam: 'تلقائي' }]);
  assert.match(vs.idea, /لقطة 1 \(زووم إن\): الكنبة من بعيد · لقطة 2: القماش قريب/);
  assert.equal(boardScene({ scenes: [{ img: C + '/a.png' }, { idea: 'x' }] }), null, 'a shot without its frame');
  assert.equal(boardScene({ scenes: [] }), null); assert.equal(boardScene(null), null);
});

test('ط2: the storyboard\'s prompt — one continuous video, the shots in order with their camera (تلقائي = the best move), the reference video\'s words, no speech', () => {
  const vs = boardScene({ dur: 10, idea: 'فيديو الكنبة', refText: 'حركة بطيئة ودافية', scenes: [{ img: C + '/a.png', idea: 'من بعيد', cam: 'تلقائي' }, { img: C + '/b.png', idea: 'قريب', cam: 'ثابتة' }] });
  const t = scenePrompt(vs, { idea: 'فيديو الكنبة' }, { idea: 'عرض الشتا', goal: 'مبيعات' }, { audio: true });
  assert.match(t, /ONE continuous video/); assert.match(t, /Shot 1 \(camera: the move that shows the product best\): «من بعيد»\. Shot 2 \(camera: static camera\): «قريب»\./);
  assert.match(t, /A reference video, described \(in Arabic\).*حركة بطيئة ودافية/); assert.match(t, /no speech/); assert.match(t, /فيديو الكنبة/);
  assert.equal(boardPrompt(vs, {}, {}, {}), boardPrompt(vs, {}, {}, {}), 'the same storyboard, the same prompt');
  assert.doesNotMatch(boardPrompt(boardScene({ scenes: [{ img: 'x', idea: 'a' }] }), {}, {}, {}), /reference video/, 'no reference video, no line');
});

test('ط2: one clip — the mix plan takes the last whole clip (scene null) with no cut; read is a video action; the answer of video_analyze read as words', () => {
  const jobs = [{ kind: 'clip', scene: null, status: 'done', creation_ref: 'old' }, { kind: 'clip', scene: null, status: 'done', creation_ref: 'c1' }, { kind: 'music', status: 'done', creation_ref: 'mu' }];
  assert.deepEqual(mixPlan(jobs, [{}, {}, {}], 'full'), { clips: ['c1'], voice: null, music: 'mu', steps: ['music'] });
  assert.deepEqual(mixPlan(jobs.slice(0, 2), [{}, {}], 'full'), { clips: ['c1'], voice: null, music: null, steps: [] }, 'the clip is the video');
  assert.deepEqual(mixPlan([{ kind: 'clip', scene: 0, status: 'done', creation_ref: 'x' }], [{}], 'full'), { error: 'clips' }, 'a shot is no clip');
  assert.deepEqual(parseVideo('read', { campaign_id: C, piece: 'V1' }), { req: { campaignId: C, piece: 'V1' } });
  assert.equal(parseVideo('read', { campaign_id: 'x', piece: 'V1' }).error, 'bad_request');
  assert.match(READ_QUESTION, /الكاميرا/);
  assert.equal(readText({ structuredContent: { answer: '  لقطتين  ' } }), 'لقطتين');
  assert.equal(readText({ structuredContent: { data: { summary: 'ملخص' } } }), 'ملخص');
  assert.equal(readText({ content: [{ type: 'text', text: 'سطر 1' }, { type: 'image' }, { type: 'text', text: 'سطر 2' }] }), 'سطر 1\nسطر 2');
  assert.equal(readText({ content: [{ type: 'text', text: 'x'.repeat(2000) }] }).length, 1500);
  assert.equal(readText(null), '');
});

test('ط2: Claude\'s storyboard — the shots of ONE video with the reference video\'s words; its shots keep the split seconds (no clip fitting)', () => {
  const r = scenesRequest({ model: 'm', effort: 'low', w: { idea: 'x' }, piece: { idea: 'y' }, n: 4, dur: 15, full: true, refText: 'إيقاع سريع' });
  const t = r.messages[0].content[0].text;
  assert.match(t, /Reference video \(described\): إيقاع سريع/); assert.match(t, /storyboard shots for ONE continuous 15-second video/);
  assert.doesNotMatch(scenesRequest({ model: 'm', effort: 'low', w: {}, piece: {}, n: 2, dur: 10 }).messages[0].content[0].text, /storyboard|Reference video/);
  const a = cleanScenes({ scenes: [{ idea: 'a', cam: 'ثابتة' }, { idea: 'b' }, { idea: 'c' }] }, { n: 3, dur: 10, model: 'kling-25', full: true });
  assert.deepEqual(a.scenes.map((s) => s.d), splitScenes(10, 3).map((s) => s.d));
});

// Safwat 12 Dec («الفيديو مش جاهز للنشر خالص»): a clip's words on a tool other than Magnific — Magnific's own, never the scene's
// on-screen words for the model to write (it wrote «كل قطعة اليد صانحها»), the piece's music the model's own on a one-take video, the
// scene's sounds steady to the last frame otherwise, and the most needed parts kept when a tool's limit is short
test('toolPrompt / musicStyle: no on-screen words, the brand and the product rule, the music on one take, the scene\'s sounds otherwise, the limit drops the campaign first', () => {
  const w = { goal: 'منتج جديد', idea: 'حملة الشغل اليدوي ' + 'تفاصيل '.repeat(40) };
  const p = { idea: 'ريل في ورشة', music: { src: 'library', type: 'شرقي حديث' } };
  const sc = { idea: 'لقطة قريبة لإيدين الصانع', text: 'كل قطعة بإيد صانعها', cam: 'ماكرو' };
  const one = toolPrompt(sc, p, w, { way: 'image', audio: true, music: musicStyle(p.music), notes: 'نور الصبح' }, 2500);
  assert.ok(!one.includes('كل قطعة بإيد صانعها') && !/on-screen/i.test(one), 'the on-screen words are never sent');
  assert.match(one, /No text, captions, subtitles, logos or watermarks in the frame\. Never write any Arabic or English words on the screen — any logo, sign or written words the ideas below mention are left out of the picture\./);
  assert.ok(!one.includes('Join the shots'), 'one scene: no transitions to join');
  assert.match(one, /must stay exactly as it is/); assert.match(one, /Camera: macro close-up detail\./); assert.match(one, /«نور الصبح»/);
  assert.match(one, /Audio: modern Arabic oriental background music.* one continuous track from the first frame to the last \(no fade in, no fade out\)/);
  assert.match(one, /The campaign idea \(in Arabic\)/);
  const amb = toolPrompt(sc, p, w, { way: 'image', audio: true }, 2500);
  assert.match(amb, /Audio: the natural sounds of the scene only, steady from the first frame to the last \(no fade in, no fade out\); no music/);
  assert.ok(!toolPrompt(sc, p, w, { way: 'image', audio: false }, 2500).includes('Audio:'), 'a silent clip says nothing of sound');
  const short = toolPrompt(sc, p, w, { way: 'image', audio: true, music: musicStyle(p.music) }, 1000);
  assert.ok(short.length <= 1000 && short.includes('«لقطة قريبة لإيدين الصانع»') && short.includes('Audio:') && !short.includes('The campaign idea'), short);
  // «فيديو كامل»: the storyboard's shots in order on the full rule, the reference video's words kept
  const vs = { board: [{ idea: 'الإيدين بتنقش', cam: 'ماكرو' }, { idea: 'الرحل في الصالة', cam: 'زوم بطيء' }], refText: 'لقطات هادية' };
  const full = toolPrompt(vs, p, w, { way: 'refimg', audio: true, music: musicStyle(p.music) }, 2500);
  assert.match(full, /Make ONE continuous video .* Shot 1 \(camera: macro close-up detail\): «الإيدين بتنقش»\. Shot 2 \(camera: slow push-in\): «الرحل في الصالة»\./);
  assert.match(full, /A reference video, described/);
  // Safwat 12 Dec («الترانزيشن مش حلو»): the shots of one take joined smoothly — a storyboard of one shot has nothing to join
  assert.match(full, /Join the shots with smooth, motivated transitions in the same take \(a camera move or a match on the product\), never a hard cut or a jump\. The storyboard/);
  assert.ok(!toolPrompt({ board: [{ idea: 'الإيدين بتنقش', cam: 'ماكرو' }] }, p, w, { way: 'refimg', audio: true }, 2500).includes('Join the shots'));
  assert.equal(musicStyle({ src: 'library', type: 'أخرى', prompt: 'بيانو هادي' }), 'background music in this style: بيانو هادي, instrumental');
  assert.equal(musicStyle({ src: 'upload', type: 'شرقي حديث' }), null); assert.equal(musicStyle({ src: 'none' }), null); assert.equal(musicStyle(null), null);
  assert.equal(musicStyle({ src: 'library', type: 'مش موجود' }), musicStyle({ src: 'library', type: MUSIC_TYPES[0] }));
});

// Safwat 12 Dec: a piece switched to «فيديو كامل» showed the old cut as ready (the poll's final = the last final whatever it was made
// from), so «خلّص الفيديو» never came back — the finished video only while its clips, voice-over and music are the piece's now
test('currentFinal: the last final only while its clips, voice-over and music are the ones the piece would be put together from', () => {
  const sc = [{ d: 5 }, { d: 5 }]; const P = (n) => 'c/vid-V1-' + n + '.mp4';
  const clip = (id, scene, path, ref) => ({ id, kind: 'clip', scene, status: 'done', path, creation_ref: ref ?? null, data: {} });
  const cut = { id: 3, kind: 'assemble', status: 'done', path: P('cut'), data: { plan: { clips: [P('s1'), P('s2')], voice: null, music: null, steps: ['concat'] }, final: true, local: true } };
  const jobs = [clip(1, 0, P('s1')), clip(2, 1, P('s2')), cut];
  assert.equal(currentFinal(jobs, sc, 'separate', { native: true }), cut, 'the cut of its clips');
  assert.equal(currentFinal(jobs, sc, 'full', { native: true }), null, 'switched to «فيديو كامل» with no clip of it yet');
  const all = clip(4, null, P('all'));
  assert.equal(currentFinal([...jobs, all], sc, 'full', { native: true }), null, 'the one-take clip made: the old cut is not its video');
  const one = { id: 5, kind: 'assemble', status: 'done', path: P('all'), data: { plan: { clips: [P('all')], voice: null, music: null, steps: [] }, final: true, local: true } };
  assert.equal(currentFinal([...jobs, all, one], sc, 'full', { native: true }), one);
  assert.equal(currentFinal([...jobs, clip(6, 0, P('s1b'))], sc, 'separate', { native: true }), null, 'a scene made again');
  // a final mixed on Magnific (creation refs) — a music made after it = not current; a voice-over on the model's own sound is not mixed
  const mix = { id: 7, kind: 'mix', status: 'done', path: P('mix'), creation_ref: 'M', data: { plan: { clips: ['A', 'B'], voice: null, music: 'MU1', steps: ['concat', 'music'] }, final: true } };
  const base = [clip(1, 0, P('s1'), 'A'), clip(2, 1, P('s2'), 'B'), { id: 3, kind: 'music', status: 'done', creation_ref: 'MU1', data: {} }, mix];
  assert.equal(currentFinal(base, sc, 'separate', { native: true }), mix);
  assert.equal(currentFinal([...base, { id: 8, kind: 'music', status: 'done', creation_ref: 'MU2', data: {} }], sc, 'separate', { native: true }), null);
  assert.equal(currentFinal([...base, { id: 9, kind: 'voice', status: 'done', creation_ref: 'VO', data: {} }], sc, 'separate', { native: true }), mix, 'the model\'s own sound: no voice-over in the plan');
  assert.equal(currentFinal([...base, { id: 9, kind: 'voice', status: 'done', creation_ref: 'VO', data: {} }], sc, 'separate', { silent: true }), null, 'an uploaded voice-over made after it');
  const old = { id: 10, kind: 'mix', status: 'done', path: P('old'), data: { final: true } };
  assert.equal(currentFinal([clip(1, 0, P('s1')), old], sc, 'separate'), old, 'an older final with no plan stays as it was');
  assert.equal(currentFinal([], sc, 'full'), null); assert.equal(currentFinal(null, sc, 'full'), null);
});
