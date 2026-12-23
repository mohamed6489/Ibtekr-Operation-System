import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../../tools/autoreply-proto/seed.mjs';
import { INFO, WORDS, customersAfter } from './ar-info.mjs';
import { abroad, govIn, offersLine } from '../../supabase/functions/_shared/ar-answer.js';

// «الرد الآلي» for the customers, stage 2 (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 7–12): the messages are the shapes customers write
// (no real one of them) on the rows of 0296.
await import(new URL('../../supabase/functions/_shared/ar-engine.js', import.meta.url).href);
const M = globalThis.IBArMatch; const E = globalThis.IBArEngine;
const ITEMS = customersAfter(seed.items).map((r) => Object.assign({}, r.spec, { id: r.id, to: r.aud, kind: r.kind, name: r.name, on: true }));
const run = (text, o) => E.decide(Object.assign({ aud: 'customers', text, items: ITEMS, settings: seed.settings, now: { ms: 1e12, day: '2026-12-23', min: 720 }, open: true, answer: ['customers'], requests: ['customers'], state: { seen: true } }, o || {}));
const name = (t) => { const d = run(t); return d.code === 'upset' ? '!' : d.item ? d.item.name : d.what + ':' + d.code; };

test('0296: eight replies, words that fit the column, choices that open something', () => {
  assert.equal(INFO.length, 8); assert.equal(Object.keys(WORDS).length, 20);
  for (const r of ITEMS) { assert.ok(r.keys.length <= 60 && (r.keysEn || []).length <= 60, r.name); assert.equal(new Set(r.keys).size, r.keys.length, r.name); }
  for (const r of INFO) { assert.ok(r.spec.text.length <= 1500 && r.spec.textEn); assert.doesNotMatch(r.spec.text, /\+?\d{8,}/); // no transfer number: Safwat didn't give one
    for (const c of r.spec.choices) { const [t, a, b] = c.to.split(':'); assert.ok(c.to === 'human' || ITEMS.some((x) => (t === 'reply' ? x.id === a : t === 'req' ? x.kind === 'req' && x.d === a && x.el === b : x.kind === 'ask' && x.el === a && x.d === b)), r.name + ' → ' + c.to); } }
  assert.match(INFO.find((r) => r.name === 'مقاس أو لون مخصوص').spec.text, /50%/); assert.match(INFO.find((r) => r.name === 'الاسترجاع والاستبدال').spec.text, /14 يوم/);
});

test('decision 7: what a customer asks before he orders finds its own reply — and an order\'s question still its own', () => {
  const T = { 'الشحن بكام؟': 'سعر الشحن', 'هو مصاريف الشحن كام لاسكندرية': 'سعر الشحن', 'وهل فية توصيل للمنصورة': 'سعر الشحن', 'بتشحنوا الصعيد؟': 'سعر الشحن', 'متاح تقسيط؟': 'التقسيط', 'ينفع ادفع بالفيزا': 'طرق الدفع', 'بس انا بدفع عند الاستلام': 'طرق الدفع',
    'ايه سياسة الاسترجاع': 'الاسترجاع والاستبدال', 'و افرض الحاجة وحشة': 'الاسترجاع والاستبدال', 'لو ماعجبنيش ينفع ارجعه؟': 'الاسترجاع والاستبدال', 'فيه معاينة؟': 'الاسترجاع والاستبدال', 'ولو عايزها بمقاس مختلف متاح؟': 'مقاس أو لون مخصوص', 'ممكن واحدة زي دي باسم بنتي': 'مقاس أو لون مخصوص',
    'انتوا مكانكم فين؟': 'المعرض والفرع', 'عندكم فرع؟': 'المعرض والفرع', 'فيه خصم؟': 'العروض والخصومات', 'السعر غالي شوية': 'العروض والخصومات', 'بيوصل في كام يوم': 'مدة التوصيل', 'طب هي بتاخد اد ايه وقت لحد ما توصل': 'مدة التوصيل', 'تأكيد': 'تأكيد الأوردر', 'Confirmed': 'تأكيد الأوردر',
    'بسأل عن الاسعار': 'سعر المنتج', 'هي طولها كام': 'مقاس المنتج', 'اخبار الاوردر ايه': 'حالة الأوردر', 'هستلم امتى': 'الشحن', 'هو الاوردر لسه ماوصلش ليه': 'الشحن', 'الحساب كام': 'القيم والباقي', 'اطلبها ازاي': 'أوردر جديد', 'عايز ارجع المنتج': 'طلب مرتجع', 'محتاج ابدلها': 'طلب تبديل', 'مفيش رد ليه': 'محدش رد عليا', 'صباح الفل': 'رد ترحيبي', 'where is my order': 'حالة الأوردر' };
  for (const [t, n] of Object.entries(T)) assert.equal(name(t), n, t);
});

