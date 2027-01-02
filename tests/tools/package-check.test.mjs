// tools/package-check.mjs: each rule stops the mistake that really sent a package back, and says nothing about the right way to write it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bareCode, bareSql, checkDiff, commentsOf, owed, parseDiff, report, sameAsGit, idOk } from '../../tools/package-check.mjs';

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

test('the readers: a comment is not code, and code is never taken for a comment', () => {
  const js = (t, o) => bareCode(t, o).replace(/\s+/g, ' ').trim(); const sql = (t) => bareSql(t).replace(/\s+/g, ' ').trim();
  assert.equal(js("a('see // this'); // note"), "a('see // this');");
  assert.equal(js("b(`x ${c('}') + `${{ d: 1 }.d}`} // text`); // note"), "b(`x ${c('}') + `${{ d: 1 }.d}`} // text`);");
  assert.equal(js("d.replace(/[/'\"]\\/\\*/g, ''); // pushSkip(ctx)"), "d.replace(/[/'\"]\\/\\*/g, '');");
  assert.equal(js('/* one */ e(); /* two\n three */ f(4 / 2, 6 / 3);'), 'e(); f(4 / 2, 6 / 3);');
  assert.equal(js("g('words', `and ${h} more`) /* x */;", { texts: false }), 'g( , h ) ;');
  assert.equal(js('.a{background:url(//x.y/z)} /* #123456 */', { css: true }), '.a{background:url(//x.y/z)}');
  assert.equal(bareCode('a\n/* b\nc */\nd').split('\n').length, 4);
  assert.equal(sql("select 'a -- b', $$it's$$, \"q--r\"; -- c\ndrop x;"), "select , $$it's$$, \"q--r\"; drop x;");
  assert.equal(sql("select $t$ 'in' /* c */ -- d\n e $t$ || E'f\\'g' || 'h''i'; k"), 'select $t$ e $t$ || E || ; k');
  assert.equal(sql("select 'never closed; drop x; /* nor this"), "select 'never closed; drop x; /* nor this");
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
  for (const not of ['const n = 1; /* if (!pushEnabled(ctx)) return; */', "x.replace(/'/g, '') // pushSkip(ctx)", '/*\n  if (!pushEnabled(ctx)) return;\n  */', "log('if (!pushEnabled(ctx)) return;');"]) assert.deepEqual(only(f, `async function a() {\n  ${not}\n${w}\n}`, 'S2'), ['stop'], not);
  for (const yes of ['/* a */ await ctx.woo.put(a, {}); /* b */', 'await ctx.woo.put(a, {}); // */', '*/ await ctx.woo.put(a, {});']) assert.deepEqual(only(f, `async function a() {\n  ${yes}\n}`, 'S2'), ['stop'], yes);
  // the same write however it is called: broken over lines, with «?.» or brackets, taken out of the shop first, after a comment that ends
  for (const yes of ['await ctx.woo\n    .put(a, {});', 'await ctx.woo?.put(a, {});', "await ctx.woo['put'](a, {});", 'const { get, put } = ctx.woo;', '/*\n  // */ await ctx.woo.put(a, {});']) assert.deepEqual(only(f, `async function a() {\n  ${yes}\n}`, 'S2'), ['stop'], yes);
  assert.deepEqual(only(f, `async function a() {\n  // ctx.woo.put(a, {}) was here\n  const { get } = ctx.woo; return get(a) + row.woo.post_id;\n}`, 'S2'), []);
  assert.deepEqual(only('tools/x.mjs', "await fetch(site + '/wp-json/wc/v3/products/1', { method: 'PUT' });", 'S2'), ['look']);
  const middle = `diff --git a/${f} b/${f}\n--- a/${f}\n+++ b/${f}\n@@ -5,2 +5,3 @@\n const x = 1;\n+${w}\n more();\n`;
  assert.deepEqual(checkDiff(middle).map((x) => x.level + ' ' + x.rule), ['look S2', 'look T16']);
});

