// phase ط3 (Safwat 6 Dec — «اختبار»: «اعمل اختبارات لكل حاجة … اكني شغال علي موقع الاداة نفسه» · «من غير صرف»): a test campaign's
// tools — Magnific's MCP, Higgsfield's API, the image makers, ElevenLabs — answered here in their own shapes (a job queued, then done,
// then its file), so the whole flow runs as it does for real and nothing is asked of a tool or spent. The files are test-media.js's.
// Pure: no database, no network — ai-images swaps its tools for these when the campaign is a test one (state.test = true).
import { testPng, testMp4, testMp3 } from './test-media.js';

// where a test result "lives": on Magnific's own import host (the result links pass the host check as real ones do) under a path no
// real creation has, and a Higgsfield link on a host that never resolves — both answered by testFetch, never fetched
export const TEST_HOST = 'pikaso.cdnpk.net';
export const TEST_PREFIX = 'https://' + TEST_HOST + '/ibtekr-test/';
export const TEST_HF = 'https://test.higgsfield.invalid/';
export const TEST_PUT = 'https://test.invalid/put/';
export const isTestUrl = (u) => typeof u === 'string' && (u.startsWith(TEST_PREFIX) || u.startsWith(TEST_HF) || u.startsWith(TEST_PUT));
const rid = (kind) => kind + '-test' + crypto.randomUUID().replace(/-/g, '').slice(0, 20);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** A test creation's link: an audio creation (vo- / mu-) an MP3, an image upload a PNG, the rest an MP4. */
export const testUrl = (id) => TEST_PREFIX + id + (/^(vo|mu)-/.test(id) ? '.mp3' : /^(up|im)-/.test(id) ? '.png' : '.mp4'); // im-: a campaign image (phase ي2)
// what «اقرا الفيديو بالـ AI» answers in a test campaign (video_analyze)
export const TEST_READ = 'اختبار: لقطتين — واحدة قريبة على المنتج بحركة بطيئة، وواحدة من بعيد للقعدة كلها؛ نور دافي وإيقاع هادي.';

/** fetch for a test campaign: a test link answers with the test file (a PUT to an upload link = 200); every other link is real. */
export function testFetch(real) {
  return async (input, init) => {
    const u = String(typeof input === 'string' ? input : input && input.url ? input.url : input);
    if (!isTestUrl(u)) return real(input, init);
    if (init && String(init.method || '').toUpperCase() === 'PUT') return new Response(null, { status: 200 });
    const ext = (u.split('?')[0].split('.').pop() || '').toLowerCase();
    const bytes = ext === 'mp3' ? testMp3() : ext === 'png' ? await testPng(540, 960) : testMp4();
    const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'png' ? 'image/png' : 'video/mp4';
    return new Response(bytes, { status: 200, headers: { 'content-type': type, 'content-length': String(bytes.length) } });
  };
}

// the tools a generation queues a creation for (video_generate, the audio, the cut and the mixes) — the kind its id starts with
const QUEUES = { video_generate: 'clip', audio_tts: 'vo', audio_music_generate: 'mu', video_concatenate: 'cut', video_audio_mix: 'mix', images_generate: 'im' };
/**
 * Magnific's MCP for a test campaign: the same answers' shapes (an upload's identifier, a queued creation, a price from simulate_cost —
 * 100 credits a second —, creations_wait completed with a test link, video_analyze's answer). The OAuth and the reads that spend nothing
 * (the live models list, the balance) stay the real bridge's; a tool the flow does not use answers an error (the caller's BridgeError path).
 */
export function testBridge(real, realToken) {
  const calls = [];
  const callTool = async (token, name, args, opts) => {
    calls.push(name);
    const a = isObj(args) ? args : {};
    // Safwat 7 Dec («عايز الكريديتس الحقيقية تبان هنا ف كل توليد»): the price is Magnific's own — simulate_cost is a read, never a
    // charge — asked of the real account when it is linked; not linked / no answer = the test's own number below
    if (name === 'simulate_cost' && real && typeof realToken === 'function') {
      try { const r = await real.callTool(await realToken(), name, args, opts); calls.push('simulate_cost:real'); return r; } catch { /* the test's number */ }
    }
    if (name === 'creations_upload_image') return { identifier: rid('up') };
    if (name === 'creations_request_upload') return { url: TEST_PUT + rid('u'), path: 'tmp/' + rid('u') };
    if (name === 'creations_finalize_upload') return { creations: [{ identifier: rid('up') }] };
    if (QUEUES[name]) return { creations: [{ identifier: rid(QUEUES[name]) }] };
    if (name === 'simulate_cost' && a.tool === 'images_generate') return { credits: 40, isUnlimited: false, certainty: 'exact', payment: { coverage: 'partial', userPayableCredits: 40, certainty: 'exact' } }; // phase ي2: an image
    if (name === 'simulate_cost') { const d = Number(isObj(a.arguments) ? a.arguments.duration : 0) || 5; return { credits: d * 100, isUnlimited: false, certainty: 'exact', payment: { coverage: 'partial', userPayableCredits: d * 100, certainty: 'exact' } }; }
    if (name === 'creations_wait') { const ids = Array.isArray(a.identifiers) ? a.identifiers : []; return { creations: ids.map((id) => ({ identifier: id, status: 'completed', url: testUrl(String(id)) })) }; }
    if (name === 'creations_get') {
      if (Array.isArray(a.identifiers)) return { creations: a.identifiers.map((id) => ({ identifier: id, url: testUrl(String(id)) })) };
      const id = String(a.creationIdentifier || a.identifier || ''); return { identifier: id, url: testUrl(id) };
    }
    if (name === 'video_analyze') return opts && opts.raw ? { structuredContent: { answer: TEST_READ } } : TEST_READ;
    if ((name === 'video_models_list' || name === 'images_models_list' || name === 'account_balance') && real) return real.callTool(token, name, args, opts);
    throw new Error('test mode: ' + name);
  };
  return { ...(real || {}), callTool, test: true, calls };
}

