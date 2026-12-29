/* Ibtekr — the makers' portal welcome message on WhatsApp (Safwat 29 Dec, PW-001 v1 — docs/superpowers/plans/2026-12-29-portal-welcome.md).
   The same file, byte for byte, is supabase/functions/_shared/portal-welcome.js — the page and the server read one text
   (tests/domain/portal-welcome.test.mjs compares them). Pure: no network, no DOM, no store.
     · decision 1: a card in «بوابة المبتكرين › الإعدادات», two messages: «حساب جديد» and «باسورد جديد».
     · decision 2: sent within a minute of a new account or a new temporary password, from the «المبتكرين» number.
     · decision 3: the text carries the password; it stays in the maker's chat like any other message.
     · decision 5: a preview and «حفظ», the admin alone edits the text.
     · decision 6: the variables are {المبتكر} · {اسم_الشركة} · {لينك_البوابة} · {اسم_المستخدم} · {الإيميل} · {الباسورد}.
     · decision 7: both switches are on from the start (X5 is not this card's rule: the message goes by itself).
     · decision 8: the manual button sends even when the kind's switch is off.
     · decision 10: a temporary password marks the row (the row's own state is read by the drawer, §3.2).
   The company's name is never written here (C6 «جاهز للفصل»): it comes from the settings through {اسم_الشركة}. */
