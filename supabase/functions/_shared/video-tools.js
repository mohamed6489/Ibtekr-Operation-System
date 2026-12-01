/* The campaign's video tool (Safwat 30 Nov — «عايز ابدل ابعت لmagnific ب اني اقدر احدد الtool اللي هستخدمها في انشاء الفيديوهات»;
   docs/superpowers/plans/2026-11-30-video-tools.md, phase A). Not a block. Pure (UMD), no network: the page (the campaign's
   «أداة الفيديو» card) and the server (ai-images: the tool and model a clip is made with, its cost before «ولّد») run the same
   file — app/js/pages/video-tools.js = supabase/functions/_shared/video-tools.js byte for byte (tests/domain/video-tools.test.mjs).
     IBVideoTools.TOOLS                 the tools, in the menu's order: id, name, unit (free · credits · usd), link (the linked account
                                        it needs), does { clips, voice, music } (decision 3 — the key frames stay the build step's
                                        images, decision 13), models [{ id, name, note, clip { min, max } | { fixed }, audio, rate }]
     IBVideoTools.tool(id) · model(toolId, modelId) (else the tool's first) · clipSeconds(toolId, modelId, d) · audio(toolId, modelId)
     IBVideoTools.estimate(toolId, modelId, seconds[], { audio }) → { unit, amount } (amount null = the tool quotes it itself —
                                        Higgsfield; audio false = the clip made without its own sound, at the model's `mute` rate)
     IBVideoTools.rateOf(toolId, modelId, audio) → the model's rate a second for that sound (null = quoted live)
     IBVideoTools.helpers(what, linked) → the linked tools that do `what` (voice · music) when the campaign's tool does not (decision 4)
     IBVideoTools.fromProvider(p) → the tool an old campaign (no tool of its own) keeps: the settings' video provider (videoPick)
   A model's note says what it is best at (decision 9 — no kind is preferred); its rate is per second (decision 7): credits on the
   tool's account (Magnific's estimate — the real spend is the account's), USD on the AI budget (Veo, fal.ai), or null = quoted live;
   `mute` = its rate a second when the clip is made silent (the campaign's «تعليق مصري» — fal.ai prices that lower); `min` = a clip's
   least charge and `frame` = its start frame's own charge (Runway's), a credits tool's clip rounded up to a whole credit.
   fal.ai (phase B — Safwat 30 Nov: «fal.ai الأول»): one key, the models below by their fal endpoint ids, each price as its own page
   on fal.ai says it (read 1 Dec) at 720p — supabase/functions/ai-images/providers/fal.ts sends each family its own input.
   Runway (phase D): one key, Runway's own models and others in Runway credits ($0.01 each) on a monthly cap like Magnific's API
   (decision 12), each price as docs.dev.runwayml.com/guides/pricing says (read 1 Dec) — providers/runway.ts sends each its body.
   Kling direct (phase E): one key, Kling's own models at their source in Units of Kling's prepaid packs on a monthly cap the same
   way (a tool's `word` = what its account calls a credit — «Unit»), each price as kling.ai/document-api/pricing/base/video says
   (read 1 Dec) — providers/kling.ts sends each its body. */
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
    // fal.ai with its key (phase B): many makers' models on one key, USD a second on the AI budget at 720p — each price as its page on
    // fal.ai says it (read 1 Dec): with its sound (rate) and silent (mute); Grok Imagine always has its sound, Kling 2.5 Turbo none
    freeze({ id: 'fal', name: 'fal.ai', short: 'fal.ai', unit: 'usd', link: 'fal', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بمفتاح fal.ai — موديلات كتير من مكان واحد، بالدولار على سقف الـ AI الشهري',
      models: freeze([
        freeze({ id: 'fal-ai/kling-video/v3/pro/image-to-video', name: 'Kling 3.0 Pro', note: 'حركة سينمائية وفيزيا واقعية — المنتج في بيت أو في إيد حد، 3 لـ 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: 0.168, mute: 0.112 }),
        freeze({ id: 'fal-ai/kling-video/v3/standard/image-to-video', name: 'Kling 3.0', note: 'نفس Kling 3.0 بسعر أقل — 3 لـ 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: 0.126, mute: 0.084 }),
        freeze({ id: 'bytedance/seedance-2.0/image-to-video', name: 'Seedance 2.0', note: 'المنتج بيلف والريل بموسيقى ونص — 4 لـ 15 ث بصوت', clip: { min: 4, max: 15 }, audio: true, rate: 0.3034, mute: 0.3034 }),
        freeze({ id: 'bytedance/seedance-2.0/fast/image-to-video', name: 'Seedance 2.0 Fast', note: 'Seedance أسرع وأرخص — 4 لـ 15 ث بصوت', clip: { min: 4, max: 15 }, audio: true, rate: 0.2419, mute: 0.2419 }),
        freeze({ id: 'fal-ai/veo3.1/image-to-video', name: 'Veo 3.1', note: 'شخص بيتكلم بصوت طبيعي ومشاهد واقعية — 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.4, mute: 0.2 }),
        freeze({ id: 'fal-ai/veo3.1/fast/image-to-video', name: 'Veo 3.1 Fast', note: 'نفس Veo أسرع وأرخص — 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.15, mute: 0.1 }),
        freeze({ id: 'fal-ai/veo3.1/lite/image-to-video', name: 'Veo 3.1 Lite', note: 'أرخص Veo — مسودات وأفكار سريعة، 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.05, mute: 0.03 }),
        freeze({ id: 'xai/grok-imagine-video/image-to-video', name: 'Grok Imagine', note: 'حركة سريعة ولافتة للسوشيال — لحد 15 ث بصوت', clip: { min: 1, max: 15 }, audio: true, rate: 0.07 }),
        freeze({ id: 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video', name: 'Kling 2.5 Turbo Pro', note: 'أرخص Kling — حركة واقعية للمنتج، صامت، 5 أو 10 ث', clip: { fixed: [5, 10] }, audio: false, rate: 0.07 }),
      ]) }),
    // Runway with its key (phase D): credits a second at 720p (Kling 3.0 Pro 1080p) as its pricing page says (read 1 Dec) — with its
    // sound (rate) and silent (mute); Seedance 2.5 has a least charge a clip (min), Grok Imagine Lite a start frame's credit (frame)
    freeze({ id: 'runway', name: 'Runway', short: 'Runway', unit: 'credits', link: 'runway', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بكريدت حساب Runway (الكريدت بسنت) — موديلات Runway نفسها وغيرها بمفتاح واحد',
      models: freeze([
        freeze({ id: 'gen4.5', name: 'Gen-4.5', note: 'موديل Runway الأقوى — حركة سينمائية وتفاصيل للمنتج، 2 لـ 10 ث، صامت', clip: { min: 2, max: 10 }, audio: false, rate: 12 }),
        freeze({ id: 'gen4_turbo', name: 'Gen-4 Turbo', note: 'الأسرع والأرخص من Runway — مسودات وأفكار، 2 لـ 10 ث، صامت', clip: { min: 2, max: 10 }, audio: false, rate: 5 }),
        freeze({ id: 'kling_4', name: 'Kling 4.0', note: 'أحدث Kling — حركة واقعية وصوت طبيعي، 3 لـ 30 ث بصوت', clip: { min: 3, max: 30 }, audio: true, rate: 15.7 }),
        freeze({ id: 'kling3.0_pro', name: 'Kling 3.0 Pro', note: 'حركة سينمائية بجودة 1080p — المنتج في بيت، 3 لـ 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: 17, mute: 12 }),
        freeze({ id: 'kling3.0_standard', name: 'Kling 3.0', note: 'Kling 3.0 بسعر أقل — 3 لـ 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: 13, mute: 9 }),
        freeze({ id: 'seedance2_5', name: 'Seedance 2.5', note: 'المنتج بيلف والريل بموسيقى ونص — 4 لـ 30 ث بصوت', clip: { min: 4, max: 30 }, audio: true, rate: 30, min: 80 }),
        freeze({ id: 'seedance2_5_flash', name: 'Seedance 2.5 Flash', note: 'Seedance أسرع وأرخص — 4 لـ 30 ث بصوت', clip: { min: 4, max: 30 }, audio: true, rate: 20, min: 52 }),
        freeze({ id: 'veo3.1_fast', name: 'Veo 3.1 Fast', note: 'شخص بيتكلم بصوت طبيعي ومشاهد واقعية — 4 أو 6 أو 8 ث بصوت', clip: { fixed: [4, 6, 8] }, audio: true, rate: 15, mute: 10 }),
        freeze({ id: 'wan3', name: 'Wan 3.0', note: 'رخيص بصوت ولحد 30 ث — ريلز أطول', clip: { min: 2, max: 30 }, audio: true, rate: 10 }),
        freeze({ id: 'grok_imagine_1_5_lite', name: 'Grok Imagine 1.5 Lite', note: 'الأرخص — حركة سريعة للسوشيال، لحد 15 ث، صامت', clip: { min: 1, max: 15 }, audio: false, rate: 3, frame: 1 }),
      ]) }),
    // Kling direct (phase E): Units a second at 720p as Kling's pricing page says (read 1 Dec) — Kling 4.0 / 4.0 Flash / 3.0 Turbo always
    // with their own sound, Kling 3.0 with it or silent, Kling 2.6 with it only at 1080p (its price) and silent at 720p; Units come in
    // fractions, a clip's estimate is rounded up to a whole Unit
    freeze({ id: 'kling', name: 'Kling', short: 'Kling', unit: 'credits', word: 'Unit', link: 'kling', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بـ Units باقات Kling المدفوعة مقدّم — موديلات Kling كلها من مصدرها بمفتاح واحد',
      models: freeze([
        freeze({ id: 'kling-4.0', name: 'Kling 4.0', note: 'أحدث Kling — حركة كبيرة وكاميرا معقدة وصوت ستيريو طبيعي، 3 لـ 30 ث بصوت', clip: { min: 3, max: 30 }, audio: true, rate: 1 }),
        freeze({ id: 'kling-4.0-flash', name: 'Kling 4.0 Flash', note: 'Kling 4.0 أسرع وأرخص — 3 لـ 20 ث بصوت', clip: { min: 3, max: 20 }, audio: true, rate: 0.6 }),
        freeze({ id: 'kling-3.0-turbo', name: 'Kling 3.0 Turbo', note: 'نتيجة ثابتة بسعر أقل — المنتج في بيت، 3 لـ 15 ث بصوت', clip: { min: 3, max: 15 }, audio: true, rate: 0.8 }),
        freeze({ id: 'kling-3.0', name: 'Kling 3.0', note: 'حركة سينمائية وفيزيا واقعية — 3 لـ 15 ث بصوت أو صامت', clip: { min: 3, max: 15 }, audio: true, rate: 0.9, mute: 0.6 }),
        freeze({ id: 'kling-2.6', name: 'Kling 2.6', note: 'رخيص — صامت 720p، وبصوته 1080p بسعر أعلى، 5 أو 10 ث', clip: { fixed: [5, 10] }, audio: true, rate: 1, mute: 0.3 }),
        freeze({ id: 'kling-2.5-turbo', name: 'Kling 2.5 Turbo', note: 'الأرخص — حركة واقعية للمنتج، صامت، 5 أو 10 ث', clip: { fixed: [5, 10] }, audio: false, rate: 0.3 }),
      ]) }),
  ]);
  // what the campaign's tool may not do, and who does it (decision 4): the voice-over on ElevenLabs (its own key) or through Magnific
  // (its API account — ElevenLabs inside), the music on Magnific's API (Lyria)
  const HELPERS = freeze({
    voice: freeze([freeze({ id: 'eleven', name: 'ElevenLabs (بمفتاحه)', unit: 'usd', link: 'elevenlabs' }), freeze({ id: 'magnific', name: 'Magnific (الـ API)', unit: 'credits', link: 'magnific' })]),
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
  /** A model's rate a second for its sound: with it (rate), or silent (mute — when the model prices that lower) — null = quoted live. */
  const rateOf = (toolId, modelId, withSound) => { const m = model(toolId, modelId); if (!m || m.rate == null) return null; return withSound === false && m.mute != null ? m.mute : m.rate; };
  /** The cost of clips of these seconds before «ولّد» (decision 5): Magnific's credits estimate, Veo's / fal.ai's USD, the Space free;
   *  Higgsfield quotes itself (amount null — the server asks it). The seconds are taken as the model takes them; o.audio false = the
   *  clips made silent (the campaign's «تعليق مصري»). */
  function estimate(toolId, modelId, seconds, o) {
    const t = tool(toolId); const m = model(toolId, modelId); if (!t || !m) return { unit: 'none', amount: null };
    if (t.unit === 'free') return { unit: 'free', amount: 0 };
    const rate = rateOf(toolId, m.id, !(o && o.audio === false));
    if (rate == null) return { unit: t.unit, amount: null };
    // a clip at a time: its seconds as the model takes them, its least charge and its start frame's (Runway); a credits clip is
    // charged in whole credits (rounded up)
    const clip = (d) => { const c = Math.max(m.min || 0, rate * clipSeconds(toolId, m.id, d)) + (m.frame || 0); return t.unit === 'usd' ? c : Math.ceil(c - 1e-9); };
    const raw = (Array.isArray(seconds) ? seconds : []).reduce((s, d) => s + clip(d), 0);
    return { unit: t.unit, amount: t.unit === 'usd' ? Math.round(raw * 100) / 100 : Math.round(raw) };
  }
  /** The linked ones (ids of linked accounts: magnific · higgsfield · gemini · fal · runway · kling · elevenlabs) that do `what` for a tool that does not. */
  const helpers = (what, linked) => { const L = Array.isArray(linked) ? linked : []; return (HELPERS[what] || []).filter((x) => L.includes(x.link)); };
  /** The tools whose account is linked (and not paused), in the menu's order. */
  const linkedTools = (linked) => { const L = Array.isArray(linked) ? linked : []; return TOOLS.filter((t) => L.includes(t.link)); };
  /** An old campaign with no tool of its own: the settings' video provider (magnific = its API, as before). */
  const fromProvider = (p) => (p === 'higgsfield' || p === 'veo' ? p : 'magnific');
  // `word` = what the tool's account calls a credit (Kling's «Unit»), else «كريدت»
  const unitText = (unit, amount, word) => (unit === 'free' ? 'من غير كريدت' : amount == null ? 'الكريدت من Higgsfield وقت «ولّد»' : unit === 'usd' ? '$' + amount : amount + ' ' + (word || 'كريدت'));

  return Object.freeze({ TOOLS, HELPERS, WHAT, tool, model, has, clipSeconds, clipOf, audio, does, rateOf, estimate, helpers, linkedTools, fromProvider, unitText });
});
