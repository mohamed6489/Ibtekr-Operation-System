// Higgsfield's own catalog read by the system each day (docs/superpowers/plans/2026-12-23-ai-models-live.md decisions 1 and 6 — Safwat
// 23 Dec: «الموديلز مش ابديت لوحدها يعني لو موديل جديد نزل مبيظهرش عندي و الموديل اللي بيبان هنا مش كلهم»). Pure (no network): ai-images
// fetches https://docs.higgsfield.ai/llms-full.txt (Higgsfield's documentation as one text — every model's page: its endpoint id, its
// title «<model> — <workflow> API», its complete JSON schema and what it answers: images or a video) and turns it here into what the
// shared catalogs take (IBImageTools / IBVideoTools .setLive('higgsfield', …)):
//   parseDocs(text) → [{ id, model, flow, kind: 'image' | 'video' | null, schema | null }]   (every endpoint id on the pages — one with no
//                      schema or an answer we cannot read is still there, so a model we wrote by hand is not taken for gone)
//   liveOf(entries, known) → { image: { ids, add }, video: { ids, add } }
// `ids` = every endpoint the catalog has today (a model gone from it leaves our menus too) and `add` = what the catalogs do not know yet,
// built from its schema: an image model (IBImageTools' shape with its `hf`) or a video row (IBVideoTools' HF_ROWS shape). The rows we
// wrote by hand stay as they are (each read from its page and tried) — `known` = their ids (images) / endpoints (video).
// A model asking for something the system cannot give (a draft id, an element list it requires …) is left out, never sent half-filled.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const DOCS_URL = 'https://docs.higgsfield.ai/llms-full.txt';
export const DOCS_MAX = 6_000_000; // characters — the documentation was 0.72 MB on 23 Dec
const ID = /^[a-z0-9][a-z0-9._-]{0,60}(\/[a-z0-9][a-z0-9._-]{0,60}){1,5}$/;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** The model and its workflow from a page title («Muse Video 2.0 — Text to video API»). */
function splitTitle(t) {
  const s = str(t, 160).replace(/\s+API$/, '');
  const i = s.indexOf(' — ');
  return i > 0 ? [s.slice(0, i).trim(), s.slice(i + 3).trim()] : [s, ''];
}
/** The complete JSON schema of a page (the lines quoted with «>» after «Complete JSON schema»). */
function schemaOf(body) {
  const m = body.match(/Complete JSON schema[^\n]*\n((?:>.*\n?)+)/); if (!m) return null;
  const js = m[1].split('\n').map((l) => l.replace(/^>\s?/, '')).filter((l) => !/^\s*```/.test(l)).join('\n'); // the fence line has a brace of its own (its theme)
  const a = js.indexOf('{'); const b = js.lastIndexOf('}'); if (a < 0 || b <= a) return null;
  try { const s = JSON.parse(js.slice(a, b + 1)); return isObj(s) && isObj(s.properties) ? s : null; } catch { return null; }
}
/** What a page answers: «images» = an image model, «video» = a video one (its «output fields» example). */
function kindOf(body) {
  const m = body.match(/output fields:\s*```json[^\n]*\n([\s\S]*?)```/); if (!m) return null;
  return /"images"\s*:/.test(m[1]) ? 'image' : /"video"\s*:/.test(m[1]) ? 'video' : null;
}
export function parseDocs(text) {
  if (typeof text !== 'string' || !text.length || text.length > DOCS_MAX) return [];
  const parts = text.split(/\*\*Endpoint ID:\*\* `([^`\n]{3,140})`/);
  const out = []; const seen = new Set();
  for (let i = 1; i < parts.length; i += 2) {
    const id = parts[i].trim(); if (!ID.test(id) || id.includes('..') || seen.has(id)) continue;
    const titles = [...parts[i - 1].matchAll(/^# (.+)$/gm)]; const [model, flow] = splitTitle(titles.length ? titles[titles.length - 1][1] : '');
    const body = parts[i + 1].split(/\n# [^\n]+\nSource: /)[0];
    const schema = schemaOf(body); const kind = schema ? kindOf(body) : null;
    seen.add(id); out.push({ id, model: (model || id).slice(0, 60), flow: flow.slice(0, 60), kind, schema });
  }
  return out;
}

// ---- what a field of the schema holds
const P = (e, k) => (isObj(e.schema.properties[k]) ? e.schema.properties[k] : null);
const req = (e) => (Array.isArray(e.schema.required) ? e.schema.required.filter((x) => typeof x === 'string') : []);
const enumOf = (p, re, max) => (p && Array.isArray(p.enum) ? p.enum.filter((x) => typeof x === 'string' && re.test(x)).slice(0, max) : []);
const intOr = (v, d) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : d);
const RES = /^[0-9.]{1,4}[kKp]$/; const AR = /^(auto|adaptive|\d{1,2}(\.\d{1,2})?:\d{1,2})$/; const Q = /^[a-z_-]{2,12}$/;

// ---- images: an image workflow the catalog does not know → IBImageTools' model (refs = how many reference images it takes, hf = the
// field the server puts them in: hf.img a list (image_urls) or one link, need = refused without them)
const IMG_FILL = new Set(['prompt', 'image_urls', 'image_url', 'image_reference_url']);
const TEXT_GOOD = /ideogram|marketing-studio|gpt|typograph/;
function imageModel(e) {
  const R = req(e); if (R.some((k) => !IMG_FILL.has(k)) || !P(e, 'prompt')) return null;
  const img = P(e, 'image_urls') ? 'image_urls' : P(e, 'image_url') ? 'image_url' : P(e, 'image_reference_url') ? 'image_reference_url' : null;
  const list = img === 'image_urls'; const ip = img ? P(e, img) : null;
  const refs = !img ? 0 : list ? Math.max(1, Math.min(16, intOr(ip.maxItems, 4))) : 1;
  const need = img && R.includes(img) ? (list ? Math.max(1, intOr(ip.minItems, 1)) : 1) : 0;
  const quality = enumOf(P(e, 'quality'), Q, 8);
  const edit = /edit/i.test(e.flow) || /\/edit$/.test(e.id);
  const hf = { img, list }; if (quality.length) hf.q = 'quality'; if (need) hf.need = need;
  return { id: e.id, name: (e.model + (edit ? ' — تعديل' : '')).slice(0, 60), note: need ? 'محتاج صورة مرجع (لحد ' + refs + ')' : refs ? 'بالمراجع' : '', refs,
    res: enumOf(P(e, 'resolution'), RES, 8), quality, ratios: enumOf(P(e, 'aspect_ratio'), AR, 24).filter((r) => r !== 'auto' && r !== 'adaptive'), text: TEXT_GOOD.test(e.id), usd: null, hf };
}

// ---- video: a video workflow the catalog does not know → a row of IBVideoTools' HF_ROWS:
// [endpoint id, company, name, way, clip, sound, note, hf] (video-tools.js — the hand-written rows' own shape)
const COMPANY = { bytedance: 'bytedance', 'kling-video': 'kling', minimax: 'minimax', alibaba: 'alibaba', wan: 'alibaba', xai: 'xai', lightricks: 'lightricks', pixverse: 'pixverse', higgsfield: 'higgsfield', meta: 'meta' };
const VID_FILL = new Set(['prompt', 'duration', 'image_url', 'image_urls', 'first_frame_url', 'end_image_url', 'last_image_url', 'last_frame_url', 'video_url', 'video_urls', 'preset_id']);
const END_FIELDS = ['end_image_url', 'last_image_url', 'last_frame_url'];
/** The workflow of an endpoint (the page's own words, else what it takes). null = one the campaign has no way for (a draft to finish …). */
function wayOf(e) {
  // the endpoint's path (after the company) and the page's workflow each on its own — together «reference-to-video Reference» reads as
  // «video reference»
  const p = e.id.split('/').slice(1).join('/').toLowerCase(); const f = e.flow.toLowerCase();
  const has = (re) => re.test(p) || re.test(f);
  if (has(/finalize|draft/)) return null;
  if (has(/first[- ]last/)) return 'flf';
  if (has(/motion/)) return 'motion';
  if (has(/object[- ]swap/)) return 'swap';
  if (has(/restyle/)) return 'restyle';
  if (has(/video[- ]reference/)) return 'vref';
  if (has(/extend/)) return 'extend';
  if (has(/edit/)) return 'edit';
  if (has(/reference/)) return 'ref';
  if (has(/image[- ]to[- ]video/)) return 'i2v';
  if (has(/text[- ]to[- ]video/)) return 't2v';
  const R = req(e);
  if (R.includes('video_url') || R.includes('video_urls')) return 'edit';
  if (R.includes('image_url') || R.includes('first_frame_url')) return 'i2v';
  if (P(e, 'image_urls')) return 'ref';
  return 't2v';
}
/** A clip's lengths from the schema's duration: its values (fixed), else its range; a video's own length when it has none. */
function clipOf(e, video) {
  const d = P(e, 'duration');
  const fixed = d && Array.isArray(d.enum) ? d.enum.map((x) => intOr(x, NaN)).filter((n) => Number.isInteger(n) && n >= 1 && n <= 60) : [];
  if (fixed.length) return { fixed: [...new Set(fixed)].sort((a, b) => a - b) };
  const lo = d ? intOr(d.minimum, NaN) : NaN; const hi = d ? intOr(d.maximum, NaN) : NaN;
  if (Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi >= lo && hi <= 60) return { min: lo, max: hi };
  return video ? { min: 1, max: 30, source: true } : null; // a workflow on a video with no length of its own: the source's
}
const SND = (e) => (P(e, 'generate_audio') ? 'ga' : P(e, 'sound') ? 'on' : P(e, 'keep_original_sound') ? 'keep' : null);
const WAY_AR = { i2v: 'من صورة المشهد', t2v: 'من وصف المشهد', ref: 'الصور المرجعية', flf: 'صورة البداية والنهاية', edit: 'بيعدّل فيديو أصلي', extend: 'بيكمّل فيديو أصلي', vref: 'مقطع جديد على فيديو مرجعي', motion: 'نقل حركة الفيديو', swap: 'تبديل عنصر في الفيديو', restyle: 'ستايل جديد للفيديو' };
function noteOf(way, clip, snd, rmax) {
  const len = clip.source ? 'المدة من الفيديو' : clip.fixed ? clip.fixed.join(' أو ') + ' ث' : clip.min + ' لـ ' + clip.max + ' ث';
  return (WAY_AR[way] || '') + (way === 'ref' && rmax ? ' (لحد ' + rmax + ')' : '') + ' — ' + len + (snd ? ' بصوت' : '، صامت');
}
function videoRows(e, families) {
  const R = req(e); if (R.some((k) => !VID_FILL.has(k))) return [];
  const way = wayOf(e); if (!way) return [];
  const seg = e.id.split('/'); const co = COMPANY[seg[0]] || seg[0].slice(0, 20);
  const vid = P(e, 'video_url') ? 'video_url' : P(e, 'video_urls') ? 'video_urls' : null;
  const videoWay = ['edit', 'extend', 'vref', 'motion', 'swap', 'restyle'].includes(way);
  if (videoWay && !vid) return [];
  const clip = clipOf(e, videoWay); if (!clip) return [];
  const snd = SND(e);
  const img = P(e, 'first_frame_url') ? 'first_frame_url' : P(e, 'image_url') ? 'image_url' : null;
  const end = END_FIELDS.find((k) => P(e, k)) || null;
  const ip = P(e, 'image_urls'); const imgsReq = R.includes('image_urls');
  const rmax = ip ? Math.max(1, Math.min(50, intOr(ip.maxItems, 4))) : 0; const rmin = ip && imgsReq ? Math.max(1, intOr(ip.minItems, 1)) : 0;
  const hf = {};
  const res = enumOf(P(e, 'resolution'), RES, 8); if (res.length) hf.res = res;
  const ar = enumOf(P(e, 'aspect_ratio'), AR, 12); if (ar.length) hf.ar = ar;
  const pm = P(e, 'prompt'); if (pm && Number.isInteger(pm.maxLength) && pm.maxLength >= 100) hf.pmax = Math.min(40000, pm.maxLength);
  if (P(e, 'preset_id')) hf.preset = true;
  const fam = seg.slice(0, -1).join('/');
  const rows = [];
  if (way === 'ref' || way === 'vref') {
    if (way === 'ref' && ip) {
      const h = { ...hf, imgs: 'image_urls', rmax }; if (rmin) h.rmin = rmin;
      // its own «برومت بس» when the images are not required and the family has no text-to-video of its own (Kling O3's way)
      if (!imgsReq && !families.has(fam + '|t2v')) h.ways = ['refimg', 'text'];
      if (img && R.includes(img)) { h.img = img; h.need = true; }
      rows.push([e.id, co, e.model, 'ref', clip, snd, noteOf('ref', clip, snd, rmax), h]);
    }
    if (P(e, 'video_urls')) {
      const h = { ...hf, vid: 'video_urls' }; if (ip) { h.imgs = 'image_urls'; h.rmax = rmax; }
      rows.push([way === 'ref' ? e.id + '#video' : e.id, co, e.model, 'vref', clip, snd, noteOf('vref', clip, snd, 0), h]);
    }
    return rows;
  }
  if (videoWay) {
    const h = { ...hf, vid };
    if (img && (way === 'motion' || way === 'swap')) { h.img = img; h.need = R.includes(img); }
    else if ((way === 'motion' || way === 'swap') && ip) { h.img = 'image_urls'; h.need = imgsReq; }
    else if (ip) { h.imgs = 'image_urls'; h.rmax = rmax; if (rmin) h.rmin = rmin; }
    if (way === 'restyle' && !h.preset) return [];
    return [[e.id, co, e.model, way, clip, snd, noteOf(way, clip, snd, 0), h]];
  }
  if (way === 'i2v' || way === 'flf') {
    if (!img) return [];
    const h = { ...hf, img, need: R.includes(img) || way === 'i2v' }; if (end) h.end = end;
    return [[e.id, co, e.model, way, clip, snd, noteOf(way, clip, snd, 0), h]];
  }
  return [[e.id, co, e.model, 't2v', clip, snd, noteOf('t2v', clip, snd, 0), hf]];
}

// a reading with fewer endpoints than this is not taken (the pages changed shape — the kept list stays, and the developer is told)
export const MIN_IDS = 30;
/** The catalog of today against the rows we know: every endpoint id on the pages (a known row stays while its endpoint is there) and
 *  what to add for the ones we do not know (images / video by what they answer) — null when the reading does not hold. */
export function liveOf(entries, known) {
  const L = Array.isArray(entries) ? entries : [];
  if (L.length < MIN_IDS) return null;
  const kImg = new Set(isObj(known) && Array.isArray(known.image) ? known.image : []);
  const kVid = new Set(isObj(known) && Array.isArray(known.video) ? known.video : []);
  const vids = L.filter((e) => e.kind === 'video' && e.schema); const imgs = L.filter((e) => e.kind === 'image' && e.schema);
  const families = new Set(); vids.forEach((e) => { const w = wayOf(e); if (w) families.add(e.id.split('/').slice(0, -1).join('/') + '|' + w); });
  const ids = L.map((e) => e.id);
  return {
    image: { ids, add: imgs.filter((e) => !kImg.has(e.id)).map(imageModel).filter(Boolean) },
    video: { ids, add: vids.filter((e) => !kVid.has(e.id)).flatMap((e) => videoRows(e, families)) },
  };
}
