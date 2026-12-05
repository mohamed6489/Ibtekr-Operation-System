// Video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decision 56 — Safwat 5 Dec: «متحدثين باستمرار بكل الادوات»):
// Magnific's live video catalog (its MCP's video_models_list — the account's own list, read by the server through the bridge) as the
// shared catalog's models (IBVideoTools.setLive): each model's id (its slug, sent to video_generate as is), its name, an Arabic note,
// the clip lengths it takes, its sound, the ways it makes a scene from its own flags, how many reference images it takes, and the
// arguments video_generate needs (`mg` — ratios, qualities, prompt length, sound switches, multi-shot, reference types, video refs).
// Pure (no network): ai-images reads the list, normalizes it here and keeps it in sync_state «magnific_video_models».
//   normalize(data) → [model]   data = the parsed answer ({ models: [...] }) or a list
// A model is left out (until a phase makes its way): private / unavailable ones (Magnific: «never generate with it»), lip-sync (an
// audio track it needs), motion control and animate (a video as the start frame), video edit (Magnific changes a video with
// video_modify, not video_generate), and one with no prompt.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const SLUG = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v) => (Array.isArray(v) ? v : []);
const int = (v) => (Number.isInteger(v) ? v : typeof v === 'string' && /^\d{1,4}$/.test(v) ? Number(v) : null);

// what Magnific says a model is best at (agentRecommendation.useFor) → the page's words (an unknown tag is left out)
export const USE_AR = Object.freeze({
  best_overall_video: 'الأفضل عمومًا', best_value_video: 'أحسن سعر', quality_price: 'جودة كويسة', lower_cost: 'أرخص',
  realistic_videos: 'واقعي', fast_movements: 'حركة سريعة', scene_direction: 'إخراج المشهد', reference_guided: 'بالصور المرجعية',
  native_audio: 'بصوت طبيعي', video_audio: 'بصوت طبيعي', fast_generation: 'سريع', fast_iterations: 'سريع للتجربة', draft_video: 'مسودات',
  high_resolution_4k: 'لحد 4K', lipsync: 'مزامنة الشفايف', audio_reference: 'بمرجع صوت',
});
// the default of the Magnific tools (its own pick — tier sota, rank 1 — and the one before the live list)
export const DEFAULT_SLUG = 'bytedance-seedance-pro-2.5';
const REF_TYPES = ['image', 'product', 'character'];
const TIER = { sota: 0, recommended: 1 };

