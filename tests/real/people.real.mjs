// The people of the real shop (`npm run real`): signing in, my orders, tracking, a robot, and a crowd on one address.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { human, realShop } from '../../tools/storefront/real/shop.mjs';
import { lineOf, visitor } from '../../tools/storefront/real/visitor.mjs';
import { ARABIC, ITEM, placed, quiet } from './behind.mjs';

const CODE = '246810'; // the tester's own: a trial shop sends no message, and keeps the code (contract §13)
const TESTER = 'insert into public.shop_trial_codes (phone, code) values (public.norm_phone($1), $2)';
const AT_ONCE = 5; // codes in one cart, at most
const OWN = new Set(['status', 'ok', 'id']); // what an answer carries beside its own keys

let shop;
before(async () => {
  shop = await realShop();
});
after(() => shop?.close());

const keysOf = (answer) => Object.keys(answer).filter((key) => !OWN.has(key)).sort();
const macrame = [lineOf(ITEM.macrame)];

/** A customer who is in: a code asked for, a wrong one tried, and the right one. */
async function signIn(who, phone) {
  await shop.sql(TESTER, [phone, CODE]);
  const sent = await who.press('code_send', { lang: who.lang, phone, human: human('code_send') });
  assert.deepEqual([sent.status, keysOf(sent)], [200, ['say', 'ticket', 'wait', 'word']]);
  assert.equal((await who.press('code_check', { ticket: sent.ticket, code: '000000' })).error, 'code_wrong');
  assert.equal((await who.press('code_check', { ticket: sent.ticket, code: CODE })).status, 200);
}

test('R9 · signing in by a code, my orders, one order, and the way out (019 036)', async () => {
  const phone = '01098765432';
  const who = visitor(shop, { lang: 'ar' });
  const { number } = placed(await who.place([lineOf(ITEM.macrame + ARABIC)], { phone }));
  assert.equal((await who.press('me', {})).status, 401, 'nobody is signed in yet');
  await signIn(who, phone);
  const mine = await who.press('orders', { page: 1 });
  assert.deepEqual(mine.items?.map((item) => String(item.number)), [String(number)]);
  assert.equal((await who.press('order', { number })).order.sums.total, 900);
  assert.equal((await visitor(shop).press('order', { number })).error, 'signed_out', 'an order without its owner');
  const kept = new Map(who.jar);
  assert.equal((await who.press('logout', {})).status, 200);
  for (const [name, value] of kept) who.jar.set(name, value);
  assert.equal((await who.press('me', {})).status, 401, 'the session still works after the way out');
});

test('R9b · the cookie of a session is the contract’s: no script reads it, no other site sends it (019)', async () => {
  const who = visitor(shop);
  await signIn(who, '01098765431');
  const said = who.jar.get('__Host-sf')?.said ?? '';
  const shown = said.replace(/=[^;]*/, '=…');
  const wanted = [/;\s*httponly/i, /;\s*secure/i, /;\s*samesite=lax/i, /;\s*path=\/(;|$)/i];
  assert.ok(wanted.every((one) => one.test(said)) && !/domain=/i.test(said), `the cookie is «${shown}»`);
});

test('R10 · tracking: the number with its phone, and one answer for every wrong pair (036)', async () => {
  const phone = '01055555555';
  const { number } = placed(await visitor(shop).place(macrame, { phone }));
  const found = await visitor(shop).press('track', { number, phone: '+2' + phone });
  assert.deepEqual([found.status, found.track?.status], [200, 'processing']);
  assert.deepEqual(Object.keys(found.track).sort(), ['eta', 'ship', 'status'], 'a stranger reads more than the way');
  const wrong = [{ number, phone: '01055555556' }, { number: '99999999', phone }];
  const answers = await Promise.all(wrong.map((ask) => visitor(shop).press('track', ask)));
  assert.deepEqual(answers.map(({ status, error }) => [status, error]), Array(2).fill([404, 'not_found']));
});

/** How many tokens of this action Cloudflare was asked about. */
const checked = (action) => {
  const token = encodeURIComponent(`human:${action}:`);
  return shop.outside.filter(({ url, body }) => url.includes('siteverify') && body.includes(token)).length;
};

test('R13 · a robot: Cloudflare is really asked, and a made-up token is refused (017 019)', async () => {
  const robot = visitor(shop);
  const phone = '01044444444';
  const fake = { phone, human: 'anything' };
  assert.equal((await robot.press('code_send', { lang: 'en', ...fake })).error, 'human');
  assert.equal((await robot.place(macrame, { ...fake, opened: Date.now() })).error, 'human');
  const before = checked('place');
  placed(await visitor(shop).place(macrame, { phone: '01244444444' }));
  assert.ok(checked('place') > before, 'a good token was let through without asking');
});

test('R13b · codes cannot be guessed without end, by the cart or by the order (017 034)', async () => {
  const who = visitor(shop);
  const tried = Array.from({ length: 21 }, (_, at) => `GUESS${at}`);
  for (let at = 0; at < tried.length; at += AT_ONCE) {
    await who.quote(macrame, { coupons: tried.slice(at, at + AT_ONCE) });
  }
  const cart = await who.quote(macrame, { coupons: ['TEN'] });
  const order = await who.place(macrame, { coupons: ['TEN'], seen: 1, phone: '01266666666' });
  const said = [cart, order].map(({ quote }) => quote?.coupons.map(({ say }) => say));
  assert.deepEqual(said, [['unknown'], ['unknown']]);
});

test('R13c · customers behind one address of a phone company can all buy (017 034)', async () => {
  const crowd = Array.from({ length: 6 }, () => visitor(shop, { ip: '192.0.2.9' }));
  const answers = [];
  for (const [at, who] of crowd.entries()) {
    answers.push((await who.place(macrame, { phone: `0127777777${at}` })).status);
  }
  assert.deepEqual(answers, Array(6).fill(200));
});

test('R14 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
