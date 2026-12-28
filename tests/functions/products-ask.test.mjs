// «منتجات بالكلام» (Safwat 26 Dec, voice 4:11 PM · his four decisions, 27 Dec): the member's words read with no model call — the move, the
// «شيل» that is a draft and never a delete, the category's sub-categories asked and listed, the count over five asking for an explicit
// confirmation, and the two ways offered (in the system, or the assistant in the member's place).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// the page's own file, loaded the way the browser loads it (a plain script on window) — no build, no export to import
const SRC = readFileSync(new URL('../../app/js/pages/products-ask.js', import.meta.url), 'utf8');
const BOX = { window: {}, self: {}, module: { exports: {} }, console };
vm.runInNewContext(SRC, BOX);
const ASK = BOX.module.exports;

const CTX = { cats: ['السجاد', 'سجاد يدوي', 'سجاد مكن', 'المفروشات', 'ديكور', 'مكرمية'], makers: ['Art Craft', 'Dolce', 'Antikiano'], brands: ['Shabaka', 'Rufaida'] };
const DATA = {
  vendors: [{ id: 'v1', name: 'Art Craft' }, { id: 'v2', name: 'Dolce' }, { id: 'v3', name: 'Antikiano' }],
  categories: [
    { id: 10, name: 'Rugs', nameAr: 'السجاد', parentId: null },
    { id: 11, name: 'Hand Rugs', nameAr: 'سجاد يدوي', parentId: 10 },
    { id: 12, name: 'Machine Rugs', nameAr: 'سجاد مكن', parentId: 10 },
    { id: 20, name: 'Furniture', nameAr: 'المفروشات', parentId: null },
    { id: 30, name: 'Decor', nameAr: 'ديكور', parentId: null },
    { id: 40, name: 'Macrame', nameAr: 'مكرمية', parentId: null },
  ],
  products: [
    { id: 1, name: 'Rug A', nameAr: 'سجادة أ', sku: 'IBTK-1', vendorId: 'v1', categoryIds: [10], status: 'publish' },
    { id: 2, name: 'Rug B', nameAr: 'سجادة ب', sku: 'IBTK-2', vendorId: 'v1', categoryIds: [10, 11], status: 'publish' },
    { id: 3, name: 'Rug C', nameAr: 'سجادة ج', sku: 'IBTK-3', vendorId: 'v2', categoryIds: [10, 12], status: 'draft' },
    { id: 4, name: 'Rug D', nameAr: 'سجادة د', sku: 'IBTK-4', vendorId: 'v2', categoryIds: [10], status: 'publish' },
    { id: 5, name: 'Rug E', nameAr: 'سجادة هـ', sku: 'IBTK-5', vendorId: 'v3', categoryIds: [10], status: 'publish' },
    { id: 6, name: 'Rug F', nameAr: 'سجادة و', sku: 'IBTK-6', vendorId: 'v3', categoryIds: [10], status: 'publish' },
    { id: 7, name: 'Chair', nameAr: 'كرسي', sku: 'IBTK-7', vendorId: 'v1', categoryIds: [20], status: 'publish' },
    { id: 8, name: 'Old', nameAr: 'قديم', sku: 'IBTK-8', vendorId: 'v1', categoryIds: [10], status: 'trash' },
    { id: 9, name: 'Rug G', nameAr: 'سجادة ز', sku: 'IBTK-9', vendorId: 'v1', categoryIds: [12], status: 'publish' },
    { id: 10, name: 'Macrame Lamp', nameAr: 'اباجورة مكرمية', sku: 'IBTK-10', vendorId: 'v3', categoryIds: [40], status: 'publish' },
  ],
};
const one = (text, ctx) => { const p = ASK.parse(text, ctx || CTX); return { p, s: p.steps[0] || null, r: p.steps.length ? ASK.resolve(p.steps, DATA)[0] : null }; };