test('a new kind of data for the assistants is pointed at, and the lines around it are not', () => {
  const kind = "    messages: D(tx('نص المحادثات', 'Conversation text'), tx('آخر الرسايل', 'The latest messages'), tx('من غير تليفونات', 'No phones')),";
  assert.deepEqual(only('app/js/pages/brain-share.js', kind, 'S11'), ['look']);
  assert.deepEqual(only('app/js/pages/brain-share.js', "  const SENSITIVE = ['customers', 'messages'];", 'S11'), []);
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
  for (const t of ["$$it's$$", '$$ -- $$', '$$ /* $$', "'never closed", '/* never closed', '"a--b"']) assert.deepEqual(sql(`select ${t}; delete from public.orders;`), ['stop D5'], t);
  assert.deepEqual(sql("create or replace function public.f() returns void language plpgsql as $f$ begin perform 'x -- y'; delete from public.orders; end $f$;"), ['stop D5']);
  // the WHERE of a query inside the statement, or of the one around it, is not its own
  assert.deepEqual(sql('update public.orders set a = (select b from c where c.id = 1);'), ['stop D5']);
  assert.deepEqual(sql('with x as (update public.orders set a = 1 returning id) select * from x where id = 1;'), ['stop D5']);
  assert.deepEqual(sql('update public.orders o set a = (select b from c where c.id = o.id) where o.id = 1;'), []);
  // what it cannot read, or what empties a table, is pointed at
  assert.deepEqual(sql("do $$ begin execute 'x'; end $$;"), ['look D5']);
  for (const t of ["execute('x')", "execute(format('x'))", 'execute\n q']) assert.deepEqual(sql(`do $$ begin ${t}; end $$;`), ['look D5'], t);
  for (const t of ['truncate table public.orders;', 'truncate private.x continue identity', 'truncate "x"', 'drop table public.orders;', 'alter table public.orders drop column a;', 'alter table public.orders drop constraint b, drop a;', 'delete from public.orders where true;']) assert.deepEqual(sql(t), ['look D1'], t);
  assert.deepEqual(sql('create trigger t before insert or truncate on public.orders for each statement execute function public.f();\nalter table public.orders drop constraint if exists b;\nalter table public.orders alter column a drop not null;'), []);
  // another schema has the same rules
  assert.deepEqual(sql('update storage.objects set name = 1;'), ['stop D5']);
  assert.deepEqual(sql('create table private.y (id int);\nalter table private.y enable row level security;\ngrant select on private.y to service_role;\n-- data_wipe_map').filter((x) => /^stop/.test(x)), []);
  assert.deepEqual(hits({ 'supabase/migrations/0450-x.sql': 'drop table a;', ...t }, base), ['stop P4']);
  assert.deepEqual(sql('grant select, truncate on public.orders to authenticated;\ngrant execute on function public.f() to authenticated;'), []);
  assert.deepEqual(sql("comment on table public.orders is 'disable row level security; delete from x';\n-- delete from public.orders;"), []);
});

test('what the merge makes itself is never in the diff, and a real phone number is looked at', () => {
  assert.deepEqual(hits({ 'tools/blocks.lock.json': '{}', 'docs/superpowers/blocks-log.md': 'x', 'CLAUDE.md': 'x' }), ['stop P1', 'stop P1', 'stop P1']);
  const key = '-----BEGIN ' + 'PRIVATE KEY-----'; assert.deepEqual(only('supabase/functions/_shared/a.js', `const a = '${key}\\n${'A'.repeat(40)}';`, 'S1'), ['stop']);
  assert.deepEqual(only('supabase/functions/_shared/a.js', `const a = pem.replace(/${key}/, '');`, 'S1'), []); // the code that reads one
  assert.deepEqual(only('supabase/functions/_shared/a.js', `// ${key}`, 'S1'), ['stop']);
  assert.deepEqual(only('tools/a.mjs', `const k = '${'ck_' + 'a1'.repeat(20)}';`, 'S1'), ['stop']); // the shop's own key
  assert.deepEqual(only('tests/a.test.mjs', `const k = 'sk-ant-${'x'.repeat(20)}';`, 'S1'), []); // a made-up one
  assert.deepEqual(only('tests/a.test.mjs', `const k = ['sk-ant-${'x'.repeat(20)}', '${'ck_' + 'a1'.repeat(20)}'];`, 'S1'), ['stop']); // and a real one beside it
  assert.deepEqual(hits2('diff --git a/app/js/pages/a.js b/app/js/pages/a.js\nnew file mode 100644\nGIT binary patch\nliteral 3\n'), ['stop P1']); // nobody can read it
  assert.deepEqual(hits2('diff --git a/app/img/a.webp b/app/img/a.webp\nnew file mode 100644\nGIT binary patch\nliteral 3\n'), []);
  assert.deepEqual(sameAsGit('-\t-\tapp/js/pages/a.js\0', parseDiff(diff({ 'app/js/pages/a.js': 'x' }))), ['app/js/pages/a.js']);
  const real = '0100' + '9182736'; // put together here so that the file itself holds no number
  assert.deepEqual(only('tests/a.test.mjs', `const p = '${real.replace(/^(.{4})(.{3})/, '$1 $2 ')}', q = '0100 000 0000';`, 'C12'), ['look']);
  assert.deepEqual(['.github/workflows/ci.yml', 'package.json', 'app/js/pages/a.js', '.claude/rules/hr.md'].map((f) => only(f, 'x', 'S10').length), [1, 1, 0, 0]);
  assert.deepEqual(hits({ 'tests/fixtures/a.json': `{"phone":"${real}","x":"01012345678","y":"01000000000"}` }), ['look C12']);
});

