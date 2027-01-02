// SF-042 · 42.4/42.5 (الأفعال) — نفس طلب ورد woo-sync، بس الأرقام من الدفتر. القاعدة: الفعل بيسأل `mk_*` بالاسم
// الصح، والكلمات اللي بترجع هي اللي الشاشة عارفاها.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cairoDay, makerMoneyActs } from '../../supabase/functions/_shared/maker-money.js';

const VENDOR = '00000000-0000-4000-8000-000000042a01';

/** A database that records what each act asked for, and answers the way the book would. */
function fakeDb(answers = {}) {
  const calls = [];
  return {
    calls,
    rpc: async (name, args) => {
      calls.push({ name, args });
      return Object.prototype.hasOwnProperty.call(answers, name) ? answers[name] : 0;
    },
  };
}

test('42.4 · a withdrawal over the balance comes back in the words the screen knows', async () => {
  const db = fakeDb({ mk_withdraw_ask: { answer: 'balance' } });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.withdraw_create({ vendor_id: VENDOR, amount: 500, account: 'حساب البنك' });
  assert.equal(answer.status, 200);
  assert.equal(answer.body.result, 'over_balance');
  assert.deepEqual(db.calls[0], {
    name: 'mk_withdraw_ask',
    args: {
      p_vendor: VENDOR,
      p_amount: 500,
      p_day: cairoDay(new Date('2027-01-01T10:00:00Z')),
      p_account: 'حساب البنك',
    },
  });
});

test('42.2b · a payout with no account is refused at the door, and nothing is written', async () => {
  const db = fakeDb({ mk_withdraw_ask: { answer: 'waiting', id: 9 } });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.withdraw_create({ vendor_id: VENDOR, amount: 500 });
  assert.equal(answer.status, 200);
  assert.equal(answer.body.result, 'account'); // ok — the maker is told at the door, not three days later
  assert.equal(db.calls.length, 0); // ولا صف `waiting` بيتسجّل، فمافيش طلب بيسدّ على المبتكر
  const wrong = await acts.withdraw_create({ vendor_id: VENDOR, amount: 500, account: 'حساب في البيت' });
  assert.equal(wrong.body.result, 'account');
  assert.equal(db.calls.length, 0);
});

test("42.4 · approving asks the book to decide with a yes, and the day is Cairo's", async () => {
  const db = fakeDb({ mk_withdraw_decide: 'ok' });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T22:30:00Z') }); // 00:30 in Cairo, next day
  const answer = await acts.withdraw_approve({ id: 12 });
  assert.equal(answer.body.result, 'ok');
  assert.equal(db.calls[0].name, 'mk_withdraw_decide');
  assert.equal(db.calls[0].args.p_ok, true);
  assert.equal(db.calls[0].args.p_day, '2027-01-02');
});

test("42.4 · a rejection asks for a no and keeps the book's word", async () => {
  const db = fakeDb({ mk_withdraw_decide: 'decided' });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.withdraw_reject({ id: 12 });
  assert.equal(db.calls[0].args.p_ok, false);
  assert.equal(answer.body.result, 'decided');
});

test('42.5 · accounts and withdrawals move the mirror and say how many rows they wrote', async () => {
  const db = fakeDb({ mk_mirror: 3 });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  assert.equal((await acts.accounts()).body.written, 3);
  assert.equal((await acts.withdrawals()).body.written, 3);
  assert.deepEqual(db.calls.map((c) => c.name), ['mk_mirror', 'mk_mirror']);
});

test("42.5 · the statement is the book's rows, in the shape the screen draws", async () => {
  const rows = [{
    date: '2026-12-01',
    type: 'opening_balance',
    title: 'Opening Balance',
    debit: 0,
    credit: 0,
    balance: 0,
    ref: null,
  }, { date: '2026-12-02', type: 'dokan_orders', title: 'Order o:1', debit: 240, credit: 0, balance: 240, ref: 'o:1' }];
  const db = fakeDb({ mk_statement: rows });
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.statement({ vendor_id: VENDOR, from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(answer.body.rows, rows);
  assert.equal(answer.body.result, 'ok');
  assert.deepEqual(db.calls[0].args, { p_vendor: VENDOR, p_from: '2026-12-01', p_to: '2026-12-31' });
});

test("42.9 · a collection asks the book for the maker's share and approves it at once", async () => {
  const calls = [];
  const db = {
    rpc: async (name, args) => {
      calls.push({ name, args });
      if (name === 'maker_collect_claim') return { running_at: 'now' };
      if (name === 'maker_collect_due') return [{ move_id: 7, vendor_id: VENDOR, amount: 240, order_id: 42001 }];
      if (name === 'mk_withdraw_ask') return { answer: 'waiting', id: 12 };
      if (name === 'mk_withdraw_decide') return 'approved';
      return null;
    },
  };
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.collect();
  assert.equal(answer.body.settled, 1);
  assert.deepEqual(calls.map((c) => c.name), [
    'maker_collect_claim',
    'maker_collect_due',
    'mk_withdraw_ask',
    'mk_withdraw_decide',
    'acc_settle_collect',
    'mk_collect_release',
  ]);
  assert.equal(calls[2].args.p_amount, 240);
  assert.equal(calls[3].args.p_ok, true);
  assert.equal(calls[4].args.p_withdraw, 10000012); // the mirror's number, not the book's
  assert.equal(calls[4].args.p_move, 7);
});

test('42.9 · a second run while the lease is held does nothing', async () => {
  const calls = [];
  const db = {
    rpc: async (name) => {
      calls.push(name);
      return null;
    },
  };
  const acts = makerMoneyActs({ db, now: new Date('2027-01-01T10:00:00Z') });
  const answer = await acts.collect();
  assert.equal(answer.body.result, 'busy');
  assert.deepEqual(calls, ['maker_collect_claim']);
});
