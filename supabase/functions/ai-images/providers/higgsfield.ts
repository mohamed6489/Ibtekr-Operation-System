// Higgsfield with its API key (video tools phase F — Safwat 3 Dec: «عايز ابدل mcp ب api» · «حطلي موديلات الفيديوهات بس»;
// docs/superpowers/plans/2026-11-30-video-tools.md, phase F). Read 3 Dec on docs.higgsfield.ai (Authentication, Requests and
// lifecycle, Polling, Errors and retries, Rate limits, Billing and retention, Idempotent requests, File uploads, Cancel a queued request,
// and every video model's page — the facts in docs/superpowers/reference/higgsfield-video-models.json). A clip is a request: POST
// https://api.higgsfield.ai/<endpoint id> with the model's own input (built here from the catalog's `hf` — IBVideoTools) and an
// Idempotency-Key → its request_id the job keeps → GET /requests/<id>/status polled (queued · in_progress · completed with video.url ·
// failed · nsfw · canceled — the last three are never charged) → the video downloaded from Higgsfield's CDN with no key. The scene's
// frame and a source video reach Higgsfield through its own upload link (POST /files/generate-upload-url → PUT the bytes with the headers
// it gives and no key → its public_url, used only after the PUT went through). Its price before «ولّد» = POST /estimate/<endpoint id>
// with the same input → { usd } (no spend). A queued request is cancelled for real (POST /requests/<id>/cancel — refunded by
// Higgsfield). The key travels as «Authorization: Key <the key as pasted>» to api.higgsfield.ai only — never to the upload link; a
// refusal is kept by its HTTP status and our own word (auth · balance · model · input · blocked · queue) — the API's `detail` /
// `error` text, the upload link and the key are never kept or logged. The USD goes on Higgsfield's own monthly cap (index.ts).
import { ProviderError } from './magnific.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
const API = 'https://api.higgsfield.ai';
const TIMEOUT_MS = 60_000;
const MAX_BYTES = 120 * 1024 * 1024;
// a request id as the API gives it (a UUID) — nothing that could leave the path
const REQ_ID = /^[A-Za-z0-9-]{8,64}$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
// the key as «الربط بالمنصات» takes it (settings-link.js): pasted as-is from open.higgsfield.ai — printable, no space (its «Key »
// scheme word is ours to add, so one pasted with it is taken without it); console.higgsfield.ai's «<id>:<secret>» is the same field
const KEY = /^[!-~]{8,400}$/;
const keyText = (v: unknown) => String(v ?? '').trim().replace(/^Key\s+/i, '');

/** The key from the env (Vault app_higgsfield → HIGGSFIELD_API_KEY; a paused Higgsfield has none). */
export function higgsfieldLinked(env: Record<string, string | undefined>): boolean { return KEY.test(keyText(env.HIGGSFIELD_API_KEY)); }
const keyOf = (env: Record<string, string | undefined>) => { const k = keyText(env.HIGGSFIELD_API_KEY); if (!KEY.test(k)) throw new ProviderError('not_configured'); return k; };
const FALLBACK_PROMPT = 'cinematic product video, gentle natural motion';

// phase ح (decision 55): the scene's way decides what goes where — its start frame (image), its end frame (end), its reference images
// (refs), its video; every link https (Higgsfield's own after the upload, or ours for a price)
export type HiggsfieldReq = {
  prompt: string; image: string | null; video: string | null; seconds: number; audio: boolean;
  quality: string | null; shape: string | null; preset: string | null;
  way?: string; end?: string | null; refs?: string[];
};
const https = (u: unknown): u is string => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);
/** A clip's length as the model takes it: its fixed lengths (the nearest), else within its range. */
function secondsOf(clip: Json, d: number): number {
  const n = Math.max(1, Math.round(Number(d) || 0));
  if (Array.isArray(clip?.fixed)) return (clip.fixed as number[]).reduce((best, x) => (Math.abs(x - n) < Math.abs(best - n) ? x : best), clip.fixed[0]);
  return Math.max(Number(clip?.min) || 1, Math.min(Number(clip?.max) || 30, n));
}
/** The model's own input from its catalog entry (IBVideoTools — `hf`, read from its page) and the scene, for the scene's way (phase ح):
 *  only the fields its page lists — the start frame for «صورة بداية بس» / «صورة بداية + صورة نهاية» / «ياخد حركته» (and a workflow
 *  that cannot go without it), the end frame for «صورة بداية + صورة نهاية», the reference images (up to its page's limit) for «صور +
 *  برومت» and beside a video, the video for «فيديو مرجعي» — all by https links (Higgsfield's own, after the upload — or ours for a
 *  price). null = nothing is sent: no catalog entry, or something the way or the model needs and has not got (a style for Genjutsu
 *  Restyle too). */