(function (root, factory) {
  const api = factory(); root.IBPortalWelcome = api;
  if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VARS = Object.freeze([
    { key: 'المبتكر', label: 'المبتكر' },
    { key: 'اسم_الشركة', label: 'اسم الشركة' },
    { key: 'لينك_البوابة', label: 'لينك البوابة' },
    { key: 'اسم_المستخدم', label: 'اسم المستخدم' },
    { key: 'الإيميل', label: 'الإيميل' },
    { key: 'الباسورد', label: 'الباسورد' },
  ]);
  const KEYS = VARS.map((v) => v.key);
  const KINDS = Object.freeze(['new', 'reset']);
  const KIND_LABEL = Object.freeze({ new: 'حساب جديد', reset: 'باسورد جديد' });
  const KIND_TITLE = Object.freeze({ new: 'الحساب الجديد', reset: 'الباسورد الجديد' }); // «رسالة الحساب الجديد» — the card's toasts
  const MAX = 500;
  const REPEAT = 2;

  // §3.3 — the two texts a maker receives, word for word
  const DEFAULTS = Object.freeze({
    new: 'أهلًا {المبتكر}\nدلوقتي على {اسم_الشركة} تقدر تتابع أوردراتك من اللينك ده:\n{لينك_البوابة}\n\nبيانات الدخول:\nاسم المستخدم: {اسم_المستخدم}\nالباسورد المؤقت: {الباسورد}\n\nأول ما تدخل هيطلب منك تعمل باسورد جديد.',
    reset: 'أهلًا {المبتكر}\nعملنالك باسورد مؤقت جديد لبوابة المبتكرين على {اسم_الشركة}:\n{لينك_البوابة}\n\nاسم المستخدم: {اسم_المستخدم}\nالباسورد المؤقت: {الباسورد}\n\nأول ما تدخل هيطلب منك تعمل باسورد جديد.',
  });

  // a made-up maker for the preview only: nothing here looks like a real password (semgrep p/secrets)
  const SAMPLE = Object.freeze({
    'المبتكر': 'محمد علي',
    'اسم_المستخدم': 'mohamed.ali',
    'الإيميل': 'maker@example.com',
    'الباسورد': '(الباسورد المؤقت)',
  });

  const str = (v) => (v == null ? '' : String(v));
  const clean = (v) => str(v).replace(/[<>]/g, '').trim();
  const tokensOf = (text) => { const out = []; const re = /\{([^{}]*)\}/g; let m; while ((m = re.exec(str(text)))) out.push(m[1]); return out; };
  const count = (list) => list.reduce((m, k) => { m[k] = (m[k] || 0) + 1; return m; }, {});

  /** What is stored for the two messages, over the defaults: { new: { on, text, custom }, reset: { … } }. */
  function config(stored) {
    const s = stored && typeof stored === 'object' ? stored : {};
    const out = {};
    for (const k of KINDS) {
      const one = s[k] && typeof s[k] === 'object' ? s[k] : {};
      const text = typeof one.text === 'string' ? one.text : DEFAULTS[k];
      out[k] = { on: typeof one.on === 'boolean' ? one.on : true, text, custom: typeof one.text === 'string' };
    }
    return out;
  }

  /** Every way a text can be wrong — the same rules portal_welcome_set checks on the server (§5.1-و). */
  function problems(text) {
    const t = str(text);
    const toks = tokensOf(t);
    const seen = count(toks);
    const rest = t.replace(/\{[^{}]*\}/g, '');
    return {
      empty: t.trim().length === 0,
      long: t.trim().length > MAX,
      angle: /[<>]/.test(t),
      unknown: [...new Set(toks.filter((k) => !KEYS.includes(k)))],
      brace: /[{}]/.test(rest),
      repeated: Object.keys(seen).filter((k) => seen[k] > REPEAT),
    };
  }
  const valid = (text) => { const p = problems(text); return !(p.empty || p.long || p.angle || p.unknown.length || p.brace || p.repeated.length); };

  /** What the text does not say and the maker needs (a warning only: it does not stop the save). */
  const missing = (text) => ['الباسورد', 'لينك_البوابة'].filter((k) => !tokensOf(text).includes(k));

  /** The text as the maker reads it: the variables filled, the lines whose variables are all empty gone. */
  function render(text, vals) {
    const v = vals && typeof vals === 'object' ? vals : {};
    const lines = str(text).split('\n').map((line) => {
      const toks = tokensOf(line);
      if (toks.length && toks.every((k) => !clean(v[k]))) return null;
      const filled = line.replace(/\{([^{}]*)\}/g, (_, k) => clean(v[k]));
      return filled.replace(/[ \t]+/g, ' ').replace(/\s+$/, '');
    }).filter((x) => x !== null);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  const kindFor = (lastLoginAt) => (lastLoginAt == null || lastLoginAt === '' ? 'new' : 'reset');

  /** The drawer's line: { code, kind } — the message's own state, or the row's when it is waiting. */
  function stateOf(row) {
    const r = row && typeof row === 'object' ? row : {};
    const kind = r.kind || null;
    if (r.due) return { code: r.result === 'capped' ? 'capped' : 'due', kind: r.due };
    return { code: r.result || 'none', kind };
  }

  /** Is there a message for the password the maker has now? */
  const marked = (row) => {
    const r = row && typeof row === 'object' ? row : {};
    if (r.due) return true;
    if (!r.at || !r.result) return false;
    if (!r.passwordSetAt) return true;
    return Date.parse(r.at) >= Date.parse(r.passwordSetAt);
  };

  /** Why the manual button is closed (null = it is open). */
  function blockOf(row) {
    const r = row && typeof row === 'object' ? row : {};
    if (r.ownPassword) return 'own';
    if (r.status === 'disabled') return 'disabled';
    if (!r.hasPassword) return 'no_password';
    if (!clean(r.phone)) return 'no_phone';
    if (r.due) return 'pending';
    return null;
  }

  // the drawer's texts (§3.2), without the time — the only home of these words (X10)
  const LABELS = Object.freeze({
    due: 'مستنية تتبعت (خلال دقيقة)',
    capped: 'مستنية: رقم المبتكرين وصل حد الرسايل النهارده',
    queued: (kind) => (kind === 'reset' ? 'رسالة الباسورد الجديد' : 'رسالة الحساب الجديد') + ' على رقم المبتكرين، مستنية الموبايل يبعتها',
    sent: (kind) => (kind === 'reset' ? 'رسالة الباسورد الجديد اتبعتت' : 'رسالة الحساب الجديد اتبعتت'),
    failed: 'ماتبعتتش: الواتساب رفضها',
    no_phone: 'ماتبعتتش: مفيش رقم موبايل للمبتكر',
    not_linked: 'ماتبعتتش: رقم المبتكرين مش مربوط',
    no_password: 'ماتبعتتش: مفيش باسورد مؤقت',
    disabled: 'ماتبعتتش: الحساب أو المبتكر موقوف',
    none: 'لسه ماتبعتتش',
  });
  const BLOCK = Object.freeze({
    own: 'المبتكر عامل باسورده بنفسه، اعمل له باسورد مؤقت جديد الأول',
    disabled: 'الحساب موقوف',
    no_password: 'مفيش باسورد مؤقت لسه',
    no_phone: 'مفيش رقم موبايل للمبتكر',
    pending: 'فيه رسالة مستنية تتبعت',
    too_soon: 'لسه باعتينها من أقل من دقيقة',
  });
  const labelOf = (code, kind) => { const l = LABELS[code] || LABELS.none; return typeof l === 'function' ? l(kind) : l; };

  return Object.freeze({ VARS, KEYS, KINDS, KIND_LABEL, KIND_TITLE, MAX, REPEAT, DEFAULTS, SAMPLE, config, problems, valid, missing, render, kindFor, stateOf, marked, blockOf, LABELS, BLOCK, labelOf });
});
