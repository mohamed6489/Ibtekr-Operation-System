// SF-021 · «تخيّل»'s own words on the new site: the page's title, the line under it, and what a reader without a script
// is told. Everything inside the page is the old page's words, drawn by its own code in the shadow root.
// Brief: brief-SF-021-v1.md §2.
const WORDS = {
  en: {
    title: 'Imagine with Ibtekr',
    intro: 'A room, a design, a price. Draw it, see it, and order it — printed and delivered.',
    noScript: 'This page needs JavaScript to draw the room.',
    loading: 'Getting the room ready…',
  },
  ar: {
    title: 'تخيّل مع ابتكر',
    intro: 'أوضة، تصميم، وسعر. ارسمها، شوفها، واطلبها — مطبوعة وبتوصلك.',
    noScript: 'الصفحة دي محتاجة JavaScript علشان ترسم الأوضة.',
    loading: 'بنجهّز الأوضة…',
  },
};

/** The words of the page in one language, English when the language is neither. */
export function imagineWords(lang) {
  return WORDS[lang === 'ar' ? 'ar' : 'en'];
}
