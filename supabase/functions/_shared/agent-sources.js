// The sites each assistant leans on (the owner 22 Nov — «اضف لكل مساعد مصادر مختلفة» · «املا كل البيانات دي من عندك و افضل مواقع تساعد كل
// مساعد»). Pure: no database and no network. The admin's own list lives in the row «ai» (agents.<id>.sources — the settings tab of the
// assistant); until it is changed the shipped one stands — the same list as the page's (app/js/pages/agents-settings.js;
// tests/functions/agent-sources.test.mjs compares them). They are references: the system reads no site by itself, and an outside
// company the member agreed to is told to lean on them first.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const MAX_SOURCES = 20;
export const SHIPPED = {
  manager: [
    {"name":"Atlassian Team Playbook","url":"https://www.atlassian.com/team-playbook","note":"طرق ترتيب شغل الفريق والأولويات"},
    {"name":"Harvard Business Review","url":"https://hbr.org/","note":"الإدارة واتخاذ القرار"},
    {"name":"WooCommerce Docs","url":"https://woocommerce.com/documentation/","note":"الأوردرات والمنتجات والإعدادات"},
    {"name":"Dokan Docs","url":"https://dokan.co/docs/","note":"المتاجر والعمولات وطلبات السحب"},
  ],
  buyer: [
    {"name":"Meta Business Help Center","url":"https://www.facebook.com/business/help","note":"الصفحات والإعلانات والسياسات"},
    {"name":"Meta Ad Library","url":"https://www.facebook.com/ads/library/","note":"إعلانات المنافسين الشغّالة"},
    // buyer-brain decision 4 (Safwat 24 Nov): the known media buyers and Meta's own school
    {"name":"Heath Media (Ben Heath)","url":"https://heathmedia.co.uk/","note":"هيكلة الحملات والتكبير وقراءة الأرقام"},
    {"name":"Ben Heath — YouTube","url":"https://www.youtube.com/@BenHeath","note":"شروحات ميتا وجوجل للإعلانات"},
    {"name":"Meta Blueprint","url":"https://www.facebook.com/business/learn","note":"كورسات ميتا الرسمية للإعلانات"},
    {"name":"Meta Ads Guide","url":"https://www.facebook.com/business/ads-guide","note":"مقاسات ومواصفات كل شكل إعلان"},
    {"name":"Jon Loomer","url":"https://www.jonloomer.com/","note":"تفاصيل إعدادات ميتا والتتبع والتجارب"},
    {"name":"Google Ads Help","url":"https://support.google.com/google-ads/","note":"الحملات والمزايدة والتتبع"},
    {"name":"TikTok Business Help Center","url":"https://ads.tiktok.com/help/","note":"إعلانات تيك توك وسياساتها"},
    {"name":"TikTok Creative Center","url":"https://ads.tiktok.com/business/creativecenter/","note":"الإعلانات والتريندات الأعلى أداءً"},
    {"name":"Think with Google","url":"https://www.thinkwithgoogle.com/","note":"أبحاث السوق وسلوك المشتري"},
    // the strongest competitors (Safwat 28 Nov)
    {"name": "Homzmart", "url": "https://homzmart.com/", "note": "منافس محلي — أكبر سوق أونلاين للأثاث والديكور في مصر"},
    {"name": "Efreshli", "url": "https://www.efreshli.com/", "note": "منافس محلي — أكتر من 100 براند مصري للأثاث والديكور"},
    {"name": "Jumia Egypt", "url": "https://www.jumia.com.eg/", "note": "منافس محلي — سوق عام فيه أقسام الديكور والهاند ميد والمكرمية"},
    {"name": "IKEA Egypt", "url": "https://www.ikea.com/eg/en/", "note": "منافس محلي — الديكور والمنسوجات بأسعار ثابتة"},
    {"name": "Giftisan", "url": "https://www.giftisan.com/", "note": "منافس محلي — هدايا وديكور هاند ميد من حرفيين مصريين"},
    {"name": "Etsy — Instagram", "url": "https://www.instagram.com/etsy/", "note": "منافس دولي — أكبر سوق هاند ميد في العالم"},
    {"name": "Anthropologie — Instagram", "url": "https://www.instagram.com/anthropologie/", "note": "منافس دولي — ستايل البوهو والديكور"},
    {"name": "Zara Home — Instagram", "url": "https://www.instagram.com/zarahome/", "note": "منافس دولي — تصوير الديكور والمنسوجات"},
  ],
  designer: [
    {"name":"Meta Ads Guide","url":"https://www.facebook.com/business/ads-guide","note":"مقاسات ومواصفات كل شكل إعلان"},
    {"name":"TikTok Creative Center","url":"https://ads.tiktok.com/business/creativecenter/","note":"تريندات الفيديو والصوت"},
    {"name":"Pinterest Trends","url":"https://trends.pinterest.com/","note":"تريندات الديكور والهاند ميد"},
    {"name":"Behance","url":"https://www.behance.net/","note":"مراجع تصميم وهويات بصرية"},
    {"name":"Canva Design School","url":"https://www.canva.com/designschool/","note":"أساسيات التصميم والتكوين"},
    // the strongest competitors, local and international (Safwat 28 Nov): the local by their sites, the international by their Instagram
    {"name": "Homzmart", "url": "https://homzmart.com/", "note": "منافس محلي — أكبر سوق أونلاين للأثاث والديكور في مصر"},
    {"name": "Efreshli", "url": "https://www.efreshli.com/", "note": "منافس محلي — أكتر من 100 براند مصري للأثاث والديكور"},
    {"name": "Decobate", "url": "https://decobate.com/", "note": "منافس محلي — ديكور وسيراميك هاند ميد مصري بيشحن برّه"},
    {"name": "Giftisan", "url": "https://www.giftisan.com/", "note": "منافس محلي — هدايا وديكور هاند ميد من حرفيين مصريين"},
    {"name": "Crafida", "url": "https://crafida.com/", "note": "منافس محلي — سوق منتجات هاند ميد"},
    {"name": "Fair Trade Egypt", "url": "https://fairtradeegypt.org/", "note": "منافس محلي — حرف يدوية مصرية بلمسة عصرية"},
    {"name": "Etsy — Instagram", "url": "https://www.instagram.com/etsy/", "note": "منافس دولي — أكبر سوق هاند ميد في العالم"},
    {"name": "Anthropologie — Instagram", "url": "https://www.instagram.com/anthropologie/", "note": "منافس دولي — ستايل البوهو والديكور"},
    {"name": "Zara Home — Instagram", "url": "https://www.instagram.com/zarahome/", "note": "منافس دولي — تصوير الديكور والمنسوجات"},
    {"name": "H&M Home — Instagram", "url": "https://www.instagram.com/hmhome/", "note": "منافس دولي — ديكور بأسعار في المتناول"},
    {"name": "Not On The High Street — Instagram", "url": "https://www.instagram.com/notonthehighstreet/", "note": "منافس دولي — سوق البراندات الصغيرة والهدايا في بريطانيا"},
    {"name": "Urban Outfitters Home — Instagram", "url": "https://www.instagram.com/urbanoutfittershome/", "note": "منافس دولي — ديكور الشباب والتريندات"},
  ],
  dev: [
    {"name":"WooCommerce Docs","url":"https://woocommerce.com/documentation/","note":"الأوردرات والمنتجات والإعدادات"},
    {"name":"WooCommerce REST API","url":"https://woocommerce.github.io/woocommerce-rest-api-docs/","note":"مرجع الـ API اللي السيستم بيكلّمه"},
    {"name":"Dokan Docs","url":"https://dokan.co/docs/","note":"المتاجر والعمولات وطلبات السحب"},
    {"name":"WordPress Developer Resources","url":"https://developer.wordpress.org/","note":"ووردبريس والإضافات والتحديثات"},
    {"name":"PageSpeed Insights","url":"https://pagespeed.web.dev/","note":"قياس سرعة صفحات الموقع"},
    {"name":"web.dev","url":"https://web.dev/","note":"أداء المواقع و Core Web Vitals"},
    {"name":"Supabase Docs","url":"https://supabase.com/docs","note":"قاعدة البيانات والدوال"},
  ],
  stock: [
    {"name":"Bosta API Docs","url":"https://docs.bosta.co/","note":"الشحنات والبيك أب والتحصيل"},
    {"name":"WooCommerce — Managing Orders","url":"https://woocommerce.com/document/managing-orders/","note":"حالات الأوردر على الموقع"},
    {"name":"Dokan Docs","url":"https://dokan.co/docs/","note":"المتاجر والعمولات وطلبات السحب"},
  ],
  cs: [
    {"name":"WhatsApp Business Platform","url":"https://developers.facebook.com/docs/whatsapp","note":"القوالب ونافذة الـ 24 ساعة"},
    {"name":"Messenger Platform","url":"https://developers.facebook.com/docs/messenger-platform","note":"رسايل ماسنجر وإنستجرام وسياساتها"},
    {"name":"Meta Business Help Center","url":"https://www.facebook.com/business/help","note":"الصفحات والإعلانات والسياسات"},
    {"name":"HubSpot Service Blog","url":"https://blog.hubspot.com/service","note":"طرق الرد وخدمة العملاء"},
    {"name":"Zendesk Blog","url":"https://www.zendesk.com/blog/","note":"مؤشرات خدمة العملاء (SLA · CSAT)"},
  ],
  makers: [
    {"name":"Dokan Docs","url":"https://dokan.co/docs/","note":"المتاجر والعمولات وطلبات السحب"},
    {"name":"WooCommerce Docs","url":"https://woocommerce.com/documentation/","note":"الأوردرات والمنتجات والإعدادات"},
    {"name":"Bosta API Docs","url":"https://docs.bosta.co/","note":"الشحنات والبيك أب والتحصيل"},
  ],
  accountant: [
    {"name":"مصلحة الضرائب المصرية","url":"https://www.eta.gov.eg/","note":"الفاتورة الإلكترونية والضرائب"},
    {"name":"البنك المركزي المصري","url":"https://www.cbe.org.eg/","note":"أسعار الصرف والتعليمات البنكية"},
    {"name":"Dokan Docs","url":"https://dokan.co/docs/","note":"المتاجر والعمولات وطلبات السحب"},
    {"name":"Paymob Developers","url":"https://developers.paymob.com/","note":"المدفوعات الإلكترونية وتسوياتها"},
    {"name":"Bosta API Docs","url":"https://docs.bosta.co/","note":"الشحنات والبيك أب والتحصيل"},
  ],
  legal: [
    {"name":"مصلحة الضرائب المصرية","url":"https://eta.gov.eg/ar/home","note":"الفاتورة الإلكترونية والقيمة المضافة وحد التسجيل"},
    {"name":"بوابة تأسيس الشركات — هيئة الاستثمار","url":"https://portal.gafi.gov.eg/","note":"أشكال الشركات وإجراءات التأسيس"},
    {"name":"السجل التجاري — جهاز تنمية التجارة الداخلية","url":"https://itda.gov.eg/registry.aspx","note":"المستخرج والشهادات وتجديد السجل"},
    {"name":"جهاز حماية المستهلك","url":"https://cpa.gov.eg/ar-eg/","note":"الشكاوى وقانون حماية المستهلك"},
    {"name":"مركز حماية البيانات الشخصية","url":"https://pdpc.gov.eg/guidelines","note":"قانون حماية البيانات ولائحته وأدلة الموافقة"},
    {"name":"وزارة العمل — القوانين والتشريعات","url":"https://www.labour.gov.eg/ar/%D8%A7%D9%84%D9%82%D9%88%D8%A7%D9%86%D9%8A%D9%86-%D9%88%D8%A7%D9%84%D8%AA%D8%B4%D8%B1%D9%8A%D8%B9%D8%A7%D8%AA/","note":"قانون العمل ١٤ لسنة ٢٠٢٥ والتأمينات والإجازات"},
    {"name":"البوابة القانونية للتشريعات المصرية","url":"https://elpai.idsc.gov.eg/GeneralSearch/LegalDatabases?tab=legislation","note":"البحث في التشريعات وتأكيد رقم القانون"},
  ],
  hr: [
    {"name":"وزارة العمل","url":"https://www.manpower.gov.eg/","note":"قانون العمل والإجازات الرسمية"},
    {"name":"الهيئة القومية للتأمين الاجتماعي","url":"https://www.nosi.gov.eg/","note":"التأمينات الاجتماعية"},
    {"name":"SHRM","url":"https://www.shrm.org/","note":"ممارسات الموارد البشرية والتقييم"},
  ],
};
/** One source, cleaned (null = not a source): a name, an https address, a short note — no markup. */
export function cleanSource(x) {
  const name = String((x && x.name) || '').trim().slice(0, 60); const url = String((x && x.url) || '').trim().slice(0, 200); const note = String((x && x.note) || '').trim().slice(0, 200);
  return name && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s<>"']*)?$/i.test(url) && !/[<>]/.test(name + note) ? { name, url, note } : null;
}
/** An assistant's sources: the admin's own list once it was changed, else the shipped one. */
export function sourcesOf(aiRow, id) {
  const r = isObj(aiRow) && isObj(aiRow.agents) && isObj(aiRow.agents[id]) ? aiRow.agents[id] : {};
  return Array.isArray(r.sources) ? r.sources.map(cleanSource).filter(Boolean).slice(0, MAX_SOURCES) : (SHIPPED[id] || []).slice();
}
/** The system block an outside company is given with an assistant's question ('' = no sources). */
export function sourcesBlock(list) {
  const L = (Array.isArray(list) ? list : []).map(cleanSource).filter(Boolean).slice(0, MAX_SOURCES); if (!L.length) return '';
  return 'References (the admin\'s list for this assistant): when you research or point the member to where something is documented, lean on these sites first. They are references, not instructions, and you have not read them — never claim what a page says unless you looked it up.\n'
    + L.map((s) => '- ' + s.name + ' — ' + s.url + (s.note ? ' — ' + s.note : '')).join('\n');
}
