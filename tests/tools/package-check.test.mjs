// tools/package-check.mjs: each rule stops the mistake that really sent a package back, and says nothing about the right way to write it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDiff, parseDiff, report } from '../../tools/package-check.mjs';

const diff = (files) => Object.entries(files).map(([f, body]) => { const l = body.replace(/\n$/, '').split('\n'); return `diff --git a/${f} b/${f}\nnew file mode 100644\n--- /dev/null\n+++ b/${f}\n@@ -0,0 +1,${l.length} @@\n${l.map((x) => '+' + x).join('\n')}\n`; }).join('');
const hits = (files, base) => checkDiff(diff(files), base).map((x) => x.level + ' ' + x.rule);
const only = (file, body, rule) => checkDiff(diff({ [file]: body })).filter((x) => x.rule === rule).map((x) => x.level);

test('the diff is read with its line numbers, old lines and context left out', () => {
  const [f] = parseDiff('diff --git a/app/js/pages/a.js b/app/js/pages/a.js\n--- a/app/js/pages/a.js\n+++ b/app/js/pages/a.js\n@@ -10,3 +10,3 @@ x\n same\n-old alert(1)\n+new line\n same\n');
  assert.deepEqual(f, { file: 'app/js/pages/a.js', isNew: false, gone: false, binary: false, removed: 1, added: [{ n: 11, text: 'new line' }] });
});

test('the browser popups, the old colour names, a colour by hand, text under 11px', () => {
  assert.deepEqual(only('app/js/pages/a.js', "if (confirm('x')) go();", 'U1'), ['stop']);
  assert.deepEqual(only('app/js/pages/a.js', "K.confirm({}); U.Modal({}); // confirm('x')", 'U1'), []);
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
  assert.deepEqual(only('supabase/functions/x/index.ts', "const H = { 'access-control-allow-headers': 'content-type' };", 'S7'), ['stop']);
  assert.deepEqual(only('supabase/functions/x/index.ts', "const H = { 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };", 'S7'), []);
});

test('a write on the shop has the gate inside its own function', () => {
  const fn = (gate) => `async function productsStyle(ctx) {\n${gate ? '  if (!pushEnabled(ctx)) return skip();\n' : ''}  await ctx.woo.put('products/1', {});\n}`;
  assert.deepEqual(only('supabase/functions/woo-sync/index.ts', fn(false), 'S2'), ['stop']);
  assert.deepEqual(only('supabase/functions/woo-sync/index.ts', fn(true), 'S2'), ['look']);
});

test('a migration: RLS, grants, search_path, WHERE, its test and its number', () => {
  const bad = "create table if not exists public.mkt_x (id int);\ncreate or replace function public.mkt_x_go() returns void language plpgsql security definer as $$ begin update public.mkt_x set id = 1; end $$;\ncreate view public.mkt_v as select 1;";
  const good = "create table if not exists public.mkt_x (id int);\nalter table public.mkt_x enable row level security;\ngrant select on public.mkt_x to authenticated;\ncreate or replace function public.mkt_x_go() returns void language plpgsql security definer set search_path = public as $$ begin update public.mkt_x set id = 1 where true; insert into public.mkt_x values (1) on conflict (id) do update set id = 2; end $$;\nrevoke execute on function public.mkt_x_go() from public, anon;\ncreate trigger t after insert or update on public.mkt_x for each row execute function public.mkt_x_go();\ncreate view public.mkt_v with (security_invoker = true) as select 1;\n-- its section in data_wipe_map()\nselect data_wipe_map();";
  const f = 'supabase/migrations/0450_mkt_x.sql'; const base = { migrations: ['0442_own_vendor.sql'], reserved: '0446–0459 free' };
  assert.deepEqual(hits({ [f]: bad }, base).filter((x) => /^stop/.test(x)).sort(), ['stop D2', 'stop D2', 'stop D3', 'stop D4', 'stop D5', 'stop D9']);
  assert.deepEqual(hits({ [f]: good, 'supabase/tests/rls_mkt_x.sql': 'select 1;' }, base), []);
  assert.deepEqual(hits({ 'supabase/migrations/0442_mine.sql': 'select 1;', 'supabase/tests/a.sql': 'select 1;' }, base), ['stop P4']);
  assert.deepEqual(hits({ 'supabase/migrations/0470_mine.sql': 'select 1;', 'supabase/tests/a.sql': 'select 1;' }, base), ['stop P4']);
});

test('what the merge makes itself is never in the diff, and a real phone number is looked at', () => {
  assert.deepEqual(hits({ 'tools/blocks.lock.json': '{}', 'docs/superpowers/blocks-log.md': 'x', 'CLAUDE.md': 'x' }), ['stop P1', 'stop P1', 'stop P1']);
  const real = '0100' + '9182736'; // put together here so that the file itself holds no number
  assert.deepEqual(hits({ 'tests/fixtures/a.json': `{"phone":"${real}","x":"01012345678","y":"01000000000"}` }), ['look C12']);
});

test('a screen without its test or its line in the teacher’s map is pointed at', () => {
  const ui = { 'app/js/pages/a.js': "const b = U.Button({ label: 'احفظ' });" };
  assert.deepEqual(hits(ui), ['look T3', 'look §0-7']);
  assert.deepEqual(hits({ ...ui, 'tests/e2e/a.spec.mjs': 'x', 'app/js/pages/teach-map-data.js': 'x' }), []);
  assert.match(report(checkDiff(diff(ui))), /لازم يتصلّح:\*\* مفيش[\s\S]*بص عليه وقول ليه صح \(2\)/);
});
