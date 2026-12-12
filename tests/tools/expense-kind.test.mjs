import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
// Safwat 2 Dec — «غير اسم القسم الفرعي "المصروفات" جوه المصروفات القسم الرئيسي لكلمة مصاريف و كذلك في السحب و الإيداع … لان المصاريف و
// المرتبات و الاشتراكات و الاعلانات جزء من المصروفات … وكمان في التقارير تبقا مصاريف بدل مصروفات»
// (docs/superpowers/plans/2026-12-02-expense-kind-name.md): the expense kind «المصروفات» shows as «المصاريف»; the section — the tab,
// the totals, the lists of all four — stays «المصروفات»; and the value saved on every expense is what it was.
const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const lit = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
function strings() {
  const out = [];
  for (const [dir, base] of [['app/js/blocks/', 'blocks/'], ['app/js/pages/', 'pages/'], ['app/js/adapter/', 'adapter/']]) for (const f of readdirSync(new URL(dir, root))) {
    if (!f.endsWith('.js')) continue; const src = read(dir + f).replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    for (const m of src.matchAll(lit)) out.push([base + f, m[1] ?? m[2] ?? m[3] ?? '']);
  }
  return out;
}

test('the kind shows as «المصاريف» by default — the same default in the settings adapter, the lists page and the reports\' reader', () => {
  const st = read('app/js/adapter/settings.js');
  assert.match(st, /SHOWN_DEF = \{ expense: \{ 'المصروفات': 'المصاريف' \}/);
  assert.match(read('app/js/blocks/17-page-settings.js'), /expense: \{ 'المصروفات': 'المصاريف' \} \};/, 'the lists page shows the same default name');
  assert.match(read('app/js/pages/agent-ready.js'), /k === 'المصروفات' \? 'المصاريف' : k\)/, 'the reader\'s own fallback (no settings loaded) says the same');
  // the adapter itself: the default, the admin's own name over it, and the value's own word written back
  const mk = (labels) => { const window = { IBDirectory: { me: () => null, perm: () => 'N' } }; const document = { dispatchEvent() {}, addEventListener() {} };
    runInNewContext(st, { window, document, CustomEvent: class {}, Event: class {}, console, Promise, Object, Array, String, JSON, Math, Date, Number, Map, Set, RegExp, setTimeout, clearTimeout });
    window.IBSettings.data.public = { lists: { labels } }; return window.IBSettings; };
  assert.equal(mk({}).statusLabel('expense', 'المصروفات'), 'المصاريف');
  assert.equal(mk({}).statusLabel('expense', 'المرتبات'), 'المرتبات'); assert.equal(mk({}).statusLabel('expense', 'الإعلانات'), 'الإعلانات');
  assert.equal(mk({ expense: { 'المصروفات': 'مصاريف عامة' } }).statusLabel('expense', 'المصروفات'), 'مصاريف عامة');
  assert.equal(mk({ expense: { 'المصروفات': 'المصروفات' } }).statusLabel('expense', 'المصروفات'), 'المصروفات', 'the admin may write the old word back');
});

test('the value saved on an expense is what it was: the page\'s lists of values, the server\'s and the database\'s still say «المصروفات»', () => {
  assert.match(read('app/js/blocks/02-accounts-domain.js'), /const CATEGORIES = Object\.freeze\(\['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'\]\)/);
  assert.match(read('app/js/adapter/settings.js'), /STATUS_KINDS\.expense = \['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات', 'شحن'\]/); // + «شحن» (shipping task 4 — 0238)
  assert.match(read('supabase/functions/_shared/ai-assistant.js'), /CATEGORIES = \['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'\]/);
  assert.match(read('app/js/blocks/28-app.js'), /GEN_CAT = 'المصروفات'/); assert.match(read('app/js/pages/ship-popup.js'), /category: 'المصروفات'/);
  // (the auto-reply's starters — 0223 — say «المصاريف» in their names and texts, the word shown; what matters is the saved value)
  assert.ok(!readdirSync(new URL('supabase/migrations/', root)).some((f) => /(update|insert\s+into)\s+public\.acc_expenses\b[^;]*مصاريف|category\s*(=|in\s*\()\s*'[^']*مصاريف/i.test(read('supabase/migrations/' + f))), 'no migration renames the value');
});

