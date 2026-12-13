// The makers' execution limits (Safwat 13 Dec — docs/superpowers/plans/2026-12-13-maker-exec.md, 0246): a maker's work in hand = the
// orders his «قيد التنفيذ» products are in and their pieces; reaching either limit puts his published products to draft on the site
// (woo-sync exec_tick), within `warn` of a limit tells the team first («near»), and both under the limit by `back` asks the team to bring
// his products back («back» — a person decides: woo-sync exec_resume). The same rules on the page: app/js/adapter/maker-exec.js (IBMakerExec) reads its
// numbers from here's defaults (a test compares EXEC_DEF).

export const EXEC_DEF = Object.freeze({ on: false, orders: 8, pieces: 8, warn: 2, back: 2 });
const n = (v, lo, hi, d) => { const x = Number(v); return Number.isInteger(x) && x >= lo && x <= hi ? x : d; };

/** The settings row «makers».exec → the rules, every number in its range (a missing or broken one = the default). */
export function execRules(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return { on: r.on === true, orders: n(r.orders, 1, 999, EXEC_DEF.orders), pieces: n(r.pieces, 1, 999, EXEC_DEF.pieces), warn: n(r.warn, 0, 50, EXEC_DEF.warn), back: n(r.back, 1, 50, EXEC_DEF.back) };
}

/** A maker's own limits (vendors.exec_orders_max / exec_pieces_max; null = the rules' default). */
export const limitsOf = (rules, v) => ({ o: n(v && v.exec_orders_max, 1, 999, rules.orders), p: n(v && v.exec_pieces_max, 1, 999, rules.pieces) });

/** Where a maker stands: reached (either limit), near (within `warn`, not reached), under (both ≤ limit − back). */
export function standing(rules, lim, c) {
  const o = Number(c && c.orders) || 0; const p = Number(c && c.pieces) || 0;
  const reached = o >= lim.o || p >= lim.p;
  const near = !reached && rules.warn > 0 && (o >= lim.o - rules.warn || p >= lim.p - rules.warn);
  const under = o <= lim.o - rules.back && p <= lim.p - rules.back;
  return { orders: o, pieces: p, reached, near, under };
}

/**
 * One maker's step on a tick: what to change on his maker_exec row, the event to write, and whether to put his products to draft.
 * row = his maker_exec row or null; nowIso = the tick's time. Never pauses twice; after «رجّع المنتجات» while still at the limit
 * (armed = false) no new pause until he is under it first.
 */
export function execStep(rules, lim, counts, row, nowIso) {
  const r = row || { near_at: null, paused_at: null, back_at: null, armed: true };
  const s = standing(rules, lim, counts);
  const patch = {};
  if (r.paused_at) {
    if (s.under && !r.back_at) return { s, patch: { back_at: nowIso }, event: 'back', pause: false };
    if (!s.under && r.back_at) return { s, patch: { back_at: null }, event: null, pause: false };
    return { s, patch: null, event: null, pause: false };
  }
  if (r.armed === false && !s.reached) patch.armed = true;
  const armed = r.armed !== false || patch.armed === true;
  if (s.reached && armed) return { s, patch: { ...patch, paused_at: nowIso, orders: s.orders, pieces: s.pieces, back_at: null }, event: 'paused', pause: true };
  if (s.near && !r.near_at) return { s, patch: { ...patch, near_at: nowIso }, event: 'near', pause: false };
  if (!s.near && !s.reached && r.near_at) patch.near_at = null;
  return { s, patch: Object.keys(patch).length ? patch : null, event: null, pause: false };
}

/** The ids to put to draft: the maker's published products in the mirror (each language's row — the translation follows by its own id). */
export const draftable = (rows) => [...new Set((rows || []).filter((x) => x && String(x.status) === 'publish').map((x) => Number(x.id)).filter((x) => Number.isInteger(x) && x > 0))];

/** The ids to publish again: the ones this system put to draft that are still draft in the mirror (one somebody changed since stays). */
export const restorable = (ids, rows) => { const draft = new Set((rows || []).filter((x) => x && String(x.status) === 'draft').map((x) => Number(x.id))); return (ids || []).map(Number).filter((x) => draft.has(x)); };
