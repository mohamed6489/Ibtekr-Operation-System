/* Ibtekr — a request's state the way the member reads it (Safwat 28 Nov — «في حالة طلبات الاجازة او السلفة او الراحة بتبقا الحالات مفتوح
   و مرفوض و مقبول»; docs/superpowers/plans/2026-11-28-hr-requests.md decision 2). Not a block.
     A team request that carries an HR request (leave / advance / rest period / special — IBHR.data.requests by its ticket) or an overtime
     (IBHR.data.overtime by its ticket) is read by that request: «مفتوح» until it is decided, then «مقبول» / «مرفوض» («اتلغى» when its
     member took it back). Any other request keeps its own states (U.TicketStatus).
     IBReqState.of(ticket)        → { kind: 'hr' | 'ot', row, key: 'open' | 'yes' | 'no' | 'off', label, cls } | null
     IBReqState.ofRow(kind, row)  → the same for the HR row itself
     IBReqState.find(ref)         → { t, rq, ot } for { code: 'TKT-0120' } | { hr: 'HR-0091' } | { ot: 'OT-0007' } (what the member sees)
     IBReqState.canDecide(st)     → the member may answer it here: open, not his own (the admin's own too), and his to decide (the admin, hr.approve F or the
                                    member's direct manager; a rest day worked the admin's — the server checks again)
     IBReqState.el(ticket)        → the status chip (the kit's .tstatus look): the request's state, else the ticket's own. */
(function (root) {
  'use strict';
  const HR_OPEN = ['جديد', 'قيد المراجعة']; // block 15's PENDING
  const LABEL = { open: 'مفتوح', yes: 'مقبول', no: 'مرفوض', off: 'اتلغى' };
  const CLS = { open: 'open', yes: 'resolved', no: 'rejected', off: 'closed' };
  const data = () => (root.IBHR && root.IBHR.data) || {};
  const keyOf = (kind, row) => {
    if (!row) return null;
    if (kind === 'ot') return row.status === 'مستني' ? 'open' : row.status === 'اتضاف' ? 'yes' : 'no';
    return HR_OPEN.includes(row.status) ? 'open' : row.status === 'موافق' ? 'yes' : row.status === 'مرفوض' ? 'no' : row.status === 'اتلغى' ? 'off' : 'open';
  };
  function ofRow(kind, row) { const key = keyOf(kind, row); return key ? { kind, row, key, label: LABEL[key], cls: CLS[key] } : null; }
  function of(t) {
    if (!t || !t.id) return null; const d = data();
    const rq = (d.requests || []).find((r) => r.ticket === t.id); if (rq) return ofRow('hr', rq);
    const ot = (d.overtime || []).find((o) => o.ticket === t.id); return ot ? ofRow('ot', ot) : null;
  }
  function find(ref) {
    const d = data(); const TA = root.IBTickets; const r = ref || {};
    const rq = r.hr ? (d.requests || []).find((x) => x.id === r.hr) || null : r.code ? (d.requests || []).find((x) => x.ticket === r.code) || null : null;
    const ot = r.ot ? (d.overtime || []).find((x) => x.id === r.ot) || null : r.code ? (d.overtime || []).find((x) => x.ticket === r.code) || null : null;
    const code = r.code || (rq && rq.ticket) || (ot && ot.ticket) || null;
    return { t: code && TA && TA.get ? TA.get(code) || null : null, rq, ot, code };
  }
  // the server's hr_can_decide (0046): the admin, or someone else's request by hr.approve F or its member's direct manager; a rest day
  // worked is the admin's alone (0070 — IBHR.decidesOt). The page offers the answer to those only; the server checks it again.
  function canDecide(st) {
    if (!st || st.key !== 'open') return false; const H = root.IBHR; const me = root.IBKit ? root.IBKit.ME : null;
    const c = H && H.can ? H.can() : {};
    // the admin answers his own too (Safwat 29 Nov — «الادرة هيا الادمن - و اقدر اقبل طلب لنفسي»; 2026-11-29-requests-alerts.md decision 1) —
    // the server's hr_can_decide lets him (is_admin first); anyone else never decides his own
    if (me && st.row.member === me && !c.admin) return false;
    if (st.kind === 'ot' && H && H.decidesOt && !H.decidesOt(st.row)) return false;
    if (c.admin || c.approve) return true;
    const m = H && H.member ? H.member(st.row.member) : null; return !!(me && m && m.manager === me);
  }
  function el(t) {
    const U = root.IBUI; const st = of(t);
    if (!st) return U && U.TicketStatus ? U.TicketStatus(t.status) : String(t.status || '');
    return U.h('span', { class: 'tstatus ts-' + st.cls, 'data-req-state': st.key }, st.label);
  }
  root.IBReqState = Object.freeze({ of, ofRow, find, canDecide, el, LABEL });
})(typeof window !== 'undefined' ? window : globalThis);
