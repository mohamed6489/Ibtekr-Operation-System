// «خطوات الاختيارات» (app/js/pages/chat-flow.js — chat-flows phase 4, Safwat 25 Nov): an add / edit / delete the system knows, asked
// without what its popup needs, becomes that popup's questions in the chat; an ask that already carries it is left to the system's
// engine (it opens the popup as before); the last step names the system's own popup, filled — nothing is written from the chat.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { loadUmd } from '../helpers/load-umd.mjs';
const F = loadUmd(new URL('../../app/js/pages/chat-flow.js', import.meta.url));
const PF = loadUmd(new URL('../../app/js/pages/product-find.js', import.meta.url)); // what tells the products of one name apart (the page's IBProductFind)
const withFind = (fn) => { const w = typeof self !== 'undefined' ? self : globalThis; w.IBProductFind = PF; try { return fn(); } finally { delete w.IBProductFind; } };
const KINDS = ['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'];
const d = (t) => F.detect(t, { kinds: KINDS });

test('detect: an add / edit / delete without what its popup needs is a flow, with what was said already answered', () => {
  assert.deepEqual(d('ضيف مصروف'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('عايز أضيف مصروف'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('ضيف مصروف اعلانات'), { id: 'expense', pre: { direction: 'withdraw', category: 'الإعلانات' } }); // a kind said, with or without «ال»
  assert.deepEqual(d('ضيف إيداع مصروف'), { id: 'expense', pre: { direction: 'deposit' } });
  assert.deepEqual(d('اعمل بوست جديد'), { id: 'post', pre: { kind: 'post' } });
  assert.deepEqual(d('اعمل كاروسيل عن الخصم'), { id: 'post', pre: { kind: 'carousel', idea: 'الخصم' } });
  assert.deepEqual(d('عايز ريل'), { id: 'post', pre: { kind: 'video' } });
  assert.deepEqual(d('افتح طلب'), { id: 'request', pre: {} });
  assert.deepEqual(d('عايز أفتح طلب لعميل'), { id: 'request', pre: { type: 'customer' } });
  assert.deepEqual(d('ضيف مبتكر'), { id: 'maker', pre: {} });
  assert.deepEqual(d('عايز أضيف مبتكر جديد'), { id: 'maker', pre: {} });
  assert.deepEqual(d('عدل الاوردر 1234'), { id: 'order', pre: { order: '1234' } });
  assert.deepEqual(d('اكد الاوردر 1234'), { id: 'order', pre: { order: '1234', what: 'confirm' } });
  assert.deepEqual(d('امسح منتج'), { id: 'trash', pre: {} });
  assert.deepEqual(d('احذف منتج كرسي خشب'), { id: 'trash', pre: { q: 'كرسي خشب' } });
  assert.deepEqual(d('امسح منتج Macrame Curtain'), { id: 'trash', pre: { q: 'Macrame Curtain' } }); // the name as it was written
  assert.deepEqual(d('ضيف مصروف صيانة التكييف'), { id: 'expense', pre: { direction: 'withdraw', details: 'صيانة التكييف' } }); // a few words = what it was for
  assert.deepEqual(d('ضيف مصروف للمبتكر'), { id: 'expense', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('افتح طلب عاجل لعميل'), { id: 'request', pre: { type: 'customer', priority: 'urgent' } });
  assert.deepEqual(d('اعمل بوست عن الخصم الجديد على الكراسي'), { id: 'post', pre: { kind: 'post', idea: 'الخصم الجديد على الكراسي' } });
  // part 2 (26 Nov): a maker's money — «عربون / مواصلات» off his net, «إيداع / تصحيح» on it; a number said is answered too
  assert.deepEqual(d('عربون للمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون' } });
  assert.deepEqual(d('ضيف مواصلات لمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'مواصلات' } });
  assert.deepEqual(d('سجل عربون ٣٠٠'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون', amount: '300' } });
  assert.deepEqual(d('اخصم من المبتكر'), { id: 'makerMove', pre: { direction: 'withdraw' } });
  assert.deepEqual(d('تصحيح رصيد المبتكر'), { id: 'makerMove', pre: { direction: 'deposit' } }); // «رصيد» here is the edit, not a read
  assert.deepEqual(d('ايداع خارجي للمبتكر'), { id: 'makerMove', pre: { direction: 'deposit' } });
  // one product's edit: the name to search, and what was said picked when that product allows it (state.want)
  assert.deepEqual(d('عدل منتج'), { id: 'productEdit', pre: {} });
  assert.deepEqual(d('غير سعر منتج Macrame Curtain'), { id: 'productEdit', pre: { q: 'Macrame Curtain', want: { what: 'price' } } });
  assert.deepEqual(d('انقل المنتج Cushion لبراند تاني'), { id: 'productEdit', pre: { q: 'Cushion', want: { what: 'brand' } } });
  assert.deepEqual(d('انشر المنتج Cushion'), { id: 'productEdit', pre: { q: 'Cushion', want: { what: 'publish' } } });
});

test('detect: an ask that says more than the steps understand is read whole by the engine or the assistant itself', () => {
  for (const t of ['عايز أسجل مصروف الكهربا زي الشهر اللي فات', 'اعملي فيديو ريل 15 ثانية لفازة المكرمية الجديدة', 'اعملي فيديو للفازة', 'عدل الاوردر 1234 وخلي العميل يستلم بكرة الصبح'])
    assert.equal(d(t), null, t);
});

test('detect: an ask that carries what its popup needs stays with the engine; a read, a report or a maker\'s money is not a flow', () => {
  for (const t of ['مصروف 500 كهربا', 'سجل مصروف 1500', 'ضيف مبتكر احمد', 'افتح طلب التوصيل اتأخر', 'غير حالة الاوردر 1234 مكتمل', 'اكد الاوردر 1234 بعربون',
    'عايز اجازة', 'افتح طلب اجازة', 'اعمل طلب سحب', 'عربون 300 لاحمد', 'رصيد المبتكر كام', 'مصروف مواصلات', 'ضيف منتج', 'اعرض المصروفات', 'كام مصروف النهارده', 'اعمل تقرير عن المصروفات', 'البوست ده', 'الطلب ده اتأخر', 'المصروفات', 'حساب المبتكر احمد', ''])
    assert.equal(d(t), null, t);
});

test('the steps: one at a time, the said ones skipped, a choice / a number / a word checked, the optional skipped, then the popup filled', () => {
  const s = F.create('expense', { direction: 'withdraw' });
  assert.equal(F.current(s).key, 'category');
  assert.equal(F.answer(s, 'category', 'المصروفات'), '');
  assert.equal(F.current(s).key, 'amount');
  assert.equal(F.openSpec(s), null); // not before every step
  assert.match(F.answer(s, 'amount', 'كتير'), /رقم/); assert.match(F.answer(s, 'amount', '0'), /رقم/);
  assert.equal(F.answer(s, 'amount', '٢٬٥٠٠'), ''); assert.equal(s.values.amount, '2500'); // Arabic digits and the thousands mark
  assert.equal(F.current(s).key, 'details');
  assert.equal(F.skip(s, 'details'), true); assert.equal(F.current(s), null);
  assert.deepEqual(F.openSpec(s), { form: 'expense_add', values: { direction: 'withdraw', category: 'المصروفات', amount: '2500', details: '' } });
  F.back(s, 'amount'); assert.equal(F.current(s).key, 'amount'); // «غيّر»
  assert.equal(F.skip(s, 'amount'), false); // a required step cannot be skipped
});

test('a request: its type decides the next steps; changing the type drops the steps that no longer apply', () => {
  const s = F.create('request', {});
  assert.equal(F.current(s).key, 'type');
  F.answer(s, 'type', 'vendor'); assert.equal(F.current(s).key, 'vendor');
  F.answer(s, 'vendor', 'Art Craft'); assert.equal(F.current(s).key, 'title');
  assert.match(F.answer(s, 'title', '  <>  '), /اكتب/); // nothing left after the marks
  F.answer(s, 'title', 'التوصيل اتأخر'); F.answer(s, 'priority', 'urgent');
  assert.deepEqual(F.openSpec(s), { form: 'ticket_new', values: { type: 'vendor', title: 'التوصيل اتأخر', priority: 'urgent', orderId: '', vendor: 'Art Craft' } });
  F.back(s, 'type'); F.answer(s, 'type', 'hr_advance'); // the ticket's steps go
  assert.deepEqual(Object.keys(s.values), ['type']); assert.equal(F.current(s).key, 'amount');
  F.skip(s, 'amount'); assert.deepEqual(F.openSpec(s), { form: 'hr_advance', values: {} });
  const c = F.create('request', { type: 'customer' }); assert.equal(F.current(c).key, 'orderId');
  assert.match(F.answer(c, 'orderId', 'مش رقم'), /أرقام/); assert.equal(F.answer(c, 'orderId', '#١٨٠٦٥٦'), ''); assert.equal(c.values.orderId, '180656');
});

test('a maker, an order, a post and a product: their popups', () => {
  const m = F.create('maker', {}); F.answer(m, 'name', 'Glody');
  assert.match(F.answer(m, 'phone', '12'), /الرقم/); assert.equal(F.answer(m, 'phone', '٠١٠٠٠٠٠٠٠٠٣'), ''); assert.equal(m.values.phone, '01000000003');
  assert.match(F.answer(m, 'email', 'x@'), /الإيميل/); F.skip(m, 'email');
  assert.deepEqual(F.openSpec(m), { form: 'vendor_add', values: { name: 'Glody', phone: '01000000003', email: '' } });
  const o = F.create('order', { order: '1234' }); assert.equal(F.current(o).key, 'what');
  F.answer(o, 'what', 'status'); assert.ok(F.current(o).note); // cancelling has its own popup with a reason
  assert.ok(!F.FLOWS.order.steps.find((x) => x.key === 'status').options({}, {}).some(([v]) => ['ملغي', 'استرجاع', 'فشل'].includes(v)));
  F.answer(o, 'status', 'جاهز للشحن'); assert.deepEqual(F.openSpec(o), { form: 'order_update', values: { order: '1234', status: 'جاهز للشحن' } });
  const p = F.create('post', { kind: 'carousel', idea: 'الخصم' }); F.answer(p, 'goal', 'عرض / خصم');
  assert.deepEqual(F.openSpec(p), { draft: { goal: 'عرض / خصم', idea: 'الخصم', post: 0, carousel: 1, video: 0 } });
  // the trash: one product or several (Safwat 3 Dec), pasted together or a sheet of SKUs — the products page's own confirmation after
  const t = F.create('trash', { q: 'كرسي' }); assert.equal(t.q, 'كرسي'); assert.equal(F.current(t).key, 'product');
  assert.deepEqual([F.FLOWS.trash.steps[0].kind, F.FLOWS.trash.steps[0].sheet], ['products', 'list']);
  const chair = { id: 5, name: 'Chair', sku: 'IBTABC0999' }; const table = { id: 6, name: 'Table', sku: 'IBTABC1000' };
  F.answer(t, 'product', { items: [chair] }); assert.deepEqual(F.openSpec(t), { trash: { items: [chair] } });
  assert.equal(F.shown(t, F.FLOWS.trash.steps[0]), 'Chair · IBTABC0999');
  const t2 = F.create('trash', {}); F.answer(t2, 'product', { items: [chair, table] });
  assert.deepEqual(F.openSpec(t2), { trash: { items: [chair, table] } }); assert.equal(F.shown(t2, F.FLOWS.trash.steps[0]), 'منتجين: Chair، Table');
  const t3 = F.create('trash', {}); F.answer(t3, 'product', chair); assert.deepEqual(F.openSpec(t3), { trash: { items: [chair] } }); // one picked alone before
});

// several SKUs said together (Safwat 3 Dec — «يضيف اكتر من sku»): a sheet's column pasted (one a line), commas, tabs, semicolons — or
// spaces between SKUs alone; a product's name keeps its spaces; each once (any case), a «SKU» header left out
test('skuList: the SKUs of a paste or of a line typed with commas — a name with spaces stays one', () => {
  assert.deepEqual(F.skuList('IBTA4040PAHC000013\r\nIBTAMCTOWM200X10014\n'), ['IBTA4040PAHC000013', 'IBTAMCTOWM200X10014']);
  assert.deepEqual(F.skuList('SKU\nIBT1001\nibt1001\nIBT1002'), ['IBT1001', 'IBT1002']); // the column's header and a repeat out
  assert.deepEqual(F.skuList('IBT1001, IBT1002 ،IBT1003;IBT1004\tIBT1005'), ['IBT1001', 'IBT1002', 'IBT1003', 'IBT1004', 'IBT1005']);
  assert.deepEqual(F.skuList('IBT1001 IBT-1002 ibt/1003'), ['IBT1001', 'IBT-1002', 'ibt/1003']); // spaces between SKUs only
  assert.deepEqual(F.skuList('Macrame Curtain 200x100'), ['Macrame Curtain 200x100']); // a name: one search
  assert.deepEqual(F.skuList('كرسي خشب IBT1001'), ['كرسي خشب IBT1001']);
  assert.deepEqual(F.skuList(''), []); assert.deepEqual(F.skuList('  \n '), []);
  assert.equal(F.skuList(Array.from({ length: 1200 }, (_, i) => 'IBT' + (5000 + i)).join('\n')).length, 1000); // a sheet's rows at most
});
test('addMany: each by its SKU exactly (any case), else by its only match; once each and to the cap; what was not found said; the products still loading kept', () => {
  const P = [{ id: 1, name: 'Cushion', sku: 'IBT1001' }, { id: 2, name: 'Curtain', sku: 'IBT1002' }, { id: 3, name: 'Curtain blue', sku: 'IBT1003' }, { id: 4, name: 'Mirror', sku: 'IBT1004' }];
  const L = { productsBySku: (skus) => skus.map((x) => P.find((p) => p.sku.toLowerCase() === String(x).toLowerCase()) || null),
    products: (q) => P.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) || p.sku.toLowerCase().includes(q.toLowerCase())) };
  const st = F.create('priceScan', {}); const s = F.FLOWS.priceScan.steps[0];
  assert.equal(F.addMany(st, s, L, ['ibt1001', 'Mirror', 'Curtain', 'NOPE'], 'paste'), true);
  assert.deepEqual(st.picked.map((p) => p.id), [1, 4]); // a name with one product is that product; two = neither
  assert.deepEqual(st.many, { from: 'paste', added: 2, had: 0, over: 0, missing: ['NOPE'], several: ['Curtain'] });
  const asked = []; F.addMany(F.create('trash', {}), F.FLOWS.trash.steps[0], { productsBySku: (x) => x.map(() => null), products: (q, o) => { asked.push([q, o]); return []; } }, ['Curtain blue beige', 'Mirror'], 'paste');
  assert.deepEqual(asked, [['Curtain blue beige', { phrase: true }], ['Mirror', { phrase: true }]]); // a paste's names as they were said — never by loose words
  F.addMany(st, { max: 3 }, L, ['IBT1001', 'IBT1002', 'IBT1003'], 'sheet'); // a step capped at 3
  assert.deepEqual(st.picked.map((p) => p.id), [1, 4, 2]); assert.deepEqual([st.many.added, st.many.had, st.many.over], [1, 1, 1]);
  // a SKU's shape is matched by its SKU alone — never by a part of one (a delete): «IBT100» is no product, even with one SKU holding it
  const st3 = F.create('trash', {}); F.addMany(st3, F.FLOWS.trash.steps[0], L, ['IBT100', 'IBT1004'], 'paste');
  assert.deepEqual(st3.picked.map((p) => p.id), [4]); assert.deepEqual(st3.many.missing, ['IBT100']);
  const st2 = F.create('trash', {}); // the products still loading: kept, nothing picked till they land
  assert.equal(F.addMany(st2, F.FLOWS.trash.steps[0], { productsBySku: () => null }, ['IBT1001'], 'paste'), false);
  assert.deepEqual(st2.pendMany, { parts: ['IBT1001'], from: 'paste' }); assert.equal(st2.picked, undefined);
  assert.equal(F.addMany(st2, F.FLOWS.trash.steps[0], L, st2.pendMany.parts, 'paste'), true); assert.equal(st2.pendMany, null); assert.deepEqual(st2.picked.map((p) => p.id), [1]);
});

// one name on many products (2026-12-23-same-name-products.md, Safwat 22 Dec): the line of the answer says which of them were picked, and
// «ضيفهم كلهم» is for an edit and the prices — never a delete
test('the products of one name: the answered line carries what tells them apart; «ضيفهم كلهم» is not for a delete', () => {
  const p = (id, size, o) => Object.assign({ id, name: 'Wall Hanging', sku: 'IBT' + id, sizes: size ? [PF.sizeOf(size)] : [], colors: [{ k: 'beige', t: 'بيج' }] }, o); const step = F.FLOWS.trash.steps[0];
  const line = (items) => { const s = F.create('trash', {}); F.answer(s, 'product', { items }); return withFind(() => F.shown(s, step)).replace(/[\u2066-\u2069]/g, ''); };
  assert.equal(line([p(1, '60*90 cm')]), 'Wall Hanging · 60×90 سم · بيج · IBT1');
  assert.equal(line([p(1, '60*90 cm'), p(2, '100*200 cm'), p(3, '', { name: 'Mirror' })]), '3 منتجات: Wall Hanging (60×90 سم، 100×200 سم)، Mirror');
  assert.equal(line([p(1, '60*90 cm'), p(2, '60*90 cm')]), 'منتجين: Wall Hanging (IBT1، IBT2)'); // one size too: their SKUs
  assert.deepEqual(['trash', 'productEdit', 'priceScan'].map((id) => !!F.FLOWS[id].steps[0].all), [false, true, true]);
  assert.match(F.FLOWS.priceScan.intro, /هنا — وتقدر تنزّلها شيت/); // the prices come as cards in the chat, the sheet is a press
});
test('place: a press inside the matches leaves the chat where the member was; a search stands at its matches; anything else is the chat\'s own', () => {
  const top = (y) => ({ getBoundingClientRect: () => ({ top: y }) }); const box = (h, y) => ({ scrollTop: 100, clientHeight: h, getBoundingClientRect: () => ({ top: 50 }), querySelector: (q) => (q === '[data-cf-found]' && y != null ? top(y) : null) });
  const st = { view: { top: 340 } }; const a = box(600, 400); assert.equal(F.place(a, st), true); assert.equal(a.scrollTop, 340); assert.equal(st.view, null); // once
  const b = box(600, 400); assert.equal(F.place(b, { view: { found: true } }), true); assert.equal(b.scrollTop, 100 + 350 - 72); // the search box in sight above
  const c = box(340, 400); F.place(c, { view: { found: true } }); assert.equal(c.scrollTop, 100 + 350 - 10); // a phone's small box
  const d0 = box(600, null); assert.equal(F.place(d0, { view: { found: true } }), false); assert.equal(F.place(d0, { view: null }), false); assert.equal(F.place(null, { view: { top: 1 } }), false); assert.equal(d0.scrollTop, 100);
});

test('a maker\'s money: «سحب» asks its kind (and «أخرى» its name), «إيداع» a title; the accounts\' maker popup filled', () => {
  const s = F.create('makerMove', { direction: 'withdraw', type: 'عربون' });
  assert.equal(F.current(s).key, 'vendor'); F.answer(s, 'vendor', 'Art Craft');
  assert.equal(F.current(s).key, 'amount'); F.answer(s, 'amount', '300'); F.skip(s, 'note');
  assert.deepEqual(F.openSpec(s), { form: 'vendor_move', values: { direction: 'withdraw', vendor: 'Art Craft', type: 'عربون', otherName: '', amount: '300', note: '' } });
  F.back(s, 'type'); F.answer(s, 'type', 'أخرى'); assert.equal(F.current(s).key, 'otherName'); // «أخرى»: its name, like the popup's «اكتب النوع»
  F.answer(s, 'otherName', 'شحن عينة'); assert.equal(F.openSpec(s).values.otherName, 'شحن عينة');
  const dp = F.create('makerMove', { direction: 'deposit' }); F.answer(dp, 'vendor', 'Glody'); assert.equal(F.current(dp).key, 'title'); // no kind on a deposit
  F.answer(dp, 'title', 'فرق سعر'); F.answer(dp, 'amount', '50'); F.answer(dp, 'note', 'مقاس مخصص');
  assert.deepEqual(F.openSpec(dp), { form: 'vendor_move', values: { direction: 'deposit', vendor: 'Glody', type: '', otherName: 'فرق سعر', amount: '50', note: 'مقاس مخصص' } });
  F.back(dp, 'direction'); F.answer(dp, 'direction', 'withdraw'); assert.ok(!('title' in dp.values)); assert.equal(F.current(dp).key, 'type'); // the deposit's title goes with it
});

test('one product\'s edit: the edits its product allows and the member may, then that product\'s own popup; another product asks again', () => {
  const opts = (product, L) => F.FLOWS.productEdit.steps[1].options({ product }, L || {}).map(([v]) => v);
  assert.deepEqual(opts({ priced: true, live: true }), ['price', 'draft', 'category', 'stock', 'brand', 'maker', 'page']);
  assert.deepEqual(opts({ priced: false, live: false }), ['publish', 'category', 'stock', 'brand', 'maker', 'page']); // a Variable or no price: its page (the variations' prices)
  assert.deepEqual(opts({ priced: true, live: true }, { productMay: (w) => w !== 'maker' }), ['price', 'draft', 'category', 'stock', 'brand', 'page']); // another store needs products.bulk
  const s = F.create('productEdit', { q: 'Cushion', want: { what: 'price' } }); assert.equal(s.q, 'Cushion'); assert.deepEqual(s.want, { what: 'price' });
  const cushion = { id: 9001, name: 'Cushion', sku: 'X', priced: true, live: true };
  F.answer(s, 'product', { items: [cushion] }); assert.equal(F.current(s).key, 'what');
  F.answer(s, 'what', 'brand'); assert.deepEqual(F.openSpec(s), { productEdit: { product: { items: [cushion] }, what: 'brand' } });
  assert.equal(F.shown(s, F.FLOWS.productEdit.steps[1], {}), 'البراند'); assert.equal(F.shown(s, F.FLOWS.productEdit.steps[0], {}), 'Cushion · X');
  F.back(s, 'product'); assert.deepEqual(s.picked, [cushion]); // «غيّر»: the picked ones stay, to add or take off
  F.answer(s, 'product', { items: [{ id: 9002, name: 'Curtain', sku: 'Y' }] }); assert.equal(F.current(s).key, 'what'); // its edits asked again
});
// Safwat 30 Nov — «عايز يبقي فيه حاجة اقدر ارجع او اعدل عشان اعدل الايرور ده»: an edit the products page refuses for these products
// (its editWhy, through the lists' productWhy) is refused at «التعديل» with the reason and how to fix it — nothing kept, «غيّر» above
test('a refused edit stays in the card: «السعر» on two makers\' products says so (its hint, then its reason), the products changed — it goes on', () => {
  const a = { id: 1, name: 'A', sku: 'A1', priced: true, live: true, maker: '10' }; const b = { id: 2, name: 'B', sku: 'B1', priced: true, live: true, maker: '20' };
  const hint = (items) => F.FLOWS.productEdit.steps[1].options({ product: { items } }, {}).find((x) => x[0] === 'price')[2];
  assert.equal(hint([a, b]), 'لمنتجات مبتكر واحد في المرة'); assert.equal(hint([a, Object.assign({}, b, { maker: '10' })]), 'سعر المبتكر أو تغيير على الكل');
  const asked = []; const L = { productWhy: (w, items) => { asked.push([w, items.map((x) => x.id)]); return w === 'price' && new Set(items.map((x) => x.maker)).size > 1 ? 'حدد منتجات مبتكر واحد بس' : ''; } };
  const s = F.create('productEdit', {}); F.answer(s, 'product', { items: [a, b] });
  const e = F.answer(s, 'what', 'price', L);
  assert.match(e, /^حدد منتجات مبتكر واحد بس — دوس «غيّر» جنب «المنتجات»/); assert.ok(!('what' in s.values)); assert.equal(F.current(s).key, 'what');
  assert.deepEqual(asked, [['price', [1, 2]]]);
  assert.equal(F.answer(s, 'what', 'brand', L), ''); assert.equal(s.values.what, 'brand'); // another edit goes on
  F.back(s, 'product'); assert.deepEqual(s.picked.map((x) => x.id), [1, 2]); F.answer(s, 'product', { items: [a] });
  assert.equal(F.answer(s, 'what', 'price', L), ''); assert.equal(s.values.what, 'price'); // one maker's products: the price
});
// Safwat 29 Nov — «ممكن اضيف اكتر من منتج … و يبقي فيه امكانية اني ارفع شيت»: several products = the bulk bar's edits (no «باقي البيانات» — one
// product's page); a sheet goes straight to its review
test('several products: the bulk edits (publish and draft for a mixed list, by products.bulk), no page; a sheet skips «التعديل» to its review', () => {
  const opts = (items, L) => F.FLOWS.productEdit.steps[1].options({ product: { items } }, L || {}).map(([v]) => v);
  const a = { id: 1, name: 'A', sku: 'A1', priced: true, live: true }; const b = { id: 2, name: 'B', sku: 'B1', priced: true, live: false };
  assert.deepEqual(opts([a, b]), ['price', 'publish', 'draft', 'category', 'stock', 'brand', 'maker']);
  assert.deepEqual(opts([a, Object.assign({}, b, { priced: false })]), ['publish', 'draft', 'category', 'stock', 'brand', 'maker']); // one with no price: no price for all
  const seen = []; opts([a, b], { productMay: (w, n) => { seen.push(n); return true; } }); assert.ok(seen.every((n) => n === 2)); // the count goes to the rights (bulk)
  const s = F.create('productEdit', {}); F.answer(s, 'product', { items: [a, b] });
  assert.equal(F.shown(s, F.FLOWS.productEdit.steps[0], {}), 'منتجين: A، B');
  F.answer(s, 'what', 'publish'); assert.deepEqual(F.openSpec(s).productEdit.what, 'publish');
  const t = F.create('productEdit', {}); const plan = { items: [{ id: 1, sku: 'A1', name: 'A', change: { sale_price: '90' } }], missing: [], bad: [] };
  F.answer(t, 'product', { items: [{ id: 1, name: 'A', sku: 'A1' }], sheet: { kind: 'prices', label: 'الأسعار', file: 'p.xlsx', plan } });
  assert.equal(F.current(t), null); // no «التعديل» for a sheet
  assert.deepEqual(F.openSpec(t).productEdit.what, 'sheet'); assert.equal(F.openSpec(t).productEdit.product.sheet.plan, plan);
  assert.equal(F.shown(t, F.FLOWS.productEdit.steps[0], {}), 'شيت «الأسعار» — منتج واحد');
});


// part 2b (agent-chat-flows decision 5, Safwat 28 Nov — «كمل الباقي»): a maker's data, part by part — his file's own «تعديل» popup
test('a maker\'s data: the part said is picked, the rest of the words his name; not a read, not his money, not an order or a product', () => {
  assert.deepEqual(d('عدل بيانات المبتكر'), { id: 'makerEdit', pre: { want: {} } });
  assert.deepEqual(d('غير تليفون المبتكر Art Craft'), { id: 'makerEdit', pre: { want: { what: 'contact', vendor: 'Art Craft' } } });
  assert.deepEqual(d('عدل الحساب البنكي للمبتكر'), { id: 'makerEdit', pre: { want: { what: 'bank' } } }); // «حساب» here is his bank, not an account read
  assert.deepEqual(d('غير نسبة المبتكر Glody'), { id: 'makerEdit', pre: { want: { what: 'terms', vendor: 'Glody' } } });
  assert.deepEqual(d('عدل اسم المبتكر'), { id: 'makerEdit', pre: { want: { what: 'identity' } } });
  for (const t of ['رصيد المبتكر كام', 'عدل رصيد المبتكر', 'غير تليفون المبتكر 01001234567', 'انقل المنتج Cushion لمبتكر تاني', 'عدل الاوردر 1234 للمبتكر', 'بيانات المبتكر احمد ايه'])
    assert.notEqual((d(t) || {}).id, 'makerEdit', t);
});

test('a maker\'s data: the parts the member may, the maker said picked once the makers are there, then the file\'s popup', () => {
  const parts = (L) => F.FLOWS.makerEdit.steps[1].options({}, L || {}).map(([v]) => v);
  assert.deepEqual(parts(), ['identity', 'contact', 'terms', 'bank']);
  assert.deepEqual(parts({ makerMay: (w) => w !== 'bank' }), ['identity', 'contact', 'terms']); // no sensitive.vendor_bank: no bank
  const s = F.create('makerEdit', { want: { what: 'contact', vendor: 'art craft' } }); assert.equal(F.current(s).key, 'vendor');
  assert.equal(s.want.vendor, 'art craft'); // kept for the maker step: picked when the makers land (card)
  F.answer(s, 'vendor', 'Art Craft'); F.answer(s, 'what', 'contact');
  assert.deepEqual(F.openSpec(s), { form: 'vendor_edit', values: { vendor: 'Art Craft', what: 'contact' } });
});

// decision 7 (Safwat 28 Nov): closing a maker's account and approving his request start the maker's account flow on that choice
test('detect: «قفّل حساب ‹مبتكر›» / «حاسب المبتكر» = the closing, «وافق على طلب سحب» = the approval — not a period\'s account', () => {
  assert.deepEqual(d('تقفيل حساب مبتكر'), { id: 'makerMove', pre: { want: { direction: 'settle' } } });
  assert.deepEqual(d('قفل حساب Art Craft'), { id: 'makerMove', pre: { want: { direction: 'settle', vendor: 'Art Craft' } } });
  assert.deepEqual(d('عايز احساب انتيكاما'), { id: 'makerMove', pre: { want: { direction: 'settle', vendor: 'انتيكاما' } } }); // Safwat 30 Nov: «احساب» as typed
  assert.deepEqual(d('وافق على طلب سحب Art Craft'), { id: 'makerMove', pre: { want: { direction: 'approve', vendor: 'Art Craft' } } });
  assert.deepEqual(d('موافقة على طلب السحب'), { id: 'makerMove', pre: { want: { direction: 'approve' } } });
  assert.equal(d('عايز اقفل حساب الشهر'), null); assert.equal(d('رصيد المبتكر كام'), null);
  assert.deepEqual(d('عربون للمبتكر'), { id: 'makerMove', pre: { direction: 'withdraw', type: 'عربون' } }); // the moves as before
  const st = F.create('makerMove', {}); const opts = (L) => F.FLOWS.makerMove.steps[0].options(st.values, L).map((x) => x[0]);
  assert.deepEqual(opts({}), ['withdraw', 'deposit', 'approve', 'settle']);
  assert.deepEqual(opts({ accMay: (k) => k === 'approve' || k === 'settle' }), ['approve', 'settle']); // each by its own right
  F.answer(st, 'direction', 'settle'); F.answer(st, 'vendor', 'Art Craft');
  assert.equal(F.current(st), null); assert.deepEqual(F.openSpec(st), { form: 'vendor_settle', values: { vendor: 'Art Craft', mode: 'settle' } });
});

// Safwat 30 Nov («عايز احساب انتيكاما»): the maker said is picked by its sound — the system engine's own reading (IBBrain.skel) — when
// one maker sounds like it; two alike, or none, = the step asks with the list; without the engine (not loaded) as before
test('makerHit: the same name, the one that holds it, else the one that sounds like it (IBBrain.skel) — two alike or none = null', () => {
  const names = ['Antekama', 'Art Craft', 'خشب وبس'];
  assert.equal(F.makerHit('art craft', names), 'Art Craft'); assert.equal(F.makerHit('وبس', names), 'خشب وبس');
  assert.equal(F.makerHit('انتيكاما', names), null, 'without the engine: no sound');
  const B = loadUmd(new URL('../../app/js/pages/system-brain.js', import.meta.url))(loadUmd(new URL('../../app/js/blocks/27-commands-domain.js', import.meta.url)));
  globalThis.IBBrain = B;
  try {
    assert.equal(F.makerHit('انتيكاما', names), 'Antekama'); assert.equal(F.makerHit('انتيكما', names), 'Antekama');
    assert.equal(F.makerHit('انتيكاما', ['Antekama', 'Antikama']), null, 'two that sound alike: the list');
    assert.equal(F.makerHit('نقشة', names), null); assert.equal(F.makerHit('', names), null);
  } finally { delete globalThis.IBBrain; }
});

// the settings from the developer's chat (docs/superpowers/plans/2026-11-29-settings-chat.md — Safwat 28 Nov: «اقوله تعديل ربط المنصات
// يبتدي يديني الاختيارات عشان ناخد خطوات سوا او قولتله اضافة دور مخصص او تعديل صلاحيات»): a platform's link, a role or a member's
// access, an alert — what was said picked when its step comes, the settings page's own popup at the end
const SCTX = { kinds: KINDS, roles: ['الإدارة', 'العمليات والشحن', 'خدمة العملاء', 'الحسابات', 'مشاهد', 'ديزاينر'], members: ['أحمد علي', 'سارة محمود', 'منى حسن'] };
const sd = (t) => F.detect(t, SCTX);
test('detect: the settings — a platform\'s link, a role, a member\'s access, an alert; what was said is kept for its step', () => {
  assert.deepEqual(sd('عايز أعدّل ربط المنصات'), { id: 'integration', pre: { want: {} } });
  assert.deepEqual(sd('اربط يوتيوب'), { id: 'integrationAdd', pre: { want: { tab: 'site', platform: 'youtube' } } });
  assert.deepEqual(sd('افصل يوتيوب'), { id: 'integrationOff', pre: { want: { tab: 'site', platform: 'youtube' } } });
  assert.deepEqual(sd('غيّر مفتاح كلود'), { id: 'integration', pre: { want: { tab: 'ai', platform: 'claude', act: 'key' } } });
  assert.deepEqual(sd('وقّف واتساب مؤقتًا'), { id: 'integration', pre: { want: { tab: 'social', platform: 'wa', act: 'pause' } } });
  assert.deepEqual(sd('اختبر الاتصال بكلود'), { id: 'integration', pre: { want: { tab: 'ai', platform: 'claude', act: 'test' } } });
  assert.deepEqual(sd('اربط اعلانات ميتا'), { id: 'integrationAdd', pre: { want: { tab: 'ads', platform: 'metaads' } } }); // the ad account, not the page
  assert.deepEqual(sd('ربط منصة جديدة'), { id: 'integrationAdd', pre: { want: {} } });
  assert.deepEqual(sd('ضيف دور مخصص'), { id: 'roleAdd', pre: {} });
  assert.deepEqual(sd('اعمل دور جديد اسمه المخزن'), { id: 'roleAdd', pre: { name: 'المخزن' } });
  assert.deepEqual(sd('عدّل صلاحيات دور العمليات'), { id: 'access', pre: { want: { of: 'role', role: 'العمليات والشحن', what: 'perms' } } });
  assert.deepEqual(sd('غيّر دور أحمد لمشاهد'), { id: 'access', pre: { want: { of: 'member', member: 'أحمد علي', what: 'role', newRole: 'مشاهد' } } });
  assert.deepEqual(sd('عدّل صلاحيات أحمد'), { id: 'access', pre: { want: { of: 'member', member: 'أحمد علي', what: 'perms' } } });
  assert.deepEqual(sd('غيّر مستوى سارة'), { id: 'access', pre: { want: { of: 'member', member: 'سارة محمود', what: 'level' } } });
  assert.deepEqual(sd('امسح دور ديزاينر'), { id: 'roleDelete', pre: { want: { role: 'ديزاينر' } } });
  assert.deepEqual(sd('عدّل الصلاحيات'), { id: 'access', pre: { want: {} } });
  assert.deepEqual(sd('ضيف تنبيه'), { id: 'alertAdd', pre: {} });
  assert.deepEqual(sd('اعمل تنبيه للأوردرات المتأخرة'), { id: 'alertAdd', pre: { name: 'الأوردرات المتأخرة' } });
  assert.deepEqual(sd('وقّف تنبيه المرتجعات'), { id: 'alertEdit', pre: { want: { rule: 'المرتجعات', what: 'toggle' } } });
  assert.deepEqual(sd('امسح تنبيه الاشتراكات'), { id: 'alertDelete', pre: { want: { rule: 'الاشتراكات' } } });
  // a platform named in passing, a read, a member's own data (the HR's), another element's ask: not the settings
  for (const t of ['ابعت لبوسطة', 'اعمل بيك أب بوسطة', 'ربط بعميل موجود', 'التنبيهات فين', 'كام دور عندنا', 'ضيف موظف', 'عدّل بيانات موظف', 'اعمل طلب سحب', 'امسح الأوردر'])
    assert.equal(sd(t) && /^(integration|role|access|alert)/.test(sd(t).id) ? sd(t).id : null, null, t);
  assert.equal(sd('اعمل بوست عن ربط المنصات').id, 'post'); // the designer's, with its idea
});

test('the platforms said map to the server\'s cards and their tabs (supabase/functions/_shared/settings-link.js CARDS)', async () => {
  const { CARDS } = await import('../../supabase/functions/_shared/settings-link.js');
  for (const [id, tab] of F.PLATFORMS) { const c = CARDS.find((x) => x.id === id); assert.ok(c, id + ' is a card'); assert.equal(c.kind, tab, id); }
  assert.deepEqual(F.INTEG_TABS.map(([k]) => k), ['site', 'social', 'ads', 'ai']);
});

// the settings page's lists as the chat reads them (block 17's chatIntegrations / chatRoles / chatMembers, the alerts' tree)
const act = (id, label, mode) => ({ id, label, hint: '', mode });
const INTEG = [{ id: 'woo', name: 'WooCommerce', kind: 'site', status: 'متصل', last: '', acts: [act('woo', 'الإعدادات والمفاتيح', 'edit'), act('unlink', 'فصل الموقع', 'delete')] },
  { id: 'youtube', name: 'YouTube (التريندات)', kind: 'site', status: 'غير متصل', last: '', acts: [act('key', 'ربط', 'add')] },
  { id: 'resend', name: 'Resend (إيميل)', kind: 'site', status: 'متصل', last: '', acts: [act('key', 'غيّر المفتاح', 'edit'), act('test', 'اختبار الاتصال', 'edit'), act('unlink', 'فصل', 'delete'), act('pause', 'إيقاف مؤقت', 'edit')] },
  { id: 'claude', name: 'Claude (Anthropic)', kind: 'ai', status: 'متصل', last: '', acts: [act('key', 'غيّر المفتاح', 'edit'), act('unlink', 'فصل', 'delete')] }];
const ROLES = [{ name: 'الإدارة', admin: true, members: 1, levels: {} }, { name: 'العمليات والشحن', admin: false, members: 2, levels: { manager: 1, employee: 1, viewer: 0 } }, { name: 'مشاهد', admin: false, members: 1, levels: {} }];
const MEMBERS = [{ code: 'M02', name: 'أحمد علي', role: 'العمليات والشحن', level: 'employee', extra: 0, status: 'active', self: false, admin: false },
  { code: 'M03', name: 'سارة محمود', role: 'مشاهد', level: 'employee', extra: 1, status: 'suspended', self: false, admin: false }];
const TREE = { mains: [{ id: 's1', name: 'الأوردرات', subs: [{ id: 's2', name: 'متأخرة', rules: [{ id: 'r1', name: 'أوردرات متأخرة', active: true }, { id: 'r2', name: 'المرتجعات', active: false }] }] }] };
const lists = (o) => Object.assign({ integrations: () => INTEG, roles: () => ROLES, members: () => MEMBERS, alertTree: () => TREE,
  alertEls: () => [['orders', 'الأوردرات', '']], alertTypes: () => [['delay', 'التأخير', '']], alertStates: () => [['late', 'متأخر', ''], ['risk', 'قابل للتأخير', '']] }, o || {});
// the card's picking runs in the browser (its draw); here the same answers by hand, the choices as the steps list them
const opts = (st, L) => { const s = F.current(st); return s ? (s.options(st.values, L) || null) : null; };

test('a platform: its tab, then the platforms that mode has (add: not linked · delete: linked), then the card\'s own actions; the popup said per action', () => {
  const L = lists();
  const add = F.create('integrationAdd', {}); assert.equal(F.current(add).key, 'tab');
  assert.deepEqual(opts(add, L).map(([k]) => k), ['site', 'ai']); // «ربط»: the tabs with something to link (+ «منصة تانية» in these two)
  F.answer(add, 'tab', 'site');
  assert.deepEqual(opts(add, L).map(([k]) => k), ['youtube', 'new']); // the linked ones have nothing to «ربط»
  F.answer(add, 'platform', 'youtube'); assert.deepEqual(opts(add, L), [['key', 'ربط', '']]);
  F.answer(add, 'act', 'key'); assert.deepEqual(F.openSpec(add), { settings: { kind: 'integration', id: 'youtube', act: 'key', tab: 'site' } });
  assert.equal(F.FLOWS.integrationAdd.popupOf(add.values), 'بوب أب الربط بتاعها');
  // «منصة تانية»: no action asked — the settings' «ربط منصة تانية» of that tab
  const nw = F.create('integrationAdd', {}); F.answer(nw, 'tab', 'ai'); F.answer(nw, 'platform', 'new'); assert.equal(F.current(nw), null);
  assert.deepEqual(F.openSpec(nw), { settings: { kind: 'integration', id: 'new', act: 'new', tab: 'ai' } });
  // «فصل»: the linked ones only, their delete action; «تعديل»: everything but a delete
  const off = F.create('integrationOff', {}); F.answer(off, 'tab', 'site'); assert.deepEqual(opts(off, L).map(([k]) => k), ['woo', 'resend']);
  F.answer(off, 'platform', 'resend'); assert.deepEqual(opts(off, L).map(([k]) => k), ['unlink']); assert.equal(F.FLOWS.integrationOff.popupOf({ act: 'unlink' }), 'تأكيد الفصل');
  const ed = F.create('integration', {}); F.answer(ed, 'tab', 'site'); F.answer(ed, 'platform', 'resend'); assert.deepEqual(opts(ed, L).map(([k]) => k), ['key', 'test', 'pause']);
  // changing the tab asks the platform and its action again
  F.answer(ed, 'act', 'pause'); F.answer(ed, 'tab', 'ai'); assert.equal(ed.values.platform, undefined); assert.equal(ed.values.act, undefined);
  // still reading the platforms' state: null (the card says «بنحمّل…» and is drawn again when it lands)
  const L0 = lists({ integrations: () => null }); const wt = F.create('integration', {}); F.answer(wt, 'tab', 'site'); assert.equal(opts(wt, L0), null);
});

test('a role: a new one\'s name checked against the roles, its base; a role\'s edit by tab and level; a member\'s by what he has; a role\'s delete', () => {
  const L = lists();
  const nw = F.create('roleAdd', {}); assert.equal(F.answer(nw, 'name', 'مشاهد', L), 'فيه دور بالاسم ده — اختار اسم تاني'); assert.equal(F.current(nw).key, 'name');
  assert.equal(F.answer(nw, 'name', 'المخزن', L), ''); assert.deepEqual(opts(nw, L).map(([k]) => k), ['العمليات والشحن', 'مشاهد']); // not the admin
  F.answer(nw, 'base', 'مشاهد'); F.skip(nw, 'desc'); assert.deepEqual(F.openSpec(nw), { settings: { kind: 'roleAdd', name: 'المخزن', base: 'مشاهد', desc: '' } });
  const rl = F.create('access', {}); F.answer(rl, 'of', 'role'); F.answer(rl, 'role', 'الإدارة');
  assert.deepEqual(opts(rl, L).map(([k]) => k), ['info', 'alerts']); // the admin's permissions are all, fixed
  F.answer(rl, 'role', 'العمليات والشحن'); assert.deepEqual(opts(rl, L).map(([k]) => k), ['info', 'perms', 'alerts']);
  F.answer(rl, 'what', 'perms'); assert.deepEqual(opts(rl, L).map(([k, , n]) => k + ':' + n), ['manager:1 عضو', 'employee:1 عضو', 'viewer:0 عضو']);
  F.answer(rl, 'level', 'manager'); assert.deepEqual(F.openSpec(rl), { settings: { kind: 'role', role: 'العمليات والشحن', tab: 'perms', level: 'manager' } });
  // a member: what he has (a suspended one is re-activated, his level and his extra roles), the new role not his own
  const mb = F.create('access', {}); F.answer(mb, 'of', 'member'); assert.equal(F.current(mb).kind, 'select'); F.answer(mb, 'member', 'M03');
  const what = opts(mb, L).map(([k]) => k); assert.ok(what.includes('activate') && !what.includes('suspend') && what.includes('delete') && what.includes('extra'), what.join());
  F.answer(mb, 'what', 'role'); assert.deepEqual(opts(mb, L).map(([k]) => k), ['الإدارة', 'العمليات والشحن']); F.answer(mb, 'newRole', 'العمليات والشحن');
  assert.deepEqual(F.openSpec(mb), { settings: { kind: 'member', member: 'M03', act: 'role', role: 'العمليات والشحن', level: '' } });
  assert.equal(F.FLOWS.access.popupOf(mb.values), 'تأكيد الدور الجديد');
  // «دور ولا عضو» changed: the steps of the other asked again
  F.answer(mb, 'of', 'role'); assert.equal(mb.values.what, undefined); assert.equal(mb.values.newRole, undefined); assert.equal(F.current(mb).key, 'role');
  const del = F.create('roleDelete', {}); assert.deepEqual(opts(del, L).map(([k]) => k), ['العمليات والشحن', 'مشاهد']); F.answer(del, 'role', 'مشاهد');
  assert.deepEqual(F.openSpec(del), { settings: { kind: 'roleDelete', role: 'مشاهد' } });
});

test('an alert: its section, sub-section, element › type › state, the name (empty = the state\'s); an alert\'s edit (details · on / off) and delete', () => {
  const L = lists();
  const ad = F.create('alertAdd', { name: 'الأوردرات المتأخرة' }); assert.deepEqual(opts(ad, L).map(([k]) => k), ['s1']); F.answer(ad, 'main', 's1');
  assert.deepEqual(opts(ad, L).map(([k]) => k), ['s2']); F.answer(ad, 'sub', 's2'); F.answer(ad, 'element', 'orders'); F.answer(ad, 'type', 'delay'); F.answer(ad, 'state', 'late');
  assert.equal(F.current(ad), null); // the name was said
  assert.deepEqual(F.openSpec(ad), { settings: { kind: 'alertAdd', sub: 's2', pre: { name: 'الأوردرات المتأخرة', element: 'orders', type: 'delay', state: 'late' } } });
  const ed = F.create('alertEdit', {}); assert.deepEqual(opts(ed, L).map(([k, , w]) => k + '|' + w), ['r1|الأوردرات › متأخرة', 'r2|الأوردرات › متأخرة · متوقف']);
  F.answer(ed, 'rule', 'r2'); assert.deepEqual(opts(ed, L).map(([k, l]) => k + ':' + l), ['edit:التفاصيل', 'toggle:تشغيل التنبيه']); // a stopped one is switched on
  F.answer(ed, 'what', 'toggle'); assert.deepEqual(F.openSpec(ed), { settings: { kind: 'alert', rule: 'r2', act: 'toggle' } });
  const dl = F.create('alertDelete', {}); F.answer(dl, 'rule', 'r1'); assert.deepEqual(F.openSpec(dl), { settings: { kind: 'alertDelete', rule: 'r1' } });
  // no sections yet (a project before 0157 / an empty tree): the step says so — not «بنحمّل…»
  assert.deepEqual(opts(F.create('alertAdd', {}), lists({ alertTree: () => ({ mains: [] }) })), []);
});

// ---- phase 2 (2026-11-29-settings-chat.md decisions 8–10): «القوائم والحالات», «الذكاء الاصطناعي», «الإجراءات السريعة»
const LISTS2 = [{ id: 'orders', name: 'الأوردرات', lists: [{ id: 'order', label: 'حالات الأوردر', count: 9, add: true, del: true, fixed: false }, { id: 'cancel', label: 'أسباب الإلغاء والمسح', count: 3, add: true, del: true, fixed: false },
  { id: 'shipping', label: 'شركات الشحن', count: 2, add: true, del: true, fixed: false }] },
  { id: 'cs', name: 'خدمة العملاء', lists: [{ id: 'mood', label: 'حالة العميل', count: 3, add: false, del: false, fixed: true }] },
  { id: 'system', name: 'شكل السيستم', lists: [{ id: 'menu', label: 'القائمة الجانبية', count: 2, add: false, del: false, fixed: false }] }];
const ITEMS2 = { order: [{ v: 'مكتمل', label: 'مكتمل', hint: 'أساسية', acts: ['rename'] }, { v: 'متابعة', label: 'متابعة', hint: 'زي «معلّق»', acts: ['rename', 'slug', 'del'] }],
  cancel: [{ v: 'العميل لغى', label: 'العميل لغى', hint: '', acts: ['rename', 'del'] }, { v: 'أخرى', label: 'أخرى', hint: 'ثابت — بيفتح خانة نص', acts: [] }],
  shipping: [{ v: 'بوسطة', label: 'بوسطة', hint: '', acts: ['rename', 'del'] }, { v: 'أرامكس', label: 'أرامكس', hint: '', acts: ['rename', 'del'] }],
  mood: [{ v: 'مبسوط', label: 'مبسوط', hint: '', acts: ['rename'] }, { v: 'متضايق', label: 'زعلان', hint: 'الأصلي: متضايق', acts: ['rename', 'revert'] }],
  menu: [{ v: 'orders', label: 'الأوردرات', hint: '', acts: ['label', 'icon', 'hide'] }, { v: 'inventory', label: 'المخزون', hint: 'مخفية', acts: ['label', 'icon', 'show', 'reset'] }] };
const AGENTS2 = [{ id: 'manager', name: 'المدير العام', builtin: true, archived: false }, { id: 'buyer', name: 'الميديا باير', builtin: true, archived: false },
  { id: 'a9', name: 'مساعد المنتجات', builtin: false, archived: false }, { id: 'a8', name: 'مساعد قديم', builtin: false, archived: true }];
// 2026-12-23-ai-models-live.md decision 11: the settings' provider list has no images (their tab's) — the text kind with its tools here
const PROV2 = (auto) => ({ auto, kinds: [{ k: 'text', label: 'النصوص', cur: 'claude', tools: [['assistant', 'المساعد', ''], ['studio', 'استوديو المنتجات', 'gemini']],
  companies: [{ id: 'claude', name: 'Claude', live: true }, { id: 'openai', name: 'ChatGPT', live: false }, { id: 'gemini', name: 'Gemini', live: true }],
  models: (p) => (p === 'gemini' ? [['gemini-3-pro', 'Gemini 3 Pro'], ['gemini-2.5-flash', 'Gemini 2.5 Flash']] : [['claude-x', 'Claude X']]) },
  { k: 'voice', label: 'الصوت', cur: 'magnific', tools: [], companies: [{ id: 'magnific', name: 'Magnific', live: true }, { id: 'elevenlabs', name: 'ElevenLabs', live: false }], models: () => [['bridge', 'ElevenLabs']] }] });
const lists2 = (o) => Object.assign({ lists: () => LISTS2, listItems: (id) => ITEMS2[id] || [], listBases: () => [['قيد الانتظار', 'قيد الانتظار'], ['معلّق', 'معلّق']],
  agents: () => AGENTS2, kb: (kind) => (kind === 'rules' ? [{ v: 'k1', label: 'ألوان البراند', hint: 'البراند · كل المساعدين' }] : [{ v: 'k2', label: 'كتابة الكابشن', hint: 'الكتابة · الميديا باير' }]),
  providers: () => PROV2(true), routing: () => ({ mode: 'auto', cmds: [{ key: 'assistant', label: 'المدير', cur: 'size', levels: [['size', 'حسب حجم الرسالة'], ['heavy', 'قوي']] }] }),
  templates: () => [{ id: 'post', name: 'البوست' }], keeps: () => [['24', '24 ساعة', ''], ['168', 'أسبوع', '']],
  quick: () => [{ id: 'q1', name: 'أوردرات النهارده', link: '#orders', scope: 'me', active: true, canEdit: true, who: 'أنا بس' }, { id: 'q2', name: 'للكل', link: '#orders', scope: 'all', active: false, canEdit: false, who: 'كل الفريق' }],
  quickScopes: () => [['me', 'أنا بس', '']], pages: () => [['orders', 'الأوردرات', ''], ['vendors', 'المبتكرين', '']] }, o || {});

test('detect (phase 2): a list by its name, the item or the new name after it; not a fixed list\'s add, not an order\'s number, not a read', () => {
  assert.deepEqual(d('ضيف سبب إلغاء العميل مش بيرد'), { id: 'listAdd', pre: { want: { group: 'orders', list: 'cancel' }, name: 'العميل مش بيرد' } });
  assert.deepEqual(d('ضيف حالة أوردر جديدة'), { id: 'listAdd', pre: { want: { group: 'orders', list: 'order' } } });
  assert.deepEqual(d('ضيف خامة لينين'), { id: 'listAdd', pre: { want: { group: 'products', list: 'materials' }, name: 'لينين' } }); // the name's own «ل» stays
  assert.deepEqual(d('ضيف تاج VIP للعملاء'), { id: 'listAdd', pre: { want: { group: 'cs', list: 'csTags' }, name: 'VIP' } });
  assert.deepEqual(d('غير اسم حالة الاوردر مكتمل لـ اتسلم'), { id: 'list', pre: { want: { group: 'orders', list: 'order', item: 'مكتمل', what: 'rename' }, name: 'اتسلم' } });
  assert.deepEqual(d('غيّر اسم حالة مكتمل'), { id: 'list', pre: { want: { item: 'مكتمل', what: 'rename' } } }); // no list said: the groups, the item kept
  assert.deepEqual(d('امسح شركة الشحن أرامكس'), { id: 'listDelete', pre: { want: { group: 'orders', list: 'shipping', item: 'أرامكس' } } });
  assert.deepEqual(d('اخفي المخزن من القائمة الجانبية'), { id: 'list', pre: { want: { group: 'system', list: 'menu', item: 'المخزن', what: 'hide' } } });
  assert.deepEqual(d('غير ايقونة التقارير في المنيو'), { id: 'list', pre: { want: { group: 'system', list: 'menu', item: 'التقارير', what: 'icon' } } });
  assert.deepEqual(d('غير اسم حالات المبتكر'), { id: 'list', pre: { want: { group: 'makers', list: 'maker', what: 'rename' } } }); // not a maker's edit
  assert.deepEqual(d('ضيف نوع مصروف جديد'), { id: 'listAdd', pre: { want: { group: 'accounts', list: 'expenses' } } }); // not an expense
  assert.equal(d('ضيف حالة عميل'), null); // a fixed list: renamed only
  assert.deepEqual(d('غير حالة الاوردر 1234 لمكتمل'), { id: 'order', pre: { order: '1234' } }); // an order's number: the order's flow
  assert.equal(d('اعرض حالات الاوردر'), null);
  assert.equal(d('ضيف تاج للتريندات'), null); // the trends' tags: the AI's own settings
  // one thing's own value is not the list's: an order's status, a request's priority, a customer's tag, a product's material
  assert.deepEqual(d('غير حالة الاوردر لمكتمل'), { id: 'order', pre: {} });
  assert.equal(d('غيّر أولوية الطلب لعاجل'), null); assert.equal(d('ضيف تاج للعميل'), null); assert.equal(d('ضيف خامة للمنتج'), null);
  assert.deepEqual(d('عدّل أسباب الإلغاء'), { id: 'list', pre: { want: { group: 'orders', list: 'cancel' } } }); // the list itself (a plural)
  assert.deepEqual(d('رجع الاسم الاصلي لحالة العميل متضايق'), { id: 'list', pre: { want: { group: 'cs', list: 'mood', item: 'متضايق', what: 'revert' } } });
});

test('detect (phase 2): the AI\'s parts and the quick actions', () => {
  assert.deepEqual(d('ضيف مساعد جديد اسمه مساعد المنتجات'), { id: 'aiAdd', pre: { what: 'agent', name: 'مساعد المنتجات' } });
  assert.deepEqual(d('ضيف قاعدة للميديا باير'), { id: 'aiAdd', pre: { what: 'rule', want: { agent: 'الميديا باير' } } });
  assert.deepEqual(d('ضيف سكيل للديزاينر'), { id: 'aiAdd', pre: { what: 'skill', want: { agent: 'الديزاينر' } } });
  assert.deepEqual(d('امسح قاعدة ألوان البراند'), { id: 'aiDelete', pre: { what: 'rule', want: { item: 'ألوان البراند' } } });
  assert.deepEqual(d('غير مزود الصور لجيميني'), { id: 'ai', pre: { what: 'provider', want: { section: 'image', company: 'gemini' } } }); // not Gemini's link
  assert.deepEqual(d('شغل اختيار الموديل تلقائي'), { id: 'ai', pre: { what: 'routing', want: { route: 'mode' } } });
  assert.deepEqual(d('ضيف قالب تعليمات للصور'), { id: 'aiAdd', pre: { what: 'template', want: { tkind: 'img' } } });
  assert.deepEqual(d('غير مدة تخزين محادثات المدير لاسبوع'), { id: 'ai', pre: { what: 'agent', want: { part: 'keep', agent: 'المدير', keep: '168' } } });
  assert.deepEqual(d('أرشف المساعد مساعد المنتجات'), { id: 'aiDelete', pre: { what: 'agent', want: { agent: 'المنتجات' } } });
  assert.deepEqual(d('ضيف قاعدة بتشتغل لوحدها للمحاسب'), { id: 'aiAdd', pre: { what: 'autoRule', want: { agent: 'المحاسب' } } });
  assert.deepEqual(d('ضيف إجراء سريع للأوردرات'), { id: 'quickAdd', pre: { want: { page: 'الأوردرات' } } });
  assert.deepEqual(d('وقف الإجراء السريع أوردرات النهارده'), { id: 'quick', pre: { want: { item: 'أوردرات النهارده', what: 'toggle' } } });
  assert.deepEqual(d('امسح الإجراء السريع'), { id: 'quickDelete', pre: {} });
  assert.deepEqual(d('ضيف قاعدة تنبيه'), { id: 'alertAdd', pre: { name: 'قاعدة' } }); // an alert's, as in phase 1
  assert.deepEqual(d('اربط جيميني'), { id: 'integrationAdd', pre: { want: { tab: 'ai', platform: 'gemini' } } }); // a link, not a provider
  assert.deepEqual(d('خلي مدة تخزين محادثات المدير اسبوع'), { id: 'ai', pre: { what: 'agent', want: { part: 'keep', agent: 'المدير', keep: '168' } } });
  // 0185: «صلاحية الطلبات الذكية» of an assistant = its part (the link to its page, like the outside brain)
  assert.deepEqual(d('عدل صلاحية الطلبات الذكية للمحاسب'), { id: 'ai', pre: { what: 'agent', want: { part: 'access', agent: 'المحاسب' } } });
  assert.equal(d('خلي المساعد يرد بسرعة'), null); // «خلّي» switches a provider or the routing — not an assistant's own words
  assert.deepEqual(d('شيل المخزون من القائمة الجانبية'), { id: 'list', pre: { want: { group: 'system', list: 'menu', item: 'المخزون', what: 'hide' } } }); // hidden, not gone
});

test('the lists\' groups and what they take are the settings page\'s (block 17 GROUPS_L / LIST_ADD / LIST_DEL)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../app/js/blocks/17-page-settings.js', import.meta.url), 'utf8');
  const groups = /const GROUPS_L = (\[[\s\S]*?\]\]\]);/.exec(src); assert.ok(groups, 'GROUPS_L in block 17');
  const parsed = Function('return ' + groups[1])().map((g) => [g[0], g[3]]); assert.deepEqual(F.LIST_GROUPS, parsed);
  const arr = (name) => Function('return ' + new RegExp('const ' + name + ' = (\\[[^\\]]*\\]);').exec(src)[1])();
  assert.deepEqual(F.LIST_ADDS, arr('LIST_ADD')); assert.deepEqual(F.LIST_DELS, arr('LIST_DEL'));
});

