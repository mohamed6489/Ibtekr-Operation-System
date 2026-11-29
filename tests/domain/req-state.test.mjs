import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

// 2026-11-28-hr-requests.md decision 2 (Safwat 28 Nov — «في حالة طلبات الاجازة او السلفة او الراحة بتبقا الحالات مفتوح و مرفوض و مقبول»):
// a team request that carries an HR request or an overtime reads that request's state; who may answer it here.
const file = fileURLToPath(new URL('../../app/js/pages/req-state.js', import.meta.url));
globalThis.IBKit = { ME: 'M02' };
globalThis.IBHR = {
  data: {
    requests: [
      { id: 'HR-0091', member: 'M05', type: 'إجازة سنوية', status: 'جديد', ticket: 'TKT-0120' },
      { id: 'HR-0092', member: 'M05', type: 'سُلفة', status: 'قيد المراجعة', ticket: 'TKT-0121' },
      { id: 'HR-0093', member: 'M05', type: 'فترة راحة', status: 'موافق', ticket: 'TKT-0122' },
      { id: 'HR-0094', member: 'M05', type: 'إجازة سنوية', status: 'مرفوض', ticket: 'TKT-0123' },
      { id: 'HR-0095', member: 'M05', type: 'إجازة سنوية', status: 'اتلغى', ticket: 'TKT-0124' },
      { id: 'HR-0096', member: 'M02', type: 'إجازة سنوية', status: 'جديد', ticket: 'TKT-0125' },
      { id: 'HR-0097', member: 'M07', type: 'سُلفة', status: 'جديد', ticket: 'TKT-0126' }],
    overtime: [
      { id: 'OT-0007', member: 'M05', kind: 'overtime', status: 'مستني', ticket: 'TKT-0130' },
      { id: 'OT-0008', member: 'M05', kind: 'rest_day', status: 'مستني', ticket: 'TKT-0131' },
      { id: 'OT-0009', member: 'M05', kind: 'overtime', status: 'اتضاف', ticket: 'TKT-0132' },
      { id: 'OT-0010', member: 'M05', kind: 'overtime', status: 'اترفض', ticket: 'TKT-0133' }] },
  decidesOt: (o) => o.kind !== 'rest_day', // the signed-in member is not an admin here
  can: () => (globalThis.__can || {}),
  member: (code) => ({ M05: { id: 'M05', manager: 'M02' }, M07: { id: 'M07', manager: 'M01' } })[code] || null };
globalThis.IBTickets = { get: (code) => (code === 'TKT-0120' || code === 'TKT-0200' ? { id: code, status: 'open' } : null) };
runInThisContext(readFileSync(file, 'utf8'), { filename: file });
const RS = globalThis.IBReqState;

test('an HR request: «مفتوح» while new or in review, then «مقبول» / «مرفوض»; «اتلغى» when its member took it back', () => {
  assert.deepEqual(['TKT-0120', 'TKT-0121', 'TKT-0122', 'TKT-0123', 'TKT-0124'].map((id) => RS.of({ id, status: 'open' }).label), ['مفتوح', 'مفتوح', 'مقبول', 'مرفوض', 'اتلغى']);
  assert.deepEqual(['TKT-0120', 'TKT-0122', 'TKT-0123', 'TKT-0124'].map((id) => RS.of({ id }).cls), ['open', 'resolved', 'rejected', 'closed']);
  assert.equal(RS.of({ id: 'TKT-0120' }).kind, 'hr'); assert.equal(RS.of({ id: 'TKT-0120' }).row.id, 'HR-0091');
});

test('an overtime: «مفتوح» while waiting, «مقبول» once added, «مرفوض» when not', () => {
  assert.deepEqual(['TKT-0130', 'TKT-0132', 'TKT-0133'].map((id) => RS.of({ id }).label), ['مفتوح', 'مقبول', 'مرفوض']);
  assert.equal(RS.of({ id: 'TKT-0130' }).kind, 'ot');
});

test('a team request that carries no HR request keeps its own states (none here)', () => {
  assert.equal(RS.of({ id: 'TKT-0200', status: 'in_progress' }), null); assert.equal(RS.of(null), null); assert.equal(RS.of({}), null);
});

test('find: an alert names the request by its team request, its HR row or its overtime row', () => {
  const a = RS.find({ code: 'TKT-0120' }); assert.equal(a.rq.id, 'HR-0091'); assert.equal(a.ot, null); assert.equal(a.t.id, 'TKT-0120'); assert.equal(a.code, 'TKT-0120');
  const b = RS.find({ hr: 'HR-0092' }); assert.equal(b.rq.id, 'HR-0092'); assert.equal(b.code, 'TKT-0121'); assert.equal(b.t, null); // a team request the member does not see
  const c = RS.find({ ot: 'OT-0007' }); assert.equal(c.ot.id, 'OT-0007'); assert.equal(c.rq, null); assert.equal(c.code, 'TKT-0130');
  const d = RS.find({ code: 'TKT-0200' }); assert.equal(d.rq, null); assert.equal(d.ot, null); assert.equal(d.t.id, 'TKT-0200');
});

test('canDecide: the server\'s rule — the direct manager, hr.approve F or the admin, never his own (the admin his own too); a rest day the admin\'s; never a decided one', () => {
  globalThis.__can = {};
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0120' })), true, 'M02 manages M05');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0126' })), false, 'M07 is not his — another manager decides');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0125' })), false, 'his own request');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0122' })), false, 'decided');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0130' })), true, 'an overtime of a member he manages');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0131' })), false, 'a rest day waits for the admin');
  globalThis.__can = { approve: true };
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0126' })), true, 'hr.approve F decides anyone else\'s');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0125' })), false, 'still not his own');
  globalThis.__can = { admin: true };
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0126' })), true);
  // 2026-11-29-requests-alerts.md decision 1 (Safwat — «الادرة هيا الادمن - و اقدر اقبل طلب لنفسي»): the admin answers his own (the server's
  // hr_can_decide lets him); still never a decided one
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0125' })), true, 'the admin\'s own request');
  assert.equal(RS.canDecide(RS.of({ id: 'TKT-0122' })), false, 'decided');
  assert.equal(RS.canDecide(null), false);
});
