// A refusal body is `{ error }` and nothing else (SF-025's parity run: an extra `ok: false` was 29 of its 29 mismatches).
// Every act routes its refusals through here, so a new act cannot produce another shape without going out of its way.
/**
 * @param {string} error the function's own word (`has_products`, `no_picture`, `bad_request` …)
 * @param {number} [status] 400 unless the door says otherwise
 * @returns {{ status: number, body: { error: string } }}
 */
export function fail(error, status = 400, field) {
  const body = { error: String(error || 'bad_request') };
  if (field) body.field = String(field);
  return { status, body };
}
