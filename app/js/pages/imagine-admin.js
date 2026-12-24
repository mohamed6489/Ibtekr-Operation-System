/* «تخيّل» — the team's page for «تخيّل مع ابتكر» (docs/superpowers/plans/2026-12-23-imagine.md phase 3; decision 2: a page in the
   side menu; decision 35: everything the customers' page is made of lives in its own panel). Not a block: IBPages.register('imagine').
   On IBImagineData (the RPCs of 0291 / 0306 and the private bucket «imagine») and IBImagineRules (the pure rules). Three tabs:
   - «لوحة التحكم»: the panel (app/imagine-admin.html) in a frame — the designs, the buttons on the products' pages, the settings. While it
     is open the frame stays as it is (this page drawn again would load it from its start under the member's hands), it opens again where
     it was, and leaving it with work not saved asks first.
   - «التشغيل والصلاحيات»: the page on / off for the customers, and who edits (the admin — roles × levels).
   - «الإحصائيات»: the anonymous counters (opens, rooms, styles, colours, budgets, designs, pieces, the two popups) of 7 / 30 / 90 days.
   The page itself is the editors' (imagine_can_edit — the menu hides it from the others). No customer data anywhere. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit;
  const { h, Icon, Button } = U;
  const D = () => window.IBImagineData;
  const RL = () => window.IBImagineRules;
  const HOME = 'admin-overview';
  const st = { tab: 'panel', at: HOME, fresh: false, rows: null, loading: false, err: '', set: null, setErr: '', days: 30, stats: null, statsErr: '', statsDays: null, busy: {} };
  const frame = () => document.querySelector('#pg-imagine [data-ima-frame]');
  const barred = () => !!D() && D().can() === false;
  // the panel is open: only the line above it changes — a page drawn again loads the frame from its start (a design half made would go)
  const R = () => {
    if (window.IBPages.current !== 'imagine') return;
    const line = document.querySelector('#pg-imagine [data-ima-off]');
    if (st.tab === 'panel' && frame() && line && !barred()) { line.replaceChildren(...[offNote()].filter(Boolean)); return; }
    window.IBPages.render('imagine');
  };
  const cfg = () => (st.set || {});

  async function load() {
    if (st.loading || !D()) return; st.loading = true; st.err = ''; R();
    const [s, l] = await Promise.all([D().settings(), D().looks()]);
    st.loading = false;
    st.set = s.ok ? s.settings : null; st.setErr = s.ok ? '' : s.message;
    st.rows = l.ok ? l.rows : []; st.err = l.ok ? '' : l.message;
    R();
  }

  // ---------------------------------------------------------------- «لوحة التحكم»: the panel in its frame (imagine-admin.html)
  // where the member is inside it: drawn again (another tab or page and back) it opens there
  const keepPlace = () => {
    if (st.fresh) { st.fresh = false; return; }
    const f = frame(); if (!f) return;
    try { const hs = f.contentWindow.location.hash.slice(1); if (/^admin-[A-Za-z0-9-]{1,80}$/.test(hs)) st.at = hs; } catch (e) { /* not loaded yet */ }
  };
  // work not saved in it: the panel's own leave guards answer the browser's question, asked without leaving
  const unsaved = () => {
    const f = frame(); if (st.tab !== 'panel' || !f) return false;
    try { const w = f.contentWindow, e = new w.Event('beforeunload', { cancelable: true }); w.dispatchEvent(e); return e.defaultPrevented; } catch (e) { return false; }
  };
  const leave = (go) => {
    if (!unsaved()) { go(); return; }
    K.confirm({ title: 'فيه تغييرات لسه ماتحفظتش في لوحة التحكم', text: 'لو خرجت دلوقتي التغييرات دي هتروح.', cancelLabel: 'ارجع للوحة', okLabel: 'اخرج من غير حفظ', okType: 'danger', onOk: go });
  };
  function panelTab() {
    return [h('iframe', { class: 'ima-frame', src: 'imagine-admin.html#' + st.at, title: 'لوحة تحكم تخيّل', 'data-ima-frame': '' }),
      h('p', { class: 't-small sub ima-frame-note' }, 'التصميمات، وزراير صفحات المنتجات، وكل إعدادات صفحة العملاء. ',
        h('a', { href: 'imagine-admin.html', target: '_blank', rel: 'noopener', 'data-ima-panel-open': '' }, 'افتحها في صفحة لوحدها'))];
  }

  const LV = [['manager', 'مدير'], ['employee', 'موظف'], ['viewer', 'مشاهد']];
  function settingsTab() {
    if (!st.set) { if (!st.loading && !st.setErr) setTimeout(load); return [st.setErr ? U.InlineNote({ kind: 'error', children: st.setErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: load }) }) : K.Empty('بنحمّل…', '')]; }
    const S = st.set;
    const onCard = K.Section('صفحة تخيّل', [K.Switch({ id: 'ima-on', label: 'الصفحة شغالة للعملاء', checked: !!S.on, disabled: !!st.busy.on,
      help: S.on ? 'أي حد معاه اللينك يقدر يفتحها — من غير تسجيل دخول' : 'مقفولة: اللي يفتح اللينك بيشوف «تخيّل جاي قريب»',
      onChange: async (v) => { st.busy.on = true; R(); const x = await D().settingsSet({ on: v }); st.busy.on = false; if (!x.ok) { K.toast(x.message, 'error'); R(); return; } st.set = x.settings; K.toast(v ? 'صفحة تخيّل اشتغلت' : 'صفحة تخيّل اتقفلت', 'success'); R(); } }),
      !(st.rows || []).some((r) => r.status === 'pub') ? U.InlineNote({ kind: 'warning', children: 'مفيش ولا تصميم منشور — العميل هيلاقي الغرف فاضية. انشر تصميمات الأول.' }) : null], null, { th: false, cols: false });
    onCard.setAttribute('data-set-instant', '');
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
      U.InlineNote({ children: (S.editors_custom ? 'متعدّلة من الأدمن. ' : 'دلوقتي الافتراضي: «التصميم» مدير وموظف. ') + 'اللي هنا بيشوف صفحة «تخيّل» ويعدّل تصميماتها وزرايرها وإعداداتها — الخصم وصور العملاء للأدمن بس. الدور الإضافي بيتحسب «موظف».' }),
      S.is_admin ? null : U.InlineNote({ kind: 'info', children: 'القايمة دي الأدمن بس اللي بيغيّرها.' })],
      S.is_admin && S.editors_custom ? [Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-ima-ed-reset': '' }, onClick: () => K.confirm({ title: 'ترجّع «مين يعدّل» للافتراضي؟', text: '«التصميم» مدير وموظف والأدمن.', okLabel: 'رجّع', onOk: () => writeEd(null, 'رجعت للافتراضي') }) })] : null,
      { sub: 'بالدور والمستوى', th: false, cols: false });
    edCard.setAttribute('data-set-instant', '');
    const rest = U.InlineNote({ children: 'لينك الصفحة وزراير المنتجات وأداة الصور وتكلفتها والبيع والخصم في إعدادات لوحة التحكم.',
      action: Button({ size: 'sm', label: 'افتح إعدادات اللوحة', attrs: { 'data-ima-rest': '' }, onClick: () => go('panel', 'admin-settings') }) });
    return [onCard, edCard, rest];
  }

  async function loadStats() {
    if (st.busy.stats) return; st.busy.stats = true; st.statsErr = '';
    const from = new Date(Date.now() - (st.days - 1) * 864e5); const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(from);
    const x = await D().stats(day); st.busy.stats = false; st.statsDays = st.days;
    st.stats = x.ok ? x.rows : []; st.statsErr = x.ok ? '' : x.message;
    D().products(st.stats.filter((r) => (r.kind === 'product' || r.kind === 'try') && Number(r.key) > 0).map((r) => Number(r.key))).then(R); R();
  }
  function statsTab() {
    if (st.stats === null || st.statsDays !== st.days) { if (!st.busy.stats) setTimeout(loadStats); return [K.Empty('بنحمّل الإحصائيات…', '')]; }
    if (st.statsErr) return [U.InlineNote({ kind: 'error', children: st.statsErr, action: Button({ size: 'sm', label: 'جرّب تاني', onClick: loadStats }) })];
    const S = RL().statsOf(st.stats, cfg());
    const byLook = new Map((st.rows || []).map((r) => [RL().lookKey(r.id), r.title]));
    const per = U.Select({ id: 'ima-days', label: 'الفترة', value: String(st.days), search: false, options: [['7', 'آخر 7 أيام'], ['30', 'آخر 30 يوم'], ['90', 'آخر 90 يوم']].map(([value, label]) => ({ value, label })), onChange: (v) => { st.days = Number(v); R(); } });
    const top = (list) => (list[0] ? list[0][0] + ' (' + list[0][1] + ')' : '—');
    const tbl = (title, list, head) => K.Section(title, [list.length ? U.Table({ cls: 'dt', caption: title, headers: [head, 'العدد'], rows: list.slice(0, 10).map(([k, n]) => [k, K.Num(n)]) }) : K.Empty('لسه مفيش', 'أول ما العملاء يختاروا هتبان هنا.')], null, { th: false, cols: false });
    const looks = S.looks.map(([k, n]) => [byLook.get(k) || 'تصميم اتمسح', n]);
    const prods = (list) => list.map(([k, n]) => { const p = D().productOf(Number(k)); return [p ? p.name : 'منتج #' + k, n]; });
    return [h('div', { class: 'ima-tools' }, per),
      h('div', { class: 'cards' }, K.Stat('مرات فتح الصفحة', K.n0(S.open)), K.Stat('أكتر غرفة', top(S.rooms)), K.Stat('أكتر ستايل', top(S.styles)), K.Stat('أكتر ميزانية', top(S.budgets))),
      h('div', { class: 'cards' }, K.Stat('فتحوا «ابني أوضتك»', K.n0(S.studio)), K.Stat('فتحوا «جرّب منتجك»', K.n0(S.tries)), K.Stat('صور اتعملت للعملاء', K.n0(S.made)), K.Stat('ضافوا للعربة', K.n0(S.carts))),
      U.InlineNote({ children: 'عدّادات من غير أي بيانات عن الشخص — مفيش اسم ولا رقم ولا عنوان (IP).' }),
      h('div', { class: 'ima-stats' }, tbl('الغرف', S.rooms, 'نوع الغرفة'), tbl('الستايلات', S.styles, 'الستايل'), tbl('الألوان', S.colors, 'اللون'), tbl('الميزانيات', S.budgets, 'النطاق'),
        tbl('التصميمات اللي اتفتحت', looks, 'التصميم'), tbl('القطع اللي اتداس عليها', prods(S.products), 'القطعة'), tbl('القطع اللي اتجرّبت', prods(S.tried), 'القطعة'))];
  }

  const TABS = [['panel', 'لوحة التحكم'], ['settings', 'التشغيل والصلاحيات'], ['stats', 'الإحصائيات']];
  const pageUrl = () => { const s = cfg().site; return s && s.on && s.ar ? s.ar : 'imagine.html'; }; // the store's own page once it is there (decision 26)
  function go(id, at) {
    st.tab = id; if (at) { st.at = at; st.fresh = true; } if (id !== 'panel') { st.set = null; st.rows = null; st.stats = null; }
    try { history.replaceState(null, '', '#imagine-' + id); } catch (e) { /* sandboxed */ } R();
  }
  function offNote() {
    return st.set && !st.set.on && st.tab !== 'settings' ? U.InlineNote({ kind: 'warning', children: h('span', null, 'صفحة تخيّل مقفولة للعملاء دلوقتي — بتتشغّل من ', h('button', { type: 'button', class: 'ima-ttl', onClick: () => leave(() => go('settings')) }, '«التشغيل والصلاحيات»'), '.') }) : null;
  }
  function view() {
    keepPlace();
    if (!st.set && !st.loading && !st.setErr && D()) setTimeout(load);
    if (barred()) return [K.PageHead('تخيّل', ''), U.InlineNote({ kind: 'warning', children: 'صفحة «تخيّل» مش من صلاحياتك — الأدمن بيحدد مين يعدّلها.' })];
    const head = K.PageHead('تخيّل', 'صفحة «تخيّل مع ابتكر» للعملاء: التصميمات والزراير والإعدادات، ومين يعدّلها، والأرقام',
      [Button({ icon: 'external', label: 'افتح صفحة تخيّل', onClick: () => window.open(pageUrl(), '_blank', 'noopener') })]);
    const tabs = K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label })), active: st.tab, label: 'أقسام تخيّل', onChange: (id) => { if (id !== st.tab) leave(() => go(id)); } });
    const body = st.tab === 'settings' ? settingsTab() : st.tab === 'stats' ? statsTab() : panelTab();
    return [head, tabs, h('div', { 'data-ima-off': '' }, offNote()), h('div', { class: 'panel ima-panel', role: 'tabpanel', 'aria-labelledby': 'tab-' + st.tab }, ...body.filter(Boolean))].filter(Boolean);
  }
  function route(hs) {
    if (hs === 'imagine') { st.tab = 'panel'; st.at = HOME; st.fresh = true; return true; } // the menu: the page's first view
    const m = /^imagine-(panel|looks|lists|settings|stats)$/.exec(hs); if (!m) return false;
    const tab = m[1] === 'looks' || m[1] === 'lists' ? 'panel' : m[1]; if (tab !== st.tab && tab !== 'panel') { st.set = null; st.rows = null; st.stats = null; } // read again: the panel may have changed them
    st.tab = tab; return true;
  }
  // the team read again (a live signal): nothing here changes but on the two tabs that show it — another member signed in: from the start
  let who = null;
  document.addEventListener('ib:directory', () => {
    const me = window.IBDirectory && window.IBDirectory.me && window.IBDirectory.me(); const id = me ? me.id : null;
    if (id !== who) { who = id; Object.assign(st, { at: HOME, fresh: true, rows: null, set: null, setErr: '', stats: null }); if (window.IBPages.current === 'imagine') window.IBPages.render('imagine'); return; }
    if (st.tab !== 'panel') { st.rows = null; st.set = null; st.stats = null; } R();
  });
  document.addEventListener('ib:imagine', R);
  window.IBImagineTeam = { load, st };
  window.IBPages.register('imagine', { title: 'تخيّل', hash: route, defaultHash: () => 'imagine-' + st.tab, canLeave: leave, view });
})();