test('a list: its group, the lists that take the act, the item and what it can do; a name the list has is refused; the popup per act', () => {
  const L = lists2();
  const add = F.create('listAdd', {}); assert.deepEqual(opts(add, L).map(([k]) => k), ['orders']); // the groups with a list that takes «+ إضافة»
  F.answer(add, 'group', 'orders'); assert.deepEqual(opts(add, L).map(([k]) => k), ['order', 'cancel', 'shipping']);
  F.answer(add, 'list', 'shipping'); assert.equal(F.answer(add, 'name', 'أرامكس', L), 'موجود في القايمة — اختار اسم تاني');
  assert.equal(F.answer(add, 'name', 'جي اند تي', L), ''); assert.equal(F.current(add), null); // «بتتحسب زي» is the order statuses' only
  assert.deepEqual(F.openSpec(add), { settings: { kind: 'list', list: 'shipping', act: 'add', name: 'جي اند تي', base: '' } });
  const st = F.create('listAdd', {}); F.answer(st, 'group', 'orders'); F.answer(st, 'list', 'order'); F.answer(st, 'name', 'متابعة تانية', L);
  assert.deepEqual(opts(st, L).map(([k]) => k), ['قيد الانتظار', 'معلّق']); F.answer(st, 'base', 'معلّق');
  assert.deepEqual(F.openSpec(st), { settings: { kind: 'list', list: 'order', act: 'add', name: 'متابعة تانية', base: 'معلّق' } });
  // an edit: every group (a fixed list renamed), «اسم القسم نفسه», the item's own acts
  const ed = F.create('list', {}); assert.deepEqual(opts(ed, L).map(([k]) => k), ['orders', 'cs', 'system']); F.answer(ed, 'group', 'cs');
  assert.deepEqual(opts(ed, L).map(([k]) => k), ['mood', '__group']); F.answer(ed, 'list', 'mood'); F.answer(ed, 'item', 'متضايق');
  assert.deepEqual(opts(ed, L).map(([k]) => k), ['rename', 'revert']); F.answer(ed, 'what', 'revert'); assert.equal(F.current(ed), null); // no new name for a revert
  assert.deepEqual(F.openSpec(ed), { settings: { kind: 'list', list: 'mood', item: 'متضايق', act: 'revert', name: '' } }); assert.equal(F.FLOWS.list.popupOf(ed.values), 'تأكيد «رجّع الاسم الأصلي»');
  const gr = F.create('list', {}); F.answer(gr, 'group', 'orders'); F.answer(gr, 'list', '__group'); assert.equal(F.current(gr).key, 'name'); F.skip(gr, 'name');
  assert.deepEqual(F.openSpec(gr), { settings: { kind: 'list', list: '__group', item: 'orders', act: 'rename', name: '' } });
  const mn = F.create('list', {}); F.answer(mn, 'group', 'system'); F.answer(mn, 'list', 'menu'); F.answer(mn, 'item', 'inventory');
  assert.deepEqual(opts(mn, L).map(([k]) => k), ['label', 'icon', 'show', 'reset']); F.answer(mn, 'what', 'show');
  assert.deepEqual(F.openSpec(mn), { settings: { kind: 'list', list: 'menu', item: 'inventory', act: 'show', name: '' } });
  // a delete: the lists with a removal, the items that go (not «أخرى»)
  const dl = F.create('listDelete', {}); F.answer(dl, 'group', 'orders'); F.answer(dl, 'list', 'cancel'); assert.deepEqual(opts(dl, L).map(([k]) => k), ['العميل لغى']);
  F.answer(dl, 'item', 'العميل لغى'); assert.deepEqual(F.openSpec(dl), { settings: { kind: 'list', list: 'cancel', item: 'العميل لغى', act: 'del' } });
  // still loading: null (the step says «بنحمّل…»)
  assert.equal(opts(F.create('listAdd', {}), lists2({ lists: () => null })), null);
});

