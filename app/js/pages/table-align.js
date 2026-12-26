// IBTableAlign — where a table's text and numbers sit in their cells (Safwat 26 Dec — docs/superpowers/plans/2026-12-23-ui-rhythm.md,
// decision 8: «تمام» on «الكلام من يمين الخانة، والفلوس والأعداد على شمالها، والحالات والأيقونات في النص»).
// Each column of every table on the computer gets one alignment, its head too:
// · `data-al="t"` — words (names, products, notes): from the cell's start (the right), so they all begin on one line;
// · `data-al="n"` — amounts and counts: at the cell's end (the left) in same-width digits, units under units;
// · nothing — statuses, chips, icons, short dates and codes: centred, as before.
// It only reads the cells and sets an attribute; nothing is saved. The phone's and tablet's tables are cards (app.css ≤1023), and the
// CSS that reads `data-al` is for 1024 and up only. A table that wants none of it carries `data-no-al`.
(function () {
  'use strict';
  const UNIT = '(?:ج\\.?\\s?م|جنيه|EGP|\\$|%|٪|ق|قطعة|قطع|يوم|أيام|ساعة|ساعات|دقيقة|دقايق|x|×)';
  const NUM = new RegExp('^[+\\-−]?\\s*' + UNIT + '?\\s*[\\d٠-٩]+(?:[\\d٠-٩,،٬.٫\\s]*[\\d٠-٩])?\\s*' + UNIT + '?$');
  const EMPTY = /^[\s—–\-·.]*$/;
  const LETTER = /[A-Za-z\u0600-\u06FF]/;
  const CHIP = '.tag, .chip, .badge, .pill, .st, .status, [class*="tone-"], .dl-chip';
  const SKIP = 'input[type=checkbox], [role=checkbox], .check, [aria-haspopup="menu"]';

  const DIGIT = /[\d٠-٩]/;
  const STATE_HEAD = /حال[ةه]|status|التأخير|الأولوية/i;
  // one column's kind from its head and its cells' texts — pure (tests/domain/table-align.test.mjs)
  // · numbers: every cell with a digit is an amount / count, and they are most of the column (a «—» or «متوقف» beside them is ignored);
  // · words: cells with letters, as names are — distinct mostly, or long / several words, or a person's picture beside them; a column
  //   that repeats a few short words (سنوي · شهري) is a category and stays centred, as statuses do (a «الحالة» head always does).
  function kindOf(cells, head) {
    const seen = cells.filter((c) => c && !c.skip && !EMPTY.test(c.text || ''));
    if (!seen.length) return '';
    if (seen.filter((c) => c.chip).length * 2 >= seen.length) return '';
    const digits = seen.filter((c) => DIGIT.test(c.text));
    const nums = digits.filter((c) => NUM.test(c.text.trim()));
    if (nums.length && nums.length === digits.length && nums.length * 2 >= seen.length) return 'n';
    if (head && STATE_HEAD.test(head)) return '';
    const code = (t) => DIGIT.test(t) && !/\s/.test(t) && t.length <= 16; // IB-181668, SKU — a code, centred
    const words = seen.filter((c) => LETTER.test(c.text) && !code(c.text.trim()));
    if (words.length * 2 < seen.length) return '';
    const long = words.filter((c) => c.person || c.text.trim().length > 12 || /\s/.test(c.text.trim())).length;
    const distinct = new Set(words.map((c) => c.text.trim())).size;
    if (long * 10 >= words.length * 3 || words.some((c) => c.person) || (words.length > 1 && distinct * 10 >= words.length * 7)) return 't';
    return '';
  }

  const squash = (s) => (s || '').replace(/\s+/g, '');
  // a chip cell: everything it says is inside its chips (a status, a tag, a delay chip)
  const chipOf = (c) => {
    const list = c.querySelectorAll(CHIP); if (!list.length) return false;
    return [...list].map((x) => squash(x.textContent)).join('') === squash(c.textContent);
  };
  const cellOf = (c) => ({
    text: (c.textContent || '').replace(/\s+/g, ' ').trim(),
    chip: chipOf(c),
    skip: !!c.querySelector(SKIP) || c.classList.contains('act-col') || c.classList.contains('sel-col'),
    person: !!c.querySelector('.mlink, .prod, .who-cell, .person, img, .av'),
  });

  function align(t) {
    if (!t.isConnected || t.hasAttribute('data-no-al') || t.closest('[data-no-al]')) return;
    const hr = (t.tHead && t.tHead.rows[0]) || null;
    const rows = [];
    for (const b of t.tBodies) for (const r of b.rows) rows.push(r);
    const n = hr ? hr.cells.length : (rows[0] ? rows[0].cells.length : 0);
    if (n < 2) return;
    const full = rows.filter((r) => r.cells.length === n).slice(0, 60);
    if (!full.length) return;
    for (let i = 0; i < n; i += 1) {
      const head = hr && hr.cells[i];
      if (head && (head.classList.contains('act-col') || head.classList.contains('sel-col') || head.querySelector(SKIP))) continue;
      const k = kindOf(full.map((r) => cellOf(r.cells[i])), head ? head.textContent.trim() : '');
      const set = (c) => { if (!c) return; if (k) { if (c.getAttribute('data-al') !== k) c.setAttribute('data-al', k); } else if (c.hasAttribute('data-al')) c.removeAttribute('data-al'); };
      set(head);
      for (const r of rows) if (r.cells.length === n) set(r.cells[i]);
      if (t.tFoot) for (const r of t.tFoot.rows) if (r.cells.length === n) set(r.cells[i]);
    }
  }

  const pending = new Set(); let frame = 0;
  function flush() { frame = 0; const list = [...pending]; pending.clear(); list.forEach(align); }
  function queue(t) { pending.add(t); if (!frame) frame = (window.requestAnimationFrame || ((f) => setTimeout(f, 16)))(flush); }
  const mo = typeof MutationObserver === 'function' ? new MutationObserver((recs) => {
    for (const r of recs) {
      if (r.target && r.target.nodeType === 1 && r.type === 'attributes') continue;
      for (const nd of r.addedNodes) {
        if (nd.nodeType !== 1) { const t = nd.parentElement && nd.parentElement.closest('table'); if (t) queue(t); continue; }
        if (nd.tagName === 'TABLE') queue(nd);
        else {
          if (nd.firstElementChild) nd.querySelectorAll('table').forEach(queue);
          const t = nd.closest('table'); if (t) queue(t);
        }
      }
    }
  }) : null;
  function start() {
    if (mo && document.body) mo.observe(document.body, { childList: true, subtree: true });
    document.querySelectorAll('table').forEach(queue);
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  const api = { kindOf, align, refresh: () => document.querySelectorAll('table').forEach(queue) };
  if (typeof window !== 'undefined') window.IBTableAlign = api;
})();
