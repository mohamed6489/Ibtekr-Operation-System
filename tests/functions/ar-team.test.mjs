import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../supabase/functions/_shared/ar-team.js';
import seed from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي»'s answers to the team (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 4c1 — decisions 30–32): the page
// permission an inquiry needs, the «{الوضع}» a message names, and the lines out of rows. Pure — no database.
const TEAM = seed.items.filter((r) => r.aud === 'team' && r.kind === 'ask' && !r.spec.gen);

test('every 4c inquiry is a team inquiry of the seed, and asks a real page permission (or none: his own)', () => {
  const keys = new Set(TEAM.map((r) => r.spec.el + '.' + r.spec.d));
  // an inquiry that came after the seed (0223): the admin adds it from the page («+ استفسار» › العنصر › نوع البيانات) — «حالة الشحن»
  // (Safwat 13 Dec — the shipping plan's decision 21)
  const AFTER_SEED = ['orders.ship'];
  for (const [k, spec] of Object.entries(T.TEAM_ASKS)) {
    assert.ok(keys.has(k) || AFTER_SEED.includes(k), k + ' is not a team inquiry');
    assert.ok(spec.perm === null || /^(orders|products|vendors|inventory|tickets|accounts|cs|hr|settings)\.view$/.test(spec.perm) || spec.perm === 'sensitive.salaries', k);
    if (spec.def && !spec.value && !spec.dyn) assert.ok(spec.modes.some((m) => m.k === spec.def), k + ' default');
  }
  // 4c2 (decision 33): the money by accounts.view, the payroll by sensitive.salaries = F only; the customers, the messages, the assistants
  // and the links wait for 4c2b — the manager answers them till then
  assert.equal(T.teamSpec('accounts', 'payroll').full, true);
  for (const k of ['makers.accounts', 'accounts.sales', 'accounts.expenses', 'accounts.subs', 'accounts.ads', 'accounts.makers', 'accounts.actual', 'accounts.summary', 'custody.balance'])
    assert.equal(T.TEAM_ASKS[k].perm, 'accounts.view', k);
  // 4c2b (decisions 36–37): the twelve customers' inquiries by cs.view
  const cust = TEAM.filter((r) => r.spec.el === 'customers').map((r) => r.spec.el + '.' + r.spec.d);
  assert.equal(cust.length, 12);
  for (const k of cust) { assert.equal(T.TEAM_ASKS[k].perm, 'cs.view', k); assert.equal(T.TEAM_ASKS[k].cust, true, k); }
  // 4c2b2 (decision 40): every team inquiry of the seed has its reader now — nothing left for the manager
  const all = TEAM.map((r) => r.spec.el + '.' + r.spec.d).filter((k) => k !== '*.*');
  for (const k of all) assert.ok(T.TEAM_ASKS[k], k + ' has no reader');
  for (const k of ['messages.customers', 'messages.vendors', 'messages.comments']) assert.equal(T.TEAM_ASKS[k].perm, 'cs.view', k);
  assert.equal(T.TEAM_ASKS['system.links'].perm, 'settings.view');
  assert.equal(T.TEAM_ASKS['team.update'].perm, 'hr.view');
  for (const k of ['ai.info', 'ai.update']) { assert.equal(T.TEAM_ASKS[k].perm, null, k); assert.equal(T.TEAM_ASKS[k].agents, true, k); }
});

