/* «تخيّل مع ابتكر» — the customer's page. It began as the prototype «تخيّل مع ابتكر» as it was (version 1796302842-f63a — decision 13 in
   docs/superpowers/plans/2026-12-23-imagine.md); decisions 24–28 gave it its pictures, its place inside the store's own pages and a first
   page the team arranges. The data comes from the server through boot.js; whether the page stands alone or lives inside the store is
   frame.js's business (F below — never `document`); the first page's words are home.js's. The team's panel loads this file and adds its
   own screens (admin.js). Inside the store this code runs on the store's own origin: every value from the data passes esc() on its way
   to markup, and a link is one of ours, the store's, or WhatsApp's. */
const F = window.IBImagineFrame;
const MOTIF = `<svg viewBox="0 0 26 26" class="mark" aria-hidden="true"><path d="M6.9 0H0v6.7h6.9z" fill="currentColor"/><path d="M26.1 0v10.8h-6.9V6.7h-8.9V0z" fill="#C39E57"/><path d="M26.1 14.2v11.3H4.1C1.8 25.5 0 23.7 0 21.5V10.1h6.9v8.7h12.3v-4.6z" fill="#C39E57"/></svg>`;
const I = {
  cart:'<path d="M3 4h2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.1L21 8H6.2"/><circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  heart:'<path d="M12 20s-7.5-4.6-9.2-9.3C1.7 7.5 3.8 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.2 0 5.3 3 4.2 6.2C19.5 15.4 12 20 12 20z"/>',
  share:'<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.5M8.2 13.2l7.6 4.5"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', close:'<path d="M6 6l12 12M18 6 6 18"/>',
  chev:'<path d="m9 6 6 6-6 6"/>', back:'<path d="M15 6l-6 6 6 6"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 3v3M17.5 4.5h3"/>',
  room:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
  palette:'<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.5-2-.4-1.3.4-2.5 1.8-2.5H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
  style:'<circle cx="8" cy="8" r="4"/><circle cx="16" cy="8" r="4"/><circle cx="12" cy="15" r="4"/>',
  bulb:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  wallet:'<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><path d="M3 7V6a2 2 0 0 1 2-2h11v3"/><circle cx="16.5" cy="13.5" r="1.2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>', bag:'<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  hanger:'<path d="M12 7a2 2 0 1 1 2-2"/><path d="M12 7v2L3 15.5c-.7.5-.4 1.5.5 1.5h17c.9 0 1.2-1 .5-1.5L12 9"/>',
  check:'<path d="m5 12 5 5 9-10"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', image:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  plug:'<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8zM12 16v5"/>', link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  wa:'<path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-2-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-2L9 9.5z"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  up:'<path d="m6 15 6-6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>', eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.4 4.5-1.1"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.6-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16"/><path d="M20 20v-4h-4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', store:'<path d="M4 9 5.5 4h13L20 9"/><path d="M4 9h16v2a3 3 0 0 1-5.3 2A3 3 0 0 1 12 14a3 3 0 0 1-2.7-1A3 3 0 0 1 4 11V9z"/><path d="M5 13v7h14v-7"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>', trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', dup:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  dots:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  pin:'<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>', swap:'<path d="M7 7h12l-3-3M17 17H5l3 3"/>', queue:'<path d="M4 6h16M4 12h10M4 18h7"/><circle cx="18" cy="16" r="3"/>',
  sort:'<path d="M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3"/>'
};
const ic = (n, cls='') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]||''}</svg>`;


const T = {ar:{
  lang:'English',
  cart:'العربة', saved:'المحفوظات',
  designs:n=>arN(n,'تصميم واحد','تصميمين','تصميمات','تصميم'), all:'الكل', allDesigns:'كل التصميمات', noRoom:'غرفة', noDesigns:'التصميمات الجاهزة جاية قريب', noDesignsRoom:'لسه مفيش تصميمات جاهزة للغرفة دي', moreDesigns:n=>`وريني كمان (${n})`,
  sort:'الترتيب', sorts:{best:'المقترح',low:'السعر: الأقل',high:'السعر: الأعلى',pieces:'عدد القطع'},
  pieces:n=>arN(n,'قطعة واحدة','قطعتين','قطع','قطعة'), makers:n=>arN(nf(n),'صانع واحد','صانعين','صنّاع','صانع'), lookPrice:'سعر اللوك كامل',
  pending:'صورة مؤقتة · المشهد هيتولد بالذكاء الاصطناعي', pendingS:'صورة مؤقتة', aiImg:'مولّدة بالذكاء الاصطناعي', upImg:'صورة مرفوعة',
  inLook:n=>`${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} في التصميم`, selectAll:'اختر الكل', addN:n=>`أضف ${arN(n,'القطعة','القطعتين','قطع','قطعة')} للعربة`, addOne:'أضف للعربة', inSel:'في اختيارك', viewP:'صفحة المنتج',
  subtotal:'المجموع', total:'الإجمالي',
  waOrder:'اطلب من واتساب', waNum:'واتساب الطلبات', share:'مشاركة', copy:'انسخ الرابط', copied:'اتنسخ الرابط', saveL:'احفظ', savedL:'محفوظ', unsaved:'اتشال من المحفوظات',
  note:'تنويه', by:m=>`صُنع بإيد ${m}`, oos:'نفد', altSug:'بديل مقترح من نفس النوع', replace:'استبدل', replaced:'اتبدّل', swap:'بدّل', swapTitle:'بدّل القطعة', swapSub:'بدائل متوفرة من نفس النوع', noAlts:'مفيش بديل متوفر من نفس النوع دلوقتي.',
  fromP:'من', optsN:'ليها ألوان أو مقاسات، بتختار وانت بتضيفها للعربة', optsOwn:n=>`اختار اللون أو المقاس من صفحة المنتج: ${n}`, current:'الحالية',
  inPhoto:'القطع في الصورة', tapDot:'دوس على النقطة تشوف القطعة', makersT:'الصنّاع ورا اللوك ده', makersS:'كل قطعة هنا معمولة بالإيد عند صانع مصري على ابتكر', hereN:n=>`${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} في التصميم`,
  similar:'تصميمات مشابهة', added:n=>`اتضاف ${arN(n,'قطعة واحدة','قطعتين','قطع','قطعة')} للعربة`, addedOne:'اتضاف للعربة',
  groups:{furniture:'أثاث',lighting:'إضاءة',textiles:'مفروشات وسجاد',decor:'ديكور وإكسسوارات',clothes:'لبس',bags:'شنط',accessories:'إكسسوارات'},
  cartEmpty:'العربة فاضية', cartEmptyS:'ابدأ بتصميم يعجبك وضيفه كله بضغطة.', checkout:'كمّل الشراء', remove:'شيل',
  savedEmpty:'لسه ما حفظتش تصميمات', savedEmptyS:'دوس على القلب في أي تصميم عشان يتحفظ هنا.',
  shipNote:n=>`القطع من ${arN(n,'صانع واحد','صانعين','صنّاع','صانع')}${num(n)>1?'، فممكن توصلك على أكتر من شحنة':''}. مصاريف الشحن بتظهر في صفحة الدفع.`,
  roomOpts:{living:'غرفة معيشة',bedroom:'غرفة نوم',dining:'سفرة',outdoor:'خارجي وجنينة',kids:'أطفال',entry:'مدخل'},
  occOpts:{daily:'يومي',work:'شغل',outing:'خروجة',travel:'سفر وبحر',occasion:'مناسبة وعيد'},
  qtyL:'العدد', badPhoto:'الصورة دي مافتحتش. جرّب صورة JPG أو PNG.'
},en:{
  lang:'العربية',
  cart:'Cart', saved:'Saved',
  designs:n=>enN(n,'design','designs'), all:'All', allDesigns:'All designs', noRoom:'Room', noDesigns:'Ready-made designs are coming soon', noDesignsRoom:'No ready-made designs for this room yet', moreDesigns:n=>`Show more (${n})`,
  sort:'Sort', sorts:{best:'Recommended',low:'Price: low to high',high:'Price: high to low',pieces:'Number of pieces'},
  pieces:n=>enN(n,'piece','pieces'), makers:n=>n===1?'1 maker':`${nf(n)} makers`, lookPrice:'Complete look',
  pending:'Temporary image · the scene will be AI-generated', pendingS:'Temporary image', aiImg:'AI-generated', upImg:'Uploaded image',
  inLook:n=>`${enN(n,'piece','pieces')} in this design`, selectAll:'Select all', addN:n=>`Add ${enN(n,'piece','pieces')} to cart`, addOne:'Add to cart', inSel:'In your selection', viewP:'Product page',
  subtotal:'Subtotal', total:'Total',
  waOrder:'Order on WhatsApp', waNum:'WhatsApp orders', share:'Share', copy:'Copy link', copied:'Link copied', saveL:'Save', savedL:'Saved', unsaved:'Removed from saved',
  note:'Note', by:m=>`Handmade by ${m}`, oos:'Sold out', altSug:'Suggested alternative of the same type', replace:'Replace', replaced:'Replaced', swap:'Swap', swapTitle:'Swap this piece', swapSub:'In-stock alternatives of the same type', noAlts:'No in-stock alternative of the same type right now.',
  fromP:'From', optsN:'Comes in colours or sizes — you pick one when you add it', optsOwn:n=>`Pick the colour or size on the product page: ${n}`, current:'Current',
  inPhoto:'Pieces in the picture', tapDot:'Tap a dot to see the piece', makersT:'The makers behind this look', makersS:'Every piece here is handmade by an Egyptian maker on Ibtekr', hereN:n=>`${enN(n,'piece','pieces')} in this design`,
  similar:'Similar designs', added:n=>`Added ${enN(n,'piece','pieces')} to cart`, addedOne:'Added to cart',
  groups:{furniture:'Furniture',lighting:'Lighting',textiles:'Textiles & rugs',decor:'Decor & accessories',clothes:'Clothes',bags:'Bags',accessories:'Accessories'},
  cartEmpty:'Your cart is empty', cartEmptyS:'Start with a design you like and add it all in one click.', checkout:'Checkout', remove:'Remove',
  savedEmpty:'No saved designs yet', savedEmptyS:'Tap the heart on any design to save it here.',
  shipNote:n=>`Pieces come from ${enN(n,'maker','makers')}${num(n)>1?', so they may arrive in more than one shipment':''}. Shipping costs show at checkout.`,
  roomOpts:{living:'Living room',bedroom:'Bedroom',dining:'Dining',outdoor:'Outdoor & garden',kids:'Kids',entry:'Entryway'},
  occOpts:{daily:'Everyday',work:'Work',outing:'Going out',travel:'Travel & beach',occasion:'Occasions & Eid'},
  qtyL:'Quantity', badPhoto:'This picture could not be opened. Try a JPG or PNG.'
}};

/* ================= questions ================= */
const Q0 = {
 room:[
  {id:'room', icon:'room', on:true, type:'img', label:{ar:'أنهي غرفة بتفكر فيها؟',en:'Which room are you designing?'}, opts:[
    {v:'living',ar:'غرفة معيشة',en:'Living room',img:160246},{v:'bedroom',ar:'غرفة نوم',en:'Bedroom',img:164477},{v:'dining',ar:'سفرة',en:'Dining',img:179126},
    {v:'outdoor',ar:'خارجي وجنينة',en:'Outdoor & garden',img:146928},{v:'kids',ar:'أطفال',en:'Kids',img:170458},{v:'entry',ar:'مدخل',en:'Entryway',img:179214}]},
  {id:'colors', icon:'palette', on:true, type:'swatch', multi:true, label:{ar:'أنهي ألوان بترتاحلها؟',en:'Which colours feel like you?'}, opts:[
    {v:'light',ar:'محايدة فاتحة',en:'Light neutrals',sw:['#F3EBDD','#D9CBB3','#B9A88C']},{v:'warm',ar:'دافي وترابي',en:'Warm & earthy',sw:['#D7A574','#A86B43','#6E4A30']},
    {v:'calm',ar:'هادي ومنعش',en:'Calm & fresh',sw:['#D3E2DA','#8FB3A5','#4F7F72']},{v:'bright',ar:'زاهي وحيوي',en:'Bright & lively',sw:['#F1C24B','#D9683A','#2E7FA8']},
    {v:'mono',ar:'أحادي اللون',en:'Monochrome',sw:['#EDEDED','#8E8E8E','#2B2B2B']}]},
  {id:'styles', icon:'style', on:true, type:'chips', multi:true, label:{ar:'إيه الطابع اللي بتحبه؟',en:'Which style do you love?'}, opts:[
    {v:'boho',ar:'بوهيمي',en:'Boho'},{v:'natural',ar:'طبيعي / بامبو',en:'Natural / bamboo'},{v:'modern',ar:'حديث',en:'Modern'},{v:'minimal',ar:'بسيط',en:'Minimal'},
    {v:'rustic',ar:'ريفي',en:'Rustic'},{v:'heritage',ar:'مصري تراثي',en:'Egyptian heritage'},{v:'classic',ar:'كلاسيكي',en:'Classic'}]},
  {id:'light', icon:'bulb', on:true, type:'chips', label:{ar:'تحب الإضاءة تبقى إزاي؟',en:'How do you like the lighting?'}, opts:[
    {v:'macrame',ar:'نجفة مكرمية',en:'Macrame chandelier'},{v:'wood',ar:'إضاءة خشب',en:'Wooden pendant'},{v:'floor',ar:'أباجورة أرضية',en:'Floor lamp'},{v:'wall',ar:'أبليك حائط',en:'Wall lights'},{v:'natural',ar:'إضاءة طبيعية',en:'Natural light'}]},
  {id:'budget', icon:'wallet', on:true, type:'range', min:0, max:150000, step:1000, presets:[[0,40000],[40000,80000],[80000,150000]], label:{ar:'ميزانيتك قد إيه؟',en:'What’s your budget?'}}
 ],
 fashion:[
  {id:'occasion', icon:'tag', on:true, type:'img', who:true, label:{ar:'اللوك ده لأنهي مناسبة؟',en:'What’s the occasion?'}, opts:[
    {v:'daily',ar:'يومي',en:'Everyday',img:164778},{v:'work',ar:'شغل',en:'Work',img:122739},{v:'outing',ar:'خروجة',en:'Going out',img:164780},
    {v:'travel',ar:'سفر وبحر',en:'Travel & beach',img:150991},{v:'occasion',ar:'مناسبة وعيد',en:'Occasions & Eid',img:164779},{v:'any',ar:'أي مناسبة',en:'Any occasion',img:181660}]},
  {id:'main', icon:'hanger', on:true, type:'chips', label:{ar:'عايز تبني اللوك حوالين إيه؟',en:'Build the look around…'}, opts:[
    {v:'abaya',ar:'عباية',en:'Abaya'},{v:'cardigan',ar:'كارديجان / جاكيت',en:'Cardigan / jacket'},{v:'bag',ar:'شنطة',en:'Bag'},{v:'scarf',ar:'طرحة وشال',en:'Scarf & shawl'}]},
  {id:'look', icon:'palette', on:true, type:'combo', label:{ar:'الألوان والستايل',en:'Colours & style'}, groups:[
    {key:'colors', label:{ar:'الألوان',en:'Colours'}, type:'swatch', opts:[
      {v:'light',ar:'فاتح',en:'Light',sw:['#F6F0E6','#E3D6C2','#CDBB9F']},{v:'earthy',ar:'ترابي',en:'Earthy',sw:['#C9925E','#8C5A3A','#5B3A26']},
      {v:'dark',ar:'داكن',en:'Dark',sw:['#4A4A4A','#2B2B2B','#141414']},{v:'bright',ar:'ملوّن',en:'Colourful',sw:['#2BB3B1','#F2B134','#D94F70']}]},
    {key:'styles', label:{ar:'الستايل',en:'Style'}, type:'chips', opts:[
      {v:'modest',ar:'محتشم كلاسيكي',en:'Modest classic'},{v:'casual',ar:'كاجوال',en:'Casual'},{v:'boho',ar:'بوهيمي',en:'Boho'},{v:'bold',ar:'هاند ميد جريء',en:'Bold handmade'}]}]},
  {id:'budget', icon:'wallet', on:true, type:'range', min:0, max:12000, step:250, presets:[[0,4000],[4000,8000],[8000,12000]], label:{ar:'ميزانيتك قد إيه؟',en:'What’s your budget?'}}
 ]
};

/* ================= state ================= */
// the discount = fixed values on the cart (decision 16 — صفوت «رقم ٣»; discount.js): the cart's value picks one, and each is a coupon on the
// site — so the page speaks of a discount only while the coupons are there (settings sell.coupon)
const tiersNow = () => (S.settings.coupon && window.IBImagineDiscount && IBImagineDiscount.tiersOf(S.settings.tiers)) || [];
const cartTierAt = v => (tiersNow().length ? IBImagineDiscount.cartTier(v, S.settings.tiers) : -1);
// under a total: what these pieces get, and how far the next value is (cart = the total is the whole cart's)
function tierHint(v, cart){
  const T=tiersNow(); if(!T.length||!(v>0)) return ''; const i=cartTierAt(v), nx=T[i+1];
  const got=i>=0?(isAr()?`${cart?'سلتك واخدة':'القطع دي بتاخد'} خصم ${nf(T[i].pct)}٪ — بيتطبّق في السلة لوحده`:`${cart?'Your cart gets':'These pieces get'} ${nf(T[i].pct)}% off — applied in the cart by itself`):'';
  const more=nx?(isAr()?`ضيف ${money(nx.min-v)} كمان وخد خصم ${nf(nx.pct)}٪`:`Add ${money(nx.min-v)} more for ${nf(nx.pct)}% off`):'';
  return [got,more].filter(Boolean).map(x=>`<div class="hint tier-hint">${ic('tag','s')}<span>${x}</span></div>`).join('');
}
const DEF_SETTINGS = {discount:5, tiers:null, whatsapp:'201040353675', oos:'alt', name:{ar:'تخيّل مع ابتكر', en:'Imagine with Ibtekr'},
  disclaimer:{ar:'هذه الصورة مولّدة بالذكاء الاصطناعي وقد لا تعكس بدقة مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.',
              en:'This image is AI-generated and may not exactly reflect a product’s size, colour or handmade details. Check the product page for accurate details.'},};
const S = {lang:'ar', exp:'room', filter:'all', sort:'best', shown:0, data:null, looks:[], Q:null, settings:null, home:null, pics:{},
  cart:[], preview:false, favs:new Set(), sel:{}, replaced:{}, draft:null, lib:{q:'',type:'all',st:'all'}, qTab:'room', queueSel:new Set()};
const clone = o => JSON.parse(JSON.stringify(o));
// a count in words' own grammar — «قطعة واحدة · قطعتين · ٥ قطع · ١٢ قطعة»; it comes already written in the page's digits
const num = s => Number(String(s).replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[^\d]/g,''));
const arN = (s,one,two,few,many) => { const n=num(s), r=n%100; return n===1?one:n===2?two:r>=3&&r<=10?`${s} ${few}`:`${s} ${many}`; };
const enN = (s,one,many) => `${s} ${num(s)===1?one:many}`;
const L10 = () => T[S.lang];
const isAr = () => S.lang === 'ar';
const nf = n => new Intl.NumberFormat(isAr()?'ar-EG':'en-US').format(n);
const money = n => `<span class="num">${nf(Math.round(n))}</span> ${isAr()?'ج.م':'EGP'}`;
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lv = o => (o && typeof o === 'object') ? (o[S.lang] || o.ar || o.en || '') : (o ?? '');
const P = id => S.data.products[id];
const pname = p => p ? (isAr() ? p.ar : p.en) : '';
// a product's picture on the store, ready for an attribute: the small copy WordPress keeps of every picture (400 wide — a fifth of the
// weight), the whole one for a large place ('l'); a picture with no small copy falls back to it (the error listener)
const FULL = new Map();
function pimg(id, size){
  const p=P(id), u=(p&&p.img)||''; if(size==='l'||!u.includes('/wp-content/uploads/')) return esc(u);
  const s=u.replace(/(?:-scaled)?(\.(?:webp|jpe?g|png))$/i,'-400x457$1'); if(s!==u) FULL.set(s,u); return esc(s);
}
// the product's own page on the store, in the page's language (a piece the store has in English only opens as it is)
const purl = p => (p ? (isAr()&&p.arId ? `${STORE}/ar/?p=${Number(p.arId)}` : p.url||'') : '');
// a piece the store sells in colours or sizes (its price = its lowest): one of them is picked on the way to the cart
const priceOf = p => (p.opts ? `<small class="from">${L10().fromP}</small> ` : '')+money(p.price);
const optLine = p => (p.opts ? `<div class="mk opt-l">${ic('palette','s')} <span>${L10().optsN}</span></div>` : '');
const STORE = (() => { try { return new URL(IBImagineBoot.SHOP).origin; } catch (e) { return 'https://ibtekr.club'; } })();
// this page's own address, on the store or alone (a link to share)
const pageUrl = h => location.origin+location.pathname+(h?'#'+h:'');
function hash(s){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)}

/* persistence (the shopper's own browser) */
const KEY='imagine-v1';
function persist(){ if(S.preview) return; try{ localStorage.setItem(KEY, JSON.stringify({lang:S.lang, cart:S.cart, favs:[...S.favs], replaced:S.replaced})); }catch(e){} }

/* ================= helpers ================= */
const qq = (exp,id) => S.Q[exp].find(q=>q.id===id) || (S.Q[exp].find(q=>q.groups)?.groups.find(g=>g.key===id)) || {opts:[]};
const optLabel = (exp, key, v) => { const q=qq(exp,key); const o=(q.opts||[]).find(o=>o.v===v); return o?lv(o):v; };
const optEn = (exp,key,v) => ((qq(exp,key).opts||[]).find(o=>o.v===v)||{}).en || v;
const lookById = id => S.looks.find(l => l.id === id);
function lookItems(L){ return L.items.filter(it=>P(it.id)).map(it => { const rep=S.replaced[L.id]?.[it.id]; return rep&&P(rep) ? {...it, id:rep, was:it.id} : it; }); }
// what the store of the page's language sells of a piece and at what price: the Arabic store may ask more for the same product, or not sell it
// at all — its cart drops one whose Arabic copy is not published (arabicOf on the server). There it is shown the way a sold-out piece is.
function byLang(){
  const ar=isAr(), all=S.data.products;
  for(const p of Object.values(all)){
    if(!p.arOff&&!p.arPrice) continue; const b=p.base||(p.base={price:p.price,regular:p.regular,oos:!!p.oos}), dear=ar&&p.arPrice;
    p.oos=b.oos||(ar&&!!p.arOff); p.price=dear?p.arPrice:b.price; p.regular=dear?p.arRegular||null:b.regular;
  }
  for(const L of S.looks){ const it=(L.items||[]).find(x=>all[x.id]&&all[x.id].oos); L.oos=it?it.id:null; } // the panel's stock notice
}
const onSale = () => Object.values(S.data.products).filter(p=>!p.oos);
const isOOS = pid => !!(P(pid)&&P(pid).oos);
// what the shopper is offered in its place: one of the same kind that is not in the design already
const altOf = (L, pid) => { const c=P(pid).cat, had=new Set(lookItems(L).map(i=>i.id)); return c ? onSale().find(p=>p.cat===c&&!had.has(p.id)) : null; };
const lookTotal = L => lookItems(L).filter(it=>!isOOS(it.id)).reduce((s,it)=>s+P(it.id).price*it.qty,0);
const makersOf = L => [...new Set(lookItems(L).map(it=>P(it.id).maker))];
const heroOf = L => (lookItems(L).find(i=>i.id===L.hero)||lookItems(L)[0]||{}).id;
const isPub = L => !!L && L.kind==='room' && L.status==='pub';
const visible = () => S.looks.filter(l => isPub(l) && !(S.settings.oos==='hide' && lookItems(l).some(it=>isOOS(it.id))));
const hasImg = L => !!L.image;
// the rooms: the team's list («أسئلة العميل»), with the name and picture the first page gives one (home.js)
const roomOpts = () => qq('room','room').opts || [];
const homeRoom = v => ((S.home&&S.home.rooms&&S.home.rooms.items)||[]).find(r=>r.v===v) || {};
const roomName = v => { const own=homeRoom(v).name, o=roomOpts().find(o=>o.v===v); return (own&&(own.ar||own.en)&&lv(own)) || (o&&lv(o)) || L10().roomOpts[v] || ''; };
const labelOf = L => L.kind==='room' ? roomName(L.room) : L10().occOpts[L.occasion];

/* ================= pictures (decision 24) ================= */
// a design's picture in two sizes: the light one (800 wide) for cards and phones, the large (1600) for a wide place. One the editor holds
// but has not saved yet (data: / blob:) is its own only size.
const smallPic = L => (L.thumb && !/^(data|blob):/.test(L.image||'')) ? L.thumb : L.image;
function picImg(small, large, {alt='', sizes='(max-width:640px) 94vw, (max-width:1020px) 46vw, 400px', eager=false}={}){
  const s=small||large; if(!s) return '';
  return `<img src="${esc(s)}"${large&&large!==s?` srcset="${esc(s)} 800w, ${esc(large)} 1600w" sizes="${sizes}"`:''} alt="${esc(alt)}" ${eager?'fetchpriority="high"':'loading="lazy"'} decoding="async">`;
}
// what the team chose for a place on the first page: a design's picture («look:<id>») or a file of theirs → [light, large], or nothing
function chosenPic(ref){
  if(!ref) return null;
  if(ref.startsWith('look:')){ const L=lookById(ref.slice(5)); return isPub(L)&&hasImg(L) ? [smallPic(L), L.image, L] : null; }
  const p=(S.pics||{})[ref]; return p&&p.l ? [p.s||p.l, p.l, null] : null;
}
// nobody chose one: the first design on show that has a picture (of that room, of that style)
function designPic(test){ const L=S.looks.find(l=>isPub(l)&&hasImg(l)&&(!test||test(l))); return L ? [smallPic(L), L.image, L] : null; }
const roomPic = v => { const o=roomOpts().find(x=>x.v===v), own=chosenPic(homeRoom(v).img)||designPic(l=>l.room===v); return own ? own[0] : o&&P(o.img) ? P(o.img).img : ''; };
F.on('error', e => {
  const el=e.target; if(!el||el.tagName!=='IMG') return; const src=el.getAttribute('src')||'';
  if(FULL.has(src)){ el.src=FULL.get(src); return; }
  // a design's link lives for hours: a page left open longer asks for new ones, once
  if(S.looks.some(L=>L.image===src||L.thumb===src)&&IBImagineBoot.renew) IBImagineBoot.renew();
  el.style.visibility='hidden';
}, true);

/* ================= shell ================= */
const app=F.id('app'), layer=F.id('layer');
const onPanel = () => document.documentElement.dataset.imagine==='admin';
// the page's own addresses (decision 27); any other # of the store's page is not ours
const OURS=/^(gallery|designs|saved|studio|studio-room|studio-piece|piece|room-[a-z0-9_-]{1,30}|look-[\w-]{1,60})$/;
const route = () => { const h=(location.hash||'').slice(1); return OURS.test(h)||(h.startsWith('admin')&&onPanel()) ? h : 'gallery'; };
const isHome = r => r==='gallery'||r==='designs'||r.startsWith('room-');
function go(h){ if(location.hash==='#'+h) render(); else location.hash=h; }
function applyLang(){ F.lang(S.lang); }
// what the store gives its pages and a page of our own has to bring: the cart's button, the other language, the way to the store
const cartCount = () => S.cart.reduce((s,c)=>s+(P(c.id)?c.qty:0),0);
function ownEnd(){
  if(F.site||S.preview) return ''; const n=cartCount();
  return `${n?`<button class="cart-fab" id="cartBtn" aria-label="${L10().cart}">${ic('cart')}<span class="count-b num">${nf(n)}</span></button>`:''}
  <div class="wrap own-end"><a href="${IBImagineBoot.SHOP}" rel="noopener">ibtekr.club</a><button class="btn btn-ghost btn-s" id="langBtn">${L10().lang}</button></div>`;
}
const crumbs = (...x) => `<nav class="crumbs" aria-label="breadcrumb"><a href="#gallery">${esc(lv(S.settings.name))}</a>${x.map(s=>`${ic('chev','flip s')}${s}`).join('')}</nav>`;

/* ================= a design's picture and card ================= */
function scene(L, {hot=false, cls='', sizes}={}){
  const items=lookItems(L), idx=id=>items.findIndex(i=>i.id===id)+1;
  if(hasImg(L)){
    const dots = hot ? Object.entries(L.hotspots||{}).filter(([id])=>items.some(i=>i.id==id||i.was==id)).map(([id,[x,y]])=>{
      const cur = items.find(i=>i.id==id||i.was==id).id;
      return `<button class="dot num" style="left:${Number(x)}%;top:${Number(y)}%" data-dot="${cur}" data-x="${Number(x)}" data-y="${Number(y)}" aria-label="${esc(pname(P(cur)))}">${nf(idx(cur))}</button>`}).join('') : '';
    return `<div class="scene ${cls}">${picImg(smallPic(L), L.image, {alt:lv(L.title), eager:hot, ...(hot?{sizes:'(max-width:980px) 94vw, 720px'}:sizes?{sizes}:{})})}<span class="badge-p badge-ai">${ic('spark','s')}${L.imageSrc==='upload'?L10().upImg:L10().aiImg}</span>${dots}</div>`;
  }
  const h=pimg(heroOf(L),'l');
  return `<div class="scene pending ${cls}">${h?`<img src="${h}" alt="${esc(lv(L.title))}" loading="lazy" decoding="async">`:''}<span class="veil"></span><span class="badge-p">${ic('image','s')}${hot?L10().pending:L10().pendingS}</span></div>`;
}
function lookCard(L){
  const items=lookItems(L), fav=S.favs.has(L.id), id=esc(L.id);
  return `<article class="card" data-card="${id}">
    <div class="media">${scene(L)}</div>
    <button class="icon-btn fav" data-fav="${id}" aria-pressed="${fav}" aria-label="${fav?L10().savedL:L10().saveL}">${ic('heart','fillable')}</button>
    <div class="body">
      <div class="row" style="gap:6px"><span class="tag b-green">${esc(labelOf(L))}</span></div>
      <h3><a href="#look-${id}">${esc(lv(L.title))}</a></h3>
      <div class="row between"><div class="thumbs">${items.slice(0,5).map(it=>`<img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async">`).join('')}<span>${L10().pieces(nf(items.length))}</span></div><span class="xs muted">${L10().makers(makersOf(L).length)}</span></div>
      <div class="price-row"><span class="lbl">${L10().lookPrice}</span><span class="p">${money(lookTotal(L))}</span></div>
    </div></article>`;
}


/* ================= the first page: its sections (decision 28 — the words and the order are home.js's) ================= */
const tx = o => (o ? (isAr() ? o.ar : o.en||o.ar)||'' : '');
const pageSize = () => (window.innerWidth<700?8:12);
// a button of the first page and where it goes: the studio, the designs, a room, a design, or a page of the store
const GO_ICON={'studio:room':'room','studio:piece':'pin',designs:'grid'};
function homeBtn(c, cls){
  const to=c.to||'', words=esc(tx(c.text)); if(c.on===false||!words||!to) return '';
  if(to==='studio:room'||to==='studio:piece') return `<button class="btn ${cls} btn-l" data-st-start="${to.slice(7)}">${ic(GO_ICON[to])}${words}</button>`;
  const [href,icon]=to==='designs'?['#designs','grid']:to.startsWith('room:')?['#room-'+to.slice(5),'room']:to.startsWith('look:')?['#look-'+to.slice(5),'spark']:/^https:\/\/(www\.)?ibtekr\.club(\/|$)/.test(to)?[to,'store']:['',''];
  return href?`<a class="btn ${cls} btn-l" href="${esc(href)}">${ic(icon)}${words}</a>`:'';
}
const secHead = (t, extra='') => (tx(t.title)||tx(t.sub)||extra ? `<div class="sec-head"><div>${tx(t.title)?`<h2>${esc(tx(t.title))}</h2>`:''}${tx(t.sub)?`<p class="small muted">${esc(tx(t.sub))}</p>`:''}</div>${extra}</div>` : '');
// the picture of the first page: the team's choice, else the first design with one — with that design's main piece over it
function heroArt(x){
  const pic=chosenPic(x.img)||designPic(), L=pic&&pic[2], p=x.card&&L?P(heroOf(L)):null;
  if(!pic){ const f=visible()[0], h=f&&pimg(heroOf(f),'l'); return h?`<div class="hero-art"><div class="hero-pic"><img src="${h}" alt="" decoding="async"></div></div>`:''; }
  return `<div class="hero-art"><div class="hero-pic">${L?`<a href="#look-${esc(L.id)}" aria-label="${esc(lv(L.title))}">`:''}${picImg(pic[0],pic[1],{sizes:'(max-width:900px) 94vw, 560px',eager:true})}${L?'</a>':''}</div>
    ${p?`<div class="hero-card" aria-hidden="true"><img src="${pimg(p.id)}" alt=""><div><b>${esc(pname(p))}</b>${p.dims?`<span class="xs muted num">${dimTxt(p)}</span>`:''}<span class="pr">${money(p.price)}</span></div></div>`:''}</div>`;
}
// the rooms on show: the team's list, less the ones it hid here and the ones with no design yet
const homeRooms = h => roomOpts().map(o=>({v:o.v, on:(h.rooms.items.find(r=>r.v===o.v)||{}).on!==false, n:visible().filter(L=>L.room===o.v).length})).filter(r=>r.on&&r.n);
// the designs of the picked room (or all) in the picked order; the team's own order = the ones it put first, then one of every room in turn
function designList(h){
  const list=visible().filter(L=>S.filter==='all'||L.room===S.filter);
  if(S.sort==='low') return list.sort((a,b)=>lookTotal(a)-lookTotal(b));
  if(S.sort==='high') return list.sort((a,b)=>lookTotal(b)-lookTotal(a));
  if(S.sort==='pieces') return list.sort((a,b)=>b.items.length-a.items.length);
  const first=h.designs.first.map(id=>list.find(L=>L.id===id)).filter(Boolean), rest=list.filter(L=>!first.includes(L));
  if(S.filter!=='all') return first.concat(rest);
  const by=new Map(); rest.forEach(L=>{ if(!by.has(L.room)) by.set(L.room,[]); by.get(L.room).push(L); });
  const out=[]; while(out.length<rest.length) for(const g of by.values()) if(g.length) out.push(g.shift());
  return first.concat(out);
}
const savedChip = () => { const n=S.favs.size; return `<a class="chip saved-chip" href="#saved">${ic('heart','s')}${L10().saved}${n?` <b class="num">${nf(n)}</b>`:''}</a>`; };
const SECTIONS={
  hero(h){
    const t=L10(), x=h.hero, isF=S.exp==='fashion', art=heroArt(x), btns=isF?'':homeBtn(x.cta1,'btn-gold')+homeBtn(x.cta2,'btn-line');
    return `<section class="hero${art?'':' no-art'}" data-sec="hero"><div class="wrap"><div>
      ${tx(x.eyebrow)?`<span class="eyebrow">${MOTIF} ${esc(tx(x.eyebrow))}</span>`:''}
      <h1>${esc(tx(x.title)||lv(S.settings.name))}${tx(x.title2)?`<em>${esc(tx(x.title2))}</em>`:''}</h1>${tx(x.lead)?`<p class="lead">${esc(tx(x.lead))}</p>`:''}
      ${S.settings.fashion!=='hidden'?`<div class="exp-tabs" role="tablist"><button role="tab" aria-selected="${!isF}" data-exp="room">${ic('room')}${t.furnTab}</button><button role="tab" aria-selected="${isF}" data-exp="fashion">${ic('bag')}${t.fashionSoon} <span class="tag b-gold">${t.soonTag}</span></button></div>`:''}
      ${btns?`<div class="row hero-go">${btns}</div>`:''}</div>${art}</div></section>`;
  },
  tiers(h){
    const T=tiersNow(); if(!T.length) return '';
    return `<section class="wrap hsec" data-sec="tiers"><div class="tiers-strip" role="note">${tx(h.tiers.title)?`<b>${ic('tag','s')} ${esc(tx(h.tiers.title))}</b>`:''}
      <div class="tiers-chips">${T.map(t=>`<span class="tier-chip"><span class="num">${isAr()?'من':'From'} ${money(t.min)}</span><b class="num">${nf(t.pct)}٪</b></span>`).join('')}</div></div></section>`;
  },
  how(h){
    const steps=h.how.steps.filter(s=>tx(s.title)||tx(s.text)); if(!steps.length) return '';
    return `<section class="wrap hsec" data-sec="how"><div class="how">${steps.map((s,i)=>`<div><span class="n num">${nf(i+1)}</span><span><b>${esc(tx(s.title))}</b><span class="small muted">${esc(tx(s.text))}</span></span></div>`).join('')}</div></section>`;
  },
  rooms(h){
    const list=homeRooms(h); if(!list.length) return '';
    return `<section class="wrap hsec" data-sec="rooms" id="rooms">${secHead(h.rooms)}
      <div class="rooms">${list.map(r=>{ const u=roomPic(r.v); return `<a class="room" href="#room-${esc(r.v)}" ${S.filter===r.v?'aria-current="true"':''}><span class="room-p">${u?`<img src="${esc(u)}" alt="" loading="lazy" decoding="async">`:ic('room')}</span><span class="room-n"><b>${esc(roomName(r.v))}</b><span class="xs muted">${L10().designs(nf(r.n))}</span></span></a>`; }).join('')}</div></section>`;
  },
  designs(h){
    const t=L10(), all=designList(h), n=Math.min(all.length,Math.max(S.shown,pageSize())), room=S.filter==='all'?'':roomName(S.filter);
    return `<section class="wrap hsec" data-sec="designs" id="designs">${secHead(h.designs)}
      <div class="toolbar"><div class="row"><b class="num">${t.designs(nf(all.length))}</b>${S.filter==='all'?'':`<a class="chip on" href="#designs" aria-label="${esc(t.allDesigns)}">${esc(room||t.noRoom)} ${ic('close','s')}</a>`}</div>
        <div class="row">${savedChip()}<label class="row" style="gap:6px"><span class="small muted">${ic('sort','s')} ${t.sort}</span><select class="inp-s" id="sortSel">${Object.entries(t.sorts).map(([k,v])=>`<option value="${k}" ${S.sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div></div>
      ${all.length?`<div class="grid">${all.slice(0,n).map(L=>lookCard(L)).join('')}</div>${n<all.length?`<div class="see-more"><button class="btn btn-line btn-l" id="moreDesigns">${t.moreDesigns(nf(all.length-n))}</button></div>`:''}`
        :`<div class="empty box">${ic('room')}<b>${S.filter==='all'?t.noDesigns:t.noDesignsRoom}</b><div class="row"><button class="btn btn-gold" data-st-start="room">${ic('room')}${t.ctaRoom}</button>${S.filter==='all'?'':`<a class="btn btn-line" href="#designs">${t.allDesigns}</a>`}</div></div>`}</section>`;
  },
};
function bannerSec(b){
  if(!b) return ''; const pic=chosenPic(b.img);
  return `<section class="wrap hsec" data-sec="banner:${esc(b.id)}"><div class="ban ban-${esc(b.tone)}${pic?'':' no-pic'}"><div class="ban-t"><h2>${esc(tx(b.title))}</h2>${tx(b.text)?`<p>${esc(tx(b.text))}</p>`:''}${homeBtn({text:b.cta,to:b.to},b.tone==='green'?'btn-gold':'btn-green')}</div>
    ${pic?`<div class="ban-p">${picImg(pic[0],pic[1],{sizes:'(max-width:760px) 94vw, 560px'})}</div>`:''}</div></section>`;
}
const fashionSoon = () => { const t=L10(); return `<section class="wrap hsec" data-sec="fashion"><div class="box soonpanel"><span class="tag b-gold">${t.soonTag}</span><h2>${t.fsTitle}</h2><p class="lead">${t.fsLead}</p>
  <ol>${t.fsSteps.map(s=>`<li>${s}</li>`).join('')}</ol><button class="btn btn-gold" id="notifyMe">${ic('heart','s')}${t.notify}</button></div></section>`; };
