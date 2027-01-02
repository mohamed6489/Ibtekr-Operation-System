// صورة من لينك (SF-041 §3 · بنفس فحص SF-026 §2): القايمة المسموحة بتتحقق على **كل قفزة**، مش على اللينك اللي
// اتكتب. لينك على هوست مسموح بيرد 302 على هوست ممنوع بيكسر أي فحص اتعمل قبل الـfetch — فـ`redirect: 'manual'`
// هنا، والـ`Location` بيتحل ويتراجع من أول اللوب، واللي بيتفتح هو اللي اتفحص.
import { imageHosts } from './site-image.js';

export const HOPS = 3; // أقصى عدد تحويلات
export const MAX_BYTES = 15728640; // 15 ميجا (نفس حد `shop_media.bytes`)
export const TIMEOUT_MS = 10000;

/** لينك مقبول شكله: https، من غير يوزر/بورت، وهوسته في القايمة. */
export function linkAllowed(raw, hosts) {
  if (typeof raw !== 'string' || raw.length > 2000) return false;
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  return !!(hosts && hosts.has(u.hostname.toLowerCase()));
}

const MAGIC = [
  [[0x89, 0x50, 0x4e, 0x47], 'image/png'],
  [[0xff, 0xd8, 0xff], 'image/jpeg'],
  [[0x47, 0x49, 0x46, 0x38], 'image/gif'],
];
/** أول بايتات الملف بتقول صورة — مش الاسم ولا الـcontent-type لوحدهم. */
export function looksLikeImage(bytes) {
  if (!bytes || bytes.length < 12) return false;
  for (const [sig, type] of MAGIC) if (sig.every((b, i) => bytes[i] === b)) return type;
  const ascii = (i, n) => String.fromCharCode(...bytes.slice(i, i + n));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  if (ascii(4, 4) === 'ftyp' && /^avi[fs]$/.test(ascii(8, 4))) return 'image/avif';
  return false;
}

/**
 * بيجيب الصورة من اللينك: كل قفزة بتتفحص قبل ما تتفتح، والمحتوى بيتأكد من أول بايتاته.
 * @returns {Promise<{ok: true, url: string, bytes: Uint8Array, type: string} | {ok?: false, error: string, url?: string, status?: number}>}
 */
export async function fetchPicture(
  raw,
  { fetch, hosts, hops = HOPS, maxBytes = MAX_BYTES, timeoutMs = TIMEOUT_MS } = {},
) {
  const allowed = hosts || imageHosts({});
  let url = raw;
  for (let i = 0; i <= hops; i += 1) {
    // **الفحص على العنوان اللي هيتفتح دلوقتي** — بعد أي تحويل، مش على اللي اتكتب في الشيت
    if (!linkAllowed(url, allowed)) return { error: i === 0 ? 'host_not_allowed' : 'redirect_not_allowed', url };
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeoutMs) });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { error: 'bad_redirect', url };
      try {
        url = new URL(loc, url).href;
      } catch {
        return { error: 'bad_redirect', url };
      }
      continue;
    }
    if (res.status !== 200) return { error: 'not_found', url, status: res.status };
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    if (!type.startsWith('image/')) return { error: 'not_an_image', url };
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > maxBytes) return { error: 'too_big', url };
    const sniffed = looksLikeImage(bytes);
    if (!sniffed) return { error: 'not_an_image', url };
    return { ok: true, url, bytes, type: sniffed };
  }
  return { error: 'too_many_hops', url };
}
