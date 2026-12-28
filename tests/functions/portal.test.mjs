import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DONE_STATUSES, LOCK_TRIES, TOKEN_TTL_S, ageDays, bankNote, deliveryState, canPrint, canUndo, designReady, loginInput, makerDesigns, makerLedger, makerLines, maskTail, maskedBank, passwordIssues, readyToShip, resetEmail, resetLink, resetTokenOk, startRefusal, tokenClaims, cairoDay, ordersFrom } from '../../supabase/functions/_shared/portal.js';
// the maker portal (phase 13 T4): the pure rules of the Edge Function portal

const NOW = '2026-11-09T12:00:00Z';

test('passwordIssues: block 06\'s four rules in the same words, plus the 128 cap', () => {
  assert.deepEqual(passwordIssues('Bian2026'), []);
  assert.deepEqual(passwordIssues('short1'), ['8 حروف على الأقل']);
  assert.deepEqual(passwordIssues('12345678'), ['حرف إنجليزي']);
  assert.deepEqual(passwordIssues('abcdefgh'), ['رقم']);
  assert.deepEqual(passwordIssues('abcd efg1'), ['من غير مسافات']);
  assert.deepEqual(passwordIssues('abcd efg1'), ['من غير مسافات'], 'U+00A0 is a space too');
  assert.deepEqual(passwordIssues('a1' + 'x'.repeat(127)), ['أقصى طول 128 حرف']);
  assert.equal(LOCK_TRIES, 5);
});

test('loginInput: the user trimmed and lower-cased, the password as typed; a missing or absurd part', () => {
  assert.deepEqual(loginInput({ user: '  Bian.EG ', password: 'Bian2026' }), { user: 'bian.eg', password: 'Bian2026' });
  assert.deepEqual(loginInput({ user: '', password: 'x' }), { error: 'bad_request', field: 'user' });
  assert.deepEqual(loginInput({ user: 'a'.repeat(161), password: 'x' }), { error: 'bad_request', field: 'user' });
  assert.deepEqual(loginInput({ user: 'bian.eg' }), { error: 'bad_request', field: 'password' });
  assert.deepEqual(loginInput({ user: 'bian.eg', password: 'x'.repeat(129) }), { error: 'bad_request', field: 'password' });
  assert.deepEqual(loginInput(null), { error: 'bad_request', field: 'user' });
});

test('ageDays + deliveryState: block 29\'s rule on the order\'s age — late past 11 days, at risk from 9 to 11, a closed line never late', () => {
  assert.equal(ageDays('2026-11-01T10:00:00Z', NOW), 8); assert.equal(ageDays('2026-11-09T13:00:00Z', NOW), 0); assert.equal(ageDays('bad', NOW), 0);
  assert.equal(deliveryState(8, true), 'ok'); assert.equal(deliveryState(9, true), 'risk'); assert.equal(deliveryState(11, true), 'risk'); assert.equal(deliveryState(12, true), 'late');
  assert.equal(deliveryState(30, false), 'ok');
  assert.deepEqual(DONE_STATUSES, ['مكتمل', 'ملغي', 'استرجاع', 'فشل']);
});

