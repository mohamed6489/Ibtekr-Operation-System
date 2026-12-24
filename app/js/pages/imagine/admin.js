/* «تخيّل مع ابتكر» — the team's panel = the prototype's own admin (the Artifact «تخيّل مع ابتكر», js1 + js2 admin) as it is
   (decision 21 in docs/superpowers/plans/2026-12-23-imagine.md). Runs after app.js on app/imagine-admin.html, on the same globals;
   persist() goes to the server through IBImagineAdmin (panel.js). Only the prototype's sample numbers, the «restore demo» button and the
   fashion editor (still «قريبًا») were taken out; the AI tab is the system's own tool and the weekly limit. */
const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" class="logo-svg" role="img" aria-label="Ibtekr Club" viewBox="0 0 163 26" fill="none"><g clip-path="url(#clip0_5987_99049)"><path d="M6.88675 -0.00390625H0V6.73687H6.88675V-0.00390625Z" fill="currentColor"></path><path d="M26.0941 -0.00390625V10.8172H19.2115V6.73687H10.332V-0.00390625H26.0941Z" fill="#C9A259"></path><path d="M26.0922 14.1819V25.5336H4.075C1.8256 25.5336 0 23.7467 0 21.5449V10.1016H6.88675V18.7928H19.2095V14.1819H26.0963H26.0922Z" fill="#C9A259"></path><path d="M39.1211 25.5353V-0.00390625H44.3941V25.5353H39.1211Z" fill="currentColor"></path><path d="M49.2425 25.5353V-0.00390625H59.6338C61.3657 -0.00390625 62.8571 0.207491 64.104 0.630285C65.351 1.05308 66.3249 1.73513 67.0258 2.66847C67.7267 3.60181 68.0772 4.85424 68.0772 6.42576C68.0772 7.4987 67.9671 8.40013 67.7512 9.13802C67.5352 9.87193 67.2051 10.4981 66.7569 11.0087C66.3127 11.5192 65.73 11.9859 65.0168 12.4127C65.7829 12.6879 66.4512 13.0549 67.0217 13.5175C67.5963 13.9802 68.0323 14.5905 68.338 15.3483C68.6436 16.1101 68.7984 17.1113 68.7984 18.3597C68.7984 19.7318 68.5825 20.8765 68.1505 21.8019C67.7186 22.7233 67.0992 23.4612 66.2964 24.0076C65.4936 24.5581 64.5564 24.9489 63.4887 25.1843C62.4211 25.4196 61.2475 25.5393 59.972 25.5393H49.2344L49.2425 25.5353ZM54.5156 10.7654H59.4422C60.3061 10.7654 61.007 10.6338 61.5449 10.3745C62.0788 10.1112 62.474 9.71239 62.7308 9.17791C62.9834 8.64343 63.1138 7.96138 63.1138 7.13972C63.1138 5.96707 62.8 5.12148 62.1766 4.59498C61.5531 4.07247 60.5792 3.80922 59.2548 3.80922H54.5156V10.7654ZM54.5156 21.7221H59.5971C60.4895 21.7221 61.2352 21.6144 61.8302 21.403C62.4292 21.1917 62.8856 20.8127 63.2075 20.2623C63.5254 19.7159 63.6843 18.954 63.6843 17.9808C63.6843 17.2309 63.558 16.6207 63.3013 16.15C63.0445 15.6754 62.7145 15.3204 62.307 15.0851C61.8995 14.8497 61.4471 14.6782 60.95 14.5785C60.4528 14.4788 59.9638 14.4309 59.4789 14.4309H54.5115V21.7221H54.5156Z" fill="currentColor"></path><path d="M77.3575 25.5353V4.37162H70.3281V-0.00390625H89.4317V4.37162H82.6305V25.5353H77.3575Z" fill="currentColor"></path><path d="M92.3008 25.5353V-0.00390625H109.644V4.29583H97.5698V10.5021H107.35V14.7261H97.5698V21.2315H109.644V25.5313H92.3008V25.5353Z" fill="currentColor"></path><path d="M113.352 25.5353V-0.00390625H118.625V10.7654L121.909 10.6896L127.105 -0.00390625H132.606L126.457 12.636L133.03 25.5393H127.374L121.95 15.3324L118.625 15.4081V25.5432H113.352V25.5353Z" fill="currentColor"></path><path d="M135.703 25.5353V-0.00390625H145.903C147.989 -0.00390625 149.742 0.259343 151.156 0.781853C152.57 1.30436 153.625 2.17787 154.326 3.39839C155.027 4.61891 155.377 6.27818 155.377 8.37221C155.377 10.2189 155.039 11.7705 154.367 13.0269C153.69 14.2873 152.667 15.2127 151.29 15.811L155.377 25.5353H149.839L146.4 16.9717H140.976V25.5353H135.703ZM140.972 12.7477H146.017C146.983 12.7477 147.761 12.5682 148.348 12.2053C148.935 11.8423 149.354 11.3318 149.607 10.6736C149.86 10.0115 149.99 9.25768 149.99 8.41209C149.99 7.01608 149.66 5.97106 148.996 5.26906C148.332 4.57105 147.301 4.22005 145.903 4.22005H140.976V12.7477H140.972Z" fill="currentColor"></path><path d="M162.998 24.1311C162.998 24.4143 162.961 24.6457 162.888 24.8251C162.814 25.0086 162.7 25.1522 162.545 25.2559C162.39 25.3596 162.195 25.4354 161.954 25.4753C161.714 25.5152 161.429 25.5351 161.099 25.5351C160.769 25.5351 160.475 25.5152 160.239 25.4753C159.998 25.4354 159.803 25.3596 159.648 25.2559C159.493 25.1522 159.379 25.0046 159.302 24.8212C159.224 24.6377 159.188 24.3984 159.188 24.1112C159.188 23.9955 159.196 23.8719 159.208 23.7482C159.224 23.6206 159.24 23.4969 159.261 23.3813C159.281 23.2616 159.302 23.1619 159.322 23.0781L159.917 23.0981C159.901 23.1699 159.888 23.2576 159.876 23.3613C159.864 23.469 159.856 23.5727 159.848 23.6844C159.839 23.7921 159.835 23.8958 159.835 23.9915C159.835 24.159 159.856 24.2986 159.901 24.4023C159.945 24.51 160.015 24.5898 160.117 24.6496C160.218 24.7095 160.349 24.7494 160.508 24.7693C160.667 24.7892 160.866 24.8012 161.099 24.8012C161.331 24.8012 161.527 24.7892 161.685 24.7693C161.844 24.7494 161.975 24.7095 162.073 24.6536C162.17 24.5978 162.244 24.514 162.289 24.4063C162.333 24.2986 162.358 24.159 162.358 23.9875C162.358 23.8479 162.35 23.6924 162.333 23.5209C162.317 23.3494 162.301 23.2098 162.289 23.0941L162.879 23.0781C162.896 23.1619 162.916 23.2616 162.937 23.3813C162.957 23.4969 162.973 23.6206 162.985 23.7522C162.998 23.8838 163.006 24.0115 163.006 24.1391L162.998 24.1311Z" fill="#C9A259"></path><path d="M162.938 17.9782H159.246V17.2482H162.302V15.8203H162.934V17.9782H162.938Z" fill="#C9A259"></path><path d="M162.995 9.15001C162.995 9.44517 162.954 9.69645 162.877 9.90386C162.799 10.1113 162.665 10.2668 162.481 10.3705C162.294 10.4782 162.05 10.5301 161.74 10.5301H159.25V9.80015H161.768C161.98 9.80015 162.135 9.74431 162.229 9.63263C162.323 9.52095 162.367 9.3614 162.367 9.15001C162.367 8.92664 162.323 8.75912 162.229 8.64744C162.135 8.53576 161.98 8.47992 161.768 8.47992H159.25V7.75H161.732C162.041 7.75 162.29 7.80185 162.477 7.90954C162.665 8.01724 162.799 8.17279 162.881 8.3802C162.962 8.58761 163.003 8.84288 163.003 9.15001H162.995Z" fill="#C9A259"></path><path d="M162.938 2.70055H159.246V1.26065C159.246 1.02134 159.279 0.813927 159.34 0.642416C159.401 0.470905 159.499 0.335292 159.633 0.239565C159.768 0.143838 159.951 0.0959741 160.175 0.0959741C160.33 0.0959741 160.46 0.111929 160.566 0.139849C160.672 0.171758 160.762 0.215633 160.835 0.275462C160.909 0.335292 160.978 0.419053 161.039 0.51478C161.08 0.407087 161.133 0.315349 161.198 0.235576C161.263 0.155804 161.353 0.0959741 161.463 0.0520993C161.573 0.00822438 161.72 -0.0117188 161.899 -0.0117188C162.099 -0.0117188 162.262 0.0201903 162.396 0.0800196C162.531 0.139849 162.636 0.22361 162.714 0.335292C162.791 0.446973 162.848 0.574609 162.885 0.722188C162.918 0.869768 162.938 1.0333 162.938 1.2088V2.69656V2.70055ZM160.807 1.97063V1.28857C160.807 1.16891 160.786 1.07319 160.75 0.997404C160.713 0.92162 160.656 0.869767 160.579 0.83387C160.501 0.797972 160.403 0.782018 160.285 0.782018C160.114 0.782018 159.992 0.825893 159.918 0.909654C159.841 0.997404 159.804 1.12903 159.804 1.31251V1.96664H160.811L160.807 1.97063ZM162.388 1.97063V1.26863C162.388 1.14498 162.372 1.04128 162.343 0.957517C162.31 0.873756 162.258 0.809938 162.18 0.766063C162.103 0.722188 161.993 0.698257 161.85 0.698257C161.74 0.698257 161.654 0.714211 161.585 0.750109C161.516 0.786006 161.467 0.829881 161.43 0.885722C161.398 0.941563 161.373 1.00538 161.357 1.07319C161.341 1.14099 161.337 1.2088 161.337 1.27661V1.96265H162.392L162.388 1.97063Z" fill="#C9A259"></path></g><defs><clipPath id="clip0_5987_99049"><rect width="163" height="25.5392" fill="white"></rect></clipPath></defs></svg>`;

/* ================= the panel's words ================= */
Object.assign(T.ar,{
  vAdmin:'لوحة التحكم',
  rooms:'الغرف', fashion:'الفاشون', searchPh:'دوّر بقطعة أو صانع أو ستايل…',
  noResults:'مفيش تصميمات بالفلاتر دي.', clear:'امسح الفلاتر',
  from:'من', to:'إلى', who:'لمين؟', women:'ستات', men:'رجالة',
  view:'شوف التصميم',
  aOverview:'نظرة عامة', aLibrary:'مكتبة التصميمات', aNew:'تصميم جديد', aQueue:'طابور الصور', aSettings:'الإعدادات', aAI:'ربط الذكاء الاصطناعي', aMap:'ربط الكاتيجوريز', aQ:'أسئلة العميل', aCom:'البيع والتنويه',
  kPub:'تصميمات منشورة', kViews:'مشاهدات (٣٠ يوم)', kATC:'إضافات للعربة',
  topLooks:'أكتر التصميمات إضافة للعربة', stock:'تنبيهات المخزون', allOk:'كل القطع متوفرة', altShown:'بديل ظاهر', imgState:'حالة الصور', imgDone:'صورة جاهزة', imgPending:'مستنية صورة',
  newRoom:'غرفة جديدة', newLookF:'لوك فاشون جديد', searchLib:'دوّر في التصميمات…', status:'الحالة', st:{pub:'منشور',draft:'مسودة',hidden:'مخفي'},
  colD:'التصميم', colT:'النوع', colP:'القطع', colTot:'الإجمالي', colImg:'الصورة', colS:'الحالة',
  editA:'تعديل', dupA:'نسخة', pubA:'انشر', hideA:'إخفاء', delA:'حذف', copySuffix:' (نسخة)', dupT:'اتعملت نسخة كمسودة', delQ:t=>`تحذف «${t}»؟`, delS:'التصميم هيتشال من المعرض ومن المكتبة. المنتجات نفسها مش هتتأثر في المتجر.', delYes:'احذف', cancel:'إلغاء', deleted:'اتحذف التصميم',
  edTitleNew:'تصميم جديد', edTitle:'تعديل التصميم', secBasic:'البيانات', secClass:'التصنيف', secProd:'المنتجات', secImg:'صورة المشهد', secPrev:'معاينة الكارت',
  tAr:'العنوان بالعربي', tEn:'العنوان بالإنجليزي', dAr:'الوصف بالعربي', dEn:'الوصف بالإنجليزي', roomT:'الغرفة', occT:'المناسبة', mainT:'القطعة الأساسية', stylesT:'الطابع / الستايل', colorsT:'الألوان', lightT:'الإضاءة',
  addProducts:'أضف منتجات', heroP:'رئيسية', noProducts:'لسه مفيش منتجات. ضيف ٢ على الأقل.', need2:'لازم منتجين على الأقل', needTitle:'اكتب عنوان بالعربي',
  upload:'ارفع صورة', replaceImg:'غيّر الصورة', removeImg:'شيل الصورة', genAI:'ولّد بالذكاء الاصطناعي', hotHelp:'اختار قطعة، وبعدين دوس على مكانها في الصورة عشان تحط النقطة.', placeFor:'حط نقطة لـ:', clearDot:'شيل النقطة',
  imgNoteUp:'ارفع صورة المشهد اللي ولّدتها (مثلًا من تطبيق Magnific أو Gemini)، وبعدين حط النقط على القطع.', imgNotePending:'لحد ما تترفع أو تتولد صورة، الكارت بيعرض صورة القطعة الرئيسية كصورة مؤقتة.',
  prompt:'التعليمات للموديل (Prompt)', autoPrompt:'رجّع التعليمات التلقائية', saveD:'احفظ', savedD:'اتحفظ التصميم', created:'اتعمل التصميم', discard:'إلغاء',
  pickerT:'أضف منتجات من المتجر', pickerS:'منتجات متوفرة بس', allCats:'كل الكاتيجوريز', done:n=>`تم (${n})`,
  queueT:'طابور الصور', provider:'المزوّد', queueS:'التصميمات اللي لسه مستنية صورة مشهد. ارفعلها صورة أو ولّدها لما المزوّد يتربط.', genSel:'ولّد المحدد', uploadFor:'ارفع صورة',
  model:'الموديل',
  mapNote:'كل خانة في التصميم التلقائي بتتملى من الكاتيجوري المربوطة بيها. الكاتيجوريز المكررة (Summer / Bestseller / Special Offers) مستبعدة.', avail:'منتجات متاحة',
  qNote:'أي تعديل هنا بيظهر فورًا في أسئلة العميل.', addOpt:'ضيف', optPh:'اختيار جديد', shown:'ظاهر', off:'مقفول',
  fName:'اسم الميزة', waN:'رقم واتساب الطلبات', disclaimer:'نص التنويه', oosRule:'لو قطعة في التصميم خلصت', oosAlt:'يظهر بديل من نفس الكاتيجوري', oosHide:'التصميم يستخبى', oosShow:'يظهر عادي والقطعة ما تتضافش', saveSet:'احفظ الإعدادات', savedSet:'اتحفظت الإعدادات',
  mainOpts:{abaya:'عباية',cardigan:'كارديجان / جاكيت',bag:'شنطة',scarf:'طرحة وشال'},
  aRules:'المقاسات والميزانية', aPal:'باليتات الألوان', rulesS:'القواعد اللي محرك التصميم بيختار بيها القطع على مقاس الأوضة.', smallMax:'الأوضة الصغيرة لحد (م²)', medMax:'المتوسطة لحد (م²)', clear:'مسافة حرة حوالين القطعة الأساسية (سم)', maxPct:'أقصى نسبة للعفش من مساحة الأرض (٪)', chF:'معامل قطر النجفة (سم لكل متر من الطول+العرض)',
  perSec:'عدد القطع في كل قسم', cls:'المقاس', noSizeT:'منتجات من غير مقاس', noSizeS:n=>`${n} منتج مش عليهم خانة Size في ووكومرس، فمش بيدخلوا في الاختيار التلقائي للعفش والسجاد. كمّل مقاساتهم من ووكومرس.`,
  palS:'كل ستايل ليه باليتات ألوان. ألوان المنتجات (من خانة Color في ووكومرس) هي اللي بتتطابق مع الباليتة.', addPal:'ضيف باليتة', palName:'اسم الباليتة', tags:'ألوان المنتجات', fashionSt:'حالة الفاشون', fsSoonO:'قريبًا (يظهر للعميل كـ«قريبًا»)', fsHideO:'مخفي تمامًا', roleT:'الدور في الأوضة', catsT:'الأقسام في الموقع', addCat:'ضيف قسم'
});
Object.assign(T.en,{
  vAdmin:'Admin panel',
  rooms:'Rooms', fashion:'Fashion', searchPh:'Search a piece, maker or style…',
  noResults:'No designs match these filters.', clear:'Clear filters',
  from:'From', to:'To', who:'For', women:'Women', men:'Men',
  view:'View design',
  aOverview:'Overview', aLibrary:'Design library', aNew:'New design', aQueue:'Image queue', aSettings:'Settings', aAI:'AI connection', aMap:'Category mapping', aQ:'Customer questions', aCom:'Selling & notice',
  kPub:'Published designs', kViews:'Views (30 days)', kATC:'Add-to-carts',
  topLooks:'Most added-to-cart designs', stock:'Stock alerts', allOk:'All pieces in stock', altShown:'Alternative shown', imgState:'Image status', imgDone:'Image ready', imgPending:'Needs an image',
  newRoom:'New room', newLookF:'New fashion look', searchLib:'Search designs…', status:'Status', st:{pub:'Published',draft:'Draft',hidden:'Hidden'},
  colD:'Design', colT:'Type', colP:'Pieces', colTot:'Total', colImg:'Image', colS:'Status',
  editA:'Edit', dupA:'Duplicate', pubA:'Publish', hideA:'Hide', delA:'Delete', copySuffix:' (copy)', dupT:'Duplicated as a draft', delQ:t=>`Delete “${t}”?`, delS:'The design is removed from the gallery and the library. The products themselves stay in the store.', delYes:'Delete', cancel:'Cancel', deleted:'Design deleted',
  edTitleNew:'New design', edTitle:'Edit design', secBasic:'Details', secClass:'Classification', secProd:'Products', secImg:'Scene image', secPrev:'Card preview',
  tAr:'Arabic title', tEn:'English title', dAr:'Arabic description', dEn:'English description', roomT:'Room', occT:'Occasion', mainT:'Main piece', stylesT:'Style', colorsT:'Colours', lightT:'Lighting',
  addProducts:'Add products', heroP:'Main', noProducts:'No products yet. Add at least 2.', need2:'Add at least two products', needTitle:'Write an Arabic title',
  upload:'Upload image', replaceImg:'Replace image', removeImg:'Remove image', genAI:'Generate with AI', hotHelp:'Pick a piece, then tap its place in the image to drop the dot.', placeFor:'Place a dot for:', clearDot:'Remove dot',
  imgNoteUp:'Upload the scene image you generated (for example in the Magnific or Gemini app), then place the dots on the pieces.', imgNotePending:'Until an image is uploaded or generated, the card shows the main piece’s photo as a temporary image.',
  prompt:'Model instructions (prompt)', autoPrompt:'Restore automatic prompt', saveD:'Save', savedD:'Design saved', created:'Design created', discard:'Cancel',
  pickerT:'Add products from the store', pickerS:'In-stock products only', allCats:'All categories', done:n=>`Done (${n})`,
  queueT:'Image queue', provider:'Provider', queueS:'Designs still waiting for a scene image. Upload one, or generate once a provider is connected.', genSel:'Generate selected', uploadFor:'Upload image',
  model:'Model',
  mapNote:'Each slot in an automatic design is filled from its linked category. Duplicate categories (Summer / Bestseller / Special Offers) are excluded.', avail:'Available products',
  qNote:'Changes here show up immediately in the customer questions.', addOpt:'Add', optPh:'New option', shown:'Shown', off:'Off',
  fName:'Feature name', waN:'WhatsApp order number', disclaimer:'Notice text', oosRule:'When a piece in a design sells out', oosAlt:'Show an alternative from the same category', oosHide:'Hide the design', oosShow:'Show it; the piece can’t be added', saveSet:'Save settings', savedSet:'Settings saved',
  mainOpts:{abaya:'Abaya',cardigan:'Cardigan / jacket',bag:'Bag',scarf:'Scarf & shawl'},
  aRules:'Sizes & budget', aPal:'Colour palettes', rulesS:'The rules the design engine uses to pick pieces that fit the room.', smallMax:'Small room up to (m²)', medMax:'Medium room up to (m²)', clear:'Free space around the main piece (cm)', maxPct:'Max furniture share of floor area (%)', chF:'Chandelier diameter factor (cm per metre of length+width)',
  perSec:'Pieces per section', cls:'Size', noSizeT:'Products without a size', noSizeS:n=>`${n} products have no Size attribute in WooCommerce, so they aren’t picked automatically for furniture and rugs. Add their sizes in WooCommerce.`,
  palS:'Each style has its own colour palettes. Product colours (from the WooCommerce Color attribute) are matched against the palette.', addPal:'Add palette', palName:'Palette name', tags:'Product colours', fashionSt:'Fashion status', fsSoonO:'Coming soon (shown as “Soon”)', fsHideO:'Hidden', roleT:'Role in the room', catsT:'Site categories', addCat:'Add category'
});

/* ================= admin ================= */
const stats = L => IBImagineAdmin.statsOf(L); // the page's own counters (the server's — imagine_stats), not the prototype's sample
const pendingImgs = () => S.looks.filter(l=>!hasImg(l));
function adminShell(sec, inner){
  const t=L10();
  const nav=[['admin-overview','chart',t.aOverview],['admin-library','grid',t.aLibrary,S.looks.filter(l=>l.kind==='room').length],['admin-queue','queue',t.aQueue,pendingImgs().filter(l=>l.kind==='room').length]];
  const set=[['admin-home','home','الواجهة الرئيسية'],['admin-links','link','لينكات الصفحة'],['admin-rules','tag',t.aRules],['admin-palettes','palette',t.aPal],['admin-mapping','link',t.aMap],['admin-ai','plug',t.aAI],['admin-questions','list',t.aQ],['admin-discounts','tag',DW().title],['admin-commerce','store',t.aCom]];
  const item=([h,i,label,c])=>`<a href="#${h}" class="${sec===h?'on':''}">${ic(i)}${label}${c!=null?`<span class="cnt num">${nf(c)}</span>`:''}</a>`;
  app.innerHTML=`<div class="admin"><nav class="side" aria-label="${t.vAdmin}"><div class="brand">${LOGO}</div>
    ${nav.map(item).join('')}<a href="#admin-new-room" class="${sec==='admin-new'?'on':''}">${ic('plus')}${t.aNew}</a><div class="grp-l">${t.aSettings}</div>
    ${set.map(item).join('')}<div class="spacer"></div><a class="lnk" href="${esc(IBImagineAdmin.pageHref())}" target="_blank" rel="noopener">${ic('eye')}${IBImagineAdmin.word('customer')}</a></nav>
    <main class="main"><div class="in">${inner}</div></main></div>`;
  // on a phone the menu is one line that slides: the page we are on is the one in view
  const sd=app.querySelector('.side'), on=sd.querySelector('a.on'); if(on&&sd.scrollWidth>sd.clientWidth){ const a=on.getBoundingClientRect(), b=sd.getBoundingClientRect(); sd.scrollLeft+=a.left+a.width/2-b.left-b.width/2; }
}
function adminOverview(){
  const pub=S.looks.filter(l=>l.status==='pub'), st=S.looks.map(L=>({L,...stats(L)}));
  const views=st.reduce((s,x)=>s+x.views,0), atc=st.reduce((s,x)=>s+x.atc,0), rev=st.reduce((s,x)=>s+x.wa,0);
  const top=[...st].sort((a,b)=>b.atc-a.atc).slice(0,7), max=top[0]?.atc||1, alerts=S.looks.filter(L=>L.oos), pend=pendingImgs();
  adminShell('admin-overview',`
   <div class="page-h"><div><h1>${L10().aOverview}</h1><p class="xs muted">${ic('info','s')} ${IBImagineAdmin.word('sample')}</p></div><a class="btn btn-gold" href="#admin-new-room">${ic('plus')}${L10().aNew}</a></div>
   ${IBImagineAdmin.seedCard()}
   <div class="kpis"><div class="kpi"><div class="l">${L10().kPub}</div><div class="v num">${nf(pub.length)}</div></div><div class="kpi"><div class="l">${L10().kViews}</div><div class="v num">${nf(views)}</div></div>
     <div class="kpi"><div class="l">${L10().kATC}</div><div class="v num">${nf(atc)}</div></div><div class="kpi"><div class="l">${IBImagineAdmin.word('kWa')}</div><div class="v num">${nf(rev)}</div></div></div>
   <div class="cols">
     <div class="box"><h2>${L10().topLooks}</h2><div class="bars">${top.map(x=>`<div class="bar"><a href="#admin-edit-${x.L.id}" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);text-decoration:none">${esc(lv(x.L.title))}</a><span class="tr"><i style="width:${x.atc/max*100}%"></i></span><span class="v num">${nf(x.atc)}</span></div>`).join('')}</div></div>
     <div class="stack" style="gap:18px">
       <div class="box"><h2>${L10().imgState}</h2><div class="row between"><span class="tag b-ok">${ic('check','s')}${L10().imgDone}: <span class="num">${nf(S.looks.length-pend.length)}</span></span><span class="tag b-warn">${ic('image','s')}${L10().imgPending}: <span class="num">${nf(pend.length)}</span></span></div>
         <div class="progress" style="margin-top:12px;height:8px"><i style="width:${(S.looks.length-pend.length)/Math.max(1,S.looks.length)*100}%"></i></div>
         <a class="btn btn-line btn-s" href="#admin-queue" style="margin-top:12px">${ic('queue','s')}${L10().aQueue}</a></div>
       <div class="box"><h2>${L10().stock}</h2>${alerts.length?alerts.map(L=>{const fx=S.replaced[L.id]?.[L.oos];return `<div class="row between" style="padding-block:6px;flex-wrap:nowrap"><span><a href="#admin-edit-${L.id}">${esc(lv(L.title))}</a><br><span class="xs muted">${esc(pname(P(L.oos)))} · ${L10().oos}</span></span><span class="tag ${fx?'b-ok':'b-warn'}">${fx?L10().replaced:L10().altShown}</span></div>`}).join(''):''}
         <p class="xs muted" style="padding-top:6px">${ic('check','s')} ${nf(S.looks.length-alerts.length)} ${isAr()?'تصميم':'designs'}: ${L10().allOk}</p></div>
     </div></div>`);
  IBImagineAdmin.seedWire(); // the starting looks (decision 18 — panel.js)
}
function libRows(){
  const f=S.lib, q=f.q.trim().toLowerCase();
  return S.looks.filter(L=>(f.type==='all'||L.kind===f.type)&&(f.st==='all'||L.status===f.st)&&(!q||(L.title.ar+' '+L.title.en).toLowerCase().includes(q)));
}
function adminLibrary(){
  const f=S.lib, rows=libRows();
  adminShell('admin-library',`
   <div class="page-h"><div><h1>${L10().aLibrary}</h1><p class="small muted"><span class="num">${nf(S.looks.length)}</span> ${isAr()?'تصميم':'designs'}</p></div>
     <div class="row"><a class="btn btn-gold" href="#admin-new-room">${ic('plus')}${L10().newRoom}</a></div></div>
   <div class="box" style="padding:12px"><div class="row between">
     <label class="search" style="max-width:300px"><span class="sr">${L10().searchLib}</span>${ic('search')}<input id="libQ" type="search" placeholder="${L10().searchLib}" value="${esc(f.q)}"></label>
     <div class="row"><div class="seg">${['all','room','fashion'].map(k=>`<button data-libtype="${k}" aria-pressed="${f.type===k}">${k==='all'?L10().all:k==='room'?L10().rooms:L10().fashion}</button>`).join('')}</div>
       <select class="inp-s" id="libSt" aria-label="${L10().status}"><option value="all">${L10().status}: ${L10().all}</option>${Object.entries(L10().st).map(([k,v])=>`<option value="${k}" ${f.st===k?'selected':''}>${v}</option>`).join('')}</select></div></div></div>
   <div class="box" style="padding:6px 12px"><div class="tbl-w">${rows.length?`<table class="lib"><thead><tr><th></th><th>${L10().colD}</th><th>${L10().colT}</th><th>${L10().colP}</th><th>${L10().colTot}</th><th>${L10().colImg}</th><th>${L10().colS}</th><th></th></tr></thead><tbody>
    ${rows.map(L=>`<tr><td><img class="mini" src="${L.thumb||L.image?esc(L.thumb||L.image):pimg(heroOf(L))}" alt="" loading="lazy"></td>
      <td style="min-width:180px"><a href="#admin-edit-${L.id}" style="font-weight:700;color:var(--ink);text-decoration:none">${esc(lv(L.title))}</a><div class="xs muted">${esc(labelOf(L)||'')}${L.oos?` · <span style="color:var(--warn)">${L10().altShown}</span>`:''}</div></td>
      <td>${L.kind==='room'?L10().rooms:L10().fashion}</td><td class="num">${nf(L.items.length)}</td><td style="white-space:nowrap">${money(lookTotal(L))}</td>
      <td>${hasImg(L)?`<span class="tag b-ok">${L10().imgDone}</span>`:`<span class="tag b-warn">${L10().imgPending}</span>`}</td>
      <td><span class="tag ${L.status==='pub'?'b-green':L.status==='draft'?'b-gold':''}">${L10().st[L.status]}</span></td>
      <td><div class="row" style="flex-wrap:nowrap;gap:4px"><a class="btn btn-line btn-s" href="#admin-edit-${L.id}">${ic('edit','s')}${L10().editA}</a>
        <span class="rel"><button class="icon-btn sq" data-menu="${L.id}" aria-label="more" aria-haspopup="menu">${ic('dots','s')}</button></span></div></td></tr>`).join('')}
   </tbody></table>`:`<div class="empty">${ic('search')}<b>${L10().noResults}</b></div>`}</div></div>`);
}
function openMenu(btn){
  document.querySelectorAll('.menu').forEach(m=>m.remove());
  const L=lookById(btn.dataset.menu), m=document.createElement('div'); m.className='menu'; m.setAttribute('role','menu');
  m.innerHTML=`<button data-act="view" data-id="${L.id}">${ic('eye','s')}${L10().view}</button><button data-act="dup" data-id="${L.id}">${ic('dup','s')}${L10().dupA}</button>
   <button data-act="toggle" data-id="${L.id}">${ic(L.status==='pub'?'eyeoff':'eye','s')}${L.status==='pub'?L10().hideA:L10().pubA}</button><button data-act="del" data-id="${L.id}" class="dang">${ic('trash','s')}${L10().delA}</button>`;
  btn.parentElement.appendChild(m);
}
function confirmDelete(id){
  const L=lookById(id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" style="width:min(440px,100%)" role="alertdialog" aria-modal="true" aria-labelledby="dt"><div class="sheet-body">
   <h2 id="dt" style="font-size:19px">${L10().delQ(esc(lv(L.title)))}</h2><p class="small muted">${L10().delS}</p></div>
   <div class="sheet-foot"><button class="btn btn-ghost" data-close>${L10().cancel}</button><button class="btn btn-danger" data-delyes="${id}">${ic('trash','s')}${L10().delYes}</button></div></div></div>`;
}
function newLook(kind){
  const id=(kind==='room'?'r-':'f-')+Date.now().toString(36);
  const base={id, kind, title:{ar:'',en:''}, desc:{ar:'',en:''}, items:[], hero:null, styles:[], colors:[], status:'draft', image:null, hotspots:{}, created:new Date().toISOString().slice(0,10), isNew:true};
  if(kind==='room') Object.assign(base,{room:'living', light:'natural'}); else Object.assign(base,{who:'women', occasion:'daily', main:'abaya'});
  return base;
}
function genPrompt(D){
  const names=D.items.map(i=>P(i.id)?.en).filter(Boolean).join(', ');
  if(D.kind==='room') return `Photorealistic interior photo of an Egyptian ${optEn('room','room',D.room).toLowerCase()}, ${(D.styles||[]).map(v=>optEn('room','styles',v)).join(' + ')||'natural'} style, ${(D.colors||[]).map(v=>optEn('room','colors',v)).join(', ')||'neutral'} palette, ${(optEn('room','light',D.light)||'natural light').toLowerCase()}. Place EXACTLY these handmade products from the reference images, keeping shape, colour, weave and proportions unchanged: ${names}. Eye-level wide shot, natural daylight, no text, no logos.`;
  return `Fashion lookbook photo, full-body ${D.who==='men'?'male':'female, modestly styled'} model, ${T.en.occOpts[D.occasion].toLowerCase()} setting in Egypt. Use EXACTLY these handmade products from the reference images without changing pattern, colours or stitching: ${names}. Soft daylight, no text, no logos.`;
}
let HOT=null;
function adminEditor(){
  const D=S.draft, isNew=!!D.isNew, kind=D.kind, total=D.items.reduce((s,i)=>s+P(i.id).price*i.qty,0), err=S.draftErr||{};
  const chipset=(exp,key,multi)=>`<div class="chips">${qq(exp,key).opts.map(o=>`<button class="chip" data-dk="${key}" data-v="${o.v}" data-multi="${multi?1:''}" aria-pressed="${multi?(D[key]||[]).includes(o.v):D[key]===o.v}">${o.sw?`<span class="sw">${o.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:''}${esc(lv(o))}</button>`).join('')}</div>`;
  if(HOT && !D.items.some(i=>i.id===HOT)) HOT=null; if(!HOT && D.items[0]) HOT=D.items[0].id;
  const idx=id=>D.items.findIndex(i=>i.id==id)+1;
  const preview={...D, status:'pub'};
  adminShell(isNew?'admin-new':'admin-library',`
   <div class="page-h"><div><nav class="crumbs" style="padding:0"><a href="#admin-library">${L10().aLibrary}</a>${ic('chev','flip s')}<span>${isNew?L10().edTitleNew:esc(lv(D.title)||L10().edTitle)}</span></nav><h1>${isNew?(kind==='room'?L10().newRoom:L10().newLookF):L10().edTitle}</h1></div>
     <div class="row">${isNew?'':`<button class="btn btn-danger" data-act="del" data-id="${D.id}">${ic('trash','s')}${L10().delA}</button>`}<a class="btn btn-ghost" href="#admin-library">${L10().discard}</a><button class="btn btn-gold" id="saveDraft">${ic('check')}${L10().saveD}</button></div></div>
   <div class="cols">
    <div class="stack" style="gap:18px">
     <section class="box form"><div class="h2">${ic('edit','s')}${L10().secBasic}</div>
       <div class="two"><div class="field"><label for="dtAr">${L10().tAr}</label><input class="inp ${err.title?'bad':''}" id="dtAr" data-df="title.ar" value="${esc(D.title.ar)}">${err.title?`<span class="err-t">${L10().needTitle}</span>`:''}</div>
         <div class="field"><label for="dtEn">${L10().tEn}</label><input class="inp ltr" id="dtEn" data-df="title.en" value="${esc(D.title.en)}"></div></div>
       <div class="two"><div class="field"><label for="ddAr">${L10().dAr}</label><textarea class="inp" id="ddAr" data-df="desc.ar">${esc(D.desc.ar)}</textarea></div>
         <div class="field"><label for="ddEn">${L10().dEn}</label><textarea class="inp ltr" id="ddEn" data-df="desc.en">${esc(D.desc.en)}</textarea></div></div>
       <div class="field"><span class="lab">${L10().status}</span><div class="seg">${Object.entries(L10().st).map(([k,v])=>`<button data-dstatus="${k}" aria-pressed="${D.status===k}">${v}</button>`).join('')}</div></div></section>
     <section class="box form"><div class="h2">${ic('tag','s')}${L10().secClass}</div>
       
       ${kind==='room'?`<div class="two"><div class="field"><label for="dRoom">${L10().roomT}</label><select class="inp" id="dRoom" data-dsel="room">${roomOpts().map(o=>`<option value="${esc(o.v)}" ${D.room===o.v?'selected':''}>${esc(lv(o))}</option>`).join('')}</select></div>
         <div class="field"><label for="dLight">${L10().lightT}</label><select class="inp" id="dLight" data-dsel="light">${qq('room','light').opts.map(o=>`<option value="${o.v}" ${D.light===o.v?'selected':''}>${esc(lv(o))}</option>`).join('')}</select></div></div>
         <div class="field"><span class="lab">${L10().stylesT}</span>${chipset('room','styles',true)}</div><div class="field"><span class="lab">${L10().colorsT}</span>${chipset('room','colors',true)}</div>`
       :`<div class="two"><div class="field"><label for="dOcc">${L10().occT}</label><select class="inp" id="dOcc" data-dsel="occasion">${Object.entries(L10().occOpts).map(([k,v])=>`<option value="${k}" ${D.occasion===k?'selected':''}>${v}</option>`).join('')}</select></div>
         <div class="field"><label for="dMain">${L10().mainT}</label><select class="inp" id="dMain" data-dsel="main">${Object.entries(L10().mainOpts).map(([k,v])=>`<option value="${k}" ${D.main===k?'selected':''}>${v}</option>`).join('')}</select></div></div>
         <div class="field"><span class="lab">${L10().who}</span><div class="seg">${['women','men'].map(k=>`<button data-dwho="${k}" aria-pressed="${D.who===k}">${L10()[k]}</button>`).join('')}</div></div>
         <div class="field"><span class="lab">${L10().stylesT}</span>${chipset('fashion','styles',true)}</div><div class="field"><span class="lab">${L10().colorsT}</span>${chipset('fashion','colors',true)}</div>`}</section>
     <section class="box"><div class="row between" style="margin-bottom:8px"><div class="h2" style="margin:0">${ic('bag','s')}${L10().secProd} <span class="muted num small">(${nf(D.items.length)})</span></div><button class="btn btn-green btn-s" id="openPicker">${ic('plus','s')}${L10().addProducts}</button></div>
       ${err.items?`<p class="err-t">${L10().need2}</p>`:''}
       ${D.items.length?`<div class="ed-items">${D.items.map(it=>{const p=P(it.id);return `<div class="ed-item"><img src="${pimg(it.id)}" alt=""><div style="min-width:0"><b class="small" style="display:block">${esc(pname(p))}</b><span class="xs muted"><span class="ltr">${esc(p.maker)}</span> · ${money(p.price)}</span></div>
         <label class="hero-r"><input type="radio" name="hero" data-dhero="${it.id}" ${D.hero===it.id?'checked':''}>${L10().heroP}</label>
         <span class="qty"><button data-dqty="${it.id}" data-d="-1" aria-label="−">${ic('minus','s')}</button><span class="num">${nf(it.qty)}</span><button data-dqty="${it.id}" data-d="1" aria-label="+">${ic('plus','s')}</button></span>
         <button class="icon-btn sq" data-drm="${it.id}" aria-label="${L10().remove}">${ic('trash','s')}</button></div>`}).join('')}</div>
         <div class="row between" style="border-top:1px dashed var(--line-2);padding-top:10px;margin-top:4px"><span class="muted small">${L10().total}</span><b>${money(total)}</b></div>`:`<div class="empty" style="padding:22px">${ic('bag')}<p class="small">${L10().noProducts}</p></div>`}</section>
     <section class="box stack"><div class="h2" style="margin:0">${ic('image','s')}${L10().secImg}</div>
       ${D.image?`<div class="ed-scene" id="edScene"><img src="${D.image}" alt="">${Object.entries(D.hotspots||{}).filter(([id])=>D.items.some(i=>i.id==id)).map(([id,[x,y]])=>`<span class="dot num" style="left:${x}%;top:${y}%;pointer-events:none;${+id===HOT?'background:var(--green);color:var(--on-green)':''}">${nf(idx(id))}</span>`).join('')}</div>
         <p class="xs muted">${ic('pin','s')} ${L10().hotHelp}</p>
         <div class="row" style="align-items:flex-start"><span class="lbl">${L10().placeFor}</span><div class="pchips">${D.items.map(it=>`<button data-hot="${it.id}" aria-pressed="${HOT===it.id}"><img src="${pimg(it.id)}" alt=""><span class="num">${nf(idx(it.id))}</span>${(D.hotspots||{})[it.id]?`<span class="ok">${ic('check','s')}</span>`:''}</button>`).join('')}</div></div>
         <div class="row"><label class="btn btn-line btn-s" style="cursor:pointer">${ic('upload','s')}${L10().replaceImg}<input type="file" accept="image/*" id="upImg" hidden></label>${HOT&&(D.hotspots||{})[HOT]?`<button class="btn btn-ghost btn-s" id="clearDot">${L10().clearDot}</button>`:''}<button class="btn btn-ghost btn-s" id="rmImg">${ic('trash','s')}${L10().removeImg}</button></div>`
       :`<div class="callout">${ic('info')}<span>${L10().imgNoteUp}<br><span class="muted">${L10().imgNotePending}</span></span></div>
         <div class="row"><label class="btn btn-gold" style="cursor:pointer">${ic('upload')}${L10().upload}<input type="file" accept="image/*" id="upImg" hidden></label><button class="btn btn-line" id="genOne">${ic('spark')}${L10().genAI}</button></div>
         <div id="genBox"></div>`}
       <details><summary class="small" style="cursor:pointer;font-weight:700">${L10().prompt}</summary><div class="field" style="margin-top:8px"><textarea class="inp ltr" id="dPrompt" data-df="prompt" style="text-align:left;min-height:110px">${esc(D.prompt||genPrompt(D))}</textarea><button class="btn btn-ghost btn-s" id="autoPrompt" style="justify-self:start">${ic('refresh','s')}${L10().autoPrompt}</button></div></details>
     </section>
    </div>
    <aside class="stack" style="position:sticky;top:16px;gap:12px"><div class="lbl">${L10().secPrev}</div>${D.items.length?'<div style="pointer-events:none">'+lookCard(preview)+'</div>':`<div class="box empty">${ic('image')}<p class="small">${L10().noProducts}</p></div>`}
      <button class="btn btn-gold btn-l" id="saveDraft2">${ic('check')}${L10().saveD}</button></aside>
   </div>`);
}
function openPicker(){
  const D=S.draft, pf=S.pick||(S.pick={q:'',cat:'all'});
  const fashionGroups=['clothes','bags','accessories'];
  const cats=Object.entries(S.data.cats).filter(([k,c])=>D.kind==='room'?!fashionGroups.includes(c.group):fashionGroups.includes(c.group));
  const q=pf.q.trim().toLowerCase();
  const list=Object.values(S.data.products).filter(p=>cats.some(([k])=>k===p.cat)&&(pf.cat==='all'||p.cat===pf.cat)&&(!q||`${p.ar} ${p.en} ${p.maker}`.toLowerCase().includes(q)));
  const has=id=>D.items.some(i=>i.id===id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="pkt">
   <div class="sheet-head"><div class="row between"><div><h2 id="pkt" style="font-size:18px;font-weight:800">${L10().pickerT}</h2><p class="xs muted">${L10().pickerS} · <span class="num">${nf(list.length)}</span></p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div>
     <div class="row"><label class="search" style="max-width:none"><span class="sr">search</span>${ic('search')}<input id="pkQ" type="search" placeholder="${L10().searchPh}" value="${esc(pf.q)}"></label>
       <select class="inp-s" id="pkCat" aria-label="category"><option value="all">${L10().allCats}</option>${cats.map(([k,c])=>`<option value="${k}" ${pf.cat===k?'selected':''}>${esc(lv(c))}</option>`).join('')}</select></div></div>
   <div class="sheet-body"><div class="pgrid">${list.slice(0,120).map(p=>`<button class="ptile" data-pk="${p.id}" aria-pressed="${has(p.id)}"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span><span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div></div>
   <div class="sheet-foot"><span class="small muted">${esc(lv(D.title))}</span><button class="btn btn-gold" data-close>${L10().done(nf(D.items.length))}</button></div></div></div>`;
}
function adminQueue(){
  const list=pendingImgs();
  adminShell('admin-queue',`
   <div class="page-h"><div><h1>${L10().queueT}</h1><p class="small muted">${L10().queueS}</p></div>
     <div class="row"><span class="small muted">${IBImagineAdmin.costLine(S.queueSel.size)}</span><button class="btn btn-gold" id="genSel" ${S.queueSel.size?'':'disabled'}>${ic('spark')}${L10().genSel}</button></div></div>
   <div id="genBox"></div>
   <div class="box" style="padding:6px 12px"><div class="tbl-w">${list.length?`<table class="que"><thead><tr><th><input type="checkbox" class="tcheck" id="qAll" aria-label="all" ${S.queueSel.size===list.length?'checked':''}></th><th></th><th>${L10().colD}</th><th>${L10().colP}</th><th>${L10().provider||'AI'}</th><th></th></tr></thead><tbody>
   ${list.map(L=>`<tr><td><input type="checkbox" class="tcheck" data-qsel="${L.id}" ${S.queueSel.has(L.id)?'checked':''} aria-label="${esc(lv(L.title))}"></td><td><div class="thumbs">${lookItems(L).slice(0,4).map(it=>`<img src="${pimg(it.id)}" alt="">`).join('')}</div></td>
     <td><b>${esc(lv(L.title))}</b><div class="xs muted">${esc(labelOf(L)||'')} · ${L10().st[L.status]}</div></td><td class="num">${nf(L.items.length)}</td><td class="small">${esc(IBImagineAdmin.toolName())}</td>
     <td><a class="btn btn-line btn-s" href="#admin-edit-${L.id}">${ic('upload','s')}${L10().uploadFor}</a></td></tr>`).join('')}</tbody></table>`:`<div class="empty">${ic('check')}<b>${L10().imgDone}</b></div>`}</div></div>`);
}
function runGen(box, ids){ IBImagineAdmin.generate(box, ids); }
function adminAI(){ adminShell('admin-ai', IBImagineAdmin.aiPanel()); IBImagineAdmin.aiWire(); }
function adminMapping(){} // js2's mapping by roles replaces it (adminMapping = function … below)
function adminQuestions(){
  const cur=S.qTab, arr=S.Q[cur];
  adminShell('admin-questions',`<div class="page-h"><div><h1>${L10().aQ}</h1><p class="small muted">${L10().qNote}</p></div><div class="seg">${['room','fashion'].map(k=>`<button data-qtab="${k}" aria-pressed="${cur===k}">${k==='room'?L10().rooms:L10().fashion}</button>`).join('')}</div></div>
   ${arr.map((q,i)=>`<div class="q ${q.on?'':'off'}"><div class="row between"><span class="row" style="gap:8px"><span class="tag num">${nf(i+1)}</span>${ic(q.icon)}<b>${esc(lv(q.label))}</b></span>
     <span class="row" style="gap:6px"><button class="icon-btn sq" data-qmove="${i}" data-d="-1" aria-label="up" ${i===0?'disabled':''}>${ic('up','s')}</button><button class="icon-btn sq" data-qmove="${i}" data-d="1" aria-label="down" ${i===arr.length-1?'disabled':''}>${ic('down','s')}</button>
     <label class="switch"><input type="checkbox" data-qon="${i}" ${q.on?'checked':''}> ${q.on?L10().shown:L10().off}</label></span></div>
     ${q.type==='range'?`<p class="small muted">${L10().from} ${money(q.min)} ${L10().to} ${money(q.max)}</p>`:
      (q.groups||[{opts:q.opts,label:null}]).map((g,gi)=>`${g.label?`<span class="lbl">${esc(lv(g.label))}</span>`:''}<div class="chips">${g.opts.map((o,oi)=>`<span class="chip">${o.sw?`<span class="sw">${o.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:''}${esc(lv(o))}<button class="x" data-qdel="${i}.${gi}.${oi}" aria-label="${L10().remove}">×</button></span>`).join('')}
       <span class="row" style="gap:6px"><input class="inp r" style="width:150px" placeholder="${L10().optPh}" id="qadd-${i}-${gi}"><button class="btn btn-line btn-s" data-qadd="${i}.${gi}">${ic('plus','s')}${L10().addOpt}</button></span></div>`).join('')}</div>`).join('')}`);
}
function adminCommerce(){
  const st=S.settings;
  adminShell('admin-commerce',`<div class="page-h"><h1>${L10().aCom}</h1></div>
   <div class="box form">
     <div class="two"><div class="field"><label for="fnAr">${L10().fName} (AR)</label><input class="inp" id="fnAr" value="${esc(st.name.ar)}"></div><div class="field"><label for="fnEn">${L10().fName} (EN)</label><input class="inp ltr" id="fnEn" value="${esc(st.name.en)}"></div></div>
     <div class="two"><div class="field"><span class="lab">${DW().title}</span><a class="btn btn-line" href="#admin-discounts">${ic('tag','s')}${DW().open}</a></div><div class="field"><label for="waN">${L10().waN}</label><input class="inp ltr" id="waN" inputmode="tel" value="+${esc(st.whatsapp)}"></div></div>
     <div class="field"><label for="dAr">${L10().disclaimer} (AR)</label><textarea class="inp" id="dAr">${esc(st.disclaimer.ar)}</textarea></div>
     <div class="field"><label for="dEn">${L10().disclaimer} (EN)</label><textarea class="inp ltr" id="dEn">${esc(st.disclaimer.en)}</textarea></div>
     <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="lab" style="margin-bottom:6px">${L10().oosRule}</legend>
       ${['alt','hide','show'].map(k=>`<label class="row" style="min-height:32px"><input type="radio" name="oos" value="${k}" ${st.oos===k?'checked':''}> ${L10()['oos'+k[0].toUpperCase()+k.slice(1)]}</label>`).join('')}</fieldset>
     <div><button class="btn btn-gold btn-l" id="saveCom">${L10().saveSet}</button></div></div>`);
}


// a picture the team brings from its device: light enough to keep
function readImage(file, cb){
  const fr=new FileReader(); fr.onload=()=>{ const im=new Image(); im.onload=()=>{ const max=1500, k=Math.min(1,max/Math.max(im.width,im.height)); const c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); c.getContext('2d').drawImage(im,0,0,c.width,c.height); cb(c.toDataURL('image/jpeg',.82)); }; im.onerror=()=>toast(L10().badPhoto); im.src=fr.result; }; fr.readAsDataURL(file);
}
function saveDraft(){
  const D=S.draft, err={}; if(!D.title.ar.trim()) err.title=1; if(D.items.length<2) err.items=1;
  if(Object.keys(err).length){ S.draftErr=err; adminEditor(); toast(err.title?L10().needTitle:L10().need2); return }
  if(!D.title.en.trim()) D.title.en=D.title.ar; if(!D.hero||!D.items.some(i=>i.id===D.hero)) D.hero=D.items[0].id;
  const wasNew=D.isNew; delete D.isNew;
  const i=S.looks.findIndex(l=>l.id===D.id); if(i>=0) S.looks[i]=clone(D); else S.looks.unshift(clone(D));
  delete S.sel[D.id]; persist(); S.draft=null; toast(wasNew?L10().created:L10().savedD); go('admin-library');
}

