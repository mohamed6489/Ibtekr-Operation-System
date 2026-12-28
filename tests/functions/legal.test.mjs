// «الشؤون القانونية» (27 Dec): the fixed library, the router, the four states, the block the model is given, and the guard that refuses a
// figure the library never gave. Pure — no database, no network, no model. The rules the assistant may not break are the LINES below, so
// this file is where they are held: a change to the chat that drops «أنا مش بديل عن محاسب أو محامي» fails here first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, LINES, MAX_READ, READ_AT, SOURCES, familiesOf, figureRefusal, figureUnbacked, libraryBlock, libraryStatus, needsDraft, needsHandoff, reviewBy, route, stateOf } from '../../supabase/functions/_shared/legal.js';

test('the register: unique ids, known families, and no text behind a source that was never opened', () => {
  const ids = SOURCES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(SOURCES.length, 26); // 27 Dec: the four areas of his business, and nothing that is only Egyptian law in general
  for (const s of SOURCES) {
    assert.ok(FAMILIES.includes(s.family), s.id);
    assert.ok(s.name && s.name.length <= 90, s.id);
    if (s.status === 'verified') { assert.ok(s.url.startsWith('http'), s.id); assert.ok(s.says.trim().length > 40, s.id); }
    if (s.status === 'unverified') { assert.equal(s.says, '', s.id); assert.ok(s.url.startsWith('http'), s.id); }
    if (s.status === 'gap') { assert.equal(s.url, '', s.id); assert.ok(s.says.trim().length > 40, s.id); }
    if (s.status === 'verified') assert.ok(Number(s.refreshDays) > 0, s.id);
  }
  // the four areas, and the gazette they are published in — no family without a source
  for (const f of FAMILIES) assert.ok(SOURCES.some((s) => s.family === f), f);
});

test('the four states: fresh inside the window, stale after it, unverified for a PDF, gap for a hole', () => {
  const vat = SOURCES.find((s) => s.id === 'tx-eta-vat-threshold');
  assert.equal(stateOf(vat, READ_AT), 'fresh');
  assert.equal(reviewBy(vat), '2027-03-27'); // read 27 Dec + 90 days
  assert.equal(stateOf(vat, '2027-03-28'), 'stale');
  assert.equal(stateOf(vat, '2027-03-27'), 'fresh'); // the last day of the window is still inside it
  assert.equal(stateOf(SOURCES.find((s) => s.id === 'co-gafi-fees-guide'), READ_AT), 'unverified');
  assert.equal(stateOf(SOURCES.find((s) => s.id === 'cp-ecommerce-gap'), READ_AT), 'gap');
  assert.equal(stateOf(null, READ_AT), 'gap');
  assert.equal(stateOf({ status: 'verified', says: '  ', refreshDays: 30 }, READ_AT), 'unverified'); // a verified row with no text is a link
});

test('the router lands on the source that answers the question — and on nothing for a question outside his business', () => {
  assert.equal(route('حد التسجيل في القيمة المضافة كام؟').ids[0], 'tx-eta-vat-threshold');
  assert.equal(route('أنا ملزم بالفاتورة الإلكترونية؟').ids[0], 'tx-eta-einv-faq');
  assert.equal(route('في قانون تجارة إلكترونية في مصر؟').ids[0], 'cp-ecommerce-gap');
  assert.equal(route('الحد الأدنى للأجر كام؟').ids[0], 'lb-wage-gap');
  assert.equal(route('الورق اللي بيطلع من السجل التجاري إيه؟').ids[0], 'co-itda-registry');
  assert.equal(route('الموظف بيشتغل من البيت، محتاج عقد مكتوب؟').ids[0], 'lb-mol-laws');
  assert.equal(route('لو عايز أشوف قانون في الجريدة الرسمية، أروح فين؟').ids[0], 'gz-amiriya');
  const none = route('إيه أحوال الطقس النهاردة؟');
  assert.deepEqual(none.ids, []); assert.deepEqual(none.families, []);
  assert.ok(route('أقدر أجمع بيانات عملائي وأستخدمها في التسويق؟').ids.includes('cp-pdpl-center'));
  assert.deepEqual(familiesOf('ضريبة على المتجر الإلكتروني'), ['tax', 'consumer']); // two at most
  for (const q of ['حد التسجيل', 'في قانون تجارة إلكترونية؟', 'الورق المطلوب للتأسيس']) assert.ok(route(q).ids.length <= MAX_READ, q);
});

