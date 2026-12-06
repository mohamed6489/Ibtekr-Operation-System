import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROLE_ID, AGENT_ID } from '../../tools/autoreply-proto/export.mjs';
import SEED from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي» on live (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 2): the page shows the roles and the assistants by
// their names and keeps them by their ids — its maps are the same as the ones 0223's seed was written with (tools/autoreply-proto/
// export.mjs), and the seed module is the migration's rows (one per id, the same count).
const page = readFileSync(new URL('../../app/js/pages/autoreply.js', import.meta.url), 'utf8');
const mapOf = (name) => {
  const m = new RegExp('const ' + name + ' = \\{([^}]*)\\}').exec(page); assert.ok(m, name + ' in the page');
  return Object.fromEntries([...m[1].matchAll(/'([^']+)':\s*'([^']+)'/g)].map((x) => [x[1], x[2]]));
};

test('the page\'s role and assistant ids = the export\'s', () => {
  assert.deepEqual(mapOf('ROLE_ID'), ROLE_ID);
  assert.deepEqual(mapOf('AGENT_ID'), AGENT_ID);
});

test('the seed module = 0223\'s seed rows: the same ids, roles by id only', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0223_autoreply_seed.sql', import.meta.url), 'utf8');
  const ids = [...sql.matchAll(/^\s*\('(a2230000-0000-4000-8000-\d{12})', '(customers|makers|team)', '(reply|ask|req)'/gm)].map((m) => m[1]);
  assert.equal(ids.length, SEED.items.length); assert.deepEqual(ids, SEED.items.map((r) => r.id));
  const roleIds = new Set(Object.values(ROLE_ID).concat(['@self', '']));
  for (const r of SEED.items) {
    for (const x of [r.spec.team, r.spec.after && r.spec.after.team].concat((r.spec.approval && r.spec.approval.roles) || [])) assert.ok(x == null || roleIds.has(x), r.name + ': ' + x);
    assert.equal(r.spec.channels, undefined, r.name + ': no demo numbers in the seed');
  }
});