test('makerLines: his lines with their order and sub-order — open while the order runs and the sub-order is processing / pending / on-hold; removed lines and deleted orders left out; newest first; no customer field', () => {
  const orders = [
    { id: 181668, number: '181668', status: 'جاري التنفيذ', confirm: 'مؤكد بدون عربون', confirm_at: '2026-11-01', placed_at: '2026-10-28T10:00:00Z', customer_name: 'سلوى', customer_phone: '0120' },
    { id: 180686, number: '180686', status: 'مكتمل', placed_at: '2026-10-20T10:00:00Z' },
    { id: 170000, number: '170000', status: 'جاري التنفيذ', placed_at: '2026-10-25T10:00:00Z', deleted_at: '2026-11-01T00:00:00Z' },
  ];
  const subs = [{ id: 1, order_id: 181668, woo_order_id: 181669, woo_status: 'processing' }, { id: 2, order_id: 180686, woo_order_id: 180687, woo_status: 'completed' }];
  const items = [
    { id: 11, order_id: 181668, sub_order_id: 1, product_id: 901, name: 'Cushion', qty: 2, total: 700, status: 'قيد التنفيذ', expected_at: '2026-11-01' },
    { id: 12, order_id: 181668, sub_order_id: 1, name: 'Removed', qty: 1, total: 100, status: '', removed: true },
    { id: 13, order_id: 180686, sub_order_id: 2, name: 'Vase', qty: 1, total: 300, status: 'تم الشحن للعميل' },
    { id: 14, order_id: 170000, sub_order_id: null, name: 'Gone', qty: 1, total: 50, status: '' },
    { id: 15, order_id: 999999, sub_order_id: null, name: 'Orphan', qty: 1, total: 50, status: '' },
  ];
  // from the order's confirmation (8 days — the owner 15 Nov: not the notify date) against the making days — the maker's 10 → at risk
  // (the last 3); the product's 7 → late
  const rows = makerLines({ items, orders, subs, now: NOW, makerLead: 10 });
  assert.deepEqual(rows, [
    { id: 11, pid: 901, order: '181668', n: '181669', prod: 'Cushion', qty: 2, total: 700, special: null, specialFiles: [], note: '', noteFiles: [], confirmed: true, ss: 'قيد التنفيذ', exp: '2026-11-01', open: true, status: 'جاري التنفيذ', delivery: 'risk', age: 12, days: 8, lead: 10, placed: '2026-10-28' },
    { id: 13, pid: null, order: '180686', n: '180687', prod: 'Vase', qty: 1, total: 300, special: null, specialFiles: [], note: '', noteFiles: [], confirmed: false, ss: 'تم الشحن للعميل', exp: null, open: false, status: 'مكتمل', delivery: 'ok', age: 20, days: null, lead: 10, placed: '2026-10-20' },
  ]);
  assert.equal(makerLines({ items, orders, subs, now: NOW, makerLead: 10, leads: new Map([['901', 7]]) })[0].delivery, 'late', 'the product\'s own days win');
  assert.equal(makerLines({ items: [{ id: 1, order_id: 5, name: 'x' }], orders: [{ id: 5, status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-09-01T10:00:00Z' }], subs: [], now: NOW })[0].delivery, 'ok', 'no notify date, not confirmed: no delay');
  assert.equal(makerLines({ items: [{ id: 1, order_id: 5, name: 'x', expected_at: '2026-11-01' }], orders: [{ id: 5, status: 'جاري التنفيذ', confirm: 'غير مؤكد', placed_at: '2026-09-01T10:00:00Z' }], subs: [], now: NOW })[0].delivery, 'ok', 'a notify date without a confirmation: no delay (start «تاريخ التأكيد»)');
  // 0245: a special request (its price = the line's value) and the note with its pictures (paths here — the function signs them)
  const sp = makerLines({ items: [{ id: 1, order_id: 5, name: 'x', total: 500, special_total: 650, special: { size: '200×300', color: 'بيج', price: 650, files: ['5/1/a.jpg'], by: 'u' }, comment: 'لون فاتح', note_files: ['5/1/b.png'] }], orders: [{ id: 5, status: 'جاري التنفيذ', placed_at: '2026-11-08T10:00:00Z' }], subs: [], now: NOW })[0];
  assert.deepEqual([sp.total, sp.special, sp.specialFiles, sp.note, sp.noteFiles], [650, { size: '200×300', color: 'بيج', price: 650 }, ['5/1/a.jpg'], 'لون فاتح', ['5/1/b.png']]);
  assert.ok(!JSON.stringify(rows).includes('سلوى') && !JSON.stringify(rows).includes('0120'), 'no customer data');
  assert.equal(makerLines({ items: [{ id: 1, order_id: 5, name: 'x' }], orders: [{ id: 5, status: 'جاري التنفيذ', placed_at: '2026-11-08T10:00:00Z' }], subs: [], now: NOW })[0].open, true, 'no sub-order: open while the order runs');
});

test('makerLedger (0078): Dokan\'s balance − the open «سحب» (عربون / مواصلات / أخرى) + the «إيداع» corrections − the carry; voided and settled moves skipped; the status words', () => {
  const l = makerLedger({ balance: 5000, carry: 120, moves: [
    { direction: 'withdraw', kind: 'عربون', amount: 1000 }, { direction: 'withdraw', kind: 'مواصلات', amount: 150.5 },
    { direction: 'deposit', kind: 'أخرى', kind_name: 'فرق مقاس', amount: 200 }, { direction: 'withdraw', kind: 'أخرى', kind_name: 'خامات', amount: 50 },
    { direction: 'withdraw', kind: 'عربون', amount: 9999, voided_at: '2026-11-01T00:00:00Z' }, { direction: 'withdraw', kind: 'عربون', amount: 4000, settled_by: 900 },
  ] });
  assert.deepEqual(l, { dokan: 5000, deposits: 1000, transport: 150.5, other: 150, carry: 120, net: 3879.5, status: 'ليك' });
  assert.equal(makerLedger({ balance: 0, moves: [{ direction: 'withdraw', kind: 'عربون', amount: 10 }] }).status, 'عليك');
  assert.equal(makerLedger({ balance: null, moves: [] }).status, 'متصفّي');
});

test('maskTail / maskedBank: the last 4 digits only; the method and the holder stay', () => {
  assert.equal(maskTail('EG380019000500000000263180002'), '•••• •••• •••• 0002'); assert.equal(maskTail('01000000000'), '•••• •••• •••• 0000'); assert.equal(maskTail('1234'), '•••• 1234'); assert.equal(maskTail(''), null);
  assert.deepEqual(maskedBank({ method: 'bank', holder: 'Bian Egypt', bank_name: 'NBE', iban: 'EG380019000500000000263180002', account_number: '12345678901', wallet: null }),
    { method: 'bank', holder: 'Bian Egypt', bankName: 'NBE', iban: '•••• •••• •••• 0002', account: '•••• •••• •••• 8901', wallet: null });
  assert.equal(maskedBank(null), null);
  assert.equal(bankNote(' غيّرت  <البنك>\u0000 '), 'غيّرت البنك');
});

test('resetLink / resetEmail / tokenClaims: the token in the hash, the e-mail without username or password, a 12-hour token', () => {
  const tok = 'a'.repeat(64);
  assert.equal(resetLink('', tok), 'https://operation-system.ibtekr.club/portal/#portal-reset/' + tok);
  assert.equal(resetLink('https://x.test/p.html#old', tok), 'https://x.test/p.html#portal-reset/' + tok);
  const m = resetEmail('بيان', 'https://x/#portal-reset/' + tok);
  assert.ok(m.subject.includes('بوابة المبتكر') && m.body.includes('أهلاً بيان') && m.body.includes(tok) && m.body.includes('30 دقيقة'));
  assert.ok(!m.body.includes('bian.eg'));
  assert.deepEqual(tokenClaims('v1', 'first', 1000.7), { sub: 'v1', scope: 'first', iat: 1000, exp: 1000 + TOKEN_TTL_S });
  assert.equal(tokenClaims('v1', 'anything', 1).scope, 'full');
  assert.equal(resetTokenOk(tok), true); assert.equal(resetTokenOk('zz'), false);
});

// ---------------------------------------------------------------- the portal v2: requests (docs/superpowers/plans/2026-12-23-maker-portal-v2.md)
import { REQ_KINDS, picOf, productsView, requestInput, requestNote, requestView } from '../../supabase/functions/_shared/portal.js';
const prods = new Map([[11, { name: 'كومودينو', price: 1000, stock: null }], [12, { name: 'ترابيزة', price: 2500, stock: 3 }]]);
const ctx = { products: prods, lead: 7, cap: 20, delivery: { cairo: 50, other: 80 }, available: 3000, pendingWithdraw: false, pics: 2 };

test('requestInput: the nine kinds, a stranger kind refused', () => {
  assert.equal(REQ_KINDS.length, 9);
  assert.deepEqual(requestInput('hack', {}, ctx), { error: 'bad_request', field: 'kind' });
});

test('requestInput price: own products only, a new price, a reason', () => {
  const ok = requestInput('price', { items: [{ id: 11, to: '1,100' }], reason: 'cost' }, ctx);
  assert.equal(ok.kind, 'price'); assert.deepEqual(ok.details.items, [{ id: 11, name: 'كومودينو', from: 1000, to: 1100 }]);
  assert.match(ok.summary, /كومودينو — من 1,000 لـ 1,100/);
  assert.equal(requestInput('price', { items: [{ id: 99, to: 5 }], reason: 'cost' }, ctx).field, 'items', 'not his product');
  assert.equal(requestInput('price', { items: [{ id: 11, to: 1000 }], reason: 'cost' }, ctx).error, 'same');
  assert.equal(requestInput('price', { items: [{ id: 11, to: 0 }], reason: 'cost' }, ctx).field, 'to');
  assert.equal(requestInput('price', { items: [{ id: 11, to: 900 }], reason: 'other' }, ctx).field, 'reasonTxt');
  assert.equal(requestInput('price', { items: [{ id: 11, to: 900 }, { id: 11, to: 950 }], reason: 'fix' }, ctx).field, 'items', 'twice');
});

test('requestInput stock: on order / out / a number, something must change', () => {
  const ok = requestInput('stock', { items: [{ id: 11, to: 5 }, { id: 12, to: 3 }] }, ctx);
  assert.deepEqual(ok.details.items, [{ id: 11, name: 'كومودينو', from: null, to: 5 }]);
  assert.equal(requestInput('stock', { items: [{ id: 12, to: 3 }] }, ctx).error, 'same');
  assert.equal(requestInput('stock', { items: [{ id: 12, to: 1000 }] }, ctx).field, 'to');
  assert.equal(requestInput('stock', { items: [{ id: 12, to: null }] }, ctx).details.items[0].to, null);
});

test('requestInput lead / capacity / delivery', () => {
  assert.equal(requestInput('lead', { days: 10 }, ctx).details.to, 10);
  assert.equal(requestInput('lead', { days: 7 }, ctx).error, 'same');
  assert.equal(requestInput('lead', { days: 2 }, ctx).field, 'days');
  assert.equal(requestInput('capacity', { n: 30, per: 'month' }, ctx).details.per, 'month');
  assert.equal(requestInput('capacity', { n: 30, per: 'year' }, ctx).field, 'per');
  assert.equal(requestInput('delivery', { cairo: 50, other: 80 }, ctx).error, 'same');
  assert.deepEqual(requestInput('delivery', { cairo: 60, other: 90, scope: 'sel', ids: [12] }, ctx).details.ids, [12]);
  assert.equal(requestInput('delivery', { cairo: 60, other: 90, scope: 'sel', ids: [99] }, ctx).field, 'ids');
});

test('requestInput withdraw: 500 at least, up to the balance, one at a time', () => {
  assert.equal(requestInput('withdraw', { amount: 1500 }, ctx).details.amount, 1500);
  assert.equal(requestInput('withdraw', { amount: 400 }, ctx).error, 'min');
  assert.equal(requestInput('withdraw', { amount: 4000 }, ctx).error, 'over');
  assert.equal(requestInput('withdraw', { amount: 1000 }, { ...ctx, pendingWithdraw: true }).error, 'pending');
});

test('requestInput bank / other: a note only, never an account number', () => {
  assert.deepEqual(requestInput('bank', { note: 'غيّرت البنك' }, ctx).details, { note: 'غيّرت البنك' });
  assert.equal(requestInput('bank', { note: 'الحساب 1234 5678 9012' }, ctx).field, 'note');
  assert.equal(requestInput('other', { text: 'قصير' }, ctx).field, 'text');
  assert.equal(requestInput('other', { subject: 'صور', text: 'عايز أغيّر صور المنتج' }, ctx).summary, 'صور — عايز أغيّر صور المنتج');
});

test('requestInput newprod: a name, a category, variants each with a picture and a price', () => {
  const ok = requestInput('newprod', { products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ color: 'أسود', price: 900, pic: 0 }, { color: 'بيج', price: 950, pic: 1 }] }] }, ctx);
  assert.equal(ok.details.products[0].vars.length, 2); assert.match(ok.summary, /منتج واحد جديد — كرسي/);
  assert.equal(requestInput('newprod', { products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ price: 900, pic: 0 }] }] }, ctx).field, 'cs');
  assert.equal(requestInput('newprod', { products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ color: 'أسود', price: 900, pic: 5 }] }] }, ctx).field, 'pic');
  assert.equal(requestInput('newprod', { products: [{ name: 'كرسي', cat: 'أثاث', vars: [{ color: 'أسود', price: 9, pic: 0 }, { color: 'أسود', price: 9, pic: 1 }] }] }, ctx).error, 'dup');
  assert.equal(requestInput('newprod', { products: [] }, ctx).field, 'products');
});

