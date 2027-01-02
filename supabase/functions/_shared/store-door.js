// Store door — the first line of every store function (SF-017; contract §3.2). It reads the six headers, checks the
// signature and the clock, and says which action this is. A failure is the contract's answer and one log line of three
// words: the action, the word for what went wrong, and the request's number. Nothing from the body is ever logged.
import './store-sign.js';

/** The header each part of the signature travels in. */
export const HEADERS = {
  action: 'x-store-action',
  time: 'x-store-time',
  id: 'x-store-id',
  ip: 'x-store-ip',
  session: 'x-store-session',
  device: 'x-store-device',
  sign: 'x-store-sign',
};

/** The parts of the signature as they came in the request's headers. */
export function partsOf(request) {
  const get = (name) => (request && request.headers ? request.headers.get(name) : null);
  return {
    action: get(HEADERS.action),
    time: get(HEADERS.time),
    id: get(HEADERS.id),
    ip: get(HEADERS.ip),
    session: get(HEADERS.session),
    device: get(HEADERS.device),
    sign: get(HEADERS.sign),
  };
}

/** The one line a failure writes: the action, the word, and the request's number — and nothing else. */
export const logLineOf = (parts, why) => [parts.action || '-', why, parts.id || '-'].join(' · ');

/** The second the door reads the clock at: the caller's, or the machine's. */
function nowOf(deps) {
  const millis = deps.clock ? deps.clock() : Date.now();
  return typeof deps.now === 'number' ? deps.now : Math.floor(millis / 1000);
}

/** The contract's refusal for a door that did not open. */
const refusalOf = (why, id) => ({ ok: false, status: 401, error: 'signature', why, id: id || null });

/**
 * Whether this request may come in. `deps` carries what the door may not reach for itself: the secret, the clock, the
 * body it was signed over, the action this function answers, and where the line goes.
 */
export async function doorOf(request, deps = {}) {
  const parts = partsOf(request);
  const now = nowOf(deps);
  const body = typeof deps.body === 'string' ? deps.body : '';
  const answer = await globalThis.IBStoreSign.checkOf({ ...parts, body }, deps.secret, now);
  if (!answer.ok) {
    if (deps.log) deps.log(logLineOf(parts, answer.why));
    return refusalOf(answer.why, parts.id);
  }
  if (deps.action && parts.action !== deps.action) {
    if (deps.log) deps.log(logLineOf(parts, 'not_found'));
    return { ok: false, status: 404, error: 'not_found', why: 'action', id: parts.id };
  }
  return {
    ok: true,
    id: parts.id,
    action: parts.action,
    session: parts.session || null,
    device: parts.device || null,
    ip: parts.ip,
  };
}
