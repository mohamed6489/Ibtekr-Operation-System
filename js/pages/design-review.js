// «تصميمات العملاء» — the four lists of the review (PLAN section 5, «تصميمات العملاء»; docs/superpowers/plans/2026-12-23-design-editor.md).
//
// The four are the design's own status, and nothing else: a design waiting for us to look at it, one waiting for the customer, one
// approved and on its way to the maker, and one the maker has printed. A row belongs to exactly one of them, so a design can never be
// in two lists at once and never fall out of all four.
//
// The rules the plan fixes: the oldest first in every list, and «متأخر» in red after 24 hours (the review settings' own default). The
// search runs over the four lists at once — an order number, a design number, a customer, a product. «ابدأ المراجعة» opens the waiting
// designs one after another, oldest first, and there is no approving several at once.
//
// Pure on purpose: the page draws it, and a test reads it without a browser.
(function () {
  'use strict';

  // the design's status, the list it puts it in, and the one thing the row can do from there
  const LISTS = [
    { key: 'review', status: 'pending_review', ar: 'مستني المراجعة', en: 'Waiting for review', action: 'راجعه', act: 'review' },
    { key: 'customer', status: 'needs_changes', ar: 'مستني العميل', en: 'Waiting for the customer', action: 'ابعت اللينك تاني', act: 'resend' },
    { key: 'ready', status: 'approved', ar: 'جاهز للطباعة', en: 'Ready to print', action: 'ملف الطباعة', act: 'file' },
    { key: 'printed', status: 'printed', ar: 'اتطبع', en: 'Printed', action: 'افتح الأوردر', act: 'order' },
  ];
  const BY_STATUS = new Map(LISTS.map((l) => [l.status, l]));
  const LATE_AFTER_MIN = 24 * 60;

  const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const str = (v) => (v === null || v === undefined ? '' : String(v));

  /** Which of the four a design is in, or null for one that is still the customer's (draft, in the cart). */
  function listOf(row) {
    const list = BY_STATUS.get(str(row && row.status));
    return list ? list.key : null;
  }

  /** Minutes a design has been waiting in its list, from the moment it got there. */
  function waitedMin(row, now) {
    const at = Date.parse(str(row && (row.status_at || row.updated_at)));
    const t = Date.parse(now);
    if (!Number.isFinite(at) || !Number.isFinite(t)) return null;
    return Math.max(0, Math.round((t - at) / 60000));
  }

  /** Late: the plan's own 24 hours, in every list. The colour says it, and so does the word — never the colour alone. */
  function lateOf(row, now) {
    const m = waitedMin(row, now);
    return m !== null && m >= LATE_AFTER_MIN;
  }

  const sortOldest = (a, b) => {
    const x = Date.parse(str(a.status_at || a.updated_at)) || 0, y = Date.parse(str(b.status_at || b.updated_at)) || 0;
    return x - y || (num(a.no) || 0) - (num(b.no) || 0);
  };

  /** The four lists, each oldest first, each row carrying its own list, how long it waited, and whether it is late. */
  function groups(rows, now) {
    const out = { review: [], customer: [], ready: [], printed: [] };
    for (const row of Array.isArray(rows) ? rows : []) {
      const key = listOf(row);
      if (!key) continue;
      out[key].push({ ...row, list: key, waited: waitedMin(row, now), late: lateOf(row, now) });
    }
    for (const key of Object.keys(out)) out[key].sort(sortOldest);
    return out;
  }

  /** «ابدأ المراجعة»: the waiting designs, oldest first. One decision, then the next — there is no approving several at once. */
  function queue(rows, now) {
    return groups(rows, now).review;
  }

  /** The four lists at once: an order number, a design number, a customer, a product — and only the lists the caller may see. */
  function search(groupsIn, q) {
    const needle = str(q).trim().toLowerCase();
    const out = { review: [], customer: [], ready: [], printed: [] };
    if (!needle) return out;
    // the design's number is written «D-1052» everywhere the team sees it, so that is what they will type
    const hay = (r) => [r.order_no, r.no, 'D-' + str(r.no), r.customer, r.product, r.phone].map(str).join(' ').toLowerCase();
    for (const key of Object.keys(out)) out[key] = (groupsIn[key] || []).filter((r) => hay(r).includes(needle));
    return out;
  }

  /**
   * «ابدأ المراجعة»: a session over the waiting designs, oldest first. One decision, then the next — there is no approving several at
   * once, and the session says what is left so the page can open the next one itself.
   *   startReview(rows, now) → { ids, at, done }
   *   decide(session, id) → the session after that design's decision: the same queue, moved past it
   */
  function startReview(rows, now) {
    const ids = queue(rows, now).map((r) => String(r.id));
    return { ids, at: ids.length ? 0 : -1, done: ids.length === 0, decided: [] };
  }

  /**
   * The next design to look at after a decision on `id`. The session remembers what was decided, so a reviewer who goes back to an
   * older one and decides it still walks forward to the first design nobody has decided yet — nothing is looked at twice, and a
   * decision on a design is never made again in the same session.
   */
  function decide(session, id) {
    const ids = Array.isArray(session && session.ids) ? session.ids.slice() : [];
    const decided = Array.isArray(session && session.decided) ? session.decided.slice() : [];
    if (!ids.length) return { ids, at: -1, done: true, decided };
    decided.push(String(id));
    const from = Math.max(0, ids.indexOf(String(id)));
    let at = -1;
    for (let k = from + 1; k < ids.length; k++) if (!decided.includes(ids[k])) { at = k; break; }
    if (at < 0) for (let k = 0; k < ids.length; k++) if (!decided.includes(ids[k])) { at = k; break; }
    return { ids, at, done: at < 0, decided };
  }

  /** The design the session is on now, or null at its end. */
  function current(session, rows) {
    const id = session && session.at >= 0 ? session.ids[session.at] : null;
    if (!id) return null;
    return (Array.isArray(rows) ? rows : []).find((r) => String(r.id) === id) || null;
  }

  // ---------------------------------------------------------------- the design's six actions
  // The popup's six (PLAN section 5, «بوب أب التصميم»). Which of them a design offers is its status, and each one says what it needs
  // before it can run — a note on the design makes «وافق عليه» ask first, and a channel the settings closed cannot be chosen.
  const ACTIONS = [
    { key: 'approve', ar: 'وافق عليه', statuses: ['pending_review', 'needs_changes'], needs: ['file'] },
    { key: 'askEdit', ar: 'اطلب تعديل', statuses: ['pending_review'], needs: ['message'] },
    { key: 'editMyself', ar: 'عدّله إنت', statuses: ['pending_review', 'needs_changes'], needs: ['channel', 'message'] },
    { key: 'resend', ar: 'ابعت اللينك تاني', statuses: ['needs_changes'], needs: ['link'] },
    { key: 'printAsIs', ar: 'اطبعه زي ما هو', statuses: ['pending_review', 'needs_changes'], needs: [] },
    { key: 'backToReview', ar: 'رجّعه للمراجعة', statuses: ['approved'], needs: ['maker'] },
  ];

  /**
   * The actions this design offers, in the plan's order, each with the questions it must ask before it runs:
   *   confirm  a note is on the design, so «وافق عليه» asks first
   *   message  a reason and a message the customer will read
   *   channel  which way it goes — WhatsApp, email or both — and a channel the settings closed is not offered
   */
  function actionsFor(design, opts) {
    const status = str(design && design.status);
    const notes = Array.isArray(design && design.notes) ? design.notes.length : Number(design && design.notes) || 0;
    const hasEmail = !!str(opts && opts.email).trim();
    const wa = !(opts && opts.whatsapp === false);
    const mail = !(opts && opts.emailChannel === false);
    const out = [];
    for (const a of ACTIONS) {
      if (!a.statuses.includes(status)) continue;
      const ask = [];
      if (a.needs.includes('file')) ask.push('file');
      if (a.needs.includes('message')) ask.push('message');
      if (a.needs.includes('channel')) {
        // the order's own email first, WhatsApp first when there is none, and a closed channel is never offered
        ask.push('channel');
        out.push({ ...a, ask, channels: channelList({ hasEmail, wa, mail }), chosen: hasEmail && mail ? 'email' : 'whatsapp' });
        continue;
      }
      if (a.key === 'approve' && notes > 0) ask.push('confirm');
      out.push({ ...a, ask });
    }
    return out;
  }

  /**
   * §5's popup says «الأوردر والعميل والمبتكر» in words: the three facts, labelled, and «—» for one the row does not carry. The maker is
   * the line's own vendor (the adapter puts it on the row as `maker`), so a design on a multi-maker order names the right one.
   */
  function factsOf(design) {
    const d = design || {};
    const has = (v) => str(v).trim() !== '';
    return [
      { key: 'order', label: 'الأوردر', value: has(d.order_no) ? '#' + str(d.order_no).trim() : '—' },
      { key: 'customer', label: 'العميل', value: has(d.customer) ? str(d.customer).trim() : '—' },
      { key: 'maker', label: 'المبتكر', value: has(d.maker) ? str(d.maker).trim() : '—' },
    ];
  }

  /** Which ways a message can go, and why one of them cannot be chosen. */
  function channelList(o) {
    const out = [];
    out.push({ key: 'whatsapp', ar: 'واتساب', on: !!o.wa, why: o.wa ? '' : 'واتساب مقفول من الإعدادات' });
    out.push({ key: 'email', ar: 'إيميل', on: !!o.mail, why: o.mail ? '' : 'الإيميل مقفول من الإعدادات' });
    out.push({ key: 'both', ar: 'الاتنين', on: !!(o.wa && o.mail), why: o.wa && o.mail ? '' : 'لازم القناتين مفتوحين' });
    return out;
  }

  /** The popup's action row as HTML: the six, in the plan's order, and a channel that cannot be chosen says why under it. */
  function actionsHtml(design, opts) {
    const lang = opts && opts.lang === 'en' ? 'en' : 'ar';
    return actionsFor(design, opts).map((a) => {
      const why = a.channels ? a.channels.filter((c) => !c.on).map((c) => '<span class="why">' + esc(c.why) + '</span>').join('') : '';
      const confirm = a.ask.includes('confirm') ? '<span class="ask">' + esc(lang === 'en' ? 'there is a note: ask first' : 'على التصميم ملاحظة: بيسأل الأول') + '</span>' : '';
      return '<button type="button" class="btn s" data-do="' + esc(a.key) + '" data-design="' + esc(design && design.id) + '">' + esc(a.ar) + '</button>' + confirm + why;
    }).join('');
  }

  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mins = (m) => (m === null ? '' : m < 60 ? m + ' د' : m < 48 * 60 ? Math.floor(m / 60) + ' س' : Math.floor(m / (24 * 60)) + ' يوم');

  /**
   * The lists as HTML. Every row says the design, the order, the customer and the product, how long it has waited, and its one
   * action; a late row says «متأخر» in words as well as in colour, because a colour alone is not something everyone can read.
   */
  function html(groupsIn, opts) {
    const lang = opts && opts.lang === 'en' ? 'en' : 'ar';
    const parts = [];
    for (const list of LISTS) {
      const rows = (groupsIn && groupsIn[list.key]) || [];
      const head = '<div class="dlist-head"><h3>' + esc(lang === 'en' ? list.en : list.ar) + '</h3><span class="count">' + rows.length + '</span></div>';
      if (!rows.length) {
        parts.push('<section class="dlist" data-list="' + list.key + '">' + head + '<p class="empty">' + esc(lang === 'en' ? 'Nothing here' : 'مفيش حاجة هنا') + '</p></section>');
        continue;
      }
      const body = rows.map((r) => {
        const no = 'D-' + (num(r.no) ?? '');
        const late = r.late ? '<span class="late" title="' + esc(lang === 'en' ? 'waiting more than 24 hours' : 'مستني أكتر من ٢٤ ساعة') + '">' + esc(lang === 'en' ? 'late' : 'متأخر') + '</span>' : '';
        return '<tr data-design="' + esc(r.id) + '" data-late="' + (r.late ? '1' : '0') + '">'
          + '<td class="num">' + esc(no) + late + '</td>'
          + '<td>' + esc(r.order_no ? '#' + r.order_no : '') + '</td>'
          + '<td>' + esc(r.customer) + '</td>'
          + '<td>' + esc(r.product) + '</td>'
          + '<td class="wait">' + esc(mins(r.waited)) + '</td>'
          + '<td class="act"><button type="button" class="btn s" data-act="' + esc(list.act) + '" data-design="' + esc(r.id) + '">' + esc(lang === 'en' ? list.action : list.action) + '</button></td>'
          + '</tr>';
      }).join('');
      parts.push('<section class="dlist" data-list="' + list.key + '">' + head + '<table class="tbl"><tbody>' + body + '</tbody></table></section>');
    }
    return parts.join('');
  }

  window.IBDesignReview = { LISTS, LATE_AFTER_MIN, ACTIONS, listOf, waitedMin, lateOf, groups, queue, search, html, startReview, decide, current, actionsFor, channelList, actionsHtml, factsOf };
})();