test('picOf: the bytes decide (PNG / JPEG / WebP), anything else or too big is refused', () => {
  const pngOf = (w, h) => { const b = Buffer.alloc(40); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(b); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
  const png = 'data:image/png;base64,' + pngOf(800, 600).toString('base64');
  assert.equal(picOf(png).ext, 'png');
  assert.equal(picOf('data:image/png;base64,' + pngOf(10000, 10000).toString('base64')), null, 'a 100-megapixel canvas in a small file');
  assert.equal(picOf('data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]).toString('base64')), null, 'no size in the header');
  const fake = 'data:image/png;base64,' + Buffer.from('<svg>').toString('base64');
  assert.equal(picOf(fake), null);
  assert.equal(picOf('https://x/y.png'), null);
  const big = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(2 * 1024 * 1024)]).toString('base64');
  assert.equal(picOf(big), null);
});

test('productsView: the English rows only, the maker-ready stock by SKU; requestView has no team names', () => {
  const v = productsView([{ id: 1, sku: 'IBT1', name: 'A', lang: 'en', status: 'publish', price: '100' }, { id: 2, sku: 'IBT1', name: 'أ', lang: 'ar' }, { id: 3, name: 'B', status: 'trash' }], new Map([['IBT1', 4]]));
  assert.equal(v.length, 1); assert.equal(v[0].stock, 4); assert.equal(v[0].price, 100);
  const r = requestView({ id: '5', kind: 'lead', status: 'done', summary: 's', decided_by: 'uuid', details: { to: 9 } });
  assert.equal(r.id, 5); assert.equal('decided_by' in r, false);
});

test('longDigits (security review): spaced, dashed, Arabic or Persian digits and an IBAN are caught in every free text', async () => {
  const { longDigits } = await import('../../supabase/functions/_shared/portal.js');
  for (const t of ['1234 5678 9012', '١٢٣٤-٥٦٧٨-٩٠', '۱۲۳۴۵۶۷۸', 'EG38 0019 0005 0000 0000 2631 8000 2', '0100.123.4567', '1234|5678|9012', '１２３４５６７８', '12*34*56*78', '1234ـ5678', '12\u200b34\u200b56\u200b78']) assert.equal(longDigits(t), true, t);
  for (const t of ['عندي 3 منتجات بـ 1500', 'الطلب 181668', '']) assert.equal(longDigits(t), false, t);
  assert.equal(requestInput('other', { text: 'كلمني على 0100 123 4567 لو سمحت' }, ctx).field, 'text');
  assert.equal(requestInput('other', { subject: '12345678', text: 'عايز أغيّر صور المنتج' }, ctx).field, 'subject');
  assert.equal(requestInput('price', { items: [{ id: 11, to: 900 }], reason: 'other', reasonTxt: 'حوّل على 12345678901' }, ctx).field, 'reasonTxt');
});

test('picSize (security review): a JPEG with a marker illegal before the frame or a broken length fails closed; the browser copy is the same code', async () => {
  const { picSize, picSizeOk } = await import('../../supabase/functions/_shared/portal.js');
  const sof = (w, h) => [0xff, 0xc0, 0, 17, 8, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  const ok = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...Array(14).fill(0), ...sof(800, 600), 0, 0]);
  assert.deepEqual(picSize(ok), { w: 800, h: 600 }); assert.equal(picSizeOk(ok), true);
  const rst = Uint8Array.from([0xff, 0xd8, 0xff, 0xd0, ...sof(40000, 40000), ...sof(10, 10)]); // RST then a big SOF, a small decoy after
  assert.equal(picSize(rst), null); assert.equal(picSizeOk(rst), false);
  const shortLen = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, ...Array(30).fill(0)]);
  assert.equal(picSize(shortLen), null);
  // the browser's sizeOf is the same body as picSize (one rule on both sides)
  const fs = await import('node:fs');
  const body = (src, name) => src.slice(src.indexOf('function ' + name + '('), src.indexOf('\n  }\n', src.indexOf('function ' + name + '('))).replace(/\s+/g, ' ').replace(/\/\/[^;{}]*/g, '');
  const srv = fs.readFileSync(new URL('../../supabase/functions/_shared/portal.js', import.meta.url), 'utf8');
  const web = fs.readFileSync(new URL('../../app/js/pages/portal-sheet.js', import.meta.url), 'utf8');
  assert.match(web, /m === 0x00 \|\| m === 0x01 \|\| \(m >= 0xd0 && m <= 0xda\)/);
  assert.match(web, /const len = u16\(i \+ 2\); if \(len < 2\) return null;/);
  assert.ok(body(srv, 'picSize').length > 100 && body(web, 'sizeOf').length > 100);
});

