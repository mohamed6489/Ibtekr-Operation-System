/* «التقارير المختصرة» — the zone of a page's short reports (Safwat 2 Dec: «انا عايز دايما التقارير المختصرة تظهر في اول الصفحة في منطقة اسمها
   التقارير المختصرة و في المنطقة دي اقدر انظم التقارير و احركها بالماوس اغير ترتيبها احطها في صف واحد او صفين او تلاتة بس خلي العادي صف
   واحد و بحد اقصي اربع تقرير مختصرة و لما ادوس عليه تفتحلي تفاصيل العنصر في بواب جانبي و لو زادو عن اربعة في الصف ينزلو صف تاني» —
   docs/superpowers/plans/2026-12-02-short-reports.md). Not a block.

   What a short report is: a card of a page's cards row (a number tile, a category card …) and a saved report the member put there as a
   number or a chart. The page's own tables and charts stay where the page drew them.

     IBShortReports.mount(key, root, items, { fixed })   builds the zone at the top of `root` from the kit's items (IBKit.panelItems) —
                                                         the kit calls it at the end of applyPanelPrefs; `fixed` = no arranging
     IBShortReports.unwrap(root)                         puts the page's own rows back in `root` (the kit, before it reads the page again)
     IBShortReports.sync(key, ids) / forget(key)         «تخصيص التقارير» saved an order / went back to the default
     IBShortReports.fit / sequence / arrange / kept / moveTo / step / synced   the arrangement's rules (pure — tests/domain/short-reports.test.mjs)

   The arrangement is the member's own, a page at a time (user_prefs «short.reports» = { [key]: { order: [ids], rows: [[ids], …] } } —
   `rows` only when he made rows of his own): four in a row at most; a row over four hands the rest down; three rows are arranged by
   hand, what does not fit in them flows on. Nothing is hidden here — what shows is «تخصيص التقارير»'s choice. A click on a report
   opens its details in a side sheet. */
