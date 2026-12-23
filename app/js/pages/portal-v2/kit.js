/* بوابة المبتكر — UI kit: the system's components (same class names, same props) rebuilt on plain DOM for this page.
   h · Icon · num · Button · Tag · DelayBadge · DeliveryCounter · InlineNote · EmptyState · Table · Pager · Chips · Seg ·
   Checkbox · Select · SearchField · Field · Modal · toast · KpiTile · CatCard · InfoRow · Logo */
(function () {
  'use strict';
  const IB = window.IB;
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0; const nid = (p) => (p || 'x') + '-' + (++uid);

  function add(el, kids) { for (const c of kids) { if (c == null || c === false || c === '') continue; if (Array.isArray(c)) add(el, c); else el.append(c.nodeType ? c : document.createTextNode(String(c))); } }
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k]; if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    add(el, kids); return el;
  }
  function Icon(name, cls) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', IB.ICONS[name] || ''); s.append(p); return s;
  }
  // numbers inside Arabic text: each number is an LTR island, the sentence keeps RTL order (system num())
  const NUM_RE = /[-−+]?\d[\d,.:\/٬٫×]*%?/g;
  function num(t) {
    t = String(t); const span = h('span', { class: 'num-ar' }); let last = 0;
    t.replace(NUM_RE, (m, i) => { if (i > last) span.append(t.slice(last, i)); span.append(h('span', { class: 'n' }, m)); last = i + m.length; return m; });
    if (last < t.length) span.append(t.slice(last)); return span;
  }
  const ltr = (t, cls) => h('span', { class: 'num' + (cls ? ' ' + cls : ''), dir: 'ltr' }, t);
  const egp = (n) => num(IB.money(n) + ' ج.م');

  function Button({ type = 'default', size, label, icon, iconEnd, onClick, attrs = {}, disabled, title }) {
    const cls = ['btn', 'btn-' + type, size || ''].filter(Boolean).join(' ');
    return h('button', Object.assign({ type: 'button', class: cls, onClick, disabled: disabled ? true : null, title: title || null }, attrs), icon ? Icon(icon, 'sm') : null, label, iconEnd ? Icon(iconEnd, 'sm') : null);
  }
  const Tag = (tone, label, icon) => h('span', { class: 'tg tg-' + tone }, icon ? Icon(icon) : null, label);
  function StatusTag(st) { const t = IB.STATUS_TONE[st] || ['neutral', null]; return Tag(t[0], st, t[1]); }
  const DELAY = { ok: ['غير متأخر', 'check'], risk: ['قابل للتأخير', 'clock'], late: ['متأخر', 'alert'] };
  const DelayBadge = (state) => h('span', { class: 'delay delay-' + state }, Icon(DELAY[state][1], 'sm'), DELAY[state][0]);
  // Delivery counter: days since confirmation out of the making days, bar in the delay colour
  function DeliveryCounter(d) {
    const pct = Math.min(100, Math.round(d.elapsed / d.lead * 100));
    const txt = d.state === 'late' ? (d.over === 1 ? 'فات المعاد بيوم' : d.over === 2 ? 'فات المعاد بيومين' : 'فات المعاد بـ ' + d.over + (d.over <= 10 ? ' أيام' : ' يوم')) : 'يوم ' + d.elapsed + ' من ' + d.lead;
    return h('div', { class: 'dc dc-' + d.state }, DelayBadge(d.state), h('div', { class: 'bar', role: 'img', 'aria-label': 'عدّى ' + d.elapsed + ' يوم من ' + d.lead + ' يوم تصنيع' }, h('i', { style: 'width:' + pct + '%' })), h('span', { class: 't-small' }, num(txt)));
  }
  function InlineNote({ kind = '', children, action, icon }) {
    return h('div', { class: 'note' + (kind ? ' ' + kind : ''), role: kind === 'error' ? 'alert' : 'status' }, h('span', { class: 'note-t' }, icon ? Icon(icon, 'sm') : null, h('span', null, children)), action || null);
  }
  const EmptyState = (title, text, action) => h('div', { class: 'empty' }, h('div', { class: 't t-h5' }, title), text ? h('div', { class: 's' }, text) : null, action || null);

  // headers: [{ l: 'label', cls }] or strings; rows: arrays of cells; rowAttrs(i) adds attributes on <tr>
  function Table({ headers, rows, cls, rowAttrs, caption }) {
    const H = headers.map((x) => (typeof x === 'string' ? { l: x } : x));
    return h('div', { class: 'scroll-x' }, h('table', { class: cls || null },
      caption ? h('caption', { class: 'sr-only' }, caption) : null,
      h('thead', null, h('tr', null, H.map((x) => h('th', { scope: 'col', class: x.cls || null }, x.head != null ? x.head : x.l)))),
      h('tbody', null, rows.map((r, i) => h('tr', rowAttrs ? rowAttrs(i) : null, r.map((c, j) => {
        const cell = c && c.__td ? c : { v: c }; const cls = [H[j].cls, cell.cls].filter(Boolean).join(' ');
        return h('td', { 'data-l': H[j].l, class: cls || null }, cell.v);
      }))))));
  }
  function Pager({ page, total, per, onPage, fk }) {
    const pages = Math.max(1, Math.ceil(total / per)); const from = total ? (page - 1) * per + 1 : 0; const to = Math.min(total, page * per);
    const win = []; const s = Math.max(1, Math.min(page - 2, pages - 4)); for (let i = s; i <= Math.min(pages, s + 4); i++) win.push(i);
    return h('nav', { class: 'pager', 'aria-label': 'الصفحات' },
      h('span', { class: 't-small' }, 'عرض ', ltr(from + '–' + to), ' من ', ltr(String(total))),
      pages > 1 ? h('div', { class: 'pages' },
        Button({ size: 'sm', icon: 'chevR', attrs: { 'aria-label': 'الصفحة السابقة', 'data-fk': fk + 'prev' }, disabled: page <= 1, onClick: () => onPage(page - 1) }),
        win.map((i) => Button({ size: 'sm', type: i === page ? 'primary' : 'default', label: String(i), attrs: { 'aria-current': i === page ? 'page' : null, 'aria-label': 'صفحة ' + i, 'data-fk': fk + i }, onClick: () => onPage(i) })),
        Button({ size: 'sm', icon: 'chevL', attrs: { 'aria-label': 'الصفحة التالية', 'data-fk': fk + 'next' }, disabled: page >= pages, onClick: () => onPage(page + 1) })) : null);
  }
  function Chips({ items, value, onChange, label, fk, small }) {
    return h('div', { class: 'chips', role: 'group', 'aria-label': label },
      items.map((it) => h('button', { type: 'button', class: small ? 'chip-b' : 'chip', 'aria-pressed': String(value === it.id), 'data-fk': fk + it.id, onClick: () => onChange(it.id) },
        it.icon ? Icon(it.icon, 'sm') : null, it.label, it.count != null ? h('span', { class: 'cnt' }, String(it.count)) : null)));
  }
  // segmented control (system .seg): tablist semantics, RTL arrows (ArrowLeft = next)
  function Seg({ items, value, onChange, label, fk, cls }) {
    const wrap = h('div', { class: 'seg' + (cls ? ' ' + cls : ''), role: 'tablist', 'aria-label': label });
    items.forEach((it, i) => {
      const on = value === it.id;
      wrap.append(h('button', { type: 'button', class: 'seg-b', role: 'tab', 'aria-selected': String(on), tabindex: on ? '0' : '-1', 'data-fk': fk + it.id, 'aria-controls': it.controls || null,
        onClick: () => onChange(it.id),
        onKeydown: (e) => { const k = e.key; let j = -1; if (k === 'ArrowLeft') j = (i + 1) % items.length; else if (k === 'ArrowRight') j = (i - 1 + items.length) % items.length; else if (k === 'Home') j = 0; else if (k === 'End') j = items.length - 1; if (j < 0) return; e.preventDefault(); onChange(items[j].id); setTimeout(() => { const b = document.querySelector('[data-fk="' + fk + items[j].id + '"]'); if (b) b.focus(); }); } },
        it.icon ? Icon(it.icon, 'sm') : null, it.label, it.count != null ? h('span', { class: 'cnt' }, String(it.count)) : null));
    });
    return wrap;
  }
  function Checkbox({ checked, label, onChange, fk, mixed, labelVisible }) {
    const st = mixed ? 'mixed' : String(!!checked);
    return h('button', { type: 'button', class: 'cb', role: 'checkbox', 'aria-checked': st, 'aria-label': labelVisible ? null : label, 'data-fk': fk || null, onClick: (e) => { e.stopPropagation(); onChange(!(checked && !mixed)); } },
      h('i', null, checked || mixed ? Icon(mixed ? 'minus' : 'check') : null), labelVisible ? h('span', null, label) : null);
  }
  // Select (system .select + .menu/.opt): select-only combobox — Enter/Space/↓ open, ↑↓ move, Enter pick, Esc close
  function Select({ id, value, options, onChange, label, labelId, placeholder, err, fk }) {
    id = id || nid('sel'); const lb = id + '-lb', vid = id + '-v', sid = id + '-l';
    const cur = options.find((o) => o.id === value);
    // name = visible label (labelId) or a hidden one, then the current value — "ترتيب المنتجات، الأكثر شراءً"
    const named = labelId || (label ? sid : null);
    const btn = h('button', { type: 'button', id, class: 'select' + (err ? ' err' : ''), 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': lb, 'data-fk': fk || id, 'aria-invalid': err ? 'true' : null,
      'aria-labelledby': named ? named + ' ' + vid : null },
      Icon('chevD', 'sm'), h('span', { class: 'val' + (cur ? '' : ' ph'), id: vid }, cur ? cur.label : (placeholder || 'اختار')));
    const anchor = h('div', { class: 'pop-anchor sel-anchor' }, !labelId && label ? h('span', { class: 'sr-only', id: sid }, label) : null, btn);
    let menu = null, act = 0;
    const close = (focus) => { if (!menu) return; menu.remove(); menu = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); document.removeEventListener('scroll', onScroll, true); removeEventListener('resize', onScroll); if (focus) btn.focus(); };
    const onScroll = (e) => { // follow the button while what is under it scrolls; close once it is gone or off screen
      if (!menu || (e && e.target && e.target.nodeType === 1 && menu.contains(e.target))) return;
      if (!btn.isConnected) { close(false); return; }
      const r = btn.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) { close(false); return; } place(); };
    const outside = (e) => { if (!anchor.contains(e.target) && !(menu && menu.contains(e.target))) close(false); };
    const mark = () => { if (!menu) return; [...menu.children].forEach((o, i) => o.classList.toggle('act', i === act)); const o = menu.children[act]; if (o) { btn.setAttribute('aria-activedescendant', o.id); // scroll the menu itself only — scrollIntoView moved the popup behind it and the menu never settled (owner, 23 Dec)
      if (o.offsetTop < menu.scrollTop) menu.scrollTop = o.offsetTop; else if (o.offsetTop + o.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = o.offsetTop + o.offsetHeight - menu.clientHeight; } };
    const pick = (i) => { const o = options[i]; close(true); if (o && o.id !== value) onChange(o.id); };
    const place = () => { if (!menu) return; menu.classList.remove('up'); const r = btn.getBoundingClientRect(), nav = document.querySelector('.bottom-nav'); const navH = nav && nav.getBoundingClientRect().height && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0;
        const top = (document.querySelector('.topbar') || { getBoundingClientRect: () => ({ bottom: 0 }) }).getBoundingClientRect().bottom;
        // the menu floats on the screen (fixed), so a popup's short scrolling body never cuts it off or scrolls under it (owner, 23 Dec)
        const below = window.innerHeight - navH - r.bottom - 8, above = r.top - Math.max(0, top) - 8, need = menu.scrollHeight;
        Object.assign(menu.style, { position: 'fixed', left: 'auto', right: Math.max(8, document.documentElement.clientWidth - r.right) + 'px', minWidth: r.width + 'px', maxWidth: Math.max(160, r.right - 8) + 'px', width: 'auto', zIndex: '1000' });
        if (need > below && above > below) { menu.classList.add('up'); const hgt = Math.max(120, Math.min(need, above)); menu.style.maxHeight = hgt + 'px'; menu.style.top = (r.top - 4 - Math.min(need, hgt)) + 'px'; menu.style.bottom = 'auto'; }
        else { const hgt = Math.max(120, Math.min(need, below)); menu.style.maxHeight = hgt + 'px'; menu.style.top = (r.bottom + 4) + 'px'; menu.style.bottom = 'auto'; }
        menu.style.overflowY = 'auto'; };
    const open = () => {
      if (menu) return; act = Math.max(0, options.findIndex((o) => o.id === value));
      menu = h('div', { class: 'menu', role: 'listbox', id: lb, 'aria-label': label || null, tabindex: '-1' },
        options.map((o, i) => h('div', { class: 'opt', role: 'option', id: lb + '-' + i, 'aria-selected': String(o.id === value), onMousedown: (e) => e.preventDefault(), onClick: () => pick(i) }, o.label)));
      document.body.append(menu); btn.setAttribute('aria-expanded', 'true'); // on <body>: no popup body or sticky bar under it can cut it off or move it
      place();
      mark(); document.addEventListener('mousedown', outside, true); document.addEventListener('scroll', onScroll, true); addEventListener('resize', onScroll);
    };
    btn.addEventListener('click', () => (menu ? close(true) : open()));
    btn.addEventListener('keydown', (e) => {
      const k = e.key;
      if (!menu) { if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); open(); } return; }
      if (k === 'ArrowDown') { e.preventDefault(); act = Math.min(options.length - 1, act + 1); mark(); }
      else if (k === 'ArrowUp') { e.preventDefault(); act = Math.max(0, act - 1); mark(); }
      else if (k === 'Home') { e.preventDefault(); act = 0; mark(); } else if (k === 'End') { e.preventDefault(); act = options.length - 1; mark(); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); pick(act); }
      else if (k === 'Escape' || k === 'Tab') { if (k === 'Escape') e.preventDefault(); close(k === 'Escape'); }
    });
    btn.addEventListener('blur', () => setTimeout(() => { if (menu && !anchor.contains(document.activeElement)) close(false); }, 120));
    return anchor;
  }
  function SearchField({ value, placeholder, onInput, label, fk }) {
    const inp = h('input', { type: 'search', value: value || '', placeholder, 'aria-label': label || placeholder, 'data-fk': fk, enterkeyhint: 'search' });
    inp.addEventListener('input', () => onInput(inp.value));
    return h('label', { class: 'search-field' }, Icon('search', 'sm'), inp);
  }
  // Field: label + .input + help/err (ids wired for aria-describedby)
  function Field({ id, label, req, help, err, input, cls, extra }) {
    id = id || nid('f'); const hid = id + '-h', eid = id + '-e';
    input.id = id; if (err) { input.setAttribute('aria-invalid', 'true'); } const desc = [help ? hid : null, err ? eid : null].filter(Boolean).join(' '); if (desc) input.setAttribute('aria-describedby', desc);
    const box = input.classList.contains('textarea') || input.tagName === 'DIV' ? input : h('div', { class: 'input' + (err ? ' err' : '') }, input, extra || null);
    return h('div', { class: 'field' + (cls ? ' ' + cls : '') }, h('label', { for: id }, label, req ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null), box,
      err ? h('div', { class: 'err-msg', id: eid }, err) : null, help ? h('div', { class: 'help', id: hid }, help) : null);
  }

  // Modal (system .scrim/.modal): role=dialog, aria-modal, focus trap + return, Esc, visible close; full screen on mobile (system CSS)
  function Modal({ title, body, footer, wide, onClose, describe, cls }) {
    const opener = document.activeElement; const tid = nid('mt'); const did = describe ? nid('md') : null;
    let scrim;
    const close = () => { if (!scrim) return; scrim.remove(); scrim = null; document.removeEventListener('keydown', onKey, true); if (!document.querySelector('.scrim')) document.documentElement.classList.remove('modal-open'); if (opener && document.contains(opener)) opener.focus(); if (onClose) onClose(); };
    const box = h('div', { class: 'modal' + (wide ? ' wide' : '') + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tid, 'aria-describedby': did },
      h('div', { class: 'modal-h' }, h('h2', { class: 't-h4', id: tid }, title), h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'إغلاق', onClick: close }, Icon('close'))),
      h('div', { class: 'modal-b', id: did }, body), footer ? h('div', { class: 'modal-f' }, footer(close)) : null);
    scrim = h('div', { class: 'scrim', onMousedown: (e) => { if (e.target === scrim) close(); } }, box);
    function onKey(e) {
      if (!scrim) return;
      const all = document.querySelectorAll('.scrim'); if (all[all.length - 1] !== scrim) return; // stacked popups: only the top one answers keys
      if (e.key === 'Escape') { if (box.querySelector('[aria-expanded=true]')) return; e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null || x === document.activeElement);
      if (!f.length) return; const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
    document.body.append(scrim); document.addEventListener('keydown', onKey, true); document.documentElement.classList.add('modal-open');
    setTimeout(() => { const f = box.querySelector('.modal-b input, .modal-b textarea, .modal-b button, .modal-f .btn-primary') || box.querySelector('.icon-btn'); if (f) f.focus(); });
    return { close, el: box };
  }

  let toastEl = null, toastT = 0;
  function toast(msg, kind) {
    if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
    toastEl.className = 'toast show ' + (kind || ''); toastEl.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.className = 'toast'; }, 3600);
  }

  // KPI tile (system .card.kpi): label, big value + unit, note; clickable → opens the detail it summarises
  function KpiTile({ label, value, unit, note, more, onClick, tone, fk, aria }) {
    const kids = [h('span', { class: 'kpi-label t-label' }, label), h('div', { class: 'kpi-val' }, h('span', { class: 't-h3' }, value), unit ? h('span', { class: 'unit t-small' }, unit) : null),
      note ? h('div', { class: 'kpi-note t-small' }, note) : null, onClick ? h('span', { class: 'kpi-more t-small' }, more || 'التفاصيل', Icon('chevL', 'sm')) : null];
    return onClick ? h('button', { type: 'button', class: 'card kpi kpi-click' + (tone ? ' kpi-' + tone : ''), onClick, 'data-fk': fk || null, 'aria-label': aria || null }, kids)
      : h('div', { class: 'card kpi' + (tone ? ' kpi-' + tone : '') }, kids);
  }
  // Category card (system .card.cat-card): dot + title, value, bar + meta
  // onClick → the card is a button with «التفاصيل ‹» at the end (owner, 22 Dec: every quick report opens its details)
  function CatCard({ tone, title, value, unit, pct, meta, sub, onClick, fk, aria }) {
    return h(onClick ? 'button' : 'div', { class: 'card cat-card tone-' + tone + (onClick ? ' cat-click' : ''), type: onClick ? 'button' : null, onClick: onClick || null, 'data-fk': fk || null, 'aria-label': aria || null },
      h('div', { class: 'cat-top' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), h('span', { class: 't-h5' }, title)),
      h('div', { class: 'cat-val' }, h('span', { class: 't-h4' }, value), unit ? h('span', { class: 'unit' }, unit) : null),
      sub ? h('div', { class: 't-small help' }, sub) : null,
      h('div', { class: 'bar', role: 'img', 'aria-label': meta }, h('i', { style: 'width:' + Math.max(pct > 0 ? 2 : 0, Math.min(100, pct)) + '%' })),
      h('div', { class: 'bar-meta t-small' }, h('b', null, num(pct + '%')), h('span', null, meta)),
      onClick ? h('span', { class: 'kpi-more t-small' }, 'التفاصيل', Icon('chevL', 'sm')) : null);
  }
  const InfoRow = (lab, val) => h('div', { class: 'info-row' }, h('span', { class: 'lab' }, lab), h('span', { class: 'val' }, val == null || val === '' ? '—' : val));

  function Logo({ tone = 'reversed', width = 150, mark = false }) {
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', mark ? '0 0 65 65' : '0 0 401 65'); s.setAttribute('class', 'logo logo-' + tone + (mark ? ' logo-mark' : ' logo-full'));
    s.setAttribute('width', String(width)); s.setAttribute('height', String(Math.round(width * 65 / (mark ? 65 : 401)))); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'إبتكر كلوب');
    (mark ? IB.LOGO.slice(0, 3) : IB.LOGO).forEach(([c, d]) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', c); s.append(p); });
    return s;
  }
  // keep keyboard focus across a region re-render (elements carry data-fk)
  function keepFocus(fn) {
    const a = document.activeElement; const k = a && a.dataset ? a.dataset.fk : null; const sel = a && a.tagName === 'INPUT' ? [a.selectionStart, a.selectionEnd] : null;
    fn();
    if (k) { const n = document.querySelector('[data-fk="' + k + '"]'); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) try { n.setSelectionRange(sel[0], sel[1]); } catch (e) { /* type=number */ } } }
  }

  IB.ui = { h, Icon, num, ltr, egp, Button, Tag, StatusTag, DelayBadge, DeliveryCounter, InlineNote, EmptyState, Table, Pager, Chips, Seg, Checkbox, Select, SearchField, Field, Modal, toast, KpiTile, CatCard, InfoRow, Logo, keepFocus, nid };
})();
