// SF-020 · the words the fields say themselves: the star's meaning for a screen reader, the count under a text, the
// photo picker, and the sentence the price line starts with. A field's own name, note and options come from the data in
// the page's language; only what the screen says on its own lives here (brief §2).
import { over } from './over.js';
const WORDS = {
  en: {
    required: 'required',
    optional: 'optional',
    lettersLeft: (n) => (n === 1 ? '1 letter left' : `${n} letters left`),
    lettersOver: (n) => (n === 1 ? '1 letter too many' : `${n} letters too many`),
    sizeBoth: 'Fill both numbers, or leave both empty',
    photosTitle: 'Your photos',
    photosPick: 'Choose photos',
    photosHint: 'JPG, PNG or WebP, up to 15 MB each, 1 to 5 photos',
    photosEmpty: 'No photos yet',
    photosSmall: 'This one may come out unclear: its shorter side is under 800 pixels',
    photosFailed: 'This photo did not upload',
    photosRetry: 'Try again',
    photosCancel: 'Cancel',
    photosRemove: 'Remove',
    photosCount: (n, most) => `${n} of ${most}`,
    priceLine: (said, total) => `${said} = ${total}`,
    metre: 'm',
    missing: 'This answer is needed',
  },
  ar: {
    required: 'مطلوب',
    optional: 'اختياري',
    lettersLeft: (n) => (n === 1 ? 'فاضل حرف واحد' : `فاضل ${n} حرف`),
    lettersOver: (n) => (n === 1 ? 'حرف زيادة' : `${n} حرف زيادة`),
    sizeBoth: 'اكتب الرقمين مع بعض، أو سيبهم فاضيين',
    photosTitle: 'صورك',
    photosPick: 'اختار الصور',
    photosHint: 'JPG أو PNG أو WebP، لحد 15 ميجا للصورة، من 1 لـ 5 صور',
    photosEmpty: 'مفيش صور لسه',
    photosSmall: 'دي ممكن تطلع مش واضحة: ضلعها الأقصر أقل من 800 بكسل',
    photosFailed: 'الصورة دي ماطلعتش',
    photosRetry: 'جرّب تاني',
    photosCancel: 'إلغاء',
    photosRemove: 'شيل',
    photosCount: (n, most) => `${n} من ${most}`,
    priceLine: (said, total) => `${said} = ${total}`,
    metre: 'm',
    missing: 'الإجابة دي مطلوبة',
  },
};

/** The words of the fields in one language; anything but Arabic reads English. */
export const fieldsWords = (lang) => over('fields', WORDS[lang === 'ar' ? 'ar' : 'en'], lang);
