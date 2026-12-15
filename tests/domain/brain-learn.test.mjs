// «الكلام الجديد» in the assistants (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-assistants-consent-learning.md decisions 3–4)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUmd } from '../helpers/load-umd.mjs';

globalThis.self = globalThis.self || {};
globalThis.self.IBArMatch = loadUmd(new URL('../../app/js/pages/ar-match.js', import.meta.url));
const L = loadUmd(new URL('../../app/js/pages/brain-learn.js', import.meta.url));
const B = loadUmd(new URL('../../app/js/pages/system-brain.js', import.meta.url))(loadUmd(new URL('../../app/js/blocks/27-commands-domain.js', import.meta.url)));
const PAGES = [['orders', 'الأوردرات'], ['makers', 'المبتكرين'], ['accounts', 'الحسابات'], ['inventory', 'المخزن'], ['tickets', 'طلبات الفريق'], ['products', 'المنتجات'], ['cs', 'خدمة العملاء'], ['hr', 'الموارد البشرية'], ['reports', 'التقارير']].map(([id, label]) => ({ id, label }));
const ctx = { vendors: ['antekama'], today: '2026-12-15', pages: PAGES };
const DICT = [['أوردر', 'طلب · طلبية · اوردري', 'order · my order'], ['مبتكر', 'فيندور · صنايعي · المورد', 'vendor · maker · supplier'], ['تقرير', 'ريبورت · إحصائية · ملخص', 'report · summary']];

test('every meaning is a request the system understands by itself (no outside AI)', () => {
  for (const m of L.MEANINGS) assert.notEqual(B.understand(m.text, ctx).type, 'unknown', m.text);
});

test('the meanings are the server\'s list (ai_meaning_ok in 0260), the same texts', () => {
  const sql = readFileSync(new URL('../../supabase/migrations/0260_ai_phrases.sql', import.meta.url), 'utf8');
  const body = sql.slice(sql.indexOf('function public.ai_meaning_ok'), sql.indexOf('$$;', sql.indexOf('function public.ai_meaning_ok')));
  const list = [...body.matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(list.sort(), L.MEANINGS.map((m) => m.text).sort());
});

test('norm: folded like the server keeps it, without digits', () => {
  assert.equal(L.norm('  فلوس  الصنايعيّة 0100 '), 'فلوس الصنايعيه');
  assert.equal(L.norm('إحصائية'), 'احصائيه');
});

test('rewrite: a learned phrase — the whole message, or a phrase of two words inside it — becomes its meaning; else the dictionary\'s main words', () => {
  const w = { phrases: [{ phrase: 'فلوس الصنايعيه', meaning: 'افتح حسابات المبتكرين' }, { phrase: 'اتاخرو', meaning: 'الأوردرات المتأخرة' }], dict: DICT };
  assert.equal(L.rewrite('فلوس الصنايعية', w), 'افتح حسابات المبتكرين');
  assert.equal(L.rewrite('عايز اعرف فلوس الصنايعية كام', w), 'افتح حسابات المبتكرين');
  assert.equal(L.rewrite('اتاخرو', w), 'الأوردرات المتأخرة');
  assert.equal(L.rewrite('مين اتاخرو', w), ''); // one word inside a longer message is not taken
  assert.equal(L.rewrite('هاتلي ريبورت', w), 'هاتلي تقرير');
  assert.equal(L.rewrite('كلام تاني خالص', w), '');
});

test('suggest: up to three meanings whose words the message says (after the dictionary), the best first; nothing said = none', () => {
  const w = { phrases: [], dict: DICT };
  assert.deepEqual(L.suggest('الطلبيات اللي اتأخرت', w).slice(0, 1), ['الأوردرات المتأخرة']);
  assert.ok(L.suggest('مستحقات الصنايعي', w).includes('افتح حسابات المبتكرين'));
  assert.ok(L.suggest('مستحقات الصنايعي', w).length <= 3);
  assert.deepEqual(L.suggest('ازيك عامل ايه', w), []);
  assert.deepEqual(L.askOf(['الأوردرات المتأخرة']).options, ['الأوردرات المتأخرة', L.OTHER]);
});
