// 0309 — Instinct's rule sections as ai_agent_kb rows: every row fits the table's checks and names a built-in assistant.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/0309_ai_role_rules.sql', import.meta.url), 'utf8');
const AGENTS = ['manager', 'designer', 'dev', 'buyer', 'stock', 'cs', 'makers', 'accountant', 'hr', 'content'];
const rows = [...sql.matchAll(/\(\d+, '([a-z]+)', '((?:[^']|'')*)', '((?:[^']|'')*)'\)/g)].map((m) => ({ agent: m[1], title: m[2], body: m[3].replace(/''/g, "'") }));

test('0309: ten rows, one per built-in assistant, within ai_agent_kb limits', () => {
  assert.equal(rows.length, 10);
  assert.deepEqual([...new Set(rows.map((r) => r.agent))].sort(), [...AGENTS].sort());
  for (const r of rows) {
    assert.ok(r.title.length <= 80 && !/[<>]/.test(r.title), r.title);
    assert.ok(r.body.length > 0 && r.body.length <= 1500 && !/[<>]/.test(r.body), r.agent);
  }
  assert.match(sql, /not exists \(select 1 from public\.ai_agent_kb k/);
});
