import { test } from 'node:test';
import assert from 'node:assert/strict';
import seed from '../../tools/autoreply-proto/seed.mjs';
import { BANK, UNSURE } from './ar-bank.mjs';
import { INFO2, OFF2, OFF3, WORDS2, WORDS3, customersAfter } from './ar-info.mjs';

// «الرد الآلي» for the customers, stage 2.1 — «الكلمات الناقصة» (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 13–20): the shapes
// customers write in, one line a reply. Every sentence here was written for the test — none is a customer's message.
await import(new URL('../../supabase/functions/_shared/ar-engine.js', import.meta.url).href);
const M = globalThis.IBArMatch; const E = globalThis.IBArEngine;
const ITEMS = customersAfter(seed.items, { team: true }).map((r) => Object.assign({}, r.spec, { id: r.id, to: r.aud, kind: r.kind, name: r.name, on: true }));
const HOUR = 3600000; const NOW = 1e12;
const run = (text, o) => E.decide(Object.assign({ aud: 'customers', text, items: ITEMS, settings: Object.assign({}, seed.settings, { unk: { to: { customers: ['cs', 'all'] } } }), now: { ms: NOW, day: '2026-12-23', min: 720 }, open: true, answer: ['customers'], requests: ['customers'], state: { seen: true } }, o || {}));
const name = (t, o) => { const d = run(t, o); return d.code === 'upset' ? '!' : d.item ? d.item.name : d.what + ':' + d.code; };
const BANK_N = Object.values(BANK).flat().length;

test('decisions 13–20: ' + BANK_N + ' shapes of what customers write — each to its own reply', () => {
  assert.ok(BANK_N >= 550, String(BANK_N)); const bad = [];
  for (const [n, L] of Object.entries(BANK)) for (const t of L) for (const seen of [true, false]) { const got = name(t, { state: { seen } }); if (got !== n) bad.push(t + ' → ' + got + ' (not «' + n + '»)' + (seen ? '' : ' as his first message')); }
  assert.deepEqual(bad, []);
});

test('0298: four replies and the words — they fit the column (60 a list, 60 letters a word), nothing twice, every choice opens something, no phone', () => {
  assert.deepEqual(INFO2.map((r) => r.name), ['لينك الموقع', 'وصلني الأوردر', 'الانضمام كمبتكر', 'كميات وجملة']); assert.ok(Object.keys(WORDS2).length >= 40);
  for (const id of [...Object.keys(WORDS2), ...Object.keys(OFF2)]) assert.ok(ITEMS.some((r) => r.id === id), id);
  for (const r of ITEMS) for (const L of [r.keys, r.keysEn || []]) { assert.ok(L.length <= 60, r.name + ' ' + L.length); assert.equal(new Set(L).size, L.length, r.name); assert.ok(L.every((w) => w.length >= 1 && w.length <= 60), r.name); }
  // a word is in one reply only: the same one in two would open whichever scores more
  const at = {}; for (const r of ITEMS) for (const w of [...r.keys, ...(r.keysEn || [])]) (at[M.norm(w)] = at[M.norm(w)] || new Set()).add(r.name);
  assert.deepEqual(Object.entries(at).filter(([, s]) => s.size > 1).map(([w, s]) => w + ': ' + [...s].join(' · ')), []);
  for (const [id, L] of Object.entries(OFF2)) { const r = ITEMS.find((x) => x.id === id); for (const w of L) assert.ok(!r.keys.includes(w) && !r.keysEn.includes(w), r.name + ' ' + w); }
  for (const r of INFO2) { assert.ok(r.spec.text.length <= 1500 && r.spec.textEn); assert.doesNotMatch(r.spec.text + r.spec.textEn, /\d{8,}/);
    for (const c of r.spec.choices) { const [t, a, b] = c.to.split(':'); assert.ok(ITEMS.some((x) => (t === 'reply' ? x.id === a : x.kind === t && x.d === a && x.el === b)), r.name + ' → ' + c.to); } }
  assert.deepEqual(INFO2.find((r) => r.name === 'الانضمام كمبتكر').spec.after, { act: 'ticket', team: 'vendors_followup', tk: 'مشكلة مبتكر' });
});

