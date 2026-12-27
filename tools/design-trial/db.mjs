// The trial copy of «اعمل تصميمك» (docs/superpowers/plans/2026-12-23-design-editor.md §1): the temporary Supabase branch's database.
// Runs in .github/workflows/design-trial.yml alone. Every query goes to the branch named there — the live project is refused by name —
// and nothing here prints a secret or a customer's data: the branch starts empty.
//   node tools/design-trial/db.mjs migrate   the repository's migrations the branch does not have yet, in order, then no scheduled job
//   node tools/design-trial/db.mjs sql <file>  one file
//   node tools/design-trial/db.mjs sync <json>  one woo-sync call with the branch's own sync secret; prints the answer's counts
import { readFileSync, readdirSync } from 'node:fs';

const LIVE = 'fsynculhaupcktzkfkdd';
const ref = String(process.env.TRIAL_REF ?? '').trim(), token = process.env.SUPABASE_ACCESS_TOKEN;
if (!/^[a-z]{20}$/.test(ref) || ref === LIVE) throw new Error('TRIAL_REF: a trial branch, never the live project');
if (!token) throw new Error('SUPABASE_ACCESS_TOKEN is not set');

async function query(sql) {
  const r = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ query: sql }) });
  const text = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${text.slice(0, 600)}`);
  return text ? JSON.parse(text) : [];
}
const quiet = () => query("select cron.unschedule(jobid) from cron.job"); // a branch must not call anybody on a clock

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'migrate') {
  await quiet();
  await query('create table if not exists public.trial_migrations (name text primary key, at timestamptz not null default now()); alter table public.trial_migrations enable row level security; revoke all on public.trial_migrations from anon, authenticated;');
  const have = new Set((await query('select name from public.trial_migrations')).map((r) => r.name));
  // the branch was born with the first 22 (its own history says so); the rest are the repository's files
  const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort().filter((f) => f.slice(0, 4) > '0022' && !have.has(f));
  for (const f of files) {
    try { await query(readFileSync('supabase/migrations/' + f, 'utf8')); } catch (e) { await quiet(); console.error('STOPPED at ' + f + ': ' + e.message); process.exit(1); }
    await query(`insert into public.trial_migrations (name) values ('${f.replace(/'/g, '')}') on conflict do nothing`);
  }
  await quiet();
  const [n] = await query('select (select count(*) from public.trial_migrations)::int as files, (select count(*) from cron.job)::int as jobs');
  console.log(`migrated: ${files.length} now, ${n.files} in all; scheduled jobs: ${n.jobs}`);
} else if (cmd === 'sql') {
  await query(readFileSync(arg, 'utf8')); console.log('done: ' + arg);
} else if (cmd === 'sync') {
  const [s] = await query("select decrypted_secret as v from vault.decrypted_secrets where name = 'sync_secret'");
  if (!s?.v) throw new Error('the branch has no sync_secret');
  console.log('::add-mask::' + s.v);
  const r = await fetch(`https://${ref}.supabase.co/functions/v1/woo-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': s.v }, body: arg });
  const j = await r.json().catch(() => ({}));
  console.log(r.status, JSON.stringify({ action: j.action, result: j.result, error: j.error, counts: j.counts }));
  if (!r.ok) process.exit(1);
} else throw new Error('migrate | sql | sync');
