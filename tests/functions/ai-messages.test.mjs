import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASES, SEES, seesOf } from '../../supabase/functions/_shared/ai-agents.js';
import { DATA_KINDS, aboutMessages, messagesData, shareKinds } from '../../supabase/functions/_shared/ai-assistant.js';

// «خدمة العملاء تقرا نص المحادثة» (AM-006 — Safwat 30 Dec 2026). The customer service assistant reads the conversation it answers:
// the same rows the member's own permission already shows them, the text and the kind only — never a phone, an address or an
// attachment — and the six newest messages of each conversation, oldest first.

const conv = (id, extra) => Object.assign({ id, seg: 'customers', status: 'مستنية ردنا', last_in_at: '2026-12-30T10:00:00Z' }, extra || {});
const msg = (id, kind, text, at) => ({ conversation_id: id, kind, text, created_at: at });

test('the kind is read by the assistants that are given it, and only them', () => {
  assert.ok(SEES.includes('messages'));
  assert.deepEqual(seesOf({ sees: ['customers', 'messages'] }), ['customers', 'messages']);
  assert.deepEqual(seesOf({ sees: ['messages', 'nonsense'] }), ['messages']);
  assert.deepEqual(seesOf({ sees: ['orders'] }), ['orders']);
});

test('a conversation comes back with its own words, oldest first, and nothing else', () => {
  const out = messagesData([conv('c1')], [
    msg('c1', 'out', 'تمام يا فندم', '2026-12-30T09:06:00Z'),
    msg('c1', 'in', 'الاوردر فين؟', '2026-12-30T09:00:00Z'),
  ]);
  assert.equal(out.total, 1);
  const c = out.rows[0];
  assert.deepEqual(c.messages.map((m) => m.text), ['الاوردر فين؟', 'تمام يا فندم']);
  assert.deepEqual(c.messages.map((m) => m.who), ['العميل', 'الفريق']);
  for (const m of c.messages) assert.deepEqual(Object.keys(m).sort(), ['at', 'text', 'who'], 'no field but the words');
  assert.ok(!('phone' in c) && !('address' in c) && !('handle' in c), 'no phone or address on the conversation');
});

test('the six newest of a conversation, and a conversation with no words is left out', () => {
  // the query reads the newest first, and the shape keeps the newest six and turns them round
  const many = Array.from({ length: 9 }, (_, i) => msg('c1', 'in', 'رسالة ' + (i + 1), '2026-12-30T09:0' + i + ':00Z')).reverse();
  const out = messagesData([conv('c1'), conv('c2')], many);
  assert.equal(out.total, 1, 'c2 has no messages');
  assert.equal(out.rows[0].messages.length, 6);
  assert.equal(out.rows[0].messages[5].text, 'رسالة 9', 'the newest six, in order');
  assert.equal(out.rows[0].messages[0].text, 'رسالة 4', 'the oldest of the six');
});

test('a merged conversation is not read', () => {
  const out = messagesData([conv('c1', { merged_into: 'c9' })], [msg('c1', 'in', 'كلام', '2026-12-30T09:00:00Z')]);
  assert.equal(out.total, 0);
});

test('the assistant is told it reads the conversations, and the read stays inside the system', () => {
  assert.match(BASES.cs, /المحادثات/);
  assert.match(BASES.cs, /never copy a phone/);
  const src = readFileSync(new URL('../../supabase/functions/ai-content/index.ts', import.meta.url), 'utf8');
  const i = src.indexOf("case 'messages':");
  assert.ok(i > 0, 'the kind is read');
  const block = src.slice(i, src.indexOf('return messagesData(', i)); // the gate of the question sits first now (v4)
  assert.match(block, /cs_conversations/);
  assert.match(block, /cs_messages/);
  assert.match(block, /select\('conversation_id, kind, text, created_at'\)/);
  assert.ok(!/phone|address|media|attachment/i.test(block), 'no phone, address or attachment is read');
});

test('the registry takes the new kind, and only the customer service row gets it', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0435_ai_cs_reads_messages.sql', import.meta.url), 'utf8');
  assert.match(sql, /'messages'\]::text\[\]/);
  assert.match(sql, /where id = 'cs'/);
  assert.equal((sql.match(/where id = 'cs'/g) || []).length, 1, 'one row is touched');
  assert.match(sql, /create or replace function public\.ai_agent_save/);
});