test('ledgerView (portal v2 decision 8): Dokan shares + our moves, a transfer at what reached him, the running «الصافي», never a note', async () => {
  const { ledgerView } = await import('../../supabase/functions/_shared/portal.js');
  const statement = [{ type: 'opening_balance', balance: 1000 }, { type: 'dokan_orders', date: '2026-12-05 10:00:00', debit: 700, ref: 181669 },
    { type: 'dokan_withdraw', date: '2026-12-10 09:00:00', credit: 1500, ref: 501 }, { type: 'dokan_orders', date: '2027-01-02', debit: 99, ref: 1 }];
  const moves = [{ direction: 'withdraw', kind: 'عربون', amount: 200, on_date: '2026-11-20', settled_at: '2026-12-10' }, // open when the range starts
    { direction: 'withdraw', kind: 'مواصلات', amount: 150, on_date: '2026-12-06', order_id: 181668, note: 'سري' },
    { direction: 'withdraw', kind: 'تحصيل المبتكر', amount: 300, on_date: '2026-12-07' }, { direction: 'withdraw', kind: 'عربون', amount: 50, on_date: '2026-11-01', settled_at: '2026-11-30' },
    { direction: 'deposit', kind: 'أخرى', kind_name: 'تصحيح', amount: 20, on_date: '2026-12-08' }, { direction: 'withdraw', kind: 'عربون', amount: 9, on_date: '2026-12-09', voided_at: 'x' }];
  const v = ledgerView({ statement, moves, cashOf: new Map([[501, 1300]]), orderOf: new Map([[181669, '181668']]), from: '2026-12-01', to: '2026-12-31' });
  assert.equal(v.opening, 800, 'Dokan 1000 − the عربون still open (the settled one before the range is out)');
  assert.deepEqual(v.rows.map((r) => [r.kind, r.amount]), [['share', 700], ['transport', -150], ['external', -300], ['other', 20], ['payout', -1300]]);
  assert.equal(v.rows[0].order, '181668');
  assert.equal(v.rows[v.rows.length - 1].balance, -230, 'Dokan 1000 + 700 − 1500 = 200, less the open مواصلات + تحصيل (450), plus the correction 20');
  assert.ok(!JSON.stringify(v).includes('سري'), 'a move\'s note never goes out');
});

