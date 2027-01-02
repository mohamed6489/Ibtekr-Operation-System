// SF-036 · «تتبع أوردر»'s words: the number, the phone, and the three things the page may say back — the state, when it
// comes, and where the parcel is. Nothing of the person is here: the answer carries no name, no address, no price.
// Brief: brief-SF-036-v1.md §3.
import { over } from './over.js';
const WORDS = {
  en: {
    title: 'Follow an order',
    intro: 'The order number and the phone you ordered with. The state and when it comes.',
    number: 'The order number',
    numberHint: 'With IB- or without',
    phone: 'The phone you ordered with',
    phoneHint: 'The one on the order',
    send: 'Find my order',
    sending: 'Looking…',
    status: 'State',
    eta: 'When it comes',
    etaSoon: 'In {days} days',
    ship: 'The parcel',
    shipGo: 'Open the parcel’s page',
    none: 'No order with that number and phone.',
    noneWhy: 'Check the number and the phone, or message us.',
    again: 'Look for another order',
    signIn: 'Sign in to your account',
    signInWhy: 'Your orders and your addresses are there.',
    noScript: 'This page needs JavaScript.',
    failed: 'That did not work. Try again.',
    missingNumber: 'Write the order number first',
    missingPhone: 'Write the phone first',
  },
  ar: {
    title: 'تتبع أوردر',
    intro: 'رقم الأوردر والتليفون اللي طلبت بيه. الحالة وإمتى بيوصل.',
    number: 'رقم الأوردر',
    numberHint: 'بـ IB- أو من غيره',
    phone: 'التليفون اللي طلبت بيه',
    phoneHint: 'اللي على الأوردر',
    send: 'شوف الأوردر',
    sending: 'بندور…',
    status: 'الحالة',
    eta: 'إمتى بيوصل',
    etaSoon: 'في {days} يوم',
    ship: 'الشحنة',
    shipGo: 'افتح صفحة الشحنة',
    none: 'مفيش أوردر بالرقم والتليفون دول.',
    noneWhy: 'اتأكد من الرقم والتليفون، أو كلمنا.',
    again: 'دوّر على أوردر تاني',
    signIn: 'ادخل على حسابك',
    signInWhy: 'أوردراتك وعناوينك هناك.',
    noScript: 'الصفحة دي محتاجة JavaScript.',
    failed: 'ماحصلش. جرّب تاني.',
    missingNumber: 'اكتب رقم الأوردر الأول',
    missingPhone: 'اكتب التليفون الأول',
  },
};

/** The tracking screen's words in one language, English when the language is neither. */
export const trackWords = (lang) => over('track', WORDS[lang === 'ar' ? 'ar' : 'en'], lang);
