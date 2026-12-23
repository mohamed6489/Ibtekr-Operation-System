// Every word on the page, in both languages (tests/functions/design-page.test.mjs: the same keys in each).
export const TEXT = {
  ar: {
    title: 'اعمل تصميمك', wait: 'لحظة واحدة…',
    first: 'دي صفحة تجربة. الزرار بيعمل تصميم تجريبي مكان اللي العميل هيصمّمه بنفسه.',
    make: 'اعمل تصميم تجريبي', making: 'بنعمل التصميم…',
    ready: 'تصميمك محفوظ', readyText: 'السعر والدفع من الموقع زي أي منتج.',
    cart: 'أضف للسلة', adding: 'بنضيفه للسلة…', again: 'ابدأ تصميم جديد', back: 'ارجع للمنتج', shop: 'روح للموقع',
    price: (n) => `${n} جنيه`,
    ordered: 'التصميم ده اتطلب', orderedText: 'التصميم اللي اتطلب مابيتغيّرش. ابدأ تصميم جديد لو عايز تطلب تاني.',
    choose: 'اختار من صفحة المنتج الأول', chooseText: 'المنتج ده ليه مقاسات أو ألوان. ارجع لصفحته واختار، وبعدها دوس «ابدأ التصميم».',
    none: 'المنتج ده مابيتصممش', noneText: 'افتح المنتج من الموقع ودوس «ابدأ التصميم».',
    off: 'التصميم لسه مااتفتحش', offText: 'الصفحة دي لسه بتتجهّز. ارجع للموقع دلوقتي.',
    failed: 'الاتصال وقف. اتأكد من النت ودوس الزرار تاني.', reload: 'جرّب تاني', lost: 'مقدرناش نفتح تصميمك', lostText: 'اتأكد من النت وجرّب تاني. التصميم محفوظ.',
  },
  en: {
    title: 'Design it yourself', wait: 'One moment…',
    first: 'This is a test page. The button makes a test design in place of the one a customer will make.',
    make: 'Make a test design', making: 'Making the design…',
    ready: 'Your design is saved', readyText: 'The price and the payment come from the store, like any product.',
    cart: 'Add to cart', adding: 'Adding to cart…', again: 'Start a new design', back: 'Back to the product', shop: 'Go to the store',
    price: (n) => `EGP ${n}`,
    ordered: 'This design is ordered', orderedText: 'An ordered design cannot change. Start a new one to order again.',
    choose: 'Choose the options first', chooseText: 'This product comes in sizes or colours. Go back to its page, choose, then press “Start designing”.',
    none: 'This product is not for designing', noneText: 'Open the product on the store and press “Start designing”.',
    off: 'Designing is not open yet', offText: 'This page is still being prepared. Please go back to the store.',
    failed: 'The connection stopped. Check your internet and press the button again.', reload: 'Try again', lost: 'We could not open your design', lostText: 'Check your internet and try again. Your design is saved.',
  },
};