const drawSec = (h,k) => k.startsWith('banner:') ? bannerSec(h.banners.find(b=>'banner:'+b.id===k)) : SECTIONS[k] ? SECTIONS[k](h) : '';
function renderGallery(){
  const h=IBImagineHome.of(S.home); if(S.settings.fashion==='hidden') S.exp='room';
  app.innerHTML=(S.exp==='fashion' ? SECTIONS.hero(h)+fashionSoon() : h.order.filter(k=>!h.off.includes(k)).map(k=>drawSec(h,k)).join(''))+ownEnd();
}
// one section drawn again in its place (the rest of the page stays as it is)
function redrawSec(k){ const el=F.q(`[data-sec="${k}"]`); if(!el) return false; el.outerHTML=drawSec(IBImagineHome.of(S.home),k); return true; }

function renderSaved(){
  const list=S.looks.filter(l=>S.favs.has(l.id)&&isPub(l)), mine=myDesigns(), t=L10(); if(mine.length) ensureShelf();
  app.innerHTML=`<div class="wrap page">${crumbs(`<span>${t.saved}</span>`)}
   ${mine.length||!list.length?`<section class="section"><div class="sec-head"><h2>${t.myDesigns} <span class="muted num small">(${nf(mine.length)})</span></h2></div>${mine.length?`<div class="grid">${mine.map((d,i)=>myCard(d,i)).join('')}</div>`:`<div class="empty box">${ic('room')}<p class="small">${t.noMy}</p><button class="btn btn-gold" data-st-start="room">${ic('room')}${t.ctaRoom}</button></div>`}</section>`:''}
   <section class="section"><div class="sec-head"><h2>${t.saved} <span class="muted num small">(${nf(list.length)})</span></h2></div>
   ${list.length?`<div class="grid">${list.map(L=>lookCard(L)).join('')}</div>`:`<div class="empty box">${ic('heart')}<b>${t.savedEmpty}</b><p class="small">${t.savedEmptyS}</p><a class="btn btn-line" href="#designs">${t.allDesigns}</a></div>`}</section></div>`+ownEnd();
}