test('the AI: an addition by its kind (an assistant\'s name checked), a provider by its kind › tool › linked company (the model only by hand), the routing, an assistant\'s parts', () => {
  const L = lists2();
  const ag = F.create('aiAdd', {}); F.answer(ag, 'what', 'agent'); assert.equal(F.answer(ag, 'name', 'مساعد المنتجات', L), 'فيه مساعد بالاسم ده — اختار اسم تاني');
  F.answer(ag, 'name', 'مساعد الصور', L); assert.deepEqual(F.openSpec(ag), { settings: { kind: 'ai', act: 'add', what: 'agent', agent: '', tkind: '', name: 'مساعد الصور', title: '' } });
  const rl = F.create('aiAdd', {}); F.answer(rl, 'what', 'rule'); assert.deepEqual(opts(rl, L).map(([k]) => k), ['all', 'manager', 'buyer', 'a9']); // «كل المساعدين» + the live ones
  F.answer(rl, 'agent', 'buyer'); F.answer(rl, 'title', 'الحد اليومي'); assert.equal(F.FLOWS.aiAdd.popupOf(rl.values), '«قاعدة جديدة»');
  // a provider (the automatic choice on): the kinds, «النوع كله» or a tool, the linked companies only; no model asked
  const pv = F.create('ai', {}); F.answer(pv, 'what', 'provider'); assert.deepEqual(opts(pv, L).map(([k]) => k), ['text', 'voice', 'image', 'video']); F.answer(pv, 'section', 'text');
  assert.deepEqual(opts(pv, L).map(([k]) => k), ['__all', 'assistant', 'studio']); F.answer(pv, 'tool', 'studio');
  assert.deepEqual(opts(pv, L).map(([k, , n]) => k + ':' + n), ['__inherit:الأداة تمشي على اختيار النوع', 'claude:', 'gemini:دلوقتي']); // ChatGPT not linked
  F.answer(pv, 'company', 'claude'); const card = F.FLOWS.ai.steps.find((s) => s.key === 'model'); assert.deepEqual(card.options(pv.values, L), []);
  // by hand: the company's models
  const L2 = lists2({ providers: () => PROV2(false) }); const ph = F.create('ai', {}); F.answer(ph, 'what', 'provider'); F.answer(ph, 'section', 'text'); F.answer(ph, 'tool', '__all'); F.answer(ph, 'company', 'gemini');
  assert.deepEqual(opts(ph, L2).map(([k]) => k), ['gemini-3-pro', 'gemini-2.5-flash']); F.answer(ph, 'model', 'gemini-3-pro');
  assert.equal(F.openSpec(ph).settings.model, 'gemini-3-pro');
  // 2026-12-23-ai-models-live.md decision 11: the images (and the video) end on their tab's link — no tool, company or model asked; a page
  // whose list still carries the images offers them once
  const im = F.create('ai', {}); F.answer(im, 'what', 'provider'); F.answer(im, 'section', 'image');
  assert.equal(F.current(im), null, 'nothing more asked'); assert.equal(F.FLOWS.ai.popupOf(im.values), 'لينك تاب «الصور»');
  const old = lists2({ providers: () => ({ auto: true, kinds: [{ k: 'image', label: 'الصور', cur: 'magnific', tools: [], companies: [], models: () => [] }].concat(PROV2(true).kinds) }) });
  const pk = F.create('ai', {}); F.answer(pk, 'what', 'provider'); assert.deepEqual(opts(pk, old).map(([k]) => k), ['text', 'voice', 'image', 'video']);
  // the routing: the switch and a command's level (not its level now)
  const rt = F.create('ai', {}); F.answer(rt, 'what', 'routing'); assert.deepEqual(opts(rt, L).map(([k]) => k), ['mode', 'tier']); F.answer(rt, 'route', 'tier');
  assert.equal(F.current(rt).kind, 'select'); F.answer(rt, 'cmd', 'assistant'); assert.deepEqual(opts(rt, L).map(([k]) => k), ['heavy']);
  // an assistant: its parts (an archived one «رجّعه»), the keeping by the lengths it is not now
  const ae = F.create('ai', {}); F.answer(ae, 'what', 'agent'); assert.deepEqual(opts(ae, L).map(([k]) => k), ['manager', 'buyer', 'a9', 'a8']); F.answer(ae, 'agent', 'a8');
  assert.ok(opts(ae, L).some(([k]) => k === 'restore')); F.answer(ae, 'agent', 'a9'); assert.ok(!opts(ae, L).some(([k]) => k === 'restore'));
  F.answer(ae, 'part', 'keep'); assert.deepEqual(opts(ae, L).map(([k]) => k), ['24', '168']); F.answer(ae, 'keep', '168'); assert.equal(F.FLOWS.ai.popupOf(ae.values), 'تأكيد المدة');
  // the delete: the added assistants only
  const ad = F.create('aiDelete', {}); F.answer(ad, 'what', 'agent'); assert.deepEqual(opts(ad, L).map(([k]) => k), ['a9']);
});

