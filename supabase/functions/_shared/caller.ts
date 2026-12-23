// The caller of a public Edge Function (no sign-in) for a request limit — the «تخيّل» page (imagine) and the shopper's room picture
// (ai-images imagine_shop). Only ever hashed (rateTag in _shared/imagine.js); the address itself is never stored.
// the caller as the platform sees it: Cloudflare's own header first, else the last x-forwarded-for entry (the one the proxy appended —
// the client writes the leftmost ones). Normalised before the hash (security review): IPv4 as is (an IPv4-mapped IPv6 back to IPv4),
// IPv6 by its /64 prefix — one host cannot rotate addresses inside its own block. Anything that does not parse = 'unknown'.
const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
function v4(a: string): string | null { const m = V4.exec(a); return m && m.slice(1).every((x) => Number(x) <= 255) ? m.slice(1).map(Number).join('.') : null; }
function v6prefix(a: string): string | null {
  const s = a.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!/^[0-9a-f:.]+$/.test(s) || (s.match(/::/g) || []).length > 1) return null;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s); if (mapped) return v4(mapped[1]);
  const [head, tail] = s.includes('::') ? s.split('::') : [s, null];
  const hs = head ? head.split(':') : []; const ts = tail ? tail.split(':') : [];
  const groups = tail === null ? hs : [...hs, ...Array(8 - hs.length - ts.length).fill('0'), ...ts];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.slice(0, 4).map((g) => g.padStart(4, '0')).join(':') + '::/64';
}
export function ipKey(raw: string): string | null { const a = String(raw ?? '').trim(); return a ? (v4(a) ?? (a.includes(':') ? v6prefix(a) : null)) : null; }
export function callerOf(req: Request): string {
  const cf = ipKey(req.headers.get('cf-connecting-ip') ?? '');
  if (cf) return cf;
  const parts = (req.headers.get('x-forwarded-for') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return (parts.length && ipKey(parts[parts.length - 1])) || 'unknown';
}