test('decision 13: the same words in another order, with a word between them, joined or with an ending — never across a «مش»', () => {
  for (const [t, n] of Object.entries({ 'هو اوردري دلوقتي فين': 'حالة الأوردر', 'امتى الاوردر ده هيوصل': 'الشحن', 'الباقي عليا قد ايه كام': 'القيم والباقي', 'مقاساتهم ايه': 'مقاس المنتج', 'بسعرهم كام الاتنين': 'سعر المنتج', 'الدفع يكون ازاي': 'طريقة الدفع', 'عايزه الاوردر ده الغيه': 'إلغاء الأوردر' })) assert.equal(name(t), n, t);
  assert.equal(name('انا مش عارفه هستلم امتى'), 'الشحن', '«مش عارفه هستلم» is no «مش هستلم»');
  assert.equal(name('مش عايزه ازعجكم بس فين الاوردر'), 'حالة الأوردر', '«مش عايزه» alone cancels, not «مش عايزه ازعجكم»');
  // «على طول» is no length, «ألفين» is no «فين»
  assert.notEqual(name('هبعتهالك على طول'), 'مقاس المنتج'); assert.notEqual(name('يوصل الفين جنيه'), 'حالة الأوردر');
  assert.equal(M.words('فين الاوردار'), 'فين الاوردر'); assert.equal(M.words('بياخد اد ايه'), 'بياخد قد ايه'); assert.equal(M.words('ب كام دي'), 'بكام دي'); assert.equal(M.words('fen el order'), 'فين الاوردر');
});

test('decision 32: «قد إيه» · «إمتى» beside a delivery word ask how long, not how much — and «كام يوم» of a statement asks nothing', () => {
  for (const t of ['هكلمك بعد كام يوم', 'هرد عليكم بعد كام يوم', 'هاخد كام يوم افكر وارد عليكم', 'مستنيه ردكم من كام يوم', 'لو طلبت النهارده وغيرت رايي بكره', 'لو عملت اوردر ينفع ادفع كاش؟', 'لو طلبت النهارده فيه خصم؟']) assert.notEqual(name(t), 'مدة التوصيل', t);
  assert.equal(name('لو عملت اوردر ينفع ادفع كاش؟'), 'طرق الدفع'); assert.equal(M.words('bta5od ad eh'), 'بتاخد قد ايه'); assert.equal(M.words('nice ad'), 'nice ad', 'an English «ad» is no «قد»');
  assert.ok(Object.keys(WORDS3).length >= 20); for (const [id, L] of Object.entries(OFF3)) for (const w of L) assert.ok(!ITEMS.find((r) => r.id === id).keys.includes(w), w);
  for (const r of ITEMS) assert.ok(r.keys.length <= 56, r.name + ': room for the team\'s own words');
});

test('decision 33: a keyword is read for what it is said about — inside another word, after «مفيش», beside a colour, a delivery word or thirty chairs it says something else', () => {
  for (const [t, n] of Object.entries({
    // where the word starts: «غالي» is not in «شغالين», «اكد الاوردر» not in «ياكد الاوردر» — a joined «و · ب · ال» is no matter
    'انتوا شغالين النهارده': 'مواعيد الشغل', 'محدش كلمني يأكد الاوردر': 'محدش رد عليا', 'والمقاس كام': 'مقاس المنتج',
    // a colour beside «متوفر», a delivery word beside «بكام», another thing beside «متاح»
    'متوفر منها اسود؟': 'ألوان المنتج', 'المنتج متوفر؟': 'المنتج متاح؟', 'بتوصل بكام لحد طنطا': 'سعر الشحن', 'الكرسي بكام وبتوصلوا طنطا': 'سعر المنتج', 'موجود عندكم فرع في اسكندريه': 'المعرض والفرع',
    // thirty are a quantity, three an order
    'عايز 30 كرسي': 'كميات وجملة', 'عايز 3 كراسي': 'أوردر جديد',
    // «لو … ارجعها» asks what happens then, «عايزه ارجعها» asks for it
    'لو معجبتنيش ممكن ارجعها': 'الاسترجاع والاستبدال', 'if it is too big can i send it back': 'الاسترجاع والاستبدال', 'عايزه ارجعها': 'طلب مرتجع',
    'اتأخرتوا الغو كل حاجه': 'إلغاء الأوردر', 'انا مطلبتش حاجه عايزه الغي': 'إلغاء الأوردر', 'السرير ده عرضو كام': 'مقاس المنتج', 'حيوصل امتي': 'الشحن',
  })) assert.equal(name(t), n, t);
  // … and what no reply speaks of gets none: Claude's to read, else the team's
  for (const t of ['ضمان الكرسي كام سنه', 'فاتوره ضريبيه لو سمحتوا', 'نوعها ايه اللمبه دي', 'مفيش حاجه وصلت لحد دلوقتي يا جماعه', 'how long is the shelf', 'لون القماش بيبهت؟']) assert.equal(name(t), 'handoff:not_understood', t);
  // the makers and the team read a word wherever it is, as before
  assert.equal(M.match([{ id: 'x', to: 'makers', on: true, kind: 'reply', keys: ['غالي'] }], 'makers', 'انتوا شغالين').k, 'غالي');
});

