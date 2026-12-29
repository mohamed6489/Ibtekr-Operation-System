// P8: the customer's own message about his design — the words, in one place, so the page, the engine and the function say the same thing.
//
// The plan's row (§9): «رسايل العميل: رسالة العميل بتطلع من رقم العملاء على محادثته، والإيميل من Resend (customerSend وaccountMail).
// رسايل التصميم بتعدّي على نفس الطريق». So the message is plain text (WhatsApp's own body) and the same text is the e-mail's body; the
// link is the only thing in it that matters — it opens that one design and nothing else. No price, no address, no other design's number.
//
// Pure: no I/O. The function makes the link (design_link_new) and the sender sends; tests read this without a network.
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');

export const DESIGN_MSG_KINDS = ['approve', 'edit', 'done', 'ok', 'printed'];
export const DESIGN_MSG_DAYS_DEF = 7;
export const DESIGN_MSG_DAYS_MAX = 60;
const daysWord = (d) => (d === 1 ? 'يوم واحد' : d === 2 ? 'يومين' : d <= 10 ? d + ' أيام' : d + ' يوم');

/** The subject of the e-mail (the WhatsApp message has no subject) */
export const designSubject = (kind) => (kind === 'ok' ? 'تصميمك اتراجع ودخل الطباعة' : kind === 'printed' ? 'منتجك اتطبع' : kind === 'edit' ? 'محتاجين تعديل بسيط في تصميمك' : kind === 'done' ? 'تصميمك اتعدّل' : 'تصميمك اتعدّل ومستني موافقتك');

/**
 * The customer's message, the prototype's own words. `note` is the team's: what we need (edit), or what we changed (approve / done).
 *   edit     his own design opens and he changes it
 *   approve  we edited it and he agrees before it prints — both carry the link, and a link that is not one is refused here
 *   ok       it was approved and it is printed now   printed  the maker printed it — both on the settings' own switch, nothing to press
 *   done     we edited it and it prints as it is (the settings do not ask him): no link, nothing to press
 */
export function designText({ kind = 'approve', again = false, no, customer = '', product = '', note = '', link = '', days = DESIGN_MSG_DAYS_DEF }) {
  const k = DESIGN_MSG_KINDS.includes(String(kind)) ? String(kind) : 'approve';
  const n = clean(String(no ?? ''), 12), name = clean(String(customer ?? ''), 60), what = clean(String(note ?? ''), 300), p = clean(String(product ?? ''), 90);
  const url = String(link ?? '').trim();
  const d = Number.isFinite(Number(days)) && Number(days) >= 1 && Number(days) <= DESIGN_MSG_DAYS_MAX ? Math.floor(Number(days)) : DESIGN_MSG_DAYS_DEF;
  if (['ok', 'printed'].includes(k)) {
    if (!/^\d{1,12}$/.test(n)) return { ok: false, reason: 'design' };
    return { ok: true, subject: designSubject(k), text: (name ? 'أهلًا يا ' + name + '، ' : 'أهلًا، ') + (k === 'ok' ? 'تصميمك ' + (p ? '«' + p + '» ' : '') + '(D-' + n + ') اتراجع ودخل الطباعة.' : 'منتجك ' + (p ? '«' + p + '» ' : '') + '(D-' + n + ') اتطبع وبيتجهّز للشحن.') };
  }
  if (k !== 'done' && !/^https?:\/\//.test(url)) return { ok: false, reason: 'link' };
  if (!/^\d{1,12}$/.test(n)) return { ok: false, reason: 'design' };
  const its = (p ? '«' + p + '» ' : '') + '(D-' + n + ')';
  const lines = [(name ? 'أهلًا يا ' + name : 'أهلًا') + (k === 'edit' ? '، بخصوص تصميمك ' + its + ':' : '، عدّلنا تصميمك ' + its + ' عشان يطلع مظبوط' + (what ? ':' : '.')), what];
  if (k === 'edit') lines.push('افتح تصميمك وعدّله من هنا:', url);
  if (k === 'approve') lines.push('شوف الشكل الجديد ووافق عليه عشان نبدأ الطباعة:', url);
  if (k === 'done') lines.push('ده الشكل اللي هيتطبع.');
  else lines.push('اللينك شغّال ' + daysWord(d) + '، وبيفتح تصميمك ده بس.');
  if (again) lines.unshift('بنفكّرك: لسه مستنيين ردك عشان نبدأ الطباعة.');
  return { ok: true, text: lines.filter(Boolean).join('\n'), subject: designSubject(k) };
}