test('lineStatusOk (decision 11): «مؤكد» / «قيد التنفيذ» / «جاهز للشحن» ↔ the maker\'s two, nothing else', async () => {
  const { lineStatusOk } = await import('../../supabase/functions/_shared/portal.js');
  assert.equal(lineStatusOk('قيد التنفيذ', 'جاهز للشحن'), true);
  assert.equal(lineStatusOk('مؤكد', 'قيد التنفيذ'), true);
  assert.equal(lineStatusOk('جاهز للشحن', 'قيد التنفيذ'), true);
  assert.equal(lineStatusOk('جاهز للشحن من المبتكر للعميل', 'قيد التنفيذ'), false, 'the team routed it already');
  assert.equal(lineStatusOk('قيد التنفيذ', 'تم الشحن للعميل'), false);
  assert.equal(lineStatusOk('قيد التنفيذ', 'قيد التنفيذ'), false);
  // the pilot (Safwat 23 Dec — «مؤكد جديد»): a line nobody set yet starts on a confirmed order only
  for (const f of ['', null, undefined, 'غير مؤكد']) {
    assert.equal(lineStatusOk(f, 'قيد التنفيذ', true), true, 'confirmed: ' + f);
    assert.equal(lineStatusOk(f, 'جاهز للشحن', true), true, 'confirmed: ' + f);
    assert.equal(lineStatusOk(f, 'قيد التنفيذ', false), false, 'not confirmed: ' + f);
    assert.equal(lineStatusOk(f, 'قيد التنفيذ'), false, 'unknown: ' + f);
  }
  assert.equal(lineStatusOk('ملغي', 'قيد التنفيذ', true), false, 'cancelled stays the team\'s');
});

