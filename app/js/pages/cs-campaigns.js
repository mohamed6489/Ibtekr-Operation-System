/* IBCsCampaigns — «شرايح العملاء» و«الحملات» في خدمة العملاء (صفوت 22 ديسمبر — docs/superpowers/plans/2026-12-22-campaign-safety.md).
   مش كتلة: الكتلة 20 بتنادي create(x) مرة بالحاجات اللي عندها (العملاء وفلترهم وشكل صفهم …) وبترسم اللي بيرجع:
     Segments() / Campaigns()       جسم التابين · editSegment(g, { after }) · addToSegment(ids) · saveAsSegment(ids) · startWizard(pre) · saveDraft()
     wizTitle()                     عنوان الصفحة والمعالج مفتوح: «حملة ‹الاسم›» — بيتغيّر مع الكتابة (القرار 19)
     picker(o)                      بوب أب اختيار العملاء الواحد — عملاء الحملة، واللي هتستبعدهم، والشريحة (وفوقه اسمها): بحث وفلتر صفحة العملاء،
                                    «كلّمونا على واتساب»، «المتحددين بس»، وصف لكل عميل (100 ورا 100)
   مين يستلم = IbtekrCS.audience بنفس أسباب وترتيب cs_campaign_gate (0285)، والبيانات والكتابة IBCS و IBCampaigns، وقواعد منع الحظر وكلامها
   IBCampSafety / IBCampSafetyUI. **أي مكان جديد بيختار عملاء يستخدم picker، وأي سبب جديد يمنع عميل من حملة ياخد كلمته في
   IBCampSafetyUI.SKIP_MANY / SKIP_ONE ومكانه في audience.** */
