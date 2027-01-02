// فورم الصفحة (SF-030): خاناته من `form-kinds.js` — نفس الملف اللي السيرفر بيفحص بيه — والتوكن بيتحط
// وقت الرد (`server/form-stamp.js`)، لأن اللي بيسكّه لازم يكون السيرفر مش السكربت.
// مفيش JavaScript؟ الزائر بيلاقي واتساب وإيميل الموقع مكان الفورم (`sf_site.contact`).
import { esc } from '../escape.js';
import { onAttr } from './on.js';
import '../../lib/form-kinds.js';

const K = () => globalThis.IBFormKinds;

/** خانة واحدة بالشكل اللي نوعها بيطلبه. */
function fieldHtml(f, lang) {
  const id = 'f-' + esc(f.key);
  const name = esc(f.key);
  const need = f.need ? ' required' : '';
  const label = `<label class="sf-f-label" for="${id}">${esc(f.label)}</label>`;
  if (f.t === 'message') {
    return `<p class="sf-f">${label}<textarea class="sf-f-in" id="${id}" name="${name}" rows="4"${need}></textarea></p>`;
  }
  if (f.t === 'choice') {
    const opts = (f.choices || []).map((c) => `<option value="${esc(c.v)}">${esc(c.label)}</option>`).join('');
    return `<p class="sf-f">${label}<select class="sf-f-in" id="${id}" name="${name}"${need}>${opts}</select></p>`;
  }
  if (f.t === 'checks') {
    const boxes = (f.choices || []).map((c, i) =>
      `<label class="sf-f-check"><input type="checkbox" name="${name}" value="${esc(c.v)}" id="${id}-${i}"> ${
        esc(c.label)
      }</label>`
    ).join('');
    return `<fieldset class="sf-f sf-f-set"><legend class="sf-f-label">${esc(f.label)}</legend>${boxes}</fieldset>`;
  }
  const type = f.t === 'email' ? 'email' : f.t === 'phone' ? 'tel' : f.t === 'link' ? 'url' : 'text';
  const inputmode = f.t === 'phone' ? ' inputmode="tel"' : '';
  const hold = f.hold ? ` placeholder="${esc(f.hold)}"` : '';
  return `<p class="sf-f">${label}<input class="sf-f-in" id="${id}" name="${name}" type="${
    esc(type)
  }"${inputmode}${hold}${need}></p>`;
}

/** الفورم: نوعه من البلوك، وخاناته من `form-kinds.js`، والتوكن والفخ للرد. */
export const form = (block, ctx) => {
  // البلوكات بتاخد اللغة كنص؛ وسياق كائن لو جه من مكان تاني
  const lang = (typeof ctx === 'string' ? ctx : (ctx && ctx.lang)) === 'ar' ? 'ar' : 'en';
  // الشكل القديم (خانات مكتوبة في البلوك) لسه بيتقري: صفحة قديمة مابنكسرهاش
  const old = block.form || {};
  if (!block.kind && Array.isArray(old.fields) && old.fields.length) {
    const fields = old.fields.filter((one) => one && one.name);
    const titleHtml = old.title ? `<h2 class="sf-h2">${esc(old.title)}</h2>` : '';
    const buttonHtml = old.button ? `<button class="sf-btn" type="submit">${esc(old.button)}</button>` : '';
    return `<section class="sf-form" data-sf-block="form"${
      onAttr(block)
    }><div class="sf-wrap">${titleHtml}<form class="sf-form-in" method="post" action="${esc(old.to || '')}">
${
      fields.map((f) =>
        `<p class="sf-f"><label class="sf-f-label" for="f-${esc(f.name)}">${
          esc(f.label || '')
        }</label><input class="sf-f-in" id="f-${esc(f.name)}" name="${esc(f.name)}" type="text"></p>`
      ).join('')
    }
<p class="sf-f">${buttonHtml}</p></form></div></section>`;
  }
  // نوع البلوك `form`، ونوع الفورم جواه: `form: 'contact'` — الاتنين مش حاجة واحدة
  const kinds = K();
  const name = typeof block.form === 'string' ? block.form : String(block.of || '');
  const f = kinds && kinds.kind(name);
  if (!f) return '';
  const list = kinds.fields(name, lang);
  const title = esc(block.title || f[lang] || name);
  const button = esc(block.button || (lang === 'ar' ? 'ابعت' : 'Send'));
  // جهة الاتصال من الموقع (`sf_site.contact`) — الصفحة بتحطها على `globalThis` قبل الرسم
  const contact = (typeof ctx === 'object' && ctx && ctx.contact) || globalThis.IBSiteContact || {};
  const wa = contact.whatsapp ? `https://wa.me/${esc(String(contact.whatsapp).replace(/[^0-9]/g, ''))}` : '';
  const mail = contact.mail ? `mailto:${esc(contact.mail)}` : '';
  const noscript = `<noscript class="sf-f-noscript">${
    lang === 'ar' ? 'الفورم محتاج JavaScript. تقدر تكلمنا على' : 'This form needs JavaScript. Reach us on'
  } ${wa ? `<a href="${wa}">WhatsApp</a>` : ''}${wa && mail ? ' · ' : ''}${
    mail ? `<a href="${mail}">${esc(contact.mail)}</a>` : ''
  }</noscript>`;
  return `<section class="sf-form" data-sf-block="form" data-form-kind="${esc(name)}"${
    onAttr(block)
  }><div class="sf-wrap">
<h2 class="sf-h2">${title}</h2>
<form class="sf-form-in" method="post" action="/api/form" data-form-lang="${lang}">
${list.map((one) => fieldHtml(one, lang)).join('')}
<p class="sf-f sf-f-trap"><label class="sf-f-label" for="f-web">${
    lang === 'ar' ? 'سيبها فاضية' : 'Leave this empty'
  }</label><input class="sf-f-in" id="f-web" name="f-web" type="text" tabindex="-1" autocomplete="off"></p>
<input type="hidden" name="f-token" data-form-token value="">
<input type="hidden" name="f-name" value="${esc(name)}">
<p class="sf-f"><button class="sf-btn" type="submit">${button}</button></p></form>${noscript}</div></section>`;
};
