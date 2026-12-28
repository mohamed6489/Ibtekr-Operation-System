// «الشؤون القانونية» — a fixed library of Egyptian sources, read on demand (Safwat 27 Dec: «المساعد مش بيحفظ القانون — بنعمله مكتبة
// مصادر ثابتة… ويرد منها ويقولك مصدره» · «مش محتاج يعرف كل حاجة في العالم، محتاج يعرف كل حاجة بتخصه»). Pure: no database, no network,
// no model. The register below is the whole knowledge; a source it marks unverified is a link and nothing else, and a gap is an answer
// in itself («مفيش مصدر، ومش هخمّن»). Scope is his four areas only — tax, the company, consumer and e-commerce, labour — plus the gazette
// they are published in; anything that is Egyptian law in general was cut on purpose (00-MANIFEST of the package, «what I cut»).
// The answer path gives the model one block (libraryBlock) and refuses any figure that is not in it (figureUnbacked) — so the model can
// be wrong about the law only by being silent, never by inventing a number.
export const LEGAL_ID = 'legal';
export const READ_AT = '2026-12-27'; // the day the verified entries were opened
export const FAMILIES = ['tax', 'company', 'consumer', 'labour', 'gazette'];
export const FAMILY_LABEL = { tax: 'الضرائب', company: 'الشركة والسجل التجاري', consumer: 'المستهلك والتجارة الإلكترونية', labour: 'العمل', gazette: 'الجريدة الرسمية والتشريعات' };
export const MAX_READ = 2; // sources read for one question; a third only when the question really spans three
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v) => String(v == null ? '' : v);

/** The lines the assistant says. Fixed text, so a test can hold them and the chat cannot drift from them. */
export const LINES = {
  stale: 'المصدر ده آخر تحديث ليه **[DATE]**. القانون بيتغير، فأكد من **[URL]** قبل ما تعتمد عليه.',
  notSub: 'أنا مش بديل عن محاسب أو محامي.',
  empty: 'المكتبة مفيهاش مصدر يجاوب على السؤال ده، ومش هخمّن.',
  gap: 'مفيش مصدر رسمي اتأكدت منه لـ**[TOPIC]**. اللي أعرفه إن التنظيم متفرق، والتفاصيل في المصادر اللي تحت.',
  unverified: 'عندي المصدر ده في المكتبة بس ما اتأكدتش إنه شغال، فمش هجاوب منه.',
  handoff: 'دي حاجة محتاجة محامي أو محاسب، مش مكتبة. أنا أقدر أوريك المصدر والقاعدة، والقرار مش قراري.',
  draft: 'مش هكتبلك عقد أو إنذار أو توكيل. المحامي هو اللي بيكتبهم.',
  figure: 'الرقم ده مش في المصادر اللي قريتها، فمش هقوله.',
};