// ---- 1. the move, in any phrasing
test('the move: Egyptian, MSA and English read the same', () => {
  const a = one('انقل منتجات قسم السجاد لقسم المفروشات');
  assert.equal(a.s.op, 'category_add');
  assert.equal(a.s.fromCategory, 'السجاد');
  assert.equal(a.s.category, 'المفروشات');
  assert.equal(a.r.count, 6); // the category itself, the trash row out
  assert.deepEqual(Array.from(a.p.needs), []); // nothing to ask: the sub-categories are a question of the data, not of the words
  const b = one('حوّل كل منتجات مكرمية لتحت ديكور');
  assert.equal(b.s.op, 'category_add');
  assert.equal(b.r.category.name, 'Decor');
  assert.equal(b.r.count, 1);
  const c = one('move everything in Rugs to Furniture');
  assert.equal(c.s.op, 'category_add');
  assert.equal(c.r.count, 6);
});
test('the move: «بدل» replaces the categories, «ضيف» keeps them', () => {
  assert.equal(one('انقل منتجات قسم السجاد على المفروشات بدل').s.op, 'category_set');
  assert.equal(one('ضيف منتجات قسم السجاد للمفروشات').s.op, 'category_add');
  assert.equal(one('شيل قسم السجاد من منتجات قسم المفروشات').s.op, 'category_remove');
});
test('the move: a maker to a maker, and a maker into a category', () => {
  const a = one('منتجات Art Craft تبقى على Dolce');
  assert.equal(a.s.op, 'move_maker');
  assert.equal(a.r.count, 4); // Art Craft's four (the trash row out)
  assert.equal(a.r.toMaker.name, 'Dolce');
  const b = one('انقل منتجات Art Craft لقسم المفروشات');
  assert.equal(b.s.op, 'category_add');
  assert.equal(b.r.count, 4);
});
test('the move: an English maker name read in an English sentence and in an Arabic one', () => {
  const a = one('move Art Craft products to Dolce');
  assert.equal(a.s.op, 'move_maker');
  const b = one('انقل منتجات Art Craft لقسم المفروشات');
  assert.equal(b.s.op, 'category_add');
  assert.equal(b.r.maker.name, 'Art Craft');
  // a maker's name written in Arabic letters matches its Latin name by how it sounds (Safwat 27 Dec)
  const c = one('انقل منتجات ارت كرافت لقسم المفروشات');
  assert.equal(c.s.op, 'category_add');
  assert.equal(c.r.problem, '');
  assert.equal(c.r.maker.name, 'Art Craft');
});

// ---- 2. decision 1: «شيل» is a draft, never a delete
test('decision 1: «شيل من الموقع» is a draft, and it never becomes a trash step', () => {
  const a = one('شيل منتجات قسم السجاد من الموقع');
  assert.equal(a.s.op, 'status');
  assert.equal(a.s.status, 'draft');
  assert.equal(a.r.count, 6);
  assert.equal(a.r.subNeeded, true);
  assert.equal(a.p.steps.some((s) => s.op === 'trash'), false);
});
test('decision 1: «طلعهم من الموقع خالص» is a draft, not a delete', () => {
  const a = one('طلعهم من الموقع خالص');
  assert.equal(a.p.notice, '');
  assert.equal(a.s.op, 'status');
  assert.equal(a.s.status, 'draft');
});
test('decision 1: «شيل منتجات قسم السجاد» alone is a draft too', () => {
  const a = one('شيل منتجات قسم السجاد');
  assert.equal(a.s.op, 'status');
  assert.equal(a.s.status, 'draft');
});
test('decision 1: an explicit delete is refused and the draft offered', () => {
  const a = one('امسح كل منتجات قسم السجاد');
  assert.equal(a.p.notice, 'no_delete');
  assert.equal(a.s.op, 'status');
  assert.equal(a.s.status, 'draft');
  assert.equal(a.r.count, 6);
  assert.match(ASK.noDelete(), /مابمسحش/);
  assert.match(ASK.noDelete(), /الفريق/);
  for (const t of ['احذف منتجات قسم السجاد', 'delete all products from Art Craft', 'امسح كل منتجات براند Shabaka']) {
    assert.equal(ASK.parse(t, CTX).notice, 'no_delete', t);
    assert.equal(ASK.parse(t, CTX).steps.every((s) => s.op !== 'trash'), true, t);
  }
});
test('decision 1: no step the module can produce has op trash', () => {
  const all = ['انقل', 'شيل', 'امسح', 'احذف', 'delete', 'حط', 'ضيف', 'رجّع'];
  const cats = ['منتجات قسم السجاد لقسم المفروشات', 'منتجات Art Craft على Dolce', 'منتجات قسم السجاد من الموقع'];
  all.forEach((v) => cats.forEach((x) => { ASK.parse(v + ' ' + x, CTX).steps.forEach((s) => assert.notEqual(s.op, 'trash')); }));
});

// ---- 3. decision 2: the category asks about its sub-categories, and lists them
test('decision 2: a category with children asks, and the children are listed with their counts', () => {
  const a = one('انقل منتجات قسم السجاد لقسم المفروشات');
  assert.deepEqual(Array.from(a.p.needs), []); // asked by the data (subNeeded), not by the words
  assert.equal(a.r.subNeeded, true);
  assert.deepEqual(Array.from(a.r.subcats, (x) => x.name), ['Hand Rugs', 'Machine Rugs']);
  assert.deepEqual(Array.from(a.r.subcats, (x) => x.count), [1, 2]); // «سجاد مكن» holds one of the six and one that is not in the parent
});
test('decision 2: the category alone, with all of it, or the ones picked', () => {
  const step = ASK.parse('انقل منتجات قسم السجاد لقسم المفروشات', CTX).steps;
  assert.equal(ASK.resolve(step, DATA)[0].count, 6); // alone: the six rows on the category
  assert.equal(ASK.resolve(step, DATA, { sub: 'with' })[0].count, 7); // the children add the one that sits only in a child
  assert.equal(ASK.resolve(step, DATA, { sub: [11] })[0].count, 6); // the parent is kept with a child picked
  assert.equal(ASK.resolve(step, DATA, { sub: [12] })[0].count, 7);
  assert.equal(ASK.resolve(step, DATA, { sub: 'only' })[0].count, 6);
});
test('decision 2: a category with no children is not asked about', () => {
  const a = one('انقل منتجات قسم المفروشات لقسم ديكور');
  assert.deepEqual(Array.from(a.p.needs), []);
  assert.equal(a.r.subNeeded, false);
});

