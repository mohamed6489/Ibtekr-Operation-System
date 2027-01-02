// What the shop says around a page: the three answers that are not a page of the catalogue (not built yet, not there,
// not able to open), and the one word a page's own breadcrumb needs. Every line here is shown to a visitor.
import { over } from './over.js';
const AR = (lang) => lang === 'ar';
const said = (lang, en, ar) => (AR(lang) ? ar : en);

/** The words of the shop around a page, in the page's language. */
export const shellWords = (lang) =>
  over('shell', {
    club: said(lang, 'Ibtekr club', 'ابتكر كلوب'),
    home: said(lang, 'Home', 'الرئيسية'),
    copied: said(lang, 'Copied', 'اتنسخ'),
    cart: said(lang, 'The cart', 'السلة'),
    waiting: {
      title: said(lang, 'Ibtekr club', 'ابتكر كلوب'),
      description: '',
      fallback: said(lang, 'Ibtekr club', 'ابتكر كلوب'),
    },
    missing: {
      title: said(lang, 'Page Not Found - Ibtekr club', 'الصفحة مش موجودة - ابتكر كلوب'),
      heading: said(lang, 'This is somewhat embarrassing, isn’t it?', 'الصفحة اللي بتدور عليها مش موجودة'),
    },
    busy: {
      title: said(lang, 'One moment - Ibtekr club', 'ثانية ونرجع - ابتكر كلوب'),
      heading: said(lang, 'The shop could not open this page just now', 'الموقع مش قادر يجيب الصفحة دلوقتي'),
    },
  }, lang);