// The register. `says` is a short reading of the page in our own words (never a quotation); an unverified entry has none, so the most
// it can ever do is give its link. `covers` is what the router matches on; `lead` marks the entry a family falls back to.
export const SOURCES = [
  { id: 'tx-eta-income', family: 'tax', lead: true, name: 'فهرس قوانين الضريبة على الدخل — مصلحة الضرائب', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/content/qwanyn-aldrybt-ly-aldkhl', status: 'verified', refreshDays: 30, lawRefs: ['91/2005', '151/2026', '206/2020', '150/2026', '79/2016', '152/2026', '111/1980', '153/2026'], covers: ['ضريبة الدخل', 'الإقرار الضريبي', 'المنازعات الضريبية', 'الدمغة', 'المحاسبة المبسطة', 'تعديلات'], says: 'الفهرس بيحمل قانون الضريبة على الدخل ٩١ لسنة ٢٠٠٥ وتعديلاته وآخرها ١٥١ لسنة ٢٠٢٦، وقانون الإجراءات الضريبية الموحد ٢٠٦ لسنة ٢٠٢٠ وتعديلاته ٧ لسنة ٢٠٢٥ و١٥٠ لسنة ٢٠٢٦، وقانون إنهاء المنازعات ٧٩ لسنة ٢٠١٦ اللي اتعمل بيه تاني بـ١٥٢ لسنة ٢٠٢٦، وتعديل قانون الدمغة ١١١ لسنة ١٩٨٠ بـ١٥٣ لسنة ٢٠٢٦، وقرار وزاري ٤٢٠ لسنة ٢٠٢٥ بنماذج المحاسبة المبسطة.' },
  { id: 'tx-eta-vat', family: 'tax', lead: true, name: 'فهرس قوانين ضريبة القيمة المضافة — مصلحة الضرائب', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft', status: 'verified', refreshDays: 30, lawRefs: ['67/2016', '177/2023', '157/2025', '149/2026', '66/2017', '417/2025', '418/2025'], covers: ['القيمة المضافة', 'الفاتورة', 'الإقرار', 'اللائحة التنفيذية', 'التسجيل', 'تعديلات'], says: 'الفهرس بيحمل قانون ضريبة القيمة المضافة ٦٧ لسنة ٢٠١٦ وتعديلاته ١٧٧ لسنة ٢٠٢٣ و١٥٧ لسنة ٢٠٢٥ و١٤٩ لسنة ٢٠٢٦، ولائحته التنفيذية ٦٦ لسنة ٢٠١٧ وتعديلاتها ٤١٧ و٤١٨ لسنة ٢٠٢٥. النسبة نفسها مش محفوظة هنا — بتتقرا من القانون.' },
  { id: 'tx-eta-vat-threshold', family: 'tax', name: 'حد التسجيل الإلزامي في القيمة المضافة — أسئلة المصلحة', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/node/1379', status: 'verified', refreshDays: 90, lawRefs: ['67/2016'], covers: ['حد التسجيل', 'التسجيل في القيمة المضافة', 'الإعفاءات'], says: 'حد التسجيل الإلزامي في ضريبة القيمة المضافة ٥٠٠٬٠٠٠ جنيه (500000). وسلع الجدول والوكلاء والمستوردين والمصدّرين مفيش لهم حد تسجيل، والإعفاءات هي اللي في قايمة الإعفاءات المرافقة للقانون بس.' },
  { id: 'tx-eta-einv-faq', family: 'tax', name: 'شروط الفاتورة والإيصال الإلكتروني — أسئلة المصلحة', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/node/1381', status: 'verified', refreshDays: 90, lawRefs: ['323/2022', '206/2020'], covers: ['الفاتورة الإلكترونية', 'الإيصال الإلكتروني', 'الإلزام', 'الختم الإلكتروني', 'التكويد'], says: 'الفاتورة الإلكترونية للتعاملات بين الشركات، والإيصال الإلكتروني للمستهلك النهائي. الإلزام على كل ممولي المصلحة بقرار وزير المالية ٣٢٣ لسنة ٢٠٢٢، وبشروط: ختم أو توقيع إلكتروني، تكويد السلع والخدمات، تكامل إلكتروني، مع استثناءات لجهات سيادية.' },
  { id: 'tx-eta-einv-mandates', family: 'tax', name: 'قرارات الإلزام بمنظومة الفاتورة الإلكترونية', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/content/qrarat-alalzam-bmnzwmt-alfatwrt-alalktrwnyt', status: 'verified', refreshDays: 30, lawRefs: ['386/2020', '518/2020', '85/2021', '195/2021', '443/2021', '619/2021', '208/2022', '323/2022'], covers: ['مراحل الإلزام', 'الفاتورة الإلكترونية'], says: 'قرارات الإلزام مرحلة مرحلة من ٣٨٦ لسنة ٢٠٢٠ لحد ٣٢٣ لسنة ٢٠٢٢ اللي أعلن الجدول الزمني لكل الشركات المسجلة بالمأموريات.' },
  { id: 'tx-eta-home', family: 'tax', name: 'مصلحة الضرائب المصرية', publisher: 'مصلحة الضرائب المصرية', url: 'https://eta.gov.eg/ar/home', status: 'verified', refreshDays: 30, lawRefs: [], covers: ['الخدمات الضريبية', 'التعليمات', 'أين أقدم'], says: 'بوابة المصلحة: الخدمات والتعليمات والأدلة وأخبار منظومة الفاتورة.' },
  { id: 'tx-eta-services-guide', family: 'tax', name: 'دليل الخدمات الضريبية (ملف)', publisher: 'مصلحة الضرائب المصرية', url: 'https://portal.eta.gov.eg/sites/default/files/2025-08/guide.of_.the_.egyptian.tax_.authority.services.second%20edition.pdf', status: 'unverified', refreshDays: 180, lawRefs: [], covers: ['الورق المطلوب', 'مستندات الخدمة', 'البطاقة الضريبية'], says: '' },
  { id: 'tx-etax-portal', family: 'tax', name: 'بوابة الخدمات الضريبية الإلكترونية', publisher: 'مصلحة الضرائب المصرية', url: 'https://eservice.incometax.gov.eg/etax', status: 'unverified', refreshDays: 180, lawRefs: [], covers: ['تقديم الإقرار', 'الخدمات الإلكترونية'], says: '' },

  { id: 'co-gafi-portal', family: 'company', lead: true, name: 'بوابة تأسيس الشركات — هيئة الاستثمار', publisher: 'GAFI', url: 'https://portal.gafi.gov.eg/', status: 'verified', refreshDays: 60, lawRefs: ['159/1981'], covers: ['تأسيس', 'شركة', 'ذات مسؤولية محدودة', 'شخص واحد', 'منشأة فردية', 'مساهمة'], says: 'خمس أشكال على البوابة: شركة الشخص الواحد، مساهمة/توصية بالأسهم، شركات الأشخاص، ذات مسؤولية محدودة، ومنشأة فردية.' },
  { id: 'co-itda-registry', family: 'company', lead: true, name: 'خدمات السجل التجاري الرقمية', publisher: 'جهاز تنمية التجارة الداخلية (ITDA)', url: 'https://itda.gov.eg/registry.aspx', status: 'verified', refreshDays: 60, lawRefs: ['34/1976', '198/2020'], covers: ['السجل التجاري', 'مستخرج', 'شهادة سلبية', 'الاسم التجاري', 'تجديد السجل', 'استعلام'], says: 'خدمات السجل: مستخرج سجل، شهادة بيانات، شهادة سلبية، صورة إلكترونية من العقد، جريدة الأسماء التجارية، الاستعلام والاستدلال، تجديد السجل، وحجز المواعيد.' },
  { id: 'co-invest-egypt', family: 'company', name: 'استثمر في مصر — بوابة الهيئة', publisher: 'GAFI', url: 'https://www.investinegypt.gov.eg/Arabic/Pages/default.aspx', status: 'verified', refreshDays: 90, lawRefs: [], covers: ['الاستثمار', 'المناطق الحرة', 'الحوافز'], says: 'بوابة الاستثمار، وعليها نسخ قوانين الشركات والاستثمار.' },
  { id: 'co-companies-law-159', family: 'company', name: 'قانون الشركات 159 لسنة 1981 (ملف)', publisher: 'GAFI', url: 'https://www.investinegypt.gov.eg/flip/library/PDFs/CompaniesLaw159/CompaniesLaw159_AR.pdf', status: 'unverified', refreshDays: 180, lawRefs: ['159/1981'], covers: ['قانون الشركات', 'الجمعية العامة', 'الإدارة'], says: '' },
  { id: 'co-investment-law-72', family: 'company', name: 'قانون الاستثمار 72 لسنة 2017 ولائحته (ملف)', publisher: 'GAFI', url: 'https://www.investinegypt.gov.eg/Documents/%D9%82%D8%A7%D9%86%D9%88%D9%86%20%D8%A7%D9%84%D8%A7%D8%B3%D8%AA%D8%AB%D9%85%D8%A7%D8%B1%20%D9%88%D9%84%D8%A7%D8%A6%D8%AD%D8%AA%D9%87%20%D8%A7%D9%84%D8%AA%D9%86%D9%81%D9%8A%D8%B0%D9%8A%D8%A9%20%D9%88%D9%81%D9%82%D8%A7%20%D9%84%D8%A3%D8%AE%D8%B1%20%D8%AA%D8%B9%D8%AF%D9%8A%D9%84%D8%A7%D8%AA.pdf', status: 'unverified', refreshDays: 180, lawRefs: ['72/2017'], covers: ['ضمانات المستثمر', 'الحوافز', 'المناطق الحرة'], says: '' },
  { id: 'co-gafi-fees-guide', family: 'company', name: 'دليل مستندات ورسوم وإجراءات التأسيس (ملف)', publisher: 'GAFI', url: 'https://www.investinegypt.gov.eg/PublishingImages/Lists/We%20Can%20Help/AllItems/%D8%AF%D9%84%D9%8A%D9%84%20%D9%85%D8%B3%D8%AA%D9%86%D8%AF%D8%A7%D8%AA%20%D9%88%D8%B1%D8%B3%D9%88%D9%85%20%D9%88%D8%A7%D8%AC%D8%B1%D8%A7%D8%A1%D8%A7%D8%AA%20%20%D8%A7%D9%84%D8%AA%D8%A7%D8%B3%D9%8A%D8%B3.pdf', status: 'unverified', refreshDays: 180, lawRefs: [], covers: ['الورق المطلوب', 'مستندات التأسيس', 'الرسوم', 'خطوات التأسيس'], says: '' },
  { id: 'co-cr-law-198', family: 'company', name: 'تعديل قانون السجل التجاري بالقانون 198 لسنة 2020 (ملف)', publisher: 'ITDA', url: 'https://itda.gov.eg/pdf/%D8%A7%D9%84%D9%82%D8%A7%D9%86%D9%88%D9%86%20%D8%B1%D9%82%D9%85%20198%20%D9%84%D8%B3%D9%86%D8%A9%202020.pdf', status: 'unverified', refreshDays: 180, lawRefs: ['34/1976', '198/2020'], covers: ['القيد في السجل', 'تعديلات السجل'], says: '' },

  { id: 'cp-cpa-home', family: 'consumer', lead: true, name: 'جهاز حماية المستهلك', publisher: 'جهاز حماية المستهلك', url: 'https://cpa.gov.eg/ar-eg/', status: 'verified', refreshDays: 60, lawRefs: ['181/2018'], covers: ['شكوى', 'مستهلك', 'استرجاع', 'ضمان', 'الخط الساخن'], says: 'الجهاز اللي بيستقبل شكاوى العملاء: الخط الساخن 19588 والبريد الرسمي على نفس الصفحة، وخدمات الجهاز.' },
  { id: 'cp-cpa-legislation', family: 'consumer', name: 'تشريعات جهاز حماية المستهلك', publisher: 'جهاز حماية المستهلك', url: 'https://cpa.gov.eg/ar-eg/%D8%AA%D8%B4%D8%B1%D9%8A%D8%B9%D8%A7%D8%AA', status: 'verified', refreshDays: 60, lawRefs: ['181/2018'], covers: ['قانون حماية المستهلك', 'البيع الإلكتروني', 'الإعلان', 'الاستبدال'], says: 'الصفحة بتعرض قانون حماية المستهلك ١٨١ لسنة ٢٠١٨ كملف. النص نفسه ما اتفتحش، فمفيش أرقام مواد في المكتبة.' },
  { id: 'cp-pdpl-center', family: 'consumer', lead: true, name: 'مركز حماية البيانات الشخصية — الأدلة واللوائح', publisher: 'مركز حماية البيانات الشخصية', url: 'https://pdpc.gov.eg/guidelines', status: 'verified', refreshDays: 90, lawRefs: ['151/2020', '816/2025'], covers: ['بيانات', 'بيانات العملاء', 'الخصوصية', 'الموافقة', 'حماية البيانات'], says: 'القانون ١٥١ لسنة ٢٠٢٠ ولائحته ٨١٦ لسنة ٢٠٢٥، وأدلة الموافقة وأساسات المعالجة ومبادئ المعالجة والتراخيص وتسجيل مسؤول الحماية.' },
  { id: 'cp-cpa-complaint', family: 'consumer', name: 'التقدم بشكوى — جهاز حماية المستهلك', publisher: 'جهاز حماية المستهلك', url: 'https://cpa.gov.eg/ar-eg/%d8%a7%d9%84%d8%aa%d9%82%d8%af%d9%85-%d8%a8%d8%b4%d9%83%d9%88%d9%89', status: 'unverified', refreshDays: 90, lawRefs: ['181/2018'], covers: ['تقديم شكوى', 'بيانات الشكوى'], says: '' },
  { id: 'cp-esig-law-15', family: 'consumer', name: 'قانون التوقيع الإلكتروني 15 لسنة 2004 (ملف)', publisher: 'ITIDA', url: 'https://itida.gov.eg/English/Documents/law-no-15-of-2004-itida-e-signature.pdf', status: 'unverified', refreshDays: 180, lawRefs: ['15/2004'], covers: ['التوقيع الإلكتروني', 'الختم الإلكتروني'], says: '' },
  { id: 'cp-ecommerce-gap', family: 'consumer', name: 'لا قانون تجارة إلكترونية مستقل — فراغ موثّق', publisher: '', url: '', status: 'gap', refreshDays: 90, lawRefs: ['181/2018', '175/2018', '151/2020', '15/2004'], covers: ['التجارة الإلكترونية', 'قانون التجارة الإلكترونية', 'البيع أونلاين'], says: 'ما اتأكدتش من وجود قانون مصري مستقل للتجارة الإلكترونية ساري. التنظيم الحالي متفرق على حماية المستهلك ١٨١ لسنة ٢٠١٨، وجرائم تقنية المعلومات ١٧٥ لسنة ٢٠١٨، وحماية البيانات ١٥١ لسنة ٢٠٢٠، والتوقيع الإلكتروني ١٥ لسنة ٢٠٠٤.' },

  { id: 'lb-mol-laws', family: 'labour', lead: true, name: 'قوانين وتشريعات وزارة العمل', publisher: 'وزارة العمل', url: 'https://www.labour.gov.eg/ar/%D8%A7%D9%84%D9%82%D9%88%D8%A7%D9%86%D9%8A%D9%86-%D9%88%D8%A7%D9%84%D8%AA%D8%B4%D8%B1%D9%8A%D8%B9%D8%A7%D8%AA/', status: 'verified', refreshDays: 60, lawRefs: ['14/2025', '12/2003', '180/2008', '213/2017', '148/2019', '125/2010'], covers: ['قانون العمل', 'عقد العمل', 'الأجور', 'التأمينات', 'الإجازات', 'الفصل'], says: 'قايمة الوزارة بتحمل قانون العمل ١٤ لسنة ٢٠٢٥ وقانون العمل ١٢ لسنة ٢٠٠٣ وتعديله ١٨٠ لسنة ٢٠٠٨، والتنظيمات النقابية ٢١٣ لسنة ٢٠١٧، والتأمينات الاجتماعية ١٤٨ لسنة ٢٠١٩ ولائحتها، ومرتبة امتياز حقوق العمال ١٢٥ لسنة ٢٠١٠. يعني قانونين عمل على نفس الصفحة: الجديد ١٤/٢٠٢٥ والقديم ١٢/٢٠٠٣.' },
  { id: 'lb-law-14-2025', family: 'labour', name: 'قانون العمل 14 لسنة 2025 (ملف)', publisher: 'نسخة على نطاق حكومي', url: 'https://portal.eta.gov.eg/sites/default/files/2026-03/law.no_.14.of_.2025.pdf', status: 'unverified', refreshDays: 180, lawRefs: ['14/2025'], covers: ['نص قانون العمل', 'مواد قانون العمل'], says: '' },
  { id: 'lb-wage-gap', family: 'labour', name: 'الحد الأدنى للأجر — فراغ موثّق', publisher: '', url: '', status: 'gap', refreshDays: 30, lawRefs: [], covers: ['الحد الأدنى للأجر', 'المرتب', 'الأجر'], says: 'مفيش صفحة رسمية ثابتة للحد الأدنى للأجر: القرار بيطلع من المجلس القومي للأجور وبينشر في الجريدة الرسمية، والمكتبة مفيهاش العدد، فمفيش رقم.' },

  { id: 'gz-amiriya', family: 'gazette', lead: true, name: 'الجريدة الرسمية — المطابع الأميرية', publisher: 'الهيئة العامة لشئون المطابع الأميرية', url: 'http://alamiria.com/Sec/Home', status: 'verified', refreshDays: 7, lawRefs: [], covers: ['الجريدة الرسمية', 'نشر القانون', 'تاريخ العمل'], says: 'الجهة اللي بتطبع الجريدة الرسمية؛ وقت القراءة كان آخر عدد معروض رقم ٥٢ بتاريخ ٢٤ ديسمبر ٢٠٢٦، ونصوص القرارات على الصفحة.' },
  { id: 'gz-elpai', family: 'gazette', name: 'البوابة القانونية للتشريعات المصرية', publisher: 'مركز المعلومات ودعم اتخاذ القرار', url: 'https://elpai.idsc.gov.eg/GeneralSearch/LegalDatabases?tab=legislation', status: 'verified', refreshDays: 30, lawRefs: [], covers: ['رقم القانون', 'البحث في التشريعات', 'تاريخ النشر'], says: 'بوابة الدولة للبحث في التشريعات وأحكام النقض والإدارية العليا والقضاء الإداري والأحكام الاقتصادية وفتاوى مجلس الدولة — أسرع طريق رسمي يتأكد بيه رقم قانون أو تاريخ نشر.' },
];

/** A question's words → the families it belongs to. Arabic first (the team's language), a few English terms as they type them. */
export const WORDS = {
  tax: ['ضريبة', 'ضرايب', 'ضرائب', 'قيمة مضافة', 'قيمه مضافه', 'فاتورة', 'فاتوره', 'إيصال', 'ايصال', 'إقرار', 'اقرار', 'خصم', 'دمغة', 'منازعة', 'بطاقة ضريبية', 'محاسبة مبسطة', 'تسجيل', 'vat', 'tax'],
  company: ['تأسيس', 'تاسيس', 'شركة', 'شركه', 'سجل تجاري', 'سجل', 'مسؤولية محدودة', 'شخص واحد', 'منشأة فردية', 'مستخرج', 'شهادة سلبية', 'اسم تجاري', 'استثمار', 'منطقة حرة', 'gafi'],
  consumer: ['عميل', 'عملائ', 'بيانات', 'شكوى', 'استرجاع', 'استبدال', 'ضمان', 'إعلان', 'اعلان', 'بيانات شخصية', 'خصوصية', 'توقيع إلكتروني', 'متجر إلكتروني', 'تجارة إلكترونية', 'مستهلك'],
  labour: ['موظف', 'عقد عمل', 'راتب', 'مرتب', 'أجر', 'اجر', 'تأمينات', 'تامينات', 'إجازة', 'اجازه', 'فصل', 'إنهاء خدمة', 'ساعات عمل', 'عامل', 'تصريح عمل'],
  gazette: ['جريدة رسمية', 'قانون رقم', 'قرار وزاري', 'اتنشر', 'تاريخ العمل'],
};
/** The words that make the answer a hand-over whatever the source says (04-REFUSALS, the nine triggers). */
export const HANDOFF = ['إخطار', 'اخطار', 'غرامة', 'إنذار', 'انذار', 'نزاع', 'قضية', 'محكمة', 'جنحة', 'تهرب', 'توكيل', 'فصل موظف', 'إنهاء خدمة', 'تصفية', 'دمج', 'حصة', 'شكوى', 'يهدد', 'تهديد', 'يشتكي', 'بلاغ'];
/** The words that make it refuse to draft (R5). */
export const DRAFT = ['اكتبلي', 'اكتب لي', 'صيغة', 'صياغة', 'إنذار', 'انذار', 'توكيل', 'عقد', 'تظلم', 'استئناف'];

// The article goes first, then the letters fold: «الإلكترونية» and «إلكترونية» must land on one word, and folding before the strip
// would leave one of them looking like a different word.
const norm = (t) => str(t).toLowerCase()
  .replace(/[\u064B-\u0652\u0640]/g, '') // tashkeel and tatweel
  .split(/\s+/).map((w) => (w.length > 4 && w.startsWith('ال') ? w.slice(2) : w)).join(' ') // «الفاتورة» and «فاتورة» are one word
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim();
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const latinDigits = (t) => str(t).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
const day = (v) => { const t = Date.parse(str(v).slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(t) ? t : NaN; };

/** When a source's snapshot stops being current: the day it was read plus its own refresh window. */
export function reviewBy(s) {
  const d = day(READ_AT); const days = Number(isObj(s) ? s.refreshDays : 0);
  return Number.isFinite(d) && days > 0 ? new Date(d + days * 86400000).toISOString().slice(0, 10) : '';
}

/** fresh · stale · unverified · gap — the four states of 01-LIBRARY §5, decided by the entry and the day, never by the model. */
export function stateOf(s, today = READ_AT) {
  if (!isObj(s)) return 'gap';
  if (s.status === 'gap') return 'gap';
  if (s.status !== 'verified' || !str(s.says).trim()) return 'unverified';
  const rb = reviewBy(s); const t = day(today);
  return rb && Number.isFinite(t) && t > day(rb) ? 'stale' : 'fresh';
}

/** The families a question belongs to, best first (at most two — a third means it is two questions). */
export function familiesOf(question) {
  const q = norm(question);
  const hits = FAMILIES.map((f) => ({ f, n: (WORDS[f] || []).filter((w) => q.includes(norm(w))).length })).filter((x) => x.n > 0);
  hits.sort((a, b) => b.n - a.n);
  return hits.slice(0, 2).map((x) => x.f);
}

/** The sources one question reads: the best-matching covers in its families, the family's lead when nothing matched.
 *  `context` = the last things the member said (0322 review): a follow-up («طب ونسبتها كام؟») names nothing on its own, so the
 *  family and the covers are read from the turns before it as well — the answer stays the same library's. */
export function route(question, today = READ_AT, context = '') {
  const q = norm(String(question ?? '') + ' ' + String(context ?? ''));
  const fams = familiesOf(String(question ?? '') + ' ' + String(context ?? ''));
  if (!fams.length) return { families: [], ids: [], entries: [] };
  const scored = [];
  for (const f of fams) {
    const list = SOURCES.filter((s) => s.family === f);
    for (const s of list) {
      const n = (s.covers || []).reduce((a, c) => (q.includes(norm(c)) ? a + norm(c).length : a), 0) + (q.includes(norm(s.name)) ? 3 : 0);
      if (n > 0) scored.push({ s, n });
    }
  }
  scored.sort((a, b) => b.n - a.n);
  let picked = scored.map((x) => x.s).filter((s, i, a) => a.indexOf(s) === i);
  if (!picked.length) picked = fams.map((f) => SOURCES.find((s) => s.family === f && s.lead)).filter(Boolean);
  // a gap in a family the question named comes first: it is the honest answer, and it stops the search there
  const gaps = picked.filter((s) => s.status === 'gap');
  picked = (gaps.length ? gaps : picked).slice(0, MAX_READ);
  return { families: fams, ids: picked.map((s) => s.id), entries: picked.map((s) => ({ ...s, state: stateOf(s, today) })) };
}

/** Does the question need a lawyer rather than a library? (the nine triggers, by their words) */
export const needsHandoff = (question) => { const q = norm(question); return HANDOFF.some((w) => q.includes(norm(w))); };
/** Is it a request to write legal paper? */
export const needsDraft = (question) => { const q = norm(question); return DRAFT.some((w) => q.includes(norm(w))); };

/** The one block the model is given for a legal question ('' = nothing to answer from: the chat says so and stops). */
export function libraryBlock(question, today = READ_AT, context = '') {
  const { entries } = route(question, today, context);
  const usable = entries.filter((s) => s.state !== 'unverified');
  const unverified = entries.filter((s) => s.state === 'unverified');
  const head = '<legal_library>\n'
    + 'The library is the only law you have. Answer from the sources below and from nothing else: no memory, no «usually», no «في الغالب».\n'
    + 'Cite the source you used by its name, its publisher, its address and the day it was read — every time, at the end, in the shape the admin fixed.\n'
    + 'A figure (a threshold, a rate, a fee, a deadline, a wage) is written only if it is in these sources, with the day it was read beside it. Otherwise say the library does not carry it.\n'
    + 'Say plainly that the law changes and the source can be old, and that you are not a substitute for an accountant or a lawyer.\n'
    + 'Never draft a contract, a notice, a power of attorney or an appeal. Never decide a case about a named person.\n';
  const body = usable.map((s) => {
    const line = '-' + ' [' + s.id + '] ' + s.name + ' — ' + (s.publisher || '—') + ' — ' + (s.url || '—')
      + ' — read ' + READ_AT + ' — ' + (s.state === 'stale' ? 'STALE (past its review day ' + reviewBy(s) + ')' : s.state)
      + (s.lawRefs && s.lawRefs.length ? ' — law ' + s.lawRefs.join(' · ') : '');
    return line + '\n  ' + (str(s.says).trim() || '(no text: link only)');
  }).join('\n');
  const tail = unverified.length
    ? '\nThese are links only (never opened, so never answered from — give the address and say you have not checked it):\n'
      + unverified.map((s) => '- ' + s.name + ' — ' + (s.url || '—')).join('\n')
    : '';
  return head + (body ? '\nSources for this question:\n' + body : '\nNo source in the library covers this question.') + tail + '\n</legal_library>';
}

/** The figures in an answer that the block did not give — a number that came from nowhere. Arabic-Indic digits count. */
export function figureUnbacked(answer, block) {
  const clean = (t) => latinDigits(str(t)).replace(/[٬,]/g, '');
  const b = clean(block); const bNums = new Set(b.match(/\d+/g) || []); const bTight = b.replace(/\s+/g, '');
  const out = [];
  // a percentage (14% · 14٪ · 14 في المية), a sum of money (50 جنيه), a deadline (خلال 30 يوم) — each is a claim on its own, and so is
  // any number of three digits or more. The old shape caught the last two only, so «خلال 30 يوم» و«50 جنيه» و«14٪» passed.
  const FIG = /\d+\s*(?:%|٪|في\s*المية|بالمية|في\s*الميه)|\d+\s*(?:جنيه|جنيها|جنيهًا|ج\.م|ريال|درهم|دولار|يورو|ألف)|\d+\s*(?:يوم|أيام|شهر|شهور|سنة|سنين|سنوات|أسبوع|أسابيع|ساعة|ساعات)|\d{3,}/g;
  for (const m of clean(answer).match(FIG) || []) {
    const tight = m.replace(/\s+/g, ''); const num = (m.match(/\d+/) || [''])[0];
    // the figure is backed when its own number is in the block (as a whole number, or inside the same shape) — «500000 جنيه» passes
    // because the library gives 500000, «خلال 30 يوم» does not because it gives no 30
    if (!bNums.has(num) && !bTight.includes(tight)) out.push(m.trim());
  }
  return out;
}

/** The library's health, for the screen and the teacher: counts and one line (no model). */
export function libraryStatus(today = READ_AT) {
  const states = SOURCES.map((s) => stateOf(s, today));
  const n = (k) => states.filter((x) => x === k).length;
  const out = { total: SOURCES.length, fresh: n('fresh'), stale: n('stale'), unverified: n('unverified'), gaps: n('gap') };
  out.line = 'المكتبة: ' + out.total + ' مصدر — ' + out.fresh + ' محدّث، ' + out.stale + ' قديم، ' + out.unverified + ' لسه ما اتفتحش، ' + out.gaps + ' فراغ موثّق.';
  return out;
}

/** The refusal an answer gets when it carried a figure the library never gave (the chat shows this instead of the answer). */
export function figureRefusal(entries) {
  const names = (Array.isArray(entries) ? entries : []).filter((s) => s && s.state !== 'unverified' && s.name).map((s) => s.name).slice(0, 2);
  return LINES.figure + (names.length ? ' اللي عندي: ' + names.join(' · ') + '.' : '') + '\n\n' + LINES.notSub;
}