test('a quick action: the page, its name checked, the visibility the member has; the ones the member can edit, their stop / start; the delete', () => {
  const L = lists2();
  const qa = F.create('quickAdd', {}); assert.deepEqual(opts(qa, L).map(([k]) => k), ['orders', 'vendors']); F.answer(qa, 'page', 'orders');
  assert.equal(F.answer(qa, 'name', 'أوردرات النهارده', L), 'فيه إجراء بالاسم ده — اختار اسم تاني'); F.answer(qa, 'name', 'المكتملة', L);
  assert.equal(F.current(qa).key, 'scope'); F.answer(qa, 'scope', 'me'); assert.deepEqual(F.openSpec(qa), { quick: { act: 'add', page: 'orders', name: 'المكتملة', scope: 'me' } });
  const ed = F.create('quick', {}); assert.deepEqual(opts(ed, L).map(([k]) => k), ['q1']); // not the team's one the member cannot edit
  F.answer(ed, 'item', 'q1'); assert.deepEqual(opts(ed, L).map(([k, l]) => k + ':' + l), ['edit:التفاصيل', 'toggle:إيقاف']); F.answer(ed, 'what', 'toggle');
  assert.deepEqual(F.openSpec(ed), { quick: { act: 'toggle', id: 'q1' } }); assert.equal(F.FLOWS.quick.popupOf(ed.values), 'تأكيد الإيقاف / التفعيل');
  const dl = F.create('quickDelete', {}); F.answer(dl, 'item', 'q1'); assert.deepEqual(F.openSpec(dl), { quick: { act: 'del', id: 'q1' } });
});

