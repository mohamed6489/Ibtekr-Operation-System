// The money of the real shop (`npm run real`): codes, what a browser may not say, and the price the panel sets.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { lineOf, visitor } from '../../tools/storefront/real/visitor.mjs';
import { asked, ITEM, MAKER, one, placed, quiet, written } from './behind.mjs';

let shop;
before(async () => {
  shop = await realShop();
});
after(() => shop?.close());

test('R5 · codes: a percentage, one that is over, one for a category, one nobody made (015 017)', async () => {
  const who = visitor(shop);
  const lines = [lineOf(ITEM.lamp), lineOf(ITEM.macrame)];
  const off = async (code) => (await who.quote(lines, { coupons: [code] })).quote?.sums.off;
  assert.deepEqual([await off('TEN'), await off('LIGHT')], [120, 90]);
  assert.deepEqual([await off('OLD'), await off('NOBODY')], [0, 0], 'a code that is over still takes money off');
});

test('R5b · once for a customer, however the phone is typed (034)', async () => {
  const line = [lineOf(ITEM.macrame)];
  const first = placed(await visitor(shop).place(line, { coupons: ['ONCE'], phone: '01112345678' }));
  assert.equal(Number((await written(shop, first.number)).order.total), 850);
  const second = await visitor(shop).place(line, { coupons: ['ONCE'], phone: '+20 11 1234 5678' });
  assert.deepEqual([second.status, second.quote?.coupons.map(({ say }) => say)], [409, ['used']]);
});

test('R5c · a code that gave nothing is not on the order, and is not counted as used (034)', async () => {
  const ticket = placed(await visitor(shop).place([lineOf(ITEM.macrame)], { coupons: ['OLD', 'TEN'] }));
  const { order } = await written(shop, ticket.number);
  const uses = await shop.sql('select code from public.shop_coupon_uses where order_id = $1', [order.id]);
  const used = await shop.sql("select code, used from public.shop_coupons where code in ('OLD', 'TEN') order by code");
  assert.deepEqual(uses, [{ code: 'TEN' }]);
  assert.deepEqual(used, [{ code: 'OLD', used: 0 }, { code: 'TEN', used: 1 }]);
});

test('R6 · what the browser adds to the contract is not believed (017 034 037)', async () => {
  const who = visitor(shop);
  const price = { price: 1, unit: 1, unit_price: 1, sum: 1, discount: 449 };
  const words = { name: 'Free lamp', vendor: MAKER.two, vendor_id: MAKER.two, sku: 'X', design_id: randomUUID() };
  const forged = { ...lineOf(ITEM.lamp), ...price, ...words };
  const { quote } = await who.quote([forged]);
  assert.deepEqual([quote.lines[0].name, quote.sums.goods], ['Lamp', 450]);
  const bill = { raw: { billing: { phone: 'FORGED' } }, quote: { sums: { total: 1 } }, total: 1, status: 'FORGED' };
  const marks = { source: 'FORGED', device: 'FORGED', phone_tag: 'FORGED', token_hash: 'FORGED', origin: 'FORGED' };
  const ticket = placed(await who.place([forged], { phone: '01212345678', ...bill, ...marks }));
  const { order, items: [item] } = await written(shop, ticket.number);
  const money = [Number(order.total), Number(item.unit_price), Number(item.discount)];
  assert.deepEqual(money, [600, 450, 0]);
  assert.deepEqual([item.vendor_id, item.name, item.design_id], [MAKER.one, 'Lamp', null]);
  const more = await shop.sql('select * from public.shop_orders where order_id = $1', [order.id]);
  const around = /.{0,40}FORGED/.exec(JSON.stringify([order, item, more]));
  assert.equal(around?.[0], undefined, 'a key the browser added is in the order');
});

test('R12 · the panel’s price of shipping reaches the next cart, and a draft does not (022 024)', async () => {
  const member = (name, args) => asked(shop, name, { p_kind: 'shipping', ...args });
  const who = visitor(shop);
  const ship = async () => (await who.quote([lineOf(ITEM.macrame)], { state: 'EG-02' })).quote?.ship.price;
  const doc = await member('shop_doc', {});
  const next = structuredClone(doc.draft ?? doc.live);
  const same = await member('shop_doc_save', { p_draft: next, p_version: doc.version }); // the live one, as it is
  next.both.zones.find(({ states }) => states.includes('EG-02')).plain = 175;
  const saved = await member('shop_doc_save', { p_draft: next, p_version: same.version });
  assert.equal(await ship(), 160, 'a draft is not a price');
  await member('shop_publish', { p_version: saved.version, p_why: 'trial' });
  assert.equal(await ship(), 175);
  const { live } = await one(shop, "select live from public.shop_docs where kind = 'shipping' and key = ''");
  assert.deepEqual(
    Object.keys(live).sort(),
    ['ar', 'both', 'en'],
    'every document has the one envelope (contract §5.2)',
  );
});

test('R14 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
