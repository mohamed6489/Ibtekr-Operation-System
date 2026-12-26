// IBTableEdges — the edges of a table that slides sideways (Safwat 24 Dec — docs/superpowers/plans/2026-12-23-ui-rhythm.md, decision 5):
// «في كل الجداول في السيستم دايما لو فيه 3 نقط في اخر عمود ف العمود ده يبقي ثابت … اول عمود و اخر عمود اللي فيه ال 3 نقط دول دايما
//  ثابتين — و لو الجدول فيه سكرول عرفني بشادو ايفيكت بسيط اعرفه منه انه لسه فيه تكملة».
// · the rows' ⋮ column (the kit's RowMenu under an empty head, or th.act-col) is pinned at the table's end — `sticky-end` (app.css);
// · a table wider than its box pins its first column (with the one after the checkbox) wherever it is — a page's table is pinned by the
//   kit already (`sticky-col1` / `sticky-sel`, block 14), here a popup's and a drawer's too;
// · its box says which side still has more — `data-xs` = "s" (more at the start, slid under the pinned first column) and / or "e" (more at
//   the end) — and app.css draws a soft shadow there, at the pinned columns' inner edge (`--xs-so` / `--xs-eo`), held in its place while
//   the table slides (`--xs-x` = the box's scrollLeft).
// It only reads the layout and sets classes / attributes; nothing is saved. The phone's and tablet's tables are cards (app.css ≤1023):
// nothing slides there, so nothing shows.
(function () {
  'use strict';
  const MENU = '[aria-haspopup="menu"]';
  const boxes = new Set(); // the boxes watched (a box out of the page is forgotten)
  const tables = new Set(); // the tables watched for their own size (a table out of the page is let go)
  const pending = new Set();
  let frame = 0;

  // the box a table slides in: the kit's .scroll-x, else the nearest parent that scrolls sideways (a details popup's)
  function boxOf(t) {
    const sx = t.closest('.scroll-x'); if (sx) return sx;
    for (let x = t.parentElement, i = 0; x && i < 3; x = x.parentElement, i += 1) {
      const o = getComputedStyle(x).overflowX; if (o === 'auto' || o === 'scroll') return x;
    }
    return null;
  }
  const headRow = (t) => (t.tHead && t.tHead.rows[0]) || null;
  // the last column is the rows' ⋮: th.act-col, or an empty head over cells that hold a RowMenu (or nothing — a row with no actions)
  function menuEnd(t) {
    const hr = headRow(t); if (!hr || hr.cells.length < 2) return false;
    const n = hr.cells.length; const th = hr.cells[n - 1];
    if (th.classList.contains('act-col')) return true;
    if ((th.textContent || '').trim()) return false;
    let menus = 0;
    for (const b of t.tBodies) {
      for (const r of b.rows) {
        if (r.cells.length !== n) continue; // a row across the table (a group's head, «مفيش …»)
        const c = r.cells[n - 1];
        if (c.querySelector(MENU)) menus += 1;
        else if ((c.textContent || '').trim()) return false;
      }
    }
    return menus > 0;
  }
  // the first column (and the one after the checkbox) of a table that slides — as the kit pins a page's table (block 14 sweepColumns)
  function pinStart(t) {
    if (t.classList.contains('sticky-col1')) return;
    const hr = headRow(t); if (!hr || hr.cells.length < 2) return;
    t.classList.add('sticky-col1');
    const th0 = hr.cells[0];
    if (th0.classList.contains('sel-col') || th0.querySelector('input[type=checkbox], [role=checkbox], .check')) {
      t.classList.add('sticky-sel'); const w = th0.getBoundingClientRect().width; if (w) t.style.setProperty('--sel-w', Math.round(w) + 'px');
    }
  }
  // the checkbox column's width kept fresh (decision 7): the column after it is pinned that far from the start, and a sticky cell moves to
  // its place even with the table at rest — a width taken while the table was a card (0, so the CSS 44px) or before a page's own narrower
  // box column (the campaign's publish table) slid the name over the next column
  function selW(t) {
    if (!t.classList.contains('sticky-sel')) return;
    const hr = headRow(t); const w = hr && hr.cells[0] ? Math.round(hr.cells[0].getBoundingClientRect().width) : 0; if (!w) return;
    if (t.style.getPropertyValue('--sel-w') !== w + 'px') t.style.setProperty('--sel-w', w + 'px');
  }
  function clear(box) {
    if (box.hasAttribute('data-xs')) box.removeAttribute('data-xs');
    ['--xs-x', '--xs-so', '--xs-eo'].forEach((p) => box.style.removeProperty(p));
  }
  // which sides still have more, and the shadows held where the box shows them (RTL: scrollLeft is 0 at the start, negative to the end)
  function edges(box) {
    const max = box.scrollWidth - box.clientWidth;
    if (max <= 1) { clear(box); return; }
    const x = box.scrollLeft; const d = Math.abs(x);
    const s = d > 1; const e = d < max - 1;
    box.style.setProperty('--xs-x', x + 'px');
    const v = [s ? 's' : '', e ? 'e' : ''].filter(Boolean).join(' ');
    if (box.getAttribute('data-xs') !== v) box.setAttribute('data-xs', v);
  }
  function measure(box) {
    if (!box.isConnected) { forget(box); return; }
    const t = box.querySelector(':scope > table') || box.querySelector('table'); if (!t) { clear(box); return; }
    t.classList.toggle('sticky-end', menuEnd(t));
    selW(t);
    if (box.scrollWidth - box.clientWidth <= 1) { clear(box); return; }
    pinStart(t); selW(t);
    // the pinned columns' widths: each side's shadow starts at their inner edge, over what slides under them
    let so = 0; let eo = 0; const hr = headRow(t);
    if (hr) {
      for (const c of hr.cells) { if (getComputedStyle(c).position !== 'sticky') break; so += c.getBoundingClientRect().width; }
      const last = hr.cells[hr.cells.length - 1];
      if (hr.cells.length > 1 && t.classList.contains('sticky-end') && getComputedStyle(last).position === 'sticky') eo = last.getBoundingClientRect().width;
    }
    box.style.setProperty('--xs-so', Math.round(so) + 'px'); box.style.setProperty('--xs-eo', Math.round(eo) + 'px');
    edges(box);
  }
  function flush() { frame = 0; const list = [...pending]; pending.clear(); list.forEach(measure); }
  function queue(box) { pending.add(box); if (!frame) frame = (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(flush); }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((list) => {
    for (const en of list) { const el = en.target; const box = el.tagName === 'TABLE' ? boxOf(el) : el; if (box && boxes.has(box)) queue(box); }
  }) : null;
  function forget(box) { boxes.delete(box); if (ro) ro.unobserve(box); clear(box); }
  function take(t) {
    const box = boxOf(t); if (!box) return;
    if (!boxes.has(box)) { boxes.add(box); if (ro) ro.observe(box); }
    if (ro && !tables.has(t)) { tables.add(t); ro.observe(t); }
    queue(box);
  }
  // a table drawn, or rows / cells drawn inside one: its box measured on the next frame; a box gone from the page: forgotten
  const mo = typeof MutationObserver === 'function' ? new MutationObserver((recs) => {
    let gone = false;
    for (const r of recs) {
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'TABLE') take(n);
        else {
          if (n.firstElementChild) n.querySelectorAll('table').forEach(take);
          const t = n.closest('table'); if (t) take(t);
        }
      }
      if (r.removedNodes.length) gone = true;
    }
    if (gone) {
      [...boxes].forEach((b) => { if (!b.isConnected) forget(b); });
      [...tables].forEach((t) => { if (!t.isConnected) { tables.delete(t); if (ro) ro.unobserve(t); } });
    }
  }) : null;
  function start() {
    if (mo && document.body) mo.observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll('table').forEach(take);
  }
  document.addEventListener('scroll', (e) => { const b = e.target; if (b && b.nodeType === 1 && boxes.has(b)) edges(b); }, { capture: true, passive: true });
  window.addEventListener('resize', () => boxes.forEach(queue), { passive: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.IBTableEdges = { menuEnd, boxOf, refresh: () => { boxes.forEach(queue); }, measureNow: (box) => measure(box) };
})();
