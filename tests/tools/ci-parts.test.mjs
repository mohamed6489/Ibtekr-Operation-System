// CI runs the browser tests in parts (.github/workflows/ci.yml): a part that is missing would leave its specs unrun with everything green.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const ci = read('.github/workflows/ci.yml');
const config = read('tests/playwright.config.mjs');
const projects = [...config.matchAll(/\{ name: '([a-z]+)', test(Ignore|Match): WALKS, use \}/g)];
const WALKS = new RegExp(/const WALKS = \/(.+)\/;/.exec(config)[1]);

test('every project of the browser tests has all of its parts in CI, each once', () => {
  assert.equal((config.match(/name: '/g) ?? []).length, projects.length, 'a project this test does not read');
  const parts = [...ci.matchAll(/- \{ project: ([a-z]+), shard: (\d+)\/(\d+) \}/g)].map(([, project, i, of]) => ({ project, i: Number(i), of: Number(of) }));
  assert.deepEqual([...new Set(parts.map((p) => p.project))].sort(), projects.map((p) => p[1]).sort());
  for (const [, name] of projects) {
    const own = parts.filter((p) => p.project === name);
    assert.deepEqual(own.map((p) => `${p.i}/${p.of}`), Array.from({ length: own.length }, (_, k) => `${k + 1}/${own.length}`), name);
  }
  assert.match(ci, /npm run e2e -- --project=\$\{\{ matrix\.project \}\} --shard=\$\{\{ matrix\.shard \}\}/);
});

test('a spec is in one project only: what «walks» takes is what «chromium» leaves', () => {
  assert.deepEqual(projects.map((p) => `${p[1]} ${p[2]}`).sort(), ['chromium Ignore', 'walks Match']);
  const walks = readdirSync(new URL('../e2e/', import.meta.url)).filter((f) => WALKS.test(f));
  for (const f of ['ui-rhythm.spec.mjs', 'touch-targets.spec.mjs', 'layer-keys.spec.mjs']) assert.ok(walks.includes(f), f);
});

test('«test» — the check a merge waits for — needs the unit tests and every part', () => {
  const job = ci.slice(ci.indexOf('\n  test:\n'), ci.indexOf('\n  db:\n'));
  assert.match(job, /needs: \[unit, e2e\]/);
  assert.match(job, /test "\$\{\{ needs\.unit\.result \}\} \$\{\{ needs\.e2e\.result \}\}" = "success success"/);
});
