// The words of a page that the site itself says: the way home, and nothing else yet — every other word of a page
// comes from the page's own blocks, as the old site wrote them.
import { over } from './over.js';
const WORDS = {
  en: { home: 'Home' },
  ar: { home: 'الرئيسية' },
};

/** The words of a page in one language. */
export const pageWords = (lang) => over('page', WORDS[lang === 'ar' ? 'ar' : 'en'], lang);
