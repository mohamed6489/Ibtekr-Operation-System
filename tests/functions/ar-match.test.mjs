import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import seed from '../../tools/autoreply-proto/seed.mjs';

// «الرد الآلي»'s matcher (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 — decision 14): the page («جرّب المحادثة») and
// the server's engine read one file — app/js/pages/ar-match.js = supabase/functions/_shared/ar-match.js, letter for letter — on the
// 197 starters of v35 (0223's rows) and the general dictionary and handoff words of its settings.
const PAGE = new URL('../../app/js/pages/ar-match.js', import.meta.url); const SERVER = new URL('../../supabase/functions/_shared/ar-match.js', import.meta.url);
await import(PAGE.href); const M = globalThis.IBArMatch;
// an ar_items row as the page and the engine read it
const itemOf = (row) => { const s = row.spec || {}; return { id: row.id, to: row.aud, kind: row.kind, name: row.name, on: row.active !== false, keys: s.keys || [], keysEn: s.keysEn || [], gen: !!s.gen, first: !!s.first, after: s.after || {} }; };
const ITEMS = seed.items.map(itemOf);
const said = (to, text) => { const hit = M.smart(ITEMS, to, M.norm(text), seed.settings.dict); return hit ? hit.r.name : null; };

test('the page and the server read one matcher, letter for letter', () => {
  assert.equal(readFileSync(PAGE, 'utf8'), readFileSync(SERVER, 'utf8'));
  for (const k of ['norm', 'isEn', 'bareOf', 'dictOf', 'match', 'smart', 'handoff']) assert.equal(typeof M[k], 'function', k);
});

test('the text folded; English said; «ال» off a long word', () => {
  assert.equal(M.norm('  إلغاء   الأوردرَ  '), 'الغاء الاوردر'); assert.equal(M.norm('هدية مستشفى'), 'هديه مستشفي');
  assert.equal(M.isEn('where is my order?'), true); assert.equal(M.isEn('فين الأوردر order'), false);
  assert.equal(M.bareOf('الموظف المتأخر في'), 'موظف متأخر في');
});

test('the 197 starters: each audience its own words, the request before the inquiry about its thing, the longer phrase first', () => {
  assert.equal(ITEMS.length, 197);
  assert.equal(said('customers', 'صباح الخير'), 'رد ترحيبي');
  assert.equal(said('customers', 'بكام الكرسي ده؟'), 'سعر المنتج');
  assert.equal(said('customers', 'عايز الغي الاوردر'), 'إلغاء الأوردر');
  assert.equal(said('customers', 'الأوردر بايظ'), 'منتج تالف');
  assert.equal(said('makers', 'رصيدي كام'), 'الرصيد');
  // an item of another audience never answers
  assert.notEqual(said('makers', 'بكام الكرسي ده؟'), 'سعر المنتج');
  // nothing in the message → no item
  assert.equal(said('customers', 'qwerty zxcv'), null);
  // an item switched off is never matched
  const off = ITEMS.map((x) => (x.name === 'رد ترحيبي' ? { ...x, on: false } : x));
  const hit = M.smart(off, 'customers', M.norm('صباح الخير'), seed.settings.dict); assert.ok(!hit || hit.r.name !== 'رد ترحيبي');
});

test('the general dictionary reads a synonym as its main word; the handoff word is the person\'s — unless it is inside the keyword matched', () => {
  const items = [{ to: 'customers', on: true, kind: 'ask', name: 'حالة الأوردر', keys: ['حالة الأوردر'], keysEn: [], after: {} }];
  assert.equal(M.match(items, 'customers', M.norm('حالة طلبية')), null);
  const hit = M.smart(items, 'customers', M.norm('حالة طلبية'), seed.settings.dict); assert.equal(hit && hit.r.name, 'حالة الأوردر'); assert.equal(hit.via, 'dict');
  assert.ok(M.handoff(seed.settings.handoff, M.norm('عايز أكلم حد'), null)); assert.equal(M.handoff(seed.settings.handoff, M.norm('بكام الكرسي'), null), '');
  const team = [{ to: 'team', on: true, kind: 'req', name: 'حذف عضو', keys: ['امسح الموظف'], keysEn: [], after: {} }];
  const t = M.norm('امسح الموظف ده'); const m = M.match(team, 'team', t);
  assert.equal(m.r.name, 'حذف عضو'); assert.equal(M.handoff(seed.settings.handoff, t, m), '');
});
