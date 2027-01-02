// The shape every store function shares (SF-019; contract §11): the door on the raw body, a table of actions, and one
// answer. Each function keeps its own ACTS and its own handle.js, so what a function does stays readable in its folder.
import { doorOf } from './store-door.js';

/** An action's answer as the contract's body: the action wrote one, or named the word that stopped it. */
export const bodyOf = (answer) =>
  answer.body || {
    ok: false,
    error: answer.error,
    ...(answer.field ? { field: answer.field } : {}),
    ...(answer.wait ? { wait: answer.wait } : {}),
  };

/** The body of a request, or null when it is not JSON: null never reaches an action. */
export async function bodyIn(request) {
  const raw = await request.text();
  try {
    return { raw, body: raw ? JSON.parse(raw) : {} };
  } catch (error) {
    return { raw, body: null };
  }
}

/** The refusal of a request that never got as far as an action: the door's word, or a body that would not parse. */
const refused = (door, body, id) => {
  if (!door.ok) return { status: door.status, body: { ok: false, error: door.error, id } };
  if (body === null) return { status: 400, body: { ok: false, error: 'bad_request', field: 'body', id } };
  return null;
};

/**
 * One request in, one answer out: `{ status, body, session, cookie }`. The door runs first, on the raw body, so an
 * unsigned request never reaches an action, and an action never reads a body the signature did not cover.
 */
export async function runActs(acts, request, deps) {
  const { raw, body } = await bodyIn(request);
  const door = await doorOf(request, { secret: deps.secret, now: deps.now, body: raw, log: deps.log });
  const stop = refused(door, body, door.id);
  if (stop) return { ...stop, session: null, cookie: null };
  const act = acts[door.action];
  if (!act) {
    return { status: 404, body: { ok: false, error: 'not_found', id: door.id }, session: null, cookie: null };
  }
  const asked = { body, action: door.action, session: door.session, device: door.device, ip: door.ip };
  const answer = await act(asked, { ...deps, ip: door.ip });
  // the request's number, unless the act answers with an id of its own (a photo's row, contract §3.2)
  const said = bodyOf(answer);
  if (!('id' in said)) said.id = door.id;
  return {
    status: answer.status,
    body: said,
    session: answer.session || null,
    cookie: answer.clear ? '-' : answer.cookie || null,
  };
}
