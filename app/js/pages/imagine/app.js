/* «تخيّل مع ابتكر» — the prototype's page as is (the Artifact «تخيّل مع ابتكر», version 1796302842-f63a — decision 13 in
   docs/superpowers/plans/2026-12-23-imagine.md): the two scripts of the prototype in one file, minus its own admin panel and view switcher
   (the team works in the system's «تخيّل» page); the data from the server through boot.js. Every value from the data goes through esc()
   before it reaches markup; the pictures and links come from the server already checked (https). */

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" class="logo-svg" role="img" aria-label="Ibtekr Club" viewBox="0 0 163 26" fill="none"><g clip-path="url(#clip0_5987_99049)"><path d="M6.88675 -0.00390625H0V6.73687H6.88675V-0.00390625Z" fill="currentColor"></path><path d="M26.0941 -0.00390625V10.8172H19.2115V6.73687H10.332V-0.00390625H26.0941Z" fill="#C9A259"></path><path d="M26.0922 14.1819V25.5336H4.075C1.8256 25.5336 0 23.7467 0 21.5449V10.1016H6.88675V18.7928H19.2095V14.1819H26.0963H26.0922Z" fill="#C9A259"></path><path d="M39.1211 25.5353V-0.00390625H44.3941V25.5353H39.1211Z" fill="currentColor"></path><path d="M49.2425 25.5353V-0.00390625H59.6338C61.3657 -0.00390625 62.8571 0.207491 64.104 0.630285C65.351 1.05308 66.3249 1.73513 67.0258 2.66847C67.7267 3.60181 68.0772 4.85424 68.0772 6.42576C68.0772 7.4987 67.9671 8.40013 67.7512 9.13802C67.5352 9.87193 67.2051 10.4981 66.7569 11.0087C66.3127 11.5192 65.73 11.9859 65.0168 12.4127C65.7829 12.6879 66.4512 13.0549 67.0217 13.5175C67.5963 13.9802 68.0323 14.5905 68.338 15.3483C68.6436 16.1101 68.7984 17.1113 68.7984 18.3597C68.7984 19.7318 68.5825 20.8765 68.1505 21.8019C67.7186 22.7233 67.0992 23.4612 66.2964 24.0076C65.4936 24.5581 64.5564 24.9489 63.4887 25.1843C62.4211 25.4196 61.2475 25.5393 59.972 25.5393H49.2344L49.2425 25.5353ZM54.5156 10.7654H59.4422C60.3061 10.7654 61.007 10.6338 61.5449 10.3745C62.0788 10.1112 62.474 9.71239 62.7308 9.17791C62.9834 8.64343 63.1138 7.96138 63.1138 7.13972C63.1138 5.96707 62.8 5.12148 62.1766 4.59498C61.5531 4.07247 60.5792 3.80922 59.2548 3.80922H54.5156V10.7654ZM54.5156 21.7221H59.5971C60.4895 21.7221 61.2352 21.6144 61.8302 21.403C62.4292 21.1917 62.8856 20.8127 63.2075 20.2623C63.5254 19.7159 63.6843 18.954 63.6843 17.9808C63.6843 17.2309 63.558 16.6207 63.3013 16.15C63.0445 15.6754 62.7145 15.3204 62.307 15.0851C61.8995 14.8497 61.4471 14.6782 60.95 14.5785C60.4528 14.4788 59.9638 14.4309 59.4789 14.4309H54.5115V21.7221H54.5156Z" fill="currentColor"></path><path d="M77.3575 25.5353V4.37162H70.3281V-0.00390625H89.4317V4.37162H82.6305V25.5353H77.3575Z" fill="currentColor"></path><path d="M92.3008 25.5353V-0.00390625H109.644V4.29583H97.5698V10.5021H107.35V14.7261H97.5698V21.2315H109.644V25.5313H92.3008V25.5353Z" fill="currentColor"></path><path d="M113.352 25.5353V-0.00390625H118.625V10.7654L121.909 10.6896L127.105 -0.00390625H132.606L126.457 12.636L133.03 25.5393H127.374L121.95 15.3324L118.625 15.4081V25.5432H113.352V25.5353Z" fill="currentColor"></path><path d="M135.703 25.5353V-0.00390625H145.903C147.989 -0.00390625 149.742 0.259343 151.156 0.781853C152.57 1.30436 153.625 2.17787 154.326 3.39839C155.027 4.61891 155.377 6.27818 155.377 8.37221C155.377 10.2189 155.039 11.7705 154.367 13.0269C153.69 14.2873 152.667 15.2127 151.29 15.811L155.377 25.5353H149.839L146.4 16.9717H140.976V25.5353H135.703ZM140.972 12.7477H146.017C146.983 12.7477 147.761 12.5682 148.348 12.2053C148.935 11.8423 149.354 11.3318 149.607 10.6736C149.86 10.0115 149.99 9.25768 149.99 8.41209C149.99 7.01608 149.66 5.97106 148.996 5.26906C148.332 4.57105 147.301 4.22005 145.903 4.22005H140.976V12.7477H140.972Z" fill="currentColor"></path><path d="M162.998 24.1311C162.998 24.4143 162.961 24.6457 162.888 24.8251C162.814 25.0086 162.7 25.1522 162.545 25.2559C162.39 25.3596 162.195 25.4354 161.954 25.4753C161.714 25.5152 161.429 25.5351 161.099 25.5351C160.769 25.5351 160.475 25.5152 160.239 25.4753C159.998 25.4354 159.803 25.3596 159.648 25.2559C159.493 25.1522 159.379 25.0046 159.302 24.8212C159.224 24.6377 159.188 24.3984 159.188 24.1112C159.188 23.9955 159.196 23.8719 159.208 23.7482C159.224 23.6206 159.24 23.4969 159.261 23.3813C159.281 23.2616 159.302 23.1619 159.322 23.0781L159.917 23.0981C159.901 23.1699 159.888 23.2576 159.876 23.3613C159.864 23.469 159.856 23.5727 159.848 23.6844C159.839 23.7921 159.835 23.8958 159.835 23.9915C159.835 24.159 159.856 24.2986 159.901 24.4023C159.945 24.51 160.015 24.5898 160.117 24.6496C160.218 24.7095 160.349 24.7494 160.508 24.7693C160.667 24.7892 160.866 24.8012 161.099 24.8012C161.331 24.8012 161.527 24.7892 161.685 24.7693C161.844 24.7494 161.975 24.7095 162.073 24.6536C162.17 24.5978 162.244 24.514 162.289 24.4063C162.333 24.2986 162.358 24.159 162.358 23.9875C162.358 23.8479 162.35 23.6924 162.333 23.5209C162.317 23.3494 162.301 23.2098 162.289 23.0941L162.879 23.0781C162.896 23.1619 162.916 23.2616 162.937 23.3813C162.957 23.4969 162.973 23.6206 162.985 23.7522C162.998 23.8838 163.006 24.0115 163.006 24.1391L162.998 24.1311Z" fill="#C9A259"></path><path d="M162.938 17.9782H159.246V17.2482H162.302V15.8203H162.934V17.9782H162.938Z" fill="#C9A259"></path><path d="M162.995 9.15001C162.995 9.44517 162.954 9.69645 162.877 9.90386C162.799 10.1113 162.665 10.2668 162.481 10.3705C162.294 10.4782 162.05 10.5301 161.74 10.5301H159.25V9.80015H161.768C161.98 9.80015 162.135 9.74431 162.229 9.63263C162.323 9.52095 162.367 9.3614 162.367 9.15001C162.367 8.92664 162.323 8.75912 162.229 8.64744C162.135 8.53576 161.98 8.47992 161.768 8.47992H159.25V7.75H161.732C162.041 7.75 162.29 7.80185 162.477 7.90954C162.665 8.01724 162.799 8.17279 162.881 8.3802C162.962 8.58761 163.003 8.84288 163.003 9.15001H162.995Z" fill="#C9A259"></path><path d="M162.938 2.70055H159.246V1.26065C159.246 1.02134 159.279 0.813927 159.34 0.642416C159.401 0.470905 159.499 0.335292 159.633 0.239565C159.768 0.143838 159.951 0.0959741 160.175 0.0959741C160.33 0.0959741 160.46 0.111929 160.566 0.139849C160.672 0.171758 160.762 0.215633 160.835 0.275462C160.909 0.335292 160.978 0.419053 161.039 0.51478C161.08 0.407087 161.133 0.315349 161.198 0.235576C161.263 0.155804 161.353 0.0959741 161.463 0.0520993C161.573 0.00822438 161.72 -0.0117188 161.899 -0.0117188C162.099 -0.0117188 162.262 0.0201903 162.396 0.0800196C162.531 0.139849 162.636 0.22361 162.714 0.335292C162.791 0.446973 162.848 0.574609 162.885 0.722188C162.918 0.869768 162.938 1.0333 162.938 1.2088V2.69656V2.70055ZM160.807 1.97063V1.28857C160.807 1.16891 160.786 1.07319 160.75 0.997404C160.713 0.92162 160.656 0.869767 160.579 0.83387C160.501 0.797972 160.403 0.782018 160.285 0.782018C160.114 0.782018 159.992 0.825893 159.918 0.909654C159.841 0.997404 159.804 1.12903 159.804 1.31251V1.96664H160.811L160.807 1.97063ZM162.388 1.97063V1.26863C162.388 1.14498 162.372 1.04128 162.343 0.957517C162.31 0.873756 162.258 0.809938 162.18 0.766063C162.103 0.722188 161.993 0.698257 161.85 0.698257C161.74 0.698257 161.654 0.714211 161.585 0.750109C161.516 0.786006 161.467 0.829881 161.43 0.885722C161.398 0.941563 161.373 1.00538 161.357 1.07319C161.341 1.14099 161.337 1.2088 161.337 1.27661V1.96265H162.392L162.388 1.97063Z" fill="#C9A259"></path></g><defs><clipPath id="clip0_5987_99049"><rect width="163" height="25.5392" fill="white"></rect></clipPath></defs></svg>`;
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

/* ================= copy ================= */
const T = {ar:{
  proto:'نموذج تفاعلي', vStore:'واجهة العميل', vSaved:'المحفوظات', vProduct:'صفحة منتج', vAdmin:'لوحة التحكم', lang:'English',
  nav:['أثاث','إضاءة','مفروشات','ديكور','فاشون','مطبخ'], navImagine:'تخيّل', cart:'العربة', saved:'المحفوظات',
  newOn:'جديد على ابتكر', heroRoom:'شوف الغرفة كاملة قبل ما تشتريها', heroFashion:'لوك كامل من شغل الإيد',
  leadRoom:'جاوب على كام سؤال عن ذوقك، ونوريك غرف كاملة متصممة من قطع صنّاع ابتكر. دوس على أي قطعة في الصورة تعرف تفاصيلها، واشتري الغرفة كلها بخصم.',
  leadFashion:'اختار المناسبة والقطعة اللي بتحبها، ونوريك لوكات كاملة من لبس وشنط وإكسسوارات هاند ميد، وتشتري اللوك كله بخصم.',
  rooms:'الغرف', fashion:'الفاشون', startRoom:'صمّم غرفتك', startFashion:'نسّق لوكك', searchPh:'دوّر بقطعة أو صانع أو ستايل…',
  how:[['اختار ذوقك','٥ أسئلة بالصور، أقل من دقيقة'],['شوف التصميمات','غرف ولوكات كاملة من منتجات حقيقية'],['اشتري اللوك كامل','بضغطة واحدة وبخصم على اللوك']],
  browse:'تصفّح حسب', allRooms:'كل الغرف', allOcc:'كل المناسبات', designs:n=>`${n} تصميم`, all:'الكل',
  sort:'الترتيب', sorts:{best:'الأنسب',low:'السعر: الأقل',high:'السعر: الأعلى',pieces:'عدد القطع'},
  pieces:n=>`${n} قطع`, makers:n=>n===1?'صانع واحد':`${nf(n)} صنّاع`, lookPrice:'سعر اللوك كامل', save:p=>`وفّر ${p}٪`,
  pending:'صورة مؤقتة · المشهد هيتولد بالذكاء الاصطناعي', pendingS:'صورة مؤقتة', aiImg:'مولّدة بالذكاء الاصطناعي', upImg:'صورة مرفوعة',
  noResults:'مفيش تصميمات بالفلاتر دي.', noResultsSub:'جرّب تشيل فلتر أو تكتب كلمة تانية.', clear:'امسح الفلاتر',
  picksTitle:'اخترنا لك', picksSub:'أقرب التصميمات لاختياراتك', edit:'عدّل اختياراتك', reset:'ابدأ من الأول', also:'تصميمات تانية', match:'تطابق',
  wizRoom:'صمّم غرفتك', wizFashion:'نسّق لوكك', qOf:(a,b)=>`سؤال ${a} من ${b}`, next:'التالي', back:'رجوع', skip:'تخطّي', results:'اعرض النتايج',
  one:'اختار واحدة', many:'اختار واحدة أو أكتر', from:'من', to:'إلى', who:'لمين؟', women:'ستات', men:'رجالة', anyBudget:'أي ميزانية',
  home:'الرئيسية', imagine:'تخيّل', inLook:n=>`${n} قطع في التصميم`, selectAll:'اختر الكل', addN:n=>`أضف ${n} قطع للعربة`, addOne:'أضف للعربة', inSel:'في اختيارك', viewP:'صفحة المنتج',
  subtotal:'المجموع', disc:p=>`خصم اللوك الكامل ${p}٪`, total:'الإجمالي', discHint:p=>`اختار كل القطع وخد خصم ${p}٪ على اللوك كله`,
  waOrder:'اطلب من واتساب', waNum:'واتساب الطلبات', share:'مشاركة', copy:'انسخ الرابط', copied:'اتنسخ الرابط', saveL:'احفظ', savedL:'محفوظ', unsaved:'اتشال من المحفوظات',
  note:'تنويه', by:m=>`صُنع بإيد ${m}`, oos:'نفد', altSug:'بديل مقترح من نفس النوع', replace:'استبدل', replaced:'اتبدّل', swap:'بدّل', swapTitle:'بدّل القطعة', swapSub:'بدائل متوفرة من نفس النوع', current:'الحالية', choose:'اختار',
  inPhoto:'القطع في الصورة', tapDot:'دوس على النقطة تشوف القطعة', makersT:'الصنّاع ورا اللوك ده', makersS:'كل قطعة هنا معمولة بالإيد عند صانع مصري على ابتكر', hereN:n=>`${n} قطع في اللوك`, store:'متجر الصانع',
  similar:'تصميمات مشابهة', added:n=>`اتضاف ${n} قطع للعربة`, addedOne:'اتضاف للعربة', view:'شوف التصميم', buyLook:'اشتري اللوك',
  groups:{furniture:'أثاث',lighting:'إضاءة',textiles:'مفروشات وسجاد',decor:'ديكور وإكسسوارات',clothes:'لبس',bags:'شنط',accessories:'إكسسوارات'},
  cartEmpty:'العربة فاضية', cartEmptyS:'ابدأ بتصميم يعجبك وضيفه كله بضغطة.', checkout:'كمّل الشراء', checkoutT:'في الموقع الحقيقي بيكمّل على صفحة الدفع بتاعة ووكومرس', remove:'شيل',
  savedEmpty:'لسه ما حفظتش تصميمات', savedEmptyS:'دوس على القلب في أي تصميم عشان يتحفظ هنا.',
  inLookT:'شوف المنتج ده في تصميم', inLookS:'المنتج ده جزء من التصميمات دي. اشتري اللوك كامل ووفّر.', sameT:'من نفس النوع', isIn:'المنتج ده في التصميم', try:'جرّب منتج تاني:', inStock:'متوفر',
  footer:'تخيّل مع ابتكر · المنتجات والأسعار والصنّاع من ibtekr.club.',
  // admin
  aOverview:'نظرة عامة', aLibrary:'مكتبة التصميمات', aNew:'تصميم جديد', aQueue:'طابور الصور', aSettings:'الإعدادات', aAI:'ربط الذكاء الاصطناعي', aMap:'ربط الكاتيجوريز', aQ:'أسئلة العميل', aCom:'البيع والتنويه', restore:'رجّع البيانات الأصلية',
  sample:'أرقام توضيحية للنموذج', kPub:'تصميمات منشورة', kViews:'مشاهدات (٣٠ يوم)', kATC:'إضافات للعربة', kRev:'مبيعات من التصميمات',
  topLooks:'أكتر التصميمات إضافة للعربة', stock:'تنبيهات المخزون', allOk:'كل القطع متوفرة', altShown:'بديل ظاهر', imgState:'حالة الصور', imgDone:'صورة جاهزة', imgPending:'مستنية صورة',
  newRoom:'غرفة جديدة', newLookF:'لوك فاشون جديد', searchLib:'دوّر في التصميمات…', status:'الحالة', st:{pub:'منشور',draft:'مسودة',hidden:'مخفي'},
  colD:'التصميم', colT:'النوع', colP:'القطع', colTot:'الإجمالي', colImg:'الصورة', colStock:'المخزون', colS:'الحالة', colA:'',
  editA:'تعديل', dupA:'نسخة', pubA:'انشر', hideA:'إخفاء', delA:'حذف', copySuffix:' (نسخة)', dupT:'اتعملت نسخة كمسودة', delQ:t=>`تحذف «${t}»؟`, delS:'التصميم هيتشال من المعرض ومن المكتبة. المنتجات نفسها مش هتتأثر في المتجر.', delYes:'احذف', cancel:'إلغاء', deleted:'اتحذف التصميم',
  edTitleNew:'تصميم جديد', edTitle:'تعديل التصميم', secBasic:'البيانات', secClass:'التصنيف', secProd:'المنتجات', secImg:'صورة المشهد', secPrev:'معاينة الكارت',
  tAr:'العنوان بالعربي', tEn:'العنوان بالإنجليزي', dAr:'الوصف بالعربي', dEn:'الوصف بالإنجليزي', type:'النوع', roomT:'الغرفة', occT:'المناسبة', mainT:'القطعة الأساسية', stylesT:'الطابع / الستايل', colorsT:'الألوان', lightT:'الإضاءة',
  addProducts:'أضف منتجات', heroP:'رئيسية', noProducts:'لسه مفيش منتجات. ضيف ٢ على الأقل.', need2:'لازم منتجين على الأقل', needTitle:'اكتب عنوان بالعربي',
  upload:'ارفع صورة', replaceImg:'غيّر الصورة', removeImg:'شيل الصورة', genAI:'ولّد بالذكاء الاصطناعي', hotHelp:'اختار قطعة، وبعدين دوس على مكانها في الصورة عشان تحط النقطة.', placeFor:'حط نقطة لـ:', clearDot:'شيل النقطة',
  imgNoteUp:'ارفع صورة المشهد اللي ولّدتها (مثلًا من تطبيق Magnific أو Gemini)، وبعدين حط النقط على القطع.', imgNotePending:'لحد ما تترفع أو تتولد صورة، الكارت بيعرض صورة القطعة الرئيسية كصورة مؤقتة.',
  prompt:'التعليمات للموديل (Prompt)', autoPrompt:'رجّع التعليمات التلقائية', saveD:'احفظ', savedD:'اتحفظ التصميم', created:'اتعمل التصميم', discard:'إلغاء',
  genSteps:['تجهيز صور المنتجات','إرسال للموديل','استلام الصورة','كتابة الوصف'], genNoProv:'مفيش مزوّد متصل. اربط مزوّد من «ربط الذكاء الاصطناعي» الأول.',
  genSim:'ده نموذج: التوليد الحقيقي بيشتغل بعد تركيب البلجن على الموقع وربط المفتاح. دلوقتي تقدر ترفع صورة جاهزة.',
  pickerT:'أضف منتجات من المتجر', pickerS:'منتجات متوفرة بس', allCats:'كل الكاتيجوريز', done:n=>`تم (${n})`, addedP:'مضاف',
  liveN:'تصميم مناسب', yourStyle:'ستايلك', soon:'قريبًا', soonRoom:'صوّر أوضتك وشوف قطع ابتكر جواها', soonRoomS:'ارفع صورة أوضتك، والذكاء الاصطناعي يحط فيها التصميم اللي عجبك.', soonFashion:'جرّب اللوك على صورتك', soonFashionS:'ارفع صورتك وشوف اللوك عليك قبل ما تشتري.', shipNote:n=>`القطع من ${n} صنّاع، فممكن توصلك على أكتر من شحنة. مصاريف الشحن بتظهر في صفحة الدفع.`,
  queueT:'طابور الصور', provider:'المزوّد', queueS:'التصميمات اللي لسه مستنية صورة مشهد. ارفعلها صورة أو ولّدها لما المزوّد يتربط.', genSel:'ولّد المحدد', costEst:(n,c)=>`تكلفة تقريبية: ${n} صورة × $${c}`, uploadFor:'ارفع صورة',
  aiNote:'المفاتيح بتتحفظ مشفّرة على السيرفر، ومش بتوصل لمتصفح العميل. التوليد بيحصل من لوحة التحكم بس.', apiKey:'مفتاح API', model:'الموديل', test:'اختبر الاتصال', connected:'متصل', notConn:'مش متصل', testing:'بيختبر…', keyShort:'المفتاح قصير. الصقه كامل من حسابك عند المزوّد.', makeDef:'خليه الافتراضي', isDef:'الافتراضي', perImage:'تكلفة الصورة التقريبية ($)', cap:'حد أقصى للصور في الشهر', textModel:'كتابة الأوصاف',
  mapNote:'كل خانة في التصميم التلقائي بتتملى من الكاتيجوري المربوطة بيها. الكاتيجوريز المكررة (Summer / Bestseller / Special Offers) مستبعدة.', slot:'الخانة', category:'الكاتيجوري في ووكومرس', avail:'منتجات متاحة', exDup:'استبعد الكاتيجوريز المكررة', onlyStock:'المتوفر بس',
  qNote:'أي تعديل هنا بيظهر فورًا في أسئلة العميل.', addOpt:'ضيف', optPh:'اختيار جديد', shown:'ظاهر', off:'مقفول',
  fName:'اسم الميزة', discount:'خصم اللوك الكامل (٪)', waN:'رقم واتساب الطلبات', disclaimer:'نص التنويه', oosRule:'لو قطعة في التصميم خلصت', oosAlt:'يظهر بديل من نفس الكاتيجوري', oosHide:'التصميم يستخبى', oosShow:'يظهر عادي والقطعة ما تتضافش', saveSet:'احفظ الإعدادات', savedSet:'اتحفظت الإعدادات', restored:'رجعت البيانات الأصلية',
  roomOpts:{living:'غرفة معيشة',bedroom:'غرفة نوم',dining:'سفرة',outdoor:'خارجي وجنينة',kids:'أطفال',entry:'مدخل'},
  occOpts:{daily:'يومي',work:'شغل',outing:'خروجة',travel:'سفر وبحر',occasion:'مناسبة وعيد'},
  mainOpts:{abaya:'عباية',cardigan:'كارديجان / جاكيت',bag:'شنطة',scarf:'طرحة وشال'}
},en:{
  proto:'Interactive prototype', vStore:'Storefront', vSaved:'Saved', vProduct:'Product page', vAdmin:'Admin panel', lang:'العربية',
  nav:['Furniture','Lighting','Textiles','Decor','Fashion','Kitchen'], navImagine:'Imagine', cart:'Cart', saved:'Saved',
  newOn:'New on Ibtekr', heroRoom:'See the whole room before you buy', heroFashion:'A complete handmade look',
  leadRoom:'Answer a few questions about your taste and we’ll show you complete rooms designed from Ibtekr makers’ pieces. Tap any piece in the picture to see it, and buy the whole room at a discount.',
  leadFashion:'Pick the occasion and the piece you love, and we’ll show you complete looks of handmade clothes, bags and accessories. Buy the whole look at a discount.',
  rooms:'Rooms', fashion:'Fashion', startRoom:'Design your room', startFashion:'Style your look', searchPh:'Search a piece, maker or style…',
  how:[['Pick your taste','5 visual questions, under a minute'],['See the designs','Complete rooms and looks from real products'],['Buy the whole look','One click, with a complete-look discount']],
  browse:'Browse by', allRooms:'All rooms', allOcc:'All occasions', designs:n=>`${n} designs`, all:'All',
  sort:'Sort', sorts:{best:'Best match',low:'Price: low to high',high:'Price: high to low',pieces:'Number of pieces'},
  pieces:n=>`${n} pieces`, makers:n=>n===1?'1 maker':`${nf(n)} makers`, lookPrice:'Complete look', save:p=>`Save ${p}%`,
  pending:'Temporary image · the scene will be AI-generated', pendingS:'Temporary image', aiImg:'AI-generated', upImg:'Uploaded image',
  noResults:'No designs match these filters.', noResultsSub:'Remove a filter or try another word.', clear:'Clear filters',
  picksTitle:'Picked for you', picksSub:'The closest designs to your answers', edit:'Edit answers', reset:'Start over', also:'More designs', match:'match',
  wizRoom:'Design your room', wizFashion:'Style your look', qOf:(a,b)=>`Question ${a} of ${b}`, next:'Next', back:'Back', skip:'Skip', results:'Show results',
  one:'Choose one', many:'Choose one or more', from:'From', to:'To', who:'For', women:'Women', men:'Men', anyBudget:'Any budget',
  home:'Home', imagine:'Imagine', inLook:n=>`${n} pieces in this design`, selectAll:'Select all', addN:n=>`Add ${n} pieces to cart`, addOne:'Add to cart', inSel:'In your selection', viewP:'Product page',
  subtotal:'Subtotal', disc:p=>`Complete-look discount ${p}%`, total:'Total', discHint:p=>`Select every piece to get ${p}% off the whole look`,
  waOrder:'Order on WhatsApp', waNum:'WhatsApp orders', share:'Share', copy:'Copy link', copied:'Link copied', saveL:'Save', savedL:'Saved', unsaved:'Removed from saved',
  note:'Note', by:m=>`Handmade by ${m}`, oos:'Sold out', altSug:'Suggested alternative of the same type', replace:'Replace', replaced:'Replaced', swap:'Swap', swapTitle:'Swap this piece', swapSub:'In-stock alternatives of the same type', current:'Current', choose:'Choose',
  inPhoto:'Pieces in the picture', tapDot:'Tap a dot to see the piece', makersT:'The makers behind this look', makersS:'Every piece here is handmade by an Egyptian maker on Ibtekr', hereN:n=>`${n} pieces in this look`, store:'Maker’s store',
  similar:'Similar designs', added:n=>`Added ${n} pieces to cart`, addedOne:'Added to cart', view:'View design', buyLook:'Buy the look',
  groups:{furniture:'Furniture',lighting:'Lighting',textiles:'Textiles & rugs',decor:'Decor & accessories',clothes:'Clothes',bags:'Bags',accessories:'Accessories'},
  cartEmpty:'Your cart is empty', cartEmptyS:'Start with a design you like and add it all in one click.', checkout:'Checkout', checkoutT:'On the live site this continues to WooCommerce checkout', remove:'Remove',
  savedEmpty:'No saved designs yet', savedEmptyS:'Tap the heart on any design to save it here.',
  inLookT:'See this product in a design', inLookS:'This product is part of these designs. Buy the complete look and save.', sameT:'Same type', isIn:'This product is in it', try:'Try another product:', inStock:'In stock',
  footer:'Imagine with Ibtekr · products, prices and makers from ibtekr.club.',
  aOverview:'Overview', aLibrary:'Design library', aNew:'New design', aQueue:'Image queue', aSettings:'Settings', aAI:'AI connection', aMap:'Category mapping', aQ:'Customer questions', aCom:'Selling & notice', restore:'Restore original data',
  sample:'Sample figures for the prototype', kPub:'Published designs', kViews:'Views (30 days)', kATC:'Add-to-carts', kRev:'Sales from designs',
  topLooks:'Most added-to-cart designs', stock:'Stock alerts', allOk:'All pieces in stock', altShown:'Alternative shown', imgState:'Image status', imgDone:'Image ready', imgPending:'Needs an image',
  newRoom:'New room', newLookF:'New fashion look', searchLib:'Search designs…', status:'Status', st:{pub:'Published',draft:'Draft',hidden:'Hidden'},
  colD:'Design', colT:'Type', colP:'Pieces', colTot:'Total', colImg:'Image', colStock:'Stock', colS:'Status', colA:'',
  editA:'Edit', dupA:'Duplicate', pubA:'Publish', hideA:'Hide', delA:'Delete', copySuffix:' (copy)', dupT:'Duplicated as a draft', delQ:t=>`Delete “${t}”?`, delS:'The design is removed from the gallery and the library. The products themselves stay in the store.', delYes:'Delete', cancel:'Cancel', deleted:'Design deleted',
  edTitleNew:'New design', edTitle:'Edit design', secBasic:'Details', secClass:'Classification', secProd:'Products', secImg:'Scene image', secPrev:'Card preview',
  tAr:'Arabic title', tEn:'English title', dAr:'Arabic description', dEn:'English description', type:'Type', roomT:'Room', occT:'Occasion', mainT:'Main piece', stylesT:'Style', colorsT:'Colours', lightT:'Lighting',
  addProducts:'Add products', heroP:'Main', noProducts:'No products yet. Add at least 2.', need2:'Add at least two products', needTitle:'Write an Arabic title',
  upload:'Upload image', replaceImg:'Replace image', removeImg:'Remove image', genAI:'Generate with AI', hotHelp:'Pick a piece, then tap its place in the image to drop the dot.', placeFor:'Place a dot for:', clearDot:'Remove dot',
  imgNoteUp:'Upload the scene image you generated (for example in the Magnific or Gemini app), then place the dots on the pieces.', imgNotePending:'Until an image is uploaded or generated, the card shows the main piece’s photo as a temporary image.',
  prompt:'Model instructions (prompt)', autoPrompt:'Restore automatic prompt', saveD:'Save', savedD:'Design saved', created:'Design created', discard:'Cancel',
  genSteps:['Preparing product images','Sending to the model','Receiving the image','Writing descriptions'], genNoProv:'No provider connected. Connect one in “AI connection” first.',
  genSim:'This is a prototype: real generation runs once the plugin is installed on the site with a key. For now, upload a ready image.',
  pickerT:'Add products from the store', pickerS:'In-stock products only', allCats:'All categories', done:n=>`Done (${n})`, addedP:'Added',
  liveN:'matching designs', yourStyle:'Your style', soon:'Coming soon', soonRoom:'Photograph your room and see Ibtekr pieces in it', soonRoomS:'Upload a photo of your room and AI places the design you liked inside it.', soonFashion:'Try the look on your own photo', soonFashionS:'Upload your photo and see the look on you before you buy.', shipNote:n=>`Pieces come from ${n} makers, so they may arrive in more than one shipment. Shipping costs show at checkout.`,
  queueT:'Image queue', provider:'Provider', queueS:'Designs still waiting for a scene image. Upload one, or generate once a provider is connected.', genSel:'Generate selected', costEst:(n,c)=>`Estimated cost: ${n} images × $${c}`, uploadFor:'Upload image',
  aiNote:'Keys are stored encrypted on the server and never reach the shopper’s browser. Generation runs from the admin panel only.', apiKey:'API key', model:'Model', test:'Test connection', connected:'Connected', notConn:'Not connected', testing:'Testing…', keyShort:'The key is too short. Paste the full key from your provider account.', makeDef:'Make default', isDef:'Default', perImage:'Approx. cost per image ($)', cap:'Monthly image limit', textModel:'Description writing',
  mapNote:'Each slot in an automatic design is filled from its linked category. Duplicate categories (Summer / Bestseller / Special Offers) are excluded.', slot:'Slot', category:'WooCommerce category', avail:'Available products', exDup:'Exclude duplicate categories', onlyStock:'In stock only',
  qNote:'Changes here show up immediately in the customer questions.', addOpt:'Add', optPh:'New option', shown:'Shown', off:'Off',
  fName:'Feature name', discount:'Complete-look discount (%)', waN:'WhatsApp order number', disclaimer:'Notice text', oosRule:'When a piece in a design sells out', oosAlt:'Show an alternative from the same category', oosHide:'Hide the design', oosShow:'Show it; the piece can’t be added', saveSet:'Save settings', savedSet:'Settings saved', restored:'Original data restored',
  roomOpts:{living:'Living room',bedroom:'Bedroom',dining:'Dining',outdoor:'Outdoor & garden',kids:'Kids',entry:'Entryway'},
  occOpts:{daily:'Everyday',work:'Work',outing:'Going out',travel:'Travel & beach',occasion:'Occasions & Eid'},
  mainOpts:{abaya:'Abaya',cardigan:'Cardigan / jacket',bag:'Bag',scarf:'Scarf & shawl'}
}};

/* ================= questions ================= */
const Q0 = {
 room:[
  {id:'room', icon:'room', on:true, type:'img', label:{ar:'أنهي غرفة بتفكر فيها؟',en:'Which room are you designing?'}, opts:[
    {v:'living',ar:'غرفة معيشة',en:'Living room',img:173671},{v:'bedroom',ar:'غرفة نوم',en:'Bedroom',img:170390},{v:'dining',ar:'سفرة',en:'Dining',img:171370},
    {v:'outdoor',ar:'خارجي وجنينة',en:'Outdoor & garden',img:146932},{v:'kids',ar:'أطفال',en:'Kids',img:170457},{v:'entry',ar:'مدخل',en:'Entryway',img:179214}]},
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
// the whole-look % of a look: its tier by its pieces (decision 16 — «إعدادات الخصم»; discount.js), 0 = no discount
const lookPctOf = L => (window.IBImagineDiscount ? IBImagineDiscount.lookPct(L, S.settings.discount, S.settings.tiers) : 0);
const DEF_SETTINGS = {discount:5, tiers:null, whatsapp:'201040353675', oos:'alt', name:{ar:'تخيّل مع ابتكر', en:'Imagine with Ibtekr'},
  disclaimer:{ar:'هذه الصورة مولّدة بالذكاء الاصطناعي وقد لا تعكس بدقة مقاس المنتج أو لونه أو تفاصيل شغله اليدوي. ارجع لصفحة المنتج للتفاصيل الدقيقة.',
              en:'This image is AI-generated and may not exactly reflect a product’s size, colour or handmade details. Check the product page for accurate details.'},};
const S = {lang:'ar', exp:'room', filter:'all', who:'all', q:'', sort:'best', data:null, thumbs:{}, looks:[], Q:null, settings:null,
  answers:{room:{}, fashion:{}}, results:{room:null, fashion:null}, cart:[], favs:new Set(), sel:{}, replaced:{}, pdp:null, draft:null, lib:{q:'',type:'all',st:'all'}, mapTab:'living', qTab:'room', queueSel:new Set()};
const clone = o => JSON.parse(JSON.stringify(o));
const L10 = () => T[S.lang];
const isAr = () => S.lang === 'ar';
const nf = n => new Intl.NumberFormat(isAr()?'ar-EG':'en-US').format(n);
const money = n => `<span class="num">${nf(Math.round(n))}</span> ${isAr()?'ج.م':'EGP'}`;
const esc = s => String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const lv = o => (o && typeof o === 'object') ? (o[S.lang] || o.ar || o.en || '') : (o ?? '');
const P = id => S.data.products[id];
const pname = p => p ? (isAr() ? p.ar : p.en) : '';
const pimg = (id) => { const p=P(id); return p && p.img ? p.img : ''; }; // the site's picture (https, from the server)
function hash(s){let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)}

/* persistence (per-viewer convenience) */
const KEY='imagine-v1';
function persist(){ try{ localStorage.setItem(KEY, JSON.stringify({lang:S.lang, cart:S.cart, favs:[...S.favs], replaced:S.replaced})); }catch(e){} }
function loadSaved(){ try{ return JSON.parse(localStorage.getItem(KEY)||'null') }catch(e){ return null } }

/* ================= helpers ================= */
const qq = (exp,id) => S.Q[exp].find(q=>q.id===id) || (S.Q[exp].find(q=>q.groups)?.groups.find(g=>g.key===id)) || {opts:[]};
const optLabel = (exp, key, v) => { const q=qq(exp,key); const o=(q.opts||[]).find(o=>o.v===v); return o?lv(o):v; };
const optEn = (exp,key,v) => ((qq(exp,key).opts||[]).find(o=>o.v===v)||{}).en || v;
const lookById = id => S.looks.find(l => l.id === id);
function lookItems(L){ return L.items.filter(it=>P(it.id)).map(it => { const rep=S.replaced[L.id]?.[it.id]; return rep&&P(rep) ? {...it, id:rep, was:it.id} : it; }); }
const isOOS = (L, pid) => L.oos === pid && !S.replaced[L.id]?.[pid];
const lookTotal = L => lookItems(L).reduce((s,it)=>s+P(it.id).price*it.qty,0);
const makersOf = L => [...new Set(lookItems(L).map(it=>P(it.id).maker))];
const kindOf = () => S.exp==='room'?'room':'fashion';
const labelOf = L => L.kind==='room' ? L10().roomOpts[L.room] : L10().occOpts[L.occasion];
const heroOf = L => (lookItems(L).find(i=>i.id===L.hero)||lookItems(L)[0]||{}).id;
const visible = () => S.looks.filter(l => l.kind===kindOf() && l.status==='pub' && !(S.settings.oos==='hide' && l.oos && !S.replaced[l.id]?.[l.oos]));
const hasImg = L => !!L.image;

/* scoring */
function score(L, a){
  const reasons=[]; let s=0, w=0; const inter=(x=[],y=[])=>x.filter(v=>y.includes(v));
  if(L.kind==='room'){
    if(a.room){ w+=30; if(L.room===a.room) s+=30; }
    if(a.styles?.length){ w+=25; const k=inter(a.styles,L.styles); if(k.length){ s+=25*Math.min(1,k.length/Math.min(2,a.styles.length)); reasons.push(k.map(v=>optLabel('room','styles',v)).join('، ')) } }
    if(a.colors?.length){ w+=15; const k=inter(a.colors,L.colors); if(k.length){ s+=15; reasons.push(optLabel('room','colors',k[0])) } }
    if(a.light){ w+=10; if(L.light===a.light){ s+=10; reasons.push(optLabel('room','light',a.light)) } }
  } else {
    if(a.who && a.who!=='all'){ w+=20; if(L.who===a.who) s+=20; }
    if(a.occasion && a.occasion!=='any'){ w+=25; if(L.occasion===a.occasion){ s+=25; reasons.push(optLabel('fashion','occasion',a.occasion)) } }
    if(a.main){ w+=20; if(L.main===a.main){ s+=20; reasons.push(optLabel('fashion','main',a.main)) } }
    if(a.styles?.length){ w+=10; const k=inter(a.styles,L.styles); if(k.length){ s+=10; reasons.push(optLabel('fashion','styles',k[0])) } }
    if(a.colors?.length){ w+=5; const k=inter(a.colors,L.colors); if(k.length){ s+=5; reasons.push(optLabel('fashion','colors',k[0])) } }
  }
  if(a.budget){ w+=20; const t=lookTotal(L); if(t>=a.budget[0]&&t<=a.budget[1]){ s+=20; reasons.push(isAr()?'في ميزانيتك':'Within budget') } else if(t<=a.budget[1]*1.15){ s+=10; reasons.push(isAr()?'قريب من ميزانيتك':'Close to budget') } }
  let pct = w ? Math.round(35 + 65*s/w) : 70;
  const want = L.kind==='room' ? a.room : (a.occasion&&a.occasion!=='any'?a.occasion:null);
  if(want && want!==(L.kind==='room'?L.room:L.occasion)) pct=Math.round(pct*0.7);
  return {pct, reasons};
}
function computeResults(){ const a=S.answers[S.exp]; S.results[S.exp]=visible().map(L=>({L,...score(L,a)})).sort((x,y)=>y.pct-x.pct); }

/* ================= shell ================= */
const app=document.getElementById('app'), layer=document.getElementById('layer');
const route = () => (location.hash||'#gallery').slice(1);
function go(h){ if(location.hash==='#'+h) render(); else location.hash=h; }
function applyLang(){ document.documentElement.lang=S.lang; document.documentElement.dir=isAr()?'rtl':'ltr'; }

function protoBar(){ return ''; } // the prototype's view switcher — not on the real page
function siteHeader(){
  const n=S.cart.reduce((s,c)=>s+c.qty,0), f=S.favs.size;
  return `<header class="site"><div class="wrap">
    <a href="#gallery" aria-label="Ibtekr Club">${LOGO}</a>
    <nav aria-label="${isAr()?'الأقسام':'Categories'}">${L10().nav.map(x=>`<a href="${IBImagineBoot.SHOP}" rel="noopener">${x}</a>`).join('')}<a href="#gallery" class="on">${L10().navImagine}</a></nav>
    <div class="tools">
      <a class="icon-btn" href="#saved" aria-label="${L10().saved}">${ic('heart')}${f?`<span class="count-b num">${nf(f)}</span>`:''}</a>
      <button class="icon-btn" id="cartBtn" aria-label="${L10().cart}">${ic('cart')}${n?`<span class="count-b num">${nf(n)}</span>`:''}</button>
    </div></div></header>`;
}
const footer = () => `<footer class="foot"><div class="wrap"><span>${L10().footer}</span><span class="ltr">ibtekr.club</span></div></footer>`;

/* ================= scene ================= */
function scene(L, {hot=false, cls=''}={}){
  const items=lookItems(L), idx=id=>items.findIndex(i=>i.id===id)+1;
  if(hasImg(L)){
    const dots = hot ? Object.entries(L.hotspots||{}).filter(([id])=>items.some(i=>i.id==id||i.was==id)).map(([id,[x,y]])=>{
      const cur = items.find(i=>i.id==id||i.was==id).id;
      return `<button class="dot num" style="left:${x}%;top:${y}%" data-dot="${cur}" data-x="${x}" data-y="${y}" aria-label="${esc(pname(P(cur)))}">${nf(idx(cur))}</button>`}).join('') : '';
    return `<div class="scene ${cls}"><img src="${L.image}" alt="${esc(lv(L.title))}"><span class="badge-p badge-ai">${ic('spark','s')}${L.imageSrc==='upload'?L10().upImg:L10().aiImg}</span>${dots}</div>`;
  }
  const h=heroOf(L);
  return `<div class="scene pending ${cls}"><img src="${pimg(h,'l')}" alt="${esc(lv(L.title))}" loading="lazy"><span class="veil"></span><span class="badge-p">${ic('image','s')}${hot?L10().pending:L10().pendingS}</span></div>`;
}

/* ================= gallery ================= */
function lookCard(L, r){
  const pc=lookPctOf(L), t=lookTotal(L), d=t*pc/100, items=lookItems(L), fav=S.favs.has(L.id);
  return `<article class="card">
    <div class="media">${scene(L)}</div>
    <button class="icon-btn fav" data-fav="${L.id}" aria-pressed="${fav}" aria-label="${fav?L10().savedL:L10().saveL}">${ic('heart','fillable')}</button>
    <div class="body">
      ${r?`<div class="match"><span class="num">${nf(r.pct)}٪</span> ${L10().match}<span class="match-bar"><i style="width:${r.pct}%"></i></span></div>`:''}
      <div class="row" style="gap:6px"><span class="tag b-green">${esc(labelOf(L))}</span>${L.kind==='fashion'?`<span class="tag">${L10()[L.who]}</span>`:''}</div>
      <h3><a href="#look-${L.id}">${esc(lv(L.title))}</a></h3>
      ${r&&r.reasons.length?`<div class="reasons">${r.reasons.slice(0,3).map(x=>`<span class="tag b-ok">${ic('check','s')}${esc(x)}</span>`).join('')}</div>`:''}
      <div class="row between"><div class="thumbs">${items.slice(0,5).map(it=>`<img src="${pimg(it.id,'t')}" alt="">`).join('')}<span>${L10().pieces(nf(items.length))}</span></div><span class="xs muted">${L10().makers(makersOf(L).length)}</span></div>
      <div class="price-row"><span><span class="lbl">${L10().lookPrice}</span><br><span class="p">${money(t-d)}</span>${pc?` <s>${money(t)}</s>`:''}</span>${pc?`<span class="tag b-gold">${L10().save(nf(pc))}</span>`:''}</div>
    </div></article>`;
}
function rail(){
  const isRoom=S.exp==='room';
  const keys=isRoom?['living','bedroom','dining','outdoor','kids','entry']:['daily','work','outing','travel','occasion'];
  const imgs=isRoom?{living:173671,bedroom:170390,dining:171370,outdoor:146932,kids:170457,entry:179214}:{daily:164778,work:122739,outing:164780,travel:150991,occasion:164779};
  const cnt=k=>S.looks.filter(l=>l.kind===kindOf()&&l.status==='pub'&&(isRoom?l.room:l.occasion)===k).length;
  return `<div class="rail" role="group" aria-label="${L10().browse}"><button data-filter="all" aria-pressed="${S.filter==='all'}" class="all"><span style="flex-direction:column;align-items:center;gap:4px">${ic('grid')}${isRoom?L10().allRooms:L10().allOcc}</span></button>
   ${keys.map(k=>`<button data-filter="${k}" aria-pressed="${S.filter===k}"><img src="${pimg(imgs[k])}" alt=""><span>${isRoom?L10().roomOpts[k]:L10().occOpts[k]}<i class="num">${nf(cnt(k))}</i></span></button>`).join('')}</div>`;
}
function filtered(){
  const q=S.q.trim().toLowerCase();
  let list=visible().filter(L=>{
    if(S.filter!=='all' && (L.kind==='room'?L.room:L.occasion)!==S.filter) return false;
    if(S.exp==='fashion' && S.who!=='all' && L.who!==S.who) return false;
    if(q){ const hay=[L.title.ar,L.title.en,L.desc.ar,L.desc.en,...lookItems(L).map(i=>`${P(i.id).ar} ${P(i.id).en} ${P(i.id).maker}`),...(L.styles||[]).map(v=>optLabel(L.kind,'styles',v))].join(' ').toLowerCase(); if(!hay.includes(q)) return false; }
    return true; });
  const res=S.results[S.exp];
  if(S.sort==='low') list.sort((a,b)=>lookTotal(a)-lookTotal(b));
  else if(S.sort==='high') list.sort((a,b)=>lookTotal(b)-lookTotal(a));
  else if(S.sort==='pieces') list.sort((a,b)=>b.items.length-a.items.length);
  else if(res){ const m=new Map(res.map(x=>[x.L.id,x.pct])); list.sort((a,b)=>(m.get(b.id)||0)-(m.get(a.id)||0)); }
  return list;
}
function answersSummary(){
  const a=S.answers[S.exp], out=[];
  for(const [k,v] of Object.entries(a)){
    if(k==='budget'){ out.push(`${nf(v[0])} – ${nf(v[1])}`); continue }
    if(k==='who'){ if(v!=='all') out.push(L10()[v]); continue }
    (Array.isArray(v)?v:[v]).forEach(x=>out.push(optLabel(S.exp,k,x)));
  }
  return out;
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
function profileHTML(){
  const a=S.answers[S.exp], st=(a.styles||[])[0]; if(!st||!PROFILE[st]) return '';
  const name=[optLabel(S.exp,'styles',st), (a.colors||[])[0]?optLabel(S.exp,'colors',a.colors[0]):''].filter(Boolean).join(' · ');
  return `<div class="profile"><span class="xs" style="opacity:.8">${L10().yourStyle}</span><b>${esc(name)}</b><span class="small">${esc(lv(PROFILE[st]))}</span></div>`;
}
function renderGallery(){
  const isRoom=S.exp==='room', res=S.results[S.exp];
  const heroL = lookById(isRoom?'r-living-boho':'f-everyday') || S.looks.find(l=>l.kind===kindOf());
  const hp = heroL ? P(heroOf(heroL)) : null;
  let picks='';
  if(res){
    const top=res.filter(x=>x.pct>=55).slice(0,3);
    picks=`<section class="wrap section" id="picks"><div class="picks-head"><div><h2 style="font-size:22px;font-weight:800;display:flex;gap:8px;align-items:center">${ic('spark')} ${L10().picksTitle}</h2><p class="small" style="opacity:.85">${L10().picksSub}</p>${profileHTML()}
      <div class="row" style="margin-top:8px;gap:6px">${answersSummary().map(s=>`<span class="tag">${esc(s)}</span>`).join('')}</div></div>
      <div class="row"><button class="btn btn-line" data-wizard>${ic('edit')}${L10().edit}</button><button class="btn btn-ghost" id="resetAns">${L10().reset}</button></div></div>
      <div class="picks">${(top.length?top:res.slice(0,3)).map(x=>lookCard(x.L,x)).join('')}</div></section>`;
  }
  const list=filtered();
  app.innerHTML = protoBar('store') + siteHeader() + `
  <section class="hero"><div class="wrap">
    <div>
      <span class="eyebrow">${MOTIF} ${L10().newOn}</span>
      <h1>${esc(lv(S.settings.name))}<em>${isRoom?L10().heroRoom:L10().heroFashion}</em></h1>
      <p class="lead">${isRoom?L10().leadRoom:L10().leadFashion}</p>
      <div class="exp-tabs" role="tablist" aria-label="${L10().browse}">
        <button role="tab" aria-selected="${isRoom}" data-exp="room">${ic('room')}${L10().rooms}</button>
        <button role="tab" aria-selected="${!isRoom}" data-exp="fashion">${ic('bag')}${L10().fashion}</button></div>
      <div class="row"><button class="btn btn-gold btn-l" data-wizard>${ic('spark')}${isRoom?L10().startRoom:L10().startFashion}</button>
        <label class="search"><span class="sr">${L10().searchPh}</span>${ic('search')}<input id="q" type="search" placeholder="${L10().searchPh}" value="${esc(S.q)}"></label></div>
    </div>
    ${heroL?`<div class="hero-art" aria-hidden="true"><div class="main"><img src="${heroL.image||pimg(hp.id,'l')}" alt=""></div>
      <span class="badge"><span class="tag b-green" style="background:var(--surface)">${ic('spark','s')}${esc(lv(heroL.title))}</span></span>
      <div class="pop"><img src="${pimg(hp.id)}" alt=""><div><b style="font-size:13px;display:block;line-height:1.4">${esc(pname(hp))}</b><span class="xs muted ltr">${esc(hp.maker)}</span><div style="font-weight:800;font-size:14px">${money(hp.price)}</div></div></div></div>`:''}
  </div></section>
  <section class="wrap" style="padding-top:20px"><div class="how">${L10().how.map((h,i)=>`<div><span class="n num">${nf(i+1)}</span><span><b>${h[0]}</b><span class="small muted">${h[1]}</span></span></div>`).join('')}</div>
    <div class="soon"><div class="row" style="flex-wrap:nowrap;align-items:flex-start">${ic(isRoom?'image':'user')}<span><b>${isRoom?L10().soonRoom:L10().soonFashion}</b><br><span class="small muted">${isRoom?L10().soonRoomS:L10().soonFashionS}</span></span></div><span class="tag">${L10().soon}</span></div></section>
  ${picks}
  <section class="wrap section">
    <div class="sec-head"><h2>${res?L10().also:L10().browse}</h2></div>
    ${rail()}
    <div class="toolbar"><div class="row"><b class="num">${L10().designs(nf(list.length))}</b>${S.exp==='fashion'?`<div class="seg" role="group">${['all','women','men'].map(k=>`<button data-who="${k}" aria-pressed="${S.who===k}">${k==='all'?L10().all:L10()[k]}</button>`).join('')}</div>`:''}</div>
      <label class="row" style="gap:6px"><span class="small muted">${ic('sort','s')} ${L10().sort}</span><select class="inp-s" id="sortSel">${Object.entries(L10().sorts).map(([k,v])=>`<option value="${k}" ${S.sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
    ${list.length?`<div class="grid">${list.map(L=>lookCard(L)).join('')}</div>`:`<div class="empty box">${ic('search')}<b>${L10().noResults}</b><p class="small">${L10().noResultsSub}</p><button class="btn btn-line" id="clearF">${L10().clear}</button></div>`}
  </section>` + footer();
}
function renderSaved(){
  const list=S.looks.filter(l=>S.favs.has(l.id) && l.status==='pub');
  app.innerHTML = protoBar('store') + siteHeader() + `<div class="wrap section"><nav class="crumbs"><a href="#gallery">${L10().home}</a>${ic('chev','flip s')}<span>${L10().saved}</span></nav>
   <div class="sec-head"><h2>${L10().saved} <span class="muted num small">(${nf(list.length)})</span></h2></div>
   ${list.length?`<div class="grid">${list.map(L=>lookCard(L)).join('')}</div>`:`<div class="empty box">${ic('heart')}<b>${L10().savedEmpty}</b><p class="small">${L10().savedEmptyS}</p><a class="btn btn-gold" href="#gallery">${L10().startRoom}</a></div>`}</div>` + footer();
}

/* ================= wizard ================= */
let W={i:0};
function stepQs(){ return S.Q[S.exp].filter(q=>q.on) }
function optionsHTML(q,a){
  if(q.type==='img'){
    const who = q.who ? `<div class="row"><span class="lbl">${L10().who}</span><div class="seg" role="group">${['all','women','men'].map(k=>`<button data-wwho="${k}" aria-pressed="${(a.who||'all')===k}">${k==='all'?L10().all:L10()[k]}</button>`).join('')}</div></div>`:'';
    return who+`<div class="opts">${q.opts.map(o=>`<button class="opt" data-q="${q.id}" data-v="${o.v}" aria-pressed="${a[q.id]===o.v}"><img src="${pimg(o.img)}" alt=""><span>${esc(lv(o))}</span></button>`).join('')}</div>`;
  }
  if(q.type==='range'){
    const b=a.budget||[q.min,q.max];
    return `<div class="range"><div class="range-vals"><span>${L10().from}: ${money(b[0])}</span><span>${L10().to}: ${money(b[1])}</span></div>
     <div class="dual"><div class="trk"></div><div class="fill" id="bfill"></div>
      <input type="range" id="bmin" min="${q.min}" max="${q.max}" step="${q.step}" value="${b[0]}" aria-label="${L10().from}">
      <input type="range" id="bmax" min="${q.min}" max="${q.max}" step="${q.step}" value="${b[1]}" aria-label="${L10().to}"></div>
     <div class="presets">${(q.presets||[]).map(p=>`<button class="chip" data-preset="${p.join('-')}" aria-pressed="${a.budget&&a.budget[0]===p[0]&&a.budget[1]===p[1]}">${nf(p[0])} – ${nf(p[1])}</button>`).join('')}<button class="chip" data-preset="any" aria-pressed="${!a.budget}">${L10().anyBudget}</button></div></div>`;
  }
  const group=(key,type,opts,multi)=>`<div class="chips lg">${opts.map(o=>{const sel=multi?(a[key]||[]).includes(o.v):a[key]===o.v;
     return `<button class="chip" data-q="${key}" data-v="${o.v}" data-multi="${multi?1:''}" aria-pressed="${sel}">${type==='swatch'?`<span class="sw">${o.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>`:''}${esc(lv(o))}</button>`}).join('')}</div>`;
  if(q.type==='combo') return q.groups.map(g=>`<div class="lbl">${esc(lv(g.label))} · ${L10().many}</div>${group(g.key,g.type,g.opts,true)}`).join('');
  return `<div class="lbl">${q.multi?L10().many:L10().one}</div>`+group(q.id,q.type,q.opts,!!q.multi);
}
function renderWizard(){
  const qs=stepQs(), a=S.answers[S.exp]; W.i=Math.max(0,Math.min(W.i,qs.length-1)); const q=qs[W.i], last=W.i===qs.length-1;
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wt">
    <div class="sheet-head"><div class="row between"><div class="brand">${MOTIF}<span id="wt">${S.exp==='room'?L10().wizRoom:L10().wizFashion}</span></div><button class="icon-btn" data-close aria-label="${isAr()?'اقفل':'Close'}">${ic('close')}</button></div>
      <div class="row between small muted"><span>${L10().qOf(nf(W.i+1),nf(qs.length))}</span><span class="live">${ic('check','s')}<span class="num">${nf(liveCount())}</span> ${L10().liveN}</span></div>
      <div class="progress"><i style="width:${(W.i+1)/qs.length*100}%"></i></div></div>
    <div class="sheet-body"><h2>${esc(lv(q.label))}</h2>${optionsHTML(q,a)}</div>
    <div class="sheet-foot"><button class="btn btn-ghost" id="wBack" ${W.i===0?'disabled':''}>${ic('back','flip')}${L10().back}</button>
      <div class="row">${last?'':`<button class="btn btn-ghost" id="wSkip">${L10().skip}</button>`}<button class="btn ${last?'btn-gold':'btn-green'} btn-l" id="${last?'wDone':'wNext'}">${last?ic('spark')+L10().results:L10().next+ic('chev','flip')}</button></div></div>
  </div></div>`;
  syncBudget();
}
function liveCount(){ const a=S.answers[S.exp]; if(!Object.keys(a).length) return visible().length; return visible().filter(L=>score(L,a).pct>=60).length; }
function syncBudget(){
  const mn=document.getElementById('bmin'), mx=document.getElementById('bmax'); if(!mn) return;
  const q=stepQs().find(q=>q.type==='range');
  const paint=(a,b)=>{ const fill=document.getElementById('bfill'), p1=(a-q.min)/(q.max-q.min)*100, p2=(b-q.min)/(q.max-q.min)*100; fill.style.insetInlineStart=p1+'%'; fill.style.width=(p2-p1)+'%'; };
  const f=()=>{ let a=+mn.value,b=+mx.value; if(a>b-q.step){ if(document.activeElement===mn){a=b-q.step;mn.value=a}else{b=a+q.step;mx.value=b} }
    S.answers[S.exp].budget=[a,b]; paint(a,b);
    mn.closest('.range').querySelector('.range-vals').innerHTML=`<span>${L10().from}: ${money(a)}</span><span>${L10().to}: ${money(b)}</span>`;
    mn.closest('.range').querySelectorAll('[data-preset]').forEach(c=>c.setAttribute('aria-pressed', c.dataset.preset===`${a}-${b}`)); };
  mn.oninput=f; mx.oninput=f; paint(+mn.value,+mx.value);
}
const closeLayer = () => { layer.innerHTML=''; };

/* ================= look page ================= */
function selFor(L){ if(!S.sel[L.id]){ S.sel[L.id]={}; } const sel=S.sel[L.id]; lookItems(L).forEach(it=>{ if(!sel[it.id]) sel[it.id]={on:!isOOS(L,it.id), qty:it.qty} }); return sel; }
function lookTotals(L){
  const sel=selFor(L); let sub=0,n=0,all=true;
  lookItems(L).forEach(it=>{ const s=sel[it.id]; if(s.on && !isOOS(L,it.id)){ sub+=P(it.id).price*s.qty; n+=s.qty } else all=false; });
  const pct=lookPctOf(L), disc= all? sub*pct/100 : 0; return {sub,n,all,disc,pct,total:sub-disc};
}
function renderLook(id){
  const L=lookById(id); if(!L){ go('gallery'); return }
  const items=lookItems(L), sel=selFor(L), tt=lookTotals(L), idx=pid=>items.findIndex(i=>i.id===pid)+1;
  const groups={}; items.forEach(it=>{ (groups[P(it.id).group]=groups[P(it.id).group]||[]).push(it) });
  const order=['furniture','lighting','textiles','decor','clothes','bags','accessories'];
  const waText=encodeURIComponent((isAr()?`أهلاً، عايز أطلب تصميم «${L.title.ar}» من تخيّل مع ابتكر:\n`:`Hi, I'd like to order the "${L.title.en}" design from Imagine with Ibtekr:\n`)+items.filter(it=>sel[it.id]?.on&&!isOOS(L,it.id)).map(it=>`- ${P(it.id).en} ×${sel[it.id].qty}`).join('\n'));
  const shareUrl=location.origin+location.pathname+'#look-'+L.id, fav=S.favs.has(L.id), ms=makersOf(L);
  const sim=S.looks.filter(x=>x.id!==L.id && x.kind===L.kind && x.status==='pub').map(x=>({x,s:(x.room&&x.room===L.room?3:0)+(x.occasion&&x.occasion===L.occasion?3:0)+(x.styles||[]).filter(v=>(L.styles||[]).includes(v)).length})).sort((a,b)=>b.s-a.s).slice(0,4).map(o=>o.x);
  app.innerHTML = protoBar('store') + siteHeader() + `
  <div class="wrap has-sticky">
    <nav class="crumbs" aria-label="breadcrumb"><a href="#gallery">${L10().home}</a>${ic('chev','flip s')}<a href="#gallery" data-exp-go="${L.kind}">${L10().imagine} · ${L.kind==='room'?L10().rooms:L10().fashion}</a>${ic('chev','flip s')}<span>${esc(lv(L.title))}</span></nav>
    <div class="look">
      <div class="stack">
        <div class="rel" id="sceneWrap">${scene(L,{hot:true})}</div>
        <div><div class="row between"><span class="lbl">${L10().inPhoto}</span>${hasImg(L)&&Object.keys(L.hotspots||{}).length?`<span class="xs muted">${ic('pin','s')} ${L10().tapDot}</span>`:''}</div>
          <div class="strip">${items.map((it,k)=>`<button data-jump="${it.id}" aria-label="${esc(pname(P(it.id)))}"><img src="${pimg(it.id)}" alt=""><span class="n num">${nf(k+1)}</span></button>`).join('')}</div></div>
        <div class="row between" style="align-items:flex-start">
          <div><span class="tag b-green">${esc(labelOf(L))}</span><h1 style="margin-top:6px">${esc(lv(L.title))}</h1></div>
          <div class="row"><button class="icon-btn" data-fav="${L.id}" aria-pressed="${fav}" aria-label="${fav?L10().savedL:L10().saveL}">${ic('heart','fillable')}</button>
            <button class="btn btn-line" id="copyLink">${ic('copy')}${L10().copy}</button>
            <a class="btn btn-line" href="https://wa.me/?text=${encodeURIComponent(lv(L.title)+' '+shareUrl)}" target="_blank" rel="noopener">${ic('share')}${L10().share}</a></div></div>
        <p class="desc">${esc(lv(L.desc))}</p>
        <p class="note">${ic('info')}<span><b>${L10().note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p>
        <p class="xs muted ltr" id="shareUrl" style="text-align:start">${shareUrl}</p>
      </div>
      <aside class="panel" aria-label="${L10().inLook(items.length)}">
        <div class="panel-h"><h2>${L10().inLook(nf(items.length))}</h2><button class="btn btn-ghost btn-s" id="selAll">${L10().selectAll}</button></div>
        ${order.filter(g=>groups[g]).map(g=>`<div class="grp"><h3>${L10().groups[g]}</h3>${groups[g].map(it=>itemRow(L,it,sel,idx(it.id))).join('')}</div>`).join('')}
        <div class="sum" id="sum">${sumHTML(L,tt,waText)}</div>
      </aside>
    </div>
    <section class="section"><div class="sec-head"><div><h2>${L10().makersT}</h2><p class="small muted">${L10().makersS}</p></div></div>
      <div class="makers">${ms.map(m=>{const its=items.filter(it=>P(it.id).maker===m);
        return `<div class="maker"><div class="row" style="flex-wrap:nowrap"><span class="av">${esc(m.trim()[0].toUpperCase())}</span><div><b class="ltr" style="display:block">${esc(m)}</b><span class="small muted">${L10().hereN(nf(its.length))}</span></div></div>
        <div class="ths">${its.slice(0,5).map(it=>`<img src="${pimg(it.id,'t')}" alt="${esc(pname(P(it.id)))}">`).join('')}</div>
        <a href="https://ibtekr.club/shop/" target="_blank" rel="noopener" class="small">${ic('store','s')} ${L10().store}</a></div>`}).join('')}</div></section>
    ${sim.length?`<section class="section"><div class="sec-head"><h2>${L10().similar}</h2></div><div class="row-scroll">${sim.map(x=>lookCard(x)).join('')}</div></section>`:''}
  </div>
  <div class="sticky-buy"><div><div class="xs muted">${L10().total}</div><b style="font-size:17px">${money(tt.total)}</b></div><button class="btn btn-gold btn-l" data-addlook ${tt.n?'':'disabled'}>${ic('cart')}${L10().addN(nf(tt.n))}</button></div>` + footer();
}
function sumHTML(L,tt,waText){
  return `<div class="ln"><span>${L10().subtotal} (<span class="num">${nf(tt.n)}</span>)</span><span>${money(tt.sub)}</span></div>
    ${!tt.pct?'':tt.all?`<div class="ln disc"><span>${ic('tag','s')} ${L10().disc(nf(tt.pct))}</span><span>− ${money(tt.disc)}</span></div>`:`<div class="hint">${ic('tag','s')} ${L10().discHint(nf(tt.pct))}</div>`}
    <div class="ln tot"><span>${L10().total}</span><span>${money(tt.total)}</span></div>
    <div class="btns"><a class="wa" href="https://wa.me/${S.settings.whatsapp}?text=${waText}" target="_blank" rel="noopener">${ic('wa')}${L10().waOrder}</a>
      <button class="btn btn-gold" data-addlook ${tt.n?'':'disabled'}>${ic('cart')}${L10().addN(nf(tt.n))}</button></div>
    <div class="hint">${ic('store','s')} ${L10().shipNote(nf(makersOf(L).length))}</div>
    <div class="hint">${L10().waNum}: <span class="ltr">+${S.settings.whatsapp}</span></div>`;
}
function itemRow(L,it,sel,n){
  const p=P(it.id), s=sel[it.id], oos=isOOS(L,it.id), alt=oos&&L.alt&&P(L.alt)?P(L.alt):null;
  return `<div class="item ${oos?'oos':''}" id="row-${it.id}">
    <label class="ckw"><input type="checkbox" class="ck" data-ck="${it.id}" ${s.on&&!oos?'checked':''} ${oos?'disabled':''} aria-label="${esc(pname(p))}"></label>
    <div class="th"><img src="${pimg(it.id)}" alt=""><span class="n num">${nf(n)}</span></div>
    <div><div class="nm"><a href="${p.url}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
      <div class="mk">${ic('store','s')} <span>${L10().by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>
      <div class="bot">${oos?`<span class="tag b-err">${L10().oos}</span>`:`<span class="pr">${money(p.price)}${p.regular?`<s>${money(p.regular)}</s>`:''}</span>`}
        <span class="row" style="gap:8px">${oos?'':`<button class="swap" data-swap="${it.id}">${ic('swap','s')}${L10().swap}</button><span class="qty" role="group" aria-label="qty"><button data-dq="${it.id}" data-d="-1" aria-label="−">${ic('minus','s')}</button><span class="num">${nf(s.qty)}</span><button data-dq="${it.id}" data-d="1" aria-label="+">${ic('plus','s')}</button></span>`}</span></div>
      ${it.was?`<div class="mk" style="color:var(--ok);margin-top:4px">${ic('check','s')} ${L10().replaced}</div>`:''}</div>
    ${alt&&S.settings.oos==='alt'?`<div class="alt"><img src="${pimg(alt.id)}" alt=""><div><b>${L10().altSug}</b>${esc(pname(alt))} · ${money(alt.price)}</div><button class="btn btn-line btn-s" data-rep="${it.id}" data-to="${alt.id}">${L10().replace}</button></div>`:''}
  </div>`;
}
function openSwap(L, pid){
  const cur=P(pid), alts=Object.values(S.data.products).filter(p=>p.cat===cur.cat && p.id!==pid).slice(0,8);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swt">
    <div class="sheet-head"><div class="row between"><div><h2 id="swt" style="font-size:18px;font-weight:800">${L10().swapTitle}</h2><p class="small muted">${L10().swapSub} · ${esc(lv(S.data.cats[cur.cat]))}</p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div></div>
    <div class="sheet-body"><div class="alts">
      <button aria-pressed="true" disabled><img src="${pimg(pid)}" alt=""><span><b style="font-size:14px">${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span></span><span class="tag b-green">${L10().current}</span></button>
      ${alts.map(a=>{const d=a.price-cur.price; return `<button data-pickalt="${a.id}" data-from="${pid}"><img src="${pimg(a.id,'t')}" alt=""><span><b style="font-size:14px">${esc(pname(a))}</b><span class="mk ltr">${esc(a.maker)}</span><span style="font-weight:800">${money(a.price)}</span></span><span class="diff ${d>0?'up':'down'} num">${d>0?'+':'−'}${nf(Math.abs(d))}</span></button>`}).join('')}
    </div><p class="xs muted">${isAr()?'الصورة الحالية هتفضل زي ما هي لحد ما تتولد نسخة بالقطعة الجديدة.':'The current image stays until a version with the new piece is generated.'}</p></div></div></div>`;
  layer.dataset.look=L.id;
}
function showPop(btn){
  document.querySelectorAll('.pop').forEach(p=>p.remove()); document.querySelectorAll('.dot.on').forEach(d=>d.classList.remove('on'));
  const L=lookById(route().slice(5)), pid=+btn.dataset.dot, p=P(pid), sel=selFor(L), x=+btn.dataset.x, y=+btn.dataset.y;
  btn.classList.add('on');
  const el=document.createElement('div'); el.className='pop'; el.setAttribute('role','dialog');
  el.style.left = `clamp(8px, calc(${x}% - 120px), calc(100% - 248px))`; el.style[y>55?'bottom':'top'] = y>55?`calc(${100-y}% + 22px)`:`calc(${y}% + 22px)`;
  el.innerHTML=`<div class="top"><img src="${pimg(pid)}" alt=""><div><b>${esc(pname(p))}</b><span class="mk ltr">${esc(p.maker)}</span><div style="font-weight:800">${money(p.price)}</div></div></div>
    <div class="row"><label class="switch small"><input type="checkbox" data-ck="${pid}" ${sel[pid]?.on?'checked':''}> ${L10().inSel}</label><a class="small" href="${p.url}" target="_blank" rel="noopener" style="margin-inline-start:auto">${L10().viewP}</a></div>`;
  if(innerWidth<640){ btn.classList.remove('on'); layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(pname(p))}"><div class="sheet-body pop" style="position:static;width:auto;box-shadow:none">${el.innerHTML}<button class="btn btn-line" data-close>${isAr()?'تمام':'Done'}</button></div></div></div>`; return }
  document.querySelector('#sceneWrap .scene').appendChild(el);
}

/* ================= product page ================= */
function renderProduct(){
  const cands=[181877,173671,170390,165226,142050,133025,179214,170396];
  if(!S.pdp) S.pdp=cands[0];
  const p=P(S.pdp), inL=S.looks.filter(L=>L.status==='pub'&&lookItems(L).some(i=>i.id===p.id)), base=inL[0];
  const same=base?S.looks.filter(L=>L.status==='pub'&&!inL.includes(L)&&L.kind===base.kind&&(L.room?L.room===base.room:(L.styles||[]).some(s=>(base.styles||[]).includes(s)))).slice(0,3):[];
  app.innerHTML = protoBar('product') + siteHeader() + `<div class="wrap">
    <nav class="crumbs"><a href="#gallery">${L10().home}</a>${ic('chev','flip s')}<span>${L10().groups[p.group]}</span>${ic('chev','flip s')}<span>${esc(pname(p))}</span></nav>
    <div class="pdp"><div class="img"><img src="${pimg(p.id,'l')}" alt="${esc(pname(p))}"></div>
      <div class="stack" style="align-content:start"><h1>${esc(pname(p))}</h1><div class="mk">${ic('store','s')} <span>${L10().by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>
        <div style="font-size:24px;font-weight:800">${money(p.price)} ${p.regular?`<s class="small muted" style="font-weight:500">${money(p.regular)}</s>`:''}</div>
        <span class="tag b-ok" style="justify-self:start">${ic('check','s')}${L10().inStock}</span>
        <div class="row"><span class="qty"><button aria-label="−">${ic('minus','s')}</button><span class="num">${nf(1)}</span><button aria-label="+">${ic('plus','s')}</button></span><button class="btn btn-gold btn-l" data-add1="${p.id}">${ic('cart')}${L10().addOne}</button></div>
        <div style="margin-top:10px"><div class="lbl" style="margin-bottom:6px">${L10().try}</div><div class="picker">${cands.map(c=>`<button data-pdp="${c}" aria-pressed="${c===S.pdp}" aria-label="${esc(pname(P(c)))}"><img src="${pimg(c)}" alt=""></button>`).join('')}</div></div></div></div>
    <section class="inlook"><div class="sec-head"><div><span class="eyebrow">${MOTIF} ${esc(lv(S.settings.name))}</span><h2 style="margin-top:4px">${L10().inLookT}</h2><p class="small muted">${L10().inLookS}</p></div></div>
      <div class="row-scroll">${[...inL,...same].map(L=>inLookCard(L,inL.includes(L))).join('')}</div></section></div>` + footer();
}
function inLookCard(L,has){
  const t=lookTotal(L), d=t*lookPctOf(L)/100;
  return `<article class="card"><div class="media">${scene(L)}</div><div class="body">
    <span class="tag ${has?'b-ok':''}" style="justify-self:start">${has?ic('check','s')+L10().isIn:L10().sameT}</span>
    <h3><a href="#look-${L.id}" style="position:relative;z-index:2">${esc(lv(L.title))}</a></h3>
    <div class="price-row"><span><span class="lbl">${L10().lookPrice}</span><br><span class="p">${money(t-d)}</span>${d?` <s>${money(t)}</s>`:''}</span></div>
    <div class="row" style="position:relative;z-index:2"><a class="btn btn-line" href="#look-${L.id}">${L10().view}</a><button class="btn btn-gold" data-buylook="${L.id}">${ic('cart')}${L10().buyLook}</button></div></div></article>`;
}

/* ================= cart ================= */
function addToCart(items, lookId){ items.forEach(({id,qty})=>{ const ex=S.cart.find(c=>c.id===id&&c.look===lookId); if(ex) ex.qty+=qty; else S.cart.push({id,qty,look:lookId||null}) }); persist(); }
// the cart's one discount (decision 16): the site's checkout takes one coupon (individual use), so the first group that earns one —
// a whole look at its tier, or «صمّم أوضتك»'s room (group «room:<m²>») at the lower of its area's and pieces' tier — else a single
// piece from a look at the fixed % (S.settings.single; none = 0). buy.js asks the same for the coupon.
const ROOM_KEY = /^room:(\d+(?:\.\d+)?)$/;
function cartDiscount(){
  const by={}; S.cart.forEach(c=>{ if(P(c.id) && c.look)(by[c.look]=by[c.look]||[]).push(c) });
  for(const [lid,cs] of Object.entries(by)){
    const m=ROOM_KEY.exec(lid);
    if(m){ const items=cs.map(c=>({id:c.id,qty:Math.min(9,c.qty)})), pc=window.IBImagineDiscount?IBImagineDiscount.roomPct(+m[1],{items},S.settings.discount,S.settings.tiers):0;
      if(pc>0 && items.length>=2) return {kind:'room', area:+m[1], items, pct:pc, disc:items.reduce((s,it)=>s+P(it.id).price*it.qty,0)*pc/100}; continue; }
    const L=lookById(lid); if(!L) continue; const need=lookItems(L).filter(it=>!isOOS(L,it.id)).map(it=>it.id), have=cs.map(c=>c.id);
    const pc=lookPctOf(L); if(!pc||need.length<2||!need.every(id=>have.includes(id))) continue;
    const qOf=id=>(lookItems(L).find(it=>it.id===id)||{}).qty||1;
    return {kind:'look', look:L, pct:pc, disc:cs.reduce((s,c)=>s+P(c.id).price*Math.min(c.qty,qOf(c.id)),0)*pc/100};
  }
  const one=Number(S.settings.single)||0;
  if(one>0){ const inLooks=new Set(S.looks.filter(l=>l.status==='pub').flatMap(l=>l.items.map(it=>it.id)));
    const c=S.cart.filter(c=>P(c.id)&&inLooks.has(c.id)).sort((a,b)=>P(b.id).price-P(a.id).price)[0];
    if(c) return {kind:'single', id:c.id, pct:one, disc:P(c.id).price*one/100}; }
  return null;
}
function cartTotals(){
  let sub=0; S.cart.forEach(c=>{ if(P(c.id)) sub+=P(c.id).price*c.qty; });
  const d=cartDiscount(), disc=d?d.disc:0; return {sub,disc,pct:d?d.pct:0,kind:d?d.kind:null,total:sub-disc};
}
function renderCart(){
  const t=cartTotals(), items=S.cart.filter(c=>P(c.id));
  layer.innerHTML=`<div class="scrim" data-close-scrim style="place-items:stretch"></div><aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="ct">
   <div class="hd"><h2 id="ct" style="font-size:18px;font-weight:800">${L10().cart} <span class="muted num">(${nf(items.reduce((s,c)=>s+c.qty,0))})</span></h2><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div>
   <div class="bd">${items.length?items.map(c=>{const p=P(c.id),L=c.look&&lookById(c.look),i=S.cart.indexOf(c);return `<div class="ci"><img src="${pimg(c.id)}" alt=""><div><div class="nm">${esc(pname(p))}</div><div class="xs muted">${L?`${ic('spark','s')} ${esc(lv(L.title))} · `:ROOM_KEY.test(c.look||'')?`${ic('room','s')} ${isAr()?'أوضتك':'Your room'} ${nf(+ROOM_KEY.exec(c.look)[1])} ${isAr()?'م²':'m²'} · `:''}<span class="num">×${nf(c.qty)}</span></div><div class="small" style="font-weight:800">${money(p.price*c.qty)}</div></div><button class="btn btn-ghost btn-s" data-rm="${i}">${L10().remove}</button></div>`}).join(''):`<div class="empty">${ic('cart')}<b>${L10().cartEmpty}</b><p class="small">${L10().cartEmptyS}</p></div>`}</div>
   ${items.length?`<div class="ft"><div class="ln row between"><span>${L10().subtotal}</span><span>${money(t.sub)}</span></div>${t.disc?`<div class="row between" style="color:var(--ok);font-weight:700"><span>${t.kind==='single'?(isAr()?`خصم القطعة ${nf(t.pct)}٪`:`Piece discount ${nf(t.pct)}%`):L10().disc(nf(t.pct))}</span><span>− ${money(t.disc)}</span></div>`:''}<div class="row between" style="font-size:18px;font-weight:800"><span>${L10().total}</span><span>${money(t.total)}</span></div><button class="btn btn-gold btn-l" id="checkout">${L10().checkout}</button></div>`:''}
  </aside>`;
}
let toastT; function toast(msg){ const el=document.getElementById('toast'); clearTimeout(toastT); el.textContent=msg; el.hidden=false; toastT=setTimeout(()=>el.hidden=true,2800); }

/* ================= render ================= */
function render(){
  if(!S.data) return; applyLang();
  const r=route(); document.title = lv(S.settings.name);
  if(r.startsWith('look-')) return renderLook(r.slice(5));
  if(r==='saved') return renderSaved();
  if(r==='product') return renderProduct();
  if(r.startsWith('admin')) return go('gallery');
  renderGallery();
}
window.addEventListener('hashchange',()=>{ closeLayer(); render(); window.scrollTo(0,0); IBImagineBoot.route(); });

/* ================= events ================= */
function readImage(file, cb){
  const fr=new FileReader(); fr.onload=()=>{ const im=new Image(); im.onload=()=>{ const max=1500, k=Math.min(1,max/Math.max(im.width,im.height)); const c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k); c.getContext('2d').drawImage(im,0,0,c.width,c.height); cb(c.toDataURL('image/jpeg',.82)); }; im.src=fr.result; }; fr.readAsDataURL(file);
}
document.addEventListener('click', e=>{
  if(!e.target.closest('.menu,[data-menu]')) document.querySelectorAll('.menu').forEach(m=>m.remove());
  if(!e.target.closest('.pop,.dot')){ document.querySelectorAll('.pop').forEach(p=>p.remove()); document.querySelectorAll('.dot.on').forEach(d=>d.classList.remove('on')); }
  if(e.target.matches('[data-close-scrim]')){ closeLayer(); return }
  const t=e.target.closest('button,a'); if(!t) return; const d=t.dataset;
  if(t.id==='langBtn'){ S.lang=isAr()?'en':'ar'; persist(); render(); return }
  if(d.go){ go(d.go); return }
  if('nop' in d){ e.preventDefault(); return }
  if('close' in d){ closeLayer(); return }
  if(d.exp){ S.exp=d.exp; S.filter='all'; S.who='all'; render(); return }
  if(d.expGo){ S.exp=d.expGo; S.filter='all'; }
  if(d.filter){ S.filter=d.filter; render(); return }
  if(d.who){ S.who=d.who; render(); return }
  if('wizard' in d){ W.i=0; renderWizard(); return }
  if(d.wwho){ S.answers[S.exp].who=d.wwho; renderWizard(); return }
  if(d.preset){ const a=S.answers[S.exp]; if(d.preset==='any') delete a.budget; else a.budget=d.preset.split('-').map(Number); renderWizard(); return }
  if(d.q && t.closest('.sheet')){ const a=S.answers[S.exp];
    if(d.multi){ a[d.q]=a[d.q]||[]; const i=a[d.q].indexOf(d.v); i>=0?a[d.q].splice(i,1):a[d.q].push(d.v); if(!a[d.q].length) delete a[d.q]; }
    else { if(a[d.q]===d.v) delete a[d.q]; else a[d.q]=d.v; }
    renderWizard(); return }
  if(t.id==='wNext'||t.id==='wSkip'){ W.i++; renderWizard(); return }
  if(t.id==='wBack'){ W.i--; renderWizard(); return }
  if(t.id==='wDone'){ computeResults(); closeLayer(); S.sort='best'; if(route()!=='gallery') go('gallery'); else render(); setTimeout(()=>document.getElementById('picks')?.scrollIntoView({behavior:'smooth',block:'start'}),60); return }
  if(t.id==='resetAns'){ S.answers[S.exp]={}; S.results[S.exp]=null; render(); return }
  if(t.id==='clearF'){ S.filter='all'; S.who='all'; S.q=''; render(); return }
  if(d.fav){ e.preventDefault(); S.favs.has(d.fav)?S.favs.delete(d.fav):S.favs.add(d.fav); persist(); toast(S.favs.has(d.fav)?L10().savedL:L10().unsaved); render(); return }
  if(t.id==='cartBtn'){ renderCart(); return }
  if(d.rm!==undefined){ S.cart.splice(+d.rm,1); persist(); render(); renderCart(); return }
  if(t.id==='checkout'){ toast(L10().checkoutT); return }
  // look page
  if(route().startsWith('look-')){
    const L=lookById(route().slice(5)), sel=selFor(L);
    if(d.dot){ showPop(t); return }
    if(d.jump){ const row=document.getElementById('row-'+d.jump); row?.scrollIntoView({behavior:'smooth',block:'center'}); row?.classList.add('lit'); setTimeout(()=>row?.classList.remove('lit'),1600); return }
    if(t.id==='selAll'){ lookItems(L).forEach(it=>{ if(!isOOS(L,it.id)) sel[it.id].on=true }); render(); return }
    if(d.dq){ const s=sel[d.dq]; s.qty=Math.max(1,s.qty+ +d.d); render(); return }
    if(d.swap){ openSwap(L,+d.swap); return }
    if(d.rep){ S.replaced[L.id]={...(S.replaced[L.id]||{}),[+d.rep]:+d.to}; persist(); toast(L10().replaced); render(); return }
    if(d.pickalt){ const from=+d.from, orig=(lookItems(L).find(i=>i.id===from)||{}).was||from; S.replaced[L.id]={...(S.replaced[L.id]||{}),[orig]:+d.pickalt}; persist(); closeLayer(); toast(L10().replaced); render(); return }
    if('addlook' in d){ const its=lookItems(L).filter(it=>sel[it.id]?.on&&!isOOS(L,it.id)).map(it=>({id:it.id,qty:sel[it.id].qty})); addToCart(its,L.id); toast(L10().added(nf(its.reduce((s,i)=>s+i.qty,0)))); render(); return }
    if(t.id==='copyLink'){ const u=document.getElementById('shareUrl').textContent; try{ navigator.clipboard.writeText(u).then(()=>toast(L10().copied),()=>selectText('shareUrl')) }catch(_){ selectText('shareUrl') } return }
  }
  if(d.pdp){ S.pdp=+d.pdp; render(); return }
  if(d.add1){ addToCart([{id:+d.add1,qty:1}],null); toast(L10().addedOne); render(); return }
  if(d.buylook){ const L=lookById(d.buylook), its=lookItems(L).filter(it=>!isOOS(L,it.id)).map(it=>({id:it.id,qty:it.qty})); addToCart(its,L.id); toast(L10().added(nf(its.reduce((s,i)=>s+i.qty,0)))); render(); return }
});
document.addEventListener('keydown', e=>{ if(e.key==='Escape'){ if(layer.innerHTML) closeLayer(); document.querySelectorAll('.pop,.menu').forEach(p=>p.remove()); } });
document.addEventListener('input', e=>{
  const t=e.target;
  if(t.id==='q'){ S.q=t.value; const pos=t.selectionStart; renderGallery(); const q=document.getElementById('q'); q.focus(); try{q.setSelectionRange(pos,pos)}catch(_){} }
});
document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset;
  if(d.ck){ const L=lookById(route().slice(5)); selFor(L)[d.ck].on=t.checked; const keepPop=!!t.closest('.pop'); render(); if(keepPop){} return }
  if(t.id==='sortSel'){ S.sort=t.value; render(); return }
});
function selectText(id){ const el=document.getElementById(id), r=document.createRange(); r.selectNodeContents(el); const s=getSelection(); s.removeAllRanges(); s.addRange(r); toast(isAr()?'الرابط متحدد، انسخه':'Link selected, copy it'); }



/* ================== STUDIO MODULE ================== */
Object.assign(T.ar,{
  furnTab:'الأثاث', fashionSoon:'الفاشون', soonTag:'قريبًا',
  heroTitle2:'فرّش أوضتك على مقاسها', heroLead2:'اختار نوع الغرفة ومقاسها وستايلك، ونطلّعلك أوضة كاملة من قطع صنّاع ابتكر متنسقة مع بعض وعلى قد المساحة. أو ارفع صورة أوضتك وشوف أي قطعة جواها قبل ما تشتري.',
  ctaRoom:'فرّش غرفة كاملة', ctaPiece:'قطعة لأوضة عندي',
  how2:[['الغرفة والمقاس','نوع الغرفة ومقاسها أو صورتها'],['الستايل والألوان','والميزانية اللي تناسبك'],['أوضتك جاهزة','قطع على المقاس واشتريها كلها بخصم']],
  inspo:'إلهام: تصميمات جاهزة', inspoS:'تصميمات عملها فريق ابتكر. افتحها واشتريها زي ما هي.',
  fsTitle:'الفاشون جاي قريب', fsLead:'هتقدر تجرّب لوكات هاند ميد كاملة على شكل قريب منك قبل ما تشتري.',
  fsSteps:['تختار شكل افتراضي: الطول والعرض والوزن ولون البشرة والشعر','أو ترفع صورتك الحقيقية وهي اللي تتستخدم في الموكاب','تختار الستايل: فورمال أو سيمي فورمال أو كاجوال','ونطلّعلك اللوك المناسب لمقاساتك وتشتريه كله'],
  notify:'بلّغني أول ما يتوفر', notified:'هنبلّغك أول ما الفاشون يتوفر',
  stSteps:{room:'الغرفة',path:'نوع التصميم',details:'المقاسات والصورة',style:'الستايل',palette:'الألوان',budget:'الميزانية',spot:'صورة ومكان القطعة',cat:'القسم',product:'المنتج'},
  qRoom:'أنهي غرفة؟', qPath:'عايز تعمل إيه؟', pRoom:'فرّش الغرفة كاملة', pRoomS:'لحد ١٠ قطع متنسقة من عفش وسجاد وكوشنز وإضاءة وديكور، كلها على مقاس أوضتك.', pPiece:'قطعة لغرفة موجودة', pPieceS:'ارفع صورة أوضتك، حدد المكان، واختار قطعة وشوفها جوه أوضتك.',
  qDetails:'مقاسات الأوضة', presets:{s:'صغيرة',m:'متوسطة',l:'كبيرة'}, lenL:'الطول (متر)', widL:'العرض (متر)', areaL:'المساحة', sizeCls:{S:'أوضة صغيرة',M:'أوضة متوسطة',L:'أوضة كبيرة'}, piecesUp:n=>`لحد ${n} قطع`,
  photoT:'صورة أوضتك (اختياري)', photoS:'ارفع صورة للأوضة زي ما هي، وهنحط القطع جواها. لو ما رفعتش صورة هنعملك أوضة افتراضية بالمقاسات دي.', photoBtn:'ارفع صورة', photoPriv:'الصورة بتستخدم للتصميم بس، ومش بتتحفظ على السيرفر.', virtualRoom:'أوضة افتراضية', yourRoom:'صورة أوضتك',
  qStyle:'إيه الستايل اللي بتحبه؟', qPalette:'اختار ألوانك', paletteS:s=>`ألوان بتمشي مع ستايل ${s}`, productColors:'ألوان القطع',
  qBudget:'ميزانيتك قد إيه؟', budgetS:(n,a)=>`الرينج ده محسوب من أسعار ${n} منتج يناسبوا اختياراتك ومساحة أوضتك (${a}).`, budgetSP:n=>`الرينج ده محسوب من أسعار ${n} منتج في القسم اللي اخترته.`, avgB:'متوسط ميزانيتك', bTiers:['اقتصادي','متوسط','فاخر'], minL:'الحد الأدنى', maxL:'الحد الأقصى',
  qSpot:'صورة الأوضة ومكان القطعة', spotS:'ارفع صورة أوضتك (أو استخدم الأوضة الافتراضية)، ودوس على المكان اللي عايز القطعة تتحط فيه.', tapHere:'دوس على المكان', spotSet:'تمام، القطعة هتتحط هنا',
  qCat:'بتدوّر على إيه؟', allIn:'كل اللي في القسم ده', chooseThis:'اختار القسم ده', items:n=>`${n} منتج`,
  qProduct:'اختار المنتج', productS:n=>`${n} منتج في حدود ميزانيتك`, noProd:'مفيش منتجات في الميزانية دي. وسّع الميزانية أو اختار قسم تاني.',
  next:'التالي', back:'رجوع', design:'صمّم أوضتي', merge:'ادمج مع الغرفة', need:'اختار عشان تكمّل',
  genT:'بنجهّز أوضتك', genSteps:['بنقيس المساحة','بنختار القطع على المقاس','بننسّق الخامات والألوان','بنجهّز الصورة'], genPiece:['بنجهّز صورة أوضتك','بنقيس مكان القطعة','بندمج المنتج مع الأوضة'],
  resTitle:(r,s)=>`${r} · ${s}`, approx:'معاينة تقريبية لتوزيع القطع · الصورة الواقعية هتتولد بالذكاء الاصطناعي', approxA:'معاينة تقريبية لتوزيع القطع', approxB:'الصورة الواقعية هتتولد بالذكاء الاصطناعي', approxP:'معاينة تقريبية · الدمج الواقعي بيتعمل بالذكاء الاصطناعي على صورة أوضتك',
  why:'ليه القطع دي لايقة على بعض', whyStyle:(n,t,s)=>`${n} من ${t} قطع ستايل ${s}`, whyMat:m=>`العفش كله خامة ${m}`, whyPal:c=>`ألوان الباليتة: ${c}`, whyMaker:(n,m)=>`${n} قطع من نفس الصانع ${m}`, whyFit:'كل القطع على مقاس أوضتك',
  secs:{furniture:'عفش',rugs:'سجاد',cushions:'كوشنز',lighting:'إضاءة',decor:'ديكور'}, sizeL:'المقاس', fits:'على المقاس', noSize:'مقاس غير محدد',
  another:'تشكيلة تانية', editSel:'عدّل الاختيارات', newDesign:'تصميم جديد', tryOther:'جرّب منتج تاني', moveSpot:'غيّر المكان', inBudget:'في ميزانيتك', overBudget:'أعلى من ميزانيتك',
  mats:{rattan:'خيزران وبامبو',fiber:'مكرمية وخيوط',wood:'خشب',metal:'معدن',mixed:'متنوع'},
  aRules:'المقاسات والميزانية', aPal:'باليتات الألوان', rulesS:'القواعد اللي محرك التصميم بيختار بيها القطع على مقاس الأوضة.', smallMax:'الأوضة الصغيرة لحد (م²)', medMax:'المتوسطة لحد (م²)', clear:'مسافة حرة حوالين القطعة الأساسية (سم)', maxPct:'أقصى نسبة للعفش من مساحة الأرض (٪)', chF:'معامل قطر النجفة (سم لكل متر من الطول+العرض)',
  perSec:'عدد القطع في كل قسم', cls:'المقاس', noSizeT:'منتجات من غير مقاس', noSizeS:n=>`${n} منتج مش عليهم خانة Size في ووكومرس، فمش بيدخلوا في الاختيار التلقائي للعفش والسجاد. كمّل مقاساتهم من ووكومرس.`,
  palS:'كل ستايل ليه باليتات ألوان. ألوان المنتجات (من خانة Color في ووكومرس) هي اللي بتتطابق مع الباليتة.', addPal:'ضيف باليتة', palName:'اسم الباليتة', tags:'ألوان المنتجات', fashionSt:'حالة الفاشون', fsSoonO:'قريبًا (يظهر للعميل كـ«قريبًا»)', fsHideO:'مخفي تمامًا', roleT:'الدور في الأوضة', catsT:'الأقسام في الموقع', addCat:'ضيف قسم'
});
Object.assign(T.en,{
  furnTab:'Furniture', fashionSoon:'Fashion', soonTag:'Soon',
  heroTitle2:'Furnish your room to its real size', heroLead2:'Pick the room type, its size and your style, and we’ll build a complete room from Ibtekr makers’ pieces that match each other and fit the space. Or upload a photo of your room and see any piece inside it before you buy.',
  ctaRoom:'Furnish a whole room', ctaPiece:'A piece for my room',
  how2:[['Room & size','Room type, size or a photo'],['Style & colours','And a budget that suits you'],['Your room is ready','Pieces that fit, bought together at a discount']],
  inspo:'Inspiration: ready-made designs', inspoS:'Designs by the Ibtekr team. Open one and buy it as it is.',
  fsTitle:'Fashion is coming soon', fsLead:'You’ll be able to try complete handmade looks on a figure close to yours before you buy.',
  fsSteps:['Choose a virtual figure: height, width, weight, skin tone and hair','Or upload your real photo to use in the mock-up','Pick a style: formal, semi-formal or casual','Get the look that fits your measurements and buy it all'],
  notify:'Notify me when it’s ready', notified:'We’ll let you know as soon as fashion is live',
  stSteps:{room:'Room',path:'Design type',details:'Size & photo',style:'Style',palette:'Colours',budget:'Budget',spot:'Photo & spot',cat:'Category',product:'Product'},
  qRoom:'Which room?', qPath:'What would you like to do?', pRoom:'Furnish the whole room', pRoomS:'Up to 10 matching pieces of furniture, rugs, cushions, lighting and decor, all sized for your room.', pPiece:'A piece for an existing room', pPieceS:'Upload a photo of your room, mark the spot, pick a piece and see it inside your room.',
  qDetails:'Room size', presets:{s:'Small',m:'Medium',l:'Large'}, lenL:'Length (m)', widL:'Width (m)', areaL:'Area', sizeCls:{S:'Small room',M:'Medium room',L:'Large room'}, piecesUp:n=>`Up to ${n} pieces`,
  photoT:'Photo of your room (optional)', photoS:'Upload a photo of the room as it is and we’ll place the pieces in it. Without a photo we’ll make a virtual room with these measurements.', photoBtn:'Upload a photo', photoPriv:'Your photo is used for the design only and isn’t stored on the server.', virtualRoom:'Virtual room', yourRoom:'Your room photo',
  qStyle:'Which style do you love?', qPalette:'Choose your colours', paletteS:s=>`Colours that go with ${s}`, productColors:'Product colours',
  qBudget:'What’s your budget?', budgetS:(n,a)=>`This range comes from the prices of ${n} products that fit your choices and room size (${a}).`, budgetSP:n=>`This range comes from the prices of ${n} products in the category you chose.`, avgB:'Your average budget', bTiers:['Value','Mid','Premium'], minL:'Minimum', maxL:'Maximum',
  qSpot:'Room photo and spot', spotS:'Upload a photo of your room (or use the virtual room) and tap where you want the piece.', tapHere:'Tap the spot', spotSet:'Got it, the piece goes here',
  qCat:'What are you looking for?', allIn:'Everything in this category', chooseThis:'Choose this category', items:n=>`${n} products`,
  qProduct:'Choose the product', productS:n=>`${n} products within your budget`, noProd:'No products in this budget. Widen the budget or choose another category.',
  next:'Next', back:'Back', design:'Design my room', merge:'Place it in my room', need:'Choose to continue',
  genT:'Preparing your room', genSteps:['Measuring the space','Choosing pieces that fit','Matching materials and colours','Preparing the image'], genPiece:['Preparing your room photo','Measuring the spot','Placing the product in the room'],
  resTitle:(r,s)=>`${r} · ${s}`, approx:'Approximate layout preview · the realistic image is AI-generated', approxA:'Approximate layout preview', approxB:'the realistic image is AI-generated', approxP:'Approximate preview · the realistic blend is AI-generated on your room photo',
  why:'Why these pieces go together', whyStyle:(n,t,s)=>`${n} of ${t} pieces are ${s}`, whyMat:m=>`All furniture in ${m}`, whyPal:c=>`Palette colours: ${c}`, whyMaker:(n,m)=>`${n} pieces from the same maker, ${m}`, whyFit:'Every piece fits your room',
  secs:{furniture:'Furniture',rugs:'Rugs',cushions:'Cushions',lighting:'Lighting',decor:'Decor'}, sizeL:'Size', fits:'Fits', noSize:'Size not listed',
  another:'Another set', editSel:'Edit choices', newDesign:'New design', tryOther:'Try another product', moveSpot:'Change the spot', inBudget:'Within budget', overBudget:'Over budget',
  mats:{rattan:'rattan & bamboo',fiber:'macrame & fibre',wood:'wood',metal:'metal',mixed:'mixed'},
  aRules:'Sizes & budget', aPal:'Colour palettes', rulesS:'The rules the design engine uses to pick pieces that fit the room.', smallMax:'Small room up to (m²)', medMax:'Medium room up to (m²)', clear:'Free space around the main piece (cm)', maxPct:'Max furniture share of floor area (%)', chF:'Chandelier diameter factor (cm per metre of length+width)',
  perSec:'Pieces per section', cls:'Size', noSizeT:'Products without a size', noSizeS:n=>`${n} products have no Size attribute in WooCommerce, so they aren’t picked automatically for furniture and rugs. Add their sizes in WooCommerce.`,
  palS:'Each style has its own colour palettes. Product colours (from the WooCommerce Color attribute) are matched against the palette.', addPal:'Add palette', palName:'Palette name', tags:'Product colours', fashionSt:'Fashion status', fsSoonO:'Coming soon (shown as “Soon”)', fsHideO:'Hidden', roleT:'Role in the room', catsT:'Site categories', addCat:'Add category'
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
  {v:'boho',ar:'بوهيمي',en:'Boho',img:133025},{v:'natural',ar:'طبيعي / بامبو',en:'Natural / bamboo',img:170390},{v:'modern',ar:'حديث',en:'Modern',img:165226},{v:'minimal',ar:'بسيط',en:'Minimal',img:160272},
  {v:'rustic',ar:'ريفي',en:'Rustic',img:179213},{v:'heritage',ar:'مصري تراثي',en:'Egyptian heritage',img:143715},{v:'classic',ar:'كلاسيكي',en:'Classic',img:170396}];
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
S.st = ST0(); S.fashionMode='soon';
function stState(){ return S.st }
const studioSteps = () => S.st.path==='piece' ? ['room','path','spot','cat','budget','product'] : ['room','path','details','style','palette','budget'];
const rules = () => S.rules || (S.rules = clone(RULES0));
const roles = () => S.roles || (S.roles = clone(ROLES0));
const pals = () => S.pals || (S.pals = clone(PAL0));
const areaOf = st => Math.round(st.L*st.W*10)/10;
const sizeCls = st => { const a=areaOf(st), r=rules(); return a<=r.smallMax?'S':a<=r.medMax?'M':'L'; };
const node = id => S.data.tree[id];
function underNode(c, anc){ while(c && node(c)){ if(c==anc) return true; c=node(c).parent; } return false; }
const dimTxt = p => { const d=p.dims; if(!d) return ''; if(d.diam) return `${d.h?nf(d.h)+' × ':''}Ø ${nf(d.diam)} ${isAr()?'سم':'cm'}`; return [d.w,d.d,d.h].filter(Boolean).map(nf).join(' × ')+` ${isAr()?'سم':'cm'}`; };
let thumbsP=null;
function ensureThumbs(){ if(thumbsP) return thumbsP; thumbsP=IBImagineBoot.shelf(S).then(()=>{ const r=route(); if(r.startsWith('studio')) render(); }); return thumbsP; }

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
  return Object.values(S.data.products).filter(p=>p.cat && role.cats.some(c=>underNode(p.cat,c)) && !used.has(p.id) && !(ex&&ex.test(p.en)) && !(indoor&&role.sec==='furniture'&&/outdoor/i.test(p.en)))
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
  const ps=Object.values(S.data.products).filter(p=>p.cat && underNode(p.cat,st.node)).map(p=>p.price).sort((a,b)=>a-b);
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
  const wall=pal.sw[0], acc=pal.sw[1];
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
function zoneFor(it, idx){ return ZONES[it.k] || ZONES.main; }
function roomCanvas(st, picks, {num=true, anim=false}={}){
  const base = st.photo ? `<img class="base" src="${st.photo}" alt="${L10().yourRoom}">` : virtualRoom(st);
  let f=0, c=0, d=0, l=0; const tiles=picks.filter(x=>x.on).map((x,i)=>{
    let z; if(x.main) z=ZONES.main; else if(x.sec==='furniture') z=[ZONES.f1,ZONES.f2,ZONES.f3][f++]||ZONES.f3; else if(x.sec==='rugs') z=ZONES.rugs; else if(x.sec==='cushions') z=[ZONES.c0,ZONES.c1][c++]||ZONES.c0; else if(x.sec==='lighting') z=x.ceil?ZONES.ceil:ZONES.lamp; else z=[ZONES.d0,ZONES.d1][d++]||ZONES.d1;
    const n=picks.indexOf(x)+1;
    return `<span class="tile ${x.sec==='rugs'?'wide':''} ${x.ceil?'round':''} ${anim?'in':''}" style="left:${z[0]}%;top:${z[1]}%;width:${z[2]}%;animation-delay:${i*90}ms"><img src="${pimg(x.id)}" alt="${esc(pname(P(x.id)))}">${num?`<span class="n num">${nf(n)}</span>`:''}</span>`; }).join('');
  return `<div class="canvas">${base}${tiles}<span class="cap">${ic('spark','s')}<span>${L10().approxA}<span class="more"> · ${L10().approxB}</span></span></span></div>`;
}
function pieceCanvas(st, {tap=false, pid=null, anim=false}={}){
  const base = st.photo ? `<img class="base" src="${st.photo}" alt="${L10().yourRoom}">` : virtualRoom(Object.assign({},st,{style:st.style||'natural',palette:st.palette||'n1'}));
  const sp=st.spot; const tile = pid&&sp ? `<span class="tile ${anim?'in':''}" style="left:${sp.x}%;top:${sp.y}%;width:24%"><img src="${pimg(pid)}" alt="${esc(pname(P(pid)))}"></span>` : '';
  return `<div class="canvas ${tap?'tap':''}" ${tap?'id="spotCanvas"':''}>${base}${!pid&&sp?`<span class="spot" style="left:${sp.x}%;top:${sp.y}%"></span>`:''}${tile}${tap?`<span class="cap">${ic('pin','s')}${sp?L10().spotSet:L10().tapHere}</span>`:pid?`<span class="cap">${ic('spark','s')}${L10().approxP}</span>`:''}</div>`;
}

/* ---- studio pages ---- */
function stepper(){
  const steps=studioSteps(), st=S.st;
  return `<div class="stepper" role="list">${steps.map((k,i)=>`<button role="listitem" data-stgo="${i}" class="${i<st.i?'done':i===st.i?'cur':''}" ${i>st.i?'disabled':''}><span class="n num">${i<st.i?ic('check','s'):nf(i+1)}</span>${L10().stSteps[k]}</button>`).join('')}</div>`;
}
function canNext(){ const st=S.st, k=studioSteps()[st.i];
  return k==='room'?!!st.room : k==='path'?!!st.path : k==='details'?(st.L>=1.5&&st.W>=1.5) : k==='style'?!!st.style : k==='palette'?!!st.palette : k==='spot'?!!st.spot : k==='cat'?!!st.node : k==='budget'?true : k==='product'?!!st.pid : false; }
function stepBody(){
  const st=S.st, k=studioSteps()[st.i], t=L10();
  if(k==='room') return `<h1>${t.qRoom}</h1><div class="opts">${Object.entries(t.roomOpts).map(([v,l])=>`<button class="opt" data-st-room="${v}" aria-pressed="${st.room===v}"><img src="${pimg(S.Q.room[0].opts.find(o=>o.v===v)?.img||173671)}" alt=""><span>${l}</span></button>`).join('')}</div>`;
  if(k==='path') return `<h1>${t.qPath}</h1><div class="paths">
    <button class="path" data-st-path="room" aria-pressed="${st.path==='room'}"><span class="ico">${ic('room')}</span><b>${t.pRoom}</b><span class="small muted">${t.pRoomS}</span></button>
    <button class="path" data-st-path="piece" aria-pressed="${st.path==='piece'}"><span class="ico">${ic('pin')}</span><b>${t.pPiece}</b><span class="small muted">${t.pPieceS}</span></button></div>`;
  if(k==='details'){ const cls=sizeCls(st), cnt=Object.values(rules().counts[cls]).reduce((a,b)=>a+b,0);
    return `<h1>${t.qDetails}</h1>
    <div class="row">${[['s',3,3],['m',4,4],['l',5,6]].map(([k2,a,b])=>`<button class="chip" data-st-preset="${a}x${b}" aria-pressed="${st.L===a&&st.W===b}">${t.presets[k2]} · <span class="num">${nf(a)}×${nf(b)}</span></button>`).join('')}</div>
    <div class="dims"><div class="field"><label for="stL">${t.lenL}</label><input class="inp ltr" id="stL" type="number" min="1.5" max="15" step="0.1" value="${st.L}"></div>
      <div class="field"><label for="stW">${t.widL}</label><input class="inp ltr" id="stW" type="number" min="1.5" max="15" step="0.1" value="${st.W}"></div>
      <div class="area" id="areaBox"><span class="xs muted">${t.areaL}</span><br><b class="num">${nf(areaOf(st))}</b> ${isAr()?'م²':'m²'} · <span class="small">${t.sizeCls[cls]} · ${t.piecesUp(nf(Math.min(10,cnt)))}</span></div></div>
    <div class="stack"><b>${t.photoT}</b><span class="small muted">${t.photoS}</span>
      ${st.photo?`<div class="drop has"><img src="${st.photo}" alt="${t.yourRoom}"><button class="icon-btn rm" id="stRmPhoto" aria-label="${t.remove}">${ic('trash','s')}</button></div>`
        :`<label class="drop">${ic('upload')}<b>${t.photoBtn}</b><span class="xs muted">${t.photoPriv}</span><input type="file" accept="image/*" id="stPhoto" hidden></label>`}</div>`; }
  if(k==='style') return `<h1>${t.qStyle}</h1><div class="styles">${STYLES.map(s=>`<button class="sty" data-st-style="${s.v}" aria-pressed="${st.style===s.v}"><img src="${pimg(s.img)}" alt=""><div><b>${esc(lv(s))}</b><span>${esc(lv(PROFILE[s.v]||{}))}</span></div></button>`).join('')}</div>`;
  if(k==='palette'){ const sty=STYLES.find(s=>s.v===st.style); return `<h1>${t.qPalette}</h1><p class="muted">${t.paletteS(esc(lv(sty)))}</p>
    <div class="pals">${(pals()[st.style]||[]).map(p=>`<button class="pal" data-st-pal="${p.id}" aria-pressed="${st.palette===p.id}"><span class="bars">${p.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span><div><b>${esc(lv(p))}</b><span>${t.productColors}: ${p.tags.slice(0,4).map(colorName).join('، ')}</span></div></button>`).join('')}</div>
    <div style="max-width:420px">${virtualRoom(Object.assign({},st,{L:st.L,W:st.W})).replace('class="base"','style="width:100%;border-radius:8px;display:block"')}</div>`; }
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
  if(k==='cat'){ const cur=st.node?node(st.node):null; const kids=cur?cur.kids:S.data.roots; const trail=[]; let c=st.node; while(c&&node(c)){ trail.unshift(c); c=node(c).parent; }
    return `<h1>${t.qCat}</h1><div class="tree-crumbs"><button data-st-node="0">${t.all}</button>${trail.map(id=>`${ic('chev','flip s')}<button data-st-node="${id}">${esc(lv(node(id)))}</button>`).join('')}</div>
    ${cur&&cur.kids.length?`<div class="callout green">${ic('check')}<span>${t.allIn}: <b>${esc(lv(cur))}</b> · ${t.items(nf(cur.n))}</span></div>`:''}
    ${kids.length?`<div class="nodes">${kids.filter(id=>node(id)&&node(id).n).map(id=>{const nd=node(id), sample=Object.values(S.data.products).find(p=>p.cat&&underNode(p.cat,id)); return `<button class="node" data-st-node="${id}" aria-pressed="${st.node===id}"><img src="${sample?pimg(sample.id):''}" alt="" loading="lazy"><div><b>${esc(lv(nd))}</b><i class="num">${nf(nd.n)}</i></div></button>`}).join('')}</div>`:`<div class="callout green">${ic('check')}<span><b>${esc(lv(cur))}</b> · ${t.items(nf(cur.n))}</span></div>`}`; }
  if(k==='product'){ const [a,b]=st.budget||[0,1e9], mid=(a+b)/2; const list=Object.values(S.data.products).filter(p=>p.cat&&underNode(p.cat,st.node)&&p.price>=a&&p.price<=b).sort((x,y)=>Math.abs(x.price-mid)-Math.abs(y.price-mid));
    return `<h1>${t.qProduct}</h1><p class="muted">${t.productS(nf(list.length))}</p>${list.length?`<div class="ptiles">${list.slice(0,60).map(p=>`<button class="ptile" data-st-pid="${p.id}" aria-pressed="${st.pid===p.id}"><img src="${pimg(p.id)}" alt="" loading="lazy"><div><b>${esc(pname(p))}</b><span class="xs muted ltr">${esc(p.maker)}</span>${p.dims?`<span class="size-t">${dimTxt(p)}</span>`:''}<span class="small" style="font-weight:800">${money(p.price)}</span></div></button>`).join('')}</div>`:`<div class="empty box">${ic('search')}<p>${t.noProd}</p></div>`}`; }
  return '';
}
function renderStudio(){
  ensureThumbs();
  const st=S.st, steps=studioSteps(), last=st.i===steps.length-1, t=L10();
  app.innerHTML = protoBar('store') + siteHeader() + `<div class="wrap"><div class="studio">${stepper()}<section class="st-card">${stepBody()}</section></div></div>
   <div class="st-foot"><div class="wrap"><button class="btn btn-ghost" id="stBack" ${st.i===0?'disabled':''}>${ic('back','flip')}${t.back}</button>
   <span class="xs muted">${canNext()?'':t.need}</span>
   <button class="btn ${last?'btn-gold':'btn-green'} btn-l" id="stNext" ${canNext()?'':'disabled'}>${last?ic('spark')+(st.path==='piece'?t.merge:t.design):t.next+ic('chev','flip')}</button></div></div>`;
  syncStudioBudget();
  const cur=document.querySelector('.stepper .cur'); if(cur){ try{ cur.scrollIntoView({inline:'center',block:'nearest'}); }catch(_){} window.scrollTo(0,0); }
}
function syncStudioBudget(){
  const mn=document.getElementById('sbmin'), mx=document.getElementById('sbmax'); if(!mn) return;
  const lo=+mn.min, hi=+mn.max, stp=+mn.step;
  const paint=()=>{ let a=+mn.value,b=+mx.value; if(a>b-stp){ if(document.activeElement===mn){a=b-stp;mn.value=a}else{b=a+stp;mx.value=b} } S.st.budget=[a,b];
    const f=document.getElementById('bfill2'), p1=(a-lo)/(hi-lo)*100, p2=(b-lo)/(hi-lo)*100; f.style.insetInlineStart=p1+'%'; f.style.width=(p2-p1)+'%';
    document.getElementById('bLo').innerHTML=`${L10().minL}: ${money(a)}`; document.getElementById('bHi').innerHTML=`${L10().maxL}: ${money(b)}`; document.getElementById('bMid').innerHTML=money((a+b)/2); };
  mn.oninput=paint; mx.oninput=paint; paint();
}
function runGenOverlay(steps, done){
  let i=0; const draw=()=>{ layer.innerHTML=`<div class="gen-ov" role="status"><div class="box">${MOTIF.replace('class="mark"','class="mark" style="width:40px;height:40px;margin-inline:auto"')}<h2 style="font-size:20px">${L10().genT}</h2>
    <div class="steps-l" style="text-align:start">${steps.map((s,k)=>`<div class="${k<i?'ok':k===i?'on':''}">${ic(k<i?'check':'spark','s')}${s}</div>`).join('')}</div><div class="progress"><i style="width:${i/steps.length*100}%"></i></div></div></div>`; };
  draw(); const tm=setInterval(()=>{ i++; draw(); if(i>=steps.length){ clearInterval(tm); setTimeout(()=>{ layer.innerHTML=''; done(); },250); } }, 420);
}
function resTotals(picks){ let sub=0,n=0,all=true; picks.forEach(x=>{ if(x.on){ sub+=P(x.id).price*x.qty; n+=x.qty } else all=false; }); const items=picks.filter(x=>x.on).map(x=>({id:x.id,qty:x.qty})), pct=window.IBImagineDiscount?IBImagineDiscount.roomPct(areaOf(S.st),{items},S.settings.discount,S.settings.tiers):0, disc=sub*pct/100; return {sub,n,all,disc,pct,total:sub-disc}; } // the room's tier: the lower of its area's and its pieces' (decision 16)
function whyChips(st, picks){
  const t=L10(), on=picks.filter(x=>x.on), out=[]; if(!on.length) return '';
  const styN=on.filter(x=>P(x.id).styles?.includes(st.style)).length; if(styN) out.push(t.whyStyle(nf(styN),nf(on.length),esc(lv(STYLES.find(s=>s.v===st.style)))));
  const fm=[...new Set(on.filter(x=>x.sec==='furniture').map(x=>P(x.id).mat))]; if(fm.length===1&&fm[0]!=='mixed') out.push(t.whyMat(t.mats[fm[0]]));
  const pal=(pals()[st.style]||[]).find(p=>p.id===st.palette); if(pal){ const cs=[...new Set(on.flatMap(x=>P(x.id).colors||[]).filter(c=>pal.tags.includes(c)))].slice(0,3); if(cs.length) out.push(t.whyPal(cs.map(colorName).join('، '))); }
  const mk={}; on.forEach(x=>mk[P(x.id).maker]=(mk[P(x.id).maker]||0)+1); const top=Object.entries(mk).sort((a,b)=>b[1]-a[1])[0]; if(top&&top[1]>1) out.push(t.whyMaker(nf(top[1]),`<span class="ltr">${esc(top[0])}</span>`));
  if(on.every(x=>P(x.id).dims)) out.push(t.whyFit);
  return `<div class="chips-why">${out.map(x=>`<span class="tag b-ok">${ic('check','s')}${x}</span>`).join('')}</div>`;
}
function renderStudioRoom(){
  ensureThumbs(); const st=S.st, t=L10(); if(!st.picks){ go('studio'); return; }
  const picks=st.picks, tt=resTotals(picks), [bmin,bmax]=st.budget||[0,0];
  const sty=STYLES.find(s=>s.v===st.style), pal=(pals()[st.style]||[]).find(p=>p.id===st.palette);
  const order=['furniture','rugs','cushions','lighting','decor'];
  const waText=encodeURIComponent((isAr()?`أهلاً، عايز أطلب تصميم ${t.roomOpts[st.room]} (${st.L}×${st.W} م) من تخيّل مع ابتكر:\n`:`Hi, I'd like to order this ${T.en.roomOpts[st.room]} (${st.L}×${st.W} m) from Imagine with Ibtekr:\n`)+picks.filter(x=>x.on).map(x=>`- ${P(x.id).en} ×${x.qty}`).join('\n'));
  app.innerHTML = protoBar('store') + siteHeader() + `<div class="wrap has-sticky">
   <nav class="crumbs"><a href="#gallery">${t.home}</a>${ic('chev','flip s')}<a href="#studio">${t.imagine}</a>${ic('chev','flip s')}<span>${t.roomOpts[st.room]}</span></nav>
   <div class="look"><div class="stack">
     ${roomCanvas(st,picks,{anim:st.anim})}
     <div class="row between" style="align-items:flex-start"><div><div class="row" style="gap:6px"><span class="tag b-green">${t.roomOpts[st.room]}</span><span class="tag num">${nf(st.L)}×${nf(st.W)} ${isAr()?'م':'m'} · ${nf(areaOf(st))} ${isAr()?'م²':'m²'}</span><span class="tag">${esc(lv(sty))}</span>${pal?`<span class="tag"><span class="sw" style="width:14px;height:14px">${pal.sw.map(c=>`<i style="background:${c}"></i>`).join('')}</span>${esc(lv(pal))}</span>`:''}</div>
       <h1 style="margin-top:8px">${t.resTitle(t.roomOpts[st.room],esc(lv(sty)))}</h1></div>
       <div class="row"><button class="btn btn-line" id="stAnother">${ic('refresh')}${t.another}</button><button class="btn btn-ghost" id="stEdit">${ic('edit')}${t.editSel}</button></div></div>
     <div class="box"><div class="h2">${ic('spark','s')}${t.why}</div>${whyChips(st,picks)}</div>
     <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p>
   </div>
   <aside class="panel"><div class="panel-h"><h2>${t.inLook(nf(picks.length))}</h2><span class="tag ${tt.sub<=bmax?'b-ok':'b-warn'}">${tt.sub<=bmax?t.inBudget:t.overBudget}</span></div>
     ${order.filter(sc=>picks.some(x=>x.sec===sc)).map(sc=>`<div class="grp"><h3>${t.secs[sc]}</h3>${picks.map((x,i)=>x.sec===sc?resRow(x,i):'').join('')}</div>`).join('')}
     <div class="sum"><div class="ln"><span>${t.subtotal} (<span class="num">${nf(tt.n)}</span>)</span><span>${money(tt.sub)}</span></div>
       ${tt.pct?`<div class="ln disc"><span>${ic('tag','s')} ${t.disc(nf(tt.pct))}</span><span>− ${money(tt.disc)}</span></div>`:''}
       <div class="ln tot"><span>${t.total}</span><span>${money(tt.total)}</span></div>
       <div class="hint">${ic('wallet','s')} ${t.avgB}: ${money((bmin+bmax)/2)} (${money(bmin)} – ${money(bmax)})</div>
       <div class="btns"><a class="wa" href="https://wa.me/${S.settings.whatsapp}?text=${waText}" target="_blank" rel="noopener">${ic('wa')}${t.waOrder}</a><button class="btn btn-gold" data-st-add ${tt.n?'':'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button></div>
       <div class="hint">${ic('store','s')} ${t.shipNote(nf(new Set(picks.filter(x=>x.on).map(x=>P(x.id).maker)).size))}</div></div>
   </aside></div></div>
   <div class="sticky-buy"><div><div class="xs muted">${t.total}</div><b style="font-size:17px">${money(tt.total)}</b></div><button class="btn btn-gold btn-l" data-st-add ${tt.n?'':'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button></div>` + footer();
  st.anim=false;
}
function resRow(x,i){
  const p=P(x.id), t=L10();
  return `<div class="item" id="srow-${i}"><label class="ckw"><input type="checkbox" class="ck" data-st-ck="${i}" ${x.on?'checked':''} aria-label="${esc(pname(p))}"></label>
   <div class="th"><img src="${pimg(x.id)}" alt=""><span class="n num">${nf(i+1)}</span></div>
   <div><div class="nm"><a href="${p.url}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
    <div class="mk">${ic('store','s')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>
    <div class="row" style="gap:6px;margin-top:2px">${p.dims?`<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span><span class="fit">${ic('check','s')}${t.fits}</span>`:`<span class="fit no">${t.noSize}</span>`}</div>
    <div class="bot"><span class="pr">${money(p.price)}${x.qty>1?` <span class="xs muted num">×${nf(x.qty)}</span>`:''}</span><button class="swap" data-st-swap="${i}">${ic('swap','s')}${t.swap}</button></div></div></div>`;
}
function openStSwap(i){
  const st=S.st, x=st.picks[i], cur=P(x.id), t=L10();
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sst"><div class="sheet-head"><div class="row between"><div><h2 id="sst" style="font-size:18px;font-weight:800">${t.swapTitle}</h2><p class="small muted">${isAr()?'بدائل بتناسب مقاس أوضتك وستايلك':'Alternatives that fit your room and style'}</p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div></div>
   <div class="sheet-body"><div class="alts">${x.alts.map(id=>{const a=P(id), d=a.price-cur.price; const isCur=id===x.id; return `<button ${isCur?'aria-pressed="true" disabled':`data-st-alt="${i}:${id}"`}><img src="${pimg(id)}" alt=""><span><b style="font-size:14px">${esc(pname(a))}</b><span class="mk ltr">${esc(a.maker)}</span>${a.dims?`<span class="size-t">${dimTxt(a)}</span>`:''}<span style="font-weight:800">${money(a.price)}</span></span>${isCur?`<span class="tag b-green">${t.current}</span>`:`<span class="diff ${d>0?'up':'down'} num">${d>0?'+':'−'}${nf(Math.abs(d))}</span>`}</button>`}).join('')}</div></div></div></div>`;
}
function renderStudioPiece(){
  ensureThumbs(); const st=S.st, t=L10(); if(!st.pid){ go('studio'); return; } const p=P(st.pid);
  const others=Object.values(S.data.products).filter(q=>q.cat&&underNode(q.cat,st.node)&&q.id!==p.id&&q.price>=(st.budget?.[0]||0)&&q.price<=(st.budget?.[1]||1e9)).slice(0,8);
  app.innerHTML = protoBar('store') + siteHeader() + `<div class="wrap has-sticky"><nav class="crumbs"><a href="#gallery">${t.home}</a>${ic('chev','flip s')}<a href="#studio">${t.imagine}</a>${ic('chev','flip s')}<span>${esc(pname(p))}</span></nav>
   <div class="look"><div class="stack">${pieceCanvas(st,{pid:p.id,anim:st.anim})}
     <div class="row"><button class="btn btn-line" id="stMove">${ic('pin')}${t.moveSpot}</button><button class="btn btn-line" id="stOther">${ic('swap')}${t.tryOther}</button><button class="btn btn-ghost" id="stNew">${ic('plus')}${t.newDesign}</button></div>
     <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p></div>
    <aside class="panel"><div class="panel-h"><h2>${esc(pname(p))}</h2></div><div class="grp" style="padding-bottom:12px"><div class="stack" style="gap:8px;padding-top:10px">
      <div class="pdp" style="grid-template-columns:96px 1fr;gap:12px;padding:0"><div class="img" style="aspect-ratio:1"><img src="${pimg(p.id)}" alt=""></div><div class="stack" style="gap:4px"><div class="mk">${ic('store','s')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>${p.dims?`<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span>`:''}<b style="font-size:20px">${money(p.price)}</b></div></div>
      <button class="btn btn-gold btn-l" data-add1="${p.id}">${ic('cart')}${t.addOne}</button><a class="wa" href="https://wa.me/${S.settings.whatsapp}?text=${encodeURIComponent(p.en+' '+p.url)}" target="_blank" rel="noopener">${ic('wa')}${t.waOrder}</a><a class="small" href="${p.url}" target="_blank" rel="noopener">${t.viewP}</a></div></div>
     ${others.length?`<div class="grp" style="padding-bottom:14px"><h3>${t.tryOther}</h3><div class="strip">${others.map(q=>`<button data-st-try="${q.id}" aria-label="${esc(pname(q))}"><img src="${pimg(q.id)}" alt=""></button>`).join('')}</div></div>`:''}</aside></div></div>
   <div class="sticky-buy"><div><div class="xs muted">${esc(pname(p))}</div><b style="font-size:17px">${money(p.price)}</b></div><button class="btn btn-gold btn-l" data-add1="${p.id}">${ic('cart')}${t.addOne}</button></div>` + footer();
  st.anim=false;
}

/* ---- storefront overrides ---- */
const renderGallery0 = renderGallery;
renderGallery = function(){
  const t=L10(), isF=S.exp==='fashion';
  if(!isF){ S.exp='room'; }
  const heroL=lookById('r-living-boho')||S.looks.find(l=>l.kind==='room'), hp=heroL?P(heroOf(heroL)):null;
  const list=isF?[]:filtered();
  app.innerHTML = protoBar('store') + siteHeader() + `
  <section class="hero"><div class="wrap"><div>
    <span class="eyebrow">${MOTIF} ${t.newOn}</span>
    <h1>${esc(lv(S.settings.name))}<em>${t.heroTitle2}</em></h1><p class="lead">${t.heroLead2}</p>
    <div class="exp-tabs" role="tablist"><button role="tab" aria-selected="${!isF}" data-exp="room">${ic('room')}${t.furnTab}</button>${S.settings.fashion!=='hidden'?`<button role="tab" aria-selected="${isF}" data-exp="fashion">${ic('bag')}${t.fashionSoon} <span class="tag b-gold" style="font-size:10px">${t.soonTag}</span></button>`:''}</div>
    ${isF?'':`<div class="row"><button class="btn btn-gold btn-l" data-st-start="room">${ic('room')}${t.ctaRoom}</button><button class="btn btn-line btn-l" data-st-start="piece">${ic('pin')}${t.ctaPiece}</button></div>`}
   </div>
   ${hp?`<div class="hero-art" aria-hidden="true"><div class="main"><img src="${heroL.image||pimg(hp.id,'l')}" alt=""></div><div class="pop"><img src="${pimg(hp.id)}" alt=""><div><b style="font-size:13px;display:block;line-height:1.4">${esc(pname(hp))}</b>${hp.dims?`<span class="xs muted num">${dimTxt(hp)}</span>`:''}<div style="font-weight:800;font-size:14px">${money(hp.price)}</div></div></div></div>`:''}
  </div></section>
  ${isF?`<section class="wrap section"><div class="box soonpanel"><div class="stack"><span class="tag b-gold" style="justify-self:start">${t.soonTag}</span><h2 style="font-size:26px;font-weight:800">${t.fsTitle}</h2><p class="lead">${t.fsLead}</p>
     <ol>${t.fsSteps.map(s=>`<li>${s}</li>`).join('')}</ol><button class="btn btn-gold" id="notifyMe" style="justify-self:start">${ic('info')}${t.notify}</button></div>
     <div class="scene"><img src="${pimg(164778,'l')}" alt=""><span class="badge-p">${t.soonTag}</span></div></div></section>`:`
  <section class="wrap" style="padding-top:20px"><div class="how">${t.how2.map((h,i)=>`<div><span class="n num">${nf(i+1)}</span><span><b>${h[0]}</b><span class="small muted">${h[1]}</span></span></div>`).join('')}</div></section>
  <section class="wrap section"><div class="sec-head"><div><h2>${t.inspo}</h2><p class="small muted">${t.inspoS}</p></div></div>${rail()}
    <div class="toolbar"><b class="num">${t.designs(nf(list.length))}</b><label class="row" style="gap:6px"><span class="small muted">${ic('sort','s')} ${t.sort}</span><select class="inp-s" id="sortSel">${Object.entries(t.sorts).map(([k,v])=>`<option value="${k}" ${S.sort===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
    ${list.length?`<div class="grid">${list.map(L=>lookCard(L)).join('')}</div>`:`<div class="empty box">${ic('search')}<b>${t.noResults}</b><button class="btn btn-line" id="clearF">${t.clear}</button></div>`}</section>`}` + footer();
};
renderProduct = (function(){ const orig=renderProduct; return function(){ const ids=[...new Set(S.looks.flatMap(l=>l.items.map(i=>i.id)))].filter(id=>P(id)); if(!S.pdp||!P(S.pdp)) S.pdp=ids[0]; if(!S.pdp) return go('gallery'); const html=orig; html(); }; })();

openSwap = function(L, pid){
  const cur=P(pid), t=L10(), alts=Object.values(S.data.products).filter(p=>p.cat&&p.cat===cur.cat&&p.id!==pid).slice(0,8);
  layer.innerHTML=`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="swt"><div class="sheet-head"><div class="row between"><div><h2 id="swt" style="font-size:18px;font-weight:800">${t.swapTitle}</h2><p class="small muted">${t.swapSub}${cur.cat?' · '+esc(lv(node(cur.cat))):''}</p></div><button class="icon-btn" data-close aria-label="close">${ic('close')}</button></div></div>
   <div class="sheet-body"><div class="alts"><button aria-pressed="true" disabled><img src="${pimg(pid)}" alt=""><span><b style="font-size:14px">${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span></span><span class="tag b-green">${t.current}</span></button>
   ${alts.map(a=>{const d=a.price-cur.price; return `<button data-pickalt="${a.id}" data-from="${pid}"><img src="${pimg(a.id)}" alt=""><span><b style="font-size:14px">${esc(pname(a))}</b><span class="mk ltr">${esc(a.maker)}</span>${a.dims?`<span class="size-t">${dimTxt(a)}</span>`:''}<span style="font-weight:800">${money(a.price)}</span></span><span class="diff ${d>0?'up':'down'} num">${d>0?'+':'−'}${nf(Math.abs(d))}</span></button>`}).join('')}</div></div></div></div>`;
};

/* ---- routing ---- */
const render0 = render;
render = function(){
  if(!S.data) return; applyLang(); const r=route();
  if(r==='studio'){ document.title=lv(S.settings.name); return renderStudio(); }
  if(r==='studio-room'){ document.title=lv(S.settings.name); return renderStudioRoom(); }
  if(r==='studio-piece'){ document.title=lv(S.settings.name); return renderStudioPiece(); }
  return render0();
};

/* ---- events ---- */
document.addEventListener('click', e=>{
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
  if(d.stgo!==undefined){ if(+d.stgo<st.i){ st.i=+d.stgo; renderStudio(); } return; }
  if(t.id==='stBack'){ st.i=Math.max(0,st.i-1); renderStudio(); window.scrollTo(0,0); return; }
  if(t.id==='stRmPhoto'){ st.photo=null; renderStudio(); return; }
  if(t.id==='stNext'){ const steps=studioSteps(); if(!canNext()) return;
    if(st.i<steps.length-1){ st.i++; renderStudio(); window.scrollTo(0,0); return; }
    if(st.path==='piece'){ runGenOverlay(L10().genPiece, ()=>{ st.anim=true; go('studio-piece'); }); }
    else { st.seed=0; st.prev=[]; st.picks=designRoom(st); runGenOverlay(L10().genSteps, ()=>{ st.anim=true; go('studio-room'); }); }
    return; }
  if(t.id==='stAnother'){ st.seed=(st.seed||0)+1; st.prev=[...(st.prev||[]),...st.picks.map(x=>x.id)].slice(-40); st.picks=designRoom(st); st.anim=true; renderStudioRoom(); return; }
  if(t.id==='stEdit'){ st.i=studioSteps().indexOf('style'); go('studio'); return; }
  if(t.id==='stMove'){ st.i=studioSteps().indexOf('spot'); go('studio'); return; }
  if(t.id==='stOther'){ st.i=studioSteps().indexOf('product'); go('studio'); return; }
  if(t.id==='stNew'){ S.st=ST0(); go('studio'); return; }
  if(d.stTry){ st.pid=+d.stTry; st.anim=true; renderStudioPiece(); return; }
  if(d.stSwap!==undefined){ openStSwap(+d.stSwap); return; }
  if(d.stAlt){ const [i,id]=d.stAlt.split(':').map(Number); st.picks[i].id=id; closeLayer(); toast(L10().replaced); renderStudioRoom(); return; }
  if('stAdd' in d){ const its=st.picks.filter(x=>x.on).map(x=>({id:x.id,qty:x.qty})); addToCart(its,'room:'+areaOf(st)); toast(L10().added(nf(its.reduce((a,b)=>a+b.qty,0)))); renderStudioRoom(); return; }
  if(t.id==='notifyMe'){ toast(L10().notified); return; }
}, true);
document.addEventListener('change', e=>{
  const t=e.target, d=t.dataset, st=S.st;
  if(t.id==='stL'||t.id==='stW'){ const v=Math.max(1.5,Math.min(15,+t.value||0)); if(t.id==='stL') st.L=v; else st.W=v; st.budget=null; renderStudio(); return; }
  if(t.id==='stPhoto'&&t.files[0]){ readImage(t.files[0], url=>{ st.photo=url; renderStudio(); }); return; }
  if(d.stCk!==undefined){ st.picks[+d.stCk].on=t.checked; renderStudioRoom(); return; }
}, true);
/* ---- floor plan to scale ---- */
Object.assign(T.ar,{chkOut:n=>`القطعة ${n} خارجة برّه الأوضة`, chkOver:(a,b)=>`القطعة ${a} راكبة على القطعة ${b}`, chkDoor:n=>`القطعة ${n} سادّة فتحة الباب`, chkOk:'كل القطع جوه الأوضة، ومفيش قطعتين راكبين على بعض، والباب فاضي.', dragHint:'اسحب أي قطعة عشان تحرّكها، ودوس عليها عشان تختارها وتلفّها', selN:n=>`القطعة ${n}`, rotate:'لفّ ٩٠°', resetOne:'رجّعها لمكانها', resetAll:'رجّع التوزيع المقترح', viewPrev:'المعاينة', viewPlan:'المخطط بالمقاسات', planNote:'رسم من فوق بمقياس حقيقي: كل قطعة بمقاسها ومكانها المقترح في الأوضة.', door:'باب', noDims:n=>`${n} قطع مش ظاهرة في المخطط لأن مقاسها مش متسجّل`, footT:'مساحة العفش من الأرض', footS:(a,b)=>`العفش واخد ${a}٪ من الأرض، والحد المريح ${b}٪`, footOk:'فيه مساحة حركة مريحة', footHigh:'الأوضة هتبقى مزحومة شوية',
  saveD2:'احفظ التصميم', savedD2:'اتحفظ التصميم في المحفوظات', shareD:'شارك', myDesigns:'تصميماتي', openD:'افتح', noMy:'لسه ما حفظتش تصميمات من الاستوديو.'});
Object.assign(T.en,{chkOut:n=>`Piece ${n} is outside the room`, chkOver:(a,b)=>`Piece ${a} overlaps piece ${b}`, chkDoor:n=>`Piece ${n} blocks the door`, chkOk:'Every piece is inside the room, nothing overlaps and the door is clear.', dragHint:'Drag any piece to move it; tap it to select and rotate', selN:n=>`Piece ${n}`, rotate:'Rotate 90°', resetOne:'Put it back', resetAll:'Restore suggested layout', viewPrev:'Preview', viewPlan:'Floor plan to scale', planNote:'Top-down drawing to real scale: every piece at its size and suggested spot in the room.', door:'Door', noDims:n=>`${n} pieces aren’t on the plan because their size isn’t listed`, footT:'Furniture share of the floor', footS:(a,b)=>`Furniture covers ${a}% of the floor; the comfortable limit is ${b}%`, footOk:'Comfortable room to move', footHigh:'The room will feel a little crowded',
  saveD2:'Save design', savedD2:'Design saved to your saved list', shareD:'Share', myDesigns:'My designs', openD:'Open', noMy:'No designs saved from the studio yet.'});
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
function refreshPlan(){ const b=document.getElementById('planBox'); if(b) b.outerHTML=planView(S.st,S.st.picks); }
function svgPt(svg,e){ const p=svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
let PD=null;
document.addEventListener('pointerdown', e=>{ const g=e.target.closest('#planSvg .pl'); if(!g) return; const svg=g.ownerSVGElement, pt=svgPt(svg,e); PD={g,key:g.dataset.pk,svg,x0:pt.x,y0:pt.y,dx:0,dy:0,moved:false}; try{ g.setPointerCapture(e.pointerId) }catch(_){ } g.style.cursor='grabbing'; e.preventDefault(); });
document.addEventListener('pointermove', e=>{ if(!PD) return; const pt=svgPt(PD.svg,e); PD.dx=pt.x-PD.x0; PD.dy=pt.y-PD.y0; if(Math.abs(PD.dx)+Math.abs(PD.dy)>4) PD.moved=true; if(PD.moved) PD.g.setAttribute('transform',`translate(${PD.dx} ${PD.dy})`); });
document.addEventListener('pointerup', e=>{ if(!PD) return; const d=PD; PD=null; const st=S.st;
  if(d.moved){ const it=(S._plan?.items||[]).find(r=>r.key===d.key); if(it){ st.layout=Object.assign({},st.layout); st.layout[d.key]=Object.assign({},st.layout[d.key]||{}, {x:Math.round(it.x+d.dx), y:Math.round(it.y+d.dy)}); } }
  st.planSel=d.key; refreshPlan(); });
document.addEventListener('pointercancel', ()=>{ if(PD){ PD=null; refreshPlan(); } });
document.addEventListener('click', e=>{ const t=e.target.closest('button'); if(!t) return; const d=t.dataset, st=S.st;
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
/* saved studio designs (per-viewer convenience) */
const MYKEY='imagine-my-designs';
function myDesigns(){ try{ return JSON.parse(localStorage.getItem(MYKEY)||'[]') }catch(_){ return [] } }
function saveMy(list){ try{ localStorage.setItem(MYKEY, JSON.stringify(list)) }catch(_){ } }
const renderStudioRoom0 = renderStudioRoom;
renderStudioRoom = function(){
  const st=S.st; const anim=st.anim; renderStudioRoom0(); if(!st.picks) return; const t=L10();
  const cv=document.querySelector('.look .stack .canvas'); if(!cv) return;
  const tabs=document.createElement('div'); tabs.className='seg'; tabs.style.justifySelf='start';
  tabs.innerHTML=`<button data-sview="prev" aria-pressed="${st.view!=='plan'}">${ic('image','s')}${t.viewPrev}</button><button data-sview="plan" aria-pressed="${st.view==='plan'}">${ic('grid','s')}${t.viewPlan}</button>`;
  cv.parentNode.insertBefore(tabs, cv);
  if(st.view==='plan'){ const w=document.createElement('div'); w.innerHTML=planView(st,st.picks); cv.replaceWith(w.firstElementChild); }
  else cv.querySelectorAll('.tile').forEach((el,k)=>{ const n=el.querySelector('.n'); if(n){ el.dataset.sjump=+n.textContent.replace(/[٠-٩]/g,c=>'٠١٢٣٤٥٦٧٨٩'.indexOf(c))-1; el.style.cursor='pointer'; } });
  const why=document.querySelector('.look .stack .box'); if(why){ const f=document.createElement('div'); f.innerHTML=footMeter(st,st.picks); why.after(f.firstElementChild); }
  const acts=document.querySelector('#stAnother')?.parentNode; if(acts){ acts.insertAdjacentHTML('beforeend',`<button class="btn btn-line" id="stSave">${ic('heart','s')}${t.saveD2}</button><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${t.roomOpts[st.room]} ${st.L}×${st.W} · ${lv(STYLES.find(s=>s.v===st.style))}\n`+st.picks.filter(x=>x.on).map(x=>`- ${pname(P(x.id))}: ${P(x.id).url}`).join('\n'))}">${ic('share','s')}${t.shareD}</a>`); }
};
const renderSaved0 = renderSaved;
renderSaved = function(){
  renderSaved0(); const t=L10(), list=myDesigns(); const host=document.querySelector('.wrap.section'); if(!host) return;
  const sec=document.createElement('section'); sec.className='section';
  sec.innerHTML=`<div class="sec-head"><h2>${t.myDesigns} <span class="muted num small">(${nf(list.length)})</span></h2></div>${list.length?`<div class="grid">${list.map((d,i)=>`<article class="card"><div class="media">${roomCanvas(d.st,d.picks,{num:false})}</div><div class="body"><div class="row" style="gap:6px"><span class="tag b-green">${t.roomOpts[d.st.room]}</span><span class="tag num">${nf(d.st.L)}×${nf(d.st.W)}</span></div><h3 style="position:static">${t.resTitle(t.roomOpts[d.st.room],esc(lv(STYLES.find(s=>s.v===d.st.style)||{})))}</h3><div class="row"><button class="btn btn-gold" data-myopen="${i}">${t.openD}</button><button class="btn btn-ghost" data-mydel="${i}">${ic('trash','s')}${t.remove}</button></div></div></article>`).join('')}</div>`:`<div class="empty box">${ic('room')}<p class="small">${t.noMy}</p><button class="btn btn-gold" data-st-start="room">${t.ctaRoom}</button></div>`}`;
  host.prepend(sec);
};
document.addEventListener('click', e=>{
  const t=e.target.closest('button,a,[data-sjump]'); if(!t) return; const d=t.dataset, st=S.st;
  if(d.sview){ st.view=d.sview; renderStudioRoom(); return; }
  if(d.sjump!==undefined){ const row=document.getElementById('srow-'+d.sjump); row?.scrollIntoView({behavior:'smooth',block:'center'}); row?.classList.add('lit'); setTimeout(()=>row?.classList.remove('lit'),1600); return; }
  if(t.id==='stSave'){ const list=myDesigns(); const snap=JSON.parse(JSON.stringify(st)); snap.photo=null; snap.anim=false; list.unshift({st:snap,picks:st.picks,at:Date.now()}); saveMy(list.slice(0,12)); toast(L10().savedD2); return; }
  if(d.myopen!==undefined){ const it=myDesigns()[+d.myopen]; if(!it) return; S.st=Object.assign(ST0(),it.st,{picks:it.picks,anim:true}); go('studio-room'); return; }
  if(d.mydel!==undefined){ const list=myDesigns(); list.splice(+d.mydel,1); saveMy(list); renderSaved(); return; }
}, true);

/* ================= boot (the server — boot.js) ================= */
IBImagineBoot.start(S, { render: () => render(), persistKey: KEY, Q0, DEF_SETTINGS, app }).catch((e) => { console.error('imagine', e); app.innerHTML = '<div class="wrap section"><div class="empty box"><b>تعذّر تحميل البيانات</b><p>اعمل رفريش للصفحة.</p></div></div>'; });
