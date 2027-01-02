// logout — SF-019 · the session ends here, and the cookie goes with it (contract §3.2). Ending a session that is
// already gone is not an error: the page ends up signed out either way, which is what was asked for.
import { hashOf } from '../../_shared/store-code.js';

/** The answer of one `logout`: `{ ok }` and the cookie cleared by the Worker. `all` ends every session of the phone. */
export async function logoutAct(request, deps) {
  const token = request.session || '';
  const all = Boolean(request.body && request.body.all);
  if (token) await deps.db.rpc('shop_session_end', { p_token_hash: await hashOf(token), p_all: all });
  return { status: 200, body: { ok: true }, clear: true };
}