test('4c2b2: the modes a message names, the conversations of a mode, the words of a wait, the assistant of a mode', () => {
  const S = (k) => T.TEAM_ASKS[k];
  assert.equal(T.teamModeIn(S('messages.customers'), 'رسايل العملاء المتاخره'), 'late');
  assert.equal(T.teamModeIn(S('messages.customers'), 'رسايل جديدة'), 'new');
  assert.equal(T.teamModeIn(S('messages.comments'), 'كومنتات مستنية رد'), 'waiting');
  assert.ok(!S('messages.comments').modes.some((m) => m.k === 'late'), 'the comments have no SLA');
  assert.equal(T.teamModeIn(S('system.links'), 'منصه وقفت'), 'down');
  assert.equal(T.teamModeIn(S('system.links'), 'ايه الموقوف مؤقتا'), 'paused'); // «موقوف» holds «وقف» — paused is asked first
  assert.equal(T.teamModeIn(S('team.update'), 'مين حاضر'), 'on_shift');
  assert.equal(T.teamModeIn(S('team.update'), 'مين سجل حضور'), 'clock_in');
  assert.equal(T.teamModeIn(S('team.update'), 'كام عضو جديد'), 'member_add');
  assert.equal(T.teamModeIn(S('ai.info'), 'اعطال النظام'), 'faults');
  assert.equal(T.teamModeIn(S('ai.info'), 'حاله البيكسل'), 'pixel');
  assert.equal(T.teamModeIn(S('ai.update'), 'قاعده اتضافت'), 'rule');
  assert.deepEqual(S('team.update').now, ['on_shift']);
  for (const m of S('ai.info').modes) assert.ok(T.INFO_AGENT[m.k], m.k + ' has no assistant');
  const now = Date.parse('2026-12-13T12:00:00Z');
  const c = (status, unread, ago) => ({ status, unread, waiting_since: new Date(now - ago * 60000).toISOString() });
  assert.equal(T.convInMode('new', c('جديدة', 0, 5), now, 60), true);
  assert.equal(T.convInMode('new', c('مستنية العميل', 2, 5), now, 60), true);
  assert.equal(T.convInMode('waiting', c('مستنية ردنا', 0, 5), now, 60), true);
  assert.equal(T.convInMode('late', c('مستنية ردنا', 0, 59), now, 60), false);
  assert.equal(T.convInMode('late', c('مستنية ردنا', 0, 61), now, 60), true);
  assert.equal(T.convInMode('waiting', c('اتحلت', 3, 5), now, 60), false);
  assert.equal(T.agoWords(0), 'دقيقة'); assert.equal(T.agoWords(2), 'دقيقتين'); assert.equal(T.agoWords(130), 'ساعتين'); assert.equal(T.agoWords(3000), 'يومين');
  assert.equal(T.agoWords(90, true), '2 hours');
  assert.equal(T.noteInMode('info', 'wp', 'dev:wp:core'), true);
  assert.equal(T.noteInMode('info', 'faults', 'dev:wp:core'), false);
  assert.equal(T.noteInMode('info', 'faults', 'dev:cron:busy'), true);
  assert.equal(T.noteInMode('update', 'rule', 'upd:rule:add:x'), true);
  assert.equal(T.noteInMode('update', 'rule', 'upd:skill:add:x'), false);
  assert.equal(T.platformsOf(['whatsapp', 'instagram', 'whatsapp']), 'واتساب · إنستجرام');
  assert.match(T.storageWords({ db_bytes: 125829120, files_bytes: 0 }, null), /قاعدة البيانات 120 ميجا من 500 ميجا \(24%\)/);
});

test('4c2 money: the account a message names, a maker by his name, the net of moves, a maker price by the products page rule', () => {
  const acc = T.teamSpec('accounts', 'actual');
  assert.equal(T.teamModeIn(acc, 'رصيد البنك كام'), 'حساب البنك');
  assert.equal(T.teamModeIn(acc, 'العهدة فيها كام'), 'أوبريشن');
  assert.equal(T.teamModeIn(acc, 'فلوسنا كام'), '', 'no account named = which one? (choices)');
  assert.deepEqual(T.ACCOUNTS, ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية', 'حساب انستاباي', 'أوبريشن']);
  assert.equal(T.makerIn([{ id: 1, name: 'Art' }, { id: 2, name: 'Art Craft' }], 'رصيد art craft كام').id, 2, 'the longest name said');
  assert.equal(T.makerIn([{ id: 1, name: 'هدى' }], 'رصيد مبتكر'), null);
  assert.equal(T.netOf([{ direction: 'deposit', amount: 500 }, { direction: 'withdraw', amount: 120 }]), 380);
  // the product's own commission first, then the store's (a category's — the nearest with a figure, through the Arabic term's English one)
  assert.deepEqual(T.commissionOn({}, { own: { rate: 20, fee: 5 } }), { rate: 20, fee: 5 });
  assert.deepEqual(T.commissionOn({}, { own: { rate: 30, type: 'flat' } }), { rate: 0, fee: 30 });
  const cats = new Map([[10, { id: 10, parent_id: null }], [11, { id: 11, parent_id: 10, ar_id: 111 }]]);
  const vr = { rate: 25, flat: 0, commission_type: 'category_based' };
  assert.deepEqual(T.commissionOn({ category_ids: [111] }, { vendorRate: vr, cats, catRates: new Map([[10, { rate: 15, flat: 10 }]]) }), { rate: 15, fee: 10 });
  assert.deepEqual(T.commissionOn({ category_ids: [99] }, { vendorRate: vr, cats, catRates: new Map() }), { rate: 25, fee: 0 }, 'no category with a figure = the store default');
  assert.equal(T.commissionOn({}, {}), null);
  assert.equal(T.makerPriceOf(1000, { rate: 20, fee: 10 }), 790);
  assert.equal(T.makerPriceOf(null, { rate: 20, fee: 0 }), null);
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