// ---- phase 3 (2026-11-29-settings-chat.md decisions 13–19): «إعداد» — the rest of the settings
const SET3 = [
  { id: 'general', name: 'عام', adds: [], dels: [], fields: [{ k: 'week', label: 'بداية الأسبوع', kind: 'choice', cur: 'السبت', opts: [['السبت', 'السبت'], ['الأحد', 'الأحد'], ['الاتنين', 'الاتنين']] },
    { k: 'company', label: 'اسم الشركة', kind: 'text', cur: 'إبتكر', opts: null }] },
  { id: 'hr', name: 'الموارد البشرية', adds: [['holiday', 'عطلة'], ['leaveType', 'نوع إجازة'], ['schedule', 'وقت عمل مخصص']], dels: [['holiday', 'عطلة'], ['schedule', 'وقت عمل مخصص']],
    fields: [{ k: 'payDay', label: 'يوم الصرف', kind: 'num', cur: '28', opts: null }, { k: 'workDays', label: 'أيام الشغل', kind: 'multi', cur: 'السبت · الأحد', opts: null },
      { k: '@schedule', label: 'وقت عمل مخصص', kind: 'item', cur: '', opts: null }, { k: '@evalRules', label: 'قواعد التقييم والبونص', kind: 'page', cur: '', opts: null }] },
  { id: 'inventory', name: 'المخزن', adds: [], dels: [], fields: [{ k: 'firstWarehouse', label: 'السحب التلقائي', kind: 'switch', cur: 'مقفول', opts: [['on', 'تشغيل'], ['off', 'إيقاف']] }] },
  { id: 'data', name: 'البيانات', adds: [], dels: [['wipe', 'امسح كل حاجة']], fields: [{ k: '@export', label: 'تصدير', kind: 'group', cur: '', opts: null }, { k: '@full', label: 'النسخة الكاملة', kind: 'act', cur: '', opts: null }] }];
