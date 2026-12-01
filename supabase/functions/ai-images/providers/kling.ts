// Kling direct with its API key (video tools phase E — docs/superpowers/plans/2026-11-30-video-tools.md; read 1 Dec on
// kling.ai/document-api: Authentication, Error Codes, Concurrency Rules, each model's «Image to Video» page and Basic APIs Pricing).
// A clip is a task — POST /image-to-video/<model> with the model's own body (the key frame by a signed https link as its first
// frame, the prompt, the seconds in its range, 720p, the sound where the model has the switch, no watermark) → the task id the job
// keeps → GET /tasks?task_ids=<id> polled → `succeeded`'s video output, a link on Kling's CDN (kept there 30 days), downloaded with
// no key. The key goes as «Bearer …» to api-singapore.klingai.com only (the new API design — the legacy AK/SK JWT is not used); a
// failed task is kept as «failed» only (its `message` is free text — never kept or logged), a refused call by Kling's code only. The
// Units are counted by index.ts on Kling's monthly cap (the model's rate in IBVideoTools — the one quoted before «ولّد»).
import { ProviderError } from './magnific.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
const API = 'https://api-singapore.klingai.com';
const TIMEOUT_MS = 60_000;
const MAX_BYTES = 120 * 1024 * 1024;
const TASK_ID = /^[A-Za-z0-9_-]{1,64}$/;

// Kling's answer: an HTTP status and its own code (0 = done). The code says why, never its message (free text, kept nowhere).
// 401 (1000–1004) / 403 1103 (the model not on the account) / 1305 (the key's IP allowlist) = the key; 429 1302 / 1303 (rate,
// concurrency over the pack) and 5xx = busy; 429 1101 / 1102 (arrears, the packs used up or expired) = no Units; 400 1300 / 1301 =
// Kling's policy (an error the member sees as a failed clip — «جرّب تاني» / «أداة تانية»); the rest = an error.
function failOf(status: number, code: number | null): ProviderError {
  if (status === 401 || code === 1103 || code === 1305 || (code !== null && code >= 1000 && code <= 1004)) return new ProviderError('not_configured', status, code !== null ? 'code ' + code : null);
  if (code === 1101 || code === 1102) return new ProviderError('ai_error', status, 'no_units');
  if (code === 1300 || code === 1301) return new ProviderError('ai_error', status, 'policy');
  if (status === 429 || status >= 500 || code === 1302 || code === 1303 || (code !== null && code >= 5000)) return new ProviderError('busy', status, code !== null ? 'code ' + code : null);
  return new ProviderError('ai_error', status, code !== null ? 'code ' + code : null);
}
const keyOf = (env: Record<string, string | undefined>) => { const k = (env.KLING_API_KEY ?? '').trim(); if (!k) throw new ProviderError('not_configured'); return k; };
const clampN = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));

// each model as its «Image to Video» page lists it: the seconds (a range or two fixed lengths), the sound (always its own · a switch
// · a switch that needs 1080p — Kling 2.6 · none), and the prompt's length; every clip at 720p (Kling 2.6 with its sound: 1080p)
type Spec = { min: number; max: number; fixed?: number[]; audio: 'always' | 'switch' | 'hd' | 'none'; multiShot?: boolean; prompt: number };
const SPECS: Record<string, Spec> = {
  'kling-4.0': { min: 3, max: 30, audio: 'always', prompt: 11000 },
  'kling-4.0-flash': { min: 3, max: 20, audio: 'always', prompt: 11000 },
  'kling-3.0-turbo': { min: 3, max: 15, audio: 'always', prompt: 2500 },
  'kling-3.0': { min: 3, max: 15, audio: 'switch', multiShot: true, prompt: 2500 },
  'kling-2.6': { min: 5, max: 10, fixed: [5, 10], audio: 'hd', prompt: 2500 },
  'kling-2.5-turbo': { min: 5, max: 10, fixed: [5, 10], audio: 'none', prompt: 2500 },
};
export const KLING_MODELS = Object.keys(SPECS);

export type KlingReq = { prompt: string; image: string; seconds: number; audio: boolean };
/** The model's own /image-to-video body for a clip from its key frame (a signed https link). null = a model this file does not know
 *  or no https frame (nothing is sent). */