/** The clip lengths a model takes (seconds 1–30): a run of whole seconds = { min, max }, else the list { fixed }. */
export function clipOf(durations) {
  const L = [...new Set(list(durations).map(int).filter((n) => n != null && n >= 1 && n <= 30))].sort((a, b) => a - b);
  if (!L.length) return null;
  const run = L.length > 2 && L.every((x, k) => k === 0 || x === L[k - 1] + 1);
  return run ? { min: L[0], max: L[L.length - 1] } : { fixed: L };
}
const clipText = (c) => (c.fixed ? c.fixed.join(' أو ') + ' ث' : c.min === c.max ? c.min + ' ث' : c.min + ' لـ ' + c.max + ' ث');
// a reference type's count: its limit, else its count rule's max, else 4 when it counts with a video (Kling O1 / Omni), else 1
function refLimit(r) {
  const n = int(r.limit); if (n != null) return n;
  const c = isObj(r.constraints) && isObj(r.constraints.count) ? r.constraints.count : null;
  if (c && int(c.max) != null) return int(c.max);
  return c && isObj(c.with) ? 4 : 1;
}
/** Why a model is left out (decision 56) — null = it makes some way of ours. */
export function skipOf(m) {
  if (!isObj(m) || !SLUG.test(String(m.slug || ''))) return 'slug';
  if (m.private === true) return 'private';
  if (m.available === false) return 'unavailable';
  if (m.tool != null && m.tool !== 'video-generator') return 'tool';
  const req = list(m.requiredInputs);
  if (req.includes('audioConstraints')) return 'lipsync';
  const kf = isObj(m.keyframes) ? m.keyframes : {};
  if (isObj(kf.start) && kf.start.assetType === 'video') return 'motion';
  if (/edit|animate|act_two|motion/i.test(String(m.mode || ''))) return 'edit';
  if (!isObj(m.prompt)) return 'prompt';
  return null;
}
/** One model of the list → the catalog's model (null = left out). */
export function modelOf(m) {
  if (skipOf(m)) return null;
  const clip = clipOf(m.durations); if (!clip) return null;
  const kf = isObj(m.keyframes) ? m.keyframes : {}; const req = list(m.requiredInputs);
  const start = isObj(kf.start) && kf.start.assetType !== 'video' && m.supportsStartFrame !== false;
  const end = start && isObj(kf.end) && kf.end.assetType !== 'video' && m.supportsEndFrame !== false;
  const refs = list(m.references).filter(isObj).filter((r) => r.allowed !== false);
  const types = REF_TYPES.filter((t) => refs.some((r) => r.type === t));
  const lim = (t) => { const r = refs.find((x) => x.type === t); return r ? refLimit(r) : 0; };
  const rmax = Math.min(30, lim('image') || lim('product') || lim('character'));
  const vr = refs.find((r) => r.type === 'video'); const vrefs = vr ? Math.min(10, refLimit(vr)) : 0;
  const text = !req.includes('keyframes') && !(isObj(kf.start) && kf.start.required === true);
  const ways = [];
  if (rmax > 0) ways.push('refimg');
  if (text) ways.push('text');
  if (end) ways.push('firstlast');
  if (vrefs > 0) ways.push('ref');
  if (start) ways.push('image');
  if (!ways.length) return null;
  const snd = isObj(m.soundEffects) ? m.soundEffects : {};
  const audio = snd.allowed === true || m.supportsSoundEffects === true;
  const ar = isObj(m.agentRecommendation) ? m.agentRecommendation : null;
  const uses = [...new Set(list(ar && ar.useFor).map((u) => USE_AR[u]).filter(Boolean))].slice(0, 3);
  const note = (uses.length ? uses.join(' · ') + ' — ' : '') + clipText(clip) + (audio ? ' بصوت' : '، صامت');
  // an end frame refused at a quality (Kling 2.5 at 720p — keyframes.end.prohibitedIf)
  const endNot = end && isObj(kf.end.prohibitedIf) && kf.end.prohibitedIf.field === 'resolution' && typeof kf.end.prohibitedIf.equals === 'string' ? [kf.end.prohibitedIf.equals] : [];
  return {
    id: String(m.slug), name: str(m.name, 60) || String(m.slug), note, clip, audio, ways, rmax,
    // a draft is Magnific's quick preview mode, not a quality to pick («Draft» · «720p Draft» — video_finalize_draft finishes it)
    res: list(m.resolutions).filter((x) => typeof x === 'string' && x.length <= 12 && !/draft/i.test(x)).slice(0, 8),
    mg: {
      ratios: list(m.aspectRatios).filter((x) => typeof x === 'string' && /^(auto|\d{1,2}:\d{1,2})$/.test(x)),
      promptMax: Math.max(500, Math.min(40000, int(isObj(m.prompt) ? m.prompt.maxLength : null) || 2500)),
      noMusic: isObj(m.noMusic) && m.noMusic.allowed === true, soundRequired: req.includes('soundEffects') || snd.required === true,
      multishot: isObj(m.multishot) && m.multishot.allowed === true, refTypes: types, vrefs, end, endNot,
    },
    rank: ar ? (TIER[ar.tier] ?? 2) * 1000 + (int(ar.rank) ?? 999) : m.featured === true ? 2500 + (int(m.featuredOrder) ?? 0) : 9000,
  };
}
/** The list (Magnific's order kept within a rank): sota by rank, then recommended, then featured, then the rest — the default first. */
export function normalize(data) {
  const raw = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.models) ? data.models : [];
  const out = []; const seen = new Set();
  raw.forEach((m, k) => { const x = modelOf(m); if (!x || seen.has(x.id)) return; seen.add(x.id); x.order = k; out.push(x); });
  out.sort((a, b) => (a.id === DEFAULT_SLUG ? -1 : b.id === DEFAULT_SLUG ? 1 : a.rank - b.rank || a.order - b.order));
  return out.map(({ rank: _r, order: _o, ...x }) => x);
}
