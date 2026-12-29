import { expect } from '@playwright/test';

// The system's layout rules measured on the screen (Safwat 23 Dec — docs/superpowers/plans/2026-12-23-ui-rhythm.md): «راجع اخطاء ال ui في
// السيستم كله و صلحها و حط قاعدة … ال مسافات و ال align». On every page and tab, from what the member sees:
//   R1  controls side by side on one line are one height and one middle line (the kit's 32 / 36 / 44 — app.css «3 مقاسات بس»);
//   R2  a table head's controls in the kit's order: the page's own buttons, «بحث», «فلتر», «ترتيب», the columns icon last;
//   R3  two boxes (a card, a note, a row of cards) never touch or overlap — at least 8px between them, side by side or one under the other;
//   R4  two boxes one under the other in one column share their right and left edges (a row of cards and the table under it);
//   R5  nothing comes out of the page to the side (the page never scrolls sideways — a wide table scrolls inside its own box);
//   R6  two controls never touch (at least 4px apart).
//   R7  (a computer) a table's ⋮ column stays at its end; a table wider than its box keeps its first column and its box shows the side
//       that still has more (data-xs — the soft shadow of js/pages/table-edges.js).
//   R8  (a computer) a table slides sideways only as far as its columns need: no column of a sliding table is wider than the widest thing
//       its cells show (Safwat 26 Dec — decision 7: a cut name's whole text, or the old 640px floor, made it slide over nothing).
// Only what is on the screen counts: the open page and the orders page's own root; a popup, a menu, the side menu and the top bar apart.
// opt — for a page outside the system with class names of its own («تخيّل»'s customer page and its panel, ui-rhythm-imagine.spec.mjs):
// root = what is measured (a popup too), ctl / notCtl / skip = that page's own lists in place of the kit's
export function audit(opt = {}) {
  const out = [];
  const vis = (e) => {
    if (!e || !e.isConnected) return false;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    for (let x = e; x && x.nodeType === 1; x = x.parentElement || (x.getRootNode && x.getRootNode().host)) {
      const cs = getComputedStyle(x); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) return false;
      if (x.hidden) return false;
    }
    return true;
  };
  const main = opt.root ? document.querySelector(opt.root) : [...document.querySelectorAll('main.content')].find(vis);
  const host = document.getElementById('orders');
  const roots = [];
  if (main) roots.push(main);
  // the orders page: its own root, and the tab it gives a slot to (the shipments' — light children of the page's host)
  if (host && host.shadowRoot && vis(host)) { roots.push(host.shadowRoot); if (!(main && main.contains(host))) roots.push(host); }
  const all = (sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)]);
  const SKIP = opt.skip || '.drawer, .scrim, .modal, .menu, [role=listbox], [role=menu], .ai-panel, [role=dialog], .sidebar, .topbar, .dp, .cal, #dpop, [data-sr-ui], .sr-grips, .ibt-tip, .tch-card, .to-top, [data-m-fab], .busy, .toast, .ntf, .tq-none';
  // a popup measured on its own (root: '.scrim .modal'): what the root itself sits in is not «apart» — it was, and the ruler counted nothing
  // inside any popup and said «fine» (B2b review, 29 Dec)
  const apart = (x) => { for (let s = x && x.closest ? x.closest(SKIP) : null; s; s = s.parentElement ? s.parentElement.closest(SKIP) : null) if (!(opt.root && main && s.contains(main))) return s; return null; };
  const out0 = (e) => apart(e) || (e.getRootNode && e.getRootNode().host ? apart(e.getRootNode().host) : null);
  const R = (e) => e.getBoundingClientRect();
  const trail = (e) => { const out = []; for (let x = e; x && x.nodeType === 1 && out.length < 4; x = x.parentElement) out.push(x.tagName.toLowerCase() + (typeof x.className === 'string' && x.className ? '.' + x.className.trim().split(/\s+/).slice(0, 3).join('.') : '')); return out.join(' < '); };
  const say = (e) => {
    const t = ((e.getAttribute('aria-label') || '') || (e.textContent || '')).replace(/\s+/g, ' ').trim();
    return (t || e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(/\s+/)[0] : '')).slice(0, 28);
  };
  // where a thing is: the title of the box it sits in (a card's heading), for the report
  const place = (e) => {
    for (let x = e; x; x = x.parentElement || (x.getRootNode && x.getRootNode().host)) {
      const hd = x.querySelector && x.matches && x.matches('.card, section, .sec, .table-card, .dash-card, .set-card, .vsection, .sr-zone, .trk-root, [data-pn-id]') ? x.querySelector('h2, h3, .t-h4, .t-h5') : null;
      if (hd && (hd.textContent || '').trim()) return '«' + hd.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) + '»';
    }
    return '(الصفحة)';
  };
  const inScroller = (e) => { for (let x = e.parentElement; x && x !== document.body; x = x.parentElement || (x.getRootNode && x.getRootNode().host)) { if (!x || x.nodeType !== 1) break; const o = getComputedStyle(x).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return x; } return null; };

  // ---- the controls on the screen (a field counts once: its label box, not the input inside it)
  const CTL = opt.ctl || 'button, a.btn, .select, .date-field, .search-field, .input:not(textarea):not(input), .in, input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=color]), select, .st-seg';
  const NOT_CTL = opt.notCtl || '.card, [data-sr-item], [role=tab], .tab, .chip, [role=option], [role=menuitem], [role=menuitemcheckbox], .opt, .cb, .sw, [role=switch], [role=checkbox], .sr-grip, .grip, [data-grip], .tag, .pill, .badge, .ntf-chip, .seg button, .st-seg button, .nr-role button, .list-chip button, .chip button, .tag button, .pill button, .pager, .star, .kpi, .tq-field input, label.input input, .search-field input, .date-field input, .date-field button, .search-field button, label.input button, .in input, .in button, .in select, .in textarea, .input input, .input button, .input select, .acc-h, summary';
  const ctlsRaw = all(CTL).filter((e) => vis(e) && !out0(e) && !e.matches(NOT_CTL) && !e.closest('table, .tbl, [role=grid], .cs-log, .cs-msgs, .chat, .mk-chat, .pv-chat') && R(e).width >= 16 && R(e).height >= 16);
  const ctls = ctlsRaw.filter((e) => !ctlsRaw.some((o) => o !== e && o.contains(e)));
  // a popup always has its buttons: none counted = nothing was measured, which is not «fine»
  if (opt.root && !ctls.length && (!main || main.closest('.modal, .drawer, [role=dialog]'))) out.push({ rule: 'R0', where: '(الصفحة)', what: 'الفحص مالقاش ولا كنترول جوه «' + opt.root + '»' });
  // a page of its own: a «control» as tall as a column is a class name that means something else there — the ruler is blind, never «fine»
  if (opt.root) ctls.filter((e) => R(e).height > 120).forEach((e) => out.push({ rule: 'R0', where: place(e), what: 'الفحص حسب «' + trail(e).split(' < ')[0] + '» كنترول طوله ' + Math.round(R(e).height) + 'px — ده بوكس مش كنترول' }));
  // neighbours: on one line (their heights overlap by most of the smaller) and close (0–40px apart side to side)
  const BOX_OF = '.card, .kpi, [data-sr-item], .modal, .drawer, .acc-ov-tile, .dash-card, .set-card, .vsection, .list-card, li, tr';
  const boxOf = (e) => e.closest(BOX_OF);
  const pairs = [];
  for (let i = 0; i < ctls.length; i += 1) {
    const a = R(ctls[i]);
    for (let j = i + 1; j < ctls.length; j += 1) {
      if (boxOf(ctls[i]) !== boxOf(ctls[j])) continue;
      const b = R(ctls[j]);
      const vo = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (vo < 0.6 * Math.min(a.height, b.height)) continue;
      const gap = a.left >= b.right ? a.left - b.right : b.left >= a.right ? b.left - a.right : -1;
      if (gap > 40) continue;
      pairs.push([ctls[i], ctls[j], a, b, gap]);
    }
  }
  pairs.forEach(([x, y, a, b, gap]) => {
    const dh = Math.abs(a.height - b.height); const dc = Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2);
    if (dh > 1.5) out.push({ rule: 'R1', where: place(x), what: '«' + say(x) + '» ' + Math.round(a.height) + 'px جنب «' + say(y) + '» ' + Math.round(b.height) + 'px', dbg: trail(x) + '  ||  ' + trail(y) });
    else if (dc > 1.5) out.push({ rule: 'R1', where: place(x), what: '«' + say(x) + '» و«' + say(y) + '» مش على نفس الخط (فرق ' + Math.round(dc) + 'px)' });
    if (gap >= 0 && gap < 4 && x.parentElement && (x.closest('.pop-anchor') || x).parentElement === (y.closest('.pop-anchor') || y).parentElement) out.push({ rule: 'R6', where: place(x), what: '«' + say(x) + '» لازق في «' + say(y) + '» (' + Math.round(gap) + 'px)' });
  });

  // ---- R2: a head with the kit's «بحث» — its controls in order (right to left on the screen)
  const kind = (x) => (x.matches('[data-tq-btn]') ? 1 : x.matches('[data-cols]') || x.querySelector('[data-cols]') ? 4
    : x.matches('[data-fm-btn], [data-mp-btn]') || x.querySelector('[data-fm-btn], [data-mp-btn]') || /^فلتر/.test((x.textContent || '').trim()) ? 2
      : x.matches('[data-sm-btn]') || x.querySelector('[data-sm-btn]') || /^ترتيب/.test((x.textContent || '').trim()) ? 3 : 0);
  all('[data-tq-btn]').filter((b) => vis(b) && !out0(b)).forEach((b) => {
    const head = b.closest('.sec-h, .table-title, .cons-h, .dash-h, .set-card-h, .chart-head, .vsection>.head, .trk-head');
    if (!head) return; // the orders page's own «بحث» sits in its toolbar, not a card's head
    const items = ctls.filter((c) => head.contains(c) && !c.closest('[data-tq-row]')).map((c) => c.closest('.pop-anchor') && head.contains(c.closest('.pop-anchor')) ? c.closest('.pop-anchor') : c);
    const uniq = [...new Set(items)].map((x) => ({ x, r: R(x), k: kind(x) }));
    const lines = []; uniq.sort((p, q) => p.r.top - q.r.top).forEach((u) => { const c = (u.r.top + u.r.bottom) / 2; const L = lines.find((l) => Math.abs(l.c - c) < 10); if (L) L.items.push(u); else lines.push({ c, items: [u] }); });
    // in a line the kit's order; across lines a page's own button never comes after the kit's controls
    const bad = lines.some((l) => { const ks = l.items.sort((p, q) => q.r.right - p.r.right).map((u) => u.k); return ks.some((k, i) => i && k < ks[i - 1]); })
      || lines.some((l, i) => i && l.items.some((u) => u.k === 0) && lines.slice(0, i).some((m) => m.items.some((u) => u.k > 0 && u.k < 4)));
    if (bad) out.push({ rule: 'R2', where: place(b), what: 'الترتيب: ' + lines.map((l) => l.items.map((u) => '«' + say(u.x) + '»').join(' · ')).join(' ↵ ') });
  });

  // ---- the boxes: a card, a note, a box with its own shadow or frame (not a control, not inside a table)
  const isBox = (e) => {
    if ((e.matches(CTL) && !e.matches('.card, .kpi, [data-sr-item]')) || e.matches('tr, td, th, thead, tbody, table, img, svg, canvas, video, .ic, .tag, .chip, .pill, .badge, .tab, [role=tab], .tabs, [role=tablist], .sr-grip, li, dt, dd, label') || e.closest('table')) return false;
    const r = R(e); if (r.width < 100 || r.height < 36) return false;
    const cs = getComputedStyle(e); if (cs.position === 'fixed' || cs.position === 'absolute' || cs.position === 'sticky') return false;
    const shadow = cs.boxShadow && cs.boxShadow !== 'none';
    const frame = ['Top', 'Right', 'Bottom', 'Left'].every((s) => parseFloat(cs['border' + s + 'Width']) >= 1 && cs['border' + s + 'Style'] !== 'none') && parseFloat(cs.borderTopLeftRadius) >= 4;
    const bg = cs.backgroundColor && !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) && parseFloat(cs.borderTopLeftRadius) >= 4;
    return shadow || frame || bg;
  };
  const boxes = [...new Set(all('div, section, article, aside, header, footer, form, details, fieldset, p, ul, ol, nav, .card, .kpi, [data-sr-item]'))].filter((e) => vis(e) && !out0(e) && isBox(e));
  // boxes inside a row that scrolls sideways (a carousel) are measured with their row
  const rect = new Map(boxes.map((e) => [e, R(e)]));
  for (let i = 0; i < boxes.length; i += 1) {
    const A = boxes[i]; const a = rect.get(A);
    for (let j = 0; j < boxes.length; j += 1) {
      if (i === j) continue; const B = boxes[j]; const b = rect.get(B);
      if (A.contains(B) || B.contains(A)) continue;
      const ho = Math.min(a.right, b.right) - Math.max(a.left, b.left); const vo = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      // one under the other (B under A), sharing most of their width
      if (ho > 0.3 * Math.min(a.width, b.width) && b.top >= a.top + 2 && b.top - a.bottom > -1.5 && b.top - a.bottom < 7.5 && vo < 4) {
        // a head and its table glued inside one card are one box (both inside a box that holds them): fine
        const common = boxes.find((C) => C !== A && C !== B && C.contains(A) && C.contains(B) && (rect.get(C).top <= a.top + 0.5) && rect.get(C).bottom >= b.bottom - 0.5 && Math.abs(rect.get(C).left - Math.min(a.left, b.left)) < 1 && Math.abs(rect.get(C).right - Math.max(a.right, b.right)) < 1);
        if (!common) out.push({ rule: 'R3', where: place(B), what: place(A) + ' فوق ' + place(B) + ' والمسافة ' + Math.round(b.top - a.bottom) + 'px', dbg: trail(A) + '  ||  ' + trail(B) });
      }
      // side by side (B left of A in RTL terms: just apart horizontally), sharing most of their height
      if (i < j && vo > 0.3 * Math.min(a.height, b.height) && ho < 4) {
        const gap = a.left >= b.right ? a.left - b.right : b.left - a.right;
        if (gap > -1.5 && gap < 7.5) out.push({ rule: 'R3', where: place(A), what: place(A) + ' جنب ' + place(B) + ' والمسافة ' + Math.round(gap) + 'px' });
      }
      // overlapping (neither inside the other)
      if (i < j && ho > 4 && vo > 4 && !inScroller(A) && !inScroller(B)) out.push({ rule: 'R3', where: place(A), what: place(A) + ' راكب على ' + place(B) });
    }
  }
  // ---- R4: one box right under another in one column (most of their width shared): the same edges
  for (let i = 0; i < boxes.length; i += 1) {
    const A = boxes[i]; const a = rect.get(A);
    for (let j = 0; j < boxes.length; j += 1) {
      if (i === j) continue; const B = boxes[j]; const b = rect.get(B);
      if (A.contains(B) || B.contains(A) || A.parentElement !== B.parentElement) continue;
      const pcs = getComputedStyle(A.parentElement); if (/flex/.test(pcs.display) && !/column/.test(pcs.flexDirection)) continue; // chips in a row that wraps: no column
      const ho = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (!(b.top >= a.bottom - 1 && b.top - a.bottom < 40 && ho > 0.8 * Math.min(a.width, b.width))) continue;
      // a band across the top of its box (a panel's green head) over the cards inset under it: the band is the box's own head
      const pr = A.parentElement.getBoundingClientRect(); if (Math.abs(a.left - pr.left) < 1.5 && Math.abs(a.right - pr.right) < 1.5 && Math.abs(a.top - pr.top) < 1.5) continue;
      const dl = Math.abs(a.left - b.left); const dr = Math.abs(a.right - b.right);
      if ((dl > 1.5 || dr > 1.5) && Math.max(a.width, b.width) - Math.min(a.width, b.width) < 0.25 * Math.max(a.width, b.width)) out.push({ rule: 'R4', where: place(B), what: place(A) + ' و' + place(B) + ' مش على نفس الحافة (يمين ' + Math.round(dr) + 'px · شمال ' + Math.round(dl) + 'px)', dbg: trail(A) + '  ||  ' + trail(B) });
    }
  }
  // ---- R5: the page doesn't scroll sideways, and no box sticks out of the page's content
  const W = document.documentElement.clientWidth;
  const sc = document.scrollingElement; if (sc && sc.scrollWidth > sc.clientWidth + 1) out.push({ rule: 'R5', where: '(الصفحة)', what: 'الصفحة بتتحرك بالعرض ' + (sc.scrollWidth - sc.clientWidth) + 'px' });
  if (document.body.scrollWidth > document.body.clientWidth + 1 && getComputedStyle(document.body).overflowX !== 'hidden') out.push({ rule: 'R5', where: '(الصفحة)', what: 'الصفحة بتتحرك بالعرض ' + (document.body.scrollWidth - document.body.clientWidth) + 'px' });
  const mr = main ? R(main) : { left: 0, right: W };
  boxes.concat(ctls).forEach((e) => { if (inScroller(e)) return; const r = rect.get(e) || R(e); if (r.right > Math.min(W, mr.right) + 1.5 || r.left < mr.left - 1.5) out.push({ rule: 'R5', where: place(e), what: '«' + say(e) + '» طالع برّه الصفحة' }); });
  // ---- R7 (a computer): a table's ⋮ column stays at its end, and a table wider than its box keeps its first column and says which
  // side still has more (the box's data-xs — the soft shadow) — Safwat 24 Dec, decision 5 (js/pages/table-edges.js)
  if (W >= 1024) {
    all('table').forEach((t) => {
      if (!vis(t) || out0(t)) return;
      const hr = t.tHead && t.tHead.rows[0]; if (!hr || hr.cells.length < 2) return;
      const n = hr.cells.length; const th = hr.cells[n - 1]; let menus = 0; let other = false;
      for (const b of t.tBodies) for (const r of b.rows) { if (r.cells.length !== n) continue; const c = r.cells[n - 1]; if (c.querySelector('[aria-haspopup="menu"]')) menus += 1; else if ((c.textContent || '').trim()) other = true; }
      const isMenu = th.classList.contains('act-col') || (!(th.textContent || '').trim() && menus > 0 && !other);
      if (isMenu && getComputedStyle(th).position !== 'sticky') out.push({ rule: 'R7', where: place(t), what: 'عمود ⋮ في الجدول مش ثابت في آخره' });
      let box = t.parentElement; while (box && box !== document.body && !/auto|scroll/.test(getComputedStyle(box).overflowX)) box = box.parentElement;
      if (!box || box === document.body || box.scrollWidth - box.clientWidth <= 1) return;
      if (getComputedStyle(hr.cells[0]).position !== 'sticky') out.push({ rule: 'R7', where: place(t), what: 'الجدول بيتسحب بالعرض وأول عمود مش ثابت' });
      if (!box.hasAttribute('data-xs')) out.push({ rule: 'R7', where: place(t), what: 'الجدول بيتسحب بالعرض من غير الظل اللي بيقول إن فيه تكملة' });
      // ---- R8 (a computer): a table slides only as far as its columns need — Safwat 26 Dec, decision 7 («فيه جداول … فيها اسكرول بالعرض
      // علي ابيض»): a column wider than the widest thing its cells show (a cut name whose whole text still made the column; a floor that
      // stretched a small table past its card) is a slide over nothing. A column's own least width (th min-width) is no blank; a table of
      // set column widths (table-layout: fixed — the tracking table's) is left out
      if (getComputedStyle(t).tableLayout === 'fixed') return;
      const rows = [...t.rows].filter((r) => r.cells.length === n && vis(r));
      const rg = document.createRange(); const pad = (c) => { const s = getComputedStyle(c); return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight); };
      // what a cell shows: its own children's boxes side by side (a cut name's box, not its whole hidden text; a thing placed apart —
      // a screen reader's label, a tip — left out)
      const shows = (c) => {
        let a = Infinity; let b = -Infinity;
        for (const x of c.childNodes) {
          let r = null;
          if (x.nodeType === 3) { if (!x.textContent.trim()) continue; rg.selectNodeContents(x); r = rg.getBoundingClientRect(); }
          else if (x.nodeType === 1) { const s = getComputedStyle(x); if (s.display === 'none' || s.position === 'absolute' || s.position === 'fixed') continue; r = x.getBoundingClientRect(); }
          if (r && r.width > 0) { a = Math.min(a, r.left); b = Math.max(b, r.right); }
        }
        return b > a ? b - a : 0;
      };
      let total = 0; let worst = null;
      for (let i = 0; i < n; i += 1) {
        const head = hr.cells[i]; const room = head.getBoundingClientRect().width - pad(head);
        const least = (parseFloat(getComputedStyle(head).minWidth) || 0) - pad(head);
        const widest = Math.max(least, ...rows.map((r) => shows(r.cells[i])));
        const blank = room - widest; if (blank < 8) continue;
        total += blank; if (!worst || blank > worst.blank) worst = { blank, name: (head.textContent || '').trim() || '#' + (i + 1) };
      }
      const over = box.scrollWidth - box.clientWidth;
      if (worst && (total >= 40 || (total >= over && over >= 16))) out.push({ rule: 'R8', where: place(t), what: 'الجدول بيتسحب بالعرض ' + over + 'px وأعمدته فيها ' + Math.round(total) + 'px فاضيين (أكترهم «' + worst.name + '» ' + Math.round(worst.blank) + 'px)' });
    });
  }
  // one finding once
  const seen = new Set(); return out.filter((f) => { const k = f.rule + f.where + f.what; if (seen.has(k)) return false; seen.add(k); return true; });
}

