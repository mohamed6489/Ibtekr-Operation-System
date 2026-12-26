// «جديد» on a model (docs/superpowers/plans/2026-12-23-ai-models-live.md decision 1 — Safwat 23 Dec: «يظهر ويشتغل لوحده»): each live
// list a platform gives (Magnific's account images / video, Higgsfield's catalog) keeps the day it first saw each model, and a model is
// new for a week from that day. The first reading of a platform marks nothing (every model it has is old). Pure.
//   seenWith(first, ids, now) → the map to keep: { id: the day it was first seen }
//   newsOf(first, now, days = NEW_DAYS) → the ids first seen less than `days` ago

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const NEW_DAYS = 7;
export const OLD = '2000-01-01T00:00:00.000Z';

export function seenWith(first, ids, now) {
  const had = isObj(first) && Object.keys(first).length > 0;
  const out = {};
  for (const id of Array.isArray(ids) ? ids : []) {
    if (typeof id !== 'string' || !id) continue;
    out[id] = had && typeof first[id] === 'string' ? first[id] : had ? now : OLD;
  }
  return out;
}

export function newsOf(first, now, days = NEW_DAYS) {
  if (!isObj(first)) return [];
  const t = Date.parse(now); if (!Number.isFinite(t)) return [];
  return Object.keys(first).filter((id) => { const s = Date.parse(first[id]); return Number.isFinite(s) && t - s >= 0 && t - s < days * 864e5; }).sort();
}
