// fal.ai with its key (video tools phase B — Safwat 30 Nov: «fal.ai الأول»; docs/superpowers/plans/2026-11-30-video-tools.md). Read
// 1 Dec on fal.ai/docs (the queue API) and on each model's own page (its input and its price): a clip is a request on fal's queue —
// submit (POST https://queue.fal.run/<endpoint id>, the model's input as the body) → the request's status and result URLs the job
// keeps → the status polled (IN_QUEUE · IN_PROGRESS · COMPLETED; a failed request is COMPLETED with `error`) → the result's video, a
// file on fal's CDN, downloaded. The key travels in the Authorization header as «Key …» to queue.fal.run only — a status or result URL
// on any other host is refused, and the CDN download carries no key. Nothing of the key or the prompt is logged. The files fal makes
// expire after a week (X-Fal-Object-Lifecycle-Preference) — the clip is kept in our bucket as soon as the page polls it done. The cost
// is counted in USD on the AI budget by index.ts (the model's rate a second in IBVideoTools — the one quoted before «ولّد»).
import { ProviderError } from './magnific.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
const QUEUE = 'https://queue.fal.run/';
const QUEUE_HOST = 'queue.fal.run';
const TIMEOUT_MS = 60_000;
const MAX_BYTES = 120 * 1024 * 1024;
const LIFECYCLE = JSON.stringify({ expiration_duration_seconds: 7 * 24 * 3600 });
// an endpoint id as fal names them (owner/app[/path…]) — never anything that could leave the path
const ENDPOINT = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*){1,5}$/;

const codeOf = (status: number) => (status === 401 || status === 403 ? 'not_configured' : status === 429 || status >= 500 ? 'busy' : 'ai_error');
const keyOf = (env: Record<string, string | undefined>) => { const k = (env.FAL_KEY ?? '').trim(); if (!k) throw new ProviderError('not_configured'); return k; };
const clampN = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(Number(n) || 0)));

export type FalReq = { prompt: string; image: string; seconds: number; audio: boolean };
/** The model's own input for a clip from its key frame (a signed https link), by its family as its page on fal.ai lists it — 720p,
 *  the ratio taken from the key frame (`auto`) where the model takes one, the sound only when the campaign wants the model's own.
 *  null = a model this file does not know (nothing is sent). */
