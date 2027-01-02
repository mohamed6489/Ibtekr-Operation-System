// catalog-run.js — SF-025 §2: الشغل اللي المهمة المجدولة بتناديه على منصة `system` (وبعدها `stock_push` وتكملة الدفعة في SF-041).
// بيتنادى من مكانين: من `store-catalog` للعضو، ومن `woo-sync` للي جاي بسر المزامنة — عشان المهمة المجدولة تفضل تنادي نفس
// الدالة زي النهارده، وتلاقي شغل بدل ما ترجع فاضية.
//
// الفرق عن `execTick` في woo-sync: مفيش ووكومرس. الحدّ بيتقيس بنفس القواعد (`maker-exec.js`)، والحالة بتتكتب في `products`
// عندنا: المنشور بيبقى «مسودة» والرجوع بيرجّع اللي لسه مسودة بس — نفس الكلمتين اللي البريف قالهم (25.12).
import { draftable, execRules, execStep, limitsOf, restorable } from './maker-exec.js';

const MAX = 5000;

/** الحالة في `products` عندنا، واللي اتغيّر بس بيرجع بأرقامه. */
async function setStatus(db, ids, status, now) {
  if (!ids.length) return [];
  const from = status === 'draft' ? 'publish' : 'draft';
  const { data, error } = await db.from('products').update({ status, updated_at: now }).in('id', ids).eq('status', from)
    .select('id');
  if (error) throw new Error('catalog status write failed');
  return (Array.isArray(data) ? data : []).map((x) => Number(x.id)).filter((x) => Number.isInteger(x));
}

/**
 * تشغيلة الحدّ: كل مبتكر عدّى حدّه منتجاته المنشورة بتبقى مسودة، واللي رجع تحت الحد بيتقال للفريق (مفيش رجوع لوحده).
 * `now` وقت التشغيلة زي ما جاي من برّه (C7) — مفيش ساعة جوه.
 * @param {{ db: any, now: string }} deps
 * @returns {Promise<{ status: number, body: Record<string, any> }>}
 */
export async function catalogTick({ db, now }) {
  const { data: set } = await db.from('settings').select('data').eq('section', 'makers').maybeSingle();
  const rules = execRules(set && set.data ? set.data.exec : null);
  if (!rules.on) return { status: 200, body: { action: 'exec_tick', result: 'skipped', reason: 'off' } };
  const { data: counted, error: countErr } = await db.rpc('maker_exec_counts', { p_vendor: null });
  if (countErr) return { status: 503, body: { error: 'counts' } };
  const counts = new Map(
    (Array.isArray(counted) ? counted : []).map((
      x,
    ) => [String(x.vendor_id), { orders: Number(x.orders) || 0, pieces: Number(x.pieces) || 0 }]),
  );
  const { data: rowsRaw } = await db.from('maker_exec').select(
    'vendor_id, near_at, paused_at, product_ids, back_at, armed',
  ).limit(MAX);
  const rows = new Map((Array.isArray(rowsRaw) ? rowsRaw : []).map((x) => [String(x.vendor_id), x]));
  const ids = [...new Set([...counts.keys(), ...rows.keys()])];
  if (!ids.length) return { status: 200, body: { action: 'exec_tick', result: 'ok', counts: { makers: 0 } } };
  const { data: vs } = await db.from('vendors').select('id, exec_orders_max, exec_pieces_max, archived_at').in(
    'id',
    ids,
  ).limit(MAX);
  const makers = new Map((Array.isArray(vs) ? vs : []).map((v) => [String(v.id), v]));
  const tally = { near: 0, paused: 0, back: 0, drafted: 0 };
  for (const vid of ids) {
    const maker = makers.get(vid);
    if (!maker || maker.archived_at) continue;
    const lim = limitsOf(rules, maker);
    const row = rows.get(vid) ?? null;
    const step = execStep(rules, lim, counts.get(vid) ?? { orders: 0, pieces: 0 }, row, now);
    if (!step.patch && !step.event) continue;
    let products = 0;
    const patch = { ...(step.patch ?? {}), updated_at: now };
    if (step.pause) {
      const { data: prods } = await db.from('products').select('id, status').eq('vendor_id', vid).eq(
        'status',
        'publish',
      ).limit(MAX);
      const done = await setStatus(db, draftable(Array.isArray(prods) ? prods : []), 'draft', now);
      patch.product_ids = done;
      products = done.length;
      tally.drafted += done.length;
    }
    await db.from('maker_exec').upsert({ vendor_id: vid, ...patch }, { onConflict: 'vendor_id' });
    if (step.event) {
      tally[step.event] = (tally[step.event] ?? 0) + 1;
      await db.from('maker_exec_events').insert({
        vendor_id: vid,
        kind: step.event,
        orders: step.s.orders,
        pieces: step.s.pieces,
        o_max: lim.o,
        p_max: lim.p,
        products: step.event === 'paused'
          ? products
          : (Array.isArray(row && row.product_ids) ? row.product_ids.length : 0),
        at: now,
      });
    }
  }
  return { status: 200, body: { action: 'exec_tick', result: 'ok', counts: tally } };
}

/**
 * «رجّع المنتجات»: اللي النظام وقّفه ولسه مسودة بيرجع منشور، والصف بيتفضّى، ولو لسه على الحد مفيش وقفة تانية لحد ما ينزل تحته.
 * @param {{ db: any, now: string, vendor_id: string }} deps
 * @returns {Promise<{ status: number, body: Record<string, any> }>}
 */
export async function catalogResume({ db, now, vendor_id: vendorId }) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof vendorId !== 'string' || !uuid.test(vendorId)) {
    return { status: 400, body: { error: 'bad_request', field: 'vendor_id' } };
  }
  const { data: row } = await db.from('maker_exec').select('vendor_id, paused_at, product_ids').eq(
    'vendor_id',
    vendorId,
  ).maybeSingle();
  if (!row || !row.paused_at) return { status: 409, body: { error: 'not_paused' } };
  const kept = Array.isArray(row.product_ids)
    ? row.product_ids.map(Number).filter((x) => Number.isInteger(x) && x > 0)
    : [];
  const { data: prods } = kept.length
    ? await db.from('products').select('id, status').in('id', kept).limit(MAX)
    : { data: [] };
  const back = await setStatus(db, restorable(kept, Array.isArray(prods) ? prods : []), 'publish', now);
  await db.from('maker_exec').upsert({
    vendor_id: vendorId,
    paused_at: null,
    back_at: null,
    product_ids: [],
    armed: false,
    updated_at: now,
  }, { onConflict: 'vendor_id' });
  return {
    status: 200,
    body: { action: 'exec_resume', result: 'ok', counts: { published: back.length }, product_ids: back },
  };
}
