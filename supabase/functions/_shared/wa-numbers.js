// WhatsApp numbers, any count, each for the customers, the makers or the team (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-wa-numbers.md;
// the team's since 5 Dec — 2026-12-05-wa-three-kinds.md): the pure part every sender shares — which channels are WhatsApp numbers, each
// Meta number's Vault secret, the default name of a number, and the number the system writes from to a customer / a maker / a member.
// No I/O; tested from node (tests/functions/wa-numbers.test.mjs) and used by cs-whatsapp, cs-wa, cs-auto-run and notify.

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** a WhatsApp channel's id: wa1 … wa99 (0214 checks the same shape) */
export const WA_RE = /^wa[1-9][0-9]?$/;
export const isWa = (id) => typeof id === 'string' && WA_RE.test(id);
/** the orders' number (wa3 — 2026-11-30-wa-orders.md) is gone (0215 — Safwat 5 Dec «شيل رقم الاوردرات»): a template still on «واتساب
 *  الأوردرات» names it and finds no number, so it sends nothing; a wa3 left with threads is a plain customers' number */
export const ORDERS = 'wa3';
/** the numbers that may sit on the QR bridge (the bridge runs these only); any other number is on Meta */
export const QR_OK = ['wa1', 'wa2'];
/** a number's three kinds (0215): the customers' · the makers' · the team's (its alerts and the members' threads) */
export const AUDIENCES = ['customers', 'vendors', 'team'];
const audOf = (a) => (a === 'vendors' || a === 'team' ? a : 'customers');
/** each Meta number's Vault secret (0214): WhatsApp 1 keeps «meta_wa», another number «meta_wa_<channel>» */
export const secretName = (channel) => (channel === 'wa1' ? 'meta_wa' : isWa(channel) ? 'meta_wa_' + channel : null);
/** the number in the id (wa12 → 12) */
export const numberOf = (id) => (isWa(id) ? Number(id.slice(2)) : NaN);
/** the default name of a number: «واتساب N · العملاء» / «· المبتكرين» / «· الفريق» (0215 cs_wa_default_name — the same words) */
export const AUD_WORD = Object.freeze({ customers: 'العملاء', vendors: 'المبتكرين', team: 'الفريق' });
export const defaultName = (id, audience) => 'واتساب ' + String(id).slice(2) + ' · ' + AUD_WORD[audOf(audience)];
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
/** the kind of a channel's conversations: a WhatsApp number's own audience (the admin sets it); Messenger / Instagram the customers' */
export const audienceOf = (row) => (isObj(row) ? audOf(row.audience) : 'customers');
/** what a number does (0283 — Safwat 22 Dec): «alerts» the alerts only · «auto» the auto-reply only · «both» (the default) · «none»
 *  neither (0285 — a customers' number left to the campaigns alone: the third job is a switch of its own, cs_channels.campaigns) */
export const USES = ['alerts', 'auto', 'both', 'none'];
export const useOf = (row) => { const u = isObj(row) ? row.uses : row; return u === 'alerts' || u === 'auto' || u === 'none' ? u : 'both'; };
/** the campaigns' job (0285): a customers' number the admin gave them; before the column — none */
export const doesCampaigns = (row) => isObj(row) && isWa(row.id) && row.campaigns === true && audienceOf(row) === 'customers';
/** does this number do this job? `use` is 'alerts' | 'auto'; anything else asks for no job and every number passes */
export const doesUse = (row, use) => (use !== 'alerts' && use !== 'auto') || useOf(row) === 'both' || useOf(row) === use;
/** the numbers of an audience that do this job, in their number's order */
const listOf = (rows, audience, use) => waRows(rows).filter((r) => audienceOf(r) === audOf(audience) && doesUse(r, use));
/** the default number of a kind the alerts go out from (settings «notif_wa» — «رقم التنبيه الافتراضي», Safwat 22 Dec;
 *  docs/superpowers/plans/2026-12-22-alert-wa-number.md decisions 13–15): { customers, vendors } → the ids as the admin saved them, null
 *  for a kind with none. Whether a number is still one of its kind, does the alerts and is linked is asked at the send (preferOf) */
