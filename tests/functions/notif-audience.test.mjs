// The recipients' level (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-alert-timing.md decision 6: «بعد ماختار الادوار … المستوي
// مدير او موظف او الكل»): a rule writes to the members of its roles at the level it asks for — «الكل» everyone (the default: every rule
// saved before), «مدير» the main role's managers, «موظف» the main role's employees and whoever has the role as an extra one (an extra
// role counts as «موظف» — 0096); «الإدارة» always when it is among the roles; the element's page closed to a member = nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recipients, writePlan } from '../../supabase/functions/_shared/notif-engine.js';

const ROLES = [
  { id: 'admin', permissions: {} },
  { id: 'ops', permissions: { 'orders.view': 'F' } },
  { id: 'cs', permissions: { 'orders.view': 'F' } },
  { id: 'viewer', permissions: { 'orders.view': 'N' } },
];
const M = [
  { id: 'adm', role_id: 'admin', level: 'employee', status: 'active' },
  { id: 'boss', role_id: 'ops', level: 'manager', status: 'active' },
  { id: 'emp', role_id: 'ops', level: 'employee', status: 'active' },
  { id: 'look', role_id: 'ops', level: 'viewer', status: 'active' },
  { id: 'old', role_id: 'ops', status: 'active' }, // no level saved = «موظف»
  { id: 'extra', role_id: 'cs', level: 'manager', extra_roles: ['ops'], status: 'active' },
  { id: 'gone', role_id: 'ops', level: 'manager', status: 'suspended' },
  { id: 'shut', role_id: 'viewer', level: 'manager', extra_roles: [], status: 'active' },
];
const rule = (audience, roles = ['admin', 'ops']) => ({ element: 'orders', type: 'confirm', state: 'غير مؤكد', roles, ...(audience ? { audience } : {}) });
const ids = (r) => recipients(r, M, ROLES).map((m) => m.id);

test('«الكل»: every active member of the roles — a rule saved before the level is «الكل»', () => {
  assert.deepEqual(ids(rule('all')), ['adm', 'boss', 'emp', 'look', 'old', 'extra']);
  assert.deepEqual(ids(rule(null)), ids(rule('all')));
  assert.deepEqual(ids(rule('weird')), ids(rule('all')), 'a value not in the list reads as «الكل»');
});

test('«مدير»: the main role\'s managers — and «الإدارة» always', () => {
  assert.deepEqual(ids(rule('manager')), ['adm', 'boss'], 'not the employee, the viewer, the one with the role as an extra one');
  assert.deepEqual(ids(rule('manager', ['ops'])), ['boss'], '«الإدارة» only when it is among the roles');
});

test('«موظف»: the main role\'s employees (no level = employee) and whoever has the role as an extra one', () => {
  assert.deepEqual(ids(rule('employee')), ['adm', 'emp', 'old', 'extra']);
  assert.deepEqual(ids(rule('employee', ['cs'])), [], 'a manager of the main role is not «موظف» there');
});

test('the level narrows the rows written; the page closed to a member still wins', () => {
  const ents = [{ id: 'o:1', name: 'IB-1', ref: 'IB-1', line: 'x' }];
  const plan = (r) => writePlan({ rule: { ...r, id: 'r1', name: 'أوردر', mode: 'single' }, ents, existing: [], members: M, roles: ROLES, now: '2026-12-03T09:00:00Z' });
  const users = (p) => [...new Set((p.inserts || p).map((x) => x.user_id))].sort();
  assert.deepEqual(users(plan(rule('manager'))), ['adm', 'boss']);
  assert.deepEqual(users(plan(rule('all'))), ['adm', 'boss', 'emp', 'extra', 'look', 'old']);
  assert.deepEqual(ids(rule('manager', ['viewer'])), [], 'the orders page closed to the role: nothing, whatever the level');
});
