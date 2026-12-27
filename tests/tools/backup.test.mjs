// The database backup (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 1–6): its decisions (tools/backup/plan.mjs),
// and one whole run of tools/backup/backup.sh with stand-ins for supabase / psql / gh on the PATH — the archive it uploads must open
// with the passphrase, a dump that is not what the database holds must never be uploaded, and neither secret may be printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXCLUDE, KEEP, MUST, cairoDay, countsSql, dbMasks, dbUrl, kindOf, maskLines, prune, rowsOf, tagOf, verdict } from '../../tools/backup/plan.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
// the two that read the repository's own history (which commit of the script ran, and copies out of the private repo) need a checkout:
// a product archive has no .git, and there they are not applicable rather than broken
const GIT = existsSync(join(ROOT, '.git'));
const SCRIPT = readFileSync(join(ROOT, 'tools/backup/backup.sh'), 'utf8');

test('the day is Cairo\'s, the 1st is monthly, a Friday weekly, anything else daily', () => {
  assert.equal(cairoDay(new Date('2026-12-14T22:30:00Z')), '2026-12-15', 'after midnight in Cairo');
  assert.equal(cairoDay(new Date('2026-12-14T21:30:00Z')), '2026-12-14');
  assert.equal(kindOf('2026-12-15'), 'daily'); // a Tuesday
  assert.equal(kindOf('2026-12-18'), 'weekly'); // a Friday
  assert.equal(kindOf('2027-01-01'), 'monthly'); // a Friday too — the month wins
  assert.equal(kindOf('2026-12-15', 'weekly'), 'weekly', 'the workflow\'s input wins');
  assert.throws(() => kindOf('2026-12-15', 'hourly'));
  assert.throws(() => kindOf('15/12/2026'));
  assert.equal(tagOf('daily', '2026-12-15'), 'daily-2026-12-15');
});

test('prune keeps the newest of each kind and never touches a tag that is not a backup\'s', () => {
  const days = (n, from) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10));
  const daily = days(20, '2026-12-01').map((d) => 'daily-' + d);
  const weekly = days(10, '2026-10-02').map((d) => 'weekly-' + d);
  const gone = prune([...daily, ...weekly, 'monthly-2026-12-01', 'v1.0', 'daily-latest', '', 'daily-2026-12-01']);
  assert.deepEqual(gone, [...daily.slice(0, 20 - KEEP.daily), ...weekly.slice(0, 10 - KEEP.weekly)].sort());
  assert.ok(!gone.includes('v1.0') && !gone.includes('daily-latest'));
  assert.deepEqual(prune(daily.slice(0, KEEP.daily)), [], 'nothing past its keep');
  assert.deepEqual(prune(null), []);
});

test('the rows of a dump are counted table by table, quoted or not, and a dump cut short is refused', async () => {
  const lines = ['SET session_replication_role = replica;', 'COPY "public"."orders" ("id", "note") FROM stdin;', '1\tx', '2\t\\\\.', '\\.', '',
    'COPY public.settings (section, data) FROM stdin;', '\\.', 'COPY "auth"."users" ("id") FROM stdin;', 'a', 'b', 'c', '\\.', 'RESET ALL;'];
  assert.deepEqual(await rowsOf(lines), { 'public.orders': 2, 'public.settings': 0, 'auth.users': 3 });
  await assert.rejects(rowsOf(['COPY "public"."orders" ("id") FROM stdin;', '1']), /ends inside public\.orders/);
});

test('a dump passes only when every must-have table is there with the rows the database holds', () => {
  const live = Object.fromEntries(MUST.map((t) => [t, 1000]));
  const same = Object.fromEntries(MUST.map((t) => [t, 1000]));
  assert.equal(verdict(same, live).ok, true);
  assert.equal(verdict({ ...same, 'public.orders': 1015 }, live).ok, true, 'orders placed while the dump ran (within 2%)');
  assert.equal(verdict({ ...same, 'public.orders': 900 }, live).ok, false, 'a tenth of the orders missing');
  const { 'auth.users': _gone, ...without } = same;
  const v = verdict(without, live); assert.equal(v.ok, false); assert.deepEqual(v.bad, [{ table: 'auth.users', dump: null, live: 1000 }]);
  assert.equal(verdict(same, {}).ok, false, 'the live counts could not be read');
  assert.equal(verdict({ ...same, 'public.roles': 3 }, { ...live, 'public.roles': 8 }).ok, true, 'small tables: up to 5 rows apart');
  assert.equal(verdict({ ...same, 'public.roles': 2 }, { ...live, 'public.roles': 8 }).ok, false, '… and no more');
  assert.equal(verdict(same, live).total, MUST.length * 1000);
});

