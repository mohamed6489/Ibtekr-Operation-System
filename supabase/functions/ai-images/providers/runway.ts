// Runway with its key (video tools phase D — docs/superpowers/plans/2026-11-30-video-tools.md; read 1 Dec on docs.dev.runwayml.com:
// the task lifecycle, /api.md and /openapi.json for each model's body, /guides/pricing.md for its credits). A clip is a task —
// POST /v1/image_to_video with the model's own body (the key frame by a signed https link as its first frame, the prompt within the
// model's length, the ratio the model takes nearest to the campaign's, the seconds in its range, the sound when the model has the
// switch) → the task id the job keeps → GET /v1/tasks/{id} polled (no faster than the page's poll) → SUCCEEDED's output[0], an
// ephemeral link (24–48 h), downloaded with no key. The key goes as «Bearer …» to api.dev.runwayml.com only, with X-Runway-Version
// on every call; a failed task is kept by its failureCode only (its `failure` is free text — never kept or logged). The credits are
// counted by index.ts on Runway's monthly cap (the model's rate in IBVideoTools — the one quoted before «ولّد»).
import { ProviderError } from './magnific.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
const API = 'https://api.dev.runwayml.com';
const VERSION = '2024-11-06';
const TIMEOUT_MS = 60_000;
const MAX_BYTES = 120 * 1024 * 1024;
const TASK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const codeOf = (status: number) => (status === 401 || status === 403 ? 'not_configured' : status === 429 || status >= 500 ? 'busy' : 'ai_error');
const keyOf = (env: Record<string, string | undefined>) => { const k = (env.RUNWAYML_API_SECRET ?? '').trim(); if (!k) throw new ProviderError('not_configured'); return k; };
const clampN = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));
const headers = (key: string) => ({ Authorization: 'Bearer ' + key, 'X-Runway-Version': VERSION });

// each model's ratios as /api.md lists them, by the campaign's size (9:16 · 1:1 · 4:5 · 16:9 — 4:5 to its nearest); `auto_720p` =
// the video keeps the key frame's own framing
const R_GEN = { '9:16': '720:1280', '1:1': '960:960', '4:5': '832:1104', '16:9': '1280:720' };
const R_K3P = { '9:16': '1080:1920', '1:1': '1440:1440', '4:5': '1440:1440', '16:9': '1920:1080' };
const R_K3S = { '9:16': '720:1280', '1:1': '960:960', '4:5': '960:960', '16:9': '1280:720' };
const R_SD = { '9:16': '720:1280', '1:1': '960:960', '4:5': '834:1112', '16:9': '1280:720' };
const R_VEO = { '9:16': '720:1280', '1:1': '720:1280', '4:5': '720:1280', '16:9': '1280:720' };
type Spec = { ratio: Record<string, string> | 'auto_720p'; min: number; max: number; fixed?: number[]; audio: 'switch' | 'none'; prompt: number };
const SPECS: Record<string, Spec> = {
  'gen4.5': { ratio: R_GEN, min: 2, max: 10, audio: 'none', prompt: 1000 },
  gen4_turbo: { ratio: R_GEN, min: 2, max: 10, audio: 'none', prompt: 1000 },
  kling_4: { ratio: 'auto_720p', min: 3, max: 30, audio: 'none', prompt: 2500 }, // its sound always on (no switch)
  'kling3.0_pro': { ratio: R_K3P, min: 3, max: 15, audio: 'switch', prompt: 2500 },
  'kling3.0_standard': { ratio: R_K3S, min: 3, max: 15, audio: 'switch', prompt: 2500 },
  seedance2_5: { ratio: R_SD, min: 4, max: 30, audio: 'switch', prompt: 2500 },
  seedance2_5_flash: { ratio: R_SD, min: 4, max: 30, audio: 'switch', prompt: 2500 },
  'veo3.1_fast': { ratio: R_VEO, min: 4, max: 8, fixed: [4, 6, 8], audio: 'switch', prompt: 1000 },
  wan3: { ratio: 'auto_720p', min: 2, max: 30, audio: 'switch', prompt: 2500 },
  grok_imagine_1_5_lite: { ratio: 'auto_720p', min: 1, max: 15, audio: 'none', prompt: 2500 },
};
export const RUNWAY_MODELS = Object.keys(SPECS);

export type RunwayReq = { prompt: string; image: string; seconds: number; audio: boolean; size: string };
/** The model's own /v1/image_to_video body for a clip from its key frame (a signed https link). null = a model this file does not
 *  know or no https frame (nothing is sent). */
