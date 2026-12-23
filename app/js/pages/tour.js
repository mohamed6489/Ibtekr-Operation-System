/* «المعلم الذكي» — the live tutorial on the real system (Safwat 28 Nov — «لو سالتو ازاي اضيف منتج بدل ما يطلع بوباب يعمل هايلايت علي
   السيستم نفسوا و لما ادوس علي الزرار اللي عمل عندوا هيلايت يعملي هيلايت علي الزرار اللي بعدوا» · «خلي كلمة ازاي هي بداية اي توتوريال
   تعليمية» · «اهم حاجة التصميم يطلع منظم و احترافي»; docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
   To the very end (Safwat 29 Nov — «تكمل معايا في التوتريال للاخر خالص … لغاية ما ارفع المنتجات فعلا»; 2026-11-30-teacher-to-the-end.md):
   the tour no longer stops at the popup — it walks it field by field to its own button and waits for the save.
     IBTour.start(id, o)  → walks guide `id` (IBTourSteps) on the page: the page goes dark but the thing to press (a golden ring), and the
       teacher's card beside it says the step («خطوة N من M», «رجوع», «إنهاء الشرح»). The member presses the real thing — the system does
       what it always does — and the ring moves to the next one. Nothing is pressed, typed or saved by the tour. A step already done (its
       page open, its tab picked) is passed by itself; a thing not there yet waits for it, and says so after a while (a permission, a list
       still loading); a later step's thing pressed first (the row's ⋮ while the search waits) moves the tour there. o.onEnd(done) when it
       closes. Esc closes it.
     IBTour.stop() / running() / has(id)
   A step: { text, hint?, find() → Element | { el, via } | null, skip?() → bool, prefer?, lost?, any? (a selector: any element like it) }
     — a press (the default): the member presses it and the next comes; o.wait() = after the press, the next waits for it (the studio's
       «التالي» refused stays on its step);
     — type: a box to type in (a search): passed once it holds what he typed and he left it (or Enter), or «التالي» in the card;
     — pick: rows to tick (the bulk bar's): «التالي (N)» once one is ticked — or o.ready();
     — look: a card of the page explained (the settings' sections — 2026-12-01-dec1-requests.md phase 5): the member reads it, changes what
       he wants in it, and «التالي» moves on — a press inside it does not;
     — form: the popup in front (or o.box()): its empty fields one by one («اكتب …» / «اختار …» — «التالي» leaves one empty), a field the
       save refused first, then its main button; passed when the popup is gone after that press (or o.done()); a popup closed by
       «إلغاء» takes the tour back to what opens it;
     — end: a last screen the member fills alone («تمام») — kept for a screen with nothing to walk.
   `via` = a door to the step's thing (the bottom bar's «المزيد», a row's ⋮): pressing it does not move the tour on. */