test('decision 14: a greeting or a thank-you never hides what he says after it', () => {
  for (const [t, n] of Object.entries({ 'السلام عليكم بكام الكرسي ده': 'سعر المنتج', 'صباح الخير لو سمحت فين اوردري': 'حالة الأوردر', 'شكرا جدا بس المقاس كام': 'مقاس المنتج', 'مساء الخير ممكن تفاصيل': 'بيانات منتج من الموقع', 'تسلم ايديكم الاوردر وصل': 'وصلني الأوردر', 'ألف شكر على كل حاجة': 'شكر' })) assert.equal(name(t), n, t);
  // … and when the system doesn't know it: hello + «your message arrived», the team is told — not «what would you like to ask?»
  const d = run('صباح الخير انا كنت اتفقت مع مدام سعاد على موضوع الكراسي'); assert.deepEqual([d.what, d.code, d.state.handed, !!d.handoff], ['handoff', 'not_understood', false, true]); assert.match(d.say[0].tpl, /^أهلًا بحضرتك 👋 وصلتنا رسالتك/);
  assert.match(run('good morning regarding the thing you told my sister').say[0].tpl, /^Welcome 👋/);
  assert.equal(name('صباح الخير يا استاذ احمد'), 'رد ترحيبي', 'a name is no question');
});

test('decision 15: a customer who wants a person gets one — inside a request\'s details too; the page\'s word and a longer keyword keep their own', () => {
  const st = { seen: true, req: 'details', pending: 'a2230000-0000-4000-8000-000000000018' };
  assert.deepEqual([run('عايزه اكلم خدمة العملاء', { state: st }).what, run('عايزه اكلم خدمة العملاء', { state: st }).code], ['handoff', 'asked']);
  for (const t of ['ممكن رقم الاوردر', 'ممكن رقم التتبع', 'كلموني على رقم تاني', 'محدش بيكلمني', 'رقم التليفون 01000000000']) assert.notEqual(run(t).what + ':' + run(t).code, 'handoff:asked', t);
});

test('decision 16: what he writes in the middle of a talk with the team — one polite line, no «مش فاهمك», nothing learnt; a question is kept; the door stays open', () => {
  const talk = { lastHuman: NOW - 5 * HOUR }; const a = run('اللي في الصورة التانية يا فندم', talk);
  assert.deepEqual([a.what, a.code, a.learn, a.state.handed, !!a.handoff], ['handoff', 'info', null, false, true]); assert.match(a.say[0].tpl, /^وصلتنا رسالتك/); assert.equal(a.state.fileAt, NOW);
  const again = run('وكمان اللي جنبها', { lastHuman: NOW - 5 * HOUR, state: { seen: true, fileAt: NOW - 10 * 60000 } }); assert.deepEqual([again.what, again.code, again.say.length], ['hold', 'info', 0], 'said once in the silence\'s hours');
  assert.equal(name('بكام دي', { lastHuman: NOW - 5 * HOUR, state: { seen: true, fileAt: NOW - 10 * 60000 } }), 'سعر المنتج', 'the next words he asks are answered');
  const q = run('طب والموضوع التاني ده هيتحل ازاي', talk); assert.deepEqual([q.code, q.learn.how], ['not_understood', 'human']);
  const old = run('زي ما اتفقنا مع الباشمهندس على الكنبة', { lastHuman: NOW - 96 * HOUR }); assert.deepEqual([old.code, old.learn.how], ['not_understood', 'human'], 'four days later it is a new talk');
  assert.match(run('regarding what we said about the big one').say[0].tpl, /^We got your message/);
  // «قصدك: …؟» only when his few words nearly say it
  const m = run('اوردر الكنبه؟'); assert.deepEqual([m.what, m.code], ['menu', 'meaning']); assert.ok(m.say[0].choices.length <= 4 && m.say[0].choices.some((c) => c.label === 'حالة الأوردر'));
  for (const t of ['و ده غير الموضوع التاني', 'الساعه الكبيره ب 2600', 'هو الكنبه جنب الشباك هتبقي حلوه كده ليه']) assert.notEqual(run(t).code, 'meaning', t);
  // «تمام» at night opens nothing
  const night = { settings: Object.assign({}, seed.settings, { outside: 'note', outsideText: 'بنرد الصبح' }), now: { ms: NOW, day: '2026-12-23', min: 1400 } };
  assert.deepEqual([run('تمام', night).what, run('تمام', night).say.length], ['hold', 0]); assert.equal(run('بكام ده', night).what, 'outside');
});

