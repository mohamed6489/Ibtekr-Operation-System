/* «بوابة المبتكرين» — the team's page for the makers' portal (docs/superpowers/plans/2026-12-23-maker-portal-v2.md, phase 3; owner
   decision 6: a page in the side menu). Not a block: IBPages.register('portal'). Three tabs:
   - «الطلبات»: every request a maker sent from the portal (0287 portal_requests, read under RLS — vendors.view, the bank kind behind
     sensitive.vendor_bank) with its details; «اتنفّذ» / «رفض» with a reply the maker reads (portal_request_decide — the approvers only,
     decision 3), and «نزّل الشيت» on a new-products request (IBPortalSheet — the maker's sheet, the studio's «شيت جاهز»).
   - «المستخدمين»: the makers' portal logins (IBVendors — vendor_logins): status, own password, last sign-in, locked; the login is
     managed where it always was — the maker's file › «بيانات الدخول».
   - «الإعدادات»: the portal link («نسخ» · واتساب), who decides the requests (portal_approvers_set — the admin; the default
     «متابعة الموردين» at «مدير»), and the sign-in rules the server holds (read only).
   No customer data anywhere; the bank request is a note (never an account number — 0287). */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Icon, Button } = U;
  const PR = () => window.IBPortalRequests;
  const VS = () => (window.IBVendors && window.IBVendors.store) || null;
  const st = { tab: 'requests', f: 'pending', kind: 'all', q: '', uq: '', rows: null, loading: false, err: '', set: null, setErr: '', busy: {}, wl: { kind: 'new', draft: { new: null, reset: null } } };
  const R = () => { if (window.IBPages.current === 'portal') window.IBPages.render('portal'); };

  const KINDS = { newprod: 'إضافة منتجات جديدة', price: 'تغيير السعر', stock: 'تحديث المخزون', lead: 'مدة التصنيع', capacity: 'الحد الأقصى للتصنيع', delivery: 'قيمة التوصيل',
    withdraw: 'طلب سحب', bank: 'تعديل الحساب البنكي', other: 'طلب آخر' };
  const ST = { pending: ['warning', 'مستني', 'clockc'], done: ['success', 'اتنفّذ', 'check'], rejected: ['error', 'اترفض', 'close'], cancelled: ['neutral', 'المبتكر لغاه', null] };
  const F = [['pending', 'مستنية'], ['done', 'اتنفّذت'], ['rejected', 'اترفضت'], ['cancelled', 'اتلغت'], ['all', 'الكل']];
  const money = (n) => (n == null ? '—' : new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(Number(n)) + ' ج.م');
  const day = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const vendorName = (id) => { const v = VS() && VS().get(id); return v ? v.name : 'مبتكر'; };
  const stockTxt = (v) => (v == null ? 'تحت الطلب' : v === 0 ? 'خلص' : v + ' قطعة');

  async function load() {
    if (st.loading || !PR()) return; st.loading = true; st.err = ''; R();
    const [r, s] = await Promise.all([PR().list({}), PR().settings()]);
    st.loading = false; st.rows = r.ok ? r.rows : []; st.err = r.ok ? '' : 'مقدرناش نقرا طلبات البوابة دلوقتي — جرّب تاني.';
    st.set = s.ok ? s.settings : null; st.setErr = s.ok ? '' : s.reason; R();
  }

  // ---------- a request's details, kind by kind (what the maker sent — never more) ----------
  function detailsOf(r) {
    const d = r.details || {}; const out = [];
    if (r.kind === 'price') { (d.items || []).forEach((x) => out.push([x.name + ' #' + x.id, money(x.from) + ' ← ' + money(x.to)])); out.push(['الأسعار', 'سعر المبتكر (نصيبه من القطعة) — سعر البيع بقاعدة التسعير']); if (d.reason) out.push(['السبب', d.reasonTxt || ({ materials: 'أسعار الخامات زادت', cost: 'تكلفة التصنيع اتغيّرت', offer: 'عرض أو خصم', fix: 'تصحيح سعر غلط', other: 'سبب تاني' })[d.reason] || d.reason]); }
    else if (r.kind === 'stock') (d.items || []).forEach((x) => out.push([x.name + ' #' + x.id, stockTxt(x.from) + ' ← ' + stockTxt(x.to)]));
    else if (r.kind === 'lead') out.push(['مدة التصنيع', (d.from == null ? '—' : d.from + ' يوم') + ' ← ' + d.to + ' يوم']);
    else if (r.kind === 'capacity') out.push(['الحد الأقصى', d.n + ' قطعة في ' + (d.per === 'month' ? 'الشهر' : 'الأسبوع') + (d.from != null ? ' (دلوقتي ' + d.from + ')' : '')]);
    else if (r.kind === 'delivery') { out.push(['القاهرة والجيزة', money(d.cairo)], ['باقي المحافظات', money(d.other)], ['على', d.scope === 'sel' ? (d.ids || []).length + ' منتج' : 'كل المنتجات']); }
    else if (r.kind === 'withdraw') out.push(['المبلغ', money(d.amount)]);
    else if (r.kind === 'bank') out.push(['ملاحظته', d.note || '—'], ['التنفيذ', 'فريق الحسابات يكلّمه ويتأكد منه قبل أي تعديل — رقم الحساب عمره ما بيتكتب في الطلب']);
    else if (r.kind === 'other') { if (d.subject) out.push(['الموضوع', d.subject]); out.push(['الطلب', d.text]); }
    else if (r.kind === 'newprod') (d.products || []).forEach((p) => out.push([p.name, (p.cat || '—') + ' · ' + (p.vars || []).length + ' تركيبة · ' + (p.vars || []).map((v) => [v.color, v.size].filter(Boolean).join(' / ') + ' ' + money(v.price)).join('، ')]));
    if (d.note) out.push(['ملاحظات المبتكر', d.note]);
    return out;
  }
  function openRequest(r) {
    const can = !!(st.set && st.set.can_decide) && r.status === 'pending';
    const m = U.Modal({ title: 'طلب REQ-' + r.id + ' — ' + (KINDS[r.kind] || r.kind),
      body: [h('div', { class: 'pa-head' }, h('b', null, vendorName(r.vendor_id)), K.Tag(ST[r.status][0], ST[r.status][1], ST[r.status][2]), h('span', { class: 't-small sub' }, 'اتبعت ' + day(r.created_at))),
        K.Kv(detailsOf(r)),
        r.reply ? U.InlineNote({ icon: 'msg', children: h('span', null, h('b', null, 'الرد اللي وصله: '), r.reply) }) : null,
        r.kind === 'newprod' ? U.InlineNote({ icon: 'download', children: 'نزّل الشيت وابدأ بيه دفعة «شيت جاهز» في استوديو المنتجات — صورة كل تركيبة في خليتها.' }) : null,
        r.status === 'pending' && !can ? U.InlineNote({ kind: 'warning', children: 'القرار للي محددين في «الإعدادات › مين يوافق على الطلبات».' }) : null],
      footer: [r.kind === 'newprod' && window.IBPortalSheet ? Button({ icon: 'download', label: 'نزّل الشيت', attrs: { 'data-pa-sheet': r.id }, onClick: () => sheet(r) }) : null,
        can ? Button({ type: 'danger', label: 'رفض', attrs: { 'data-pa-reject': r.id }, onClick: () => { m.close(); decide(r, 'rejected'); } }) : null,
        can ? Button({ type: 'primary', icon: 'check', label: 'اتنفّذ', attrs: { 'data-pa-done': r.id }, onClick: () => { m.close(); decide(r, 'done'); } }) : null,
        Button({ label: 'إغلاق', onClick: () => m.close() })].filter(Boolean) });
  }
  async function sheet(r) {
    const x = await window.IBPortalSheet.download(r);
    K.toast(x && x.ok === false ? 'مقدرناش نعمل الشيت — جرّب تاني' : 'الشيت اتنزّل', x && x.ok === false ? 'error' : 'success');
  }
  function decide(r, decision) {
    const done = decision === 'done';
    K.form({ title: (done ? 'اتنفّذ — ' : 'رفض — ') + 'REQ-' + r.id, submitLabel: done ? 'اتنفّذ' : 'رفض', submitType: done ? 'primary' : 'danger', values: { reply: '' },
      note: U.InlineNote({ children: done ? 'نفّذ الطلب الأول بطريقة السيستم العادية (السعر · المخزون · بيانات المبتكر …) وبعدين علّمه «اتنفّذ» — الرد بيوصل للمبتكر في البوابة.' : 'المبتكر هيشوف الرد في «طلباته» على البوابة.' }),
      fields: (f, e, set) => [K.field.area('reply', done ? 'رد للمبتكر (اختياري)' : 'سبب الرفض للمبتكر', f, e, set, { rows: 3, maxlength: 500 })],
      validate: (f) => (!done && !String(f.reply).trim() ? { reply: 'اكتب السبب عشان المبتكر يفهم' } : null),
      submit: (f) => { (async () => {
        const x = await PR().decide(r.id, decision, String(f.reply).trim());
        if (!x.ok) return K.toast(x.reason === 'forbidden' ? 'القرار مش من صلاحيتك — شوف «مين يوافق على الطلبات»' : x.reason === 'missing' ? 'الطلب اتقرر أو اتلغى قبلك' : 'مقدرناش نحفظ القرار — جرّب تاني', 'error'), load();
        K.toast(done ? 'اتعلّم «اتنفّذ» — المبتكر هيشوف الرد' : 'اترفض الطلب — المبتكر هيشوف السبب', 'success'); load();
      })(); } });
  }

  // ---------- tabs ----------
  function requestsTab() {
    if (st.rows === null) { if (!st.loading) setTimeout(load); return [K.Empty('بنحمّل الطلبات…', '')]; }
    if (st.err) return [U.InlineNote({ kind: 'error', children: st.err, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) })];
    const q = st.q.trim().toLowerCase();
    const base = st.rows.filter((r) => (st.kind === 'all' || r.kind === st.kind) && (!q || ('req-' + r.id + ' ' + vendorName(r.vendor_id) + ' ' + (r.summary || '')).toLowerCase().includes(q)));
    const rows = base.filter((r) => st.f === 'all' || r.status === st.f);
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'حالة الطلب' }, F.map(([id, l]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(st.f === id), 'data-pa-f': id, onClick: () => { st.f = id; R(); } },
      l, h('span', { class: 'cnt' }, String(id === 'all' ? base.length : base.filter((r) => r.status === id).length)))));
    const kindSel = U.Select({ id: 'pa-kind', label: 'نوع الطلب', value: st.kind, options: [{ value: 'all', label: 'كل الأنواع' }].concat(Object.entries(KINDS).map(([value, label]) => ({ value, label }))), onChange: (v) => { st.kind = v; R(); } });
    const search = U.TextInput({ id: 'pa-q', label: 'بحث', placeholder: 'رقم الطلب أو اسم المبتكر', value: st.q, onInput: (v) => { st.q = v; R(); } });
    const table = rows.length ? U.Table({ cls: 'dt pa-table', caption: 'طلبات البوابة', headers: ['الطلب', 'المبتكر', 'النوع', 'التفاصيل', 'التاريخ', 'الحالة', ''],
      rows: rows.map((r) => [h('button', { type: 'button', class: 'link', 'data-pa-open': r.id, onClick: () => openRequest(r) }, 'REQ-' + r.id), vendorName(r.vendor_id), KINDS[r.kind] || r.kind,
        h('span', { class: 'pa-sum' }, r.summary || '—', r.details && r.details.note ? h('small', { class: 't-small sub' }, ' · فيه ملاحظة') : null), day(r.created_at), K.Tag(ST[r.status][0], ST[r.status][1], ST[r.status][2]),
        Button({ size: 'sm', type: 'text', label: 'التفاصيل', onClick: () => openRequest(r) })]) })
      : K.Empty('مفيش طلبات هنا', st.f === 'pending' ? 'مفيش طلبات مستنية قرار دلوقتي.' : 'جرّب حالة أو نوع تاني.');
    return [h('div', { class: 'pa-tools' }, chips, h('div', { class: 'row cols2' }, kindSel, search)),
      K.TableSection({ title: 'طلبات المبتكرين من البوابة', sub: 'كل تغيير المبتكر عايزه بيوصل هنا طلب — نفّذه بطريقة السيستم وعلّمه «اتنفّذ»، أو ارفضه بسبب', body: table, noun: ['طلب', 'الطلبات'], th: false })];
  }
  function usersTab() {
    const S0 = VS(); const all = S0 ? S0.all().filter((v) => v.login) : [];
    const q = st.uq.trim().toLowerCase(); const list = all.filter((v) => !q || (v.name + ' ' + v.login.username).toLowerCase().includes(q));
    const now = new Date().toISOString();
    const status = (l) => (l.lockedUntil && l.lockedUntil > now ? K.Tag('error', 'مقفول مؤقتًا', 'lock') : l.status === 'disabled' ? K.Tag('neutral', 'موقوف') : l.ownPassword ? K.Tag('success', 'شغّال', 'check') : l.hasPassword ? K.Tag('warning', 'باسورد مؤقت') : K.Tag('neutral', 'مفيش باسورد'));
    const open = (v) => { if (window.IbtekrApp && window.IbtekrApp.openVendor) window.IbtekrApp.openVendor(v.id); };
    const table = list.length ? U.Table({ cls: 'dt pa-users', caption: 'مستخدمين البوابة', headers: ['المبتكر', 'اسم المستخدم', 'الحالة', 'آخر دخول', ''],
      rows: list.map((v) => [v.name, h('span', { dir: 'ltr' }, v.login.username), status(v.login), v.login.lastLoginAt ? day(v.login.lastLoginAt) : 'لسه ما دخلش',
        Button({ size: 'sm', type: 'text', label: 'بيانات الدخول', attrs: { 'data-pa-user': v.id }, onClick: () => open(v) })]) })
      : K.Empty('مفيش مستخدمين', S0 ? 'لسه مفيش مبتكر ليه دخول على البوابة — بيتعمل من ملف المبتكر › «بيانات الدخول».' : 'بنحمّل المبتكرين…');
    return [U.TextInput({ id: 'pa-uq', label: 'بحث', placeholder: 'اسم المبتكر أو اسم المستخدم', value: st.uq, onInput: (v) => { st.uq = v; R(); } }),
      K.TableSection({ title: 'مستخدمين البوابة', sub: 'الدخول بيتعمل ويتوقف ويتغيّر باسورده المؤقت من ملف المبتكر › «بيانات الدخول»', body: table, noun: ['مستخدم', 'المستخدمين'], th: false })];
  }
  // «رسالة الدخول على الواتساب» (PW-001 §3.1 — docs/superpowers/plans/2026-12-29-portal-welcome.md): the two texts and their two
  // switches. The admin alone writes (portal_welcome_set); everyone else reads the same card with the preview only. The drafts live in
  // st.wl so a redraw keeps them (X13), and each text has one way to save and each switch one way (X14/X15).
  const WL_SUB = 'بتتبعت للمبتكر على الواتساب من رقم المبتكرين، خلال دقيقة من ما نعمله حساب أو باسورد مؤقت جديد.';
  function welcomeCard() {
    const W = window.IBPortalWelcome; const S = st.set;
    const note = (txt) => K.Section('رسالة الدخول على الواتساب', [U.InlineNote({ kind: 'warning', children: txt })], null, { sub: WL_SUB, th: false, cols: false });
    if (!W) return note('الإعداد ده هيشتغل بعد تحديث قاعدة البيانات.');
    if (!S) return note(st.setErr === 'not_ready' ? 'الإعداد ده هيشتغل بعد تحديث قاعدة البيانات.' : 'مقدرناش نقرا الإعداد ده دلوقتي.');
    if (S.welcome_edit === undefined || S.welcome_edit === null) return note('الإعداد ده هيشتغل بعد تحديث قاعدة البيانات.'); // before 0410: no `welcome_edit` in portal_settings
    const cfg = W.config(S.welcome); const canEdit = S.welcome_edit === true; const kind = st.wl.kind;
    const cur = () => (st.wl.draft[kind] != null ? st.wl.draft[kind] : cfg[kind].text);
    const company = ((window.IBSettings && window.IBSettings.section('general')) || {}).company || (((window.IBSettings && window.IBSettings.public()) || {}).general || {}).company || '';
    const portalUrl = location.origin + location.pathname.replace(/[^/]*$/, '') + 'portal/';
    const vals = Object.assign({}, W.SAMPLE, { 'اسم_الشركة': company, 'لينك_البوابة': portalUrl });

    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'نوع الرسالة' }, W.KINDS.map((k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(kind === k), 'data-pa-wl-kind': k,
      onClick: () => { st.wl.kind = k; R(); } }, W.KIND_LABEL[k])));
    const err = h('p', { class: 'ferr t-small', role: 'alert', 'data-pa-wl-err': '' });
    const warn = h('p', { class: 't-small', 'data-pa-wl-warn': '' });
    const countEl = h('span', { class: 't-small sub', 'data-pa-wl-count': '' });
    const prev = h('p', { class: 'nr-mprev-t', dir: 'auto', 'data-pa-wl-prev': '' });
    const why = h('span', { class: 't-small sub', 'data-pa-wl-save-why': '' });

    const errText = () => { const p = W.problems(cur());
      if (p.empty) return 'الرسالة فاضية';
      if (p.long) return 'الرسالة أطول من ' + W.MAX + ' حرف';
      if (p.angle) return 'ماينفعش < أو >';
      if (p.unknown.length) return p.unknown.map((k) => '{' + k + '}').join('، ') + ' مش من المتغيرات. المتاح: ' + W.KEYS.map((k) => '{' + k + '}').join('، ');
      if (p.brace) return 'فيه قوس { أو } لوحده';
      if (p.repeated.length) return p.repeated.map((k) => '{' + k + '}').join('، ') + ' مكتوب أكتر من ' + W.REPEAT + ' مرات';
      return ''; };
    const warnText = () => W.missing(cur()).map((k) => (k === 'الباسورد' ? 'الرسالة من غير {الباسورد}، فالمبتكر مش هيعرف يدخل.' : 'الرسالة من غير {لينك_البوابة}، فالمبتكر مش هيلاقي البوابة.')).join(' ');
    const dirty = () => st.wl.draft[kind] != null && st.wl.draft[kind] !== cfg[kind].text;
    let saveBtn = null;
    const paint = () => {
      countEl.textContent = String(cur().length) + ' / ' + String(W.MAX);
      err.textContent = errText(); warn.textContent = warnText();
      prev.textContent = W.render(cur(), vals);
      if (saveBtn) { const ok = dirty() && W.valid(cur()); saveBtn.disabled = !ok; why.textContent = !dirty() ? 'مفيش تعديل لسه' : !W.valid(cur()) ? 'صلّح الغلط اللي فوق الأول' : ''; }
    };
    const putVar = (key) => { const ta = root.querySelector('[data-pa-wl-text]'); if (!ta) return; const v = '{' + key + '}';
      const a0 = ta.selectionStart == null ? ta.value.length : ta.selectionStart; const a1 = ta.selectionEnd == null ? a0 : ta.selectionEnd;
      if (ta.value.length - (a1 - a0) + v.length > W.MAX) { K.toast('الرسالة وصلت لآخرها (' + W.MAX + ' حرف)', 'error'); return; }
      ta.focus(); ta.setRangeText(v, a0, a1, 'end'); st.wl.draft[kind] = ta.value; paint(); ta.focus(); };

    const root = h('div', { 'data-pa-welcome': '' }, chips,
      h('div', { class: 'pa-wl' },
        K.Switch({ id: 'pa-wl-on-' + kind, label: 'ابعتها تلقائي', checked: cfg[kind].on, disabled: !canEdit || !!st.busy.wl,
          help: 'لو قفلته، الزرار اللي في ملف المبتكر بيفضل شغال.', onChange: (v) => saveSwitch(v) }),
        canEdit ? U.Textarea({ id: 'pa-wl-text-' + kind, label: 'نص الرسالة', value: cur(), maxlength: W.MAX, rows: 8, onInput: (v) => { st.wl.draft[kind] = v; paint(); } })
          : h('div', { class: 'nr-mprev', 'data-pa-wl-prev-box': '' }, h('span', { class: 't-label' }, 'الرسالة'), prev),
        canEdit ? h('div', { class: 'nr-vars t-small' }, h('span', null, 'متغيرات — اضغط على واحد يتحط في الرسالة:'),
          W.VARS.map((v) => h('button', { type: 'button', class: 'nr-var', 'data-pa-wl-var': v.key, title: 'حط {' + v.key + '} في الرسالة', onClick: () => putVar(v.key) }, '{' + v.key + '}'))) : null,
        canEdit ? h('div', { class: 't-small sub' }, countEl) : null,
        canEdit ? err : null, canEdit ? warn : null,
        canEdit ? h('div', { class: 'nr-mprev', 'data-pa-wl-prev-box': '' }, h('span', { class: 't-label' }, 'هتوصله كده'), prev) : null,
        canEdit ? h('div', { class: 'row', style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, (saveBtn = Button({ type: 'primary', label: 'حفظ الرسالة', attrs: { 'data-pa-wl-save': '' }, onClick: () => saveText() })), why,
          cfg[kind].custom ? Button({ type: 'default', label: 'رجّع الرسالة الأصلية', attrs: { 'data-pa-wl-default': '' }, onClick: () => resetText() }) : null) : null,
        canEdit ? null : U.InlineNote({ children: 'الأدمن بس اللي يعدّل الرسالة.' })));

    async function saveSwitch(v) {
      if (st.busy.wl) return; st.busy.wl = true; R();
      const x = await PR().welcomeSet({ [kind]: { on: v, text: cfg[kind].custom ? cfg[kind].text : null } });
      st.busy.wl = false;
      K.toast(x.ok ? (v ? 'اتشغلت ' : 'اتقفلت ') + 'رسالة ' + W.KIND_TITLE[kind] : toastWhy(x), x.ok ? 'success' : 'error');
      if (x.ok) await load(); else R();
    }
    async function saveText() {
      if (st.busy.wl || !dirty() || !W.valid(cur())) return; st.busy.wl = true; R();
      const next = st.wl.draft[kind];
      const x = await PR().welcomeSet({ [kind]: { on: cfg[kind].on, text: next === W.DEFAULTS[kind] ? null : next } });
      st.busy.wl = false;
      if (!x.ok) { K.toast(toastWhy(x), 'error'); R(); return; }
      st.wl.draft[kind] = null; K.toast('اتحفظت رسالة ' + W.KIND_TITLE[kind], 'success'); await load();
    }
    function resetText() {
      K.confirm({ title: 'ترجّع الرسالة الأصلية؟', text: 'النص اللي اتكتب هيتمسح وترجع رسالة «' + W.KIND_LABEL[kind] + '» الأصلية.', okLabel: 'رجّع الأصلية', onOk: async () => {
        if (st.busy.wl) return; st.busy.wl = true; R();
        const x = await PR().welcomeSet({ [kind]: { on: cfg[kind].on, text: null } });
        st.busy.wl = false;
        if (!x.ok) { K.toast(toastWhy(x), 'error'); R(); return; }
        st.wl.draft[kind] = null; K.toast('رجعت رسالة ' + W.KIND_TITLE[kind] + ' الأصلية', 'success'); await load(); } });
    }
    const toastWhy = (x) => (!x || x.reason === 'offline' ? 'مفيش اتصال، جرّب تاني' : x.reason === 'forbidden' ? 'مش مسموحلك تعدّل الرسالة' : 'الرسالة فيها حاجة مش مظبوطة، راجع الغلط اللي فوق');

    const ta = root.querySelector('#pa-wl-text-' + kind); // the textarea U.Textarea made (the box the chips write into)
    if (ta) { ta.setAttribute('dir', 'auto'); ta.setAttribute('data-pa-wl-text', ''); }
    paint();
    return K.Section('رسالة الدخول على الواتساب', [root], null, { sub: WL_SUB, th: false, cols: false });
  }

  const LV = [['manager', 'مدير'], ['employee', 'موظف'], ['viewer', 'مشاهد']];
  function settingsTab() {
    const link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'portal/';
    const copy = () => { try { navigator.clipboard.writeText(link).then(() => K.toast('اتنسخ لينك البوابة', 'success'), () => K.toast('اتنسخ لينك البوابة')); } catch (e) { K.toast('اتنسخ لينك البوابة'); } };
    const linkCard = K.Section('لينك البوابة', [h('div', { class: 'pa-link' }, h('code', { dir: 'ltr' }, link)),
      h('div', { class: 'row', style: 'display:flex;align-items:center;gap:8px;flex-wrap:wrap' }, Button({ icon: 'copy', label: 'نسخ', attrs: { 'data-pa-copy': '' }, onClick: copy }), // ui-rhythm R6 (Safwat 23 Dec): «نسخ» and «واتساب» touched — a .row is no flex box by itself
        h('a', { class: 'btn', href: 'https://wa.me/?text=' + encodeURIComponent('بوابة المبتكر — إبتكر: ' + link), target: '_blank', rel: 'noopener', 'data-pa-wa': '' }, Icon('whatsapp', 'sm'), 'واتساب'))],
      null, { sub: 'المبتكر بيدخل باسم المستخدم والباسورد — أول مرة بالباسورد المؤقت وبعدها بباسورده', th: false, cols: false });
    const S = st.set; const isAdmin = !!(window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me() && window.IBDirectory.me().role_id === 'admin');
    let appr;
    if (!S) appr = K.Section('مين يوافق على الطلبات', [U.InlineNote({ kind: 'warning', children: st.setErr === 'not_ready' ? 'الطلبات لسه مش على قاعدة البيانات (0287).' : 'مقدرناش نقرا الإعداد ده دلوقتي.' })], null, { th: false, cols: false });
    else {
      const roles = ((window.IBDirectory && window.IBDirectory.roles && window.IBDirectory.roles()) || []).filter((r) => r.id !== 'admin' && !r.hidden);
      const cur = S.approvers || {};
      const write = async (next, said) => { if (st.busy.appr) return; st.busy.appr = true; R(); const x = await PR().approversSet(next); st.busy.appr = false;
        K.toast(x.ok ? said : 'مقدرناش نحفظ — جرّب تاني', x.ok ? 'success' : 'error'); await load(); };
      const toggle = (r, lv) => { const next = JSON.parse(JSON.stringify(cur)); const L = new Set(next[r.id] || []); const on = L.has(lv[0]); if (on) L.delete(lv[0]); else L.add(lv[0]);
        next[r.id] = LV.map((x) => x[0]).filter((x) => L.has(x)); if (!next[r.id].length) delete next[r.id];
        write(next, (on ? 'اتشال ' : 'اتضاف ') + lv[1] + ' «' + r.name + '»'); };
      const rows = roles.map((r) => h('li', { class: 'ag-acc-row', 'data-pa-role': r.id }, h('b', null, r.name), h('div', { class: 'ag-acc-lv' }, LV.map((lv) => {
        const on = (cur[r.id] || []).includes(lv[0]);
        return isAdmin ? h('button', { type: 'button', class: 'chip ag-acc-chip', 'aria-pressed': String(on), disabled: !!st.busy.appr, 'data-pa-appr': r.id + ':' + lv[0], onClick: () => toggle(r, lv) }, on ? Icon('check', 'sm') : null, h('span', null, lv[1]))
          : on ? K.Tag('success', lv[1], 'check') : null; }))));
      appr = K.Section('مين يوافق على الطلبات', [h('ul', { class: 'ag-acc' }, h('li', { class: 'ag-acc-row fixed' }, h('b', null, 'الأدمن'), h('span', { class: 't-small sub' }, 'دايمًا')), rows),
        U.InlineNote({ children: (S.approvers_custom ? 'متعدّلة من الأدمن. ' : 'دلوقتي الافتراضي: مدير «متابعة الموردين». ') + 'اللي تختاره لازم يبقى معاه «عرض» المبتكرين، وطلب الحساب البنكي محتاج كمان صلاحية «بيانات البنك». الدور الإضافي بيتحسب «موظف».' }),
        S.can_decide ? null : U.InlineNote({ kind: 'warning', children: 'انت مش من اللي بيقرروا — تقدر تشوف الطلبات بس.' })],
        isAdmin && S.approvers_custom ? [Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-pa-appr-reset': '' }, onClick: () => K.confirm({ title: 'ترجّع الموافقة للافتراضي؟', text: 'مدير «متابعة الموردين» والأدمن بس.', okLabel: 'رجّع', onOk: () => write(null, 'رجعت للافتراضي') }) })] : null,
        { sub: 'القرار على طلبات البوابة — بالدور والمستوى (قرار صاحب المشروع 3: المدير افتراضيًا)', th: false, cols: false });
      appr.setAttribute('data-set-instant', '');
    }
    const sec = K.Section('أمان الدخول', [K.Kv([['الباسورد', '8 حروف على الأقل، فيه حرف إنجليزي ورقم، ومن غير مسافات'], ['أول دخول', 'الباسورد المؤقت لازم يتغيّر'], ['محاولات غلط', '5 محاولات غلط = الدخول بيتقفل 15 دقيقة'], ['الجلسة', '12 ساعة على نفس المتصفح'], ['نسيت الباسورد', 'لينك على الإيميل صالح 30 دقيقة ومرة واحدة']]),
      U.InlineNote({ children: 'القواعد دي ثابتة على السيرفر — أي تغيير فيها بطلب للمبرمج.' })], null, { th: false, cols: false });
    return [linkCard, welcomeCard(), appr, sec];
  }

  const TABS = [['requests', 'الطلبات'], ['users', 'المستخدمين'], ['settings', 'الإعدادات']];
  function view() {
    const pending = st.rows ? st.rows.filter((r) => r.status === 'pending').length : null;
    const head = K.PageHead('بوابة المبتكرين', 'طلبات المبتكرين من البوابة، ومستخدمينها، وإعداداتها', Button({ icon: 'external', label: 'افتح البوابة', onClick: () => window.open('portal/', '_blank', 'noopener') }));
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label: id === 'requests' && pending ? label + ' (' + pending + ')' : label })), active: st.tab, label: 'أقسام بوابة المبتكرين',
      onChange: (id) => { st.tab = id; try { history.replaceState(null, '', '#portal-' + id); } catch (e) { /* sandboxed */ } R(); } });
    const body = st.tab === 'users' ? usersTab() : st.tab === 'settings' ? settingsTab() : requestsTab();
    if (st.tab === 'settings' && !st.set && !st.loading && !st.setErr) setTimeout(load);
    return [head, tabs, h('div', { class: 'panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))];
  }
  function route(hs) { const m = /^portal-(requests|users|settings)$/.exec(hs); if (m) { st.tab = m[1]; return true; } if (hs === 'portal-admin') { st.tab = 'requests'; return true; } return false; }
  document.addEventListener('ib:vendors', () => { if (window.IBPages.current === 'portal') R(); });
  document.addEventListener('ib:directory', () => { if (window.IBPages.current === 'portal') R(); });
  window.IBPortalAdmin = { load, st, KINDS, detailsOf };
  window.IBPages.register('portal', { title: 'بوابة المبتكرين', hash: route, defaultHash: () => 'portal-' + st.tab, view });
})();
