// What a product's card says, in the page's language: its button, its price, how a discount is written, and the two
// words a row of cards needs.
import { over } from './over.js';
const AR = (lang) => lang === 'ar';
const said = (lang, en, ar) => (AR(lang) ? ar : en);

/** The words of a card, in the page's language. */
export const cardWords = (lang) =>
  over('card', {
    add: said(lang, 'Add to cart', 'أضف إلى السلة'),
    choose: said(lang, 'Select options', 'حدد الاختيارات'),
    custom: said(lang, 'Customize', 'خصّصها'),
    out: said(lang, 'Out of stock', 'خلص'),
    from: said(lang, 'From', 'من'),
    currency: 'EGP',
    was: said(lang, 'was', 'كان'),
    off: said(lang, 'off', 'خصم'),
    seeAll: said(lang, 'See all', 'شوف الكل'),
    wish: said(lang, 'Add to the wishlist', 'أضف للمفضلة'),
    cart: said(lang, 'The cart', 'السلة'),
    added: said(lang, 'Added to the cart', 'اتضاف للسلة'),
    kept: said(lang, 'Kept in the wishlist', 'اتحفظ في المفضلة'),
    lists: said(lang, 'The lists of this section', 'قوايم القسم ده'),
    next: said(lang, 'The next ones', 'اللي بعده'),
    back: said(lang, 'The ones before', 'اللي فات'),
  }, lang);
