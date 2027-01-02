/* The campaign's image tools — posts and carousels (phase ي2 — Safwat 6 Dec: «نفس المنطق بتاع الفيديوهات يتطبق علي فلو توليد البوستات و
   توليد الكاروسيل — ك فلو و ك ادوات … و تجيب كل الموديلز المتاحة فعلاً»; docs/superpowers/plans/2026-12-06-campaign-media-pass.md).
   Not a block. Pure (UMD), no network: the page (step 1's type → tool → model → quality, a piece's own model, the settings' «الصور»
   tab) and the server (ai-images: the tool and model a campaign image is made with, its price before «ولّد») run the same file —
   app/js/pages/image-tools.js = supabase/functions/_shared/image-tools.js byte for byte (tests/domain/image-tools.test.mjs).
     IBImageTools.TYPES               { post: [ref · text], carousel: [chain · apart · pano] } — his answers (ي3; renamed 27 Dec — «صورة فقط»
                                      = the product's photo with no words on it, «تصميم بكلام» = a design whose words are all optional)
     IBImageTools.whyNot(tool, model, type) → why the model cannot make the type (the menus show it locked with this), else null
                                      (the product kept) or a design with words; a carousel of linked slides (each the one before as its
                                      reference), separate slides, or one panorama split into the slides
     IBImageTools.TOOLS               the tools in his order (the usable first on the page): magnific (the linked account's credits —
                                      its live list), space (the Space, free), higgsfield (its API key, USD on its own cap), openai /
                                      gemini (their keys directly, USD on the AI budget). A model: { id, name, note, refs (how many
                                      reference images it takes — 0 = none), res [1k · 2k · 4k … as the tool names them], quality [],
                                      ratios [], text (good at words in the image), usd (a fixed price, else null = the tool's own) }
     IBImageTools.tool(id) · model(toolId, modelId) · modelsFor(toolId, type) · modelFor(toolId, type, modelId) · supports(…)
     IBImageTools.resOf(toolId, modelId, want) → the model's resolution nearest to want (2k by default) — null when it has none
     IBImageTools.ratioOf(toolId, modelId, size) → the model's aspect ratio nearest to the piece's size («1080x1350» → 4:5)
     IBImageTools.panoRatio(toolId, modelId, size, slides) → the widest ratio the model makes for a panorama of the slides, or null
     IBImageTools.setLive('magnific', models) → the count kept · live(toolId) · imageModelOf(raw) (one of Magnific's images_models_list)
     IBImageTools.setLive('higgsfield', { ids, add }) → Higgsfield's catalog of today (2026-12-23-ai-models-live.md decision 6 — the server
                                      reads docs.higgsfield.ai each day, _shared/higgsfield-catalog.js): our rows whose endpoint is still
                                      there, and the new ones built from their schema (`add`)
     magnific_api (decision 3 — Safwat: «يفضل منصة بحالته»): Magnific's API key, its four models as before (credits = our estimate of
                                      one image — `est`; the API answers no figure and no list)
     IBImageTools.defaultOf(raw, kind) → the admin's default for new campaigns (settings «ai».image_campaign) read against the catalog
   Magnific's account (his answer: «حسابي المربوط زي الفيديو»): its models from images_models_list (the server reads it through the
   bridge — setLive), priced by Magnific itself before «ولّد» (simulate_cost on images_generate); its API key stays the studio's and the
   image tool's. Higgsfield: every image workflow of the API by its endpoint id (docs.higgsfield.ai, read 6 Dec —
   docs/superpowers/reference/higgsfield-image-models.json), its input built by the server from `hf`. */
