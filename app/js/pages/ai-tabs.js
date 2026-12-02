/* IBAiTabs — a tab for every smart assistant in the header's popup (Safwat 2 Dec — docs/superpowers/plans/2026-12-02-ai-tabs.md):
   «حطلي تاب لكل المساعدين الأذكياء ويظهروا للموظفين على حسب دورهم بس المدير العام يبقى ظاهر للكل والإدارة يظهرلها كل المساعدين، ولما
   اقفل البوب أب وافتحه يفتحلي على آخر مساعد كنت بتكلم معاه سواء من قسم الذكاء الاصطناعي أو من البوب أب ده، وخلي فيه إمكانية إني ادوس
   عليه يكبر بالعرض كأني معاه في الشات بتاع قسم الذكاء الاصطناعي، ولو كلمت المدير العام على تاسك يوديني جوه البوب أب للمساعد المسؤول».

   - the tabs: «المدير العام» — the header's own assistant, everyone's — then the assistants this member may use, as «الذكاء الاصطناعي»
     lists them (IBAgentHost.list ← ai_agents_list: by his role and level, every one for the admin; the teacher for everyone)
   - an assistant's tab draws the page's SAME chat inside the popup (IBAgentHost.chat) — one chat on the screen: on «الذكاء الاصطناعي»
     itself a tab is a link to the page's own tab, and coming to that page takes the chat back to it
   - the popup opens on the last assistant talked to, here or on the page (this visit's tab, else user_prefs «ai.last»)
   - «كبّر بالعرض»: the popup at the page's own layout (the chats' list beside the chat); the choice stays for the visit
   Not a block: block 28 mounts it on its panel (mount / opened / closed / isManager / talked). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.IBAiTabs = api;
})(typeof window !== 'undefined' ? window : null, function (w) {
  const MANAGER = 'manager'; const PREF = 'ai.last';
  const MANAGER_TAB = Object.freeze({ id: MANAGER, name: 'المدير العام', icon: 'sliders' });
  const WIDE_W = 1180; const WIDE_H = 820; const EDGE = 16; const PHONE = 767;

  // ---------- the rules (pure) ----------
  const cleanId = (v) => (typeof v === 'string' && /^[a-z][a-z0-9_]{1,30}$/.test(v) ? v : '');
  /** The popup's tabs: the manager first, then the member's assistants in the page's own order — each once (the registry's «manager»
      is the first tab: the header's assistant). */
  function tabsOf(list) {
    const seen = new Set([MANAGER]); const out = [MANAGER_TAB];
    (Array.isArray(list) ? list : []).forEach((x) => { const id = x && cleanId(String(x.id || '')); if (!id || seen.has(id)) return; seen.add(id);
      out.push({ id, name: String(x.name || id).slice(0, 60), icon: typeof x.icon === 'string' && x.icon ? x.icon : 'sparkle' }); });
    return out;
  }
  /** The tab to open on: the one wanted while the member still has it; on «الذكاء الاصطناعي» itself always the manager (the page is the chat). */
  function pick(want, tabs, page) { if (page === 'ai') return MANAGER; return want && (tabs || []).some((t) => t.id === want) ? want : MANAGER; }
  /** The widened popup's box in a window: under the top bar and centred over the page's own area (bar = the top bar's box — it spans the
      content beside the side menu), never past the edges. */
  function wideBox(vw, vh, bar) {
    const L = bar ? Math.max(0, bar.left) : 0; const Rr = bar ? Math.min(vw, bar.right) : vw; const top = bar ? Math.max(EDGE, Math.round(bar.bottom) + 8) : EDGE;
    const width = Math.max(320, Math.min(WIDE_W, Rr - L - EDGE * 2, vw - EDGE)); const height = Math.max(320, Math.min(WIDE_H, vh - top - EDGE));
    return { left: Math.max(0, Math.round(L + (Rr - L - width) / 2)), top, width, height };
  }
  /** The neighbour a key moves to in the strip (RTL: the right arrow is the one before). */
  function stepTab(ids, cur, key) { const i = ids.indexOf(cur); if (i < 0 || !ids.length) return cur;
    if (key === 'Home') return ids[0]; if (key === 'End') return ids[ids.length - 1];
    if (key === 'ArrowRight') return ids[(i - 1 + ids.length) % ids.length]; if (key === 'ArrowLeft') return ids[(i + 1) % ids.length]; return cur; }

  // ---------- the popup ----------
  // want = the assistant to open on (the last one talked to or picked); tab = the one showing now (the manager on «الذكاء الاصطناعي» itself,
  // and until the member's list lands)
  const st = { want: MANAGER, tab: MANAGER, read: false, wide: false, open: false, late: false, uid: '', panel: null, strip: null, host: null, wideBtn: null, opt: null };
  const meId = () => { try { const D = w.IBDirectory; const m = D && D.me ? D.me() : null; return (m && m.id) || ''; } catch (e) { return ''; } };
  const UI = () => w && w.IBUI; const HOST = () => w && w.IBAgentHost; const pageNow = () => (w && w.IBPages ? w.IBPages.current : null);
  const phone = () => !!w && w.innerWidth <= PHONE;
  const prefGet = () => { try { const P = w.IBPrefs; const v = P && P.get ? P.get(PREF) : null; return v && typeof v === 'object' ? cleanId(v.agent) : ''; } catch (e) { return ''; } };
  const prefSet = (id) => { try { const P = w.IBPrefs; if (P && P.set && prefGet() !== id) P.set(PREF, { agent: id }); } catch (e) { /* the visit's own memory stays */ } };
  const tabsNow = () => tabsOf(HOST() && HOST().list ? HOST().list() : null);
  const isManager = () => st.tab === MANAGER;

  function drawHost() {
    if (!st.host || !st.open || isManager()) return; const H = HOST(); if (!H || !H.chat) return;
    const u = UI(); if (u && u.closePopover) u.closePopover(); // a menu of the chat drawn again loses its button
    st.host.replaceChildren(H.chat(st.tab));
  }
  function drawStrip() {
    if (!st.strip) return; const u = UI(); if (!u) return; const { h, Icon } = u; const tabs = tabsNow();
    const had = w.document.activeElement && st.strip.contains(w.document.activeElement);
    st.strip.replaceChildren(...tabs.map((t) => h('button', { type: 'button', class: 'ai-tab', role: 'tab', id: 'ai-tab-' + t.id, 'data-ai-tab': t.id, 'aria-selected': String(t.id === st.tab), tabindex: t.id === st.tab ? '0' : '-1',
      'aria-controls': t.id === MANAGER ? 'ai-mgr-list' : 'ai-host', title: t.name, onClick: () => show(t.id) }, Icon(t.icon, 'sm'), h('span', null, t.name))));
    const cur = st.strip.querySelector('[aria-selected="true"]');
    if (cur) { if (had) cur.focus(); const sr = st.strip.getBoundingClientRect(); const cr = cur.getBoundingClientRect(); if (cr.left < sr.left || cr.right > sr.right) st.strip.scrollLeft += (cr.left + cr.width / 2) - (sr.left + sr.width / 2); }
  }
  function place() {
    if (!st.panel || !st.open) return;
    if (phone() || !st.wide) { if (st.opt && st.opt.place) st.opt.place(); return; }
    const tb = w.document.querySelector('.topbar'); const r = tb && !tb.hidden ? tb.getBoundingClientRect() : null;
    const b = wideBox(w.innerWidth, w.innerHeight, r && r.width ? { left: r.left, right: r.right, bottom: r.bottom } : null);
    Object.assign(st.panel.style, { left: b.left + 'px', top: b.top + 'px', right: 'auto', width: b.width + 'px', height: b.height + 'px' });
  }
  function drawWide() {
    if (!st.panel) return; st.panel.classList.toggle('wide', st.wide);
    if (!st.wideBtn) return; const u = UI(); const label = st.wide ? 'صغّر' : 'كبّر بالعرض';
    st.wideBtn.setAttribute('aria-pressed', String(st.wide)); st.wideBtn.setAttribute('aria-label', label); st.wideBtn.title = st.wide ? 'رجّع المساعد لمقاسه' : 'كبّر المساعد بالعرض — زي شات «الذكاء الاصطناعي»';
    if (u) st.wideBtn.replaceChildren(u.Icon(st.wide ? 'shrink' : 'expand'));
  }
  /** The tab's body: the manager's own chat (block 28 draws it), or the assistant's chat in the host. */
  function apply() {
    if (!st.panel) return; const H = HOST();
    st.panel.setAttribute('data-ai-tab', st.tab);
    if (isManager() || !H || !st.open) { if (H) H.detach(); if (st.host) { st.host.replaceChildren(); st.host.hidden = true; } }
    else { H.attach(st.tab, drawHost); st.host.hidden = false; st.host.setAttribute('aria-labelledby', 'ai-tab-' + st.tab); drawHost(); }
    if (st.opt && st.opt.drawManager) st.opt.drawManager(); // (empties its list while an assistant's tab shows — IBAiTabs.isManager)
    drawStrip();
  }
  const focusBody = () => { if (!st.open) return; if (isManager()) { if (st.opt && st.opt.focusManager) st.opt.focusManager(); return; }
    const box = st.host && st.host.querySelector('#mk-ask'); if (box) box.focus(); };
  /** Show an assistant's tab (the manager's handoff, a click). On «الذكاء الاصطناعي» the page's own tab is the chat: it opens and the popup closes. */
  function show(id) {
    const want = id === MANAGER ? MANAGER : cleanId(id); if (!want) return false;
    if (want !== MANAGER && !tabsNow().some((t) => t.id === want)) return false; // not one of his
    st.want = want; st.late = false;
    if (want !== MANAGER && pageNow() === 'ai') { const H = HOST(); st.tab = MANAGER; if (H && H.goPage) H.goPage(want); if (st.opt && st.opt.close) st.opt.close(); return true; }
    st.tab = want;
    if (st.open) { apply(); focusBody(); }
    return true;
  }
  /** Coming to «الذكاء الاصطناعي» while a chat is hosted here: the page takes it (IBAgentHost.bind → aiView) and the popup closes — it
      comes back to that assistant on another page (st.want stays). */
  function release() { if (isManager()) return; st.tab = MANAGER; apply(); if (st.opt && st.opt.close && st.open) st.opt.close(); }

  function mount(panel, opt) {
    const u = UI(); if (!panel || !u || st.panel) return; const { h } = u;
    st.panel = panel; st.opt = opt || {};
    st.strip = h('div', { class: 'ai-tabs', role: 'tablist', 'aria-label': 'المساعدين الأذكياء', 'data-ai-tabs': '' });
    st.strip.addEventListener('keydown', (e) => { if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return; const ids = tabsNow().map((t) => t.id);
      const cur = (e.target.closest && e.target.closest('[data-ai-tab]') ? e.target.closest('[data-ai-tab]').getAttribute('data-ai-tab') : st.tab); const nx = stepTab(ids, cur, e.key);
      if (nx === cur) return; e.preventDefault(); e.stopPropagation(); if (show(nx)) { const b = st.strip.querySelector('[data-ai-tab="' + nx + '"]'); if (b) b.focus(); } });
    // the wheel moves the strip sideways (a mouse has no other way along it)
    st.strip.addEventListener('wheel', (e) => { if (st.strip.scrollWidth <= st.strip.clientWidth + 1 || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); st.strip.scrollLeft -= e.deltaY; }, { passive: false });
    st.host = h('div', { class: 'ai-host', id: 'ai-host', role: 'tabpanel', 'data-ai-host': '' }); st.host.hidden = true;
    const head = st.opt.head || panel.querySelector('.ai-head');
    if (head) { head.insertAdjacentElement('afterend', st.strip);
      st.wideBtn = h('button', { type: 'button', class: 'icon-btn ai-wide', 'data-ai-wide': '', 'aria-pressed': 'false', onClick: () => { st.wide = !st.wide; drawWide(); place(); } });
      const close = head.querySelector('button:last-of-type'); if (close) head.insertBefore(st.wideBtn, close); else head.append(st.wideBtn); }
    else panel.prepend(st.strip);
    panel.append(st.host); panel.setAttribute('data-ai-tab', MANAGER); drawWide(); drawStrip();
    const H = HOST(); if (H && H.bind) H.bind({ show, release, tour: typeof st.opt.tour === 'function' ? st.opt.tour : null });
    // the member's assistants landed: the strip fills, and the tab he was on last opens if he has not started with the manager yet
    w.document.addEventListener('ib:ai-agents', () => { if (!st.open) return; const late = st.late; st.late = false;
      if (late && isManager() && st.want !== MANAGER && pick(st.want, tabsNow(), pageNow()) === st.want && !(st.opt.busy && st.opt.busy())) { show(st.want); return; } drawStrip(); });
    w.addEventListener('resize', () => { if (st.open && st.wide) place(); });
  }
  /** The popup opened (block 28 placed it): the tab he was on last — this visit's, else the kept one. */
  function opened() {
    if (!st.panel) return; st.open = true;
    const me = meId(); if (me !== st.uid) { st.uid = me; st.read = false; st.want = MANAGER; st.wide = false; } // another member signed in on this page: nothing of the one before
    if (!st.read) { st.read = true; const kept = prefGet(); if (kept) st.want = kept; }
    const H = HOST(); const listed = H && H.list ? H.list(true) : null; // (asks for the list when it is not there yet — only here, a member signed in)
    st.tab = pick(st.want, tabsOf(listed), pageNow()); st.late = !listed && st.want !== MANAGER && pageNow() !== 'ai';
    drawWide(); place(); apply(); focusBody();
  }
  function closed() { if (!st.panel) return; st.open = false; st.late = false; const H = HOST(); if (H) H.detach(); if (st.host) { st.host.replaceChildren(); st.host.hidden = true; } }
  /** A message went to an assistant — here or on «الذكاء الاصطناعي»: the popup opens on it next time (kept for the member). */
  function talked(id) { const a = id === MANAGER ? MANAGER : cleanId(id); if (!a) return; st.uid = meId(); st.read = true; st.want = a; prefSet(a); }

  return Object.freeze({ MANAGER, PREF, tabsOf, pick, wideBox, stepTab, mount, opened, closed, show, talked, isManager, tab: () => st.tab, want: () => st.want, isWide: () => st.wide });
});
