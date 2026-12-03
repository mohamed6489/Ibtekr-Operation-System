/* Ibtekr — the send time, one component for every place that picks one (Safwat 1 Dec [#13, #14] —
   docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3): «لحظي» (sent as it happens) or «في ميعاد» — the hour typed (1–12),
   the minute (00–59) and ص / م picked; a wrong value says the right form. A report with a fixed time has «في ميعاد» only. Not a block.
   The value kept is { instant, at } with `at` 'HH:MM' on 24 hours — what notif_rules holds; the places that still keep the old
   written form («9:00 ص») turn it with fromAr / toAr.

     IBSendTime.field(o) → element
       o = { id, label, value: { instant, at }, draft, instant: true | false | { label }, help, note, onChange(v) }
       · instant false = «في ميعاد» only (o.note says why); { label } = the first choice under another name («زي ميعاد الدور»)
       · compact (with instant false): the time alone — no choice above it, the line under it only when it is wrong (a table's cell)
       · modes false (with instant false): no choice above it, the line under it as always (the alert form — its own «وقت الإرسال» list
         says «ميعاد محدد» / «ميعاد ويوم محدد» above)
       · draft: an object the caller keeps between its own redraws — what is typed stays, right or wrong (filled from value.at)
       · onChange(v): v = { instant, at: 'HH:MM' | null, error: null | string } — at null while what is typed is not a time
     IBSendTime.parts('HH:MM') → { h: '9', m: '05', ap: 'ص' }      IBSendTime.join(h, m, ap) → 'HH:MM' | null
     IBSendTime.check(h, m) → null | the Arabic line that says the right form
     IBSendTime.text('HH:MM') → '9:05 ص'      IBSendTime.fromAr('9:05 ص') → '09:05' | null      IBSendTime.toAr = text */