(function (root) {
  'use strict';
  const STEP = 100;                                  // صفوف العملاء في المرة
  const FILLS = ['اسم_العميل', 'كود_الخصم'];          // المتغيرات اللي المرسِل بيملاها (campaignText)
  const MAX_TEXT = 1024;

  // ---- الساعة بتوقيت القاهرة
  const CAIRO = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function cairoOf(ms) { const p = {}; CAIRO.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; }); return { date: p.year + '-' + p.month + '-' + p.day, at: p.hour + ':' + p.minute }; }
  /** 'YYYY-MM-DD' + 'HH:MM' on Cairo's clock → the instant (ms); its offset is read, never assumed (summer time) — null when either is not one */
  function cairoMs(date, at) {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || '')); const t = /^(\d{2}):(\d{2})$/.exec(String(at || '')); if (!d || !t) return null;
    const want = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]);
    const off = (ms) => { const c = cairoOf(ms); const [y, m, x] = c.date.split('-').map(Number); const [hh, mm] = c.at.split(':').map(Number); return Date.UTC(y, m - 1, x, hh, mm) - Math.floor(ms / 60000) * 60000; };
    return want - off(want - off(want));
  }
  /** what a campaign's text asks for and nobody fills */
  const badVars = (CS, text) => CS.templateVars(text).filter((v) => !FILLS.includes(v));

  function create(x) {
    const U = root.IBUI; const K = root.IBKit; const CS = root.IbtekrCS; const { h, Icon, Button, IconButton } = U;
    const CI = () => root.IBCampaigns; const UX = () => root.IBCampSafetyUI; const RL = () => root.IBCampSafety;
    const { S, st, R, A, C, can, today, done, inSeg, ratingOf, moodOf, moodL, moodTone, moodPick, cuName, Stars, profile, matchFilters, custFilterMenu, custChips, custFilterCount, CUST_CLEAR, filterDesc, lastAct, provName, pickTemplate, TemplateCard } = x;
    const n0 = (n) => K.n0(n || 0);
    const cuN = (n) => (n === 1 ? 'عميل واحد' : n === 2 ? 'عميلين' : n >= 3 && n <= 10 ? n + ' عملاء' : n0(n) + ' عميل');
    const small = (...kids) => h('span', { class: 't-small help' }, ...kids);
    const errLine = (t) => (t ? h('div', { class: 'err-msg', role: 'alert' }, t) : null);
    const go = (hash) => { try { history.replaceState(null, '', '#' + hash); } catch (e) { /* sandbox */ } };
    const segs = () => S.segments;
    const segCustomers = (g) => S.customers.filter((cu) => inSeg(cu, g));
    const segBase = (name) => ({ name, minTotal: '', minOrders: '', moods: [], last: '', lastFrom: '', lastTo: '', ranges: {}, includeUnrated: false, add: [], remove: [], filters: {} });
    const nameTaken = (n, but) => segs().some((g) => !(but && g.id === but.id) && g.name.trim().toLowerCase() === String(n || '').trim().toLowerCase());
    const freeName = (base) => { const b = base.slice(0, 70); let n = b; let i = 2; while (nameTaken(n)) n = b + ' (' + (i++) + ')'; return n; };
    const nameError = (n, but) => { const v = String(n || '').trim(); return !v ? 'اكتب اسم الشريحة' : v.length > 80 ? 'الاسم طويل — لحد 80 حرف' : nameTaken(v, but) ? 'فيه شريحة بنفس الاسم' : ''; };

    // ======================= بوب أب اختيار العملاء =======================
    // o: { title, note, among() عملاء المصدر بس (من غيرها كل العملاء), where كلمة عددهم, picked [ids], lock(cu) ليه مايتحددش, tag(cu) كلمة على صفه,
    //      name: { value, but } خانة اسم الشريحة فوق, wrote: true شيب «كلّمونا على واتساب», empty: true ينفع يتحفظ من غير حد, word / word1 كلمة المتحددين / المتحدد,
    //      ok(n) كلام الزرار, save(ids, { name, desc }) → false = البوب أب يفضل, back الزرار اللي التركيز يرجعله }
    function picker(o) {
      const f = Object.assign(CUST_CLEAR(), { page: 1 }); const chosen = new Set(o.picked || []);
      const pool = (o.among ? o.among() : S.customers).slice().sort((a, b) => lastAct(b) - lastAct(a)); const within = o.among ? new Set(pool.map((cu) => cu.id)) : null;
      const locks = new Map(); if (o.lock) pool.forEach((cu) => { const w = o.lock(cu); if (w) { locks.set(cu.id, w); chosen.delete(cu.id); } });
      const first = [...chosen].sort().join(); const name0 = o.name ? o.name.value || '' : '';
      const wrote = () => (o.wrote ? CI().state().wrote : new Set()); let onlyWrote = false; let only = false; let limit = STEP; let name = name0; let saving = false; let timer = null; let rows = []; let m = null;
      const keep = (cu) => (!within || within.has(cu.id)) && (!onlyWrote || wrote().has(cu.id));
      const read = () => { const hit = new Set(matchFilters(f).filter(keep).map((cu) => cu.id)); rows = pool.filter((cu) => hit.has(cu.id) && (!only || chosen.has(cu.id))); };
      const dirty = () => [...chosen].sort().join() !== first || name.trim() !== name0.trim();
      const srch = h('input', { type: 'search', id: 'cpk-q', placeholder: 'ابحث بالاسم أو رقم التليفون أو رقم الأوردر', 'aria-label': 'بحث في العملاء', autocomplete: 'off' });
      srch.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { f.q = srch.value; again(); }, 200); });
      const menuBox = h('div', { class: 'cpk-menu' }); const chipBox = h('div', { class: 'cpk-chips' }); const sum = h('div', { class: 'cpk-sum' }); const nameBox = h('div', { class: 'cpk-name' });
      const list = h('div', { class: 'cpk-list', role: 'group', 'aria-label': 'العملاء' });
      list.addEventListener('scroll', () => { if (limit < rows.length && list.scrollTop + list.clientHeight > list.scrollHeight - 240) more(); });
      const again = () => { limit = STEP; draw(); list.scrollTop = 0; };
      const more = () => { const from = limit; limit += STEP; const btn = list.querySelector('[data-cpk-more]'); if (btn) btn.remove(); rows.slice(from, limit).forEach((cu) => list.append(Row(cu))); if (rows.length > limit) list.append(moreBtn()); };
      const moreBtn = () => h('button', { type: 'button', class: 'cpk-more', 'data-cpk-more': '', onClick: more }, 'عرض كمان (' + n0(rows.length - limit) + ')');
      // a tick changes its own row, the figures and the button — the list is not drawn again, so nothing moves under the pointer
      function Row(cu) {
        const lock = locks.get(cu.id) || ''; const on = !lock && chosen.has(cu.id); const r = ratingOf(cu); const tag = !lock && o.tag ? o.tag(cu) : '';
        const box = K.Checkbox({ small: true, label: '', checked: on, disabled: !!lock, onChange: (v) => { if (v) chosen.add(cu.id); else chosen.delete(cu.id); const next = Row(cu); row.replaceWith(next); const b = next.querySelector('[role=checkbox]'); if (b) b.focus({ preventScroll: true }); figures(); } });
        box.setAttribute('aria-label', cuName(cu) + (lock ? ' — ' + lock : ''));
        const row = h('label', { class: 'cpk-row' + (on ? ' on' : '') + (lock ? ' off' : ''), 'data-cpk-row': cu.id }, box, U.Avatar(cuName(cu)),
          h('span', { class: 'cpk-who' }, h('b', null, cuName(cu)), h('span', { class: 't-small', dir: 'ltr' }, cu.phone || cu.ig || '—')),
          h('span', { class: 'cpk-meta' }, lock ? K.Tag('neutral', lock) : tag ? K.Tag('gold', tag) : null, r ? Stars(r.stars) : null, K.Tag(moodTone(moodOf(cu)), moodL(cu))));
        return row;
      }
      function figures() {
        const free = rows.filter((cu) => !locks.has(cu.id)); const all = free.length > 0 && free.every((cu) => chosen.has(cu.id)); const n = chosen.size; const nf = custFilterCount(f) || !!f.q || onlyWrote;
        sum.replaceChildren(h('span', null, h('b', { 'data-cpk-count': String(rows.length) }, n0(rows.length)), ' عميل ' + (only ? 'من المتحددين' : nf ? 'بالبحث والفلتر' : o.where || 'في صفحة العملاء')),
          h('span', { class: 'cpk-dot', 'aria-hidden': 'true' }, '·'), h('span', { 'data-cpk-picked': String(n) }, h('b', null, n0(n)), ' ' + (n === 1 ? o.word1 || 'متحدد' : o.word || 'متحددين')),
          ...(wrote().size ? [toggle('كلّمونا على واتساب', onlyWrote, 'data-cpk-wrote', () => { onlyWrote = !onlyWrote; again(); })] : []),
          ...(n || only ? [toggle('المتحددين بس', only, 'data-cpk-only', () => { only = !only; again(); })] : []), h('span', { class: 'grow' }),
          ...(free.length ? [Button({ size: 'sm', label: all ? 'شيل تحديد الكل' : 'حدد الكل (' + n0(free.length) + ')', attrs: { 'data-cpk-all': '' }, onClick: () => { free.forEach((cu) => (all ? chosen.delete(cu.id) : chosen.add(cu.id))); draw(); refocus('[data-cpk-all]'); } })] : []),
          ...(n ? [Button({ size: 'sm', type: 'text', label: 'شيل التحديد', attrs: { 'data-cpk-none': '' }, onClick: () => { chosen.clear(); if (only) { only = false; again(); } else draw(); srch.focus(); } })] : []));
        m.setFooter(Button({ label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: saving ? 'بنحفظ…' : o.ok(n), disabled: saving || (!n && !o.empty), attrs: { 'data-cpk-ok': '' }, onClick: save }));
      }
      const toggle = (label, on, attr, run) => h('button', { type: 'button', class: 'chip-b', 'aria-pressed': String(on), [attr]: '', onClick: () => { run(); refocus('[' + attr + ']'); } }, label);
      const refocus = (sel) => { const b = m.el.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
      function draw() {
        read(); const nf = custFilterCount(f) || !!f.q; const at = list.scrollTop;
        if (srch.value !== (f.q || '') && document.activeElement !== srch) srch.value = f.q || '';
        menuBox.replaceChildren(custFilterMenu(f, () => { again(); refocus('[data-fm-btn]'); }, false, 'camp', keep));
        chipBox.replaceChildren(...(nf ? [custChips(f, rows, again, keep)] : []));
        list.classList.toggle('is-empty', !rows.length);
        list.replaceChildren(...(rows.length ? rows.slice(0, limit).map(Row).concat(rows.length > limit ? [moreBtn()] : []) : [K.Empty(pool.length ? 'مفيش عملاء بالبحث أو الفلتر ده' : 'مفيش عملاء هنا', pool.length ? 'غيّر البحث أو امسح الفلاتر.' : 'اختار مصدر العملاء الأول.')]));
        list.scrollTop = at; figures();
      }
      const nameField = (err) => { nameBox.replaceChildren(U.TextInput({ id: 'cpk-name', label: 'اسم الشريحة', required: true, value: name, error: err, maxlength: 80, placeholder: 'مثلاً: عملاء معرض ديسمبر', onInput: (v) => { name = v; } })); };
      async function save() {
        if (saving) return; if (o.name) { const e = nameError(name, o.name.but); if (e) { nameField(e); refocus('#cpk-name'); return; } }
        const r = o.save([...chosen], { name: name.trim(), desc: [filterDesc(f), onlyWrote ? 'كلّمونا على واتساب' : ''].filter(Boolean).join(' · ') || 'اختيار يدوي' });
        if (r && typeof r.then === 'function') { saving = true; figures(); const ok = await r; saving = false; if (ok === false) { if (m.el.isConnected) figures(); return; } }
        if (m.el.isConnected) m.close();
        if (o.back) setTimeout(() => { const b = document.querySelector(o.back); if (b) b.focus({ preventScroll: true }); });
      }
      const onInfo = () => { if (m && m.el.isConnected) figures(); }; if (o.wrote) { CI().ensure(); document.addEventListener('ib:campaigns', onInfo); } // who wrote to us may come a moment after the popup
      m = U.Modal({ title: o.title, body: [], footer: [], onClose: () => { clearTimeout(timer); document.removeEventListener('ib:campaigns', onInfo); }, canClose: () => { if (saving) return false; if (!dirty()) return true; K.confirm({ title: 'تقفل من غير حفظ؟', text: 'اللي حددته هنا هيضيع.', okLabel: 'اقفل من غير حفظ', okType: 'danger', cancelLabel: 'رجوع', onOk: () => m.close() }); return false; } });
      m.el.classList.add('wide', 'cpk-m');
      if (o.name) nameField('');
      m.setBody(h('div', { class: 'stack cpk', 'data-camp-picker': o.kind || '' }, o.name ? nameBox : null, o.note || null, h('div', { class: 'cpk-bar', 'data-cpk-filters': '' }, h('label', { class: 'search search-field' }, Icon('search', 'sm'), srch), menuBox), chipBox, sum, list));
      draw(); setTimeout(() => { if (m.el.isConnected && !m.el.contains(document.activeElement)) (o.name && !name ? m.el.querySelector('#cpk-name') : srch).focus(); });
      return m;
    }

    // ======================= شرايح العملاء =======================
    const saveSeg = (g, okMsg) => A().saveSegment(g).then((r) => { if (done(r, okMsg)) R(); return r; });
    const openSeg = (id) => { st.tab = 'segments'; st.segs.open = id; st.segs.picked.clear(); go('cs-segments'); };
    /** شريحة جديدة أو تعديل واحدة — نفس بوب أب اختيار عملاء الحملة وفوقه الاسم؛ الشريحة قايمة ثابتة باللي اتعلّموا */
    function editSegment(g0, opt) {
      if (!can().manage) { K.toast('مش مسموح — محتاج صلاحية إدارة خدمة العملاء', 'error'); return null; }
      const g = g0 || null; const after = opt && opt.after; const rules = g && CS.segmentHasRules(g);
      return picker({ kind: 'segment', title: g ? 'تعديل شريحة — ' + g.name : 'شريحة جديدة', picked: g ? segCustomers(g).map((cu) => cu.id) : [], name: { value: g ? g.name : '', but: g }, wrote: true,
        note: rules ? U.InlineNote({ kind: 'warning', children: 'الشريحة دي كانت بشروط (' + CS.segmentLabel(g) + ') — الحفظ هيثبّتها على العملاء المتعلّمين هنا، والعميل الجديد مش هيدخلها لوحده.' }) : null,
        ok: (n) => (g ? 'حفظ الشريحة' : 'اعمل الشريحة') + ' (' + cuN(n) + ')',
        save: async (ids, v) => { const r = await A().saveSegment(Object.assign(segBase(v.name), g ? { id: g.id } : {}, { add: ids })); if (!done(r)) return false;
          K.toast(g ? 'اتحفظت الشريحة — ' + cuN(ids.length) : 'اتعملت شريحة «' + v.name + '» فيها ' + cuN(ids.length), 'success');
          if (after) after(r.segment); else if (!g) openSeg(r.segment.id); R(); return true; } });
    }
    function delSegment(g) {
      const used = S.campaigns.filter((k) => k.segId === g.id && k.status === 'مسودة').length;
      K.confirm({ title: 'مسح شريحة «' + g.name + '»؟', text: 'الشريحة بس هتتمسح — العملاء والتقييمات مش هيتأثروا.' + (used ? ' فيه ' + used + ' مسودة حملة عليها هتبقى من غير عملاء.' : ''), okLabel: 'امسح الشريحة', okType: 'danger',
        onOk: async () => { const r = await A().deleteSegment(g.id); if (!done(r, 'اتمسحت الشريحة')) return; st.cust.seg = ''; if (st.segs.open === g.id) st.segs.open = ''; R(); } });
    }
    const NEW_SEG = '__new';
    function addToSegment(ids) {
      const L = segs();
      K.form({ title: 'إضافة ' + cuN(ids.length) + ' لشريحة', values: { seg: L[0] ? L[0].id : NEW_SEG, newName: '' },
        fields: (ff, e, set) => [K.field.select('seg', 'الشريحة', L.map((g) => ({ value: g.id, label: g.name + ' · ' + cuN(segCustomers(g).length) })).concat([{ value: NEW_SEG, label: '+ إضافة شريحة جديدة' }]), ff, e, (k, v) => set(k, v, true), { required: true }),
          ff.seg === NEW_SEG ? K.field.text('newName', 'اسم الشريحة', ff, e, set, { required: true, maxlength: 80, placeholder: 'مثلاً: عملاء معرض ديسمبر' }) : null],
        validate: (ff) => { if (!ff.seg) return { seg: 'اختار شريحة' }; const e = ff.seg === NEW_SEG ? nameError(ff.newName) : ''; return e ? { newName: e } : {}; },
        submitLabel: 'ضيف للشريحة',
        submit: async (ff) => {
          const made = ff.seg === NEW_SEG; const g = made ? segBase(String(ff.newName).trim()) : Object.assign({}, L.find((q) => q.id === ff.seg));
          const inIt = new Set(made ? [] : segCustomers(g).map((cu) => cu.id)); const fresh = ids.filter((id) => !inIt.has(id));
          g.add = [...new Set((g.add || []).concat(fresh))]; g.remove = (g.remove || []).filter((id) => !ids.includes(id));
          const r = await A().saveSegment(g); if (!done(r)) return;
          st.cust.picked.clear(); K.toast(made ? 'اتعملت شريحة «' + g.name + '» فيها ' + cuN(fresh.length) : fresh.length ? 'اتضاف ' + cuN(fresh.length) + ' لـ «' + g.name + '»' : 'كلهم في الشريحة أصلاً', 'success'); R(); } });
    }
    function saveAsSegment(ids) {
      const desc = [filterDesc(st.cust), (st.cust.provs || []).length ? 'المحافظة: ' + st.cust.provs.map(provName).join('، ') : ''].filter(Boolean).join(' · ');
      K.form({ title: 'حفظ ' + cuN(ids.length) + ' كشريحة جديدة', values: { name: '' }, note: U.InlineNote({ children: 'قايمة ثابتة بالعملاء دول بس' + (desc ? ' (اخترتهم بـ ' + desc + ')' : '') + ' — تقدر تضيف أو تشيل بعدين من «شرايح العملاء».' }),
        fields: (ff, e, set) => [K.field.text('name', 'اسم الشريحة', ff, e, set, { required: true, maxlength: 80, placeholder: 'مثلاً: عملاء معرض ديسمبر' })],
        validate: (ff) => { const e = nameError(ff.name); return e ? { name: e } : {}; }, submitLabel: 'حفظ الشريحة',
        submit: async (ff) => { const g = Object.assign(segBase(String(ff.name).trim()), { add: ids.slice() }); const r = await A().saveSegment(g); if (!done(r)) return;
          st.cust.picked.clear(); K.toast('اتعملت شريحة «' + g.name + '» فيها ' + cuN(ids.length), 'success'); openSeg(r.segment.id); R(); } });
    }
    function removeFromSegment(g, ids) {
      const n = Object.assign({}, g, { add: (g.add || []).filter((id) => !ids.includes(id)), remove: CS.segmentHasRules(g) ? [...new Set((g.remove || []).concat(ids))] : [] });
      if (!CS.segmentHasRules(n) && !n.add.length) { K.toast('مينفعش الشريحة تفضى — امسحها من ⋮ لو مش محتاجها', 'error'); return; }
      st.segs.picked.clear(); saveSeg(n, 'اتشال ' + cuN(ids.length) + ' من «' + g.name + '»');
    }

    // ---- شيت فيه أرقام موبايل → العملاء بتوعنا (IbtekrCS.matchSheet)
    const loadXLSX = () => (root.XLSX ? Promise.resolve(root.XLSX) : new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'js/vendor/xlsx.full.min.js'; sc.onload = () => res(root.XLSX); sc.onerror = rej; document.head.append(sc); }));
    const SHEET_SAMPLE = '﻿الاسم,الموبايل\nنهى عبد الرحمن,01012345678\nعميل جديد,01099999999\n';
    function readSheetFile(file, cb) {
      const end = (text) => { const X = root.IbtekrDataX; cb(Object.assign({ name: file.name }, CS.matchSheet(X.parseCSV(text), S.customers))); };
      if (/\.(xlsx|xls)$/i.test(file.name)) loadXLSX().then((XL) => file.arrayBuffer().then((buf) => { const wb = XL.read(buf, { type: 'array' }); end(XL.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]], { FS: '\t' })); })).catch(() => cb({ name: file.name, error: 'معرفناش نقرا ملف Excel هنا — احفظه CSV وارفعه تاني.', matched: [], missing: [], newRows: [], total: 0 }));
      else file.text().then(end);
    }
    const sheetNote = (res) => (res.error ? U.InlineNote({ kind: 'error', children: res.error }) : U.InlineNote({ kind: res.missing.length || res.invalid ? 'warning' : null, children: h('span', { 'data-sheet-res': '' }, 'لقينا ' + cuN(res.matched.length) + ' من ' + res.total + ' صف (عمود «' + res.header + '»)' + (res.missing.length ? ' · ' + res.missing.length + ' رقم مش عندنا: ' + res.missing.slice(0, 5).join('، ') + (res.missing.length > 5 ? '…' : '') : '') + (res.invalid ? ' · ' + res.invalid + ' رقم مش صحيح' : '')) }));
    const fileInput = (id, onFile) => { const inp = h('input', { type: 'file', id, class: 'sr-file', accept: '.csv,.tsv,.txt,.xlsx,.xls', onChange: () => { if (inp.files[0]) readSheetFile(inp.files[0], onFile); } }); return inp; };
    const sampleBtn = () => Button({ size: 'sm', type: 'text', icon: 'download', label: 'نزّل نموذج الشيت', onClick: () => K.saveFile('نموذج-عملاء.csv', SHEET_SAMPLE, 'text/csv') });
    function sheetIntoSegment(g) {
      let res = null; let m = null;
      const draw = () => {
        m.setBody(h('div', { class: 'stack' }, h('label', { class: 'drop cp-drop', for: 'seg-file' }, Icon('upload'), h('b', null, res && res.name ? 'غيّر الشيت (' + res.name + ')' : 'ارفع شيت العملاء'), h('small', null, 'Excel أو CSV · لازم يكون فيه عمود «الموبايل» — بنطابق بالرقم'), fileInput('seg-file', (r) => { res = r; draw(); })),
          h('div', { class: 'row-f' }, sampleBtn()), res ? sheetNote(res) : null));
        const n = res && res.matched ? res.matched.length : 0;
        m.setFooter(Button({ label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', label: 'ضيف ' + cuN(n), disabled: !n, attrs: { 'data-seg-sheet-ok': '' }, onClick: () => { const ids = res.matched; m.close(); saveSeg(Object.assign({}, g, { add: [...new Set((g.add || []).concat(ids))], remove: (g.remove || []).filter((id) => !ids.includes(id)) }), 'اتضاف ' + cuN(n) + ' من الشيت لـ «' + g.name + '»'); } }));
      };
      m = U.Modal({ title: 'إضافة عملاء من شيت — «' + g.name + '»', body: [], footer: [] }); draw();
    }

    const canGet = (cu) => !!cu.phone && cu.consent !== false && !cu.blocked; // «يقدر يستلم حملات»: موبايل، موافق، مش محظور
    const whoCell = (cu) => h('button', { type: 'button', class: 'who-cell', onClick: () => profile(cu) }, U.Avatar(cuName(cu)), h('span', null, h('b', null, cuName(cu)), h('span', { class: 't-small', dir: 'ltr' }, cu.phone || cu.ig || '—')));
    function Segments() {
      const L = segs(); const open = L.find((g) => g.id === st.segs.open); const manage = can().manage;
      if (open) {
        const rows = segCustomers(open); const picked = [...st.segs.picked].filter((id) => rows.some((cu) => cu.id === id)); const get = rows.filter(canGet).length;
        return [h('div', { class: 'toolbar' }, Button({ type: 'text', label: '‹ كل الشرايح', attrs: { 'data-seg-back': '' }, onClick: () => { st.segs.open = ''; st.segs.picked.clear(); R(); } }), h('b', null, open.name), K.Tag('brand', cuN(rows.length)), rows.length > get ? K.Tag('neutral', cuN(rows.length - get) + (rows.length - get === 1 ? ' مايستلمش' : ' مايستلموش') + ' حملات') : null, h('span', { class: 'grow' }),
          manage && rows.length ? Button({ size: 'sm', icon: 'megaphone', label: 'حملة للشريحة دي', attrs: { 'data-seg-camp': '' }, onClick: () => startWizard({ src: 'saved', segId: open.id }) }) : null),
          CS.segmentHasRules(open) ? U.InlineNote({ children: 'شريحة بشروط: ' + CS.segmentLabel(open) }) : null,
          picked.length ? h('div', { class: 'bulk', role: 'region', 'aria-label': 'إجراءات جماعية' }, h('b', null, picked.length + ' عملاء متحددين'), h('span', { class: 'grow' }),
            manage ? Button({ size: 'sm', type: 'danger', label: 'شيل من الشريحة', attrs: { 'data-seg-rm': '' }, onClick: () => removeFromSegment(open, picked) }) : null,
            IconButton({ icon: 'close', label: 'إلغاء التحديد', onClick: () => { st.segs.picked.clear(); R(); } })) : null,
          K.TableSection({ title: 'عملاء الشريحة', noun: ['عميل', 'العملاء'],
            actions: manage ? [Button({ type: 'brand', size: 'sm', icon: 'edit', label: 'تعديل العملاء والاسم', attrs: { 'data-seg-edit': '' }, onClick: () => editSegment(open) }), Button({ size: 'sm', icon: 'upload', label: 'إضافة من شيت', attrs: { 'data-seg-sheet': '' }, onClick: () => sheetIntoSegment(open) })] : [],
            body: rows.length ? U.Table({ headers: [K.Checkbox({ small: true, label: '', checked: !!rows.length && picked.length === rows.length, onChange: (v) => { rows.forEach((cu) => (v ? st.segs.picked.add(cu.id) : st.segs.picked.delete(cu.id))); R(); } }), 'العميل', 'تقييم العميل', 'الأوردرات', 'إجمالي الشراء', 'التقييم', 'الحملات', ''],
              rows: rows.map((cu) => { const r = ratingOf(cu); return [
                K.Checkbox({ small: true, label: '', checked: st.segs.picked.has(cu.id), onChange: (v) => { if (v) st.segs.picked.add(cu.id); else st.segs.picked.delete(cu.id); R(); } }),
                whoCell(cu), moodPick(cu), K.Num(String(cu.orders)), cu.total ? K.Num(K.n0(cu.total) + ' ج.م') : '—', r ? Stars(r.stars) : '—',
                canGet(cu) ? K.Tag('success', 'يستلم') : K.Tag('neutral', UX().SKIP_ONE[!cu.phone ? 'phone' : cu.blocked ? 'blocked' : 'opted_out']),
                K.RowMenu([{ label: 'الملف الكامل', run: () => profile(cu) }, manage ? { label: 'شيل من الشريحة', danger: true, run: () => removeFromSegment(open, [cu.id]) } : null].filter(Boolean), 'إجراءات ' + cu.name)]; }) })
              : K.Empty('الشريحة فاضية', 'اختار عملاءها من صفحة العملاء.', manage ? Button({ type: 'primary', label: 'اختار العملاء', onClick: () => editSegment(open) }) : null) })].filter(Boolean);
      }
      const people = (ids) => [...new Set(L.filter((g) => ids.includes(g.id)).flatMap((g) => segCustomers(g).map((c) => c.id)))];
      const SB = K.Bulk({ key: 'cs-segs', ids: L.map((g) => g.id), noun: 'شريحة', render: R, actions: [
        manage ? { id: 'camp', label: 'حملة على المحدد', icon: 'send', run: (ids) => { SB.clear(); startWizard({ fromIds: people(ids), pickDesc: 'من ' + (ids.length === 1 ? 'شريحة' : ids.length + ' شرايح') }); } } : null,
        manage ? { id: 'merge', label: 'دمج في شريحة جديدة', icon: 'plus', run: (ids, end) => { const gs = L.filter((g) => ids.includes(g.id)); if (gs.length < 2) { K.toast('اختار شريحتين أو أكتر للدمج', 'error'); return; }
          K.form({ title: 'دمج ' + gs.length + ' شرايح في شريحة جديدة', values: { name: gs.map((g) => g.name).join(' + ').slice(0, 80) }, submitLabel: 'اعمل الشريحة', note: h('p', { class: 't-small help', style: 'margin:0' }, 'الشريحة الجديدة فيها كل عملاء الشرايح دي دلوقتي (' + cuN(people(ids).length) + ') — الشرايح الأصلية مش هتتمسح.'), fields: (f, e, set) => [K.field.text('name', 'اسم الشريحة', f, e, set, { required: true, maxlength: 80 })], validate: (f) => { const e = nameError(f.name); return e ? { name: e } : {}; }, submit: async (f) => { const r = await A().saveSegment(Object.assign(segBase(f.name.trim()), { add: people(ids) })); if (done(r)) end('اتعملت شريحة «' + f.name.trim() + '»'); } }); } } : null,
        { id: 'export', label: 'تصدير العملاء', icon: 'download', run: (ids, end) => { const cs = [...new Map(L.filter((g) => ids.includes(g.id)).flatMap((g) => segCustomers(g).map((c) => [c.id, [g.name, c.name, c.phone || '', moodL(c), c.orders, c.total || 0]]))).values()]; K.xlsxExport('ibtekr-segments-' + today() + '.xlsx', 'عملاء الشرايح', [['الشريحة', 'العميل', 'الموبايل', 'تقييم العميل', 'الأوردرات', 'إجمالي الشراء']].concat(cs)); end(); } },
        manage ? { id: 'del', label: 'مسح', icon: 'trash', danger: true, run: (ids, end) => K.confirm({ title: 'مسح ' + ids.length + ' شرايح؟', text: 'الشرايح بس هتتمسح — العملاء والتقييمات والحملات اللي اتبعتت مش هيتأثروا.', okLabel: 'امسح', okType: 'danger', onOk: async () => { for (const id of ids) await A().deleteSegment(id); end('اتمسحت ' + ids.length + ' شرايح'); R(); } }) } : null].filter(Boolean) });
      return [K.TableSection({ title: 'شرايح العملاء', noun: ['شريحة', 'الشرايح'], sub: 'قوايم عملاء بأسامي — بتختار منها وإنت بتعمل حملة',
        actions: manage ? [Button({ type: 'brand', size: 'sm', icon: 'plus', label: 'شريحة جديدة', attrs: { 'data-seg-new': '' }, onClick: () => editSegment() })] : [],
        body: L.length ? [SB.bar(), U.Table({ headers: [SB.head(), 'الشريحة', 'عملاء', 'يقدروا يستلموا حملات', 'حملات عليها', ''],
          rows: L.map((g) => { const cs = segCustomers(g); return [SB.box(g.id, g.name), h('button', { type: 'button', class: 'who-cell', 'data-seg-open': g.id, onClick: () => { st.segs.open = g.id; st.segs.picked.clear(); R(); } }, h('span', null, h('b', null, g.name), CS.segmentHasRules(g) ? h('span', { class: 't-small' }, 'بشروط: ' + CS.segmentLabel(g)) : null)),
            K.Num(String(cs.length)), K.Num(String(cs.filter(canGet).length)), K.Num(String(S.campaigns.filter((k) => k.segId === g.id).length)),
            K.RowMenu([{ label: 'فتح الشريحة', run: () => { st.segs.open = g.id; R(); } }, manage ? { label: 'تعديل العملاء والاسم', run: () => editSegment(g) } : null, manage ? { label: 'إضافة من شيت', run: () => sheetIntoSegment(g) } : null, manage ? { label: 'حملة للشريحة دي', run: () => startWizard({ src: 'saved', segId: g.id }) } : null, manage ? { label: 'مسح الشريحة', danger: true, run: () => delSegment(g) } : null].filter(Boolean), 'إجراءات ' + g.name)]; }) })]
          : K.Empty('مفيش شرايح لسه', 'اختار عملاء من صفحة العملاء واديهم اسم — وتستعملهم في الحملات على طول.', manage ? Button({ type: 'primary', label: 'شريحة جديدة', onClick: () => editSegment() }) : null) })];
    }

    // ======================= الأرقام والإرسال =======================
    const USE_W = { both: 'تنبيهات ورد آلي', alerts: 'تنبيهات', auto: 'رد آلي', none: 'حملات بس' };
    const ALSO_W = { both: 'شات العملاء والتنبيهات والرد الآلي', alerts: 'شات العملاء والتنبيهات', auto: 'شات العملاء والرد الآلي' }; // اللي بيقف مع الرقم لو اتحظر («حملات بس» = مفيش)
    const connected = (c) => !!c && c.status === 'connected';
    const campNums = () => CI().numbers().filter((c) => c.campaigns);
    const bestNumber = () => { const l = campNums(); return (l.find(connected) || l[0] || {}).id || ''; };
    // صفوت 23 ديسمبر (القرار 18): الأدمن بيختار أي رقم عملاء من «تطلع من رقم» على طول، والرقم بياخد «الحملات» وقت ما الحملة تتأكد (launch) مش
    // وقت الاختيار؛ وغير الأدمن من الأرقام اللي عليها «الحملات» بس (cs_wa_number_jobs_set للأدمن)
    const mayUse = (c) => !!c && (c.campaigns === true || can().admin);
    const numOf = (w) => CI().numbers().find((c) => c.id === w.channel) || null;
    const NO_NUM = 'مفيش رقم واتساب للعملاء — ضيفه من «الإعدادات › الربط بالمنصات › واتساب».';
    const isMeta = (w) => { const c = numOf(w); return !!c && c.kind === 'meta'; };
    const lineTag = (c) => (connected(c) ? K.Tag('success', 'متصل') : K.Tag('orange', 'مش متصل'));
    /** «أرقام الحملات» (الأدمن): «الحملات» على أنهي أرقام (cs_wa_number_jobs_set) — نفس الاختيار اللي في «الربط بالمنصات › واتساب» */
    function jobsPopup() {
      const m = U.Modal({ title: 'الحملات تطلع من أنهي رقم؟', body: [], footer: [] }); let busy = '';
      const flip = async (c, on) => { if (busy) return; if (!on && c.uses === 'none') { K.toast('الرقم ده للحملات بس — غيّر شغلانته من «الإعدادات › الربط بالمنصات › واتساب»', 'error'); return; }
        busy = c.id; draw(); const r = await CI().setJobs(c.id, c.uses || 'both', on); busy = ''; if (done(r, on ? 'الحملات بقت تقدر تطلع من «' + c.name + '»' : 'الحملات اتشالت من «' + c.name + '»')) R(); if (m.el.isConnected) draw(); };
      const draw = () => { const L = CI().numbers();
        m.setBody(h('div', { class: 'stack', 'data-camp-jobs': '' }, U.InlineNote({ children: 'الأحسن رقم لوحده للحملات: لو واتساب حظره، رقم خدمة العملاء والتنبيهات يفضل شغّال.' }),
          L.length ? L.map((c) => h('div', { class: 'csj-row', 'data-camp-job': c.id }, h('div', { class: 'csj-who' }, h('b', null, c.name), h('span', { class: 'r' }, lineTag(c), h('span', { class: 't-small help' }, (c.kind === 'meta' ? 'على Meta' : 'بالـ QR') + ' · ' + USE_W[c.uses || 'both']))),
            K.Switch({ id: 'csj-' + c.id, label: 'الحملات', checked: c.campaigns === true, disabled: busy === c.id, onChange: (v) => flip(c, v) }))) : K.Empty('مفيش رقم واتساب للعملاء', 'ضيفه من «الإعدادات › الربط بالمنصات › واتساب».')));
        m.setFooter(Button({ type: 'primary', label: 'تمام', onClick: () => m.close() })); };
      draw(); return m;
    }
    function askLive(on) {
      const wait = S.campaigns.filter((k) => k.status === 'شغالة' || k.status === 'مجدولة').length; const nums = campNums();
      K.confirm({ title: on ? 'تشغّل إرسال الحملات؟' : 'تقفل إرسال الحملات؟',
        text: on ? (wait ? 'فيه ' + (wait === 1 ? 'حملة' : wait + ' حملات') + ' مجدولة هتبدأ في ميعادها' : 'أي حملة تتجدول بعد كده هتتبعت') + (nums.length ? ' من «' + nums.map((c) => c.name).join('» و«') + '»' : '') + '، بسرعة ومواعيد «إعدادات منع الحظر».' : 'أي حملة شغّالة هتقف مكانها، وتكمّل لما تشغّله تاني.',
        okLabel: on ? 'شغّل الإرسال' : 'اقفل الإرسال', okType: on ? 'primary' : 'danger', cancelLabel: 'رجوع', onOk: async () => { const r = await CI().setLive(on); done(r, on ? 'إرسال الحملات اشتغل' : 'إرسال الحملات اتقفل'); R(); } });
    }
    const named = (el, label) => { const b = el.querySelector('[role=switch]'); if (b) b.setAttribute('aria-label', label); return el; };
    const missingNote = () => U.InlineNote({ kind: 'warning', children: 'الحملات محتاجة تحديث قاعدة البيانات (0285) عشان تتبعت — المسودات بتتحفظ عادي.' });
    /** «إرسال الحملات»: شغّال ولا مقفول، من أنهي رقم، بعت كام النهارده، و«إعدادات منع الحظر» */
    function StateCard() {
      const I = CI().ensure(); const s = CI().safety(); const nums = campNums(); const admin = can().admin; const any = CI().numbers().length > 0;
      const card = (...kids) => h('section', { class: 'card pad csc-state', 'data-camp-state': I.live ? 'on' : 'off', 'data-pn-id': 'camp-state', 'data-pn-label': 'إرسال الحملات', 'data-pn-kind': 'قسم' }, kids);
      if (I.missing) return card(missingNote());
      const numLine = (c) => { const p = I.pace[c.id] || {}; const day = Number(p.day) || 0;
        return h('li', { 'data-camp-number': c.id }, Icon('whatsapp', 'sm'), h('b', null, c.name), lineTag(c), small(c.kind === 'meta' ? 'على Meta — بقالب معتمد' : 'النهارده ' + n0(day) + (s.on ? ' من ' + n0(s.perDay) : '') + ' رسالة')); };
      return card(h('div', { class: 'csc-top' }, h('span', { class: 'csf-badge' + (I.live ? '' : ' off') }, Icon('megaphone', 'sm')),
        h('div', { class: 'grow' }, h('h2', { class: 't-h5' }, 'إرسال الحملات'), h('div', { class: 't-small help' }, !I.ready ? 'بنحمّل حالة الإرسال…' : I.live ? 'شغّال — أي حملة ميعادها بييجي بتتبعت لوحدها' : 'مقفول — مفيش حملة بتتبعت' + (admin ? '' : '، والأدمن بيشغّله'))),
        admin ? h('div', { class: 'csc-sw' }, named(K.Switch({ id: 'camp-live', label: I.live ? 'شغّال' : 'مقفول', checked: I.live, disabled: !I.ready, onChange: askLive }), 'إرسال الحملات')) : K.Tag(I.live ? 'success' : 'neutral', I.live ? 'شغّال' : 'مقفول')),
        nums.length ? h('ul', { class: 'csc-nums' }, nums.map(numLine)) : I.ready ? U.InlineNote({ kind: admin && any ? '' : 'warning', children: !admin ? 'مفيش رقم عليه «الحملات» لسه — الأدمن بيختاره.' : any ? 'الرقم بتختاره وإنت بتعمل الحملة — من «تطلع من رقم».' : NO_NUM }) : null,
        h('div', { class: 'csc-acts' }, Button({ size: 'sm', icon: 'sliders', label: 'إعدادات منع الحظر', attrs: { 'data-safe-open': '' }, onClick: () => UX().open({ onSaved: R }) }), admin && any ? Button({ size: 'sm', type: 'text', label: 'أرقام الحملات', attrs: { 'data-camp-jobs-open': '' }, onClick: jobsPopup }) : null, small(RL().describe(s).slice(0, 2).join(' · '))));
    }

    // ======================= الحملات =======================
    const TONE = { 'خلصت': 'success', 'مجدولة': 'info', 'شغالة': 'brand', 'مسودة': 'neutral', 'متوقفة': 'orange' };
    const pctS = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
    const oOf = (k) => { const o = CI().state().orders; return o ? o[k.id] || [0, 0] : null; }; // [أوردرات, إيراد] في خلال 7 أيام — null من غير صلاحية الأوردرات
    const ordN = (k) => { const o = oOf(k); return o ? Number(o[0]) || 0 : 0; }; const ordT = (k) => { const o = oOf(k); return o ? Number(o[1]) || 0 : 0; };
    const setStatus = (k, status, msg) => A().setCampaignStatus(k.id, status).then((r) => { if (done(r, msg)) { CI().load(true); R(); } });
    const openCamp = (id) => { st.campaign = id; st.recFilter = ''; R(); root.scrollTo(0, 0); };
    const copyOf = (k) => { const c = fromCampaign(k); delete c.date; delete c.at; return Object.assign(c, { id: null, name: (k.name + ' (نسخة)').slice(0, 120), when: 'schedule' }); }; // its own day, not the old one's
    function sentRows() {
      const list = S.campaigns.filter((k) => k.sent).map((k) => ({ id: k.id, name: k.name, sent: k.sent, delivered: k.delivered, read: k.read, replies: k.replies, orders: ordN(k), revenue: ordT(k) }));
      const tot = list.reduce((a, q) => { ['sent', 'delivered', 'read', 'replies', 'orders', 'revenue'].forEach((c) => { a[c] += q[c] || 0; }); return a; }, { sent: 0, delivered: 0, read: 0, replies: 0, orders: 0, revenue: 0 }); return { list, tot };
    }
    function campDetail(focus) {
      const { list, tot } = sentRows();
      const title = { sent: 'رسايل اتبعتت — ' + n0(tot.sent), read: 'نسبة القراءة — ' + pctS(tot.read, tot.delivered), replies: 'ردود — ' + n0(tot.replies), orders: 'أوردرات من الحملات — ' + n0(tot.orders) }[focus];
      const summary = { sent: [{ label: 'اتبعتت', value: n0(tot.sent) }, { label: 'اتسلمت', value: n0(tot.delivered) }, { label: 'لسه ما اتسلمتش', value: n0(tot.sent - tot.delivered) }], read: [{ label: 'اتقرت', value: n0(tot.read) }, { label: 'من اللي اتسلمت', value: n0(tot.delivered) }, { label: 'النسبة', value: pctS(tot.read, tot.delivered) }], replies: [{ label: 'ردود', value: n0(tot.replies) }, { label: 'من اللي قروا', value: pctS(tot.replies, tot.read) }], orders: [{ label: 'أوردرات', value: n0(tot.orders) }, { label: 'الإيراد', value: n0(tot.revenue) + ' ج.م' }, { label: 'متوسط الأوردر', value: n0(tot.revenue / (tot.orders || 1)) + ' ج.م' }] }[focus];
      const row = (q) => [q.name, n0(q.sent), n0(q.delivered), n0(q.read), n0(q.replies), n0(q.orders), n0(q.revenue) + ' ج.م'];
      return { title, sub: 'كل حملة اتبعتت · اضغط على الحملة يفتح تفاصيلها', summary, headers: ['الحملة', 'اتبعتت', 'اتسلمت', 'اتقرت', 'ردود', 'أوردرات', 'الإيراد'], rows: list.map(row).concat(list.length ? [row(Object.assign({ name: 'الإجمالي' }, tot))] : []), onRow: (i) => { const q = list[i]; if (q) { st.tab = 'campaigns'; openCamp(q.id); } }, empty: 'لسه مفيش حملات اتبعتت.', source: 'رسايل الحملات وردودها · والأوردرات = أوردرات المستلمين في خلال 7 أيام من الرسالة (من غير الملغي والمرتجع)' };
    }
    const stopLine = (k) => (k.status === 'متوقفة' && k.stopped ? 'وقفت لوحدها: ' + (RL().STOP_WHY[k.stopped] || k.stopped) : '');
    function Campaigns() {
      if (st.wiz) return Wizard();
      if (st.campaign) { const k = S.campaigns.find((q) => q.id === st.campaign); if (k) return Details(k); st.campaign = null; }
      const list = S.campaigns; const manage = can().manage; const { tot } = sentRows(); const I = CI().ensure(); const seeOrders = !!I.orders;
      const pick = (ids) => list.filter((k) => ids.includes(k.id));
      const each = async (l, status) => { let n = 0; for (const k of l) { const r = await A().setCampaignStatus(k.id, status); if (r.ok) n += 1; } return n; };
      const CB = K.Bulk({ key: 'cs-camps', ids: list.map((k) => k.id), noun: 'حملة', render: R, actions: [
        manage ? { id: 'pause', label: 'إيقاف مؤقت', icon: 'eyeoff', run: async (ids, end) => { const l = pick(ids).filter((k) => ['شغالة', 'مجدولة'].includes(k.status)); if (!l.length) { K.toast('مفيش حملة شغالة أو مجدولة في المحدد', 'error'); return; } end('اتوقفت ' + await each(l, 'متوقفة') + ' حملة مؤقتًا'); R(); } } : null,
        manage ? { id: 'resume', label: 'استئناف', icon: 'refresh', run: async (ids, end) => { const l = pick(ids).filter((k) => k.status === 'متوقفة'); if (!l.length) { K.toast('مفيش حملة متوقفة في المحدد', 'error'); return; } end('رجعت ' + await each(l, 'مجدولة') + ' حملة'); R(); } } : null,
        manage ? { id: 'dup', label: 'نسخ كمسودة', icon: 'copy', run: async (ids, end) => { for (const k of pick(ids)) await A().saveCampaign(Object.assign({}, k, { id: null, name: (k.name + ' (نسخة)').slice(0, 120), status: 'مسودة', scheduledAt: null })); end('اتعمل ' + ids.length + ' نسخة كمسودة'); R(); } } : null,
        { id: 'export', label: 'تصدير', icon: 'download', run: (ids, end) => { K.xlsxExport('ibtekr-campaigns-' + today() + '.xlsx', 'الحملات', [['الحملة', 'الشريحة', 'الحالة', 'اتبعتت', 'اتسلمت', 'اتقرت', 'ردود', 'ماتبعتلهمش', 'ما اتبعتتش', 'أوردرات', 'الإيراد']].concat(pick(ids).map((k) => [k.name, k.seg, k.status, k.sent, k.delivered, k.read, k.replies, k.skipped + k.optedOut, k.failed, ordN(k), ordT(k)]))); end(); } },
        manage ? { id: 'del', label: 'مسح المسودات', icon: 'trash', danger: true, run: (ids, end) => { const l = pick(ids).filter((k) => k.status === 'مسودة'); if (!l.length) { K.toast('المسح للمسودات بس — الحملات اللي اتجدولت أو اتبعتت بتفضل في السجل', 'error'); return; } K.confirm({ title: 'مسح ' + l.length + ' مسودة؟', text: l.map((k) => k.name).join(' · '), okLabel: 'امسح', okType: 'danger', onOk: async () => { for (const k of l) await A().deleteCampaign(k.id); end('اتمسحت ' + l.length + ' مسودة'); R(); } }); } } : null].filter(Boolean) });
      const row = (k) => { const why = stopLine(k); const wait = UX().waitLine(k, S.channels[k.channel]);
        return [CB.box(k.id, k.name), h('button', { type: 'button', class: 'who-cell', 'data-camp-open': k.id, onClick: () => openCamp(k.id) }, h('span', null, h('b', null, k.name), h('span', { class: 't-small' + (why ? ' csc-why' : '') }, why || (wait ? wait.short || wait.text : k.sub)))), (k.seg || '—') + ' · ' + n0(k.size), K.Tag(TONE[k.status] || 'neutral', k.status),
          K.Num(k.sent ? n0(k.sent) : '—'), K.Num(k.read ? n0(k.read) : '—'), K.Num(k.replies ? n0(k.replies) : '—')].concat(seeOrders ? [K.Num(ordN(k) ? n0(ordN(k)) : '—'), ordT(k) ? K.Num(n0(ordT(k)) + ' ج.م') : '—'] : [],
          [K.RowMenu([{ label: 'التفاصيل', run: () => openCamp(k.id) }, manage && k.status === 'مسودة' ? { label: 'تكملة التعديل', run: () => startWizard(fromCampaign(k)) } : null, manage && ['شغالة', 'مجدولة'].includes(k.status) ? { label: 'إيقاف مؤقت', run: () => setStatus(k, 'متوقفة', 'اتوقفت مؤقتًا') } : null, manage && k.status === 'متوقفة' ? { label: 'تكملة الإرسال', run: () => setStatus(k, 'مجدولة', 'رجعت تكمّل') } : null, manage ? { label: 'نسخ كحملة جديدة', run: () => startWizard(copyOf(k)) } : null].filter(Boolean), 'إجراءات ' + k.name)]); };
      return [StateCard(),
        h('div', { class: 'cards' }, K.Stat('رسايل اتبعتت', n0(tot.sent), 'رسالة', 'من كل الحملات', 'positive', () => campDetail('sent')), K.Stat('نسبة القراءة', tot.delivered ? String(Math.round(tot.read / tot.delivered * 100)) : '—', '%', 'من الرسايل اللي اتسلمت', 'positive', () => campDetail('read')), K.Stat('ردود', n0(tot.replies), 'رد', tot.read ? pctS(tot.replies, tot.read) + ' من اللي قروا' : '—', undefined, () => campDetail('replies')),
          seeOrders ? K.Stat('أوردرات من الحملات', n0(tot.orders), 'أوردر', 'إيراد ' + n0(tot.revenue) + ' ج.م', 'positive', () => campDetail('orders')) : null),
        list.length ? h('section', { class: 'card tbl-card', 'data-th-noun': 'حملة|الحملات' }, h('div', { class: 'table-title' }, h('h2', { class: 't-h4' }, 'الحملات')), CB.bar(), U.Table({ headers: [CB.head(), 'الحملة', 'الشريحة', 'الحالة', 'اتبعتت', 'اتقرت', 'ردود'].concat(seeOrders ? ['أوردرات', 'الإيراد'] : [], ['']), rows: list.map(row) }))
          : K.Empty('مفيش حملات لسه', 'اختار العملاء، اكتب الرسالة، وحدد الميعاد — والسيستم بيبعت بالراحة على إعدادات منع الحظر.', manage ? Button({ type: 'primary', label: 'حملة جديدة', onClick: () => startWizard() }) : null),
        h('p', { class: 't-small src-note' }, 'المصدر: رسايل الحملات من أرقام واتساب العملاء · «أوردرات» = أوردرات المستلمين في خلال 7 أيام من الرسالة، من غير الملغي والمرتجع')];
    }

    // ======================= معالج الحملة =======================
    const STEPS = ['العملاء', 'الرسالة', 'الميعاد والحماية', 'المراجعة'];
    const ofCairo = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? cairoOf(t) : null; };
    function fromCampaign(k) {
      const c = ofCairo(k.scheduledAt);
      return Object.assign({ id: k.id, name: k.name, src: k.segId ? 'saved' : 'filters', segId: k.segId || '', text: k.body || '', code: k.discountCode || '', templateId: k.templateId || null, cap: String(k.capPerDay || 200), exclude: k.exclude.slice(), skipOpen: k.skipOpen },
        mayUse(numOf(k)) ? { channel: k.channel } : {}, c ? { when: 'schedule', date: c.date, at: c.at } : {});
    }
    // the wizard's title is the campaign itself (decision 19): «حملة ‹الاسم›» where «حملة جديدة» stood, and no small name under it. The
    // name's field never draws the page again, so its words go into the title's own node as they are typed — the caret stays where it is
    const titleOf = (w) => { const n = String(w.name || '').replace(/\s+/g, ' ').trim(); return !n ? (w.id ? 'تعديل الحملة' : 'حملة جديدة') : /^(ال)?حمل[ةه](\s|$)/.test(n) ? n : 'حملة ' + n; };
    let ttl = null;
    const putTitle = () => { if (ttl && st.wiz) ttl.textContent = titleOf(st.wiz); };
    const wizTitle = () => { ttl = h('span', { class: 'csw-title', 'data-wz-title': '', onMouseenter: (e) => { const t = e.currentTarget; t.title = t.scrollWidth > t.clientWidth ? t.textContent : ''; } }); putTitle(); return ttl; }; // a cut one says all of itself on hover
    function startWizard(pre) {
      if (!can().manage) { K.toast('مش مسموح — محتاج صلاحية إدارة خدمة العملاء', 'error'); return; }
      const p = Object.assign({}, pre || {}); if (p.fromIds) { p.src = 'filters'; p.picked = p.fromIds.slice(); p.pickDesc = p.pickDesc || 'اتحددوا من صفحة العملاء'; delete p.fromIds; }
      st.wiz = Object.assign({ id: null, step: 0, name: '', channel: bestNumber(), src: segs().length ? 'saved' : 'filters', segId: '', picked: [], pickDesc: '', file: null, fresh: 'skip', freshOk: false, exclude: [], skipOpen: true, text: '', code: '', templateId: null, when: 'schedule', date: cairoOf(Date.now() + 864e5).date, at: '11:00', draft: {}, cap: '200', ok: false, busy: false, errs: {} }, p);
      st.tab = 'campaigns'; st.campaign = null; go('cs-campaigns'); CI().ensure(); R(); root.scrollTo(0, 0);
    }
    // ---- مين هيستلم
    const freshRows = (w) => (w.src === 'file' && w.file && w.file.newRows ? w.file.newRows : []);
    function srcIds(w) {
      if (w.src === 'saved') { const g = segs().find((q) => q.id === w.segId); return g ? segCustomers(g).map((cu) => cu.id) : []; }
      if (w.src === 'filters') return (w.picked || []).filter((id) => C(id));
      return w.file && w.file.matched ? w.file.matched.filter((id) => C(id)) : [];
    }
    function audience(w, but) {
      const I = CI().state(); const s = CI().safety(); const ids = srcIds(w);
      const list = ids.map((id) => { const cu = C(id); return { id, phone: !!cu.phone, consent: cu.consent !== false, blocked: !!cu.blocked, complaint: cu.openComplaints > 0, open: I.open.has(id), last: I.recent[id] || null }; });
      const r = CS.audience(list, Object.assign({ exclude: new Set(w.exclude), skipOpen: w.skipOpen, complaint: s.complaint, againDays: s.againDays }, but || {}), Date.now());
      const fresh = w.fresh === 'db' ? freshRows(w).length : 0;
      return { ids, source: ids.length, recipients: r.recipients, out: r.out, by: r.by, fresh, total: r.recipients.length + fresh, open: list.filter((c) => c.open).length };
    }
    const setSrc = (w, patch) => { Object.assign(w, patch); const inIt = new Set(srcIds(w)); w.exclude = w.exclude.filter((id) => inIt.has(id)); delete w.errs.src; w.ok = false; R(); }; // the ones left out stay out only while they are in the source
    function srcLabel(w) {
      if (w.src === 'saved') { const g = segs().find((q) => q.id === w.segId); return g ? 'شريحة «' + g.name + '»' : '—'; }
      if (w.src === 'filters') return (w.picked || []).length ? 'اختيار من صفحة العملاء' : '—';
      return w.file && w.file.name ? 'شيت «' + w.file.name + '»' : '—';
    }
    const noWay = (cu) => (canGet(cu) ? '' : UX().SKIP_ONE[!cu.phone ? 'phone' : cu.blocked ? 'blocked' : 'opted_out']);
    const outTag = (w) => { const by = new Map(audience(w, { exclude: new Set() }).out.map((q) => [q.id, UX().SKIP_ONE[q.why]])); return (cu) => (by.get(cu.id) ? 'مش هيستلم: ' + by.get(cu.id) : ''); };
    const pickCustomers = (w) => picker({ kind: 'source', title: 'اختار عملاء الحملة من صفحة العملاء', picked: w.picked, lock: noWay, wrote: true, ok: (n) => 'حفظ (' + cuN(n) + ')', back: '[data-pick-edit]', save: (ids, v) => { setSrc(w, { picked: ids, pickDesc: v.desc }); } });
    const pickExcluded = (w) => { const ids = srcIds(w); picker({ kind: 'exclude', title: 'اختار عملاء تستبعدهم من الحملة', among: () => ids.map(C).filter(Boolean), where: 'في ' + (w.src === 'saved' ? srcLabel(w) : 'عملاء الحملة'), picked: w.exclude, tag: outTag(w), word: 'هتستبعدهم', word1: 'هتستبعده', empty: true, back: '[data-exclude-open]', ok: (n) => (n ? 'استبعد ' + cuN(n) : 'من غير استبعاد'), save: (out) => { w.exclude = out; w.ok = false; delete w.errs.src; R(); } }); };
    /** قايمة «هيستلموا» و«مش هيستلموا» بالسبب */
    function listPopup(w) {
      const a = audience(w); let tab = 'in'; let q = ''; let limit = STEP; const m = U.Modal({ title: 'عملاء الحملة', body: [], footer: [Button({ label: 'إغلاق', onClick: () => m.close() })] }); m.el.classList.add('wide');
      const list = h('div', { class: 'cpk-list' }); const top = h('div'); const srch = h('input', { type: 'search', id: 'cal-q', placeholder: 'ابحث بالاسم أو الرقم', 'aria-label': 'بحث في عملاء الحملة', autocomplete: 'off' }); srch.addEventListener('input', () => { q = srch.value.trim().toLowerCase(); limit = STEP; rows(); });
      const all = () => (tab === 'in' ? a.recipients.map((id) => ({ id })) : a.out).map((r) => ({ cu: C(r.id), why: r.why })).filter((r) => r.cu && (!q || (r.cu.name + ' ' + (r.cu.phone || '')).toLowerCase().includes(q)));
      const rows = () => { const l = all(); list.classList.toggle('is-empty', !l.length); list.replaceChildren(...(l.length ? l.slice(0, limit).map((r) => h('div', { class: 'cpk-row plain', 'data-cal-row': r.cu.id }, U.Avatar(cuName(r.cu)), h('span', { class: 'cpk-who' }, h('b', null, cuName(r.cu)), h('span', { class: 't-small', dir: 'ltr' }, r.cu.phone || '—')), h('span', { class: 'cpk-meta' }, r.why ? K.Tag(r.why === 'excluded' ? 'gold' : 'neutral', UX().SKIP_ONE[r.why]) : null))).concat(l.length > limit ? [h('button', { type: 'button', class: 'cpk-more', onClick: () => { limit += STEP; rows(); } }, 'عرض كمان (' + n0(l.length - limit) + ')')] : []) : [K.Empty('مفيش حد هنا', tab === 'in' ? 'كل عملاء المصدر مستبعدين.' : 'كل عملاء المصدر هيستلموا.')])); };
      const head = () => { top.replaceChildren(K.SubTabs({ items: [{ id: 'in', label: 'هيستلموا', count: a.recipients.length }, { id: 'out', label: 'مش هيستلموا', count: a.out.length }], active: tab, label: 'عملاء الحملة', onChange: (v) => { tab = v; limit = STEP; head(); rows(); } })); };
      head(); rows(); m.setBody(h('div', { class: 'stack cpk', 'data-camp-list': '' }, top, h('div', { class: 'cpk-bar' }, h('label', { class: 'search search-field' }, Icon('search', 'sm'), srch)), a.fresh ? small('وكمان ' + a.fresh + ' رقم جديد من الشيت هيتضافوا للعملاء.') : null, list)); return m;
    }
    const cards = (label, value, items, onPick, attr) => {
      const g = h('div', { class: 'csw-cards', role: 'radiogroup', 'aria-label': label }, items.map(([v, icon, title, hint]) => h('button', { type: 'button', role: 'radio', class: 'opt-card', 'aria-checked': String(v === value), tabindex: v === value ? '0' : '-1', [attr]: v, onClick: () => { if (v !== value) onPick(v); } }, h('i', { class: 'rd' }), h('span', null, h('b', null, Icon(icon, 'sm'), ' ', title), h('small', null, hint)))));
      g.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowLeft: 1, ArrowUp: -1, ArrowRight: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = items.findIndex((q) => q[0] === value); const n = items[(i + d + items.length) % items.length][0]; onPick(n); setTimeout(() => { const b = document.querySelector('[' + attr + '="' + n + '"]'); if (b) b.focus(); }); });
      return h('div', { class: 'field' }, h('span', { class: 'flabel' }, label), g);
    };
    function SourceBlock(w) {
      if (w.src === 'saved') { const L = segs();
        return h('div', { class: 'csw-src', 'data-src-block': 'saved' }, U.Select({ id: 'wz-seg', label: 'الشريحة', required: true, error: w.errs.src, placeholder: L.length ? 'اختار شريحة…' : 'مفيش شرايح محفوظة', options: L.map((g) => ({ value: g.id, label: g.name + ' · ' + cuN(segCustomers(g).length) })), value: w.segId, onChange: (v) => setSrc(w, { segId: v }) }),
          Button({ size: 'sm', type: 'text', icon: 'plus', label: 'شريحة جديدة', attrs: { 'data-wz-newseg': '' }, onClick: () => editSegment(null, { after: (g) => setSrc(w, { segId: g.id }) }) })); }
      if (w.src === 'filters') { const n = srcIds(w).length;
        return h('div', { class: 'csw-src', 'data-src-block': 'filters' }, h('div', { class: 'csw-line' }, Icon('users', 'sm'), h('div', { class: 'grow' }, h('b', { 'data-picked-count': String(n) }, n ? cuN(n) + (n === 1 ? ' مختار' : ' مختارين') : 'لسه ما اخترتش عملاء'), n && w.pickDesc ? h('div', { class: 't-small help' }, w.pickDesc) : null),
          n && can().manage ? Button({ size: 'sm', type: 'text', label: 'حفظهم كشريحة', attrs: { 'data-wz-saveseg': '' }, onClick: () => keepAsSeg(w) }) : null, Button({ size: 'sm', type: n ? 'default' : 'primary', label: n ? 'تعديل' : 'اختار العملاء', attrs: { [n ? 'data-pick-edit' : 'data-pick-open']: '' }, onClick: () => pickCustomers(w) })), errLine(w.errs.src)); }
      const fl = w.file; const fresh = freshRows(w).length;
      return h('div', { class: 'csw-src', 'data-src-block': 'file' }, h('div', { class: 'csw-line' }, Icon('sheet', 'sm'), h('div', { class: 'grow' }, h('b', null, fl && fl.name ? fl.name : 'ارفع شيت العملاء'), h('div', { class: 't-small help' }, 'Excel أو CSV فيه عمود «الموبايل» — وعمود «الاسم» اختياري')), sampleBtn(),
        h('label', { class: 'btn btn-' + (fl ? 'default' : 'primary') + ' sm', for: 'wz-file' }, fl ? 'غيّر الملف' : 'ارفع الشيت', fileInput('wz-file', (r) => setSrc(w, { file: r, fresh: 'skip', freshOk: false })))),
        !fl ? null : fl.error ? U.InlineNote({ kind: 'error', children: fl.error }) : h('div', { class: 'stack', 'data-sheet-review': '' },
          h('div', { class: 'kvg three' }, [['عملاء عندنا', fl.matched.length], ['أرقام جديدة', fresh], ['أرقام غلط (اتشالت)', fl.invalid || 0]].map(([k, v]) => h('div', { class: 'kvc' }, h('span', { class: 't-small' }, k), h('b', null, K.Num(String(v)))))),
          fresh ? K.Radios({ label: 'الأرقام الجديدة (' + fresh + ')', value: w.fresh, onChange: (v) => { w.fresh = v; w.freshOk = false; delete w.errs.src; R(); }, options: [{ value: 'skip', label: 'سيبهم برّه الحملة', hint: 'الأأمن للرقم — الحملة للعملاء اللي عندنا بس' }, { value: 'db', label: 'ضيفهم للعملاء وابعتلهم', hint: 'بيتعملهم ملف عميل بالاسم والرقم مع حفظ الحملة' }] }) : null,
          fresh && w.fresh === 'db' ? h('div', { class: 'csw-consent' }, K.Checkbox({ label: 'الأرقام دي لناس وافقوا بنفسهم على رسايل العروض', checked: w.freshOk, onChange: (v) => { w.freshOk = v; delete w.errs.src; R(); } }), small('أرقام من برّه ماوافقتش = أكتر سبب بيحظر الرقم.')) : null), errLine(w.errs.src));
    }
    async function keepAsSeg(w) { const ids = srcIds(w); const name = freeName(w.name.trim() || 'شريحة حملة'); const r = await A().saveSegment(Object.assign(segBase(name), { add: ids })); if (!done(r, 'اتحفظت الشريحة «' + name + '» — ' + cuN(ids.length))) return; setSrc(w, { src: 'saved', segId: r.segment.id }); }

    /** «تطلع من رقم»: الدروب داون هو الاختيار (من غير زرار جنبه)؛ تحت كل رقم شغلانته، وتحت الخانة سطر واحد لو فيه حاجة تتقال عن المختار */
    function numberField(w) {
      const L = CI().numbers(); const free = L.filter(mayUse); const c = mayUse(numOf(w)) ? numOf(w) : null;
      const line = !L.length ? (can().admin ? NO_NUM : 'مفيش رقم واتساب للعملاء لسه — كمّل واحفظها مسودة.') : !free.length ? 'الأدمن بيختار رقم الحملات — كمّل واحفظها مسودة.'
        : !c ? '' : !connected(c) ? (c.number ? 'الرقم مش متصل دلوقتي — الحملة هتستنى لحد ما يرجع.' : 'الرقم ده لسه مااتربطش («الإعدادات › الربط بالمنصات › واتساب») — الحملة هتستنى لحد ما يتربط.') : c.kind === 'meta' ? 'على Meta — الحملة بقالب معتمد' : ALSO_W[c.uses || 'both'] ? 'عليه ' + ALSO_W[c.uses || 'both'] + ' كمان — لو واتساب حظره هيقفوا معاه.' : '';
      return h('div', { class: 'csw-num', 'data-camp-chan': c ? c.id : '', 'data-camp-free': String(free.length) }, U.Select({ id: 'wz-chan', label: 'تطلع من رقم', required: true, error: w.errs.channel, search: false, disabled: !L.length, placeholder: free.length ? 'اختار الرقم' : 'مفيش رقم للحملات', value: c ? c.id : '',
        options: L.map((q) => ({ value: q.id, label: q.name + (connected(q) ? '' : ' — مش متصل'), locked: !mayUse(q), hint: mayUse(q) ? USE_W[q.uses || 'both'] : 'مش عليه «الحملات»' })), onChange: (v) => { w.channel = v; delete w.errs.channel; delete w.errs.template; delete w.errs.text; w.ok = false; R(); } }),
        line && !w.errs.channel ? h('div', { class: 't-small help', 'data-camp-chan-line': '' }, line) : null);
    }
    function WhoNot(w, a) {
      const s = CI().safety(); const n = w.exclude.length; const auto = ['المحظورين', 'اللي مش موافقين على رسايل العروض'].concat(s.complaint ? ['اللي عندهم شكوى مفتوحة'] : [], s.againDays ? ['اللي استلموا حملة في آخر ' + UX().daysWord(s.againDays)] : []);
      return h('section', { class: 'csw-box', 'data-camp-who-not': '' }, h('h3', { class: 't-h5' }, 'مين مايستلمهاش؟'),
        h('div', { class: 'csw-line' }, Icon('users', 'sm'), h('div', { class: 'grow' }, h('b', { 'data-excluded-count': String(n) }, n ? 'مستبعد ' + cuN(n) + ' بالاسم' : 'مفيش عملاء مستبعدين بالاسم'), h('div', { class: 't-small help' }, 'من عملاء الحملة نفسها — بالبحث والفلتر')),
          n ? Button({ size: 'sm', type: 'text', label: 'رجّعهم كلهم', attrs: { 'data-exclude-clear': '' }, onClick: () => { w.exclude = []; w.ok = false; R(); } }) : null, Button({ size: 'sm', label: n ? 'تعديل' : 'اختار عملاء تستبعدهم', disabled: !a.source, attrs: { 'data-exclude-open': '' }, onClick: () => pickExcluded(w) })),
        K.Switch({ id: 'wz-open', label: 'ماتبعتش للي عنده أوردر لسه ما استلموش', help: (a.source ? (a.open ? cuN(a.open) + ' من عملاء الحملة عندهم أوردر دلوقتي' : 'مفيش حد من عملاء الحملة عنده أوردر دلوقتي') + ' — وبيتراجع تاني قبل كل رسالة' : 'أي أوردر لسه ما اتسلّمش — بيتراجع قبل كل رسالة'), checked: w.skipOpen, onChange: (v) => { w.skipOpen = v; w.ok = false; delete w.errs.src; R(); } }),
        h('div', { class: 'csw-auto' }, Icon('lock', 'sm'), h('span', null, 'مستبعدين لوحدهم: ' + auto.join(' · ')), Button({ size: 'sm', type: 'text', label: 'الإعدادات', attrs: { 'data-safe-open': '', 'aria-label': 'إعدادات منع الحظر' }, onClick: () => UX().open({ onSaved: R }) })));
    }
    const sumRow = (k, v, attrs) => h('div', Object.assign({ class: 'sum-r' }, attrs || {}), h('span', { class: 't-small' }, k), h('b', null, v));
    const WHY_ORDER = ['excluded', 'open_order', 'complaint', 'recent', 'opted_out', 'blocked', 'phone'];
    const whyRows = (a) => WHY_ORDER.filter((k) => a.by[k]).map((k) => h('li', { 'data-out-why': k }, h('span', null, UX().SKIP_MANY[k]), h('b', null, n0(a.by[k]))));
    // ---- الرسالة
    const wizTemplate = (w) => (w.templateId ? S.templates.find((t) => t.id === w.templateId) || null : null);
    const shown = (w) => CS.fillTemplate(CS.withOptOut(w.text || ' '), { 'اسم_العميل': 'نهى', 'كود_الخصم': w.code }).text;
    const Preview = (w) => { const none = !w.text.trim(); return h('div', { class: 'tp-prev' }, h('div', { class: 't-label' }, 'هتوصل كده'), h('div', { class: 'csw-none', hidden: !none }, isMeta(w) ? 'اختار القالب وهيبان هنا زي ما العميل هيستلمه.' : 'اكتب الرسالة وهتبان هنا زي ما العميل هيستلمها.'), h('div', { class: 'brow out', hidden: none }, h('div', { class: 'bub b-out' }, h('div', { class: 'tx', 'data-wz-preview': '' }, shown(w))))); };
    function pickMetaTemplate(w) {
      const list = S.templates.filter((t) => t.lib === 'customers' && t.active && t.waTemplate);
      if (!list.length) { K.toast('مفيش قالب Meta معتمد في مكتبة العملاء — ضيف اسم القالب في «الإعدادات › الرد الآلي › القوالب» الأول'); return; }
      const m = U.Modal({ title: 'اختار قالب Meta المعتمد', body: [h('div', { class: 't-small help' }, 'الحملة بتتبعت بالقالب زي ما Meta اعتمدته — {اسم_العميل} و{كود_الخصم} بيتملوا لكل عميل.'), h('div', { class: 'tgrid', 'data-tpl-pick': '' }, list.map((t) => TemplateCard(t, { selected: t.id === w.templateId, onClick: () => { m.close(); w.templateId = t.id; w.text = t.body; w.ok = false; delete w.errs.template; delete w.errs.text; R(); } })))], footer: [Button({ label: 'إلغاء', onClick: () => m.close() })] }); m.el.classList.add('wide');
    }
    const textError = (w) => { if (isMeta(w)) return wizTemplate(w) ? '' : 'template'; const bad = badVars(CS, w.text); return !w.text.trim() ? 'نص الرسالة مطلوب' : w.text.length > MAX_TEXT ? 'الرسالة طويلة — لحد ' + MAX_TEXT + ' حرف' : bad.length ? 'الحملة بتملا {اسم_العميل} و{كود_الخصم} بس — شيل {' + bad.join('} و{') + '}' : ''; };
    const needsCode = (w) => CS.templateVars(w.text).includes('كود_الخصم');
    function testSend(w) {
      const c = numOf(w); const t = wizTemplate(w); const e = textError(w);
      if (!mayUse(c)) { K.toast('اختار رقم الحملة الأول', 'error'); return; } if (!connected(c)) { K.toast('«' + c.name + '» مش متصل بواتساب دلوقتي', 'error'); return; }
      if (e) { K.toast(e === 'template' ? 'اختار قالب Meta الأول' : e, 'error'); return; } if (needsCode(w) && !w.code.trim()) { K.toast('حدد قيمة {كود_الخصم} الأول', 'error'); return; }
      K.form({ title: 'ابعت رسالة تجربة', values: { phone: '' }, note: Preview(w), fields: (f, er, set) => [K.field.text('phone', 'رقم الموبايل', f, er, set, { required: true, inputmode: 'tel', dir: 'ltr', help: 'رقم واتساب حقيقي — هيستلمها من «' + c.name + '» دلوقتي' })],
        validate: (f) => (String(f.phone || '').replace(/\D/g, '').length < 10 ? { phone: 'اكتب الرقم كامل' } : {}), submitLabel: 'ابعت التجربة',
        submit: async (f) => { const r = isMeta(w) ? await A().campaignTest({ templateId: t.id, phone: f.phone, code: w.code, channel: c.id }) : await CI().testText(c.id, f.phone, shown(w)); done(r, 'رسالة التجربة في الطريق — ردّها بييجي في «الرسايل»'); } });
    }
    function Message(w) {
      const meta = isMeta(w); const tpl = wizTemplate(w); const count = h('span', { 'data-wz-count': '' }, String(w.text.length));
      const live = () => { count.textContent = String(w.text.length); const none = !w.text.trim(); document.querySelectorAll('[data-wz-preview]').forEach((p) => { p.textContent = shown(w); const b = p.closest('.tp-prev'); if (b) { b.querySelector('.csw-none').hidden = !none; b.querySelector('.brow').hidden = none; } }); };
      const ta = U.Textarea({ id: 'wz-text', label: meta ? 'نص القالب (زي ما Meta اعتمدته)' : 'نص الرسالة', required: !meta, value: w.text, error: w.errs.text, rows: 7, maxlength: MAX_TEXT, onInput: (v) => { if (meta) return; const had = needsCode(w); w.text = v; w.ok = false; if (had !== needsCode(w)) R(); else live(); } });
      const box = ta.querySelector('textarea'); if (meta && box) box.disabled = true;
      const put = (v) => { const e = document.getElementById('wz-text'); const at = e && e.selectionStart != null ? [e.selectionStart, e.selectionEnd] : [w.text.length, w.text.length]; w.text = (w.text.slice(0, at[0]) + '{' + v + '}' + w.text.slice(at[1])).slice(0, MAX_TEXT); w.ok = false; R(); const n = document.getElementById('wz-text'); if (n) { n.focus(); const p = at[0] + v.length + 2; try { n.setSelectionRange(p, p); } catch (err) { /* not a text field */ } } };
      return [meta ? h('div', { class: 'csw-box', 'data-wz-template': '' }, h('div', { class: 'csw-line' }, Icon('checkCircle', 'sm'), h('div', { class: 'grow' }, h('b', null, tpl ? tpl.name : 'اختار قالب Meta المعتمد'), h('div', { class: 't-small help' }, tpl ? tpl.waTemplate : 'الرقم على Meta — الحملة قالب معتمد مش نص حر')), Button({ size: 'sm', type: tpl ? 'default' : 'primary', label: tpl ? 'غيّر القالب' : 'اختار القالب', attrs: { 'data-wz-pick-template': '' }, onClick: () => pickMetaTemplate(w) })), errLine(w.errs.template)) : null,
        meta && !tpl ? null : ta, meta ? null : h('div', { class: 'csw-tools' }, h('div', { class: 'chips' }, small('ضيف في الكلام:'), FILLS.map((v) => h('button', { type: 'button', class: 'chip-b', 'data-wz-var': v, onClick: () => put(v) }, '{' + v + '}'))), h('span', { class: 't-small help' }, count, ' / ' + MAX_TEXT)),
        meta ? null : small('سطر «' + CS.OPT_OUT + '» بيتضاف لوحده — واللي يكتبها مابيستلمش حملات تاني.'),
        needsCode(w) ? U.TextInput({ id: 'wz-code', label: 'قيمة {كود_الخصم}', required: true, value: w.code, error: w.errs.code, maxlength: 40, onInput: (v) => { w.code = v; w.ok = false; live(); } }) : null,
        h('div', { class: 'row-f' }, meta ? null : Button({ size: 'sm', label: 'قالب جاهز', icon: 'file', attrs: { 'data-wz-tpl': '' }, onClick: () => pickTemplate({ seg: 'customers' }, (t) => { w.text = t.body; w.ok = false; R(); }) }), Button({ size: 'sm', icon: 'send', label: 'ابعت رسالة تجربة', attrs: { 'data-wz-test': '' }, onClick: () => testSend(w) }))];
    }
    // ---- الميعاد
    const startMs = (w) => (w.when === 'now' ? Date.now() : cairoMs(w.date, w.at));
    const whenText = (w) => (w.when === 'now' ? 'أول ما تأكّد' : w.date && w.at ? K.dlabel(w.date) + ' · ' + RL().t12(w.at) : '—');
    function estimate(w, n) { const c = numOf(w); const at = startMs(w) || Date.now(); const day = c && cairoOf(at).date === cairoOf(Date.now()).date ? Number((CI().state().pace[c.id] || {}).day) || 0 : 0; return { n, cap: Number(w.cap) || 200, startMs: at, sentToday: day, meta: isMeta(w), onSaved: R }; }
    const outNote = (w) => { const at = startMs(w); const s = CI().safety(); return at && !RL().hours(at, s).open ? U.InlineNote({ children: 'الميعاد ده برّه مواعيد الإرسال (' + RL().t12(s.from) + ' – ' + RL().t12(s.to) + ') — هتبدأ أول ميعاد بعده.' }) : null; };
    function When(w, a) {
      const T = root.IBSendTime; const s = CI().safety(); const out = h('div', { class: 'csw-outside', 'data-wz-outside': '' }, outNote(w));
      // the start, the hours' line and the estimate follow what is typed in place — the field keeps its caret
      const follow = () => { w.ok = false; const n = outNote(w); out.replaceChildren(...(n ? [n] : [])); document.querySelectorAll('[data-wz-start]').forEach((e) => { e.textContent = whenText(w); }); const c = document.querySelector('.csw [data-camp-safety-card]'); if (c) c.replaceWith(UX().card(estimate(w, a.total))); };
      return [cards('تبدأ إمتى؟', w.when, [['now', 'send', 'أول ما تأكّد', 'أول رسالة في خلال دقيقة'], ['schedule', 'cal', 'في ميعاد', 'بتاريخ وساعة بتوقيت القاهرة']], (v) => { w.when = v; delete w.errs.date; delete w.errs.at; w.ok = false; R(); }, 'data-wz-when'),
        w.when === 'schedule' ? h('div', { class: 'row cols2' }, U.DateField({ id: 'wz-date', label: 'اليوم', required: true, value: w.date, error: w.errs.date, today: cairoOf(Date.now()).date, onChange: (v, bad) => { w.date = v; w.errs = Object.assign({}, w.errs, { date: bad || undefined }); w.ok = false; R(); } }),
          h('div', { class: 'csw-at' }, T.field({ id: 'wz-at', label: 'الساعة', instant: false, modes: false, value: { at: w.at }, draft: w.draft, onChange: (v) => { w.at = v.at || ''; follow(); } }), errLine(w.errs.at))) : null, out,
        U.TextInput({ id: 'wz-cap', label: 'أقصى رسايل للحملة دي في اليوم', value: w.cap, error: w.errs.cap, inputmode: 'numeric', dir: 'ltr', help: 'الباقي بيكمّل تاني يوم لوحده' + (s.on && !isMeta(w) ? ' — والرقم كله حدّه ' + n0(s.perDay) + ' في اليوم' : ''), onInput: (v) => { w.cap = v.replace(/[^\d]/g, ''); follow(); } }),
        UX().card(estimate(w, a.total))];
    }
    // ---- المراجعة
    function readyWhy(w) { const c = numOf(w); const I = CI().state(); if (I.missing) return 'missing'; if (!mayUse(c)) return 'number'; return I.ready && !I.live ? 'off' : ''; }
    function Review(w, a) {
      const why = readyWhy(w); const admin = can().admin; const c = numOf(w);
      const rows = [['اسم الحملة', w.name], ['تطلع من', c ? c.name + (connected(c) ? '' : ' — مش متصل دلوقتي') : '—'], ['هيستلموا', cuN(a.total) + ' من ' + srcLabel(w)], ['مستبعدين', a.out.length ? cuN(a.out.length) + ' — ' + WHY_ORDER.filter((k) => a.by[k]).map((k) => a.by[k] + ' ' + (a.by[k] === 1 ? UX().SKIP_ONE : UX().SKIP_MANY)[k]).join(' · ') : 'مفيش'], ['تبدأ', whenText(w)], ['هتاخد', UX().lasts(UX().estimateOf(estimate(w, a.total)))], ['لو عندهم أوردر', w.skipOpen ? 'مابتتبعتلهمش' : 'بتتبعتلهم عادي']].concat(w.code && needsCode(w) ? [['كود الخصم', w.code]] : []);
      return [h('h2', { class: 't-h4' }, 'راجع قبل الإرسال'), rows.map(([k, v]) => U.InfoRow({ label: k, value: v })),
        why === 'missing' ? missingNote() : why === 'number' ? (CI().numbers().some(mayUse) ? U.InlineNote({ kind: 'warning', children: 'لسه ما اخترتش الرقم — «تطلع من رقم» في أول خطوة.', action: Button({ size: 'sm', label: 'أول خطوة', attrs: { 'data-wz-first': '' }, onClick: () => jump(w, 0) }) })
          : U.InlineNote({ kind: 'warning', children: admin ? NO_NUM : 'مفيش رقم للحملة — الأدمن بيختاره؛ احفظها كمسودة دلوقتي.' }))
          : why === 'off' ? U.InlineNote({ kind: 'warning', children: 'إرسال الحملات مقفول — ' + (admin ? 'شغّله عشان تتجدول.' : 'الأدمن بيشغّله؛ احفظها كمسودة دلوقتي.'), action: admin ? Button({ size: 'sm', label: 'شغّل الإرسال', attrs: { 'data-wz-live': '' }, onClick: () => askLive(true) }) : null }) : null,
        h('div', { class: 'csw-ok' }, K.Checkbox({ label: 'راجعت العملاء والرسالة والميعاد', checked: w.ok, onChange: (v) => { w.ok = v; delete w.errs.ok; R(); } }), errLine(w.errs.ok))];
    }
    /** الحملة صف مسودة، وعملاءها شريحة (المحفوظة، أو واحدة بتتعمل باسمها)، والأرقام الجديدة اللي العضو أكّد موافقتهم عملاء → { ok, campaign, ids } */
    async function persist(w) {
      let ids = srcIds(w); let segId = w.src === 'saved' ? w.segId || null : null; let added = [];
      if (w.src === 'file' && w.fresh === 'db' && w.freshOk && freshRows(w).length) {
        const imp = await A().importCustomers(freshRows(w).map((r) => ({ phone: r.phone, name: r.name, source: 'شيت حملة «' + w.name.trim() + '»' }))); if (!imp.ok) return imp;
        added = imp.ids || []; ids = [...new Set(ids.concat(added))]; w.file = Object.assign({}, w.file, { matched: ids, newRows: [], missing: [] }); w.fresh = 'skip'; if (imp.added) K.toast('اتضاف ' + cuN(imp.added) + ' من الشيت');
      }
      if (!segId && ids.length) { const mine = w.keptSeg && segs().find((g) => g.id === w.keptSeg); const r = await A().saveSegment(Object.assign(segBase(mine ? mine.name : freeName(w.name.trim() || 'شريحة حملة')), mine ? { id: mine.id } : {}, { add: ids })); if (!r.ok) return r; segId = r.segment.id; w.keptSeg = segId; }
      const inIt = new Set(ids); const at = w.when === 'schedule' ? cairoMs(w.date, w.at) : null; w.exclude = w.exclude.filter((id) => inIt.has(id));
      const r = await A().saveCampaign({ id: w.id || null, name: w.name.trim(), segId, channel: w.channel || 'wa1', body: w.text, discountCode: w.code, templateId: isMeta(w) ? w.templateId || null : null, scheduledAt: at ? new Date(at).toISOString() : null, capPerDay: Math.min(1000, Math.max(1, Number(w.cap) || 200)), minDelayS: 20, status: 'مسودة', size: audience(w).total, exclude: w.exclude, skipOpen: w.skipOpen });
      if (r.ok) w.id = r.campaign.id; return r;
    }
    function check(w, step) {
      const e = {};
      if (step === 0) {
        if (!w.name.trim()) e.name = 'اسم الحملة مطلوب';
        if (!mayUse(numOf(w)) && CI().numbers().some(mayUse)) e.channel = 'اختار الرقم اللي الحملة تطلع منه';
        if (w.src === 'saved' && !w.segId) e.src = 'اختار الشريحة'; else if (w.src === 'filters' && !srcIds(w).length) e.src = 'اختار العملاء من صفحة العملاء';
        else if (w.src === 'file' && !(w.file && !w.file.error && (w.file.matched.length || freshRows(w).length))) e.src = 'ارفع شيت فيه أرقام صحيحة';
        else if (w.src === 'file' && w.fresh === 'db' && freshRows(w).length && !w.freshOk) e.src = 'أكّد إن الأرقام الجديدة وافقوا على رسايل العروض — أو سيبهم برّه الحملة';
        else if (!audience(w).total) e.src = 'كل العملاء دول مستبعدين — مفيش حد هيستلم';
      }
      if (step === 1) { const t = textError(w); if (t === 'template') e.template = 'اختار قالب Meta معتمد'; else if (t) e.text = t; if (needsCode(w) && !w.code.trim()) e.code = 'حدد قيمة الكود'; }
      if (step === 2) { const n = Number(w.cap); if (!(n >= 1 && n <= 1000)) e.cap = 'من 1 لـ 1,000'; if (w.when === 'schedule') { const at = cairoMs(w.date, w.at); if (!w.date) e.date = 'اختار اليوم'; else if (!w.at) e.at = 'اكتب ساعة صحيحة'; else if (at < Date.now() - 60000) e.at = 'الميعاد ده عدّى'; } }
      if (step === 3 && !w.ok) e.ok = 'علّم إنك راجعت';
      return e;
    }
    const focusErr = () => setTimeout(() => { const f = document.querySelector('#pg-cs [aria-invalid=true], #pg-cs .err-msg'); if (!f) return; if (f.matches('.err-msg')) f.scrollIntoView({ block: 'center' }); else f.focus(); });
    const jump = (w, step) => { w.step = step; w.errs = {}; R(); root.scrollTo(0, 0); };
    function next(w) {
      for (let s = 0; s <= w.step; s += 1) { const e = check(w, s); if (Object.keys(e).length) { w.step = s; w.errs = e; R(); focusErr(); return; } } // an earlier step may have changed since (a customer blocked, a segment gone)
      if (w.step < 3) { jump(w, w.step + 1); return; }
      const why = readyWhy(w); if (why) { K.toast(why === 'off' ? 'إرسال الحملات مقفول' + (can().admin ? '' : ' — الأدمن بيشغّله') : why === 'number' ? 'اختار رقم الحملة الأول' : 'محتاجة تحديث قاعدة البيانات (0285)', 'error'); return; }
      const a = audience(w); const c = numOf(w);
      K.confirm({ title: w.when === 'now' ? 'نبدأ الإرسال؟' : 'نجدول الحملة؟', text: cuN(a.total) + ' من «' + c.name + '» · ' + (w.when === 'now' ? 'من دلوقتي' : whenText(w)) + '. تقدر توقفها في أي وقت من صفحتها.', okLabel: w.when === 'now' ? 'ابدأ الإرسال' : 'جدول الحملة', cancelLabel: 'رجوع', onOk: () => launch(w) });
    }
    async function launch(w) {
      if (w.busy) return; w.busy = true; R();
      const r = await persist(w); if (!done(r)) { w.busy = false; R(); return; }
      // the admin's own pick gets the campaigns here — beside the jobs it has — and by nothing before this: the server takes a campaigns' number only
      const c = numOf(w); const job = c && !c.campaigns ? await CI().setJobs(c.id, c.uses || 'both', true) : { ok: true };
      if (!job.ok) { w.busy = false; K.toast('الحملة محفوظة مسودة — ماقدرناش نفعّل «الحملات» على «' + c.name + '». ' + (job.message || 'جرّب تاني.'), 'error'); R(); return; }
      const to = audience(w).recipients; const at = w.when === 'now' ? new Date().toISOString() : new Date(cairoMs(w.date, w.at)).toISOString();
      const s = await A().scheduleCampaign(r.campaign.id, to, at); w.busy = false;
      if (!s.ok) { K.toast(s.reason === 'forbidden' ? 'مش مسموح — محتاج صلاحية إدارة خدمة العملاء' : s.reason === 'invalid' ? 'الحملة ما اتجدولتش — راجع الرقم والعملاء (اتحفظت مسودة)' : 'حصلت مشكلة في الاتصال — الحملة محفوظة مسودة، جرّب تاني', 'error'); R(); return; }
      K.toast((w.when === 'now' ? 'الحملة بدأت لـ ' : 'الحملة اتجدولت لـ ') + cuN(s.size || 0), 'success'); K.notify({ title: 'حملة «' + w.name.trim() + '» ' + (w.when === 'now' ? 'بدأت' : 'اتجدولت'), link: '#cs-campaigns', kind: 'cs' });
      st.wiz = null; CI().load(true); openCamp(r.campaign.id);
    }
    async function saveDraft() {
      const w = st.wiz; if (!w || w.busy) return; if (!w.name.trim()) { w.step = 0; w.errs = { name: 'اسم الحملة مطلوب' }; R(); focusErr(); return; }
      const lost = w.src === 'file' && w.fresh === 'db' && !w.freshOk ? freshRows(w).length : 0; w.busy = true; const r = await persist(w); w.busy = false; if (!done(r)) return;
      K.toast('اتحفظت كمسودة' + (lost ? ' — من غير الـ ' + lost + ' رقم الجديد (محتاجين تأكيد موافقتهم)' : ''), 'success'); st.wiz = null; R();
    }
    function Wizard() {
      const w = st.wiz; const a = audience(w); if (!w.channel) w.channel = bestNumber(); CI().ensure();
      const stepper = h('ol', { class: 'stepper csw-steps', 'aria-label': 'خطوات الحملة' }, STEPS.map((l, i) => h('li', { class: i < w.step ? 'done' : i === w.step ? 'cur' : '', 'aria-current': i === w.step ? 'step' : false }, i < w.step ? h('button', { type: 'button', class: 'csw-step', 'data-wz-step': String(i), 'aria-label': 'ارجع لـ ' + l, onClick: () => jump(w, i) }, h('span', { class: 'dot' }, Icon('check', 'sm')), h('span', null, l)) : [h('span', { class: 'dot' }, String(i + 1)), h('span', null, l)])));
      const who = [sumRow('المصدر', srcLabel(w)), sumRow('عملاء المصدر', n0(a.source)), a.out.length ? h('div', { class: 'csw-out' }, sumRow('مش هيستلموا', n0(a.out.length), { 'data-excluded': String(a.out.length) }), h('ul', null, whyRows(a))) : null, a.fresh ? sumRow('أرقام جديدة هتتضاف', n0(a.fresh)) : null,
        h('div', { class: 'csw-total', 'data-recipients': String(a.total), 'data-source': String(a.source + a.fresh) }, h('span', null, 'هيستلموا'), h('b', null, cuN(a.total))), a.source ? Button({ size: 'sm', type: 'text', label: 'شوف القايمة', attrs: { 'data-wz-list': '' }, onClick: () => listPopup(w) }) : null];
      const form = w.step === 0 ? [h('div', { class: 'row cols2' }, U.TextInput({ id: 'wz-name', label: 'اسم الحملة', required: true, value: w.name, error: w.errs.name, maxlength: 120, placeholder: 'مثلاً: عرض أول السنة', help: 'للفريق بس — العميل مش بيشوفه', onInput: (v) => { w.name = v; putTitle(); } }), numberField(w)),
        cards('مين هيستلمها؟', w.src, [['saved', 'users', 'شريحة محفوظة', 'من «شرايح العملاء»'], ['filters', 'filter', 'من صفحة العملاء', 'بالبحث والفلتر'], ['file', 'sheet', 'شيت Excel', 'فيه أرقام الموبايل']], (v) => setSrc(w, { src: v }), 'data-wz-src'), SourceBlock(w), WhoNot(w, a)]
        : w.step === 1 ? Message(w) : w.step === 2 ? When(w, a) : Review(w, a);
      const side = w.step === 0 ? who : w.step === 2 ? [sumRow('هيستلموا', cuN(a.total)), sumRow('تطلع من', (numOf(w) || {}).name || '—'), sumRow('تبدأ', h('span', { 'data-wz-start': '' }, whenText(w)))] : [Preview(w), sumRow('هيستلموا', cuN(a.total)), sumRow('تطلع من', (numOf(w) || {}).name || '—')];
      const last = w.step === 3; const why = last ? readyWhy(w) : '';
      return [stepper, h('div', { class: 'wiz csw', 'data-camp-wizard': String(w.step) }, h('section', { class: 'card wiz-form' }, form), h('aside', { class: 'card wiz-side' }, h('h3', { class: 't-h5' }, w.step === 1 || last ? 'معاينة' : 'ملخص الحملة'), side)),
        h('div', { class: 'wiz-nav' }, Button({ label: 'السابق', disabled: w.step === 0 || w.busy, onClick: () => jump(w, w.step - 1) }), Button({ type: 'text', label: 'إلغاء', disabled: w.busy, attrs: { 'data-wz-cancel': '' }, onClick: () => K.confirm({ title: 'تسيب الحملة؟', text: 'اللي ما اتحفظش هيضيع — «حفظ كمسودة» فوق بيحتفظ بيها.', okLabel: 'سيبها', okType: 'danger', cancelLabel: 'رجوع', onOk: () => { st.wiz = null; R(); } }) }), h('span', { class: 'grow' }),
          Button({ type: 'primary', label: w.busy ? 'بنحفظ…' : last ? (w.when === 'now' ? 'ابدأ الإرسال' : 'جدولة الحملة') : 'التالي: ' + STEPS[w.step + 1], disabled: w.busy || !!why, attrs: Object.assign({ 'data-wz-next': '' }, why ? { 'data-wz-why': why } : {}), onClick: () => next(w) }))];
    }

    // ======================= تفاصيل الحملة =======================
    const REC = [['', 'الكل'], ['went', 'اتبعتلهم'], ['queued', 'مستنيين'], ['skipped', 'ماتبعتلهمش'], ['failed', 'ما اتبعتتش']];
    const REC_W = { queued: ['مستني', 'neutral'], claimed: ['بيتبعت', 'info'], sent: ['اتبعتت', 'info'], delivered: ['اتسلمت', 'brand'], read: ['اتقرت', 'success'], replied: ['ردّ', 'success'], ordered: ['عمل أوردر', 'success'], failed: ['ما اتبعتتش', 'error'], opted_out: ['ماتبعتلوش', 'gold'], skipped: ['ماتبعتلوش', 'gold'] };
    let rec = { key: '' };
    function recipients(k) {
      const sig = [k.id, st.recFilter, k.status, k.sent, k.delivered, k.read, k.replies, k.failed, k.skipped, k.optedOut, k.queued].join('|');
      if (rec.key !== sig && !rec.busy) { const mine = { key: sig, id: k.id, busy: true, rows: rec.id === k.id && rec.filter === st.recFilter ? rec.rows : null, total: rec.total || 0, filter: st.recFilter, err: '' }; rec = mine;
        CI().recipients(k.id, { status: st.recFilter }).then((r) => { if (rec !== mine) return; rec = Object.assign({}, mine, { busy: false }, r.ok ? { rows: r.rows, total: r.total } : { rows: mine.rows || [], err: 'مقدرناش نجيب المستلمين — جرّب «تحديث»' }); if (st.campaign === k.id) R(); }); }
      return rec;
    }
    const moreRecipients = (k) => { const mine = rec; if (mine.busy) return; mine.busy = true; CI().recipients(k.id, { status: st.recFilter, from: mine.rows.length }).then((r) => { mine.busy = false; if (rec !== mine) return; if (r.ok) { const had = new Set(mine.rows.map((q) => q.id)); mine.rows = mine.rows.concat(r.rows.filter((q) => !had.has(q.id))); mine.total = r.total; } else K.toast('مقدرناش نجيب الباقي — جرّب تاني', 'error'); R(); }); };
    const recWhy = (r) => (r.status === 'failed' ? UX().failWord(r.why) : r.status === 'opted_out' ? UX().SKIP_ONE.opted_out : r.status === 'skipped' ? UX().SKIP_ONE[r.why] || r.why || '—' : r.why === 'stop' ? 'كتب «إيقاف»' : r.reply ? '«' + r.reply + '»' : '—');
    function Details(k) {
      const manage = can().manage; const c = S.channels[k.channel]; const I = CI().ensure(); const wait = UX().waitLine(k, c); const why = stopLine(k); const over = k.sent + k.failed + k.skipped + k.optedOut; const left = over || k.queued ? k.queued : k.size; const all = Math.max(k.size, over + left); const d = k.status === 'مسودة' ? {} : recipients(k);
      const mini = (label, v, note) => h('div', { class: 'kvc' }, h('span', { class: 't-small' }, label), h('b', null, K.Num(n0(v))), note ? h('span', { class: 't-small help' }, note) : null);
      const act = [manage && k.status === 'مسودة' ? Button({ size: 'sm', type: 'primary', label: 'تكملة التعديل', onClick: () => startWizard(fromCampaign(k)) }) : null,
        manage && ['شغالة', 'مجدولة'].includes(k.status) ? Button({ size: 'sm', label: 'إيقاف مؤقت', attrs: { 'data-camp-pause': '' }, onClick: () => setStatus(k, 'متوقفة', 'اتوقفت مؤقتًا') }) : null, manage && k.status === 'متوقفة' ? Button({ size: 'sm', type: 'primary', label: 'تكملة الإرسال', attrs: { 'data-camp-resume': '' }, onClick: () => setStatus(k, 'مجدولة', 'رجعت تكمّل') }) : null,
        manage ? Button({ size: 'sm', label: 'نسخ كحملة جديدة', onClick: () => startWizard(copyOf(k)) }) : null, manage && k.status === 'مسودة' ? Button({ size: 'sm', type: 'danger', label: 'مسح المسودة', onClick: () => K.confirm({ title: 'مسح المسودة؟', text: k.name, okType: 'danger', okLabel: 'امسح', onOk: async () => { const r = await A().deleteCampaign(k.id); if (done(r, 'اتمسحت')) { st.campaign = null; R(); } } }) }) : null,
        k.status === 'مسودة' ? null : Button({ size: 'sm', type: 'text', icon: 'refresh', label: 'تحديث', attrs: { 'data-camp-refresh': '' }, onClick: async () => { rec.key = ''; await A().refreshCampaigns(); CI().load(true); } })];
      return [h('div', { class: 'row-f' }, Button({ type: 'text', size: 'sm', icon: 'chevR', label: 'كل الحملات', attrs: { 'data-camp-back': '' }, onClick: () => { st.campaign = null; R(); } })),
        h('section', { class: 'card pad csc-head', 'data-camp-detail': k.status }, h('div', { class: 'row-f' }, K.Tag(TONE[k.status] || 'neutral', k.status), h('b', null, k.status === 'مسودة' ? cuN(k.size) : n0(k.sent) + ' من ' + n0(all) + ' اتبعتت'), h('span', { class: 'grow' }), small((c ? c.name : k.from || '—') + (k.scheduledAt && k.status !== 'مسودة' ? ' · ' + UX().whenOf(Date.parse(k.scheduledAt)) : ''))), k.status === 'مسودة' ? null : U.ProgressBar('brand', all ? over / all : 0),
          why ? h('div', { 'data-camp-stopped': k.stopped }, U.InlineNote({ kind: 'warning', children: why + '. راجع السبب، و«تكملة الإرسال» بتكمّل للباقي.' })) : wait ? h('div', { 'data-camp-wait': '' }, U.InlineNote({ kind: wait.tone, children: wait.text })) : null, h('div', { class: 'acts-inline start' }, act.filter(Boolean))),
        k.status === 'مسودة' ? null : h('div', { class: 'cards' }, K.Stat('اتسلمت', n0(k.delivered), 'رسالة', k.sent ? pctS(k.delivered, k.sent) + ' من اللي اتبعتت' : '—'), K.Stat('اتقرت', n0(k.read), 'رسالة', k.delivered ? pctS(k.read, k.delivered) + ' من اللي اتسلمت' : '—'), K.Stat('ردود', n0(k.replies), 'رد', 'بتدخل صندوق الرسايل'), I.orders ? K.Stat('أوردرات', n0(ordN(k)), 'أوردر', 'إيراد ' + n0(ordT(k)) + ' ج.م · في 7 أيام من الرسالة') : null),
        k.status === 'مسودة' ? null : h('section', { class: 'card pad' }, h('div', { class: 'kvg four', 'data-camp-counts': '' }, mini('مستنيين دورهم', left), mini('ماتبعتلهمش', k.skipped + k.optedOut, 'مستبعدين وقت الإرسال'), mini('ما اتبعتتش', k.failed), mini('كتبوا «إيقاف»', k.stops))),
        K.Section('الرسالة', h('div', { class: 'brow out' }, h('div', { class: 'bub b-out' }, h('div', { class: 'tx' }, k.body ? CS.withOptOut(k.body) : '—'))), null, { sub: (k.seg ? 'شريحة «' + k.seg + '»' : 'من غير شريحة') + (k.exclude.length ? ' · مستبعد ' + cuN(k.exclude.length) + ' بالاسم' : '') + (k.discountCode ? ' · كود ' + k.discountCode : '') }),
        k.status === 'مسودة' ? null : K.TableSection({ title: 'المستلمين', noun: ['مستلم', 'المستلمين'], body: [h('div', { class: 'csc-recf', 'data-camp-recf': '' }, K.SubTabs({ items: REC.map(([id, label]) => ({ id, label })), active: st.recFilter || '', label: 'المستلمين حسب الحالة', onChange: (v) => { st.recFilter = v; R(); } })),
          d.err ? U.InlineNote({ kind: 'error', children: d.err }) : null, d.rows && d.rows.length ? U.Table({ headers: ['العميل', 'الحالة', 'التفاصيل', 'الوقت'], rows: d.rows.map((r) => { const cu = r.who ? C(r.who) : null; const [t, tone] = REC_W[r.status] || [r.status, 'neutral']; return [cu ? whoCell(cu) : small('عميل ملفه اتمسح'), h('span', { 'data-rec': r.status }, K.Tag(tone, t)), h('span', { class: 't-small' }, recWhy(r)), r.at ? UX().whenOf(Date.parse(r.at)) : '—']; }) })
            : d.rows ? K.Empty('مفيش حد هنا', 'غيّر الاختيار اللي فوق.') : U.InlineNote({ children: 'بنحمّل المستلمين…' }),
          d.rows && d.rows.length < d.total ? h('div', { class: 'csc-more' }, Button({ size: 'sm', label: 'عرض كمان (' + n0(d.total - d.rows.length) + ')', attrs: { 'data-rec-more': '' }, onClick: () => moreRecipients(k) })) : null].filter(Boolean) })];
    }

    return { Segments, Campaigns, editSegment, addToSegment, saveAsSegment, startWizard, saveDraft, wizTitle, picker, audience };
  }

  root.IBCsCampaigns = { create, cairoMs, cairoOf, badVars, FILLS };
})(typeof window !== 'undefined' ? window : globalThis);
