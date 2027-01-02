// أدوات النقل (SF-032 §3): كل حاجة بتتنقل ليها سكريبت، وكل سكريبت بيمشي بنفس القاعدة:
//   قراية من القديم ← كتابة بدالة SQL واحدة ← **عدّ هنا قصاد العدّ هناك**.
// **`--dry` هو الافتراضي** — مفيش كتابة غير بـ`--go`، والوقفة في النص مابتضيّعش شغل: اللي اتكتب بيتخطّى في التشغيل التاني.
//
// كل ناقل بيعلن: اسمه · الدالة اللي بيكتب بيها · إزاي يعدّ عندنا. والباقي (الدفعات، الـdry، العدّ، الملخّص) هنا مرة واحدة.

/** الناقلين. `table` بيتقرا منه العدّ عندنا، و`rpc` الدالة اللي بتكتب (كلها في 0476 أو موجودة قبلها). */
export const MOVERS = [
  { name: 'notes', rpc: 'shop_move_notes', table: 'old_order_notes', key: 'order_id' },
  { name: 'statements', rpc: 'shop_move_statements', table: 'old_statements', key: 'vendor_id' },
  { name: 'withdrawals', rpc: 'shop_move_withdrawals', table: 'dokan_withdrawals', key: 'id' },
  { name: 'coupons', rpc: 'shop_move_coupons', table: 'shop_coupons', key: 'code' },
  { name: 'coupon_uses', rpc: 'shop_move_coupon_uses', table: 'shop_coupon_uses', key: 'order_id' },
  { name: 'addresses', rpc: 'shop_move_addresses', table: 'shop_addresses', key: 'phone' },
];

const BATCH = 200;

/** دفعات: عشان الوقفة في النص تكمّل من عندها، ومفيش طلب واحد بياخد كل حاجة. */
export function batchesOf(rows, size = BATCH) {
  const out = [];
  for (let i = 0; i < (rows || []).length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** عدّ عندنا لجدول واحد — `db.count(table, key, rows)` بيرجّع كام صف منهم موجود. */
export async function countThere(db, mover, rows) {
  return db.count(mover.table, mover.key, rows);
}

/**
 * تشغيل ناقل واحد: `source` = صفوف القديم (أو دالة بترجّعها)، و`db.rpc` بيكتب، و`db.count` بيعدّ.
 * بيرجّع `{ name, got, wrote, skipped, there, same }` — و`same` هو اللي بيتقال في التقرير.
 */
export async function runOne({ mover, source, db, dry = true, size = BATCH }) {
  const rows = typeof source === 'function' ? await source() : source || [];
  if (dry) {
    return {
      name: mover.name,
      got: rows.length,
      wrote: 0,
      skipped: 0,
      there: await countThere(db, mover, rows),
      same: null,
      dry: true,
    };
  }
  let wrote = 0, skipped = 0;
  for (const part of batchesOf(rows, size)) {
    const answer = await db.rpc(mover.rpc, { p_rows: JSON.stringify(part) });
    wrote += Number(answer?.wrote || 0);
    skipped += Number(answer?.skipped || 0);
  }
  const there = await countThere(db, mover, rows);
  return { name: mover.name, got: rows.length, wrote, skipped, there, same: there === rows.length, dry: false };
}

/** كل الناقلين اللي مطلوبين: `only` بأسمائهم، وإلا الكل. */
export function pick(only = []) {
  if (!only.length) return MOVERS;
  const set = new Set(only);
  const unknown = only.filter((n) => !MOVERS.some((m) => m.name === n));
  if (unknown.length) throw new Error('ناقل مش معروف: ' + unknown.join(' · '));
  return MOVERS.filter((m) => set.has(m.name));
}

/** تشغيل الكل وملخّص واحد. `sources[name]` بترجّع صفوف القديم. */
export async function runAll({ movers = MOVERS, sources = {}, db, dry = true, size = BATCH }) {
  const out = [];
  for (const m of movers) out.push(await runOne({ mover: m, source: sources[m.name], db, dry, size }));
  const bad = out.filter((x) => x.same === false);
  return { rows: out, ok: bad.length === 0, bad: bad.map((x) => x.name) };
}

/** الملخّص اللي بيتطبع: عدّ هنا = عدّ هناك، ولا رقم زبون. */
export function summaryOf(result) {
  const lines = result.rows.map((r) =>
    `${r.name}: ${r.got} في القديم · ${r.wrote} اتكتب · ${r.skipped} اتخطّى · ${r.there} عندنا${
      r.same === false ? ' ✗' : ''
    }`
  );
  return lines.join('\n') + (result.ok ? '' : '\nفشل: ' + result.bad.join(' · '));
}
