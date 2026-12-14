/* What an outside AI may be shown (the owner 22 Nov — «اي مخ خارجي … من غير ما يكون عندوا كل معلومات الشركة»). Not a block.
   An outside model gets the member's message only at first. When it needs the system's data to go on, the same message goes again
   with exactly those kinds (system-brain decision 16 — Safwat 30 Nov, «من غير أي سؤال خالص»: no card) — but the SENSITIVE ones
   (money, the team, customers — Safwat 15 Dec) only after the member's «وافق» on a card in the chat; the answer says what was sent;
   what NEVER lists never leaves, whatever is asked.
     IBBrainShare.KINDS        the kinds a model may ask for: { label, has, not }
     IBBrainShare.NEVER        what never leaves the system, whatever is approved
     IBBrainShare.clean(list)  the known kinds of a list, once each
     IBBrainShare.names(list)  their names in one line («الأوردرات · المبيعات»)
     IBBrainShare.card({ redraw })  the settings card: the locked list and the last sends (kinds and counts — no text)
   The server keeps the rule: a model is given a kind's rows only when the request carries it in `share`. */
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit; const { h, Icon } = U;
  const EN = window.IB_LANG === 'en'; const tx = (ar, en) => (EN ? en : ar);
  const BRAIN = { claude: 'Claude', openai: 'ChatGPT', gemini: 'Gemini' };
  const single = () => !!(window.IBSettings && window.IBSettings.single && window.IBSettings.single());
  const D = (label, has, not) => ({ label, has, not });
  const KINDS = {
    summary: D(tx('ملخص اليوم', 'The day’s summary'), tx('أعداد الأوردرات والطلبات والرسايل المفتوحة', 'Counts of the open orders, requests and messages'), tx('من غير أسامي ولا مبالغ تفصيلية', 'No names and no detailed amounts')),
    orders: D(tx('الأوردرات', 'Orders'), tx('الأرقام والحالات والتواريخ والإجماليات', 'Numbers, statuses, dates and totals'), tx('من غير أسامي العملاء وتليفوناتهم وعناوينهم', 'No customer names, phones or addresses')),
    sales: D(tx('المبيعات', 'Sales'), tx('إجماليات المبيعات بالفترة والحالة', 'Sales totals by period and status'), tx('من غير بيانات العملاء', 'No customer data')),
    vendors: D(tx('المبتكرين', 'Makers'), tx('الأسامي والحالات — ومع «التشغيل الذكي» أسامي منتجاتهم وأقسامها', 'Names and statuses — and, with the operations assistant, their products’ names and categories'), tx('من غير الأرصدة والحسابات البنكية ونسب العمولة', 'No balances, bank accounts or commission rates')),
    balances: D(tx('أرصدة المبتكرين', 'Makers’ balances'), tx('صافي كل مبتكر وطلب السحب المستني', 'Each maker’s net and pending withdrawal'), tx('من غير الحسابات البنكية ونسب العمولة', 'No bank accounts and no commission rates')),
    vendor: D(tx('حساب مبتكر', 'A maker’s account'), tx('أوردراته وحركاته ورصيده', 'Its orders, moves and balance'), tx('من غير حسابه البنكي ونسبة عمولته', 'No bank account and no commission rate')),
    customers: D(tx('العملاء', 'Customers'), tx('الأعداد والحالات والمحادثات المفتوحة', 'Counts, statuses and open conversations'), tx('من غير الأسامي والتليفونات ونص الرسايل', 'No names, phones or message text')),
    tickets: D(tx('طلبات الفريق', 'Team requests'), tx('العناوين والحالات والأولويات والمسؤول', 'Titles, statuses, priorities and who holds each'), tx('من غير المرفقات', 'No attachments')),
    tasks: D(tx('المهام', 'Tasks'), tx('العناوين والحالات', 'Titles and statuses'), tx('من غير ملاحظات المراجعة', 'No review notes')),
    expenses: D(tx('المصروفات', 'Expenses'), tx('المبالغ والأنواع والتواريخ', 'Amounts, types and dates'), tx('من غير المرتبات', 'No salaries')),
    inventory: D(tx('المخزن', 'Inventory'), tx('القطع وأماكنها وحالاتها', 'Items, their places and conditions'), tx('من غير التكلفة', 'No cost')),
    hr: D(tx('الفريق', 'The team'), tx('الأسامي والأدوار والحضور', 'Names, roles and attendance'), tx('من غير المرتبات والتقييمات', 'No salaries and no appraisals')),
    ads: D(tx('أرقام الإعلانات', 'Ad numbers'), tx('الحملات والإعلانات (الكريتيفز) وصرفها ونتايجها والأوردرات اللي جت منها والاقتراحات المفتوحة', 'The campaigns and ads (creatives), their spend and results, the orders they brought, and the open suggestions'), tx('من غير مفاتيح الربط بالمنصات', 'No platform keys')),
    site: D(tx('حالة الموقع', 'The site’s state'), tx('فحص السرعة وتحديثات ووردبريس', 'The speed check and the WordPress updates'), tx('من غير بيانات العملاء والأوردرات', 'No customer or order data')),
    files: D(tx('ملفات', 'Files'), tx('أسامي الملفات المرفوعة', 'The uploaded files’ names'), tx('من غير محتوى الملف', 'No file content')),
  };
  const NEVER = () => [tx('تليفونات العملاء', 'Customer phones'), tx('عناوين العملاء', 'Customer addresses'), tx('الحسابات البنكية', 'Bank accounts'), tx('المرتبات', 'Salaries'), single() ? null : tx('نسب العمولة', 'Commission rates'), tx('المفاتيح والباسوردات', 'Keys and passwords'), tx('نص رسايل العملاء', 'Customer message text')].filter(Boolean);
  // Safwat 15 Dec («اي بيانات حساسة … متشوفهاش الا لما السيستم يسال علي موافقتي زي الحسابات»): the money, the team and the customers
  // go to an outside AI only after the member's «وافق» for that message; the rest goes by itself (system-brain decision 16)
  const SENSITIVE = ['summary', 'vendor', 'balances', 'sales', 'expenses', 'hr', 'customers', 'files']; // summary carries the expenses and the sales
  const split = (list) => { const c = clean(list); return { ask: c.filter((k) => SENSITIVE.includes(k)), auto: c.filter((k) => !SENSITIVE.includes(k)) }; };
  const YES = tx('وافق', 'Allow'); const NO = tx('لأ', 'No');
  /** The approval as the chat's choices (IBChatAsk.card): «المساعد محتاج يشوف: … — توافق؟» · «وافق» · «لأ». */
  const consentAsk = (kinds, brain) => ({ question: tx('عشان يجاوب، ' + (BRAIN[brain] || 'المخ الخارجي') + ' محتاج يشوف: ', 'To answer, ' + (BRAIN[brain] || 'the outside AI') + ' needs to see: ') + names(kinds) + tx(' — دي بيانات حساسة، توافق تتبعتله للسؤال ده بس؟', ' — sensitive data; send it for this question only?'), options: [YES, NO], fields: [] });
  const clean = (list) => (Array.isArray(list) ? list : []).filter((k, i, a) => typeof k === 'string' && KINDS[k] && a.indexOf(k) === i);
  const names = (list) => clean(list).map((k) => KINDS[k].label).join(' · ');

  // ---- the settings card (under «مصادر الذكاء»): what never leaves, and what was sent lately
  const LOG = { rows: null, loading: false };
  function card(o) {
    const A = window.IBActivity; const redraw = o && o.redraw;
    if (LOG.rows === null && !LOG.loading && A && A.byAction) { LOG.loading = true; A.byAction(['assistant.share', 'mkt.agent.share'], 20).then((r) => { LOG.loading = false; LOG.rows = r || []; if (typeof redraw === 'function') redraw(); }); }
    const when = (at) => { try { return new Intl.DateTimeFormat(EN ? 'en-GB' : 'ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at)); } catch (e) { return String(at || '').slice(0, 16); } };
    // a log line is «<company> · <kinds>» — written by the adapter: ids only
    const row = (r) => { let p = String(r.detail || '').split(' · '); if (p.length > 2) p = p.slice(1); /* an assistant's send names the assistant first */ const kinds = clean(String(p[1] || '').split(', '));
      return h('li', { class: 'bs-log-i', 'data-bs-log': '' }, h('span', { class: 'bs-log-w' }, when(r.at)), h('b', null, h('bdi', null, BRAIN[p[0]] || p[0] || '—')), h('span', { class: 'bs-log-k' }, names(kinds) || '—'), h('span', { class: 'bs-log-a' }, r.actor)); };
    const log = LOG.rows === null ? h('p', { class: 't-small sub' }, tx('بنحمّل…', 'Loading…'))
      : LOG.rows.length ? h('ul', { class: 'bs-log', 'data-bs-logs': '' }, LOG.rows.map(row)) : h('p', { class: 't-small sub', 'data-bs-logs': 'none' }, tx('لسه مفيش بيانات اتبعتت لمخ خارجي.', 'No data has been sent to an outside AI yet.'));
    const c = K.Section(tx('البيانات والمخ الخارجي', 'Data and the outside AI'), [
      h('div', { class: 'bs-rule' }, h('span', { class: 'set-ic' }, Icon('lock')), h('div', null, h('b', null, tx('المخ الخارجي بياخد رسالتك الأول', 'An outside AI gets your message first')),
        h('p', { class: 't-small sub' }, tx('لو محتاج بيانات من السيستم بياخد الأنواع اللي محتاجها بس للطلب ده، وتحت الرد مكتوب اتبعتله إيه. الفلوس والفريق والعملاء بيسألك عليهم الأول («وافق» / «لأ»)، والباقي بيتبعت لوحده.', 'When it needs the system’s data it takes only the kinds it needs for that request, and the answer says what was sent. Money, the team and customers ask you first («Allow» / «No»); the rest goes by itself.')))),
      h('div', { class: 'bs-cap t-small sub' }, tx('ممنوع يخرج أبدًا', 'Never leaves the system')),
      h('ul', { class: 'bs-never', 'data-bs-never': '' }, NEVER().map((x) => h('li', null, Icon('lock', 'sm'), h('span', null, x)))),
      h('div', { class: 'bs-cap t-small sub' }, tx('آخر اللي اتبعت', 'What was sent lately')), log],
      null, { sub: tx('إيه اللي المخ الخارجي يقدر يشوفه — وإيه اللي عمره ما بيطلع', 'What an outside AI can see — and what never leaves'), th: false, cols: false });
    c.setAttribute('data-brain-share', '');
    return c;
  }

  window.IBBrainShare = { KINDS, NEVER, SENSITIVE, YES, NO, clean, names, split, consentAsk, card, refresh: () => { LOG.rows = null; } };
})();