test('makerPriceOf (decision 9): the product\'s own commission, else the store\'s rate, else the nearest category\'s; the fee comes off too', async () => {
  const { makerPriceOf } = await import('../../supabase/functions/_shared/portal.js');
  assert.equal(makerPriceOf(1000, [], { own: null, vendor: { rate: 30, flat: 0, type: 'fixed' } }), 700);
  assert.equal(makerPriceOf(1000, [], { own: { rate: 20, type: 'percent', fee: 10 }, vendor: { rate: 30 } }), 790);
  assert.equal(makerPriceOf(1000, [], { own: { rate: 50, type: 'flat' }, vendor: { rate: 30 } }), 950);
  const catRates = new Map([[5, { rate: 25, flat: 5 }]]); const parentOf = new Map([[9, 5]]);
  assert.equal(makerPriceOf(1000, [9], { own: null, vendor: { rate: 30, flat: 0, type: 'category_based' }, catRates, parentOf }), 745, 'the parent category\'s rate');
  assert.equal(makerPriceOf(1000, [7], { own: null, vendor: { rate: 30, flat: 0, type: 'category_based' }, catRates, parentOf }), 700, 'no category rate → the store\'s');
  assert.equal(makerPriceOf(1000, [], { own: null, vendor: null }), null);
});

