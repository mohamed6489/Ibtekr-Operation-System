// What the journeys read behind the shop: the made-up products by name, the order as the team sees it, and the one
// question every journey ends with — did anything leave, was anything personal written down, was anything refused.
import assert from 'node:assert/strict';

import { OLD_PICTURES } from '../../tools/storefront/real/host.mjs';

/** The two makers. */
export const MAKER = { one: '11111111-1111-4111-8111-111111111111', two: '22222222-2222-4222-8222-222222222222' };
/** A member who may do everything. */
export const ADMIN = '00000000-0000-4000-8000-00000000ad01';
/** The products of tools/storefront/real/catalog.sql. */
export const ITEM = { lamp: 101, macrame: 102, vase: 103, rug: 104, sign: 105, stool: 106, last: 107 };
/** What is added to a product's number for its Arabic page. */
export const ARABIC = 100;
/** The vase in beige and large, as a page sends a choice: the variation's number, and the words that chose it. */
export const beigeLarge = { variation: 1032, options: { pa_color: 'beige', pa_size: 'large' } };

const DUE = `
  select o.vendor_id as maker, coalesce(sum(m.amount), 0)::int as due
    from public.mk_orders o left join public.mk_moves m using (order_id)
   where o.main_id = $1 group by 1`;
const PAIR = 'select stock_quantity as n from public.products where id = $1 or id = $1 + 100 order by id';
const MAY_LEAVE = ['https://challenges.cloudflare.com/', OLD_PICTURES]; // the human check, and a picture not moved yet
const PERSONAL = /01[0125]\d{8}|Salma|Trial street/;
const REFUSED = new Set([401, 403, 404, 405]);

/** The first row of a question. */
export const one = async (shop, text, values) => (await shop.sql(text, values))[0];

/** The order behind a number: its row, its lines, and what the book owes each maker. */
export async function written(shop, number) {
  const order = await one(shop, 'select * from public.orders where number = $1', [String(number)]);
  assert.ok(order, `the order ${number} is not in the system`);
  const items = await shop.sql('select * from public.order_items where order_id = $1 order by id', [order.id]);
  const book = Object.fromEntries((await shop.sql(DUE, [order.id])).map(({ maker, due }) => [maker, due]));
  return { order, items, book };
}

/** What a member asks of a document of the shop (`shop_doc`, `shop_doc_save`, `shop_publish`), answered or the end. */
export async function asked(shop, name, args) {
  const { status, body } = await shop.member(ADMIN, name, { p_key: '', ...args });
  assert.ok(status < 300, `${name} answered ${status} ${JSON.stringify(body)}`);
  assert.equal(body?.bad, undefined, `${name} refuses ${args.p_kind}: ${JSON.stringify(body?.bad)}`);
  return body;
}

/** How many pieces are left of a product: on its English page, and on its Arabic one. */
export const stockOf = async (shop, id) => (await shop.sql(PAIR, [id])).map(({ n }) => n);

/** An order that went through: its number, and the token of its thanks page. */
export function placed(answer) {
  const said = JSON.stringify(answer.quote?.lines?.map((line) => line.say) ?? '');
  assert.equal(answer.status, 200, `place answered ${answer.status} ${answer.error} ${answer.field ?? ''} ${said}`);
  assert.match(String(answer.order.number), /^\d+$/);
  assert.match(answer.order.token, /^[\w-]{43}$/);
  return answer.order;
}

/**
 * The end of every file of journeys. A trial shop tells nobody: no message, no email, no advertising event leaves.
 * Nothing personal is in a log. And the shop never asks the database for what it does not have, or may not do.
 */
export function quiet(shop) {
  const left = shop.outside.map(({ url }) => url).filter((url) => !MAY_LEAVE.some((known) => url.startsWith(known)));
  assert.deepEqual([...new Set(left)], [], 'something left the shop of a trial');
  const said = shop.log.map(({ line }) => line).join('\n');
  assert.ok(!PERSONAL.test(said), 'a phone, a name or an address is in the log');
  const no = shop.calls.filter(({ status }) => REFUSED.has(status));
  const asked = new Set(no.map(({ name, keys, status }) => `${name}(${keys.join(', ')}) ${status}`));
  assert.deepEqual([...asked], [], 'the shop asks the database for what it does not have');
}
