// SF-018 · the order's own states, in the shop's words: what each status is called on the page, and the three steps the
// thanks page says are coming. Brief: brief-SF-018-v1.md §3 (what happens now).
import { over } from './over.js';
const WORDS = {
  en: {
    pending: 'Waiting for the shop',
    processing: 'Being prepared',
    'on-hold': 'On hold',
    completed: 'Delivered',
    shipped: 'On its way',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
    failed: 'Failed',
    steps: [
      { key: 'made', say: 'Your order is recorded', when: 'now' },
      { key: 'packed', say: 'The shop prepares it', when: 'within a day' },
      { key: 'shipped', say: 'It arrives at your address', when: 'in 2 to 5 days' },
    ],
  },
  ar: {
    pending: 'مستني المحل',
    processing: 'بيتجهّز',
    'on-hold': 'معلّق',
    completed: 'اتسلّم',
    shipped: 'في الطريق',
    delivered: 'اتسلّم',
    cancelled: 'اتلغى',
    refunded: 'اترد',
    failed: 'فشل',
    steps: [
      { key: 'made', say: 'طلبك اتسجل', when: 'دلوقتي' },
      { key: 'packed', say: 'المحل بيجهّز الطلب', when: 'في خلال يوم' },
      { key: 'shipped', say: 'بيوصل على عنوانك', when: 'في 2 لـ 5 أيام' },
    ],
  },
};

/** The order's states and steps in one language, English when the language is neither. */
export const statusWords = (lang) => over('status', WORDS[lang === 'ar' ? 'ar' : 'en'], lang);
