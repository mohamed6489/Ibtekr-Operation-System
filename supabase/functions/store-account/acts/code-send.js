// code_send — SF-019 · a code on its way, and one answer for every number (contract §3.2, §3.3 and §4). The order is
// the limits, then the row: the same bytes and the same shape whether the number is new, has orders, or is blocked.
// Nothing here says which of those it is — `say` is about the shop, never about the person.
import { allowedOf, degreesFor } from '../../_shared/store-limits.js';
import {
  CODE_MINUTES,
  codeHashOf,
  codeOf,
  hashOf,
  sealOf,
  tagOf,
  ticketOf,
  wordHashOf,
  wordOf,
} from '../../_shared/store-code.js';

/** What the limits said, as the answer's own words: a human, a wait, or the shop's `ask_us`. */
function stoppedBy(limits) {
  if (limits.ok) return null;
  if (limits.why === 'human') return { status: 403, error: 'human' };
  const wait = limits.wait || null;
  return { status: 200, body: { ok: true, ticket: null, word: null, wait, say: limits.say || null } };
}

/**
 * The row a code lives in: its own id made here, a ticket for this device, the code hashed and sealed on that id,
 * and the word for the way back. The id comes from here because the hash and the seal are both keyed by it.
 */
async function rowOf(phone, lang, deps, state = 'waiting') {
  const ticket = ticketOf();
  const code = codeOf();
  const word = wordOf();
  const id = crypto.randomUUID();
  const made = await deps.db.rpc('shop_code_new', {
    p: {
      id,
      ticket_hash: await hashOf(ticket),
      word_hash: await wordHashOf(deps.code, word),
      phone,
      phone_tag: phone ? await tagOf(deps.phone, phone) : null,
      code_hash: await codeHashOf(deps.code, id, code),
      sealed: await sealOf(deps.seal, id, code),
      lang,
      minutes: CODE_MINUTES,
      state,
    },
  });
  return made ? { ticket, word, id } : null;
}

/** Whether the shop is live, and the line a code would leave on: `live` false is the trial copy, no line is `down`. */
async function lineOf(deps) {
  const live = await deps.db.rpc('shop_live', {});
  if (!live) return { live: false, line: null };
  return { live: true, line: (await deps.db.rpc('shop_code_number', {})) || null };
}

/** The five keys, whatever happened: the page reads one shape and nothing else. */
function answerOf(ticket, word, wait, say) {
  return { status: 200, body: { ok: true, ticket, word, wait, say } };
}

/** The language of one request: the two the shop writes in, and Arabic when it says neither. */
const langOf = (body) => (body.lang === 'en' ? 'en' : 'ar');

/** The phone and the language of one request, or the field that was wrong. */
function inputOf(body) {
  const phone = String(body.phone == null ? '' : body.phone).trim();
  if (!phone) return { field: 'phone' };
  return { phone, lang: langOf(body) };
}

/** The answer of one `code_send`: five keys, the same for every number. */
export async function codeSendAct(request, deps) {
  const body = request.body || {};
  const input = inputOf(body);
  if (input.field) return { status: 400, error: 'bad_request', field: input.field };
  const { phone, lang } = input;
  const degrees = degreesFor({ ip: deps.ip, human: body.human, thing: 'phone:' + phone });
  const stopped = stoppedBy(await allowedOf('code_send', degrees, deps.take));
  if (stopped) return stopped;
  const state = await lineOf(deps);
  // a live shop with no line says so, and nothing is written: the page offers the order's own tracking instead
  if (state.live && !state.line) return answerOf(null, null, null, 'down');
  // the trial copy sends nothing: the row is `trial`, so the codes' loop never claims it, and the code never comes back
  const rowState = state.live ? 'waiting' : 'trial';
  const row = await rowOf(phone, lang, deps, rowState);
  if (!row) return answerOf(null, null, null, 'ask_us');
  return answerOf(row.ticket, row.word, null, null);
}
