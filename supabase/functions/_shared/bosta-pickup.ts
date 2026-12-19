// Shipping plan decision 36 (Safwat 19 Dec): the pull's pickup pass — the open Bosta shipments whose word is still Bosta's first word
// («Pickup requested» / «Created») go to «label» («لسه مفيش بيك أب») or «waiting» («مستني المندوب») by Bosta's open pickup
// requests (_shared/bosta-pickup.js). Read only on Bosta: GET pickups/search. A read that fails changes nothing
// (the rows stay as they are); each change is one order_tracking_events row (source «pull»). Counts only back — no customer data.
// deno-lint-ignore-file no-explicit-any
import { makerLocsOf, oursOf, pickupPlan, pickupTotal, pickupsOf } from './bosta-pickup.js';

type Read = () => Promise<{ status: number; body: unknown }>;
// Safwat 19 Dec («وسّع القراية لكل طلبات البيك أب»): every pickup on the account, page after page (50 a page) until Bosta's
// total is read or a page comes back short — Bosta's order is not documented, so two pages could miss the open one.
// PICKUP_PAGES is a safety cap only; a read stopped by it is «partial»: then no shipment is moved to «label» (a pickup not
// read could cover it) — the «waiting» moves still happen.
export const PICKUP_PAGES = 40;
export async function pickupRun(db: any, reads: { page: (n: number) => ReturnType<Read> }, opts: { now: string }) {
  const counts = { rows: 0, label: 0, waiting: 0, pickups: 0, total: null as number | null, pages: 0, partial: false };
  const { data, error } = await db.from('order_tracking').select('order_id, delivery_id, stage, carrier_state, started_at, finished_at')
    .eq('company', 'bosta').is('vendor_id', null).is('finished_at', null).in('stage', ['label', 'waiting']).limit(500);
  if (error) return { result: 'error', reason: 'read', counts };
  const rows = (data ?? []) as any[];
  counts.rows = rows.length;
  if (!rows.length) return { result: 'ok', counts };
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
  const { data: ourRows, error: e0 } = await db.from('bosta_pickups').select('location_id, pickup_id, delivery_id, deliveries').order('created_at', { ascending: false }).limit(300);
  if (e0) return { result: 'error', reason: 'read', counts };
  const plan = (pickupPlan(rows, pickups, makerLocsOf(ourRows ?? []), oursOf(ourRows ?? [])) as { order_id: number; stage: string }[])
    .filter((p) => !counts.partial || p.stage === 'waiting');
  for (const p of plan) {
    const { error: e1 } = await db.from('order_tracking').update({ stage: p.stage, stage_at: opts.now, updated_at: opts.now }).eq('order_id', p.order_id).is('vendor_id', null).is('finished_at', null).in('stage', ['label', 'waiting']);
    if (e1) throw new Error(`tracking write failed (${e1.code ?? 'error'})`);
    const row = rows.find((r) => r.order_id === p.order_id);
    await db.from('order_tracking_events').insert({ order_id: p.order_id, stage: p.stage, carrier_state: row?.carrier_state ?? null, source: 'pull', at: opts.now });
    if (p.stage === 'label') counts.label++; else counts.waiting++;
  }
  return { result: 'ok', counts };
}