test('the block: the rules, the source with its address and the day it was read, and a link alone for one never opened', () => {
  const b = libraryBlock('حد التسجيل في القيمة المضافة كام؟', READ_AT);
  assert.match(b, /^<legal_library>/); assert.match(b, /<\/legal_library>$/);
  assert.match(b, /never a substitute|not a substitute/);
  assert.match(b, /https:\/\/eta\.gov\.eg\/ar\/node\/1379/);
  assert.match(b, /read 2026-12-27/);
  assert.match(b, /500000/);
  assert.match(b, /law 67\/2016/);
  // a PDF never opened is a link only: its address is in the block, its text is not
  const u = libraryBlock('الورق المطلوب للتأسيس', READ_AT);
  assert.match(u, /never opened|not been checked|links only/);
  assert.doesNotMatch(u, /GAFI's own list of the documents/);
  // nothing at all when the question is outside the library
  const empty = libraryBlock('إيه أحوال الطقس النهاردة؟', READ_AT);
  assert.match(empty, /No source in the library covers this question/);
  // a stale source says so, in the block, before the model answers
  const stale = libraryBlock('حد التسجيل في القيمة المضافة كام؟', '2027-06-01');
  assert.match(stale, /STALE \(past its review day 2027-03-27\)/);
});

test('the guard: a figure the library gave passes, a figure it never gave is caught — Arabic-Indic digits included', () => {
  const b = libraryBlock('حد التسجيل في القيمة المضافة كام؟', READ_AT);
  assert.deepEqual(figureUnbacked('حد التسجيل 500000 جنيه', b), []);
  assert.deepEqual(figureUnbacked('حد التسجيل ٥٠٠٬٠٠٠ جنيه', b), []);
  assert.deepEqual(figureUnbacked('حد التسجيل 250000 جنيه', b), ['250000 جنيه']); // the sum is the claim (0322 review)
  // the shapes the old pattern let through: a deadline, a fee, and the two ways of writing a percentage
  assert.deepEqual(figureUnbacked('لازم تسجل خلال 30 يوم', b), ['30 يوم']);
  assert.deepEqual(figureUnbacked('الغرامة 50 جنيه', b), ['50 جنيه']);
  assert.deepEqual(figureUnbacked('النسبة 14٪', b), ['14٪']);
  assert.deepEqual(figureUnbacked('النسبة 14 في المية', b), ['14 في المية']);
  assert.deepEqual(figureUnbacked('خلال 30 يوم', b), ['30 يوم']);
  assert.deepEqual(figureUnbacked('النسبة 14%', b), ['14%']);
  assert.deepEqual(figureUnbacked('الأوردر رقم 184458', b), ['184458']); // a number is a number, even a name
  assert.deepEqual(figureUnbacked('مفيش أرقام هنا', b), []);
  const refusal = figureRefusal(route('حد التسجيل في القيمة المضافة كام؟', READ_AT).entries);
  assert.match(refusal, /مش هقوله/); assert.match(refusal, /مش بديل عن محاسب أو محامي/);
});

test('the hand-over and the drafting: the words that make it stop instead of answering', () => {
  assert.equal(needsHandoff('وصلني إخطار من الضرايب بغرامة'), true);
  assert.equal(needsHandoff('العميل هددني إنه يشتكي'), true);
  assert.equal(needsHandoff('حد التسجيل في القيمة المضافة كام؟'), false);
  assert.equal(needsDraft('اكتبلي إنذار لمورد اتأخر'), true);
  assert.equal(needsDraft('إيه الورق اللي بيطلع من السجل التجاري؟'), false);
});

test('the library\'s health is a count, not a judgement: 26 sources, 15 of them opened on 27 Dec', () => {
  const s = libraryStatus(READ_AT);
  assert.deepEqual({ total: s.total, fresh: s.fresh, stale: s.stale, unverified: s.unverified, gaps: s.gaps }, { total: 26, fresh: 15, stale: 0, unverified: 9, gaps: 2 });
  assert.match(s.line, /^المكتبة: 26 مصدر/);
  const later = libraryStatus('2027-12-31');
  assert.equal(later.fresh, 0); assert.ok(later.stale >= 15); // a year on, every opened source is past its window
});

test('the two lines that are always true are in the file, and the empty case says it will not guess', () => {
  assert.equal(LINES.notSub, 'أنا مش بديل عن محاسب أو محامي.');
  assert.match(LINES.empty, /مش هخمّن/);
  assert.match(LINES.stale, /\[DATE\]/); assert.match(LINES.stale, /\[URL\]/);
});