export function runwayInput(model: string, r: RunwayReq): Json | null {
  const S = SPECS[model]; const image = String(r.image ?? '');
  if (!S || !/^https:\/\//.test(image)) return null;
  const prompt = String(r.prompt ?? '').trim().slice(0, S.prompt) || 'cinematic product video, gentle natural motion';
  const s = Number(r.seconds) || 5;
  const duration = S.fixed ? S.fixed.reduce((b, x) => (Math.abs(x - s) < Math.abs(b - s) ? x : b), S.fixed[0]) : clampN(s, S.min, S.max);
  const ratio = S.ratio === 'auto_720p' ? 'auto_720p' : (S.ratio[String(r.size)] ?? S.ratio['9:16']);
  const body: Json = { model, promptImage: image, promptText: prompt, ratio, duration };
  if (S.audio === 'switch') body.audio = !!r.audio;
  return body;
}
/** A Runway output link: https, no credentials, on a CDN host Runway answers with (CloudFront or runwayml.com) — fetched with no key. */
export function runwayMediaUrl(u: unknown): string | null {
  let x: URL | null = null; try { x = new URL(String(u ?? '')); } catch { x = null; }
  if (!x || x.protocol !== 'https:' || x.username || x.password || x.port) return null;
  const h = x.hostname.toLowerCase();
  return h.endsWith('.cloudfront.net') || h === 'runwayml.com' || h.endsWith('.runwayml.com') ? x.href : null;
}
async function call(url: string, init: RequestInit, fetchFn: typeof fetch): Promise<Response> {
  try { return await fetchFn(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
}
async function parse(res: Response): Promise<Json> {
  let j: unknown = null; try { j = await res.json(); } catch { j = null; }
  if (!res.ok) throw new ProviderError(codeOf(res.status), res.status, res.status === 400 ? 'validation' : null); // Runway's message is never kept
  return (j && typeof j === 'object' ? j : {}) as Json;
}

/** Start a clip → the task id. */
export async function runwaySubmit(env: Record<string, string | undefined>, body: Json, fetchFn: typeof fetch = fetch): Promise<string> {
  const key = keyOf(env);
  if (!body || !SPECS[String(body.model)]) throw new ProviderError('ai_error', null, 'bad model');
  const j = await parse(await call(API + '/v1/image_to_video', { method: 'POST', headers: { ...headers(key), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, fetchFn));
  if (typeof j.id !== 'string' || !TASK_ID.test(j.id)) throw new ProviderError('ai_error', null, 'no task');
  return j.id;
}
/** The task: { done: false } | { done: true, url } | { done: true, error } (a failed or cancelled one — its failureCode only). */
export async function runwayTask(env: Record<string, string | undefined>, id: string, fetchFn: typeof fetch = fetch): Promise<{ done: boolean; url?: string; error?: string }> {
  const key = keyOf(env); if (!TASK_ID.test(String(id))) throw new ProviderError('ai_error', null, 'bad task');
  const j = await parse(await call(API + '/v1/tasks/' + id, { headers: headers(key) }, fetchFn));
  const st = String(j.status ?? '');
  if (st === 'SUCCEEDED') { const u = runwayMediaUrl(Array.isArray(j.output) ? j.output[0] : null); return u ? { done: true, url: u } : { done: true, error: 'no video' }; }
  if (st === 'FAILED' || st === 'CANCELLED') return { done: true, error: String(j.failureCode ?? st.toLowerCase()).replace(/[^A-Za-z0-9_.]/g, '').slice(0, 40) || 'failed' };
  return { done: false }; // PENDING · THROTTLED (queued behind the rate limit) · RUNNING
}
/** The video's bytes from Runway's ephemeral link (no key), within the size limit. */
export async function runwayDownload(url: string, fetchFn: typeof fetch = fetch): Promise<{ bytes: Uint8Array; mime: string }> {
  const u = runwayMediaUrl(url); if (!u) throw new ProviderError('ai_error', null, 'bad video url');
  let res: Response;
  try { res = await fetchFn(u, { redirect: 'error', signal: AbortSignal.timeout(180_000) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
  if (!res.ok) throw new ProviderError(res.status === 404 || res.status === 403 || res.status === 410 ? 'ai_error' : codeOf(res.status), res.status, 'download');
  const declared = Number(res.headers.get('content-length')); if (Number.isFinite(declared) && declared > MAX_BYTES) throw new ProviderError('ai_error', null, 'too big');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new ProviderError('ai_error', null, 'size');
  const ct = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  return { bytes, mime: ct.startsWith('video/') ? ct : 'video/mp4' };
}
