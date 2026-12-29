// What the products of a page do under a finger: the tabs, the rows that run sideways, the wishlist and the cart kept on this device.
(function () {
  'use strict';
  var d = document, AR = d.documentElement.lang === 'ar';
  // ---- kept on the device: the cart and the wishlist. A private window that keeps nothing still works for the visit
  var box = {};
  function read(k) { try { var v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return box[k] || []; } }
  function write(k, v) { box[k] = v; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* the visit only */ } tell(); }
  function tell() { d.dispatchEvent(new CustomEvent('sf:count', { detail: { cart: read('sf:cart').reduce(function (n, x) { return n + (Number(x.qty) || 0); }, 0), wishlist: read('sf:wish').length } })); }
  function add(line) { var c = read('sf:cart'), key = function (x) { return JSON.stringify([x.id, x.variation || null, x.options || null]); }, had = c.find(function (x) { return key(x) === key(line); }); if (had) had.qty = Math.min(99, had.qty + (line.qty || 1)); else c.push({ id: line.id, variation: line.variation || null, options: line.options || null, qty: line.qty || 1 }); write('sf:cart', c); }
  function hearts() { var w = read('sf:wish'); d.querySelectorAll('[data-sf-wish]').forEach(function (b) { b.setAttribute('aria-pressed', String(w.indexOf(Number(b.dataset.sfWish)) >= 0)); }); }
  var note = d.createElement('p'); note.className = 'sf-note-b'; note.dataset.sfNote = ''; note.setAttribute('role', 'status'); note.hidden = true; d.body.appendChild(note); var gone;
  function say(t, to, more) { note.textContent = t; if (to) { var a = d.createElement('a'); a.href = to; a.textContent = more; note.appendChild(a); } note.hidden = false; clearTimeout(gone); gone = setTimeout(function () { note.hidden = true; }, 4000); }
  d.addEventListener('click', function (e) {
    var w = e.target.closest('[data-sf-wish]'), a = e.target.closest('[data-sf-add]');
    if (w) { var id = Number(w.dataset.sfWish), l = read('sf:wish'), at = l.indexOf(id); if (at >= 0) l.splice(at, 1); else l.push(id); write('sf:wish', l); hearts(); say(at >= 0 ? (AR ? 'اتشال من المفضلة' : 'Taken off the wishlist') : (AR ? 'اتحفظ في المفضلة ✓' : 'Saved to the wishlist ✓')); }
    if (a) { add({ id: Number(a.dataset.sfAdd), qty: 1 }); say(AR ? 'اتضاف للسلة ✓ ' : 'Added to the cart ✓ ', AR ? '/ar/cart/' : '/cart/', AR ? 'شوف السلة' : 'View cart'); }
  });
  // another tab of the shop changed them, or the visitor came back to a page the browser kept
  addEventListener('storage', function () { hearts(); tell(); }); addEventListener('pageshow', function () { hearts(); tell(); });
  // ---- the tabs: a link each without this script
  d.querySelectorAll('[role=tablist]').forEach(function (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role=tab]'));
    function show(t, focus) { tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; d.getElementById(x.getAttribute('aria-controls')).hidden = !on; }); t.scrollIntoView({ block: 'nearest', inline: 'center' }); if (focus) t.focus(); d.dispatchEvent(new Event('sf:drawn')); }
    list.addEventListener('click', function (e) { var t = e.target.closest('[role=tab]'); if (!t || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); show(t); });
    list.addEventListener('keydown', function (e) { var i = tabs.indexOf(e.target.closest('[role=tab]')), step = { ArrowRight: AR ? -1 : 1, ArrowLeft: AR ? 1 : -1 }[e.key], n = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : null; if (e.key === ' ') { e.preventDefault(); show(tabs[i]); return; } if (n === null) return; e.preventDefault(); show(tabs[n], true); });
  });
  // ---- the rows: arrows for a mouse, only where there is something to show
  d.querySelectorAll('[data-sf-run]').forEach(function (run) {
    var row = run.querySelector('.sf-row'), back = run.querySelector('[data-sf-back]'), next = run.querySelector('[data-sf-next]'), fine = matchMedia('(min-width:1024px) and (hover:hover)');
    function at() { var x = Math.abs(row.scrollLeft), more = row.scrollWidth - row.clientWidth; back.hidden = !fine.matches || x < 8; next.hidden = !fine.matches || x > more - 8; }
    function go(s) { row.scrollBy({ left: s * (AR ? -1 : 1) * row.clientWidth, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
    back.addEventListener('click', function () { go(-1); }); next.addEventListener('click', function () { go(1); });
    row.addEventListener('scroll', at, { passive: true }); addEventListener('resize', at); d.addEventListener('sf:drawn', at); at();
  });
  hearts(); tell();
})();
