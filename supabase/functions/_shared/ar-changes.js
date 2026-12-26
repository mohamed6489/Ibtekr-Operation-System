// «الرد الآلي › تحديث» — what changed in the auto-reply's own setup (Safwat 6 Dec — docs/superpowers/plans/2026-12-06-autoreply-alerts.md).
// Pure.
//
// The alerts' engine (notify) looks at the auto-reply every tick: its replies, inquiries and requests (ar_items — each one's name, a
// fingerprint of its name and spec, and whether it is on; never its text — its place on the page and its order are no change) and the
// switch (settings «ar» — on for anybody: arLiveOf), against the look before (sync_state «ar_snapshot»); what changed goes in a short log (sync_state
// «ar_changes») that the rules «الرد الآلي › تحديث» read since their own last run. No page and no member writes either row — the
// activity log is written by the members themselves, so an alert is never decided on it.
import { hash } from './ai-changes.js';

export const AR_SNAP = 'ar_snapshot';
export const AR_LOG = 'ar_changes';
export const SNAP_V = 1;
export const LOG_MAX = 300;               // the log's rows kept
export const LOG_KEEP_MS = 14 * 86400000; // … and for how long (a rule that runs once a day reads a day back)
export const GROUP_MAX = 5;               // more of one kind and audience in one look (a default changed in the settings) = one row counting them
/** the states of «الرد الآلي › تحديث» the log feeds (= the catalogue's ids) */
export const KINDS = Object.freeze(['item_add', 'item_edit', 'item_delete', 'item_on', 'item_off', 'live_on', 'live_off']);
const ITEM = { reply: 'رد', ask: 'استفسار', req: 'طلب' };
const TO = { customers: 'للعملاء', makers: 'للمبتكرين', team: 'للفريق' };
const DID = { item_add: 'اتضاف', item_edit: 'اتعدّل', item_delete: 'اتمسح', item_on: 'اشتغل', item_off: 'اتقفل' };
const DID_MANY = { item_add: 'اتضافوا', item_edit: 'اتعدّلوا', item_delete: 'اتمسحوا', item_on: 'اشتغلوا', item_off: 'اتقفلوا' };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => String(v == null ? '' : v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
const stable = (v) => (Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : isObj(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
const audOf = (a) => (a === 'makers' || a === 'team' ? a : 'customers');
const kindOf = (k) => (k === 'ask' || k === 'req' ? k : 'reply');

/**
 * The switch as the alerts read it: on for anybody — everybody (`live`) or some of the three (`liveFor`). `live` alone read «off» all
 * through the makers' trial (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 4): «اشتغل» = it answers
 * somebody now, «اتقفل» = nobody. One of the three turned on or off while another stays on is no change of it.
 */
export const arLiveOf = (s) => isObj(s) && (s.live === true || arr(s.liveFor).some((a) => a === 'customers' || a === 'makers' || a === 'team'));

/**
 * The look: { v, live: 0 | 1 | null, i: { id: { n: name, k: reply | ask | req, a: customers | makers | team, on: 0 | 1, f: fingerprint } } }.
 * c: 1 = Claude added it from a customer's question and nobody looked at it yet (2026-12-23-autoreply-customers.md decision 25).
 * items = the ar_items rows; live = the «ar» settings row's switch (undefined = the row was not read — the switch is not compared).
 * null when the replies could not be read (nothing is compared then — a table not read is not «deleted»).
 */
export function snapshotOf(items, live) {
  if (!Array.isArray(items)) return null;
  const i = {};
  for (const x of items) {
    if (!x || x.id == null) continue;
    const { ok, ...spec } = isObj(x.spec) ? x.spec : {}; // («تمام» on a reply Claude added changes nothing of it)
    i[String(x.id)] = { n: text(x.name).slice(0, 80) || 'رد', k: kindOf(x.kind), a: audOf(x.aud), on: x.active === false ? 0 : 1, f: hash(stable([text(x.name), spec])), ...(spec.by === 'claude' && ok !== true ? { c: 1 } : {}) };
  }
  return { v: SNAP_V, live: live === undefined ? null : live ? 1 : 0, i };
}

/** What changed between two looks → [{ kind, id, name, t: reply | ask | req, a: the audience }] — the first look says nothing. */
export function diff(prev, cur) {
  if (!isObj(prev) || prev.v !== SNAP_V || !isObj(prev.i) || !isObj(cur) || !isObj(cur.i)) return [];
  const out = []; const one = (kind, id, x) => out.push({ kind, id, name: x.n, t: x.k, a: x.a, ...(kind === 'item_add' && x.c ? { by: 'claude' } : {}) });
  for (const id of Object.keys(cur.i)) {
    const a = prev.i[id]; const b = cur.i[id];
    if (!a) { one('item_add', id, b); continue; }
    if (a.on !== b.on) one(b.on ? 'item_on' : 'item_off', id, b);
    if (a.f !== b.f) one('item_edit', id, b);
  }
  for (const id of Object.keys(prev.i)) if (!cur.i[id]) one('item_delete', id, prev.i[id]);
  if ((prev.live === 0 || prev.live === 1) && (cur.live === 0 || cur.live === 1) && prev.live !== cur.live) out.push({ kind: cur.live ? 'live_on' : 'live_off', id: 'live', name: 'الرد الآلي', t: null, a: null });
  return out;
}

/** The log with these events added at `now` — more than GROUP_MAX of one kind and audience = one row with their count; the rows of the
 *  last LOG_KEEP_MS only, LOG_MAX at most (the newest kept). */
export function logWith(log, events, now) {
  const at = text(now); const t0 = Date.parse(at);
  const old = arr(isObj(log) ? log.L : null).filter((x) => isObj(x) && KINDS.includes(x.k) && Number.isFinite(Date.parse(x.at)) && (!Number.isFinite(t0) || t0 - Date.parse(x.at) <= LOG_KEEP_MS));
  const groups = new Map();
  for (const e of arr(events)) { if (!isObj(e) || !KINDS.includes(e.kind)) continue; const k = e.kind + '|' + (e.a || ''); const l = groups.get(k) || []; l.push(e); groups.set(k, l); }
  const add = [];
  for (const l of groups.values()) {
    if (l.length <= GROUP_MAX) { for (const e of l) add.push({ k: e.kind, id: text(e.id), n: text(e.name).slice(0, 80) || 'رد', t: e.t || null, a: e.a || null, ...(e.by === 'claude' ? { b: 1 } : {}), at }); continue; }
    add.push({ k: l[0].kind, id: 'many', n: text(l[0].name).slice(0, 80) || 'رد', t: null, a: l[0].a || null, c: l.length, at });
  }
  return { v: SNAP_V, L: old.concat(add).slice(-LOG_MAX) };
}

/** The log's rows of one state since a time, the oldest first → [{ kind, id, name, t, a, c, at }]. */
export function eventsOf(log, kind, since) {
  const t = Date.parse(text(since));
  return arr(isObj(log) ? log.L : null).filter((x) => isObj(x) && x.k === kind && (!Number.isFinite(t) || Date.parse(x.at) >= t))
    .map((x) => ({ kind: x.k, id: text(x.id), name: text(x.n) || 'رد', t: x.t || null, a: x.a || null, c: Number(x.c) > 0 ? Number(x.c) : 0, ...(x.b ? { by: 'claude' } : {}), at: text(x.at) }));
}

/** The alert's line of a logged change: «استفسار «كل العملاء» للفريق اتضاف» · «12 رد واستفسار وطلب للعملاء اتعدّلوا مرة واحدة» · «الرد الآلي اشتغل». */
export function lineOf(e) {
  if (!e) return '';
  if (e.kind === 'live_on') return 'الرد الآلي اشتغل — الرسايل بقت بتتبعت للناس';
  if (e.kind === 'live_off') return 'الرد الآلي اتقفل — مفيش رسايل بتتبعت لحد';
  const to = TO[e.a] ? ' ' + TO[e.a] : '';
  if (e.c > 0) return e.c + ' رد واستفسار وطلب' + to + ' ' + (DID_MANY[e.kind] || '') + ' مرة واحدة — منهم «' + e.name + '»';
  if (e.by === 'claude') return (ITEM[e.t] || 'رد') + ' «' + e.name + '»' + to + ' ضافه Claude من كلامنا — راجعه في «السيستم اتعلّم»';
  return (ITEM[e.t] || 'رد') + ' «' + e.name + '»' + to + ' ' + (DID[e.kind] || '');
}
/** The page an update opens: the audience's tab, the master switch its settings. */
export const linkOf = (e) => (e && (e.kind === 'live_on' || e.kind === 'live_off') ? 'settings-autoreply' : 'autoreply-' + audOf(e && e.a));