const PROFILE={boho:{ar:'بتحب الخامات الطبيعية والشغل اليدوي الواضح: مكرمية وخوص وألوان دافية، والمكان عندك لازم يبقى مريح ومليان حكايات.',en:'You love natural materials and visible handwork: macrame, rattan and warm tones. Your space should feel cosy and full of stories.'},
 natural:{ar:'بترتاح للخشب والبامبو والخيزران والضوء الطبيعي. ألوان هادية وقطع بسيطة متينة.',en:'Wood, bamboo, rattan and daylight put you at ease. Calm colours and simple, sturdy pieces.'},
 modern:{ar:'بتحب الخطوط النضيفة والمساحات المفتوحة مع لمسة يدوية واحدة تعمل فرق.',en:'Clean lines and open space, with one handmade touch that makes the difference.'},
 minimal:{ar:'أقل قطع بأحسن جودة. ألوان فاتحة وهدوء في كل ركن.',en:'Fewer, better pieces. Light colours and calm in every corner.'},
 rustic:{ar:'دفا الريف: خشب خام، صوف، وقطع شايلة روح المكان.',en:'Countryside warmth: raw wood, wool and pieces with character.'},
 heritage:{ar:'بتحب الروح المصرية: بردي ونحاس وتطريز وخامات من أرضنا.',en:'You love the Egyptian spirit: papyrus, brass, embroidery and local materials.'},
 classic:{ar:'أناقة مش بتقدم: تفاصيل محسوبة وقطع تعيش سنين.',en:'Timeless elegance: considered details and pieces that last.'},
 modest:{ar:'ستايل محتشم وأنيق، بقطع واسعة وتفاصيل تطريز هادية.',en:'Modest and elegant, with flowing cuts and quiet embroidery.'},
 casual:{ar:'عملي ومريح لليوم كله، مع قطعة هاند ميد تميّزك.',en:'Practical and comfortable all day, with one handmade piece that stands out.'},
 bold:{ar:'بتحب الألوان والقطع اللي بتلفت النظر، والهاند ميد عندك هو البطل.',en:'You love colour and statement pieces; handmade is the hero.'}};

/* ================= sheets ================= */
let onLayerClose=null; // someone waits for what the sheet is asked (the colour picker — site-cart.js)
const closeLayer = () => { layer.innerHTML=''; delete layer.dataset.look; const f=onLayerClose; onLayerClose=null; if(f) f(); };
// a sheet over the page: the keyboard starts inside it (Esc closes it — the key listener below)
function openLayer(html){ layer.innerHTML=html; const d=layer.querySelector('[role=dialog],[role=alertdialog]'); if(d){ d.tabIndex=-1; d.focus({preventScroll:true}); } }
const sheetHead = (id, title, sub) => `<div class="sheet-head"><div class="row between"><div><h2 id="${id}">${title}</h2>${sub?`<p class="small muted">${sub}</p>`:''}</div><button class="icon-btn" data-close aria-label="${isAr()?'اقفل':'Close'}">${ic('close')}</button></div></div>`;

/* ================= look page ================= */
function selFor(L){ if(!S.sel[L.id]){ S.sel[L.id]={}; } const sel=S.sel[L.id]; lookItems(L).forEach(it=>{ if(!sel[it.id]) sel[it.id]={on:!isOOS(it.id), qty:it.qty} }); return sel; }
const pickedOf = L => { const sel=selFor(L); return lookItems(L).filter(it=>sel[it.id].on&&!isOOS(it.id)).map(it=>({id:it.id,qty:sel[it.id].qty})); };
const totalOf = its => ({sub:its.reduce((s,it)=>s+P(it.id).price*it.qty,0), n:its.reduce((s,it)=>s+it.qty,0)});
const GROUPS=['furniture','lighting','textiles','decor','clothes','bags','accessories'];
function lookPanel(L){
  const items=lookItems(L), sel=selFor(L), groups={}; items.forEach(it=>{ const g=GROUPS.includes(P(it.id).group)?P(it.id).group:'decor'; (groups[g]=groups[g]||[]).push(it) });
  return `<div class="panel-h"><h2>${L10().inLook(nf(items.length))}</h2><button class="btn btn-ghost btn-s" id="selAll">${L10().selectAll}</button></div>
    ${GROUPS.filter(g=>groups[g]).map(g=>`<div class="grp"><h3>${L10().groups[g]}</h3>${groups[g].map(it=>itemRow(L,it,sel,items.indexOf(it)+1)).join('')}</div>`).join('')}
    <div class="sum" id="sum">${sumHTML(L,totalOf(pickedOf(L)))}</div>`;
}
const stickyBuy = (sub, n, attr) => `<div class="sticky-buy"><div><div class="xs muted">${L10().total}</div><b>${money(sub)}</b></div><button class="btn btn-gold btn-l" ${attr} ${n?'':'disabled'}>${ic('cart')}${L10().addN(nf(n))}</button></div>`;
function renderLook(id){
  const L=lookById(id); if(!L){ go('gallery'); return }
  const items=lookItems(L), fav=S.favs.has(L.id), tt=totalOf(pickedOf(L)), t=L10();
  const sim=visible().filter(x=>x.id!==L.id).map(x=>({x,s:(x.room===L.room?3:0)+(x.styles||[]).filter(v=>(L.styles||[]).includes(v)).length})).sort((a,b)=>b.s-a.s).slice(0,4).map(o=>o.x);
  app.innerHTML=`<div class="wrap page has-sticky">
    ${crumbs(`<a href="#room-${esc(L.room)}">${esc(labelOf(L))}</a>`,`<span>${esc(lv(L.title))}</span>`)}
    <div class="look">
      <div class="stack">
        <div class="rel" id="sceneWrap">${scene(L,{hot:true})}</div>
        <div><div class="row between"><span class="lbl">${t.inPhoto}</span>${hasImg(L)&&Object.keys(L.hotspots||{}).length?`<span class="xs muted">${ic('pin','s')} ${t.tapDot}</span>`:''}</div>
          <div class="strip">${items.map((it,k)=>`<button data-jump="${it.id}" aria-label="${esc(pname(P(it.id)))}"><img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(k+1)}</span></button>`).join('')}</div></div>
        <div class="row between look-t">
          <div><span class="tag b-green">${esc(labelOf(L))}</span><h1>${esc(lv(L.title))}</h1></div>
          <div class="row"><button class="icon-btn" data-fav="${esc(L.id)}" aria-pressed="${fav}" aria-label="${fav?t.savedL:t.saveL}">${ic('heart','fillable')}</button>
            <button class="btn btn-line" id="copyLink">${ic('copy')}${t.copy}</button>
            <a class="btn btn-line" href="https://wa.me/?text=${encodeURIComponent(lv(L.title)+' '+pageUrl('look-'+L.id))}" target="_blank" rel="noopener">${ic('share')}${t.share}</a></div></div>
        ${lv(L.desc)?`<p class="desc">${esc(lv(L.desc))}</p>`:''}
        <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p>
      </div>
      <aside class="panel" aria-label="${t.inLook(items.length)}">${lookPanel(L)}</aside>
    </div>
    <section class="section"><div class="sec-head"><div><h2>${t.makersT}</h2><p class="small muted">${t.makersS}</p></div></div>
      <div class="makers">${makersOf(L).filter(Boolean).map(m=>{const its=items.filter(it=>P(it.id).maker===m);
        return `<div class="maker"><div class="row" style="flex-wrap:nowrap"><span class="av">${esc(m.trim()[0].toUpperCase())}</span><div><b class="ltr" style="display:block">${esc(m)}</b><span class="small muted">${t.hereN(nf(its.length))}</span></div></div>
        <div class="ths">${its.slice(0,5).map(it=>`<img src="${pimg(it.id)}" alt="${esc(pname(P(it.id)))}" loading="lazy" decoding="async">`).join('')}</div></div>`}).join('')}</div></section>
    ${sim.length?`<section class="section"><div class="sec-head"><h2>${t.similar}</h2></div><div class="row-scroll">${sim.map(x=>lookCard(x)).join('')}</div></section>`:''}
  </div>${stickyBuy(tt.sub,tt.n,'data-addlook')}`+ownEnd();
}
// a tick, a quantity: the list and the totals only — the picture stays
function redrawPanel(L){ const a=F.q('aside.panel'), b=F.q('.sticky-buy'), tt=totalOf(pickedOf(L)); if(!a||!b) return render(); a.innerHTML=lookPanel(L); b.outerHTML=stickyBuy(tt.sub,tt.n,'data-addlook'); }
const waLink = text => `https://wa.me/${String(S.settings.whatsapp||'').replace(/\D/g,'')}?text=${encodeURIComponent(text)}`;
function sumHTML(L,tt){
  const items=pickedOf(L), text=(isAr()?`أهلاً، عايز أطلب تصميم «${lv(L.title)}» من تخيّل مع ابتكر:\n`:`Hi, I'd like to order the "${lv(L.title)}" design from Imagine with Ibtekr:\n`)+items.map(it=>`- ${pname(P(it.id))} ×${it.qty}`).join('\n')+'\n'+pageUrl('look-'+L.id);
  return `<div class="ln"><span>${L10().subtotal} (<span class="num">${nf(tt.n)}</span>)</span><span>${money(tt.sub)}</span></div>
    ${tierHint(tt.sub)}
    <div class="ln tot"><span>${L10().total}</span><span>${money(tt.sub)}</span></div>
    <div class="btns"><a class="wa" href="${waLink(text)}" target="_blank" rel="noopener">${ic('wa')}${L10().waOrder}</a>
      <button class="btn btn-gold" data-addlook ${tt.n?'':'disabled'}>${ic('cart')}${L10().addN(nf(tt.n))}</button></div>
    <div class="hint">${ic('store','s')} <span>${L10().shipNote(nf(makersOf(L).length))}</span></div>
    <div class="hint">${L10().waNum}: <span class="ltr">+${esc(String(S.settings.whatsapp||'').replace(/\D/g,''))}</span></div>`;
}
function itemRow(L,it,sel,n){
  const p=P(it.id), s=sel[it.id], oos=isOOS(it.id), alt=oos&&S.settings.oos==='alt'?altOf(L,it.id):null;
  return `<div class="item ${oos?'oos':''}" id="row-${it.id}">
    <label class="ckw"><input type="checkbox" class="ck" data-ck="${it.id}" ${s.on&&!oos?'checked':''} ${oos?'disabled':''} aria-label="${esc(pname(p))}"></label>
    <div class="th"><img src="${pimg(it.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(n)}</span></div>
    <div><div class="nm"><a href="${esc(purl(p))}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
      ${p.maker?`<div class="mk">${ic('store','s')} <span>${L10().by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>`:''}${optLine(p)}
      <div class="bot">${oos?`<span class="tag b-err">${L10().oos}</span>`:`<span class="pr">${priceOf(p)}${p.regular?`<s>${money(p.regular)}</s>`:''}</span>`}
        <span class="row" style="gap:8px">${oos?'':`<button class="swap" data-swap="${it.id}">${ic('swap','s')}${L10().swap}</button><span class="qty" role="group" aria-label="${L10().qtyL}"><button data-dq="${it.id}" data-d="-1" aria-label="−">${ic('minus','s')}</button><span class="num">${nf(s.qty)}</span><button data-dq="${it.id}" data-d="1" aria-label="+">${ic('plus','s')}</button></span>`}</span></div>
      ${it.was?`<div class="mk" style="color:var(--ok);margin-top:4px">${ic('check','s')} ${L10().replaced}</div>`:''}</div>
    ${alt?`<div class="alt"><img src="${pimg(alt.id)}" alt=""><div><b>${L10().altSug}</b>${esc(pname(alt))} · ${money(alt.price)}</div><button class="btn btn-line btn-s" data-rep="${it.was||it.id}" data-to="${alt.id}">${L10().replace}</button></div>`:''}
  </div>`;
}
function openSwap(L, pid){
  const cur=P(pid), t=L10(), alts=onSale().filter(p=>p.cat&&p.cat===cur.cat&&p.id!==pid).slice(0,8);
  openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swt">${sheetHead('swt',t.swapTitle,t.swapSub+(node(cur.cat)?' · '+esc(lv(node(cur.cat))):''))}
   <div class="sheet-body"><div class="alts"><button aria-pressed="true" disabled><img src="${pimg(pid)}" alt=""><span><b>${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span></span><span class="tag b-green">${t.current}</span></button>
   ${alts.map(a=>altRow(a,cur,`data-pickalt="${a.id}" data-from="${pid}"`)).join('')||`<p class="small muted">${t.noAlts}</p>`}</div></div></div></div>`);
  layer.dataset.look=L.id;
}
function altRow(a, cur, attr){ const d=a.price-cur.price; return `<button ${attr}><img src="${pimg(a.id)}" alt="" loading="lazy"><span><b>${esc(pname(a))}</b><span class="mk ltr">${esc(a.maker)}</span>${a.dims?`<span class="size-t">${dimTxt(a)}</span>`:''}<span class="pr">${money(a.price)}</span></span><span class="diff ${d>0?'up':'down'} num">${d>0?'+':'−'}${nf(Math.abs(d))}</span></button>`; }
const closePops = () => { F.qa('.scene .pop').forEach(p=>p.remove()); F.qa('.dot.on').forEach(d=>d.classList.remove('on')); };
function showPop(btn){
  closePops();
  const L=lookById(route().slice(5)), pid=+btn.dataset.dot, p=P(pid), sel=selFor(L), x=+btn.dataset.x, y=+btn.dataset.y;
  const body=`<div class="top"><img src="${pimg(pid)}" alt=""><div><b>${esc(pname(p))}</b><span class="mk ltr">${esc(p.maker)}</span><div class="pr">${money(p.price)}</div></div></div>
    <div class="row"><label class="switch small"><input type="checkbox" data-ck="${pid}" ${sel[pid]?.on?'checked':''}> ${L10().inSel}</label><a class="small" href="${esc(purl(p))}" target="_blank" rel="noopener" style="margin-inline-start:auto">${L10().viewP}</a></div>`;
  if(window.innerWidth<640){ openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(pname(p))}"><div class="sheet-body pop in-sheet">${body}<button class="btn btn-line" data-close>${isAr()?'تمام':'Done'}</button></div></div></div>`); return }
  btn.classList.add('on');
  const el=document.createElement('div'); el.className='pop'; el.setAttribute('role','dialog'); el.setAttribute('aria-label',pname(p));
  el.style.left=`clamp(8px, calc(${x}% - 120px), calc(100% - 248px))`; el.style[y>55?'bottom':'top']=y>55?`calc(${100-y}% + 22px)`:`calc(${y}% + 22px)`;
  el.innerHTML=body; btn.closest('.scene').appendChild(el);
}

