// track — SF-036 · the order's state without signing in: its number and its phone together, and nothing else (contract
// §3.2, §4). Ten wrong tries on one phone in a day close that phone until tomorrow — a 404 even for the right pair,
// never a 429, so the refusal says nothing about the order.
import { allowedOf } from '../../_shared/store-limits.js';

/** The number and the phone of one request, or the field that was wrong. */
function inputOf(body) {
  const number = String(body.number == null ? '' : body.number).trim();
  const phone = String(body.phone == null ? '' : body.phone).trim();
  if (!/^(IB-)?\d{1,12}$/i.test(number)) return { field: 'number' };
  if (!/^[0-9+\s()-]{6,20}$/.test(phone)) return { field: 'phone' };
  return { number, phone };
}

/** The answer of one `track`: `{ ok, track }`, or 404 when the pair does not match — or the phone tried too often. */
export async function trackAct(request, deps) {
  const input = inputOf(request.body || {});
  if (input.field) return { status: 400, error: 'bad_request', field: input.field };
  const { number, phone } = input;
  const limits = await allowedOf('track', {
    device: 'device:' + (deps.ip || '-'),
    thing: 'phone:' + phone,
    day: 'phone:' + phone,
  }, deps.take);
  if (!limits.ok) return { status: 429, error: 'too_many', wait: limits.wait };
  // ten wrong a day on one phone: after that the door is shut for the day, and even the right pair waits
  const wrong = await deps.look('track_wrong', 'phone:' + phone, 1440);
  if (wrong >= 10) return { status: 404, error: 'not_found' };
  const track = await deps.db.rpc('shop_track', { p_number: number, p_phone: phone });
  if (!track) {
    await deps.take('track_wrong', 'phone:' + phone, 1000, 1440);
    return { status: 404, error: 'not_found' };
  }
  return { status: 200, body: { ok: true, track } };
}
