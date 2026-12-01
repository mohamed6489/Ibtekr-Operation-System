// When a saved report is sent (Safwat 1 Dec [#14, #15] — dec1-requests 4.1): the report's form in the page and the step that sends
// it on the server read one file — app/js/pages/report-send.js = supabase/functions/_shared/report-send.js, letter for letter.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUmd } from '../helpers/load-umd.mjs';
const PAGE = new URL('../../app/js/pages/report-send.js', import.meta.url); const SERVER = new URL('../../supabase/functions/_shared/report-send.js', import.meta.url);
const S = loadUmd(PAGE);
const eq = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

test('the page and the server read the same file, letter for letter', () => {
  assert.equal(readFileSync(PAGE, 'utf8'), readFileSync(SERVER, 'utf8'));
});

test('clean: a time, a repeat with its days and a period — anything else is no schedule', () => {
  eq(S.clean({ at: '09:05', repeat: 'daily', period: 'yesterday', days: [3] }), { at: '09:05', repeat: 'daily', period: 'yesterday' });
  eq(S.clean({ at: '10:00', repeat: 'weekly', days: [7, 2, 2, 9, 'x'], period: 'lastWeek' }), { at: '10:00', repeat: 'weekly', days: [2, 7], period: 'lastWeek' });
  eq(S.clean({ at: '08:00', repeat: 'monthly', days: [1, 28, 29, 31], period: 'lastMonth' }), { at: '08:00', repeat: 'monthly', days: [1, 28], period: 'lastMonth' });
  for (const bad of [null, {}, { at: '9:05', repeat: 'daily', period: 'today' }, { at: '24:00', repeat: 'daily', period: 'today' }, { at: '09:00', repeat: 'hourly', period: 'today' },
    { at: '09:00', repeat: 'weekly', days: [], period: 'today' }, { at: '09:00', repeat: 'monthly', days: [30], period: 'today' }, { at: '09:00', repeat: 'daily', period: 'last90' }]) assert.equal(S.clean(bad), null, JSON.stringify(bad));
});

test('error: the Arabic line for what is missing; null when it is a schedule', () => {
  assert.equal(S.error({ at: '09:05', repeat: 'daily', period: 'yesterday' }), null);
  assert.match(S.error(null), /اختار ميعاد الإرسال/); assert.match(S.error({ at: '', repeat: 'daily', period: 'today' }), /الساعة من 1 لـ 12/);
  assert.match(S.error({ at: '09:00', repeat: '', period: 'today' }), /اختار التكرار/); assert.match(S.error({ at: '09:00', repeat: 'weekly', days: [], period: 'today' }), /يوم واحد على الأقل من الأسبوع/);
  assert.match(S.error({ at: '09:00', repeat: 'monthly', days: [31], period: 'today' }), /من 1 لـ 28/); assert.match(S.error({ at: '09:00', repeat: 'daily', period: '' }), /اختار فترة التقرير/);
});

test('due: from its time on, once a day of its days; a report made or changed after today\'s time waits for its next one', () => {
  const daily = { at: '09:30', repeat: 'daily', period: 'yesterday' }; const at = (day, hhmm) => ({ day, min: Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) });
  assert.equal(S.due(daily, at('2026-12-01', '09:29'), null, null), false, 'before its time');
  assert.equal(S.due(daily, at('2026-12-01', '09:30'), null, null), true); assert.equal(S.due(daily, at('2026-12-01', '23:45'), null, null), true, 'a tick that came late still sends it');
  assert.equal(S.due(daily, at('2026-12-01', '09:45'), at('2026-12-01', '09:30'), null), false, 'today\'s went out');
  assert.equal(S.due(daily, at('2026-12-02', '09:30'), at('2026-12-01', '09:30'), null), true, 'the next day');
  assert.equal(S.due(daily, at('2026-12-01', '09:45'), at('2026-12-01', '08:00'), null), true, 'sent today before its (new) time: the new time still goes');
  assert.equal(S.due(daily, at('2026-12-01', '09:45'), null, at('2026-12-01', '09:40')), false, 'saved at 9:40 for 9:30 — tomorrow');
  assert.equal(S.due(daily, at('2026-12-01', '09:45'), null, at('2026-12-01', '09:10')), true, 'saved before its time — today');
  assert.equal(S.due(daily, at('2026-12-02', '09:30'), null, at('2026-12-01', '09:40')), true);
  // weekly: 1 = Saturday … 7 = Friday. 1 Dec 2026 is a Tuesday (4)
  assert.equal(S.satDay('2026-12-01'), 4); assert.equal(S.satDay('2026-11-28'), 1); assert.equal(S.satDay('2026-12-04'), 7);
  const weekly = { at: '10:00', repeat: 'weekly', days: [4, 7], period: 'lastWeek' };
  assert.equal(S.due(weekly, at('2026-12-01', '10:00'), null, null), true); assert.equal(S.due(weekly, at('2026-12-02', '10:00'), null, null), false); assert.equal(S.due(weekly, at('2026-12-04', '10:00'), null, null), true);
  const monthly = { at: '08:00', repeat: 'monthly', days: [1, 15], period: 'lastMonth' };
  assert.equal(S.due(monthly, at('2026-12-01', '08:00'), null, null), true); assert.equal(S.due(monthly, at('2026-12-02', '08:00'), null, null), false); assert.equal(S.due(monthly, at('2026-12-15', '12:00'), null, null), true);
  assert.equal(S.due({ at: 'x' }, at('2026-12-01', '10:00'), null, null), false, 'no schedule = never');
});

