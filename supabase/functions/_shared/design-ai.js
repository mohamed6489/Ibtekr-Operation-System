// design-ai: «شوفه بالذكاء الاصطناعي» — the customer's design as a photograph, on Cloudflare Workers AI's free allowance (decision 58).
// FLUX.2 [klein] 4B takes the picture of the design on its product and gives it back in a real place. The free day is 10,000 neurons and
// one picture is about 110 (4 tiles out at 26.05, one in at 5.37), so DAY stays under what is free: past it a paid plan would be charged.
// Cloudflare's page of the model says «zero data retention», and nothing is kept here either: the picture goes to the page and nowhere else.
import { sniffImage } from './design-image.js';

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
export const MAX = 3;       // for one design
export const DAY = 85;      // for everybody, in a UTC day (Cloudflare's own)
export const PER_NET = 9;   // from one network, in a day
export const TRIES = 8;     // asked for by one design in a day, the ones that failed too: a try given back to the three is not given back here
const IN_BYTES = 80_000, OUT_BYTES = 6 * 1024 * 1024, WAIT = 45_000;

/** Is it linked? Both keys are Supabase secrets of the function: the account's number, and a token that may run Workers AI only. */
export const aiOn = (env) => /^[0-9a-f]{32}$/i.test(String(env.CF_AI_ACCOUNT ?? '').trim()) && String(env.CF_AI_TOKEN ?? '').trim().length > 20;

/** The network a call came from: an IPv6 customer holds a whole /64 of addresses, so that is what is counted. */
export function netOf(ip) {
  const s = String(ip ?? '').toLowerCase(); if (!s) return 'unknown'; if (!s.includes(':')) return s;
  if (s.includes('.')) return s.slice(s.lastIndexOf(':') + 1);
  const [a, b] = s.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : [], all = b === undefined ? l : [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r];
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

const bytesOf = (b64) => { try { return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return null; } };

/** The page's own small picture: a JPEG under 512 each way (the model's limit), or null. */
export function picIn(v) {
  const m = typeof v === 'string' && v.length <= IN_BYTES * 1.4 ? /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(v) : null, bytes = m && bytesOf(m[1]);
  if (!bytes || bytes.length > IN_BYTES) return null;
  const is = sniffImage(bytes);
  return is && is.mime === 'image/jpeg' && is.w >= 64 && is.h >= 64 && is.w < 512 && is.h < 512 ? { bytes, w: is.w, h: is.h } : null;
}

/** 1024 on the long side, in sixteens. */
export function sizeOf({ w, h }) {
  const k = 1024 / Math.max(w, h), of = (n) => Math.max(256, Math.min(1024, Math.round(n * k / 16) * 16));
  return { width: of(w), height: of(h) };
}

/** What is asked for. The product's name is the store's, never the customer's words: those are in the picture. */
export function promptOf(name) {
  const what = String(name ?? '').replace(/<[^>]*>/g, ' ').replace(/[^\p{L}\p{N} ,.'&-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
  return `Realistic photograph of the product in image 0${what ? ` (${what})` : ''}, standing in a warm home setting with soft natural daylight and a softly blurred background. `
    + 'Keep the product, its shape, its colours and everything printed on it exactly as in image 0: same drawing, same photos, same letters in the same places. '
    + 'Do not add any text, logo, watermark, person or second product.';
}

/** One picture. → { ok, image } with image a data: address, or { ok: false, why } — 'day' the free day is over, 'ai' anything else. */
export async function makePicture({ env, pic, name, fetchImpl = fetch }) {
  const form = new FormData(), { width, height } = sizeOf(pic);
  form.set('prompt', promptOf(name)); form.set('width', String(width)); form.set('height', String(height));
  form.set('input_image_0', new Blob([pic.bytes], { type: 'image/jpeg' }), 'design.jpg');
  try {
    const res = await fetchImpl(`https://api.cloudflare.com/client/v4/accounts/${env.CF_AI_ACCOUNT.trim()}/ai/run/${MODEL}`,
      { method: 'POST', headers: { Authorization: 'Bearer ' + env.CF_AI_TOKEN.trim() }, body: form, signal: AbortSignal.timeout(WAIT) });
    const text = await res.text();
    if (!res.ok) return { ok: false, why: res.status === 429 || /neuron|allocation/i.test(text) ? 'day' : 'ai', status: res.status };
    const raw = text.length < OUT_BYTES * 1.4 ? JSON.parse(text)?.result?.image : null, bytes = typeof raw === 'string' ? bytesOf(raw) : null, is = bytes && sniffImage(bytes);
    return is ? { ok: true, image: `data:${is.mime};base64,${raw}` } : { ok: false, why: 'ai', status: res.status };
  } catch {
    return { ok: false, why: 'ai', status: 0 };
  }
}