(function (w) {
  'use strict';
  const PER_ROW = 4; const ROWS = 3; const PREF = 'short.reports'; const TITLE = 'التقارير المختصرة';
  const arr = (v) => (Array.isArray(v) ? v : []);
  const strs = (v) => arr(v).filter((x) => typeof x === 'string' && x).slice(0, 200);

  // ---------- the arrangement (pure) ----------
  /** The rows' sizes for n reports: the saved sizes as far as they go, what is left in a row of its own, a row over four hands the rest
      down, and more than three rows fill the free places from the end back (three rows hold twelve; more than twelve flow on). */
  function fit(n, sizes) {
    n = Math.max(0, Math.floor(Number(n) || 0)); let used = 0;
    const r = arr(sizes).map((x) => { const y = Math.min(Math.max(0, Math.floor(Number(x) || 0)), n - used); used += y; return y; }).filter((x) => x > 0);
    if (used < n) r.push(n - used);
    for (let i = 0; i < r.length; i++) if (r[i] > PER_ROW) { const c = r[i] - PER_ROW; r[i] = PER_ROW; if (i + 1 < r.length) r[i + 1] += c; else r.push(c); }
    while (r.length > ROWS && n <= PER_ROW * ROWS) {
      let c = r.pop(); for (let i = r.length - 1; i >= 0 && c > 0; i--) { const t = Math.min(PER_ROW - r[i], c); r[i] += t; c -= t; }
      if (c > 0) { r.push(c); break; }
    }
    return r;
  }
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  /** The reports in the member's own sequence: the ones he placed first as he placed them, the rest after them as the page has them. */
  function sequence(ids, order) {
    const o = strs(order); const at = (id) => { const i = o.indexOf(id); return i < 0 ? o.length + ids.indexOf(id) : i; };
    return ids.slice().sort((a, b) => at(a) - at(b));
  }
  /** → [[ids of row 1], [row 2], …]: the sequence cut by the rows' sizes, settled (fit) */
  function rowsOf(ids, sizes) { const out = []; let i = 0; fit(ids.length, sizes).forEach((n) => { out.push(ids.slice(i, i + n)); i += n; }); return out; }
  const lens = (rows) => rows.map((r) => r.length);
  const flat = (rows) => [].concat(...rows);
  const cut = (ids, sizes) => { const out = []; let i = 0; sizes.forEach((n) => { out.push(ids.slice(i, i + n)); i += n; }); return out; };
  // rows as they show: no empty one, none over four, three by hand
  const settled = (rows) => { const R = rows.filter((r) => r.length); return rowsOf(flat(R), lens(R)); };
  /** The reports that show, in the member's rows: a row he made keeps the ones of it that show (a hidden one leaves its place, the
      others stay in their row); a report he never placed joins the last row, a new one when it is full. With no rows of his own:
      his sequence, four a row. */
  function arrange(ids, saved) {
    const s = saved || {}; const R0 = arr(s.rows).filter(Array.isArray).map((r) => strs(r));
    if (!R0.length) return rowsOf(sequence(ids, s.order), []);
    const R = R0.map((r) => r.filter((id) => ids.includes(id))).filter((r) => r.length); const placed = flat(R);
    ids.forEach((id) => { if (placed.includes(id)) return; const last = R[R.length - 1]; if (last && last.length < PER_ROW) last.push(id); else R.push([id]); });
    return settled(R);
  }
  /** What is kept of what shows: the sequence — and the rows themselves only when they are not the plain four-a-row flow. A report
      that is hidden now stays in the row it was kept in (`was`), so it comes back to it. */
  function kept(view, was) {
    const order = flat(view); if (same(lens(view), fit(order.length, []))) return { order, rows: [] };
    const rows = view.map((r) => r.slice()); const old = arr(was && was.rows).filter(Array.isArray).map((r) => strs(r));
    old.forEach((r, i) => r.forEach((id) => { if (!order.includes(id)) rows[Math.min(i, rows.length - 1)].push(id); }));
    return { order: flat(rows), rows };
  }
  const where = (rows, id) => { for (let r = 0; r < rows.length; r++) { const i = rows[r].indexOf(id); if (i >= 0) return { r, i }; } return null; };
  const copy = (rows) => rows.map((r) => r.slice());
  /** A report dropped beside another one ({ id, side: 'before' | 'after' }) or on a row of its own ({ newRow: true }) → the rows as they show */
  function moveTo(rows0, id, t) {
    const rows = copy(rows0); const p = where(rows, id); if (!p || !t) return settled(rows);
    if (t.newRow) { if (rows[p.r].length === 1 && p.r === rows.length - 1) return settled(rows); rows[p.r].splice(p.i, 1); rows.push([id]); return settled(rows); }
    if (t.id === id || !where(rows, t.id)) return settled(rows);
    rows[p.r].splice(p.i, 1); const q = where(rows, t.id); rows[q.r].splice(q.i + (t.side === 'after' ? 1 : 0), 0, id);
    return settled(rows);
  }
  /** One step by the keyboard: 'prev' / 'next' along the sequence, 'up' / 'down' a row → the rows as they show. A full row trades a
      place instead of taking a fifth. */
  function step(rows0, id, dir) {
    const rows = copy(rows0); const p = where(rows, id); if (!p) return settled(rows); const row = rows[p.r];
    const swap = (r2, i2) => { const o = rows[r2][i2]; rows[r2][i2] = id; row[p.i] = o; };
    if (dir === 'prev') {
      if (p.i > 0) swap(p.r, p.i - 1);
      else if (p.r > 0) { const up = rows[p.r - 1]; if (up.length >= PER_ROW) swap(p.r - 1, up.length - 1); else { row.splice(p.i, 1); up.push(id); } }
    } else if (dir === 'next') {
      if (p.i < row.length - 1) swap(p.r, p.i + 1);
      else if (p.r < rows.length - 1) { const dn = rows[p.r + 1]; if (dn.length >= PER_ROW) swap(p.r + 1, 0); else { row.splice(p.i, 1); dn.unshift(id); } }
    } else if (dir === 'up') {
      if (p.r > 0) { const up = rows[p.r - 1]; const at = Math.min(p.i, up.length); if (up.length >= PER_ROW) swap(p.r - 1, Math.min(p.i, up.length - 1)); else { row.splice(p.i, 1); up.splice(at, 0, id); } }
    } else if (dir === 'down') {
      if (p.r < rows.length - 1) { const dn = rows[p.r + 1]; const at = Math.min(p.i, dn.length); if (dn.length >= PER_ROW) swap(p.r + 1, Math.min(p.i, dn.length - 1)); else { row.splice(p.i, 1); dn.splice(at, 0, id); } }
      else if (rows.length < ROWS && row.length > 1) { row.splice(p.i, 1); rows.push([id]); }
    }
    return settled(rows);
  }
  /** «تخصيص التقارير» saved a sequence: the reports it lists take it among themselves, in the places they hold here (pure). */
  function merged(order, ids) {
    const o = strs(order); const L = strs(ids).filter((id) => o.includes(id)); if (!L.length) return o; let n = 0;
    return o.map((id) => (L.includes(id) ? L[n++] : id));
  }
  /** …and the kept arrangement after it: the same places, the same rows, the reports it lists in its sequence. */
  function synced(saved, ids) {
    const s = saved || {}; const R = arr(s.rows).filter(Array.isArray).map((r) => strs(r)); const o = merged(R.length ? flat(R) : s.order, ids);
    return { order: o, rows: R.length ? cut(o, lens(R)) : [] };
  }

  // ---------- the member's choice ----------
  const mem = {}; // this device's copy until the server's is read (and when signed out)
  const me = () => (w.IBKit && w.IBKit.ME) || '';
  // { order: [ids], rows: [[ids of a row], …] } — with rows of his own the sequence is theirs
  const clean = (v) => { const rows = arr(v && v.rows).filter(Array.isArray).map((r) => strs(r).slice(0, 40)).filter((r) => r.length).slice(0, 12); return { order: rows.length ? flat(rows) : strs(v && v.order), rows }; };
  function all() {
    const saved = w.IBPrefs && w.IBPrefs.get ? w.IBPrefs.get(PREF) : null;
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) mem[me()] = saved;
    return (mem[me()] = mem[me()] || {});
  }
  const read = (key) => clean(all()[key]);
  function write(key, v) {
    const cur = all(); const next = Object.assign({}, cur); const c = v ? clean(v) : null;
    if (c && (c.order.length || c.rows.length)) next[key] = c; else if (key in next) delete next[key]; else return;
    mem[me()] = next; if (w.IBPrefs && w.IBPrefs.set) { try { const p = w.IBPrefs.set(PREF, next); if (p && p.catch) p.catch(() => { /* kept on this device */ }); } catch (e) { /* kept on this device */ } }
  }
  const sync = (key, ids) => { const c = read(key); if (c.order.length) write(key, synced(c, ids)); };
  const forget = (key) => write(key, null);

  // ---------- the zone ----------
  const U = () => w.IBUI; const doc = () => w.document;
  const isShort = (x) => !!x && !!x.el && ((x.blk !== x.el && x.blk.classList.contains('cards')) || (x.kind === 'رسم' && /^rep:/.test(String(x.id || '')) && x.el.hasAttribute('data-rep')));
  const LEAD = '.toolbar, .page-head, .tabs, .subtabs, [role=tablist], .pn-allhidden, .dash-viewing';
  const wide = () => { try { return !w.matchMedia || w.matchMedia('(min-width:1024px)').matches; } catch (e) { return true; } };
  /** The page's own rows back in `root`, where the zone stood (the kit reads the page's blocks from `root` itself). */
  function unwrap(root) {
    if (!root || !root.querySelectorAll) return;
    [...root.children].filter((c) => c.hasAttribute('data-sr-zone')).forEach((z) => {
      const g = z.querySelector(':scope > [data-sr-grid]');
      if (g) [...g.children].forEach((c) => { if (!c.hasAttribute('data-sr-ui')) root.insertBefore(c, z); }); // the zone's own parts go with it
      z.remove();
    });
    root.querySelectorAll('[data-sr-item]').forEach((el) => { el.removeAttribute('data-sr-item'); el.removeAttribute('data-sr-start'); el.style.order = ''; el.classList.remove('sr-open'); });
  }
  // the details in a side sheet: the popup the card's own «التفاصيل» opens is given the sheet's place as it is added (no frame in the middle)
  function sideNext() {
    const d = doc(); if (!d || !w.MutationObserver) return; let done = false;
    const mo = new w.MutationObserver((list) => { list.forEach((m) => [...m.addedNodes].forEach((n) => { if (!done && n.nodeType === 1 && n.classList.contains('scrim') && !n.classList.contains('drawer-scrim') && n.querySelector(':scope > .modal')) { done = true; n.classList.add('sr-side'); } })); if (done) mo.disconnect(); });
    mo.observe(d.body, { childList: true, subtree: true }); setTimeout(() => mo.disconnect(), 0);
  }
  const OPENER = '.kpi-details, [data-rep-open]';
  const INNER = 'button, a, input, select, textarea, label, [role=button], [contenteditable=true]';

  function mount(key, root, items, o) {
    const u = U(); const d = doc(); if (!root || !u || !d) return null; const h = u.h; const opt = o || {};
    const mems = arr(items).filter(isShort); const shown = mems.filter((x) => !x.el.hidden);
    if (!shown.length) return null;
    const lead = [...root.children].find((c) => !c.matches(LEAD)) || null;
    const grid = h('div', { class: 'sr-grid', 'data-sr-grid': '' });
    const live = h('span', { class: 'sr-live', 'aria-live': 'polite' });
    const hint = h('span', { class: 't-small sr-hint', 'data-sr-hint': '' }, 'اسحب الكارت بالماوس عشان تغيّر ترتيبه أو تنقله لصف تاني — 4 في الصف، ولحد 3 صفوف');
    const count = h('span', { class: 't-small sr-n', 'data-sr-n': String(shown.length) }, '(' + shown.length + ')');
    const zone = h('section', { class: 'sr-zone', 'data-sr-zone': key, 'aria-label': TITLE },
      h('div', { class: 'sr-head' }, h('h2', { class: 't-h5 sr-title' }, TITLE), count, hint, live), grid);
    root.insertBefore(zone, lead);
    // the page's own rows come in whole (their cards lay out on the zone's grid), then the charts the member put here as short reports
    const blocks = []; mems.forEach((x) => { if (x.blk !== x.el && x.blk.classList.contains('cards') && !blocks.includes(x.blk)) blocks.push(x.blk); });
    blocks.forEach((b) => grid.append(b));
    shown.filter((x) => x.blk === x.el || !x.blk.classList.contains('cards')).forEach((x) => { const from = x.blk !== x.el ? x.blk : null; grid.append(x.el);
      if (from && from.hasAttribute('data-rep-zone') && ![...from.children].some((c) => !c.hidden)) from.hidden = true; }); // the saved charts' own row, emptied: no gap left in the page
    const byId = {}; const ids = [];
    [...grid.querySelectorAll(':scope > .cards > *, :scope > [data-rep]')].forEach((el) => { const x = shown.find((y) => y.el === el); if (x && !byId[x.id]) { byId[x.id] = x; ids.push(x.id); } });
    const canArrange = !opt.fixed && ids.length > 1; if (!canArrange) hint.hidden = true;
    const saved = opt.fixed ? { order: [], rows: [] } : read(key);
    let rows = arrange(ids, saved);
    const nameOf = (id) => byId[id].label;
    const apply = () => { let n = 0; rows.forEach((r, ri) => r.forEach((id, i) => { const el = byId[id].el; el.style.order = String(++n); el.setAttribute('data-sr-item', id); if (i === 0 && ri > 0) el.setAttribute('data-sr-start', ''); else el.removeAttribute('data-sr-start'); })); zone.setAttribute('data-sr-rows', String(rows.length)); };
    const commit = (view, id) => { rows = view; apply(); write(key, kept(view, read(key))); const p = where(rows, id); if (p) live.textContent = '«' + nameOf(id) + '» — الصف ' + (p.r + 1) + ' من ' + rows.length + '، المكان ' + (p.i + 1); };
    apply();
    ids.forEach((id) => { const el = byId[id].el; if (el.querySelector(OPENER)) el.classList.add('sr-open'); });

    // a click on the report itself opens its details — in the side sheet, like its own «التفاصيل»
    let dragged = false;
    grid.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('[data-sr-item]'); if (!el || !grid.contains(el)) return;
      if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); return; }
      if (e.target.closest(OPENER)) { sideNext(); return; }
      const inner = e.target.closest(INNER); if (inner && el.contains(inner)) return; // the card's own controls keep their click (a card that is a button itself too)
      const op = el.querySelector(OPENER); if (op) op.click();
    }, true);

    if (canArrange) {
      const marker = h('div', { class: 'sr-mark', 'data-sr-mark': '', 'data-sr-ui': '', hidden: true, 'aria-hidden': 'true' });
      const newRow = h('div', { class: 'sr-new', 'data-sr-new': '', 'data-sr-ui': '', hidden: true, 'aria-hidden': 'true' }, 'سيبه هنا عشان ياخد صف لوحده');
      // the grips: a layer of the zone's own over the cards (a grip on each card's top) — nothing is added inside a page's card, so
      // its own buttons stay the only ones in it (and a card that is a button itself takes one too)
      const layer = h('div', { class: 'sr-grips', 'data-sr-grips': '', 'data-sr-ui': '', role: 'group', 'aria-label': 'ترتيب ' + TITLE });
      grid.append(newRow, marker, layer); const grips = {};
      const place = () => { ids.forEach((id) => { const el = byId[id].el; const g = grips[id]; if (!g) return; const off = el.hidden || !el.offsetParent; g.hidden = off; if (off) return; g.style.left = (el.offsetLeft + el.offsetWidth / 2) + 'px'; g.style.top = (el.offsetTop + 2) + 'px'; }); };
      ids.forEach((id) => {
        const g = h('button', { type: 'button', class: 'sr-grip', 'data-sr-grip': id, title: 'اسحب للترتيب', 'aria-label': 'رتّب «' + nameOf(id) + '» — اسحبه، أو بالأسهم: يمين وشمال للترتيب، وفوق وتحت للصف' }, u.Icon('grip', 'sm'));
        g.addEventListener('keydown', (e) => {
          const dir = { ArrowRight: 'prev', ArrowLeft: 'next', ArrowUp: 'up', ArrowDown: 'down' }[e.key]; if (!dir) return;
          if ((dir === 'up' || dir === 'down') && !wide()) return; // rows are the wide screen's: a narrow one flows by itself
          e.preventDefault(); e.stopPropagation(); commit(step(rows, id, dir), id); place(); g.focus();
        });
        const el = byId[id].el; el.addEventListener('mouseenter', () => g.classList.add('on')); el.addEventListener('mouseleave', () => g.classList.remove('on'));
        grips[id] = g; layer.append(g);
      });
      // each grip follows its card: when the zone is laid out, when its width or its rows change
      if (w.ResizeObserver) { try { new w.ResizeObserver(place).observe(grid); } catch (e) { /* placed once below */ } }
      if (w.requestAnimationFrame) w.requestAnimationFrame(place); else place();
      // the drag: by the grip with any pointer, by the card itself with a mouse (past a few pixels — a plain click still opens it)
      let dr = null;
      const others = (x, y) => { const L = d.elementsFromPoint ? d.elementsFromPoint(x, y) : []; for (const n of L) { if (!grid.contains(n)) continue; if (n.closest('[data-sr-new]')) return { newRow: true }; const it = n.closest('[data-sr-item]'); if (it && it !== dr.el) return { el: it }; } return null; };
      const clear = () => { marker.hidden = true; newRow.classList.remove('on'); };
      const aim = (e) => {
        const t = others(e.clientX, e.clientY); clear(); dr.tgt = null; if (!t) return;
        if (t.newRow) { newRow.classList.add('on'); dr.tgt = { newRow: true }; return; }
        const b = t.el.getBoundingClientRect(); const gb = grid.getBoundingClientRect(); const rtl = w.getComputedStyle(grid).direction === 'rtl';
        const first = e.clientX > b.left + b.width / 2 ? rtl : !rtl; // the half toward the row's start = before it
        dr.tgt = { id: t.el.getAttribute('data-sr-item'), side: first ? 'before' : 'after' };
        const atRight = first ? rtl : !rtl; marker.hidden = false;
        marker.style.top = (b.top - gb.top) + 'px'; marker.style.height = b.height + 'px'; marker.style.left = Math.max(0, Math.min(gb.width - 3, (atRight ? b.right + 6 : b.left - 9) - gb.left)) + 'px';
      };
      const stop = (e, cancel) => {
        if (!dr) return; const x = dr; dr = null;
        if (x.on) { try { x.el.releasePointerCapture(x.pid); } catch (er) { /* gone */ } x.el.classList.remove('sr-drag'); x.el.style.transform = ''; zone.classList.remove('sr-sorting'); newRow.hidden = true; clear();
          dragged = true; setTimeout(() => { dragged = false; }, 0);
          if (!cancel && x.tgt) commit(moveTo(rows, x.id, x.tgt), x.id); place(); }
      };
      grid.addEventListener('pointerdown', (e) => {
        if (e.button) return; const grip = e.target.closest('[data-sr-grip]');
        const el = grip ? (byId[grip.getAttribute('data-sr-grip')] || {}).el : e.target.closest('[data-sr-item]'); if (!el || !grid.contains(el)) return;
        if (!grip) { if (e.pointerType !== 'mouse') return; const inner = e.target.closest(INNER); if (inner && inner !== el && el.contains(inner)) return; }
        dr = { el, id: el.getAttribute('data-sr-item'), x: e.clientX, y: e.clientY, pid: e.pointerId, on: false, tgt: null };
        if (grip) e.preventDefault();
      });
      grid.addEventListener('pointermove', (e) => {
        if (!dr || e.pointerId !== dr.pid) return; const dx = e.clientX - dr.x; const dy = e.clientY - dr.y;
        if (!dr.on) { if (Math.abs(dx) + Math.abs(dy) < 6) return; dr.on = true; try { dr.el.setPointerCapture(dr.pid); } catch (er) { /* no capture: the moves still reach the grid */ }
          dr.el.classList.add('sr-drag'); zone.classList.add('sr-sorting'); try { const sel = w.getSelection && w.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges(); } catch (er) { /* no selection */ }
          const p = where(rows, dr.id); newRow.hidden = !(wide() && rows.length < ROWS && p && !(rows[p.r].length === 1 && p.r === rows.length - 1)); }
        e.preventDefault(); dr.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; aim(e);
      });
      grid.addEventListener('pointerup', (e) => { if (dr && e.pointerId === dr.pid) stop(e, false); });
      grid.addEventListener('pointercancel', (e) => { if (dr && e.pointerId === dr.pid) stop(e, true); });
      grid.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dr && dr.on) { e.preventDefault(); e.stopPropagation(); stop(e, true); } });
    }
    return zone;
  }

  const api = { PER_ROW, ROWS, TITLE, fit, sequence, rowsOf, arrange, kept, moveTo, step, merged, synced, isShort, mount, unwrap, sync, forget, read, write };
  w.IBShortReports = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