// ---- 4. decision 3: more than five products asks for an explicit confirmation
test('decision 3: the threshold is five', () => {
  assert.equal(ASK.THRESHOLD, 5);
  assert.equal(ASK.gate({ count: 5 }).confirm, false);
  assert.equal(ASK.gate({ count: 6 }).confirm, true);
  assert.equal(ASK.gate({ count: 0 }).confirm, false);
});
test('decision 3: the six of a category ask, the two of a maker do not', () => {
  const a = one('انقل منتجات قسم السجاد لقسم المفروشات');
  assert.equal(ASK.gate(a.r).confirm, true);
  assert.match(ASK.say(a.r), /أكتر من 5/);
  const b = one('منتجات Art Craft تبقى على Dolce');
  assert.equal(ASK.gate(b.r).confirm, false);
  assert.doesNotMatch(ASK.say(b.r), /تأكيدك/);
});
test('decision 3: the count said is the rows the member has, not the words he typed', () => {
  const a = one('انقل 20 منتج من قسم السجاد للمفروشات');
  assert.equal(a.r.count, 6); // the six the category holds, not the twenty said
  assert.equal(ASK.gate(a.r).count, 6);
  assert.equal(ASK.gate(a.r).confirm, true);
});

// ---- 5. decision 4: the two ways
test('decision 4: the two ways are the system and the assistant, and nothing else', () => {
  assert.deepEqual(Array.from(ASK.paths()), ['system', 'self']);
});

