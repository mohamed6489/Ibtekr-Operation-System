// Shipping plan decision 36 (Safwat 19 Dec): the pull's pickup pass — the open Bosta shipments whose word is still Bosta's first word
// («Pickup requested» / «Created») go to «label» («لسه مفيش بيك أب») or «waiting» («مستني المندوب») by Bosta's open pickup
// requests (_shared/bosta-pickup.js). Read only on Bosta: GET pickups/search. A read that fails changes nothing
// (the rows stay as they are); each change is one order_tracking_events row (source «pull»). Counts only back — no customer data.
// deno-lint-ignore-file no-explicit-any
import { FEES_FROM, LINE_MOVABLE, feesDue, linePlan, linesDue, warehouseDue, makerLocsOf, oursOf, pickupPlan, pickupTotal, pickupsOf } from './bosta-pickup.js';

type Read = () => Promise<{ status: number; body: unknown }>;
// Safwat 19 Dec («وسّع القراية لكل طلبات البيك أب»): every pickup on the account, page after page (50 a page) until Bosta's
// total is read or a page comes back short — Bosta's order is not documented, so two pages could miss the open one.
// PICKUP_PAGES is a safety cap only; a read stopped by it is «partial»: then no shipment is moved to «label» (a pickup not
// read could cover it) — the «waiting» moves still happen.
export const PICKUP_PAGES = 40;
export async function pickupRun(db: any, reads: { page: (n: number) => ReturnType<Read> }, opts: { now: string; shipped?: (ids: number[]) => Promise<void> }) {
  const counts = { rows: 0, label: 0, waiting: 0, pickups: 0, total: null as number | null, pages: 0, partial: false, lines: 0, warehouse: 0, fees: 0 };
  const { data, error } = await db.from('order_tracking').select('order_id, delivery_id, stage, carrier_state, started_at, finished_at')
    .eq('company', 'bosta').is('vendor_id', null).is('finished_at', null).in('stage', ['label', 'waiting']).limit(500);
  if (error) return { result: 'error', reason: 'read', counts };
  const rows = (data ?? []) as any[];
  counts.rows = rows.length;
  // our own «بيك أب» rows (before 0269: without the lines — ج4 then has nothing to move)
  let ours = await db.from('bosta_pickups').select('id, location_id, pickup_id, delivery_id, deliveries, item_ids, lines_done_at, source').order('created_at', { ascending: false }).limit(300);
  if (ours.error && ['42703', 'PGRST204'].includes(ours.error.code)) ours = await db.from('bosta_pickups').select('id, location_id, pickup_id, delivery_id, deliveries').order('created_at', { ascending: false }).limit(300);
  if (ours.error) return { result: 'error', reason: 'read', counts };
  const ourRows = (ours.data ?? []) as any[];
  const waitLines = ourRows.some((r) => !r.lines_done_at && r.pickup_id && ((Array.isArray(r.item_ids) && r.item_ids.length) || r.source === 'warehouse'));
  // 0279: the pickup fees read the account's pickups every pull (a pickup made on Bosta itself costs too); before 0279 nothing to record
  let feeIds: string[] | null = null;
  { const f = await db.from('bosta_pickup_fees').select('pickup_id').gte('day', FEES_FROM).limit(1000); if (!f.error) feeIds = ((f.data ?? []) as any[]).map((r) => String(r.pickup_id)); }
  if (!rows.length && !waitLines && feeIds === null) return { result: 'ok', counts };
  const pickups: any[] = [];
  const seen = new Set<string>();
  let total: number | null = null, done = false, empty = 0;
  for (let n = 0; n < PICKUP_PAGES; n++) {
    let x: { status: number; body: unknown };
    try { x = await reads.page(n); } catch { return { result: 'error', reason: 'unreachable', counts }; }
    if (x.status === 401 || x.status === 403) return { result: 'error', reason: 'bad_key', counts };
    if (x.status < 200 || x.status >= 300) return { result: 'error', reason: 'refused', counts };
    counts.pages++;
    if (total === null) total = pickupTotal(x.body);
    const got = pickupsOf(x.body) as any[];
    let added = 0;
    for (const p of got) if (!seen.has(p.id)) { seen.add(p.id); pickups.push(p); added++; }
    if (got.length < 50 || (total !== null && seen.size >= total)) { done = true; break; }
    // a page with nothing new twice running (the numbering starts at 0 or 1 — Bosta does not say) = the end
    empty = added ? 0 : empty + 1;
    if (empty >= 2) { done = true; break; }
  }
  counts.total = total;
  counts.partial = !done;
  counts.pickups = pickups.length;
  const plan = (pickupPlan(rows, pickups, makerLocsOf(ourRows), oursOf(ourRows)) as { order_id: number; stage: string }[])
    .filter((p) => !counts.partial || p.stage === 'waiting');
  for (const p of plan) {
    const { error: e1 } = await db.from('order_tracking').update({ stage: p.stage, stage_at: opts.now, updated_at: opts.now }).eq('order_id', p.order_id).is('vendor_id', null).is('finished_at', null).in('stage', ['label', 'waiting']);
    if (e1) throw new Error(`tracking write failed (${e1.code ?? 'error'})`);
    const row = rows.find((r) => r.order_id === p.order_id);
    await db.from('order_tracking_events').insert({ order_id: p.order_id, stage: p.stage, carrier_state: row?.carrier_state ?? null, source: 'pull', at: opts.now });
    if (p.stage === 'label') counts.label++; else counts.waiting++;
  }
  // 0279: the pickup fee of every pickup the courier picked up (from FEES_FROM), once a pickup — a partial read still records what it saw
  if (feeIds !== null) {
    for (const f of feesDue(pickups, feeIds) as { id: string; day: string }[]) {
      const { data: res, error: ef } = await db.rpc('bosta_pickup_fee', { p_pickup: f.id, p_day: f.day });
      if (ef) throw new Error(`pickup fee write failed (${ef.code ?? 'error'})`);
      if (res && res.recorded) counts.fees++;
    }
  }
  // ج4: the products of a pickup the courier took — once a pickup (lines_done_at)
  for (const due of linesDue(ourRows, pickups) as { id: number; item_ids: number[] }[]) {
    const { data: mine } = await db.from('order_items').select('order_id').in('id', due.item_ids);
    const orders = [...new Set(((mine ?? []) as any[]).map((l) => l.order_id))];
    const { data: lines, error: e2 } = orders.length
      ? await db.from('order_items').select('id, order_id, vendor_id, status, removed, dropped_at').in('order_id', orders)
      : { data: [], error: null };
    if (e2) continue;
    const plan = linePlan(due.item_ids, lines ?? []) as { id: number; status: string }[];
    for (const status of ['تم الشحن للعميل', 'تم الشحن للمخزن']) {
      const ids = plan.filter((l) => l.status === status).map((l) => l.id);
      if (!ids.length) continue;
      const { error: e3 } = await db.from('order_items').update({ status }).in('id', ids).in('status', LINE_MOVABLE as unknown as string[]);
      if (e3) throw new Error(`lines write failed (${e3.code ?? 'error'})`);
      counts.lines += ids.length;
    }
    await db.from('bosta_pickups').update({ lines_done_at: opts.now }).eq('id', due.id);
  }
  // د2: a warehouse pickup the courier took — its pieces leave the hub, its products and orders move (one SQL transaction, once)
  for (const id of warehouseDue(ourRows, pickups) as number[]) {
    const { data: moved, error: e4 } = await db.rpc('bosta_warehouse_shipped', { p_pickup: id });
    if (e4) continue;
    counts.warehouse++;
    const ids = (Array.isArray(moved) ? moved : []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (ids.length && opts.shipped) { try { await opts.shipped(ids); } catch { /* the site's status stays; ours is «قيد الشحن» */ } }
  }
  return { result: 'ok', counts };
}
