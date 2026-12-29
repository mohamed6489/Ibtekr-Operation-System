// design-turnstile: the human check before a design starts (PLAN sections 6 and 14). Cloudflare's siteverify, with the token the page
// got and the network address the call came from (the address itself is never stored — the limit keeps a hash of it).
// Cloudflare's own test keys are the only ones a test uses: the secret that always passes and the one that always fails.
export const TEST_SECRET_ALWAYS = '1x0000000000000000000000000000000AA';
export const TEST_SECRET_FAILS = '2x0000000000000000000000000000000AA';
const VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Is this Turnstile token good? No secret configured → nobody passes (the caller answers 403 'off'). */
export async function turnstileOk({ secret, token, ip, fetchImpl = fetch }) {
  if (typeof secret !== 'string' || !secret.trim()) return false;
  if (typeof token !== 'string' || !/^[\w.-]{1,2048}$/.test(token)) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (typeof ip === 'string' && ip) body.set('remoteip', ip);
    const res = await fetchImpl(VERIFY, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.success === true;
  } catch {
    return false;
  }
}

/** The address a call came from, as Cloudflare or the proxy reports it — only ever hashed (PLAN section 14). */
export function clientIp(req) {
  const one = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0];
  const ip = String(one || '').trim();
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : '';
}