const set3 = (o) => Object.assign({ settings: () => SET3, settingItems: (what) => (what === 'holiday' ? [['h1', 'شم النسيم', '13 أبريل']] : what === 'schedule' ? [['role:r1', 'دور العمليات', '']] : []),
  dataGroups: () => [['orders', 'الأوردرات والأوردرات الفرعية', ''], ['orderEdit', 'الأوردرات — التأكيد والعربون والتعليق', '']],
  settingCheck: (sec, k, v) => (k === 'payDay' && !(Number(v) >= 1 && Number(v) <= 31) ? 'يوم الصرف لازم يكون رقم من 1 لـ 31' : '') }, o || {});
const d3 = (t) => F.detect(t, { kinds: KINDS });
// the said values wait in `want` for their step (the card picks them when it draws — the e2e drives that); here each step is answered
const run3 = (det, L) => { const st = F.create(det.id, det.pre); const w = Object.assign({}, st.want); st.want = {};
  for (let s = F.current(st); s && w[s.key] != null; s = F.current(st)) { const v = w[s.key]; delete w[s.key]; const list = s.options ? s.options(st.values, L) : null;
    const hit = list ? list.find((x) => String(x[0]) === String(v)) || list.find((x) => String(x[1]).includes(String(v))) : null;
    const e = F.answer(st, s.key, hit ? hit[0] : v, L); if (e) { st.err = e; break; } }
  return st; };