test('in a shared request the member approves the kind first, in a normal one it is read as before', () => {
  // Safwat 30 Dec: a conversation's text is a customer's data — in «مشاركة» it is read only with the member's approval of the kind,
  // and the normal chat reads it with the member's own permission (like customers and tickets), with no question.
  assert.ok(DATA_KINDS.includes('messages'), 'the kind is one the sharing screen can ask about');
  assert.deepEqual(shareKinds(['messages']), ['messages'], 'approved → read');
  assert.deepEqual(shareKinds(['orders']), ['orders'], 'another kind does not bring it along');
  assert.deepEqual(shareKinds(['messages', 'messages']), ['messages'], 'once');
  assert.deepEqual(shareKinds(['messages', 'nonsense']), ['messages'], 'only known kinds');
});

test('a message\'s own words are masked before they are read, and an address is never read at all', () => {
  // the query reads the newest first; messagesData turns them round
  const out = messagesData([conv('c1')], [
    msg('c1', 'in', 'اللينك https://example.com/order/12', '2026-12-30T09:03:00Z'),
    msg('c1', 'in', 'العنوان 12 شارع النيل، عمارة 3، شقة 7، الدور التاني', '2026-12-30T09:02:00Z'),
    msg('c1', 'in', 'رقمي 0100 123 4567 واكتبلي على sales@ibtekr.club', '2026-12-30T09:01:00Z'),
    msg('c1', 'in', 'كلمني على 01001234567', '2026-12-30T09:00:00Z'),
  ]);
  const t = out.rows[0].messages.map((m) => m.text);
  assert.ok(!t[0].includes('01001234567'), 'an Arabic-digit phone is masked: ' + t[0]);
  assert.ok(t[0].includes('•••'), t[0]);
  assert.ok(!t[1].includes('0100 123 4567') && !t[1].includes('sales@ibtekr.club'), 'a phone with spaces and an e-mail: ' + t[1]);
  assert.equal(t[2], '[عنوان]', 'a street, a building, a flat and a floor: never read');
  assert.ok(!t[3].includes('example.com'), 'a link is masked: ' + t[3]);
});

test('the conversations are read only when the question itself is about them', () => {
  for (const q of ['العميل قال إيه في المحادثة؟', 'إيه آخر رسايل العميل؟', 'what did the customer say in the chat?']) assert.ok(aboutMessages(q), q);
  for (const q of ['كام عميل جديد؟', 'إجمالي مبيعات الشهر', 'مين أكبر مبتكر؟', '']) assert.ok(!aboutMessages(q), q);
});

test('a note of the team is never read as the conversation, and addresses and numbers are hidden in the ways people write them', async () => {
  const { hasAddress, maskLite } = await import('../../supabase/functions/_shared/ar-learn.js');
  const d = messagesData([{ id: 'c1' }], [{ conversation_id: 'c1', kind: 'note', text: 'ملاحظة داخلية', created_at: '2027-01-02T10:00:00Z' }, { conversation_id: 'c1', kind: 'in', text: 'فين الأوردر؟', created_at: '2027-01-02T09:00:00Z' }]);
  assert.deepEqual(d.rows[0].messages.map((m) => m.text), ['فين الأوردر؟']);
  for (const t of ['العنوان: المعادي', 'عنواني مدينة نصر', '5 ش النصر', 'ش. النصر', 'برج السلام الدور 3', '12 Nile St, apt 4', 'my address is Maadi']) assert.ok(hasAddress(t), t);
  for (const t of ['بكام الشنطة دي؟', 'عايز شمعة كبيرة', 'الشحن بكام؟']) assert.ok(!hasAddress(t), t);
  for (const t of ['010.1234.5678', '010/1234/5678', '010_1234_5678', '٠١٠ ١٢٣٤ ٥٦٧٨', 'name@instapay', '@nohaa.shop']) assert.ok(!/\d{3}|@/.test(maskLite(t)), maskLite(t));
  assert.equal(maskLite('بياخد 3 أيام بـ 150 جنيه'), 'بياخد 3 أيام بـ 150 جنيه');
});
