// deno-lint-ignore-file no-explicit-any
// AM-009 (صفوت 28 ديسمبر — «كل رد آلي لازم يبان عليه إنه آلي»): the last line of every automatic message of a customer — stored and sent the same, in
// the customer's language, once; never on a maker's or a member's
import { assertEquals } from 'jsr:@std/assert@1';
import { autoSign, signEn } from '../_shared/cs-auto.js';
import { numbersOf, sendAuto } from '../_shared/cs-auto-run.ts';
import { fakeDb } from '../_test/fakes.ts';

const AR = '— خدمة العملاء الذكية (رد آلي)';
Deno.test('the signature: Arabic and English, once, and nothing on an empty text', () => {
  assertEquals(autoSign('أهلًا', signEn('أهلًا')), 'أهلًا\n\n' + AR); assertEquals(autoSign(autoSign('أهلًا', false), false), 'أهلًا\n\n' + AR);
  assertEquals(autoSign('Hello', signEn('Hello')), 'Hello\n\n— Smart customer service (an automatic reply)'); assertEquals(autoSign('', false), '');
});

Deno.test('the signature is on the stored row too, for a customers\' number alone', async () => {
  const stored = async (audience: string) => {
    const nums = [{ id: 'wa9', name: 'رقم', audience, kind: 'qr', status: 'connected' }];
    const db = fakeDb({ cs_channels: nums, cs_conversations: [{ id: 'c1', status: 'جديدة' }], cs_messages: [] });
    const deps = { env: {}, db, now: () => '2027-01-02T12:00:00.000Z' } as any;
    await sendAuto(deps, { nums: await numbersOf(deps) } as any, { channel: 'wa9', convId: 'c1', externalId: '201000000000', phone: '201000000000', customerId: null, lastInAt: '2027-01-02T12:00:00.000Z' } as any,
      { text: 'أهلًا', mode: 'text', params: [], template: null, ruleId: 'ar', dueAt: '2027-01-03T08:00:00.000Z' }, {} as any);
    return db.rows('cs_messages')[0].text;
  };
  assertEquals(await stored('customers'), 'أهلًا\n\n' + AR); assertEquals(await stored('vendors'), 'أهلًا');
});
