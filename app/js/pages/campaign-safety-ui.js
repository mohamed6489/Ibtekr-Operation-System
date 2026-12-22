/* IBCampSafetyUI — «إعدادات منع الحظر» وكلام الحملات (صفوت 22 ديسمبر — «زود اعدادات منع الحظر دي»؛
   docs/superpowers/plans/2026-12-22-campaign-safety.md القرارات 4–7). مش كتلة. القواعد نفسها IBCampSafety (campaign-safety.js — نفس ملف
   السيرفر بالحرف)، والحفظ والبيانات IBCampaigns (adapter/campaigns.js):
     open({ onSaved })        البوب أب: خانات الصورة بأساميها + المواعيد والاستبعاد والإيقاف — الأدمن بيعدّل، والباقي بيشوف
     card({ n, cap, startMs, sentToday, meta })  كارت «حماية الرقم» في المعالج: الإعدادات بالكلام + هتاخد قد إيه + الزرار
     waitLine(k, channel)     حملة شغّالة أو مجدولة ومابتبعتش دلوقتي: ليه، وهتكمّل إمتى
     SKIP_MANY / SKIP_ONE     ليه العميل ماستلمش (cs_campaign_gate و audience بتاعة الصفحة) · failWord(code) ليه الرسالة ما اتبعتتش
   **أي خانة جديدة في IBCampSafety.DEFAULTS مكانها هنا في FIELDS، وأي سبب جديد في cs_campaign_gate كلمته في SKIP_MANY / SKIP_ONE.** */
