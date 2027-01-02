// كلام شاشة الكلمات (SF-040 §2) بالعربي والإنجليزي — كل جملة في مكان واحد، والشاشة مابتكتبش نص بنفسها.
// زي `product-words.js` في SF-025: الاختبار بيقارن المفاتيح باللي الشاشة بتستعمله، عشان جملة جديدة ماتوصلش فاضية.
export const TERM_WORDS = {
  title: { ar: 'الكلمات', en: 'Words' },
  col_word: { ar: 'الكلمة', en: 'Word' },
  col_tax: { ar: 'الخاصية', en: 'Property' },
  col_color: { ar: 'اللون', en: 'Colour' },
  col_uses: { ar: 'عدد المنتجات', en: 'Products' },
  no_ar: { ar: 'مالهاش عربي', en: 'No Arabic' },
  similar: { ar: 'شبه بعض', en: 'Looks the same' },
  filter_all: { ar: 'كل الخصايص', en: 'All attributes' },
  search: { ar: 'دوّر على كلمة', en: 'Search a word' },
  empty: { ar: 'مفيش كلمات هنا لسه', en: 'No words here yet' },
  merge: { ar: 'خلّيهم واحدة', en: 'Make them one' },
  merge_blocked: { ar: 'فيه منتج عليه تركيبات — ظبّطه الأول', en: 'A product with variations uses it — fix it first' },
  saved: { ar: 'اتحفظت', en: 'Saved' },
  need_both: { ar: 'الكلمة الجديدة لازم بالعربي والإنجليزي', en: 'A new word needs both Arabic and English' },
};

/** اسم الخاصية اللي الكلمة بتتبعها — `pa_color` مالهاش اسم عند العربي غير «اللون»، والمجهولة بتقول نفسها. */
export const TAX_WORDS = {
  pa_color: { ar: 'اللون', en: 'Colour' },
  pa_size: { ar: 'المقاس', en: 'Size' },
  pa_style: { ar: 'الستايل', en: 'Style' },
};
export function taxLabel(taxonomy, lang) {
  const one = TAX_WORDS[String(taxonomy || '')];
  return one ? one[lang === 'ar' ? 'ar' : 'en'] : String(taxonomy || '');
}

/** الجملة في لغة — أو المفتاح نفسه لو الجملة مش مكتوبة (عشان تبان، ماتختفيش). */
export function sayTerm(key, lang) {
  const one = TERM_WORDS[key];
  return one ? one[lang === 'ar' ? 'ar' : 'en'] : String(key || '');
}
