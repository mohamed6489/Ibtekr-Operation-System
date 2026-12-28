/* The campaign's video tool (Safwat 30 Nov — «عايز ابدل ابعت لmagnific ب اني اقدر احدد الtool اللي هستخدمها في انشاء الفيديوهات»;
   docs/superpowers/plans/2026-11-30-video-tools.md, phase A). Not a block. Pure (UMD), no network: the page (the campaign's
   «أداة الفيديو» card) and the server (ai-images: the tool and model a clip is made with, its cost before «ولّد») run the same
   file — app/js/pages/video-tools.js = supabase/functions/_shared/video-tools.js byte for byte (tests/domain/video-tools.test.mjs).
     IBVideoTools.TOOLS                 the tools, in the menu's order: id, name, unit (free · credits · usd), link (the linked account
                                        it needs), does { clips, voice, music } (decision 3 — the key frames stay the build step's
                                        images, decision 13), models [{ id, name, note, clip { min, max } | { fixed }, audio, rate }]
     IBVideoTools.tool(id) · model(toolId, modelId) (else the tool's first) · clipSeconds(toolId, modelId, d) · audio(toolId, modelId)
     IBVideoTools.estimate(toolId, modelId, seconds[], { audio }) → { unit, amount } (amount null = the tool quotes it itself —
                                        Higgsfield, in USD; audio false = the clip made without its own sound, at the model's `mute` rate)
     IBVideoTools.rateOf(toolId, modelId, audio) → the model's rate a second for that sound (null = quoted live)
     IBVideoTools.helpers(what, linked) → the linked tools that do `what` (voice · music) when the campaign's tool does not (decision 4)
     IBVideoTools.LINKS                 the settings card each account (a tool's or a helper's link) is linked from (decision 34)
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
   (read 1 Dec) — providers/kling.ts sends each its body.
   Higgsfield (phase F — Safwat 3 Dec: «عايز ابدل mcp ب api» · «حطلي موديلات الفيديوهات بس»): its API key in place of its MCP server —
   every video workflow of the API by its endpoint id (docs.higgsfield.ai, read 3 Dec — HF below), the company then the model in the
   menu, each with what it takes from the scene (`kind`) and the input the server sends (`hf` — providers/higgsfield.ts); USD from
   the API balance on Higgsfield's own monthly cap (`cap: 'usd'` — video_usd.higgsfield, IBVideoCaps), each clip's price Higgsfield's
   own estimate (POST /estimate — rate null here).
     IBVideoTools.companies(toolId, way) · label(model) · quality(toolId, modelId, want) · shape(toolId, modelId, size, withFrame) · KIND
   The ways (phase ز — Safwat 5 Dec: «لو الموديل بيقبل صورة و برومت اعملي فلو ليه لو تيكست بس اعملي فلو ليه لو فيديو مرجعي اعملي فلو
   ليه»): every model says the ways it makes a scene (`ways` — WAYS: image = the scene's frame and its words · text = its words alone ·
   edit = a video changed itself · motion = a video's motion onto the scene's frame · ref = a new clip after a reference video — the
   last three «من فيديو مرجعي», decision 42); the campaign picks the way first, then the tool, then its model (decision 37), each scene
   its own (decision 38). NEEDS = what a way takes from the scene (its frame · a video); a Higgsfield row's `ep` = the endpoint it is
   sent to (a reference-to-video endpoint is two rows: its images, and its video `#video`).
     IBVideoTools.WAYS · WAY_LIST · VIDEO_WAYS · NEEDS · waysOf(toolId, modelId) · supports(toolId, modelId, way) · toolWays(toolId)
     IBVideoTools.modelsFor(toolId, way) · modelFor(toolId, way, modelId) (the model if it makes the way, else the tool's default /
                                        first that does — null = none) · wayOf(toolId, modelId, want) (want if the model makes it, else
                                        «من صورة» when it does, else its first) · endpoint(model)
     IBVideoTools.SIZES · defaultOf(raw)   the admin's default for new campaigns (settings «ai».video — ز2 decision 46) read against the
                                        catalog: { way, tool, model, size, voice } or null
   Phase ح (Safwat 5 Dec — «صور + برومت · برومت فقط · صورة بداية + صورة نهاية · فيديو مرجعي · صورة بداية فقط — كلهم + برومت»; decisions
   53–59): the ways in his order — refimg (reference images) · text · firstlast (a start and an end frame) · the three «فيديو مرجعي» ·
   image (a start frame alone) — the first menu one list for every page (WAY_TOP: «فيديو مرجعي» one entry, its three under it); NEEDS
   says what a way takes from the scene (img = its start frame · end = its end frame · refs = its reference images · src = a video) and
   needsOf(tool, model, way) adds what a model needs beyond its way; a model's rmax / rmin = the reference images it takes. Magnific's
   two tools take their models from Magnific's live list (setLive('magnific', models) — the server reads video_models_list,
   _shared/magnific-models.js normalizes it; till then the four we had, by Magnific's slugs — `old` reads the page's old ids), priced
   by Magnific itself before «ولّد» (rate null — simulate_cost); `mg` = what video_generate needs of a model.
     IBVideoTools.WAY_TOP · topOf(way) · needsOf(toolId, modelId, way) · refsMax(toolId, modelId) · refsMin · takesRefs(toolId, modelId, way)
     IBVideoTools.setLive(source, models) → the count kept (a list that does not hold leaves the catalog's own) · live(toolId) · resOf
   Higgsfield's catalog of today (2026-12-23-ai-models-live.md decision 6 — Safwat 23 Dec: «لو موديل جديد نزل مبيظهرش عندي»): the server
   reads docs.higgsfield.ai each day (_shared/higgsfield-catalog.js) → setLive('higgsfield', { ids, add }) = our rows whose endpoint is
   still there and the new ones built from their page's schema (`add` — rows of HF_ROWS' shape, cleaned here by hfRowOf). */
