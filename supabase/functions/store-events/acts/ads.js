// store-events · acts/ads.js — أحداث الإعلانات (brief-SF-028 §2): بياخد الصفوف المستحقة ويبعتهم، وبعدين بيسجّل النتيجة.
// كل حاجة جوّه متحقونة: `db` (الأخذ والنتيجة) · `send` (نداء المنصة) · `build` (شكل الرسالة من store-ads.js).

/**
 * يبعت اللي مستحق من أحداث الإعلانات.
 * @param {object} deps `{ db, send, build, site, lang, token }` — `db.takeEvents`, `db.eventOrder`, `db.doneEvent`.
 * @param {object} o `{ most }`.
 * @returns {Promise<{ taken: number, sent: number, failed: number, trial: number }>}
 */
export async function adsAct(deps, o) {
  const most = Math.max(1, Math.min(Number((o && o.most) || 20), 100));
  const rows = (await deps.db.takeEvents(most)) || [];
  const out = { taken: rows.length, sent: 0, failed: 0, trial: 0 };
  for (const row of rows) {
    if (row.state === 'trial') {
      out.trial += 1;
      continue;
    } // تجربة: مفيش نداء خالص
    const book = await deps.db.eventOrder(row.order_id);
    const pixel = book && book.pixels ? book.pixels[row.platform] : '';
    if (!book || !pixel) {
      await deps.db.doneEvent(row.id, 'dropped', 'no_pixel');
      out.failed += 1;
      continue;
    }
    const user = await deps.build.userData({ order: book.order || {}, from: book.from || {} });
    const body = deps.build.payload(row.platform, {
      event_id: row.event_id,
      number: book.number,
      value: book.value,
      currency: 'EGP',
      at: book.at,
      user,
      pixel,
      site: deps.site,
    });
    const answer = await deps.send({
      platform: row.platform,
      url: deps.build.ENDPOINT[row.platform](pixel),
      body,
      token: (deps.token || {})[row.platform] || '',
      // نفس الصف = نفس المفتاح: إعادة الإرسال بعد رد ضايع مابتعدّش الحدث مرتين
      idempotencyKey: 'shop-event-' + row.id,
    });
    if (answer && answer.ok) {
      await deps.db.doneEvent(row.id, 'sent', null);
      out.sent += 1;
    } else {
      await deps.db.doneEvent(row.id, 'failed', (answer && answer.why) || 'failed');
      out.failed += 1;
    }
  }
  return out;
}
