// SF-042 — حسابات المبتكرين على `system`: نفس طلب ورد الأفعال اللي على Dokan، بس الأرقام من الدفتر (`mk_*`).
// الشاشة والبوابة مابيتغيّروش: `dokan_balances`/`dokan_withdrawals` بقوا مرآة (0471)، والأفعال دي هي اللي بتحرّك الدفتر.
// الرد بنفس شكل باقي الأفعال: `{ status, body }` — مش Response.

/** الرد الناجح: نفس الشكل اللي `store-catalog/handle.js` بيمرّره. */
const ok = (body) => ({ status: 200, body });

const ACCOUNTS = ['حساب البنك', 'حساب بوسطة', 'حساب باي موب', 'محفظة إلكترونية']; // 0019: حسابات الشركة الأربعة
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** يوم القاهرة للقراءة والكتابة — التاريخ بيتبعت للدالة، مش `Date.now()` (C7). */
export const cairoDay = (now) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(now ?? new Date());

/** كلمات رفض طلب السحب الموجودة، من إجابات `mk_withdraw_ask`. */
const ASK_WORDS = { balance: 'over_balance', least: 'below_least', already: 'already_pending', settings: 'settings' };

/**
 * أفعال الحسابات على `system`. كل واحد بيرجّع نفس شكل رد woo-sync (`{ action, result, … }`) عشان الشاشة ماتعرفش الفرق.
 * @param {object} deps `{ db, now }` — `db.rpc(name, args)`.
 */
export function makerMoneyActs({ db, now }) {
  const day = () => cairoDay(now);

  /** `accounts` و`withdrawals`: المرآة، وبعدها عدد الصفوف اللي اتكتبت. */
  async function mirror(action) {
    const written = await db.rpc('mk_mirror', { p_vendors: null });
    return ok({ action, result: 'ok', written: written ?? 0 });
  }

  /** `statement`: الحركات من الدفتر بنفس شكل صفوف Dokan (المدين · الدائن · الرصيد بعد كل حركة). */
  async function statement(args) {
    const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id)
      ? args.vendor_id.toLowerCase()
      : null;
    const from = typeof args.from === 'string' && DAY.test(args.from) ? args.from : null;
    const to = typeof args.to === 'string' && DAY.test(args.to) ? args.to : null;
    if (vendorId === null || from === null || to === null) return { status: 400, body: { error: 'bad_request' } };
    const moves = (await db.rpc('mk_statement', { p_vendor: vendorId, p_from: from, p_to: to })) || [];
    return ok({ action: 'statement', result: 'ok', store: null, from, to, rows: moves, done: true });
  }

  /** `withdraw_create`: طلب سحب بالرصيد أو بجزء منه — كلمات الرفض زي ما هي. */
  async function withdrawCreate(args) {
    const vendorId = typeof args.vendor_id === 'string' && UUID.test(args.vendor_id)
      ? args.vendor_id.toLowerCase()
      : null;
    const amount = Number(args.amount);
    if (vendorId === null || !Number.isSafeInteger(amount) || amount <= 0) {
      return { status: 400, body: { error: 'bad_request' } };
    }
    // الحساب اللي الفلوس بتخرج منه: من غير الرفض هنا، الصف بيتسجّل `waiting` ومحدش يقدر يوافق عليه (ولا المبتكر يقدر يطلب تاني)
    const account = typeof args.account === 'string' && ACCOUNTS.includes(args.account) ? args.account : null;
    if (account === null) return ok({ action: 'withdraw_create', result: 'account' });
    const answer =
      (await db.rpc('mk_withdraw_ask', { p_vendor: vendorId, p_amount: amount, p_day: day(), p_account: account })) ||
      {};
    if (answer.answer === 'waiting') return ok({ action: 'withdraw_create', result: 'ok', id: answer.id });
    return ok({ action: 'withdraw_create', result: ASK_WORDS[answer.answer] || 'refused' });
  }

  /** `withdraw_approve` / `withdraw_reject`: الرصيد بيتحسب تاني جوه `mk_withdraw_decide` ساعة القرار. */
  function decide(action) {
    return async (args) => {
      const id = Number(args.id);
      if (!Number.isSafeInteger(id) || id <= 0) return { status: 400, body: { error: 'bad_request' } };
      const answer = await db.rpc('mk_withdraw_decide', {
        p_id: id,
        p_ok: action === 'withdraw_approve',
        p_day: day(),
      });
      return ok({ action, result: answer === 'ok' ? 'ok' : (answer || 'refused') });
    };
  }

  /**
   * `collect`: المبتكر حصّل من العميل بنفسه — طلب سحب بنصيبه بيتوافق عليه لوحده، والحركة بتتسوّى.
   * نفس الليس بتاع woo-sync (`maker_collect_claim`)، فاتنين مايحركوش نفس الحركة.
   */
  async function collect() {
    const lease = await db.rpc('maker_collect_claim', { p_lease_s: 180 });
    if (!lease) return ok({ action: 'collect', result: 'busy' });
    const due = (await db.rpc('maker_collect_due', { p_limit: 5 })) || [];
    const done = [];
    const failed = [];
    for (const move of due) {
      const ask = (await db.rpc('mk_withdraw_ask', {
        p_vendor: move.vendor_id,
        p_amount: move.amount,
        p_day: day(),
        p_kind: 'collect',
      })) || {};
      if (ask.answer !== 'waiting') {
        failed.push({ move: move.move_id, why: ask.answer || 'refused' });
        continue;
      }
      const decided = await db.rpc('mk_withdraw_decide', { p_id: ask.id, p_ok: true, p_day: day() });
      if (decided !== 'approved') {
        failed.push({ move: move.move_id, why: decided || 'refused' });
        continue;
      }
      await db.rpc('acc_settle_collect', { p_withdraw: 10000000 + Number(ask.id), p_move: move.move_id });
      done.push(move.move_id);
    }
    await db.rpc('mk_collect_release', {});
    return ok({ action: 'collect', result: 'ok', settled: done.length, failed });
  }

  return {
    accounts: () => mirror('accounts'),
    collect,
    withdrawals: () => mirror('withdrawals'),
    statement,
    withdraw_create: withdrawCreate,
    withdraw_approve: decide('withdraw_approve'),
    withdraw_reject: decide('withdraw_reject'),
  };
}