// ---- 6. the words that ask, not guess
test('nothing understood is a question, never a step', () => {
  assert.deepEqual(Array.from(ASK.parse('انقل منتجات من هنا لهنا', CTX).needs), ['from', 'to']);
  assert.deepEqual(Array.from(ASK.parse('انقلهم', CTX).needs), ['from', 'to']);
  assert.deepEqual(Array.from(ASK.parse('انقل منتجات Art Craft لمبتكر تاني', CTX).needs), ['to']);
  assert.equal(ASK.parse('ازاى انقل منتجات من قسم لقسم', CTX).steps.length, 0);
});
test('a name that is not there says the nearest, and opens nothing', () => {
  const a = one('انقل منتجات قسم مش موجود لقسم المفروشات');
  assert.match(a.r.problem, /مش لاقي/);
  assert.equal(a.r.candidates.length > 0, true); // a name it does not have still gets the closest real ones, never a made-up one
  assert.equal(a.r.candidates.every((x) => DATA.categories.some((k) => String(k.id) === String(x.id))), true); // real rows, not made up
  const b = ASK.resolve([{ op: 'category_add', category: 'مش موجود', fromCategory: 'السجاد' }], DATA)[0];
  assert.match(b.problem, /مش لاقي/);
  const c = ASK.resolve([{ op: 'move_maker', maker: 'Art Craft', toMaker: 'Dolce' }], DATA)[0];
  assert.equal(c.problem, '');
  assert.equal(c.maker.name, 'Art Craft');
});
test('a step with no maker, no category and no words never means every product', () => {
  const r = ASK.resolve([{ op: 'status', status: 'draft' }], DATA)[0];
  assert.equal(r.count, 0);
  assert.match(r.problem, /محتاج أعرف المنتجات/);
});
test('the trash rows are never in a step', () => {
  const r = ASK.resolve([{ op: 'category_add', fromCategory: 'السجاد', category: 'المفروشات' }], DATA)[0];
  assert.equal(r.ids.indexOf(8), -1);
});
test('the studio: «حط منتجات من الشيت» names the case, and the add is a studio step', () => {
  const a = one('حط منتجات من الشيت ده');
  assert.equal(a.s.op, 'studio');
  assert.equal(a.s.kase, 'sheet');
  assert.equal(one('عندي صور وعايز شيت').s.kase, 'photos'); // «صور وعايز شيت» is the studio's third case
  assert.equal(one('الداتا على الواتساب').s.op, 'studio');
  assert.equal(one('ضيف منتج جديد لمبتكر Dolce').s.maker, 'Dolce');
});
test('a brand is not one of the plan\'s steps yet, and it says so instead of guessing', () => {
  const p = ASK.parse('انقل منتجات براند Shabaka لبراند Rufaida', CTX);
  assert.equal(p.unsupported, 'brand');
  assert.equal(p.steps.length, 0);
});
test('the numbers in Arabic-Indic digits read like the Latin ones', () => {
  assert.equal(ASK.norm('انقل ٢٠ منتج'), 'انقل 20 منتج');
});
// ---- 7. the writing of a name (Safwat 27 Dec): the Arabic spelling and the Latin one meet letter by letter, and what is close is
// offered with its count for him to pick — never invented, never run on a guess
test('a name written in Arabic meets the same name written in Latin', () => {
  assert.equal(ASK.spellScore('ارت كرافت', 'Art Craft'), 1); // the example he gave
  assert.equal(ASK.spellScore('انتيكيانو', 'Antikiano') >= 0.85, true);
  assert.equal(ASK.spellScore('شباكة', 'Shabaka') >= 0.8, true);
  assert.equal(ASK.spellScore('روفيدا', 'Rufaida') >= 0.8, true);
  assert.equal(ASK.spellScore('سجاد', 'Rugs') < 0.5, true); // a different name, not a spelling of it
  assert.equal(ASK.spell('Art Craft'), ASK.spell('ارت كرافت')); // one skeleton for both scripts
});
test('a name it is not sure of is offered with its count, and the step does not run', () => {
  const r = ASK.resolve([{ op: 'move_maker', maker: 'ارت كرافت', toMaker: 'Dolce' }], DATA)[0];
  assert.equal(r.problem, '');
  assert.equal(r.maker.name, 'Art Craft');
  const real = ['Rugs', 'Hand Rugs', 'Machine Rugs', 'Furniture', 'Decor', 'Macrame'];
  const c = ASK.resolve([{ op: 'category_add', category: 'دولتشي', fromCategory: 'السجاد' }], DATA)[0];
  if (c.problem) { assert.match(c.problem, /مش لاقي/); assert.equal(c.candidates.every((x) => DATA.categories.some((k) => String(k.id) === String(x.id))), true); }
  else assert.equal(real.includes(c.category.name), true);
  // a typo still lands in the list (Safwat 27 Dec: «الغلطة في الكتابة ما تنتهيش بـ مش لاقي»)
  const typo = ASK.resolve([{ op: 'move_maker', maker: 'ارت كرافتت', toMaker: 'Dolce' }], DATA)[0];
  assert.equal(typo.problem, '');
  assert.equal(typo.maker.name, 'Art Craft');
  const half = ASK.resolve([{ op: 'move_maker', maker: 'كراف', toMaker: 'Dolce' }], DATA)[0];
  assert.equal(half.problem === '' ? half.maker.name : half.candidates[0].name, 'Art Craft');
});
test('the words kept for ai_phrases have no digits and no repeats', () => {
  const w = ASK.words();
  assert.equal(w.length > 8, true);
  assert.equal(w.every((x) => /^[a-zء-ي ]+$/.test(x)), true);
  assert.equal(new Set(w).size, w.length);
});
test('a whole paragraph is not a command', () => {
  const p = ASK.parse('انا كنت بفكر امبارح اننا ممكن ننقل منتجات قسم السجاد لقسم المفروشات بس مش متأكد خالص من الحكاية دي وكنت عايز اسألك رأيك فيها', CTX);
  assert.equal(p.steps.length, 0);
});

// ── 0323 review (the hijack): the tool speaks for products only — the sentences it used to take are the assistant's again
test('the hijack: a sentence that is not about products never reaches this tool', () => {
  const ctx = { cats: [{ id: 1, name: 'Rugs', nameAr: 'السجاد' }, { id: 2, name: 'Furniture', nameAr: 'المفروشات' }], makers: [{ id: 9, name: 'Art Craft' }], brands: [] };
  for (const q of ['امسح المصروف ده', 'احذف العضو أحمد', 'امسح الأوردر 184458', 'خلي الحملة مسودة', 'وقف الحملة على الفيسبوك',
    'ضيف عميل جديد في السيستم', 'حط تعليق على الأوردر 184458', 'انشر البوست', 'ضيف طلب للمصمم في المتابعة', 'خلي الإعلان ده في الحملة الجديدة',
    'حط المبلغ على حساب البنك', 'المبرمج بيعدّل الإعدادات']) assert.equal(ASK.isProductTalk(q, ctx), false, q);
  for (const q of ['انقل منتجات Art Craft على Dolce', 'امسح منتج', 'شيل منتجات قسم السجاد من الموقع', 'انقل منتجات قسم المفروشات لقسم السجاد']) assert.equal(ASK.isProductTalk(q, ctx), true, q);
});
