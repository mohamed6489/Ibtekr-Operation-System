// The database backup's decisions (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 2, 3 and 5) — pure, so `npm test`
// covers them; tools/backup/backup.sh calls this file for each one:
//   node plan.mjs day                      → today's date in Cairo (YYYY-MM-DD)
//   node plan.mjs kind [day] [asked]       → daily | weekly (Fridays) | monthly (the 1st) — `asked` (the workflow's input) wins
//   node plan.mjs exclude                  → the tables whose rows are left out, comma-separated (supabase db dump -x)
//   node plan.mjs counts-sql               → the select that counts the must-have tables on the live database (one JSON object)
//   node plan.mjs check data.sql counts.json → the rows of every table in the dump as JSON; exit 1 when a must-have table is
//                                            missing or its rows are not what the live database holds (2% or 5 rows apart)
//   node plan.mjs prune < tags             → the release tags past their keep, one a line
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

export const KEEP = { daily: 14, weekly: 8, monthly: 12 };
export const KINDS = Object.keys(KEEP);
// pure logs — nothing reads them back, and the system writes them again by itself. (`supabase db dump --data-only` takes every
// schema but the platform's own, so the scheduler's run log and pg_net's queue would come along — megabytes of nothing.)
export const EXCLUDE = ['public.woo_sync_log', 'public.woo_webhook_events', 'public.cs_channel_events', 'cron.job_run_details', 'net._http_response', 'net.http_request_queue'];
// a backup without these is not a backup: each must be in the dump with the rows the live database holds
export const MUST = ['public.orders', 'public.order_items', 'public.vendors', 'public.profiles', 'public.roles', 'public.settings', 'auth.users'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TAG = /^(daily|weekly|monthly)-(\d{4}-\d{2}-\d{2})$/;
const NAME = /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_$]*$/;

/** Today's date where the team works (the backup's names follow Cairo's days). */
export function cairoDay(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** The 1st of a month = monthly; a Friday = weekly; any other day = daily. `asked` (one of KINDS) wins. */
export function kindOf(day, asked) {
  if (!DAY.test(String(day))) throw new Error('bad day');
  if (asked) { if (!KINDS.includes(asked)) throw new Error('bad kind'); return asked; }
  if (String(day).slice(8) === '01') return 'monthly';
  return new Date(day + 'T12:00:00Z').getUTCDay() === 5 ? 'weekly' : 'daily';
}

export const tagOf = (kind, day) => { if (!KINDS.includes(kind) || !DAY.test(String(day))) throw new Error('bad tag'); return kind + '-' + day; };

/** The tags to delete: of each kind the ones past its keep, oldest first. A tag that is not ours is never touched. */
export function prune(tags, keep = KEEP) {
  const by = { daily: [], weekly: [], monthly: [] };
  for (const t of new Set((Array.isArray(tags) ? tags : []).map((x) => String(x).trim()))) { const m = TAG.exec(t); if (m) by[m[1]].push(t); }
  const out = [];
  for (const k of KINDS) { const n = Number.isInteger(keep[k]) && keep[k] > 0 ? keep[k] : KEEP[k]; out.push(...by[k].sort().reverse().slice(n)); }
  return out.sort();
}

/** One row: { "public.orders": n, … } for the must-have tables, straight from the live database. */
export function countsSql(must = MUST) {
  for (const t of must) if (!NAME.test(t)) throw new Error('bad table');
  return 'select json_build_object(' + must.map((t) => "'" + t + "', (select count(*) from " + t + ')').join(', ') + ');\n';
}

// «COPY "public"."orders" ("id", …) FROM stdin;» (quoted or not) → public.orders
const COPY = /^COPY ("?)([A-Za-z_][\w$]*)\1\.("?)([A-Za-z_][\w$]*)\3 \(.*\) FROM stdin;$/;
/** The rows of each table in a `--use-copy` data dump, read line by line: { "schema.table": rows }. */
export async function rowsOf(lines) {
  const rows = {}; let at = null;
  for await (const line of lines) {
    if (at === null) { const m = COPY.exec(line); if (m) { at = m[2] + '.' + m[4]; rows[at] = rows[at] || 0; } continue; }
    if (line === '\\.') at = null; else rows[at] += 1;
  }
  if (at !== null) throw new Error('the dump ends inside ' + at); // cut short
  return rows;
}

/** Is the dump what the live database holds? → { ok, rows, tables, total, bad: [{ table, dump, live }] } */
export function verdict(rows, live, must = MUST) {
  const bad = [];
  for (const t of must) {
    const d = rows[t]; const l = Number(live && live[t]);
    if (d === undefined || !Number.isFinite(l)) { bad.push({ table: t, dump: d === undefined ? null : d, live: Number.isFinite(l) ? l : null }); continue; }
    if (Math.abs(d - l) > Math.max(5, Math.ceil(l * 0.02))) bad.push({ table: t, dump: d, live: l }); // rows written while the dump ran
  }
  return { ok: bad.length === 0, rows, tables: Object.keys(rows).length, total: Object.values(rows).reduce((a, b) => a + b, 0), bad };
}

async function main(argv) {
  const [cmd, a, b] = argv;
  if (cmd === 'day') return console.log(cairoDay());
  if (cmd === 'kind') return console.log(kindOf(a || cairoDay(), b || ''));
  if (cmd === 'exclude') return console.log(EXCLUDE.join(','));
  if (cmd === 'counts-sql') return process.stdout.write(countsSql());
  if (cmd === 'prune') { const tags = readFileSync(0, 'utf8').split('\n'); const out = prune(tags); if (out.length) console.log(out.join('\n')); return; }
  if (cmd === 'check') {
    const rows = await rowsOf(createInterface({ input: createReadStream(a, 'utf8'), crlfDelay: Infinity }));
    const v = verdict(rows, JSON.parse(readFileSync(b, 'utf8')));
    console.log(JSON.stringify(v));
    if (!v.ok) { console.error('backup: the dump is not what the database holds — ' + v.bad.map((x) => x.table + ' (dump ' + x.dump + ', live ' + x.live + ')').join(', ')); process.exitCode = 1; }
    return;
  }
  console.error('usage: plan.mjs day | kind [day] [asked] | exclude | counts-sql | check data.sql counts.json | prune'); process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch((e) => { console.error('backup: ' + (e && e.message ? e.message : 'failed')); process.exitCode = 1; });
