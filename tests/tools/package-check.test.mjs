// tools/package-check.mjs: each rule stops the mistake that really sent a package back, and says nothing about the right way to write it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDiff, parseDiff, report, sameAsGit } from '../../tools/package-check.mjs';

const diff = (files) => Object.entries(files).map(([f, body]) => { const l = body.replace(/\n$/, '').split('\n'); return `diff --git a/${f} b/${f}\nnew file mode 100644\n--- /dev/null\n+++ b/${f}\n@@ -0,0 +1,${l.length} @@\n${l.map((x) => '+' + x).join('\n')}\n`; }).join('');
const hits = (files, base) => checkDiff(diff(files), base).map((x) => x.level + ' ' + x.rule);
const hits2 = (text, base) => checkDiff(text, base).filter((x) => x.level === 'stop').map((x) => x.level + ' ' + x.rule);
const only = (file, body, rule) => checkDiff(diff({ [file]: body })).filter((x) => x.rule === rule).map((x) => x.level);

test('the diff is read with its line numbers, old lines and context left out', () => {
  const [f] = parseDiff('diff --git a/app/js/pages/a.js b/app/js/pages/a.js\n--- a/app/js/pages/a.js\n+++ b/app/js/pages/a.js\n@@ -10,3 +10,3 @@ x\n same\n-old alert(1)\n+new line\n same\n');
  assert.deepEqual([f.file, f.isNew, f.gone, f.odd, f.removed, f.added], ['app/js/pages/a.js', false, false, false, 1, [{ n: 11, text: 'new line' }]]);
  assert.deepEqual(f.lines.map((l) => [l.n, l.add]), [[10, false], [11, true], [12, false]]);
});

test('the check reads every file that git would change', () => {
  const head = 'diff --git a/docs/a.md b/docs/a.md\n--- a/docs/a.md\n+++ b/docs/a.md\n@@ -1 +1 @@\n-a\n+b\n';
  const hidden = head + '--- a/app/js/pages/a.js\n+++ b/app/js/pages/a.js\n@@ -1 +1,2 @@\n a\n+alert(1);\n'; // git applies the second file too
  assert.deepEqual(parseDiff(hidden).map((f) => [f.file, f.odd]), [['docs/a.md', false], ['app/js/pages/a.js', true]]);
  assert.deepEqual(hits2(hidden), ['stop P1', 'stop U1']);
  const inside = 'diff --git a/docs/a.md b/docs/a.md\n--- a/docs/a.md\n+++ b/docs/a.md\n@@ -1,2 +1,2 @@\n--- a/x\n+++ b/app/js/pages/x.js\n same\n'; // text that only looks like a head
  assert.deepEqual(parseDiff(inside).map((f) => [f.file, f.added.length, f.removed]), [['docs/a.md', 1, 1]]);
  assert.deepEqual(hits2('some words, not a diff'), ['stop P1']);
  assert.equal(parseDiff('diff --git "a/\\331\\206.md" "b/\\331\\206.md"\n--- "a/\\331\\206.md"\n+++ "b/\\331\\206.md"\n@@ -1 +1 @@\n-a\n+b\n')[0].file, 'ن.md');
  assert.deepEqual(sameAsGit('1\t1\tdocs/a.md\0' + '1\t0\tapp/js/pages/a.js\0', parseDiff(hidden)), []);
  assert.deepEqual(sameAsGit('1\t1\tdocs/a.md\0' + '9\t0\tapp/js/pages/a.js\0' + '1\t0\tb.js\0', parseDiff(hidden)), ['app/js/pages/a.js', 'b.js']);
});

test('the browser popups, the old colour names, a colour by hand, text under 11px', () => {
  assert.deepEqual(only('app/js/pages/a.js', "if (confirm('x')) go();", 'U1'), ['stop']);
  assert.deepEqual(only('app/js/pages/a.js', "K.confirm({}); U.Modal({}); // confirm('x')\nfunction confirm({ title }) {}", 'U1'), []);
  assert.deepEqual(only('app/css/app.css', '.a{color:var(--color-action-default)}', 'U2'), ['stop']);
  assert.deepEqual(only('app/css/app.css', '.a{color:#005642}', 'U2'), ['stop']);
  assert.deepEqual(only('app/css/app.css', ':root{--color-new:#005642}\n.a{color:var(--color-mark,#c39e57);background:#fff}', 'U2'), []);
  assert.deepEqual(only('app/css/app.css', '.a{font-size:10px}', 'U2'), ['stop']);
  assert.deepEqual(only('app/css/app.css', '.a{font-size:11px}', 'U2'), []);
});

test('a phone change that holds every table or every button', () => {
  assert.deepEqual(only('app/css/mobile.css', '.scroll-x>table{min-width:640px}', 'U18'), ['look']);
  assert.deepEqual(only('app/css/mobile.css', '.btn{min-height:44px!important}', 'U18'), ['stop']);
  assert.deepEqual(only('app/css/app.css', '.scroll-x .fairs-tbl td:last-child { min-width: 118px; }\n.fairs-tbl { min-width: 0; }', 'U18'), []);
});

