// The saved reports sent at their time (0195 — Safwat 1 Dec [#14, #15], docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 4.1):
// a report that is «ذكي» too (`reports.send` — the time, the repeat and the days its rows take) reaches the bell of whoever it shows for —
// its maker, the company or a team — at its time. The row carries the report's id and the days it is about, never a number: the report
// itself is computed in the member's own browser, by the pages' own functions and under his own rights, when he opens it.
//
// The bell only (no e-mail / WhatsApp): a saved report is no alert rule — any member makes one for himself — so it goes by neither the
// rules' channels nor their quiet hours. One row per member per send (`entity_id` = 'smart:<report>:<day>T<time>'), gone after a week.
import '../_shared/report-send.js';
import { cairoParts } from '../_shared/mkt-publish.js';

// deno-lint-ignore no-explicit-any
type Db = any;
// deno-lint-ignore no-explicit-any
type Json = Record<string, any>;
// deno-lint-ignore no-explicit-any
const RS = (globalThis as any).IBReportSend;
const rows = (r: { data?: unknown }) => (Array.isArray(r?.data) ? r.data as Json[] : []);
const minOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const WEEK: Record<string, number> = { 'السبت': 6, 'الأحد': 0, 'الاتنين': 1, 'الإثنين': 1 }; // settings «general».week (IBSettings.weekStart)
export const SMART_KIND = 'report:smart';
const KEEP_MS = 7 * 86400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Cairo's { day, min } of an instant, or null. */
const partsOf = (iso: unknown) => { const ms = Date.parse(String(iso ?? '')); if (!Number.isFinite(ms)) return null; const c = cairoParts(ms); return { day: c.day, min: minOf(c.time) }; };

/** Who a report reaches: its maker, and the company's active members or the team's (main or extra role) — the members it shows for
 *  by default (`reports_list().mine`). */
export function audienceOf(report: Json, members: Json[]): string[] {
  const ids = new Set<string>();
  const owner = String(report.created_by ?? '');
  for (const m of members) {
    const id = String(m.id);
    if (id === owner) ids.add(id);
    else if (report.scope === 'company') ids.add(id);
    else if (report.scope === 'role' && report.role_id && [m.role_id].concat(Array.isArray(m.extra_roles) ? m.extra_roles : []).includes(report.role_id)) ids.add(id);
  }
  return [...ids];
}

export async function sendReports(db: Db, ctx: { now: string; nowMs: number; cairo: { day: string; time: string }; week?: unknown }, opts: { dry?: boolean } = {}): Promise<Json | null> {
  if (!RS) return null;
  const got = await db.from('reports').select('id, name, scope, role_id, send, last_sent, created_by, updated_at').not('send', 'is', null).limit(500);
  if (got.error) return null; // before 0195: no table, nothing to send
  const now = { day: ctx.cairo.day, min: minOf(ctx.cairo.time) };
  const due = rows(got).filter((r) => UUID.test(String(r.id)) && RS.due(r.send, now, partsOf(r.last_sent), partsOf(r.updated_at)));
  if (!due.length) return { due: 0, sent: 0 };
  if (opts.dry) return { due: due.length, sent: 0 };
  const people = await db.from('profiles').select('id, role_id, extra_roles, status').eq('status', 'active').limit(500);
  if (people.error) throw new Error('db profiles ' + (people.error.code ?? ''));
  const members = rows(people);
  const weekStart = WEEK[String(ctx.week ?? '').trim()] ?? 6;
  const hide = new Date(ctx.nowMs + KEEP_MS).toISOString();
  let sent = 0;
  for (const r of due) {
    const send = RS.clean(r.send); if (!send) continue;
    const range = RS.range(send, ctx.cairo.day, weekStart);
    const entity = 'smart:' + r.id + ':' + ctx.cairo.day + 'T' + send.at;
    const have = new Set(rows(await db.from('alerts').select('user_id').eq('kind', SMART_KIND).eq('entity_id', entity).limit(1000)).map((x) => String(x.user_id)));
    const meta: Json = { lv: 'normal', smart: r.id, period: send.period, ...(range ? { from: range.from, to: range.to } : {}) };
    const body = 'تقرير ذكي · عن ' + RS.periodName(send.period);
    const inserts = audienceOf(r, members).filter((id) => !have.has(id)).map((id) => ({ at: ctx.now, kind: SMART_KIND, title: String(r.name ?? 'تقرير').slice(0, 200), body, role_id: null, user_id: id,
      entity: null, entity_id: entity, rule_id: null, section_id: null, hide_at: hide, meta }));
    for (let i = 0; i < inserts.length; i += 500) { const { error } = await db.from('alerts').insert(inserts.slice(i, i + 500)); if (error) throw new Error('db alerts ' + (error.code ?? '')); }
    sent += inserts.length;
    // its mark: today's send is done (a member with nobody to reach — a deleted maker's team — is marked too, so it is not tried each tick)
    const up = await db.from('reports').update({ last_sent: ctx.now }).eq('id', r.id); if (up.error) throw new Error('db reports ' + (up.error.code ?? ''));
  }
  return { due: due.length, sent };
}
