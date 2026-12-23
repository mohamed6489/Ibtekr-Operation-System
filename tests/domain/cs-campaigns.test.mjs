import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUmd } from '../helpers/load-umd.mjs';
import '../../app/js/pages/cs-campaigns.js'; import '../../supabase/functions/_shared/campaign-safety.js';
// Who a campaign goes to (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md, decisions 1, 2 and 4) and the wizard's own
// small rules: the page says what cs_campaign_gate (0285) will say before each message, in the same order.
const CS = loadUmd(new URL('../../app/js/blocks/19-cs-domain.js', import.meta.url)); const P = globalThis.IBCsCampaigns;
const NOW = Date.parse('2026-12-22T10:00:00Z'); const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const cu = (id, x) => ({ id, phone: true, consent: true, blocked: false, open: false, complaint: false, last: null, ...(x || {}) });
const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('audience: each one left out says why, once — the first reason in the server\'s order', () => {
  const all = { phone: false, consent: false, blocked: true, open: true, complaint: true, last: ago(1) };
  const list = [cu('a'), cu('b', all), cu('c', { ...all, phone: true }), cu('d', { ...all, phone: true, consent: true }), cu('e', { blocked: false, open: true, complaint: true, last: ago(1) }), cu('f', { open: true, complaint: true, last: ago(1) }), cu('g', { complaint: true, last: ago(1) }), cu('h', { last: ago(1) })];
  const r = CS.audience(list, { exclude: new Set(['e']), skipOpen: true, complaint: true, againDays: 7 }, NOW);
  assert.deepEqual(r.recipients, ['a']); assert.deepEqual(r.out.map((o) => o.id + ':' + o.why), ['b:phone', 'c:opted_out', 'd:blocked', 'e:excluded', 'f:open_order', 'g:complaint', 'h:recent']);
  assert.deepEqual(r.by, { phone: 1, opted_out: 1, blocked: 1, excluded: 1, open_order: 1, complaint: 1, recent: 1 });
  // the same order in the gate: a reason the server gives first is never shown as another
  const gate = read('supabase/migrations/0285_campaign_safety.sql'); const body = gate.slice(gate.indexOf('function public.cs_campaign_gate')); const at = (w) => body.indexOf("'" + w + "'");
  const order = ['opted_out', 'blocked', 'excluded', 'open_order', 'complaint', 'recent']; order.forEach((w) => assert.ok(at(w) > 0, w)); assert.deepEqual([...order].sort((x, y) => at(x) - at(y)), order);
});

test('audience: the switches — an open order, a complaint and «آخر N يوم» count only when they are on; the blocked and the ones who refused always', () => {
  const list = [cu('a', { open: true }), cu('b', { complaint: true }), cu('c', { last: ago(6) }), cu('d', { last: ago(8) }), cu('e', { consent: false }), cu('f', { blocked: true }), cu('g', { last: 'x' })];
  assert.deepEqual(CS.audience(list, {}, NOW).recipients, ['a', 'b', 'c', 'd', 'g']);
  assert.deepEqual(CS.audience(list, { skipOpen: true, complaint: true, againDays: 7 }, NOW).recipients, ['d', 'g']); assert.deepEqual(CS.audience(list, { againDays: 10 }, NOW).recipients, ['a', 'b', 'g']);
  assert.deepEqual(CS.audience(list, { exclude: ['a', 'zz'] }, NOW).out.map((o) => o.id), ['a', 'e', 'f'], 'a plain list of ids works too'); assert.deepEqual(CS.audience(null, null, NOW), { recipients: [], out: [], by: {} });
});

test('the wizard\'s clock is Cairo\'s, winter and summer, whatever the computer\'s; what is not a time is nothing', () => {
  assert.equal(new Date(P.cairoMs('2026-12-23', '11:00')).toISOString(), '2026-12-23T09:00:00.000Z'); assert.equal(new Date(P.cairoMs('2026-07-04', '11:00')).toISOString(), '2026-07-04T08:00:00.000Z', 'summer time');
  assert.equal(new Date(P.cairoMs('2027-01-01', '00:30')).toISOString(), '2026-12-31T22:30:00.000Z'); assert.deepEqual(P.cairoOf(Date.parse('2026-12-31T22:30:00Z')), { date: '2027-01-01', at: '00:30' });
  for (const [d, t] of [['', '11:00'], ['2026-12-23', ''], ['23/12/2026', '11:00'], ['2026-12-23', '11'], [null, null]]) assert.equal(P.cairoMs(d, t), null, d + ' ' + t);
  for (const day of ['2026-04-23', '2026-04-24', '2026-10-29', '2026-10-30', '2026-12-22']) for (const t of ['09:00', '16:45', '21:59']) assert.deepEqual(P.cairoOf(P.cairoMs(day, t)), { date: day, at: t }, day + ' ' + t); // around the two days the clock moves
});

test('the words of a campaign: only what the sender fills; the line that says how to stop is added once', () => {
  assert.deepEqual(P.FILLS, ['اسم_العميل', 'كود_الخصم']); assert.deepEqual(P.badVars(CS, 'أهلاً {اسم_العميل}، الكود {كود_الخصم}'), []); assert.deepEqual(P.badVars(CS, 'أوردر {رقم_الأوردر} لـ {اسم_العميل}'), ['رقم_الأوردر']);
  const sender = read('supabase/functions/_shared/cs-campaign.js') + read('supabase/functions/_shared/cs-wa.js'); P.FILLS.forEach((v) => assert.ok(sender.includes(v), 'the sender knows ' + v));
  const once = CS.withOptOut('خصم 10%'); assert.ok(once.includes(CS.OPT_OUT)); assert.equal(CS.withOptOut(once), once);
});
