import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
// owner batch 14 Nov (decision 11): an icon name the kit does not know draws nothing (ICONS[name] → d="undefined") — the CS
// «ملف العميل» toggle was invisible that way. Every Icon('x') / icon: 'x' in the blocks and the pages must be in block 10's ICONS.
const root = new URL('../../app/js/', import.meta.url);
const kit = readFileSync(new URL('blocks/10-ui-kit.js', root), 'utf8');
const body = kit.slice(kit.indexOf('const ICONS = {'), kit.indexOf('};', kit.indexOf('const ICONS = {')));
const names = new Set([...body.matchAll(/(?:^|[\s,{])([A-Za-z][A-Za-z0-9]*)\s*:\s*['"]/g)].map((m) => m[1]));
test('every icon the pages name exists in the kit', () => {
  const missing = [];
  for (const dir of ['blocks', 'pages']) {
    for (const f of readdirSync(new URL(dir + '/', root)).filter((x) => x.endsWith('.js'))) {
      const t = readFileSync(new URL(dir + '/' + f, root), 'utf8');
      for (const m of t.matchAll(/(?:Icon\(|icon:\s*)'([A-Za-z][A-Za-z0-9]*)'/g)) if (!names.has(m[1])) missing.push(m[1] + ' in ' + f);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(names.has('panel') && names.has('upload'), 'the names added on 14 Nov');
});

// Safwat 12 Dec (the flows' test on the live site): names chosen in a ternary — Icon(open ? 'up' : 'down') — or passed through a page's own
// helper — noteRow('info', …) — drew empty icons and console errors on «تفاصيل الكامبين»; the first argument is read whole now
// (a name compared — x === 'bad' — or a call's own argument — querySelector('svg') — is not an icon)
const firstArg = (s, i) => { let d = 0, out = ''; for (; i < s.length; i++) { const c = s[i]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d === 0) break; d--; } else if (c === ',' && d === 0) break; out += c; } return out; };
test('every icon named in a ternary or through a page helper exists in the kit', () => {
  const missing = [];
  for (const dir of ['blocks', 'pages']) {
    for (const f of readdirSync(new URL(dir + '/', root)).filter((x) => x.endsWith('.js'))) {
      const t = readFileSync(new URL(dir + '/' + f, root), 'utf8');
      const scan = (a) => { for (const q of a.matchAll(/(===?\s*|!==?\s*|\[\s*|\w\(\s*)?'([A-Za-z][A-Za-z0-9]*)'/g)) if (!q[1] && !names.has(q[2])) missing.push(q[2] + ' in ' + f + ': ' + a.trim().slice(0, 60)); };
      for (const m of t.matchAll(/\bIcon\(/g)) scan(firstArg(t, m.index + 5));
      for (const m of t.matchAll(/\b(?:noteRow|grpHead)\(/g)) scan(firstArg(t, m.index + m[0].length));
      for (const m of t.matchAll(/\bicon:\s*(?=[^\s'])/g)) scan(firstArg(t, m.index + m[0].length)); // a non-literal icon: (the literal ones above)
    }
  }
  assert.deepEqual(missing, []);
});
