// The database backup (docs/superpowers/plans/2026-12-14-usage-architecture.md decisions 1–6): its decisions (tools/backup/plan.mjs),
// and one whole run of tools/backup/backup.sh with stand-ins for supabase / psql / gh on the PATH — the archive it uploads must open
// with the passphrase, a dump that is not what the database holds must never be uploaded, and neither secret may be printed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXCLUDE, KEEP, MUST, cairoDay, countsSql, kindOf, prune, rowsOf, tagOf, verdict } from '../../tools/backup/plan.mjs';

const ROOT = new URL('../../', import.meta.url).pathname;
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

test('the script never prints or passes its secrets, and stops on the first error', () => {
  assert.match(SCRIPT, /^set -euo pipefail$/m);
  assert.match(SCRIPT, /^umask 077$/m);
  assert.ok(!/echo[^\n]*\$\{?(DATABASE_URL|BACKUP_PASSPHRASE)/.test(SCRIPT), 'no secret is echoed');
  assert.ok(!/say[^\n]*\$\{?(DATABASE_URL|BACKUP_PASSPHRASE)\b/.test(SCRIPT), 'no secret is said');
  assert.ok(!/--passphrase[ =]"?\$/.test(SCRIPT), 'the passphrase is never an argument');
  assert.equal((SCRIPT.match(/--passphrase-file <\(printf '%s' "\$BACKUP_PASSPHRASE"\)/g) || []).length, 2, 'once to encrypt, once to open it back');
  assert.ok(SCRIPT.indexOf('step="verify"') < SCRIPT.indexOf('step="upload"') && SCRIPT.indexOf('step="check"') < SCRIPT.indexOf('step="upload"'), 'checked and opened back before the upload');
});

test('the workflow the private repository runs: the secrets by name only, the CLI pinned, one run at a time', () => {
  const wf = readFileSync(join(ROOT, 'tools/backup/repo/backup.yml'), 'utf8');
  assert.match(wf, /^name: Backup$/m);
  assert.match(wf, /^ {4}- cron: '17 0 \* \* \*'/m, 'nightly, in Cairo\'s quiet hours');
  assert.match(wf, /^permissions:\n {2}contents: write/m); assert.ok(!/^ {2}(actions|id-token|packages|pull-requests): write/m.test(wf), 'nothing but the releases');
  assert.match(wf, /^concurrency:\n {2}group: backup\n {2}cancel-in-progress: false/m);
  assert.match(wf, /uses: supabase\/setup-cli@v1\n {8}with:\n {10}version: \d+\.\d+\.\d+ /, 'a pinned CLI — never «latest»');
  assert.match(wf, /DATABASE_URL: \$\{\{ secrets\.SUPABASE_DB_URL \}\}/); assert.match(wf, /BACKUP_PASSPHRASE: \$\{\{ secrets\.BACKUP_PASSPHRASE \}\}/);
  assert.match(wf, /BACKUP_REPO: \$\{\{ github\.repository \}\}/); assert.match(wf, /run: bash tools\/backup\/backup\.sh/);
  assert.match(wf, /persist-credentials: false/);
  // a secret or an input is never written into a script — only handed over as an environment variable
  const scripts = []; const lines = wf.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)run: ?(.*)$/.exec(lines[i]); if (!m) continue;
    if (m[2] !== '|') { scripts.push(m[2]); continue; }
    for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || lines[j].startsWith(m[1] + '  ')); j++) scripts.push(lines[j]);
  }
  assert.ok(scripts.length >= 4, 'the scripts were found');
  for (const l of scripts) assert.ok(!/\$\{\{/.test(l), 'an expression inside a script: ' + l.trim());
  // the README the private repository shows names the same two secrets
  const readme = readFileSync(join(ROOT, 'tools/backup/repo/README.md'), 'utf8');
  for (const name of ['SUPABASE_DB_URL', 'BACKUP_PASSPHRASE']) assert.ok(readme.includes('`' + name + '`'));
});

// ---------- one whole run, with stand-ins on the PATH ----------
const has = (bin) => spawnSync('bash', ['-c', 'command -v ' + bin], { encoding: 'utf8' }).status === 0;
const TOOLS = ['bash', 'gpg', 'jq', 'tar', 'sha256sum', 'node'].every(has);
const PASS = 'correct horse battery staple 42';
const URL_ = 'postgresql://postgres.ref:S3cretPw@pooler.example.com:5432/postgres';
const copy = (t, n) => ['COPY "' + t.split('.')[0] + '"."' + t.split('.')[1] + '" ("id") FROM stdin;', ...Array.from({ length: n }, (_, i) => String(i + 1)), '\\.'].join('\n');

function run({ rows = 40, live = 40, tags = [], kind = 'daily', pass = PASS } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ib-backup-')); const bin = join(dir, 'bin'); const log = join(dir, 'log'); mkdirSync(bin); mkdirSync(log);
  writeFileSync(join(dir, 'data.sql'), 'SET session_replication_role = replica;\n' + MUST.map((t) => copy(t, rows)).join('\n') + '\nRESET ALL;\n');
  writeFileSync(join(dir, 'counts.json'), JSON.stringify(Object.fromEntries(MUST.map((t) => [t, live]))) + '\n');
  writeFileSync(join(dir, 'tags'), tags.join('\n') + (tags.length ? '\n' : ''));
  const stub = (name, body) => { writeFileSync(join(bin, name), '#!/usr/bin/env bash\n' + body); chmodSync(join(bin, name), 0o755); };
  stub('supabase', [
    'if [ "${1:-}" = "--version" ]; then echo 9.9.9; exit 0; fi',
    'out=""; mode=schema',
    'while [ $# -gt 0 ]; do case "$1" in -f) out="$2"; shift 2;; --role-only) mode=roles; shift;; --data-only) mode=data; shift;; -x) printf "%s" "$2" > "$STUB/log/exclude"; shift 2;; *) shift;; esac; done',
    'case "$mode" in roles) echo \'CREATE ROLE "x";\' > "$out";; schema) echo \'CREATE TABLE IF NOT EXISTS "public"."orders" ("id" bigint);\' > "$out";; data) cat "$STUB/data.sql" > "$out";; esac', ''].join('\n'));
  stub('psql', [
    'file=""; vars=""',
    'while [ $# -gt 0 ]; do case "$1" in -f) file="$2"; shift 2;; -v) vars="$vars $2"; shift 2;; *) shift;; esac; done',
    'case "$(basename "$file")" in',
    '  extras.sql) echo "create policy p on storage.objects as permissive for select to public using (true);";;',
    '  counts.sql) cat "$STUB/counts.json";;',
    '  beat.sql) printf "%s\\n" "$vars" >> "$STUB/log/beat";;',
    'esac', ''].join('\n'));
  stub('gh', [
    'printf "%s\\n" "$*" >> "$STUB/log/gh"',
    'if [ "$1 $2" = "release view" ]; then exit 1; fi',
    'if [ "$1 $2" = "release create" ]; then cp "$4" "$STUB/log/asset.gpg"; exit 0; fi',
    'if [ "$1 $2" = "release list" ]; then cat "$STUB/tags"; exit 0; fi',
    'exit 0', ''].join('\n'));
  const env = { PATH: bin + ':' + process.env.PATH, HOME: dir, TMPDIR: tmpdir(), STUB: dir, DATABASE_URL: URL_, BACKUP_PASSPHRASE: pass, BACKUP_REPO: 'owner/backups', GH_TOKEN: 'ghs_token_value', BACKUP_KIND: kind };
  const r = spawnSync('bash', [join(ROOT, 'tools/backup/backup.sh')], { env, encoding: 'utf8', cwd: ROOT });
  const read = (f) => (existsSync(join(log, f)) ? readFileSync(join(log, f), 'utf8') : '');
  return { r, dir, gh: read('gh'), beat: read('beat'), exclude: read('exclude'), asset: join(log, 'asset.gpg'), out: r.stdout + r.stderr, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('a run: the dump is checked, packed, encrypted, opened back, uploaded, the old releases go and the beat is written', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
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

test('a run: a short passphrase is refused before anything is read', { skip: !TOOLS && 'needs bash, gpg, jq and tar' }, () => {
  const x = run({ pass: 'short' });
  try { assert.equal(x.r.status, 2); assert.equal(x.gh, ''); assert.match(x.out, /shorter than 16/); } finally { x.done(); }
});