(function () {
  'use strict';
  const U = window.IBUI; const K = window.IBKit; const { h, Icon, Button } = U;
  const R = () => window.IBCampSafety; const CI = () => window.IBCampaigns;
  const admin = () => !!(window.IBCS && window.IBCS.can && window.IBCS.can().admin);

  // ---- الكلام
  const SKIP_MANY = { phone: 'من غير رقم موبايل', opted_out: 'مش موافقين على رسايل العروض', blocked: 'محظورين', excluded: 'مستبعدين بالاسم', open_order: 'عندهم أوردر لسه ما استلموهوش', complaint: 'عندهم شكوى مفتوحة', recent: 'استلموا حملة قريب', no_whatsapp: 'رقمهم مش على واتساب', merged: 'ملفهم اتدمج مع ملف تاني', gone: 'ملفهم اتمسح' };
  const SKIP_ONE = { phone: 'من غير رقم موبايل', opted_out: 'مش موافق على رسايل العروض', blocked: 'محظور', excluded: 'مستبعد بالاسم', open_order: 'عنده أوردر لسه ما استلموش', complaint: 'عنده شكوى مفتوحة', recent: 'استلم حملة قريب', no_whatsapp: 'رقمه مش على واتساب', merged: 'ملفه اتدمج مع ملف تاني', gone: 'ملفه اتمسح' };
  const FAIL = { no_phone: 'الرقم مش صالح', missing_var: 'القالب ناقصه قيمة لمتغير', not_on_whatsapp: 'الرقم مش على واتساب', send_failed: 'واتساب مابعتش الرسالة', lookup_failed: 'واتساب ماردّش على الرقم', uncertain: 'اتبعتت ومعرفناش وصلت ولا لأ — مش هتتبعت تاني' };
  const failWord = (code) => FAIL[code] || (/^(graph|wa|http)_/.test(String(code || '')) ? 'Meta رفضت الرسالة (' + code + ')' : code ? 'ما اتبعتتش (' + code + ')' : 'ما اتبعتتش');
  const clockOf = (ms) => (K.t12 ? K.t12(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms))) : '');
  const dayOf = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
  const whenOf = (ms) => (dayOf(ms) === dayOf(Date.now()) ? '' : dayOf(ms) === dayOf(Date.now() + 864e5) ? 'بكرة ' : K.dshort ? K.dshort(dayOf(ms)) + ' ' : '') + clockOf(ms);

  /** a campaign on its way that sends nothing now: { tone, text, short — for its row } — or null when the next message is seconds away */
  function waitLine(k, ch) {
    const I = CI().state(); if (!I.ready || !k || (k.status !== 'شغالة' && k.status !== 'مجدولة')) return null;
    if (!I.live) return { tone: 'warning', short: 'مستنية: إرسال الحملات مقفول', text: 'مستنية: إرسال الحملات مقفول — الأدمن بيشغّله من صفحة «الحملات».' };
    if (!ch || !ch.campaigns) return { tone: 'warning', short: 'مستنية: الرقم مش عليه «الحملات»', text: 'مستنية: «الحملات» مش متعلّمة على الرقم ده — الأدمن بيفعّلها من صفحة «الحملات».' };
    if (ch.status !== 'connected') return { tone: 'warning', short: 'مستنية: الرقم مش متصل', text: 'مستنية: الرقم مش متصل بواتساب دلوقتي — هتكمّل أول ما يرجع.' };
    if (k.status === 'مجدولة') { const at = Date.parse(k.scheduledAt || ''); return Number.isFinite(at) && at > Date.now() ? { tone: '', text: 'هتبدأ ' + whenOf(at) + '.' } : { tone: '', text: 'بتبدأ دلوقتي — أول رسالة في خلال دقيقة.' }; }
    const now = Date.now(); const h0 = R().hours(now, I.safety);
    if (ch.kind === 'meta') return h0.open ? null : { tone: '', text: 'برّه مواعيد الإرسال — هتكمّل ' + whenOf(now + h0.waitMs) + '.' };
    const f = I.pace[ch.id] || {}; const p = R().pace(f, I.safety, now); if (p.ok) return null;
    const back = whenOf(now + p.waitMs);
    return { hours: { tone: '', text: 'برّه مواعيد الإرسال — هتكمّل ' + back + '.' }, day: { tone: '', text: 'الرقم وصل لحد اليوم (' + f.day + ' رسالة) — هتكمّل ' + back + '.' }, hour: { tone: '', text: 'الرقم وصل لحد الساعة (' + f.hour + ' رسالة) — هتكمّل ' + back + '.' },
      rest: { tone: '', text: 'راحة بين الدفعات — هتكمّل ' + back + '.' }, error: { tone: '', text: 'رسالة ما اتبعتتش — بيستنى شوية قبل اللي بعدها.' } }[p.why] || null;
  }

  // ---- الإعدادات
  // [المفتاح, الاسم, السطر اللي تحته, ثواني؟, بتشتغل والحماية شغّالة بس؟]
  const FIELDS = [
    ['speed', 'send', 'السرعة بين الرسايل', 'الفاصل عشوائي بين الرقمين عشان الإرسال مايبقاش منتظم زي البرامج.', [
      ['gapMin', 'الحد الأدنى للتأخير بين الرسايل (بالثواني)', 'أقل حاجة مسموحة 20 ثانية', true, true],
      ['gapMax', 'الحد الأقصى للتأخير بين الرسايل (بالثواني)', '', true, true],
      ['errorWait', 'التأخير عند حدوث خطأ (بالثواني)', 'انتظار قبل الرسالة اللي بعدها لو رسالة ما اتبعتتش', true, true]]],
    ['rest', 'moon', 'الدفعات والراحات', 'لو أكتر من راحة وقعت مع بعض، الأطول هي اللي بتتحسب.', [
      ['batch', 'حجم الدفعة (عدد الرسايل)', 'عدد الرسايل قبل وقفة الاستراحة', false, true],
      ['batchRest', 'التأخير بعد كل دفعة (بالثواني)', '', true, true],
      ['rest50', 'التأخير بعد 50 رسالة (بالثواني)', '', true, true],
      ['rest100', 'التأخير بعد 100 رسالة (بالثواني)', '', true, true]]],
    ['caps', 'chart', 'الحد الأقصى من الرقم', 'لكل الحملات اللي على نفس الرقم مع بعض.', [
      ['perHour', 'الحد الأقصى للرسايل في الساعة', 'أقصى معدل إرسال خلال 60 دقيقة', false, true],
      ['perDay', 'الحد الأقصى للرسايل في اليوم', 'الباقي بيكمّل تاني يوم لوحده', false, true]]],
  ];
  const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0)).replace(/[^\d]/g, '').slice(0, 6);
  function open(o) {
    const opt = o || {}; const may = admin(); const CS0 = CI().safety(); const T = window.IBSendTime;
    const d = Object.fromEntries(Object.entries(CS0).map(([k, v]) => [k, typeof v === 'number' ? String(v) : v])); const times = { from: {}, to: {} };
    let touched = false; let saving = false; let m = null; const cells = {}; // each field's element, its words beside it and its error line
    const sum = h('div', { class: 'csf-sum', 'data-safe-summary': '', 'aria-live': 'polite' });
    const errs = () => R().errors(d);
    const refresh = () => { // in place: the caret of the field being typed in stays where it is
      const e = errs();
      Object.entries(cells).forEach(([k, c]) => { const n = Number(d[k]); if (c.human) c.human.textContent = d[k] !== '' && Number.isFinite(n) ? (n ? '= ' + R().human(n) : 'من غير') : '';
        const bad = touched ? e[k] : ''; c.box.classList.toggle('err', !!bad); if (bad) c.inp.setAttribute('aria-invalid', 'true'); else c.inp.removeAttribute('aria-invalid'); c.note.className = bad ? 'err-msg' : 'help'; c.note.textContent = bad || c.hint; c.note.hidden = !(bad || c.hint); });
      const ok = !Object.keys(e).length; const days = ok ? R().estimate(200, d, { startMs: Date.now() + R().tomorrow(Date.now(), d), cap: 100000 }) : null;
      sum.replaceChildren(...(ok ? [h('b', null, 'يعني'), h('ul', null, R().describe(d).map((x) => h('li', null, x))), h('p', { class: 't-small' }, 'حملة لـ 200 عميل هتاخد ' + lasts(days) + '.')] : [h('b', null, 'فيه رقم محتاج يتصلّح'), h('p', { class: 't-small' }, Object.values(e)[0])]));
    };
    const field = ([k, label, hint, secs, needsOn]) => {
      const inp = h('input', { id: 'csf-' + k, type: 'text', inputmode: 'numeric', autocomplete: 'off', dir: 'ltr', value: d[k], disabled: !may || (needsOn && !d.on) ? '' : false, 'data-safe': k, 'aria-describedby': 'csf-' + k + '-n' });
      inp.addEventListener('input', () => { const v = digits(inp.value); if (v !== inp.value) inp.value = v; d[k] = v; refresh(); });
      inp.addEventListener('blur', () => { touched = true; refresh(); });
      const human = secs ? h('span', { class: 'csf-human', 'data-safe-human': k }) : null; const box = h('div', { class: 'input' + (inp.disabled ? ' is-disabled' : '') }, inp); const note = h('div', { class: 'help', id: 'csf-' + k + '-n' });
      cells[k] = { inp, human, box, note, hint };
      return h('div', { class: 'field csf-f' }, h('div', { class: 'csf-l' }, h('label', { for: 'csf-' + k }, label), human), box, note);
    };
    const time = (k, label) => (T ? T.field({ id: 'csf-' + k, label, instant: false, modes: false, compact: true, value: { at: d[k] }, draft: times[k], onChange: (v) => { d[k] = v.at || ''; refresh(); } }) : null);
    const sec = (key, icon, title, note, ...kids) => h('section', { class: 'csf-sec', 'data-safe-sec': key }, h('div', { class: 'csf-h' }, Icon(icon, 'sm'), h('div', null, h('h3', { class: 't-h5' }, title), note ? h('p', { class: 't-small' }, note) : null)), h('div', { class: 'csf-grid' }, kids));
    const draw = () => {
      Object.keys(cells).forEach((k) => delete cells[k]);
      const ro = (el) => { if (!may && el) el.querySelectorAll('button,input').forEach((x) => { x.disabled = true; }); return el; };
      m.setBody(h('div', { class: 'csf', 'data-camp-safety': may ? 'edit' : 'view' },
        U.InlineNote({ children: h('span', null, 'الأرقام دي بتقلّل احتمال الحظر بتقدير هادي — مش أرقام رسمية من واتساب. ', h('b', null, 'مفيش إعداد بيمنع الحظر 100% على رقم متربوط بالـ QR'), '؛ الأحسن رقم لوحده للحملات، وناس يعرفونا وكلّمونا قبل كده.') }),
        may ? null : U.InlineNote({ kind: 'warning', children: 'الأدمن بس بيعدّل الأرقام دي — إنت بتشوفها.' }),
        h('div', { class: 'csf-on' }, K.Switch({ id: 'csf-on', label: 'تفعيل حماية منع الحظر', help: 'مقفولة = 20 ثانية بين كل رسالتين من غير راحات ولا حد في الساعة أو اليوم (المواعيد والاستبعاد والإيقاف التلقائي بيفضلوا).', checked: d.on, disabled: !may, onChange: (v) => { d.on = v; draw(); } })),
        FIELDS.map(([key, icon, title, note, list]) => sec(key, icon, title, note, list.map(field))),
        sec('hours', 'clock', 'مواعيد الإرسال', 'بتوقيت القاهرة. برّه المواعيد الحملة بتستنى وبتكمّل لوحدها أول ميعاد.', ro(time('from', 'من')), ro(time('to', 'لحد'))),
        sec('who', 'users', 'مين مايستلمش أي حملة', 'المحظورين واللي مش موافقين على رسايل العروض مستبعدين دايمًا.',
          h('div', { class: 'csf-wide' }, K.Switch({ id: 'csf-complaint', label: 'اللي عنده شكوى مفتوحة', checked: d.complaint, disabled: !may, onChange: (v) => { d.complaint = v; draw(); } })),
          field(['againDays', 'اللي استلم حملة في آخر … يوم', '0 = من غير استبعاد', false, false])),
        sec('stop', 'alert', 'الإيقاف التلقائي', 'الحملة بتقف لوحدها كمان لو ' + R().STREAK + ' رسايل ورا بعض ما اتبعتوش، أو ' + R().MISSES + ' أرقام ورا بعض طلعوا مش على واتساب، أو الرقم اتفصل.',
          field(['stopPct', 'لو اللي كتبوا «إيقاف» واللي ما اتبعتلهمش عدّوا … %', 'بتتحسب بعد أول ' + R().STOP_MIN + ' رسالة', false, false])),
        sum));
      m.setFooter(...(may ? [Button({ type: 'text', label: 'رجّع الأرقام الهادية', attrs: { 'data-safe-reset': '' }, onClick: () => { Object.entries(R().DEFAULTS).forEach(([k, v]) => { d[k] = typeof v === 'number' ? String(v) : v; }); times.from = {}; times.to = {}; touched = false; draw(); } }), h('span', { class: 'grow' }),
        Button({ label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'حفظ الإعدادات', attrs: { 'data-safe-save': '' }, onClick: save })] : [Button({ label: 'إغلاق', onClick: () => m.close() })]));
      refresh();
    };
    async function save() {
      if (saving) return; touched = true; refresh();
      const e = errs(); const first = Object.keys(e)[0]; if (first) { const el = document.getElementById('csf-' + first) || document.getElementById('csf-' + first + '-h'); if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } return; }
      saving = true; const b = m.el.querySelector('[data-safe-save]'); if (b) b.disabled = true;
      const r = await CI().saveSafety(Object.assign({}, d, Object.fromEntries(Object.keys(R().LIMITS).map((k) => [k, Number(d[k])])))); saving = false; if (b) b.disabled = false;
      if (!r.ok) { K.toast(r.reason === 'forbidden' ? 'الأدمن بس بيعدّل إعدادات منع الحظر' : r.reason === 'invalid' ? 'فيه رقم مش صح — راجع الخانات' : 'ما اتحفظتش — جرّب تاني', 'error'); return; }
      m.close(); K.toast('اتحفظت إعدادات منع الحظر — بتمشي على كل الحملات من دلوقتي', 'success'); if (opt.onSaved) opt.onSaved(r.safety);
    }
    m = U.Modal({ title: 'إعدادات منع الحظر', body: [], footer: [] }); m.el.classList.add('wide', 'csf-modal'); draw();
    return m;
  }
  const daysWord = (n) => (n === 1 ? 'يوم' : n === 2 ? 'يومين' : n <= 10 ? n + ' أيام' : n.toLocaleString('en-US') + ' يوم');
  // «حوالي 3 ساعات و20 دقيقة» — or the days when it goes on past the first
  function lasts(e) {
    if (!e || !e.days.length) return '—'; const min = Math.max(1, Math.round(e.seconds / 60)); const five = min > 30 ? Math.round(min / 5) * 5 : min;
    return e.days.length === 1 ? 'حوالي ' + R().human(five * 60) : daysWord(e.days.length) + ' (' + e.days.slice(0, 5).map((n) => n.toLocaleString('en-US')).join(' + ') + (e.days.length > 5 ? ' …' : '') + ')';
  }
  // { n, cap, startMs, sentToday, meta } → how long it takes: the settings on a number by QR; on Meta only the hours are ours (its speed is Meta's)
  const estimateOf = (o) => { const s = CI().safety(); return R().estimate(o.n, o.meta ? Object.assign({}, s, { on: true, batchRest: 0, rest50: 0, rest100: 0, perHour: 200, perDay: 1000, gapMin: 20, gapMax: 20 }) : s, { cap: o.cap, startMs: o.startMs, sentToday: o.sentToday }); };
  function card(o) {
    const s = CI().safety(); const e = o.n ? estimateOf(o) : null;
    return h('section', { class: 'csf-card', 'data-camp-safety-card': '' },
      h('div', { class: 'csf-card-h' }, h('span', { class: 'csf-badge' + (s.on ? '' : ' off') }, Icon(s.on ? 'lock' : 'alert', 'sm')), h('div', { class: 'grow' }, h('b', null, o.meta ? 'الرقم ده على Meta' : s.on ? 'حماية الرقم شغّالة' : 'حماية الرقم مقفولة'), h('div', { class: 't-small' }, 'نفس الإعدادات بتمشي على كل الحملات')), Button({ size: 'sm', icon: 'sliders', label: 'إعدادات منع الحظر', attrs: { 'data-safe-open': '' }, onClick: () => open({ onSaved: o.onSaved }) })),
      h('ul', { class: 'csf-lines' }, (o.meta ? ['Meta بتحدد سرعة وحدود الرقم بنفسها', R().describe(s).slice(-1)[0]] : R().describe(s)).map((x) => h('li', null, x))),
      e ? h('div', { class: 'csf-est', 'data-camp-estimate': String(e.days.length) }, Icon('clock', 'sm'), h('span', null, 'هتاخد ' + lasts(e))) : null);
  }
  window.IBCampSafetyUI = { open, card, estimateOf, waitLine, lasts, whenOf, daysWord, SKIP_MANY, SKIP_ONE, failWord };
})();
