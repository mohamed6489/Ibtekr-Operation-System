// Safwat 22 Dec: «انا عايز كل ال صح الزرقاء دي يبقي لونها اخضر ماشي بهوية السيستم — صلحها ف السيستم كله» — every native tick
// (checkbox, radio, range) takes the system's green from one rule on <html>: inherited by every page and popup, and it follows
// «الهوية البصرية» (the identity colors are set on <html> too). No other accent colour, but the danger zone's red boxes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const filesOf = (dir, ext) => fs.readdirSync(path.join(ROOT, dir), { recursive: true })
  .filter((f) => f.endsWith(ext) && !f.split(path.sep).includes('vendor')).map((f) => path.join(dir, f))
  // «تخيّل مع ابتكر» is the customer's page outside the system, the prototype's own design as is (decision 13 in 2026-12-23-imagine.md)
  .filter((f) => !OUTSIDE.includes(f) && !f.startsWith(path.join('app', 'js', 'pages', 'imagine') + path.sep));
const OUTSIDE = [path.join('app', 'css', 'imagine.css'), path.join('app', 'imagine.html')];
const BRAND = 'var(--color-brand-default)';
const KEEP = [{ file: path.join('app', 'css', 'settings.css'), v: 'var(--color-error-text)' }]; // «منطقة الخطر»: red on purpose

test('every native tick is the system green: one rule on <html>, and no other accent colour', () => {
  const app = fs.readFileSync(path.join(ROOT, 'app/css/app.css'), 'utf8');
  assert.match(app, /\nhtml\{[^}]*accent-color:var\(--color-brand-default\)/);
  const found = [];
  for (const f of [...filesOf('app/css', '.css'), ...filesOf('app/js', '.js'), ...filesOf('app', '.html')]) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of src.matchAll(/accent-color\s*:\s*([^;}"'\n]+)|accentColor\s*[:=]\s*([^;,)}\n]+)/g)) found.push({ file: f, v: (m[1] || m[2]).trim() });
  }
  assert.ok(found.some((d) => d.file === path.join('app', 'css', 'app.css') && d.v === BRAND));
  const odd = found.filter((d) => d.v !== BRAND && !KEEP.some((k) => k.file === d.file && k.v === d.v));
  assert.deepEqual(odd, []);
});
