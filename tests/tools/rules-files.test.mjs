import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Every session reads CLAUDE.md whole with every step, so it stays short: the rules of a subject live in .claude/rules/<topic>.md, which
// is read when one of its files is opened (`paths`). docs/superpowers/plans/2026-12-28-rules-light.md — it was 885 KB before.
const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(root + p, 'utf8'); const kb = (s) => Buffer.byteLength(s) / 1024;
const walk = (dir) => readdirSync(root + dir).flatMap((f) => { const p = dir + '/' + f;
  return f === 'node_modules' ? [] : statSync(root + p).isDirectory() ? walk(p) : [p]; });
const toRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '\0').replace(/\*/g, '[^/]*').replace(/\0/g, '.*') + '$');
const topics = readdirSync(root + '.claude/rules').filter((f) => f.endsWith('.md')).map((f) => { const text = read('.claude/rules/' + f);
  return { f, text, paths: [...(/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '').matchAll(/^ {2}- "([^"]+)"$/gm)].map((m) => m[1]) }; });
const code = ['app', 'supabase', 'storefront', 'tests', 'tools', 'services', '.github', 'design'].flatMap(walk);

// 30 KB: every session reads it whole with every step (it was 45 while the branches opened before the move were still landing)
test('CLAUDE.md stays short: at most 30 KB and 200 lines', () => {
  const t = read('CLAUDE.md');
  assert.ok(kb(t) <= 30, `CLAUDE.md is ${kb(t).toFixed(1)} KB: put the rule in its topic, .claude/rules/<topic>.md`);
  assert.ok(t.split('\n').length <= 200, 'CLAUDE.md has more than 200 lines: put the rule in its topic, .claude/rules/<topic>.md');
});

// a topic whose branch is not merged yet says `<!-- coming: #… -->`
test('every topic says which files it is for, each of its paths is really there, and it is at most 64 KB', () => {
  for (const { f, text, paths } of topics) {
    assert.ok(paths.length, f + ': no `paths` — it would be read by every session with every step');
    if (!text.includes('<!-- coming:')) for (const p of paths) assert.ok(code.some((c) => toRe(p).test(c)), `${f}: no file matches "${p}"`);
    assert.ok(kb(text) <= 64, `${f} is ${kb(text).toFixed(1)} KB: shorten its old items, or cut the topic in two`);
  }
});

test('the index of CLAUDE.md and the topics are the same list', () => {
  const t = read('CLAUDE.md');
  for (const { f } of topics) if (f !== 'block-28.md') assert.ok(t.includes('`' + f + '`'), f + ' is not in the table of CLAUDE.md');
  for (const m of t.matchAll(/^\|[^|]+\| `([a-z0-9-]+\.md)` \|/gm)) assert.ok(topics.some((x) => x.f === m[1]), 'CLAUDE.md names a topic that is not there: ' + m[1]);
});

test('every block, page, adapter and server file belongs to a topic', () => {
  const res = topics.flatMap((x) => x.paths).map(toRe);
  const mine = code.filter((p) => /^app\/js\/(blocks|pages|adapter)\/.+\.js$/.test(p) || (/^supabase\/functions\/.+\.(js|ts)$/.test(p) && !p.includes('/_test/')));
  assert.deepEqual(mine.filter((p) => !res.some((r) => r.test(p))), [], 'add these to `paths` of their topic in .claude/rules/');
});