test('the counting select names the must-have tables only, and the left-out tables are logs', () => {
  const sql = countsSql();
  for (const t of MUST) assert.ok(sql.includes("'" + t + "', (select count(*) from " + t + ')'));
  assert.throws(() => countsSql(['public.orders; drop table x']));
  assert.deepEqual(EXCLUDE, ['public.woo_sync_log', 'public.woo_webhook_events', 'public.cs_channel_events', 'cron.job_run_details', 'net._http_response', 'net.http_request_queue']);
  assert.ok(!EXCLUDE.some((t) => MUST.includes(t)));
});

// Supabase's dialog shows «…:[YOUR-PASSWORD]@…» to type over — the password goes in as its owner knows it, not as a URL wants it
const DB_HOST = 'aws-1-eu-central-1.pooler.supabase.com:5432/postgres';
const DB_OF = (pw) => 'postgresql://postgres.abcdefghijklmnopqrst:' + pw + '@' + DB_HOST;
test('the connection string: a password typed as it is comes out percent-encoded, one already encoded keeps its meaning', () => {
  // typed as it is → what every URL parser then reads back: the same password, the same host, port and database
  const typed = ['PlainPass123', 'Fake#Pass1', 'Fake/Pass1', 'Fake?Pass1', 'Fake%Pass1', '100%sure', 'a@b', 'a:b', '[YOUR-PASSWORD]', 'p w', 'x$y`z"q\\r', "it's(ok)!*", 'عربي#١', 'a#b/c?d%e@f:g[h]', '%', '%%41', 'ends-with-%4'];
  for (const pw of typed) {
    const d = dbUrl(DB_OF(pw)); const u = new URL(d.url);
    assert.equal(d.password, pw, pw + ' is the password as typed');
    assert.equal(decodeURIComponent(u.password), pw, pw + ' reads back from the link');
    assert.match(d.encoded, /^(?:[A-Za-z0-9._~-]|%[0-9A-F]{2})+$/, 'only letters, digits, - . _ ~ and %XX are left in it');
    assert.deepEqual([u.protocol, decodeURIComponent(u.username), u.host, u.pathname], ['postgresql:', 'postgres.abcdefghijklmnopqrst', DB_HOST.split('/')[0], '/postgres']);
    assert.equal(dbUrl(d.url).url, d.url, 'cleaning a clean link changes nothing');
  }
  assert.equal(dbUrl(DB_OF('PlainPass123')).url, DB_OF('PlainPass123'), 'a plain password: the link is untouched');
  // every % followed by two hex digits = already encoded (what psql reads): the meaning stays, raw characters beside it are encoded
  assert.equal(dbUrl(DB_OF('Fake%23Pass1')).password, 'Fake#Pass1'); assert.equal(dbUrl(DB_OF('Fake%23Pass1')).url, DB_OF('Fake%23Pass1'));
  assert.equal(dbUrl(DB_OF('ab%23c?d')).password, 'ab#c?d'); assert.equal(dbUrl(DB_OF('ab%23c?d')).url, DB_OF('ab%23c%3Fd'));
  assert.equal(dbUrl(DB_OF('caf%C3%A9')).password, 'café');
  assert.equal(dbUrl(DB_OF('bad%FFbytes')).password, 'bad%FFbytes', 'not text once decoded = taken as typed');
  // the password ends at the LAST @, and the rest of the link is never touched
  assert.equal(dbUrl('postgres://u:p@ss@db.example.com/postgres?sslmode=require').url, 'postgres://u:p%40ss@db.example.com/postgres?sslmode=require');
  assert.equal(dbUrl('postgresql://u:pw#1@[2a05:d014::1]:5432/postgres').url, 'postgresql://u:pw%231@[2a05:d014::1]:5432/postgres');
  // pasted with a line break or spaces around it
  assert.equal(dbUrl('  ' + DB_OF('Fake#Pass1') + '\r\n').url, DB_OF('Fake%23Pass1'));
  // not «scheme://user:password@host…» = handed back as it came (the script's own checks then speak)
  for (const other of ['', 'not a link', 'postgresql://host.example.com/postgres', 'postgresql://user@host.example.com/postgres', 'postgresql://user:@host.example.com/postgres', 'postgresql://user:pw@', 'https://user:pw@example.com/', 'postgresql://user:pw@host name/postgres']) {
    assert.deepEqual(dbUrl(other), { url: other, password: null, encoded: null }, JSON.stringify(other));
  }
  assert.deepEqual(dbUrl(undefined), { url: '', password: null, encoded: null });
  // what the runner is asked to mask: the rewritten link, the password as typed, the password as encoded — never a short or empty value
  assert.deepEqual(dbMasks(DB_OF('Fake#Pass1')), [DB_OF('Fake%23Pass1'), 'Fake#Pass1', 'Fake%23Pass1']);
  assert.deepEqual(dbMasks(DB_OF('PlainPass123')), [DB_OF('PlainPass123'), 'PlainPass123']);
  assert.deepEqual(dbMasks(DB_OF('a#b')), [DB_OF('a%23b'), 'a%23b'], 'a three-character value would mask half the log');
  assert.deepEqual(dbMasks('not a link'), ['not a link']);
  // as workflow commands: the runner un-escapes %25, %0D and %0A in a command's data, so what it registers must come out as the value
  const runnerReads = (line) => line.slice('::add-mask::'.length).replace(/%0D/g, '\r').replace(/%0A/g, '\n').replace(/%25/g, '%');
  for (const pw of ['Fake#Pass1', '100%sure', 'a%25b#c', 'x%0Ay#z', 'PlainPass123', 'S3#cr/et?P%w']) {
    const lines = maskLines(DB_OF(pw));
    assert.ok(lines.length >= 2 && lines.every((l) => l.startsWith('::add-mask::') && !/[\r\n]/.test(l)));
    assert.deepEqual(lines.map(runnerReads), dbMasks(DB_OF(pw)), pw);
  }
});

