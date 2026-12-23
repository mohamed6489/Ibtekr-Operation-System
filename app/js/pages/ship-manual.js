/* «شحن مع…» and its stages and money (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md, task 4, decisions 10, 11).
   Not a block. Three popups on the kit's form (K.form):
     · open(ids)    «شحن مع…» — (no ids: the «التتبع» tab's button, the order numbers typed in the popup — decision 19) a company of «شركات الشحن» that is by hand and on + an optional note → the orders enter «التتبع» at
                    «مستني المندوب» (IBTracking.manualOpen — 0238 tracking_manual_open); the ones left out are named with their reason.
                    From an order's ⋮ and the orders' selection bar (block 29), for orders.status = F.
     · stage(id)    the stage of a manual shipment, from the «التتبع» tab (IBTracking.stageSet); «اتسلّمت للعميل» opens the money next for
                    whoever has accounts.add = F (decision 11), else says who records it.
     · money(id)    the delivered shipment's money: the cost · who paid it (ابتكر / العميل) · the account (the company's by default) · the
                    collection (the order's cash on delivery — editable). ابتكر = a deposit + an expense «شحن» on the account; العميل = the
                    deposit only (IBTracking.moneySet — 0238 tracking_money_set, once a shipment). */
(function () {
  'use strict';
  const K = () => window.IBKit; const U = () => window.IBUI; const T = () => window.IBTracking; const S = () => window.IBShipping;
  const perm = (k) => { const D = window.IBDirectory; return D && D.perm ? D.perm(k) : 'N'; };
  const canShip = () => perm('orders.status') === 'F';
  const canMoney = () => perm('accounts.add') === 'F';
  const toast = (m, t) => { if (K() && K().toast) K().toast(m, t); };
  const WHY = { missing: 'مش موجود', status: 'مكتمل أو ملغي أو مرتجع', archived: 'في الأرشيف', open: 'عليه شحنة لسه مفتوحة' };
  const FAIL = { forbidden: 'مش مسموح لك', archived: 'الأوردر في الأرشيف — للعرض بس', missing: 'الشحنة مش موجودة', recorded: 'فلوس الشحنة دي اتسجّلت قبل كده',
    not_ready: 'الخاصية دي لسه بتتجهز على السيرفر', network: 'النت فاصل — جرّب تاني', offline: 'مش متصل', error: 'حصل خطأ — جرّب تاني' };
  const OTHER = '__app';
  const FIELD = { company: 'اختار شركة شغّالة بالإيد', app: 'الاسم ده لشركة موقوفة أو لبوسطة — شغّلها من «شركات الشحن» أو اكتب اسم تاني', note: 'الملاحظة 300 حرف بالكتير من غير < >', orders: 'اختار من 1 لـ 200 أوردر', stage: 'المرحلة مش صحيحة',
    carrier: 'مرحلة بوسطة بتيجي من بوسطة', bearer: 'مين اتحمّل الشحن؟', cost: 'تكلفة الشحن مش صحيحة', collected: 'المبلغ المحصّل مش صحيح', account: 'الحساب مش صحيح', recorded: 'اتسجّلت قبل كده' };
  const failMsg = (r) => (r.reason === 'invalid' ? FIELD[r.field] || 'البيانات ناقصة' : FAIL[r.reason] || FAIL.error);
  const manualCos = () => (S() ? S().list().filter((c) => c.kind === 'manual' && c.active) : []);
  // 0268 (ship-money-pickup ب2 — decisions 7–12): «مندوب المبتكر» (the seeded company `maker`) — the order's makers from its live lines
  // (IBOrders — the page's own order), the amount left to pay (total − deposit), and each maker's own products' value (a group order's part)
  const MAKER = 'maker';
  // ship-money-pickup ج2 (decisions 18–21): «بوسطة» = the maker's pickup — the picked orders split by IBPickupPlan for one maker
  const BOSTA = '__bosta';
  const ordersOf = (ids) => { const O = window.IBOrders; const D = O && O.data ? O.data() : null; const L = Array.isArray(D) ? D : (D && Array.isArray(D.orders) ? D.orders : []);
    return ids.map((id) => L.find((x) => String(x.id) === String(id))).filter(Boolean); };
  function orderMakers(orderId) {
    const O = window.IBOrders; const D = O && O.data ? O.data() : null; const L = Array.isArray(D) ? D : (D && Array.isArray(D.orders) ? D.orders : []);
    const o = L.find((x) => String(x.id) === String(orderId)) || null;
    if (!o) return null;
    const m = new Map();
    (o.subs || []).filter((x) => x.vendorId && x.ss !== 'ملغي').forEach((x) => { const v = m.get(x.vendorId) || { id: x.vendorId, name: x.vendor || 'مبتكر', tot: 0, n: 0 }; v.tot += Number(x.tot) || 0; v.n += 1; m.set(x.vendorId, v); });
    return { list: [...m.values()], left: Math.max(0, (Number(o.tot) || 0) - (Number(o.dep) || 0)) };
  }
  const ensureShip = () => (S() && !S().ready() ? S().load() : Promise.resolve());
  const stageName = (k) => (S() && S().stageName ? S().stageName(k) : k);

  // decision 19: the order numbers typed (from the «التتبع» tab) — any separator, «IB-» or not; 1–200 numbers
  const parseIds = (t) => [...new Set((String(t || '').match(/\d{3,9}/g) || []))];
  function open(ids) {
    const list = [...new Set((ids || []).map(String).filter(Boolean))];
    const ask = !list.length; // the tab's «شحن مع…»: the numbers in the popup
    if (!canShip()) { toast('تغيير الشحن محتاج صلاحية «تغيير الحالة» في الأوردرات', 'error'); return; }
    ensureShip().then(() => {
      // decision 22 (Safwat 14 Dec — 0253): the manual companies that are on (أوبر · إن درايف · مندوب ابتكر seeded) + «تطبيق آخر»: the
      // member types the app's name and the server uses the company with that name or adds it — so the popup is never empty
      const cos = manualCos();
      const opts = (window.IBBosta && window.IBPickupPlan ? [{ value: BOSTA, label: 'بوسطة (بيك أب من المبتكر)' }] : []).concat(cos.map((c) => ({ value: c.id, label: c.name })), [{ value: OTHER, label: 'تطبيق آخر (اكتب اسمه)' }]);
      K().form({ title: ask ? 'شحن مع…' : list.length > 1 ? 'شحن ' + list.length + ' أوردر مع…' : 'شحن IB-' + list[0] + ' مع…',
        values: { orders: '', company: cos.length === 1 ? cos[0].id : '', app: '', note: '', vendor: '', group: '', pay: '', amount: '' },
        note: U().InlineNote({ children: 'الأوردر بيدخل تاب «التتبع» على «' + stageName('waiting') + '»، والمرحلة بتتغيّر من هناك. الموقع وحالة الأوردر مابيتغيّروش.' }),
        fields: (f, e, set) => [
          ask ? K().field.text('orders', 'أرقام الأوردرات', f, e, set, { required: true, placeholder: 'مثلًا 181668، 180686', help: 'اكتب الأرقام بمسافة أو فاصلة بينهم', attrs: { 'data-sm-orders': '', inputmode: 'numeric' } }) : null,
          K().field.select('company', 'شحن مع', opts, f, e, set, { required: true, placeholder: 'اختار الشركة أو التطبيق', attrs: { 'data-sm-company': '' } }),
          f.company === MAKER ? makerFields(list, f, e, set) : null,
          f.company === BOSTA ? bostaFields(ask ? parseIds(f.orders) : list, f, e, set) : null,
          f.company === OTHER ? K().field.text('app', 'اسم التطبيق أو الشركة', f, e, set, { required: true, placeholder: 'مثلًا Bolt أو DiDi', help: 'بيتضاف لـ «شركات الشحن» ويبقى في القايمة المرة الجاية', attrs: { 'data-sm-app': '' } }) : null,
          K().field.text('note', 'ملاحظة (اختياري)', f, e, set, { help: 'اسم المندوب أو أي حاجة — 300 حرف بالكتير' }),
        ],
        validate: (f) => { const e = {}; if (ask) { const n = parseIds(f.orders).length; if (!n) e.orders = 'اكتب رقم أوردر واحد على الأقل'; else if (n > 200) e.orders = FIELD.orders; }
          if (!f.company) e.company = 'اختار الشركة'; else if (f.company === OTHER && !T().appOk(f.app)) e.app = 'اكتب اسم التطبيق — من 2 لـ 40 حرف من غير < >';
          if (f.company === MAKER) Object.assign(e, makerErrors(ask ? parseIds(f.orders) : list, f));
          if (f.company === BOSTA) { const mk = window.IBPickupPlan.makersOf(ordersOf(ask ? parseIds(f.orders) : list)); if (!mk.length) e.company = 'مفيش منتجات مبتكر تتشحن في المحدد'; else if (mk.length > 1 && !mk.some((x) => x.id === f.vendor)) e.vendor = 'اختار المبتكر'; }
          if (f.note && (f.note.length > 300 || /[<>]/.test(f.note))) e.note = FIELD.note; return e; },
        submitLabel: 'ابدأ الشحن', cancelLabel: 'إلغاء',
        submit: (f, m) => {
          if (m._busy) return false; m._busy = true;
          if (f.company === BOSTA) { // the pickup popup filled — the member asks for the courier there
            const ords = ordersOf(ask ? parseIds(f.orders) : list); const mk = window.IBPickupPlan.makersOf(ords); const v = mk.length === 1 ? mk[0] : mk.find((x) => x.id === f.vendor);
            m._busy = false; m.close();
            window.IBBosta.pickup({ vendorId: v.id, vendorName: v.name, plan: window.IBPickupPlan.plan(ords, v.id), picked: ords.map((o) => String(o.id)) });
            return false;
          }
          const b = K().busy ? K().busy('بنفتح الشحنة…') : null;
          if (f.company === MAKER) { // one order, the maker's own courier and how the customer pays (one write on the server)
            const oid = (ask ? parseIds(f.orders) : list)[0]; const mk = orderMakers(oid);
            T().makerOpen(oid, f, mk ? mk.left : null).then((r) => {
              m._busy = false;
              if (!r.ok) { const msg = r.reason === 'invalid' && r.field === 'open' ? 'الأوردر ده عليه شحنة لسه مفتوحة' : r.reason === 'invalid' && r.field === 'vendor' ? 'المبتكر ده مالوش منتجات في الأوردر' : r.reason === 'recorded' ? 'تحصيل المبتكر للأوردر ده اتسجّل قبل كده' : failMsg(r); if (b) b.fail(msg); else toast(msg, 'error'); return; }
              const pay = (T().PAYS.find((p) => p.id === f.pay) || {}).label || '';
              const msg = 'اتفتحت شحنة ' + (r.part ? 'منتجات المبتكر في ' : '') + 'IB-' + oid + ' مع مندوب المبتكر — ' + pay;
              if (b) b.done(msg); else toast(msg, 'success'); m.close();
            });
            return false;
          }
          const typed = f.company === OTHER;
          T().manualOpen(ask ? parseIds(f.orders) : list, typed ? null : f.company, f.note, typed ? f.app : null).then((r) => {
            m._busy = false;
            if (!r.ok) { if (b) b.fail(failMsg(r)); else toast(failMsg(r), 'error'); return; }
            const n = r.opened.length; const sk = r.skipped || [];
            const msg = (n ? 'اتفتحت ' + n + ' شحنة' : 'مفيش شحنة اتفتحت') + (r.added ? ' — «' + String(f.app).trim() + '» اتضاف لشركات الشحن' : '') + (sk.length ? ' — ماتفتحش: ' + sk.map((x) => 'IB-' + x.id + ' (' + (WHY[x.why] || x.why) + ')').join('، ') : '');
            if (b) { if (n) b.done(msg); else b.fail(msg); } else toast(msg, n ? 'success' : 'error');
            if (n) m.close();
          });
          return false;
        } });
    });
  }

  // the maker's fields (decisions 7–10): a group order asks first («هيتشحن على أكتر من شحنة؟» — decision 8) and then which maker ships his
  // own products; how the customer pays; the amount (the order's left by default — a part: that maker's products, up to the left)
  function makerFields(list, f, e, set) {
    if (list.length !== 1) return U().h('p', { class: 't-small help', 'data-sm-maker-one': '' }, 'مندوب المبتكر لأوردر واحد في المرة — افتحها من ⋮ الأوردر.');
    const mk = orderMakers(list[0]); if (!mk || !mk.list.length) return U().h('p', { class: 't-small help' }, 'الأوردر ده مافيهوش منتجات مبتكر شغّالة.');
    const group = mk.list.length > 1;
    if (!f.vendor && !group) { f.vendor = mk.list[0].id; }
    const pick = mk.list.find((v) => v.id === f.vendor);
    if (!f.amount && f.pay && f.pay !== 'paid') f.amount = String(Math.min(mk.left, group && pick ? pick.tot : mk.left));
    const PAYS = T().PAYS; const pay = PAYS.find((p) => p.id === f.pay);
    return U().h('div', { class: 'sm-maker', 'data-sm-maker': '' },
      group ? K().Radios({ label: 'الأوردر ده جماعي (' + mk.list.length + ' مبتكرين) — هيتشحن على أكتر من شحنة؟', required: true, name: 'sm-group',
        options: [{ value: 'yes', label: 'أيوه — المبتكر ده يشحن منتجاته بس، والباقي بطريقه' }], value: f.group, error: e.group, onChange: (v) => set('group', v, true) }) : null,
      group ? K().field.select('vendor', 'المبتكر', mk.list.map((v) => ({ value: v.id, label: v.name + ' — ' + v.n + ' منتج' })), f, e, set, { required: true, attrs: { 'data-sm-vendor': '' } })
        : U().h('p', { class: 't-small', 'data-sm-vendor-one': mk.list[0].id }, 'المبتكر: ' + mk.list[0].name),
      K().Radios({ label: 'العميل هيدفع إزاي؟', required: true, name: 'sm-pay', options: PAYS.map((p) => ({ value: p.id, label: p.label })), value: f.pay, error: e.pay,
        onChange: (v) => { set('pay', v, true); } }),
      pay ? U().h('p', { class: 't-small help', 'data-sm-pay-note': pay.id }, pay.note) : null,
      f.pay && f.pay !== 'paid' ? K().field.text('amount', 'المبلغ (ج.م)', f, e, set, { required: true, inputmode: 'decimal', help: 'الباقي على الأوردر ' + mk.left.toLocaleString('en-US') + ' ج.م (الإجمالي ناقص العربون)', attrs: { 'data-sm-amount': '' } }) : null);
  }
  // ج2: the makers of the picked orders — one is taken, more = pick one (the others stay for their own pickup)
  function bostaFields(list, f, e, set) {
    const mk = window.IBPickupPlan.makersOf(ordersOf(list));
    if (!mk.length) return U().h('p', { class: 't-small help', 'data-sm-bosta-none': '' }, 'مفيش منتجات مبتكر تتشحن في المحدد (ملغية أو في المخزن أو اتشحنت).');
    if (mk.length === 1) return U().h('p', { class: 't-small', 'data-sm-bosta-maker': mk[0].id }, 'بيك أب من «' + mk[0].name + '» — هتكمّل في بوب أب البيك أب.');
    return U().h('div', { 'data-sm-bosta': '' }, K().field.select('vendor', 'المبتكر (المحدد فيه ' + mk.length + ' مبتكرين — البيك أب لواحد في المرة)', mk.map((v) => ({ value: v.id, label: v.name })), f, e, set, { required: true, attrs: { 'data-sm-bosta-vendor': '' } }),
      U().h('p', { class: 't-small help' }, 'منتجات المبتكر ده بس هتدخل البيك أب، والباقي يفضل متحدد.'));
  }
  function makerErrors(list, f) {
    if (list.length !== 1) return { company: 'مندوب المبتكر لأوردر واحد في المرة' };
    const mk = orderMakers(list[0]); if (!mk || !mk.list.length) return { company: 'الأوردر ده مافيهوش منتجات مبتكر' };
    const e = T().makerCheck(f, mk.left);
    if (mk.list.length > 1 && f.group !== 'yes') e.group = 'أكّد إن الأوردر هيتشحن على أكتر من شحنة';
    return e;
  }

  // pre: { stage, note } — the assistant's chat steps fill it (task 8); the member's «حفظ» writes. vendorId = a maker's part (0268)
  function stage(orderId, pre, vendorId) {
    const key = T() && T().keyOf ? T().keyOf(orderId, vendorId || null) : String(orderId);
    const r = T() && T().list().find((x) => (x.key || x.order_id) === key); const p = pre && typeof pre === 'object' ? pre : {};
    if (!r) { toast(FAIL.missing, 'error'); return; }
    if (!canShip()) { toast('تغيير المرحلة محتاج صلاحية «تغيير الحالة» في الأوردرات', 'error'); return; }
    const now = Date.now(); const since = T().sinceOf ? T().sinceOf(r, now) : T().sinceText ? T().sinceText(T().daysIn(r, now)) : '';
    const co = S() && S().get ? S().get(r.company) : null;
    K().form({ title: 'مرحلة شحنة IB-' + orderId,
      note: U().InlineNote({ children: 'دلوقتي: «' + (r.stage ? stageName(r.stage) : (r.carrier_state || '—')) + '»' + (since ? ' — ' + since : '') + (co && co.name ? ' · ' + co.name : '') + (r.note ? ' · ' + r.note : '') }),
      values: { stage: T().STAGE_KEYS.includes(p.stage) ? p.stage : r.stage || 'waiting', note: typeof p.note === 'string' ? p.note.slice(0, 300) : '' },
      fields: (f, e, set) => [
        K().field.select('stage', 'المرحلة', T().STAGE_KEYS.map((k) => ({ value: k, label: stageName(k) })), f, e, set, { required: true, attrs: { 'data-sm-stage': '' } }),
        K().field.text('note', 'ملاحظة (اختياري)', f, e, set, {}),
        f.stage === 'delivered' && r.company !== MAKER ? U().h('p', { class: 't-small help', style: 'margin:0' }, canMoney() ? 'بعد الحفظ هتسجّل فلوس الشحنة (التكلفة والتحصيل).' : 'فلوس الشحنة بيسجّلها حد من الحسابات من تاب «التتبع».') : null,
      ],
      validate: (f) => { const e = {}; if (!T().STAGE_KEYS.includes(f.stage)) e.stage = FIELD.stage; if (f.note && (f.note.length > 300 || /[<>]/.test(f.note))) e.note = FIELD.note; return e; },
      submitLabel: 'حفظ', cancelLabel: 'إلغاء',
      submit: (f, m) => {
        if (m._busy) return false; m._busy = true;
        T().stageSet(orderId, f.stage, f.note, r.vendor_id).then((res) => {
          m._busy = false;
          if (!res.ok) { toast(failMsg(res), 'error'); return; }
          m.close(); toast(res.same ? 'المرحلة زي ما هي' : 'اتغيّرت المرحلة لـ «' + stageName(f.stage) + '»', 'success');
          if (res.money && canMoney()) setTimeout(() => money(orderId), 0);
        });
        return false;
      } });
  }

  function money(orderId) {
    if (!canMoney()) { toast('تسجيل الفلوس محتاج صلاحية «إضافة» في الحسابات', 'error'); return; }
    T().moneyInfo(orderId).then((info) => {
      if (!info.ok) { toast(failMsg(info), 'error'); return; }
      if (info.recorded) { toast(FAIL.recorded); return; }
      const accts = S() ? S().ACCOUNTS : ['حساب البنك'];
      const shipL = (window.IBSettings && window.IBSettings.statusLabel ? window.IBSettings.statusLabel('expense', 'شحن') : '') || 'شحن';
      K().form({ title: 'فلوس شحنة IB-' + orderId + (info.company_name ? ' — ' + info.company_name : ''), wide: true,
        values: { cost: '', bearer: 'ibtekr', account: info.account || accts[0], collected: String(info.collected || 0) },
        note: U().InlineNote({ children: 'التحصيل بيتسجّل إيداع في الحساب، ولو ابتكر اتحمّلت الشحن بيتسجّل مصروف «' + shipL + '» بالتكلفة من نفس الحساب.' }),
        fields: (f, e, set) => [
          K().Radios({ label: 'مين اتحمّل الشحن؟', required: true, name: 'sm-bearer', options: [{ value: 'ibtekr', label: 'ابتكر' }, { value: 'customer', label: 'العميل' }], value: f.bearer, error: e.bearer, onChange: (v) => set('bearer', v, true) }),
          K().field.text('cost', 'تكلفة الشحن (ج.م)', f, e, set, { required: f.bearer === 'ibtekr', inputmode: 'decimal', help: f.bearer === 'customer' ? 'للتسجيل بس — مفيش مصروف' : null, attrs: { 'data-sm-cost': '' } }),
          K().field.text('collected', 'المبلغ اللي اتحصّل (ج.م)', f, e, set, { required: true, inputmode: 'decimal', help: 'الدفع عند الاستلام = الإجمالي ناقص العربون؛ 0 لو الأوردر مدفوع', attrs: { 'data-sm-collected': '' } }),
          K().field.select('account', 'الحساب', accts, f, e, set, { required: true }),
        ],
        validate: (f) => T().moneyCheck(f),
        submitLabel: 'سجّل الفلوس', cancelLabel: 'بعدين',
        submit: (f, m) => {
          if (m._busy) return false; m._busy = true;
          const b = K().busy ? K().busy('بنسجّل الفلوس…') : null;
          T().moneySet(orderId, f).then((res) => {
            m._busy = false;
            if (!res.ok) { if (b) b.fail(failMsg(res)); else toast(failMsg(res), 'error'); return; }
            if (b) b.done('اتسجّلت فلوس الشحنة'); else toast('اتسجّلت فلوس الشحنة', 'success');
            m.close(); if (window.IBAccounts && window.IBAccounts.load) { try { window.IBAccounts.load({ quiet: true }); } catch (e) { /* the live signal reads it */ } }
          });
          return false;
        } });
    });
  }

  // task 6 (decision 13 — 0240): «حولت» — Bosta's Wednesday transfer from «حساب بوسطة»: the amount (the week's net by default, editable) and
  // the account («حساب البنك» by default — Safwat 12 Dec); once a week. `done` runs after it is recorded.
  const fmtMoney = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  function cashout(week, info, done) {
    if (!canMoney()) { toast('تسجيل التحويل محتاج صلاحية «إضافة» في الحسابات', 'error'); return; }
    if (info && info.recorded) { toast('تحويل الفترة دي اتسجّل قبل كده'); return; }
    const accts = T().CASH_ACCOUNTS;
    K().form({ title: 'بوسطة حولت — شحنات ' + ((info && info.from) || 'من الأول') + ' لحد ' + ((info && info.to) || ''),
      values: { amount: String((info && info.amount > 0 && info.amount) || ''), account: accts[0] },
      note: U().InlineNote({ children: 'المحسوب من السيستم ' + fmtMoney(info && info.amount) + ' ج.م (' + ((info && info.shipments) || 0) + ' شحنة' + (info && Number(info.carry) ? ' + ' + fmtMoney(info.carry) + ' ج.م فاضلة من التحويل اللي فات' : '') + ') — اكتب اللي بوسطة حولته فعلًا، والفرق بيفضل في «حساب بوسطة» ويدخل في التحويل الجاي. بيتسجّل تحويل من «حساب بوسطة» للحساب اللي هتختاره.' }),
      fields: (f, e, set) => [
        K().field.text('amount', 'المبلغ اللي اتحوّل (ج.م)', f, e, set, { required: true, inputmode: 'decimal', attrs: { 'data-bc-amount': '' } }),
        K().field.select('account', 'اتحوّل على', accts, f, e, set, { required: true }),
      ],
      validate: (f) => T().cashoutCheck(f),
      submitLabel: 'حولت', cancelLabel: 'لسه',
      submit: (f, m) => {
        if (m._busy) return false; m._busy = true;
        const b = K().busy ? K().busy('بنسجّل التحويل…') : null;
        T().cashoutSet(week, f).then((res) => {
          m._busy = false;
          if (!res.ok) { const msg = res.reason === 'recorded' ? 'تحويل الفترة دي اتسجّل قبل كده' : res.reason === 'invalid' && res.field === 'later' ? 'فيه تحويل اتسجّل بعد الفترة دي — افتح أحدث تنبيه' : res.reason === 'invalid' && res.field === 'amount' ? 'المبلغ مش صحيح' : failMsg(res); if (b) b.fail(msg); else toast(msg, 'error'); return; }
          if (b) b.done('اتسجّل تحويل بوسطة'); else toast('اتسجّل تحويل بوسطة', 'success');
          m.close(); if (window.IBAccounts && window.IBAccounts.load) { try { window.IBAccounts.load({ quiet: true }); } catch (e) { /* the live signal reads it */ } }
          if (typeof done === 'function') done(res);
        });
        return false;
      } });
  }

  window.IBShipManual = { open, stage, money, cashout, canShip, canMoney, WHY, parseIds };
})();
