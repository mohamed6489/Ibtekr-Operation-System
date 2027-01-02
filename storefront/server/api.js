// The writing door of the Worker (SF-017; contract §3.2): six checks in order, then the signed call to the function,
// then a response built from nothing the function sent. A browser gets the shop's own headers and a session cookie only
// when the action may set one; no header of the function's own answer reaches it.
import '../lib/store-sign.js';
import { cookieFor, deviceCookieOf, deviceOf, hostOf, newId } from './session.js';

/** The actions the Worker sends on: an action that is not here is a 404 before anything else happens. */
export const ACTIONS = new Set([
  'quote',
  'place',
  'thanks',
  'code_send',
  'code_check',
  'me',
  'logout',
  'orders',
  'order',
  'address_save',
  'address_drop',
  'track',
  'photo_start',
  'photo_done',
  'photo_drop',
  'photos',
  'my_photos',
  'design_take',
  'form',
]);

/** The most a body may be, in bytes, counted as it arrives. */
export const MOST_BODY = 32 * 1024;

/** The actions whose answer may carry a session cookie: a code checked, and a way out. */
export const SESSION_ACTIONS = new Set(['code_check', 'logout']);

/** A response built from scratch: four headers, and a cookie when one was asked for. */
export function answerOf(status, body, cookie) {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  if (cookie) headers.set('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
}

/** The contract's refusal: one shape, everywhere. */
export const failOf = (status, error, extra = {}) => answerOf(status, { ok: false, error, ...extra });

/** Whether the request came from the shop itself: the exact origin, or the browser saying it is the same site. */
export function fromShop(request, site) {
  const origin = request.headers.get('origin');
  if (origin === site) return true;
  // an origin that is there and is not the shop is refused, and so is the browser's word for "no origin at all"
  if (origin) return false;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

/** Whether the body is the JSON the door takes, whatever comes after the type. */
export const jsonOf = (request) =>
  (request.headers.get('content-type') || '')
    .split(';')[0].trim().toLowerCase() === 'application/json';

/** The body as text, counted as it arrives: a length header that lies does not get past the limit. */
export async function bodyOf(request, limit = MOST_BODY) {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > limit) return { ok: false, why: 'too_big' };
  if (!request.body) return { ok: true, text: '' };
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return { ok: false, why: 'too_big' };
    }
    parts.push(value);
  }
  return { ok: true, text: Buffer.concat(parts.map((one) => Buffer.from(one))).toString('utf8') };
}

/** The headers of the signed call: the action, the clock, the number, the address, the session, the browser's id, and
 *  the signature over them. */
const headersFor = ({ action, time, id, ip, session, device, sign }) => ({
  'content-type': 'application/json',
  'x-store-action': action,
  'x-store-time': String(time),
  'x-store-id': id,
  'x-store-ip': ip,
  'x-store-session': session,
  'x-store-device': device,
  'x-store-sign': sign,
});

/** The signed call to the function: the headers of the contract, and twenty seconds to answer. */
export const signedOf = async (action, body, deps) =>
  globalThis.IBStoreSign.signOf(deps.secret, {
    time: deps.time,
    id: deps.id,
    action,
    ip: deps.ip,
    session: deps.session,
    device: deps.device,
    body,
  });

/** The six checks, in the contract's order: the first one that fails is the answer. */
export async function checksOf(request, deps) {
  if (request.method !== 'POST') return { status: 405, error: 'method' };
  if (!fromShop(request, deps.site)) return { status: 403, error: 'origin' };
  if (!jsonOf(request)) return { status: 415, error: 'type' };
  const body = await bodyOf(request, deps.limit || MOST_BODY);
  if (!body.ok) return { status: 413, error: 'too_big' };
  const action = request.headers.get('x-store-action');
  if (!ACTIONS.has(action)) return { status: 404, error: 'not_found' };
  return { action, body: body.text };
}

/** How long the function is given before the answer is `busy`. */
export const MOST_WAIT = 20;

/**
 * The signed call and the answer that goes back to the browser. The function's own headers are read for one thing only:
 * `x-store-session`, and only for the actions that may set a cookie. Everything the browser sees is built here.
 */
/** The seconds the Worker signs with: the door's own clock in a test, and the wall clock in the shop. */
const secondsOf = (deps) => Math.floor((deps.clock ? deps.clock() : Date.now()) / 1000);

/**
 * A session for a visitor who has none yet. A photo's claim is checked against the session it was uploaded under, so a
 * guest who uploads before signing in needs one at that moment — without it the claim would be refused at the checkout.
 * The answer carries the cookie, and every later request brings it back.
 */
/**
 * The browser's own id, not a session: given on the first touch, never rotated, and untouched by signing in. The cookie
 * goes back only when the browser had none.
 */
function deviceOfRequest(request, deps) {
  const held = deps.deviceOf ? deps.deviceOf(request) : deviceOf(request);
  const device = held || newId();
  return { device, cookie: held ? null : deviceCookieOf(device, deps.site) };
}

/** The signed call to the function, or null when it never answered: a timeout and a dead door read the same. */
async function callOf(deps, headers, body) {
  try {
    return await deps.fetch(deps.url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(MOST_WAIT * 1000),
    });
  } catch (error) {
    return null;
  }
}

/** Who is asking, as the signed call says it: the address, the request's number, the clock, the session, the host the
 *  browser is on, and the browser's own id (with the cookie to give back when it had none). */
function whoOf(request, deps) {
  const host = hostOf(request, deps.site, deps.previews || []);
  const { device, cookie } = deviceOfRequest(request, { ...deps, site: host });
  return {
    ip: deps.ipKey ? deps.ipKey(request) : '-',
    id: deps.id ? deps.id() : crypto.randomUUID(),
    time: secondsOf(deps),
    session: (deps.sessionOf ? deps.sessionOf(request) : null) || '',
    host,
    device,
    deviceCookie: cookie,
  };
}

/** The signed call and the answer the browser gets: the shop's four headers, and a cookie only where one may be set. */
export async function sendOf(request, checks, deps) {
  const { ip, id, time, session, host, device, deviceCookie } = whoOf(request, deps);
  const signed = { secret: deps.secret, time, id, ip, session, device };
  const sign = await signedOf(checks.action, checks.body, signed);
  const headers = headersFor({ action: checks.action, time, id, ip, session: session || '', device, sign });
  const answer = await callOf(deps, headers, checks.body);
  if (!answer) return failOf(503, 'busy', { id });
  const cookie = cookieFor(checks.action, answer.headers.get('x-store-session'), host) || deviceCookie;
  let body = null;
  try {
    body = await answer.json();
  } catch (error) {
    body = null;
  }
  return answerOf(answer.status, body || { ok: false, error: 'failed', id }, cookie);
}