test('detect (phase 3): a setting by its name and its value, an item of a settings list, the data — and not another element\'s, a read or a name in a sentence', () => {
  assert.deepEqual(d3('خلي يوم الصرف 25'), { id: 'setting', pre: { sec: 'hr', want: { field: 'num|payDay', text: '25' } } });
  assert.deepEqual(d3('بداية الأسبوع الأحد'), { id: 'setting', pre: { sec: 'general', want: { field: 'choice|week', value: 'الأحد' } } });
  assert.deepEqual(d3('خلي الوقت 24 ساعة'), { id: 'setting', pre: { sec: 'general', want: { field: 'choice|clock', value: '24' } } });
  assert.deepEqual(d3('شغل السحب التلقائي'), { id: 'setting', pre: { sec: 'inventory', want: { field: 'switch|firstWarehouse', value: 'on' } } });
  assert.deepEqual(d3('اقفل الدخول بعد 5 محاولات'), { id: 'setting', pre: { sec: 'security', want: { field: 'choice|lockAttempts', value: '5' } } });
  assert.deepEqual(d3('غير اسم الشركة لـ إبتكر كلوب'), { id: 'setting', pre: { sec: 'general', want: { field: 'text|company', text: 'إبتكر كلوب' } } });
  assert.deepEqual(d3('غير مدة التصنيع الافتراضية ل 10'), { id: 'setting', pre: { sec: 'makers', want: { field: 'choice|delay.lead', value: '10' } } });
  assert.deepEqual(d3('غير اللوجو'), { id: 'setting', pre: { sec: 'brand', want: { field: 'page|@logo' } } });
  assert.deepEqual(d3('ضيف عطلة شم النسيم'), { id: 'settingAdd', pre: { sec: 'hr', what: 'holiday', name: 'شم النسيم' } });
  assert.deepEqual(d3('امسح عطلة شم النسيم'), { id: 'settingDelete', pre: { sec: 'hr', what: 'holiday', want: { item: 'شم النسيم' } } });
  assert.deepEqual(d3('ضيف قاعدة عربون للأوردرات الكبيرة'), { id: 'settingAdd', pre: { sec: 'makers', what: 'deposit', name: 'الأوردرات الكبيرة' } }); // not a maker's «عربون»
  assert.deepEqual(d3('ارفع السجل التجاري'), { id: 'settingAdd', pre: { sec: 'docs', what: 'doc', name: 'السجل التجاري' } });
  assert.deepEqual(d3('صدر الأوردرات'), { id: 'setting', pre: { sec: 'data', want: { field: 'group|@export', group: 'orders' } } });
  assert.deepEqual(d3('امسح كل البيانات'), { id: 'settingDelete', pre: { sec: 'data', what: 'wipe' } });
  assert.deepEqual(d3('فك القفل عن أحمد'), { id: 'setting', pre: { sec: 'security', want: { field: 'item|@unlock', item: 'أحمد' } } });
  // not this: a read, a name in a sentence, another element's, the earlier phases' own
  assert.equal(d3('يوم الصرف كام'), null); assert.equal(d3('اسم الشركة'), null); assert.equal(d3('ابعت للعميل اسم الشركة'), null);
  assert.equal(d3('غير حالة الاوردر لمكتمل').id, 'order'); assert.equal(d3('ضيف سبب الغاء').id, 'listAdd'); assert.equal(d3('امسح تنبيه الأوردرات المتأخرة').id, 'alertDelete');
  assert.equal(d3('ضيف قاعدة للميديا باير').id, 'aiAdd');
});