test('the script never prints or passes its secrets, and stops on the first error', () => {
  assert.match(SCRIPT, /^set -euo pipefail$/m);
  assert.match(SCRIPT, /^umask 077$/m);
  assert.ok(!/echo[^\n]*\$\{?(DATABASE_URL|BACKUP_PASSPHRASE)/.test(SCRIPT), 'no secret is echoed');
  assert.ok(!/say[^\n]*\$\{?(DATABASE_URL|BACKUP_PASSPHRASE)\b/.test(SCRIPT), 'no secret is said');
  assert.ok(!/--passphrase[ =]"?\$/.test(SCRIPT), 'the passphrase is never an argument');
  assert.equal((SCRIPT.match(/--passphrase-file <\(printf '%s' "\$BACKUP_PASSPHRASE"\)/g) || []).length, 2, 'once to encrypt, once to open it back');
  assert.ok(SCRIPT.indexOf('step="verify"') < SCRIPT.indexOf('step="upload"') && SCRIPT.indexOf('step="check"') < SCRIPT.indexOf('step="upload"'), 'checked and opened back before the upload');
});

test('the workflow the private repository runs: its own copy of the script only, pinned actions, the secrets by name, one run at a time', () => {
  const wf = readFileSync(join(ROOT, 'tools/backup/repo/backup.yml'), 'utf8');
  assert.match(wf, /^name: Backup$/m);
  assert.match(wf, /^ {4}- cron: '17 0 \* \* \*'/m, 'nightly, in Cairo\'s quiet hours');
  // GitHub may start a scheduled run late or never (15 Dec 2026): several slots a night, every one on the same Cairo day (winter and
  // summer time), none on the hour, all before the developer's daily check (07:00 UTC) — and only a scheduled slot may skip
  const slots = [...wf.matchAll(/^ {4}- cron: '(\d+) (\d+) \* \* \*'/gm)].map((m) => [Number(m[2]), Number(m[1])]);
  assert.deepEqual(slots, [[0, 17], [2, 53], [5, 41]]);
  assert.equal((wf.match(/- cron:/g) || []).length, slots.length, 'every slot is a plain «minute hour * * *»');
  for (const date of ['2026-12-15', '2026-07-15']) {
    const days = slots.map(([h, m]) => cairoDay(new Date(date + 'T' + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':00Z')));
    assert.deepEqual([...new Set(days)], [date], 'one Cairo day, so one tag, for all the slots of a night (' + date + ')');
  }
  for (const [h, m] of slots) { assert.ok(h < 7, 'before the daily check reads the beat'); assert.ok(m >= 10 && m <= 55, 'off the hour, when GitHub is busiest'); }
  // decision 16: the system's own nightly request (the `auto` input) skips like a slot; «Run workflow» by hand (auto off) never does
  assert.match(wf, /^ {10}BACKUP_SKIP_DONE: \$\{\{ \(github\.event_name == 'schedule' \|\| inputs\.auto == true \|\| inputs\.auto == 'true'\) && '1' \|\| '' \}\}$/m);
  assert.match(wf, /^ {6}auto:\n {8}description: '[^\n]+'\n {8}type: boolean\n {8}default: false$/m, 'off unless the system asks');
  assert.match(wf, /^permissions:\n {2}contents: write/m); assert.ok(!/^ {2}(actions|id-token|packages|pull-requests): write/m.test(wf), 'nothing but the releases');
  assert.match(wf, /^concurrency:\n {2}group: backup\n {2}cancel-in-progress: false/m);
  // no code from another repository runs with the secrets: the checkout is this repository's own, and nobody may name a ref
  assert.ok(!/^\s+repository:/m.test(wf), 'no other repository is checked out');
  assert.ok(!/^\s+ref:/m.test(wf) && !/inputs\.ref/.test(wf), 'no ref to choose');
  assert.deepEqual((wf.match(/^ {6}kind:$|^ {6}[a-z_]+:$/gm) || []).map((l) => l.trim()), ['kind:', 'auto:'], 'two inputs: the kind — a fixed list — and the system\'s own mark, a boolean');
  assert.match(wf, /type: choice\n {8}options: \['', daily, weekly, monthly\]/);
  // every action at a commit, never a tag that can move
  const uses = [...wf.matchAll(/^\s+uses: (\S+)/gm)].map((m) => m[1]);
  assert.deepEqual(uses.map((u) => u.split('@')[0]), ['actions/checkout', 'supabase/setup-cli']);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, u + ' is pinned to a commit');
  assert.match(wf, /persist-credentials: false/);
  assert.match(wf, /version: \d+\.\d+\.\d+ /, 'a pinned CLI — never «latest»');
  assert.match(wf, /DATABASE_URL: \$\{\{ secrets\.SUPABASE_DB_URL \}\}/); assert.match(wf, /BACKUP_PASSPHRASE: \$\{\{ secrets\.BACKUP_PASSPHRASE \}\}/);
  assert.match(wf, /BACKUP_REPO: \$\{\{ github\.repository \}\}/); assert.match(wf, /run: bash tools\/backup\/backup\.sh/);
  // the secrets reach one step only, and no expression is written into a script
  assert.equal((wf.match(/secrets\./g) || []).length, 2, 'named twice, both in the backup step');
  assert.ok(wf.indexOf('secrets.') > wf.indexOf('- name: Backup'), 'no earlier step sees a secret');
  const scripts = []; const lines = wf.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)run: ?(.*)$/.exec(lines[i]); if (!m) continue;
    if (m[2] !== '|') { scripts.push(m[2]); continue; }
    for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || lines[j].startsWith(m[1] + '  ')); j++) scripts.push(lines[j]);
  }
  assert.deepEqual(scripts, ['bash tools/backup/backup.sh']);
  // the README the private repository shows names the same two secrets
  const readme = readFileSync(join(ROOT, 'tools/backup/repo/README.md'), 'utf8');
  for (const name of ['SUPABASE_DB_URL', 'BACKUP_PASSPHRASE']) assert.ok(readme.includes('`' + name + '`'));
});