document.addEventListener('click', e=>{
  if(e.target.matches('[data-close-scrim]')) return;
  const sc=e.target.closest('#edScene'); if(sc && HOT){ const r=sc.getBoundingClientRect(); const x=Math.round((e.clientX-r.left)/r.width*1000)/10, y=Math.round((e.clientY-r.top)/r.height*1000)/10; S.draft.hotspots={...(S.draft.hotspots||{}),[HOT]:[x,y]}; adminEditor(); return }
  const t=e.target.closest('button,a'); if(!t) return; const d=t.dataset;
  if('close' in d && (route().startsWith('admin-edit')||route().startsWith('admin-new'))){ adminEditor(); return }
  // admin: library
  if(d.libtype){ S.lib.type=d.libtype; adminLibrary(); return }
  if(d.menu){ openMenu(t); return }
  if(d.act){ const L=lookById(d.id); document.querySelectorAll('.menu').forEach(m=>m.remove());
    if(d.act==='view'){ go('look-'+L.id); return }
    if(d.act==='dup'){ const c=clone(L); c.id=L.id.split('-')[0]+'-'+Date.now().toString(36); c.title={ar:L.title.ar+L10().copySuffix,en:L.title.en+L10().copySuffix}; c.status='draft'; S.looks.splice(S.looks.indexOf(L)+1,0,c); persist(); toast(L10().dupT); adminLibrary(); return }
    if(d.act==='toggle'){ L.status=L.status==='pub'?'hidden':'pub'; persist(); toast(L10().st[L.status]); adminLibrary(); return }
    if(d.act==='del'){ confirmDelete(L.id); return } }
  if(d.delyes){ S.looks=S.looks.filter(l=>l.id!==d.delyes); S.favs.delete(d.delyes); S.draft=null; persist(); closeLayer(); toast(L10().deleted); go('admin-library'); return }
  // admin: editor
  if(S.draft && (route().startsWith('admin-edit')||route().startsWith('admin-new'))){
    const D=S.draft;
    if(t.id==='saveDraft'||t.id==='saveDraft2'){ saveDraft(); return }
    if(d.dstatus){ D.status=d.dstatus; adminEditor(); return }
    if(d.dkind){ if(D.kind!==d.dkind){ D.kind=d.dkind; D.styles=[]; D.colors=[]; if(D.kind==='room'){D.room=D.room||'living';D.light=D.light||'natural'} else {D.who=D.who||'women';D.occasion=D.occasion||'daily';D.main=D.main||'abaya'} } adminEditor(); return }
    if(d.dwho){ D.who=d.dwho; adminEditor(); return }
    if(d.dk){ const arr=D[d.dk]=D[d.dk]||[]; const i=arr.indexOf(d.v); i>=0?arr.splice(i,1):arr.push(d.v); adminEditor(); return }
    if(t.id==='openPicker'){ openPicker(); return }
    if(d.pk){ const id=+d.pk, i=D.items.findIndex(x=>x.id===id); if(i>=0) D.items.splice(i,1); else { D.items.push({id,qty:1}); if(!D.hero) D.hero=id; } openPicker(); return }
    if(d.dqty){ const it=D.items.find(i=>i.id==d.dqty); it.qty=Math.max(1,it.qty+ +d.d); adminEditor(); return }
    if(d.drm){ D.items=D.items.filter(i=>i.id!=d.drm); if(D.hotspots) delete D.hotspots[d.drm]; if(D.hero==d.drm) D.hero=D.items[0]?.id||null; adminEditor(); return }
    if(d.hot){ HOT=+d.hot; adminEditor(); return }
    if(t.id==='clearDot'){ delete D.hotspots[HOT]; adminEditor(); return }
    if(t.id==='rmImg'){ D.image=null; D.imageSrc=null; D.hotspots={}; adminEditor(); return }
    if(t.id==='autoPrompt'){ D.prompt=''; adminEditor(); return }
    if(t.id==='genOne'){ runGen('genBox',[D.id]); return }
  }
  if(t.id==='genSel'){ runGen('genBox',[...S.queueSel]); return }
  if(d.qtab){ S.qTab=d.qtab; adminQuestions(); return }
  if(d.qmove!==undefined){ const arr=S.Q[S.qTab], i=+d.qmove, j=i+ +d.d; [arr[i],arr[j]]=[arr[j],arr[i]]; persist(); adminQuestions(); return }
  if(d.qdel){ const [i,gi,oi]=d.qdel.split('.').map(Number), q=S.Q[S.qTab][i], g=q.groups?q.groups[gi]:q; if(g.opts.length>1){ g.opts.splice(oi,1); persist(); } adminQuestions(); return }
  if(d.qadd){ const [i,gi]=d.qadd.split('.').map(Number), inp=document.getElementById(`qadd-${i}-${gi}`), v=inp.value.trim(); if(!v){ inp.focus(); return } const q=S.Q[S.qTab][i], g=q.groups?q.groups[gi]:q;
    g.opts.push({v:'c'+Date.now().toString(36), ar:v, en:v, img:q.type==='img'?g.opts[0].img:undefined, sw:g.opts[0]?.sw?['#E6DAC3','#C39E57','#005642']:undefined}); persist(); adminQuestions(); return }
  if(t.id==='saveCom'){ const st=S.settings, val=id=>document.getElementById(id).value.trim(); st.name={ar:val('fnAr')||st.name.ar,en:val('fnEn')||st.name.en}; st.whatsapp=val('waN').replace(/\D/g,'')||st.whatsapp;
    st.disclaimer={ar:val('dAr'),en:val('dEn')}; st.oos=document.querySelector('input[name=oos]:checked')?.value||'alt'; persist(); toast(L10().savedSet); adminCommerce(); return }
});

