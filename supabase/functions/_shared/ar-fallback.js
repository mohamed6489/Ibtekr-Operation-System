/* «الرد الآلي» — الموديل الاحتياطي (صفوت، 30 ديسمبر 2026: «الحالات اللي مفيش كلمة مسكتها → موديل fallback»).
 *
 * المحرّك قواعد وكلمات بس: اللي الكلمات مامسكتوش بيروح لموظف (`not_understood`). هنا الحالة الوحيدة اللي الموديل بيتنادى
 * فيها: رسالة مفيهاش كلمة مسكت صف، والمفتاح شغّال للجمهور ده. الموديل **مايقراش بيانات** ومايقولش رقم ولا وعد — لسانه
 * مصري قصير، وأي شك أو أي حاجة فيها فلوس أو شكوى = `ESCALATE`، والرسالة ترجع للفريق زي ما كانت.
 *
 * الصافي هنا: بناء الطلب، تنضيف الرد ورفضه، وحدود النّداء (كام مرة في اليوم من المحادثة). النداء نفسه في `askerOf` —
 * المزوّد والموديل من إعدادات «الذكاء الاصطناعي» (`ai`)، والمفتاح من أسرار الدالة. مافيش مزوّد ولا موديل مكتوب في الكود.
 * بيتجرّب في `tests/functions/ar-fallback.test.mjs` (النداء نفسه مش بيتنادى في الاختبار).
 */

import { hasAddress, maskLite } from './ar-learn.js'; // تليفون أو إيميل أو لينك = •••، زي أي كلام عميل بيروح لموديل

/** أقصى مدة للنداء — بعدها الحالة ترجع للفريق. */
export const WAIT_MS = 15000;
/** أقصى عدد نداءات في اليوم من محادثة واحدة. */
export const MAX_PER_DAY = 2;
/** أقصى طول لكلام الشخص اللي بيتحط في الطلب (حرف) — الباقي بيتقص. */
export const MAX_INPUT = 600;
/** أقصى طول للرد اللي بيتبعت (حرف). */
export const MAX_ANSWER = 400;
/** الكلمة اللي الموديل بيرد بيها لما الحالة مش ليه. */
export const ESCALATE = 'ESCALATE';

const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export const SYSTEM = [
  'انت مساعد خدمة عملاء «ابتكر» على واتساب (سوق شغل هاند ميد مصري). بترد على رسالة العميل اللي الكلمات الجاهزة مامسكتهاش.',
  'اكتب سطرين بالكتير، مصري بسيط ومهذب، من غير ترحيب طويل.',
  'ممنوع تمامًا: أي رقم أو سعر أو نسبة أو ميعاد أو مدة، أي وعد أو التزام، أي لينك غير ibtekr.club، أي كلام عن فلوس أو استرجاع أو شكوى أو خصم، وأي حاجة مش متأكد منها.',
  'لو الرسالة فيها أي حاجة من دول، أو مش فاهمها، أو مش عارف الإجابة من غير رقم: اكتب كلمة واحدة بس: ESCALATE',
].join('\n');

/** طلب الموديل: الجمهور + كلام الشخص (منقّى ومقصوص) — من غير اسم ولا رقم تليفون ولا عنوان. */
export function promptOf({ aud, text }) {
  const t = maskLite(text).slice(0, MAX_INPUT);
  const who = aud === 'makers' ? 'مبتكر' : aud === 'team' ? 'عضو من الفريق' : 'عميل';
  return 'المرسل: ' + who + '\nرسالته: ' + t;
}

const MONEY_OR_COMPLAINT = /فلوس|استرجاع|استرداد|مرتجع|شكو|اشتكي|زعلان|مضايق|مش راضي|تعويض|خصم|refund|complain|money back|dispute/i;
/** ميعاد أو مدة: ممنوعين في لسان الموديل (المواعيد من البيانات ولا من الفريق). */
const WHEN = /بكرة|بكرا|النهارده|النهاردة|غدا|غدًا|بعد (?:كام )?(?:يوم|ساعه|ساعة|اسبوع)|خلال (?:كام )?(?:يوم|ساعه|ساعة|اسبوع)|في نفس اليوم|during|tomorrow|today/i;

/**
 * الرد اللي ينفع يتبعت، ولا `null` (وترجع الحالة للفريق).
 * بيترفض: فاضي، `ESCALATE`، أي رقم، أي لينك مش ibtekr.club، أي كلام فلوس أو شكوى، أي ماركداون، أو أطول من الحد.
 */
export function cleanAnswer(raw) {
  let t = str(raw).trim();
  if (!t) return null;
  t = t.replace(/^```[\s\S]*?```$/g, '').replace(/^["'«»\s]+|["'«»\s]+$/g, '').trim();
  if (!t || t.toUpperCase().includes(ESCALATE)) return null;
  if (/[0-9٠-٩]/.test(t)) return null;
  if (MONEY_OR_COMPLAINT.test(t)) return null;
  if (WHEN.test(t)) return null;
  const links = t.match(/https?:\/\/\S+/g) || [];
  if (links.some((u) => !/^https?:\/\/(www\.)?ibtekr\.club(\/|$)/i.test(u))) return null;
  if (/[*_#`>]/.test(t)) return null;
  if (t.length > MAX_ANSWER) return null;
  return t;
}

/** ينفع نسأل؟ — المفتاح شغّال للجمهور، وفيه مزوّد ومفتاح، ولسه تحت حد اليوم. */
export function mayAsk({ live, used, ai }) {
  if (!live) return false;
  if (Number(used) >= MAX_PER_DAY) return false;
  const a = isObj(ai) ? ai : {};
  return str(a.provider) !== '' && str(a.model) !== '' && a.key === true;
}

/** النداء: Claude Messages API بالموديل اللي في الإعدادات. أي فشل = `null` (الحالة ترجع للفريق، مفيش رد بيتبعت غلط). */
export function askerOf({ env, ai, fetch: f }) {
  const a = isObj(ai) ? ai : {};
  const key = str(env && env.ANTHROPIC_API_KEY).trim();
  const model = str(a.model).trim();
  const call = f || (typeof fetch === 'function' ? fetch : null);
  if (str(a.provider) !== 'claude' || !key || !model || !call) return async () => null;
  return async ({ aud, text }) => {
    if (hasAddress(text)) return null; // رسالة فيها عنوان = الفريق، عمرها ما تروح لموديل
    try {
      const r = await call('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: AbortSignal.timeout(WAIT_MS),
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 300, system: SYSTEM, messages: [{ role: 'user', content: promptOf({ aud, text }) }] }),
      });
      if (!r || !r.ok) return null;
      const j = await r.json();
      const parts = Array.isArray(j && j.content) ? j.content : [];
      const line = parts.filter((b) => isObj(b) && b.type === 'text').map((b) => str(b.text)).join(' ').trim();
      return cleanAnswer(line);
    } catch (_e) { return null; }
  };
}