test('a setting: its section, the setting (its value now as the hint, «kind|key»), its value by its kind — checked as the popup checks it; an item, a data sheet; the popup per kind', () => {
  const L = set3();
  const st = run3(d3('خلي يوم الصرف 25'), L); assert.equal(st.values.sec, 'hr'); assert.equal(st.values.field, 'num|payDay'); assert.equal(st.values.text, '25'); assert.equal(F.current(st, L), null);
  assert.deepEqual(F.openSpec(st), { settings: { kind: 'setting', act: 'edit', sec: 'hr', field: 'num|payDay', item: '', group: '', value: '25' } });
  assert.equal(F.FLOWS.setting.popupOf(st.values), 'بوب أب الإعداد');
  const bad = run3({ id: 'setting', pre: { sec: 'hr', want: { field: 'num|payDay', text: '40' } } }, L); assert.equal(bad.err, 'يوم الصرف لازم يكون رقم من 1 لـ 31'); // the popup's own check
  const fs = F.FLOWS.setting.steps.find((s) => s.key === 'field').options({ sec: 'hr' }, L); assert.deepEqual(fs[0], ['num|payDay', 'يوم الصرف', 'دلوقتي: 28']);
  assert.deepEqual(fs.find((x) => x[0] === 'page|@evalRules'), ['page|@evalRules', 'قواعد التقييم والبونص', 'لينك الصفحة']);
  const wk = run3(d3('بداية الأسبوع الأحد'), L); assert.equal(wk.values.value, 'الأحد');
  const vs = F.FLOWS.setting.steps.find((s) => s.key === 'value').options(wk.values, L); assert.deepEqual(vs.find((x) => x[0] === 'السبت'), ['السبت', 'السبت', 'دلوقتي']);
  const sw = run3(d3('شغل السحب التلقائي'), L); assert.equal(sw.values.value, 'on'); assert.equal(F.current(sw, L), null);
  const it = run3({ id: 'setting', pre: { sec: 'hr', want: { field: 'item|@schedule' } } }, L); assert.equal(F.current(it, L).key, 'item');
  const ex = run3(d3('صدر الأوردرات'), L); assert.equal(ex.values.group, 'orders'); assert.equal(F.FLOWS.setting.popupOf(ex.values), 'بوب أب «البيانات»');
  const pg = run3(d3('غير اللوجو'), L); assert.equal(F.current(pg, L), null); assert.equal(F.FLOWS.setting.popupOf(pg.values), 'لينك صفحته');
  // a section with nothing to add is not offered for an add; the delete's «امسح كل حاجة» has no item
  assert.deepEqual(F.FLOWS.settingAdd.steps[0].options({}, L).map((x) => x[0]), ['hr']);
  const wipe = run3(d3('امسح كل البيانات'), L); assert.equal(F.current(wipe, L), null); assert.equal(F.FLOWS.settingDelete.popupOf(wipe.values), '«امسح كل حاجة» بتاع منطقة الخطر');
  const hol = run3(d3('امسح عطلة شم النسيم'), L); assert.equal(hol.values.item, 'h1');
  assert.equal(F.FLOWS.settingAdd.popupOf({ what: 'holiday' }), '«إضافة عطلة»');
  assert.equal(F.FLOWS.setting.steps[0].options({}, set3({ settings: () => null })), null); // still loading: «بنحمّل الإعدادات…»
});

test('the settings the words name are block 17\'s SETF fields — and every SETF label and choice is its page\'s', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('../../app/js/blocks/17-page-settings.js', import.meta.url), 'utf8');
  const a = src.indexOf('  function SETF() {'); const b = src.indexOf('  // what the chat adds and deletes in a section'); assert.ok(a > 0 && b > a, 'SETF is in block 17');
  const setf = src.slice(a, b); const page = src.slice(0, src.indexOf('// ---------- phase 3 (2026-11-29-settings-chat.md')) + src.slice(b);
  // the words' targets (F.SET_SAID): each a SETF key of its section (the '@' ones by name in SETF)
  const invDays = src.slice(src.indexOf('const INV_DAYS = '), src.indexOf('const INV_DAYS = ') + 400);
  for (const [sec, fk] of F.SET_SAID) { const k = fk.slice(fk.indexOf('|') + 1);
    assert.ok(setf.includes("'" + k + "'") || (sec === 'inventory' && invDays.includes("['" + k + "'")), sec + '.' + k); }
  // the labels of the plain kinds are written on their page; a choice's list = the page's (pick / U.Select) where the page has one
  const labels = [...setf.matchAll(/(?:txt|ch|sw)\('(\w+)', \w, '([\w.]+)', '([^']+)'|(?:pch|psw|ptx|hsw)\('(\w+)', '([^']+)'/g)].map((m) => m[3] || m[5]);
  assert.ok(labels.length > 40, 'the plain fields: ' + labels.length);
  for (const l of labels) assert.ok(page.includes("'" + l + "'"), 'on its page: ' + l);
  const picks = new Map([...page.matchAll(/pick\(\w+, '(\w+)', '[\w-]+', '([^']+)', (\[[^\]]+\])/g)].map((m) => [m[1] + '|' + m[2], m[3]]));
  for (const m of setf.matchAll(/(?:ch\('\w+', \w, '(\w+)', '([^']+)', sv\((\[[^\]]+\])\))|(?:pch\('(\w+)', '([^']+)', (\[[^\]]+\]))/g)) {
    const key = (m[1] || m[4]) + '|' + (m[2] || m[5]); const list = m[3] || m[6]; if (!picks.has(key)) continue;
    assert.equal(list, picks.get(key), 'the choices of ' + key);
  }
});

// «أسعار المنافسين» (2026-12-01-price-scan.md — Safwat 28 Nov): the ops assistant's read — the products picked as in «تعديل منتج» (10
// at most; Safwat 3 Dec: a sheet of SKUs too — «قايمة منتجات» alone), then the search by the member's press. A read: no request of the
// specialties, nothing the words of an edit start
test('priceScan: a read flow — one step (the products, capped, a list sheet only), its own words, and the picked products as its spec', () => {
  const def = F.FLOWS.priceScan; const step = def.steps[0];
  assert.equal(def.read, true); assert.deepEqual([def.steps.length, step.kind, step.max, step.sheet], [1, 'products', 10, 'list']);
  assert.ok(def.intro && def.endText && def.openedText && def.btn === 'دوّر على الأسعار' && def.btnAgain === 'دوّر تاني');
  const s = F.create('priceScan', { q: 'IBT-MAC-0999' });
  assert.equal(s.q, 'IBT-MAC-0999', 'the product said is searched at once'); assert.equal(F.current(s).key, 'product');
  const a = { id: 9001, name: 'Cushion', sku: 'IBTA4040', img: '' }; const b = { id: 9002, name: 'Macrame Curtain', sku: 'IBTAMC', img: '' };
  assert.equal(F.answer(s, 'product', { items: [a, b] }), ''); assert.equal(F.current(s), null);
  assert.equal(F.shown(s, step, {}), 'منتجين: Cushion، Macrame Curtain');
  assert.deepEqual(F.openSpec(s), { priceScan: { items: [a, b] } });
  // the words of an edit never start it, and nothing in detect does (the page asks IBPriceScan itself)
  for (const t of ['أسعار المنافسين', 'جوجل لينس', 'سعّرلي المنتجات دي']) assert.equal(d(t), null, t);
  assert.equal(d('عدّل سعر المنتج Cushion').id, 'productEdit');
});

test('a shipment\'s stage (task 8): said with or without the order, the manual shipments to pick, the new stage, the «التتبع» tab\'s popup filled', () => {
  assert.deepEqual(d('غير مرحلة شحنة الأوردر IB-184265'), { id: 'shipStage', pre: { order: '184265' } });
  assert.deepEqual(d('عدل مرحلة الشحنة'), { id: 'shipStage', pre: {} });
  assert.deepEqual(d('عدل الاوردر 1234'), { id: 'order', pre: { order: '1234' } }, 'an order with no shipment word stays the order\'s');
  assert.equal(d('كام شحنة واقفة؟'), null, 'a number asked is a read, not a flow');
  const L = { ships: () => [{ order: '501', stage: 'waiting', customer: 'هدى', stageName: 'مستني المندوب' }], shipStageName: (k) => ({ out: 'خرجت للتوصيل', delivered: 'اتسلّمت' }[k] || k) };
  const s = F.create('shipStage', {}); assert.equal(F.current(s).key, 'order');
  assert.deepEqual(F.FLOWS.shipStage.steps[0].options({}, L), [['501', 'IB-501', 'هدى · مستني المندوب']]);
  assert.equal(F.FLOWS.shipStage.steps[0].options({}, { ships: () => null }), null, 'still loading');
  assert.equal(F.answer(s, 'order', '501'), ''); assert.equal(F.current(s).key, 'stage');
  const st = F.FLOWS.shipStage.steps[1].options(s.values, L); assert.ok(!st.some((x) => x[0] === 'waiting'), 'its stage now is not offered'); assert.ok(st.some((x) => x[0] === 'out' && x[1] === 'خرجت للتوصيل'));
  assert.equal(F.answer(s, 'stage', 'delivered'), ''); assert.equal(F.current(s).key, 'note'); F.skip(s, 'note');
  assert.deepEqual(F.openSpec(s), { shipStage: { order: '501', stage: 'delivered', note: '' } });
  assert.deepEqual(F.SHIP_STAGES.length, 12);
});
