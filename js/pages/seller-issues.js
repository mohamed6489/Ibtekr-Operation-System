// «البائع الذكي» task 4 (docs/superpowers/plans/2026-12-26-smart-seller.md): the catalogue's problems Instinct found while writing the
// products' lines (seller-name-issues.md in his batch, 26 Dec) — a report for the team to review by hand, never an edit. Each section keeps
// his words; an item names the products (ids) and, where he quoted it, what the store said then (`was` — the name, the size or the price),
// so the page compares it with the mirror now and says whether it changed since. Plus the checks the system makes itself on the mirror now
// (live: a published piece priced 0, an HTML code in a name, a piece with no size, colour or material). Pure; IBSellerIssues.
(function (root) {
  const S = (n, title, note, items) => ({ n, title, note, items: items || [] });
  const I = (ids, note, o) => Object.assign({ ids: [].concat(ids), note }, o || {});
  const SECTIONS = [
    S(1, 'اسم بيقول حاجة والمنتج حاجة تانية', 'الاسم في المتجر غير اللي بيانات المنتج بتقوله.', [
      I(135211, 'مش عباية: دهبي، فينتاج، بوليستر، ١٩×١٠ / ٢٦×١٢ سم، Antekama، قسم Accessories', { was: { name: 'Abaya' } }),
      I(135213, 'قطعة ديكور ١٤×١٠ سم، بوليستر دهبي', { was: { name: 'The palm of a Quran' } }),
      I(135227, 'قطعة ديكور ١٢×١٨ سم، بوليستر دهبي', { was: { name: 'Butterfly Quran' } }),
      I(174537, 'طقم قطعتين ديكور ٣٠ سم، بوليستر', { was: { name: 'Two-piece singing set' } }),
      I([174541, 174538, 174533], 'طقم ٣ قطع ديكور ٥٠ سم', { was: { name: '3-Piece Pineapple Set' } }),
      I(175789, 'القسم SHELVES', { was: { name: 'Sofa Armrest Organizer' } })]),
    S(2, 'أخطاء إملائية في الاسم', 'كلمة مكتوبة غلط في اسم المنتج.', [
      I([175780, 175768, 175767, 175766, 175765, 175764, 175763], 'الصح Curtain — القسم DOOR CURTAIN ومقاس ١٠٠×٢٠٠ سم', { was: { name: 'Macrame Certain' } }),
      I(175788, 'الصح pieces', { was: { name: 'Macrame coaster 2 peases' } }),
      I(175777, 'الصح pieces', { was: { name: 'Macrame plant hanger 3 peaces' } }),
      I(132128, 'الصح Cushion Cover', { was: { name: 'Cushion Coverr' } })]),
    S(3, 'حقول مقاس مش سليمة', 'خانة المقاس فيها أرقام تالفة أو أكتر من مقاس.', [
      I(175777, 'أرقام مكرّرة / تالفة', { was: { size: '16 2025 cm × 20110 130 cm' } }),
      I(175750, 'مش مقاس واحد', { was: { size: '20 cm × 4 panels + 40 cm cm' } }),
      I(175788, 'مقاس مش منطقي لكوستر', { was: { size: '33.8 cm × 89.9 cm' } }),
      I(136511, 'كوب شاي خشب ٦×٩ سم — يستاهل مراجعة')]),
    S(4, 'منتجات متطابقة تمامًا', 'نفس البيانات بالظبط — سطورها لازم تتشابه، ويمكن يبقوا منتج واحد بتركيبات.', [
      I([175725, 175724, 175723, 175726], 'نفس المقاس (١٠٠×٨٠) والخامة واللون والبراند'),
      I([174827, 174828, 174829, 174830, 174831, 174832, 174833, 174834, 174835, 174836, 174837], 'كلهم «Cushion Cover» ٤٥×٤٥ ملوّن Medo Crafts'),
      I([175734, 175733], '٩٩×١٤٠ بنفس الخامة والبراند')]),
    S(5, 'خامة وبراند مكتوبين غلط', 'خانة الخامة أو البراند مكتوبة غلط على مجموعة كاملة.', [
      I([], 'الخامة «pampo» — غالبًا bamboo، مكتوبة كده على كل أثاث المجموعة (١٤٧ منتج)'),
      I([], 'البراند «khaizran and bambo and ratan» — ده وصف خامة (خيزران وبامبو ورتان) مش اسم براند'),
      I([], 'البراند «Antikiano Preumim» — الاسم مكرّر، غالبًا Antikiano بس')]),
    S(6, 'أسماء مكرّرة على منتجات مختلفة', 'نفس الاسم على منتجات كتير — الفرق المقاس والسعر بس، فالزائر مش لاقي حاجة تفرّقهم غير السعر.', [
      I([], '«Sofa» على ٢٦ منتج · «Recliner Chair» على ١٨ · «3-Panel Room Divider» على ١٤ · «CHAIR» على ٢٦ · «DINING SET» على ١٥ · «Side Table» على ١١ · «Shelving Unit» على ١٠ · «Macramé Wall Frame» على ٧ · «2 Macrame Wall Decor» على ٨')]),
    S(7, 'تسمية غير موحّدة', 'أرقام لازقة في الاسم وحروف صغيرة ونفس الاسم بأسعار مختلفة.', [
      I(128688, 'رقم لازق في الاسم', { was: { name: '2Plant Stand' } }),
      I(125100, 'رقم لازق في الاسم', { was: { name: '3Pcs Macrame Plant Hangers' } }),
      I([128664, 132422], 'بحروف صغيرة', { was: { name: 'storage Basket' } }),
      I([132124, 132128, 132136], '«Cushion Cover» بنفس الاسم وتلات أسعار')]),
    S(8, 'سعر صفر', 'السعر المسجّل صفر — غالبًا ناقص. البائع مابيقولش أي كلام عن السعر.', [
      I(164471, 'حاجز غرفة (Room Divider)', { was: { price: 0 } })]),
    S(9, 'مقاسات مش منطقية أو ناقصة', 'مقاسات مستحيلة أو رقم واحد مش واضح طول ولا عرض.', [
      I([164481, 164480, 164479, 164478, 164477, 164476, 164475, 164472, 164470, 164451], 'سُرر مسجّلة ١٦٠×١٢٠×٣٠ سم — سرير طوله ١٢٠ سم مستحيل، المقاس ناقص أو مقلوب'),
      I([], 'مرايات بمقاس رقم واحد («٦٠ سم»، «٥٠ سم»، «١٧٥ سم») — مش واضح طول ولا عرض'),
      I([], 'صيغة «OD45xH50 cm» على ترابيزات Glasstora — اتكتبت «٤٥ في ٥٠ سم» من غير تخمين'),
      I([], 'سرير بمقاس «٢٠٠×١٦٠×٢٠٠٠ سم» — ٢٠ متر')]),
    S(10, 'منتجات من غير مقاس خالص', 'أكتر من ٤٠ منتج (فوتيهات وكراسي Zana، لمبات Glasstora، عبايات Dokan Elbanna، بامبرز…) من غير خانة مقاس — البائع بيقول «مقاسه مش مسجّل عندنا، فاسألنا عليه».'),
    S(11, 'عبايات', '١٧ عباية كلهم اسمهم «Abaya» بس من غير مقاس ولا موديل — الفرق اللون والسعر، والزائر مش هيعرف يفرّق غير بالسعر.'),
    S(12, 'تصنيفات وأسماء مش متسقة', 'نفس المعنى مكتوب بشكلين، وأسامي مش مفهومة.', [
      I([], 'قسم «الأكثر مبيعا» بالعربي على منتجات و«Best Seller» على غيرها — السيستم بيعتبرهم حاجة واحدة'),
      I([], '«Airbods cover» — الصح AirPods، مكتوبة كده على ٦٠+ منتج'),
      I([], '«tatoaa gazara» — اسم مش مفهوم'),
      I([], '«Majesty&#8217;s Set» — كود HTML ظاهر في الاسم'),
      I([], '«Mushaf stand» و«tableau Quran» و«Quran» — تسميات إنجليزية لمنتجات عربية')]),
    S(13, 'حقول فيها كل الألوان', 'خانة اللون فيها ألوان كتير مرة واحدة — يعني الخانة مش مظبوطة.', [
      I(158570, 'ستارة ماكرميه خانة اللون فيها ٢٣ لون')]),
    S(14, 'مقاسات مستحيلة على المنتج', 'المقاس مش ماشي مع المنتج.', [
      I(149439, '«Mochi the unicorn» لعبة كروشيه بـ ٣٬٩٢٣ جنيه ومقاسها المسجّل ٤ في ٤ سم'),
      I([154709, 154690], 'شنط وأكياس بمقاسات ٨٥×٦٠ سم — أكبر من شنطة يد بكتير')]),
    S(15, 'أسعار غريبة على منتجات بسيطة', 'سعر بعيد جدًا عن منتجات شبهه.', [
      I(143803, 'صندوق غسيل بيبي بامبو بـ ٢١٬٥٤٠ جنيه — وأخوه بنفس الاسم ٤٬٥١٠', { was: { price: 21540 } }),
      I(157832, 'ديكور حيطة ماكرميه بـ ١٣٬٠٧٧ جنيه — وهو ١٢٠×١٠٠ سم زي غيره اللي بـ ١٬٩٥٠', { was: { price: 13077 } }),
      I([179206, 179207], 'رف ركنة ووحدة رفوف بـ ١٦٬٥٥٠ جنيه لنفس القطعة تقريبًا'),
      I([177221, 177226], 'مرايا بامبو بـ ٣٬٦٧٠ و٤٬٣٤٠ جنيه بنفس الوصف'),
      I([], '٨ منتجات بامبو من Alaa Anas فوق ٢٠٬٠٠٠ جنيه، وأغلاها غرفة نوم بـ ٢٧١٬٤٢٠')]),
    S(16, 'أسماء بأكواد موديل', '١٧ لمبة Glasstora اسمها كود بس (A101، C107، A201…) — الزائر مش عارف شكلها من الاسم. الكود اتشال من السطر العربي، لكن الاسم نفسه محتاج يتكتب.'),
    S(17, 'منتجات من غير أي بيانات', 'منتجات مالهاش لون ولا مقاس ولا خامة — البائع بيقول «مقاسه مش مسجّل».', [
      I([183844, 183842, 183710, 183688, 183678, 183584, 182210, 183005], 'من غير لون ولا مقاس ولا خامة'),
      I([], 'منتجات كتير بنفس الاسم بالظبط (AirPods cover ×٦، Belt Bag ×٦، Hanging Swing ×١١، Floor Runner ×٥) — السطر بيتكرر لأن المنتج نفسه متكرر')]),
  ];

  const norm = (s) => String(s == null ? '' : s).replace(/&#8217;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().toLowerCase();
  /** an item's product against the store now ({ name, size, price } — the mirror's record): 'gone' · 'changed' (what he quoted is no longer
   *  there) · 'same' (still as he saw it) · '' (nothing quoted to compare) */
  function stateOf(item, rec) {
    if (!rec) return 'gone';
    const w = item && item.was; if (!w) return '';
    if (w.name != null) return norm(rec.name) === norm(w.name) ? 'same' : 'changed';
    if (w.size != null) return (rec.size || []).map(norm).includes(norm(w.size)) ? 'same' : 'changed';
    if (w.price != null) return Number(rec.price) === Number(w.price) ? 'same' : 'changed';
    return '';
  }
  /** the system's own checks on the published records now: [{ key, title, note, ids }] (empty lists dropped) */
  function liveChecks(recs) {
    const out = [
      { key: 'price0', title: 'منشور بسعر صفر', note: 'منتجات منشورة سعرها صفر أو فاضي — البائع مابيقولش عن السعر حاجة، والعميل مش هيعرف يشتري.', ids: [] },
      { key: 'html', title: 'كود HTML في الاسم', note: 'الاسم فيه كود زي &#8217; أو &amp; — بيبان للعميل كده.', ids: [] },
      { key: 'bare', title: 'من غير مقاس ولا لون ولا خامة', note: 'البائع مالقاش حاجة يقولها عن القطعة غير اسمها.', ids: [] },
    ];
    for (const r of recs || []) {
      if (!(Number(r.price) > 0)) out[0].ids.push(r.id);
      if (/&#?\w+;/.test(String(r.rawName || ''))) out[1].ids.push(r.id);
      if (!(r.size || []).length && !(r.colors || []).length && !(r.material || []).length) out[2].ids.push(r.id);
    }
    return out.filter((c) => c.ids.length);
  }
  const api = { SECTIONS, stateOf, liveChecks };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSellerIssues = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