export function higgsfieldInput(m: Json | null, r: HiggsfieldReq): Json | null {
  const S: Json | null = m && typeof m === 'object' && m.hf && typeof m.hf === 'object' ? m.hf : null;
  if (!S) return null;
  const way = typeof r.way === 'string' ? r.way : 'image';
  const out: Json = { prompt: String(r.prompt ?? '').trim().slice(0, Number(S.pmax) || 2500) || FALLBACK_PROMPT };
  if (S.img && way !== 'text' && way !== 'refimg') {
    if (https(r.image)) out[S.img] = S.img === 'image_urls' ? [r.image] : r.image;
    else if (S.need || way === 'image' || way === 'firstlast' || way === 'motion') return null;
  } else if (way === 'image' || way === 'firstlast' || (way === 'motion' && !S.img)) return null; // a way whose frame the model has no field for
  if (way === 'firstlast') { if (!S.end || !https(r.end)) return null; out[S.end] = r.end; }
  const refs = (Array.isArray(r.refs) ? r.refs : []).filter(https).slice(0, Math.max(0, Number(S.rmax) || 0));
  if (S.imgs && (way === 'refimg' || ((way === 'edit' || way === 'ref') && S.vid))) {
    if (refs.length) out[S.imgs] = refs;
    if (refs.length < Math.max(way === 'refimg' ? 1 : 0, Number(S.rmin) || 0)) return null; // «صور + برومت» = one at least
  } else if (way === 'refimg') return null;
  if (S.vid) {
    if (!https(r.video)) return null;
    out[S.vid] = S.vid === 'video_urls' ? [r.video] : r.video;
  } else if (way === 'edit' || way === 'motion' || way === 'ref') return null;
  if (!(m!.clip && m!.clip.source)) out.duration = secondsOf(m!.clip, r.seconds); // a source-video model takes its length from the video
  if (Array.isArray(S.res) && S.res.length) out.resolution = S.res.includes(r.quality) ? r.quality : S.res.includes('720p') ? '720p' : S.res[0];
  if (Array.isArray(S.ar) && typeof r.shape === 'string' && S.ar.includes(r.shape)) out.aspect_ratio = r.shape;
  if (S.snd === 'generate_audio') out.generate_audio = !!r.audio;
  else if (S.snd === 'sound') out.sound = r.audio ? 'on' : 'off'; // one shot a scene (multi_shots stays off — its default)
  else if (S.snd === 'keep') out.keep_original_sound = r.audio ? 'yes' : 'no';
  if (S.preset) { if (typeof r.preset !== 'string' || !UUID.test(r.preset)) return null; out.preset_id = r.preset; }
  return out;
}
/** A finished video's link: https, no credentials, on Higgsfield's hosts (higgsfield.ai and its CDN sub-hosts) or CloudFront (its
 *  files' CDN), or a host the admin adds in the VIDEO_HOSTS secret (comma-separated) — fetched with no key. */
export function higgsfieldMediaUrl(u: unknown, extra: string[] = []): string | null {
  let x: URL | null = null; try { x = new URL(String(u ?? '')); } catch { x = null; }
  if (!x || x.protocol !== 'https:' || x.username || x.password || x.port) return null;
  const h = x.hostname.toLowerCase();
  return h === 'higgsfield.ai' || h.endsWith('.higgsfield.ai') || h.endsWith('.cloudfront.net') || extra.includes(h) ? x.href : null;
}
/** The extra hosts of the VIDEO_HOSTS secret, as plain host names. */
export const videoHosts = (env: Record<string, string | undefined>) => String(env.VIDEO_HOSTS ?? '').split(',').map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z0-9.-]+$/.test(h));

