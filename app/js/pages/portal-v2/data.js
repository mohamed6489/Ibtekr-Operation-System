/* بوابة المبتكر v2 — the data (docs/superpowers/plans/2026-12-23-maker-portal-v2.md, phase 2): what the Edge Function `portal` answers,
   turned into the rows the prototype's screens read (products · orders · ledger · withdrawals · reqs · maker), so the screens stay the
   prototype's. Pure (IBPortalData.build) + one loader (IBPortalData.load) on window.IBPortalAPI. Nothing about a customer but the
   governorate (decision 10); his share, never a rate (decision 9). Works in node too (tests/domain/portal-data.test.mjs). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IBPortalData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const r2 = (n) => Math.round(n * 100) / 100;
  // a moment (a request, a withdrawal) is shown on Cairo's day, as the system shows it; a plain date stays as it is
  const CAIRO = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
  const day = (v) => { if (!v) return null; const s = String(v); const t = /T.*(Z|[+-]\d\d:?\d\d)$/.test(s) ? Date.parse(s) : NaN; return Number.isFinite(t) ? CAIRO.format(new Date(t)) : s.slice(0, 10); };

  // the line's status in the prototype's words (its STATUS_TONE): the line's own cancel / return first, then the order's end, then the line
  const DONE = { 'مكتمل': 'مكتمل', 'ملغي': 'ملغي', 'استرجاع': 'مرتجع', 'فشل': 'ملغي' };
  function statusOf(l) {
    const ss = String(l.ss || ''); const os = String(l.status || '');
    if (ss === 'ملغي') return { status: 'ملغي' };
    if (/^مرتجع/.test(ss)) return { status: 'مرتجع' };
    if (DONE[os]) return { status: DONE[os] };
    if (/^تم الشحن/.test(ss) || os === 'قيد الشحن') return { status: 'في الشحن' };
    if (ss === 'جاهز للشحن') return { status: 'جاهز للشحن', route: null }; // decision 11: the maker said ready — the team picks the way
    if (/^جاهز للشحن/.test(ss)) return { status: 'جاهز للشحن', route: ss === 'جاهز للشحن من المبتكر للمخزن' ? 'mw' : 'mc', team: true };
    // the pilot (Safwat 23 Dec — «زود مؤكد جديد»): «مؤكد» = «مؤكد جديد» (the system's own word for it), and so is a line nobody set yet
    // on a confirmed order; on an order not confirmed yet it is «غير مؤكد» — nothing to make, nothing to pick
    if (ss === 'مؤكد') return { status: 'مؤكد جديد' };
    if (ss === '' || ss === 'غير مؤكد') return { status: l.confirmed === true ? 'مؤكد جديد' : 'غير مؤكد' };
    return { status: 'قيد التصنيع' };
  }
  const MAKING = ['مؤكد جديد', 'قيد التصنيع']; // the making time runs on these (the delay counter)

  // 0245: the line's special request (size · colour · price) as one line of text; the pictures stay links the function signed
  const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  function specialText(sp) {
    if (!sp || typeof sp !== 'object') return null;
    const bits = [sp.size ? 'المقاس: ' + sp.size : '', sp.color ? 'اللون: ' + sp.color : '', sp.price != null ? 'السعر: ' + fmt.format(Number(sp.price)) + ' ج.م' : ''].filter(Boolean);
    return bits.length ? bits.join(' · ') : 'طلب خاص';
  }

  const PROD_ST = { publish: 'منشور', pending: 'قيد المراجعة', draft: 'مسودة', private: 'متوقف' };
  const LABEL = { share: 'رصيدك من أوردر مكتمل', payout: 'تحويل على حسابك البنكي', deposit: 'عربون استلمته مقدّم', transport: 'مواصلات استلام القطعة', external: 'حصّلت قيمة الأوردر من العميل' };
  const WD = { approved: 'done', pending: 'pending', cancelled: 'cancelled' };

  /** the answers of me · orders · products · ledger · requests · account → the prototype's DATA */
  function build({ me, orders, products, ledger, requests, account, designs }) {
    const v = (me && me.v) || {}; const bank = (me && me.bank) || null;
    const maker = {
      name: String(v.name || ''), brands: ((me && me.brands) || []).map((b) => b.name).filter(Boolean), phone: v.phone || '', phoneIntl: v.phone || '', email: v.email || '',
      user: (me && me.login && me.login.username) || '', joined: day(v.joined) || null, city: '',
      bank: { method: bank && bank.method === 'wallet' ? 'محفظة' : 'تحويل بنكي', holder: (bank && bank.holder) || '—', bankName: (bank && bank.bankName) || '—', last4: bank ? String(bank.iban || bank.account || bank.wallet || '').replace(/\D/g, '').slice(-4) : '' },
      delivery: { cairo: null, other: null }, lead: v.lead == null ? null : Number(v.lead), cap: v.cap == null ? null : Number(v.cap), hasBank: !!bank,
    };

    const prods = ((products && products.products) || []).map((p) => {
      const st = p.status === 'publish' && p.stock === 0 ? 'نفد المخزون' : PROD_ST[p.status] || 'متوقف';
      return { id: Number(p.id), sku: p.sku || '', name: String(p.name || ''), price: p.mp == null ? null : Number(p.mp), sale: p.price, img: p.img || '', url: p.url || null,
        leaf: (p.cat && p.cat.leaf) || 'بدون قسم', par: (p.cat && p.cat.par) || 'بدون قسم', size: '', lead: maker.lead, cap: maker.cap, status: st, added: null,
        stock: p.stock == null ? null : Number(p.stock), buys: Number(p.sold) || 0, sold: 0 };
    });
    const byId = new Map(prods.map((p) => [p.id, p]));

    // the ledger rows by order (his share, the deposit, the transport, what he collected) — spread on the order's lines by value
    const L = ((ledger && ledger.rows) || []);
    const perOrder = new Map();
    for (const e of L) { if (!e.order) continue; const k = String(e.order); const x = perOrder.get(k) || { share: 0, deposit: 0, trip: 0, external: 0 };
      if (e.kind === 'share') x.share += e.amount; else if (e.kind === 'deposit') x.deposit += -e.amount; else if (e.kind === 'transport') x.trip += -e.amount; else if (e.kind === 'external') x.external += -e.amount;
      perOrder.set(k, x); }
    // P8: the design of a line — the server sends his own approved-and-paid ones only; a line with none has no block at all
    const dsnOf = new Map(((designs && designs.rows) || []).map((d) => [Number(d.line), d]));
    const lines = ((orders && orders.rows) || []);
    const valueOf = new Map(); for (const l of lines) valueOf.set(String(l.order), (valueOf.get(String(l.order)) || 0) + (Number(l.total) || 0));
    const firstOf = new Set();
    const ords = lines.map((l) => {
      const s = statusOf(l); const k = String(l.order); const agg = perOrder.get(k) || { share: 0, deposit: 0, trip: 0, external: 0 };
      const part = valueOf.get(k) ? (Number(l.total) || 0) / valueOf.get(k) : 0; const first = !firstOf.has(k); firstOf.add(k);
      const total = Number(l.total) || 0; const qty = Number(l.qty) || 1;
      // a line whose product is not his anymore (or has none) still shows: a stand-in with the line's name, never sold here (gone)
      const pid = l.pid != null ? Number(l.pid) : -Number(l.id);
      if (!byId.has(pid)) { const p = { id: pid, sku: '', name: String(l.prod || ''), price: null, img: '', url: null, leaf: 'بدون قسم', par: 'بدون قسم', size: '', lead: maker.lead, cap: maker.cap, status: 'متوقف', added: null, stock: null, buys: 0, sold: 0, gone: true }; byId.set(pid, p); }
      return { key: Number(l.id), design: dsnOf.get(Number(l.id)) || null, id: String(l.n || l.order), no: String(l.order), date: day(l.placed), confirm: null, pid, prodName: String(l.prod || ''),
        qty, price: r2(total / qty), total, share: r2(agg.share * part), lead: l.lead, city: l.gov || '—', deposit: first ? r2(agg.deposit) : 0, external: first && agg.external > 0,
        trip: first ? r2(agg.trip) : 0, status: s.status, route: s.route || null, routeTeam: !!s.team, ss: String(l.ss || ''), open: !!l.open,
        dl: l.open && MAKING.includes(s.status) ? { state: l.delivery || 'ok', days: l.days == null ? 0 : Number(l.days), lead: Number(l.lead) || 0 } : null,
        closedAt: null, handover: null, delivered: null, reason: '', special: specialText(l.special), note: l.note || '', specialPics: l.specialPics || [], notePics: l.notePics || [] };
    });
    const orderIdOf = new Map(ords.map((o) => [o.no, o.id]));

    const led = L.map((e) => ({ date: e.date, kind: e.kind === 'other' ? 'other' : e.kind, amount: Number(e.amount) || 0, label: e.title || LABEL[e.kind] || 'تسوية على حسابك',
      ref: e.order ? orderIdOf.get(String(e.order)) || null : null, balance: e.balance == null ? null : Number(e.balance), wd: e.wd || null }));
    const lastPayout = led.filter((e) => e.kind === 'payout').pop() || null;
    const paidOn = new Map(led.filter((e) => e.kind === 'payout' && e.wd != null).map((e) => [Number(e.wd), e.date]));
    const withdrawals = ((account && account.withdrawals) || []).map((w) => ({ id: w.id, at: day(w.at), paidAt: paidOn.get(Number(w.id)) || null, amount: w.cash != null ? Number(w.cash) : Number(w.amount) || 0, status: WD[w.status] || 'pending' }));

    // a withdrawal asked on the portal and not decided yet is «مستني» in «طلبات السحب» too (one at a time — the server says so as well)
    for (const r of ((requests && requests.requests) || [])) if (r.kind === 'withdraw' && r.status === 'pending' && r.details && r.details.amount != null) withdrawals.unshift({ id: 'r' + r.id, at: day(r.at), paidAt: null, amount: Number(r.details.amount), status: 'pending', reqId: 'REQ-' + r.id });
    const reqs = ((requests && requests.requests) || []).map((r) => ({ id: 'REQ-' + r.id, rid: r.id, type: r.kind, at: day(r.at), status: r.status, details: r.summary, reply: r.reply || '',
      amount: r.details && r.details.amount != null ? Number(r.details.amount) : undefined }));

    // P8 (the owner, 28 Dec): «جاهز للشحن» as a state computed from the order — every line of it that carries a design has been printed,
    // and there is at least one. Nothing is written to the order: the office moves it by hand. The same rule is the server's readyToShip.
    const byOrder = new Map();
    for (const o of ords) { const k = String(o.no); const x = byOrder.get(k) || []; x.push(o); byOrder.set(k, x); }
    for (const o of ords) { const g = byOrder.get(String(o.no)) || []; const dsn = g.filter((x) => x.design); o.ready = dsn.length > 0 && dsn.every((x) => String(x.design.status) === 'printed'); }

    // P8: the design counts «نظرة عامة» shows — his own designs the server let him see (approved and paid), by their state
    const dsn = (designs && designs.rows) || [];
    const dsnCounts = { approved: dsn.filter((d) => String(d.status) === 'approved').length, printed: dsn.filter((d) => String(d.status) === 'printed').length };

    return { products: prods, dsnCounts, extra: [...byId.values()].filter((p) => p.gone), orders: ords, ledger: led, withdrawals, reqs, maker, lastPayout, net: account && account.ledger ? Number(account.ledger.net) : null,
      dokan: ledger ? ledger.dokan : 'down', opening: ledger ? ledger.opening : null };
  }

  /** every read at once (the ledger from the day he joined, 400 days at most) → { ok, data } | { ok: false, error } */
  async function load(api, today) {
    const [me, orders, products, requests, account, designs] = await Promise.all([api.me(), api.orders(), api.products(), api.requests(), api.account(), api.designs ? api.designs() : null]);
    const bad = [me, orders, products, account].find((r) => !r || !r.ok);
    if (bad) return { ok: false, error: bad.error || 'failed', status: bad.status };
    const joined = me.v && me.v.joined ? String(me.v.joined).slice(0, 10) : null;
    const back = new Date(Date.parse(today + 'T00:00:00Z') - 399 * 86400000).toISOString().slice(0, 10);
    const ledger = await api.ledger(joined && joined > back ? joined : back, today);
    // at: when the server answered — «آخر تحديث» on «نظرة عامة»
    return { ok: true, data: Object.assign(build({ me, orders, products, requests: requests && requests.ok ? requests : { requests: [] }, account, designs: designs && designs.ok ? designs : null, ledger: ledger && ledger.ok ? ledger : null }), { at: Date.now() }) };
  }

  return { build, load, statusOf };
});