test('decision 16: an address or a phone answers somebody — «المعرض» in an address is no question about the showroom; a new address is still its request', () => {
  assert.equal(name('العنوان مدينة نصر شارع النور عمارة 5 جنب معرض العربيات'), 'handoff:info'); assert.equal(name('عندكم معرض في مدينه نصر'), 'المعرض والفرع');
  assert.equal(name('عايزه اغير العنوان لشارع النور عماره 5 الدور التالت'), 'تعديل العنوان'); assert.equal(name('الشحن لمدينه نصر بكام'), 'سعر الشحن');
});

test('decision 19: «عندي سؤال» · «عندي طلب» ask what about, with choices that open something — and the conversation isn\'t locked', () => {
  for (const [t, k] of [['عندي سؤال', 'ask'], ['محتاج استفسار', 'ask'], ['i have a question', 'ask'], ['عندي طلب', 'req']]) {
    const d = run(t); assert.deepEqual([d.what, d.item.gen, d.item.kind, d.state.handed, d.handoff], ['reply', true, k, false, null], t); assert.ok(d.say[0].choices.length >= 4, t);
    for (let i = 1; i <= d.say[0].choices.length; i += 1) { const p = run(String(i), { state: d.state }); assert.ok(p.item ? !p.item.gen : p.code === 'asked', t + ' ' + i + ' ' + p.what + ':' + p.code); } }
  assert.match(run('عندي سؤال').say[0].tpl, /اكتب سؤالك/);
  assert.equal(name('عندي سؤال: الشحن بكام للجيزه'), 'سعر الشحن');
  assert.equal(name('عندي استفسار بخصوص الكنبه الكبيره بتاعت الصالون'), 'handoff:not_understood', 'the question is already in it');
});

test('decision 17: a word too general waits for the rest — «كام» alone is a price, beside something else it is that thing\'s; «وزنه كام» is no price', () => {
  assert.equal(name('وزنه كام'), 'وزن المنتج'); const off = { items: ITEMS.filter((r) => r.name !== 'وزن المنتج') }; // (the site has that inquiry off)
  for (const t of ['وزنه كام', 'بيستحمل كام كيلو', 'فيه كام درج', 'وزن الترابيزة الرخام الدائرية الكبيرة كام']) assert.equal(name(t, off), 'handoff:not_understood', t);
  assert.equal(run('العنوان بالتفصيل').code, 'meaning'); // the shop's own word: «قصدك: المعرض · تعديل العنوان» — it was read as a made-to-measure request
  // his «yes» is a word or two; «انا مش موجوده» is about her, not the product
  assert.notEqual(name('بعد الساعه 11 مش هعرف ارد على التأكيد'), 'تأكيد الأوردر'); assert.notEqual(name('بكره مش هكون موجوده في البيت'), 'المنتج متاح؟');
  // «لو» before what went wrong asks what happens then; «لو سمحت» doesn't
  assert.equal(name('لو سمحت المقاس مش مظبوط'), 'طلب تبديل'); assert.equal(name('لو المقاس مش مظبوط ينفع ابدله'), 'الاسترجاع والاستبدال');
});

test('decision 13: how many he wants — never a day, a size, a price or a street', () => {
  assert.equal(name('محتاج 6 من دول'), 'أوردر جديد');
  for (const t of ['عايزها خلال 5 ايام', 'عايزها يوم 25', 'عايز ادفع 500 جنيه']) assert.notEqual(name(t), 'أوردر جديد', t);
});

test('a keyword the page wrote with a sign in it is read as it is written, never as a pattern', () => {
  const items = ITEMS.concat(['مقاس (كبير)', 'خصم 10%+', 'c++', '[عرض]', 'سعر?'].map((k, i) => ({ id: 'x' + i, to: 'customers', kind: 'reply', name: 'علامة ' + i, on: true, keys: [k], keysEn: [], text: 'x' })));
  for (const t of ['بكام الكرسي', 'عايز مقاس (كبير)', 'مش عايزه', 'لو المقاس صغير', '(((', '\\', 'سعر? *']) assert.doesNotThrow(() => M.smart(items, 'customers', M.words(t), seed.settings.dict), t);
  assert.equal(M.smart(items, 'customers', M.words('فيه مقاس (كبير)'), []).r.name, 'علامة 0');
});