test('the day by UTC, and a function the page cannot call', () => {
  assert.deepEqual(only('app/js/pages/a.js', 'const d = new Date().toISOString().slice(0, 10);', 'C7'), ['stop']);
  assert.deepEqual(only('app/js/pages/a.js', 'const d = new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10);', 'C7'), ['look']); // a day counted on
  assert.deepEqual(only('supabase/functions/x/index.ts', "const H = { 'access-control-allow-headers': 'content-type' };", 'S7'), ['stop']);
  assert.deepEqual(only('supabase/functions/x/index.ts', "const H = { 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };", 'S7'), []);
});

test('a write on the shop has the gate inside its own function', () => {
  const fn = (gate) => `async function productsStyle(ctx) {\n${gate ? '  if (!pushEnabled(ctx)) return skip();\n' : ''}  await ctx.woo.put('products/1', {});\n}`;
  assert.deepEqual(only('supabase/functions/woo-sync/index.ts', fn(false), 'S2'), ['stop']);
  assert.deepEqual(only('supabase/functions/woo-sync/index.ts', fn(true), 'S2'), ['look']);
  // what is not seen is never taken as «there»: a comment, an end the diff does not show, the next function, a gate after the write, an arrow
  const f = 'supabase/functions/woo-sync/index.ts'; const w = '  await ctx.woo.put(a, {});';
  assert.deepEqual(only(f, `async function a() {\n  // if (!pushEnabled(env)) return;\n${w}\n}`, 'S2'), ['stop']);
  assert.deepEqual(only(f, `async function a() {\n${w}`, 'S2'), ['stop']);
  assert.deepEqual(only(f, `async function a() {\n${w}\nasync function b() {\n  if (!pushEnabled(env)) return;\n}`, 'S2'), ['stop']);
  assert.deepEqual(only(f, `async function a() {\n${w}\n  if (!pushEnabled(env)) return;\n}; `, 'S2'), ['stop']);
  assert.deepEqual(only(f, `const a = async () => {\n  await safeBatch(ctx, rows);\n};`, 'S2'), ['stop']);
  assert.deepEqual(only(f, `async function a() {\n  log('see // this'); await ctx.woo.put(a, {});\n}`, 'S2'), ['stop']);
  assert.deepEqual(only(f, `async function a() {\n  /* quick */ await ctx.woo.put(a, {});\n}`, 'S2'), ['stop']);
  const middle = `diff --git a/${f} b/${f}\n--- a/${f}\n+++ b/${f}\n@@ -5,2 +5,3 @@\n const x = 1;\n+${w}\n more();\n`;
  assert.deepEqual(checkDiff(middle).map((x) => x.level + ' ' + x.rule), ['look S2', 'look T16']);
});

