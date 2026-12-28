// The rules the system runs by itself, an assistant each (the owner 22 Nov — «السيستم لوحدوا يقدر يبعت تنبيهات و ياخد قرارت و يجيب
// بيانات بناء علي القواعد … اللي مكاتبها لكل مساعد»). Pure: no database and no network.
//   A metric is a number the system counts from its own data (never a guess); a rule = a metric against a limit:
//     { id, metric, op: 'gte' | 'lte', value, kind: 'alert' | 'problem' | 'idea', on }
//   A rule that holds writes one note for its assistant (the bell's «المساعدين», ref «rule:<assistant>:<rule>» — the same row
//   while it keeps holding), and its note goes once it no longer holds. A rule never executes anything: the note opens the
//   assistant's chat and the member decides.
//   Kept in the row «ai»: agents.<id>.rules — absent = the shipped ones of the assistant.

const M = (agent, data, unit, op, value, kind, ar, en, doAr, doEn, off) => ({ agent, data, unit, op, value, kind, ar, en, doAr, doEn, ...(off ? { off: true } : {}) });
/** What the system counts, and the rule each ships with (its limit is the admin's to change). */
export const METRICS = {
  orders_unconfirmed: M('manager', 'orders', 'count', 'gte', 3, 'alert', 'أوردرات مفتوحة مستنية تأكيد', 'Open orders waiting for confirmation', 'راجعها مع خدمة العملاء: أوردر من غير تأكيد مالوش عدّاد تأخير.', 'Go over them with customer service: an order without a confirmation has no delay count.'),
  tickets_urgent: M('manager', 'tickets', 'count', 'gte', 1, 'problem', 'طلبات عاجلة مفتوحة', 'Open urgent requests', 'شوف مين ماسكها ووزّع اللي واقف.', 'See who holds them and hand out what is stuck.'),
  tickets_overdue: M('manager', 'tickets', 'count', 'gte', 1, 'alert', 'طلبات عدّى ميعاد متابعتها', 'Requests past their follow-up date', 'افتحها وحدّد ميعاد جديد أو اقفل اللي خلص.', 'Open them and set a new date, or close what is done.'),
  orders_late: M('stock', 'orders', 'count', 'gte', 1, 'problem', 'أوردرات متأخرة', 'Late orders', 'راجع سبب التأخير وحدّث العملاء بالميعاد الجديد.', 'Find what holds them and update the customers with the new date.'),
  orders_risk: M('stock', 'orders', 'count', 'gte', 2, 'alert', 'أوردرات قابلة للتأخير', 'Orders at risk of delay', 'تابعها قبل ما مدة التصنيع تخلص.', 'Follow them up before the making time runs out.'),
  // the shipments to the customers (Safwat 7 Dec — 2026-12-07-shipping-tracking.md, task 8, decision 15): «التشغيل الذكي» answers them
  // from the system; the stuck one is its own alert (a rule on, the rest numbers to ask about — their rules ship off, the admin turns them on)
  ship_open: M('stock', 'orders', 'count', 'gte', 30, 'alert', 'شحنات مفتوحة للعملاء', 'Open shipments to the customers', 'افتح تاب «التتبع» في الأوردرات وشوف كل شحنة في مرحلتها.', 'Open the tracking tab of the orders page and see each shipment at its stage.', true),
  ship_waiting: M('stock', 'orders', 'count', 'gte', 10, 'alert', 'شحنات مستنية المندوب', 'Shipments waiting for the courier', 'كلّم شركة الشحن لو المندوب اتأخر في الاستلام.', 'Call the shipping company if the courier is late to pick up.', true),
  ship_out: M('stock', 'orders', 'count', 'gte', 10, 'idea', 'شحنات خرجت للتوصيل', 'Shipments out for delivery', 'تابع العملاء اللي شحناتهم مع المندوب النهارده.', 'Follow the customers whose shipments are with the courier today.', true),
  ship_stuck: M('stock', 'orders', 'count', 'gte', 1, 'problem', 'شحنات واقفة أو فيها مشكلة', 'Shipments stuck or in trouble', 'كلّم شركة الشحن والعميل: محاولة فاشلة أو أكتر من 3 أيام في نفس المرحلة.', 'Call the shipping company and the customer: a failed attempt or more than 3 days in one stage.'),
  returns_waiting: M('stock', 'inventory', 'count', 'gte', 1, 'alert', 'مرتجعات مستنية الفحص', 'Returns waiting for inspection', 'افحصها عشان ترجع متاحة للبيع.', 'Inspect them so they go back on sale.'),
  cs_waiting: M('cs', 'customers', 'count', 'gte', 3, 'alert', 'محادثات مستنية ردنا', 'Conversations waiting for our reply', 'وزّعها على المتاحين دلوقتي.', 'Hand them out to whoever is available now.'),
  cs_comments_waiting: M('cs', 'customers', 'count', 'gte', 5, 'alert', 'تعليقات مستنية ردنا', 'Comments waiting for our reply', 'رد على التعليقات — العميل شايف الرد على المنشور نفسه.', 'Answer them — the customer sees the reply on the post itself.', true),
  cs_new_month: M('cs', 'customers', 'count', 'gte', 10, 'idea', 'عملاء جداد الشهر ده', 'New customers this month', 'راجع مصدرهم: إعلان ولا ترشيح ولا عميل قديم رجع.', 'Check where they came from: an ad, a referral, or an old customer back.', true),
  cs_waiting_minutes: M('cs', 'customers', 'minutes', 'gte', 60, 'problem', 'أقدم محادثة مستنية ردنا', 'The oldest conversation waiting for our reply', 'رد عليها الأول — عدّت وقت الرد المتفق عليه.', 'Answer it first — it is past the agreed reply time.'),
  makers_late: M('makers', 'vendors', 'count', 'gte', 1, 'problem', 'مبتكرين عندهم منتجات متأخرة', 'Makers with late products', 'كلّمهم واطلب ميعاد تسليم واضح.', 'Call them and ask for a clear delivery date.'),
  makers_no_bank: M('makers', 'vendors', 'count', 'gte', 1, 'alert', 'مبتكرين نشطين من غير حساب بنكي', 'Active makers without a bank account', 'اطلب بيانات الحساب قبل أول طلب سحب.', 'Ask for the account details before the first withdrawal.'),
  withdraw_pending: M('accountant', 'expenses', 'count', 'gte', 1, 'alert', 'طلبات سحب مستنية الموافقة', 'Withdrawals waiting for approval', 'راجع الرصيد والخصومات ووافق أو ارفض.', 'Check the balance and the deductions, then approve or reject.'),
  sub_month: M('accountant', 'expenses', 'count', 'gte', 3, 'idea', 'اشتراكات بتتجدد الشهر ده', 'Subscriptions renewing this month', 'راجع اللي هيخلص قبل ما يتجدد لوحده.', 'Look at the ones ending before they renew on their own.', true),
  sub_days_left: M('accountant', 'expenses', 'days', 'lte', 7, 'alert', 'أقرب اشتراك بيخلص بعد', 'The nearest subscription ends in', 'جدّده أو الغيه قبل ما يقف.', 'Renew it or cancel it before it stops.'),
  hr_requests_pending: M('hr', 'hr', 'count', 'gte', 1, 'alert', 'طلبات موارد بشرية مستنية قرار', 'HR requests waiting for a decision', 'القرار للمدير المباشر أو الأدمن.', 'The direct manager or the admin decides.'),
  overtime_pending: M('hr', 'hr', 'count', 'gte', 1, 'alert', 'وقت إضافي مستني موافقة', 'Overtime waiting for approval', 'وافق أو ارفض قبل تحويل المرتبات.', 'Approve or reject before the salaries go out.'),
  ads_suggestions: M('buyer', 'sales', 'count', 'gte', 1, 'idea', 'اقتراحات إعلانات مستنية موافقتك', 'Ad suggestions waiting for your approval', 'افتحها ووافق أو ارفض كل واحد.', 'Open them and approve or reject each.'),
  ads_spend_week: M('buyer', 'sales', 'egp', 'gte', 35000, 'alert', 'صرف الإعلانات آخر 7 أيام', 'Ad spend in the last 7 days', 'قارنه بمبيعات الإعلانات قبل ما تزوّد.', 'Compare it with the ads’ sales before you raise it.'),
  design_requests: M('designer', 'tickets', 'count', 'gte', 3, 'alert', 'طلبات تصميم مفتوحة', 'Open design requests', 'رتّبها بالأولوية وابدأ بالأقدم.', 'Order them by priority and start with the oldest.'),
  posts_failed: M('designer', 'sales', 'count', 'gte', 1, 'problem', 'بوستات فشل نشرها', 'Posts that failed to publish', 'شوف سبب الفشل على البوست وانشره تاني.', 'See the reason on the post and publish it again.'),
  site_speed: M('dev', 'sales', 'score', 'lte', 50, 'problem', 'درجة سرعة الموقع على الموبايل', 'The site’s speed score on mobile', 'افتح فحص السرعة وابدأ بأكبر توفير.', 'Open the speed check and start with the biggest saving.'),
  site_updates: M('dev', 'sales', 'count', 'gte', 1, 'alert', 'تحديثات ووردبريس مستنية', 'WordPress updates waiting', 'حدّث على نسخة الاختبار الأول.', 'Update the staging copy first.'),
  // the owner 26 Dec (the live test of the 70 questions, cause 3 — «أرقام أساسية مش موجودة»): the numbers the money, the makers and the
  // team are asked about every day. Each is counted from the system's own rows in the tick that already runs (`notify` → countFacts).
  makers_active: M('makers', 'vendors', 'count', 'gte', 0, 'idea', 'مبتكرين نشطين', 'Active makers', 'اللي حالتهم نشط على السيستم دلوقتي.', 'Those whose status is active on the system now.', true),
  hr_active: M('hr', 'hr', 'count', 'gte', 0, 'idea', 'أعضاء نشطين', 'Active members', 'الحسابات الشغّالة على السيستم دلوقتي.', 'The accounts working on the system now.', true),
  // the merged content-and-SEO assistant (Safwat 27 Dec — «مساعد المحتوى والـSEO»: واحد بيكتب وبعدين يفحص اللي كتبه): the numbers of
  // what is published with nothing written for it, and of what a search engine sees. Counted by one RPC (seo_counts, 0324) in the tick
  // that already runs — no new loop. The two ranking ones ship off until Search Console is linked and the keyword base is approved.
  content_no_copy: M('content', 'sales', 'count', 'gte', 10, 'alert', 'منتجات منشورة من غير وصف', 'Published products with no description', 'المنتج من غير وصف مش بيتباع ومش بيترتب — ابدأ باللي بيجيب أوردرات.', 'A product with no description does not sell and does not rank — start with the ones that bring orders.'),
  content_off_base: M('content', 'sales', 'count', 'gte', 5, 'idea', 'صفحات مكتوبة برّه الأساس', 'Pages written off the base', 'الصفحة دي مش فيها ولا كلمة من كلماتك — يا تتكتب تاني من الأساس، يا تتضاف كلمة تناسبها.', 'Not one of your keywords appears on the page — rewrite it from the base, or add a keyword that fits it.'),
  content_no_translation: M('content', 'sales', 'count', 'gte', 10, 'idea', 'منتجات من غير نسخة إنجليزية', 'Products with no English copy', 'الموقع بلغتين — النسخة الإنجليزية بتفتح سوق تاني خالص.', 'The site is in two languages — the English copy opens a different market.', true),
  seo_broken: M('content', 'sales', 'count', 'gte', 1, 'problem', 'صفحات مكسورة (4xx / 5xx)', 'Broken pages (4xx / 5xx)', 'افتح الصفحة وشوف الرد — صفحة منتج مكسورة بتضيّع أوردر.', 'Open the page and see the response — a broken product page loses an order.'),
  seo_noindex_live: M('content', 'sales', 'count', 'gte', 1, 'problem', 'صفحات منشورة وممنوعة من جوجل', 'Published pages blocked from Google', 'شيل «noindex» من الصفحة — منشورة ومش بتظهر في نتائج جوجل خالص.', 'Take the noindex off — it is published and cannot show in Google at all.'),
  seo_missing_meta: M('content', 'sales', 'count', 'gte', 10, 'alert', 'صفحات من غير عنوان أو وصف SEO', 'Pages without an SEO title or description', 'الوصف اللي جوجل بيعرضه فاضي — ابدأ بالصفحات اللي بتجيب أوردرات.', 'The text Google shows is empty — start with the pages that bring orders.'),
  seo_dupe_titles: M('content', 'sales', 'count', 'gte', 3, 'idea', 'صفحات بنفس العنوان', 'Pages sharing a title', 'عنوان واحد لأكتر من صفحة بيخلي جوجل يختار هو — نوّعهم.', 'One title on several pages lets Google pick for you — make them different.'),
  seo_rank_drop: M('content', 'sales', 'count', 'gte', 3, 'alert', 'كلمات نزلت 5 مراكز أو أكتر', 'Keywords that fell 5 places or more', 'شوف الصفحة اللي كانت بتظهر — غالبًا اتغيّر عنوانها أو اتشالت.', 'Look at the page that used to rank — its title or its indexability usually changed.', true),
  seo_clicks_drop: M('content', 'sales', 'count', 'gte', 3, 'alert', 'كلمات نقراتها نزلت والظهور ثابت', 'Queries that lost clicks while impressions held', 'الظهور زي ما هو والنقرات نزلت — العنوان والوصف بقوا مش جاذبين، أو حد خد المكان.', 'Impressions held and clicks fell — the title and description stopped earning the click, or someone took the place.', true),
  seo_thin: M('content', 'sales', 'count', 'gte', 10, 'idea', 'صفحات محتواها قليل', 'Pages with too little content', 'صفحة بكلمتين مش هتترتب — محتاجة وصف حقيقي أو تتشال من الفهرسة.', 'A two-word page will not rank — it needs real copy, or to be kept out of the index.', true),
  seo_orphans: M('content', 'sales', 'count', 'gte', 5, 'idea', 'منتجات مفيهاش لينك من أي صفحة', 'Products no page links to', 'اربطها من منتج قريب أو من قسم — جوجل بيلاقيها باللينكات مش بالسايت ماب لوحده.', 'Link them from a nearby product or a category — Google follows links, not the sitemap alone.', true),
};
// The words a member asks about each number with (letters as the page's norm() leaves them: ا for أ / إ / آ, ه for ة, ي for ى) —
// the assistant's own chat answers such a question from the system, with no model behind it (agent-brain.js)
export const WORDS = {"orders_unconfirmed": ["تاكيد", "متاكد", "unconfirmed", "confirm"], "tickets_urgent": ["عاجل", "urgent"], "tickets_overdue": ["متابعه", "متابعتها", "follow"], "orders_late": ["متاخر", "تاخير", "اتاخر", "late"], "orders_risk": ["قابل للتاخير", "قابله للتاخير", "هيتاخر", "at risk"], "returns_waiting": ["مرتجع", "فحص", "return"], "ship_open": ["شحنات", "شحنه", "الشحن", "shipment", "shipping"], "ship_waiting": ["مستني المندوب", "مستنيه المندوب", "المندوب", "استلام", "pickup", "courier"], "ship_out": ["خرجت للتوصيل", "للتوصيل", "مع المندوب", "out for delivery"], "ship_stuck": ["واقفه", "واقف", "متعطل", "محاوله فاشله", "مشكله في الشحن", "شحنات متاخر", "شحنه متاخر", "stuck"], "cs_waiting": ["محادث", "رسايل", "رساله", "مستني رد", "مستنيه رد", "conversation", "message"], "cs_waiting_minutes": ["اقدم محادث", "اقدم رساله", "oldest"], "makers_late": ["متاخر", "تاخير", "اتاخر", "late"], "makers_no_bank": ["بنك", "bank"], "withdraw_pending": ["سحب", "withdraw"], "sub_days_left": ["اشتراك", "subscription"], "hr_requests_pending": ["اجاز", "سلف", "طلبات الموارد", "leave", "advance"], "overtime_pending": ["اضافي", "اوفر تايم", "overtime"], "ads_suggestions": ["اقتراح", "suggestion"], "ads_spend_week": ["صرف", "spend"], "design_requests": ["طلبات تصميم", "طلبات التصميم", "design request"], "posts_failed": ["فشل", "failed"], "site_speed": ["سرعه", "بطي", "speed", "slow"], "site_updates": ["تحديث", "ووردبريس", "update", "wordpress"], "makers_active": ["مبتكرين نشطين", "مبتكر نشط", "active makers"], "hr_active": ["موظفين نشطين", "موظف نشط", "اعضاء نشطين", "عضو نشط", "active members", "active staff"], "cs_new_month": ["عميل جديد", "عملاء جداد", "عملاء جدد", "new customer", "new customers"], "cs_comments_waiting": ["تعليقات", "كومنتات", "كومنت", "comments"], "sub_month": ["اشتراك هيتجدد", "اشتراكات هتتجدد", "subscriptions renew", "renewing"], "content_no_copy": ["من غير وصف", "مفيهوش وصف", "no description", "copy"], "content_off_base": ["بره الاساس", "مش من كلماتنا", "off base"], "content_no_translation": ["انجليزي", "ترجمه", "english", "translation"], "seo_broken": ["مكسور", "مكسوره", "مقفوله", "broken", "404", "500"], "seo_noindex_live": ["نو اندكس", "ممنوعه من جوجل", "مش بتظهر في جوجل", "noindex"], "seo_missing_meta": ["وصف السيو", "عنوان السيو", "ميتا", "seo title", "meta"], "seo_dupe_titles": ["نفس العنوان", "عنوان مكرر", "duplicate title"], "seo_rank_drop": ["نزلت", "ترتيب", "مراكز", "rank", "ranking"], "seo_clicks_drop": ["نقرات", "كليكات", "ctr", "clicks"], "seo_thin": ["محتوي قليل", "صفحه فاضيه", "thin"], "seo_orphans": ["مفيهاش لينك", "مقطوعه", "orphan"]};
export const OPS = ['gte', 'lte']; export const KINDS = ['alert', 'problem', 'idea']; export const MAX_RULES = 12;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A seller without makers (the single-seller mode) counts nothing about them: their metrics are not there at all. */
const there = (k, o) => !(o && o.single && METRICS[k].data === 'vendors');
/** The metrics an assistant can watch: its own, and — for one the admin added — those of the data it reads. */
// the owner 26 Dec (the live test, cause 3): a number more than one desk needs to say — the unconfirmed orders the ops desk confirms,
// the withdrawals the makers' desk is asked about — is the same number on both desks, not a handoff between them.
export const SHARED = Object.freeze({ stock: ['orders_unconfirmed'], makers: ['withdraw_pending'], manager: [] });
/** A shared number is off where its own subject does not exist: a store with no makers has no withdrawals to ask about. */
const sharedThere = (id, o) => !(id === 'makers' && o && o.single);
export function metricsFor(agent, o) {
  const id = agent && agent.id; const all = Object.keys(METRICS).filter((k) => there(k, o));
  const own = all.filter((k) => METRICS[k].agent === id).concat((SHARED[id] || []).filter((k) => METRICS[k] && sharedThere(id, o) && there(k, o) && !all.some((x) => x === k && METRICS[x].agent === id)));
  if (own.length || Object.keys(METRICS).some((k) => METRICS[k].agent === id)) return own;
  const sees = Array.isArray(agent && agent.sees) ? agent.sees : []; return all.filter((k) => sees.includes(METRICS[k].data));
}
/** The rules an assistant ships with: one a metric of its own, on. */
export function shippedRules(id, o) { return Object.keys(METRICS).filter((k) => METRICS[k].agent === id && there(k, o)).map((k) => ({ id: k, metric: k, op: METRICS[k].op, value: METRICS[k].value, kind: METRICS[k].kind, on: !METRICS[k].off })); }
/** One stored rule, cleaned (null = not a rule): a known metric among `allowed`, a whole limit 0–1,000,000. */
export function cleanRule(x, allowed) {
  if (!isObj(x) || typeof x.metric !== 'string' || !METRICS[x.metric] || (allowed && !allowed.includes(x.metric))) return null;
  const v = Number(x.value); if (x.value === '' || x.value === null || !Number.isInteger(v) || v < 0 || v > 1000000) return null;
  const id = typeof x.id === 'string' && /^[a-z0-9_]{1,40}$/.test(x.id) ? x.id : null; if (!id) return null;
  return { id, metric: x.metric, op: OPS.includes(x.op) ? x.op : METRICS[x.metric].op, value: v, kind: KINDS.includes(x.kind) ? x.kind : METRICS[x.metric].kind, on: x.on !== false };
}
/** The rules in force for an assistant: the admin's list once it was changed (cleaned, one an id), else the shipped. */
export function rulesOf(aiRow, agent, o) {
  const id = agent && agent.id; const r = isObj(aiRow) && isObj(aiRow.agents) && isObj(aiRow.agents[id]) ? aiRow.agents[id].rules : null;
  if (!Array.isArray(r)) return { own: false, rules: shippedRules(id, o) };
  const allowed = metricsFor(agent, o); const seen = new Set(); const out = [];
  for (const x of r) { const c = cleanRule(x, allowed); if (c && !seen.has(c.id) && out.length < MAX_RULES) { seen.add(c.id); out.push(c); } }
  return { own: true, rules: out };
}
export const holds = (rule, n) => typeof n === 'number' && Number.isFinite(n) && (rule.op === 'lte' ? n <= rule.value : n >= rule.value);
const UNIT = { count: ['', ''], minutes: [' دقيقة', ' min'], days: [' يوم', ' days'], score: [' من 100', ' of 100'], egp: [' ج.م', ' EGP'] };
/** A number with its unit, as the page and the notes say it. */
export function say(n, unit, en) { const u = UNIT[unit] || UNIT.count; return (en ? Number(n).toLocaleString('en-US') : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')) + u[en ? 1 : 0]; }
export const tipOf = (metric, en) => (METRICS[metric] ? (en ? METRICS[metric].doEn : METRICS[metric].doAr) : '');
export const labelOf = (metric, en) => (METRICS[metric] ? (en ? METRICS[metric].en : METRICS[metric].ar) : metric);
/** The rule as a sentence: «أوردرات متأخرة — 1 أو أكتر». */
export function sentence(rule, en) { const m = METRICS[rule.metric]; if (!m) return '';
  return labelOf(rule.metric, en) + ' — ' + say(rule.value, m.unit, en) + (rule.op === 'lte' ? (en ? ' or less' : ' أو أقل') : (en ? ' or more' : ' أو أكتر')); }

/** The notes of the rules that hold now. `agents` = [{ id, sees }] (the live ones), `facts` = { metric: number | null (not read) }.
 *  o.single = a seller without makers. → { notes: [{ agent, kind, title, body, ref, value }], keep: [refs of rules whose metric was not read — their note stays as it is] } */
export function evaluate(aiRow, agents, facts, o = {}) {
  const en = !!o.en; const notes = []; const keep = [];
  for (const a of agents || []) for (const r of rulesOf(aiRow, a, o).rules) {
    if (!r.on) continue; const m = METRICS[r.metric]; const n = facts ? facts[r.metric] : undefined; const ref = 'rule:' + a.id + ':' + r.id;
    if (n === null || n === undefined) { keep.push(ref); continue; }
    if (!holds(r, n)) continue;
    notes.push({ agent: a.id, kind: r.kind, ref, value: n, perm: permOf(r.metric), title: labelOf(r.metric, en) + ': ' + say(n, m.unit, en),
      body: (en ? 'The rule: ' : 'القاعدة: ') + sentence(r, en) + '.\n' + (en ? m.doEn : m.doAr) });
  }
  return { notes, keep };
}

/** The admin's card (notify `rules`): every assistant's rules in force with the number now and whether each holds, and the metrics it
 *  may watch. `agents` = the registry's rows (the archived too), `facts` = { metric: number | null }. */
export function statusOf(aiRow, agents, facts, o = {}, at = '') {
  const en = !!o.en; const out = {}; const F = facts || {};
  const now = (k) => (F[k] === undefined ? null : F[k]); const nowText = (k) => (now(k) === null ? null : say(now(k), METRICS[k].unit, en));
  for (const a of agents || []) { const r = rulesOf(aiRow, a, o);
    out[a.id] = { own: r.own, metrics: metricsFor(a, o).map((k) => ({ key: k, label: labelOf(k, en), unit: say(0, METRICS[k].unit, en).slice(1).trim(), op: METRICS[k].op, value: METRICS[k].value, kind: METRICS[k].kind, now: now(k), nowText: nowText(k) })),
      rules: r.rules.map((x) => ({ ...x, text: sentence(x, en), now: now(x.metric), nowText: nowText(x.metric), firing: x.on && holds(x, F[x.metric]) })) }; }
  return { at, on: true, agents: out };
}
// The permission a member needs to be told a number (security review 22 Nov): the number counts rows of a page, so it is told only
// to whoever reads that whole page (`F` — a partial view is a part of the rows, never the company's count) — seeing the assistant
// is not enough («المدير العام» opens with the team's requests and watches the orders too). ai_agent_facts() checks it.
const PAGE_PERM = { orders: 'orders.view', tickets: 'tickets.view', inventory: 'inventory.view', customers: 'cs.view', vendors: 'vendors.view', expenses: 'accounts.view', hr: 'hr.view' };
const MARKETING = ['ads_suggestions', 'ads_spend_week', 'posts_failed', 'site_speed', 'site_updates',
  // the merged content-and-SEO assistant's numbers are the site's (0324): read with marketing.view like the developer's
  'content_no_copy', 'content_off_base', 'content_no_translation', 'seo_broken', 'seo_noindex_live', 'seo_missing_meta',
  'seo_dupe_titles', 'seo_rank_drop', 'seo_clicks_drop', 'seo_thin', 'seo_orphans'];
export const permOf = (metric) => (MARKETING.includes(metric) ? 'marketing.view' : (METRICS[metric] && PAGE_PERM[METRICS[metric].data]) || '');
/** What an assistant's chat answers from with no model (ai_agent_facts — 0150): for each live assistant the numbers it watches now, the
 *  words each is asked about with, what to do about it, and the rule on it that holds. The server keeps it for every assistant,
 *  each number with the permission it needs (`perm`); the member is given the assistants they see and, of each, the numbers of the
 *  pages they read in full. */
export function factsOf(aiRow, agents, facts, o = {}, at = '') {
  const en = !!o.en; const out = {}; const F = facts || {};
  for (const a of agents || []) { const rules = rulesOf(aiRow, a, o).rules.filter((r) => r.on);
    out[a.id] = { name: String(a.name || a.id), metrics: metricsFor(a, o).filter((k) => F[k] !== null && F[k] !== undefined).map((k) => { const hit = rules.find((r) => r.metric === k && holds(r, F[k]));
      return { key: k, perm: permOf(k), label: labelOf(k, en), now: F[k], nowText: say(F[k], METRICS[k].unit, en), kw: WORDS[k] || [], tip: tipOf(k, en), rule: hit ? sentence(hit, en) : '', ...(METRICS[k].agent !== a.id ? { shared: true } : {}) }; }) }; }
  return { at, agents: out };
}
