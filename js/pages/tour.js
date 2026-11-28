/* «المعلم الذكي» — the live tutorial on the real system (Safwat 28 Nov — «لو سالتو ازاي اضيف منتج بدل ما يطلع بوباب يعمل هايلايت علي
   السيستم نفسوا و لما ادوس علي الزرار اللي عمل عندوا هيلايت يعملي هيلايت علي الزرار اللي بعدوا» · «خلي كلمة ازاي هي بداية اي توتوريال
   تعليمية» · «اهم حاجة التصميم يطلع منظم و احترافي»; docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
     IBTour.start(id, o)  → walks guide `id` (IBTourSteps) on the page: the page goes dark but the thing to press (a golden ring), and the
       teacher's card beside it says the step («خطوة N من M», «رجوع», «إنهاء الشرح»). The member presses the real thing — the system does
       what it always does — and the ring moves to the next one. Nothing is pressed, typed or saved by the tour. A step already done (its
       page open, its tab picked) is passed by itself; a thing not there yet waits for it, and says so after a while (a permission, a list
       still loading). o.onEnd(done) when it closes. Esc closes it.
     IBTour.stop() / running() / has(id)
   A step: { text, hint?, find() → Element | { el, via } | null, skip?() → bool, end?: true (the last screen — «تمام»), prefer? }
   `via` = a door to the step's thing (the bottom bar's «المزيد», a row's ⋮): pressing it does not move the tour on. */
