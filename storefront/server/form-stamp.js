// سكّ الفورم وقت الرد: الـ Worker هو اللي بيولّد `t` و`nonce` والتوقيع، لأن اللي بيقيس الزمن لازم يكون
// السيرفر (SF-030). البلوك بيرسم الخانة فاضية، وده بيحط فيها التوكن قبل ما الصفحة تطلع.
import '../lib/form-token.js';

const TOKEN_INPUT = /<input type="hidden" name="f-token" data-form-token value="">/g;

/** التوكن كنص واحد: `t|nonce|sig` — الدالة بتفكّه وبتتحقق منه. */
export const tokenText = (t) => `${t.t}|${t.nonce}|${t.sig}`;

/**
 * بيدوّر على خانة التوكن في HTML الصفحة ويحط فيها توكن مسكوك للمسار ده.
 * @returns نفس الـ HTML، أو زي ما هو لو الصفحة مافيهاش فورم أو السر مش موجود.
 */
export async function stampForms(html, parts) {
  const secret = parts && parts.secret;
  if (!html || html.indexOf('data-form-token') < 0 || !secret) return html;
  const token = await globalThis.IBFormToken.mint(secret, {
    path: (parts && parts.path) || '',
    now: parts && parts.now,
  });
  return html.replace(TOKEN_INPUT, `<input type="hidden" name="f-token" data-form-token value="${tokenText(token)}">`);
}
