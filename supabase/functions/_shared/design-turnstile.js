// Turnstile for the design door, and for the store door after it (SF-017; contract §3.2). The design's own call keeps
// working exactly as it was; what is new is that a solution made for one form cannot be spent on another: the action and
// the hostname the answer carries must be the ones this request asked for. An answer without either is refused here.
export const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
// Cloudflare's own test keys, the only ones a test uses: the secret that always passes and the one that always fails.
export const TEST_SECRET_ALWAYS = '1x0000000000000000000000000000000AA';
export const TEST_SECRET_FAILS = '2x0000000000000000000000000000000AA';

/** What the shop asks for: this action, this host, and the secret that is only on the server. A field nobody asked for is
 * left out rather than sent as the word «undefined»: an empty address or a door that wants no particular action says
 * nothing about it. */
export const askOf = (secret, token, { action, hostname, ip } = {}) => {
  const ask = { secret, response: token };
  if (action) ask.action = action;
  if (hostname) ask.hostname = hostname;
  if (ip) ask.remoteip = ip;
  return ask;
};

/**
 * The caller as the edge sees it (SF-037: `design/index.ts` imported this and it was not here, so the function could not
 * load at all). Cloudflare's own header first; else the last hop of `x-forwarded-for`, the one the proxy appended, because
 * the leftmost entries are whatever the client chose to write. '' when there is no address, so a door can tell «none» from
 * an address instead of counting a made-up one.
 */
export function clientIp(req) {
  const cf = (req?.headers?.get('cf-connecting-ip') ?? '').trim();
  if (cf) return cf;
  const hops = (req?.headers?.get('x-forwarded-for') ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return hops.length ? hops[hops.length - 1] : '';
}

/** Whether the answer is for this form: `success`, the same action, and the same host. */
export function answerOk(answer, want = {}) {
  if (!answer || answer.success !== true) return false;
  if (want.action && answer.action !== want.action) return false;
  if (want.hostname && answer.hostname !== want.hostname) return false;
  return true;
}

/**
 * Asks Cloudflare about one token, once. `fetchIt` is the door's own fetch, so the function in a test never reaches the
 * network. A token that is empty, or a secret that is not there, is refused without asking anybody.
 */
export async function turnstileOk(ask = {}, fetchIt) {
  const { secret, token, action, hostname, ip, fetchImpl } = ask;
  if (!secret || !token) return false;
  const go = fetchIt ?? fetchImpl ?? fetch;
  const response = await go(TURNSTILE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(askOf(secret, token, { action, hostname, ip })).toString(),
  });
  const answer = await response.json().catch(() => null);
  return answerOk(answer, { action, hostname });
}