// the screen settles, then is measured twice: only what shows both times (a page still drawing its data moves under the ruler)
export async function auditScreen(page, opt = {}) {
  await page.waitForTimeout(500);
  const one = await page.evaluate(audit, opt);
  await page.waitForTimeout(700);
  const two = await page.evaluate(audit, opt);
  const k = (f) => f.rule + '|' + f.where + '|' + f.what;
  const again = new Set(two.map(k));
  return one.filter((f) => again.has(k(f)));
}

// ---- the walk: every page of the side menu (and «ملفي»), every tab and sub-tab in it — as teach-map.spec.mjs walks them
const SKIP = '.drawer, .scrim, .modal, .menu, .ai-panel, [role=dialog], .sidebar, .topbar, .empty, [data-teach-skip], .ibt-tip, .tch-card';
export const lists = (page) => page.evaluate((SKIP) => {
  const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden'; };
  const main = [...document.querySelectorAll('main.content')].find(vis); const o = document.getElementById('orders');
  const roots = (main ? [main] : []).concat(o && o.shadowRoot && vis(o) ? [o.shadowRoot] : []);
  return roots.flatMap((r) => [...r.querySelectorAll('[role=tablist]')]).filter(vis).filter((l) => !l.closest(SKIP))
    .map((l) => [...l.querySelectorAll('[role=tab]')].filter(vis).map((t) => [...t.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !n.matches('.cnt, .badge, small, svg, .ic') ? n.textContent : '')).join(' ').replace(/\s+/g, ' ').trim()));
}, SKIP);
export const clickTab = (page, i, name) => page.evaluate(([i, name, SKIP]) => {
  const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const main = [...document.querySelectorAll('main.content')].find(vis); const o = document.getElementById('orders');
  const roots = (main ? [main] : []).concat(o && o.shadowRoot && vis(o) ? [o.shadowRoot] : []);
  const L = roots.flatMap((r) => [...r.querySelectorAll('[role=tablist]')]).filter(vis).filter((l) => !l.closest(SKIP))[i];
  const txt = (t) => [...t.childNodes].map((n) => (n.nodeType === 3 ? n.textContent : n.nodeType === 1 && !n.matches('.cnt, .badge, small, svg, .ic') ? n.textContent : '')).join(' ').replace(/\s+/g, ' ').trim();
  const b = L && [...L.querySelectorAll('[role=tab]')].filter(vis).find((t) => txt(t) === name);
  if (b) b.click(); return !!b;
}, [i, name, SKIP]);
export async function openPage(page, pid) {
  if (pid === 'profile') { await page.evaluate(() => { location.hash = 'profile'; }); await expect(page.locator('#pg-profile')).toBeVisible(); return; }
  const item = page.locator('.sidebar .nav-item[data-page="' + pid + '"]');
  if (await item.isVisible()) { await item.click(); await expect(item).toHaveAttribute('aria-current', 'page'); return; }
  // a phone: the side menu is a sheet — its own item pressed (the bottom sheet's items call the same goHome)
  await page.evaluate((pid) => document.querySelector('.sidebar .nav-item[data-page="' + pid + '"]').click(), pid);
  await page.waitForTimeout(900);
}
// a settings section (#settings-<id>): opened by its address, then walked like a page
export async function auditHash(page, hash, label) {
  await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(900);
  return walkTabs(page, label);
}
// one page: every tab, every sub-tab measured — the findings by place («الصفحة › التاب › الفرعي»)
export async function auditPage(page, pid) {
  await openPage(page, pid); await page.waitForTimeout(700);
  return walkTabs(page, pid);
}
async function walkTabs(page, pid) {
  const res = [];
  const take = async (where) => { (await auditScreen(page)).forEach((f) => res.push({ ...f, at: where })); };
  const L0 = (await lists(page))[0];
  if (!L0) { await take(pid); return res; }
  for (const t of L0) {
    if (!(await clickTab(page, 0, t))) continue;
    await page.waitForTimeout(500);
    await take(pid + ' › ' + t);
    const L1 = (await lists(page))[1];
    if (L1 && L1.length > 1) {
      for (const s of L1.slice(1)) { if (!(await clickTab(page, 1, s))) continue; await page.waitForTimeout(400); await take(pid + ' › ' + t + ' › ' + s); }
      await clickTab(page, 1, L1[0]);
    }
  }
  return res;
}
