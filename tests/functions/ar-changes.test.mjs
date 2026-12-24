import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUP_MAX, KINDS, LOG_KEEP_MS, LOG_MAX, arLiveOf, diff, eventsOf, lineOf, linkOf, logWith, snapshotOf } from '../../supabase/functions/_shared/ar-changes.js';
// Safwat 6 Dec — «الرد الآلي › تحديث» (docs/superpowers/plans/2026-12-06-autoreply-alerts.md): the engine's own look at the auto-reply's
// replies and its master switch — what changed between two looks — and the short log the rules read. Never a reply's text.
const I = (id, x = {}) => ({ id, aud: 'customers', kind: 'reply', name: 'رد ' + id, spec: { text: 'أهلًا بيك ' + id, keys: ['اهلا'] }, active: true, sort: 1, sub_id: null, ...x });
const kinds = (E) => E.map((e) => e.kind + ':' + e.id).sort();
const NOW = '2026-12-06T08:00:00.000Z';

test('the look holds a name, the kind, the audience, on / off and a fingerprint per reply — never its text', () => {
  const s = snapshotOf([I('1'), I('2', { kind: 'ask', aud: 'team', active: false })], false);
  assert.equal(s.live, 0); assert.deepEqual(Object.keys(s.i).sort(), ['1', '2']); assert.deepEqual(Object.keys(s.i['1']).sort(), ['a', 'f', 'k', 'n', 'on']);
  assert.deepEqual([s.i['2'].k, s.i['2'].a, s.i['2'].on], ['ask', 'team', 0]);
  assert.doesNotMatch(JSON.stringify(s), /أهلًا بيك|اهلا/, 'the text and the keywords are in the fingerprint only');
  assert.equal(snapshotOf(null, true), null, 'a table not read: no look'); assert.equal(snapshotOf([], undefined).live, null, 'the switch not read: not compared');
});

test('diff: added, edited, switched on / off, deleted, and the master switch — its place on the page and its order are no change; the first look says nothing', () => {
  const a = snapshotOf([I('1'), I('2'), I('3'), I('4')], false);
  assert.deepEqual(diff(null, a), [], 'the first look'); assert.deepEqual(diff({ v: 99, i: {} }, a), [], 'another version');
  const b = snapshotOf([I('1', { spec: { text: 'نص تاني' } }), I('2', { active: false }), I('3', { sort: 9, sub_id: 'x' }), I('5', { aud: 'team', kind: 'req' })], true);
  assert.deepEqual(kinds(diff(a, b)), ['item_add:5', 'item_delete:4', 'item_edit:1', 'item_off:2', 'live_on:live']);
  assert.deepEqual(kinds(diff(b, snapshotOf([I('1', { spec: { text: 'نص تاني' } }), I('2'), I('3', { sort: 9, sub_id: 'x' }), I('5', { aud: 'team', kind: 'req', name: 'اسم جديد' })], false))),
    ['item_edit:5', 'item_on:2', 'live_off:live'], 'a new name is an edit');
  const add = diff(a, b).find((e) => e.kind === 'item_add'); assert.deepEqual([add.t, add.a], ['req', 'team']);
  // the switch not read this time (null) is never «turned off»
  assert.deepEqual(kinds(diff(a, snapshotOf([I('1'), I('2'), I('3'), I('4')], undefined))), []);
});

test('the log: more than GROUP_MAX of one kind and audience in one look = one row that counts them; 14 days, 300 rows', () => {
  const many = Array.from({ length: GROUP_MAX + 3 }, (_, i) => ({ kind: 'item_edit', id: 'e' + i, name: 'رد ' + i, t: 'reply', a: 'customers' }));
  const few = [{ kind: 'item_edit', id: 't1', name: 'شكر', t: 'reply', a: 'team' }, { kind: 'live_on', id: 'live', name: 'الرد الآلي', t: null, a: null }];
  const log = logWith(null, many.concat(few), NOW);
  assert.deepEqual(log.L.map((x) => x.k + ':' + x.id + ':' + (x.c || 0)).sort(), ['item_edit:many:' + (GROUP_MAX + 3), 'item_edit:t1:0', 'live_on:live:0'].sort());
  const ev = eventsOf(log, 'item_edit', '2026-12-06T07:59:00.000Z'); assert.equal(ev.length, 2);
  assert.match(lineOf(ev.find((e) => e.c)), new RegExp('^' + (GROUP_MAX + 3) + ' رد واستفسار وطلب للعملاء اتعدّلوا مرة واحدة'));
  assert.equal(lineOf(ev.find((e) => !e.c)), 'رد «شكر» للفريق اتعدّل');
  assert.deepEqual(eventsOf(log, 'item_edit', '2026-12-06T08:01:00.000Z'), [], 'since a later time: nothing');
  const old = { v: 1, L: [{ k: 'item_add', id: 'o', n: 'قديم', a: 'customers', at: new Date(Date.parse(NOW) - LOG_KEEP_MS - 1000).toISOString() }] };
  assert.equal(logWith(old, [], NOW).L.length, 0, 'older than 14 days goes');
  const full = { v: 1, L: Array.from({ length: LOG_MAX }, (_, i) => ({ k: 'item_add', id: 'x' + i, n: 'x', a: 'customers', at: NOW })) };
  assert.equal(logWith(full, [{ kind: 'item_add', id: 'new', name: 'جديد', t: 'ask', a: 'makers' }], NOW).L.length, LOG_MAX);
  assert.equal(logWith(full, [{ kind: 'item_add', id: 'new', name: 'جديد', t: 'ask', a: 'makers' }], NOW).L.at(-1).id, 'new', 'the newest kept');
  assert.deepEqual(logWith(null, [{ kind: 'nope', id: 'x' }], NOW).L, [], 'an unknown kind is never kept');
});

