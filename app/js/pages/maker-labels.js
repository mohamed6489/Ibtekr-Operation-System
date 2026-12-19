/* Ibtekr — «حالة المتابعة» on a maker (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md). Not a block.
   A label the team puts on a maker by hand — «تبقي زى label بس»: it never touches the account status (vendors.status / Dokan) or the
   orders. The data is IBVendors.store's (labels / setLabel / addLabel — 0178); this file is the look:
   · chip(v) — the label as one tag (one colour for all — his answer), the note in its title;
   · control(v, { onAccount }) — the maker's status as one button «نشط · عربون ▾» and a dropdown of two sections: «حالة الحساب»
     (the account's moves, for who may toggle — onAccount does it the drawer's way) and «حالة المتابعة» («من غير حالة», the labels,
     «+ إضافة حالة جديدة» for vendors.edit = F or the admin);
   · pick(v, key) — a small popup with an optional note, then the write; add(v, done, { name }) — a new label (the name filled in when
     given — the chat's steps), then the same note popup for this maker (none from the settings page);
   · noteLine(v) — the note under the maker's name in his drawer. */
(function () {
  'use strict';
  const w = window;
  const U = () => w.IBUI; const K = () => w.IBKit; const VS = () => (w.IBVendors && w.IBVendors.store) || null;
  const h = (...a) => U().h(...a);
  const ACCOUNT = [['active', 'نشط'], ['leave', 'في إجازة'], ['inactive', 'غير نشط']];
  const accountName = (k) => { const S = w.IBSettings; try { if (S && S.statusLabel) return S.statusLabel('maker', k) || (ACCOUNT.find((x) => x[0] === k) || [, k])[1]; } catch (e) { /* not loaded */ } return (ACCOUNT.find((x) => x[0] === k) || [, k])[1]; };
  const nameOf = (key) => { const S = VS(); return key && S && S.labelName ? S.labelName(key) : null; };
  const toast = (text, kind) => { const k = K(); if (k && k.toast) k.toast(text, kind); };

  /** The label as a tag (or null): one colour for every label; the note in its title. */
  function chip(v, opts) {
    const n = v && nameOf(v.label); if (!n) return null;
    return h('span', { class: 'tg mlabel' + (opts && opts.small ? ' sm' : ''), 'data-mlabel': v.label, title: v.labelNote ? n + ' — ' + v.labelNote : n }, n);
  }
  const text = (v) => (v && nameOf(v.label)) || '';

  /** The note under the name in the drawer (or null). */
  function noteLine(v) {
    const n = v && nameOf(v.label); if (!n || !v.labelNote) return null;
    return h('div', { class: 'mlabel-note t-small', 'data-mlabel-note': '' }, h('b', null, n + ': '), v.labelNote);
  }

  /** «عربون» on this maker: a popup with an optional note → setLabel. */
  function pick(v, key, done) {
    const S = VS(); const k = K(); if (!S || !k || !k.form) return;
    if (!key) {
      S.setLabel(v.id, null, '').then((r) => { if (!r.ok) return toast(r.message, 'error'); toast('اتشالت حالة المتابعة من ' + v.name, 'success'); if (done) done(r); });
      return;
    }
    const n = nameOf(key) || key; const same = v.label === key;
    k.form({ title: 'حالة المتابعة — ' + v.name, values: { note: same ? v.labelNote || '' : '' },
      note: U().InlineNote({ children: '«' + n + '» على المبتكر ده — ملحوظة للفريق بس، مالهاش دعوة بحالة المتجر ولا الأوردرات.' }),
      fields: (f, e, set) => [k.field.area('note', 'ملحوظة (اختياري)', f, e, set, { maxlength: S.LABEL_NOTE_MAX || 300, placeholder: 'مثلًا: عربون 500 ج.م لأوردر 181668' })],
      validate: (f) => (String(f.note || '').length > (S.LABEL_NOTE_MAX || 300) ? { note: 'لحد 300 حرف' } : /[<>]/.test(String(f.note || '')) ? { note: 'من غير < أو >' } : {}),
      // the popup closes on «حفظ»; the answer comes as a toast (a refusal says why)
      submitLabel: 'حفظ', submit: (f) => { S.setLabel(v.id, key, f.note).then((r) => { if (!r.ok) return toast(r.message, 'error'); toast('حالة المتابعة على ' + v.name + ': ' + n, 'success'); if (done) done(r); }); } });
  }

  /** «+ إضافة حالة جديدة»: the name (it joins the list in «القوائم والحالات › حالات المبتكر»), then pick it for this maker (when given). */
  function add(v, done, opts) {
    const S = VS(); const k = K(); if (!S || !k || !k.form) return;
    k.form({ title: 'حالة متابعة جديدة', values: { name: (opts && opts.name) || '' },
      note: U().InlineNote({ children: 'هتظهر في القايمة لكل المبتكرين، وفي «الإعدادات › القوائم والحالات › حالات المبتكر».' }),
      fields: (f, e, set) => [k.field.text('name', 'اسم الحالة', f, e, set, { required: true, maxlength: 30, placeholder: 'مثلًا: مستني صور' })],
      validate: (f) => { const x = String(f.name || '').replace(/\s+/g, ' ').trim(); return x.length < 2 ? { name: 'اكتب اسم الحالة (حرفين على الأقل)' } : x.length > 30 ? { name: 'لحد 30 حرف' } : /[<>]/.test(x) ? { name: 'من غير < أو >' }
        : (S.labels() || []).some((l) => l.name.toLowerCase() === x.toLowerCase()) ? { name: 'الحالة دي موجودة' } : {}; },
      submitLabel: 'إضافة', submit: (f) => { S.addLabel(f.name).then((r) => { if (!r.ok) return toast(r.message, 'error');
        toast('اتضافت الحالة «' + r.label.name + '»', 'success'); if (v) pick(S.get(v.id) || v, r.label.id, done); else if (done) done(r); }); } });
  }

  /** The maker's status as one button and its two-section dropdown. opts.onAccount(st) changes the account status the caller's way. */
  function control(v, opts) {
    const o = opts || {}; const S = VS(); const u = U();
    const canAcc = !!o.onAccount && !!(S && S.canToggle && S.canToggle()); const canLab = !!(S && S.canLabel && S.canLabel() && S.labelsReady && S.labelsReady());
    const face = [u.VendorStatus(v.status), chip(v)].filter(Boolean);
    if (!canAcc && !canLab) return h('span', { class: 'mstatus-face', 'data-mstatus': '' }, face);
    const wrap = h('div', { class: 'pop-anchor mstatus', 'data-popover-root': '' });
    const trig = h('button', { type: 'button', class: 'mstatus-btn', 'data-mstatus': '', 'aria-haspopup': 'menu', 'aria-expanded': 'false', title: 'حالة المبتكر' }, face, u.Icon('chevD', 'sm'));
    const pop = u.popover(wrap, trig, (close) => {
      const menu = h('div', { class: 'menu mstatus-menu', role: 'menu', 'data-popover-root': '', 'data-mstatus-menu': '' });
      const item = (label, on, run, attrs) => h('button', Object.assign({ type: 'button', class: 'opt' + (on ? ' on' : ''), role: 'menuitem', 'aria-checked': on ? 'true' : 'false', onClick: () => { close(); run(); } }, attrs || {}), on ? u.Icon('check', 'sm') : h('span', { class: 'opt-dot', 'aria-hidden': 'true' }), label);
      if (canAcc) {
        menu.append(h('div', { class: 'opt-group', role: 'presentation' }, 'حالة الحساب'));
        ACCOUNT.forEach(([k]) => menu.append(item(accountName(k), v.status === k, () => { if (v.status !== k) o.onAccount(k); }, { 'data-mstatus-account': k })));
      }
      if (canLab) {
        menu.append(h('div', { class: 'opt-group', role: 'presentation' }, 'حالة المتابعة'));
        menu.append(item('من غير حالة', !v.label, () => { if (v.label) pick(v, null, o.done); }, { 'data-mstatus-label': '' }));
        (S.labels() || []).forEach((l) => menu.append(item(l.name, v.label === l.id, () => pick(v, l.id, o.done), { 'data-mstatus-label': l.id })));
        if (S.canAddLabel && S.canAddLabel()) menu.append(h('button', { type: 'button', class: 'opt opt-add', role: 'menuitem', 'data-mstatus-add': '', onClick: () => { close(); add(v, o.done); } }, u.Icon('plus', 'sm'), 'إضافة حالة جديدة'));
      }
      return menu;
    });
    trig.addEventListener('click', pop.toggle); wrap.append(trig); return wrap;
  }

  /** Safwat 19 Dec (confirmed-word decision 10): after a maker's products go to draft (kind 'paused') or back to the shop ('active'), a popup
   *  asks to put his follow-up label on «متوقف مؤقتًا» / «تم التنشيط» — never by itself; the label is found by its name in the list (the
   *  admin renames it there), and one missing is added first (for who may add). */
  const FOLD = (x) => String(x || '').replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const AFTER = { paused: 'متوقف مؤقتًا', active: 'تم التنشيط' };
  function askAfter(vendorId, kind) {
    const S = VS(); const k = K(); const want = AFTER[kind]; if (!S || !k || !want || !S.canLabel || !S.canLabel()) return;
    const v = S.get ? S.get(vendorId) : null; if (!v) return;
    const lab = (S.labels() || []).find((l) => FOLD(l.name) === FOLD(want)); if (lab && v.label === lab.id) return; // already there
    if (!lab && !(S.canAddLabel && S.canAddLabel())) return;
    k.confirm({ title: 'حالة المتابعة — ' + v.name, text: (kind === 'paused' ? 'منتجاته اتحوّلت لمسودة. ' : 'منتجاته اتنشرت تاني. ') + 'تحوّل حالة المتابعة بتاعته لـ «' + (lab ? lab.name : want) + '»؟' + (nameOf(v.label) ? ' (دلوقتي «' + nameOf(v.label) + '»)' : ''),
      okLabel: 'أيوه، حوّلها', cancelLabel: 'لأ، سيبها',
      onOk: async () => {
        let key = lab && lab.id;
        if (!key) { const r = await S.addLabel(want); if (!r.ok) return toast(r.message, 'error'); key = r.label.id; }
        const r2 = await S.setLabel(v.id, key, ''); if (!r2.ok) return toast(r2.message, 'error');
        toast('حالة المتابعة على ' + v.name + ': ' + (nameOf(key) || want), 'success');
      } });
  }

  w.IBMakerLabels = Object.freeze({ chip, text, noteLine, pick, add, control, accountName, askAfter });
})();
