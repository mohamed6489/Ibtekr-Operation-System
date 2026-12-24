// the tracking's Bosta side (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 1): read the state of the open
// Bosta shipments from Bosta with our key (the plugin's own read — POST deliveries/woocommerce-data { deliveriesIds }) and move each
// order_tracking row on (trackStep), one order_tracking_events row a change. Used by woo-sync bosta_track (the 30-minute pull) and by
// bosta-hook (Bosta's call — a nudge: the state always comes from this read, never from the call). Nothing about a customer is read or
// written; the answer gives counts and Bosta's words only.
// deno-lint-ignore-file no-explicit-any
import { BOSTA_MAX, GONE_WORD, goneOf, infoOf, isReturnType, moneyOf, oneStateOf, restage, stageOf, statesOf, trackStep } from './bosta.js';

const known = (w: string) => stageOf(w) !== null || w.toLowerCase() === 'archived';
type Read = (ids: string[]) => Promise<{ status: number; body: unknown }>;
type ReadOne = (id: string) => Promise<{ status: number; body: unknown }>;
export type TrackOnly = { ids?: string[]; tracking?: string[] };
// decision 35 (19 Dec): a delivery the read drops is asked by its own GET (one: deliveries/business/{trackingNumber}) — «Delivery not
// found» = gone at Bosta (terminated) → Terminated, «اتلغت», finished; a state there moves the row as the read would. GONE_MAX a run.
export const GONE_MAX = 10;

export async function trackRun(db: any, read: Read, opts: { source: 'pull' | 'hook'; now: string; only?: TrackOnly; limit?: number; one?: ReadOne }) {
  // decision 42: the row's delivery type (0293 — infoRun keeps it) reads a return's words back; before 0293 the read goes on without it
  let cols = 'order_id, delivery_id, tracking, stage, carrier_state, carrier_type, finished_at';
  const base = () => db.from('order_tracking').select(cols).eq('company', 'bosta').is('vendor_id', null).is('finished_at', null); // 0268: the whole shipment (a part is a maker's)
  const ask = async (q: () => any) => { const x = await q(); if (!x.error || x.error.code !== '42703' || !cols.includes('carrier_type')) return x; cols = cols.replace(', carrier_type', ''); return await q(); };
  const found: any[] = [];
  const only = opts.only;
  if (only) {
    const ids = (only.ids ?? []).filter((x) => /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 20);
    const tr = (only.tracking ?? []).filter((x) => /^[0-9A-Za-z-]{1,40}$/.test(x)).slice(0, 20);
    for (const [col, list] of [['delivery_id', ids], ['tracking', tr]] as [string, string[]][]) {
      if (!list.length) continue;
      const { data, error } = await ask(() => base().in(col, list).limit(40));
      if (error) throw new Error(`tracking read failed (${error.code ?? 'error'})`);
      for (const r of (data ?? []) as any[]) if (!found.some((f) => f.order_id === r.order_id)) found.push(r);
    }
  } else {
    // usage plan decision 20: a row that did not move is not written, so its checked_at stays — every open row is read each run (the
    // order only puts the never-moved first); 1000 is far over the open Bosta shipments (≈ 30 on live, 23 Dec)
    const { data, error } = await ask(() => base().order('checked_at', { ascending: true, nullsFirst: true }).limit(opts.limit ?? 1000));
    if (error) throw new Error(`tracking read failed (${error.code ?? 'error'})`);
    found.push(...((data ?? []) as any[]));
  }
  const data = found;
  const rows = data.filter((r) => typeof r.delivery_id === 'string');
  const counts = { read: 0, moved: 0, finished: 0, missing: 0, gone: 0, no_delivery: data.length - rows.length };
  const unknown = new Set<string>();
  let refused: number | null = null;
  const step = async (r: any, word: string) => {
    const s = trackStep(r, word) as { stage: string | null; carrier_state: string; finished: boolean } | null;
    // usage plan decision 20: Bosta's word did not move the row → nothing is written. A write of checked_at alone was an «orders» signal
    // (0236's trigger) — every open page read that order again, and the period's sales, for every open shipment twice an hour
    if (!s) return;
    if (!known(s.carrier_state)) unknown.add(s.carrier_state);
    const patch: Record<string, unknown> = { carrier_state: s.carrier_state, checked_at: opts.now, updated_at: opts.now };
    if (s.stage !== r.stage) { patch.stage = s.stage; patch.stage_at = opts.now; }
    if (s.finished && !r.finished_at) { patch.finished_at = opts.now; counts.finished++; }
    const { error: e1 } = await db.from('order_tracking').update(patch).eq('order_id', r.order_id).is('vendor_id', null).is('finished_at', null);
    if (e1) throw new Error(`tracking write failed (${e1.code ?? 'error'})`);
    await db.from('order_tracking_events').insert({ order_id: r.order_id, stage: s.stage, carrier_state: s.carrier_state, source: opts.source, at: opts.now });
    counts.moved++;
  };
  const dropped: any[] = [];
  for (let i = 0; i < rows.length; i += BOSTA_MAX) {
    const part = rows.slice(i, i + BOSTA_MAX);
    const x = await read(part.map((r) => r.delivery_id));
    if (x.status === 401 || x.status === 403) { refused = x.status; break; }
    if (x.status < 200 || x.status >= 300) { refused = x.status; break; }
    const states = statesOf(x.body) as Record<string, { tracking: string | null; state: string | null }>;
    for (const r of part) {
      const a = states[r.delivery_id];
      if (!a || !a.state) { counts.missing++; dropped.push(r); continue; }
      counts.read++;
      await step(r, a.state);
    }
  }
  // the read worked with this key, so an answer of the GET is about that one delivery — a refusal there leaves the row as it was
  if (!refused && opts.one) {
    for (const r of dropped.slice(0, GONE_MAX)) {
      const id = typeof r.tracking === 'string' && /^[0-9A-Za-z-]{1,40}$/.test(r.tracking) ? r.tracking : r.delivery_id;
      let x: { status: number; body: unknown };
      try { x = await opts.one(String(id)); } catch { continue; }
      const word = goneOf(x.status, x.body) ? GONE_WORD : x.status >= 200 && x.status < 300 ? oneStateOf(x.body) as string | null : null;
      if (!word) continue;
      counts.missing--; counts.read++; if (word === GONE_WORD) counts.gone++;
      await step(r, word);
    }
  }
  return { result: refused ? 'error' : 'ok', ...(refused ? { reason: refused === 401 || refused === 403 ? 'bad_key' : 'refused' } : {}), counts, unknown: [...unknown].slice(0, 20) };
}

