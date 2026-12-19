// «شحن مع… › بوسطة» = the maker's pickup (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-ship-money-pickup.md phase ج, decisions 18–21;
// task ج1). Pure (the page only — the server keeps the lines it is handed). From the orders picked and one maker:
//   · makersOf(orders)              the makers in the selection (decision 18: more than one = pick one first; the rest stays picked)
//   · plan(orders, vendorId)        → { toCustomer: [order ids], toWarehouse: { orders: [ids], note: 'IB-1 · IB-2', parcels }, lines: [item
//                                   ids], skipped: [{ id, why }] }:
//       a one-maker order goes to its customer straight from him (its own waybill — one already on Bosta goes with its waybill, decision 21);
//       his products in group orders go to the warehouse on one waybill whose note is the orders' numbers and its cartons their count
//       (decision 19); every live product of his (any status) is in, but a cancelled one, one taken from the warehouse, or one shipped /
//       arrived / sent back already (decision 20).
// An order: { id, trk (Bosta tracking, '' none), subs: [{ itemId, vendorId, vendor, ss (the product status), pulled, qty }] }.
(function (root) {
  'use strict';
  const DONE = ['تم الشحن للمخزن', 'تم الشحن للعميل', 'وصل المخزن', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'مرتجع للمورد'];
  const live = (s) => !!s && s.vendorId && s.ss !== 'ملغي';
  const takes = (s) => live(s) && !s.pulled && !DONE.includes(s.ss);
  function makersOf(orders) {
    const m = new Map();
    for (const o of orders || []) for (const s of (o && o.subs) || []) if (takes(s) && !m.has(String(s.vendorId))) m.set(String(s.vendorId), { id: String(s.vendorId), name: String(s.vendor || 'مبتكر') });
    return [...m.values()];
  }
  function plan(orders, vendorId) {
    const vid = String(vendorId || ''); const out = { toCustomer: [], existing: [], toWarehouse: { orders: [], note: '', parcels: 0 }, lines: [], skipped: [] };
    for (const o of orders || []) {
      if (!o || !Array.isArray(o.subs)) continue;
      const makers = new Set(o.subs.filter(live).map((s) => String(s.vendorId)));
      const mine = o.subs.filter((s) => String(s.vendorId) === vid && takes(s));
      if (!makers.has(vid)) continue; // not his order: stays picked for another maker
      if (!mine.length) { out.skipped.push({ id: String(o.id), why: 'nothing' }); continue; } // his products are cancelled / in the warehouse / shipped
      if (makers.size === 1) { out.toCustomer.push(String(o.id)); if (o.trk) out.existing.push(String(o.id)); }
      else { out.toWarehouse.orders.push(String(o.id)); out.toWarehouse.parcels += mine.reduce((t, s) => t + Math.max(1, Number(s.qty) || 1), 0); }
      mine.forEach((s) => out.lines.push(String(s.itemId)));
    }
    out.toWarehouse.note = out.toWarehouse.orders.map((id) => 'IB-' + id).join(' · ').slice(0, 300);
    out.toWarehouse.parcels = Math.min(99, out.toWarehouse.parcels);
    return out;
  }
  // phase د (decision 26): «من المخزن» — the orders not on Bosta yet with products in the warehouse; every live product there first, the
  // rest with «ناقص N» (live products not in the warehouse yet). An order: { id, trk, st (its status), subs }.
  const IN_HUB = ['وصل المخزن', 'جاهز للشحن من المخزن للعميل'];
  const OPEN = ['جاري التنفيذ', 'جاهز للشحن', 'معلّق', 'قيد الانتظار', ''];
  function warehouseSuggest(orders) {
    const out = [];
    for (const o of orders || []) {
      if (!o || o.trk || !Array.isArray(o.subs) || (o.st && !OPEN.includes(o.st))) continue;
      const lv = o.subs.filter((s) => s && s.ss !== 'ملغي' && !['تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'مرتجع للمورد'].includes(s.ss));
      const here = lv.filter((s) => IN_HUB.includes(s.ss) || s.pulled).length;
      if (!here) continue;
      out.push({ id: String(o.id), missing: lv.length - here });
    }
    return out.sort((x, y) => x.missing - y.missing || Number(y.id) - Number(x.id));
  }
  const api = Object.freeze({ DONE, IN_HUB, makersOf, plan, warehouseSuggest });
  if (typeof module === 'object' && module.exports) module.exports = api; else root.IBPickupPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
