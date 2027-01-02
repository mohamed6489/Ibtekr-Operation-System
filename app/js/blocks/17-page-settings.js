
/* Settings «الإعدادات» — the v6 prototype's block 20 (7 Nov) on IBSettings (phase 11, docs/superpowers/plans/2026-11-07-phase-11-settings.md
   decision 26): the v6 shapes and sections as they are, hydrated from the settings rows and persisted back through the adapter (the
   bridge at the end of this block redefines the functions that talk to the server). Switches auto-save with toast; forms use the
   Save bar; leaving with unsaved changes asks first. */
(function () {
  'use strict';
  const U = window.IBUI, O = window.IbtekrOps, K = window.IBKit;
  const { h, Icon, Button, IconButton } = U; const S = K.store;
  const SG = () => !!(window.IBSettings && window.IBSettings.single && window.IBSettings.single()); // a seller without makers (0127)
  const SECTIONS = [
    ['general', 'عام', 'بيانات الشركة واللغة والعرض', 'home'], ['team', 'الفريق والصلاحيات', 'الأعضاء والأدوار والدعوات', 'users'], ['integrations', 'الربط بالمنصات', 'WooCommerce وAirtable وواتساب', 'external'], ['ai', 'تعليمات الذكاء الاصطناعي', 'الصور، الفيديو، والمحتوى بأسلوب إبتكر', 'sparkle'],
    ['hr', 'الموارد البشرية', 'مديري الأدوار والدوام والأوفر تايم والمرتبات والإجازات والعطلات', 'briefcase'], ['makers', 'إعدادات المبتكرين', 'قواعد التأخير والتنشيط والخصم الوهمي', 'truck'], ['inventory', 'المخزن', 'الأماكن والسحب والتنبيهات والمرتجع', 'box'], ['notifications', 'التنبيهات', 'الأقسام والأقسام الفرعية والتنبيهات — نفس تقسيمة الجرس', 'bell'], ['lists', 'القوائم والحالات', 'الحالات والأسباب والفئات', 'sliders'],
    ['payments', 'الحسابات والدفع', 'الحسابات والتحويلات والفاتورة', 'wallet'], ['activity', 'سجل النشاط', 'مين عمل إيه وإمتى', 'activity'], ['security', 'الأمان', 'كلمة السر والجلسات والسياسات', 'alert'], ['docs', 'الأوراق الرسمية', 'السجل التجاري والبطاقة الضريبية والعقود', 'file'], ['brand', 'الهوية البصرية', 'ألوان الموقع واللوجو والخطوط', 'image'], ['data', 'البيانات', 'تصدير واستيراد ونسخ احتياطي', 'download'], ['quick', 'الإجراءات السريعة', 'روابط لأي صفحة بفلاترها في القايمة اللي فوق', 'zap']];
  const st = { sec: 'home', ntab: 'types', itab: 'site', teamSub: 'members', plevel: 'employee', roleOpen: null, integ: null, list: 'order', open: {}, nopen: {}, aopen: {}, dirty: false, draft: null, mq: '', pending: new Set() };
  const R = () => window.IBPages.render('settings');
  const note = (t) => h('p', { class: 't-small help', style: 'margin:0' }, t);
  let ROLES = ['أدمن', 'عمليات', 'خدمة العملاء', 'حسابات', 'متابعة المبتكرين', 'مشاهد'];
  // owner 22 Oct: role popup — every role keeps its column index; a deleted built-in is masked, a deleted custom role is dropped
  const ROLE_DESC = { 'أدمن': 'كل الصلاحيات — المالك والمديرين', 'عمليات': 'الأوردرات والمخزن والتجميع والشحن', 'خدمة العملاء': 'الرسايل وتأكيد الأوردرات ومتابعة العملاء', 'حسابات': 'المصروفات والتحويلات وكشوف المبتكرين', 'متابعة المبتكرين': 'تبليغ المبتكرين ومتابعة التأخير', 'مشاهد': 'عرض بس من غير تعديل' };
  const allNames = () => ROLES.concat(C.custom || []);
  const isRemoved = (r) => (C.removed || []).includes(r);
  const live = () => allNames().map((r, ci) => [r, ci]).filter(([r]) => !isRemoved(r));
  const liveNames = () => live().map((x) => x[0]);
  const roleIndex = (r) => { const i = allNames().indexOf(r); return i < 0 || isRemoved(r) ? ROLES.length - 1 : i; };
  const roleDesc = (r) => ((C.roleInfo || {})[r] != null ? C.roleInfo[r] : ROLE_DESC[r] || '');
  const C = {
    general: { company: 'إبتكر كلوب', legal: 'Ibtekr Club LLC', email: 'hello@ibtekr.club', site: 'https://ibtekr.club', address: 'القاهرة، مصر', phone: '0100 000 0000', tz: '(GMT+3) القاهرة', lang: 'العربية', dateFmt: '20 أكتوبر 2026', currency: 'ج.م — الجنيه المصري', numFmt: '1,234.56', week: 'السبت', compact: true, thumbs: true, rememberFilters: true, hidePhones: true },
    // ✓ F · ▣ P (عرض بدون تعديل) · ☐ N — columns follow ROLES
    perms: [
      ['الأوردرات', [['عرض', 'FFFFFP'], ['الحالة والتأكيد وسطور المنتجات', 'FFFNFN'], ['تعليق خدمة العملاء والعنوان والعربون', 'FPNNNN'], ['تصدير', 'FFNFNN']]],
      ['المبتكرين', [['عرض', 'FFPFFP'], ['إضافة وتعديل', 'FPNNFN'], ['تنشيط / إيقاف', 'FNNNNN']]],
      ['الحسابات', [['عرض', 'FPNFNN'], ['إضافة مصروف / حركة', 'FNNFNN'], ['الموافقة على التحويلات', 'FNNPNN']]],
      ['طلبات الفريق', [['عرض', 'FFFNPP'], ['إنشاء وحل الطلبات', 'FFFNNN']]],
      ['التقارير', [['عرض', 'FFPFPP'], ['تصدير CSV', 'FFNFNN']]],
      ['الإعدادات', [['عرض', 'FPNNNN'], ['تعديل الفريق والربط', 'FNNNNN']]],
      ['بيانات حساسة', [['رؤية أرقام هواتف العملاء', 'FFFNNN', 1], ['رؤية الحساب البنكي للمبتكر', 'FNNFNN', 1], ['تعديل نسب العمولة', 'FNNNNN', 1]]]],
    integrations: [], // filled from the server (settings-admin status + the other pages' links) — phase 11
    syncLog: [],
    woo: { direction: 'both', freq: 'كل 15 دقيقة', conflict: 'آخر تعديل يكسب (حسب الطابع الزمني)', failAlert: true, ent: { orders: true, subs: true, products: true, customers: true, vendors: true } },
    makers: { risk: 9, lead: '12 – 15', counter: 15, late: 11, start: 'تاريخ تبليغ المبتكر ← وإلا تاريخ الأوردر', autoLate: true, autoNoReply: true, autoContract: true, reactivate: true, openEffect: 'تستمر حتى الإغلاق + تنبيه لخدمة العملاء', siteEffect: 'إخفاء منتجاته + منع أوردرات جديدة', deposit: 'عربون 50% للأوردرات فوق 3,000 ج.م', rate: '40%', contractAlert: 'قبل 30 يوم', contractLen: '12 شهر', newStatus: 'نشط بعد رفع العقد', category: '— بدون', pwMode: 'لينك تفعيل على الإيميل', linkTtl: '48 ساعة', forceChange: true, bankRequired: true },
    makerRules: [], // filled from the makers' real lead days (phase 11 decision 17)
    notif: [
      ['عملاء', [['أوردر متأخر — محتاج متابعة مع العميل', 'حتى الإغلاق', 'داخل السيستم + واتساب', 'خدمة العملاء', true, 'لحد ما يتحل', 'كل 24 ساعة'], ['أوردر معلّق — محتاج متابعة', '7 أيام', 'داخل السيستم + واتساب', 'خدمة العملاء', true, '3 مرات', 'كل 24 ساعة'], ['غير مؤكد من العميل', '3 أيام', 'داخل السيستم', 'خدمة العملاء', true], ['في انتظار رد العميل', '2 يوم', 'داخل السيستم', 'خدمة العملاء', true]]],
      ['المبتكرين', [['المتابعة اليومية للمبتكر', 'حتى الإغلاق', 'داخل السيستم + واتساب + إيميل', 'متابعة المبتكرين + المبتكر (واتساب)', true, 'لحد ما يتحل', 'كل 24 ساعة', '10:00 ص'], ['مبتكر قابل للتأخير (آخر 3 أيام من مدة التصنيع)', 'حتى الإغلاق', 'داخل السيستم', 'متابعة المبتكرين', true], ['عقد مبتكر بينتهي', '30 يوم', 'داخل السيستم + إيميل', 'أدمن', true], ['التقرير الأسبوعي للمبتكر', '7 أيام', 'داخل السيستم + واتساب', 'متابعة المبتكرين + الحسابات + المبتكر (واتساب)', true, 'مرة واحدة', 'أسبوعيًا', '10:00 ص', null, 'الأحد']]],
      ['مهام', [['طلب عاجل / عالي', 'حتى الحل', 'داخل السيستم + واتساب', 'المسؤول عن الطلب', true, 'لحد ما يتحل', 'كل 4 ساعات'], ['طلب متأخر عن موعد المتابعة', 'حتى الحل', 'داخل السيستم', 'المسؤول + خدمة العملاء', true], ['مراجعة تنشيط مبتكر', 'حتى القرار', 'داخل السيستم', 'أدمن', true], ['فشل مزامنة منصة', 'حتى الإصلاح', 'داخل السيستم + إيميل', 'أدمن', true], ['ملخص يومي', '1 يوم', 'إيميل', 'الكل', true]]],
      ['الفريق', [['طلب إجازة / سُلفة / تصحيح', 'حتى القرار', 'داخل السيستم', 'المدير المباشر', true], ['وقت إضافي محتاج تأكيد', '24 ساعة ثم تصعيد', 'داخل السيستم', 'المدير المباشر ← الأدمن', true], ['ميتنج فردي اتحدد', 'حتى الميعاد', 'داخل السيستم + إيميل', 'العضو + الأدمن', true]]],
      ['الحسابات', [['مرتبات الموظفين — قبل يوم الصرف', 'حتى الدفع', 'داخل السيستم + إيميل', 'أدمن + الحسابات', true, 'لحد ما يتحل', 'كل 24 ساعة'], ['كشف حساب المبتكرين', '7 أيام', 'داخل السيستم + واتساب', 'الحسابات + المبتكر (واتساب)', true, 'مرة واحدة', 'أيام محددة من الشهر', '12:00 ص', [16, 'last']], ['اشتراك قرب يخلص', 'حتى التجديد', 'داخل السيستم + إيميل', 'أدمن + الحسابات', true, 'لحد ما يتحل', 'كل 24 ساعة'], ['اشتراك خلص من غير تجديد', 'حتى التجديد', 'داخل السيستم + إيميل', 'أدمن + الحسابات', true, 'لحد ما يتحل', 'كل 24 ساعة']]],
      ['المخزن', [['اتحجزت قطعة من المخزن', '3 أيام', 'داخل السيستم', 'أدمن + مسؤول الأوردرات', true], ['قاعدة أكتر من اللازم (تجميع / تصوير)', 'حتى الإجراء', 'داخل السيستم', 'المخزن + العمليات', true], ['مرتجع بانتظار الفحص', 'حتى الفحص', 'داخل السيستم', 'المخزن', true]]], ['التوصيل', [['بوليصة بوسطة مطلوبة', 'حتى التنفيذ', 'داخل السيستم + واتساب', 'المسؤول عن التوصيل', true, 'مرة واحدة', 'كل ساعة'], ['بوليصة متأخرة (أكتر من 24 ساعة)', 'حتى التنفيذ', 'داخل السيستم + واتساب', 'المسؤول عن التوصيل + العمليات', true, 'لحد ما يتحل', 'كل 4 ساعات'], ['ملخص التوصيل اليومي', '1 يوم', 'داخل السيستم + واتساب', 'المسؤول عن التوصيل', true, 'مرة واحدة', 'كل 24 ساعة', '9:00 ص']]]],
    escalations: [{ type: 'مبتكر متأخر', after: '48 ساعة', to: ['دور أدمن'], ch: 'واتساب + إيميل', on: true }, { type: 'غير مؤكد من العميل', after: '24 ساعة', to: ['مدير خدمة العملاء'], ch: 'داخل السيستم', on: true }, { type: 'طلب عاجل بدون رد', after: '4 ساعات', to: ['دور أدمن'], ch: 'واتساب', on: true }, { type: 'فشل مزامنة منصة', after: '1 ساعة', to: ['دور أدمن'], ch: 'إيميل', on: true }, { type: 'وقت إضافي بدون تأكيد', after: '24 ساعة', to: ['دور أدمن'], ch: 'داخل السيستم', on: true }],
    quiet: { days: 'الجمعة', hours: 'من 11:00 م إلى 9:00 ص', waMax: 'رسالتان في اليوم', digest: '9:30 ص · إيميل', signature: 'فريق إبتكر كلوب', langMsg: 'العربية' },
    orderStatuses: [['جاري التنفيذ', 'gold', 'processing', 'نعم', 'مفتوح'], ['معلّق', 'orange', 'on-hold', 'نعم', 'مفتوح'], ['جاهز للشحن', 'info', 'ready-for-shipping', 'نعم', 'مفتوح'], ['قيد الشحن', 'info', 'shipping', 'نعم', 'مفتوح'], ['مكتمل', 'success', 'completed', 'نظامية', 'مغلق'], ['ملغي', 'neutral', 'cancelled', 'نظامية · سبب إجباري', 'مغلق'], ['استرجاع', 'error', 'refunded', 'نظامية', 'مغلق']],
    cancelReasons: [['العميل لا يرد', 'إلغاء', 6, true], ['العميل لم يعد يحتاج المنتج', 'إلغاء', 4, true], ['المنتج غير متوفر عند المبتكر', 'إلغاء · استرجاع', 3, true], ['تأخير المبتكر', 'إلغاء · استرجاع', 2, true], ['خلاف على السعر أو الشحن', 'إلغاء', 1, true], ['أوردر تجريبي', 'مسح', 2, true], ['العميل عايز يعدل الأوردر', 'مسح', 1, true], ['أخرى (نص حر إجباري)', 'إلغاء · مسح · استرجاع', 3, true]],
    otherLists: { confirm: ['مؤكد بعربون', 'مؤكد بدون عربون', 'غير مؤكد', 'في انتظار الرد'], sub: ['غير مؤكد', 'مؤكد', 'قيد التنفيذ', 'جاهز للشحن من المبتكر للعميل', 'جاهز للشحن من المخزن للعميل', 'جاهز للشحن من المبتكر للمخزن', 'تم الشحن للمخزن', 'وصل المخزن', 'تم الشحن للعميل', 'مرتجع للمخزن', 'مرتجع للمبتكر', 'ملغي'], returns: O.RETURN_REASONS.slice(), expenses: ['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'], categories: ['ديكور', 'إكسسوارات', 'ملابس', 'أثاث', 'فنون', 'هدايا', 'أغذية', 'أخرى'], stop: ['تأخير متكرر', 'جودة', 'عدم رد', 'طلب المبتكر', 'أخرى'], priorities: ['عاجل', 'عالي', 'عادي', 'منخفض'] },
    accounts: [{ name: 'البنك الأهلي — الحساب الجاري', kind: 'بنك', ident: 'EG•••• •••• 4821', link: 'يدوي', on: true }, { name: 'حساب بوسطة', kind: 'شركة شحن', ident: 'BST-10422', link: 'يدوي', on: true }, { name: 'Paymob', kind: 'بوابة دفع', ident: 'merchant_7f2a', link: 'غير مربوط', on: false }, { name: 'المحفظة الإلكترونية (فودافون كاش)', kind: 'محفظة', ident: '0100 000 0000', link: 'يدوي', on: true }, { name: 'خزنة المكتب', kind: 'نقدي', ident: '—', link: 'يدوي', on: true }],
    payout: { after: 'مكتمل + 7 أيام (فترة الاسترجاع)', min: '500 ج.م', days: [1, 16], notify: 'واتساب + كشف حساب PDF', method: 'تحويل بنكي (InstaPay)', approval: 'حسابات + أدمن (توقيعان)', deductDeposit: true, deductTransport: true, holdLate: true, invLang: 'عربي + إنجليزي', tax: '', moves: 'نعم', brandBlock: 'نعم', prefix: 'IBT-2026-', next: 'IBT-2026-0147', commission: 'نعم', orders: 'نعم — جدول الأوردرات المكتملة', images: 'نعم', sales: 'نعم', footer: 'شكرًا لكونك جزءًا من مجتمع إبتكر' },
    activity: [], // the real log is read with filters (phase 11 decision 18)
    actSet: { sensitiveViews: true, permAlert: true, dailyCopy: false },
    security: { lockAttempts: '5', lockMinutes: '15', force2fa: false, idle: true, maskCustomers: true, blockExport: true, ipOnly: false, pwMin: '8 أحرف + رقم', idleDesktop: '8 ساعات (تحذير قبلها بدقيقة)', idleMobile: '7 أيام' },
    sessions: [['Chrome · macOS', 'القاهرة، مصر', 'الآن', 'الجلسة الحالية'], ['Safari · iPhone', 'القاهرة، مصر', 'اليوم 09:12', 'نشطة'], ['Chrome · Windows', 'الجيزة، مصر', 'منذ 5 أيام', 'نشطة']],
    exports: [['الأوردرات والأوردرات الفرعية', '1,214', 'اليوم 09:00', 'آخر 30 يوم'], ['المبتكرين والنسب', '31', 'منذ 3 أيام', 'الكل'], ['الحسابات (مصروفات، حركات، تحويلات)', '412', 'أمس', 'سبتمبر 2026'], ['طلبات الفريق', '38', '—', 'الكل'], ['الفريق والحضور والمرتبات', '7', '—', 'أكتوبر 2026'], ['المخزن (القطع والحركات)', '—', '—', 'الكل'], ['سجل النشاط', '1,240', '—', 'آخر 7 أيام']],
    backup: { daily: true, drive: false, inactive: 'لا — يدوي فقط', orders: 'بلا حد (أرشفة بعد 12 شهر)', log: '24 شهر', importKey: 'Vendor ID', onMatch: 'تحديث السجل الموجود', importSet: 'المبتكرين' },
  };

  // ---------- تعليمات الذكاء الاصطناعي (26 Oct · Figma 705:11500 / 705:12015 / 705:12511) ----------
  // owner batch 2 decision 13: the studio's five shots + the features image, the same words as the studio (ai-images flowShotPrompt);
  // the server adds the admin's text of a shot to that shot's prompt (imageStyle shot), the features image is uploaded
  const AI_SHOTS = ['في النص', 'بيئة', 'بيئة تانية', 'تفاصيل 2×2', 'رسم المقاس', 'صورة المميزات'];
  const AI_SHOTS_DEF = ['نفس المنتج من الصورة المرجعية في النص لوحده، على خلفية كريم دافية نضيفة، إضاءة شباك ناعمة وظل خفيف، والمنتج مالي أغلب الكادر.',
    'نفس المنتج في مكانه الطبيعي في بيت مصري حديث دافي يناسبه، مشهد لايف ستايل بإضاءة العصر، ومفيش حاجة مغطّية المنتج.',
    'نفس المنتج في مكان تاني غير المشهد الأول: أوضة أو ركن تاني وزاوية كاميرا تانية حسب استخدامه، إضاءة طبيعية دافية، وحاجات قليلة حواليه ماتلمسهوش ولا تخبّيه.',
    'صورة واحدة مقسومة 2×2 لأربع لقطات قريبة لنفس المنتج، كل جزء على حتة: الخامة وملمسها، حرف أو وصلة بتبيّن الصنعة، تفصيلة في الاستخدام، والتشطيب — بمسافات رفيعة متساوية ونفس الإضاءة.',
    'رسم خطي تقني للمنتج على خلفية كريم بخطوط القياس: عرض × ارتفاع × عمق بالسنتيمتر، ولو فيه أكتر من مقاس الأكبر يترسم والباقي في جدول تحت الرسمة.',
    'صورة واحدة للدفعة كلها بتتحط في آخر صور كل المنتجات: مميزات إبتكر (هاندميد، صنع في مصر) بألوان البراند — بترفعها في خطوة الصور.'];
  const AI_DEF = () => ({ slots: AI_SHOTS_DEF.slice(),
    style: 'هاندميد، دافي، طبيعي. ألوان البراند: أخضر غامق ودهبي وكريم. من غير فلاتر مبالغ فيها.', size: '700 × 800 · طولي', fmt: 'WebP', pattern: true, imgNo: ['نصوص مكتوبة', 'علامات مائية', 'أيدي مشوهة', 'لوجوهات براندات تانية'],
    vModel: 'Seedance 2.5', vSize: '9:16', vDur: '15 ثانية', vRes: '1080p', vMusic: 'دافية هادية', vVoice: 'صوت ست — مصري', vScenes: 'أول 3 ثواني فيها المنتج واضح. حركة كاميرا ناعمة. آخر مشهد لوجو إبتكر على خلفية كريم مع ibtekr.club.', vNo: ['كلام مكتوب غلط', 'موسيقى عليها حقوق', 'وشوش حقيقية من غير إذن'],
    lang: 'عربي مصري + English', tone: 'دافي وبسيط', voice: 'بنتكلم مع الناس كأننا صحابهم: دافي، بسيط، فخورين بالشغل اليدوي المصري. بنحكي عن الصانع والخامة، مش بس المنتج.', rules: 'اسم البراند والمبتكر بيفضل بالإنجليزي. من غير وعود مش حقيقية (زي «الأرخص في مصر»). الوصف القصير لحد 160 حرف.', words: ['الأرخص', 'أصلي 100%', 'ضمان مدى الحياة'], tags: '#إبتكر #هاندميد #صنع_في_مصر', sections: AI_SECTIONS_DEF() });
  // أقسام التعليمات (owner 27 Oct): جوه كل نوع (صور/فيديو/محتوى) تابات — «المنتجات» (الموجود) + «البوست» + أقسام يضيفها المستخدم
  const AI_PRODUCTS = { img: 'صور المنتجات', vid: 'الأدوات والافتراضي', txt: 'محتوى المنتجات' }; // video tools decision 45 (Safwat 5 Dec): the video tab's first sub-tab = its tools and the campaigns' default (IBVideoSettings)
  const AI_SIZES = { img: ['1080 × 1080 · مربع', '1080 × 1350 · طولي 4:5', '1080 × 1920 · ستوري', '700 × 800 · طولي'], vid: ['9:16', '1:1', '4:5', '16:9'] };
  function aiSecDefault(type, name) {
    if (type === 'img') return { name, prompt: '', size: AI_SIZES.img[0], textOn: false, logo: true, no: [] };
    if (type === 'vid') return { name, prompt: '', size: '9:16', dur: '15 ثانية', music: 'دافية هادية', no: [] };
    return { name, prompt: '', len: 'متوسط — لحد 300 حرف', tone: 'دافي وبسيط', tags: '', no: [] };
  }
  function AI_SECTIONS_DEF() {
    return {
      img: [Object.assign(aiSecDefault('img', 'البوست'), { id: 'post', prompt: 'بوست سوشيال ميديا: المنتج بطل الصورة على خلفية من ألوان إبتكر (أخضر غامق، دهبي، كريم). مساحة فاضية فوق أو تحت للعنوان. لمسة هاندميد (خيوط، خشب، كتان).', size: '1080 × 1350 · طولي 4:5', textOn: true, no: ['أسعار مكتوبة على الصورة', 'لوجوهات براندات تانية'] })],
      vid: [Object.assign(aiSecDefault('vid', 'البوست'), { id: 'post', prompt: 'ريلز/بوست قصير: أول ثانيتين hook (المنتج في إيد الصانع أو حركة سريعة). مشاهد قصيرة 2–3 ثواني. نص قصير على الشاشة. آخر مشهد لوجو إبتكر + ibtekr.club.', size: '9:16', dur: '15 ثانية', music: 'مبهجة', no: ['موسيقى عليها حقوق'] })],
      txt: [Object.assign(aiSecDefault('txt', 'البوست'), { id: 'post', prompt: 'كابشن بوست: سطر أول يشد (سؤال أو حكاية الصانع)، بعدين 2–3 سطور عن المنتج والخامة، وفي الآخر CTA واضح (اطلبه من ibtekr.club أو ابعتلنا رسالة). إيموجي قليل.', len: 'قصير — لحد 150 حرف', tags: '#إبتكر #هاندميد #صنع_في_مصر', no: ['الأرخص', 'عرض لفترة محدودة (لو مش حقيقي)'] })],
    };
  }
  // باترن إبتكر (owner 26 Oct): صورة الباترن اللي بتتحط على صور المنتجات بتتغير من هنا (PNG شفاف) + الشفافية والحجم.
  function applyPattern(A) { const r = document.documentElement.style; if (A.patImg) { r.setProperty('--pat-img', 'url("' + A.patImg + '")'); r.setProperty('--pat-size', (A.patSize || 120) + 'px'); } else { r.removeProperty('--pat-img'); r.removeProperty('--pat-size'); } r.setProperty('--pat-op', String((A.patOp || 18) / 100)); }
  function patternCard(A) {
    const inp = h('input', { type: 'file', accept: 'image/png,image/svg+xml,image/webp', class: 'sr-file', id: 'pat-file', onChange: () => { const f = inp.files && inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { A.patImg = rd.result; A.patName = f.name; applyPattern(A); LOGV('settings.pattern', f.name); K.toast('اتغيرت صورة الباترن — هتظهر على كل الصور', 'success'); R(); }; rd.readAsDataURL(f); } });
    return h('div', { class: 'pat-card' }, h('div', { class: 'pat-pv', role: 'img', 'aria-label': 'معاينة الباترن على صورة منتج' }, h('i', { class: 'pat', 'aria-hidden': 'true' })),
      h('div', { class: 'pat-meta' }, h('b', null, 'صورة الباترن'), h('small', { class: 't-small help' }, A.patName ? A.patName : 'الافتراضي: خطوط إبتكر الدهبي المايلة'), h('div', { class: 'acts-inline start' }, h('label', { class: 'btn btn-default sm', for: 'pat-file', tabindex: '0', role: 'button', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, 'ارفع صورة باترن', inp), A.patImg ? Button({ type: 'text', size: 'sm', label: 'رجّع الافتراضي', onClick: () => { A.patImg = null; A.patName = null; applyPattern(A); R(); } }) : null),
        K.two(U.Select({ id: 'pat-op', label: 'الشفافية', options: [10, 18, 25, 35].map((x) => ({ value: String(x), label: x + '%' })), value: String(A.patOp || 18), onChange: (v) => { A.patOp = Number(v); applyPattern(A); R(); } }), U.Select({ id: 'pat-size', label: 'حجم التكرار', options: [80, 120, 200, 400].map((x) => ({ value: String(x), label: x + 'px' })), value: String(A.patSize || 120), onChange: (v) => { A.patSize = Number(v); applyPattern(A); R(); } })), h('small', { class: 't-small help' }, 'PNG أو SVG شفاف · بيتكرر على الصورة كلها · بيتطبق على كل الدفعات الجاية.')));
  }
  function aiSecV6() {
    S.aiRules = S.aiRules || AI_DEF(); const A = S.aiRules; st.aiTab = st.aiTab || 'prov'; // ش42: the providers are the first tab
    const area = (id, label, key, i) => U.Textarea({ id: 'ai-' + id, label, rows: 3, value: i == null ? A[key] : A[key][i], onInput: (v) => { if (i == null) A[key] = v; else A[key][i] = v; } });
    const sel = (id, label, key, opts) => U.Select({ id: 'ai-' + id, label, options: opts.map((x) => ({ value: x, label: x })), value: A[key], onChange: (v) => { A[key] = v; R(); } });
    const words = (id, label, key) => U.FieldShell({ id: 'ai-' + id, label }, h('div', { class: 'chips' }, A[key].map((w) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', 'aria-label': 'شيل ' + w, onClick: () => { A[key] = A[key].filter((x) => x !== w); R(); } }, w + ' ✕')), Button({ size: 'sm', label: '+ ضيف', onClick: () => K.form({ title: 'ضيف لـ «' + label + '»', values: { w: '' }, fields: (f, e, set) => [K.field.text('w', 'الكلمة', f, e, set, { required: true })], validate: (f) => K.req(f, ['w']), submit: (f) => { A[key] = A[key].concat(f.w); R(); } }) })));
    const aiTabs = K.MainTabs({ items: [{ id: 'prov', label: 'مصادر الذكاء' }, { id: 'img', label: 'الصور' }, { id: 'vid', label: 'الفيديو' }, { id: 'txt', label: 'المحتوى' }, { id: 'agents', label: 'المساعدين' }], active: st.aiTab, onChange: (id) => { st.aiTab = id; R(); }, label: 'نوع التعليمات' });
    // ش42 (the owner 17 Nov — «ممكن تقسم اقسام الذكاء الاصطناعي لتابس بدل ما هما تحت بعض في نفس الصفحة»): one tab at a time — the providers,
    // the images, the video, the content, the assistants
    if (st.aiTab === 'prov') return [K.Section('تعليمات الذكاء الاصطناعي', [aiTabs], null, { sub: 'مين بيعمل إيه: مصدر ذكاء افتراضي لكل قسم وتبديل لكل أداة.' }), providersSec()]
      // the monthly cap of each video tool moved to the video tab with the tools (video tools decision 45 — Safwat 5 Dec)
      .concat(window.IBBrainShare ? [window.IBBrainShare.card({ redraw: R })] : []) // what an outside AI may be shown, and what was sent (the owner 22 Nov)
      .concat(window.IBAIRouting ? window.IBAIRouting.sections({ redraw: R }) : []); // which model runs which command (the original's model-routing plan, 22 Nov)
    if (st.aiTab === 'agents') return [K.Section('تعليمات الذكاء الاصطناعي', [aiTabs], null, { sub: 'المساعدين: تاب لكل مساعد — مخّه الخارجي وقواعده وسكيلزه ومصادره.' })].concat(agentsSec());
    A.sections = A.sections || AI_SECTIONS_DEF(); st.aiSub = st.aiSub || {}; const T = st.aiTab; const secs = A.sections[T];
    // phase ي2 (Safwat 6 Dec — «تاب الصور … زي تاب الفيديو»): the images' first sub-tab «أدوات الكامبين» (IBImageSettings)
    const camp = T === 'img' && !!window.IBImageSettings;
    const sub = st.aiSub[T] && (st.aiSub[T] === 'products' || (camp && st.aiSub[T] === 'camp') || secs.some((x) => x.id === st.aiSub[T])) ? st.aiSub[T] : camp ? 'camp' : 'products';
    // video tools decision 45: «الأدوات والافتراضي» saves each card on its own — no «احفظ التعليمات» over it
    const vtools = (T === 'vid' && sub === 'products' && !!window.IBVideoSettings) || (T === 'img' && sub === 'camp' && !!window.IBImageSettings); // phase ي2: the images' campaign tools save on their own too
    const head = K.Section('تعليمات الذكاء الاصطناعي', [aiTabs], vtools ? null : [Button({ type: 'text', label: 'رجّع للافتراضي', onClick: () => K.confirm({ title: 'ترجّع التعليمات للافتراضي؟', text: 'كل التعديلات اللي عملتها هنا هتتشال.', okLabel: 'رجّع', onOk: () => { S.aiRules = AI_DEF(); R(); } }) }), Button({ type: 'primary', label: 'احفظ التعليمات', onClick: () => { LOGV('settings.ai.save', st.aiTab); K.toast('اتحفظت التعليمات — هتتطبق على أي حاجة جديدة بتتولد', 'success'); } })],
      { sub: vtools ? (T === 'img' ? 'الصور: المنصة والموديل اللي صور المنتجات والكامبينات الجديدة بتبدأ بيهم، وكل منصة بحالتها وموديلاتها وأسعارها واختبار ربطها — وقواعد صور المنتجات وقوالب التعليمات في التابات اللي جنبه.' : 'الفيديو: الأداة اللي الكامبين الجديدة بتبدأ بيها، وحالة كل أداة واختبار ربطها وسقفها — وقوالب تعليمات الفيديو في التابات اللي جنبه.') : 'بتتطبق على كل حاجة بتتولد في «المنتجات» و«التسويق» — اكتبها مرة واحدة.' });
    const subTabs = h('div', { class: 'ai-subs' }, K.SubTabs({ items: (camp ? [{ id: 'camp', label: 'الأدوات والافتراضي' }] : []) /* 2026-12-23-ai-models-live.md decision 11: the products' default there too */.concat([{ id: 'products', label: AI_PRODUCTS[T] }], secs.map((x) => ({ id: x.id, label: x.name }))), active: sub, onChange: (id) => { st.aiSub[T] = id; R(); }, label: 'أقسام ' + { img: 'الصور', vid: 'الفيديو', txt: 'المحتوى' }[T] }), Button({ size: 'sm', type: 'text', icon: 'plus', label: 'تعليمات جديدة', attrs: { 'data-ai-addsec': '' }, onClick: () => addAiSection(A, T) }));
    let body;
    if (sub === 'camp') body = window.IBImageSettings.view({ redraw: R, links: () => LINKS.links });
    else if (sub !== 'products') body = aiCustom(A, T, secs.find((x) => x.id === sub), area, words);
    else if (st.aiTab === 'img') body = [K.Section('قواعد اللقطات', AI_SHOTS.map((l, i) => area('s' + i, (i + 1) + ' · ' + l, 'slots', i)), null, { sub: 'نفس لقطات الاستوديو بالترتيب — كل لقطة بتتولد بالتعليمات دي، وصورة المميزات بترفعها في خطوة الصور.' }),
      K.Section('الستايل العام', [area('style', 'وصف الستايل', 'style'), K.two(sel('size', 'المقاس الافتراضي', 'size', ['700 × 800 · طولي', '1080 × 1080 · مربع']), sel('fmt', 'الصيغة', 'fmt', ['WebP', 'JPG', 'PNG'])), K.Switch({ id: 'ai-pat', label: 'باترن إبتكر على الصور', help: 'الافتراضي في كل دفعة — وتقدر تشيله من أي صورة', checked: A.pattern, onChange: (v) => { A.pattern = v; R(); } }), patternCard(A), words('imgNo', 'ممنوع في الصور', 'imgNo'), K.field.file('ref', 'صور مرجعية للبراند', { ref: '' }, {}, () => K.toast('اترفعت الصورة المرجعية'), { accept: 'image/*', help: 'الـ AI بيقلّد الستايل منها' })])];
    // video tools decision 45 (Safwat 5 Dec — «كل حاجة ليها مكان ف الاعدادات متحطتش حاجات و خلاص»): the prototype's form here was read
    // nowhere — the tab is the real default of new campaigns, every tool with its account and «اختبار الربط», and the monthly caps
    else if (st.aiTab === 'vid') body = vtools ? window.IBVideoSettings.view({ redraw: R, links: () => LINKS.links }) : [];
    else body = [K.Section('أسلوب الكتابة', [K.two(sel('lang', 'اللغة الأساسية', 'lang', ['عربي مصري + English', 'عربي فصحى مبسط + English', 'English بس']), sel('tone', 'الأسلوب', 'tone', ['دافي وبسيط', 'فخم', 'مختصر جدًا'])), area('voice', 'صوت البراند', 'voice'), area('rules', 'قواعد ثابتة', 'rules'), words('words', 'كلمات ممنوعة', 'words'), U.TextInput({ id: 'ai-tags', label: 'هاشتاجات ثابتة', value: A.tags, onInput: (v) => { A.tags = v; } })], null, { sub: 'للأسماء والأوصاف والكابشن والهاشتاجات.' })];
    return [head, subTabs, ...body, vtools ? null : U.InlineNote({ children: 'التعليمات بتتبعت مع كل طلب للـ AI. الـ AI مش بيكتب أسعار ولا أكواد SKU أبدًا.' })].filter(Boolean);
  }
  // ---------- «المساعدين» (ش40 — the owner 17 Nov: «اعملي في السيتينج في قسم الذكاء الاصطناعي المساعدين و قسمها المصمم الاصطناعي و المبرمج
  // الاصطناعي و الميديا باير الاصطناعي و حط لكل واحد فيهم قواعد و سكيلز … و خلي القواعد اقدر اعملها قسم و الاسكيلز نفس الكلام» · «ياريت الستسنج
  // دي [تاجز التريندات] تيبقا موجودة في المصمم الاصطناعي»): a sub-tab per assistant; «القواعد» and «السكيلز» each in named sections of
  // { title, text } (IBMarketing.agentKbSet → 0118 mkt_agent_kb_set — every change saved at once); the designer also has «التريندات»: the tags
  // and the preferred sites (mkt_trend_settings_set). The server puts the rules and skills in the assistant's prompt. ----------
  const KB_WORD = { rules: ['القواعد', 'قاعدة', 'اللي المساعد لازم يلتزم بيه في كل رد — مثلًا: ألوان البراند، ممنوعات، أسلوب الكلام.'], skills: ['السكيلز', 'سكيل', 'طرق شغل وخبرات يستعملها لما تنفع — مثلًا: إزاي يكتب hook للريل، إزاي يحلل حملة.'] };
  const MKA = () => window.IBMarketing;
  // 0120 (the owner 17 Nov — «خلي السيتنج بدل ما القواعد و الاسكيلز لكل واحد لوحده يبقا وانا بضيف القاعدة اقدر اختار المساعد و خلي فيه امكانية
  // لاضافة مساعدين جدد»): the assistants of «الذكاء الاصطناعي» in a table (+ مساعد جديد · ⋮ تعديل / أرشف / رجّع), then «القواعد» and «السكيلز»
  // as one list each — every item says which assistants it is for («كل المساعدين» when none), a filter by assistant over them; saved at once
  // (IBMarketing.agentSave / kbSetAll — 0120). The designer's trends and the buyer's competitors and ad tags stay under them.
  function agentsSec() {
    const M = MKA();
    if (!M || !M.agents) return [U.InlineNote({ kind: 'warning', children: 'إعدادات المساعدين مش متاحة دلوقتي — جرّب تعمل رفريش.' })];
    const reg = M.agentsNow ? M.agentsNow() : null; const kbl = M.kbListNow ? M.kbListNow() : null;
    if (!reg || !kbl) { if (st.agentErr) return [U.InlineNote({ kind: 'warning', children: st.agentErr })]; if (!st.agentLoading) { st.agentLoading = true; Promise.all([M.agents(true), M.kbList(true)]).then(([r1, r2]) => { st.agentLoading = false; if (!r1.ok || !r2.ok) st.agentErr = (r1.ok ? r2 : r1).message || 'ماقدرناش نحمّل المساعدين'; R(); }); } return [K.Empty('بنحمّل…', '')]; }
    const AIP = window.IBPages.all().ai && window.IBPages.all().ai.api;
    const permName = (k) => ((M.AGENT_PERMS || []).find(([v]) => v === k) || [k, k])[1];
    const seesName = (k) => ((M.AGENT_SEES || []).find(([v]) => v === k) || [k, k])[1];
    // the owner 22 Nov («بدل ما المساعدين تحت بعض تفصلهم في تابس و كل مساعد عندوا القواعد و الاسكيلز و المصادر و كل اللي يخصوا» · «اختار
    // الموديل لكل مساعد او اعمل اختيار تلقائي»): a tab per assistant (IBAgentsSet.tabs) — under it the assistant itself, its outside
    // brain, its rules, its skills and its sources; the designer's trends and the buyer's competitors and ad tags stay in their tabs
    const AS = window.IBAgentsSet; if (!LINKS.at) loadLinks();
    const live = reg.filter((x) => !x.archived); const order = live.concat(reg.filter((x) => x.archived));
    if (!order.some((x) => x.id === st.agTab)) st.agTab = (order[0] || {}).id || '';
    const x = order.find((q) => q.id === st.agTab);
    const strip = AS ? AS.tabs({ agents: order, active: st.agTab, onPick: (id) => { st.agTab = id; st.kbPick = {}; R(); }, onAdd: AIP ? () => AIP.agentForm(null) : null }) : null;
    if (!x) return [strip, K.Empty('لسه مفيش مساعدين', 'ابدأ بـ «مساعد جديد».')].filter(Boolean);
    st.kbAgent = x.id;
    const sees = x.sees.filter((k) => !(SG() && k === 'vendors'));
    const fact = (k, v) => h('div', { class: 'ag-fact' }, h('span', { class: 't-small sub' }, k), h('b', null, v));
    const about = K.Section(x.name, [h('div', { class: 'ag-about', 'data-ag-row': x.id }, h('span', { class: 'set-ic' }, Icon(x.icon || 'sparkle')),
      h('div', { class: 'ag-facts' }, fact('بيظهر للي معاه «عرض»', permName(x.perm)), fact('البيانات اللي بيقراها', sees.length ? sees.map(seesName).join(' · ') : (x.builtin && ['buyer', 'designer', 'dev'].includes(x.id) ? 'بياناته الخاصة' : '—')),
        fact('الطلبات بتروح لـ', x.role || 'مدير النظام'), fact('النوع', x.archived ? K.Tag('neutral', 'مؤرشف') : K.Tag('success', x.builtin ? 'من السيستم' : 'مساعد جديد')))),
      x.about ? h('p', { class: 't-small sub ag-about-t' }, x.about) : null],
      [AIP ? Button({ size: 'sm', icon: 'edit', label: 'تعديل', attrs: { 'data-ag-edit': x.id }, onClick: () => AIP.agentForm(x) }) : null,
        !x.builtin && !x.archived ? Button({ size: 'sm', type: 'text', icon: 'trash', label: 'أرشف', onClick: () => agentArchiveAsk(x) }) : null,
        x.archived ? Button({ size: 'sm', icon: 'undo', label: 'رجّعه', onClick: async () => { const r = await M.agentArchive(x.id, false); K.toast(r.ok ? 'رجع' : r.message, r.ok ? 'success' : 'error'); R(); } }) : null].filter(Boolean),
      { th: false, cols: false, sub: 'بيقرا بصلاحيات اللي بيكلّمه، وبيرد من السيستم الأول — ومابينفّذش حاجة لوحده' });
    const out = [strip, about, x.id === 'cs' && window.IBPhotoCard ? window.IBPhotoCard.settings() : null, AS && AS.accessCard ? AS.accessCard(x, { redraw: R }) : null, AS ? AS.brainCard(x, { live: (p) => provLive('text', p), read: !!LINKS.at, redraw: R }) : null, AS && AS.keepCard ? AS.keepCard(x, { redraw: R }) : null, AS && AS.rulesCard ? AS.rulesCard(x, { redraw: R }) : null, kbAllSec('rules', kbl, live), kbAllSec('skills', kbl, live), AS ? AS.sourcesCard(x, { redraw: R }) : null];
    if (x.id === 'designer') out.push(trendTagsSec());
    if (x.id === 'buyer') out.push(compsSec(), adTagsSec()); // ش44: the competitors and the ad tags
    return out.filter(Boolean);
  }
  const agentArchiveAsk = (x) => K.confirm({ title: 'تأرشف «' + x.name + '»؟', text: 'هيختفي من «الذكاء الاصطناعي» عند الكل وشاتاته بتفضل.', okType: 'danger', okLabel: 'أرشف',
    onOk: async () => { const r = await MKA().agentArchive(x.id, true); K.toast(r.ok ? 'اتأرشف' : r.message, r.ok ? 'success' : 'error'); R(); listsLanded(); } });
  const KBACT = {}; // the rules' and the skills' popups, registered when kbAllSec is drawn (the developer's chat — decision 9)
  // one kind's whole list, grouped by section in order; an item = { section, title, text, agents: [] (= all) }
  function kbAllSec(kind, all, live) {
    const M = MKA(); const [title, one, help] = KB_WORD[kind];
    const mine = all.filter((x) => x.kind === kind);
    const shows = (x) => st.kbAgent === 'all' || !x.agents.length || x.agents.includes(st.kbAgent);
    const nameOf = (id) => ((live.find((x) => x.id === id) || {}).name || id);
    const save = async (L, msg) => { const r = await M.kbSetAll(kind, L.map((x) => ({ section: x.section, title: x.title, text: x.text, agents: x.agents, key: x.key || undefined }))); if (!r.ok) { K.toast(r.message || 'ماتحفظش', 'error'); return false; } K.toast(msg, 'success'); R(); return true; };
    // 0125 (agents-brain decision 8): pick several — «امسح المحدد» / «رجّع الافتراضي» for them; «رجّع الافتراضي» for the whole kind in the head
    const pick = st.kbPick || (st.kbPick = {}); const picked = mine.filter((x) => pick[kind + ':' + x.id]); const unpick = () => { mine.forEach((x) => { delete pick[kind + ':' + x.id]; }); };
    const reset = async (keys, drop) => { const r = await M.kbReset(kind, keys, drop); if (!r.ok) { K.toast(r.message || 'مارجعش', 'error'); return; } unpick(); K.toast('رجع الافتراضي (' + K.n0(r.n) + ')', 'success'); R(); };
    const resetAll = () => K.form({ title: 'ترجّع ' + title + ' الافتراضية؟', submitLabel: 'رجّع الافتراضي', values: { drop: false },
      fields: (f, e, set) => [h('p', { class: 't-small' }, 'اللي السيستم كاتبه هيرجع بنصه الأصلي — واللي اتمسح منه هيرجع.'), h('label', { class: 'chk-row' }, h('input', { type: 'checkbox', 'data-kb-drop': '', checked: f.drop, onChange: (ev) => set('drop', ev.target.checked) }), ' امسح اللي ضفته أنا كمان')],
      submit: async (f, md) => { md.close(); await reset(null, !!f.drop); } });
    const sections = []; mine.forEach((x) => { if (!sections.includes(x.section)) sections.push(x.section); });
    // pre: the developer's chat (2026-11-29-settings-chat.md decision 9) — the title and the assistants it was told, the popup's «ضيف» is the member's
    const itemForm = (it, sec, pre) => {
      const p0 = pre || {}; const cur = it || { section: sec || p0.section || '', title: p0.title || '', text: '', agents: Array.isArray(p0.agents) ? p0.agents.slice() : st.kbAgent !== 'all' ? [st.kbAgent] : [] };
      K.form({ title: it ? 'تعديل ' + one : one + ' جديدة', wide: true, submitLabel: it ? 'احفظ' : 'ضيف',
        values: { section: cur.section, title: cur.title, text: cur.text, agents: cur.agents.slice() },
        fields: (f, e, set) => [K.field.text('section', 'القسم', f, e, set, { required: true, placeholder: sections.length ? 'مثلًا: ' + sections.slice(0, 3).join('، ') : (kind === 'rules' ? 'مثلًا: البراند، الممنوعات، الكلام' : 'مثلًا: الريلز، التحليل') }),
          K.field.text('title', 'العنوان', f, e, set, { required: true }), K.field.area('text', 'التفاصيل', f, e, set, { rows: 5, help: 'لحد 1500 حرف — اكتبها زي ما بتشرح لزميل.' }),
          // the owner 17 Nov («لو انا بضيف اسكيلز او قواعد اقدر اعيد كتابتها بالذكاء الاصطناعي»): the instructions popup, then the AI's version
          // fills the title and the details — the admin reads it and presses «احفظ»
          h('div', { class: 'kb-ai-row' }, Button({ size: 'sm', icon: 'sparkle', label: st.kbAiBusy ? 'الـ AI بيكتب…' : 'أعد الكتابة بالـ AI', disabled: !!st.kbAiBusy, attrs: { 'data-kb-ai': kind },
            onClick: async () => { if (!(f.title || '').trim() && !(f.text || '').trim()) { K.toast('اكتب العنوان أو التفاصيل الأول', 'error'); return; }
              const a = window.IBAIAsk ? await window.IBAIAsk({ title: 'أعد كتابة ' + (kind === 'rules' ? 'القاعدة' : 'السكيل') + ' بالـ AI', go: 'اكتبها' }) : { notes: '' }; if (!a) return;
              st.kbAiBusy = true; set('text', f.text, true);
              const r = await M.kbRewrite({ kind, section: f.section, title: f.title, text: f.text, agents: f.agents.map(nameOf) }, a.notes); st.kbAiBusy = false;
              if (!r.ok) { K.toast(r.message || 'ماتكتبش', 'error'); set('text', f.text, true); return; }
              if (r.title) set('title', r.title); set('text', r.text || f.text, true); K.toast('الـ AI كتبها — راجعها واحفظ', 'success'); } })),
          U.FieldShell({ id: 'kb-ag', label: 'المساعد (ممكن أكتر من واحد — من غير اختيار = كل المساعدين)' }, h('div', { class: 'chips', 'data-kb-agents': '' },
            h('button', { type: 'button', class: 'chip' + (f.agents.length ? '' : ' on'), 'aria-pressed': String(!f.agents.length), 'data-kb-agent': 'all', onClick: () => set('agents', [], true) }, 'كل المساعدين'),
            live.map((x) => h('button', { type: 'button', class: 'chip' + (f.agents.includes(x.id) ? ' on' : ''), 'aria-pressed': String(f.agents.includes(x.id)), 'data-kb-agent': x.id,
              onClick: () => set('agents', f.agents.includes(x.id) ? f.agents.filter((k) => k !== x.id) : f.agents.concat(x.id), true) }, x.name))))],
        validate: (f) => { const sv = (f.section || '').trim(); const t = (f.title || '').trim(); const x = (f.text || '').trim(); if (!sv) return { section: 'اكتب اسم القسم' }; if (sv.length > 60) return { section: 'لحد 60 حرف' }; if (!t) return { title: 'اكتب العنوان' }; if (t.length > 80) return { title: 'لحد 80 حرف' }; if (/[<>]/.test(sv + t + x)) return { text: 'من غير < أو >' }; if (x.length > 1500) return { text: 'لحد 1500 حرف' }; return {}; },
        submit: async (f, md) => { const v = { section: f.section.trim(), title: f.title.trim(), text: (f.text || '').trim(), agents: f.agents.slice() };
          const L = mine.slice(); if (it) L[L.indexOf(it)] = v; else { const last = L.map((x) => x.section).lastIndexOf(v.section); if (last >= 0) L.splice(last + 1, 0, v); else L.push(v); }
          if (await save(L, it ? 'اتحفظت' : 'اتضافت')) md.close(); } });
    };
    const kbOf = (id) => mine.find((x) => String(x.id) === String(id));
    KBACT[kind] = { items: () => mine.map((x) => ({ v: String(x.id), label: x.title, hint: x.section + ' · ' + (x.agents.length ? x.agents.map(nameOf).join(' · ') : 'كل المساعدين') })),
      add: (pre) => (itemForm(null, null, pre), ''), edit: (id) => (kbOf(id) ? (itemForm(kbOf(id)), '') : (one === 'قاعدة' ? 'القاعدة دي مش موجودة' : 'السكيل ده مش موجود') + ' — يمكن اتمسح'),
      del: (id) => { const it = kbOf(id); if (!it) return 'مش موجود — يمكن اتمسح'; K.confirm({ title: 'تمسح «' + it.title + '»؟', okType: 'danger', okLabel: 'امسح', onOk: () => save(mine.filter((x) => x !== it), 'اتمسحت') }); return ''; } };
    const cards = sections.map((sec) => { const items = mine.filter((x) => x.section === sec && shows(x)); if (!items.length && st.kbAgent !== 'all') return null;
      return h('div', { class: 'kb-group', 'data-kb-group': kind + ':' + sec },
        h('div', { class: 'kb-group-h' }, h('b', null, sec), h('span', { class: 'cnt' }, K.Num(items.length)),
          Button({ size: 'sm', type: 'text', icon: 'plus', label: one, attrs: { 'data-kb-add-item': kind + ':' + sec }, onClick: () => itemForm(null, sec) }),
          K.RowMenu([{ label: 'تغيير اسم القسم', icon: 'edit', run: () => K.form({ title: 'اسم القسم', values: { name: sec }, fields: (f, e, set) => [K.field.text('name', 'الاسم', f, e, set, { required: true })], validate: (f) => { const v = (f.name || '').trim(); if (!v) return { name: 'اكتب الاسم' }; if (v.length > 60) return { name: 'لحد 60 حرف' }; return {}; }, submitLabel: 'احفظ', submit: async (f, md) => { if (await save(mine.map((x) => (x.section === sec ? Object.assign({}, x, { section: f.name.trim() }) : x)), 'اتغيّر الاسم')) md.close(); } }) },
            { label: 'امسح القسم', icon: 'trash', danger: true, run: () => K.confirm({ title: 'تمسح قسم «' + sec + '»؟', text: 'هيتمسح هو و' + K.n0(mine.filter((x) => x.section === sec).length) + ' جوه.', okType: 'danger', okLabel: 'امسح', onOk: () => save(mine.filter((x) => x.section !== sec), 'اتمسح القسم') }) }], 'إجراءات ' + sec)),
        items.length ? h('ul', { class: 'kb-items' }, items.map((it) => h('li', { 'data-kb-item': it.id || it.title },
          h('input', { type: 'checkbox', class: 'kb-pick', 'data-kb-pick': it.id, 'aria-label': 'اختار «' + it.title + '»', checked: !!pick[kind + ':' + it.id], onChange: (ev) => { if (ev.target.checked) pick[kind + ':' + it.id] = true; else delete pick[kind + ':' + it.id]; R(); } }),
          h('div', { class: 'kb-item-t' }, h('b', null, it.title, it.key ? h('span', { class: 'tag ' + (it.changed ? 'warning' : 'neutral'), 'data-kb-def': it.changed ? 'changed' : 'default' }, it.changed ? 'افتراضي — متعدّل' : 'افتراضي') : null), it.text ? h('small', null, it.text) : null,
            h('span', { class: 'kb-to', 'data-kb-to': it.agents.length ? it.agents.join(',') : 'all' }, it.agents.length ? it.agents.map(nameOf).join(' · ') : 'كل المساعدين')),
          K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => itemForm(it) }, { label: 'امسح', icon: 'trash', danger: true, run: () => K.confirm({ title: 'تمسح «' + it.title + '»؟', okType: 'danger', okLabel: 'امسح', onOk: () => save(mine.filter((x) => x !== it), 'اتمسحت') }) }], 'إجراءات ' + it.title))))
          : h('p', { class: 't-small help kb-empty' }, 'مفيش حاجة للمساعد ده في القسم ده.')); }).filter(Boolean);
    const n = mine.filter(shows).length;
    const pickedKeys = picked.filter((x) => x.key).map((x) => x.key);
    const bar = picked.length ? h('div', { class: 'bulk-bar kb-bulk', 'data-kb-bulk': kind }, h('b', null, 'محدد ' + K.n0(picked.length)),
      Button({ size: 'sm', type: 'danger', icon: 'trash', label: 'امسح المحدد', attrs: { 'data-kb-del-sel': kind }, onClick: () => K.confirm({ title: 'تمسح ' + K.n0(picked.length) + ' ' + one + '؟', okType: 'danger', okLabel: 'امسح', onOk: async () => { if (await save(mine.filter((x) => !picked.includes(x)), 'اتمسحت')) unpick(); } }) }),
      pickedKeys.length ? Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي للمحدد', attrs: { 'data-kb-reset-sel': kind }, onClick: () => reset(pickedKeys, false) }) : null,
      Button({ size: 'sm', type: 'text', label: 'إلغاء التحديد', onClick: () => { unpick(); R(); } })) : null;
    return K.Section(title, cards.length ? [bar, h('div', { class: 'kb-groups', 'data-kb': kind }, cards)].filter(Boolean) : [K.Empty('لسه مفيش ' + title, help + ' ابدأ بـ «' + one + ' جديدة».')],
      [Button({ size: 'sm', icon: 'refresh', label: 'رجّع الافتراضي', attrs: { 'data-kb-reset': kind }, onClick: resetAll }),
        Button({ size: 'sm', type: 'primary', icon: 'plus', label: one + ' جديدة', attrs: { 'data-kb-add': kind }, onClick: () => itemForm(null, null) })], { sub: help + (n ? ' · ' + K.n0(n) + ' ' + one : '') });
  }
  // ش44 (the owner 17 Nov — «ضيفلي في الستينج بتاعة الميديا باير اني اضيف اسماء المنافسين و الاعلانات الاكثر قوة بناء علي التاجز اللي اضيفها هناك»):
  // the competitors (the same list «إعلانات المنافسين» shows — IBMarketing.competitorSave / competitorArchive) and the ad tags (mkt_ad_tags_set)
  function compsSec() {
    const M = MKA(); const L = M.competitorsNow ? M.competitorsNow() : null;
    if (!L) { if (!st.compLoading && M.competitors) { st.compLoading = true; M.competitors(true).then(() => { st.compLoading = false; R(); }); } return K.Section('المنافسين', [K.Empty('بنحمّل…', '')]); }
    const W2 = window.IbtekrCampWiz;
    const form = (x) => K.form({ title: x ? 'تعديل «' + x.name + '»' : 'منافس جديد', submitLabel: x ? 'احفظ' : 'ضيف المنافس',
      values: { name: x ? x.name : '', page: x ? (x.pageUrl || x.pageId) : '', keyword: x ? x.keyword : '', note: x ? x.note : '' },
      fields: (f, e, set) => [K.field.text('name', 'اسم المنافس', f, e, set, { required: true, placeholder: 'اسم البراند أو الصفحة' }), K.field.text('page', 'صفحته على فيسبوك أو إنستجرام (اختياري)', f, e, set, { placeholder: 'لينك الصفحة أو رقمها', help: 'برقم الصفحة المكتبة بتفتح على إعلاناته هو بالظبط، وصورة صفحته بتظهر على الكارت.' }),
        K.field.text('keyword', 'كلمة البحث في المكتبة (اختياري)', f, e, set, {}), K.field.area('note', 'ملاحظة (اختياري)', f, e, set, { rows: 2 })],
      validate: (f) => { const v = W2 && W2.competitorRow ? W2.competitorRow(f) : {}; return v.error ? { [v.error === 'text' ? 'name' : v.error]: { name: 'اكتب اسم المنافس (لحد 80 حرف)', page: 'لينك صفحة فيسبوك أو إنستجرام، أو رقم الصفحة', keyword: 'لحد 80 حرف', note: 'لحد 300 حرف', text: 'من غير < أو >' }[v.error] } : {}; },
      submit: async (f, md) => { const r = await M.competitorSave(x ? x.id : null, f); if (!r.ok) { K.toast(r.message, 'error'); return; } md.close(); K.toast(x ? 'اتحفظ' : 'اتضاف المنافس', 'success'); R(); } });
    const list = L.length ? h('ul', { class: 'kb-items comp-list', 'data-set-comps': '' }, L.map((x) => h('li', { 'data-set-comp': String(x.id) }, h('div', { class: 'kb-item-t' }, h('b', null, x.name), h('small', null, [x.pageId ? 'صفحة رقم ' + x.pageId : 'بحث بـ «' + (x.keyword || x.name) + '»', x.note].filter(Boolean).join(' · '))),
      K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => form(x) }, { label: 'شيله من القايمة', icon: 'trash', danger: true, run: () => K.confirm({ title: 'تشيل «' + x.name + '»؟', okType: 'danger', okLabel: 'شيله', onOk: async () => { const r = await M.competitorArchive(x.id); K.toast(r.ok ? 'اتشال' : r.message, r.ok ? 'success' : 'error'); R(); } }) }], 'إجراءات ' + x.name))))
      : K.Empty('لسه مفيش منافسين', 'ضيف المنافسين اللي بتتابعهم — بيظهروا كروت في «التسويق › الميديا باير › إعلانات المنافسين».');
    return K.Section('المنافسين', [list], [Button({ size: 'sm', type: 'primary', icon: 'plus', label: 'منافس', attrs: { 'data-set-comp-add': '' }, onClick: () => form(null) })], { sub: 'كل منافس بيتفتح على إعلاناته الشغّالة في مكتبة إعلانات ميتا' });
  }
  function adTagsSec() {
    const M = MKA(); const cfg = M.trendSettingsNow ? M.trendSettingsNow() : null;
    if (!cfg) { if (!st.trendLoading && M.trendSettings) { st.trendLoading = true; M.trendSettings(true).then(() => { st.trendLoading = false; R(); }); } return K.Section('تاجز الإعلانات', [K.Empty('بنحمّل…', '')]); }
    const T = cfg.adTags || [];
    const save = async (L, msg) => { const r = await M.adTagsSet(L); if (!r.ok) { K.toast(r.message || 'ماتحفظش', 'error'); return false; } K.toast(msg, 'success'); R(); return true; };
    return K.Section('تاجز الإعلانات', [U.FieldShell({ id: 'adt', label: 'كلمات «أقوى الإعلانات»' }, h('div', { class: 'chips', 'data-ad-tags': '' }, T.map((w) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', 'aria-label': 'شيل ' + w, onClick: () => save(T.filter((x) => x !== w), 'اتشال «' + w + '»') }, w + ' ✕')),
      Button({ size: 'sm', label: '+ ضيف', attrs: { 'data-ad-tag-add': '' }, onClick: () => K.form({ title: 'ضيف تاجز الإعلانات', values: { w: '' }, fields: (f, e, set) => [K.field.text('w', 'الكلمة (ممكن أكتر من واحدة بفاصلة)', f, e, set, { required: true, placeholder: 'مثلًا: مكرمية، ديكور منزلي، هدايا' })], validate: (f) => K.req(f, ['w']),
        submit: async (f, md) => { if (await save(T.concat(String(f.w).split(/[,،\n]+/).map((x) => x.trim()).filter(Boolean)), 'اتضاف')) md.close(); } }) }))),
      U.InlineNote({ children: 'كل كلمة بتبقى زرار في «إعلانات المنافسين › أقوى الإعلانات بالتاجز» بيفتح مكتبة ميتا على الإعلانات الشغّالة بيها في مصر (لحد 30 كلمة).' })], null, { sub: 'الإعلانات الأقوى في مجالك' });
  }
  // the designer's trends: the tags (what TikTok / Instagram / Facebook are searched for) and the preferred sites
  function trendTagsSec() {
    const M = MKA(); const cfg = M.trendSettingsNow ? M.trendSettingsNow() : null;
    if (!cfg) { if (st.trendErr) return K.Section('التريندات', [U.InlineNote({ kind: 'warning', children: st.trendErr })]); if (!st.trendLoading) { st.trendLoading = true; M.trendSettings(true).then((r) => { st.trendLoading = false; if (!r.ok) st.trendErr = r.message || 'ماقدرناش نحمّل التاجز'; R(); }); } return K.Section('التريندات', [K.Empty('بنحمّل…', '')]); }
    const save = async (tags, sources, msg) => { const r = await M.trendSettingsSet(tags, sources); if (!r.ok) { K.toast(r.message || 'ماتحفظش', 'error'); return false; } K.toast(msg, 'success'); R(); return true; };
    const chips = (list, key, label, ph) => U.FieldShell({ id: 'tr-' + key, label }, h('div', { class: 'chips', 'data-trend-chips': key }, list.map((w) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', 'aria-label': 'شيل ' + w, onClick: () => save(key === 'tags' ? cfg.tags.filter((x) => x !== w) : cfg.tags, key === 'sources' ? cfg.sources.filter((x) => x !== w) : cfg.sources, 'اتشال «' + w + '»') }, (key === 'tags' ? '#' : '') + w + ' ✕')),
      Button({ size: 'sm', label: '+ ضيف', attrs: { 'data-trend-add': key }, onClick: () => K.form({ title: 'ضيف لـ «' + label + '»', values: { w: '' }, fields: (f, e, set) => [K.field.text('w', key === 'tags' ? 'التاج (ممكن أكتر من واحد بفاصلة)' : 'الموقع', f, e, set, { required: true, placeholder: ph })], validate: (f) => K.req(f, ['w']),
        submit: async (f, md) => { const add = String(f.w).split(/[,،\n]+/).map((x) => x.trim()).filter(Boolean); if (await save(key === 'tags' ? cfg.tags.concat(add) : cfg.tags, key === 'sources' ? cfg.sources.concat(add) : cfg.sources, 'اتضاف')) md.close(); } }) })));
    return K.Section('التريندات', [chips(cfg.tags, 'tags', 'تاجز المجال', 'مثلًا: macrame, ديكور_منزلي, handmade'), chips(cfg.sources, 'sources', 'مواقع مفضّلة (اختياري)', 'مثلًا: later.com'),
      U.InlineNote({ children: 'التاجز دي اللي «آخر التريندات» بيدوّر بيها على تيك توك وإنستجرام وفيسبوك (لحد 30 تاج — كلمة واحدة لكل تاج، والمسافة بتبقى _). إنستجرام بيتجاب رسمي من حسابك المربوط لما ميتا توافق على «Instagram Public Content Access»، وتيك توك وفيسبوك من البحث على الويب.' })],
      null, { sub: 'الفيديوهات والبوستات اللي ليها علاقة بمجالك' });
  }
  function addAiSection(A, T) {
    const L = A.sections[T]; const names = [AI_PRODUCTS[T]].concat(L.map((x) => x.name));
    K.form({ title: 'تعليمات جديدة — ' + { img: 'الصور', vid: 'الفيديو', txt: 'المحتوى' }[T], values: { name: '', from: '' },
      fields: (f, e, set) => [K.field.text('name', 'اسم التعليمات', f, e, set, { required: true, placeholder: { img: 'مثلاً: الستوري، الإعلانات، البانر', vid: 'مثلاً: إعلان 30 ثانية، Unboxing', txt: 'مثلاً: الإعلانات، رسايل واتساب، المدونة' }[T] }),
        K.field.select('from', 'ابدأ من', [{ value: '', label: 'فاضي' }].concat(L.map((x) => ({ value: x.id, label: 'نسخة من «' + x.name + '»' }))), f, e, set)],
      validate: (f) => { const n = (f.name || '').trim(); if (!n) return { name: 'اكتب اسم التعليمات' }; if (names.some((x) => x.trim().toLowerCase() === n.toLowerCase())) return { name: 'فيه تعليمات بنفس الاسم' }; return {}; },
      submitLabel: 'ضيف التعليمات', submit: (f) => { const src = L.find((x) => x.id === f.from); const sec = Object.assign(src ? JSON.parse(JSON.stringify(src)) : aiSecDefault(T, ''), { id: 'c' + Date.now().toString(36), name: f.name.trim(), custom: true }); L.push(sec); st.aiSub[T] = sec.id; LOGV('settings.ai.section', T + ' · ' + sec.name); K.toast('اتضافت تعليمات «' + sec.name + '»', 'success'); R(); } });
  }
  function aiCustom(A, T, x, area0, words0) {
    const L = A.sections[T];
    const ar = (id, label, key, help) => U.Textarea({ id: 'ais-' + id, label, rows: 4, value: x[key], help, onInput: (v) => { x[key] = v; } });
    const sl = (id, label, key, opts) => U.Select({ id: 'ais-' + id, label, options: opts.map((o) => ({ value: o, label: o })), value: x[key], onChange: (v) => { x[key] = v; R(); } });
    const no = U.FieldShell({ id: 'ais-no', label: 'ممنوع في التعليمات دي' }, h('div', { class: 'chips' }, x.no.map((w) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'true', 'aria-label': 'شيل ' + w, onClick: () => { x.no = x.no.filter((y) => y !== w); R(); } }, w + ' ✕')), Button({ size: 'sm', label: '+ ضيف', onClick: () => K.form({ title: 'ممنوع في «' + x.name + '»', values: { w: '' }, fields: (f, e, set) => [K.field.text('w', 'الكلمة', f, e, set, { required: true })], validate: (f) => K.req(f, ['w']), submit: (f) => { x.no = x.no.concat(f.w); R(); } }) })));
    const fields = T === 'img' ? [ar('p', 'التعليمات', 'prompt', 'اوصف شكل الصورة: الخلفية، الإضاءة، الزاوية، فين المساحة الفاضية للكلام…'), K.two(sl('size', 'المقاس الافتراضي', 'size', AI_SIZES.img), U.Select({ id: 'ais-logo', label: 'لوجو إبتكر', options: [{ value: 'yes', label: 'يتحط على الصورة' }, { value: 'no', label: 'من غير لوجو' }], value: x.logo ? 'yes' : 'no', onChange: (v) => { x.logo = v === 'yes'; R(); } })), K.Switch({ id: 'ais-text', label: 'مسموح بكلام مكتوب على الصورة', help: 'للبوستات والإعلانات — العنوان بيتكتب بخط Cairo', checked: x.textOn, onChange: (v) => { x.textOn = v; R(); } }), no]
      : T === 'vid' ? [ar('p', 'تعليمات المشاهد', 'prompt', 'الـ hook، طول كل مشهد، الكلام على الشاشة، آخر مشهد…'), K.two(sl('size', 'المقاس', 'size', AI_SIZES.vid), sl('dur', 'المدة', 'dur', ['10 ثواني', '15 ثانية', '30 ثانية', '60 ثانية'])), sl('music', 'المزيكا', 'music', ['دافية هادية', 'شرقي حديث', 'مبهجة', 'سينمائي']), no]
        : [ar('p', 'التعليمات', 'prompt', 'شكل الكتابة: أول سطر، الطول، الـ CTA، الإيموجي…'), K.two(sl('len', 'الطول', 'len', ['قصير — لحد 150 حرف', 'متوسط — لحد 300 حرف', 'طويل — مقال']), sl('tone', 'الأسلوب', 'tone', ['دافي وبسيط', 'فخم', 'مختصر جدًا', 'حماسي'])), U.TextInput({ id: 'ais-tags', label: 'هاشتاجات', value: x.tags, onInput: (v) => { x.tags = v; } }), no];
    const acts = [Button({ size: 'sm', type: 'text', label: 'غيّر الاسم', attrs: { 'data-ai-rename': '' }, onClick: () => K.form({ title: 'اسم التعليمات', values: { name: x.name }, fields: (f, e, set) => [K.field.text('name', 'الاسم', f, e, set, { required: true })], validate: (f) => { const n = (f.name || '').trim(); if (!n) return { name: 'اكتب الاسم' }; if ([AI_PRODUCTS[T]].concat(L.filter((y) => y !== x).map((y) => y.name)).some((y) => y.trim().toLowerCase() === n.toLowerCase())) return { name: 'فيه تعليمات بنفس الاسم' }; return {}; }, submit: (f) => { x.name = f.name.trim(); R(); } }) }),
      Button({ size: 'sm', type: 'text', label: 'امسح التعليمات', attrs: { 'data-ai-delsec': '' }, onClick: () => K.confirm({ title: 'تمسح تعليمات «' + x.name + '»؟', text: T === 'vid' ? 'التعليمات دي هتتمسح ومش هتظهر في «قوالب التعليمات» بتاعة الكامبين.' : 'التعليمات دي هتتمسح ومش هتظهر في قوالب الكامبين، والحاجات اللي بتتولد له هترجع تستخدم «' + AI_PRODUCTS[T] + '».', okLabel: 'امسح', okType: 'danger', onOk: () => { L.splice(L.indexOf(x), 1); st.aiSub[T] = 'products'; K.toast('اتمسحت التعليمات'); R(); } }) })];
    return [K.Section(x.name, fields, acts, { sub: 'تعليمات «' + x.name + '» — بتتطبق مع الستايل العام والقواعد الثابتة' + (x.id === 'post' ? ' على كل بوستات التسويق.' : '، وبتظهر في «تعليمات» الكامبين تختارها.') })];
  }
  // الإعدادات كصفحة كروت (owner 1 Nov 22:51): مجموعات · كل قسم كارت فيه بيتحكم في إيه + رقم الحالة + «تعديل» بيفتح صفحة لوحده
  const GROUPS = [['الشركة والفريق', ['general', 'team', 'hr', 'docs', 'brand']], ['الربط والأدوات', ['integrations', 'ai', 'quick']], ['التشغيل', ['makers', 'inventory', 'notifications', 'lists', 'payments']], ['الأمان والبيانات', ['security', 'activity', 'data']]];
  const STATS = {
    general: () => [C.general.company, 'neutral'],
    team: () => { const a = S.members.filter((m) => m.status === 'active').length, inv = S.members.filter((m) => m.status === 'invited').length; return [a + ' عضو' + (inv ? ' · ' + inv + ' دعوة معلّقة' : ''), inv ? 'gold' : 'neutral']; },
    docs: () => { const soon = docs.filter((x) => x.expires && daysTo(x.expires) <= 30).length; return [docs.length + ' ورقة' + (soon ? ' · ' + soon + ' بتنتهي قريب' : ''), soon ? 'orange' : 'neutral']; },
    brand: () => { const n = Object.keys(brand.colors).length + ['color', 'reversed', 'mark'].filter((t) => window.IBLogo.get(t)).length; return [n ? n + ' تعديل على الأصلي' : 'الهوية الأصلية', n ? 'gold' : 'neutral']; },
    integrations: () => { const all = C.integrations, on = all.filter((x) => x.status === 'متصل').length, err = all.filter((x) => String(x.status).startsWith('خطأ')).length; return [on + ' من ' + all.length + ' متصلة' + (err ? ' · ' + err + ' فيها خطأ' : ''), err ? 'error' : 'success']; },
    quick: () => { const n = window.IBQuick ? window.IBQuick.list().length : 0; return [n + ' إجراء سريع', 'neutral']; },
    makers: () => { const D = window.IbtekrOps && window.IbtekrOps.delayRules ? window.IbtekrOps.delayRules(C.makers.delay) : null; return [D ? 'متأخر بعد مدة التصنيع · قابل قبلها بـ ' + D.orderRisk + ' يوم' : 'قواعد التأخير', 'neutral']; },
    hr: () => { const v = st.hr || (window.IBHR ? window.IBHR.settings() : {}); const ER = window.IBEvalRules; return ['يوم الصرف ' + (v.payDay || 28) + ' · البونص بالتقييم — كل نقطة ' + (ER ? ER.rulesOf((st.hr && st.hr.evalRules) || v.evalRules, null).point : 20) + '%', 'neutral']; },
    inventory: () => { const I = window.IBInventory; const v = st.inv || (I ? I.settings() : null); return [v && v.firstWarehouse ? 'السحب التلقائي شغّال' : 'السحب يدوي', v && v.firstWarehouse ? 'gold' : 'neutral']; },
    notifications: () => { const t = SETT() && SETT().notifTreeNow ? SETT().notifTreeNow() : null; return t ? [t.mains.length + ' قسم · ' + t.mains.reduce((n, m) => n + m.subs.reduce((k, x) => k + x.rules.length, 0), 0) + ' تنبيه', 'neutral'] : [C.notif.length + ' نوع تنبيه · ' + C.escalations.length + ' تصعيد', 'neutral']; },
    activity: () => { const n = (K.store.log || []).length; return [n ? n + ' حدث متسجل' : 'مين عمل إيه وإمتى', 'neutral']; },
  };
  function hub() {
    const card = (id) => { const x = SECTIONS.find((q) => q[0] === id); if (!x) return null; const [, t, d, ic] = x; let stt = null; try { stt = STATS[id] ? STATS[id]() : null; } catch (e) { stt = null; }
      return h('section', { class: 'card set-card', 'data-set-card': id }, h('div', { class: 'set-card-h' }, h('span', { class: 'set-ic' }, Icon(ic)), h('h3', { class: 't-h5' }, t)), h('p', { class: 't-small help' }, d), stt ? K.Tag(stt[1], stt[0]) : null,
        st.pending.has(id) ? K.Tag('orange', 'تغييرات مش محفوظة') : null, h('span', { class: 'grow' }), Button({ iconEnd: 'chevL', label: 'تفاصيل', attrs: { 'aria-label': 'تفاصيل ' + t, 'data-set-edit': id }, onClick: () => openSec(id) })); };
    // owner batch 2 (2026-11-14-owner-batch-2.md decision 10): the groups as tabs — a tab shows its group only (was a scroll to it)
    const cur = GROUPS.some(([g]) => g === st.group) ? st.group : GROUPS[0][0];
    const jump = h('div', { class: 'tabs set-jump', role: 'tablist', 'aria-label': 'أقسام الإعدادات', 'data-set-jump': '' }, GROUPS.map(([g]) => h('button', { type: 'button', role: 'tab', class: 'tab', 'data-set-jump-to': g, 'aria-selected': String(g === cur), tabindex: g === cur ? '0' : '-1',
      onClick: () => { if (g === cur) return; st.group = g; R(); } }, g)));
    return [K.PageHead('الإعدادات', 'إعدادات الشركة والفريق والربط — للأدمن بس'), jump, ...GROUPS.filter(([g]) => g === cur).map(([g, ids]) => h('div', { class: 'set-group', 'data-set-group': g }, h('h2', { class: 't-h5 set-gt' }, g), h('div', { class: 'set-grid' }, ids.map(card))))];
  }
  function openSec(id) { st.sec = id; st.integ = null; st.dirty = st.pending.has(id); try { history.replaceState(null, '', '#settings-' + id); } catch (e) { /* */ } R(); window.scrollTo(0, 0); }
  function goHub() { leave(() => { st.sec = 'home'; st.integ = null; try { history.replaceState(null, '', '#settings'); } catch (e) { /* */ } R(); window.scrollTo(0, 0); }); }
  function viewV6() {
    if (st.sec === 'home' || !SECTIONS.some((q) => q[0] === st.sec)) { st.snapSec = null; return hub(); }
    const x = SECTIONS.find((q) => q[0] === st.sec);
    // زرار «حفظ» في كل صفحة (owner 2 Nov 01:34) + أي تغيير في الصفحة بيتعلّم «مش محفوظ» من غير ما الصفحة تتعاد
    const note = h('span', { class: 'set-dirty t-small', 'data-set-dirty': '', hidden: !st.dirty }, Icon('alert', 'sm'), ' تغييرات مش محفوظة');
    const save = Button({ type: 'brand', icon: 'check', label: 'حفظ', attrs: { 'data-set-save': '' }, onClick: () => { commit(); R(); } });
    if (st.snapSec !== st.sec) { st.snap = snapTake(); st.snapSec = st.sec; if (st.sec === 'inventory' && !st.dirty) { st.inv = null; st.invAsked = false; } if (st.sec === 'hr' && !st.dirty) st.hr = null; }
    // the owner 14 Nov (decision 3): a settings table has no «بحث» / «فلتر» / «ترتيب» / columns — data-no-tq / data-no-cols on the page body
    // owner batch 2 decision 28: the activity log is a table like the others (search · filter · sort · columns) beside its period
    const body = h('div', Object.assign({ class: 'set-body set-page' }, st.sec === 'activity' ? { 'data-std-table': '' } : { 'data-no-tq': '', 'data-no-cols': '' }), ...section());
    const mark = () => { if (st.dirty) return; st.dirty = true; note.hidden = false; const pg = document.getElementById('pg-settings'); if (pg && !pg.querySelector('.save-bar')) pg.append(saveBar()); };
    // التحديد في الجداول والفلاتر والتابات مش «تغيير» — مش بيطلّع تذكير الحفظ
    const skip = (t) => !t || t.type === 'search' || !!t.closest('.search-field, [role=search], .toolbar label.search, [data-bulk-box], [data-bulk], .bulk-bar, [role=tab], .subtabs, [data-fm], [data-af], [data-sm-btn], .pop-anchor[data-popover-root] .menu, .pm-seg, [data-set-instant]'); // data-set-instant: saved on the spot (the side menu)
    body.addEventListener('input', (e) => { if (!skip(e.target)) mark(); }, true);
    body.addEventListener('change', (e) => { if (!skip(e.target)) mark(); }, true);
    body.addEventListener('click', (e) => { if (!skip(e.target) && e.target.closest('[role=switch], [role=radio], [role=checkbox], .chip, [role=option]')) mark(); }, true);
    // the owner 14 Nov (decision 3): every settings page in the middle at one width, «حفظ» at the left end of that width
    // ش43: «الملفات» beside «حفظ» on the activity log — the same button and menu as the other pages (the rows of the period)
    // the notifications' tree (0157) saves each change at once — no «حفظ» there
    const instant = st.sec === 'notifications' && !!(window.IBNotifSettings && window.IBNotifSettings.ready());
    const files = st.sec === 'activity' ? (() => { const wrap = h('div', { class: 'pop-anchor', 'data-popover-root': '' }); const trig = Button({ label: 'الملفات', iconEnd: 'chevD', attrs: { 'aria-haspopup': 'menu', 'data-act-files': '' } });
      const opts = [['xlsx', 'تصدير Excel (‎.xlsx)', 'download'], ['csv', 'تصدير CSV', 'file'], ['tsv', 'نسخ للصق في Google Sheets', 'copy']];
      const pop = U.popover(wrap, trig, (close) => U.DropdownMenu({ role: 'menu', end: true, options: opts.map(([value, label, icon]) => ({ value, label, icon })), onSelect: (v) => { close(); const F = st.actFiles; setTimeout(() => F && F[v] && F[v]()); } }));
      trig.addEventListener('click', pop.toggle); wrap.append(trig); return wrap; })() : null;
    return [h('div', { class: 'set-wrap', 'data-set-wrap': st.sec }, h('div', { class: 'set-back' }, Button({ type: 'text', size: 'sm', icon: 'chevR', label: 'رجوع للإعدادات', attrs: { 'data-set-back': '' }, onClick: goHub })), K.PageHead(x[1], x[2], [note, files, instant ? null : save].filter(Boolean)), body), st.dirty ? saveBar() : null];
  }
  // «تجاهل التغييرات» بيرجّع البيانات فعلًا: لقطة من الإعدادات أول ما القسم يفتح (وبعد كل حفظ)
  const LOGO_T = ['color', 'reversed', 'mark'];
  const snapTake = () => { try { return { c: JSON.stringify(C), m: JSON.stringify(S.members || []), a: S.aiRules ? JSON.stringify(S.aiRules) : null, logos: LOGO_T.map((t) => (window.IBLogo && window.IBLogo.get ? window.IBLogo.get(t) : null)) }; } catch (e) { return null; } };
  function restoreInto(t, v) { if (Array.isArray(t) && Array.isArray(v)) { t.splice(0, t.length, ...v); return; } if (t && v && typeof t === 'object' && typeof v === 'object') { Object.keys(t).forEach((x) => { if (!(x in v)) delete t[x]; }); Object.assign(t, v); } }
  function discard() {
    const s0 = st.snap; const nm = (SECTIONS.find((q) => q[0] === st.sec) || [, ''])[1];
    if (s0) { const c = JSON.parse(s0.c); Object.keys(c).forEach((x) => { if (C[x] && typeof C[x] === 'object') restoreInto(C[x], c[x]); else C[x] = c[x]; });
      if (S.members) restoreInto(S.members, JSON.parse(s0.m)); if (s0.a && S.aiRules) restoreInto(S.aiRules, JSON.parse(s0.a));
      LOGO_T.forEach((t, i) => { if (window.IBLogo && window.IBLogo.get(t) !== s0.logos[i]) window.IBLogo.set(t, s0.logos[i]); });
      try { applyBrand(); saveBrand(); } catch (e) { /* brand section not loaded */ } }
    st.inv = null; // B6: the inventory draft back to the saved settings
    st.hr = null; // the HR rebuild: the HR draft too
    st.dirty = false; st.draft = null; st.pending.delete(st.sec); LOGV('settings.discard', nm); K.toast('اتلغت التغييرات ورجعت زي ما كانت');
  }
  function leave(go) {
    if (!st.dirty) return go();
    // مفيش خروج من غير حفظ (owner 2 Nov 02:51): البوب أب بيطلب الحفظ — يا «احفظ واخرج» يا «ارجع للصفحة» (والتجاهل من شريط الحفظ تحت بس)
    const sec = st.sec; const name = (SECTIONS.find((q) => q[0] === sec) || [, ''])[1];
    const here = () => { try { history.replaceState(null, '', sec === 'home' ? '#settings' : '#settings-' + sec); } catch (e) { /* */ } };
    here();
    // owner batch 2 (decision 8): «احفظ واخرج» the main one on the right, «تجاهل التغييرات» on the left; closing the popup = stay
    const m = U.Modal({ title: 'لازم تحفظ التغييرات الأول', body: [h('p', { style: 'margin:0' }, 'عملت تغييرات في «' + name + '» ولسه ما اتحفظتش. احفظها عشان تقدر تخرج من الصفحة.'), h('p', { class: 't-small help', style: 'margin:8px 0 0' }, '«تجاهل التغييرات» بيرجّع الصفحة زي ما كانت ويخرج.')],
      footer: [Button({ type: 'primary', icon: 'check', label: 'احفظ واخرج', attrs: { 'data-save-now': '' }, onClick: () => { if (commit() === false) { m.close(); R(); return; } m.close(); go(); } }), Button({ label: 'تجاهل التغييرات', attrs: { 'data-save-discard': '' }, onClick: () => { m.close(); discard(); go(); } })] });
    m.el.classList.add('save-ask');
  }
  function commit() { const nm = (SECTIONS.find((q) => q[0] === st.sec) || [, 'عام'])[1]; if (st.draft) Object.assign(C.general, st.draft); st.dirty = false; st.draft = null; st.pending.delete(st.sec); st.snap = snapTake(); st.snapSec = st.sec; LOGV('settings.save', nm); K.toast('اتحفظت التغييرات', 'success'); }
  function saveBar() { return h('div', { class: 'save-bar', role: 'region', 'aria-label': 'تغييرات غير محفوظة' }, h('span', null, Icon('alert', 'sm'), ' فيه تغييرات غير محفوظة في هذا القسم'), h('div', { class: 'acts-inline' }, Button({ label: 'تجاهل التغييرات', attrs: { 'data-set-discard': '' }, onClick: () => { discard(); R(); } }), Button({ type: 'primary', label: 'حفظ التغييرات', onClick: () => { commit(); R(); } }))); }
  // Setting row with switch (auto-save + toast)
  const row = (title, desc, on, set) => h('div', { class: 'set-row' }, h('div', null, h('b', null, title), desc ? h('div', { class: 't-small help' }, desc) : null), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(!!on), 'aria-label': title, onClick: () => { set(!on); LOGV('settings.toggle', title + ' = ' + !on); K.toast((!on ? 'اتفعّل: ' : 'اتقفل: ') + title); R(); } }, h('i')));
  const vrow = (title, desc, ctl) => h('div', { class: 'set-row' }, h('div', null, h('b', null, title), desc ? h('div', { class: 't-small help' }, desc) : null), ctl);
  const pick = (obj, k, id, label, opts, help) => h('div', null, U.Select({ id, label, options: opts.map((x) => ({ value: String(x), label: String(x) })), value: String(obj[k]), onChange: (v) => { obj[k] = v; LOGV('settings.change', label + ' = ' + v); K.toast('اتحفظ'); R(); } }), help ? h('div', { class: 't-small help' }, help) : null);
  const tagFor = (s) => (s === 'متصل' ? 'success' : s.startsWith('خطأ') ? 'error' : s === 'موقوف مؤقتًا' || s === WA_LEAVING ? 'orange' : 'neutral'); // (the kit has no «warning» tag: the paused ones looked like «غير متصل»)

  // ---------- B6 (the owner, 11 Nov — «إعدادات المخزن تتنقل للإعدادات العامة، أضيق وأبسط»): «المخزن» ----------
  // three fixed places (no shelves, no «+ مكان»; optional on receive), the pull by hand + one switch for the auto-pull (off), three
  // alerts in days and one default for a sound return; the values are IBInventory's settings row «inventory» — a draft here (st.inv)
  // that the page's «حفظ» sends (the admin; the others see it read-only)
  const INV_DAYS = [['consolidationAlert', 'تأخير التجميع بعد (يوم)', 'من يوم قرار التجميع والأوردر الفرعي لسه ماوصلش'], ['photoMax', 'قطعة التصوير طوّلت بعد (يوم)', 'من يوم ما القطعة دخلت التصوير'], ['returnWait', 'المرتجع مستني بعد (يوم)', 'من يوم وصول المرتجع من غير فحص']];
  const retLabel = (v) => (v === 'يستنى أوردر' ? 'يستنى أوردر (متاح للبيع في المخزن)' : v === 'اسألني في كل مرة' ? 'اسألني في كل مرة' : 'يرجع للمبتكر');
  const invDay = (v) => { const n = Number(String(v == null ? '' : v).trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); return Number.isInteger(n) && n >= 1 && n <= 90 ? n : null; };
  function invSec() {
    const I = window.IBInventory;
    if (!I) return [U.InlineNote({ kind: 'warning', children: 'إعدادات المخزن مش متاحة دلوقتي — جرّب تحدّث الصفحة.' })];
    if (!st.inv) { st.inv = I.settings(); if (!st.invAsked) { st.invAsked = true; I.loadSettings().then((v) => { if (!st.dirty) { st.inv = v; if (window.IBPages.current === 'settings' && st.sec === 'inventory') R(); } }); } }
    const d = st.inv; const ro = !isAdminMe();
    return [h('div', { class: 'set-narrow', 'data-inv-settings': '' },
      K.Section('الأماكن', [h('div', { class: 'inv-places' }, (I.PLACES || []).map(([c, l]) => h('div', { class: 'inv-place', 'data-inv-place': c }, h('b', null, c), h('span', null, l)))),
        note('تلات أماكن ثابتة — من غير أرفف. المكان اختياري في الاستلام.')]),
      K.Section('السحب من المخزن', [note('السحب يدوي من الأوردر: «اسحب من المخزن» على المنتج اللي موجود «متاح للبيع».'),
        K.Switch({ id: 'inv-auto', label: 'السحب التلقائي', help: 'الأوردر الجديد بيحجز القطعة «المتاحة للبيع» من المخزن لوحده — مقفول افتراضيًا', checked: !!d.firstWarehouse, disabled: ro, onChange: (v) => { d.firstWarehouse = v; R(); } })]),
      K.Section('التنبيهات', INV_DAYS.map(([k, label, help]) => U.TextInput({ id: 'inv-' + k, label, value: String(d[k] == null ? '' : d[k]), inputmode: 'numeric', help, disabled: ro, onInput: (v) => { d[k] = v; } }))),
      K.Section('المرتجع', [ro ? vrow('المرتجع السليم بعد الفحص (الافتراضي)', null, h('b', { 'data-inv-return': '' }, retLabel(d.returnDefault)))
        : K.Radios({ label: 'المرتجع السليم بعد الفحص (الافتراضي)', value: d.returnDefault, onChange: (v) => { d.returnDefault = v; R(); },
          options: (I.RETURN_DEFAULTS || []).map((v) => ({ value: v, label: retLabel(v) })) })]),
      ro ? note('الإعدادات دي للأدمن بس — بتظهرلك قراية.') : null)];
  }
  const invValid = () => !st.inv || INV_DAYS.every(([k]) => invDay(st.inv[k]) != null);
  // d0: the developer's chat's own draft (2026-11-29-settings-chat.md decision 18) — its result back to its popup; the page's own = st.inv
  async function persistInventory(d0) {
    const I = window.IBInventory; const d = d0 || st.inv; if (!I || !d || !isAdminMe()) return { ok: false, reason: 'forbidden' };
    const r = await I.saveSettings({ firstWarehouse: !!d.firstWarehouse, consolidationAlert: invDay(d.consolidationAlert), photoMax: invDay(d.photoMax), returnWait: invDay(d.returnWait), returnDefault: d.returnDefault });
    if (!d0) { if (!r.ok) fail(r, 'حفظ إعدادات المخزن'); else st.inv = I.settings(); } else if (r.ok && !(st.dirty && st.sec === 'inventory')) st.inv = null;
    return r;
  }
  // ---------- the HR rebuild (the owner 12 Nov — «اعدادات الموارد البشرية تتنقل للاعدادات العامة … ابسط … المهم بس»): «الموارد البشرية» ----------
  // the day (shown), the missing end, the overtime (counted, «لسه شغال؟», who confirms), the pay day and the bonus bar, the leave types and
  // the year's end (paid with December / carried), the holidays, the role managers (0092 — the departments are out). The values are IBHR's settings row «hr» — a draft here
  // (st.hr) that the page's «حفظ» sends; the lists are written at once from their popups (the admin)
  const HR_KEYS = ['autoMissing', 'countOT', 'presence', 'presenceEvery', 'confirmBy', 'payDay', 'bonusMin', 'leaveYearEnd', 'workDays', 'workFrom', 'workTo', 'dayDivisor', 'schedules', 'evalRules', 'annualLeave', 'leaveSat'];
  const hrDay = (v) => { const n = Number(String(v == null ? '' : v).trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };
  const hrSpan = (a, b) => { const HR = window.IBHR; return HR && HR.span ? HR.span(a, b) : null; };
  const leaveOk = (v) => { const n = Number(String(v == null ? '' : v).trim()); return String(v == null ? '' : v).trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 365 && Math.round(n * 2) === n * 2; };
  const alOf = (d) => (d.annualLeave && typeof d.annualLeave === 'object' ? d.annualLeave : (d.annualLeave = window.IBHR && window.IBHR.annualLeave ? window.IBHR.annualLeave(d.annualLeave) : { employee: 20, manager: 24 }));
  const hrValid = () => !st.hr || (leaveOk(alOf(st.hr).employee) && leaveOk(alOf(st.hr).manager) && hrDay(st.hr.payDay) != null && hrSpan(st.hr.workFrom, st.hr.workTo) != null && Array.isArray(st.hr.workDays) && st.hr.workDays.length > 0 && !evalErr(st.hr.evalRules));
  /* the meeting of 23 Nov phase 7 (0155): the evaluation's rules — the team's items, a role's own items, the point, the bands; what is wrong (one line) or null */
  const evalErr = (r) => { const ER = window.IBEvalRules; if (!ER || !r) return null; const e = ER.itemsError(r.items); if (e) return 'بنود كل الفريق: ' + e;
    for (const id of Object.keys(r.roles || {})) { const x = ER.itemsError(r.roles[id]); if (x) return 'بنود «' + ((hrRoles().find((q) => q.id === id) || {}).name || id) + '»: ' + x; }
    if (!ER.pointOk(Number(r.point))) return 'قيمة النقطة من 1% لـ 20%'; const a = ER.actionsError(r.actions); return a ? 'الإجراءات: ' + a : null; };
  const evalDraft = (v) => { const ER = window.IBEvalRules; const cur = v && typeof v === 'object' ? v : {}; const base = ER.rulesOf(cur, null); const roles = {};
    Object.keys(cur.roles || {}).forEach((id) => { if (ER.itemsOk(cur.roles[id])) roles[id] = JSON.parse(JSON.stringify(cur.roles[id])); });
    return { items: base.items, roles, point: base.point, actions: base.actions }; };
  async function persistHr(d0) { // d0: the chat's own draft (decision 18) — its result back to its popup; the page's own = st.hr
    const HR = window.IBHR; const d = d0 || st.hr; if (!HR || !d || !isAdminMe()) return { ok: false, reason: 'forbidden' };
    const patch = {}; HR_KEYS.forEach((k) => { patch[k] = d[k]; }); patch.payDay = hrDay(d.payDay); patch.bonusMin = Number(d.bonusMin) || 3; patch.presenceEvery = Number(d.presenceEvery) || 120;
    if (d.evalRules) patch.evalRules = { items: d.evalRules.items.map((i) => Object.assign({}, i, { name: String(i.name).trim(), weight: Number(i.weight) })), roles: Object.fromEntries(Object.entries(d.evalRules.roles || {}).map(([k, l]) => [k, l.map((i) => Object.assign({}, i, { name: String(i.name).trim(), weight: Number(i.weight) }))])),
      point: Number(d.evalRules.point), actions: d.evalRules.actions.map((a) => ({ min: Number(a.min), kinds: a.kinds.slice() })) };
    patch.dayDivisor = Number(d.dayDivisor) || 24; patch.workDays = (d.workDays || []).map(Number).sort(); patch.schedules = { role: Object.assign({}, (d.schedules || {}).role), member: Object.assign({}, (d.schedules || {}).member) };
    // Safwat 13 Dec («رصيد الإجازات السنوي للموظفين و المديرين»): a group's number typed in its field is written on every member of that
    // group — a save that never touched them leaves the members' own days as they are
    const AL = HR.annualLeave ? HR.annualLeave(d.annualLeave) : { employee: 20, manager: 24 }; patch.leaveSat = !!d.leaveSat; patch.annualLeave = AL;
    const touched = d.alTouched || {}; const spread = touched.employee || touched.manager ? { employee: touched.employee ? AL.employee : null, manager: touched.manager ? AL.manager : null } : null;
    const r = await HR.saveSettings(patch);
    if (r.ok) d.alTouched = null;
    if (!d0) { if (!r.ok) fail(r, 'حفظ إعدادات الموارد البشرية'); else { st.hr = null; if (st.sec === 'hr') R(); } } else if (r.ok && !(st.dirty && st.sec === 'hr')) st.hr = null;
    if (r.ok && spread && HR.leaveDaysAll) { const x = await HR.leaveDaysAll(spread);
      if (x.ok) K.toast('رصيد الإجازات السنوي اتحدّث — ' + [spread.employee != null ? x.employees + ' موظف على ' + spread.employee + ' يوم' : '', spread.manager != null ? x.managers + ' مدير على ' + spread.manager + ' يوم' : ''].filter(Boolean).join(' · '), 'success'); else fail(x, 'رصيد الإجازات'); }
    return r;
  }
  // the HR settings as a draft: the page's st.hr, or the chat's one setting (2026-11-29-settings-chat.md decision 18)
  function hrDraftOf() { const HR = window.IBHR; const v = HR.settings(); const d = {}; HR_KEYS.forEach((k) => { d[k] = v[k]; }); d.workDays = HR.workDays(); d.evalRules = window.IBEvalRules ? evalDraft(v.evalRules) : null; d.schedules = { role: Object.assign({}, (v.schedules || {}).role), member: Object.assign({}, (v.schedules || {}).member) }; return d; }
  // Safwat 13 Dec («هنا محتاجين نضيف رصيد الاجازات السنوي للموظفين و المديرين»): two numbers at the head of «الإجازات» — the yearly days of
  // the employees and of the managers; «حفظ» writes a changed one on every member of its group, and a new member starts on it
  function annualLeaveRow(d, ro) {
    const HR = window.IBHR; const al = alOf(d); const L = (HR.everyone ? HR.everyone() : HR.team()).filter((m) => m && m.uid && m.status !== 'inactive');
    const grp = (k) => L.filter((m) => (HR.isManager ? HR.isManager(m) : false) === (k === 'manager'));
    const field = (k, label) => { const G = grp(k); const off = G.filter((m) => Number(m.leave) !== Number(al[k])).length;
      return U.TextInput({ id: 'hs-annual-' + (k === 'manager' ? 'mgr' : 'emp'), label, value: String(al[k]), inputmode: 'decimal', suffix: 'يوم', disabled: ro,
        error: leaveOk(al[k]) ? null : 'من 0 لـ 365 يوم (نص يوم مسموح)',
        help: G.length + (k === 'manager' ? ' مدير' : ' موظف') + (off ? ' · ' + off + ' رصيدهم دلوقتي غير كده' : ''),
        onInput: (v) => { al[k] = v; d.alTouched = Object.assign({}, d.alTouched, { [k]: true }); } }); };
    return h('div', { class: 'hs-annual', 'data-hs-annual': '' }, h('b', null, 'رصيد الإجازات السنوي'),
      K.two(field('employee', 'الموظفين'), field('manager', 'المديرين')),
      // Safwat 13 Dec: a Saturday inside a leave comes off the balance or not — 0252 (hr_leave_sat) counts it the same way
      h('div', { 'data-hs-leave-sat': '' }, K.Switch({ id: 'hs-leave-sat', label: 'السبت محسوب من الإجازة', checked: !!d.leaveSat, disabled: ro,
        help: d.leaveSat ? 'أي سبت جوه إجازة متوافق عليها بيتخصم من الرصيد.' : 'السبت مابيتخصمش من رصيد الإجازة — إلا لو يوم شغل للموظف في «وقت عمل مخصص».', onChange: (v) => { d.leaveSat = !!v; R(); } })),
      note('بيتطبّق على كل موظف أو مدير أول ما تضغط «حفظ» (المدير = مستوى «مدير» في دوره أو الأدمن)، والعضو الجديد بياخد رصيد مجموعته — والإجازة المتوافق عليها بتتخصم منه لوحدها.'));
  }
  function hrSec() {
    const HR = window.IBHR; if (!HR) return [U.InlineNote({ kind: 'warning', children: 'إعدادات الموارد البشرية مش متاحة دلوقتي — جرّب تحدّث الصفحة.' })];
    if (!st.hr) st.hr = hrDraftOf();
    const d = st.hr; const D = HR.data; const ro = !isAdminMe(); const done = (r, ok) => { if (r && r.ok) K.toast(ok, 'success'); else fail(r); R(); };
    const sw = (k, label, help) => K.Switch({ id: 'hs-' + k, label, help, checked: !!d[k], disabled: ro, onChange: (v) => { d[k] = v; R(); } });
    const holidays = D.holidays || []; const types = D.leaveTypes || [];
    return [h('div', { class: 'set-narrow', 'data-hr-settings': '' },
      roleManagersSec(ro, done),
      ...hrHoursSecs(d, ro),
      K.Section('الانصراف الناقص', [sw('autoMissing', 'انصراف ناقص تلقائي', 'الجلسة اللي ما اتقفلتش لحد آخر اليوم بتتعلّم «انصراف ناقص»')]),
      K.Section('الأوفر تايم', [sw('countOT', 'احتساب الأوفر تايم', 'لما يتقفل الساعات بتتسجل بس ومابتدخلش المرتب'), sw('presence', 'تأكيد التواجد في الأوفر تايم', 'سؤال «لسه شغال؟» في الوقت الإضافي — مفيش رد خلال دقيقة، أو السيستم مقفول، = الدوام بيتقفل على ميعاد السؤال'),
        d.presence ? U.Select({ id: 'hs-every', label: 'كل قد إيه', disabled: ro, options: [60, 120, 180, 240].map((x) => ({ value: String(x), label: x === 60 ? 'كل ساعة' : x === 120 ? 'كل ساعتين' : 'كل ' + x / 60 + ' ساعات' })), value: String(d.presenceEvery || 120), onChange: (v) => { d.presenceEvery = Number(v); R(); } }) : null,
        U.Select({ id: 'hs-who', label: 'مين بيأكد الأوفر تايم', disabled: ro, options: [{ value: 'المدير المباشر', label: 'المدير المباشر ← الأدمن بعد 24 ساعة' }, { value: 'الأدمن', label: 'الأدمن على طول' }], value: d.confirmBy || 'المدير المباشر', onChange: (v) => { d.confirmBy = v; R(); } })]),
      K.Section('المرتبات', [U.TextInput({ id: 'hs-payday', label: 'يوم الصرف', value: String(d.payDay == null ? '' : d.payDay), inputmode: 'numeric', disabled: ro, help: 'تحويل المرتب قبل اليوم ده = «تحويل مبكر» لازم له سبب (الشهر القصير = آخر يوم فيه)', onInput: (v) => { d.payDay = v; } }),
        note('البونص = الجزء المحجوز من المرتب كل شهر، بيتصرف مع آخر شهر في الربع بنسبة من تقييم كل شهر — القواعد تحت.')]),
      evalSec(d, ro),
      K.Section('الإجازات', [annualLeaveRow(d, ro), types.length ? U.Table({ cls: 'mini-table', headers: ['النوع', 'الرصيد السنوي', 'بأجر', 'بتخصم من الرصيد', 'الموافقة'], rows: types.map((x) => [x.name, x.days, x.paid, x.deducts ? 'أيوه' : 'لأ', x.approval]) }) : null,
        ro ? vrow('رصيد الإجازات الباقي آخر السنة', null, h('b', null, d.leaveYearEnd === 'carry' ? 'يترحّل للسنة الجديدة' : 'يتصرف مع مرتب ديسمبر'))
          : K.Radios({ label: 'رصيد الإجازات الباقي آخر السنة', value: d.leaveYearEnd || 'pay', onChange: (v) => { d.leaveYearEnd = v; R(); }, options: [{ value: 'pay', label: 'يتصرف مع مرتب ديسمبر — كل يوم باقي بسعر اليوم (مقترح)' }, { value: 'carry', label: 'يترحّل ويتضاف لرصيد السنة الجديدة' }] }),
        note('الإجازة لما تتوافق في «طلبات الفريق» بتتخصم من رصيد العضو لوحدها.')], ro ? null : [Button({ size: 'sm', label: '+ نوع إجازة', attrs: { 'data-hs-leave': '' }, onClick: () => hrLeaveType(done) })], { th: false }),
      K.Section('العطلات الرسمية', holidays.length ? U.Table({ cls: 'mini-table', headers: ['العطلة', 'التاريخ', 'الأيام', 'الحالة', ''], rows: holidays.map((x) => [x.name, K.dlabel(x.date), String(x.days), K.Tag(x.status === 'مؤكد' ? 'success' : 'orange', x.status === 'مؤكد' ? 'مؤكد' : 'متوقع'),
        ro ? '' : x.status !== 'مؤكد' ? Button({ type: 'text', size: 'sm', label: 'أكّده', onClick: () => HR.holidayConfirm(x.dbId).then((r) => done(r, 'اتأكدت العطلة')) }) : K.RowMenu([{ label: 'حذف', icon: 'close', danger: true, run: () => K.confirm({ title: 'حذف العطلة', text: 'هتتشال «' + x.name + '» من التقويم وحساب الإجازات.', okType: 'danger', okLabel: 'حذف', onOk: () => HR.holidayDelete(x.dbId).then((r) => done(r, 'اتحذفت العطلة')) }) }], 'إجراءات ' + x.name)]) })
        : K.Empty('مفيش عطلات', 'ضيف العطلات الرسمية عشان متتحسبش غياب.'), ro ? null : [Button({ size: 'sm', label: '+ عطلة', attrs: { 'data-hs-holiday': '' }, onClick: () => hrHoliday(done) })]),
      ro ? note('الإعدادات دي للأدمن بس — بتظهرلك قراية.') : null)];
  }
  // ---------- the meeting of 23 Nov phase 7 (0155): «قواعد التقييم والبونص» — the items (the team's and a role's own), the point, the bands ----------
  // A draft in st.hr.evalRules that the page's «حفظ» sends (the row «hr».evalRules — the server reads the same: hr_eval_rules_of); a
  // change reaches the new evaluations only (each keeps the rules it was made with)
  const EVAL_KINDS = [['warning', 'إنذار'], ['meeting', 'ميتنج فردي'], ['note', 'ملاحظة'], ['reward', 'مكافأة إضافية']];
  function evalSec(d, ro) {
    const ER = window.IBEvalRules; if (!ER || !d.evalRules) return null; const r = d.evalRules; const roles = hrRoles();
    const sel = st.evalRole && (st.evalRole === '' || roles.some((x) => x.id === st.evalRole)) ? st.evalRole : '';
    const own = sel ? r.roles[sel] || null : r.items; const list = own || r.items; const err = ER.itemsError(list);
    const sum = list.reduce((n, i) => n + (Number(i.weight) || 0), 0);
    /* the kit's TextInput has no change / aria-label: the draft follows each key, the page draws on leaving the field */
    const tin = (o) => { const el = U.TextInput(o); const inp = el.querySelector ? el.querySelector('input') : null; if (inp) { if (o.aria) inp.setAttribute('aria-label', o.aria); inp.addEventListener('change', () => R()); } return el; };
    const numIn = (id, label, val, on, opts) => tin(Object.assign({ id, label, value: String(val == null ? '' : val), inputmode: 'decimal', disabled: ro, onInput: (v) => on(Number(String(v).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)))) }, opts || {}));
    const rows = list.map((i, n) => [ro || i.auto || !own ? h('span', null, i.name, i.auto ? h('small', { class: 'help' }, ' (تلقائي)') : null)
        : tin({ id: 'hs-ev-n-' + n, label: '', aria: 'اسم البند', value: i.name, disabled: ro, onInput: (v) => { i.name = v; } }),
      ro || !own ? K.Num(i.weight + '%') : numIn('hs-ev-w-' + n, '', i.weight, (v) => { i.weight = v; }, { aria: 'وزن ' + i.name, suffix: '%' }),
      ro || !own || i.auto ? '' : Button({ type: 'text', size: 'sm', label: 'حذف', attrs: { 'data-hs-ev-del': String(n) }, onClick: () => { own.splice(n, 1); R(); } })]);
    const ex = ER.score({ comm: 5, perf: 3 }, 4, ER.DEFAULT);
    return K.Section('قواعد التقييم والبونص', [
      U.Select({ id: 'hs-ev-role', label: 'البنود لـ', options: [{ value: '', label: 'كل الفريق' }].concat(roles.map((x) => ({ value: x.id, label: x.name + (r.roles[x.id] ? ' — بنود خاصة' : '') }))), value: sel, onChange: (v) => { st.evalRole = v; R(); } }),
      sel && !own ? h('div', { class: 'row-acts', 'data-hs-ev-same': '' }, h('span', { class: 't-small help' }, 'الدور ده بياخد بنود كل الفريق.'), ro ? null : Button({ size: 'sm', label: 'اعمل بنود خاصة بالدور ده', attrs: { 'data-hs-ev-own': '' }, onClick: () => { r.roles[sel] = JSON.parse(JSON.stringify(r.items)); R(); } })) : null,
      U.Table({ cls: 'mini-table', headers: ['البند', 'الوزن', ''], rows }),
      h('div', { class: 'row-acts', 'data-hs-ev-sum': String(sum) }, h('span', { class: 't-small' + (err ? ' error' : ''), role: err ? 'alert' : null }, err || U.num('مجموع الأوزان ' + sum + '% ✓')),
        !ro && own && list.length < ER.MAX_ITEMS ? Button({ size: 'sm', label: '+ بند', attrs: { 'data-hs-ev-add': '' }, onClick: () => { own.push({ id: ER.newId(own), name: '', weight: 0 }); R(); } }) : null,
        !ro && sel && own ? Button({ size: 'sm', type: 'text', label: 'رجّعه زي كل الفريق', attrs: { 'data-hs-ev-reset': '' }, onClick: () => { delete r.roles[sel]; R(); } }) : null),
      numIn('hs-ev-point', 'كل نقطة في التقييم = كام % من البونص', r.point, (v) => { r.point = v; }, { help: 'من 1% لـ 20% — 20% يعني 5 من 5 = كل المحجوز' }),
      h('div', { 'data-hs-ev-actions': '' }, h('span', { class: 'flabel' }, 'الإجراءات حسب النتيجة'),
        U.Table({ cls: 'mini-table', headers: ['من', 'لحد', 'الإجراء', ''], rows: r.actions.map((a, n) => [n === 0 ? K.Num('0') : ro ? K.Num(String(a.min)) : numIn('hs-ev-min-' + n, '', a.min, (v) => { a.min = v; }, { aria: 'بداية الشريحة' }),
          n + 1 < r.actions.length ? h('span', { class: 't-small' }, U.num('أقل من ' + r.actions[n + 1].min)) : h('span', { class: 't-small' }, '5'),
          h('div', { class: 'cb-group' }, EVAL_KINDS.map(([k, l]) => K.Checkbox({ label: l, checked: a.kinds.includes(k), disabled: ro, onChange: (v) => { a.kinds = v ? a.kinds.concat(k) : a.kinds.filter((x) => x !== k); R(); } }))),
          ro || n === 0 ? '' : Button({ type: 'text', size: 'sm', label: 'حذف', onClick: () => { r.actions.splice(n, 1); R(); } })]) }),
        ro || r.actions.length >= ER.MAX_BANDS ? null : Button({ size: 'sm', label: '+ شريحة', attrs: { 'data-hs-ev-band': '' }, onClick: () => { const last = r.actions[r.actions.length - 1]; r.actions.push({ min: Math.min(5, (Number(last.min) || 0) + 0.5), kinds: [] }); R(); } })),
      (() => { const e = evalErr(r); return e && !String(e).startsWith('بنود') ? U.InlineNote({ kind: 'error', children: e }) : null; })(),
      note(U.num('التقييم من 1 لـ 5 على البنود دي بأوزانها، والنتيجة = متوسط مرجّح من غير تقريب. البونص = النتيجة × قيمة النقطة من المبلغ المحجوز — مثال بالقواعد الافتراضية: حضور 4 · تواصل 5 · أداء 3 = ' + ex + ' = ' + ER.pct(ex, ER.DEFAULT) + '% من المحجوز. الإجراء بيوصل تنبيه للمدير المباشر جاهز (ميتنج / ملاحظة / مكافأة) — مفيش فلوس بتتدفع لوحدها. أي تعديل هنا بيسري على التقييمات الجديدة بس.'))], null, { th: false });
  }
  // ---------- owner batch 14 Nov decision 7 (0087): the work days, the official hours, the day rate and a custom time per role / member (0092) ----------
  // A draft in st.hr that the page's «حفظ» sends (IBHR.saveSettings → the row «hr»); the server reads the same keys (hr_work_dows /
  // hr_schedule / hr_day_minutes / hr_day_divisor): the overtime starts past the member's day, the clock reminds at its start, no lateness.
  const WEEK = [[6, 'السبت'], [7, 'الأحد'], [1, 'الاتنين'], [2, 'التلات'], [3, 'الأربع'], [4, 'الخميس'], [5, 'الجمعة']];
  // owner batch 2 decision 7: a custom time's own work days (none = the official ones); the server reads them (0101 hr_member_dows)
  const cleanDays = (v) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((x) => Number.isInteger(x) && x >= 1 && x <= 7))] : []);
  const daysLabel = (v) => { const L = cleanDays(v); return L.length ? WEEK.filter(([n]) => L.includes(n)).map(([, l]) => l).join('، ') : 'أيام الشغل الرسمية'; };
  const HALF_HOURS = Array.from({ length: 48 }, (_, i) => String(Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'));
  const hrsLabel = (min) => (min == null ? '—' : (min % 60 ? (min / 60).toFixed(1) : String(min / 60)) + ' ساعات');
  const timeSel = (id, label, value, on, ro) => U.Select({ id, label, disabled: ro, options: HALF_HOURS.map((x) => ({ value: x, label: K.t12(x) })), value: HALF_HOURS.includes(value) ? value : '09:00', onChange: (v) => { on(v); R(); } });
  function hrHoursSecs(d, ro) {
    const HR = window.IBHR; const days = d.workDays || []; const dm = hrSpan(d.workFrom, d.workTo); const div = Number(d.dayDivisor) || 24;
    const sc = d.schedules || (d.schedules = { role: {}, member: {} }); sc.role = sc.role || {}; sc.member = sc.member || {};
    const people = (HR.everyone ? HR.everyone() : HR.team ? HR.team() : []).filter((m) => m && m.uid);
    const nameOf = (uid) => (people.find((m) => m.uid === uid) || {}).name || 'عضو';
    const rows = Object.keys(sc.role).map((k) => ['role', k]).concat(Object.keys(sc.member).map((k) => ['member', k]));
    // decision 4 (13 Dec): a time per line in each cell — its days, from, to and hours side by side
    const custom = rows.length ? U.Table({ cls: 'mini-table hs-sched-tbl', headers: ['لمين', 'أيام الشغل', 'من', 'لحد', 'ساعات اليوم', ''], rows: rows.map(([kind, key]) => { const x = sc[kind][key] || {}; const T = slotsOf(x);
      const col = (f) => (T.length > 1 ? h('div', { class: 'hs-lines' }, T.map((t) => h('span', null, f(t)))) : f(T[0]));
      return [h('span', { 'data-hs-sched': kind + ':' + key }, kind === 'role' ? 'دور ' + hrRoleName(key) : nameOf(key)), h('span', { 'data-hs-sched-days': kind + ':' + key }, T.length > 1 ? col((t) => daysLabel(t.days)) : daysLabel(x.days)), col((t) => K.t12(t.from)), col((t) => K.t12(t.to)), col((t) => hrsLabel(hrSpan(t.from, t.to))), ro ? '' : K.RowMenu([
        { label: 'تعديل', icon: 'sliders', run: () => hrSchedule(d, kind, key) },
        { label: 'حذف', icon: 'close', danger: true, run: () => { delete sc[kind][key]; st.dirty = true; R(); } }], 'إجراءات ' + key)]; }) })
      : K.Empty('مفيش أوقات مخصصة', 'كل الفريق على ساعات العمل الرسمية.');
    return [K.Section('أيام وساعات العمل', [
      h('div', { class: 'set-row hs-days', 'data-hs-days': '' }, h('div', null, h('b', null, 'أيام الشغل'), h('div', { class: 't-small help' }, 'الأيام اللي مش متعلّمة راحة — الشغل فيها أو في عطلة باليوم بيومين')),
        h('div', { class: 'chips' }, WEEK.map(([n, l]) => h('button', { type: 'button', class: 'chip' + (days.includes(n) ? ' on' : ''), role: 'checkbox', 'aria-checked': String(days.includes(n)), disabled: ro, 'data-hs-day': String(n),
          onClick: () => { const next = days.includes(n) ? days.filter((x) => x !== n) : days.concat([n]); if (!next.length) return K.toast('لازم يوم شغل واحد على الأقل', 'error'); d.workDays = next; R(); } }, l)))),
      K.two(timeSel('hs-from', 'ساعات العمل الرسمية — من', d.workFrom, (v) => { d.workFrom = v; }, ro), timeSel('hs-to', 'لحد', d.workTo, (v) => { d.workTo = v; }, ro)),
      dm == null ? U.InlineNote({ kind: 'warning', children: 'الوقت لازم يكون من ساعة لـ 16 ساعة.' }) : vrow('ساعات اليوم', 'الدوام مرن: أكتر من جلسة في اليوم والساعات بتتجمع، ومفيش تأخير — الأوفر تايم بعد الساعات دي، و«ابدأ الدوام» بيفكّر على ميعاد البداية', h('b', { 'data-hs-hours': '' }, hrsLabel(dm))),
      U.Select({ id: 'hs-div', label: 'سعر اليوم = المرتب ÷', disabled: ro, options: Array.from({ length: 12 }, (_, i) => 20 + i).map((x) => ({ value: String(x), label: x + ' يوم' })), value: String(div), onChange: (v) => { d.dayDivisor = Number(v); R(); }, help: 'سعر الساعة = سعر اليوم ÷ ساعات يوم الموظف — يوم الإجازة من غير أجر وسعر يوم الراحة (×2) والرصيد في ديسمبر بيتحسبوا بيه' })], null, { th: false }),
      K.Section('أوقات عمل مخصصة', [custom, note('الموظف اللي له وقت مخصص بياخده، وإلا وقت دوره الأساسي، وإلا ساعات العمل الرسمية.')], ro ? null : [Button({ size: 'sm', label: '+ وقت عمل مخصص', attrs: { 'data-hs-sched-add': '' }, onClick: () => hrSchedule(d) })], { th: false })];
  }
  // `after`: the developer's chat (decision 18) saves its own draft at once — the page's = its draft until «حفظ»
  // Safwat 13 Dec (docs/superpowers/plans/2026-12-13-money-totals.md decision 4 — «اضيف وقت و احدد ايام الاسبوع و اضيف وقت تاني و احدد فيه
  // ايام تانيه»): a custom work time holds one time or more, each with its own days (a day in one time only). Saved as { from, to, days,
  // slots? } — from / to = the first time and days = every time's days (0101 / 0092 read it as before), slots when there are two or more (0251).
  const slotsOf = (x) => { const L = x && Array.isArray(x.slots) ? x.slots.filter((t) => t && hrSpan(t.from, t.to) != null) : [];
    return L.length >= 2 ? L.map((t) => ({ from: t.from, to: t.to, days: cleanDays(t.days) })) : [{ from: (x && x.from) || '', to: (x && x.to) || '', days: cleanDays(x && x.days) }]; };
  const slotLine = (t) => daysLabel(t.days) + ' · ' + K.t12(t.from) + ' – ' + K.t12(t.to);
  const schedLine = (x) => slotsOf(x).map(slotLine).join(' / ');
  function hrSchedule(d, kind0, key0, after) {
    const HR = window.IBHR; const sc = d.schedules; const roles = hrRoles(); const people = (HR.everyone ? HR.everyone() : HR.team()).filter((m) => m && m.uid && m.status !== 'inactive');
    const cur = kind0 ? sc[kind0][key0] || {} : {};
    const first = slotsOf(cur).map((t) => ({ from: t.from || d.workFrom || '09:00', to: t.to || d.workTo || '17:00', days: t.days }));
    const hoursOpt = HALF_HOURS.map((x) => ({ value: x, label: K.t12(x) }));
    K.form({ title: kind0 ? 'تعديل وقت العمل' : 'وقت عمل مخصص', values: { kind: kind0 || 'role', role: kind0 === 'role' ? key0 : (roles[0] || {}).id || '', member: kind0 === 'member' ? key0 : '', slots: first },
      fields: (f, e, set) => {
        const L = f.slots; const many = L.length > 1;
        const put = (i, k, v) => set('slots', L.map((t, n) => (n === i ? Object.assign({}, t, { [k]: v }) : t)), true);
        const takenBy = (day, i) => L.findIndex((t, n) => n !== i && t.days.includes(day));
        const used = new Set(); L.forEach((t) => t.days.forEach((x) => used.add(x)));
        const weekMin = L.reduce((n, t) => n + (hrSpan(t.from, t.to) || 0) * (t.days.length || (many ? 0 : (d.workDays || []).length)), 0);
        const slotCard = (t, i) => { const sfx = i ? '-' + i : ''; const mins = hrSpan(t.from, t.to);
          return h('div', { class: 'hs-slot', 'data-hs-slot': String(i) },
            h('div', { class: 'hs-slot-h' }, h('b', null, many ? 'الوقت ' + (i + 1) : 'الوقت'), h('span', { class: 'hs-slot-hrs', 'data-hs-s-hours': '' }, 'ساعات اليوم: ' + hrsLabel(mins)),
              many ? h('button', { type: 'button', class: 'icon-btn sm hs-slot-x', 'aria-label': 'شيل الوقت ' + (i + 1), 'data-hs-slot-del': String(i), onClick: () => set('slots', L.filter((x, n) => n !== i), true) }, U.Icon('close', 'sm')) : null),
            K.two(U.Select({ id: 'hs-s-from' + sfx, label: 'من', options: hoursOpt, value: t.from, search: false, onChange: (v) => put(i, 'from', v) }),
              U.Select({ id: 'hs-s-to' + sfx, label: 'لحد', options: hoursOpt, value: t.to, search: false, onChange: (v) => put(i, 'to', v) })),
            e['t' + i] ? h('div', { class: 'err-msg', role: 'alert' }, e['t' + i]) : null,
            h('div', { class: 'field', 'data-hs-s-days': '' }, h('span', { class: 'flabel', id: 'hs-s-days-l' + sfx }, 'أيام الشغل'),
              h('div', { class: 'chips', role: 'group', 'aria-labelledby': 'hs-s-days-l' + sfx }, WEEK.map(([n, l]) => { const by = takenBy(n, i); const on = t.days.includes(n);
                return h('button', { type: 'button', class: 'chip' + (by >= 0 ? ' hs-taken' : ''), role: 'checkbox', 'aria-checked': String(on), 'data-hs-s-day': String(n), disabled: by >= 0,
                  title: by >= 0 ? 'في الوقت ' + (by + 1) : null, onClick: () => put(i, 'days', on ? t.days.filter((x) => x !== n) : t.days.concat([n])) }, l); })),
              h('div', { class: 'help' }, t.days.length ? 'بيشتغل: ' + daysLabel(t.days) + (many ? '' : ' — والباقي راحة (الشغل فيه باليوم بيومين)') : many ? 'اختار أيام الوقت ده' : 'من غير اختيار = أيام الشغل الرسمية'),
              e['d' + i] ? h('div', { class: 'err-msg', role: 'alert' }, e['d' + i]) : null)); };
        return [kind0 ? null : K.Radios({ label: 'لمين', value: f.kind, onChange: (v) => set('kind', v, true), options: [{ value: 'role', label: 'دور' }, { value: 'member', label: 'موظف' }] }),
          f.kind === 'role' ? U.Select({ id: 'hs-s-role', label: 'الدور', disabled: !!kind0, options: roles.map((x) => ({ value: x.id, label: x.name })), value: f.role, onChange: (v) => set('role', v, true) })
            : U.Select({ id: 'hs-s-member', label: 'الموظف', disabled: !!kind0, options: [{ value: '', label: '— اختار —' }].concat(people.map((m) => ({ value: m.uid, label: m.name + (m.role ? ' — ' + m.role : '') }))), value: f.member, onChange: (v) => set('member', v, true) }),
          e.who ? h('div', { class: 'err-msg', role: 'alert' }, e.who) : null,
          h('div', { class: 'hs-slots', 'data-hs-slots': '' }, L.map(slotCard)),
          L.length < 7 && used.size < 7 ? h('div', { class: 'hs-slot-add' }, Button({ size: 'sm', type: 'text', icon: 'plus', label: 'إضافة وقت تاني بأيام تانية', attrs: { 'data-hs-slot-add': '' },
            onClick: () => { const last = L[L.length - 1] || {}; set('slots', L.concat([{ from: last.to && hrSpan(last.to, '22:00') != null ? last.to : '18:00', to: '22:00', days: [] }]), true); } })) : null,
          many ? h('div', { class: 'hs-week', 'data-hs-week': '' }, U.Icon('calendar', 'sm'), h('span', null, 'الأسبوع: ' + used.size + ' أيام شغل · ' + hrsLabel(weekMin) + (used.size < 7 ? ' · راحة: ' + WEEK.filter(([n]) => !used.has(n)).map(([, l]) => l).join('، ') : ''))) : null].filter(Boolean); },
      validate: (f) => { const e = {}; const key = f.kind === 'role' ? f.role : f.member; if (!key) e.who = f.kind === 'role' ? 'اختار الدور' : 'اختار الموظف';
        const many = f.slots.length > 1;
        f.slots.forEach((t, i) => { if (hrSpan(t.from, t.to) == null) e['t' + i] = 'الوقت لازم يكون من ساعة لـ 16 ساعة'; if (many && !t.days.length) e['d' + i] = 'اختار يوم واحد على الأقل للوقت ده'; });
        return e; },
      submitLabel: kind0 ? 'تم' : 'إضافة', submit: (f) => { const key = f.kind === 'role' ? f.role : f.member;
        const L = f.slots.map((t) => ({ from: t.from, to: t.to, days: cleanDays(t.days).sort((a, b) => a - b) }));
        const all = cleanDays([].concat(...L.map((t) => t.days))).sort((a, b) => a - b);
        sc[f.kind][key] = Object.assign({ from: L[0].from, to: L[0].to }, all.length ? { days: all } : {}, L.length > 1 ? { slots: L } : {});
        if (after) after(); else { st.dirty = true; R(); } } });
  }
  function hrHoliday(done, pre) { // pre: what the chat was told (decision 18)
    K.form({ title: 'إضافة عطلة', values: Object.assign({ days: '1', kind: 'هجري' }, pre && pre.name ? { name: pre.name } : {}), fields: (f, e, set) => [K.field.text('name', 'اسم العطلة', f, e, set, { required: true }), K.two(K.field.date('date', 'أول يوم', f, e, set, { required: true }), K.field.select('days', 'عدد الأيام', ['1', '2', '3', '4', '5'], f, e, set)), K.field.select('kind', 'النوع', ['هجري', 'ميلادي · سنوي', 'استثنائية'], f, e, set)],
      validate: (f) => K.req(f, ['name', 'date']), submitLabel: 'إضافة', submit: (f, md) => { window.IBHR.holidayAdd({ name: f.name, date: f.date, days: Number(f.days), kind: f.kind, status: f.kind === 'هجري' ? 'متوقع' : 'مؤكد' }).then((r) => { if (r.ok) md.close(); done(r, 'اتضافت العطلة'); }); return false; } });
  }
  function hrLeaveType(done, pre) {
    K.form({ title: 'نوع إجازة', values: Object.assign({ paid: 'نعم', approval: 'المدير المباشر', deducts: 'no' }, pre && pre.name ? { name: pre.name } : {}), fields: (f, e, set) => [K.two(K.field.text('name', 'الاسم', f, e, set, { required: true }), K.field.text('days', 'الرصيد السنوي', f, e, set, { required: true, placeholder: 'مثلاً: 3 أيام' })),
      K.Radios({ label: 'بأجر؟', value: f.paid, onChange: (v) => set('paid', v, true), options: [{ value: 'نعم', label: 'نعم' }, { value: 'لا', label: 'لا (اليوم ÷ 24 من المرتب)' }] }), K.Radios({ label: 'بتخصم من رصيد الإجازات السنوي؟', value: f.deducts, onChange: (v) => set('deducts', v, true), options: [{ value: 'yes', label: 'أيوه' }, { value: 'no', label: 'لأ' }] }),
      K.field.select('approval', 'الموافقة', ['المدير المباشر', 'الأدمن'], f, e, set)],
      validate: (f) => K.req(f, ['name', 'days']), submitLabel: 'إضافة', submit: (f, md) => { window.IBHR.leaveTypeAdd({ name: f.name, days: f.days, paid: f.paid, approval: f.approval, deducts: f.deducts === 'yes' }).then((r) => { if (r.ok) md.close(); done(r, 'اتضاف نوع الإجازة'); }); return false; } });
  }
  // ---------- owner batch 14 Nov decision 16 (0092): the departments out — «مديري الأدوار» ----------
  // a role's manager is the direct manager of every member of it (unless one was set by hand in his file): he sees them in HR (with
  // «الموارد البشرية» P or more), approves their leaves and overtime and rates them. The admin sets it here; it is saved at once.
  const hrRoles = () => (window.IBDirectory && window.IBDirectory.roles ? window.IBDirectory.roles() : []).filter((r) => r && !r.hidden).sort((a, b) => (a.sort || 0) - (b.sort || 0));
  const hrRoleName = (id) => (hrRoles().find((r) => r.id === id) || {}).name || id;
  function roleManagersSec(ro, done) {
    const HR = window.IBHR; const people = ((window.IBDirectory && window.IBDirectory.members && window.IBDirectory.members()) || []).filter((m) => m && m.uid && (!m.status || m.status === 'active'));
    const roles = hrRoles(); const nameOf = (uid) => (people.find((m) => m.uid === uid) || {}).name || '—';
    const rows = roles.map((r) => { const count = people.filter((m) => m.roleId === r.id).length;
      const pick = ro ? h('span', null, r.manager_id ? nameOf(r.manager_id) : '—')
        : U.Select({ id: 'hs-rm-' + r.id, label: '', 'aria-label': 'مدير دور ' + r.name, options: [{ value: '', label: '— مفيش مدير —' }].concat(people.map((m) => ({ value: m.uid, label: m.name }))), value: r.manager_id || '',
          onChange: (v) => HR.roleManagerSet(r.id, v || null).then((res) => { if (res.ok) K.toast(v ? nameOf(v) + ' بقى مدير «' + r.name + '»' + (res.members ? ' — ' + res.members + ' عضو تحته' : '') : 'دور «' + r.name + '» من غير مدير', 'success'); else fail(res); R(); }) });
      return [h('span', { 'data-rm-role': r.id }, r.name), pick, String(count)]; });
    return K.Section('مديري الأدوار', [roles.length ? U.Table({ cls: 'mini-table', headers: ['الدور', 'مدير الدور', 'الأعضاء'], rows }) : K.Empty('مفيش أدوار', 'الأدوار من «الإعدادات › الفريق والصلاحيات».'),
      note('مدير الدور = «المدير المباشر» لكل أعضاء الدور: بيشوف فريقه في «الموارد البشرية» (لو صلاحيته فيها «جزئي» أو أكتر)، ويوافق على إجازاتهم ووقتهم الإضافي، ويقيّمهم. العضو اللي اتحدد له مدير بإيده من ملفه بيفضل على مديره.')], null, { th: false });
  }
  function section() {
    switch (st.sec) {
      case 'general': return general();
      case 'team': return teamSec();
      case 'integrations': return st.integ === 'woo' ? wooPage() : st.integ === 'wa' ? waPage() : integrations();
      case 'ai': return aiSec();
      case 'quick': return window.IBQuick ? [window.IBQuick.manage(R)] : [];
      case 'makers': return makers();
      case 'inventory': return invSec();
      case 'hr': return hrSec();
      case 'notifications': return notifSec();
      case 'lists': return lists();
      case 'payments': return payments();
      case 'activity': return activity();
      case 'security': return security();
      case 'docs': return docsSec();
      case 'brand': return brandSec();
      default: return data();
    }
  }

  // ---------- عام ----------
  function general() {
    const g = st.draft || C.general; const ed = (k) => (v) => { st.draft = Object.assign({}, st.draft || C.general, { [k]: v }); if (!st.dirty) { st.dirty = true; R(); } };
    const sel = (k, id, label, opts, help) => h('div', null, U.Select({ id, label, required: true, options: opts.map((x) => ({ value: x, label: x })), value: g[k], onChange: (v) => { ed(k)(v); R(); } }), help ? h('div', { class: 't-small help' }, help) : null);
    return [sellSec(), K.Section('بيانات الشركة', [vrow('اللوجو', 'PNG أو SVG · مربع 512×512 · يُستخدم في الفاتورة ورأس الصفحة', h('div', { class: 'acts-inline' }, window.IBLogo.Logo({ tone: 'color', width: 150 }), Button({ size: 'sm', label: 'غيّر اللوجو', onClick: () => { st.sec = 'brand'; try { history.replaceState(null, '', '#settings-brand'); } catch (e) { /* */ } R(); } }))),
        K.two(U.TextInput({ id: 'g-co', label: 'اسم الشركة', required: true, value: g.company, onInput: ed('company') }), U.TextInput({ id: 'g-lg', label: 'الاسم القانوني', value: g.legal, onInput: ed('legal') })),
        K.two(U.TextInput({ id: 'g-em', label: 'إيميل التواصل', required: true, value: g.email, onInput: ed('email') }), U.TextInput({ id: 'g-site', label: 'الموقع الإلكتروني', value: g.site, onInput: ed('site') })),
        K.two(U.TextInput({ id: 'g-ad', label: 'العنوان', value: g.address, onInput: ed('address') }), U.TextInput({ id: 'g-ph', label: 'هاتف الشركة', value: g.phone, onInput: ed('phone') })),
        // ش33 (the owner 16 Nov — «ضيف الحاجات اللي الشركة بتحتاج تسجلها زي البطاقة الضريبية و رقم السجل التجاري»): the company's official numbers
        // (the admin's row «general» only — not in settings_public); the papers themselves stay in «الأوراق الرسمية»
        h('div', { class: 't-label set-sub', 'data-set-legal': '' }, 'البيانات الرسمية'),
        K.two(U.TextInput({ id: 'g-cr', label: 'رقم السجل التجاري', value: g.crNo, dir: 'ltr', onInput: ed('crNo') }), U.TextInput({ id: 'g-cro', label: 'مكتب السجل التجاري', value: g.crOffice, onInput: ed('crOffice') })),
        K.two(U.TextInput({ id: 'g-tax', label: 'رقم البطاقة الضريبية', value: g.taxNo, dir: 'ltr', onInput: ed('taxNo') }), U.TextInput({ id: 'g-taxo', label: 'مأمورية الضرائب', value: g.taxOffice, onInput: ed('taxOffice') })),
        K.two(U.TextInput({ id: 'g-vat', label: 'رقم تسجيل القيمة المضافة', value: g.vatNo, dir: 'ltr', help: 'لو الشركة مسجلة في ضريبة القيمة المضافة', onInput: ed('vatNo') }), U.TextInput({ id: 'g-einv', label: 'كود الفاتورة الإلكترونية (ETA)', value: g.etaCode, dir: 'ltr', help: 'كود النشاط / الفرع على منظومة الفاتورة الإلكترونية', onInput: ed('etaCode') }))], null, { sub: 'بتظهر في الفواتير وإيميلات الفريق وملفات التصدير · الشعار: بيت لكل مبتكر' }),
      // phase 12 T3 (decision 3): no pretend choices — the system runs on Cairo time, Arabic RTL and the pound; these are facts, not settings
      K.Section('اللغة والمنطقة', [vrow('المنطقة الزمنية', 'كل التواريخ والأيام في السيستم والتقارير بتوقيت القاهرة', K.Tag('neutral', '(GMT+2/+3) القاهرة')), vrow('اللغة', 'الواجهة عربي RTL باللهجة المصرية — مفيش نسخة إنجليزية', K.Tag('neutral', 'العربية')),
        vrow('العملة', 'الجنيه المصري في كل الأرقام', K.Tag('neutral', 'ج.م')),
        // ش28 (the owner 16 Nov — «خلي الجزء ده قابل للتعديل و فورمات الوقت يبقي فيها اختيارات نظام ال12 ساعة و نظام ال24 ساعة»): the clock
        // and the tables' dates are real choices (0114 — settings_public hands them to every member; IBKit.t12 / D.formatDateNumeric read them)
        K.two(h('div', { 'data-set-clock': '' }, U.Select({ id: 'g-clock', label: 'تنسيق الوقت', required: true, value: String(g.clock || '12'), options: [{ value: '12', label: 'نظام 12 ساعة — 9:00 م' }, { value: '24', label: 'نظام 24 ساعة — 21:00' }], onChange: (v) => { ed('clock')(v); R(); } }),
            h('div', { class: 't-small help' }, 'كل الأوقات في السيستم: ساعة الدوام، الطلبات، السجلات، الجدولة')),
          h('div', { 'data-set-datefmt': '' }, U.Select({ id: 'g-datefmt', label: 'تنسيق التاريخ في الجداول', required: true, value: String(g.dateFmt || 'dmy'), options: [{ value: 'dmy', label: 'يوم/شهر/سنة — 20/10/2026' }, { value: 'ymd', label: 'سنة-شهر-يوم — 2026-10-20' }], onChange: (v) => { ed('dateFmt')(v); R(); } }),
            h('div', { class: 't-small help' }, 'الجداول وخانات التاريخ — التاريخ الطويل «20 أكتوبر 2026» زي ما هو، والكتابة بالشكلين بتتقري'))),
        // 2026-11-14-settings-lists.md decision 4: the week start is a real choice (IBSettings.weekStart() — the calendar's weeks, the weekly
        // reports, the ad plan's weeks and the HR calendar); the rest stay facts with their reason
        sel('week', 'g-week', 'بداية الأسبوع', ['السبت', 'الأحد', 'الاتنين'], '«هذا الأسبوع» في الكاليندر، تقسيم التقارير بالأسبوع، أسابيع الخطة الإعلانية، وتقويم «الفريق والحضور»')], null, { sub: 'تنسيق الوقت والتاريخ وبداية الأسبوع بيتغيّروا من هنا · المنطقة واللغة والعملة ثابتة: السيرفر والموقع وDokan بتوقيت القاهرة وبالجنيه، والواجهة عربي بس' }),
      K.Section('تفضيلات العرض', [row('إظهار صور المنتجات في الأوردرات', 'صورة مصغّرة 40px في صف الأوردر الفرعي', g.thumbs, ed('thumbs')), row('تذكّر آخر فلاتر لكل صفحة', 'الأوردرات والتقارير بتفتح على آخر فلتر استخدمته', g.rememberFilters, ed('rememberFilters')), row('إخفاء أرقام هواتف العملاء في القوائم', 'تظهر كاملة عند الفتح فقط لمن يملك الصلاحية', g.hidePhones, ed('hidePhones'))], null, { sub: 'إعدادات واجهة على مستوى الشركة — كل عضو يقدر يغيّرها لنفسه من ملفه' })];
  }

  // the plan 2026-11-17-stores-single.md decisions 2 and 3 (the owner 17 Nov — «في الاعدادات العامة زرار اسموا تفعيل البيع الفردي بيلغي المبتكرين
  // و الاوردرات الفرعية باعتبار انو المصنع او صاحب البراند»): «طريقة البيع» — the switch writes the row «store» right away (not the page's
  // draft), with a confirm that says what goes and that nothing is deleted; the system reloads so every page draws the new way. Locked on
  // «فردي» for a store without Dokan. The admin only (IBSettings.save refuses anyone else).
  const PLATFORM_NAME = { woo: 'WooCommerce', shopify: 'Shopify', easyorders: 'EasyOrders', system: 'متجر ابتكر' };
  const STORE_SOON = ['shopify', 'easyorders'];
  const storeReady = (id) => { const SS = window.IBSettings; return !!(SS && SS.STORE_READY && SS.STORE_READY.includes(id)); };
  function sellSec() {
    const SS = window.IBSettings; if (!SS || !SS.store) return null;
    const sto = SS.store(); const on = sto.mode === 'single';
    // SF-035: «يوم النقل» keeps the makers (Dokan is only gone as a site) — the switch stays usable there
    const locked = sto.platform === 'shopify' || sto.platform === 'easyorders';
    // the owner 17 Nov («و كمان البيع الفردي … لو مخلصتوش»): the switch says «قريبًا» until single-seller mode is finished (IBSettings.SINGLE_READY)
    const ready = !!SS.SINGLE_READY;
    const apply = async (single) => {
      const r = await SS.save('store', { mode: single ? 'single' : 'marketplace' });
      if (!r.ok) { K.toast(r.message || 'ماتحفظش — جرّب تاني', 'error'); return; }
      LOGV('settings.store.mode', single ? 'single' : 'marketplace');
      K.toast(single ? 'اتفعّل البيع الفردي — السيستم بيتحدّث' : 'رجع البيع بالمبتكرين — السيستم بيتحدّث', 'success');
      setTimeout(() => { try { location.reload(); } catch (e) { /* tests */ } }, 900);
    };
    const ask = () => K.confirm(on
      ? { title: 'ترجّع البيع بالمبتكرين؟', text: 'المبتكرين والأوردرات الفرعية وحسابات المبتكرين هيرجعوا يظهروا زي ما كانوا بداتاهم.', okLabel: 'رجّع', onOk: () => apply(false) }
      : { title: 'تفعّل البيع الفردي؟', text: 'السيستم هيشتغل لبايع واحد (مصنع أو صاحب براند): المبتكرين وبوابتهم والأوردرات الفرعية وحسابات المبتكرين وتقاريرهم هيستخبوا، والسعر هيتحسب من التكلفة + هامش الربح. مفيش داتا هتتمسح، وتقدر ترجّعه في أي وقت.', okLabel: 'فعّل البيع الفردي', onOk: () => apply(true) });
    const ctl = !ready && !on ? K.Tag('neutral', 'قريبًا') : locked ? K.Tag('success', 'شغّال دايمًا مع ' + (PLATFORM_NAME[sto.platform] || sto.platform))
      : h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(on), 'aria-label': 'تفعيل البيع الفردي', 'data-store-single': '', onClick: ask }, h('i'));
    const sec = K.Section('طريقة البيع', [
      vrow('تفعيل البيع الفردي', locked ? 'المتجر المربوط (' + (PLATFORM_NAME[sto.platform] || sto.platform) + ') مالوش مبتكرين — السيستم شغّال لبايع واحد' : 'للمصنع أو صاحب البراند اللي بيبيع اللي بيصنعه: من غير مبتكرين ولا أوردرات فرعية', ctl),
      vrow('المتجر', 'المنصة اللي السيستم بيقرا منها الأوردرات والمنتجات وبيكتب عليها', h('div', { class: 'acts-inline', 'data-store-platforms': '' },
        ['woo', 'shopify', 'easyorders', 'system'].map((id) => K.Tag(id === sto.platform ? 'success' : 'neutral',
          PLATFORM_NAME[id] + (id === sto.platform ? ' ✓' : id === 'system' ? ' · يوم النقل' : storeReady(id) ? '' : ' · قريبًا'))))),
      // the margin (single mode): the studio's price = the cost + this markup — written on its own when the field is left
      on ? vrow('هامش الربح', 'سعر البيع في الاستوديو = التكلفة + الهامش ده (والخصم الوهمي زي ما هو)', h('div', { class: 'input', style: 'max-width:120px' }, h('input', { type: 'number', min: 0, max: 500, step: 1, dir: 'ltr', value: String(sto.margin), 'aria-label': 'هامش الربح %', 'data-store-margin': '',
        onChange: async (ev) => { const v = Number(ev.target.value); if (!Number.isFinite(v) || v < 0 || v > 500) { K.toast('الهامش من 0 لـ 500%', 'error'); return; } const r = await SS.save('store', { margin: Math.round(v * 100) / 100 }); if (!r.ok) { K.toast(r.message || 'ماتحفظش', 'error'); return; } LOGV('settings.store.margin', ''); K.toast('اتحفظ الهامش', 'success'); } }), h('span', { class: 'sfx' }, '%'))) : null].filter(Boolean),
      null, { sub: sto.platform === 'system' ? (on ? 'البيع الفردي شغّال' : 'البيع بالمبتكرين — من غير ووكومرس')
        : (on ? 'البيع الفردي شغّال' : 'البيع بالمبتكرين (WooCommerce + Dokan)'), th: false, cols: false });
    if (sec && sec.setAttribute) sec.setAttribute('data-store-sec', on ? 'single' : 'marketplace');
    return sec;
  }

  // ---------- الأوراق الرسمية (owner 1 Nov 20:42): السجل التجاري والبطاقة الضريبية وأي ورقة تانية — بحث + اسم للملف + تاريخ انتهاء ----------
  const DOC_TYPES = ['السجل التجاري', 'البطاقة الضريبية', 'شهادة القيمة المضافة', 'عقد التأسيس', 'رخصة', 'عقد إيجار', 'توكيل', 'أخرى'];
  const docs = (C.docs = C.docs || []); // the company papers come from company_docs (phase 11 decision 20)
  const TODAY_S = K.TODAY;
  const daysTo = (d) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(TODAY_S + 'T00:00:00Z')) / 864e5);
  const docState = (x) => { if (!x.expires) return ['neutral', 'من غير انتهاء']; const n = daysTo(x.expires); return n < 0 ? ['error', 'منتهية'] : n <= 30 ? ['orange', 'بتنتهي بعد ' + n + ' يوم'] : ['success', 'سارية']; };
  const fmtD = (d) => (d ? d.split('-').reverse().join('/') : '—');
  function editDoc(x) {
    const isNew = !x;
    K.form({ title: isNew ? 'رفع ورقة رسمية' : 'تعديل «' + x.name + '»', submitLabel: isNew ? 'احفظ الورقة' : 'احفظ',
      values: x ? Object.assign({}, x) : { name: '', type: 'السجل التجاري', no: '', issued: '', expires: '', file: '', size: '', notes: '' },
      fields: (f, e, set) => [
        f.file ? h('div', { class: 'file-row', 'data-doc-file': '' }, Icon('file', 'sm'), h('b', { dir: 'auto' }, f.file), h('small', { class: 'help' }, f.size), h('span', { class: 'grow' }), (() => { const inp = h('input', { type: 'file', class: 'sr-file', id: 'doc-rep', accept: '.pdf,image/*', onChange: () => { const fl = inp.files[0]; if (fl) { set('file', fl.name); set('size', Math.max(1, Math.round(fl.size / 1024)) + 'KB', true); } } }); return h('label', { class: 'btn btn-default sm', for: 'doc-rep', tabindex: '0', role: 'button' }, 'استبدال', inp); })())
          : (() => { const inp = h('input', { type: 'file', class: 'sr-file', id: 'doc-up', accept: '.pdf,image/*', onChange: () => { const fl = inp.files[0]; if (!fl) return; if (!f.name) set('name', fl.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')); set('size', Math.max(1, Math.round(fl.size / 1024)) + 'KB'); set('file', fl.name, true); } });
            return h('div', null, h('label', { class: 'drop' + (e.file ? ' err' : ''), for: 'doc-up', tabindex: '0', role: 'button', 'data-doc-drop': '', onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); inp.click(); } } }, Icon('upload'), h('b', null, 'ارفع الملف'), h('small', null, 'PDF أو صورة · لحد 20MB'), inp), e.file ? h('div', { class: 'err-msg', role: 'alert' }, e.file) : null); })(),
        K.field.text('name', 'اسم الملف', f, e, set, { required: true, help: 'الاسم اللي هتدوّر بيه بعدين — مثلًا «السجل التجاري 2027»' }),
        K.two(K.field.select('type', 'النوع', DOC_TYPES, f, e, set, { required: true }), K.field.text('no', 'رقم الورقة', f, e, set, { dir: 'ltr', help: 'رقم السجل أو التسجيل الضريبي' })),
        K.two(U.DateField({ id: 'doc-is', label: 'تاريخ الإصدار', value: f.issued, today: TODAY_S, onChange: (v) => set('issued', v, true) }), U.DateField({ id: 'doc-ex', label: 'تاريخ الانتهاء', value: f.expires, today: TODAY_S, error: e.expires, onChange: (v) => set('expires', v, true), help: 'سيبه فاضي لو مالهاش انتهاء — هننبّهك قبلها بـ 30 يوم' })),
        K.field.area('notes', 'ملاحظات', f, e, set, { rows: 2 })],
      validate: (f) => Object.assign(K.req(f, ['name', 'type']), !f.file ? { file: 'ارفع الملف' } : {}, f.issued && f.expires && f.expires < f.issued ? { expires: 'تاريخ الانتهاء قبل الإصدار' } : {}),
      submit: (f) => { const v = { name: f.name.trim(), type: f.type, no: f.no, issued: f.issued, expires: f.expires, file: f.file, size: f.size || '—', notes: f.notes, at: TODAY_S };
        if (isNew) docs.unshift(Object.assign({ id: 'D' + (docs.length + 1) + Date.now() % 1000 }, v)); else Object.assign(x, v);
        LOGV('settings.docs.' + (isNew ? 'add' : 'edit'), v.name); K.toast(isNew ? 'اتحفظت «' + v.name + '»' : 'اتحفظ', 'success'); R(); } });
  }
  function docsSec() {
    const q = (st.dq || '').trim(); const tp = st.dtype || 'all';
    const list = docs.filter((x) => (tp === 'all' || x.type === tp) && (!q || [x.name, x.type, x.no, x.file, x.notes].some((v) => v && String(v).includes(q))));
    const soon = docs.filter((x) => x.expires && daysTo(x.expires) <= 30);
    const search = h('input', { type: 'search', class: 'input', id: 'doc-q', placeholder: 'دوّر باسم الملف أو النوع أو الرقم', 'aria-label': 'بحث في الأوراق', value: st.dq || '' });
    search.addEventListener('input', () => { st.dq = search.value; R(); setTimeout(() => { const s = document.getElementById('doc-q'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 0); });
    const types = ['all'].concat(DOC_TYPES.filter((t) => docs.some((x) => x.type === t)));
    const rows = list.map((x) => { const s = docState(x); return [h('span', { class: 'doc-n' }, Icon('file', 'sm'), h('span', null, h('b', null, x.name), h('small', { class: 'help', dir: 'ltr' }, x.file + ' · ' + x.size))), x.type, x.no ? K.Num(x.no) : '—', K.Num(fmtD(x.expires)), K.Tag(s[0], s[1]),
      K.RowMenu([{ label: 'عرض', icon: 'eye', run: () => K.toast('بيفتح «' + x.file + '»') }, { label: 'تنزيل', icon: 'download', run: () => { LOGV('settings.docs.download', x.name); K.toast('اتنزل ' + x.file, 'success'); } }, { label: 'تعديل', icon: 'edit', run: () => editDoc(x) }, { label: 'حذف', danger: true, run: () => K.confirm({ title: 'تحذف «' + x.name + '»؟', text: 'الملف هيتمسح من السيستم. لو محتاجه بعدين لازم ترفعه تاني.', okLabel: 'احذف', okType: 'danger', onOk: () => { docs.splice(docs.indexOf(x), 1); LOGV('settings.docs.delete', x.name); K.toast('اتحذفت'); R(); } }) }])]; });
    return [soon.length ? U.InlineNote({ kind: soon.some((x) => daysTo(x.expires) < 0) ? 'error' : 'warning', children: soon.map((x) => '«' + x.name + '» ' + docState(x)[1]).join(' · ') + ' — جدّدها وارفع النسخة الجديدة.' }) : null,
      K.Section('الأوراق الرسمية', [h('div', { class: 'toolbar doc-bar' }, h('label', { class: 'search search-field' }, Icon('search', 'sm'), search), U.Select({ id: 'doc-type', label: '', options: types.map((t) => ({ value: t, label: t === 'all' ? 'النوع: الكل' : 'النوع: ' + t })), value: tp, onChange: (v) => { st.dtype = v; R(); } })),
        list.length ? U.Table({ cls: 'doc-tbl', headers: ['الملف', 'النوع', 'الرقم', 'الانتهاء', 'الحالة', ''], rows }) : K.Empty(q || tp !== 'all' ? 'مفيش ورقة بالاسم ده' : 'لسه مفيش أوراق', q || tp !== 'all' ? 'جرّب اسم تاني أو امسح البحث.' : 'ارفع السجل التجاري والبطاقة الضريبية عشان تلاقيهم هنا.')],
        Button({ type: 'brand', size: 'sm', icon: 'plus', label: 'رفع ورقة', attrs: { 'data-doc-add': '' }, onClick: () => editDoc() }), { noun: ['ورقة', 'الأوراق'], sub: 'بتظهر للأدمن بس · نبّهك قبل الانتهاء بـ 30 يوم' })];
  }

  // ---------- الهوية البصرية (owner 1 Nov 20:42): ألوان الموقع واللوجو والخطوط — التعديل بيبان في السيستم كله فورًا ----------
  // كل ألوان السيستم بأنواعها (owner 1 Nov 21:46): [token, الاسم, بيستخدم في, القيمة الأصلية, تابع لـ (اختياري), معامل التغميق]
  // اللون «التابع» بيمشي مع اللون الأساسي بتاعه لحد ما تعدّله بإيدك
  const BRAND_ROWS = [
    ['الألوان الأساسية', 'الأخضر والذهبي — أهم لونين في الهوية', [['--color-brand-default', 'الأخضر — البراند', 'العناوين، الروابط، والزرار الأساسي', '#005642'], ['--color-brand-hover', 'الأخضر — وقت الوقوف عليه', 'hover على الأزرار الخضرا', '#054b39', '--color-brand-default', 0.86], ['--color-brand-subtle-bg', 'البيج — المختار', 'التاب والخطوة والاختيار المختار والخلفيات الهادية', '#efe3cb'], ['--color-mark', 'الذهبي — العلامة', 'اللوجو والتاب المختار والعدّاد و«النهارده»، مش لون زرار', '#c39e57'], ['--color-mark-hover', 'الذهبي الغامق', 'درجة أغمق من الذهبي للعلامة', '#b28f4d', '--color-mark', 0.91]]],
    ['الخلفيات', 'الكريمي ودرجاته', [['--color-bg-layout', 'خلفية الصفحة', 'الكريمي ورا كل حاجة', '#fff3e6'], ['--color-bg-base', 'خلفية الكروت', 'الكروت والبوب أب', '#fff7ef'], ['--color-bg-container', 'خلفية الحقول والصفوف', 'الهيدر الخفيف والصفوف', '#f5eddc'], ['--color-bg-tint', 'الخلفية المظللة', 'الفواصل والتظليل', '#f0e5cf'], ['--color-bg-elevated', 'خلفية القوايم المنسدلة', 'القوايم والبوب أوفر', '#fff7ef', '--color-bg-base'], ['--color-bg-disabled', 'خلفية المقفول', 'الحقول والأزرار المقفولة', '#f0e5cf', '--color-bg-tint'], ['--color-bg-sidebar', 'خلفية القايمة الجانبية', 'السايدبار', '#005642', '--color-brand-default']]],
    ['النصوص', null, [['--color-text-primary', 'النص الأساسي', 'الكلام العادي', '#2e2a1b'], ['--color-text-secondary', 'النص الثانوي', 'الوصف والملاحظات', '#6b6558'], ['--color-text-disabled', 'النص المقفول', 'الحاجات المقفولة والـ placeholder', '#8f887b'], ['--color-text-on-action', 'نص على الذهبي', 'الكلام فوق الزرار الذهبي', '#fff7ef'], ['--color-text-on-brand', 'نص على الأخضر', 'الكلام فوق الأخضر والسايدبار', '#fff7ef', '--color-text-on-action'], ['--color-text-gold', 'الذهبي الفاتح', 'على الخلفية الخضرا', '#e6ba65']]],
    ['الحدود', null, [['--color-border-default', 'الحد العادي', 'الحقول والأزرار الثانوية', '#8f887b'], ['--color-border-subtle', 'الحد الخفيف', 'الكروت والفواصل', '#f0e5cf'], ['--color-border-focus', 'حد الفوكس', 'الحقل اللي عليه الكيبورد', '#005642', '--color-brand-default']]],
    ['الحالات', 'نجاح · خطأ · تحذير · برتقالي (قابل للتأخير) — كل حالة: الأساسي، النص، الخلفية، الحد', [
      ['--color-success-base', 'نجاح — الأساسي', 'أيقونات النجاح', '#39ac00'], ['--color-success-text', 'نجاح — النص', '«اتوافق» و«مكتمل»', '#2d7106'], ['--color-success-bg', 'نجاح — الخلفية', 'خلفية التاج', '#dfebd3'], ['--color-success-border', 'نجاح — الحد', 'حد التاج', '#93d164'],
      ['--color-error-base', 'خطأ — الأساسي', 'الأزرار الحمرا والنجمة', '#da0001'], ['--color-error-text', 'خطأ — النص', 'رسايل الخطأ', '#8e0a07'], ['--color-error-bg', 'خطأ — الخلفية', 'خلفية التنبيه', '#ffeae6'], ['--color-error-border', 'خطأ — الحد', 'حد الحقل الغلط', '#ff887a'],
      ['--color-warning-base', 'تحذير — الأساسي', 'أيقونة التحذير', '#bc8000'], ['--color-warning-text', 'تحذير — النص', 'كلام التحذير', '#7a5300'], ['--color-warning-bg', 'تحذير — الخلفية', 'خلفية التنبيه', '#fcf9e3'], ['--color-warning-border', 'تحذير — الحد', 'حد التنبيه', '#e3c96d'],
      ['--color-orange-base', 'برتقالي — الأساسي', '«قابل للتأخير»', '#f08a1c'], ['--color-orange-text', 'برتقالي — النص', 'كلام التاج', '#8a4500'], ['--color-orange-bg', 'برتقالي — الخلفية', 'خلفية التاج', '#fff0dc'], ['--color-orange-border', 'برتقالي — الحد', 'حد التاج', '#f5a04a']]],
    ['الرسوم البيانية', 'الترتيب ثابت: أول سلسلة دايمًا اللون 1', [['--color-chart-1', 'لون 1', 'أول سلسلة', '#005642', '--color-brand-default'], ['--color-chart-2', 'لون 2', 'تاني سلسلة', '#c39e57', '--color-mark'], ['--color-chart-3', 'لون 3', 'تالت سلسلة', '#e6ba65', '--color-text-gold'], ['--color-chart-4', 'لون 4', 'الباقي / أخرى', '#8f887b', '--color-border-default']]]];
  const TOK = {}; BRAND_ROWS.forEach(([, , rows]) => rows.forEach(([k, label, use, def, link, f]) => { TOK[k] = { k, label, use, def, link, f }; }));
  const BRAND_DEF = Object.freeze(Object.fromEntries(Object.keys(TOK).map((k) => [k, TOK[k].def])));
  // ش34 (the owner 16 Nov — «زود فونتات»): more Google fonts that carry Arabic, plus the brand's own uploaded fonts (ibf-…, IBSettings.uploadFont)
  const FONTS = [['Cairo', 'كايرو — الحالي'], ['Tajawal', 'تجوّل'], ['IBM Plex Sans Arabic', 'IBM Plex عربي'], ['Almarai', 'المراعي'], ['Noto Kufi Arabic', 'نوتو كوفي'], ['Readex Pro', 'ريدكس برو'], ['Rubik', 'روبيك'],
    ['Alexandria', 'ألكسندريا'], ['Changa', 'تشانجا'], ['El Messiri', 'المسيري'], ['Reem Kufi', 'ريم كوفي'], ['Baloo Bhaijaan 2', 'بالو بهيجان'], ['Mada', 'مدى'], ['Harmattan', 'هرمتان'], ['Markazi Text', 'مركزي'],
    ['Noto Sans Arabic', 'نوتو سانس عربي'], ['Noto Naskh Arabic', 'نوتو نسخ'], ['Amiri', 'أميري'], ['Vazirmatn', 'فزيرمتن'], ['Lemonada', 'ليمونادة'], ['Kufam', 'كوفام'], ['Zain', 'زين'], ['Marhey', 'مرهي'], ['Lalezar', 'لاله‌زار — للعناوين'], ['Aref Ruqaa', 'عارف رقعة — للعناوين']];
  const ownFonts = () => (window.IBSettings && window.IBSettings.fontList ? window.IBSettings.fontList(brand.fonts) : []);
  const fontOptions = () => FONTS.concat(ownFonts().map((f) => [f.id, f.name + ' — مرفوع']));
  const FONT_DEF = { body: 'Cairo', head: 'Cairo' };
  const SKEY = 'ib-brand-v2';
  const hexOk = (v) => /^#[0-9a-f]{6}$/i.test(v);
  const shade = (hex, f) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f)))).map((n) => n.toString(16).padStart(2, '0')).join('');
  const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 10) / 10; };
  // brand.colors = اللي اتعدّل بس؛ الباقي أصلي أو تابع
  const brand = (C.brand = C.brand || (() => { let s = null; try { s = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { s = null; } return { colors: Object.assign({}, (s && s.colors) || {}), fonts: Object.assign({}, FONT_DEF, (s && s.fonts) || {}) }; })());
  function eff(k) { const t = TOK[k]; if (brand.colors[k]) return brand.colors[k]; if (t.link) { const b = eff(t.link); if (b !== TOK[t.link].def) return t.f ? shade(b, t.f) : b; } return t.def; }
  const loaded = new Set(['Cairo']);
  function loadFont(f) { if (/^ibf-/.test(String(f))) { const e = ownFonts().find((x) => x.id === f); if (e && window.IBSettings && window.IBSettings.loadFont) window.IBSettings.loadFont(e); return; } if (loaded.has(f)) return; loaded.add(f); try { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + f.replace(/ /g, '+') + ':wght@400;500;600;700&display=swap'; document.head.append(l); } catch (e) { /* offline */ } }
  function applyBrand() {
    const r = document.documentElement.style;
    Object.keys(TOK).forEach((k) => { const v = eff(k); if (v === TOK[k].def && !brand.colors[k]) r.removeProperty(k); else r.setProperty(k, v); });
    [brand.fonts.body, brand.fonts.head].forEach(loadFont);
    if (brand.fonts.body === FONT_DEF.body) r.removeProperty('--font'); else r.setProperty('--font', "'" + brand.fonts.body + "',system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif");
    r.setProperty('--font-head', "'" + brand.fonts.head + "',var(--font)");
  }
  const saveBrand = () => { try { localStorage.setItem(SKEY, JSON.stringify(brand)); } catch (e) { /* private mode */ } };
  applyBrand();
  function setColor(k, v) { if (!hexOk(v)) return false; v = v.toLowerCase(); if (v === TOK[k].def && !TOK[k].link) delete brand.colors[k]; else brand.colors[k] = v; applyBrand(); saveBrand(); return true; }
  function colorRow(k) {
    const t = TOK[k]; const v = eff(k); const own = !!brand.colors[k]; const changed = own && brand.colors[k] !== t.def;
    const txt = h('input', { type: 'text', class: 'input hex-in', id: 'clr-' + k.slice(2), value: v, dir: 'ltr', maxlength: 7, spellcheck: 'false', 'aria-label': t.label + ' — كود اللون' });
    const pick = h('input', { type: 'color', class: 'clr-pick', value: v, 'aria-label': t.label + ' — اختار اللون', 'data-clr': k });
    pick.addEventListener('input', () => { txt.value = pick.value; setColor(k, pick.value); });
    pick.addEventListener('change', () => { LOGV('settings.brand.color', t.label + ' = ' + pick.value); R(); });
    txt.addEventListener('change', () => { let x = txt.value.trim(); if (!x.startsWith('#')) x = '#' + x; if (setColor(k, x)) { LOGV('settings.brand.color', t.label + ' = ' + x); R(); } else { txt.classList.add('err'); K.toast('اكتب كود زي #005642', 'error'); } });
    const linkTag = t.link && !own ? K.Tag('neutral', 'تابع لـ «' + TOK[t.link].label + '»') : null;
    return h('div', { class: 'clr-row', 'data-clr-row': k }, h('label', { class: 'clr-sw', style: 'background:' + v }, pick), h('div', { class: 'clr-t' }, h('b', null, t.label), h('small', { class: 'help' }, t.use), h('span', { class: 'clr-meta' }, h('code', { dir: 'ltr' }, k), linkTag)), txt,
      own ? Button({ type: 'text', size: 'sm', label: t.link ? 'رجّعه تابع' : 'الأصلي', attrs: { 'aria-label': 'رجّع ' + t.label + (t.link ? ' تابع' : ' للأصلي') }, onClick: () => { delete brand.colors[k]; applyBrand(); saveBrand(); R(); } }) : h('span', { class: 'clr-def t-small help' }, changed ? '' : 'الأصلي'));
  }
  // اللوجو صورة بتتغير (owner 1 Nov 22:43): نسخة للخلفية الفاتحة، ونسخة للأخضر، والأيقونة الصغيرة
  const LOGO_SLOTS = [['color', 'اللوجو على الخلفية الفاتحة', 'رأس الصفحة والفواتير والإيميلات', 'light', false], ['reversed', 'اللوجو على الأخضر', 'القايمة الجانبية', 'dark', false], ['mark', 'الأيقونة', 'التطبيق على الموبايل والأيقونة الصغيرة', 'light', true]];
  function logoSlot([tone, label, use, bg, mark]) {
    const cur = window.IBLogo.get(tone); const id = 'logo-up-' + tone;
    const inp = h('input', { type: 'file', class: 'sr-file', id, accept: 'image/svg+xml,image/png,image/webp', onChange: () => { const f = inp.files[0]; if (!f) return;
      if (!/^image\/(svg\+xml|png|webp)$/.test(f.type)) { K.toast('ارفع SVG أو PNG أو WebP', 'error'); return; } if (f.size > 1024 * 1024) { K.toast('الصورة أكبر من 1MB — صغّرها الأول', 'error'); return; }
      const r = new FileReader(); r.onload = () => { window.IBLogo.set(tone, r.result); LOGV('settings.brand.logo', label + ' · ' + f.name); K.toast('اتغيّر ' + label, 'success'); R(); }; r.readAsDataURL(f); } });
    return h('div', { class: 'logo-slot', 'data-logo-slot': tone }, h('div', { class: 'logo-pv ' + bg }, window.IBLogo.Logo({ tone: mark ? 'color' : tone, width: mark ? 56 : 170, mark })),
      h('div', { class: 'logo-meta' }, h('b', null, label), h('small', { class: 'help' }, use), cur ? K.Tag('gold', 'مرفوع') : K.Tag('neutral', 'الأصلي')),
      h('div', { class: 'acts-inline start' }, h('label', { class: 'btn btn-default sm', for: id, tabindex: '0', role: 'button', 'data-logo-up': tone, onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, Icon('upload', 'sm'), h('span', null, cur ? 'غيّر الصورة' : 'ارفع صورة')), inp,
        cur ? Button({ type: 'text', size: 'sm', label: 'رجّع الأصلي', attrs: { 'data-logo-reset': tone }, onClick: () => { window.IBLogo.set(tone, null); LOGV('settings.brand.logo', label + ' · الأصلي'); K.toast('رجع اللوجو الأصلي'); R(); } }) : null));
  }
  function brandSec() {
    const c = eff;
    const checks = [['نص على الذهبي', '--color-text-on-action', '--color-mark', 3], ['نص على الأخضر', '--color-text-on-brand', '--color-brand-default', 4.5], ['النص الأساسي على الخلفية', '--color-text-primary', '--color-bg-layout', 4.5], ['النص الثانوي على الكروت', '--color-text-secondary', '--color-bg-base', 4.5], ['العناوين الخضرا على الخلفية', '--color-brand-default', '--color-bg-layout', 4.5],
      ['نص النجاح على خلفيته', '--color-success-text', '--color-success-bg', 4.5], ['نص الخطأ على خلفيته', '--color-error-text', '--color-error-bg', 4.5], ['نص التحذير على خلفيته', '--color-warning-text', '--color-warning-bg', 4.5], ['نص البرتقالي على خلفيته', '--color-orange-text', '--color-orange-bg', 4.5]];
    const cRows = checks.map(([l, fg, bg, min]) => { const r = contrast(c(fg), c(bg)); return h('div', { class: 'cc-row', 'data-cc': l }, h('span', { class: 'cc-sw', style: 'background:' + c(bg) + ';color:' + c(fg) }, 'أب'), h('span', { class: 'grow' }, l), K.Num(r + ':1'), r >= min ? K.Tag('success', 'مقروء') : K.Tag('error', 'ضعيف — محتاج ' + min + ':1')); });
    const preview = h('div', { class: 'brand-pv', 'data-brand-pv': '' }, h('div', { class: 'bp-side' }, window.IBLogo.Logo({ tone: 'reversed', width: 120 }), h('span', { class: 'bp-nav on' }, 'الأوردرات'), h('span', { class: 'bp-nav' }, 'المنتجات')),
      h('div', { class: 'bp-main' }, window.IBLogo.Logo({ tone: 'color', width: 140 }), h('b', { class: 'bp-h' }, 'عنوان بالأخضر'), h('p', { class: 'bp-p' }, 'ده كلام عادي على الخلفية، ', h('span', { class: 'help' }, 'وده نص ثانوي.')), h('div', { class: 'acts-inline start' }, Button({ type: 'primary', size: 'sm', label: 'زرار أساسي' }), Button({ type: 'brand', size: 'sm', label: 'زرار أخضر' }), Button({ size: 'sm', label: 'ثانوي' })),
        h('div', { class: 'acts-inline start' }, K.Tag('success', 'مكتمل'), K.Tag('error', 'ملغي'), K.Tag('warning', 'تحذير'), K.Tag('orange', 'قابل للتأخير')), h('div', { class: 'bp-chart', 'aria-hidden': 'true' }, [1, 2, 3, 4].map((i) => h('i', { style: 'background:var(--color-chart-' + i + ');height:' + [36, 26, 18, 10][i - 1] + 'px' })))));
    const fsel = (k, id, label, help) => U.Select({ id, label, help, value: brand.fonts[k], options: fontOptions().map(([v, l]) => ({ value: v, label: l })), onChange: (v) => { brand.fonts[k] = v; applyBrand(); saveBrand(); LOGV('settings.brand.font', label + ' = ' + v); R(); } });
    const nEdit = Object.keys(brand.colors).length; const anyChanged = nEdit || brand.fonts.body !== FONT_DEF.body || brand.fonts.head !== FONT_DEF.head;
    const q = (st.clrq || '').trim();
    const search = h('input', { type: 'search', class: 'input', id: 'clr-q', placeholder: 'دوّر على لون — مثلًا: خطأ، خلفية، chart', 'aria-label': 'بحث في الألوان', value: st.clrq || '' });
    search.addEventListener('input', () => { st.clrq = search.value; R(); setTimeout(() => { const s = document.getElementById('clr-q'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 0); });
    const groups = BRAND_ROWS.map(([t, sub, rows]) => [t, sub, rows.map((r) => r[0]).filter((k) => !q || (t + TOK[k].label + TOK[k].use + k).includes(q))]).filter(([, , ks]) => ks.length);
    return [K.Section('معاينة', [preview, h('div', { class: 'cc-list' }, cRows)], anyChanged ? Button({ size: 'sm', label: 'رجّع كله للأصلي', attrs: { 'data-brand-reset': '' }, onClick: () => brandResetAsk() }) : null, { sub: Object.keys(TOK).length + ' لون في ' + BRAND_ROWS.length + ' مجموعات · أي تعديل بيبان في السيستم كله على طول (والأوردرات كمان) ومتسجل في سجل النشاط' }),
      K.Section('اللوجو', h('div', { class: 'logo-slots' }, LOGO_SLOTS.map(logoSlot)), null, { sub: 'صورة SVG أو PNG بخلفية شفافة · لحد 1MB · بتتغير في السيستم كله على طول', cols: false }),
      ...(typeof loaderSecs === 'function' ? loaderSecs() : []),
      h('div', { class: 'toolbar' }, h('label', { class: 'search search-field' }, Icon('search', 'sm'), search), h('span', { class: 't-small help', 'data-clr-count': '' }, nEdit ? nEdit + ' لون متعدّل' : 'كل الألوان أصلية')),
      ...(groups.length ? groups.map(([t, sub, ks]) => K.Section(t + ' (' + ks.length + ')', h('div', { class: 'clr-list' }, ks.map(colorRow)), null, sub ? { sub } : {})) : [K.Empty('مفيش لون بالاسم ده', 'جرّب كلمة تانية.')]),
      K.Section('الخطوط', [U.InlineNote({ children: 'اختيار مبدئي للتجربة — الخط النهائي هيتثبت في البرمجة.' }), K.two(fsel('body', 'f-body', 'خط الكلام', 'الجداول والحقول والكلام العادي'), fsel('head', 'f-head', 'خط العناوين', 'عناوين الصفحات والكروت')),
        ownFontsBox(),
        h('div', { class: 'type-pv', 'data-type-pv': '' }, [['t-h3', 'عنوان صفحة · 24'], ['t-h4', 'عنوان كارت · 20'], ['t-h5', 'عنوان قسم · 16'], ['', 'كلام عادي · 14 — بيت لكل مبتكر 0123456789'], ['t-small', 'ملاحظة · 12']].map(([cls, s]) => h('div', { class: 'tp-row' }, h('span', { class: cls || 'tp-body' }, s))))], null, { sub: FONTS.length + ' خط من Google Fonts — كلها بتدعم العربي · أو ارفع خط من عندك' })];
  }
  // «رجّع كله للأصلي» — the page's button and the developer's chat (decision 18)
  function brandResetAsk() { const nEdit = Object.keys(brand.colors).length;
    K.confirm({ title: 'ترجّع الألوان والخطوط للأصلي؟', text: 'هترجع ألوان إبتكر وخط Cairo زي ما كانوا' + (nEdit ? ' (' + nEdit + ' لون متعدّل)' : '') + '.', okLabel: 'رجّع', onOk: () => { brand.colors = {}; brand.fonts = Object.assign({}, FONT_DEF); applyBrand(); saveBrand(); LOGV('settings.brand.reset', ''); K.toast('رجعت للأصلي', 'success'); R(); } }); }
  // ش34: the brand's own fonts — «ارفع خط» (WOFF2 / WOFF / TTF / OTF, لحد 2MB) and the uploaded ones with «مسح»
  function ownFontsBox() {
    const S0 = window.IBSettings; if (!S0 || !S0.uploadFont) return null;
    const list = ownFonts(); const full = list.length >= (S0.FONTS_MAX || 6);
    const inp = h('input', { type: 'file', class: 'sr-file', id: 'font-up', accept: '.woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf', onChange: async () => {
      const f = inp.files[0]; inp.value = ''; if (!f) return; if (f.size > (S0.FONT_MAX || 2097152)) { K.toast('الخط أكبر من 2MB', 'error'); return; }
      const name = f.name.replace(/\.[A-Za-z0-9]+$/, '').replace(/[_-]+/g, ' ').trim();
      const r = await S0.uploadFont(f, name);
      if (!r.ok) { K.toast(r.field === 'file' ? 'ارفع ملف خط WOFF2 أو WOFF أو TTF أو OTF' : r.field === 'count' ? 'وصلت لأقصى عدد خطوط — امسح واحد الأول' : (r.message || 'تعذّر رفع الخط — جرّب تاني'), 'error'); return; }
      brand.fonts.custom = (brand.fonts.custom || []).filter((x) => x && x.id !== r.font.id).concat([r.font]); saveBrand(); S0.loadFont(r.font);
      LOGV('settings.brand.font', 'خط مرفوع'); K.toast('اترفع الخط «' + r.font.name + '» — اختاره من القايمة فوق', 'success'); R(); } });
    const row = (f) => h('div', { class: 'own-font', 'data-own-font': f.id }, h('span', { class: 'grow', style: "font-family:'" + f.id + "',var(--font)" }, f.name + ' — بيت لكل مبتكر'),
      [brand.fonts.body === f.id ? K.Tag('success', 'خط الكلام') : null, brand.fonts.head === f.id ? K.Tag('success', 'خط العناوين') : null],
      Button({ type: 'text', size: 'sm', label: 'مسح', attrs: { 'aria-label': 'مسح الخط ' + f.name }, onClick: () => K.confirm({ title: 'تمسح الخط «' + f.name + '»؟', text: 'لو مستخدم هيرجع لخط Cairo.', okLabel: 'امسح', okType: 'danger', onOk: async () => {
        const r = await S0.removeFont(f.id); if (!r.ok) { K.toast(r.message || 'تعذّر المسح', 'error'); return; }
        brand.fonts = Object.assign({}, FONT_DEF, r.fonts); applyBrand(); saveBrand(); LOGV('settings.brand.font', 'خط اتمسح'); K.toast('اتمسح الخط', 'success'); R(); } }) }));
    list.forEach((f) => S0.loadFont(f));
    return h('div', { class: 'own-fonts', 'data-own-fonts': '' }, h('div', { class: 'acts-inline start' }, h('b', null, 'خطوط مرفوعة'),
      full ? h('span', { class: 't-small help' }, 'وصلت لأقصى عدد (' + (S0.FONTS_MAX || 6) + ')') : h('label', { class: 'btn btn-default sm', for: 'font-up', tabindex: '0', role: 'button', 'data-font-up': '', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, Icon('upload', 'sm'), h('span', null, 'ارفع خط من عندك')), inp,
      h('span', { class: 't-small help' }, 'WOFF2 أو WOFF أو TTF أو OTF · لحد 2MB')),
      list.length ? list.map(row) : h('div', { class: 't-small help' }, 'مفيش خطوط مرفوعة لسه.'));
  }

  // ---------- الفريق والصلاحيات ----------
  function teamSec() {
    const invites = S.members.filter((m) => m.status === 'invited');
    const subs = [{ id: 'members', label: 'الأعضاء', count: S.members.length }, { id: 'roles', label: 'الأدوار والصلاحيات' }, { id: 'invites', label: 'الدعوات المعلّقة', count: invites.length }];
    const out = [K.SubTabs({ items: subs, active: st.teamSub, onChange: (id) => { st.teamSub = id; R(); }, label: 'الفريق والصلاحيات' })];
    const stTag = (m) => K.Tag(m.status === 'active' ? 'success' : m.status === 'invited' ? 'info' : 'error', m.status === 'active' ? 'نشط' : m.status === 'invited' ? 'دعوة معلّقة' : 'موقوف');
    if (st.teamSub === 'members') {
      const q = st.mq.trim(); const list = S.members.filter((m) => !q || m.name.includes(q) || m.email.includes(q));
      const srch = h('input', { type: 'search', placeholder: 'ابحث بالاسم أو الإيميل', 'aria-label': 'بحث في الأعضاء', value: st.mq }); srch.addEventListener('input', () => { st.mq = srch.value; const p = srch.selectionStart; R(); const n = document.querySelector('#pg-settings input[type=search]'); if (n) { n.focus(); n.setSelectionRange(p, p); } });
      // تحديد جماعي (owner 31 Oct): تغيير الدور · إيقاف/تفعيل · إعادة إرسال الدعوات (المالك مش بيتحدد)
      const pickM = (ids) => S.members.filter((m) => ids.includes(m.id) && m.id !== 'M01');
      const MB = K.Bulk({ key: 'set-members', ids: list.filter((m) => m.id !== 'M01').map((m) => m.id), noun: 'عضو', render: R, actions: [
        { id: 'role', label: 'تغيير الدور', icon: 'users', run: (ids, done) => K.form({ title: 'تغيير دور ' + ids.length + ' أعضاء', values: { role: liveNames()[1] || liveNames()[0] }, submitLabel: 'غيّر الدور', fields: (f, e, set) => [K.field.select('role', 'الدور الجديد', liveNames(), f, e, set, { required: true }), U.InlineNote({ children: 'الصلاحيات المخصصة لكل عضو بتفضل زي ما هي.' })], submit: async (f) => { const id = roleIdOf(f.role); let n = 0; for (const m of pickM(ids)) { if (!m.uid || !id) continue; const r = await SETT().setMemberRole(m.uid, id); if (!r.ok) { fail(r, 'تغيير الدور'); continue; } LOGV('settings.member.role', m.name + ': ' + m.role + ' ← ' + f.role); m.role = f.role; n++; } done('اتغير دور ' + n + ' أعضاء لـ ' + f.role); } }) },
        { id: 'suspend', label: 'إيقاف', icon: 'alert', danger: true, run: (ids, done) => { const l = pickM(ids).filter((m) => m.status === 'active'); if (!l.length) { K.toast('مفيش أعضاء نشطين في المحدد', 'error'); return; } K.form({ title: 'إيقاف ' + l.length + ' أعضاء', values: { reason: '' }, note: U.InlineNote({ kind: 'warning', children: l.map((m) => m.name).join('، ') + ' — مش هيقدروا يدخلوا السيستم لحد ما تفعّلهم تاني.' }), fields: (f, e, set) => [K.field.area('reason', 'سبب الإيقاف', f, e, set, { required: true, rows: 2 })], validate: (f) => K.req(f, ['reason']), submitLabel: 'إيقاف', submitType: 'danger', submit: async (f, md) => { let n = 0; for (const m of l) { if (!m.uid) continue; const r = await SETT().setMemberStatus(m.uid, 'suspended', f.reason); if (!r.ok) { fail(r, 'الإيقاف'); continue; } m.status = 'suspended'; n++; } md.close(); done('اتوقف ' + n + ' أعضاء'); } }); } },
        { id: 'activate', label: 'تفعيل', icon: 'check', run: (ids, done) => { const l = pickM(ids).filter((m) => m.status === 'suspended'); if (!l.length) { K.toast('مفيش أعضاء موقوفين في المحدد', 'error'); return; } (async () => { let n = 0; for (const m of l) { if (!m.uid) continue; const r = await SETT().setMemberStatus(m.uid, 'active', ''); if (!r.ok) { fail(r, 'التفعيل'); continue; } m.status = 'active'; n++; } done('اتفعّل ' + n + ' أعضاء'); })(); } },
        { id: 'resend', label: 'إعادة إرسال الدعوات', icon: 'send', run: (ids, done) => { const l = pickM(ids).filter((m) => m.status === 'invited'); if (!l.length) { K.toast('مفيش دعوات معلّقة في المحدد', 'error'); return; } done('اتبعتت ' + l.length + ' دعوة تاني'); } }] });
      out.push(K.Section('الأعضاء', [h('div', { class: 'toolbar' }, h('label', { class: 'search-field' }, Icon('search', 'sm'), srch), h('span', { class: 'grow' }), Button({ type: 'primary', label: '+ إضافة عضو', onClick: () => invite() })),
        // the owner 15 Nov («شيل قنوات خدمة العملاء و المدير المسؤول و الصلاحيات المخصصة»): the three columns are gone — the channels and the
        // custom permissions stay in ⋮, the direct manager in «الموارد البشرية › تعديل الوظيفة»
        MB.bar(), U.Table({ headers: [MB.head(), 'العضو', 'الدور', 'أدوار إضافية', 'المستوى', 'الحالة', 'آخر دخول', ''], rows: list.map((m) => [m.id === 'M01' ? '' : MB.box(m.id, m.name), h('span', { class: 'mlink' }, U.Avatar(m.name), h('span', null, h('b', null, m.name), h('small', { dir: 'ltr' }, m.email))), m.id === 'M01' ? K.Tag('brand', 'أدمن (المالك)') : roleSelect(m), extraRolesBtn(m) || h('span', { class: 'help', 'data-extra-none': m.id }, '—'), levelCell(m), stTag(m), m.lastLogin || '—',
          m.id === 'M01' ? h('span', { class: 't-small help' }, '—') : K.RowMenu([{ label: 'صلاحيات مخصصة', icon: 'sliders', run: () => customPerms(m) }, { label: 'قنوات خدمة العملاء', icon: 'headset', run: () => memberChans(m) }, { label: 'تنبيهات مخصصة', icon: 'bell', run: () => memberAlerts(m) }, m.status === 'active' ? { label: 'فتح الملف', icon: 'users', run: () => { location.hash = 'hr-team'; } } : null, m.status === 'invited' ? { label: 'إعادة إرسال الدعوة', icon: 'send', run: () => K.toast('اتبعتت الدعوة تاني لـ ' + m.email) } : null, m.status === 'invited' ? { label: 'إلغاء الدعوة', icon: 'close', danger: true, run: () => cancelInvite(m) } : { label: m.status === 'suspended' ? 'إعادة تفعيل' : 'إيقاف العضو', icon: 'alert', danger: m.status !== 'suspended', run: () => suspend(m) }, m.uid && m.uid !== (window.IBDirectory.me() || {}).id ? { label: 'حذف العضو نهائي', icon: 'trash', danger: true, run: () => deleteMember(m) } : null].filter(Boolean), 'إجراءات ' + m.name)]) }),
        note('العضو الجديد بيتضاف من «الموارد البشرية › إضافة عضو» بدوره: بيوصله إيميل بلينك يعمل منه الباسورد بتاعه (لما Resend يبقى متظبط في «الربط والمفاتيح»)، وغير كده باسورد مؤقت بيظهر مرة واحدة. «ابعت إيميل الباسورد تاني» و«باسورد مؤقت جديد» من قايمة العضو في الموارد البشرية.'), U.InlineNote({ children: 'الإيقاف بيقفل الدخول فورًا ويحتفظ بسجل نشاطه وأوردراته وحركاته، وإعادة التفعيل من ⋮ بجانب العضو. «حذف العضو نهائي» من ⋮ هنا أو من الموارد البشرية — بس لعضو ماعملش أي حاجة في السيستم؛ اللي له سجل بيتوقف مش بيتمسح.' })],
        null, { noun: ['عضو', 'الأعضاء'], total: S.members.filter((m) => m.status === 'active').length + ' نشطين · ' + invites.length + ' دعوة معلّقة', sub: 'المالك لا يمكن إزالته ولا تخفيض دوره' }));
    } else if (st.teamSub === 'roles') out.push(...rolesView());
    else out.push(K.Section('الدعوات المعلّقة', invites.length ? U.Table({ headers: ['الإيميل', 'الدور', 'اتبعتت', 'بتنتهي', ''], rows: invites.map((m) => [h('span', { dir: 'ltr' }, m.email), m.role, m.invitedAt || 'النهارده', 'بعد 6 أيام', h('div', { class: 'acts-inline' }, Button({ size: 'sm', label: 'إعادة إرسال', onClick: () => K.toast('اتبعتت الدعوة تاني') }), Button({ type: 'text', size: 'sm', label: 'إلغاء', onClick: () => cancelInvite(m) }))]) }) : K.Empty('مفيش دعوات معلّقة', 'ادعي عضو جديد من «الأعضاء».'), [Button({ type: 'primary', label: '+ إضافة عضو', onClick: () => invite() })]));
    return out;
  }
  function roleSelect(m) { return h('div', { class: 'inline-sel' }, U.Select({ id: 'role-' + m.id, label: '', options: liveNames().map((r) => ({ value: r, label: r })), value: m.role, onChange: (v) => { const old = m.role; m.role = v; LOGV('settings.member.role', m.name + ': ' + old + ' ← ' + v); K.toast('دور ' + m.name + ' بقى ' + v); R(); } })); }
  const SYM = { F: ['✓', 'مسموح', 'full'], P: ['▣', 'جزئي (عرض بدون تعديل)', 'part'], N: ['☐', 'غير مسموح', 'none'] };
  const pmMark = (c) => (c === 'N' ? '○' : Icon(c === 'F' ? 'check' : 'eye', 'sm')); // decision 6: the notifications matrix's marks
  // the owner 18 Nov («الاختيارات دي عايزها تبقي نظام bullet points … كلهم علامة صح و انا اختار … فوق كلمة مسموح او عرض بس او لا حط جمبهم
  // الايقونات بتاعتهم و خلي لا دي تبقي غير مسموح»): each cell is a round radio — the chosen one holds ✓ whatever its column — and the
  // column heads carry the marks with their names (agents-brain decision 21)
  const PM_HEAD = { F: 'مسموح', P: 'عرض بس', N: 'غير مسموح' };
  // owner batch 2 decision 2: the three levels of a role (0096 — profiles.level, roles.level_perms)
  const PLEVELS = [['manager', 'صلاحيات المدير', 'مدير'], ['employee', 'صلاحيات الموظف', 'موظف'], ['viewer', 'صلاحيات المشاهد', 'مشاهد']];
  const levelName = (l) => (PLEVELS.find((x) => x[0] === l) || PLEVELS[1])[2];
  const memberLevel = (m) => m.level || 'employee';
  // a member's level on his main role (the admin; the owner and an admin have none)
  function levelSelect(m) {
    if (!m.uid || roleIdOf(m.role) === 'admin') return null;
    return h('div', { class: 'inline-sel' }, U.Select({ id: 'lvl-' + m.id, label: '', options: PLEVELS.map(([v, , l]) => ({ value: v, label: l })), value: memberLevel(m), onChange: async (v) => { const old = memberLevel(m); const r = await SETT().setMemberLevel(m.uid, v); if (!r.ok) { fail(r, 'تغيير المستوى'); R(); return; } m.level = v; K.toast('مستوى ' + m.name + ': ' + levelName(old) + ' ← ' + levelName(v), 'success'); R(); } }));
  }
  // the owner 15 Nov («قدام كل عضو الدور والمستوى مدير أو موظف …»): the level in its own column — the admin has none (all the permissions);
  // the responsible manager's column was dropped the same day (the HR job popup sets it)
  const isAdminRow = (m) => m.id === 'M01' || roleIdOf(m.role) === 'admin';
  function levelCell(m) {
    if (!m.uid) return h('span', { class: 't-small help' }, '—');
    if (isAdminRow(m)) return h('span', { class: 't-small help', 'data-member-level': 'admin' }, 'أدمن — كل الصلاحيات');
    return levelSelect(m);
  }
  function setPLevel(level) { if (!C.permsBy || !C.permsBy[level]) return; st.plevel = level; C.perms.splice(0, C.perms.length, ...C.permsBy[level]); }
  function rolesView() {
    const L = live(); const all = C.perms.every(([g]) => st.open[g] !== false);
    const fullCount = (ci) => C.perms.reduce((n, [, rows]) => n + rows.filter(([, v]) => (ci === 0 ? 'F' : (v[ci] || 'N')) === 'F').length, 0);
    const isOpen = (g) => st.open[g] !== false;
    // the owner 15 Nov («في حالة اختيار الدور بحدد المستوى موظف ولا مدير، وشيل أسامي باقي الأدوار بحيث لما أدوس على كل دور أقدر أحدد
    // المستوى وصلاحيات المستوى»): one role at a time — the first that is not the admin until one is picked — its levels under it, and
    // the matrix is that role at that level only
    const open = L.find(([r]) => r === st.roleOpen) || L.find(([, ci]) => ci !== 0) || L[0]; const one = open ? [open] : [];
    const lvName = (PLEVELS.find(([lv]) => lv === st.plevel) || PLEVELS[1])[1];
    const levelPanel = !open ? null : open[1] === 0 ? h('div', { class: 'role-levels', 'data-role-levels': open[0] }, h('span', { class: 't-small help' }, 'الأدمن عنده كل الصلاحيات — مالوش مستويات'), Button({ type: 'text', size: 'sm', label: 'إعدادات الدور', onClick: () => rolePopup(open[0], open[1]) }))
      : h('div', { class: 'role-levels', 'data-role-levels': open[0] }, h('span', { class: 't-small help' }, 'المستوى:'), PLEVELS.map(([lv, , short]) => { const n = S.members.filter((m) => m.role === open[0] && memberLevel(m) === lv).length;
        return h('button', { type: 'button', class: 'chip' + (st.plevel === lv ? ' on' : ''), 'aria-pressed': String(st.plevel === lv), 'data-role-level': lv, onClick: () => { setPLevel(lv); R(); } }, short + ' · ' + n); }),
        Button({ type: 'text', size: 'sm', label: 'إعدادات الدور', onClick: () => rolePopup(open[0], open[1]) }));
    return [K.Section('الأدوار', [h('div', { class: 'chips' }, L.map(([r]) => h('button', { type: 'button', class: 'list-chip role-chip' + (open && open[0] === r ? ' on' : ''), 'aria-pressed': String(!!open && open[0] === r), title: roleDesc(r), 'data-role-chip': r, onClick: () => { st.roleOpen = r; R(); } }, r + ' · ' + S.members.filter((m) => m.role === r).length)), Button({ type: 'text', label: '+ دور مخصص', onClick: () => customRole() })), levelPanel], null, { sub: 'اختار الدور، وبعدين المستوى (مدير · موظف · مشاهد) — المصفوفة تحت بتبقى صلاحيات المستوى ده في الدور ده بس. «إعدادات الدور» للبيانات والتنبيهات والحذف. الدور الإضافي للعضو بيتحسب بصلاحيات «الموظف».' }),
      // owner batch 14 Nov decision 6: the same look as «التنبيهات حسب الدور» — marks with icons (✓ مسموح · 👁 عرض بس · ○ لا), a legend on
      // top, each group a header with its permissions and a count, the role row sticky under the top bar until the matrix ends
      K.Section('مصفوفة الصلاحيات' + (open ? ' — ' + open[0] + (open[1] === 0 ? '' : ' · ' + lvName) : ''), [h('div', { class: 'legend t-small' }, h('span', { class: 'pm sens' }, Icon('alert', 'sm'), ' صلاحية حساسة')),
        h('p', { class: 't-small help ntf-hint' }, 'اختار لكل صلاحية: مسموح أو عرض بس أو غير مسموح. الصفوف الحساسة تغييرها بيطلب تأكيد وبيتسجل في سجل النشاط. التجاوز لعضو: الأعضاء ← ⋮ ← صلاحيات مخصصة.'),
        h('div', { class: 'mx-wrap', 'data-perm-matrix': '' }, h('div', { class: 'matrix mx-one', style: '--cols:' + one.length }, h('div', { class: 'mx-row mx-head' }, h('span', null, 'الصلاحية'), one.map(([r, ci]) => h('span', { class: 't-label-s mx-rolehead' }, h('span', { class: 'mx-rt' }, h('b', { class: 'mx-rt-name' }, r + (ci === 0 ? '' : ' · ' + lvName.replace('صلاحيات ', ''))), h('span', { class: 'mx-rt-n' }, fullCount(ci) + ' كاملة')),
            h('span', { class: 'mx-opts', 'aria-hidden': 'true' }, ['F', 'P', 'N'].map((o) => h('span', { class: 'pm-h', 'data-pm-head': o }, pmMark(o), ' ' + PM_HEAD[o])))))),
          C.perms.map(([g, rows]) => h('div', { class: 'mx-group' + (isOpen(g) ? ' open' : '') }, h('div', { class: 'mx-gh' }, h('button', { type: 'button', class: 'acc-t', 'aria-expanded': String(isOpen(g)), onClick: () => { st.open[g] = !isOpen(g); R(); } }, h('span', { class: 't-label' }, g), h('span', { class: 't-small acc-d' }, rows.slice(0, 3).map((x) => x[0]).join(' · ') + (rows.length > 3 ? ' …' : ''))), h('span', { class: 't-small meta' }, rows.length + ' صلاحيات'), IconButton({ icon: isOpen(g) ? 'chevU' : 'chevD', label: (isOpen(g) ? 'طي ' : 'فتح ') + g, onClick: () => { st.open[g] = !isOpen(g); R(); }, attrs: { class: 'icon-btn acc-tog', 'aria-expanded': String(isOpen(g)) } })),
            isOpen(g) ? rows.map(([name, v, sens], ri) => h('div', { class: 'mx-row' + (sens ? ' sens' : '') }, h('span', null, sens ? Icon('alert', 'sm') : null, name), one.map(([r, ci]) => { const c = ci === 0 ? 'F' : (v[ci] || 'N');
              // ش32 (the owner 16 Nov — «ظبطلي الجدول ده يبقي بشكل احترافي و منظم»): the three choices side by side, the current one filled —
              // a click picks it (no more cycling); the admin's row is all granted and fixed
              return h('div', { class: 'pm-seg', role: 'radiogroup', 'aria-label': name + ' — ' + r }, ['F', 'P', 'N'].map((o) => { const on = o === c;
                return h('button', { type: 'button', class: 'pm pm-' + SYM[o][2] + (on ? ' on' : ' off'), role: 'radio', 'aria-checked': String(on), disabled: ci === 0 || on,
                  'aria-label': name + ' — ' + r + ': ' + SYM[o][1] + (on ? ' (الحالي)' : ''), title: ci === 0 ? 'الأدمن عنده كل الصلاحيات' : on ? SYM[o][1] + ' — الحالي' : 'خليها ' + SYM[o][1],
                  onClick: () => togglePerm(g, rows, ri, ci, c, !!sens, name, r, o) }, h('span', { class: 'pm-dot' }, on ? Icon('check', 'sm') : null)); })); }))) : null)))),
        note('الأدمن لا يقدر يشيل صلاحية «تعديل الفريق والربط» من نفسه لو هو آخر أدمن (self-lockout guard). التجاوز الفردي لعضو بيتعمل من صفحة الأعضاء ← ⋮ ← «صلاحيات مخصصة».')],
        [Button({ label: 'فتح الكل', onClick: () => { C.perms.forEach(([g]) => { st.open[g] = true; }); R(); } }), Button({ label: 'اغلاق الكل', onClick: () => { C.perms.forEach(([g]) => { st.open[g] = false; }); R(); } })], { th: false, sub: 'مين يقدر يعمل إيه — نفس شكل «التنبيهات حسب الدور»' })];
  }
  function togglePerm(g, rows, ri, ci, c, sens, name, role, to) {
    const nx = to || (c === 'F' ? 'P' : c === 'P' ? 'N' : 'F'); if (nx === c) return; const apply = () => { const v = rows[ri][1].padEnd(ci + 1, 'N'); rows[ri][1] = v.slice(0, ci) + nx + v.slice(ci + 1); LOGV('settings.perm', g + ' / ' + name + ' / ' + role + ': ' + SYM[c][0] + ' ← ' + SYM[nx][0]); R(); };
    if (sens) K.confirm({ title: 'تغيير صلاحية حساسة', text: '«' + name + '» لدور «' + role + '»: ' + SYM[c][1] + ' ← ' + SYM[nx][1] + '. التغيير هيتسجل في سجل النشاط ويتبعت تنبيه للأدمن.', okLabel: 'تأكيد التغيير', onOk: apply }); else apply();
  }

  // ---------- الربط بالمنصات ----------
  function integrations() {
    waSync();
    const I = C.integrations; const con = I.filter((x) => x.status === 'متصل').length, err = I.filter((x) => x.status.startsWith('خطأ')).length;
    // «التفاصيل» (owner, 22 Oct): platforms and sync-log rows behind each number.
    const pRow = (x) => [x.name, x.status, x.last, x.dir]; const pHead = ['المنصة', 'الحالة', 'آخر مزامنة', 'الاتجاه'];
    const logHead = ['الوقت', 'المنصة', 'الكيان', 'الحدث', 'الاتجاه', 'النتيجة'];
    const today = C.syncLog.filter((r) => r[0].startsWith('اليوم')); const fails = C.syncLog.filter((r) => r[5] === 'فشل');
    const dCon = () => ({ title: 'المنصات المتصلة — ' + con + ' من ' + I.length, summary: [{ label: 'متصل', value: String(con) }, { label: 'فيها خطأ', value: String(err) }, { label: 'مش متصل', value: String(I.length - con - err) }], headers: pHead, rows: I.filter((x) => x.status === 'متصل').map(pRow), source: 'الإعدادات › الربط بالمنصات' });
    const dErr = () => ({ title: 'منصات فيها خطأ — ' + err, sub: 'اربطها تاني من كارت المنصة («ربط تاني»)', summary: [{ label: 'فيها خطأ', value: String(err) }], headers: pHead, rows: I.filter((x) => x.status.startsWith('خطأ')).map(pRow), empty: 'كل المنصات المتصلة شغالة.', source: 'الإعدادات › الربط بالمنصات' });
    const dEv = () => ({ title: 'أحداث متزامنة اليوم — 312', sub: 'العدّاد = كل الأحداث اللي اتزامنت النهارده (أوردرات · منتجات · عملاء · رسايل)؛ الجدول آخر ' + today.length + ' حدث من سجل المزامنة', summary: [{ label: 'أحداث اليوم', value: '312' }, { label: 'تم', value: String(today.filter((r) => r[5] === 'تم').length) + ' من آخر ' + today.length }, { label: 'فشل', value: String(today.filter((r) => r[5] === 'فشل').length) }], headers: logHead, rows: today, source: 'سجل المزامنة' });
    const dFail = () => ({ title: 'أخطاء آخر 24 ساعة — ' + fails.length, sub: I.filter((x) => x.status.startsWith('خطأ')).map((x) => x.name + ' — الربط فصل').join('، ') || 'مفيش منصة فاصلة', summary: [{ label: 'أخطاء', value: String(fails.length) }], headers: logHead, rows: fails, empty: 'مفيش أخطاء في آخر 24 ساعة.', note: '«إعادة محاولة الفاشلة» تحت سجل المزامنة بتعيد إرسالهم.', source: 'سجل المزامنة' });
    // تابس حسب النوع (owner 28 Oct): الموقع والبيانات · وسائل التواصل · الإعلانات · الذكاء الاصطناعي و API
    const ITABS = [['site', 'الموقع والبيانات'], ['social', 'وسائل التواصل والرسايل'], ['ads', 'الإعلانات'], ['ai', 'الذكاء الاصطناعي و API']];
    const kindOf = (x) => x.kind || 'site';
    const tab = ITABS.some(([id]) => id === st.itab) ? st.itab : 'site';
    const inTab = I.filter((x) => kindOf(x) === tab);
    const tabLabel = (ITABS.find(([id]) => id === tab) || [, ''])[1];
    const SUBS = { site: 'الموقع والبيانات اللي السيستم شغال عليها: الأوردرات والمنتجات والحسابات والشحن والأتمتة.',
      social: 'حسابات الرسايل والتعليقات اللي فريق خدمة العملاء بيرد منها — الأرقام والقنوات بتتدار من هنا بس.',
      ads: 'حسابات الإعلانات اللي بتغذّي صفحة «التسويق» بالصرف والحملات والكرييتيف.',
      ai: 'أدوات الذكاء الاصطناعي اللي السيستم بيشتغل بيها — كل أداة بتتربط بـ API أو MCP، والمفاتيح بتتحفظ مشفّرة ومابتظهرش تاني.' };
    const tabs = K.MainTabs({ items: ITABS.map(([id, label]) => ({ id, label: label + ' · ' + I.filter((x) => kindOf(x) === id).length })), active: tab, onChange: (id) => { st.itab = id; R(); }, label: 'أنواع الربط' });
    return [h('div', { class: 'cards' }, K.Stat('منصات متصلة', con, 'من ' + I.length, I.filter((x) => x.status === 'متصل').map((x) => x.short || x.name).join(' · '), undefined, dCon), K.Stat('منصات بها خطأ', err, 'من ' + (con + err) + ' متصلة', I.filter((x) => x.status.startsWith('خطأ')).map((x) => x.name).join('، '), undefined, dErr), K.Stat('أحداث متزامنة اليوم', 312, 'حدث', 'أوردرات · منتجات · عملاء', undefined, dEv), K.Stat('أخطاء آخر 24 ساعة', C.syncLog.filter((r) => r[5] === 'فشل').length, 'خطأ', I.filter((x) => x.status.startsWith('خطأ')).map((x) => x.name + ' — الربط فصل').join('، ') || '—', undefined, dFail)),
      h('div', { class: 'integ-tabs', 'data-itabs': '' }, tabs),
      K.Section(tabLabel, h('div', { class: 'integ-grid' }, inTab.map((p) => h('div', { class: 'card integ', 'data-integ': p.id }, h('div', { class: 'integ-h' }, h('span', { class: 'vlogo vlogo-md' }, p.letter), h('div', null, h('b', null, p.name), h('div', { class: 't-small help' }, p.desc)), K.Tag(tagFor(p.status), p.status)),
        p.conn ? h('div', { class: 'integ-conn' }, K.Tag('neutral', 'ربط: ' + p.conn)) : null,
        h('div', { class: 't-small' }, p.last), h('div', { class: 't-small help' }, p.dir),
        p.soon ? h('div', { class: 'acts-inline start' }, h('button', { type: 'button', class: 'btn btn-sm', disabled: true, 'data-integ-soon': p.id }, 'قريبًا')) : h('div', { class: 'acts-inline start' }, p.status === 'غير متصل' ? Button({ type: 'primary', size: 'sm', label: p.multi === 'wa' ? 'إدارة الأرقام' : 'ربط', attrs: p.multi === 'wa' ? { 'data-wa-open': '' } : undefined, onClick: () => (p.id === 'woo' ? wooWizard() : p.cs || p.multi ? csConnect(p) : connect(p)) }) : Button({ size: 'sm', label: p.multi === 'wa' ? 'إدارة الأرقام' : 'الإعدادات', attrs: p.multi === 'wa' ? { 'data-wa-open': '' } : undefined, onClick: () => { if (p.id === 'woo') { st.integ = 'woo'; R(); window.scrollTo(0, 0); } else if (p.multi === 'wa') { st.integ = 'wa'; R(); window.scrollTo(0, 0); } else K.toast('إعدادات ' + p.name + ' — نفس هيكل صفحة WooCommerce'); } }), Button({ size: 'sm', label: 'اختبار الاتصال', onClick: () => K.toast(p.status === 'غير متصل' ? 'المنصة مش متصلة' : p.status.startsWith('خطأ') ? 'فشل — الربط فصل، اعمل ربط تاني' : 'الاتصال سليم · 120ms', p.status === 'متصل' ? 'success' : 'error') }),
          p.multi === 'wa' ? Button({ type: 'text', size: 'sm', label: 'الأرقام (' + waChannels().length + ')', onClick: () => csConnect(p) }) : p.status === 'غير متصل' || p.status.startsWith('خطأ') ? Button({ type: 'text', size: 'sm', label: p.status.startsWith('خطأ') ? 'ربط تاني' : 'حذف', onClick: () => (p.status.startsWith('خطأ') ? (p.cs ? csConnect(p) : connect(p)) : K.toast('اتشالت من القائمة')) }) : Button({ type: 'text', size: 'sm', label: 'فصل', onClick: () => disconnect(p) }))))), [Button({ size: 'sm', icon: 'plus', label: 'ربط أداة تانية', attrs: { 'data-integ-add': '' }, onClick: () => addIntegration(tab) })], { sub: SUBS[tab] }),
      K.Section('سجل المزامنة', U.Table({ headers: ['الوقت', 'المنصة', 'الكيان', 'الحدث', 'الاتجاه', 'النتيجة'], rows: C.syncLog.map((r) => [r[0], r[1], K.Num(r[2]), r[3], h('span', { class: 't-small' }, r[4]), K.Tag(r[5] === 'تم' ? 'success' : r[5] === 'فشل' ? 'error' : 'orange', r[5])]) }), [Button({ label: 'عرض السجل الكامل', onClick: () => K.toast('بيفتح السجل الكامل') }), Button({ type: 'primary', label: 'إعادة محاولة الفاشلة', onClick: () => { C.syncLog.forEach((r) => { if (r[5] === 'فشل') r[5] = 'تم'; }); K.toast('اتعادت المحاولة', 'success'); R(); } })], { noun: ['حدث', 'الأحداث'], sub: 'آخر 50 حدث عبر كل المنصات — الأخطاء بتظهر كمان في التنبيهات (قسم «مهام»)' })];
  }
  // WhatsApp / Meta / TikTok channels are managed here only (CS channels tab removed 29 Oct); state lives in cs.api.data.channels
  function csConnect(p) { const cs = window.IBPages.all().cs; if (p.multi === 'wa') { st.integ = 'wa'; R(); window.scrollTo(0, 0); return; } if (cs && cs.api && (p.cs === 'wa1' || p.cs === 'wa2')) cs.api.qrConnect(p.cs); else connect(p); }
  function setIntegration(id, status, last) { if (String(id).startsWith('wa')) { waSync(); if (window.IBPages.current === 'settings') R(); return; } const p = C.integrations.find((x) => x.id === id || x.cs === id); if (!p) return; p.status = status; p.last = last; if (window.IBPages.current === 'settings') R(); }

  // ======================= واتساب: كارت واحد + أرقام متعددة (owner 28 Oct) =======================
  // الأرقام بتتدار من هنا بس — خدمة العملاء بتقرا نفس البيانات (cs.api.data.channels).
  const AUD = { customers: 'العملاء', vendors: 'المبتكرين' };
  function waChannels() { const cs = window.IBPages.all().cs; const ch = cs && cs.api && cs.api.data ? cs.api.data.channels : null; if (!ch) return []; return Object.keys(ch).filter((k) => k.startsWith('wa')).map((id) => ({ id: id, c: ch[id] })); }
  function waSync() {
    const p = C.integrations.find((x) => x.multi === 'wa'); const list = waChannels(); if (!p || !list.length) return;
    const on = list.filter((x) => x.c.status === 'connected').length, bad = list.filter((x) => x.c.status === 'error').length;
    p.status = bad ? 'خطأ في المزامنة' : on ? 'متصل' : 'غير متصل';
    const byAud = (a) => list.filter((x) => (x.c.aud || 'customers') === a).length;
    p.desc = 'أرقام واتساب: ' + byAud('customers') + ' للعملاء · ' + byAud('vendors') + ' للمبتكرين — كل رقم بيتربط بمسح QR';
    p.last = on + ' من ' + list.length + ' رقم متصل' + (bad ? ' · ' + bad + ' فاصل' : '');
  }
  function waPage() {
    const list = waChannels(); const cs = window.IBPages.all().cs;
    const tone = { connected: 'success', error: 'error', disconnected: 'neutral' }, lbl = { connected: 'متصل', error: 'فصل', disconnected: 'غير متصل' };
    const back = () => { st.integ = null; R(); window.scrollTo(0, 0); };
    const owners = (id) => K.chanMembers(id).map((m) => m.name);
    const rows = list.map(({ id, c }) => [h('b', null, c.name), h('span', { dir: 'ltr' }, c.number), K.Tag((c.aud || 'customers') === 'vendors' ? 'gold' : 'brand', AUD[c.aud || 'customers']),
      K.Tag(tone[c.status], lbl[c.status]),
      owners(id).length ? h('span', { class: 'chips' }, owners(id).map((n) => h('span', { class: 'list-chip' }, n))) : h('span', { class: 't-small help' }, 'الأدمن بس'),
      h('span', { class: 't-small' }, c.last || '—'), String(c.cap || '—'),
      K.RowMenu([{ label: 'تعديل', onClick: () => waEdit(id, c) }, { label: 'مين بيشتغل عليه', icon: 'users', onClick: () => waOwners(id, c) },
        c.status === 'connected' ? { label: 'فصل', danger: true, onClick: () => K.confirm({ title: 'فصل ' + c.name + '؟', text: 'الرسايل الجديدة على الرقم ده مش هتوصل، والرد الآلي والحملات عليه هيقفوا.', okType: 'danger', okLabel: 'فصل', onOk: () => { c.status = 'disconnected'; c.last = 'مش مربوط'; LOGV('settings.wa.disconnect', c.name); R(); } }) }
          : { label: c.status === 'error' ? 'إعادة الربط' : 'ربط', onClick: () => (cs && cs.api ? cs.api.qrConnect(id) : K.toast('افتح خدمة العملاء › القنوات')) },
        { label: 'حذف الرقم', danger: true, onClick: () => K.confirm({ title: 'حذف ' + c.name + '؟', text: 'الرقم هيتشال من السيستم. المحادثات القديمة بتفضل محفوظة.', okType: 'danger', okLabel: 'حذف', onOk: () => { delete cs.api.data.channels[id]; LOGV('settings.wa.remove', c.name); K.toast('اتشال ' + c.name); waSync(); R(); } }) }], 'إجراءات ' + c.name)]);
    return [h('div', { class: 'toolbar' }, Button({ type: 'text', label: '‹ الربط بالمنصات', onClick: back }), h('b', null, 'WhatsApp Business'), K.Tag(list.some((x) => x.c.status === 'error') ? 'error' : list.some((x) => x.c.status === 'connected') ? 'success' : 'neutral', list.filter((x) => x.c.status === 'connected').length + ' من ' + list.length + ' متصل')),
      K.TableSection({ title: 'أرقام واتساب', sub: 'كل رقم ليه استخدام واحد: العملاء أو المبتكرين — والرقم بيظهر في خدمة العملاء للأعضاء المحددين بس (الأدمن بيشوف الكل).',
        body: U.Table({ headers: ['الاسم', 'الرقم', 'ده لمين', 'الحالة', 'مين بيشتغل عليه', 'آخر نشاط', 'الحد اليومي', ''], rows: rows }),
        actions: [Button({ type: 'brand', size: 'sm', icon: 'plus', label: 'إضافة رقم واتساب', attrs: { 'data-wa-add': '' }, onClick: () => waEdit() })], th: false }),
      U.InlineNote({ kind: 'warning', children: 'الربط بمسح QR من تطبيق واتساب بيزنس — ربط غير رسمي: الإرسال الجماعي الكتير ممكن يعرّض الرقم للحظر. خلي لكل استخدام رقم لوحده وسيب الحد اليومي زي ما هو.' })];
  }
  function waEdit(id, c) {
    const cs = window.IBPages.all().cs; if (!cs || !cs.api) { K.toast('خدمة العملاء مش جاهزة'); return; }
    const ch = cs.api.data.channels; const isNew = !id;
    K.form({ title: isNew ? 'إضافة رقم واتساب' : 'تعديل ' + c.name, values: { name: c ? c.name : '', number: c ? c.number : '', aud: c ? (c.aud || 'customers') : 'customers', cap: String((c && c.cap) || 200) },
      fields: (f, e, set) => [K.two(K.field.text('name', 'اسم الرقم', f, e, set, { required: true, help: 'بيظهر في خدمة العملاء وفي سجل الإرسال' }), K.field.text('number', 'رقم الموبايل', f, e, set, { required: true, inputmode: 'tel', dir: 'ltr', help: 'رقم واتساب بيزنس شغال على موبايل' })),
        K.Radios({ label: 'الرقم ده لمين؟', required: true, value: f.aud, error: e.aud, onChange: (v) => set('aud', v, true), options: [{ value: 'customers', label: 'العملاء', hint: 'شات العملاء + الرد الآلي + الحملات' }, { value: 'vendors', label: 'المبتكرين', hint: 'تبليغ المبتكرين بالأوردرات والتأخير والتحويلات' }] }),
        K.field.text('cap', 'الحد اليومي للرسايل', f, e, set, { inputmode: 'numeric', help: 'بيحمي الرقم من الحظر' })],
      validate: (f) => { const er = {}; if (!String(f.name || '').trim()) er.name = 'اكتب اسم للرقم'; const n = String(f.number || '').replace(/\s/g, ''); if (!/^0?1[0-9]{9}$/.test(n)) er.number = 'رقم موبايل مصري غير صحيح'; else if (waChannels().some((x) => x.id !== id && String(x.c.number).replace(/\s/g, '') === n)) er.number = 'الرقم ده مضاف قبل كده'; if (!f.aud) er.aud = 'اختار الرقم ده لمين'; return er; },
      submitLabel: isNew ? 'إضافة الرقم' : 'حفظ',
      submit: (f) => {
        const use = f.aud === 'vendors' ? 'الاستخدام: شات المبتكرين + الرد الآلي' : 'الاستخدام: الشات + الرد الآلي + الحملات · الحد اليومي ' + f.cap;
        if (isNew) { let n = 1; while (ch['wa' + n]) n++; const key = 'wa' + n;
          ch[key] = { name: f.name, number: f.number, aud: f.aud, kind: 'qr', status: 'disconnected', last: 'مش مربوط', use: use, cap: Number(f.cap) || 200, left: Number(f.cap) || 200, today: 0, queued: 0 };
          LOGV('settings.wa.add', f.name + ' · ' + AUD[f.aud]); K.toast('اتضاف ' + f.name + ' — امسح الـ QR عشان يتربط', 'success'); waSync(); R(); cs.api.qrConnect(key); return; }
        c.name = f.name; c.number = f.number; c.aud = f.aud; c.cap = Number(f.cap) || c.cap; c.use = use;
        LOGV('settings.wa.edit', f.name); K.toast('اتحفظ'); waSync(); R();
      } });
  }
  // مين بيشتغل على القناة دي — نفس البيانات اللي في «الفريق › قنوات خدمة العملاء»
  function waOwners(id, c) {
    const staff = K.store.members.filter((m) => m.status === 'active' && !K.chanAll(m));
    const vals = {}; staff.forEach((m) => { vals['m_' + m.id] = K.canChan(m, id); });
    K.form({ title: 'مين بيشتغل على ' + c.name, values: vals,
      note: U.InlineNote({ children: 'الأدمن بيشوف كل الأرقام دايمًا. العضو اللي مش متحدد هنا مش هيشوف محادثات الرقم ده في خدمة العملاء.' }),
      fields: (f, e, set) => staff.map((m) => K.Switch({ label: m.name, hint: m.title + ' · ' + m.role, checked: !!f['m_' + m.id], onChange: (v) => set('m_' + m.id, v) })),
      submit: (f) => { staff.forEach((m) => setChan(m, id, !!f['m_' + m.id])); LOGV('settings.channel.owners', c.name + ': ' + K.chanMembers(id).map((m) => m.name).join('، ')); K.toast('اتحفظ'); R(); } });
  }
  function setChan(m, id, on) { if (!Array.isArray(m.chans)) m.chans = []; const i = m.chans.indexOf(id); if (on && i < 0) m.chans.push(id); if (!on && i > -1) m.chans.splice(i, 1); }
  const CHAN_FIXED = [['messenger', 'ماسنجر (Meta)'], ['instagram', 'إنستجرام'], ['tiktok', 'تيك توك']];
  function chanOptions() { return waChannels().map(({ id, c }) => [id, c.name + ' · ' + AUD[c.aud || 'customers']]).concat(CHAN_FIXED); }
  function memberChans(m) {
    if (K.chanAll(m)) { K.toast('الأدمن بيشوف كل القنوات'); return; }
    const opts = chanOptions(); const vals = {}; opts.forEach(([id]) => { vals['c_' + id] = K.canChan(m, id); });
    K.form({ title: 'قنوات خدمة العملاء — ' + m.name, values: vals,
      note: U.InlineNote({ children: 'العضو بيشوف في «خدمة العملاء» محادثات القنوات المحددة هنا بس. الأرقام بتتضاف من «الربط بالمنصات › واتساب».' }),
      fields: (f, e, set) => opts.map(([id, label]) => K.Switch({ label: label, checked: !!f['c_' + id], onChange: (v) => set('c_' + id, v) })),
      submit: (f) => { opts.forEach(([id]) => setChan(m, id, !!f['c_' + id])); LOGV('settings.member.chans', m.name + ': ' + K.chanList(m).length + ' قناة'); K.toast('اتحفظت قنوات ' + m.name); R(); } });
  }

  function wooPage() {
    const w = C.woo; const sv = (msg) => { LOGV('settings.woo', msg); K.toast('اتحفظ'); R(); };
    return [h('div', { class: 'toolbar' }, Button({ type: 'text', label: '‹ الربط بالمنصات', onClick: () => { st.integ = null; R(); } }), h('b', null, 'WooCommerce'), K.Tag('success', 'متصل')),
      K.Section('الاتصال', [K.two(U.TextInput({ id: 'w-url', label: 'رابط المتجر', required: true, value: 'https://ibtekr.club', onInput: () => {} }), U.TextInput({ id: 'w-ck', label: 'Consumer key', required: true, value: 'ck_•••••••••••••••••7f2a', onInput: () => {} })), U.TextInput({ id: 'w-cs', label: 'Consumer secret', required: true, value: 'cs_•••••••••••••••••91bd', onInput: () => {} }),
        h('div', { class: 'acts-inline start' }, K.Tag('success', 'الاتصال سليم · 120ms', 'check'), Button({ size: 'sm', label: 'اختبار الاتصال', onClick: () => K.toast('الاتصال سليم · 120ms', 'success') }), Button({ type: 'danger', size: 'sm', label: 'فصل المنصة', onClick: () => disconnect(C.integrations[0]) }))], null, { sub: 'مفاتيح REST API من WooCommerce › الإعدادات › متقدم — الصلاحية: قراءة/كتابة' }),
      K.Section('اتجاه المزامنة وقاعدة التعارض', [K.Radios({ label: 'الاتجاه', value: w.direction, onChange: (v) => { w.direction = v; sv('direction=' + v); }, options: [{ value: 'both', label: 'ثنائي الاتجاه (السيستم ⇄ WooCommerce)', hint: 'الموصى به — تغيير الحالة من الأوردرات يظهر على الموقع، وأوردر جديد من الموقع يظهر في السيستم' }, { value: 'in', label: 'من WooCommerce → السيستم فقط', hint: 'السيستم يقرأ ولا يكتب — مناسب لفترة التجربة' }, { value: 'out', label: 'من السيستم → WooCommerce فقط', hint: 'الموقع مرآة للسيستم' }] }),
        K.two(pick(w, 'freq', 'w-fr', 'تكرار المزامنة الاحتياطية', ['كل 5 دقايق', 'كل 15 دقيقة', 'كل 30 دقيقة', 'كل ساعة', 'يدوي'], 'لو الـ Webhook فشل'), pick(w, 'conflict', 'w-cf', 'عند التعارض', ['آخر تعديل يكسب (حسب الطابع الزمني)', 'السيستم دايمًا يكسب', 'المنصة دايمًا تكسب', 'إيقاف وطلب مراجعة يدوية'])),
        row('إشعار عند الفشل', 'بعد 3 محاولات متتالية — يظهر في التنبيهات › مهام ويُرسل لدور «أدمن»', w.failAlert, (v) => { w.failAlert = v; })], null, { sub: 'التحديث من أي طرف بيوصل للطرف التاني خلال ثوانٍ (Webhooks) — ولو الاتنين اتعدلوا في نفس الوقت تُطبَّق القاعدة' }),
      K.Section('الكيانات المتزامنة', [['orders', 'الأوردرات', 'الحالة، التأكيد، العربون، الملاحظات — ID الأوردر هو المفتاح الثابت'], ['subs', 'الأوردرات الفرعية (Dokan)', 'كل مبتكر في الأوردر = أوردر فرعي بنفس الـ ID الفرعي'], ['products', 'المنتجات والمخزون', 'الاسم، SKU، السعر، الكمية = «متاح» في المخزن — الصور للعرض فقط'], ['customers', 'العملاء', 'الاسم والهاتف والعنوان — بيانات حساسة (صلاحية خاصة)'], ['vendors', 'المبتكرين (Dokan vendors)', 'ربط حساب البائع بسجل المبتكر — النسبة من السيستم وليس من الموقع']].map(([k, t, d]) => row(t, d, w.ent[k], (v) => { w.ent[k] = v; })), null, { sub: 'اختار إيه اللي يتزامن — كل كيان له خريطة حقول خاصة' }),
      K.Section('خريطة الحالات', U.Table({ headers: ['حالة WooCommerce', 'حالة السيستم', 'الاتجاه'], rows: C.orderStatuses.map((s) => [h('code', { dir: 'ltr' }, s[2] + (s[2].includes('-for-') || s[2] === 'shipping' ? ' (custom)' : '')), K.Tag(s[1], s[0] + (s[0] === 'ملغي' ? ' (سبب إجباري في السيستم)' : '')), '⇄']) }), null, { sub: 'حالة WooCommerce ↔ حالة السيستم — السيستم هو مصدر الأسماء العربية' }),
      K.Section('خريطة الحقول — الأوردرات', U.Table({ headers: ['حقل السيستم', 'حقل WooCommerce', 'الاتجاه'], rows: [['رقم الأوردر', 'order.id', 'من المنصة فقط'], ['حالة الأوردر', 'order.status', '⇄'], ['حالة التأكيد', 'meta: _ibtekr_confirmation', '⇄'], ['قيمة العربون', 'meta: _ibtekr_deposit', '⇄'], ['تعليق خدمة العملاء', 'order.customer_note (private)', 'من السيستم فقط'], ['تاريخ تبليغ المبتكر', 'meta: _ibtekr_vendor_notified', 'من السيستم فقط'], ['حالة التسليم (محسوبة)', '—', '— لا تُزامن']].map((r) => [r[0], h('code', { dir: 'ltr' }, r[1]), r[2]]) }), null, { sub: 'الحقول المحسوبة (التأخير، العمولة) لا تُكتب للموقع' }),
      h('section', { class: 'card danger-zone' }, h('h2', { class: 't-h5' }, 'فصل WooCommerce'), vrow('الفصل بيوقف المزامنة فورًا ويحتفظ بكل البيانات المستوردة', 'إعادة الربط بتعيد المزامنة من آخر نقطة.', Button({ type: 'danger', label: 'فصل المنصة', onClick: () => disconnect(C.integrations[0]) })))];
  }

  // ---------- إعدادات المبتكرين ----------
  // owner batch 2 decision 17 («خليها تبقي نقطة بداية حساب الايام … مربعين … هنشيل القواعد الخاصة»): the delay rules in two boxes —
  // the start point, the order (risk N days before the longest making days of its products end, late once past unless shipped — the
  // statuses that stop the counter) and the sub-order (late once its making days are past, risk N days before); the default making
  // days. Saved in the row «makers» as `delay` (IbtekrOps.delayRules — the same on the server: _shared/delay.js)
  const START_LABELS = { confirm: 'تاريخ التأكيد', order: 'تاريخ الأوردر', notify: 'تاريخ تبليغ المبتكر' };
  const START_HELP = { confirm: 'الأوردر والأوردرات الفرعية من تاريخ تأكيد الأوردر (غير المؤكد مالوش تأخير)', order: 'الأوردر والأوردرات الفرعية من تاريخ الأوردر', notify: 'الأوردر الفرعي من تاريخ تبليغ المبتكر بس (من غيره مالوش تأخير) — والأوردر من تاريخ تأكيده' };
  function delaySec(m) {
    const XO = window.IbtekrOps; const D = XO && XO.delayRules ? XO.delayRules(m.delay) : Object.assign({ start: 'confirm', orderRisk: 2, subRisk: 2, lead: 7, stop: [] }, m.delay || {});
    const set = (k, v, label) => { m.delay = Object.assign({}, D, { [k]: v }); LOGV('settings.change', 'قواعد التأخير · ' + label); K.toast('اتحفظ'); R(); };
    const num = (k, id, label, opts, help) => h('div', null, U.Select({ id, label, options: opts.map((x) => ({ value: String(x), label: x + ' يوم' })), value: String(D[k]), onChange: (v) => set(k, Number(v), label + ' = ' + v) }), help ? h('div', { class: 't-small help' }, help) : null);
    const S0 = SETT(); const bases = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.order) || ['معلّق', 'قيد الانتظار', 'جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن', 'مكتمل', 'استرجاع', 'ملغي', 'فشل'];
    const stopChips = h('div', { class: 'chips', 'data-delay-stop': '' }, bases.map((b) => { const on = D.stop.includes(b); return h('button', { type: 'button', class: 'chip', role: 'checkbox', 'aria-checked': String(on), 'data-delay-st': b, onClick: () => set('stop', on ? D.stop.filter((x) => x !== b) : D.stop.concat([b]), 'الحالات اللي بتوقف العدّاد') }, LB0('order', b)); }));
    const chips = h('div', { class: 'acts-inline start' }, U.DelayBadge('ok'), U.DelayBadge('risk'), U.DelayBadge('late'));
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    return [K.Section('قواعد التأخير', [
      h('div', null, U.Select({ id: 'dl-start', label: 'نقطة بداية حساب الأيام', options: Object.entries(START_LABELS).map(([v, l]) => ({ value: v, label: l })), value: D.start, onChange: (v) => set('start', v, 'نقطة البداية = ' + START_LABELS[v]) }), h('div', { class: 't-small help', 'data-delay-start-help': '' }, START_HELP[D.start])),
      num('lead', 'dl-lead', 'مدة التصنيع الافتراضية', [3, 5, 7, 10, 12, 14, 15, 20, 25, 30], 'لما المنتج والمبتكر مالهمش مدة تصنيع'),
      vrow('معاينة الشارات', '', chips)], null, { th: false, sub: 'الحالة دايمًا محسوبة من القواعد دي في الصفحات والتنبيهات والرد الآلي — مابتتكتبش بالإيد' }),
      h('div', { class: 'dl-boxes' },
        K.Section('قواعد تأخير الأوردر الرئيسي', [
          num('orderRisk', 'dl-orisk', '«قابل للتأخير» قبل نهاية أطول مدة تصنيع بـ', range(0, 7), 'أطول مدة تصنيع في منتجات الأوردر اللي لسه مفتوحة'),
          vrow('«متأخر»', 'بعد ما أطول مدة تصنيع تخلص ولسه الأوردر ماتحوّلش للشحن', K.Tag('error', 'متأخر')),
          U.FieldShell({ id: 'dl-stop', label: 'الحالات اللي بتوقف العدّاد', help: 'الأوردر في الحالات دي عمره ما بيتحسب متأخر (الحالة المضافة بتتحسب زي أساسها)' }, stopChips)], null, { th: false }),
        K.Section('قواعد تأخير الأوردر الفرعي', [
          num('subRisk', 'dl-srisk', '«قابل للتأخير» قبل نهاية مدة التصنيع بـ', range(0, 7), 'مدة التصنيع = بتاعة المنتج، وإلا بتاعة المبتكر، وإلا الافتراضية'),
          vrow('«متأخر»', 'بعد ما مدة تصنيعه تخلص ولسه ماتشحنش', K.Tag('error', 'متأخر'))], null, { th: false }))];
  }
  // Safwat 13 Dec (0246 — docs/superpowers/plans/2026-12-13-maker-exec.md): «قواعد التنفيذ» — the switch that puts a maker's published
  // products to draft once his «قيد التنفيذ» orders or pieces reach his limit, the default limits (each maker's own from «الاتفاق التجاري»),
  // how far before a limit the team is told, and how far under it the team is asked to bring his products back. Saved in the row «makers»
  // as `exec` (woo-sync exec_tick reads it — _shared/maker-exec.js execRules)
  function execSec(m) {
    const MX = window.IBMakerExec; const D = MX ? MX.EXEC_DEF : { on: false, orders: 8, pieces: 8, warn: 2, back: 2 };
    const E = Object.assign({}, D, m.exec || {});
    const set = (k, v, label) => { m.exec = Object.assign({}, E, { [k]: v }); LOGV('settings.change', 'قواعد التنفيذ · ' + label); K.toast('اتحفظ'); R(); };
    const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    const sel = (k, id, label, opts, unit, help) => h('div', null, U.Select({ id, label, search: false, options: opts.map((x) => ({ value: String(x), label: x + ' ' + unit })), value: String(E[k]), onChange: (v) => set(k, Number(v), label + ' = ' + v) }), help ? h('div', { class: 't-small help' }, help) : null);
    return K.Section('قواعد التنفيذ', [
      row('إيقاف مؤقت للمبتكر في حالة الوصول للحد الأقصى للتنفيذ', 'أول ما الأوردرات أو القطع اللي «قيد التنفيذ» عنده توصل للحد (أيهما الأول) — منتجاته المنشورة على الموقع بتتحوّل درافت بعد تنبيه، ولما شغله يقل الفريق بيقرر يرجّعها', E.on === true, (v) => { m.exec = Object.assign({}, E, { on: v }); }),
      K.two(sel('orders', 'ex-orders', 'العدد الافتراضي للأوردرات قيد التنفيذ', range(1, 30), 'أوردر', 'لكل مبتكر من غير حد خاص — والحد الخاص من «الاتفاق التجاري» في ملفه'),
        sel('pieces', 'ex-pieces', 'العدد الافتراضي للقطع قيد التنفيذ', range(1, 60), 'قطعة')),
      K.two(sel('warn', 'ex-warn', 'تنبيه قبل الوصول للحد بـ', range(0, 10), 'أوردر / قطعة', '0 = من غير تنبيه قبلها'),
        sel('back', 'ex-back', 'تنبيه الرجوع لما يبقى أقل من الحد بـ', range(1, 10), 'أوردر / قطعة', 'الأوردرات والقطع الاتنين — والتنبيه بيسأل الفريق «رجّع المنتجات» ولا «بعدين»'))],
      null, { th: false, cls: 'exec-rules', sub: 'مين يجيله التنبيه — الأدوار أو المبتكر نفسه — من «الإعدادات › التنبيهات › متابعة المبتكرين › حدود التنفيذ».' });
  }
  function makersV6() {
    const m = C.makers;
    return [...delaySec(m), execSec(m),
      K.Section('التنشيط وإيقاف التنشيط', [row('اقتراح إيقاف تلقائي عند تكرار التأخير', 'لو ≥ 3 أوردرات متأخرة خلال 30 يوم ← تنبيه «مراجعة تنشيط المبتكر»', m.autoLate, (v) => { m.autoLate = v; }), row('اقتراح إيقاف عند عدم الرد', 'لو ≥ 2 طلب «مشكلة مبتكر» بدون رد 48 ساعة', m.autoNoReply, (v) => { m.autoNoReply = v; }), row('إيقاف تلقائي عند انتهاء العقد', 'بعد 7 أيام من انتهاء العقد بدون تجديد', m.autoContract, (v) => { m.autoContract = v; }), row('إعادة التنشيط تتطلب موافقة أدمن', 'المبتكر الموقوف يرجع «نشط» بعد مراجعة السبب', m.reactivate, (v) => { m.reactivate = v; }),
        K.two(pick(m, 'openEffect', 'mk-oe', 'أثر الإيقاف على الأوردرات المفتوحة', ['تستمر حتى الإغلاق + تنبيه لخدمة العملاء', 'تتحوّل لمبتكر تاني']), pick(m, 'siteEffect', 'mk-se', 'أثر الإيقاف على الموقع', ['إخفاء منتجاته + منع أوردرات جديدة', 'منع أوردرات جديدة فقط', 'لا شيء (داخلي)'])),
        vrow('أسباب الإيقاف (قائمة)', 'تُعدَّل من «القوائم والحالات»', h('b', null, C.otherLists.stop.join(' · ')))], null, { sub: 'الإيقاف التلقائي بينزل كتنبيه «مهام» للموافقة — مفيش إيقاف بدون قرار بشري. السبب إجباري ويتسجل في ملف المبتكر' }),
      K.Section('الافتراضيات عند إضافة مبتكر جديد', [K.two(pick(m, 'rate', 'mk-rate', 'نسبة عمولة إبتكر الافتراضية', ['30%', '35%', '40%', '45%', '50%'], 'النطاق الحالي 30% – 65% · إبتكر الداخلي 100%'), pick(m, 'newStatus', 'mk-ns', 'حالة المبتكر الجديد', ['نشط فورًا', 'نشط بعد رفع العقد', 'معلّق للمراجعة'])), K.two(pick(m, 'contractLen', 'mk-cl', 'مدة العقد الافتراضية', ['6 شهور', '12 شهر', '24 شهر']), pick(m, 'contractAlert', 'mk-ca', 'تنبيه قبل انتهاء العقد', ['قبل 15 يوم', 'قبل 30 يوم', 'قبل 60 يوم'], 'يظهر في التنبيهات › مهام (أولوية عالية)')), pick(m, 'category', 'mk-cat', 'فئة المبتكر الافتراضية', ['— بدون'].concat(mainCatNames().length ? mainCatNames() : C.otherLists.categories))], null, { sub: 'تُملأ تلقائيًا في بوب أب «إضافة مبتكر» وتظل قابلة للتعديل لكل مبتكر' }),
      fakeSec(m),
      depositSec(m),
      loginBankSec(m)];
  }
  // the owner 15 Nov (docs/superpowers/plans/2026-11-15-fake-discount.md decision 2 — «نحط ف الاعدادات حاجة لحساب الخصم الوهمي الافتراضي»):
  // the tiers of the sale price that give «قبل الخصم» (the row «makers», key `fake`). The popup is IBFakeDiscount's — the studio's
  // prices step opens the same one for a batch.
  function fakeSec(m) {
    const FK = window.IBFakeDiscount; const PD0 = window.IbtekrProducts; if (!FK || !PD0 || !PD0.fakeRule) return null;
    const rule = PD0.fakeRule(m.fake); const L = FK.lines(rule);
    const edit = () => FK.editor({ title: 'الخصم الوهمي الافتراضي', rule, onSave: (r) => { m.fake = r; LOGV('settings.change', 'الخصم الوهمي = ' + (r ? r.tiers.length : 0) + ' شريحة'); K.toast(r ? 'اتحفظت الشرايح' : 'رجع للطريقة القديمة', 'success'); R(); } });
    return K.Section('الخصم الوهمي الافتراضي', L.length ? U.Table({ cls: 'mini-table', headers: ['سعر البيع', 'قبل الخصم = سعر البيع'], rows: L.map((x, i) => [h('span', { 'data-fake-range': String(i + 1) }, x[0]), h('b', { 'data-fake-add': String(i + 1), dir: 'ltr' }, x[1])]) })
      : K.Empty('مفيش شرايح', '«قبل الخصم» بيتحسب بالطريقة القديمة: ' + FK.OLD),
      [Button({ type: 'text', size: 'sm', icon: L.length ? 'sliders' : 'plus', label: L.length ? 'تعديل الشرايح' : 'إضافة شرايح', attrs: { 'data-fake-edit': '' }, onClick: edit })],
      { th: false, sub: '«قبل الخصم» (السعر المشطوب على الموقع) لأي منتج بيتسعّر من سعر المبتكر — في رفع الشيت وصفحة المنتج والتعديل الجماعي. ولدفعة بعينها تتغيّر من خطوة «الأسعار».' });
  }
  window.IBMakerDefaults = () => C.makers;
  // owner batch 2 decision 19: «سياسة العربون» = rules (name · when the order is over an amount · the percent), «+ إضافة قاعدة»; the
  // highest «over» an order passes wins (depositFor). An old single choice becomes one rule.
  const depRules = (m) => { if (!Array.isArray(m.depositRules)) m.depositRules = /بدون/.test(String(m.deposit || '')) ? [] : [{ name: 'الأوردرات الكبيرة', over: 3000, pct: 50 }]; return m.depositRules; };
  const depositFor = (rules, total) => (rules || []).filter((r) => Number(total) > Number(r.over)).sort((a, b) => b.over - a.over)[0] || null;
  window.IBDepositRule = (total) => depositFor(depRules(C.makers), total);
  // a deposit rule's popups — the page's, and the developer's chat's (2026-11-29-settings-chat.md decision 18): `after(msg)` saves its
  // own way (the page: its log, which saves the row «makers» in a moment); `pre` = what the chat was told
  function depEdit(m, i, after, pre) {
    const L = depRules(m); const done = after || depAfter; const cur = i == null ? Object.assign({ name: '', over: '', pct: '' }, pre && pre.name ? { name: pre.name } : {}) : L[i];
      K.form({ title: i == null ? 'قاعدة عربون جديدة' : 'تعديل «' + cur.name + '»', values: { name: cur.name, over: String(cur.over), pct: String(cur.pct) },
        fields: (f, e, set) => [K.field.text('name', 'الاسم', f, e, set, { required: true, placeholder: 'مثلًا: الأوردرات الكبيرة' }),
          K.two(K.field.text('over', 'لو الأوردر فوق (ج.م)', f, e, set, { required: true, inputmode: 'numeric', placeholder: '3000' }), K.field.text('pct', 'النسبة %', f, e, set, { required: true, inputmode: 'numeric', placeholder: '50' }))],
        validate: (f) => { const er = {}; const n = String(f.name || '').trim(); const over = Number(f.over); const pct = Number(f.pct);
          if (!n) er.name = 'اكتب اسم القاعدة'; else if (n.length > 40 || /[<>]/.test(n)) er.name = 'الاسم لحد 40 حرف من غير < >'; else if (L.some((r, j) => j !== i && r.name.trim() === n)) er.name = 'فيه قاعدة بنفس الاسم';
          if (String(f.over).trim() === '' || !Number.isFinite(over) || over < 0) er.over = 'اكتب مبلغ (0 أو أكتر)'; else if (L.some((r, j) => j !== i && Number(r.over) === over)) er.over = 'فيه قاعدة بنفس المبلغ';
          if (!Number.isInteger(pct) || pct < 1 || pct > 100) er.pct = 'النسبة من 1 لـ 100'; return er; },
        submitLabel: i == null ? 'ضيف القاعدة' : 'احفظ', submit: (f) => { const r = { name: String(f.name).trim(), over: Math.round(Number(f.over)), pct: Number(f.pct) }; if (i == null) L.push(r); else L[i] = r; L.sort((a, b) => a.over - b.over); done('اتحفظت القاعدة'); } });
  }
  function depDel(m, i, after) { const L = depRules(m); const done = after || depAfter;
    K.confirm({ title: 'تمسح «' + L[i].name + '»؟', text: 'الأوردرات اللي فوق المبلغ ده هتمشي على القاعدة اللي قبلها (أو من غير عربون).', okLabel: 'امسح', okType: 'danger', onOk: () => { L.splice(i, 1); done(''); } }); }
  const depAfter = (msg) => { LOGV('settings.change', 'سياسة العربون = ' + depRules(C.makers).length + ' قاعدة'); if (msg) K.toast(msg, 'success'); R(); };
  function depositSec(m) {
    const L = depRules(m); const edit = (i) => depEdit(m, i); const del = (i) => depDel(m, i);
    return K.Section('سياسة العربون', L.length ? U.Table({ cls: 'mini-table', headers: ['الاسم', 'لو الأوردر فوق', 'النسبة', ''], rows: L.map((r, i) => [h('b', { 'data-dep-rule': r.name }, r.name), K.money ? K.money(r.over) : r.over.toLocaleString('en-US') + ' ج.م', r.pct + '%', K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => edit(i) }, { label: 'حذف', icon: 'trash', danger: true, run: () => del(i) }])]) })
      : K.Empty('مفيش قواعد عربون', 'من غير قاعدة مفيش عربون على أي أوردر'),
      [Button({ type: 'text', size: 'sm', icon: 'plus', label: 'إضافة قاعدة', attrs: { 'data-dep-add': '' }, onClick: () => edit(null) })],
      { th: false, sub: 'الأوردر اللي إجماليه فوق مبلغ القاعدة بيتطلب منه عربون بنسبتها — ولو عدّى أكتر من قاعدة، الأعلى في المبلغ هي اللي بتتطبق.' });
  }
  if (window.IBCrumbs) window.IBCrumbs.register('settings', () => { const x = SECTIONS.find((q) => q[0] === st.sec); return x ? [{ label: x[1] }] : []; });
  // login + payout for every maker (owner 26 Oct): rules for new makers + coverage of the existing ones
  function loginBankSec(m) {
    const A = window.IBVendorsAPI; const all = A ? A.store.all() : []; const miss = (v) => A.store.missing(v.id);
    const done = all.filter((v) => !miss(v).length).length; const canInvite = all.filter((v) => v.login && v.login.username && v.email && !v.login.inviteSentAt && !v.login.passwordSetAt);
    const LS = { none: ['neutral', 'مفيش حساب'], invited: ['gold', 'مستني التفعيل'], active: ['success', 'مفعّل'], disabled: ['error', 'موقوف'] };
    return K.Section('بيانات الدخول والحساب البنكي', [
      K.two(pick(m, 'pwMode', 'mk-pw', 'طريقة الباسورد الافتراضية', ['لينك تفعيل على الإيميل', 'باسورد مؤقت'], 'الاختيار الأول في «إضافة مبتكر» — الباسورد عمره ما بيتحفظ ولا بيظهر تاني'), pick(m, 'linkTtl', 'mk-ttl', 'صلاحية لينك التفعيل', ['24 ساعة', '48 ساعة', '72 ساعة'])),
      row('يغيّر الباسورد أول ما يدخل', 'إجباري للباسورد المؤقت ولينك التفعيل', m.forceChange, (v) => { m.forceChange = v; }),
      row('الحساب البنكي إجباري عند الإضافة', 'لو اتقفل: «الحسابات» تكمّله بعدين ويظهر «ناقص» في ملف المبتكر', m.bankRequired, (v) => { m.bankRequired = v; }),
      h('div', { class: 'set-row' }, h('div', null, h('b', null, 'مكتمل ' + done + ' من ' + all.length + ' مبتكر'), h('div', { class: 't-small help' }, 'الناقص بيتكمّل من ملف كل مبتكر (بيانات الدخول + تاب الحسابات)')),
        Button({ size: 'sm', label: 'ابعت لينك التفعيل (' + canInvite.length + ')', disabled: !canInvite.length, attrs: { 'data-bulk-invite': '' }, onClick: () => { canInvite.forEach((v) => A.store.setPassword(v.id, { mode: 'link' }, A.me())); K.toast('اتبعت لينك التفعيل لـ ' + canInvite.length + ' مبتكر', 'success'); R(); } })),
      h('div', { class: 'scroll-x' }, U.Table({ cls: 'mini-table mk-cover', headers: ['المبتكر', 'حساب الدخول', 'اسم المستخدم', 'الإيميل', 'الحساب البنكي', ''], rows: all.map((v) => { const L0 = v.login || { status: 'none' }; const t = LS[L0.status] || LS.none; return [v.name, K.Tag(t[0], t[1]), L0.username ? h('span', { dir: 'ltr' }, L0.username) : '—', v.email ? h('span', { dir: 'ltr' }, v.email) : K.Tag('orange', 'ناقص'), v.bank ? K.Tag('success', 'مكتمل') : K.Tag('orange', 'ناقص'), miss(v).length ? Button({ type: 'text', size: 'sm', label: 'كمّل', onClick: () => { location.hash = 'makers/' + v.id; } }) : null]; }) }))], null, { th: false, sub: 'بيتطبق على كل المبتكرين — الجداد في «إضافة مبتكر» والقدام من هنا' });
  }

  // ---------- التنبيهات ----------
  // تابس فوق بدل صفحة طويلة (owner 28 Oct): كل جزء في تاب لوحده
  const NTABS = [{ id: 'types', label: 'أنواع التنبيهات' }, { id: 'roles', label: 'حسب الدور' }, { id: 'escalation', label: 'التصعيد' },
    { id: 'accounts', label: 'الحسابات والاشتراكات' }, { id: 'delivery', label: 'التوصيل' }, { id: 'digests', label: 'تقارير المهام' }, { id: 'quiet', label: 'ساعات الهدوء' }, { id: 'agents', label: 'المساعدين' }];
  function notifSec() {
    // the notifications' new structure (Safwat 24 Nov — 0157): the tree the bell shows (app/js/pages/notif-settings.js); before 0157
    // (no tables) the old tabs below
    const NS = window.IBNotifSettings; const SS = SETT();
    if (NS && SS && SS.notifTree) {
      if (NS.ready()) return NS.render(R);
      if (st.ntree !== 'none') { if (!st.ntreeAsk) { st.ntreeAsk = true; SS.notifTree(true).then((t) => { st.ntree = t ? 'ok' : 'none'; R(); }); } return [K.Empty('بنحمّل التنبيهات…', '')]; }
    }
    const tabs = K.MainTabs({ items: NTABS, active: st.ntab, onChange: (id) => { st.ntab = id; R(); }, label: 'أقسام التنبيهات' });
    const panes = { types: () => [notifTypesSec()], roles: () => [alertRolesSec()], escalation: () => [escalationSec()],
      accounts: () => [accAlertsSec(), subsAlertsSec()], delivery: () => [deliverySec()], digests: () => [digestsSec(), roleDigestsBlock()], quiet: () => [quietSec()], agents: () => [agentNotesSec()] };
    const pane = (panes[st.ntab] || panes.types)();
    return [h('div', { class: 'ntab-bar', 'data-ntabs': '' }, tabs)].concat(pane);
  }
  // 0124 (agents-brain decision 1): «المساعدين» — each assistant's notes on or off (settings.notif.agents.<id>.on; the server's writer
  // ai_agent_note_add reads it); who gets them = who sees the assistant (its page permission)
  function agentNotesSec() {
    const M = window.IBMarketing; const list = M && M.agentsNow ? (M.agentsNow() || []).filter((a) => !a.archived) : [];
    if (!list.length && M && M.agents) M.agents().then(() => R());
    const A = K.store.agentNotes || (K.store.agentNotes = {});
    const on = (id) => !(A[id] && A[id].on === false);
    return K.Section('تنبيهات المساعدين', list.length ? U.Table({ cls: 'mini-table', headers: ['المساعد', 'بيبعت تنبيهات', 'بتوصل لـ'], rows: list.map((a) => [
      h('span', { class: 'ntf-name' }, a.name),
      h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(on(a.id)), 'aria-label': a.name, 'data-agent-note': a.id, onClick: () => { A[a.id] = { on: !on(a.id) }; LOGV('settings.notif.toggle', a.name + ' · ' + (on(a.id) ? 'مفعّل' : 'مقفول')); R(); } }, h('i')),
      h('span', { class: 'muted' }, 'الأدمن وأي حد بيشوف «' + a.name + '»')]) }) : K.Empty('بنحمّل المساعدين…', ''),
      null, { th: false, sub: 'المساعد بيبعتلك تنبيه بالمشكلة أو الفكرة أو التقرير — الضغطة بتفتح شاته والموضوع جاهز فيه' });
  }
  function notifTypesSec() {
    const isOpen = (g) => st.nopen[g] !== false;
    const allOpen = C.notif.every(([g]) => isOpen(g));
    const chips = (v, max) => { const L = O.listShort(v, max); return h('span', { class: 'ntf-chips', title: L.all }, L.shown.map((x) => h('span', { class: 'ntf-chip' }, x)), L.more ? h('span', { class: 'ntf-chip more', dir: 'ltr', title: L.all }, '+' + L.more) : null); };
    return K.Section('أنواع التنبيهات', [
        ...C.notif.map(([g, rows]) => K.Accordion({ id: 'n-' + g, title: g, desc: NTF_DESC[g] || '', meta: rows.length + ' تنبيهات · ' + rows.filter((r) => r[4]).length + ' مفعّل', open: isOpen(g), onToggle: () => { st.nopen[g] = !isOpen(g); R(); },
          body: rows.length ? h('div', { class: 'scroll-x' }, U.Table({ cls: 'mini-table ntf-table', headers: ['نوع التنبيه', 'مفعّل', 'مدة الظهور', 'التكرار', 'القنوات', 'المستلم', ''], rows: rows.map((r) => [h('span', { class: 'ntf-name' }, r[0]), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(r[4]), 'aria-label': r[0], onClick: () => { r[4] = !r[4]; LOGV('settings.notif.toggle', r[0] + ' · ' + (r[4] ? 'مفعّل' : 'مقفول')); K.toast((r[4] ? 'اتفعّل: ' : 'اتقفل: ') + r[0]); R(); } }, h('i')), r[1],
            h('span', { class: 'ntf-rep', title: O.notifRepeat(r[5] || 'مرة واحدة', r[6] || 'كل 24 ساعة', r[7], r[8], r[9]) }, O.notifRepeatShort(r[5] || 'مرة واحدة', r[6] || 'كل 24 ساعة', r[7], r[8], r[9])), h('span', { class: 'ntf-ch', title: r[2] }, O.channelsShort(r[2])), chips(r[3], 2),
            K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => editNotif(r, g) }, { label: 'مسح', icon: 'trash', danger: true, run: () => delNotif(r, g) }])]) })) : K.Empty('مفيش تنبيهات في «' + g + '»', 'ضيف تنبيه جديد للقسم ده'),
        }))],
        [IconButton({ icon: allOpen ? 'chevU' : 'chevD', label: allOpen ? 'طي كل الأقسام' : 'فتح كل الأقسام', onClick: () => { C.notif.forEach(([g]) => { st.nopen[g] = !allOpen; }); R(); }, attrs: { class: 'icon-btn acc-tog', 'aria-expanded': String(allOpen), 'data-all': '' } }), Button({ label: '+ تنبيه جديد', onClick: () => editNotif(null) })],
        { th: false, sub: 'مدة الظهور = قد إيه يفضل في اللوحة لو محدش اتصرف · ⋮ للتعديل أو المسح' });
  }
  function escalationSec() {
    return K.Section('قواعد التصعيد', C.escalations.length ? U.Table({ headers: ['التنبيه', 'بعد', 'يتصعّد إلى', 'القناة', 'مفعّل', ''], rows: C.escalations.map((e, i) => [e.type, e.after, h('span', { class: 'wrap' }, e.to.join(' + ')), e.ch, h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(e.on), 'aria-label': 'تصعيد ' + e.type, onClick: () => { e.on = !e.on; LOGV('settings.escalation.toggle', e.type + ' · ' + (e.on ? 'مفعّل' : 'مقفول')); R(); } }, h('i')),
      K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => escalation(i) }, { label: 'مسح', icon: 'trash', danger: true, run: () => K.confirm({ title: 'مسح قاعدة التصعيد', text: '«' + e.type + '» بعد ' + e.after + ' ← ' + e.to.join(' + ') + '. القاعدة هتتمسح ومش هيتصعّد التنبيه ده تاني.', okLabel: 'مسح', okType: 'danger', onOk: () => { C.escalations.splice(i, 1); LOGV('settings.escalation.delete', e.type); K.toast('اتمسحت القاعدة'); R(); } }) }])]) }) : K.Empty('مفيش قواعد تصعيد', 'اعمل قاعدة: لو التنبيه فضل من غير إجراء مدة معينة يوصل لشخص أو دور أعلى'), [Button({ label: '+ قاعدة تصعيد', onClick: () => escalation() })], { th: false, sub: 'لو التنبيه فضل بدون إجراء المدة المحددة يتصعّد لشخص أو دور أو أكتر — ويظهر في «مهام» بأولوية عاجل' });
  }
  function quietSec() {
    const q = C.quiet;
    return K.Section('ساعات الهدوء والملخص اليومي', [K.two(pick(q, 'days', 'q-d', 'أيام الراحة', ['الجمعة', 'الجمعة والسبت', 'لا يوجد']), pick(q, 'hours', 'q-h', 'ساعات الهدوء', ['من 11:00 م إلى 9:00 ص', 'من 10:00 م إلى 8:00 ص'])), K.two(pick(q, 'waMax', 'q-w', 'الحد الأقصى لرسائل واتساب لكل عميل', ['رسالة في اليوم', 'رسالتان في اليوم', '3 رسايل']), pick(q, 'digest', 'q-dg', 'الملخص اليومي', ['9:30 ص · إيميل', '8:00 ص · إيميل'], 'عدد الأوردرات، المتأخرة، الطلبات المفتوحة، أخطاء المزامنة')), K.two(pick(q, 'signature', 'q-s', 'توقيع الرسائل', ['فريق إبتكر كلوب']), pick(q, 'langMsg', 'q-l', 'لغة رسائل العملاء', ['العربية']))], null, { sub: 'رسائل واتساب والإيميل بتتأجل لبعد ساعات الهدوء — التنبيهات داخل السيستم بتظهر عادي' });
  }
  // تنبيهات الاشتراكات (owner 28 Oct): التنبيه الافتراضي للاشتراك الجديد + اللي قرب يخلص
  function subsAlertsSec() {
    const S2 = K.store; S2.subsAlert = S2.subsAlert || { def: 'month', repeat: 'كل 24 ساعة', to: 'أدمن + الحسابات' };
    const A = S2.subsAlert; const DD = window.IbtekrDomain;
    const subs = (window.IBAccounts && window.IBAccounts.subsDueNow) ? window.IBAccounts.subsDueNow() : [];
    const rows = subs.map((x) => [x.name, K.Num(DD.formatDateNumeric(x.ends)), K.Tag(x.expired ? 'error' : x.due ? 'orange' : 'success', x.expired ? 'انتهى من ' + Math.abs(x.daysLeft) + ' يوم' : x.daysLeft === 0 ? 'بينتهي النهاردة' : 'باقي ' + x.daysLeft + ' يوم'),
      (DD.SUB_ALERTS.find((a) => a[0] === (x.alerts || [])[0]) || [, '—'])[1]]);
    const sel = (id, label, val, opts, onCh, help) => h('div', null, U.Select({ id, label, options: opts.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)), value: String(val), onChange: (v) => { onCh(v); LOGV('settings.change', label + ' = ' + v); K.toast('اتحفظ'); R(); } }), help ? h('div', { class: 't-small help' }, help) : null);
    return K.Section('تنبيهات الاشتراكات', [
      K.two(sel('sub-def', 'التنبيه الافتراضي للاشتراك الجديد', A.def, DD.SUB_ALERTS.map(([k, lb, d]) => ({ value: k, label: 'قبل الانتهاء ' + lb + ' (' + d + ' يوم)' })), (v) => { A.def = v; }, 'بيتملّى لوحده في بوب أب «إضافة مصروفات › الاشتراكات» وتقدر تغيّره لكل اشتراك'),
        sel('sub-rep', 'تكرار التنبيه لحد التجديد', A.repeat, ['مرة واحدة', 'كل 24 ساعة', 'كل 12 ساعة'], (v) => { A.repeat = v; })),
      K.two(sel('sub-to', 'المستلم', A.to, ['أدمن + الحسابات', 'أدمن', 'الحسابات'], (v) => { A.to = v; }), h('div', null)),
      rows.length ? U.Table({ cls: 'mini-table', headers: ['الاشتراك', 'تاريخ التجديد', 'الحالة', 'التنبيه'], rows }) : K.Empty('مفيش اشتراكات مسجّلة', 'الاشتراكات بتتسجل من «الحسابات › المصروفات › الاشتراكات»'),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, Button({ size: 'sm', label: 'افتح الاشتراكات في الحسابات', attrs: { 'data-subs-open': '' }, onClick: () => { location.hash = 'expenses'; } }))],
      null, { sub: 'كل اشتراك ليه تنبيه واحد قبل الانتهاء — بيظهر في الإشعارات › الحسابات وبيتكرر لحد ما تجدده' });
  }

  // owner 22 Oct — delivery: who prepares Bosta waybills + the warehouse as sender/receiver
  // owner batch 14 Nov decision 8: the companies from the saved list (settings.lists.shipping); the chosen one stays even if it left the list
  const shipCos = (cur) => { const S0 = SETT(); const L = S0 && S0.lists ? S0.lists().shipping : ['بوسطة']; return cur && !L.includes(cur) ? [cur].concat(L) : L; };
  function deliverySec() {
    const d = K.store.delivery; const team = K.team().filter((m) => m.status !== 'inactive');
    const txt = (k, id, label, help) => U.TextInput({ id, label, value: d[k], help, onInput: (v) => { d[k] = v; } });
    return K.Section('التوصيل وبوالص بوسطة', [
      K.two(U.Select({ id: 'dl-co', label: 'شركة الشحن', help: 'القايمة من «القوائم والحالات › شركات الشحن»', options: shipCos(d.company).map((x) => ({ value: x, label: x })), value: d.company, onChange: (v) => { d.company = v; LOGV('settings.delivery.company', v); R(); } }),
        U.Select({ id: 'dl-own', label: 'المسؤول عن التوصيل', options: team.map((m) => ({ value: m.id, label: m.name + ' — ' + m.role })), value: d.owner, onChange: (v) => { d.owner = v; LOGV('settings.delivery.owner', K.member(v).name); R(); document.dispatchEvent(new Event('ib:notify')); }, help: 'بيستلم «بوليصة مطلوبة» والملخص اليومي على واتساب على رقمه في ملفه' })),
      K.two(txt('whName', 'dl-wn', 'اسم المخزن (المرسل / المستلم)'), txt('whPhone', 'dl-wp', 'تليفون المخزن')), txt('whAddress', 'dl-wa', 'عنوان المخزن', 'بيظهر في بوليصة «من المخزن للعميل» و«من المبتكر للمخزن»'),
      U.Table({ cls: 'mini-table', headers: ['حالة المنتج', 'المرسل', 'المستلم', 'التحصيل'], rows: [['جاهز للشحن من المبتكر للعميل', 'المبتكر', 'العميل', 'المتبقي'], ['جاهز للشحن من المخزن للعميل', 'المخزن', 'العميل', 'المتبقي'], ['جاهز للشحن من المبتكر للمخزن', 'المبتكر', 'المخزن', 'مفيش']] })],
      null, { sub: 'أول ما الأوردر الفرعي يبقى «جاهز للشحن …» بيتبعت للمسؤول بيانات البوليصة: الاسم والتليفون (واتساب) والعنوان + الإجمالي والعربون والمتبقي' });
  }

  const NTF_DESC = { 'عملاء': 'متابعة الأوردرات والتأكيد مع العميل', 'المبتكرين': 'التأخير والعقود وتقارير المبتكر على واتساب', 'مهام': 'الطلبات والمراجعات وأعطال الربط', 'الفريق': 'الإجازات والوقت الإضافي والمنتجات الفردية', 'الحسابات': 'المرتبات وكشوف حساب المبتكرين والاشتراكات', 'المخزن': 'التجميع والتصوير والمرتجعات', 'رسايل': 'رسايل العملاء والقنوات والحملات', 'التوصيل': 'بوالص بوسطة — المرسل والمستلم والتحصيل' };
  function delNotif(r, g) {
    const esc = C.escalations.filter((e) => e.type === r[0]);
    K.confirm({ title: 'مسح نوع التنبيه', text: '«' + r[0] + '» من قسم ' + g + ' هيتمسح ومش هيتبعت تاني.' + (esc.length ? ' وقواعد التصعيد بتاعته (' + esc.length + ') هتتمسح معاه.' : ''), okLabel: 'مسح', okType: 'danger',
      onOk: () => { const rows = C.notif.find(([x]) => x === g)[1]; rows.splice(rows.indexOf(r), 1); C.escalations = C.escalations.filter((e) => e.type !== r[0]); LOGV('settings.notif.delete', g + ' › ' + r[0]); K.toast('اتمسح التنبيه'); R(); } });
  }

  // ---------- owner 22 Oct: alerts by role ----------
  const ASYM = { R: ['check', 'يستلم', 'full'], S: ['eye', 'يشوف بس', 'part'], N: ['○', 'لا', 'none'] };
  const asymMark = (c) => (c === 'N' ? '○' : Icon(ASYM[c][0], 'sm'));
  function alertRolesSec() {
    const NR = window.IbtekrNotifRoles; if (!NR) return null; const groups = [...new Set(NR.SOURCES.map((x) => x.section))]; const isOpen = (g) => st.aopen[g] !== false;
    // owner batch 2 decision 2: the matrix of each level — «موظف» = alertRoles, «مدير» / «مشاهد» = alertLevels[level] over it (a source
    // the level does not set reads the employee row); the permissions gate of the same level
    const AL = (K.store.alertLevels = K.store.alertLevels || {}); const lv = st.alevel || 'employee';
    const W = lv === 'employee' ? K.store.alertRoles : (AL[lv] = AL[lv] || {}); const M = lv === 'employee' ? W : Object.assign({}, K.store.alertRoles, W);
    const PM = (C.permsBy && C.permsBy[lv]) || C.perms;
    const cell = (src, ci, r) => { const ok = NR.canSee(PM, src, ci); const c = NR.access(M, PM, src.key, ci);
      if (!ok) return h('button', { type: 'button', class: 'pm pm-none', disabled: '', 'aria-label': src.label + ' — ' + r + ': مالوش صلاحية', title: 'الدور ده مالوش صلاحية «' + src.perm.g + ' › ' + src.perm.r + '»' + (src.perm.need === 'F' ? ' كاملة' : '') + ' — غيّرها من الأدوار والصلاحيات الأول' }, '—');
      return h('button', { type: 'button', class: 'pm pm-' + ASYM[c][2], 'aria-label': src.label + ' — ' + r + ': ' + ASYM[c][1], title: ASYM[c][1] + ' — اضغط للتغيير', onClick: () => { const nx = NR.nextCode(c, ci); const v = (M[src.key] || NR.DEFAULTS[src.key]).split(''); v[ci] = nx; W[src.key] = v.join(''); LOGV('settings.alert.role', src.label + ' / ' + r + ' / ' + levelName(lv) + ': ' + ASYM[c][1] + ' ← ' + ASYM[nx][1]); R(); document.dispatchEvent(new Event('ib:notify')); } }, asymMark(c)); };
    const cnt = (ci) => NR.SOURCES.filter((x) => NR.access(M, PM, x.key, ci) === 'R').length;
    return K.Section('التنبيهات حسب الدور', [K.SubTabs({ items: PLEVELS.map(([id, , short]) => ({ id, label: 'تنبيهات ال' + short })), active: lv, onChange: (id) => { st.alevel = id; R(); }, label: 'مستوى التنبيهات' }), h('div', { class: 'legend t-small' }, ...Object.keys(ASYM).map((k) => h('span', { class: 'pm pm-' + ASYM[k][2] }, asymMark(k), ' ' + ASYM[k][1])), h('span', { class: 'pm pm-none' }, '— مالوش صلاحية')),
      h('p', { class: 't-small help ntf-hint' }, 'يستلم = في الجرس وعلى القنوات · يشوف بس = باهت «للعلم» من غير إشعار · اضغط على الخانة للتغيير. تجاوز لموظف: الفريق ← ⋮ ← تنبيهات مخصصة.'),
      h('div', { class: 'mx-wrap', 'data-alert-matrix': '' }, h('div', { class: 'matrix', style: '--cols:' + live().length }, h('div', { class: 'mx-row mx-head' }, h('span', null, 'التنبيه'), live().map(([r, ci]) => h('span', { class: 't-label-s mx-rolehead' }, h('span', { class: 'mx-rt' }, h('b', { class: 'mx-rt-name' }, r), h('span', { class: 'mx-rt-n' }, cnt(ci) + ' بيستلمه'))))),
        groups.map((g) => h('div', { class: 'mx-group' + (isOpen(g) ? ' open' : '') }, h('div', { class: 'mx-gh' }, h('button', { type: 'button', class: 'acc-t', 'aria-expanded': String(isOpen(g)), onClick: () => { st.aopen[g] = !isOpen(g); R(); } }, h('span', { class: 't-label' }, g), h('span', { class: 't-small acc-d' }, NTF_DESC[g] || '')), h('span', { class: 't-small meta' }, NR.SOURCES.filter((x) => x.section === g).length + ' أنواع'), IconButton({ icon: isOpen(g) ? 'chevU' : 'chevD', label: (isOpen(g) ? 'طي ' : 'فتح ') + g, onClick: () => { st.aopen[g] = !isOpen(g); R(); }, attrs: { class: 'icon-btn acc-tog', 'aria-expanded': String(isOpen(g)) } })),
          isOpen(g) ? NR.SOURCES.filter((x) => x.section === g).map((src) => h('div', { class: 'mx-row' }, h('span', null, src.label), live().map(([r, ci]) => cell(src, ci, r)))) : null))))],
      [Button({ label: 'رجوع للافتراضي', onClick: () => K.confirm({ title: 'رجوع للافتراضي', text: 'كل تعديلات الأدوار على التنبيهات هتتشال وترجع القيم المبدئية.', okLabel: 'رجوع للافتراضي', onOk: () => { Object.keys(W).forEach((k) => delete W[k]); LOGV('settings.alert.role.reset', levelName(lv)); K.toast('رجعت للافتراضي'); R(); } }) })],
      { sub: 'مين يستلم أنهي تنبيه — نفس فكرة مصفوفة الصلاحيات، والجرس بيتفلتر بدور كل موظف' });
  }
  function memberAlerts(m) {
    const NR = window.IbtekrNotifRoles; const ci = roleIndex(m.role); const cur = Object.assign({}, (K.store.alertOverrides[m.id] || {}));
    K.form({ title: 'تنبيهات مخصصة — ' + m.name, wide: true, values: cur, note: U.InlineNote({ children: 'الافتراضي «حسب الدور» (' + m.role + '). التجاوز بيشتغل جوه حدود صلاحيات الدور — اللي مالوش صلاحية مقفول.' }),
      fields: (f, e, set) => [h('div', { class: 'ma-list' }, NR.SOURCES.map((src) => { const ok = NR.canSee(C.perms, src, ci); const role = NR.access(K.store.alertRoles, C.perms, src.key, ci);
        return h('div', { class: 'ma-row' }, h('span', null, h('small', { class: 't-small help' }, src.section + ' › '), src.label), ok ? U.Select({ id: 'ma-' + src.key.replace('.', '-'), label: '', options: [{ value: 'role', label: 'حسب الدور (' + ASYM[role][1] + ')' }, { value: 'R', label: 'يستلم' }, { value: 'S', label: 'يشوف بس' }].concat(ci === 0 ? [] : [{ value: 'N', label: 'لا' }]), value: f[src.key] || 'role', onChange: (v) => set(src.key, v, true) }) : h('span', { class: 't-small help' }, '— مالوش صلاحية')); }))],
      submitLabel: 'حفظ', submit: (f) => { const o = {}; Object.keys(f).forEach((k) => { if (f[k] && f[k] !== 'role') o[k] = f[k]; }); K.store.alertOverrides[m.id] = o; LOGV('settings.alert.member', m.name + ': ' + Object.keys(o).length + ' تجاوز'); K.toast('اتحفظت تنبيهات ' + m.name, 'success'); R(); document.dispatchEvent(new Event('ib:notify')); } });
  }
  function roleDigestsBlock() {
    const NR = window.IbtekrNotifRoles; const N = window.IBNotif; if (!NR) return null; const at = (K.store.roleDigestAt = K.store.roleDigestAt || {});
    // جدول منفصل في نفس التاب (owner 2 Nov 18:06) — كان جوه كارت «تقارير المهام المخصصة»
    return K.Section('ملخص يومي تلقائي لكل دور', [
      U.Table({ cls: 'mini-table', headers: ['الدور', 'مفعّل', 'بيشمل', 'الساعة', ''], rows: live().map(([r, ci]) => { const keys = NR.roleDigestKeys(K.store.alertRoles, C.perms, ci); const on = K.store.roleDigests[r] !== false;
        return [h('b', null, 'الملخص اليومي — ' + r), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(on), 'aria-label': 'الملخص اليومي — ' + r, onClick: () => { K.store.roleDigests[r] = !on; K.toast((!on ? 'اتفعّل' : 'اتقفل') + ' ملخص ' + r); R(); } }, h('i')), keys.length + ' تنبيهات',
          // the send time's one component (Safwat 1 Dec [#13]): the hour and the minute typed, ص / م picked — kept as it was written
          window.IBSendTime ? window.IBSendTime.field({ id: 'rd-at-' + ci, value: { at: window.IBSendTime.fromAr(at[r] || O.NOTIF_DEFAULT_AT) || '00:00' }, draft: ((st.rdDraft = st.rdDraft || {})[r] = st.rdDraft[r] || {}), instant: false, compact: true,
            onChange: (v) => { if (v.at) at[r] = window.IBSendTime.toAr(v.at); } })
            : h('div', { class: 'inline-sel' }, U.Select({ id: 'rd-at-' + ci, label: '', options: O.NOTIF_TIMES.map((x) => ({ value: x, label: x })), value: at[r] || O.NOTIF_DEFAULT_AT, onChange: (v) => { at[r] = v; K.toast('اتحفظ'); R(); } })),
          K.RowMenu([{ label: 'معاينة', icon: 'eye', run: () => N && N.openDigest({ name: 'الملخص اليومي — ' + r, keys, to: [r], every: 'يوميًا', at: at[r] || O.NOTIF_DEFAULT_AT }) }])]; }) })],
      null, { sub: 'بيتجمّع لوحده من التنبيهات اللي الدور «يستلمها» في «حسب الدور» — مش محتاج تعمله بإيدك · غيّر الساعة أو اقفله من هنا' });
  }
  // ---------- owner 22 Oct: accounts alerts settings + custom task reports ----------
  function syncStmtRow() { const A = K.store.accAlerts; C.notif.forEach(([, rows]) => rows.forEach((r) => { if (/^كشف حساب المبتكرين/.test(r[0])) { if (A.cycle === 'monthDays') { r[6] = 'أيام محددة من الشهر'; r[8] = A.days.slice(); } else { r[6] = 'كل 24 ساعة'; } } })); }
  function accAlertsSec() {
    const A = K.store.accAlerts; const N = window.IBNotif; const IB = window.IbtekrVendors;
    const sel = (id, label, val, opts, onCh, help) => h('div', null, U.Select({ id, label, options: opts, value: String(val), onChange: (v) => { onCh(v); LOGV('settings.change', label + ' = ' + v); K.toast('اتحفظ'); R(); } }), help ? h('div', { class: 't-small help' }, help) : null);
    const per = A.cycle === 'monthDays' ? O.monthDaysPeriod(K.TODAY, A.days) : IB.biweeklyPeriod(K.TODAY, A.anchor); const due = O.payrollDue(K.TODAY, { payDay: A.payDay, lead: A.lead, status: K.store.sheet.status });
    return K.Section('تنبيهات الحسابات', [
      K.two(sel('acc-pd', 'يوم صرف المرتبات (من الشهر)', A.payDay, Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: 'يوم ' + (i + 1) })), (v) => { A.payDay = Number(v); }, 'الصرف الجاي: ' + due.date + ' · فاضل ' + due.daysLeft + ' يوم'),
        sel('acc-lead', 'التنبيه يبدأ قبل الصرف بـ', A.lead, [3, 5, 7, 10, 14].map((n) => ({ value: String(n), label: n + ' أيام' })), (v) => { A.lead = Number(v); }, 'بيفضل يتكرر لحد ما الكشف يتعلّم «مدفوع»')),
      K.two(sel('acc-cyc', 'دورة كشف حساب المبتكرين', A.cycle, [{ value: 'monthDays', label: 'أيام محددة من الشهر' }, { value: 'biweekly', label: 'كل أسبوعين (14 يوم من السبت)' }], (v) => { A.cycle = v; syncStmtRow(); }, 'بيشمل الرصيد بعد المواصلات + الناجحة (مكتمل) + الفاشلة (ملغي + مرتجع) + العربون المستلم + المواصلات في الفترة'),
        h('div', null, h('b', null, 'آخر كشف: ' + per.from + ' → ' + per.to), h('div', { class: 't-small help' }, 'اتبعت ' + per.due + ' · الكشف الجاي ' + per.next))),
      A.cycle === 'monthDays' ? daysGroup(A, {}, (k, v) => { if (!v.length) return K.toast('لازم يوم واحد على الأقل'); A.days = v; syncStmtRow(); LOGV('settings.change', 'أيام كشف المبتكرين = ' + O.monthDaysLabel(v)); K.toast('اتحفظ'); R(); }) : null,
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, Button({ size: 'sm', label: 'معاينة تنبيه المرتبات', onClick: () => N && N.openPayrollAlert() }), Button({ size: 'sm', label: 'معاينة كشوف المبتكرين', onClick: () => { location.hash = 'orders'; setTimeout(() => { const b = document.querySelector('.notif-btn'); if (b) b.click(); }, 300); } }))],
      null, { sub: 'المرتبات قبل يوم الصرف + كشف حساب كل مبتكر في الأيام اللي تحددها — بيظهروا في الإشعارات › الحسابات' });
  }
  const DG_EVERY = ['يوميًا', 'أيام الشغل (السبت – الخميس)', 'أسبوعيًا (السبت)', 'أسبوعيًا (الأحد)', 'كل أسبوعين', 'أيام محددة من الشهر'];
  function digestsSec() {
    const L = K.store.digests; const N = window.IBNotif;
    return K.Section('تقارير المهام المخصصة', [note('اجمع أكتر من تنبيه في تقرير واحد للمهام اللي المفروض الموظف أو القسم يعملها — بيوصله في ميعاده ويظهر في الإشعارات › تقارير المهام.'),
      L.length ? U.Table({ cls: 'mini-table', headers: ['التقرير', 'مفعّل', 'بيشمل', 'المستلم', 'الميعاد', ''], rows: L.map((d) => [h('span', { class: 'wrap' }, h('b', null, d.name)), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(d.on), 'aria-label': d.name, onClick: () => { d.on = !d.on; K.toast((d.on ? 'اتفعّل: ' : 'اتقفل: ') + d.name); R(); } }, h('i')), h('span', { class: 'wrap' }, d.keys.length + ' تنبيهات'), h('span', { class: 'wrap' }, d.to.join(' + ')), h('span', { class: 'wrap' }, (d.every === 'أيام محددة من الشهر' && d.days ? O.monthDaysLabel(d.days) : d.every) + ' · ' + d.at),
        K.RowMenu([{ label: 'معاينة', icon: 'eye', run: () => N && N.openDigest(d) }, { label: 'تعديل', icon: 'sliders', run: () => editDigest(d) }, { label: 'مسح', icon: 'trash', danger: true, run: () => K.confirm({ title: 'مسح التقرير', text: 'هيتمسح «' + d.name + '» ومش هيتبعت تاني.', okLabel: 'مسح', okType: 'danger', onOk: () => { L.splice(L.indexOf(d), 1); LOGV('settings.digest.delete', d.name); K.toast('اتمسح'); R(); } }) }])]) }) : K.Empty('مفيش تقارير مهام', 'اعمل أول تقرير وحدد التنبيهات اللي يجمعها')],
      [Button({ type: 'brand', label: '+ تقرير مهام جديد', onClick: () => editDigest(null) })], { th: false, sub: 'مثال: «مهام خدمة العملاء اليومية» = متأخرة + غير مؤكد + في انتظار الرد + معلّق' });
  }
  function editDigest(d) {
    const N = window.IBNotif; const src = N ? N.sources() : []; const secs = [...new Set(src.map((x) => x.section))];
    const people = O.NOTIF_TEAMS.filter((t) => t !== O.VENDOR_RECIPIENT).concat(K.team().map((m) => m.name));
    K.form({ title: d ? 'تعديل تقرير مهام' : 'تقرير مهام جديد', wide: true, values: d ? { name: d.name, keys: d.keys.slice(), to: d.to.slice(), every: d.every, at: d.at, ch: d.ch, days: (d.days || [16, 'last']).slice() } : { name: '', keys: [], to: [], every: 'يوميًا', at: O.NOTIF_DEFAULT_AT, ch: 'داخل السيستم', days: [16, 'last'] },
      validate: (f) => { const e = K.req(f, ['name']); if (!f.keys.length) e.keys = 'اختار تنبيه واحد على الأقل'; if (!f.to.length) e.to = 'اختار مستلم واحد على الأقل'; if (f.every === 'أيام محددة من الشهر' && !f.days.length) e.days = 'اختار يوم واحد على الأقل'; if (f.atErr) e.at = f.atErr; return e; },
      fields: (f, e, set) => {
        const r = O.digest(src, f.keys);
        const group = (id, label, opts, help) => h('div', { class: 'field' + (e[id] ? ' has-err' : '') }, h('span', { class: 'flabel', id: id + '-l' }, label, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')), opts, e[id] ? h('div', { class: 'err-msg', role: 'alert' }, e[id]) : h('div', { class: 'help' }, help));
        return [K.field.text('name', 'اسم التقرير', f, e, set, { required: true, placeholder: 'مثلًا: مهام خدمة العملاء اليومية' }),
          group('keys', 'التنبيهات اللي يجمعها', h('div', { class: 'dg-src', id: 'keys', role: 'group', 'aria-labelledby': 'keys-l' }, secs.map((sec) => h('div', { class: 'dg-sec' }, h('b', { class: 't-label' }, sec), h('div', { class: 'cb-group' }, src.filter((x) => x.section === sec).map((x) => K.Checkbox({ label: x.label + ' (' + x.items.length + ')', checked: f.keys.includes(x.key), onChange: (v) => set('keys', v ? f.keys.concat(x.key) : f.keys.filter((k) => k !== x.key), true) })))))),
            'لو دلوقتي: ' + r.total + ' مهمة — ' + (r.groups.filter((g) => g.count).map((g) => g.label + ' ' + g.count).join(' · ') || 'مفيش')),
          group('to', 'المستلم', h('div', { class: 'cb-group', id: 'to', role: 'group', 'aria-labelledby': 'to-l' }, people.map((t) => K.Checkbox({ label: t, checked: f.to.includes(t), onChange: (v) => set('to', v ? f.to.concat(t) : f.to.filter((x) => x !== t), true) }))), 'قسم أو موظف أو أكتر'),
          K.two(K.field.select('every', 'بيتبعت', DG_EVERY, f, e, set), sendAt('dg-at', 'الساعة', f)), f.every === 'أيام محددة من الشهر' ? daysGroup(f, e, set) : null, // a report: «في ميعاد» only (Safwat 1 Dec [#13])
          K.field.select('ch', 'القنوات', ['داخل السيستم', 'داخل السيستم + إيميل', 'داخل السيستم + واتساب', 'داخل السيستم + واتساب + إيميل'], f, e, set)];
      },
      submitLabel: d ? 'حفظ' : 'إنشاء التقرير',
      submit: (f) => { const v = { name: f.name.trim(), keys: f.keys.slice(), to: f.to.slice(), every: f.every, at: f.at, ch: f.ch, days: f.every === 'أيام محددة من الشهر' ? f.days.slice() : null }; if (d) Object.assign(d, v); else K.store.digests.push(Object.assign({ id: 'DG-' + String(K.store.digests.length + 1).padStart(2, '0'), on: true }, v)); LOGV(d ? 'settings.digest.edit' : 'settings.digest.add', v.name); K.toast(d ? 'اتحفظ' : 'اتعمل التقرير', 'success'); R(); document.dispatchEvent(new Event('ib:notify')); } });
  }

  // ---------- القوائم والحالات ----------
  // the owner 18 Nov («لما اضيف استايل جديد يتضاف علي الويبسايت او لو ضيفته علي السيستم ضيفه علي الويبسايت انجليزي و عربي … شوف انسب
  // مكان تتحط فيه»; «المسح لا»): the site's «Product Style» terms — the English and its Arabic, how many products carry each; «+ إضافة
  // ستايل» and «تغيير الاسم» write on the site (woo-sync style_create / style_update through IBStudio.styleSave); no delete here
  function stylesSec() {
    const S1 = window.IBStudio; const admin = isAdminMe();
    if (S1 && S1.loadStyles && !stylesAsked) { stylesAsked = true; S1.loadStyles(true).then(() => { stylesRead = true; R(); listsLanded(); }, () => { stylesRead = true; listsLanded(); }); }
    const list = S1 && S1.siteStyles ? S1.siteStyles() : [];
    const why = (r) => (r.reason === 'push_disabled' || r.result === 'skipped' ? 'الكتابة على الموقع متقفلة' : r.reason === 'forbidden' ? 'الصلاحية دي مش عندك' : r.reason === 'missing' ? 'الستايل ده مش موجود على الموقع' : r.reason === 'conflict' && r.error === 'no_attribute' ? 'الموقع مالوش خاصية Style' : 'في مشكلة في الاتصال — جرّب تاني');
    const bad = (v, need) => (!String(v || '').trim() ? (need ? 'اكتب الاسم' : null) : /[<>%"\\]/.test(v) ? 'من غير رموز' : String(v).trim().length < 2 ? 'حرفين على الأقل' : String(v).trim().length > 40 ? 'لحد 40 حرف' : null);
    const form = (x, pre) => K.form({ title: x ? 'تغيير اسم «' + (x.ar || x.en) + '»' : 'ستايل جديد على الموقع', values: { en: preLang(pre && pre.name).en || (x ? x.en : ''), ar: preLang(pre && pre.name).ar || (x ? x.ar : '') },
      note: U.InlineNote({ children: x ? 'الاسم بيتغيّر على الموقع نفسه — والمنتجات اللي عليها الستايل بتفضل عليه.' : 'بيتعمل على الموقع بالإنجليزي، والعربي ترجمته — ويظهر في قايمة الستايل في الاستوديو على طول.' }),
      fields: (f, e, set) => [K.field.text('en', 'الاسم بالإنجليزي', f, e, set, { required: true, maxlength: 40 }), K.field.text('ar', 'الاسم بالعربي', f, e, set, { required: true, maxlength: 40 })],
      validate: (f) => { const e = {}; const a = bad(f.en, true); if (a) e.en = a; const b = bad(f.ar, true); if (b) e.ar = b; else if (!/[\u0600-\u06FF]/.test(f.ar)) e.ar = 'اكتبه بالعربي'; return e; },
      submitLabel: x ? 'حفظ' : 'إضافة', submit: async (f) => {
        if (!S1 || !S1.styleSave) return K.toast('في مشكلة في الاتصال — جرّب تاني', 'error');
        const en = String(f.en).trim(); const ar = String(f.ar).trim();
        if (x && en === x.en && ar === x.ar) return;
        const r = await S1.styleSave(Object.assign(x ? { id: x.id } : {}, !x || en !== x.en ? { en } : {}, !x || ar !== x.ar ? { ar } : {}));
        if (!r.ok) return K.toast(r.reason === 'conflict' && r.error === 'exists' ? 'فيه ستايل بالاسم ده على الموقع' : (x ? 'الاسم ماتغيّرش — ' : 'الستايل ماتعملش — ') + why(r), 'error');
        LOGV('settings.lists.style', (x ? 'rename #' : 'add #') + r.id);
        K.toast(r.ar === 'failed' ? 'اتحفظ الإنجليزي على الموقع — والعربي ماتحفظش، جرّب تاني' : x ? 'اتغيّر الاسم على الموقع' : 'اتعمل الستايل على الموقع', r.ar === 'failed' ? 'warning' : 'success'); R(); } });
    const styleOf = (v) => list.find((x) => x.en === v);
    LACT.styles = { ready: () => stylesRead, items: () => list.map((x) => ({ v: x.en, label: (x.ar || x.en) + (x.ar ? ' · ' + x.en : ''), hint: K.n0(x.count || 0) + ' منتج', acts: x.id ? ['rename'] : [] })),
      add: (x) => form(null, x), rename: (v, x) => (styleOf(v) && styleOf(v).id ? form(styleOf(v), x) && '' : 'الستايل ده مش موجود على الموقع') };
    const rows = list.map((x) => [h('span', { 'data-style-en': x.en, dir: 'ltr' }, x.en), h('span', { 'data-style-ar': x.en }, x.ar || '—'), K.Num(x.count || 0),
      admin && x.id ? K.RowMenu([{ label: 'تغيير الاسم', icon: 'edit', run: () => form(x) }], 'إجراءات ' + x.en) : null].filter((c) => c !== null));
    return K.Section('ستايلات المنتجات', list.length ? U.Table({ headers: ['بالإنجليزي', 'بالعربي', 'المنتجات'].concat(admin ? [''] : []), rows }) : K.Empty(stylesAsked ? 'مفيش ستايلات على الموقع' : 'بنجيب الستايلات من الموقع…', 'الستايلات هي خاصية «Style» على منتجات الموقع.'),
      admin ? [Button({ label: '+ إضافة ستايل', attrs: { 'data-style-add': '' }, onClick: () => form(null) }),
        // ST33 v4 (2 Jan 2027 — Claude's answer, decision 2): the styles of the catalogue from a sheet, in four steps (count · 5 products · the rest)
        Button({ label: 'الستايل من شيت', attrs: { 'data-style-sheet': '' }, onClick: () => { const PS = window.IBProductStyles; if (PS && PS.open) PS.open(); else K.toast('في مشكلة في الاتصال — جرّب تاني', 'error'); } })] : null,
      { th: false, sub: 'خاصية Style على الموقع — هي اللي بتظهر في الاستوديو، مرتّبة بعدد المنتجات · الستايل اللي يتضاف أو يتمسح من الموقع بيتحدّث هنا لوحده' });
  }
  let stylesAsked = false; let stylesRead = false;
  // Safwat 21 Dec («اعمل مكان في السيستم امسحه منه و يسمع في الويبسايت» — plan 2026-12-21-maker-addresses.md decision 11): the site's
  // WooCommerce Brands with how many products each carries, read every time the list opens (woo-sync site_brands); «حذف» deletes one from
  // the site for good in both places (the brand and its «Product Brand» terms, English and Arabic — woo-sync brand_delete), only while no
  // product carries it; a maker's brand here (brands) stays in his file, and «اعمل البراند على الموقع» there puts it back on the site
  function brandsSec() {
    const S1 = window.IBStudio; const admin = isAdminMe();
    if (S1 && S1.loadBrands && !brandsAsked) { brandsAsked = true; S1.loadBrands(true).then(() => { brandsRead = true; R(); listsLanded(); }, () => { brandsRead = true; R(); listsLanded(); }); }
    const got = S1 && S1.siteBrands ? S1.siteBrands() : null; const list = got || [];
    const why = (r) => (r.reason === 'push_disabled' || r.result === 'skipped' ? 'الكتابة على الموقع متقفلة' : r.reason === 'forbidden' ? 'الصلاحية دي مش عندك' : r.reason === 'missing' ? 'البراند ده مش موجود على الموقع'
      : r.reason === 'conflict' && r.error === 'has_products' ? 'عليه ' + K.n0(r.count || 0) + ' منتج على الموقع — انقل منتجاته لبراند تاني الأول' : r.reason === 'conflict' && r.error === 'has_children' ? 'تحته براندات تانية — امسحها الأول' : 'في مشكلة في الاتصال — جرّب تاني');
    // the maker whose brand it is here (by its name — the drawer's «اعمل البراند على الموقع» makes the site's brand by that name)
    const makerOf = (b) => { try { const VS = window.IBVendors && window.IBVendors.store; const sb = VS && VS.brandByName ? VS.brandByName(b.name) : null; const v = sb && sb.owner && VS.get ? VS.get(sb.owner) : null; return v ? v.name : null; } catch (e) { return null; } };
    const del = (b) => {
      if (b.count > 0) { K.toast('«' + b.name + '» عليه ' + K.n0(b.count) + ' منتج على الموقع — انقل منتجاته لبراند تاني الأول', 'error'); return; }
      const mk = makerOf(b);
      K.confirm({ title: 'تمسح «' + b.name + '» من الموقع؟', okLabel: 'امسح من الموقع', okType: 'danger',
        text: 'البراند بيتمسح من الموقع نهائي — من «البراندات» ومن خاصية «Brand» بالعربي والإنجليزي، ومفيش منتجات عليه.' + (mk ? ' وهو براند المبتكر «' + mk + '» هنا في السيستم: بيفضل في ملفه، وتقدر ترجّعه على الموقع من هناك.' : ''),
        onOk: async () => {
          if (!S1 || !S1.brandDelete) return K.toast('في مشكلة في الاتصال — جرّب تاني', 'error');
          const r = await S1.brandDelete(b.id, b.name);
          if (!r.ok) { K.toast('البراند ماتمسحش — ' + why(r), 'error'); if (r.reason === 'conflict' || r.reason === 'missing') S1.loadBrands(true).then(() => { R(); listsLanded(); }, () => {}); return; }
          K.toast(r.attr === 'failed' || r.ar === 'failed' ? 'البراند اتمسح من الموقع — بس خاصية «Brand» ماتمسحتش كلها (تتمسح من الموقع نفسه)' : 'البراند اتمسح من الموقع', r.attr === 'failed' || r.ar === 'failed' ? 'warning' : 'success');
          R(); listsLanded();
        } });
    };
    LACT.brands = { ready: () => brandsRead, items: () => list.map((b) => ({ v: String(b.id), label: b.name, hint: K.n0(b.count) + ' منتج', acts: b.count ? [] : ['del'] })),
      del: (v) => { const b = list.find((x) => String(x.id) === String(v)); if (!b) return 'البراند ده مش موجود على الموقع'; del(b); return ''; } };
    const rows = list.map((b) => [h('span', { 'data-site-brand': String(b.id) }, b.name), K.Num(b.count),
      admin ? K.RowMenu([b.count ? { label: 'حذف', icon: 'trash', locked: true, hint: 'عليه ' + K.n0(b.count) + ' منتج — انقل منتجاته لبراند تاني الأول' } : { label: 'حذف', icon: 'trash', danger: true, run: () => del(b) }], 'إجراءات ' + b.name) : null].filter((c) => c !== null));
    const empty = !brandsRead ? 'بنجيب البراندات من الموقع…' : !got ? 'معرفناش نقرا البراندات من الموقع — جرّب تاني' : S1 && S1.brandsPlugin && !S1.brandsPlugin() ? 'الموقع مافيهوش «WooCommerce Brands»' : 'مفيش براندات على الموقع';
    return K.Section('براندات الموقع', list.length ? U.Table({ headers: ['البراند', 'المنتجات'].concat(admin ? [''] : []), rows }) : K.Empty(empty, 'البراندات هي «WooCommerce Brands» على منتجات الموقع.'),
      null, { th: false, sub: 'براندات الموقع بعدد منتجاتها — البراند اللي مالوش منتجات بيتمسح من الموقع من «⋮» (من البراندات ومن خاصية Brand)، والبراند الجديد بيتعمل من ملف المبتكر' });
  }
  let brandsAsked = false; let brandsRead = false;
  function lists() {
    const L = C.otherLists; const tabs = [{ id: 'order', label: 'حالات الأوردر' }, { id: 'confirm', label: 'حالات التأكيد' }, { id: 'sub', label: 'حالات المنتج' }, { id: 'cancel', label: 'أسباب الإلغاء والمسح' }, { id: 'returns', label: 'أسباب المرتجع' }, { id: 'expenses', label: 'أنواع المصروفات' }, { id: 'categories', label: 'فئات المبتكرين' }, { id: 'stop', label: 'أسباب إيقاف المبتكر' }];
    const out = [K.SubTabs({ items: tabs, active: st.list, onChange: (id) => { st.list = id; R(); }, label: 'القوائم' })];
    if (st.list === 'order') out.push(K.Section('حالات الأوردر', U.Table({ headers: ['', 'الاسم في السيستم', 'المعاينة', 'مقابل WooCommerce', 'قابلة للتعديل', 'النوع', ''], rows: C.orderStatuses.map((s, i) => [h('span', { class: 'drag', 'aria-hidden': 'true' }, '⋮⋮'), s[0], K.Tag(s[1], s[0]), h('code', { dir: 'ltr' }, s[2]), s[3], s[4], K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => statusForm('order', i) }, i > 0 ? { label: 'تحريك لفوق', icon: 'chevD', run: () => { const a = C.orderStatuses; [a[i - 1], a[i]] = [a[i], a[i - 1]]; R(); } } : null, s[3] === 'نعم' ? { label: 'حذف', icon: 'close', danger: true, run: () => K.confirm({ title: 'حذف «' + s[0] + '»', text: 'لو مستخدمة في سجلات قديمة هتتحوّل «مؤرشفة» وتختفي من القوائم الجديدة بس.', okType: 'danger', okLabel: 'حذف', onOk: () => { C.orderStatuses.splice(i, 1); R(); } }) } : null].filter(Boolean))]) }), [Button({ label: '+ حالة جديدة', onClick: () => statusForm('order') })], { th: false, sub: 'الترتيب = ترتيب الظهور في الدروب داون والفلاتر. الحالات النظامية (مكتمل، ملغي، استرجاع) لا تُحذف — تُعاد تسميتها فقط.' }));
    else if (st.list === 'cancel') out.push(K.Section('أسباب الإلغاء والمسح', U.Table({ headers: ['السبب', 'يُستخدم في', 'مرات الاستخدام (30 يوم)', 'مفعّل'], rows: C.cancelReasons.map((r) => [r[0], r[1], String(r[2]), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(r[3]), 'aria-label': r[0], onClick: () => { r[3] = !r[3]; R(); } }, h('i'))]) }), [Button({ label: '+ سبب', onClick: () => simpleAdd('سبب جديد', (v) => C.cancelReasons.splice(C.cancelReasons.length - 1, 0, [v, 'إلغاء', 0, true])) })], { sub: 'القائمة المتحكم فيها اللي بتظهر في بوب أب «تأكيد المسح» وتعديل الحالة إلى ملغي — «أخرى» بتفتح خانة نص إجبارية' }));
    else { const titles = { confirm: 'حالات التأكيد', sub: 'حالات المنتج', returns: 'أسباب المرتجع', expenses: 'أنواع المصروفات', categories: 'فئات المبتكرين', stop: 'أسباب إيقاف المبتكر' }; const items = L[st.list];
      out.push(K.Section(titles[st.list], U.Table({ headers: ['', 'الاسم', 'مفعّل', ''], rows: items.map((x, i) => [h('span', { class: 'drag', 'aria-hidden': 'true' }, '⋮⋮'), x, K.Tag('success', 'نعم'), K.RowMenu([{ label: 'حذف', icon: 'close', danger: true, run: () => K.confirm({ title: 'حذف «' + x + '»', text: 'حذف عنصر مستخدم في سجلات قديمة غير مسموح — بيتحول إلى «مؤرشف» ويختفي من القوائم الجديدة فقط.', okType: 'danger', okLabel: 'أرشفة', onOk: () => { items.splice(i, 1); R(); } }) }])]) }), [Button({ label: '+ إضافة', onClick: () => simpleAdd('عنصر جديد', (v) => items.push(v)) })], { sub: st.list === 'sub' ? '11 حالة — «مؤكد» بتتحط تلقائي لما الأوردر الرئيسي يتأكد · «جاهز للشحن …» (3 اتجاهات) بتطلب بوليصة بوسطة من المسؤول عن التوصيل · «مرتجع للمخزن» و«مرتجع للمبتكر» بيفتحوا بوب أب بسبب إجباري وتاريخ وأثر' : st.list === 'returns' ? 'بتظهر في بوب أب المرتجع — «أخرى» بتفتح خانة نص إجبارية' : 'الاسم، الترتيب، مفعّل' })); }
    out.push(note('حذف عنصر مستخدم في سجلات قديمة غير مسموح — بيتحول إلى «مؤرشف» ويختفي من القوائم الجديدة فقط.'));
    return out;
  }

  // ---------- الحسابات والدفع ----------
  // owner batch 2 decision 23: «دورية تحويل المبتكرين» = days of the month (1 and 16 by default; an old single choice becomes them)
  const PAY_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);
  function payDays(p) {
    if (!Array.isArray(p.days) || !p.days.length) p.days = [1, 16];
    const pick1 = (d) => { const on = p.days.includes(d); if (on && p.days.length === 1) { K.toast('لازم يوم واحد على الأقل'); return; }
      p.days = on ? p.days.filter((x) => x !== d) : p.days.concat(d).sort((a, b) => a - b); LOGV('settings.change', 'أيام تحويل المبتكرين = ' + p.days.join(' و')); R(); };
    return h('div', { class: 'field', 'data-pay-days': p.days.join(',') }, h('span', { class: 'flabel', id: 'p-days-l' }, 'دورية التحويل — أيام في الشهر'),
      h('div', { class: 'chips', role: 'group', 'aria-labelledby': 'p-days-l' }, PAY_DAYS.map((d) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(p.days.includes(d)), 'data-pay-day': String(d), onClick: () => pick1(d) }, String(d)))),
      h('div', { class: 'help' }, 'بيتحوّل يوم ' + p.days.join(' و') + ' من كل شهر — الأيام لحد 28 عشان تبقى موجودة في كل الشهور'));
  }
  // owner batch 2 decision 26: «معاينة» — the statement template as the maker gets it, from these settings (sample numbers)
  function stmtPreview(p) {
    const g = C.general || {}; const lang = p.invLang || 'عربي + إنجليزي'; const en = lang !== 'عربي'; const ar = lang !== 'إنجليزي';
    const t = (a, e) => (ar && en ? a + ' · ' + e : ar ? a : e);
    const yes = (v) => String(v || '').startsWith('نعم');
    const orders = [['10234', '1,200.00', '360.00', '840.00'], ['10251', '850.00', '255.00', '595.00'], ['10277', '2,400.00', '720.00', '1,680.00']];
    // the owner 15 Nov: «إظهار صور المنتجات» — the product of each line with its picture (a sample here; the real statement takes the product's photo)
    const prods = ['مخدة بوهيمي', 'فازة سيراميك', 'شنطة كروشيه']; const showImg = yes(p.images); const showSales = yes(p.sales); // and «إظهار سعر البيع»
    const prodCell = (i) => h('span', { class: 'stmt-prod' }, showImg ? h('span', { class: 'stmt-img', 'data-stmt-img': '', 'aria-hidden': 'true' }, Icon('image', 'sm')) : null, prods[i]);
    const logo = window.IBLogo && window.IBLogo.get ? window.IBLogo.get('color') : null;
    const head = yes(p.brandBlock) ? h('div', { class: 'stmt-head', 'data-stmt-brand': '' }, logo ? h('img', { src: logo, alt: g.company || 'إبتكر', class: 'stmt-logo' }) : h('b', { class: 'stmt-logo-txt' }, g.company || 'إبتكر كلوب'),
      h('div', { class: 't-small' }, [g.legal, g.address, g.phone, g.email].filter(Boolean).join(' · '))) : null;
    const body = [head, h('div', { class: 'stmt-title' }, h('b', null, t('كشف حساب المبتكر', 'Maker statement')), h('span', { dir: 'ltr', 'data-stmt-no': '' }, (p.prefix || '') + '0148')),
      h('div', { class: 't-small' }, t('المبتكر', 'Maker') + ': مبتكر تجريبي · ' + t('الفترة', 'Period') + ': 1 – 15'),
      yes(p.orders) ? U.Table({ cls: 'mini-table', headers: [t('الأوردر', 'Order'), t('المنتج', 'Product')].concat(showSales ? [t('المبيعات', 'Sales')] : []).concat(yes(p.commission) ? [t('عمولة إبتكر', 'Commission')] : []).concat([t('حقك', 'Your share')]), rows: orders.map((r, i) => [h('bdi', { dir: 'ltr' }, '#' + r[0]), prodCell(i)].concat(showSales ? [h('span', { 'data-stmt-sales': '' }, r[1])] : []).concat(yes(p.commission) ? [r[2]] : []).concat([r[3]])) }) : null,
      yes(p.moves) ? h('div', { class: 'stmt-moves', 'data-stmt-moves': '' }, h('div', null, t('عربون مستلم', 'Deposit'), ' −500.00'), h('div', null, t('مواصلات', 'Transport'), ' −120.00')) : null,
      h('div', { class: 'stmt-total' }, h('b', null, t('الصافي المحوّل', 'Net transfer') + ': ' + (yes(p.moves) ? '2,495.00' : '3,115.00') + ' ج.م')),
      p.tax && p.tax !== '—' ? h('div', { class: 't-small', 'data-stmt-tax': '' }, t('الرقم الضريبي', 'Tax no.') + ': ' + p.tax) : null,
      p.footer ? h('p', { class: 't-small help stmt-foot' }, p.footer) : null].filter(Boolean);
    const m = U.Modal({ title: 'معاينة كشف الحساب', body: [h('div', { class: 'stmt-preview', 'data-stmt': lang, dir: ar ? 'rtl' : 'ltr' }, body), U.InlineNote({ children: 'أرقام تجريبية — الكشف الحقيقي بيتعمل من حساب كل مبتكر وقت التحويل.' })] });
    return m;
  }
  function payments() {
    const p = C.payout; ['images', 'sales'].forEach((k) => { if (p[k] !== 'نعم' && p[k] !== 'لا') p[k] = 'نعم'; }); // an older saved row starts at «نعم»
    return [K.Section('حسابات الشركة', U.Table({ headers: ['الحساب', 'النوع', 'الرقم / المعرّف', 'الربط', 'مفعّل', ''], rows: C.accounts.map((a) => [a.name, a.kind, h('span', { dir: 'ltr' }, a.ident), K.Tag(a.link === 'غير مربوط' ? 'neutral' : 'info', a.link), h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(a.on), 'aria-label': a.name, onClick: () => { a.on = !a.on; R(); } }, h('i')), K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => addAccount(a) }, { label: 'حذف', icon: 'close', danger: true, run: () => K.confirm({ title: 'حذف الحساب', text: 'هيتشال «' + a.name + '». الحركات القديمة هتفضل في السجل.', okType: 'danger', okLabel: 'حذف', onOk: () => { C.accounts = C.accounts.filter((x) => x !== a); R(); } }) }])]) }), [Button({ label: '+ حساب', onClick: () => addAccount() })], { th: false, sub: 'الحسابات اللي بتظهر في تاب «الحساب الفعلي» وفي بوب أب «إضافة مبلغ» — الأرصدة تُدخل يدويًا حتى الربط البنكي' }),
      K.Section('تحويل مستحقات المبتكرين', [h('div', { class: 'grid3' }, pick(p, 'after', 'p-af', 'يُحوَّل بعد حالة', ['مكتمل + 7 أيام (فترة الاسترجاع)', 'مكتمل']), pick(p, 'min', 'p-min', 'الحد الأدنى للتحويل', ['250 ج.م', '500 ج.م', '1,000 ج.م'], 'الأرصدة الأقل بتترحّل للدورة التالية'), h('div')),
        payDays(p),
        h('div', { class: 'grid3' }, pick(p, 'notify', 'p-nt', 'إشعار المبتكر بالتحويل', ['واتساب + كشف حساب PDF', 'إيميل']), pick(p, 'method', 'p-me', 'طريقة التحويل الافتراضية', ['تحويل بنكي (InstaPay)', 'تحويل من الحساب البنكي', 'فودافون كاش']), pick(p, 'approval', 'p-ap', 'الموافقة مطلوبة من', ['حسابات فقط', 'حسابات + أدمن (توقيعان)', 'أدمن فقط'])),
        row('خصم العربون تلقائيًا من المستحقات', 'العربون المدفوع مقدمًا يُخصم قبل التحويل ويظهر بالسالب في حساب المبتكر', p.deductDeposit, (v) => { p.deductDeposit = v; }), row('خصم المواصلات تلقائيًا من المستحقات', 'المواصلات اللي اتدفعت عن المبتكر بتتخصم قبل التحويل وتظهر بالسالب في حسابه', p.deductTransport !== false, (v) => { p.deductTransport = v; }), row('إيقاف التحويل لو عليه أوردرات متأخرة', 'التحويل بيستنى لحد ما الأوردرات المتأخرة تتقفل — مع تنبيه للحسابات', p.holdLate, (v) => { p.holdLate = v; })], null, { sub: 'بيحدد إمتى وإزاي بيتم تحويل أرصدة «لصالح المبتكرين» — كل تحويل بيتسجل في Payout_Log ويحتاج موافقة حسب الصلاحيات' }),
      K.Section('الفاتورة وكشف الحساب', [h('div', { class: 'grid3' }, pick(p, 'invLang', 'p-il', 'لغة الفاتورة', ['عربي + إنجليزي', 'عربي', 'إنجليزي']),
          U.TextInput({ id: 'p-tx', label: 'الرقم الضريبي', value: p.tax === '—' ? '' : (p.tax || ''), placeholder: 'من غير رقم', onInput: (v) => { p.tax = String(v).replace(/[<>]/g, '').slice(0, 30); } }),
          h('div', null, U.TextInput({ id: 'p-pr', label: 'بادئة رقم الفاتورة', required: true, value: p.prefix, onInput: (v) => { p.prefix = String(v).replace(/[<>]/g, '').slice(0, 20); } }), h('div', { class: 't-small help' }, 'الرقم التالي: ' + p.next))),
        h('div', { class: 'grid3' }, pick(p, 'commission', 'p-cm', 'تضمين العمولة لكل أوردر', ['نعم', 'لا']), pick(p, 'orders', 'p-or', 'تضمين تفاصيل الأوردرات', ['نعم — جدول الأوردرات المكتملة', 'لا']), pick(p, 'moves', 'p-mv', 'تضمين العرابين والمواصلات', ['نعم', 'لا'])),
        h('div', { class: 'grid3' }, pick(p, 'brandBlock', 'p-bb', 'اللوجو وبيانات الشركة', ['نعم', 'لا']), pick(p, 'images', 'p-im', 'إظهار صور المنتجات', ['نعم', 'لا']), pick(p, 'sales', 'p-sl', 'إظهار سعر البيع', ['نعم', 'لا'])),
        U.TextInput({ id: 'p-ft', label: 'ملاحظة أسفل الكشف', value: p.footer, onInput: (v) => { p.footer = String(v).replace(/[<>]/g, '').slice(0, 160); } })],
        [Button({ size: 'sm', icon: 'eye', label: 'معاينة', attrs: { 'data-stmt-preview': '' }, onClick: () => stmtPreview(p) })], { sub: 'قالب PDF بيتبعت للمبتكر مع كل تحويل — اللوجو وبيانات الشركة من قسم «عام»' })];
  }

  // ---------- سجل النشاط ----------
  function activity() {
    const mine = S.activity.slice(0, 20).map((a) => [a.at.slice(11) ? 'اليوم ' + a.at.slice(11) : a.at, a.actor, a.action.split('.')[0], a.action, h('span', { class: 'wrap' }, a.detail), 'الويب']);
    const rows = mine.concat(C.activity);
    return [K.Section('سجل النشاط', [h('div', { class: 'toolbar' }, h('label', { class: 'search-field' }, Icon('search', 'sm'), h('input', { type: 'search', placeholder: 'ابحث برقم أوردر أو اسم', 'aria-label': 'بحث في السجل' })), ['العضو', 'الصفحة', 'النوع'].map((x, i) => U.Select({ id: 'ac-' + i, label: '', options: [{ value: '', label: x + ': الكل' }], value: '', onChange: () => {} })), U.Select({ id: 'ac-p', label: '', options: [{ value: '7', label: 'الفترة: آخر 7 أيام' }], value: '7', onChange: () => {} }), Button({ label: 'تصدير CSV', icon: 'download', onClick: () => K.toast('اتجهز ملف السجل') })),
        U.Table({ headers: ['الوقت', 'العضو', 'الصفحة', 'الإجراء', 'التغيير (قديم ← جديد)', 'المصدر'], rows: rows.map((r) => [r[0], r[1], r[2], h('span', { class: 'wrap' }, r[3]), r[4], K.Tag(r[5] === 'الويب' ? 'neutral' : r[5] === 'الموبايل' ? 'info' : 'gold', r[5])]) }), h('div', { class: 't-small help' }, 'عرض 1–' + rows.length + ' من ' + (1232 + rows.length).toLocaleString('en-US') + ' حدث')], null, { noun: ['حدث', 'الأحداث'], sub: 'المصدر: Event Log — نفس السجل اللي بتتبني عليه المزامنة والتقارير. الاحتفاظ: 24 شهر. يمكن التصدير CSV' }),
      K.Section('إعدادات السجل', [row('تسجيل عمليات العرض للبيانات الحساسة', 'مين شاف رقم هاتف عميل أو حساب بنكي لمبتكر أو مرتب عضو — مهم للامتثال', C.actSet.sensitiveViews, (v) => { C.actSet.sensitiveViews = v; }), row('تنبيه عند تغيير صلاحيات أو أدوار', 'يروح للأدمن فورًا (واتساب + إيميل)', C.actSet.permAlert, (v) => { C.actSet.permAlert = v; }), row('إرسال نسخة يومية من السجل بالإيميل', 'ملف CSV للأدمن الساعة 23:00', C.actSet.dailyCopy, (v) => { C.actSet.dailyCopy = v; })])];
  }

  // ---------- الأمان ----------
  function security() {
    const s = C.security; const me = K.member(K.ME); let pw = { cur: '', p1: '', p2: '' }; let errs = {};
    const pwField = (id, k, label, help) => U.FieldShell({ id, label, required: true, error: errs[k], help }, (() => { const i = h('input', { id, type: 'password', autocomplete: k === 'cur' ? 'current-password' : 'new-password', 'aria-invalid': errs[k] ? 'true' : false }); i.addEventListener('input', () => { pw[k] = i.value; }); return h('div', { class: 'input' + (errs[k] ? ' err' : '') }, i); })());
    const pwBox = h('div', { class: 'grid3' }, pwField('sc-cur', 'cur', 'كلمة السر الحالية'), pwField('sc-p1', 'p1', 'كلمة السر الجديدة', '8 أحرف على الأقل، فيها حرف ورقم'), pwField('sc-p2', 'p2', 'تأكيد كلمة السر', 'أعد كتابة كلمة السر'));
    const change = Button({ type: 'primary', label: 'تغيير كلمة السر', onClick: () => { const e = O.validatePassword(pw.p1, pw.p2); if (!pw.cur) return K.toast('اكتب كلمة السر الحالية', 'error'); if (e) return K.toast(e, 'error'); LOGV('settings.password', me.name); K.toast('اتغيرت كلمة السر — الأجهزة التانية هتخرج', 'success'); R(); } });
    return [K.Section('حسابي', [pwBox, h('div', { class: 'acts-inline start' }, change), vrow('التحقق بخطوتين (2FA)', me.twofa ? 'كود عند كل دخول جديد — مفعّل · واتساب / إيميل / Authenticator + 10 أكواد احتياطية' : 'مش مفعّل — اختياري للكل', h('div', { class: 'acts-inline' }, me.twofa ? Button({ size: 'sm', label: 'عرض رموز الاسترداد', onClick: () => K.toast('افتح ملفي › بيانات الحساب') }) : null, Button({ type: me.twofa ? 'text' : 'primary', size: 'sm', label: me.twofa ? 'إلغاء التفعيل' : 'تفعيل', onClick: () => { location.hash = 'profile-security'; } })))], null, { sub: 'إعدادات شخصية للعضو الحالي — ' + me.name + ' (' + me.role + ')' }),
      K.Section('الجلسات النشطة', U.Table({ headers: ['الجهاز', 'الموقع', 'آخر نشاط', 'الحالة', ''], rows: C.sessions.map((r, i) => [r[0], r[1], r[2], K.Tag(i === 0 ? 'brand' : 'success', r[3]), i === 0 ? '—' : Button({ type: 'text', size: 'sm', label: 'خروج', onClick: () => { C.sessions.splice(i, 1); K.toast('اتعمل خروج من ' + r[0]); R(); } })]) }), [Button({ label: 'تسجيل الخروج من كل الأجهزة الأخرى', onClick: () => window.IBShell.signOutAll() })], { sub: 'كل الأجهزة اللي داخلة بحسابك — سجّل الخروج من أي جهاز مش بتاعك' }),
      K.Section('سياسات الشركة (أدمن)', [row('إلزام التحقق بخطوتين لكل الأعضاء', 'مقفول = اختياري للكل (قرار 21 أكتوبر) · لو اتفعّل العضو بيتطلب منه التفعيل في أول دخول', s.force2fa, (v) => { s.force2fa = v; }), row('قفل الحساب بعد 5 محاولات غلط', 'لمدة 15 دقيقة + إشعار للأدمن', true, () => K.toast('القاعدة دي ثابتة')), row('انتهاء الجلسة بعد عدم النشاط', '8 ساعات من غير نشاط · تحذير قبلها بدقيقة', s.idle, (v) => { s.idle = v; }), row('إخفاء بيانات العملاء الحساسة افتراضيًا', 'الهاتف والعنوان مقنّعة في القوائم — تظهر بالضغط ويُسجَّل العرض', s.maskCustomers, (v) => { s.maskCustomers = v; }), row('منع التصدير لغير الأدمن والحسابات', 'CSV / PDF فقط للأدوار المسموح لها في المصفوفة', s.blockExport, (v) => { s.blockExport = v; }), row('السماح بالدخول من IP محددة فقط', 'قائمة عناوين المكتب — مناسب لاحقًا', s.ipOnly, (v) => { s.ipOnly = v; }),
        h('div', { class: 'grid3' }, pick(s, 'pwMin', 'sp-pw', 'الحد الأدنى لكلمة السر', ['8 أحرف + رقم', '8 أحرف + رقم + رمز']), pick(s, 'idleDesktop', 'sp-id', 'انتهاء الجلسة (ديسكتوب)', ['4 ساعات', '8 ساعات (تحذير قبلها بدقيقة)', '12 ساعة']), pick(s, 'idleMobile', 'sp-im', 'انتهاء الجلسة (موبايل)', ['1 يوم', '7 أيام', '30 يوم'])),
        vrow('تجربة: تحذير انتهاء الجلسة', 'يعرض التحذير اللي بيظهر قبل الخروج التلقائي بدقيقة', Button({ size: 'sm', label: 'اعرض التحذير', onClick: () => window.IBShell.sessionWarning() }))], null, { sub: 'بتُطبَّق على كل الأعضاء' })];
  }

  // ---------- البيانات ----------


  // ---------- owner 22 Oct: export with options + import wizard ----------
  const LIST_KEYS = { 'حالات التأكيد': 'confirm', 'حالات المنتج': 'sub', 'أسباب المرتجع': 'returns', 'أنواع المصروفات': 'expenses', 'فئات المنتجات': 'categories', 'أسباب الإيقاف': 'stop', 'الأولويات': 'priorities' };
  function listsMap() { const o = {}; Object.keys(LIST_KEYS).forEach((n) => { if (C.otherLists[LIST_KEYS[n]]) o[n] = C.otherLists[LIST_KEYS[n]].slice(); }); o['أسباب الإلغاء'] = C.cancelReasons.map((r) => r[0]); return o; }
  function addListValue(name, v) { if (name === 'أسباب الإلغاء') C.cancelReasons.push([v, 'إلغاء', 0, true]); else if (LIST_KEYS[name]) C.otherLists[LIST_KEYS[name]].push(v); }
  function removeListValue(name, v) { if (name === 'أسباب الإلغاء') { const i = C.cancelReasons.findIndex((r) => r[0] === v); if (i >= 0) C.cancelReasons.splice(i, 1); } else if (LIST_KEYS[name]) { const a = C.otherLists[LIST_KEYS[name]]; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); } }
  const XS = (C.xstate = C.xstate || { last: {}, sched: {}, imports: [] });
  const DX = () => window.IbtekrDataX; const DG = () => window.IBData;
  function exportSec() {
    const G = DG() ? DG().groups() : [];
    // تحديد جماعي (owner 31 Oct): تصدير كذا مجموعة مرة واحدة (ملف لكل مجموعة · من غير البيانات الحساسة)
    const XB = K.Bulk({ key: 'set-export', ids: G.map((g) => g.id), noun: 'مجموعة', render: R, actions: [
      { id: 'export', label: 'تصدير المحدد (من غير الحساس)', icon: 'download', run: (ids, done) => { const X = DX(); let n = 0; G.filter((g) => ids.includes(g.id)).forEach((g) => { try { const F = g.fields(); const cols = X.presetCols(F, 'safe'); const lab = cols.map((k) => (F.find((x) => x.key === k) || { label: k }).label); K.xlsxExport('ibtekr-' + g.id + '-' + K.TODAY + '.xlsx', g.label, [lab].concat(g.rows().map((r) => cols.map((k) => (r[k] == null ? '' : r[k]))))); XS.last[g.id] = K.TODAY; LOGV('data.export', g.id + ' (تحديد جماعي)'); n++; } catch (e) { /* skip */ } }); done('اتصدّر ' + n + ' ملف'); } }] });
    // 2026-11-16-data-page.md decision 2: the «متكرر» column / option was a label that sent nothing — out
    return K.Section('تصدير البيانات', [XB.bar(), U.Table({ headers: [XB.head(), 'المجموعة', 'السجلات', 'بيقبل', 'آخر تصدير', ''], rows: G.map((g) => { let n = '—'; try { n = K.Num(g.rows().length); } catch (e) { /* not ready */ }
      return [XB.box(g.id, g.label), h('b', null, g.label), n, capsOf(g), XS.last[g.id] || '—', Button({ size: 'sm', label: 'تصدير', icon: 'download', attrs: { 'data-export': g.id }, onClick: () => exportDialog(g) })]; }) })],
      null, { sub: 'كل مجموعة: تختار الفترة والفلتر والأعمدة والصيغة وتشوف معاينة قبل التصدير — CSV بترميز UTF-8 يفتح في Excel وGoogle Sheets · كل تصدير بيتسجل في سجل النشاط' });
  }
  // owner 22 Oct: a file download (CSV / Excel); the shared artifact link blocks downloads, so the copy box stays as the fallback
  const saveFile = (name, text, type) => { try { K.saveFile(name, new Blob([text], { type: type || 'text/csv;charset=utf-8' })); return true; } catch (e) { return false; } };
  const sheetPick = (opts, g, reopen) => (opts && opts.sheets && opts.sheets.length > 1 ? U.Select({ id: 'x-sheet', label: 'الشيت', options: opts.sheets.map((id) => DG().group(id)).filter(Boolean).map((x) => ({ value: x.id, label: x.label })), value: g.id, onChange: (v) => reopen(DG().group(v)) }) : null);
  function exportDialog(g, opts) {
    const X = DX(); const F = g.fields(); const all = g.rows(); const o = opts || {};
    const f = { range: null, from: '', to: '', filt: '', cols: X.presetCols(F, 'safe'), preset: 'safe', lang: 'ar', fmt: o.fmt || 'XLSX', repeat: XS.sched[g.id] || '' };
    const presets = [['safe', 'من غير البيانات الحساسة'], ['full', 'كل الأعمدة']].concat(g.presets && g.presets.accountant ? [['accountant', 'للمحاسب']] : []).concat(g.presets && g.presets.vendor ? [['vendor', 'للمبتكر']] : []).concat([['custom', 'مخصص']]);
    let out = null;
    const md = U.Modal({ title: 'تصدير — ' + g.label, body: [] }); md.el.classList.add('wide');
    const rowsNow = () => { let r = g.dateKey && (f.from || f.to) ? X.inRange(all, g.dateKey, { from: f.from, to: f.to }) : all.slice(); if (f.filt && g.filter) r = r.filter((x) => String(x[g.filter.key]) === f.filt); return r; };
    const fieldsNow = () => F.filter((x) => f.cols.includes(x.key));
    const draw = () => {
      const rows = rowsNow(); const cols = fieldsNow(); const sens = cols.filter((c) => c.sensitive);
      md.setBody(h('div', { class: 'dx-grid' }, sheetPick(o, g, (ng) => { md.close(); exportDialog(ng, Object.assign({}, o, { fmt: f.fmt })); }),
        g.dateKey ? K.two(U.DateField({ id: 'x-from', label: 'من تاريخ', value: f.from, today: K.TODAY, onChange: (v) => { f.from = v || ''; draw(); } }), U.DateField({ id: 'x-to', label: 'لحد تاريخ', value: f.to, today: K.TODAY, onChange: (v) => { f.to = v || ''; draw(); } })) : h('div', { class: 't-small help' }, 'المجموعة دي مالهاش تاريخ — بتتصدّر كاملة.'),
        g.filter ? U.Select({ id: 'x-filt', label: g.filter.label, options: [{ value: '', label: 'الكل' }].concat(g.filter.options().map((o) => ({ value: String(o), label: String(o) }))), value: f.filt, onChange: (v) => { f.filt = v; draw(); } }) : null,
        K.two(U.Select({ id: 'x-preset', label: 'الأعمدة', options: presets.map(([v, l]) => ({ value: v, label: l })), value: f.preset, onChange: (v) => { f.preset = v; if (v === 'safe' || v === 'full') f.cols = X.presetCols(F, v); else if (g.presets && g.presets[v]) f.cols = g.presets[v].slice(); draw(); } }),
          U.Select({ id: 'x-lang', label: 'عناوين الأعمدة', options: [{ value: 'ar', label: 'عربي' }, { value: 'en', label: 'English' }], value: f.lang, onChange: (v) => { f.lang = v; draw(); } })),
        h('div', { class: 'cb-group dx-cols', id: 'x-cols', role: 'group', 'aria-label': 'الأعمدة' }, F.map((c) => K.Checkbox({ label: c.label + (c.sensitive ? ' 🔒' : ''), checked: f.cols.includes(c.key), onChange: (v) => { f.cols = v ? F.filter((x) => x.key === c.key || f.cols.includes(x.key)).map((x) => x.key) : f.cols.filter((k) => k !== c.key); f.preset = 'custom'; draw(); } }))),
        sens.length ? U.InlineNote({ kind: 'warning', children: 'فيه بيانات حساسة (' + sens.map((c) => c.label).join('، ') + ') — بتظهر بس للي معاه صلاحية «بيانات حساسة»، والتصدير بيتسجل باسمك.' }) : null,
        U.Select({ id: 'x-fmt', label: 'الصيغة', options: FORMATS.map(([v, l]) => ({ value: v, label: l })), value: f.fmt, onChange: (v) => { f.fmt = v; out = null; draw(); } }),
        h('div', { class: 'dx-prev' }, h('b', { class: 't-label' }, 'معاينة — ' + rows.length + ' سجل · ' + cols.length + ' عمود'),
          cols.length && rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'vlo-table dt-table dx-table' }, h('thead', null, h('tr', null, cols.map((c) => h('th', null, f.lang === 'en' ? c.en : c.label)))), h('tbody', null, rows.slice(0, 5).map((r) => h('tr', null, cols.map((c) => h('td', null, String(r[c.key] == null ? '' : r[c.key])))))))) : K.Empty('مفيش حاجة تتصدّر', cols.length ? 'وسّع الفترة أو شيل الفلتر' : 'اختار عمود واحد على الأقل')),
        out ? h('div', { class: 'dx-out' }, h('b', { class: 't-label' }, out.fmt === 'TSV' ? 'جاهز للصق — اضغط «نسخ» والصقه في أول خانة في Google Sheets أو Excel' : 'الملف اتنزّل: ' + out.name), h('textarea', { class: 'input dx-text', readonly: '', rows: '6', dir: 'auto', 'aria-label': 'محتوى الملف' }, out.text), out.fmt === 'TSV' ? null : h('div', { class: 't-small help' }, 'لو الملف مانزلش (اللينك المشترك بيمنع التنزيل) — اضغط «تنزيل تاني» من الملف على جهازك، أو انسخ المحتوى والصقه في Google Sheets.')) : null));
      md.setFooter(Button({ type: 'text', label: 'إغلاق', onClick: () => md.close() }), out && out.fmt !== 'TSV' ? Button({ label: 'تنزيل تاني', icon: 'download', onClick: () => out.save() }) : null, out ? Button({ label: 'نسخ المحتوى', icon: 'copy', onClick: () => { const done = () => K.toast('اتنسخ', 'success'); try { navigator.clipboard.writeText(out.text).then(done, () => { const t = md.el.querySelector('.dx-text'); t.select(); K.toast('حدّد واعمل نسخ'); }); } catch (e) { md.el.querySelector('.dx-text').select(); } } }) : null,
        Button({ type: 'primary', label: 'تصدير ' + rows.length + ' سجل', disabled: !rows.length || !cols.length, attrs: { 'data-xgo': '' }, onClick: () => { const name = 'ibtekr-' + g.id + '-' + K.TODAY + (f.fmt === 'XLSX' ? '.xlsx' : f.fmt === 'TSV' ? '.tsv' : '.csv');
          const text = f.fmt === 'CSV' ? X.toCSV(rows, cols, { lang: f.lang }) : X.toTSV(rows, cols, { lang: f.lang });
          const save = f.fmt === 'XLSX' ? () => loadXLSX().then((XL) => { const wb = XL.utils.book_new(); const ws = XL.utils.aoa_to_sheet(X.toAOA(rows, cols, { lang: f.lang })); ws['!views'] = [{ RTL: true }]; XL.utils.book_append_sheet(wb, ws, g.label.slice(0, 31).replace(/[\\/?*\[\]:]/g, ' ')); XL.writeFile(wb, name); }).catch(() => K.toast('معرفناش نجهّز ملف Excel — صدّره CSV أو انسخ المحتوى')) : f.fmt === 'CSV' ? () => saveFile(name, text) : () => {};
          out = { text, name, fmt: f.fmt, save }; save(); if (f.fmt === 'TSV') { try { navigator.clipboard.writeText(text).then(() => K.toast('اتنسخ — الصقه في الشيت', 'success'), () => {}); } catch (e) { /* manual copy */ } } XS.last[g.id] = 'دلوقتي · ' + rows.length + ' سجل'; LOGV('settings.export', g.label + ' · ' + rows.length + ' سجل · ' + cols.length + ' عمود' + (sens.length ? ' · فيه بيانات حساسة' : '')); draw(); R(); } }));
    };
    draw();
  }
  // owner 22 Oct: every sheet has its template, and every import says up front if it adds new data or edits what's already there
  const FORMATS = [['XLSX', 'Excel (‎.xlsx)'], ['CSV', 'CSV (Excel / Google Sheets)'], ['TSV', 'نسخ للصق في Google Sheets']];
  // Excel files are read with SheetJS (cdnjs) only when someone picks one
  const loadXLSX = () => (window.XLSX ? Promise.resolve(window.XLSX) : new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'js/vendor/xlsx.full.min.js'; sc.onload = () => res(window.XLSX); sc.onerror = rej; document.head.appendChild(sc); }));
  // 2026-11-16-data-page.md decision 2 (the owner 16 Nov — «عايز الصفحة تتقسم تابس كل جدول بتاب»): تصدير · استيراد · القوالب · النسخة
  // الكاملة · منطقة الخطر (admin). The old «النسخ الاحتياطي والاحتفاظ» switches did nothing (a toast) — out; the database's own backups are Supabase's.
  const DTABS = [['export', 'تصدير', 'download'], ['import', 'استيراد', 'upload'], ['templates', 'القوالب', 'sheet'], ['backup', 'النسخة الكاملة', 'file'], ['danger', 'منطقة الخطر', 'alert']];
  function data() {
    const tabs = DTABS.filter(([id]) => id !== 'danger' || isAdminMe()); const cur = tabs.some(([id]) => id === st.dtab) ? st.dtab : 'export';
    const bar = h('div', { class: 'dx-tabs', role: 'tablist', 'aria-label': 'البيانات', 'data-dtabs': '' }, tabs.map(([id, label, icon]) => h('button', { type: 'button', role: 'tab', class: 'dx-tab' + (id === cur ? ' on' : '') + (id === 'danger' ? ' danger' : ''), 'aria-selected': String(id === cur), 'data-dtab': id, onClick: () => { st.dtab = id; R(); } }, Icon(icon, 'sm'), h('span', null, label))));
    const body = cur === 'import' ? importSec() : cur === 'templates' ? [templatesSec()] : cur === 'backup' ? [fullExportSec(), U.InlineNote({ children: 'نسخ قاعدة البيانات نفسها بتتاخد من Supabase (لوحة المشروع › Database › Backups) — الملف ده نسخة تقراها في Excel.' })] : cur === 'danger' ? dangerSec() : [exportSec()];
    return [bar, ...body];
  }
  const impGroups = () => (DG() ? DG().groups() : []).filter((g) => g.apply && !g.exportOnly);
  const capsOf = (g) => h('div', { class: 'dx-caps' }, g.ids ? K.Tag('gold', 'تعديل بالـ ID') : null, g.canAdd ? K.Tag('success', 'إضافة جديد') : null, !g.ids && !g.canAdd ? K.Tag('neutral', 'تصدير بس') : null, g.sensitive ? K.Tag('error', 'بيانات حساسة') : null);
  // the columns of a sheet's template / import (decision 3): the ID first, every writable column; «مطلوب» for a new row only
  const colsOf = (g) => { const all = g.fields(); return DX().templateCols(all, 'mixed', g.key).map((c) => Object.assign({}, all.find((x) => x.key === c.key), { required: c.required, hint: c.hint })); };
  function importSec() {
    const imp = impGroups(); const b = C.backup; if (!imp.some((g) => g.id === b.importSet)) b.importSet = imp[0] ? imp[0].id : '';
    const g = DG().group(b.importSet); const last = XS.imports.slice(-8).reverse();
    const howto = h('ol', { class: 'dx-howto', 'data-dx-howto': '' }, [['نزّل القالب', 'بالبيانات الحالية لو هتعدّل (فيه عمود ID) — أو فاضي لو هتضيف جديد'], ['املاه في Excel أو Google Sheets', 'غيّر الخانات اللي عايزها بس · الخانة الفاضية بتفضل زي ما هي · صف من غير ID = جديد'], ['ارفعه وراجع', 'بتشوف كل تغيير قبل ← بعد، ومفيش حاجة بتتكتب قبل ما توافق']]
      .map(([t, d], i) => h('li', null, h('span', { class: 'dx-n' }, String(i + 1)), h('div', null, h('b', null, t), h('small', { class: 't-small help' }, d)))));
    const card = g ? h('div', { class: 'dx-pick' }, U.Select({ id: 'd-set', label: 'الشيت', options: imp.map((x) => ({ value: x.id, label: x.label })), value: b.importSet, onChange: (v) => { b.importSet = v; R(); } }),
      h('div', { class: 'dx-pick-meta' }, capsOf(g), g.note ? h('div', { class: 't-small help' }, g.note) : null),
      h('div', { class: 'acts-inline start' }, Button({ label: 'نزّل القالب', icon: 'download', attrs: { 'data-tpl-open': g.id }, onClick: () => templateDialog(g) }), Button({ type: 'primary', label: 'ابدأ الاستيراد', icon: 'upload', attrs: { 'data-import': '' }, onClick: () => importWizard(g) }))) : K.Empty('مفيش شيتات للاستيراد', '');
    return [K.Section('استيراد البيانات', [howto, card], null, { th: false, sub: 'تحديث بيانات السيستم من Excel أو Google Sheets — اللي ليه نسخة على الموقع (بيانات متجر المبتكر، البنك، النسبة) بيتبعت للموقع زي التعديل باليد' }),
      last.length ? K.Section('آخر عمليات الاستيراد', U.Table({ cls: 'mini-table', headers: ['الوقت', 'الشيت', 'اتعدّل', 'جديد', 'اترفض', 'بواسطة'], rows: last.map((x) => [x.at, x.label, U.num(String(x.updated || 0)), U.num(String(x.created || 0)), x.failed ? K.Tag('error', U.num(String(x.failed))) : '—', x.by]) }), null, { th: false }) : null].filter(Boolean);
  }
  function templatesSec() {
    const imp = impGroups();
    return K.Section('قوالب الاستيراد', [U.Table({ cls: 'dx-tpls', headers: ['الشيت', 'بيقبل', 'الأعمدة', ''], rows: imp.map((g) => [h('b', null, g.label), capsOf(g), U.num(String(colsOf(g).length)),
      h('div', { class: 'acts-inline' }, g.ids ? Button({ size: 'sm', label: 'بالبيانات الحالية', icon: 'download', attrs: { 'data-tpl-xlsx': g.id + ':data' }, onClick: () => tplDownload(g, 'data', 'ar') }) : null, g.canAdd ? Button({ size: 'sm', label: 'فاضي', icon: 'download', attrs: { 'data-tpl-xlsx': g.id + ':empty' }, onClick: () => tplDownload(g, 'empty', 'ar') }) : null,
        Button({ type: 'text', size: 'sm', label: 'الأعمدة', attrs: { 'data-tpl': g.id }, onClick: () => templateDialog(g) }))]) }),
      note('«بالبيانات الحالية» = كل السجلات بالـ ID بتاعها — عدّل اللي عايزه وارفعه. «فاضي» = العناوين بس لصفوف جديدة. الشيت التاني في الملف «تعليمات» فيه الأعمدة المطلوبة والقيم المسموحة.')], null, { th: false, sub: 'قالب لكل شيت — ملف Excel بيتفتح من اليمين' });
  }
  // an Excel template (decision 5): the header in the sheet's language, the current rows with their IDs (data) or none (empty), and a
  // second sheet «تعليمات» with each column's rule and the allowed values
  function tplDownload(g, kind, lang) {
    const cols = colsOf(g); const en = lang === 'en'; const head = cols.map((c) => (en ? c.en : c.label) + (c.required ? ' *' : ''));
    let rows = []; if (kind === 'data') { try { rows = g.rows(); } catch (e) { rows = []; } }
    return loadXLSX().then((XL) => { const wb = XL.utils.book_new();
      const ws = XL.utils.aoa_to_sheet([head].concat(rows.map((r) => cols.map((c) => (r[c.key] == null ? '' : r[c.key]))))); ws['!views'] = [{ RTL: !en }]; ws['!cols'] = cols.map((c) => ({ wch: Math.max(12, Math.min(40, String(en ? c.en : c.label).length + 6)) }));
      XL.utils.book_append_sheet(wb, ws, g.label.slice(0, 31).replace(/[\\/?*[\]:]/g, ' '));
      const help = XL.utils.aoa_to_sheet([['العمود', 'مطلوب', 'الشكل / القيم المسموحة']].concat(cols.map((c) => [en ? c.en : c.label, c.id ? 'للتعديل — سيبه زي ما هو' : c.required ? 'مطلوب للصف الجديد' : 'اختياري', c.hint || ''])));
      help['!views'] = [{ RTL: true }]; help['!cols'] = [{ wch: 28 }, { wch: 26 }, { wch: 60 }]; XL.utils.book_append_sheet(wb, help, 'تعليمات');
      XL.writeFile(wb, 'ibtekr-' + g.id + '-' + (kind === 'data' ? 'data' : 'template') + '-' + K.TODAY + '.xlsx'); LOGV('settings.template', g.id + ' · ' + kind + ' · ' + rows.length);
      K.toast('اتنزّل القالب' + (kind === 'data' ? ' — ' + rows.length + ' سجل' : ''), 'success'); }).catch(() => K.toast('معرفناش نجهّز ملف Excel — جرّب «نسخ للصق في Google Sheets»', 'error'));
  }
  function templateDialog(g, _mode, opts) {
    const st3 = { kind: g.ids ? 'data' : 'empty', lang: 'ar' };
    const md = U.Modal({ title: 'قالب الاستيراد — ' + g.label, body: [] }); md.el.classList.add('wide', 'dx-modal'); md.el.dataset.template = g.id;
    const copy = (t) => { try { navigator.clipboard.writeText(t).then(() => K.toast('اتنسخ — الصقه في أول خانة في الشيت', 'success'), () => K.toast('حدّد النص وانسخه بإيدك')); } catch (e) { K.toast('حدّد النص وانسخه بإيدك'); } };
    const tsv = () => { const cols = colsOf(g); let rows = []; if (st3.kind === 'data') { try { rows = g.rows(); } catch (e) { rows = []; } } return DX().toTSV(rows, cols.map((c) => Object.assign({}, c, { label: c.label + (c.required ? ' *' : ''), en: c.en + (c.required ? ' *' : '') })), { lang: st3.lang }); };
    const choice = (v, title, sub, off) => h('button', { type: 'button', role: 'radio', class: 'dx-choice' + (st3.kind === v ? ' on' : ''), 'aria-checked': String(st3.kind === v), disabled: off ? '' : false, 'data-tpl-kind': v, onClick: () => { st3.kind = v; draw(); } }, h('b', null, title), h('small', { class: 't-small help' }, sub));
    const draw = () => { const cols = colsOf(g); let n = 0; try { n = g.rows().length; } catch (e) { n = 0; }
      md.setBody(...[sheetPick(opts, g, (ng) => { md.close(); templateDialog(ng, null, opts); }), h('div', { class: 'dx-meta' }, capsOf(g), g.note ? h('span', { class: 't-small help' }, g.note) : null),
        h('div', { class: 'dx-choices', role: 'radiogroup', 'aria-label': 'نوع القالب' }, g.ids ? choice('data', 'بالبيانات الحالية', String(n) + ' سجل بالـ ID — للتعديل') : null, g.canAdd ? choice('empty', 'فاضي', 'العناوين بس — لصفوف جديدة') : null),
        h('div', { class: 'dx-lang' }, h('span', { class: 't-label-s' }, 'أسماء الأعمدة'), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'أسماء الأعمدة' }, [['ar', 'عربي'], ['en', 'English']].map(([v, l]) => h('button', { type: 'button', role: 'radio', class: st3.lang === v ? 'on' : '', 'aria-checked': String(st3.lang === v), onClick: () => { st3.lang = v; draw(); } }, l)))),
        h('div', { class: 'dx-colwrap' }, U.Table({ cls: 'mini-table dx-cols', headers: ['العمود', '', 'الشكل / القيم المسموحة'], rows: cols.map((c) => [h('b', null, st3.lang === 'en' ? c.en : c.label), c.id ? K.Tag('gold', 'ID') : c.required ? K.Tag('error', 'مطلوب للجديد') : h('span', { class: 't-small help' }, 'اختياري'), h('span', { class: 't-small dx-hint' }, c.hint || '')]) }))].filter(Boolean));
      md.setFooter(Button({ type: 'text', label: 'إغلاق', onClick: () => md.close() }), Button({ label: 'نسخ للصق في Google Sheets', icon: 'copy', attrs: { 'data-copy-sheet': '' }, onClick: () => copy(tsv()) }), Button({ type: 'primary', label: 'نزّل Excel', icon: 'download', attrs: { 'data-tpl-go': '' }, onClick: () => tplDownload(g, st3.kind, st3.lang) })); };
    draw();
  }
  // the import (decisions 3 and 4): file → columns → review (before → after) → apply row by row through the sheet's adapter → result
  function importWizard(g, _mode, opts) {
    const X = DX(); const st2 = { step: 1, parsed: null, map: {}, res: null, applied: null, err: '', sheets: null, wb: null, show: 'all', busy: false };
    const F = () => colsOf(g);
    const md = U.Modal({ title: 'استيراد — ' + g.label, body: [] }); md.el.classList.add('wide', 'dx-modal'); md.el.dataset.importWizard = g.id;
    const steps = ['الملف', 'ربط الأعمدة', 'المراجعة', 'النتيجة'];
    const runValidate = () => { st2.res = X.validate(st2.parsed.rows, st2.map, F(), { mode: 'mixed', canAdd: !!g.canAdd, key: g.key, existing: g.existing ? g.existing() : [], byId: g.byId || (() => null) });
      if (g.check) st2.res.forEach((r) => { if (r.status !== 'new' && r.status !== 'update') return; const c = g.check(r.data) || {}; if (c.errors && c.errors.length) { r.errors = r.errors.concat(c.errors); r.status = 'error'; } }); };
    const load = (text, name) => { const p = X.parseCSV(text); if (!p.headers.length || !p.rows.length) { st2.err = 'الملف فاضي أو مافيهوش صفوف تحت العناوين'; draw(); return; } p.headers = p.headers.map((x) => x.replace(/\s*\*$/, '')); st2.name = name; st2.parsed = p; st2.map = X.autoMap(p.headers, F()); st2.err = ''; st2.step = 2; draw(); };
    const readExcel = (fl) => { st2.err = ''; loadXLSX().then((XL) => fl.arrayBuffer().then((buf) => { const wb = XL.read(buf, { type: 'array' }); st2.wb = wb; st2.sheets = wb.SheetNames.filter((n) => n !== 'تعليمات'); const name = st2.sheets.find((n) => X.norm(n) === X.norm(g.label.slice(0, 31))) || st2.sheets[0];
      if (st2.sheets.length > 1) { st2.pickName = name; st2.fileName = fl.name; draw(); return; } load(XL.utils.sheet_to_csv(wb.Sheets[name], { FS: '\t' }), fl.name); })).catch(() => { st2.err = 'معرفناش نقرا ملف Excel ده — احفظه CSV، أو حدّد الخلايا في الشيت وانسخها والصقها تحت'; draw(); }); };
    const pickFile = (fl) => { if (!fl) return; if (fl.size > 10 * 1024 * 1024) { st2.err = 'الملف أكبر من 10 ميجا'; draw(); return; } if (/\.xlsx?$/i.test(fl.name)) { readExcel(fl); return; } const rd = new FileReader(); rd.onload = () => load(String(rd.result), fl.name); rd.readAsText(fl, 'utf-8'); };
    const tagOf = (r) => (r.status === 'error' ? ['error', 'فيه خطأ'] : r.status === 'exists' ? ['neutral', 'موجود — هيتخطّى'] : r.status === 'same' ? ['neutral', 'مفيش تغيير'] : r.status === 'update' ? ['gold', 'هيتعدّل'] : ['success', 'جديد']);
    const whoOf = (r) => { const id = r.data[X.ID_KEY]; const cur = id && g.byId ? g.byId(id) : null; const nm = r.data.name || r.data.title || (cur && (cur.name || cur.title || cur.oid || cur.product)) || (g.key ? DX().keysOf(g.key).map((k) => r.data[k]).filter(Boolean).join(' · ') : '');
      return h('span', { class: 'dx-who' }, h('b', null, String(nm || '—')), id ? h('small', { class: 't-small help', dir: 'ltr' }, 'ID ' + String(id).slice(0, 12)) : null); };
    const draw = () => {
      const head = h('ol', { class: 'dx-steps' }, steps.map((s, i) => h('li', { class: i + 1 === st2.step ? 'on' : i + 1 < st2.step ? 'done' : '' }, h('span', { class: 'dx-sn' }, i + 1 < st2.step ? '✓' : String(i + 1)), h('span', null, s))));
      let body = null; const foot = [Button({ type: 'text', label: st2.step === 4 ? 'إغلاق' : 'إلغاء', onClick: () => md.close() })];
      if (st2.step === 1) {
        const inp = h('input', { type: 'file', id: 'imp-f2', class: 'sr-file', accept: '.csv,.tsv,.txt,.xlsx,.xls,text/csv', onChange: (e) => pickFile(e.target.files[0]) });
        const drop = h('label', { class: 'dx-drop', for: 'imp-f2', 'data-dx-drop': '' }, Icon('upload'), h('b', null, 'اسحب الملف هنا أو اضغط تختاره'), h('small', { class: 't-small help' }, 'Excel ‎(.xlsx) أو CSV · لحد 10 ميجا'), inp);
        ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); })); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
        drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); pickFile(e.dataTransfer && e.dataTransfer.files[0]); });
        body = [sheetPick(opts, g, (ng) => { md.close(); importWizard(ng, null, opts); }), h('div', { class: 'dx-meta' }, capsOf(g), Button({ type: 'text', size: 'sm', label: 'نزّل القالب', icon: 'download', onClick: () => templateDialog(g, null, opts) })), drop,
          st2.sheets && st2.sheets.length > 1 ? h('div', { class: 'dx-sheetpick' }, U.Select({ id: 'imp-sheet', label: 'التاب في ' + st2.fileName, options: st2.sheets.map((n) => ({ value: n, label: n })), value: st2.pickName, onChange: (v) => { st2.pickName = v; draw(); } }), Button({ size: 'sm', label: 'افتح التاب', onClick: () => load(window.XLSX.utils.sheet_to_csv(st2.wb.Sheets[st2.pickName], { FS: '\t' }), st2.fileName + ' › ' + st2.pickName) })) : null,
          h('details', { class: 'dx-paste' }, h('summary', null, 'أو الصق من Google Sheets'), h('div', { class: 't-small help' }, 'حدّد الخلايا مع العناوين ← Ctrl+C ← الصق هنا:'), h('textarea', { class: 'input', id: 'imp-paste', rows: '5', dir: 'auto', placeholder: 'الصق الخلايا هنا (العناوين في أول صف)' })),
          st2.err ? h('div', { class: 'err-msg', role: 'alert' }, st2.err) : null];
        foot.push(Button({ type: 'primary', label: 'التالي', onClick: () => { const t = (md.el.querySelector('#imp-paste') || {}).value || ''; if (!t.trim()) { st2.err = 'ارفع ملف أو الصق الخلايا'; draw(); return; } load(t, 'لصق من الشيت'); } }));
      } else if (st2.step === 2) {
        const P = st2.parsed; const FF = F(); const used = Object.values(st2.map).filter(Boolean); const noId = g.ids && !g.canAdd && !used.includes(X.ID_KEY);
        body = [h('div', { class: 'dx-meta' }, h('span', { class: 't-small help' }, st2.name + ' · ' + P.rows.length + ' صف · ' + P.headers.length + ' عمود — السيستم ربط اللي يقدر عليه، راجع الباقي')),
          h('div', { class: 'scroll-x' }, h('table', { class: 'vlo-table dt-table dx-map' }, h('thead', null, h('tr', null, h('th', null, 'عمود الملف'), h('th', null, 'مثال'), h('th', null, 'الحقل في السيستم'))),
            h('tbody', null, P.headers.map((hd, i) => h('tr', { class: st2.map[i] ? '' : 'dx-off' }, h('td', null, h('b', null, hd)), h('td', { class: 't-small' }, String(P.rows[0][i] || '').slice(0, 30)), h('td', null, U.Select({ id: 'map-' + i, label: '', options: [{ value: '', label: '— تجاهل العمود —' }].concat(FF.map((x) => ({ value: x.key, label: x.label + (x.required ? ' *' : '') }))), value: st2.map[i] || '', onChange: (v) => { Object.keys(st2.map).forEach((k) => { if (v && st2.map[k] === v) st2.map[k] = ''; }); st2.map[i] = v; draw(); } }))))))),
          noId ? U.InlineNote({ kind: 'warning', children: 'الشيت ده تعديل بس — لازم عمود «ID» من التصدير أو القالب.' }) : g.ids && !used.includes(X.ID_KEY) ? U.InlineNote({ children: 'مفيش عمود ID — كل الصفوف هتتعامل كجديدة.' }) : null];
        foot.push(Button({ label: 'رجوع', onClick: () => { st2.step = 1; draw(); } }), Button({ type: 'primary', label: 'التالي: المراجعة', disabled: noId, onClick: () => { runValidate(); st2.step = 3; st2.show = 'all'; draw(); } }));
      } else if (st2.step === 3) {
        const R0 = st2.res; const cnt = (s) => R0.filter((r) => (Array.isArray(s) ? s.includes(r.status) : r.status === s)).length;
        const sums = [['update', 'هيتعدّل', cnt('update'), 'gold'], ['new', 'جديد', cnt('new'), 'success'], ['skip', 'مفيش تغيير / موجود', cnt(['same', 'exists']), 'neutral'], ['error', 'فيه أخطاء (مش هيدخل)', cnt('error'), 'error']];
        const shown = R0.filter((r) => st2.show === 'all' || (st2.show === 'skip' ? ['same', 'exists'].includes(r.status) : r.status === st2.show)).slice(0, 100);
        body = [h('div', { class: 'dx-sum' }, sums.map(([k, l, v, tone]) => h('button', { type: 'button', class: 'dx-stat ' + tone + (st2.show === k ? ' on' : ''), 'data-dx-show': k, 'aria-pressed': String(st2.show === k), onClick: () => { st2.show = st2.show === k ? 'all' : k; draw(); } }, h('b', null, U.num(String(v))), h('span', { class: 't-small' }, l)))),
          h('div', { class: 'scroll-x' }, h('table', { class: 'vlo-table dt-table dx-rev' }, h('thead', null, h('tr', null, h('th', null, 'صف'), h('th', null, 'الحالة'), h('th', null, 'السجل'), h('th', null, 'التغيير'))),
            h('tbody', null, shown.map((r) => { const t = tagOf(r); return h('tr', { class: r.status === 'error' ? 'dx-err' : '' }, h('td', null, U.num(String(r.row))), h('td', null, K.Tag(t[0], t[1])), h('td', null, whoOf(r)),
              h('td', null, r.errors.length ? h('div', { class: 'dx-errs' }, r.errors.map((e) => h('div', null, e)), r.suggest ? Object.keys(r.suggest).map((k) => Button({ type: 'text', size: 'sm', label: 'صحّحها لـ «' + r.suggest[k] + '»', onClick: () => { const ci = Object.keys(st2.map).find((c) => st2.map[c] === k); st2.parsed.rows[r.row - 1][ci] = r.suggest[k]; runValidate(); draw(); } })) : null)
                : r.changes && r.changes.length ? h('div', { class: 'dx-chg' }, r.changes.map((c) => h('div', { class: 'dx-chg-row' }, h('span', { class: 't-small help' }, c.label), h('s', { class: 'dx-from' }, String(c.from)), h('span', { class: 'dx-arrow', 'aria-hidden': 'true' }, '←'), h('b', { class: 'dx-to' }, String(c.to)))))
                : r.status === 'new' ? h('span', { class: 't-small' }, Object.keys(r.data).filter((k) => k !== X.ID_KEY).length + ' خانة') : h('span', { class: 't-small help' }, r.note || '—'))); })))),
          R0.length > 100 && shown.length === 100 ? h('div', { class: 't-small help' }, 'معروض أول 100 صف') : null,
          U.InlineNote({ children: 'اللي ليه نسخة على الموقع (بيانات متجر المبتكر، البنك، النسبة) بيتبعت للموقع مع الحفظ — زي التعديل من الصفحة نفسها.' })];
        const go = cnt('update') + cnt('new');
        foot.push(Button({ label: 'رجوع', onClick: () => { st2.step = 2; draw(); } }), Button({ type: 'primary', label: st2.busy ? 'بيتحفظ…' : 'طبّق ' + go + ' تغيير', disabled: !go || st2.busy, attrs: { 'data-imp-go': '' }, onClick: async () => {
          st2.busy = true; draw(); const okRows = R0.filter((r) => r.status === 'update' || r.status === 'new'); let out;
          try { out = await g.apply(okRows); } catch (e) { st2.busy = false; st2.err = 'حصل خطأ أثناء الحفظ — جرّب تاني'; draw(); return; }
          const res = (out && out.results) || []; const okSet = new Set(res.filter((x) => x.ok).map((x) => x.row)); const failed = res.filter((x) => !x.ok);
          const rec = { at: K.TODAY + ' ' + (K.NOW_MIN != null ? K.hm(K.NOW_MIN) : ''), label: g.label, updated: okRows.filter((r) => r.status === 'update' && okSet.has(r.row)).length, created: okRows.filter((r) => r.status === 'new' && okSet.has(r.row)).length, failed: failed.length, by: (K.member(K.ME) || {}).name || '' };
          XS.imports.push(rec); st2.applied = Object.assign({ fails: failed, skipped: cnt(['same', 'exists']), errors: cnt('error') }, rec); st2.busy = false; st2.step = 4;
          LOGV('settings.import', g.id + ' · ' + rec.updated + ' اتعدّل · ' + rec.created + ' جديد · ' + rec.failed + ' اترفض'); draw(); R(); document.dispatchEvent(new Event('ib:notify')); } }));
      } else {
        const a = st2.applied;
        body = [h('div', { class: 'dx-sum' }, [['اتعدّل', a.updated, 'gold'], ['اتضاف', a.created, 'success'], ['اترفض', a.failed, 'error'], ['اتخطّى', a.skipped + a.errors, 'neutral']].map(([l, v, tone]) => h('div', { class: 'dx-stat ' + tone }, h('b', null, U.num(String(v))), h('span', { class: 't-small' }, l)))),
          a.fails.length ? h('div', null, h('b', { class: 't-label' }, 'الصفوف اللي اترفضت'), U.Table({ cls: 'mini-table', headers: ['صف', 'السبب'], rows: a.fails.map((x) => [U.num(String(x.row)), x.reason || 'اترفض']) })) : U.InlineNote({ kind: 'success', children: 'كل الصفوف اتحفظت.' })];
      }
      md.setBody(head, ...[].concat(body).filter(Boolean)); md.setFooter(...foot.filter(Boolean));
    };
    draw();
  }
  // decision 6 (0117): «منطقة الخطر» — wipe the chosen sections (before moving from the staging site to the live one): the admin only,
  // a dry run first (the rows of each table and what goes with them), then the phrase. The team, roles, settings and lists stay.
  // 2026-11-18-data-real.md decisions 4 and 5 (0133): one phrase for every wipe, and «امسح كل حاجة» on top — the phrase typed, «احذف» → a
  // popup with every section and its rows → «ابدأ الحذف» → section by section with a progress bar; the popup can't close while it runs.
  const WIPE_PHRASE = 'حذف الداتا من السيستم بشكل نهائي';
  const WIPE = [['orders', 'الأوردرات', 'الأوردرات والأوردرات الفرعية وسطورها وأحداثها وتقييمات العملاء'], ['vendors', 'المبتكرين', 'المبتكرين والبراندات والنسب والحسابات البنكية وبيانات الدخول'], ['products', 'المنتجات', 'مرآة المنتجات والأقسام والبراندات ودفعات الاستوديو'],
    ['accounts', 'الحسابات', 'المصروفات وحركات المبتكرين والحسابات والتسويات ومرايا Dokan'], ['inventory', 'المخزن', 'القطع والحركات والتجميع والجرد (الأماكن بتفضل)'], ['cs', 'خدمة العملاء', 'العملاء والمحادثات والرسايل والشرايح والحملات (القوالب والردود بتفضل)'],
    ['tickets', 'طلبات الفريق', 'الطلبات وأحداثها'], ['marketing', 'التسويق', 'الكامبينات والبوستات وأرقام الإعلانات والاقتراحات وشاتات المساعدين'], ['hr', 'سجلات الموارد البشرية', 'الحضور والوقت الإضافي والطلبات والكشوف والتقييمات (الفريق ومرتباتهم بيفضلوا)'], ['logs', 'السجلات', 'سجل النشاط والتنبيهات وسجلات المزامنة والـ AI']];
  // 0134 (the owner 18 Nov — «التصفير يبقي فيه كل حاجة … حتي الادوار و اعضاء الفريق … و ملفاتهم انما الادوار الثابتة ف هيا زي ما هيا», the
  // settings and links «تفضل زي ما هي»): «امسح كل حاجة» also takes the uploaded files (team-admin files_wipe) and the team — every member but
  // the admin running it and the owner, and the roles the admin added (team_wipe). The section-by-section choice below stays data only.
  const WIPE_MORE = [['files', 'الملفات المرفوعة', 'مرفقات الطلبات والمحادثات، صور الاستوديو والتسويق، مستندات الموظفين، وصور المبتكرين وعقودهم — اللوجو والخطوط وأوراق الشركة بيفضلوا'],
    ['team', 'الفريق والأدوار المضافة', 'كل الأعضاء بحساباتهم وإيميلاتهم وبياناتهم — ما عدا حسابك وحساب الأونر — والأدوار اللي اتضافت (الأدوار الثابتة بتفضل)']];
  // the order of the run: what points at others first, the files and the team after the data, the logs last (so the wipe's own line is what stays in the log)
  const WIPE_ORDER = ['tickets', 'cs', 'marketing', 'inventory', 'accounts', 'orders', 'products', 'vendors', 'hr', 'files', 'team', 'logs'];
  const WIPE_DATA = WIPE_ORDER.filter((k) => k !== 'files' && k !== 'team');
  const wipeRow = (k) => WIPE.concat(WIPE_MORE).find((w) => w[0] === k) || [k, k, ''];
  const wipeLabel = (k) => wipeRow(k)[1];
  const KEEP_NOTE = 'بيفضلوا: حسابك إنت وحساب الأونر، الأدوار الثابتة وصلاحياتها، كل الإعدادات والقوائم والربط بالمنصات، والبراند واللوجو والخطوط وأوراق الشركة. لو الموقع لسه مربوط، المزامنة هترجّع أوردراته ومبتكريه ومنتجاته — صفّر الموقع أو غيّر الربط من «الربط بالمنصات» الأول.';
  function wipeAllCard() {
    const input = h('input', { class: 'input', id: 'wipe-all-phrase', dir: 'rtl', autocomplete: 'off', placeholder: WIPE_PHRASE, 'aria-label': 'اكتب: ' + WIPE_PHRASE, 'data-wipe-all-phrase': '' });
    const go = Button({ type: 'danger', icon: 'trash', label: 'احذف', disabled: true, attrs: { 'data-wipe-all': '' }, onClick: () => wipeAll() });
    const same = () => input.value.trim() === WIPE_PHRASE;
    input.addEventListener('input', () => { go.disabled = !same(); input.classList.toggle('ok', same()); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && same()) { e.preventDefault(); wipeAll(); } });
    const cancel = Button({ label: 'إلغاء', attrs: { 'data-wipe-all-cancel': '' }, onClick: () => { input.value = ''; go.disabled = true; input.classList.remove('ok'); } });
    const exp = Button({ type: 'text', icon: 'download', label: 'صدّر البيانات قبل الحذف', attrs: { 'data-wipe-export': '' }, onClick: () => fullExportRun() });
    return h('section', { class: 'sec dz dz-all', 'data-wipe-all-card': '' }, h('div', { class: 'dz-head' }, h('span', { class: 'dz-ic' }, Icon('trash')), h('div', null, h('h3', null, 'امسح كل حاجة'), h('p', { class: 't-small' }, 'كل بيانات السيستم مرة واحدة — الأوردرات والمبتكرين والمنتجات والحسابات والمخزن وخدمة العملاء والطلبات والتسويق وسجلات الموارد البشرية والسجلات، والملفات المرفوعة، وأعضاء الفريق والأدوار المضافة. نهائي ومالوش تراجع.'))),
      h('div', { class: 'dz-body' }, U.InlineNote({ kind: 'warning', children: KEEP_NOTE }),
        h('label', { class: 'field' }, h('span', { class: 't-label-s' }, 'عشان تأكّد اكتب الجملة دي بالظبط: «' + WIPE_PHRASE + '»'), input),
        h('div', { class: 'acts-inline start dz-acts' }, go, cancel, exp)));
  }
  async function wipeAll() {
    const S0 = SETT(); if (!S0 || !S0.wipe) return; const b0 = K.busy ? K.busy('بنحسب اللي هيتمسح…') : null;
    const dry = await S0.wipe(WIPE_DATA, { dry: true }); const tdry = S0.teamWipe ? await S0.teamWipe() : { ok: false }; if (b0) b0.close();
    if (!dry.ok) return K.toast(dry.message || (dry.reason === 'forbidden' ? 'المسح للأدمن بس — وبالتحقق بخطوتين لو مفعّله' : 'تعذّر الحساب — جرّب تاني'), 'error');
    const tables = dry.tables || []; const rowsOf = (k) => tables.filter((t) => t.section === k && t.kind === 'wipe').reduce((n, t) => n + (Number(t.rows) || 0), 0);
    const total = WIPE_DATA.reduce((n, k) => n + rowsOf(k), 0); const tcount = tables.filter((t) => t.kind === 'wipe').length;
    const T = tdry.ok ? tdry : null;
    const countOf = (k) => (k === 'files' ? (T ? K.n0(T.files) + ' ملف' : '—') : k === 'team' ? (T ? K.n0(T.members) + ' عضو · ' + K.n0(T.roles) + ' دور' : '—') : K.n0(rowsOf(k)) + ' صف');
    let running = false; let done = false;
    const md = U.Modal({ title: 'امسح كل حاجة — راجع قبل ما تبدأ', body: [], canClose: () => !running }); md.el.classList.add('wide', 'dz-modal'); md.el.setAttribute('data-wipe-all-modal', '');
    const list = h('div', { class: 'dz-run' }, WIPE_ORDER.map((k) => h('div', { class: 'dz-row', 'data-wipe-row': k }, h('span', { class: 'dz-st', 'aria-hidden': 'true' }, '•'), h('span', { class: 'dz-name' }, h('b', null, wipeLabel(k)), h('small', { class: 't-small help' }, wipeRow(k)[2])), h('span', { class: 'dz-n' }, countOf(k)))));
    const bar = h('div', { class: 'dz-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'تقدّم المسح' }, h('i', { style: 'width:0%' }));
    const stat = h('div', { class: 't-small dz-stat', 'aria-live': 'polite', 'data-wipe-status': '' });
    const head = U.InlineNote({ kind: 'error', children: 'هيتمسح ' + K.n0(total) + ' صف من ' + K.n0(tcount) + ' جدول' + (T ? '، و' + K.n0(T.files) + ' ملف، و' + K.n0(T.members) + ' عضو و' + K.n0(T.roles) + ' دور مضاف' : '') + ' — نهائي ومالوش تراجع.' });
    const start = Button({ type: 'danger', icon: 'trash', label: 'ابدأ الحذف', attrs: { 'data-wipe-start': '' }, onClick: () => run() });
    const cancel = Button({ type: 'text', label: 'إلغاء', onClick: () => md.close() });
    md.setBody(head, list, U.InlineNote({ kind: 'warning', children: KEEP_NOTE }));
    md.setFooter(cancel, start);
    const row = (k) => md.el.querySelector('[data-wipe-row="' + k + '"]');
    const mark = (k, cls, sym, note) => { const r = row(k); if (!r) return; r.className = 'dz-row ' + cls; r.querySelector('.dz-st').textContent = sym; if (note != null) r.querySelector('.dz-n').textContent = note; };
    const setBar = (n) => { const pct = Math.round((n / WIPE_ORDER.length) * 100); bar.firstChild.style.width = pct + '%'; bar.setAttribute('aria-valuenow', String(pct)); };
    // one step: a data section (data_wipe), the files (files_wipe until none is left), or the team (team_wipe)
    async function wipeStep(k) {
      if (k === 'files') {
        if (!S0.filesWipe) return { ok: false, message: 'مش متاح' }; let removed = 0;
        for (let i = 0; i < 200; i++) { const f = await S0.filesWipe(); if (!f.ok) return f; removed += f.removed; mark(k, 'on', '…', K.n0(removed) + ' ملف'); if (!f.more) break; }
        return { ok: true, rows: 0, note: 'اتمسح ' + K.n0(removed) + ' ملف' };
      }
      if (k === 'team') {
        if (!S0.teamWipe) return { ok: false, message: 'مش متاح' };
        const t = await S0.teamWipe({ confirm: WIPE_PHRASE }); if (!t.ok) return t;
        return { ok: true, rows: 0, note: 'اتمسح ' + K.n0(t.members) + ' عضو و' + K.n0(t.roles) + ' دور' };
      }
      return S0.wipe([k], { confirm: WIPE_PHRASE });
    }
    async function run() {
      running = true; md.el.classList.add('running'); const x = md.el.querySelector('.modal-h-actions'); if (x) x.hidden = true;
      md.setBody(head, bar, stat, list); md.setFooter(h('span', { class: 't-small help' }, 'متقفلش الصفحة لحد ما يخلص…'));
      let queue = WIPE_ORDER.slice(); const out = {}; let n = 0; let gone = 0; let failed = null;
      while (queue.length && !failed) {
        const next = []; let moved = false;
        for (const k of queue) {
          mark(k, 'on', '…'); stat.textContent = 'بنمسح «' + wipeLabel(k) + '» (' + (n + 1) + ' من ' + WIPE_ORDER.length + ')';
          const r = await wipeStep(k);
          if (r.ok) { n++; moved = true; gone += Number(r.rows) || 0; out[k] = r.rows; mark(k, 'ok', '✓', r.note || ('اتمسح ' + K.n0(Number(r.rows) || 0) + ' صف')); setBar(n); }
          else if (r.reason === 'blocked') { mark(k, '', '•'); next.push(k); }
          else { failed = { k, r }; mark(k, 'bad', '!', r.message || 'اترفض'); break; }
        }
        if (failed) break;
        if (!moved && next.length) { failed = { k: next[0], r: { message: 'فيه بيانات تانية مرتبطة بيه لسه' } }; next.forEach((k) => mark(k, 'bad', '!', 'ماتمسحش')); break; }
        queue = next;
      }
      running = false; done = true; md.el.classList.remove('running'); const x2 = md.el.querySelector('.modal-h-actions'); if (x2) x2.hidden = false;
      LOGV('settings.data.wipe.all', n + '/' + WIPE_ORDER.length + ' قسم · ' + gone + ' صف');
      stat.textContent = failed ? 'وقف عند «' + wipeLabel(failed.k) + '» — ' + (failed.r.message || 'اترفض') + '. اتمسح ' + n + ' من ' + WIPE_ORDER.length + ' أقسام.' : 'خلص — اتمسح ' + K.n0(gone) + ' صف من ' + WIPE_ORDER.length + ' أقسام.';
      stat.className = 't-small dz-stat ' + (failed ? 'bad' : 'ok');
      md.setFooter(Button({ type: 'primary', label: 'إغلاق', attrs: { 'data-wipe-close': '' }, onClick: () => { md.close(); st.wipe = {}; location.reload(); } }));
    }
    setTimeout(() => start.focus(), 50);
    return { done: () => done };
  }
  function dangerSec() {
    const pick = (st.wipe = st.wipe || {}); const chosen = WIPE.filter(([k]) => pick[k]).map(([k]) => k);
    const rows = WIPE.map(([k, label, sub]) => h('label', { class: 'dz-item' + (pick[k] ? ' on' : ''), 'data-wipe': k }, h('input', { type: 'checkbox', checked: pick[k] ? '' : false, onChange: (e) => { pick[k] = e.target.checked; R(); } }), h('span', null, h('b', null, label), h('small', { class: 't-small help' }, sub))));
    const all = Button({ type: 'text', size: 'sm', label: chosen.length === WIPE.length ? 'شيل الكل' : 'اختار الكل', onClick: () => { const on = chosen.length !== WIPE.length; WIPE.forEach(([k]) => { pick[k] = on; }); R(); } });
    return [wipeAllCard(), h('section', { class: 'sec dz', 'data-danger-zone': '' }, h('div', { class: 'dz-head' }, h('span', { class: 'dz-ic' }, Icon('alert')), h('div', null, h('h3', null, 'أو امسح أقسام بعينها'), h('p', { class: 't-small' }, 'للنقل من الـ staging للموقع الحقيقي أو لموقع تاني. المسح نهائي ومالوش تراجع — صدّر «النسخة الكاملة» الأول.'))),
      h('div', { class: 'dz-body' }, h('div', { class: 'dz-top' }, h('b', { class: 't-label' }, 'اختار اللي يتمسح'), all), h('div', { class: 'dz-grid' }, rows),
        U.InlineNote({ kind: 'warning', children: KEEP_NOTE }),
        h('div', { class: 'acts-inline start' }, Button({ type: 'danger', label: 'راجع اللي هيتمسح (' + chosen.length + ')', icon: 'alert', disabled: !chosen.length, attrs: { 'data-wipe-go': '' }, onClick: () => wipeReview(chosen) }))))];
  }
  async function wipeReview(sections) {
    const S0 = SETT(); if (!S0 || !S0.wipe) return; const b0 = K.busy ? K.busy('بنحسب اللي هيتمسح…') : null;
    const dry = await S0.wipe(sections, { dry: true }); if (b0) b0.close();
    if (!dry.ok) return K.toast(dry.message || (dry.reason === 'forbidden' ? 'المسح للأدمن بس — وبالتحقق بخطوتين لو مفعّله' : 'تعذّر الحساب — جرّب تاني'), 'error');
    const tables = dry.tables || []; const total = tables.reduce((n, t) => n + (Number(t.rows) || 0), 0); let typed = '';
    const md = U.Modal({ title: 'مسح نهائي — راجع قبل ما تأكّد', body: [] }); md.el.classList.add('wide', 'dz-modal');
    const input = h('input', { class: 'input', id: 'wipe-confirm', dir: 'rtl', placeholder: WIPE_PHRASE, autocomplete: 'off', 'aria-label': 'اكتب: ' + WIPE_PHRASE });
    const go = Button({ type: 'danger', label: 'امسح نهائي', disabled: true, attrs: { 'data-wipe-confirm': '' }, onClick: async () => { go.disabled = true; const b1 = K.busy ? K.busy('بنمسح…') : null; const r = await S0.wipe(sections, { confirm: typed.trim() }); if (b1) b1.close();
      if (!r.ok) { go.disabled = false; return K.toast(r.message || 'تعذّر المسح — جرّب تاني', 'error'); } md.close(); st.wipe = {}; K.toast('اتمسح ' + String(r.rows || 0) + ' صف — الصفحة هتتحمّل من الأول', 'success'); setTimeout(() => location.reload(), 1200); } });
    input.addEventListener('input', () => { typed = input.value; go.disabled = typed.trim() !== WIPE_PHRASE; });
    md.setBody(U.InlineNote({ kind: 'error', children: 'هيتمسح ' + String(total) + ' صف من ' + String(tables.filter((t) => t.kind === 'wipe').length) + ' جدول — نهائي ومالوش تراجع.' }),
      h('div', { class: 'dz-tables' }, U.Table({ cls: 'mini-table', headers: ['القسم', 'الجدول', 'الصفوف'], rows: tables.map((t) => [wipeLabel(t.section), h('code', { dir: 'ltr' }, t.table), U.num(String(t.rows))]) })),
      h('label', { class: 'field' }, h('span', { class: 't-label-s' }, 'عشان تأكّد اكتب: «' + WIPE_PHRASE + '»'), input));
    md.setFooter(Button({ type: 'text', label: 'إلغاء', onClick: () => md.close() }), go); setTimeout(() => input.focus(), 50);
  }

  // ---------- popups ----------
  function invite() { K.form({ title: 'دعوة عضو', values: { role: liveNames().includes('مشاهد') ? 'مشاهد' : liveNames()[1] }, fields: (f, e, set) => [K.field.text('name', 'الاسم', f, e, set, { required: true }), K.field.text('email', 'الإيميل', f, e, set, { required: true, placeholder: 'name@ibtekr.club' }), K.field.select('role', 'الدور', liveNames().filter((r) => r !== 'أدمن').map((r) => ({ value: r, label: r + (roleDesc(r) ? ' — ' + roleDesc(r) : '') })), f, e, set, { required: true, help: 'ابدأ بأقل صلاحية (مشاهد) — تقدر تغيرها بعدين' }), note('الدعوة صالحة 7 أيام — العضو بيعمل كلمة المرور من اللينك.')], validate: (f) => { const e = K.req(f, ['name', 'email', 'role']); if (f.email && O.identifierKind(f.email) !== 'email') e.email = 'اكتب إيميل صحيح'; else if (S.members.some((m) => m.email === f.email)) e.email = 'الإيميل ده موجود بالفعل'; return e; }, submitLabel: 'إرسال الدعوة', submit: (f) => { S.members.push({ id: 'M' + String(S.members.length + 1).padStart(2, '0'), name: f.name, role: f.role, title: f.role, dept: 'العمليات', manager: 'M01', salary: 0, holdback: 0, allow: 0, shift: ['09:00', '17:00'], leave: 21, used: 0, hire: K.TODAY, phone: '', email: f.email, status: 'invited', twofa: false, contract: 'missing', monthMin: 0, otMonth: 0, lastLogin: '—', invitedAt: 'دلوقتي' }); LOGV('settings.invite', f.email + ' · ' + f.role); K.toast('اتبعتت الدعوة لـ ' + f.email, 'success'); R(); } }); }
  function cancelInvite(m) { K.confirm({ title: 'إلغاء الدعوة', text: 'اللينك اللي اتبعت لـ ' + m.email + ' هيبطل.', okType: 'danger', okLabel: 'إلغاء الدعوة', onOk: () => { S.members.splice(S.members.indexOf(m), 1); LOGV('settings.invite.cancel', m.email); R(); } }); }
  function customPerms(m) { const all = C.perms.flatMap(([g, rows]) => rows.map(([n]) => [g, n])); K.form({ title: 'صلاحيات مخصصة — ' + m.name, values: {}, note: U.InlineNote({ children: 'الدور الحالي: ' + m.role + '. التجاوز بيتطبق على العضو ده بس.' }), fields: (f, e, set) => all.map(([g, n], i) => U.Select({ id: 'cp-' + i, label: g + ' › ' + n, options: [{ value: '', label: 'حسب الدور' }, { value: 'allow', label: 'سماح' }, { value: 'deny', label: 'منع' }], value: f['p' + i] || '', onChange: (v) => set('p' + i, v, true) })), submitLabel: 'حفظ', submit: (f) => { m.override = Object.values(f).filter(Boolean).length || null; LOGV('settings.member.override', m.name + ' · ' + (m.override || 0) + ' تجاوز'); K.toast('اتحفظت صلاحيات ' + m.name, 'success'); R(); } }); }
  function customRole() { const NR = window.IbtekrNotifRoles; K.form({ title: 'دور مخصص', values: { base: liveNames().includes('مشاهد') ? 'مشاهد' : liveNames()[1] }, fields: (f, e, set) => [K.field.text('name', 'اسم الدور', f, e, set, { required: true }), K.field.text('desc', 'الوصف', f, e, set, { help: 'بيظهر عند الدعوة' }), K.field.select('base', 'ابدأ من صلاحيات وتنبيهات', liveNames().slice(1), f, e, set, { help: 'بينسخ صلاحيات الدور وتنبيهاته — تقدر تعدّلهم بعدين من الدور نفسه' })], validate: (f) => { const e = K.req(f, ['name']); if (allNames().includes(String(f.name).trim())) e.name = 'الاسم ده موجود'; return e; }, submitLabel: 'إنشاء الدور', submit: (f) => { const bi = allNames().indexOf(f.base); C.custom = (C.custom || []).concat(f.name.trim()); const ni = allNames().length - 1; C.perms.forEach(([, rows]) => rows.forEach((r) => { r[1] = r[1].padEnd(ni, 'N').slice(0, ni) + (r[1][bi] || 'N'); })); if (NR) Object.assign(K.store.alertRoles, NR.matrixCopyCol(K.store.alertRoles, bi, ni)); C.roleInfo = Object.assign(C.roleInfo || {}, { [f.name.trim()]: (f.desc || '').trim() }); LOGV('settings.role.create', f.name); K.toast('اتعمل دور ' + f.name, 'success'); R(); document.dispatchEvent(new Event('ib:notify')); } }); }
  // the send time's one component (Safwat 1 Dec [#13] — docs/superpowers/plans/2026-12-01-dec1-requests.md المرحلة 3 — IBSendTime): a daily
  // summary is a report with a fixed time — «في ميعاد» only, the hour and the minute typed and ص / م picked; the value stays in the
  // form it was always written («9:00 ص»)
  function sendAt(id, label, f) {
    const T = window.IBSendTime; if (!T) return K.field.select('at', label, O.NOTIF_TIMES, f, {}, (k, v) => { f[k] = v; });
    return T.field({ id, label, value: { at: T.fromAr(f.at) || '00:00' }, draft: (f.atDraft = f.atDraft || {}), instant: false, touched: !!f.atErr,
      onChange: (v) => { if (v.at) f.at = T.toAr(v.at); f.atErr = v.error; } });
  }
  // owner 22 Oct: click a role → one popup with its data, permissions, alerts and permanent delete
  const PLV = [{ value: 'F', label: 'مسموح' }, { value: 'P', label: 'عرض بس' }, { value: 'N', label: 'غير مسموح' }];
  // `o.tab` (the developer's chat — 2026-11-29-settings-chat.md): the tab it opens on; the permissions are the level the matrix shows (st.plevel)
  function rolePopup(name, ci, o) {
    const NR = window.IbtekrNotifRoles; const isAdmin = ci === 0; const custom = ci >= ROLES.length; const at = (K.store.roleDigestAt = K.store.roleDigestAt || {});
    const members = () => S.members.filter((m) => m.role === name);
    const pk = (g, n) => g + '›' + n; const tab0 = o && ['info', 'perms', 'alerts'].includes(o.tab) && !(isAdmin && o.tab === 'perms') ? o.tab : 'info';
    const v0 = { tab: tab0, name, desc: roleDesc(name), digest: K.store.roleDigests[name] !== false, at: at[name] || O.NOTIF_DEFAULT_AT, p: {}, a: {} };
    C.perms.forEach(([g, rows]) => rows.forEach(([n, v]) => { v0.p[pk(g, n)] = isAdmin ? 'F' : (v[ci] || 'N'); }));
    if (NR) NR.SOURCES.forEach((src) => { v0.a[src.key] = ((K.store.alertRoles[src.key] || NR.DEFAULTS[src.key])[ci]) || 'N'; });
    // draft perms in the matrix shape so the alert gate follows unsaved permission edits
    const draftPerms = (f) => C.perms.map(([g, rows]) => [g, rows.map(([n, v]) => [n, NR.colSet(v, ci, f.p[pk(g, n)])])]);
    const tabs = (f, set) => K.SubTabs({ label: 'إعدادات الدور', active: f.tab, onChange: (id) => set('tab', id, true), items: [{ id: 'info', label: 'البيانات' }, { id: 'perms', label: 'الصلاحيات' }, { id: 'alerts', label: 'التنبيهات' }] });
    const info = (f, e, set) => [K.field.text('name', 'اسم الدور', f, e, set, { required: true, disabled: isAdmin, help: !isAdmin ? 'بيتغيّر عند كل الأعضاء اللي عندهم الدور، وطلباته ومساعده بيمشوا معاه' : 'اسم «الإدارة» ثابت — تقدر تغيّر الوصف' }), // 0128 decision 9: every team renamed but the admin one
      K.field.area('desc', 'الوصف', f, e, set, { help: 'بيظهر جنب الدور في الدعوة واختيار الدور' }),
      h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'الأعضاء على الدور ده (' + members().length + ')'), members().length ? h('div', { class: 'rp-members' }, members().map((m) => h('span', { class: 'mlink' }, U.Avatar(m.name), h('span', null, h('b', null, m.name), h('small', { class: 't-small help' }, m.status === 'invited' ? 'دعوة معلّقة' : m.status === 'suspended' ? 'موقوف' : 'نشط'))))) : h('div', { class: 't-small help' }, 'مفيش أعضاء على الدور ده لسه'))];
    const lvNow = (PLEVELS.find(([lv]) => lv === st.plevel) || PLEVELS[1])[1]; // the level this matrix is (decision 2 of the owner's batch 2)
    const perms = (f, e, set) => [isAdmin ? U.InlineNote({ children: 'الأدمن عنده كل الصلاحيات ومينفعش تتقفل — عشان محدش يقفل السيستم على نفسه.' }) : note('«عرض بس» = يشوف من غير تعديل. الصلاحيات الحساسة عليها علامة ⚠ وتغييرها بيطلب تأكيد ويتسجل في سجل النشاط.'),
      isAdmin ? null : h('p', { class: 't-small help', 'data-rp-level': st.plevel }, h('b', null, lvNow), ' — المستوى ده في الدور ده بس (المستويات التانية من «الإعدادات › الفريق › الأدوار والصلاحيات»).'),
      h('div', { class: 'rp-list' }, C.perms.map(([g, rows]) => h('div', { class: 'rp-group' }, h('b', { class: 't-label' }, g), rows.map(([n, , sens]) => h('div', { class: 'ma-row' + (sens ? ' sens' : '') }, h('span', null, sens ? Icon('alert', 'sm') : null, n), U.Select({ id: 'rp-p-' + g.replace(/\s/g, '') + '-' + n.replace(/\s/g, ''), label: '', disabled: isAdmin, options: PLV, value: f.p[pk(g, n)], onChange: (v) => { f.p[pk(g, n)] = v; set('tab', 'perms', true); } }))))))];
    const alerts = (f, e, set) => { if (!NR) return []; const dp = draftPerms(f); const groups = [...new Set(NR.SOURCES.map((x) => x.section))]; const rec = NR.SOURCES.filter((x) => NR.canSee(dp, x, ci) && f.a[x.key] === 'R').length;
      return [note('«يستلم» = في الجرس ويتحسب في الرقم ويوصله على القنوات · «يشوف بس» = باهت «للعلم» · «لا» = مايظهرش. التنبيه اللي بياناته مقفولة في الصلاحيات بيبان «مالوش صلاحية».'),
        h('div', { class: 'rp-list' }, groups.map((g) => h('div', { class: 'rp-group' }, h('b', { class: 't-label' }, g), NR.SOURCES.filter((x) => x.section === g).map((src) => h('div', { class: 'ma-row' }, h('span', null, src.label), NR.canSee(dp, src, ci) ? U.Select({ id: 'rp-a-' + src.key.replace('.', '-'), label: '', options: [{ value: 'R', label: 'يستلم' }, { value: 'S', label: 'يشوف بس' }].concat(isAdmin ? [] : [{ value: 'N', label: 'لا' }]), value: isAdmin && f.a[src.key] === 'N' ? 'S' : f.a[src.key], onChange: (v) => { f.a[src.key] = v; set('tab', 'alerts', true); } }) : h('span', { class: 't-small help' }, '— مالوش صلاحية')))))),
        h('div', { class: 'rd-block' }, K.Switch({ id: 'rp-dg', label: 'الملخص اليومي للدور', help: 'بيجمع الـ ' + rec + ' تنبيهات اللي الدور بيستلمها في رسالة واحدة', checked: f.digest, onChange: (v) => set('digest', v, true) }), f.digest ? sendAt('rp-at', 'ساعة الإرسال', f) : null)]; };
    const changedSens = (f) => C.perms.flatMap(([g, rows]) => rows.filter(([n, v, sens]) => sens && (v[ci] || 'N') !== f.p[pk(g, n)]).map(([n]) => n));
    const apply = (f, m) => {
      const nm = String(f.name).trim(); let changes = 0;
      if (!isAdmin && nm !== name) { if (custom) C.custom[C.custom.indexOf(name)] = nm; else ROLES = ROLES.map((x) => (x === name ? nm : x)); /* 0128: a ready team renamed too */ S.members.forEach((x) => { if (x.role === name) x.role = nm; }); if (name in K.store.roleDigests) { K.store.roleDigests[nm] = K.store.roleDigests[name]; delete K.store.roleDigests[name]; } delete at[name]; if (C.roleInfo) delete C.roleInfo[name]; changes++; }
      C.roleInfo = Object.assign(C.roleInfo || {}, { [nm]: String(f.desc || '').trim() });
      if (!isAdmin) C.perms.forEach(([g, rows]) => rows.forEach((r) => { const c = f.p[pk(g, r[0])]; if ((r[1][ci] || 'N') !== c) { r[1] = NR.colSet(r[1], ci, c); changes++; } }));
      if (NR) NR.SOURCES.forEach((src) => { const cur = (K.store.alertRoles[src.key] || NR.DEFAULTS[src.key]); if ((cur[ci] || 'N') !== f.a[src.key]) { K.store.alertRoles[src.key] = NR.colSet(cur, ci, f.a[src.key]); changes++; } });
      K.store.roleDigests[nm] = !!f.digest; at[nm] = f.at;
      LOGV('settings.role.update', nm + ': ' + changes + ' تغيير'); K.toast('اتحفظت إعدادات دور ' + nm, 'success'); m.close(); R(); document.dispatchEvent(new Event('ib:notify'));
    };
    K.form({ title: 'إعدادات الدور — ' + name, wide: true, values: v0,
      note: (f) => h('div', { class: 'rp-head' }, K.Tag(isAdmin ? 'brand' : custom ? 'gold' : 'info', isAdmin ? 'دور النظام' : custom ? 'دور مخصص' : 'دور جاهز'), h('span', { class: 't-small help' }, members().length + ' أعضاء · ' + Object.values(f.p).filter((c) => c === 'F').length + ' صلاحية كاملة')),
      fields: (f, e, set) => [tabs(f, set)].concat(f.tab === 'info' ? info(f, e, set) : f.tab === 'perms' ? perms(f, e, set) : alerts(f, e, set)),
      extraFooter: isAdmin ? null : (f, m) => h('span', { class: 'rp-del' }, Button({ type: 'danger', label: 'حذف الدور', onClick: () => deleteRole(name, ci, m) })),
      validate: (f) => { const e = K.req(f, ['name']); const nm = String(f.name || '').trim(); if (!isAdmin && nm !== name && allNames().includes(nm)) e.name = 'الاسم ده موجود'; if (Object.keys(e).length) f.tab = 'info';
        else if (f.digest && f.atErr) { e.at = f.atErr; f.tab = 'alerts'; } // the summary's time typed wrong: the line under it says the right form
        return e; },
      submitLabel: 'حفظ', submit: (f, m) => { const sens = changedSens(f); if (sens.length && !isAdmin) { K.confirm({ title: 'تغيير صلاحية حساسة', text: '«' + sens.join('، ') + '» لدور «' + name + '». التغيير هيتسجل في سجل النشاط ويتبعت تنبيه للأدمن.', okLabel: 'تأكيد التغيير', onOk: () => apply(f, m) }); return false; } apply(f, m); return false; } });
  }
  function deleteRole(name, ci, parent) {
    const NR = window.IbtekrNotifRoles; const custom = ci >= ROLES.length; const mem = S.members.filter((m) => m.role === name); const others = liveNames().filter((r) => r !== name);
    const def = others.includes('مشاهد') ? 'مشاهد' : others[1] || others[0]; const v0 = { mode: 'all', to: def, ok: false }; mem.forEach((m) => { v0['to-' + m.id] = ''; });
    K.form({ title: 'حذف دور «' + name + '»', values: v0, submitType: 'danger', submitLabel: 'حذف نهائي', wide: mem.length ? true : false,
      note: U.InlineNote({ kind: 'warning', children: 'الحذف نهائي ومينفعش يترجع: الدور هيختفي من مصفوفة الصلاحيات والتنبيهات والدعوات والملخص اليومي.' + (mem.length ? ' عليه ' + mem.length + ' أعضاء — اختار يروحوا فين قبل الحذف.' : '') }),
      fields: (f, e, set) => [mem.length ? K.Radios({ label: 'الأعضاء على الدور ده (' + mem.length + ') يروحوا فين؟', name: 'mode', value: f.mode, onChange: (v) => set('mode', v, true), options: [{ value: 'all', label: 'انقل الكل لدور واحد' }, { value: 'each', label: 'اختار دور لكل عضو' }] }) : null,
        mem.length && f.mode === 'all' ? h('div', { class: 'rp-move' }, K.field.select('to', 'الدور الجديد للكل', others, f, e, set, { required: true }), h('div', { class: 'rp-members' }, mem.map((m) => h('span', { class: 'mlink' }, U.Avatar(m.name), h('span', null, h('b', null, m.name), h('small', { class: 't-small help' }, m.role + ' ← ' + (f.to || '—'))))))) : null,
        mem.length && f.mode === 'each' ? h('div', { class: 'ma-list rp-each' }, mem.map((m) => h('div', { class: 'ma-row' }, h('span', { class: 'mlink' }, U.Avatar(m.name), h('span', null, h('b', null, m.name), h('small', { class: 't-small help', dir: 'ltr' }, m.email))), U.Select({ id: 'to-' + m.id, label: '', placeholder: 'اختار الدور', options: others.map((r) => ({ value: r, label: r })), value: f['to-' + m.id], error: e['to-' + m.id], onChange: (v) => set('to-' + m.id, v, true) })))) : null,
        h('div', { class: 'field' + (e.ok ? ' has-err' : '') }, K.Checkbox({ label: 'فاهم إن حذف الدور نهائي', checked: f.ok, onChange: (v) => set('ok', v, true) }), e.ok ? h('div', { class: 'err-msg t-small', role: 'alert' }, e.ok) : null)],
      validate: (f) => { const e = {}; if (mem.length && f.mode === 'all' && !f.to) e.to = 'اختار الدور'; if (mem.length && f.mode === 'each') mem.forEach((m) => { if (!f['to-' + m.id]) e['to-' + m.id] = 'اختار دور لـ ' + m.name; }); if (!f.ok) e.ok = 'علّم على التأكيد عشان تحذف'; return e; },
      submit: (f) => {
        const dest = (m) => (f.mode === 'each' ? f['to-' + m.id] : f.to); mem.forEach((m) => { m.role = dest(m); }); const at = K.store.roleDigestAt || {};
        if (custom) { const P = NR.permsDropCol(C.perms, ci); C.perms.splice(0, C.perms.length, ...P); const A = NR.matrixDropCol(K.store.alertRoles, ci); Object.keys(K.store.alertRoles).forEach((k) => delete K.store.alertRoles[k]); Object.assign(K.store.alertRoles, A); C.custom.splice(C.custom.indexOf(name), 1); }
        else C.removed = (C.removed || []).concat(name);
        delete K.store.roleDigests[name]; delete at[name]; if (C.roleInfo) delete C.roleInfo[name];
        const moved = mem.map((m) => m.name + ' ← ' + m.role).join('، '); LOGV('settings.role.delete', name + (mem.length ? ' — ' + moved : '')); K.toast('اتحذف دور ' + name + (mem.length ? ' — ' + (f.mode === 'all' ? 'الأعضاء اتنقلوا لـ ' + f.to : 'كل عضو اتنقل لدوره الجديد') : ''), 'success');
        if (parent) parent.close(); R(); document.dispatchEvent(new Event('ib:notify'));
      } });
  }
  function suspend(m) { if (m.status === 'suspended') { m.status = 'active'; LOGV('settings.member.reactivate', m.name); K.toast('اتفعّل ' + m.name); return R(); } K.form({ title: 'إيقاف عضو — ' + m.name, values: {}, note: U.InlineNote({ kind: 'warning', children: 'الإيقاف بيقفل الدخول فورًا ويعمل خروج من كل الأجهزة. سجل نشاطه بيفضل. الحذف النهائي ممكن بعد 30 يوم.' }), fields: (f, e, set) => [K.field.area('reason', 'السبب', f, e, set, { required: true })], validate: (f) => K.req(f, ['reason']), submitType: 'danger', submitLabel: 'إيقاف', submit: (f) => { m.status = 'suspended'; m.lastLogin = 'موقوف'; LOGV('settings.member.suspend', m.name + ' — ' + f.reason); K.toast('اتوقف ' + m.name); R(); } }); }
  // ربط أداة مش في القايمة (owner 28 Oct) — بتتضاف لنفس التاب
  function addIntegration(kind) {
    const LABEL = { site: 'منصة أو خدمة', social: 'حساب تواصل', ads: 'حساب إعلانات', ai: 'أداة ذكاء اصطناعي' };
    K.form({ title: 'ربط ' + (LABEL[kind] || 'أداة') + ' جديدة', values: { name: '', conn: 'API', key: '', desc: '' },
      note: U.InlineNote({ children: 'المفتاح بيتحفظ مشفّر ومابيظهرش تاني — تقدر تستبدله في أي وقت من كارت الأداة.' }),
      fields: (f, e, set) => [K.field.text('name', 'اسم الأداة', f, e, set, { required: true, maxlength: 60, placeholder: 'مثلاً: Runway' }),
        K.Radios({ label: 'طريقة الربط', name: 'integ-conn', value: f.conn, required: true,
          options: [{ value: 'API', label: 'API Key', hint: 'مفتاح من حساب الأداة' }, { value: 'MCP', label: 'MCP', hint: 'سيرفر MCP — الأداة بتشتغل جوه السيستم' }, { value: 'OAuth', label: 'OAuth', hint: 'تسجيل دخول بحساب الأداة' }],
          onChange: (v) => set('conn', v, true) }),
        K.field.text('key', f.conn === 'MCP' ? 'لينك سيرفر MCP' : f.conn === 'OAuth' ? 'الحساب' : 'مفتاح API', f, e, set, { required: true }),
        U.Textarea({ id: 'integ-desc', label: 'بتستعمله في إيه؟', value: f.desc, rows: 2, placeholder: 'اختياري — يظهر تحت اسم الأداة', onInput: (v) => set('desc', v) })],
      validate: (f) => K.req(f, ['name', 'key']),
      submitLabel: 'ربط واختبار', submit: (f) => {
        C.integrations.push({ kind, conn: f.conn, id: 'x-' + Date.now().toString(36), name: f.name.trim(), short: f.name.trim(), letter: f.name.trim().charAt(0).toUpperCase(), status: 'متصل', desc: f.desc || '—', last: 'اتربطت دلوقتي', dir: 'الاتجاه: إرسال طلب + استلام الناتج' });
        LOGV('settings.integration.add', f.name + ' · ' + f.conn); K.toast('اتربطت ' + f.name, 'success'); R(); } });
  }
  function connect(p) { K.form({ title: 'ربط ' + p.name, values: {}, fields: (f, e, set) => [K.field.text('key', 'مفتاح API / التوكن', f, e, set, { required: true })], validate: (f) => K.req(f, ['key']), submitLabel: 'ربط واختبار', submit: () => { p.status = 'متصل'; p.last = 'آخر مزامنة: دلوقتي'; LOGV('settings.integration.connect', p.name); K.toast('اتربط ' + p.name, 'success'); R(); } }); }
  function wooWizard() {
    let step = 1; const f = { url: 'https://ibtekr.club', key: '', secret: '', direction: 'ثنائي الاتجاه', conflict: 'آخر تعديل يكسب' }; let err = {};
    const md = U.Modal({ title: 'ربط WooCommerce', body: [] });
    const draw = () => { const steps = ['الموقع', 'المفاتيح', 'الاتجاه', 'مراجعة'];
      md.setBody(h('ol', { class: 'steps' }, steps.map((s, i) => h('li', { class: i + 1 === step ? 'on' : i + 1 < step ? 'done' : '' }, s))),
        step === 1 ? U.TextInput({ id: 'w-url2', label: 'رابط المتجر', value: f.url, error: err.url, onInput: (v) => { f.url = v; } }) : null,
        step === 2 ? [U.TextInput({ id: 'w-key2', label: 'Consumer key', value: f.key, error: err.key, placeholder: 'ck_…', onInput: (v) => { f.key = v; } }), U.TextInput({ id: 'w-sec2', label: 'Consumer secret', value: f.secret, error: err.secret, placeholder: 'cs_…', onInput: (v) => { f.secret = v; } }), note('من WooCommerce › الإعدادات › متقدم › REST API — صلاحية قراءة/كتابة.')] : null,
        step === 3 ? [U.Select({ id: 'w-dir2', label: 'اتجاه المزامنة', options: ['ثنائي الاتجاه', 'من WooCommerce فقط', 'من السيستم فقط'].map((x) => ({ value: x, label: x })), value: f.direction, onChange: (v) => { f.direction = v; draw(); } }), U.Select({ id: 'w-con2', label: 'عند التعارض', options: ['آخر تعديل يكسب', 'السيستم دايمًا يكسب', 'المنصة دايمًا تكسب', 'إيقاف وطلب مراجعة يدوية'].map((x) => ({ value: x, label: x })), value: f.conflict, onChange: (v) => { f.conflict = v; draw(); } })] : null,
        step === 4 ? [K.Kv([['الموقع', f.url], ['المفتاح', f.key.slice(0, 6) + '…'], ['الاتجاه', f.direction], ['التعارض', f.conflict]]), U.InlineNote({ kind: 'success', children: 'الاتصال اتجرب ونجح · 120ms — الأوردرات والمنتجات جاهزة للمزامنة.' })] : null);
      md.setFooter(step > 1 ? Button({ label: 'رجوع', onClick: () => { step--; err = {}; draw(); } }) : Button({ label: 'إلغاء', onClick: () => md.close() }), Button({ type: 'primary', label: step === 4 ? 'ربط وابدأ المزامنة' : 'التالي', onClick: () => {
        err = {}; if (step === 1 && !/^https:\/\/.+\..+/.test(f.url)) err.url = 'اكتب الرابط كامل بـ https://'; if (step === 2) { if (!/^ck_/.test(f.key)) err.key = 'المفتاح بيبدأ بـ ck_'; if (!/^cs_/.test(f.secret)) err.secret = 'السر بيبدأ بـ cs_'; }
        if (Object.keys(err).length) return draw(); if (step < 4) { step++; return draw(); } const p = C.integrations[0]; p.status = 'متصل'; p.last = 'آخر مزامنة: دلوقتي'; LOGV('settings.integration.connect', 'WooCommerce'); md.close(); K.toast('اتربط WooCommerce', 'success'); R(); } })); };
    draw();
  }
  function disconnect(p) { K.form({ title: 'فصل ' + p.name, values: {}, note: U.InlineNote({ kind: 'warning', children: 'الفصل بيوقف المزامنة فورًا ويحتفظ بكل البيانات المستوردة. إعادة الربط بتعيد المزامنة من آخر نقطة.' }), fields: (f, e, set) => [K.field.text('confirm', 'اكتب «فصل» للتأكيد', f, e, set, { required: true })], validate: (f) => (String(f.confirm || '').trim() === 'فصل' ? {} : { confirm: 'اكتب «فصل» بالظبط' }), submitType: 'danger', submitLabel: 'فصل المنصة', submit: () => { p.status = 'غير متصل'; p.last = 'اتفصل دلوقتي'; st.integ = null; LOGV('settings.integration.disconnect', p.name); K.toast('اتفصل ' + p.name); R(); } }); }
  function delayRule(r) { K.form({ title: r ? 'تعديل قاعدة ' + r[0] : 'قاعدة تأخير خاصة', values: { maker: r ? r[0] : '', lead: r ? r[1].replace(' يوم', '') : '12 – 15', risk: r ? r[2].replace('يوم ', '') : '9', late: r ? r[3].replace('يوم ', '') : '11' }, fields: (f, e, set) => [K.field.select('maker', 'المبتكر', ['Lusso Furniture', 'Antikiano', 'Art Craft', 'rufaida_store', 'HANDS_Crafts', 'zaan', 'W&R'], f, e, set, { required: true }), K.field.text('lead', 'مدة التصنيع', f, e, set, { required: true, suffix: 'يوم' }), K.two(K.field.text('risk', 'قابل للتأخير من يوم', f, e, set, { required: true, inputmode: 'numeric' }), K.field.text('late', 'متأخر بعد يوم', f, e, set, { required: true, inputmode: 'numeric' }))], validate: (f) => { const e = K.req(f, ['maker', 'lead', 'risk', 'late']); if (!e.late && Number(f.late) <= Number(f.risk)) e.late = 'لازم أكبر من «قابل للتأخير»'; return e; }, submitLabel: 'حفظ القاعدة', submit: (f) => { const nr = [f.maker, f.lead + ' يوم', 'يوم ' + f.risk, 'يوم ' + f.late, 'مدخل يدويًا', r ? r[5] : '—']; if (r) r.splice(0, 6, ...nr); else C.makerRules.push(nr); LOGV('settings.makers.rule', f.maker); K.toast('اتحفظت قاعدة ' + f.maker, 'success'); R(); } }); }
  function deactivateMaker() { K.form({ title: 'إيقاف تنشيط مبتكر', values: { effect: C.makers.siteEffect }, fields: (f, e, set) => [K.field.select('maker', 'المبتكر', ['Antikiano', 'Art Craft', 'rufaida_store', 'HANDS_Crafts', 'zaan', 'W&R'], f, e, set, { required: true }), K.field.select('reason', 'السبب', C.otherLists.stop, f, e, set, { required: true }), f.reason === 'أخرى' ? K.field.area('other', 'اكتب السبب', f, e, set, { required: true }) : null, K.field.select('effect', 'أثر الإيقاف على الموقع', ['إخفاء منتجاته + منع أوردرات جديدة', 'منع أوردرات جديدة فقط', 'لا شيء (داخلي)'], f, e, set)], validate: (f) => { const e = K.req(f, ['maker', 'reason']); if (f.reason === 'أخرى' && !String(f.other || '').trim()) e.other = 'اكتب السبب'; return e; }, submitType: 'danger', submitLabel: 'إيقاف التنشيط', submit: (f) => { LOGV('settings.maker.deactivate', f.maker + ' — ' + f.reason); K.toast('اتوقف ' + f.maker); } }); }
  function escalation(idx) {
    const cur = idx == null ? null : C.escalations[idx];
    const T = O.escalationTargets(ROLES, K.team()); const extra = (cur ? cur.to : []).filter((v) => !T.some((t) => t.value === v)).map((v) => ({ value: v, label: v, kind: 'role' }));
    const opts = T.concat(extra); const types = [...new Set(C.notif.flatMap(([, r]) => r.map((x) => x[0])).concat(cur ? [cur.type] : []))];
    K.form({ title: cur ? 'تعديل قاعدة تصعيد' : 'قاعدة تصعيد جديدة', wide: true, values: cur ? { type: cur.type, after: cur.after, to: cur.to.slice(), ch: O.splitChannels(cur.ch) } : { type: '', after: '24 ساعة', to: [], ch: ['داخل السيستم'] },
      validate: (f) => O.validateEscalation(f, C.escalations, cur ? idx : undefined),
      fields: (f, e, set) => {
        const tog = (k, v) => (on) => set(k, on ? f[k].concat(v) : f[k].filter((x) => x !== v), true);
        const group = (id, label, body, help) => h('div', { class: 'field' + (e[id] ? ' has-err' : '') }, h('span', { class: 'flabel', id: id + '-l' }, label, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')), body, e[id] ? h('div', { class: 'err-msg', role: 'alert' }, e[id]) : h('div', { class: 'help' }, help));
        const sec = (title, kinds) => h('div', { class: 'dg-sec' }, h('b', { class: 't-label' }, title), h('div', { class: 'cb-group' }, opts.filter((o) => kinds.includes(o.kind)).map((o) => K.Checkbox({ label: o.label, checked: f.to.includes(o.value), onChange: tog('to', o.value) }))));
        return [K.two(K.field.select('type', 'التنبيه', types, f, e, set, { required: true, placeholder: 'اختار التنبيه' }), K.field.select('after', 'يتصعّد بعد', [...new Set(O.ESC_AFTER.concat(cur ? [cur.after] : []))], f, e, set, { help: 'من غير ما حد ياخد إجراء على التنبيه' })),
          group('to', 'يتصعّد إلى', h('div', { class: 'dg-src', id: 'to', role: 'group', 'aria-labelledby': 'to-l' }, sec('الأدوار', ['manager', 'role']), sec('الأشخاص', ['person'])), f.to.length ? 'هيوصل لـ: ' + f.to.join(' + ') : 'اختار شخص أو دور أو أكتر — الدور = كل أعضائه. المدير المباشر = مدير صاحب التنبيه في الفريق (من ملفه)'),
          group('ch', 'القناة', h('div', { class: 'cb-group', id: 'ch', role: 'group', 'aria-labelledby': 'ch-l' }, O.ESC_CHANNELS.map((c) => K.Checkbox({ label: c, checked: f.ch.includes(c), onChange: tog('ch', c) }))), 'واتساب وإيميل بيروحوا على رقم وإيميل كل شخص في ملفه — وبيتأجلوا لبعد ساعات الهدوء')];
      },
      submitLabel: cur ? 'حفظ' : 'إضافة القاعدة',
      submit: (f) => { const v = { type: f.type, after: f.after, to: f.to.slice(), ch: O.joinChannels(f.ch) }; if (cur) Object.assign(cur, v); else C.escalations.push(Object.assign(v, { on: true })); LOGV(cur ? 'settings.escalation.edit' : 'settings.escalation.add', v.type + ' · ' + v.after + ' ← ' + v.to.join(' + ')); K.toast(cur ? 'اتحفظت القاعدة' : 'اتضافت القاعدة', 'success'); R(); } });
  }
  // owner 22 Oct: pick days of the month (1–28 + آخر يوم)
  const daysGroup = (f, e, set, id = 'days') => h('div', { class: 'field' + (e[id] ? ' has-err' : '') }, h('span', { class: 'flabel', id: id + '-l' }, 'أيام الإرسال من الشهر', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
    h('div', { class: 'cb-group days', id, role: 'group', 'aria-labelledby': id + '-l' }, O.MONTH_DAYS.map((d) => K.Checkbox({ label: d === 'last' ? 'آخر يوم في الشهر' : String(d), checked: (f[id] || []).includes(d), onChange: (v) => set(id, v ? (f[id] || []).concat(d) : (f[id] || []).filter((x) => x !== d), true) }))),
    e[id] ? h('div', { class: 'err-msg', role: 'alert' }, e[id]) : h('div', { class: 'help' }, (f[id] || []).length ? 'بيتبعت ' + O.monthDaysLabel(f[id]) + ' — أيام 29 و30 و31 مش موجودة في كل الشهور، استخدم «آخر يوم في الشهر»' : 'اختار يوم أو أكتر'));
  function editNotif(r0, g0) { const isNew = !r0; const r = r0 || ['', '3 أيام', 'داخل السيستم', '', true, 'مرة واحدة', 'كل 24 ساعة', O.NOTIF_DEFAULT_AT, null, 'الأحد', 'custom']; const named = isNew || r[10] === 'custom'; const names = C.notif.flatMap(([, rr]) => rr.map((x) => x[0])); K.form({ title: isNew ? 'تنبيه جديد' : 'تعديل نوع تنبيه', validate: (f) => Object.assign(named ? O.validateNotifType(f, names, isNew ? undefined : r[0]) : (f.to.length ? {} : { to: 'اختار قسم واحد على الأقل' }), f.re === 'أيام محددة من الشهر' && !f.days.length ? { days: 'اختار يوم واحد على الأقل' } : {}), values: { dur: r[1], ch: r[2], to: O.splitRecipients(r[3]), rc: r[5] || 'مرة واحدة', re: r[6] || 'كل 24 ساعة', at: r[7] || O.NOTIF_DEFAULT_AT, days: (r[8] || [16, 'last']).slice(), wd: r[9] || 'الأحد', name: r[0], grp: g0 || C.notif[0][0] }, note: named ? null : h('b', null, r[0]), fields: (f, e, set) => [named ? K.two(K.field.text('name', 'اسم التنبيه', f, e, set, { required: true, placeholder: 'مثلًا: أوردر مرتجع محتاج فحص' }), K.field.select('grp', 'القسم', C.notif.map(([x]) => x), f, e, set, { help: 'نفس أقسام لوحة الإشعارات' })) : null, K.field.select('dur', 'مدة الظهور', ['1 يوم', '2 يوم', '3 أيام', '7 أيام', '30 يوم', 'حتى الإغلاق', 'حتى الحل', r[1]].filter((v, i, a) => a.indexOf(v) === i), f, e, set), K.two(K.field.select('rc', 'عدد مرات التنبيه', O.NOTIF_COUNTS.slice(), f, e, set), K.field.select('re', 'مرة كل', O.NOTIF_EVERY.slice(), f, e, set, { help: f.re === 'أسبوعيًا' ? 'بيتبعت كل ' + f.wd + ' الساعة ' + f.at : f.re === 'أيام محددة من الشهر' ? 'بيتبعت ' + (f.days.length ? O.monthDaysLabel(f.days) : '…') + ' الساعة ' + f.at : O.isDaily(f.re) ? (f.rc === 'مرة واحدة' ? 'بيتبعت مرة واحدة الساعة ' + f.at : 'بيتبعت كل يوم الساعة ' + f.at + (f.rc === 'لحد ما يتحل' ? ' لحد ما يتحل' : ' — ' + f.rc)) : f.rc === 'مرة واحدة' ? 'بيتبعت مرة واحدة أول ما الحالة تحصل' : 'أول تنبيه فورًا · ' + O.notifSchedule(f.rc, f.re).map((x) => x ? 'بعد ' + x + ' س' : 'فورًا').slice(1, 4).join(' · ') + (f.rc === 'لحد ما يتحل' ? ' … لحد ما يتحل' : '') })), f.re === 'أيام محددة من الشهر' ? daysGroup(f, e, set) : null, f.re === 'أسبوعيًا' ? K.field.select('wd', 'يوم الإرسال', O.WEEKDAYS.slice(), f, e, set, { help: /^التقرير الأسبوعي للمبتكر/.test(r[0]) ? 'المكتملة = الأسبوع اللي خلص قبل يوم الإرسال · المتأخرة وقيد التنفيذ = المفتوح وقت الإرسال' : 'كل أسبوع في اليوم ده' }) : null, O.isDaily(f.re) ? K.field.select('at', 'وقت الإرسال', O.NOTIF_TIMES.slice(), f, e, set, { help: 'افتراضي 12:00 ص (نص الليل). داخل السيستم بيظهر في ميعاده؛ واتساب والإيميل لو الميعاد جوه ساعات الهدوء بيتأجّلوا لآخرها.' }) : null, K.field.select('ch', 'القنوات', ['داخل السيستم', 'داخل السيستم + إيميل', 'داخل السيستم + واتساب', 'داخل السيستم + واتساب + إيميل', 'إيميل', r[2]].filter((v, i, a) => a.indexOf(v) === i), f, e, set), h('div', { class: 'field' + (e.to ? ' has-err' : '') }, h('span', { class: 'flabel', id: 'to-l' }, 'المستلم', h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')), h('div', { class: 'cb-group', role: 'group', 'aria-labelledby': 'to-l', id: 'to' }, [...new Set(O.NOTIF_TEAMS.concat(O.splitRecipients(r[3])))].map((t) => K.Checkbox({ label: t, checked: f.to.includes(t), onChange: (v) => set('to', v ? f.to.concat(t) : f.to.filter((x) => x !== t), true) }))), e.to ? h('div', { class: 'err-msg', role: 'alert' }, e.to) : h('div', { class: 'help' }, f.to.includes(O.VENDOR_RECIPIENT) ? 'المبتكر بيستلم التنبيه على واتساب بس، على رقمه المسجّل في ملفه — والأقسام التانية على «القنوات» المختارة' : 'تقدر تختار أكتر من قسم — التنبيه بيوصل لكل الأقسام المختارة')), K.field.area('tpl', 'قالب الرسالة', f, e, set, { placeholder: 'أوردر {رقم} محتاج متابعة من {المسؤول}' })], submitLabel: isNew ? 'إضافة التنبيه' : 'حفظ', submit: (f) => { if (named) r[0] = f.name.trim(); r[1] = f.dur; r[2] = f.ch; r[3] = O.joinRecipients(f.to); r[5] = f.rc; r[6] = f.re; r[7] = f.at; r[8] = f.days.slice(); r[9] = f.re === 'أسبوعيًا' ? f.wd : r[9]; if (/^التقرير الأسبوعي للمبتكر/.test(r[0]) && f.re === 'أسبوعيًا') K.store.vendorWeekly = { weekday: f.wd, at: f.at }; if (/^كشف حساب المبتكرين/.test(r[0])) Object.assign(K.store.accAlerts, f.re === 'أيام محددة من الشهر' ? { cycle: 'monthDays', days: f.days.slice() } : { cycle: 'biweekly' }); if (named && f.grp !== g0) { if (!isNew) { const old = C.notif.find(([x]) => x === g0)[1]; old.splice(old.indexOf(r), 1); } C.notif.find(([x]) => x === f.grp)[1].push(r); st.nopen[f.grp] = true; } LOGV(isNew ? 'settings.notif.add' : 'settings.notif.edit', f.grp + ' › ' + r[0]); K.toast(isNew ? 'اتضاف التنبيه' : 'اتحفظ', 'success'); R(); } }); }
  function statusForm(kind, i) { const s = i != null ? C.orderStatuses[i] : null; K.form({ title: s ? 'تعديل «' + s[0] + '»' : 'حالة أوردر جديدة', values: { name: s ? s[0] : '', tone: s ? s[1] : 'gold', woo: s ? s[2] : '', type: s ? s[4] : 'مفتوح' }, fields: (f, e, set) => [K.field.text('name', 'الاسم في السيستم', f, e, set, { required: true }), K.field.select('tone', 'لون الحالة', [['success', 'أخضر — تم'], ['brand', 'أخضر غامق'], ['info', 'أزرق'], ['gold', 'ذهبي — جاري'], ['orange', 'برتقالي — تنبيه'], ['error', 'أحمر — مشكلة'], ['neutral', 'رمادي']].map(([v, l]) => ({ value: v, label: l })), f, e, set), K.two(K.field.text('woo', 'مقابل WooCommerce', f, e, set, { required: true, placeholder: 'custom-status' }), K.field.select('type', 'النوع', ['مفتوح', 'مغلق'], f, e, set)), f.name ? h('div', null, 'المعاينة: ', K.Tag(f.tone, f.name)) : null], validate: (f) => { const e = K.req(f, ['name', 'woo']); if (!s && C.orderStatuses.some((x) => x[0] === String(f.name).trim())) e.name = 'موجودة بالفعل'; return e; }, submitLabel: 'حفظ', submit: (f) => { if (s) { s[0] = f.name; s[1] = f.tone; if (s[3] === 'نعم') { s[2] = f.woo; s[4] = f.type; } } else C.orderStatuses.splice(4, 0, [f.name.trim(), f.tone, f.woo, 'نعم', f.type]); LOGV('settings.list.status', f.name); R(); } }); }
  function simpleAdd(title, add) { K.form({ title, values: {}, fields: (f, e, set) => [K.field.text('v', 'الاسم', f, e, set, { required: true })], validate: (f) => K.req(f, ['v']), submitLabel: 'إضافة', submit: (f) => { add(f.v.trim()); LOGV('settings.list.add', f.v); R(); } }); }
  function addAccount(a) { K.form({ title: a ? 'تعديل حساب' : 'إضافة حساب', values: a ? { name: a.name, kind: a.kind, ident: a.ident, link: a.link } : { kind: 'بنك', link: 'يدوي' }, fields: (f, e, set) => [K.field.text('name', 'اسم الحساب', f, e, set, { required: true }), K.two(K.field.select('kind', 'النوع', ['بنك', 'محفظة', 'بوابة دفع', 'شركة شحن', 'نقدي'], f, e, set), K.field.select('link', 'الربط', ['يدوي', 'غير مربوط'], f, e, set)), K.field.text('ident', 'الرقم / المعرّف', f, e, set, { help: 'بنحفظ آخر 4 أرقام بس للحسابات البنكية' })], validate: (f) => K.req(f, ['name']), submitLabel: 'حفظ', submit: (f) => { const ident = f.kind === 'بنك' && /\d{4}$/.test(O.toLatin(f.ident || '')) ? 'EG•••• •••• ' + O.toLatin(f.ident).slice(-4) : f.ident || '—'; if (a) Object.assign(a, { name: f.name, kind: f.kind, link: f.link, ident }); else C.accounts.push({ name: f.name, kind: f.kind, ident, link: f.link, on: true }); LOGV('settings.account', f.name); R(); } }); }
  // phase 12 T4 (decision 4 / 11): «تصدير نسخة كاملة من البيانات» replaces the v6's demo «حذف بيانات الشركة» — one Excel workbook, a sheet per
  // group of «تصدير البيانات» (the safe columns: nothing marked sensitive), from the data the admin's own session reads (RLS applies).
  // Nothing is deleted from here, ever: a stopped member, a trashed product or a cancelled order each has its own page and rule.
  // 2026-11-18-data-real.md decision 4: the full export is also «صدّر البيانات قبل الحذف» in «منطقة الخطر»
  function fullExportRun() {
    const G = DG() ? DG().groups() : [];
    return K.confirm({ title: 'تصدير نسخة كاملة من البيانات؟', text: 'ملف Excel واحد فيه شيت لكل مجموعة (' + G.length + ' مجموعة) من غير البيانات الحساسة (أرقام التليفونات والحسابات البنكية). التصدير بيتسجل في سجل النشاط باسمك.', okLabel: 'صدّر الملف',
      onOk: () => loadXLSX().then((XL) => {
        const X = DX(); const wb = XL.utils.book_new(); const done = [];
        for (const g of G) { let rows = []; try { rows = g.rows(); } catch (e) { continue; } const F = g.fields(); const cols = X.presetCols(F, 'safe'); const lab = cols.map((k) => (F.find((x) => x.key === k) || { label: k }).label);
          const ws = XL.utils.aoa_to_sheet([lab].concat(rows.map((r) => cols.map((k) => (r[k] == null ? '' : r[k]))))); ws['!views'] = [{ RTL: true }]; XL.utils.book_append_sheet(wb, ws, g.label.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ')); done.push(g.id + ':' + rows.length); }
        if (!done.length) { K.toast('مفيش بيانات محمّلة تتصدّر — افتح الصفحات الأول', 'error'); return; }
        XL.writeFile(wb, 'ibtekr-full-' + K.TODAY + '.xlsx'); LOGV('settings.export.full', done.join(' · ')); K.toast('اتنزّل الملف — ' + done.length + ' شيت', 'success');
      }).catch(() => K.toast('معرفناش نجهّز ملف Excel — صدّر المجموعات واحدة واحدة من فوق', 'error')) });
  }
  function fullExportSec() {
    const run = fullExportRun;
    return K.Section('نسخة كاملة من البيانات', [vrow('تصدير كل المجموعات في ملف Excel واحد', 'شيت لكل مجموعة · من غير البيانات الحساسة · من البيانات اللي السيستم محمّلها دلوقتي. مفيش حذف لبيانات الشركة من السيستم — كل سجل ليه قاعدته في صفحته.', Button({ type: 'primary', label: 'تصدير نسخة كاملة', icon: 'download', attrs: { 'data-full-export': '' }, onClick: run }))], null, { th: false }); // owner batch 2 (decision 31): a regular section, its padding
  }


  // ======================= phase 11 (decision 26): the page on IBSettings =======================
  // The v6 block above keeps its shapes (C.*, K.store.*); this part hydrates them from the server rows, persists every change the
  // v6 logs (LOGV → afterLog → the section's row), and redefines the functions that must talk to the server (the team's RPCs, the
  // platform links, the activity log, the sessions, the papers, the logos, the AI providers). Function declarations below replace
  // the v6 ones of the same name (hoisting: the last declaration wins); the v6 helpers they build on were renamed *V6 by the patch.
  const SETT = () => window.IBSettings;
  const ROW_OF = { general: 'general', notifications: 'notif', makers: 'makers', payments: 'payments', activity: 'activity', security: 'security', data: 'data', brand: 'brand', ai: 'ai_rules' };
  const SYSTEM_NAMES = { admin: 'أدمن', ops: 'عمليات', cs: 'خدمة العملاء', accounts: 'حسابات', vendors_followup: 'متابعة المبتكرين', viewer: 'مشاهد' };
  const SYSTEM_ORDER = ['admin', 'ops', 'cs', 'accounts', 'vendors_followup', 'viewer'];
  let ROLE_IDS = SYSTEM_ORDER.slice(); let hydrated = false; let pendingSave = null; let loadingLinks = false;
  const roleIdAt = (ci) => ROLE_IDS[ci] || null; const roleIdOf = (name) => roleIdAt(allNames().indexOf(name));
  const serverRole = (id) => (SETT() ? SETT().roles().find((r) => r.id === id) : null) || null;
  const roleNameOf = (id) => { const r = serverRole(id); return r ? r.name : SYSTEM_NAMES[id] || id; };
  const uidOf = (m) => (m && m.uid) || null; const memberByUid = (uid) => S.members.find((m) => m.uid === uid) || null;
  const isAdminMe = () => { const me = window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null; return !!me && me.role_id === 'admin' && me.status === 'active'; };
  const canView = () => isAdminMe() || (window.IBDirectory && window.IBDirectory.perm && window.IBDirectory.perm('settings.view') !== 'N');
  const fail = (r, what) => K.toast((r && r.message) || ('تعذّر ' + (what || 'الحفظ') + ' — جرّب تاني'), 'error');
  // activity: the v6 logs values in its details — the server copy gets names only (never a key-looking token)
  function LOGV(action, detail) { K.logEvent(action, String(detail == null ? '' : detail).replace(/[A-Za-z0-9_.-]{24,}/g, '…').slice(0, 300)); afterLog(action); }

  // ---------- the roles and the matrix (decision 12) ----------
  // 2 Dec (the ops manager could not change an order's status while the matrix showed ✓): the matrix → the server one write at a time.
  // A click while a write is out marks the matrix dirty and the loop runs again; the server's copy (each write's load fires ib:settings)
  // does not overwrite the matrix until no click waits — before this, two quick clicks raced and the second sent a stale group back.
  let rolesSync = null; let rolesAgain = false;
  function hydrateRoles(force) {
    if (!force && (rolesSync || rolesAgain)) return;
    const roles = SETT().roles(); if (!roles.length) return;
    const sys = SYSTEM_ORDER.map((id) => roles.find((r) => r.id === id) || { id, name: SYSTEM_NAMES[id], hidden: false, permissions: {}, description: '' });
    const custom = roles.filter((r) => !SYSTEM_ORDER.includes(r.id)).sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
    ROLES = sys.map((r) => r.name); ROLE_IDS = sys.map((r) => r.id).concat(custom.map((r) => r.id));
    C.custom = custom.filter((r) => !r.hidden).map((r) => r.name); ROLE_IDS = sys.map((r) => r.id).concat(custom.filter((r) => !r.hidden).map((r) => r.id));
    C.removed = sys.filter((r) => r.hidden).map((r) => r.name);
    C.roleInfo = Object.fromEntries(sys.concat(custom).map((r) => [r.name, r.description || ROLE_DESC[r.name] || '']));
    // owner batch 2 decision 2 (0096): the matrix of each level — manager / employee / viewer (a level with no group = the employee one)
    const all = allNames(); const S0 = SETT(); const grp = (r, level) => (S0.levelPermsOf ? S0.levelPermsOf(r, level) : r.permissions) || {};
    const lvl = (ci, key, level) => { const r = roles.find((x) => x.id === ROLE_IDS[ci]); return !r ? 'N' : r.id === 'admin' ? 'F' : (grp(r, level)[key] || 'N'); };
    C.permsBy = {}; PLEVELS.forEach(([level]) => { C.permsBy[level] = SETT().PERMS.map(([g, list]) => [g, list.map(([label, key, sens]) => [label, all.map((_, ci) => lvl(ci, key, level)).join(''), sens, key])]); });
    C.perms.splice(0, C.perms.length, ...C.permsBy[st.plevel] || C.permsBy.employee);
  }
  // the matrix → the server: every live role whose levels or words differ (the admin never)
  function syncRoles() {
    if (rolesSync) { rolesAgain = true; return rolesSync; }
    rolesSync = (async () => { let touched = false;
      try { do { rolesAgain = false; if (await syncRolesOnce()) touched = true; } while (rolesAgain); }
      finally { rolesSync = null; rolesAgain = false; }
      if (touched) { hydrateRoles(true); if (window.IBPages.current === 'settings') R(); } })();
    return rolesSync;
  }
  async function syncRolesOnce() {
    const S0 = SETT(); if (!S0 || !isAdminMe()) return false;
    const all = allNames(); let touched = false;
    for (let ci = 0; ci < all.length; ci++) {
      const id = roleIdAt(ci); const r = serverRole(id); if (!r || id === 'admin' || (C.removed || []).includes(all[ci])) continue;
      for (const [level] of PLEVELS) { // owner batch 2 decision 2: every level's group
        const mx = (C.permsBy && C.permsBy[level]) || C.perms; const perms = {}; mx.forEach(([, list]) => list.forEach((row) => { if (row[3]) perms[row[3]] = row[1][ci] || 'N'; }));
        const cur = S0.levelPermsOf ? S0.levelPermsOf(r, level) : r.permissions; const changed = S0.PERM_KEYS.some((k) => (perms[k] || 'N') !== ((cur || {})[k] || 'N'));
        if (changed) { const x = S0.setRoleLevelPerms ? await S0.setRoleLevelPerms(id, level, perms) : await S0.setRolePerms(id, perms); if (!x.ok) fail(x, 'حفظ الصلاحيات'); touched = true; }
      }
      const desc = (C.roleInfo || {})[all[ci]]; const nm = all[ci];
      if ((desc != null && desc !== (r.description || '')) || nm !== r.name) { const x = await S0.updateRole(id, { name: id === 'admin' ? null : nm, desc: desc || '' }); if (!x.ok) fail(x, 'حفظ الدور'); touched = true; }
    }
    return touched;
  }
  // 0081 (the owner 12 Nov — «دور أساسي + أدوار إضافية»): beside the main role, the member's extra roles; their permissions add up
  // (the highest wins) and the team requests of every role reach them
  function extraRolesBtn(m) {
    const main = roleIdOf(m.role); if (!uidOf(m) || m.id === 'M01' || main === 'admin') return null;
    const names = Array.isArray(m.extraRoleNames) ? m.extraRoleNames : [];
    // the owner 15 Nov («بدل كتابة اسما الادوار الاضافية يكفي ظهور عددهم … و لما ادوس عليها اقدر اعدل الادوار عن طريق اعادة الاختيار من
    // نفس البوب اب»): the count only (the names in the tooltip); a click opens the same popup to pick again. And the same day («خلي
    // الادوار الاضافية في خانة لوحدها في الجدول لو مش مختار تبان اضافة ادوار اضافية و لما اختار يظهر في الخانة عدد الادوار»): its own
    // column «أدوار إضافية» after «الدور» — «إضافة أدوار إضافية» when none, the count when some; the admins' rows show «—»
    const n = names.length; const count = n === 1 ? 'دور إضافي واحد' : n === 2 ? 'دورين إضافيين' : n + ' أدوار إضافية';
    return Button({ size: 'sm', type: 'text', label: n ? count : 'إضافة أدوار إضافية', attrs: { 'data-extra-roles': m.id, 'data-extra-count': String(n), title: n ? names.join('، ') : false, 'aria-label': 'الأدوار الإضافية — ' + m.name + (n ? ': ' + names.join('، ') : '') }, onClick: () => editExtraRoles(m) });
  }
  function editExtraRoles(m) {
    const main = roleIdOf(m.role); const D = window.IBDirectory; const all = (D && D.roles ? D.roles() : []).filter((r) => !r.hidden && r.id !== 'admin' && r.id !== main).sort((a, b) => (a.sort || 0) - (b.sort || 0));
    K.form({ title: 'الأدوار الإضافية — ' + m.name, values: { roles: (Array.isArray(m.extraRoles) ? m.extraRoles : []).filter((x) => all.some((r) => r.id === x)) },
      note: U.InlineNote({ children: 'الدور الأساسي «' + m.role + '». العضو بياخد صلاحيات كل أدواره (الأعلى فيهم)، وبتوصله طلبات الفريق بتاعة كل دور.' }),
      fields: (f, e, set) => [window.IBKit.MultiPick({ id: 'xr-pick', label: 'الأدوار الإضافية', field: true, options: all.map((r) => [r.id, r.name]), value: f.roles, onChange: (v) => set('roles', v), error: e.roles, help: 'لحد 6 أدوار', placeholder: 'من غير أدوار إضافية' })],
      validate: (f) => (f.roles.length > 6 ? { roles: 'لحد 6 أدوار' } : {}), submitLabel: 'احفظ الأدوار',
      submit: async (f, md) => { const r = await SETT().setMemberRoles(uidOf(m), f.roles); if (!r.ok) return fail(r, 'حفظ الأدوار');
        m.extraRoles = f.roles.slice(); m.extraRoleNames = all.filter((x) => f.roles.includes(x.id)).map((x) => x.name);
        K.logEvent('settings.member.roles', m.name + ': ' + (m.extraRoleNames.join('، ') || '—')); if (md && md.close) md.close(); K.toast('اتحفظت أدوار ' + m.name, 'success'); R(); } });
  }
  function roleSelect(m) {
    return h('div', { class: 'inline-sel role-cell' }, U.Select({ id: 'role-' + m.id, label: '', options: liveNames().map((r) => ({ value: r, label: r })), value: m.role, onChange: async (v) => {
      const id = roleIdOf(v); if (!id || !uidOf(m)) return; const old = m.role; const r = await SETT().setMemberRole(uidOf(m), id);
      if (!r.ok) { fail(r, 'تغيير الدور'); R(); return; } m.role = v; if (Array.isArray(m.extraRoles)) { m.extraRoles = m.extraRoles.filter((x) => x !== id); m.extraRoleNames = (m.extraRoleNames || []).filter((x) => x !== v); }
      K.logEvent('settings.member.role', m.name + ': ' + old + ' ← ' + v); K.toast('دور ' + m.name + ' بقى ' + v); R(); } }));
  }
  // phase 13 decision 15 (the owner: «الحذف من الإعدادات كمان»): for good, through IBHR → team-admin member_delete — a trace anywhere refuses it
  function deleteMember(m) {
    const HR = window.IBHR; if (!HR || !HR.memberDelete || !uidOf(m)) return;
    K.confirm({ title: 'حذف ' + m.name + ' نهائي؟', text: 'الحساب والملف وبياناته في الموارد البشرية هيتمسحوا خالص ومافيش رجوع. بينفع بس لعضو ماعملش أي حاجة في السيستم (ماسجّلش دخول، ماكتبش حاجة، ماعندوش حضور ولا طلبات ولا مستندات) — غير كده السيستم هيرفض وتقدر توقفه بدل ما تمسحه.', okLabel: 'احذف نهائي', okType: 'danger',
      onOk: () => HR.memberDelete(uidOf(m)).then((r) => { if (!r.ok) return fail(r, 'الحذف'); const i = S.members.indexOf(m); if (i >= 0) S.members.splice(i, 1); K.toast('اتحذف ' + m.name + ' نهائي', 'success'); R(); }) });
  }
  function suspend(m) {
    if (!uidOf(m)) return;
    if (m.status === 'suspended') { SETT().setMemberStatus(uidOf(m), 'active', '').then((r) => { if (!r.ok) return fail(r, 'التفعيل'); m.status = 'active'; K.toast('اتفعّل ' + m.name); R(); }); return; }
    K.form({ title: 'إيقاف عضو — ' + m.name, values: { reason: '' }, note: U.InlineNote({ kind: 'warning', children: 'الإيقاف بيقفل الدخول فورًا ويعمل خروج من كل الأجهزة. بياناته وسجله بيفضلوا زي ما هم.' }),
      fields: (f, e, set) => [K.field.area('reason', 'سبب الإيقاف', f, e, set, { required: true, rows: 2, help: 'بيتسجل في سجل النشاط (مش بيظهر للعضو)' })], validate: (f) => K.req(f, ['reason']), submitLabel: 'إيقاف', submitType: 'danger',
      submit: async (f, md) => { const r = await SETT().setMemberStatus(uidOf(m), 'suspended', f.reason); if (!r.ok) return fail(r, 'الإيقاف'); m.status = 'suspended'; md.close(); K.toast('اتوقف ' + m.name); R(); } });
  }
  function invite() { const hr = window.IBPages.all().hr; if (hr && hr.api && hr.api.addMember) { hr.api.addMember(); return; } location.hash = 'hr'; K.toast('إضافة عضو من «الموارد البشرية › الفريق»'); }
  function cancelInvite(m) { K.toast('مفيش دعوات معلّقة — العضو بيتضاف بحساب وباسورد مؤقت من الموارد البشرية'); void m; }
  function customPerms(m) {
    if (!uidOf(m)) return; const cur = (m.customPerms && typeof m.customPerms === 'object') ? m.customPerms : {}; const v0 = {}; SETT().PERM_KEYS.forEach((k) => { v0[k] = cur[k] || 'role'; });
    K.form({ title: 'صلاحيات مخصصة — ' + m.name, wide: true, values: v0, note: U.InlineNote({ children: 'الدور الحالي: ' + m.role + '. التجاوز بيتطبق على العضو ده بس — «حسب الدور» بيشيل التجاوز.' }),
      fields: (f, e, set) => [h('div', { class: 'rp-list' }, SETT().PERMS.map(([g, rows]) => h('div', { class: 'rp-group' }, h('b', { class: 't-label' }, g), rows.map(([n, key, sens]) => h('div', { class: 'ma-row' + (sens ? ' sens' : '') }, h('span', null, sens ? Icon('alert', 'sm') : null, n),
        U.Select({ id: 'cp-' + key.replace('.', '-'), label: '', options: [{ value: 'role', label: 'حسب الدور' }].concat(PLV), value: f[key], onChange: (v) => set(key, v, true) }))))))],
      submitLabel: 'حفظ', submit: async (f, md) => { const o = {}; Object.keys(f).forEach((k) => { if (f[k] && f[k] !== 'role') o[k] = f[k]; }); const r = await SETT().setMemberPerms(uidOf(m), o); if (!r.ok) return fail(r, 'حفظ الصلاحيات'); m.customPerms = o; m.override = Object.keys(o).length || null; md.close(); K.toast('اتحفظت صلاحيات ' + m.name, 'success'); R(); } });
  }
  // `pre` (the developer's chat — 2026-11-29-settings-chat.md): the name, the base and the words filled; `then(name)` once it is made
  function customRole(pre) {
    const p0 = pre || {}; const bases = liveNames().filter((r) => r !== 'أدمن' && roleIdOf(r) !== 'admin'); const base0 = p0.base && bases.includes(p0.base) ? p0.base : liveNames().includes('مشاهد') ? 'مشاهد' : liveNames()[1];
    K.form({ title: 'دور مخصص', values: { name: String(p0.name || '').slice(0, 40), desc: String(p0.desc || '').slice(0, 120), base: base0 },
      fields: (f, e, set) => [K.field.text('name', 'اسم الدور', f, e, set, { required: true }), K.field.text('desc', 'الوصف', f, e, set, { help: 'بيظهر عند الدعوة واختيار الدور' }), K.field.select('base', 'ابدأ من صلاحيات', liveNames().filter((r) => r !== 'أدمن'), f, e, set, { required: true, help: 'نسخة من صلاحيات الدور ده وتنبيهاته — تعدّلها بعدين' })],
      validate: (f) => { const e = K.req(f, ['name', 'base']); if (allNames().includes(String(f.name || '').trim())) e.name = 'الاسم ده موجود'; return e; }, submitLabel: 'إنشاء الدور',
      submit: async (f, md) => { const r = await SETT().createRole({ name: f.name, desc: f.desc, base: roleIdOf(f.base) || 'viewer' }); if (!r.ok) return fail(r, 'إنشاء الدور'); md.close(); hydrateRoles(true); K.logEvent('settings.role.create', f.name); K.toast('اتعمل دور «' + f.name.trim() + '»', 'success'); R();
        if (typeof p0.then === 'function') p0.then(f.name.trim()); } });
  }
  function deleteRole(name, ci, parent) {
    const id = roleIdAt(ci); const mem = S.members.filter((m) => m.role === name); const others = liveNames().filter((r) => r !== name && r !== 'أدمن' && roleIdOf(r) !== 'admin'); // 2026-12-26-dashboard-roles-tiles.md decision 2: never «الإدارة» by its id either
    const v0 = { to: others.includes('مشاهد') ? 'مشاهد' : others[0], ok: false };
    K.form({ title: 'حذف دور «' + name + '»', values: v0, submitType: 'danger', submitLabel: 'حذف نهائي',
      note: U.InlineNote({ kind: 'warning', children: 'الدور هيختفي من مصفوفة الصلاحيات والتنبيهات.' + (mem.length ? ' عليه ' + mem.length + ' أعضاء — هيتنقلوا للدور اللي تختاره.' : '') }),
      fields: (f, e, set) => [mem.length ? K.field.select('to', 'الدور الجديد للأعضاء (' + mem.length + ')', others, f, e, set, { required: true }) : null, h('div', { class: 'field' + (e.ok ? ' has-err' : '') }, K.Checkbox({ label: 'فاهم إن حذف الدور نهائي', checked: f.ok, onChange: (v) => set('ok', v, true) }), e.ok ? h('div', { class: 'err-msg t-small', role: 'alert' }, e.ok) : null)],
      validate: (f) => { const e = {}; if (mem.length && !f.to) e.to = 'اختار الدور'; if (!f.ok) e.ok = 'علّم على التأكيد عشان تحذف'; return e; },
      submit: async (f, md) => { const r = await SETT().deleteRole(id, mem.length ? { '*': roleIdOf(f.to) } : {}); if (!r.ok) return fail(r, 'حذف الدور'); md.close(); if (parent) parent.close(); hydrateRoles(true); if (window.IBDirectory && window.IBDirectory.refresh) window.IBDirectory.refresh().catch(() => {}); K.toast('اتحذف دور ' + name, 'success'); R(); document.dispatchEvent(new Event('ib:notify')); } });
  }

  // ---------- the notifications row (decision 16): the v6 shapes in one row «notif» ----------
  const codeToUid = (o) => { const out = {}; Object.keys(o || {}).forEach((code) => { const m = S.members.find((x) => x.id === code); if (m && m.uid) out[m.uid] = o[code]; }); return out; };
  const uidToCode = (o) => { const out = {}; Object.keys(o || {}).forEach((uid) => { const m = memberByUid(uid); if (m) out[m.id] = o[uid]; }); return out; };
  function notifPayload() {
    return { notif: C.notif, escalations: C.escalations, quiet: C.quiet, alertRoles: K.store.alertRoles, alertLevels: K.store.alertLevels || {}, alertOverrides: codeToUid(K.store.alertOverrides), digests: K.store.digests, roleDigests: K.store.roleDigests, roleDigestAt: K.store.roleDigestAt || {},
      accAlerts: K.store.accAlerts, delivery: K.store.delivery, subsAlert: K.store.subsAlert || null, whatsappTemplate: C.whatsappTemplate || 'ibtekr_alert', channels: channelsOut(), agents: K.store.agentNotes || {} };
  }
  function hydrateNotif(n) {
    if (!n || typeof n !== 'object') return;
    n = O.notifRenamed ? O.notifRenamed(n) : n; // comments decision 13: a row saved with «تذكرة» in its names reads as «طلب»
    if (Array.isArray(n.notif) && n.notif.length) C.notif.splice(0, C.notif.length, ...n.notif);
    if (Array.isArray(n.escalations)) C.escalations = n.escalations;
    if (n.quiet && typeof n.quiet === 'object') Object.assign(C.quiet, n.quiet);
    const fill = (target, src) => { Object.keys(target).forEach((k) => delete target[k]); Object.assign(target, src && typeof src === 'object' ? src : {}); };
    fill(K.store.alertRoles, n.alertRoles); fill(K.store.alertOverrides, uidToCode(n.alertOverrides)); fill(K.store.roleDigests, n.roleDigests);
    K.store.alertLevels = n.alertLevels && typeof n.alertLevels === 'object' ? JSON.parse(JSON.stringify(n.alertLevels)) : {}; // owner batch 2 decision 2
    K.store.roleDigestAt = n.roleDigestAt && typeof n.roleDigestAt === 'object' ? n.roleDigestAt : (K.store.roleDigestAt || {});
    if (Array.isArray(n.digests)) K.store.digests.splice(0, K.store.digests.length, ...n.digests);
    if (n.accAlerts && typeof n.accAlerts === 'object') Object.assign(K.store.accAlerts, n.accAlerts);
    if (n.delivery && typeof n.delivery === 'object') Object.assign(K.store.delivery, n.delivery);
    if (n.subsAlert && typeof n.subsAlert === 'object') K.store.subsAlert = Object.assign(K.store.subsAlert || {}, n.subsAlert);
    if (typeof n.whatsappTemplate === 'string') C.whatsappTemplate = n.whatsappTemplate;
    if (n.channels && typeof n.channels === 'object') C.channelsOut = { email: n.channels.email === true, whatsapp: n.channels.whatsapp === true };
    K.store.agentNotes = n.agents && typeof n.agents === 'object' ? JSON.parse(JSON.stringify(n.agents)) : {}; // 0124
  }
  // the outbound channels as a whole (owner 8 Nov: the system's alerts only — both off until the admin turns one on here)
  const channelsOut = () => (C.channelsOut = C.channelsOut || { email: false, whatsapp: false });
  function quietSec() {
    const q = C.quiet;
    const tpl = U.TextInput({ id: 'q-wa-tpl', label: 'قالب واتساب للتنبيهات', value: C.whatsappTemplate || 'ibtekr_alert', dir: 'ltr', help: 'اسم القالب المعتمد في WhatsApp Manager (متغير نص واحد) — بيتبعت عليه تنبيهات الفريق والمبتكرين من رقم واتساب 1', onInput: (v) => { const t = String(v || '').trim().toLowerCase(); if (/^[a-z0-9_]{1,120}$/.test(t)) C.whatsappTemplate = t; } });
    return K.Section('ساعات الهدوء والملخص اليومي', [K.two(pick(q, 'days', 'q-d', 'أيام الراحة', ['الجمعة', 'الجمعة والسبت', 'لا يوجد']), pick(q, 'hours', 'q-h', 'ساعات الهدوء', ['من 11:00 م إلى 9:00 ص', 'من 10:00 م إلى 8:00 ص'])),
      K.two(pick(q, 'waMax', 'q-w', 'الحد الأقصى لرسائل واتساب لكل عضو في اليوم', ['رسالة في اليوم', 'رسالتان في اليوم', '3 رسايل']), pick(q, 'digest', 'q-dg', 'الملخص اليومي الافتراضي', ['9:30 ص · إيميل', '9:00 ص · إيميل', '8:00 ص · إيميل'])),
      K.two(U.TextInput({ id: 'q-sig', label: 'توقيع الرسايل', value: q.signature || 'فريق إبتكر كلوب', onInput: (v) => { q.signature = String(v || '').slice(0, 80); } }), tpl),
      h('div', { class: 'row cols2', 'data-out-channels': '' }, K.Switch({ id: 'q-ch-email', label: 'إرسال التنبيهات بالإيميل', help: 'مقفول = التنبيهات في الجرس بس · مفتوح = الأنواع اللي عليها «إيميل» بتتبعت عبر Resend', checked: channelsOut().email, onChange: (v) => { channelsOut().email = !!v; LOGV('settings.notif.channels', 'email · ' + (v ? 'مفعّل' : 'مقفول')); } }),
        K.Switch({ id: 'q-ch-wa', label: 'إرسال التنبيهات بواتساب', help: 'مقفول = الجرس بس · مفتوح = الأنواع اللي عليها «واتساب» بتتبعت من واتساب 1 بالقالب المعتمد', checked: channelsOut().whatsapp, onChange: (v) => { channelsOut().whatsapp = !!v; LOGV('settings.notif.channels', 'whatsapp · ' + (v ? 'مفعّل' : 'مقفول')); } })),
      h('div', { class: 'acts-inline start' }, Button({ size: 'sm', label: 'حفظ', onClick: () => { persist('notifications'); } }), Button({ size: 'sm', type: 'text', label: 'شغّل المحرك دلوقتي (تجربة)', attrs: { 'data-notify-dry': '' }, onClick: async () => { const r = await SETT().notifyTick(true); if (!r.ok) return fail(r, 'التشغيل'); K.toast('لو اتشغّل دلوقتي: ' + (r.alerts || 0) + ' تنبيه · ' + (r.digests || 0) + ' ملخص · ' + (r.external || 0) + ' رسالة خارجية'); } }))],
      null, { sub: 'القنوات الخارجية (واتساب / إيميل) بتتأجل في ساعات الهدوء وأيام الراحة — الجرس بيظهر عادي · المحرك بيلف كل 15 دقيقة على السيرفر' });
  }

  // ---------- the sections' rows ----------
  const PAYLOADS = { general: () => Object.assign({}, C.general), notifications: notifPayload, makers: () => Object.assign({}, C.makers), payments: () => ({ payout: C.payout }), activity: () => Object.assign({}, C.actSet),
    security: () => Object.assign({}, C.security), data: () => ({ backup: C.backup }), brand: () => { const b0 = SETT().section('brand') || {}; return { colors: brand.colors, fonts: brand.fonts, logos: b0.logos || {}, loader: b0.loader || null, favicon: b0.favicon || null, menu: b0.menu || null }; } /* the side menu stays (2026-11-29-settings-chat.md decision 18) */, ai: () => (S.aiRules ? JSON.parse(JSON.stringify(S.aiRules)) : null) };
  async function persist(sec) {
    const row = ROW_OF[sec]; const build = PAYLOADS[sec]; if (!row || !build || !SETT() || !isAdminMe()) return;
    const payload = build(); if (!payload) return;
    const r = await SETT().save(row, payload, { merge: false }); if (!r.ok) fail(r, 'الحفظ');
  }
  function persistSoon(sec) { clearTimeout(pendingSave); pendingSave = setTimeout(() => persist(sec), 400); }
  function afterLog(action) {
    if (!hydrated) return;
    if (action.startsWith('settings.role.') || action === 'settings.perm') { syncRoles(); persistSoon('notifications'); return; }
    if (/^settings\.(alert|notif|escalation|digest|delivery)\./.test(action)) { persistSoon('notifications'); return; }
    if (action.startsWith('settings.brand.')) { persistSoon('brand'); return; }
    if (action.startsWith('settings.ai.') || action.startsWith('settings.pattern')) { persistSoon('ai'); return; }
    if (action === 'settings.change' || action === 'settings.toggle' || action === 'settings.save') { if (ROW_OF[st.sec]) persistSoon(st.sec); return; }
    if (action === 'settings.discard') { hydrateAll(); }
  }
  function hydrateAll() {
    const S0 = SETT(); if (!S0) return; const sec = S0.sections();
    if (sec.general) Object.assign(C.general, sec.general); if (sec.makers) { Object.assign(C.makers, sec.makers); C.makers.fake = sec.makers.fake || null; } // the tiers are also saved from the studio's prices step (IBSettings.saveFake): a key that left the row leaves here too
    if (sec.payments && sec.payments.payout) Object.assign(C.payout, sec.payments.payout); if (sec.activity) Object.assign(C.actSet, sec.activity);
    if (sec.security) Object.assign(C.security, sec.security); if (sec.data && sec.data.backup) Object.assign(C.backup, sec.data.backup);
    if (sec.brand) { brand.colors = Object.assign({}, sec.brand.colors || {}); brand.fonts = Object.assign({}, FONT_DEF, sec.brand.fonts || {}); applyBrand(); saveBrand(); }
    if (sec.ai_rules && Object.keys(sec.ai_rules).length) {
      S.aiRules = Object.assign(AI_DEF(), sec.ai_rules);
      if (!Array.isArray(S.aiRules.slots) || S.aiRules.slots.length !== AI_SHOTS.length) S.aiRules.slots = AI_SHOTS_DEF.slice(); // decision 13: the old four → the six
    }
    if (S0.lists) { const L = S0.lists(); C.cancelReasons.splice(0, C.cancelReasons.length, ...L.cancel.map((x) => [x, 'إلغاء', 0, true])); C.otherLists.returns = L.returns.slice(); if (L.stop) C.otherLists.stop = L.stop.slice(); } // phase 12 T3: the v6 arrays mirror the saved lists
    hydrateNotif(sec.notif); hydrateRoles(); hydrated = true;
  }
  document.addEventListener('ib:settings', () => { if (SETT() && SETT().data.loaded) { hydrateAll(); if (window.IBPages.current === 'settings') R(); } });
  document.addEventListener('ib:directory', () => { if (window.IBPages.current === 'settings') R(); });
  function view() {
    if (!canView()) return [K.PageHead('الإعدادات', 'إعدادات الشركة والفريق والربط'), U.InlineNote({ kind: 'warning', children: 'الصفحة دي للأدمن (أو صلاحية «الإعدادات › عرض») بس.' })];
    const S0 = SETT();
    if (S0 && !S0.data.loaded) { S0.ensure().then(() => { hydrateAll(); loadLinks(); loadDocs(); if (window.IBPages.current === 'settings') R(); }); return [K.PageHead('الإعدادات', 'بنحمّل الإعدادات…'), h('div', { class: 'card', style: 'padding:24px;text-align:center' }, h('span', { class: 't-small help' }, 'ثواني…'))]; }
    if (S0 && S0.data.loaded && !hydrated) { hydrateAll(); loadLinks(); loadDocs(); }
    return viewV6();
  }
  function commit() { if (st.sec === 'inventory' && !invValid()) { K.toast('أيام التنبيهات لازم تكون رقم صحيح من 1 لـ 90', 'error'); return false; } // B6
    if (st.sec === 'hr' && !hrValid()) { K.toast(hrDay(st.hr.payDay) == null ? 'يوم الصرف لازم يكون رقم من 1 لـ 31' : evalErr(st.hr.evalRules) || 'ساعات العمل الرسمية لازم تكون من ساعة لـ 16 ساعة ويوم شغل واحد على الأقل', 'error'); return false; } // the HR rebuild + 0087
    const nm = (SECTIONS.find((q) => q[0] === st.sec) || [, 'عام'])[1]; if (st.draft) Object.assign(C.general, st.draft); st.dirty = false; st.draft = null; st.pending.delete(st.sec); st.snap = snapTake(); st.snapSec = st.sec; K.logEvent('settings.save', nm); if (ROW_OF[st.sec]) persist(st.sec); if (st.sec === 'inventory') persistInventory(); if (st.sec === 'hr') persistHr(); K.toast('اتحفظت التغييرات', 'success'); }

  // ---------- the platform links (decisions 9 / 10 / 13): settings-admin + the other pages' links ----------
  const CARD_DESC = { woo: 'الأوردرات والمنتجات والعملاء من الموقع — مفاتيح REST API وباسورد التطبيق للصور', airtable: 'قاعدة البيانات المؤقتة القديمة', wa: 'رقم واتساب العملاء — على Meta (رسمي) أو بالـ QR، والربط والفصل من هنا', messenger: 'رسايل الصفحة وتعليقات البوستات من خدمة العملاء', instagram: 'رسايل الـ Direct وتعليقات البوستات', tiktok: 'مفيش API رسايل عام — غير متصل', ytchannel: 'فيديوهات وتعليقات قناة يوتيوب — الربط أول ما الأكونت يتعمل', snapchat: 'رسايل وستوري سناب شات — الربط أول ما الأكونت يتعمل', x: 'بوستات ورسايل X — الربط أول ما الأكونت يتعمل', threads: 'بوستات وردود ثريدز — الربط أول ما الأكونت يتعمل', linkedin: 'صفحة الشركة على لينكدإن — الربط أول ما الأكونت يتعمل', pinterest: 'البينز والبوردز — الربط أول ما الأكونت يتعمل', telegram: 'قناة أو بوت تليجرام — الربط أول ما الأكونت يتعمل', sheets: 'قراءة شيتات Google', paymob: 'تأكيد المدفوعات الإلكترونية', bosta: 'حالة الشحنات ورصيد التحصيل', n8n: 'الأتمتة الخارجية (webhook)', metaads: 'الصرف والحملات لصفحة «التسويق»', googleads: 'حملات جوجل لصفحة «التسويق»', tiktokads: 'حملات تيك توك لصفحة «التسويق»', magnific: 'صور المنتجات والكامبينات — مفتاح الـ API وحساب الموقع (الجسر) من هنا', github: 'النسخة الاحتياطية اليومية — السيستم بيشغّلها كل ليلة بالمفتاح ده', claude: 'المحتوى والمساعدين — Claude', openai: 'نصوص وصور gpt-image', gemini: 'نصوص وصور Nano Banana وفيديو Veo', elevenlabs: 'التعليق الصوتي المباشر', higgsfield: 'مقاطع فيديو الكامبين بكل موديلات Higgsfield (MiniMax · Seedance · Kling · Wan · Grok · LTX · PixVerse · Cinema Studio · Genjutsu) بمفتاح الـ API — بالدولار من رصيد الـ API على سقف Higgsfield الشهري لوحده', resend: 'إيميلات التنبيهات من alerts@ibtekr.club', figma: 'ملف الديزاين سيستم', shopify: 'متجر Shopify — الربط والاختبار دلوقتي، والمزامنة بعد ما تحدد عايز منها إيه',
    // the trends from free sources (Safwat 28 Nov — 2026-11-28-trends-free.md decision 3)
    youtube: 'تريندات الفيديو للديزاينر والميديا باير — مفتاح مجاني من Google Cloud (YouTube Data API v3)', serpapi: 'تريندات بحث جوجل في مصر للديزاينر والميديا باير، وإعلانات المنافسين من مكتبة ميتا، وأسعار المنافسين بجوجل لينس — الباقة المجانية 250 بحث في الشهر',
    // video tools phase B (2026-11-30-video-tools.md): fal.ai — the campaigns' video clips on its models
    fal: 'مقاطع فيديو الكامبين من موديلات كتير (Kling · Seedance · Veo · Grok) بمفتاح واحد — بالدولار على سقف الـ AI الشهري',
    // video tools phase D: Runway — its own models and others, in its credits on a monthly cap
    runway: 'مقاطع فيديو الكامبين بموديلات Runway (Gen-4.5) وغيرها (Kling 4 · Seedance 2.5 · Veo · Wan) — بكريدت حسابه على سقف شهري',
    // video tools phase E: Kling direct — every Kling model at its source, in the Units of its packs on a monthly cap
    kling: 'مقاطع فيديو الكامبين بموديلات Kling كلها من مصدرها (4.0 · 4.0 Flash · 3.0 · 2.6 …) — بـ Units باقاته على سقف شهري',
    // Safwat 27 Dec (brief-azure-voice.md): the «البائع الذكي»'s voice — Azure Speech, linked and tested from here like the rest
    azure: 'صوت «البائع الذكي» — مفتاح Azure Speech ومنطقته. الاختبار بيقرا أصوات المنطقة (قراية بس، من غير توليد ولا فلوس)',
    // Safwat 27 Dec: the image engine — the free Workers AI account (10,000 neurons a day), its token pasted here once
    cloudflare: 'توليد الصور — حساب Cloudflare Workers AI المجاني (10,000 neuron في اليوم). الاختبار بيتأكد من التوكن ومن الحساب وبيسرد موديلات الصور اللي الحساب شايفها (قراية بس، من غير توليد ولا فلوس)' ,
    // the four shops beside the site (Safwat 28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2): the keys live here, and the page
    // «الطرف التالت» reads their state and says «الربط من الإعدادات»
    amazon: 'أمازون مصر (amazon.eg) — تطبيق LWA خاص بحسابنا: Client ID و Secret ومفتاح تجديد. الاختبار بيقرا حساب البائع بس (Sellers API)',
    jumia: 'جوميا — تطبيق Vendor Center: Client ID ومفتاح تجديد. الاختبار بيسجّل الدخول وبيقرا المتاجر (/shops)',
    noon: 'نون — ملف الـ service account (.json) بيتلزق هنا. الاختبار بيعمل تسجيل دخول بس، ومستني نون تأكد إن FBPI متاح لحساب مصر',
    etsy: 'Etsy — keystring و shared secret، وبعدهم «اربط Etsy» بـ OAuth. الاختبار بيقرا المحل (getMe)، ومستني Payoneer'};
  const CONN_OF = { woo: 'REST API', wa: 'Meta Cloud API / QR', messenger: 'OAuth', instagram: 'OAuth', tiktok: '—', ytchannel: '—', snapchat: '—', x: '—', threads: '—', linkedin: '—', pinterest: '—', telegram: '—', metaads: 'System User', googleads: 'OAuth', tiktokads: 'OAuth', magnific: 'API + MCP', higgsfield: 'API Key', github: 'Token', figma: 'Token', resend: 'API Key', shopify: 'Admin API', youtube: 'API Key', serpapi: 'API Key', fal: 'API Key', runway: 'API Key', kling: 'API Key', azure: 'API Key', cloudflare: 'API Key', amazon: 'LWA (OAuth)', jumia: 'OAuth', noon: 'Service account', etsy: 'OAuth 2.0 (PKCE)' };
  const FIELD_LABELS = { url: 'رابط الموقع / السيرفر', ck: 'Consumer key', cs: 'Consumer secret', wp_user: 'مستخدم WordPress (للصور)', wp_app_password: 'باسورد التطبيق (WordPress)', push: 'السماح بالكتابة على الموقع', key: 'مفتاح API', secret: 'السر (اختياري)', from: 'إيميل المرسل', base: 'رقم القاعدة (اختياري)', sheet: 'رقم الشيت (اختياري)', merchant: 'رقم التاجر (اختياري)', repo: 'الريبو owner/name (اختياري)', file: 'ملف Figma (اختياري)', token: 'التوكن (اختياري)', name: 'الاسم', conn: 'طريقة الربط', desc: 'بتستعمله في إيه؟', shop: 'دومين المتجر (xxx.myshopify.com)', region: 'المنطقة (زي westeurope أو uaenorth)', account_id: 'Account ID (من صفحة الحساب في Cloudflare)', lwa_id: 'LWA Client ID', lwa_secret: 'LWA Client Secret', refresh_token: 'Refresh token', client_id: 'Client ID', sa_json: 'ملف الـ service account (.json)', keystring: 'Keystring', shared_secret: 'Shared secret', access_token: 'Access token', user_id: 'رقم الحساب' };
  const FIELDS_OF = { woo: ['url', 'ck', 'cs', 'wp_user', 'wp_app_password', 'push'], anthropic: ['key'], openai: ['key'], gemini: ['key'], elevenlabs: ['key'], higgsfield: ['key'], magnific_api: ['key'], resend: ['key', 'from'], airtable: ['key', 'base'], sheets: ['key', 'sheet'], paymob: ['key', 'merchant'], bosta: ['key'], n8n: ['url', 'key'], github: ['key', 'repo'], figma: ['key', 'file'], meta_capi: ['key'], tiktok_events: ['key'], shopify: ['shop', 'key'], youtube: ['key'], serpapi: ['key'], fal: ['key'], runway: ['key'], kling: ['key'], azure: ['key', 'region'], cloudflare: ['account_id', 'token'], gsc: ['sa_json', 'site'], amazon: ['lwa_id', 'lwa_secret', 'refresh_token'], jumia: ['client_id', 'refresh_token'], noon: ['sa_json'], etsy: ['keystring', 'shared_secret', 'access_token', 'refresh_token', 'user_id'], mcp: ['name', 'url', 'token'], custom: ['name', 'conn', 'key', 'url', 'desc'] };
  // where a free key comes from (decision 3) — said in its popup
  const KEY_HOWTO = { youtube: 'المفتاح من Google Cloud Console: مشروع جديد ← فعّل «YouTube Data API v3» ← Credentials ← Create API key. مجاني — 10,000 وحدة في اليوم.',
    serpapi: 'المفتاح من serpapi.com: اعمل أكونت على الباقة المجانية ← Dashboard ← «Your Private API Key». المجاني 250 بحث في الشهر.',
    fal: 'المفتاح من fal.ai/dashboard/keys: «Add key» بنوع API ← انسخه. الفلوس من رصيد حسابك على fal.ai (اشحنه من Billing)، والسيستم بيقول التكلفة قبل كل «ولّد».',
    runway: 'المفتاح من بورتال Runway للمطوّرين (dev.runway.com): ادخل الـ project ← مفاتيح الـ API ← مفتاح جديد ← انسخه. الكريدت بيتشحن من نفس البورتال (الكريدت بسنت)، وسقفه الشهري من «مصادر الذكاء».',
    kling: 'المفتاح من kling.ai/dev/api-key: «+ Create a new API Key» ← سمّيه ← انسخه (بيظهر مرة واحدة) — من غير IP allowlist على المفتاح. الـ Units من باقات Kling (kling.ai/dev/pricing)، وسقفها الشهري من «مصادر الذكاء».',
    // video tools phase F (Safwat 3 Dec — «عايز ابدل mcp ب api»): Higgsfield by its API key in place of its MCP server — one field,
    // pasted as-is (the prompt of 3 Dec: «Paste the API key copied from open.higgsfield.ai. Paste it as-is.»)
    higgsfield: 'الزق المفتاح اللي نسخته من open.higgsfield.ai زي ما هو (صفحة API Keys ← مفتاح جديد ← انسخه — بيظهر مرة واحدة). الفلوس من رصيد الـ API بالدولار، وسقفه الشهري لوحده من «مصادر الذكاء»، والسيستم بيقول سعر كل مقطع من Higgsfield قبل ما يبدأ.',
    // Safwat 27 Dec (brief-azure-voice.md): a Speech resource in Azure Portal — its key and the region it lives in
    azure: 'المفتاح من Azure Portal: «Create a resource» ← «Speech» ← نفس الاشتراك والمنطقة اللي عايزها ← Create. بعد ما تخلص، افتح الـ resource ← «Keys and Endpoint» ← انسخ KEY 1 والزقه هنا، واكتب تحتيه نفس المنطقة بالحروف الصغيرة زي ما هي في الصفحة (westeurope · uaenorth · …). لو المفتاح والمنطقة مش من نفس الـ resource الاختبار هيفشل. الاختبار بيقرا أصوات المنطقة بس — مفيش توليد ولا فلوس.',
    // Safwat 27 Dec: one custom token with Workers AI · Read only — the account id is beside it on the same page
    cloudflare: 'التوكن من Cloudflare Dashboard: صورتك فوق ← My Profile ← API Tokens ← Create Token ← «Create Custom Token». الاسم: ibtekr-images، وفي «Permissions» اختار Account ← Workers AI ← Read (وبس — مفيش أي صلاحية تانية). في «Account Resources» اختار الحساب اللي فيه الـ 10,000 neuron. Create ← انسخ التوكن (بيظهر مرة واحدة) والزقه هنا، وفوقه الـ Account ID اللي في صفحة الحساب (Overview ← Account ID، 32 حرف). الاختبار بيتأكد من التوكن وبيسرد موديلات الصور على الحساب — مفيش توليد ولا فلوس.',
    // usage plan decision 16 (15 Dec 2026): the nightly backup is started by the system with this key — a fine-grained token on the
    // backups repository alone, with the one permission that starts a workflow
    github: 'المفتاح من github.com: صورتك فوق ← Settings ← Developer settings ← Personal access tokens ← Fine-grained tokens ← Generate new token. في «Repository access» اختار «Only select repositories» ومخزن النسخ الاحتياطية بس، وفي «Permissions» ← «Repository permissions» خلّي «Actions» على «Read and write» وسيب الباقي زي ما هو. المدة: سنة. انسخ المفتاح (بيظهر مرة واحدة) والزقه هنا، واكتب تحته اسم مخزن النسخ. السيستم هيشغّل النسخة الاحتياطية بيه كل ليلة، ولو GitHub رفضه في يوم هيقولك في تنبيهات المبرمج.',
    // the four shops beside the site (Safwat 28 Dec — brief-bundles-thirdparty-seller-28-dec.md §2.2): each one's own console, and what its test reads
    amazon: 'تطبيق LWA خاص بحسابنا: Seller Central ← Apps and Services ← Develop Apps ← Create — أو من حساب المطوّر (Seller Central Partner Network) لو التطبيق هناك. خد LWA Client ID و LWA Client Secret، ومفتاح التجديد من صفحة التطبيق بعد الموافقة. المنطقة (EU) والسوق (ARBP9OOSHTCHU) ثوابت في الكود، مش خانات. الاختبار بيقرا حساب البائع بس (Sellers API) — مفيش أوردرات ولا كتابة.',
    jumia: 'من Vendor Center ← Settings ← Apps: اعمل تطبيق، وخد الـ Client ID والـ Refresh token. الاختبار بيسجّل الدخول (/token) وبيقرا المتاجر (GET /shops) — قراية بس.',
    noon: 'من noon Partner: اعمل service account ونزّل ملف الـ .json (فيه key_id و private_key و project_code) والزق محتواه هنا. الاختبار بيعمل تسجيل الدخول بس (JWT ← /identity/public/v1/api/login). لسه مستنيين نون تأكد إن FBPI متاح لحساب مصر.',
    etsy: 'من Etsy Developers ← Your Apps: خد الـ Keystring والـ Shared secret، واحفظهم هنا، وبعدها اضغط «اربط Etsy» (OAuth 2.0 + PKCE) — التوكنات بتتكتب لوحدها. الاختبار بيقرا المحل (getMe). البائع في مصر محتاج Payoneer.', };
  // a card's own field names over FIELD_LABELS (phase F: Higgsfield's one key, in Arabic) and its «ربط» button's words
  const LABEL_OF = { higgsfield: { key: 'مفتاح الـ API' }, azure: { key: 'مفتاح Azure Speech', region: 'المنطقة (زي westeurope أو uaenorth)' }, cloudflare: { account_id: 'Account ID', token: 'API Token' }, github: { key: 'مفتاح GitHub (Fine-grained token)', repo: 'مخزن النسخ الاحتياطية (الحساب/اسم-المخزن)' },
    amazon: { lwa_id: 'LWA Client ID', lwa_secret: 'LWA Client Secret', refresh_token: 'Refresh token (تطبيق خاص بحسابنا)' },
    jumia: { client_id: 'Client ID (Vendor Center)', refresh_token: 'Refresh token' },
    noon: { sa_json: 'ملف الـ service account (.json) — الزق محتواه كله' },
    etsy: { keystring: 'Keystring', shared_secret: 'Shared secret', access_token: 'Access token (بيتكتب لوحده بعد «اربط Etsy»)', refresh_token: 'Refresh token (بيتكتب لوحده)', user_id: 'رقم الحساب (بيتكتب لوحده)' } };
  const CONNECT_OF = { higgsfield: 'اربط مفتاح الـ API', amazon: 'اربط أمازون', jumia: 'اربط جوميا', noon: 'اربط نون', etsy: 'احفظ keystring الأول' };
  const SECRETISH = ['ck', 'cs', 'wp_app_password', 'key', 'secret', 'token', 'lwa_secret', 'refresh_token', 'shared_secret', 'access_token', 'sa_json'];
  const fieldsOfName = (n) => FIELDS_OF[n] || (String(n).startsWith('mcp_') ? FIELDS_OF.mcp : String(n).startsWith('custom_') ? FIELDS_OF.custom : ['key']);
  let LINKS = { links: {}, cards: [], conns: null, at: 0 };
  const ago = (iso) => { if (!iso) return ''; const d = Date.parse(iso); if (!Number.isFinite(d)) return ''; const h = Math.round((Date.now() - d) / 3600000); return h < 1 ? 'دلوقتي' : h < 24 ? 'من ' + h + ' ساعة' : 'من ' + Math.round(h / 24) + ' يوم'; };
  // owner batch 2 decision 11 (0099): pause an integration for a while — the settings row «integrations» { paused: { key: ISO until } };
  // the server treats it as not linked until then (app_secret_env / the channel secret getters)
  const PAUSE_KEY = { woo: 'woo', anthropic: 'anthropic', claude: 'anthropic', openai: 'openai', gemini: 'gemini', elevenlabs: 'elevenlabs', higgsfield: 'higgsfield', magnific: 'magnific', resend: 'resend', messenger: 'meta', instagram: 'meta', wa: 'wa1', metaads: 'ads_meta', googleads: 'ads_google', tiktokads: 'ads_tiktok', youtube: 'youtube', serpapi: 'serpapi', fal: 'fal', runway: 'runway', kling: 'kling', azure: 'azure', cloudflare: 'cloudflare', amazon: 'amazon', jumia: 'jumia', noon: 'noon', etsy: 'etsy' };
  // 0214: a number on Meta pauses by its channel — and WhatsApp 1 by QR has no pause either (the pause holds Meta's key back; 2026-12-19-wa1-qr.md)
  const pauseKeyOf = (p) => (p.waCh ? (p.waKind === 'meta' ? p.waCh : null) : p.id === 'wa' && p.wa1Kind === 'qr' ? null : PAUSE_KEY[p.id] || (p.kind === 'ads' ? 'ads_tiktok' : null));
  // WhatsApp 1's card as the number it is (Safwat 19 Dec «عايز اخلي العملاء يبقي بال QR» — 2026-12-19-wa1-qr.md): what waLink / waUnlink take
  const wa1Of = (p) => ({ waCh: 'wa1', waKind: p && p.wa1Kind === 'qr' ? 'qr' : 'meta', name: (p && p.name) || waName('wa1') });
  const pausedMap = () => { const r = SETT() && SETT().section ? SETT().section('integrations') : null; return r && r.paused && typeof r.paused === 'object' ? r.paused : {}; };
  const pausedUntil = (key) => { const v = key ? pausedMap()[key] : null; const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) && t > Date.now() ? v : null; };
  const untilLabel = (iso) => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }); };
  const adsKeyOf = (p) => (p.id === 'metaads' ? 'meta' : p.id === 'googleads' ? 'google' : 'tiktok');
  async function setPause(key, until, name) {
    const m = Object.assign({}, pausedMap()); if (until) m[key] = until; else delete m[key];
    const r = await SETT().save('integrations', { paused: m }); if (!r.ok) { K.toast(r.message || 'تعذّر الحفظ', 'error'); return false; }
    LOGV(until ? 'settings.integration.pause' : 'settings.integration.resume', key); K.toast(until ? 'اتوقف ' + name + ' لحد ' + untilLabel(until) : 'رجع ' + name + ' يشتغل', 'success');
    buildIntegrations(); R(); if (/^wa\d+$/.test(key)) waAgain(); else loadLinks(true); return true; // its state is asked for again: while it was paused the server called it «not linked»
  }
  function pauseForm(p, key) {
    K.form({ title: 'إيقاف ' + p.name + ' مؤقتًا', values: { span: 'day', until: '' },
      note: U.InlineNote({ children: 'وهو موقوف السيستم بيتعامل معاه كأنه مش مربوط — مافيش مزامنة ولا كتابة ولا إرسال — والمفاتيح والبيانات بتفضل زي ما هي. «كمّل» بيرجّعه في أي وقت.' }),
      fields: (f, e, set) => [K.Radios({ label: 'لمدة', name: 'pause-span', value: f.span, options: [{ value: 'hour', label: 'ساعة' }, { value: 'day', label: 'يوم' }, { value: 'week', label: 'أسبوع' }, { value: 'date', label: 'لحد تاريخ' }], onChange: (v) => set('span', v, true) }),
        f.span === 'date' ? K.field.date('until', 'لحد يوم', f, e, set, { required: true }) : null],
      validate: (f) => (f.span === 'date' && !(f.until && f.until > K.TODAY) ? { until: 'اختار يوم بعد النهارده' } : {}),
      submitLabel: 'إيقاف', submitType: 'danger',
      submit: (f) => { const ms = { hour: 3600e3, day: 864e5, week: 7 * 864e5 }[f.span]; const until = f.span === 'date' ? new Date(f.until + 'T00:00:00+02:00').toISOString() : new Date(Date.now() + ms).toISOString(); setPause(key, until, p.name); } });
  }
  // decision 12: the channels, the ad accounts and the Magnific bridge link from here too (the other pages show their state only)
  const csA = () => window.IBCS || null; const imgA = () => window.IBImages || null; const adsUI = () => window.IBAdsLinkUI || null;
  function linkMeta(p) { const A = csA(); if (!A || !A.connectStart) return; A.connectStart(p.id === 'wa' ? 'wa1' : p.id).then((r) => { if (!r.ok) { K.toast(r.reason === 'not_configured' ? 'تطبيق Meta لسه مش متظبط على السيرفر (الأسرار ناقصة)' : r.reason === 'forbidden' ? 'الأدمن بس يقدر يربط' : 'حصلت مشكلة — جرّب تاني', 'error'); return; } location.assign(r.url); }); }
  function unlinkMeta(p) {
    const wa = p.id === 'wa'; K.confirm({ title: 'إلغاء ربط ' + p.name + '؟', text: wa ? 'الرسايل الجديدة مش هتوصل السيستم لحد ما تربط تاني. الموبايل وتطبيق WhatsApp Business بيفضلوا شغالين، والمحادثات اللي في السيستم بتفضل. والربط الجاي بيسألك تاني: Meta ولا QR.' : 'بيفصل ماسنجر وإنستجرام مع بعض (نفس الصفحة): الرسايل الجديدة مش هتوصل الصندوق لحد ما تربط تاني. المحادثات القديمة بتفضل.', okLabel: 'إلغاء الربط', okType: 'danger',
      onOk: async () => { const r = await csA().disconnect(wa ? 'wa1' : undefined); if (!r.ok) { K.toast(r.message || 'تعذّر الفصل', 'error'); return; } LOGV('settings.integration.disconnect', p.name); K.toast('اتلغى ربط ' + p.name, 'success'); if (wa) waAgain(); else loadLinks(true); } });
  }
  async function linkBridge() { const I = imgA(); if (!I || !I.bridgeLink) return; const r = await I.bridgeLink(); if (!r.ok) { K.toast(r.reason === 'not_configured' ? 'تطبيق السيستم مش متسجّل عند Magnific' : 'حصلت مشكلة — جرّب تاني', 'error'); return; } location.assign(r.url); }
  function unlinkBridge() { K.confirm({ title: 'إلغاء ربط حساب Magnific؟', text: 'الرفع هيرجع للطابور لحد ما تربط حساب تاني.', okLabel: 'إلغاء الربط', okType: 'danger', onOk: async () => { const r = await imgA().bridgeUnlink(); if (!r.ok) { K.toast('تعذّر الفصل', 'error'); return; } K.toast('اتلغى ربط حساب Magnific', 'success'); loadLinks(true); } }); }
  // 0214 (Safwat 3 Dec — «أي عدد» · «أختار وقت الربط» · «تتنقل معاه»; docs/superpowers/plans/2026-12-03-wa-numbers.md decision 8): a card
  // per WhatsApp number after WhatsApp 1's — its kind, Meta or QR, its state; «ربط» (the makers' number not linked asks Meta or QR),
  // «إلغاء الربط», «تعديل» (the kind and the name — the old conversations move with the kind), «إيقاف مؤقت» (a number on Meta), «حذف
  // الرقم» (an extra number never linked, with no conversation) — and «+ رقم واتساب» in the tab's head. Three kinds since 0215 (Safwat
  // 5 Dec — docs/superpowers/plans/2026-12-05-wa-three-kinds.md): the customers' · the makers' · the team's; the orders' number is gone
  const WA_AUD = { customers: 'العملاء', vendors: 'المبتكرين', team: 'الفريق' };
  const WA_KINDS = [{ value: 'customers', label: 'العملاء', hint: 'شات العملاء + الرد الآلي' }, { value: 'vendors', label: 'المبتكرين', hint: 'شات المبتكرين + رسايل تنبيهاتهم' }, { value: 'team', label: 'الفريق', hint: 'تنبيهات الفريق على واتساب + ردود الأعضاء — محادثاته للأدمن بس' }];
  // 0283 (Safwat 22 Dec — «رقم الواتساب اللي يتضاف اقدر احدد اذا كان تنبيهات او رد الي او الاتنين سوا»): the number's job — the engine
  // reads the same column, so a number set to «التنبيهات» never answers by itself and one set to «الرد الآلي» never carries an alert
  const WA_USE_WORD = { both: 'تنبيهات + رد آلي', alerts: 'تنبيهات بس', auto: 'رد آلي بس', none: 'حملات بس' };
  // Safwat 22 Dec («اختار الخط للتنبيهات و الرد الالي او اختار اتنين عن طريق دروب داون باختيار متعدد»): the job is picked as one or
  // both jobs — «الاتنين» is both of them, and the column stays 'alerts' / 'auto' / 'both'
  // 0285 (Safwat 22 Dec — docs/superpowers/plans/2026-12-22-campaign-safety.md decision 8): «الحملات», a third job of a customers' number
  // (cs_channels.campaigns) — a number of its own keeps customer service running if WhatsApp bans it; 'none' = the campaigns alone
  const WA_JOBS = [{ value: 'alerts', label: 'التنبيهات' }, { value: 'auto', label: 'الرد الآلي' }];
  const waJobsFor = (aud) => (aud === 'customers' ? WA_JOBS.concat([{ value: 'camps', label: 'الحملات' }]) : WA_JOBS);
  const jobsOfUses = (u, camps) => (u === 'alerts' ? ['alerts'] : u === 'auto' ? ['auto'] : u === 'none' ? [] : ['alerts', 'auto']).concat(camps ? ['camps'] : []);
  const campsOf = (f) => f.aud === 'customers' && (f.jobs || []).indexOf('camps') > -1;
  const usesOfJobs = (f) => { const j = f.jobs || []; const a = j.indexOf('alerts') > -1; const b = j.indexOf('auto') > -1; return a && b ? 'both' : a ? 'alerts' : b ? 'auto' : campsOf(f) ? 'none' : ''; };
  const WA_JOB_HELP = { both: 'تنبيهات السيستم بتطلع منه، وبيرد لوحده على اللي بيكلّمه', alerts: 'تنبيهات السيستم بتطلع منه — ومابيردّش لوحده', auto: 'بيرد لوحده — ومفيش تنبيه بيطلع منه', none: 'للحملات بس — لا تنبيهات ولا رد آلي منه' };
  const waJobHelp = (f) => { const u = usesOfJobs(f); return !u ? (f.aud === 'customers' ? 'اختار شغلانة واحدة أو أكتر' : 'اختار التنبيهات أو الرد الآلي أو الاتنين') : WA_JOB_HELP[u] + (campsOf(f) && u !== 'none' ? '. والحملات بتطلع منه كمان — الأحسن رقم لوحده ليها، عشان لو اتحظر خدمة العملاء تفضل شغّالة' : ''); };
  const audHelp = (v) => (WA_KINDS.find((x) => x.value === v) || {}).hint || '';
  const waJobField = (id, f, e, set) => { const opts = waJobsFor(f.aud); return K.MultiPick({ id, label: 'بيشتغل في إيه؟', field: true, required: true, search: false, placeholder: 'اختار', options: opts, value: (f.jobs || []).filter((v) => opts.some((o) => o.value === v)), error: e.jobs, help: waJobHelp(f), onChange: (v) => set('jobs', v, true) }); };
  const waFormError = (f) => { const er = {}; const n = String(f.name || '').trim(); if (n && (n.length < 2 || n.length > 60 || /[<>]/.test(n))) er.name = 'الاسم من 2 لـ 60 حرف من غير < >'; if (!usesOfJobs(f)) er.jobs = f.aud === 'customers' ? 'اختار شغلانة واحدة على الأقل' : 'اختار التنبيهات أو الرد الآلي أو الاتنين'; return er; };
  const waChanOf = (ch) => { const A = csA(); return A && A.data && A.data.channels ? A.data.channels[ch] : null; };
  const waUsesOf = (ch) => { const c = waChanOf(ch); return c && ['alerts', 'auto', 'none'].includes(c.uses) ? c.uses : 'both'; };
  const waCampsOf = (ch) => { const c = waChanOf(ch); return !!(c && c.campaigns); };
  const waJobsWord = (ch) => { const u = waUsesOf(ch); return u === 'none' || !waCampsOf(ch) ? WA_USE_WORD[u] : { both: 'تنبيهات + رد آلي', alerts: 'تنبيهات', auto: 'رد آلي' }[u] + ' + حملات'; };
  // a number the campaigns have nothing to do with keeps 0283's own road; with them the jobs go together (IBCampaigns.setJobs)
  const waJobsSave = async (ch, uses, camps, was) => { if (uses === was.uses && camps === was.camps) return { ok: true }; const A = csA(); return !camps && !was.camps ? (A.waNumberUses ? A.waNumberUses(ch, uses) : { ok: true }) : window.IBCampaigns.setJobs(ch, uses, camps); };
  const isExtraWa = (id) => /^wa([4-9]|[1-9][0-9])$/.test(String(id || ''));
  // Safwat 22 Dec («في صفحة الواتساب بالاعدادات ببقي مضطر اعمل Refresh عشان اشوف التغيير اللي عملته» — after an unlink, a rename of the first
  // card and an added number; decision 9 of the same plan): the page shows the numbers as they are now. Which numbers there are and what
  // each one is called are the page's own channels (IBCS reads them again right after every change), and its state is the servers' last
  // answer (IBCS.waNow) — the same words for every number, WhatsApp 1 too; the cards follow «ib:cs» / «ib:wa» by themselves
  const WA_LEAVING = 'بيتفصل…'; // «إلغاء الربط» by QR was asked: the bridge carries it out within a minute
  function waRows() {
    const A = csA(); const now = A && A.waNow ? A.waNow() : {}; const said = now.cloud ? now.cloud.numbers : [];
    const ch = (A && A.data && A.data.channels) || {}; const own = Object.keys(ch).filter((k) => /^wa\d+$/.test(k)).map((k) => ch[k]);
    return (own.length ? own : said).slice().sort((x, y) => Number(x.id.slice(2)) - Number(y.id.slice(2))).map((c) => {
      const qr = c.kind === 'qr'; const n = said.find((x) => x.id === c.id); const q = now.states ? now.states[c.id] : null; const hist = qr && q ? q.history : null;
      const on = qr ? (q ? q.status === 'connected' : c.status === 'connected') : c.status === 'connected' && (!n || n.linked);
      const out = (now.leaving || []).includes(c.id); const pu = qr ? null : pausedUntil(c.id); const num = qr ? (q && q.phone) || c.number : (n && n.meta && n.meta.display) || c.number;
      return { id: c.id, kind: qr ? 'qr' : 'meta', aud: c.aud, name: c.name, paused: pu, leaving: out, hist,
        status: out ? WA_LEAVING : pu ? 'موقوف مؤقتًا' : on ? 'متصل' : 'غير متصل',
        desc: 'رقم ' + (WA_AUD[c.aud] || WA_AUD.customers) + ' · ' + (qr ? 'بالـ QR' : 'على Meta') + ' · ' + waJobsWord(c.id),
        last: out ? 'أمر الفصل اتبعت — بيتنفذ في خلال دقيقة' : pu ? 'موقوف لحد ' + untilLabel(pu) + ' — السيستم بيتعامل معاه كأنه مش مربوط' : on ? 'متصل' + (num ? ' · ' + num : '') + waHistLine(hist)
          : hist && hist.state === 'asked' ? 'مستني تمسح الـ QR تاني عشان المحادثات القديمة تتحمّل'
          : 'دوس «ربط» واختار: على Meta (رسمي) ولا بالـ QR' }; // 0216: any number asks at link time
    });
  }
  // WhatsApp 1 keeps its own card id («wa» — the chat's steps and the pause know it by it); any other number is «wa:<id>»
  const waCards = () => waRows().map((r) => Object.assign({ id: r.id === 'wa1' ? 'wa' : 'wa:' + r.id, kind: 'social', conn: r.kind === 'qr' ? 'QR' : 'Meta (رسمي)', name: r.name, short: r.name, letter: 'W', status: r.status, desc: r.desc, last: r.last,
    leaving: r.leaving, paused: r.paused, waHist: r.hist, dir: '', secret: null, used: true, link: null }, r.id === 'wa1' ? { wa1Kind: r.kind } : { waCh: r.id, waKind: r.kind, waAud: r.aud }));
  const waAgain = () => { const A = csA(); if (A && A.waRefresh) A.waRefresh(true); }; // after a change on a number: the numbers alone, not the page's seven services
  const waTabOpen = () => window.IBPages.current === 'settings' && st.sec === 'integrations' && !st.integ && st.itab === 'wa';
  // the tab opened (or come back to) half a minute after the last look: a phone unlinked from its own «الأجهزة المرتبطة», another admin's change
  const waOpened = () => { const A = csA(); if (A && A.waRefresh && LINKS.at && Date.now() - A.waNow().at > 30000) A.waRefresh(); };
  // old conversations on their way to a number: its card counts them while the tab is open
  let waCountT = null;
  function waCount() {
    if (waCountT || !waRows().some((r) => r.hist && r.hist.state === 'loading')) return;
    waCountT = setTimeout(async () => { waCountT = null; const A = csA(); if (!A || !A.waStatus || !waTabOpen() || document.visibilityState === 'hidden') return; await A.waStatus(); if (waTabOpen()) waCount(); }, 10000);
  }
  let waShown = '';
  function waChanged() {
    const now = JSON.stringify(waRows()); if (now === waShown) return; waShown = now;
    if (LINKS.at) buildIntegrations(); if (window.IBPages.current === 'settings' && st.sec === 'integrations' && !st.integ) R();
  }
  ['ib:cs', 'ib:wa', 'ib:campaigns'].forEach((ev) => document.addEventListener(ev, waChanged));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && waTabOpen()) { waOpened(); waCount(); } });
  const waName = (ch) => { const A = csA(); const c = A && A.data && A.data.channels ? A.data.channels[ch] : null; return c ? c.name : ch; };
  const QR_OFF = 'شغّل «ربط واتساب بالـ QR» الأول من «خدمة العملاء › القنوات › مفاتيح الإرسال»';
  // 0219 (Safwat 5 Dec — «عايز زرار لتحميل المحادثات القديمة»; docs/superpowers/plans/2026-12-05-wa-any-number.md decision 5): a number
  // linked by QR — WhatsApp hands its old chats to a newly linked device only, so the ask unlinks it and its QR is scanned again
  const WA_HIST_DAYS = [[7, 'آخر 7 أيام'], [30, 'آخر 30 يوم'], [90, 'آخر 3 شهور (أقصى حاجة واتساب بيبعتها)']];
  const waHistLine = (x) => (!x ? '' : x.state === 'loading' ? ' · المحادثات القديمة بتتحمّل (' + x.count + ' رسالة لحد دلوقتي)' : x.state === 'done' ? ' · اتحمّل ' + x.count + ' رسالة قديمة في ' + x.chats + ' محادثة جديدة' : '');
  function waHistory(p) {
    const ch = p.waCh;
    K.form({ title: 'تحميل المحادثات القديمة — ' + p.name, values: { days: '30' },
      note: U.InlineNote({ kind: 'warning', children: 'واتساب بيبعت المحادثات القديمة للجهاز وقت ربطه بس — فالرقم هيتفصل وهتمسح الـ QR تاني من موبايله (الرسايل اللي تيجي في الدقيقة دي بتوصل بعد الربط). المحادثات الفردية اللي على الرقم كلها هتظهر في «خدمة العملاء» لكل اللي عنده صلاحيتها — نص بس، من غير الجروبات، والصور والفويس بتظهر كعلامة.' }),
      fields: (f, e, set) => [K.Radios({ label: 'هتحمّل قد إيه؟', name: 'wa-hist-days', value: f.days, onChange: (v) => set('days', v, true), options: WA_HIST_DAYS.map(([v, label]) => ({ value: String(v), label })) })],
      submitLabel: 'افصل وحمّل',
      submit: async (f) => {
        const cs = window.IBPages.all().cs;
        if (cs && cs.api && cs.api.qrLive && !cs.api.qrLive()) { K.toast(QR_OFF, 'error'); return false; }
        const A = csA(); const r = A && A.waHistory ? await A.waHistory(ch, Number(f.days)) : { ok: false, message: 'خدمة العملاء مش جاهزة — جرّب تاني' };
        if (!r.ok) { K.toast(r.message || (r.reason === 'forbidden' ? 'الأدمن بس يقدر يحمّل المحادثات القديمة' : 'تعذّر — جرّب تاني'), 'error'); return false; }
        LOGV('settings.wa.history', ch + ' · ' + f.days);
        waQr(ch, true);
      } });
  }
  function waQr(ch, again) {
    const cs = window.IBPages.all().cs; const r = cs && cs.api && cs.api.qrConnect ? cs.api.qrConnect(ch, again === true) : 'missing';
    if (r === 'off') K.toast(QR_OFF, 'error');
    else if (r !== 'ok') { K.toast('افتح «خدمة العملاء › القنوات» واربطه من هناك'); location.hash = '#cs-channels'; }
  }
  // 0216 (Safwat 5 Dec «Meta أو QR — يسأل وقت الربط»): any number that is not linked — on Meta (the Embedded Signup turns its kind
  // itself) or by QR (the number turns to the bridge first — cs_wa_number_kind — and the bridge shows its QR in a minute)
  function waLink(p) {
    const ch = p.waCh;
    // 2026-12-19-wa1-qr.md decision 3: a number that has conversations says so — by 0227 another phone linked in its place deletes them
    // (the count is the inbox's: the open ones and the last 90 days — every thread of the number goes, the older ones too)
    const had = () => { const A = csA(); return A && A.data && Array.isArray(A.data.convs) ? A.data.convs.filter((v) => v && v.channel === ch).length : 0; };
    const same = () => { const n = had(); return n ? h('div', { 'data-wa-same': ch }, U.InlineNote({ kind: 'warning', children: 'على الرقم ده ' + n + ' محادثة في صندوق الرسايل — اربط نفس الرقم (بالـ QR: امسحه من موبايل الرقم نفسه). لو اتربط رقم تاني مكانه، محادثات الرقم كلها بتتمسح نهائي.' })) : null; };
    K.form({ title: 'ربط ' + p.name, values: { how: p.waKind === 'qr' ? 'qr' : 'meta' },
      note: U.InlineNote({ children: 'على Meta: رسمي والموبايل بيفضل شغّال — بس اللي ماكلمكش في آخر 24 ساعة رسالته بتروح بقالب Meta معتمد وبفلوس على الرسالة. بالـ QR: نص في أي وقت من غير قالب، بس ربط مش رسمي (الإرسال الكتير ممكن يعرّض الرقم للحظر) ومحتاج الجسر شغّال على السيرفر.' }),
      fields: (f, e, set) => [same(), K.Radios({ label: 'هتربطه إزاي؟', name: 'wa-how', value: f.how, onChange: (v) => set('how', v, true), options: [{ value: 'meta', label: 'على Meta (رسمي)', hint: 'Embedded Signup أو توكن System User' }, { value: 'qr', label: 'بالـ QR', hint: 'من موبايل الرقم — الجسر على السيرفر' }] })],
      submitLabel: 'كمّل',
      submit: async (f) => {
        if (f.how !== 'qr') { location.assign(ch === 'wa1' ? 'wa-connect.html' : 'wa-connect.html?ch=' + encodeURIComponent(ch)); return; } // WhatsApp 1's page as it always was
        const cs = window.IBPages.all().cs;
        if (cs && cs.api && cs.api.qrLive && !cs.api.qrLive()) { K.toast(QR_OFF, 'error'); return false; }
        if (p.waKind !== 'qr') {
          const A = csA(); const r = A && A.waNumberKind ? await A.waNumberKind(ch, 'qr') : { ok: false, message: 'خدمة العملاء مش جاهزة — جرّب تاني' };
          if (!r.ok) { K.toast(r.message || 'تعذّر — جرّب تاني', 'error'); return false; }
          LOGV('settings.wa.kind', ch + ' · qr');
        }
        waQr(ch);
      } });
  }
  function waUnlink(p) {
    const ch = p.waCh;
    if (p.waKind === 'qr') { K.confirm({ title: 'فصل ' + p.name + '؟', text: 'الرقم هيتفك من السيستم (زي «تسجيل الخروج» من الأجهزة المرتبطة) — الرسايل الجديدة مش هتوصل لحد ما تربطه تاني. المحادثات القديمة بتفضل.', okLabel: 'فصل', okType: 'danger', onOk: async () => { const A = csA(); const r = await A.waLogout(ch); if (!r.ok) { K.toast('تعذّر الفصل', 'error'); return; } LOGV('settings.integration.disconnect', p.name); K.toast('اتبعت أمر الفصل — بيتنفذ في خلال دقيقة', 'success');
      // decision 9: the card says «بيتفصل…» until the bridge has done it (IBCS follows the number), then the page says how it ended
      const left = await A.waLeft(ch); if (left != null) K.toast(left ? 'اتفصل ' + p.name : p.name + ' لسه ماتفصلش — خدمة واتساب على السيرفر ماردّتش. جرّب تاني بعد شوية', left ? 'success' : 'error'); } }); return; }
    K.confirm({ title: 'إلغاء ربط ' + p.name + '؟', text: 'الرسايل الجديدة على الرقم ده مش هتوصل السيستم لحد ما تربطه تاني. الموبايل وتطبيق WhatsApp Business بيفضلوا شغالين، والمحادثات اللي في السيستم بتفضل.' + ' والربط الجاي بيسألك تاني: Meta ولا QR.', okLabel: 'إلغاء الربط', okType: 'danger',
      onOk: async () => { const r = await csA().disconnect(ch); if (!r.ok) { K.toast(r.message || 'تعذّر الفصل', 'error'); return; } LOGV('settings.integration.disconnect', p.name); K.toast('اتلغى ربط ' + p.name, 'success'); waAgain(); } });
  }
  // the kind and the name (decision 4): the old conversations move with the kind — the answer says how many moved and stayed
  function waNumEdit(ch) {
    const A = csA(); const c = A && A.data && A.data.channels ? A.data.channels[ch] : null; if (!c) { K.toast('الرقم مش موجود — اعمل «حدّث الحالة»', 'error'); return; }
    const defName = 'واتساب ' + String(ch).slice(2) + ' · ' + (WA_AUD[c.aud] || WA_AUD.customers); // the default name follows the kind (0215 cs_wa_default_name)
    const was = { uses: waUsesOf(ch), camps: waCampsOf(ch) };
    K.form({ title: 'تعديل ' + c.name, values: { name: c.name === defName ? '' : c.name || '', aud: WA_AUD[c.aud] ? c.aud : 'customers', jobs: jobsOfUses(was.uses, was.camps) },
      note: U.InlineNote({ children: 'لو غيّرت النوع، المحادثات القديمة بتتنقل معاه: للمبتكرين = المبتكر صاحب الرقم (وإلا برقمه)، وللعملاء = العميل صاحب الرقم (وإلا عميل جديد برقمه)، وللفريق = العضو صاحب الرقم (وإلا برقمه — للأدمن بس).' }),
      fields: (f, e, set) => [K.field.text('name', 'اسم الرقم', f, e, set, { help: 'فاضي = «واتساب N · النوع» — بيظهر في خدمة العملاء' }),
        K.two(K.field.select('aud', 'الرقم ده لمين؟', WA_KINDS, f, e, set, { required: true, help: audHelp(f.aud) }), waJobField('wa-uses', f, e, set))],
      validate: waFormError,
      submitLabel: 'حفظ',
      submit: async (f) => {
        const uses = usesOfJobs(f); const camps = campsOf(f);
        const r = await A.waNumberSet(ch, { audience: f.aud, name: f.name }); if (!r.ok) { K.toast(r.message || 'تعذّر الحفظ', 'error'); return false; }
        const u = await waJobsSave(ch, uses, camps, was); if (!u.ok) { K.toast(u.message || 'اتحفظ النوع — بس «بيشتغل في إيه» مااتحفظش', 'error'); return false; }
        LOGV('settings.wa.edit', ch + ' · ' + f.aud + ' · ' + uses + (camps ? ' · campaigns' : ''));
        K.toast((r.moved ? 'اتحفظ — اتنقلت ' + r.moved + ' محادثة' : 'اتحفظ') + (r.kept ? ' · ' + r.kept + ' محادثة اتفتحت باليد فضلت مكانها' : ''), 'success'); waAgain();
      } });
  }
  function waNumAdd() {
    const A = csA(); if (!A || !A.waNumberAdd) { K.toast('خدمة العملاء مش جاهزة — جرّب تاني', 'error'); return; }
    K.form({ title: 'إضافة رقم واتساب', values: { name: '', aud: 'customers', jobs: ['alerts', 'auto'] },
      note: U.InlineNote({ children: 'بعد الإضافة دوس «ربط» واختار: على Meta (رسمي — رقم WhatsApp Business في حساب Meta بتاعك) ولا بالـ QR من موبايل الرقم.' }),
      fields: (f, e, set) => [K.field.text('name', 'اسم الرقم', f, e, set, { help: 'فاضي = «واتساب N · النوع»' }),
        K.two(K.field.select('aud', 'الرقم ده لمين؟', WA_KINDS, f, e, set, { required: true, help: audHelp(f.aud) }), waJobField('wa-add-uses', f, e, set))],
      validate: waFormError,
      submitLabel: 'إضافة الرقم',
      submit: async (f) => {
        const uses = usesOfJobs(f); const camps = campsOf(f);
        const r = await A.waNumberAdd({ audience: f.aud, name: f.name, uses: uses === 'none' ? 'both' : uses }); if (!r.ok) { K.toast(r.message || 'تعذّر الإضافة', 'error'); return false; }
        if (camps) { const u = await waJobsSave(r.id, uses, true, { uses: '', camps: false }); if (!u.ok) K.toast('اتضاف الرقم — بس «الحملات» مااتعلّمتش عليه: ' + (u.message || 'جرّب من «تعديل»'), 'error'); }
        LOGV('settings.wa.add', r.id + ' · ' + f.aud + ' · ' + uses + (camps ? ' · campaigns' : '')); waAgain();
        // (0216: any number asks at link time — the question right after the addition is the card's own «ربط»: Meta or QR)
        K.confirm({ title: 'اتضاف ' + waName(r.id), text: 'تربطه دلوقتي؟ هيسألك: على Meta (رسمي) ولا بالـ QR.', okLabel: 'ربط دلوقتي', onOk: () => waLink({ waCh: r.id, waKind: 'meta', name: waName(r.id) }) });
      } });
  }
  function waNumRemove(p) {
    K.confirm({ title: 'حذف ' + p.name + '؟', text: 'الرقم بيتشال من السيستم (مااتربطش ومفيش عليه محادثات).', okLabel: 'حذف الرقم', okType: 'danger',
      onOk: async () => { const r = await csA().waNumberRemove(p.waCh); if (!r.ok) { K.toast(r.message || 'تعذّر الحذف', 'error'); return; } LOGV('settings.wa.remove', p.waCh); K.toast('اتشال ' + p.name, 'success'); waAgain(); } });
  }
  function buildIntegrations() {
    const cards = LINKS.cards.length ? LINKS.cards : [{ id: 'woo', kind: 'site', name: 'WooCommerce', secret: 'woo', used: true }];
    const c = LINKS.conns || {}; const cs = c.cs && !c.cs.down ? c.cs : null; const ads = c.ads && !c.ads.down && c.ads.ads ? c.ads.ads : null; const mg = c.magnific && !c.magnific.down ? c.magnific : null; const nt = c.notify && !c.notify.down ? c.notify : null;
    const list = cards.map((card) => {
      const link = card.secret ? LINKS.links[card.secret] : null; let status = 'غير متصل', last = 'لم يتم الربط بعد', dir = '';
      if (link) { status = link.ready ? (link.test && link.test.ok === false ? 'خطأ في المزامنة' : 'متصل') : 'غير متصل'; last = link.linked_at ? 'اتربط ' + ago(link.linked_at) + (link.test ? ' · ' + (link.test.ok ? 'الاختبار نجح' + (link.test.account ? ' · ' + link.test.account : '') : 'الاختبار فشل') : '') : last; if (link.source === 'server') last = 'مربوط من إعدادات السيرفر (من قبل صفحة الإعدادات) — «فصل» بيوقفه'; }
      if (card.id === 'messenger' || card.id === 'instagram') { const ch = cs && Array.isArray(cs.channels) ? cs.channels.find((x) => x.id === card.id) : null; status = cs ? (cs.linked ? 'متصل' : 'غير متصل') : 'غير متصل'; last = cs ? (cs.linked ? 'صفحة مربوطة' + (ch && ch.name ? ' · ' + ch.name : '') : 'اربطها من خدمة العملاء › القنوات') : 'خدمة العملاء ماردّتش'; }
      if (card.kind === 'ads') { const k = card.id === 'metaads' ? 'meta' : card.id === 'googleads' ? 'google' : 'tiktok'; const p = ads && ads.platforms ? ads.platforms[k] : null; status = p && (p.linked || p.configured) ? (p.error ? 'خطأ في المزامنة' : 'متصل') : 'غير متصل'; last = p && p.syncedAt ? 'آخر مزامنة ' + ago(p.syncedAt) : p ? 'مش مربوطة — «ربط» من هنا' : 'التسويق ماردّش'; }
      if (card.id === 'magnific') { const api = link && link.ready; const br = mg && mg.linked; status = api || br ? 'متصل' : 'غير متصل'; last = (api ? 'مفتاح API' : 'من غير مفتاح API') + ' · ' + (br ? 'حساب الموقع مربوط' + (mg.account ? ' (' + mg.account + ')' : '') : 'حساب الموقع مش مربوط'); }
      if (card.id === 'resend' && nt) last += (nt.email && nt.email.ready ? ' · محرك التنبيهات جاهز للإيميل' : ''); if (card.id === 'tiktok') { status = 'غير متصل'; last = 'مفيش API رسايل عام'; } else if (card.kind === 'social' && !card.used && !card.waCh) { status = 'غير متصل'; last = 'لسه مفيش أكونت مربوط — اعمل الأكونت وبعدها نوصّله'; }
      const pk = PAUSE_KEY[card.id] || (card.kind === 'ads' ? 'ads_tiktok' : null); const pu = pausedUntil(pk); if (pu) { status = 'موقوف مؤقتًا'; last = 'موقوف لحد ' + untilLabel(pu) + ' — السيستم بيتعامل معاه كأنه مش مربوط'; }
      // the owner 17 Nov («خلي ايزي اوردر و شوبيفاي يبقوا سون لو لسة مخلصتهمش»): a store platform the system cannot run on yet (not in
      // IBSettings.STORE_READY) shows «قريبًا» with no link button
      const soon = STORE_SOON.includes(card.id) && !storeReady(card.id); if (soon) { status = 'قريبًا'; last = 'الربط والمزامنة مع ' + card.name + ' بيتجهّزوا — هيتفتحوا أول ما يخلصوا'; }
      return { soon, id: card.id, kind: card.kind || 'site', conn: CONN_OF[card.id] || 'API', name: card.name, short: card.name, letter: String(card.name).charAt(0), status, desc: CARD_DESC[card.id] || '', last, dir, secret: card.secret, used: !!card.used, link, paused: pu, bridge: card.id === 'magnific' && mg ? { linked: !!mg.linked, configured: mg.configured !== false } : null };
    });
    // the MCP servers and the custom tools the admin linked (names from the links)
    Object.keys(LINKS.links).forEach((n) => { if (!/^(mcp|custom)_/.test(n)) return; const l = LINKS.links[n]; const nm = (l.fields && l.fields.name) || n; list.push({ id: n, kind: 'ai', conn: n.startsWith('mcp_') ? 'MCP' : (l.fields && l.fields.conn) || 'API', name: nm, short: nm, letter: String(nm).charAt(0), status: l.ready ? 'متصل' : 'غير متصل', desc: (l.fields && l.fields.desc) || (n.startsWith('mcp_') ? 'سيرفر MCP — السيستم بيستعمل أدواته' : 'أداة مربوطة'), last: l.linked_at ? 'اتربط ' + ago(l.linked_at) : '', dir: '', secret: n, used: true, link: l, custom: true }); });
    // EasyOrders: listed as a store platform to come (no card on the server yet)
    if (!list.some((x) => x.id === 'easyorders') && !storeReady('easyorders')) list.push({ soon: true, id: 'easyorders', kind: 'site', conn: 'API', name: 'EasyOrders', short: 'EasyOrders', letter: 'E', status: 'قريبًا', desc: 'متجر EasyOrders — الأوردرات والمنتجات', last: 'الربط والمزامنة مع EasyOrders بيتجهّزوا — هيتفتحوا أول ما يخلصوا', dir: '', secret: null, used: false, link: null });
    // the WhatsApp numbers in the place of the server's one card (0214; as they are now — decision 9 above)
    const wIdx = list.findIndex((x) => x.id === 'wa'); const nums = waCards();
    if (nums.length) list.splice(wIdx >= 0 ? wIdx : list.length, wIdx >= 0 ? 1 : 0, ...nums);
    C.integrations.splice(0, C.integrations.length, ...list);
  }
  // the read in flight is shared (the chat's steps wait on it — 2026-11-29-settings-chat.md), and «ib:settings-links» says it landed. One asked
  // for after a change while another runs (it began before the change, and waits for the slowest of seven services) runs again after it —
  // it used to be dropped, and the change stayed unseen until a refresh (Safwat 22 Dec)
  let linksP = null; let linksMore = false;
  async function loadLinks(force) {
    if (!SETT() || !isAdminMe()) return; if (loadingLinks) { if (force) linksMore = true; return linksP; } if (!force && LINKS.at && Date.now() - LINKS.at < 60000) return;
    loadingLinks = true;
    linksP = (async () => {
      do {
        linksMore = false;
        try { const c = await SETT().connections(); const s = c.settings && !c.settings.down && c.settings.ok ? c.settings : null; LINKS = { links: s ? s.links : LINKS.links, cards: s ? s.cards : LINKS.cards, conns: c, at: Date.now() }; buildIntegrations(); } catch (e) { /* the cards keep their last state */ }
        if (linksMore && window.IBPages.current === 'settings') R(); // what this one brought shows while the next one runs
      } while (linksMore);
      loadingLinks = false; if (window.IBPages.current === 'settings') R(); document.dispatchEvent(new Event('ib:settings-links'));
    })();
    return linksP;
  }
  function integrations() {
    if (!LINKS.at) loadLinks(); else if (st.itab === 'wa') waOpened();
    if (st.itab === 'wa') waCount();
    const read = LINKS.at > 0; const I = read ? C.integrations : waCards(); // the numbers are the page's own data: there before the services answer
    const con = I.filter((x) => x.status === 'متصل').length, err = I.filter((x) => String(x.status).startsWith('خطأ')).length;
    // shipping plan task 2 (Safwat 7 Dec «جوه الربط بالمنصات»): «شركات الشحن» is a tab here — window.IBShipCos draws it (0237)
    // Safwat 15 Dec («افصل الواتس في تاب لوحده … و التاب اللي كان فيها هيبقي اسمها وسائل السوشيال ميديا»): WhatsApp 1 and every number = «واتساب»
    const ITABS = [['site', 'الموقع والبيانات'], ['social', 'وسائل السوشيال ميديا'], ['wa', 'واتساب'], ['ads', 'الإعلانات'], ['ai', 'الذكاء الاصطناعي و API'], ['ship', 'شركات الشحن']];
    const SHIPN = () => (window.IBShipping ? window.IBShipping.list().length : 0);
    const tabOf = (x) => (x.kind === 'social' && (x.id === 'wa' || x.waCh) ? 'wa' : x.kind || 'site');
    const tab = ITABS.some(([id]) => id === st.itab) ? st.itab : 'site'; const inTab = I.filter((x) => tabOf(x) === tab); const tabLabel = (ITABS.find(([id]) => id === tab) || [, ''])[1];
    const SUBS = { site: 'الموقع والبيانات اللي السيستم شغال عليها — مفاتيح الموقع بتتجرب الأول وبتتحفظ بعد التأكيد.', social: 'صفحات وحسابات السوشيال ميديا (الرسايل والتعليقات والنشر) — بتتربط وتتفصل وتتوقف من هنا، وخدمة العملاء بتعرض حالتها.', wa: 'أرقام واتساب (العملاء · المبتكرين · الفريق) — كل رقم بيتربط على Meta أو بالـ QR ويتفصل ويتعدّل من هنا.', ads: 'حسابات الإعلانات اللي بتغذّي «التسويق» — بتتربط من هنا، والتسويق بيعرض حالتها.', ai: 'أدوات الذكاء الاصطناعي — المفتاح بيتحفظ في الخزنة (Vault) ومابيظهرش تاني غير آخر 4 حروف.' };
    const tabs = K.MainTabs({ items: ITABS.map(([id, label]) => ({ id, label: label + (read || id === 'wa' || id === 'ship' ? ' · ' + (id === 'ship' ? SHIPN() : I.filter((x) => tabOf(x) === id).length) : '') })), active: tab, onChange: (id) => { st.itab = id; R(); }, label: 'أنواع الربط' });
    const actions = (p) => {
      const out = [];
      if (p.soon) { out.push(h('button', { type: 'button', class: 'btn btn-sm', disabled: true, 'data-integ-soon': p.id }, 'قريبًا')); return out; } // a store platform not ready yet (the owner 17 Nov)
      if (p.id === 'woo') out.push(Button({ type: p.status === 'متصل' ? 'default' : 'primary', size: 'sm', label: p.status === 'متصل' ? 'الإعدادات' : 'ربط', attrs: { 'data-integ-open': p.id }, onClick: () => { st.integ = 'woo'; R(); window.scrollTo(0, 0); } }));
      else if (p.waCh) { // 0214: a WhatsApp number after WhatsApp 1
        const on = p.status === 'متصل' || !!p.paused;
        out.push(p.leaving ? h('button', { type: 'button', class: 'btn btn-sm', disabled: true, 'data-wa-leaving': p.waCh }, WA_LEAVING) // «ربط» now would find the old session still there
          : on ? Button({ size: 'sm', type: 'text', label: 'إلغاء الربط', attrs: { 'data-wa-unlink': p.waCh }, onClick: () => waUnlink(p) })
          : Button({ type: 'primary', size: 'sm', label: 'ربط', attrs: { 'data-wa-link': p.waCh }, onClick: () => waLink(p) }));
        out.push(Button({ size: 'sm', type: 'text', label: 'تعديل', attrs: { 'data-wa-edit': p.waCh }, onClick: () => waNumEdit(p.waCh) }));
        // 0219: a number linked by QR — its old conversations (one ask at a time)
        if (p.waKind === 'qr' && p.status === 'متصل' && !(p.waHist && (p.waHist.state === 'asked' || p.waHist.state === 'loading'))) out.push(Button({ size: 'sm', type: 'text', label: 'تحميل المحادثات القديمة', attrs: { 'data-wa-history': p.waCh }, onClick: () => waHistory(p) }));
        if (!on && !p.leaving && isExtraWa(p.waCh)) out.push(Button({ size: 'sm', type: 'text', label: 'حذف الرقم', attrs: { 'data-wa-remove': p.waCh }, onClick: () => waNumRemove(p) }));
      }
      else if (p.id === 'messenger' || p.id === 'instagram' || p.id === 'wa') { // decision 12: the channels link here
        const on = p.status === 'متصل' || !!p.paused;
        // 2026-12-19-wa1-qr.md decisions 1 and 2: WhatsApp 1 asks Meta or QR at link time like every number, and linked by QR its
        // «إلغاء الربط» ends the bridge's session (Meta's unlink is cs-whatsapp's)
        const w1 = p.id === 'wa' ? wa1Of(p) : null;
        out.push(p.leaving ? h('button', { type: 'button', class: 'btn btn-sm', disabled: true, 'data-wa-leaving': 'wa1' }, WA_LEAVING)
          : on ? Button({ size: 'sm', type: 'text', label: 'إلغاء الربط', attrs: { 'data-integ-unlink': p.id }, onClick: () => (w1 && w1.waKind === 'qr' ? waUnlink(w1) : unlinkMeta(p)) })
          : Button({ type: 'primary', size: 'sm', label: 'ربط', attrs: { 'data-integ-connect': p.id }, onClick: () => (w1 ? waLink(w1) : linkMeta(p)) }));
        if (p.id === 'wa') out.push(Button({ size: 'sm', type: 'text', label: 'تعديل', attrs: { 'data-wa-edit': 'wa1' }, onClick: () => waNumEdit('wa1') })); // 0214: its role and name
      } else if (p.kind === 'social') out.push(K.Tag('neutral', 'مفيش ربط'));
      else if (p.kind === 'ads') { // decision 12: the ad accounts link here (the marketing page's own popup)
        const k = adsKeyOf(p); const on = p.status !== 'غير متصل';
        out.push(Button({ type: on ? 'default' : 'primary', size: 'sm', label: on ? 'عدّل البيانات' : 'ربط', attrs: { 'data-integ-connect': p.id }, onClick: () => { if (adsUI()) adsUI().popup(k, () => loadLinks(true)); } }));
        if (on) out.push(Button({ size: 'sm', type: 'text', label: 'إلغاء الربط', attrs: { 'data-integ-unlink': p.id }, onClick: () => { if (adsUI()) adsUI().unlink(k, () => loadLinks(true)); } }));
      }
      else if (p.secret) { out.push(Button({ type: p.status === 'متصل' ? 'default' : 'primary', size: 'sm', label: p.status === 'متصل' ? 'غيّر المفتاح' : CONNECT_OF[p.id] || 'ربط', attrs: { 'data-integ-connect': p.id }, onClick: () => connect(p) })); if (p.link && p.link.ready) { out.push(Button({ type: 'text', size: 'sm', label: 'اختبار', attrs: { 'data-integ-test': p.id }, onClick: () => testLink(p) })); out.push(Button({ type: 'text', size: 'sm', label: 'فصل', attrs: { 'data-integ-unlink': p.id }, onClick: () => disconnect(p) })); } }
      if (p.id === 'magnific' && p.bridge && p.bridge.configured) out.push(p.bridge.linked ? Button({ type: 'text', size: 'sm', label: 'إلغاء ربط حساب الموقع', attrs: { 'data-integ-bridge-unlink': '' }, onClick: unlinkBridge })
        : Button({ size: 'sm', label: 'اربط حساب الموقع (الجسر)', attrs: { 'data-integ-bridge': '' }, onClick: linkBridge }));
      // decision 11: «إيقاف مؤقت» for a linked platform, «كمّل» while paused
      const pk = pauseKeyOf(p);
      if (pk && p.paused) out.push(Button({ type: 'primary', size: 'sm', label: 'كمّل', attrs: { 'data-integ-resume': p.id }, onClick: () => setPause(pk, null, p.name) }));
      else if (pk && p.status !== 'غير متصل') out.push(Button({ type: 'text', size: 'sm', label: 'إيقاف مؤقت', attrs: { 'data-integ-pause': p.id }, onClick: () => pauseForm(p, pk) }));
      return out;
    };
    return [h('div', { class: 'cards' }, read ? K.Stat('منصات متصلة', con, 'من ' + I.length, I.filter((x) => x.status === 'متصل').map((x) => x.short || x.name).join(' · ')) : K.Stat('منصات متصلة', '—', '', 'بنشوف حالتها…'), read ? K.Stat('منصات بها خطأ', err, 'من ' + (con + err) + ' متصلة', I.filter((x) => String(x.status).startsWith('خطأ')).map((x) => x.name).join('، ') || '—') : K.Stat('منصات بها خطأ', '—', '', 'بنشوف حالتها…'), K.Stat('محرك التنبيهات', LINKS.conns && LINKS.conns.notify && !LINKS.conns.notify.down && LINKS.conns.notify.last ? 'شغّال' : '—', LINKS.conns && LINKS.conns.notify && LINKS.conns.notify.last ? 'آخر تشغيلة ' + ago(LINKS.conns.notify.last.at) : 'لسه ما اتشغّلش', '')),
      h('div', { class: 'integ-tabs', 'data-itabs': '' }, tabs),
      tab === 'ship' && window.IBShipCos ? window.IBShipCos.view({ redraw: R, bosta: I.find((x) => x.id === 'bosta') }) : K.Section(tabLabel, h('div', { class: 'integ-grid' }, tab === 'ai' && window.IBTestModeCard ? window.IBTestModeCard.card(R) : null, inTab.length ? inTab.map((p) => h('div', { class: 'card integ', 'data-integ': p.id }, h('div', { class: 'integ-h' }, h('span', { class: 'vlogo vlogo-md' }, p.letter), h('div', null, h('b', null, p.name), h('div', { class: 't-small help' }, p.desc)), K.Tag(tagFor(p.status), p.status)),
        p.conn ? h('div', { class: 'integ-conn' }, K.Tag('neutral', 'ربط: ' + p.conn), p.link && p.link.fields && Object.keys(p.link.fields).length ? K.Tag('neutral', Object.keys(p.link.fields).filter((k) => SECRETISH.includes(k)).map((k) => p.link.fields[k]).join(' · ')) : null) : null,
        h('div', { class: 't-small' }, p.last), h('div', { class: 'acts-inline start' }, actions(p)))) : read ? K.Empty('مفيش منصات في التاب ده', '') : U.InlineNote({ children: 'بنحمّل حالة المنصات…' })),
        [Button({ type: 'text', size: 'sm', label: 'حدّث الحالة', attrs: { 'data-integ-refresh': '' }, onClick: () => loadLinks(true) }), tab === 'wa' ? Button({ type: 'primary', size: 'sm', icon: 'plus', label: 'رقم واتساب', attrs: { 'data-wa-add': '' }, onClick: waNumAdd }) : null, tab === 'ai' || tab === 'site' ? Button({ type: 'primary', size: 'sm', icon: 'plus', label: tab === 'ai' ? 'ربط أداة أو سيرفر MCP' : 'ربط منصة تانية', attrs: { 'data-integ-add': tab }, onClick: () => addIntegration(tab) }) : null].filter(Boolean), { sub: SUBS[tab] })];
  }
  function fieldInputs(secret, f, e, set, link) {
    return fieldsOfName(secret).map((k) => {
      if (k === 'push') return K.Switch({ id: 'lk-push', label: 'السماح للسيستم بالكتابة على الموقع (WOO_PUSH_ENABLED)', hint: 'مقفول = قراءة بس', checked: f.push === true || f.push === '1', onChange: (v) => set('push', v, true) });
      if (k === 'conn') return K.field.select('conn', FIELD_LABELS.conn, ['API', 'MCP', 'OAuth'], f, e, set, { required: true });
      if (k === 'desc') return K.field.area('desc', FIELD_LABELS.desc, f, e, set, { rows: 2 });
      // the noon service account is a .json file: the field keeps its text, and the button beside it reads the file into the field
      if (k === 'sa_json' && secret === 'noon') {
        const file = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
        file.addEventListener('change', () => {
          const one = file.files && file.files[0]; if (!one) return;
          const rd = new FileReader();
          rd.onload = () => { const text = String(rd.result || '').slice(0, 16000); set('sa_json', text); const box = file.closest('.field'); const ta = box && box.querySelector('textarea'); if (ta) ta.value = text; };
          rd.readAsText(one);
        });
        return h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'ملف الـ service account (.json)'),
          h('div', { class: 'acts-inline' }, Button({ type: 'default', size: 'sm', label: 'ارفع ملف الـ JSON', onClick: () => file.click() }), file),
          K.field.area('sa_json', '', f, e, set, { rows: 3, dir: 'ltr' }));
      }
      const tail = link && link.fields && link.fields[k]; const sec = SECRETISH.includes(k);
      return K.field.text(k, (LABEL_OF[secret] || {})[k] || FIELD_LABELS[k] || k, f, e, set, { dir: k === 'name' || k === 'desc' ? undefined : 'ltr', type: sec ? 'password' : 'text', placeholder: sec && tail ? 'محفوظ (' + tail + ') — سيبه فاضي لو مش هتغيّره' : (k === 'url' ? 'https://…' : ''), help: sec ? 'بيتحفظ في الخزنة ومابيظهرش تاني' : undefined });
    });
  }
  function connect(p) {
    const secret = p.secret; if (!secret) return; const link = p.link; const v0 = {}; fieldsOfName(secret).forEach((k) => { v0[k] = k === 'push' ? !!(link && link.fields && (link.fields.push === true || link.fields.push === '1')) : (link && link.fields && !SECRETISH.includes(k) ? link.fields[k] || '' : ''); });
    K.form({ title: link && link.ready ? 'تعديل ربط ' + p.name : CONNECT_OF[p.id] ? CONNECT_OF[p.id] + ' — ' + p.name : 'ربط ' + p.name, values: v0, note: U.InlineNote({ children: (KEY_HOWTO[secret] ? KEY_HOWTO[secret] + ' ' : '') + 'المفاتيح بتتحفظ في خزنة Supabase (Vault) ومابتظهرش تاني — بيتعمل اختبار اتصال بعد الحفظ.' }),
      fields: (f, e, set) => fieldInputs(secret, f, e, set, link),
      submitLabel: 'حفظ واختبار', submit: async (f, md) => { const fields = {}; Object.keys(f).forEach((k) => { if (f[k] !== '' && f[k] != null) fields[k] = typeof f[k] === 'boolean' ? f[k] : String(f[k]); }); const r = await SETT().setSecret(secret, fields); if (!r.ok) { K.toast(r.message || 'تعذّر الحفظ', 'error'); return; } md.close(); K.toast(r.test ? (r.test.ok ? 'اتربط ' + p.name + ' · ' + (r.test.account || 'الاختبار نجح') : 'اتحفظ المفتاح بس الاختبار فشل — راجعه') : 'اتحفظ ' + p.name, r.test && r.test.ok === false ? 'error' : 'success'); loadLinks(true); } });
  }
  async function etsyLink() {
    const r = await SETT().etsyStart(location.origin + '/thirdparty-callback.html');
    if (!r.ok || !r.url) { K.toast(r.message || 'الربط مافتحش — جرّب تاني', 'error'); return; }
    location.href = r.url;
  }
  async function testLink(p) { if (!p.secret) return; const r = await SETT().testSecret(p.secret); if (!r.ok) return fail(r, 'الاختبار'); const t = r.test || {}; K.toast(t.ok ? 'الاتصال سليم' + (t.account ? ' · ' + t.account : '') : 'الاختبار فشل — راجع المفاتيح', t.ok ? 'success' : 'error'); loadLinks(true); }
  function disconnect(p) { if (!p.secret) return; K.confirm({ title: 'فصل ' + p.name + '؟', text: 'المفتاح هيتمسح من الخزنة والأدوات اللي بتعتمد عليه هتقول «مش مربوط» لحد ما تربطه تاني.', okType: 'danger', okLabel: 'فصل', onOk: async () => { const r = await SETT().unlink(p.secret); if (!r.ok) return fail(r, 'الفصل'); K.toast('اتفصل ' + p.name); loadLinks(true); } }); }
  function addIntegration(kind) {
    const isAi = kind === 'ai';
    K.form({ title: isAi ? 'ربط أداة أو سيرفر MCP' : 'ربط منصة تانية', values: { name: '', conn: isAi ? 'MCP' : 'API', key: '', url: '', desc: '' },
      note: U.InlineNote({ children: isAi ? 'سيرفر MCP: السيستم بيتصل بيه بلينك وتوكن وبيستعمل أدواته. أداة بـ API: المفتاح بيتحفظ في الخزنة.' : 'المفتاح بيتحفظ مشفّر في الخزنة ومابيظهرش تاني.' }),
      fields: (f, e, set) => [K.field.text('name', 'اسم الأداة', f, e, set, { required: true, maxlength: 60, placeholder: isAi ? 'مثلاً: Notion' : 'مثلاً: Runway' }),
        K.Radios({ label: 'طريقة الربط', name: 'integ-conn', value: f.conn, required: true, options: [{ value: 'MCP', label: 'MCP', hint: 'سيرفر MCP — لينك + توكن' }, { value: 'API', label: 'API Key', hint: 'مفتاح من حساب الأداة' }, { value: 'OAuth', label: 'OAuth', hint: 'بيتسجل بس — الربط من الأداة' }], onChange: (v) => set('conn', v, true) }),
        f.conn === 'MCP' || f.conn === 'OAuth' ? K.field.text('url', f.conn === 'MCP' ? 'لينك سيرفر MCP' : 'رابط الأداة', f, e, set, { required: f.conn === 'MCP', dir: 'ltr', placeholder: 'https://…' }) : null,
        K.field.text('key', f.conn === 'MCP' ? 'التوكن (اختياري)' : 'مفتاح API', f, e, set, { required: f.conn === 'API', dir: 'ltr', type: 'password' }),
        U.Textarea({ id: 'integ-desc', label: 'بتستعمله في إيه؟', value: f.desc, rows: 2, placeholder: 'اختياري — يظهر تحت اسم الأداة', onInput: (v) => set('desc', v) })],
      validate: (f) => { const e = K.req(f, ['name']); if (f.conn === 'MCP' && !/^https:\/\/.+/.test(String(f.url || ''))) e.url = 'اكتب لينك السيرفر كامل بـ https://'; if (f.conn === 'API' && !String(f.key || '').trim()) e.key = 'اكتب المفتاح'; return e; },
      submitLabel: 'ربط واختبار', submit: async (f, md) => {
        const slug = String(f.name).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || Date.now().toString(36); const base = /^[a-z0-9]/.test(slug) ? slug : 'x' + slug;
        const secret = f.conn === 'MCP' ? 'mcp_' + base : 'custom_' + base;
        const fields = f.conn === 'MCP' ? { name: f.name.trim(), url: f.url.trim(), ...(f.key ? { token: f.key.trim() } : {}) } : { name: f.name.trim(), conn: f.conn, ...(f.key ? { key: f.key.trim() } : {}), ...(f.url ? { url: f.url.trim() } : {}), ...(f.desc ? { desc: f.desc.trim() } : {}) };
        const r = await SETT().setSecret(secret, fields); if (!r.ok) { K.toast(r.message || 'تعذّر الربط', 'error'); return; } md.close(); K.toast(r.test ? (r.test.ok ? 'اتربطت ' + f.name.trim() + (r.test.account ? ' · ' + r.test.account : '') : 'اتحفظت بس الاختبار فشل') : 'اتحفظت ' + f.name.trim(), r.test && r.test.ok === false ? 'error' : 'success'); st.itab = kind; loadLinks(true); } });
  }
  function wooPage() {
    const p = C.integrations.find((x) => x.id === 'woo') || { name: 'WooCommerce', status: 'غير متصل', link: null }; const link = p.link; const F = link && link.fields ? link.fields : {};
    const f = st.wooDraft || (st.wooDraft = { url: F.url || '', ck: '', cs: '', wp_user: F.wp_user || '', wp_app_password: '', push: F.push === true || F.push === '1' });
    const txt = (k, label, opts) => U.TextInput(Object.assign({ id: 'w-' + k, label, value: f[k], dir: 'ltr', onInput: (v) => { f[k] = v; } }, opts || {}));
    const probe = st.wooProbe;
    const run = async (confirm) => {
      const fields = {}; Object.keys(f).forEach((k) => { if (f[k] !== '' && f[k] != null) fields[k] = typeof f[k] === 'boolean' ? f[k] : String(f[k]); });
      st.wooBusy = true; R(); const r = await SETT().wooSet(fields, confirm); st.wooBusy = false;
      if (!r.ok) { st.wooProbe = { ok: false, error: r.message || r.reason }; R(); K.toast(r.message || 'الاتصال فشل', 'error'); return; }
      if (!confirm) { st.wooProbe = Object.assign({ ok: true }, r.body && r.body.probe ? r.body.probe : {}); R(); K.toast('الاتصال نجح — أكّد الحفظ'); return; }
      st.wooProbe = null; st.wooDraft = null; K.toast('اتحفظت مفاتيح الموقع', 'success'); LOGV('settings.integration.connect', 'WooCommerce'); loadLinks(true); R();
    };
    return [h('div', { class: 'toolbar' }, Button({ type: 'text', label: '‹ الربط بالمنصات', onClick: () => { st.integ = null; st.wooDraft = null; st.wooProbe = null; R(); } }), h('b', null, 'WooCommerce'), K.Tag(tagFor(p.status), p.status)),
      K.Section('الاتصال', [K.two(txt('url', 'رابط المتجر', { required: true, placeholder: 'https://ibtekr.club' }), txt('ck', 'Consumer key', { type: 'password', placeholder: F.ck ? 'محفوظ (' + F.ck + ') — سيبه فاضي لو مش هتغيّره' : 'ck_…' })),
        K.two(txt('cs', 'Consumer secret', { type: 'password', placeholder: F.cs ? 'محفوظ (' + F.cs + ')' : 'cs_…' }), txt('wp_user', 'مستخدم WordPress (رفع الصور)', { placeholder: 'اختياري' })),
        K.two(txt('wp_app_password', 'باسورد التطبيق (WordPress)', { type: 'password', placeholder: F.wp_app_password ? 'محفوظ (' + F.wp_app_password + ')' : 'xxxx xxxx xxxx xxxx' }), h('div', { style: 'padding-top:26px' }, K.Switch({ id: 'w-push', label: 'السماح بالكتابة على الموقع', hint: 'الحالات والمنتجات وبيانات المتجر — مقفول = قراءة بس', checked: !!f.push, onChange: (v) => { f.push = v; R(); } }))),
        probe ? U.InlineNote({ kind: probe.ok ? 'success' : 'error', children: probe.ok ? 'الاتصال نجح' + (probe.account ? ' · ' + probe.account : '') + ' — اضغط «احفظ المفاتيح» عشان تتحفظ.' : 'الاتصال فشل: ' + (probe.error || '—') }) : null,
        h('div', { class: 'acts-inline start' }, Button({ size: 'sm', label: 'اختبار الاتصال', disabled: !!st.wooBusy, attrs: { 'data-woo-test': '' }, onClick: () => run(false) }), Button({ type: 'primary', size: 'sm', label: 'احفظ المفاتيح', disabled: !!st.wooBusy || !probe || !probe.ok, attrs: { 'data-woo-save': '' }, onClick: () => run(true) }),
          link && link.ready ? Button({ type: 'danger', size: 'sm', label: 'فصل الموقع', onClick: () => disconnect(p) }) : null)], null, { sub: 'المفاتيح من WooCommerce › الإعدادات › متقدم › REST API (قراءة/كتابة) — بتتجرب الأول وبتتحفظ في الخزنة بعد التأكيد · تغيير رابط الموقع بيشيل المفاتيح القديمة' }),
      K.Section('خريطة الحالات', U.Table({ headers: ['حالة WooCommerce', 'حالة السيستم', 'الاتجاه'], rows: C.orderStatuses.map((s) => [h('code', { dir: 'ltr' }, s[2]), K.Tag(s[1], s[0]), '⇄']) }), null, { sub: 'الخريطة ثابتة في السيستم (status_map) — عرض بس' })];
  }
  function setIntegration() { loadLinks(true); }

  // ---------- the settings from the developer's chat (docs/superpowers/plans/2026-11-29-settings-chat.md decision 5) ----------
  // the same buttons the cards have (actions above), each with the mode it is: «ربط» add · «تعديل» edit · «فصل» delete; nothing here is
  // written — each act opens the popup its button opens (a confirmation where the page asks none: «كمّل», «اختبار», a member's role)
  function chatActs(p) {
    const out = []; const add = (id, label, hint, mode) => out.push({ id, label, hint, mode });
    if (p.soon || p.leaving) return out;
    const on = p.status !== 'غير متصل'; const ready = !!(p.link && p.link.ready);
    if (p.id === 'woo') { add('woo', ready ? 'الإعدادات والمفاتيح' : 'ربط الموقع', 'صفحة ربط الموقع جوه الإعدادات — المفاتيح بتتجرب الأول', ready ? 'edit' : 'add');
      if (ready) add('unlink', 'فصل الموقع', 'المفاتيح بتتمسح والمزامنة بتقف', 'delete'); }
    else if (p.id === 'messenger' || p.id === 'instagram' || p.id === 'wa') { const linked = p.status === 'متصل' || !!p.paused;
      if (linked) add('unlink', 'إلغاء الربط', p.id === 'wa' ? 'الرسايل الجديدة مش هتوصل السيستم — الموبايل بيفضل شغّال' : 'ماسنجر وإنستجرام مع بعض (نفس الصفحة)', 'delete');
      else add('oauth', 'ربط', p.id === 'wa' ? 'بيسألك: على Meta (رسمي) ولا بالـ QR' : 'من صفحة فيسبوك — بتختار الصفحة وتوافق', 'add'); }
    else if (p.kind === 'social') return out; // TikTok: no messages API
    else if (p.kind === 'ads') { add('ads', on ? 'عدّل البيانات' : 'ربط', 'بيانات حساب الإعلانات — نفس بوب أب «التسويق»', on ? 'edit' : 'add');
      if (on) add('unlink', 'إلغاء الربط', 'الأرقام اللي اتقرت بتفضل', 'delete'); }
    else if (p.secret) { add('key', p.status === 'متصل' ? 'غيّر المفتاح' : 'ربط', 'المفتاح بيتحفظ في الخزنة ومابيظهرش تاني', ready ? 'edit' : 'add');
      if (ready) { add('test', 'اختبار الاتصال', 'بيكلّم ' + p.name + ' بالمفتاح المحفوظ', 'edit'); add('unlink', 'فصل', 'المفتاح بيتمسح من الخزنة', 'delete'); } }
    if (p.id === 'magnific' && p.bridge && p.bridge.configured) { if (p.bridge.linked) add('bridgeOff', 'إلغاء ربط حساب الموقع', 'الرفع بيرجع للطابور', 'delete'); else add('bridge', 'اربط حساب الموقع (الجسر)', 'من صفحة Magnific', 'add'); }
    const pk = pauseKeyOf(p);
    if (pk && p.paused) add('resume', 'كمّل', 'موقوف لحد ' + untilLabel(p.paused), 'edit');
    else if (pk && on) add('pause', 'إيقاف مؤقت', 'ساعة · يوم · أسبوع · لحد تاريخ', 'edit');
    return out;
  }
  let chatLinksAt = 0; // a read the chat asked for — once in 10 seconds at most while it fails
  function chatIntegrations() {
    if (!isAdminMe()) return [];
    if (!LINKS.at) { if (Date.now() - chatLinksAt > 10000) { chatLinksAt = Date.now(); loadLinks(); } return null; }
    return C.integrations.filter((p) => !p.soon).map((p) => ({ id: p.id, name: p.name, kind: p.kind || 'site', status: p.status, last: p.last || '', acts: chatActs(p) })).filter((p) => p.acts.length);
  }
  function integrationAct(id, act, o) {
    const opt = o || {}; if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    if (act === 'new') { addIntegration(opt.tab === 'ai' ? 'ai' : 'site'); return ''; }
    const p = C.integrations.find((x) => x.id === id); if (!p) return 'المنصة دي مش ظاهرة عندي دلوقتي — جرّب تاني';
    if (!chatActs(p).some((a) => a.id === act)) return 'الفعل ده مش متاح للمنصة دي دلوقتي — حالتها اتغيّرت';
    const pk = pauseKeyOf(p); const done = () => loadLinks(true);
    if (act === 'key') { connect(p); return ''; }
    if (act === 'test') { K.confirm({ title: 'اختبار اتصال ' + p.name, text: 'السيستم هيكلّم ' + p.name + ' بالمفتاح المحفوظ ويقولك النتيجة — مفيش حاجة بتتغيّر.', okLabel: 'اختبر الاتصال', onOk: () => testLink(p) }); return ''; }
    if (act === 'unlink') { if (p.id === 'wa' && p.wa1Kind === 'qr') waUnlink(wa1Of(p)); else if (p.id === 'messenger' || p.id === 'instagram' || p.id === 'wa') unlinkMeta(p); else if (p.kind === 'ads') { if (!adsUI()) return 'بوب أب حسابات الإعلانات مش جاهز — جرّب تاني'; adsUI().unlink(adsKeyOf(p), done); } else disconnect(p); return ''; }
    if (act === 'ads') { if (!adsUI()) return 'بوب أب حسابات الإعلانات مش جاهز — جرّب تاني'; adsUI().popup(adsKeyOf(p), done); return ''; }
    if (act === 'oauth') {
      if (p.id === 'wa') { waLink(wa1Of(p)); return ''; } // WhatsApp 1: the card's own popup — Meta or QR (2026-12-19-wa1-qr.md decision 5)
      K.confirm({ title: 'ربط ' + p.name, text: 'هتروح لصفحة فيسبوك تختار الصفحة وتوافق على الصلاحيات، وبعدها بترجع لـ «الإعدادات › الربط بالمنصات».',
        okLabel: 'ابدأ الربط', onOk: () => linkMeta(p) }); return ''; }
    if (act === 'bridge') { K.confirm({ title: 'ربط حساب Magnific', text: 'هتروح لصفحة Magnific تسجّل الدخول بحساب الموقع وتوافق، وبعدها بترجع للسيستم.', okLabel: 'ابدأ الربط', onOk: linkBridge }); return ''; }
    if (act === 'bridgeOff') { unlinkBridge(); return ''; }
    if (act === 'pause' && pk) { pauseForm(p, pk); return ''; }
    if (act === 'resume' && pk) { K.confirm({ title: 'تكمّل ' + p.name + '؟', text: 'هيرجع يشتغل على طول — المزامنة والإرسال بيرجعوا زي ما كانوا.', okLabel: 'كمّل', onOk: () => setPause(pk, null, p.name) }); return ''; }
    if (act === 'woo') return 'page'; // its page inside the settings — the chat shows the link (openWoo)
    return 'ماقدرتش أفتحه';
  }
  // the roles and the members as the chat lists them (the settings page's own — hydrateRoles / IBDirectory)
  function chatRoles() {
    if (!isAdminMe()) return []; if (!hydrated) { const S0 = SETT(); if (S0 && S0.data.loaded) hydrateAll(); else { if (S0) S0.ensure().then(() => { hydrateAll(); document.dispatchEvent(new Event('ib:settings-links')); }); return null; } }
    return live().map(([r, ci]) => ({ name: r, admin: ci === 0, members: S.members.filter((m) => m.role === r).length,
      levels: Object.fromEntries(PLEVELS.map(([lv]) => [lv, S.members.filter((m) => m.role === r && memberLevel(m) === lv).length])) }));
  }
  function chatMembers() {
    if (!isAdminMe()) return []; const me = (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null) || {};
    return S.members.filter((m) => m.id !== 'M01' && m.uid && m.status !== 'invited').map((m) => ({ code: m.id, name: m.name, role: m.role, level: memberLevel(m),
      extra: Array.isArray(m.extraRoles) ? m.extraRoles.length : 0, status: m.status, self: m.uid === me.id, admin: roleIdOf(m.role) === 'admin' }));
  }
  function roleAdd(pre) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    // «بوب أب الدور ثم مصفوفة صلاحياته»: once made, its popup on «الصلاحيات» (the employee level — a new role starts there)
    customRole(Object.assign({}, pre || {}, { then: (nm) => setTimeout(() => { if (allNames().includes(nm)) { setPLevel('employee'); rolePopup(nm, roleIndex(nm), { tab: 'perms' }); } }, 0) }));
    return '';
  }
  function roleOpen(name, o) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس'; if (!liveNames().includes(name)) return 'الدور ده مش موجود — يمكن اتغيّر اسمه';
    const x = o || {}; if (x.level && roleIdOf(name) !== 'admin') setPLevel(x.level);
    rolePopup(name, roleIndex(name), { tab: x.tab || 'info' }); return '';
  }
  function roleDeleteOpen(name) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس'; if (!liveNames().includes(name) || roleIdOf(name) === 'admin') return 'الدور ده مايتحذفش';
    deleteRole(name, roleIndex(name)); return '';
  }
  function memberAct(code, act, x) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    const m = S.members.find((y) => y.id === code); if (!m || !uidOf(m)) return 'العضو ده مش ظاهر عندي دلوقتي'; if (m.id === 'M01') return 'المالك مايتعدّلش من هنا';
    const ex = x || {}; const me = (window.IBDirectory && window.IBDirectory.me ? window.IBDirectory.me() : null) || {};
    if (act === 'role') { const to = String(ex.role || ''); const id = roleIdOf(to); if (!id || isRemoved(to)) return 'الدور ده مش موجود'; if (to === m.role) return 'ده دوره دلوقتي';
      K.confirm({ title: 'تغيير دور ' + m.name, text: m.role + ' ← ' + to + ' — صلاحياته بتبقى صلاحيات «' + to + '» بمستواه، والصلاحيات المخصصة ليه بتفضل زي ما هي.', okLabel: 'غيّر الدور',
        onOk: async () => { const r = await SETT().setMemberRole(uidOf(m), id); if (!r.ok) { fail(r, 'تغيير الدور'); return; } const old = m.role; m.role = to;
          if (Array.isArray(m.extraRoles)) { m.extraRoles = m.extraRoles.filter((y) => y !== id); m.extraRoleNames = (m.extraRoleNames || []).filter((y) => y !== to); }
          K.logEvent('settings.member.role', m.name + ': ' + old + ' ← ' + to); K.toast('دور ' + m.name + ' بقى ' + to, 'success'); if (window.IBPages.current === 'settings') R(); } });
      return ''; }
    if (act === 'level') { const lv = String(ex.level || ''); if (!PLEVELS.some(([l]) => l === lv)) return 'المستوى ده مش موجود'; if (roleIdOf(m.role) === 'admin') return 'الأدمن مالوش مستويات';
      K.confirm({ title: 'مستوى ' + m.name, text: levelName(memberLevel(m)) + ' ← ' + levelName(lv) + ' — بياخد صلاحيات «' + levelName(lv) + '» في دوره «' + m.role + '».', okLabel: 'غيّر المستوى',
        onOk: async () => { const old = memberLevel(m); const r = await SETT().setMemberLevel(uidOf(m), lv); if (!r.ok) { fail(r, 'تغيير المستوى'); return; } m.level = lv;
          K.toast('مستوى ' + m.name + ': ' + levelName(old) + ' ← ' + levelName(lv), 'success'); if (window.IBPages.current === 'settings') R(); } });
      return ''; }
    if (act === 'extra') { editExtraRoles(m); return ''; }
    if (act === 'perms') { customPerms(m); return ''; }
    if (act === 'alerts') { memberAlerts(m); return ''; }
    if (act === 'chans') { memberChans(m); return ''; }
    if (m.uid === me.id && (act === 'suspend' || act === 'activate' || act === 'delete')) return 'مينفعش على نفسك';
    if (act === 'suspend') { if (m.status === 'suspended') return 'العضو ده موقوف أصلًا'; suspend(m); return ''; }
    if (act === 'activate') { if (m.status !== 'suspended') return 'العضو ده شغّال أصلًا';
      K.confirm({ title: 'إعادة تفعيل ' + m.name + '؟', text: 'هيقدر يدخل السيستم تاني بدوره وصلاحياته.', okLabel: 'فعّل', onOk: () => suspend(m) }); return ''; }
    if (act === 'delete') { deleteMember(m); return ''; }
    return 'ماقدرتش أفتحه';
  }
  // everything the chat lists, read once (the settings, the roles, the links) — the steps say «بنحمّل…» until then
  async function chatReady() {
    const S0 = SETT(); if (!S0 || !isAdminMe()) return { ok: false };
    await S0.ensure(); if (!hydrated) hydrateAll(); await loadLinks(); return { ok: true };
  }
  function openWoo() { st.integ = 'woo'; st.sec = 'integrations'; if (window.IBPages.current === 'settings') { R(); window.scrollTo(0, 0); } else location.hash = '#settings-integrations'; }

  // ---------- phase 2 (2026-11-29-settings-chat.md decisions 8–11): the lists, the AI and the quick actions from the developer's chat ----------
  // Each list's section registers its own popups in LACT when it is drawn — the page, or the chat drawing that one section off the page
  // (a detached element of now); the chat reads its items (null while they load: its step says «بنحمّل…» and is drawn again on
  // «ib:settings-lists»), then opens the one popup — its button is the member's. Nothing here writes.
  const LACT = {};
  function listsLanded() { try { document.dispatchEvent(new Event('ib:settings-lists')); } catch (e) { /* old browser */ } }
  // a name told in the chat: the popup's English or Arabic box, by its letters
  const preLang = (name) => { const t = String(name || '').trim(); return !t ? {} : /[؀-ۿ]/.test(t) ? { ar: t } : { en: t }; };
  // «رجّع الاسم الأصلي» from the chat: its confirmation (the row's menu does it at once)
  const revertAsk = (shown, orig, run) => K.confirm({ title: 'ترجّع «' + shown + '» لاسمه الأصلي؟', text: 'هيرجع يظهر «' + orig + '» في الصفحات والفلاتر.', okLabel: 'رجّع الاسم', onOk: run });
  // what each list takes: «+ إضافة» (add), a removal (del) — the fixed ones are renamed only, the side menu has its own acts
  const LIST_ADD = ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'maker', 'stop', 'categories', 'styles', 'materials', 'invRemove', 'csTags', 'expenses', 'subKinds']; // 0178: maker = a follow-up label
  const LIST_DEL = ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'maker', 'stop', 'categories', 'materials', 'brands', 'invRemove', 'csTags', 'expenses', 'subKinds'];
  const setReady = () => { const S0 = SETT(); if (S0 && S0.data && S0.data.loaded) return true; if (S0 && S0.ensure) S0.ensure().then(listsLanded, listsLanded); return false; };
  function chatLists() {
    if (!isAdminMe()) return []; if (!setReady()) return null;
    return GROUPS_L.map((g) => ({ id: g[0], name: gName(g), lists: g[3].map((id) => ({ id, label: (LIST_TABS.find((t) => t.id === id) || {}).label || id, count: listCount(id),
      add: LIST_ADD.includes(id), del: LIST_DEL.includes(id), fixed: !FREE_L.includes(id) })) }));
  }
  const itemsAt = {}; // a list's items a moment ago — one draw of the chat asks the same list several times
  function chatListItems(id) {
    if (!isAdminMe()) return []; if (!setReady()) return null;
    if (id === 'categories') { const V = window.IBVendors; if (V && V.state && V.state() !== 'ready') { if (V.state() === 'idle' && V.load) V.load(); return null; } }
    const memo = itemsAt[id]; if (memo && Date.now() - memo.at < 800) return memo.items;
    listSec(id); const A = LACT[id]; if (!A) return []; if (A.ready && !A.ready()) return null;
    const items = A.items(); itemsAt[id] = { at: Date.now(), items }; return items;
  }
  function chatListBases(id) { listSec(id); const A = LACT[id]; return A && A.bases ? A.bases() : []; }
  function listAct(id, act, v, x) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    if (id === '__group') { const g = GROUPS_L.find((y) => y[0] === v); if (!g) return 'القسم ده مش موجود'; renameGroup(g, x && x.name); return ''; }
    delete itemsAt[id]; listSec(id); const A = LACT[id]; if (!A || typeof A[act] !== 'function') return 'ماقدرتش أفتحه';
    if (A.ready && !A.ready()) return 'القايمة لسه بتتحمّل — جرّب تاني';
    if (act !== 'add' && !A.items().some((y) => String(y.v) === String(v) && y.acts.includes(act))) return 'العنصر ده اتغيّر — جرّب تاني';
    const r = act === 'add' ? A.add(x || {}) : A[act](v, x || {}); return typeof r === 'string' ? r : '';
  }
  // the AI: the assistants and their rules and skills (IBMarketing — read once, null until then), the providers (once the links are
  // read), the routing (the row «ai»), the instructions' templates (the page's draft — a link to their page, which saves by «احفظ»)
  let agLoading = false;
  function agentsNow() {
    const M = MKA(); if (!M || !M.agentsNow) return []; const reg = M.agentsNow(); const kbl = M.kbListNow ? M.kbListNow() : [];
    if (reg && kbl) return reg;
    if (!agLoading) { agLoading = true; const done = () => { agLoading = false; listsLanded(); }; Promise.all([M.agents(true), M.kbList ? M.kbList(true) : null]).then(done, done); }
    return null;
  }
  function chatAgents() { if (!isAdminMe()) return []; const reg = agentsNow(); return reg ? reg.map((x) => ({ id: x.id, name: x.name, builtin: !!x.builtin, archived: !!x.archived })) : null; }
  function chatKb(kind) {
    if (!isAdminMe() || !KB_WORD[kind]) return []; const reg = agentsNow(); if (!reg) return null;
    const M = MKA(); kbAllSec(kind, (M.kbListNow && M.kbListNow()) || [], reg.filter((x) => !x.archived)); return KBACT[kind] ? KBACT[kind].items() : [];
  }
  function chatProviders() {
    if (!isAdminMe()) return null; if (!LINKS.at) { if (Date.now() - chatLinksAt > 10000) { chatLinksAt = Date.now(); loadLinks(); } return null; }
    const AIR = window.IBAIRouting; const ai = SETT().section('ai') || {}; const P = ai.providers && typeof ai.providers === 'object' ? ai.providers : {};
    return { auto: !AIR || AIR.routingOf(ai).mode === 'auto', kinds: Object.keys(PROV).filter((k) => k !== 'video' && k !== 'image' /* video tools decision 48 / 2026-12-23-ai-models-live.md decision 11: their place is their tab */).map((k) => { const d = PROV[k]; const cur = P[k] && typeof P[k] === 'object' ? P[k] : {};
      return { k, label: d.label, cur: d.options.some(([v]) => v === cur.default) ? cur.default : d.options[0][0], tools: d.tools.map(([t, tl]) => [t, tl, (cur.tools || {})[t] || '']),
        companies: d.options.map(([v, l]) => ({ id: v, name: l, live: provLive(k, v) })),
        models: (pv) => (AIR && AIR.CATALOG[k] && AIR.CATALOG[k][pv] ? AIR.CATALOG[k][pv].models.map((m) => [m, AIR.nameOf(m)]) : []) }; }) };
  }
  function providerAct(k, tool, v, model) {
    if (k === 'video') return 'أداة الفيديو بتتظبط من «الذكاء الاصطناعي › الفيديو» — الافتراضي للكامبينات الجديدة'; // video tools decision 48
    if (k === 'image') return 'منصة الصور والموديل بيتظبطوا من «الذكاء الاصطناعي › الصور» — الافتراضي لصور المنتجات وللكامبينات الجديدة'; // 2026-12-23-ai-models-live.md decision 11
    const d = PROV[k]; if (!d) return 'النوع ده مش موجود'; const tl = tool ? d.tools.find(([t]) => t === tool) : null; if (tool && !tl) return 'الأداة دي مش موجودة';
    const opt = v ? d.options.find(([x]) => x === v) : null; if (v && !opt) return 'الشركة دي مش متاحة للنوع ده'; if (v && !provLive(k, v)) return 'الشركة دي مش مربوطة — اربطها من «الربط بالمنصات» الأول';
    if (!v && !tool) return 'اختار الشركة';
    const AIR = window.IBAIRouting; const S0 = SETT(); const ai = S0.section('ai') || {}; const auto = !AIR || AIR.routingOf(ai).mode === 'auto';
    const where = d.label + (tl ? ' › ' + tl[1] : ''); const back = 'هيرجع زي اختيار القسم كله.';
    if (!auto) {
      if (v && !(AIR.CATALOG[k] && AIR.CATALOG[k][v] && AIR.CATALOG[k][v].models.includes(model))) return 'اختار الموديل';
      K.confirm({ title: 'مصدر ذكاء «' + where + '»', text: v ? opt[1] + ' — ' + AIR.nameOf(model) + ' — من أول طلب جاي.' : back, okLabel: 'احفظ', onOk: () => AIR.saveField(S0, ai, k, tool || null, v ? { provider: v, model } : null, R) });
      return '';
    }
    K.confirm({ title: 'مصدر ذكاء «' + where + '»', text: v ? opt[1] + ' — السيستم بيختار الموديل المناسب لكل طلب، من أول طلب جاي.' : back, okLabel: 'احفظ',
      onOk: async () => { const P = ai.providers && typeof ai.providers === 'object' ? JSON.parse(JSON.stringify(ai.providers)) : {}; const cur = P[k] = P[k] && typeof P[k] === 'object' ? P[k] : {};
        if (tool) { cur.tools = cur.tools && typeof cur.tools === 'object' ? cur.tools : {}; if (v) cur.tools[tool] = v; else delete cur.tools[tool]; } else cur.default = v;
        const r = await S0.save('ai', { providers: P }); if (!r.ok) return fail(r, 'حفظ مصادر الذكاء');
        LOGV('settings.ai.providers', Object.keys(P).map((x) => x + '=' + (P[x].default || 'default')).join(' · ')); K.toast('اتحفظ مصدر الذكاء', 'success'); R(); } });
    return '';
  }
  function chatRouting() {
    const AIR = window.IBAIRouting; if (!AIR || !AIR.KEYS || !isAdminMe()) return null; const ai = SETT().section('ai') || {}; const r = AIR.routingOf(ai);
    return { mode: r.mode, cmds: AIR.KEYS.map((key) => { const c = AIR.COMMANDS[key]; const own = r.tiers[key]; const sized = AIR.SIZED.includes(key);
      const levels = AIR.TIERS.filter((t) => !c.min || AIR.TIERS.indexOf(t) >= AIR.TIERS.indexOf(c.min)).map((t) => [t, AIR.TIER[t].label]);
      return { key, label: c.label, cur: sized && !own ? 'size' : AIR.tierFor(key, own), levels: sized ? [['size', 'حسب حجم الرسالة']].concat(levels) : levels }; }) };
  }
  function routingAct(act, key, tier) {
    const AIR = window.IBAIRouting; if (!AIR || !AIR.saveRouting) return 'مش متاح دلوقتي'; const S0 = SETT(); const r = AIR.routingOf(S0.section('ai') || {});
    if (act === 'mode') { const on = r.mode !== 'auto';
      K.confirm({ title: on ? 'تشغّل الاختيار التلقائي للموديل؟' : 'تقفل الاختيار التلقائي للموديل؟', text: on ? 'السيستم هيختار الموديل المناسب لكل أمر — إنت بتختار الشركة بس لكل نوع.' : 'كل نوع هيشتغل على الشركة والموديل اللي تختارهم في «مصادر الذكاء».',
        okLabel: on ? 'شغّله' : 'اقفله', onOk: () => AIR.saveRouting(S0, { mode: on ? 'auto' : 'single', tiers: r.tiers }, on ? 'auto' : 'by hand', R) });
      return ''; }
    if (act !== 'tier') return 'ماقدرتش أفتحه';
    const c = AIR.COMMANDS[key]; if (!c) return 'الأمر ده مش موجود'; if (r.mode !== 'auto') return 'الاختيار التلقائي مقفول — شغّله الأول';
    const sized = AIR.SIZED.includes(key); const own = r.tiers[key]; const cur = sized && !own ? 'size' : AIR.tierFor(key, own); if (tier === cur) return 'ده مستواه دلوقتي';
    const lab = (t) => (t === 'size' ? 'حسب حجم الرسالة' : AIR.TIER[t] ? AIR.TIER[t].label : t); if (tier !== 'size' && !AIR.TIER[tier]) return 'المستوى ده مش موجود';
    K.confirm({ title: 'مستوى «' + c.label + '»', text: lab(cur) + ' ← ' + lab(tier) + ' — من أول أمر جاي.', okLabel: 'احفظ',
      onOk: () => { const tiers = Object.assign({}, r.tiers); if (tier === 'size' || (!sized && tier === c.tier)) delete tiers[key]; else tiers[key] = tier; AIR.saveRouting(S0, { mode: r.mode, tiers }, key + '=' + tier, R); } });
    return '';
  }
  const TPL_TABS = { img: 'الصور', vid: 'الفيديو', txt: 'المحتوى' };
  function chatTemplates(T) { if (!isAdminMe() || !TPL_TABS[T]) return []; const A = S.aiRules = S.aiRules || AI_DEF(); A.sections = A.sections || AI_SECTIONS_DEF(); return (A.sections[T] || []).map((x) => ({ id: x.id, name: x.name })); }
  // «الإعدادات › الذكاء الاصطناعي» on a tab (an assistant's, a template's) by the member's press in the chat's link popup — and «تعليمات جديدة» there
  function aiPage(tab, sub, add) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس'; st.sec = 'ai'; st.aiTab = tab || 'prov';
    if (sub && tab === 'agents') st.agTab = sub; else if (sub && TPL_TABS[tab]) { st.aiSub = st.aiSub || {}; st.aiSub[tab] = sub; }
    if (window.IBPages.current === 'settings') { R(); window.scrollTo(0, 0); } else location.hash = '#settings-ai';
    if (add && TPL_TABS[tab]) setTimeout(() => { const A = S.aiRules = S.aiRules || AI_DEF(); A.sections = A.sections || AI_SECTIONS_DEF(); addAiSection(A, tab); }, 120);
    return '';
  }
  // the one popup an AI ask opens: the assistant's own popups (the AI page's «مساعد جديد» / «تعديل», kept on the page it is on), the
  // agents tab's confirmations, its cards' popups (IBAgentsSet), the rules' and skills' (KBACT), the providers' and the routing's
  function aiAct(x) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    const M = MKA(); const AIP = window.IBPages.all().ai && window.IBPages.all().ai.api; const AS = window.IBAgentsSet;
    const reg = M && M.agentsNow ? M.agentsNow() : null; const a = x.agent ? (reg || []).find((y) => y.id === x.agent) || null : null;
    const redraw = () => { if (window.IBPages.current === 'settings') R(); listsLanded(); };
    const noAgent = 'المساعد ده مش موجود — يمكن اتأرشف'; const noAI = 'صفحة «الذكاء الاصطناعي» مش جاهزة — جرّب تاني';
    if (x.kind === 'agentAdd') { if (!AIP || !AIP.agentForm) return noAI; AIP.agentForm(null, { pre: { name: x.name || '' }, stay: true }); return ''; }
    if (x.kind === 'provider') return providerAct(x.section, x.tool || '', x.company || '', x.model || '');
    if (x.kind === 'routing') return routingAct(x.act, x.cmd, x.tier);
    if (x.kind === 'kbAdd' || x.kind === 'kbEdit' || x.kind === 'kbDel') {
      if (chatKb(x.kb) === null || !KBACT[x.kb]) return 'القواعد لسه بتتحمّل — جرّب تاني';
      if (x.kind === 'kbAdd') return KBACT[x.kb].add({ title: x.title || '', agents: x.agent && x.agent !== 'all' ? [x.agent] : [] });
      return x.kind === 'kbEdit' ? KBACT[x.kb].edit(x.item) : KBACT[x.kb].del(x.item);
    }
    if (!a) return noAgent;
    if (x.kind === 'agentEdit') { if (!AIP || !AIP.agentForm) return noAI; AIP.agentForm(a, { stay: true }); return ''; }
    if (x.kind === 'agentArchive') { if (a.builtin) return 'مساعد السيستم مابيتأرشفش'; if (a.archived) return 'المساعد ده متأرشف أصلًا'; agentArchiveAsk(a); return ''; }
    if (x.kind === 'agentRestore') { if (!a.archived) return 'المساعد ده شغّال أصلًا';
      K.confirm({ title: 'ترجّع «' + a.name + '»؟', text: 'هيرجع يظهر في «الذكاء الاصطناعي» للي معاهم صلاحيته، بشاتاته.', okLabel: 'رجّعه', onOk: async () => { const r = await M.agentArchive(a.id, false); K.toast(r.ok ? 'رجع' : r.message, r.ok ? 'success' : 'error'); redraw(); } });
      return ''; }
    if (!AS) return 'إعدادات المساعدين مش جاهزة — جرّب تاني';
    if (x.kind === 'keep') return AS.keepAsk(a, Number(x.keep), redraw);
    if (x.kind === 'autoRule') return AS.ruleOpen(a, redraw);
    if (x.kind === 'source') return AS.sourceOpen(a, redraw);
    return 'ماقدرتش أفتحه';
  }

  // ---------- phase 3 (2026-11-29-settings-chat.md decisions 13–18): the rest of the settings from the developer's chat ----------
  // SETF: each setting the chat edits — its section, its key, its name as on the page (`label`; `name` = a longer one for the chat's
  // list), its kind, its choices from the page's own sources, how it reads now (`get`) and how its popup saves it (`save`, the section's
  // own way: one key into the saved row, IBHR / IBInventory's settings, the brand's row). Kinds: text · num · choice · switch · multi
  // (chips) · color · popup (the page's own popup) · item (one of a list, then its popup) · group (a data sheet, then its dialog) · act
  // (the page's own confirmation) · page (a link to its page). The popup is the member's — its «احفظ» writes, never the chat; a section
  // with unsaved changes on the page is not written over.
  const SEC3 = ['general', 'brand', 'hr', 'makers', 'inventory', 'payments', 'activity', 'security', 'docs', 'data'];
  const secName = (id) => (SECTIONS.find((q) => q[0] === id) || [, id])[1];
  const sv = (arr) => arr.map((x) => [String(x), String(x)]);
  const svDays = (arr) => arr.map((x) => [String(x), x + ' يوم']);
  const secDirty = (sec) => (st.dirty && st.sec === sec) || st.pending.has(sec) || (sec === 'general' && !!st.draft);
  const rowNow = (sec) => (SETT() && SETT().section ? SETT().section(ROW_OF[sec]) : null) || {};
  // one key merged into the saved row — the page's other keys as saved — and the page's copy follows
  const rowSet = (sec, k, v, obj) => SETT().save(ROW_OF[sec], { [k]: v }).then((r) => { if (r.ok && obj) obj[k] = v; return r; });
  const payoutSet = (k, v) => { const p0 = Object.assign({}, rowNow('payments').payout || C.payout, { [k]: v }); return SETT().save('payments', { payout: p0 }).then((r) => { if (r.ok) C.payout[k] = v; return r; }); };
  const delayNow = () => { const XO = window.IbtekrOps; return XO && XO.delayRules ? XO.delayRules(C.makers.delay) : Object.assign({ start: 'confirm', orderRisk: 2, subRisk: 2, lead: 7, stop: [] }, C.makers.delay || {}); };
  const delaySet = (k, v) => { const D = Object.assign({}, delayNow(), { [k]: v }); return SETT().save('makers', { delay: D }).then((r) => { if (r.ok) C.makers.delay = D; return r; }); };
  const hrSet = (k, v) => { const d = hrDraftOf(); d[k] = v; return persistHr(d); };
  let invRead = false; // the inventory's row read from the server once (its defaults are never saved over the real ones)
  const invReady = () => { const I = window.IBInventory; if (!I) return false; if (!invRead) { invRead = 'asking'; Promise.resolve(I.loadSettings()).then(() => { invRead = true; listsLanded(); }, () => { invRead = false; }); } return invRead === true; };
  const invSet = (k, v) => { const I = window.IBInventory; if (!invReady()) return Promise.resolve({ ok: false, message: 'إعدادات المخزن لسه بتتحمّل — جرّب تاني' }); return persistInventory(Object.assign({}, I.settings(), { [k]: v })); };
  const brandSave = () => (SETT() ? SETT().save('brand', { colors: brand.colors, fonts: brand.fonts }) : Promise.resolve({ ok: false, reason: 'network' }));
  const plain = (max, req) => (v) => { const t = String(v == null ? '' : v).trim(); if (req && !t) return 'الخانة دي مطلوبة'; if (/[<>]/.test(t)) return 'من غير < >'; return t.length > max ? 'لحد ' + max + ' حرف' : ''; };
  const hexOf = (v) => { const t = String(v || '').trim(); return t && t[0] !== '#' ? '#' + t : t; };
  function SETF() {
    const g = C.general; const m = C.makers; const a = C.actSet; const s = C.security;
    const HR = window.IBHR; const hs = HR ? HR.settings() : {}; const I = window.IBInventory; const iv = I ? I.settings() : {};
    const S0 = SETT(); const bases = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.order) || [];
    const F = (sec, k, label, kind, o) => Object.assign({ sec, k, label, kind }, o || {});
    const txt = (sec, obj, k, label, max, o) => F(sec, k, label, 'text', Object.assign({ get: () => obj[k] || '', check: plain(max, o && o.req), save: (v) => rowSet(sec, k, String(v).trim(), obj) }, o));
    const ch = (sec, obj, k, label, opts, o) => F(sec, k, label, 'choice', Object.assign({ opts, get: () => String(obj[k] == null ? '' : obj[k]), save: (v) => rowSet(sec, k, v, obj) }, o));
    const sw = (sec, obj, k, label, def) => F(sec, k, label, 'switch', { get: () => (def ? obj[k] !== false : !!obj[k]), save: (v) => rowSet(sec, k, !!v, obj) });
    const pch = (k, label, opts) => F('payments', k, label, 'choice', { opts: sv(opts), get: () => String(C.payout[k] == null ? '' : C.payout[k]), save: (v) => payoutSet(k, v) });
    const psw = (k, label, def) => F('payments', k, label, 'switch', { get: () => (def ? C.payout[k] !== false : !!C.payout[k]), save: (v) => payoutSet(k, !!v) });
    const ptx = (k, label, max, req) => F('payments', k, label, 'text', { get: () => (C.payout[k] === '—' ? '' : C.payout[k] || ''), check: plain(max, req), save: (v) => payoutSet(k, String(v).trim()) });
    const hsw = (k, label) => F('hr', k, label, 'switch', { get: () => !!hs[k], save: (v) => hrSet(k, !!v) });
    const people = ((window.IBDirectory && window.IBDirectory.members && window.IBDirectory.members()) || []).filter((x) => x && x.uid && (!x.status || x.status === 'active'));
    const hours = HALF_HOURS.map((x) => [x, K.t12(x)]);
    return [
      // عام — the row «general»
      txt('general', g, 'company', 'اسم الشركة', 80, { req: true }), txt('general', g, 'legal', 'الاسم القانوني', 120), txt('general', g, 'email', 'إيميل التواصل', 120, { req: true }),
      txt('general', g, 'site', 'الموقع الإلكتروني', 200), txt('general', g, 'address', 'العنوان', 200), txt('general', g, 'phone', 'هاتف الشركة', 30),
      txt('general', g, 'crNo', 'رقم السجل التجاري', 40), txt('general', g, 'crOffice', 'مكتب السجل التجاري', 80), txt('general', g, 'taxNo', 'رقم البطاقة الضريبية', 40),
      txt('general', g, 'taxOffice', 'مأمورية الضرائب', 80), txt('general', g, 'vatNo', 'رقم تسجيل القيمة المضافة', 40), txt('general', g, 'etaCode', 'كود الفاتورة الإلكترونية (ETA)', 40),
      ch('general', g, 'clock', 'تنسيق الوقت', [['12', 'نظام 12 ساعة — 9:00 م'], ['24', 'نظام 24 ساعة — 21:00']], { get: () => String(g.clock || '12') }),
      ch('general', g, 'dateFmt', 'تنسيق التاريخ في الجداول', [['dmy', 'يوم/شهر/سنة — 20/10/2026'], ['ymd', 'سنة-شهر-يوم — 2026-10-20']], { get: () => String(g.dateFmt || 'dmy') }),
      ch('general', g, 'week', 'بداية الأسبوع', sv(['السبت', 'الأحد', 'الاتنين'])),
      sw('general', g, 'thumbs', 'إظهار صور المنتجات في الأوردرات'), sw('general', g, 'rememberFilters', 'تذكّر آخر فلاتر لكل صفحة'), sw('general', g, 'hidePhones', 'إخفاء أرقام هواتف العملاء في القوائم'),
      // الهوية البصرية — the row «brand» (saved at once on the page too)
      F('brand', 'font.body', 'خط الكلام', 'choice', { opts: () => fontOptions(), long: true, get: () => brand.fonts.body, save: (v) => { brand.fonts.body = v; applyBrand(); saveBrand(); return brandSave(); } }),
      F('brand', 'font.head', 'خط العناوين', 'choice', { opts: () => fontOptions(), long: true, get: () => brand.fonts.head, save: (v) => { brand.fonts.head = v; applyBrand(); saveBrand(); return brandSave(); } }),
      ...Object.keys(TOK).map((k) => F('brand', 'color:' + k, TOK[k].label, 'color', { name: 'لون «' + TOK[k].label + '»', get: () => eff(k), check: (v) => (hexOk(hexOf(v)) ? '' : 'اكتب كود زي #005642'),
        save: (v) => { const was = brand.colors[k]; if (!setColor(k, hexOf(v))) return Promise.resolve({ ok: false, message: 'اكتب كود زي #005642' }); return brandSave().then((r) => { if (!r.ok) { if (was) brand.colors[k] = was; else delete brand.colors[k]; applyBrand(); saveBrand(); } return r; }); } })),
      F('brand', '@reset', 'رجّع الألوان والخطوط للأصلي', 'act'), F('brand', '@logo', 'اللوجو', 'page'), F('brand', '@loader', 'شاشة التحميل (Preloader)', 'page'),
      F('brand', '@favicon', 'أيقونة المتصفح (Favicon)', 'page'), F('brand', '@fontUp', 'رفع خط من عندك', 'page'),
      // الموارد البشرية — IBHR's row «hr» (the page's draft st.hr until «حفظ»); a role's manager is saved at once there too
      ...hrRoles().map((r) => F('hr', 'rm:' + r.id, 'مدير دور «' + r.name + '»', 'choice', { long: true, opts: () => [['', '— مفيش مدير —']].concat(people.map((x) => [x.uid, x.name])),
        get: () => r.manager_id || '', save: (v) => (HR && HR.roleManagerSet ? HR.roleManagerSet(r.id, v || null) : Promise.resolve({ ok: false })) })),
      F('hr', 'workDays', 'أيام الشغل', 'multi', { opts: WEEK.map(([n, l]) => [String(n), l]), min: 1, get: () => (HR ? HR.workDays() : []).map(String), save: (v) => hrSet('workDays', v.map(Number)) }),
      F('hr', 'workFrom', 'ساعات العمل الرسمية — من', 'choice', { opts: hours, long: true, get: () => hs.workFrom || '09:00', check: (v) => (hrSpan(v, hs.workTo || '17:00') == null ? 'الوقت لازم يكون من ساعة لـ 16 ساعة' : ''), save: (v) => hrSet('workFrom', v) }),
      F('hr', 'workTo', 'لحد', 'choice', { name: 'ساعات العمل الرسمية — لحد', opts: hours, long: true, get: () => hs.workTo || '17:00', check: (v) => (hrSpan(hs.workFrom || '09:00', v) == null ? 'الوقت لازم يكون من ساعة لـ 16 ساعة' : ''), save: (v) => hrSet('workTo', v) }),
      F('hr', 'dayDivisor', 'سعر اليوم = المرتب ÷', 'choice', { opts: svDays(Array.from({ length: 12 }, (_, i) => 20 + i)), get: () => String(Number(hs.dayDivisor) || 24), save: (v) => hrSet('dayDivisor', Number(v)) }),
      hsw('autoMissing', 'انصراف ناقص تلقائي'), hsw('countOT', 'احتساب الأوفر تايم'), hsw('presence', 'تأكيد التواجد في الأوفر تايم'),
      F('hr', 'presenceEvery', 'كل قد إيه', 'choice', { name: 'تأكيد التواجد — كل قد إيه', opts: [60, 120, 180, 240].map((x) => [String(x), x === 60 ? 'كل ساعة' : x === 120 ? 'كل ساعتين' : 'كل ' + x / 60 + ' ساعات']), get: () => String(hs.presenceEvery || 120), save: (v) => hrSet('presenceEvery', Number(v)) }),
      F('hr', 'confirmBy', 'مين بيأكد الأوفر تايم', 'choice', { opts: [['المدير المباشر', 'المدير المباشر ← الأدمن بعد 24 ساعة'], ['الأدمن', 'الأدمن على طول']], get: () => hs.confirmBy || 'المدير المباشر', save: (v) => hrSet('confirmBy', v) }),
      F('hr', 'payDay', 'يوم الصرف', 'num', { get: () => String(hs.payDay == null ? '' : hs.payDay), check: (v) => (hrDay(v) == null ? 'يوم الصرف لازم يكون رقم من 1 لـ 31' : ''), save: (v) => hrSet('payDay', hrDay(v)) }),
      F('hr', 'leaveYearEnd', 'رصيد الإجازات الباقي آخر السنة', 'choice', { opts: [['pay', 'يتصرف مع مرتب ديسمبر'], ['carry', 'يترحّل للسنة الجديدة']], get: () => hs.leaveYearEnd || 'pay', save: (v) => hrSet('leaveYearEnd', v) }),
      F('hr', '@schedule', 'وقت عمل مخصص', 'item'), F('hr', '@holidayConfirm', 'تأكيد عطلة متوقعة', 'item'), F('hr', '@evalRules', 'قواعد التقييم والبونص', 'page'),
      // إعدادات المبتكرين — the row «makers» (the page saves each change in a moment)
      F('makers', 'delay.start', 'نقطة بداية حساب الأيام', 'choice', { opts: Object.entries(START_LABELS), get: () => delayNow().start, save: (v) => delaySet('start', v) }),
      F('makers', 'delay.lead', 'مدة التصنيع الافتراضية', 'choice', { opts: svDays([3, 5, 7, 10, 12, 14, 15, 20, 25, 30]), get: () => String(delayNow().lead), save: (v) => delaySet('lead', Number(v)) }),
      F('makers', 'delay.orderRisk', '«قابل للتأخير» قبل نهاية أطول مدة تصنيع بـ', 'choice', { name: 'الأوردر الرئيسي: «قابل للتأخير» قبل نهاية أطول مدة تصنيع بـ', opts: svDays([0, 1, 2, 3, 4, 5, 6, 7]), get: () => String(delayNow().orderRisk), save: (v) => delaySet('orderRisk', Number(v)) }),
      F('makers', 'delay.subRisk', '«قابل للتأخير» قبل نهاية مدة التصنيع بـ', 'choice', { name: 'الأوردر الفرعي: «قابل للتأخير» قبل نهاية مدة التصنيع بـ', opts: svDays([0, 1, 2, 3, 4, 5, 6, 7]), get: () => String(delayNow().subRisk), save: (v) => delaySet('subRisk', Number(v)) }),
      F('makers', 'delay.stop', 'الحالات اللي بتوقف العدّاد', 'multi', { name: 'الحالات اللي بتوقف عدّاد التأخير', opts: bases.map((b) => [b, LB0('order', b)]), get: () => delayNow().stop.slice(), save: (v) => delaySet('stop', v) }),
      sw('makers', m, 'autoLate', 'اقتراح إيقاف تلقائي عند تكرار التأخير'), sw('makers', m, 'autoNoReply', 'اقتراح إيقاف عند عدم الرد'), sw('makers', m, 'autoContract', 'إيقاف تلقائي عند انتهاء العقد'),
      sw('makers', m, 'reactivate', 'إعادة التنشيط تتطلب موافقة أدمن'),
      ch('makers', m, 'openEffect', 'أثر الإيقاف على الأوردرات المفتوحة', sv(['تستمر حتى الإغلاق + تنبيه لخدمة العملاء', 'تتحوّل لمبتكر تاني'])),
      ch('makers', m, 'siteEffect', 'أثر الإيقاف على الموقع', sv(['إخفاء منتجاته + منع أوردرات جديدة', 'منع أوردرات جديدة فقط', 'لا شيء (داخلي)'])),
      ch('makers', m, 'rate', 'نسبة عمولة إبتكر الافتراضية', sv(['30%', '35%', '40%', '45%', '50%'])), ch('makers', m, 'newStatus', 'حالة المبتكر الجديد', sv(['نشط فورًا', 'نشط بعد رفع العقد', 'معلّق للمراجعة'])),
      ch('makers', m, 'contractLen', 'مدة العقد الافتراضية', sv(['6 شهور', '12 شهر', '24 شهر'])), ch('makers', m, 'contractAlert', 'تنبيه قبل انتهاء العقد', sv(['قبل 15 يوم', 'قبل 30 يوم', 'قبل 60 يوم'])),
      F('makers', 'category', 'فئة المبتكر الافتراضية', 'choice', { opts: () => sv(['— بدون'].concat(mainCatNames().length ? mainCatNames() : C.otherLists.categories)), long: true, get: () => String(m.category || ''), save: (v) => rowSet('makers', 'category', v, m) }),
      F('makers', '@fake', 'الخصم الوهمي الافتراضي', 'popup'), F('makers', '@deposit', 'قاعدة عربون', 'item'),
      sw('makers', m, 'forceChange', 'يغيّر الباسورد أول ما يدخل', true), sw('makers', m, 'bankRequired', 'الحساب البنكي إجباري عند الإضافة', true),
      // المخزن — IBInventory's row «inventory» (the page's draft st.inv until «حفظ»)
      F('inventory', 'firstWarehouse', 'السحب التلقائي', 'switch', { get: () => !!iv.firstWarehouse, save: (v) => invSet('firstWarehouse', !!v) }),
      ...INV_DAYS.map(([k, label]) => F('inventory', k, label, 'num', { get: () => String(iv[k] == null ? '' : iv[k]), check: (v) => (invDay(v) == null ? 'رقم صحيح من 1 لـ 90' : ''), save: (v) => invSet(k, invDay(v)) })),
      F('inventory', 'returnDefault', 'المرتجع السليم بعد الفحص (الافتراضي)', 'choice', { opts: ((I && I.RETURN_DEFAULTS) || []).map((v) => [v, retLabel(v)]), get: () => iv.returnDefault, save: (v) => invSet('returnDefault', v) }),
      // الحسابات والدفع — the row «payments» { payout }
      pch('after', 'يُحوَّل بعد حالة', ['مكتمل + 7 أيام (فترة الاسترجاع)', 'مكتمل']), pch('min', 'الحد الأدنى للتحويل', ['250 ج.م', '500 ج.م', '1,000 ج.م']),
      F('payments', 'days', 'دورية التحويل — أيام في الشهر', 'multi', { opts: PAY_DAYS.map((d) => [String(d), String(d)]), min: 1, get: () => (Array.isArray(C.payout.days) && C.payout.days.length ? C.payout.days : [1, 16]).map(String), save: (v) => payoutSet('days', v.map(Number).sort((x, y) => x - y)) }),
      pch('notify', 'إشعار المبتكر بالتحويل', ['واتساب + كشف حساب PDF', 'إيميل']), pch('method', 'طريقة التحويل الافتراضية', ['تحويل بنكي (InstaPay)', 'تحويل من الحساب البنكي', 'فودافون كاش']),
      pch('approval', 'الموافقة مطلوبة من', ['حسابات فقط', 'حسابات + أدمن (توقيعان)', 'أدمن فقط']),
      psw('deductDeposit', 'خصم العربون تلقائيًا من المستحقات'), psw('deductTransport', 'خصم المواصلات تلقائيًا من المستحقات', true), psw('holdLate', 'إيقاف التحويل لو عليه أوردرات متأخرة'),
      pch('invLang', 'لغة الفاتورة', ['عربي + إنجليزي', 'عربي', 'إنجليزي']), ptx('tax', 'الرقم الضريبي', 30), ptx('prefix', 'بادئة رقم الفاتورة', 20, true),
      pch('commission', 'تضمين العمولة لكل أوردر', ['نعم', 'لا']), pch('orders', 'تضمين تفاصيل الأوردرات', ['نعم — جدول الأوردرات المكتملة', 'لا']), pch('moves', 'تضمين العرابين والمواصلات', ['نعم', 'لا']),
      pch('brandBlock', 'اللوجو وبيانات الشركة', ['نعم', 'لا']), pch('images', 'إظهار صور المنتجات', ['نعم', 'لا']), pch('sales', 'إظهار سعر البيع', ['نعم', 'لا']),
      ptx('footer', 'ملاحظة أسفل الكشف', 160), F('payments', '@preview', 'معاينة كشف الحساب', 'act'),
      // سجل النشاط — the row «activity»
      sw('activity', a, 'sensitiveViews', 'تسجيل عمليات العرض للبيانات الحساسة', true), sw('activity', a, 'permAlert', 'تنبيه عند تغيير صلاحيات أو أدوار', true),
      // الأمان — the row «security»
      sw('security', s, 'force2fa', 'إلزام التحقق بخطوتين لكل الأعضاء'), sw('security', s, 'idle', 'انتهاء الجلسة بعد عدم النشاط', true),
      ch('security', s, 'pwMin', 'الحد الأدنى لكلمة السر', sv(['8 أحرف + رقم', '8 أحرف + رقم + رمز'])),
      ch('security', s, 'idleDesktop', 'انتهاء الجلسة (ديسكتوب)', sv(['4 ساعات', '8 ساعات (تحذير قبلها بدقيقة)', '12 ساعة'])), ch('security', s, 'idleMobile', 'انتهاء الجلسة (موبايل)', sv(['1 يوم', '7 أيام', '30 يوم'])),
      ch('security', s, 'lockAttempts', 'قفل الدخول بعد', sv(['3', '5', '7', '10'])), ch('security', s, 'lockMinutes', 'مدة القفل (دقايق)', sv(['5', '15', '30', '60', '1440'])),
      F('security', '@unlock', 'فك القفل عن عضو', 'item'), F('security', '@signOut', 'خروج من كل الأجهزة الأخرى', 'act'), F('security', '@sessions', 'الجلسات النشطة', 'page'),
      // الأوراق الرسمية · البيانات
      F('docs', '@doc', 'ورقة رسمية', 'item', { name: 'بيانات ورقة رسمية' }),
      F('data', '@export', 'تصدير', 'group'), F('data', '@import', 'استيراد', 'group'), F('data', '@template', 'قالب Excel', 'group'), F('data', '@full', 'النسخة الكاملة', 'act')];
  }
  // what the chat adds and deletes in a section (decision 15)
  const ADD3 = { hr: [['holiday', 'عطلة'], ['leaveType', 'نوع إجازة'], ['schedule', 'وقت عمل مخصص']], makers: [['deposit', 'قاعدة عربون']], docs: [['doc', 'ورقة رسمية']] };
  const DEL3 = { hr: [['holiday', 'عطلة'], ['schedule', 'وقت عمل مخصص']], makers: [['deposit', 'قاعدة عربون']], docs: [['doc', 'ورقة رسمية']], data: [['wipe', 'امسح كل حاجة']] };
  const VALUE_KINDS = ['text', 'num', 'choice', 'switch', 'multi', 'color'];
  const optsOf = (F) => (typeof F.opts === 'function' ? F.opts() : F.opts) || [];
  function shownOf(F, v) {
    if (F.kind === 'switch') return v ? 'شغّال' : 'مقفول';
    if (F.kind === 'choice') { const o = optsOf(F).find((x) => String(x[0]) === String(v)); return o ? o[1] : v ? String(v) : '—'; }
    if (F.kind === 'multi') { const L = optsOf(F); const on = (v || []).map(String); return on.length ? L.filter((x) => on.includes(String(x[0]))).map((x) => x[1]).join(' · ') : '—'; }
    return v === '' || v == null ? '—' : String(v);
  }
  const fieldOf = (sec, k) => SETF().find((x) => x.sec === sec && x.k === k) || null;
  function chatSettings() {
    if (!isAdminMe()) return []; if (!setReady()) return null; if (!hydrated) hydrateAll(); invReady();
    const all = SETF();
    return SEC3.map((id) => ({ id, name: secName(id), adds: ADD3[id] || [], dels: DEL3[id] || [],
      fields: all.filter((x) => x.sec === id).map((F) => ({ k: F.k, label: F.name || F.label, kind: F.kind, cur: VALUE_KINDS.includes(F.kind) ? shownOf(F, F.get()) : '',
        opts: F.kind === 'choice' ? optsOf(F) : F.kind === 'switch' ? [['on', 'تشغيل'], ['off', 'إيقاف']] : null })) }));
  }
  // a said value's check in the chat — the popup's own
  function settingCheck(sec, k, v) { const F = fieldOf(sec, k); if (!F || !F.check) return ''; return F.check(v) || ''; }
  // the items of a list in a section: null while it loads (the step says «بنحمّل…» and is drawn again on «ib:settings-lists»)
  let docsAsked = false;
  function chatSettingItems(what) {
    if (!isAdminMe()) return [];
    const HR = window.IBHR; const hols = HR && HR.data && HR.data.holidays ? HR.data.holidays : [];
    if (what === 'holiday' || what === 'holidayConfirm') return hols.filter((x) => what === 'holiday' || x.status !== 'مؤكد').map((x) => [String(x.dbId), x.name, K.dlabel(x.date) + (x.status === 'مؤكد' ? '' : ' · متوقعة')]);
    if (what === 'schedule') { if (!HR) return []; const sc = hrDraftOf().schedules; const people = (HR.everyone ? HR.everyone() : HR.team()) || [];
      const nameOf = (uid) => (people.find((x) => x.uid === uid) || {}).name || 'عضو';
      return Object.keys(sc.role).map((k) => ['role:' + k, 'دور ' + hrRoleName(k), schedLine(sc.role[k])])
        .concat(Object.keys(sc.member).map((k) => ['member:' + k, nameOf(k), schedLine(sc.member[k])])); }
    if (what === 'deposit') return depRules(C.makers).map((r, i) => [String(i), r.name, 'فوق ' + Number(r.over).toLocaleString('en-US') + ' ج.م · ' + r.pct + '%']);
    if (what === 'doc') { if (!docsAsked) { docsAsked = true; Promise.resolve(loadDocs()).then(listsLanded, listsLanded); return null; } return C.docs.map((x) => [String(x.id), x.name, x.type + (x.expires ? ' · ' + docState(x)[1] : '')]); }
    if (what === 'unlock') { if (!st.locks) { if (!st.locksLoading) Promise.resolve(loadLocks()).then(listsLanded, listsLanded); return null; } return st.locks.map((x) => [String(x.member), x.name, '']); }
    return [];
  }
  // the data sheets a dialog takes (export: all; import / template: the ones that write)
  function chatDataGroups(what) { if (!isAdminMe() || !DG()) return []; const L = what === 'export' ? DG().groups() : impGroups(); return L.map((g) => [g.id, g.label, '']); }
  // one setting's popup: its box filled with what the chat was told, «دلوقتي: …», and «احفظ» (the section's own save)
  function fieldPopup(F, said) {
    const cur = F.get(); const dirty = secDirty(F.sec);
    const start = said != null && said !== '' ? (F.kind === 'switch' ? said === 'on' : F.kind === 'multi' ? [].concat(said).map(String) : String(said)) : cur;
    const opts = optsOf(F); const id = 'sv-' + F.sec;
    const control = (f, e, set) => {
      if (F.kind === 'switch') return K.Switch({ id, label: F.label, checked: !!f.sv, onChange: (v) => set('sv', !!v, true) });
      if (F.kind === 'choice') return U.Select({ id, label: F.label, options: opts.map(([v, l]) => ({ value: String(v), label: l })), value: String(f.sv), error: e.sv, onChange: (v) => set('sv', v, true) });
      if (F.kind === 'multi') return h('div', { class: 'field', 'data-set-multi': '' }, h('span', { class: 'flabel', id: id + '-l' }, F.label),
        h('div', { class: 'chips', role: 'group', 'aria-labelledby': id + '-l' }, opts.map(([v, l]) => { const on = f.sv.includes(String(v));
          return h('button', { type: 'button', class: 'chip', role: 'checkbox', 'aria-checked': String(on), 'data-set-chip': String(v), onClick: () => set('sv', on ? f.sv.filter((x) => x !== String(v)) : f.sv.concat([String(v)]), true) }, l); })),
        e.sv ? h('div', { class: 'err-msg', role: 'alert' }, e.sv) : null);
      if (F.kind === 'color') { const pick = h('input', { type: 'color', class: 'clr-pick', value: hexOk(hexOf(f.sv)) ? hexOf(f.sv) : cur, 'aria-label': F.label + ' — اختار اللون', onInput: (ev) => set('sv', ev.target.value, true) });
        return h('div', { class: 'acts-inline start' }, h('label', { class: 'clr-sw', style: 'background:' + (hexOk(hexOf(f.sv)) ? hexOf(f.sv) : cur) }, pick), K.field.text('sv', 'كود اللون', f, e, set, { dir: 'ltr', maxlength: 7 })); }
      return K.field.text('sv', F.label, f, e, set, Object.assign({ required: true }, F.kind === 'num' ? { inputmode: 'numeric' } : {}));
    };
    K.form({ title: F.name || F.label, values: { sv: start },
      fields: (f, e, set) => [h('p', { class: 't-small help', 'data-set-now': '', style: 'margin:0' }, 'دلوقتي: ' + shownOf(F, cur)),
        dirty ? U.InlineNote({ kind: 'warning', children: 'فيه تغييرات مش محفوظة في «' + secName(F.sec) + '» في صفحة الإعدادات — احفظها أو تجاهلها من هناك الأول.' }) : null, control(f, e, set)].filter(Boolean),
      validate: (f) => { if (F.kind === 'multi' && f.sv.length < (F.min || 0)) return { sv: 'اختار واحد على الأقل' }; const er = F.check ? F.check(f.sv) : ''; return er ? { sv: er } : {}; },
      submitLabel: 'احفظ', submit: (f, md) => {
        if (secDirty(F.sec)) { K.toast('فيه تغييرات مش محفوظة في «' + secName(F.sec) + '» — احفظها أو تجاهلها من صفحة الإعدادات الأول', 'error'); return false; }
        const v = F.kind === 'num' ? String(f.sv).trim() : f.sv;
        Promise.resolve(F.save(v)).then((r) => { if (!r || !r.ok) { K.toast((r && r.message) || 'تعذّر الحفظ — جرّب تاني', 'error'); return; }
          md.close(); K.logEvent('settings.change', secName(F.sec) + ' · ' + (F.name || F.label)); K.toast('اتحفظ «' + (F.name || F.label) + '»', 'success'); listsLanded();
          if (window.IBPages.current === 'settings') R(); });
        return false; } });
    return '';
  }
  // a link to the page for what lives there (decision 16): what the chat's popup says and where its button goes
  const PAGE3 = { '@logo': ['brand', 'اللوجو بيترفع من «الهوية البصرية» — صورة من جهازك'], '@loader': ['brand', 'شاشة التحميل في «الهوية البصرية»: دودة اللوجو أو صورة من عندك'],
    '@favicon': ['brand', 'أيقونة المتصفح بتترفع من «الهوية البصرية»'], '@fontUp': ['brand', 'الخط بيترفع من «الهوية البصرية › الخطوط» — ملف من جهازك'],
    '@evalRules': ['hr', 'قواعد التقييم والبونص في «الموارد البشرية» — البنود وأوزانها لكل دور، وبتتحفظ بـ «حفظ» الصفحة'], '@sessions': ['security', 'الجلسات النشطة واحدة واحدة في «الأمان»'] };
  function openSection(sec, sub) { if (!SECTIONS.some((q) => q[0] === sec)) return; st.sec = sec; st.integ = null; if (sec === 'data' && sub) st.dtab = sub;
    // 1 Dec phase 5 (the teacher's «افتح المكان في الإعدادات»): the section's own tab too — the team's, the platforms', the AI's, a list
    if (sub && sec === 'team') st.teamSub = sub; if (sub && sec === 'integrations') st.itab = sub; if (sub && sec === 'ai') st.aiTab = sub; if (sub && sec === 'lists') st.list = sub;
    if (window.IBPages.current === 'settings') { try { history.replaceState(null, '', '#settings-' + sec); } catch (e) { /* */ } R(); window.scrollTo(0, 0); } else location.hash = '#settings-' + sec; }
  function wipeOpen() { const m = U.Modal({ title: 'امسح كل حاجة', body: [U.InlineNote({ kind: 'error', children: 'دي «منطقة الخطر»: بيانات السيستم كلها بتتمسح ومابترجعش — بنفس خطوات الصفحة (الجملة وبعدها الأقسام).' }), wipeAllCard()] }); m.el.setAttribute('data-wipe-modal', ''); return ''; }
  // the chat's last step (decision 14): the setting's popup, the page's own popup or confirmation, or { page } for a link (marketing.js)
  function settingAct(x) {
    if (!isAdminMe()) return 'الإعدادات للأدمن بس';
    const sec = x.sec; if (!SEC3.includes(sec)) return 'القسم ده مش موجود';
    const kf = String(x.field || ''); const k = kf.includes('|') ? kf.slice(kf.indexOf('|') + 1) : kf; const HR = window.IBHR; const redraw = () => { listsLanded(); if (window.IBPages.current === 'settings') R(); };
    if (x.act === 'add') {
      if (x.what === 'holiday') { if (!HR) return 'الموارد البشرية مش جاهزة'; hrHoliday((r, ok) => { if (r && r.ok) K.toast(ok, 'success'); else fail(r); redraw(); }, { name: x.name }); return ''; }
      if (x.what === 'leaveType') { if (!HR) return 'الموارد البشرية مش جاهزة'; hrLeaveType((r, ok) => { if (r && r.ok) K.toast(ok, 'success'); else fail(r); redraw(); }, { name: x.name }); return ''; }
      if (x.what === 'schedule') { if (!HR) return 'الموارد البشرية مش جاهزة'; if (secDirty('hr')) return 'فيه تغييرات مش محفوظة في «الموارد البشرية» — احفظها أو تجاهلها الأول';
        const d = hrDraftOf(); hrSchedule(d, null, null, () => persistHr(d).then((r) => { if (r.ok) K.toast('اتحفظ وقت العمل المخصص', 'success'); else fail(r, 'الحفظ'); redraw(); })); return ''; }
      if (x.what === 'deposit') return depOpen(null, { name: x.name });
      if (x.what === 'doc') { editDoc(null, { name: x.name, type: x.type || x.name }); return ''; }
      return 'ماقدرتش أفتحه';
    }
    if (x.act === 'del') {
      if (x.what === 'wipe') return wipeOpen();
      if (x.what === 'holiday') { const it = ((HR && HR.data && HR.data.holidays) || []).find((y) => String(y.dbId) === String(x.item)); if (!it) return 'العطلة دي مش موجودة — يمكن اتمسحت';
        K.confirm({ title: 'حذف العطلة', text: 'هتتشال «' + it.name + '» من التقويم وحساب الإجازات.', okType: 'danger', okLabel: 'حذف', onOk: () => HR.holidayDelete(it.dbId).then((r) => { if (r && r.ok) K.toast('اتحذفت العطلة', 'success'); else fail(r); redraw(); }) }); return ''; }
      if (x.what === 'schedule') { if (secDirty('hr')) return 'فيه تغييرات مش محفوظة في «الموارد البشرية» — احفظها أو تجاهلها الأول';
        const d = hrDraftOf(); const [kind, key] = String(x.item).split(':'); if (!d.schedules[kind] || !d.schedules[kind][key]) return 'وقت العمل ده مش موجود — يمكن اتمسح';
        const it = (chatSettingItems('schedule') || []).find((y) => y[0] === x.item);
        K.confirm({ title: 'تمسح وقت العمل المخصص لـ «' + (it ? it[1] : key) + '»؟', text: 'هيرجع على وقت دوره الأساسي، وإلا ساعات العمل الرسمية.', okType: 'danger', okLabel: 'امسح',
          onOk: () => { delete d.schedules[kind][key]; persistHr(d).then((r) => { if (r.ok) K.toast('اتمسح وقت العمل المخصص', 'success'); else fail(r, 'الحفظ'); redraw(); }); } }); return ''; }
      if (x.what === 'deposit') { const i = Number(x.item); if (!depRules(C.makers)[i]) return 'القاعدة دي مش موجودة — يمكن اتمسحت'; return depOpen(i, null, true); }
      if (x.what === 'doc') { const it = C.docs.find((y) => String(y.id) === String(x.item)); if (!it) return 'الورقة دي مش موجودة — يمكن اتمسحت';
        K.confirm({ title: 'تحذف «' + it.name + '»؟', text: 'الملف هيتمسح من الخزنة.', okType: 'danger', okLabel: 'حذف', onOk: async () => { const r = await SETT().removeDoc(it.id); if (!r.ok) return fail(r, 'الحذف'); K.toast('اتحذفت', 'success'); loadDocs(); redraw(); } }); return ''; }
      return 'ماقدرتش أفتحه';
    }
    // an edit
    const F = fieldOf(sec, k); if (!F) return 'الإعداد ده مش موجود';
    if (VALUE_KINDS.includes(F.kind)) return fieldPopup(F, x.value);
    if (F.kind === 'page') { const p = PAGE3[k] || [sec, '']; return { page: { title: F.name || F.label, text: p[1] + ' — الشات هنا بيفضل زي ما هو وترجعله من «الذكاء الاصطناعي».', sec: p[0], label: 'روح للصفحة' } }; }
    if (k === '@reset') { brandResetAsk(); return ''; }
    if (k === '@fake') { const FK = window.IBFakeDiscount; const PD0 = window.IbtekrProducts; if (!FK || !PD0 || !PD0.fakeRule) return 'الخصم الوهمي مش جاهز — جرّب تاني';
      FK.editor({ title: 'الخصم الوهمي الافتراضي', rule: PD0.fakeRule(C.makers.fake), onSave: (r) => { const S1 = SETT(); const run = S1.saveFake ? S1.saveFake(r) : S1.save('makers', { fake: r });
        Promise.resolve(run).then((res) => { if (res && res.ok === false) return fail(res, 'الحفظ'); C.makers.fake = r; K.toast(r ? 'اتحفظت الشرايح' : 'رجع للطريقة القديمة', 'success'); redraw(); }); } }); return ''; }
    if (k === '@preview') { stmtPreview(C.payout); return ''; }
    if (k === '@signOut') { K.confirm({ title: 'خروج من كل الأجهزة الأخرى؟', text: 'الجلسة دي هتفضل شغالة.', okLabel: 'خروج', onOk: async () => { const A = window.IBAuth; if (A && A.signOutOthers) await A.signOutOthers(); K.toast('اتعمل خروج من الأجهزة التانية'); st.sessions = null; redraw(); } }); return ''; }
    if (k === '@full') { fullExportRun(); return ''; }
    if (k === '@export' || k === '@import' || k === '@template') { const gr = DG() && x.group ? DG().group(x.group) : null; if (!gr) return 'البيانات دي مش موجودة';
      if (k === '@export') exportDialog(gr); else if (k === '@import') importWizard(gr, 'mixed'); else templateDialog(gr, 'mixed'); return ''; }
    if (k === '@schedule') { if (secDirty('hr')) return 'فيه تغييرات مش محفوظة في «الموارد البشرية» — احفظها أو تجاهلها الأول';
      const d = hrDraftOf(); const [kind, key] = String(x.item || '').split(':'); if (!d.schedules[kind] || !d.schedules[kind][key]) return 'وقت العمل ده مش موجود — يمكن اتمسح';
      hrSchedule(d, kind, key, () => persistHr(d).then((r) => { if (r.ok) K.toast('اتحفظ وقت العمل', 'success'); else fail(r, 'الحفظ'); redraw(); })); return ''; }
    if (k === '@holidayConfirm') { const it = ((HR && HR.data && HR.data.holidays) || []).find((y) => String(y.dbId) === String(x.item)); if (!it) return 'العطلة دي مش موجودة';
      if (it.status === 'مؤكد') return 'العطلة دي متأكدة أصلًا';
      K.confirm({ title: 'تأكّد «' + it.name + '»؟', text: 'هتتحسب عطلة رسمية يوم ' + K.dlabel(it.date) + '.', okLabel: 'أكّدها', onOk: () => HR.holidayConfirm(it.dbId).then((r) => { if (r && r.ok) K.toast('اتأكدت العطلة', 'success'); else fail(r); redraw(); }) }); return ''; }
    if (k === '@deposit') { const i = Number(x.item); if (!depRules(C.makers)[i]) return 'القاعدة دي مش موجودة — يمكن اتمسحت'; return depOpen(i); }
    if (k === '@doc') { const it = C.docs.find((y) => String(y.id) === String(x.item)); if (!it) return 'الورقة دي مش موجودة — يمكن اتمسحت'; editDoc(it); return ''; }
    if (k === '@unlock') { const it = (st.locks || []).find((y) => String(y.member) === String(x.item)); if (!it) return 'العضو ده مش مقفول دلوقتي';
      K.confirm({ title: 'تفك القفل عن «' + it.name + '»؟', text: 'هيقدر يجرّب الدخول تاني على طول.', okLabel: 'فك القفل', onOk: async () => { const r = await SETT().loginUnlock(it.member); K.toast(r.ok ? 'اتفك القفل عن ' + it.name : r.message || 'تعذّر فك القفل', r.ok ? 'success' : 'error'); st.locks = null; loadLocks(); redraw(); } }); return ''; }
    return 'ماقدرتش أفتحه';
  }
  // a deposit rule from the chat: the page's popups, saved at once into the row «makers» (the page saves it in a moment by its log)
  function depOpen(i, pre, del) {
    if (secDirty('makers')) return 'فيه تغييرات مش محفوظة في «إعدادات المبتكرين» — احفظها أو تجاهلها الأول';
    const before = JSON.parse(JSON.stringify(depRules(C.makers)));
    const after = (msg) => SETT().save('makers', { depositRules: depRules(C.makers).slice() }).then((r) => { if (!r.ok) { C.makers.depositRules = before; fail(r, 'الحفظ'); } else { K.logEvent('settings.change', 'سياسة العربون = ' + depRules(C.makers).length + ' قاعدة'); K.toast(msg || 'اتحفظ', 'success'); }
      listsLanded(); if (window.IBPages.current === 'settings') R(); });
    if (del) depDel(C.makers, i, () => after('اتمسحت القاعدة')); else depEdit(C.makers, i, after, pre);
    return '';
  }

  // ---------- the activity log (decision 18) ----------
  const ACT_PAGES = [['', 'الصفحة: الكل'], ['auth', 'الدخول'], ['dashboard', 'لوحة التحكم'], ['order', 'الأوردرات'], ['vendor', 'المبتكرين'], ['accounts', 'الحسابات'], ['product', 'المنتجات'], ['cs', 'خدمة العملاء'], ['inventory', 'المخزون'], ['ticket', 'طلبات الفريق'], ['hr', 'الموارد البشرية'], ['mkt', 'التسويق'], ['settings', 'الإعدادات'], ['profile', 'ملفي']];
  const AF = () => (st.act = st.act || { actor: '', prefix: '', from: '', to: '', page: 0, rows: null, more: false, loading: false, key: '' });
  // comments decision 80 (the owner 15 Nov — «كل سجلات الحركات يبقي فيها فلتر التاريخ … ملقيكش عاملي اتنين فلتر تاريخ جنب بعض»): the
  // log's period is the system's one picker (IBReportBlocks.logPeriod('activity')) — the two «من» / «إلى» fields are gone
  const actPer = () => { const RB = window.IBReportBlocks; return RB && RB.logRange ? RB.logRange('activity') : null; };
  async function loadActivity() {
    const a = AF(); const per = actPer(); a.from = per ? per.from : ''; a.to = per ? per.to : '';
    const key = JSON.stringify([a.actor, a.prefix, a.from, a.to, a.page]); if (a.key === key && a.rows) return; a.key = key; a.loading = true; R();
    const r = await SETT().activity({ actor: a.actor || undefined, prefix: a.prefix || undefined, from: a.from || undefined, to: a.to || undefined, page: a.page });
    if (a.key !== key) return; a.loading = false; a.rows = r.ok ? r.rows : []; a.more = !!(r.ok && r.more); if (!r.ok) K.toast(r.message || 'تعذّر قراية السجل', 'error'); R();
  }
  const fmtAt = (iso) => { const d = new Date(iso); if (isNaN(d)) return '—'; return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); };
  const valText = (v) => (v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.join('، ') : typeof v === 'object' ? Object.entries(v).map(([k, x]) => k + ': ' + (typeof x === 'object' ? JSON.stringify(x) : x)).join(' · ') : String(v)).slice(0, 160);
  function activity() {
    const a = AF(); const RB = window.IBReportBlocks; const per = actPer();
    if ((a.from || '') !== (per ? per.from : '') || (a.to || '') !== (per ? per.to : '')) { a.page = 0; a.rows = null; } // the period changed: the first page of it
    if (a.rows === null && !a.loading) loadActivity();
    const members = S.members.slice().sort((x, y) => x.name.localeCompare(y.name, 'ar'));
    const sel = (id, label, value, opts, on) => U.Select({ id, label: '', options: opts.map(([v, l]) => ({ value: v, label: l })), value, onChange: (v) => { on(v); a.page = 0; a.rows = null; loadActivity(); } });
    const rows = (a.rows || []).map((r) => [h('span', { class: 't-small', dir: 'ltr' }, fmtAt(r.at)), r.actorName, r.page, h('code', { dir: 'ltr' }, r.action), h('span', { class: 'wrap t-small' }, [r.entityId ? r.entity + ' ' + r.entityId : r.entity, valText(r.oldValue) && valText(r.newValue) ? valText(r.oldValue) + ' ← ' + valText(r.newValue) : valText(r.newValue) || valText(r.oldValue)].filter(Boolean).join(' · '))]);
    const csv = () => { const lines = [['الوقت', 'العضو', 'الصفحة', 'الإجراء', 'التفاصيل']].concat((a.rows || []).map((r) => [r.at, r.actorName, r.page, r.action, [r.entity, r.entityId, valText(r.oldValue), valText(r.newValue)].filter(Boolean).join(' · ')])); const esc = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; K.saveFile('activity-' + K.TODAY + '.csv', new Blob(['﻿' + lines.map((l) => l.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })); LOGV('settings.activity.export', (a.rows || []).length + ' صف'); };
    // ش43 (the owner 17 Nov — «شيل العضو و الصفحة من برا و ضيف زرار ملفات جمب زرار حفظ … اقدر اعمل منه اكسبورت زي بقية السيستم و الغي السطر ده
    // كله من الجدول»): no row over the table — the member and the page are in the head's «فلتر» (autoFilter), and the export is «الملفات» by «حفظ»
    st.actFiles = { csv, xlsx: () => { const L = a.rows || []; if (!L.length) { K.toast('مفيش أحداث تتصدّر'); return; } K.xlsxExport('activity-' + K.TODAY + '.xlsx', 'سجل النشاط', [['الوقت', 'العضو', 'الصفحة', 'الإجراء', 'التفاصيل']].concat(L.map((r) => [r.at, r.actorName, r.page, r.action, [r.entity, r.entityId, valText(r.oldValue), valText(r.newValue)].filter(Boolean).join(' · ')]))); LOGV('settings.activity.export', L.length + ' صف'); },
      tsv: () => { const L = a.rows || []; const t = [['الوقت', 'العضو', 'الصفحة', 'الإجراء', 'التفاصيل']].concat(L.map((r) => [r.at, r.actorName, r.page, r.action, [r.entity, r.entityId, valText(r.newValue)].filter(Boolean).join(' · ')])).map((l) => l.map((v) => String(v == null ? '' : v).replace(/[\t\n]/g, ' ')).join('\t')).join('\n'); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => K.toast('اتنسخ — الصقه في Google Sheets', 'success'), () => K.toast('ماقدرناش ننسخ — نزّله Excel', 'error')); } };
    void sel; void members; // the member / page filters are the head's «فلتر» now
    return [RB && RB.logPeriod ? RB.logPeriod('activity') : null, K.Section('سجل النشاط', [
      a.loading && !a.rows ? h('p', { class: 't-small help' }, 'بنحمّل…') : rows.length ? U.Table({ cls: 'act-tbl', headers: ['الوقت', 'العضو', 'الصفحة', 'الإجراء', 'التفاصيل'], rows }) : K.Empty('مفيش أحداث بالفلاتر دي', 'غيّر الفلاتر أو الفترة.'),
      h('div', { class: 'acts-inline' }, Button({ size: 'sm', label: '‹ الأحدث', disabled: !a.page, onClick: () => { a.page = Math.max(0, a.page - 1); a.rows = null; loadActivity(); } }), h('span', { class: 't-small help' }, 'صفحة ' + (a.page + 1) + (a.rows ? ' · ' + a.rows.length + ' حدث' : '')), Button({ size: 'sm', label: 'الأقدم ›', disabled: !a.more, onClick: () => { a.page += 1; a.rows = null; loadActivity(); } }))],
      null, { noun: ['حدث', 'الأحداث'], sub: 'كل كتابة في السيستم بتتسجل بالعضو والصفحة والإجراء — 100 حدث في الصفحة · الأرقام والنصوص الحساسة مش بتتسجل' }),
      K.Section('إعدادات السجل', [row('تسجيل عمليات العرض للبيانات الحساسة', 'مين شاف رقم هاتف عميل أو حساب بنكي لمبتكر — بيتسجل دايمًا (الكشف بيتسجل في السيرفر)', C.actSet.sensitiveViews !== false, (v) => { C.actSet.sensitiveViews = v; }), row('تنبيه عند تغيير صلاحيات أو أدوار', 'يروح للأدمن في الجرس فورًا', C.actSet.permAlert !== false, (v) => { C.actSet.permAlert = v; })], null, { sub: 'الاحتفاظ بالسجل من «البيانات»' })].filter(Boolean);
  }

  // ---------- the security section (decision 19): my sessions + the company policies ----------
  async function loadSessions() { if (st.sessLoading) return; st.sessLoading = true; const r = await SETT().sessions(); st.sessLoading = false; st.sessions = r.ok ? r.sessions : []; if (!r.ok) K.toast(r.message || 'تعذّر قراية الجلسات', 'error'); R(); }
  // owner batch 2 decision 27 (0102): the members locked out now, with «فك القفل» (the admin)
  async function loadLocks() { if (st.locksLoading) return; st.locksLoading = true; const r = await SETT().loginLocks(); st.locksLoading = false; st.locks = r.ok ? r.rows : []; R(); }
  function lockedList() {
    if (!st.locks && !st.locksLoading) loadLocks();
    const L = st.locks || [];
    const until = (iso) => { const d = new Date(iso); return isNaN(d) ? '—' : K.t12(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)); };
    return h('div', { 'data-login-locks': String(L.length) }, h('b', null, 'مقفولين دلوقتي (' + L.length + ')'), L.length ? U.Table({ cls: 'mini-table', headers: ['العضو', 'القفل لحد', ''], rows: L.map((x) => [x.name, until(x.until),
      Button({ type: 'text', size: 'sm', label: 'فك القفل', attrs: { 'data-login-unlock': x.member }, onClick: async () => { const r = await SETT().loginUnlock(x.member); K.toast(r.ok ? 'اتفك القفل عن ' + x.name : r.message || 'تعذّر فك القفل', r.ok ? 'success' : 'error'); st.locks = null; loadLocks(); } })]) })
      : h('p', { class: 't-small help', style: 'margin:4px 0 0' }, st.locksLoading ? 'بنحمّل…' : 'مفيش حد مقفول دلوقتي.'));
  }
  function security() {
    const s = C.security; const me = K.member(K.ME) || { name: '', twofa: false };
    if (!st.sessions && !st.sessLoading) loadSessions();
    const sess = st.sessions || [];
    return [K.Section('حسابي', [vrow('كلمة السر والتحقق بخطوتين', (me.twofa ? 'التحقق بخطوتين مفعّل' : 'التحقق بخطوتين مش مفعّل') + ' — التغيير من «ملفي › بيانات العضو»', Button({ size: 'sm', label: 'افتح ملفي', onClick: () => { location.hash = 'profile-security'; } }))], null, { sub: 'كلمة السر بتتغير من ملفك وبيتعمل خروج من الأجهزة التانية' }),
      K.Section('الجلسات النشطة', st.sessLoading && !st.sessions ? h('p', { class: 't-small help' }, 'بنحمّل…') : U.Table({ headers: ['الجهاز', 'IP', 'آخر نشاط', 'الحالة', ''], rows: sess.map((x) => [x.device, h('span', { dir: 'ltr' }, x.ip || '—'), h('span', { dir: 'ltr' }, fmtAt(x.refreshedAt)), K.Tag(x.current ? 'brand' : 'success', x.current ? 'الجلسة الحالية' : (x.aal === 'aal2' ? 'نشطة · 2FA' : 'نشطة')), x.current ? '—' : Button({ type: 'text', size: 'sm', label: 'خروج', attrs: { 'data-sess-out': x.id }, onClick: async () => { const r = await SETT().revokeSession(x.id); if (!r.ok) return fail(r, 'الخروج'); K.toast('اتعمل خروج من ' + x.device); st.sessions = null; loadSessions(); } })]) }),
        [Button({ label: 'خروج من كل الأجهزة الأخرى', attrs: { 'data-sess-others': '' }, onClick: () => K.confirm({ title: 'خروج من كل الأجهزة الأخرى؟', text: 'الجلسة دي هتفضل شغالة.', okLabel: 'خروج', onOk: async () => { const A = window.IBAuth; if (A && A.signOutOthers) { await A.signOutOthers(); } K.toast('اتعمل خروج من الأجهزة التانية'); st.sessions = null; loadSessions(); } }) })], { sub: 'جلساتك انت بس — جلسات الأعضاء بتتقفل بإيقاف العضو من الفريق' }),
      K.Section('سياسات الشركة (أدمن)', [row('إلزام التحقق بخطوتين لكل الأعضاء', 'لو اتفعّل: العضو اللي من غير 2FA بيتحوّل لشاشة التفعيل في أول دخول ومايعدّيش', !!s.force2fa, (v) => { s.force2fa = v; }), row('انتهاء الجلسة بعد عدم النشاط', 'تحذير قبلها بدقيقة ثم خروج تلقائي', s.idle !== false, (v) => { s.idle = v; }),
        h('div', { class: 'grid3' }, pick(s, 'pwMin', 'sp-pw', 'الحد الأدنى لكلمة السر', ['8 أحرف + رقم', '8 أحرف + رقم + رمز']), pick(s, 'idleDesktop', 'sp-id', 'انتهاء الجلسة (ديسكتوب)', ['4 ساعات', '8 ساعات (تحذير قبلها بدقيقة)', '12 ساعة']), pick(s, 'idleMobile', 'sp-im', 'انتهاء الجلسة (موبايل)', ['1 يوم', '7 أيام', '30 يوم'])),
        h('div', { class: 'grid3', 'data-login-lock': '' }, pick(s, 'lockAttempts', 'sp-la', 'قفل الدخول بعد', ['3', '5', '7', '10'], 'محاولات غلط ورا بعض — العدّاد على السيرفر'), pick(s, 'lockMinutes', 'sp-lm', 'مدة القفل (دقايق)', ['5', '15', '30', '60', '1440'], '1440 = يوم كامل · الأدمن يقدر يفك القفل قبلها')),
        lockedList(), vrow('تقييد الدخول من IP محددة', 'مش متاح في الخطة الحالية', K.Tag('neutral', 'مش متاح')),
        vrow('تجربة: تحذير انتهاء الجلسة', 'يعرض التحذير اللي بيظهر قبل الخروج التلقائي بدقيقة', Button({ size: 'sm', label: 'اعرض التحذير', onClick: () => window.IBShell.sessionWarning() }))], null, { sub: 'بتُطبَّق على كل الأعضاء مع الدخول الجاي' })];
  }

  // ---------- the company papers (decision 20) ----------
  async function loadDocs() { if (!isAdminMe()) return; const r = await SETT().docs(); if (!r.ok) return; C.docs.splice(0, C.docs.length, ...r.docs.map((d) => ({ id: d.id, name: d.name, type: d.type, no: d.docNo, issued: d.issued || '', expires: d.expires || '', file: d.path.split('/').pop(), size: d.size ? Math.max(1, Math.round(d.size / 1024)) + 'KB' : '—', notes: d.notes, at: String(d.createdAt).slice(0, 10), path: d.path, mime: d.mime }))); if (window.IBPages.current === 'settings') R(); }
  function editDoc(x, pre) { // pre: what the developer's chat was told (2026-11-29-settings-chat.md decision 18)
    const isNew = !x; let file = null;
    K.form({ title: isNew ? 'رفع ورقة رسمية' : 'تعديل «' + x.name + '»', submitLabel: isNew ? 'احفظ الورقة' : 'احفظ',
      values: x ? { name: x.name, type: x.type, no: x.no || '', issued: x.issued || '', expires: x.expires || '', notes: x.notes || '', file: x.file } : Object.assign({ name: '', type: 'السجل التجاري', no: '', issued: '', expires: '', notes: '', file: '' }, pre && pre.name ? { name: pre.name } : {}, pre && DOC_TYPES.includes(pre.type) ? { type: pre.type } : {}),
      fields: (f, e, set) => [isNew ? (() => { const inp = h('input', { type: 'file', class: 'sr-file', id: 'doc-up', accept: 'application/pdf,image/png,image/jpeg,image/webp', onChange: () => { const fl = inp.files[0]; if (!fl) return; file = fl; if (!f.name) set('name', fl.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')); set('file', fl.name, true); } });
          return h('div', null, h('label', { class: 'drop' + (e.file ? ' err' : ''), for: 'doc-up', tabindex: '0', role: 'button', 'data-doc-drop': '', onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); inp.click(); } } }, Icon('upload'), h('b', null, f.file || 'ارفع الملف'), h('small', null, 'PDF أو صورة · لحد 20MB'), inp), e.file ? h('div', { class: 'err-msg', role: 'alert' }, e.file) : null); })() : h('div', { class: 'file-row', 'data-doc-file': '' }, Icon('file', 'sm'), h('b', { dir: 'auto' }, x.file), h('small', { class: 'help' }, x.size)),
        K.field.text('name', 'اسم الملف', f, e, set, { required: true, help: 'الاسم اللي هتدوّر بيه بعدين — مثلًا «السجل التجاري 2027»' }),
        K.two(K.field.select('type', 'النوع', DOC_TYPES, f, e, set, { required: true }), K.field.text('no', 'رقم الورقة', f, e, set, { dir: 'ltr' })),
        K.two(U.DateField({ id: 'doc-is', label: 'تاريخ الإصدار', value: f.issued, today: TODAY_S, onChange: (v) => set('issued', v, true) }), U.DateField({ id: 'doc-ex', label: 'تاريخ الانتهاء', value: f.expires, today: TODAY_S, error: e.expires, onChange: (v) => set('expires', v, true), help: 'سيبه فاضي لو مالهاش انتهاء — هننبّهك قبلها بـ 30 يوم' })),
        K.field.area('notes', 'ملاحظات', f, e, set, { rows: 2 })],
      validate: (f) => Object.assign(K.req(f, ['name', 'type']), isNew && !file ? { file: 'ارفع الملف' } : {}, f.issued && f.expires && f.expires < f.issued ? { expires: 'تاريخ الانتهاء قبل الإصدار' } : {}),
      submit: async (f, md) => { const meta = { name: f.name, type: f.type, docNo: f.no, issued: f.issued || null, expires: f.expires || null, notes: f.notes }; const r = isNew ? await SETT().addDoc(file, meta) : await SETT().updateDoc(x.id, meta); if (!r.ok) return fail(r, 'حفظ الورقة'); md.close(); K.toast(isNew ? 'اتحفظت «' + f.name.trim() + '»' : 'اتحفظ', 'success'); loadDocs(); } });
  }
  function docsSec() {
    const q = (st.dq || '').trim(); const tp = st.dtype || 'all';
    const list = C.docs.filter((x) => (tp === 'all' || x.type === tp) && (!q || [x.name, x.type, x.no, x.file, x.notes].some((v) => v && String(v).includes(q))));
    const soon = C.docs.filter((x) => x.expires && daysTo(x.expires) <= 30);
    const search = h('input', { type: 'search', class: 'input', id: 'doc-q', placeholder: 'دوّر باسم الملف أو النوع أو الرقم', 'aria-label': 'بحث في الأوراق', value: st.dq || '' });
    search.addEventListener('input', () => { st.dq = search.value; R(); setTimeout(() => { const s = document.getElementById('doc-q'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 0); });
    const types = ['all'].concat(DOC_TYPES.filter((t) => C.docs.some((x) => x.type === t)));
    const open = async (x) => { const r = await SETT().docUrl(x.id); if (!r.ok) return fail(r, 'فتح الملف'); window.open(r.url, '_blank', 'noopener'); };
    const rows = list.map((x) => { const s = docState(x); return [h('span', { class: 'doc-n' }, Icon('file', 'sm'), h('span', null, h('b', null, x.name), h('small', { class: 'help', dir: 'ltr' }, x.file + ' · ' + x.size))), x.type, x.no ? K.Num(x.no) : '—', K.Num(fmtD(x.expires)), K.Tag(s[0], s[1]),
      K.RowMenu([{ label: 'عرض / تنزيل', icon: 'eye', run: () => open(x) }, { label: 'تعديل', icon: 'edit', run: () => editDoc(x) }, { label: 'حذف', danger: true, run: () => K.confirm({ title: 'تحذف «' + x.name + '»؟', text: 'الملف هيتمسح من الخزنة.', okType: 'danger', okLabel: 'حذف', onOk: async () => { const r = await SETT().removeDoc(x.id); if (!r.ok) return fail(r, 'الحذف'); K.toast('اتحذفت «' + x.name + '»'); loadDocs(); } }) }], 'إجراءات ' + x.name)]; });
    return [soon.length ? U.InlineNote({ kind: soon.some((x) => daysTo(x.expires) < 0) ? 'error' : 'warning', children: soon.map((x) => '«' + x.name + '» ' + docState(x)[1]).join(' · ') + ' — جدّدها وارفع النسخة الجديدة.' }) : null,
      K.Section('الأوراق الرسمية', [h('div', { class: 'toolbar doc-bar' }, h('label', { class: 'search search-field' }, Icon('search', 'sm'), search), U.Select({ id: 'doc-type', label: '', options: types.map((t) => ({ value: t, label: t === 'all' ? 'النوع: الكل' : 'النوع: ' + t })), value: tp, onChange: (v) => { st.dtype = v; R(); } })),
        list.length ? U.Table({ cls: 'doc-tbl', headers: ['الملف', 'النوع', 'الرقم', 'الانتهاء', 'الحالة', ''], rows }) : K.Empty(q || tp !== 'all' ? 'مفيش ورقة بالاسم ده' : 'لسه مفيش أوراق', q || tp !== 'all' ? 'جرّب اسم تاني أو امسح البحث.' : 'ارفع السجل التجاري والبطاقة الضريبية عشان تلاقيهم هنا.')],
        Button({ type: 'brand', size: 'sm', icon: 'plus', label: 'رفع ورقة', attrs: { 'data-doc-add': '' }, onClick: () => editDoc() }), { noun: ['ورقة', 'الأوراق'], sub: 'للأدمن بس · العرض بلينك موقّع 60 ثانية وبيتسجل · التنبيه قبل الانتهاء بـ 30 يوم من المحرك' })];
  }

  // ---------- the logos (decision 21): bucket settings, every member reads them by a signed link ----------
  function logoSlot([tone, label, use, bg, mark]) {
    const cur = window.IBLogo.get(tone); const id = 'logo-up-' + tone;
    const inp = h('input', { type: 'file', class: 'sr-file', id, accept: 'image/svg+xml,image/png,image/webp', onChange: async () => { const f = inp.files[0]; if (!f) return;
      if (!/^image\/(svg\+xml|png|webp)$/.test(f.type)) { K.toast('ارفع SVG أو PNG أو WebP', 'error'); return; } if (f.size > 2 * 1024 * 1024) { K.toast('الصورة أكبر من 2MB — صغّرها الأول', 'error'); return; }
      const r = await SETT().uploadLogo(tone, f); if (!r.ok) return fail(r, 'رفع اللوجو'); const url = await SETT().logoUrl(r.path); window.IBLogo.set(tone, url); LOGV('settings.brand.logo', label); K.toast('اتغيّر ' + label, 'success'); R(); } });
    return h('div', { class: 'logo-slot', 'data-logo-slot': tone }, h('div', { class: 'logo-pv ' + bg }, window.IBLogo.Logo({ tone: mark ? 'color' : tone, width: mark ? 56 : 170, mark })),
      h('div', { class: 'logo-meta' }, h('b', null, label), h('small', { class: 'help' }, use), cur ? K.Tag('gold', 'مرفوع') : K.Tag('neutral', 'الأصلي')),
      h('div', { class: 'acts-inline start' }, h('label', { class: 'btn btn-default sm', for: id, tabindex: '0', role: 'button', 'data-logo-up': tone, onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } } }, Icon('upload', 'sm'), h('span', null, cur ? 'غيّر الصورة' : 'ارفع صورة')), inp,
        cur ? Button({ type: 'text', size: 'sm', label: 'رجّع الأصلي', attrs: { 'data-logo-reset': tone }, onClick: async () => { const logos = Object.assign({}, (SETT().section('brand') || {}).logos || {}); delete logos[tone]; const r = await SETT().save('brand', { logos }); if (!r.ok) return fail(r, 'الحفظ'); window.IBLogo.set(tone, null); LOGV('settings.brand.logo', label + ' · الأصلي'); K.toast('رجع اللوجو الأصلي'); R(); } }) : null));
  }

  // ---------- «شاشة التحميل» و«أيقونة المتصفح» (the owner 16 Nov: «اعمل ف الاعدادات مكان اعدل منه ال preloaded و ال fav icon ف اعدادات
  // الهوية البصرية»): the row «brand» { loader, favicon } — IBLoader (js/pages/loader.js) cleans, applies and remembers them; saved at once
  function loaderSecs() {
    const L = window.IBLoader; if (!L || !L.clean) return [];
    const b = SETT().section('brand') || {}; const cur = L.clean(b.loader); const fav = L.cleanFavicon(b.favicon); const custom = !!b.loader;
    const saveLoader = async (next, what) => { const v = next ? L.clean(next) : null; const r = await SETT().save('brand', { loader: v }); if (!r.ok) return fail(r, 'الحفظ'); L.apply(v); LOGV('settings.brand.loader', what); K.toast(v ? 'اتحفظت شاشة التحميل' : 'رجعت شاشة التحميل الأصلية', 'success'); R(); };
    // the owner 16 Nov: no colours and no «دودة اللوجو» button — the worm stays in the logo's colours; a picture of one's own or «رجّع الأصلي»
    const keep = { kind: cur.kind, image: cur.image, spin: cur.spin, speed: cur.speed };
    const set = (k, v, what) => saveLoader(Object.assign({}, keep, { [k]: v }), what);
    const readData = (f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result || '')); r.onerror = () => ok(''); r.readAsDataURL(f); });
    const imgIn = h('input', { type: 'file', class: 'sr-file', id: 'ldr-up', accept: 'image/png,image/gif,image/webp', onChange: async () => { const f = imgIn.files[0]; imgIn.value = ''; if (!f) return;
      if (!/^image\/(png|gif|webp)$/.test(f.type)) { K.toast('ارفع PNG أو GIF أو WebP', 'error'); return; } if (f.size > 200 * 1024) { K.toast('الصورة أكبر من 200KB — صغّرها الأول', 'error'); return; }
      const d = await readData(f); if (!L.clean({ kind: 'image', image: d }).image) { K.toast('الصورة دي مش مقبولة', 'error'); return; }
      saveLoader(Object.assign({}, keep, { kind: 'image', image: d }), 'صورة'); } });
    const upLabel = (txt) => h('label', { class: 'btn btn-default sm', for: 'ldr-up', tabindex: '0', role: 'button', 'data-ldr-up': '', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); imgIn.click(); } } }, Icon('upload', 'sm'), h('span', null, txt));
    const pv = h('div', { class: 'ldr-pv', 'data-ldr-pv': '' }, L.mark(88), h('span', { class: 'ldr-sm acts-inline' }, L.mark(24), h('span', { class: 't-small help' }, 'بنحمّل…')));
    const loaderSec = K.Section('شاشة التحميل (Preloader)', [pv,
      vrow('الصورة', cur.kind === 'image' ? 'بتظهر مكان دودة اللوجو في كل تحميل — «رجّع الأصلي» يرجّع الدودة' : 'صورة متحركة من عندك مكان دودة اللوجو (GIF / PNG / WebP لحد 200KB)', h('div', { class: 'acts-inline start' }, upLabel(cur.kind === 'image' ? 'غيّر الصورة' : 'صورة من عندي'), imgIn,
        cur.kind === 'image' ? h('label', { class: 'acts-inline', 'data-ldr-spin': '' }, h('input', { type: 'checkbox', id: 'ldr-spin', checked: cur.spin, onChange: (e) => set('spin', !!e.target.checked, 'لف ' + (e.target.checked ? 'شغال' : 'واقف')) }), h('span', null, 'لفّ الصورة')) : null)),
      vrow('السرعة', 'لفّة كاملة كل قد إيه', U.Select({ id: 'ldr-speed', label: 'السرعة', value: String(cur.speed), options: [['2.6', 'بطيئة'], ['1.7', 'عادية'], ['1.1', 'سريعة']].concat([['2.6', '1.7', '1.1'].includes(String(cur.speed)) ? [] : [[String(cur.speed), cur.speed + ' ثانية']]]).map(([v, l]) => ({ value: v, label: l })), onChange: (v) => set('speed', Number(v), 'السرعة ' + v) })),
    ].filter(Boolean), custom ? Button({ type: 'text', size: 'sm', label: 'رجّع الأصلي', attrs: { 'data-ldr-reset': '' }, onClick: () => saveLoader(null, 'الأصلي') }) : null, { sub: 'بتظهر أول ما السيستم يفتح ومع أي تحميل أو حفظ · بتتغير عند الكل على طول', cols: false, th: false });
    // the favicon: any picture → a 64 × 64 PNG drawn here (centred, whole) → the row
    const saveFav = async (v, what) => { const r = await SETT().save('brand', { favicon: v }); if (!r.ok) return fail(r, 'الحفظ'); L.favicon(v); LOGV('settings.brand.favicon', what); K.toast(v ? 'اتغيّرت أيقونة المتصفح' : 'رجعت أيقونة المتصفح الأصلية', 'success'); R(); };
    const favIn = h('input', { type: 'file', class: 'sr-file', id: 'fav-up', accept: 'image/png,image/svg+xml,image/webp,image/jpeg,image/x-icon,image/vnd.microsoft.icon', onChange: async () => { const f = favIn.files[0]; favIn.value = ''; if (!f) return;
      if (f.size > 2 * 1024 * 1024) { K.toast('الصورة أكبر من 2MB', 'error'); return; }
      const src = await readData(f); const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); const k = Math.min(64 / (img.naturalWidth || 64), 64 / (img.naturalHeight || 64)); const w = (img.naturalWidth || 64) * k; const hh = (img.naturalHeight || 64) * k; x.drawImage(img, (64 - w) / 2, (64 - hh) / 2, w, hh);
        const d = c.toDataURL('image/png'); if (!L.cleanFavicon(d)) { K.toast('الأيقونة دي مش مقبولة — جرّب صورة أبسط', 'error'); return; } saveFav(d, 'صورة'); };
      img.onerror = () => K.toast('الصورة دي مابتتقريش — ارفع PNG أو SVG', 'error'); img.src = src; } });
    const favNow = fav || (document.querySelector('link[rel~="icon"]') || {}).href || null;
    const favSec = K.Section('أيقونة المتصفح (Favicon)', [
      h('div', { class: 'fav-pv', 'data-fav-pv': '' }, favNow ? h('img', { class: 'fav-big', src: favNow, alt: '' }) : h('span', { class: 'fav-big' }), h('span', { class: 'fav-tab' }, favNow ? h('img', { src: favNow, alt: '' }) : null, h('span', null, document.title || 'نظام إبتكر'))),
      vrow('الأيقونة', 'اللي بتظهر في تاب المتصفح وفي المفضّلة — أي صورة مربعة (PNG / SVG / ICO)، بتتصغّر لـ 64×64', h('div', { class: 'acts-inline start' }, h('label', { class: 'btn btn-default sm', for: 'fav-up', tabindex: '0', role: 'button', 'data-fav-up': '', onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); favIn.click(); } } }, Icon('upload', 'sm'), h('span', null, fav ? 'غيّر الأيقونة' : 'ارفع أيقونة')), favIn)),
    ], fav ? Button({ type: 'text', size: 'sm', label: 'رجّع الأصلي', attrs: { 'data-fav-reset': '' }, onClick: () => saveFav(null, 'الأصلي') }) : null, { cols: false, th: false });
    return [loaderSec, favSec];
  }

  // ---------- the AI providers (decision 14): the defaults per section and per tool, from the row «ai» ----------
  const PROV = { text: { label: 'المحتوى (النصوص)', options: [['claude', 'Claude (Anthropic)'], ['openai', 'ChatGPT (OpenAI)'], ['gemini', 'Gemini (Google)']], tools: [['products', 'المنتجات والاستوديو'], ['marketing', 'التسويق'], ['buyer', 'الميديا باير']] },
    image: { label: 'الصور', options: [['magnific', 'Magnific (كريدت)'], ['openai', 'OpenAI gpt-image'], ['gemini', 'Gemini Nano Banana']], tools: [['studio', 'استوديو المنتجات'], ['campaign', 'كامبينات التسويق'], ['tool', 'أداة الصور']] },
    voice: { label: 'الصوت', options: [['magnific', 'Magnific (عبر الجسر)']], tools: [] }, // Safwat 7 Dec: ElevenLabs out of the system
    video: { label: 'الفيديو', options: [['magnific', 'Magnific (Seedance / Kling عبر الجسر)'], ['higgsfield', 'Higgsfield (API)'], ['veo', 'Google Veo (بمفتاح Gemini)']], tools: [] } };
  // the owner 22 Nov (2026-11-22-model-routing.md decision 12 — «متظهرش في اختيار المزودين الشركات لو مش مربوطة … تجيب بس الشغال»): a
  // company is offered only while it is linked and working (its card «متصل» — Magnific's images by the API key, its voice and video
  // by the linked account); the one chosen now stays in its list, marked, so the control never shows another than the server uses
  const PROV_CARD = { text: { claude: 'claude', openai: 'openai', gemini: 'gemini' }, image: { magnific: 'magnific:api', openai: 'openai', gemini: 'gemini' },
    voice: { magnific: 'magnific:bridge' }, video: { magnific: 'magnific:bridge', higgsfield: 'higgsfield', veo: 'gemini' } };
  function provLive(k, id) {
    const [cid, part] = String((PROV_CARD[k] || {})[id] || '').split(':'); const x = C.integrations.find((y) => y.id === cid); if (!x || x.paused) return false;
    if (part === 'api') return !!(x.link && x.link.ready); if (part === 'bridge') return !!(x.bridge && x.bridge.linked);
    return x.status === 'متصل';
  }
  // the owner 22 Nov («جملة إختيار مزودين الذكاء الاصطناعي تلقائيا و جمبيها راديو باتون … لو شلت الاختيار التلقائي … يكتب اسم الشركة و
  // الموديلز»): the card's switch (IBAIRouting.autoSwitch). On: every field takes a company only. Off: every field takes its company
  // and model from the linked companies' tabs (IBAIRouting.modelField).
  function providersSec() {
    if (!LINKS.at) loadLinks();
    const AIR = window.IBAIRouting && window.IBAIRouting.modelField ? window.IBAIRouting : null;
    const ai = SETT().section('ai') || {}; const P = ai.providers && typeof ai.providers === 'object' ? JSON.parse(JSON.stringify(ai.providers)) : {};
    const auto = !AIR || AIR.routingOf(ai).mode === 'auto';
    const get = (k) => (P[k] && typeof P[k] === 'object' ? P[k] : (P[k] = {}));
    const save = async () => { const r = await SETT().save('ai', { providers: P }); if (!r.ok) return fail(r, 'حفظ مصادر الذكاء'); LOGV('settings.ai.providers', Object.keys(P).map((k) => k + '=' + (P[k].default || 'default')).join(' · ')); K.toast('اتحفظ مصدر الذكاء', 'success'); R(); };
    const sel = (id, label, value, options, on, help) => U.Select({ id, label, help, options: options.map(([v, l]) => ({ value: v, label: l })), value: value || options[0][0], onChange: (v) => { on(v); save(); } });
    // the owner 22 Nov («تبص علي التصميم بحيث يتنظم بشكل احترافي لصفحة المزودين و تقسيمتها»): a box per kind of content — its icon, what
    // it is for and how many of its companies are linked — with the section's own choice beside its tools' overrides
    const blocks = Object.keys(PROV).map((k) => { const d = PROV[k]; if (k === 'video') return videoPointer(d); if (k === 'image') return imagePointer(d); const cur = get(k); const eff = d.options.some(([v]) => v === cur.default) ? cur.default : d.options[0][0];
      const live = (v) => !!LINKS.at && provLive(k, v);
      const offer = (keep) => d.options.filter(([v]) => live(v) || v === keep).map(([v, l]) => [v, live(v) || !LINKS.at ? l : l + ' — مش مربوط']); // before the links are read: the chosen one alone, unmarked
      const field = (t, label) => AIR.modelField({ id: 'prov-' + k + (t ? '-' + t : ''), label, title: t ? [d.label, ' › ', label] : [d.label], section: k, tool: t, live: (v) => provLive(k, v), read: !!LINKS.at, redraw: R });
      const main = auto ? sel('prov-' + k, 'مصدر الذكاء الخارجي', eff, offer(eff), (v) => { cur.default = v; }, LINKS.at && !live(eff) ? 'مصدر الذكاء ده مش مربوط — اربطه من «الربط بالمنصات» أو اختار مصدر مربوط.' : null)
        : field(null, 'مصدر الذكاء الخارجي والموديل');
      const tools = d.tools.map(([t, tl]) => { if (!auto) return field(t, tl); const tv = (cur.tools || {})[t] || ''; return sel('prov-' + k + '-' + t, tl, tv, [['', 'الافتراضي للقسم']].concat(offer(tv)), (v) => { cur.tools = cur.tools || {}; if (v) cur.tools[t] = v; else delete cur.tools[t]; }); });
      const linked = d.options.filter(([v]) => live(v)); const [ic, what] = PROV_KIND[k];
      const tag = LINKS.at ? (linked.length ? K.Tag('success', ['المربوط: ', String(linked.length)]) : K.Tag('orange', 'مفيش مصدر ذكاء مربوط')) : null;
      return h('div', { class: 'prov-block prov-kind', 'data-prov': k, 'data-prov-size': d.tools.length ? 'wide' : 'half', 'data-prov-live': linked.map(([v]) => v).join(' ') },
        h('div', { class: 'prov-kind-h' }, h('span', { class: 'set-ic' }, Icon(ic)), h('div', { class: 'prov-kind-t' }, h('h3', { class: 't-h6' }, d.label), h('p', { class: 't-small sub' }, what)), tag),
        h('div', { class: 'prov-fields' + (d.tools.length ? '' : ' solo') },
          h('div', { class: 'prov-main' }, d.tools.length ? h('div', { class: 'prov-cap t-small' }, 'للقسم كله') : null, main),
          d.tools.length ? h('div', { class: 'prov-side' }, h('div', { class: 'prov-cap t-small' }, 'تبديل لكل أداة (اختياري)'), h('div', { class: 'prov-tools' }, tools)) : null)); });
    return K.Section('مصادر الذكاء', [AIR ? AIR.autoSwitch({ redraw: R }) : null, U.InlineNote({ children: 'بيظهر هنا مصدر الذكاء المربوط والشغّال بس — المفاتيح من «الربط بالمنصات › الذكاء الاصطناعي». Magnific بالكريدت، والباقي بالدولار على سقف المحتوى الشهري.' }), h('div', { class: 'prov-grid' }, blocks)], null, { sub: 'شركة لكل نوع محتوى، وتبديل لكل أداة لو محتاج' });
  }
  // video tools decision 48 (Safwat 5 Dec): the video block = the tool new campaigns start with and its state, and the way to the video tab
  // (IBVideoSettings — its tools, «اختبار الربط», the caps); the old three-company choice ran the campaigns made before the default only
  function videoPointer(d) {
    const VS = window.IBVideoSettings; const VT = window.IBVideoTools; const sm = VS && VT ? VS.summary() : null; const [ic, what] = PROV_KIND.video;
    const t = sm && sm.def ? VT.tool(sm.def.tool) : null; const on = !!(t && sm.linked.includes(t.id));
    const line = !sm ? 'بنقرا أدوات الفيديو…' : t ? h('span', null, h('bdi', null, t.name), ' «' + (sm.type || VT.WAYS[sm.def.way]) + '» · ', h('bdi', null, (VT.model(t.id, sm.def.model) || { name: sm.def.model }).name), ' — ', h('b', { class: on ? 'ok' : 'bad' }, on ? 'مربوط' : 'مش مربوط')) : 'مفيش أداة';
    const open = () => { st.aiTab = 'vid'; st.aiSub = st.aiSub || {}; st.aiSub.vid = 'products'; R(); window.scrollTo(0, 0); };
    return h('div', { class: 'prov-block prov-kind', 'data-prov': 'video', 'data-prov-size': 'half', 'data-prov-live': sm ? sm.linked.join(' ') : '' },
      h('div', { class: 'prov-kind-h' }, h('span', { class: 'set-ic' }, Icon(ic)), h('div', { class: 'prov-kind-t' }, h('h3', { class: 't-h6' }, d.label), h('p', { class: 't-small sub' }, what)),
        sm ? (sm.linked.length ? K.Tag('success', ['المربوط: ', String(sm.linked.length)]) : K.Tag('orange', 'مفيش أداة فيديو مربوطة')) : null),
      h('div', { class: 'prov-fields solo' }, h('div', { class: 'prov-main prov-video' },
        h('p', { class: 't-small', 'data-prov-video': sm && sm.def ? sm.def.tool : '' }, h('span', { class: 'help' }, 'الكامبين الجديدة بتبدأ بـ: '), line),
        Button({ size: 'sm', label: 'ظبطها من تاب «الفيديو»', iconEnd: 'chevL', attrs: { 'data-prov-video-open': '' }, onClick: open }))));
  }
  // 2026-12-23-ai-models-live.md decision 11 (Safwat 23 Dec — «خليني اختار الموقع و الاداة»): the image block = where the products
  // pages and the new campaigns start and their platform's state, and the way to the images tab (IBImageSettings — the defaults, each
  // platform with its models and prices, «اختبار الربط», the caps); every products page and campaign picks its platform and model itself
  // (IBModelPick / the campaign's menus), so the old company per tool is not picked here any more — what it still serves (the edits, a
  // call with no pick) stays as stored (Magnific on live — the plan's decision 9)
  function imagePointer(d) {
    const IS = window.IBImageSettings; const IT = window.IBImageTools; const sm = IS && IT && IS.summary ? IS.summary() : null; const [ic, what] = PROV_KIND.image;
    const say = (label, p, attr) => { const t = p && IT.tool(p.tool); const m = t ? IT.modelsOf(t.id).find((x) => x.id === p.model) : null;
      const on = !!t && sm.linked.includes(t.id); const low = on && sm.low.includes(t.id);
      return h('p', { class: 't-small', [attr]: t ? t.id : '' }, h('span', { class: 'help' }, label),
        t ? h('span', null, h('bdi', null, t.short || t.name), m ? [' · ', h('bdi', null, m.name)] : null, ' — ', h('b', { class: on && !low ? 'ok' : 'bad' }, low ? 'رصيده خلص' : on ? 'مربوط' : 'مش مربوط')) : 'أول منصة مربوطة'); };
    const open = () => { st.aiTab = 'img'; st.aiSub = st.aiSub || {}; st.aiSub.img = 'camp'; R(); window.scrollTo(0, 0); };
    return h('div', { class: 'prov-block prov-kind', 'data-prov': 'image', 'data-prov-size': 'wide' /* its own row, where its box with the tools was — the voice and the video stay halves side by side */, 'data-prov-live': sm ? sm.linked.join(' ') : '' },
      h('div', { class: 'prov-kind-h' }, h('span', { class: 'set-ic' }, Icon(ic)), h('div', { class: 'prov-kind-t' }, h('h3', { class: 't-h6' }, d.label), h('p', { class: 't-small sub' }, what)),
        sm ? (sm.linked.length ? K.Tag('success', ['المربوط: ', String(sm.linked.length)]) : K.Tag('orange', 'مفيش منصة صور مربوطة')) : null),
      h('div', { class: 'prov-fields solo' }, h('div', { class: 'prov-main prov-video' },
        sm ? say('صور المنتجات بتبدأ بـ: ', sm.products, 'data-prov-image-products') : h('p', { class: 't-small' }, 'بنقرا منصات الصور…'),
        sm ? say('البوستات الجديدة بتبدأ بـ: ', sm.post, 'data-prov-image-post') : null,
        Button({ size: 'sm', label: 'ظبطها من تاب «الصور»', iconEnd: 'chevL', attrs: { 'data-prov-image-open': '' }, onClick: open }))));
  }
  const PROV_KIND = { text: ['edit', 'الكتابة والشات وتحليل الأرقام'], image: ['image', 'صور المنتجات والكامبينات'], voice: ['mic', 'الفويس أوفر في الفيديو'], video: ['play', 'مقاطع الفيديو بالذكاء الاصطناعي'] };
  function aiSec() { return aiSecV6(); } // ش42: the providers are a tab of their own

  // ---------- the lists (decision 8; phase 12 T3 decision 10; owner batch 14 Nov decisions 4 and 8) ----------
  // The statuses (order / confirmation / sub-order) keep their value — accounts_sales, products_report, order_delete, the auto-reply engine
  // and the reports read them by name — and the admin changes only the name the pages show (⋮ «تغيير الاسم», settings.lists.labels).
  // The reasons, the makers' stop reasons and the shipping companies are saved lists: «+ إضافة» next to the title, ⋮ next to each item
  // (تعديل / حذف), the order by dragging the six-dot grip; «أخرى» is always last where it belongs and cannot go.
  const SAVED_LISTS = {
    cancel: { title: 'أسباب الإلغاء والمسح', one: 'سبب', other: true, sub: 'بتظهر في بوب أب «إلغاء» الأوردر (الملغي بيتسجل بسببه في تقرير «أوردرات ملغية») — «أخرى» بتفتح خانة نص إجبارية' },
    returns: { title: 'أسباب المرتجع', one: 'سبب', other: true, sub: 'بتظهر في بوب أب «استرجاع» الأوردر و«مرتجع للمخزن / للمبتكر» للفرعي — «أخرى» بتفتح خانة نص إجبارية' },
    stop: { title: 'أسباب إيقاف المبتكر', one: 'سبب', other: true, sub: 'بتظهر لما مبتكر يتوقف — «أخرى» بتفتح خانة نص' },
    shipping: { title: 'شركات الشحن', one: 'شركة', other: false, sub: 'بتظهر في «شحن كامل من المخزن» وفي «التنبيهات › التوصيل»' },
    // settings-lists-2 (Safwat 28 Nov — 2026-11-28-settings-lists-2.md decision 1): the free lists of the customers and the hub
    csTags: { title: 'تاجز العملاء', one: 'تاج', other: false, sub: 'التاجز الجاهزة في ملف العميل («+ تاج») وفي فلتر العملاء — التاج اللي اتشال بيفضل على العملاء اللي عليهم' },
    invRemove: { title: 'أسباب «شيل من المخزن»', one: 'سبب', other: true, sub: 'بتظهر في «شيل من المخزن» في الجرد — «أخرى» بتفتح خانة نص إجبارية' },
    // 0209 (Safwat 2 Dec): the subscriptions' kinds — the «النوع» column and its popups in «الحسابات › الاشتراكات»
    subKinds: { title: 'أنواع الاشتراكات', one: 'نوع', other: false, sub: 'بتظهر في «النوع» في جدول الاشتراكات وبوب أب الإضافة والتعديل — النوع اللي اتشال بيفضل على الاشتراكات اللي عليه' } };
  const REASON_LISTS = { cancel: SAVED_LISTS.cancel.title, returns: SAVED_LISTS.returns.title };
  function reasonsSec(k) {
    const S0 = SETT(); const L = S0 && S0.lists ? S0.lists() : { cancel: [], returns: [] }; const items = L[k] || []; const def = SAVED_LISTS[k];
    const fixed = (x) => def.other && x === 'أخرى'; const editable = () => items.filter((y) => !fixed(y));
    const saveWith = async (next) => { const r = await S0.saveLists({ [k]: next }); if (!r.ok) return fail(r, 'حفظ القايمة'); LOGV('settings.lists.save', k + ' = ' + next.length); K.toast('اتحفظت القايمة', 'success'); R(); };
    // pre: the name the developer's chat was told (2026-11-29-settings-chat.md decision 11) — the popup opens with it, its button is the member's
    const nameField = (title, v, label, pre) => K.form({ title, values: { v: pre != null && pre !== '' ? pre : v || '' }, fields: (f, e, set) => [K.field.text('v', label, f, e, set, { required: true, maxlength: 60 })],
      validate: (f) => { const e = K.req(f, ['v']); const t = String(f.v || '').trim(); if (!e.v && t !== v && items.includes(t)) e.v = 'موجودة في القايمة'; return e; }, submitLabel: v ? 'حفظ' : 'إضافة',
      submit: (f) => { const t = f.v.trim(); const next = editable(); if (v) next[next.indexOf(v)] = t; else next.push(t); saveWith(next); } });
    const delAsk = (x) => { if (editable().length < 2) return K.toast('لازم يفضل ' + def.one + ' واحد على الأقل', 'error'); K.confirm({ title: 'حذف «' + x + '»', text: 'مش هيظهر في البوب أبات الجديدة؛ اللي اتسجل بيه قبل كده بيفضل زي ما هو.', okType: 'danger', okLabel: 'حذف', onOk: () => saveWith(editable().filter((y) => y !== x)) }); };
    const addTitle = def.one === 'شركة' ? 'شركة شحن جديدة' : def.one === 'نوع' ? 'نوع جديد' : 'سبب جديد';
    LACT[k] = { items: () => items.map((x) => ({ v: x, label: x, hint: fixed(x) ? 'ثابت — بيفتح خانة نص' : '', acts: fixed(x) ? [] : ['rename', 'del'] })),
      add: (x) => nameField(addTitle, '', def.one, x && x.name), rename: (v, x) => nameField('تعديل ' + def.one, v, def.one, x && x.name), del: (v) => delAsk(v) };
    // phase 13 decision 55 (owner 11 Nov — «خلي ترتيب الأعمدة زي ما قلتلك»): the order by dragging the six-dot grip like «تخصيص اللوحة»
    const admin = isAdminMe();
    const rows = items.map((x) => [h('span', { class: 'reason-cell' }, admin ? (!fixed(x) ? K.Grip(x) : h('span', { class: 'dc-grip-sp', 'aria-hidden': 'true' })) : null, h('span', { 'data-reason': x }, x)), fixed(x) ? K.Tag('neutral', 'ثابت — بيفتح خانة نص') : admin ? K.RowMenu([
      { label: 'تعديل', icon: 'sliders', run: () => nameField('تعديل ' + def.one, x, def.one) },
      { label: 'حذف', icon: 'close', danger: true, run: () => delAsk(x) }]) : null]);
    const table = U.Table({ headers: [def.one === 'شركة' ? 'الشركة' : 'السبب', ''], rows });
    if (admin) {
      table.querySelectorAll('[data-reason]').forEach((el) => { const tr = el.closest('tr'); if (!tr) return; tr.setAttribute('data-reason-row', el.getAttribute('data-reason')); if (fixed(el.getAttribute('data-reason'))) tr.dataset.fixed = '1'; });
      K.sortableRows(table, 'data-reason-row', (ids) => { const next = ids.filter((y) => !fixed(y)); if (next.join('\n') !== editable().join('\n')) saveWith(next); });
    }
    return K.Section(def.title, table, admin ? [Button({ label: '+ إضافة', attrs: { 'data-reason-add': k }, onClick: () => nameField(addTitle, '', def.one) })] : null, { th: false, sub: def.sub });
  }
  // a status table: the value in the system, the name the pages show, and ⋮ «تغيير الاسم» / «رجّع الاسم الأصلي» (decision 4) — and
  // owner batch 2 decision 22 (0095): every list adds, deletes (an added one nothing uses) and reorders by the grip. An order status
  // added «بتتحسب زي» a base one (the accounts, reports, delay and auto-reply treat it as its base) with its own WooCommerce slug or its
  // base's; a base one is renamed through its label and its slug changes; status_map is read live (orderStatuses)
  const STATUS_LISTS = { order: ['حالات الأوردر', 'الحالة المضافة بتتحسب زي الحالة الأساسية اللي اخترتها (الحسابات والتقارير والتأخير والرد الآلي) — والأساسية مابتتمسحش، بيتغيّر اسمها والمقابل على الموقع بس. اسحب من الست نقط عشان ترتّب.'], confirm: ['حالات التأكيد', 'الأساسية بيتغيّر اسمها بس — والمضافة بتتمسح لو مافيش أوردر عليها. اسحب من الست نقط عشان ترتّب.'], sub: ['حالات المنتج', '«مؤكد» بتتحط تلقائي لما الأوردر الرئيسي يتأكد · «جاهز للشحن …» بتطلب بوليصة · «مرتجع …» بيفتح بوب أب بسبب · «ملغي» بتتحط تلقائي لما الأوردر الرئيسي يتلغي أو أوردر المبتكر الفرعي يبقى «ملغي» على الموقع — الأساسية بيتغيّر اسمها بس، والمضافة بتتمسح لو مافيش منتج عليها. اسحب من الست نقط عشان ترتّب.'] };
  const LB0 = (k, v) => { const S0 = SETT(); return S0 && S0.statusLabel ? S0.statusLabel(k, v) : v; };
  let statusRows = null; let statusAsked = false; // status_map as the settings page read it (orderStatuses)
  const askStatuses = () => { const S0 = SETT(); if (statusAsked || !S0 || !S0.orderStatuses) return; statusAsked = true; S0.orderStatuses().then((r) => { if (r && r.ok) { statusRows = r.rows; R(); listsLanded(); } else statusAsked = false; }, () => { statusAsked = false; }); };
  const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
  // what the loaded orders use (the orders page's last 12 months): an added confirmation / product status in use is not deleted
  const usedStatus = (kind, v) => { const O = window.IBOrders && window.IBOrders.data ? window.IBOrders.data() : null; const L = (O && O.orders) || []; return kind === 'confirm' ? L.some((o) => o.cf === v) : L.some((o) => (o.subs || []).some((x) => x.ss === v)); };
  function statusSec(kind) {
    const S0 = SETT(); const L = S0 && S0.lists ? S0.lists() : { labels: {} }; const labels = L.labels || {}; const cur = labels[kind] || {}; const admin = isAdminMe();
    const saveLabel = async (v, shown) => { const next = JSON.parse(JSON.stringify(labels)); next[kind] = Object.assign({}, next[kind]); if (shown && shown !== v) next[kind][v] = shown; else delete next[kind][v]; const r = await S0.saveLists({ labels: next }); if (!r.ok) return fail(r, 'حفظ الاسم'); LOGV('settings.lists.label', kind); K.toast('اتحفظ الاسم', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const rename = (v, shown) => K.form({ title: 'تغيير اسم «' + v + '»', values: { v: shown }, note: U.InlineNote({ children: 'الاسم اللي بيظهر في الصفحات بس — الحالة جوه السيستم والموقع والتقارير زي ما هي.' }), fields: (f, e, set) => [K.field.text('v', 'الاسم اللي بيظهر', f, e, set, { required: true, maxlength: 40 })], validate: (f) => { const e = K.req(f, ['v']); if (!e.v && /[<>]/.test(f.v)) e.v = 'من غير < أو >'; return e; }, submitLabel: 'حفظ', submit: (f) => saveLabel(v, f.v.replace(/\s+/g, ' ').trim()) });
    const labelItems = (v) => [{ label: 'تغيير الاسم', icon: 'sliders', run: () => rename(v, cur[v] || v) }, cur[v] ? { label: 'رجّع الاسم الأصلي', icon: 'refresh', run: () => saveLabel(v, '') } : null];
    const grip = (v) => (admin ? K.Grip(v) : null);
    const sortable = (table, onIds) => { if (!admin) return; table.querySelectorAll('[data-status]').forEach((el) => { const tr = el.closest('tr'); if (tr) tr.setAttribute('data-status-row', el.getAttribute('data-status')); }); K.sortableRows(table, 'data-status-row', onIds); };
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const nameErr = (t, taken) => (t.length < 2 ? 'حرفين على الأقل' : t.length > 30 ? 'لحد 30 حرف' : /[<>"'&]/.test(t) ? 'من غير < > " \' &' : taken.includes(t) ? 'فيه حالة بالاسم ده' : '');
    if (kind === 'order') {
      askStatuses();
      const BASES = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.order) || [];
      const rows0 = statusRows || BASES.map((v) => ({ name: v, slug: (C.orderStatuses.find((x) => x[0] === v) || [])[2] || '', base: null }));
      const slugOf = (r) => r.slug || (r.base ? ((rows0.find((x) => x.name === r.base) || {}).slug || '') : '');
      const done = async (r, msg) => { if (!r.ok) return fail(r, msg); K.toast('اتحفظ', 'success'); statusRows = null; statusAsked = false; askStatuses(); R(); if (window.IBOrders && window.IBOrders.load) window.IBOrders.load(); };
      const slugForm = (r) => K.form({ title: 'المقابل على الموقع لـ «' + r.name + '»', values: { slug: r.slug || '' }, note: U.InlineNote({ children: r.base ? 'فاضي = بتتبعت للموقع بمقابل «' + r.base + '». لو كتبت حالة جديدة لازم تكون موجودة على WooCommerce.' : 'الحالة دي أساسية — تغيير مقابلها بيغيّر اللي بيتبعت للموقع وبيتقري منه. لازم الحالة تكون موجودة على WooCommerce.' }),
        fields: (f, e, set) => [K.field.text('slug', 'حالة WooCommerce (slug)', f, e, set, { placeholder: 'follow-up', maxlength: 40 })],
        validate: (f) => { const e = {}; const v = clean(f.slug).toLowerCase(); if (!v && !r.base) e.slug = 'الحالة الأساسية لازم ليها مقابل'; else if (v && !SLUG_RE.test(v)) e.slug = 'حروف إنجليزي صغيرة وأرقام و - بس'; return e; }, submitLabel: 'حفظ', submit: async (f) => done(await S0.orderStatusSlug(r.name, clean(f.slug).toLowerCase()), 'حفظ المقابل') });
      const addForm = (pre) => K.form({ title: 'حالة أوردر جديدة', values: { name: (pre && pre.name) || '', base: pre && BASES.includes(pre.base) ? pre.base : '', slug: '' }, note: U.InlineNote({ children: 'الحالة الجديدة بتتحسب زي الحالة الأساسية اللي تختارها — في الحسابات والتقارير والتأخير والرد الآلي. المقابل على الموقع اختياري: فاضي = مقابل الحالة الأساسية.' }),
        fields: (f, e, set) => [K.field.text('name', 'اسم الحالة', f, e, set, { required: true, maxlength: 30 }), K.field.select('base', 'بتتحسب زي', [{ value: '', label: '— اختار —' }].concat(BASES.map((b) => ({ value: b, label: LB0('order', b) }))), f, e, set), K.field.text('slug', 'المقابل على WooCommerce (اختياري)', f, e, set, { placeholder: 'follow-up', maxlength: 40 })],
        validate: (f) => { const e = {}; const t = clean(f.name); const er = nameErr(t, rows0.map((x) => x.name)); if (er) e.name = er; if (!f.base) e.base = 'اختار الحالة الأساسية'; const sl = clean(f.slug).toLowerCase(); if (sl && !SLUG_RE.test(sl)) e.slug = 'حروف إنجليزي صغيرة وأرقام و - بس'; return e; },
        submitLabel: 'إضافة', submit: async (f) => done(await S0.orderStatusAdd({ name: clean(f.name), base: f.base, slug: clean(f.slug).toLowerCase() }), 'إضافة الحالة') });
      const del = (r) => K.confirm({ title: 'حذف «' + (cur[r.name] || r.name) + '»', text: 'هتختفي من القوايم. لو فيه أوردر عليها مش هتتمسح — غيّر حالة الأوردرات الأول.', okType: 'danger', okLabel: 'حذف', onOk: async () => done(await S0.orderStatusDelete(r.name), 'الحذف') });
      // the developer's chat (2026-11-29-settings-chat.md decision 11): the same popups — the statuses as read (statusRows), else «بنحمّل…»
      const rowOf = (v) => rows0.find((x) => x.name === v);
      LACT.order = { ready: () => !!statusRows, bases: () => BASES.map((b) => [b, LB0('order', b)]),
        items: () => rows0.map((r) => ({ v: r.name, label: cur[r.name] || r.name, hint: r.base ? 'زي «' + LB0('order', r.base) + '»' : 'أساسية', acts: ['rename', cur[r.name] ? 'revert' : null, statusRows ? 'slug' : null, r.base && statusRows ? 'del' : null].filter(Boolean) })),
        add: (x) => (statusRows ? addForm(x || {}) && '' : 'الحالات لسه بتتحمّل — جرّب تاني'), rename: (v, x) => rename(v, (x && x.name) || cur[v] || v),
        revert: (v) => revertAsk(cur[v] || v, v, () => saveLabel(v, '')), slug: (v) => (rowOf(v) ? slugForm(rowOf(v)) && '' : 'الحالة دي مش موجودة'), del: (v) => (rowOf(v) && rowOf(v).base ? del(rowOf(v)) && '' : 'الحالة الأساسية مابتتمسحش') };
      const rows = rows0.map((r) => [h('span', { class: 'reason-cell' }, grip(r.name), h('span', { 'data-status': r.name }, r.name)), h('b', { 'data-status-label': r.name }, cur[r.name] || r.name), r.base ? K.Tag('gold', 'زي «' + LB0('order', r.base) + '»') : K.Tag('neutral', 'أساسية'), h('code', { dir: 'ltr', 'data-status-slug': r.name }, slugOf(r) || '—'), admin ? K.RowMenu(labelItems(r.name).concat([
        statusRows ? { label: 'تغيير المقابل على الموقع', icon: 'link', run: () => slugForm(r) } : null,
        r.base && statusRows ? { label: 'حذف', icon: 'close', danger: true, run: () => del(r) } : null]).filter(Boolean)) : null].filter((c) => c !== null));
      const headers = ['الحالة في السيستم', 'الاسم اللي بيظهر', 'بتتحسب زي', 'مقابل WooCommerce'].concat(admin ? [''] : []);
      const table = U.Table({ headers, rows });
      if (statusRows) sortable(table, async (ids) => { if (ids.join('\n') === rows0.map((x) => x.name).join('\n')) return; done(await S0.orderStatusOrder(ids), 'الترتيب'); });
      return K.Section(STATUS_LISTS[kind][0], table, admin ? [Button({ label: '+ حالة', attrs: { 'data-status-add': kind }, disabled: !statusRows, onClick: addForm })] : null, { th: false, sub: STATUS_LISTS[kind][1] });
    }
    // confirmation / product statuses: the base values with the admin's (settings «lists» statusAdded / statusOrder)
    const base = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS[kind]) || []; const AD = S0 && S0.addedStatuses ? S0.addedStatuses() : { confirm: [], sub: [] }; const added = (AD[kind] || []).slice();
    const values = S0 && S0.statusList ? S0.statusList(kind) : base.concat(added); const max = (S0 && S0.ADDED_MAX) || 20;
    const allAdded = () => ({ confirm: (AD.confirm || []).slice(), sub: (AD.sub || []).slice() });
    const allOrder = () => (S0 && S0.statusList ? { confirm: S0.statusList('confirm'), sub: S0.statusList('sub') } : {});
    const saveWith = async (patch, what) => { const r = await S0.saveLists(patch); if (!r.ok) return fail(r, 'الحفظ'); LOGV('settings.lists.status', kind + ' · ' + what); K.toast('اتحفظ', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const addForm = (pre) => K.form({ title: kind === 'confirm' ? 'حالة تأكيد جديدة' : 'حالة منتج جديدة', values: { v: (pre && pre.name) || '' }, fields: (f, e, set) => [K.field.text('v', 'اسم الحالة', f, e, set, { required: true, maxlength: 30 })],
      validate: (f) => { const e = {}; const er = nameErr(clean(f.v), values); if (er) e.v = er; return e; }, submitLabel: 'إضافة',
      submit: (f) => { const a = allAdded(); a[kind] = added.concat([clean(f.v)]); const o = allOrder(); o[kind] = values.concat([clean(f.v)]); return saveWith({ statusAdded: a, statusOrder: o }, 'add'); } });
    const del = (v) => { if (usedStatus(kind, v)) return K.toast('«' + (cur[v] || v) + '» عليها ' + (kind === 'confirm' ? 'أوردرات' : 'منتجات') + ' — غيّرها الأول', 'error');
      K.confirm({ title: 'حذف «' + (cur[v] || v) + '»', text: 'هتختفي من القوايم.', okType: 'danger', okLabel: 'حذف', onOk: () => { const a = allAdded(); a[kind] = added.filter((x) => x !== v); const o = allOrder(); o[kind] = values.filter((x) => x !== v); const lb = JSON.parse(JSON.stringify(labels)); if (lb[kind]) delete lb[kind][v]; return saveWith({ statusAdded: a, statusOrder: o, labels: lb }, 'delete'); } }); };
    LACT[kind] = { items: () => values.map((v) => { const own = added.includes(v); const used = own && usedStatus(kind, v);
      return { v, label: cur[v] || v, hint: own ? (used ? 'مضافة — عليها ' + (kind === 'confirm' ? 'أوردرات' : 'منتجات') : 'مضافة') : 'أساسية', acts: ['rename', cur[v] ? 'revert' : null, own && !used ? 'del' : null].filter(Boolean) }; }),
      add: (x) => (added.length >= max ? 'وصلت لـ ' + max + ' حالة مضافة' : addForm(x) && ''), rename: (v, x) => rename(v, (x && x.name) || cur[v] || v),
      revert: (v) => revertAsk(cur[v] || v, v, () => saveLabel(v, '')), del: (v) => (added.includes(v) ? del(v) && '' : 'الحالة الأساسية مابتتمسحش') };
    const rows = values.map((v) => { const own = added.includes(v); return [h('span', { class: 'reason-cell' }, grip(v), h('span', { 'data-status': v }, v)), h('b', { 'data-status-label': v }, cur[v] || v), own ? K.Tag('gold', 'مضافة') : K.Tag('neutral', 'أساسية'), admin ? K.RowMenu(labelItems(v).concat([own ? { label: 'حذف', icon: 'close', danger: true, run: () => del(v) } : null]).filter(Boolean)) : null].filter((c) => c !== null); });
    const headers = ['الحالة في السيستم', 'الاسم اللي بيظهر', ''].concat(admin ? [''] : []);
    const table = U.Table({ headers, rows });
    sortable(table, (ids) => { if (ids.join('\n') === values.join('\n')) return; const o = allOrder(); o[kind] = ids; saveWith({ statusOrder: o }, 'order'); });
    return K.Section(STATUS_LISTS[kind][0], table, admin ? [Button({ label: '+ حالة', attrs: { 'data-status-add': kind }, disabled: added.length >= max, onClick: addForm })] : null, { th: false, sub: STATUS_LISTS[kind][1] });
  }
  // the expense types (2026-11-14-settings-lists.md decision 1): the four base ones keep their value (the salaries' hiding, the
  // subscriptions' fields, the ads' platform and the payroll read them) and take a shown name only; the admin's own are added, renamed and
  // removed — a removed one stays on the expenses saved with it and in their totals, and leaves the add popup (the server's 0093 guard)
  function expensesSec() {
    const S0 = SETT(); const L = S0 && S0.lists ? S0.lists() : { labels: {}, expenseKinds: [] }; const admin = isAdminMe();
    const base = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.expense) || []; const added = (L.expenseKinds || []).slice(); const labels = L.labels || {}; const cur = labels.expense || {};
    const max = (S0 && S0.KINDS_MAX) || 20; const kmax = (S0 && S0.KIND_MAX) || 30;
    // the name a kind shows by: the admin's, else its default one (Safwat 2 Dec: the kind «المصروفات» shows as «المصاريف»), else the value
    const baseOf = (v) => (DEF_SHOWN.expense || {})[v] || v; const shownOf = (v) => cur[v] || baseOf(v);
    const saveWith = async (patch, what) => { const r = await S0.saveLists(patch); if (!r.ok) return fail(r, 'الحفظ'); LOGV('settings.lists.expense', what); K.toast('اتحفظ', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const withLabel = (v, shown) => { const next = JSON.parse(JSON.stringify(labels)); next.expense = Object.assign({}, next.expense); if (shown && shown !== baseOf(v)) next.expense[v] = shown; else delete next.expense[v]; return next; };
    const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
    const rename = (v, shown, pre) => K.form({ title: 'تغيير اسم «' + shown + '»', values: { v: pre || shown }, note: base.includes(v) ? U.InlineNote({ children: 'الاسم اللي بيظهر في الصفحات بس — النوع جوه السيستم والتقارير زي ما هو.' }) : null,
      fields: (f, e, set) => [K.field.text('v', 'الاسم اللي بيظهر', f, e, set, { required: true, maxlength: 40 })],
      validate: (f) => { const e = K.req(f, ['v']); if (!e.v && /[<>]/.test(f.v)) e.v = 'من غير < أو >'; return e; }, submitLabel: 'حفظ', submit: (f) => saveWith({ labels: withLabel(v, clean(f.v)) }, 'label') });
    const addKind = (pre) => K.form({ title: 'نوع مصروف جديد', values: { v: (pre && pre.name) || '' }, note: U.InlineNote({ children: 'النوع الجديد بيتسجل زي «' + shownOf('المصروفات') + '»: التفاصيل إجبارية.' }),
      fields: (f, e, set) => [K.field.text('v', 'اسم النوع', f, e, set, { required: true, maxlength: kmax })],
      validate: (f) => { const e = K.req(f, ['v']); const t = clean(f.v); if (!e.v) { if (t.length < 2) e.v = 'حرفين على الأقل'; else if (/[<>]/.test(t)) e.v = 'من غير < أو >'; else if (base.includes(t) || added.includes(t)) e.v = 'النوع ده موجود'; } return e; },
      submitLabel: 'إضافة', submit: (f) => saveWith({ expenseKinds: added.concat([clean(f.v)]) }, 'add = ' + (added.length + 1)) });
    const removeKind = (v) => K.confirm({ title: 'حذف «' + (cur[v] || v) + '»', text: 'مش هيظهر في بوب أب «إضافة مصروف»؛ المصروفات اللي اتسجلت بيه بتفضل باسمها وبتتحسب في الإجماليات.', okType: 'danger', okLabel: 'حذف',
      onOk: () => saveWith({ expenseKinds: added.filter((x) => x !== v), labels: withLabel(v, '') }, 'remove = ' + (added.length - 1)) });
    LACT.expenses = { items: () => base.map((v) => [v, false]).concat(added.map((v) => [v, true])).map(([v, own]) => ({ v, label: shownOf(v), hint: own ? 'مضاف' : 'أساسي', acts: ['rename', cur[v] ? 'revert' : null, own ? 'del' : null].filter(Boolean) })),
      add: (x) => (added.length >= max ? 'وصلت لـ ' + max + ' نوع مضاف' : addKind(x) && ''), rename: (v, x) => rename(v, shownOf(v), x && x.name),
      revert: (v) => revertAsk(shownOf(v), baseOf(v), () => saveWith({ labels: withLabel(v, '') }, 'label')), del: (v) => (added.includes(v) ? removeKind(v) && '' : 'النوع الأساسي مابيتمسحش') };
    const row = (v, own) => [h('span', { 'data-expense-kind': v }, v), h('b', { 'data-expense-label': v }, shownOf(v)), own ? K.Tag('gold', 'مضاف') : K.Tag('neutral', 'أساسي'), admin ? K.RowMenu([
      { label: 'تغيير الاسم', icon: 'sliders', run: () => rename(v, shownOf(v)) },
      cur[v] ? { label: 'رجّع الاسم الأصلي', icon: 'refresh', run: () => saveWith({ labels: withLabel(v, '') }, 'label') } : null,
      own ? { label: 'حذف', icon: 'close', danger: true, run: () => removeKind(v) } : null].filter(Boolean)) : null].filter((c) => c !== null);
    const headers = ['النوع في السيستم', 'الاسم اللي بيظهر', ''].concat(admin ? [''] : []);
    return K.Section('أنواع المصروفات', U.Table({ headers, rows: base.map((v) => row(v, false)).concat(added.map((v) => row(v, true))) }),
      admin ? [Button({ label: '+ إضافة نوع', attrs: { 'data-expense-add': '' }, disabled: added.length >= max, onClick: addKind })] : null,
      { th: false, sub: 'الأربعة الأساسية بيتغيّر اسمها بس (المرتبات مخفية عن «الحسابات» الجزئي، والاشتراكات والإعلانات بخاناتهم) — والأنواع المضافة لحد ' + max + ' نوع' });
  }
  // the priorities (2026-11-14-settings-lists.md decision 3): the four levels keep their code (the urgent card, the sort, the server's
  // rules and the reports read it) and take a shown name only — ⋮ «تغيير الاسم» / «رجّع الاسم الأصلي»; no level is added or removed
  // settings-lists-2 decision 1: a fixed list — renamed only. The value stays what the database, the server's checks and the reports
  // know; the pages show IBSettings.statusLabel(kind, value)
  const FIXED_LISTS = {
    mood: ['تقييم العميل', 'تقييم العميل اللي الموظف بيحدده — في ملفه وفي فلتر العملاء والشرايح — «غير جيد» بيطلّع محادثته لفوق'],
    conv: ['حالات المحادثة', 'حالة محادثة العميل في «خدمة العملاء» — الأولى والتانية «مستنية ردنا» في العدّادات والتأخير'],
    ticket: ['حالات الطلب', 'حالة طلب الفريق — المفتوح والشغّال والمستني والمتحل والمقفول'],
    ticketType: ['أنواع الطلب', 'نوع طلب الفريق في «طلب جديد» والفلاتر'],
    tkCustomer: ['أسباب مشكلة العميل', 'في طلب «مشكلة عميل»'],
    tkVendor: ['أسباب مشكلة المبتكر', 'في طلب «مشكلة مبتكر»'],
    tkOutcome: ['نتيجة إقفال الطلب', 'بتتختار لما الطلب يتقفل «تم الحل»'],
    lot: ['حالات القطعة في المخزن', 'حالة كل قطعة في «سجل المخزون»'],
    lotReason: ['أسباب دخول المخزن', 'سبب استلام القطعة — بيحدد خطوتها الجاية'],
    retCond: ['نتيجة فحص المرتجع', 'في «فحص مرتجع» — السليم بيرجع «متاح للبيع»'],
    maker: ['حالات المبتكر', 'حالة المبتكر في السجل والملف'],
    post: ['حالات البوست', 'حالة البوست في «سجل النشر» و«الخطة الإعلانية»'],
    ship: ['مراحل الشحن', 'مرحلة شحنة العميل في تاب «التتبع» في الأوردرات — بوسطة بتتسحب لوحدها والشركات اليدوية بإيد الفريق'] }; // shipping plan decision 6
  const DEF_SHOWN = { ticket: { open: 'مفتوح', in_progress: 'جاري العمل', waiting: 'بانتظار الرد', resolved: 'تم الحل', closed: 'مغلق' }, ticketType: { customer: 'مشكلة عميل', vendor: 'مشكلة مبتكر', internal: 'تعليق داخلي' },
    retCond: { 'تغليف متضرر': 'التغليف متضرر', 'عيب بسيط': 'فيه عيب بسيط', 'ناقص': 'ناقص قطع / مش كامل' }, maker: { active: 'نشط', leave: 'في إجازة', inactive: 'غير نشط' },
    sub: { 'مؤكد': 'مؤكد جديد' }, // Safwat 19 Dec: the product status «مؤكد» shows as «مؤكد جديد» (= IBSettings' SHOWN_DEF; the value stays)
    mood: { 'سعيد': 'جيد', 'متضايق': 'غير جيد' }, // dec1-requests 1.3 [#4]: «تقييم العميل» shows جيد / متوسط / غير جيد (= IBSettings' SHOWN_DEF)
    ship: { label: 'لسه مفيش بيك أب', waiting: 'مستني المندوب', picked: 'اتستلمت منا', transit: 'في الطريق', out: 'خرجت للتوصيل', delivered: 'اتسلّمت للعميل', failed: 'محاولة فاشلة / مؤجل', returning: 'مرتجع في الطريق', returned: 'رجعتلنا', lost: 'ضاعت', damaged: 'تالفة', cancelled: 'اتلغت' }, expense: { 'المصروفات': 'المصاريف' } }; // Safwat 2 Dec — and the shipping stages (shipping plan decision 6, = IBSettings' SHOWN_DEF): the kind inside «المصروفات» shows as «المصاريف» (= IBSettings' SHOWN_DEF)
  function labelSec(kind) {
    const S0 = SETT(); const L = S0 && S0.lists ? S0.lists() : { labels: {} }; const labels = L.labels || {}; const cur = labels[kind] || {}; const admin = isAdminMe();
    const values = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS[kind]) || []; const base = (v) => (DEF_SHOWN[kind] || {})[v] || v;
    const saveLabel = async (v, shown) => { const next = JSON.parse(JSON.stringify(labels)); next[kind] = Object.assign({}, next[kind]); if (shown && shown !== base(v)) next[kind][v] = shown; else delete next[kind][v];
      const r = await S0.saveLists({ labels: next }); if (!r.ok) return fail(r, 'حفظ الاسم'); LOGV('settings.lists.label', kind); K.toast('اتحفظ الاسم', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const renameForm = (v, shown, pre) => K.form({ title: 'تغيير اسم «' + shown + '»', values: { v: pre || shown }, note: U.InlineNote({ children: 'الاسم اللي بيظهر في الصفحات والفلاتر بس — القيمة نفسها جوه السيستم والتقارير زي ما هي.' }),
      fields: (f, e, set) => [K.field.text('v', 'الاسم اللي بيظهر', f, e, set, { required: true, maxlength: 40 })], validate: (f) => { const e = K.req(f, ['v']); if (!e.v && /[<>]/.test(f.v)) e.v = 'من غير < أو >'; return e; },
      submitLabel: 'حفظ', submit: (f) => saveLabel(v, String(f.v).replace(/\s+/g, ' ').trim()) });
    LACT[kind] = { items: () => values.map((v) => ({ v, label: cur[v] || base(v), hint: cur[v] ? 'الأصلي: ' + base(v) : '', acts: ['rename', cur[v] ? 'revert' : null].filter(Boolean) })),
      rename: (v, x) => renameForm(v, cur[v] || base(v), x && x.name), revert: (v) => revertAsk(cur[v] || base(v), base(v), () => saveLabel(v, '')) };
    const rows = values.map((v) => { const shown = cur[v] || base(v); return [h('span', { 'data-fixed-value': kind + ':' + v }, base(v)), h('b', { 'data-fixed-label': kind + ':' + v }, shown), admin ? K.RowMenu([
      { label: 'تغيير الاسم', icon: 'sliders', run: () => renameForm(v, shown) },
      cur[v] ? { label: 'رجّع الاسم الأصلي', icon: 'refresh', run: () => saveLabel(v, '') } : null].filter(Boolean)) : null].filter((c) => c !== null); });
    const [title, sub] = FIXED_LISTS[kind];
    const sec = K.Section(kind === 'maker' ? 'حالة الحساب' : title, U.Table({ headers: ['القيمة جوه السيستم', 'الاسم اللي بيظهر'].concat(admin ? [''] : []), rows }), null, { th: false, sub });
    if (kind !== 'maker') return sec;
    const more = makerLabelsSec();
    return more ? h('div', { class: 'lst-pair', 'data-maker-lists': '' }, sec, more) : sec;
  }
  // 0178 (Safwat 29 Nov — docs/superpowers/plans/2026-11-29-maker-labels.md): «حالات المتابعة» under the account's statuses — a label the
  // team puts on a maker (IBVendors.store: labels / addLabel / renameLabel / deleteLabel); one added from the makers' dropdown shows here.
  // The chat's list steps reach them on the same LACT.maker (key «lb:<id>»): «+ إضافة» = a new label, rename / delete = these popups
  function makerLabelsSec() {
    const VS = window.IBVendors && window.IBVendors.store; const MLB = window.IBMakerLabels; const admin = isAdminMe();
    if (!VS || !VS.labels) return null;
    const L = VS.labels(); const ready = !VS.labelsReady || VS.labelsReady();
    const clean = (x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim();
    const renameForm = (l, pre) => K.form({ title: 'تغيير اسم «' + l.name + '»', values: { v: pre || l.name },
      note: U.InlineNote({ children: 'المبتكرين اللي عليهم الحالة دي بيفضلوا عليها بالاسم الجديد.' }),
      fields: (f, e, set) => [K.field.text('v', 'اسم الحالة', f, e, set, { required: true, maxlength: 30 })],
      validate: (f) => { const x = clean(f.v); return x.length < 2 ? { v: 'حرفين على الأقل' } : x.length > 30 ? { v: 'لحد 30 حرف' } : /[<>]/.test(x) ? { v: 'من غير < أو >' } : L.some((y) => y.id !== l.id && y.name.toLowerCase() === x.toLowerCase()) ? { v: 'الحالة دي موجودة' } : {}; },
      submitLabel: 'حفظ', submit: (f) => { VS.renameLabel(l.id, f.v).then((r) => { if (!r.ok) return K.toast(r.message, 'error'); K.toast('اتغيّر الاسم', 'success'); R(); }); } });
    const delAsk = (l) => K.confirm({ title: 'حذف «' + l.name + '»', text: l.count ? 'الحالة دي على ' + l.count + ' مبتكر — هتتشال منهم ويبقوا «من غير حالة».' : 'مش هتظهر في القايمة تاني.', okType: 'danger', okLabel: 'احذف',
      onOk: () => VS.deleteLabel(l.id).then((r) => { if (!r.ok) return K.toast(r.message, 'error'); K.toast(r.makers ? 'اتمسحت الحالة واتشالت من ' + r.makers + ' مبتكر' : 'اتمسحت الحالة', 'success'); R(); }) });
    const addForm = (pre) => { if (!MLB) return 'ماقدرتش أفتحه'; MLB.add(null, () => R(), { name: pre && pre.name }); return ''; };
    const fixed = LACT.maker;
    LACT.maker = { items: () => (fixed ? fixed.items() : []).concat(VS.labels().map((l) => ({ v: 'lb:' + l.id, label: l.name, hint: 'حالة متابعة' + (l.count ? ' · على ' + l.count + ' مبتكر' : ''), acts: admin ? ['rename', 'del'] : [] }))),
      add: (x) => addForm(x), del: (v) => { const l = VS.labels().find((y) => 'lb:' + y.id === v); if (l) delAsk(l); },
      rename: (v, x) => { const l = VS.labels().find((y) => 'lb:' + y.id === v); if (l) return renameForm(l, x && x.name); return fixed && fixed.rename ? fixed.rename(v, x) : undefined; },
      revert: (v) => (fixed && fixed.revert ? fixed.revert(v) : undefined) };
    const rows = L.map((l) => [h('b', { 'data-mlabel-row': l.id }, l.name), U.num(l.count ? l.count + ' مبتكر' : '—'),
      admin ? K.RowMenu([{ label: 'تغيير الاسم', icon: 'sliders', run: () => renameForm(l) }, { label: 'حذف', icon: 'trash', danger: true, run: () => delAsk(l) }]) : null].filter((c) => c !== null));
    const add = (admin || (VS.canAddLabel && VS.canAddLabel())) && MLB ? U.Button({ label: 'إضافة', icon: 'plus', size: 'sm', attrs: { 'data-mlabel-add': '' }, onClick: () => addForm() }) : null;
    return K.Section('حالات المتابعة', !ready ? U.InlineNote({ children: 'حالات المتابعة لسه مش متفعّلة على السيرفر.' }) : L.length ? U.Table({ headers: ['الحالة', 'عليها'].concat(admin ? [''] : []), rows })
      : U.EmptyState('مفيش حالات متابعة', 'ضيف أول حالة من «إضافة».'), add, { th: false, sub: 'ليبل على المبتكر بس — مالهاش دعوة بحالة المتجر ولا الأوردرات. الحالة اللي بتتضاف من صفحة المبتكرين بتظهر هنا.' });
  }
  // settings-lists-2 decision 1: the products' materials (English · Arabic) — the studio's dropdowns; «+ إضافة» / ⋮ تعديل · حذف
  function materialsSec() {
    const S0 = SETT(); const admin = isAdminMe(); const FL = window.IbtekrFlow;
    const saved = S0 && S0.materials ? S0.materials() : null; const items = (saved || (FL && (FL.BASE_MATERIALS || FL.MATERIALS)) || []).map((x) => [x[0], x[1]]);
    const put = async (next, msg) => { const r = await S0.saveLists({ materials: next }); if (!r.ok) return fail(r, 'حفظ الخامات'); LOGV('settings.lists.save', 'materials = ' + next.length); K.toast(msg || 'اتحفظت الخامات', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const bad = /[<>"'&]/;
    const form = (x, pre) => { const p0 = preLang(pre && pre.name); return K.form({ title: x ? 'تعديل «' + x[1] + '»' : 'خامة جديدة', values: { en: p0.en || (x ? x[0] : ''), ar: p0.ar || (x ? x[1] : '') },
      fields: (f, e, set) => [K.field.text('en', 'بالإنجليزي (على الموقع)', f, e, set, { required: true, maxlength: 40 }), K.field.text('ar', 'بالعربي', f, e, set, { required: true, maxlength: 40 })],
      validate: (f) => { const e = K.req(f, ['en', 'ar']); if (!e.en && bad.test(f.en)) e.en = 'من غير رموز < > " & \''; if (!e.ar && bad.test(f.ar)) e.ar = 'من غير رموز < > " & \'';
        if (!e.en && items.some((y) => y[0].toLowerCase() === String(f.en).trim().toLowerCase() && (!x || y[0] !== x[0]))) e.en = 'موجودة'; return e; },
      submitLabel: x ? 'حفظ' : 'إضافة', submit: (f) => { const v = [String(f.en).trim(), String(f.ar).trim()]; const next = items.slice(); if (x) next[next.findIndex((y) => y[0] === x[0])] = v; else next.push(v); put(next); } }); };
    const delAsk = (x) => { if (items.length < 2) return K.toast('لازم تفضل خامة واحدة على الأقل', 'error'); K.confirm({ title: 'حذف «' + x[1] + '»', text: 'مش هتظهر في الاستوديو تاني؛ المنتجات اللي عليها بتفضل زي ما هي.', okType: 'danger', okLabel: 'حذف', onOk: () => put(items.filter((y) => y[0] !== x[0]), 'اتشالت الخامة') }); };
    const itemOf = (v) => items.find((y) => y[0] === v);
    LACT.materials = { items: () => items.map((x) => ({ v: x[0], label: x[1] + ' · ' + x[0], hint: '', acts: ['rename'].concat(items.length > 1 ? ['del'] : []) })),
      add: (x) => form(null, x), rename: (v, x) => (itemOf(v) ? form(itemOf(v), x) && '' : 'الخامة دي مش موجودة'), del: (v) => (itemOf(v) ? delAsk(itemOf(v)) && '' : 'الخامة دي مش موجودة') };
    const rows = items.map((x) => [h('span', { 'data-material': x[0] }, x[0]), x[1], admin ? K.RowMenu([{ label: 'تعديل', icon: 'sliders', run: () => form(x) },
      { label: 'حذف', icon: 'close', danger: true, run: () => delAsk(x) }]) : null].filter((c) => c !== null));
    return K.Section('الخامات', U.Table({ headers: ['بالإنجليزي', 'بالعربي'].concat(admin ? [''] : []), rows }), admin ? [Button({ label: '+ إضافة', attrs: { 'data-material-add': '' }, onClick: () => form(null) })] : null,
      { th: false, sub: 'خامات المنتجات في الاستوديو (دروب داون «الخامة» باللغتين)' });
  }
  function prioritySec() {
    const S0 = SETT(); const L = S0 && S0.lists ? S0.lists() : { labels: {} }; const labels = L.labels || {}; const cur = labels.priority || {}; const admin = isAdminMe();
    const base = { urgent: 'عاجل', high: 'عالي', normal: 'عادي', low: 'منخفض' }; const codes = (S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.priority) || Object.keys(base);
    const saveLabel = async (v, shown) => { const next = JSON.parse(JSON.stringify(labels)); next.priority = Object.assign({}, next.priority); if (shown && shown !== base[v]) next.priority[v] = shown; else delete next.priority[v];
      const r = await S0.saveLists({ labels: next }); if (!r.ok) return fail(r, 'حفظ الاسم'); LOGV('settings.lists.label', 'priority'); K.toast('اتحفظ الاسم', 'success'); R(); document.dispatchEvent(new Event('ib:settings')); };
    const renameForm = (v, shown, pre) => K.form({ title: 'تغيير اسم «' + shown + '»', values: { v: pre || shown }, note: U.InlineNote({ children: 'الاسم اللي بيظهر في الطلبات والفلاتر والتقارير بس — المستوى نفسه وترتيبه زي ما هو.' }),
      fields: (f, e, set) => [K.field.text('v', 'الاسم اللي بيظهر', f, e, set, { required: true, maxlength: 40 })], validate: (f) => { const e = K.req(f, ['v']); if (!e.v && /[<>]/.test(f.v)) e.v = 'من غير < أو >'; return e; },
      submitLabel: 'حفظ', submit: (f) => saveLabel(v, String(f.v).replace(/\s+/g, ' ').trim()) });
    const shownOf = (v) => cur[v] || base[v] || v;
    LACT.priorities = { items: () => codes.map((v) => ({ v, label: shownOf(v), hint: cur[v] ? 'الأصلي: ' + (base[v] || v) : '', acts: ['rename', cur[v] ? 'revert' : null].filter(Boolean) })),
      rename: (v, x) => renameForm(v, shownOf(v), x && x.name), revert: (v) => revertAsk(shownOf(v), base[v] || v, () => saveLabel(v, '')) };
    const rows = codes.map((v) => { const shown = shownOf(v); return [h('span', { 'data-priority': v }, base[v] || v), h('b', { 'data-priority-label': v }, shown), admin ? K.RowMenu([
      { label: 'تغيير الاسم', icon: 'sliders', run: () => renameForm(v, shown) },
      cur[v] ? { label: 'رجّع الاسم الأصلي', icon: 'refresh', run: () => saveLabel(v, '') } : null].filter(Boolean)) : null].filter((c) => c !== null); });
    return K.Section('الأولويات', U.Table({ headers: ['المستوى', 'الاسم اللي بيظهر'].concat(admin ? [''] : []), rows }), null, { th: false, sub: 'بالترتيب من الأعلى — العاجل ليه كارت ومؤشرات في «طلبات الفريق»' });
  }
  // the makers' categories (2026-11-14-settings-lists.md decision 2) = the site's main categories (B2): the real ones from the mirror with
  // how many makers chose each, «+ إضافة فئة» = a new main category on the site, ⋮ «تغيير الاسم» / «حذف» — the same woo-sync actions as
  // «المنتجات › الأقسام» (WOO_PUSH_ENABLED; a delete is refused while the category has products, sub-categories or makers)
  function mainCatNames() { const V = window.IBVendors; return V && V.store && V.store.mainCategories ? V.store.mainCategories().map((c) => c.name) : []; }
  // ---------- «القائمة الجانبية» (the owner 17 Nov — «التحكم في المنيو الرئيسية سواء تعديل الاسم او الايقونة او تغيير الترتيب او ظهور و اخفاء»،
  // في «القوائم والحالات»): the row «brand».menu through IBSettings.saveMenu — for everyone, the admin; each change saved at once and the
  // menu redrawn (block 28 redrawNav on ib:settings). A hidden page leaves the menus only; «لوحة التحكم» and «الإعدادات» always show.
  function menuSec() {
    const S0 = SETT(); const NV = window.IBNav; if (!S0 || !S0.menuOf || !NV) return K.Section('القائمة الجانبية', K.Empty('مش متاحة دلوقتي', 'جرّب تفتح الصفحة تاني.'), null, { th: false });
    const admin = isAdminMe(); const base = NV.base(); const items = S0.menuOf(base, S0.menuNow());
    const cfgOf = (list) => ({ order: list.map((x) => x.page), items: Object.fromEntries(list.map((x) => [x.page, { label: x.label, icon: x.icon, hidden: x.hidden }])) });
    const put = async (list, what, msg) => { const r = await S0.saveMenu(cfgOf(list), base, what); if (!r.ok) return fail(r, 'حفظ القائمة'); K.toast(msg || 'اتحفظت القائمة', 'success'); R(); };
    const change = (page, patch, what, msg) => put(items.map((x) => (x.page === page ? Object.assign({}, x, patch) : x)), what, msg);
    const pickIcon = (x) => { const m = U.Modal({ title: 'أيقونة «' + x.label + '»', body: [h('div', { class: 'mn-icons', role: 'listbox', 'aria-label': 'الأيقونات', 'data-menu-icons': x.page },
      S0.MENU_ICONS.map((ic) => h('button', { type: 'button', class: 'mn-ico' + (ic === x.icon ? ' on' : ''), role: 'option', 'aria-selected': String(ic === x.icon), 'aria-label': ic, title: ic, 'data-menu-icon': ic,
        onClick: () => { m.close(); if (ic !== x.icon) change(x.page, { icon: ic }, x.base.label + ' · أيقونة', 'اتغيّرت الأيقونة'); } }, Icon(ic)))),
      x.icon !== x.base.icon ? h('div', { class: 'acts-inline start' }, Button({ type: 'text', size: 'sm', label: 'رجّع أيقونتها الأصلية', attrs: { 'data-menu-icon-reset': '' }, onClick: () => { m.close(); change(x.page, { icon: x.base.icon }, x.base.label + ' · أيقونة', 'رجعت الأيقونة الأصلية'); } })) : null] }); };
    // the developer's chat (2026-11-29-settings-chat.md decision 8): the name in a small popup, the hiding / showing and «رجّعها زي الأصل»
    // by a confirmation, the icon by its own popup — each saved as the row saves it (change → IBSettings.saveMenu)
    const labelForm = (x, pre) => K.form({ title: 'اسم «' + x.base.label + '» في القائمة', values: { v: pre || x.label }, note: U.InlineNote({ children: 'بيتغيّر في القائمة الجانبية عند الكل — الصفحة ولينكها وصلاحياتها زي ما هي.' }),
      fields: (f, e, set) => [K.field.text('v', 'الاسم في القائمة', f, e, set, { required: true, maxlength: S0.MENU_LABEL_MAX || 30 })],
      validate: (f) => { const e = K.req(f, ['v']); if (!e.v && String(f.v).trim().length < 2) e.v = 'حرفين على الأقل'; return e; },
      submitLabel: 'حفظ', submit: (f) => { const v = String(f.v).trim(); if (v !== x.label) change(x.page, { label: v }, x.base.label + ' · اسم', 'اتغيّر الاسم'); } });
    const visAsk = (x, show) => K.confirm({ title: show ? 'ترجّع «' + x.label + '» في القائمة؟' : 'تخفي «' + x.label + '» من القائمة؟', text: show ? 'هترجع تظهر في القائمة الجانبية عند الكل.' : 'هتختفي من القائمة الجانبية عند الكل — الصفحة ولينكها وصلاحياتها زي ما هي.',
      okLabel: show ? 'رجّعها' : 'اخفيها', onOk: () => change(x.page, { hidden: !show }, x.base.label + (show ? ' · ظاهرة' : ' · مخفية'), show ? 'رجعت في القائمة' : 'اتخفت من القائمة') });
    const resetAsk = (x) => K.confirm({ title: 'ترجّع «' + x.label + '» زي الأصل؟', text: 'الاسم «' + x.base.label + '» والأيقونة الأصلية، وترجع تظهر في القائمة.', okLabel: 'رجّع',
      onOk: () => change(x.page, { label: x.base.label, icon: x.base.icon, hidden: false }, x.base.label + ' · الأصلي', 'رجعت زي الأصل') });
    const pageOf = (v) => items.find((x) => x.page === v); const gone = 'الصفحة دي مش في القائمة';
    LACT.menu = { items: () => items.map((x) => { const locked = (S0.MENU_LOCKED || []).includes(x.page); const edited = x.label !== x.base.label || x.icon !== x.base.icon || x.hidden;
      return { v: x.page, label: x.label, hint: x.hidden ? 'مخفية' : x.label !== x.base.label ? 'الأصلي: ' + x.base.label : '', acts: ['label', 'icon', locked ? null : x.hidden ? 'show' : 'hide', edited ? 'reset' : null].filter(Boolean) }; }),
      label: (v, x) => (pageOf(v) ? labelForm(pageOf(v), x && x.name) && '' : gone), icon: (v) => (pageOf(v) ? pickIcon(pageOf(v)) && '' : gone),
      hide: (v) => (pageOf(v) ? visAsk(pageOf(v), false) && '' : gone), show: (v) => (pageOf(v) ? visAsk(pageOf(v), true) && '' : gone), reset: (v) => (pageOf(v) ? resetAsk(pageOf(v)) && '' : gone) };
    const row = (x) => {
      const locked = (S0.MENU_LOCKED || []).includes(x.page);
      const name = h('input', { class: 'input', type: 'text', id: 'mn-l-' + x.page, maxlength: String(S0.MENU_LABEL_MAX || 30), value: x.label, placeholder: x.base.label, 'aria-label': 'اسم «' + x.base.label + '» في القائمة', disabled: !admin, 'data-menu-label': x.page,
        onChange: (e) => { const v = String(e.target.value || '').trim(); if (!v) { e.target.value = x.base.label; return change(x.page, { label: x.base.label }, x.base.label + ' · اسم', 'رجع الاسم الأصلي'); }
          if (v.length < 2) { K.toast('الاسم حرفين على الأقل', 'error'); e.target.value = x.label; return; } if (v !== x.label) change(x.page, { label: v }, x.base.label + ' · اسم', 'اتغيّر الاسم'); },
        onKeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } });
      const vis = locked ? h('span', { class: 't-small help', 'data-menu-locked': x.page }, 'ظاهرة دايمًا')
        : h('label', { class: 'acts-inline mn-vis' }, h('input', { type: 'checkbox', checked: !x.hidden, disabled: !admin, 'data-menu-show': x.page, onChange: (e) => change(x.page, { hidden: !e.target.checked }, x.base.label + (e.target.checked ? ' · ظاهرة' : ' · مخفية'), e.target.checked ? 'رجعت في القائمة' : 'اتخفت من القائمة') }), h('span', null, x.hidden ? 'مخفية' : 'ظاهرة'));
      const edited = x.label !== x.base.label || x.icon !== x.base.icon || x.hidden;
      return h('div', { class: 'mn-row' + (x.hidden ? ' off' : ''), 'data-menu-item': x.page },
        admin ? K.Grip(x.label) : h('span', { class: 'dc-grip-sp', 'aria-hidden': 'true' }),
        h('button', { type: 'button', class: 'mn-ico cur', 'aria-label': 'غيّر أيقونة «' + x.label + '»', title: 'غيّر الأيقونة', disabled: !admin, 'data-menu-icon-btn': x.page, onClick: () => pickIcon(x) }, Icon(x.icon)),
        h('div', { class: 'mn-name' }, name, x.label !== x.base.label ? h('small', { class: 't-small help' }, 'الأصلي: ' + x.base.label) : null),
        vis,
        admin && edited ? Button({ type: 'text', size: 'sm', label: 'رجّع', attrs: { 'data-menu-reset': x.page }, onClick: () => change(x.page, { label: x.base.label, icon: x.base.icon, hidden: false }, x.base.label + ' · الأصلي', 'رجعت زي الأصل') }) : h('span'));
    };
    const wrap = h('div', { class: 'mn-list', 'data-menu-list': '', 'data-set-instant': '' }, items.map(row));
    if (admin) setTimeout(() => K.sortableRows(wrap, 'data-menu-item', (ids) => { const next = ids.map((id) => items.find((x) => x.page === id)).filter(Boolean); if (next.map((x) => x.page).join() !== items.map((x) => x.page).join()) put(next, 'الترتيب', 'اتغيّر الترتيب'); }), 0);
    const custom = !!S0.menuNow();
    return K.Section('القائمة الجانبية', [admin ? null : U.InlineNote({ children: 'التعديل للأدمن بس.' }), wrap],
      admin && custom ? Button({ type: 'text', size: 'sm', label: 'رجّع الأصلي', attrs: { 'data-menu-reset-all': '' }, onClick: () => K.confirm({ title: 'ترجّع القائمة للأصل؟', text: 'الأسامي والأيقونات والترتيب والمخفي هيرجعوا زي ما كانوا.', okLabel: 'رجّع', onOk: async () => { const r = await S0.saveMenu(null, base, 'الأصلي'); if (!r.ok) return fail(r, 'الحفظ'); K.toast('رجعت القائمة الأصلية', 'success'); R(); } }) }) : null,
      { th: false, cols: false, sub: 'الاسم والأيقونة والترتيب (اسحب من الست نقط) والظهور — بيتغيّر عند الكل على طول · الصفحة المخفية بتختفي من القائمة بس، ولينكها وصلاحياتها زي ما هي' });
  }
  function makerCatsSec() {
    const V = window.IBVendors; const S1 = window.IBStudio; const admin = isAdminMe();
    const list = V && V.store && V.store.mainCategories ? V.store.mainCategories() : []; const all = V && V.store && V.store.all ? V.store.all() : [];
    const count = (id) => all.filter((v) => Array.isArray(v.categories) && v.categories.includes(id)).length;
    const why = (r) => (r.reason === 'push_disabled' || r.result === 'skipped' ? 'الكتابة على الموقع متقفلة' : r.reason === 'forbidden' ? 'الصلاحية دي مش عندك' : r.reason === 'missing' ? 'القسم ده مش موجود على الموقع' : 'في مشكلة في الاتصال — جرّب تاني');
    const done = async (msg) => { K.toast(msg, 'success'); try { if (V && V.load) await V.load(); } catch (e) { /* the list refreshes with the next load */ } R(); };
    const nameErr = (v, need) => (!String(v || '').trim() ? (need ? 'اكتب الاسم' : null) : /[<>%]/.test(v) ? 'من غير < > %' : String(v).trim().length > 80 ? 'لحد 80 حرف' : null);
    const form = (c, pre) => K.form({ title: c ? 'تغيير اسم «' + c.name + '»' : 'فئة جديدة (قسم رئيسي على الموقع)', values: { en: preLang(pre && pre.name).en || (c ? c.name : ''), ar: preLang(pre && pre.name).ar || '' },
      note: U.InlineNote({ children: c ? 'الاسم بيتغيّر على الموقع نفسه (القسم وترجمته العربي لو مربوطة) — والمبتكرين اللي مختارينها بيفضلوا عليها.' : 'بيتعمل قسم رئيسي على الموقع بترجمته العربي، ويظهر في «الفئة الأساسية» للمبتكرين وفي «المنتجات › الأقسام».' }),
      fields: (f, e, set) => [K.field.text('en', 'الاسم بالإنجليزي (على الموقع)', f, e, set, { required: true, maxlength: 80 }), K.field.text('ar', c ? 'الاسم بالعربي (سيبه فاضي لو مش هيتغيّر)' : 'الاسم بالعربي', f, e, set, { maxlength: 80 })],
      validate: (f) => { const e = {}; const a = nameErr(f.en, true); if (a) e.en = a; const b = nameErr(f.ar, false); if (b) e.ar = b; if (!e.en && !c && list.some((x) => x.name.trim().toLowerCase() === String(f.en).trim().toLowerCase())) e.en = 'الفئة دي موجودة'; return e; },
      submitLabel: c ? 'حفظ' : 'إضافة', submit: async (f) => {
        if (!S1) return K.toast('في مشكلة في الاتصال — جرّب تاني', 'error');
        const en = String(f.en).trim(); const ar = String(f.ar || '').trim();
        if (c) { if (en === c.name && !ar) return; const r = await S1.categoryUpdate(Object.assign({ id: c.id }, en !== c.name ? { name_en: en } : {}, ar ? { name_ar: ar } : {})); if (!r.ok) return K.toast('الاسم ماتغيّرش — ' + why(r), 'error'); LOGV('settings.lists.category', 'rename #' + c.id); return done('اتغيّر اسم الفئة على الموقع'); }
        const r = await S1.createCategory({ name_en: en, name_ar: ar || null, parent: 0 }); if (!r.ok || r.result === 'skipped') return K.toast('الفئة ماتعملتش — ' + why(r), 'error'); LOGV('settings.lists.category', 'add #' + r.id); return done('اتعملت الفئة على الموقع'); } });
    const remove = (c) => K.confirm({ title: 'حذف «' + c.name + '» من الموقع', text: 'القسم بيتحذف من الموقع نهائي (ووكومرس مالوش سلة للأقسام) — وبيترفض لو فيه منتجات أو أقسام فرعية أو مبتكرين مختارينه.', okType: 'danger', okLabel: 'حذف',
      onOk: async () => { if (!S1) return; const r = await S1.categoryDelete(c.id, c.name);
        if (r.ok) { LOGV('settings.lists.category', 'delete #' + c.id); return done('اتحذفت الفئة من الموقع'); }
        if (r.reason === 'conflict') { const k = r.count != null ? K.n0(r.count) + ' ' : ''; return K.toast('ماتحذفتش — ' + (r.error === 'has_children' ? 'تحتها ' + k + 'قسم فرعي' : r.error === 'has_makers' ? 'فئة أساسية لـ ' + k + 'مبتكر — شيلها من بياناتهم الأول' : 'فيها ' + k + 'منتج على الموقع — انقلهم الأول'), 'error'); }
        K.toast('ماتحذفتش — ' + why(r), 'error'); } });
    const catOf = (v) => list.find((c) => String(c.id) === String(v));
    LACT.categories = { ready: () => !!list.length, items: () => list.map((c) => ({ v: String(c.id), label: c.name, hint: K.n0(count(c.id)) + ' مبتكر', acts: ['rename', 'del'] })),
      add: (x) => form(null, x), rename: (v, x) => (catOf(v) ? form(catOf(v), x) && '' : 'الفئة دي مش موجودة'), del: (v) => (catOf(v) ? remove(catOf(v)) && '' : 'الفئة دي مش موجودة') };
    const rows = list.map((c) => [h('span', { 'data-maker-cat': String(c.id) }, c.name), K.Num(count(c.id)), admin ? K.RowMenu([{ label: 'تغيير الاسم', icon: 'sliders', run: () => form(c) }, { label: 'حذف', icon: 'close', danger: true, run: () => remove(c) }]) : null].filter((x) => x !== null));
    return K.Section('فئات المبتكرين', list.length ? U.Table({ headers: ['الفئة (قسم رئيسي على الموقع)', 'المبتكرين'].concat(admin ? [''] : []), rows }) : K.Empty('أقسام الموقع لسه ماتزامنتش', 'الأقسام بتيجي مع مزامنة المنتجات.'),
      admin ? [Button({ label: '+ إضافة فئة', attrs: { 'data-maker-cat-add': '' }, onClick: () => form(null) })] : null,
      { th: false, sub: 'أقسام الموقع الرئيسية — «الفئة الأساسية» في ملف المبتكر، وبتتعدّل كمان من «المنتجات › الأقسام»' });
  }
  const FREE_L = ['cancel', 'returns', 'shipping', 'stop', 'categories', 'styles', 'materials', 'invRemove', 'csTags', 'expenses', 'subKinds', 'order', 'confirm', 'sub', 'menu'];
  function listCount(id) { const S0 = SETT(); const LL = (S0 && S0.lists ? S0.lists() : {}) || {}; const L = C.otherLists; try {
    if (id === 'order') { askStatuses(); return statusRows ? statusRows.length : null; }
    if (id === 'confirm' || id === 'sub') return S0 && S0.statusList ? S0.statusList(id).length : null;
    if (SAVED_LISTS[id]) return Array.isArray(LL[id]) ? LL[id].length : (L[id] || []).length;
    if (id === 'maker') { const VS = window.IBVendors && window.IBVendors.store; return ((S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.maker) || []).length + (VS && VS.labels ? VS.labels().length : 0); } // 0178: + the follow-up labels
    if (FIXED_LISTS[id]) return ((S0 && S0.STATUS_KINDS && S0.STATUS_KINDS[id]) || []).length;
    if (id === 'materials') { const m = S0 && S0.materials ? S0.materials() : null; return (m || (window.IbtekrFlow && window.IbtekrFlow.MATERIALS) || []).length; }
    if (id === 'expenses') return ((S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.expense) || []).length + (LL.expenseKinds || []).length;
    if (id === 'priorities') return ((S0 && S0.STATUS_KINDS && S0.STATUS_KINDS.priority) || ['urgent', 'high', 'normal', 'low']).length;
    if (id === 'categories') return mainCatNames().length;
    if (id === 'styles') return window.IBStudio && window.IBStudio.siteStyles ? (window.IBStudio.siteStyles().length || null) : null;
    if (id === 'brands') { const b = window.IBStudio && window.IBStudio.siteBrands ? window.IBStudio.siteBrands() : null; return b ? b.length : null; }
    if (id === 'menu') return window.IBNav ? window.IBNav.base().length : null;
  } catch (e) { /* not loaded yet */ } return null; }
  // one list's section (its table and its popups — LACT below) by its id
  const listSec = (id) => (STATUS_LISTS[id] ? statusSec(id) : SAVED_LISTS[id] ? reasonsSec(id) : FIXED_LISTS[id] ? labelSec(id) : id === 'materials' ? materialsSec() : id === 'expenses' ? expensesSec()
    : id === 'priorities' ? prioritySec() : id === 'categories' ? makerCatsSec() : id === 'styles' ? stylesSec() : id === 'brands' ? brandsSec() : id === 'menu' ? menuSec() : null);
  // the lists of «القوائم والحالات» by department (settings-lists-2 decisions 1–3) — read by the lists page and by the developer's chat
  // (2026-11-29-settings-chat.md decision 8: its steps are the same groups and lists, a test compares them)
  const LIST_TABS = [{ id: 'order', label: 'حالات الأوردر' }, { id: 'confirm', label: 'حالات التأكيد' }, { id: 'sub', label: 'حالات المنتج' }, { id: 'cancel', label: 'أسباب الإلغاء والمسح' }, { id: 'returns', label: 'أسباب المرتجع' }, { id: 'shipping', label: 'شركات الشحن' }, { id: 'ship', label: 'مراحل الشحن' },
      { id: 'maker', label: 'حالات المبتكر' }, { id: 'stop', label: 'أسباب إيقاف المبتكر' }, { id: 'categories', label: 'فئات المبتكرين' },
      { id: 'styles', label: 'ستايلات المنتجات' }, { id: 'materials', label: 'الخامات' }, { id: 'brands', label: 'براندات الموقع' },
      { id: 'lot', label: 'حالات القطعة' }, { id: 'lotReason', label: 'أسباب دخول المخزن' }, { id: 'retCond', label: 'نتيجة فحص المرتجع' }, { id: 'invRemove', label: 'أسباب «شيل من المخزن»' },
      { id: 'mood', label: 'تقييم العميل' }, { id: 'conv', label: 'حالات المحادثة' }, { id: 'csTags', label: 'تاجز العملاء' },
      { id: 'ticket', label: 'حالات الطلب' }, { id: 'ticketType', label: 'أنواع الطلب' }, { id: 'priorities', label: 'الأولويات' }, { id: 'tkCustomer', label: 'أسباب مشكلة العميل' }, { id: 'tkVendor', label: 'أسباب مشكلة المبتكر' }, { id: 'tkOutcome', label: 'نتيجة إقفال الطلب' },
      { id: 'expenses', label: 'أنواع المصروفات' }, { id: 'subKinds', label: 'أنواع الاشتراكات' }, { id: 'post', label: 'حالات البوست' }, { id: 'menu', label: 'القائمة الجانبية' }];
  const GROUPS_L = [['orders', 'الأوردرات', 'box', ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'ship']], ['makers', 'المبتكرين', 'users', ['maker', 'stop', 'categories']],
      ['products', 'المنتجات', 'package', ['styles', 'materials', 'brands']], ['inventory', 'المخزن', 'tag', ['lot', 'lotReason', 'retCond', 'invRemove']],
      ['cs', 'خدمة العملاء', 'headset', ['mood', 'conv', 'csTags']], ['tickets', 'طلبات الفريق', 'ticket', ['ticket', 'ticketType', 'priorities', 'tkCustomer', 'tkVendor', 'tkOutcome']],
      ['accounts', 'الحسابات', 'wallet', ['expenses', 'subKinds']], ['marketing', 'التسويق', 'megaphone', ['post']], ['system', 'شكل السيستم', 'gear', ['menu']]];
  const gName = (g) => { const S0 = SETT(); return S0 && S0.groupName ? S0.groupName(g[0], g[1]) : g[1]; };
  const renameGroup = (g, pre) => { const S0 = SETT(); const LL = (S0 && S0.lists ? S0.lists() : {}) || {};
    return K.form({ title: 'تغيير اسم «' + gName(g) + '»', values: { v: pre || gName(g) }, note: U.InlineNote({ children: 'اسم المجموعة هنا في «القوائم والحالات» بس — القوايم اللي جواها زي ما هي.' }),
      fields: (f, e, set) => [K.field.text('v', 'اسم المجموعة', f, e, set, { required: true, maxlength: 30 })], validate: (f) => { const e = K.req(f, ['v']); const t = String(f.v || '').trim(); if (!e.v && (t.length < 2 || /[<>]/.test(t))) e.v = 'من 2 لـ 30 حرف ومن غير < >'; return e; },
      submitLabel: 'حفظ', submit: async (f) => { const t = String(f.v).replace(/\s+/g, ' ').trim(); const next = Object.assign({}, LL.groups || {}); if (t === g[1]) delete next[g[0]]; else next[g[0]] = t;
        const r = await S0.saveLists({ groups: next }); if (!r.ok) return fail(r, 'حفظ الاسم'); LOGV('settings.lists.group', g[0]); K.toast('اتغيّر اسم المجموعة', 'success'); R(); listsLanded(); } }); };
  function lists() {
    const L = C.otherLists;
    // settings-lists-2 (Safwat 28 Nov — «كل حالات او قوائم السيستم يكون ليها مكان في الاعدادات … اعيد تصميم الواجهة بشكل احترافي و منظم يسهل
    // علي المستخدم التفرقة بين الاقسام و يكون ترتيبهم منطقي و في امكانية لتعديل اسم القسم الرئيسي»; decisions 1–3): every list of the
    // system, grouped by the department it belongs to, in the side menu's order; each group with its icon and its name the admin renames
    // (lists.groups — the pencil beside it); each list says whether it is fixed (renamed only) or free (added and deleted)
    const tabs = LIST_TABS;
    const cur = tabs.some((t) => t.id === st.list) ? st.list : 'order';
    const S0 = SETT(); const LL = (S0 && S0.lists ? S0.lists() : {}) || {};
    const admin = isAdminMe();
    const label = (id) => (tabs.find((t) => t.id === id) || {}).label;
    const groupOf = (id) => GROUPS_L.find((g) => g[3].includes(id)) || GROUPS_L[0];
    const nav = h('nav', { class: 'lst-nav', role: 'tablist', 'aria-label': 'القوائم', 'data-lists-nav': '' }, GROUPS_L.map((g) => h('div', { class: 'lst-grp', 'data-list-group': g[0] },
      h('div', { class: 'lst-gt' }, h('span', { class: 'lst-gi' }, Icon(g[2], 'sm')), h('span', { class: 'lst-gn', 'data-list-group-name': g[0] }, gName(g)),
        admin ? h('button', { type: 'button', class: 'lst-gr', 'aria-label': 'غيّر اسم «' + gName(g) + '»', title: 'غيّر الاسم', 'data-list-group-rename': g[0], onClick: () => renameGroup(g) }, Icon('edit', 'sm')) : null),
      g[3].map((id) => { const n = listCount(id); return h('button', { type: 'button', role: 'tab', class: 'lst-item' + (id === cur ? ' on' : ''), 'aria-selected': String(id === cur), 'data-list-tab': id, onClick: () => { st.list = id; R(); } },
        h('span', { class: 'lst-l' }, label(id)), n == null ? null : h('span', { class: 'lst-n' }, U.num(String(n)))); }))));
    const out = []; const sec0 = listSec(cur);
    if (sec0) out.push(sec0);
    else { const titles = Object.fromEntries(tabs.map((t) => [t.id, t.label])); const items = L[cur] || []; out.push(K.Section(titles[cur], U.Table({ headers: ['الاسم'], rows: items.map((x) => [x]) }), null, { th: false })); }
    const gp = groupOf(cur); const free = FREE_L.includes(cur);
    const crumb = h('div', { class: 'lst-crumb', 'data-list-crumb': cur }, h('span', { class: 'lst-gi' }, Icon(gp[2], 'sm')), h('span', null, gName(gp)), h('span', { class: 'lst-sep', 'aria-hidden': 'true' }, '›'), h('b', null, label(cur)),
      cur === 'maker' ? h('span', { class: 'lst-kind free', 'data-list-kind': 'mixed' }, 'حالة الحساب ثابتة — وحالات المتابعة بتتعدّل') // 0178
        : cur === 'brands' ? h('span', { class: 'lst-kind free', 'data-list-kind': 'site' }, 'براندات الموقع — بتتمسح من هنا، والجديد بيتعمل من ملف المبتكر') // Safwat 21 Dec
        : h('span', { class: 'lst-kind ' + (free ? 'free' : 'fixed'), 'data-list-kind': free ? 'free' : 'fixed' }, free ? 'قايمة بتتعدّل — إضافة وتعديل وحذف' : 'قايمة ثابتة — بيتغيّر الاسم اللي بيظهر بس'));
    // the open list in view inside the side menu (it scrolls on its own — the departments are long)
    setTimeout(() => { const on = nav.querySelector('.lst-item.on'); if (on && nav.scrollHeight > nav.clientHeight) { const t = on.offsetTop - nav.clientHeight / 2 + on.offsetHeight / 2; nav.scrollTop = Math.max(0, t); } }, 0);
    return [h('div', { class: 'lst-layout', 'data-lists': cur }, nav, h('div', { class: 'lst-main', role: 'tabpanel', 'aria-label': label(cur) }, crumb, ...out))];
  }
  // ---------- the makers' defaults (decision 17): the row «makers» + the real rules of the makers ----------
  function loginBankSec(m) {
    const V = window.IBVendors; const all = V && V.store && V.store.all ? V.store.all() : []; const L0 = (v) => (v.login && v.login.status) || 'none'; const LS = { none: ['neutral', 'مفيش حساب'], invited: ['gold', 'مستني التفعيل'], active: ['success', 'مفعّل'], disabled: ['error', 'موقوف'], leave: ['gold', 'في إجازة'] };
    const bankOk = (v) => !!(v.bank && (v.bank.holder || v.bank.accountNumber || v.bank.iban || v.bank.wallet)); const done = all.filter((v) => L0(v) === 'active' && bankOk(v)).length;
    return K.Section('بيانات الدخول والحساب البنكي', [vrow('طريقة الباسورد', 'باسورد مؤقت بيظهر مرة واحدة — الطريقة الوحيدة (قرار 26 أكتوبر)', K.Tag('brand', 'باسورد مؤقت')),
      row('يغيّر الباسورد أول ما يدخل', 'إجباري للباسورد المؤقت', m.forceChange !== false, (v) => { m.forceChange = v; }), row('الحساب البنكي إجباري عند الإضافة', 'لو اتقفل: «الحسابات» تكمّله بعدين ويظهر «ناقص» في ملف المبتكر', m.bankRequired !== false, (v) => { m.bankRequired = v; })],
      null, { th: false, sub: 'الناقص في بيانات أي مبتكر بيظهر في ملفه وبيتكمّل من هناك' }); // owner batch 2 (decision 20): the coverage table is out
  }
  function delayRule(r) { K.toast(r ? 'مدة التصنيع بتتعدل من ملف المبتكر «' + r[0] + '»' : 'القاعدة الخاصة = مدة التصنيع في ملف المبتكر'); }
  function deactivateMaker() { location.hash = 'makers'; K.toast('إيقاف المبتكر من صفحة المبتكرين (قايمة المزيد)'); }
  function hydrateMakerRules() { const V = window.IBVendors; const all = V && V.store && V.store.all ? V.store.all() : []; const risk = Number(C.makers.risk) || 9, late = Number(C.makers.late) || 11; C.makerRules.splice(0, C.makerRules.length, ...all.filter((v) => v.status !== 'inactive').map((v) => [v.name, (v.leadDays || 7) + ' يوم', 'يوم ' + risk, 'يوم ' + late, v.leadDays && v.leadDays !== 7 ? 'مدخل يدويًا' : 'الافتراضي', '—'])); }
  function makers() { return makersV6(); } // owner batch 2 decision 17: no per-maker rules — a maker's making days live in his file

  window.IBPages.register('settings', { title: 'الإعدادات', adminOnly: true, hash: (hs) => { const m = /^settings(?:-([a-z]+))?$/.exec(hs); if (!m) return false; const target = m[1] && SECTIONS.some((s) => s[0] === m[1]) ? m[1] : 'home'; if (st.dirty && target !== st.sec) { setTimeout(() => leave(() => { st.sec = target; st.integ = null; try { history.replaceState(null, '', target === 'home' ? '#settings' : '#settings-' + target); } catch (e) { /* */ } R(); window.scrollTo(0, 0); }), 0); return true; } st.sec = target; return true; }, defaultHash: () => (st.sec === 'home' ? 'settings' : 'settings-' + st.sec), view, canLeave: (go) => leave(go), api: { aiRules: () => (S.aiRules = S.aiRules || AI_DEF()), reload: () => { hydrated = false; if (SETT()) SETT().load().then(() => { hydrateAll(); R(); }); }, hydrate: hydrateAll, exportData: (id, o) => exportDialog(DG().group(id), o), /* «الملفات» on every page (2026-11-16-data-page.md decision 7): one import for the new and the edited rows — a sheet has no modes any more */ importData: (id, _mode, o) => importWizard(DG().group(id), null, o), templates: (id, _mode, o) => templateDialog(DG().group(id), null, o), setIntegration, memberChans: (id) => { const m = K.store.members.find((x) => x.id === id); if (m) memberChans(m); }, openSocial: () => { st.sec = 'integrations'; st.integ = null; st.itab = 'social'; R(); window.scrollTo(0, 0); }, openIntegrations: (tab) => { st.integ = null; st.itab = tab || 'site'; if (window.IBPages.current === 'settings' && st.sec === 'integrations') R(); else location.hash = '#settings-integrations'; }, openAgents: (a) => { st.aiTab = 'agents'; st.kbAgent = a || 'all'; if (a) st.agTab = a; if (window.IBPages.current === 'settings' && st.sec === 'ai') R(); else location.hash = '#settings-ai'; }, openWa: () => { st.sec = 'integrations'; st.integ = null; st.itab = 'wa'; R(); window.scrollTo(0, 0); }, addWa: () => { st.sec = 'integrations'; st.integ = null; st.itab = 'wa'; R(); waNumAdd(); }, /* 0214: the numbers' cards in «وسائل التواصل» */ makerRules: () => C.makerRules, integrations: () => C.integrations, activityLog: () => C.activity, backup: () => C.backup, perms: () => C.perms, roles: () => liveNames(), roleIndex, rolePopup: (r, o) => rolePopup(r, roleIndex(r), o), lists: listsMap, addListValue, removeListValue,
    // the developer's chat (docs/superpowers/plans/2026-11-29-settings-chat.md decision 5): the lists it asks from and the popups it opens
    chatReady, chatIntegrations, chatRoles, chatMembers, integrationAct, roleAdd, roleOpen, roleDeleteOpen, memberAct, openWoo,
    // phase 2 (decisions 8–11): the lists, the AI
    chatLists, chatListItems, chatListBases, listAct, chatAgents, chatKb, chatProviders, chatRouting, chatTemplates, aiAct, aiPage,
    // phase 3 (decisions 13–18): the rest of the settings — their fields, the lists in them, the data sheets, the popups
    chatSettings, chatSettingItems, chatDataGroups, settingCheck, settingAct, openSection } });
})();