test('sync: the private repository gets byte-for-byte copies, where the workflow looks for them, and a note of their source', { skip: !GIT ? 'needs the repository’s history: this is an archive, not a checkout' : !['bash', 'jq', 'git', 'sha256sum'].every((b) => spawnSync('bash', ['-c', 'command -v ' + b]).status === 0) && 'needs bash, jq and git' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'ib-backup-sync-'));
  try {
    assert.equal(spawnSync('git', ['init', '-q', dir]).status, 0);
    const r = spawnSync('bash', [join(ROOT, 'tools/backup/sync.sh'), dir], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const same = { 'tools/backup/backup.sh': 'tools/backup/backup.sh', 'tools/backup/plan.mjs': 'tools/backup/plan.mjs', 'tools/backup/extras.sql': 'tools/backup/extras.sql',
      'tools/backup/README.md': 'tools/backup/README.md', '.github/workflows/backup.yml': 'tools/backup/repo/backup.yml', 'README.md': 'tools/backup/repo/README.md' };
    for (const [there, here] of Object.entries(same)) assert.deepEqual(readFileSync(join(dir, there)), readFileSync(join(ROOT, here)), there);
    const src = JSON.parse(readFileSync(join(dir, 'tools/backup/SOURCE.json'), 'utf8'));
    assert.match(src.commit, /^[0-9a-f]{40}$/); assert.deepEqual(Object.keys(src.files).sort(), Object.keys(same).sort());
    for (const h of Object.values(src.files)) assert.match(h, /^[0-9a-f]{64}$/);
    // everything the script reaches for beside itself is in the copy
    for (const f of [...SCRIPT.matchAll(/"\$here\/([A-Za-z0-9_.-]+)"/g)].map((m) => m[1])) assert.ok(existsSync(join(dir, 'tools/backup', f)), f + ' is copied');
    assert.equal(spawnSync('bash', ['-c', 'test -x "$1"', '_', join(dir, 'tools/backup/backup.sh')]).status, 0, 'the script stays runnable');
    // the two guards: a folder that is not a checkout, and this repository itself
    assert.equal(spawnSync('bash', [join(ROOT, 'tools/backup/sync.sh'), tmpdir()], { encoding: 'utf8' }).status, 2);
    assert.equal(spawnSync('bash', [join(ROOT, 'tools/backup/sync.sh'), ROOT], { encoding: 'utf8' }).status, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------- one whole run, with stand-ins on the PATH ----------
const has = (bin) => spawnSync('bash', ['-c', 'command -v ' + bin], { encoding: 'utf8' }).status === 0;
const TOOLS = ['bash', 'gpg', 'jq', 'tar', 'sha256sum', 'node'].every(has);
const PASS = 'correct horse battery staple 42';
const URL_ = 'postgresql://postgres.ref:S3cretPw@pooler.example.com:5432/postgres';
const copy = (t, n) => ['COPY "' + t.split('.')[0] + '"."' + t.split('.')[1] + '" ("id") FROM stdin;', ...Array.from({ length: n }, (_, i) => String(i + 1)), '\\.'].join('\n');

// have: what the releases answer about today's tag (the count of its uploaded files; undefined = no such release);
// told: what the system's beat answers («t» = it names today's tag as made; undefined = the database gave no answer)
function run({ rows = 40, live = 40, tags = [], kind = 'daily', pass = PASS, url = URL_, more = {}, have, told } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ib-backup-')); const bin = join(dir, 'bin'); const log = join(dir, 'log'); mkdirSync(bin); mkdirSync(log);
  writeFileSync(join(dir, 'data.sql'), 'SET session_replication_role = replica;\n' + MUST.map((t) => copy(t, rows)).join('\n') + '\nRESET ALL;\n');
  writeFileSync(join(dir, 'counts.json'), JSON.stringify(Object.fromEntries(MUST.map((t) => [t, live]))) + '\n');
  writeFileSync(join(dir, 'tags'), tags.join('\n') + (tags.length ? '\n' : ''));
  if (have !== undefined) writeFileSync(join(dir, 'have'), have + '\n');
  if (told !== undefined) writeFileSync(join(dir, 'told'), told + '\n');
  const stub = (name, body) => { writeFileSync(join(bin, name), '#!/usr/bin/env bash\n' + body); chmodSync(join(bin, name), 0o755); };
  stub('supabase', [
    'if [ "${1:-}" = "--version" ]; then echo 9.9.9; exit 0; fi',
    'out=""; mode=schema',
    'while [ $# -gt 0 ]; do case "$1" in -f) out="$2"; shift 2;; --db-url) printf "%s\\n" "$2" >> "$STUB/log/links"; shift 2;; --role-only) mode=roles; shift;; --data-only) mode=data; shift;; -x) printf "%s" "$2" > "$STUB/log/exclude"; shift 2;; *) shift;; esac; done',
    'case "$mode" in roles) echo \'CREATE ROLE "x";\' > "$out";; schema) echo \'CREATE TABLE IF NOT EXISTS "public"."orders" ("id" bigint);\' > "$out";; data) cat "$STUB/data.sql" > "$out";; esac', ''].join('\n'));
  stub('psql', [
    'printf "%s\\n" "$1" >> "$STUB/log/links"',
    'file=""; vars=""',
    'while [ $# -gt 0 ]; do case "$1" in -f) file="$2"; shift 2;; -v) vars="$vars $2"; shift 2;; *) shift;; esac; done',
    'case "$(basename "$file")" in',
    '  extras.sql) echo "create policy p on storage.objects as permissive for select to public using (true);";;',
    '  counts.sql) cat "$STUB/counts.json";;',
    '  beat.sql) printf "%s\\n" "$vars" >> "$STUB/log/beat";;',
    '  done.sql) printf "%s\\n" "$vars" >> "$STUB/log/asked"; if [ -f "$STUB/told" ]; then cat "$STUB/told"; else exit 2; fi;;',
    'esac', ''].join('\n'));
  stub('gh', [
    'printf "%s\\n" "$*" >> "$STUB/log/gh"',
    'if [ "$1 $2" = "release view" ]; then [ -f "$STUB/have" ] || exit 1; case " $* " in *" --json assets "*) cat "$STUB/have";; esac; exit 0; fi',
    'if [ "$1 $2" = "release create" ] || [ "$1 $2" = "release upload" ]; then cp "$4" "$STUB/log/asset.gpg"; exit 0; fi',
    'if [ "$1 $2" = "release list" ]; then cat "$STUB/tags"; exit 0; fi',
    'exit 0', ''].join('\n'));
  const env = { PATH: bin + ':' + process.env.PATH, HOME: dir, TMPDIR: tmpdir(), STUB: dir, DATABASE_URL: url, BACKUP_PASSPHRASE: pass, BACKUP_REPO: 'owner/backups', GH_TOKEN: 'ghs_token_value', BACKUP_KIND: kind, ...more };
  const r = spawnSync('bash', [join(ROOT, 'tools/backup/backup.sh')], { env, encoding: 'utf8', cwd: ROOT });
  const read = (f) => (existsSync(join(log, f)) ? readFileSync(join(log, f), 'utf8') : '');
  return { r, dir, gh: read('gh'), beat: read('beat'), asked: read('asked'), exclude: read('exclude'), links: read('links').split('\n').filter(Boolean), asset: join(log, 'asset.gpg'), out: r.stdout + r.stderr, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('a run: the dump is checked, packed, encrypted, opened back, uploaded, the old releases go and the beat is written', { skip: !GIT ? 'needs the repository’s history: this is an archive, not a checkout' : !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const today = cairoDay(); const old = Array.from({ length: 16 }, (_, i) => 'daily-2026-01-' + String(i + 1).padStart(2, '0'));
  const x = run({ tags: old });
  try {
    assert.equal(x.r.status, 0, x.out);
    assert.equal(x.exclude, EXCLUDE.join(','), 'the logs\' rows are left out of the data dump');
    assert.match(x.gh, new RegExp('^release create daily-' + today + ' \\S+ibtekr-db-daily-' + today + '\\.tar\\.gz\\.gpg --repo owner/backups ', 'm'));
    assert.deepEqual(x.gh.split('\n').filter((l) => l.startsWith('release delete ')).map((l) => l.split(' ')[2]), old.slice(0, 2), 'two past the keep of 14');
    assert.match(x.beat, /beat=\{[\s\S]*"ok": true[\s\S]*"kind": "daily"[\s\S]*"rows": 280/, 'the beat: ok, the kind, 7 tables × 40 rows');
    // what the dump pulled out of the database (the usage meter counts it as egress): the three files' bytes
    const pulled = Buffer.byteLength('CREATE ROLE "x";\n') + Buffer.byteLength('CREATE TABLE IF NOT EXISTS "public"."orders" ("id" bigint);\n') + readFileSync(join(x.dir, 'data.sql')).length;
    assert.match(x.beat, new RegExp('"raw_bytes": ' + pulled + '\\b'), 'the beat says how many bytes the dump pulled');
    assert.match(x.beat, /"script": "[0-9a-f]{12}"/, 'and which commit of the script ran');
    // the uploaded file opens with the passphrase — and only with it
    const names = spawnSync('bash', ['-c', 'mkdir -p -m 700 "$1/g"; gpg --homedir "$1/g" --batch --quiet --pinentry-mode loopback --passphrase-file <(printf %s "$2") --decrypt "$3" | tar -tzf -', '_', x.dir, PASS, x.asset], { encoding: 'utf8' });
    assert.deepEqual(names.stdout.trim().split('\n').sort(), ['MANIFEST.json', 'data.sql', 'extras.sql', 'roles.sql', 'schema.sql'], names.stderr);
    const manifest = JSON.parse(spawnSync('bash', ['-c', 'gpg --homedir "$1/g" --batch --quiet --pinentry-mode loopback --passphrase-file <(printf %s "$2") --decrypt "$3" | tar -xzOf - MANIFEST.json', '_', x.dir, PASS, x.asset], { encoding: 'utf8' }).stdout);
    assert.deepEqual([manifest.tag, manifest.tables, manifest.rows_total, manifest.raw_bytes, manifest.extras], ['daily-' + today, MUST.length, 280, pulled, true]);
    assert.deepEqual(Object.keys(manifest.sha256).sort(), ['data.sql', 'extras.sql', 'roles.sql', 'schema.sql']);
    const wrong = spawnSync('bash', ['-c', 'mkdir -p -m 700 "$1/g"; gpg --homedir "$1/g" --batch --quiet --pinentry-mode loopback --passphrase-file <(printf %s "$2") --decrypt "$3" >/dev/null', '_', x.dir, 'not the passphrase at all', x.asset], { encoding: 'utf8' });
    assert.notEqual(wrong.status, 0, 'another passphrase opens nothing');
    for (const secret of [PASS, 'S3cretPw', URL_, 'ghs_token_value']) assert.ok(!x.out.includes(secret), 'no secret in the output');
    assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith('ib-backup-work-')), [], 'nothing left behind');
  } finally { x.done(); }
});

test('a run: a dump that lost rows is never uploaded, and the beat says where it stopped', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const x = run({ rows: 10, live: 40 });
  try {
    assert.notEqual(x.r.status, 0);
    assert.ok(!/release (create|upload)/.test(x.gh), 'nothing uploaded');
    assert.match(x.beat, /step=check/, 'fail_step = check');
    assert.ok(!/beat=/.test(x.beat), 'no good beat');
    assert.match(x.out, /FAILED at «check»/);
  } finally { x.done(); }
});

// The workflow has several slots a night (GitHub may start one late, or never) and hands each BACKUP_SKIP_DONE=1
test('a scheduled slot: today\'s backup already made — in the releases and in the system\'s beat — is left alone', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const today = cairoDay();
  const x = run({ more: { BACKUP_SKIP_DONE: '1' }, have: '1', told: 't' });
  try {
    assert.equal(x.r.status, 0, x.out);
    assert.match(x.out, new RegExp('backup: daily-' + today + ' is already made'));
    assert.equal(x.exclude, '', 'nothing was dumped');
    assert.deepEqual(x.gh.split('\n').filter(Boolean).map((l) => l.split(' ').slice(0, 3).join(' ')), ['release view daily-' + today], 'the releases were asked once, nothing was uploaded or removed');
    assert.match(x.gh, / --json assets /, 'asked for the release\'s uploaded files, not just whether its name exists');
    assert.match(x.asked, new RegExp('tag=daily-' + today + '\\b'), 'the beat was asked about today\'s tag');
    assert.equal(x.beat, '', 'the beat is not rewritten — and no failure is recorded');
    assert.ok(!/FAILED/.test(x.out));
    for (const secret of [PASS, 'S3cretPw', URL_, 'ghs_token_value']) assert.ok(!x.out.includes(secret), 'no secret in the output');
    assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith('ib-backup-work-')), [], 'nothing left behind');
  } finally { x.done(); }
});

