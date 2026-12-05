// WhatsApp numbers on Meta, any count, each for the customers or the makers (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-wa-numbers.md):
// the pure part every sender shares — which channels are WhatsApp numbers, each Meta number's Vault secret, the default name of a
// number, and the number the system writes from to a customer / a maker. No I/O; tested from node (tests/functions/wa-numbers.test.mjs)
// and used by cs-whatsapp, cs-wa, cs-auto-run and notify.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** a WhatsApp channel's id: wa1 … wa99 (0214 checks the same shape) */
export const WA_RE = /^wa[1-9][0-9]?$/;
export const isWa = (id) => typeof id === 'string' && WA_RE.test(id);
/** the orders' number (wa3 — 2026-11-30-wa-orders.md): the customers' always, its own templates only, never the system's default */
export const ORDERS = 'wa3';
/** the numbers that may sit on the QR bridge (the bridge runs these only); any other number is on Meta */
export const QR_OK = ['wa1', 'wa2', 'wa3'];
/** each Meta number's Vault secret (0214): WhatsApp 1 keeps «meta_wa», another number «meta_wa_<channel>» */
export const secretName = (channel) => (channel === 'wa1' ? 'meta_wa' : isWa(channel) ? 'meta_wa_' + channel : null);
/** the number in the id (wa12 → 12) */
export const numberOf = (id) => (isWa(id) ? Number(id.slice(2)) : NaN);
/** the default name of a number: «واتساب N · العملاء» / «واتساب N · المبتكرين» (0214 cs_wa_default_name — the same words) */
export const defaultName = (id, audience) => 'واتساب ' + String(id).slice(2) + ' · ' + (audience === 'vendors' ? 'المبتكرين' : 'العملاء');
/** the next free id the admin's «+ رقم واتساب» takes (0214 cs_wa_number_add — the highest + 1, from wa4) */
export function nextId(ids) {
  const top = (Array.isArray(ids) ? ids : []).filter(isWa).map(numberOf).reduce((a, b) => Math.max(a, b), 3);
  return top >= 99 ? null : 'wa' + (top + 1);
}
/** the WhatsApp rows of cs_channels, in their number's order */
export const waRows = (rows) => (Array.isArray(rows) ? rows : []).filter((r) => isObj(r) && isWa(r.id)).sort((a, b) => numberOf(a.id) - numberOf(b.id));
/** a number on Meta (its own Cloud API link) — Messenger / Instagram are «meta» too, but not WhatsApp numbers */
export const isMetaWa = (row) => isObj(row) && isWa(row.id) && row.kind === 'meta';
/** a number on the QR bridge */
export const isQrWa = (row) => isObj(row) && isWa(row.id) && row.kind === 'qr';
/** the role of a channel's conversations: a WhatsApp number's own audience (the admin sets it); Messenger / Instagram the customers' */
export const audienceOf = (row) => (isObj(row) && row.audience === 'vendors' ? 'vendors' : 'customers');
/**
 * the number the system writes from to someone of this audience with no conversation on a linked number of the role (decision 6):
 * WhatsApp 1 for the customers / WhatsApp 2 for the makers when linked, else the first linked number of the role; none linked → the
 * role's home number (wa1 / wa2 — a queued row waits there, like before), or the first number of the role. The orders' number never.
 */
export function numberFor(rows, audience) {
  const aud = audience === 'vendors' ? 'vendors' : 'customers';
  const list = waRows(rows).filter((r) => r.id !== ORDERS && audienceOf(r) === aud);
  const home = aud === 'vendors' ? 'wa2' : 'wa1';
  const live = list.filter((r) => r.status === 'connected');
  const pick = live.find((r) => r.id === home) || live[0] || list.find((r) => r.id === home) || list[0] || null;
  return pick ? pick.id : null;
}
/**
 * a person's conversation the system writes on (decision 6): among his conversations on numbers of the role, the one on a linked number
 * (the latest); none there while the role has a linked number → null (the caller opens one on numberFor's number — a message never
 * waits on a number that is off when another of the role is on); no number of the role linked → his latest of them (it waits there,
 * like before 0214). convs: [{ id, channel, updated_at }]
 */
export function conversationFor(convs, rows, audience) {
  const aud = audience === 'vendors' ? 'vendors' : 'customers';
  const list = waRows(rows).filter((r) => r.id !== ORDERS && audienceOf(r) === aud);
  const byId = new Map(list.map((r) => [r.id, r]));
  const mine = (Array.isArray(convs) ? convs : []).filter((c) => isObj(c) && byId.has(c.channel))
    .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  const live = mine.find((c) => byId.get(c.channel).status === 'connected');
  if (live) return live;
  return list.some((r) => r.status === 'connected') ? null : mine[0] || null;
}
/** the 24-hour window Meta keeps open after the person's last message (free text inside it, an approved template outside) */
export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const windowOpen = (lastInAt, nowMs) => { const t = Date.parse(String(lastInAt ?? '')); return Number.isFinite(t) && nowMs - t < WINDOW_MS; };
/** a number's daily cap: the auto-reply settings' for wa1 / wa2 / wa3, the row's own for a number added later (0214) */
export const capOf = (daily, row) => {
  const d = isObj(daily) ? daily : {}; const id = isObj(row) ? row.id : row;
  if (typeof id === 'string' && Number.isFinite(Number(d[id])) && Number(d[id]) > 0) return Number(d[id]);
  const own = isObj(row) ? Number(row.cap_per_day) : NaN;
  return Number.isFinite(own) && own > 0 ? own : 250;
};
