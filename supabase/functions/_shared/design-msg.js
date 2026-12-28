// P8: the customer's own message about his design — the words, in one place, so the page, the engine and the function say the same thing.
//
// The plan's row (§9): «رسايل العميل: رسالة العميل بتطلع من رقم العملاء على محادثته، والإيميل من Resend (customerSend وaccountMail).
// رسايل التصميم بتعدّي على نفس الطريق». So the message is plain text (WhatsApp's own body) and the same text is the e-mail's body; the
// link is the only thing in it that matters — it opens that one design and nothing else. No price, no address, no other design's number.
//
// Pure: no I/O. The function makes the link (design_link_new) and the sender sends; tests read this without a network.
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export const DESIGN_MSG_KINDS = ['approve', 'edit'];
export const DESIGN_MSG_DAYS_DEF = 7;
export const DESIGN_MSG_DAYS_MAX = 60;

/** The subject of the e-mail (the WhatsApp message has no subject) */
export const designSubject = (no) => 'تصميمك D-' + clean(String(no ?? ''), 12) + ' جاهز';

/**
 * The customer's message. kind 'approve': we edited his design and he approves that edit; kind 'edit': his own design is ready to look at.
 * The link is the approve link (that one design, those days) — a message without a link is a message that says nothing, so it is refused
 * here rather than sent empty.
 */
export function designText({ kind = 'approve', no, customer = '', link = '', days = DESIGN_MSG_DAYS_DEF }) {
  const k = DESIGN_MSG_KINDS.includes(String(kind)) ? String(kind) : 'approve';
  const n = clean(String(no ?? ''), 12);
  const name = clean(String(customer ?? ''), 60);
  const url = String(link ?? '').trim();
  const d = Number.isFinite(Number(days)) && Number(days) >= 1 && Number(days) <= DESIGN_MSG_DAYS_MAX ? Math.floor(Number(days)) : DESIGN_MSG_DAYS_DEF;
  if (!/^https?:\/\//.test(url)) return { ok: false, reason: 'link' };
  if (!/^\d{1,12}$/.test(n)) return { ok: false, reason: 'design' };
  const hi = name ? 'أهلًا ' + name : 'أهلًا';
  const head = k === 'approve' ? 'عدّلنا تصميمك D-' + n + ' زي ما طلبت، وبنستنى موافقتك.' : 'تصميمك D-' + n + ' جاهز — شوفه ووافق عليه.';
  const unit = d === 1 ? 'يوم واحد' : d === 2 ? 'يومين' : d + ' أيام';
  const text = hi + '\n' + head + '\n' + url + '\nاللينك شغّال ' + unit + '، وبيفتح تصميمك ده بس.';
  return { ok: true, text, subject: designSubject(n) };
}
