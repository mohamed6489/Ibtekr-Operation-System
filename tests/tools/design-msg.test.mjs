// P8: the customer's message about his design — the words, the link, and the two things it must never say.
//
// The message is plain text: the same body goes on WhatsApp (customerSend) and in the e-mail (Resend). What it carries is one thing the
// customer needs — the link that opens his own design and nothing else. No price, no address, no other design's number; and a message
// with no link, or with a design number that is not a number, is refused here rather than sent empty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_MSG_DAYS_DEF, designSubject, designText } from '../../supabase/functions/_shared/design-msg.js';

const LINK = 'https://design.ibtekr.club/?approve=AbC123';

test('the message says the design, the link and how long the link lives', () => {
  const m = designText({ kind: 'approve', no: 1052, customer: 'سلوى زيتوني', link: LINK, days: 7 });
  assert.equal(m.ok, true);
  assert.match(m.text, /^أهلًا سلوى زيتوني\n/);
  assert.match(m.text, /D-1052/);
  assert.ok(m.text.includes(LINK));
  assert.match(m.text, /شغّال 7 أيام/);
  assert.equal(m.subject, 'تصميمك D-1052 جاهز');
  assert.equal(designText({ no: 7, link: LINK }).text.includes('يوم واحد') === false, true, 'the default is a week');
  assert.equal(DESIGN_MSG_DAYS_DEF, 7);
  assert.match(designText({ no: 7, link: LINK, days: 1 }).text, /يوم واحد/);
  assert.match(designText({ no: 7, link: LINK, days: 2 }).text, /يومين/);
});

test('a message with no link, or with no design number, is refused instead of sent empty', () => {
  assert.deepEqual(designText({ no: 1052, link: '' }), { ok: false, reason: 'link' });
  assert.deepEqual(designText({ no: 1052, link: 'javascript:alert(1)' }), { ok: false, reason: 'link' });
  assert.deepEqual(designText({ no: '', link: LINK }), { ok: false, reason: 'design' });
  assert.deepEqual(designText({ no: 'D-1052', link: LINK }), { ok: false, reason: 'design' });
});

test('nothing but the design, the link and the days: no price, no address, no other design', () => {
  const m = designText({ kind: 'edit', no: 1053, customer: 'منى <b>', link: LINK, days: 3 });
  assert.equal(m.ok, true);
  assert.ok(!/<b>/.test(m.text), 'a name with markup is cleaned');
  assert.ok(!/ج\.م|جنيه|شارع|القاهرة|D-1052/.test(m.text), m.text);
  assert.equal(designSubject('10<script>'), 'تصميمك D-10 script جاهز');
});