(function (root) {
  'use strict';
  const w = root;
  const CAP_PATHS = ['M22 9 12 4 2 9l10 5 10-5Z', 'M6 11.2V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.8', 'M22 9v5'];
  const visible = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const LOST_MS = 4500; // a thing not on the screen this long: the card says why it may be

  let hole = null; let tip = null; let run = null; let raf = 0;
  function mount() {
    hole = document.createElement('div'); hole.className = 'ibt-hole'; hole.setAttribute('data-tour-hole', '');
    tip = document.createElement('div'); tip.className = 'ibt-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite'); tip.setAttribute('aria-label', 'المعلم الذكي — شرح لايف'); tip.setAttribute('data-tour-tip', '');
    document.body.append(hole, tip);
  }
  const resolve = (s) => { let x = null; try { x = s.find ? s.find() : null; } catch (e) { x = null; } if (!x) return null; const el = x.el || x; return visible(el) ? { el, via: !!x.via, label: x.label || '' } : null; };
  const skipped = (s) => { try { return !!(s.skip && s.skip()); } catch (e) { return false; } };
  // the DOM by hand (no HTML strings — the texts are the guides', but nothing here parses markup)
  const el = (tag, cls, kids, attrs) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    (Array.isArray(kids) ? kids : [kids]).forEach((k) => { if (k == null || k === false) return; n.append(typeof k === 'string' ? document.createTextNode(k) : k); }); return n; };
  const capIcon = () => { const NS = 'http://www.w3.org/2000/svg'; const sv = document.createElementNS(NS, 'svg'); // a graduation cap
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(([k, v]) => sv.setAttribute(k, v));
    CAP_PATHS.forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); sv.append(p); }); return sv; };
  function draw() {
    const g = run.g; const n = g.steps.length; const i = run.i; const s = g.steps[i]; const done = run.done;
    const lost = !done && run.lostAt && Date.now() - run.lostAt > LOST_MS;
    const hint = done ? '' : run.via ? (run.viaLabel ? 'اضغط «' + run.viaLabel + '» الأول' : 'اضغط على اللي عليه العلامة الأول') : lost ? (s.lost || 'لسه مش ظاهر قدامي — لو الصفحة بتحمّل استنى ثواني، ولو مش موجود عندك يبقى محتاج صلاحية.') : (s.hint || (s.end ? 'كمّل من هنا — أنا مش هضغط حاجة بدالك' : 'اضغط على اللي عليه العلامة'));
    // the last screen (a popup, a page) is the member's to fill: the card gets small and out of its way (mini)
    tip.className = 'ibt-tip' + (done ? ' ibt-done' : '') + (lost ? ' ibt-lost' : '') + (s.end && !done ? ' ibt-mini' : '');
    const endBtn = el('button', 'ibt-btn ' + (done || s.end ? 'ibt-ok' : 'ibt-end'), done || s.end ? 'تمام' : 'إنهاء الشرح', { type: 'button', 'data-tour-end': '' });
    endBtn.onclick = () => stop(done || !!s.end);
    const backBtn = i > 0 && !done ? el('button', 'ibt-btn', 'رجوع', { type: 'button', 'data-tour-back': '' }) : null; if (backBtn) backBtn.onclick = () => back();
    tip.replaceChildren(el('span', 'ibt-arrow'),
      el('div', 'ibt-head', [el('span', 'ibt-av', capIcon()), el('span', 'ibt-who', [el('b', null, 'المعلم الذكي'), el('small', null, g.title)]),
        el('span', 'ibt-step', done ? 'خلصنا ✓' : 'خطوة ' + (i + 1) + ' من ' + n, { 'data-tour-step': done ? 'done' : String(i + 1) })]),
      el('div', 'ibt-body', done ? (g.done || 'كده خلصت الخطوات.') : s.text, { 'data-tour-text': '' }),
      hint ? el('div', 'ibt-hint', [el('i'), el('span', null, hint)]) : null,
      el('div', 'ibt-foot', [el('span', 'ibt-dots', g.steps.map((_, k) => el('i', done || k < i ? 'done' : k === i ? 'on' : '')), { 'aria-hidden': 'true' }), backBtn, endBtn]));
    run.drawn = (done ? 'd' : i) + '|' + (run.via ? 'v' : '') + (lost ? 'l' : '');
  }
  // the ring around the thing, the card beside it (left of it, else under, above, right); on a phone the card sits at the bottom
  function place(el) {
    const r = el.getBoundingClientRect(); const pad = 6;
    Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    const W = tip.offsetWidth; const H = tip.offsetHeight; const vw = w.innerWidth; const vh = w.innerHeight; const gap = 16; const m = 12;
    const a = tip.querySelector('.ibt-arrow');
    if (run.g.steps[run.i] && run.g.steps[run.i].end && !run.done) { // the last screen: the card in a corner (the top on a phone), the popup's buttons free
      tip.style.left = m + 'px'; tip.style.top = (vw < 640 ? m : vh - H - m) + 'px'; if (a) a.className = 'ibt-arrow none'; return;
    }
    if (vw < 640) { // a phone: the card at the bottom (or the top when the thing is down there), full width
      const low = r.top + r.height / 2 > vh * 0.55; tip.style.left = m + 'px'; tip.style.top = (low ? m : vh - H - m) + 'px'; if (a) a.className = 'ibt-arrow none'; return;
    }
    const cx = (x) => Math.max(m, Math.min(vw - W - m, x)); const cy = (y) => Math.max(m, Math.min(vh - H - m, y));
    const opts = [
      ['side-l', cy(r.top + r.height / 2 - 30), r.left - pad - gap - W, r.left - pad - gap - W >= m && r.width < vw * 0.45],
      ['below', r.bottom + pad + gap, cx(r.left + r.width / 2 - W / 2), r.bottom + pad + gap + H <= vh - m],
      ['above', r.top - pad - gap - H, cx(r.left + r.width / 2 - W / 2), r.top - pad - gap - H >= m],
      ['side-r', cy(r.top + r.height / 2 - 30), r.right + pad + gap, r.right + pad + gap + W <= vw - m]];
    const pref = run.g.steps[run.i] && run.g.steps[run.i].prefer;
    const pick = (pref && opts.find((o) => o[0] === pref && o[3])) || opts.find((o) => o[3]) || ['float', vh - H - m, cx(vw / 2 - W / 2), true];
    const [where, top, left] = pick; tip.style.top = top + 'px'; tip.style.left = left + 'px';
    if (!a) return; a.style.cssText = '';
    a.className = 'ibt-arrow ' + (where === 'below' ? 'top' : where === 'above' ? 'bottom' : where === 'float' ? 'none' : 'side');
    if (where === 'below' || where === 'above') a.style.left = Math.max(14, Math.min(W - 28, r.left + r.width / 2 - left - 7)) + 'px';
    else if (where !== 'float') { a.style.top = Math.max(12, Math.min(H - 26, r.top + r.height / 2 - top - 7)) + 'px'; if (where === 'side-l') a.style.right = '-8px'; else a.style.left = '-8px'; }
  }
  function loop() {
    if (!run) return;
    if (!run.done) { // a step already done (its page open, its tab picked) passes by itself
      let guard = 0; while (run.i < run.g.steps.length - 1 && skipped(run.g.steps[run.i]) && guard++ < 10) { run.i += 1; run.lostAt = 0; }
    }
    const s = run.g.steps[run.i]; const hit = run.done ? (run.last && visible(run.last) ? { el: run.last, via: false } : null) : resolve(s);
    if (hit && !run.done && run.seen !== hit.el) { run.seen = hit.el; bring(hit.el); } // the thing below the fold (a phone's table): brought into view once
    if (hit) { run.el = hit.el; run.via = hit.via; run.viaLabel = hit.label; run.lostAt = 0; hole.style.opacity = '1'; }
    else { run.el = null; run.via = false; if (!run.lostAt) run.lostAt = Date.now(); hole.style.opacity = '0'; }
    const key = (run.done ? 'd' : run.i) + '|' + (run.via ? 'v' : '') + (!run.done && run.lostAt && Date.now() - run.lostAt > LOST_MS ? 'l' : '');
    if (key !== run.drawn) draw();
    if (hit) place(hit.el); else placeFloat();
    raf = w.requestAnimationFrame(loop);
  }
  // a thing out of the screen is scrolled to the middle the first time it's the one (the member's own scrolling after that is his)
  function bring(el) {
    const r = el.getBoundingClientRect(); if (r.top >= 8 && r.bottom <= w.innerHeight - 8 && r.left >= 0 && r.right <= w.innerWidth) return;
    const calm = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } catch (e) { /* an old browser */ }
  }
  // nothing to ring: the card alone, in the middle at the bottom
  function placeFloat() { const W = tip.offsetWidth; const H = tip.offsetHeight; tip.style.left = Math.max(12, (w.innerWidth - W) / 2) + 'px'; tip.style.top = Math.max(12, w.innerHeight - H - 16) + 'px'; const a = tip.querySelector('.ibt-arrow'); if (a) a.className = 'ibt-arrow none'; }
  function go(i) { if (!run) return; run.i = Math.max(0, Math.min(run.g.steps.length - 1, i)); run.done = false; run.lostAt = 0; run.drawn = ''; }
  function back() { if (!run) return; let i = run.i - 1; while (i > 0 && skipped(run.g.steps[i])) i -= 1; go(i); }
  // the member's own press on the ringed thing: the step is done, the next one comes (a door — «المزيد», ⋮ — keeps the step)
  // (the composed path: the orders page lives in a shadow root — a press there reaches the document as its host)
  function onPress(e) {
    if (!run || run.done) return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (tip && path.includes(tip)) return;
    const i = run.i; const s = run.g.steps[i];
    const onIt = (run.el && path.includes(run.el)) || (s.any && path.some((n) => n && n.nodeType === 1 && n.matches && n.matches(s.any)));
    if (!onIt || (run.via && run.el && path.includes(run.el))) return; // a door («المزيد», a ⋮ that opens the thing) keeps the step
    run.last = run.el;
    if (s.end) return; // the last screen: the member fills it and presses its own button; «تمام» ends the tour
    setTimeout(() => { if (!run || run.i !== i) return; if (i + 1 < run.g.steps.length) go(i + 1); else { run.done = true; run.drawn = ''; } }, 80);
  }
  function onKey(e) { if (e.key === 'Escape' && run && !document.querySelector('.scrim')) stop(false); }
  function start(id, o) {
    const S = w.IBTourSteps; const g = S && S.get ? S.get(id) : null; if (!g || !g.steps || !g.steps.length) return false;
    stop(false); if (!hole) mount();
    run = { id, g, i: 0, el: null, via: false, done: false, lostAt: 0, drawn: '', o: o || {} };
    document.addEventListener('click', onPress, true); document.addEventListener('keydown', onKey, true);
    w.cancelAnimationFrame(raf); raf = w.requestAnimationFrame(loop);
    document.dispatchEvent(new CustomEvent('ib:tour', { detail: { id, on: true } }));
    return true;
  }
  function stop(done) {
    const was = run; run = null; w.cancelAnimationFrame(raf);
    if (hole) { hole.remove(); hole = null; } if (tip) { tip.remove(); tip = null; }
    document.removeEventListener('click', onPress, true); document.removeEventListener('keydown', onKey, true);
    if (was) { document.dispatchEvent(new CustomEvent('ib:tour', { detail: { id: was.id, on: false, done: !!done } })); if (was.o.onEnd) { try { was.o.onEnd(!!done); } catch (e) { /* the caller's */ } } }
  }
  w.IBTour = { start, stop, running: () => (run ? run.id : null), has: (id) => !!(w.IBTourSteps && w.IBTourSteps.get && w.IBTourSteps.get(id)), capIcon: () => capIcon(),
    // the tests walk the tours: where it stands (nothing here presses anything)
    _test: { now: () => (run ? { i: run.i, n: run.g.steps.length, end: !!(run.g.steps[run.i] || {}).end, done: run.done, via: run.via, found: !!run.el } : null), el: () => (run ? run.el : null) } };
})(typeof window !== 'undefined' ? window : globalThis);