export function falInput(model: string, r: FalReq): Json | null {
  const prompt = String(r.prompt ?? '').slice(0, 2000); const image = String(r.image ?? ''); const s = Number(r.seconds) || 5;
  if (!ENDPOINT.test(model) || !/^https:\/\//.test(image)) return null;
  if (/^fal-ai\/kling-video\/v3\/(pro|standard)\/image-to-video$/.test(model)) return { prompt, start_image_url: image, duration: String(clampN(s, 3, 15)), generate_audio: !!r.audio };
  if (model === 'fal-ai/kling-video/v2.5-turbo/pro/image-to-video') return { prompt, image_url: image, duration: s >= 8 ? '10' : '5' };
  if (/^bytedance\/seedance-2\.0\/(fast\/)?image-to-video$/.test(model)) return { prompt, image_url: image, duration: String(clampN(s, 4, 15)), resolution: '720p', aspect_ratio: 'auto', generate_audio: !!r.audio };
  if (/^fal-ai\/veo3\.1\/(fast\/|lite\/)?image-to-video$/.test(model)) return { prompt, image_url: image, duration: (s <= 5 ? 4 : s <= 7 ? 6 : 8) + 's', resolution: '720p', aspect_ratio: 'auto', generate_audio: !!r.audio };
  if (model === 'xai/grok-imagine-video/image-to-video') return { prompt, image_url: image, duration: clampN(s, 1, 15), resolution: '720p', aspect_ratio: 'auto' };
  return null;
}
/** A status / result URL fal answered with, kept only on its queue host over https (the key is sent there and nowhere else). */
export function queueUrl(u: unknown): string | null {
  let x: URL | null = null; try { x = new URL(String(u ?? '')); } catch { x = null; }
  return x && x.protocol === 'https:' && x.hostname === QUEUE_HOST && !x.username && !x.password && !x.port ? x.href : null;
}
/** A video fal made: its CDN (fal.media and its hosts) or its Google bucket (storage.googleapis.com/falserverless/…), https only. */
export function falMediaUrl(u: unknown): string | null {
  let x: URL | null = null; try { x = new URL(String(u ?? '')); } catch { x = null; }
  if (!x || x.protocol !== 'https:' || x.username || x.password || x.port) return null;
  const h = x.hostname.toLowerCase();
  return h === 'fal.media' || h.endsWith('.fal.media') || (h === 'storage.googleapis.com' && x.pathname.startsWith('/falserverless/')) ? x.href : null;
}
async function call(url: string, init: RequestInit, fetchFn: typeof fetch): Promise<Response> {
  try { return await fetchFn(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
}
async function parse(res: Response): Promise<Json> {
  let j: unknown = null; try { j = await res.json(); } catch { j = null; }
  if (!res.ok) { const d = (j as Json)?.detail; throw new ProviderError(codeOf(res.status), res.status, typeof d === 'string' ? d.slice(0, 160) : Array.isArray(d) ? 'validation' : null); }
  return (j && typeof j === 'object' ? j : {}) as Json;
}

/** Put a clip on fal's queue → its request id and the status / result URLs (on queue.fal.run). */
export async function falSubmit(env: Record<string, string | undefined>, model: string, input: Json, fetchFn: typeof fetch = fetch): Promise<{ request: string; status: string; result: string }> {
  const key = keyOf(env);
  if (!ENDPOINT.test(model)) throw new ProviderError('ai_error', null, 'bad model');
  const res = await call(QUEUE + model, { method: 'POST', headers: { Authorization: 'Key ' + key, 'Content-Type': 'application/json', 'X-Fal-Object-Lifecycle-Preference': LIFECYCLE }, body: JSON.stringify(input) }, fetchFn);
  const j = await parse(res);
  const request = typeof j.request_id === 'string' && /^[A-Za-z0-9-]{8,80}$/.test(j.request_id) ? j.request_id : null;
  const status = queueUrl(j.status_url); const result = queueUrl(j.response_url);
  if (!request || !status || !result) throw new ProviderError('ai_error', res.status, 'no request');
  return { request, status, result };
}
/** The request's state: { done: false } | { done: true } | { done: true, error } (a failed one — its error type, never its text). */
export async function falStatus(env: Record<string, string | undefined>, statusUrl: string, fetchFn: typeof fetch = fetch): Promise<{ done: boolean; error?: string }> {
  const key = keyOf(env); const url = queueUrl(statusUrl); if (!url) throw new ProviderError('ai_error', null, 'bad status url');
  const j = await parse(await call(url, { headers: { Authorization: 'Key ' + key } }, fetchFn));
  if (j.status !== 'COMPLETED') return { done: false };
  if (j.error != null || j.error_type != null) return { done: true, error: String(j.error_type ?? 'failed').replace(/[^a-z0-9_]/gi, '').slice(0, 40) || 'failed' };
  return { done: true };
}
/** A completed request's video link (on fal's CDN) — or { error } when the model answered with one. */
export async function falResult(env: Record<string, string | undefined>, resultUrl: string, fetchFn: typeof fetch = fetch): Promise<{ url?: string; error?: string }> {
  const key = keyOf(env); const url = queueUrl(resultUrl); if (!url) throw new ProviderError('ai_error', null, 'bad result url');
  const res = await call(url, { headers: { Authorization: 'Key ' + key } }, fetchFn);
  if (res.status === 422 || res.status === 400) return { error: 'refused' }; // the model refused its input (its own validation)
  const j = await parse(res);
  const v = falMediaUrl(j?.video?.url);
  return v ? { url: v } : { error: 'no video' };
}
/** The video's bytes from fal's CDN (no key — the files are public links), within the size limit. */
export async function falDownload(url: string, fetchFn: typeof fetch = fetch): Promise<{ bytes: Uint8Array; mime: string }> {
  const u = falMediaUrl(url); if (!u) throw new ProviderError('ai_error', null, 'bad video url');
  let res: Response;
  try { res = await fetchFn(u, { redirect: 'error', signal: AbortSignal.timeout(180_000) }); } catch (e) { throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network'); }
  if (!res.ok) throw new ProviderError(res.status === 404 || res.status === 410 ? 'ai_error' : codeOf(res.status), res.status, 'download');
  const declared = Number(res.headers.get('content-length')); if (Number.isFinite(declared) && declared > MAX_BYTES) throw new ProviderError('ai_error', null, 'too big');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_BYTES) throw new ProviderError('ai_error', null, 'size');
  const ct = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  return { bytes, mime: ct.startsWith('video/') ? ct : 'video/mp4' };
}