export const defaultsOf = (row) => Object.fromEntries(AUDIENCES.map((a) => [a, isObj(row) && isWa(row[a]) ? row[a] : null]));
/** the numbers asked for, in their order: one id, or a list — the alert's own (0283), then its kind's default */
export const askedOf = (prefer) => (Array.isArray(prefer) ? prefer : [prefer]).filter((x) => typeof x === 'string' && x !== '');
/** the number of the asked ones that counts: the first that is one of these and linked — or, when none of the kind is linked, the first
 *  that is one of these (the message waits on it); else null: the system picks as it always did, from another number of the same kind
 *  only (decision 3) */
const preferOf = (list, prefer) => {
  const asked = askedOf(prefer).map((id) => list.find((r) => r.id === id)).filter(Boolean);
  const live = asked.find((r) => r.status === 'connected');
  if (live) return live;
  return asked.length && !list.some((r) => r.status === 'connected') ? asked[0] : null;
};
/**
 * the number the system writes from to someone of this audience with no conversation on a linked number of the kind (decision 6):
 * WhatsApp 1 for the customers / WhatsApp 2 for the makers when linked, else the first linked number of the kind; none linked → the
 * kind's home number (wa1 / wa2 — a queued row waits there, like before), or the first number of the kind. The team has no home: its
 * first linked number, else its first number (0215). A number of another kind never.
 * `opt`: { prefer } the number the alert names, or the list of what is asked in its order (the alert's own, then its kind's default) —
 * it wins over the pick and over his thread on another number of the kind (0283); { use } the job the number has to do ('alerts' | 'auto' — 0283: a number set to the other job is never picked).
 */
export function numberFor(rows, audience, opt) {
  const o = isObj(opt) ? opt : {};
  const aud = audOf(audience);
  const list = listOf(rows, aud, o.use);
  const want = preferOf(list, o.prefer);
  if (want) return want.id;
  const home = aud === 'vendors' ? 'wa2' : aud === 'team' ? null : 'wa1';
  const live = list.filter((r) => r.status === 'connected');
  const pick = live.find((r) => r.id === home) || live[0] || list.find((r) => r.id === home) || list[0] || null;
  return pick ? pick.id : null;
}
/**
 * a person's conversation the system writes on (decision 6): among his conversations on numbers of the role, the one on a linked number
 * (the latest); none there while the role has a linked number → null (the caller opens one on numberFor's number — a message never
 * waits on a number that is off when another of the role is on); no number of the role linked → his latest of them (it waits there,
 * like before 0214). convs: [{ id, channel, updated_at }]; `opt` as numberFor's — with a `prefer` that counts, only his thread on that
 * number is used (0283 decision 2: the chosen number wins over a thread on another number of the kind — a new thread is opened there).
 */
export function conversationFor(convs, rows, audience, opt) {
  const o = isObj(opt) ? opt : {};
  const aud = audOf(audience);
  const list = listOf(rows, aud, o.use);
  const byId = new Map(list.map((r) => [r.id, r]));
  const mine = (Array.isArray(convs) ? convs : []).filter((c) => isObj(c) && byId.has(c.channel))
    .sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')));
  const want = preferOf(list, o.prefer);
  if (want) return mine.find((c) => c.channel === want.id) || null;
  const live = mine.find((c) => byId.get(c.channel).status === 'connected');
  if (live) return live;
  return list.some((r) => r.status === 'connected') ? null : mine[0] || null;
}
/** the 24-hour window Meta keeps open after the person's last message (free text inside it, an approved template outside) */
export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const windowOpen = (lastInAt, nowMs) => { const t = Date.parse(String(lastInAt ?? '')); return Number.isFinite(t) && nowMs - t < WINDOW_MS; };
/** a number's daily cap: the auto-reply settings' for wa1 / wa2, the row's own for a number added later (0214) */
export const capOf = (daily, row) => {
  const d = isObj(daily) ? daily : {}; const id = isObj(row) ? row.id : row;
  if (typeof id === 'string' && Number.isFinite(Number(d[id])) && Number(d[id]) > 0) return Number(d[id]);
  const own = isObj(row) ? Number(row.cap_per_day) : NaN;
  return Number.isFinite(own) && own > 0 ? own : 250;
};