(function (root) {
  'use strict';
  const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const AR = /^\s*(\d{1,2}):(\d{2})\s*(ص|م)\s*$/;
  const SAMPLE = 'الصيغة الصح زي 9:05 ص';
  // the digits a member may type: Arabic-Indic and Persian ones read as Latin
  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).trim();
  function parts(at) {
    const m = HHMM.exec(String(at == null ? '' : at)); if (!m) return { h: '', m: '', ap: 'ص' };
    const H = Number(m[1]); return { h: String(H % 12 || 12), m: m[2], ap: H < 12 ? 'ص' : 'م' };
  }
  // what is wrong with the typed hour / minute (null = a time)
  function check(h, m) {
    const hh = digits(h); const mm = digits(m);
    if (!/^\d{1,2}$/.test(hh) || Number(hh) < 1 || Number(hh) > 12) return 'الساعة لازم تكون رقم من 1 لـ 12 — ' + SAMPLE;
    if (!/^\d{1,2}$/.test(mm) || Number(mm) > 59) return 'الدقيقة لازم تكون رقم من 00 لـ 59 — ' + SAMPLE;
    return null;
  }
  function join(h, m, ap) {
    if (check(h, m)) return null; if (ap !== 'ص' && ap !== 'م') return null;
    const H = Number(digits(h)) % 12 + (ap === 'م' ? 12 : 0);
    return String(H).padStart(2, '0') + ':' + String(Number(digits(m))).padStart(2, '0');
  }
  const text = (at) => { const p = parts(at); return p.h ? p.h + ':' + p.m + ' ' + p.ap : ''; };
  const fromAr = (s) => { const m = AR.exec(digits(s)); return m ? join(m[1], m[2], m[3]) : null; };

  function field(o) {
    const U = root.IBUI; const h = (...a) => U.h(...a);
    const id = o.id || 'st'; const first = o.instant === false ? null : { label: (o.instant && typeof o.instant === 'object' && o.instant.label) || 'لحظي' };
    const v = o.value || {}; let instant = !!first && v.instant === true;
    const d = o.draft || {}; if (d.h == null) Object.assign(d, parts(v.at));
    const wrap = h('div', { class: 'field st-field', 'data-send-time': id });
    const now = () => { const err = instant ? null : check(d.h, d.m); return { instant, at: join(d.h, d.m, d.ap), error: err }; };
    const tell = () => { if (typeof o.onChange === 'function') o.onChange(now()); };
    const seg = (name, label, items, cur, pick) => h('div', { class: 'st-seg', role: 'radiogroup', 'aria-label': label }, items.map(([k, l, attr]) =>
      h('button', Object.assign({ type: 'button', role: 'radio', class: 'st-opt' + (cur === k ? ' on' : ''), 'aria-checked': String(cur === k), tabindex: cur === k ? '0' : '-1', onClick: () => pick(k) }, attr), l)));
    // the arrows move inside a group of choices, as a radio group does
    const arrows = (g) => g.addEventListener('keydown', (e) => { if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; const all = [...g.querySelectorAll('[role=radio]')]; const i = all.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault(); const j = (i + (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length; all[j].focus(); all[j].click(); });
    const draw = (focus) => {
      const err = touched && !instant ? check(d.h, d.m) : null;
      const modes = seg(id, 'وقت الإرسال', (first ? [['now', first.label, { 'data-st-mode': 'now' }]] : []).concat([['at', 'في ميعاد', { 'data-st-mode': 'at' }]]), instant ? 'now' : 'at',
        (k) => { if ((k === 'now') === instant) return; instant = k === 'now'; draw('mode'); tell(); });
      const inp = (key, ph, label) => { const el = h('input', { id: id + '-' + key, type: 'text', inputmode: 'numeric', maxlength: '2', autocomplete: 'off', dir: 'ltr', placeholder: ph, value: d[key] || '', 'aria-label': label, 'data-st': key,
        'aria-invalid': err ? 'true' : false, 'aria-describedby': id + '-hint' });
        el.addEventListener('input', () => { const clean = digits(el.value).replace(/\D/g, '').slice(0, 2); if (clean !== el.value) el.value = clean; d[key] = clean; touched = true; mark(); tell(); });
        el.addEventListener('blur', () => { if (key === 'm' && /^\d$/.test(d.m || '')) { d.m = '0' + d.m; el.value = d.m; mark(); tell(); } });
        return el; };
      const ap = seg(id + '-ap', 'صباحًا أو مساءً', [['ص', 'ص', { 'data-st-ap': 'ص', title: 'صباحًا' }], ['م', 'م', { 'data-st-ap': 'م', title: 'مساءً' }]], d.ap === 'م' ? 'م' : 'ص', (k) => { d.ap = k; draw('ap'); tell(); });
      const time = instant ? null : h('div', { class: 'st-time', 'data-st-time': '' },
        h('span', { class: 'input st-hm' + (err ? ' err' : ''), dir: 'ltr' }, inp('h', '9', 'الساعة (من 1 لـ 12)'), h('span', { class: 'st-colon', 'aria-hidden': 'true' }, ':'), inp('m', '00', 'الدقيقة (من 00 لـ 59)')), ap);
      const hint = h('div', { class: err ? 'err-msg' : 'help', id: id + '-hint', role: err ? 'alert' : false, 'data-st-hint': '' }, err || (instant ? (o.helpNow || o.help || '') : (o.help || 'اكتب الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 واختار ص أو م.')));
      [modes, ap].forEach(arrows);
      const bare = !!o.compact && !first;
      wrap.replaceChildren(...[o.label ? h('span', { class: 'flabel', id: id + '-l' }, o.label) : null, bare || (o.modes === false && !first) ? null : modes, time, bare && !err ? h('div', { class: 'help', id: id + '-hint', 'data-st-hint': '', hidden: true }) : hint,
        !first && o.note ? h('div', { class: 'help st-note', 'data-st-note': '' }, o.note) : null].filter(Boolean));
      wrap.classList.toggle('st-compact', bare);
      wrap.setAttribute('data-st-value', instant ? 'now' : (join(d.h, d.m, d.ap) || ''));
      if (focus === 'mode') { const b = wrap.querySelector('[data-st-mode].on'); if (b) b.focus(); } else if (focus === 'ap') { const b = wrap.querySelector('[data-st-ap].on'); if (b) b.focus(); }
    };
    // the error shows under the fields as the member types, without a redraw (the caret stays where it is)
    const mark = () => { const err = instant ? null : check(d.h, d.m); const hm = wrap.querySelector('.st-hm'); const hint = wrap.querySelector('[data-st-hint]'); if (!hm || !hint) return;
      hm.classList.toggle('err', !!err); hint.className = err ? 'err-msg' : 'help'; if (err) hint.setAttribute('role', 'alert'); else hint.removeAttribute('role');
      hint.textContent = err || (o.help || 'اكتب الساعة من 1 لـ 12 والدقيقة من 00 لـ 59 واختار ص أو م.');
      if (o.compact && !first) hint.hidden = !err;
      wrap.querySelectorAll('[data-st]').forEach((x) => { if (err) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); });
      wrap.setAttribute('data-st-value', join(d.h, d.m, d.ap) || ''); };
    let touched = !!o.touched;
    draw();
    wrap.value = now; wrap.showError = () => { touched = true; draw(); };
    return wrap;
  }
  const api = { field, parts, join, check, text, toAr: text, fromAr, SAMPLE };
  root.IBSendTime = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
