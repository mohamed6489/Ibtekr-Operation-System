// The orders of the real shop (`npm run real`): from a cart to the team, the stock and the makers' book.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { human, realShop } from '../../tools/storefront/real/shop.mjs';
import { lineOf, visitor } from '../../tools/storefront/real/visitor.mjs';
import { beigeLarge, ITEM, MAKER, one, placed, quiet, stockOf, written } from './behind.mjs';

const DOT = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const PNG = Buffer.from(DOT, 'base64');
const DONE = 'مكتمل';
const BACK = 'استرجاع';

let shop;
before(async () => {
  shop = await realShop();
});
after(() => shop?.close());

test('R3 · a plain order, from the cart to the team, the stock and the makers’ book (015–018 034)', async () => {
  const who = visitor(shop);
  const lines = [lineOf(ITEM.lamp, 2), lineOf(ITEM.macrame)];
  const { status, quote } = await who.quote(lines);
  assert.deepEqual([status, quote?.ready, quote?.sums], [200, true, { goods: 1650, off: 0, ship: 150, total: 1800 }]);
  const shown = quote.lines.map(({ name, unit, sum, say }) => [name, unit, sum, say]);
  assert.deepEqual(shown, [['Lamp', 450, 900, null], ['Macrame', 750, 750, null]]);
  const ticket = placed(await who.place(lines));
  const { order, items, book } = await written(shop, ticket.number);
  assert.deepEqual([order.origin, order.status, Number(order.total)], ['store', 'جاري التنفيذ', 1800]);
  const kept = items.map((item) => [Number(item.product_id), item.vendor_id, item.sku, item.qty, Number(item.total)]);
  const wanted = [[ITEM.lamp, MAKER.one, 'SKU-1', 2, 900], [ITEM.macrame, MAKER.two, 'SKU-2', 1, 750]];
  assert.deepEqual(kept, wanted, 'a line of the order knows its product, its maker and its number in the stock');
  assert.deepEqual(await stockOf(shop, ITEM.lamp), [3, 3], 'the stock of both languages goes down together');
  const { billing, shipping, shipping_total: ship } = order.raw;
  const read = [billing?.phone, shipping?.address_1, Number(ship), Number(order.deposit)];
  assert.deepEqual(read, ['01012345678', '12 Trial street, third floor', 150, 0], 'what the courier and accounts read');
  assert.deepEqual(book, { [MAKER.one]: 0, [MAKER.two]: 0 }, 'the book knows both makers, and owes nothing yet');
  const first = await who.press('thanks', ticket);
  const again = await who.press('thanks', ticket);
  assert.deepEqual([first.status, first.fresh, again.fresh, first.order?.sums.total], [200, true, false, 1800]);
  assert.ok(!JSON.stringify(first).includes('01012345678'), 'the whole phone is in the answer');
});

test('R3b · a finished order owes each maker their share, and one that came back owes nothing (007 034)', async () => {
  const ticket = placed(await visitor(shop).place([lineOf(ITEM.lamp, 2), lineOf(ITEM.macrame)]));
  const { order } = await written(shop, ticket.number);
  const move = (status) => shop.sql('update public.orders set status = $2 where id = $1', [order.id, status]);
  await move(DONE);
  assert.deepEqual((await written(shop, ticket.number)).book, { [MAKER.one]: 630, [MAKER.two]: 450 });
  await move(BACK);
  assert.deepEqual((await written(shop, ticket.number)).book, { [MAKER.one]: 0, [MAKER.two]: 0 });
});

test('R4 · a product with choices: its own price and stock, nothing sold without a choice (011 016 034)', async () => {
  const who = visitor(shop);
  const line = lineOf(ITEM.vase, 1, beigeLarge);
  const [shown] = (await who.quote([line])).quote.lines;
  assert.deepEqual([shown.unit, shown.picked.map(({ value }) => value).sort()], [900, ['Beige', 'Large']]);
  const labels = shown.picked.map(({ label }) => label);
  assert.ok(labels.every((label) => !/^pa_/.test(label)), `a customer reads «${labels.join(' · ')}»`);
  const say = async (wanted) => (await who.quote([wanted])).quote?.lines[0].say;
  const sold = lineOf(ITEM.vase, 1, { variation: 1033, options: { pa_color: 'black', pa_size: 'small' } });
  const said = [await say(lineOf(ITEM.vase)), await say(sold), await say(lineOf(ITEM.stool))];
  assert.deepEqual(said, ['choose', 'out', 'out']);
  const { items: [item] } = await written(shop, placed(await who.place([line])).number);
  assert.deepEqual([Number(item.variation_id), Number(item.unit_price), item.sku], [1032, 900, 'VASE-BL']);
  const left = 'select stock_quantity as n from public.sf_variations where variation_id in (1032, 2032)';
  assert.deepEqual((await shop.sql(left)).map(({ n }) => n), [1, 1], 'the stock of a choice is the choice’s own');
});

