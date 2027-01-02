// The shop's own door to its functions, for the actions a page may reach without a session (SF-037 §2: `design_take`, the way back
// from the design page). The signature is the store door's own line (`STORE_DOOR_SECRET`, contract §3.2), written here and checked
// by the function; the action is this file's, never a header the browser sent, so a page cannot name an action it was not given.
import { answerOf, bodyOf, failOf, fromShop, jsonOf, sendOf } from './api.js';

/** The actions a page may reach through this door: the ones that need no session and write nothing of the customer's own. */
export const PAGE_ACTIONS = new Set(['design_take']);

/** The function's own address, from the settings the Worker was given. No address, no call. */
export function fnUrl(env, fn) {
  const base = String((env && (env.FUNCTIONS_URL || env.SUPABASE_URL)) || '').replace(/\/+$/, '');
  return base ? `${base}/functions/v1/${fn}` : '';
}

/** The caller's address as the edge sees it: Cloudflare's header first, and nothing invented when it is not there. */
const ipOf = (request) => String((request.headers.get('cf-connecting-ip') || '').split(',')[0] || '').trim();

/**
 * One signed call to the checkout function, and its answer as the browser gets it. The refusals are the shop's own and happen
 * before anything is signed: another origin, a body that is not JSON, a body too big, an action the page may not name, or a
 * Worker with no secret or no address to call. A function that does not answer is `busy`, never a broken page.
 */
export async function signedAnswer(request, action, env, url) {
  if (request.method !== 'POST') return failOf(405, 'method');
  if (!PAGE_ACTIONS.has(action)) return failOf(404, 'not_found');
  const site = (env && env.SITE_URL) || url.origin;
  if (!fromShop(request, site)) return failOf(403, 'origin');
  if (!jsonOf(request)) return failOf(415, 'type');
  const body = await bodyOf(request);
  if (!body.ok) return failOf(413, 'too_big');
  const target = fnUrl(env, 'store-checkout');
  if (!target || !(env && env.STORE_DOOR_SECRET)) return failOf(503, 'busy');
  const deps = {
    secret: env.STORE_DOOR_SECRET,
    site,
    url: target,
    fetch: (...args) => fetch(...args),
    id: () => crypto.randomUUID(),
    ipKey: ipOf,
  };
  return sendOf(request, { action, body: body.text }, deps);
}

export { answerOf };
