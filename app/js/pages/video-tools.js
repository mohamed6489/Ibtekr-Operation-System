/* The campaign's video tool (Safwat 30 Nov — «عايز ابدل ابعت لmagnific ب اني اقدر احدد الtool اللي هستخدمها في انشاء الفيديوهات»;
   docs/superpowers/plans/2026-11-30-video-tools.md, phase A). Not a block. Pure (UMD), no network: the page (the campaign's
   «أداة الفيديو» card) and the server (ai-images: the tool and model a clip is made with, its cost before «ولّد») run the same
   file — app/js/pages/video-tools.js = supabase/functions/_shared/video-tools.js byte for byte (tests/domain/video-tools.test.mjs).
     IBVideoTools.TOOLS                 the tools, in the menu's order: id, name, unit (free · credits · usd), link (the linked account
                                        it needs), does { clips, voice, music } (decision 3 — the key frames stay the build step's
                                        images, decision 13), models [{ id, name, note, clip { min, max } | { fixed }, audio, rate }]
     IBVideoTools.tool(id) · model(toolId, modelId) (else the tool's first) · clipSeconds(toolId, modelId, d) · audio(toolId, modelId)
     IBVideoTools.estimate(toolId, modelId, seconds[]) → { unit, amount } (amount null = the tool quotes it itself — Higgsfield)
     IBVideoTools.helpers(what, linked) → the linked tools that do `what` (voice · music) when the campaign's tool does not (decision 4)
     IBVideoTools.fromProvider(p) → the tool an old campaign (no tool of its own) keeps: the settings' video provider (videoPick)
   A model's note says what it is best at (decision 9 — no kind is preferred); its rate is per second (decision 7): credits on the
   tool's account (Magnific's estimate — the real spend is the account's), USD on the AI budget (Veo), or null = quoted live. */
