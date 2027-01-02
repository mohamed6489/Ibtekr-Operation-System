// product-words.js — SF-025 §4: الكلام المصري لكل كلمة بترجعها `shop_product_check` (الخانة + السبب).
// المفتاح هو نفسه `word` في الرد، والفحص بيرجّع الخانة اللي بتتفتح معاه — فالشاشة مابتخمّنش.
// الاختبار `tests/tools/product-words.test.mjs` بيقارن المفاتيح دي بالكلمات اللي في migration 0488، عشان كلمة جديدة ماتوصلش الشاشة فاضية.
(function () {
  const WORDS = {
    name_missing: { ar: 'المنتج محتاج اسم، بالعربي أو بالإنجليزي', en: 'The product needs a name, in either language' },
    price_missing: { ar: 'مفيش سعر — السعر العادي أو المخفّض', en: 'No price — the regular one or the sale one' },
    picture_missing: { ar: 'مفيش صورة للمنتج', en: 'The product has no picture' },
    category_missing: { ar: 'المنتج مش في أي قسم', en: 'The product is in no category' },
    maker_missing: { ar: 'مفيش مبتكر — المنتج لازم يكون لمبتكر', en: 'No maker — a product belongs to one' },
    sale_not_below: { ar: 'السعر المخفّض لازم يكون أقل من العادي', en: 'The sale price has to be below the regular one' },
    sku_taken: { ar: 'الـ SKU ده على منتج تاني', en: 'That SKU is on another product' },
    choice_no_variation: {
      ar: 'في اختيار من غير تركيبة — اعمل التركيبات أو شيل الاختيار',
      en: 'A choice has no variations — make them or take the choice off',
    },
    variation_no_price: { ar: 'في تركيبة من غير سعر', en: 'A variation has no price' },
    variation_twice: { ar: 'تركيبتين بنفس الاختيارات', en: 'Two variations are the same' },
    option_missing_lang: {
      ar: 'قيمة اختيار ناقصة في لغة من الاتنين',
      en: 'A choice value is missing in one of the two languages',
    },
    no_description: {
      ar: 'مفيش وصف — مش هيمنع النشر بس الوصف بيفرق',
      en: 'No description — it will not stop the publish, but it matters',
    },
    discount_deep: { ar: 'الخصم كبير أوي — راجع السعر', en: 'The discount is very deep — check the price' },
    picture_small: { ar: 'الصورة صغيرة — أقل من 800 بكسل', en: 'The picture is small — under 800 pixels' },
    shipping_class_empty: { ar: 'المنتج وزنه كبير ومفيش كلاس شحن', en: 'A heavy product with no shipping class' },
  };
  /** كلمة السبب في لغة، أو المفتاح نفسه لو الكلمة جديدة وماحدش كتبها. */
  function sayWord(key, lang) {
    const one = WORDS[key];
    return one ? one[lang === 'ar' ? 'ar' : 'en'] : String(key || '');
  }
  window.IBProductWords = { WORDS, sayWord };
})();