test('decision 8: Franco is read and answered in Arabic; English stays English; a slip of the keyboard and «بكاااام»', () => {
  for (const [t, n] of Object.entries({ 'bkam da': 'سعر المنتج', '3ayz a3raf el se3r law sam7t': 'سعر المنتج', 'el sha7n bkam': 'سعر الشحن', 'saba7 el5er': 'رد ترحيبي', '3ayza atlob': 'أوردر جديد', 'fe ta2seet?': 'التقسيط', 'بكاااااام دي': 'سعر المنتج', 'المقاسسات ايه': 'مقاس المنتج', 'عايز استرجاغ': 'طلب مرتجع' })) assert.equal(name(t), n, t);
  assert.equal(run('bkam el sha7n').say[0].en, false); assert.equal(run('how much is shipping').say[0].en, true);
  for (const t of ['how much for a single one', 'IBTANTCH010-BUR', 'Can I order the lamp in a larger size', 'https://ibtekr.club/product/3ard/', 'mp3 player']) assert.equal(M.franco(t), t);
  // an everyday word one letter away from a keyword is no slip
  for (const t of ['المفروض استلم بكره', 'هو ينفع اعلقها في مسوره']) assert.equal(M.fix(ITEMS, 'customers', M.words(t)), M.words(t));
});

test('decision 9: an upset customer goes to the team before any price or shipping word is read — with a request; a question, a compliment and «مفيش مشكلة» don\'t', () => {
  for (const t of ['الجودة وحشة جدا مقابل السعر', 'بصراحة مش عاجبني المنتج', 'المنتج مختلف عن الصورة', 'اللون مش اللي طلبته', 'رجعت المنتج والفلوس مارجعتش', 'الشحن محسوب مرتين', 'انتوا نصابين', 'very disappointed with the quality', 'الاوردر طلع وحش', 'هقدم شكوي في حمايه المستهلك']) {
    const d = run(t); assert.deepEqual([d.what, d.code, d.after, d.state.handed], ['handoff', 'upset', 'ticket', true], t); assert.match(d.say[0].tpl, /آسفين|sorry/); assert.ok(d.handoff); }
  assert.equal(name('المنتج وصل مكسور ومش زي الصورة'), 'منتج تالف', 'a request with its own details keeps its flow');
  for (const t of ['لو مش عاجبني ارجعه؟', 'وحشتونا', 'مش وحش', 'حلوه جدا', 'مفيش مشكلة', 'رد عليا']) assert.notEqual(run(t).code, 'upset', t);
  assert.notEqual(E.decide({ aud: 'makers', text: 'الاوردر طلع وحش', items: [], settings: {}, now: { ms: 1e12, day: '2026-12-23', min: 720 } }).code, 'upset');
});

