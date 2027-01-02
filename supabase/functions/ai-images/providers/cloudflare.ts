// Cloudflare Workers AI — the free image engine (images-01, Safwat 27 Dec 2026). The credential is not a setting and never sits in a
// file: the card «Cloudflare (توليد الصور)» in «الإعدادات › الربط بالمنصات» writes Vault `app_cloudflare { account_id, token }`, and
// `app_secret_env` (0321) hands it to this function as CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN — the same road every other
// provider's key takes. The token needs exactly one permission: Workers AI · Read.
//
// Two models, and the difference is why the file exists:
//   flux-2-klein-4b  text AND edit in one route: multipart/form-data, steps fixed at 4, width/height 256–1920, up to four input
//                    images (`input_image_0`…`input_image_3`) each **under 512×512** — 104.20 neurons per output MP + 21.48 per
//                    input-image MP
//   flux-1-schnell   text only: JSON body of `prompt` + `steps` (its published schema takes no width/height, so the frame is the
//                    model's own) — 4.80 neurons per 512² tile + 9.60 per tile per step
// Both are free inside the account's 10,000 neurons a day (reset 00:00 UTC). Past it, on the Workers Free plan, the call is refused and
// nothing is billed (`credits_low` here: dayUsed); on Workers Paid it is made and billed at $0.011 a 1,000 neurons — a fifth of a cent a
// picture. That is why IMAGE_USD prices them 0 — the ceiling is Cloudflare's daily one, not the content cap. Cloudflare keeps nothing
// (zero data retention: workers-ai/platform/data-usage). Nothing here is logged with the prompt, an image or the key.

import { ProviderError, type EditReq, type GenerateReq, type Out, type Provider } from './magnific.ts';

// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
const API = 'https://api.cloudflare.com/client/v4/accounts';
const TIMEOUT_MS = 180_000;
export const CLOUDFLARE_IMAGE_MODELS = ['flux-2-klein-4b', 'flux-1-schnell'];
// our model id → the Workers AI model id
export const CLOUDFLARE_IDS: Record<string, string> = {
  'flux-2-klein-4b': '@cf/black-forest-labs/flux-2-klein-4b',
  'flux-1-schnell': '@cf/black-forest-labs/flux-1-schnell',
};
// Cloudflare's published rates, read 27 Dec 2026 (workers-ai/platform/pricing)
export const NEURONS = Object.freeze({ outMp: 104.20, inMp: 21.48, tile: 4.80, tileStep: 9.60, freePerDay: 10_000 });
const KLEIN = CLOUDFLARE_IDS['flux-2-klein-4b'];
const SCHNELL = CLOUDFLARE_IDS['flux-1-schnell'];
const clampSide = (n: number) => Math.max(256, Math.min(1920, Math.round(Number.isFinite(n) ? n : 1024)));

/** What a call costs against the account's 10,000-a-day pool — the number the run row and the admin's diagnosis can show. */
export function neuronsOf(model: string, w = 1024, h = 1024, inputs = 0, steps = 4): number {
  if ((CLOUDFLARE_IDS[model] ?? KLEIN) === SCHNELL) {
    // schnell takes no size: its frame is the model's own (1024² = four 512² tiles), four steps by default
    const tiles = Math.ceil((1024 * 1024) / (512 * 512));
    return Math.round(tiles * (NEURONS.tile + NEURONS.tileStep * Math.max(1, steps)) * 100) / 100;
  }
  const outMp = Math.max(1, (clampSide(w) * clampSide(h)) / 1_048_576); // a megapixel is 1024²; below one it is billed as one
  const inMp = Math.min(4, Math.max(0, inputs)) * 0.25; // every input is < 512×512 → at most 0.25 MP each
  return Math.round((outMp * NEURONS.outMp + inMp * NEURONS.inMp) * 100) / 100;
}

