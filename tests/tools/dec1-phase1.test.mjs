import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
// Safwat's requests of 1 Dec — phase 1 (docs/superpowers/plans/2026-12-01-dec1-requests.md): the look and the names on the whole system.
//   1.1 [#8]  every card of a side drawer is the kit's DrawerCard — a green head, the title in cream, the light action, a shadow
//   1.2 [#17, #19] «تخصيص اللوحة» is «تخصيص التقارير» everywhere
//   1.3 [#4]  «حالة العميل» is «تقييم العميل»: جيد / متوسط / غير جيد shown, the saved values (سعيد / متوسط / متضايق) as they were
const root = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const lit = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
// every string literal of the pages, the adapters and the server functions (comments are not strings — the owner's old words stay quoted there)
function strings() {
  const out = [];
  const scan = (dir, base, ok) => { for (const f of readdirSync(new URL(dir, root))) {
    if (!ok(f)) continue; const src = read(dir + f).replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
    for (const m of src.matchAll(lit)) out.push([base + f, m[1] ?? m[2] ?? m[3] ?? '']);
  } };
  const js = (f) => f.endsWith('.js');
  scan('app/js/blocks/', 'blocks/', js); scan('app/js/pages/', 'pages/', js); scan('app/js/adapter/', 'adapter/', js);
  scan('supabase/functions/_shared/', '_shared/', (f) => /\.(js|ts)$/.test(f) && !f.endsWith('_test.ts'));
  for (const fn of readdirSync(new URL('supabase/functions/', root))) { if (fn.startsWith('_')) continue; scan('supabase/functions/' + fn + '/', fn + '/', (f) => f === 'index.ts'); }
  return out;
}

