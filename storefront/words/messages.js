// SF-019 · the words the shop's own answers turn into: what the login screen says when the function refuses a code, and
// the one line it says when the site's line is down. Nothing here is a sentence the server wrote.
import { over } from './over.js';
const WORDS = {
  en: {
    code_wrong: 'That code is not right. Check it and try again',
    code_old: 'That code is finished. Ask for a new one',
    human: 'One more check: message us and we will send you a code',
    ask_us: 'Message us and we will send you a code',
    down: 'Signing in is paused right now',
    too_many: 'One moment, then try again',
    failed: 'Something went wrong on our side. Try again',
  },
  ar: {
    code_wrong: 'الكود مش صح. راجعه وجرب تاني',
    code_old: 'الكود ده خلص. اطلب واحد جديد',
    human: 'تأكيد أخير: كلمنا وإحنا نبعتلك كود',
    ask_us: 'كلمنا وإحنا نبعتلك كود',
    down: 'الدخول واقف دلوقتي',
    too_many: 'استنى لحظة وجرب تاني',
    failed: 'حصلت مشكلة عندنا. جرب تاني',
  },
};

/** The word for one of the shop's answers, in one language; an answer we do not know says `failed`. */
export const messageWords = (lang) => over('messages', WORDS[lang === 'ar' ? 'ar' : 'en'], lang);
