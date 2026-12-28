/* Ibtekr — «الإعدادات › التنبيهات» in the notifications' new structure (Safwat 24 Nov — docs/superpowers/plans/2026-11-24-notifications.md,
   0157). Not a block: block 17 calls IBNotifSettings.render(redraw) when the tree is there. The admin builds what the bell shows, as it
   shows it — the main sections (the bell's groups), the sub-sections under them (the bell's filters), and under each sub-section its
   alerts: the element › type › state from the catalogue (IBNotifCatalog), the send time and its repeat, the visibility, the channels
   (the bell only for now), the recipients (the system's roles) and the message. Every write goes through IBSettings (admin RPCs). */
(function () {
  'use strict';
  const U = () => window.IBUI; const K = () => window.IBKit; const ST = () => window.IBSettings; const C = () => window.IBNotifCatalog;
  const h = (...a) => U().h(...a);
  // the main sections as tabs, one shown at a time (Safwat 24 Nov — «في تابس اسهل من تحت بعضها»); `tab` = the open one, `want` = a new
  // main section's name to open once it is read back
  // `view` (Safwat 3 Dec): «تفاصيل التنبيهات» (the tree and its alerts) or «واجهة التنبيهات» (the bell's order); `face` = the main section
  // whose sub-sections the face shows; `kb` = the row whose six dots a key was pressed on (its save gives them the focus back); `quiet` /
  // `wa` = what is typed / picked in «عام» and not saved yet, `gen` = the default numbers' box on the screen and when they were read last
  const state = { tab: null, want: null, view: 'details', face: null, kb: null, quiet: null, wa: null, gen: { el: null, at: 0 } };
  const say = (r, ok) => { const k = K(); if (r && r.ok) { if (ok) k.toast(ok); } else k.toast((r && r.message) || 'ماتحفظش — جرّب تاني', 'error'); };
  const t12 = (hhmm) => (K() && K().t12 ? K().t12(hhmm) : hhmm);
  // the send time (Safwat 1 Dec [#13] — the dec1 plan's phase 3): «لحظي» or «في ميعاد» — one component (IBSendTime) wherever a time is picked
  const SEND = () => window.IBSendTime;
  const isNow = (r) => { const c = C(); return c.isInstant ? c.isInstant(r) : false; };
  // the card's time (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-alert-timing.md): «لحظي · التكرار» · «9:00 ص · التكرار» · «9:00 ص · يوم
  // 1، 15 كل شهر» (the days are its repeat)
  const whenOf = (r) => { const c = C(); return c.whenOf ? c.whenOf(r) : isNow(r) ? 'now' : 'time'; };
  const whenText = (r) => { const w = whenOf(r); return w === 'day' ? t12(r.at) + ' · يوم ' + (r.days || []).join('، ') + ' كل شهر' : (w === 'now' ? 'لحظي' : t12(r.at)) + ' · ' + repeatText(r); };
  // Safwat 20 Dec (docs/superpowers/plans/2026-12-20-instant-alerts.md): «أوردر جديد» and a request waiting for an approval poke the
  // engine the moment they happen (0276) — every other instant alert is still the round's, so the help says both plainly
  const NOW_HELP = 'بيظهر في الجرس أول ما الحاجة تحصل — الأوردر الجديد وطلب الموافقة في ثانيتهم، وأي حاجة تانية في أقرب لفّة للمحرك (كل 15 دقيقة، في أي ساعة). الإيميل والواتساب بيستنوا لآخر وقت الهدوء.';
  // who in the roles (Safwat 3 Dec — «خليني اختار المستوي مدير او موظف او الكل»): IBNotifCatalog.reaches
  const AUD_HELP = { all: 'كل أعضاء الأدوار دي — المديرين والموظفين والمشاهدين.',
    manager: 'المديرين بس — اللي مستواهم «مدير» في دورهم الأساسي. والإدارة بيوصلها دايمًا لو هي في المستلم.',
    employee: 'الموظفين بس — اللي مستواهم «موظف» في دورهم الأساسي، أو الدور ده إضافي عندهم. والإدارة بيوصلها دايمًا لو هي في المستلم.' };
  const AUD_TAG = { manager: 'للمديرين بس', employee: 'للموظفين بس' };
  const roleList = () => { const s = ST(); const r = s && s.roles ? s.roles() : []; return (Array.isArray(r) ? r : []).filter((x) => !x.hidden).map((x) => ({ id: x.id, name: x.name || x.id })); };
  const roleName = (id) => (roleList().find((r) => r.id === id) || { name: id }).name;
  const lists = () => (ST() && ST().notifLists ? ST().notifLists() : {});
  const showText = (r) => { const c = C(); const s = (c.SHOWS.find(([k]) => k === r.show) || [, ''])[1]; return r.show === 'fixed' ? s + ' · ' + (r.hours >= 168 ? 'أسبوع' : r.hours + ' ساعة') : r.hours ? s + ' · بعد ' + r.hours + ' ساعات' : s; };
  const repeatText = (r) => { const c = C(); const s = c.repeatLabel ? c.repeatLabel(r.repeat) : (c.REPEATS.find(([k]) => k === r.repeat) || [, ''])[1]; return r.repeat === 'days' ? s + ' (' + (r.days || []).join('، ') + ')' : s; };
  const pathOne = (r) => { const c = C(); const e = c.el(r.element); const t = c.typeOf(r.element, r.type); const s = c.stateOf(r.element, r.type, r.state, lists());
    return [e ? e.label : r.element, t ? t.label : r.type, s ? s.label : r.state].join(' › ') + (r.sub ? ' · ' + r.sub : ''); };
  // with its extra elements (0162): each on its own after «+»
  const pathText = (r) => [pathOne(r)].concat((Array.isArray(r.conds) ? r.conds : []).map(pathOne)).join(' + ');
  // «الذكاء الاصطناعي» (Safwat 1 Dec — his drawing, docs/superpowers/plans/2026-12-02-ai-alerts.md): the assistant an alert comes from —
  // «معلومات» each state its assistant's by his role, «تحديث» the general manager's; his name as the assistants' page says it
  const ownerOf = (x) => { const c = C(); return c && c.ownerOf ? c.ownerOf(x.element, x.type, x.state) : null; };
  const ownerRow = (id) => { const M = window.IBMarketing; return M && M.agentOf ? M.agentOf(id) : null; };
  const ownerName = (id) => { const a = ownerRow(id); const c = C(); return (a && a.name) || (c && c.ownerName ? c.ownerName(id) : '') || id; };

  // the WhatsApp numbers of a kind that carry alerts (0283 — one set to «رد آلي بس» carries none) and its default among them («رقم التنبيه
  // الافتراضي» in «عام» — Safwat 22 Dec, docs/superpowers/plans/2026-12-22-alert-wa-number.md): the engine asks the same (wa-numbers.js)
  const numsNow = () => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; return t && Array.isArray(t.nums) ? t.nums : []; };
  const carries = (n) => n.uses !== 'auto' && n.uses !== 'none'; // «رد آلي بس» (0283) and «حملات بس» (0285) carry no alert
  const alertNums = (aud) => numsNow().filter((n) => n.audience === aud && carries(n));
  const defNum = (aud) => { const id = ST() && ST().waDefaults ? ST().waDefaults()[aud] : ''; return (id && alertNums(aud).find((n) => n.id === id)) || null; };
  const numName = (n) => n.name || n.id;

  // ---------- the section names (add / rename)
  function nameForm(title, value, onSave) {
    let v = value || ''; let err = '';
    const field = () => U().TextInput({ id: 'ns-name', label: 'الاسم', required: true, value: v, maxlength: 40, error: err, onInput: (x) => { v = x; } });
    let box = h('div', null, field());
    const m = U().Modal({ title, body: [box], footer: [U().Button({ label: 'إلغاء', onClick: () => m.close() }), U().Button({ type: 'primary', label: 'حفظ', onClick: async () => {
      const n = String(v || '').trim(); if (!n || n.length > 40 || /[<>]/.test(n)) { err = 'اكتب اسم لحد 40 حرف من غير < >'; box.replaceChildren(field()); return; }
      const r = await onSave(n); if (r && r.ok) m.close(); else { err = (r && r.message) || 'ماتحفظش'; box.replaceChildren(field()); } } })] });
    return m;
  }

  // the icons an alert can take as its own (0179): the kit's, a word each for the screen reader
  const RULE_ICONS = [['bell', 'جرس'], ['alert', 'تحذير'], ['clock', 'ساعة'], ['calendar', 'تقويم'], ['package', 'أوردر'], ['box', 'صندوق'], ['truck', 'شحن'],
    ['stock', 'مخزن'], ['tag', 'منتج'], ['users', 'فريق'], ['briefcase', 'شغل'], ['wallet', 'فلوس'], ['chart', 'أرقام'], ['ticket', 'طلب'], ['msg', 'رسالة'],
    ['headset', 'خدمة العملاء'], ['mail', 'إيميل'], ['whatsapp', 'واتساب'], ['megaphone', 'إعلان'], ['star', 'تقييم'], ['sparkle', 'ذكاء اصطناعي'], ['zap', 'سريع'],
    ['checkCircle', 'تمام'], ['gear', 'إعدادات']];
  // an icon of the admin's own (0186 — Safwat 30 Nov «ضيف امكانية اني اقدر ارفع ايقونة من عندي»): PNG / JPG / WebP up to 2 MB, drawn here to
  // 64×64 (the middle square) and kept on the rule as a data: URI of 20 000 characters at most (PNG, else WebP, else JPEG) — no SVG, no link
  const ICON_IMG_MAX = 20000;
  function iconFrom(file) {
    return new Promise((resolve) => {
      if (!file) { resolve({ error: '' }); return; }
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { resolve({ error: 'الأيقونة لازم تبقى صورة PNG أو JPG أو WebP' }); return; }
      if (file.size > 2 * 1024 * 1024) { resolve({ error: 'الصورة أكبر من 2 ميجا' }); return; }
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const g = cv.getContext('2d');
          const side = Math.min(img.naturalWidth, img.naturalHeight); const sx = (img.naturalWidth - side) / 2; const sy = (img.naturalHeight - side) / 2;
          g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, side, side, 0, 0, 64, 64);
          const fits = (d) => typeof d === 'string' && /^data:image\/(png|webp|jpeg);base64,/.test(d) && d.length <= ICON_IMG_MAX;
          const out = [cv.toDataURL('image/png'), cv.toDataURL('image/webp', 0.9), cv.toDataURL('image/jpeg', 0.85)].find(fits);
          resolve(out ? { data: out } : { error: 'الصورة تفاصيلها كتير — جرّب أيقونة أبسط' });
        } catch (e) { resolve({ error: 'ماقدرتش أقرا الصورة دي' }); } finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ error: 'ماقدرتش أقرا الصورة دي' }); };
      img.src = url;
    });
  }

  // ---------- the alert's form (Safwat's drawing «إضافة تنبيه»)
  // the assistants' alerts live in the assistants' main section only (Safwat 25 Nov — «كل تنبيهات المساعدين بتيجي جوه المساعدين بس»):
  // there the element is «الذكاء الاصطناعي» and nothing else; anywhere else every element but it (a rule saved before keeps its own)
  const AGENTS_MAIN = /مساعد/;
  // … by its name, or by a rule saved on the assistants' element in it (one that only reads as theirs until 0197 moves it — `was` —
  // does not make «السيستم» an assistants' section)
  const isAgentsMain = (m) => !!m && (AGENTS_MAIN.test(m.name || '') || m.subs.some((x) => x.rules.some((r) => r.element === 'ai' && !(Array.isArray(r.was) && r.was[0] !== 'ai'))));
  const mainOfSub = (sub) => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; return t ? t.mains.find((m) => m.subs.some((x) => x.id === sub.id)) || null : null; };
  function elementsFor(sub, keep) {
    const c = C(); const agents = isAgentsMain(mainOfSub(sub));
    return c.alertElements().filter((e) => (agents ? e.id === 'ai' : e.id !== 'ai') || (keep && e.id === keep)).map((e) => ({ value: e.id, label: e.label })); // a report's own element («العملاء») is not an alert's
  }
  // `o.pre` (the developer's chat — docs/superpowers/plans/2026-11-29-settings-chat.md): a new rule with its element › type › state and its
  // name said in the chat's steps — the time, the visibility, the recipients and the template are this popup's, as by hand
  function ruleForm(sub, rule, redraw, o) {
    const c = C(); const L = lists(); const pre = !rule && o && o.pre ? o.pre : null;
    const f = Object.assign({ section_id: sub.id, name: '', element: '', type: '', state: '', sub: null, param: null, at: '09:00', instant: false, repeat: '24h', days: [], show: 'until_state', hours: 0, roles: [], channels: ['bell'], template: '', active: true, mode: 'single', conds: [], level: null, icon: null, icon_img: null, audience: 'all', makers: false, maker_tpl: '', customer_tpl: '', customer_min: null, customer_tpl_low: '', customer_tiers: null, wa_number: '', users: [], scope: 'own', wa_tpl: '', empty: 'line' }, rule ? JSON.parse(JSON.stringify(rule)) : {});
    if (f.wa_number == null) f.wa_number = '';
    // what is typed in «في ميعاد» stays between the form's redraws, right or wrong; `atErr` = what is wrong with it (the save waits)
    const tdraft = {}; let atErr = null;
    if (pre && elementsFor(sub).some((x) => x.value === pre.element) && c.typeOf(pre.element, pre.type) && c.stateOf(pre.element, pre.type, pre.state, L)) {
      Object.assign(f, { element: pre.element, type: pre.type, state: pre.state }); const s0 = c.stateOf(f.element, f.type, f.state, L);
      f.name = String(pre.name || '').trim().slice(0, 80) || (s0 ? s0.label : ''); f.param = s0 && s0.param ? s0.param.def : null;
    }
    if (!Array.isArray(f.conds)) f.conds = [];
    // a new rule takes its level's «تفاصيل الظهور» (the bell's redesign decision 1) — with all its elements (decision 8: the highest)
    // the level: the admin's pick (`f.level` — Safwat 24 Nov «المستخدم يقدر يختار»), else the state's own (with all its elements: the highest)
    const levelNow = () => (c.levelOfAll ? c.levelOfAll(f) : c.levelOf(f));
    const reShow = () => { if (!rule && c.showOf) Object.assign(f, c.showOf(levelNow(), c.kindOf(f))); };
    if (pre && f.state) reShow();
    // an extra element (Safwat 24 Nov — «إمكانية لإضافة أكتر من عنصر في التنبيه الواحد»): the same three lists, × takes it off
    const condRow = (x, i) => {
      // (an old type stays for the element that is saved on it)
      const ts = c.alertTypes(x.element, x.type); const ss = x.element && x.type ? c.statesOf(x.element, x.type, L) : []; const s2 = c.stateOf(x.element, x.type, x.state, L); const n = i + 2;
      return h('div', { class: 'nr-cond', 'data-nr-cond': String(i) },
        h('div', { class: 'nr-cond-h' }, h('span', { class: 'nr-cond-n' }, 'العنصر ' + n), h('button', { type: 'button', class: 'nr-cond-x', 'aria-label': 'شيل العنصر ' + n, title: 'شيل العنصر ' + n, 'data-nr-cond-x': String(i), onClick: () => { f.conds.splice(i, 1); reShow(); draw(); } }, '×')),
        h('div', { class: 'row cols3' },
          U().Select({ id: 'nr-el-' + n, label: 'العنصر', required: true, value: x.element || null, options: elementsFor(sub, x.element), onChange: (v) => { Object.assign(x, { element: v, type: '', state: '', sub: null, param: null }); draw(); } }),
          U().Select({ id: 'nr-type-' + n, label: 'نوع التنبيه', required: true, disabled: !x.element, value: x.type || null, options: ts.map((t) => ({ value: t.id, label: t.label })), onChange: (v) => { Object.assign(x, { type: v, state: '', sub: null, param: null }); draw(); } }),
          U().Select({ id: 'nr-state-' + n, label: 'الوضع', required: true, disabled: !x.type, value: x.state || null, options: ss.map((t) => ({ value: t.id, label: t.label })), onChange: (v) => { x.state = v; const s3 = c.stateOf(x.element, x.type, v, L); x.param = s3 && s3.param ? s3.param.def : null; reShow(); draw(); } })),
        s2 && s2.param ? U().TextInput({ id: 'nr-param-' + n, label: s2.param.label, inputmode: 'numeric', dir: 'ltr', value: x.param == null ? String(s2.param.def) : String(x.param), onInput: (v) => { x.param = v === '' ? null : Number(String(v).replace(/[^\d.]/g, '')); } }) : null);
    };
    // «تقرير» mode's own recipients and shape (0320 — package report-01): «لكل عضو» the people it names, «لكل دور» the role's whole
    // scope for every member of it, what a week with nothing says, and the rule's own WhatsApp template.
    const memList = () => { const D = window.IBDirectory; const list = D && D.members ? D.members() : [];
      return (Array.isArray(list) ? list : []).map((m) => ({ id: String((m && (m.uid || m.id)) || ''), name: String((m && m.name) || '') })).filter((m) => m.id).slice(0, 60); };
    const reportWho = () => {
      const users = Array.isArray(f.users) ? f.users : (f.users = []);
      const scope = f.scope === 'role' ? 'role' : 'own';
      return [
        h('div', { class: 'nr-fld', 'data-nr-scope': scope },
          h('span', { class: 't-label' }, 'التقرير لمين؟'),
          h('div', { class: 'nr-opts', role: 'radiogroup', 'aria-label': 'نطاق التقرير' },
            [['own', 'كل واحد يشوف شغله'], ['role', 'الدور كله يشوف نفس الحاجة']].map(([k, l]) => h('button', { type: 'button', role: 'radio',
              class: 'nr-lv-opt' + (scope === k ? ' on' : ''), 'aria-checked': String(scope === k), 'data-nr-scope-pick': k,
              onClick: () => { f.scope = k; draw(); } }, h('b', null, l)))),
          h('p', { class: 't-small help', style: 'margin:0' }, '«كل واحد» بياخد اللي يشوفه هو بس. «الدور كله» بياخد نفس المحتوى لكل اللي في الدور — إلا اللي صلاحيته على الصفحة جزئية (P): بياخد اللي يخصه هو بس.')),
        h('div', { class: 'nr-fld', 'data-nr-users': '' },
          h('span', { class: 't-label' }, 'أعضاء بعينهم (اختياري)'),
          h('div', { class: 'nr-checks nr-role-grid' }, memList().map((m) => K().Checkbox({ label: m.name, checked: users.includes(m.id),
            onChange: (v) => { const set = new Set(users); if (v) set.add(m.id); else set.delete(m.id); f.users = [...set]; } }))),
          // 27 Dec review: a member named when the rule was saved and deactivated after it kept every save failing ('invalid: users')
          // with no box to take him out — he shows here, with his own «شيله»
          ...(() => { const known = new Set(memList().map((m) => m.id));
            return users.filter((u) => !known.has(String(u))).map((u) => h('div', { class: 'nr-gone-user', 'data-nr-user-gone': String(u), style: 'display:flex;gap:8px;align-items:center;margin:4px 0' },
              h('span', { class: 't-small err-msg' }, 'عضو مش نشط (' + String(u).slice(0, 8) + ')'),
              h('button', { type: 'button', class: 'btn btn-sm', 'data-nr-user-drop': String(u),
                onClick: () => { f.users = users.filter((x) => String(x) !== String(u)); draw(); } }, 'شيله'))); })(),
          h('p', { class: 't-small help', style: 'margin:0' }, 'لو اخترت حد هنا، التقرير بيوصله هو (والإدارة) — والأدوار اللي تحت مش بتتحسب معاه.')),
        h('div', { 'data-nr-empty': (f.empty || 'line') }, K().Checkbox({ label: 'لو مفيش حاجة، ابعت سطر «مفيش جديد»', checked: (f.empty || 'line') === 'line',
          onChange: (v) => { f.empty = v ? 'line' : 'silent'; } })),
        h('div', { 'data-nr-wa-tpl': '' }, U().TextInput({ id: 'nr-wa-tpl', label: 'قالب واتساب للتقرير (اختياري)', value: f.wa_tpl || '', dir: 'ltr',
          help: 'اسم قالب معتمد في WhatsApp Manager — فاضي = القالب العام من «التنبيهات › عام»',
          onInput: (v) => { const t = String(v || '').trim().toLowerCase(); f.wa_tpl = /^[a-z0-9_]{1,120}$/.test(t) ? t : ''; } })),
      ];
    };
    let err = ''; const body = h('div', { class: 'nr-form', 'data-nr-form': '' });
    // without a report's own data type («الحسابات › مبيعات»); a type of the first division his drawing does not hold (`old` — Safwat 1 Dec)
    // only for the rule saved on it
    const types = () => c.alertTypes(f.element, rule && rule.element === f.element ? rule.type : null);
    // «الذكاء الاصطناعي»: the assistant the alert comes from (his drawing — «معلومات» by each assistant's role, «تحديث» through the general manager)
    const ownerLine = (x) => { const id = ownerOf(x); if (!id) return null; const a = ownerRow(id);
      return h('p', { class: 'nr-owner', 'data-nr-owner': id }, U().Icon((a && a.icon) || 'sparkle', 'sm'), h('span', null, 'التنبيه ده بييجي من «' + ownerName(id) + '» — علامته في الجرس، وشاته من بوب أب التنبيه.')); };
    const states = () => (f.element && f.type ? c.statesOf(f.element, f.type, L) : []);
    const curState = () => c.stateOf(f.element, f.type, f.state, L);
    // the form (Safwat 3 Dec — «عيد تصميم بواباب اضافة تنبيه بشكل منظم و احترافي», docs/superpowers/plans/2026-12-03-alert-form.md): the
    // sections one under the other, each a numbered card — its icon and title, the line that says what it is for under them, then its
    // fields (two side by side from 768px, one under the other on a phone; no field label repeats its section's title); beside them from
    // 1100px a side that stays in sight while the sections scroll — the alert as the bell will show it, and a summary of every choice with
    // how it is sent — under the sections on a phone. The ids and data-* the page, the teacher and the tests read stay as they were.
    let step = 0;
    const sec = (key, icon, title, note, ...kids) => { step++; const tid = 'nr-sec-' + key;
      return h('section', { class: 'nr-sec', 'data-nr-sec': key, 'aria-labelledby': tid },
        h('div', { class: 'nr-sec-h' }, h('span', { class: 'nr-step', 'aria-hidden': 'true' }, String(step)),
          h('div', { class: 'nr-sec-t' }, h('span', { class: 'nr-sec-tt' }, icon ? U().Icon(icon, 'sm') : null, h('b', { id: tid }, title)),
            note ? h('span', { class: 'nr-sec-note' }, note) : null)),
        h('div', { class: 'nr-sec-b' }, ...kids)); };
    const LV_TEXT = { critical: 'أول حاجة في الجرس', important: 'بعد الحرج', normal: 'بعد المهم', info: 'آخر حاجة — بيختفي بعد يوم بالكتير' };
    // «وقت الإرسال» picked: «لحظي» / «ميعاد محدد» leave the days of the month (their repeat back to «كل 24 ساعة»), «ميعاد ويوم محدد» is
    // the repeat «days» with its days (1–29 kept)
    const setWhen = (v) => {
      if (v === 'day') { f.instant = false; f.repeat = 'days'; f.days = (Array.isArray(f.days) ? f.days : []).filter((d) => Number.isInteger(d) && d >= 1 && d <= (c.DAY_MAX || 29)); }
      else { f.instant = v === 'now'; if (f.repeat === 'days') f.repeat = '24h'; }
      draw(); const b = body.querySelector('#nr-when'); if (b) b.focus();
    };
    // the card in the side follows what is typed (the name, the template) without drawing the form again — the field keeps its caret
    const livePrev = () => { const pv = body.querySelector('[data-nr-card-prev]'); const st = curState(); if (pv && window.IBNtfCard) pv.replaceWith(window.IBNtfCard.preview(f, st ? st.label : ''));
      const d = body.querySelector('[data-nr-tpl-default]'); if (d && (f.template || '').trim()) d.remove(); };
    // the maker's message as it will reach him (Safwat 3 Dec — «المبتكرين» في المستلم): a sample maker, his variables only
    const mkPrev = () => { const p = body.querySelector('[data-nr-maker-prev] .nr-mprev-t'); const st = curState(); if (p) p.textContent = c.makerSample(f, st ? st.label : '');
      const d = body.querySelector('[data-nr-mtpl-default]'); if (d && (f.maker_tpl || '').trim()) d.remove(); };
    // «العملاء» (0217 — Safwat 3 Dec, docs/superpowers/plans/2026-12-05-customer-alerts.md): the order's own customer gets his message — no
    // role, no bell, «فردي» with one element; the form shows his channels, his message and how it reaches him instead of the team's parts
    const cuEl = () => f.element === 'customers';
    // «أوردر جديد» (Safwat 15 Dec — «لو قيمة الاوردر اعلي او تساوي 2000 رسالة و اقل من 2000 رسالة تانية»): a value limit (ج.م, the order's
    // products without shipping — 2000 to start) and a second message under it; the side shows both
    const split = () => !!(c.customerSplit && c.customerSplit(f));
    // the value tiers (Safwat 20 Dec — «المستخدم يقدر يضيف قيم مختلفة برسايل مختلفة»; 2026-12-20-order-value-tiers.md): chained on their
    // own — the first from 0, every tier's top is the next one's start, the last «فيما فوق»; none saved = one message for every order
    const tiers = () => (Array.isArray(f.customer_tiers) ? f.customer_tiers : []);
    const tierNum = (t) => { const n = Number(t && t.to); return t && t.to != null && t.to !== '' && Number.isFinite(n) ? n : null; };
    const tierFrom = (i) => (i === 0 ? 0 : tierNum(tiers()[i - 1]));
    const tierWord = (i) => { const from = tierFrom(i); const to = tierNum(tiers()[i]); const n0 = (x) => K().n0(x);
      if (to == null) return from == null ? 'الباقي' : 'من ' + n0(from) + ' ج.م فيما فوق';
      if (from == null || from === 0) return 'أقل من ' + n0(to) + ' ج.م';
      return 'من ' + n0(from) + ' لحد أقل من ' + n0(to) + ' ج.م'; };
    // a sample order inside the tier: just under its top, else just over its start
    const tierVal = (i) => { const from = tierFrom(i); const to = tierNum(tiers()[i]);
      return to != null ? Math.max(0, to - 1) : (from == null ? 1250 : from + 500); };
    const cuSampleOf = (i) => { const st = curState(); return c.customerSample ? c.customerSample(f, st ? st.label : '', i == null ? undefined : tierVal(i)) : ''; };
    const tiersWord = () => (!split() ? '' : tiers().length ? tiers().length + ' شرايح' : 'رسالة واحدة لكل الأوردرات');
    const cuPrev = () => {
      const set = (sel, v) => body.querySelectorAll(sel).forEach((x) => { x.textContent = v; });
      set('[data-nr-sum="tiers"] dd', tiersWord() || 'لسه');
      body.querySelectorAll('[data-nr-tier-w]').forEach((x) => { x.textContent = tierWord(Number(x.getAttribute('data-nr-tier-w'))); });
      const t = cuSampleOf(tiers().length ? 0 : null);
      body.querySelectorAll('[data-nr-customer-prev] .nr-mprev-t, [data-nr-side-cu] .nr-mprev-t').forEach((p) => { p.textContent = t; });
      body.querySelectorAll('[data-nr-side-tier]').forEach((x) => { const i = Number(x.getAttribute('data-nr-side-tier'));
        const h1 = x.querySelector('[data-nr-side-tier-w]'); if (h1) h1.textContent = tierWord(i);
        const p1 = x.querySelector('.nr-mprev-t'); if (p1) p1.textContent = cuSampleOf(i); });
      const d = body.querySelector('[data-nr-ctpl-default]'); if (d && (f.customer_tpl || '').trim()) d.remove(); };
    // the boxes a variable or the AI writes in: «نص التنبيه» (500), «رسالة المبتكر» and «رسالة العميل» (600 each) — and a tier's own message (boxDef)
    const BOX = { team: { sel: '#nr-tpl', key: 'template', name: 'نص التنبيه', max: () => 500, prev: () => livePrev() },
      maker: { sel: '#nr-mtpl', key: 'maker_tpl', name: 'رسالة المبتكر', max: () => c.MAKER_MSG_MAX || 600, prev: () => mkPrev() },
      customer: { sel: '#nr-ctpl', key: 'customer_tpl', name: 'رسالة العميل', max: () => c.CUSTOMER_MSG_MAX || 4000, prev: () => cuPrev() } };
    const boxOf = (which) => (which === true || which === 'maker' ? 'maker' : which === 'customer' || /^tier:\d+$/.test(String(which)) ? which : 'team');
    // the box a key names — the four above, or a tier's message (its text lives on the tier itself, not on a field of the rule)
    const boxDef = (k) => { const m = /^tier:(\d+)$/.exec(String(k || '')); if (!m) { const b = BOX[k] || BOX.team;
        return Object.assign({ get: () => String(f[b.key] == null ? '' : f[b.key]), set: (v) => { f[b.key] = v; } }, b); }
      const i = Number(m[1]);
      return { sel: '#nr-ctier-' + i, key: null, name: 'رسالة الشريحة ' + (i + 1), max: () => c.CUSTOMER_MSG_MAX || 4000, prev: () => cuPrev(),
        get: () => { const t = tiers()[i]; return String(t && t.tpl != null ? t.tpl : ''); }, set: (v) => { const t = tiers()[i]; if (t) t.tpl = v; } }; };
    // a variable put where the caret is in its box (the chips under it) — the box's letters kept
    const putVar = (x, which) => { const b = boxDef(boxOf(which)); const ta = body.querySelector(b.sel); if (!ta) return; const v = '{' + x + '}'; const max = b.max();
      const s = ta.selectionStart == null ? ta.value.length : ta.selectionStart; const e = ta.selectionEnd == null ? s : ta.selectionEnd;
      if (ta.value.length - (e - s) + v.length > max) { K().toast(b.name + ' وصل لآخره (' + max + ' حرف)', 'error'); return; }
      ta.focus(); ta.setRangeText(v, s, e, 'end'); b.set(ta.value); b.prev(); };
    // «اكتب بالذكاء الاصطناعي» (Safwat 3 Dec — «حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي»; 2026-12-03-alert-ai-text.md): the
    // instructions popup first (IBAIAsk), then ai-content «alert» writes the box from the rule — a draft in it is rewritten, an empty one
    // written from scratch — in the rule's own variables (the maker's message: his only). It fills the box; «حفظ» is the admin's
    let aiBusy = null;
    // the system's variables (Safwat 3 Dec — «يقترحه وأوافق», 2026-12-05-alert-vars.md): the ones the admin added (settings «notif_vars»)
    // show under «نص التنبيه» like the card's; `needs` = what the AI asked for its text (a system variable to add, data with no variable)
    const on = () => (ST() && ST().notifVarsOn ? ST().notifVarsOn() : []);
    let needs = [];
    const AI_WHY = { forbidden: 'الأدمن بس', ai_cap: 'وصلتوا لسقف الذكاء الاصطناعي الشهري — زوّده من «الإعدادات › الذكاء الاصطناعي»',
      not_configured: 'الذكاء الاصطناعي مش مربوط — اربطه من «الإعدادات › الربط بالمنصات»', busy: 'طلبات كتير ورا بعض — استنى دقيقة وجرّب تاني',
      invalid: 'اختار العنصر والنوع والوضع صح الأول', empty: 'الذكاء الاصطناعي مارجّعش نص — جرّب تاني أو اكتب تعليمات أوضح' };
    const AI_HINT = { team: 'مثال: اسم العميل في الأول والتأخير في سطر لوحده', maker: 'مثال: خليها ودودة وقصيرة واذكر أرقام أوردراته', customer: 'مثال: رسالة قصيرة ودودة بحالة أوردره ورقم التتبع' };
    const aiWrite = async (which) => {
      const k = boxOf(which); const b = boxDef(k); const target = k === 'team' || k === 'maker' ? k : 'customer';
      if (aiBusy || !window.IBAI || !window.IBAI.alertText || !window.IBAIAsk) return;
      if (!f.element || !f.type || !f.state) { K().toast('اختار العنصر والنوع والوضع الأول', 'error'); return; }
      const draft = b.get().trim();
      const a = await window.IBAIAsk({ title: b.name + ' بالذكاء الاصطناعي',
        intro: draft ? 'نسخة أوضح من الكلام اللي في الخانة بنفس المتغيرات — وبتراجعها قبل «حفظ».' : 'نص من الأول من اسم التنبيه ووضعه بمتغيراته — وبتراجعه قبل «حفظ».',
        placeholder: AI_HINT[target] });
      if (!a || !body.isConnected) return;
      aiBusy = k; draw();
      const ti = /^tier:(\d+)$/.exec(k); // the tier's own range — the writer knows who reads this one
      const r = await window.IBAI.alertText({ target, rule: { name: f.name, element: f.element, type: f.type, state: f.state, mode: f.mode, conds: f.conds },
        draft, notes: a.notes, tier: ti ? tierWord(Number(ti[1])) : '' });
      aiBusy = null; if (!body.isConnected) return; // the form was closed meanwhile — nothing to fill
      if (!r.ok) { draw(); K().toast(AI_WHY[r.reason] || 'حصلت مشكلة — جرّب تاني', 'error'); return; }
      b.set(r.text.slice(0, b.max())); if (k === 'team') needs = Array.isArray(r.needs) ? r.needs.slice() : [];
      draw(); K().toast(k === 'team' && needs.length ? 'اتكتب بالذكاء الاصطناعي — محتاج موافقتك على متغيرات تحت الخانة' : 'اتكتب بالذكاء الاصطناعي — راجعه ودوس «حفظ»', 'success');
      const ta = body.querySelector(b.sel); if (ta) ta.focus();
    };
    // a variable added to the system (the whole team's alerts that fit it); `put` = where the caret was in «نص التنبيه» (the menu), or at
    // the text's end (an ask the text does not hold yet)
    const addVars = async (keys, put) => {
      const ta0 = body.querySelector('#nr-tpl'); const at = ta0 ? [ta0.selectionStart, ta0.selectionEnd] : null;
      const r = await ST().notifVarsAdd(keys); if (!body.isConnected) return;
      if (!r.ok) { K().toast(r.message || 'ماتضافش — جرّب تاني', 'error'); return; }
      needs = needs.filter((n) => !keys.includes(n.key));
      if (put === 'end') { const v = '{' + keys[0] + '}'; const t = String(f.template || '').trim(); const next = t ? t + ' · ' + v : v; if (next.length <= 500) f.template = next; }
      draw();
      if (put === 'caret') { const ta = body.querySelector('#nr-tpl'); if (ta && at && at[0] != null) { try { ta.setSelectionRange(at[0], at[1]); } catch (e) { /* the caret stays at the end */ } } putVar(keys[0]); }
      K().toast('{' + keys[0] + '} اتضاف للسيستم — بقى ظاهر في كل التنبيهات اللي بيصلح لها', 'success');
    };
    // a variable taken out of the text (an ask the admin said no to): a part left with its words only (its label — «الإجمالي:») goes with
    // it, a part with another variable keeps that one; the parts' separators tidy
    const dropVar = (key) => {
      const v = '{' + key + '}'; const hasVar = (p) => /\{[^{}\n]{1,40}\}/.test(p);
      const part = (p) => { if (!p.includes(v)) return p; const rest = p.split(v).join('').replace(/\s+/g, ' ').trim(); return hasVar(rest) ? rest : ''; };
      f.template = String(f.template || '').split('\n').map((L) => L.split(' · ').map(part).filter((p) => p.trim()).join(' · ')).filter((L) => L.trim()).join('\n');
      needs = needs.filter((n) => n.key !== key); draw();
    };
    // data no variable holds: a request to «البرمجة» (the team's current name — else «الإدارة»), its title and line filled, over the form
    const askDev = (n) => {
      const App = window.IbtekrApp; if (!App || !App.newTicket) { K().toast('مش قادر أفتح الطلب دلوقتي', 'error'); return; }
      const T = window.IBTickets; const team = (T && T.rolesOf ? T.rolesOf('developer')[0] : '') || (window.IbtekrTickets && window.IbtekrTickets.ADMIN_ROLE) || '';
      const description = ['التنبيه «' + (String(f.name || '').trim() || '—') + '» محتاج متغير {' + n.key + '}.', n.why ? 'هيعرض: ' + n.why : '', 'اتطلب من «اكتب بالذكاء الاصطناعي» في فورم التنبيه — لما يتضاف للسيستم يبقى ضمن المتغيرات تحت «نص التنبيه».'].filter(Boolean).join('\n');
      try { App.newTicket({ type: 'internal', title: ('متغير جديد للتنبيهات: {' + n.key + '}').slice(0, 80), description, assigneeRole: team }); n.asked = true; draw(); }
      catch (e) { K().toast(e && e.message ? e.message : 'مش قادر أفتح الطلب دلوقتي', 'error'); }
    };
    const needsCard = () => (!needs.length ? null : h('div', { class: 'nr-needs', 'data-nr-needs': '', role: 'region', 'aria-label': 'متغيرات محتاجة موافقتك' },
      h('div', { class: 'nr-needs-h' }, U().Icon('sparkle', 'sm'), h('b', null, 'محتاج موافقتك'), h('span', null, 'الذكاء الاصطناعي محتاج متغيرات مش في السيستم لسه')),
      needs.map((n) => h('div', { class: 'nr-need' + (n.known ? ' known' : ''), 'data-nr-need': n.key },
        h('div', { class: 'nr-need-t' }, h('code', null, '{' + n.key + '}'), h('span', null, n.known ? (n.mean || 'من بيانات السيستم') + ' — بياناته موجودة' : (n.why || 'بيانات مش في السيستم') + ' — محتاج المبرمج يضيفه')),
        h('div', { class: 'nr-need-a' },
          n.known ? U().Button({ size: 'sm', type: 'primary', icon: 'plus', label: n.inText ? 'ضيفه للسيستم' : 'ضيفه وحطه في النص', attrs: { 'data-nr-need-add': n.key }, onClick: () => addVars([n.key], n.inText ? null : 'end') })
            : n.asked ? h('span', { class: 'nr-need-done', 'data-nr-need-asked': n.key }, U().Icon('check', 'sm'), 'اتفتح طلب للمبرمج')
            : U().Button({ size: 'sm', type: 'primary', icon: 'send', label: 'اطلب من المبرمج', attrs: { 'data-nr-need-dev': n.key }, onClick: () => askDev(n) }),
          n.known && n.inText ? U().Button({ size: 'sm', label: 'شيله من النص', attrs: { 'data-nr-need-drop': n.key }, onClick: () => dropVar(n.key) })
            : U().Button({ size: 'sm', label: 'تجاهل', attrs: { 'data-nr-need-skip': n.key }, onClick: () => { needs = needs.filter((x) => x.key !== n.key); draw(); } }))))));
    // «+ متغير من السيستم»: the catalogue's variables that fit this alert and are not added yet — a pick adds it and puts it at the caret
    const varAdd = () => {
      const left = (c.extrasFor ? c.extrasFor(f) : []).filter((x) => !on().includes(x.key)); if (!left.length) return null;
      const wrap = h('span', { class: 'pop-anchor', 'data-popover-root': '' });
      const btn = h('button', { type: 'button', class: 'nr-var nr-var-add', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-nr-var-add': '', title: 'متغيرات بياناتها في السيستم ولسه ماتضافتش' }, U().Icon('plus', 'sm'), h('span', null, 'متغير من السيستم'));
      const pop = U().popover(wrap, btn, (close) => U().DropdownMenu({ role: 'menu', options: left.map((x) => ({ value: x.key, label: '{' + x.key + '} — ' + x.mean })), onSelect: (k) => { close(); addVars([k], 'caret'); } }));
      btn.addEventListener('click', pop.toggle); wrap.append(btn); return wrap;
    };
    const aiBtn = (which) => { const k = boxOf(which); const busy = aiBusy === k; const has = !!boxDef(k).get().trim();
      return h('div', { class: 'nr-ai-row' }, U().Button({ size: 'sm', icon: 'sparkle', label: busy ? 'بيكتب…' : has ? 'أعد الكتابة بالذكاء الاصطناعي' : 'اكتب بالذكاء الاصطناعي',
        disabled: !!aiBusy, attrs: { 'data-nr-ai': k, 'aria-busy': busy ? 'true' : 'false' }, onClick: () => aiWrite(k) })); };
    const howText = (st, now, when) => (f.mode === 'report' ? 'بيتجمع كل اللي في العناصر دي في تقرير واحد يتجدد بالتكرار.'
      : st.kind === 'event' ? (now ? 'بيتبعت أول ما الحدث يحصل — في أي وقت.' : when === 'day' ? 'بيتبعت مع كل حدث جديد من الوقت ده في الأيام اللي اخترتها.' : 'بيتبعت مع كل حدث جديد من الوقت ده كل يوم.')
      : st.kind === 'due' ? (now ? 'بيتبعت مرة أول ما الميعاد يقرب.' : 'بيتبعت مرة لما الميعاد يقرب.')
      : now ? 'بيتبعت لكل حاجة أول ما تدخل الوضع ده، ويتجدد بالتكرار طول ما هي فيه.' : when === 'day' ? 'بيتبعت لكل حاجة في الوضع ده في الأيام اللي اخترتها، طول ما هي فيه.' : 'بيتبعت لكل حاجة في الوضع ده ويتجدد بالتكرار طول ما هي فيه.');
    // «المبتكرين» (Safwat 3 Dec): the alert's own maker — on the channels open to him (WhatsApp 2, his e-mail), never the bell
    const MK_CH = { whatsapp: 'الواتساب (رقم المبتكرين)', email: 'إيميله' }; // 0214: WhatsApp 2 or another makers' number, QR or Meta
    // his WhatsApp waits on WhatsApp 2 being linked only — not the team's WhatsApp switch (that one waits on Meta's API); the tree read
    // its state (null when unread: nothing said). His e-mail on the e-mail switch, as the team's
    const wa2Off = () => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; return !!(t && typeof t.wa2 === 'string' && t.wa2 !== 'connected'); };
    // the team's WhatsApp goes from a team's number only (0215 — Safwat 5 Dec): none linked = nothing goes, the form says so
    const teamOff = () => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; return !!(t && typeof t.team === 'string' && t.team !== 'connected'); };
    const TEAM_OFF = ' (مفيش رقم واتساب للفريق مربوط)';
    // «الرقم اللي بيتبعت منه» (0283 — Safwat 22 Dec): the numbers of the recipient's kind that do the alerts. The customers' alert goes
    // from a customers' number, the maker's from a makers' one and the team's from a team's one — never from another kind's; a rule that
    // goes to the team and to the maker at once picks one of them, and the other kind picks itself as before.
    const WA_AUD_W = { customers: 'العملاء', vendors: 'المبتكرين', team: 'الفريق' };
    const waAuds = () => (cuEl() ? ['customers'] : [].concat(f.roles.length ? ['team'] : [], f.makers ? ['vendors'] : []));
    const waList = () => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; const auds = waAuds();
      return (t && Array.isArray(t.nums) ? t.nums : []).filter((n) => auds.includes(n.audience) && carries(n)); };
    // the saved number that no longer fits the recipient (its kind changed, or it became «رد آلي بس») is dropped on its own — the engine
    // would skip it anyway, so the form never shows a number that says nothing
    const waFit = () => (waList().some((n) => n.id === f.wa_number) ? f.wa_number : '');
    const waName = (id) => { const n = waList().find((x) => x.id === id); return n ? numName(n) : ''; };
    // no number of its own = the default of the recipient's kind («عام» — Safwat 22 Dec), said by its name; none there = the system picks
    const waDefs = () => waAuds().map((a) => [a, defNum(a)]).filter(([, n]) => n);
    const waAuto = () => { const D = waDefs(); return !D.length ? 'تلقائي (السيستم يختار)' : 'الافتراضي — ' + (waAuds().length === 1 ? numName(D[0][1]) : D.map(([a, n]) => WA_AUD_W[a] + ': ' + numName(n)).join('، ')); };
    const waFrom = () => { if (!f.channels.includes('whatsapp')) return ''; if (waFit()) return ' — من ' + waName(waFit()); const D = waDefs(); return D.length === 1 && waAuds().length === 1 ? ' — من ' + numName(D[0][1]) + ' (الافتراضي)' : ''; };
    const waRow = () => { if (!f.channels.includes('whatsapp')) return null; const L = waList(); if (!L.length) return null;
      const many = new Set(L.map((n) => n.audience)).size > 1;
      return h('div', { class: 'nr-fld', 'data-nr-wa': '' }, U().Select({ id: 'nr-wa-number', label: 'يتبعت من أنهي رقم؟', value: waFit(),
        options: [{ value: '', label: waAuto() }].concat(L.map((n) => ({ value: n.id,
          label: (many ? WA_AUD_W[n.audience] + ' · ' : '') + numName(n) + (n.status === 'connected' ? ' — مربوط' : ' — مش مربوط') }))),
        onChange: (v) => { f.wa_number = v; draw(); } }),
        h('p', { class: 't-small help', style: 'margin:0', 'data-nr-wa-help': '' }, !waFit() && waDefs().length ? 'رقم التنبيه الافتراضي بيتغيّر من تاب «عام» — أو اختار رقم للتنبيه ده لوحده.'
          : waFit() ? 'الرسالة بتطلع من الرقم ده. لو مش مربوط ساعتها، بتطلع من رقم تاني من نفس النوع.' : 'السيستم بيختار الرقم — أو حدّد رقم افتراضي من تاب «عام»، أو رقم للتنبيه ده لوحده.')); };
    const mkHow = () => { const L = ['whatsapp', 'email'].filter((k) => f.channels.includes(k)).map((k) => MK_CH[k] + (k === 'whatsapp' ? (wa2Off() ? ' — مفيش رقم واتساب للمبتكرين مربوط لسه' : '') : !gates()[k] ? ' — مقفول دلوقتي' : ''));
      return L.length ? 'المبتكر صاحب الحدث بتوصله رسالته على ' + L.join(' و') + ' — والجرس للفريق بس.' : 'اختار الواتساب أو الإيميل عشان المبتكر يوصله حاجة — الجرس للفريق بس.'; };
    // «العملاء» (0217): his WhatsApp goes from a customers' number only (WhatsApp 1 or another customers' number — QR or Meta) and waits on
    // one being linked, not on the team's WhatsApp switch; his e-mail only when he made an account on the site, on the e-mail switch
    const custOff = () => { const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; return !!(t && typeof t.cust === 'string' && t.cust !== 'connected'); };
    const CU_CH = { whatsapp: 'الواتساب (رقم العملاء)', email: 'الإيميل (لو عامل حساب على الموقع)' };
    const cuChLabel = (k) => CU_CH[k] + (k === 'whatsapp' ? (custOff() ? ' — مفيش رقم واتساب للعملاء مربوط' : '') : !gates().email ? ' (مقفول)' : '');
    // «لحظي» here: «أوردر جديد» reaches the customer the moment he orders, the quiet time included (Safwat 26 Dec — «على طول دايمًا»;
    // IBNotifCatalog.anyHour, the engine's own rule) — every other state goes on the next round and waits for the end of the quiet time
    const cuAnyHour = () => !!(c.anyHour && c.anyHour(f));
    const cuNowHelp = () => (cuAnyHour() ? 'بيتبعت في ثانيته أول ما الأوردر يوصل — في أي ساعة، حتى في وقت الهدوء: العميل لسه طالب حالًا.'
      : 'بيتبعت أول ما الأوردر يدخل الحالة، في أقرب لفّة للمحرك (كل 15 دقيقة، في أي ساعة) — والرسالة بتستنى لآخر وقت الهدوء.');
    const cuHow = () => { const L = ['whatsapp', 'email'].filter((k) => f.channels.includes(k)).map((k) => cuChLabel(k));
      return L.length ? 'العميل صاحب الأوردر بتوصله رسالته على ' + L.join(' و') + ' — مرة واحدة لكل أوردر يدخل الحالة دي.' : 'اختار الواتساب أو الإيميل عشان العميل يوصله حاجة.'; };
    // the customer's side: his message as it will reach him (a sample customer), every choice in a line, and how it is sent
    const cuSide = (st, when) => {
      const chans = ['whatsapp', 'email'].filter((k) => f.channels.includes(k)).map((k) => cuChLabel(k));
      const time = when === 'day' && !(f.days || []).length ? t12(f.at) + ' · اختار أيام الشهر' : when === 'day' ? t12(f.at) + ' · يوم ' + (f.days || []).join('، ') + ' كل شهر' : when === 'now' ? (cuAnyHour() ? 'لحظي — حتى في وقت الهدوء' : 'لحظي') : t12(f.at) + ' · كل يوم';
      const ts = split() ? tiers() : [];
      const rows = [['what', 'بيتابع', st ? pathText(f) : ''], ['when', 'الإرسال', time], ['channels', 'القنوات', chans.join(' · ') + waFrom()], ['roles', 'المستلم', 'العميل صاحب الأوردر']]
        .concat(split() ? [['tiers', 'شرايح القيمة', tiersWord()]] : []);
      return h('aside', { class: 'nr-side', 'aria-label': 'رسالة العميل وملخص التنبيه' },
        ts.length ? ts.map((t, i) => h('div', { class: 'nr-side-card', 'data-nr-side-tier': i },
          h('div', { class: 'nr-side-h' }, U().Icon('msg', 'sm'), h('b', null, 'الشريحة ' + (i + 1)), h('span', { class: 't-small', 'data-nr-side-tier-w': '' }, tierWord(i))),
          h('p', { class: 'nr-mprev-t' }, cuSampleOf(i))))
          : h('div', { class: 'nr-side-card', 'data-nr-side-cu': '' }, h('div', { class: 'nr-side-h' }, U().Icon('msg', 'sm'), h('b', null, 'هتوصل للعميل كده')),
            st ? h('p', { class: 'nr-mprev-t' }, cuSampleOf(null)) : h('p', { class: 'nr-side-empty' }, 'اختار نوع التنبيه والوضع — وهتشوف هنا الرسالة زي ما هتوصل للعميل.')),
        h('div', { class: 'nr-side-card', 'data-nr-summary': '' }, h('div', { class: 'nr-side-h' }, U().Icon('checkCircle', 'sm'), h('b', null, 'ملخص التنبيه')),
          h('dl', { class: 'nr-sum' }, rows.map(([k, l, v]) => h('div', { class: 'nr-sum-row' + (v ? '' : ' miss'), 'data-nr-sum': k }, h('dt', null, l), h('dd', null, v || 'لسه')))),
          h('p', { class: 'nr-how' }, U().Icon('send', 'sm'), h('span', { 'data-nr-cu-how': '' }, cuHow()))));
    };
    // the side: the alert as the bell will show it (its name and template as they are typed), every choice in a line, and how it is sent
    const side = (st, now, when, aud) => {
      const lv = levelNow(); const lvName = c.LEVELS ? (c.LEVELS.find(([k]) => k === lv) || [, ''])[1] : '';
      const chans = c.CHANNELS.filter(([k]) => f.channels.includes(k)).map(([k, l]) => l + (k !== 'bell' && !gates()[k] ? ' (مقفول)' : k === 'whatsapp' && f.roles.length && teamOff() ? TEAM_OFF : ''));
      const time = when === 'day' && !(f.days || []).length ? t12(f.at) + ' · اختار أيام الشهر' : whenText(f);
      const rows = [['what', 'بيتابع', st ? pathText(f) : ''], ['mode', 'الطريقة', (f.mode || 'single') === 'report' ? 'تقرير' : 'فردي'],
        ['level', 'الأهمية', st ? lvName + (f.level ? '' : ' (تلقائي)') : ''], ['when', 'الإرسال', time], ['show', 'الظهور', showText(f)],
        ['channels', 'القنوات', chans.join(' · ') + waFrom()],
        ['roles', 'المستلم', [f.roles.length ? f.roles.map(roleName).join('، ') + (AUD_TAG[aud] ? ' — ' + AUD_TAG[aud] : '') : '', f.makers ? 'المبتكرين (صاحب الحدث)' : ''].filter(Boolean).join(' + ')]];
      return h('aside', { class: 'nr-side', 'aria-label': 'شكل التنبيه وملخصه' },
        h('div', { class: 'nr-side-card', 'data-nr-side-prev': '' }, h('div', { class: 'nr-side-h' }, U().Icon('bell', 'sm'), h('b', null, 'شكله في الجرس')),
          window.IBNtfCard && f.element ? window.IBNtfCard.preview(f, st ? st.label : '') : h('p', { class: 'nr-side-empty' }, 'اختار العنصر ونوع التنبيه والوضع — وهتشوف هنا الكارت زي ما هيظهر في الجرس.')),
        h('div', { class: 'nr-side-card', 'data-nr-summary': '' }, h('div', { class: 'nr-side-h' }, U().Icon('checkCircle', 'sm'), h('b', null, 'ملخص التنبيه')),
          h('dl', { class: 'nr-sum' }, rows.map(([k, l, v]) => h('div', { class: 'nr-sum-row' + (v ? '' : ' miss'), 'data-nr-sum': k }, h('dt', null, l), h('dd', null, v || 'لسه')))),
          st ? h('p', { class: 'nr-how' }, U().Icon('zap', 'sm'), h('span', { 'data-nr-how': '' }, howText(st, now, when))) : null,
          f.makers ? h('p', { class: 'nr-how' }, U().Icon('send', 'sm'), h('span', { 'data-nr-mk-how': '' }, mkHow())) : null));
    };
    // «العملاء» (0217): the channels open to the customer and who gets it — in place of the team's channels, roles and level
    const cuSend = () => [
      h('div', { class: 'nr-fld' }, h('span', { class: 't-label' }, 'القنوات'),
        h('div', { class: 'nr-checks nr-ch-grid', 'data-nr-channels': '' }, ['whatsapp', 'email'].map((k) => K().Checkbox({ label: cuChLabel(k), checked: f.channels.includes(k),
          onChange: (v) => { f.channels = v ? f.channels.concat(k) : f.channels.filter((x) => x !== k); draw(); } }))),
        h('p', { class: 't-small help', style: 'margin:0', 'data-nr-cu-ch-help': '' }, 'العميل عمره ما يوصله على الجرس. والإيميل بيروح بس للي عامل حساب على الموقع — على إيميل الأوردر، ومابيتخزنش عندنا.')),
      waRow(),
      h('div', { class: 'nr-fld' }, h('span', { class: 't-label' }, 'المستلم'),
        h('div', { class: 'nr-makers on nr-cu-to', 'data-nr-customer-to': '' }, h('b', null, 'العميل صاحب الأوردر بس'),
          h('p', { class: 't-small help', style: 'margin:0' }, 'كل أوردر بيدخل الحالة دي بتوصل لصاحبه رسالة واحدة بس — حتى لو رجع ودخلها تاني. والعميل المحظور أو اللي قافل «الرسايل التلقائية» مابيوصلوش حاجة.')))];
    // «وقت التوصيل المتوقع» (Safwat 21 Dec — docs/superpowers/plans/2026-12-21-estimated-delivery.md): the system's own setting above
    // «رسالة العميل» — the shipping days added to the longest making days of the order's products, the span, and the text that goes out
    // when the order has no making days at all. Saved on its own (settings «notif_eta» — the admin), not with the rule
    let etaF = null; // what the boxes hold until «حفظ»
    const etaNow = () => { const S = window.IBSettings; return etaF || (S && S.etaCfg ? S.etaCfg() : (c.ETA_DEF || { ship: 3, span: 5, text: '' })); };
    // the day it would leave on (Cairo) — the dates count their working days from it
    const etaToday = () => { try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch (e) { return new Date().toISOString().slice(0, 10); } };
    const etaSample = () => { const S = window.IBSettings; const lead = (S && S.delayRules ? S.delayRules().lead : 7) || 7;
      return c.etaOf ? c.etaOf(lead, etaNow(), etaToday()) : ''; };
    // the days of the week that are not counted — the same ones the site's «Estimate Delivery» rule skips (الجمعة عند صفوت)
    const ETA_DAYS = [[6, 'السبت'], [7, 'الأحد'], [1, 'الاتنين'], [2, 'الثلاثاء'], [3, 'الأربعاء'], [4, 'الخميس'], [5, 'الجمعة']];
    const etaOffSet = (d) => { const now = etaNow(); const off = (now.off || []).includes(d) ? (now.off || []).filter((x) => x !== d) : (now.off || []).concat([d]);
      etaF = Object.assign({}, now, { off: off.sort() }); draw(); const b = body.querySelector('[data-nr-eta-off="' + d + '"]'); if (b) b.focus(); };
    // «أجازات مابتتحسبش» (Safwat 21 Dec — «Holidays and days off» بتاعة البلجن اللي على الموقع): أيام بعينها (العيد، إجازة رسمية) زي
    // أيام الأسبوع المستثناة بالظبط؛ بتتكتب هنا وبتتحفظ مع باقي الإعداد، واللي عدّى بيتشال وقت الحفظ
    let etaHol = ''; // the day being written, until «ضيف»
    const etaHolFocus = () => { const b = body.querySelector('[data-nr-eta-hol-add]'); if (b) b.focus(); };
    const etaHolAdd = () => { const now = etaNow(); const d = String(etaHol || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { K().toast('اكتب تاريخ الأجازة الأول', 'error'); return; }
      const have = now.holidays || [];
      if (have.includes(d)) { etaHol = ''; draw(); etaHolFocus(); return; }
      if (have.length >= (c.ETA_HOLIDAYS_MAX || 60)) { K().toast('وصلت لأقصى عدد أجازات', 'error'); return; }
      etaF = Object.assign({}, now, { holidays: have.concat([d]).sort() }); etaHol = ''; draw(); etaHolFocus(); };
    const etaHolDel = (d) => { const now = etaNow(); etaF = Object.assign({}, now, { holidays: (now.holidays || []).filter((x) => x !== d) }); draw(); etaHolFocus(); };
    const etaHolText = (d) => String(d || '').replace(/-/g, '/');
    const etaCard = () => { const v = etaNow();
      return h('div', { class: 'nr-eta', 'data-nr-eta': '' },
        h('div', { class: 'nr-grid2' },
          U().TextInput({ id: 'nr-eta-ship', label: 'أيام الشحن', suffix: 'يوم', type: 'number', inputmode: 'numeric', dir: 'ltr', value: String(v.ship),
            attrs: { 'data-nr-eta-ship': '' }, onInput: (x) => { etaF = Object.assign({}, etaNow(), { ship: String(x).trim() === '' ? '' : Number(x) }); etaLine(); } }),
          U().TextInput({ id: 'nr-eta-span', label: 'هامش التأخير (بيتزاد على الرقم الأقل)', suffix: 'يوم', type: 'number', inputmode: 'numeric', dir: 'ltr', value: String(v.span),
            attrs: { 'data-nr-eta-span': '' }, onInput: (x) => { etaF = Object.assign({}, etaNow(), { span: String(x).trim() === '' ? '' : Number(x) }); etaLine(); } })),
        U().TextInput({ id: 'nr-eta-text', label: 'الوقت الافتراضي (لو المنتجات مالهاش مدة تصنيع)', value: v.text, maxlength: c.ETA_MAX || 200,
          attrs: { 'data-nr-eta-text': '' }, onInput: (x) => { etaF = Object.assign({}, etaNow(), { text: x }); etaLine(); } }),
        // «الوقت ولا التاريخ» (Safwat 21 Dec): the same variable, written as a span of days or as the two days themselves
        h('div', { class: 'nr-opts', 'data-nr-eta-mode': v.mode },
          K().Radios({ name: 'nr-eta-mode', label: 'شكله في الرسالة', value: v.mode,
            options: (c.ETA_MODES || [['days', 'مدة بالأيام'], ['date', 'تاريخين']]).map(([k, l]) => ({ value: k, label: l })),
            onChange: (x) => { etaF = Object.assign({}, etaNow(), { mode: x }); draw(); const b = body.querySelector('[data-nr-eta-mode] [role=radio][aria-checked="true"]'); if (b) b.focus(); } })),
        h('div', { class: 'nr-eta-days', 'data-nr-eta-days': '' }, h('span', { class: 't-label' }, 'أيام مابتتحسبش'),
          ETA_DAYS.map(([d, l]) => h('button', { type: 'button', class: 'chip' + ((v.off || []).includes(d) ? ' on' : ''), 'data-nr-eta-off': d,
            'aria-pressed': (v.off || []).includes(d) ? 'true' : 'false', onClick: () => etaOffSet(d) }, l))),
        h('div', { class: 'nr-eta-days nr-eta-hol', 'data-nr-eta-hol': '' }, h('span', { class: 't-label' }, 'أجازات مابتتحسبش'),
          (v.holidays || []).map((d) => h('button', { type: 'button', class: 'chip on', 'data-nr-eta-hol-day': d, title: 'شيل الأجازة دي',
            onClick: () => etaHolDel(d) }, etaHolText(d) + ' ×')),
          (v.holidays || []).length ? null : h('span', { class: 't-small help' }, 'مفيش أجازات مضافة'),
          h('div', { class: 'nr-eta-holadd' },
            U().TextInput({ id: 'nr-eta-hol', label: 'تاريخ الأجازة', type: 'date', dir: 'ltr', value: etaHol,
              onInput: (x) => { etaHol = String(x || '').trim(); } }),
            U().Button({ size: 'sm', variant: 'secondary', icon: 'plus', label: 'ضيف أجازة', attrs: { 'data-nr-eta-hol-add': '' }, onClick: etaHolAdd }))),
        h('p', { class: 't-small help', style: 'margin:0' }, 'بيتحسب من أطول مدة تصنيع في منتجات الأوردر (المنتج، وإلا المبتكر، وإلا الافتراضي في «قواعد التأخير») + أيام الشحن'
          + (v.mode === 'date' ? '، والتاريخ بيتعد من يوم ما الرسالة تتبعت — خلّي الأيام دي زي اللي في البلجن على الموقع.' : '.')),
        h('div', { class: 'nr-eta-f' },
          h('p', { class: 't-small', style: 'margin:0', 'data-nr-eta-sample': '' }, 'دلوقتي: ' + etaSample()),
          U().Button({ size: 'sm', icon: 'check', label: 'حفظ وقت التوصيل', attrs: { 'data-nr-eta-save': '' }, onClick: etaDo })),
        h('div', { class: 'nr-vars t-small' }, h('span', null, 'في الرسالة:'),
          h('button', { type: 'button', class: 'nr-var', 'data-nr-eta-var': '', title: 'حط {وقت_التوصيل_المتوقع} في الرسالة', onClick: () => putVar('وقت_التوصيل_المتوقع', split() && tiers().length ? 'tier:0' : 'customer') }, '{وقت_التوصيل_المتوقع}')));
    };
    async function etaDo() {
      const S = window.IBSettings; if (!S || !S.etaSave) return;
      // الأجازات اللي عدّت مابتعملش حاجة — بتتشال وقت الحفظ (الأيام بتوقيت القاهرة)
      const now = etaNow(); const today = etaToday();
      const r = await S.etaSave(Object.assign({}, now, { holidays: (now.holidays || []).filter((d) => d >= today) }));
      if (r && r.ok) { etaF = null; etaHol = ''; K().toast('اتحفظ وقت التوصيل المتوقع'); draw(); } else K().toast(((r && r.message) || 'مااتحفظش'), 'error');
    }
    const etaLine = () => { const el = body.querySelector('[data-nr-eta-sample]'); if (el) el.textContent = 'دلوقتي: ' + etaSample(); };
    // his own message: his variables only — the side shows it as it will reach him
    const cuMsg = () => (split() && tiers().length ? cuTiers() : h('div', { class: 'nr-ctpl', 'data-nr-customer-msg': '' },
      h('div', { class: 'nr-tpl' },
        U().Textarea({ id: 'nr-ctpl', label: 'رسالة العميل', value: f.customer_tpl || '', rows: 4, placeholder: 'فاضي = الرسالة الأساسية — سطر لكل سطر، و « · » بين الأجزاء',
          onInput: (v) => { f.customer_tpl = v; cuPrev(); } }),
        !(f.customer_tpl || '').trim() && f.type ? h('button', { type: 'button', class: 'nr-tpl-def', 'data-nr-ctpl-default': '', onClick: () => { f.customer_tpl = (c.CUSTOMER_MSG && (c.CUSTOMER_MSG[f.type] || c.CUSTOMER_MSG.order_status)) || ''; draw(); } }, U().Icon('edit', 'sm'), h('span', null, 'حط الرسالة الأساسية')) : null),
      f.type ? aiBtn('customer') : null,
      h('div', { class: 'nr-vars t-small', 'data-nr-cvars': '' }, h('span', null, 'متغيرات العميل — اضغط على واحد يتحط في الرسالة:'),
        (c.CUSTOMER_MSG_VARS || []).map((x) => h('button', { type: 'button', class: 'nr-var', 'data-nr-cvar': x, title: 'حط {' + x + '} في الرسالة', onClick: () => putVar(x, 'customer') }, '{' + x + '}'))),
      h('small', { class: 'help' }, 'من غير تليفون ولا عنوان ولا اسم مبتكر — اسمه الأول وأوردره بس. والجزء اللي متغيراته فاضية بيختفي بكلامه.'),
      split() ? cuTiers() : null));
    // «أوردر جديد» (Safwat 20 Dec): a card per value tier — its top, its own message and its variables; the one before it ends where it
    // starts on its own, and the last is «فيما فوق». No tiers = «رسالة العميل» above for every order
    const MAXT = () => c.CUSTOMER_TIERS_MAX || 10;
    // the message moves with the tiers (Safwat 21 Dec — «شيل رسالة العملاء في حالة الاوردر الجديد لانها موجودة في رسالة الشريحة»): turning
    // the tiers on copies «رسالة العميل» into every tier that has none and empties it, so nothing sends from a box that is not on the screen;
    // turning them off brings the first tier's message back in its place
    const tiersSet = (v) => {
      const base = String(f.customer_tpl == null ? '' : f.customer_tpl);
      if (v && v.length) { if (base.trim()) { v.forEach((t) => { if (!String(t && t.tpl ? t.tpl : '').trim()) t.tpl = base; }); f.customer_tpl = ''; } }
      else if (!base.trim()) { const first = tiers()[0]; f.customer_tpl = first && typeof first.tpl === 'string' ? first.tpl : ''; }
      f.customer_tiers = v && v.length ? v : null; f.customer_min = null; f.customer_tpl_low = ''; draw(); };
    const tierCard = (t, i) => { const ts = tiers(); const last = i === ts.length - 1;
      return h('div', { class: 'nr-tier', 'data-nr-tier': i },
        h('div', { class: 'nr-tier-h' }, h('b', null, 'الشريحة ' + (i + 1)), h('span', { class: 't-small', 'data-nr-tier-w': i }, tierWord(i)),
          ts.length > 2 ? h('button', { type: 'button', class: 'nr-tier-x', 'data-nr-tier-del': i, title: 'شيل الشريحة',
            onClick: () => { ts.splice(i, 1); tiersSet(ts.slice()); } }, U().Icon('trash', 'sm')) : null),
        last ? h('p', { class: 't-small help', style: 'margin:0' }, 'آخر شريحة — أي أوردر قيمته من كده وفوق')
          : U().TextInput({ id: 'nr-cto-' + i, label: 'لحد (أقل من)', suffix: 'ج.م', type: 'number', inputmode: 'numeric', dir: 'ltr',
            value: t.to == null ? '' : String(t.to), attrs: { 'data-nr-tier-to': i },
            onInput: (v) => { t.to = String(v).trim() === '' ? '' : Number(v); cuPrev(); } }),
        h('div', { class: 'nr-tpl' },
          U().Textarea({ id: 'nr-ctier-' + i, label: 'رسالة الشريحة', value: t.tpl || '', rows: 4,
            placeholder: 'فاضي = الرسالة الأساسية', onInput: (v) => { t.tpl = v; cuPrev(); } })),
        f.type ? aiBtn('tier:' + i) : null,
        h('div', { class: 'nr-vars t-small' }, h('span', null, 'متغيرات العميل:'),
          (c.CUSTOMER_MSG_VARS || []).map((x) => h('button', { type: 'button', class: 'nr-var', 'data-nr-cvar-tier': i + ':' + x,
            title: 'حط {' + x + '} في رسالة الشريحة', onClick: () => putVar(x, 'tier:' + i) }, '{' + x + '}'))));
    };
    const cuTiers = () => { const ts = tiers();
      return h('div', { class: 'nr-ctpl nr-tiers', 'data-nr-tiers': '' },
        h('div', { class: 'nr-tiers-h' }, U().Icon('msg', 'sm'), h('b', null, 'قيمة الأوردر'),
          h('span', { class: 't-small help' }, 'قيمة المنتجات من غير الشحن — كل شريحة ليها رسالتها، واللي بعدها بتبدأ من آخرها')),
        ts.length ? ts.map((t, i) => tierCard(t, i)) : h('p', { class: 't-small help', style: 'margin:0' }, 'من غير شرايح: كل الأوردرات بتاخد «رسالة العميل» اللي فوق.'),
        h('div', { class: 'nr-tiers-f' },
          ts.length < MAXT() ? U().Button({ size: 'sm', icon: 'plus', label: ts.length ? 'إضافة شريحة' : 'قسّم الرسالة حسب قيمة الأوردر',
            attrs: { 'data-nr-tier-add': '' }, onClick: () => { const n = tiers().slice();
              if (!n.length) tiersSet([{ to: c.CUSTOMER_MIN_DEF || 2000, tpl: '' }, { to: null, tpl: '' }]);
              else { n.splice(n.length - 1, 0, { to: '', tpl: '' }); tiersSet(n); } } }) : null,
          ts.length ? h('button', { type: 'button', class: 'nr-tpl-def', 'data-nr-tiers-off': '',
            onClick: () => { tiersSet(null); } }, U().Icon('undo', 'sm'), h('span', null, 'شيل الشرايح — رسالة واحدة')) : null));
    };
    if (split() && !Array.isArray(f.customer_tiers) && f.customer_min != null && f.customer_min !== '') { // 0263's limit reads as two tiers
      f.customer_tiers = [{ to: Number(f.customer_min), tpl: f.customer_tpl_low || '' }, { to: null, tpl: '' }]; f.customer_min = null; f.customer_tpl_low = ''; }
    if (split() && tiers().length && String(f.customer_tpl == null ? '' : f.customer_tpl).trim()) { // a rule saved with both: the message goes in its tiers
      const base = f.customer_tpl; f.customer_tiers = tiers().map((t) => ({ to: t.to, tpl: String(t.tpl || '').trim() ? t.tpl : base })); f.customer_tpl = ''; }
    // a refused save says why beside «حفظ» (the footer stays in sight wherever the form is scrolled)
    let m = null;
    const syncErr = () => { const foot = m && m.el ? m.el.querySelector('.modal-f') : null; if (!foot) return; const cur = foot.querySelector('.nr-foot-err');
      if (cur) cur.remove(); if (err) foot.prepend(h('p', { class: 'ferr t-small nr-foot-err', role: 'alert' }, U().Icon('alert', 'sm'), h('span', null, err))); };
    const draw = () => {
      const st = curState(); step = 0;
      const many = f.conds.length > 0;
      // a report with a fixed time («تقرير», a summary of the day) has «في ميعاد» only
      const fixed = c.fixedTime ? c.fixedTime(f) : false; if (fixed) f.instant = false;
      const now = f.instant === true;
      const when = whenOf(f); const aud = c.AUDIENCES && c.AUDIENCES.some(([k]) => k === f.audience) ? f.audience : 'all';
      // «المبتكرين» for an alert about one maker in «فردي» only (makersFit) — off the moment it stops being one
      const fitMk = !!(c.makersFit && c.makersFit(f)); if (!fitMk && f.makers) f.makers = false;
      // «العملاء»: one element in «فردي», no role, no maker, no level of the team, WhatsApp / e-mail only (never the bell)
      const cu = cuEl();
      if (cu) { f.roles = []; f.makers = false; f.mode = 'single'; f.conds = []; f.audience = 'all'; f.channels = f.channels.filter((k) => k === 'whatsapp' || k === 'email'); }
      body.replaceChildren(
        h('div', { class: 'nr-f-main' },
          sec('what', 'bell', 'تفاصيل التنبيه', 'اسمه وإيه اللي بيتابعه في السيستم',
            U().TextInput({ id: 'nr-name', label: 'اسم التنبيه', required: true, value: f.name, maxlength: 80, onInput: (v) => { f.name = v; livePrev(); } }),
            h('div', { class: 'nr-cond first' + (many ? '' : ' solo') }, many ? h('div', { class: 'nr-cond-h' }, h('span', { class: 'nr-cond-n' }, 'العنصر 1')) : null, h('div', { class: 'row cols3' },
              U().Select({ id: 'nr-el', label: 'العنصر', required: true, value: f.element || null, options: elementsFor(sub, rule ? rule.element : null), onChange: (v) => { const was = cuEl(); f.element = v; f.type = ''; f.state = ''; f.sub = null; f.param = null;
                if (was && !cuEl() && !f.channels.length) f.channels = ['bell']; draw(); } }),
              U().Select({ id: 'nr-type', label: 'نوع التنبيه', required: true, disabled: !f.element, value: f.type || null, options: types().map((x) => ({ value: x.id, label: x.label })), onChange: (v) => { f.type = v; f.state = ''; f.sub = null; f.param = null; draw(); } }),
              U().Select({ id: 'nr-state', label: 'الوضع', required: true, disabled: !f.type, value: f.state || null, options: states().map((x) => ({ value: x.id, label: x.label })), onChange: (v) => { f.state = v; const s2 = c.stateOf(f.element, f.type, v, L); f.param = s2 && s2.param ? s2.param.def : null;
                // a state with days of its own (the monthly evaluation — day 28) starts a new rule on «ميعاد ويوم محدد» on them
                if (!rule && s2 && Array.isArray(s2.days) && s2.days.length) { f.instant = false; f.repeat = 'days'; f.days = s2.days.slice(); }
                reShow(); draw(); } }))),
            st && st.param ? h('div', { class: 'nr-grid2' }, U().TextInput({ id: 'nr-param', label: st.param.label, inputmode: 'numeric', dir: 'ltr', value: f.param == null ? String(st.param.def) : String(f.param), onInput: (v) => { f.param = v === '' ? null : Number(String(v).replace(/[^\d.]/g, '')); } })) : null,
            st ? ownerLine(f) : null,
            cu ? h('p', { class: 'nr-owner nr-cu-note', 'data-nr-cu-note': '' }, U().Icon('msg', 'sm'), h('span', null, 'التنبيه ده رسالة للعميل صاحب الأوردر نفسه — على الواتساب أو الإيميل، ومن غير الجرس.')) : null,
            cu ? null : f.conds.map(condRow),
            cu ? null : h('div', { class: 'nr-cond-add' }, U().Button({ size: 'sm', icon: 'plus', label: 'عنصر تاني', disabled: !st || f.conds.length >= (c.CONDS_MAX || 5), attrs: { 'data-nr-cond-add': '' }, onClick: () => { f.conds.push({ element: '', type: '', state: '', sub: null, param: null }); draw(); } }),
              h('span', { class: 't-small muted' }, f.conds.length >= (c.CONDS_MAX || 5) ? 'لحد ' + (c.CONDS_MAX || 5) + ' عناصر زيادة' : 'تنبيه واحد يتابع أكتر من حاجة'))),
          // «طريقة التنبيه» — two cards to pick from (فردي / تقرير), each saying what lands in the bell; «أهمية التنبيه» — four, highest first
          // (the bell's order); «تلقائي» = the state's own
          cu ? null : sec('kind', 'sliders', 'الطريقة والأهمية', 'تنبيه لكل حاجة ولا تقرير — ومكانه في الجرس',
            c.MODES ? h('div', { class: 'nr-modes', role: 'radiogroup', 'aria-label': 'طريقة التنبيه', 'data-nr-modes': '' }, h('span', { class: 't-label' }, 'طريقة التنبيه'),
              h('div', { class: 'nr-mode-cards' }, [['single', 'bell', 'فردي', 'تنبيه لكل حاجة لوحدها — من كل عنصر'], ['report', 'sheet', 'تقرير', 'تنبيه واحد بجدول فيه كل الحاجات من كل العناصر']].map(([k, ic, l, d]) =>
                h('button', { type: 'button', role: 'radio', class: 'nr-mode-card' + ((f.mode || 'single') === k ? ' on' : ''), 'aria-checked': String((f.mode || 'single') === k), 'data-nr-mode-pick': k, onClick: () => { f.mode = k; draw(); } },
                  U().Icon(ic, 'sm'), h('b', null, l), h('span', null, d))))) : null,
            st && c.LEVELS ? h('div', { class: 'nr-level-row', 'data-nr-level': levelNow() }, h('span', { class: 't-label' }, 'أهمية التنبيه'),
              h('div', { class: 'nr-lv-pick', role: 'radiogroup', 'aria-label': 'أهمية التنبيه' }, c.LEVELS.map(([k, l]) => h('button', { type: 'button', role: 'radio', class: 'nr-lv-opt lv-' + k + (levelNow() === k ? ' on' : ''), 'aria-checked': String(levelNow() === k), 'data-nr-level-pick': k, title: LV_TEXT[k],
                onClick: () => { f.level = k; if (!rule && c.showOf) Object.assign(f, c.showOf(k, c.kindOf(f))); draw(); } }, h('b', null, l), h('span', null, LV_TEXT[k])))),
              h('span', { class: 't-small muted' }, f.level ? 'اخترتها إنت' : 'تلقائي من الوضع' + (many ? ' (أعلى أهمية بين العناصر)' : '')))
              : h('p', { class: 'nr-sec-wait' }, 'الأهمية بتظهر لما تختار الوضع.')),
          // «وقت الإرسال» and «مرات التكرار» one under the other (Safwat 3 Dec — docs/superpowers/plans/2026-12-03-alert-timing.md): the time
          // as one list — «لحظي» (as it happens) · «ميعاد محدد» (the hour) · «ميعاد ويوم محدد» (the hour and days of the month, 1–29, every
          // month); a report with a fixed time has no «لحظي»
          sec('when', 'clock', 'وقت الإرسال', 'لحظي، أو ساعة محددة كل يوم أو في أيام من الشهر',
            h('div', { class: 'nr-when', 'data-nr-when-pick': when },
              h('div', { class: 'nr-grid2' },
                U().Select({ id: 'nr-when', label: 'نوع الميعاد', value: when, search: false, options: (c.WHENS || []).filter(([k]) => k !== 'now' || !fixed).map(([k, l]) => ({ value: k, label: l })), onChange: (v) => setWhen(v) }),
                when === 'now' ? null : SEND().field({ id: 'nr-at', label: 'الساعة', value: { instant: false, at: f.at }, draft: tdraft, instant: false, modes: false, touched: !!atErr, onChange: (v) => { if (v.at) f.at = v.at; atErr = v.error; } })),
              fixed ? h('div', { class: 'help', 'data-nr-fixed': '' }, 'ده تقرير بميعاد ثابت — مفيش «لحظي».') : null,
              when === 'now' ? h('p', { class: 't-small help', style: 'margin:0', 'data-nr-now': '' }, cu ? cuNowHelp() : NOW_HELP) : null,
              when === 'day' ? h('div', { class: 'nr-days-box' }, h('span', { class: 't-label', id: 'nr-days-l' }, 'أيام الشهر'),
                h('div', { class: 'nr-days', role: 'group', 'aria-labelledby': 'nr-days-l', 'data-nr-days': '' }, Array.from({ length: c.DAY_MAX || 29 }, (_, i) => i + 1).map((d) => h('button', { type: 'button', class: 'chip' + (f.days.includes(d) ? ' on' : ''), 'aria-pressed': String(f.days.includes(d)), 'data-nr-day': String(d),
                  onClick: () => { f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : f.days.concat(d).sort((a, b) => a - b); draw(); const b = body.querySelector('[data-nr-day="' + d + '"]'); if (b) b.focus(); } }, String(d)))),
                h('small', { class: 'help' }, 'من 1 لـ ' + (c.DAY_MAX || 29) + ' عشان اليوم يبقى موجود في كل الشهور — بيتبعت في كل يوم منهم في ميعاده كل شهر.')) : null)),
          cu ? null : sec('repeat', 'refresh', 'مرات التكرار', 'كل قد إيه التنبيه يتجدد',
            when === 'day' ? h('p', { class: 'nr-repeat-day', 'data-nr-repeat-day': '' }, U().Icon('calendar', 'sm'), h('span', null, 'كل شهر — في الأيام اللي اخترتها فوق.'))
              // the list without the days of the month (they are «ميعاد ويوم محدد» now); a repeat it does not hold (a saved «كل N دقيقة») keeps its own line
              : h('div', { class: 'nr-grid2' }, U().Select({ id: 'nr-repeat', label: 'يتكرر', value: f.repeat, search: false, options: c.REPEATS.filter(([k]) => k !== 'days').map(([k, l]) => ({ value: k, label: l })).concat(c.REPEATS.some(([k]) => k === f.repeat) || !c.repeatLabel || !c.repeatLabel(f.repeat) ? [] : [{ value: f.repeat, label: c.repeatLabel(f.repeat) }]),
                onChange: (v) => { f.repeat = v; draw(); } }))),
          cu ? null : sec('show', 'eye', 'تفاصيل الظهور', 'يفضل في الجرس لحد إمتى',
            h('div', { class: 'nr-opts' }, K().Radios({ name: 'nr-show', label: 'يفضل ظاهر', value: f.show, options: c.SHOWS.map(([k, l]) => ({ value: k, label: l })), onChange: (v) => { f.show = v; f.hours = c.SHOW_HOURS[v][0]; draw(); } })),
            h('div', { class: 'nr-grid2' }, U().Select({ id: 'nr-hours', label: f.show === 'fixed' ? 'المدة' : 'يختفي', value: String(f.hours), options: c.SHOW_HOURS[f.show].map((n) => ({ value: String(n), label: f.show === 'fixed' ? (n >= 168 ? 'أسبوع' : n + ' ساعة') : n ? 'بعد ' + n + ' ساعات' : 'في نفس الوقت' })), onChange: (v) => { f.hours = Number(v); draw(); } }))),
          cu ? sec('send', 'send', 'تفاصيل الإرسال', 'على أنهي قناة توصل للعميل', ...cuSend()) : sec('send', 'send', 'تفاصيل الإرسال', 'على أنهي قناة، ولمين، وأنهي مستوى',
            h('div', { class: 'nr-fld' }, h('span', { class: 't-label' }, 'القنوات'),
              h('div', { class: 'nr-checks nr-ch-grid', 'data-nr-channels': '' }, c.CHANNELS.map(([k, l]) => { const live = c.LIVE_CHANNELS.includes(k);
                const off = k !== 'bell' && !gates()[k]; // the channel is off (settings «notif».channels): the rule keeps it, nothing is sent
                return K().Checkbox({ label: l + (!live ? ' (قريبًا)' : off ? ' (مقفول)' : k === 'whatsapp' && f.roles.length && teamOff() ? TEAM_OFF : ''), checked: f.channels.includes(k), disabled: !live, onChange: (v) => { f.channels = v ? f.channels.concat(k) : f.channels.filter((x) => x !== k); draw(); } }); }))),
            waRow(),
            h('div', { class: 'nr-fld' }, h('span', { class: 't-label' }, 'المستلم'),
              h('div', { class: 'nr-checks nr-role-grid', 'data-nr-roles': '' }, roleList().map((r) => K().Checkbox({ label: r.name, checked: f.roles.includes(r.id), onChange: (v) => { f.roles = v ? f.roles.concat(r.id) : f.roles.filter((x) => x !== r.id); draw(); } }))),
              h('p', { class: 't-small help', style: 'margin:0' }, 'بيوصل لأعضاء الأدوار دي اللي بيشوفوا الصفحة بتاعته بس.'),
              ...(f.mode === 'report' ? reportWho() : []),
              // «المبتكرين» (Safwat 3 Dec): the maker the alert is about — not every maker; picking it checks WhatsApp and the bell (his
              // choice, he takes them off as he likes); the maker never gets the bell
              fitMk ? h('div', { class: 'nr-makers' + (f.makers ? ' on' : ''), 'data-nr-makers': f.makers ? 'on' : 'off' },
                K().Checkbox({ label: 'المبتكرين — المبتكر صاحب الحدث بس', checked: f.makers === true, onChange: (v) => { f.makers = v;
                  if (v) ['bell', 'whatsapp'].forEach((k) => { if (!f.channels.includes(k)) f.channels = f.channels.concat(k); });
                  draw(); const b = body.querySelector('[data-nr-makers] [role=checkbox]'); if (b) b.focus(); } }),
                h('p', { class: 't-small help', style: 'margin:0', 'data-nr-makers-help': '' }, 'بتوصله رسالته هو (تحت في «قالب الرسالة») على القنوات المتاحة عنده بس: الواتساب من رقم المبتكرين (واتساب 2 أو أي رقم للمبتكرين — QR أو Meta) والإيميل على إيميله — عمرها ما تتبعتله على الجرس.')) : null),
            // «المستوى» after the roles (Safwat 3 Dec): «الكل» · «مدير» · «موظف» — «الكل» for every alert until the admin picks
            h('div', { class: 'nr-aud nr-opts', 'data-nr-audience': aud },
              K().Radios({ name: 'nr-aud', label: 'المستوى', value: aud, options: (c.AUDIENCES || [['all', 'الكل']]).map(([k, l]) => ({ value: k, label: l })), onChange: (v) => { f.audience = v; draw(); const b = body.querySelector('[data-nr-audience] [role=radio][aria-checked="true"]'); if (b) b.focus(); } }),
              h('p', { class: 't-small help', style: 'margin:0', 'data-nr-aud-help': '' }, AUD_HELP[aud]))),
          cu ? sec('eta', 'truck', 'وقت التوصيل المتوقع', '{وقت_التوصيل_المتوقع} في رسايل العملاء كلها — إعداد للسيستم كله', etaCard()) : null,
          cu ? sec('msg', 'msg', 'رسالة العميل', (split() && tiers().length ? 'رسالة لكل شريحة من قيمة الأوردر' : 'اللي هتوصل للعميل') + ' — بمتغيراته هو بس', cuMsg()) : sec('msg', 'msg', 'قالب الرسالة', 'اختياري — أيقونة التنبيه والنص اللي في الكارت' + (f.makers ? '، ورسالة المبتكر' : ''),
            // the alert's own icon in the bell (0179 — Safwat 29 Nov «اقدر اغير الايقونة في المتغيرات» → «أيقونة التنبيه نفسه»): «تلقائي» =
            // who it is about (the maker's logo, the customer's letter) or its element's icon, else one of the kit's icons
            // and one of the admin's own (0186 — «ارفع ايقونة من عندي»): «ارفع أيقونة» after the kit's, the picture picked as a tile of its own
            h('div', { class: 'nr-icons', 'data-nr-icons': f.icon_img ? 'img' : f.icon || '' }, h('span', { class: 't-label' }, 'أيقونة التنبيه'),
              h('div', { class: 'nr-icon-pick', role: 'radiogroup', 'aria-label': 'أيقونة التنبيه' },
                h('button', { type: 'button', role: 'radio', class: 'nr-icon-opt auto' + (!f.icon && !f.icon_img ? ' on' : ''), 'aria-checked': String(!f.icon && !f.icon_img), 'data-nr-icon-pick': '', title: 'تلقائي — صاحب التنبيه أو أيقونة العنصر', onClick: () => { f.icon = null; f.icon_img = null; draw(); } }, 'تلقائي'),
                RULE_ICONS.map(([k, l]) => h('button', { type: 'button', role: 'radio', class: 'nr-icon-opt' + (f.icon === k && !f.icon_img ? ' on' : ''), 'aria-checked': String(f.icon === k && !f.icon_img), 'aria-label': l, title: l, 'data-nr-icon-pick': k, onClick: () => { f.icon = k; f.icon_img = null; draw(); } }, U().Icon(k, 'sm'))),
                f.icon_img ? h('button', { type: 'button', role: 'radio', class: 'nr-icon-opt img on', 'aria-checked': 'true', 'aria-label': 'الأيقونة اللي رفعتها', title: 'الأيقونة اللي رفعتها', 'data-nr-icon-img': '' }, h('img', { src: f.icon_img, alt: '' })) : null,
                h('label', { class: 'nr-icon-opt up', title: 'ارفع أيقونة من عندك — PNG أو JPG أو WebP', 'data-nr-icon-upload': '' }, U().Icon('upload', 'sm'), h('span', null, f.icon_img ? 'غيّرها' : 'ارفع أيقونة'),
                  h('input', { type: 'file', class: 'sr-file', accept: 'image/png,image/jpeg,image/webp', 'data-nr-icon-file': '', 'aria-label': 'ارفع أيقونة', onChange: async (e) => {
                    const file = e.target.files && e.target.files[0]; e.target.value = ''; const r = await iconFrom(file);
                    if (r.data) { f.icon_img = r.data; f.icon = null; err = ''; draw(); } else if (r.error) { K().toast(r.error, 'error'); } } }))),
              h('small', { class: 'help' }, 'الأيقونة اللي بترفعها بتتصغّر لـ 64×64 وبتظهر في الجرس مكان علامة التنبيه.')),
            // the template is the alert's card in the bell (Safwat 25 Nov — «خليه قوالب التنبيهات ذكية بنفس الشكل اللي ظاهر عشان المستخدم لو
            // عايز يعدل يقدر يعدل» · «قوالب الرسايل كلها تشتغل بنفس الطريقة»): a line per line, « · » between the parts — the card in the side
            // as it is typed (a sample alert of this element); «حط القالب الأساسي» beside its label, the variables under it put where the caret is
            h('div', { class: 'nr-tpl' },
              U().Textarea({ id: 'nr-tpl', label: 'نص التنبيه', value: f.template || '', maxlength: 500, rows: 4, placeholder: 'سطر لكل سطر في الكارت، و « · » بين الأجزاء — فاضي = ' + (c.isOrderRule(f) ? 'كارت الأوردر الأساسي' : '{التفاصيل}'),
                onInput: (v) => { f.template = v; livePrev(); } }),
              !(f.template || '').trim() && f.element ? h('button', { type: 'button', class: 'nr-tpl-def', 'data-nr-tpl-default': '', onClick: () => { f.template = c.templateOf(f); draw(); } }, U().Icon('edit', 'sm'), h('span', null, 'حط القالب الأساسي')) : null),
            f.element ? aiBtn(false) : null,
            f.element ? needsCard() : null,
            h('div', { class: 'nr-vars t-small', 'data-nr-vars': '' }, h('span', null, 'متغيرات — اضغط على واحد يتحط في النص:'),
              c.varsOf(f, on()).map((x) => { const ex = c.EXTRA_VARS ? c.EXTRA_VARS.find((v) => v.key === x) : null;
                return h('button', { type: 'button', class: 'nr-var' + (ex ? ' sys' : ''), 'data-nr-var': x, title: ex ? ex.mean + ' — حط {' + x + '} في النص' : 'حط {' + x + '} في النص', onClick: () => putVar(x) }, '{' + x + '}'); }),
              f.element ? varAdd() : null),
            // the maker's own message (Safwat 3 Dec): his variables only — never a customer's — and how it reaches him
            f.makers ? h('div', { class: 'nr-mtpl', 'data-nr-maker-msg': '' },
              h('div', { class: 'nr-tpl' },
                U().Textarea({ id: 'nr-mtpl', label: 'رسالة المبتكر', value: f.maker_tpl || '', maxlength: c.MAKER_MSG_MAX || 600, rows: 4, placeholder: 'فاضي = الرسالة الأساسية — سطر لكل سطر، و « · » بين الأجزاء',
                  onInput: (v) => { f.maker_tpl = v; mkPrev(); } }),
                !(f.maker_tpl || '').trim() ? h('button', { type: 'button', class: 'nr-tpl-def', 'data-nr-mtpl-default': '', onClick: () => { f.maker_tpl = c.MAKER_MSG; draw(); } }, U().Icon('edit', 'sm'), h('span', null, 'حط الرسالة الأساسية')) : null),
              aiBtn(true),
              h('div', { class: 'nr-vars t-small', 'data-nr-mvars': '' }, h('span', null, 'متغيرات المبتكر — اضغط على واحد يتحط في الرسالة:'),
                (c.MAKER_MSG_VARS || []).map((x) => h('button', { type: 'button', class: 'nr-var', 'data-nr-mvar': x, title: 'حط {' + x + '} في الرسالة', onClick: () => putVar(x, true) }, '{' + x + '}'))),
              h('div', { class: 'nr-mprev', 'data-nr-maker-prev': '' }, h('span', { class: 't-label' }, 'هتوصله كده'), h('p', { class: 'nr-mprev-t' }, c.makerSample(f, st ? st.label : ''))),
              h('small', { class: 'help' }, 'من غير أي بيانات عميل — اسمه وحالته وأرقام أوردراته بس.')) : null)),
        cu ? cuSide(st, when) : side(st, now, when, aud));
      syncErr();
    };
    draw();
    m = U().Modal({ title: rule ? 'تعديل التنبيه' : 'إضافة تنبيه — ' + sub.name, body: [body], footer: [U().Button({ label: 'إلغاء', onClick: () => m.close() }), U().Button({ type: 'primary', label: 'حفظ', attrs: { 'data-nr-save': '' }, onClick: async () => {
      if (f.instant !== true && atErr) { err = atErr; syncErr(); return; } // what is typed is not a time: the line says the right form
      const pend = !cuEl() && c.tplPending ? c.tplPending(f, f.template, on()) : null; // 2026-12-05-alert-vars.md (the team's card only)
      if (pend) { err = pend.why === 'unfit' ? '{' + pend.key + '} مش للتنبيه ده — بيصلح لتنبيهات الأوردر بس' : '{' + pend.key + '} لسه مااتضافش للسيستم — دوس «ضيفه للسيستم» أو شيله من النص'; syncErr(); return; }
      f.wa_number = waFit();
      const r = await ST().notifRuleSave(f); if (r.ok) { m.close(); K().toast('اتحفظ التنبيه'); redraw(); } else { err = r.message || 'ماتحفظش'; syncErr(); } } })] });
    m.el.classList.add('nr-modal');
    if (ST() && ST().ensure && !(ST().data && ST().data.loaded)) ST().ensure().then(() => { if (body.isConnected) draw(); }).catch(() => {});
    // the numbers again: one added or linked after the page was read shows here too (drawn only when something changed)
    if (ST() && ST().notifNums) ST().notifNums().then((ch) => { if (ch && body.isConnected) draw(); }).catch(() => {});
    return m;
  }

  // ---------- the tree
  // the rule's roles on its card (Safwat 24 Nov — the bell's redesign decision 7): a green label each with × that takes it off, and a small
  // «+» that adds one from the roles left — saved at once; the last role stays (a rule needs one)
  function roleChips(r, redraw) {
    // «العملاء» (0217): the order's own customer — no role to add or take off
    if (isCu(r)) return h('div', { class: 'nr-roles', 'data-nr-roles-of': r.id }, h('span', { class: 'nr-role nr-role-cu', 'data-nr-customer-of': r.id, title: 'العميل صاحب الأوردر — على الواتساب أو الإيميل بس' }, 'العميل صاحب الأوردر'));
    const save = async (roles) => { const x = await ST().notifRuleSave(Object.assign({}, r, { roles })); say(x, 'اتحفظ'); redraw(); };
    const left = roleList().filter((x) => !(r.roles || []).includes(x.id));
    const wrap = h('div', { class: 'pop-anchor', 'data-popover-root': '' });
    const add = h('button', { type: 'button', class: 'nr-role-add', 'aria-label': 'إضافة دور', title: 'إضافة دور', 'aria-haspopup': 'menu', 'aria-expanded': 'false', disabled: !left.length }, U().Icon('plus', 'sm'));
    const pop = U().popover(wrap, add, (close) => U().DropdownMenu({ role: 'menu', end: true, options: left.map((x) => ({ value: x.id, label: x.name })), onSelect: (id) => { close(); save((r.roles || []).concat(id)); } }));
    add.addEventListener('click', pop.toggle); wrap.append(add);
    // a rule to the alert's own maker (0213) may go without a role: its last role comes off too; «المبتكرين» a label of its own
    const one = (r.roles || []).length < 2 && r.makers !== true;
    return h('div', { class: 'nr-roles', 'data-nr-roles-of': r.id }, (r.roles || []).map((x) => h('span', { class: 'nr-role' }, roleName(x),
      h('button', { type: 'button', class: 'x', 'aria-label': 'شيل ' + roleName(x), title: one ? 'لازم دور واحد على الأقل' : 'شيل ' + roleName(x), disabled: one,
        onClick: () => save((r.roles || []).filter((y) => y !== x)) }, '×'))),
      r.makers === true ? h('span', { class: 'nr-role nr-role-mk', 'data-nr-makers-of': r.id, title: 'المبتكر صاحب الحدث — على الواتساب أو الإيميل بس' }, 'المبتكرين') : null, wrap,
      // the level when it is not everyone (Safwat 3 Dec)
      AUD_TAG[r.audience] ? h('span', { class: 'nr-aud-tag', 'data-nr-aud': r.audience }, AUD_TAG[r.audience]) : null);
  }
  // the rule's card: its level on the edge and as a badge, the name, each element a chip («+» between them), the time / repeat / visibility /
  // channels as small icon lines, «تقرير» when it is one, the roles, the switch and ⋮
  const CH_ICON = { bell: 'bell', email: 'mail', whatsapp: 'whatsapp' }; const CH_NAME = { bell: 'الجرس', email: 'إيميل', whatsapp: 'واتساب' };
  const LV_NAME = { critical: 'حرج', important: 'مهم', normal: 'عادي', info: 'للمعرفة' };
  const levelOfRule = (r) => { const c = C(); return c.levelOfAll ? c.levelOfAll(r) : c.levelOf ? c.levelOf(r) : 'important'; };
  // a rule to the order's own customer (0217): its time without a repeat (once per order and state), no visibility (no bell)
  const isCu = (r) => { const c = C(); return !!(c && c.customerRule && c.customerRule(r)); };
  const cuWhenText = (r) => { const w = whenOf(r); return w === 'day' ? t12(r.at) + ' · يوم ' + (r.days || []).join('، ') + ' كل شهر' : w === 'now' ? 'لحظي' : t12(r.at) + ' · كل يوم'; };
  function ruleRow(sub, r, redraw) {
    const lv = levelOfRule(r); const parts = [r].concat(Array.isArray(r.conds) ? r.conds : []);
    const meta = (icon, text, attrs) => h('span', Object.assign({ class: 'nr-m' }, attrs || {}), U().Icon(icon, 'sm'), h('span', null, text));
    return h('div', { class: 'nr-rule lv-' + lv + (r.active === false ? ' off' : ''), 'data-nr-rule': r.id },
      h('div', { class: 'nr-rule-main' },
        h('div', { class: 'nr-rule-top' }, isCu(r) ? h('span', { class: 'nr-lv lv-info', 'data-nr-lv-cu': '', title: 'رسالة للعميل — مالهاش أهمية في الجرس' }, 'للعميل') : h('span', { class: 'nr-lv lv-' + lv, title: 'الأهمية' }, LV_NAME[lv] || lv), h('b', { class: 'nr-name' }, r.name),
          r.mode === 'report' ? h('span', { class: 'nr-mode-tag', 'data-nr-mode': 'report' }, 'تقرير') : null, r.active === false ? h('span', { class: 'nr-off-tag' }, 'متوقف') : null),
        h('div', { class: 'nr-path' }, parts.map((x, i) => [i ? h('span', { class: 'nr-plus' }, ' + ') : null, h('span', { class: 'nr-part' }, pathOne(x))]).flat(),
          ownerOf(r) ? h('span', { class: 'nr-from', 'data-nr-from': ownerOf(r) }, 'من «' + ownerName(ownerOf(r)) + '»') : null),
        h('div', { class: 'nr-meta' }, meta('clock', isCu(r) ? cuWhenText(r) : whenText(r), { 'data-nr-when': isNow(r) ? 'now' : r.at }), isCu(r) ? null : meta('eye', showText(r)),
          h('span', { class: 'nr-m nr-chs', title: (r.channels || ['bell']).map((k) => CH_NAME[k] || k).join('، ') }, (r.channels || ['bell']).map((k) => U().Icon(CH_ICON[k] || 'bell', 'sm')), h('span', null, (r.channels || ['bell']).map((k) => CH_NAME[k] || k).join(' · ')))),
        roleChips(r, redraw)),
      h('div', { class: 'nr-rule-side' }, K().Switch({ id: 'nr-on-' + r.id, label: r.active === false ? 'متوقف' : 'شغّال', checked: r.active !== false, onChange: async (v) => { const x = await ST().notifRuleSave(Object.assign({}, r, { active: v })); say(x); redraw(); } })),
      K().RowMenu([{ label: 'تعديل', icon: 'edit', run: () => ruleForm(sub, r, redraw) },
        { label: 'حذف', icon: 'trash', danger: true, run: () => ruleDel(r, redraw) }]));
  }
  // the alert's delete and its on / off asked first — the row's menu and the developer's chat open the same confirmation
  function ruleDel(r, redraw) {
    return K().confirm({ title: 'حذف التنبيه', text: '«' + r.name + '» هيتمسح وتنبيهاته هتختفي من الجرس.', okLabel: 'احذف', okType: 'danger', onOk: async () => { say(await ST().notifRuleDelete(r.id), 'اتمسح'); redraw(); } });
  }
  function ruleToggle(r, redraw) {
    const off = r.active === false;
    const cu = isCu(r);
    return K().confirm({ title: off ? 'تشغيل التنبيه' : 'إيقاف التنبيه', text: off ? '«' + r.name + '» ' + (cu ? 'هيرجع يبعت للعملاء زي ما كان.' : 'هيرجع يظهر في الجرس لأدواره زي ما كان.') : '«' + r.name + '» ' + (cu ? 'مش هيبعت لأي عميل' : 'مش هيظهر في الجرس') + ' لحد ما تشغّله تاني — إعداداته بتفضل زي ما هي.',
      okLabel: off ? 'شغّل' : 'وقّف', okType: off ? 'primary' : 'danger', onOk: async () => { say(await ST().notifRuleSave(Object.assign({}, r, { active: off })), off ? 'اتشغّل' : 'اتوقف'); redraw(); } });
  }
  /** The rule / the sub-section with this id in the tree read last — { main, sub, rule } (null when not there). */
  function locate(id) {
    const t = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null; if (!t) return null;
    for (const m of t.mains) for (const x of m.subs) { if (String(x.id) === String(id)) return { main: m, sub: x, rule: null }; const r = x.rules.find((y) => String(y.id) === String(id)); if (r) return { main: m, sub: x, rule: r }; }
    return null;
  }
  const move = async (list, i, d, redraw) => { const ids = list.map((x) => x.id); const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; say(await ST().notifSectionOrder(ids)); redraw(); };
  function subBox(main, sub, i, redraw) {
    const on = sub.rules.filter((r) => r.active !== false).length;
    return h('div', { class: 'nr-sub', 'data-nr-sub': sub.id },
      h('div', { class: 'nr-sub-h' }, h('span', { class: 'nr-sub-dot' }), h('b', null, sub.name), h('span', { class: 'nr-count' }, sub.rules.length + ' تنبيه' + (on < sub.rules.length ? ' · ' + (sub.rules.length - on) + ' متوقف' : '')), h('span', { class: 'sp' }),
        U().Button({ size: 'sm', icon: 'plus', label: 'تنبيه', attrs: { 'data-nr-add': sub.id }, onClick: () => ruleForm(sub, null, redraw) }),
        K().RowMenu([{ label: 'لفوق', icon: 'chevU', run: () => move(main.subs, i, -1, redraw) }, { label: 'لتحت', icon: 'chevD', run: () => move(main.subs, i, 1, redraw) },
          { label: 'تغيير الاسم', icon: 'edit', run: () => nameForm('تغيير اسم القسم الفرعي', sub.name, (n) => ST().notifSectionSave({ id: sub.id, parentId: main.id, name: n }).then((r) => { if (r.ok) redraw(); return r; })) },
          { label: 'حذف', icon: 'trash', danger: true, run: () => K().confirm({ title: 'حذف القسم الفرعي', text: '«' + sub.name + '» وتنبيهاته (' + sub.rules.length + ') هيتمسحوا.', okLabel: 'احذف', okType: 'danger', onOk: async () => { say(await ST().notifSectionDelete(sub.id), 'اتمسح'); redraw(); } }) }])),
      sub.rules.length ? h('div', { class: 'nr-rules' }, sub.rules.map((r) => ruleRow(sub, r, redraw))) : h('div', { class: 'nr-empty' }, U().Icon('bell', 'sm'), h('span', null, 'مفيش تنبيهات هنا — «+ تنبيه» يضيف واحد.')));
  }
  // the open main section: its head (name, counts, «+ قسم فرعي», ⋮) and its sub-sections under it — the tab above picks which
  function mainBox(main, i, all, redraw) {
    const n = main.subs.reduce((x, y) => x + y.rules.length, 0);
    const crit = main.subs.reduce((x, y) => x + y.rules.filter((r) => r.active !== false && levelOfRule(r) === 'critical').length, 0);
    return h('div', { class: 'card nr-main open', 'data-nr-main': main.id, role: 'tabpanel' },
      h('div', { class: 'nr-main-h' }, h('div', { class: 'nr-tog' },
          h('span', { class: 'nr-ico' }, U().Icon(main.icon || 'bell', 'sm')), h('span', { class: 'nr-main-t' }, h('b', null, main.name), h('span', { class: 'nr-main-sub' }, main.subs.length + ' قسم فرعي · ' + n + ' تنبيه' + (crit ? ' · ' : ''), crit ? h('span', { class: 'nr-crit' }, crit + ' حرج') : null))),
        h('span', { class: 'sp' }),
        U().Button({ size: 'sm', icon: 'plus', label: 'قسم فرعي', attrs: { 'data-nr-add-sub': main.id }, onClick: () => nameForm('قسم فرعي جديد — ' + main.name, '', (nm) => ST().notifSectionSave({ parentId: main.id, name: nm }).then((r) => { if (r.ok) redraw(); return r; })) }),
        K().RowMenu([{ label: 'لليمين', icon: 'chevR', run: () => move(all, i, -1, redraw) }, { label: 'للشمال', icon: 'chevL', run: () => move(all, i, 1, redraw) },
          { label: 'تغيير الاسم', icon: 'edit', run: () => nameForm('تغيير اسم القسم', main.name, (nm) => ST().notifSectionSave({ id: main.id, name: nm }).then((r) => { if (r.ok) redraw(); return r; })) },
          { label: 'حذف', icon: 'trash', danger: true, run: () => K().confirm({ title: 'حذف القسم', text: '«' + main.name + '» بأقسامه الفرعية وتنبيهاته هيتمسحوا.', okLabel: 'احذف', okType: 'danger', onOk: async () => { say(await ST().notifSectionDelete(main.id), 'اتمسح'); state.tab = null; redraw(); } }) }])),
      h('div', { class: 'nr-subs' }, main.subs.length ? main.subs.map((x, j) => subBox(main, x, j, redraw)) : h('div', { class: 'nr-empty' }, U().Icon('bell', 'sm'), h('span', null, 'مفيش أقسام فرعية — «+ قسم فرعي» يضيف واحد.'))));
  }
  // the tabs: a main section each with its alerts' count (the stopped left out), the critical ones marked
  function mainTabs(mains, active, redraw) {
    const t = K().MainTabs({ label: 'أقسام التنبيهات', items: mains.map((m) => ({ id: m.id, label: m.name, count: m.subs.reduce((x, y) => x + y.rules.filter((r) => r.active !== false).length, 0) })), active, onChange: (id) => { state.tab = id; redraw(true); } });
    t.setAttribute('data-nr-tabs', ''); t.classList.add('nr-tabs', 'with-bar'); // longer than the page: a slim bar under it, and it stays where it was scrolled (Safwat 22 Dec — 2026-12-22-tab-row.md)
    t.querySelectorAll('[role=tab]').forEach((b, k) => { b.setAttribute('data-nr-tab', mains[k].id); b.removeAttribute('aria-controls'); });
    return t;
  }
  // the outbound channels as a whole (Safwat 24 Nov: «الايميل ممكن تشغلوا و الواتساب … يبقا واقف علي تشغيل ال API»): settings «notif».channels
  // — a rule that names e-mail / WhatsApp sends only while its channel is on (e-mail on, WhatsApp off until its API). Their switches left the
  // page with «إرسال برّه الجرس» (Safwat 3 Dec): each alert picks its channels in its own form, and the rule's form says a channel that is off
  const gates = () => { const n = ST() && ST().section ? ST().section('notif') : {}; const c = n && n.channels && typeof n.channels === 'object' ? n.channels : {}; return { email: c.email === true, whatsapp: c.whatsapp === true }; };
  // the quiet time (Safwat 1 Dec [#13] — «الواتساب والإيميل يستنوا لآخر ساعات الهدوء», the bell shows at once): settings «notif».quiet
  // { days, hours: 'من 11:00 م إلى 9:00 ص' } as the engine reads them (notif-engine.js quietNow) — the admin's
  const QUIET_DAYS = ['الجمعة', 'الجمعة والسبت', 'لا يوجد'];
  const quietOf = () => { const n = ST() && ST().section ? ST().section('notif') : {}; const q = n && n.quiet && typeof n.quiet === 'object' ? n.quiet : {}; const S = SEND();
    const m = /من\s+(\d{1,2}:\d{2}\s*[صم])\s+إلى\s+(\d{1,2}:\d{2}\s*[صم])/.exec(String(q.hours || ''));
    return { q, on: q.on !== false, days: QUIET_DAYS.includes(q.days) ? q.days : 'الجمعة', from: (m && S.fromAr(m[1])) || '23:00', to: (m && S.fromAr(m[2])) || '09:00' }; };
  const quietText = (x) => 'من ' + SEND().toAr(x.from) + ' إلى ' + SEND().toAr(x.to) + (x.days === 'لا يوجد' ? '' : ' · ' + x.days + ' اليوم كله');
  // «عام» (Safwat 22 Dec — «عايز وقت الهدوء يبقي اسمها عام و كمان يضاف سكشن جديد فوق وقت الهدوء هيبقي لرقم التنبيه الافتراضي واحد للعملاء …
  // و هكذا في المبتكرين»; docs/superpowers/plans/2026-12-22-alert-wa-number.md decisions 12–16): the default number the customers' and the
  // makers' WhatsApp alerts go out from, then the quiet time — both what holds for every alert, not one of them.
  const DEF_KINDS = [{ aud: 'customers', icon: 'headset', title: 'العملاء', to: 'للعملاء', sub: 'رسايل العميل عن أوردره' }, { aud: 'vendors', icon: 'users', title: 'المبتكرين', to: 'للمبتكرين', sub: 'رسايل المبتكر صاحب الحدث' }];
  const defKinds = () => DEF_KINDS.filter((k) => k.aud !== 'vendors' || !(ST().single && ST().single())); // a seller without makers (0127)
  const phoneOf = (n) => (/^\d{8,15}$/.test(n.phone) ? '+' + n.phone : n.phone);
  // the number the system picks from by itself (wa-numbers.js numberFor): the kind's first number when it is linked, else the first linked
  const autoNum = (aud, live) => live.find((n) => n.id === (aud === 'vendors' ? 'wa2' : 'wa1')) || live[0] || null;
  const openWa = () => { const p = window.IBPages.all().settings; if (p && p.api && p.api.openIntegrations) p.api.openIntegrations('wa'); else location.hash = '#settings-integrations'; };
  function defaultsView(R) {
    const intro = h('p', { class: 'nr-intro' }, U().Icon('msg', 'sm'), h('span', null, 'تنبيهات الواتساب بتطلع من الرقم اللي تختاره هنا — إلا التنبيه اللي محدد له رقم لوحده في «تفاصيل التنبيهات».'));
    const admin = !!(ST().can && ST().can().admin); const wrap = h('div', { 'data-nd': '', 'data-set-instant': '' }, intro);
    if (!admin || !ST().waDefaults) { wrap.append(h('p', { class: 't-small help', style: 'margin:0' }, 'بيتغيّر من الإدارة بس.')); return wrap; }
    // read again as the tab comes to the screen (a number may have been added or linked since), and drawn only when something changed
    const back = !(state.gen.el && state.gen.el.isConnected); state.gen.el = wrap;
    if (ST().notifNums && (back || Date.now() - state.gen.at > 60000)) { state.gen.at = Date.now(); ST().notifNums().then((ch) => { if (ch) R(); }).catch(() => {}); }
    const saved = ST().waDefaults(); const f = state.wa || (state.wa = { v: {}, err: '' }); const kinds = defKinds();
    const tree = ST().notifTreeNow ? ST().notifTreeNow() : null; const unread = !!tree && tree.numsRead === false; // the numbers did not load: never «no number on the system»
    const has = (aud, id) => alertNums(aud).some((n) => n.id === id);
    const val = (aud) => { const x = f.v[aud] !== undefined ? f.v[aud] : saved[aud]; return x && has(aud, x) ? x : ''; };
    // a kind with no number to pick from keeps what was saved (its number may do the alerts again)
    const next = () => Object.fromEntries(kinds.map(({ aud }) => [aud, alertNums(aud).length ? val(aud) : saved[aud]]));
    const dirty = () => { const n = next(); return kinds.some(({ aud }) => n[aud] !== saved[aud]); };
    const box = h('div', { class: 'nr-defs' }); const foot = h('div', { class: 'nr-gen-acts' }); wrap.append(box, foot);
    const link = (label, act) => [' ', h('button', { type: 'button', class: 'nr-link', 'data-nd-link': '', onClick: act || openWa }, label)];
    const again = async (e) => { e.currentTarget.disabled = true; try { await ST().notifNums(); } catch (x) { /* said again under it */ } R(); };
    const card = ({ aud, icon, title, to, sub }) => {
      const L = alertNums(aud); const live = L.filter((n) => n.status === 'connected'); const n = L.find((x) => x.id === val(aud)) || null; const auto = autoNum(aud, live);
      const gone = L.length > 0 && !!saved[aud] && f.v[aud] === undefined && !has(aud, saved[aud]);
      // the chip: is the number the messages go out from linked — the picked one, or the one the system picks
      const on = n ? n.status === 'connected' : !!auto; const tag = !L.length ? null : on ? K().Tag('success', 'متصل') : K().Tag('orange', 'مش مربوط');
      const line = unread ? ['أرقام الواتساب ماتقرتش دلوقتي.', link('جرّب تاني', again)]
        : !L.length ? [numsNow().some((x) => x.audience === aud) ? 'أرقام ' + title + ' كلها «رد آلي بس» — غيّر شغل رقم منهم عشان يبعت تنبيهات.' : 'مفيش رقم واتساب ' + to + ' على السيستم لسه.', link('افتح «الربط بالمنصات»')]
        : !live.length ? ['مفيش رقم مربوط من أرقام ' + title + ' — رسايلهم على الواتساب واقفة لحد ما تربط رقم.', link('اربط رقم')]
        : n && n.status !== 'connected' ? ['لحد ما يتربط، الرسايل بتطلع من رقم تاني من أرقام ' + title + '.', link('اربطه')]
        : n ? [n.kind === 'meta' ? 'رقم على Meta' : 'رقم بالـ QR', n.phone ? [' · ', h('bdi', { dir: 'ltr', class: 'nr-def-ph' }, phoneOf(n))] : null]
        : [live.length === 1 ? 'السيستم بيختار لوحده — دلوقتي من «' + numName(auto) + '».' : 'السيستم بيختار لوحده — الرقم اللي بيكلّمنا عليه، وإلا «' + numName(auto) + '».'];
      return h('div', { class: 'nr-def', 'data-nd-kind': aud, 'data-nd-value': val(aud) },
        h('div', { class: 'nr-quiet-h' }, h('span', { class: 'nr-ch-ico' }, U().Icon(icon, 'sm')), h('div', { class: 'nr-ch-t' }, h('b', null, title), h('span', null, sub)), tag),
        L.length ? U().Select({ id: 'nd-' + aud, label: 'بتتبعت من رقم', value: val(aud), search: false,
          options: [{ value: '', label: 'تلقائي — السيستم يختار' }].concat(L.map((x) => ({ value: x.id, label: numName(x), hint: (x.status === 'connected' ? 'متصل' : 'مش مربوط') + ' · ' + (x.kind === 'meta' ? 'على Meta' : 'بالـ QR') }))),
          onChange: (v) => { f.v[aud] = v; f.err = ''; draw(); const b = box.querySelector('#nd-' + aud); if (b) b.focus(); } }) : null,
        h('p', { class: 'nr-def-l', 'data-nd-line': '' }, line),
        gone ? h('p', { class: 'nr-def-l warn', 'data-nd-gone': '' }, U().Icon('alert', 'sm'), h('span', null, 'الرقم اللي كان متحدد مابقاش بيبعت تنبيهات ' + to + ' — اختار رقم تاني، أو احفظ «تلقائي».')) : null);
    };
    const save = async (btn) => {
      btn.disabled = true; btn.setAttribute('data-nd-busy', '');
      const r = await ST().waDefaultsSave(next());
      if (r && r.ok) { state.wa = null; K().toast('اتحفظ رقم التنبيه الافتراضي'); } else f.err = (r && r.message) || 'ماتحفظش — جرّب تاني';
      R();
    };
    const draw = () => {
      box.replaceChildren(...kinds.map(card));
      foot.replaceChildren(...[f.err ? h('p', { class: 'ferr t-small', role: 'alert' }, f.err) : null,
        U().Button({ type: 'primary', label: 'حفظ', disabled: !dirty(), attrs: { 'data-nd-save': '' }, onClick: (e) => save(e.currentTarget) })].filter(Boolean));
    };
    draw(); return wrap;
  }
  // «وقت الهدوء» (Safwat 3 Dec: «شيل القسم ده من صفحة تفاصيل التنبيهات و اعمل تاب تالتة … و انفقل وقت الهدوء هناك»): the hours and the rest
  // days in which the e-mail and the WhatsApp wait for their end — the bell shows at once, and so does the customer's «أوردر جديد» (Safwat
  // 26 Dec — «على طول دايمًا»: the one message that does not wait). Its switch and what holds now on one line, the
  // times and the days side by side under it (Safwat 22 Dec — «كل ده عايزه بشكل احترافي و منظم»); what is typed stays across the page's own
  // draws (state.quiet) till «حفظ», which is on only once something changed.
  function quietView(R) {
    const admin = !!(ST().can && ST().can().admin); const cur = quietOf();
    const f = state.quiet || (state.quiet = { from: cur.from, to: cur.to, days: cur.days, d1: {}, d2: {}, e1: null, e2: null, err: '' });
    const dirty = () => f.from !== cur.from || f.to !== cur.to || f.days !== cur.days || !!f.e1 || !!f.e2;
    let saveBtn = null; const sync = () => { if (saveBtn && !saveBtn.hasAttribute('data-nq-busy')) saveBtn.disabled = !dirty(); }; // typing draws nothing
    const save = async () => {
      if (f.e1 || f.e2) { f.err = f.e1 || f.e2; R(); return; }
      if (f.from === f.to) { f.err = 'بداية وقت الهدوء ونهايته نفس الميعاد — غيّر واحد منهم.'; R(); return; }
      saveBtn.disabled = true; saveBtn.setAttribute('data-nq-busy', '');
      const r = await ST().save('notif', { quiet: Object.assign({}, cur.q, { days: f.days, hours: 'من ' + SEND().toAr(f.from) + ' إلى ' + SEND().toAr(f.to) }) });
      if (r && r.ok) { state.quiet = null; K().toast('اتحفظ وقت الهدوء'); } else f.err = (r && r.message) || 'ماتحفظش — جرّب تاني';
      R();
    };
    const time = (id, label, at, draft, err, set) => SEND().field({ id, label, value: { at }, draft, instant: false, compact: true, touched: !!err, onChange: (v) => { set(v); sync(); } });
    const fields = admin ? h('div', { class: 'nr-quiet-f', 'data-nq-form': '' },
      h('div', { class: 'nr-quiet-times', 'data-nq-times': '' },
        time('nq-from', 'من', f.from, f.d1, f.e1, (v) => { if (v.at) f.from = v.at; f.e1 = v.error || null; }),
        time('nq-to', 'إلى', f.to, f.d2, f.e2, (v) => { if (v.at) f.to = v.at; f.e2 = v.error || null; })),
      U().Select({ id: 'nq-days', label: 'أيام الراحة (اليوم كله)', value: f.days, options: QUIET_DAYS.map((x) => ({ value: x, label: x })), search: false, onChange: (v) => { f.days = v; sync(); } })) : h('p', { class: 't-small help', style: 'margin:0' }, 'بيتغيّر من الإدارة بس.');
    if (admin) saveBtn = U().Button({ type: 'primary', label: 'حفظ', disabled: !dirty(), attrs: { 'data-nq-save': '' }, onClick: save });
    // the switch itself (Safwat 21 Dec — «زود زرار تفعيل و اغلاق لاوقات الهدوء»): saved at once, and off means the e-mail and the
    // WhatsApp go out any hour (the engine's quietOn — settings «notif».quiet.on)
    const toggle = async (v) => {
      if (state.quietBusy) return; state.quietBusy = true; R();
      // the hours and the days as they show now go with it — a row that never had them keeps what the tab says
      const r = await ST().save('notif', { quiet: Object.assign({}, cur.q, { on: !!v, days: cur.days, hours: 'من ' + SEND().toAr(cur.from) + ' إلى ' + SEND().toAr(cur.to) }) });
      state.quietBusy = false;
      if (r && r.ok) { f.err = ''; K().toast(v ? 'وقت الهدوء اشتغل' : 'وقت الهدوء اتوقف'); } else f.err = (r && r.message) || 'ماتحفظش — جرّب تاني';
      R();
    };
    const sw = h('div', { class: 'nr-quiet-sw', 'data-nq-switch': '' }, h('span', { class: 'nr-ch-ico' }, U().Icon('clock', 'sm')), K().Switch({
      id: 'nq-on', label: 'وقت الهدوء شغّال', checked: cur.on, disabled: !admin || !!state.quietBusy,
      help: [h('span', { 'data-nr-quiet-text': '' }, cur.on ? 'دلوقتي: ' + quietText(cur) : 'متوقف — مفيش وقت هدوء'), cur.on ? null : ' — الإيميل والواتساب بيتبعتوا على طول في أي وقت'],
      onChange: toggle }));
    // data-set-instant: the section has its own «حفظ» — typing here is not an unsaved change of the settings page (no save bar)
    return h('div', { class: 'nr-quiet-tab', 'data-nr-quiet': '', 'data-set-instant': '' },
      h('p', { class: 'nr-intro' }, U().Icon('clock', 'sm'), h('span', null, 'في وقت الهدوء الإيميل والواتساب بيستنوا ويتبعتوا أول ما يخلص — ما عدا رسالة «أوردر جديد» للعميل، بتطلع على طول في أي ساعة. والتنبيهات جوه السيستم (الجرس) بتظهر على طول.')),
      h('div', { class: 'nr-quiet-box' }, sw, fields),
      saveBtn ? h('div', { class: 'nr-gen-acts' }, f.err ? h('p', { class: 'ferr t-small', role: 'alert' }, f.err) : null, saveBtn) : null);
  }
  // the numbers on top: the sections, the alerts on, off and critical
  function summary(tree) {
    const all = tree.mains.flatMap((m) => m.subs.flatMap((x) => x.rules)); const on = all.filter((r) => r.active !== false);
    const subs = tree.mains.reduce((x, m) => x + m.subs.length, 0);
    const tile = (icon, n, label, cls) => h('div', { class: 'nr-stat' + (cls ? ' ' + cls : '') }, h('span', { class: 'nr-stat-ico' }, U().Icon(icon, 'sm')), h('div', { class: 'nr-stat-t' }, h('b', { class: 'nr-stat-n' }, String(n)), h('small', null, label)));
    return h('div', { class: 'nr-stats', 'data-nr-stats': '' },
      tile('bell', tree.mains.length + ' / ' + subs, 'قسم رئيسي / فرعي'), tile('checkCircle', on.length, 'تنبيه شغّال', 'ok'),
      tile('alert', on.filter((r) => levelOfRule(r) === 'critical').length, 'حرج', 'crit'), tile('clock', all.length - on.length, 'متوقف', 'off'));
  }
  // «واجهة التنبيهات» (Safwat 3 Dec — «تقسم التنبيهات لاتنين تاب تفاصيل التنبيهات و واجهة التنبيهات و خلي اي حد من الادارة يقدر يتحكم في
  // ترتيب اقسام الاشعارات الرئيسية و الفرعية في ترتيب الظهور في الدروب داون بتاع الهيدر»): the bell's order — the main sections, and the
  // sub-sections of the one picked — each dragged by its grip (or ↑ ↓ on it) and saved at once (notif_section_order — الإدارة); beside
  // them the bell as it will show, «الكل» always first. The settings' tabs follow the same order (one `sort`).
  // «عام» the third (Safwat 22 Dec — «وقت الهدوء» till then, its own tab since 3 Dec)
  const VIEWS = [['details', 'تفاصيل التنبيهات'], ['face', 'واجهة التنبيهات'], ['general', 'عام']];
  const activeN = (list) => list.reduce((x, y) => x + y.rules.filter((r) => r.active !== false).length, 0);
  function faceView(tree, redraw) {
    const admin = !!(ST().can && ST().can().admin);
    // the picked main section is kept by its id — moved up or down, it stays the picked one
    const mains = tree.mains; let at = mains.findIndex((m) => m.id === state.face); if (at < 0) at = 0; const cur = mains[at] || null; state.face = cur ? cur.id : null;
    // the page draws itself at once (IBPages.render): the thing in the member's hand gets the focus back right after it — before the next key
    const refocus = (sel) => { const el = document.querySelector(sel); if (el) el.focus(); };
    const q = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);
    // a new order saved: drawn again from the tree read back (nwrite) and, moved by a key, the same six dots keep the focus (↑ ↓ go on —
    // the kit moves the row before the save, which takes the focus off them); a refusal draws the old order again
    const save = (list, attr) => async (ids) => {
      const kb = state.kb && state.kb.attr === attr ? state.kb.id : null; state.kb = null;
      if (ids.join(',') === list.map((x) => x.id).join(',')) return;
      say(await ST().notifSectionOrder(ids), 'اتحفظ ترتيب الجرس'); redraw(true);
      if (kb) refocus('[' + attr + '="' + q(kb) + '"] [data-grip]');
    };
    const keys = (el, attr) => {
      el.addEventListener('keydown', (e) => { const g = e.target && e.target.closest ? e.target.closest('[data-grip]') : null; const r = g ? g.closest('[' + attr + ']') : null;
        state.kb = r ? { attr, id: r.getAttribute(attr) } : null; }, true);
      el.addEventListener('pointerdown', () => { state.kb = null; }, true);
    };
    const row = (attr, x, kids, o) => h('div', { class: 'nf-row' + (o && o.on ? ' on' : ''), role: 'listitem', [attr]: x.id },
      admin ? K().Grip(x.name) : null, ...kids);
    const counts = (n, subs) => h('span', { class: 'nf-n' }, (subs != null ? subs + ' فرعي · ' : '') + n + ' تنبيه');
    const mainList = h('div', { class: 'nf-list', 'data-nf-mains': '', role: 'list', 'aria-label': 'ترتيب الأقسام الرئيسية في الجرس' },
      mains.map((m, i) => row('data-nf-main', m, [h('button', { type: 'button', class: 'nf-pick', 'aria-pressed': String(i === at), 'data-nf-pick': m.id, title: 'اعرض أقسامه الفرعية',
        onClick: () => { state.face = m.id; redraw(true); refocus('[data-nf-pick="' + q(m.id) + '"]'); } }, h('span', { class: 'nf-i' }, U().Icon(m.icon || 'bell', 'sm')), h('b', null, m.name), counts(activeN(m.subs), m.subs.length))], { on: i === at })));
    const subList = cur ? h('div', { class: 'nf-list', 'data-nf-subs': cur.id, role: 'list', 'aria-label': 'ترتيب الأقسام الفرعية — ' + cur.name },
      h('div', { class: 'nf-row fixed', role: 'listitem', 'data-nf-all': '' }, admin ? h('span', { class: 'nf-lock', title: 'دايمًا الأول' }, U().Icon('lock', 'sm')) : null,
        h('div', { class: 'nf-pick static' }, h('b', null, 'الكل'), h('span', { class: 'nf-n' }, 'دايمًا الأول — كل تنبيهات القسم'))),
      cur.subs.map((x) => row('data-nf-sub', x, [h('div', { class: 'nf-pick static' }, h('b', null, x.name), counts(activeN([x])))])),
      cur.subs.length ? null : h('div', { class: 'nr-empty' }, U().Icon('bell', 'sm'), h('span', null, 'مفيش أقسام فرعية هنا — بتتضاف من «تفاصيل التنبيهات».'))) : null;
    // the bell as it will show: the green list of main sections, and the picked one's «الكل» and sub-sections in their order
    const preview = cur ? h('div', { class: 'nf-pv', 'data-nf-preview': '', role: 'img', 'aria-label': 'شكل الجرس بالترتيب ده: ' + mains.map((m) => m.name).join('، ') },
      h('div', { class: 'nf-pv-b' },
        h('div', { class: 'nf-pv-nav' }, h('b', { class: 'nf-pv-ttl' }, 'الإشعارات'),
          mains.map((m, i) => h('span', { class: 'nf-pv-m' + (i === at ? ' on' : ''), 'data-nf-pv-main': m.id }, U().Icon(m.icon || 'bell', 'sm'), h('span', null, m.name)))),
        h('div', { class: 'nf-pv-main' },
          h('div', { class: 'nf-pv-tabs' }, [h('span', { class: 'nf-pv-t on' }, 'الكل')].concat(cur.subs.map((x) => h('span', { class: 'nf-pv-t', 'data-nf-pv-sub': x.id }, x.name)))),
          h('div', { class: 'nf-pv-cards', 'aria-hidden': 'true' }, [0, 1, 2].map(() => h('span', { class: 'nf-pv-c' }, h('i'), h('i'))))))) : null;
    if (admin) {
      keys(mainList, 'data-nf-main'); K().sortableRows(mainList, 'data-nf-main', save(mains, 'data-nf-main'));
      if (subList && cur) { keys(subList, 'data-nf-sub'); K().sortableRows(subList, 'data-nf-sub', save(cur.subs, 'data-nf-sub')); }
    }
    return h('div', { class: 'nf-face', 'data-nf-face': '' },
      h('p', { class: 'nr-intro' }, U().Icon('bell', 'sm'), h('span', null, admin ? 'ده ترتيب أقسام الجرس في الهيدر — اسحب من النقط الست (أو ↑ ↓ عليها) والترتيب بيتحفظ على طول. كل عضو بيشوف أقسامه بس، بنفس الترتيب.'
        : 'ده ترتيب أقسام الجرس في الهيدر — بيتغيّر من الإدارة بس.')),
      mains.length ? h('div', { class: 'nf-grid' },
        h('div', { class: 'nf-col' }, h('div', { class: 'nr-block-h' }, h('b', null, 'الأقسام الرئيسية'), h('span', null, 'اختار قسم عشان ترتّب أقسامه الفرعية')), mainList),
        h('div', { class: 'nf-col' }, h('div', { class: 'nr-block-h' }, h('b', null, 'الأقسام الفرعية' + (cur ? ' — ' + cur.name : '')), h('span', null, 'بنفس الترتيب في تابات الجرس')), subList),
        h('div', { class: 'nf-col nf-col-pv' }, h('div', { class: 'nr-block-h' }, h('b', null, 'شكلها في الجرس'), h('span', null, 'معاينة — قبل أي تنبيه')), preview))
        : h('div', { class: 'nr-empty' }, U().Icon('bell', 'sm'), h('span', null, 'مفيش أقسام لسه — بتتضاف من «تفاصيل التنبيهات».')));
  }
  // redraw(true) = the same tree drawn again; redraw() = read it again from the server first
  function render(R) {
    const tree = ST() && ST().notifTreeNow ? ST().notifTreeNow() : null;
    const redraw = (local) => { if (local) { R(); return; } ST().notifTree(true).then(() => R()); };
    if (!tree) return [K().Empty('بنحمّل التنبيهات…', '')];
    // the open tab: a main section just added, else the one picked, else the first
    const wanted = state.want ? tree.mains.find((m) => m.name === state.want) : null; if (wanted) { state.tab = wanted.id; state.want = null; }
    let at = tree.mains.findIndex((m) => m.id === state.tab); if (at < 0) at = 0; const active = tree.mains[at];
    // three tabs (Safwat 3 Dec): «تفاصيل التنبيهات» — the tree as it was —, «واجهة التنبيهات» — the bell's order — and «عام» — what holds
    // for every alert: the default numbers and the quiet time (Safwat 22 Dec)
    const views = K().MainTabs({ items: VIEWS.map(([id, label]) => ({ id: 'nf-' + id, label })), active: 'nf-' + state.view, label: 'التنبيهات', onChange: (id) => { state.view = id.slice(3); R(); } });
    views.setAttribute('data-nf-views', ''); views.querySelectorAll('[role=tab]').forEach((b, k) => b.setAttribute('data-nf-view', VIEWS[k][0]));
    if (state.view === 'face') return [views, K().Section('واجهة التنبيهات', [faceView(tree, redraw)], null, { th: false })];
    if (state.view === 'general') return [views, K().Section('رقم التنبيه الافتراضي', [defaultsView(R)], null, { th: false }), K().Section('وقت الهدوء', [quietView(R)], null, { th: false })];
    // «إرسال برّه الجرس» is no longer above the tree (Safwat 3 Dec): the quiet time is in «عام», each alert its channels
    return [views, K().Section('أقسام التنبيهات', [
      h('p', { class: 'nr-intro' }, U().Icon('bell', 'sm'), h('span', null, 'الجرس بيتعرض بنفس التقسيمة دي بالظبط: كل قسم رئيسي مجموعة، وأقسامه الفرعية فلاتر، وتحت كل فرعي تنبيهاته.')),
      summary(tree),
      h('div', { class: 'nr-tree', 'data-nr-tree': '', 'data-set-instant': '' }, tree.mains.length ? [mainTabs(tree.mains, active.id, redraw), mainBox(active, at, tree.mains, redraw)]
        : h('div', { class: 'nr-empty' }, U().Icon('bell', 'sm'), h('span', null, 'مفيش أقسام — «+ قسم رئيسي» يضيف واحد.')))],
      [U().Button({ type: 'primary', icon: 'plus', label: 'قسم رئيسي', attrs: { 'data-nr-add-main': '' }, onClick: () => nameForm('قسم رئيسي جديد', '', (nm) => ST().notifSectionSave({ name: nm }).then((r) => { if (r.ok) { state.want = nm; redraw(); } return r; })) })],
      { th: false }),
      // the saved reports (0195 — Safwat 1 Dec, dec1-requests 4.1): a smart one goes to the bell at its time like an alert, so its list is here
      window.IBReports && window.IBReports.settingsSection ? window.IBReports.settingsSection(() => R()) : null].filter(Boolean);
  }
  const ready = () => !!(ST() && ST().notifTreeNow && ST().notifTreeNow());
  window.IBNotifSettings = { RULE_ICONS, render, ready, ruleForm, ruleDel, ruleToggle, locate, elementsFor, pathText, isAgentsMain };
})();