test('requestNote: optional, 500 at most, a run of digits refused however it is spelled', () => {
  assert.deepEqual(requestNote(undefined), { note: null });
  assert.deepEqual(requestNote(''), { note: null });
  assert.deepEqual(requestNote('  الخامة زادت  '), { note: 'الخامة زادت' });
  assert.deepEqual(requestNote(42), { error: 'bad_request', field: 'note' });
  assert.deepEqual(requestNote('حسابي ١٢٣٤ ٥٦٧٨ ٩٠'), { error: 'bad_request', field: 'note' });
  assert.equal(requestNote('x'.repeat(900)).note.length, 500);
});

test('cairoDay / ordersFrom (Safwat 24 Dec): a moment on Cairo\'s day, a plain date as it is; his orders from the 1st of the month five months back', () => {
  assert.deepEqual(['2026-12-21T22:10:00+00:00', '2026-12-21T21:59:59Z', '2026-07-10T21:30:00Z', '2026-12-21', '2026-10-20T10:00:00', null, ''].map(cairoDay),
    ['2026-12-22', '2026-12-21', '2026-07-11', '2026-12-21', '2026-10-20', '', '']);
  assert.deepEqual(['2026-12-24T10:00:00Z', '2026-12-31T22:30:00Z', '2027-03-01T08:00:00Z', '2027-06-30T10:00:00Z'].map(ordersFrom), ['2026-07-01', '2026-08-01', '2026-10-01', '2027-01-01']); // 31 Dec 22:30 in UTC is January in Cairo
});

// P8: the design the maker is given. Three rules, and the plan says them in its own words: his own line only, approved and the deposit
// in, and an order that still runs. A design that is not approved is not his to see yet, and neither is one whose deposit is still out —
// that is what «المبتكر مابيشوفش حاجة قبل الموافقة والعربون» means, and the server refuses «قيد التنفيذ» for the same reason.
test('designReady: approved, and the deposit in — nothing else opens it', () => {
  assert.equal(designReady({ status: 'approved' }, { confirm: 'مؤكد بعربون' }), true);
  assert.equal(designReady({ status: 'printed' }, { confirm: 'مؤكد بعربون' }), true);
  assert.equal(designReady({ status: 'approved' }, { confirm: 'مؤكد بدون عربون' }), false, 'approved but no deposit: still waiting');
  assert.equal(designReady({ status: 'approved' }, { confirm: 'غير مؤكد' }), false);
  assert.equal(designReady({ status: 'pending_review' }, { confirm: 'مؤكد بعربون' }), false, 'not reviewed yet');
  assert.equal(designReady({ status: 'needs_changes' }, { confirm: 'مؤكد بعربون' }), false);
  assert.equal(designReady(null, { confirm: 'مؤكد بعربون' }), false);
  assert.equal(designReady({ status: 'approved' }, null), false);
  const card = { confirm: 'غير مؤكد', date_paid_gmt: '2026-12-20T10:00:00', payment_method: 'paymob' };
  assert.equal(designReady({ status: 'approved' }, card), true, 'paid in full online: no deposit to wait for (decision 28)');
  assert.equal(designReady({ status: 'approved' }, { ...card, payment_method: 'cod' }), false);
  assert.equal(designReady({ status: 'approved' }, { confirm: 'مؤكد بعربون', after: 'paid' }), false, 'the settings: the whole amount first');
  assert.equal(designReady({ status: 'approved' }, { confirm: 'مؤكد بدون عربون', after: 'confirmed' }), true);
});

test('canPrint: «اتطبع» needs the file too — approved and paid with no print file is nothing to print', () => {
  const paid = { confirm: 'مؤكد بعربون' };
  assert.equal(canPrint({ status: 'approved', print_path: 'd/x.pdf' }, paid), true);
  assert.equal(canPrint({ status: 'approved', print_path: null }, paid), false);
  assert.equal(canPrint({ status: 'approved', print_path: '' }, paid), false);
  assert.equal(canPrint({ status: 'pending_review', print_path: 'd/x.pdf' }, paid), false);
  assert.equal(canPrint({ status: 'approved', print_path: 'd/x.pdf' }, { confirm: 'مؤكد بدون عربون' }), false);
});