(function (root) {
  'use strict';
  const w = root;
  const CAP_PATHS = ['M22 9 12 4 2 9l10 5 10-5Z', 'M6 11.2V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.8', 'M22 9v5'];
  const visible = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const LOST_MS = 4500; // a thing not on the screen this long: the card says why it may be
  const GONE_MS = 700; // a form's popup gone this long = closed (a shorter gap is one popup giving way to the next: a confirm, a progress bar)

  // ---- a popup's fields (the kit's K.form: .field > label + .input input / button.select / textarea / label.upload; any other popup's
  // inputs by their aria-label or placeholder) and its main button (the footer's primary / brand / danger one)
  const FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]):not([type=search]), textarea, select, button.select, label.upload';
  const MAIN = /(^|\s)(btn-(primary|brand|danger|gold|warning)|pri|dgr)(\s|$)/; // the kit's, and the orders page's own (.btn.pri / .btn.dgr)
  const NOT_MAIN = /^\s*(إلغاء|إغلاق|رجوع|السابق|ليس الآن|لا|تجاهل التغييرات|اقفل|قفل)\s*$/;
  const txt = (el) => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  // the popup in front: the kit's (.scrim .modal), else the orders page's own (#cdlg, in its shadow root)
  const ordersDlg = () => { const o = document.getElementById('orders'); const d = o && o.shadowRoot ? o.shadowRoot.querySelector('#cdlg') : null; return d && visible(d) ? d : null; };
  const topModal = () => { const L = [...document.querySelectorAll('.scrim .modal')].filter(visible); return L.length ? L[L.length - 1] : ordersDlg(); };
  // the page and the orders page's shadow root (its cards' own ticks — the archive's selection, phase 2b of 2026-12-06-teacher-everything.md)
  const scopes = () => { const o = document.getElementById('orders'); return o && o.shadowRoot ? [document, o.shadowRoot] : [document]; };
  const anyPopup = () => !!(document.querySelector('.scrim') || ordersDlg());
  const esc = (s) => (w.CSS && w.CSS.escape ? w.CSS.escape(s) : String(s).replace(/"/g, '\\"'));
  function labelOf(c) {
    const f = c.closest('.field'); let l = null; const R = c.getRootNode ? c.getRootNode() : document;
    if (c.id && R.querySelector) l = R.querySelector('label[for="' + esc(c.id) + '"]:not(.upload)');
    if (!l && f) l = f.querySelector(':scope > label:not(.upload), :scope > .flabel');
    const t = l ? txt(l) : (c.getAttribute('aria-label') || c.getAttribute('placeholder') || '');
    return String(t).replace(/\s*\*\s*$/, '').trim().slice(0, 60);
  }
  // a refused field: the kit marks it (aria-invalid / .err), the orders page shows a .err line beside it
  const sideErr = (c) => { const p = c.parentElement; const e = p ? p.querySelector(':scope > .err:not([hidden])') : null; return e && visible(e) ? e : null; };
  const errOf = (c) => { const f = c.closest('.field'); const e = f ? f.querySelector('.err-msg, .ferr') : null; return txt(e || sideErr(c)); };
  const isBad = (c) => c.getAttribute('aria-invalid') === 'true' || c.classList.contains('err') || !!c.closest('.input.err') || !!sideErr(c);
  const fileName = (c) => /\.[a-z0-9]{2,5}$/i.test(txt(c));
  const isEmpty = (c) => (c.matches('button.select') ? !!c.querySelector('.val.ph') : c.matches('label.upload') ? !fileName(c) : c.matches('[role=checkbox]') ? c.getAttribute('aria-checked') !== 'true' : !String(c.value == null ? '' : c.value).trim());
  const dateish = (c) => !!(c.closest('.pop-anchor') && c.closest('.input') && c.closest('.input').querySelector('.icb'));
  function mainBtn(box) {
    const foot = box.querySelector('.modal-f, .cf') || box;
    const L = [...foot.querySelectorAll('button')].filter((b) => visible(b) && !b.closest('[data-tour-skip]'));
    const live = L.filter((b) => !b.disabled);
    return live.filter((b) => MAIN.test(b.className)).pop() || live.filter((b) => !NOT_MAIN.test(txt(b))).pop() || L.filter((b) => MAIN.test(b.className)).pop() || null;
  }
  const call = (f) => { try { return f ? f() : null; } catch (e) { return null; } };
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  // where a form stands: the field the member is in, else one the save refused, else the first empty one he hasn't passed, else the button
  function formAt(s) {
    const box = s.box ? call(s.box) : topModal(); if (!box || !visible(box)) return null;
    const body = s.box ? box : (box.querySelector('.modal-b, .cb') || box);
    const ctl = [...body.querySelectorAll(s.fields || FIELD)].filter((c) => visible(c) && !c.disabled && !c.readOnly && !c.closest('[data-tour-skip], .modal-f, .modal-h, .cf, .ch'));
    const a = deepActive();
    // the one he is in: a box being typed in stays his; a dropdown or a tick he already picked gives the ring to the next
    const typing = (c) => c.matches('input, textarea');
    const on = ctl.find((c) => (c === a || (c.matches('button.select') && c.getAttribute('aria-expanded') === 'true') || (c.matches('label.upload') && a && a.id && c.htmlFor === a.id))
      && (typing(c) || isEmpty(c) || c.getAttribute('aria-expanded') === 'true') && !run.passed.has(keyOfField(c)));
    // a field the save refused: until he changes it (a popup that keeps its marks until the next save — the money's — moves on with him)
    const vOf = (c) => (c.matches('button.select') ? txt(c.querySelector('.val')) : c.matches('label.upload') ? txt(c) : c.matches('[role=checkbox]') ? String(c.getAttribute('aria-checked')) : String(c.value == null ? '' : c.value));
    const badNow = (c) => { if (!isBad(c)) return false; const k = keyOfField(c); if (!run.badAt.has(k)) run.badAt.set(k, vOf(c)); return run.badAt.get(k) === vOf(c); };
    const bad = ctl.find(badNow);
    const empty = s.only === 'button' ? null : ctl.find((c) => !run.passed.has(keyOfField(c)) && isEmpty(c)); // an edit popup: its button (its fields are filled)
    const field = on || bad || empty || null;
    const primary = (s.primary ? call(s.primary) : null) || mainBtn(box);
    const left = s.only === 'button' ? 0 : ctl.filter((c) => isEmpty(c) && !run.passed.has(keyOfField(c))).length;
    return { box, field, primary, bad: !!(field && badNow(field)), total: ctl.length, left };
  }
  function formLine(f) {
    if (!f) return '';
    if (f.field) {
      const c = f.field; const name = labelOf(c); const q = name ? '«' + name + '»' : 'الخانة دي';
      if (f.bad) { const e = errOf(c); return 'صلّح ' + q + (e ? ' — ' + e : ''); }
      if (c.matches('button.select, select')) return 'اختار ' + q;
      if (c.matches('[role=checkbox]')) return 'علّم ' + (name ? q : 'المربع');
      if (c.matches('label.upload')) return 'ارفع ' + q + ' لو عندك — أو «التالي»';
      if (dateish(c)) return 'اكتب أو اختار ' + q;
      return 'اكتب ' + q;
    }
    return f.primary ? 'اضغط «' + (txt(f.primary) || 'حفظ') + '»' : '';
  }
  const checked = (c) => c.getAttribute('aria-checked') === 'true' || !!c.checked;
  // a field passed with «التالي» stays passed when its popup draws it again (a new element): by its id, else its label
  const keyOfField = (c) => { if (c.id) return c.id; const l = labelOf(c); return l ? 'l:' + l : c; };

  let hole = null; let tip = null; let run = null; let raf = 0;
  function mount() {
    hole = document.createElement('div'); hole.className = 'ibt-hole'; hole.setAttribute('data-tour-hole', '');
    tip = document.createElement('div'); tip.className = 'ibt-tip'; tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite'); tip.setAttribute('aria-label', 'المعلم الذكي — شرح لايف'); tip.setAttribute('data-tour-tip', '');
    document.body.append(hole, tip);
  }
  const kindOf = (s) => (s.form ? 'form' : s.type ? 'type' : s.pick ? 'pick' : s.look ? 'look' : s.end ? 'end' : 'press');
  const resolve = (s) => { let x = null; try { x = s.find ? s.find() : null; } catch (e) { x = null; } if (!x) return null; const el = x.el || x; return visible(el) ? { el, via: !!x.via, label: x.label || '' } : null; };
  // the step's thing now: a form's field / button, a pick's first unticked row (else the first), else its find()
  function thing(s) {
    if (s.form) { const f = formAt(s); run.f = f; const el = f ? f.field || f.primary : null; return el && visible(el) ? { el, via: false, label: '' } : null; }
    if (s.pick) { const L = scopes().flatMap((r) => [...r.querySelectorAll(s.boxes)]).filter(visible); run.picked = L.filter(checked).length; const el = L.find((c) => !checked(c)) || L[0]; return el ? { el, via: false, label: '' } : null; }
    return resolve(s);
  }
  const skipped = (s) => { try { return !!(s.skip && s.skip()); } catch (e) { return false; } };
  // the DOM by hand (no HTML strings — the texts are the guides', but nothing here parses markup)
  const el = (tag, cls, kids, attrs) => { const n = document.createElement(tag); if (cls) n.className = cls; Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    (Array.isArray(kids) ? kids : [kids]).forEach((k) => { if (k == null || k === false) return; n.append(typeof k === 'string' ? document.createTextNode(k) : k); }); return n; };
  const capIcon = () => { const NS = 'http://www.w3.org/2000/svg'; const sv = document.createElementNS(NS, 'svg'); // a graduation cap
    [['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '2'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']].forEach(([k, v]) => sv.setAttribute(k, v));
    CAP_PATHS.forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); sv.append(p); }); return sv; };
  // «التالي» in the card: a box left as it is, a field left empty, the rows ticked
  function nextShown(s) {
    if (run.done) return false;
    if (s.type || s.look) return true;
    if (s.pick) return run.picked > 0 || !!call(s.ready);
    if (s.form) return !!(run.f && run.f.field && !run.f.bad);
    return false;
  }
  function draw() {
    const g = run.g; const n = g.steps.length; const i = run.i; const s = g.steps[i]; const done = run.done;
    const lost = !done && run.lostAt && Date.now() - run.lostAt > LOST_MS;
    const waiting = !done && (run.waitAt > 0 || !!run.saving);
    const hint = done ? '' : waiting ? (s.waitText || 'استنى لحد ما يخلص — وبعدها هنكمّل') : run.via ? (run.viaLabel ? 'اضغط «' + run.viaLabel + '» الأول' : 'اضغط على اللي عليه العلامة الأول')
      : lost ? (s.lost || (s.form ? 'لسه مستني البوب أب يفتح — لو قفلته افتحه تاني وهكمّل معاك.' : 'لسه مش ظاهر قدامي — لو الصفحة بتحمّل استنى ثواني، ولو مش موجود عندك يبقى محتاج صلاحية.'))
        : (s.hint || (s.end ? 'كمّل من هنا — أنا مش هضغط حاجة بدالك' : s.look ? 'غيّر اللي محتاجه هنا بنفسك — وبعدين «التالي»' : s.type ? 'اكتب وبعدين دوس Enter — أو «التالي» لو مش محتاج' : s.pick ? 'علّم اللي عايزه — وبعدين «التالي»' : s.form ? 'إنت اللي بتكتب وتضغط — أنا بس بوريك' : 'اضغط على اللي عليه العلامة'));
    const line = !done && s.form ? formLine(run.f) : !done && s.pick && run.picked ? 'محدد ' + run.picked : '';
    // the last screen (a popup, a page) is the member's to fill: the card gets small and out of its way (mini)
    tip.className = 'ibt-tip' + (done ? ' ibt-done' : '') + (lost ? ' ibt-lost' : '') + (waiting ? ' ibt-wait' : '') + (s.end && !done ? ' ibt-mini' : '');
    const endBtn = el('button', 'ibt-btn ' + (done || s.end ? 'ibt-ok' : 'ibt-end'), done || s.end ? 'تمام' : 'إنهاء الشرح', { type: 'button', 'data-tour-end': '' });
    endBtn.onclick = () => stop(done || !!s.end);
    const backBtn = i > 0 && !done ? el('button', 'ibt-btn', 'رجوع', { type: 'button', 'data-tour-back': '' }) : null; if (backBtn) backBtn.onclick = () => back();
    const nx = nextShown(s); const nextBtn = nx ? el('button', 'ibt-btn ibt-next', s.pick && run.picked ? 'التالي (' + run.picked + ')' : 'التالي', { type: 'button', 'data-tour-next': '' }) : null;
    if (nextBtn) nextBtn.onclick = () => next();
    // replaceChildren writes a null as the text «null» (it was under most steps' text): the parts that are there only
    tip.replaceChildren(...[el('span', 'ibt-arrow'),
      el('div', 'ibt-head', [el('span', 'ibt-av', capIcon()), el('span', 'ibt-who', [el('b', null, 'المعلم الذكي'), el('small', null, g.title)]),
        // the step counter (Safwat 2 Dec — «عيد تصميم البانر … وبالذات تصميم عدد الخطوات»): «خطوة» small, the step's number big, «من N»
        // small — one line, never wrapped; its text stays «خطوة N من M»
        done ? el('span', 'ibt-step ibt-step-done', 'خلصنا ✓', { 'data-tour-step': 'done' })
          : el('span', 'ibt-step', [el('small', null, 'خطوة '), el('b', null, String(i + 1)), el('small', null, ' من ' + n)], { 'data-tour-step': String(i + 1), 'aria-label': 'خطوة ' + (i + 1) + ' من ' + n })]),
      // one progress bar under the head instead of a row of dashes that wrapped into two lines
      el('div', 'ibt-prog', el('i', null, null, { style: 'inline-size:' + Math.round(((done ? n : i + 1) / Math.max(1, n)) * 100) + '%' }),
        { role: 'progressbar', 'aria-label': 'التقدّم في الشرح', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(done ? n : i + 1) }),
      el('div', 'ibt-body', done ? (g.done || 'كده خلصت الخطوات ✓') : s.text, { 'data-tour-text': '' }),
      line ? el('div', 'ibt-now', [el('b', null, 'دلوقتي'), el('span', null, line)], { 'data-tour-now': '' }) : null,
      hint ? el('div', 'ibt-hint', [el('i'), el('span', null, hint)]) : null,
      // the buttons: «التالي» the main one first (on the right), «رجوع» beside it, «إنهاء الشرح» apart at the other end
      el('div', 'ibt-foot', [nextBtn, backBtn, endBtn])].filter(Boolean));
    run.drawn = keyOf(lost, line, nx);
  }
  const keyOf = (lost, line, nx) => (run.done ? 'd' : run.i) + '|' + (run.via ? 'v' : '') + (lost ? 'l' : '') + (run.waitAt || run.saving ? 'w' : '') + '|' + line + '|' + (nx ? 'n' + run.picked : '');
  // the ring around the thing, the card beside it (left of it, else under, above, right); on a phone the card sits at the bottom; a ring
  // inside a popup: the card beside the popup (it never covers its fields), else in a corner
  function place(target) {
    const r = target.getBoundingClientRect(); const pad = 6;
    Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    const W = tip.offsetWidth; const H = tip.offsetHeight; const vw = w.innerWidth; const vh = w.innerHeight; const gap = 16; const m = 12;
    const a = tip.querySelector('.ibt-arrow'); const s = run.g.steps[run.i];
    const cy = (y) => Math.max(m, Math.min(vh - H - m, y)); const cx = (x) => Math.max(m, Math.min(vw - W - m, x));
    if (s && s.end && !run.done) { // the last screen: the card in a corner (the top on a phone), the popup's buttons free
      tip.style.left = m + 'px'; tip.style.top = (vw < 640 ? m : vh - H - m) + 'px'; if (a) a.className = 'ibt-arrow none'; return;
    }
    if (vw < 640) { // a phone: the card at the bottom (or the top when the thing is down there), full width
      const low = r.top + r.height / 2 > vh * 0.55; tip.style.left = m + 'px'; tip.style.top = (low ? m : vh - H - m) + 'px'; if (a) a.className = 'ibt-arrow none'; return;
    }
    const pop = target.closest ? target.closest('.scrim .modal') : null;
    if (pop) {
      const b = pop.getBoundingClientRect(); const y = cy(r.top + r.height / 2 - 30);
      if (b.left - gap - W >= m) { tip.style.left = (b.left - gap - W) + 'px'; tip.style.top = y + 'px'; if (a) a.className = 'ibt-arrow none'; return; }
      if (b.right + gap + W <= vw - m) { tip.style.left = (b.right + gap) + 'px'; tip.style.top = y + 'px'; if (a) a.className = 'ibt-arrow none'; return; }
      tip.style.left = m + 'px'; tip.style.top = (r.top > vh * 0.5 ? m : vh - H - m) + 'px'; if (a) a.className = 'ibt-arrow none'; return;
    }
    const opts = [
      ['side-l', cy(r.top + r.height / 2 - 30), r.left - pad - gap - W, r.left - pad - gap - W >= m && r.width < vw * 0.45],
      ['below', r.bottom + pad + gap, cx(r.left + r.width / 2 - W / 2), r.bottom + pad + gap + H <= vh - m],
      ['above', r.top - pad - gap - H, cx(r.left + r.width / 2 - W / 2), r.top - pad - gap - H >= m],
      ['side-r', cy(r.top + r.height / 2 - 30), r.right + pad + gap, r.right + pad + gap + W <= vw - m]];
    const pref = s && s.prefer;
    const pick = (pref && opts.find((o) => o[0] === pref && o[3])) || opts.find((o) => o[3]) || ['float', vh - H - m, cx(vw / 2 - W / 2), true];
    const [where, top, left] = pick; tip.style.top = top + 'px'; tip.style.left = left + 'px';
    if (!a) return; a.style.cssText = '';
    a.className = 'ibt-arrow ' + (where === 'below' ? 'top' : where === 'above' ? 'bottom' : where === 'float' ? 'none' : 'side');
    if (where === 'below' || where === 'above') a.style.left = Math.max(14, Math.min(W - 28, r.left + r.width / 2 - left - 7)) + 'px';
    else if (where !== 'float') { a.style.top = Math.max(12, Math.min(H - 26, r.top + r.height / 2 - top - 7)) + 'px'; if (where === 'side-l') a.style.right = '-8px'; else a.style.left = '-8px'; }
  }
  // the step is done: the next one, or the end
  function advance() { if (!run) return; if (run.i + 1 < run.g.steps.length) go(run.i + 1); else { run.done = true; run.drawn = ''; } }
  function loop() {
    if (!run) return;
    if (!run.done) { // a step already done (its page open, its tab picked) passes by itself — the last one too (the steps of another case)
      let guard = 0; while (!run.done && skipped(run.g.steps[run.i]) && guard++ < 30) advance();
    }
    const s = run.g.steps[run.i]; const now = Date.now();
    let hit = run.done ? (run.last && visible(run.last) ? { el: run.last, via: false } : null) : thing(s);
    if (!run.done) {
      // a press that waits (the studio's «التالي»): the next once its end is there
      if (run.waitAt && s.wait && call(s.wait)) { run.waitAt = 0; advance(); raf = w.requestAnimationFrame(loop); return; }
      // a box typed in: passed once it holds something new and he left it (or Enter)
      if (s.type && hit) { const v = String(hit.el.value == null ? '' : hit.el.value).trim();
        if (v && v !== run.typed0 && (deepActive() !== hit.el || run.enterAt > run.since)) { advance(); raf = w.requestAnimationFrame(loop); return; } }
      if (s.form) {
        // the popup gone a moment (not the gap while one popup gives way to the next — a confirm, a progress bar)
        if (run.f) { run.sawBox = true; run.goneAt = 0; } else if (run.sawBox && !run.goneAt) run.goneAt = now;
        const gone = !run.f && run.goneAt > 0 && now - run.goneAt > GONE_MS;
        if (s.done ? call(s.done) : (run.pressAt && gone)) { run.pressAt = 0; advance(); raf = w.requestAnimationFrame(loop); return; }
        // its popup closed with no save (its «إلغاء», ×, Esc): back to what opens it, once that is on the screen
        if (gone && !run.pressAt && !s.box && backToShown()) { raf = w.requestAnimationFrame(loop); return; }
      }
    }
    if (hit && !run.done && run.seen !== hit.el) { run.seen = hit.el; bring(hit.el); } // the thing below the fold (a phone's table): brought into view once
    run.saving = !run.done && s.form && run.pressAt > 0 && (!run.f || (!run.f.field && !run.f.primary)); // the save on its way
    if (hit) { run.el = hit.el; run.via = hit.via; run.viaLabel = hit.label; run.lostAt = 0; hole.style.opacity = '1'; }
    else { run.el = null; run.via = false; if (!run.lostAt && !run.saving && !run.waitAt) run.lostAt = now; if (run.saving || run.waitAt) run.lostAt = 0; hole.style.opacity = '0'; }
    const lost = !run.done && run.lostAt && now - run.lostAt > LOST_MS;
    const line = !run.done && s.form ? formLine(run.f) : !run.done && s.pick && run.picked ? 'محدد ' + run.picked : '';
    if (keyOf(lost, line, nextShown(s)) !== run.drawn) draw();
    if (hit) place(hit.el); else placeFloat();
    raf = w.requestAnimationFrame(loop);
  }
  // back to the nearest step before this one whose thing is on the screen (a popup closed by «إلغاء» → its ⋮ or its button)
  function backToShown() {
    for (let j = run.i - 1; j >= 0; j -= 1) { const t = run.g.steps[j]; if (skipped(t) || t.form || t.type || t.pick || t.look) continue; if (resolve(t)) { go(j); return true; } }
    return false;
  }
  // a thing out of the screen is scrolled to the middle the first time it's the one (the member's own scrolling after that is his)
  function bring(target) {
    const r = target.getBoundingClientRect(); if (r.top >= 8 && r.bottom <= w.innerHeight - 8 && r.left >= 0 && r.right <= w.innerWidth) return;
    const calm = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: calm ? 'auto' : 'smooth' }); } catch (e) { /* an old browser */ }
  }
  // nothing to ring: the card alone, in the middle at the bottom
  function placeFloat() { const W = tip.offsetWidth; const H = tip.offsetHeight; tip.style.left = Math.max(12, (w.innerWidth - W) / 2) + 'px'; tip.style.top = Math.max(12, w.innerHeight - H - 16) + 'px'; const a = tip.querySelector('.ibt-arrow'); if (a) a.className = 'ibt-arrow none'; }
  function go(i) {
    if (!run) return; run.i = Math.max(0, Math.min(run.g.steps.length - 1, i)); run.done = false; run.lostAt = 0; run.drawn = ''; run.waitAt = 0; run.pressAt = 0; run.f = null; run.picked = 0;
    run.since = Date.now(); run.passed = new Set(); run.badAt = new Map(); run.sawBox = false; run.goneAt = 0; run.saving = false;
    const s = run.g.steps[run.i]; const x = s.type ? resolve(s) : null; run.typed0 = x ? String(x.el.value == null ? '' : x.el.value).trim() : '';
  }
  function back() { if (!run) return; let i = run.i - 1; while (i > 0 && skipped(run.g.steps[i])) i -= 1; go(i); }
  // «التالي» in the card: a form's field left as it is (the ring to the next), a search left empty, the rows picked
  function next() {
    if (!run || run.done) return; const s = run.g.steps[run.i];
    if (s.form) { const f = run.f; if (f && f.field) { run.passed.add(keyOfField(f.field)); if (deepActive() === f.field && f.field.blur) f.field.blur(); run.drawn = ''; } return; }
    if (s.type || s.pick || s.look) advance();
  }
  // the member's own press on the ringed thing: the step is done, the next one comes (a door — «المزيد», ⋮ — keeps the step)
  // (the composed path: the orders page lives in a shadow root — a press there reaches the document as its host)
  const onEl = (path, t, x) => (x && path.includes(x.el)) || (t.any && path.some((n) => n && n.nodeType === 1 && n.matches && n.matches(t.any)));
  function pressed(i, x) {
    const s = run.g.steps[i]; run.last = x ? x.el : run.el;
    if (s.end) return; // the last screen: the member fills it and presses its own button; «تمام» ends the tour
    if (s.wait) { run.waitAt = Date.now(); run.drawn = ''; return; }
    setTimeout(() => { if (!run || run.i !== i) return; advance(); }, 80);
  }
  function onPress(e) {
    if (!run || run.done) return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (tip && path.includes(tip)) return;
    const i = run.i; const s = run.g.steps[i];
    if (s.form) { // a form: its fields are the loop's; its main button = the save (the step passes when the popup is gone); «إلغاء» / × = no save
      const f = run.f; if (!f) return;
      if (f.primary && path.includes(f.primary)) { run.pressAt = Date.now(); run.last = f.primary; run.badAt = new Map(); return; } // a new round of the page's own checks
      const b = path.find((n) => n && n.nodeType === 1 && n.tagName === 'BUTTON');
      if (b && f.box.contains(b) && (NOT_MAIN.test(txt(b)) || /إغلاق|اقفل/.test(b.getAttribute('aria-label') || ''))) run.pressAt = 0;
      return;
    }
    // the thing ringed — or the one the page drew again for it in the same frame (a chat whose answer just came: the press lands on the new
    // button before the next frame rings it)
    const press = !(s.type || s.pick || s.look); const x = run.el && run.el.isConnected ? { el: run.el, via: run.via } : press ? resolve(s) : null;
    if (press && onEl(path, s, x)) { if (x && x.via && path.includes(x.el)) return; pressed(i, x); return; }
    // the member ran ahead: a later step's thing (a search left as it is and the row's ⋮ pressed) — the tour follows him there
    for (let j = i + 1; j < Math.min(run.g.steps.length, i + 4); j += 1) {
      const t = run.g.steps[j]; if (t.form || t.end) break; if (t.type || t.pick || t.look || skipped(t)) continue;
      const y = resolve(t); if (!onEl(path, t, y)) continue;
      if (y && y.via && path.includes(y.el)) { go(j); return; } // its door: the step itself is next
      go(j); pressed(j, y); return;
    }
  }
  function onKey(e) {
    if (!run) return;
    // an Enter on the step's box — the one it rings, or the box the page drew again for it in the same frame (a search that re-draws its
    // table on each letter: the Enter lands on the new box before the next frame rings it)
    if (e.key === 'Enter') {
      const p = e.composedPath ? e.composedPath() : [e.target]; const s = !run.done ? run.g.steps[run.i] : null; const x = s && s.type ? resolve(s) : null;
      if ((run.el && p.includes(run.el)) || (x && p.includes(x.el))) run.enterAt = Date.now();
    }
    if (e.key === 'Escape') { if (anyPopup()) { run.pressAt = 0; return; } stop(false); }
  }
  function start(id, o) {
    const S = w.IBTourSteps; const g = S && S.get ? S.get(id) : null; if (!g || !g.steps || !g.steps.length) return false;
    // a tour the member has no right to do (the settings are the admin's — phase 5): nothing starts; whoever stepped aside for it comes back
    if (S.may && !S.may(id)) { if (o && o.onEnd) { try { o.onEnd(false); } catch (e) { /* the caller's */ } } return false; }
    stop(false); if (!hole) mount();
    run = { id, g, i: 0, el: null, via: false, done: false, lostAt: 0, drawn: '', o: o || {}, waitAt: 0, pressAt: 0, enterAt: 0, f: null, picked: 0, since: Date.now(), passed: new Set(), badAt: new Map(), typed0: '' };
    go(0);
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
    _test: { now: () => { if (!run) return null; const s = run.g.steps[run.i] || {}; const f = s.form ? run.f : null;
      return { i: run.i, n: run.g.steps.length, kind: kindOf(s), end: !!s.end, done: run.done, via: run.via, found: !!run.el, waiting: run.waitAt > 0 || !!run.saving, last: run.i === run.g.steps.length - 1,
        field: !!(f && f.field), primary: !!(f && !f.field && f.primary), bad: !!(f && f.bad), next: nextShown(s), picked: run.picked, line: s.form ? formLine(f) : '' }; },
    el: () => (run ? run.el : null), next: () => next() } };
})(typeof window !== 'undefined' ? window : globalThis);