/** Higgsfield's API for a test campaign: its price (6 cents a second), a request id, done at once with a test link, its file. */
export function testHiggsfield(real) {
  const images = new Set(); // phase ي2: the requests of image workflows (no duration) finish with an image
  return {
    // Safwat 7 Dec: Higgsfield's own /estimate (a price, nothing made) when its key is linked; else the test's number
    estimate: async (model, input) => { if (real && typeof real.estimate === 'function') { try { return await real.estimate(model, input); } catch { /* the test's number */ } }
      return isObj(input) && input.duration == null ? 0.05 : Math.round((Number(isObj(input) ? input.duration : 0) || 5) * 6) / 100; },
    submit: async (_model, input) => { const id = crypto.randomUUID(); if (isObj(input) && input.duration == null) images.add(id); return id; },
    status: async (id) => ({ done: true, url: TEST_HF + (images.has(id) ? 'img-' + crypto.randomUUID() + '.png' : 'clip-' + crypto.randomUUID() + '.mp4') }),
    download: async (url) => (/\.png$/.test(String(url)) ? { bytes: await testPng(540, 675), mime: 'image/png' } : { bytes: testMp4(), mime: 'video/mp4' }),
    upload: async () => TEST_HF + 'up/' + crypto.randomUUID() + '.png',
    cancel: async () => 'canceled',
    presets: async () => [],
  };
}

/** An image maker for a test campaign (Magnific's API, OpenAI, Gemini — the Provider shape): a test PNG at the asked size, no credit. */
export function testProvider() {
  const one = async (w, h, n) => ({ images: await Promise.all(Array.from({ length: Math.max(1, Math.min(4, Number(n) || 1)) }, () => testPng(w, h).then((bytes) => ({ bytes, mime: 'image/png' })))), credits: 0 });
  return {
    generate: async (req) => one(isObj(req) ? req.width : 540, isObj(req) ? req.height : 675, isObj(req) ? req.count : 1),
    edit: async () => one(540, 675, 1),
    probe: async () => ({ test: true }),
  };
}
/** ElevenLabs for a test campaign: a silent MP3. */
export const testTts = () => async () => ({ bytes: testMp3(), mime: 'audio/mpeg' });

// ---- the writing (ai-content) of a test campaign: plain words, the shapes the page reads — no model asked
const W = { idea: 'اختبار — فكرة القطعة', caption: 'اختبار — كابشن القطعة ✨', title: 'اختبار — عنوان', sub: 'اختبار — سطر تحت العنوان', badge: 'اختبار' };
/** A test answer for the campaign writing task (fill / rewrite / describe) on its target; scenes → n shots / scenes of test words. */
export function testWriting(task, kind, target) {
  if (task === 'describe') return { text: 'اختبار — وصف القالب: المنتج في النص والعنوان فوق.' };
  if (task === 'fill') return { ...W, slides: Array.from({ length: isObj(target) && Number.isInteger(target.slides) ? target.slides : 0 }, (_, i) => ({ idea: 'اختبار — شريحة ' + (i + 1), title: 'شريحة ' + (i + 1), sub: '' })) };
  return { text: W[kind] || 'اختبار — كلام جديد' };
}
export function testScenes(n, voice) {
  const k = Math.max(1, Math.min(8, Number(n) || 3));
  return { scenes: Array.from({ length: k }, (_, i) => ({ idea: 'اختبار — مشهد ' + (i + 1), text: i === 0 ? 'اختبار' : '', cam: 'ثابتة' })), voice: voice ? 'اختبار — نص التعليق الصوتي.' : '' };
}