test('1.2: no string of the pages, the adapters or the server functions says «تخصيص اللوحة» — the button, the popup, the toast and the log say «تخصيص التقارير»', () => {
  const found = strings().filter(([, s]) => /تخصيص اللوحة|بلوكات اللوحة/.test(s)).map(([f, s]) => f + ': ' + s.slice(0, 60));
  assert.deepEqual(found, []);
  for (const page of ['app/index.html', 'app/portal/index.html']) assert.equal(/تخصيص اللوحة/.test(read(page)), false, page);
  const kit = read('app/js/blocks/14-kit.js'); const dash = read('app/js/blocks/25-page-dashboard.js');
  assert.match(kit, /label: 'تخصيص التقارير', icon: 'sliders', attrs: \{ 'data-pn-custom': key \}/);
  assert.match(kit, /title: 'تخصيص التقارير — ' \+ label/); assert.match(kit, /toast\('اتحفظ تخصيص التقارير'/);
  assert.match(dash, /'dashboard\.customize': 'تخصيص التقارير'/); assert.match(dash, /K\.form\(\{ title: 'تخصيص التقارير'/);
});

test('1.3: «تقييم العميل» — no string says «حالة العميل» / «عملاء متضايقين» / «التقييم والحالة»; the old words stay only as the saved values and what people say', () => {
  const all = strings();
  // Safwat 2 Dec (his drawing of the customers' element): «حالة العميل» is now the name of the customer's STAGE (استفسار … VIP) in a
  // report — that one label alone, in the catalogue's two copies and the shared filters; the mood never carries it
  // (and «الرد الآلي»'s inquiries — app/js/pages/autoreply.js — name the customers' data types as the catalogue does: 2026-12-06-autoreply-live.md)
  // (and the shared filters' server copy — _shared/customer-filters.js, letter for letter: «الرد الآلي»'s customers' answers, 4c2b)
  const STAGE_NAME = new Set(['pages/notif-catalog.js', '_shared/notif-catalog.js', 'pages/customer-filters.js', '_shared/customer-filters.js', 'pages/autoreply.js']);
  const named = all.filter(([f, s]) => /حالة العميل|عملاء متضايقين|متضايق أولاً|التقييم والحالة|العملاء الزعلانين/.test(s) && !(s === 'حالة العميل' && STAGE_NAME.has(f))).map(([f, s]) => f + ': ' + s.slice(0, 60));
  assert.deepEqual(named, []);
  for (const f of ['app/js/pages/notif-catalog.js', 'supabase/functions/_shared/notif-catalog.js']) assert.match(read(f), /\{ id: 'stages', (?:report: true, )?label: 'حالة العميل'/, f + ': the stage\'s type'); // a report's data type (0217 — `report` on each)
  // the saved values: only where the value itself is meant (the lists of values, the default shown names, the words people say, a comparison)
  // pages/customer-filters.js (phase 4.2): the one list of the filter's values, the words people say and the default shown names
  // pages/notif-catalog.js + its server copy (2 Dec): the states of «العملاء › تقييم العميل» are the saved values, shown by their names
  // _shared/customer-filters.js (its server copy) + _shared/ar-customers.js: the counts of «تقييم العملاء» by the saved values (4c2b)
  const VALUE_FILES = new Set(['adapter/cs.js', 'adapter/settings.js', 'blocks/17-page-settings.js', 'blocks/20-page-cs.js', 'pages/system-brain.js', 'pages/customer-filters.js', 'pages/notif-catalog.js', '_shared/notif-catalog.js', '_shared/customer-filters.js', '_shared/ar-customers.js']);
  const raw = all.filter(([f, s]) => (s === 'سعيد' || s === 'متضايق') && !VALUE_FILES.has(f)).map(([f, s]) => f + ': ' + s);
  assert.deepEqual(raw, []);
  assert.match(read('app/js/pages/customer-filters.js'), /S\.statusLabel\('mood', v\)/, 'the shared filters show the name through the settings too');
  const cs = read('app/js/blocks/20-page-cs.js');
  assert.match(cs, /\['upset', 'عملاء تقييمهم غير جيد'\]/); assert.match(cs, /'الأولوية \(VIP \+ تقييم غير جيد أولاً\)'/);
  assert.match(cs, /sec\('التقييم', reply \? link\('تعديل التقييم'/); assert.match(cs, /'تقييم الفريق للعميل \(اختياري\)'/);
  const camp = read('app/js/pages/cs-campaigns.js'); // the segments and the campaigns moved out of the block (Safwat 22 Dec — 2026-12-22-campaign-safety.md)
  assert.equal(((cs + camp).match(/'تقييم العميل'/g) || []).length >= 8, true, 'the column, the filter, the segment, the popup, the drawer and the sheets name it «تقييم العميل»');
  // what a row shows is the shown name (moodL), never the saved value
  assert.equal(/K\.Tag\(moodTone\(moodOf\((cu|c)\)\), moodOf\(/.test(cs + camp), false);
  const st = read('app/js/adapter/settings.js');
  assert.match(st, /mood: \{ 'سعيد': 'جيد', 'متضايق': 'غير جيد' \}/); assert.match(st, /STATUS_KINDS\.mood = \['سعيد', 'متوسط', 'متضايق'\]/);
  assert.match(read('app/js/blocks/17-page-settings.js'), /\{ id: 'mood', label: 'تقييم العميل' \}/);
  assert.match(read('app/js/blocks/17-page-settings.js'), /mood: \{ 'سعيد': 'جيد', 'متضايق': 'غير جيد' \}/, 'the lists page shows the same default names');
  // the assistants: the words people say still work and name the new choices; the old list name still opens the list in the settings chat
  const brain = read('app/js/pages/system-brain.js');
  for (const w of ['زعلان', 'متضايق', 'مبسوط', 'سعيد']) assert.match(brain, new RegExp(w + ": '(غير جيد|جيد)'"));
  assert.match(read('app/js/pages/chat-flow.js'), /\['mood', \/\(حال\(ه\|ات\)\|تقييم\(ات\)\?\) \(ال\)\?\(عميل\|عملاء\)/);
});

// WCAG 2.x relative luminance / contrast of two #rrggbb colours
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('1.1: the drawer card — one kit component, a green head with the cream title (AA), the light action (AA), the card shadow; every drawer uses it', () => {
  const css = read('app/css/app.css'); const token = (n) => { const m = new RegExp('--' + n + ':(#[0-9a-fA-F]{6})').exec(css); assert.ok(m, n); return m[1]; };
  const green = token('color-brand-default'); const cream = token('color-text-on-brand'); const beige = token('color-bg-container'); const dark = token('color-text-primary'); const gold = token('color-text-gold');
  assert.ok(contrast(cream, green) >= 4.5, 'the cream title on the green head: ' + contrast(cream, green).toFixed(2));
  assert.ok(contrast(dark, beige) >= 4.5, 'the light button\'s text: ' + contrast(dark, beige).toFixed(2));
  assert.ok(contrast(beige, green) >= 3, 'the light button against the green head (a UI part: 3:1): ' + contrast(beige, green).toFixed(2));
  assert.ok(contrast(gold, green) >= 3, 'the title\'s icon on the green head: ' + contrast(gold, green).toFixed(2));
  // the card: the head band, the title, the action and the shadow by tokens
  assert.match(css, /\.vsection\{[^}]*box-shadow:var\(--shadow-card\)/);
  assert.match(css, /\.vsection>\.head\{[^}]*background:var\(--color-brand-default\)/);
  assert.match(css, /\.vsection>\.head h3\{[^}]*color:var\(--color-text-on-brand\)/);
  assert.match(css, /\.vsection>\.head :is\(\.btn,\.btn-text\)\{background:var\(--color-bg-container\);border:1px solid var\(--color-border-default\);color:var\(--color-text-primary\)/);
  assert.equal(/\.vsection \.head>\.btn-text\{background:var\(--color-brand-default\)/.test(css), false, 'decision 59\'s green button is gone');
  assert.equal(/\.pn-s>\.pn-h>\.btn-text\{background:var\(--color-brand-default\)/.test(read('app/css/cs.css')), false);
  // one component: the kit builds it, the drawers call it
  const kit = read('app/js/blocks/10-ui-kit.js');
  assert.match(kit, /function DrawerCard\(title, action, \.\.\.kids\)/); assert.match(kit, /window\.IBUI = \{[^}]*\bDrawerCard\b/);
  const users = { 'app/js/blocks/28-app.js': /const section = U\.DrawerCard;/, 'app/js/blocks/15-page-hr.js': /const sec = U\.DrawerCard;/, 'app/js/blocks/20-page-cs.js': /function sec\(title, action, \.\.\.body\) \{ return U\.DrawerCard\(/, 'app/js/pages/lost-ui.js': /UU\.DrawerCard\('مفقودات'/ };
  for (const [f, re] of Object.entries(users)) assert.match(read(f), re, f);
  assert.match(read('app/js/blocks/20-page-cs.js'), /function psec\(icon, title, action, \.\.\.body\) \{ return U\.DrawerCard\(/);
  const app = read('app/js/blocks/28-app.js');
  for (const mark of ["U.DrawerCard({ cls: 'tk-ctx'", "U.DrawerCard({ cls: 'tk-ot', attrs: { 'data-ot-request': '' }", "U.DrawerCard({ cls: 'tk-ot', attrs: { 'data-hr-request': '' }"]) assert.ok(app.includes(mark), mark);
  // nobody builds a drawer section by hand any more
  for (const dir of ['app/js/blocks/', 'app/js/pages/']) for (const f of readdirSync(new URL(dir, root))) {
    if (!f.endsWith('.js') || f === '10-ui-kit.js') continue; const src = read(dir + f);
    assert.equal(/class: 'vsection'/.test(src), false, f + ' builds .vsection by hand'); assert.equal(/class: 'pn-s'\s*\}/.test(src) && /class: 'pn-h'/.test(src), false, f + ' builds .pn-s / .pn-h by hand');
  }
});
