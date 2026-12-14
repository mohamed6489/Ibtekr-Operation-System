// The database backup's decisions (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 2, 3 and 5) — pure, so `npm test`
// covers them; tools/backup/backup.sh calls this file for each one:
//   node plan.mjs day                      → today's date in Cairo (YYYY-MM-DD)
//   node plan.mjs kind [day] [asked]       → daily | weekly (Fridays) | monthly (the 1st) — `asked` (the workflow's input) wins
//   node plan.mjs exclude                  → the tables whose rows are left out, comma-separated (supabase db dump -x)
//   node plan.mjs counts-sql               → the select that counts the must-have tables on the live database (one JSON object)
//   node plan.mjs check data.sql counts.json → the rows of every table in the dump as JSON; exit 1 when a must-have table is
//                                            missing or its rows are not what the live database holds (2% or 5 rows apart)
//   node plan.mjs prune < tags             → the release tags past their keep, one a line
//   node plan.mjs db-url                   → $DATABASE_URL with its password percent-encoded (read from the environment, never an argument)
//   node plan.mjs db-masks                 → the «::add-mask::» lines for that link and its password (GitHub Actions only)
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

// The connection string as its owner typed it → the same one with the password percent-encoded, so every tool reads one password.
// Supabase's dialog shows «…:[YOUR-PASSWORD]@…» to type over, and a password holding # / ? or % then breaks the link: the Supabase
// CLI refuses it («failed to parse connection string») while psql takes some of them. The password is everything between the first
// «:» after the user and the LAST «@» (so it may hold an @). When every % in it is followed by two hex digits it is read as already
// encoded — what psql does — else it is taken as typed. A string that is not «scheme://user:password@host…» comes back unchanged.
const DB_HEAD = /^(postgres(?:ql)?:\/\/)([^:@/?#\s]+):/;
const DB_TAIL = /^(?:[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?|\[[0-9A-Fa-f:.]+\])(?::\d{1,5})?(?:[/?].*)?$/;
export function dbUrl(raw) {
  const s = String(raw == null ? '' : raw).replace(/[\r\n\t]/g, '').trim();
  const head = DB_HEAD.exec(s); const cut = s.lastIndexOf('@');
  if (!head || cut < head[0].length) return { url: s, password: null, encoded: null };
  const typed = s.slice(head[0].length, cut); const tail = s.slice(cut + 1);
  if (!typed || !DB_TAIL.test(tail)) return { url: s, password: null, encoded: null };
  let password = typed;
  if (!/%(?![0-9A-Fa-f]{2})/.test(typed)) { try { password = decodeURIComponent(typed); } catch { password = typed; } }
  // everything but letters, digits and - . _ ~ is encoded: no parser has a reason left to read the password as anything else
  const encoded = encodeURIComponent(password).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return { url: head[1] + head[2] + ':' + encoded + '@' + tail, password, encoded };
}

/** What the runner must mask once the link is rewritten: GitHub masks a secret only as it was typed. */
export function dbMasks(raw) {
  const d = dbUrl(raw);
  return [...new Set([d.url, d.password, d.encoded].filter((v) => typeof v === 'string' && v.length >= 4 && !/[\r\n]/.test(v)))];
}
/** Those values as workflow commands. The runner un-escapes a command's data (%25 → %, %0D, %0A), so a % is written as %25 —
 *  left as it is, a link whose password holds an encoded % would be registered as another string and masked nowhere. */
export const maskLines = (raw) => dbMasks(raw).map((v) => '::add-mask::' + v.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'));

async function main(argv) {
  const [cmd, a, b] = argv;
  if (cmd === 'day') return console.log(cairoDay());
  if (cmd === 'kind') return console.log(kindOf(a || cairoDay(), b || ''));
  if (cmd === 'exclude') return console.log(EXCLUDE.join(','));
  if (cmd === 'db-url') return console.log(dbUrl(process.env.DATABASE_URL).url);
  if (cmd === 'db-masks') { for (const line of maskLines(process.env.DATABASE_URL)) console.log(line); return; }
  if (cmd === 'counts-sql') return process.stdout.write(countsSql());
  if (cmd === 'prune') { const tags = readFileSync(0, 'utf8').split('\n'); const out = prune(tags); if (out.length) console.log(out.join('\n')); return; }
  if (cmd === 'check') {
    const rows = await rowsOf(createInterface({ input: createReadStream(a, 'utf8'), crlfDelay: Infinity }));
    const v = verdict(rows, JSON.parse(readFileSync(b, 'utf8')));
    console.log(JSON.stringify(v));
    if (!v.ok) { console.error('backup: the dump is not what the database holds — ' + v.bad.map((x) => x.table + ' (dump ' + x.dump + ', live ' + x.live + ')').join(', ')); process.exitCode = 1; }
    return;
  }
  console.error('usage: plan.mjs day | kind [day] [asked] | exclude | counts-sql | check data.sql counts.json | prune | db-url | db-masks'); process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch((e) => { console.error('backup: ' + (e && e.message ? e.message : 'failed')); process.exitCode = 1; });