(function (root, factory) {
  const api = factory(); root.IBVideoTools = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const freeze = (o) => Object.freeze(o);
  // phase ح (decision 53 — Safwat's order, every way with its prompt): the ways a scene is made; «فيديو مرجعي» is the three of VIDEO_WAYS
  const WAYS = freeze({ refimg: 'صور + برومت', text: 'برومت بس', firstlast: 'صورة بداية + صورة نهاية', edit: 'يعدّل الفيديو نفسه',
    motion: 'ياخد حركته على صورة المنتج', ref: 'مرجع لمقطع جديد', image: 'صورة بداية بس' });
  const WAY_LIST = freeze(['refimg', 'text', 'firstlast', 'edit', 'motion', 'ref', 'image']);
  const VIDEO_WAYS = freeze(['edit', 'motion', 'ref']);
  // the first menu of every page (the campaign, a scene, the settings' default): «فيديو مرجعي» one entry with its three under it
  const WAY_TOP = freeze([['refimg'], ['text'], ['firstlast'], ['video', 'فيديو مرجعي', VIDEO_WAYS], ['image']].map(([id, label, ways]) => freeze({ id, label: label || WAYS[id], ways: freeze(ways || [id]) })));
  const topOf = (way) => (VIDEO_WAYS.includes(way) ? 'video' : way);
  // phase ط1 (Safwat 6 Dec — «طريقة الفيديو - تبقي نوع الفيديو»; decision 64): the campaign picks a video's type, not its way — each type
  // is made on one way of the catalog: «مشاهد متصلة» = a start and an end frame a scene, the end of a scene the start of the next
  // (firstlast) · «مشاهد منفصلة» = each scene from its own start frame alone (image) · «فيديو كامل» = one clip from the product's images
  // and a storyboard (refimg — phase ط2, soon till then)
  const TYPES = freeze([
    freeze({ id: 'chain', label: 'مشاهد متصلة', note: 'كل مشهد بيبدأ من نهاية المشهد اللي قبله', way: 'firstlast', soon: false }),
    freeze({ id: 'apart', label: 'مشاهد منفصلة', note: 'كل مشهد من صورته بس — مالوش علاقة باللي قبله', way: 'image', soon: false }),
    freeze({ id: 'full', label: 'فيديو كامل', note: 'من صور المنتج والأسيتس — ستوري بورد الأول وبعده الفيديو مرة واحدة', way: 'refimg', soon: false }),
  ]);
  const typeRow = (id) => TYPES.find((t) => t.id === id) || null;
  /** The way a type is made on (an unknown type = «مشاهد منفصلة»'s). */
  const typeWay = (id) => (typeRow(id) || TYPES[1]).way;
  /** A campaign's video type: its own when it is one that works now; an old campaign by what it had — chained clips or a start and an
   *  end frame = «مشاهد متصلة», the rest «مشاهد منفصلة» (decision 64). */
  function typeOf(m) {
    const x = m && typeof m === 'object' ? m : {};
    const t = typeRow(x.type); if (t && !t.soon) return t.id;
    return x.method === 'chained' || x.way === 'firstlast' ? 'chain' : 'apart';
  }
  // what a way takes from the scene beside its words (decision 54): its start frame (img), its end frame (end), its reference images
  // (refs), a video (src) — needed, or not sent at all
  const N0 = { img: false, end: false, refs: false, src: false };
  const NEEDS = freeze({ refimg: freeze({ ...N0, refs: true }), text: freeze({ ...N0 }), firstlast: freeze({ ...N0, img: true, end: true }),
    edit: freeze({ ...N0, src: true }), motion: freeze({ ...N0, img: true, src: true }), ref: freeze({ ...N0, src: true }), image: freeze({ ...N0, img: true }) });
  const IMAGE_ONLY = freeze(['image']); const IMAGE_TEXT = freeze(['image', 'text']);
  // Magnific before its live list (phase ح — decision 56): the four we had, by Magnific's own slugs and flags (video_models_list, read
  // 5 Dec — what _shared/magnific-models.js makes of them); the live list (setLive) takes their place as soon as the server has read it.
  // MG_OLD = the page's ids of before (a campaign keeps its model). No rate: Magnific prices each clip itself (simulate_cost)
  const MG_R = freeze(['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
  const MAGNIFIC = [
    { id: 'bytedance-seedance-pro-2.5', name: 'Seedance 2.5', note: 'الأفضل عمومًا — المنتج بيلف والريل بموسيقى ونص، 4 لـ 30 ث بصوت', clip: { min: 4, max: 30 }, audio: true, ways: ['refimg', 'text', 'firstlast', 'ref', 'image'], rmax: 30,
      res: ['1080p', '720p', '480p', '4K'], mg: { ratios: MG_R, promptMax: 30000, noMusic: true, soundRequired: false, multishot: true, refTypes: ['image', 'product', 'character'], vrefs: 10, end: true, endNot: [] } },
    { id: 'bytedance-seedance-pro-2.0', name: 'Seedance 2.0', note: 'جودة لحد 4K — المنتج في بيت بتفاصيل عالية، 4 لـ 15 ث بصوت', clip: { min: 4, max: 15 }, audio: true, ways: ['refimg', 'text', 'firstlast', 'ref', 'image'], rmax: 9,
      res: ['4K', '1080p', '720p', '480p'], mg: { ratios: MG_R, promptMax: 40000, noMusic: true, soundRequired: false, multishot: true, refTypes: ['image', 'product', 'character'], vrefs: 3, end: true, endNot: [] } },
    { id: 'kling-25', name: 'Kling 2.5', note: 'أرخص — حركة واقعية للمنتج، صامت، 5 أو 10 ث', clip: { fixed: [5, 10] }, audio: false, ways: ['text', 'firstlast', 'image'], rmax: 0,
      res: ['1080p', '720p'], mg: { ratios: ['1:1', '16:9', '9:16'], promptMax: 2500, noMusic: false, soundRequired: false, multishot: false, refTypes: [], vrefs: 0, end: true, endNot: ['720p'] } },
    { id: 'minimax-video-3_0-max', name: 'MiniMax H3 Max', note: 'مسودات سريعة بصوت، 5 لـ 15 ث', clip: { min: 5, max: 15 }, audio: true, ways: ['refimg', 'text', 'firstlast', 'ref', 'image'], rmax: 9,
      res: ['768p', '480p'], mg: { ratios: MG_R, promptMax: 7000, noMusic: false, soundRequired: true, multishot: true, refTypes: ['image', 'character'], vrefs: 3, end: true, endNot: [] } },
  ];
  const MG_DEF = 'bytedance-seedance-pro-2.5';
  const MG_OLD = freeze({ 'seedance-2.5': 'bytedance-seedance-pro-2.5', 'seedance-2.0': 'bytedance-seedance-pro-2.0', 'kling-2.5': 'kling-25', 'minimax-h3': 'minimax-video-3_0-max' });
  // the Space's ways (decision 58): what its flow builds without a video — a reference video is the account's credits
  const SPACE_WAYS = freeze(['refimg', 'text', 'firstlast', 'image']);
  // Higgsfield's video workflows (phase F — Safwat 3 Dec: «حطلي موديلات الفيديوهات بس»): each endpoint of docs.higgsfield.ai's video
  // models as its own page lists it (read 3 Dec — its schema and usage notes; the end frames and the reference images' limits read
  // again 5 Dec, phase ح — docs/superpowers/reference/higgsfield-video-models.json holds each page's fields and a test holds the rows
  // to them). A row's ways come from what it takes (decision 55): an image-to-video = «صورة بداية بس», and «صورة بداية + صورة نهاية»
  // when it takes an end frame; a reference-to-video = «صور + برومت» (and «برومت بس» when the model has no text-to-video of its own —
  // `ways` written on the row); a text-to-video = «برومت بس»; a first-last-frame = both frames; a workflow on a video = its kind of
  // «فيديو مرجعي» (HF_VWAY). `hf` is the input the server sends (providers/higgsfield.ts builds the body from it and the way alone):
  // img = the start frame's field (image_url · first_frame_url — image_urls: the frame as a list of one, Genjutsu) and need = refused
  // without it; end = the end frame's field (end_image_url · last_image_url · last_frame_url); imgs = the reference images' field
  // (image_urls) with rmin / rmax = how many its page takes; vid = the video's field (video_url · video_urls); snd = the sound switch
  // (generate_audio · sound on / off · keep = keep_original_sound); res = the qualities (720p when listed, else the only one); ar = the
  // shapes (none = it follows the frame or the source); pmax = the prompt's length; preset = a style from Higgsfield's list (Genjutsu
  // Restyle). A `source` clip takes its length from the source video (no duration is sent; min / max = the source's own limits).
  const R3 = freeze(['480p', '720p', '1080p']); const R2 = freeze(['720p', '1080p']);
  const A_SD = freeze(['16:9', '4:3', '1:1', '3:4', '9:16', '21:9']); const A_K = freeze(['16:9', '9:16', '1:1']); const A_MM = freeze(['auto', 'adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
  const A_W3 = freeze(['16:9', '4:3', '1:1', '3:4', '9:16', 'adaptive']); const A5 = freeze(['16:9', '9:16', '1:1', '4:3', '3:4']); const A_PX = freeze(['16:9', '4:3', '1:1', '3:4', '9:16']);
  const A_LTX = freeze(['16:9', '9:16']); const A_GROK = freeze(['auto', '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3']);
  const IMG = 'image_url'; const IMGS = 'image_urls'; const FIRST = 'first_frame_url';
  const END = 'end_image_url'; const LAST = 'last_image_url'; const LASTF = 'last_frame_url'; // the end frame's field (phase ح — decision 55)
  const HF_WAY = { i2v: 'من صورة', t2v: 'من كلام', ref: 'بصور مرجعية', flf: 'بداية ونهاية', edit: 'تعديل فيديو', extend: 'تكملة فيديو', vref: 'بفيديو مرجعي', motion: 'نقل حركة', swap: 'تبديل عنصر', restyle: 'ستايل جديد', cinema: 'مشهد سينمائي' };
  // [endpoint id, company, name, way, clip, sound (ga = generate_audio · on = sound · keep · always = its own sound, no switch · null = silent), what it is best at, hf]
  const HF_ROWS = [
    ['minimax/h3/image-to-video', 'minimax', 'MiniMax H3', 'i2v', { min: 5, max: 15 }, null, 'الافتراضي — جودة 2K وحركة واضحة للمنتج من صورة المشهد، 5 لـ 15 ث، صامت', { img: IMG, need: true, end: END, res: ['2K'], pmax: 7000 }],
    ['minimax/h3/reference-to-video', 'minimax', 'MiniMax H3', 'ref', { min: 5, max: 15 }, null, 'الصور المرجعية (لحد 9) والموديل بيبني المشهد حواليها — 2K، 5 لـ 15 ث، صامت', { imgs: IMGS, rmin: 1, rmax: 9, res: ['2K'], ar: A_MM, pmax: 7000 }],
    ['minimax/h3/text-to-video', 'minimax', 'MiniMax H3', 't2v', { min: 5, max: 15 }, null, 'من وصف المشهد بس — 2K، 5 لـ 15 ث، صامت', { res: ['2K'], ar: A_MM, pmax: 7000 }],
    ['minimax/hailuo-2.3/standard/image-to-video', 'minimax', 'Hailuo 2.3', 'i2v', { fixed: [6, 10] }, null, 'حركة طبيعية بسعر قليل — 768p، 6 أو 10 ث، صامت', { img: IMG, need: true }],
    ['minimax/hailuo-2.3/standard/text-to-video', 'minimax', 'Hailuo 2.3', 't2v', { fixed: [6, 10] }, null, 'من وصف المشهد بسعر قليل — 768p، 6 أو 10 ث، صامت', {}],
    ['bytedance/seedance-2.5/image-to-video', 'bytedance', 'Seedance 2.5', 'i2v', { min: 4, max: 30 }, 'ga', 'الأفضل عمومًا — المنتج بيلف والريل بموسيقى ونص، 4 لـ 30 ث بصوت', { img: IMG, need: true, end: END, res: R3 }],
    ['bytedance/seedance-2.5/reference-to-video', 'bytedance', 'Seedance 2.5', 'ref', { min: 4, max: 30 }, 'ga', 'الصور المرجعية (لحد 30) والموديل بيبني المشهد كله — 4 لـ 30 ث بصوت', { imgs: IMGS, rmin: 1, rmax: 30, res: R3, ar: A_SD }],
    ['bytedance/seedance-2.5/text-to-video', 'bytedance', 'Seedance 2.5', 't2v', { min: 4, max: 30 }, 'ga', 'من وصف المشهد بس — 4 لـ 30 ث بصوت', { res: R3, ar: A_SD }],
    ['bytedance/seedance-2.5/video-edit', 'bytedance', 'Seedance 2.5', 'edit', { min: 4, max: 30, source: true }, 'ga', 'بيعدّل فيديو أصلي بالكلام والصور المرجعية لو موجودة — المدة من الفيديو الأصلي، بصوت', { vid: 'video_url', imgs: IMGS, rmax: 30, res: R3 }],
    ['bytedance/seedance-2.5/video-extend', 'bytedance', 'Seedance 2.5', 'extend', { min: 4, max: 30 }, 'ga', 'بيكمّل فيديو أصلي بمشهد جديد — 4 لـ 30 ث بصوت', { vid: 'video_url', res: R3 }],
    ['bytedance/seedance-2.0/image-to-video', 'bytedance', 'Seedance 2.0', 'i2v', { min: 4, max: 15 }, 'ga', 'تفاصيل عالية لحد 4K — المنتج في بيت، 4 لـ 15 ث بصوت', { img: IMG, need: true, end: END, res: ['480p', '720p', '1080p', '4k'] }],
    ['bytedance/seedance-2.0/reference-to-video', 'bytedance', 'Seedance 2.0', 'ref', { min: 4, max: 15 }, 'ga', 'الصور المرجعية (لحد 9) — لحد 4K، 4 لـ 15 ث بصوت', { imgs: IMGS, rmin: 1, rmax: 9, res: ['480p', '720p', '1080p', '4k'], ar: A_SD }],
    ['bytedance/seedance-2.0/text-to-video', 'bytedance', 'Seedance 2.0', 't2v', { min: 4, max: 15 }, 'ga', 'من وصف المشهد — لحد 4K، 4 لـ 15 ث بصوت', { res: ['480p', '720p', '1080p', '4k'], ar: A_SD }],
    ['kling-video/v3.0/pro/image-to-video', 'kling', 'Kling 3.0 Pro', 'i2v', { min: 3, max: 15 }, 'on', 'حركة سينمائية وفيزيا واقعية — المنتج في بيت أو في إيد حد، 3 لـ 15 ث بصوت', { img: IMG, need: true, end: LAST }],
    ['kling-video/v3.0/pro/text-to-video', 'kling', 'Kling 3.0 Pro', 't2v', { min: 3, max: 15 }, 'on', 'من وصف المشهد بحركة سينمائية — 3 لـ 15 ث بصوت', { ar: A_K }],
    ['kling-video/v3.0/std/image-to-video', 'kling', 'Kling 3.0', 'i2v', { min: 3, max: 15 }, 'on', 'نفس Kling 3.0 بسعر أقل — 3 لـ 15 ث بصوت', { img: IMG, need: true, end: LAST }],
    ['kling-video/v3.0/std/text-to-video', 'kling', 'Kling 3.0', 't2v', { min: 3, max: 15 }, 'on', 'من وصف المشهد بسعر أقل — 3 لـ 15 ث بصوت', { ar: A_K }],
    ['kling-video/v3.0/4k/image-to-video', 'kling', 'Kling 3.0 4K', 'i2v', { min: 3, max: 15 }, 'on', 'Kling 3.0 بجودة 4K — 3 لـ 15 ث بصوت', { img: IMG, need: true, end: LAST }],
    ['kling-video/v3.0/4k/text-to-video', 'kling', 'Kling 3.0 4K', 't2v', { min: 3, max: 15 }, 'on', 'من وصف المشهد بجودة 4K — 3 لـ 15 ث بصوت', { ar: A_K }],
    ['kling-video/v3.0-turbo/image-to-video', 'kling', 'Kling 3.0 Turbo', 'i2v', { min: 3, max: 15 }, null, 'Kling 3.0 أسرع — 720p أو 1080p، 3 لـ 15 ث، صامت', { img: IMG, need: true, res: R2 }],
    ['kling-video/v3.0-turbo/text-to-video', 'kling', 'Kling 3.0 Turbo', 't2v', { min: 3, max: 15 }, null, 'من وصف المشهد أسرع — 3 لـ 15 ث، صامت', { res: R2, ar: A_K, pmax: 3000 }],
    ['kling-video/v2.6/pro/image-to-video', 'kling', 'Kling 2.6 Pro', 'i2v', { fixed: [5, 10] }, 'on', 'حركة واقعية بصوت بسعر أقل — 5 أو 10 ث', { img: IMG, need: true, ar: A_K }],
    ['kling-video/v2.6/pro/text-to-video', 'kling', 'Kling 2.6 Pro', 't2v', { fixed: [5, 10] }, 'on', 'من وصف المشهد بصوت — 5 أو 10 ث', { ar: A_K }],
    ['kling-video/v2.5-turbo/pro/image-to-video', 'kling', 'Kling 2.5 Turbo Pro', 'i2v', { fixed: [5, 10] }, null, 'رخيص — حركة واقعية للمنتج، 5 أو 10 ث، صامت', { img: IMG, need: true }],
    ['kling-video/v2.5-turbo/pro/text-to-video', 'kling', 'Kling 2.5 Turbo Pro', 't2v', { fixed: [5, 10] }, null, 'رخيص من وصف المشهد — 5 أو 10 ث، صامت', {}],
    ['kling-video/v2.5-turbo/standard/image-to-video', 'kling', 'Kling 2.5 Turbo', 'i2v', { fixed: [5, 10] }, null, 'الأرخص من Kling — 5 أو 10 ث، صامت', { img: IMG, need: true }],
    ['kling-video/o3/first-last-frame', 'kling', 'Kling O3', 'flf', { min: 3, max: 15 }, 'on', 'صورة البداية (والنهاية لو عايز) والموديل يكمّل الحركة — 3 لـ 15 ث بصوت', { img: FIRST, need: true, end: LASTF, ar: A_K }],
    ['kling-video/o3/image-reference', 'kling', 'Kling O3', 'ref', { min: 3, max: 15 }, 'on', 'من البرومت والصور المرجعية لو موجودة (لحد 4) — 3 لـ 15 ث بصوت', { imgs: IMGS, rmax: 4, ways: ['refimg', 'text'], ar: A_K }],
    ['kling-video/o3/video-edit', 'kling', 'Kling O3', 'edit', { min: 3, max: 15, source: true }, null, 'بيعدّل فيديو أصلي (3 لـ 15 ث) بالكلام والصور المرجعية لو موجودة (لحد 4) — المدة من الفيديو', { vid: 'video_urls', imgs: IMGS, rmax: 4 }],
    ['kling-video/o3/video-reference', 'kling', 'Kling O3', 'vref', { min: 3, max: 10 }, null, 'مشهد جديد على حركة فيديو مرجعي والصور المرجعية لو موجودة (لحد 4) — 3 لـ 10 ث', { vid: 'video_urls', imgs: IMGS, rmax: 4, ar: A_K }],
    ['kling-video/omni/first-last-frame', 'kling', 'Kling Omni', 'flf', { fixed: [5, 10] }, null, 'صورة البداية (والنهاية لو عايز) — 5 أو 10 ث، صامت', { img: FIRST, need: true, end: LASTF, ar: A_K }],
    ['kling-video/omni/image-reference', 'kling', 'Kling Omni', 'ref', { min: 3, max: 10 }, null, 'من البرومت والصور المرجعية لو موجودة (لحد 4) — 3 لـ 10 ث، صامت', { imgs: IMGS, rmax: 4, ways: ['refimg', 'text'], ar: A_K }],
    ['kling-video/omni/video-edit', 'kling', 'Kling Omni', 'edit', { min: 3, max: 10, source: true }, null, 'بيعدّل فيديو أصلي (3 لـ 10 ث) بالكلام والصور المرجعية لو موجودة (لحد 4) — المدة من الفيديو', { vid: 'video_urls', imgs: IMGS, rmax: 4 }],
    ['kling-video/omni/video-reference', 'kling', 'Kling Omni', 'vref', { min: 3, max: 10 }, null, 'مشهد جديد على حركة فيديو مرجعي والصور المرجعية لو موجودة (لحد 4) — 3 لـ 10 ث', { vid: 'video_urls', imgs: IMGS, rmax: 4, ar: A_K }],
    ['kling-video/v3/motion-control/pro', 'kling', 'Kling 3.0 Motion Control Pro', 'motion', { min: 3, max: 30, source: true }, 'keep', 'اللي في صورة المشهد بيعمل حركة الفيديو الأصلي — الطول من الفيديو (3 لـ 30 ث)', { img: IMG, need: true, vid: 'video_url' }],
    ['kling-video/v3/motion-control/std', 'kling', 'Kling 3.0 Motion Control', 'motion', { min: 3, max: 30, source: true }, 'keep', 'نقل الحركة بسعر أقل — الطول من الفيديو (3 لـ 30 ث)', { img: IMG, need: true, vid: 'video_url' }],
    ['kling-video/motion-control/pro', 'kling', 'Kling 2.6 Motion Control Pro', 'motion', { min: 3, max: 30, source: true }, 'keep', 'نقل الحركة بـ Kling 2.6 — الطول من الفيديو (3 لـ 30 ث)', { img: IMG, need: true, vid: 'video_url' }],
    ['kling-video/motion-control/std', 'kling', 'Kling 2.6 Motion Control', 'motion', { min: 3, max: 30, source: true }, 'keep', 'نقل الحركة الأرخص — الطول من الفيديو (3 لـ 30 ث)', { img: IMG, need: true, vid: 'video_url' }],
    ['alibaba/wan-3.0-prime/image-to-video', 'alibaba', 'Wan 3.0 Prime', 'i2v', { min: 2, max: 30 }, 'ga', 'جودة عالية ولحد 30 ث بصوت — ريلز أطول', { img: IMG, need: true, end: END, res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0-prime/reference-to-video', 'alibaba', 'Wan 3.0 Prime', 'ref', { min: 2, max: 30 }, 'ga', 'الصور المرجعية (لحد 10) — لحد 30 ث بصوت', { imgs: IMGS, rmax: 10, res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0-prime/text-to-video', 'alibaba', 'Wan 3.0 Prime', 't2v', { min: 2, max: 30 }, 'ga', 'من وصف المشهد — لحد 30 ث بصوت', { res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0/image-to-video', 'alibaba', 'Wan 3.0', 'i2v', { min: 2, max: 30 }, 'ga', 'Wan 3.0 بسعر أقل — لحد 30 ث بصوت', { img: IMG, need: true, end: END, res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0/reference-to-video', 'alibaba', 'Wan 3.0', 'ref', { min: 2, max: 30 }, 'ga', 'الصور المرجعية (لحد 10) بسعر أقل — لحد 30 ث بصوت', { imgs: IMGS, rmax: 10, res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0/text-to-video', 'alibaba', 'Wan 3.0', 't2v', { min: 2, max: 30 }, 'ga', 'من وصف المشهد بسعر أقل — لحد 30 ث بصوت', { res: R3, ar: A_W3 }],
    ['wan/v2.7/image-to-video', 'alibaba', 'Wan 2.7', 'i2v', { min: 2, max: 15 }, null, 'حركة واقعية — 720p أو 1080p، 2 لـ 15 ث، صامت', { img: IMG, need: true, end: END, res: R2 }],
    ['wan/v2.7/reference-to-video', 'alibaba', 'Wan 2.7', 'ref', { min: 2, max: 10 }, null, 'الصور المرجعية (لحد 5) — 2 لـ 10 ث، طولي أو عرضي، صامت', { imgs: IMGS, rmin: 1, rmax: 5, res: R2, ar: A_LTX }],
    ['wan/v2.7/text-to-video', 'alibaba', 'Wan 2.7', 't2v', { min: 2, max: 15 }, null, 'من وصف المشهد — 2 لـ 15 ث، صامت', { res: R2, ar: A5 }],
    ['wan/v2.6/image-to-video', 'alibaba', 'Wan 2.6', 'i2v', { fixed: [5, 10, 15] }, null, 'حركة واقعية — 5 أو 10 أو 15 ث، صامت', { img: IMG, need: true, res: R3 }],
    ['wan/v2.6/reference-to-video', 'alibaba', 'Wan 2.6', 'vref', { fixed: [5, 10] }, null, 'مشهد جديد على فيديو مرجعي — 5 أو 10 ث، صامت', { vid: 'video_urls', res: R2, ar: A5 }],
    ['wan/v2.6/text-to-video', 'alibaba', 'Wan 2.6', 't2v', { fixed: [5, 10, 15] }, null, 'من وصف المشهد — 5 أو 10 أو 15 ث، صامت', { res: R2 }],
    ['alibaba/happy-horse/v1.1/image-to-video', 'alibaba', 'Happy Horse 1.1', 'i2v', { min: 2, max: 15 }, null, 'حركة سريعة وجودة لحد 1080p — 2 لـ 15 ث، صامت', { img: IMG, need: true, res: R2 }],
    ['alibaba/happy-horse/v1.1/reference-to-video', 'alibaba', 'Happy Horse 1.1', 'ref', { min: 2, max: 15 }, null, 'الصور المرجعية (لحد 9) — 2 لـ 15 ث، صامت', { imgs: IMGS, rmin: 1, rmax: 9, res: R2 }],
    ['alibaba/happy-horse/v1.1/text-to-video', 'alibaba', 'Happy Horse 1.1', 't2v', { min: 3, max: 15 }, null, 'من وصف المشهد — 3 لـ 15 ث، صامت', { res: R2, ar: A5 }],
    ['alibaba/happy-horse/image-to-video', 'alibaba', 'Happy Horse 1.0', 'i2v', { min: 2, max: 15 }, null, 'حركة سريعة بسعر أقل — 2 لـ 15 ث، صامت', { img: IMG, need: true, res: R2 }],
    ['alibaba/happy-horse/reference-to-video', 'alibaba', 'Happy Horse 1.0', 'ref', { min: 2, max: 15 }, null, 'الصور المرجعية (لحد 9) بسعر أقل — 2 لـ 15 ث، صامت', { imgs: IMGS, rmin: 1, rmax: 9, res: R2 }],
    ['alibaba/happy-horse/text-to-video', 'alibaba', 'Happy Horse 1.0', 't2v', { min: 3, max: 15 }, null, 'من وصف المشهد بسعر أقل — 3 لـ 15 ث، صامت', { res: R2, ar: A5 }],
    ['xai/grok-imagine-video/v1.5/reference-to-video', 'xai', 'Grok Imagine Video 1.5', 'ref', { min: 1, max: 15 }, 'always', 'حركة سريعة ولافتة للسوشيال — صور مرجعية (لحد 7) أو صورة بداية أو البرومت بس، 1 لـ 15 ث بصوت', { img: IMG, imgs: IMGS, rmax: 7, ways: ['refimg', 'text', 'image'], res: R3, ar: A_GROK }],
    ['lightricks/ltx-2.5/image-to-video/pro', 'lightricks', 'LTX-2.5 Pro', 'i2v', { fixed: [6, 8, 10] }, 'ga', 'حركة كاميرا ناعمة — 720p أو 1080p، 6 أو 8 أو 10 ث بصوت', { img: IMG, need: true, end: END, res: R2, ar: A_LTX, pmax: 5000 }],
    ['lightricks/ltx-2.5/text-to-video/pro', 'lightricks', 'LTX-2.5 Pro', 't2v', { fixed: [6, 8, 10] }, 'ga', 'من وصف المشهد بحركة ناعمة — 6 أو 8 أو 10 ث بصوت', { res: R2, ar: A_LTX, pmax: 5000 }],
    ['lightricks/ltx-2.5/image-to-video/fast', 'lightricks', 'LTX-2.5 Fast', 'i2v', { fixed: [6, 8, 10] }, 'ga', 'أسرع ولحد 4K — 6 أو 8 أو 10 ث بصوت', { img: IMG, need: true, end: END, res: ['720p', '1080p', '2k', '4k'], ar: A_LTX, pmax: 5000 }],
    ['lightricks/ltx-2.5/text-to-video/fast', 'lightricks', 'LTX-2.5 Fast', 't2v', { fixed: [6, 8, 10] }, 'ga', 'من وصف المشهد أسرع ولحد 4K — 6 أو 8 أو 10 ث بصوت', { res: ['720p', '1080p', '2k', '4k'], ar: A_LTX, pmax: 5000 }],
    ['pixverse/v6/image-to-video', 'pixverse', 'PixVerse V6', 'i2v', { min: 1, max: 15 }, 'ga', 'حركة ومؤثرات للسوشيال — 1 لـ 15 ث بصوت', { img: IMG, need: true, end: END, res: ['360p', '540p', '720p', '1080p'], pmax: 5000 }],
    ['pixverse/v6/text-to-video', 'pixverse', 'PixVerse V6', 't2v', { min: 1, max: 15 }, 'ga', 'من وصف المشهد للسوشيال — 1 لـ 15 ث بصوت', { res: ['360p', '540p', '720p', '1080p'], ar: A_PX, pmax: 5000 }],
    ['higgsfield/cinema-studio/4.0', 'higgsfield', 'Cinema Studio 4', 'cinema', { min: 4, max: 30 }, 'ga', 'مخرج Higgsfield — مشهد سينمائي من البرومت والصور المرجعية لو موجودة (لحد 30)، 4 لـ 30 ث بصوت', { imgs: IMGS, rmax: 30, ways: ['refimg', 'text'], res: ['480p', '720p'], ar: A_SD }],
    ['higgsfield/genjutsu/motion-transfer/v1.0', 'higgsfield', 'Genjutsu', 'motion', { min: 4, max: 30, source: true }, null, 'اللي في صورة المشهد بياخد حركة الفيديو الأصلي — الطول من الفيديو (4 لـ 30 ث)', { img: IMGS, need: true, vid: 'video_url', res: R3, pmax: 10000 }],
    ['higgsfield/genjutsu/object-swap/v1.0', 'higgsfield', 'Genjutsu', 'swap', { min: 4, max: 30, source: true }, null, 'بيبدّل عنصر في الفيديو الأصلي بالمنتج اللي في صورة المشهد — الطول من الفيديو (4 لـ 30 ث)', { img: IMGS, need: true, vid: 'video_url', res: R3, pmax: 10000 }],
    // phase ز (decision 42 — «مرجع لمقطع جديد»): the reference-to-video endpoints that take a video too (their page's video_urls), as
    // their own rows — the same endpoint (`ep`), the video the reference and the scene's frame beside it when it has one
    ['bytedance/seedance-2.5/reference-to-video#video', 'bytedance', 'Seedance 2.5', 'vref', { min: 4, max: 30 }, 'ga', 'مقطع جديد واخد الكاميرا والإحساس من فيديو مرجعي، والصور المرجعية جنبه لو موجودة — 4 لـ 30 ث بصوت', { vid: 'video_urls', imgs: IMGS, rmax: 30, res: R3, ar: A_SD }],
    ['bytedance/seedance-2.0/reference-to-video#video', 'bytedance', 'Seedance 2.0', 'vref', { min: 4, max: 15 }, 'ga', 'مقطع جديد على فيديو مرجعي لحد 4K، والصور المرجعية جنبه لو موجودة — 4 لـ 15 ث بصوت', { vid: 'video_urls', imgs: IMGS, rmax: 9, res: ['480p', '720p', '1080p', '4k'], ar: A_SD }],
    ['minimax/h3/reference-to-video#video', 'minimax', 'MiniMax H3', 'vref', { min: 5, max: 15 }, null, 'مقطع جديد 2K على فيديو مرجعي، والصور المرجعية جنبه لو موجودة — 5 لـ 15 ث، صامت', { vid: 'video_urls', imgs: IMGS, rmax: 9, res: ['2K'], ar: A_MM, pmax: 7000 }],
    ['alibaba/wan-3.0-prime/reference-to-video#video', 'alibaba', 'Wan 3.0 Prime', 'vref', { min: 2, max: 30 }, 'ga', 'مقطع جديد على فيديو مرجعي بجودة عالية — لحد 30 ث بصوت', { vid: 'video_urls', imgs: IMGS, rmax: 10, res: R3, ar: A_W3 }],
    ['alibaba/wan-3.0/reference-to-video#video', 'alibaba', 'Wan 3.0', 'vref', { min: 2, max: 30 }, 'ga', 'مقطع جديد على فيديو مرجعي بسعر أقل — لحد 30 ث بصوت', { vid: 'video_urls', imgs: IMGS, rmax: 10, res: R3, ar: A_W3 }],
    ['wan/v2.7/reference-to-video#video', 'alibaba', 'Wan 2.7', 'vref', { min: 2, max: 10 }, null, 'مقطع جديد على فيديو مرجعي — 2 لـ 10 ث، طولي أو عرضي، صامت', { vid: 'video_urls', imgs: IMGS, rmax: 4, res: R2, ar: A_LTX }],
    ['higgsfield/cinema-studio/4.0#video', 'higgsfield', 'Cinema Studio 4', 'vref', { min: 4, max: 30 }, 'ga', 'مشهد سينمائي جديد على فيديو مرجعي (لحد 10) والصور المرجعية جنبه — 4 لـ 30 ث بصوت', { vid: 'video_urls', imgs: IMGS, rmax: 30, res: ['480p', '720p'], ar: A_SD }],
    ['higgsfield/genjutsu/restyle/v1.0', 'higgsfield', 'Genjutsu', 'restyle', { min: 4, max: 30, source: true }, null, 'بيغيّر ستايل الفيديو الأصلي (أنمي، رسم …) بنفس حركته وصوته — الطول من الفيديو (4 لـ 30 ث)', { vid: 'video_url', res: R3, preset: true, pmax: 10000 }],
  ];
  // the companies in the menu's order (Safwat's pick: the company, then its model)
  const HF_CO = freeze({ minimax: 'MiniMax (H3 · Hailuo)', bytedance: 'ByteDance (Seedance)', kling: 'Kling', alibaba: 'Alibaba (Wan · Happy Horse)', xai: 'xAI (Grok)', lightricks: 'Lightricks (LTX)', pixverse: 'PixVerse', higgsfield: 'Higgsfield (Cinema Studio · Genjutsu)', meta: 'Meta (Muse)' });
  const KIND = freeze({ image: 'من صورة', text: 'من كلام', video: 'من فيديو', refs: 'بصور مرجعية' });
  const SND = { ga: 'generate_audio', on: 'sound', keep: 'keep' }; // the switch's field as the page names it ('always' = its own sound, no switch)
  // a workflow on a video: the kind of «فيديو مرجعي» it is (an edit, an extension, a swap and a restyle change the video itself)
  const HF_VWAY = { edit: 'edit', extend: 'edit', swap: 'edit', restyle: 'edit', motion: 'motion', vref: 'ref' };
  const inOrder = (ws) => WAY_LIST.filter((w) => ws.includes(w));
  const hfRow = ([id, co, name, way, clip, snd, note, hf]) => {
    const ways = inOrder(hf.ways ? hf.ways : hf.vid ? [HF_VWAY[way]] : way === 'ref' ? ['refimg'] : way === 't2v' ? ['text'] : hf.end ? ['image', 'firstlast'] : ['image']);
    const kind = hf.vid ? 'video' : ways.includes('image') && hf.need ? 'image' : ways.includes('refimg') && !ways.includes('image') ? 'refs' : 'text';
    const H = Object.assign({ img: null, need: false, end: null, imgs: null, rmin: 0, rmax: 0, vid: null, res: null, ar: null, pmax: 2500, preset: false }, hf, { res: hf.res ? freeze(hf.res.slice()) : null, snd: SND[snd] || null });
    delete H.ways;
    return freeze({ id, ep: id.split('#')[0], name, co, way: HF_WAY[way], kind, ways: freeze(ways), note, clip: freeze(clip), audio: !!snd, rate: null, rmax: H.rmax, rmin: H.rmin, res: H.res, hf: freeze(H) });
  };
  const HF = freeze(HF_ROWS.map(hfRow));
  // one row of Higgsfield's catalog of today the server built (decision 6) — null when it does not hold
  const HF_ID = /^[a-z0-9][a-z0-9._-]{0,60}(\/[a-z0-9][a-z0-9._-]{0,60}){1,5}(#video)?$/;
  const HF_FIELDS = freeze({ img: ['image_url', 'first_frame_url', 'image_urls'], end: ['end_image_url', 'last_image_url', 'last_frame_url'], imgs: ['image_urls'], vid: ['video_url', 'video_urls'] });
  function hfRowOf(r) {
    if (!Array.isArray(r) || r.length !== 8) return null;
    const [id, co, name, way, clip, snd, note, hf] = r;
    if (typeof id !== 'string' || !HF_ID.test(id) || typeof co !== 'string' || !/^[a-z0-9-]{2,20}$/.test(co) || typeof name !== 'string' || !name.trim() || !Object.prototype.hasOwnProperty.call(HF_WAY, way)) return null;
    if (!clip || typeof clip !== 'object' || (snd !== null && !['ga', 'on', 'keep', 'always'].includes(snd)) || !hf || typeof hf !== 'object') return null;
    const n60 = (v) => Number.isInteger(v) && v >= 1 && v <= 60;
    const fixed = Array.isArray(clip.fixed) ? clip.fixed.filter(n60) : null;
    const C = fixed && fixed.length ? { fixed } : n60(clip.min) && n60(clip.max) && clip.min <= clip.max ? (clip.source === true ? { min: clip.min, max: clip.max, source: true } : { min: clip.min, max: clip.max }) : null;
    if (!C) return null;
    const H = {};
    for (const k of ['img', 'end', 'imgs', 'vid']) if (hf[k] != null) { if (!HF_FIELDS[k].includes(hf[k])) return null; H[k] = hf[k]; }
    if (hf.need === true) H.need = true;
    if (Number.isInteger(hf.rmax) && hf.rmax >= 1 && hf.rmax <= 50) H.rmax = hf.rmax;
    if (Number.isInteger(hf.rmin) && hf.rmin >= 1 && hf.rmin <= (H.rmax || 0)) H.rmin = hf.rmin;
    const list = (v, re, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && re.test(x)).slice(0, max) : []);
    const res = list(hf.res, /^[0-9.]{1,4}[kKp]$/, 8); if (res.length) H.res = res;
    const ar = list(hf.ar, /^(auto|adaptive|\d{1,2}(\.\d{1,2})?:\d{1,2})$/, 12); if (ar.length) H.ar = ar;
    if (Number.isInteger(hf.pmax) && hf.pmax >= 100 && hf.pmax <= 40000) H.pmax = hf.pmax;
    if (hf.preset === true) H.preset = true;
    const ws = list(hf.ways, /^[a-z]{3,10}$/, 4).filter((w) => WAY_LIST.includes(w)); if (ws.length) H.ways = ws;
    if (HF_VWAY[way] && !H.vid) return null; // a workflow on a video with no video field
    return hfRow([id, co, name.trim().slice(0, 60), way, C, snd, typeof note === 'string' ? note.slice(0, 160) : '', H]);
  }
  // a Magnific tool's models from a list (the four above or the live one): the ways it keeps (the Space's — decision 58) and its rate
  // (the Space free; the credits priced by Magnific itself — null)
  function mgModels(keep, rate, list) {
    return freeze((list || MAGNIFIC).map((m) => { const ways = keep ? m.ways.filter((w) => keep.includes(w)) : m.ways.slice(); if (!ways.length) return null;
      return freeze(Object.assign({}, m, { ways: freeze(ways), rate, rmax: ways.includes('refimg') || ways.includes('ref') ? m.rmax || 0 : 0, res: freeze((m.res || []).slice()), mg: freeze(Object.assign({}, m.mg)) })); }).filter(Boolean));
  }
  const TOOLS = freeze([
    // decision 43 (Safwat 5 Dec — the Space's video on Magnific's site «ببلاش (Relax)»): the Space free; from the system (the bridge's
    // MCP) every clip is the account's credits whatever its plan — Relax is Magnific's site only — so that one is named for its credits
    // (it was «الـ API», though it never was Magnific's API key)
    freeze({ id: 'space', name: 'Magnific (الـ Space — من غير كريدت)', short: 'Magnific Space', unit: 'free', link: 'magnific', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بتتولد على موقع Magnific ببلاش (Relax في باقتك): «ابعت لـ Magnific» وبعدها «تشغيل» في الـ Space و«هات النتائج»',
      live: 'magnific', keep: SPACE_WAYS, def: MG_DEF, old: MG_OLD, models: mgModels(SPACE_WAYS, 0) }),
    freeze({ id: 'magnific', name: 'Magnific (بكريدت الحساب)', short: 'Magnific بالكريدت', unit: 'credits', link: 'magnific', does: freeze({ clips: true, voice: true, music: true }),
      note: 'بكريدت حساب Magnific المربوط (من السيستم مفيش Relax — الـ Relax على موقع Magnific بس) والسعر من Magnific نفسه قبل كل مقطع — والتعليق الصوتي (ElevenLabs) والموسيقى كمان',
      live: 'magnific', def: MG_DEF, old: MG_OLD, models: mgModels(null, null) }),
    // Higgsfield with its API key (phase F): every video workflow of the API (HF below), the company then the model in the menu,
    // MiniMax H3 «من صورة» first (Safwat's pick); USD on its own monthly cap (video_usd.higgsfield — not the AI budget), a clip's
    // price Higgsfield's own estimate (rate null — never a number of ours). old = a campaign's model id from before: the page's
    // Magnific ids (an old campaign whose settings provider was Higgsfield) and the MCP era's — read as these API models
    freeze({ id: 'higgsfield', name: 'Higgsfield', short: 'Higgsfield', unit: 'usd', cap: 'usd', link: 'higgsfield', def: 'minimax/h3/image-to-video', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بمفتاح Higgsfield API — كل موديلات الفيديو بتاعته، بالدولار من رصيد الـ API على سقف Higgsfield الشهري لوحده، والسعر من Higgsfield نفسه قبل كل مقطع',
      old: freeze({ 'seedance-2.5': 'bytedance/seedance-2.5/image-to-video', 'seedance-2.0': 'bytedance/seedance-2.5/image-to-video', 'kling-2.5': 'kling-video/v3.0/std/image-to-video', 'minimax-h3': 'minimax/h3/image-to-video',
        seedance_2_5: 'bytedance/seedance-2.5/image-to-video', kling3_0: 'kling-video/v3.0/std/image-to-video', minimax_h3: 'minimax/h3/image-to-video', marketing_studio_video: 'bytedance/seedance-2.5/image-to-video' }),
      models: HF }),
    // Google Veo with the Gemini key (decision 39 — Safwat 5 Dec: «مفتاح Gemini الرسمي»): 4, 6 or 8 seconds a clip at 720p with its own
    // sound, from the scene's frame or its words alone, USD a second on the AI budget — the rates as the secondary sources found by search
    // say them (Oct 2026; Google's own page could not be read from here): Standard $0.40, Fast $0.10, Lite $0.05 at 720p. No free tier
    // on the API (the free credits are Google Flow's site only)
    freeze({ id: 'veo', name: 'Google Veo', short: 'Veo', unit: 'usd', link: 'gemini', does: freeze({ clips: true, voice: false, music: false }),
      note: 'بمفتاح Gemini — بالدولار على سقف الـ AI الشهري (الـ API مالوش مجاني)',
      models: freeze([
        freeze({ id: 'veo-3.1-generate-preview', name: 'Veo 3.1', note: 'شخص بيتكلم بصوت طبيعي ومشاهد واقعية — 4 أو 6 أو 8 ث بصوت، 720p', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.4, ways: IMAGE_TEXT }),
        freeze({ id: 'veo-3.1-fast-generate-preview', name: 'Veo 3.1 Fast', note: 'نفس Veo أرخص وأسرع — 4 أو 6 أو 8 ث بصوت، 720p', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.1, ways: IMAGE_TEXT }),
        freeze({ id: 'veo-3.1-lite-generate-preview', name: 'Veo 3.1 Lite', note: 'أرخص Veo — مسودات وأفكار سريعة، 4 أو 6 أو 8 ث بصوت، 720p', clip: { fixed: [4, 6, 8] }, audio: true, rate: 0.05, ways: IMAGE_TEXT }),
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
  // (the linked account's credits — ElevenLabs inside), the music on the account's credits (Lyria); the cut and the mixes cost no credits
  const HELPERS = freeze({
    voice: freeze([freeze({ id: 'magnific', name: 'Magnific (بكريدت الحساب)', unit: 'credits', link: 'magnific' })]),
    music: freeze([freeze({ id: 'magnific', name: 'Magnific (بكريدت الحساب)', unit: 'credits', link: 'magnific' })]),
    // decision 34: the cut and the mixes (the clips together, the voice and the music over them) — on Magnific's account, whatever the tool
    cut: freeze([freeze({ id: 'magnific', name: 'Magnific (بكريدت الحساب)', unit: 'credits', link: 'magnific' })]),
  });
  const WHAT = freeze({ clips: 'مقاطع الفيديو', voice: 'التعليق الصوتي', music: 'الموسيقى', cut: 'تجميع المشاهد' });
  // decision 34 (Safwat 5 Dec — «تبقي ظاهرة كل الادوات اللي ممكن اربطها و يبقي مكتوب مربوط او مش مربوط»): the card of «الإعدادات › الربط
  // بالمنصات» each account (a tool's or a helper's link) is linked from — a test holds them to _shared/settings-link.js CARDS, and a new
  // tool's account must have its card here
  const LINKS = freeze({ magnific: 'Magnific', higgsfield: 'Higgsfield', gemini: 'Gemini (Google)', fal: 'fal.ai (فيديو)', runway: 'Runway (فيديو)', kling: 'Kling (فيديو)' });

  // ---- the live lists (phase ح — decision 56): a tool with `live` takes its models from its source's list once one is set (the server
  // reads Magnific's video_models_list, the page gets it in video_tools); a list that does not hold leaves the catalog's own
  const LIVE = {};
  const SLUG = /^[a-z0-9][a-z0-9._-]{0,79}$/;
  const strs = (v, re, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && re.test(x)).slice(0, max) : []);
  const intIn = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  /** One model of a live list as the catalog keeps it — null when it does not hold (a test holds it to _shared/magnific-models.js). */
  function cleanLive(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !SLUG.test(x.id) || typeof x.name !== 'string' || !x.name.trim()) return null;
    const c = x.clip || {}; const fixed = Array.isArray(c.fixed) ? c.fixed.filter((n) => intIn(n, 1, 30) != null) : null;
    const clip = fixed && fixed.length ? { fixed } : intIn(c.min, 1, 30) != null && intIn(c.max, 1, 30) != null && c.min <= c.max ? { min: c.min, max: c.max } : null;
    const ways = WAY_LIST.filter((w) => Array.isArray(x.ways) && x.ways.includes(w));
    if (!clip || !ways.length) return null;
    const g = x.mg && typeof x.mg === 'object' ? x.mg : {};
    return { id: x.id, name: x.name.trim().slice(0, 60), note: typeof x.note === 'string' ? x.note.slice(0, 160) : '', clip, audio: x.audio === true, ways, rmax: intIn(x.rmax, 0, 30) || 0,
      res: strs(x.res, /^[A-Za-z0-9 ]{1,12}$/, 8).filter((r) => !/draft/i.test(r)), // Magnific's preview mode is no quality
      mg: { ratios: strs(g.ratios, /^(auto|\d{1,2}:\d{1,2})$/, 12), promptMax: intIn(g.promptMax, 500, 40000) || 2500, noMusic: g.noMusic === true, soundRequired: g.soundRequired === true,
        multishot: g.multishot === true, refTypes: strs(g.refTypes, /^(image|product|character)$/, 3), vrefs: intIn(g.vrefs, 0, 10) || 0, end: g.end === true, endNot: strs(g.endNot, /^[A-Za-z0-9 ]{1,12}$/, 4) } };
  }
  /** Set a source's live list (the tools whose `live` is it) → the models kept; none kept = the catalog's own again. Higgsfield's
   *  catalog of today ({ ids, add } — decision 6): our rows whose endpoint is still there, then the new ones. */
  function setLive(source, list) {
    if (source === 'higgsfield') {
      const t = TOOLS.find((x) => x.id === 'higgsfield');
      const ids = new Set(list && typeof list === 'object' && Array.isArray(list.ids) ? list.ids.filter((x) => typeof x === 'string') : []);
      if (!t || !ids.size) { delete LIVE.higgsfield; return 0; }
      const models = HF.filter((x) => ids.has(x.ep)); const seen = new Set(models.map((x) => x.id));
      (Array.isArray(list.add) ? list.add : []).map(hfRowOf).forEach((x) => { if (x && ids.has(x.ep) && !seen.has(x.id)) { seen.add(x.id); models.push(x); } });
      if (!models.length) { delete LIVE.higgsfield; return 0; }
      LIVE.higgsfield = freeze(Object.assign({}, t, { models: freeze(models) })); return models.length;
    }
    const L = (Array.isArray(list) ? list : []).map(cleanLive).filter(Boolean);
    TOOLS.forEach((t) => {
      if (t.live !== source) return;
      const models = L.length ? mgModels(t.keep || null, t.unit === 'free' ? 0 : null, L) : null;
      if (models && models.length) LIVE[t.id] = freeze(Object.assign({}, t, { models })); else delete LIVE[t.id];
    });
    return L.length;
  }
  /** Whether a tool's models are its source's live list now. */
  const live = (toolId) => !!LIVE[toolId];
  const tool = (id) => { const t = TOOLS.find((x) => x.id === id) || null; return t && LIVE[t.id] ? LIVE[t.id] : t; };
  /** A model id of the tool as it stands: its own, else an old id read as its model (Higgsfield's from before phase F, Magnific's page
   *  ids of before phase ح) — null = neither. */
  const canon = (toolId, modelId) => { const t = tool(toolId); if (!t) return null; if (t.models.some((m) => m.id === modelId)) return modelId; const o = t.old && Object.prototype.hasOwnProperty.call(t.old, modelId) ? t.old[modelId] : null; return o && t.models.some((m) => m.id === o) ? o : null; };
  // a model the tool does not have = its old id's model, else the tool's default (Higgsfield's MiniMax H3 — Safwat's pick), else its first
  const model = (toolId, modelId) => { const t = tool(toolId); if (!t) return null; const c = canon(toolId, modelId); return (c && t.models.find((m) => m.id === c)) || (t.def && t.models.find((m) => m.id === t.def)) || t.models[0]; };
  const has = (toolId, modelId) => { const t = tool(toolId); return !!(t && t.models.some((m) => m.id === modelId)); };
  /** A clip's seconds the model takes, nearest to d (its fixed lengths, else within its range). */
  function clipSeconds(toolId, modelId, d) {
    const m = model(toolId, modelId); const n = Math.max(1, Math.round(Number(d) || 0)); if (!m) return n;
    if (m.clip.fixed) return m.clip.fixed.reduce((best, x) => (Math.abs(x - n) < Math.abs(best - n) ? x : best), m.clip.fixed[0]);
    return Math.max(m.clip.min, Math.min(m.clip.max, n));
  }
  /** The clip lengths of any tool's model by its id alone (an id on two tools — Seedance 2.0 on fal.ai and Higgsfield — has the same
   *  lengths on both) — null when unknown. */
  function clipOf(modelId) { for (const x of TOOLS) { const m = tool(x.id).models.find((y) => y.id === modelId); if (m) return m.clip; } return null; }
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
  // no amount = the tool prices the clip itself before «ولّد» (Higgsfield, Magnific — `who` its name)
  const unitText = (unit, amount, word, who) => (unit === 'free' ? 'من غير كريدت' : amount == null ? 'السعر من ' + (who || 'الأداة') + ' قبل «ولّد»' : unit === 'usd' ? '$' + amount : amount + ' ' + (word || 'كريدت'));

  // ---- Higgsfield's menu (phase F): the company, then its model with what it takes from the scene
  /** The companies of a tool's models in the catalog's order: [{ id, name }] ([] = a tool with no companies — one list of models);
   *  with a way, the companies that have a model making it (phase ز). */
  const companies = (toolId, way) => { const t = tool(toolId); if (!t) return []; const out = []; t.models.forEach((m) => { if (m.co && (!way || waysOf(toolId, m.id).includes(way)) && !out.some((c) => c.id === m.co)) out.push({ id: m.co, name: HF_CO[m.co] || m.co }); }); return out; };
  /** A model's line in the menu: its name and its workflow (the menu is a way's models — what they take is the way itself). */
  const label = (m) => (!m ? '' : !m.way ? m.name : m.name + ' — ' + m.way);
  // a model in a dropdown — its name only (Safwat 7 Dec «شيل الكلام اللي جمب اسم الموديل ف كل الفلوهات»); the way stays only when another
  // row of the same list has the same name (Higgsfield's image / text endpoints of one model)
  const shortLabel = (m, list) => (!m ? '' : (list || []).some((x) => x !== m && x.name === m.name && x.co === m.co) ? label(m) : m.name);
  /** The quality a clip is made in (Safwat: 720p unless changed): the one asked when the model takes it, else 720p when it does, else
   *  its only one — null = a model with no quality to pick (its endpoint fixes it). */
  function quality(toolId, modelId, want) {
    const R = resOf(toolId, modelId); if (!R.length) return null;
    return R.includes(want) ? want : R.includes('720p') ? '720p' : R[0];
  }
  /** The qualities a model takes (Higgsfield's hf.res, Magnific's res) — [] = none to pick. */
  function resOf(toolId, modelId) { const m = model(toolId, modelId); const R = m && (m.res || (m.hf && m.hf.res)); return Array.isArray(R) ? R : []; }
  /** The shape sent for the campaign's size: with the scene's frame and «auto» / «adaptive» in its list = that word (the clip follows
   *  the frame); else the nearest of its shapes; null = a model with no shape to pick (it follows the frame or the source). */
  function shape(toolId, modelId, size, withFrame) {
    const m = model(toolId, modelId); const A = m && m.hf && m.hf.ar; if (!A || !A.length) return null;
    if (withFrame) { const free = A.find((x) => x === 'auto') || A.find((x) => x === 'adaptive'); if (free) return free; }
    const num = (r) => { const p = String(r).split(':').map(Number); return p.length === 2 && p[0] > 0 && p[1] > 0 ? p[0] / p[1] : null; };
    const want = num(size) || 9 / 16; let best = null; let gap = Infinity;
    A.forEach((r) => { const v = num(r); if (v == null) return; const g = Math.abs(Math.log(v / want)); if (g < gap - 1e-9) { gap = g; best = r; } });
    return best;
  }

  // ---- the ways (phase ز — decisions 37, 38 and 42)
  /** The ways a model makes a scene (a model with none written takes the scene's frame — fal.ai, Runway and Kling's image-to-video). */
  function waysOf(toolId, modelId) { const t = tool(toolId); const m = t && t.models.find((x) => x.id === modelId); return m ? m.ways || IMAGE_ONLY : []; }
  const supports = (toolId, modelId, way) => waysOf(toolId, modelId).includes(way);
  /** Every way some model of the tool makes, in WAY_LIST's order. */
  const toolWays = (toolId) => { const t = tool(toolId); if (!t) return []; return WAY_LIST.filter((w) => t.models.some((m) => (m.ways || IMAGE_ONLY).includes(w))); };
  /** The tool's models that make the way, in the catalog's order. */
  const modelsFor = (toolId, way) => { const t = tool(toolId); return t ? t.models.filter((m) => (m.ways || IMAGE_ONLY).includes(way)) : []; };
  /** Safwat 27 Dec («هنا مش ظاهر كل الموديلز اللي موجودة»): the menu of a tool for a way — every model of the tool, the ones that make
   *  the way first, then the rest locked with why (`why`: what it makes instead); a model whose name already has a usable row (the same
   *  model's workflow for another way) is not listed twice. [{ m, why }] — why = null for a usable one. */
  function menuFor(toolId, way) {
    const t = tool(toolId); if (!t) return [];
    const ok = way ? modelsFor(toolId, way) : t.models.slice(); const names = new Set(ok.map((m) => m.co + '|' + m.name));
    const rest = []; const seen = new Set();
    t.models.forEach((m) => { if (ok.includes(m)) return; const k = m.co + '|' + m.name; if (names.has(k) || seen.has(k)) return; seen.add(k);
      const ws = t.models.filter((y) => y.co + '|' + y.name === k).flatMap((y) => y.ways || IMAGE_ONLY).filter((w, i, a) => a.indexOf(w) === i);
      rest.push({ m, why: 'بيعمل ' + (ws.map((w) => '«' + (WAYS[w] || w) + '»').join(' · ') || 'نوع تاني') + ' بس' }); });
    return ok.map((m) => ({ m, why: null })).concat(rest);
  }
  /** A model of the tool for the way: the one asked (or its old id's) when it makes it, else the same model's workflow that does
   *  (Seedance 2.5 from a frame → Seedance 2.5 from words), else its company's first that does, else the tool's default when it does,
   *  else the first that does — null = the tool makes no scene that way. */
  function modelFor(toolId, way, modelId) {
    const t = tool(toolId); if (!t) return null; const c = canon(toolId, modelId);
    const ok = (id) => !!id && supports(toolId, id, way);
    if (ok(c)) return c;
    const cur = c ? t.models.find((m) => m.id === c) : null; const list = modelsFor(toolId, way);
    const same = cur && (list.find((m) => m.name === cur.name) || (cur.co && list.find((m) => m.co === cur.co)));
    if (same) return same.id; if (ok(t.def)) return t.def; return list[0] ? list[0].id : null;
  }
  /** The way a scene is made with this model: the one wanted when the model makes it, else «من صورة» when it does (an old campaign —
   *  its clips were all from the scene's frame), else the model's first. */
  function wayOf(toolId, modelId, want) {
    const W = waysOf(toolId, canon(toolId, modelId) || ''); if (!W.length) return 'image';
    return W.includes(want) ? want : W.includes('image') ? 'image' : W[0];
  }
  /** What a scene needs for the way with this model (decision 54): the way's own (NEEDS), and what the model needs beyond it — its
   *  reference images beside a video when its page asks for one at least (rmin), its frame when its workflow cannot go without one. */
  function needsOf(toolId, modelId, way) {
    const base = NEEDS[way] || NEEDS.image; const m = model(toolId, modelId); if (!m) return base;
    const out = Object.assign({}, base);
    if ((way === 'refimg' || way === 'edit' || way === 'ref') && (m.rmin || 0) > 0 && (m.rmax || 0) > 0) out.refs = true;
    if (way !== 'text' && way !== 'refimg' && m.hf && m.hf.need && m.hf.img) out.img = true;
    return freeze(out);
  }
  /** How many reference images a model takes (0 = none) / needs at least. */
  const refsMax = (toolId, modelId) => { const m = model(toolId, modelId); return (m && m.rmax) || 0; };
  const refsMin = (toolId, modelId) => { const m = model(toolId, modelId); return (m && m.rmin) || 0; };
  /** Whether the way sends reference images with this model: «صور + برومت», and beside a video when the model takes them. */
  const takesRefs = (toolId, modelId, way) => (way === 'refimg' || way === 'edit' || way === 'ref') && refsMax(toolId, modelId) > 0;
  /** The endpoint a model is sent to (a Higgsfield row's — one endpoint can be two rows), else its id. */
  const endpoint = (m) => (m && (m.ep || m.id)) || null;
  // video tools ز2 (decision 46): the admin's default for new campaigns (settings «ai».video) read against the catalog — the server's
  // video_tools / campaignTool, the settings tab and the campaign by this one rule
  const SIZES = Object.freeze(['9:16', '1:1', '4:5', '16:9']);
  /** { way, tool, model, size, voice } of a default as saved: a known tool, a way it makes (else «من صورة», else its first), its model for
   *  that way (modelFor), one of the four sizes (9:16), «native» only on a model with its own sound; no known tool = null. */
  function defaultOf(raw) {
    const d = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null; if (!d || typeof d.tool !== 'string' || !tool(d.tool)) return null;
    const ways = toolWays(d.tool); if (!ways.length) return null;
    const way = ways.includes(d.way) ? d.way : ways.includes('image') ? 'image' : ways[0];
    const mdl = modelFor(d.tool, way, typeof d.model === 'string' ? d.model : ''); if (!mdl) return null;
    return { way, tool: d.tool, model: mdl, size: SIZES.includes(d.size) ? d.size : '9:16', voice: 'native' }; // Safwat 7 Dec: the model's own sound by default — a voice-over of one's own is uploaded in the campaign
  }

  // phase ط1 (Safwat 6 Dec — «هنشيل كله و نسيب ماكنفيج بكريديت و ماكنفيج من غير كريتيدت و هيكسفيلد»; decision 65): the tools the
  // campaign and the settings' video tab show, in his order — the others keep their code and their cards in «الربط بالمنصات»
  const SHOWN = freeze(['magnific', 'space', 'higgsfield']);
  const shown = (id) => SHOWN.includes(id);
  /** The seconds a clip of the model can be (decision 66 — «حسب الموديل»): its fixed lengths, else every second of its range. */
  function durations(toolId, modelId) {
    const m = model(toolId, modelId); const c = m && m.clip; if (!c) return [];
    if (Array.isArray(c.fixed)) return c.fixed.slice().sort((a, b) => a - b);
    const lo = Math.max(1, Math.round(Number(c.min) || 1)); const hi = Math.max(lo, Math.round(Number(c.max) || lo)); const out = [];
    for (let d = lo; d <= hi; d++) out.push(d); return out;
  }

  return Object.freeze({ menuFor, TOOLS, HELPERS, WHAT, LINKS, KIND, WAYS, WAY_LIST, VIDEO_WAYS, WAY_TOP, NEEDS, tool, model, has, canon, clipSeconds, clipOf, audio, does, rateOf, estimate, helpers, linkedTools, fromProvider, unitText, companies, label, shortLabel, quality, resOf, shape,
    waysOf, supports, toolWays, modelsFor, modelFor, wayOf, endpoint, SIZES, defaultOf, topOf, needsOf, refsMax, refsMin, takesRefs, setLive, live, cleanLive, TYPES, typeWay, typeOf, SHOWN, shown, durations });
});
