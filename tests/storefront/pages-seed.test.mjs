// SF-013 · the seed the site is looked at with: every page of the fixture becomes one row of sf_pages, with its
// blocks, its day and its section, and a word carrying a quote does not break the statement.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { onePerPath, seedSql } from '../../tools/storefront/pages-seed.mjs';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/pages-2026-12.json', import.meta.url), 'utf8'));
const sql = seedSql(fixture.pages);

test('the seed writes one row per address, and every post says which section it sits in', () => {
  const rows = sql.split('\n').filter((line) => line.startsWith('  ('));
  assert.equal(rows.length, onePerPath(fixture.pages).length, 'one row a page');
  assert.equal(new Set(onePerPath(fixture.pages).map((page) => page.path)).size, rows.length, 'no address twice');
  const posts = onePerPath(fixture.pages).filter((page) => page.kind === 'post');
  assert.ok(posts.length > 50, `${posts.length} articles`);
  const lost = posts.filter((page) => !page.topic || !page.topic.to);
  assert.deepEqual(lost.map((page) => page.path), [], 'every article carries its section');
});

test('the two sections hold the articles the old site had', () => {
  const posts = onePerPath(fixture.pages).filter((page) => page.kind === 'post');
  const count = (to) => posts.filter((page) => page.topic && page.topic.to === to).length;
  assert.equal(count('/category/decoration/'), 12);
  assert.equal(count('/category/inspiration/'), 21);
});

test('a word carrying a quote is doubled, so the statement still says what the page said', () => {
  const one = seedSql([{ path: '/x/', kind: 'page', lang: 'en', title: "Ibtekr's shop", blocks: [] }]);
  assert.match(one, /'Ibtekr''s shop'/);
  assert.doesNotMatch(one, /'Ibtekr's shop'/);
});

test('the seed is one statement that a page already there is brought up to date by', () => {
  assert.match(sql, /insert into public\.sf_pages/);
  assert.match(sql, /on conflict \(path\) do update set/);
  assert.equal(sql.split('begin;').length, 2, 'one transaction');
  assert.match(sql, /::jsonb/, 'the blocks go in as jsonb');
});