test('decision 14: his first words — a name or a stray word is welcomed, a question in two words is not', () => {
  const first = (t) => name(t, { state: {} });
  for (const t of ['سعاد احمد', 'يا جماعه']) assert.equal(first(t), 'رد ترحيبي', t);
  assert.equal(first('اوردر الكنبه'), 'menu:meaning'); for (const t of ['ينفع تتغلف هديه', 'بيستحمل الشمس؟', 'بيتغسل ازاي']) assert.equal(first(t), 'handoff:not_understood', t);
});

test('«قصدك» (decision 16): one shared word is enough only when it is all he says, or one of the shop\'s own', () => {
  const near = (t) => M.close(ITEMS, 'customers', M.rest(M.words(t)), seed.settings.dict).map((r) => r.name);
  assert.ok(near('اوردر الكنبه').includes('حالة الأوردر')); for (const t of ['مين اللي عامله', 'ده شغل يدوي', 'كارت معايده مكتوب', 'بكره مش هكون موجوده']) assert.deepEqual(near(t), [], t);
});

test('decision 31: one word of a reply among many it doesn\'t know is no answer — Claude\'s to read first, else the team\'s', () => {
  const id = (n) => ITEMS.find((r) => r.name === n).id; const read = (t) => M.read(ITEMS, 'customers', M.words(t), seed.settings.dict, []);
  for (const [n, L] of Object.entries(UNSURE)) for (const t of L) for (const seen of [true, false]) {
    assert.deepEqual([read(t).r.name, M.doubt(read(t), M.words(t), t)], [n, true], t); // the word is found …
    const d = run(t, { state: { seen } }); assert.deepEqual([d.what, d.code, d.item, d.unread, d.doubt, d.learn.how, d.state.handed], ['handoff', 'not_understood', null, t, id(n), 'human', false], t); // … and that reply isn't sent
  }
  // the whole bank is sure of what it answers — but the complaints, which ask for their details whatever else is said (Claude reads them first too)
  const odd = Object.values(BANK).flat().filter((t) => { const h = read(t); return h && M.doubt(h, M.words(t), t); }); assert.ok(odd.length <= 4, odd.join(' · '));
  for (const t of odd) { const d = run(t); assert.ok(d.code === 'upset' || (d.what === 'req' && d.code === 'asked' && d.unread === t && d.doubt === d.item.id), t); }
  assert.deepEqual([run('ابني كسر الترابيزه وعايزه اصلحها').item.name, name('اختي كنسلت الميعاد عشان تعبانه النهارده')], ['منتج تالف', 'handoff:not_understood'], 'an order is never cancelled by a word');
  // «ماوصلتش» · «مجاش» say it all; a word learned for it, or one of several messages that says it by itself, is sure
  assert.equal(name('المندوب قالي هيعدي بعد الضهر ومجاش'), 'الشحن'); assert.equal(name('ينفع تبعتولي عينه من القماش الاول', { learned: [{ phrase: 'تبعتولي عينه من القماش', item: id('صور حقيقية') }] }), 'صور حقيقية');
  const two = ['الركن عندي ضيق ومحتاجه حاجه رفيعه جنب الباب', 'مقاس الكونسول']; assert.deepEqual([name(two.join('\n'), { parts: two }), name(two.join(' '))], ['مقاس المنتج', 'handoff:not_understood']);
  // what the system asked him for is its answer, whatever word is in it: a product's name, the details of a request
  const p = run('ترابيزة قهوة خشب زان مدورة', { state: { seen: true, need: 'product', pending: id('سعر المنتج') } }); assert.deepEqual([p.what, p.item.name, p.ask.retry, p.unread], ['ask', 'سعر المنتج', true, undefined]);
  for (const t of ['المندوب رمى الكرتونة والحرف اتبهدل من الجنب', 'هو المندوب رمى الكرتونة كده ليه']) { const r = run(t, { state: { seen: true, req: 'details', pending: id('مشكلة في الأوردر') } }); assert.deepEqual([r.what, r.code, r.item.name], ['req', 'confirm', 'مشكلة في الأوردر'], t); }
  // in the middle of a talk with the team it is the rest of that talk: nobody is asked, nothing is paid for
  const talk = run('انا كلمت المندوب وقفل في وشي', { lastHuman: NOW - 5 * HOUR }); assert.deepEqual([talk.code, talk.unread, talk.learn], ['info', undefined, null]);
  assert.match(run('the delivery guy never called me back yesterday').say[0].tpl, /^We got your message/);
  // the makers and the team read as before
  assert.equal(M.doubt({ r: { id: 'x', to: 'makers', kind: 'ask', keys: ['رصيد'] }, k: 'رصيد', nk: 'رصيد', via: '' }, 'الرصيد بتاع صاحبي اتحول غلط امبارح بالليل', ''), false);
});
