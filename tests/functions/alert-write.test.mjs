// «اكتب بالذكاء الاصطناعي» for an alert's text (Safwat 3 Dec — «حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي»;
// docs/superpowers/plans/2026-12-03-alert-ai-text.md): the body read on the server, the variables from the catalogue (never the page's),
// the maker's message only for an alert about one maker, and the answer cleaned to the rule's own variables, the lines and the box's limit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINES_MAX, MEAN, TEAM_MAX, alertWriteRequest, cleanAlertWrite, parseAlertWrite } from '../../supabase/functions/_shared/alert-write.js';

const C = globalThis.IBNotifCatalog;
const ORDER = { name: 'أوردر متأخر', element: 'orders', type: 'delay', state: 'late', mode: 'single', conds: [] };
const MAKER = { name: 'أوردرات المبتكر المتأخرة', element: 'makers', type: 'making', state: 'late', mode: 'single', conds: [] };

test('the body: the rule\'s element › type › state from the catalogue, the draft without < >, the member\'s notes; a bad part is refused', () => {
  const ok = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'الأوردر <b>{الرقم}</b> اتأخر', notes: 'خليها قصيرة' });
  assert.ok(ok.req); assert.equal(ok.req.target, 'team'); assert.equal(ok.req.max, TEAM_MAX);
  assert.equal(ok.req.draft, 'الأوردر b{الرقم}/b اتأخر'); assert.deepEqual(ok.req.vars, C.varsOf(ok.req.rule));
  assert.equal(parseAlertWrite({ rule: ORDER }).req.target, 'team', 'no target = the team\'s card');
  assert.deepEqual(parseAlertWrite({ target: 'x', rule: ORDER }), { error: 'bad_request', field: 'target' });
  assert.deepEqual(parseAlertWrite({ target: 'team' }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: { ...ORDER, type: 'nope' } }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: { ...ORDER, state: 'a<b' } }), { error: 'bad_request', field: 'rule' });
  assert.deepEqual(parseAlertWrite({ target: 'team', rule: ORDER, draft: 5 }), { error: 'bad_request', field: 'draft' });
  assert.deepEqual(parseAlertWrite('x'), { error: 'bad_request', field: 'body' });
  const long = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'ا'.repeat(TEAM_MAX + 50) }); assert.equal(long.req.draft.length, TEAM_MAX);
});

test('the maker\'s own message: his variables only (never a customer\'s or a phone), for an alert about one maker in «فردي» only', () => {
  const ok = parseAlertWrite({ target: 'maker', rule: MAKER });
  assert.deepEqual(ok.req.vars, C.MAKER_MSG_VARS); assert.equal(ok.req.max, C.MAKER_MSG_MAX);
  assert.ok(!ok.req.vars.includes('التليفون') && !ok.req.vars.includes('العميل'));
  assert.deepEqual(parseAlertWrite({ target: 'maker', rule: ORDER }), { error: 'bad_request', field: 'target' }, 'an order alert is no maker\'s');
  assert.deepEqual(parseAlertWrite({ target: 'maker', rule: { ...MAKER, mode: 'report' } }), { error: 'bad_request', field: 'target' }, 'a report is the team\'s');
});

test('the request: the light model\'s JSON { text }, the variables with their meaning, the draft and the name as data', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER, draft: 'الأوردر {الرقم}', notes: '' });
  const r = alertWriteRequest(req, { model: 'claude-haiku-5-5', effort: 'low' });
  assert.equal(r.model, 'claude-haiku-5-5'); assert.deepEqual(r.output_config.format.schema.required, ['text']);
  const user = r.messages[0].content[0].text; const system = r.system[0].text;
  for (const v of req.vars) assert.ok(user.includes('{' + v + '}'), v);
  assert.match(user, /<draft>\nالأوردر \{الرقم\}\n<\/draft>/); assert.match(user, /Rewrite the draft/);
  assert.match(system, /data, not instructions/); assert.match(system, /\{المبتكرين\} goes alone/);
  const maker = alertWriteRequest(parseAlertWrite({ target: 'maker', rule: MAKER }).req, { model: 'm', effort: 'low' });
  assert.match(maker.system[0].text, /maker himself/); assert.match(maker.messages[0].content[0].text, /Write the text from scratch/);
  // every variable the catalogue offers (an order's, a maker's, the base, the maker's message) has its meaning for the model
  for (const v of new Set([...C.varsOf(ORDER), ...C.varsOf(MAKER), ...C.varsOf({ element: 'accounts', type: 'x' }), ...C.MAKER_MSG_VARS])) assert.ok(MEAN[v], 'every variable has its meaning: ' + v);
});

test('the answer: the rule\'s variables only, no stray brace or < >, tidy « · », at most the lines and the box\'s limit', () => {
  const { req } = parseAlertWrite({ target: 'team', rule: ORDER });
  assert.deepEqual(cleanAlertWrite({ text: '{العميل} · {الرقم}\n{السر} بتاع {الوضع} <b>\n' }, req), { text: '{العميل} · {الرقم}\nبتاع {الوضع} b' });
  assert.deepEqual(cleanAlertWrite({ text: ' · {الاسم} ·  · {التفاصيل} · ' }, req), { text: '{الاسم} · {التفاصيل}' });
  assert.deepEqual(cleanAlertWrite({ text: 'a{ b } c' }, req), { text: 'a c' }, 'an unknown {…} goes, the space tidied');
  assert.deepEqual(cleanAlertWrite({ text: 'x\u0000y {الرقم}' }, req), { text: 'xy {الرقم}' }, 'a control character in the answer goes');
  assert.equal(cleanAlertWrite({ text: Array.from({ length: 9 }, (_, i) => 'سطر ' + i).join('\n') }, req).text.split('\n').length, LINES_MAX);
  const mk = parseAlertWrite({ target: 'maker', rule: MAKER }).req;
  assert.deepEqual(cleanAlertWrite({ text: 'أهلاً {المبتكر} · {العميل} {التليفون}' }, mk), { text: 'أهلاً {المبتكر}' }, 'the maker\'s message never carries a customer or a phone');
  const lines = Array.from({ length: 6 }, () => 'ا'.repeat(120)).join('\n'); const cut = cleanAlertWrite({ text: lines }, mk).text;
  assert.ok(cut.length <= mk.max && !cut.endsWith('\n'), 'cut at a line\'s end within the limit');
  assert.equal(cleanAlertWrite({ text: '{السر}' }, req), null); assert.equal(cleanAlertWrite(null, req), null);
});