/* ================= cart (a page of our own — inside the store its own cart takes over: site-cart.js) ================= */
function addToCart(items, lookId){ items.forEach(({id,qty})=>{ const ex=S.cart.find(c=>c.id===id&&c.look===lookId); if(ex) ex.qty+=qty; else S.cart.push({id,qty,look:lookId||null}) }); persist(); }
// every «أضف للعربة» on the page: the pieces [{ id, qty }], the design they come from, and the button that was pressed
let buy = async (all, lookId) => {
  const items=all.filter(it=>!P(it.id).opts), left=all.filter(it=>P(it.id).opts); // a colour or a size is picked on the store itself
  if(left.length) toast(L10().optsOwn(left.map(it=>pname(P(it.id))).join('، ')), 7000);
  if(!items.length) return; addToCart(items, lookId||null); if(!left.length) toast(items.length===1&&items[0].qty===1?L10().addedOne:L10().added(nf(items.reduce((s,i)=>s+i.qty,0))));
  const b=F.id('cartBtn'); if(b) b.querySelector('.count-b').textContent=nf(cartCount()); else { const e=F.q('.own-end'); if(e) e.insertAdjacentHTML('beforebegin',ownEnd().split('<div class="wrap own-end">')[0]); }
};
// the cart's one discount (decision 16 — صفوت «رقم ٣»): the highest fixed value its total reaches (the site's coupon imagine-<min>)
function cartDiscount(){
  let sub=0; S.cart.forEach(c=>{ if(P(c.id)&&!P(c.id).oos) sub+=P(c.id).price*c.qty; });
  const T=tiersNow(), i=cartTierAt(sub); if(i<0) return null;
  return {tier:T[i], pct:T[i].pct, disc:sub*T[i].pct/100};
}
function renderCart(){
  const items=S.cart.filter(c=>P(c.id)), sub=items.reduce((s,c)=>s+P(c.id).price*c.qty,0), d=cartDiscount(), off=d?d.disc:0;
  openLayer(`<div class="scrim" data-close-scrim style="place-items:stretch"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="ct">
   <div class="hd"><h2 id="ct">${L10().cart} <span class="muted num">(${nf(items.reduce((s,c)=>s+c.qty,0))})</span></h2><button class="icon-btn" data-close aria-label="${isAr()?'اقفل':'Close'}">${ic('close')}</button></div>
   <div class="bd">${items.length?items.map(c=>{const p=P(c.id),L=c.look&&lookById(c.look),i=S.cart.indexOf(c);return `<div class="ci"><img src="${pimg(c.id)}" alt=""><div><div class="nm">${esc(pname(p))}</div><div class="xs muted">${L?`${ic('spark','s')} ${esc(lv(L.title))} · `:''}<span class="num">×${nf(c.qty)}</span></div><div class="small pr">${money(p.price*c.qty)}</div></div><button class="btn btn-ghost btn-s" data-rm="${i}">${L10().remove}</button></div>`}).join(''):`<div class="empty">${ic('cart')}<b>${L10().cartEmpty}</b><p class="small">${L10().cartEmptyS}</p></div>`}</div>
   ${items.length?`<div class="ft"><div class="ln row between"><span>${L10().subtotal}</span><span>${money(sub)}</span></div>${off?`<div class="row between" style="color:var(--ok);font-weight:700"><span>${isAr()?`خصم السلة ${nf(d.pct)}٪`:`Cart discount ${nf(d.pct)}%`}</span><span>− ${money(off)}</span></div>`:''}${tierHint(sub,true)}<div class="row between ft-t"><span>${L10().total}</span><span>${money(sub-off)}</span></div><button class="btn btn-gold btn-l" id="checkout">${L10().checkout}</button></div>`:''}
  </aside>`);
}
let toastT; function toast(msg, ms){ const el=F.id('toast'); clearTimeout(toastT); el.textContent=msg; el.hidden=false; toastT=setTimeout(()=>{ el.hidden=true; }, ms||2800); }

/* ================= render and the page's own addresses (decision 27) ================= */
function render(){
  if(!S.data) return; applyLang(); F.title(lv(S.settings.name)); const r=route();
  if(r.startsWith('look-')) renderLook(r.slice(5));
  else if(r==='saved') renderSaved();
  else if(r==='studio') renderStudio();
  else if(r==='studio-room') renderStudioRoom();
  else if(r==='studio-piece') renderStudioPiece();
  else if(r==='piece'){ S.st=ST0(); S.st.path='piece'; history.replaceState(null,'','#studio'); at='studio'; renderStudio(); } // «قطعة لأوضة عندي» as a link
  else { S.filter=r.startsWith('room-')?r.slice(5):'all'; renderGallery(); }
  F.bars();
}
// where the eye lands after a move: a room's (or all) designs, the first page where it was left, anything else at its start
function land(r, was){
  if(r==='designs'||r.startsWith('room-')) return F.to(F.id('designs')||F.id('rooms'));
  if(r==='gallery'&&was&&!isHome(was)&&S.homeY!=null) return F.back(S.homeY);
  F.top();
}
let at=route();
window.addEventListener('scroll', ()=>{ if(isHome(at)&&isHome(route())) S.homeY=F.y(); }, {passive:true});
window.addEventListener('hashchange', ()=>{
  const was=at; at=route(); if(at===was||!S.data) return; closeLayer(); S.shown=0;
  // from room to room on the first page: its two sections change, the rest stays under the eye
  if(isHome(at)&&isHome(was)&&S.exp!=='fashion'&&F.q('[data-sec="designs"]')){ S.filter=at.startsWith('room-')?at.slice(5):'all'; redrawSec('rooms'); redrawSec('designs'); if(at!=='gallery') F.to(F.id('designs'),true); }
  else { render(); land(at, was); }
  IBImagineBoot.route();
});

