/* «تخيّل» — the team's page for «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md phase 3; decision 2: a page in the
   side menu). Not a block: IBPages.register('imagine'). On IBImagineData (the RPCs of 0291 and the private bucket «imagine») and
   IBImagineRules (the pure rules). Three tabs:
   - «لوحة التحكم»: the prototype's own admin (app/imagine-admin.html — decision 21 in part two) inside the page: the looks and their
     pieces and dots, the AI pictures, the questions, the studio's rules / palettes / roles, the selling settings.
   - «الإعدادات»: the page on / off, its link («نسخ» · واتساب · «افتح صفحة تخيّل»), who edits (the admin — roles × levels), the AI
     image tool from the tools the system already links (IBImageTools — nothing is linked here, no key).
   - «الإحصائيات»: the anonymous counters (opens, rooms, styles, colours, budgets, looks, pieces) of the last 7 / 30 / 90 days.
   The page itself is the editors' (imagine_can_edit — the menu hides it from the others). No customer data anywhere. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Icon, Button } = U;
  const D = () => window.IBImagineData;
  const RL = () => window.IBImagineRules;
  const st = { tab: 'panel', rows: null, loading: false, err: '', set: null, setErr: '', f: 'all', room: 'all', q: '', days: 30, stats: null, statsErr: '', statsDays: null, tools: null, busy: {} };
  const R = () => { if (window.IBPages.current === 'imagine') window.IBPages.render('imagine'); };
  const cfg = () => (st.set || {});

  async function load() {
    if (st.loading || !D()) return; st.loading = true; st.err = ''; R();
    const [s, l] = await Promise.all([D().settings(), D().looks()]);
    st.loading = false;
    st.set = s.ok ? s.settings : null; st.setErr = s.ok ? '' : s.message;
    st.rows = l.ok ? l.rows : []; st.err = l.ok ? '' : l.message;
    if (l.ok) D().products(l.rows.flatMap((r) => (r.items || []).map((x) => x.id))).then(R);
    R();
  }

  // ---------------------------------------------------------------- «لوحة التحكم»: the prototype's own panel (imagine-admin.html — decision 21)
  function panelTab() {
    const src = 'imagine-admin.html#admin-overview';
    return [h('iframe', { class: 'ima-frame', src, title: 'لوحة تحكم تخيّل', 'data-ima-frame': '' }),
      h('p', { class: 't-small sub ima-frame-note' }, 'اللوكات والأسئلة وقواعد التصميم والبيع — نفس لوحة البروتوتايب. ',
        h('a', { href: 'imagine-admin.html', target: '_blank', rel: 'noopener', 'data-ima-panel-open': '' }, 'افتحها في صفحة لوحدها'))];
  }

  const LV = [['manager', 'مدير'], ['employee', 'موظف'], ['viewer', 'مشاهد']];
  async function loadTools() {
    const M = window.IBMarketing; if (st.tools || !M || !M.imageTools) return;
    st.tools = { loading: true }; let r = null; try { r = await M.imageTools(); } catch (e) { r = null; }
    st.tools = r && r.ok ? { linked: r.linked || [], paused: r.paused || {} } : { err: true }; R();
  }
  function settingsTab() {
    if (!st.set) { if (!st.loading && !st.setErr) setTimeout(load); return [st.setErr ? U.InlineNote({ kind: 'error', children: st.setErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) }) : K.Empty('بنحمّل…', '')]; }
    const S = st.set;
    const onCard = K.Section('صفحة تخيّل', [K.Switch({ id: 'ima-on', label: 'الصفحة شغالة للعملاء', checked: !!S.on, disabled: !!st.busy.on,
      help: S.on ? 'أي حد معاه اللينك يقدر يفتحها — من غير تسجيل دخول' : 'مقفولة: اللي يفتح اللينك بيشوف «تخيّل جاي قريب»',
      onChange: async (v) => { st.busy.on = true; R(); const x = await D().settingsSet({ on: v }); st.busy.on = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } st.set = x.settings; K.toast(v ? 'صفحة تخيّل اشتغلت' : 'صفحة تخيّل اتقفلت', 'success'); R(); } }),
      !(st.rows || []).some((r) => r.status === 'pub') ? U.InlineNote({ kind: 'warning', children: 'مفيش ولا لوك منشور — العميل هيلاقي الغرف فاضية. انشر لوكات الأول.' }) : null], null, { th: false, cols: false });
    onCard.setAttribute('data-set-instant', '');
    const link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'imagine.html';
    const copy = () => { try { navigator.clipboard.writeText(link).then(() => K.toast('اتنسخ لينك تخيّل', 'success'), () => K.toast('اتنسخ لينك تخيّل')); } catch (e) { K.toast('اتنسخ لينك تخيّل'); } };
    const linkCard = K.Section('لينك صفحة تخيّل', [h('div', { class: 'ima-link' }, h('code', { dir: 'ltr' }, link)),
      h('div', { class: 'row ima-acts' }, Button({ icon: 'copy', label: 'نسخ', attrs: { 'data-ima-copy': '' }, onClick: copy }),
        h('a', { class: 'btn btn-default', href: 'https://wa.me/?text=' + encodeURIComponent('تخيّل بيتك مع ابتكر: ' + link), target: '_blank', rel: 'noopener', 'data-ima-wa': '' }, Icon('whatsapp', 'sm'), 'واتساب'),
        h('a', { class: 'btn btn-default', href: 'imagine.html', target: '_blank', rel: 'noopener', 'data-ima-open-page': '' }, Icon('external', 'sm'), 'افتح صفحة تخيّل'))],
      null, { sub: 'الزرار اللي هيتحط على الموقع بعدين بيودّي على اللينك ده', th: false, cols: false });
    // who edits — the admin changes it (roles × levels, like the assistants' access)
    const roles = ((window.IBDirectory && window.IBDirectory.roles && window.IBDirectory.roles()) || []).filter((r) => r.id !== 'admin' && !r.hidden);
    const cur = S.editors || {};
    const writeEd = async (next, said) => { if (st.busy.ed) return; st.busy.ed = true; R(); const x = await D().editorsSet(next); st.busy.ed = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } K.toast(said, 'success'); await load(); };
    const toggle = (r, lv) => { const next = JSON.parse(JSON.stringify(cur)); const L = new Set(next[r.id] || []); const on = L.has(lv[0]); if (on) L.delete(lv[0]); else L.add(lv[0]);
      next[r.id] = LV.map((x) => x[0]).filter((x) => L.has(x)); if (!next[r.id].length) delete next[r.id]; writeEd(next, (on ? 'اتشال ' : 'اتضاف ') + lv[1] + ' «' + r.name + '»'); };
    const edRows = roles.map((r) => h('li', { class: 'ag-acc-row', 'data-ima-role': r.id }, h('b', null, r.name), h('div', { class: 'ag-acc-lv' }, LV.map((lv) => {
      const on = (cur[r.id] || []).includes(lv[0]);
      return S.is_admin ? h('button', { type: 'button', class: 'chip ag-acc-chip', 'aria-pressed': String(on), disabled: !!st.busy.ed, 'data-ima-ed': r.id + ':' + lv[0], onClick: () => toggle(r, lv) }, on ? Icon('check', 'sm') : null, h('span', null, lv[1]))
        : on ? K.Tag('success', lv[1], 'check') : null; }))));
    const edCard = K.Section('مين يعدّل «تخيّل»', [h('ul', { class: 'ag-acc' }, h('li', { class: 'ag-acc-row fixed' }, h('b', null, 'الأدمن'), h('span', { class: 't-small sub' }, 'دايمًا')), edRows),
      U.InlineNote({ children: (S.editors_custom ? 'متعدّلة من الأدمن. ' : 'دلوقتي الافتراضي: «التصميم» مدير وموظف. ') + 'اللي هنا بيشوف صفحة «تخيّل» ويعدّل لوكاتها وقوايمها وإعداداتها. الدور الإضافي بيتحسب «موظف».' }),
      S.is_admin ? null : U.InlineNote({ kind: 'info', children: 'القايمة دي الأدمن بس اللي بيغيّرها.' })],
      S.is_admin && S.editors_custom ? [Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-ima-ed-reset': '' }, onClick: () => K.confirm({ title: 'ترجّع «مين يعدّل» للافتراضي؟', text: '«التصميم» مدير وموظف والأدمن.', okLabel: 'رجّع', onOk: () => writeEd(null, 'رجعت للافتراضي') }) })] : null,
      { sub: 'بالدور والمستوى', th: false, cols: false });
    edCard.setAttribute('data-set-instant', '');
    // the AI image tool: one of the tools the system already links (decision 8) — no key, no link here
    const IT = window.IBImageTools; if (!st.tools) setTimeout(loadTools);
    const ai = S.ai || {}; const T = IT ? IT.TOOLS : [];
    const stateOf = (t) => { const s = st.tools; if (!s || s.loading) return 'بنقرا الربط…'; if (s.err) return ''; if ((s.linked || []).includes(t.link)) return 'مربوط'; if (s.paused && s.paused[t.link]) return 'موقوف مؤقتًا'; return 'مش مربوط'; };
    const writeAi = async (next) => { if (st.busy.ai) return; st.busy.ai = true; const x = await D().settingsSet({ ai: next }); st.busy.ai = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } st.set = x.settings; K.toast('أداة الصور اتحفظت', 'success'); R(); };
    const toolSel = U.Select({ id: 'ima-ai-tool', label: 'أداة الصور', value: ai.tool || '', placeholder: 'مش محددة', search: false,
      options: T.map((t) => { const s = stateOf(t); return { value: t.id, label: t.short + (s ? ' — ' + s : '') }; }),
      onChange: (v) => { const md = IT.modelFor(v, 'ref') || (IT.modelsOf(v)[0]) || null; writeAi({ tool: v, model: md ? md.id : null }); } });
    const models = ai.tool && IT ? IT.modelsOf(ai.tool) : [];
    const modelSel = ai.tool ? U.Select({ id: 'ima-ai-model', label: 'الموديل', value: ai.model || '', search: models.length > 8, options: models.map((x) => ({ value: x.id, label: x.name })), onChange: (v) => writeAi({ tool: ai.tool, model: v }) }) : null;
    const picked = ai.tool && T.find((t) => t.id === ai.tool); const pState = picked ? stateOf(picked) : '';
    const aiCard = K.Section('أداة الذكاء الاصطناعي للصور', [h('div', { class: 'row cols2' }, toolSel, modelSel),
      picked && pState && pState !== 'مربوط' && pState !== 'بنقرا الربط…' ? U.InlineNote({ kind: 'warning', children: '«' + picked.short + '» ' + pState + ' — بيتربط من «الإعدادات › الربط بالمنصات».' }) : null,
      U.InlineNote({ children: 'من الأدوات اللي متوصّلة أصلًا في السيستم (نفس أدوات الكامبين) — مفيش مفتاح بيتحط هنا. أي أداة جديدة تتربط بتظهر هنا لوحدها. زرار «ولّد صورة الغرفة» في اللوك بيعمل الصورة بالأداة دي (بفلوس على رصيدها — السعر بيظهر قبل «ولّد»)، ولسه تقدر ترفع صورة جاهزة.' })],
      null, { sub: 'Magnific · الـ Space · Higgsfield · OpenAI · Gemini — حسب اللي مربوط', th: false, cols: false });
    aiCard.setAttribute('data-set-instant', '');
    return [onCard, linkCard, edCard, aiCard];
  }

  async function loadStats() {
    if (st.busy.stats) return; st.busy.stats = true; st.statsErr = '';
    const from = new Date(Date.now() - (st.days - 1) * 864e5); const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(from);
    const x = await D().stats(day); st.busy.stats = false; st.statsDays = st.days;
    st.stats = x.ok ? x.rows : []; st.statsErr = x.ok ? '' : x.message;
    D().products(st.stats.filter((r) => r.kind === 'product').map((r) => Number(r.key))).then(R); R();
  }
  function statsTab() {
    if (st.stats === null || st.statsDays !== st.days) { if (!st.busy.stats) setTimeout(loadStats); return [K.Empty('بنحمّل الإحصائيات…', '')]; }
    if (st.statsErr) return [U.InlineNote({ kind: 'error', children: st.statsErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: loadStats }) })];
    const S = RL().statsOf(st.stats, cfg());
    const byLook = new Map((st.rows || []).map((r) => [RL().lookKey(r.id), r.title]));
    const per = U.Select({ id: 'ima-days', label: 'الفترة', value: String(st.days), search: false, options: [['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['90', 'آخر 90 يوم']].map(([value, label]) => ({ value, label })), onChange: (v) => { st.days = Number(v); R(); } });
    const top = (list) => (list[0] ? list[0][0] + ' (' + list[0][1] + ')' : '—');
    const tbl = (title, list, head) => K.Section(title, [list.length ? U.Table({ cls: 'dt', caption: title, headers: [head, 'العدد'], rows: list.slice(0, 10).map(([k, n]) => [k, K.Num(n)]) }) : K.Empty('لسه مفيش', 'أول ما العملاء يختاروا هتبان هنا.')], null, { th: false, cols: false });
    const looks = S.looks.map(([k, n]) => [byLook.get(k) || 'لوك اتمسح', n]);
    const prods = S.products.map(([k, n]) => { const p = D().productOf(Number(k)); return [p ? p.name : 'منتج #' + k, n]; });
    return [h('div', { class: 'ima-tools' }, per),
      h('div', { class: 'cards' }, K.Stat('مرات فتح الصفحة', S.open), K.Stat('أكتر غرفة', top(S.rooms)), K.Stat('أكتر ستايل', top(S.styles)), K.Stat('أكتر ميزانية', top(S.budgets))),
      U.InlineNote({ children: 'عدّادات من غير أي بيانات عن الشخص — مفيش اسم ولا رقم ولا عنوان (IP).' }),
      h('div', { class: 'ima-stats' }, tbl('الغرف', S.rooms, 'نوع الغرفة'), tbl('الستايلات', S.styles, 'الستايل'), tbl('الألوان', S.colors, 'اللون'), tbl('الميزانيات', S.budgets, 'النطاق'),
        tbl('اللوكات اللي اتفتحت', looks, 'اللوك'), tbl('القطع اللي اتداس عليها', prods, 'القطعة'))];
  }

  const TABS = [['panel', 'لوحة التحكم'], ['settings', 'الإعدادات'], ['stats', 'الإحصائيات']];
  function view() {
    if (!st.set && !st.loading && !st.setErr && D()) setTimeout(load);
    if (D() && D().can() === false) return [K.PageHead('تخيّل', ''), U.InlineNote({ kind: 'warning', children: 'صفحة «تخيّل» مش من صلاحياتك — الأدمن بيحدد مين يعدّلها.' })];
    const head = K.PageHead('تخيّل', 'صفحة «تخيّل مع ابتكر» للعملاء: لوحة التحكم، والإعدادات، والإحصائيات',
      [Button({ icon: 'external', label: 'افتح صفحة تخيّل', onClick: () => window.open('imagine.html', '_blank', 'noopener') })]);
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label })), active: st.tab, label: 'أقسام تخيّل',
      onChange: (id) => { st.tab = id; if (id !== 'panel') { st.set = null; st.rows = null; st.stats = null; } try { history.replaceState(null, '', '#imagine-' + id); } catch (e) { /* sandboxed */ } R(); } });
    const off = st.set && !st.set.on ? U.InlineNote({ kind: 'warning', children: h('span', null, 'صفحة تخيّل مقفولة للعملاء دلوقتي — بتتشغّل من ', h('button', { type: 'button', class: 'ima-ttl', onClick: () => { st.tab = 'settings'; R(); } }, '«الإعدادات»'), '.') }) : null;
    const body = st.tab === 'settings' ? settingsTab() : st.tab === 'stats' ? statsTab() : panelTab();
    return [head, tabs, off, h('div', { class: 'panel ima-panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))].filter(Boolean);
  }
  function route(hs) { const m = /^imagine-(panel|looks|lists|settings|stats)$/.exec(hs); if (m) { st.tab = m[1] === 'looks' || m[1] === 'lists' ? 'panel' : m[1]; return true; } return false; }
  document.addEventListener('ib:directory', () => { st.rows = null; st.set = null; st.stats = null; st.tools = null; if (window.IBPages.current === 'imagine') R(); });
  document.addEventListener('ib:imagine', () => { if (window.IBPages.current === 'imagine') R(); });
  window.IBImagineTeam = { load, st };
  window.IBPages.register('imagine', { title: 'تخيّل', hash: route, defaultHash: () => 'imagine-' + st.tab, view });
})();