test('a migration: RLS, grants, search_path, WHERE, its test and its number', () => {
  const bad = "create table if not exists public.mkt_x (id int);\ncreate or replace function public.mkt_x_go() returns void language plpgsql security definer as $$ begin update public.mkt_x set id = 1; end $$;\ncreate view public.mkt_v as select 1;";
  const good = "create table if not exists public.mkt_x (id int);\nalter table public.mkt_x enable row level security;\ngrant select on public.mkt_x to authenticated;\ncreate or replace function public.mkt_x_go() returns void language plpgsql security definer set search_path = public as $$ begin update public.mkt_x set id = 1 where true; insert into public.mkt_x values (1) on conflict (id) do update set id = 2; end $$;\nrevoke execute on function public.mkt_x_go() from public, anon;\ncreate trigger t after insert or update on public.mkt_x for each row execute function public.mkt_x_go();\ncreate view public.mkt_v with (security_invoker = true) as select 1;\n-- its section in data_wipe_map()\nselect data_wipe_map();";
  const f = 'supabase/migrations/0450_mkt_x.sql'; const base = { migrations: ['0442_own_vendor.sql'], reserved: '0446–0459 free' };
  assert.deepEqual(hits({ [f]: bad }, base).filter((x) => /^stop/.test(x)).sort(), ['stop D2', 'stop D2', 'stop D3', 'stop D4', 'stop D5', 'stop D9']);
  assert.deepEqual(hits({ [f]: good, 'supabase/tests/rls_mkt_x.sql': 'select 1;' }, base), []);
  assert.deepEqual(hits({ 'supabase/migrations/0442_mine.sql': 'select 1;', 'supabase/tests/a.sql': 'select 1;' }, base), ['stop P4']);
  assert.deepEqual(hits({ 'supabase/migrations/0470_mine.sql': 'select 1;', 'supabase/tests/a.sql': 'select 1;' }, base), ['stop P4']);
  // the same rules when they are switched off instead of left out
  const t = { 'supabase/tests/a.sql': 'select 1;' }; const sql = (body) => hits({ 'supabase/migrations/0450_x.sql': body, ...t }, base);
  assert.deepEqual(sql('create view public.v with (security_invoker = false) as select 1;'), ['stop D4']);
  assert.deepEqual(sql('create view public.v as select 1 as security_invoker;'), ['stop D4']);
  assert.deepEqual(sql('create view public.v with (security_invoker) as select 1;'), []);
  assert.deepEqual(sql('alter view public.v set (security_invoker = false);'), ['stop D4']);
  assert.deepEqual(sql('alter view public.v reset (security_invoker);'), ['stop D4']);
  assert.deepEqual(sql('alter table public.orders disable row level security;'), ['stop D2']);
  assert.deepEqual(sql('grant select on public.orders to anon;'), ['look D2']);
  // one that is on main already is applied on the live database: it is not edited, renamed or deleted
  const live = 'supabase/migrations/0442_own_vendor.sql'; const edit = (h, b = '') => checkDiff(`diff --git a/${live} b/${live}\n${h}${b}`, base).map((x) => x.level + ' ' + x.rule);
  assert.deepEqual(edit(`--- a/${live}\n+++ b/${live}\n@@ -1 +1,2 @@\n select 1;\n+delete from public.orders;\n`), ['stop P4', 'stop D5']);
  assert.deepEqual(edit(`deleted file mode 100644\n--- a/${live}\n+++ /dev/null\n@@ -1 +0,0 @@\n-select 1;\n`), ['stop P4']);
  assert.deepEqual(checkDiff(`diff --git a/${live} b/supabase/migrations/0450_x.sql\nsimilarity index 100%\nrename from ${live}\nrename to supabase/migrations/0450_x.sql\n`, base).map((x) => x.level + ' ' + x.rule), ['stop P4', 'stop P4', 'stop D9']);
  assert.deepEqual(checkDiff(`diff --git a/docs/x.sql b/supabase/migrations/0450_x.sql\nsimilarity index 100%\ncopy from docs/x.sql\ncopy to supabase/migrations/0450_x.sql\n`, base).map((x) => x.level + ' ' + x.rule), ['stop P4', 'stop D9']);
  // the same statements with a comment, a line break or a «--» in a text in the middle
  assert.deepEqual(sql('alter table public.orders disable /* for now */ row\n  level security;'), ['stop D2']);
  assert.deepEqual(sql("select '--'; alter table public.orders disable row level security;"), ['stop D2']);
  assert.deepEqual(sql("select E'it\\'s --'; delete from public.orders;"), ['stop D5']);
  assert.deepEqual(sql("comment on table public.orders is 'disable row level security; delete from x';\n-- delete from public.orders;"), []);
});

test('what the merge makes itself is never in the diff, and a real phone number is looked at', () => {
  assert.deepEqual(hits({ 'tools/blocks.lock.json': '{}', 'docs/superpowers/blocks-log.md': 'x', 'CLAUDE.md': 'x' }), ['stop P1', 'stop P1', 'stop P1']);
  const key = '-----BEGIN ' + 'PRIVATE KEY-----'; assert.deepEqual(only('supabase/functions/_shared/a.js', `const a = '${key}\\n${'A'.repeat(40)}';`, 'S1'), ['stop']);
  assert.deepEqual(only('supabase/functions/_shared/a.js', `const a = pem.replace(/${key}/, '');`, 'S1'), []); // the code that reads one
  assert.deepEqual(only('supabase/functions/_shared/a.js', `// ${key}`, 'S1'), ['stop']);
  assert.deepEqual(hits2('diff --git a/app/js/pages/a.js b/app/js/pages/a.js\nnew file mode 100644\nGIT binary patch\nliteral 3\n'), ['stop P1']); // nobody can read it
  assert.deepEqual(hits2('diff --git a/app/img/a.webp b/app/img/a.webp\nnew file mode 100644\nGIT binary patch\nliteral 3\n'), []);
  assert.deepEqual(sameAsGit('-\t-\tapp/js/pages/a.js\0', parseDiff(diff({ 'app/js/pages/a.js': 'x' }))), ['app/js/pages/a.js']);
  const real = '0100' + '9182736'; // put together here so that the file itself holds no number
  assert.deepEqual(hits({ 'tests/fixtures/a.json': `{"phone":"${real}","x":"01012345678","y":"01000000000"}` }), ['look C12']);
});

test('a screen without its test or its line in the teacher’s map is pointed at', () => {
  const ui = { 'app/js/pages/a.js': "const b = U.Button({ label: 'احفظ' });" };
  assert.deepEqual(hits(ui), ['look T3', 'look §0-7']);
  assert.deepEqual(hits({ ...ui, 'tests/e2e/a.spec.mjs': 'x', 'app/js/pages/teach-map-data.js': 'x' }), []);
  assert.match(report(checkDiff(diff(ui))), /لازم يتصلّح:\*\* مفيش[\s\S]*بص عليه وقول ليه صح \(2\)/);
});
