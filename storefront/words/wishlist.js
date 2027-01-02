// The wishlist's words: what it says when it is empty, what a heart does, and the line for a product that is no
// longer there.
import { over } from './over.js';
const WORDS = {
  en: {
    title: 'Wishlist',
    empty: 'Nothing saved yet',
    emptyWords: 'Press the heart on anything you like and it waits for you here.',
    noScript: 'The wishlist is kept on your device, so it needs JavaScript.',
    gone: 'This product is no longer available',
    back: 'Put it back',
    saved: 'Saved',
    removed: 'Removed',
  },
  ar: {
    title: 'المفضلة',
    empty: 'مفيش حاجة محفوظة لسه',
    emptyWords: 'دوس على القلب على أي حاجة عجبتك، وهتستناك هنا.',
    noScript: 'المفضلة محفوظة على جهازك، ومحتاجة JavaScript.',
    gone: 'المنتج ده مابقاش متاح',
    back: 'رجّعه',
    saved: 'اتحفظ',
    removed: 'اتشال',
  },
};

/** The wishlist's words in one language; anything but Arabic is English. */
export const wishWords = (lang) => over('wishlist', lang === 'ar' ? WORDS.ar : WORDS.en, lang);
