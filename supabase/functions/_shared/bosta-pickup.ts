// Shipping plan decision 36 (Safwat 19 Dec): the pull's pickup pass — the open Bosta shipments whose word is still Bosta's first word
// («Pickup requested» / «Created») go to «label» («لسه مفيش بيك أب») or «waiting» («مستني المندوب») by Bosta's open pickup
// requests (_shared/bosta-pickup.js). Read only on Bosta: GET pickups/search. A read that fails changes nothing
// (the rows stay as they are); each change is one order_tracking_events row (source «pull»). Counts only back — no customer data.
// deno-lint-ignore-file no-explicit-any
import { makerLocsOf, oursOf, pickupPlan, pickupsOf } from './bosta-pickup.js';

type Read = () => Promise<{ status: number; body: unknown }>;
export const PICKUP_PAGES = 2; // 50 a page — the newest pickups; an older one cannot cover today's shipment anyway
export async function pickupRun(db: any, reads: { page: (n: number) => ReturnType<Read> }, opts: { now: string }) {
  const counts = { rows: 0, label: 0, waiting: 0, pickups: 0 };
  const { data, error } = await db.from('order_tracking').select('order_id, delivery_id, stage, carrier_state, started_at, finished_at')
    .eq('company', 'bosta').is('finished_at', null).in('stage', ['label', 'waiting']).limit(500);
  if (error) return { result: 'error', reason: 'read', counts };
  const rows = (data ?? []) as any[];
  counts.rows = rows.length;
  if (!rows.length) return { result: 'ok', counts };
  const pickups: any[] = [];
  for (let n = 0; n < PICKUP_PAGES; n++) {
    let x: { status: number; body: unknown };
    try { x = await reads.page(n); } catch { return { result: 'error', reason: 'unreachable', counts }; }
    if (x.status === 401 || x.status === 403) return { result: 'error', reason: 'bad_key', counts };
    if (x.status < 200 || x.status >= 300) return { result: 'error', reason: 'refused', counts };
    const got = pickupsOf(x.body) as any[];
    pickups.push(...got);
    if (got.length < 50) break;
  }
  counts.pickups = pickups.length;
  const { data: ourRows, error: e0 } = await db.from('bosta_pickups').select('location_id, pickup_id, delivery_id, deliveries').order('created_at', { ascending: false }).limit(300);
  if (e0) return { result: 'error', reason: 'read', counts };
  const plan = pickupPlan(rows, pickups, makerLocsOf(ourRows ?? []), oursOf(ourRows ?? [])) as { order_id: number; stage: string }[];
  for (const p of plan) {
    const { error: e1 } = await db.from('order_tracking').update({ stage: p.stage, stage_at: opts.now, updated_at: opts.now }).eq('order_id', p.order_id).is('finished_at', null).in('stage', ['label', 'waiting']);
    if (e1) throw new Error(`tracking write failed (${e1.code ?? 'error'})`);
    const row = rows.find((r) => r.order_id === p.order_id);
    await db.from('order_tracking_events').insert({ order_id: p.order_id, stage: p.stage, carrier_state: row?.carrier_state ?? null, source: 'pull', at: opts.now });
    if (p.stage === 'label') counts.label++; else counts.waiting++;
  }
  return { result: 'ok', counts };
}