test('the lines and the links: the kind and the audience in words; the master switch to its settings', () => {
  assert.equal(lineOf({ kind: 'item_add', name: 'كل العملاء', t: 'ask', a: 'team', c: 0 }), 'استفسار «كل العملاء» للفريق اتضاف');
  assert.equal(lineOf({ kind: 'item_delete', name: 'سحب', t: 'req', a: 'makers', c: 0 }), 'طلب «سحب» للمبتكرين اتمسح');
  assert.equal(lineOf({ kind: 'item_off', name: 'ترحيب', t: 'reply', a: 'customers', c: 0 }), 'رد «ترحيب» للعملاء اتقفل');
  assert.match(lineOf({ kind: 'live_on' }), /^الرد الآلي اشتغل/); assert.match(lineOf({ kind: 'live_off' }), /^الرد الآلي اتقفل/);
  assert.deepEqual([linkOf({ kind: 'item_add', a: 'team' }), linkOf({ kind: 'item_edit', a: 'makers' }), linkOf({ kind: 'item_on', a: null }), linkOf({ kind: 'live_on' })],
    ['autoreply-team', 'autoreply-makers', 'autoreply-customers', 'settings-autoreply']);
});

// Safwat 15 Dec (docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 4): the switches of the three — «on» for the alerts =
// it answers somebody: everybody (`live`) or some (`liveFor`); `live` alone read «off» all through the makers' trial
test('the switch the alerts read: on for anybody — `live`, or anyone `liveFor` names; one more turned on or off is no change of it', () => {
  assert.equal(arLiveOf({ live: true, liveFor: [] }), true);
  assert.equal(arLiveOf({ live: false, liveFor: ['makers'] }), true, 'the trial: the makers only');
  assert.equal(arLiveOf({ live: false, liveFor: [], liveLast: ['makers', 'team'] }), false, 'what was on before is remembered, not on');
  for (const off of [null, undefined, {}, { live: 'true' }, { liveFor: 'makers' }, { liveFor: ['x'] }, []]) assert.equal(arLiveOf(off), false, JSON.stringify(off));
  const look = (s) => snapshotOf([I(1)], arLiveOf(s));
  assert.deepEqual(kinds(diff(look({ liveFor: [] }), look({ liveFor: ['customers'] }))), ['live_on:live']);
  assert.deepEqual(kinds(diff(look({ liveFor: ['makers'] }), look({ liveFor: ['customers', 'makers'] }))), [], 'another one on: still on');
  assert.deepEqual(kinds(diff(look({ live: true }), look({ live: false, liveFor: ['makers', 'team'] }))), [], 'one off, the rest on: still on');
  assert.deepEqual(kinds(diff(look({ liveFor: ['team'] }), look({ live: false, liveFor: [], liveLast: ['team'] }))), ['live_off:live']);
});

test('the log\'s states are the catalogue\'s «الرد الآلي › تحديث», byte for byte in both copies', async () => {
  await import('../../app/js/pages/notif-catalog.js'); const C = globalThis.IBNotifCatalog;
  assert.deepEqual(C.statesOf('autoreply', 'update').map((s) => s.id), [...KINDS]);
  assert.equal(readFileSync(new URL('../../app/js/pages/notif-catalog.js', import.meta.url), 'utf8'), readFileSync(new URL('../../supabase/functions/_shared/notif-catalog.js', import.meta.url), 'utf8'));
});

// Safwat 24 Dec (docs/superpowers/plans/2026-12-23-autoreply-customers.md decision 25): Claude adds a reply himself — the alert says so and where to
// look at it; «تمام» on it is no change of the reply, an edit of its words is
test('a reply Claude added: its alert says who added it — looked at, or put in by a member, it reads as any other', () => {
  const mine = { by: 'claude', from: ['1'], text: 'x', keys: ['ا'] }; const a = snapshotOf([I('1')], true); const b = snapshotOf([I('1'), I('2', { name: 'التوصيل للساحل', spec: mine })], true);
  const E = diff(a, b); assert.deepEqual(E, [{ kind: 'item_add', id: '2', name: 'التوصيل للساحل', t: 'reply', a: 'customers', by: 'claude' }]);
  const [e] = eventsOf(logWith(null, E, NOW), 'item_add', '2026-12-06T07:59:00.000Z'); assert.equal(lineOf(e), 'رد «التوصيل للساحل» للعملاء ضافه Claude من كلامنا — راجعه في «السيستم اتعلّم»'); assert.equal(linkOf(e), 'autoreply-customers');
  const ok = snapshotOf([I('1'), I('2', { name: 'التوصيل للساحل', spec: { ...mine, ok: true } })], true); assert.deepEqual(diff(b, ok), [], '«تمام» changes nothing of it');
  assert.deepEqual(kinds(diff(ok, snapshotOf([I('1'), I('2', { name: 'التوصيل للساحل', spec: { ...mine, ok: true, text: 'y' } })], true))), ['item_edit:2']);
  assert.equal(diff(a, ok).find((x) => x.kind === 'item_add').by, undefined, 'already looked at');
});
