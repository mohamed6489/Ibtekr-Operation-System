import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { FILES, OUT, build, cssFor } from '../../tools/imagine/embed.mjs';
// app/imagine-embed.js (decision 25 in docs/superpowers/plans/2026-12-23-imagine.md) is made from the customer page's own files and committed:
// nothing is built at deploy time, so a change in those files without «node tools/imagine/embed.mjs» would leave the store on the old page.
const app = (p) => readFileSync(new URL('../../app/' + p, import.meta.url), 'utf8');
test('app/imagine-embed.js is made from the files as they are now — node tools/imagine/embed.mjs', () => { assert.ok(app(OUT) === build(), 'old: run node tools/imagine/embed.mjs'); });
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