// task 5 (decision 12 — Safwat 12 Dec: «إيداع بالصافي بس», «من النهارده وجاي»): the delivered Bosta shipments whose money is not
// recorded yet (tracking_bosta_due — 0239) → one GET of each delivery (Bosta's own collection and fees, moneyOf) → its net in «حساب بوسطة»
// (tracking_bosta_money). A shipment Bosta does not answer for waits for the next pull; a refused key stops the run. Counts only back.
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

// decision 40 (Safwat 22 Dec — the tracking table like Bosta's): the carrier's own info on Bosta's shipments — the size, the attempts,
// the promised days, the cash it collects, its own times (0286's columns, infoOf) — one GET each (deliveries/business/{id}, the money
// run's own read): the open ones, and the ones finished in the last day whose info is older than their finish, the stalest first,
// INFO_MAX a run, each at most every INFO_EVERY_MS. The state read before it worked with this key, so a 401 / 403 here is about that one
// delivery (left; three in a row end the run's reads); a 429 ends them too (the next pull goes on). A write that fails is counted,
// never thrown — the info sits beside the stage, it is not part of it. Before 0286 the read answers not_ready and nothing is asked.
export const INFO_MAX = 40;
// the info columns infoOf fills (0286 / 0293) — the row's own are read with it and compared (usage plan decision 20): times as instants,
// numbers as numbers, the rest as they are
const INFO_COLS = ['pkg_size', 'pkg_type', 'pkg_handling', 'pkg_weight', 'attempts', 'promise_at', 'promise_max_at', 'promise_late', 'carrier_cod', 'carrier_created_at', 'carrier_updated_at', 'area_city', 'area_zone'];
const INFO_TIMES = new Set(['promise_at', 'promise_max_at', 'carrier_created_at', 'carrier_updated_at']);
export const sameInfo = (row: any, info: Record<string, unknown>): boolean => Object.keys(info).every((k) => {
  const a = info[k] ?? null, b = row?.[k] ?? null;
  if (a === null || b === null) return a === b;
  if (INFO_TIMES.has(k)) return Date.parse(String(a)) === Date.parse(String(b));
  if (typeof a === 'number') return Number(b) === a;
  return a === b;
});
export const INFO_EVERY_MS = 25 * 60000;
const DAY_MS = 86400000;
// Decision 42 (23 Dec): the same GET says the delivery's type (Send · Return to Origin) — kept as carrier_type (0293) — and the row's own
// word is read again with it (restage): a delivery Bosta turned into a return walks its words back as «returning», and a «Picked up» the
// old table called «picked» becomes «out» — a new name for the stage the word was at all along (its time stays, the step that began it
// takes the name). The first time a Send delivery's type is known, its past «Picked up» steps read «out» too (they were the courier
// carrying it to the customer); a return's past steps before its current one stay as they were.
export async function infoRun(db: any, readOne: ReadOne, opts: { now: string; limit?: number }) {
  const counts = { due: 0, read: 0, written: 0, same: 0, missing: 0, refused: 0, failed: 0, restaged: 0 };
  const now = Date.parse(opts.now);
  const { data, error } = await db.from('order_tracking').select('order_id, delivery_id, stage, carrier_state, carrier_type, finished_at, info_at, ' + INFO_COLS.join(', ')).eq('company', 'bosta').is('vendor_id', null)
    .or('finished_at.is.null,finished_at.gte.' + new Date(now - DAY_MS).toISOString()).limit(400);
  if (error) return { result: error.code === '42703' ? 'not_ready' : 'error', counts };
  const at = (v: unknown) => Date.parse(String(v ?? '')) || 0;
  const due = ((data ?? []) as any[]).filter((r) => typeof r.delivery_id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(r.delivery_id))
    .filter((r) => !r.info_at || now - at(r.info_at) >= INFO_EVERY_MS || (r.finished_at && at(r.info_at) < at(r.finished_at)))
    .sort((a, b) => at(a.info_at) - at(b.info_at)).slice(0, opts.limit ?? INFO_MAX);
  counts.due = due.length;
  let refusedRow = 0;
  for (const r of due) {
    let x: { status: number; body: unknown };
    try { x = await readOne(r.delivery_id); } catch { counts.failed++; continue; }
    if (x.status === 429) return { result: 'ok', reason: 'busy', counts };
    if (x.status === 401 || x.status === 403) { counts.refused++; if (++refusedRow >= 3) return { result: 'ok', reason: 'refused', counts }; continue; }
    refusedRow = 0;
    const info = x.status >= 200 && x.status < 300 ? infoOf(x.body) : null;
    if (!info) { counts.missing++; continue; }
    counts.read++;
    // usage plan decision 20: the same info as the row holds is not written (each write is an «orders» signal to every open page) — but
    // a finished one is marked read once (info_at), or it would be asked again every run for a day
    if (sameInfo(r, info) && !(r.finished_at && at(r.info_at) < at(r.finished_at))) counts.same++;
    else {
      const { error: e } = await db.from('order_tracking').update({ ...info, info_at: opts.now }).eq('order_id', r.order_id).is('vendor_id', null);
      if (e) { counts.failed++; continue; }
      counts.written++;
    }
    // the stage moves only on the row as it was read — Bosta's call (bosta-hook) may have moved or finished it while Bosta answered.
    // A restage names the stage the word was at all along, it is no move: the stage's time stays the word's own (stage_at — «واقفة»
    // counts from it), and the step that began it in «سجل الشحنة» takes the new name (a row with no such step gets one, now)
    const rs = restage({ ...r, carrier_type: info.carrier_type ?? r.carrier_type ?? null }) as { stage: string; finished: boolean } | null;
    if (rs) {
      const mv: Record<string, unknown> = { stage: rs.stage, updated_at: opts.now };
      if (rs.finished) mv.finished_at = opts.now;
      let q = db.from('order_tracking').update(mv).eq('order_id', r.order_id).is('vendor_id', null).is('finished_at', null).eq('carrier_state', r.carrier_state);
      q = r.stage == null ? q.is('stage', null) : q.eq('stage', r.stage);
      const { data: moved, error: me } = await q.select('order_id');
      if (!me && Array.isArray(moved) && moved.length) {
        counts.restaged++;
        let lq = db.from('order_tracking_events').select('id').eq('order_id', r.order_id).is('vendor_id', null).eq('carrier_state', r.carrier_state);
        lq = r.stage == null ? lq.is('stage', null) : lq.eq('stage', r.stage);
        const { data: began } = await lq.order('at', { ascending: false }).limit(1);
        const step = Array.isArray(began) && began[0] ? began[0].id : null;
        if (step != null) await db.from('order_tracking_events').update({ stage: rs.stage }).eq('id', step);
        else await db.from('order_tracking_events').insert({ order_id: r.order_id, stage: rs.stage, carrier_state: r.carrier_state, source: 'pull', at: opts.now });
      }
    }
    if (!r.carrier_type && info.carrier_type && !isReturnType(info.carrier_type)) {
      await db.from('order_tracking_events').update({ stage: 'out' }).eq('order_id', r.order_id).is('vendor_id', null).eq('stage', 'picked').eq('carrier_state', 'Picked up');
    }
  }
  return { result: 'ok', counts };
}
