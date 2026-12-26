/* «عربون عميل» — the order's deposit popup (Safwat 14 Dec — docs/superpowers/plans/2026-12-14-perms-review.md decision 4; 0254).
   Not a block. open(order) — a click on «قيمة العربون» (block 29) opens the kit's form: المبلغ · الحساب (the deposit goes in it as
   «عربون عميل», a deposit — accounts.add = F only; without it the order's deposit alone) · التاريخ (today) · ملاحظة. «حفظ» =
   IBOrders.setDeposit → order_deposit_set (one write: the order's deposit and its one live move). A member without orders.edit sees
   the reason and nothing opens. */
(function () {
  'use strict';
  const K = () => window.IBKit; const U = () => window.IBUI; const O = () => window.IBOrders;
  const perm = (k) => { const D = window.IBDirectory; return D && D.perm ? D.perm(k) : 'N'; };
  // the deposit goes into the bank, the e-wallet or InstaPay only (Safwat 15 Dec — 0262); older deposits keep their account
  const ACCOUNTS = ['حساب البنك', 'محفظة إلكترونية']; // InstaPay is the bank account (Safwat 19 Dec — 0265)
  const toast = (m, t) => { if (K() && K().toast) K().toast(m, t); };
  const FAIL = { forbidden: 'مش مسموح لك تغيّر العربون', archived: 'الأوردر في الأرشيف — للعرض بس', missing: 'الأوردر مش موجود',
    not_ready: 'الخاصية دي لسه بتتجهز على السيرفر', network: 'معرفناش نحفظ — جرّب تاني' };
  const FIELD = { amount: 'المبلغ من 0 لحد إجمالي الأوردر', account: 'اختار الحساب من القايمة', note: 'الملاحظة 300 حرف بالكتير من غير < >' };
  const num = (v) => { const t = String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[^\d.]/g, ''); return t === '' ? NaN : Number(t); };
  const cairoDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
  const canEdit = () => perm('orders.edit') !== 'N';
  const canMoney = () => perm('accounts.add') === 'F';

  // o: { id, tot, dep, name } — the orders page's order
  // opt.confirm: the popup opened by «مؤكد بعربون» — the amount must be more than 0, and closing without «حفظ» calls opt.cancel
  // opt.form: chosen inside the order's popup (block 29, decision 7) — the deposit goes in now, the confirm with its «حفظ التعديلات»
  function open(o, done, opt) {
    opt = opt || {};
    if (!o || !o.id) return;
    if (!canEdit()) { toast('العربون محتاج صلاحية «تعليق خدمة العملاء والعنوان والعربون» في الأوردرات', 'error'); return; }
    const money = canMoney(); const total = Number(o.tot) || 0;
    let saved = false;
    K().form({ title: (opt.confirm ? 'تأكيد بعربون — ' : 'عربون ') + 'IB-' + o.id,
      onClose: () => { if (!saved && typeof opt.cancel === 'function') opt.cancel(); },
      values: { amount: o.dep ? String(o.dep) : '', account: money ? 'حساب البنك' : '', date: cairoDay(), note: '' },
      note: U().InlineNote({ kind: money ? '' : 'warning', children: (!opt.confirm ? '' : opt.form ? 'العربون بيتسجّل دلوقتي، و«مؤكد بعربون» بيتحفظ مع «حفظ التعديلات» في بوب أب الأوردر. ' : 'الأوردر بيتأكد «مؤكد بعربون» بعد ما العربون يتسجّل. ') + (money
        ? 'المبلغ بيتسجّل عربون للأوردر، وإيداع «عربون عميل» في الحساب اللي تختاره (إجمالي الأوردر ' + total.toLocaleString('en') + ' ج.م). تعديله تاني بيعدّل نفس الإيداع.'
        : 'المبلغ بيتسجّل عربون للأوردر بس — الإيداع في الحساب محتاج صلاحية «إضافة مصروف / حركة» في الحسابات.') }),
      fields: (f, e, set) => [
        K().field.text('amount', 'المبلغ (ج.م)', f, e, set, { required: true, placeholder: '0', attrs: { inputmode: 'decimal', dir: 'ltr', 'data-od-amount': '' } }),
        money ? K().field.select('account', 'الحساب اللي اتحوّل عليه', ACCOUNTS, f, e, set, { required: true, attrs: { 'data-od-account': '' } }) : null,
        money ? K().field.date('date', 'تاريخ الإيداع', f, e, set, { required: true }) : null,
        money ? K().field.text('note', 'ملاحظة (اختياري)', f, e, set, { placeholder: 'مثلًا إنستاباي من رقم …', help: '300 حرف بالكتير' }) : null,
      ],
      validate: (f) => { const e = {}; const a = num(f.amount);
        if (opt.confirm && !(a > 0)) e.amount = 'اكتب مبلغ العربون — «مؤكد بعربون» محتاج عربون';
        else if (!Number.isFinite(a) || a < 0 || a > total) e.amount = FIELD.amount;
        if (money && a > 0 && !ACCOUNTS.includes(f.account)) e.account = FIELD.account;
        if (f.note && (f.note.length > 300 || /[<>]/.test(f.note))) e.note = FIELD.note; return e; },
      submitLabel: 'حفظ', cancelLabel: 'إلغاء',
      submit: (f, m) => {
        if (m._busy) return false; m._busy = true;
        const a = num(f.amount);
        O().setDeposit(o.id, a, money && a > 0 ? f.account : null, money ? f.date : null, money ? f.note : null).then((r) => {
          m._busy = false;
          if (!r || !r.ok) { toast(r && r.reason === 'invalid' ? FIELD[r.field] || FIELD.amount : FAIL[r && r.reason] || FAIL.network, 'error'); return; }
          toast(a > 0 ? 'العربون اتسجّل' + (r.moveId ? ' — إيداع «عربون عميل» في ' + f.account : '') : 'العربون اتشال', 'success');
          saved = true; m.close(); if (typeof done === 'function') done(a);
        });
        return false;
      } });
  }

  // «مؤكد بعربون» from anywhere (Safwat 19 Dec — docs/superpowers/plans/2026-12-14-perms-review.md decision 6). gate: an order with no
  // deposit opens the popup above and goes on (ok(amount)) only after «حفظ»; one that has a deposit goes on at once. no() = the confirm
  // stays as it was. opt: open()'s own (form).
  function gate(o, ok, no, opt) {
    if (!o || !o.id) { if (no) no(); return; }
    const dep = Number(o.dep) || 0;
    if (dep > 0) { ok(dep); return; }
    if (!canEdit()) { toast('«مؤكد بعربون» محتاج العربون — والعربون محتاج صلاحية «تعليق خدمة العملاء والعنوان والعربون» في الأوردرات', 'error'); if (no) no(); return; }
    open(o, (a) => ok(a), Object.assign({}, opt, { confirm: true, cancel: no }));
  }
  // toBank: the order just turned «مؤكد بعربون» with a deposit that has no «عربون عميل» move (an old one — the site, Airtable) = the
  // deposit goes into «حساب البنك» once, for a member who may (accounts.add = F); a deposit that has its move keeps its account.
  function toBank(o) {
    const dep = Number(o && o.dep) || 0;
    if (!(dep > 0) || !canMoney() || !O() || !O().depositMove) return;
    O().depositMove(o.id).then((r) => {
      if (!r || !r.ok || r.id != null) return;
      O().setDeposit(o.id, dep, 'حساب البنك', cairoDay(), null).then((w) => {
        if (w && w.ok && w.moveId) toast('عربون IB-' + o.id + ' اتسجّل إيداع «عربون عميل» في حساب البنك', 'success');
      });
    });
  }

  window.IBOrderDeposit = { open, gate, toBank, canEdit, canMoney };
})();