test('range: the days a send is about, counted from its day — the week by the settings\' first day', () => {
  const r = (period, day, ws) => S.range({ at: '09:00', repeat: 'daily', period }, day, ws);
  eq(r('today', '2026-12-01'), { from: '2026-12-01', to: '2026-12-01' }); eq(r('yesterday', '2026-12-01'), { from: '2026-11-30', to: '2026-11-30' });
  eq(r('last7', '2026-12-01'), { from: '2026-11-25', to: '2026-12-01' }); eq(r('last14', '2026-12-01'), { from: '2026-11-18', to: '2026-12-01' });
  eq(r('last28', '2026-12-01'), { from: '2026-11-04', to: '2026-12-01' }); eq(r('last30', '2026-12-01'), { from: '2026-11-02', to: '2026-12-01' });
  // Tuesday 1 Dec: the week from Saturday 28 Nov (the default), from Sunday 29 Nov, from Monday 30 Nov
  eq(r('thisWeek', '2026-12-01'), { from: '2026-11-28', to: '2026-12-01' }); eq(r('thisWeek', '2026-12-01', 0), { from: '2026-11-29', to: '2026-12-01' }); eq(r('thisWeek', '2026-12-01', 1), { from: '2026-11-30', to: '2026-12-01' });
  eq(r('lastWeek', '2026-12-01'), { from: '2026-11-21', to: '2026-11-27' }); eq(r('lastWeek', '2026-12-01', 0), { from: '2026-11-22', to: '2026-11-28' });
  eq(r('thisMonth', '2026-12-10'), { from: '2026-12-01', to: '2026-12-10' }); eq(r('lastMonth', '2026-12-10'), { from: '2026-11-01', to: '2026-11-30' });
  eq(r('lastMonth', '2027-01-05'), { from: '2026-12-01', to: '2026-12-31' }); eq(r('lastMonth', '2028-03-01'), { from: '2028-02-01', to: '2028-02-29' }, 'a leap February');
  assert.equal(r('max', '2026-12-01'), null, 'every day'); assert.equal(r('today', 'x'), null);
});

test('text: «كل يوم الساعة 9:05 ص · عن أمس» — the 12-hour clock', () => {
  assert.equal(S.text({ at: '09:05', repeat: 'daily', period: 'yesterday' }), 'كل يوم الساعة 9:05 ص · عن أمس');
  assert.equal(S.text({ at: '13:00', repeat: 'weekly', days: [1, 7], period: 'lastWeek' }), 'كل السبت والجمعة الساعة 1:00 م · عن الأسبوع الماضي');
  assert.equal(S.text({ at: '00:30', repeat: 'monthly', days: [1], period: 'lastMonth' }), 'يوم 1 من كل شهر الساعة 12:30 ص · عن الشهر الماضي');
  assert.equal(S.text(null), ''); assert.equal(S.periodName('last30'), 'آخر 30 يومًا'); assert.equal(S.t12('12:00'), '12:00 م');
});
