// The weekly report's message (27 Dec 2026 — package report-01). A «تقرير» rule's row carries everything the report says
// (alerts.meta.items — reportPlan wrote it, filtered by each member's own pages); this file turns it into the text a channel can
// send: the long shape (WhatsApp free text, the e-mail's body) and the short one (an approved template's single variable —
// cs-auto.js paramText flattens every newline and cuts at 1,024). Pure, no I/O, tested from node (tests/functions/weekly-report).
//
// items [{ p: 'العنصر › النوع › الوضع', t, b, e, g }] · n the row's meta.n · from/to the window's days · previous the last two
// reports' ids ({ last, older }) — the marks «من الأسبوع اللي فات» and «رجع».
// Never a phone: the same noPhone guard the engine applies to an order's variables.


export const WA_TEXT_MAX = 3500;   // Meta's own ceiling is 4,096 for a text body; textBody() checks nothing
export const WA_TPL_MAX = 900;     // outboundPlan's cap today, and paramText's flattening
export const LINES_PER_PART = 3;   // three lines a group, then «وكمان N»

// the same guard the engine already applies to an order's variables (notif-engine.js orderExtras): a run
// of 8+ digits that looks like a phone never reaches a message. Latin or Arabic-Indic digits.
// 27 Dec review: the old shape (any run of 8+ digits, spaces and hyphens) ate the dates («2026-12-27» → «») and adjacent order
// numbers («IB-181668 181669» → «IB-»). Egyptian phone shapes only: 010/011/012/015 + 8 digits, with or without +20 / 0020 and
// with the usual spaces or hyphens between the groups.
const PHONE = /(?:\+|00)?20[\s-]?1[0125](?:[\s-]?\d){8}|0?1[0125](?:[\s-]?\d){8}/g;
// security review 27 Dec: Arabic-Indic / Persian digits read as ASCII first, so «٠١٠١٢٣٤٥٦٧٨» is caught like «01012345678»
const asciiDigits = (s) => String(s ?? '').replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
const noPhone = (s) => asciiDigits(s).replace(PHONE, '').replace(/\s+/g, ' ').trim();
const clean = (s, max) => noPhone(String(s ?? '').replace(/[<>]/g, '')).slice(0, max);

const AR_MONTH = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const AR_WEEK = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const at = (day) => Date.parse(String(day) + 'T00:00:00Z');
const dayWord = (day) => { const t = at(day); if (!Number.isFinite(t)) return ''; const d = new Date(t);
  return AR_WEEK[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + AR_MONTH[d.getUTCMonth()]; };
const spanDays = (from, to) => { const a = at(from); const b = at(to); return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) + 1 : 0; };

/** The header's week: «الأسبوع من السبت ٢٠ ديسمبر لـ الجمعة ٢٦ ديسمبر» — and «(١٠ أيام)» when the span is not 7 (§4.5). */
export function weekLabel({ from, to }) {
  const start = dayWord(from); const end = dayWord(to);
  if (!start || !end) return 'التقرير الأسبوعي';
  const days = spanDays(from, to);
  return 'الأسبوع من ' + start + ' لـ ' + end + (days && days !== 7 ? ' (' + days + ' أيام)' : '');
}

/** The groups: one per part label, in the order the parts were read, then by count (most first). */
export function groupItems(items) {
  const by = new Map();
  for (const x of Array.isArray(items) ? items : []) {
    const p = clean(x && x.p, 80) || '—';
    const g = by.get(p) || { label: p, n: 0, rows: [], i: by.size };
    g.n++; if (g.rows.length < 200) g.rows.push(x); by.set(p, g);
  }
  return [...by.values()].sort((a, b) => (b.n - a.n) || (a.i - b.i));
}

/** The item's own line: its title, who it belongs to, and the mark when it was here before (§2.5). */
function lineOf(x, prev) {
  const id = String((x && (x.id || x.e || x.t)) || ''); // the entity itself (0320): a page link is shared by many items
  const mark = prev && prev.last && prev.last.has(id) ? ' (من الأسبوع اللي فات)'
    : prev && prev.older && prev.older.has(id) ? ' (رجع)' : '';
  const who = x && x.g ? ' — ' + clean(x.g, 40) : '';
  const detail = x && x.b ? ' — ' + clean(x.b, 120) : '';
  return '• ' + clean(x && x.t, 120) + who + detail + mark;
}

/** A quiet week (§5): one line, never «كله تمام». `silent` returns '' and the caller sends nothing. */
export const emptyLine = (rule) => (rule && rule.empty === 'silent' ? '' : 'تقرير الأسبوع: مفيش جديد — مفيش حاجة محتاجة منك.');

/** The report, in its two shapes. */
export function reportText({ rule, items, n, from, to, previous }) {
  const list = Array.isArray(items) ? items : [];
  const total = Number(n) || list.length;
  const name = clean(rule && rule.name, 100) || 'التقرير الأسبوعي';
  const head = name + ' · ' + weekLabel({ from, to });
  if (!list.length) {
    const one = emptyLine(rule);
    return { empty: true, long: one, short: one };
  }
  const groups = groupItems(list);
  // ---- the long shape: a header, then each group with up to three of its own lines and «وكمان N».
  // A group that would not fit is not printed at all, and the footer speaks for it — the per-group
  // «وكمان» and the footer never count the same item twice.
  const out = [head, ''];
  let cut = false; let listed = 0;
  for (const g of groups) {
    const block = ['*' + g.label + '* — ' + g.n];
    for (const x of g.rows.slice(0, LINES_PER_PART)) block.push(lineOf(x, previous));
    if (g.n > LINES_PER_PART) block.push('وكمان ' + (g.n - LINES_PER_PART));
    if (out.concat(block).join('\n').length > WA_TEXT_MAX) { cut = true; break; }
    out.push(...block, ''); listed += g.n;
  }
  if (cut) out.push('وكمان ' + (total - listed) + ' — افتح الجرس للتفاصيل.');
  else if (total > list.length) out.push('ظاهر ' + list.length + ' من ' + total + ' — افتح الجرس للباقي.');
  else out.push('افتح الجرس للتفاصيل.');
  const long = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  // ---- the short shape: one paragraph, no newline, ≤ 900 — what a template's single variable can carry
  const parts = groups.slice(0, 6).map((g) => { const w = g.label.split(' › '); return g.n + ' ' + (w.length > 1 ? w[0] + ' › ' + w[w.length - 1] : g.label); });
  let short = head + ': ' + parts.join('، ') + (groups.length > 6 ? '، وغيره' : '') + '. افتح الجرس للتفاصيل.';
  if (short.length > WA_TPL_MAX) short = short.slice(0, WA_TPL_MAX - 1).replace(/[،\s]+\S*$/, '') + '…';
  return { empty: false, long, short: short.replace(/\s+/g, ' ') };
}
