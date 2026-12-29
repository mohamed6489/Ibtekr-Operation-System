import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
import { BUTTONS, FILES, OUT, SELLER, build, buildButtons, buildSeller, cssFor } from '../../tools/imagine/embed.mjs';
// app/imagine-embed.js (decision 25 in docs/superpowers/plans/2026-12-23-imagine.md) is made from the customer page's own files and committed:
// nothing is built at deploy time, so a change in those files without «node tools/imagine/embed.mjs» would leave the store on the old page.
const app = (p) => readFileSync(new URL('../../app/' + p, import.meta.url), 'utf8');
test('app/imagine-embed.js is made from the files as they are now — node tools/imagine/embed.mjs', () => { assert.ok(app(OUT) === build(), 'old: run node tools/imagine/embed.mjs'); });
test('app/imagine-buttons.js — the line on every page of the store (decision 34) — is made from its files as they are now, small, and carries no key at all', () => {
  const js = app(BUTTONS); assert.ok(js === buildButtons(), 'old: run node tools/imagine/embed.mjs'); assert.ok(js.length < 16 * 1024, 'every visitor downloads it: ' + (js.length / 1024).toFixed(1) + ' KB');
  assert.ok(!/anon|service_role|sb_|apikey/i.test(js)); assert.ok(!/\beval\b|new Function|document\.write/.test(js)); new Function(js); // it reads
});
test('the embed carries the public key only, and nothing of the team\'s panel', () => {
  const js = app(OUT); assert.ok(!/service_role|sb_secret|IBImagineAdmin\s*=|admin-overview/.test(js)); assert.match(js, /supabaseAnonKey/);
  assert.ok(js.length < 300 * 1024, 'the store\'s visitors download it: ' + (js.length / 1024).toFixed(0) + ' KB');
});
test('the page asks the frame, never the store\'s document: its own boxes are inside a shadow root', () => {
  for (const f of FILES.filter((x) => !/frame|boot|api|site-cart/.test(x))) assert.ok(!/document\.(getElementById|querySelector|querySelectorAll|title|documentElement\.lang)/.test(app(f)), f + ' reads the document directly — use IBImagineFrame');
});
test('cssFor keeps what the page writes (a class made in the code by its family) and drops the rest', () => {
  const css = cssFor('.a{x:1}.b,.a .c{y:2}@media (max-width:9px){.b{z:3}.ban-green{k:1}}@keyframes sk{0%{o:0}}.a:not(.on){q:1}', "class=\"a\" `ban-${tone}`");
  assert.match(css, /\.a\{x:1\}/); assert.ok(!/\.b\b/.test(css)); assert.match(css, /@media \(max-width:9px\)\{\.ban-green\{k:1\}/); assert.match(css, /@keyframes sk/); assert.match(css, /\.a:not\(\.on\)/);
});
test('app/smart-seller.js — «البائع الذكي» on every page of the store (task 2 of 2026-12-26-smart-seller.md) — is made from its files, small, no key, no eval', () => {
  const js = app(SELLER); assert.ok(js === buildSeller(), 'old: run node tools/imagine/embed.mjs'); assert.ok(js.length < 32 * 1024, 'every visitor downloads it: ' + (js.length / 1024).toFixed(1) + ' KB');
  assert.ok(!/anon|service_role|sb_|apikey/i.test(js)); assert.ok(!/\beval\b|new Function|document\.write/.test(js)); new Function(js);
});
// WP Rocket (the store's) copies a script that comes from outside and serves the copy from the store — an old one after our next change, and one
// that does not know our address — unless its tag says data-no-minify; «nowprocket» only stops its delay (dynamic-lists.json of 3.24)
test('every line the system hands out for the store says «no copy» to WP Rocket: the panels and the written steps', () => {
  const root = new URL('../../', import.meta.url), js = readdirSync(new URL('app/js/pages', root), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => 'app/js/pages/' + f);
  const lines = [...js, 'docs/superpowers/plans/2026-12-23-imagine.md', 'docs/superpowers/plans/2026-12-26-smart-seller.md'].flatMap((f) => [...readFileSync(new URL(f, root), 'utf8').matchAll(/<script src="https:\/\/operation-system\.ibtekr\.club\/([\w-]+\.js)"[^>]*>/g)].map((m) => [f, m[1], m[0]]));
  assert.deepEqual([...new Set(lines.map((l) => l[1]))].sort(), [BUTTONS, OUT, SELLER].sort()); // the three files of the store, each with its line
  for (const [f, , tag] of lines) assert.match(tag, / data-no-minify="1"/, f + ': ' + tag);
});
