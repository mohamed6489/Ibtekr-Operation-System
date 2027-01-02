/* «الرد الآلي» — نطاق التشغيل (صفوت، 30 ديسمبر 2026): المفتاح بيتشغّل على «الترحيب» و«الاستفسار» بس.
 *
 * كلامه: «يتشغّل، بس الأول على الترحيب والاستفسار بس. مفيش رد آلي على شكوى، ولا على حاجة فيها فلوس، ولا على أوردر متأخر —
 * دي تفضل بشر». الصف في `ar_items` بيقول نوعه (`kind`)، وبيعمل إيه بعد الرد (`after.act`)، ورايح لمين (`team`). اللي هنا
 * هو الحكم: الصف ده ينفع يرد لوحده، ولا الرسالة تتساب للفريق؟
 *
 * صافي: مفيش قاعدة بيانات ولا شبكة — بيتنادى من `ar-run.ts` قبل أي إرسال، وبيتجرّب لوحده في
 * `tests/functions/ar-live-scope.test.mjs`.
 */

/** أغراض معناها فلوس: سؤال عن قيمة أو دفع أو رصيد. */
export const MONEY_D = Object.freeze(['value', 'pay', 'balance']);

/** أغراض معناها شكوى أو رجوع: مشكلة، مرتجع، إلغاء. */
export const COMPLAINT_D = Object.freeze(['problem', 'return', 'cancel']);

/** عناصر كلها فلوس. */
export const MONEY_EL = Object.freeze(['accounts']);

/** كلام في الفلوس نفسها: خصم، تفاوض، شحن مجاني، إجمالي أوردر — حتى لو الصف بيرد على سعر من الكتالوج. */
export const MONEY_TALK = /خصم|تخفيض|خصملي|خصمو|ارخص|أرخص|نزل السعر|ينزل السعر|شحن مجاني|مجانا|مجانًا|ببلاش|فري شيبينج|اجمالي|إجمالي|الحساب كله|كام الكل|discount|cheaper|free shipping|negotiate|bargain/i;

/** الصفوف اللي بتقول سعر من الكتالوج: استفسار عن المنتج (تفاصيله وسعره) — معلومة، مش تعامل مالي. */
export const CATALOG_PRICE = Object.freeze(['details']);

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const obj = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : null);

/**
 * حكم الصف الواحد: `{ ok, why }`.
 *
 * - `request` — طلب (`kind: 'req'`): بيتأكد ويتعمل، مش رد.
 * - `human` — الصف نفسه بيقول «بعد الرد: بشري» (`after.act = 'human'`).
 * - `team` — الصف رايح لفريق معيّن (`team` مش فاضي).
 * - `money` — غرضه فلوس أو عنصره حسابات.
 * - `complaint` — غرضه مشكلة أو مرتجع أو إلغاء.
 * - `late` — الأوردر متأخر فعلًا (`state.ctx.delay === 'late'` من قراية `ar-answer.js`).
 * - `no_item` — مفيش صف (سطر تحويل أو منيو): مش رد أصلًا.
 */
export function scopeOf(item, state, text) {
  const it = obj(item);
  if (!it) return { ok: false, why: 'no_item' };
  if (str(it.kind) === 'req') return { ok: false, why: 'request' };
  const after = obj(it.after) || {};
  if (str(after.act) === 'human') return { ok: false, why: 'human' };
  if (str(it.team).trim()) return { ok: false, why: 'team' };
  const d = str(it.d).trim();
  if (MONEY_EL.includes(str(it.el))) return { ok: false, why: 'money' };
  if (MONEY_D.includes(d)) return { ok: false, why: 'money' };
  // سعر المنتج من الكتالوج معلومة (صفوت 30 Dec) — بس أي كلام في خصم أو تفاوض أو شحن مجاني أو إجمالي أوردر = بشر
  if (str(text).trim() && MONEY_TALK.test(str(text))) return { ok: false, why: 'money' };
  if (COMPLAINT_D.includes(d)) return { ok: false, why: 'complaint' };
  const st = obj(state) || {};
  const ctx = obj(st.ctx) || {};
  if (str(ctx.delay) === 'late') return { ok: false, why: 'late' };
  return { ok: true, why: 'ok' };
}

/** سطر واحد بيقول للشخص إن حد من الفريق هو اللي هيرد — بيتقال مرة، والمحادثة بتتحوّل. */
export const ACK = Object.freeze([
  'وصلتنا رسالتك 🙏 الفريق هيراجعها ويرد عليك هنا. ولو عندك سؤال تاني اكتبه.',
  'We got your message 🙏 the team will review it and reply here. If you have another question, type it.',
]);
