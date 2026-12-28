// The design's row in the order's popup (block 29): each design the order carries — its picture, its number, where it stands — with «افتح
// التصميم» and, once it is approved and its money is in, «نزّل ملف الطباعة». Read-only: nothing of the order changes from here, and an
// order with no design has no row at all.
(function () {
  'use strict';
  const STATE = { pending_review: 'مستني المراجعة', needs_changes: 'مستني العميل', approved: 'جاهز للطباعة', printed: 'اتطبع' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /** rows: design_review_list(p_order); urls: { preview path: signed address } */
  function html(rows, urls) {
    return (Array.isArray(rows) ? rows : []).slice().sort((a, b) => a.no - b.no).map((d) => {
      const url = urls && urls[d.preview], file = ['approved', 'printed'].includes(d.status) && d.paid && (d.files || []).length > 0;
      return `<div class="dship ddes" data-ddes-row="${esc(d.no)}">${url && /^(https:|blob:)/.test(url) ? `<img class="ddes-p" src="${esc(url)}" alt="">` : ''}<span class="dsh-t">التصميم</span><span class="dsh-k"><b>${esc(d.name)}</b></span><span class="dsh-k"><small>رقمه</small><b dir="ltr">D-${esc(d.no)}</b></span><span class="dsh-k"><small>حالته</small><b>${esc(STATE[d.status] || '')}</b></span><span class="dsh-acts"><button type="button" class="btn dsh-go" data-ddes="open" data-id="${esc(d.id)}">افتح التصميم</button>${file ? `<button type="button" class="btn dsh-go" data-ddes="file" data-id="${esc(d.id)}">نزّل ملف الطباعة</button>` : ''}</span></div>`;
    }).join('');
  }
  window.IBDesignOrderRow = { STATE, html };
})();