test('R7 · the last piece goes to one of the two who press together, and the other is told (018 034)', async () => {
  const both = [visitor(shop), visitor(shop)];
  const line = [lineOf(ITEM.last)];
  const sums = await Promise.all(both.map((who) => who.quote(line)));
  assert.deepEqual(sums.map(({ quote }) => quote.ready), [true, true]);
  const answers = await Promise.all(both.map((who, at) => who.place(line, { phone: `0121234567${at}` })));
  const [won, lost] = answers.sort((a, b) => a.status - b.status);
  assert.deepEqual([won.status, lost.status, lost.error], [200, 409, 'changed']);
  assert.equal(lost.quote.lines[0].say, 'out', 'the one who lost reads why, on the line');
  const sold = 'select count(*)::int as n from public.order_items where product_id = $1';
  assert.equal((await one(shop, sold, [ITEM.last])).n, 1);
});

test('R8 · one press is one order: twice at once, and again after the answer was lost (018 034)', async () => {
  const who = visitor(shop);
  const ask = { key: randomUUID(), phone: '01512345678', seen: 900 };
  const line = [lineOf(ITEM.macrame)];
  const [a, b] = await Promise.all([who.place(line, ask), who.place(line, ask)]);
  const later = await who.place(line, ask);
  assert.deepEqual([placed(b), placed(later)], [placed(a), a.order], 'the same order, and the same token');
  const other = await who.place([lineOf(ITEM.macrame, 2)], { ...ask, seen: 1650 });
  assert.equal(other.error, 'twice', 'one key for two different carts');
  assert.equal((await one(shop, 'select count(*)::int as n from public.shop_orders where key = $1', [ask.key])).n, 1);
});

/** A photo on its way up, as a page sends it: a link, the bytes, and the word that it arrived. */
async function photo(who) {
  const ask = { product: ITEM.sign, field: 'photo', type: 'image/png', bytes: PNG.length };
  const start = await who.press('photo_start', { ...ask, human: human('photo_start') });
  assert.equal(start.status, 200, `photo_start answered ${start.status} ${start.error}`);
  const put = await fetch(start.url, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: PNG });
  assert.equal(put.status, 200);
  assert.equal((await who.press('photo_done', { id: start.id, token: start.token })).status, 200);
  return { id: start.id, token: start.token, claim: `${start.id}.${start.token}` };
}

/** The sign with a name on it, and this photo. */
const signOf = (claim) => [
  lineOf(ITEM.sign, 1, { answers: [{ field: 'name', value: 'Salma' }, { field: 'photo', value: [claim] }] }),
];

test('R11 · made to order: a name, and a photo that only its owner can use, and only once (015 020)', async () => {
  const who = visitor(shop);
  const say = async (by, line) => (await by.quote(line)).quote.lines[0].say;
  assert.equal(await say(who, [lineOf(ITEM.sign)]), 'answer', 'a sign without its name and photo can be bought');
  assert.equal(await say(who, signOf('a-photo-nobody-uploaded')), 'answer', 'a word passes for a photo');
  const up = await photo(who);
  const { quote } = await who.quote(signOf(up.claim));
  assert.deepEqual([quote.ready, quote.deposit], [true, 50]);
  const ticket = placed(await who.place(signOf(up.claim), { phone: '01033333333' }));
  const kept = JSON.stringify((await written(shop, ticket.number)).items[0].answers);
  assert.ok(kept.includes('Salma') && kept.includes(up.id), `the answers of the line are ${kept}`);
  assert.ok(!kept.includes(up.token), 'the key of the photo is written on the order');
  assert.equal(await say(visitor(shop), signOf(up.claim)), 'answer', 'a photo on an order was used again');
});

test('R11b · a rug is priced by its size, and a size that is not one is refused (015)', async () => {
  const who = visitor(shop);
  const rug = async (value) => {
    const { quote } = await who.quote([lineOf(ITEM.rug, 1, { answers: [{ field: 'size', value }] })]);
    return [quote.lines[0].unit, quote.lines[0].say];
  };
  assert.deepEqual(await rug({ length: 150, width: 100 }), [1853, null]);
  assert.deepEqual(await rug({ length: -10, width: -10 }), [null, 'answer']);
  assert.deepEqual(await rug({ length: 150 }), [null, 'answer']);
});

test('R14 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