document.addEventListener('input', e=>{
  const t=e.target;
  if(t.id==='libQ'){ S.lib.q=t.value; const pos=t.selectionStart; adminLibrary(); const q=document.getElementById('libQ'); q.focus(); try{q.setSelectionRange(pos,pos)}catch(_){} }
  if(t.id==='pkQ'){ S.pick.q=t.value; const pos=t.selectionStart; openPicker(); const q=document.getElementById('pkQ'); q.focus(); try{q.setSelectionRange(pos,pos)}catch(_){} }
  if(t.dataset.df && S.draft){ const [a,b]=t.dataset.df.split('.'); if(b) S.draft[a][b]=t.value; else S.draft[a]=t.value; }
});

document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset;
  if(t.id==='libSt'){ S.lib.st=t.value; adminLibrary(); return }
  if(t.id==='pkCat'){ S.pick.cat=t.value; openPicker(); return }
  if(d.dsel && S.draft){ S.draft[d.dsel]=t.value; adminEditor(); return }
  if(d.dhero && S.draft){ S.draft.hero=+d.dhero; adminEditor(); return }
  if(t.id==='upImg' && t.files[0]){ readImage(t.files[0], url=>{ S.draft.image=url; S.draft.imageSrc='upload'; S.draft.hotspots={}; HOT=S.draft.items[0]?.id||null; adminEditor(); }); return }
  if(t.id==='qAll'){ const list=pendingImgs(); S.queueSel=new Set(t.checked?list.map(l=>l.id):[]); adminQueue(); return }
  if(d.qsel){ t.checked?S.queueSel.add(d.qsel):S.queueSel.delete(d.qsel); adminQueue(); return }
  if(d.qon!==undefined){ S.Q[S.qTab][+d.qon].on=t.checked; persist(); adminQuestions() }
});

