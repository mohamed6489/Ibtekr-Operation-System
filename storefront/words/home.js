// What the home says around its blocks: the name of the page for a machine reader, the months an article's day is
// written with, and the one word the bar at the foot of the page needs.
import { over } from './over.js';
const AR = (lang) => lang === 'ar';
const said = (lang, en, ar) => (AR(lang) ? ar : en);

const MONTHS = {
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
};

/** The home's own words, in the page's language. */
export const homeWords = (lang) =>
  over('home', {
    skip: said(lang, 'Skip to the page', 'روح للصفحة'),
    day: (iso) => {
      const [, month, day] = String(iso).split('-');
      return `${Number(day)} ${MONTHS[lang][Number(month) - 1]}`;
    },
  }, lang);
