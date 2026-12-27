import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../../tools/autoreply-proto/seed.mjs';

// The customer's birth date (Safwat 27 Dec — 0317 + the welcome's one question): the shape the profile keeps ('MM-DD'), what a message
// gives as a date, and the engine's side of it — asked once in the customer's lifetime, at the end of the welcome, skippable, and it
// never swallows the message he wrote instead of a date. Pure: no database, no sending.
const A = await import(new URL('../../supabase/functions/_shared/ar-answer.js', import.meta.url).href);
await import(new URL('../../supabase/functions/_shared/ar-match.js', import.meta.url).href);
await import(new URL('../../supabase/functions/_shared/ar-engine.js', import.meta.url).href);
const E = globalThis.IBArEngine;
const itemOf = (row) => { const s = row.spec || {}; return Object.assign({}, s, { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false }); };
const ITEMS = seed.items.map(itemOf); const S = seed.settings;
const DAY = { ms: Date.parse('2026-12-06T10:00:00Z'), day: '2026-12-06', min: 12 * 60 };
const S1 = Object.assign({}, S, { bdayAsk: true });
const run = (aud, text, o) => E.decide(Object.assign({ aud, text, items: ITEMS, settings: S1, now: DAY, level: 'employee', role: 'cs', open: true }, o || {}));

test('bdayOf: the day and the month as he writes them, kept as the profile\'s MM-DD', () => {
  assert.equal(A.bdayOf('15 سبتمبر'), '09-15');
  assert.equal(A.bdayOf('١٥ سبتمبر'), '09-15', 'Arabic-Indic digits are digits');
  assert.equal(A.bdayOf('سبتمبر 15'), '09-15', 'the month first is the same date');
  assert.equal(A.bdayOf('15/9'), '09-15');
  assert.equal(A.bdayOf('15-9-1990'), '09-15', 'a year is read past, never kept');
  assert.equal(A.bdayOf('عيد ميلادي 3 يناير'), '01-03');
  assert.equal(A.bdayOf('29 فبراير'), '02-29', 'the 29th of February is a date');
  assert.equal(A.bdayOf('31 ابريل'), '', 'the 31st of April is not');
  assert.equal(A.bdayOf('15/13'), '', 'no thirteenth month');
  assert.equal(A.bdayOf('بكام الكرسي ده؟'), '');
  assert.equal(A.bdayOf(''), '');
  assert.equal(A.bdayWords('09-15'), '15 سبتمبر'); assert.equal(A.bdayWords('09-15', true), 'September 15');
});

test('bdayNo: a no is a no, and «مش عايز» is not a date', () => {
  assert.equal(A.bdayNo('لا'), true); assert.equal(A.bdayNo('لأ شكرا'), true); assert.equal(A.bdayNo('مش دلوقتي'), true);
  assert.equal(A.bdayNo('no'), true); assert.equal(A.bdayNo('15 سبتمبر'), false); assert.equal(A.bdayNo('بكام الشحن'), false);
});

test('the welcome ends with one optional question — once in his lifetime, and only for a customer we have a profile for', () => {
  const first = run('customers', 'صباح الخير', { cust: { bday: '', asked: false } });
  assert.equal(first.what, 'reply'); assert.equal(first.say.length, 2, 'the welcome and the question');
  assert.match(first.say[1].tpl, /\{الاسم\}/, 'the question names him, as every line here does');
  assert.equal(first.state.need, 'bday'); assert.deepEqual(first.cust, { asked: true });
  // asked before (whatever he answered) → the welcome alone
  const again = run('customers', 'صباح الخير', { cust: { bday: '', asked: true } });
  assert.equal(again.say.length, 1); assert.equal(again.state.need, ''); assert.equal(again.cust, undefined);
  // he told us already → never asked
  assert.equal(run('customers', 'صباح الخير', { cust: { bday: '09-15', asked: false } }).say.length, 1);
  // no profile row, or not a customer → nothing asked
  assert.equal(run('customers', 'صباح الخير').say.length, 1);
  assert.equal(run('makers', 'صباح الخير', { cust: { bday: '', asked: false } }).say.length, 1);
  // English → the English question
  const en = run('customers', 'hello', { cust: { bday: '', asked: false } });
  assert.equal(en.say[1].en, true); assert.match(en.say[1].tpl, /birth date/);
});

test('his answer: a date goes on the profile, a no says nothing, and his real message is never swallowed', () => {
  const st = { seen: true, need: 'bday' }; const cust = { bday: '', asked: true };
  const yes = run('customers', '15 سبتمبر', { state: st, cust });
  assert.equal(yes.what, 'reply'); assert.deepEqual(yes.cust, { bday: '09-15' }); assert.equal(yes.state.need, '');
  assert.match(yes.say[0].tpl, /سجلت تاريخ ميلادك/);
  const no = run('customers', 'لا', { state: st, cust });
  assert.equal(no.what, 'hold'); assert.equal(no.say.length, 0, 'he said no: nothing to answer'); assert.equal(no.state.need, ''); assert.equal(no.cust, undefined);
  // a real question while the question is open: answered as any other message, and the profile is not touched
  const q = run('customers', 'بكام الكرسي ده؟', { state: st, cust });
  assert.notEqual(q.what, 'hold'); assert.ok(q.say.length >= 1); assert.equal(q.state.need, ''); assert.equal(q.cust, undefined);
  // a second message after it is a plain message again — the question is not asked twice
  const after = run('customers', 'تمام شكرا', { state: { seen: true, need: '' }, cust: { bday: '09-15', asked: true } });
  assert.equal(after.state.need, '');
});

test('the birth date question stays off till the admin turns it on (settings «ar».bdayAsk)', () => {
  const off = E.decide({ aud: 'customers', text: 'صباح الخير', items: ITEMS, settings: S, now: DAY, level: 'employee', role: 'cs', open: true, cust: { bday: '', asked: false } });
  assert.ok(!off.cust || off.cust.asked !== true);
  assert.ok(!(off.state && off.state.need === 'bday'));
});
