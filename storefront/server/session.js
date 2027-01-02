// The session cookie of the store (SF-017; contract §3.2): one name, one shape, and a header the Worker builds itself.
// The function answers `x-store-session`: 43 characters of base64url is a new cookie, a single dash is a way out. The
// Worker reads it for the actions that may set one and never copies any other header of the function's answer.
export const COOKIE = 'sf_session';
/** The shape of a session: 32 bytes of base64url, which is 43 characters and no padding. */
export const SESSION_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/** The browser's own id: a second cookie, given on the first touch and never rotated. */
export const DEVICE = '_sf_device';

/** One cookie the browser sent, or null: a cookie that is not the right shape is not that cookie. */
function valueOf(request, name) {
  const header = (request && request.headers && request.headers.get('cookie')) || '';
  for (const one of header.split(';')) {
    const at = one.indexOf('=');
    if (at < 0) continue;
    if (one.slice(0, at).trim() !== name) continue;
    const value = one.slice(at + 1).trim();
    return SESSION_SHAPE.test(value) ? value : null;
  }
  return null;
}

/** The session the browser sent, or null. */
export const sessionOf = (request) => valueOf(request, COOKIE);

/** The browser's own id: given once on the first touch and never rotated, so a photo's claim survives a sign-in. */
export const deviceOf = (request) => valueOf(request, DEVICE);

/** What a browser id looks like: the session's shape, two years, and the shop's own host. */
export function deviceCookieOf(value, site) {
  const host = String(site || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const base = ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=63072000'];
  if (host) base.push('Domain=' + host);
  return [DEVICE + '=' + value, ...base].join('; ');
}

/** 32 random bytes as base64url: 43 characters, the shape both cookies have. */
export function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The host a cookie may be set for: the one this request came in on, because a browser refuses a cookie whose domain is
 * not the host it is on. The header is the caller's, so only the shop's own names are echoed back: the configured
 * host, anything under it, and the preview hosts the shop declares. Every other host gets the configured one.
 */
export function hostOf(request, site, previews = []) {
  const fallback = plainHostOf(site);
  const host = String((request && request.headers && request.headers.get('host')) || '')
    .split(':')[0].trim().toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return fallback;
  const ours = [fallback, ...previews.map(plainHostOf)].filter(Boolean);
  return ours.some((one) => host === one || host.endsWith('.' + one)) ? host : fallback;
}

/** A configured site or a preview host, as a bare host name. */
const plainHostOf = (site) =>
  String(site || '')
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').toLowerCase();

/** What a session cookie looks like: the shop's own host, no script, and a year. */
export function cookieOf(value, site) {
  const host = String(site || '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const base = ['Path=/', 'HttpOnly', 'Secure', 'SameSite=Lax', 'Max-Age=31536000'];
  if (host) base.push('Domain=' + host);
  return [COOKIE + '=' + value, ...base].join('; ');
}

/** The way out: the same cookie, empty, and gone now. */
export const goneOf = (site) => cookieOf('', site).replace('Max-Age=31536000', 'Max-Age=0');

/**
 * The cookie header a response carries, or null: a new session from `code_check`, a way out from `logout`, and nothing
 * from any other action whatever the function said.
 */
export function cookieFor(action, headerValue, site) {
  if (action === 'code_check' && SESSION_SHAPE.test(String(headerValue || ''))) return cookieOf(headerValue, site);
  if (action === 'logout' && headerValue === '-') return goneOf(site);
  return null;
}