/* ================= events ================= */
function readImage(file, cb){
  const fr=new FileReader(); fr.onload=()=>{ const im=new Image(); im.onload=()=>{ const max=1500, k=Math.min(1,max/Math.max(im.width,im.height)); const c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); c.getContext('2d').drawImage(im,0,0,c.width,c.height); cb(c.toDataURL('image/jpeg',.82)); }; im.onerror=()=>toast(L10().badPhoto); im.src=fr.result; }; fr.readAsDataURL(file);
}
F.on('click', e=>{
  if(!e.target.closest('.menu,[data-menu]')) F.qa('.menu').forEach(m=>m.remove());
  if(!e.target.closest('.pop,.dot')) closePops();
  if(e.target.matches('[data-close-scrim]')){ closeLayer(); return }
  const t=e.target.closest('button,a'); if(!t) return; const d=t.dataset;
  // a link of ours to where we already are (a room picked twice) moves the page there again
  const h=t.tagName==='A'&&t.getAttribute('href'); if(h&&h[0]==='#'&&h===location.hash){ e.preventDefault(); land(route()); return }
  if(t.id==='langBtn'){ S.lang=isAr()?'en':'ar'; byLang(); persist(); render(); return }
  if('close' in d){ closeLayer(); return }
  if(d.exp){ S.exp=d.exp; render(); return }
  if(t.id==='moreDesigns'){ S.shown=Math.max(S.shown,pageSize())+pageSize(); redrawSec('designs'); return }
  if(d.fav){ e.preventDefault(); const on=!S.favs.has(d.fav); if(on) S.favs.add(d.fav); else S.favs.delete(d.fav); persist(); toast(on?L10().savedL:L10().unsaved);
    if(route()==='saved'){ render(); return }
    F.qa('[data-fav]').filter(b=>b.dataset.fav===d.fav).forEach(b=>{ b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',on?L10().savedL:L10().saveL); }); const c=F.q('.saved-chip'); if(c) c.outerHTML=savedChip(); return }
  if(t.id==='cartBtn'){ renderCart(); return }
  if(d.rm!==undefined){ S.cart.splice(+d.rm,1); persist(); render(); renderCart(); return }
  // look page
  if(route().startsWith('look-')){
    const L=lookById(route().slice(5)); if(!L) return; const sel=selFor(L);
    if(d.dot){ showPop(t); return }
    if(d.jump){ const row=F.id('row-'+d.jump); row?.scrollIntoView({behavior:'smooth',block:'center'}); row?.classList.add('lit'); setTimeout(()=>row?.classList.remove('lit'),1600); return }
    if(t.id==='selAll'){ lookItems(L).forEach(it=>{ if(!isOOS(it.id)) sel[it.id].on=true }); redrawPanel(L); return }
    if(d.dq){ const s=sel[d.dq]; s.qty=Math.max(1,Math.min(99,s.qty+ +d.d)); redrawPanel(L); return }
    if(d.swap){ openSwap(L,+d.swap); return }
    if(d.rep){ S.replaced[L.id]={...(S.replaced[L.id]||{}),[+d.rep]:+d.to}; persist(); toast(L10().replaced); render(); return }
    if(d.pickalt){ const from=+d.from, orig=(lookItems(L).find(i=>i.id===from)||{}).was||from; S.replaced[L.id]={...(S.replaced[L.id]||{}),[orig]:+d.pickalt}; persist(); closeLayer(); toast(L10().replaced); render(); return }
    if('addlook' in d){ buy(pickedOf(L),L.id,t); return }
    if(t.id==='copyLink'){ const u=pageUrl('look-'+L.id); F.copy(u).then(ok=>toast(ok?L10().copied:u, ok?0:9000)); return }
  }
  if(d.add1){ buy([{id:+d.add1,qty:1}],null,t); return }
});
// a control pressed from the keyboard keeps its place when the page draws itself again
const placeOf = el => { if(el.id) return '#'+CSS.escape(el.id); const a=[...el.attributes].find(x=>x.name.startsWith('data-')); return a ? `[${a.name}="${CSS.escape(a.value)}"]` : ''; };
F.on('click', e=>{ if(e.detail!==0) return; const t=e.target.closest('button,input,select'), k=t&&placeOf(t); if(k) setTimeout(()=>{ if(t.isConnected) return; const b=F.q(k); if(b) b.focus({preventScroll:true}); },0); }, true);
document.addEventListener('keydown', e=>{ if(e.key!=='Escape') return; if(layer.innerHTML) closeLayer(); closePops(); F.qa('.menu').forEach(m=>m.remove()); }); // wherever the keyboard is
F.on('change', e=>{
  const t=e.target, d=t.dataset;
  if(d.ck){ const L=lookById(route().slice(5)); if(!L) return; selFor(L)[d.ck].on=t.checked; redrawPanel(L); return }
  if(t.id==='sortSel'){ S.sort=t.value; S.shown=0; redrawSec('designs'); return }
});

/* ================== STUDIO MODULE ================== */
Object.assign(T.ar,{
  furnTab:'الأثاث', fashionSoon:'الفاشون', soonTag:'قريبًا',
  ctaRoom:'فرّش غرفة كاملة', studio:'فرّش أوضتك',
  fsTitle:'الفاشون جاي قريب', fsLead:'هتقدر تجرّب لوكات هاند ميد كاملة على شكل قريب منك قبل ما تشتري.',
  fsSteps:['تختار شكل افتراضي: الطول والعرض والوزن ولون البشرة والشعر','أو ترفع صورتك الحقيقية وهي اللي تتستخدم في الموكاب','تختار الستايل: فورمال أو سيمي فورمال أو كاجوال','ونطلّعلك اللوك المناسب لمقاساتك وتشتريه كله'],
  notify:'الفاشون يهمّني', notified:'شكرًا، وصلنا إنه يهمّك. تابعنا على ابتكر وهتعرف أول ما يتوفر.',
  stSteps:{room:'الغرفة',path:'نوع التصميم',details:'المقاسات والصورة',style:'الستايل',palette:'الألوان',budget:'الميزانية',spot:'صورة ومكان القطعة',cat:'القسم',product:'المنتج'},
  qRoom:'أنهي غرفة؟', qPath:'عايز تعمل إيه؟', pRoom:'فرّش الغرفة كاملة', pRoomS:'لحد ١٠ قطع متنسقة من عفش وسجاد وكوشنز وإضاءة وديكور، كلها على مقاس أوضتك.', pPiece:'قطعة لغرفة موجودة', pPieceS:'ارفع صورة أوضتك، حدد المكان، واختار قطعة وشوفها جوه أوضتك.',
  qDetails:'مقاسات الأوضة', presets:{s:'صغيرة',m:'متوسطة',l:'كبيرة'}, lenL:'الطول (متر)', widL:'العرض (متر)', areaL:'المساحة', sizeCls:{S:'أوضة صغيرة',M:'أوضة متوسطة',L:'أوضة كبيرة'}, piecesUp:n=>`لحد ${n} قطع`,
  photoT:'صورة أوضتك (اختياري)', photoS:'ارفع صورة للأوضة زي ما هي، وهنحط القطع جواها. لو ما رفعتش صورة هنعملك أوضة افتراضية بالمقاسات دي.', photoBtn:'ارفع صورة', photoPriv:'الصورة بتستخدم للتصميم بس، ومش بتتحفظ على السيرفر.', virtualRoom:'أوضة افتراضية', yourRoom:'صورة أوضتك',
  qStyle:'إيه الستايل اللي بتحبه؟', qPalette:'اختار ألوانك', paletteS:s=>`ألوان بتمشي مع ستايل ${s}`, productColors:'ألوان القطع',
  qBudget:'ميزانيتك قد إيه؟', budgetS:(n,a)=>`الرينج ده محسوب من أسعار ${n} منتج يناسبوا اختياراتك ومساحة أوضتك (${a}).`, budgetSP:n=>`الرينج ده محسوب من أسعار ${n} منتج في القسم اللي اخترته.`, avgB:'متوسط ميزانيتك', bTiers:['اقتصادي','متوسط','فاخر'], minL:'الحد الأدنى', maxL:'الحد الأقصى',
  qSpot:'صورة الأوضة ومكان القطعة', spotS:'ارفع صورة أوضتك (أو استخدم الأوضة الافتراضية)، ودوس على المكان اللي عايز القطعة تتحط فيه.', tapHere:'دوس على المكان', spotSet:'تمام، القطعة هتتحط هنا',
  qCat:'بتدوّر على إيه؟', allIn:'كل اللي في القسم ده', items:n=>arN(n,'منتج واحد','منتجين','منتجات','منتج'),
  qProduct:'اختار المنتج', productS:n=>`${arN(n,'منتج واحد','منتجين','منتجات','منتج')} في حدود ميزانيتك`, noProd:'مفيش منتجات في الميزانية دي. وسّع الميزانية أو اختار قسم تاني.',
  noShelf:'مقدرناش نحمّل المنتجات. اتأكد من النت وجرّب تاني.', noFit:'مالقيناش قطع على المقاس ده. جرّب مقاس أو ميزانية تانية.', again:'جرّب تاني',
  next:'التالي', back:'رجوع', design:'صمّم أوضتي', merge:'ادمج مع الغرفة', need:'اختار عشان تكمّل',
  genT:'بنجهّز أوضتك', genSteps:['بنقيس المساحة','بنختار القطع على المقاس','بننسّق الخامات والألوان','بنجهّز الصورة'], genPiece:['بنجهّز صورة أوضتك','بنقيس مكان القطعة','بندمج المنتج مع الأوضة'],
  resTitle:(r,s)=>`${r} · ${s}`, approxA:'معاينة تقريبية لتوزيع القطع', approxB:'الصورة الواقعية هتتولد بالذكاء الاصطناعي', approxP:'معاينة تقريبية · الدمج الواقعي بيتعمل بالذكاء الاصطناعي على صورة أوضتك',
  why:'ليه القطع دي لايقة على بعض', whyStyle:(n,t,s)=>`${n} من ${t} قطع ستايل ${s}`, whyMat:m=>`العفش كله خامة ${m}`, whyPal:c=>`ألوان الباليتة: ${c}`, whyMaker:(n,m)=>`${n} قطع من نفس الصانع ${m}`, whyFit:'كل القطع على مقاس أوضتك',
  secs:{furniture:'عفش',rugs:'سجاد',cushions:'كوشنز',lighting:'إضاءة',decor:'ديكور'}, sizeL:'المقاس', fits:'على المقاس', noSize:'مقاس غير محدد',
  another:'تشكيلة تانية', editSel:'عدّل الاختيارات', newDesign:'تصميم جديد', tryOther:'جرّب منتج تاني', moveSpot:'غيّر المكان', inBudget:'في ميزانيتك', overBudget:'أعلى من ميزانيتك',
  mats:{rattan:'خيزران وبامبو',fiber:'مكرمية وخيوط',wood:'خشب',metal:'معدن',mixed:'متنوع'}
});
Object.assign(T.en,{
  furnTab:'Furniture', fashionSoon:'Fashion', soonTag:'Soon',
  ctaRoom:'Furnish a whole room', studio:'Room studio',
  fsTitle:'Fashion is coming soon', fsLead:'You’ll be able to try complete handmade looks on a figure close to yours before you buy.',
  fsSteps:['Choose a virtual figure: height, width, weight, skin tone and hair','Or upload your real photo to use in the mock-up','Pick a style: formal, semi-formal or casual','Get the look that fits your measurements and buy it all'],
  notify:'I want this', notified:'Thanks, we’ve counted your interest. Follow Ibtekr to know when it’s live.',
  stSteps:{room:'Room',path:'Design type',details:'Size & photo',style:'Style',palette:'Colours',budget:'Budget',spot:'Photo & spot',cat:'Category',product:'Product'},
  qRoom:'Which room?', qPath:'What would you like to do?', pRoom:'Furnish the whole room', pRoomS:'Up to 10 matching pieces of furniture, rugs, cushions, lighting and decor, all sized for your room.', pPiece:'A piece for an existing room', pPieceS:'Upload a photo of your room, mark the spot, pick a piece and see it inside your room.',
  qDetails:'Room size', presets:{s:'Small',m:'Medium',l:'Large'}, lenL:'Length (m)', widL:'Width (m)', areaL:'Area', sizeCls:{S:'Small room',M:'Medium room',L:'Large room'}, piecesUp:n=>`Up to ${n} pieces`,
  photoT:'Photo of your room (optional)', photoS:'Upload a photo of the room as it is and we’ll place the pieces in it. Without a photo we’ll make a virtual room with these measurements.', photoBtn:'Upload a photo', photoPriv:'Your photo is used for the design only and isn’t stored on the server.', virtualRoom:'Virtual room', yourRoom:'Your room photo',
  qStyle:'Which style do you love?', qPalette:'Choose your colours', paletteS:s=>`Colours that go with ${s}`, productColors:'Product colours',
  qBudget:'What’s your budget?', budgetS:(n,a)=>`This range comes from the prices of ${n} products that fit your choices and room size (${a}).`, budgetSP:n=>`This range comes from the prices of ${n} products in the category you chose.`, avgB:'Your average budget', bTiers:['Value','Mid','Premium'], minL:'Minimum', maxL:'Maximum',
  qSpot:'Room photo and spot', spotS:'Upload a photo of your room (or use the virtual room) and tap where you want the piece.', tapHere:'Tap the spot', spotSet:'Got it, the piece goes here',
  qCat:'What are you looking for?', allIn:'Everything in this category', items:n=>enN(n,'product','products'),
  qProduct:'Choose the product', productS:n=>`${enN(n,'product','products')} within your budget`, noProd:'No products in this budget. Widen the budget or choose another category.',
  noShelf:'We couldn’t load the products. Check your connection and try again.', noFit:'We found no pieces for this size. Try another size or budget.', again:'Try again',
  next:'Next', back:'Back', design:'Design my room', merge:'Place it in my room', need:'Choose to continue',
  genT:'Preparing your room', genSteps:['Measuring the space','Choosing pieces that fit','Matching materials and colours','Preparing the image'], genPiece:['Preparing your room photo','Measuring the spot','Placing the product in the room'],
  resTitle:(r,s)=>`${r} · ${s}`, approxA:'Approximate layout preview', approxB:'the realistic image is AI-generated', approxP:'Approximate preview · the realistic blend is AI-generated on your room photo',
  why:'Why these pieces go together', whyStyle:(n,t,s)=>`${n} of ${t} pieces are ${s}`, whyMat:m=>`All furniture in ${m}`, whyPal:c=>`Palette colours: ${c}`, whyMaker:(n,m)=>`${n} pieces from the same maker, ${m}`, whyFit:'Every piece fits your room',
  secs:{furniture:'Furniture',rugs:'Rugs',cushions:'Cushions',lighting:'Lighting',decor:'Decor'}, sizeL:'Size', fits:'Fits', noSize:'Size not listed',
  another:'Another set', editSel:'Edit choices', newDesign:'New design', tryOther:'Try another product', moveSpot:'Change the spot', inBudget:'Within budget', overBudget:'Over budget',
  mats:{rattan:'rattan & bamboo',fiber:'macrame & fibre',wood:'wood',metal:'metal',mixed:'mixed'}
});

const CH=[4106,4105,4665], FL=[4112,4110,4109,4111], WL=[4748,4750], LS=[4744];
const RUG=[4041,4043,4042,4742,3855,3853], MAT=[4038,4040], CUSH=[5307,5309,5311,5313];
const WALLDEC=[3621,4049,3856,3623,3624,3622,3620,3744,5305,4762,3666,4062,4282,4296], OBJ=[4293,4292,240,270,239];
const R=(k,sec,cats,o={})=>Object.assign({k,sec,cats},o);
const ROLES0 = {
 living:{furn:[R('sofa','furniture',[4482],{main:1,ex:'outdoor|chair'}),R('coffee','furniture',[5015]),R('arm','furniture',[5298,5033,5035,5078],{ex:'outdoor|relaxation'}),R('side','furniture',[5018])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',FL)], decor:[R('wall','decor',WALLDEC),R('obj','decor',OBJ)]},
 bedroom:{furn:[R('bed','furniture',[5301],{main:1,bed:1}),R('night','furniture',[4596]),R('ward','furniture',[4624]),R('dress','furniture',[5017])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',WL.concat(LS))], decor:[R('wall','decor',WALLDEC),R('obj','decor',[240,4293,270])]},
 dining:{furn:[R('set','furniture',[5024],{main:1}),R('store','furniture',[4479,5049]),R('side','furniture',[5018]),R('chairs','furniture',[5039])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('chand','lighting',CH,{ceil:1}),R('lamp','lighting',WL)], decor:[R('wall','decor',WALLDEC),R('obj','decor',[240,270,4293])]},
 outdoor:{furn:[R('set','furniture',[5027],{main:1}),R('swing','furniture',[242,3687]),R('otable','furniture',[4753]),R('arm','furniture',[5035,5298])], rug:R('rug','rugs',[3853].concat(RUG)), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('lamp','lighting',FL),R('chand','lighting',[4106],{ceil:1})], decor:[R('wall','decor',[270,3620]),R('obj','decor',[270,4293])]},
 kids:{furn:[R('crib','furniture',[5302],{main:1}),R('kchair','furniture',[5037]),R('store','furniture',[4272,4274,4306]),R('pouf','furniture',[5031])], rug:R('rug','rugs',RUG), cush:R('cush','cushions',CUSH,{qty:2}), light:[R('lamp','lighting',LS.concat(WL)),R('chand','lighting',CH,{ceil:1})], decor:[R('wall','decor',[3621,4049,3620,3856]),R('obj','decor',[270,239])]},
 entry:{furn:[R('console','furniture',[4752],{main:1}),R('pouf','furniture',[5031]),R('store','furniture',[4497,4479]),R('side','furniture',[5018])], rug:R('rug','rugs',MAT.concat(RUG)), cush:R('cush','cushions',CUSH,{qty:1}), light:[R('lamp','lighting',WL),R('chand','lighting',CH,{ceil:1})], decor:[R('wall','decor',[240].concat(WALLDEC)),R('obj','decor',[270,4293])]}
};
const RULES0 = {smallMax:12, medMax:20, clear:60, maxPct:40, chF:8.3,
  counts:{S:{furniture:2,rugs:1,cushions:1,lighting:1,decor:1}, M:{furniture:3,rugs:1,cushions:1,lighting:1,decor:2}, L:{furniture:4,rugs:1,cushions:2,lighting:2,decor:2}}};
const STYLES = [
  {v:'boho',ar:'بوهيمي',en:'Boho',img:133025},{v:'natural',ar:'طبيعي / بامبو',en:'Natural / bamboo',img:164477},{v:'modern',ar:'حديث',en:'Modern',img:165226},{v:'minimal',ar:'بسيط',en:'Minimal',img:160272},
  {v:'rustic',ar:'ريفي',en:'Rustic',img:179213},{v:'heritage',ar:'مصري تراثي',en:'Egyptian heritage',img:143715},{v:'classic',ar:'كلاسيكي',en:'Classic',img:164479}];
const STYLE_NEAR={boho:['natural','rustic'],natural:['boho','rustic','minimal'],modern:['minimal'],minimal:['modern','natural'],rustic:['natural','boho','classic'],heritage:['classic','boho'],classic:['heritage','rustic']};
const STYLE_MAT={boho:['rattan','fiber'],natural:['rattan','wood'],modern:['metal','wood'],minimal:['wood','metal'],rustic:['wood','rattan'],heritage:['wood','fiber'],classic:['wood']};
const PAL0 = {
 boho:[{id:'b1',ar:'ترابي دافي',en:'Warm earth',sw:['#EAD9BF','#B9835A','#7A4E2D'],tags:['beige','natural','brown','terracotta','multicolor']},{id:'b2',ar:'عسلي وتيراكوتا',en:'Honey & terracotta',sw:['#F2D3A0','#D08A4E','#9C4A2A'],tags:['orange','terracotta','natural wood','multicolor','yellow']},{id:'b3',ar:'أخضر زيتي وأوف وايت',en:'Olive & off-white',sw:['#F3EEE3','#A7B08A','#5E6B45'],tags:['green','off white','natural','beige']}],
 natural:[{id:'n1',ar:'خشب فاتح وبيج',en:'Light wood & beige',sw:['#F4ECDD','#D9BE95','#A9825A'],tags:['natural wood','beige','off white','natural']},{id:'n2',ar:'بامبو وأخضر',en:'Bamboo & green',sw:['#EFE8D6','#C7AE7A','#6E8B5A'],tags:['natural','green','beige']},{id:'n3',ar:'رملي هادي',en:'Calm sand',sw:['#F7F1E6','#E3D3B8','#BFA986'],tags:['beige','natural','white','off white']}],
 modern:[{id:'m1',ar:'أوف وايت وأسود',en:'Off-white & black',sw:['#F6F3EE','#BDB7AE','#262423'],tags:['off white','black','white']},{id:'m2',ar:'رمادي وخشب',en:'Grey & wood',sw:['#E7E6E2','#9B9893','#B0895E'],tags:['gray','natural wood','black']},{id:'m3',ar:'بيج وذهبي',en:'Beige & gold',sw:['#F2E9DA','#D8C3A0','#B8954A'],tags:['beige','gold','off white']}],
 minimal:[{id:'i1',ar:'أبيض وبيج',en:'White & beige',sw:['#FFFFFF','#F1EADF','#D8CCB8'],tags:['white','off white','beige']},{id:'i2',ar:'رمادي فاتح',en:'Soft grey',sw:['#F4F4F2','#D9D8D4','#A7A5A0'],tags:['gray','white','off white']},{id:'i3',ar:'خشب فاتح وأبيض',en:'Light wood & white',sw:['#FFFFFF','#EDE3D2','#C9A57A'],tags:['natural wood','off white','white']}],
 rustic:[{id:'r1',ar:'بني وكريمي',en:'Brown & cream',sw:['#F2E8D8','#A57B55','#5B3D27'],tags:['brown','off white','natural wood']},{id:'r2',ar:'خشب غامق',en:'Dark wood',sw:['#E9DFCF','#7B5638','#3E2A1C'],tags:['dark brown','brown','beige']},{id:'r3',ar:'زيتوني وبني',en:'Olive & brown',sw:['#ECE6D6','#8A8A5C','#6A4A30'],tags:['green','brown','beige']}],
 heritage:[{id:'h1',ar:'نحاسي وبيج',en:'Copper & beige',sw:['#F1E6D3','#C08A4E','#7D5530'],tags:['gold','beige','brown']},{id:'h2',ar:'ألوان الكليم',en:'Kilim colours',sw:['#E8C27A','#B2402F','#2F5D7A'],tags:['multicolor','burgundy','orange']},{id:'h3',ar:'بردي ودهبي',en:'Papyrus & gold',sw:['#F3E9D2','#D6C08E','#A9893E'],tags:['beige','natural','gold']}],
 classic:[{id:'c1',ar:'كريمي ودهبي',en:'Cream & gold',sw:['#FAF4EA','#E5D3B3','#B8954A'],tags:['off white','gold','beige']},{id:'c2',ar:'بني وبرجندي',en:'Brown & burgundy',sw:['#EFE4D6','#7B3B35','#4A2F22'],tags:['brown','burgundy','dark brown']},{id:'c3',ar:'أبيض وخشب',en:'White & wood',sw:['#FFFFFF','#E8DCCA','#9C7652'],tags:['white','natural wood','beige']}]
};
const COLOR_AR={'multicolor':'ملوّن','beige':'بيج','off white':'أوف وايت','natural wood':'خشب طبيعي','black':'أسود','natural':'طبيعي','white':'أبيض','brown':'بني','gray':'رمادي','gold':'ذهبي','green':'أخضر','pink':'بمبي','burgundy':'برجندي','yellow':'أصفر','orange':'برتقالي','dark brown':'بني غامق','blue':'أزرق','red':'أحمر','terracotta':'تيراكوتا','baby blue':'لبني'};
const colorName = c => isAr()?(COLOR_AR[c]||c):c;

/* ---- studio state ---- */
const ST0 = () => ({room:null, path:null, L:4, W:4, photo:null, style:null, palette:null, budget:null, spot:null, node:null, pid:null, i:0, seed:0, picks:null, gen:false});
S.st = ST0();
// a colour from the data, safe inside a style
const hex = c => /^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : '#E6DAC3';
const studioSteps = () => S.st.path==='piece' ? ['room','path','spot','cat','budget','product'] : ['room','path','details','style','palette','budget'];
const rules = () => S.rules || (S.rules = clone(RULES0));
const roles = () => S.roles || (S.roles = clone(ROLES0));
const pals = () => S.pals || (S.pals = clone(PAL0));
const areaOf = st => Math.round(st.L*st.W*10)/10;
const sizeCls = st => { const a=areaOf(st), r=rules(); return a<=r.smallMax?'S':a<=r.medMax?'M':'L'; };
const node = id => S.data.tree[id];
function underNode(c, anc){ while(c && node(c)){ if(c==anc) return true; c=node(c).parent; } return false; }
const inNode = (p, anc) => (p.cats||[p.cat]).some(c=>underNode(c,anc)); // a piece may stand in two places (side tables, and living room)
const dimTxt = p => { const d=p.dims; if(!d) return ''; if(d.diam) return `${d.h?nf(d.h)+' × ':''}Ø ${nf(d.diam)} ${isAr()?'سم':'cm'}`; return [d.w,d.d,d.h].filter(Boolean).map(nf).join(' × ')+` ${isAr()?'سم':'cm'}`; };
// the studio's products come after the page (boot.js): a screen that needs them draws again when they arrive
const shelfIn = () => S.data.roots.length>0;
let shelfP=null;
function ensureShelf(){
  if(shelfIn()) return Promise.resolve(true);
  if(!shelfP) shelfP=IBImagineBoot.shelf(S).then(()=>{ shelfP=null; const r=route(), ok=shelfIn(); if(ok&&(r.startsWith('studio')||(r==='saved'&&myDesigns().length))) render(); return ok; });
  return shelfP;
}
function studioWait(){
  app.innerHTML='<div class="wrap page"><div class="skel" style="height:320px"></div></div>';
  ensureShelf().then(ok=>{ if(!ok&&route().startsWith('studio')) app.innerHTML=`<div class="wrap page"><div class="empty box">${ic('room')}<b>${L10().noShelf}</b><button class="btn btn-gold" id="stRetry">${L10().again}</button></div></div>`+ownEnd(); });
}

/* ---- engine ---- */
function fitInfo(p, role, st){
  const d=p.dims, Lc=Math.max(st.L,st.W)*100, Wc=Math.min(st.L,st.W)*100, r=rules();
  if(!d) return (role.sec==='cushions'||role.sec==='decor'||(role.sec==='lighting'&&!role.ceil)) ? {ok:true, s:.45, known:false} : {ok:false, s:0, known:false};
  const len=Math.max(d.w||0,d.d||0), short=Math.min(d.w||len,d.d||len);
  if(role.main){ if(len>Lc-r.clear || len<.3*Lc) return {ok:false,s:0,known:true}; if(role.bed && short>Wc-100) return {ok:false,s:0,known:true}; const t=.55*Lc; return {ok:true, s:Math.max(.1,1-Math.abs(len-t)/t), known:true}; }
  if(role.sec==='furniture'){ if(len>.6*Wc) return {ok:false,s:0,known:true}; return {ok:true,s:.75,known:true}; }
  if(role.sec==='rugs'){ if(len>Wc-30) return {ok:false,s:0,known:true}; const t=Math.min(320,Math.max(120,.7*Wc)); return {ok:true, s:Math.max(.1,1-Math.abs(len-t)/t), known:true}; }
  if(role.ceil){ const dm=d.diam||d.w; const t=(st.L+st.W)*r.chF; if(dm>.45*Wc) return {ok:false,s:0,known:true}; return {ok:true, s:Math.max(.15,1-Math.abs(dm-t)/t), known:true}; }
  if(role.sec==='decor'){ if(len>.4*Lc) return {ok:false,s:0,known:true}; return {ok:true,s:.8,known:true}; }
  return {ok:true,s:.8,known:true};
}
function coord(p, st, anchor){
  const pal=(pals()[st.style]||[]).find(x=>x.id===st.palette);
  let s=0;
  if(p.styles?.includes(st.style)) s+=3; else if(p.styles?.some(x=>(STYLE_NEAR[st.style]||[]).includes(x))) s+=1.5; else if(!p.styles?.length) s+=.5;
  if(pal){ const hit=(p.colors||[]).filter(c=>pal.tags.includes(c)); if(hit.length) s+=2; else if((p.colors||[]).includes('multicolor')) s+=.6; }
  if((STYLE_MAT[st.style]||[]).includes(p.mat)) s+=1;
  if(anchor){ if(p.mat===anchor.mat && p.sec==='furniture') s+=1.2; if(p.maker===anchor.maker) s+=.8; }
  if(st.seed) s+=(hash(p.id+':'+st.seed)%100)/100*1.4;
  if(st.prev && st.prev.includes(p.id)) s-=2.5;
  return s;
}
function roleList(st){
  const R0=roles()[st.room]; if(!R0) return [];
  const c=rules().counts[sizeCls(st)], out=[];
  R0.furn.slice(0,c.furniture).forEach(r=>out.push(r));
  for(let i=0;i<c.rugs;i++) out.push(R0.rug);
  for(let i=0;i<c.cushions;i++) out.push(Object.assign({},R0.cush,{k:'cush'+i}));
  R0.light.slice(0,c.lighting).forEach(r=>out.push(r));
  R0.decor.slice(0,c.decor).forEach(r=>out.push(r));
  return out.slice(0,10);
}
function candidates(role, st, anchor, used){
  const ex=role.ex?new RegExp(role.ex,'i'):null, indoor=st.room!=='outdoor';
  return onSale().filter(p=>role.cats.some(c=>inNode(p,c)) && !used.has(p.id) && !(ex&&ex.test(p.en)) && !(indoor&&role.sec==='furniture'&&/outdoor/i.test(p.en)))
    .map(p=>{ const f=fitInfo(p,role,st); return {p, f, sc:coord(p,st,anchor)+2*f.s}; }).filter(x=>x.f.ok).sort((a,b)=>b.sc-a.sc).slice(0,10);
}
const qtyOf = (role, st) => role.sec==='cushions' ? (sizeCls(st)==='S'?2:role.qty||2) : (role.k==='night' && sizeCls(st)!=='S' ? 2 : 1);
function budgetRange(st){
  const used=new Set(); let lo=0, hi=0, n=0; const rl=roleList(st);
  const main=rl.find(r=>r.main); const anc=main?candidates(main,st,null,used)[0]?.p:null;
  rl.forEach(r=>{ const c=candidates(r,st,anc,used).slice(0,8); if(!c.length) return; n+=c.length; const pr=c.map(x=>x.p.price*qtyOf(r,st)); lo+=Math.min(...pr); hi+=Math.max(...pr); });
  lo=Math.floor(lo/500)*500; hi=Math.max(lo+1000,Math.ceil(hi/500)*500); return {lo,hi,n};
}
function pieceRange(st){
  const ps=onSale().filter(p=>inNode(p,st.node)).map(p=>p.price).sort((a,b)=>a-b);
  if(!ps.length) return {lo:0,hi:1000,n:0};
  return {lo:Math.floor(ps[0]/100)*100, hi:Math.max(Math.ceil(ps[ps.length-1]/100)*100, Math.floor(ps[0]/100)*100+100), n:ps.length};
}
function designRoom(st){
  const rl=roleList(st), used=new Set(); const [bmin,bmax]=st.budget||[0,1e9]; const mid=(bmin+bmax)/2;
  const main=rl.find(r=>r.main); const mainC=main?candidates(main,st,null,used):[];
  const anc=mainC[0]?.p||null;
  const slots=rl.map(r=>{ const c=(r.main?mainC:candidates(r,st,anc,used)); return {r, c, i:0}; }).filter(s=>s.c.length);
  // de-duplicate the same product across slots
  const fix=()=>{ const seen=new Set(); slots.forEach(s=>{ while(s.i<s.c.length-1 && seen.has(s.c[s.i].p.id)) s.i++; seen.add(s.c[s.i].p.id); }); };
  fix();
  const tot=()=>slots.reduce((a,s)=>a+s.c[s.i].p.price*qtyOf(s.r,st),0);
  const obj=()=>{ const t=tot(); let v=slots.reduce((a,s)=>a+s.c[s.i].sc,0); if(t>bmax) v-=8+12*(t-bmax)/Math.max(1,bmax); if(t<bmin) v-=4+8*(bmin-t)/Math.max(1,bmin); v-=3*Math.abs(t-mid)/Math.max(1,mid); return v; };
  for(let it=0; it<40; it++){ let best=obj(), mv=null;
    slots.forEach((s,si)=>s.c.forEach((x,ci)=>{ if(ci===s.i) return; if(slots.some((o,oi)=>oi!==si&&o.c[o.i].p.id===x.p.id)) return; const k=s.i; s.i=ci; const v=obj(); s.i=k; if(v>best+1e-6){best=v; mv=[si,ci];} }));
    if(!mv) break; slots[mv[0]].i=mv[1]; }
  // keep furniture footprint under the limit
  const A=st.L*st.W*10000*rules().maxPct/100; let fp=0;
  const keep=slots.filter(s=>{ if(s.r.sec!=='furniture') return true; const d=s.c[s.i].p.dims; const f=d?(d.w||0)*(d.d||d.w*.5||0)*qtyOf(s.r,st):0; if(fp+f>A && !s.r.main) return false; fp+=f; return true; });
  let res=keep.map(s=>({role:s.r.k, sec:s.r.sec, ceil:!!s.r.ceil, main:!!s.r.main, id:s.c[s.i].p.id, qty:qtyOf(s.r,st), alts:s.c.map(x=>x.p.id), on:true}));
  // drop furniture that can't physically be placed in the room
  for(let k=0;k<4;k++){ const lp=layoutPlan(Object.assign({},st,{layout:{}}),res); const c=planCheck(lp.items,lp.X,lp.Y); const badIdx=[...c.bad].map(key=>+key.split('_')[0]).filter(i=>res[i]&&!res[i].main&&res[i].sec==='furniture'); if(!badIdx.length) break; res.splice(Math.max(...badIdx),1); }
  return res;
}

/* ---- visuals ---- */
function virtualRoom(st, palId){
  const pal=((pals()[st.style]||[]).find(x=>x.id===(palId||st.palette)))||{sw:['#F1E6D6','#D9C3A0','#A9825A']};
  const wall=hex(pal.sw[0]), acc=hex(pal.sw[1]);
  return `<svg class="base" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${L10().virtualRoom}">
   <rect width="400" height="300" fill="${wall}"/>
   <polygon points="0,0 400,0 330,42 70,42" fill="#FBF7F0"/>
   <polygon points="0,0 70,42 70,196 0,300" fill="${wall}"/><polygon points="0,0 70,42 70,196 0,300" fill="#2E2A1B" opacity=".07"/>
   <polygon points="400,0 330,42 330,196 400,300" fill="${wall}"/><polygon points="400,0 330,42 330,196 400,300" fill="#2E2A1B" opacity=".12"/>
   <rect x="70" y="42" width="260" height="154" fill="${wall}"/>
   <rect x="96" y="64" width="62" height="86" rx="3" fill="#DCE9EE" stroke="#FFFFFF" stroke-width="4"/><line x1="127" y1="64" x2="127" y2="150" stroke="#FFFFFF" stroke-width="3"/>
   <rect x="88" y="58" width="14" height="100" fill="${acc}" opacity=".55"/><rect x="152" y="58" width="14" height="100" fill="${acc}" opacity=".55"/>
   <polygon points="70,196 330,196 400,300 0,300" fill="#D7B98F"/>
   <g stroke="#C4A274" stroke-width="1" opacity=".7">${Array.from({length:9},(_,i)=>`<line x1="${70+i*32.5}" y1="196" x2="${0+i*50}" y2="300"/>`).join('')}</g>
   <rect x="70" y="192" width="260" height="4" fill="#FFFFFF" opacity=".6"/>
   <text x="200" y="210" text-anchor="middle" font-family="Cairo,sans-serif" font-size="11" font-weight="700" fill="#2E2A1B" opacity=".65">${nf(st.L)} × ${nf(st.W)} ${isAr()?'م':'m'}</text>
  </svg>`;
}
const ZONES = {main:[50,54,26], f1:[19,64,17], f2:[81,66,15], f3:[26,87,13], rugs:[56,87,24], c0:[80,88,10], c1:[90,88,9], ceil:[50,14,15], lamp:[91,48,11], d0:[24,28,14], d1:[76,28,12]};
function roomCanvas(st, picks, {num=true, anim=false}={}){
  const base = st.photo ? `<img class="base" src="${esc(st.photo)}" alt="${L10().yourRoom}">` : virtualRoom(st);
  let f=0, c=0, d=0; const tiles=picks.filter(x=>x.on).map((x,i)=>{
    let z; if(x.main) z=ZONES.main; else if(x.sec==='furniture') z=[ZONES.f1,ZONES.f2,ZONES.f3][f++]||ZONES.f3; else if(x.sec==='rugs') z=ZONES.rugs; else if(x.sec==='cushions') z=[ZONES.c0,ZONES.c1][c++]||ZONES.c0; else if(x.sec==='lighting') z=x.ceil?ZONES.ceil:ZONES.lamp; else z=[ZONES.d0,ZONES.d1][d++]||ZONES.d1;
    const n=picks.indexOf(x)+1;
    return `<span class="tile ${x.sec==='rugs'?'wide':''} ${x.ceil?'round':''} ${anim?'in':''}" ${num?`data-sjump="${n-1}"`:''} style="left:${z[0]}%;top:${z[1]}%;width:${z[2]}%;animation-delay:${i*90}ms"><img src="${pimg(x.id)}" alt="${esc(pname(P(x.id)))}">${num?`<span class="n num">${nf(n)}</span>`:''}</span>`; }).join('');
  return `<div class="canvas">${base}${tiles}<span class="cap">${ic('spark','s')}<span>${L10().approxA}<span class="more"> · ${L10().approxB}</span></span></span></div>`;
}
function pieceCanvas(st, {tap=false, pid=null, anim=false}={}){
  const base = st.photo ? `<img class="base" src="${esc(st.photo)}" alt="${L10().yourRoom}">` : virtualRoom(Object.assign({},st,{style:st.style||'natural',palette:st.palette||'n1'}));
  const sp=st.spot; const tile = pid&&sp ? `<span class="tile ${anim?'in':''}" style="left:${sp.x}%;top:${sp.y}%;width:24%"><img src="${pimg(pid)}" alt="${esc(pname(P(pid)))}"></span>` : '';
  return `<div class="canvas ${tap?'tap':''}" ${tap?'id="spotCanvas"':''}>${base}${!pid&&sp?`<span class="spot" style="left:${sp.x}%;top:${sp.y}%"></span>`:''}${tile}${tap?`<span class="cap">${ic('pin','s')}${sp?L10().spotSet:L10().tapHere}</span>`:pid?`<span class="cap">${ic('spark','s')}${L10().approxP}</span>`:''}</div>`;
}


/* ---- studio pages ---- */
// the rooms the engine knows how to furnish, under the names and pictures the team gives them; a style by the team's word for it
const studioRooms = () => roomOpts().filter(o=>roles()[o.v]);
const styName = v => { const own=optLabel('room','styles',v); return own!==v ? own : lv(STYLES.find(s=>s.v===v)||''); };
const bars = sw => sw.map(c=>`<i style="background:${hex(c)}"></i>`).join('');
// a style's picture: the first design made in it, else its piece on the store, else its own colours
// every style its own picture: a design of the picked room first, then of any room (the style with the fewest designs chooses first)
function styPics(){
  const has=(l,s)=>(l.styles||[]).includes(s.v), n=s=>visible().filter(l=>has(l,s)).length, used=new Set(), out={};
  for(const s of STYLES.slice().sort((a,b)=>n(a)-n(b))){ const d=designPic(l=>has(l,s)&&l.room===S.st.room&&!used.has(l.id))||designPic(l=>has(l,s)&&!used.has(l.id))||designPic(l=>has(l,s)); if(d){ used.add(d[2].id); out[s.v]=d[0]; } }
  return out;
}
function styPic(s, own){ const u=own?esc(own):pimg(s.img); return u?`<img src="${u}" alt="" loading="lazy" decoding="async">`:`<span class="sty-sw">${bars(((pals()[s.v]||[])[0]||{sw:['#F1E6D6','#D9C3A0','#A9825A']}).sw)}</span>`; }
function stepper(){
  const steps=studioSteps(), st=S.st;
  return `<div class="stepper" role="list">${steps.map((k,i)=>`<button role="listitem" data-stgo="${i}" class="${i<st.i?'done':i===st.i?'cur':''}" ${i>st.i?'disabled':''}><span class="n num">${i<st.i?ic('check','s'):nf(i+1)}</span>${L10().stSteps[k]}</button>`).join('')}</div>`;
}
function canNext(){ const st=S.st, k=studioSteps()[st.i];
  return k==='room'?!!st.room : k==='path'?!!st.path : k==='details'?(st.L>=1.5&&st.W>=1.5) : k==='style'?!!st.style : k==='palette'?!!st.palette : k==='spot'?!!st.spot : k==='cat'?!!st.node : k==='budget'?true : k==='product'?!!st.pid : false; }
function stepBody(){
  const st=S.st, k=studioSteps()[st.i], t=L10();
  if(k==='room') return `<h1>${t.qRoom}</h1><div class="opts">${studioRooms().map(o=>{ const u=roomPic(o.v); return `<button class="opt" data-st-room="${esc(o.v)}" aria-pressed="${st.room===o.v}">${u?`<img src="${esc(u)}" alt="" decoding="async">`:''}<span>${esc(roomName(o.v))}</span></button>`; }).join('')}</div>`;
  if(k==='path') return `<h1>${t.qPath}</h1><div class="paths">
    <button class="path" data-st-path="room" aria-pressed="${st.path==='room'}"><span class="ico">${ic('room')}</span><b>${t.pRoom}</b><span class="small muted">${t.pRoomS}</span></button>
    <button class="path" data-st-path="piece" aria-pressed="${st.path==='piece'}"><span class="ico">${ic('pin')}</span><b>${t.pPiece}</b><span class="small muted">${t.pPieceS}</span></button></div>`;
  if(k==='details'){ const cls=sizeCls(st), cnt=Object.values(rules().counts[cls]).reduce((a,b)=>a+b,0);
    return `<h1>${t.qDetails}</h1>
    <div class="row">${[['s',3,3],['m',4,4],['l',5,6]].map(([k2,a,b])=>`<button class="chip" data-st-preset="${a}x${b}" aria-pressed="${st.L===a&&st.W===b}">${t.presets[k2]} · <span class="num">${nf(a)}×${nf(b)}</span></button>`).join('')}</div>
    <div class="dims"><div class="field"><label for="stL">${t.lenL}</label><input class="inp ltr" id="stL" type="number" inputmode="decimal" min="1.5" max="15" step="0.1" value="${Number(st.L)}"></div>
      <div class="field"><label for="stW">${t.widL}</label><input class="inp ltr" id="stW" type="number" inputmode="decimal" min="1.5" max="15" step="0.1" value="${Number(st.W)}"></div>
      <div class="area" id="areaBox"><span class="xs muted">${t.areaL}</span><br><b class="num">${nf(areaOf(st))}</b> ${isAr()?'م²':'m²'} · <span class="small">${t.sizeCls[cls]} · ${t.piecesUp(nf(Math.min(10,cnt)))}</span></div></div>
    <div class="stack"><b>${t.photoT}</b><span class="small muted">${t.photoS}</span>
      ${st.photo?`<div class="drop has"><img src="${esc(st.photo)}" alt="${t.yourRoom}"><button class="icon-btn rm" id="stRmPhoto" aria-label="${t.remove}">${ic('trash','s')}</button></div>`
        :`<label class="drop">${ic('upload')}<b>${t.photoBtn}</b><span class="xs muted">${t.photoPriv}</span><input type="file" accept="image/*" id="stPhoto" hidden></label>`}</div>`; }
  if(k==='style'){ const pics=styPics(); return `<h1>${t.qStyle}</h1><div class="styles">${STYLES.filter(s=>(pals()[s.v]||[]).length).map(s=>`<button class="sty" data-st-style="${s.v}" aria-pressed="${st.style===s.v}">${styPic(s,pics[s.v])}<div><b>${esc(styName(s.v))}</b><span>${esc(lv(PROFILE[s.v]||{}))}</span></div></button>`).join('')}</div>`; }
  if(k==='palette') return `<h1>${t.qPalette}</h1><p class="muted">${t.paletteS(esc(styName(st.style)))}</p>
    <div class="pals">${(pals()[st.style]||[]).map(p=>`<button class="pal" data-st-pal="${esc(p.id)}" aria-pressed="${st.palette===p.id}"><span class="bars">${bars(p.sw)}</span><div><b>${esc(lv(p))}</b><span>${t.productColors}: ${p.tags.slice(0,4).map(c=>esc(colorName(c))).join('، ')}</span></div></button>`).join('')}</div>
    <div style="max-width:420px">${virtualRoom(st).replace('class="base"','style="width:100%;border-radius:8px;display:block"')}</div>`;
  if(k==='budget'){ const rg = st.path==='piece'?pieceRange(st):budgetRange(st); if(!st.budget||st.budget[0]<rg.lo||st.budget[1]>rg.hi||st._rg!==rg.lo+'-'+rg.hi){ const sp=rg.hi-rg.lo; st.budget=[Math.round((rg.lo+sp*.2)/100)*100, Math.round((rg.lo+sp*.6)/100)*100]; st._rg=rg.lo+'-'+rg.hi; }
    const step=rg.hi-rg.lo>20000?500:100, mid=(st.budget[0]+st.budget[1])/2, sp=rg.hi-rg.lo;
    return `<h1>${t.qBudget}</h1><p class="muted">${st.path==='piece'?t.budgetSP(nf(rg.n)):t.budgetS(nf(rg.n),`${nf(areaOf(st))} ${isAr()?'م²':'m²'}`)}</p>
    <div class="budget-box"><div class="budget-mid"><span class="small muted">${t.avgB}</span><br><b id="bMid">${money(mid)}</b></div>
      <div class="range"><div class="range-vals"><span id="bLo">${t.minL}: ${money(st.budget[0])}</span><span id="bHi">${t.maxL}: ${money(st.budget[1])}</span></div>
        <div class="dual"><div class="trk"></div><div class="fill" id="bfill2"></div><input type="range" id="sbmin" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[0]}" aria-label="${t.minL}"><input type="range" id="sbmax" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[1]}" aria-label="${t.maxL}"></div>
        <div class="row between xs muted"><span>${money(rg.lo)}</span><span>${money(rg.hi)}</span></div>
        <div class="presets">${t.bTiers.map((n,i)=>`<button class="chip" data-st-tier="${Math.round((rg.lo+sp*i/3)/100)*100}-${Math.round((rg.lo+sp*(i+1)/3)/100)*100}">${n}</button>`).join('')}</div></div></div>`; }
  if(k==='spot') return `<h1>${t.qSpot}</h1><p class="muted">${t.spotS}</p>
    <div class="row">${st.photo?`<button class="btn btn-line btn-s" id="stRmPhoto">${ic('trash','s')}${t.virtualRoom}</button>`:`<label class="btn btn-gold" style="cursor:pointer">${ic('upload')}${t.photoBtn}<input type="file" accept="image/*" id="stPhoto" hidden></label><span class="tag">${t.virtualRoom}</span>`}<span class="xs muted">${t.photoPriv}</span></div>
    ${pieceCanvas(st,{tap:true})}`;
  if(k==='cat'){ const cur=st.node?node(st.node):null, kids=cur?cur.kids:S.data.roots, trail=[]; let c=st.node; while(c&&node(c)){ trail.unshift(c); c=node(c).parent; }
    if(!shelfIn()) return `<h1>${t.qCat}</h1><div class="skel" style="height:240px"></div>`;
    return `<h1>${t.qCat}</h1><div class="tree-crumbs"><button data-st-node="0">${t.all}</button>${trail.map(id=>`${ic('chev','flip s')}<button data-st-node="${Number(id)}">${esc(lv(node(id)))}</button>`).join('')}</div>
    ${cur&&cur.kids.length?`<div class="callout green">${ic('check')}<span>${t.allIn}: <b>${esc(lv(cur))}</b> · ${t.items(nf(cur.n))}</span></div>`:''}
    ${kids.length?`<div class="nodes">${kids.filter(id=>node(id)&&node(id).n).map(id=>{const nd=node(id), sample=onSale().find(p=>inNode(p,id)); return !sample?'':`<button class="node" data-st-node="${Number(id)}" aria-pressed="${st.node===id}">${sample?`<img src="${pimg(sample.id)}" alt="" loading="lazy" decoding="async">`:''}<div><b>${esc(lv(nd))}</b><i class="num">${nf(nd.n)}</i></div></button>`}).join('')}</div>`:`<div class="callout green">${ic('check')}<span><b>${esc(lv(cur))}</b> · ${t.items(nf(cur.n))}</span></div>`}`; }
  if(k==='product'){ const [a,b]=st.budget||[0,1e9], mid=(a+b)/2; const list=onSale().filter(p=>inNode(p,st.node)&&p.price>=a&&p.price<=b).sort((x,y)=>Math.abs(x.price-mid)-Math.abs(y.price-mid));
    return `<h1>${t.qProduct}</h1><p class="muted">${t.productS(nf(list.length))}</p>${list.length?`<div class="ptiles">${list.slice(0,60).map(p=>`<button class="ptile" data-st-pid="${p.id}" aria-pressed="${st.pid===p.id}"><img src="${pimg(p.id)}" alt="" loading="lazy" decoding="async"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span>${p.dims?`<span class="size-t">${dimTxt(p)}</span>`:''}<span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div>`:`<div class="empty box">${ic('search')}<p>${t.noProd}</p></div>`}`; }
  return '';
}
function renderStudio(){
  ensureShelf();
  const st=S.st, steps=studioSteps(), last=st.i===steps.length-1, t=L10(), was=F.q('.stepper'), left=was?was.scrollLeft:0;
  app.innerHTML=`<div class="wrap page"><div class="studio">${stepper()}<section class="st-card">${stepBody()}</section></div></div>
   <div class="st-foot"><div class="wrap"><button class="btn btn-ghost" id="stBack" ${st.i===0?'disabled':''}>${ic('back','flip')}${t.back}</button>
   <span class="xs muted">${canNext()?'':t.need}</span>
   <button class="btn ${last?'btn-gold':'btn-green'} btn-l" id="stNext" ${canNext()?'':'disabled'}>${last?ic('spark')+(st.path==='piece'?t.merge:t.design):t.next+ic('chev','flip')}</button></div></div>`+ownEnd();
  syncStudioBudget();
  // the steps' row stays where it was; a step out of sight comes to its middle (the page itself does not move)
  const row=F.q('.stepper'), cur=F.q('.stepper .cur'); if(!row||!cur) return; row.scrollLeft=left;
  const a=row.getBoundingClientRect(), c=cur.getBoundingClientRect(); if(c.left<a.left||c.right>a.right) row.scrollLeft+=c.left+c.width/2-a.left-a.width/2;
}
function syncStudioBudget(){
  const mn=F.id('sbmin'), mx=F.id('sbmax'); if(!mn) return;
  const lo=+mn.min, hi=+mn.max, stp=+mn.step;
  const paint=()=>{ let a=+mn.value,b=+mx.value; if(a>b-stp){ if(F.active()===mn){a=b-stp;mn.value=a}else{b=a+stp;mx.value=b} } S.st.budget=[a,b];
    const f=F.id('bfill2'), p1=(a-lo)/(hi-lo)*100, p2=(b-lo)/(hi-lo)*100; f.style.insetInlineStart=p1+'%'; f.style.width=(p2-p1)+'%';
    F.id('bLo').innerHTML=`${L10().minL}: ${money(a)}`; F.id('bHi').innerHTML=`${L10().maxL}: ${money(b)}`; F.id('bMid').innerHTML=money((a+b)/2); };
  mn.oninput=paint; mx.oninput=paint; paint();
}
function runGenOverlay(steps, done){
  let i=0; const draw=()=>{ layer.innerHTML=`<div class="gen-ov" role="status"><div class="box">${MOTIF.replace('class="mark"','class="mark" style="width:40px;height:40px;margin-inline:auto"')}<h2 style="font-size:20px">${L10().genT}</h2>
    <div class="steps-l" style="text-align:start">${steps.map((s,k)=>`<div class="${k<i?'ok':k===i?'on':''}">${ic(k<i?'check':'spark','s')}${s}</div>`).join('')}</div><div class="progress"><i style="width:${i/steps.length*100}%"></i></div></div></div>`; };
  draw(); const tm=setInterval(()=>{ i++; draw(); if(i>=steps.length){ clearInterval(tm); setTimeout(()=>{ layer.innerHTML=''; done(); },250); } }, 420);
}
const resTotals = picks => { const on=picks.filter(x=>x.on); return {sub:on.reduce((s,x)=>s+P(x.id).price*x.qty,0), n:on.reduce((s,x)=>s+x.qty,0)}; }; // the discount is the cart's (decision 16 — the hint under it)
function whyChips(st, picks){
  const t=L10(), on=picks.filter(x=>x.on), out=[]; if(!on.length) return '';
  const styN=on.filter(x=>P(x.id).styles?.includes(st.style)).length; if(styN) out.push(t.whyStyle(nf(styN),nf(on.length),esc(styName(st.style))));
  const fm=[...new Set(on.filter(x=>x.sec==='furniture').map(x=>P(x.id).mat))]; if(fm.length===1&&fm[0]!=='mixed'&&t.mats[fm[0]]) out.push(t.whyMat(t.mats[fm[0]]));
  const pal=(pals()[st.style]||[]).find(p=>p.id===st.palette); if(pal){ const cs=[...new Set(on.flatMap(x=>P(x.id).colors||[]).filter(c=>pal.tags.includes(c)))].slice(0,3); if(cs.length) out.push(t.whyPal(cs.map(c=>esc(colorName(c))).join('، '))); }
  const mk={}; on.forEach(x=>{ const m=P(x.id).maker; if(m) mk[m]=(mk[m]||0)+1; }); const top=Object.entries(mk).sort((a,b)=>b[1]-a[1])[0]; if(top&&top[1]>1) out.push(t.whyMaker(nf(top[1]),`<span class="ltr">${esc(top[0])}</span>`));
  if(on.every(x=>P(x.id).dims)) out.push(t.whyFit);
  return `<div class="chips-why">${out.map(x=>`<span class="tag b-ok">${ic('check','s')}${x}</span>`).join('')}</div>`;
}
const roomLine = st => `${roomName(st.room)} ${nf(st.L)}×${nf(st.W)} ${isAr()?'م':'m'} · ${styName(st.style)}`;
const picksText = picks => picks.filter(x=>x.on).map(x=>`- ${pname(P(x.id))} ×${x.qty}: ${purl(P(x.id))}`).join('\n');
const stFoot = (label, sub, btn) => `<div class="sticky-buy"><div><div class="xs muted">${label}</div><b>${money(sub)}</b></div>${btn}</div>`;
function renderStudioRoom(){
  const st=S.st, t=L10(); if(!st.picks){ go('studio'); return; } if(!shelfIn()){ studioWait(); return; }
  const picks=st.picks=st.picks.filter(x=>P(x.id)); if(!picks.length){ st.picks=null; go('studio'); return; }
  const tt=resTotals(picks), [bmin,bmax]=st.budget||[0,0], room=esc(roomName(st.room)), pal=(pals()[st.style]||[]).find(p=>p.id===st.palette), plan=st.view==='plan';
  const order=['furniture','rugs','cushions','lighting','decor'];
  const hello=(isAr()?`أهلاً، عايز أطلب تصميم ${roomLine(st)} من تخيّل مع ابتكر:\n`:`Hi, I'd like to order this design (${roomLine(st)}) from Imagine with Ibtekr:\n`)+picksText(picks);
  const add=`<button class="btn btn-gold btn-l" data-st-add ${tt.n?'':'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button>`;
  app.innerHTML=`<div class="wrap page">
   ${crumbs(`<a href="#studio">${t.studio}</a>`,`<span>${room}</span>`)}
   <div class="look"><div class="stack">
     <div class="seg" style="justify-self:start">${[['prev','image',t.viewPrev],['plan','grid',t.viewPlan]].map(([v,i,l])=>`<button data-sview="${v}" aria-pressed="${v==='plan'?plan:!plan&&st.view!=='real'}">${ic(i,'s')}${l}</button>`).join('')}</div>
     ${plan?planView(st,picks):roomCanvas(st,picks,{anim:st.anim})}
     <div class="row between" style="align-items:flex-start"><div><div class="row" style="gap:6px"><span class="tag b-green">${room}</span><span class="tag num">${nf(st.L)}×${nf(st.W)} ${isAr()?'م':'m'} · ${nf(areaOf(st))} ${isAr()?'م²':'m²'}</span><span class="tag">${esc(styName(st.style))}</span>${pal?`<span class="tag"><span class="sw" style="width:14px;height:14px">${bars(pal.sw)}</span>${esc(lv(pal))}</span>`:''}</div>
       <h1 style="margin-top:8px">${t.resTitle(room,esc(styName(st.style)))}</h1></div></div>
     <div class="row"><button class="btn btn-line" id="stAnother">${ic('refresh')}${t.another}</button><button class="btn btn-line" id="stSave">${ic('heart','s')}${t.saveD2}</button><button class="btn btn-ghost" id="stEdit">${ic('edit')}${t.editSel}</button><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(roomLine(st)+'\n'+picksText(picks))}">${ic('share','s')}${t.shareD}</a></div>
     <div class="box"><div class="h2">${ic('spark','s')}${t.why}</div>${whyChips(st,picks)}</div>
     ${footMeter(st,picks)}
     <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p>
   </div>
   <aside class="panel"><div class="panel-h"><h2>${t.inLook(nf(picks.length))}</h2>${bmax?`<span class="tag ${tt.sub<=bmax?'b-ok':'b-warn'}">${tt.sub<=bmax?t.inBudget:t.overBudget}</span>`:''}</div>
     ${order.filter(sc=>picks.some(x=>x.sec===sc)).map(sc=>`<div class="grp"><h3>${t.secs[sc]}</h3>${picks.map((x,i)=>x.sec===sc?resRow(x,i):'').join('')}</div>`).join('')}
     <div class="sum"><div class="ln"><span>${t.subtotal} (<span class="num">${nf(tt.n)}</span>)</span><span>${money(tt.sub)}</span></div>
       ${tierHint(tt.sub)}
       <div class="ln tot"><span>${t.total}</span><span>${money(tt.sub)}</span></div>
       ${bmax?`<div class="hint">${ic('wallet','s')} <span>${t.avgB}: ${money((bmin+bmax)/2)} (${money(bmin)} – ${money(bmax)})</span></div>`:''}
       <div class="btns"><a class="wa" href="${waLink(hello)}" target="_blank" rel="noopener">${ic('wa')}${t.waOrder}</a><button class="btn btn-gold" data-st-add ${tt.n?'':'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button></div>
       <div class="hint">${ic('store','s')} <span>${t.shipNote(nf(new Set(picks.filter(x=>x.on).map(x=>P(x.id).maker)).size))}</span></div></div>
   </aside></div></div>${stFoot(t.total,tt.sub,add)}`+ownEnd();
  st.anim=false;
}
function resRow(x,i){
  const p=P(x.id), t=L10();
  return `<div class="item" id="srow-${i}"><label class="ckw"><input type="checkbox" class="ck" data-st-ck="${i}" ${x.on?'checked':''} aria-label="${esc(pname(p))}"></label>
   <div class="th"><img src="${pimg(x.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(i+1)}</span></div>
   <div><div class="nm"><a href="${esc(purl(p))}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
    ${p.maker?`<div class="mk">${ic('store','s')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>`:''}
    <div class="row" style="gap:6px;margin-top:2px">${p.dims?`<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span><span class="fit">${ic('check','s')}${t.fits}</span>`:`<span class="fit no">${t.noSize}</span>`}</div>
    ${optLine(p)}<div class="bot"><span class="pr">${priceOf(p)}${x.qty>1?` <span class="xs muted num">×${nf(x.qty)}</span>`:''}</span><button class="swap" data-st-swap="${i}">${ic('swap','s')}${t.swap}</button></div></div></div>`;
}
function openStSwap(i){
  const x=S.st.picks[i], cur=P(x.id), t=L10();
  openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sst">${sheetHead('sst',t.swapTitle,isAr()?'بدائل بتناسب مقاس أوضتك وستايلك':'Alternatives that fit your room and style')}
   <div class="sheet-body"><div class="alts">${(x.alts||[]).filter(id=>P(id)).map(id=>id===x.id?`<button aria-pressed="true" disabled><img src="${pimg(id)}" alt=""><span><b>${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span><span class="pr">${money(cur.price)}</span></span><span class="tag b-green">${t.current}</span></button>`:altRow(P(id),cur,`data-st-alt="${i}:${id}"`)).join('')}</div></div></div></div>`);
}
function renderStudioPiece(){
  const st=S.st, t=L10(), p=st.pid&&P(st.pid); if(st.pid&&!p&&!shelfIn()){ studioWait(); return; } if(!p){ go('studio'); return; }
  const others=onSale().filter(q=>inNode(q,st.node)&&q.id!==p.id&&q.price>=(st.budget?.[0]||0)&&q.price<=(st.budget?.[1]||1e9)).slice(0,8);
  app.innerHTML=`<div class="wrap page">${crumbs(`<a href="#studio">${t.studio}</a>`,`<span>${esc(pname(p))}</span>`)}
   <div class="look"><div class="stack">${pieceCanvas(st,{pid:p.id,anim:st.anim})}
     <div class="row"><button class="btn btn-line" id="stMove">${ic('pin')}${t.moveSpot}</button><button class="btn btn-line" id="stOther">${ic('swap')}${t.tryOther}</button><button class="btn btn-ghost" id="stNew">${ic('plus')}${t.newDesign}</button></div>
     <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p></div>
    <aside class="panel"><div class="panel-h"><h2>${esc(pname(p))}</h2></div><div class="grp piece-g">
      <div class="piece"><img src="${pimg(p.id)}" alt=""><div>${p.maker?`<div class="mk">${ic('store','s')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>`:''}${p.dims?`<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span>`:''}${optLine(p)}<b>${priceOf(p)}</b></div></div>
      <button class="btn btn-gold btn-l" data-add1="${p.id}">${ic('cart')}${t.addOne}</button><a class="wa" href="${waLink(pname(p)+' '+purl(p))}" target="_blank" rel="noopener">${ic('wa')}${t.waOrder}</a><a class="small" href="${esc(purl(p))}" target="_blank" rel="noopener">${t.viewP}</a></div>
     ${others.length?`<div class="grp piece-g"><h3>${t.tryOther}</h3><div class="strip">${others.map(q=>`<button data-st-try="${q.id}" aria-label="${esc(pname(q))}"><img src="${pimg(q.id)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div></div>`:''}</aside></div></div>
   ${stFoot(esc(pname(p)),p.price,`<button class="btn btn-gold btn-l" data-add1="${p.id}">${ic('cart')}${t.addOne}</button>`)}`+ownEnd();
  st.anim=false;
}

/* ---- studio events ---- */
F.on('click', e=>{
  const sc=e.target.closest('#spotCanvas'); if(sc){ const b=sc.getBoundingClientRect(); S.st.spot={x:Math.round((e.clientX-b.left)/b.width*1000)/10, y:Math.round((e.clientY-b.top)/b.height*1000)/10}; renderStudio(); return; }
  const t=e.target.closest('button,a,label'); if(!t) return; const d=t.dataset, st=S.st;
  if(d.stStart){ S.st=ST0(); S.st.path=d.stStart; go('studio'); return; }
  if(d.stRoom){ st.room=d.stRoom; renderStudio(); return; }
  if(d.stPath){ st.path=d.stPath; st.budget=null; renderStudio(); return; }
  if(d.stPreset){ const [a,b]=d.stPreset.split('x').map(Number); st.L=a; st.W=b; st.budget=null; renderStudio(); return; }
  if(d.stStyle){ if(st.style!==d.stStyle){ st.style=d.stStyle; st.palette=null; st.budget=null; } renderStudio(); return; }
  if(d.stPal){ st.palette=d.stPal; st.budget=null; renderStudio(); return; }
  if(d.stTier){ st.budget=d.stTier.split('-').map(Number); renderStudio(); return; }
  if(d.stNode!==undefined){ const id=+d.stNode; st.node=id||null; st.pid=null; st.budget=null; renderStudio(); return; }
  if(d.stPid){ st.pid=+d.stPid; renderStudio(); return; }
  if(d.stgo!==undefined){ if(+d.stgo<st.i){ st.i=+d.stgo; renderStudio(); F.top(); } return; }
  if(t.id==='stBack'){ st.i=Math.max(0,st.i-1); renderStudio(); F.top(); return; }
  if(t.id==='stRmPhoto'){ st.photo=null; renderStudio(); return; }
  if(t.id==='stRetry'){ render(); return; }
  if(t.id==='stNext'){ if(!canNext()) return;
    if(st.i<studioSteps().length-1){ st.i++; renderStudio(); F.top(); return; }
    if(st.path==='piece'){ runGenOverlay(L10().genPiece, ()=>{ st.anim=true; go('studio-piece'); }); return; }
    t.disabled=true; ensureShelf().then(ok=>{ st.seed=0; st.prev=[]; const picks=ok?designRoom(st):[]; if(!picks.length){ toast(ok?L10().noFit:L10().noShelf, 5000); renderStudio(); return; }
      st.picks=picks; runGenOverlay(L10().genSteps, ()=>{ st.anim=true; go('studio-room'); }); });
    return; }
  if(t.id==='stAnother'){ st.seed=(st.seed||0)+1; st.prev=[...(st.prev||[]),...st.picks.map(x=>x.id)].slice(-40); st.picks=designRoom(st); st.anim=true; renderStudioRoom(); return; }
  if(t.id==='stEdit'){ st.i=studioSteps().indexOf('style'); go('studio'); return; }
  if(t.id==='stMove'){ st.i=studioSteps().indexOf('spot'); go('studio'); return; }
  if(t.id==='stOther'){ st.i=studioSteps().indexOf('product'); go('studio'); return; }
  if(t.id==='stNew'){ S.st=ST0(); go('studio'); return; }
  if(d.stTry){ st.pid=+d.stTry; st.anim=true; renderStudioPiece(); return; }
  if(d.stSwap!==undefined){ openStSwap(+d.stSwap); return; }
  if(d.stAlt){ const [i,id]=d.stAlt.split(':').map(Number); st.picks[i].id=id; closeLayer(); toast(L10().replaced); renderStudioRoom(); return; }
  if('stAdd' in d){ buy(st.picks.filter(x=>x.on).map(x=>({id:x.id,qty:x.qty})),null,t); return; }
  if(t.id==='notifyMe'){ toast(L10().notified, 5000); return; }
}, true);
F.on('change', e=>{
  const t=e.target, d=t.dataset, st=S.st;
  if(t.id==='stL'||t.id==='stW'){ const v=Math.max(1.5,Math.min(15,+t.value||0)); if(t.id==='stL') st.L=v; else st.W=v; st.budget=null; renderStudio(); return; }
  if(t.id==='stPhoto'&&t.files[0]){ readImage(t.files[0], url=>{ st.photo=url; renderStudio(); }); return; }
  if(d.stCk!==undefined){ st.picks[+d.stCk].on=t.checked; renderStudioRoom(); return; }
}, true);

/* ---- floor plan to scale ---- */
Object.assign(T.ar,{
  chkOut:n=>`القطعة ${n} خارجة برّه الأوضة`, chkOver:(a,b)=>`القطعة ${a} راكبة على القطعة ${b}`, chkDoor:n=>`القطعة ${n} سادّة فتحة الباب`, chkOk:'كل القطع جوه الأوضة، ومفيش قطعتين راكبين على بعض، والباب فاضي.', dragHint:'اسحب أي قطعة عشان تحرّكها، ودوس عليها عشان تختارها وتلفّها', selN:n=>`القطعة ${n}`, rotate:'لفّ ٩٠°', resetOne:'رجّعها لمكانها', resetAll:'رجّع التوزيع المقترح', viewPrev:'المعاينة', viewPlan:'المخطط بالمقاسات', planNote:'رسم من فوق بمقياس حقيقي: كل قطعة بمقاسها ومكانها المقترح في الأوضة.', door:'باب', noDims:n=>`${n} قطع مش ظاهرة في المخطط لأن مقاسها مش متسجّل`, footT:'مساحة العفش من الأرض', footS:(a,b)=>`العفش واخد ${a}٪ من الأرض، والحد المريح ${b}٪`, footOk:'فيه مساحة حركة مريحة', footHigh:'الأوضة هتبقى مزحومة شوية',
  saveD2:'احفظ التصميم', savedD2:'اتحفظ التصميم في المحفوظات', shareD:'شارك', myDesigns:'تصميماتي', openD:'افتح', noMy:'لسه ما حفظتش تصميمات من الاستوديو.'
});
Object.assign(T.en,{
  chkOut:n=>`Piece ${n} is outside the room`, chkOver:(a,b)=>`Piece ${a} overlaps piece ${b}`, chkDoor:n=>`Piece ${n} blocks the door`, chkOk:'Every piece is inside the room, nothing overlaps and the door is clear.', dragHint:'Drag any piece to move it; tap it to select and rotate', selN:n=>`Piece ${n}`, rotate:'Rotate 90°', resetOne:'Put it back', resetAll:'Restore suggested layout', viewPrev:'Preview', viewPlan:'Floor plan to scale', planNote:'Top-down drawing to real scale: every piece at its size and suggested spot in the room.', door:'Door', noDims:n=>`${n} pieces aren’t on the plan because their size isn’t listed`, footT:'Furniture share of the floor', footS:(a,b)=>`Furniture covers ${a}% of the floor; the comfortable limit is ${b}%`, footOk:'Comfortable room to move', footHigh:'The room will feel a little crowded',
  saveD2:'Save design', savedD2:'Design saved to your saved list', shareD:'Share', myDesigns:'My designs', openD:'Open', noMy:'No designs saved from the studio yet.'
});
function dimsOf(p){ const d=p.dims; if(!d) return null; if(d.diam&&!d.w) return {a:d.diam,b:d.diam,round:true}; const w=d.w||d.diam, dd=d.d||(d.diam?d.diam:w); if(!w) return null; return {a:Math.max(w,dd), b:Math.min(w,dd), round:!!d.diam&&!d.d}; }
function layoutPlan(st, picks){
  const X=Math.max(st.L,st.W)*100, Y=Math.min(st.L,st.W)*100, out=[], miss=[];
  const on=picks.map((x,i)=>({x,i,p:P(x.id)})).filter(o=>o.x.on);
  const put=(o,r,suf)=>{ r.x=Math.max(0,Math.min(X-r.w,r.x)); r.y=Math.max(0,Math.min(Y-r.h,r.y)); r.key=o.i+'_'+(suf||'0'); const ov=(st.layout||{})[r.key];
    if(!ov && !r.rug && !r.ceil && !o.x.main){ const door={x:X*.08,y:Y-100,w:110,h:100}; const hit=q=>q.x<-1||q.y<-1||q.x+q.w>X+1||q.y+q.h>Y+1||[door,...out.filter(z=>!z.rug&&!z.ceil&&!z.moved)].some(z=>q.x<z.x+z.w+4&&q.x+q.w>z.x-4&&q.y<z.y+z.h+4&&q.y+q.h>z.y-4);
      if(hit(r)){ let best=null, bd=1e9; for(let yy=0; yy<=Y-r.h; yy+=10) for(let xx=0; xx<=X-r.w; xx+=10){ const q={x:xx,y:yy,w:r.w,h:r.h}; if(!hit(q)){ const dd=Math.hypot(xx-r.x,yy-r.y); if(dd<bd){bd=dd;best=q;} } } if(best){ r.x=best.x; r.y=best.y; } } }
    if(ov){ if(ov.rot){ const cx=r.x+r.w/2, cy=r.y+r.h/2, w=r.w; r.w=r.h; r.h=w; r.x=cx-r.w/2; r.y=cy-r.h/2; } if(ov.x!=null){ r.x=ov.x; r.y=ov.y; } r.moved=1; }
    out.push(Object.assign(r,{n:o.i+1,sec:o.x.sec,ceil:o.x.ceil,role:o.x.role})); };
  let main=null;
  const m=on.find(o=>o.x.main);
  if(m){ const dm=dimsOf(m.p); if(dm){ const bed=/bed|crib/.test(m.x.role); const isSet=/set/.test(m.x.role);
      if(bed) main={x:X/2-dm.b/2, y:8, w:dm.b, h:dm.a}; else if(isSet) main={x:X/2-dm.a/2, y:Y/2-dm.b/2, w:dm.a, h:dm.b}; else main={x:X/2-dm.a/2, y:8, w:dm.a, h:dm.b};
      put(m, Object.assign({}, main, {round:dm.round})); } else miss.push(m); }
  const M=main||{x:X/2-60,y:8,w:120,h:60};
  let leftY=Y*.38, bottomX=X*.62;
  on.filter(o=>!o.x.main).forEach(o=>{
    if(o.x.sec==='cushions'||o.x.sec==='decor') return;
    const dm=dimsOf(o.p); if(!dm){ if(o.x.sec==='furniture'||o.x.sec==='rugs') miss.push(o); return; }
    const k=o.x.role;
    if(o.x.sec==='rugs'){ const r={x:X/2-dm.a/2, y:(/bed|crib/.test(m?.x.role||'')?M.y+M.h*.45:M.y+M.h+10), w:dm.a, h:dm.b, rug:1}; if(st.room==='dining'||/set/.test(m?.x.role||'')) r.y=Y/2-dm.b/2; put(o,r); return; }
    if(o.x.sec==='lighting'){ if(o.x.ceil){ const dd=dm.a; put(o,{x:X/2-dd/2, y:(/set/.test(m?.x.role||'')?Y/2:M.y+M.h+40)-dd/2, w:dd, h:dd, round:1, ceil:1}); } else put(o,{x:X-48, y:8, w:Math.min(45,dm.b), h:Math.min(45,dm.b), round:1}); return; }
    if(k==='coffee') put(o,{x:X/2-dm.a/2, y:M.y+M.h+45, w:dm.a, h:dm.b});
    else if(k==='side') put(o,{x:M.x+M.w+12, y:M.y, w:dm.b, h:dm.b});
    else if(k==='night'){ put(o,{x:M.x-dm.a-6, y:M.y, w:dm.a, h:dm.b}); if(o.x.qty>1) put(Object.assign({},o),{x:M.x+M.w+6, y:M.y, w:dm.a, h:dm.b},'1'); }
    else if(k==='ward'||k==='store'||k==='console') { put(o,{x:Math.max(X*.08+110,bottomX-dm.a/2), y:Y-dm.b-6, w:dm.a, h:dm.b}); bottomX=bottomX+dm.a+30; }
    else if(k==='dress') put(o,{x:X-dm.b-6, y:Y*.45, w:dm.b, h:dm.a});
    else { put(o,{x:12, y:leftY, w:dm.b, h:dm.a>dm.b*1.6?dm.b:dm.a}); leftY+=Math.max(dm.a,dm.b)+20; }
  });
  return {X,Y,items:out,miss};
}
function planCheck(items, X, Y){
  const t=L10(), solid=items.filter(r=>!r.rug&&!r.ceil), bad=new Set(), msgs=[], door={x:X*.08,y:Y-90,w:90,h:90};
  const ov=(a,b,m)=>a.x<b.x+b.w-m&&a.x+a.w>b.x+m&&a.y<b.y+b.h-m&&a.y+a.h>b.y+m;
  solid.forEach(r=>{ if(r.x<-1||r.y<-1||r.x+r.w>X+1||r.y+r.h>Y+1){ bad.add(r.key); msgs.push(t.chkOut(nf(r.n))); } });
  for(let i=0;i<solid.length;i++) for(let j=i+1;j<solid.length;j++) if(ov(solid[i],solid[j],2)){ bad.add(solid[i].key); bad.add(solid[j].key); msgs.push(t.chkOver(nf(solid[i].n),nf(solid[j].n))); }
  solid.forEach(r=>{ if(ov(r,door,0)){ bad.add(r.key); msgs.push(t.chkDoor(nf(r.n))); } });
  return {bad, msgs:[...new Set(msgs)]};
}
function planView(st, picks){
  const {X,Y,items,miss}=layoutPlan(st,picks), pad=Math.max(X,Y)*.09, fs=Math.max(X,Y)/34, t=L10(), chk=planCheck(items,X,Y), sel=st.planSel;
  S._plan={items,X,Y};
  const shape=r=>{ const bad=chk.bad.has(r.key), on=r.key===sel; const fill=bad?'#FFEAE6':'#F7EBD3', stroke=bad?'#C00001':on?'#005642':'#B28F4D', sw=fs*(bad||on?.28:.15);
    if(r.round) return `<circle cx="${r.x+r.w/2}" cy="${r.y+r.h/2}" r="${r.w/2}" ${r.ceil?`fill="#005642" fill-opacity=".04" stroke="${on?'#C39E57':'#005642'}" stroke-width="${fs*.18}" stroke-dasharray="${fs*.5} ${fs*.35}"`:`fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`}/>`;
    return `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${fs*.3}" ${r.rug?`fill="#E6BA65" fill-opacity=".22" stroke="${on?'#005642':'#C39E57'}" stroke-width="${fs*(on?.22:.12)}" stroke-dasharray="${fs*.4} ${fs*.25}"`:`fill="${fill}" stroke="${stroke}" stroke-width="${sw}"`}/>`; };
  const bpos=r=>r.rug?[r.x+fs*1.3,r.y+r.h-fs*1.3]:r.ceil?[r.x+r.w/2,r.y+fs*.2]:[r.x+r.w/2,r.y+r.h/2];
  const badge=r=>{ const [bx,by]=bpos(r); return `<circle cx="${bx}" cy="${by}" r="${fs*.75}" fill="${chk.bad.has(r.key)?'#C00001':'#C39E57'}" stroke="#FFFFFF" stroke-width="${fs*.12}"/><text x="${bx}" y="${by+fs*.32}" text-anchor="middle" font-size="${fs*.9}" font-weight="800" fill="${chk.bad.has(r.key)?'#FFFFFF':'#2E2A1B'}" font-family="Cairo,sans-serif" style="pointer-events:none">${nf(r.n)}</text>`; };
  const order=[...items.filter(r=>r.rug),...items.filter(r=>!r.rug&&!r.ceil),...items.filter(r=>r.ceil)];
  const svg=`<svg id="planSvg" viewBox="${-pad} ${-pad} ${X+pad*2} ${Y+pad*2}" style="width:100%;height:auto;display:block;user-select:none" role="img" aria-label="${t.viewPlan}">
    <rect x="${-pad}" y="${-pad}" width="${X+pad*2}" height="${Y+pad*2}" fill="#FFFDF9"/>
    <g stroke="#E9DFCB" stroke-width="${fs*.06}">${Array.from({length:Math.floor(X/50)},(_,i)=>`<line x1="${(i+1)*50}" y1="0" x2="${(i+1)*50}" y2="${Y}"/>`).join('')}${Array.from({length:Math.floor(Y/50)},(_,i)=>`<line x1="0" y1="${(i+1)*50}" x2="${X}" y2="${(i+1)*50}"/>`).join('')}</g>
    <rect x="0" y="0" width="${X}" height="${Y}" fill="none" stroke="#2E2A1B" stroke-width="${fs*.5}"/>
    <line x1="${X*.08}" y1="${Y}" x2="${X*.08+90}" y2="${Y}" stroke="#FFFDF9" stroke-width="${fs*.7}"/><path d="M ${X*.08} ${Y} A 90 90 0 0 1 ${X*.08+90} ${Y-90}" fill="none" stroke="#9B9387" stroke-width="${fs*.1}" stroke-dasharray="${fs*.3} ${fs*.2}"/><line x1="${X*.08}" y1="${Y}" x2="${X*.08}" y2="${Y-90}" stroke="#9B9387" stroke-width="${fs*.12}"/>
    <text x="${X*.08+45}" y="${Y-fs*.4}" text-anchor="middle" font-size="${fs*.8}" fill="#7A7262" font-family="Cairo,sans-serif">${t.door}</text>
    ${order.map(r=>`<g class="pl" data-pk="${r.key}" style="cursor:grab;touch-action:none">${shape(r)}${badge(r)}</g>`).join('')}
    <text x="${X/2}" y="${-pad*.35}" text-anchor="middle" font-size="${fs*1.05}" font-weight="700" fill="#2E2A1B" font-family="Cairo,sans-serif">${nf(X/100)} ${isAr()?'م':'m'}</text>
    <text x="${-pad*.35}" y="${Y/2}" text-anchor="middle" font-size="${fs*1.05}" font-weight="700" fill="#2E2A1B" font-family="Cairo,sans-serif" transform="rotate(-90 ${-pad*.35} ${Y/2})">${nf(Y/100)} ${isAr()?'م':'m'}</text>
  </svg>`;
  const sr=items.find(r=>r.key===sel), any=Object.keys(st.layout||{}).length;
  const bar=`<div class="row between" style="margin-bottom:8px;min-height:40px">${sr?`<div class="row" style="gap:6px"><span class="tag b-gold num">${t.selN(nf(sr.n))}</span>${!sr.round?`<button class="btn btn-line btn-s" data-plrot="${sr.key}">${ic('refresh','s')}${t.rotate}</button>`:''}${(st.layout||{})[sr.key]?`<button class="btn btn-ghost btn-s" data-plreset="${sr.key}">${t.resetOne}</button>`:''}</div>`:`<span class="xs muted">${ic('pin','s')} ${t.dragHint}</span>`}${any?`<button class="btn btn-ghost btn-s" id="planResetAll">${ic('refresh','s')}${t.resetAll}</button>`:''}</div>`;
  const status=chk.msgs.length?`<div class="callout" style="background:var(--err-bg);border-color:#FF887A;margin-top:10px">${ic('info')}<div class="stack" style="gap:2px">${chk.msgs.map(m=>`<span class="small">${m}</span>`).join('')}</div></div>`:`<div class="callout green" style="margin-top:10px">${ic('check')}<span class="small">${t.chkOk}</span></div>`;
  return `<div class="box" id="planBox" style="padding:12px">${bar}${svg}${status}<p class="xs muted" style="margin-top:8px">${ic('info','s')} ${t.planNote}${miss.length?' · '+t.noDims(nf(miss.length)):''}</p></div>`;
}
function refreshPlan(){ const b=F.id('planBox'); if(b) b.outerHTML=planView(S.st,S.st.picks); }
function svgPt(svg,e){ const p=svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
let PD=null;
F.on('pointerdown', e=>{ const g=e.target.closest('#planSvg .pl'); if(!g) return; const svg=g.ownerSVGElement, pt=svgPt(svg,e); PD={g,key:g.dataset.pk,svg,x0:pt.x,y0:pt.y,dx:0,dy:0,moved:false}; try{ g.setPointerCapture(e.pointerId) }catch(_){ } g.style.cursor='grabbing'; e.preventDefault(); });
F.on('pointermove', e=>{ if(!PD) return; const pt=svgPt(PD.svg,e); PD.dx=pt.x-PD.x0; PD.dy=pt.y-PD.y0; if(Math.abs(PD.dx)+Math.abs(PD.dy)>4) PD.moved=true; if(PD.moved) PD.g.setAttribute('transform',`translate(${PD.dx} ${PD.dy})`); });
F.on('pointerup', e=>{ if(!PD) return; const d=PD; PD=null; const st=S.st;
  if(d.moved){ const it=(S._plan?.items||[]).find(r=>r.key===d.key); if(it){ st.layout=Object.assign({},st.layout); st.layout[d.key]=Object.assign({},st.layout[d.key]||{}, {x:Math.round(it.x+d.dx), y:Math.round(it.y+d.dy)}); } }
  st.planSel=d.key; refreshPlan(); });
F.on('pointercancel', ()=>{ if(PD){ PD=null; refreshPlan(); } });
F.on('click', e=>{ const t=e.target.closest('button'); if(!t) return; const d=t.dataset, st=S.st;
  if(d.plrot){ const r=(S._plan?.items||[]).find(x=>x.key===d.plrot); if(!r) return; const nw=r.h, nh=r.w; st.layout=Object.assign({},st.layout); const cur=st.layout[r.key]||{}; st.layout[r.key]=Object.assign({},cur,{rot:!cur.rot, x:Math.round(r.x+r.w/2-nw/2), y:Math.round(r.y+r.h/2-nh/2)}); refreshPlan(); return; }
  if(d.plreset){ st.layout=Object.assign({},st.layout); delete st.layout[d.plreset]; refreshPlan(); return; }
  if(t.id==='planResetAll'){ st.layout={}; st.planSel=null; refreshPlan(); return; }
}, true);
function footMeter(st, picks){
  const {X,Y,items}=layoutPlan(st,picks), t=L10(), lim=rules().maxPct;
  const pct=Math.round(items.filter(r=>r.sec==='furniture').reduce((a,r)=>a+r.w*r.h,0)/(X*Y)*100);
  return `<div class="box"><div class="row between"><div class="h2" style="margin:0">${ic('grid','s')}${t.footT}</div><span class="tag ${pct<=lim?'b-ok':'b-warn'}">${pct<=lim?t.footOk:t.footHigh}</span></div>
   <div class="progress" style="height:10px;margin-top:10px;position:relative;overflow:visible"><i style="width:${Math.min(100,pct)}%;background:${pct<=lim?'var(--green)':'var(--warn)'}"></i><span style="position:absolute;top:-4px;inset-inline-start:${lim}%;width:2px;height:18px;background:var(--ink)"></span></div>
   <p class="small muted" style="margin-top:8px">${t.footS(nf(pct),nf(lim))}</p></div>`;
}
/* ---- the designs the shopper saved from the studio (this browser only) ---- */
const MYKEY='imagine-my-designs';
const isDesign = d => !!d && !!d.st && Array.isArray(d.picks) && d.picks.every(x=>x&&Number.isInteger(x.id));
function myDesigns(){ try{ const l=JSON.parse(localStorage.getItem(MYKEY)||'[]'); return Array.isArray(l)?l.filter(isDesign):[]; }catch(_){ return []; } }
function saveMy(list){ try{ localStorage.setItem(MYKEY, JSON.stringify(list)) }catch(_){ } }
function myCard(d,i){
  const st=d.st, t=L10(), room=esc(roomName(st.room)), sty=esc(styName(st.style));
  return `<article class="card"><div class="media">${roomCanvas(st,d.picks.filter(x=>P(x.id)),{num:false})}</div><div class="body"><div class="row" style="gap:6px"><span class="tag b-green">${room}</span><span class="tag num">${nf(st.L)}×${nf(st.W)}</span></div>
    <h3>${t.resTitle(room,sty)}</h3><div class="row"><button class="btn btn-gold" data-myopen="${i}">${t.openD}</button><button class="btn btn-ghost" data-mydel="${i}">${ic('trash','s')}${t.remove}</button></div></div></article>`;
}
F.on('click', e=>{
  const t=e.target.closest('button,a,[data-sjump]'); if(!t) return; const d=t.dataset, st=S.st;
  if(d.sview){ st.view=d.sview; renderStudioRoom(); return; }
  if(d.sjump!==undefined){ const row=F.id('srow-'+d.sjump); row?.scrollIntoView({behavior:'smooth',block:'center'}); row?.classList.add('lit'); setTimeout(()=>row?.classList.remove('lit'),1600); return; }
  if(t.id==='stSave'){ const list=myDesigns(), snap=clone(st); snap.photo=null; snap.anim=false; snap.picks=null; delete snap.real; list.unshift({st:snap,picks:st.picks,at:Date.now()}); saveMy(list.slice(0,12)); toast(L10().savedD2); return; }
  if(d.myopen!==undefined){ const it=myDesigns()[+d.myopen]; if(!it) return; S.st=Object.assign(ST0(),it.st,{picks:it.picks,anim:true}); go('studio-room'); return; }
  if(d.mydel!==undefined){ const list=myDesigns(); list.splice(+d.mydel,1); saveMy(list); renderSaved(); return; }
}, true);

/* ================= boot (the server — boot.js) ================= */
IBImagineBoot.start(S, { render: () => render(), land: () => land(route()), byLang, persistKey: KEY, Q0, DEF_SETTINGS, app }).catch((e) => { console.error('imagine', e); app.innerHTML = '<div class="wrap page"><div class="empty box"><b>تعذّر تحميل البيانات · Couldn’t load the page</b><p>اعمل رفريش للصفحة.</p></div></div>'; });