test('decision 10: «تمام» · «حاضر» · «مفيش مشكلة» — no reply; a «تمام» that answers what the system asked still does', () => {
  for (const t of ['تمام', 'طيب تمام', 'حاضر', 'ان شاء الله', 'اوك', 'ok', 'مفيش مشكله', 'لا ولا يهمك']) assert.deepEqual([run(t).what, run(t).code, run(t).say.length], ['hold', 'no_words', 0], t);
  for (const t of ['تمام؟', 'تمام بكام', 'ده من فضلك']) assert.notEqual(run(t).code, 'no_words', t);
  const c = run('تمام', { state: { seen: true, req: 'confirm', pending: 'a2230000-0000-4000-8000-000000000018', reqText: 'غيرت رأيي' } }); assert.equal(c.what, 'req'); assert.ok(c.request);
});

test('decision 11: a choice that is a request opens it; decision 7: the governorate asked for is the next message', () => {
  const r = run('2', { state: { seen: true, choices: [{ label: 'مدة التوصيل', to: 'reply:a2230000-0000-4000-8000-000000000080' }, { label: 'اطلب دلوقتي', to: 'req:add:order' }] } });
  assert.deepEqual([r.what, r.code, r.item.name], ['req', 'asked', 'أوردر جديد']);
  const ship = INFO[0].id; const st = { seen: true, need: 'gov', pending: ship };
  const g = run('طنطا', { state: st }); assert.equal(g.item.id, ship); assert.equal(g.again, true); assert.equal(g.state.need, '');
  assert.equal(run('عايز ارجع المنتج', { state: st }).item.name, 'طلب مرتجع');
});

test('decision 7: every governorate and the cities people write; no word inside another; the offers line', () => {
  for (const [t, c] of Object.entries({ 'لاسكندريه': 'EG-02', 'انا في الإسكندرية': 'EG-02', 'للمنصورة': 'EG-05', 'التجمع الخامس': 'EG-01', '6 أكتوبر': 'EG-25', 'الشيخ زايد': 'EG-25', 'طنطا': 'EG-07', 'شبرا الخيمة': 'EG-06', 'شبرا': 'EG-01', 'مرسى علم': 'EG-23', 'مرسى مطروح': 'EG-28', 'شرم': 'EG-26', 'قنا': 'EG-20', 'المنيا': 'EG-19', 'المنوفيه': 'EG-09', 'كفر الشيخ': 'EG-08', 'Alexandria': 'EG-02', 'cairo': 'EG-01', 'بورسعيد': 'EG-13' })) assert.equal(govIn(t)?.code, c, t);
  for (const t of ['بكام الشحن', 'قناه السويس الجديده لا', 'الشيخ محمد', 'اقنعني', 'محل']) if (!/السويس/.test(t)) assert.equal(govIn(t), null, t);
  assert.equal(govIn('tanta', true).name, 'Gharbia');
  assert.equal(offersLine({ name: 'كرسي', regular_price: 3000, sale_price: 1800 }, 50), '«كرسي» عليه خصم دلوقتي: 1,800 ج.م بدل 3,000 ج.م');
  assert.equal(offersLine({ name: 'كرسي', regular_price: 3000, sale_price: null }, 2493), 'دلوقتي فيه 2,493 منتج عليهم خصم على الموقع'); assert.equal(offersLine(null, 0), '');
});

test('stage 2.1: a country outside Egypt has no governorate to ask him for — a street of its name, the sunset and a table\'s «قطر» are no country', () => {
  for (const t of ['بتشحنوا للسعودية؟', 'الشحن للكويت بكام', 'بتوصلوا دبي', 'شحن دولي متاح؟', 'فيه توصيل بره مصر', 'عايزه ابعتها لقطر', 'بتشحنوا للمغرب', 'shipping to UAE', 'do you ship internationally?']) { assert.equal(abroad(t), true, t); assert.equal(govIn(t, false), null, t); }
  for (const t of ['الشحن بكام', 'الشحن لشارع السودان', 'شارع لبنان جنب البنك', 'ينفع التوصيل بعد المغرب', 'الترابيزه قطر 80', 'قطرها كام', 'shipping to Alexandria', 'الشحن لاسكندريه']) assert.equal(abroad(t), false, t);
});