test('a scheduled slot makes the backup whenever either answer is missing, unreadable or says no — one too many, never one too few', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const today = cairoDay();
  const cases = [
    ['no release yet', {}, 'create'],
    ['no release yet, though the beat names the tag', { told: 't' }, 'create'],
    ['the release is there but the system was never told', { have: '1', told: 'f' }, 'upload'],
    ['the release is there but the database gave no answer', { have: '1' }, 'upload'],
    ['a release with no uploaded file', { have: '0', told: 't' }, 'upload'],
    ['an answer that is not a count', { have: 'true', told: 't' }, 'upload'],
    ['an answer that is not «t»', { have: '1', told: 'true' }, 'upload'],
  ];
  for (const [why, answers, how] of cases) {
    const x = run({ more: { BACKUP_SKIP_DONE: '1' }, ...answers });
    try {
      assert.equal(x.r.status, 0, why + '\n' + x.out);
      assert.ok(!/already made/.test(x.out), why);
      assert.match(x.gh, new RegExp('^release ' + how + ' daily-' + today + ' ', 'm'), why + ': the archive goes up');
      assert.match(x.beat, /beat=\{[\s\S]*"ok": true/, why + ': and the beat says so');
      assert.ok(existsSync(x.asset), why);
    } finally { x.done(); }
  }
});

