// the tracking's Bosta side (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 1): read the state of the open
// Bosta shipments from Bosta with our key (the plugin's own read — POST deliveries/woocommerce-data { deliveriesIds }) and move each
// order_tracking row on (trackStep), one order_tracking_events row a change. Used by woo-sync bosta_track (the 30-minute pull) and by
// bosta-hook (Bosta's call — a nudge: the state always comes from this read, never from the call). Nothing about a customer is read or
// written; the answer gives counts and Bosta's words only.
// deno-lint-ignore-file no-explicit-any
import { BOSTA_MAX, moneyOf, stageOf, statesOf, trackStep } from './bosta.js';

const known = (w: string) => stageOf(w) !== null || w.toLowerCase() === 'archived';
type Read = (ids: string[]) => Promise<{ status: number; body: unknown }>;
export type TrackOnly = { ids?: string[]; tracking?: string[] };

export async function trackRun(db: any, read: Read, opts: { source: 'pull' | 'hook'; now: string; only?: TrackOnly; limit?: number }) {
  const cols = 'order_id, delivery_id, tracking, stage, carrier_state, finished_at';
  const base = () => db.from('order_tracking').select(cols).eq('company', 'bosta').is('finished_at', null);
  const found: any[] = [];
  const only = opts.only;
  if (only) {
    const ids = (only.ids ?? []).filter((x) => /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 20);
    const tr = (only.tracking ?? []).filter((x) => /^[0-9A-Za-z-]{1,40}$/.test(x)).slice(0, 20);
    for (const [col, list] of [['delivery_id', ids], ['tracking', tr]] as [string, string[]][]) {
      if (!list.length) continue;
      const { data, error } = await base().in(col, list).limit(40);
      if (error) throw new Error(`tracking read failed (${error.code ?? 'error'})`);
      for (const r of (data ?? []) as any[]) if (!found.some((f) => f.order_id === r.order_id)) found.push(r);
    }
  } else {
    const { data, error } = await base().order('checked_at', { ascending: true, nullsFirst: true }).limit(opts.limit ?? 200);
    if (error) throw new Error(`tracking read failed (${error.code ?? 'error'})`);
    found.push(...((data ?? []) as any[]));
  }
  const data = found;
  const rows = data.filter((r) => typeof r.delivery_id === 'string');
  const counts = { read: 0, moved: 0, finished: 0, missing: 0, no_delivery: data.length - rows.length };
  const unknown = new Set<string>();
  let refused: number | null = null;
  for (let i = 0; i < rows.length; i += BOSTA_MAX) {
    const part = rows.slice(i, i + BOSTA_MAX);
    const x = await read(part.map((r) => r.delivery_id));
    if (x.status === 401 || x.status === 403) { refused = x.status; break; }
    if (x.status < 200 || x.status >= 300) { refused = x.status; break; }
    const states = statesOf(x.body) as Record<string, { tracking: string | null; state: string | null }>;
    for (const r of part) {
      const a = states[r.delivery_id];
      if (!a || !a.state) { counts.missing++; continue; }
      counts.read++;
      const step = trackStep(r, a.state) as { stage: string | null; carrier_state: string; finished: boolean } | null;
      if (!step) { await db.from('order_tracking').update({ checked_at: opts.now }).eq('order_id', r.order_id); continue; }
      if (!known(step.carrier_state)) unknown.add(step.carrier_state);
      const patch: Record<string, unknown> = { carrier_state: step.carrier_state, checked_at: opts.now, updated_at: opts.now };
      if (step.stage !== r.stage) { patch.stage = step.stage; patch.stage_at = opts.now; }
      if (step.finished && !r.finished_at) { patch.finished_at = opts.now; counts.finished++; }
      const { error: e1 } = await db.from('order_tracking').update(patch).eq('order_id', r.order_id).is('finished_at', null);
      if (e1) throw new Error(`tracking write failed (${e1.code ?? 'error'})`);
      await db.from('order_tracking_events').insert({ order_id: r.order_id, stage: step.stage, carrier_state: step.carrier_state, source: opts.source, at: opts.now });
      counts.moved++;
    }
  }
  return { result: refused ? 'error' : 'ok', ...(refused ? { reason: refused === 401 || refused === 403 ? 'bad_key' : 'refused' } : {}), counts, unknown: [...unknown].slice(0, 20) };
}

// task 5 (decision 12 — Safwat 12 Dec: «إيداع بالصافي بس», «من النهارده وجاي»): the delivered Bosta shipments whose money is not
// recorded yet (tracking_bosta_due — 0239) → one GET of each delivery (Bosta's own collection and fees, moneyOf) → its net in «حساب بوسطة»
// (tracking_bosta_money). A shipment Bosta does not answer for waits for the next pull; a refused key stops the run. Counts only back.
type ReadOne = (id: string) => Promise<{ status: number; body: unknown }>;
export async function moneyRun(db: any, readOne: ReadOne, opts: { limit?: number } = {}) {
  const counts = { due: 0, recorded: 0, waiting: 0, skipped: 0 };
  const { data, error } = await db.rpc('tracking_bosta_due', { p_limit: opts.limit ?? 10 });
  if (error) return { result: error.code === 'PGRST202' || error.code === '42883' ? 'not_ready' : 'error', counts };
  const rows = ((data ?? []) as any[]).filter((r) => typeof r.delivery_id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.delivery_id));
  counts.due = rows.length;
  for (const r of rows) {
    const x = await readOne(r.delivery_id);
    if (x.status === 401 || x.status === 403) return { result: 'error', reason: 'bad_key', counts };
    const m = x.status >= 200 && x.status < 300 ? moneyOf(x.body) : null;
    if (!m) { counts.waiting++; continue; }
    const { data: res, error: e2 } = await db.rpc('tracking_bosta_money', { p_order: r.order_id, p_cod: m.cod, p_fees: m.fees });
    if (e2) throw new Error(`bosta money write failed (${e2.code ?? 'error'})`);
    if (res && res.recorded) counts.recorded++; else counts.skipped++;
  }
  return { result: 'ok', counts };
}