function adminRules(){
  const r=rules(), t=L10(), noSize=Object.values(S.data.products).filter(p=>p.cat&&!p.dims&&(p.sec==='furniture'||p.sec==='rugs'));
  adminShell('admin-rules',`<div class="page-h"><div><h1>${t.aRules}</h1><p class="small muted">${t.rulesS}</p></div></div>
   <div class="box form"><div class="two">${[['smallMax',t.smallMax],['medMax',t.medMax],['clear',t.clear],['maxPct',t.maxPct],['chF',t.chF]].map(([k,l])=>`<div class="field"><label for="ru-${k}">${l}</label><input class="inp ltr" id="ru-${k}" data-rule="${k}" type="number" step="0.1" value="${r[k]}"></div>`).join('')}</div></div>
   <div class="box"><div class="h2">${t.perSec}</div><div class="tbl-w"><table class="ruletbl"><thead><tr><th>${t.cls}</th>${Object.keys(t.secs).map(s=>`<th>${t.secs[s]}</th>`).join('')}<th>${t.total}</th></tr></thead><tbody>
    ${['S','M','L'].map(c=>`<tr><td><b>${t.sizeCls[c]}</b></td>${Object.keys(t.secs).map(s=>`<td><input class="inp ltr" type="number" min="0" max="4" data-cnt="${c}.${s}" value="${r.counts[c][s]}"></td>`).join('')}<td class="num"><b>${nf(Math.min(10,Object.values(r.counts[c]).reduce((a,b)=>a+b,0)))}</b></td></tr>`).join('')}</tbody></table></div></div>
   <div class="box"><div class="h2">${ic('info','s')}${t.noSizeT} <span class="tag b-warn num">${nf(noSize.length)}</span></div><p class="small muted">${t.noSizeS(nf(noSize.length))}</p>
    <div class="ptiles" style="margin-top:10px">${noSize.slice(0,12).map(p=>`<a class="ptile" href="${p.url}" target="_blank" rel="noopener" style="text-decoration:none;color:inherit"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted">${esc(lv(node(p.cat)))}</span></div></a>`).join('')}</div></div>`);
}
function adminPalettes(){
  const t=L10(), cur=S.palTab||'boho', all=[...new Set(Object.values(S.data.products).flatMap(p=>p.colors||[]))];
  adminShell('admin-palettes',`<div class="page-h"><div><h1>${t.aPal}</h1><p class="small muted">${t.palS}</p></div></div>
   <div class="row">${STYLES.map(s=>`<button class="chip" data-paltab="${s.v}" aria-pressed="${cur===s.v}">${esc(lv(s))}</button>`).join('')}</div>
   <div class="box">${(pals()[cur]||[]).map((p,i)=>`<div class="pal-edit"><span class="bars">${p.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span><div><b>${esc(lv(p))}</b><div class="chips" style="margin-top:4px">${p.tags.map(c=>`<span class="chip" style="min-height:28px">${colorName(c)}</span>`).join('')}</div></div><button class="icon-btn sq" data-paldel="${i}" aria-label="${t.remove}">${ic('trash','s')}</button></div>`).join('')}</div>
   <div class="box form"><div class="h2">${ic('plus','s')}${t.addPal}</div><div class="two"><div class="field"><label for="pn">${t.palName}</label><input class="inp" id="pn"></div>
     <div class="field"><span class="lab">${isAr()?'الألوان':'Colours'}</span><div class="row"><input type="color" id="pc1" value="#F3EBDD"><input type="color" id="pc2" value="#C39E57"><input type="color" id="pc3" value="#005642"></div></div></div>
     <div class="field"><span class="lab">${t.tags}</span><div class="chips">${all.slice(0,20).map(c=>`<label class="chip"><input type="checkbox" data-ptag="${esc(c)}"> ${colorName(c)}</label>`).join('')}</div></div>
     <div><button class="btn btn-gold" id="palAdd">${ic('plus')}${t.addPal}</button></div></div>`);
}
adminMapping = function(){
  const t=L10(), cur=S.mapTabR||'living', R0=roles()[cur];
  const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor];
  const leafs=Object.values(S.data.tree).filter(n=>!n.kids.length&&n.n);
  adminShell('admin-mapping',`<div class="page-h"><div><h1>${t.aMap}</h1><p class="small muted">${t.mapNote}</p></div></div>
   <div class="row">${Object.keys(ROLES0).map(k=>`<button class="chip" data-maptabr="${k}" aria-pressed="${cur===k}">${esc(roomName(k))}</button>`).join('')}</div>
   <div class="box"><div class="tbl-w"><table><thead><tr><th>${t.roleT}</th><th>${t.catsT}</th><th>${t.avail}</th></tr></thead><tbody>
   ${rows.map((r,ri)=>`<tr><td><b>${t.secs[r.sec]}</b><div class="xs muted">${r.k}</div></td><td><div class="chips">${r.cats.map((c,ci)=>node(c)?`<span class="chip" style="min-height:30px">${esc(lv(node(c)))}<button class="x" data-rcdel="${ri}.${ci}" aria-label="${t.remove}">×</button></span>`:'').join('')}
     <select class="inp-s" data-rcadd="${ri}" aria-label="${t.addCat}"><option value="">+ ${t.addCat}</option>${leafs.filter(n=>!r.cats.includes(n.id)).map(n=>`<option value="${n.id}">${esc(lv(node(n.parent)||{}))} › ${esc(lv(n))}</option>`).join('')}</select></div></td>
     <td><span class="tag b-ok num">${nf(Object.values(S.data.products).filter(p=>r.cats.some(c=>inNode(p,c))).length)}</span></td></tr>`).join('')}</tbody></table></div></div>`);
};
adminCommerce = (function(orig){ return function(){ orig(); const t=L10(); const box=document.querySelector('.main .box.form'); if(!box) return; const f=document.createElement('fieldset'); f.className='field'; f.style.cssText='border:0;padding:0;margin:0';
  f.innerHTML=`<legend class="lab" style="margin-bottom:6px">${t.fashionSt}</legend>${[['soon',t.fsSoonO],['hidden',t.fsHideO]].map(([k,l])=>`<label class="row" style="min-height:32px"><input type="radio" name="fsst" value="${k}" ${(S.settings.fashion||'soon')===k?'checked':''}> ${l}</label>`).join('')}`;
  box.insertBefore(f, box.lastElementChild); }; })(adminCommerce);
openPicker = function(){
  ensureShelf(); const D=S.draft, pf=S.pick||(S.pick={q:'',cat:'all'}), t=L10();
  const q=pf.q.trim().toLowerCase(), leafs=Object.values(S.data.tree).filter(n=>!n.kids.length&&n.n);
  const list=Object.values(S.data.products).filter(p=>p.cat&&(pf.cat==='all'||inNode(p,+pf.cat))&&(!q||`${p.ar} ${p.en} ${p.maker}`.toLowerCase().includes(q)));
  const has=id=>D.items.some(i=>i.id===id);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="pkt"><div class="sheet-head"><div class="row between"><div><h2 id="pkt" style="font-size:18px;font-weight:800">${t.pickerT}</h2><p class="xs muted">${t.pickerS} · <span class="num">${nf(list.length)}</span></p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div>
   <div class="row"><label class="search" style="max-width:none"><span class="sr">search</span>${ic('search')}<input id="pkQ" type="search" placeholder="${t.searchPh}" value="${esc(pf.q)}"></label>
   <select class="inp-s" id="pkCat" aria-label="category"><option value="all">${t.allCats}</option>${S.data.roots.map(r=>`<optgroup label="${esc(lv(node(r)))}">${leafs.filter(n=>underNode(n.id,r)).map(n=>`<option value="${n.id}" ${String(pf.cat)===String(n.id)?'selected':''}>${esc(lv(n))} (${n.n})</option>`).join('')}</optgroup>`).join('')}</select></div></div>
   <div class="sheet-body"><div class="pgrid">${list.slice(0,120).map(p=>`<button class="ptile" data-pk="${p.id}" aria-pressed="${has(p.id)}"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span>${p.dims?`<span class="size-t">${dimTxt(p)}</span>`:''}<span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div></div>
   <div class="sheet-foot"><span class="small muted">${esc(lv(D.title))}</span><button class="btn btn-gold" data-close>${t.done(nf(D.items.length))}</button></div></div></div>`;
};

document.addEventListener('click', e=>{
  const t=e.target.closest('button,a,label'); if(!t) return; const d=t.dataset;
  if(d.paltab){ S.palTab=d.paltab; adminPalettes(); return; }
  if(d.paldel!==undefined){ const arr=pals()[S.palTab||'boho']; if(arr.length>1){ arr.splice(+d.paldel,1); persist(); } adminPalettes(); return; }
  if(t.id==='palAdd'){ const n=document.getElementById('pn').value.trim(); if(!n){ document.getElementById('pn').focus(); return; } const tags=[...document.querySelectorAll('[data-ptag]:checked')].map(x=>x.dataset.ptag);
    pals()[S.palTab||'boho'].push({id:'p'+Date.now().toString(36),ar:n,en:n,sw:['pc1','pc2','pc3'].map(i=>document.getElementById(i).value),tags:tags.length?tags:['beige']}); persist(); toast(L10().savedSet); adminPalettes(); return; }
  if(d.maptabr){ S.mapTabR=d.maptabr; adminMapping(); return; }
  if(d.rcdel){ const [ri,ci]=d.rcdel.split('.').map(Number); const R0=roles()[S.mapTabR||'living']; const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor]; if(rows[ri].cats.length>1){ rows[ri].cats.splice(ci,1); persist(); } adminMapping(); return; }
}, true);

document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset;
  if(d.rule){ rules()[d.rule]=+t.value; persist(); toast(L10().savedSet); }
  if(d.cnt){ const [c,s]=d.cnt.split('.'); rules().counts[c][s]=Math.max(0,Math.min(4,+t.value||0)); persist(); adminRules(); toast(L10().savedSet); }
  if(d.rcadd!==undefined && t.value){ const R0=roles()[S.mapTabR||'living']; const rows=[...R0.furn,R0.rug,R0.cush,...R0.light,...R0.decor]; rows[+d.rcadd].cats.push(+t.value); persist(); adminMapping(); toast(L10().savedSet); }
  if(t.name==='fsst'){ S.settings.fashion=t.value; persist(); toast(L10().savedSet); }
}, true);
/* ---- the panel's routes (the prototype's render, admin part) ---- */
const persistLocal = persist;
persist = function(){ persistLocal(); IBImagineAdmin.persist(); };
const renderShop = render;
render = function(){
  if(!S.data) return; applyLang(); const r=route();
  // a design as the customer sees it, inside the panel (its menu's «شوف التصميم»): a way back over it
  if(!r.startsWith('admin')){ renderShop(); app.insertAdjacentHTML('afterbegin',`<div class="adm-back"><a class="btn btn-line" href="#admin-library">${ic('back','flip')}${L10().aLibrary}</a><span class="small muted">${isAr()?'شكل التصميم عند العميل':'The design as the customer sees it'}</span></div>`); return; }
  document.title = lv(S.settings.name) + ' — ' + L10().vAdmin;
  if(r==='admin-overview') return adminOverview();
  if(r==='admin-library') return adminLibrary();
  if(r==='admin-queue') return adminQueue();
  if(r.startsWith('admin-new-')){ if(!S.draft||!S.draft.isNew){ S.draft=newLook('room'); S.draftErr=null; HOT=null } return adminEditor(); }
  if(r.startsWith('admin-edit-')){ const id=r.slice(11); const L=lookById(id); if(!L) return go('admin-library'); if(!S.draft||S.draft.id!==id){ S.draft=clone(L); S.draftErr=null; HOT=null } return adminEditor(); }
  if(r==='admin-home') return adminHome();   // front.js
  if(r==='admin-links') return adminLinks(); // front.js
  if(r==='admin-ai') return adminAI();
  if(r==='admin-mapping') return adminMapping();
  if(r==='admin-questions') return adminQuestions();
  if(r==='admin-discounts') return adminDiscounts();
  if(r==='admin-commerce') return adminCommerce();
  if(r==='admin-rules') return adminRules();
  if(r==='admin-palettes') return adminPalettes();
  return go('admin-overview');
};
window.addEventListener('hashchange',()=>{ const r=route(); if(!r.startsWith('admin-edit-')&&!r.startsWith('admin-new-')) S.draft=null; });

