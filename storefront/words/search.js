// SF-012 · the search screen's words: the field, the suggestions under it, the empty answer, the title band, the
// count over the cards, and the strip of categories. Everything the data gives (a name, a category, a price) comes
// from the data in the page's language; only the words the screen itself says live here (spec §4).
import { over } from './over.js';
const WORDS = {
  en: {
    fieldPlaceholder: 'Search for products…',
    fieldLabel: 'Products search',
    fieldSubmit: 'Search',
    fieldClear: 'Clear search',
    back: 'Back',
    close: 'Close search',
    recentTitle: 'Recent searches',
    recentClear: 'Clear',
    sugCategories: 'Categories',
    sugProducts: 'Products',
    sugIn: (name) => `in ${name}`,
    sugSku: (code) => `SKU: ${code}`,
    sugAll: (n) => `See all products (${n})`,
    sugStatus: (n) => `Suggestions: ${n}`,
    noneWord: (word) => `No products for “${word}”`,
    noneMeant: (word) => `Did you mean “${word}”?`,
    noneShowing: (word) => `Showing results for “${word}”`,
    noneFiltered: 'No results with these filters',
    noneBest: 'Best sellers',
    noneCategories: 'Categories',
    h1: (word) => `Search results: “${word}”`,
    h1Paged: (word, page) => `Search results: “${word}” – Page ${page}`,
    start: 'Search',
    crumbHome: 'Home',
    crumbShop: 'Shop',
    crumbSearch: (word) => `Search results for “${word}”`,
    crumbPage: (page) => `Page ${page}`,
    stripLabel: 'Shop by category',
    stripPrev: 'Previous',
    stripNext: 'Next',
    countOne: 'Showing the single result',
    countAll: (n) => `Showing all ${n} results`,
    countRange: (from, to, n) => `Showing ${from}–${to} of ${n} results`,
    popularTitle: 'Popular categories',
    club: 'Ibtekr club',
    pageOf: (page, pages) => `Page ${page} of ${pages}`,
  },
  ar: {
    fieldPlaceholder: 'ابحث عن منتجات…',
    fieldLabel: 'بحث في المنتجات',
    fieldSubmit: 'دوّر',
    fieldClear: 'امسح البحث',
    back: 'رجوع',
    close: 'اقفل البحث',
    recentTitle: 'آخر ما بحثت عنه',
    recentClear: 'امسح',
    sugCategories: 'الأقسام',
    sugProducts: 'المنتجات',
    sugIn: (name) => `في ${name}`,
    sugSku: (code) => `كود المنتج: ${code}`,
    sugAll: (n) => `عرض كل المنتجات (${n})`,
    sugStatus: (n) => `الاقتراحات: ${n}`,
    noneWord: (word) => `مالقيناش منتجات لـ «${word}»`,
    noneMeant: (word) => `قصدك «${word}»؟`,
    noneShowing: (word) => `دي نتايج «${word}»`,
    noneFiltered: 'مفيش نتايج بالفلتر ده',
    noneBest: 'الأكثر مبيعًا',
    noneCategories: 'الأقسام',
    h1: (word) => `نتائج البحث: “${word}”`,
    h1Paged: (word, page) => `نتائج البحث: “${word}” – صفحة ${page}`,
    start: 'البحث',
    crumbHome: 'الصفحة الرئيسية',
    crumbShop: 'تسوق',
    crumbSearch: (word) => `نتائج البحث عن “${word}”`,
    crumbPage: (page) => `الصفحة ${page}`,
    stripLabel: 'تسوق حسب القسم',
    stripPrev: 'السابق',
    stripNext: 'التالي',
    countOne: 'عرض النتيجة الوحيدة',
    countAll: (n) => `عرض كل النتائج (${n})`,
    countRange: (from, to, n) => `عرض ${from}–${to} من ${n} نتيجة`,
    popularTitle: 'الأقسام الأشهر',
    club: 'ابتكر كلوب',
    pageOf: (page, pages) => `الصفحة ${page} من ${pages}`,
  },
};

/** The words of the search screen in one language; anything but Arabic is English. */
export const searchWords = (lang) => over('search', lang === 'ar' ? WORDS.ar : WORDS.en, lang);

/** The count line over the cards: one result, every result, or the stretch of them this page shows. */
export function countLine(words, { total = 0, page = 1, per = 24 }) {
  if (total === 1) return words.countOne;
  if (total <= per) return words.countAll(total);
  const from = (page - 1) * per + 1;
  const to = Math.min(page * per, total);
  return words.countRange(from, to, total);
}

/** The band over the results: the word, and the page when it is not the first. */
export function h1Of(words, { word = '', page = 1 }) {
  if (!word) return words.start;
  return page > 1 ? words.h1Paged(word, page) : words.h1(word);
}

/** The title the head says: the word, then the page, then the club's own name. */
export function docTitleOf(words, { word = '', page = 1, pages = 1 }) {
  const club = words.club;
  if (!word) return `${words.start} - ${club}`;
  if (page <= 1) return `${word} - ${club}`;
  return `${word} - ${words.pageOf(page, pages)} - ${club}`;
}