const codeOf = (status: number) => (status === 401 || status === 403 ? 'not_configured' : status === 429 || status >= 500 ? 'busy' : 'ai_error');
// flux-2-klein-4b's own rule: every input image is **under 512×512** (its model page), so a bigger one is drawn into a 512 box and
// re-encoded as JPEG where the runtime can draw. The live Edge runtime cannot (no OffscreenCanvas — read 29 Dec), so there a picture goes as
// it came, and klein takes it: four product photos of 1050–1400px made a picture on 29 Dec.
export const REF_MAX = 512;
export async function shrinkRef(r: { bytes: Uint8Array; mime: string }): Promise<{ bytes: Uint8Array; mime: string }> {
  try {
    const src = r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.byteLength) as ArrayBuffer;
    const bmp = await createImageBitmap(new Blob([src], { type: r.mime || 'image/png' }));
    const side = Math.max(bmp.width, bmp.height);
    if (!side || side <= REF_MAX) { bmp.close(); return r; }
    const k = REF_MAX / side;
    const w = Math.max(1, Math.round(bmp.width * k)); const h = Math.max(1, Math.round(bmp.height * k));
    const cv = new OffscreenCanvas(w, h);
    // Deno's OffscreenCanvas types carry no 2d context yet, the runtime does
    const ctx = cv.getContext('2d') as unknown as { drawImage: (b: ImageBitmap, x: number, y: number, w: number, h: number) => void } | null;
    if (!ctx) { bmp.close(); return r; }
    ctx.drawImage(bmp, 0, 0, w, h); bmp.close();
    const out = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    return { bytes: new Uint8Array(await out.arrayBuffer()), mime: 'image/jpeg' };
  } catch { return r; }
}
const b64bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// the answer is base64 with no mime: the magic bytes say which picture it is
export function mimeOf(b64: string): string {
  if (b64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return 'image/png';
}
// 429 is two different refusals (workers-ai/platform/errors): 3036 «Account limited» — the day's free share is used up, back at 00:00 UTC —
// and 3040 «Out of capacity», over in a minute. By its code, or by its own words where an answer carries none.
function dayUsed(j: unknown): boolean {
  const list = j && typeof j === 'object' && Array.isArray((j as Json).errors) ? (j as Json).errors as Json[] : [];
  return list.some((e) => !!e && (Number(e.code) === 3036 || /daily free allocation/i.test(String(e.message ?? ''))));
}
function detailOf(j: unknown): string | null {
  const o = (j && typeof j === 'object' ? j : {}) as Json;
  const e = Array.isArray(o.errors) && o.errors[0] && typeof o.errors[0] === 'object' ? o.errors[0] : null;
  const msg = e && typeof e.message === 'string' ? e.message : typeof o.message === 'string' ? o.message : null;
  return msg ? msg.slice(0, 160) : null;
}

export function cloudflareImage(env: Record<string, string | undefined>, fetchFn: typeof fetch = fetch): Provider {
  const account = (env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  const token = (env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const ready = () => /^[a-f0-9]{32}$/i.test(account) && token.length >= 20;

  async function run(model: string, prompt: string, w: number, h: number, refs: { bytes: Uint8Array; mime: string }[], seed?: number): Promise<Out> {
    if (!ready()) throw new ProviderError('not_configured');
    const id = CLOUDFLARE_IDS[model] ?? KLEIN;
    const url = API + '/' + account + '/ai/run/' + id;
    const headers: Record<string, string> = { Authorization: 'Bearer ' + token };
    let body: BodyInit;
    if (id === KLEIN) {
      // the FLUX.2 family takes multipart even when there is only a prompt (Cloudflare's changelog, 15 Jan 2026)
      const form = new FormData();
      form.append('prompt', prompt);
      form.append('width', String(clampSide(w)));
      form.append('height', String(clampSide(h)));
      if (Number.isFinite(seed as number)) form.append('seed', String(seed));
      // every reference first: into 512×512 where the runtime can (shrinkRef), then its bytes as a plain ArrayBuffer — a Uint8Array over a
      // SharedArrayBuffer is not a BlobPart in Deno's types
      const refs512 = await Promise.all(refs.slice(0, 4).map((r) => shrinkRef(r)));
      refs512.forEach((r, i) => {
        const part = r.bytes.buffer.slice(r.bytes.byteOffset, r.bytes.byteOffset + r.bytes.byteLength) as ArrayBuffer;
        form.append('input_image_' + i, new Blob([part], { type: r.mime || 'image/png' }), 'image_' + i + '.jpg');
      });
      body = form; // fetch sets the boundary — never set Content-Type by hand here
    } else {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ prompt, steps: 4, ...(Number.isFinite(seed as number) ? { seed } : {}) });
    }
    let res: Response;
    try {
      res = await fetchFn(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (e) {
      throw new ProviderError('busy', null, (e as Error)?.name === 'AbortError' ? 'timeout' : 'network');
    }
    let j: Json | null = null;
    try { j = (await res.json()) as Json; } catch { j = null; }
    // a refused prompt comes back 400 with the reason in errors[0].message — the same word the other providers use
    if (!res.ok) {
      const msg = detailOf(j) ?? '';
      throw new ProviderError(dayUsed(j) ? 'credits_low' : /safety|policy|nsfw|block/i.test(msg) ? 'refused' : codeOf(res.status), res.status, msg || null);
    }
    const answer = j && j.result && typeof j.result === 'object' ? (j.result as Json) : {};
    const image = typeof answer.image === 'string' ? answer.image : '';
    if (!image) {
      const msg = detailOf(j) ?? '';
      throw new ProviderError(/safety|policy|nsfw|block/i.test(msg) ? 'refused' : 'ai_error', res.status, msg || 'no image in the answer');
    }
    return { images: [{ bytes: b64bytes(image), mime: mimeOf(image) }], credits: null };
  }

  return {
    async generate(req: GenerateReq): Promise<Out> {
      const model = CLOUDFLARE_IMAGE_MODELS.includes(req.model) ? req.model : CLOUDFLARE_IMAGE_MODELS[0];
      const n = Math.max(1, Math.min(4, req.count || 1));
      const out: Out = { images: [], credits: null };
      for (let i = 0; i < n; i++) {
        const one = await run(model, req.prompt, req.width, req.height, req.references ?? []);
        out.images.push(...one.images);
      }
      return out;
    },
    // «جرّبها على نفسك» and the product shots: one image in, the same instruction the other providers take
    async edit(req: EditReq): Promise<Out> {
      const model = CLOUDFLARE_IMAGE_MODELS.includes(req.model) ? req.model : CLOUDFLARE_IMAGE_MODELS[0];
      // flux-1-schnell is text only (its published schema takes a prompt and steps and nothing else): an edit on it used to send the
      // image and quietly drop it. Say so instead — the free engine edits on flux-2-klein-4b.
      if (CLOUDFLARE_IDS[model] === SCHNELL) throw new ProviderError('refused', null, 'flux-1-schnell is text only — pick flux-2-klein-4b to edit an image');
      const prompt = req.op === 'remove_bg' ? 'Remove the background completely; keep the product exactly as it is on a clean white background.'
        : req.op === 'upscale' ? 'Recreate this image at the highest detail and sharpness without changing anything in it.'
        : req.op === 'relight' ? 'Keep everything identical and improve the lighting: soft, natural, balanced. ' + req.prompt
        : req.prompt;
      return await run(model, prompt, 1024, 1024, [req.image]);
    },
    // the same read the card's «اختبار الاتصال» makes: the account's image catalogue — proves the account id, the token and the
    // Workers AI · Read permission in one GET, and spends no neuron
    async probe(): Promise<Json> {
      if (!ready()) throw new ProviderError('not_configured');
      const res = await fetchFn(API + '/' + account + '/ai/models/search?task=Text-to-Image&per_page=50', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) throw new ProviderError(codeOf(res.status), res.status);
      return (await res.json()) as Json;
    },
  };
}
