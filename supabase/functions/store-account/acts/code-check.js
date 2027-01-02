// code_check — SF-019 · the code a customer typed, and the session it makes (contract §3.2). One statement counts the
// try and says whether it was the right code; a right one makes a session, and the Worker builds the cookie from it.
import { allowedOf, degreesFor } from '../../_shared/store-limits.js';
import { codeHashOf, hashOf, tokenOf } from '../../_shared/store-code.js';

/** The ticket and the code as the page sent them, or the field that was wrong: neither reaches the database raw. */
function inputOf(body) {
  const ticket = String(body.ticket == null ? '' : body.ticket).trim();
  const code = String(body.code == null ? '' : body.code).trim();
  if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) return { field: 'ticket' };
  if (!/^[0-9]{6}$/.test(code)) return { field: 'code' };
  return { ticket, code };
}

/** The refusal of the limits: a human when one is asked for, a wait when the number is only spent. */
const stoppedBy = (
  limits,
) => (limits.why === 'human' ? { status: 403, error: 'human' } : { status: 429, error: 'too_many', wait: limits.wait });

/** The answer of one `code_check`: `{ ok, me }` and the session, or the word that stopped it. */
export async function codeCheckAct(request, deps) {
  const body = request.body || {};
  const input = inputOf(body);
  if (input.field) return { status: 400, error: 'bad_request', field: input.field };
  const { ticket, code } = input;
  const limits = await allowedOf('code_check', degreesFor({ ip: deps.ip, human: body.human }), deps.take);
  if (!limits.ok) return stoppedBy(limits);
  const ticketHash = await hashOf(ticket);
  const row = await deps.db.rpc('shop_code_row', { p_ticket_hash: ticketHash });
  if (!row) return { status: 409, error: 'code_old' };
  // عشرة غلط في اليوم على نفس التليفون: بعدها كل محاولة بـ human، من غير ما الرقم يتقفل
  const wrong = await deps.look('code_wrong', 'phone:' + row.phone, 1440);
  if (wrong >= 10 && !body.human) return { status: 403, error: 'human' };
  const taken = await deps.db.rpc('shop_code_take', {
    p_ticket_hash: ticketHash,
    p_code_hash: await codeHashOf(deps.code, row.id, code),
  });
  if (!taken) return { status: 409, error: 'code_old' };
  if (!taken.ok) {
    await deps.take('code_wrong', 'phone:' + row.phone, 1000, 1440);
    return { status: 400, error: 'code_wrong' };
  }
  // صح: جلسة جديدة، والتوكن بيتقري من الهيدر اللي الـ Worker بيبني منه الكوكي
  const token = tokenOf();
  const session = await deps.db.rpc('shop_session_new', {
    p: { token_hash: await hashOf(token), phone: taken.phone, phone_tag: taken.phone_tag },
  });
  if (!session) return { status: 500, error: 'failed' };
  return { status: 200, body: { ok: true, me: { phone: taken.phone } }, session: token };
}
