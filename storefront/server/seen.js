// seen.js — عدّ الـ404 في ذاكرة الـWorker (brief-SF-029 §4). الصفحة **مابتستناش** النداء:
// العدّ في Map، والإرسال في `ctx.waitUntil` مع أول زيارة بعد دقيقة، والأرقام تقريبية بقصد.

/** نفس فلتر الدالة (`shop_missing_ok`) ونفس فلتر الفعل `count` — الفحص في التلاتة. */
export function seenPath(raw) {
  let p = String(raw == null ? '' : raw).split('?')[0].trim().slice(0, 200);
  if (!p) return null;
  if (/[^\s]@[^\s]/.test(p)) return null;
  if (/[0-9]{7,}/.test(p)) return null;
  if (/[A-Za-z0-9]{20,}/.test(p)) return null;
  if (/(^|\/)(my-account|checkout|حسابى|حسابي|الدفع)(\/|$)/i.test(p)) return null;
  return p;
}

/**
 * عدّاد في الذاكرة لنسخة الـWorker الواحدة.
 * @param o `{ now, send, minute, most }` — `send(rows)` بينده الفعل `count`.
 * @returns `{ note, size, flush }`.
 */
export function makeSeen(o = {}) {
  const now = typeof o.now === 'function' ? o.now : () => Date.now();
  const minute = Number(o.minute) > 0 ? Number(o.minute) : 60000;
  const most = Number(o.most) > 0 ? Number(o.most) : 2000;
  const counts = new Map();
  let day = '';
  let lastSent = 0;

  /** يوم القاهرة: العدّاد بيبدأ من جديد مع اليوم. */
  const dayOf = () => new Date(now() + 2 * 3600 * 1000).toISOString().slice(0, 10); // Africa/Cairo = UTC+2

  /** كل عنوان مرة واحدة في الذاكرة، والأقل زيارة بيتشال لما نعدّي الحد. */
  function note(raw) {
    const path = seenPath(raw);
    if (!path) return false;
    const today = dayOf();
    if (today !== day) {
      counts.clear();
      day = today;
      lastSent = 0;
    }
    counts.set(path, (counts.get(path) || 0) + 1);
    if (counts.size > most) {
      // الأقل زيارة يخرج الأول: نفس قاعدة `shop_missing_add`
      let low = null;
      for (const [k, n] of counts) if (low == null || n < counts.get(low)) low = k;
      if (low != null) counts.delete(low);
    }
    return true;
  }

  /** الصفوف الجاهزة للإرسال. */
  function rows() {
    return [...counts.entries()].map(([path, n]) => ({ path, n }));
  }

  /**
   * الإرسال: أول زيارة بعد دقيقة، مرة واحدة، ومش بيوقف الرد (`waitUntil`).
   * @param ctx `{ waitUntil }` — أو `null` في الاختبار.
   * @returns عدد الصفوف اللي اتبعتت (0 لو لسه بدري).
   */
  function flush(ctx) {
    const at = now();
    if (!counts.size) return 0;
    if (lastSent && at - lastSent < minute) return 0;
    const batch = rows();
    lastSent = at; // قبل الإرسال: النداء التاني في نفس اللحظة بيشوف الوقت ويرجع صفر
    const job = Promise.resolve()
      .then(() => (o.send ? o.send(batch) : null))
      .catch(() => null);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(job);
    return batch.length;
  }

  return { note, rows, size: () => counts.size, flush };
}