// the API's answer → our kind and word (errors and retries, rate limits, authentication — read 3 Dec): 401 the key · 403 the balance ·
// 404 the model not on the account · 400 / 422 the input · 423 the model blocked for a while · 429 the account's queue full · 5xx busy
function failOf(status: number): ProviderError {
  if (status === 401) return new ProviderError('not_configured', status, 'auth');
  if (status === 403) return new ProviderError('ai_error', status, 'balance');
  if (status === 404) return new ProviderError('ai_error', status, 'model');
  if (status === 400 || status === 422) return new ProviderError('ai_error', status, 'input');
  if (status === 423) return new ProviderError('busy', status, 'blocked');
  if (status === 429) return new ProviderError('busy', status, 'queue');
  if (status >= 500) return new ProviderError('busy', status, null);
  return new ProviderError('ai_error', status, null);
}
async function call(url: string, init: RequestInit, fetchFn: typeof fetch, ms = TIMEOUT_MS): Promise<Response> {
  try { return await fetchFn(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(ms) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
}
async function parse(res: Response): Promise<Json> {
  let j: unknown = null; try { j = await res.json(); } catch { j = null; }
  if (!res.ok) throw failOf(res.status);
  return (j && typeof j === 'object' && !Array.isArray(j) ? j : {}) as Json;
}
const headers = (key: string, extra: Record<string, string> = {}) => ({ Authorization: 'Key ' + key, 'Content-Type': 'application/json', ...extra });
// an endpoint id as the catalog has it: words, digits, dots and dashes between slashes — nothing that could leave the path
const ENDPOINT = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*){1,5}$/;
const pathOf = (model: string) => { if (!ENDPOINT.test(String(model)) || String(model).includes('..')) throw new ProviderError('ai_error', null, 'bad model'); return String(model); };

/** Higgsfield's price of one request from its /estimate answer — two shapes (read 7 Dec 2026 on the live API with the system's key;
 *  the docs show only the first): { type: 'estimate', usd: '0.650', credits, discount } = the price itself (MiniMax, Hailuo, Soul …);
 *  { type: 'description', pricing_description } = the model's published rate a second of output video (Seedance, Kling, Wan,
 *  PixVerse …) — «480p: $0.1177; 720p: $0.2647» by resolution, «audio off (sound=off): $0.0962; audio on (sound=on): $0.1443», or a
 *  table «| 720p | $0.045 | $0.060 |» (sound off · on) — times the request's own seconds, at its resolution and sound. A token-metered
 *  model (Cinema Studio, Marketing Studio images) or a rate this cannot match = null: no price, so nothing is made (never a guess). */
export function hfPrice(j: Json | null, input: Json | null): number | null {
  if (!j || typeof j !== 'object') return null;
  if (j.type !== 'description' && j.usd != null) { const u = Number(j.usd); return Number.isFinite(u) && u >= 0 ? u : null; } // a string on the API («"0.094"»)
  const t = j.type === 'description' && typeof j.pricing_description === 'string' ? j.pricing_description : '';
  // Safwat 14 Dec (a real «فيديو كامل» refused: «Higgsfield gives no price»): MiniMax H3's reference model says «2K output costs $0.13
  // per generated second. The first five reference images are included; each additional reference image costs $0.08» — «per
  // generated second», a rate with no colon, and a charge a reference image over the free ones
  if (!t || /token/i.test(t) || !/per (video |generated )?second|per second of (output|generated)/i.test(t)) return null;
  const secs = Number(input?.duration); if (!Number.isFinite(secs) || secs <= 0) return null;
  const res = String(input?.resolution ?? '').toLowerCase();
  const audio = input?.generate_audio === true || input?.sound === 'on' || input?.keep_original_sound === 'yes';
  const pickRes = (list: RegExpMatchArray[]) => list.find((m) => m[1].toLowerCase() === res) ?? (list.length === 1 ? list[0] : null);
  // Safwat 12 Dec (read on the live key): Seedance 2.5's reference / edit / extend rates come in two lines — «Without video input: …» and
  // «With video input: …» (higher) — the line of the request's own kind (a video_url / video_urls sent), never the first one found
  const vid = !!(input?.video_url || (Array.isArray(input?.video_urls) && input.video_urls.length));
  const rows = t.split(/\n/); const withV = rows.find((l) => /\bwith video input\b/i.test(l)); const noV = rows.find((l) => /\bwithout video input\b/i.test(l));
  const scope = withV && noV ? (vid ? withV : noV) : t;
  let rate: number | null = null;
  const table = [...t.matchAll(/\|\s*([0-9]{3,4}p|[0-9]k)\s*\|\s*\$\s*([0-9]+(?:\.[0-9]+)?)\s*\|\s*\$\s*([0-9]+(?:\.[0-9]+)?)\s*\|/gi)];
  if (table.length) { const r = pickRes(table); if (r) rate = Number(audio ? r[3] : r[2]); }
  else {
    const off = scope.match(/audio off[^$]*\$\s*([0-9]+(?:\.[0-9]+)?)/i); const on = scope.match(/audio on[^$]*\$\s*([0-9]+(?:\.[0-9]+)?)/i);
    if (off && on) rate = Number(audio ? on[1] : off[1]);
    else { const r = pickRes([...scope.matchAll(/\b([0-9]{3,4}p|[0-9]k)\s*(?::|output costs?)\s*\$\s*([0-9]+(?:\.[0-9]+)?)/gi)]); if (r) rate = Number(r[2]); }
  }
  if (rate == null || !Number.isFinite(rate) || rate < 0) return null;
  // the reference images over the ones the rate includes («the first five … included; each additional … costs $0.08») — a number
  // written as a word or as digits; a charge this cannot read whole = no price (never a guess)
  const extra = t.match(/first\s+(\w+)\s+reference images? (?:are|is) included[^$]*\$\s*([0-9]+(?:\.[0-9]+)?)/i);
  if (/additional reference image/i.test(t) && !extra) return null;
  let refs = 0;
  if (extra) {
    const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    const free = /^\d+$/.test(extra[1]) ? Number(extra[1]) : WORDS[extra[1].toLowerCase()]; const each = Number(extra[2]);
    if (!Number.isFinite(free) || !Number.isFinite(each)) return null;
    const sent = (Array.isArray(input?.image_urls) ? input.image_urls.length : 0) + (input?.image_url ? 1 : 0);
    refs = Math.max(0, sent - free) * each;
  }
  return rate * secs + refs;
}
/** Higgsfield's own price of one clip in USD (no spend) — rounded up to the cent; no price it can give = ProviderError «price». */
export async function higgsfieldEstimate(env: Record<string, string | undefined>, model: string, input: Json, fetchFn: typeof fetch = fetch): Promise<number> {
  const key = keyOf(env); const path = pathOf(model);
  const j = await parse(await call(API + '/estimate/' + path, { method: 'POST', headers: headers(key), body: JSON.stringify(input) }, fetchFn));
  const usd = hfPrice(j, input);
  if (usd == null) throw new ProviderError('ai_error', null, 'price');
  return Math.ceil(usd * 100 - 1e-9) / 100;
}
/** Start a clip → its request id. The idempotency key (one per intended clip, kept on its job with the body) makes a resent
 *  submission the same request: one whose answer was lost (a timeout, the network, a 5xx) is asked again by video_poll with the
 *  same key and the same body only — never a new POST of its own. */
export async function higgsfieldSubmit(env: Record<string, string | undefined>, model: string, input: Json, idem: string, fetchFn: typeof fetch = fetch): Promise<string> {
  const key = keyOf(env); const path = pathOf(model);
  const idk = /^[!-~]{1,255}$/.test(String(idem ?? '')) ? String(idem) : crypto.randomUUID();
  const j = await parse(await call(API + '/' + path, { method: 'POST', headers: headers(key, { 'Idempotency-Key': idk }), body: JSON.stringify(input) }, fetchFn));
  const id = j.request_id;
  if (typeof id !== 'string' || !REQ_ID.test(id)) throw new ProviderError('ai_error', null, 'no request');
  return id;
}
/** The request: { done: false } | { done: true, url } | { done: true, error } — failed · nsfw · canceled (by its status word only,
 *  never its `error` text) · not_found (a request the account does not have) · «host:<name>» (a finished video on a host not allowed
 *  here — its name only, for the admin to add to VIDEO_HOSTS; the file stays on Higgsfield for seven days). `queued` = still waiting
 *  for its turn (the page's «إلغاء» is there only then). */
export async function higgsfieldStatus(env: Record<string, string | undefined>, id: string, extra: string[] = [], fetchFn: typeof fetch = fetch): Promise<{ done: boolean; url?: string; error?: string; queued?: boolean }> {
  const key = keyOf(env); if (!REQ_ID.test(String(id))) throw new ProviderError('ai_error', null, 'bad request');
  const res = await call(API + '/requests/' + encodeURIComponent(id) + '/status', { headers: headers(key) }, fetchFn);
  if (res.status === 404) return { done: true, error: 'not_found' };
  const j = await parse(res);
  const st = String(j.status ?? '');
  if (st === 'completed') {
    // phase ي2: an image request finishes with images[].url (Ads Studio's items carry an index too) — a video's with video.url
    const v = j.video && typeof j.video === 'object' ? j.video.url : Array.isArray(j.images) && j.images[0] && typeof j.images[0] === 'object' ? j.images[0].url : null;
    const u = higgsfieldMediaUrl(v, extra);
    if (u) return { done: true, url: u };
    let host = ''; try { host = new URL(String(v)).hostname.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 120); } catch { host = ''; }
    return { done: true, error: host ? 'host:' + host : 'no video' };
  }
  if (st === 'failed' || st === 'nsfw' || st === 'canceled') return { done: true, error: st };
  return { done: false, queued: st === 'queued' }; // queued · in_progress
}
/** Cancel a request that has not started (Higgsfield refunds it): canceled · started (it runs already — no cancel) · not_found. */
export async function higgsfieldCancel(env: Record<string, string | undefined>, id: string, fetchFn: typeof fetch = fetch): Promise<'canceled' | 'started' | 'not_found'> {
  const key = keyOf(env); if (!REQ_ID.test(String(id))) throw new ProviderError('ai_error', null, 'bad request');
  const res = await call(API + '/requests/' + encodeURIComponent(id) + '/cancel', { method: 'POST', headers: headers(key) }, fetchFn);
  try { await res.body?.cancel(); } catch { /* no body to read */ }
  if (res.status === 202 || res.status === 200 || res.status === 204) return 'canceled';
  if (res.status === 400) return 'started';
  if (res.status === 404) return 'not_found';
  throw failOf(res.status);
}
/** The video's bytes from Higgsfield's CDN link (no key), within the size limit. */
export async function higgsfieldDownload(url: string, extra: string[] = [], fetchFn: typeof fetch = fetch): Promise<{ bytes: Uint8Array; mime: string }> {
  const u = higgsfieldMediaUrl(url, extra); if (!u) throw new ProviderError('ai_error', null, 'host');
  let res: Response;
  try { res = await fetchFn(u, { redirect: 'error', signal: AbortSignal.timeout(180_000) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
  if (!res.ok) throw new ProviderError(res.status === 429 || res.status >= 500 ? 'busy' : 'ai_error', res.status, 'download');
  const declared = Number(res.headers.get('content-length')); if (Number.isFinite(declared) && declared > MAX_BYTES) throw new ProviderError('ai_error', null, 'too big');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new ProviderError('ai_error', null, 'size');
  const ct = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  // phase ي2: an image keeps its own type (known from its bytes — PNG · JPEG · WebP), a video its own or MP4
  const it = uploadType(bytes);
  return { bytes, mime: it && it.startsWith('image/') ? it : ct.startsWith('video/') ? ct : 'video/mp4' };
}

// ---- uploads (File uploads, read 3 Dec): the types Higgsfield takes, known from the file's first bytes (never its name)
const UPLOAD_MAX = 50 * 1024 * 1024; // a source video (the scene's frame is a few MB) — the function's memory
/** The upload type of these bytes: PNG · JPEG · WebP · GIF · MP4 (an ISO «ftyp» box that is not QuickTime's) — null = not taken. */
export function uploadType(b: Uint8Array): string | null {
  if (b.length < 3) return null;
  const at = (i: number, s: string) => i + s.length <= b.length && s.split('').every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG')) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(0, 'GIF8')) return 'image/gif';
  if (at(4, 'ftyp') && !at(8, 'qt  ')) return 'video/mp4';
  return null;
}
/** A link Higgsfield hands back for its storage: https on the usual port, no credentials, a public DNS name (never an IP literal or
 *  an internal / local name) — the bytes go only there. */
function publicHttps(u: URL | null): u is URL {
  if (!u || u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  const h = u.hostname.toLowerCase();
  return h.includes('.') && !h.includes(':') && !/^\[/.test(h) && !/^[0-9.]+$/.test(h) && !/(^|\.)(localhost|local|internal|intranet|lan|home|corp)$/.test(h);
}
/** A file onto Higgsfield's storage → its public link: the upload link asked with the key, the bytes PUT to it with every header it
 *  gave and no key, the public link used only once the PUT went through. The upload link is never kept or logged. */
export async function higgsfieldUpload(env: Record<string, string | undefined>, bytes: Uint8Array, fetchFn: typeof fetch = fetch): Promise<string> {
  const key = keyOf(env); const type = uploadType(bytes);
  if (!type || bytes.length > UPLOAD_MAX) throw new ProviderError('ai_error', null, 'input');
  const j = await parse(await call(API + '/files/generate-upload-url', { method: 'POST', headers: headers(key), body: JSON.stringify({ content_type: type }) }, fetchFn));
  const put = typeof j.upload_url === 'string' ? j.upload_url : ''; const pub = typeof j.public_url === 'string' ? j.public_url : '';
  let putUrl: URL | null = null; try { putUrl = new URL(put); } catch { putUrl = null; }
  let pubUrl: URL | null = null; try { pubUrl = new URL(pub); } catch { pubUrl = null; }
  if (!publicHttps(putUrl) || !publicHttps(pubUrl)) throw new ProviderError('ai_error', null, 'upload');
  if (typeof j.content_type === 'string' && j.content_type.toLowerCase() !== type) throw new ProviderError('ai_error', null, 'upload');
  // every header the upload link was signed with — never an authorization one (the key stays on api.higgsfield.ai)
  const h: Record<string, string> = {};
  const given = j.upload_headers && typeof j.upload_headers === 'object' && !Array.isArray(j.upload_headers) ? j.upload_headers as Json : {};
  for (const [k, v] of Object.entries(given)) if (typeof v === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(k) && !/^(authorization|cookie|host)$/i.test(k)) h[k] = v;
  if (!Object.keys(h).some((k) => k.toLowerCase() === 'content-type')) h['Content-Type'] = type;
  const res = await call(putUrl.href, { method: 'PUT', headers: h, body: new Blob([bytes as BlobPart], { type }) }, fetchFn, 180_000); // a Blob: its length is sent (the storage link takes no chunked body)
  try { await res.body?.cancel(); } catch { /* nothing to read */ }
  if (!res.ok) throw new ProviderError(res.status === 429 || res.status >= 500 ? 'busy' : 'ai_error', res.status, 'upload');
  return pubUrl.href;
}
/** Genjutsu Restyle's styles (Available styles, read 3 Dec): [{ id, name }] — the ids Higgsfield gives, the names to pick from. */
export async function higgsfieldPresets(env: Record<string, string | undefined>, fetchFn: typeof fetch = fetch): Promise<{ id: string; name: string }[]> {
  const key = keyOf(env);
  const j = await parse(await call(API + '/models/higgsfield/genjutsu/restyle/v1.0/presets', { headers: headers(key) }, fetchFn));
  const items = Array.isArray(j.items) ? j.items : [];
  return items.filter((x: Json) => x && typeof x.id === 'string' && UUID.test(x.id) && typeof x.name === 'string')
    .slice(0, 200).map((x: Json) => ({ id: x.id, name: String(x.name).replace(/[<>]/g, '').trim().slice(0, 80) }));
}
