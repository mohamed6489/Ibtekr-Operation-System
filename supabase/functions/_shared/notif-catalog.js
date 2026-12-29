/* Ibtekr — the notifications' catalogue (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md): every rule the admin
   builds is an element › a type › a state from this list. The same file, byte for byte, is supabase/functions/_shared/notif-catalog.js
   (the engine — tests/domain/notif-catalog.test.mjs compares them). Not a block; pure.
   · kind 'state' = the entities that are in the state now (an order «متأخر», the custody under its floor …) — one alert per entity,
     again by the rule's repeat while it stays there, hidden by the rule's «تفاصيل الظهور»;
   · kind 'event' = what happened since the engine's last run (a new order, a deposit, a request decided …) — one alert per event;
   · kind 'due'   = a date coming (the payroll two days before its day, a subscription, the evaluation) — one alert per period;
   · `dyn` = the states are the system's own list at run time: 'order' (orders' statuses), 'confirm' (the confirmation's), 'sub'
     (the product lines'), 'makerLabel' (the makers' follow-up labels — [key, name] pairs, 0178) — `states` then holds the fallback
     names; `any` = a first state that takes every one of them (its id «any»).
   · «طلبات الفريق» (Safwat 29 Nov — his second drawing, docs/superpowers/plans/2026-11-29-alerts-reports.md decision 1): «النوع» = a new
     request of each kind (KIND_STATES — the requests «أعضاء الفريق › تحديث» had), «تحديث» = موافقة · تعديل طلب · جاري العمل · في انتظار
     الرد · تم الحل · طلبات متأخرة · طلبات جديدة · رفض; a request's kind = reqKindOf (REQ_KINDS — its problems too), the same on the page
     (IBAgentReady) and in the engine (notify/rules.ts).
   · `perm` = what a recipient needs to see it (a role chosen in the rule gets it only for its members who have it).
   · «الذكاء الاصطناعي» (Safwat 1 Dec — his drawing, docs/superpowers/plans/2026-12-02-ai-alerts.md): «معلومات» — each state the alert of
     one assistant by his role (`agent`: the designer's trends · the media buyer's campaigns, competitors' ads and pixel · the
     developer's faults, WordPress, API, storage and speed) — and «تحديث», all through «المدير العام» (a rule, a skill or an assistant
     added, edited or deleted). «الأعطال» and «مساحة التخزين» were elements of their own: they are states of «معلومات» now (moved()).
     A type of the first division that his drawing does not hold stays for the rules saved on it (`old` — not offered for a new alert). */