test('no string lists the four kinds with the old word, and what shows a kind goes through its name', () => {
  const all = strings();
  const lists = all.filter(([, s]) => /المرتبات\s*(،|و|·|,)\s*(ال)?مصروفات|المرتبات والمصروفات/.test(s)).map(([f, s]) => f + ': ' + s.slice(0, 70));
  assert.deepEqual(lists, []);
  const app = read('app/js/blocks/28-app.js');
  assert.match(app, /category: 'النوع إيه؟ \(المرتبات، المصاريف، الاشتراكات، الإعلانات\)'/);
  assert.match(app, /D\.BASE_CATEGORIES\.map\(expLabel\)\.join\(' و'\)/); assert.match(app, /D\.BASE_CATEGORIES\.map\(expLabel\)\.join\(' · '\)/);
  assert.match(app, /\.map\(\(c\) => \(\{ value: c, label: expLabel\(c\) \}\)\)/, 'the «النوع» list of «سحب / إيداع»');
  assert.match(app, /expLabel\(e\.category\), e\.beneficiaryName/, 'the type column of «سجل المصروفات التفصيلي»');
  assert.match(app, /name: expLabel\(c\), value: tot\.byCategory\[c\]\.amount/, 'the four cards');
  const dash = read('app/js/blocks/25-page-dashboard.js');
  assert.match(dash, /\.map\(\(c\) => \[expL\(c\), money\(E\.byCategory\[c\]\.amount\)\]\)/); assert.match(dash, /label: expL\(c\), value: money\(E\.byCategory\[c\]\.amount\)/);
  assert.match(read('app/js/pages/system-read.js'), /kindL\(k\) \+ ' ' \+ money\(v\)/); assert.match(read('app/js/pages/system-read.js'), /kindL\(e\.category\), e\.beneficiary/);
  assert.match(read('app/js/pages/agent-ready.js'), /\[fmt\(e\.date\), kindL\(e\.category\), n0\(e\.amount\)/);
  assert.match(read('app/js/pages/ship-popup.js'), /statusLabel\('expense', 'المصروفات'\)/);
  // the section's own name is untouched: the tab, the totals, the log's tab, the detailed table
  assert.match(app, /\{ id: 'expenses', label: 'المصروفات' \}/); assert.match(app, /'إجمالي المصروفات'/); assert.match(app, /title: 'سجل المصروفات التفصيلي'/);
  assert.match(app, /title: 'تفاصيل المصروفات'/); assert.match(app, /title: 'المصروفات حسب النوع'/);
});

test('the alerts\' and the reports\' catalogue: «الحسابات › مصاريف» beside مرتبات · اشتراكات · إعلانات — the two copies alike; a report narrows by the kind\'s name or its value', () => {
  const page = read('app/js/pages/notif-catalog.js'); const fn = read('supabase/functions/_shared/notif-catalog.js');
  assert.equal(page, fn);
  assert.match(page, /\{ id: 'expenses', label: 'مصاريف', kind: 'event'/); assert.equal(/label: 'مصروفات'/.test(page), false);
  const w = {}; runInNewContext(read('app/js/pages/report-ask.js'), { window: w, self: w, globalThis: w, module: undefined, console, Object, Array, String, JSON, Math, Date, Number, Map, Set, RegExp, Promise });
  const RA = w.IBReportAsk; assert.ok(RA && typeof RA.narrow === 'function');
  const src = { expenses: [{ category: 'المصروفات', amount: 5 }, { category: 'المرتبات', amount: 9 }, { category: 'إيجار', amount: 2 }] };
  const cats = (s) => Array.from(s.expenses, (e) => e.category);
  assert.deepEqual(cats(RA.narrow(src, 'accounts', ['المصروفات'])), ['المصروفات']); // a report saved before the rename
  w.IBSettings = { statusLabel: (k, v) => (k === 'expense' && v === 'المصروفات' ? 'المصاريف' : v) };
  assert.deepEqual(cats(RA.narrow(src, 'accounts', ['المصاريف'])), ['المصروفات']); // … and one picked by the name it shows by
  assert.deepEqual(cats(RA.narrow(src, 'accounts', ['المصاريف', 'إيجار'])), ['المصروفات', 'إيجار']);
});

test('the expenses sheet («الملفات»): «النوع» goes out by the kind\'s name and comes back by it — or by the value\'s own word (an older sheet)', () => {
  const app = read('app/js/blocks/28-app.js');
  assert.match(app, /category: expLabel\(e\.category\), direction:/, 'a row of the sheet');
  assert.match(app, /options: D\.CATEGORIES\.map\(expLabel\), alias: expAlias\(\), required: true/, 'the cell\'s list and its other words');
  assert.match(app, /filter: \{ key: 'category', label: 'النوع', options: \(\) => D\.CATEGORIES\.map\(expLabel\) \}/, 'the export\'s filter matches the rows it shows');
  assert.match(app, /category: expIn\(d\.category\)/, 'read back to the value the server knows');
  assert.match(app, /rows\.push\(\['النوع', expLabel\(cmd\.category\)\]\)/, 'the assistant\'s summary of an expense');
  // the activity line of an expense is a record: it keeps the value (tests/adapter/accounts.test.mjs pins its text)
  assert.match(read('app/js/adapter/accounts.js'), /const detail = \[v\.category \|\| v\.type \|\| v\.account \|\| ''/);
});
