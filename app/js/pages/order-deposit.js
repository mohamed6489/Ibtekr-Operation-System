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
  function open(o, done) {
    if (!o || !o.id) return;
    if (!canEdit()) { toast('العربون محتاج صلاحية «تعليق خدمة العملاء والعنوان والعربون» في الأوردرات', 'error'); return; }
    const money = canMoney(); const total = Number(o.tot) || 0;
    K().form({ title: 'عربون IB-' + o.id,
      values: { amount: o.dep ? String(o.dep) : '', account: money ? 'حساب البنك' : '', date: cairoDay(), note: '' },
      note: U().InlineNote({ kind: money ? '' : 'warning', children: money
        ? 'المبلغ بيتسجّل عربون للأوردر، وإيداع «عربون عميل» في الحساب اللي تختاره (إجمالي الأوردر ' + total.toLocaleString('en') + ' ج.م). تعديله تاني بيعدّل نفس الإيداع.'
        : 'المبلغ بيتسجّل عربون للأوردر بس — الإيداع في الحساب محتاج صلاحية «إضافة مصروف / حركة» في الحسابات.' }),
      fields: (f, e, set) => [
        K().field.text('amount', 'المبلغ (ج.م)', f, e, set, { required: true, placeholder: '0', attrs: { inputmode: 'decimal', dir: 'ltr', 'data-od-amount': '' } }),
        money ? K().field.select('account', 'الحساب اللي اتحوّل عليه', ACCOUNTS, f, e, set, { required: true, attrs: { 'data-od-account': '' } }) : null,
        money ? K().field.date('date', 'تاريخ الإيداع', f, e, set, { required: true }) : null,
        money ? K().field.text('note', 'ملاحظة (اختياري)', f, e, set, { placeholder: 'مثلًا إنستاباي من رقم …', help: '300 حرف بالكتير' }) : null,
      ],
      validate: (f) => { const e = {}; const a = num(f.amount);
        if (!Number.isFinite(a) || a < 0 || a > total) e.amount = FIELD.amount;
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
          m.close(); if (typeof done === 'function') done(a);
        });
        return false;
      } });
  }

  window.IBOrderDeposit = { open, canEdit, canMoney };
})();
