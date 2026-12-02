/* Ibtekr — «دخلنا يوم جديد» (the owner 2 Dec — docs/superpowers/plans/2026-12-02-day-turn.md). Not a block; loaded right after the
   crash guard in index.html, before anything that reads the day.
   Parts of the app keep the day the page was opened on: block 28's TODAY (a log's default «هذا الشهر», the date filters' presets)
   and block 16's. A tab left open past Cairo's midnight goes on counting from yesterday — the new day's rows are outside a log's
   default period until the page is refreshed (found when a CI run crossed that midnight: tests/e2e/settings.spec.mjs «the activity
   log on the server» counted 20 rows of 21).
   When Cairo's day is no longer the one this page opened on, a small card under the top bar says so: «اعمل رفريش» reloads the page
   on the same address, «بعدين» puts the card away for 30 minutes. It is drawn over the signed-in app only (never over the sign-in
   screen or the first-paint cover), takes no focus and blocks nothing. Looked at every 30 s, when the tab comes back, and when the
   app shows or goes or its first-paint cover is taken off. The day is the machine's clock read in Africa/Cairo — the reading
   block 28 makes. */
(function () {
  'use strict';
  const EVERY_MS = 30 * 1000; const LATER_MS = 30 * 60 * 1000;
  let fmt = null; try { fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }); } catch (e) { fmt = null; }
  const pad = (n) => String(n).padStart(2, '0');
  // Cairo's day of a moment, 'YYYY-MM-DD' (a browser without the zone: its own day)
  function dayOf(ms) {
    const d = new Date(ms);
    if (fmt) { try { return fmt.format(d); } catch (e) { /* its own day, below */ } }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  // the card for a moment — 'show' | 'hide': the day turned, the app is on the screen, and «بعدين» has run out
  const want = (s) => (s.onScreen && dayOf(s.now) !== s.opened && s.now >= (s.later || 0) ? 'show' : 'hide');

  let opened = dayOf(Date.now()); let later = 0; let card = null;
  function onScreen() { const root = document.getElementById('root'); return !!root && !root.hidden && !document.getElementById('ib-boot'); }
  function el(tag, attrs, text) { const n = document.createElement(tag); Object.keys(attrs || {}).forEach((k) => n.setAttribute(k, attrs[k])); if (text != null) n.textContent = text; return n; }
  function hide() { if (card) { card.remove(); card = null; } }
  // its place: under the top bar, in the screen's middle — moved over only as far as it takes to stay clear of the side menu (the top
  // bar is as wide as the page's own column, whatever the side menu is on this screen: full, a rail or none). Without a top bar
  // the stylesheet's own place holds.
  function place() {
    if (!card || !card.isConnected) return;
    const bar = document.querySelector('.topbar'); const r = bar ? bar.getBoundingClientRect() : null; if (!r || !r.width) return;
    card.style.setProperty('--day-w', Math.round(r.width) + 'px'); card.style.top = Math.round(r.bottom + 8) + 'px';
    const half = card.offsetWidth / 2; const mid = Math.min(Math.max(window.innerWidth / 2, r.left + 12 + half), r.right - 12 - half);
    card.style.left = Math.round(mid) + 'px';
  }
  function show() {
    if (card && card.isConnected) { place(); return; }
    card = el('div', { class: 'ib-day', role: 'status', 'aria-live': 'polite', 'data-day-turn': '' });
    const txt = el('div', { class: 'ib-day-txt' });
    txt.append(el('b', null, 'دخلنا يوم جديد'), el('span', null, 'اعمل رفريش عشان التواريخ والسجلات تبقى على النهارده — احفظ اللي في إيدك الأول.'));
    const acts = el('div', { class: 'ib-day-acts' });
    const go = el('button', { type: 'button', class: 'btn btn-primary', 'data-day-refresh': '' }, 'اعمل رفريش');
    go.addEventListener('click', () => { window.location.reload(); });
    const wait = el('button', { type: 'button', class: 'btn btn-default', 'data-day-later': '' }, 'بعدين');
    wait.addEventListener('click', () => { later = Date.now() + LATER_MS; hide(); });
    acts.append(go, wait); card.append(txt, acts); document.body.appendChild(card); place();
  }
  function check() {
    const s = want({ opened, now: Date.now(), later, onScreen: onScreen() });
    if (s === 'show') show(); else hide();
    return s;
  }
  setInterval(check, EVERY_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('focus', () => { check(); });
  window.addEventListener('pageshow', () => { check(); });
  window.addEventListener('resize', () => { place(); });
  // the app shows (a sign-in) or goes (a sign-out, the expired view): the card follows it at once. So does the first-paint cover's
  // going — it stays in the page 400 ms after it is told to go (loader.js bootDone), and a look that came in those 400 ms found the
  // app still covered: without this the card waited for the next look, 30 s on (CI 2 Dec — a sign-in quicker than the cover's fade).
  try {
    const root = document.getElementById('root'); const boot = document.getElementById('ib-boot');
    if (root && window.MutationObserver) new window.MutationObserver(() => { check(); }).observe(root, { attributes: true, attributeFilter: ['hidden'] });
    if (boot && window.MutationObserver) { const gone = new window.MutationObserver(() => { if (!boot.isConnected) { gone.disconnect(); check(); } }); gone.observe(document.body, { childList: true }); }
  } catch (e) { /* the 30 s look still runs */ }
  window.IBDayTurn = { check, dayOf, want, opened: () => opened, shown: () => !!(card && card.isConnected), EVERY_MS, LATER_MS };
})();
