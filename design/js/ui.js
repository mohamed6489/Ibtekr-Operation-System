// Small tools the page uses in more than one place, as the prototype has them (page/ui.js): a view that zooms and scrolls, a row or a grid
// put in order by hand, a question in a box, and a line that comes and goes.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const make = (tag, cls, at = {}) => { const n = document.createElement(tag); if (cls) n.className = cls; for (const k in at) if (at[k] != null) n.setAttribute(k, at[k]); return n; };

/** A view that zooms: `.zs` scrolls and `.zi` grows by `--z`. Three ways: the buttons, two fingers, or Ctrl and the wheel — and what is in
 *  the middle (or between the fingers) stays where it is. `icons`: [out, in]; `names`: [out, in, back to fit]. */
export function zoomView({ icons, names, label, max = 3 }) {
  const node = make('div', 'view'), zs = make('div', 'zs'), zi = make('div', 'zi'), bar = make('div', 'zb', { role: 'group', 'aria-label': label });
  const btn = (i, by) => { const b = make('button', 'ib', { type: 'button', 'aria-label': names[i], title: names[i] }); b.append(icons[i]); b.onclick = () => set(z + by); return b; };
  let z = 1, pinch = null;
  const out = btn(0, -0.25), more = btn(1, 0.25), now = make('button', 'zp num', { type: 'button', 'aria-label': names[2], title: names[2] });
  now.onclick = () => set(1);
  bar.append(out, now, more); zs.append(zi); node.append(zs, bar);
  const say = () => { zi.style.setProperty('--z', String(z)); node.classList.toggle('zoomed', z > 1); now.textContent = Math.round(z * 100) + '%'; out.disabled = z <= 1; more.disabled = z >= max; };
  function set(v, cx, cy) {
    const to = clamp(Math.round(v * 100) / 100, 1, max), r = zs.getBoundingClientRect(), W = zi.offsetWidth, H = zi.offsetHeight;
    if (!W || !H) { z = to; say(); return; }
    const x = cx == null ? zs.clientWidth / 2 : cx - r.left, y = cy == null ? zs.clientHeight / 2 : cy - r.top, was = zi.getBoundingClientRect();
    const fx = (r.left + x - was.left) / W, fy = (r.top + y - was.top) / H;
    z = to; say();
    const q = zi.getBoundingClientRect();
    zs.scrollLeft += q.left + fx * zi.offsetWidth - (r.left + x); zs.scrollTop += q.top + fy * zi.offsetHeight - (r.top + y);
  }
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), mid = (t) => [(t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
  zs.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { pinch = { d: gap(e.touches), z }; e.stopPropagation(); } }, { capture: true, passive: true });
  zs.addEventListener('touchmove', (e) => { if (!pinch || e.touches.length < 2) return; e.preventDefault(); e.stopPropagation(); set(pinch.z * gap(e.touches) / pinch.d, ...mid(e.touches)); }, { capture: true, passive: false });
  zs.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; }, { capture: true });
  zs.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); set(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY); }, { passive: false });
  say();
  return { node, put: (...kids) => zi.replaceChildren(...kids.filter(Boolean)), get zoomed() { return z > 1; } };
}

/** Order by hand: the one under the finger changes places as it moves, and `on(ids, id)` is said once, at the end. Everything in the list
 *  carries its `data-id`; `grip` is what takes it. `mouse`: a finger scrolls the row instead, and the keyboard leaves it alone. */
export function sorter(list, { item, grip, on, mouse = false }) {
  const all = () => [...list.children].filter((x) => x.matches(item)), ids = () => all().map((x) => x.dataset.id);
  list.onpointerdown = (e) => {
    const g = e.target.closest(grip), row = g && g.closest(item);
    if (!row || e.button || (mouse && e.pointerType !== 'mouse')) return;
    if (!mouse) e.preventDefault();
    const was = ids().join(), x0 = e.clientX, y0 = e.clientY, sc = list.closest('[data-scroll]') || list;
    let live = false;
    const move = (m) => {
      if (!live) { if (Math.hypot(m.clientX - x0, m.clientY - y0) < 5) return; live = true; row.classList.add('drag'); }
      const r = sc.getBoundingClientRect();
      if (sc.scrollHeight > sc.clientHeight) { if (m.clientY < r.top + 28) sc.scrollTop -= 12; else if (m.clientY > r.bottom - 28) sc.scrollTop += 12; }
      if (sc.scrollWidth > sc.clientWidth) { if (m.clientX < r.left + 28) sc.scrollLeft -= 12; else if (m.clientX > r.right - 28) sc.scrollLeft += 12; }
      const over = all().find((x) => { const q = x.getBoundingClientRect(); return x !== row && m.clientX >= q.left && m.clientX <= q.right && m.clientY >= q.top && m.clientY <= q.bottom; });
      if (!over) return;
      const l = all(); list.insertBefore(row, l.indexOf(over) > l.indexOf(row) ? over.nextSibling : over);
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!live) return;
      row.classList.remove('drag');
      const eat = (c) => { c.stopPropagation(); c.preventDefault(); }; // the press that ended the drag is not a press on what is under it
      addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 0);
      if (ids().join() !== was) on(ids(), row.dataset.id);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  if (mouse) return;
  list.onkeydown = (e) => {
    const g = e.target.closest(grip), row = g && g.closest(item);
    if (!row) return;
    const way = getComputedStyle(list).direction === 'rtl' ? -1 : 1, n = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -way, ArrowRight: way }[e.key];
    if (!n) return;
    e.preventDefault(); e.stopPropagation();
    const l = all(), to = l[l.indexOf(row) + n];
    if (!to) return;
    list.insertBefore(row, n > 0 ? to.nextSibling : to);
    on(ids(), row.dataset.id);
  };
}

/** A question over the page → true, false, or null when it is closed without an answer. */
export function askBox({ title, text, yes, no }) {
  return new Promise((done) => {
    const d = make('dialog', 'askb', { 'aria-label': title }), h = make('h2'), p = make('p'), a = make('button', 'btn green big', { type: 'button' }), b = make('button', 'btn line big', { type: 'button' });
    let answer = null;
    h.textContent = title; p.textContent = text; a.textContent = yes; b.textContent = no;
    a.onclick = () => { answer = true; d.close(); }; b.onclick = () => { answer = false; d.close(); };
    d.onclose = () => { d.remove(); done(answer); };
    // Escape closes the question, not the store's popup the page is in (js/frame.js)
    d.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); d.close(); });
    d.append(h, p, a, b); document.body.append(d); d.showModal();
  });
}

/** One line at the bottom of the page for a moment: what a press has just done. */
export function toaster(host) {
  const node = make('div', 'toast', { role: 'status' });
  let wait = 0;
  host.append(node);
  return (text) => { node.textContent = text; node.classList.add('on'); clearTimeout(wait); wait = setTimeout(() => node.classList.remove('on'), 2800); };
}