/* ---- «إعدادات الخصم» (decision 16 — صفوت «رقم ٣»): fixed values on the cart, each a site coupon imagine-<min>; the admin edits, the
   team sees; the customer sees them on entry (the first page's «شريط الخصم») and the cart takes the highest it reaches. ---- */
const DW = () => (S.lang === 'en' ? {
  title:'Discount settings', open:'Open the discount settings', sub:'A discount on the customer’s whole «Imagine» cart: the higher the cart’s value, the bigger the discount. Each value is one coupon on the site, applied by itself in the checkout link.',
  readOnly:'Only the admin changes the discount — you can see it here.', tiers:'Values and their discounts', from:'When the cart reaches (EGP)', pct:'Discount (%)', code:'The coupon on the site',
  add:'Add a value', del:'Remove', save:'Save the discount', saved:'The discount is saved — the site’s coupons are being updated', reset:'Back to the defaults',
  preview:'What the customer sees', previewS:'On the home of «Imagine», in the cart and under every total.', site:'The coupons on the site', sync:'Update the coupons on the site', syncing:'Updating…',
  never:'Not updated in this visit yet — they update by themselves after a save.', okAt:t=>`Updated ${t}`, failed:'Not updated', counts:c=>`${c.made} new · ${c.updated} updated · ${c.drafted} taken off`,
  leak:'A fixed code can be shared and used on the site outside «Imagine».', max:'Up to 5 values.', none:'No discount — add a value.',
  err:{min:'Each value from 100 to 10,000,000 EGP, growing from one row to the next.', pct:'Each discount above 0 and up to 50%, growing with the value.'},
  example:(v,p,d)=>`A cart of ${v} gets ${p}% = ${d} off`,
} : {
  title:'إعدادات الخصم', open:'افتح إعدادات الخصم', sub:'خصم على سلة العميل كلها من «تخيّل»: كل ما قيمة السلة تكبر، الخصم يكبر. كل قيمة كوبون واحد على الموقع، وبيتحط لوحده في لينك الدفع.',
  readOnly:'تعديل الخصم للأدمن بس — إنت بتشوفه هنا.', tiers:'القيم وخصمها', from:'لما السلة توصل لـ (ج.م)', pct:'نسبة الخصم (٪)', code:'الكوبون على الموقع',
  add:'ضيف قيمة', del:'شيل', save:'احفظ الخصم', saved:'الخصم اتحفظ — كوبونات الموقع بتتحدّث', reset:'رجّع الافتراضي',
  preview:'شكلها عند العميل', previewS:'في أول «تخيّل» وفي السلة وتحت كل إجمالي.', site:'الكوبونات على الموقع', sync:'حدّث الكوبونات على الموقع', syncing:'بنحدّث…',
  never:'لسه ماتحدّثتش في الزيارة دي — بتتحدّث لوحدها بعد الحفظ.', okAt:t=>`اتحدّثت ${t}`, failed:'مااتحدّثتش', counts:c=>`${nf(c.made)} جديد · ${nf(c.updated)} اتحدّث · ${nf(c.drafted)} اتشال`,
  leak:'الكود الثابت ممكن ينتشر ويتستخدم على الموقع من غير «تخيّل».', max:'لحد ٥ قيم.', none:'مفيش خصم — ضيف قيمة.',
  err:{min:'كل قيمة من ١٠٠ لـ ١٠٬٠٠٠٬٠٠٠ ج.م، وكل صف أكبر من اللي قبله.', pct:'كل خصم أكبر من صفر ولحد ٥٠٪، ويكبر مع القيمة.'},
  example:(v,p,d)=>`سلة بـ ${v} تاخد ${p}٪ = خصم ${d}`,
});
function discDraft(){ if(!S.discDraft) S.discDraft=clone((window.IBImagineDiscount&&IBImagineDiscount.tiersOf(S.settings.tiers))||(window.IBImagineDiscount?IBImagineDiscount.TIERS0:[])); return S.discDraft; }
function discErr(rows){
  if(!rows.length) return null; let pm=0, pp=0;
  for(const r of rows){ if(!Number.isInteger(r.min)||r.min<100||r.min>10000000||r.min<=pm) return 'min'; if(!(r.pct>0&&r.pct<=50)||r.pct<=pp) return 'pct'; pm=r.min; pp=r.pct; }
  return null;
}
function adminDiscounts(){
  const w=DW(), adm=IBImagineAdmin.isAdmin(), rows=discDraft(), err=discErr(rows), cs=IBImagineAdmin.couponState(), pre=String(S.settings.coupon||'imagine');
  const dis=adm?'':'disabled';
  const ex=rows.length?rows[rows.length-1]:null;
  const stTxt=cs.busy?w.syncing:cs.at==null?w.never:cs.ok?`${w.okAt(cs.at.toLocaleTimeString(isAr()?'ar-EG':'en-GB',{hour:'numeric',minute:'2-digit'}))}${cs.counts?' · '+w.counts(cs.counts):''}`:`${w.failed}${cs.message?' — '+esc(cs.message):''}`;
  adminShell('admin-discounts',`<div class="page-h"><div><h1>${w.title}</h1><p class="small muted" style="max-width:62ch">${w.sub}</p></div>
     ${adm?`<button class="btn btn-gold" id="discSave" ${err?'disabled':''}>${ic('check')}${w.save}</button>`:''}</div>
   ${adm?'':`<div class="box disc-ro" role="note">${ic('info','s')} ${w.readOnly}</div>`}
   <div class="disc-grid">
    <div class="box"><div class="row between" style="margin-bottom:10px"><div class="h2" style="margin:0">${w.tiers}</div><span class="xs muted">${w.max}</span></div>
     ${rows.length?`<div class="disc-rows" role="list">${rows.map((r,i)=>`<div class="disc-row" role="listitem">
       <span class="disc-n num" aria-hidden="true">${nf(i+1)}</span>
       <div class="field"><label for="dmin-${i}">${w.from}</label><input class="inp ltr num" id="dmin-${i}" data-dmin="${i}" type="number" inputmode="numeric" min="100" step="100" value="${r.min}" ${dis}></div>
       <div class="field"><label for="dpct-${i}">${w.pct}</label><input class="inp ltr num" id="dpct-${i}" data-dpct="${i}" type="number" inputmode="decimal" min="1" max="50" step="0.5" value="${r.pct}" ${dis}></div>
       <div class="field disc-code"><span class="lab">${w.code}</span><code class="ltr">${esc(pre)}-${r.min}</code></div>
       ${adm?`<button class="icon-btn disc-del" data-ddel="${i}" aria-label="${w.del} ${nf(i+1)}">${ic('trash')}</button>`:''}
     </div>`).join('')}</div>`:`<div class="empty">${ic('tag')}<b>${w.none}</b></div>`}
     ${err?`<p class="disc-err" role="alert">${ic('info','s')} ${w.err[err]}</p>`:''}
     ${adm?`<div class="row" style="margin-top:12px;gap:8px"><button class="btn btn-line" id="discAdd" ${rows.length>=5?'disabled':''}>${ic('plus','s')}${w.add}</button><button class="btn btn-ghost" id="discReset">${ic('refresh','s')}${w.reset}</button></div>`:''}
    </div>
    <div class="stack" style="gap:18px">
     <div class="box"><div class="h2">${ic('eye','s')}${w.preview}</div><p class="xs muted" style="margin-bottom:10px">${w.previewS}</p>
      ${rows.length&&!err?`<div class="tiers-chips">${rows.map(t=>`<span class="tier-chip"><span class="num">${isAr()?'من':'From'} ${money(t.min)}</span><b class="num">${nf(t.pct)}٪</b></span>`).join('')}</div>
      ${ex?`<p class="small" style="margin-top:10px">${w.example(money(ex.min),nf(ex.pct),money(ex.min*ex.pct/100))}</p>`:''}`:`<p class="small muted">—</p>`}</div>
     <div class="box"><div class="h2">${ic('store','s')}${w.site}</div>
      <p class="small ${cs.ok===false?'disc-bad':''}" aria-live="polite">${stTxt}</p>
      <p class="xs muted" style="margin-top:6px">${ic('info','s')} ${w.leak}</p>
      <button class="btn btn-line" id="discSync" style="margin-top:10px" ${cs.busy?'disabled':''}>${ic('refresh','s')}${cs.busy?w.syncing:w.sync}</button></div>
    </div>
   </div>`);
}
document.addEventListener('input', e=>{
  const t=e.target; if(!t.dataset) return;
  if(t.dataset.dmin!=null||t.dataset.dpct!=null){ const rows=discDraft(), i=+(t.dataset.dmin??t.dataset.dpct);
    if(t.dataset.dmin!=null) rows[i].min=Math.round(+t.value||0); else rows[i].pct=Math.round((+t.value||0)*2)/2;
    const id=t.id, pos=t.selectionStart; adminDiscounts(); const n=document.getElementById(id); if(n){ n.focus(); try{ n.setSelectionRange(pos,pos) }catch(_){} } }
});
document.addEventListener('click', e=>{
  const b=e.target.closest&&e.target.closest('#discAdd,#discReset,#discSave,#discSync,[data-ddel]'); if(!b) return;
  if(b.id==='discAdd'){ const rows=discDraft(), last=rows[rows.length-1]; if(rows.length<5) rows.push(last?{min:last.min*2,pct:Math.min(50,last.pct+3)}:{min:10000,pct:5}); adminDiscounts(); return; }
  if(b.id==='discReset'){ S.discDraft=clone(IBImagineDiscount.TIERS0); adminDiscounts(); return; }
  if(b.dataset.ddel!=null){ discDraft().splice(+b.dataset.ddel,1); adminDiscounts(); return; }
  if(b.id==='discSync'){ IBImagineAdmin.syncCoupons(); return; }
  if(b.id==='discSave'){ const rows=discDraft(); if(discErr(rows)) return; S.settings.tiers=rows.length?clone(rows):null; persist(); toast(DW().saved); return; }
});
window.addEventListener('hashchange',()=>{ if(route()!=='admin-discounts') S.discDraft=null; });