(function (root, factory) {
  const api = factory(); root.IBImageTools = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const freeze = (o) => Object.freeze(o);
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const TYPES = freeze({
    post: freeze([freeze({ id: 'ref', name: 'صورة فقط', note: 'صورة المنتج من غير أي كلام عليها — صور المنتج والأمثلة بتتبعت للموديل' }), freeze({ id: 'text', name: 'تصميم بكلام', note: 'تصميم فيه كلام — العنوان والبادج / العرض ومكان الكلام، وكلهم اختياري' })]),
    carousel: freeze([freeze({ id: 'chain', name: 'سلايدات متصلة', note: 'كل سلايد بياخد اللي قبله مرجع — نفس المكان والإضاءة والقصة بتكمّل' }), freeze({ id: 'apart', name: 'سلايدات منفصلة', note: 'كل سلايد بيتولد لوحده' }), freeze({ id: 'pano', name: 'بانوراما متقسمة', note: 'صورة واحدة عريضة بتتقسم على السلايدات — لما تسحب على إنستجرام بتكمّل' })]),
  });
  const typeIds = (kind) => (TYPES[kind] || []).map((t) => t.id);
  const RES_ORDER = ['720p', '768p', '1k', '1080p', '1.5k', '2k', '3k', '4k', '8k'];
  const resRank = (r) => { const i = RES_ORDER.indexOf(String(r)); return i < 0 ? 99 : i; };
  const m = (o) => freeze({ note: '', refs: 0, res: freeze([]), quality: freeze([]), ratios: freeze([]), text: false, usd: null, ...o });
  // Magnific's account before its live list lands (and when the bridge is not linked): the models read on 6 Dec, Magnific's own
  // recommendation first — replaced by the live list (setLive) as soon as the server has read it
  const MG_RATIOS = freeze(['1:1', '4:5', '5:4', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9', '21:9', '2:1', '1:2']);
  const MG_SEED = freeze([
    m({ id: 'imagen-nano-banana-2-1', name: 'Google Nano Banana 2.1', note: 'الأفضل عمومًا — مراجع ومنتجات وكلام', refs: 12, res: freeze(['1k', '2k', '4k']), ratios: freeze(MG_RATIOS.concat(['4:1', '8:1'])), text: true, wide: 8 }),
    m({ id: 'gpt-2-6', name: 'GPT 2.6', note: 'تصميمات فيها كلام كتير وتعديل صور', refs: 12, res: freeze(['1k', '2k', '4k']), quality: freeze(['low', 'medium', 'high', 'xhigh', 'max']), ratios: freeze(MG_RATIOS.concat(['3:1'])), text: true, wide: 8 }),
    m({ id: 'mai-image-2-7', name: 'MAI Image 2.7', note: 'تعديل بالمراجع', refs: 12, res: freeze(['1k', '2k']), ratios: freeze(['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3']) }),
    m({ id: 'seedream-5-5', name: 'Seedream 5.5', note: 'منتجات وتعديل بالمرجعية', refs: 12, res: freeze(['1k', '1.5k', '2k']), ratios: freeze(['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9']), wide: 16 }),
    m({ id: 'imagen-nano-banana-2-flash', name: 'Google Nano Banana 2', note: '', refs: 12, res: freeze(['1k', '2k', '4k']), ratios: freeze(MG_RATIOS.concat(['4:1', '8:1'])), text: true, wide: 8 }),
    m({ id: 'imagen-nano-banana-2', name: 'Google Nano Banana Pro', refs: 12, res: freeze(['1k', '2k', '4k']), ratios: MG_RATIOS, text: true, wide: 8 }),
    m({ id: 'flux-3-image', name: 'Flux.3 Image', refs: 12, res: freeze(['768p', '1k', '1.5k', '2k', '4k']), ratios: freeze(MG_RATIOS.concat(['5:7', '7:5', '9:21'])) }),
    m({ id: 'ideogram-4-6', name: 'Ideogram 4.6', note: 'كلام وتايبوجرافي', refs: 12, res: freeze(['2k', '4k']), quality: freeze(['low', 'medium', 'high']), ratios: freeze(MG_RATIOS.concat(['3:1', '1:3'])), text: true }),
    m({ id: 'kling-4-0-image', name: 'Kling Image 4.0', refs: 12, res: freeze(['2k', '4k', '8k']), ratios: freeze(['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3', '21:9']) }),
    m({ id: 'minimax-h3-image', name: 'MiniMax H3 Image', refs: 12, res: freeze(['1k', '2k', '4k']), ratios: freeze(['1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '5:4', '4:5', '21:9']) }),
    m({ id: 'qwen-image-3-0-pro', name: 'Qwen Image 3.0 Pro', refs: 12, res: freeze(['1k', '2k']), ratios: MG_RATIOS }),
    m({ id: 'flux-2-max', name: 'Flux.2 Max', refs: 12, res: freeze(['1k', '2k']), ratios: MG_RATIOS }),
    m({ id: 'recraft-v4-1', name: 'Recraft V4.1', note: 'ستايلات وتصميم', refs: 0, ratios: MG_RATIOS }),
    m({ id: 'z-image', name: 'Z-Image', note: 'سريع ورخيص', refs: 0, ratios: MG_RATIOS }),
  ]);
  // Higgsfield's image workflows (docs/superpowers/reference/higgsfield-image-models.json): hf = how the server builds the input —
  // img: the reference field and whether it is a list (max = refs), res: the field's name for the resolution, need: required images
  const HF_AR = { soul: ['9:16', '16:9', '4:3', '3:4', '1:1', '2:3', '3:2'], ms: ['1:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16', '21:9'], rc: ['1:1', '2:1', '1:2', '3:2', '2:3', '4:3', '3:4', '5:4', '4:5', '6:10', '14:10', '10:14', '16:9', '9:16'], qw: ['1:1', '2:3', '3:2', '3:4', '4:3', '7:9', '9:7', '9:16', '16:9', '21:9'] };
  const HF = freeze([
    m({ id: 'marketing-studio/image/sunburst', name: 'Marketing Studio Image 2.5 Sunburst', note: 'إعلانات ومنتجات — بالمراجع', refs: 16, res: freeze(['1k', '2k', '4k']), quality: freeze(['low', 'medium', 'high', 'xhigh', 'max']), ratios: freeze(HF_AR.ms), text: true, hf: freeze({ img: 'image_urls', list: true, q: 'quality' }) }),
    m({ id: 'marketing-studio/image/flare', name: 'Marketing Studio Image 2.5 Flare', note: 'إعلانات ومنتجات — بالمراجع', refs: 16, res: freeze(['1k', '2k', '4k']), quality: freeze(['low', 'medium', 'high', 'xhigh', 'max']), ratios: freeze(HF_AR.ms), text: true, hf: freeze({ img: 'image_urls', list: true, q: 'quality' }) }),
    m({ id: 'marketing-studio/image', name: 'Marketing Studio Image 2.0', refs: 16, res: freeze(['1k', '2k', '4k']), quality: freeze(['low', 'medium', 'high']), ratios: freeze(HF_AR.ms), text: true, hf: freeze({ img: 'image_urls', list: true, q: 'quality' }) }),
    m({ id: 'higgsfield/ads-studio/v1.0', name: 'Ads Studio', note: 'إعلان جاهز من صور المنتج (2k ثابت)', refs: 10, ratios: freeze(['1:1', '4:5', '5:4', '16:9', '9:16', '4:3', '3:4', '21:9', '3:2', '2:3', '2:1', '1:2', '3:1', '1:3']), text: true, hf: freeze({ img: 'image_urls', list: true }) }),
    m({ id: 'xai/grok-imagine-image-2.0', name: 'Grok Image 2.0', refs: 10, res: freeze(['1k', '2k']), quality: freeze(['low', 'medium']), ratios: freeze(['1:1', '1:2', '2:1', '3:2', '2:3', '4:3', '3:4', '16:9', '9:16']), hf: freeze({ img: 'image_urls', list: true, q: 'quality' }) }),
    m({ id: 'alibaba/qwen-image-3/edit', name: 'Qwen Image 3 — تعديل', note: 'محتاج صورة مرجع (لحد 3)', refs: 3, res: freeze(['1k', '2k']), ratios: freeze(HF_AR.qw), hf: freeze({ img: 'image_urls', list: true, need: 1 }) }),
    m({ id: 'alibaba/qwen-image-3/text-to-image', name: 'Qwen Image 3', res: freeze(['1k', '2k']), ratios: freeze(HF_AR.qw), hf: freeze({}) }),
    m({ id: 'ideogram/v4.0', name: 'Ideogram 4.0', note: 'كلام وتايبوجرافي', refs: 1, ratios: freeze(['1:1', '1:2', '2:1', '2:3', '3:2', '4:5', '5:4', '9:16', '16:9', '5:8', '8:5', '3:4', '4:3', '9:22', '22:9', '9:23', '23:9', '3:8', '8:3', '5:12', '12:5', '1:3', '3:1']), text: true, wide: 3, hf: freeze({ img: 'image_url', list: false }) }),
    m({ id: 'higgsfield-ai/soul/standard', name: 'Soul', note: 'صور واقعية بستايل', refs: 1, res: freeze(['720p', '1080p']), ratios: freeze(HF_AR.soul), hf: freeze({ img: 'image_reference_url', list: false }) }),
    m({ id: 'higgsfield-ai/soul/v2/standard', name: 'Soul 2.0', res: freeze(['720p', '1080p']), ratios: freeze(HF_AR.soul), hf: freeze({}) }),
    m({ id: 'higgsfield-ai/soul/cinema', name: 'Soul Cinema', note: 'سينمائي', res: freeze(['720p', '1080p']), ratios: freeze(HF_AR.soul), hf: freeze({}) }),
    m({ id: 'recraft/v4.1/pro/text-to-image', name: 'Recraft V4.1 Pro', res: freeze(['2k']), ratios: freeze(HF_AR.rc), hf: freeze({}) }),
    m({ id: 'recraft/v4.1/text-to-image', name: 'Recraft V4.1', res: freeze(['1k']), ratios: freeze(HF_AR.rc), hf: freeze({}) }),
    m({ id: 'recraft/v4.1/utility/pro/text-to-image', name: 'Recraft V4.1 Utility Pro', res: freeze(['2k']), ratios: freeze(HF_AR.rc), hf: freeze({}) }),
    m({ id: 'recraft/v4.1/utility/text-to-image', name: 'Recraft V4.1 Utility', res: freeze(['1k']), ratios: freeze(HF_AR.rc), hf: freeze({}) }),
    m({ id: 'z-image/turbo', name: 'Z-Image Turbo', note: 'سريع', res: freeze(['1k', '2k']), ratios: freeze(HF_AR.qw), hf: freeze({}) }),
  ]);
  const TOOLS = freeze([
    freeze({ id: 'magnific', name: 'Magnific (بكريدت الحساب)', short: 'Magnific', unit: 'credits', link: 'magnific', live: true, models: MG_SEED }),
    freeze({ id: 'space', name: 'Magnific (الـ Space — من غير كريدت)', short: 'الـ Space', unit: 'free', link: 'magnific', models: freeze([m({ id: 'space', name: 'على الـ Space', refs: 12, ratios: MG_RATIOS, text: true })]) }),
    freeze({ id: 'higgsfield', name: 'Higgsfield', short: 'Higgsfield', unit: 'usd', link: 'higgsfield', live: true, models: HF }),
    // decision 3: the API key's four (supabase/functions/_shared/ai-images.js IMG_MODELS — the same ids and credits; a test holds them)
    freeze({ id: 'magnific_api', name: 'Magnific API (بمفتاح الـ API)', short: 'Magnific API', unit: 'credits', link: 'magnific_api', est: true, models: freeze([
      m({ id: 'seedream-5-pro', name: 'Seedream 5 Pro', note: 'منتجات وتعديل بالمرجعية (2K)', refs: 10, res: freeze(['2k']), ratios: freeze(['1:1', '16:9', '9:16', '2:3']), credits: 75 }),
      m({ id: 'seedream-5-lite', name: 'Seedream 5 Lite', note: 'أرخص وأسرع', refs: 10, res: freeze(['2k']), ratios: freeze(['1:1', '16:9', '9:16', '2:3']), credits: 50 }),
      m({ id: 'gemini-2-5-flash', name: 'Google Gemini 2.5 Flash (Nano Banana)', note: 'سريع ورخيص — للتجارب والتعديلات البسيطة', refs: 6, credits: 20 }),
      m({ id: 'gpt-image-2', name: 'GPT Image 2', note: 'بوستات فيها كلام وتصميمات', refs: 16, text: true, credits: 60 }),
    ]) }),
    // images-01 (27 Dec): Cloudflare's free image engine — 10,000 neurons a day, its card in «الربط بالمنصات» holds the key.
    // klein takes up to four reference images, as they are (the live Edge runtime has no canvas to shrink them, and it takes them); schnell is text only.
    freeze({ id: 'cloudflare', name: 'Cloudflare (FLUX — مجاني)', short: 'Cloudflare', unit: 'free', link: 'cloudflare', models: freeze([
      m({ id: 'flux-2-klein-4b', name: 'FLUX.2 Klein', note: 'توليد وتعديل بالمراجع — مجاني في حدود حسابك اليومية', refs: 4, ratios: MG_RATIOS, text: true, usd: 0 }),
      m({ id: 'flux-1-schnell', name: 'FLUX.1 Schnell', note: 'نص بس — سريع، من غير صور مرجعية', refs: 0, text: true, usd: 0 }),
    ]) }),
    freeze({ id: 'openai', name: 'OpenAI (GPT Image)', short: 'OpenAI', unit: 'usd', link: 'openai', models: freeze([m({ id: 'gpt-image-2', name: 'GPT Image 2', note: 'بوستات فيها كلام وتصميمات', refs: 8, ratios: freeze(['1:1', '2:3', '3:2']), text: true, usd: 0.17 })]) }),
    freeze({ id: 'gemini', name: 'Google Gemini (Nano Banana)', short: 'Gemini', unit: 'usd', link: 'gemini', models: freeze([m({ id: 'gemini-3-pro-image', name: 'Nano Banana Pro (Gemini 3 Pro Image)', note: 'مراجع وكلام', refs: 6, ratios: MG_RATIOS, text: true, usd: 0.13 }), m({ id: 'gemini-nano-banana-3', name: 'Nano Banana 3 (Gemini)', note: 'الأحدث — تعديل دقيق على صورة، وأرخص', refs: 6, ratios: MG_RATIOS, usd: 0.034 }),
      m({ id: 'gemini-2.5-flash-image', name: 'Nano Banana (Gemini 2.5 Flash Image)', note: 'القديم — جوجل ممكن توقّفه من مارس 2027', refs: 6, ratios: MG_RATIOS, usd: 0.04 })]) }),
  ]);
  const SHOWN = freeze(TOOLS.map((t) => t.id));
  const LIVE = {}; // tool id → models (Magnific's live list, Higgsfield's catalog of today)
  const tool = (id) => TOOLS.find((t) => t.id === id) || null;
  const modelsOf = (id) => { const t = tool(id); if (!t) return []; return (LIVE[id] && LIVE[id].length ? LIVE[id] : t.models); };
  const model = (toolId, modelId) => { const L = modelsOf(toolId); return L.find((x) => x.id === modelId) || L[0] || null; };
  const live = (toolId) => !!(LIVE[toolId] && LIVE[toolId].length);
  /** Whether a model makes the type (a post with references / a design with words; linked slides need references; a panorama a wide
   *  ratio — two slides at least). An unknown type = every model. */
  function supports(toolId, modelId, type) {
    const x = modelsOf(toolId).find((y) => y.id === modelId); if (!x) return false;
    if (type === 'ref' || type === 'chain') return x.refs > 0;
    if (type === 'text') return !!x.text;
    if (type === 'pano') return toolId === 'space' || !!x.wide || (x.ratios || []).some((r) => ratioNum(r) >= 2);
    if (x.hf && x.hf.need) return type === 'ref' || type === 'chain';
    return true;
  }
  /** Why a model cannot make the type, in the page's words (Safwat 27 Dec: «كلها والمش مناسب مقفول» — every model in the menu, the
   *  unfit locked with its reason), else null. */
  function whyNot(toolId, modelId, type) {
    if (supports(toolId, modelId, type)) return null;
    const x = modelsOf(toolId).find((y) => y.id === modelId); if (!x) return 'مش متاح دلوقتي';
    if (type === 'text') return 'مش قوي في الكلام جوه الصورة';
    if (type === 'pano') return 'مابيعملش صورة عريضة للبانوراما';
    if (type === 'ref' || type === 'chain') return 'مابياخدش صور مرجعية (صورة المنتج)';
    if (x.hf && x.hf.need) return 'محتاج صورة مرجع';
    return 'مابيعملش النوع ده';
  }
  const modelsFor = (toolId, type) => modelsOf(toolId).filter((x) => supports(toolId, x.id, type));
  const toolTypes = (toolId, kind) => typeIds(kind).filter((t) => modelsFor(toolId, t).length);
  function modelFor(toolId, type, modelId) { const L = modelsFor(toolId, type); return L.find((x) => x.id === modelId) || L[0] || null; }
  // a post with no type picked = «تصميم بكلام» (Safwat 27 Dec: its words are optional — empty = no words), never «صورة فقط» by itself
  const TYPE_DEF = freeze({ post: 'text' });
  const typeOf = (kind, want) => (typeIds(kind).includes(want) ? want : TYPE_DEF[kind] || typeIds(kind)[0]);
  /** The model's resolution nearest to want (2k by default — his answer), else null (the model has no resolution of its own). */
  function resOf(toolId, modelId, want) {
    const x = model(toolId, modelId); const L = x ? x.res || [] : []; if (!L.length) return null;
    const w = resRank(want || '2k'); return L.slice().sort((a, b) => Math.abs(resRank(a) - w) - Math.abs(resRank(b) - w) || resRank(b) - resRank(a))[0];
  }
  const ratioNum = (r) => { const p = String(r).split(':').map(Number); return p.length === 2 && p[0] > 0 && p[1] > 0 ? p[0] / p[1] : NaN; };
  const sizeNum = (size) => { const p = String(size || '').match(/^(\d{2,5})x(\d{2,5})/); return p ? Number(p[1]) / Number(p[2]) : 4 / 5; };
  /** The model's aspect ratio nearest to the piece's size (its ratios, without «auto»). */
  function ratioOf(toolId, modelId, size) {
    const x = model(toolId, modelId); const want = typeof size === 'number' ? size : sizeNum(size);
    const L = (x ? x.ratios || [] : []).filter((r) => Number.isFinite(ratioNum(r)));
    if (!L.length) return null;
    return L.slice().sort((a, b) => Math.abs(Math.log(ratioNum(a) / want)) - Math.abs(Math.log(ratioNum(b) / want)))[0];
  }
  /** A panorama of `slides` slides of the piece's size: the ratio the model makes nearest to the whole width (one slide's ratio × the
   *  slides) — null when the model has no ratio of 2:1 or wider. */
  function panoRatio(toolId, modelId, size, slides) {
    const x = model(toolId, modelId); if (!x) return null;
    const want = sizeNum(size) * Math.max(2, Number(slides) || 2);
    const L = (x.ratios || []).filter((r) => ratioNum(r) >= 2);
    if (!L.length) return null;
    return L.slice().sort((a, b) => Math.abs(Math.log(ratioNum(a) / want)) - Math.abs(Math.log(ratioNum(b) / want)))[0];
  }
  // ---- Magnific's live list (images_models_list): one model → ours (null = left out: private / unavailable / not text-to-image / no slug)
  const SLUG = /^[a-z0-9][a-z0-9._-]{0,79}$/;
  const USE_AR = { text_layout: 'كلام', typography: 'كلام', infographic: 'إنفوجرافيك', product_visual: 'منتجات', reference_guided: 'بالمراجع', photorealistic: 'واقعي', image_edit: 'تعديل', stylized: 'ستايل', vector: 'فيكتور', character_consistency: 'نفس الشخص' };
  function imageModelOf(r) {
    if (!isObj(r) || !SLUG.test(String(r.slug || '')) || r.slug === 'auto') return null;
    if (r.private === true || r.available === false) return null;
    if (r.tool != null && r.tool !== 'text-to-image') return null;
    const types = Array.isArray(r.referenceTypes) ? r.referenceTypes : [];
    const ratios = (Array.isArray(r.aspectRatios) ? r.aspectRatios : []).filter((x) => typeof x === 'string' && /^\d{1,2}(\.\d{1,2})?:\d{1,2}$/.test(x)).slice(0, 24);
    const res = (Array.isArray(r.resolutions) ? r.resolutions : []).filter((x) => typeof x === 'string' && /^[0-9.]{1,4}[kp]$/.test(x)).slice(0, 8);
    const quality = (Array.isArray(r.qualities) ? r.qualities : []).filter((x) => typeof x === 'string' && /^[a-z_-]{2,12}$/.test(x)).slice(0, 8);
    const rec = isObj(r.agentRecommendation) ? r.agentRecommendation : null;
    const use = rec && Array.isArray(rec.useFor) ? rec.useFor : [];
    const words = [...new Set(use.map((u) => USE_AR[u]).filter(Boolean))].slice(0, 3);
    const text = use.some((u) => u === 'text_layout' || u === 'typography') || /^(ideogram|gpt)$/.test(String(r.family || ''));
    const wide = isObj(r.customSize) && Number(r.customSize.maxAspectRatio) >= 2 ? Number(r.customSize.maxAspectRatio) : 0;
    return freeze({ id: r.slug, name: String(r.name || r.slug).slice(0, 60), note: words.join(' · '), refs: r.supportsReferences === true && types.includes('image') ? 12 : 0,
      res: freeze(res), quality: freeze(quality), ratios: freeze(ratios), text, usd: null, wide: wide || undefined,
      rank: rec ? (rec.tier === 'sota' ? 0 : 10) + (Number(rec.rank) || 0) : 50, old: typeof r.replacedBy === 'string' });
  }
  // ---- Higgsfield's catalog of today (decision 6): one model the server built from its page's schema — null when it does not hold
  const HF_ID = /^[a-z0-9][a-z0-9._-]{0,60}(\/[a-z0-9][a-z0-9._-]{0,60}){1,5}$/;
  const strList = (v, re, max) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && re.test(x)).slice(0, max) : []);
  function hfImageOf(x) {
    if (!isObj(x) || typeof x.id !== 'string' || !HF_ID.test(x.id) || typeof x.name !== 'string' || !x.name.trim()) return null;
    const h = isObj(x.hf) ? x.hf : {}; const img = ['image_urls', 'image_url', 'image_reference_url'].includes(h.img) ? h.img : null;
    const refs = img && Number.isInteger(x.refs) && x.refs >= 1 && x.refs <= 16 ? x.refs : 0;
    const need = img && Number.isInteger(h.need) && h.need >= 1 && h.need <= refs ? h.need : 0;
    const hf = { img, list: img === 'image_urls' }; if (h.q === 'quality') hf.q = 'quality'; if (need) hf.need = need;
    return m({ id: x.id, name: x.name.trim().slice(0, 60), note: typeof x.note === 'string' ? x.note.slice(0, 80) : '', refs, res: freeze(strList(x.res, /^[0-9.]{1,4}[kKp]$/, 8)),
      quality: freeze(strList(x.quality, /^[a-z_-]{2,12}$/, 8)), ratios: freeze(strList(x.ratios, /^\d{1,2}(\.\d{1,2})?:\d{1,2}$/, 24)), text: x.text === true, hf: freeze(hf) });
  }
  /** Magnific's list (normalized here) as the tool's models — the recommended first, the replaced ones last; a list with none kept =
   *  the catalog's own stays. Higgsfield's catalog of today ({ ids, add }): our rows whose endpoint it still has, then the new ones.
   *  Returns the count kept. */
  function setLive(source, raw) {
    if (source === 'higgsfield') {
      const ids = new Set(isObj(raw) && Array.isArray(raw.ids) ? raw.ids.filter((x) => typeof x === 'string') : []);
      if (!ids.size) { delete LIVE.higgsfield; return 0; }
      const out = HF.filter((x) => ids.has(x.id)); const seen = new Set(out.map((x) => x.id));
      (isObj(raw) && Array.isArray(raw.add) ? raw.add : []).map(hfImageOf).forEach((x) => { if (x && ids.has(x.id) && !seen.has(x.id)) { seen.add(x.id); out.push(x); } });
      if (!out.length) { delete LIVE.higgsfield; return 0; }
      LIVE.higgsfield = freeze(out); return out.length;
    }
    if (source !== 'magnific') return 0;
    const L = (Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(raw.models) ? raw.models : []).map((x) => (x && x.ratios ? x : imageModelOf(x))).filter(Boolean);
    const seen = new Set(); const out = [];
    L.sort((a, b) => (a.old ? 1 : 0) - (b.old ? 1 : 0) || (a.rank ?? 50) - (b.rank ?? 50)).forEach((x) => { if (!seen.has(x.id)) { seen.add(x.id); out.push(x); } });
    if (!out.length) return 0;
    LIVE.magnific = out; return out.length;
  }
  /** The admin's default for new campaigns (settings «ai».image_campaign — { post: {…}, carousel: {…} }) read against the catalog:
   *  { type, tool, model, res } or null. */
  function defaultOf(raw, kind) {
    const d = isObj(raw) && isObj(raw[kind]) ? raw[kind] : null; if (!d) return null;
    const t = tool(d.tool); if (!t) return null;
    const type = typeOf(kind, d.type); const mo = modelFor(t.id, type, d.model); if (!mo) return null;
    return { type, tool: t.id, model: mo.id, res: resOf(t.id, mo.id, d.res) || null };
  }
  /** The tool and model a piece (or its media type) is made with: its own, else the media type's, else null (an old campaign — its
   *  settings provider, as before ي2). */
  function pickOf(piece, media) {
    const p = isObj(piece) ? piece : {}; const md = isObj(media) ? media : {};
    const tid = tool(p.tool) ? p.tool : tool(md.tool) ? md.tool : null; if (!tid) return null;
    const mid = tool(p.tool) ? p.model : md.model;
    // Safwat 12 Dec (the flows' test): the model picked stays the pick even when its tool's list does not hold it — a live list
    // (Magnific's account) not landed yet, or a model gone from it; the list's first is never said or sent in its place (a campaign
    // opened on «المراجعة» named and edited another model that way — the server refuses a gone one: 409 model_gone)
    const keep = typeof mid === 'string' && mid !== '' && !modelsOf(tid).some((x) => x.id === mid);
    return { tool: tid, model: keep ? mid : (model(tid, mid) || {}).id || null, res: p.res || md.res || '2k', type: md.type || null };
  }
  /** Safwat 7 Dec («انا مختار هيكسفيلد ليه بتولد من ماجنفيك»): a video's frames (its scenes' start / end images, its storyboard's
   *  shots) are made with the image side of the video's own tool — Higgsfield's video = Higgsfield's images, Magnific's (on its
   *  credits) = the linked Magnific account's — on a model that takes references (the product's photos); the campaign's post model
   *  when it is of the same tool. Another tool (the Space, the old ones) = null: the old path, as before. */
  const FRAME_TOOL = freeze({ higgsfield: 'higgsfield', magnific: 'magnific' });
  /** Safwat 27 Dec («الموديل ده انا مخترتوش» · «يسألني الأول»): the frames' model is the one he picked — the video's own pick for its
   *  frames (w.media.video.frame { tool, model }), else the campaign's post model when it is of the same tool; nothing picked =
   *  { tool, model: null, need: true } and the page asks before «ولّد» (the server refuses: 409 frame_model) — never the list's first. */
  function framePickOf(videoTool, media, frame) {
    const tid = FRAME_TOOL[videoTool]; if (!tid || !tool(tid)) return null;
    const pickedOf = (o) => (isObj(o) && o.tool === tid && typeof o.model === 'string' && o.model !== '' ? o : null);
    const md = pickedOf(frame) || pickedOf(media);
    if (!md) return { tool: tid, model: null, res: null, type: 'ref', need: true };
    const mo = modelFor(tid, 'ref', md.model);
    const id = mo && mo.id === md.model ? mo.id : md.model; // a model not in the list now stays the pick (the server says model_gone)
    return { tool: tid, model: id, res: mo && mo.id === id ? resOf(tid, id, md.res) || null : null, type: 'ref' };
  }
  return freeze({ TYPES, TOOLS, SHOWN, typeIds, typeOf, tool, model, modelsOf, modelsFor, modelFor, toolTypes, supports, whyNot, resOf, ratioOf, panoRatio, ratioNum, sizeNum, live, setLive, imageModelOf, defaultOf, pickOf, framePickOf, USE_AR: freeze(USE_AR) });
});
