import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../supabase/functions/_shared/ar-team.js';
import seed from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي»'s answers to the team (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c1 — decisions 30–32): the page
// permission an inquiry needs, the «{الوضع}» a message names, and the lines out of rows. Pure — no database.
const TEAM = seed.items.filter((r) => r.aud === 'team' && r.kind === 'ask' && !r.spec.gen);

test('every 4c1 inquiry is a team inquiry of the seed, and asks a real page permission (or none: his own)', () => {
  const keys = new Set(TEAM.map((r) => r.spec.el + '.' + r.spec.d));
  for (const [k, spec] of Object.entries(T.TEAM_ASKS)) {
    assert.ok(keys.has(k), k + ' is not a team inquiry');
    assert.ok(spec.perm === null || /^(orders|products|vendors|inventory|tickets)\.view$/.test(spec.perm), k);
    if (spec.def && !spec.value && !spec.dyn) assert.ok(spec.modes.some((m) => m.k === spec.def), k + ' default');
  }
  // nothing about money but an order's value in 4c1 — accounts, custody and the customers wait for 4c2
  for (const k of Object.keys(T.TEAM_ASKS)) assert.ok(!/^(accounts|custody|customers|messages|ai|system)\./.test(k), k);
  assert.equal(T.teamSpec('accounts', 'sales'), null);
});

test('teamModeIn: the mode a message names; a value mode carries its number; nothing named = ""', () => {
  const st = T.teamSpec('orders', 'status');
  assert.equal(T.teamModeIn(st, 'الأوردرات الملغية الشهر ده'), 'ملغي');
  assert.equal(T.teamModeIn(st, 'الاوردرات اللي جاهزة'), 'جاهز للشحن');
  assert.equal(T.teamModeIn(st, 'حالة الأوردرات'), '');
  const cf = T.teamSpec('orders', 'confirm');
  assert.equal(T.teamModeIn(cf, 'المؤكدة بدون عربون'), 'مؤكد بدون عربون');
  assert.equal(T.teamModeIn(cf, 'الأوردرات المؤكدة'), '', 'confirmed alone = which one? (decision 31)');
  const v = T.teamSpec('orders', 'value');
  assert.equal(T.teamModeIn(v, 'الأوردرات أكبر من 2,000'), 'gt:2000');
  assert.equal(T.teamModeIn(v, 'اقل من 500 جنيه'), 'lt:500');
  assert.equal(T.modeLabel(v, 'gt:2000', false), 'أكبر من 2,000 ج.م');
  const lbl = [{ k: 'any', ar: 'أي حالة متابعة', en: 'any', re: /اي حاله/ }, { k: 'late', ar: 'عنده تأخير', en: 'late', re: null }];
  assert.equal(T.teamModeIn(T.teamSpec('makers', 'label'), 'المبتكرين اللي عنده تأخير', lbl), 'late', 'a follow-up label by its own name');
});

test('modeChoices: «mode:<k>» choices, 9 at most, the words of the mode', () => {
  const c = T.modeChoices(T.teamSpec('orders', 'confirm'));
  assert.deepEqual(c.map((x) => x.to), ['mode:غير مؤكد', 'mode:في انتظار الرد', 'mode:مؤكد بعربون', 'mode:مؤكد بدون عربون']);
  assert.equal(c[2].label, 'مؤكدة بعربون');
  assert.ok(T.modeChoices(T.teamSpec('orders', 'status')).length <= 9);
});

test('orderInMode: open = not done; confirm = not done and that confirmation; value without the cancelled; shipping on Bosta', () => {
  const o = (x) => Object.assign({ status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', total: 2500 }, x);
  assert.equal(T.orderInMode('status', 'open', o()), true);
  assert.equal(T.orderInMode('status', 'open', o({ status: 'مكتمل' })), false);
  assert.equal(T.orderInMode('status', 'open', o({ status: '' })), false);
  assert.equal(T.orderInMode('confirm', 'مؤكد بعربون', o({ status: 'ملغي' })), false);
  assert.equal(T.orderInMode('value', 'gt:2000', o()), true);
  assert.equal(T.orderInMode('value', 'gt:2000', o({ status: 'ملغي' })), false);
  assert.equal(T.orderInMode('value', 'lt:2000', o()), false);
  assert.equal(T.orderInMode('shipping', 'bosta', o({ bosta_tracking: '123' })), true);
  assert.equal(T.orderInMode('shipping', 'no_bosta', o({ status: 'جاهز للشحن' })), true);
});

test('attendanceVars: his hours, the hours asked (work days not on leave) and the days absent', () => {
  const v = T.attendanceVars([{ day: '2026-12-01', mins: 480 }, { day: '2026-12-01', mins: 60 }, { day: '2026-12-02', mins: 240 }],
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-06'], ['2026-12-06'], 480, false);
  assert.deepEqual(v, { 'الساعات': '13', 'المطلوب': '24', 'الغياب': 'يوم واحد' });
  assert.equal(T.attendanceVars([], [], [], 480, false)['الغياب'], 'مفيش 👌');
});

test('numsOf / topNames: 10 numbers at most then «و N تانيين»; names by how often, no phone ever', () => {
  assert.equal(T.numsOf(['1', '2', '2']), '#1، #2');
  assert.match(T.numsOf(Array.from({ length: 12 }, (_, i) => String(i))), / و2 تانيين$/);
  assert.equal(T.topNames(['ب', 'أ', 'ب', 'سارة 01012345678']), 'ب، أ، سارة');
});

test('TEAM_EMPTY: never a zero in its line, both languages', () => {
  for (const [k, l] of Object.entries(T.TEAM_EMPTY)) { assert.equal(l.length, 2, k); assert.ok(!/\b0\b/.test(l.join(' ')), k); }
  assert.match(T.NO_PERM[0], /صلاحياتك/);
});
