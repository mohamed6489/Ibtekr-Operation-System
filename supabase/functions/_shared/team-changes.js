// «أعضاء الفريق › تحديث» — the members' own changes (Safwat 2 Dec: «ناقص في الوضع اضافة عضو و حذف عضو و تعديل عضو و وقف عضو و تنشيط
// عضو» — docs/superpowers/plans/2026-12-02-reports-catalogue.md). Pure.
//
// The alerts' engine (notify) looks at the team every tick: it compares the members as they are now with the look before
// (sync_state «team_snapshot» — a name, a status and a fingerprint each: never a phone, an e-mail or a permission) and keeps what
// changed in a short log (sync_state «team_changes») that the rules «أعضاء الفريق › تحديث» read since their own last run. No page
// and no member writes either row, so an alert may be decided on them — the activity log is written by the members themselves.
import { hash } from './ai-changes.js';

export const TEAM_SNAP = 'team_snapshot';
export const TEAM_LOG = 'team_changes';
export const SNAP_V = 1;
export const LOG_MAX = 300;              // the log's rows kept
export const LOG_KEEP_MS = 14 * 86400000; // … and for how long (a rule that runs once a day reads a day back)
/** the states of «أعضاء الفريق › تحديث» the log feeds (= the catalogue's ids) and the words the alerts say */
export const KINDS = Object.freeze(['member_add', 'member_delete', 'member_edit', 'member_suspend', 'member_activate']);
export const KIND_WORD = Object.freeze({ member_add: 'اتضاف للفريق', member_delete: 'اتحذف من الفريق', member_edit: 'اتعدّلت بياناته', member_suspend: 'اتوقف حسابه', member_activate: 'اتفعّل حسابه' });
export const KIND_STATE = Object.freeze({ member_add: 'إضافة عضو', member_delete: 'حذف عضو', member_edit: 'تعديل عضو', member_suspend: 'وقف عضو', member_activate: 'تنشيط عضو' });

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => String(v == null ? '' : v).trim();
// what «تعديل عضو» is: the member's own record — his name, phone, e-mail, title, team, extra teams, level, manager and the rights set
// for him alone. His status is its own state («وقف» / «تنشيط»), and his two-step switch is his own setting, not an edit of him.
const printOf = (p) => hash(JSON.stringify([text(p.name), text(p.phone), text(p.email).toLowerCase(), text(p.title), text(p.role_id), arr(p.extra_roles).map(String).sort(), text(p.level) || 'employee',
  text(p.manager_id), isObj(p.custom_perms) ? Object.keys(p.custom_perms).sort().map((k) => [k, p.custom_perms[k]]) : []]));

/** The look: { v, m: { id: { n: name, s: 'active' | …, f: fingerprint } } } — null when the team could not be read. */
export function snapshotOf(profiles) {
  if (!Array.isArray(profiles)) return null;
  const m = {};
  for (const p of profiles) { if (!p || p.id == null) continue; m[String(p.id)] = { n: text(p.name).slice(0, 80) || 'عضو', s: text(p.status) || 'active', f: printOf(p) }; }
  return { v: SNAP_V, m };
}

/**
 * What changed between two looks → [{ kind, id, name }] — the first look (no snapshot, or another version of it) says nothing.
 * A member whose status and data both changed is two events: the status first.
 */
export function diff(prev, cur) {
  if (!isObj(prev) || prev.v !== SNAP_V || !isObj(prev.m) || !isObj(cur) || !isObj(cur.m)) return [];
  const out = [];
  for (const id of Object.keys(cur.m)) {
    const a = prev.m[id]; const b = cur.m[id];
    if (!a) { out.push({ kind: 'member_add', id, name: b.n }); continue; }
    const on = (x) => x.s === 'active';
    if (on(a) && !on(b)) out.push({ kind: 'member_suspend', id, name: b.n });
    else if (!on(a) && on(b)) out.push({ kind: 'member_activate', id, name: b.n });
    if (a.f !== b.f) out.push({ kind: 'member_edit', id, name: b.n });
  }
  for (const id of Object.keys(prev.m)) if (!cur.m[id]) out.push({ kind: 'member_delete', id, name: prev.m[id].n });
  return out;
}

/** The log with these events added at `now` — the rows of the last LOG_KEEP_MS only, LOG_MAX at most (the newest kept). */
export function logWith(log, events, now) {
  const at = text(now); const t0 = Date.parse(at);
  const old = arr(isObj(log) ? log.L : null).filter((x) => isObj(x) && KINDS.includes(x.k) && Number.isFinite(Date.parse(x.at)) && (!Number.isFinite(t0) || t0 - Date.parse(x.at) <= LOG_KEEP_MS));
  const add = arr(events).filter((e) => isObj(e) && KINDS.includes(e.kind)).map((e) => ({ k: e.kind, id: text(e.id), n: text(e.name).slice(0, 80) || 'عضو', at }));
  return { v: SNAP_V, L: old.concat(add).slice(-LOG_MAX) };
}

/** The log's rows of one state since a time, the oldest first → [{ kind, id, name, at }]. */
export function eventsOf(log, kind, since) {
  const t = Date.parse(text(since));
  return arr(isObj(log) ? log.L : null).filter((x) => isObj(x) && x.k === kind && (!Number.isFinite(t) || Date.parse(x.at) >= t)).map((x) => ({ kind: x.k, id: text(x.id), name: text(x.n) || 'عضو', at: text(x.at) }));
}