test('a run by hand always makes a fresh backup, even when today\'s is already there', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const today = cairoDay();
  for (const more of [{}, { BACKUP_SKIP_DONE: '' }, { BACKUP_SKIP_DONE: '0' }, { BACKUP_SKIP_DONE: 'true' }]) {
    const x = run({ more, have: '1', told: 't' });
    try {
      assert.equal(x.r.status, 0, x.out);
      assert.equal(x.asked, '', 'the skip was not even asked about');
      assert.match(x.gh, new RegExp('^release upload daily-' + today + ' \\S+\\.gpg --repo owner/backups --clobber$', 'm'), 'it replaces today\'s file');
      assert.match(x.beat, /beat=\{[\s\S]*"ok": true/);
    } finally { x.done(); }
  }
});

test('a run: a short passphrase is refused before anything is read', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const x = run({ pass: 'short' });
  try { assert.equal(x.r.status, 2); assert.equal(x.gh, ''); assert.match(x.out, /shorter than 16/); } finally { x.done(); }
});

// Supabase's «Connect» shows three strings side by side: only a session can be dumped
test('a run: a transaction-mode pooler\'s connection string is refused before anything is read; the direct one is said, then tried', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const refused = [
    'postgresql://postgres.ref:S3cretPw@aws-0-eu-central-1.pooler.supabase.com:6543/postgres', // the shared pooler, transaction mode
    'postgres://postgres:S3cretPw@db.abcdefghijklmnopqrst.supabase.co:6543/postgres?sslmode=require', // the dedicated pooler
    'postgresql://postgres.ref:S3@cret/Pw@aws-1-eu-central-1.pooler.supabase.com:6543/postgres', // a password with @ and / hides nothing
  ];
  for (const url of refused) {
    const x = run({ url });
    try {
      assert.equal(x.r.status, 2, url.replace(/:[^:]*@/, ':…@'));
      assert.match(x.out, /port 6543\b[\s\S]*Session pooler/);
      assert.equal(x.exclude + x.gh + x.beat, '', 'no dump, no upload, no beat — the database was never touched');
      assert.ok(!x.out.includes('S3') && !x.out.includes('supabase.co'), 'the message carries nothing of the string');
    } finally { x.done(); }
  }
  // the Session pooler's string (the one asked for) passes without a word; the direct one is tried, with the hint said first
  const session = run({ url: 'postgresql://postgres.ref:S3cretPw@aws-0-eu-central-1.pooler.supabase.com:5432/postgres' });
  try { assert.equal(session.r.status, 0, session.out); assert.ok(!/note:|port 6543/.test(session.out)); } finally { session.done(); }
  for (const url of ['postgresql://postgres:S3cretPw@db.abcdefghijklmnopqrst.supabase.co:5432/postgres', 'postgresql://postgres:S3cretPw@db.abcdefghijklmnopqrst.supabase.co/postgres']) {
    const x = run({ url });
    try { assert.equal(x.r.status, 0, x.out); assert.match(x.out, /note: DATABASE_URL is the direct connection/); assert.ok(!x.out.includes('S3cretPw')); } finally { x.done(); }
  }
});