export function klingInput(model: string, r: KlingReq): Json | null {
  const S = SPECS[model]; const image = String(r.image ?? '');
  if (!S || !/^https:\/\//.test(image)) return null;
  const prompt = String(r.prompt ?? '').trim().slice(0, S.prompt) || 'cinematic product video, gentle natural motion';
  const s = Number(r.seconds) || 5;
  const duration = S.fixed ? S.fixed.reduce((b, x) => (Math.abs(x - s) < Math.abs(b - s) ? x : b), S.fixed[0]) : clampN(s, S.min, S.max);
  const settings: Json = { resolution: '720p', duration };
  if (S.audio === 'switch') settings.audio = r.audio ? 'native' : 'off';
  if (S.audio === 'hd') { settings.audio = r.audio ? 'native' : 'off'; if (r.audio) settings.resolution = '1080p'; } // its sound only at 1080p
  if (S.multiShot) settings.multi_shot = false; // one shot a scene (Kling 3.0 makes several by default)
  return { contents: [{ type: 'prompt', text: prompt }, { type: 'first_frame', url: image }], settings, options: { watermark_info: { enabled: false } } };
}
/** A Kling output link: https, no credentials, on Kling's CDN (klingai.com and its hosts) — fetched with no key. */
export function klingMediaUrl(u: unknown): string | null {
  let x: URL | null = null; try { x = new URL(String(u ?? '')); } catch { x = null; }
  if (!x || x.protocol !== 'https:' || x.username || x.password || x.port) return null;
  const h = x.hostname.toLowerCase();
  return h === 'klingai.com' || h.endsWith('.klingai.com') ? x.href : null;
}
async function call(url: string, init: RequestInit, fetchFn: typeof fetch): Promise<Response> {
  try { return await fetchFn(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
}
async function parse(res: Response): Promise<Json> {
  let j: unknown = null; try { j = await res.json(); } catch { j = null; }
  const code = j && typeof j === 'object' && Number.isInteger((j as Json).code) ? (j as Json).code as number : null;
  if (!res.ok || (code !== null && code !== 0)) throw failOf(res.status, code);
  return (j && typeof j === 'object' ? j : {}) as Json;
}
const headers = (key: string) => ({ Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' });

/** Start a clip → the task id. */
export async function klingSubmit(env: Record<string, string | undefined>, model: string, body: Json, fetchFn: typeof fetch = fetch): Promise<string> {
  const key = keyOf(env);
  if (!SPECS[model]) throw new ProviderError('ai_error', null, 'bad model');
  const j = await parse(await call(API + '/image-to-video/' + model, { method: 'POST', headers: headers(key), body: JSON.stringify(body) }, fetchFn));
  const id = j?.data?.id; const out = typeof id === 'number' ? String(id) : id;
  if (typeof out !== 'string' || !TASK_ID.test(out)) throw new ProviderError('ai_error', null, 'no task');
  return out;
}
/** The task: { done: false } | { done: true, url } | { done: true, error } (a failed one — «failed», never its message). */
export async function klingTask(env: Record<string, string | undefined>, id: string, fetchFn: typeof fetch = fetch): Promise<{ done: boolean; url?: string; error?: string }> {
  const key = keyOf(env); if (!TASK_ID.test(String(id))) throw new ProviderError('ai_error', null, 'bad task');
  const j = await parse(await call(API + '/tasks?task_ids=' + encodeURIComponent(id), { headers: headers(key) }, fetchFn));
  const t = Array.isArray(j.data) ? j.data.find((x: Json) => x && String(x.id) === String(id)) : null;
  if (!t) return { done: false }; // not listed yet
  const st = String(t.status ?? '');
  if (st === 'succeeded') {
    const v = Array.isArray(t.outputs) ? t.outputs.find((o: Json) => o && o.type === 'video') : null;
    const u = klingMediaUrl(v?.url);
    return u ? { done: true, url: u } : { done: true, error: 'no video' };
  }
  if (st === 'failed') return { done: true, error: 'failed' };
  return { done: false }; // submitted · processing
}
/** The video's bytes from Kling's CDN link (no key), within the size limit. */
export async function klingDownload(url: string, fetchFn: typeof fetch = fetch): Promise<{ bytes: Uint8Array; mime: string }> {
  const u = klingMediaUrl(url); if (!u) throw new ProviderError('ai_error', null, 'bad video url');
  let res: Response;
  try { res = await fetchFn(u, { redirect: 'error', signal: AbortSignal.timeout(180_000) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
  if (!res.ok) throw new ProviderError(res.status === 404 || res.status === 403 || res.status === 410 ? 'ai_error' : res.status === 429 || res.status >= 500 ? 'busy' : 'ai_error', res.status, 'download');
  const declared = Number(res.headers.get('content-length')); if (Number.isFinite(declared) && declared > MAX_BYTES) throw new ProviderError('ai_error', null, 'too big');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new ProviderError('ai_error', null, 'size');
  const ct = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  return { bytes, mime: ct.startsWith('video/') ? ct : 'video/mp4' };
}