(function (root) {
  'use strict';
  const S = (id, label, extra) => Object.assign({ id, label }, extra || {});
  // the built-in assistants that write to their team (ai_agents — 0120 / 0128); the three marketing ones keep their own types
  const AGENTS = [['manager', 'المدير العام'], ['stock', 'التشغيل الذكي'], ['cs', 'خدمة العملاء الذكية'], ['makers', 'خدمة المبتكرين الذكية'], ['accountant', 'المحاسب الذكي'],
    ['hr', 'الموارد البشرية الذكية'], ['content', 'مساعد المحتوى والـSEO']];
  // the team requests' kinds as «طلب جديد» names them (block 28 REQ_TYPES) and the overtime's request — a request's kind (reqKindOf)
  const REQ_KINDS = [['customer', 'مشكلة عميل'], ['vendor', 'مشكلة مبتكر'], ['leave', 'طلب إجازة'], ['advance', 'طلب سلفة'], ['rest', 'طلب فترة راحة'], ['ot', 'طلب وقت إضافي'], ['special', 'طلب خاص']];
  // «طلبات الفريق › النوع» — his drawing's order: a new request of each kind (the HR ones and the overtime — the problems are in «تحديث»)
  const KIND_STATES = ['leave', 'advance', 'rest', 'special', 'ot'];
  /** A team request's kind: a customer's / a maker's problem by its type; an internal one by what is behind it — the overtime («ot»)
      or the HR request's type (a leave type or «إجازة …» · «سُلفة» · «فترة راحة» · any other = «special»); when that request is not
      read (a member who sees the ticket only), the title the server gave it (hr_req_family — «طلب إجازة — …»; 0069 «وقت إضافي — …»);
      else «special». hr = { type, ot } of the HR request / overtime whose ticket it is. */
  // the ids the first drawing saved, on the second one (Safwat 29 Nov; 0179 moved the saved rules the same way — notif_remap_0179): a
  // request's kind is «النوع» (a new request of it), «طلبات جديدة / متأخرة» are «تحديث», and «أعضاء الفريق › تحديث» kept the
  // attendance only. → [element, type, state]; an id that did not move comes back as it is
  function moved(element, type, state) {
    const e = String(element || ''); const t = String(type || ''); const s = String(state || '');
    if (e === 'tickets' && t === 'type') return ['tickets', 'update', s];
    if (e === 'tickets' && KIND_STATES.includes(t) && s === 'new') return ['tickets', 'kind', t];
    if (e === 'tickets' && (KIND_STATES.includes(t) || t === 'customer' || t === 'vendor')) return ['tickets', 'update', s];
    if (e === 'team' && t === 'update' && /^req_(leave|advance|rest|special|ot)$/.test(s)) return ['tickets', 'kind', s.slice(4)];
    // Safwat 1 Dec (0197 moved the saved rules the same way): the assistants' «معلومات», the faults and the storage
    if (e === 'ai' && (t === 'designer' || t === 'buyer') && s === 'trends') return ['ai', 'info', 'trends'];
    if (e === 'ai' && t === 'buyer' && (s === 'campaigns' || s === 'pixel')) return ['ai', 'info', s];
    if (e === 'ai' && t === 'dev' && (s === 'wp' || s === 'api' || s === 'speed')) return ['ai', 'info', s];
    if (e === 'faults' && t === 'fault') return ['ai', 'info', 'faults'];
    if (e === 'storage' && t === 'space') return ['ai', 'info', 'storage'];
    // Safwat 2 Dec (his second drawing — 0202 moved the saved rules the same way): a post published is the general manager's «تحديث»
    if (e === 'ai' && t === 'buyer' && s === 'post') return ['ai', 'update', 'post_publish'];
    // Safwat 2 Dec («شيل من نوع تنبيه حالة التصنيع "اوردرات مؤكدة جديدة"» — 0204): a newly confirmed order is the sub-orders' «مؤكد جديد»
    // Safwat 21 Dec (0278): the sub-orders' states are the product statuses themselves — the two old ids and «أوردرات ملغية» land on theirs
    if (e === 'makers' && t === 'making' && (s === 'confirmed' || s === 'cancelled')) return ['makers', 'subs', s === 'confirmed' ? 'مؤكد' : 'ملغي'];
    if (e === 'makers' && t === 'subs' && (s === 'confirmed' || s === 'in_progress')) return ['makers', 'subs', s === 'confirmed' ? 'مؤكد' : 'قيد التنفيذ'];
    // Safwat 5 Dec («الغي قسم "مرتجعات" و انقل وضع "مرتجع يحتاج لفحص" جوه تحديث» — 0218): a return waiting for its inspection is «تحديث»'s
    if (e === 'products' && t === 'returns' && s === 'wait') return ['products', 'update', 'wait'];
    // Safwat 15 Dec (0263): «أوردر جديد» is a state of «حالة الأوردر الرئيسي» — not a type of its own
    if (e === 'customers' && t === 'order_new') return ['customers', 'order_status', 'new'];
    return [e, t, s];
  }
  function reqKindOf(type, hr, leaveTypes, title) {
    if (type === 'customer' || type === 'vendor') return type;
    const x = hr || {}; if (x.ot) return 'ot';
    const t = String(x.type == null ? '' : x.type).trim();
    if (!t) { const head = String(title == null ? '' : title).split(' — ')[0].trim();
      return /^طلب إجازة/.test(head) ? 'leave' : /^طلب سُ?لفة/.test(head) ? 'advance' : /^طلب فترة راحة/.test(head) ? 'rest' : /^(وقت إضافي|يوم راحة)/.test(head) ? 'ot' : 'special'; }
    if ((Array.isArray(leaveTypes) && leaveTypes.includes(t)) || /^إجازة/.test(t)) return 'leave';
    if (t === 'سُلفة' || t === 'سلفة') return 'advance';
    return t === 'فترة راحة' ? 'rest' : 'special';
  }
  const ELEMENTS = [
    // the meeting's text: «تقرير المهام هتبقي التقارير اليومية» — one summary a day of what is open for the recipient's role
    { id: 'daily', label: 'التقارير اليومية', perm: null, types: [
      { id: 'summary', label: 'ملخص', kind: 'due', states: [S('day', 'ملخص اليوم', { level: 'info', timed: true })] }] },
    { id: 'custody', label: 'عهدة التشغيل', perm: 'accounts.view', types: [
      { id: 'balance', label: 'الرصيد', states: [S('deposit', 'إيداع', { kind: 'event' }), S('withdraw', 'سحب', { kind: 'event' }), S('low', 'العهدة قربت تخلص', { kind: 'state', level: 'critical', param: { key: 'floor', label: 'أقل من (ج.م)', def: 200 } })] }] },
    { id: 'team', label: 'أعضاء الفريق', perm: 'hr.view', types: [
      { id: 'status', label: 'حالة', states: [S('eval_due', 'التقييم الشهري', { kind: 'due', days: [28] }), S('no_in', 'لم يسجل حضور', { kind: 'state', param: { key: 'late_min', label: 'بعد ميعاده بكام دقيقة', def: 60 } }),
        S('ot_start', 'بدء وقت إضافي', { kind: 'event' }), S('no_out', 'لم يسجل انصراف', { kind: 'state' })] },
      // decision 1 (his second drawing): the attendance only — the requests are «طلبات الفريق › النوع»
      // … and the members' own changes (Safwat 2 Dec: «ناقص في الوضع اضافة عضو و حذف عضو و تعديل عضو و وقف عضو و تنشيط عضو») — the engine
      // keeps them from its own look at the team (_shared/team-changes.js), never from the activity log
      { id: 'update', label: 'تحديث', states: [S('clock_in', 'تسجيل الحضور', { kind: 'event' }), S('clock_out', 'تسجيل الانصراف', { kind: 'event' }),
        S('member_add', 'إضافة عضو', { kind: 'event' }), S('member_delete', 'حذف عضو', { kind: 'event', level: 'important' }), S('member_edit', 'تعديل عضو', { kind: 'event' }),
        S('member_suspend', 'وقف عضو', { kind: 'event', level: 'important' }), S('member_activate', 'تنشيط عضو', { kind: 'event' }),
        // Safwat 2 Dec (2026-12-02-direct-alerts.md): a role's or a member's permissions changed — the database's own alert (perm_change_alert)
        // takes this rule (alerts_rule_pick, 0210); the engine has nothing to look for
        S('perms', 'تغيير صلاحيات', { kind: 'event', level: 'important' })] }] },
    { id: 'orders', label: 'الأوردرات الرئيسية', perm: 'orders.view', types: [
      { id: 'confirm', label: 'حالة التأكيد', dyn: 'confirm', kind: 'state', states: [S('مؤكد بعربون', 'مؤكد بعربون'), S('غير مؤكد', 'غير مؤكد')] },
      { id: 'status', label: 'حالة الأوردر', dyn: 'order', kind: 'state', states: [S('جاري التنفيذ', 'جاري التنفيذ'), S('معلّق', 'معلّق'), S('جاهز للشحن', 'جاهز للشحن')] },
      { id: 'delay', label: 'حالة التأخير', kind: 'state', states: [S('late', 'متأخر', { level: 'critical' }), S('ok', 'غير متأخر', { level: 'info' }), S('risk', 'قابل للتأخير')] },
      // Safwat 2 Dec («القيم» … «اكبر من ، اصغر من» زي اجمالي الشراء للعملاء في التقارير — docs/superpowers/plans/2026-12-02-orders-value.md):
      // a report's data type only (`report: true` — never an alert): the orders whose total is over / under the number typed with
      // the state («gt:1000» · «lt:5000» — the two of one part = between them; IBAgentReady.numPair)
      { id: 'value', label: 'القيم', kind: 'state', report: true, typed: 'num', unit: 'ج.م', states: [S('gt', 'أكبر من'), S('lt', 'أصغر من')] },
      { id: 'update', label: 'تحديث', kind: 'event', states: [S('new', 'أوردر جديد'), S('edit', 'تعديل أوردر'), S('delete', 'حذف أوردر')] },
      // the bell's redesign (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-bell-redesign.md decision 5)
      { id: 'shipping', label: 'الشحن', kind: 'state', states: [S('no_bosta', 'جاهز للشحن ومااتبعتش لبوسطة', { param: { key: 'days', label: 'بعد كام يوم', def: 1 } }),
        S('cod_error', 'تحصيل بوسطة مااتحدثش', { level: 'critical' })] },
      // «حالة الشحن» (Safwat 13 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md decision 21): the order's shipment stage
      // (order_tracking — the «التتبع» tab's own stages, Bosta and the manual companies), and «متأخر / مشكلة» = a failed attempt or more
      // than 3 days in one stage (IBTracking.stuck). An open stage alerts while the shipment is in it; a stage that ends one (delivered ·
      // returned · lost · damaged — decision 27 · cancelled) once, when it enters it. The main orders only (the sub-orders: no — Safwat)
      { id: 'ship', label: 'حالة الشحن', kind: 'state', states: [S('label', 'لسه مفيش بيك أب', { level: 'info' }), S('waiting', 'مستني المندوب'), S('picked', 'اتستلمت منا', { level: 'info' }),
        S('transit', 'في الطريق', { level: 'info' }), S('out', 'خرجت للتوصيل'), S('delivered', 'اتسلّمت للعميل', { level: 'info' }), S('failed', 'محاولة فاشلة / مؤجل', { level: 'critical' }),
        S('returning', 'مرتجع في الطريق', { level: 'important' }), S('returned', 'رجعتلنا', { level: 'important' }), S('lost', 'ضاعت', { level: 'critical' }), S('damaged', 'تالفة', { level: 'critical' }), S('cancelled', 'اتلغت'),
        S('stuck', 'متأخر / مشكلة', { level: 'critical' })] }] },
    // `maker` (Safwat 3 Dec — «المبتكرين» في المستلم, docs/superpowers/plans/2026-12-03-maker-recipients.md): an alert about one maker —
    // its sub-order, his money move, a piece of his lost, the element «المبتكرين» — can go to that maker himself (makerOwned)
    { id: 'subs', label: 'الأوردرات الفرعية', perm: 'orders.view', maker: true, types: [
      { id: 'status', label: 'حالة الأوردر الفرعي', dyn: 'sub', kind: 'state', states: [S('مؤكد', 'مؤكد جديد'), S('جاهز للشحن من المبتكر للعميل', 'جاهز للشحن من المبتكر للعميل'), S('جاهز للشحن من المبتكر للمخزن', 'جاهز للشحن من المبتكر للمخزن')] },
      { id: 'delay', label: 'حالة التأخير', kind: 'state', states: [S('late', 'متأخر', { level: 'critical' }), S('ok', 'غير متأخر', { level: 'info' }), S('risk', 'قابل للتأخير')] },
      { id: 'update', label: 'تحديث', kind: 'event', states: [S('new', 'أوردر فرعي جديد'), S('edit', 'تعديل أوردر فرعي'), S('delete', 'حذف أوردر فرعي')] }] },
    // Safwat 5 Dec («المنتج يبقا ليه تلات انواع بيانات "تفصيل ، تحديث ، كمية"»): «التفاصيل» · «تحديث» · «الكمية المتوفرة»; «المرتجعات» is no
    // type any more — its one state is an update of the products (0218 moved the saved rule)
    { id: 'products', label: 'المنتجات', perm: 'products.view', types: [
      // the product's details — for the reports only (`report: true`: the alert form never offers it). A state is a detail; in the report
      // form each takes its values under it — price / weight «من / لحد», the sizes / colours / materials / styles the site's products have
      // (none picked = all) — kept in the state ('price:1000..3000' · 'colors:Black|Beige'; IBAgentReady.detParse), the details of one
      // part read together (AND). The site's attributes: products.attrs (0221)
      { id: 'details', label: 'التفاصيل', kind: 'state', report: true, typed: 'det',
        states: [S('price', 'السعر'), S('size', 'المقاس'), S('colors', 'الألوان'), S('material', 'الخامة'), S('weight', 'الوزن'), S('style', 'الستايل')] },
      { id: 'update', label: 'تحديث', kind: 'event', states: [S('trash', 'حذف منتج'), S('batch', 'إضافة دفعة منتجات'), S('draft', 'تحويل لمسودة'), S('edit', 'تعديل بيانات'), S('move', 'نقل منتجات'),
        S('cat_add', 'إضافة قسم جديد'), S('cat_delete', 'حذف قسم'), S('cat_edit', 'تعديل قسم'),
        // a piece held from the warehouse for a new order (the automatic pull — woo-write autoPullNewOrders; 0210 gives it this rule)
        S('pulled', 'سحب تلقائي من المخزن'),
        // the meeting's text («العمليات والشحن — مرتجع يحتاج فحص»): a return in the stock waiting for its inspection — a state in «تحديث»
        // (Safwat 5 Dec): it stays till the return is inspected
        S('wait', 'مرتجع يحتاج فحص', { kind: 'state' })] },
      // Safwat 5 Dec («بدل … من "حالة المنتج" الي "الكمية المتوفرة"»): the quantity left on the site — the id «stock» stays
      { id: 'stock', label: 'الكمية المتوفرة', kind: 'state', states: [S('out', 'الكمية نفدت'), S('left1', 'باقي 1 في المخزون'), S('left3', 'باقي 3 في المخزون')] }] },
    { id: 'accounts', label: 'الحسابات', perm: 'accounts.view', types: [
      // Safwat 2 Dec: «مصاريف» — the kind; «المصروفات» is the whole section (these four types of it)
      { id: 'expenses', label: 'مصاريف', kind: 'event', states: [S('deposit', 'إيداع'), S('withdraw', 'سحب')] },
      { id: 'payroll', label: 'مرتبات', states: [S('withdraw', 'سحب', { kind: 'event' }), S('due', 'قبل يوم الصرف', { kind: 'due', param: { key: 'days', label: 'قبلها بكام يوم', def: 2 } })] },
      { id: 'subs', label: 'اشتراكات', states: [S('withdraw', 'سحب', { kind: 'event' }), S('due', 'قبل التجديد', { kind: 'due', param: { key: 'days', label: 'قبلها بكام يوم', def: 3 } })] },
      { id: 'ads', label: 'إعلانات', kind: 'event', states: [S('deposit', 'إيداع'), S('withdraw', 'سحب')] },
      { id: 'makers', label: 'حسابات المبتكرين', states: [S('deposit', 'إيداع', { kind: 'event', maker: true }), S('withdraw', 'سحب', { kind: 'event', maker: true }), S('close_due', 'قبل تقفيل الحسابات', { kind: 'due', param: { key: 'days', label: 'قبلها بكام يوم', def: 2 } })] },
      { id: 'real', label: 'الحساب الفعلي', kind: 'event', states: [S('deposit', 'إيداع'), S('withdraw', 'سحب'), S('negative', 'حساب بالسالب', { kind: 'state', level: 'critical' })] },
      // the meeting's text: «الحركة المالية ملخص الاجراءات» — the day's deposits and withdrawals in one line
      { id: 'summary', label: 'الحركة المالية', kind: 'due', states: [S('day', 'ملخص اليوم', { level: 'info', timed: true })] },
      // the shipping plan task 6 (Safwat 7 / 12 Dec, decision 13 — 0240): Bosta's Wednesday transfer — the net of the shipments delivered
      // Wednesday–Tuesday before it; 10 AM on the Wednesday and 6 PM every day until «حولت» is recorded (each a new entity, an event)
      { id: 'bosta', label: 'تحويل بوسطة', kind: 'event', states: [S('cashout', 'بوسطة حولت', { level: 'important' })] },
      // 0268 (ship-money-pickup ب5 — Safwat 15 Dec, decision 13): an order the maker's courier collected went back from «مكتمل» after the
      // automatic Dokan request — nothing undoes itself; the accounts fix it by hand (the order, the maker and the numbers in the alert)
      { id: 'collect', label: 'تحصيل المبتكر', kind: 'event', states: [S('back', 'أوردر رجع من مكتمل بعد خصم المبتكر', { level: 'critical' })] },
      // Safwat 1 Dec [#3] (2026-12-01-dec1-requests.md 4.3): «مبيعات» — a report's data type only (`report: true` — never an alert): the
      // sales of the period by the order's status, counted by the accounts page's own function (accounts_sales, 0193)
      { id: 'sales', label: 'مبيعات', kind: 'state', report: true, states: [S('completed', 'مكتمل'), S('refunded', 'مرتجع'), S('cancelled', 'ملغي'), S('failed', 'فشل'),
        S('on_hold', 'معلق'), S('in_progress', 'تحت التنفيذ'), S('placed', 'أوردرات الفترة')] }] },
    // Safwat 29 Nov (his second drawing — decision 1): «النوع» (a new request of each kind) and «تحديث» in his order; the rules saved
    // on the first one (`type` · each kind › new / late) moved to these ids in 0179
    // Safwat 2 Dec (2026-12-02-direct-alerts.md — «ضيفهم للكتالوج»): the member's own notices the database writes to him alone (his
    // manager's note, an action on his evaluation, his bank account changed) — each takes its rule here (0210), seen by him only
    { id: 'mine', label: 'إشعاراتي', perm: null, types: [
      { id: 'personal', label: 'إشعارات شخصية', kind: 'event', states: [S('note', 'ملاحظة من المدير'), S('eval', 'إجراء على تقييمي'), S('bank', 'تغيير الحساب البنكي', { level: 'important' })] }] },
    { id: 'tickets', label: 'طلبات الفريق', perm: 'tickets.view', types: [
      { id: 'kind', label: 'النوع', kind: 'event', states: KIND_STATES.map((k) => S(k, REQ_KINDS.find((x) => x[0] === k)[1], { level: 'important' })) },
      { id: 'update', label: 'تحديث', kind: 'event', states: [S('approve', 'موافقة'), S('edit', 'تعديل طلب'), S('in_progress', 'جاري العمل'), S('waiting', 'في انتظار الرد'), S('resolved', 'تم الحل'),
        S('late', 'طلبات متأخرة', { kind: 'state', level: 'critical' }), S('new', 'طلبات جديدة', { level: 'important' }), S('reject', 'رفض')] }] },
    { id: 'messages', label: 'الرسايل', perm: 'cs.view', types: [
      { id: 'customers', label: 'رسايل العملاء', states: [S('new', 'رسايل جديدة', { kind: 'event', level: 'important' }), S('waiting', 'في انتظار الرد', { kind: 'state' }), S('late', 'رسايل متأخرة', { kind: 'state', level: 'critical' })] },
      { id: 'vendors', label: 'رسايل المبتكرين', states: [S('new', 'رسايل جديدة', { kind: 'event', level: 'important' }), S('late', 'رسايل متأخرة', { kind: 'state', level: 'critical' })] },
      // «تقييم العملاء» (ratings › تقييم عميل واطي) is gone from the alerts and the reports (Safwat 2 Dec: «شيل تقييم العملاء من التقارير و
      // التنبيهات») — GONE below: a rule saved on it is read by no one until 0198 deletes it
      { id: 'comments', label: 'السوشيال ميديا', states: [S('new', 'تعليقات جديدة', { kind: 'event' }), S('late', 'تعليقات متأخرة', { kind: 'state' })] }] },
    // Safwat 1 Dec [#2] (4.2): «العملاء» — a report's element only (`report: true`): the customers of the customer-service page, narrowed
    // by its own filters (IBCustomerFilters — the same ones as the customers' table and a segment's conditions)
    // Safwat 2 Dec (his drawing of the element — docs/superpowers/plans/2026-12-02-customers-element.md): eleven data types, each its own
    // part of a report (العنصر «العملاء» › نوع البيانات › الوضع); the parts of one report narrow the same customers together. The ids and
    // the names are IBCustomerFilters.TYPES' own (a test compares them); a typed state carries what was typed («gt:1000», «before:30»)
    // Safwat 3 Dec (docs/superpowers/plans/2026-12-05-customer-alerts.md — «العملاء كعنصر في التنبيهات … نوع التنبيه "حالة الاوردر الرئيسي و
    // حالة الاوردر الفرعي" … تنبيهات تتبعت للعميل مباشرة»): the order's own customer gets his message (`customer` — WhatsApp from a customers'
    // number, e-mail when he has an account; never the bell) when his order, or a product of it, moved into the state since the last run
    // (the orders' own status log). Alert-only (`alert`): their data is the reports' «الأوردرات الرئيسية › حالة الأوردر» and «الأوردرات
    // الفرعية › حالة الأوردر الفرعي»; the report's «العملاء» stays the customers' own data types (IBCustomerFilters.TYPES — `report`)
    // Safwat 14 Dec («رسالة تاكيد الاوردرات … من خلال التنبيهات» · «أول ما الأوردر يوصل»): «أوردر جديد» — his message the moment his order
    // comes in (the engine reads the orders inserted since the last run; not a status move)
    // Safwat 15 Dec («عايز نوع التنبيه تشيل اورد جديد منه و يبقي نوع التنبيه اوردر رئيسي و الوضع يبقي اوردر جديد … لو قيمة الاوردر اعلي او
    // تساوي 2000 رسالة و اقل من 2000 رسالة تانية»): «أوردر جديد» is the first state of «حالة الأوردر الرئيسي» (`first` — before the system's
    // own statuses), and on it alone the customer's message splits by the order's products' value (no shipping): `customer_min` and its
    // second message `customer_tpl_low` (customerSplit). The type «أوردر جديد» moved there (moved = notif_rule_moved, 0263)
    // Safwat 26 Dec («على طول دايمًا»): it is also the one message that does not wait for the end of the quiet hours (`anyHour`) — the
    // customer has just ordered; every other state of the two types waits as before
    { id: 'customers', label: 'العملاء', perm: 'cs.view', types: [
      { id: 'order_status', label: 'حالة الأوردر الرئيسي', dyn: 'order', kind: 'event', alert: true, customer: true, first: [S('new', 'أوردر جديد', { anyHour: true })], states: [S('new', 'أوردر جديد', { anyHour: true }), S('جاري التنفيذ', 'جاري التنفيذ'), S('جاهز للشحن', 'جاهز للشحن'), S('قيد الشحن', 'قيد الشحن'), S('مكتمل', 'مكتمل')] },
      { id: 'sub_status', label: 'حالة الأوردر الفرعي', dyn: 'sub', kind: 'event', alert: true, customer: true, states: [S('مؤكد', 'مؤكد جديد'), S('جاهز للشحن من المبتكر للعميل', 'جاهز للشحن من المبتكر للعميل'), S('تم الشحن للعميل', 'تم الشحن للعميل')] },
      { id: 'list', report: true, label: 'كل العملاء', kind: 'state', states: [S('all', 'كل العملاء')] },
      { id: 'chans', report: true, label: 'القنوات', kind: 'state', states: [S('x', 'إكس'), S('snapchat', 'سناب شات'), S('facebook', 'فيسبوك'), S('instagram', 'إنستجرام'), S('tiktok', 'تيك توك'), S('google', 'جوجل'), S('organic', 'أورجانيك'), S('whatsapp', 'واتساب'), S('site', 'الموقع')] },
      { id: 'moods', report: true, label: 'تقييم العميل', dyn: 'mood', kind: 'state', states: [S('سعيد', 'جيد'), S('متوسط', 'متوسط'), S('متضايق', 'غير جيد')] },
      { id: 'stages', report: true, label: 'حالة العميل', kind: 'state', states: [S('استفسار', 'استفسار'), S('مهتم', 'مهتم'), S('عميل', 'عميل'), S('عميل متكرر', 'عميل متكرر'), S('VIP', 'VIP')] },
      { id: 'total', report: true, label: 'إجمالي الشراء', kind: 'state', typed: 'num', states: [S('gt', 'أكبر من'), S('lt', 'أصغر من')] },
      { id: 'orders', report: true, label: 'عدد الأوردرات', kind: 'state', typed: 'num', states: [S('gt', 'أكبر من'), S('lt', 'أصغر من')] },
      { id: 'stars', report: true, label: 'التقييم التلقائي', kind: 'state', states: [S('1-3', 'من 1 إلى 3'), S('3-4', 'من 3 إلى 4'), S('4-5', 'من 4 إلى 5')] },
      { id: 'team', report: true, label: 'تقييم الفريق', kind: 'state', states: [S('1-3', 'من 1 إلى 3'), S('3-4', 'من 3 إلى 4'), S('4-5', 'من 4 إلى 5')] },
      { id: 'last_order', report: true, label: 'آخر أوردر', kind: 'state', typed: 'days', states: [S('before', 'عدد الأيام قبل'), S('within', 'خلال مدة محددة')] },
      { id: 'last_active', report: true, label: 'آخر نشاط', kind: 'state', typed: 'days', states: [S('before', 'عدد الأيام قبل'), S('within', 'خلال مدة محددة')] },
      { id: 'pay', report: true, label: 'طريقة الدفع', kind: 'state', states: [S('cod', 'نقدًا عند الاستلام'), S('card', 'فيزا'), S('souhoola', 'سهولة (تسهيل نقدي)'), S('installments', 'تقسيط بنكي'), S('wallet', 'محفظة إلكترونية')] },
      { id: 'confirm', report: true, label: 'حالة التأكيد', kind: 'state', states: [S('deposit', 'بعربون'), S('nodeposit', 'بدون عربون')] }] },
    // Safwat 6 Dec («نعمل قسم تنبيهات للرد الالي ونحط الرد الالي عنصر» — docs/superpowers/plans/2026-12-06-autoreply-alerts.md): each type
    // its own table — «مستني موافقة» ar_approvals (to the request's approvers and the admin only), «السيستم اتعلّم» ar_learned, «الإرسال»
    // ar_runs (the engine's log) — and «تحديث» the engine's own look at the replies and the master switch (_shared/ar-changes.js — never
    // the activity log). The team's own things (its replies, threads and what was learned from it) reach the admin only. Never a
    // customer's words, a reply's text or a phone in an alert
    { id: 'autoreply', label: 'الرد الآلي', perm: 'cs.view', types: [
      { id: 'approvals', label: 'مستني موافقة', states: [S('new', 'طلب جديد مستني موافقة', { kind: 'event', level: 'important' }),
        S('near', 'المهلة قرّبت تخلص', { kind: 'state', level: 'critical', param: { key: 'min', label: 'قبلها بكام دقيقة', def: 10 } }),
        S('expired', 'المهلة خلصت ومحدش وافق', { kind: 'event', level: 'critical' }),
        S('unsaved', 'اتوافق عليه ولسه محدش داس «حفظ»', { kind: 'state', level: 'important', param: { key: 'min', label: 'بقاله أكتر من كام دقيقة', def: 30 } }),
        S('rejected', 'اترفض', { kind: 'event', level: 'info' })] },
      { id: 'learned', label: 'السيستم اتعلّم', states: [S('unknown', 'رسالة محدش فهمها', { kind: 'event', level: 'info' }), S('pending', 'اقتراحات مستنية قرارك', { kind: 'state', level: 'normal' })] },
      { id: 'sending', label: 'الإرسال', states: [S('failed', 'رسالة فشلت', { kind: 'event', level: 'critical' }), S('held', 'رسايل محجوزة', { kind: 'state', level: 'important' }),
        S('cap', 'الحد اليومي خلص على رقم', { kind: 'event', level: 'important' }), S('handoff', 'محادثة اتحوّلت لعضو من الفريق', { kind: 'event', level: 'important' }),
        S('ext', 'المساعد الخارجي رد على محادثة', { kind: 'event', level: 'info' })] },
      { id: 'update', label: 'تحديث', kind: 'event', states: [S('item_add', 'إضافة رد أو استفسار أو طلب'), S('item_edit', 'تعديل رد أو استفسار أو طلب'), S('item_delete', 'حذف رد أو استفسار أو طلب'),
        S('item_on', 'تشغيل رد'), S('item_off', 'إيقاف رد'), S('live_on', 'تشغيل الرد الآلي', { level: 'important' }), S('live_off', 'إيقاف الرد الآلي', { level: 'important' })] }] },
    // perm null: each assistant's alert names the members who see that assistant (ai_agents.perm) — notify/rules.ts
    { id: 'ai', label: 'الذكاء الاصطناعي', perm: null, types: [
      // his drawing's order. `agent` = the assistant the alert comes from (its mark in the bell, its chat from the alert's popup)
      { id: 'info', label: 'معلومات', kind: 'event', states: [S('trends', 'آخر التريندات', { agent: 'designer' }), S('rival_ads', 'إعلانات المنافسين', { agent: 'buyer' }),
        S('faults', 'أعطال النظام', { agent: 'dev', level: 'critical' }), S('pixel', 'حالة البيكسل', { agent: 'buyer' }), S('wp', 'تحديثات ووردبريس', { agent: 'dev' }),
        S('campaigns', 'أداء الحملات الإعلانية', { agent: 'buyer' }), S('api', 'مشاكل API', { agent: 'dev' }),
        S('storage', 'مساحة التخزين', { agent: 'dev', kind: 'state', level: 'critical', param: { key: 'pct', label: 'لما توصل كام %', def: 80 } }), S('speed', 'كفاءة النظام', { agent: 'dev' }),
        // Safwat 2 Dec (his second drawing — docs/superpowers/plans/2026-12-02-ai-alerts-2.md): the page's posts and their numbers (mkt_posts)
        S('posts', 'أداء المنشورات (السوشيال ميديا)', { agent: 'buyer' }),
        // the media buyer stopped a campaign by himself (the rule «autoStopMode = auto» — mkt-ads; 0210 gives its alert this rule)
        S('auto_stop', 'إيقاف حملة تلقائي', { agent: 'buyer', level: 'important' })] },
      // «كل تنبيهات التحديث تبقى عند المدير العام يعني تيجي من خلاله»: what changed in the assistants' own setup — a rule (a written one
      // or one that runs by itself), a skill, an assistant — and (his second drawing, 2 Dec) a post published, edited or deleted
      { id: 'update', label: 'تحديث', kind: 'event', states: [['rule_add', 'إضافة قاعدة'], ['rule_delete', 'حذف قاعدة'], ['rule_edit', 'تعديل قاعدة'], ['skill_add', 'إضافة سكيل'], ['skill_delete', 'حذف سكيل'],
        ['skill_edit', 'تعديل سكيل'], ['agent_add', 'إضافة مساعد'], ['agent_edit', 'تعديل مساعد'], ['agent_delete', 'حذف مساعد'],
        ['post_publish', 'نشر بوست'], ['post_edit', 'تعديل بوست'], ['post_delete', 'حذف بوست']].map(([id, label]) => S(id, label, { agent: 'manager' })) }] },
      // (the first division's types his drawing does not hold — «بناء حملة», each built-in assistant's «ملخص الفريق اليومي» / «الشغل
      // المتأخر عند الفريق» / «قواعد المساعد» and «باقي المساعدين» — are gone: Safwat 3 Dec «امسحها» — OLD_AI / GONE below, 0211)
    // P8 — «اعمل تصميمك»: the design's own state, the queue the team works from, and the one that waited over a day (the same 24 hours the
    // review page says «متأخر» for). The element is here in both copies of the catalogue, byte for byte, and notify/rules.ts reads it.
    { id: 'designs', label: 'اعمل تصميمك', perm: 'orders.view', types: [
      { id: 'status', label: 'حالة التصميم', kind: 'state', states: [S('pending_review', 'مستني المراجعة'), S('needs_changes', 'مستني العميل'), S('approved', 'جاهز للطباعة'),
        S('printed', 'اتطبع'), S('late', 'متأخر', { level: 'critical', param: { key: 'hours', label: 'مستني أكتر من (ساعة)', def: 24 } })] }] },
    { id: 'makers', label: 'المبتكرين', perm: 'vendors.view', maker: true, types: [
      // Safwat 21 Dec («شيل الاوردر الملغي من حالة التصنيع» — docs/superpowers/plans/2026-12-21-sub-status-alerts.md): «أوردرات ملغية»
      // is gone from here — a cancelled product is one of the sub-order's own statuses below
      { id: 'making', label: 'حالة التصنيع', states: [S('late', 'أوردرات متأخرة', { kind: 'state', level: 'critical' }), S('risk', 'أوردرات قابلة للتأخير', { kind: 'state' })] },
      // Safwat 2 Dec (his drawing — docs/superpowers/plans/2026-12-02-maker-subs.md): a maker's sub-order — one alert a maker and order,
      // from the orders' own status log. Safwat 21 Dec: a state for every product status the system has (`dyn` — a status the admin adds
      // is a state of its own), instead of «مؤكد جديد» / «قيد التنفيذ» / «كل حالات الأوردرات الفرعية»; «مؤكد» keeps its own meaning (the
      // order confirmed, or his products moved into «مؤكد» — «حالة التصنيع › أوردرات مؤكدة جديدة» moved here in 0204)
      { id: 'subs', label: 'الأوردرات الفرعية', kind: 'event', dyn: 'sub', states: [S('مؤكد', 'مؤكد جديد'), S('قيد التنفيذ', 'قيد التنفيذ'), S('ملغي', 'ملغي')] },
      { id: 'accounts', label: 'حسابات المبتكر', kind: 'event', states: [S('withdraw', 'طلب سحب', { level: 'important' }), S('settle', 'تقفيل الحسابات'),
        S('withdraw_wait', 'طلب سحب مستني', { kind: 'state', param: { key: 'days', label: 'بقاله أكتر من كام يوم', def: 2 } })] },
      // the maker portal v2 (docs/superpowers/plans/2026-12-23-maker-portal-v2.md phase 3): a request a maker sent from the portal (0287
      // portal_requests) — for the team that decides it («بوابة المبتكرين»), never a message to the maker; the kind only (the bank one's note stays out)
      { id: 'portal', label: 'طلبات البوابة', kind: 'event', maker: false, states: [S('new', 'طلب جديد من البوابة', { level: 'important' }),
        S('wait', 'طلب مستني قرار', { kind: 'state', param: { key: 'days', label: 'بقاله أكتر من كام يوم', def: 2 } })] },
      // the team's own work on his record (who changed what) and the follow-up labels («البوابة مابتعرضهاش» — 0178) are the team's: never
      // a message to the maker (0213 — «المبتكرين» في المستلم)
      { id: 'update', label: 'تحديث', kind: 'event', maker: false, states: [S('add', 'إضافة مبتكر'), S('delete', 'حذف مبتكر'), S('edit', 'تعديل بيانات'), S('brand', 'إضافة براند'), S('move', 'نقل منتجات'), S('status', 'حالة المبتكر')] },
      // Safwat 29 Nov (0178 — docs/superpowers/plans/2026-11-29-maker-labels.md): a follow-up label put on a maker — any, or one of the list
      { id: 'label', label: 'حالة المتابعة', dyn: 'makerLabel', kind: 'event', maker: false, any: 'أي حالة متابعة', states: [S('any', 'أي حالة متابعة'), S('late', 'عنده تأخير'), S('deposit', 'عربون'),
        S('lost', 'منتج مفقود'), S('exchange', 'استبدال'), S('waybill', 'إصدار بوليصة'), S('new_products', 'منتجات جديدة'), S('price', 'تغيير سعر')] },
      // Safwat 13 Dec (0246 — docs/superpowers/plans/2026-12-13-maker-exec.md): the execution limits — his «قيد التنفيذ» orders / pieces
      // near a limit, at it (his products put to draft on the site), back under it (the team decides: «رجّع المنتجات» / «بعدين»), back on;
      // from maker_exec_events (woo-sync exec_tick / exec_resume). «ترجّع منتجاته؟» is the team's question — never a message to the maker
      { id: 'exec', label: 'حدود التنفيذ', kind: 'event', states: [S('near', 'قرّب من الحد الأقصى للتنفيذ', { level: 'important' }), S('paused', 'وصل للحد الأقصى — منتجاته اتقفلت', { level: 'critical' }),
        S('back', 'نزل تحت الحد — ترجّع منتجاته؟', { level: 'important', maker: false }), S('resumed', 'منتجاته رجعت')] }] },
    // the bell's redesign decision 5: the stock's own alerts and the admin's links
    { id: 'inventory', label: 'المخزن', perm: 'inventory.view', types: [
      { id: 'consolidation', label: 'التجميع', kind: 'state', states: [S('late', 'تجميع أوردر عدّى مدته', { level: 'critical', param: { key: 'days', label: 'بعد كام يوم', def: 5 } })] },
      { id: 'lost', label: 'المفقودات', kind: 'event', maker: true, states: [S('new', 'قطعة اتعلّمت مفقود', { level: 'critical' })] }] },
    { id: 'system', label: 'السيستم', perm: 'settings.view', types: [
      { id: 'links', label: 'الربط بالمنصات', kind: 'state', states: [S('down', 'ربط منصة وقف', { level: 'critical' })] }] },
  ];
  const REPEATS = [['once', 'غير متكرر'], ['24h', 'كل 24 ساعة'], ['48h', 'كل 48 ساعة'], ['weekly', 'أسبوعيًا'], ['monthly', 'شهريًا'], ['days', 'أيام محددة من الشهر']];
  // the send time (Safwat 1 Dec [#13, #14] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3): `instant` = «لحظي» — the alert is
  // written on the engine's first tick after the thing happens, at any hour; else «في ميعاد» — `at` 'HH:MM' (typed as the hour 1–12, the
  // minute 00–59 and ص / م). A report with a fixed time (a rule in «تقرير» mode, a summary of the day — the states flagged `timed`) has
  // no «لحظي». The repeat: one of REPEATS, or «كل N دقيقة» as '<N>m' — never under REPEAT_MIN minutes (the list has no such choice yet;
  // the rule is the validation's and the engine's all the same).
  const REPEAT_MIN = 15; const REPEAT_MAX = 43200; // minutes: a quarter of an hour … 30 days
  const REPEAT_MINUTES = { '24h': 1440, '48h': 2880, weekly: 10080, monthly: 43200, days: 1440 };
  const EVERY_M = /^([1-9]\d{0,4})m$/;
  // a repeat's gap in minutes: null = «غير متكرر», NaN = no repeat at all
  function repeatMinutes(repeat) { const r = String(repeat == null ? '' : repeat); if (r === 'once') return null; if (REPEAT_MINUTES[r]) return REPEAT_MINUTES[r]; const m = EVERY_M.exec(r); return m ? Number(m[1]) : NaN; }
  const repeatLabel = (repeat) => { const hit = REPEATS.find(([k]) => k === repeat); if (hit) return hit[1]; const m = EVERY_M.exec(String(repeat == null ? '' : repeat)); return m ? 'كل ' + m[1] + ' دقيقة' : ''; };
  const TIME_HINT = 'اكتب الميعاد صح: الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 وبعدها ص أو م — زي 9:05 ص';
  // the send time as one list (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-alert-timing.md): «لحظي» (`instant`) · «ميعاد محدد» (the
  // time) · «ميعاد ويوم محدد» (the time and days of the month — `repeat = 'days'` — from 1 to DAY_MAX, so the day is there every month;
  // sent on each of them at its time, every month). Nothing new is kept: a rule opens on its own (`whenOf`)
  const WHENS = [['now', 'لحظي'], ['time', 'ميعاد محدد'], ['day', 'ميعاد ويوم محدد']];
  const DAY_MAX = 29;
  const whenOf = (r) => (!r ? 'time' : isInstant(r) ? 'now' : r.repeat === 'days' ? 'day' : 'time');
  // who in the rule's roles receives it (Safwat 3 Dec — «خليني اختار المستوي مدير او موظف او الكل»): «الكل» every member of them ·
  // «مدير» a member whose level in his main role is «مدير» · «موظف» one whose level there is «موظف», or who has the role among his extra
  // ones (an extra role counts as «موظف» — 0096); «الإدارة» always, when it is one of the rule's roles. The engine (recipients) and the bell
  // (0163 — the sections a member sees) ask this one
  const AUDIENCES = [['all', 'الكل'], ['manager', 'مدير'], ['employee', 'موظف']];
  function reaches(rule, member) {
    if (!rule || !member) return false;
    // 0320: the members a report names («لكل عضو») reach it even with no role of theirs in it
    if (Array.isArray(rule.users) && rule.users.map(String).includes(String(member.id))) return true;
    const want = Array.isArray(rule.roles) ? rule.roles : []; const extra = Array.isArray(member.extra_roles) ? member.extra_roles : [];
    const main = want.includes(member.role_id); const asExtra = extra.some((x) => want.includes(x));
    if (member.role_id === 'admin' && main) return true;
    const lv = member.level === 'manager' || member.level === 'viewer' ? member.level : 'employee';
    const a = rule.audience === 'manager' || rule.audience === 'employee' ? rule.audience : 'all';
    if (a === 'manager') return main && lv === 'manager';
    if (a === 'employee') return (main && lv === 'employee') || asExtra;
    return main || asExtra;
  }
  const SHOWS = [['fixed', 'مدة محددة'], ['until_state', 'حتى تغيير الوضع'], ['until_read', 'حتى التحوّل لمقروء']];
  const SHOW_HOURS = { fixed: [12, 24, 48, 72, 168], until_state: [0, 4, 6], until_read: [2, 4, 6] };
  const CHANNELS = [['bell', 'الجرس'], ['email', 'إيميل'], ['whatsapp', 'واتساب']];
  // the bell's redesign decision 1: how much an alert matters — the bell's order (critical first) and how long it stays (showOf)
  // the four levels, highest first (Safwat 24 Nov — «حرج و تحتيها مهم و تحتيها عادي و تحتيها للمعرفة … المستخدم يقدر يختار»): a rule's own `level`
  // (picked in its form) wins over its state's default
  const LEVELS = [['critical', 'حرج'], ['important', 'مهم'], ['normal', 'عادي'], ['info', 'للمعرفة']];
  const LV_RANK = { critical: 0, important: 1, normal: 2, info: 3 };
  const INFO_MAX_H = 24; // an «info» alert leaves the bell 24 hours after it was written, read or not
  // several elements in one alert (Safwat 24 Nov — the bell's redesign decision 8, 0162): the rule's own element › type › state + up
  // to CONDS_MAX more (`conds`), and `mode`: «فردي» an alert per thing (each element's own, as before) · «تقرير» one alert per member and
  // run that holds them all, opened in the bell as one table
  const CONDS_MAX = 5;
  const MODES = [['single', 'فردي — تنبيه لكل حاجة'], ['report', 'تقرير — تنبيه واحد بكل الحاجات']];
  const LIVE_CHANNELS = ['bell', 'email', 'whatsapp']; // Safwat 24 Nov: e-mail and WhatsApp each behind its switch (settings «notif».channels)
  const el = (id) => ELEMENTS.find((e) => e.id === id) || null;
  const typeOf = (eid, tid) => { const e = el(eid); return e ? e.types.find((t) => t.id === tid) || null : null; };
  // the states of a type: the system's list for a `dyn` one (lists = { order, confirm, sub } — arrays of names; makerLabel — [key, name]
  // pairs), after the type's «any» state when it has one
  function statesOf(eid, tid, lists) {
    const t = typeOf(eid, tid); if (!t) return [];
    const dyn = t.dyn && lists && Array.isArray(lists[t.dyn]) && lists[t.dyn].length ? lists[t.dyn] : null;
    const k = { kind: t.kind || 'state' };
    if (dyn) return (t.any ? [S('any', t.any, k)] : []).concat((t.first || []).map((s) => Object.assign({}, k, s)), dyn.map((n) => (Array.isArray(n) ? S(String(n[0]), String(n[1] == null ? n[0] : n[1]), k) : S(String(n), String(n), k))));
    return t.states.map((s) => Object.assign({ kind: t.kind || 'state' }, s));
  }
  const stateOf = (eid, tid, sid, lists) => statesOf(eid, tid, lists).find((s) => s.id === sid) || null;
  // a report's own element or data type (Safwat 1 Dec — «العملاء», «الحسابات › مبيعات»): in the reports, never in an alert's form
  // a type taken out of the system: a rule (or a report's part) saved on it is no rule at all — not listed, not run, not offered
  // Safwat 3 Dec («تنبيهات الذكاء الاصطناعي القديمة اللي مش في رسمتك … امسحها»): the first division's assistants' types — the
  // designer's «بناء حملة», each built-in assistant's own type (its team's daily summary, the work late at its team, its own rules) and
  // «باقي المساعدين»; 0211 deletes the rules saved on them (notif_ai_old_gone)
  const OLD_AI = Object.freeze(['designer'].concat(AGENTS.map(([id]) => id), ['any']));
  const GONE = Object.freeze(['messages.ratings'].concat(OLD_AI.map((t) => 'ai.' + t)));
  const gone = (eid, tid) => GONE.includes(String(eid || '') + '.' + String(tid || ''));
  // by the id the rule reads as today (moved): «الديزاينر › التريندات» of the first division is «معلومات › آخر التريندات», not gone
  const goneMoved = (x) => { const [e, t] = moved(x.element, x.type, x.state); return gone(e, t); };
  /** A saved rule that still stands: neither its own type nor one of its extra elements' was taken out. */
  const standing = (r) => !!r && !goneMoved(r) && !(Array.isArray(r.conds) ? r.conds : []).some((x) => x && goneMoved(x));
  // the data types a report is made of (Safwat 2 Dec: «شيل مساعدين الذكاء الاصطناعي من دروب داون نوع البيانات في التقارير»): not the first
  // division's types (`old` — each assistant by its name) unless a saved report is already on one (`keep`)
  const reportTypes = (eid, keep) => { const e = el(eid); return e ? e.types.filter((t) => !t.alert && (!t.old || t.id === keep)) : []; };
  const reportOnly = (eid, tid) => { const e = el(eid); if (!e) return false; if (e.report) return true; const t = tid == null ? null : typeOf(eid, tid); return !!(t && t.report); };
  const alertElements = () => ELEMENTS.filter((e) => !e.report);
  // `keep`: the type a saved rule is on — an `old` one is offered to that rule alone
  const alertTypes = (eid, keep) => { const e = el(eid); return e && !e.report ? e.types.filter((t) => !t.report && (!t.old || t.id === keep)) : []; };
  // the assistant an alert comes from: its state's own (`agent`) — the old division's types, each an assistant's, are gone (0211)
  const OWNER_NAMES = { designer: 'الديزاينر الذكي', buyer: 'الميديا باير الذكي', dev: 'المبرمج الذكي' };
  function ownerOf(eid, tid, sid) {
    if (eid !== 'ai') return null; const t = typeOf(eid, tid); const s = t ? t.states.find((x) => x.id === sid) : null;
    return (s && s.agent) || null;
  }
  const ownerName = (id) => OWNER_NAMES[id] || (AGENTS.find(([k]) => k === id) || [, ''])[1] || '';
  // a rule (and its extra elements) on the ids of today — a rule saved before a drawing reads as its moved ids until 0179 / 0197 move it;
  // `was` = the ids it is still saved on (its section is the one of that element: «السيستم» does not turn into an assistants' section
  // because the faults' rule in it reads as «الذكاء الاصطناعي» for a while)
  function movedRule(r) {
    if (!r || typeof r !== 'object') return r;
    const one = (x) => { const [e, t, s] = moved(x.element, x.type, x.state); return e === x.element && t === x.type && s === x.state ? x : Object.assign({}, x, { element: e, type: t, state: s }); };
    const own = one(r); const out = own === r ? r : Object.assign(own, { was: [r.element, r.type, r.state] }); const cs = Array.isArray(r.conds) ? r.conds.map(one) : null;
    return cs && cs.some((c, i) => c !== r.conds[i]) ? Object.assign({}, out, { conds: cs }) : out;
  }
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  // what is wrong with a rule (an Arabic line) or null — the same on the page and the server (notif_rule_save checks the shape again)
  function ruleError(r, lists) {
    if (!r || typeof r !== 'object') return 'تنبيه مش مظبوط';
    const name = String(r.name == null ? '' : r.name).trim(); if (!name) return 'اكتب اسم التنبيه'; if (name.length > 80 || /[<>]/.test(name)) return 'اسم التنبيه لحد 80 حرف من غير < >';
    if (!el(r.element)) return 'اختار العنصر'; if (!typeOf(r.element, r.type)) return 'اختار نوع التنبيه'; if (!stateOf(r.element, r.type, r.state, lists)) return 'اختار الوضع';
    if (reportOnly(r.element, r.type)) return 'ده للتقارير بس — مالوش تنبيه';
    if (r.instant === true && fixedTime(r)) return 'التقرير ده بميعاد ثابت — اختار «ميعاد محدد» أو «ميعاد ويوم محدد» واكتب الساعة';
    if (r.instant !== true && !HHMM.test(String(r.at || ''))) return TIME_HINT;
    const gap = repeatMinutes(r.repeat); if (Number.isNaN(gap)) return 'اختار التكرار';
    if (gap != null && gap < REPEAT_MIN) return 'أقل تكرار مسموح ' + REPEAT_MIN + ' دقيقة';
    if (gap != null && gap > REPEAT_MAX) return 'أكبر تكرار مسموح 30 يوم';
    if (r.repeat === 'days' && r.instant === true) return '«لحظي» مالوش أيام — اختار «ميعاد ويوم محدد»';
    if (r.repeat === 'days' && !(Array.isArray(r.days) && r.days.length && r.days.every((d) => Number.isInteger(d) && d >= 1 && d <= DAY_MAX))) return 'اختار أيام الشهر (من 1 لـ ' + DAY_MAX + ')';
    if (!SHOWS.some(([k]) => k === r.show)) return 'اختار مدة الظهور'; if (!SHOW_HOURS[r.show].includes(Number(r.hours))) return 'اختار المدة';
    // «العملاء» (0217 — Safwat 3 Dec): the order's own customer alone — no role, «فردي» with no other element, WhatsApp / e-mail, his message
    const cr = customerRule(r);
    if (cr) {
      if (Array.isArray(r.roles) && r.roles.length) return 'تنبيه «العملاء» بيوصل للعميل صاحب الأوردر بس — من غير أدوار';
      if ((r.mode || 'single') !== 'single' || (Array.isArray(r.conds) && r.conds.length)) return 'تنبيه «العملاء» عنصر واحد و«فردي» بس';
      if (!Array.isArray(r.channels) || !r.channels.length || r.channels.some((c) => c !== 'whatsapp' && c !== 'email')) return 'العميل بيوصله على الواتساب أو الإيميل بس — اختار واحد منهم على الأقل';
      const ct = String(r.customer_tpl == null ? '' : r.customer_tpl); if (ct.length > CUSTOMER_MSG_MAX || /[<>]/.test(ct)) return 'رسالة العميل من غير < > — ولحد ' + CUSTOMER_MSG_MAX + ' حرف (حد واتساب نفسه)';
      if (customerForeign(ct)) return 'رسالة العميل بمتغيراته هو بس — {' + customerForeign(ct) + '} مش منهم';
      if (customerSplit(r)) { const e = tiersError(r); if (e) return e; }
    }
    // «المبتكرين» (Safwat 3 Dec): the alert's own maker — for an alert about one maker in «فردي» only; the roles may then be none
    const mk = r.makers === true;
    if (mk && !makersFit(r)) return '«المبتكرين» للتنبيهات اللي عن مبتكر بس (فردي)';
    const named = Array.isArray(r.users) && r.users.length > 0; // 0320: «لكل عضو» — a report's own people, no role needed
    if ((!Array.isArray(r.roles) || !r.roles.length) && !mk && !cr && !named) return makersFit(r) ? 'اختار المستلم (دور واحد على الأقل أو المبتكرين)' : 'اختار المستلم (دور واحد على الأقل)';
    const mt = String(r.maker_tpl == null ? '' : r.maker_tpl); if (mt.length > MAKER_MSG_MAX || /[<>]/.test(mt)) return 'رسالة المبتكر لحد ' + MAKER_MSG_MAX + ' حرف من غير < >';
    if (mk && makerForeign(mt)) return 'رسالة المبتكر بمتغيرات المبتكر بس — {' + makerForeign(mt) + '} مش منهم';
    if (r.audience != null && !AUDIENCES.some(([k]) => k === r.audience)) return 'اختار المستوى (الكل · مدير · موظف)';
    if (!Array.isArray(r.channels) || !r.channels.length || r.channels.some((c) => !CHANNELS.some(([k]) => k === c))) return 'اختار قناة الإرسال';
    if (mk && !r.channels.some((c) => c === 'whatsapp' || c === 'email')) return 'المبتكر بيوصله على الواتساب أو الإيميل بس — اختار واحد منهم';
    const tpl = String(r.template == null ? '' : r.template); if (tpl.length > 500 || /[<>]/.test(tpl)) return 'قالب الرسالة لحد 500 حرف من غير < >';
    if (r.mode != null && !MODES.some(([k]) => k === r.mode)) return 'اختار طريقة التنبيه (فردي / تقرير)';
    const cs = r.conds == null ? [] : r.conds; if (!Array.isArray(cs) || cs.length > CONDS_MAX) return 'لحد ' + CONDS_MAX + ' عناصر زيادة في التنبيه';
    for (let i = 0; i < cs.length; i++) { const x = cs[i] || {}; const n = ' (العنصر ' + (i + 2) + ')';
      if (!el(x.element)) return 'اختار العنصر' + n; if (!typeOf(x.element, x.type)) return 'اختار نوع التنبيه' + n; if (!stateOf(x.element, x.type, x.state, lists)) return 'اختار الوضع' + n;
      if (reportOnly(x.element, x.type)) return 'ده للتقارير بس — مالوش تنبيه' + n; }
    return null;
  }
  // the rule's parts: its own element › type › state, then each extra one as the same rule on that element (`part` 0 … n)
  function partsOf(rule) {
    if (!rule) return [];
    const cs = Array.isArray(rule.conds) ? rule.conds : [];
    return [Object.assign({}, rule, { part: 0 })].concat(cs.map((c, i) => Object.assign({}, rule, { element: c.element, type: c.type, state: c.state, sub: c.sub == null ? null : c.sub, param: c.param == null ? null : c.param, part: i + 1 })));
  }
  // a report with a fixed time: «تقرير» mode, or a part whose state is a summary of the day (`timed`) — «في ميعاد» only, never «لحظي»
  function fixedTime(rule) {
    if (!rule) return false; if (rule.mode === 'report') return true;
    return partsOf(rule).some((p) => { const t = typeOf(p.element, p.type); const st = t ? t.states.find((x) => x.id === p.state) : null; return !!(st && st.timed); });
  }
  const isInstant = (rule) => !!rule && rule.instant === true && !fixedTime(rule);
  // a part's name in a report's table: «العنصر › الوضع»
  function partLabel(part, lists) { const e = el(part.element); const s = stateOf(part.element, part.type, part.state, lists); return (e ? e.label : part.element) + ' › ' + (s ? s.label : part.state); }
  // the message: the template's {الاسم} / {الرقم} / {الوضع} / {التفاصيل} filled, else the rule's name and the entity's line; an order's
  // alert (customer service — Safwat 25 Nov) also fills {العميل} / {التليفون} / {حالة_الأوردر} / {المتابعة} / {الأوردرات_الفرعية} /
  // {المبتكر_المتأخر} / {المبتكر_القابل_للتأخير}. The template is the card (Safwat 25 Nov — «خليه قوالب التنبيهات ذكية بنفس الشكل اللي
  // ظاهر عشان المستخدم لو عايز يعدل يقدر يعدل»): a line per line of the template, a part per « · »; the bell draws {التليفون} with
  // «نسخ» / WhatsApp, {المتابعة} as the red / yellow chip, a part with the status or the sub-orders as a chip, the rest as small text.
  // A part whose variables all came out empty goes with its words. The server has no phone: {التليفون} is empty there (never stored).
  // {المبتكرين} on a line by itself = a row per maker in the order: his name, his pieces and his products' status, red / yellow when
  // late / about to be (Safwat 25 Nov — «عدد الاوردرات الفرعية و كل فيندور قداموا عدد القطع و حالة التسليم»); in a text (the email) one
  // line «الاسم: N قطع (الحالة)». {العميل} = the customer's name, bold at the card's head.
  const VARS = ['الاسم', 'الرقم', 'الوضع', 'التفاصيل', 'العميل', 'التليفون', 'حالة_الأوردر', 'المتابعة', 'الأوردرات_الفرعية', 'المبتكرين', 'المبتكر_المتأخر', 'المبتكر_القابل_للتأخير'];
  // a maker's alert (Safwat 25 Nov — the maker's card): his name, the pieces, a short line of the state (an amount, a wait) and the
  // sub-order numbers; his phone is {التليفون} — read on the page under the member's own rights, never in the alert
  const MAKER_ONLY = ['المبتكر', 'القطع', 'الملخص', 'أرقام_الأوردرات'];
  // the system's own variables beyond the card's (Safwat 3 Dec — «لو احتاج يضيف متغيرات جديدة يالني و يضيفها»: «يقترحه وأوافق» —
  // docs/superpowers/plans/2026-12-05-alert-vars.md): each one's data is in the system and the engine fills it (meta.x — notif-engine
  // orderExtras / dayExtras), but it shows under «نص التنبيه» only once the admin added it (settings «notif_vars» — IBSettings.notifVarsOn);
  // the AI proposes the ones an alert needs. `of`: 'order' = an order's alert (isOrderRule) or a sub-order's, 'all' = any alert, a list =
  // the elements / «element.type» it fits. Never a phone or an address
  // (the governorate by its name only), and the maker's own message has none of them (MAKER_MSG_VARS)
  // the rules whose alerts are about one maker (the entity's group — g 'vendor'): his card's elements and his money moves
  const VENDOR_OF = ['makers', 'subs.status', 'subs.delay', 'accounts.makers', 'inventory.lost'];
  const EXTRA_VARS = Object.freeze([
    { key: 'إجمالي_الأوردر', of: 'order', mean: 'إجمالي الأوردر بالجنيه', en: 'the order\'s total in EGP («1,250 ج.م»)', sample: '1,250 ج.م' },
    { key: 'العربون', of: 'order', mean: 'العربون اللي اتدفع (فاضي لو مفيش)', en: 'the deposit paid in EGP — empty when none', sample: '200 ج.م' },
    { key: 'المتبقي', of: 'order', mean: 'المتبقي على العميل (الإجمالي ناقص العربون)', en: 'what the customer still owes (the total less the deposit) in EGP', sample: '1,050 ج.م' },
    { key: 'طريقة_الدفع', of: 'order', mean: 'طريقة الدفع (نقدًا عند الاستلام، فيزا …)', en: 'how the order is paid (cash on delivery, card …) in Arabic', sample: 'نقدًا عند الاستلام' },
    { key: 'تاريخ_الأوردر', of: 'order', mean: 'يوم الأوردر', en: 'the day the order was placed (DD/MM/YYYY)', sample: '01/12/2026' },
    { key: 'تاريخ_التأكيد', of: 'order', mean: 'يوم تأكيد الأوردر (فاضي لو لسه)', en: 'the day the order was confirmed (DD/MM/YYYY) — empty when not yet', sample: '02/12/2026' },
    { key: 'وقت_التوصيل_المتوقع', of: 'order', mean: 'وقت التوصيل المتوقع («من 10 لـ 15 يوم عمل») — من مدد تصنيع منتجات الأوردر وأيام الشحن', en: 'the expected delivery time as a span of working days («من 10 لـ 15 يوم عمل») — from the making days of the order\'s products plus the shipping days', sample: 'من 10 لـ 15 يوم عمل' },
    { key: 'عدد_القطع', of: 'order', mean: 'عدد القطع في الأوردر', en: 'the order\'s pieces in words («قطعتين», «5 قطع»)', sample: '4 قطع' },
    { key: 'المنتجات', of: 'order', mean: 'المنتجات بأعدادها', en: 'the order\'s products with their counts («name × 2، …»)', sample: 'سلة راتان × 2، فازة فخار' },
    { key: 'رقم_التتبع', of: 'order', mean: 'رقم تتبع بوسطة (فاضي لو لسه ماتبعتش)', en: 'the Bosta tracking number — empty when not sent to Bosta yet', sample: '7845120369' },
    { key: 'مصدر_الأوردر', of: 'order', mean: 'الأوردر جه منين (فيسبوك، إنستجرام، جوجل، الموقع …)', en: 'where the order came from (Facebook, Instagram, Google, the site …) in Arabic', sample: 'فيسبوك' },
    { key: 'المحافظة', of: 'order', mean: 'محافظة العميل (اسمها بس)', en: 'the customer\'s governorate — its name only', sample: 'القاهرة' },
    { key: 'التاريخ', of: 'all', mean: 'يوم التنبيه', en: 'the alert\'s day (DD/MM/YYYY, Cairo)', sample: '05/12/2026' },
    // every element's own (the auto-reply's phase 6 — Safwat 13 Dec «كل العناصر»: the auto-reply's variables of the same element; `of` =
    // the rules they fit — an element, or «element.type»). `perm`: a member without it gets the alert without the value (money)
    { key: 'الرصيد', of: VENDOR_OF, perm: ['accounts.view', 'P'], mean: 'رصيد المبتكر دلوقتي (الصافي — ليه / عليه)', en: 'the maker\'s net balance now in EGP, «ليه» (in his favour) or «عليه» (he owes)', sample: '2,450 ج.م ليه' },
    { key: 'طلب_السحب', of: VENDOR_OF, perm: ['accounts.view', 'P'], mean: 'آخر طلب سحب للمبتكر بمبلغه وحالته', en: 'the maker\'s latest withdrawal request: its amount, its state and its day', sample: '3,000 ج.م — تم الدفع (10 ديسمبر)' },
    { key: 'ميعاد_التحويل', of: VENDOR_OF, mean: 'أقرب يوم تحويل للمبتكرين («دورية التحويل»)', en: 'the next payout day to the makers («يوم 16 ديسمبر» / «النهارده»)', sample: 'يوم 16 ديسمبر' },
    { key: 'ميعاد_البيك_أب', of: VENDOR_OF, mean: 'ميعاد البيك أب الجاي من المبتكر (بوسطة)', en: 'the maker\'s next Bosta pickup — its day and time window', sample: 'الأحد، 14 ديسمبر، من 10 الصبح لـ 1 الضهر' },
    { key: 'المفقودات', of: VENDOR_OF, mean: 'عدد قطع المبتكر المفقودة', en: 'how many of the maker\'s pieces are marked lost («قطعتين»)', sample: 'قطعتين' },
    { key: 'حالة_المتابعة', of: VENDOR_OF, mean: 'حالة المتابعة اللي على المبتكر', en: 'the follow-up label on the maker (late · deposit · lost …) — empty when none', sample: 'عربون' },
    { key: 'قيد_التنفيذ', of: VENDOR_OF, mean: 'أوردرات وقطع المبتكر «قيد التنفيذ» دلوقتي', en: 'the maker\'s orders and pieces in progress now («3 أوردر · 5 قطع»)', sample: '3 أوردر · 5 قطع' },
    // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): the shipment's stage, its company and the days in the stage
    { key: 'حالة_الشحن', of: ['orders.ship'], mean: 'مرحلة شحنة الأوردر (خرجت للتوصيل، رجعتلنا …)', en: 'the order\'s shipment stage in Arabic (out for delivery, back with us …)', sample: 'خرجت للتوصيل' },
    { key: 'شركة_الشحن', of: ['orders.ship'], mean: 'شركة الشحن (بوسطة أو شركة يدوي)', en: 'the shipping company\'s name', sample: 'بوسطة' },
    { key: 'أيام_في_المرحلة', of: ['orders.ship'], mean: 'الشحنة بقالها قد إيه في المرحلة دي', en: 'how long the shipment has stood in this stage («3 أيام» / «النهارده»)', sample: '3 أيام' },
    { key: 'السعر', of: ['products.stock', 'products.update'], mean: 'سعر المنتج على الموقع', en: 'the product\'s price on the site in EGP', sample: '1,250 ج.م' },
    { key: 'المخزون', of: ['products.stock', 'products.update'], mean: 'المنتج متاح ولا خلص (وكام قطعة فاضلة)', en: 'whether the product is available (and how many are left)', sample: 'متاح، وفاضل منه 2' },
    { key: 'SKU', of: ['products.stock', 'products.update', 'inventory.lost'], mean: 'كود المنتج (SKU)', en: 'the product\'s SKU', sample: 'IBTARCBK0999' },
    { key: 'مبتكر_المنتج', of: ['products.stock', 'products.update', 'inventory.lost'], mean: 'المبتكر صاحب المنتج', en: 'the maker who owns the product', sample: 'Art Craft' },
    { key: 'نوع_الطلب', of: ['tickets'], mean: 'نوع الطلب (إجازة · سلفة · مشكلة عميل …)', en: 'the request\'s kind (leave · advance · a customer\'s problem …)', sample: 'طلب إجازة' },
    { key: 'حالة_الطلب', of: ['tickets'], mean: 'حالة الطلب دلوقتي', en: 'the request\'s state now (open · in progress · waiting · solved · closed)', sample: 'جاري العمل' },
    { key: 'الفريق_المسؤول', of: ['tickets'], mean: 'الفريق المسؤول عن الطلب', en: 'the team the request is assigned to', sample: 'خدمة العملاء' },
    { key: 'عمر_الطلب', of: ['tickets'], mean: 'الطلب مفتوح من إمتى', en: 'how long ago the request was opened («من 3 أيام»)', sample: 'من 3 أيام' },
    { key: 'الدور', of: ['team'], mean: 'دور العضو', en: 'the member\'s team (role)', sample: 'خدمة العملاء' },
    { key: 'المدير', of: ['team'], mean: 'المدير المباشر للعضو', en: 'the member\'s direct manager', sample: 'أحمد سامي' },
    { key: 'ساعات_النهارده', of: ['team'], mean: 'ساعات شغل العضو النهارده لحد دلوقتي', en: 'the member\'s working time today so far («6 س 30 د»)', sample: '6 س 30 د' },
    { key: 'المبلغ', of: ['accounts', 'custody'], mean: 'مبلغ الحركة', en: 'the move\'s amount in EGP', sample: '1,500 ج.م' },
    { key: 'الحساب', of: ['accounts.real', 'custody'], mean: 'اسم الحساب', en: 'the account\'s name', sample: 'حساب البنك' },
    { key: 'المنصة', of: ['messages'], mean: 'المنصة اللي جت منها المحادثة', en: 'the platform of the conversation (WhatsApp · Messenger · Instagram …)', sample: 'واتساب' },
    { key: 'مستني_من', of: ['messages'], mean: 'المحادثة مستنية ردنا من قد إيه', en: 'how long the conversation has waited for our reply («45 دقيقة»)', sample: '45 دقيقة' },
    { key: 'أيام_التجميع', of: ['inventory.consolidation'], mean: 'التجميع في المخزن بقاله كام يوم', en: 'how many days the consolidation has been in the stock', sample: '6 أيام' },
    { key: 'صاحب_الطلب', of: ['autoreply.approvals'], mean: 'صاحب طلب الرد الآلي (العميل · المبتكر · العضو — اسمه بس)', en: 'who sent the auto-reply request — a name only', sample: 'منى' },
    { key: 'المهلة', of: ['autoreply.approvals'], mean: 'فاضل كام دقيقة على مهلة الموافقة', en: 'the minutes left before the approval\'s time-out («12 دقيقة»)', sample: '12 دقيقة' },
  ]);
  const EXTRA_KEYS = EXTRA_VARS.map((x) => x.key);
  // the customer's own two (0217 — his order's number, and the status it moved into: the order's or a product's)
  const CUSTOMER_ONLY = ['رقم_الأوردر', 'الحالة'];
  const VAR_RE = new RegExp('\\{(' + VARS.concat(MAKER_ONLY, EXTRA_KEYS, CUSTOMER_ONLY).join('|') + ')\\}', 'g');
  /** An alert's system variables (meta.x — the engine writes them; an entity's x): the registry's keys only, a short line each, no < >. */
  function cleanExtras(x) {
    const out = {}; if (!x || typeof x !== 'object') return out;
    for (const k of EXTRA_KEYS) { const v = x[k]; if (typeof v !== 'string' && typeof v !== 'number') continue;
      const s = String(v).replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 160); if (s) out[k] = s; }
    return out;
  }
  // the order alert's template when the admin wrote none — the card as it shows (0170 writes it on the order rules): the customer's
  // name and phone, the follow-up and the sub-orders, a row per maker (Safwat 25 Nov — «شيل حالة الاوردر الرئيسي»)
  const ORDER_TPL = '{العميل} · {التليفون}\n{المتابعة} · {الأوردرات_الفرعية} أوردر فرعي\n{المبتكرين}';
  // every alert of the makers' element has one card (Safwat 25 Nov — «الكارت ثابت و الحالات بس اللي تتغير»): the maker and his phone ·
  // the state, his sub-orders and pieces (or the amount) · the sub-orders' numbers to copy
  const MAKER_TPL = '{المبتكر} · {التليفون}\n{الوضع} · {الأوردرات_الفرعية} أوردر فرعي · {القطع} · {الملخص}\n{أرقام_الأوردرات}';
  const NUMS_MAX = 30;
  /** A maker alert's sub-order numbers (meta.nums — the engine writes them): digits only, at most NUMS_MAX. */
  const numsOf = (L) => (Array.isArray(L) ? L.map((x) => String(x == null ? '' : x).replace(/[^\d]/g, '').slice(0, 12)).filter(Boolean).slice(0, NUMS_MAX) : []);
  // the state's tone on the card: late red, about to be yellow, confirmed / settled green, the rest neutral — with its word, never the colour alone
  const SK_TONE = { late: 'late', risk: 'risk', confirmed: 'ok', settle: 'ok', withdraw: 'risk', withdraw_wait: 'risk', cancelled: 'off', delete: 'late' };
  /** The maker card's variables from an alert's meta (and the phone the page read). _nums / _st = the numbers and the state as items. */
  function makerVars(meta, phone) {
    const m = meta || {}; const v = m.v && typeof m.v === 'object' ? m.v : {}; const nums = numsOf(m.nums);
    const st = m.st === 'late' || m.st === 'risk' ? m.st : ''; const tone = st || SK_TONE[m.sk] || '';
    const word = String(v.s || DL_WORD[st] || '');
    return { 'المبتكر': String(m.gname || v.n || ''), 'التليفون': phone ? String(phone) : '',
      'الأوردرات_الفرعية': Number(m.n) > 0 ? String(Math.round(Number(m.n))) : '', 'القطع': Number(m.pcs) > 0 ? pcsWord(m.pcs) : '',
      'الملخص': String(m.sm || '').replace(/[<>]/g, '').slice(0, 80), 'أرقام_الأوردرات': nums.join('، '), 'الوضع': word,
      _nums: nums.map((n) => ({ n, d: tone })), _st: word ? [{ t: word, d: tone }] : [] };
  }
  const followOf = (dl) => (dl === 'late' || dl === 'risk' ? 'محتاج متابعة' : '');
  const list = (L) => (Array.isArray(L) ? L.map(String).filter(Boolean).join('، ') : '');
  const DL_WORD = { late: 'متأخر', risk: 'قابل للتأخير' };
  /** «قطعة» / «قطعتين» / «N قطع» / «N قطعة» — the pieces in Arabic. */
  const pcsWord = (n) => { const k = Math.max(0, Math.round(Number(n) || 0)); return k === 1 ? 'قطعة' : k === 2 ? 'قطعتين' : k >= 3 && k <= 10 ? k + ' قطع' : k + ' قطعة'; };
  // the makers' rows: [{ n: name, p: pieces, s: their products' status, d: late | risk | ok }] — at most 8, names and counts only
  const makersOf = (L) => (Array.isArray(L) ? L.filter((x) => x && x.n).slice(0, 8).map((x) => ({ n: String(x.n).slice(0, 40), p: Number(x.p) > 0 ? Number(x.p) : 0, s: String(x.s || '').slice(0, 40), d: x.d === 'late' || x.d === 'risk' ? x.d : 'ok' })) : []);
  const makersText = (L) => L.map((x) => x.n + ': ' + pcsWord(x.p) + (x.s || DL_WORD[x.d] ? ' (' + [DL_WORD[x.d], x.s].filter(Boolean).join(' · ') + ')' : '')).join('، ');
  // the variables of an order's facts: from the entity on the server (o), from the alert's meta on the page (ost / dl / subs / lm / rm)
  function orderVars(f, phone) {
    const x = f || {};
    return { 'العميل': x.customer ? String(x.customer) : '', 'التليفون': phone ? String(phone) : '', 'حالة_الأوردر': x.status ? String(x.status) : '', 'المتابعة': followOf(x.dl),
      'الأوردرات_الفرعية': x.subs != null && Number.isFinite(Number(x.subs)) ? String(x.subs) : '', 'المبتكرين': makersText(makersOf(x.mk)), 'المبتكر_المتأخر': list(x.late), 'المبتكر_القابل_للتأخير': list(x.risk), _mk: makersOf(x.mk) };
  }
  const metaFacts = (m) => (m && m.ost != null ? { customer: m.gname, status: m.ost, dl: m.dl, subs: m.subs, mk: m.mk, late: m.lm, risk: m.rm } : null);
  // a part's look in the card: phone (with «نسخ» / WhatsApp) · makers (a row each) · name (bold) · follow (red / yellow) · subs (a chip
  // with a box) · chip · details (the entity's line, its « · » pieces apart) · text
  const partKind = (part) => { const t = part.trim();
    return /\{التليفون\}/.test(part) ? 'phone' : t === '{المبتكرين}' ? 'makers' : t === '{أرقام_الأوردرات}' ? 'nums' : t === '{الوضع}' ? 'state'
      : /\{(العميل|المبتكر)\}/.test(part) ? 'name' : t === '{المتابعة}' ? 'follow'
      : /\{الأوردرات_الفرعية\}/.test(part) ? 'subs' : /\{(حالة_الأوردر|الوضع|الرقم|القطع|الملخص)\}/.test(part) ? 'chip' : t === '{التفاصيل}' ? 'details' : 'text'; };
  // every alert's variables on the page (Safwat 25 Nov — «قوالب الرسايل كلها تشتغل بنفس الطريقة»): the entity's own from meta.v (name ·
  // ref · state · line — the engine writes them), an order's facts from the meta, the phone read on the page; an older alert = its body
  function alertVars(meta, body, phone) {
    const m = meta || {}; const v = m.v && typeof m.v === 'object' ? m.v : null;
    return Object.assign({ 'الاسم': v ? String(v.n || '') : '', 'الرقم': v ? String(v.r || '') : '', 'الوضع': v ? String(v.s || '') : '', 'التفاصيل': v ? String(v.d || '') : String(body || '') },
      cleanExtras(m.x), orderVars(metaFacts(m), phone), m.g === 'vendor' ? makerVars(m, phone) : null);
  }
  // the form's sample alert (its preview): an order's facts for an order rule, else a plain entity
  const SAMPLE_ORDER = { customer: 'منى أحمد', status: 'جاري التنفيذ', dl: 'late', subs: 2, late: ['Art Craft'], risk: ['sala'],
    mk: [{ n: 'Art Craft', p: 3, s: 'جاري التنفيذ', d: 'late' }, { n: 'sala', p: 1, s: 'جاهز للشحن من المبتكر للمخزن', d: 'risk' }] };
  // a maker rule's sample: Art Craft, his three late sub-orders and their numbers (his state is the rule's own)
  const SAMPLE_MAKER = (st, word) => ({ g: 'vendor', gname: 'Art Craft', n: st === 'late' || st === 'risk' || !st ? 3 : 1, pcs: 5, st: st === 'late' || st === 'risk' ? st : undefined, sk: st,
    nums: st === 'late' || st === 'risk' || !st ? ['4512', '4520', '4533'] : ['4512'], v: { n: 'Art Craft', s: word } });
  function sampleVars(rule, stateLabel) {
    const order = isOrderRule(rule); const maker = isMakerRule(rule);
    return Object.assign({ 'الاسم': order ? 'منى أحمد' : maker ? 'Art Craft' : 'مثال', 'الرقم': 'IB-1001', 'الوضع': String(stateLabel || 'الوضع'), 'التفاصيل': 'تفاصيل التنبيه زي ما السيستم بيكتبها' },
      Object.fromEntries(extrasFor(rule).map((x) => [x.key, x.sample])), // the system's variables the alert can carry (2026-12-05-alert-vars.md)
      orderVars(order ? SAMPLE_ORDER : null, order ? '01012345678' : ''),
      maker ? makerVars(SAMPLE_MAKER(rule.state, String(stateLabel || 'الوضع')), '01012345678') : null);
  }
  // the rules whose alerts carry an order's facts (customer service): their variables and their default card
  const isOrderRule = (r) => !!r && r.element === 'orders' && ['confirm', 'delay', 'status', 'ship'].includes(r.type); // «ship» — «حالة الشحن» (Safwat 13 Dec)
  // every rule of the makers' element: the maker's card (Safwat 25 Nov)
  const isMakerRule = (r) => !!r && r.element === 'makers';
  const BASE_VARS = ['الاسم', 'الرقم', 'الوضع', 'التفاصيل'];
  const MAKER_VARS = BASE_VARS.concat(['المبتكر', 'التليفون', 'الأوردرات_الفرعية'], MAKER_ONLY.slice(1));
  // the system's variables an alert can carry (2026-12-05-alert-vars.md): an order's for an order rule, the day's for any
  // an order's own variables fit its alerts (isOrderRule) and a sub-order's (its products, its order's money)
  const orderFit = (r) => isOrderRule(r) || (!!r && r.element === 'subs' && ['status', 'delay'].includes(r.type));
  const ofFits = (of, r) => of === 'all' || (of === 'order' && orderFit(r)) || (Array.isArray(of) && !!r && of.some((s) => s === r.element || s === r.element + '.' + r.type));
  const extrasFor = (r) => EXTRA_VARS.filter((x) => ofFits(x.of, r));
  /** The variables under «نص التنبيه»: the card's own, then the system's the admin added (`on` — settings «notif_vars») that fit the rule. */
  const varsOf = (r, on) => {
    const base = isOrderRule(r) ? VARS : isMakerRule(r) ? MAKER_VARS : BASE_VARS; if (!Array.isArray(on) || !on.length) return base;
    const add = extrasFor(r).map((x) => x.key).filter((k) => on.includes(k)); return add.length ? base.concat(add) : base;
  };
  /** The system's variables a template names (each once, in its order). */
  const tplExtras = (tpl) => { const out = []; for (const m of String(tpl == null ? '' : tpl).matchAll(VAR_RE)) if (EXTRA_KEYS.includes(m[1]) && !out.includes(m[1])) out.push(m[1]); return out; };
  /** The first system variable in the template the rule cannot carry ('unfit') or the admin has not added yet ('off') — else null. */
  function tplPending(r, tpl, on) {
    const fit = extrasFor(r).map((x) => x.key); const L = Array.isArray(on) ? on : [];
    for (const k of tplExtras(tpl)) { if (!fit.includes(k)) return { key: k, why: 'unfit' }; if (!L.includes(k)) return { key: k, why: 'off' }; }
    return null;
  }
  /** The template the card is drawn from: the admin's, else the order card for an order rule, the maker's card for a maker rule, else the entity's line. */
  const templateOf = (r) => (r && typeof r.template === 'string' && r.template.trim() ? r.template : isOrderRule(r) ? ORDER_TPL : isMakerRule(r) ? MAKER_TPL : '{التفاصيل}');
  // «المبتكرين» في المستلم (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-maker-recipients.md): a state whose alert is about one maker
  // (the engine's `group: { g: 'vendor' }`) — `maker` on the state, else on its type, else on its element (the element «المبتكرين», «الأوردرات
  // الفرعية», a maker's money move, a piece of his lost). A rule in «فردي» with such a part can send that maker his own message (makersFit)
  function makerOwned(eid, tid, sid) {
    const e = el(eid); if (!e) return false; const t = typeOf(eid, tid); const s = t ? t.states.find((x) => x.id === sid) : null;
    const pick = [s, t, e].find((x) => x && typeof x.maker === 'boolean'); return pick ? pick.maker : false;
  }
  const makersFit = (r) => !!r && (r.mode || 'single') !== 'report' && partsOf(r).some((p) => makerOwned(p.element, p.type, p.state));
  // the maker's own message: his variables only — never a customer's name, phone or address (like the makers' portal); a part whose
  // variables all came out empty goes with its words (cardLines). MAKER_MSG = the message when the admin wrote none
  const MAKER_MSG_VARS = ['المبتكر', 'الوضع', 'الأوردرات_الفرعية', 'القطع', 'الملخص', 'أرقام_الأوردرات'];
  const MAKER_MSG = 'أهلًا {المبتكر}\n{الوضع} · {الأوردرات_الفرعية} أوردر فرعي · {القطع} · {الملخص}\nأرقام الأوردرات: {أرقام_الأوردرات}';
  const MAKER_MSG_MAX = 600;
  /** The maker's message about an entity: { title: the rule's name, body: its lines (« · » between the parts) } — empty when it is no maker's. */
  function makerText(rule, ent) {
    const g = ent && ent.group && ent.group.g === 'vendor' && ent.group.id != null ? ent.group : null; if (!g) return { title: '', body: '' };
    const mv = makerVars({ g: 'vendor', gname: g.name, n: ent.n, pcs: ent.pcs, st: ent.st, sm: ent.sm, nums: ent.nums, v: { n: ent.name, s: ent.state } }, '');
    const v = {}; for (const k of MAKER_MSG_VARS) v[k] = mv[k] || ''; // nothing else is ever filled: a customer's variable stays empty
    const tpl = rule && typeof rule.maker_tpl === 'string' && rule.maker_tpl.trim() ? rule.maker_tpl : MAKER_MSG;
    const body = cardLines(tpl, v).map((L) => L.map((p) => p.text).join(' · ')).join('\n').replace(/[<>]/g, '').slice(0, 900);
    return { title: String(rule && rule.name ? rule.name : '').slice(0, 120), body };
  }
  /** The form's sample of the maker's message (Art Craft, three sub-orders). */
  const makerSample = (rule, stateLabel) => makerText(rule, { name: 'Art Craft', state: String(stateLabel || 'الوضع'), group: { g: 'vendor', id: 'sample', name: 'Art Craft' }, n: 3, pcs: 5, nums: ['4512', '4520', '4533'] }).body;
  /** A maker's message that names a variable of someone else's ({العميل} …) — the first such name, else null. */
  const makerForeign = (tpl) => { for (const m of String(tpl == null ? '' : tpl).matchAll(/\{([^{}\n]{1,40})\}/g)) if (!MAKER_MSG_VARS.includes(m[1])) return m[1]; return null; };
  // «العملاء» (Safwat 3 Dec — docs/superpowers/plans/2026-12-05-customer-alerts.md): a rule on the element's alert types goes to the order's
  // own customer — his own message, his variables only: his first name, his order's number, the status it moved into, its products and money,
  // its tracking, the day — never a phone, an address or a maker; a part whose variables all came out empty goes with its words
  const customerRule = (r) => !!r && r.element === 'customers' && !!(typeOf(r.element, r.type) || {}).customer;
  // a customers' rule whose message goes out in the quiet hours too (Safwat 26 Dec — «على طول دايمًا»; the plan's decision 9): its state is
  // flagged `anyHour` («أوردر جديد») and it is «لحظي» — one with a time of its own waits like the rest. The engine lets it out only for an
  // order placed a moment ago (customerPlan)
  const anyHour = (r) => { if (!customerRule(r) || !isInstant(r)) return false; const s = typeOf(r.element, r.type).states.find((x) => x.id === r.state); return !!(s && s.anyHour); };
  // «وقت التوصيل المتوقع» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-estimated-delivery.md): the making days of the order's
  // products (the longest) plus the shipping days, as a span of working days; no making days at all = the admin's own default text.
  // cfg = settings «notif_eta» { ship, span, text } — the engine and the page read the same rule
  // `mode`: «أيام» = the span in days as words, «تاريخ» = the two days themselves (Safwat 21 Dec — «يبقي عندي الخيار اني اختار هحط
  // التاريخ ولا الوقت … (2026/12/30 – 2027/01/04)»); `off` = the days of the week that are not counted (isodow: Mon 1 … Sun 7), the
  // Friday of the site's own «Estimate Delivery» rule to start — the admin keeps them the same as the site's
  // `holidays` (Safwat 21 Dec — «Holidays and days off» بتاعة البلجن اللي على الموقع): single days that are not counted either (the Eid,
  // a public holiday) — the admin keeps them the same as the site's; a day that passed is dropped on the next save
  const ETA_DEF = Object.freeze({ ship: 3, span: 5, text: 'من 10 لـ 15 يوم عمل للاستلام', mode: 'days', off: Object.freeze([5]), holidays: Object.freeze([]) });
  const ETA_MAX = 200; // the default text's length
  const ETA_HOLIDAYS_MAX = 60; // how many single days the admin may keep
  const ETA_MODES = Object.freeze([['days', 'مدة بالأيام'], ['date', 'تاريخين']]);
  const etaDay = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v == null ? '' : v).trim()); if (!m) return ''; const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isFinite(d.getTime()) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? m[0] : ''; };
  function etaCfgOf(cfg) {
    const c = cfg && typeof cfg === 'object' ? cfg : {};
    const num = (v, d, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= max ? n : d; };
    const t = String(c.text == null ? '' : c.text).replace(/[<>]/g, '').trim().slice(0, ETA_MAX);
    const off = Array.isArray(c.off) ? [...new Set(c.off.map((d) => Math.round(Number(d))).filter((d) => d >= 1 && d <= 7))].sort() : ETA_DEF.off.slice();
    const hol = Array.isArray(c.holidays) ? [...new Set(c.holidays.map(etaDay).filter(Boolean))].sort().slice(0, ETA_HOLIDAYS_MAX) : [];
    return { ship: num(c.ship, ETA_DEF.ship, 60), span: num(c.span, ETA_DEF.span, 60), text: t || ETA_DEF.text,
      mode: c.mode === 'date' ? 'date' : 'days', off: off.length < 7 ? off : [], holidays: hol };
  }
  // a day as «YYYY-MM-DD» → the day N working days after it, the days in `off` and the single days in `holidays` passed over (never more
  // than a few years of them)
  function etaAdd(day, n, off, holidays) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || '')); if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (!Number.isFinite(d.getTime())) return null;
    const skip = Array.isArray(off) ? off : []; const hol = Array.isArray(holidays) ? holidays : [];
    let left = Math.max(0, Math.round(Number(n) || 0)); let guard = 0;
    while (left > 0 && guard++ < 3000) { d.setUTCDate(d.getUTCDate() + 1); const dow = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
      if (!skip.includes(dow) && !hol.includes(etaDate(d).replace(/\//g, '-'))) left--; }
    return d;
  }
  const etaDate = (d) => (d ? String(d.getUTCFullYear()) + '/' + String(d.getUTCMonth() + 1).padStart(2, '0') + '/' + String(d.getUTCDate()).padStart(2, '0') : '');
  /**
   * The expected delivery as its text — days = the order's longest making days (null / 0 = the default text), `today` = the day it is
   * sent («YYYY-MM-DD» in Cairo) for the dates. In «تاريخين»: today + (making + shipping) working days, then the span after it.
   */
  function etaOf(days, cfg, today) {
    const c = etaCfgOf(cfg); const n = Math.round(Number(days));
    if (!Number.isFinite(n) || n <= 0) return c.text;
    const from = n + c.ship;
    if (c.mode === 'date') {
      const a = etaAdd(today, from, c.off, c.holidays); if (!a) return c.text;
      if (c.span <= 0) return etaDate(a);
      const b = etaAdd(etaDate(a).replace(/\//g, '-'), c.span, c.off, c.holidays);
      return etaDate(a) + ' – ' + etaDate(b || a);
    }
    return c.span > 0 ? 'من ' + from + ' لـ ' + (from + c.span) + ' يوم عمل' : from + ' يوم عمل';
  }
  const CUSTOMER_MSG_VARS = ['العميل', 'رقم_الأوردر', 'الحالة', 'المنتجات', 'إجمالي_الأوردر', 'المتبقي', 'رقم_التتبع', 'وقت_التوصيل_المتوقع', 'التاريخ', 'رابط_التصميم']; // P8: the design's own link
  const CUSTOMER_MSG = Object.freeze({
    order_new: 'أهلًا {العميل}\nأوردرك رقم {رقم_الأوردر} وصلنا\n{المنتجات}\nالإجمالي: {إجمالي_الأوردر}\nهنتواصل معاك قريب نأكد الأوردر', // «حالة الأوردر الرئيسي › أوردر جديد»
    order_status: 'أهلًا {العميل}\nأوردرك رقم {رقم_الأوردر} بقى «{الحالة}»\nرقم التتبع: {رقم_التتبع}',
    sub_status: 'أهلًا {العميل}\nتحديث على أوردرك رقم {رقم_الأوردر}: {المنتجات} — «{الحالة}»',
    // P8: the design's message — the link opens that one design and nothing else (the words are _shared/design-msg.js, the same in the function)
    design: 'أهلًا {العميل}\nتصميمك جاهز — شوفه ووافق عليه من اللينك ده:\n{رابط_التصميم}',
  });
  // (Safwat 21 Dec — «شيل الـ limited character»): the customer's message has no length of ours any more — what is left is WhatsApp's own
  // body limit (4096), so a message that is written here always leaves. The box has no counter and stops nothing; the check is on save only
  const CUSTOMER_MSG_MAX = 4000;
  // «أوردر جديد» (Safwat 15 Dec, then 20 Dec — «المستخدم يقدر يضيف قيم مختلفة برسايل مختلفة»; 2026-12-20-order-value-tiers.md): its
  // message splits by the value of the order's products (no shipping) into chained tiers — `customer_tiers` [{ to, tpl }]: a tier reaches
  // up to `to` (not in it) and the next one starts there, the last `to: null` = «فيما فوق»; an empty `tpl` = «رسالة العميل» itself. The
  // old pair (`customer_min` + `customer_tpl_low`, 0263) reads as two tiers, so a rule saved before 0277 keeps working. No tiers = one
  // message for every order. On «أوردر جديد» only
  const CUSTOMER_MIN_DEF = 2000; const CUSTOMER_MIN_MAX = 10000000; const CUSTOMER_TIERS_MAX = 10;
  const customerSplit = (r) => customerRule(r) && r.type === 'order_status' && r.state === 'new';
  const tierTo = (t) => (t && t.to != null && t.to !== '' && Number.isFinite(Number(t.to)) ? Number(t.to) : null);
  /** The rule's value tiers as the form and the engine read them: [{ to, tpl }] — `customer_tiers`, else the old pair, else []. */
  function tiersOf(rule) {
    if (!customerSplit(rule)) return [];
    const raw = rule && rule.customer_tiers;
    if (Array.isArray(raw) && raw.length) return raw.map((t) => ({ to: tierTo(t), tpl: t && typeof t.tpl === 'string' ? t.tpl : '' }));
    const min = rule && rule.customer_min != null && rule.customer_min !== '' ? Number(rule.customer_min) : null;
    if (min == null || !Number.isFinite(min)) return [];
    return [{ to: min, tpl: typeof rule.customer_tpl_low === 'string' ? rule.customer_tpl_low : '' }, { to: null, tpl: '' }];
  }
  /** The tier an order's value falls in — the first one it is under (`to` null = the last), else null. */
  const tierOf = (rule, val) => { const v = val == null || val === '' ? NaN : Number(val); if (!Number.isFinite(v)) return null;
    for (const t of tiersOf(rule)) if (t.to == null || v < t.to) return t; return null; };
  /** The value is under a tier that has a top — «أقل من الحد» of the old pair. */
  const customerLow = (rule, ent) => { const t = tierOf(rule, ent && ent.val); return !!(t && t.to != null); };
  /** What is wrong with the rule's tiers — a sentence, else ''. Chained: each `to` over the one before, the last with none. */
  function tiersError(r) {
    const ts = Array.isArray(r && r.customer_tiers) ? r.customer_tiers : null;
    if (!ts || !ts.length) { // nothing saved: the old pair still reads (0263)
      if (r && r.customer_min != null && r.customer_min !== '') { const n = Number(r.customer_min);
        if (!Number.isFinite(n) || n < 1 || n > CUSTOMER_MIN_MAX) return 'حد القيمة رقم من 1 لـ ' + CUSTOMER_MIN_MAX.toLocaleString('en-US') + ' ج.م'; }
      return '';
    }
    if (ts.length < 2) return 'الشرايح اتنين على الأقل — أو شيلهم وخلي رسالة واحدة لكل الأوردرات';
    if (ts.length > CUSTOMER_TIERS_MAX) return 'الشرايح لحد ' + CUSTOMER_TIERS_MAX + ' شرايح';
    let prev = 0;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i] || {}; const no = 'الشريحة رقم ' + (i + 1) + ': '; const to = tierTo(t); const last = i === ts.length - 1;
      if (last) { if (to != null) return no + 'آخر شريحة «فيما فوق» من غير حد أعلى'; }
      else if (to == null) return no + 'اكتب «لحد» (ج.م)';
      else if (to < 1 || to > CUSTOMER_MIN_MAX) return no + '«لحد» رقم من 1 لـ ' + CUSTOMER_MIN_MAX.toLocaleString('en-US') + ' ج.م';
      else if (to <= prev) return no + '«لحد» لازم يبقى أكبر من ' + prev.toLocaleString('en-US') + ' ج.م';
      const tpl = String(t.tpl == null ? '' : t.tpl);
      if (tpl.length > CUSTOMER_MSG_MAX || /[<>]/.test(tpl)) return no + 'الرسالة من غير < > — ولحد ' + CUSTOMER_MSG_MAX + ' حرف (حد واتساب نفسه)';
      if (customerForeign(tpl)) return no + 'الرسالة بمتغيرات العميل بس — {' + customerForeign(tpl) + '} مش منهم';
      if (to != null) prev = to;
    }
    return '';
  }
  // his first name as he typed it at checkout — a name only: letters (any script, with their marks; a ' or - inside), up to 40; a word with
  // digits, dots, colons, slashes … (a link, a number) = none and its line goes — the message leaves from our own number to the order's phone
  const firstName = (s) => { const w = String(s == null ? '' : s).trim().split(/\s+/)[0] || ''; return w.length <= 40 && /^[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*$/u.test(w) ? w : ''; };
  /** The customer's message about his order: { title, body } — empty when the entity is no customer's order. */
  function customerText(rule, ent) {
    const g = ent && ent.group && ent.group.g === 'customer' && ent.group.id != null ? ent.group : null; if (!g) return { title: '', body: '' };
    const x = cleanExtras(ent.x); const no = String(ent.ref == null ? '' : ent.ref).replace(/^#/, '').replace(/[^\w-]/g, '').slice(0, 30);
    const v = { 'العميل': firstName(g.name), 'رقم_الأوردر': no, 'الحالة': String(ent.state || '').replace(/[<>]/g, '').slice(0, 60) };
    for (const k of ['المنتجات', 'إجمالي_الأوردر', 'المتبقي', 'رقم_التتبع', 'وقت_التوصيل_المتوقع', 'التاريخ']) v[k] = x[k] || '';
    const tier = tierOf(rule, ent && ent.val); const own = tier && typeof tier.tpl === 'string' && tier.tpl.trim() ? tier.tpl : '';
    const tpl = own || (rule && typeof rule.customer_tpl === 'string' && rule.customer_tpl.trim() ? rule.customer_tpl : (CUSTOMER_MSG[customerSplit(rule) ? 'order_new' : rule && rule.type] || CUSTOMER_MSG.order_status));
    const body = cardLines(tpl, v).map((L) => L.map((p) => p.text).join(' · ')).join('\n').replace(/[<>]/g, '').slice(0, CUSTOMER_MSG_MAX);
    return { title: ('تحديث على أوردرك' + (no ? ' رقم ' + no : '')).slice(0, 120), body };
  }
  /** The form's sample of the customer's message (منى, her order and its products). */
  const customerSample = (rule, stateLabel, val) => customerText(rule, { ref: '183870', val: val == null ? 1250 : val, state: String(stateLabel || 'جاهز للشحن'), group: { g: 'customer', id: 'sample', name: 'منى أحمد' },
    x: { 'المنتجات': 'سلة راتان × 2، فازة فخار', 'إجمالي_الأوردر': '1,250 ج.م', 'المتبقي': '1,050 ج.م', 'رقم_التتبع': '7845120369', 'وقت_التوصيل_المتوقع': 'من 10 لـ 15 يوم عمل', 'التاريخ': '05/12/2026' } }).body;
  /** A customer's message that names a variable not his ({المبتكر} …) — the first such name, else null. */
  const customerForeign = (tpl) => { for (const m of String(tpl == null ? '' : tpl).matchAll(/\{([^{}\n]{1,40})\}/g)) if (!CUSTOMER_MSG_VARS.includes(m[1])) return m[1]; return null; };
  /** The template's lines as the card draws them: [[{ kind, text, items? }]] — the empty ones left out; a makers part has its rows. */
  function cardLines(tpl, v) {
    const out = [];
    for (const line of String(tpl || '').split(/\r?\n/)) {
      const parts = [];
      for (const part of line.split(' · ')) {
        const ks = [...part.matchAll(VAR_RE)].map((m) => m[1]); if (ks.length && ks.every((k) => !v[k])) continue;
        const text = part.replace(VAR_RE, (_, k) => v[k] || '').replace(/[<>]/g, '').trim(); if (!text) continue;
        // {الوضع} with its tone on a maker's card (v._st); on any other card it stays the plain chip it was
        const kind = partKind(part) === 'state' && !(v._st && v._st.length) ? 'chip' : partKind(part);
        parts.push(kind === 'makers' ? { kind, text, items: v._mk || [] } : kind === 'nums' ? { kind, text, items: v._nums || [] } : kind === 'state' ? { kind, text, items: v._st } : { kind, text });
      }
      if (parts.length) out.push(parts);
    }
    return out;
  }
  function render(rule, ent) {
    const o = ent && ent.o && typeof ent.o === 'object' ? ent.o : null;
    const v = Object.assign({ 'الاسم': ent && ent.name ? String(ent.name) : '', 'الرقم': ent && ent.ref ? String(ent.ref) : '', 'الوضع': ent && ent.state ? String(ent.state) : '', 'التفاصيل': ent && ent.line ? String(ent.line) : '' },
      cleanExtras(ent && ent.x), // the system's variables (2026-12-05-alert-vars.md — the engine's x: the day's and an order's)
      orderVars(o ? Object.assign({ customer: ent && ent.group && ent.group.g === 'customer' ? ent.group.name : '' }, o) : null, ''),
      ent && ent.group && ent.group.g === 'vendor' ? makerVars({ g: 'vendor', gname: ent.group.name, n: ent.n, pcs: ent.pcs, st: ent.st, sm: ent.sm, nums: ent.nums, v: { n: ent.name, s: ent.state } }, '') : null);
    const tpl = String(rule && rule.template ? rule.template : '').trim();
    const body = tpl ? cardLines(tpl, v).map((L) => L.map((p) => p.text).join(' · ')).join('\n') : v['التفاصيل'];
    return { title: String(rule && rule.name ? rule.name : '').slice(0, 120) + (v['الرقم'] ? ' — ' + v['الرقم'] : ''), body: body.replace(/[<>]/g, '').slice(0, 300) };
  }
  // is a rule due now (Cairo's day / minute): its time passed today and the repeat's gap since its last run
  // («لحظي»: every tick — on its days for «أيام محددة من الشهر» —, each thing's own renewal is the engine's by gapPassed)
  function due(rule, now, last) {
    if (!rule) return false;
    const day = now.day; const min = now.min;
    if (isInstant(rule)) return rule.repeat !== 'days' || (rule.days || []).includes(Number(day.slice(8, 10)));
    if (!HHMM.test(String(rule.at || ''))) return false;
    const atMin = Number(rule.at.slice(0, 2)) * 60 + Number(rule.at.slice(3));
    if (min < atMin) return false;
    const lastDay = last ? String(last).slice(0, 10) : null;
    const dd = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
    switch (rule.repeat) {
      case 'once': return !last;
      case '24h': return !lastDay || dd(day, lastDay) >= 1;
      case '48h': return !lastDay || dd(day, lastDay) >= 2;
      case 'weekly': return !lastDay || dd(day, lastDay) >= 7;
      case 'monthly': return !lastDay || lastDay.slice(0, 7) !== day.slice(0, 7);
      case 'days': return (rule.days || []).includes(Number(day.slice(8, 10))) && lastDay !== day;
      default: { // «كل N دقيقة» ('<N>m'): from its time each day, N minutes after its last run (a minute's slack for the tick)
        const n = repeatMinutes(rule.repeat); if (!(n >= REPEAT_MIN)) return false; if (!last) return true;
        const then = Date.parse(String(last)); return now.ms != null && Number.isFinite(then) ? now.ms - then >= n * 60000 - 60000 : lastDay !== day; }
    }
  }
  // «لحظي» on a state: has the repeat's gap passed since this thing's last alert (`lastAt`)? now = { day, min, ms } — «غير متكرر»
  // never (one alert a thing); «أيام محددة من الشهر» on one of its days when the last alert is not today's
  function gapPassed(rule, lastAt, now) {
    const n = repeatMinutes(rule && rule.repeat); if (n == null || Number.isNaN(n)) return false;
    const ms = now && now.ms != null ? Number(now.ms) : NaN; const then = Date.parse(String(lastAt == null ? '' : lastAt)); if (!Number.isFinite(ms) || !Number.isFinite(then)) return false;
    if (rule.repeat === 'days') return (rule.days || []).includes(Number(String(now.day).slice(8, 10))) && ms - then >= (Number(now.min) + 1) * 60000;
    return ms - then >= n * 60000 - 60000;
  }
  // the alerts written straight by a database function (an overtime to decide, a request decided, a note from the manager, a
  // permission changed …) carry no rule: the bell puts each under the first sub-section that has a rule of the element its kind
  // belongs to (else under the first section's «الكل»)
  const KIND_ELEMENT = [[/^hr(\.|$)/, 'team'], [/^settings\./, 'team'], [/^ticket/, 'tickets'], [/^(marketing|mkt\.|ai\.)/, 'ai'], [/^(inventory|stock)/, 'products'],
    [/^(order|bosta)/, 'orders'], [/^(vendor|maker)/, 'makers'], [/^(accounts?|acc\.)/, 'accounts'], [/^(cs|message)/, 'messages']];
  const elementOfKind = (kind) => { const k = String(kind || ''); const hit = KIND_ELEMENT.find(([re]) => re.test(k)); return hit ? hit[1] : null; };
  // the kind of a rule's state: its own, else its type's, else «state» (a `dyn` state the fallback list does not name)
  function kindOf(rule) {
    const t = rule ? typeOf(rule.element, rule.type) : null; if (!t) return 'state';
    const s = t.states.find((x) => x.id === rule.state);
    return (s && s.kind) || t.kind || 'state';
  }
  // does the rule run on this tick: an «event» rule every tick from its time each day (on its days for «أيام محددة من الشهر»),
  // a «state» / «due» one by due() — its time and its repeat's gap
  function runs(rule, now, last) {
    if (kindOf(rule) !== 'event') return due(rule, now, last);
    if (!rule) return false;
    const onDay = rule.repeat !== 'days' || (rule.days || []).includes(Number(now.day.slice(8, 10)));
    if (isInstant(rule)) return onDay; // «لحظي»: every tick, at any hour
    if (!HHMM.test(String(rule.at || ''))) return false;
    const atMin = Number(rule.at.slice(0, 2)) * 60 + Number(rule.at.slice(3));
    if (now.min < atMin) return false;
    return onDay;
  }
  // a rule's level: its state's own, else «important» for a state / a due date and «info» for an event (a `dyn` state: by its type)
  function levelOf(rule) {
    if (rule && LV_RANK[rule.level] != null) return rule.level;
    const t = rule ? typeOf(rule.element, rule.type) : null; const s = t ? t.states.find((x) => x.id === rule.state) : null;
    if (s && s.level) return s.level;
    return kindOf(rule) === 'event' ? 'info' : 'important';
  }
  // the «تفاصيل الظهور» a level asks for (a new rule's default; 0161 set the old rules to it): critical and important stay till the
  // state changes — a critical event a fixed 72 hours (reading it does not hide it), an important one till read + 6 hours; info goes
  // 2 hours after it is read (and INFO_MAX_H at the latest)
  // a rule's level with all its parts: the highest of them (a report that holds a critical part is critical)
  function levelOfAll(rule) { if (rule && LV_RANK[rule.level] != null) return rule.level; return partsOf(rule).map(levelOf).sort((a, b) => LV_RANK[a] - LV_RANK[b])[0] || levelOf(rule); }
  function showOf(level, kind) {
    if (level === 'critical') return kind === 'state' ? { show: 'until_state', hours: 0 } : { show: 'fixed', hours: 72 };
    if (level === 'important') return kind === 'state' ? { show: 'until_state', hours: 0 } : kind === 'due' ? { show: 'fixed', hours: 48 } : { show: 'until_read', hours: 6 };
    if (level === 'normal') return kind === 'state' ? { show: 'until_state', hours: 0 } : kind === 'due' ? { show: 'fixed', hours: 24 } : { show: 'until_read', hours: 2 };
    return { show: 'until_read', hours: 2 };
  }
  const api = { GONE, OLD_AI, gone, standing, reportTypes, VARS, BASE_VARS, MAKER_VARS, EXTRA_VARS, EXTRA_KEYS, extrasFor, cleanExtras, tplExtras, tplPending, ORDER_TPL, MAKER_TPL, NUMS_MAX, numsOf, makerVars, isMakerRule, makerOwned, makersFit, MAKER_MSG_VARS, MAKER_MSG, MAKER_MSG_MAX, makerText, makerSample, makerForeign, customerRule, anyHour, customerSplit, customerLow, tiersOf, tierOf, tiersError, CUSTOMER_MIN_DEF, CUSTOMER_MIN_MAX, CUSTOMER_TIERS_MAX, CUSTOMER_MSG_VARS, CUSTOMER_MSG, CUSTOMER_MSG_MAX, ETA_DEF, ETA_MAX, ETA_HOLIDAYS_MAX, ETA_MODES, etaCfgOf, etaOf, etaAdd, etaDate, customerText, customerSample, customerForeign, followOf, pcsWord, makersOf, DL_WORD, orderVars, metaFacts, cardLines, alertVars, sampleVars, isOrderRule, varsOf, templateOf, ELEMENTS, AGENTS, REQ_KINDS, KIND_STATES, reqKindOf, moved, LEVELS, LV_RANK, INFO_MAX_H, CONDS_MAX, MODES, partsOf, partLabel, levelOfAll, REPEATS, REPEAT_MIN, REPEAT_MAX, repeatMinutes, repeatLabel, TIME_HINT, WHENS, DAY_MAX, whenOf, AUDIENCES, reaches, fixedTime, isInstant, gapPassed, SHOWS, SHOW_HOURS, CHANNELS, LIVE_CHANNELS, el, typeOf, statesOf, stateOf, reportOnly, alertElements, alertTypes, ownerOf, ownerName, movedRule, ruleError, render, due, runs, kindOf, levelOf, showOf, elementOfKind };
  root.IBNotifCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
