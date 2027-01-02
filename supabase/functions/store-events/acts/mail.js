// store-events · acts/mail.js — اللي بياخد الصفوف ويبعتهم (brief-SF-027 §3).
// كل حاجة جوّه متحقونة: `db` (نداءات الكتاب) · `send` (mail-send.js) · `build` (store-mail.js) · `now`.
// مفيش شبكة ولا وقت هنا، فالتست بيمسك الترتيب والنتيجة.

/**
 * يبعت اللي مستحق في الطابور.
 * @param {object} deps `{ db, send, build, site, words, lang }` — `db.take`, `db.order`, `db.done`.
 * @param {object} o `{ what, most }`.
 * @returns {Promise<{ taken: number, sent: number, failed: number, trial: number, dropped: number }>}
 */
export async function mailAct(deps, o) {
  const what = (o && o.what) === 'ad' ? 'ad' : 'mail';
  const most = Math.max(1, Math.min(Number((o && o.most) || 20), 100));
  const rows = (await deps.db.take(what, most)) || [];
  const out = { taken: rows.length, sent: 0, failed: 0, trial: 0, dropped: 0 };
  for (const row of rows) {
    if (row.state === 'trial') {
      out.trial += 1;
      continue;
    } // تجربة: مفيش نداء خالص
    const book = await deps.db.order(row.order_id); // shop_mail_book: العنوان واللغة والمفتاح والأوردر
    if (!book || !book.email) { // مفيش إيميل للزبون = مفيش رسالة، والصف بيتقفل بسبب مفهوم
      await deps.db.done(row.id, 'dropped', 'no_email');
      out.dropped += 1;
      continue;
    }
    const lang = book.lang === 'en' ? 'en' : 'ar';
    // `order` اللي `build` بيقراه: الأوردر من `shop_order_view` + اللي برّه (الرقم، الاسم الأول، المفتاح، الميعاد)
    const order = Object.assign({}, book.order || {}, {
      number: book.number,
      first: book.first,
      key: book.key,
      eta: (book.order || {}).eta,
    });
    // الحالة اتغيّرت بعد ما الصف اتكتب؟ (الخمس دقايق عشان ده بالظبط)
    if (row.kind !== 'placed' && book.mail_kind !== row.kind) {
      await deps.db.done(row.id, 'dropped', 'changed');
      out.dropped += 1;
      continue;
    }
    // الكلام من مستند «إيميلات الأوردر»: كل نوع ليه كلامه ومفتاحه. مفتاح مقفول = مفيش إيميل، والصف بيتقفل بسبب مفهوم
    const words = deps.wordsFor ? deps.wordsFor(row.kind, lang) : deps.words;
    if (words && words.on === false) {
      await deps.db.done(row.id, 'dropped', 'off');
      out.dropped += 1;
      continue;
    }
    const mail = deps.build({
      kind: row.kind,
      order,
      words: words ? { [lang]: words } : deps.words,
      site: deps.site,
      lang,
    });
    const answer = await deps.send({
      key: deps.resendKey,
      from: deps.from,
      to: book.email,
      replyTo: deps.replyTo,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
      idempotencyKey: 'shop-mail-' + row.id, // نفس الصف = نفس المفتاح: الرد الضاع مش إيميل تاني
    });
    if (answer && answer.ok) {
      await deps.db.done(row.id, 'sent', null);
      out.sent += 1;
    } else {
      await deps.db.done(row.id, 'failed', (answer && answer.why) || 'failed');
      out.failed += 1;
    }
  }
  return out;
}