(function (root, factory) {
  const api = factory(); root.IBVideoTools = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const freeze = (o) => Object.freeze(o);
  // Magnific's models (its catalog, read 7 Nov — _shared/mkt-video.js VIDEO_MODELS): the same four on the Space and on the API
  const MAGNIFIC = [
    { id: 'seedance-2.5', name: 'Seedance 2.5', note: 'الأفضل عمومًا — المنتج بيلف والريل بموسيقى ونص، لحد 30 ث بصوت', clip: { min: 4, max: 30 }, audio: true, rate: 5 },
    { id: 'seedance-2.0', name: 'Seedance 2.0', note: 'جودة 4K — المنتج في بيت بتفاصيل عالية، لحد 15 ث بصوت', clip: { min: 4, max: 15 }, audio: true, rate: 6 },
    { id: 'kling-2.5', name: 'Kling 2.5', note: 'أرخص — حركة واقعية للمنتج، صامت، 5 أو 10 ث', clip: { fixed: [5, 10] }, audio: false, rate: 2 },
    { id: 'minimax-h3', name: 'MiniMax H3', note: 'مسودات سريعة بصوت، لحد 15 ث', clip: { min: 5, max: 15 }, audio: true, rate: 1 },
  ];
  const TOOLS = freeze([
    freeze({ id: 'space', name: 'Magnific (الـ Space — من غير كريدت)', short: 'Magnific Space', unit: 'free', link: 'magnific', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بتتولد على موقع Magnific بباقتك: «ابعت لـ Magnific» وبعدها «هات النتائج»',
      models: freeze(MAGNIFIC.map((m) => freeze(Object.assign({}, m, { rate: 0 })))) }),
    freeze({ id: 'magnific', name: 'Magnific (الـ API — بالكريدت)', short: 'Magnific API', unit: 'credits', link: 'magnific', does: freeze({ clips: true, voice: true, music: true }),
      note: 'بكريدت حساب Magnific المربوط — والتعليق الصوتي (ElevenLabs) والموسيقى كمان',
      models: freeze(MAGNIFIC.map((m) => freeze(Object.assign({}, m)))) }),
    // Higgsfield's catalog (models_explore, read 30 Nov): the clip lengths and the native sound as Higgsfield lists them; the credits
    // of a clip are Higgsfield's own quote (estimate_video_cost) — never a number of ours
    freeze({ id: 'higgsfield', name: 'Higgsfield', short: 'Higgsfield', unit: 'credits', link: 'higgsfield', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بكريدت حسابك على Higgsfield — الكريدت بيتسأل من Higgsfield نفسه قبل «ولّد»',
      models: freeze([
        freeze({ id: 'seedance_2_5', name: 'Seedance 2.5', note: 'الأفضل عمومًا — المنتج بيلف والريل بموسيقى ونص، لحد 30 ث بصوت', clip: { min: 4, max: 30 }, audio: true, rate: null }),
        freeze({ id: 'kling3_0', name: 'Kling 3.0', note: 'حركة سينمائية وفيزيا واقعية — المنتج في بيت، لحد 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: null }),
        freeze({ id: 'marketing_studio_video', name: 'Marketing Studio', note: 'إعلان جاهز للريلز — شخص بيتكلم عن المنتج (UGC)، 12 لـ 15 ث بصوت', clip: { min: 12, max: 15 }, audio: true, rate: null }),
        freeze({ id: 'minimax_h3', name: 'MiniMax H3', note: 'مسودات سريعة بجودة 2K — صامت، لحد 15 ث', clip: { min: 4, max: 15 }, audio: false, rate: null }),
      ]) }),
    // Google Veo with the Gemini key: 4, 6 or 8 seconds a clip with its own sound, USD a second on the AI budget
    freeze({ id: 'veo', name: 'Google Veo', short: 'Veo', unit: 'usd', link: 'gemini', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بمفتاح Gemini — بالدولار على سقف الـ AI الشهري',
      models: freeze([
        freeze({ id: 'veo-3.1-generate-preview', name: 'Veo 3.1', note: 'شخص بيتكلم بصوت طبيعي ومشاهد واقعية — 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.4 }),
        freeze({ id: 'veo-3.1-fast-generate-preview', name: 'Veo 3.1 Fast', note: 'نفس Veo أرخص وأسرع — 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.15 }),
      ]) }),
  ]);
  // what the campaign's tool may not do, and who does it (decision 4): the voice-over on ElevenLabs (its own key) or through Magnific
  // (its API account — ElevenLabs inside), the music on Magnific's API (Lyria)
  const HELPERS = freeze({
    voice: freeze([freeze({ id: 'eleven', name: 'ElevenLabs (بمفتاحه)', unit: 'usd', link: 'elevenlabs' }), freeze({ id: 'magnific', name: 'Magnific (الـ API — ElevenLabs جوه)', unit: 'credits', link: 'magnific' })]),
    music: freeze([freeze({ id: 'magnific', name: 'Magnific (الـ API)', unit: 'credits', link: 'magnific' })]),
  });
  const WHAT = freeze({ clips: 'مقاطع الفيديو', voice: 'التعليق الصوتي', music: 'الموسيقى' });

  const tool = (id) => TOOLS.find((t) => t.id === id) || null;
  const model = (toolId, modelId) => { const t = tool(toolId); if (!t) return null; return t.models.find((m) => m.id === modelId) || t.models[0]; };
  const has = (toolId, modelId) => { const t = tool(toolId); return !!(t && t.models.some((m) => m.id === modelId)); };
  /** A clip's seconds the model takes, nearest to d (its fixed lengths, else within its range). */
  function clipSeconds(toolId, modelId, d) {
    const m = model(toolId, modelId); const n = Math.max(1, Math.round(Number(d) || 0)); if (!m) return n;
    if (m.clip.fixed) return m.clip.fixed.reduce((best, x) => (Math.abs(x - n) < Math.abs(best - n) ? x : best), m.clip.fixed[0]);
    return Math.max(m.clip.min, Math.min(m.clip.max, n));
  }
  /** The clip lengths of any tool's model by its id alone (the ids do not repeat across the tools' catalogs) — null when unknown. */
  function clipOf(modelId) { for (const t of TOOLS) { const m = t.models.find((x) => x.id === modelId); if (m) return m.clip; } return null; }
  const audio = (toolId, modelId) => { const m = model(toolId, modelId); return !!(m && m.audio); };
  const does = (toolId, what) => { const t = tool(toolId); return !!(t && t.does[what]); };
  /** The cost of clips of these seconds before «ولّد» (decision 5): Magnific's credits estimate, Veo's USD, the Space free; Higgsfield
   *  quotes itself (amount null — the server asks it). The seconds are taken as the model takes them. */
  function estimate(toolId, modelId, seconds) {
    const t = tool(toolId); const m = model(toolId, modelId); if (!t || !m) return { unit: 'none', amount: null };
    const total = (Array.isArray(seconds) ? seconds : []).reduce((s, d) => s + clipSeconds(toolId, m.id, d), 0);
    if (t.unit === 'free') return { unit: 'free', amount: 0 };
    if (m.rate == null) return { unit: t.unit, amount: null };
    const raw = m.rate * total; return { unit: t.unit, amount: t.unit === 'usd' ? Math.round(raw * 100) / 100 : Math.round(raw) };
  }
  /** The linked ones (ids of linked accounts: magnific · higgsfield · gemini · elevenlabs) that do `what` for a tool that does not. */
  const helpers = (what, linked) => { const L = Array.isArray(linked) ? linked : []; return (HELPERS[what] || []).filter((x) => L.includes(x.link)); };
  /** The tools whose account is linked (and not paused), in the menu's order. */
  const linkedTools = (linked) => { const L = Array.isArray(linked) ? linked : []; return TOOLS.filter((t) => L.includes(t.link)); };
  /** An old campaign with no tool of its own: the settings' video provider (magnific = its API, as before). */
  const fromProvider = (p) => (p === 'higgsfield' || p === 'veo' ? p : 'magnific');
  const unitText = (unit, amount) => (unit === 'free' ? 'من غير كريدت' : amount == null ? 'الكريدت من Higgsfield وقت «ولّد»' : unit === 'usd' ? '$' + amount : amount + ' كريدت');

  return Object.freeze({ TOOLS, HELPERS, WHAT, tool, model, has, clipSeconds, clipOf, audio, does, estimate, helpers, linkedTools, fromProvider, unitText });
});