test('startRefusal: the reason the line may not start — the design, or the deposit; a line with no design waits for nothing', () => {
  assert.equal(startRefusal(null, { confirm: 'غير مؤكد' }), null, 'an ordinary line is the maker\'s as it always was');
  assert.equal(startRefusal({ status: 'pending_review' }, { confirm: 'مؤكد بعربون' }), 'design');
  assert.equal(startRefusal({ status: 'needs_changes' }, { confirm: 'مؤكد بعربون' }), 'design');
  assert.equal(startRefusal({ status: 'approved' }, { confirm: 'مؤكد بدون عربون' }), 'deposit');
  assert.equal(startRefusal({ status: 'approved' }, { confirm: 'مؤكد بعربون' }), null);
  assert.equal(startRefusal({ status: 'printed' }, { confirm: 'مؤكد بعربون' }), null);
});

test('canUndo: only a printed design goes back, and only while it is still approved-and-paid with its file', () => {
  const paid = { confirm: 'مؤكد بعربون' };
  assert.equal(canUndo({ status: 'printed', print_path: 'd/x.pdf' }, paid), true);
  assert.equal(canUndo({ status: 'approved', print_path: 'd/x.pdf' }, paid), false, 'nothing to take back');
  assert.equal(canUndo({ status: 'printed', print_path: null }, paid), false);
  assert.equal(canUndo({ status: 'printed', print_path: 'd/x.pdf' }, { confirm: 'مؤكد بدون عربون' }), false);
});

test('readyToShip: every design line printed, at least one — and an order with no design is never «جاهز للشحن» by itself', () => {
  const d = (s) => ({ design: { status: s } });
  assert.equal(readyToShip([d('printed'), d('printed')]), true);
  assert.equal(readyToShip([d('printed'), d('approved')]), false);
  assert.equal(readyToShip([d('approved')]), false);
  assert.equal(readyToShip([{}, {}]), false, 'no design at all: the office\'s own order status says what it is');
  assert.equal(readyToShip([]), false);
});

test('makerDesigns: his own line\'s designs only, and the row carries no customer field at all', () => {
  const items = [
    { id: 11, order_id: 181668, name: 'Cushion', status: 'مؤكد' },
    { id: 12, order_id: 181668, name: 'Removed', removed: true },
    { id: 13, order_id: 180686, name: 'Vase', status: 'مؤكد' },
    { id: 14, order_id: 170000, name: 'Gone', status: 'مؤكد' },
  ];
  const orders = [
    { id: 181668, number: '181668', status: 'جاري التنفيذ', confirm: 'مؤكد بعربون', customer_name: 'سلوى زيتوني', customer_phone: '01200007052' },
    { id: 180686, number: '180686', status: 'جاري التنفيذ', confirm: 'مؤكد بدون عربون' },
    { id: 170000, number: '170000', status: 'ملغي', confirm: 'مؤكد بعربون' },
  ];
  const designs = [
    { id: 'a', no: 1052, status: 'approved', order_item_id: 11, doc_version: 4, print_path: 'a/x.pdf', approved_at: '2026-12-28T00:00:00Z' },
    { id: 'b', no: 1053, status: 'pending_review', order_item_id: 12 },           // the line is gone
    { id: 'c', no: 1054, status: 'approved', order_item_id: 13 },                  // no deposit
    { id: 'd', no: 1055, status: 'approved', order_item_id: 14 },                  // the order is cancelled
    { id: 'e', no: 1056, status: 'pending_review', order_item_id: 11 },            // not reviewed
  ];
  const rows = makerDesigns({ designs, items, orders });
  assert.deepEqual(rows, [{ id: 'a', no: 'D-1052', line: 11, order: '181668', prod: 'Cushion', status: 'approved', word: 'جاهز للطباعة', version: 4, print: 'a/x.pdf', prints: ['a/x.pdf'], approved: '2026-12-28T00:00:00Z' }]);
  const text = JSON.stringify(rows);
  assert.ok(!text.includes('سلوى') && !text.includes('01200007052'), 'no customer data in the reply');
  // another maker's line is not in `items` at all — the function reads by vendor_id before this helper sees anything
  assert.deepEqual(makerDesigns({ designs, items: [], orders }), []);
  assert.equal(makerDesigns({ designs: [{ id: 'z', no: 1, status: 'approved', order_item_id: null }], items, orders }).length, 0, 'a design with no line is nobody\'s to see yet');
});
