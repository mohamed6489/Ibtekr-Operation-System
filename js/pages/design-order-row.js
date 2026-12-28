// «التصميم» row in the order's popup (P7, block 29): which designs this order carries, what each one is waiting for, and the way to it.
//
// The design's own life is the review's business; here the row says only what the order's line is: its number, the list it is in, and
// whether it is late. A design that is approved has its print file made; one that is printed has gone to the maker. The row is read-only
// — nothing about a design is changed from the order — so the popup stays what it is: the order's own page.
//
// Pure: the block draws it, and a test reads it without the app.
(function () {
  'use strict';

  const STATUS = {
    draft: { ar: 'مسودة عند العميل', en: 'Draft with the customer', tone: 'mut' },
    in_cart: { ar: 'في السلة', en: 'In the cart', tone: 'mut' },
    pending_review: { ar: 'مستني المراجعة', en: 'Waiting for review', tone: 'warn' },
    needs_changes: { ar: 'مستني العميل', en: 'Waiting for the customer', tone: 'warn' },
    approved: { ar: 'جاهز للطباعة', en: 'Ready to print', tone: 'ok' },
    printed: { ar: 'اتطبع', en: 'Printed', tone: 'ok' },
  };
  const LATE_AFTER_MIN = 24 * 60;

  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const str = (v) => (v === null || v === undefined ? '' : String(v));
  const esc = (s) => str(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** One design as the order's row says it: its number, the list it is in, and whether it has waited more than a day. */
  function of(design, now) {
    const d = design && typeof design === 'object' ? design : {};
    const s = STATUS[str(d.status)] || { ar: str(d.status), en: str(d.status), tone: 'mut' };
    const at = Date.parse(str(d.status_at || d.updated_at));
    const t = Date.parse(now);
    const waited = Number.isFinite(at) && Number.isFinite(t) ? Math.max(0, Math.round((t - at) / 60000)) : null;
    return {
      id: str(d.id), no: 'D-' + (num(d.no) ?? ''), status: str(d.status),
      word: s.ar, wordEn: s.en, tone: s.tone,
      late: waited !== null && waited >= LATE_AFTER_MIN && ['pending_review', 'needs_changes'].includes(str(d.status)),
      waited,
    };
  }

  /** The designs of one order, in the order the lines are in. */
  function list(designs, now) {
    return (Array.isArray(designs) ? designs : []).map((d) => of(d, now)).sort((a, b) => (num(a.no.slice(2)) || 0) - (num(b.no.slice(2)) || 0));
  }

  /**
   * The row as HTML, in the block's own class names: a chip per design, its word, and «افتح التصميم» — and nothing at all for an order
   * with no designs, so an ordinary order's popup is exactly what it was.
   */
  function html(designs, opts) {
    const rows = list(designs, (opts && opts.now) || new Date().toISOString());
    if (!rows.length) return '';
    const chips = rows.map((r) => '<span class="dpill dsn' + (r.tone === 'ok' ? ' st' : r.tone === 'warn' ? ' warn' : ' mut') + '" data-design="' + esc(r.id) + '">'
      + esc(r.no) + ' · ' + esc(r.word) + (r.late ? ' <b class="dsn-late" title="مستني أكتر من ٢٤ ساعة">متأخر</b>' : '') + '</span>').join('');
    const buttons = rows.map((r) => '<button type="button" class="btn dsh-go" data-dreview="' + esc(r.id) + '">افتح التصميم ' + esc(r.no) + '</button>').join('');
    return '<div class="dsn-row" data-dsn-row><span class="dsn-t">التصميم</span><span class="dsn-chips">' + chips + '</span><span class="dsn-acts">' + buttons + '</span></div>';
  }

  /** The row's own rules: the popup is a shadow tree, so they go in with it and touch nothing else. */
  const CSS = '.dsn-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;border:1px solid var(--bd-sub);border-radius:8px;'
    + 'background:var(--bg-layout);padding:8px 12px;margin:10px 0}.dsn-t{font-weight:600}.dsn-chips{display:flex;gap:8px;flex-wrap:wrap}'
    + '.dsn-acts{display:flex;gap:8px;flex-wrap:wrap;margin-inline-start:auto}'
    + '.dsn-late{color:var(--err-text);background:var(--err-bg);border-radius:6px;padding:0 6px;font-size:11px;font-weight:600}';

  window.IBDesignOrderRow = { STATUS, LATE_AFTER_MIN, CSS, of, list, html };
})();
