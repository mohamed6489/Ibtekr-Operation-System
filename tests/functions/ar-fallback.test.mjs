import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ESCALATE, MAX_ANSWER, MAX_INPUT, MAX_PER_DAY, askerOf, cleanAnswer, mayAsk, promptOf, SYSTEM } from '../../supabase/functions/_shared/ar-fallback.js';

// «الرد الآلي» — the model's one job (Safwat 30 Dec 2026: «الحالات اللي مفيش كلمة مسكتها → موديل fallback»). The engine stays rules
// and words; the model is asked only when nothing matched, it reads the person's words only, and a line with a figure, a promise,
// money, a complaint or a foreign link never leaves. These tests hold the prompt, the sieve and the day's cap — not the network.

test('the prompt carries the person’s words and nothing of the system', () => {
  const p = promptOf({ aud: 'customers', text: 'لو سمحت أنا عايز أعرف حاجة عن 01234567890 وشكراً' });
  assert.match(p, /عميل/);
  assert.ok(!/01234567890/.test(p), 'a phone is masked');
  assert.match(p, /عايز أعرف/);
  assert.ok(p.length <= MAX_INPUT + 60);
  assert.match(SYSTEM, /ESCALATE/);
  assert.match(SYSTEM, /رقم/);
});

test('a clean line goes out, and everything doubtful is refused', () => {
  const ok = 'أهلًا بيك 🙏 ابعتلي اسم المنتج أو صورته وأنا أقولك كل حاجة عنه.';
  assert.equal(cleanAnswer(ok), ok);
  assert.equal(cleanAnswer(''), null);
  assert.equal(cleanAnswer(ESCALATE), null);
  assert.equal(cleanAnswer('السعر 250 جنيه'), null, 'a figure never goes out');
  assert.equal(cleanAnswer('السعر ٢٥٠'), null, 'an Arabic figure too');
  assert.equal(cleanAnswer('هوصل الشحنة بكرة الصبح'), null, 'a promise of a time is a figure-free promise but says «بكرة»');
  assert.equal(cleanAnswer('تقدر تسترجع فلوسك'), null, 'money is a person’s');
  assert.equal(cleanAnswer('هنشوف شكوتك'), null, 'a complaint is a person’s');
  assert.equal(cleanAnswer('شوف هنا https://example.com/x'), null, 'no foreign link');
  assert.equal(cleanAnswer('شوف https://ibtekr.club/ar/shop/'), 'شوف https://ibtekr.club/ar/shop/');
  assert.equal(cleanAnswer('**عريض**'), null, 'no markdown');
  assert.equal(cleanAnswer('ا'.repeat(MAX_ANSWER + 1)), null, 'too long');
});

test('the cap: the switch on, a provider and its key, and fewer than two calls today', () => {
  const ai = { provider: 'claude', model: 'from-settings', key: true };
  assert.equal(mayAsk({ live: true, used: 0, ai }), true);
  assert.equal(mayAsk({ live: true, used: MAX_PER_DAY - 1, ai }), true);
  assert.equal(mayAsk({ live: true, used: MAX_PER_DAY, ai }), false);
  assert.equal(mayAsk({ live: false, used: 0, ai }), false);
  assert.equal(mayAsk({ live: true, used: 0, ai: { ...ai, key: false } }), false);
  assert.equal(mayAsk({ live: true, used: 0, ai: { provider: '', model: '', key: true } }), false);
});

test('a failing provider sends nothing at all', async () => {
  const fail = async () => ({ ok: false, json: async () => ({}) });
  const ask = askerOf({ env: { ANTHROPIC_API_KEY: 'k' }, ai: { provider: 'claude', model: 'm', key: true }, fetch: fail });
  assert.equal(await ask({ aud: 'customers', text: 'سؤال' }), null);
  // no key, or another provider, means no call
  assert.equal(await askerOf({ env: {}, ai: { provider: 'claude', model: 'm', key: true }, fetch: fail })({ aud: 'customers', text: 'x' }), null);
  assert.equal(await askerOf({ env: { ANTHROPIC_API_KEY: 'k' }, ai: { provider: 'openai', model: 'm', key: true }, fetch: fail })({ aud: 'customers', text: 'x' }), null);
});

test('an answer with a figure in it is thrown away even when the provider says it is fine', async () => {
  const good = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: 'السعر 250 جنيه' }] }) });
  const ask = askerOf({ env: { ANTHROPIC_API_KEY: 'k' }, ai: { provider: 'claude', model: 'm', key: true }, fetch: good });
  assert.equal(await ask({ aud: 'customers', text: 'بكام؟' }), null);
  const fine = async () => ({ ok: true, json: async () => ({ content: [{ type: 'text', text: 'ابعتلي اسم المنتج وأنا أقولك.' }] }) });
  assert.equal(await askerOf({ env: { ANTHROPIC_API_KEY: 'k' }, ai: { provider: 'claude', model: 'm', key: true }, fetch: fine })({ aud: 'customers', text: 'سؤال' }), 'ابعتلي اسم المنتج وأنا أقولك.');
});

test('the runner asks only on «not_understood», after the switch and the number’s own switches', () => {
  const src = readFileSync(new URL('../../supabase/functions/_shared/ar-run.ts', import.meta.url), 'utf8');
  assert.match(src, /d\.what === 'handoff' && d\.code === 'not_understood'/);
  assert.match(src, /mayAsk\(\{ live: true, used, ai \}\)/);
  assert.match(src, /code: 'model'/);
  // the model's answer is a reply like any other: the scope rule runs after it (a request or a handover still goes to a person)
  const iAsk = src.indexOf("code: 'model'"); const iScope = src.indexOf('scopeOf(d.item, d.state, said)');
  assert.ok(iAsk > 0 && iScope > iAsk, 'the scope rule comes after the model');
});