test('a run: a password with # / ? % in it reaches every tool percent-encoded, and is in the log only as a value for the runner to mask', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const pw = 'S3#cr/et?P%w'; const typed = 'postgresql://postgres.ref:' + pw + '@aws-1-eu-central-1.pooler.supabase.com:5432/postgres';
  const clean = 'postgresql://postgres.ref:S3%23cr%2Fet%3FP%25w@aws-1-eu-central-1.pooler.supabase.com:5432/postgres';
  const x = run({ url: typed });
  try {
    assert.equal(x.r.status, 0, x.out);
    assert.ok(x.links.length >= 6, 'three dumps, the extras, the counts and the beat'); // every one of them was handed the clean link
    assert.deepEqual([...new Set(x.links)], [clean]);
    assert.equal(decodeURIComponent(new URL(clean).password), pw);
    for (const secret of [pw, 'S3%23cr%2Fet%3FP%25w', typed, clean]) assert.ok(!x.out.includes(secret), 'no secret in the output');
  } finally { x.done(); }
  // under GitHub Actions the runner masks a secret only as it was typed: the rewritten link and the password are handed to it first
  const y = run({ url: typed, more: { GITHUB_ACTIONS: 'true' } });
  try {
    assert.equal(y.r.status, 0, y.out);
    const lines = y.out.split('\n');
    const masks = lines.filter((l) => l.startsWith('::add-mask::'));
    assert.deepEqual(masks, maskLines(typed)); assert.equal(masks.length, 3, 'the link, the password as typed, the password as encoded');
    assert.ok(lines.indexOf(masks[0]) === 0 && lines.indexOf(masks[2]) < lines.findIndex((l) => l.startsWith('backup: ')), 'before anything else is said');
    assert.deepEqual(lines.filter((l) => !l.startsWith('::add-mask::') && (l.includes(pw) || l.includes('S3%23') || l.includes('@aws-1'))), [], 'nowhere else');
  } finally { y.done(); }
});