test('a test that is taken out, left out or runs alone', () => {
  assert.deepEqual(hits({ 'tests/e2e/a.spec.mjs': "test.only('x', f);" }), ['stop T6']);
  assert.deepEqual(hits({ 'tests/e2e/a.spec.mjs': "test.skip('x', f);" }), ['look T6']);
  assert.deepEqual(hits({ 'tests/e2e/a.spec.mjs': "test.skip(LIVE, 'the mock only');" }), []);
  assert.deepEqual(checkDiff('diff --git a/tests/a.test.mjs b/tests/a.test.mjs\ndeleted file mode 100644\n--- a/tests/a.test.mjs\n+++ /dev/null\n@@ -1 +0,0 @@\n-x\n').map((x) => x.level + ' ' + x.rule), ['look T6']);
});

test('a screen without its test or its line in the teacher’s map is pointed at', () => {
  const ui = { 'app/js/pages/a.js': "const b = U.Button({ label: 'احفظ' });" };
  assert.deepEqual(hits(ui), ['look T3', 'look §0-7']);
  assert.deepEqual(hits({ ...ui, 'tests/e2e/a.spec.mjs': 'x', 'app/js/pages/teach-map-data.js': 'x' }), []);
  assert.match(report(checkDiff(diff(ui))), /لازم يتصلّح:\*\* مفيش[\s\S]*بص عليه وقول ليه صح \(2\)/);
});

test('a package name is letters with a number, or three digits on their own', () => {
  assert.deepEqual(['ST33', 'AM-006', 'SF-004', 'B2b', '038'].filter((x) => !idOk(x)), []);
  assert.deepEqual(['am-006', '38', '0038', '../x', 'AM 006', '', undefined].filter(idOk), []);
});

test('every numbered comment has its answer in the request', () => {
  const list = '# الطابور\n\n## 1. AM-006 · v4\n\n| # | المطلوب | فين | خلص لما |\n|---|---|---|---|\n| 1 | صلّح السطر | `a.sql:17` | الاختبار ناجح |\n| 2 | غطّي الرقم | `b.ts` | «‹رقم›» بيظهر |\n\n### بص كمان\n\n| 3 | شيل الصورة | الـ diff | مفيش صور |\n\n## 2. AM-012 · v2\n\n| 1 | حاجة تانية | `c.js` | كذا |\n';
  assert.deepEqual(commentsOf(list, 'AM-006').map((c) => [c.n, c.what]), [[1, 'صلّح السطر'], [2, 'غطّي الرقم'], [3, 'شيل الصورة']]);
  assert.deepEqual([commentsOf(list, 'AM-012').length, commentsOf(list, 'AM-01').length, commentsOf(list, 'ST33').length], [1, 0, 0]);
  assert.equal(commentsOf('# answer-ST33-v1 — x\n| 4 | كذا | هنا | كده |\n', 'ST33')[0].n, 4);
  const asked = commentsOf(list, 'AM-006'); const row = (n, a) => `| ${n} | كذا | ${a} |\n`;
  assert.deepEqual(owed(row(1, 'اتعمل: a.sql:17') + row(2, 'مااتعملش: مستني قرار') + row(3, 'اتعمل'), asked), []);
  assert.deepEqual(owed(row(1, 'اتعمل') + row(2, '‹اتعمل: …›'), asked).map((x) => [x.level, /رقم (\d)/.exec(x.why)[1]]), [['stop', '2'], ['stop', '3']]);
  assert.match(owed('## 2. الشكل\n‹الصور›\n', [])[0].why, /1 مكان/);
  // the same by the command a review starts with
  const dir = mkdtempSync(join(tmpdir(), 'pkg-')); const put = (f, x) => { writeFileSync(join(dir, f), x); return join(dir, f); };
  try {
    const run = (said) => { const r = spawnSync(process.execPath, ['tools/package-check.mjs', '--diff', put('changes-AM-006-v4.diff', diff({ 'docs/zz-new.md': 'x' })), '--request', put('request-AM-006-v4.md', said), '--comments', put('list.md', list)], { encoding: 'utf8' }); return [r.status, /رقم 2 من غير رد/.test(r.stdout)]; };
    assert.deepEqual([run(row(1, 'اتعمل') + row(3, 'اتعمل')), run(row(1, 'اتعمل') + row(2, 'اتعمل') + row(3, 'اتعمل'))], [[1, true], [0, false]]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
