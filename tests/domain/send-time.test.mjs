import { test } from 'node:test'; import assert from 'node:assert/strict';
// The send time's one component (Safwat 1 Dec [#13, #14] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3): its pure part —
// the hour 1–12, the minute 00–59 and ص / م to and from the 'HH:MM' the rule keeps, the line that says the right form, and the old
// written form («9:00 ص») turned without a loss.
await import(new URL('../../app/js/pages/send-time.js', import.meta.url).href); const T = globalThis.IBSendTime;
const J = (v) => JSON.parse(JSON.stringify(v));

test('the saved time opens as its three parts, and the three parts make the same time again — every minute of the day', () => {
  assert.deepEqual(J(T.parts('09:00')), { h: '9', m: '00', ap: 'ص' }); assert.deepEqual(J(T.parts('00:00')), { h: '12', m: '00', ap: 'ص' });
  assert.deepEqual(J(T.parts('12:30')), { h: '12', m: '30', ap: 'م' }); assert.deepEqual(J(T.parts('23:59')), { h: '11', m: '59', ap: 'م' });
  assert.deepEqual(J(T.parts('nope')), { h: '', m: '', ap: 'ص' });
  for (let i = 0; i < 1440; i++) { const at = String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0'); const p = T.parts(at); assert.equal(T.join(p.h, p.m, p.ap), at, at); }
});

test('the typed time: the hour 1–12, the minute 00–59 — anything else says the right form', () => {
  const H = 'الساعة لازم تكون رقم من 1 لـ 12 — الصيغة الصح زي 9:05 ص'; const M = 'الدقيقة لازم تكون رقم من 00 لـ 59 — الصيغة الصح زي 9:05 ص';
  for (const h of ['', '0', '13', '24', 'ab', '1.5', '-1', '123']) assert.equal(T.check(h, '00'), H, h);
  for (const m of ['', '60', '99', 'x', '-5', '123']) assert.equal(T.check('9', m), M, m);
  for (const [h, m] of [['1', '00'], ['12', '59'], ['9', '5'], ['09', '05'], ['٩', '٠٥'], [' 7 ', '30']]) assert.equal(T.check(h, m), null, h + ':' + m);
  assert.equal(T.join('9', '5', 'ص'), '09:05'); assert.equal(T.join('12', '00', 'ص'), '00:00'); assert.equal(T.join('12', '00', 'م'), '12:00'); assert.equal(T.join('7', '15', 'م'), '19:15');
  assert.equal(T.join('٩', '٣٠', 'م'), '21:30', 'Arabic digits read'); assert.equal(T.join('13', '00', 'ص'), null); assert.equal(T.join('9', '00', 'x'), null);
});

test('the old written form («9:00 ص») and the stored one turn into each other without a loss', () => {
  assert.equal(T.fromAr('9:00 ص'), '09:00'); assert.equal(T.fromAr('12:00 ص'), '00:00'); assert.equal(T.fromAr('12:00 م'), '12:00'); assert.equal(T.fromAr('11:00 م'), '23:00'); assert.equal(T.fromAr('9:30ص'), '09:30');
  assert.equal(T.fromAr('25:00 ص'), null); assert.equal(T.fromAr('زي ميعاد الدور'), null); assert.equal(T.fromAr(''), null);
  assert.equal(T.toAr('09:00'), '9:00 ص'); assert.equal(T.toAr('00:00'), '12:00 ص'); assert.equal(T.toAr('19:05'), '7:05 م'); assert.equal(T.toAr('nope'), '');
  // the 24 whole hours the old lists offered (block 12 NOTIF_TIMES) all come back as they were
  for (let h = 0; h < 24; h++) { const old = ((h % 12) || 12) + ':00 ' + (h < 12 ? 'ص' : 'م'); assert.equal(T.toAr(T.fromAr(old)), old, old); }
});
