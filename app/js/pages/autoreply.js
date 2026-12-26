// «الرد الآلي» على الحي (صفوت 6 ديسمبر — docs/superpowers/plans/2026-12-06-autoreply-live.md، المرحلة 2): صفحة البروتوتايب v35
// (tools/autoreply-proto/autoreply-proto.js — المرجع، كل نص وقاعدة وافتراضي منه) على بيانات السيستم: الردود والاستفسارات والطلبات من
// ar_items (IBAutoReply — app/js/adapter/autoreply.js)، والأقسام الفرعية من ar_subs واللي اتمسح من ar_hidden، والإعدادات صف «ar»، والأرقام
// والقنوات من قنوات خدمة العملاء (IBCS)، والأدوار بالـ id (الاسم بيتغيّر من الإعدادات)، و«مستني موافقة» و«اللي مالوش رد» والتقارير من اللي
// المحرك بيسيبه (ar_approvals_list · ar_learned · ar_runs).
//   · رد ذكي      = كلمات مفتاحية (عربي وإنجليزي) ← رد ثابت، وبعده: ولا حاجة · طلب للفريق بلينك المحادثة · تحويل لموظف
//   · استفسار ذكي = العنصر › نوع البيانات من كتالوج التقارير والتنبيهات نفسه ← الجواب من بيانات صاحب الرسالة بس (للفريق والمبتكرين: بعد الجواب «محتاج شيت؟»)
//   · طلب ذكي     = نوع الطلب × العنصر — خطوة خطوة في الواتساب، أو لينك يفتح السيستم والبوب أب متملّي (الفلوس والمسح والصلاحيات وأي كتابة على
//                   الموقع لينك دايمًا — القراران 2 و6)؛ موافقة الفريق على طلب عميل أو مبتكر عمرها ما تنفّذه لوحدها (القرار 1)
//   · الرسالة اللي مالهاش كلمة: العميل — Claude بيقراها على طول ويعلّم السيستم (2026-12-23-autoreply-customers.md، القرارات 21–31)، ولو ماعرفش
//     «قصدك: …؟» أو سطر مهذب والفريق؛ المبتكر والعضو — الاختيارات، ثم رسالة التحويل وعضو الفريق المختص
// المحاكي «جرّب المحادثة» تجربة بس — مفيش رسالة بتتبعت لحد. والإرسال نفسه في المرحلة 3 (cs-auto) والمفتاح الرئيسي مقفول لحد ما صفوت يشغّله.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit, P = window.IBPages;
  if (!U || !K || !P) return;
  const { h, Icon, Button, IconButton } = U;
  const R = () => { if (P.current === 'autoreply') P.render('autoreply'); };
  const RS = () => { if (P.current === 'settings') P.render('settings'); };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // the matcher — one file with the server's engine (app/js/pages/ar-match.js = supabase/functions/_shared/ar-match.js; phase 3)
  const AM = window.IBArMatch; const norm = AM.norm; const isEn = AM.isEn;
  const focusBack = (id, at) => { const n = document.getElementById(id); if (!n) return; n.focus({ preventScroll: true }); if (at != null) try { n.setSelectionRange(at, at); } catch (e) { /* not a text field */ } };
  const sys = (icon, text, extra) => h('div', { class: 'ar-sys' }, Icon(icon, 'sm'), h('span', null, text), extra || null);

  // ------------------------------------------------------------------ who talks to us, and the assistant who answers each
  const TO = { team: 'الفريق', customers: 'العملاء', makers: 'المبتكرين' };
  // the three the auto-reply answers, in the order the page names them; a list of them as a settings row may hold it (the known ones, once)
  const AUDS3 = ['customers', 'makers', 'team'];
  const audList = (l) => AUDS3.filter((a) => Array.isArray(l) && l.includes(a));
  const WHO = { team: 'العضو', customers: 'العميل', makers: 'المبتكر' };
  const TO_WHO = { team: 'للعضو', customers: 'للعميل', makers: 'للمبتكر' };
  const LEAD = { team: 'المدير العام', customers: 'خدمة العملاء الذكية', makers: 'خدمة المبتكرين الذكية' };
  const SCOPE = { team: 'بصلاحيات العضو نفسه', customers: 'من بيانات العميل نفسه بس — أوردراته ومنتجات الموقع', makers: 'من بيانات المبتكر نفسه بس — أوردراته الفرعية وحسابه ومنتجاته' };
  const KINDS = [['reply', 'ردود ذكية', 'msg'], ['ask', 'استفسارات ذكية', 'search'], ['req', 'طلبات ذكية', 'zap']];
  const KIND1 = { reply: 'رد ذكي', ask: 'استفسار ذكي', req: 'طلب ذكي' };
  const KIND_HINT = { reply: 'كلمات مفتاحية ← رد ثابت', ask: 'سؤال ← جوابه من بيانات السيستم', req: 'إضافة · تعديل · حذف بالخطوات أو بلينك' };
  // the platforms for receiving and sending (Safwat 5 Dec — «فيسبوك و انستجرام و واتساب و تيكتوك و اكس وكل السوشيال ميديا … اللي
  // يتربط منها يظهر هنا»): a linked one's channels are picked per reply; the rest show greyed in the form, and pickable the day they
  // are linked from «الإعدادات › الربط بالمنصات» (the system's own integrations — nothing is linked from here)
  const PLATS = [
    { id: 'whatsapp', name: 'واتساب', mark: 'whatsapp', acct: 'الأرقام بنوعها' },
    { id: 'facebook', name: 'فيسبوك', mark: 'facebook', acct: 'صفحة الفيسبوك المربوطة' },
    { id: 'instagram', name: 'إنستجرام', mark: 'instagram', acct: 'حساب الصفحة' },
    { id: 'tiktok', name: 'تيك توك', mark: 'tiktok' },
    { id: 'x', name: 'إكس (تويتر)', mark: 'x' },
    { id: 'telegram', name: 'تيليجرام', mark: 'telegram' },
    { id: 'threads', name: 'ثريدز', mark: 'threads' },
    { id: 'youtube', name: 'يوتيوب', mark: 'youtube' },
    { id: 'linkedin', name: 'لينكد إن', mark: 'linkedin' },
    { id: 'snapchat', name: 'سناب شات', mark: 'snapchat' },
  ];
  // the channels: the system's own (cs_channels through IBCS) — the WhatsApp numbers by their kind (0215 — العملاء · المبتكرين · الفريق, a
  // number for its own kind only), and the page's messages and comments for the customers only (decision 5 — a maker or a member is known
  // by his number on a WhatsApp number of his kind). Read again each draw: a number linked or added in «الإعدادات› shows here at once
  let CHANNELS = [];
  const AUD_OF = { customers: ['customers'], vendors: ['makers'], team: ['team'], both: ['customers', 'makers'] };
  function liveChannels() {
    const C = window.IBCS && window.IBCS.data ? window.IBCS.data.channels || {} : {};
    const rows = Object.values(C).filter((c) => c && c.id);
    const out = [];
    rows.filter((c) => /^wa[1-9][0-9]?$/.test(c.id)).sort((a, b) => Number(a.id.slice(2)) - Number(b.id.slice(2))).forEach((c) => out.push({ id: c.id, plat: 'whatsapp', name: c.name || c.id,
      aud: AUD_OF[c.aud] || ['customers'], kind: c.kind === 'meta' ? 'Meta' : 'QR', status: c.status === 'connected' ? 'connected' : 'disconnected', icon: 'whatsapp', cap: Number(c.cap) || 0,
      uses: ['alerts', 'auto', 'none'].includes(c.uses) ? c.uses : 'both' }));
    const page = (id, plat, name, kind, icon) => { const c = C[id]; if (!c) return; const st = c.status === 'connected' ? 'connected' : 'disconnected';
      out.push({ id, plat, name, aud: ['customers'], kind, status: st, icon, cap: 0, uses: 'both' });
      out.push({ id: plat === 'facebook' ? 'fb_comments' : 'ig_comments', plat, name: plat === 'facebook' ? 'تعليقات فيسبوك' : 'تعليقات إنستجرام', aud: ['customers'], kind, status: st, icon, cap: 0, uses: 'both', comments: true }); };
    page('messenger', 'facebook', 'ماسنجر', 'صفحة فيسبوك', 'facebook');
    page('instagram', 'instagram', 'رسايل إنستجرام', 'حساب الصفحة', 'instagram');
    CHANNELS = out;
    const linked = (plat) => out.some((c) => c.plat === plat && (plat === 'whatsapp' || c.status === 'connected'));
    PLATS.forEach((p) => { p.linked = p.id === 'tiktok' ? !!(C.tiktok && C.tiktok.status === 'connected') : linked(p.id); });
    return out;
  }
  const chOf = (id) => CHANNELS.find((c) => c.id === id) || { id, plat: 'whatsapp', name: id, aud: [], icon: 'msg', status: 'connected', uses: 'both' };
  // a number's job (0283 — cs_channels.uses): «تنبيهات بس» never answers, nor one of the campaigns alone ('none' — 0285), so its switch
  // here shows locked with that reason
  const jobLock = (c) => (/^wa[1-9][0-9]?$/.test(c.id) ? { alerts: 'للتنبيهات بس', none: 'للحملات بس' }[c.uses] || '' : '');
  const chansFor = (to) => CHANNELS.filter((c) => c.aud.includes(to)).map((c) => c.id);
  // the platforms' marks the kit has not — in its stroke style (24 × 24); PLATS name them `mark` (pIcon: the page's path, else the kit's)
  const PI = {
    x: 'M4 4h4.5L20 20h-4.5zM20 4l-6.6 7.3M4 20l6.6-7.3',
    telegram: 'M21.5 3.5L2.5 11l6.4 2.4 2.4 6.6 3.4-4.4 4.8 3.4zM8.9 13.4l9.1-6.6',
    threads: 'M16.6 11.2c-.5-2.6-2.3-4.1-4.8-4.1-3.1 0-5.1 2.3-5.1 5.1 0 2.9 2 5 5.2 5 2.7 0 4.4-1.5 4.4-3.6 0-1.9-1.4-3-3.4-3-2.1 0-3.2 1-3.2 2.3s1 2 2.3 2c2.5 0 3.3-2.3 3.1-5.4M20.5 12A8.5 8.5 0 1112 3.5c4 0 6.9 2.3 8 5.6',
    youtube: 'M3 8.5A3.5 3.5 0 016.5 5h11A3.5 3.5 0 0121 8.5v7a3.5 3.5 0 01-3.5 3.5h-11A3.5 3.5 0 013 15.5zM10 9.3v5.4l4.6-2.7z',
    linkedin: 'M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-4 0v7h-4v-7a6 6 0 016-6zM2 9h4v12H2zM4 2a2 2 0 110 4 2 2 0 010-4z',
    snapchat: 'M12 3c-2.9 0-5 2.2-5 5.1v2.2l-1.7.5.5 1.5 1.6.3c-.5 1.6-1.7 2.9-3.4 3.5l.3 1.2 1.9.4.4 1.4 2-.1c1 .5 2 1.5 3.4 1.5s2.4-1 3.4-1.5l2 .1.4-1.4 1.9-.4.3-1.2c-1.7-.6-2.9-1.9-3.4-3.5l1.6-.3.5-1.5-1.7-.5V8.1C17 5.2 14.9 3 12 3z',
  };
  const pIcon = (name, cls = 'sm') => { if (!PI[name]) return Icon(name, cls || undefined); const ns = 'http://www.w3.org/2000/svg'; const s = document.createElementNS(ns, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(ns, 'path'); p.setAttribute('d', PI[name]); s.append(p); return s; };
  // the platforms not linked yet, greyed: a press says where they are linked — the day they are, they show above with their channels
  const platSoon = () => { const soon = PLATS.filter((p) => !p.linked); if (!soon.length) return null;
    return h('div', { class: 'ar-soon', 'data-ar-soon': '' }, h('div', { class: 'ar-soon-h' }, h('b', null, 'هتظهر هنا أول ما تتربط'), h('span', { class: 't-small help' }, 'الأدمن بيربطها من «الإعدادات › الربط بالمنصات» — وبعدها تتختار هنا زي اللي فوق')),
      h('div', { class: 'ar-soon-g' }, soon.map((p) => h('button', { type: 'button', class: 'ar-soon-p', 'data-ar-soon-p': p.id, 'aria-label': p.name + ' — مش مربوطة لسه',
        onClick: () => K.toast(p.name + ' مش مربوطة لسه — أول ما الأدمن يربطها من «الإعدادات › الربط بالمنصات» هتظهر هنا وتتختار') }, pIcon(p.mark, ''), h('span', null, p.name), Icon('lock', 'sm'))))); };
  const ROLES = ['الإدارة', 'العمليات والشحن', 'خدمة العملاء', 'متابعة المبتكرين', 'الحسابات', 'التصميم', 'الإعلانات', 'البرمجة', 'المحتوى', 'الموارد البشرية'];
  const LEVELS = [['all', 'الكل', 'أي حد في الدور'], ['manager', 'المدير', 'مدير الدور بس'], ['employee', 'الموظف', 'الموظفين بس']];
  const levelName = (k) => (LEVELS.find((x) => x[0] === k) || LEVELS[0])[1];
  const TK_KINDS = ['مشكلة عميل', 'مشكلة مبتكر', 'طلب خاص'];
  // the live roles by id (0003 / 0081 / 0128 / 0131 — the same map as tools/autoreply-proto/export.mjs, a test compares them): the page
  // works with the names it was written with, the server keeps the ids (a role's shown name changes from the settings); «@self» = the
  // asker's own role
  const ROLE_ID = { 'الإدارة': 'admin', 'العمليات والشحن': 'ops', 'خدمة العملاء': 'cs', 'متابعة المبتكرين': 'vendors_followup', 'الحسابات': 'accounts',
    'التصميم': 'designer', 'الإعلانات': 'media_buyer', 'البرمجة': 'developer', 'المحتوى': 'content', 'الموارد البشرية': 'hr' };
  const ID_ROLE = Object.fromEntries(Object.entries(ROLE_ID).map(([n, id]) => [id, n]));
  const rid = (n) => (!n || n === '@self' ? n || '' : ROLE_ID[n] || n);
  const rname = (id) => (!id || id === '@self' ? id || '' : ID_ROLE[id] || id);
  // the assistants on the team's number by id (ai_agents — 0120 / 0131; the same map as export.mjs)
  const AGENT_ID = { 'المدير العام': 'manager', 'التشغيل الذكي': 'stock', 'خدمة العملاء الذكية': 'cs', 'خدمة المبتكرين الذكية': 'makers', 'المحاسب الذكي': 'accountant',
    'الموارد البشرية الذكية': 'hr', 'المبرمج الذكي': 'dev', 'الميديا باير': 'buyer', 'الديزاينر': 'designer', 'المحتوى الذكي': 'content' };

  // ------------------------------------------------------------------ the system's own catalogues (sample) — nothing of the auto-reply's own
  // «استفسار ذكي»: العنصر › نوع البيانات — the elements of the reports and the alerts (IBNotifCatalog / IBAgentReady.READERS) in their
  // words; a customer's and a maker's only the ones about themselves
  const ASK = {
    customers: [
      { id: 'products', n: 'المنتجات', d: [['details', 'التفاصيل'], ['stock', 'الكمية المتوفرة']] },
      { id: 'orders', n: 'الأوردرات الرئيسية', d: [['status', 'حالة الأوردر'], ['confirm', 'حالة التأكيد'], ['shipping', 'الشحن'], ['ship', 'حالة الشحن'], ['value', 'القيم'], ['pay', 'طريقة الدفع']] },
      { id: 'subs', n: 'الأوردرات الفرعية', d: [['status', 'حالة الأوردر الفرعي'], ['delay', 'حالة التأخير']] },
      { id: 'tickets', n: 'طلباتي', d: [['status', 'حالة الطلب']] },
    ],
    makers: [
      { id: 'subs', n: 'الأوردرات الفرعية', d: [['status', 'حالة الأوردر الفرعي'], ['delay', 'حالة التأخير'], ['shipping', 'الشحن']] },
      { id: 'accounts', n: 'الحسابات', d: [['balance', 'الرصيد'], ['withdraw', 'طلب السحب'], ['transfer', 'ميعاد التحويل'], ['moves', 'حركات حسابي']] },
      { id: 'products', n: 'المنتجات', d: [['details', 'التفاصيل'], ['stock', 'الكمية المتوفرة']] },
      { id: 'inventory', n: 'المخزن', d: [['lost', 'المفقودات']] },
      { id: 'tickets', n: 'طلباتي', d: [['status', 'حالة الطلب']] },
    ],
    team: [
      { id: 'daily', n: 'التقارير اليومية', d: [['summary', 'ملخص']] },
      { id: 'orders', n: 'الأوردرات الرئيسية', d: [['status', 'حالة الأوردر'], ['confirm', 'حالة التأكيد'], ['delay', 'حالة التأخير'], ['value', 'القيم'], ['shipping', 'الشحن'], ['ship', 'حالة الشحن'], ['update', 'تحديث']] },
      { id: 'subs', n: 'الأوردرات الفرعية', d: [['status', 'حالة الأوردر الفرعي'], ['delay', 'حالة التأخير'], ['update', 'تحديث']] },
      { id: 'products', n: 'المنتجات', d: [['details', 'التفاصيل'], ['update', 'تحديث'], ['stock', 'الكمية المتوفرة']] },
      { id: 'makers', n: 'المبتكرين', d: [['making', 'حالة التصنيع'], ['subs', 'الأوردرات الفرعية'], ['accounts', 'حسابات المبتكر'], ['update', 'تحديث'], ['label', 'حالة المتابعة']] },
      { id: 'accounts', n: 'الحسابات', d: [['sales', 'مبيعات'], ['expenses', 'مصاريف'], ['payroll', 'مرتبات'], ['subs', 'اشتراكات'], ['ads', 'إعلانات'], ['makers', 'حسابات المبتكرين'], ['actual', 'الحساب الفعلي'], ['summary', 'الحركة المالية']] },
      { id: 'custody', n: 'عهدة التشغيل', d: [['balance', 'الرصيد']] },
      { id: 'inventory', n: 'المخزن', d: [['gather', 'التجميع'], ['lost', 'المفقودات']] },
      { id: 'customers', n: 'العملاء', d: [['all', 'كل العملاء'], ['rating', 'تقييم العميل'], ['chans', 'القنوات'], ['stages', 'حالة العميل'], ['total', 'إجمالي الشراء'], ['orders', 'عدد الأوردرات'], ['stars', 'التقييم التلقائي'], ['team', 'تقييم الفريق'], ['last_order', 'آخر أوردر'], ['last_active', 'آخر نشاط'], ['pay', 'طريقة الدفع'], ['confirm', 'حالة التأكيد']] },
      { id: 'messages', n: 'الرسايل', d: [['customers', 'رسايل العملاء'], ['vendors', 'رسايل المبتكرين'], ['comments', 'السوشيال ميديا']] },
      { id: 'tickets', n: 'طلبات الفريق', d: [['kind', 'النوع'], ['update', 'تحديث']] },
      { id: 'team', n: 'أعضاء الفريق', d: [['state', 'حالة'], ['update', 'تحديث']] },
      { id: 'mine', n: 'إشعاراتي', d: [['personal', 'إشعارات شخصية']] },
      { id: 'ai', n: 'الذكاء الاصطناعي', d: [['info', 'معلومات'], ['update', 'تحديث']] },
      { id: 'system', n: 'السيستم', d: [['links', 'الربط بالمنصات']] },
    ],
  };
  const askEl = (to, id) => (ASK[to] || []).find((e) => e.id === id) || null;
  const askDName = (to, el, d) => { const e = askEl(to, el); const x = e && e.d.find((y) => y[0] === d); return x ? x[1] : ''; };
  // «الوضع» (Safwat 5 Dec — «العنصر يتقسم زي السيستم … ويختار اكتر من وضع او يختار الكل … والعادي مختارين كل الأوضاع، إلا سعر المنتج:
  // سعر البيع او سعر المبتكر على حسب لو الاستفسار من العميل او المبتكر او عضو في الفريق»): a data type's modes are the system's own
  // states where its catalogue has the type (IBNotifCatalog.statesOf with the system's lists — order · confirm · product statuses, the
  // follow-up labels, the customer rating), else its own. None picked = all of them («كل الأوضاع» — a status the system adds later is in).
  // `filter` = it answers only while the thing is in one of them, else the conversation goes to the team; `show` = what the answer says
  const AV = [['in', 'متاح'], ['low', 'قرب يخلص'], ['out', 'نفد']];
  // «التفاصيل» (Safwat 5 Dec — «نضيف لعنصر المنتج في نوع البيانات "التفاصيل" و في الوضع السعر والمقاس والألوان والخامة والوزن والستايل»):
  // in the auto-reply the mode is the detail the answer is about, filled from the system's data — no range and no values under it («في
  // الرد الذكي مش محتاجين رينج السعر او الوزن او الاستايلات تبان … كل معلومة تكون مبنية على أساس»); the ranges and the site's values
  // are the reports' own (the system's «تفاصيل التقرير»)
  const DET = [['price', 'السعر'], ['size', 'المقاس'], ['colors', 'الألوان'], ['material', 'الخامة'], ['weight', 'الوزن'], ['style', 'الستايل']];
  const detName = (k) => (DET.find((x) => x[0] === k) || [k, k])[1];
  const MONEY3 = [['total', 'الإجمالي'], ['deposit', 'العربون'], ['rest', 'الباقي']];
  // v35: a request's state — a customer's / a maker's own request in «طلبات الفريق»
  const TK_ST = [['open', 'مفتوح'], ['in_progress', 'جاري العمل'], ['waiting', 'في انتظار الرد'], ['resolved', 'تم الحل']];
  const MODES = {
    'customers.products.stock': { list: AV, kind: 'filter' },
    'customers.products.details': { list: DET, kind: 'show', det: true },
    'makers.products.details': { list: DET, kind: 'show', det: true },
    'team.products.details': { list: DET, kind: 'show', det: true, note: 'وسعر المبتكر بيظهر للعضو اللي عنده صلاحية العمولة بس' },
    'customers.orders.status': { cat: ['orders', 'status'], kind: 'filter' },
    'customers.orders.confirm': { cat: ['orders', 'confirm'], kind: 'filter' },
    'customers.orders.shipping': { list: [['date', 'ميعاد الشحن'], ['company', 'شركة الشحن'], ['track', 'رقم التتبع']], kind: 'show' },
    // «حالة الشحن» (Safwat 13 Dec — the shipping plan's decision 21): his order's shipment
    'customers.orders.ship': { list: [['stage', 'المرحلة'], ['company', 'شركة الشحن'], ['track', 'رقم التتبع'], ['link', 'لينك التتبع']], kind: 'show' },
    'customers.orders.value': { list: MONEY3, kind: 'show' },
    'customers.orders.pay': { cat: ['customers', 'pay'], kind: 'show' },
    'customers.subs.status': { cat: ['subs', 'status'], kind: 'filter' },
    'customers.subs.delay': { cat: ['subs', 'delay'], kind: 'filter' },
    'makers.subs.status': { cat: ['subs', 'status'], kind: 'filter' },
    'makers.subs.delay': { cat: ['subs', 'delay'], kind: 'filter' },
    'makers.subs.shipping': { list: [['pickup', 'ميعاد البيك أب'], ['waybill', 'البوليصة']], kind: 'show' },
    'makers.accounts.balance': { list: [['net', 'الصافي بعد الخصومات'], ['dokan', 'رصيد Dokan']], kind: 'show' },
    'makers.accounts.withdraw': { list: [['new', 'طلب جديد'], ['paid', 'تم الدفع'], ['rejected', 'تم الرفض']], kind: 'filter' },
    'makers.accounts.transfer': { list: [['next', 'ميعاد التحويل الجاي'], ['last', 'آخر تحويل']], kind: 'show' },
    'makers.products.stock': { list: AV, kind: 'filter' },
    'team.daily.summary': { cat: ['daily', 'summary'], kind: 'show' },
    'team.orders.status': { cat: ['orders', 'status'], kind: 'filter' },
    'team.orders.confirm': { cat: ['orders', 'confirm'], kind: 'filter' },
    'team.orders.delay': { cat: ['orders', 'delay'], kind: 'filter' },
    'team.orders.value': { list: MONEY3, kind: 'show' },
    'team.orders.shipping': { cat: ['orders', 'shipping'], kind: 'filter' },
    'team.orders.ship': { cat: ['orders', 'ship'], kind: 'filter' },
    'team.subs.status': { cat: ['subs', 'status'], kind: 'filter' },
    'team.subs.delay': { cat: ['subs', 'delay'], kind: 'filter' },
    // Safwat 5 Dec — the system's own «المنتجات» (0218): «تحديث» with «مرتجع يحتاج فحص» in it, «الكمية المتوفرة» (was «حالة المنتج»)
    'team.products.update': { cat: ['products', 'update'], kind: 'filter' },
    'team.products.stock': { cat: ['products', 'stock'], kind: 'filter' },
    'team.makers.making': { cat: ['makers', 'making'], kind: 'filter' },
    'team.makers.accounts': { cat: ['makers', 'accounts'], kind: 'filter' },
    'team.makers.label': { cat: ['makers', 'label'], kind: 'filter' },
    'team.accounts.sales': { cat: ['accounts', 'sales'], kind: 'show' },
    'team.accounts.expenses': { cat: ['accounts', 'expenses'], kind: 'show' },
    'team.accounts.makers': { cat: ['accounts', 'makers'], kind: 'show' },
    'team.accounts.actual': { cat: ['accounts', 'real'], kind: 'show' },
    'team.inventory.gather': { cat: ['inventory', 'consolidation'], kind: 'filter' },
    'team.inventory.lost': { cat: ['inventory', 'lost'], kind: 'filter' },
    'team.customers.rating': { cat: ['customers', 'moods'], kind: 'filter' },
    'team.tickets.kind': { cat: ['tickets', 'kind'], kind: 'filter' },
    'team.team.state': { cat: ['team', 'status'], kind: 'filter' },
    // v35 — every element › data type of the system's catalogue (IBNotifCatalog), each on its own states
    'customers.tickets.status': { list: TK_ST, kind: 'show' },
    'makers.tickets.status': { list: TK_ST, kind: 'show' },
    'makers.accounts.moves': { list: [['deposit', 'عربون'], ['transport', 'مواصلات'], ['other', 'أخرى']], kind: 'filter' },
    'makers.inventory.lost': { cat: ['inventory', 'lost'], kind: 'filter' },
    'team.orders.update': { cat: ['orders', 'update'], kind: 'filter' },
    'team.subs.update': { cat: ['subs', 'update'], kind: 'filter' },
    'team.makers.subs': { cat: ['makers', 'subs'], kind: 'filter' },
    'team.makers.update': { cat: ['makers', 'update'], kind: 'filter' },
    'team.accounts.payroll': { cat: ['accounts', 'payroll'], kind: 'show' },
    'team.accounts.subs': { cat: ['accounts', 'subs'], kind: 'show' },
    'team.accounts.ads': { cat: ['accounts', 'ads'], kind: 'show' },
    'team.accounts.summary': { cat: ['accounts', 'summary'], kind: 'show' },
    'team.custody.balance': { cat: ['custody', 'balance'], kind: 'show' },
    'team.customers.all': { cat: ['customers', 'list'], kind: 'show' },
    'team.customers.chans': { cat: ['customers', 'chans'], kind: 'filter' },
    'team.customers.stages': { cat: ['customers', 'stages'], kind: 'filter' },
    'team.customers.total': { cat: ['customers', 'total'], kind: 'show' },
    'team.customers.orders': { cat: ['customers', 'orders'], kind: 'show' },
    'team.customers.stars': { cat: ['customers', 'stars'], kind: 'filter' },
    'team.customers.team': { cat: ['customers', 'team'], kind: 'filter' },
    'team.customers.last_order': { cat: ['customers', 'last_order'], kind: 'show' },
    'team.customers.last_active': { cat: ['customers', 'last_active'], kind: 'show' },
    'team.customers.pay': { cat: ['customers', 'pay'], kind: 'filter' },
    'team.customers.confirm': { cat: ['customers', 'confirm'], kind: 'filter' },
    'team.tickets.update': { cat: ['tickets', 'update'], kind: 'filter' },
    'team.team.update': { cat: ['team', 'update'], kind: 'filter' },
    'team.mine.personal': { cat: ['mine', 'personal'], kind: 'filter' },
    'team.messages.customers': { cat: ['messages', 'customers'], kind: 'filter' },
    'team.messages.vendors': { cat: ['messages', 'vendors'], kind: 'filter' },
    'team.messages.comments': { cat: ['messages', 'comments'], kind: 'filter' },
    'team.ai.info': { cat: ['ai', 'info'], kind: 'filter' },
    'team.ai.update': { cat: ['ai', 'update'], kind: 'filter' },
    'team.system.links': { cat: ['system', 'links'], kind: 'filter' },
  };
  // a product's other attributes (المقاس · الألوان · الخامة · الوزن · الستايل) by the product's stock; anything else one mode
  const modeSpec = (to, el, d) => MODES[to + '.' + el + '.' + d] || (el === 'products' ? { list: AV, kind: 'filter' } : { list: [['all', 'الكل']], kind: 'show' });
  const sysLists = () => { try { return window.IBSettings && window.IBSettings.notifLists ? window.IBSettings.notifLists() : {}; } catch (e) { return {}; } };
  const modeOpts = (to, el, d) => { const sp = modeSpec(to, el, d); if (!sp.cat) return sp.list;
    const NC = window.IBNotifCatalog; const st = NC && NC.statesOf ? NC.statesOf(sp.cat[0], sp.cat[1], sysLists()) : [];
    return st.filter((x) => x.id !== 'any').map((x) => [String(x.id), String(x.label)]); };
  const defModes = (to, el, d) => (modeSpec(to, el, d).def || []).slice();
  const modesOf = (it) => (it && Array.isArray(it.modes) ? it.modes : []);
  // a details item's picked modes in the catalogue's order (none picked = all six)
  const modesOfDet = (it) => { const m = modesOf(it); return DET.map((x) => x[0]).filter((k) => !m.length || m.includes(k)); };
  const modesText = (it) => { if (!it || it.kind !== 'ask' || it.gen) return ''; const m = modesOf(it); if (!m.length) return 'كل الأوضاع';
    const o = modeOpts(it.to, it.el, it.d); return m.map((id) => (o.find((x) => x[0] === id) || [id, id])[1]).join('، '); };
  // a team's inquiry is answered by the element's assistant (the system's «ده مش اختصاصي»)
  const ASK_OWNER = { daily: 'المدير العام', orders: 'التشغيل الذكي', subs: 'التشغيل الذكي', products: 'التشغيل الذكي', makers: 'خدمة المبتكرين الذكية', accounts: 'المحاسب الذكي', inventory: 'التشغيل الذكي', customers: 'خدمة العملاء الذكية', tickets: 'المدير العام', team: 'الموارد البشرية الذكية', custody: 'المحاسب الذكي', messages: 'خدمة العملاء الذكية', mine: 'الموارد البشرية الذكية', ai: 'المدير العام', system: 'المبرمج الذكي' };
  // «طلب ذكي»: نوع الطلب × العنصر — «إجراءات ذكية › إضافة طلب ذكي» itself (IBRequestAsk.ELEMENTS) with each element's assistant
  // (IBAgentScope.OWNERS); a customer and a maker ask for theirs only, and it ends as a team request
  const VERBS = [['add', 'إضافة'], ['edit', 'تعديل'], ['delete', 'حذف']];
  // v19 (Safwat 5 Dec): the customers' requests are type first — نوع الطلب, then the element it is on (in his order); «إلغاء» instead
  // of «حذف», «استرجاع» a type of its own, and the customer's own types kept as types with their elements (تعديل بياناتي = رقم التليفون ·
  // العنوان · طريقة الدفع — his example; تبديل · منتج تالف · مشكلة on the same three as تعديل / إلغاء)
  const CUST_TYPES = [['add', 'إضافة', ['sub', 'order']], ['edit', 'تعديل', ['product', 'order', 'sub']], ['cancel', 'إلغاء', ['product', 'order', 'sub']], ['return', 'استرجاع', ['order', 'sub', 'product']],
    ['exchange', 'تبديل', ['product', 'order', 'sub']], ['damaged', 'منتج تالف', ['product', 'order', 'sub']], ['problem', 'مشكلة', ['order', 'sub', 'product']], ['profile', 'تعديل بياناتي', ['phone', 'address', 'pay']]];
  const CUST_EL = { order: 'أوردر رئيسي', sub: 'أوردر فرعي', product: 'منتج محدد', phone: 'رقم التليفون', address: 'العنوان', pay: 'طريقة الدفع' };
  const custType = (d) => CUST_TYPES.find((x) => x[0] === d) || null;
  // the team the request opens for, and who approves it (Safwat 5 Dec: إضافة / تعديل / إلغاء «خدمة العملاء» — «مظبوط»; الاسترجاع «العمليات
  // والشحن» و«خدمة العملاء»; تبديل / منتج تالف stay with «العمليات والشحن» and مشكلة with «خدمة العملاء» as they were)
  const CUST_TEAM = { add: 'خدمة العملاء', edit: 'خدمة العملاء', cancel: 'خدمة العملاء', profile: 'خدمة العملاء', problem: 'خدمة العملاء', return: 'العمليات والشحن', exchange: 'العمليات والشحن', damaged: 'العمليات والشحن' };
  const CUST_APPR = { add: ['خدمة العملاء'], edit: ['خدمة العملاء'], cancel: ['خدمة العملاء'], profile: ['خدمة العملاء'], problem: ['خدمة العملاء'], return: ['العمليات والشحن', 'خدمة العملاء'], exchange: ['العمليات والشحن'], damaged: ['العمليات والشحن'] };
  const verbName = (v, to) => (to === 'customers' ? (custType(v) || [])[1] : (VERBS.find((x) => x[0] === v) || [])[1]) || '';
  const REQ_EL = [['product', 'منتج'], ['maker', 'مبتكر'], ['money', 'رقم مالي'], ['category', 'قسم'], ['member', 'موظف'], ['order', 'أوردر رئيسي'], ['sub', 'أوردر فرعي'], ['design', 'تصميم'], ['customer', 'عميل'], ['hr', 'طلب موارد بشرية'], ['lot', 'قطعة في المخزن'], ['brand', 'براند'],
    ['integration', 'ربط منصة'], ['role', 'دور وصلاحيات'], ['alert', 'تنبيه'], ['list', 'قايمة وحالة'], ['ai', 'إعدادات الذكاء الاصطناعي'], ['quick', 'إجراء سريع'], ['setting', 'إعداد'],
    ['return', 'مرتجع'], ['exchange', 'تبديل'], ['damaged', 'منتج تالف'], ['problem', 'مشكلة'], ['withdraw', 'طلب سحب']];
  // Safwat 5 Dec: a customer's own requests after the delivery, and a maker's withdrawal — one verb each (opened, never «تعديل» / «حذف»)
  const REQ_SOLO = { return: 'طلب مرتجع', exchange: 'طلب تبديل', damaged: 'بلاغ منتج تالف', problem: 'بلاغ مشكلة', withdraw: 'طلب سحب' };
  const AUD_NAME = { team: { 'add.integration': 'ربط منصة', 'edit.integration': 'تعديل ربط منصة', 'delete.integration': 'إلغاء ربط منصة', 'add.role': 'إضافة دور', 'edit.role': 'تعديل صلاحيات دور', 'delete.role': 'حذف دور',
    'add.alert': 'إضافة تنبيه', 'edit.alert': 'تعديل تنبيه', 'delete.alert': 'حذف تنبيه', 'add.list': 'إضافة في قايمة', 'edit.list': 'تعديل قايمة أو حالة', 'delete.list': 'حذف من قايمة',
    'add.ai': 'إضافة قاعدة أو سكيل', 'edit.ai': 'تعديل إعدادات مساعد', 'delete.ai': 'حذف قاعدة أو سكيل', 'add.quick': 'إضافة إجراء سريع', 'edit.quick': 'تعديل إجراء سريع', 'delete.quick': 'حذف إجراء سريع' }, makers: { 'add.product': 'إضافة منتجات جديدة', 'edit.product': 'تعديل منتج', 'delete.product': 'حذف منتج', 'edit.sub': 'بوليصة أو بيك أب', 'edit.maker': 'تعديل بياناتي' } };
  const REQ_OF = { team: REQ_EL.map((x) => x[0]).filter((x) => !REQ_SOLO[x]), customers: ['order', 'sub', 'product', 'phone', 'address', 'pay'], makers: ['withdraw', 'product', 'sub', 'maker', 'problem'] };
  const reqElName = (id, to) => (to === 'customers' ? CUST_EL[id] : (REQ_EL.find((x) => x[0] === id) || [])[1]) || '';
  const verbsOf = (el, to) => (REQ_SOLO[el] ? ['add'] : (to === 'customers' && el === 'customer') || (to === 'makers' && (el === 'sub' || el === 'maker')) ? ['edit'] : VERBS.map((x) => x[0]));
  // a customer's request in words: «إلغاء أوردر رئيسي» · «منتج تالف — أوردر فرعي» · «تعديل بياناتي — العنوان»
  const custReqName = (d, el) => { const t = (custType(d) || [])[1] || ''; const e = CUST_EL[el] || ''; return ['damaged', 'problem', 'profile'].includes(d) ? t + ' — ' + e : t + ' ' + e; };
  const reqName = (verb, el, to) => (to === 'customers' ? custReqName(verb, el) : REQ_SOLO[el] || (AUD_NAME[to] || {})[verb + '.' + el] || verbName(verb, to) + ' ' + reqElName(el, to));
  // the type picks the elements for a customer; for the team and the makers the element picks the verbs (as before)
  const typesOf = (el, to) => (to === 'customers' ? CUST_TYPES.map((x) => x[0]) : verbsOf(el, to));
  const elsOf = (d, to) => (to === 'customers' ? (custType(d) || CUST_TYPES[0])[2] : REQ_OF[to] || []);
  const reqOk = (to, d, el) => (to === 'customers' ? !!custType(d) && elsOf(d, to).includes(el) : (REQ_OF[to] || []).includes(el) && verbsOf(el, to).includes(d));
  const reqTeam = (to, d, el) => (to === 'customers' ? CUST_TEAM[d] || 'خدمة العملاء' : (to === 'makers' && el === 'problem' ? 'متابعة المبتكرين' : REQ_TEAM[el]) || 'خدمة العملاء');
  // v20 (Safwat 5 Dec — «في كل قسم عملنا طلب عام و استفسار عام و لو المساعد مفهمش المستخدم يقدر يختار منهم … الموظف قال عايز اضيف و
  // سكت المساعد يالو عايز تضيف ايه و يديلو لتة يختار منها»): every tab has one general request and one general inquiry (`gen`, el / d
  // = GEN). The request reads the type from the message's word (else asks it), then lists the elements this sender may ask for — from
  // the requests that are on, a member's own role's only; the inquiry asks the element, its data type and its mode (the inquiries stay
  // العنصر › نوع البيانات › الوضع — Safwat: «مش هنغير فيها حاجة»)
  const GEN = '*';
  const isGen = (it) => !!(it && it.gen);
  const TYPE_W = { add: ['اضيف', 'ضيف', 'اضافه', 'زود', 'add'], edit: ['اعدل', 'عدل', 'تعديل', 'اغير', 'edit', 'change'], delete: ['امسح', 'مسح', 'احذف', 'حذف', 'شيل', 'delete', 'remove'],
    cancel: ['الغي', 'الغاء', 'cancel'], return: ['ارجع', 'رجع', 'استرجاع', 'مرتجع', 'return', 'refund'], exchange: ['ابدل', 'بدل', 'تبديل', 'استبدال', 'exchange', 'swap'],
    damaged: ['تالف', 'مكسور', 'باظ', 'بايظ', 'معيوب', 'damaged', 'broken'], problem: ['مشكله', 'شكوي', 'problem', 'complaint'], profile: ['بياناتي', 'رقمي', 'عنواني', 'my info', 'my number', 'my address'] };
  const TYPE_ORDER = { customers: ['profile', 'cancel', 'return', 'exchange', 'damaged', 'problem', 'edit', 'add'], team: ['delete', 'edit', 'add'], makers: ['delete', 'edit', 'add'] };
  const typeIn = (to, t) => { const words = ' ' + norm(t).replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' ';
    return (TYPE_ORDER[to] || []).find((d) => (TYPE_W[d] || []).some((w) => { const n = norm(w); return words.includes(' ' + n + ' ') || (n.length >= 4 && words.includes(n)); })) || null; };
  const VERB_ASK = { add: ['عايز تضيف إيه؟', 'What would you like to add?'], edit: ['عايز تعدّل إيه؟', 'What would you like to edit?'], delete: ['عايز تمسح إيه؟', 'What would you like to delete?'],
    cancel: ['عايز تلغي إيه؟', 'What would you like to cancel?'], return: ['عايز ترجّع إيه؟', 'What would you like to return?'], exchange: ['عايز تبدّل إيه؟', 'What would you like to exchange?'],
    damaged: ['التلف في إيه؟', 'Where is the damage?'], problem: ['المشكلة في إيه؟', 'What is the problem with?'], profile: ['عايز تعدّل أنهي بيانات؟', 'Which details would you like to change?'] };
  const VERB_NONE = { add: 'تتضاف', edit: 'تتعدّل', delete: 'تتمسح', cancel: 'تتلغي', return: 'ترجع', exchange: 'تتبدّل', damaged: 'نبلّغ عنها', problem: 'نبلّغ عنها', profile: 'تتعدّل في بياناتك' };
  const GEN_KW = { ask: [['عندي سؤال', 'عايز أسأل', 'سؤال', 'استفسار', 'عايز أعرف'], ['question', 'i have a question', 'ask']], req: [['عندي طلب', 'عايز أطلب حاجة', 'عايز أضيف', 'عايز أعدّل', 'تعديل'], ['request', 'i want to add', 'i want to change']] };
  const genItem = (to, kind) => RL.find((x) => x.to === to && x.kind === kind && x.gen && x.on) || null;
  const genOn = (to, kind, d, el) => RL.some((x) => x.to === to && x.kind === kind && !x.gen && x.on && x.d === d && x.el === el);
  const genReqEls = (to, d, role) => (to === 'customers' ? elsOf(d, to) : REQ_OF[to] || []).filter((el) => genOn(to, 'req', d, el) && (to !== 'team' || !role || roleDoes(role, el)));
  const genReqTypes = (to, role) => (to === 'customers' ? CUST_TYPES : VERBS).map((x) => x[0]).filter((d) => genReqEls(to, d, role).length);
  const genAskDs = (to, el, role) => (to !== 'team' || !role || roleSees(role, el) ? (askEl(to, el) || { d: [] }).d.map((x) => x[0]).filter((d) => genOn(to, 'ask', d, el) && (to !== 'team' || !role || dSees(role, el, d))) : []);
  const genAskEls = (to, role) => (ASK[to] || []).filter((e) => genAskDs(to, e.id, role).length);
  // an element in a choice — the maker's own details are «بياناتي»
  const genElName = (el, to) => (to === 'makers' && el === 'maker' ? 'بياناتي' : reqElName(el, to));
  const genPreview = (it, role) => (it.to === 'customers' ? AM.general(RL, it.kind) : it.kind === 'req' ? genReqTypes(it.to, role).map((d) => ({ label: verbName(d, it.to), to: 'gt#' + d })) : genAskEls(it.to, role).map((e) => ({ label: e.n, to: 'ga#' + e.id })));
  const genFlowText = (it) => (it.to === 'customers'
    ? 'بيرد برسالته واختيارات جاهزة تحتها من اللي شغّال هنا، واختياره بيودّيه للرد أو الطلب على طول — والمحادثة مابتتقفلش، ولو كتب بدل ما يختار بيترد عليه عادي.'
    : it.kind === 'req'
    ? 'بيفهم نوع الطلب من الكلمة (' + (it.to === 'customers' ? '«عايز أرجّع» · «عايز ألغي»' : '«عايز أضيف» · «عايز أعدّل»') + ') ويسأله عن العنصر بالاختيارات — ' + (it.to === 'team' ? 'اللي صلاحيات دوره تسمح بيه بس' : 'من الطلبات الشغّالة هنا') + '؛ ولو الكلمة مفيهاش نوع بيسأله عن النوع الأول.'
    : 'بيسأله بالاختيارات: العنصر ← نوع البيانات ← الوضع — ' + (it.to === 'team' ? 'العناصر اللي دوره يشوفها بس' : 'من الاستفسارات الشغّالة هنا') + '.');
  // Safwat 5 Dec — who waits for an approval (his three messages): in «العملاء» a new order · an order edit · a return · a problem ·
  // a damaged product · an exchange; in «المبتكرين» a withdrawal («الحسابات») and new products («متابعة المبتكرين») — each after the
  // customer's / the maker's «تأكيد», by the team that owns it. Every inquiry and smart reply goes out at once («لحظي») with no
  // approval, each one with his own data only; and in «الفريق» an employee's request goes to his role's manager.
  // v19: every customer request starts «بموافقة» except «تعديل بياناتي — رقم التليفون» (his own number, as «تعديل بياناتي» was); the
  // address and the payment method of an order keep the approval the address change had
  const APPR_REQ = { customers: [].concat(...CUST_TYPES.map(([d, , els]) => els.map((e) => d + '.' + e))).filter((k) => k !== 'profile.phone'), makers: ['add.withdraw', 'add.product', 'edit.maker'] };
  const APPR_LIST = { customers: 'إضافة · تعديل · إلغاء · مشكلة · تعديل العنوان أو طريقة الدفع («خدمة العملاء») · استرجاع («العمليات والشحن» و«خدمة العملاء») · تبديل · منتج تالف («العمليات والشحن»)', makers: 'طلب سحب («الحسابات») · إضافة منتجات جديدة وتعديل بياناتي («متابعة المبتكرين»)' };
  // v17 (Safwat 5 Dec — «انا عايز الرد لحظي ا بموافقة يبقا اخيتاري في كل حتة بس انت اعمل اللي اتفقنا عايهم اختار لحظي»، و«خلي الموافقة
  // و الارسال … وقت الارسال لوحدوا و الموافقة لوحدها في نفس الصفحة»): every reply, inquiry and request picks its send time («لحظي» / «لو
  // محدش رد خلال …») and whether it needs an approval — by which role, at which level (المدير · الموظف · الدور كله). The policy above is
  // only what a new one starts on, and what follows the request / the team picked while he hasn't changed it: the customers' and the
  // makers' requests in APPR_REQ by the team that owns them, a team request by the asker's own role's manager, everything else at once
  const SELF = '@self';
  const LV_APPR = [['manager', 'المدير', 'مدير الدور بس', 'star'], ['employee', 'الموظف', 'الموظفين بس', 'briefcase'], ['all', 'الدور كله', 'أي حد في الدور', 'users']];
  // v19 (Safwat 5 Dec — «خلي الموافقة اقدر اختار اكتر من دور»): the approval goes to one role or more — every one of them gets it, and
  // the first who approves closes it for the rest (as the bell does). A customer's request starts on its type's roles (CUST_APPR)
  const apprRoles = (a) => (Array.isArray(a && a.roles) ? a.roles : a && a.role ? [a.role] : []);
  // v22b: every approval starts on «الإعدادات › الموافقة» (`DEF`): the team's on «الطلبات» / «الاستفسارات والردود», a customer's request
  // on its type's roles, a maker's on the team that owns it — at the level the default says (the manager, Safwat 5 Dec)
  const apprDefault = (it) => {
    if (it.to === 'team') { const t = it.kind === 'req' ? DEF.teamReq : DEF.teamAsk;
      return { on: !isGen(it) && !!t.on && !(it.kind === 'req' && it.how === 'link'), roles: isGen(it) ? [SELF] : t.roles.slice(), level: t.level, after: t.after.slice(), channels: t.channels.slice() }; }
    const d = DEF[it.to] || DEF.customers; const key = it.d + '.' + it.el; const home = it.to === 'makers' ? 'متابعة المبتكرين' : 'خدمة العملاء';
    const roles = isGen(it) || it.kind !== 'req' ? [home] : it.to === 'customers' ? (d.roles[it.d] || CUST_APPR[it.d] || [home]).slice() : (d.roles[key] || [it.team || REQ_TEAM[it.el] || home]).slice();
    return { on: !isGen(it) && it.kind === 'req' && d.keys.includes(key), roles, level: d.level, after: AFTER_DEF.slice(), channels: APPR_CH_DEF.slice() };
  };
  const sameRoles = (a, b) => apprRoles(a).slice().sort().join('|') === apprRoles(b).slice().sort().join('|');
  const apprSame = (a, b) => !!a.on === !!b.on && (!a.on || (sameRoles(a, b) && a.level === b.level && afterArr(a).join('|') === afterArr(b).join('|') && apprChs(a).join('|') === apprChs(b).join('|')));
  const apprOn = (it) => !!(it && it.approval && it.approval.on);
  // who approves, in words: «مدير «خدمة العملاء»» · «موظف من «الحسابات»» · ««خدمة العملاء» (الدور كله)» — the asker's own role «مدير دوره»
  // (v19: more than one role — «مدير «العمليات والشحن» أو «خدمة العملاء»» · «حد من «العمليات والشحن» أو «خدمة العملاء»»)
  const orList = (xs) => (xs.length > 1 ? xs.slice(0, -1).join('، ') + ' أو ' + xs[xs.length - 1] : xs[0] || '');
  const whoText = (it) => { const a = it.approval; const rs = apprRoles(a).map((x) => (x === SELF ? 'دوره' : '«' + x + '»')); const who = orList(rs) || '«…»';
    return a.level === 'manager' ? 'مدير ' + who : a.level === 'employee' ? 'موظف من ' + who : 'حد من ' + who; };
  // the teams a customer / a maker hears about while he waits («طلبك عند فريق «…» و«…» بيراجعوه»)
  const apprTeams = (it) => apprRoles(it.approval).filter((x) => x !== SELF).map((x) => '«' + x + '»').join(' و');
  const isMine = (it) => it.to === 'team' && apprRoles(it.approval).length === 1 && apprRoles(it.approval)[0] === SELF && it.approval.level === 'manager';
  // after the timeout — v20 (Safwat 5 Dec: «في بعد المهلة خلي في امكانية اني اختار اكتر من حدث … إبلاغ مدير الدور ، إبلاغ الإدارة ،
  // تذكير الموظف، ارسال تلقائي و بدل الي موجودين بدول»): one event or more when nobody approved in time — none = the approval keeps
  // waiting in «الموافقات» till someone answers; and «القنوات» (Safwat: «جمب المهلة و بعد المهلة القنوات … الايميل ، الجرس ، الواتساب»):
  // what the approval request, its reminder and its notices reach the team on — one channel or more
  const AFTER_EV = [['remind', 'تذكير الموظف', 'اللي عليه الموافقة بيوصله تذكير إنها لسه مستنياه'], ['mgr', 'إبلاغ مدير الدور', 'مدير الدور بيتبلّغ إن محدش وافق'],
    ['admin', 'إبلاغ الإدارة', '«الإدارة» بتتبلّغ وتقدر توافق أو ترفض من عندها'], ['auto', 'إرسال تلقائي', 'بيتبعت أو بيتنفّذ لوحده كأنه اتوافق عليه']];
  const APPR_CH = [['bell', 'الجرس', 'bell', 'في الجرس جوه السيستم'], ['email', 'الإيميل', 'mail', 'على إيميل العضو'], ['wa', 'الواتساب', 'whatsapp', 'على رقم الفريق']];
  // (an old single choice reads as its event: to a member → a reminder, up to «الإدارة» → «إبلاغ الإدارة», on its own → «إرسال تلقائي»)
  const AFTER_OLD = { human: ['remind'], up: ['admin'], auto: ['auto'], reject: [], drop: [] };
  // v22b (Safwat 5 Dec — «وحاليا خلي الموافقات دايما عند المدير و بعد المهلة ارسال تلقائي و ابلاغ الادارة في كل الطلبات " فريق ، مبتكرين ،
  // عملاء"»): every approval starts at the manager of its role(s), and when nobody approved in time it goes out on its own and «الإدارة»
  // hears — the customers', the makers' and the team's alike (`AFTER_DEF` / `APPR_CH_DEF` for the customers and the makers, the team's in DEF)
  let AFTER_DEF = ['admin', 'auto']; let APPR_CH_DEF = ['bell', 'wa'];
  // … and (Safwat: «خلي دول زي ما هما بس قابلين للتعديل») every default in «الإعدادات › الموافقة» stays as agreed (`DEF0`) and opens to an
  // edit: the send time of a customer's / a maker's new one, which of their requests wait for an approval (and who approves each), the
  // team's requests and its inquiries / replies, and what a member hears outside his role's work
  const DEF0 = {
    time: { mode: 'instant', n: 30, unit: 'm' },
    customers: { keys: APPR_REQ.customers.slice(), roles: clone(CUST_APPR), level: 'manager' },
    makers: { keys: APPR_REQ.makers.slice(), roles: {}, level: 'manager' },
    teamReq: { on: true, roles: [SELF], level: 'manager', channels: ['bell', 'wa'], timeout: 15, after: ['admin', 'auto'] },
    teamAsk: { mode: 'instant', n: 30, unit: 'm', on: false, roles: [SELF], level: 'manager', channels: ['bell', 'wa'], timeout: 15, after: ['admin', 'auto'] },
    scope: { text: 'ده مش من شغل دورك يا {العضو} 🙏', offer: true } };
  const DEF = clone(DEF0);
  // (a default compared by its meaning — the lists and the keys in any order)
  const canonDef = (d) => JSON.stringify(d, (k, v) => (Array.isArray(v) ? v.slice().sort() : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
  const defSame = (key) => canonDef(DEF[key]) === canonDef(DEF0[key]);
  // the send time a new one starts on (a team request's assistant always starts at once), and its approval's timeout
  const timeDefault = (it) => { const t = it.to === 'team' ? (it.kind === 'req' ? DEF0.time : DEF.teamAsk) : DEF.time; return { mode: t.mode, n: t.n, unit: t.unit }; };
  const sameTime = (a, b) => a.mode === b.mode && (a.mode !== 'wait' || (Number(a.n) === Number(b.n) && a.unit === b.unit));
  const timeoutDef = (it) => (it.to === 'team' ? (it.kind === 'req' ? DEF.teamReq : DEF.teamAsk).timeout : Number(ST.timeout) || 15);
  // a default changed: whatever still stood on the old one follows it (an approval / a timeout / a send time the member never touched)
  function defFollow(fn) {
    const onA = new Set(RL.filter((it) => apprSame(it.approval, apprDefault(it))));
    const onO = new Set(RL.filter((it) => Number(it.approval.timeout) === timeoutDef(it)));
    const onT = new Set(RL.filter((it) => sameTime(it.timing, timeDefault(it))));
    fn(); let n = 0;
    RL.forEach((it) => { const was = JSON.stringify([it.approval, it.timing]);
      if (onA.has(it)) Object.assign(it.approval, apprDefault(it));
      if (onO.has(it)) it.approval.timeout = timeoutDef(it);
      if (onT.has(it)) Object.assign(it.timing, timeDefault(it));
      if (JSON.stringify([it.approval, it.timing]) !== was) n += 1; });
    return n;
  }
  const afterArr = (a) => { const v = a && a.after; const xs = Array.isArray(v) ? v : typeof v === 'string' ? AFTER_OLD[v] || [] : []; return AFTER_EV.map((e) => e[0]).filter((k) => xs.includes(k)); };
  const apprChs = (a) => { const v = a && a.channels; return (Array.isArray(v) ? APPR_CH.map((c) => c[0]).filter((k) => v.includes(k)) : APPR_CH_DEF.slice()); };
  const evName = (k) => (AFTER_EV.find((e) => e[0] === k) || [])[1] || '';
  const chName = (k) => (APPR_CH.find((c) => c[0] === k) || [])[1] || '';
  const andList = (xs) => (xs.length > 1 ? xs.slice(0, -1).join('، ') + ' و' + xs[xs.length - 1] : xs[0] || '');
  const chText = (a) => andList(apprChs(a).map(chName)) || '…';
  // «بعد المهلة» in a few words, and in a sentence (under the choice, in the approvals card and the simulator)
  const afterText = (it, evs) => { const ev = evs || afterArr(it && it.approval); return ev.length ? ev.map(evName).join(' · ') : 'تفضل مستنية'; };
  const afterHint = (it, evs) => {
    const a = it && it.approval; const ev = evs || afterArr(a); const req = !it || it.kind === 'req'; const team = !!it && it.to === 'team';
    const on = ' على ' + (a ? chText(a) : andList(APPR_CH_DEF.map(chName)));
    const mgrOf = it ? orList(apprRoles(a).map((x) => (x === SELF ? 'دوره' : '«' + x + '»'))) : 'الدور';
    const parts = [];
    if (ev.includes('remind')) parts.push('اللي عليه الموافقة' + (it ? ' (' + whoText(it) + ')' : '') + ' بيوصله تذكير');
    if (ev.includes('mgr')) parts.push('مدير ' + mgrOf + ' بيتبلّغ');
    if (ev.includes('admin')) parts.push('«الإدارة» بتتبلّغ وتقدر توافق من عندها');
    const lead = parts.length ? parts.join('، و') + on : '';
    const auto = ev.includes('auto') ? (!it ? 'بيتبعت لوحده كأنه اتوافق عليه (الرد بيوصل والطلب بيتنفّذ)' : req ? (team ? 'بيتنفّذ لوحده بصلاحيات دوره كأنه اتوافق عليه' : 'بيتنفّذ لوحده كأنه اتوافق عليه، و' + WHO[it.to] + ' بيوصله «تم»') : 'الرد بيوصل ' + TO_WHO[it.to] + ' لوحده كأنه اتوافق عليه') : '';
    if (!lead && !auto) return 'مفيش حاجة بتحصل — الموافقة بتفضل مستنية في «الموافقات» لحد ما حد يرد';
    if (!auto) return lead + ' — والموافقة بتفضل مستنية لحد ما حد يرد';
    return lead ? lead + ' — و' + auto : auto;
  };
  // v22b — a default in words: as agreed («زي ما هما») till it changes, then built from what it is now
  const LV_WHO = { manager: 'مدير ', employee: 'موظف من ', all: 'حد من ' };
  const whoDef = (a) => (LV_WHO[a.level] || '') + orList(apprRoles(a).map((x) => (x === SELF ? 'دور العضو' : '«' + x + '»')));
  const timeWord = (t) => (t.mode === 'wait' ? 'لو محدش رد خلال ' + t.n + ' ' + (t.unit === 'h' ? 'ساعة' : 'دقيقة') : 'لحظي');
  const MAKER_KEYS = [].concat(...REQ_OF.makers.map((el) => verbsOf(el, 'makers').map((v) => v + '.' + el)));
  const makerRoles = (d, key) => (d.roles[key] || [(key.split('.')[1] === 'problem' ? '' : REQ_TEAM[key.split('.')[1]]) || 'متابعة المبتكرين']).slice();
  // the requests that wait for an approval, by who approves: «إضافة · تعديل («خدمة العملاء») · استرجاع («العمليات والشحن» و«خدمة العملاء»)»
  function reqList(to, d) {
    const groups = []; const put = (label, roles) => { const k = roles.slice().sort().join('|'); let g = groups.find((x) => x.k === k); if (!g) groups.push(g = { k, roles, items: [] }); g.items.push(label); };
    if (to === 'customers') CUST_TYPES.forEach(([t, name, els]) => { const on = els.filter((e) => d.keys.includes(t + '.' + e)); if (on.length) put(on.length === els.length ? name : name + ' (' + on.map((e) => CUST_EL[e]).join(' و') + ')', d.roles[t] || CUST_APPR[t] || ['خدمة العملاء']); });
    else MAKER_KEYS.filter((k) => d.keys.includes(k)).forEach((k) => { const [v, el] = k.split('.'); put(reqName(v, el, 'makers'), makerRoles(d, k)); });
    return groups.length ? groups.map((g) => g.items.join(' · ') + ' (' + g.roles.map((r) => '«' + r + '»').join(' و') + ')').join(' · ') : 'مفيش طلب بيستنى موافقة';
  }
  // [title, line, the line under it] — the agreed words while it is the agreed default (Safwat: «خلي دول زي ما هما»)
  function defText(key) {
    const d = DEF[key]; const same = defSame(key);
    const apprSub = (a) => (a.on ? 'المهلة ' + a.timeout + ' دقيقة · على ' + chText(a) + ' · وبعدها: ' + afterText(null, afterArr(a)) : null);
    if (key === 'time') return ['وقت الإرسال: «' + timeWord(d) + '»', same ? 'كل حاجة جديدة بتبدأ «لحظي» — وأي واحدة تقدر تخلّيها «لو محدش رد خلال …».' : 'كل حاجة جديدة للعملاء والمبتكرين بتبدأ «' + timeWord(d) + '» — وأي واحدة تقدر تغيّره من «الإرسال والموافقة» بتاعها.'];
    if (key === 'customers') return ['العملاء: ' + (same ? APPR_LIST.customers : reqList('customers', d)), same ? 'بتبدأ «بموافقة» الأدوار دي بعد «تأكيد» العميل (وأي واحد تقدر تختارله أكتر من دور) — و«تعديل بياناتي — رقم التليفون» والاستفسارات والردود بتبدأ من غير موافقة.'
      : 'بتبدأ «بموافقة» ' + LV_WHO[d.level] + 'الأدوار دي بعد «تأكيد» العميل — والباقي والاستفسارات والردود بتبدأ من غير موافقة.'];
    if (key === 'makers') return ['المبتكرين: ' + (same ? APPR_LIST.makers : reqList('makers', d)), same ? 'بتبدأ «بموافقة» الفريق المسؤول بعد «تأكيد» المبتكر — والاستفسارات والردود اللي عن معلوماته هو بتبدأ من غير موافقة.'
      : 'بتبدأ «بموافقة» ' + LV_WHO[d.level] + 'الفريق ده بعد «تأكيد» المبتكر — والباقي والاستفسارات والردود بتبدأ من غير موافقة.'];
    if (key === 'teamReq') return ['الطلبات: ' + (d.on ? 'بموافقة ' + whoDef(d) : 'من غير موافقة'),
      same ? 'بعد «تأكيد» العضو: «مدير» الدور بيتنفّذ طلبه على طول، و«موظف» بيروح لمدير دوره على رقم الفريق وفي الجرس ويتنفّذ لما يوافق — في الإضافة والتعديل والحذف. وأي طلب تقدر تغيّر موافقته أو تخلّيه من غير موافقة.'
        : (d.on ? 'بعد «تأكيد» العضو بيستنى موافقة ' + whoDef(d) + ' ويتنفّذ لما يوافق' : 'بعد «تأكيد» العضو بيتنفّذ على طول بصلاحيات دوره') + ' — في الإضافة والتعديل والحذف. وأي طلب تقدر تغيّر موافقته.', apprSub(d)];
    if (key === 'teamAsk') return ['الاستفسارات والردود: «' + timeWord(d) + '» ' + (d.on ? 'بموافقة ' + whoDef(d) : 'من غير موافقة'),
      same ? 'بتوصل للعضو على طول لو من شغل دوره — وأي واحدة تقدر تخلّيها «بموافقة» دور ومستوى تختارهم.'
        : (d.on ? 'بتستنى موافقة ' + whoDef(d) + ' قبل ما توصل للعضو' : 'بتوصل للعضو ' + (d.mode === 'wait' ? '«' + timeWord(d) + '»' : 'على طول')) + ' لو من شغل دوره — وأي واحدة تقدر تغيّرها.', apprSub(d)];
    return ['كل واحد على قد دوره', 'الاستفسارات والردود لحظي لو من شغل دوره، والطلبات اللي صلاحيات دوره بتسمح بيها بس — زي شات المساعدين جوه السيستم. وغير كده «ده مش من شغل دورك»' + (d.offer ? ' وطلب لفريقه.' : '.'),
      same ? null : 'الرد: «' + d.text + (d.offer ? ' تحب أفتح طلب لفريق «…»؟' : '') + '»'];
  }
  // ---- the popups' parts (the reply form's «الموافقة» look, v22): the level bar, the send time, the approval, the request lists
  const arrowsOf = (e) => (e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? -1 : 0);
  const focusId = (id) => setTimeout(() => { const n = document.getElementById(id); if (n) n.focus({ preventScroll: true }); });
  function levelBar(idp, a, draw) {
    const now = LV_APPR.find((x) => x[0] === a.level) || LV_APPR[0]; const ks = LV_APPR.map((x) => x[0]);
    return h('div', { class: 'arx-lv' }, h('span', { class: 'arx-sublabel', id: idp + 'l' }, 'المستوى'),
      h('div', { class: 'arx-seg', role: 'radiogroup', 'aria-labelledby': idp + 'l', 'data-ars-level': a.level },
        LV_APPR.map(([k, n, hint, icon]) => { const on = a.level === k;
          return h('button', { type: 'button', role: 'radio', id: idp + k, class: 'arx-seg-b' + (on ? ' on' : ''), 'aria-checked': String(on), tabindex: on ? '0' : '-1', title: hint, onClick: () => { a.level = k; draw(); },
            onKeydown: (e) => { const d = arrowsOf(e); if (!d) return; e.preventDefault(); a.level = ks[(ks.indexOf(k) + d + ks.length) % ks.length]; draw(); focusId(idp + a.level); } }, Icon(icon, 'sm'), h('span', null, n)); })),
      h('span', { class: 'arx-lv-hint' }, now[2]));
  }
  function timeCards(p, t, errs, draw) {
    const OPTS = [['instant', 'لحظي', 'أول ما الرسالة توصل'], ['wait', 'لو محدش رد', 'بيستنى الفريق الأول — ولو حد رد قبلها مابيتبعتش']]; const ks = OPTS.map((x) => x[0]);
    return h('div', { class: 'arx-field', 'data-ars-dtime': t.mode }, h('span', { class: 'arx-label', id: p + 'l' }, 'وقت الإرسال'),
      h('div', { class: 'arx-ogrid', role: 'radiogroup', 'aria-labelledby': p + 'l' }, OPTS.map(([k, n, hint]) => { const on = t.mode === k;
        return h('button', { type: 'button', role: 'radio', id: p + k, class: 'arx-oopt' + (on ? ' on' : ''), 'aria-checked': String(on), tabindex: on ? '0' : '-1', onClick: () => { t.mode = k; if (k !== 'wait') delete errs.n; draw(); },
          onKeydown: (e) => { const d = arrowsOf(e); if (!d) return; e.preventDefault(); t.mode = ks[(ks.indexOf(k) + d + ks.length) % ks.length]; draw(); focusId(p + t.mode); } },
          h('span', { class: 'arx-cbox round', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), h('span', { class: 'arx-oopt-t' }, h('b', null, n), h('small', null, hint))); })),
      t.mode === 'wait' ? h('div', { class: 'nr-grid2 ars-dwait' }, U.TextInput({ id: p + 'n', label: 'لو محدش رد خلال', inputmode: 'numeric', dir: 'ltr', value: String(t.n), error: errs.n, onInput: (v) => { t.n = Number(String(v).replace(/[^\d]/g, '')) || 0; } }),
        U.Select({ id: p + 'unit', label: 'الوحدة', value: t.unit, search: false, options: [{ value: 'm', label: 'دقيقة' }, { value: 'h', label: 'ساعة' }], onChange: (v) => { t.unit = v; draw(); } })) : null);
  }
  // the approval of the team's default: the switch, who · on what · the timeout · after it, and the summary (as in the reply form)
  function apprEdit(p, a, errs, draw, kind) {
    const rs = apprRoles(a); const evs = afterArr(a); const chs = apprChs(a); const it = { to: 'team', kind, approval: a }; const req = kind === 'req';
    const onRow = h('div', { class: 'arx-aon' + (a.on ? ' on' : '') }, h('div', { class: 'arx-aon-t' }, h('b', { id: p + 'l-appr' }, 'يحتاج موافقة'), h('span', null, req ? 'قبل ما الطلب يتنفّذ' : 'قبل ما الرد يوصل للعضو')),
      h('button', { type: 'button', role: 'switch', id: p + 'appr', class: 'sw', 'aria-checked': String(!!a.on), 'aria-labelledby': p + 'l-appr', onClick: () => { a.on = !a.on; if (!a.on) { delete errs.arole; delete errs.ach; } draw(); } }, h('i')));
    if (!a.on) return [onRow];
    const row = (n, id, title, note, ctl, help, err) => h('div', { class: 'arx-arow', 'data-ar-arow': id },
      h('div', { class: 'arx-arow-h' }, h('span', { class: 'arx-anum', 'aria-hidden': 'true' }, String(n)), h('div', { class: 'arx-arow-t' }, h('b', { id: p + 'l-' + id }, title), note ? h('span', null, note) : null)),
      h('div', { class: 'arx-arow-c' }, ctl, help ? h('p', { class: 'arx-help' }, help) : null, err ? h('p', { class: 'ferr t-small', role: 'alert' }, err) : null));
    const roleOpts = [{ value: SELF, label: 'دور العضو نفسه', hint: 'اللي بيطلب' }].concat(ROLES.map((x) => ({ value: x, label: x })));
    const roleGrid = h('div', { class: 'arx-cgrid' + (errs.arole ? ' bad' : ''), role: 'group', 'aria-labelledby': p + 'l-arole', 'data-ars-roles': rs.join('|') }, roleOpts.map((o, k) => { const on = rs.includes(o.value);
      return h('button', { type: 'button', id: p + 'arole-' + k, class: 'arx-copt' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-v': o.value, onClick: () => { a.roles = on ? rs.filter((y) => y !== o.value) : rs.concat(o.value); if (a.roles.length) delete errs.arole; draw(); } },
        h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), h('span', { class: 'arx-copt-t' }, o.label, o.hint ? h('small', null, o.hint) : null)); }));
    const chBar = h('div', { class: 'arx-seg multi' + (errs.ach ? ' bad' : ''), role: 'group', 'aria-labelledby': p + 'l-ach', 'data-ars-ach': chs.join('|') }, APPR_CH.map((x) => { const on = chs.includes(x[0]);
      return h('button', { type: 'button', id: p + 'ach-' + x[0], class: 'arx-seg-b' + (on ? ' on' : ''), 'aria-pressed': String(on), title: x[3], onClick: () => { a.channels = on ? chs.filter((y) => y !== x[0]) : chs.concat(x[0]); if (a.channels.length) delete errs.ach; draw(); } },
        h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), Icon(x[2], 'sm'), h('span', null, x[1])); }));
    const evGrid = h('div', { class: 'arx-ogrid', role: 'group', 'aria-labelledby': p + 'l-aev', 'data-ars-aev': evs.join('|') }, AFTER_EV.map((x) => { const on = evs.includes(x[0]);
      return h('button', { type: 'button', id: p + 'aev-' + x[0], class: 'arx-oopt' + (on ? ' on' : ''), 'aria-pressed': String(on), onClick: () => { a.after = on ? evs.filter((y) => y !== x[0]) : evs.concat(x[0]); draw(); } },
        h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), h('span', { class: 'arx-oopt-t' }, h('b', null, x[1]), h('small', null, x[2]))); }));
    return [onRow, h('div', { class: 'arx-arows', 'data-ars-appr-box': '' },
      row(1, 'arole', 'مين يوافق', 'دور أو أكتر — أول واحد يوافق بيكفي', [roleGrid, levelBar(p + 'level-', a, draw)], null, errs.arole),
      row(2, 'ach', 'يوصلهم على', 'الطلب والتذكير والإبلاغ', chBar, 'تقدر تختار أكتر من قناة.', errs.ach),
      row(3, 'atime', 'المهلة', 'قبل ما «بعد المهلة» يحصل', h('div', { class: 'arx-atime' }, U.Select({ id: p + 'timeout', label: 'المهلة', value: String(a.timeout), search: false, options: [5, 10, 15, 30, 60].map((x) => ({ value: String(x), label: x + ' دقيقة' })), onChange: (v) => { a.timeout = Number(v); draw(); } }))),
      row(4, 'aev', 'بعد المهلة', 'لو محدش وافق خلال ' + a.timeout + ' دقيقة', evGrid, 'تقدر تختار أكتر من حدث — ومن غير اختيار الموافقة بتفضل مستنية.'),
      h('div', { class: 'arx-asum' }, h('span', { class: 'arx-asum-ic', 'aria-hidden': 'true' }, Icon('checkCircle', 'sm')),
        h('div', { class: 'arx-asum-t' }, h('b', null, 'الملخص'), h('p', { class: 'arx-flow' }, 'بموافقة ' + whoText(it) + ' — على ' + chText(a) + '. ولو اللي بيطلب هو نفسه اللي بيوافق ' + (req ? 'بيتنفّذ' : 'بيوصله') + ' على طول.'),
          h('p', { 'data-ars-after-help': evs.join('|') || 'wait' }, 'لو محدش وافق خلال ' + a.timeout + ' دقيقة: ' + afterHint(it) + '.'))))];
  }
  // which of a customer's / a maker's requests wait for an approval, and who approves each
  // the popup's columns: one element = one column in every row
  const COL_ORDER = ['order', 'sub', 'product', 'phone', 'address', 'pay'];
  const colSort = (els) => els.slice().sort((a, b) => COL_ORDER.indexOf(a) - COL_ORDER.indexOf(b));
  function reqPick(to, f, errs, draw) {
    const rolesOpt = ROLES.map((r) => ({ value: r, label: r })); const tick = (k, on) => { f.keys = on ? f.keys.filter((x) => x !== k) : f.keys.concat(k); draw(); };
    const box = (on) => h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null);
    if (to === 'customers') return h('div', { class: 'arx-arows ars-dlist', 'data-ars-dlist': to }, CUST_TYPES.map(([t, name, els]) => {
      const on = els.filter((e) => f.keys.includes(t + '.' + e)); const id = 'ars-d-c-' + t;
      return h('div', { class: 'arx-arow', 'data-ars-dtype': t },
        h('div', { class: 'arx-arow-h' }, h('div', { class: 'arx-arow-t' }, h('b', { id: id + '-l' }, name), h('span', null, on.length ? (on.length === els.length ? 'كله' : on.length + ' من ' + els.length) + ' بموافقة' : 'من غير موافقة'))),
        h('div', { class: 'arx-arow-c' }, h('div', { class: 'arx-cgrid', role: 'group', 'aria-labelledby': id + '-l' }, colSort(els).map((e) => { const k = t + '.' + e; const sel = f.keys.includes(k);
            return h('button', { type: 'button', id: id + '-' + e, class: 'arx-copt' + (sel ? ' on' : ''), 'aria-pressed': String(sel), onClick: () => tick(k, sel) }, box(sel), h('span', { class: 'arx-copt-t' }, CUST_EL[e])); })),
          on.length ? K.MultiPick({ id: id + '-roles', label: 'مين يوافق', field: true, options: rolesOpt, value: f.roles[t] || [], placeholder: 'اختار دور أو أكتر', error: errs['r-' + t], onChange: (v) => { f.roles[t] = v; } }) : null)); }));
    return h('div', { class: 'arx-arows ars-dlist', 'data-ars-dlist': to }, MAKER_KEYS.map((k) => { const [v, el] = k.split('.'); const sel = f.keys.includes(k); const id = 'ars-d-m-' + v + '-' + el;
      return h('div', { class: 'arx-arow', 'data-ars-dtype': k },
        h('div', { class: 'arx-arow-h' }, h('div', { class: 'arx-arow-t' }, h('b', { id: id + '-l' }, reqName(v, el, 'makers')), h('span', null, sel ? 'بموافقة' : 'من غير موافقة'))),
        h('div', { class: 'arx-arow-c ars-dmrow' }, h('button', { type: 'button', role: 'switch', id, class: 'sw', 'aria-checked': String(sel), 'aria-labelledby': id + '-l', onClick: () => tick(k, sel) }, h('i')),
          sel ? K.MultiPick({ id: id + '-roles', label: 'مين يوافق', field: true, options: rolesOpt, value: makerRoles(f, k), placeholder: 'اختار دور أو أكتر', error: errs['r-' + k], onChange: (vv) => { f.roles[k] = vv; } }) : null)); }));
  }
  const DEF_TITLE = { time: 'وقت الإرسال — الافتراضي للعملاء والمبتكرين', customers: 'طلبات العملاء اللي بتستنى موافقة', makers: 'طلبات المبتكرين اللي بتستنى موافقة', teamReq: 'طلبات الفريق — الافتراضي', teamAsk: 'استفسارات وردود الفريق — الافتراضي', scope: 'كل واحد على قد دوره' };
  const DEF_NOTE = { time: 'ده اللي أي رد أو استفسار أو طلب جديد للعملاء والمبتكرين بيبدأ عليه.', customers: 'بعد «تأكيد» العميل: اختار الطلبات اللي بتستنى موافقة، والأدوار اللي بتوافق على كل نوع — والاستفسارات والردود بتبدأ «لحظي» من غير موافقة.',
    makers: 'بعد «تأكيد» المبتكر: اختار الطلبات اللي بتستنى موافقة، ومين بيوافق على كل واحد — والاستفسارات والردود بتبدأ «لحظي» من غير موافقة.', teamReq: 'طلب العضو (إضافة · تعديل · حذف) بعد «تأكيد» — وأي طلب تقدر تغيّر موافقته من البوب أب بتاعه.',
    teamAsk: 'الاستفسار أو الرد اللي من شغل دور العضو — وأي واحد تقدر تغيّره من البوب أب بتاعه.', scope: '' };
  // «تعديل» on a default: its popup, «رجّع الأصلي» (to the agreed one), «حفظ» — and what still stood on the old one follows
  function defEdit(key) {
    let redraw = null;
    const errsOf = (f) => { const e = {};
      if ((key === 'time' || key === 'teamAsk') && f.mode === 'wait' && !(f.n >= 1 && f.n <= 999)) e.n = 'اكتب رقم من 1 لـ 999';
      if ((key === 'teamReq' || key === 'teamAsk') && f.on) { if (!apprRoles(f).length) e.arole = 'اختار دور واحد على الأقل'; if (!apprChs(f).length) e.ach = 'اختار قناة واحدة على الأقل'; }
      if (key === 'customers') CUST_TYPES.forEach(([t, , els]) => { if (els.some((x) => f.keys.includes(t + '.' + x)) && !(f.roles[t] || []).length) e['r-' + t] = 'اختار دور واحد على الأقل'; });
      if (key === 'makers') f.keys.forEach((k) => { if (!makerRoles(f, k).length) e['r-' + k] = 'اختار دور واحد على الأقل'; });
      if (key === 'scope') { const t = String(f.text || '').trim(); if (!t) e.stext = 'اكتب الرد'; else if (t.length > 300) e.stext = 'الرد لحد 300 حرف'; }
      return e; };
    const fields = (f, errs, set, draw) => { redraw = draw; const note = DEF_NOTE[key] ? h('p', { class: 'arx-help ars-dnote' }, DEF_NOTE[key]) : null;
      if (key === 'time') return [note, timeCards('ars-d-time-', f, errs, draw)];
      if (key === 'customers' || key === 'makers') return [note, levelBar('ars-d-lv-', f, draw), reqPick(key, f, errs, draw)];
      if (key === 'teamReq') return [note].concat(apprEdit('ars-d-', f, errs, draw, 'req'));
      if (key === 'teamAsk') return [note, timeCards('ars-d-time-', f, errs, draw)].concat(apprEdit('ars-d-', f, errs, draw, 'ask'));
      const say = String(f.text || '').split('{العضو}').join('أحمد');
      return [h('p', { class: 'arx-policy', 'data-ars-scope-lock': '' }, Icon('lock', 'sm'), h('span', null, 'اللي كل دور يسأله ويطلبه = صلاحياته في «الإعدادات › الفريق › الأدوار والصلاحيات» — بيتغيّر من هناك.')),
        U.Textarea({ id: 'ars-d-scope-text', label: 'الرد لو مش من شغل دوره', rows: 2, value: f.text, maxlength: 300, error: errs.stext, help: '{العضو} = اسم العضو', onInput: (v) => { f.text = v; } }),
        K.Switch({ id: 'ars-d-scope-offer', label: 'يعرض «افتح طلب لفريقه»', help: 'زرار تحت الرد بيفتح طلب للفريق اللي ده شغله.', checked: !!f.offer, onChange: (v) => { f.offer = v; draw(); } }),
        h('div', { class: 'arx-asum', 'data-ars-scope-say': '' }, h('span', { class: 'arx-asum-ic', 'aria-hidden': 'true' }, Icon('msg', 'sm')),
          h('div', { class: 'arx-asum-t' }, h('b', null, 'بيوصله كده'), h('p', null, say + (f.offer ? ' تحب أفتح طلب لفريق «العمليات والشحن»؟' : ''))))]; };
    const m = K.form({ title: DEF_TITLE[key], values: clone(DEF[key]), wide: true, fields, validate: errsOf,
      extraFooter: (f) => Button({ type: 'text', icon: 'undo', label: 'رجّع الأصلي', attrs: { 'data-ars-def-reset': key }, onClick: () => { Object.keys(f).forEach((k) => { delete f[k]; }); Object.assign(f, clone(DEF0[key])); if (redraw) redraw(); } }),
      submit: (f) => { const v = clone(f);
        if (key === 'makers') Object.keys(v.roles).forEach((k) => { if (!v.keys.includes(k) || makerRoles({ roles: {} }, k).join('|') === v.roles[k].join('|')) delete v.roles[k]; });
        if (key === 'scope') v.text = String(v.text).trim();
        const A = AR(); if (!A || !A.can().admin) { K.toast('الافتراضي بيتعدّل من الأدمن بس', 'error'); return; }
        const was = clone(DEF[key]); const before = new Map(RL.map((it) => [it.id, specNow(it)])); const snap = new Map(RL.map((it) => [it.id, clone({ approval: it.approval, timing: it.timing })]));
        const moved = defFollow(() => { DEF[key] = v; }); const list = RL.filter((it) => before.get(it.id) !== specNow(it));
        write(A.saveSettings({ def: defRow() }), async () => { if (list.length) await saveFollowers(list); K.toast('اتحفظ الافتراضي' + (moved ? ' — واتغيّر معاه ' + moved + ' كانوا لسه عليه' : ''), 'success'); RS(); R(); })
          .then((r) => { if (r) return; DEF[key] = was; list.forEach((it) => Object.assign(it, clone(snap.get(it.id)))); RS(); }); } });
    m.el.classList.add('ars-dmodal'); m.el.setAttribute('data-ars-dmodal', key);
    return m;
  }

  // the team (Safwat 5 Dec — «بالنسبة للموظفين …»): an inquiry or a smart reply is answered at once when it is the asker's role's
  // work — his role's permissions in «الأدوار والصلاحيات» (a sample of them here) — else «ده مش من شغل دورك» and a request for the
  // team it belongs to; a request is his role's own (its page's add / edit / delete — the system's `requestMay`, like the assistants'
  // chat), and an employee's waits for his role's manager
  const ADMIN_ROLE = 'الإدارة';
  const ALL_SEE = ['daily', 'tickets', 'team', 'mine'];
  const ROLE_SEES = { 'العمليات والشحن': ['orders', 'subs', 'products', 'inventory', 'makers', 'custody'], 'خدمة العملاء': ['orders', 'subs', 'products', 'customers', 'messages'], 'متابعة المبتكرين': ['makers', 'subs', 'orders', 'products', 'messages'], 'الحسابات': ['accounts', 'makers', 'orders', 'custody'], 'التصميم': ['products', 'ai'], 'الإعلانات': ['products', 'orders', 'ai'], 'البرمجة': ['ai', 'system'], 'المحتوى': ['products'], 'الموارد البشرية': [] };
  const ROLE_DOES = { 'العمليات والشحن': ['order', 'sub', 'product', 'lot', 'category'], 'خدمة العملاء': ['order', 'customer'], 'متابعة المبتكرين': ['maker', 'brand', 'product', 'sub'], 'الحسابات': ['money'], 'التصميم': ['design'], 'الإعلانات': ['design'], 'البرمجة': ['setting'], 'المحتوى': ['product', 'design'], 'الموارد البشرية': ['member'] };
  const SEE_TEAM = { orders: 'العمليات والشحن', subs: 'العمليات والشحن', products: 'العمليات والشحن', inventory: 'العمليات والشحن', makers: 'متابعة المبتكرين', accounts: 'الحسابات', customers: 'خدمة العملاء', custody: 'الحسابات', messages: 'خدمة العملاء', ai: 'البرمجة', system: 'البرمجة', team: 'الموارد البشرية' };
  const DO_TEAM = { order: 'خدمة العملاء', customer: 'خدمة العملاء', sub: 'العمليات والشحن', product: 'العمليات والشحن', lot: 'العمليات والشحن', category: 'العمليات والشحن', maker: 'متابعة المبتكرين', brand: 'متابعة المبتكرين', money: 'الحسابات', design: 'التصميم', setting: 'البرمجة', member: 'الموارد البشرية', integration: ADMIN_ROLE, role: ADMIN_ROLE, alert: ADMIN_ROLE, list: ADMIN_ROLE, ai: ADMIN_ROLE, quick: ADMIN_ROLE };
  const roleSees = (role, el) => role === ADMIN_ROLE || ALL_SEE.includes(el) || (ROLE_SEES[role] || []).includes(el);
  // v35: a data type a role sees on its own (the team's attendance and changes — «الموارد البشرية»'s)
  const D_SEES = { 'team.update': ['الموارد البشرية'] };
  const dSees = (role, el, d) => role === ADMIN_ROLE || !D_SEES[el + '.' + d] || D_SEES[el + '.' + d].includes(role);
  const roleDoes = (role, el) => role === ADMIN_ROLE || el === 'hr' || el === 'quick' || (ROLE_DOES[role] || []).includes(el);
  // (v20: the general ones are everyone's — they list only what his role may; a reply learnt from a role's manager is that role's — `forRoles`)
  const roleHas = (role, it) => (isGen(it) ? true : it.forRoles && it.forRoles.length && role !== ADMIN_ROLE && !it.forRoles.includes(role) ? false : it.kind === 'req' ? roleDoes(role, it.el) : it.kind === 'ask' ? roleSees(role, it.el) && dSees(role, it.el, it.d) : true);
  const rolesOf = (it) => ROLES.filter((r) => roleHas(r, it));
  const homeTeam = (it) => (it.kind === 'req' ? DO_TEAM[it.el] : SEE_TEAM[it.el]) || ADMIN_ROLE;
  const OWNER = { product: 'التشغيل الذكي', category: 'التشغيل الذكي', lot: 'التشغيل الذكي', order: 'التشغيل الذكي', sub: 'التشغيل الذكي', maker: 'خدمة المبتكرين الذكية', brand: 'خدمة المبتكرين الذكية', money: 'المحاسب الذكي', member: 'الموارد البشرية الذكية', hr: 'الموارد البشرية الذكية', design: 'الديزاينر', customer: 'خدمة العملاء الذكية', setting: 'المبرمج الذكي', integration: 'المبرمج الذكي', role: 'المبرمج الذكي', alert: 'المبرمج الذكي', list: 'المبرمج الذكي', ai: 'المبرمج الذكي', quick: 'المبرمج الذكي' };
  const ownerOf = (verb, el) => (verb === 'add' && el === 'order' ? 'خدمة العملاء الذكية' : OWNER[el] || 'المدير العام');
  const REQ_TEAM = { order: 'خدمة العملاء', customer: 'خدمة العملاء', product: 'متابعة المبتكرين', maker: 'متابعة المبتكرين', sub: 'العمليات والشحن', withdraw: 'الحسابات', return: 'العمليات والشحن', exchange: 'العمليات والشحن', damaged: 'العمليات والشحن', problem: 'خدمة العملاء' };
  // «رد ذكي»: «عام» or the element it is about (its boxes)
  const REPLY_EL = { team: [['tickets', 'طلبات الفريق']], customers: [['orders', 'الأوردرات الرئيسية'], ['products', 'المنتجات'], ['tickets', 'طلبات الفريق']], makers: [['subs', 'الأوردرات الفرعية'], ['accounts', 'الحسابات'], ['tickets', 'طلبات الفريق']] };
  const replyElName = (to, el) => (el ? ((REPLY_EL[to] || []).find((x) => x[0] === el) || [])[1] || '' : 'عام');

  // ------------------------------------------------------------------ an item's words
  const keyOf = (it) => (it.kind === 'ask' ? 'ask:' + it.el + ':' + it.d + (it.d === 'details' && modesOf(it).length === 1 ? ':' + modesOf(it)[0] : '') : it.kind === 'req' ? 'req:' + it.d + ':' + it.el : 'reply:' + it.id);
  const reqPath = (it) => (REQ_SOLO[it.el] && it.to !== 'customers' ? reqElName(it.el, it.to) : verbName(it.d, it.to) + ' › ' + reqElName(it.el, it.to));
  const elNameOf = (it) => (isGen(it) ? 'عام' : it.kind === 'ask' ? (askEl(it.to, it.el) || {}).n || '' : it.kind === 'req' ? reqPath(it) : replyElName(it.to, it.el));
  const partOf = (it) => (isGen(it) ? (it.kind === 'ask' ? 'استفسار عام' : 'طلب عام') : it.kind === 'ask' ? askDName(it.to, it.el, it.d) : it.kind === 'req' ? reqName(it.d, it.el, it.to) : it.first ? 'أول رسالة' : replyElName(it.to, it.el));
  const pathOf = (it) => [TO[it.to], KIND1[it.kind], elNameOf(it), it.kind === 'ask' ? askDName(it.to, it.el, it.d) : '', it.kind === 'ask' ? modesText(it) : ''].filter(Boolean).join(' › ');
  const agentOf = (it) => (it.kind === 'req' ? (it.to === 'team' ? ownerOf(it.d, it.el) : LEAD[it.to]) : it.kind === 'ask' && it.to === 'team' ? ASK_OWNER[it.el] || LEAD.team : LEAD[it.to]);
  // what it does — its badge and the colour of its card's edge (never the colour alone)
  const SRC = { text: ['رد ثابت', 'neutral'], data: ['من بيانات السيستم', 'brand'], req: ['بيفتح طلب للفريق', 'orange'], human: ['بيحوّل لموظف', 'error'], act: ['بيتنفّذ بالتأكيد', 'gold'], link: ['لينك للسيستم', 'info'], menu: ['بيسأل بالاختيارات', 'neutral'] };
  const srcOf = (it) => (isGen(it) ? 'menu' : it.kind === 'ask' ? 'data' : it.kind === 'req' ? (it.to === 'team' ? (it.how === 'link' ? 'link' : 'act') : 'req') : it.after && it.after.act === 'ticket' ? 'req' : it.after && it.after.act === 'human' ? 'human' : 'text');
  const C = (label, to) => ({ label, to });
  // a choice under a message: ask:<element>:<data type> · req:<verb>:<element> · reply:<id> · human
  const keyParts = (key) => { const [t, a, b, c] = String(key || '').split(':'); return { t: t || '', a: a || '', b: b || '', c: c || '' }; };
  const keyPath = (to, key) => { const p = keyParts(key); if (p.t === 'human') return 'كلّم حد من الفريق'; if ((p.t === 'ask' || p.t === 'req') && p.a === GEN) return p.t === 'ask' ? 'استفسار عام' : 'طلب عام'; if (p.t === 'ask') return 'استفسار › ' + ((askEl(to, p.a) || {}).n || '') + ' › ' + askDName(to, p.a, p.b) + (p.c ? ' › ' + detName(p.c) : ''); if (p.t === 'req') return 'طلب › ' + reqName(p.a, p.b, to); if (p.t === 'reply') { const r = RL.find((x) => x.id === p.a); return 'رد › ' + (r ? r.name : ''); } return ''; };
  const autoName = (to, key) => { const p = keyParts(key); if (p.t === 'human') return 'كلّم حد من الفريق'; if ((p.t === 'ask' || p.t === 'req') && p.a === GEN) return p.t === 'ask' ? 'أسأل عن حاجة' : 'أطلب حاجة'; if (p.t === 'ask') return p.c ? detName(p.c) : askDName(to, p.a, p.b); if (p.t === 'req') return reqName(p.a, p.b, to); if (p.t === 'reply') { const r = RL.find((x) => x.id === p.a); return r ? r.name : ''; } return ''; };
  const target = (to, key) => { const p = keyParts(key); if (p.t === 'ask') { const same = RL.filter((r) => r.to === to && r.kind === 'ask' && r.el === p.a && r.d === p.b && r.on); if (!p.c) return same[0] || null;
    return same.find((r) => modesOf(r).length === 1 && modesOf(r)[0] === p.c) || same.find((r) => !modesOf(r).length || modesOf(r).includes(p.c)) || null; } if (p.t === 'req') return RL.find((r) => r.to === to && r.kind === 'req' && r.d === p.a && r.el === p.b && r.on) || null; if (p.t === 'reply') return RL.find((r) => r.id === p.a && r.on) || null; return null; };
  const VARS = {
    customers: ['الاسم', 'الاختيار', 'المنتج', 'السعر', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل', 'المخزون', 'رقم_الأوردر', 'حالة_الأوردر', 'حالة_المنتجات', 'تاريخ_التأكيد', 'ميعاد_الشحن', 'المنتجات', 'إجمالي_الأوردر', 'العربون', 'الباقي', 'طرق_الدفع'],
    makers: ['المبتكر', 'الاختيار', 'الأوردرات_الفرعية', 'الجديد', 'أرقام_الأوردرات', 'المتأخر', 'أرقام_المتأخر', 'ميعاد_البيك_أب', 'الرصيد', 'طلب_السحب', 'ميعاد_التحويل', 'منتج_المبتكر', 'القيمة'],
    team: ['العضو', 'الدور', 'المدير', 'المساعد', 'الاختيار', 'المنتج', 'SKU', 'رقم_الأوردر', 'رقم_الأوردر_الفرعي', 'المبتكر', 'التقرير', 'الفترة', 'الملخص', 'الملف'],
  };
  VARS.customers.push('السعر_قبل_الخصم'); VARS.makers.push('سعر_المبتكر', 'سعر_البيع', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل'); VARS.team.push('السعر', 'سعر_المبتكر', 'السعر_قبل_الخصم', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل');
  // v21 (Safwat 5 Dec — «ابني المتغيرات بنآد علي نفس العناصر اللي بني عليها السيستم»): the variables an item offers are its own element's —
  // an inquiry's the columns of the system's report of its element › data type (the mode is the filter, its name {الوضع}; the team's a
  // count and a list, a customer's and a maker's their own one thing), a request's its element's popup fields, a smart reply's its
  // element's — then the person's own (his name, the choice he pressed). Never a phone, an address, a bank account, a commission or a
  // salary (one registry with the alerts' variables — the same names). VMEAN: a variable's meaning (the menu's line and the AI's)
  const BASE_V = { customers: ['الاسم', 'الاختيار'], makers: ['المبتكر', 'الاختيار'], team: ['العضو', 'الدور', 'المدير', 'المساعد', 'الاختيار'] };
  const V_PROD = ['المنتج', 'السعر', 'السعر_قبل_الخصم', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل'];
  const AVAR = {
    'customers.products.details': V_PROD,
    'customers.products.stock': ['المنتج', 'المخزون', 'الوضع'],
    'customers.orders.status': ['رقم_الأوردر', 'حالة_الأوردر', 'حالة_المنتجات', 'تاريخ_الأوردر', 'تاريخ_التأكيد', 'المنتجات', 'الوضع'],
    'customers.orders.confirm': ['رقم_الأوردر', 'حالة_التأكيد', 'تاريخ_التأكيد', 'العربون', 'طرق_الدفع', 'الوضع'],
    'customers.orders.shipping': ['رقم_الأوردر', 'حالة_الأوردر', 'ميعاد_الشحن', 'رقم_التتبع'],
    'customers.orders.ship': ['رقم_الأوردر', 'حالة_الشحن', 'شركة_الشحن', 'رقم_التتبع', 'لينك_التتبع', 'أيام_في_المرحلة'],
    'customers.orders.value': ['رقم_الأوردر', 'المنتجات', 'إجمالي_الأوردر', 'العربون', 'المتبقي'],
    'customers.orders.pay': ['رقم_الأوردر', 'طريقة_الدفع', 'طرق_الدفع', 'العربون', 'المتبقي'],
    'customers.subs.status': ['رقم_الأوردر', 'المنتجات', 'حالة_المنتجات', 'الوضع'],
    'customers.subs.delay': ['رقم_الأوردر', 'حالة_المنتجات', 'التأخير', 'ميعاد_الشحن'],
    'makers.subs.status': ['الأوردرات_الفرعية', 'الجديد', 'أرقام_الأوردرات', 'القطع', 'الوضع'],
    'makers.subs.delay': ['المتأخر', 'أرقام_المتأخر', 'القابل_للتأخير', 'الوضع'],
    'makers.subs.shipping': ['ميعاد_البيك_أب', 'أرقام_الأوردرات', 'القطع'],
    'makers.accounts.balance': ['الرصيد', 'المعلّق'],
    'makers.accounts.withdraw': ['طلب_السحب', 'مبلغ_الطلب', 'حالة_الطلب', 'تاريخ_الطلب'],
    'makers.accounts.transfer': ['ميعاد_التحويل', 'الرصيد'],
    'makers.products.details': ['منتج_المبتكر', 'القيمة', 'سعر_المبتكر', 'سعر_البيع', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل'],
    'makers.products.stock': ['منتج_المبتكر', 'القيمة', 'الوضع'],
    'team.daily.summary': ['الأوردرات_الجديدة', 'المتأخر', 'القابل_للتأخير', 'المستني_موافقتك', 'الفترة'],
    'team.orders.status': ['العدد', 'الوضع', 'أرقام_الأوردرات', 'إجمالي_القيمة', 'الفترة'],
    'team.orders.confirm': ['العدد', 'الوضع', 'أرقام_الأوردرات', 'إجمالي_القيمة', 'العربون', 'الفترة'],
    'team.orders.delay': ['المتأخر', 'القابل_للتأخير', 'أرقام_الأوردرات', 'المبتكرين', 'أكتر_مبتكر', 'الفترة'],
    'team.orders.value': ['العدد', 'الوضع', 'إجمالي_القيمة', 'متوسط_الأوردر', 'الفترة'],
    'team.orders.ship': ['العدد', 'الوضع', 'أرقام_الأوردرات', 'شركة_الشحن', 'الفترة'],
    'team.orders.shipping': ['العدد', 'الوضع', 'أرقام_الأوردرات', 'شركة_الشحن', 'الفترة'],
    'team.subs.status': ['العدد', 'الوضع', 'أرقام_الأوردرات_الفرعية', 'المبتكرين', 'مستني_التبليغ', 'الفترة'],
    'team.subs.delay': ['المتأخر', 'القابل_للتأخير', 'أرقام_الأوردرات_الفرعية', 'المبتكرين', 'الفترة'],
    'team.products.details': ['المنتج', 'SKU', 'السعر', 'سعر_المبتكر', 'السعر_قبل_الخصم', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل', 'المبتكر'],
    'team.products.update': ['اتنشر', 'اتعدّل', 'مرتجع_مستني_الفحص', 'الفترة'],
    'team.products.stock': ['نفد', 'باقي_قطعة', 'قرب_يخلص', 'المنتجات', 'الوضع'],
    'team.makers.making': ['العدد', 'الوضع', 'المبتكرين', 'القطع', 'الفترة'],
    'team.makers.accounts': ['المبتكر', 'الرصيد', 'طلب_السحب', 'حالة_الطلب'],
    'team.makers.label': ['العدد', 'الوضع', 'المبتكرين'],
    'team.accounts.sales': ['المبيعات_المكتملة', 'عدد_الأوردرات', 'المرتجع', 'الفترة'],
    'team.accounts.expenses': ['إجمالي_المصاريف', 'أكبر_نوع', 'الفترة'],
    'team.accounts.makers': ['أرصدة_المبتكرين', 'طلبات_السحب', 'الفترة'],
    'team.accounts.actual': ['الحساب', 'الرصيد'],
    'team.inventory.gather': ['تجميعات_مفتوحة', 'أوردرات_مستنية', 'القطع'],
    'team.inventory.lost': ['المفقودات', 'المبتكرين', 'الفترة'],
    'team.customers.all': ['العدد', 'الجداد', 'الفترة'],
    'team.customers.rating': ['جيد', 'متوسط', 'غير_جيد', 'الفترة'],
    'team.tickets.kind': ['المفتوحة', 'المتأخرة', 'المستنياك', 'الوضع'],
    'team.team.state': ['الساعات', 'المطلوب', 'الغياب', 'الفترة'],
    // v35
    'customers.tickets.status': ['رقم_الطلب', 'نوع_الطلب', 'حالة_الطلب'],
    'makers.tickets.status': ['رقم_الطلب', 'نوع_الطلب', 'حالة_الطلب_الفريق'],
    'makers.accounts.moves': ['الحركات', 'العرابين', 'المواصلات', 'الفترة'],
    'makers.inventory.lost': ['المفقودات', 'المنتجات', 'الفترة'],
    'team.orders.update': ['العدد', 'الوضع', 'أرقام_الأوردرات', 'الفترة'],
    'team.subs.update': ['العدد', 'الوضع', 'أرقام_الأوردرات_الفرعية', 'المبتكرين', 'الفترة'],
    'team.makers.subs': ['العدد', 'الوضع', 'المبتكرين', 'أرقام_الأوردرات_الفرعية', 'الفترة'],
    'team.makers.update': ['العدد', 'الوضع', 'المبتكرين', 'الفترة'],
    'team.accounts.payroll': ['الشهر', 'حالة_الكشف', 'يوم_الصرف', 'عدد_الموظفين'],
    'team.accounts.subs': ['العدد', 'الوضع', 'الاشتراكات', 'أقرب_تجديد', 'إجمالي_القيمة', 'الفترة'],
    'team.accounts.ads': ['صرف_الإعلانات', 'المنصات', 'الفترة'],
    'team.accounts.summary': ['الإيداع', 'السحب', 'الصافي', 'الفترة'],
    'team.custody.balance': ['رصيد_العهدة', 'آخر_حركة', 'الوضع'],
    'team.tickets.update': ['العدد', 'الوضع', 'أرقام_الطلبات', 'الفترة'],
    'team.team.update': ['العدد', 'الوضع', 'الأعضاء', 'الفترة'],
    'team.mine.personal': ['العدد', 'الوضع', 'آخر_إشعار', 'الفترة'],
    'team.messages.customers': ['العدد', 'الوضع', 'أقدم_رسالة', 'القنوات'],
    'team.messages.vendors': ['العدد', 'الوضع', 'أقدم_رسالة'],
    'team.messages.comments': ['العدد', 'الوضع', 'المنصات', 'أقدم_رسالة'],
    'team.ai.info': ['الوضع', 'الملخص', 'المساعد_المختص', 'الفترة'],
    'team.ai.update': ['العدد', 'الوضع', 'المساعد_المختص', 'الفترة'],
    'team.system.links': ['المنصات_الواقفة', 'الوضع', 'من_إمتى'],
  };
  // (the customers' report types — the count, the mode, a few names (never a phone), the period)
  ['chans', 'stages', 'total', 'orders', 'stars', 'team', 'last_order', 'last_active', 'pay', 'confirm'].forEach((d) => { AVAR['team.customers.' + d] = ['العدد', 'الوضع', 'العملاء', 'الفترة']; });
  // a request: its element's popup fields (a customer's and a maker's their own — never someone else's)
  const RVAR = {
    'team.product': ['المنتج', 'SKU', 'السعر', 'المبتكر', 'القسم'], 'team.maker': ['المبتكر', 'البراند', 'الحالة'], 'team.money': ['المبلغ', 'النوع', 'الحساب', 'المستفيد'],
    'team.category': ['القسم', 'القسم_الأب'], 'team.member': ['الموظف', 'الدور_الجديد', 'المستوى'], 'team.order': ['رقم_الأوردر', 'العميل', 'المنتجات', 'إجمالي_الأوردر'],
    'team.sub': ['رقم_الأوردر_الفرعي', 'المبتكر', 'المنتجات'], 'team.design': ['الكامبين', 'المنصة', 'الميعاد'], 'team.customer': ['العميل', 'المحافظة'],
    'team.hr': ['نوع_الطلب', 'من', 'لحد', 'المدة'], 'team.lot': ['المنتج', 'SKU', 'المكان', 'الحالة'], 'team.brand': ['البراند', 'المبتكر'], 'team.setting': ['الإعداد', 'القيمة_الجديدة'],
    'team.integration': ['المنصة_المربوطة', 'حالة_الربط'], 'team.role': ['اسم_الدور', 'المستوى', 'الصلاحية'], 'team.alert': ['التنبيه', 'العنصر', 'المستلم'], 'team.list': ['القايمة', 'العنصر_في_القايمة'],
    'team.ai': ['المساعد_المختار', 'القاعدة'], 'team.quick': ['الإجراء', 'يظهر_لمين'],
    'customers.order': ['رقم_الأوردر', 'المنتجات', 'إجمالي_الأوردر', 'حالة_الأوردر'], 'customers.sub': ['رقم_الأوردر', 'المنتجات', 'حالة_المنتجات'], 'customers.product': ['رقم_الأوردر', 'المنتج'],
    'customers.phone': [], 'customers.address': ['رقم_الأوردر', 'المحافظة'], 'customers.pay': ['رقم_الأوردر', 'طريقة_الدفع', 'العربون'],
    'makers.withdraw': ['المبلغ', 'الرصيد'], 'makers.product': ['المنتج', 'SKU', 'سعر_المبتكر'], 'makers.sub': ['رقم_الأوردر_الفرعي', 'المنتجات', 'ميعاد_البيك_أب'], 'makers.maker': ['البراند', 'الحالة'], 'makers.problem': ['رقم_الأوردر_الفرعي', 'المنتجات'],
  };
  // a smart reply on an element: its one thing's variables (a general one — the person's own only)
  const PVAR = {
    'customers.orders': ['رقم_الأوردر', 'حالة_الأوردر', 'إجمالي_الأوردر', 'العربون', 'المتبقي', 'المحافظة', 'سعر_الشحن', 'المنتج', 'مدة_التوصيل'], 'customers.products': ['المنتج', 'السعر', 'المخزون', 'مدة_التوصيل', 'العروض'], 'customers.tickets': ['رقم_الطلب', 'نوع_الطلب', 'حالة_الطلب'],
    'makers.subs': ['الأوردرات_الفرعية', 'أرقام_الأوردرات'], 'makers.accounts': ['الرصيد', 'طلب_السحب'], 'makers.tickets': ['رقم_الطلب', 'نوع_الطلب', 'حالة_الطلب_الفريق'], 'team.tickets': ['رقم_الطلب', 'نوع_الطلب', 'حالة_الطلب'],
  };
  const VMEAN = {
    'الاسم': 'اسم العميل الأول', 'المبتكر': 'اسم المبتكر', 'العضو': 'اسم العضو', 'الدور': 'دوره', 'المدير': 'مدير دوره', 'المساعد': 'المساعد اللي بيرد', 'الاختيار': 'الاختيار اللي داسه', 'الملف': 'الشيت لما يقول «أيوه» على «محتاج شيت؟»',
    'العدد': 'عددهم', 'الوضع': 'الوضع اللي اتسأل عنه', 'الفترة': 'الفترة', 'رقم_الأوردر': 'رقم الأوردر', 'حالة_الأوردر': 'حالة الأوردر', 'حالة_التأكيد': 'حالة التأكيد', 'حالة_المنتجات': 'حالة كل منتج',
    'تاريخ_الأوردر': 'يوم الأوردر', 'تاريخ_التأكيد': 'يوم التأكيد', 'المنتجات': 'المنتجات بأعدادها', 'العربون': 'العربون', 'المتبقي': 'المتبقي على العميل', 'إجمالي_الأوردر': 'إجمالي الأوردر',
    'طريقة_الدفع': 'طريقة دفع الأوردر', 'طرق_الدفع': 'طرق الدفع المتاحة', 'ميعاد_الشحن': 'ميعاد الشحن المتوقع', 'رقم_التتبع': 'رقم تتبع بوسطة', 'التأخير': 'متأخر / قابل للتأخير',
    'أرقام_الأوردرات': 'أرقام الأوردرات', 'إجمالي_القيمة': 'إجمالي قيمتهم', 'المتأخر': 'عدد المتأخر', 'القابل_للتأخير': 'عدد القابل للتأخير', 'المبتكرين': 'المبتكرين', 'أكتر_مبتكر': 'أكتر مبتكر عنده',
    'أرقام_الأوردرات_الفرعية': 'أرقام الأوردرات الفرعية', 'مستني_التبليغ': 'مستنيين تبليغ المبتكر', 'الرصيد': 'الرصيد', 'طلب_السحب': 'آخر طلب سحب', 'مبلغ_الطلب': 'مبلغ طلب السحب', 'حالة_الطلب': 'حالة طلب السحب',
    'نفد': 'عدد اللي نفد', 'باقي_قطعة': 'عدد اللي باقي منه قطعة', 'قرب_يخلص': 'عدد اللي قرب يخلص', 'المخزون': 'متاح / قرب يخلص / نفد',
  };
  Object.assign(VMEAN, { 'المحافظة': 'المحافظة اللي العميل كتبها (وبيسأله عليها لو ماكتبهاش)', 'سعر_الشحن': 'سعر الشحن المعتاد للمحافظة دي على الموقع', 'مدة_التوصيل': 'مدة تصنيع المنتج وتوصيله', 'العروض': 'اللي عليه خصم على الموقع دلوقتي' });
  Object.assign(VMEAN, { 'حالة_الشحن': 'مرحلة شحنة الأوردر', 'شركة_الشحن': 'شركة الشحن', 'لينك_التتبع': 'لينك تتبع الشحنة', 'أيام_في_المرحلة': 'بقالها قد إيه في المرحلة' });
  Object.assign(VMEAN, { 'حالة_الطلب': 'حالة الطلب (للمبتكر: طلب السحب)', 'رقم_الطلب': 'رقم الطلب', 'نوع_الطلب': 'نوع الطلب', 'حالة_الطلب_الفريق': 'حالة طلبه عند الفريق',
    'الحركات': 'عدد حركات حسابه', 'العرابين': 'العرابين اللي اتخصمت', 'المواصلات': 'المواصلات اللي اتخصمت', 'المفقودات': 'عدد القطع المفقودة', 'الأعضاء': 'أسامي الأعضاء',
    'الشهر': 'الشهر', 'حالة_الكشف': 'حالة كشف المرتبات (من غير مبالغ)', 'يوم_الصرف': 'يوم الصرف', 'عدد_الموظفين': 'عدد اللي على الكشف', 'الاشتراكات': 'أسامي الاشتراكات', 'أقرب_تجديد': 'أقرب اشتراك هيتجدد',
    'صرف_الإعلانات': 'صرف الإعلانات', 'المنصات': 'المنصات', 'الإيداع': 'اللي دخل', 'السحب': 'اللي طلع', 'الصافي': 'الصافي', 'رصيد_العهدة': 'رصيد عهدة التشغيل', 'آخر_حركة': 'آخر حركة على العهدة',
    'العملاء': 'أسامي أول عملاء (من غير تليفون)', 'أرقام_الطلبات': 'أرقام الطلبات', 'آخر_إشعار': 'آخر إشعار', 'أقدم_رسالة': 'أقدم رسالة مستنية', 'القنوات': 'القنوات', 'الملخص': 'الملخص',
    'المساعد_المختص': 'المساعد صاحب المعلومة', 'المنصات_الواقفة': 'المنصات اللي الربط بتاعها واقف', 'من_إمتى': 'من إمتى', 'المنصة_المربوطة': 'المنصة', 'حالة_الربط': 'حالة الربط',
    'اسم_الدور': 'الدور', 'الصلاحية': 'الصلاحية', 'التنبيه': 'التنبيه', 'العنصر': 'العنصر', 'المستلم': 'المستلم', 'القايمة': 'القايمة', 'العنصر_في_القايمة': 'العنصر في القايمة',
    'المساعد_المختار': 'المساعد', 'القاعدة': 'القاعدة', 'الإجراء': 'الإجراء السريع', 'يظهر_لمين': 'يظهر لمين', 'الجداد': 'العملاء الجداد', 'جيد': 'عدد «جيد»', 'متوسط': 'عدد «متوسط»', 'غير_جيد': 'عدد «غير جيد»',
    'تجميعات_مفتوحة': 'التجميعات المفتوحة', 'أوردرات_مستنية': 'أوردرات مستنية قطع', 'أرصدة_المبتكرين': 'أرصدة المبتكرين', 'طلبات_السحب': 'طلبات السحب', 'إجمالي_المصاريف': 'إجمالي المصاريف', 'أكبر_نوع': 'أكبر بند',
    'الحساب': 'الحساب', 'شركة_الشحن': 'شركة الشحن', 'متوسط_الأوردر': 'متوسط الأوردر' });
  const elVars = (it) => { if (!it || isGen(it)) return []; const k = it.to + '.' + it.el; return (it.kind === 'ask' ? AVAR[k + '.' + it.d] : it.kind === 'req' ? RVAR[k] : PVAR[k]) || []; };
  const varsFor = (it) => { const own = elVars(it); return own.concat((BASE_V[it.to] || []).filter((x) => !own.includes(x)), sheetOn(it) && !isGen(it) ? ['الملف'] : []); };
  const varPath = (it) => (isGen(it) ? 'عام' : it.kind === 'ask' ? ((askEl(it.to, it.el) || {}).n || '') + ' › ' + askDName(it.to, it.el, it.d) : it.kind === 'req' ? reqPath(it) : replyElName(it.to, it.el));
  /** The first {…} the text names that isn't the item's — else null. */
  const strayVar = (it, t) => { const ok = varsFor(it); for (const m of String(t || '').matchAll(/\{([^{}\n]{1,40})\}/g)) if (!ok.includes(m[1])) return m[1]; return null; };
  const SUGG = { price: ['بكام', 'سعر', 'تمن', 'كام', 'bkam'], size: ['مقاس', 'أبعاد', 'طول', 'سم'], colors: ['لون', 'ألوان', 'متاح بلون'], material: ['خامة', 'معمول من', 'خشب'], weight: ['وزن', 'تقيل', 'كام كيلو'], style: ['ستايل', 'شكل', 'موديل'], stock: ['متاح', 'موجود', 'خلص'], status: ['حالة', 'لسه', 'إيه الأخبار'], confirm: ['اتأكد', 'حوّلت'], shipping: ['التوصيل', 'الشحن', 'فين', 'بوسطة'], value: ['الإجمالي', 'الباقي', 'هدفع كام'], pay: ['أدفع إزاي', 'أحوّل', 'إنستاباي'], delay: ['متأخر', 'تأخير'], balance: ['رصيد', 'مستحقاتي'], withdraw: ['سحب', 'طلب السحب'], transfer: ['إمتى التحويل', 'اتحوّلي'], add: ['ضيف', 'إضافة', 'جديد'], edit: ['عدّل', 'تعديل', 'غيّر'], delete: ['امسح', 'احذف', 'شيل'] };
  const SUGG_EN = { price: ['price', 'how much', 'cost'], size: ['size', 'dimensions'], colors: ['color', 'colours'], material: ['material', 'made of'], weight: ['weight'], style: ['style'], stock: ['available', 'in stock'], status: ['status', 'where is my order'], shipping: ['shipping', 'delivery', 'tracking'], value: ['total', 'remaining'], pay: ['pay', 'payment', 'instapay'], delay: ['late', 'delayed'], balance: ['balance'], withdraw: ['withdraw'], transfer: ['transfer'], add: ['add', 'new'], edit: ['edit', 'change', 'update'], delete: ['delete', 'remove'], summary: ['summary'], sales: ['sales'] };
  const PRODUCTS = [
    { n: 'كرسي هزاز خيزران', 'السعر': '3,450 ج.م', 'المقاسات': '110 × 60 × 95 سم', 'الألوان': 'طبيعي · عسلي · أسود', 'الخامة': 'خيزران طبيعي وخشب زان', 'الوزن': '8 كيلو', 'الستايل': 'بوهيمي', 'المخزون': 'متاح، وفاضل منه 3' },
    { n: 'ترابيزة جانبية مكرمية', 'السعر': '1,250 ج.م', 'المقاسات': '45 × 45 × 55 سم', 'الألوان': 'أوف وايت · بيج', 'الخامة': 'خشب زان وحبل قطن', 'الوزن': '3 كيلو', 'الستايل': 'بوهيمي', 'المخزون': 'متاح' },
  ];
  const ORDERS = [
    { n: 'IB-183870', 'حالة_الأوردر': 'جاري التنفيذ', 'حالة_المنتجات': 'كرسي هزاز خيزران — قيد التنفيذ', 'تاريخ_التأكيد': '2 ديسمبر', 'ميعاد_الشحن': '9 ديسمبر', 'المنتجات': 'كرسي هزاز خيزران × 1', 'إجمالي_الأوردر': '4,200 ج.م', 'العربون': '500 ج.م', 'الباقي': '3,700 ج.م' },
    { n: 'IB-183912', 'حالة_الأوردر': 'جاهز للشحن', 'حالة_المنتجات': 'ترابيزة جانبية مكرمية — جاهز للشحن', 'تاريخ_التأكيد': '4 ديسمبر', 'ميعاد_الشحن': '6 ديسمبر', 'المنتجات': 'ترابيزة جانبية مكرمية × 2', 'إجمالي_الأوردر': '2,600 ج.م', 'العربون': '300 ج.م', 'الباقي': '2,300 ج.م' },
  ];
  const MAKER = { 'المبتكر': 'Art Craft', 'الأوردرات_الفرعية': '4', 'الجديد': '2', 'أرقام_الأوردرات': '4512، 4520', 'المتأخر': '1', 'أرقام_المتأخر': '4533', 'ميعاد_البيك_أب': 'الأحد 7 ديسمبر', 'الرصيد': '12,400 ج.م', 'طلب_السحب': '5,000 ج.م — مستني الموافقة', 'ميعاد_التحويل': 'يوم 1 و15 من كل شهر', 'منتج_المبتكر': 'فازة خزف مشغولة' };
  const MAKER_VAL = { price: '850 ج.م', stock: 'متاح، وفاضل منه 5' };
  MAKER['رقم_الطلب'] = 'TKT-0151'; MAKER['حالة_الطلب_الفريق'] = 'جاري العمل';
  Object.assign(MAKER, { 'نوع_الطلب': 'بلاغ مشكلة', 'الحركات': '3 حركات', 'العرابين': '1,500 ج.م', 'المواصلات': '300 ج.م', 'المفقودات': 'قطعة واحدة', 'الفترة': 'الشهر ده' });
  const MAKER_MORE = { 'القطع': '7 قطع', 'القابل_للتأخير': '2', 'المعلّق': '1,800 ج.م', 'مبلغ_الطلب': '5,000 ج.م', 'حالة_الطلب': 'مستني الموافقة', 'تاريخ_الطلب': '3 ديسمبر',
    'الوضع': 'جديد', 'المنتج': 'فازة خزف مشغولة', 'SKU': 'IBTART1043-BE', 'البراند': 'Art Craft', 'الحالة': 'نشط', 'المبلغ': '5,000 ج.م', 'المنتجات': 'فازة خزف مشغولة × 2', 'رقم_الأوردر_الفرعي': '4512' };
  // the team's answer per element › data type — the report's count and list, sample numbers
  const TEAM_S = {
    'daily.summary': { 'الأوردرات_الجديدة': '12', 'المتأخر': '6', 'القابل_للتأخير': '9', 'المستني_موافقتك': '2' },
    'orders.status': { 'العدد': '18', 'الوضع': 'جاري التنفيذ', 'أرقام_الأوردرات': '183870، 183912، 183925 +15', 'إجمالي_القيمة': '61,400 ج.م' },
    'orders.confirm': { 'العدد': '7', 'الوضع': 'مؤكد بعربون', 'أرقام_الأوردرات': '183870، 183912، 183925 +4', 'إجمالي_القيمة': '18,400 ج.م', 'العربون': '2,100 ج.م' },
    'orders.delay': { 'المتأخر': '6', 'القابل_للتأخير': '9', 'أرقام_الأوردرات': '183702، 183744، 183760 +3', 'المبتكرين': 'Art Craft · sala · Hand Made', 'أكتر_مبتكر': 'Art Craft (3)' },
    'orders.value': { 'العدد': '42', 'الوضع': 'أكبر من 2,000 ج.م', 'إجمالي_القيمة': '154,300 ج.م', 'متوسط_الأوردر': '3,674 ج.م' },
    'orders.ship': { 'العدد': '5', 'الوضع': 'خرجت للتوصيل', 'أرقام_الأوردرات': '183640، 183655 +3', 'شركة_الشحن': 'بوسطة' },
    'orders.shipping': { 'العدد': '9', 'الوضع': 'قيد الشحن', 'أرقام_الأوردرات': '183640، 183655 +7', 'شركة_الشحن': 'بوسطة' },
    'subs.status': { 'العدد': '14', 'الوضع': 'مفتوح', 'أرقام_الأوردرات_الفرعية': '4512، 4520، 4533 +11', 'المبتكرين': 'Art Craft · sala · Hand Made', 'مستني_التبليغ': '5' },
    'subs.delay': { 'المتأخر': '3', 'القابل_للتأخير': '4', 'أرقام_الأوردرات_الفرعية': '4533، 4541، 4550', 'المبتكرين': 'Art Craft · sala' },
    'products.update': { 'اتنشر': '12', 'اتعدّل': '5', 'مرتجع_مستني_الفحص': '2' },
    'products.stock': { 'نفد': '4', 'باقي_قطعة': '3', 'قرب_يخلص': '9', 'المنتجات': 'سلة راتان · فازة فخار · كرسي هزاز +6', 'الوضع': 'نفد' },
    'makers.making': { 'العدد': '11', 'الوضع': 'قيد التنفيذ', 'المبتكرين': 'Art Craft · sala · Hand Made', 'القطع': '27 قطعة' },
    'makers.accounts': { 'الرصيد': '12,400 ج.م', 'طلب_السحب': '5,000 ج.م', 'حالة_الطلب': 'مستني الموافقة' },
    'makers.label': { 'العدد': '4', 'الوضع': 'عنده تأخير', 'المبتكرين': 'Art Craft · sala · Hand Made · Nour' },
    'accounts.sales': { 'المبيعات_المكتملة': '184,500 ج.م', 'عدد_الأوردرات': '57', 'المرتجع': '6,200 ج.م' },
    'accounts.expenses': { 'إجمالي_المصاريف': '41,200 ج.م', 'أكبر_نوع': 'الإعلانات (18,000 ج.م)' },
    'accounts.makers': { 'أرصدة_المبتكرين': '96,300 ج.م', 'طلبات_السحب': '3 (14,500 ج.م)' },
    'accounts.actual': { 'الحساب': 'البنك الأهلي', 'الرصيد': '233,000 ج.م' },
    'inventory.gather': { 'تجميعات_مفتوحة': '4', 'أوردرات_مستنية': '3', 'القطع': '11 قطعة' },
    'inventory.lost': { 'المفقودات': '2', 'المبتكرين': 'sala · Nour' },
    'customers.all': { 'العدد': '1,716', 'الجداد': '84' },
    'customers.rating': { 'جيد': '312', 'متوسط': '41', 'غير_جيد': '9' },
    'tickets.kind': { 'المفتوحة': '3', 'المتأخرة': '1', 'المستنياك': '2', 'الوضع': 'طلبات جديدة' },
    'team.state': { 'الساعات': '142', 'المطلوب': '176', 'الغياب': 'يوم واحد' },
  };
  Object.assign(TEAM_S, {
    'orders.update': { 'العدد': '12', 'الوضع': 'أوردر جديد', 'أرقام_الأوردرات': '183930، 183931، 183934 +9' },
    'subs.update': { 'العدد': '5', 'الوضع': 'أوردر فرعي جديد', 'أرقام_الأوردرات_الفرعية': '4561، 4562 +3', 'المبتكرين': 'Art Craft · sala' },
    'makers.subs': { 'العدد': '6', 'الوضع': 'مؤكد جديد', 'المبتكرين': 'Art Craft · Hand Made', 'أرقام_الأوردرات_الفرعية': '4512، 4520 +4' },
    'makers.update': { 'العدد': '2', 'الوضع': 'إضافة مبتكر', 'المبتكرين': 'Nour · Clay Home' },
    'accounts.payroll': { 'الشهر': 'ديسمبر', 'حالة_الكشف': 'مفتوح — لسه ما اتحوّلش', 'يوم_الصرف': '28', 'عدد_الموظفين': '9' },
    'accounts.subs': { 'العدد': '11', 'الوضع': 'قبل التجديد', 'الاشتراكات': 'Canva · Google Workspace · Shopify Apps', 'أقرب_تجديد': 'Canva — 14 ديسمبر', 'إجمالي_القيمة': '108,643 ج.م' },
    'accounts.ads': { 'صرف_الإعلانات': '18,000 ج.م', 'المنصات': 'ميتا' },
    'accounts.summary': { 'الإيداع': '96,000 ج.م', 'السحب': '58,400 ج.م', 'الصافي': '37,600 ج.م' },
    'custody.balance': { 'رصيد_العهدة': '4,250 ج.م', 'آخر_حركة': 'سحب 600 ج.م مواصلات — امبارح', 'الوضع': 'سحب' },
    'tickets.update': { 'العدد': '4', 'الوضع': 'تم الحل', 'أرقام_الطلبات': 'TKT-0140، TKT-0143 +2' },
    'team.update': { 'العدد': '6', 'الوضع': 'تسجيل الحضور', 'الأعضاء': 'أحمد · سارة · كريم +3' },
    'mine.personal': { 'العدد': '2', 'الوضع': 'ملاحظة من المدير', 'آخر_إشعار': 'ملاحظة من مريم — امبارح' },
    'messages.customers': { 'العدد': '7', 'الوضع': 'في انتظار الرد', 'أقدم_رسالة': 'ساعتين', 'القنوات': 'واتساب · ماسنجر · إنستجرام' },
    'messages.vendors': { 'العدد': '3', 'الوضع': 'رسايل جديدة', 'أقدم_رسالة': '40 دقيقة' },
    'messages.comments': { 'العدد': '12', 'الوضع': 'تعليقات جديدة', 'المنصات': 'فيسبوك · إنستجرام', 'أقدم_رسالة': '3 ساعات' },
    'ai.info': { 'الوضع': 'آخر التريندات', 'الملخص': '3 تريندات جديدة — ديكور بوهيمي وإضاءة دافية', 'المساعد_المختص': 'الديزاينر' },
    'ai.update': { 'العدد': '3', 'الوضع': 'إضافة قاعدة', 'المساعد_المختص': 'التشغيل الذكي' },
    'system.links': { 'المنصات_الواقفة': 'واتساب 2 (المبتكرين)', 'الوضع': 'ربط منصة وقف', 'من_إمتى': 'امبارح 7:45 م' },
  });
  // (the customers' report types — one sample each, a few first names only)
  [['chans', 'إنستجرام'], ['stages', 'عميل متكرر'], ['total', 'أكبر من 5,000 ج.م'], ['orders', 'أكبر من 2 أوردر'], ['stars', 'من 4 إلى 5'], ['team', 'من 3 إلى 4'], ['last_order', 'من 30 يوم أو أكتر'], ['last_active', 'خلال آخر 30 يوم'], ['pay', 'نقدًا عند الاستلام'], ['confirm', 'بعربون']]
    .forEach(([d, m], i) => { TEAM_S['customers.' + d] = { 'العدد': String([214, 96, 38, 121, 412, 57, 640, 388, 1102, 503][i]), 'الوضع': m, 'العملاء': 'منى · كريم · سارة +…' }; });
  TEAM_S['orders.shipping']['الوضع'] = 'جاهز للشحن ومااتبعتش لبوسطة'; TEAM_S['makers.making']['الوضع'] = 'أوردرات متأخرة';
  const REQ_S = { 'الموظف': 'سارة', 'الدور_الجديد': 'خدمة العملاء', 'المستوى': 'موظف', 'النوع': 'المصاريف', 'الحساب': 'الخزنة', 'المستفيد': 'Hand Made', 'القسم': 'ديكور', 'القسم_الأب': 'المنزل',
    'العميل': 'منى', 'المحافظة': 'القاهرة', 'نوع_الطلب': 'إجازة', 'من': '8 ديسمبر', 'لحد': '10 ديسمبر', 'المدة': '3 أيام', 'المكان': 'T — تجميع', 'الحالة': 'متاح للبيع', 'البراند': 'Art Craft',
    'الإعداد': 'مهلة الموافقة', 'القيمة_الجديدة': '15 دقيقة', 'المنصة_المربوطة': 'Meta (ماسنجر وإنستجرام)', 'حالة_الربط': 'مربوط', 'اسم_الدور': 'المحتوى', 'الصلاحية': 'المنتجات — عرض بس',
    'التنبيه': 'أوردرات متأخرة', 'العنصر': 'الأوردرات الرئيسية', 'المستلم': 'العمليات والشحن', 'القايمة': 'أسباب الإلغاء', 'العنصر_في_القايمة': 'العميل غيّر رأيه', 'المساعد_المختار': 'التشغيل الذكي', 'القاعدة': 'ماتردش على أوردر ملغي', 'الإجراء': 'أوردرات متأخرة', 'يظهر_لمين': 'العمليات والشحن', 'الكامبين': 'عروض الشتا', 'المنصة': 'إنستجرام', 'الميعاد': 'الخميس 8 م', 'المبلغ': '1,200 ج.م', 'المنتجات': 'كرسي هزاز خيزران × 1', 'إجمالي_الأوردر': '4,200 ج.م' };
  const MEMBER = { 'رقم_الطلب': 'TKT-0149', 'نوع_الطلب': 'مشكلة عميل', 'حالة_الطلب': 'جاري العمل', 'العضو': 'أحمد', 'الدور': 'العمليات والشحن', 'المدير': 'مريم', 'المنتج': 'كرسي هزاز خيزران', 'SKU': 'IBTART0999-NA', 'رقم_الأوردر': 'IB-183870', 'رقم_الأوردر_الفرعي': '4512', 'المبتكر': 'Art Craft', 'الفترة': 'الشهر ده' };
  // a team's inquiry: the report it reads (title, summary, its sheet's name)
  const REPORT = {
    'daily:summary': ['ملخص اليوم', '12 أوردر جديد · 6 متأخرين · 2 ردود آلية مستنية موافقتك', ''],
    'orders:delay': ['الأوردرات الرئيسية › حالة التأخير', '6 أوردرات متأخرة عند 4 مبتكرين — أكترهم Art Craft (3)، و9 قابلين للتأخير', 'الأوردرات-المتأخرة.xlsx'],
    'subs:status': ['الأوردرات الفرعية › حالة الأوردر الفرعي', '14 أوردر فرعي مفتوح · 3 متأخرين · 5 مستنيين تبليغ', 'الأوردرات-الفرعية.xlsx'],
    'products:stock': ['المنتجات › الكمية المتوفرة', '4 منتجات كميتها نفدت · 3 باقي منها قطعة · 9 باقي منها 3 أو أقل', 'الكمية-المتوفرة.xlsx'],
    'products:update': ['المنتجات › تحديث', '12 منتج اتنشر · 5 اتعدلوا · 2 مرتجع مستنيين الفحص', 'تحديثات-المنتجات.xlsx'],
    'makers:accounts': ['المبتكرين › حسابات المبتكر', 'رصيد Art Craft 12,400 ج.م، وآخر طلب سحب 5,000 ج.م مستني الموافقة', 'المبتكرين.xlsx'],
    'accounts:sales': ['الحسابات › مبيعات', 'المبيعات المكتملة 184,500 ج.م · المصاريف 41,200 ج.م', 'الحسابات.xlsx'],
    'tickets:kind': ['طلبات الفريق › النوع', '3 طلبات مفتوحة لدورك (1 متأخر) · 2 ردود آلية مستنياك', ''],
    'team:state': ['أعضاء الفريق › حالة', '142 ساعة الشهر ده من 176 — فاتك يوم واحد', ''],
  };
  // v22c (Safwat 5 Dec — «في الاستسارات للفريق و البتكرين خلي السيستم دايما يخير المستخدم محتاج شيت او لا و بنآد علي اختاروا السيستم يحول
  // المعلومات جوه الشيت»): after every answer to a member's or a maker's inquiry «محتاج المعلومات دي في شيت؟» — «أيوه» = the same
  // information in an Excel sheet (the asker's own data, by his role's permissions — no phones, no addresses), «لأ» = that's it
  const sheetOn = (it) => !!it && it.kind === 'ask' && (it.to === 'team' || it.to === 'makers');
  const SHEETS = {
    'team:daily:summary': ['ملخص-اليوم.xlsx', ['البند', 'العدد'], [['أوردرات جديدة', '12'], ['أوردرات متأخرة', '6'], ['قابلة للتأخير', '9'], ['مستنية موافقتك', '2']]],
    'team:orders:delay': ['الأوردرات-المتأخرة.xlsx', ['رقم الأوردر', 'المبتكر', 'الحالة', 'من كام يوم'], [['IB-183870', 'Art Craft', 'متأخر', '3'], ['IB-183871', 'Art Craft', 'متأخر', '2'], ['IB-183902', 'Wood Lab', 'قابل للتأخير', '—']]],
    'team:subs:status': ['الأوردرات-الفرعية.xlsx', ['الأوردر الفرعي', 'المبتكر', 'حالة المنتج', 'تاريخ التبليغ'], [['4512', 'Art Craft', 'قيد التنفيذ', '2 ديسمبر'], ['4519', 'Wood Lab', 'مؤكد', '—'], ['4523', 'Clay Home', 'قيد التنفيذ', '1 ديسمبر']]],
    'team:products:stock': ['الكمية-المتوفرة.xlsx', ['المنتج', 'SKU', 'الكمية', 'الوضع'], [['كرسي هزاز خيزران', 'IBTART0999-NA', '0', 'نفد'], ['سلة خوص كبيرة', 'IBTART1004-BE', '1', 'باقي قطعة'], ['فازة فخار', 'IBTCLA1010-TE', '3', 'قرب يخلص']]],
    'team:products:update': ['تحديثات-المنتجات.xlsx', ['المنتج', 'SKU', 'التحديث', 'إمتى'], [['كرسي هزاز خيزران', 'IBTART0999-NA', 'اتعدّل السعر', 'النهارده'], ['سلة خوص كبيرة', 'IBTART1004-BE', 'اتنشر', 'إمبارح'], ['فازة فخار', 'IBTCLA1010-TE', 'مرتجع مستني الفحص', 'إمبارح']]],
    'team:makers:accounts': ['حسابات-المبتكرين.xlsx', ['المبتكر', 'الرصيد', 'طلب السحب', 'حالة الطلب'], [['Art Craft', '12,400 ج.م', '5,000 ج.م', 'مستني الموافقة'], ['Wood Lab', '8,150 ج.م', '—', '—'], ['Clay Home', '3,900 ج.م', '3,900 ج.م', 'تم الدفع']]],
    'team:accounts:sales': ['المبيعات.xlsx', ['اليوم', 'المبيعات المكتملة', 'عدد الأوردرات', 'المرتجع'], [['1 ديسمبر', '24,300 ج.م', '9', '1'], ['2 ديسمبر', '31,050 ج.م', '12', '0'], ['3 ديسمبر', '18,900 ج.م', '7', '2']]],
    'team:tickets:kind': ['طلباتي.xlsx', ['رقم الطلب', 'النوع', 'الحالة', 'من'], [['TKT-0141', 'مشكلة عميل', 'مفتوح', 'منى'], ['TKT-0144', 'مشكلة مبتكر', 'متأخر', 'سارة'], ['TKT-0150', 'طلب خاص', 'مفتوح', 'كريم']]],
    'team:team:state': ['حضوري.xlsx', ['اليوم', 'الدخول', 'الخروج', 'الساعات'], [['الأحد', '9:05 ص', '5:10 م', '8:05'], ['الاتنين', '9:00 ص', '5:00 م', '8:00'], ['التلات', 'إجازة', '—', '—']]],
    'team:products:details': ['سعر-المنتج.xlsx', ['المنتج', 'SKU', 'السعر', 'سعر المبتكر'], [['كرسي هزاز خيزران', 'IBTART0999-NA', '3,450 ج.م', '2,700 ج.م']]],
    'makers:subs:status': ['أوردراتي-الجديدة.xlsx', ['الأوردر الفرعي', 'المنتج', 'القطع', 'الحالة'], [['4512', 'كرسي هزاز خيزران', '1', 'مؤكد'], ['4519', 'سلة خوص كبيرة', '2', 'مؤكد'], ['4523', 'رف حيطة خشب', '1', 'قيد التنفيذ']]],
    'makers:subs:delay': ['أوردراتي-المتأخرة.xlsx', ['الأوردر الفرعي', 'المنتج', 'الحالة', 'من كام يوم'], [['4512', 'كرسي هزاز خيزران', 'متأخر', '3'], ['4498', 'رف حيطة خشب', 'قابل للتأخير', '—']]],
    'makers:subs:shipping': ['البيك-أب.xlsx', ['الأوردر الفرعي', 'المنتج', 'القطع', 'ميعاد البيك أب'], [['4512', 'كرسي هزاز خيزران', '1', 'الخميس 12 م'], ['4519', 'سلة خوص كبيرة', '2', 'الخميس 12 م']]],
    'makers:accounts:balance': ['رصيدي.xlsx', ['البند', 'المبلغ'], [['الرصيد', '12,400 ج.م'], ['المعلّق', '2,100 ج.م'], ['آخر تحويل', '5,000 ج.م']]],
    'makers:accounts:withdraw': ['طلبات-السحب.xlsx', ['التاريخ', 'المبلغ', 'الحالة'], [['2 ديسمبر', '5,000 ج.م', 'مستني الموافقة'], ['15 نوفمبر', '4,200 ج.م', 'تم الدفع']]],
    'makers:accounts:transfer': ['مواعيد-التحويل.xlsx', ['الميعاد', 'المبلغ'], [['الخميس 10 ديسمبر', '5,000 ج.م']]],
    'makers:products:details': ['منتجاتي.xlsx', ['المنتج', 'SKU', 'سعر المبتكر', 'سعر البيع'], [['كرسي هزاز خيزران', 'IBTART0999-NA', '2,700 ج.م', '3,450 ج.م'], ['سلة خوص كبيرة', 'IBTART1004-BE', '950 ج.م', '1,290 ج.م']]],
  };
  // a new inquiry the list above doesn't know: named by its element › data type, its own variables as the columns, one row of values
  function sheetOf(it) {
    const x = SHEETS[it.to + ':' + it.el + ':' + it.d]; if (x) return { name: x[0], cols: x[1], rows: x[2] };
    const e = askEl(it.to, it.el); const dn = e && ((e.d || []).find((y) => y[0] === it.d) || [])[1];
    const v = sampleVars(it.to, it); const cols = elVars(it).filter((k) => !/^(الوضع|الاختيار|الفترة)$/.test(k)).slice(0, 5);
    return { name: String(((e && e.n) || 'التقرير') + (dn ? ' ' + dn : '')).replace(/\s+/g, '-') + '.xlsx', cols: cols.map((k) => k.replace(/_/g, ' ')), rows: [cols.map((k) => String(v[k] != null ? v[k] : '—'))] };
  }
  // the line under the answer in the form (the general one: the inquiry he picks answers, then the same question)
  const sheetNote = (x) => (x.kind === 'ask' && (x.to === 'team' || x.to === 'makers') ? h('p', { class: 'arx-policy', 'data-ar-sheet': x.gen ? 'gen' : sheetOf(x).name }, Icon('sheet', 'sm'),
    h('span', null, x.gen ? 'بعد الجواب (من الاستفسار اللي اختاره) بيسأله دايمًا «محتاج المعلومات دي في شيت؟» — ولو «أيوه» بتوصله في شيت Excel.'
      : 'بعد الجواب بيسأله دايمًا «محتاج المعلومات دي في شيت؟» — ولو «أيوه» بتوصله في شيت «' + sheetOf(x).name + '»: ' + sheetOf(x).cols.join(' · ') + '.')) : null);
  const SHEET_ASK = ['محتاج المعلومات دي في شيت؟', 'Need this in a sheet?'];
  const SHEET_YES = ['أيوه، ابعتها شيت', 'Yes, send the sheet']; const SHEET_NO = ['لأ، كده تمام', 'No, thanks'];
  // the sheet in the chat: a file card with its columns and its first rows
  const fileCard = (x) => h('div', { class: 'ar-file', 'data-ar-file': x.name }, h('div', { class: 'ar-file-h' }, h('span', { class: 'ar-file-ic', 'aria-hidden': 'true' }, Icon('sheet', 'sm')),
    h('span', { class: 'ar-file-n' }, h('b', { dir: 'auto' }, x.name), h('small', null, 'Excel · ' + x.rows.length + (x.rows.length === 1 ? ' صف' : ' صفوف')))),
    h('div', { class: 'ar-file-t' }, h('table', null, h('thead', null, h('tr', null, x.cols.map((k) => h('th', null, k)))), h('tbody', null, x.rows.slice(0, 4).map((r) => h('tr', null, r.map((v) => h('td', null, h('bdi', null, v)))))))));
  // a request's steps on WhatsApp — the system's own chat flow for it (IBChatFlow), then a summary with «تأكيد»
  const STEPS = {
    team: {
      'add.product': ['الطريقة: شيت جاهز · صور · داتا', 'النوع والمبتكر', 'الملفات', 'مراجعة البيانات والأسعار'],
      'edit.product': ['المنتج: SKU أو الاسم (أكتر من واحد ينفع)', 'تعدّل إيه: السعر · الحالة · القسم · الاسم', 'القيمة الجديدة'],
      'delete.product': ['المنتج: SKU', 'اسمه وصورته للتأكد'],
      'add.order': ['العميل: الاسم والرقم', 'المنتجات: SKU والكمية', 'العنوان والشحن والعربون'],
      'edit.order': ['رقم الأوردر', 'تعدّل إيه: الحالة · التأكيد · العنوان · العربون', 'القيمة الجديدة'],
      'delete.order': ['رقم الأوردر', 'سبب المسح'],
      'edit.sub': ['رقم الأوردر الفرعي', 'تعدّل إيه: حالة المنتج · تاريخ التبليغ · الكمية', 'القيمة الجديدة'],
      'add.member': ['الاسم', 'الإيميل والموبايل', 'الدور والمستوى', 'المدير المباشر'],
      'add.hr': ['نوع الطلب: إجازة · سلفة · شغل عن بُعد', 'الأيام أو المبلغ'],
      'add.money': ['نوع الحركة: مصروف · حركة على حساب مبتكر', 'المبلغ والحساب', 'المستفيد'],
    },
    customers: { 'add.order': ['المنتج: اسمه أو لينكه أو صورته', 'اللون والمقاس والكمية', 'الاسم والعنوان', 'طريقة الدفع'], 'add.sub': ['رقم الأوردر اللي هتزوّد عليه', 'المنتج: اسمه أو لينكه أو صورته', 'اللون والمقاس والكمية'],
      'edit.product': ['رقم الأوردر', 'المنتج', 'تعدّل إيه: المقاس · اللون · الكمية', 'القيمة الجديدة'], 'edit.order': ['رقم الأوردر (لو عنده أكتر من واحد)', 'تعدّل إيه في الأوردر', 'القيمة الجديدة'], 'edit.sub': ['رقم الأوردر', 'منتجات نفس المبتكر', 'تعدّل إيه', 'القيمة الجديدة'],
      'cancel.product': ['رقم الأوردر', 'المنتج اللي هيتلغي', 'السبب'], 'cancel.order': ['رقم الأوردر', 'السبب'], 'cancel.sub': ['رقم الأوردر', 'منتجات نفس المبتكر اللي هتتلغي', 'السبب'],
      'return.order': ['رقم الأوردر', 'السبب', 'صور المنتجات (لو فيه)'], 'return.sub': ['رقم الأوردر', 'منتجات نفس المبتكر اللي هترجع', 'السبب', 'صورة (لو فيه)'], 'return.product': ['رقم الأوردر', 'المنتج اللي هيرجع', 'السبب', 'صورة المنتج (لو فيه)'],
      'exchange.product': ['رقم الأوردر', 'المنتج', 'عايز تبدّله بإيه: مقاس · لون · منتج تاني'], 'exchange.order': ['رقم الأوردر', 'عايز تبدّل إيه وبإيه'], 'exchange.sub': ['رقم الأوردر', 'منتجات نفس المبتكر', 'عايز تبدّلهم بإيه'],
      'damaged.product': ['رقم الأوردر', 'المنتج', 'صورة التلف'], 'damaged.order': ['رقم الأوردر', 'صور التلف'], 'damaged.sub': ['رقم الأوردر', 'منتجات نفس المبتكر', 'صور التلف'],
      'problem.order': ['رقم الأوردر (لو فيه)', 'المشكلة إيه', 'صورة (لو فيه)'], 'problem.sub': ['رقم الأوردر', 'منتجات نفس المبتكر', 'المشكلة إيه', 'صورة (لو فيه)'], 'problem.product': ['رقم الأوردر', 'المنتج', 'المشكلة إيه', 'صورة (لو فيه)'],
      'profile.phone': ['الرقم الجديد'], 'profile.address': ['رقم الأوردر (لو عنده أكتر من واحد)', 'العنوان الجديد', 'المحافظة والمنطقة'], 'profile.pay': ['رقم الأوردر (لو عنده أكتر من واحد)', 'طريقة الدفع الجديدة: إنستاباي · فودافون كاش · عند الاستلام'] },
    makers: { 'add.withdraw': ['المبلغ (لحد رصيدك)', 'التحويل على حسابك البنكي المسجّل'], 'add.product': ['الصور أو الشيت', 'الأسعار'], 'edit.product': ['المنتج: SKU أو الاسم', 'تعدّل إيه: السعر · الحالة', 'القيمة الجديدة'], 'edit.sub': ['رقم الأوردر الفرعي', 'بوليصة ولا بيك أب'], 'edit.maker': ['تعدّل إيه: الحساب البنكي · الرقم · العنوان', 'القيمة الجديدة'] },
  };
  Object.assign(STEPS.team, { 'add.maker': ['الاسم والبراند', 'التواصل والعنوان', 'العمولة والفئات', 'الحساب البنكي (اختياري)'], 'edit.maker': ['المبتكر', 'تعدّل إيه: التواصل · العنوان · الحالة · العمولة', 'القيمة الجديدة'],
    'add.design': ['الكامبين: الفكرة والمنتجات', 'المنصة والمقاس', 'الميعاد'], 'add.customer': ['الاسم', 'الرقم', 'المحافظة'], 'add.setting': ['القسم: الموارد البشرية · المخزن · الحسابات · الأوراق', 'البيانات'], 'edit.setting': ['الإعداد', 'قيمته دلوقتي', 'القيمة الجديدة'],
    'add.role': ['اسم الدور', 'الصلاحيات بالمستوى'], 'edit.role': ['الدور والمستوى', 'الصلاحية', 'مسموح · عرض بس · غير مسموح'], 'add.alert': ['العنصر › نوع البيانات › الوضع', 'المستلم والمستوى', 'وقت الإرسال والقنوات'], 'edit.alert': ['التنبيه', 'تعدّل إيه', 'القيمة الجديدة'], 'delete.alert': ['التنبيه', 'ملخصه للتأكيد'],
    'add.list': ['القايمة', 'العنصر الجديد'], 'edit.list': ['القايمة', 'العنصر', 'الاسم الجديد'], 'delete.list': ['القايمة', 'العنصر'], 'add.ai': ['قاعدة · سكيل · مساعد', 'المساعد', 'النص'], 'edit.ai': ['المساعد', 'تعدّل إيه: القواعد · السكيلز · المخ · المصادر', 'القيمة الجديدة'], 'delete.ai': ['المساعد', 'القاعدة أو السكيل'],
    'add.quick': ['الاسم واللينك', 'يظهر لمين'], 'edit.quick': ['الإجراء', 'تعدّل إيه'], 'delete.quick': ['الإجراء', 'ملخصه للتأكيد'] });
  Object.assign(STEPS.makers, { 'delete.product': ['المنتج: SKU أو الاسم', 'السبب'], 'add.problem': ['المشكلة في إيه: أوردر · بوليصة · بيك أب · حساب', 'رقم الأوردر الفرعي (لو فيه)', 'صورة (لو فيه)'] });
  const stepsOf = (it) => {
    if (!it || it.kind !== 'req' || it.gen) return null;
    const s = ((STEPS[it.to] || {})[it.d + '.' + it.el] || ['التفاصيل: ' + reqElName(it.el, it.to)]).slice();
    s.push('ملخص و«تأكيد» — ' + (it.to === 'team' ? (apprOn(it) ? 'بموافقة ' + whoText(it) : 'وبيتنفّذ على طول بصلاحيات دوره') : (apprOn(it) ? 'بموافقة ' + whoText(it) + ' وبعدها ' : '') + 'بيتفتح طلب لـ «' + it.team + '»'));
    return s;
  };
  // the summary he confirms (the system popup's place) and what comes back
  const CONFIRM = {
    'team:add.product': 'هترفع 3 منتجات لـ Art Craft مسودة على الموقع — البيانات والأسعار اتراجعت. أأكّد؟',
    'team:edit.product': 'هتعدّل سعر «كرسي هزاز خيزران» (IBTART0999-NA) من 3,450 ج.م لـ 3,250 ج.م. أأكّد؟',
    'team:delete.product': 'هتمسح «كرسي هزاز خيزران» (IBTART0999-NA) — بيروح سلة مهملات الموقع. أأكّد؟',
    'team:add.order': 'أوردر جديد لـ «منى أحمد»: كرسي هزاز خيزران × 1 · العربون 500 ج.م. أأكّد؟',
    'team:edit.order': 'هتغيّر حالة الأوردر IB-183870 من «جاري التنفيذ» لـ «جاهز للشحن». أأكّد؟',
    'team:delete.order': 'هتمسح الأوردر IB-183870 بسبب «طلب مكرر» — بيتلغي الأول وبيروح سلة مهملات الموقع. أأكّد؟',
    'team:edit.sub': 'هتغيّر حالة منتجات الأوردر الفرعي 4512 لـ «قيد التنفيذ» وتاريخ التبليغ النهارده. أأكّد؟',
    'team:add.member': 'هتضيف «سارة محمود» — خدمة العملاء · موظف، ومديرها المباشر «مريم». هيتعملها حساب ويتبعتلها إيميل تعمل منه الباسورد. أأكّد؟',
    'team:add.hr': 'طلب إجازة يومين (10 و11 ديسمبر) — بيروح لمديرك «مريم». أأكّد؟',
    'team:add.money': 'مصروف 1,500 ج.م «كهربا المخزن» من «الخزنة». أأكّد؟',
    'customers:add.order': 'طلبك: كرسي هزاز خيزران × 1 · طبيعي — لـ منى أحمد في مدينة نصر، والدفع عند الاستلام. أبعته للفريق؟',
    'customers:add.sub': 'هنزوّد «ترابيزة جانبية مكرمية» × 1 على أوردرك IB-183870. أبعته للفريق يراجعه؟',
    'customers:edit.product': 'هنغيّر لون «كرسي هزاز خيزران» في أوردرك IB-183870 لـ «عسلي». أبعته للفريق يراجعه؟',
    'customers:cancel.order': 'هنبعت للفريق إلغاء أوردرك IB-183912 بسبب «اتأخر عليا». أبعته؟',
    'customers:cancel.product': 'هنلغي «ترابيزة جانبية مكرمية» من أوردرك IB-183912 بسبب «مش محتاجها». أبعته للفريق؟',
    'customers:return.product': 'طلب مرتجع لـ «كرسي هزاز خيزران» من أوردرك IB-183870 — السبب «المقاس مش مناسب». أبعته للفريق يراجعه؟',
    'customers:return.order': 'طلب مرتجع لأوردرك IB-183870 كله — السبب «مش زي الصورة». أبعته للفريق يراجعه؟',
    'customers:exchange.product': 'هتبدّل «كرسي هزاز خيزران» في أوردرك IB-183870 باللون «عسلي». أبعته للفريق يراجعه؟',
    'customers:damaged.product': 'بلاغ منتج تالف: «كرسي هزاز خيزران» من أوردرك IB-183870، والصورة مرفقة. أبعته للفريق يراجعه؟',
    'customers:problem.order': 'مشكلتك في أوردر IB-183870: «المنتج مش شبه الصورة». أبعتها للفريق يراجعها؟',
    'customers:profile.phone': 'هنغيّر رقمك اللي بنكلّمك عليه لـ 01098765432. أبعته؟',
    'customers:profile.address': 'هنغيّر عنوان أوردرك IB-183870 لـ «12 شارع مكرم عبيد، مدينة نصر — القاهرة». أبعته للفريق؟',
    'customers:profile.pay': 'هنغيّر طريقة دفع أوردرك IB-183870 لـ «إنستاباي». أبعته للفريق؟',
    'makers:add.withdraw': 'طلب سحب 5,000 ج.م من رصيدك (12,400 ج.م) على حسابك البنكي المسجّل. أبعته لـ «الحسابات» يوافقوا؟',
    'makers:add.product': 'هتبعت 4 صور و«شيت أسعار» لفريق متابعة المبتكرين يراجعوهم ويرفعوهم. أبعته؟',
    'makers:edit.product': 'هتطلب تغيير سعر «فازة خزف مشغولة» من 850 لـ 900 ج.م. أبعته للفريق؟',
    'makers:edit.sub': 'هتطلب بيك أب للأوردر الفرعي 4512. أبعته لفريق العمليات؟',
    'makers:edit.maker': 'هتطلب تغيير رقم موبايلك لـ 01012345678. أبعته للفريق؟',
  };
  const confirmOf = (it) => CONFIRM[it.to + ':' + it.d + '.' + it.el] || (it.to === 'team' ? 'هنفّذ «' + it.name + '». أأكّد؟' : 'هبعت «' + (it.name || reqName(it.d, it.el, it.to)) + '» للفريق يراجعه. أبعته؟');
  const DONE = { add: 'اتضاف ✓', edit: 'اتعدّل ✓', delete: 'اتمسح ✓' };
  const STEP_SAY = { 'team:add.product': 'شيت جاهز · Simple · Art Craft — 📎 منتجات.xlsx', 'team:edit.product': 'IBTART0999-NA · السعر · 3250', 'team:delete.product': 'IBTART0999-NA', 'team:add.order': 'منى أحمد ورقمها · IBTART0999-NA × 1', 'team:edit.order': 'IB-183870 · الحالة · جاهز للشحن', 'team:delete.order': 'IB-183870 · طلب مكرر', 'team:edit.sub': '4512 · حالة المنتج · قيد التنفيذ', 'team:add.member': 'سارة محمود · sara@… · خدمة العملاء · موظف · مريم', 'team:add.hr': 'إجازة · 10 و11 ديسمبر', 'team:add.money': 'مصروف · 1500 · الخزنة · كهربا المخزن',
    'customers:add.order': 'الكرسي الهزاز · طبيعي · 1 · مدينة نصر · عند الاستلام', 'customers:add.sub': 'IB-183870 · الترابيزة المكرمية · 1', 'customers:edit.product': 'IB-183870 · الكرسي الهزاز · اللون · عسلي', 'customers:cancel.order': 'IB-183912 · اتأخر عليا', 'customers:cancel.product': 'IB-183912 · الترابيزة · مش محتاجها', 'customers:return.product': 'IB-183870 · الكرسي الهزاز · المقاس مش مناسب', 'customers:return.order': 'IB-183870 · مش زي الصورة', 'customers:exchange.product': 'IB-183870 · الكرسي الهزاز · عسلي', 'customers:damaged.product': 'IB-183870 · الكرسي الهزاز · 📎 صورة', 'customers:problem.order': 'IB-183870 · المنتج مش شبه الصورة', 'customers:profile.phone': '01098765432', 'customers:profile.address': '12 شارع مكرم عبيد، مدينة نصر', 'customers:profile.pay': 'IB-183870 · إنستاباي', 'makers:add.withdraw': '5000 · الحساب البنكي', 'makers:add.product': '📎 4 صور · شيت أسعار', 'makers:edit.product': 'فازة خزف مشغولة · السعر · 900', 'makers:edit.sub': '4512 · بيك أب', 'makers:edit.maker': 'الموبايل · 01012345678' };

  // ------------------------------------------------------------------ «اكتب بالذكاء الاصطناعي» — the words and the whole answer
  // (Safwat 5 Dec — «خلي فيه امكانية لاضافة الكلمات المفتاحية و الجواب كامل بالذكاء الاصطناعي»). The real writer is ai-content on the
  // server with the item's own catalogue (element › data type · request · the reply's name) and the audience's variables only, and it
  // gets the other replies' words so it never writes one they answer by. It never writes a business fact the system has not — it leaves
  // it between [ ] and the form will not save until it is filled. Here the prototype writes locally from these lists — no model is called.
  const AI_KW = {
    price: [['بكام', 'سعره كام', 'السعر', 'تمنه', 'بكم', 'الاسعار'], ['price', 'how much', 'cost', 'bkam', 'kam el se3r']],
    size: [['مقاسه', 'المقاسات', 'أبعاده', 'طوله كام', 'عرضه كام', 'كام سم'], ['size', 'sizes', 'dimensions', 'how big', 'ma2as']],
    colors: [['ألوانه', 'متاح بلون', 'فيه لون تاني', 'الألوان المتاحة', 'لونه'], ['color', 'colors', 'colour', 'other colors', 'alwan']],
    material: [['خامته', 'معمول من إيه', 'خامة', 'نوع الخشب', 'نوع القماش'], ['material', 'made of', 'fabric', 'wood']],
    weight: [['وزنه', 'تقيل', 'كام كيلو', 'خفيف'], ['weight', 'how heavy', 'kg']],
    style: [['ستايله', 'شكله', 'موديله', 'يليق على'], ['style', 'design', 'look']],
    stock: [['متاح', 'موجود', 'لسه موجود', 'خلص', 'فيه منه'], ['available', 'in stock', 'out of stock', 'still available']],
    status: [['أوردري فين', 'حالة الأوردر', 'لسه موصلش', 'إيه الأخبار', 'وصل لفين', 'طلبي'], ['order status', 'where is my order', 'my order', 'tracking', 'ordary fen']],
    confirm: [['اتأكد', 'أكدتوا', 'الأوردر اتأكد', 'حولت العربون'], ['confirmed', 'confirmation', 'is it confirmed']],
    shipping: [['التوصيل', 'الشحن', 'هيوصل إمتى', 'مصاريف الشحن', 'بوسطة', 'المندوب'], ['shipping', 'delivery', 'when will it arrive', 'shipping fees', 'courier']],
    value: [['الإجمالي', 'الباقي كام', 'هدفع كام', 'الحساب كام', 'المتبقي'], ['total', 'remaining', 'how much left', 'balance due']],
    pay: [['أدفع إزاي', 'طرق الدفع', 'إنستاباي', 'فودافون كاش', 'الدفع عند الاستلام'], ['payment', 'how to pay', 'instapay', 'vodafone cash', 'cash on delivery']],
    delay: [['متأخر', 'اتأخر ليه', 'تأخير', 'لسه مخلصش', 'ليه لسه'], ['late', 'delayed', 'delay', 'why late']],
    balance: [['رصيدي', 'مستحقاتي', 'ليا كام', 'حسابي'], ['balance', 'my dues', 'my account']],
    withdraw: [['طلب السحب', 'عايز أسحب', 'سحب الفلوس', 'أسحب'], ['withdraw', 'payout', 'withdrawal']],
    transfer: [['إمتى التحويل', 'هتحولوا إمتى', 'ميعاد التحويل', 'اتحوّلي'], ['transfer', 'payout date', 'when transfer']],
    summary: [['ملخص', 'ملخص النهارده', 'عملنا إيه النهارده', 'الأخبار'], ['summary', 'today', 'daily report']],
    update: [['تحديثات المنتجات', 'اتنشر', 'اتعدل', 'مرتجع يحتاج فحص'], ['product updates', 'published', 'returns to inspect']],
    making: [['التصنيع', 'بيتصنع', 'خلص تصنيع', 'حالة التصنيع'], ['production', 'making', 'manufacturing']],
    accounts: [['حسابات المبتكر', 'رصيد المبتكر', 'مستحقات المبتكر'], ['maker balance', 'maker account']],
    label: [['حالة المتابعة', 'متابعة المبتكر'], ['follow up', 'follow-up status']],
    sales: [['المبيعات', 'بعنا كام', 'مبيعات النهارده'], ['sales', 'revenue']],
    expenses: [['المصاريف', 'صرفنا كام', 'المصروفات'], ['expenses', 'spending']],
    makers: [['حسابات المبتكرين', 'مستحقات المبتكرين'], ['makers accounts', 'makers dues']],
    actual: [['الحساب الفعلي', 'الرصيد الفعلي', 'الخزنة'], ['cash', 'actual balance']],
    gather: [['التجميع', 'متجمع', 'تجميع الأوردر'], ['consolidation', 'gathering']],
    lost: [['المفقودات', 'ضايع', 'قطعة مفقودة'], ['lost', 'missing item']],
    all: [['العملاء', 'عدد العملاء', 'عملاء جداد'], ['customers', 'new customers']],
    rating: [['تقييم العملاء', 'تقييم العميل'], ['rating', 'customer rating']],
    kind: [['الطلبات', 'طلبات الفريق', 'الطلبات المفتوحة'], ['requests', 'open requests']],
    state: [['مين حاضر', 'الحضور', 'مين في الدوام'], ['attendance', 'who is in']],
    'customers.subs.status': [['حالة المنتجات', 'المنتجات وصلت لفين', 'منتجاتي'], ['items status', 'my items']],
    'customers.subs.delay': [['المنتج اتأخر', 'منتجاتي متأخرة', 'ليه لسه'], ['items late', 'delayed items']],
    'makers.subs.status': [['أوردراتي', 'الأوردرات الفرعية', 'أوردرات جديدة', 'عندي كام أوردر'], ['my orders', 'sub orders', 'new orders']],
    'makers.subs.delay': [['المتأخر', 'أوردرات متأخرة', 'إيه اللي متأخر'], ['late orders', 'delayed']],
    'makers.subs.shipping': [['البيك أب', 'المندوب هييجي إمتى', 'ميعاد الاستلام'], ['pickup', 'courier time']],
    'makers.products.price': [['سعر منتجي', 'منتجي بكام'], ['my product price']],
    'makers.products.stock': [['منتجي متاح', 'الكمية المتوفرة', 'باقي كام من منتجي'], ['my product stock', 'available']],
    'team.products.stock': [['الكمية المتوفرة', 'خلص من المخزون', 'قرب يخلص', 'باقي كام'], ['stock', 'out of stock']],
    'team.subs.status': [['الأوردرات الفرعية', 'حالة الفرعي'], ['sub orders']],
  };
  const AI_REQ = {
    'customers.add.order': [['عايز أطلب', 'اطلب', 'أوردر جديد', 'أعمل أوردر', 'عايز أشتري'], ['order', 'buy', 'i want to order', 'new order']],
    'customers.add.sub': [['زوّد على أوردري', 'ضيف منتج للأوردر', 'عايز حاجة كمان'], ['add to my order', 'add item']],
    'customers.edit.product': [['غيّر المقاس', 'غيّر اللون', 'غيّر الكمية'], ['change size', 'change colour']],
    'customers.edit.order': [['عدّل الأوردر', 'تعديل الطلب', 'غيّر في الأوردر'], ['edit order', 'change my order']],
    'customers.cancel.order': [['الغي الأوردر', 'مش عايز الأوردر', 'إلغاء الطلب', 'ألغي'], ['cancel order', 'cancel']],
    'customers.cancel.product': [['الغي المنتج', 'شيل المنتج', 'مش عايز المنتج ده'], ['cancel item', 'remove item']],
    'customers.profile.phone': [['غيّر رقمي', 'رقمي الجديد', 'رقم تاني'], ['change my number', 'new number']],
    'customers.profile.address': [['غيّر العنوان', 'عنواني الجديد', 'العنوان غلط', 'اتنقلت'], ['change address', 'new address']],
    'customers.profile.pay': [['غيّر طريقة الدفع', 'هدفع إنستاباي', 'هدفع كاش'], ['change payment', 'pay by instapay']],
    'customers.return.product': [['عايز أرجّع', 'أرجّع المنتج', 'مرتجع', 'استرجاع', 'فلوسي ترجع'], ['return', 'refund', 'send it back']],
    'customers.exchange.product': [['أبدّل', 'استبدال', 'مقاس تاني', 'لون تاني', 'تبديل'], ['exchange', 'swap', 'another size']],
    'customers.damaged.product': [['باظ', 'مكسور', 'معيوب', 'تالف', 'وصلني بايظ'], ['broken', 'damaged', 'defective']],
    'customers.problem.order': [['عندي مشكلة', 'مش مطابق', 'مش شبه الصورة', 'شكوى'], ['problem', 'complaint', 'issue']],
    'makers.edit.maker': [['عدّل بياناتي', 'غيّر رقمي', 'غيّر حسابي البنكي'], ['update my info', 'change my bank']],
    'makers.add.withdraw': [['عايز أسحب', 'اسحب فلوسي', 'طلب سحب', 'حوّلولي فلوسي'], ['withdraw', 'payout', 'cash out']],
  };
  const VERB_W = { add: [['ضيف', 'عايز أضيف'], ['add', 'new']], edit: [['عدّل', 'غيّر'], ['edit', 'change']], delete: [['امسح', 'احذف'], ['delete', 'remove']],
    cancel: [['الغي', 'إلغاء'], ['cancel']], return: [['أرجّع', 'استرجاع'], ['return', 'refund']], exchange: [['أبدّل', 'استبدال'], ['exchange', 'swap']], damaged: [['تالف', 'مكسور'], ['damaged', 'broken']], problem: [['مشكلة في', 'شكوى'], ['problem with', 'complaint']], profile: [['غيّر', 'عدّل'], ['change', 'update']] };
  const EL_W = { product: ['منتج', 'product'], maker: ['مبتكر', 'maker'], money: ['مصروف', 'expense'], category: ['قسم', 'category'], member: ['موظف', 'employee'], order: ['أوردر', 'order'], sub: ['أوردر فرعي', 'sub order'], design: ['تصميم', 'design'], customer: ['عميل', 'customer'], return: ['مرتجع', 'return'], exchange: ['تبديل', 'exchange'], damaged: ['منتج تالف', 'damaged item'], problem: ['مشكلة', 'problem'], withdraw: ['سحب', 'withdrawal'], hr: ['طلب إجازة', 'leave'], lot: ['قطعة', 'item'], brand: ['براند', 'brand'], setting: ['إعداد', 'setting'], integration: ['ربط منصة', 'integration'], role: ['دور', 'role'], alert: ['تنبيه', 'alert'], list: ['قايمة', 'list'], ai: ['الذكاء الاصطناعي', 'ai settings'], quick: ['إجراء سريع', 'quick action'] };
  Object.assign(EL_W, { phone: ['رقمي', 'my number'], address: ['عنواني', 'my address'], pay: ['طريقة الدفع', 'payment method'] });
  // a reply's intent from its name (or «أول رسالة»)
  const AI_INTENT = [
    { id: 'hi', re: /ترحيب|اهلا|أهلا|سلام|تحية/, ar: ['السلام عليكم', 'اهلا', 'صباح الخير', 'مساء الخير', 'هاي', 'مرحبا'], en: ['hi', 'hello', 'hey', 'good morning'] },
    { id: 'thanks', re: /شكر/, ar: ['شكرا', 'متشكر', 'تسلم', 'ميرسي', 'الله يخليك'], en: ['thanks', 'thank you', 'thx'] },
    { id: 'hours', re: /مواعيد|ساعات/, ar: ['مواعيدكم', 'فاتحين إمتى', 'بتقفلوا إمتى', 'مواعيد العمل'], en: ['working hours', 'opening hours', 'open now'] },
    { id: 'place', re: /عنوان|فرع|مكان|معرض/, ar: ['عنوانكم', 'مكانكم فين', 'عندكم فرع', 'المعرض فين'], en: ['address', 'location', 'branch', 'showroom'] },
    { id: 'issue', re: /مشكل|إرجاع|ارجاع|شكو|استبدال|مرتجع/, ar: ['مشكلة', 'عايز أرجع', 'باظ', 'مكسور', 'مش مطابق', 'استبدال'], en: ['problem', 'return', 'broken', 'refund', 'exchange'] },
    { id: 'paid', re: /حو[ّ]?لت|تحويل|عربون|دفعت/, ar: ['حولت', 'بعت الفلوس', 'صورة التحويل', 'إيصال', 'دفعت'], en: ['paid', 'transferred', 'receipt'] },
    { id: 'report', re: /تقرير|تقارير/, ar: ['تقرير', 'تقارير', 'ريبورت', 'شيت'], en: ['report', 'reports', 'sheet'] },
    { id: 'ship', re: /شحن|توصيل/, ar: ['الشحن', 'التوصيل', 'بتوصلوا', 'مصاريف الشحن'], en: ['shipping', 'delivery'] },
  ];
  const intentOf = (f) => (f.first ? AI_INTENT[0] : AI_INTENT.find((i) => i.re.test(f.name || '')) || null);
  // the answer — `${to}.${element}.${data type}` → [عربي, English, the choices under it]; {who} = whoever writes
  const AI_ANS = {
    'customers.products.price': ['أهلًا يا {الاسم} 👋 سعر {المنتج} {السعر} 🙌 تحب أبعتلك المقاسات والألوان المتاحة؟', 'Hi {الاسم} 👋 {المنتج} is {السعر} 🙌 want the sizes and colours?', ['ask:products:details:size', 'ask:products:details:colors', 'req:add:order']],
    'customers.products.size': ['مقاسات {المنتج}: {المقاسات} 📏 ولو محتاج مقاس تاني قولّنا.', 'Sizes of {المنتج}: {المقاسات} 📏 need another size? Just tell us.', ['ask:products:details:price', 'ask:products:details:colors', 'req:add:order']],
    'customers.products.colors': ['ألوان {المنتج} المتاحة: {الألوان} 🎨', '{المنتج} comes in: {الألوان} 🎨', ['ask:products:details:price', 'ask:products:details:size', 'req:add:order']],
    'customers.products.material': ['{المنتج} معمول من {الخامة} ✨', '{المنتج} is made of {الخامة} ✨', ['ask:products:details:price', 'ask:products:details:size']],
    'customers.products.weight': ['وزن {المنتج}: {الوزن}.', '{المنتج} weighs {الوزن}.', ['ask:products:details:size', 'ask:orders:shipping']],
    'customers.products.style': ['ستايل {المنتج}: {الستايل} 🙌', '{المنتج} style: {الستايل} 🙌', ['ask:products:details:colors', 'ask:products:details:price']],
    'customers.products.stock': ['{المنتج}: {المخزون} ✅', '{المنتج}: {المخزون} ✅', ['ask:products:details:price', 'req:add:order']],
    'customers.orders.status': ['أهلًا يا {الاسم} 👋 أوردرك {رقم_الأوردر}: {حالة_الأوردر} — والمنتجات: {حالة_المنتجات}.', 'Hi {الاسم} 👋 order {رقم_الأوردر}: {حالة_الأوردر} — items: {حالة_المنتجات}.', ['ask:orders:shipping', 'human']],
    'customers.orders.confirm': ['أوردرك {رقم_الأوردر} اتأكد يوم {تاريخ_التأكيد} ✅', 'Order {رقم_الأوردر} was confirmed on {تاريخ_التأكيد} ✅', ['ask:orders:shipping', 'ask:orders:value']],
    'customers.orders.shipping': ['أوردرك {رقم_الأوردر} هيتشحن {ميعاد_الشحن} 🚚', 'Order {رقم_الأوردر} ships {ميعاد_الشحن} 🚚', ['ask:orders:status', 'human']],
    'customers.orders.value': ['إجمالي أوردرك {إجمالي_الأوردر} — العربون {العربون} والمتبقي {المتبقي}.', 'Your order total is {إجمالي_الأوردر} — deposit {العربون}, remaining {المتبقي}.', ['ask:orders:pay']],
    'customers.orders.pay': ['تقدر تدفع بـ: {طرق_الدفع} 💳', 'You can pay by: {طرق_الدفع} 💳', ['ask:orders:value']],
    'customers.subs.status': ['منتجات أوردرك {رقم_الأوردر}: {حالة_المنتجات}.', 'The items of order {رقم_الأوردر}: {حالة_المنتجات}.', ['ask:orders:shipping']],
    'customers.subs.delay': ['آسفين على التأخير يا {الاسم} 🙏 منتجات أوردرك {رقم_الأوردر}: {حالة_المنتجات}، وهنبلّغك أول ما تتشحن.', 'Sorry for the wait {الاسم} 🙏 your items: {حالة_المنتجات} — we will tell you as soon as they ship.', ['human']],
    'makers.subs.status': ['أهلًا {المبتكر} 👋 أوردراتك الفرعية: {الأوردرات_الفرعية} — منهم {الجديد} جديد ({أرقام_الأوردرات}).', 'Hi {المبتكر} 👋 your sub-orders: {الأوردرات_الفرعية} — {الجديد} new ({أرقام_الأوردرات}).', ['ask:subs:delay', 'ask:subs:shipping']],
    'makers.subs.delay': ['عندك {المتأخر} متأخر: {أرقام_المتأخر} ⏰ ياريت تبلّغنا بالميعاد الجديد.', 'You have {المتأخر} late: {أرقام_المتأخر} ⏰ please send us the new date.', ['ask:subs:shipping', 'human']],
    'makers.subs.shipping': ['ميعاد البيك أب: {ميعاد_البيك_أب} 🚚', 'Pickup: {ميعاد_البيك_أب} 🚚', ['ask:subs:status']],
    'makers.accounts.balance': ['رصيدك دلوقتي {الرصيد} 💰', 'Your balance is {الرصيد} 💰', ['ask:accounts:withdraw', 'ask:accounts:transfer']],
    'makers.accounts.withdraw': ['آخر طلب سحب: {مبلغ_الطلب} — {حالة_الطلب} (اتعمل يوم {تاريخ_الطلب}).', 'Last withdrawal: {مبلغ_الطلب} — {حالة_الطلب} (made on {تاريخ_الطلب}).', ['ask:accounts:balance', 'ask:accounts:transfer']],
    'team.daily.summary': ['ملخص النهارده يا {العضو}: {الأوردرات_الجديدة} أوردر جديد · {المتأخر} متأخر · {القابل_للتأخير} قابل للتأخير · {المستني_موافقتك} مستني موافقتك.', "Today's summary {العضو}: {الأوردرات_الجديدة} new orders · {المتأخر} late · {القابل_للتأخير} at risk · {المستني_موافقتك} waiting for you.", ['ask:orders:delay', 'ask:tickets:kind']],
    'team.orders.confirm': ['عندك {العدد} أوردر «{الوضع}» ({الفترة}) — إجماليهم {إجمالي_القيمة} والعربون {العربون}: {أرقام_الأوردرات}.', 'You have {العدد} «{الوضع}» orders ({الفترة}) — total {إجمالي_القيمة}, deposits {العربون}: {أرقام_الأوردرات}.', ['ask:orders:delay', 'ask:orders:status']],
    'team.orders.status': ['عندك {العدد} أوردر «{الوضع}» ({الفترة}) — إجماليهم {إجمالي_القيمة}: {أرقام_الأوردرات}.', 'You have {العدد} «{الوضع}» orders ({الفترة}) — total {إجمالي_القيمة}: {أرقام_الأوردرات}.', ['ask:orders:delay']],
    'team.orders.delay': ['عندك {المتأخر} أوردر متأخر و{القابل_للتأخير} قابل للتأخير ({الفترة}) — أكترهم عند {أكتر_مبتكر}: {أرقام_الأوردرات}.', 'You have {المتأخر} late and {القابل_للتأخير} at-risk orders ({الفترة}) — most with {أكتر_مبتكر}: {أرقام_الأوردرات}.', ['ask:subs:delay', 'ask:makers:making']],
    // «حالة الشحن» (Safwat 13 Dec)
    'customers.orders.ship': ['أوردرك {رقم_الأوردر} مع {شركة_الشحن}: {حالة_الشحن} 🚚 رقم التتبع {رقم_التتبع} — تقدر تتابعه من هنا: {لينك_التتبع}', 'Order {رقم_الأوردر} with {شركة_الشحن}: {حالة_الشحن} 🚚 tracking {رقم_التتبع} — follow it here: {لينك_التتبع}', ['ask:orders:status', 'human']],
    'team.orders.ship': ['عندك {العدد} شحنة «{الوضع}» ({الفترة}) — أغلبهم مع {شركة_الشحن}: {أرقام_الأوردرات}.', 'You have {العدد} «{الوضع}» shipments ({الفترة}) — mostly {شركة_الشحن}: {أرقام_الأوردرات}.', ['ask:orders:shipping']],
    'makers.accounts.transfer': ['ميعاد التحويل الجاي: {ميعاد_التحويل} 🗓️', 'Next transfer: {ميعاد_التحويل} 🗓️', ['ask:accounts:balance']],
    'makers.products.price': ['سعر {منتج_المبتكر}: {القيمة}.', '{منتج_المبتكر}: {القيمة}.', ['ask:products:stock']],
    'makers.products.stock': ['{منتج_المبتكر}: {القيمة}.', '{منتج_المبتكر}: {القيمة}.', ['ask:products:details:price']],
  };
  const AI_REQ_ANS = {
    'customers.add.order': ['تمام يا {الاسم} 👋 هاخد منك كام حاجة ونعمل الأوردر سوا — المنتج والمقاس واللون والعنوان.', "Great {الاسم} 👋 a few quick details and we'll place your order together — product, size, colour and address."],
    'customers.profile.address': ['حاضر يا {الاسم} 👋 ابعتلي العنوان الجديد لأوردرك {رقم_الأوردر}، والمحافظة والمنطقة.', 'Sure {الاسم} 👋 send me the new address for order {رقم_الأوردر}, with the governorate and area.'],
    'customers.cancel.order': ['تمام يا {الاسم} — قولّنا سبب الإلغاء، وهنبعت طلب إلغاء أوردر {رقم_الأوردر} لفريق خدمة العملاء يأكده 🙏', "OK {الاسم} — tell us why, and we'll send the cancellation of order {رقم_الأوردر} to our customer-service team to confirm 🙏"],
    'customers.return.product': ['حاضر يا {الاسم} 🙏 هسألك كام سؤال عن المرتجع، وبعدها الفريق يراجعه ويأكدلك.', 'Sure {الاسم} 🙏 a few quick questions about the return, then our team reviews it and confirms.'],
    'customers.exchange.product': ['تمام يا {الاسم} — قولّي عايز تبدّل إيه وبإيه، والفريق هيراجع ويأكدلك.', "OK {الاسم} — tell me what you'd like to exchange and for what, and our team will confirm."],
    'customers.damaged.product': ['آسفين جدًا على كده يا {الاسم} 🙏 ابعتلي رقم الأوردر وصورة للمنتج، والفريق هيراجعها.', "So sorry about that {الاسم} 🙏 send me your order number and a photo, and our team will review it."],
    'makers.add.withdraw': ['حاضر يا {المبتكر} 👋 رصيدك دلوقتي {الرصيد} — تحب تسحب كام؟', 'Sure {المبتكر} 👋 your balance is {الرصيد} — how much would you like to withdraw?'],
    'customers.problem.order': ['آسفين يا {الاسم} 🙏 احكيلي المشكلة وهبعتها للفريق يراجعها ويرد عليك.', "Sorry {الاسم} 🙏 tell me what happened and I'll send it to our team to review and get back to you."],
  };
  const AI_REPLY = {
    hi: { customers: ['أهلًا بيك يا {الاسم} 👋 نورتنا! تحب نساعدك في إيه؟', 'Welcome {الاسم} 👋 how can we help?', ['ask:products:details:price', 'ask:orders:status', 'human']],
      makers: ['أهلًا {المبتكر} 👋 أقدر أساعدك في إيه؟', 'Hi {المبتكر} 👋 how can I help?', ['ask:subs:status', 'ask:accounts:balance', 'human']],
      team: ['أهلًا يا {العضو} 👋 اكتب طلبك على طول، أو اختار:', 'Hi {العضو} 👋 write what you need, or pick:', ['ask:daily:summary', 'ask:orders:status', 'ask:tickets:kind']] },
    thanks: { all: ['العفو يا {who} 🙏 إحنا في الخدمة دايمًا.', "You're welcome {who} 🙏 always here for you.", []] },
    hours: { all: ['أهلًا يا {who} 👋 بنرد من {from} لـ {to} كل يوم، وأي رسالة بعد كده بنرد عليها أول ما نبدأ 🕘', 'Hi {who} 👋 we reply from {fromEn} to {toEn} every day, and later messages get a reply as soon as we start 🕘', []] },
    place: { all: ['أهلًا يا {who} 👋 بخصوص العنوان والفروع: [اكتب العنوان أو إننا أونلاين بس] 📍', 'Hi {who} 👋 about our address: [write the address, or that we are online only] 📍', ['human']] },
    issue: { all: ['آسفين جدًا يا {who} 🙏 ابعتلنا صورة المنتج ورقم الأوردر، وهنحلّها معاك في أسرع وقت.', "So sorry {who} 🙏 send us a photo and your order number and we'll sort it out fast.", ['human']] },
    paid: { all: ['وصلنا، شكرًا يا {who} 🙏 هنتأكد من التحويل ونأكد أوردرك {رقم_الأوردر}.', "Got it, thanks {who} 🙏 we'll check the transfer and confirm order {رقم_الأوردر}.", []] },
    report: { team: ['تقرير عن إيه يا {العضو}؟ وهبعتهولك في شيت.', 'Which report, {العضو}? It comes as a sheet.', ['ask:daily:summary', 'ask:accounts:sales', 'ask:orders:status']] },
    ship: { all: ['بخصوص التوصيل يا {who} 🚚: [اكتب المدة والمصاريف] — وتقدر تسأل عن ميعاد شحن أوردرك من هنا.', 'About delivery {who} 🚚: [write the time and the fee] — and you can ask about your order here.', ['ask:orders:shipping']] },
  };
  const WHO_VAR = { customers: '{الاسم}', makers: '{المبتكر}', team: '{العضو}' };
  const EN12 = (v) => { const [H, M] = String(v || '0:0').split(':').map(Number); return ((H % 12) || 12) + ':' + String(M || 0).padStart(2, '0') + (H < 12 ? ' AM' : ' PM'); };
  // a variable the audience has not is dropped (a customer's reply never carries a team's variable)
  const fitVars = (t, to, it) => String(t).replace(/\{([^}]+)\}/g, (m0, v) => ((it ? varsFor(it) : VARS[to] || []).includes(v) ? m0 : '')).replace(/\(\s*\)/g, '').replace(/\s+([،.!؟?:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  const noEmoji = (t) => t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+([،.!؟?])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  const keyOk = (to, key, self) => { if (key === self) return false; const p = keyParts(key); if (p.t === 'human') return to !== 'team'; if ((p.t === 'ask' || p.t === 'req') && p.a === GEN) return RL.some((x) => x.to === to && x.kind === p.t && x.gen); if (p.t === 'ask') return !!askDName(to, p.a, p.b) && (!p.c || DET.some((x) => x[0] === p.c)); if (p.t === 'req') return reqOk(to, p.a, p.b); return false; };
  const CH_LABEL = { 'req:add:order': 'اطلب دلوقتي' };
  // the words: the data type's / request's / intent's, and the name itself when it is short
  function aiKeysOf(f) {
    let pair = null;
    if (isGen(f)) pair = GEN_KW[f.kind] || null;
    else if (f.kind === 'ask' && f.d === 'details') { const ms = modesOfDet(f); const ps = ms.map((m) => AI_KW[f.to + '.products.' + m] || AI_KW[m]).filter(Boolean); const per = ms.length > 1 ? 2 : 8;
      pair = [[].concat(...ps.map((x) => x[0].slice(0, per))), [].concat(...ps.map((x) => x[1].slice(0, ms.length > 1 ? 1 : 5)))]; }
    else if (f.kind === 'ask') pair = AI_KW[f.to + '.' + f.el + '.' + f.d] || AI_KW[f.el + '.' + f.d] || AI_KW[f.d] || null;
    else if (f.kind === 'req') { pair = AI_REQ[f.to + '.' + f.d + '.' + f.el] || null;
      if (!pair) { const v = VERB_W[f.d] || VERB_W.add; const e = EL_W[f.el] || [reqElName(f.el, f.to), f.el]; pair = [v[0].map((w) => w + ' ' + e[0]).concat(verbName(f.d, f.to) + ' ' + e[0]), v[1].map((w) => w + ' ' + e[1])]; } }
    else { const it = intentOf(f); if (it) pair = [it.ar, it.en]; }
    const ar = pair ? pair[0].slice() : []; const en = pair ? pair[1].slice() : [];
    const name = String(f.name || '').trim();
    if (name && !isEn(name) && name.split(/\s+/).length <= 3 && !ar.some((k) => norm(k) === norm(name))) ar.push(name);
    return { ar, en };
  }
  // the AI's words: none the item already has, none another item of the same audience answers by (they would fight), up to 8 / 5
  function aiPick(f, g) {
    const taken = new Map(); RL.forEach((r) => { if (r.to !== f.to || r.id === f.id) return; r.keys.concat(r.keysEn).forEach((k) => { if (!taken.has(norm(k))) taken.set(norm(k), r.name); }); });
    const out = { ar: [], en: [], skipped: [] };
    const take = (list, mine, max, dst) => list.forEach((k) => { const n = norm(k); if (dst.length >= max || mine.some((x) => norm(x) === n) || dst.some((x) => norm(x) === n)) return; if (taken.has(n)) { out.skipped.push([k, taken.get(n)]); return; } dst.push(k); });
    take(g.ar, f.keys, 8, out.ar); take(g.en, f.keysEn, 5, out.en);
    return out;
  }
  // the whole answer: Arabic, English and the choices under it (to the same audience's own inquiries / requests, or a member)
  function aiAnswerOf(f, notes) {
    const who = WHO_VAR[f.to]; const self = f.kind === 'reply' ? '' : keyOf(f);
    let ar = '', en = '', keys = [];
    if (isGen(f)) {
      ar = f.kind === 'ask' ? 'أكيد يا ' + who + ' 👋 عايز تسأل عن إيه؟ اختار من دول:' : 'تمام يا ' + who + ' 👋 عايز تعمل إيه؟ اختار نوع الطلب:';
      en = f.kind === 'ask' ? 'Sure ' + who + ' 👋 what would you like to ask about? Pick one:' : 'Sure ' + who + ' 👋 what would you like to do? Pick the request:';
    } else if (f.kind === 'ask' && f.el === 'products' && f.d === 'details') {
      // the picked details (none = all six), the price the audience's — the customer's never the maker's
      const ms = modesOfDet(f); const prod = f.to === 'makers' ? '{منتج_المبتكر}' : '{المنتج}';
      const V = { price: f.to === 'makers' ? '{سعر_المبتكر}' : '{السعر}', size: '{المقاسات}', colors: '{الألوان}', material: '{الخامة}', weight: '{الوزن}', style: '{الستايل}' };
      const N = { price: [f.to === 'makers' ? 'سعر المبتكر' : 'السعر', 'price'], size: ['المقاس', 'size'], colors: ['الألوان', 'colours'], material: ['الخامة', 'material'], weight: ['الوزن', 'weight'], style: ['الستايل', 'style'] };
      const one = ms.length === 1; const plus = f.to === 'team' && ms.includes('price') ? ' · سعر المبتكر {سعر_المبتكر}' : '';
      ar = 'أهلًا يا ' + who + ' 👋 ' + (one ? N[ms[0]][0] + ' ' + prod + ': ' + V[ms[0]] : 'تفاصيل ' + prod + ': ' + ms.map((k) => N[k][0] + ' ' + V[k]).join(' · ')) + plus + (f.to === 'customers' ? ' 🙌 تحب تطلبه؟' : '.');
      en = 'Hi ' + who + ' 👋 ' + prod + ' — ' + ms.map((k) => N[k][1] + ': ' + V[k]).join(' · ') + (f.to === 'customers' ? ' 🙌 want to order it?' : '.');
      keys = f.to === 'customers' ? DET.map((x) => x[0]).filter((k) => !ms.includes(k)).slice(0, 2).map((k) => 'ask:products:details:' + k).concat(['req:add:order']) : f.to === 'makers' ? ['ask:products:stock'] : [];
    } else if (f.kind === 'ask') {
      const x = AI_ANS[f.to + '.' + f.el + '.' + f.d];
      if (x) [ar, en, keys] = x;
      else { const e = askEl(f.to, f.el) || { id: f.el, n: '', d: [] }; const dn = askDName(f.to, f.el, f.d); const enN = (AI_KW[f.d] || [[], []])[1][0] || dn;
        const L = elVars(f).filter((k) => k !== 'الفترة'); const line = L.slice(0, 4).map((k) => (VMEAN[k] || k.replace(/_/g, ' ')) + ' {' + k + '}').join(' · ');
        ar = 'أهلًا يا ' + who + ' 👋 ' + dn + ' (' + e.n + (L.length && elVars(f).includes('الفترة') ? ' — {الفترة}' : '') + '): ' + (line || '[اكتب الجواب]') + '.';
        en = 'Hi ' + who + ' 👋 ' + enN + ': ' + (L.slice(0, 4).map((k) => '{' + k + '}').join(' · ') || '[write the answer]') + '.';
        keys = e.d.filter((y) => y[0] !== f.d).slice(0, 2).map((y) => 'ask:' + e.id + ':' + y[0]).concat(f.to === 'team' ? [] : ['human']); }
    } else if (f.kind === 'req') {
      const x = AI_REQ_ANS[f.to + '.' + f.d + '.' + f.el]; const v = VERB_W[f.d] || VERB_W.add; const el = EL_W[f.el] || [reqElName(f.el, f.to), f.el];
      [ar, en] = x || ['تمام يا ' + who + ' 👋 هسألك كام سؤال ونخلّص «' + (f.name || reqName(f.d, f.el, f.to)) + '» مع بعض.', 'Sure ' + who + " 👋 a few quick questions and we'll get «" + v[1][0] + ' ' + el[1] + '» done together.'];
    } else {
      const it = intentOf(f); const x = it && AI_REPLY[it.id] ? AI_REPLY[it.id][f.to] || AI_REPLY[it.id].all : null;
      if (x) [ar, en, keys] = x;
      else { ar = 'أهلًا يا ' + who + ' 👋 بخصوص «' + (f.name || 'رسالتك') + '»: [اكتب التفاصيل هنا] — ولو محتاج حاجة تانية قولّنا.'; en = 'Hi ' + who + ' 👋 about «' + (f.name || 'your message') + '»: [write the details] — anything else, just tell us.'; keys = f.to === 'team' ? [] : ['human']; }
    }
    const plain = /(من غير|بدون|مش عايز|بلاش)[^،.]{0,14}(ايموجي|إيموجي|emoji)/i.test(String(notes || ''));
    const put = (t) => { const v = fitVars(String(t).split('{who}').join(who).split('{fromEn}').join(EN12(ST.from)).split('{toEn}').join(EN12(ST.to)).split('{from}').join(K.t12(ST.from)).split('{to}').join(K.t12(ST.to)), f.to, f); return plain ? noEmoji(v) : v; };
    const choices = [...new Set(keys || [])].filter((k) => keyOk(f.to, k, self)).slice(0, 3).map((k) => C(CH_LABEL[k] || autoName(f.to, k), k));
    return { text: put(ar), textEn: put(en), choices };
  }

  // ------------------------------------------------------------------ the starter items
  let RID = 0; const RL = [];
  const base = (to, kind) => ({ el: '', d: null, modes: [], keys: [], keysEn: [], text: '', textEn: '', choices: [], first: false, after: { act: 'none', team: 'العمليات والشحن', tk: 'مشكلة عميل' }, file: false, how: 'both', mgr: true, team: '',
    timing: { mode: 'instant', n: 30, unit: 'm' }, approval: { on: false, roles: [to === 'makers' ? 'متابعة المبتكرين' : 'خدمة العملاء'], level: 'manager', timeout: 15 }, channels: chansFor(to), on: true });
  // a starter item starts on the agreed policy (Safwat 5 Dec): «لحظي» and the approval APPR_REQ / the team's asks for — after that its
  // send time and approval are the member's, kept as he leaves them
  const fit = (it) => { Object.assign(it.approval, apprDefault(it)); it.timing = Object.assign({}, it.timing, timeDefault(it)); return it; };
  const add = (o) => { const it = fit(Object.assign({ id: 'r' + (++RID) }, base(o.to, o.kind), o)); RL.push(it); return it; };

  // ------------------------------------------------------------------ the system's rows (IBAutoReply — app/js/adapter/autoreply.js)
  // an item = a row of ar_items: `spec` = the item above (the roles by id, `channels` only when it is not every channel of its kind —
  // absent = every number of the kind, a number added later too), its place `sub_id` and its switch `active`; a choice to a reply
  // points at the reply's row. The page keeps its lists (RL · SUBS · HID · PEND · HIST · UNM) and draws them; every change goes to
  // the server first through the adapter, whose answer redraws the page (hydrate) — a refusal says why and the page shows the rows
  const AR = () => window.IBAutoReply || null;
  const arr = (v) => (Array.isArray(v) ? v.slice() : []);
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const isRow = (id) => UUID.test(String(id || ''));
  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  // a choice keeps its English name (`labelEn` — the customers' general ones, 0298) while its Arabic one is as it was
  const choiceOf = (c) => Object.assign({ label: String(c.label || ''), to: String(c.to || '') }, typeof c.labelEn === 'string' && c.labelEn.trim() ? { labelEn: c.labelEn } : {});
  function itemOf(row) {
    const s = row.spec || {}; const a = s.approval || {}; const af = s.after || {}; const t = s.timing || {}; const all = !Array.isArray(s.channels);
    return { id: row.id, to: row.aud, kind: row.kind, name: row.name, sub: row.sub_id || '', on: row.active !== false, sort: Number(row.sort) || 0, at: row.updated_at || null,
      el: s.el || '', d: s.d == null ? null : s.d, modes: arr(s.modes), keys: arr(s.keys), keysEn: arr(s.keysEn), text: s.text || '', textEn: s.textEn || '',
      choices: arr(s.choices).filter((c) => c && c.label && c.to).map(choiceOf),
      first: !!s.first, gen: !!s.gen, file: !!s.file, how: s.how || 'both', mgr: s.mgr !== false, team: rname(s.team || ''),
      after: { act: af.act || 'none', team: rname(af.team || '') || 'العمليات والشحن', tk: af.tk || 'مشكلة عميل' },
      timing: { mode: t.mode === 'wait' ? 'wait' : 'instant', n: Number(t.n) || 30, unit: t.unit === 'h' ? 'h' : 'm' },
      approval: { on: !!a.on, roles: arr(a.roles).map(rname), level: a.level || 'manager', timeout: Number(a.timeout) || 15, after: arr(a.after), channels: Array.isArray(a.channels) ? a.channels.slice() : APPR_CH_DEF.slice() },
      channels: all ? chansFor(row.aud) : s.channels.filter((x) => typeof x === 'string'), allCh: all,
      forRoles: Array.isArray(s.forRoles) && s.forRoles.length ? s.forRoles.map(rname) : undefined,
      // a reply Claude added (0302 — `from`: the replies it was taken from): read after the team's own until somebody says «تمام» or edits it
      by: s.by === 'claude' ? 'claude' : undefined, from: Array.isArray(s.from) ? s.from.map(String) : undefined, ok: s.ok === true || undefined };
  }
  function rowOf(it) {
    const a = it.approval || {}; const af = it.after || {}; const t = it.timing || {};
    const spec = { el: it.el || '', d: it.d == null ? null : it.d, modes: modesOf(it).slice(), keys: arr(it.keys), keysEn: arr(it.keysEn), text: it.text || '', textEn: it.textEn || '',
      choices: arr(it.choices).map((c) => Object.assign(choiceOf(c), { label: String(c.label || '').trim() })), first: !!it.first, gen: !!it.gen, file: !!it.file, how: it.how || 'both', mgr: it.mgr !== false,
      team: rid(it.team || ''), after: { act: af.act || 'none', team: rid(af.team || ''), tk: af.tk || '' },
      timing: { mode: t.mode === 'wait' ? 'wait' : 'instant', n: Number(t.n) || 30, unit: t.unit === 'h' ? 'h' : 'm' },
      approval: { on: !!a.on, roles: apprRoles(a).map(rid), level: a.level || 'manager', timeout: Number(a.timeout) || 15, after: afterArr(a), channels: apprChs(a) } };
    const all = chansFor(it.to); const ch = CHANNELS.length ? arr(it.channels).filter((x) => all.includes(x)) : arr(it.channels);
    if (CHANNELS.length ? !sameSet(ch, all) : !it.allCh) spec.channels = ch;
    if (it.forRoles && it.forRoles.length) spec.forRoles = it.forRoles.map(rid);
    if (it.by === 'claude') { spec.by = 'claude'; spec.from = arr(it.from); if (it.ok) spec.ok = true; }
    return { id: isRow(it.id) ? it.id : null, aud: it.to, kind: it.kind, name: String(it.name || '').trim(), sub_id: isRow(it.sub) ? it.sub : null, spec, active: it.on !== false, sort: Number(it.sort) || 0, at: it.at || null };
  }
  // a spec by its meaning (the keys in any order) — what changed on an item since the server's row
  const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
  const specNow = (it) => canon(rowOf(it).spec);

  // the settings row «ar» (the admin's) ↔ the page's settings — the roles by id; the master switch `live` is never written from here
  const DEF_KEYS = ['time', 'customers', 'makers', 'teamReq', 'teamAsk', 'scope'];
  function defIn(key, v) {
    const out = Object.assign(clone(DEF0[key]), v && typeof v === 'object' ? clone(v) : {});
    if (key === 'customers' || key === 'makers') { out.keys = arr(out.keys); out.roles = Object.fromEntries(Object.entries(out.roles || {}).map(([k, x]) => [k, arr(x).map(rname)])); }
    if (key === 'teamReq' || key === 'teamAsk') out.roles = arr(out.roles).map(rname);
    return out;
  }
  function defOut(key) {
    const v = clone(DEF[key]);
    if (key === 'customers' || key === 'makers') v.roles = Object.fromEntries(Object.entries(v.roles || {}).map(([k, x]) => [k, arr(x).map(rid)]));
    if (key === 'teamReq' || key === 'teamAsk') v.roles = arr(v.roles).map(rid);
    return v;
  }
  const defRow = () => Object.fromEntries(DEF_KEYS.map((k) => [k, defOut(k)]));
  function applySettings(x) {
    if (!x || typeof x !== 'object') return;
    ['from', 'to', 'outside', 'outsideText', 'notifyOn', 'payMethods'].forEach((k) => { if (typeof x[k] === 'string') ST[k] = x[k]; });
    ['timeout', 'gapMin', 'gapMax', 'silenceH', 'maxChain'].forEach((k) => { if (x[k] != null && x[k] !== '') ST[k] = String(x[k]); });
    ['apprDefault', 'voice', 'image', 'lang'].forEach((k) => { if (typeof x[k] === 'boolean') ST[k] = x[k]; });
    if (Array.isArray(x.handoff)) ST.handoff = x.handoff.filter((w) => typeof w === 'string' && w.trim());
    if (Array.isArray(x.dict)) ST.dict = x.dict.filter(Array.isArray).map((r) => [String(r[0] || ''), String(r[1] || ''), String(r[2] || '')]);
    const u = x.unk; if (u && typeof u === 'object') {
      if (typeof u.text === 'string') ST.unk.text = u.text; if (typeof u.textEn === 'string') ST.unk.textEn = u.textEn;
      if (u.to && typeof u.to === 'object') ['customers', 'makers', 'team'].forEach((to) => { const v = u.to[to]; if (Array.isArray(v) && v[0]) ST.unk.to[to] = [rname(v[0]), v[1] || 'all']; });
      if (typeof u.ext === 'boolean') ST.unk.ext = u.ext; if (typeof u.brain === 'string') ST.unk.brain = u.brain; if (u.wait != null) ST.unk.wait = String(u.wait);
      if (Number(u.day) > 0) ST.unk.day = String(Number(u.day)); if (typeof u.learn === 'boolean') ST.unk.learn = u.learn; }
    if (x.rules && typeof x.rules === 'object') RULE_AUDS.forEach((a) => { const r = x.rules[a]; if (r && typeof r === 'object') ['req', 'rep'].forEach((k) => { if (r[k] != null && r[k] !== '') ST.rules[a][k] = String(r[k]); }); });
    if (x.def && typeof x.def === 'object') DEF_KEYS.forEach((k) => { if (x.def[k]) DEF[k] = defIn(k, x.def[k]); });
    if (Array.isArray(x.after)) AFTER_DEF = x.after.filter((k) => AFTER_EV.some((e) => e[0] === k));
    if (Array.isArray(x.apprCh)) APPR_CH_DEF = x.apprCh.filter((k) => APPR_CH.some((c) => c[0] === k));
    const t = x.team; if (t && typeof t === 'object') {
      if (Array.isArray(t.who) && t.who.length) TEAM.who = t.who.filter(Array.isArray).map(([r, lv]) => [rname(r), lv || 'all']);
      if (t.agents && typeof t.agents === 'object') TEAM.agents.forEach((ag) => { const id = AGENT_ID[ag.n]; if (!ag.fixed && id && typeof t.agents[id] === 'boolean') ag.on = t.agents[id]; }); }
    if (x.chans && typeof x.chans === 'object') Object.entries(x.chans).forEach(([id, s]) => { if (s && typeof s === 'object') ST.chans[id] = { on: !!s.on, cap: String(Math.max(0, Number(s.cap) || 0)) }; });
    S.live = x.live === true;
    // on for some of the three only (Safwat 6 Dec «عايز اشغله علي المبتكرين بس الاول» — the plan's decision 24): the engine's `liveFor`;
    // `liveLast` = who was on when the master switch was turned off — what the next «on» brings back (15 Dec — the switches below)
    S.liveFor = audList(x.liveFor); S.liveLast = audList(x.liveLast);
  }
  function settingsRow() {
    return { from: ST.from, to: ST.to, outside: ST.outside, outsideText: String(ST.outsideText || '').trim(), payMethods: String(ST.payMethods || '').replace(/[<>]/g, '').trim().slice(0, 300), apprDefault: !!ST.apprDefault, timeout: Number(ST.timeout) || 15,
      notifyOn: ST.notifyOn, gapMin: Number(ST.gapMin) || 20, gapMax: Number(ST.gapMax) || 60, silenceH: Number(ST.silenceH) || 2, maxChain: Number(ST.maxChain) || 3,
      handoff: ST.handoff.slice(), voice: !!ST.voice, image: !!ST.image, lang: !!ST.lang, dict: ST.dict.map((x) => x.slice(0, 3)),
      unk: { text: String(ST.unk.text || '').trim(), textEn: String(ST.unk.textEn || '').trim(), to: Object.fromEntries(Object.entries(ST.unk.to).map(([k, v]) => [k, [rid(v[0]), v[1]]])), ext: !!ST.unk.ext, brain: ST.unk.brain, wait: Number(ST.unk.wait) || 15, day: Number(ST.unk.day) > 0 ? Number(ST.unk.day) : 1, learn: ST.unk.learn !== false },
      def: defRow(), after: AFTER_DEF.slice(), apprCh: APPR_CH_DEF.slice(),
      team: { who: TEAM.who.map(([r, lv]) => [rid(r), lv]), agents: Object.fromEntries(TEAM.agents.filter((ag) => AGENT_ID[ag.n]).map((ag) => [AGENT_ID[ag.n], !!ag.on])) },
      chans: Object.fromEntries(Object.entries(ST.chans).map(([id, s]) => [id, { on: !!s.on, cap: Math.max(0, Number(s.cap) || 0) }])),
      rules: Object.fromEntries(RULE_AUDS.map((a) => [a, { req: ruleNum(ST.rules[a].req, 5, RULE_MAX.req), rep: ruleNum(ST.rules[a].rep, 10, RULE_MAX.rep) }])) };
  }
  // «قواعد المحادثة»: the three groups, and a number kept to 0…max (empty or wrong = its default)
  const RULE_AUDS = ['customers', 'makers', 'team'];
  const RULE_MAX = { req: 50, rep: 240 };
  function ruleNum(v, def, max) { if (v == null || String(v).trim() === '') return def; const n = Number(String(v).trim()); return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : def; }

  // what the engine leaves for the team (ar_approvals_list · ar_learned — phases 3 and 5) in the page's shapes
  const nameOfUid = (uid) => { const D = window.IBDirectory; const m = uid && D && D.members ? (D.members() || []).find((x) => x.uid === uid) : null; return m ? m.name : ''; };
  const convOf = (id) => { const C = window.IBCS && window.IBCS.data; return id && C && Array.isArray(C.convs) ? C.convs.find((c) => c.id === id) || null : null; };
  const dayOf = (at) => { const A = window.IBActivity; return at ? (A && A.cairoDay ? A.cairoDay(at) : String(at).slice(0, 10)) : ''; };
  const todayCairo = () => dayOf(new Date().toISOString());
  const clockOf = (at) => { const d = new Date(at); if (isNaN(d)) return ''; const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }).format(d); return K.t12 ? K.t12(p) : p; };
  const whenOf = (at) => (!at ? '' : dayOf(at) === todayCairo() ? 'النهارده ' + clockOf(at) : dayOf(at).split('-').reverse().slice(0, 2).join('/') + ' ' + clockOf(at));
  const DEC = { approved: ['success', 'اتوافق'], rejected: ['error', 'اترفض'], expired: ['orange', 'المهلة خلصت'], done: ['success', 'اتنفّذ'], cancelled: ['neutral', 'اتلغى'] };
  function pendOf(p) {
    const it = RL.find((x) => x.id === p.item_id) || null; const cv = convOf(p.conversation_id);
    return { id: p.id, item: it ? it.id : null, who: p.party || 'من غير اسم', role: '', ch: (cv && cv.channel) || chansFor(p.aud)[0] || '', q: p.title,
      ref: it ? [it.to, it.kind, it.el, it.d] : [p.aud, 'req', '', null], left: p.timeout_at ? Math.max(0, Math.round((Date.parse(p.timeout_at) - Date.now()) / 60000)) : 0, at: p.created_at };
  }
  const pItem = (p) => (p.item && RL.find((x) => x.id === p.item)) || refItem(p.ref);
  function unmOf(x) {
    const cv = convOf(x.conversation_id); const s0 = x.suggestion && typeof x.suggestion === 'object' ? x.suggestion : {}; const sg = s0.t === 'kw' || ['reply', 'ask', 'req'].includes(s0.kind) ? s0 : null;
    if (sg && sg.t === 'kw') { sg.words = arr(sg.words); sg.wordsEn = arr(sg.wordsEn); }
    if (sg && sg.role) sg.role = rname(sg.role);
    const how = UNM_HOW[x.how] ? x.how : 'human';
    return [x.message, (cv && cv.channel) || '', whenOf(x.created_at), how, { sg: sg || undefined, reply: x.reply || '', who: how === 'ext' ? 'Claude' : 'الفريق', lid: x.id, conv: x.conversation_id || '', about: typeof s0.about === 'string' ? s0.about : '' }];
  }
  let HYD = 0; // how many times the rows came in
  function hydrate() {
    const A = AR(); if (!A || ST.dirty || A.state() !== 'ready') return;
    liveChannels(); CHANNELS.forEach(chanSet);
    const ord = (r) => r.aud + '|' + r.kind;
    RL.length = 0; A.rows().slice().sort((x, y) => (ord(x) < ord(y) ? -1 : ord(x) > ord(y) ? 1 : (Number(x.sort) || 0) - (Number(y.sort) || 0) || String(x.name).localeCompare(String(y.name), 'ar'))).forEach((r) => RL.push(itemOf(r)));
    SUBS.length = 0; A.subs().slice().sort((x, y) => (Number(x.sort) || 0) - (Number(y.sort) || 0)).forEach((x) => SUBS.push({ id: x.id, to: x.aud, kind: x.kind, name: x.name }));
    HID.length = 0; A.hidden().forEach((x) => HID.push({ to: x.aud, kind: x.kind, id: x.box }));
    applySettings(A.settings());
    const ap = A.approvals(); const today = todayCairo();
    PEND = ap.filter((p) => p.status === 'pending').map(pendOf);
    HIST = ap.filter((p) => p.status !== 'pending' && dayOf(p.decided_at || p.timeout_at) === today).map((p) => { const it = RL.find((x) => x.id === p.item_id);
      return [p.party || '—', it ? it.name : p.title, DEC[p.status] || ['neutral', p.status], nameOfUid(p.decided_by) || (p.status === 'expired' ? 'المهلة' : '—'), clockOf(p.decided_at || p.timeout_at)]; });
    ['customers', 'makers', 'team'].forEach((to) => { UNM[to] = A.learned().filter((x) => x.aud === to && !LEARN_NO.has(norm(x.message))).map(unmOf); });
    HYD += 1;
  }
  const failed = (r) => K.toast((r && r.message) || 'حصلت مشكلة — جرّب تاني', 'error');
  // one write: the change goes to the server, its answer redraws (ib:autoreply); a refusal says why and puts the system's rows back
  async function write(p, ok) {
    let r; try { r = await p; } catch (e) { r = null; }
    if (!r || !r.ok) { failed(r); hydrate(); R(); RS(); return null; }
    if (ok) ok(r); return r;
  }
  const mayEdit = (to) => { const A = AR(); return !!A && A.mayWrite(to); };
  const noEdit = (to) => { if (mayEdit(to)) return false; K.toast(to === 'team' ? 'ردود الفريق بتتعدّل من الأدمن بس' : 'مفيش صلاحية — محتاج «إدارة خدمة العملاء»', 'error'); return true; };
  // a saved item: its row; a new one ends its group; one that sits in a system box someone deleted brings that box back
  async function saveIt(it, done) {
    if (noEdit(it.to)) return null;
    const row = rowOf(it);
    if (!row.id) row.sort = RL.filter((x) => x.to === it.to && x.kind === it.kind && isRow(x.id)).reduce((m, x) => Math.max(m, Number(x.sort) || 0), -1) + 1;
    const A = AR(); const r = await write(A.saveItem(row));
    if (!r) return null;
    const box = gk(it); if (!isRow(it.sub) && isHid(it.to, it.kind, box)) A.unhide(it.to, it.kind, box);
    if (row.spec.first) A.load({ quiet: true, force: true }); // the server took «أول رسالة» off the other replies of its people (0223)
    if (done) done(r.row); return r.row;
  }
  // a default changed (the settings' «الموافقة» / «الفريق»): the items that followed it, one request (0223 ar_items_specs)
  async function saveFollowers(list) {
    const rows = list.filter((it) => isRow(it.id)).map((it) => ({ id: it.id, spec: rowOf(it).spec })); if (!rows.length) return true;
    return !!(await write(AR().saveSpecs(rows)));
  }
  // ------------------------------------------------------------------ what the engine leaves for the team (hydrate() fills them)
  // «مستني موافقة» (ar_approvals_list) and its history — the engine's from phase 5; hydrate() maps them to the prototype's shapes
  let PEND = [];
  const refItem = (ref) => RL.find((x) => x.to === ref[0] && x.kind === ref[1] && x.el === ref[2] && x.d === ref[3]) || null;
  let HIST = [];
  // the messages no keyword caught (the last 7 days) and what happened to each: the assistant understood · sent to the team · the outside assistant
  // [the message, the channel, when, who answered it, what the system learnt from it (+ the team's answer)] — Safwat 5 Dec
  const UNM = { customers: [], makers: [], team: [] }; // «اللي مالوش رد» — ar_learned (the engine's from phase 3), by hydrate()
  const UNM_HOW = { pick: ['brand', 'اختار من «قصدك»'], ai: ['brand', 'المساعد رد'], human: ['orange', 'اتحوّلت للفريق'], ext: ['gold', 'Claude رد'], menu: ['neutral', 'اتسأل بالاختيارات'], mgr: ['orange', 'اتبعت لمدير دوره'] };
  const TEAM = {
    who: [['الإدارة', 'all'], ['العمليات والشحن', 'all'], ['خدمة العملاء', 'manager'], ['متابعة المبتكرين', 'all']],
    agents: [{ n: 'المدير العام', d: 'بيفهم السؤال ويحوّله للمساعد المختص', on: true, fixed: true }, { n: 'التشغيل الذكي', d: 'الأوردرات والمبتكرين والمخزن', on: true }, { n: 'خدمة العملاء الذكية', d: 'العملاء والمحادثات', on: true }, { n: 'خدمة المبتكرين الذكية', d: 'المبتكرين وحساباتهم', on: true }, { n: 'المحاسب الذكي', d: 'المصروفات والمبيعات', on: true }, { n: 'الموارد البشرية الذكية', d: 'الحضور والطلبات والأعضاء', on: true }, { n: 'المبرمج الذكي', d: 'الأعطال والموقع والإعدادات', on: false }, { n: 'الميديا باير', d: 'الإعلانات والحملات', on: true }],
  };
  const S = { tab: 'customers', kind: { team: 'reply', customers: 'reply', makers: 'reply' }, view: 'cards', q: '', f: { team: {}, customers: {}, makers: {} }, flash: null, live: false, liveFor: [], liveLast: [] };
  // the settings (Settings › التشغيل › الرد الآلي) — a draft the page's «حفظ» keeps
  const ST = { from: '09:00', to: '22:00', outside: 'note', outsideText: 'أهلًا بيك 🙏 إحنا برّه مواعيد الشغل دلوقتي، وهنرد عليك أول ما نبدأ الصبح.', payMethods: '', apprDefault: true, timeout: '15', notifyOn: 'both', gapMin: '20', gapMax: '60', silenceH: '2', maxChain: '3', handoff: ['كلم حد', 'عايز أكلم حد', 'موظف', 'حد من الفريق'], voice: true, image: true, chans: {}, dirty: false,
    // the message no keyword caught (Safwat 5 Dec): the assistant first; not understood → the handoff message and the member on his number.
    // A customer's goes to Claude first (`ext` — decision 21); `brain` and `wait` stay in the row as they are (nothing reads them)
    unk: { text: 'أهلًا بحضرتك، إحنا في خدمتك 🙏 الفريق هيتواصل مع حضرتك في أقرب وقت ممكن.', textEn: 'Welcome! We are at your service 🙏 our team will get back to you as soon as possible.',
      to: { customers: ['خدمة العملاء', 'all'], makers: ['متابعة المبتكرين', 'all'], team: ['الإدارة', 'manager'] }, ext: true, brain: 'claude', wait: '15',
      // Claude and the customers (2026-12-23-autoreply-customers.md decisions 25 and 26): dollars a day at most, and he adds what he learned himself
      day: '1', learn: true },
    lang: true,
    // «قواعد المحادثة» (Safwat 13 Dec — each group its own): requests a day from one conversation, and minutes before the same reply again
    // (0 = no limit) — the engine reads them per message (`convRules` in _shared/ar-run.ts)
    rules: { customers: { req: '5', rep: '10' }, makers: { req: '5', rep: '10' }, team: { req: '5', rep: '10' } },
    // the general keywords every assistant reads — in the system and on WhatsApp (#153)
    dict: [['أوردر', 'طلب · طلبية · اوردري', 'order · my order'], ['منتج', 'قطعة · حاجة', 'product · item · piece'], ['مبتكر', 'فيندور · صنايعي · المورد', 'vendor · maker · supplier'], ['الشحن', 'توصيل · مندوب · بوسطة · شحنة', 'shipping · delivery · courier'], ['مرتجع', 'ارجع · استبدال · استرجاع', 'return · refund · exchange'], ['السعر', 'بكام · تمن · كام · bkam', 'price · how much · cost'], ['تقرير', 'ريبورت · إحصائية · ملخص', 'report · summary'], ['عربون', 'مقدم · دفعة', 'deposit · down payment']] };
  CHANNELS.forEach((c) => { ST.chans[c.id] = { on: c.status === 'connected', cap: String(c.cap) }; });
  // a channel's own row of «الأرقام والقنوات» — a number linked after the page read its settings (CHANNELS follows خدمة العملاء's
  // rows on every draw) starts on its default: on once connected, its own daily cap
  const chanSet = (c) => ST.chans[c.id] || (ST.chans[c.id] = { on: c.status === 'connected', cap: String(c.cap || 0) });
  // v33: the templates a number on Meta needs, by its kind — a QR number sends plain text any time, no template
  const TPL_FOR = { customers: ['order_received'], makers: ['ibtekr_alert'], team: ['ibtekr_alert', 'ibtekr_approval'] };
  const tplReady = (aud) => { const need = (TPL_FOR[aud] || []).map((n) => TEMPLATES.find((t) => t[0] === n)).filter(Boolean); const miss = need.filter((t) => t[3][1] !== 'معتمد'); return { ok: !miss.length, miss: miss.map((t) => t[0]) }; };
  // v34: what on this page messages people of this kind outside their 24 hours — only then a Meta number's template matters
  const outside24 = (aud) => (aud === 'team' ? RL.filter((r) => r.on && apprOn(r) && apprChs(r.approval).includes('wa')).length : 0);
  const TEMPLATES = [['ibtekr_alert', 'تنبيهات الفريق والمبتكرين على واتساب', 'Utility', ['neutral', 'لسه ماتشيّكش']], ['ibtekr_approval', 'طلب الموافقة لعضو ماكلّمش رقم الفريق في آخر 24 ساعة (بفلوس)', 'Utility', ['orange', 'محتاج يتعمل']], ['order_received', 'رسالة لعميل كاتب من أكتر من 24 ساعة (برّه نافذة واتساب)', 'Utility', ['orange', 'محتاج يتعمل']]];

  // ------------------------------------------------------------------ helpers
  const sampleVars = (to, it, sim) => {
    // {الاختيار}: the name of the choice that opened it (in «جرّب المحادثة» the one pressed or the word typed), else the first choice pointing at it
    const key = it ? keyOf(it) : ''; const via = key ? RL.reduce((a, x) => a || (x.to === to ? x.choices.find((c) => c.to === key) : null), null) : null;
    const pick = { 'الاختيار': (sim && sim.pick) || (via && via.label) || (it ? partOf(it) : '') };
    const pd = (x) => ({ 'المقاسات': x['المقاسات'], 'الألوان': x['الألوان'], 'الخامة': x['الخامة'], 'الوزن': x['الوزن'], 'الستايل': x['الستايل'] });
    if (to === 'makers') return Object.assign(pick, MAKER, MAKER_MORE, pd(PRODUCTS[1]), { 'سعر_المبتكر': '850 ج.م', 'سعر_البيع': '1,250 ج.م' }, it && it.kind === 'ask' && it.el === 'products' ? { 'القيمة': MAKER_VAL[it.d === 'details' ? 'price' : it.d] || '' } : {});
    if (to === 'team') { const rp = it && it.kind === 'ask' ? REPORT[it.el + ':' + it.d] : null; return Object.assign(pick, MEMBER, pd(PRODUCTS[0]), { 'السعر': '3,450 ج.م', 'سعر_المبتكر': '2,700 ج.م', 'السعر_قبل_الخصم': '4,100 ج.م' }, { 'المساعد': it ? agentOf(it) : LEAD.team }, REQ_S, { 'الحالة': it && it.el === 'maker' ? 'نشط' : 'متاح للبيع' }, rp ? { 'التقرير': rp[0], 'الملخص': rp[1], 'الملف': rp[2] } : {}, it && it.kind === 'ask' ? TEAM_S[it.el + '.' + it.d] || {} : {}); }
    const p = (sim && sim.product) || PRODUCTS[0]; const o = (sim && sim.order) || ORDERS[0];
    return Object.assign(pick, { 'الاسم': 'منى', 'المنتج': p.n, 'رقم_الأوردر': o.n, 'طرق_الدفع': 'إنستاباي · فودافون كاش · الدفع عند الاستلام', 'السعر_قبل_الخصم': p.n === PRODUCTS[0].n ? '4,100 ج.م' : '1,500 ج.م',
      'حالة_التأكيد': 'مؤكد بعربون', 'تاريخ_الأوردر': '1 ديسمبر', 'المتبقي': o['الباقي'], 'طريقة_الدفع': 'العربون إنستاباي والباقي عند الاستلام', 'رقم_التتبع': '7845120369', 'المحافظة': 'الإسكندرية', 'سعر_الشحن': '160 ج.م', 'مدة_التوصيل': 'من 10 لـ 15 يوم عمل', 'العروض': 'دلوقتي فيه 120 منتج عليهم خصم على الموقع', 'حالة_الشحن': 'خرجت للتوصيل', 'شركة_الشحن': 'بوسطة', 'لينك_التتبع': 'https://bosta.co/tracking-shipments?shipment-number=7845120369', 'أيام_في_المرحلة': 'النهارده', 'التأخير': 'في ميعاده', 'المحافظة': 'القاهرة',
      'الوضع': p['المخزون'] && /نفد/.test(p['المخزون']) ? 'نفد' : 'متاح', 'رقم_الطلب': 'TKT-0142', 'حالة_الطلب': 'جاري العمل', 'نوع_الطلب': 'طلب مرتجع' }, p, o);
  };
  const fill = (t, v) => String(t || '').replace(/\{([^{}]+)\}/g, (m, k) => (v[k] != null && v[k] !== '' ? v[k] : m));
  const withVars = (t) => String(t || '').split(/(\{[^{}]+\})/).filter(Boolean).map((x) => (/^\{[^{}]+\}$/.test(x) ? h('span', { class: 'ar-var' }, x.slice(1, -1)) : x));
  const timingText = (t) => (t.mode === 'instant' ? 'لحظي' : 'لو محدش رد خلال ' + t.n + (t.unit === 'h' ? ' ساعة' : ' دقيقة'));
  const apprText = (it) => (isGen(it) ? (it.kind === 'req' ? 'بتاعة الطلب اللي هيختاره' : 'من غير موافقة') : apprOn(it) ? 'بموافقة ' + whoText(it) : 'من غير موافقة');
  const HOW = { steps: 'خطوات في الواتساب', link: 'لينك للسيستم', both: 'خطوات أو لينك' };
  const apprOf = (it) => {
    if (isGen(it)) return it.kind === 'req' ? 'بيسأله نوع الطلب والعنصر بالاختيارات ← والموافقة بتاعة الطلب اللي هيختاره' : 'بيسأله العنصر ونوع البيانات بالاختيارات';
    if (it.kind === 'req') return it.to === 'team' ? HOW[it.how] + ' · ' + (it.how === 'link' ? 'بيعملها في السيستم بصلاحياته' : apprOn(it) ? 'بموافقة ' + whoText(it) : 'بيتنفّذ بتأكيده') : 'بتأكيد ' + WHO[it.to] + (apprOn(it) ? ' ← بموافقة ' + whoText(it) : ' ← طلب لـ «' + it.team + '»');
    if (it.to === 'team') return (it.kind === 'ask' ? 'لدوره · بيسأل «محتاج شيت؟»' : 'لدوره') + (apprOn(it) ? ' · بموافقة ' + whoText(it) : '');
    if (sheetOn(it)) return apprText(it) + ' · بيسأل «محتاج شيت؟»';
    return apprText(it);
  };
  // the summary's «التنفيذ»: where a request goes, or the team's «لدوره»
  const routeOf = (it) => (isGen(it) ? 'بيسأل بالاختيارات لحد ما يفهم' + (it.to === 'team' ? ' — على قد صلاحيات دوره' : '') : it.kind === 'req' ? (it.to === 'team' ? HOW[it.how] + ' · بصلاحيات دوره' : 'بتأكيد ' + WHO[it.to] + ' ← طلب لـ «' + it.team + '»') : it.to === 'team' ? (it.kind === 'ask' ? 'لدوره · بيسأل «محتاج شيت؟»' : 'لدوره') : sheetOn(it) ? 'بيسأل «محتاج شيت؟»' : '');
  const keysText = (it) => { const a = it.keys.slice(0, 3).join(' · ') + (it.keys.length > 3 ? ' · +' + (it.keys.length - 3) : ''); const e = it.keysEn.length ? 'EN ' + it.keysEn.length : '';
    return [a, e].filter(Boolean).join(' · ') || (it.kind === 'reply' && it.first ? 'أول رسالة من حد جديد' : 'من اختيار في رد تاني'); };
  const chansText = (it) => (it.channels.length === chansFor(it.to).length ? 'كل القنوات' : it.channels.map((c) => chOf(c).name).join(' · ') || 'مفيش قناة');
  const firstOf = (to) => RL.find((x) => x.to === to && x.kind === 'reply' && x.first && x.on) || null;
  const sampleAsk = (it, en) => { const k = en ? it.keysEn[0] : it.keys[0]; if (it.kind === 'reply' && it.first && !k) return en ? 'hello' : 'السلام عليكم'; return k ? (k.length < 6 ? k + (en ? '?' : '؟') : k) : (en ? 'hello' : autoName(it.to, keyOf(it)) || 'الاختيار'); };
  const unmTotal = () => UNM.customers.length + UNM.makers.length + UNM.team.length;
  // «السيستم اتعلّم» (Safwat 5 Dec — «السيستم يتعلم منوا اوتوماتيك … ويقف على ردي»): from every message no keyword caught, and the
  // team's answer to it, the outside brain finds what is missing in its place — words for something that exists, or a new reply /
  // inquiry / request — and each waits for the admin's «ضيف»; what he takes out is never suggested again (here the prototype guesses
  // locally; the real one is the brain on the server with the message text only — no name, no number)
  const LEARN_NO = new Set();
  const LEARN_T = { kw: ['brand', 'كلمات لحاجة موجودة'], reply: ['gold', 'رد جديد'], ask: ['gold', 'استفسار جديد'], req: ['gold', 'طلب جديد'] };
  const short = (t) => String(t || '').replace(/[؟?!.،]/g, ' ').trim().split(/\s+/).slice(0, 3).join(' ');
  const guessSg = (to, text) => { const ws = norm(text).replace(/[؟?]/g, ' ').split(/\s+/).filter((w) => w.length >= 3); let best = null;
    for (const r of RL) { if (r.to !== to || r.gen) continue; const bag = norm(r.name + ' ' + r.keys.join(' ')); const n = ws.filter((w) => bag.includes(w)).length; if (n && (!best || n > best.n)) best = { r, n }; }
    return best ? { t: 'kw', rule: best.r.name, words: [short(text)] } : { t: 'new', kind: 'reply', el: '', name: short(text), words: [short(text)], text: '[اكتب الرد — زي ما الفريق رد عليها]' }; };
  const sgOf = (to, x) => { if (!x[4]) x[4] = {}; if (!x[4].sg) x[4].sg = guessSg(to, x[0]); return x[4].sg; };
  // the customers' (2026-12-23-autoreply-customers.md decision 28): what Claude added and nobody looked at yet — his replies, and his phrases by the
  // reply each means —, the suggestions waiting for «ضيف», and the questions no reply was written for (no guess is made for them here)
  const PHR = () => (AR() && AR().phrases ? AR().phrases() : []);
  const phrasesOf = (id) => PHR().filter((p) => p.item === id);
  const isNew = (r) => r.by === 'claude' && !r.ok;
  const fromNames = (r) => arr(r.from).map((id) => (RL.find((x) => x.id === id) || {}).name).filter(Boolean);
  function claudeNew() {
    const replies = RL.filter((r) => r.to === 'customers' && isNew(r)).sort((a, b) => (String(a.at || '') < String(b.at || '') ? 1 : -1)); const by = new Map();
    PHR().forEach((p) => { if (!p.ai || p.seen) return; const r = RL.find((x) => x.id === p.item); if (r) by.set(r, (by.get(r) || []).concat(p)); });
    const words = [...by.entries()]; const w = words.reduce((n, x) => n + x[1].length, 0); return { replies, words, w, n: replies.length + w };
  }
  const waiting = () => UNM.customers.filter((x) => x[4] && x[4].sg); const unanswered = () => UNM.customers.filter((x) => !(x[4] && x[4].sg));
  const cnt = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? n + ' ' + few : n + ' ' + (many || one));
  const sgRule = (to, sg) => (sg.t === 'kw' ? RL.find((r) => r.to === to && sg.item && r.id === sg.item) || RL.find((r) => r.to === to && r.name === sg.rule) || null : null);
  const sgKind = (sg) => (sg.t === 'kw' ? 'kw' : sg.kind);
  const sgText = (to, sg) => { const r = sgRule(to, sg); if (sg.t === 'kw') return r ? 'تتضاف لـ «' + r.name + '» (' + KIND1[r.kind] + '): ' + sg.words.concat(sg.wordsEn || []).join(' · ') : 'الحاجة اللي كانت هتتضافلها اتشالت';
    return 'في «' + TO[to] + ' › ' + KIND1[sg.kind] + ' › ' + (sg.kind === 'reply' ? replyElName(to, sg.el) : sg.kind === 'req' ? reqName(sg.d, sg.el, to) : (askEl(to, sg.el) || {}).n || '') + '»: «' + sg.name + '» — كلماته ' + sg.words.concat(sg.wordsEn || []).join(' · ') + (sg.role ? ' — لدور «' + sg.role + '»' : ''); };
  const sgGap = (sg) => sg.t !== 'kw' && /\[[^\]]*\]/.test(sg.text || '');
  const learnCount = () => ['customers', 'makers', 'team'].reduce((n, to) => n + (UNM[to] || []).length, 0);
  const unmBy = (how) => ['customers', 'makers', 'team'].reduce((n, to) => n + UNM[to].filter((u) => u[3] === how).length, 0);
  const goSettings = (tab) => { location.hash = '#settings-autoreply' + (tab ? '-' + tab : ''); };
  const unkTo = (to) => ST.unk.to[to] || ['الإدارة', 'all'];

  // the filter of the items (the kit's «فلتر»): the state, the approval / the assistant, the time, what it does, the channel
  const FGROUPS = (to, kind) => [
    { key: 'state', label: 'الحالة', options: [['on', 'شغّال'], ['off', 'متوقف']] },
    kind ? { key: 'box', label: 'القسم الفرعي', options: boxesOf(to, kind).filter((g) => !isHid(to, kind, g.id) || boxItems(to, kind, g.id).length).map((g) => [g.id || 'general', g.n]) } : null,
    { key: 'time', label: 'وقت الإرسال', options: [['instant', 'لحظي'], ['wait', 'لو محدش رد']] },
    { key: 'appr', label: 'الموافقة', options: [['on', 'بموافقة'], ['off', 'من غير موافقة']] },
    to === 'team' ? { key: 'agent', label: 'المساعد', options: TEAM.agents.map((a) => [a.n, a.n]) } : null,

    { key: 'src', label: 'بيعمل إيه', options: Object.keys(SRC).map((k) => [k, SRC[k][0]]) },
    { key: 'lang', label: 'اللغة', options: [['en', 'ليه رد إنجليزي'], ['ar', 'عربي بس']] },
    { key: 'ch', label: 'القناة', options: chansFor(to).map((c) => [c, chOf(c).name]) },
  ].filter(Boolean);
  const passF = (it, f) => {
    const has = (k) => Array.isArray(f[k]) && f[k].length;
    if (has('state') && !f.state.includes(it.on ? 'on' : 'off')) return false;
    if (has('box') && !f.box.includes(boxOf(it) || 'general')) return false;
    if (has('appr') && !f.appr.includes(apprOn(it) ? 'on' : 'off')) return false;
    if (has('agent') && !f.agent.includes(agentOf(it))) return false;
    if (has('time') && !f.time.includes(it.timing.mode)) return false;
    if (has('src') && !f.src.includes(srcOf(it))) return false;
    if (has('lang') && !f.lang.includes(it.textEn ? 'en' : 'ar')) return false;
    if (has('ch') && !f.ch.some((c) => it.channels.includes(c))) return false;
    return true;
  };
  const passQ = (it, q) => !q || norm(it.name + ' ' + boxName(it) + ' ' + it.keys.join(' ') + ' ' + it.keysEn.join(' ') + ' ' + it.text + ' ' + it.textEn + ' ' + it.choices.map((c) => c.label).join(' ')).includes(q);
  const fCount = (f) => Object.values(f || {}).reduce((n, v) => n + (Array.isArray(v) && v.length ? 1 : 0), 0);

  // ------------------------------------------------------------------ the page
  const TABS = [['team', 'الفريق'], ['customers', 'العملاء'], ['makers', 'المبتكرين'], ['approvals', 'مستني موافقة'], ['reports', 'التقارير']];
  function view() {
    const tab = S.tab; const RB = window.IBReportBlocks;
    // v27 (Safwat 5 Dec — «شيل الزراير دي»): no buttons in the head — «جرّب المحادثة» is beside «+ قسم فرعي», adding is each box's «+»,
    // and the settings open from «الإعدادات» (and «اللي مالوش رد» / «شغّله من الإعدادات» here)
    const acts = [];
    if (tab === 'reports' && RB && RB.range) acts.unshift(RB.range());
    const counts = { team: RL.filter((r) => r.to === 'team').length, customers: RL.filter((r) => r.to === 'customers').length, makers: RL.filter((r) => r.to === 'makers').length, approvals: PEND.length };
    const body = tab === 'approvals' ? approvalsTab() : tab === 'reports' ? reportsTab() : audienceTab(tab);
    const A = AR(); if (A && A.state() === 'idle') A.load();
    const head = K.PageHead('الرد الآلي', 'المساعدين نفسهم على الواتساب والصفحة: ردود ذكية واستفسارات ذكية وطلبات ذكية للفريق والعملاء والمبتكرين — على نفس عناصر السيستم وطلباته وتقاريره.', acts);
    if (!A || !A.can().view) return [head, K.Empty('مش مسموح', 'الرد الآلي بيتشاف بصلاحية «خدمة العملاء».')];
    if (A.missing && A.missing()) return [head, U.InlineNote({ kind: 'warning', children: 'الرد الآلي لسه ماتجهّزش على السيستم — جداوله بتتعمل مع تحديث الداتابيز (0222 و0223).' })];
    if (!HYD) return [head, A.state() === 'error' ? U.InlineNote({ kind: 'error', children: 'ماقدرناش نقرا الردود — جرّب تاني.', action: Button({ size: 'sm', label: 'جرّب تاني', onClick: () => A.load({ force: true }) }) }) : U.InlineNote({ children: 'بنحمّل الردود…' })];
    return [head,
      liveNote(), TO[tab] && !mayEdit(tab) ? U.InlineNote({ children: tab === 'team' ? 'ردود الفريق للعرض بس — بتتعدّل من الأدمن.' : 'للعرض بس — التعديل محتاج صلاحية «إدارة خدمة العملاء».' }) : null, tab === 'reports' ? null : kpis(),
      K.MainTabs({ items: TABS.map(([id, label]) => ({ id, label, count: counts[id] })), active: tab, label: 'أقسام الرد الآلي', onChange: (id) => { S.tab = id; try { history.replaceState(null, '', '#autoreply-' + id); } catch (e) { /* */ } R(); } }),
      h('div', { class: 'ar-body', role: 'tabpanel', 'data-ar-tab': tab }, body)];
  }
  // who it answers now: everybody (`live`), else the ones `liveFor` names — and who is still logged-only (the engine reads the same:
  // live || liveFor.includes(aud))
  const liveNow = () => (S.live ? AUDS3.slice() : AUDS3.filter((a) => S.liveFor.includes(a)));
  const liveAll = () => liveNow().length === AUDS3.length;
  const liveSome = () => { const n = liveNow().length; return n > 0 && n < AUDS3.length; };
  // Safwat 7 Dec («الرد الالي في جميع الردود و الاستفسارات تبقي disabled لو الرد الالي مش مفعل من الاعدادات» — the plan's decision 38):
  // while the auto-reply is off for an audience nothing of it is sent, so its cards read so — the switch shut, the card dimmed —
  // whatever each one's own saved «شغّال / متوقف» (kept as it is: it is what runs the day the audience is turned on)
  const audLive = (to) => S.live || S.liveFor.includes(to);
  const SHUT = 'مش مفعّل';
  const shutWhy = (to) => 'الرد الآلي مش مفعّل لـ«' + TO[to] + '» من «الإعدادات › الرد الآلي» — مفيش حاجة هنا بتتبعت. حالة كل واحد المحفوظة زي ما هي (تتغيّر من «تحديد» ← «شغّل / وقّف») وبتشتغل أول ما يتفعّل.';
  const audNames = (l) => AUDS3.filter((a) => l.includes(a)).map((a) => TO[a]).join(' و');
  const liveForText = () => audNames(liveNow());
  const liveRestText = () => audNames(AUDS3.filter((a) => !liveNow().includes(a)));
  const tagged = (attr, el) => { el.setAttribute(attr, liveNow().join(' ')); return el; };
  function liveNote() {
    if (liveSome()) return tagged('data-ar-live-some', U.InlineNote({ children: [h('b', null, 'الرد الآلي شغّال لـ«' + liveForText() + '» بس'), ' — الردود بتتبعت لهم على أرقامهم، و«' + liveRestText() + '» لسه من غير أي رد.'], action: Button({ size: 'sm', type: 'text', label: 'الإعدادات', onClick: () => goSettings() }) }));
    return liveAll()
      ? U.InlineNote({ children: [h('b', null, 'الرد الآلي شغّال'), ' — بيرد من ' + K.t12(ST.from) + ' لـ ' + K.t12(ST.to) + '، وبرّه المواعيد بيبعت سطر «هنرد عليك الصبح».'], action: Button({ size: 'sm', type: 'text', label: 'الإعدادات', onClick: () => goSettings() }) })
      : U.InlineNote({ kind: 'warning', children: [h('b', null, 'الرد الآلي متوقف'), ' — الردود متجهزة ومتحفظة على السيستم، بس مفيش رسالة بتتبعت لحد. التشغيل من «الإعدادات › الرد الآلي».'], action: Button({ size: 'sm', label: 'الإعدادات', attrs: { 'data-ar-live-go': '' }, onClick: () => goSettings() }) });
  }
  // the engine's log (ar_runs — the phase 3 engine writes it; numbers and codes only, never a message): what a run did (`what`) and
  // how it ended (`result`) — reply · ask · req · menu · sheet = the system answered · handoff = sent to a member · ext = the outside
  // assistant answered · unknown = no keyword caught it · outside = the after-hours line · scope = «ده مش من شغل دورك» · approval = an
  // approval asked of the team · hold = held (the hours, the gap, the day's cap, the master switch off); result sent · queued · held ·
  // skipped · failed; lang 'en' = answered in English; code = why (RUN_WHY)
  const SENT = (x) => (x.result === 'sent' || x.result === 'queued') && x.what !== 'approval' && x.what !== 'hold';
  const RUN_WHY = { asked: 'طلب يكلّم حد', not_understood: 'المساعد مافهمش', meaning: 'سأل «قصدك: …؟»', info: 'رد على كلام الفريق، مش سؤال', file: 'صورة أو فويس أو لينك من غير كلام', upset: 'عميل متضايق', complaint: 'شكوى', out_of_role: 'مش من شغل دوره', no_reply: 'محدش رد في المهلة', link: 'لينك للسيستم' };
  // what Claude did with a customer's message the system didn't understand (ar_runs' `brain` — decision 29); anything else there is why he didn't read it
  const BRAIN = { match: 'عرف إنها من ردودنا', answer: 'كتب رد من كلامنا', choose: 'سأل «قصدك: …؟»', team: 'سابها للفريق', upset: 'عميل متضايق', none: 'مفيش سؤال', refused: 'ماقدرش يرد', error: 'ماقدرش يرد' };
  const byClaude = (x) => ['match', 'answer', 'choose'].includes(x.brain) && SENT(x);
  const runsOn = (day) => (AR() ? AR().runs() : []).filter((x) => dayOf(x.at) === day);
  const dayBefore = (day) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  const mins = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' د'; };
  function kpis() {
    const today = runsOn(todayCairo()); const yest = runsOn(dayBefore(todayCairo()));
    const sent = today.filter(SENT).length; const sentY = yest.filter(SENT).length; const diff = sent - sentY;
    const hand = today.filter((x) => x.what === 'handoff'); const ext = today.filter(byClaude).length;
    const pendRows = PEND.map((p) => { const it = pItem(p); return [p.who, chOf(p.ch).name, p.q, it ? it.name : '—', 'فاضل ' + p.left + ' دقيقة']; });
    const unmRows = ['customers', 'makers', 'team'].flatMap((to) => UNM[to].map((u) => [u[0], u[1] ? chOf(u[1]).name : '—', TO[to], UNM_HOW[u[3]][1], u[2]]));
    const handRows = hand.map((x) => [clockOf(x.at), x.channel ? chOf(x.channel).name : '—', TO[x.aud], RUN_WHY[x.code] || '—']);
    return h('div', { class: 'cards four ar-kpis' },
      K.Stat('اترد آليًا النهارده', sent, 'رسالة', sent || sentY ? (diff > 0 ? '\u200e+' + diff + ' عن امبارح' : diff < 0 ? '\u200e−' + -diff + ' عن امبارح' : 'زي امبارح') : 'مفيش ردود آلية لسه', sent ? 'positive' : 'off'),
      K.Stat('مستني موافقة', PEND.length, 'طلب', PEND.length ? 'أقربهم بيخلص بعد ' + Math.min(...PEND.map((p) => p.left)) + ' دقيقة' : 'مفيش حاجة مستنياك', PEND.length ? 'neutral' : 'off', { title: 'مستني موافقة', headers: ['مين', 'القناة', 'كتب', 'الرد / الطلب', 'المهلة'], rows: pendRows, note: 'أول واحد يرد بيقفله للباقي.' }),
      K.Stat('اتحوّل لعضو الفريق', hand.length, 'محادثة', ext ? 'وClaude رد على ' + ext + ' السيستم مافهمهاش' : hand.length ? 'النهارده' : 'محدش اتحوّل النهارده', 'off', { title: 'محادثات اتحوّلت للفريق النهارده', headers: ['الساعة', 'القناة', 'من', 'ليه'], rows: handRows }),
      K.Stat('مالهاش كلمة مفتاحية', unmTotal(), 'رسالة', 'اتحوّل للفريق ' + unmBy('human') + ' · اتسأل بالاختيارات ' + (unmBy('menu') + unmBy('pick')) + ' · Claude رد ' + unmBy('ext'), unmTotal() ? 'negative' : 'off', { title: 'رسايل مالهاش كلمة مفتاحية', headers: ['الرسالة', 'القناة', 'من', 'اتعمل فيها إيه', 'إمتى'], rows: unmRows }));
  }

  // ---------- الفريق / العملاء / المبتكرين — the kind's tabs, then the system's elements as the boxes
  const gk = (r) => (r.kind === 'req' && r.to === 'customers' ? r.d : r.el);
  const groupsOf = (to, kind) => (kind === 'ask' ? [{ id: GEN, n: 'عام' }].concat(ASK[to].map((e) => ({ id: e.id, n: e.n }))) : kind === 'req' ? [{ id: GEN, n: 'عام' }].concat(to === 'customers' ? CUST_TYPES.map(([id, n]) => ({ id, n })) : REQ_OF[to].map((id) => ({ id, n: reqElName(id, to) })))
    : [{ id: '', n: 'عام' }].concat(REPLY_EL[to].map(([id, n]) => ({ id, n }))));
  // v25 (Safwat 5 Dec — «خلي في امكانية لاضافة اقسام فرعية باعتبار ان الاستفسارات و الردود و الطلبات اقسام رئيسية و "عام" … قسم فرعي»،
  // و«حط زرار "+ قسم فرعي" جنب العناوين الرئيسية التلاتة على الشمال»): his own sub-sections in each main section — a box like «عام»,
  // right under it. What he puts in one keeps its element (its variables and its data); the box is only where it shows on the page
  const SUBS = []; let SUBID = 0;
  const subsOf = (to, kind) => SUBS.filter((x) => x.to === to && x.kind === kind);
  const subOf = (it) => (it && it.sub && !isGen(it) ? SUBS.find((x) => x.id === it.sub && x.to === it.to && x.kind === it.kind) || null : null);
  const boxOf = (r) => (subOf(r) ? r.sub : gk(r));
  const sysBoxName = (it) => (groupsOf(it.to, it.kind).find((g) => g.id === gk(it)) || { n: 'عام' }).n;
  const boxName = (it) => (subOf(it) || {}).name || sysBoxName(it);
  // «عام» first, then his sub-sections (in his order), then the system's elements
  const boxesOf = (to, kind) => { const g = groupsOf(to, kind); return [g[0]].concat(subsOf(to, kind).map((x) => ({ id: x.id, n: x.name, own: true })), g.slice(1)); };
  // v31 (Safwat 5 Dec — «تلات نقط جمب اسم القسم الفرعي … عشان المستخدم يقدر يمسح القسم»): the system's boxes he deleted (while empty).
  // A deleted box stays off the page while it's empty; once something lands in it (a new one on its element) it's back for good
  const HID = [];
  const isHid = (to, kind, id) => HID.some((x) => x.to === to && x.kind === kind && x.id === id);
  const boxItems = (to, kind, id) => RL.filter((r) => r.to === to && r.kind === kind && boxOf(r) === id);
  const baseBox = (to, kind) => groupsOf(to, kind)[0].id;
  const plural = (kind, n) => (n === 1 ? KIND1[kind] : kind === 'reply' ? 'ردود' : kind === 'ask' ? 'استفسارات' : 'طلبات');
  const kindName = (kind) => KINDS.find((x) => x[0] === kind)[1];
  const subAddBtn = (to, kind) => Button({ size: 'sm', icon: 'plus', label: 'قسم فرعي', attrs: { class: 'btn sm ar-add ar-sub-add', 'data-ar-sub-add': to + '-' + kind, 'aria-label': 'قسم فرعي جديد في «' + kindName(kind) + '»' }, onClick: () => subAdd(to, kind) });
  const subNameErr = (to, kind, name, id) => { const n = String(name || '').trim();
    if (n.length < 2) return 'اكتب اسم القسم — حرفين على الأقل';
    if (n.length > 30) return 'الاسم لحد 30 حرف';
    if (/[<>]/.test(n)) return 'الاسم من غير < >';
    const clash = boxesOf(to, kind).find((g) => g.id !== id && norm(g.n) === norm(n));
    if (clash) return !clash.own && isHid(to, kind, clash.id) && !boxItems(to, kind, clash.id).length ? 'ده اسم القسم «' + clash.n + '» اللي اتمسح — رجّعه من «أقسام اتمسحت» تحت الأقسام' : 'فيه قسم بالاسم ده في «' + kindName(kind) + '» — اختار اسم تاني';
    return ''; };
  const boxNode = (id) => document.querySelector('[data-ar-sub="' + id + '"]') || document.querySelector('.nr-sub.ar-el[data-ar-el="' + (id || 'general') + '"]');
  const flashBoxLater = () => { setTimeout(() => { const n = boxNode(S.flashBox); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
    setTimeout(() => { const id = S.flashBox; S.flashBox = null; const n = boxNode(id); if (n) n.classList.remove('flash'); }, 2600); };
  function subAdd(to, kind, done) {
    const one = KIND1[kind].split(' ')[0];
    K.form({ title: 'قسم فرعي جديد في «' + kindName(kind) + ' — ' + TO[to] + '»', values: { name: '' }, submitLabel: 'ضيف القسم',
      fields: (f, e, set) => [K.field.text('name', 'اسم القسم', f, e, set, { required: true, maxlength: 30, placeholder: kind === 'ask' ? 'مثلًا: الشحن والتوصيل' : kind === 'req' ? 'مثلًا: طلبات المناسبات' : 'مثلًا: العروض والمناسبات' }),
        U.InlineNote({ children: 'بيظهر تحت «عام» بوكس جديد فيه «+ ' + one + '». اللي بتحطه فيه بيفضل بعنصره ومتغيراته — القسم لتنظيم الصفحة بس.' })],
      validate: (f) => { const msg = subNameErr(to, kind, f.name); return msg ? { name: msg } : {}; },
      submit: (f) => { if (noEdit(to)) return; write(AR().addSub(to, kind, f.name.trim()), (r) => { const x = { id: r.row.id, to, kind, name: r.row.name }; if (!SUBS.some((y) => y.id === x.id)) SUBS.push(x); K.toast('اتضاف القسم «' + x.name + '»', 'success');
        if (done) done(x); else { S.flashBox = x.id; R(); flashBoxLater(); } }); } });
  }
  function subRename(x) {
    K.form({ title: 'تغيير اسم القسم «' + x.name + '»', values: { name: x.name }, submitLabel: 'احفظ',
      fields: (f, e, set) => [K.field.text('name', 'اسم القسم', f, e, set, { required: true, maxlength: 30 })],
      validate: (f) => { const msg = subNameErr(x.to, x.kind, f.name, x.id); return msg ? { name: msg } : {}; },
      submit: (f) => { if (noEdit(x.to)) return; const n = f.name.trim(); write(AR().renameSub(x.id, n), () => K.toast('اتغيّر اسم القسم لـ «' + n + '»', 'success')); } });
  }
  function subMove(x, d) {
    const L = subsOf(x.to, x.kind); const i = L.indexOf(x); const j = i + d; if (i < 0 || j < 0 || j >= L.length) return;
    if (noEdit(x.to)) return; const a = SUBS.indexOf(L[i]); const b = SUBS.indexOf(L[j]); SUBS[a] = L[j]; SUBS[b] = L[i]; S.flashBox = x.id; R(); flashBoxLater(); write(AR().orderSubs(subsOf(x.to, x.kind).map((y) => y.id)));
    setTimeout(() => { const n = document.querySelector('[data-ar-sub="' + x.id + '"] .nr-sub-h [aria-haspopup=menu]'); if (n) n.focus({ preventScroll: true }); }, 80);
  }
  function subDel(x) {
    const L = RL.filter((r) => subOf(r) === x);
    K.confirm({ title: 'حذف القسم «' + x.name + '»', text: L.length ? 'القسم بس اللي هيتمسح — الـ ' + L.length + ' ' + plural(x.kind, L.length) + ' اللي فيه مش هيتمسحوا، وهيرجعوا لأماكنهم الأصلية («عام» أو قسم العنصر بتاعهم).' : 'القسم فاضي — هيتمسح على طول.', okLabel: 'احذف القسم', okType: 'danger',
      onOk: () => { if (noEdit(x.to)) return; write(AR().removeSub(x.id), () => K.toast('اتمسح القسم «' + x.name + '»' + (L.length ? ' ورجع ' + L.length + ' ' + plural(x.kind, L.length) + ' لأماكنهم' : ''), 'success')); } });
  }
  // the ⋮ of a box that isn't his: «حذف القسم» — open while it's empty, locked with the reason otherwise
  function boxMenu(to, kind, g) {
    const del = { label: 'حذف القسم', icon: 'trash' };
    if (g.id === baseBox(to, kind)) Object.assign(del, { locked: true, hint: '«عام» القسم الأساسي — مابيتمسحش' });
    else { const n = boxItems(to, kind, g.id).length;
      const one = n === 1; const what = one ? KIND1[kind] + ' واحد' : n + ' ' + plural(kind, n);
      if (n) Object.assign(del, { locked: true, hint: 'فيه ' + what + (kind === 'req' ? (one ? ' — لما تنقله أو تمسحه' : ' — لما تنقلهم أو تمسحهم') + ' القسم بيختفي لوحده' : one ? ' — انقله لقسم تاني أو امسحه الأول' : ' — انقلهم لقسم تاني أو امسحهم الأول') });
      else Object.assign(del, { danger: true, run: () => sysDel(to, kind, g) }); }
    return K.RowMenu([del], 'إجراءات القسم «' + g.n + '»');
  }
  function sysDel(to, kind, g) {
    const one = KIND1[kind].split(' ')[0];
    K.confirm({ title: 'حذف القسم «' + g.n + '»', text: 'القسم فاضي — هيختفي من الصفحة. لو ضفت ' + one + ' على «' + g.n + '» بعدين القسم بيرجع لوحده، وتقدر ترجّعه فاضي من «أقسام اتمسحت» تحت الأقسام.', okLabel: 'احذف القسم', okType: 'danger',
      onOk: () => { if (boxItems(to, kind, g.id).length || isHid(to, kind, g.id)) return; if (noEdit(to)) return; HID.push({ to, kind, id: g.id }); R(); write(AR().hide(to, kind, g.id)); K.toast('اتمسح القسم «' + g.n + '» — ترجّعه من «أقسام اتمسحت» تحت', 'success'); R(); } });
  }
  // «أقسام اتمسحت» — under the boxes: each of the system's boxes he deleted, a button that brings it back
  function hidLine(to, kind) {
    const L = HID.filter((x) => x.to === to && x.kind === kind && !boxItems(to, kind, x.id).length);
    const nameOf = (x) => (groupsOf(to, kind).find((g) => g.id === x.id) || {}).n || x.id;
    return L.length ? h('div', { class: 'ar-more ar-hid t-small', 'data-ar-hid': to + '-' + kind }, h('span', null, 'أقسام اتمسحت:'),
      L.map((x) => h('button', { type: 'button', class: 'chip', 'data-ar-unhide': x.id, title: 'رجّع القسم «' + nameOf(x) + '»', 'aria-label': 'رجّع القسم «' + nameOf(x) + '»', onClick: () => unhide(x, nameOf(x)) }, Icon('undo', 'sm'), nameOf(x)))) : null;
  }
  function unhide(x, n) { const i = HID.indexOf(x); if (i < 0 || noEdit(x.to)) return; HID.splice(i, 1); write(AR().unhide(x.to, x.kind, x.id)); S.flashBox = x.id; K.toast('رجع القسم «' + n + '»', 'success'); R(); flashBoxLater(); }
  // «انقل لقسم تاني» — one item (its ⋮) or the ones picked (the bulk bar); «مكانه الأصلي» = its element's box
  const moveOpts = (to, kind, it) => [{ value: '', label: 'مكانه الأصلي' + (it ? ' — «' + sysBoxName(it) + '»' : ' (حسب العنصر)') }].concat(subsOf(to, kind).map((x) => ({ value: x.id, label: x.name })));
  function moveTo(items, done) {
    const r0 = items[0]; const one = items.length === 1;
    K.form({ title: one ? 'انقل «' + r0.name + '» لقسم تاني' : 'انقل ' + items.length + ' ' + plural(r0.kind, items.length) + ' لقسم تاني', values: { sub: one && subOf(r0) ? r0.sub : '' }, submitLabel: 'انقل',
      fields: (f, e, set, draw) => [K.field.select('sub', 'القسم الفرعي', moveOpts(r0.to, r0.kind, one ? r0 : null), f, e, set, { search: false }),
        subsOf(r0.to, r0.kind).length ? null : U.InlineNote({ children: 'مفيش أقسام فرعية في «' + kindName(r0.kind) + '» لسه — ضيف واحد من هنا.' }),
        h('div', { class: 'arx-boxadd' }, Button({ size: 'sm', type: 'text', icon: 'plus', label: 'قسم فرعي جديد', attrs: { 'data-ar-move-subadd': '' }, onClick: () => subAdd(r0.to, r0.kind, (x) => { f.sub = x.id; R(); draw(); }) }))],
      submit: (f) => { if (noEdit(r0.to)) return; const nm = f.sub ? (SUBS.find((x) => x.id === f.sub) || {}).name : '';
        const msg = one ? 'اتنقل «' + r0.name + '» لـ «' + (nm || sysBoxName(r0)) + '»' : 'اتنقل ' + items.length + ' ' + plural(r0.kind, items.length) + (nm ? ' لـ «' + nm + '»' : ' لأماكنهم الأصلية');
        write(AR().moveItems(items.map((r) => r.id), f.sub || null), () => { if (done) done(msg); else { K.toast(msg, 'success'); S.flash = r0.id; R(); flashLater(); } }); } });
  }
  function audienceTab(to) {
    const kind = S.kind[to]; const all = RL.filter((r) => r.to === to && r.kind === kind);
    const f = S.f[to] || {}; const q = norm(S.q);
    const list = all.filter((r) => passF(r, f) && passQ(r, q));
    const sel = K.Bulk({ key: 'ar-' + to + '-' + kind, ids: list.map((r) => r.id), noun: KIND1[kind], render: R, actions: [
      { id: 'on', label: 'شغّل', icon: 'check', run: (ids, done) => { if (noEdit(to)) return; write(AR().setActive(ids, true), () => done('اتشغّل ' + ids.length)); } },
      { id: 'off', label: 'وقّف', icon: 'close', run: (ids, done) => { if (noEdit(to)) return; write(AR().setActive(ids, false), () => done('اتوقف ' + ids.length)); } },
      { id: 'move', label: 'انقل لقسم', icon: 'box', run: (ids, done) => { const its = ids.map((id) => RL.find((x) => x.id === id)).filter((r) => r && !isGen(r)); if (!its.length) { K.toast('«عام» الأساسي مكانه ثابت', 'error'); return; } moveTo(its, done); } },
      { id: 'del', label: 'حذف', icon: 'trash', danger: true, run: (ids, done) => K.confirm({ title: 'حذف ' + ids.length + ' ' + KIND1[kind], text: 'المحدد هيتمسح، والاختيارات اللي بتودّي ليه هتحوّل لموظف.', okLabel: 'احذف', okType: 'danger', onOk: () => { if (noEdit(to)) return; const keep = ids.filter((id) => isGen(RL.find((x) => x.id === id))); write(AR().removeItems(ids.filter((id) => !keep.includes(id))), () => done('اتمسح ' + (ids.length - keep.length) + (keep.length ? ' — و«' + RL.find((x) => x.id === keep[0]).name + '» أساسي ومابيتمسحش' : ''))); } }) }] });
    const search = h('label', { class: 'search-field ar-q' }, Icon('search', 'sm'), h('input', { id: 'ar-q', type: 'search', value: S.q, placeholder: 'ابحث بالاسم أو كلمة (عربي أو إنجليزي) أو جزء من الرسالة', 'aria-label': 'بحث',
      onInput: (e) => { S.q = e.target.value; const at = e.target.selectionStart; R(); focusBack('ar-q', at); } }));
    const fm = K.FilterMenu({ id: 'ar-f-' + to + '-' + kind, groups: FGROUPS(to, kind), value: f, noun: KIND1[kind], label: 'فلتر', count: (d) => all.filter((r) => passF(r, d || {}) && passQ(r, q)).length, onApply: (v) => { S.f[to] = v || {}; R(); } });
    const allBox = sel.head(); allBox.classList.add('ar-all-cb');
    const tools = h('div', { class: 'ar-tools' },
      leadNote(to),
      h('div', { class: 'ar-kinds', 'data-ar-kinds': '' }, K.SubTabs({ items: KINDS.map(([k, n]) => ({ id: k, label: n, count: RL.filter((r) => r.to === to && r.kind === k).length })), active: kind, label: 'نوع الرد', onChange: (id) => { S.kind[to] = id; S.q = ''; if (S.f[to]) delete S.f[to].box; R(); } }),
        h('div', { class: 'ar-kinds-acts', 'data-ar-kinds-acts': '' }, Button({ size: 'sm', icon: 'msg', label: 'جرّب المحادثة', attrs: { class: 'btn btn-default sm ar-try', 'data-ar-sim': to }, onClick: () => openSim(to) }), mayEdit(to) ? subAddBtn(to, kind) : null)),
      unmNote(to),
      h('div', { class: 'ar-bar' }, h('span', { class: 'ar-all' }, allBox, h('span', null, 'تحديد الكل')), search, fm,
        K.SubTabs({ items: [{ id: 'cards', label: 'الكروت' }, { id: 'tree', label: 'شكل المحادثة' }], active: S.view, label: 'طريقة العرض', onChange: (id) => { S.view = id; R(); } })),
      q || fCount(f) ? h('div', { class: 'ar-found t-small' }, h('span', null, list.length + ' من ' + all.length), Button({ size: 'sm', type: 'text', label: 'مسح البحث والفلتر', onClick: () => { S.q = ''; S.f[to] = {}; R(); } })) : null,
      sel.bar());
    if (!list.length && (q || fCount(f) || !subsOf(to, kind).length)) return [tools, K.Empty(q || fCount(f) ? 'مفيش حاجة بالبحث أو الفلتر ده' : 'مفيش ' + KINDS.find((x) => x[0] === kind)[1] + ' هنا لسه', q || fCount(f) ? 'امسح البحث أو الفلتر وجرّب تاني.' : 'دوس «+ إضافة ' + KIND1[kind] + '».', Button({ type: 'brand', icon: 'plus', label: 'إضافة ' + KIND1[kind], onClick: () => openForm(null, { to, kind }) }))];
    return [tools, S.view === 'tree' ? treeView(to, kind, list) : cardsView(to, kind, all, list, sel)];
  }
  // who answers here and what happens to a message no keyword caught — one line on every tab
  function leadNote(to) {
    const [role, lvl] = unkTo(to); const at = '«' + role + '»' + (lvl !== 'all' ? ' (' + levelName(lvl) + ')' : '');
    const how = to === 'customers' && ST.unk.ext ? ' الرسالة اللي مايفهمهاش أو مش متأكد منها بيقراها Claude على طول: لو يقصد رد من دول بيبعتهوله ويعلّم السيستم كلمته، ولو مالهاش رد عندنا بيسأله «قصدك: …؟» أو بيقوله إن رسالته وصلت، ويبلّغ ' + at + ' على رقمه.'
      : ' الرسالة اللي مالهاش كلمة مفتاحية بيفهمها هو،' + (to === 'customers' ? ' ولو كلامه قريب من حاجة معروفة بيسأله «قصدك: …؟» مرة، وإلا بيقوله إن رسالته وصلت والفريق هيرد عليه (مرة واحدة، والمحادثة بتفضل مفتوحة لو كتب سؤال)، وبيبلّغ ' + at + ' على رقمه.'
        : to === 'team' ? ' ولو مافهمش بيسأله بالاختيارات («أسأل عن حاجة» · «أطلب حاجة»)، ولو برضه مافهمش: الموظف سؤاله بيروح لمدير دوره، والمدير سؤاله بيروح لـ ' + at + '.'
        : ' ولو مافهمش بيسأله بالاختيارات («أسأل عن حاجة» · «أطلب حاجة» · «أكلّم حد»)، ولو برضه مافهمش بيبعت رسالة التحويل والمحادثة لـ ' + at + ' على رقمه.');
    return U.InlineNote({ children: [h('b', null, 'بيرد هنا «' + LEAD[to] + '»'), ' بقواعده وكلماته.' + how],
      action: Button({ size: 'sm', type: 'text', icon: 'gear', label: 'اللي مالوش رد', attrs: { 'data-ar-unk-set': to }, onClick: () => goSettings('unknown') }) });
  }
  const kindNote = (to, kind) => (kind === 'ask' ? 'كل استفسار = العنصر › نوع البيانات من نفس كتالوج التقارير والتنبيهات — ' + SCOPE[to] + (to === 'team' || to === 'makers' ? '، وبعد الجواب بيسأل «محتاج المعلومات دي في شيت؟».' : '.')
    : kind === 'req' && to === 'customers' ? 'كل طلب = نوع الطلب › العنصر اللي عليه (إضافة · تعديل · إلغاء · استرجاع · تبديل · منتج تالف · مشكلة · تعديل بياناتي) — وبعد «تأكيد» العميل بيستنى موافقة الفريق المسؤول (من «الإعدادات › الموافقة») أو بيتفتح طلب للفريق؛ الواتساب مابيعدّلش في البيانات بنفسه.'
    : kind === 'req' ? 'كل طلب = نوع الطلب × العنصر من «إضافة طلب ذكي»، وصاحبه المساعد المسؤول — ' + (to === 'team' ? 'بيتنفّذ بتأكيد العضو' + (DEF.teamReq.on ? ' وموافقة ' + whoDef(DEF.teamReq) + ' (واللي بيوافق نفسه على طول)' : '') + '، أو بلينك للسيستم.' : 'وفي الآخر بيستنى موافقة الفريق المسؤول (من «الإعدادات › الموافقة») أو بيتفتح طلب للفريق؛ الواتساب مابيعدّلش في البيانات بنفسه.')
      : 'كلمات مفتاحية ← رد ثابت، وبعده ممكن يفتح طلب للفريق أو يحوّل لموظف.');
  function unmNote(to) {
    const u = UNM[to] || []; const btn = Button({ size: 'sm', icon: 'sparkle', label: 'راجع اللي اتعلّمه', attrs: { 'data-ar-unm': to }, onClick: () => (to === 'customers' ? learnDrawer() : unmDrawer(to)) });
    if (to === 'customers') {
      const c = claudeNew(); const w = waiting().length; const q = unanswered().length;
      const parts = [c.n ? 'Claude ضاف ' + [c.replies.length ? cnt(c.replies.length, 'رد', 'ردين', 'ردود') : '', c.w ? cnt(c.w, 'كلمة', 'كلمتين', 'كلمات') : ''].filter(Boolean).join(' و') + ' وشغّالين من دلوقتي' : '',
        w ? cnt(w, 'اقتراح مستني', 'اقتراحين مستنيين', 'اقتراحات مستنية') + ' «ضيف»' : '', q ? cnt(q, 'سؤال', 'سؤالين', 'أسئلة') + ' لسه من غير رد' : ''].filter(Boolean);
      return parts.length ? h('div', { class: 'ar-notes' }, U.InlineNote({ kind: 'warning', children: [h('b', null, 'السيستم بيتعلّم من العملاء:'), ' ' + parts.join(' · ') + '.'], action: btn })) : null;
    }
    const miss = u.length ? U.InlineNote({ kind: 'warning', children: [h('b', null, 'السيستم اتعلّم ' + u.length + ' حاجة'), ' من الرسايل اللي مالهاش كلمة مفتاحية وردود الفريق عليها — كلمات لحاجة موجودة أو رد / استفسار / طلب جديد، ومستنية موافقتك.'], action: btn }) : null;
    return miss ? h('div', { class: 'ar-notes' }, miss) : null;
  }
  function cardsView(to, kind, all, list, sel) {
    const plain = !fCount(S.f[to]) && !S.q;
    const has = (g, L) => L.some((r) => boxOf(r) === g.id);
    for (let i = HID.length - 1; i >= 0; i--) if (HID[i].to === to && HID[i].kind === kind && boxItems(to, kind, HID[i].id).length) HID.splice(i, 1);
    const shown = boxesOf(to, kind).filter((g) => (g.own ? plain || has(g, list) : kind === 'req' && plain ? has(g, all) : has(g, list) || (plain && kind !== 'req' && !isHid(to, kind, g.id))));
    const on = all.filter((r) => r.on).length;
    const kinds = Object.keys(SRC).filter((k) => all.some((r) => srcOf(r) === k));
    const legend = h('div', { class: 'ar-legend', 'aria-label': 'لون حافة الكارت' }, kinds.map((k) => h('span', { class: 'ar-lg src-' + k }, h('i'), SRC[k][0])));
    const kn = KINDS.find((x) => x[0] === kind);
    return h('div', { class: 'card nr-main open ar-main', 'data-ar-main': to + '-' + kind },
      h('div', { class: 'nr-main-h' }, h('div', { class: 'nr-tog' }, h('span', { class: 'nr-ico' }, Icon(kn[2], 'sm')),
        h('span', { class: 'nr-main-t' }, h('b', null, kn[1] + ' — ' + TO[to]), h('span', { class: 'nr-main-sub' }, all.length + ' ' + (kind === 'reply' ? 'رد' : kind === 'ask' ? 'استفسار' : 'طلب') + ' · ' + (audLive(to) ? on + ' شغّال' : SHUT + ' من الإعدادات') + ' · بيرد «' + LEAD[to] + '»'))), h('span', { class: 'sp' }), legend),
      h('div', { class: 'nr-subs' }, shown.map((g) => elBox(to, kind, g, list.filter((r) => boxOf(r) === g.id), sel)),
        kind === 'req' && plain ? reqMore(to, kind, all) : null, plain ? hidLine(to, kind) : null));
  }
  // the request elements with nothing yet — one line, each a button that opens the form on it
  function reqMore(to, kind, all) {
    const cu = to === 'customers';
    const rest = cu ? CUST_TYPES.map((x) => x[0]).filter((d) => !all.some((r) => r.d === d)) : REQ_OF[to].filter((id) => !all.some((r) => r.el === id));
    return rest.length ? h('div', { class: 'ar-more t-small', 'data-ar-more': '' }, h('span', null, cu ? 'أنواع طلبات تانية:' : 'عناصر تانية من «إضافة طلب ذكي»:'),
      rest.map((id) => h('button', { type: 'button', class: 'chip', onClick: () => openForm(null, cu ? { to, kind, d: id } : { to, kind, el: id }) }, '+ ' + (cu ? verbName(id, to) : reqElName(id, to))))) : null;
  }
  function elBox(to, kind, g, L, sel) {
    const off = L.filter((r) => !r.on).length;
    const e = kind === 'ask' ? askEl(to, g.id) : null; const ct = kind === 'req' && to === 'customers' ? custType(g.id) : null;
    return h('div', Object.assign({ class: 'nr-sub ar-el' + (g.own ? ' ar-own' : '') + (S.flashBox && S.flashBox === g.id ? ' flash' : ''), 'data-ar-el': g.id || 'general' }, g.own ? { 'data-ar-sub': g.id } : {}),
      h('div', { class: 'nr-sub-h' }, h('span', { class: 'nr-sub-dot' }), h('b', null, g.n), h('span', { class: 'nr-count' }, L.length + ' ' + (L.length === 1 ? KIND1[kind] : (kind === 'reply' ? 'ردود' : kind === 'ask' ? 'استفسارات' : 'طلبات')) + (off ? ' · ' + off + ' متوقف' : '')),
        e ? h('span', { class: 'nr-count ar-dcount' }, e.d.length + ' نوع بيانات') : null, ct ? h('span', { class: 'nr-count ar-dcount ar-tels', 'data-ar-tels': g.id }, ct[2].map((x) => CUST_EL[x]).join(' · ')) : null, h('span', { class: 'sp' }),
        g.id === GEN ? h('span', { class: 'nr-count ar-gen-tag', 'data-ar-gen-tag': kind }, Icon('lock', 'sm'), 'أساسي — واحد في كل تاب') : !mayEdit(to) ? null : Button({ size: 'sm', icon: 'plus', label: KIND1[kind].split(' ')[0], attrs: { class: 'btn sm ar-add', 'data-ar-add-in': g.id || 'general', 'aria-label': KIND1[kind] + ' جديد في ' + g.n }, onClick: () => openForm(null, g.own ? { to, kind, sub: g.id } : ct ? { to, kind, d: g.id } : { to, kind, el: g.id }) }),
        !mayEdit(to) ? null : g.own ? K.RowMenu([{ label: 'تغيير الاسم', icon: 'edit', run: () => subRename(SUBS.find((x) => x.id === g.id)) },
          subsOf(to, kind)[0] && subsOf(to, kind)[0].id === g.id ? null : { label: 'حرّكه لفوق', icon: 'chevU', run: () => subMove(SUBS.find((x) => x.id === g.id), -1) },
          subsOf(to, kind).slice(-1)[0].id === g.id ? null : { label: 'حرّكه لتحت', icon: 'chevD', run: () => subMove(SUBS.find((x) => x.id === g.id), 1) },
          { label: 'حذف القسم', icon: 'trash', danger: true, run: () => subDel(SUBS.find((x) => x.id === g.id)) }].filter(Boolean), 'إجراءات القسم «' + g.n + '»') : boxMenu(to, kind, g)),
      L.length ? h('div', { class: 'nr-rules' }, L.map((r) => itemCard(r, sel))) : h('div', { class: 'nr-empty' }, Icon('msg', 'sm'), h('span', null, 'مفيش حاجة في «' + g.n + '» — «+» يضيف.')));
  }
  function itemCard(r, sel) {
    // v26 (Safwat 5 Dec — «خلي شكل الكارت و المعلومات منظمة بشكل احترافي بحيث المستخدم يقدر يقرا المعلومات بسهولة و يكون الكارت شكل منظم
    // و كلين»): the head = its name, under it its type (the colour of its edge) · its place · its languages, and the switch + ⋮; then rows
    // that each say what they are on one start line — «لما يكتب» (its words), «الرد / الجواب / أول رسالة» (the message as it goes, its
    // choices), «الخطوات», «بعدها»; and at its foot four facts in a row: «بيرد» · «وقت الإرسال» · «الموافقة» · «القنوات»
    const sk = srcOf(r); const src = SRC[sk] || SRC.text; const st = r.to === 'team' && r.how === 'link' ? null : stepsOf(r);
    const chIcons = [...new Set(r.channels.map((c) => chOf(c).icon))]; const choices = isGen(r) ? genPreview(r) : r.choices;
    const row = (k, icon, label, kids) => h('div', { class: 'ar-row', 'data-ar-row': k }, h('span', { class: 'ar-lbl' }, Icon(icon, 'sm'), label), h('div', { class: 'ar-row-v' }, kids));
    const fact = (k, label, value, attrs) => h('div', Object.assign({ class: 'ar-fact', 'data-ar-fact': k }, attrs || {}), h('dt', null, label), h('dd', null, value));
    const kw = r.keys.slice(0, 4); const more = r.keys.length - kw.length; const learnt = r.to === 'customers' ? phrasesOf(r.id) : [];
    const words = r.keys.length || r.keysEn.length || learnt.length
      ? h('div', { class: 'ar-kws' }, kw.map((x) => h('span', { class: 'ar-kw' }, x)), more > 0 ? h('span', { class: 'ar-kw more', dir: 'ltr', title: r.keys.slice(4).join(' · ') }, '+' + more) : null,
        r.keysEn.length ? h('span', { class: 'ar-kw en', dir: 'ltr', title: r.keysEn.join(' · ') }, 'EN ' + r.keysEn.length) : null,
        learnt.length ? h('button', { type: 'button', class: 'ar-kw learnt', 'data-ar-learnt': r.id, title: 'اتعلّمها من كلام العملاء: ' + learnt.slice(0, 12).map((p) => p.phrase).join(' · '), onClick: () => learntOf(r) }, Icon('sparkle', 'sm'), 'اتعلّم ' + learnt.length) : null)
      : h('span', { class: 'ar-trig-none' }, r.kind === 'reply' && r.first ? 'أول رسالة من حد جديد' : 'من اختيار في رد تاني');
    const after = r.kind === 'reply' && r.after.act === 'ticket' ? ['send', 'بيفتح طلب «' + r.after.tk + '» لـ «' + r.after.team + '» بلينك المحادثة']
      : r.kind === 'reply' && r.after.act === 'human' ? ['headset', 'المحادثة بتتحوّل لموظف']
      : r.kind === 'req' && r.to === 'team' && r.how !== 'steps' && !r.gen ? ['link', 'اللينك بيفتح «' + agentOf(r) + '» في السيستم وبوب أب «' + r.name + '» مفتوح'] : null;
    const shut = !audLive(r.to);
    return h('div', Object.assign({ class: 'nr-rule ar-rule ar-card src-' + sk + (r.on && !shut ? '' : ' off') + (shut ? ' ar-shut' : '') + (S.flash === r.id ? ' flash' : ''), 'data-ar-rule': r.id, 'data-ar-kind': r.kind }, shut ? { 'data-ar-shut': r.to } : {}),
      h('div', { class: 'ar-card-h' },
        sel.box(r.id, r.name),
        h('div', { class: 'ar-card-t' },
          h('b', { class: 'nr-name' }, r.name),
          h('div', { class: 'ar-card-sub' },
            h('span', { class: 'ar-si ar-type src-' + sk }, h('i', { 'aria-hidden': 'true' }), src[0]),
            h('span', { class: 'ar-si nr-part' + (r.kind === 'reply' && !r.el && !r.first ? ' ar-gen' : ''), title: pathOf(r) }, partOf(r) + (r.kind === 'ask' && modesOf(r).length ? ' · ' + modesText(r) : '')),
            r.textEn ? h('span', { class: 'ar-en-tag', title: 'ليه رد بالإنجليزي' }, 'EN') : null,
            isNew(r) ? h('span', { class: 'ar-ai-tag', 'data-ar-by': 'claude', title: 'Claude كتبه من كلامنا' + (fromNames(r).length ? ' في: ' + fromNames(r).join(' · ') : '') }, Icon('sparkle', 'sm'), 'ضافه Claude') : null,
            r.forRoles && r.forRoles.length ? h('span', { class: 'nr-off-tag ar-role-tag', title: 'اتعلّمه السيستم من سؤال حد في الدور ده' }, 'لدور ' + r.forRoles.join(' · ')) : null,
            r.on ? null : h('span', { class: 'nr-off-tag' }, 'متوقف'))),
        h('div', Object.assign({ class: 'nr-rule-side' }, shut ? { title: shutWhy(r.to) } : {}), K.Switch({ id: 'ar-on-' + r.id, label: shut ? SHUT : r.on ? 'شغّال' : 'متوقف', checked: r.on && !shut, disabled: shut || !mayEdit(r.to), onChange: (v) => { if (noEdit(r.to)) { R(); return; } r.on = v; R(); write(AR().setActive([r.id], v), () => K.toast((v ? 'اتشغّل' : 'اتوقف') + ' «' + r.name + '»', 'success')); } })),
        K.RowMenu(itemMenu(r), 'إجراءات')),
      h('div', { class: 'ar-card-b nr-rule-main' },
        row('keys', 'tag', 'لما يكتب', words),
        row('msg', 'msg', isGen(r) ? 'الرد' : r.kind === 'ask' ? 'الجواب' : r.kind === 'req' ? 'أول رسالة' : 'الرد',
          h('div', { class: 'ar-prev' }, h('div', { class: 'ar-prev-t' }, withVars(r.text)),
            r.textEn ? h('div', { class: 'ar-prev-en', dir: 'ltr' }, withVars(r.textEn)) : null,
            choices.length ? h('div', { class: 'ar-choices', 'aria-label': 'الاختيارات' }, choices.map((c) => h('span', { class: 'ar-choice', title: keyPath(r.to, c.to) }, c.label))) : null)),
        st ? row('steps', 'activity', 'الخطوات', h('ol', { class: 'ar-steps', 'aria-label': 'خطوات الطلب على الواتساب', 'data-ar-steps': '' }, st.map((x) => h('li', null, x)))) : null,
        isGen(r) ? row('after', 'sliders', 'بعدها', h('div', { class: 'ar-after-line', 'data-ar-gen-flow': r.kind }, h('span', null, genFlowText(r)))) : null,
        after ? row('after', after[0], 'بعدها', h('div', { class: 'ar-after-line' }, h('span', null, after[1]))) : null),
      h('dl', { class: 'ar-facts' },
        fact('agent', 'بيرد', agentOf(r), { 'data-ar-agent': '' }),
        fact('time', 'وقت الإرسال', timingText(r.timing), { 'data-ar-time': r.timing.mode }),
        fact('appr', 'الموافقة', isGen(r) ? apprText(r) : apprOf(r), { 'data-ar-appr': apprOn(r) ? 'on' : 'off' }),
        fact('ch', 'القنوات', h('span', { class: 'ar-chs', title: r.channels.map((c) => chOf(c).name).join('، ') }, chIcons.map((ic) => Icon(ic, 'sm')), h('span', null, chansText(r))))));
  }
  // the same ⋮ on a card and on its place in «شكل المحادثة» (Safwat 5 Dec — «خلي الكروت لو علي شكل المحادثة يكون في الكارت تلات نقط»)
  const itemMenu = (r) => (mayEdit(r.to) ? [isNew(r) ? { label: 'تمام على الرد ده', icon: 'check', run: () => okReply(r) } : null, { label: 'تعديل', icon: 'edit', run: () => openForm(r) }, { label: 'جرّبه في المحادثة', icon: 'play', run: () => openSim(r.to, r) },
    isGen(r) ? null : { label: 'انقل لقسم تاني', icon: 'box', run: () => moveTo([r]) },
    isGen(r) ? null : { label: 'حذف', icon: 'trash', danger: true, run: () => delItem(r) }] : [{ label: 'جرّبه في المحادثة', icon: 'play', run: () => openSim(r.to, r) }]).filter(Boolean);
  // «شكل المحادثة»: each element as the person sees it — his question, the reply filled with sample data, its buttons
  function treeView(to, kind, list) {
    const groups = boxesOf(to, kind).filter((g) => list.some((r) => boxOf(r) === g.id));
    return h('div', { class: 'ar-tree' }, groups.map((g) => {
      const its = [];
      list.filter((r) => boxOf(r) === g.id).forEach((r) => {
        const x = []; const v = sampleVars(to, r); const st = stepsOf(r);
        x.push(bub('in', sampleAsk(r), r.keys.length ? 'لو كتب: ' + r.keys.slice(0, 2).join(' · ') : r.first ? 'أول رسالة' : 'داس اختيار'),
          bub('auto', fill(r.text, v), !audLive(r.to) ? SHUT + ' من الإعدادات — مش بيتبعت' : r.on ? timingText(r.timing) + ' · ' + apprOf(r) : 'متوقف — مش بيتبعت', { head: agentOf(r) + ' · ' + r.name, choices: isGen(r) ? genPreview(r) : r.choices, off: !r.on }));
        if (st) x.push(sys('activity', 'الخطوات: ' + st.slice(0, -1).join(' ← ')), bub('auto', fill(confirmOf(r), v), 'آخر خطوة', { head: agentOf(r) + ' · الملخص', choices: [C('تأكيد', ''), C('إلغاء', '')], off: !r.on }));
        if (r.kind === 'reply' && r.after.act === 'ticket') x.push(sys('send', 'اتفتح طلب «' + r.after.tk + '» لـ «' + r.after.team + '»'));
        if (sheetOn(r) && !isGen(r)) x.push(bub('auto', SHEET_ASK[0], 'بيسأل دايمًا', { head: agentOf(r), choices: [C(SHEET_YES[0], ''), C(SHEET_NO[0], '')], off: !r.on || !audLive(r.to) }), sys('sheet', 'لو «أيوه»: ' + sheetOf(r).name));
        its.push(h('div', Object.assign({ class: 'card ar-tree-it' + (r.on && audLive(r.to) ? '' : ' off') + (S.flash === r.id ? ' flash' : ''), 'data-ar-tree-it': r.id }, audLive(r.to) ? {} : { 'data-ar-shut': r.to }),
          h('div', { class: 'ar-tree-ith' }, h('b', { title: pathOf(r) }, r.name), r.on ? null : h('span', { class: 'nr-off-tag' }, 'متوقف'), audLive(r.to) ? null : h('span', { class: 'nr-off-tag', title: shutWhy(r.to) }, SHUT), h('span', { class: 'sp' }),
            K.RowMenu(itemMenu(r), 'إجراءات «' + r.name + '»')),
          h('div', { class: 'cs-msgs ar-msgs' }, x)));
      });
      return h('section', { class: 'ar-lane', 'data-ar-col': g.id || 'general' }, h('div', { class: 'ar-lane-h' }, h('span', { class: 'nr-sub-dot' }), h('b', null, g.n), h('span', { class: 'nr-count' }, list.filter((r) => boxOf(r) === g.id).length)), h('div', { class: 'ar-tree-its' }, its));
    }));
  }
  // a bubble of the inbox (.brow / .bub — رسالتنا يمين واللي جاية شمال): in = the person, auto = our automatic reply
  function bub(kind, text, foot, o = {}) {
    const choices = (o.choices || []).filter((c) => c.label);
    return h('div', { class: 'brow ' + (kind === 'in' ? 'in' : 'out') + (o.off ? ' ar-off' : '') }, h('div', { class: 'bub b-' + kind },
      kind === 'auto' ? h('div', { class: 'bh t-small' }, Icon(o.icon || 'bot', 'sm'), o.head || 'رد آلي') : null,
      h('div', { class: 'tx', dir: o.ltr ? 'ltr' : null }, text), o.file ? fileCard(o.file) : null,
      choices.length ? h('div', { class: 'ar-wa' }, choices.slice(0, 3).map((c, j) => (o.onChoice ? h('button', { type: 'button', class: 'ar-wa-b', disabled: o.used ? '' : false, onClick: () => o.onChoice(j) }, c.label) : h('span', { class: 'ar-wa-b' }, c.label))),
        choices.length > 3 ? (o.onChoice ? h('button', { type: 'button', class: 'ar-wa-b', disabled: o.used ? '' : false, onClick: () => o.onList() }, Icon('more', 'sm'), ' اختار من القايمة (' + choices.length + ')') : h('span', { class: 'ar-wa-b' }, 'اختار من القايمة (' + choices.length + ')')) : null) : null,
      foot ? h('div', { class: 'meta t-small' }, h('span', null, foot)) : null));
  }
  function delItem(r) {
    K.confirm({ title: 'حذف «' + r.name + '»', text: 'هيتمسح، وأي اختيار بيودّيله هيحوّل لموظف.', okLabel: 'احذف', okType: 'danger', onOk: () => { if (noEdit(r.to)) return; write(AR().removeItems([r.id]), () => K.toast('اتمسح «' + r.name + '»', 'success')); } });
  }
  const flashLater = () => { setTimeout(() => { const n = document.querySelector('.ar-rule.flash, .ar-tree-it.flash'); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60); setTimeout(() => { S.flash = null; const n = document.querySelector('.ar-rule.flash, .ar-tree-it.flash'); if (n) n.classList.remove('flash'); }, 2600); };

  // ---------- «السيستم اتعلّم» — a drawer of the kit. What is done with a suggestion goes by the row itself: the list moves under an open
  // drawer (somebody writes, another member decides)
  const WORDS_MAX = 60; // ar_words_ok (0222)
  const wordsIn = (r, words) => { // the words onto a reply — false (and why) when it is full
    const L = words.map((k) => [isEn(k) ? r.keysEn : r.keys, k]).filter(([l, k]) => !l.includes(k)); const full = L.length && Math.max(r.keys.length + L.filter((x) => x[0] === r.keys).length, r.keysEn.length + L.filter((x) => x[0] === r.keysEn).length) > WORDS_MAX;
    if (full) { K.toast('«' + r.name + '» وصل لـ ' + WORDS_MAX + ' كلمة — شيل منه كلمة الأول', 'error'); return false; }
    L.forEach(([l, k]) => l.push(k)); return true; };
  function hands(to, draw, close) {
    const same = (x) => (u) => u === x || !!(x[4] && x[4].lid && u[4] && u[4].lid === x[4].lid);
    const off = (x) => { const i = UNM[to].findIndex(same(x)); if (i >= 0) UNM[to].splice(i, 1); };
    const drop = (x, how) => { if (noEdit(to)) return; off(x); if (how === 'no') LEARN_NO.add(norm(x[0])); draw(); R(); const lid = x[4] && x[4].lid; if (lid) write(AR().decideLearned(lid, how === 'no' ? 'dismissed' : 'added')); };
    const take = (x) => { if (noEdit(to)) return; const sg = sgOf(to, x);
      if (sg.t === 'kw') { const r = sgRule(to, sg); if (!r) { K.toast('الحاجة دي اتشالت — اختار مكان تاني من «عدّل»'); return; }
        const L = arr(sg.words).concat(arr(sg.wordsEn)); if (!wordsIn(r, L)) return;
        saveIt(r); K.toast('اتضافت ' + L.length + ' كلمة لـ «' + r.name + '»', 'success'); return drop(x); }
      if (sgGap(sg)) { K.toast('كمّل اللي بين [ ] الأول'); return edit(x); }
      saveIt(add({ to, kind: sg.kind, el: sg.el || '', d: sg.d || null, name: sg.name, keys: sg.words.slice(), keysEn: (sg.wordsEn || []).slice(), text: sg.text, textEn: sg.textEn || '', team: sg.kind === 'req' ? reqTeam(to, sg.d, sg.el) : '', forRoles: sg.role ? [sg.role] : undefined }));
      K.toast('اتعمل «' + sg.name + '» — شغّال من دلوقتي', 'success'); drop(x); };
    const edit = (x) => { const sg = sgOf(to, x);
      if (sg.t === 'kw') return keyToItem(to, x, draw, sg);
      close(); openForm(null, { to, kind: sg.kind, el: sg.el || '', d: sg.d, name: sg.name, keys: sg.words, keysEn: sg.wordsEn || [], text: sg.text, textEn: sg.textEn || '', forRoles: sg.role ? [sg.role] : undefined, lid: x[4] && x[4].lid }); };
    return { off, drop, take, edit };
  }
  const unmMeta = (x) => h('div', { class: 'ar-unm-meta t-small' }, x[1] ? Icon(chOf(x[1]).icon, 'sm') : null, h('span', null, [x[1] ? chOf(x[1]).name : '', x[2]].filter(Boolean).join(' · ')), K.Tag(UNM_HOW[x[3]][0], UNM_HOW[x[3]][1]),
    x[4] && x[4].about ? h('span', { class: 'ar-asks', 'data-ar-about': '' }, 'بيسأل عن: ' + x[4].about) : null);
  const saidBy = (x) => (x[4] && x[4].reply ? h('blockquote', { class: 'ar-learn-ans' }, h('b', null, 'رد ' + (x[4].who || 'الفريق') + ':'), ' ' + x[4].reply) : null);
  const enLine = (t) => (t ? h('p', { class: 'ar-learn-txt', dir: 'ltr' }, withVars(t)) : null);
  function sgCard(to, x, H) {
    const sg = sgOf(to, x); const kt = LEARN_T[sgKind(sg)]; const id = (x[4] && x[4].lid) || '';
    return U.DrawerCard({ title: '«' + x[0] + '»', cls: 'ar-unm', attrs: { 'data-ar-unm-row': id } }, null, unmMeta(x), saidBy(x),
      h('div', { class: 'ar-learn', 'data-ar-learn': sgKind(sg) }, h('span', { class: 'ar-learn-h' }, Icon('sparkle', 'sm'), h('b', null, 'السيستم اقترح'), K.Tag(kt[0], kt[1])),
        h('p', null, sgText(to, sg)), sg.t !== 'kw' ? h('p', { class: 'ar-learn-txt' + (sgGap(sg) ? ' gap' : '') }, withVars(sg.text)) : null, sg.t !== 'kw' ? enLine(sg.textEn) : null,
        sgGap(sg) ? h('p', { class: 't-small help' }, 'فيه معلومة مش في السيستم بين [ ] — «ضيف» هيفتحه تكمّله الأول.') : null),
      h('div', { class: 'ar-unm-acts' },
        Button({ size: 'sm', type: 'primary', icon: 'check', label: 'ضيف', attrs: { 'data-ar-learn-ok': id }, onClick: () => H.take(x) }),
        Button({ size: 'sm', icon: 'edit', label: 'عدّل', attrs: { 'data-ar-learn-edit': id }, onClick: () => H.edit(x) }),
        Button({ size: 'sm', type: 'text', label: 'شيل', attrs: { 'data-ar-learn-no': id }, onClick: () => { H.drop(x, 'no'); K.toast('اتشال — مش هيتقترح تاني'); } })));
  }
  // the drawer itself: drawn again when the rows change, where it was — `see(o)` gives its head and its cards
  function learnShell(see) {
    const d = U.Drawer({ label: 'السيستم اتعلّم', onClose: () => document.removeEventListener('ib:autoreply', draw) }); let seen = '';
    function draw() {
      const v = see(); const was = d.el.querySelector('.drawer-b'); const top = was && seen === v.key ? was.scrollTop : 0; const had = d.el.contains(document.activeElement); seen = v.key;
      const box = h('div', { class: 'drawer-b' }, v.cards.length ? v.cards : K.Empty(v.none[0], v.none[1]));
      d.set(h('div', { class: 'drawer-h' }, h('div', { class: 'row1' }, h('div', { class: 'ids' }, v.tags), IconButton({ icon: 'close', label: 'إغلاق', attrs: { 'data-ar-learn-x': '' }, onClick: () => d.close() })),
        h('h2', { class: 't-h4' }, 'السيستم اتعلّم'), h('div', { class: 'meta t-small' }, h('span', null, v.note)), v.tabs || null), box);
      const on = d.el.querySelector('.drawer-h .subtab[aria-selected=true]'); if (on) { // the chosen tab whole, where the row is wider than the phone
        const l = on.parentElement; const a = on.getBoundingClientRect(); const b = l.getBoundingClientRect(); if (a.left < b.left) l.scrollLeft -= b.left - a.left + 8; else if (a.right > b.right) l.scrollLeft += a.right - b.right + 8; }
      box.scrollTop = top; if (had && !d.el.contains(document.activeElement)) { const n = d.el.querySelector('.subtab[aria-selected=true]') || d.el.querySelector('[data-ar-learn-x]'); if (n) n.focus({ preventScroll: true }); }
    }
    document.addEventListener('ib:autoreply', draw);
    return { draw, close: () => d.close() };
  }
  function unmDrawer(to) {
    const s = learnShell(() => { const u = UNM[to] || []; const H = hands(to, () => s.draw(), () => s.close());
      return { key: to, tags: [K.Tag('orange', u.length + ' اقتراح'), K.Tag('neutral', TO[to])], cards: u.map((x) => sgCard(to, x, H)),
        note: 'من الرسايل اللي مالهاش كلمة مفتاحية وردود الفريق عليها — السيستم شاف الناقص في مكانه. مفيش حاجة بتشتغل غير لما تدوس «ضيف»، واللي بتشيله مابيتقترحش تاني.',
        none: ['مفيش حاجة مستنياك', 'أول ما رسالة تيجي من غير كلمة مفتاحية، السيستم هيتعلّم منها ويقترح هنا.'] }; });
    s.draw();
  }

  // ---------- the customers' «السيستم اتعلّم» (decision 28)
  const okReply = (r) => { if (noEdit(r.to)) return; r.ok = true; saveIt(r, () => K.toast('تمام — «' + r.name + '» بقى زي أي رد', 'success')); };
  const dropReply = (r) => K.confirm({ title: 'شيل «' + r.name + '»', text: 'الرد هيتمسح، وكلماته مش هتتضاف لوحدها تاني — اللي يكتبها هيروح للفريق.', okLabel: 'شيل', okType: 'danger',
    onOk: () => { if (noEdit(r.to)) return; write(AR().removeItems([r.id]), () => K.toast('اتشال «' + r.name + '»', 'success')); } });
  async function okPhrases(list, r) { if (noEdit('customers')) return; for (const p of list) { const x = await AR().decidePhrase(p.id, true); if (!x || !x.ok) return failed(x); } K.toast('تمام — ' + cnt(list.length, 'الكلمة فضلت', 'الكلمتين فضلوا', 'كلمات فضلوا', 'كلمة فضلوا') + ' لـ «' + r.name + '»', 'success'); }
  async function dropPhrase(p) { if (noEdit('customers')) return; const x = await AR().decidePhrase(p.id, false); if (!x || !x.ok) return failed(x); K.toast('اتشالت «' + p.phrase + '» — مش هتتضاف تاني', 'success'); }
  // a phrase on the wrong reply: a word of the right one (written first), and off the learned list
  function movePhrase(p, r) {
    const opts = RL.filter((x) => x.to === 'customers' && x.id !== r.id && !x.gen).map((x) => ({ value: x.id, label: KIND1[x.kind] + ' › ' + elNameOf(x) + ' › ' + x.name }));
    K.form({ title: 'انقل «' + p.phrase + '»', values: { rid: '' }, submitLabel: 'انقلها',
      fields: (f, e, set) => [K.field.select('rid', 'الرد أو الاستفسار أو الطلب الصح', opts, f, e, set, { required: true })], validate: (f) => K.req(f, ['rid']),
      submit: (f) => { const x = RL.find((y) => y.id === f.rid); if (!x || noEdit('customers') || !wordsIn(x, [p.phrase])) return; saveIt(x, async () => { const z = await AR().decidePhrase(p.id, false); if (!z || !z.ok) return failed(z); K.toast('«' + p.phrase + '» بقت كلمة من كلمات «' + x.name + '»', 'success'); }); } });
  }
  const phraseRow = (p, r) => h('li', { class: 'ar-ph', 'data-ar-ph': String(p.id) }, h('span', { class: 'ar-ph-t' }, h('bdi', null, '«' + p.phrase + '»')),
    mayEdit('customers') ? h('span', { class: 'ar-ph-a' }, Button({ size: 'sm', type: 'text', label: 'انقلها', attrs: { 'aria-label': 'انقل «' + p.phrase + '» لرد تاني', 'data-ar-ph-move': '' }, onClick: () => movePhrase(p, r) }),
      Button({ size: 'sm', type: 'text', label: 'شيل', attrs: { 'aria-label': 'شيل «' + p.phrase + '»', 'data-ar-ph-no': '' }, onClick: () => dropPhrase(p) })) : null);
  // the phrases of one reply, from its card
  function learntOf(r) {
    const box = h('div', { class: 'ar-learnt', 'data-ar-learnt-list': r.id }); let m = null;
    const fill0 = () => { const L = phrasesOf(r.id); if (!L.length) { if (m) m.close(); return; } box.replaceChildren(h('p', { class: 't-small help' }, 'جمل من كلام العملاء السيستم اتعلّم إنها «' + r.name + '» — بتشتغل بعد كلمات الفريق. اللي في غير مكانها انقلها أو شيلها.'), h('ul', { class: 'ar-phs' }, L.map((p) => phraseRow(p, r)))); };
    m = U.Modal({ title: 'اتعلّم لـ «' + r.name + '»', body: [box], footer: [Button({ label: 'إغلاق', onClick: () => m.close() })], onClose: () => document.removeEventListener('ib:autoreply', fill0) });
    document.addEventListener('ib:autoreply', fill0); fill0();
  }
  const core = (text) => { const t = String(text || '').replace(/•+/g, ' '); return (AM.rest(AM.words(t)) || norm(t)).split(' ').filter(Boolean).slice(0, 4).join(' '); }; // what he asks, without the greeting
  function learnDrawer() {
    let tab = null; const to = 'customers';
    const s = learnShell(() => {
      const H = hands(to, () => s.draw(), () => s.close()); const N = claudeNew(); const W = waiting(); const Q = unanswered();
      const TABS = [['claude', 'Claude ضاف', N.n], ['wait', 'مستني «ضيف»', W.length], ['ask', 'لسه من غير رد', Q.length]]; if (!tab) tab = (TABS.find((x) => x[2]) || TABS[0])[0];
      const may = mayEdit(to); const acts = (...L) => (may ? h('div', { class: 'ar-unm-acts' }, L) : null);
      const V = {
        claude: { note: 'ردود وكلمات Claude ضافها من كلام العملاء وشغّالة من دلوقتي. «تمام» بتخلّيها زي أي رد، و«شيل» بتوقفها ومابتتضافش تاني.',
          none: ['مفيش حاجة جديدة ضافها Claude', ST.unk.ext ? 'أول ما يعرف رسالة السيستم مافهمهاش، اللي اتعلّمه هيظهر هنا.' : 'Claude مقفول من «الإعدادات › الرد الآلي › اللي مالوش رد».'],
          cards: () => N.replies.map((r) => U.DrawerCard({ title: '«' + r.name + '»', cls: 'ar-unm', attrs: { 'data-ar-cl': r.id } }, null,
            h('div', { class: 'ar-unm-meta t-small' }, h('span', null, whenOf(r.at)), K.Tag('gold', 'رد جديد')),
            h('p', { class: 'ar-learn-txt' }, withVars(r.text)), enLine(r.textEn),
            h('div', { class: 'ar-kws' }, r.keys.concat(r.keysEn).map((k) => h('span', { class: 'ar-kw', dir: isEn(k) ? 'ltr' : null }, k))),
            fromNames(r).length ? h('p', { class: 't-small help' }, 'كتبه من كلامنا في: ' + fromNames(r).map((n) => '«' + n + '»').join(' · ')) : null,
            acts(Button({ size: 'sm', type: 'primary', icon: 'check', label: 'تمام', attrs: { 'data-ar-cl-ok': r.id }, onClick: () => okReply(r) }),
              Button({ size: 'sm', icon: 'edit', label: 'عدّل', attrs: { 'data-ar-cl-edit': r.id }, onClick: () => { s.close(); openForm(r); } }),
              Button({ size: 'sm', type: 'text', label: 'شيل', attrs: { 'data-ar-cl-no': r.id }, onClick: () => dropReply(r) }))))
            .concat(N.words.map(([r, L]) => U.DrawerCard({ title: 'كلمات لـ «' + r.name + '»', cls: 'ar-unm', attrs: { 'data-ar-cl-words': r.id } }, null,
              h('div', { class: 'ar-unm-meta t-small' }, h('span', null, whenOf(L[0].at)), K.Tag('brand', KIND1[r.kind] + ' موجود')),
              h('ul', { class: 'ar-phs' }, L.map((p) => phraseRow(p, r))),
              acts(Button({ size: 'sm', type: 'primary', icon: 'check', label: L.length > 1 ? 'تمام عليهم كلهم' : 'تمام', attrs: { 'data-ar-cl-words-ok': r.id }, onClick: () => okPhrases(L, r) }))))) },
        wait: { note: 'اقتراحات من ردود الفريق على العملاء' + (ST.unk.learn === false ? '، ومن اللي Claude عرفه' : '') + '. مفيش حاجة بتشتغل غير لما تدوس «ضيف»، واللي بتشيله مابيتقترحش تاني.', none: ['مفيش اقتراحات مستنياك', 'لما حد من الفريق يرد على سؤال السيستم مايعرفوش، رده بيبقى اقتراح هنا بعد شوية.'], cards: () => W.map((x) => sgCard(to, x, H)) },
        ask: { note: 'أسئلة السيستم مالقاش لها رد وراحت للفريق. اكتب الرد مرة، والمرة الجاية يرد لوحده.', none: ['مفيش أسئلة من غير رد', 'كل اللي العملاء كتبوه ليه رد أو اتشال.'],
          cards: () => Q.map((x) => { const id = (x[4] && x[4].lid) || ''; const conv = x[4] && x[4].conv; const CO = window.IBChatOpen;
            return U.DrawerCard({ title: '«' + x[0] + '»', cls: 'ar-unm', attrs: { 'data-ar-ask': id } }, null, unmMeta(x), saidBy(x),
              acts(Button({ size: 'sm', type: 'primary', icon: 'edit', label: 'اكتب الرد', attrs: { 'data-ar-ask-write': id }, onClick: () => { s.close(); openForm(null, { to, kind: 'reply', el: '', name: (x[4] && x[4].about) || core(x[0]), keys: [core(x[0])].filter(Boolean), text: (x[4] && x[4].reply) || '', lid: id }); } }),
                Button({ size: 'sm', icon: 'tag', label: 'كلمة لرد موجود', attrs: { 'data-ar-ask-word': id }, onClick: () => keyToItem(to, x, () => s.draw(), null) }),
                conv && CO && CO.can() ? Button({ size: 'sm', icon: 'msg', label: 'المحادثة', attrs: { 'data-ar-ask-chat': id }, onClick: () => CO.conv(conv) }) : null,
                Button({ size: 'sm', type: 'text', label: 'شيل', attrs: { 'data-ar-ask-no': id }, onClick: () => { H.drop(x, 'no'); K.toast('اتشال من القايمة'); } }))); }) } }[tab];
      return { key: tab, tags: [K.Tag('neutral', TO[to])], note: V.note, none: V.none, cards: V.cards(),
        tabs: K.SubTabs({ items: TABS.map(([id, label, count]) => ({ id, label, count })), active: tab, label: 'اللي السيستم اتعلّمه', onChange: (id) => { tab = id; s.draw(); } }) };
    });
    s.draw();
  }
  function keyToItem(to, x, redraw, sg) {
    const opts = RL.filter((r) => r.to === to).map((r) => ({ value: r.id, label: KIND1[r.kind] + ' › ' + elNameOf(r) + ' › ' + r.name }));
    const r0 = sg ? sgRule(to, sg) : null; const H = hands(to, redraw, () => {});
    K.form({ title: 'ضيف «' + x[0] + '» كلمة لـ…', values: { rid: r0 ? r0.id : to === 'customers' ? '' : opts[0] ? opts[0].value : '', kw: sg ? sg.words[0] || (sg.wordsEn || [])[0] || '' : to === 'customers' ? core(x[0]) : x[0].replace(/[؟?]/g, '').trim() }, submitLabel: 'ضيف الكلمة',
      fields: (f, e, set) => [K.field.select('rid', 'الرد أو الاستفسار أو الطلب', opts, f, e, set, { required: true }), K.field.text('kw', 'الكلمة', f, e, set, { required: true, help: 'تقدر تقصّرها لكلمة أو كلمتين بس — والإنجليزي بيروح للكلمات الإنجليزي لوحده' })],
      validate: (f) => Object.assign(K.req(f, ['rid', 'kw']), f.kw.trim().length > 60 ? { kw: 'لحد 60 حرف' } : {}),
      submit: (f) => { const r = RL.find((y) => y.id === f.rid); const k = f.kw.trim(); if (!r || noEdit(to) || !wordsIn(r, [k])) return; const lid = x[4] && x[4].lid; H.off(x); saveIt(r, () => { if (lid) AR().decideLearned(lid, 'added'); }); K.toast('اتضافت «' + k + '» لـ «' + r.name + '»', 'success'); redraw(); R(); } });
  }

  // ---------- الفريق: its settings live in «الإعدادات › الرد الآلي › الفريق»
  function whoAdd(redraw) {
    K.form({ title: 'مين يطلب من المساعدين على رقم الفريق', values: { role: ROLES.find((r) => !TEAM.who.some((w) => w[0] === r)) || ROLES[0], level: 'all' }, submitLabel: 'ضيف',
      fields: (f, e, set) => [K.field.select('role', 'الدور', ROLES, f, e, set, { required: true }), h('div', { class: 'nr-opts' }, K.Radios({ name: 'ar-who-level', label: 'المستوى', value: f.level, options: LEVELS.map(([k, n, s]) => ({ value: k, label: n, hint: s })), onChange: (v) => set('level', v, true) }))],
      submit: (f) => { const i = TEAM.who.findIndex((w) => w[0] === f.role); if (i >= 0) TEAM.who[i][1] = f.level; else TEAM.who.push([f.role, f.level]); ST.dirty = true; (redraw || R)(); } });
  }

  // ---------- مستني موافقة — a reply waiting for the team, and an employee's request waiting for his manager
  function approvalsTab() {
    const card = (p) => {
      const it = pItem(p); const team = p.ref[0] === 'team';
      const req = !!it && it.kind === 'req'; const ans = it ? fill(req ? confirmOf(it) : it.text, sampleVars(p.ref[0], it)) : '';
      return h('section', { class: 'card ar-pend' + (team ? ' ar-pend-team' : ''), 'data-ar-pend': p.id },
        h('div', { class: 'ar-pend-h' }, U.Avatar(p.who), h('b', null, p.who), p.role ? h('span', { class: 't-small help' }, p.role) : null, K.Tag('neutral', chOf(p.ch).name, chOf(p.ch).icon), h('span', { class: 'grow' }), K.Tag(p.left <= 5 ? 'error' : 'orange', 'فاضل ' + p.left + ' دقيقة', 'clock')),
        h('div', { class: 'cs-msgs ar-msgs' }, bub('in', p.q, p.who), bub('auto', ans, team ? 'مستني موافقة مدير دوره' : req ? 'العميل أكّد — مستني موافقتك' : 'مستني موافقتك', { head: (it ? agentOf(it) : 'رد آلي') + ' · «' + (it ? it.name : '') + '»', choices: !team && !req && it ? it.choices : [] })),
        h('div', { class: 'ar-pend-f' }, h('span', { class: 't-small help' }, (team ? 'طلب «موظف» — بيتنفّذ بصلاحياته بعد موافقة مدير دوره' : req ? 'طلب ' + WHO[p.ref[0]] + ' — بعد موافقة ' + whoText(it) + ' بيتنفّذ و' + WHO[p.ref[0]] + ' بيوصله «تم»' : 'بيوصل لـ ' + (it ? whoText(it) + ' — المهلة ' + it.approval.timeout + ' دقيقة' : '')) + (it && apprOn(it) ? ' · على ' + chText(it.approval) + ' · بعد المهلة: ' + afterText(it) : '')), h('span', { class: 'grow' }),
          Button({ type: 'danger', size: 'sm', label: 'رفض', attrs: { 'data-ar-no': p.id }, onClick: () => decide(p, 'no') }),
          team || req ? null : Button({ size: 'sm', icon: 'edit', label: 'عدّل وابعت', attrs: { 'data-ar-edit-send': p.id }, onClick: () => editSend(p, ans) }),
          Button({ type: 'primary', size: 'sm', icon: 'check', label: 'موافقة', attrs: { 'data-ar-ok': p.id }, onClick: () => decide(p, 'ok') })));
    };
    return [U.InlineNote({ children: 'كل طلب موافقة بيوصل على القنوات اللي متحددة له (الجرس · الإيميل · الواتساب)، وأول واحد يرد بيقفله للباقي. ولو المهلة خلصت بيحصل اللي متحدد في «بعد المهلة» — تذكير الموظف، إبلاغ مدير الدور أو الإدارة، أو إرسال تلقائي؛ ومن غير «إرسال تلقائي» بيفضل مستني هنا. وطلب الموظف لو مديره رفض مفيش حاجة بتتكتب.' }),
      PEND.length ? h('div', { class: 'ar-pends' }, PEND.map(card)) : K.Empty('مفيش حاجة مستنية موافقتك', 'أول ما رد أو طلب يحتاج موافقة هيظهر هنا وفي الجرس.'),
      K.TableSection({ title: 'اتقرر النهارده', noun: ['قرار', 'القرارات'], when: 'النهارده', body: U.Table({ headers: ['المحادثة', 'الرد / الطلب', 'القرار', 'مين', 'إمتى'], rows: HIST.map((x) => [x[0], x[1], K.Tag(x[2][0], x[2][1]), x[3], x[4]]) }) })];
  }
  function decide(p, how) {
    // phase 5 (0248): the decision on the server — the first who decides closes it for the rest; approved = a request for the item's team,
    // and the requester is told on his own conversation by the next tick (5 minutes)
    const A = AR(); if (!A || !A.decide) { K.toast('القرار من هنا محتاج تحديث الصفحة — اعمل رفريش', 'error'); return; }
    const it = pItem(p); const team = p.ref[0] === 'team';
    const go = async (ok, note) => {
      const r = await A.decide(p.id, ok, note);
      if (!r || !r.ok) { K.toast((r && r.message) || 'حصلت مشكلة — جرّب تاني', 'error'); hydrate(); R(); return; }
      const i = PEND.indexOf(p); if (i >= 0) PEND.splice(i, 1);
      HIST.unshift([p.who, it ? it.name : p.q, ok ? ['success', 'اتوافق — اتفتح للفريق'] : ['error', 'اترفض'], 'إنت', 'دلوقتي']);
      K.toast(ok ? 'اتوافق — اتفتح طلب «' + (it ? it.name : p.q) + '» للفريق، و' + p.who + ' هيوصله إن طلبه اتوافق عليه' : 'اترفض — ' + p.who + ' هيوصله إن طلبه مااتنفّذش والمحادثة اتحوّلت للفريق', 'success'); R();
    };
    if (how === 'ok') return go(true, '');
    if (how === 'no') return K.form({ title: 'رفض الطلب — ' + p.who, values: { note: '' }, submitLabel: 'رفض',
      note: U.InlineNote({ children: team ? 'الملاحظة بتوصل للموظف على الواتساب.' : 'الملاحظة (لو كتبتها) بتوصل لصاحب الطلب على الواتساب — من غير أرقام.' }),
      fields: (f, e, set) => [K.field.area('note', 'السبب (اختياري)', f, e, set, { rows: 3 })],
      validate: (f) => (String(f.note || '').length > 300 ? { note: 'لحد 300 حرف' } : /[<>]/.test(String(f.note || '')) ? { note: 'من غير < >' } : {}),
      submit: (f) => go(false, String(f.note || '').trim()) });
    K.toast('الرد ده بيتعدّل ويتبعت من صفحة المحادثة', 'info');
  }
  function editSend(p, ans) {
    K.form({ title: 'عدّل الرد وابعته — ' + p.who, values: { text: ans }, submitLabel: 'ابعت', note: U.InlineNote({ children: 'التعديل للرسالة دي بس — الرد نفسه مابيتغيّرش.' }),
      fields: (f, e, set) => [K.field.area('text', 'الرسالة', f, e, set, { required: true, rows: 4 })], validate: (f) => K.req(f, ['text']), submit: () => decide(p, 'edit') });
  }

  // ---------- التقارير — the same reports as «الإجراءات الذكية» (element «الرسايل»)
  function reportsTab() {
    const A = AR(); const RB = window.IBReportBlocks; const rg = RB && RB.rangeOf ? RB.rangeOf('reports') : null;
    if (A && rg && A.ensureRuns) A.ensureRuns(rg.from, rg.to);
    const inRg = (at) => !rg || (dayOf(at) >= rg.from && dayOf(at) <= rg.to);
    const runs = (A ? A.runs() : []).filter((x) => inRg(x.at)); const sent = runs.filter(SENT);
    const convs = new Set(sent.filter((x) => x.conversation_id).map((x) => x.conversation_id));
    const handed = new Set(runs.filter((x) => x.what === 'handoff' && x.conversation_id).map((x) => x.conversation_id));
    const solved = [...convs].filter((cv) => !handed.has(cv)).length;
    const hand = runs.filter((x) => x.what === 'handoff').length; const ext = runs.filter(byClaude).length; const en = sent.filter((x) => x.lang === 'en').length;
    const count = (list, key) => { const m = new Map(); list.forEach((x) => { const k = key(x); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const kinds = KINDS.map(([k, n]) => [n, sent.filter((x) => x.what === k).length]);
    const chs = count(sent, (x) => (x.channel ? chOf(x.channel).name : null));
    const top = count(sent.filter((x) => ['reply', 'ask', 'req'].includes(x.what) && x.item_id), (x) => { const it = RL.find((r) => r.id === x.item_id); return it ? pathOf(it) : null; }).slice(0, 8);
    const mx = (a) => Math.max(1, ...a.map((x) => x[1]));
    const bars = (list, tone) => (list.some((x) => x[1]) ? list.map(([n, v]) => U.BarRow({ tone, label: n, value: K.n0(v), pct: v / mx(list) })) : [h('p', { class: 't-small help' }, 'مفيش ردود آلية في الفترة دي.')]);
    // the approvals in the period by role (ar_approvals_list — the ones the member may see)
    const byRole = new Map();
    (A ? A.approvals() : []).filter((p) => inRg(p.created_at)).forEach((p) => (p.roles || []).forEach((r0) => { const n = r0 === SELF ? 'دور العضو' : rname(r0);
      const x = byRole.get(n) || { ok: 0, no: 0, late: 0, ms: 0, n: 0 }; if (p.status === 'approved' || p.status === 'done') x.ok += 1; if (p.status === 'rejected') x.no += 1; if (p.status === 'expired') x.late += 1;
      if (p.decided_at) { x.ms += Date.parse(p.decided_at) - Date.parse(p.created_at); x.n += 1; } byRole.set(n, x); }));
    const roleRows = [...byRole.entries()].map(([n, x]) => [n, K.Num(String(x.ok)), K.Num(String(x.no)), K.Num(String(x.late)), x.n ? mins(x.ms / x.n) : '—']);
    const tm = runs.filter((x) => x.aud === 'team');
    const read = runs.filter((x) => BRAIN[x.brain]); const brows = [...new Set(Object.values(BRAIN))].map((n) => [n, read.filter((x) => BRAIN[x.brain] === n).length]).filter((x) => x[1]);
    return [h('div', { class: 'cards four ar-kpis' },
        K.Stat('اترد آليًا', K.n0(sent.length), 'رسالة', 'على ' + K.n0(convs.size) + ' محادثة في الفترة', sent.length ? 'positive' : 'off'),
        K.Stat('اتحل من غير موظف', convs.size ? Math.round((solved / convs.size) * 100) + '%' : '—', '', 'محادثات مااتحوّلتش لعضو من الفريق', 'off'),
        K.Stat('اتحوّل لعضو الفريق', K.n0(hand), 'محادثة', ext ? 'وClaude رد على ' + ext : 'في الفترة', 'off'),
        K.Stat('باللغة الإنجليزي', K.n0(en), 'رسالة', 'اترد عليها بالإنجليزي', 'off')),
      h('div', { class: 'ar-grid2' },
        K.Section('حسب النوع', bars(kinds, 'brand'), null, { sub: 'بعدد مرات الرد', th: false }),
        K.Section('القنوات', bars(chs, 'gold'), null, { sub: 'الردود الآلية على كل قناة', th: false })),
      K.Section('رسايل قراها Claude', read.length ? brows.map(([n, v]) => U.BarRow({ tone: 'brand', label: n, value: K.n0(v), pct: v / mx(brows) })) : [h('p', { class: 't-small help' }, 'مفيش رسايل اتقرت في الفترة دي.')], null, { sub: 'رسايل العملاء اللي السيستم مافهمهاش', th: false }),
      K.Section('أكتر حاجة اتسألت', bars(top, 'brand'), null, { sub: 'المكان كامل: مين › النوع › العنصر › نوع البيانات', th: false }),
      K.TableSection({ title: 'الموافقات لكل دور', noun: ['دور', 'الأدوار'], body: roleRows.length ? U.Table({ headers: ['الدور', 'اتوافق', 'اترفض', 'المهلة خلصت', 'متوسط الوقت'], rows: roleRows }) : h('p', { class: 't-small help' }, 'مفيش موافقات في الفترة دي.') }),
      K.Section('طلبات الفريق على الواتساب', K.Kv([['اتنفّذت بالخطوات', K.n0(tm.filter((x) => x.what === 'req' && x.result === 'sent' && x.code !== 'link').length) + ' طلب'], ['اتفتحت باللينك في السيستم', K.n0(tm.filter((x) => x.what === 'req' && x.code === 'link').length) + ' طلب'],
        ['تقارير اتبعتت شيت', K.n0(tm.filter((x) => x.what === 'sheet').length) + ' شيت'], ['«ده مش من شغل دورك»', K.n0(tm.filter((x) => x.what === 'scope').length) + ' رسالة']]), null, { th: false }),
      h('p', { class: 't-small src-note' }, 'المصدر: سجل الرد الآلي على السيرفر (أعداد بس — من غير نص رسايل ولا أرقام تليفونات) بفترة صفحة التقارير، والموافقات اللي تقدر تشوفها.')];
  }

  // ------------------------------------------------------------------ «إضافة» — the alert form's shape: numbered steps, its side
  const defEl = (to, kind) => (kind === 'ask' ? ASK[to][0].id : kind === 'req' ? (to === 'customers' ? CUST_TYPES[0][2][0] : REQ_OF[to][0]) : '');
  const defD = (to, kind, el) => (kind === 'ask' ? ((askEl(to, el) || ASK[to][0]).d[0] || [])[0] : kind === 'req' ? 'add' : null);
  function blank(to, kind, el) {
    const k = kind || 'reply'; let e = el != null ? el : defEl(to, k);
    if (k === 'ask' && !askEl(to, e)) e = defEl(to, k);
    if (k === 'req' && !REQ_OF[to].includes(e)) e = defEl(to, k);
    if (k === 'reply' && e && !REPLY_EL[to].some((x) => x[0] === e)) e = '';
    const b = Object.assign(base(to, k), { id: null, to, kind: k, el: e, d: defD(to, k, e), modes: k === 'ask' ? defModes(to, e, defD(to, k, e)) : [], name: '',
      file: to === 'team' && k === 'ask', team: k === 'req' ? reqTeam(to, defD(to, k, e), e) : '' });
    b.approval = Object.assign({ timeout: timeoutDef(b) }, apprDefault(b)); b.timing = timeDefault(b);
    return b;
  }
  function openForm(r, pre) {
    const to0 = (pre && pre.to) || (r && r.to) || (TO[S.tab] ? S.tab : 'customers');
    const k0 = (pre && pre.kind) || (r && r.kind) || S.kind[to0] || 'reply';
    const f = r ? clone(r) : Object.assign(blank(to0, k0, pre && pre.el != null ? pre.el : null), pre ? Object.fromEntries(['keys', 'keysEn', 'name', 'text', 'textEn', 'd', 'forRoles', 'sub'].filter((k) => pre[k] != null).map((k) => [k, Array.isArray(pre[k]) ? pre[k].slice() : pre[k]])) : {});
    // a customer's request opened on a type (its box's «+», «أنواع طلبات تانية») starts on that type's first element and its team
    if (!r && f.kind === 'req' && f.to === 'customers') { if (!custType(f.d)) f.d = CUST_TYPES[0][0]; if (!elsOf(f.d, f.to).includes(f.el)) f.el = elsOf(f.d, f.to)[0]; f.team = reqTeam(f.to, f.d, f.el); }
    if (!r) f.approval = Object.assign({ timeout: f.approval.timeout }, apprDefault(f));
    // while the approval is still the agreed default it follows the request / the team picked; once he changed it, it is his
    const follow = (fn) => { const keep = !apprSame(f.approval, apprDefault(f)); fn(); if (!keep) Object.assign(f.approval, apprDefault(f)); };
    let errs = {}; let m = null; let plang = 'ar';
    // what the AI wrote in this form — marked «AI — راجع» / ✦ until the member edits it (the studio's rule)
    const AI = { keys: new Set(), text: false, en: false, ch: 0, skipped: [] }; let aiBusy = false;
    // v15 (Safwat 5 Dec — «راجع تصميم البوب اب لإضافة رد او استفسار او طلب و اعيد تصميمهم بشكل احترافي ومنظم»): one layout for the
    // three. The steps (a new one) or the tabs (an edited one) in one slim row; under it two panes that scroll each on its own — the
    // step's fields on the right, «شكله عند …» and «الملخص» always in view on the left. A step = its head (icon, title, one line), then
    // groups split by a thin line — no box inside a box; choices pick as cards with an icon; the message is one editor with «عربي /
    // English» on top and «ضيف متغير» / the AI under it; the request's steps a timeline; each choice a card of its own
    const body = h('div', { class: 'arx' });
    const TO_ICON = { team: 'briefcase', customers: 'users', makers: 'package' };
    const KIND_ICON = { reply: 'msg', ask: 'search', req: 'zap' };
    const stepHead = (icon, title, note) => h('header', { class: 'arx-head' }, h('span', { class: 'arx-head-ic', 'aria-hidden': 'true' }, Icon(icon, 'sm')),
      h('div', { class: 'arx-head-t' }, h('h3', null, title), note ? h('p', null, note) : null));
    const grp = (key, title, note, kids, o = {}) => h('section', Object.assign({ class: 'arx-grp' + (o.panel ? ' panel' : '') }, key ? { 'data-ar-sec': key } : {}, title ? { 'aria-label': title } : {}),
      title ? h('div', { class: 'arx-grp-h' + (o.icon ? ' has-ic' : '') }, o.icon ? h('span', { class: 'arx-grp-ic', 'aria-hidden': 'true' }, Icon(o.icon, 'sm')) : null, h('b', null, title), o.count != null ? h('span', { class: 'nr-count' }, String(o.count)) : null, o.tag || null,
        o.end ? h('span', { class: 'arx-grp-end' }, o.end) : null, note ? h('span', { class: 'arx-grp-note' }, note) : null) : null,
      kids);
    // option cards = a radio group: an icon, the name and one line under it; the arrows move the pick (RTL: ← is the next one)
    function cards(name, label, value, options, onChange, o = {}) {
      const lid = 'arx-l-' + name; const any = options.some((x) => x.value === value);
      const pick = (v) => { if (v !== value) onChange(v); };
      const group = h('div', Object.assign({ class: 'arx-cards' + (options.some((x) => x.icon) ? '' : ' plain'), role: 'radiogroup', 'data-ar-cards': name, style: '--n:' + options.length }, o.bare ? { 'aria-label': label } : { 'aria-labelledby': lid }),
        options.map((x, i) => { const on = x.value === value;
          return h('button', { type: 'button', class: 'arx-card' + (on ? ' on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false', tabindex: on || (!any && i === 0) ? '0' : '-1', 'data-v': x.value, onClick: () => pick(x.value),
            onKeydown: (e) => { const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault();
              const nx = options[(i + d + options.length) % options.length].value; pick(nx);
              setTimeout(() => { const n = body.querySelector('[data-ar-cards="' + name + '"] [data-v="' + nx + '"]'); if (n) n.focus(); }); } },
            x.icon ? h('span', { class: 'arx-card-ic', 'aria-hidden': 'true' }, Icon(x.icon, 'sm')) : null,
            h('span', { class: 'arx-card-t' }, h('b', null, x.label, x.badge ? h('em', { class: 'arx-badge' }, x.badge) : null), x.hint ? h('span', null, x.hint) : null),
            h('span', { class: 'arx-card-ok', 'aria-hidden': 'true' }, Icon('check', 'sm'))); }));
      return o.bare ? group : h('div', { class: 'arx-field' }, h('span', { class: 'arx-label', id: lid }, label), group);
    }
    // a new one in steps (Safwat 5 Dec — five numbered circles on top, the first on the right); an edited one in tabs (Safwat 5 Dec)
    const FS = () => [
      { key: 'what', title: 'لمين وعن إيه', errs: ['name'] },
      { key: 'keys', title: 'الكلمات المفتاحية', errs: ['keys'] },
      { key: 'body', title: f.kind === 'ask' ? 'الجواب' : f.kind === 'req' ? 'الطلب' : 'الرد', errs: ['text'] },
      { key: 'send', title: 'الإرسال والموافقة', errs: ['n', 'arole', 'ach'] },
      { key: 'ch', title: 'القنوات', errs: ['channels'] },
    ];
    let at = 0; let seen = r ? 4 : 0;
    const checkAll = () => {
      const e = {};
      if (!f.name.trim()) e.name = 'اكتب الاسم';
      const key = f.id ? keyOf(f) : f.kind === 'reply' ? '' : keyOf(f);
      if (!f.keys.length && !f.keysEn.length && !(f.kind === 'reply' && f.first) && !(key && RL.some((x) => x.to === f.to && x.id !== f.id && x.choices.some((c) => c.to === key)))) e.keys = 'ضيف كلمة واحدة على الأقل (عربي أو إنجليزي) — أو خلّي رد تاني يودّي ليه باختيار';
      if (!f.text.trim()) e.text = f.kind === 'req' ? 'اكتب أول رسالة في الطلب' : 'اكتب الرسالة';
      else if (/\[[^\]]*\]/.test(f.text + ' ' + f.textEn)) e.text = 'كمّل اللي بين [ ] — دي معلومة الذكاء الاصطناعي مايعرفهاش';
      else { const sv = strayVar(f, f.text) || strayVar(f, f.textEn); if (sv) e.text = '{' + sv + '} مش من متغيرات «' + varPath(f) + '» — اختار من «ضيف متغير»'; }
      if (f.timing.mode === 'wait' && (f.timing.n < 1 || (f.timing.unit === 'h' ? f.timing.n > 23 : f.timing.n > 59))) e.n = f.timing.unit === 'h' ? 'من ساعة لحد 23 ساعة' : 'من دقيقة لحد 59 دقيقة';
      if (f.approval.on && !apprRoles(f.approval).length) e.arole = 'اختار دور واحد على الأقل يوافق';
      if (f.approval.on && !apprChs(f.approval).length) e.ach = 'اختار قناة واحدة على الأقل';
      if (!f.channels.length) e.channels = 'اختار قناة واحدة على الأقل';
      return e;
    };
    const checkStep = (i) => { const e = checkAll(); return Object.fromEntries(Object.entries(e).filter(([k]) => FS()[i].errs.includes(k))); };
    const focusStep = () => setTimeout(() => {
      const mn = body.querySelector('.arx-main'); if (mn) mn.scrollTop = 0; const mb = m && m.el ? m.el.querySelector('.modal-b') : null; if (mb) mb.scrollTop = 0;
      const bad = body.querySelector('.arx-main [aria-invalid=true]'); const n = bad || body.querySelector('.arx-main input:not([type=hidden]):not([type=radio]):not([type=checkbox]), .arx-main textarea') || body.querySelector('.arx-step.on button, .ar-ftabs [aria-selected=true]');
      if (n) n.focus({ preventScroll: true });
    });
    const goStep = (i) => { if (i < 0 || i >= 5 || i > seen) return; at = i; errs = {}; draw(); focusStep(); };
    const next = () => { const e = checkStep(at); if (Object.keys(e).length) { errs = e; draw(); focusStep(); return; } errs = {}; at = Math.min(at + 1, 4); seen = Math.max(seen, at); draw(); focusStep(); };
    const tabsNav = () => {
      const fs = FS(); const t = K.MainTabs({ items: fs.map((st) => ({ id: 'arf-' + st.key, label: st.title })), active: 'arf-' + fs[at].key, label: 'الأجزاء',
        onChange: (id) => { const i = fs.findIndex((st) => 'arf-' + st.key === id); if (i < 0 || i === at) return; at = i; errs = {}; draw(); focusStep(); } });
      t.setAttribute('data-ar-tabs', ''); t.classList.add('ar-ftabs');
      t.querySelectorAll('[role=tab]').forEach((b, k) => { b.setAttribute('data-ar-tab', fs[k].key); if (Object.keys(checkStep(k)).length) { b.classList.add('bad'); b.setAttribute('aria-label', fs[k].title + ' — ناقصها حاجة'); } });
      setTimeout(() => { const on = t.querySelector('[aria-selected=true]'); const bar = on && on.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      return t;
    };
    // the steps in one row: a circle and the name inline, a line between them that turns green as they are done
    const stepper = () => { const fs = FS(); return h('nav', { class: 'arx-steps', 'aria-label': 'الخطوات', 'data-ar-stepper': '' },
      h('ol', null, fs.map((st, i) => {
        const done = i !== at && i <= seen; const ok = !Object.keys(checkStep(i)).length;
        return h('li', { class: 'arx-step' + (i === at ? ' on' : '') + (done ? ' done' : '') + (done && !ok ? ' bad' : ''), 'data-ar-stp': st.key },
          h('button', Object.assign({ type: 'button', disabled: i > seen ? '' : false, 'aria-label': 'الخطوة ' + (i + 1) + ' من ' + fs.length + ': ' + st.title + (done && !ok ? ' — ناقصها حاجة' : ''), onClick: () => goStep(i) }, i === at ? { 'aria-current': 'step' } : {}),
            h('span', { class: 'arx-step-n', 'aria-hidden': 'true' }, done && ok ? Icon('check', 'sm') : String(i + 1)), h('span', { class: 'arx-step-t' }, st.title)));
      }))); };
    const foot = () => {
      if (!m) return; const last = at === 4; const fs = FS();
      if (r) { m.setFooter(Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }), h('span', { class: 'grow' }), Button({ type: 'primary', icon: 'check', label: 'حفظ التعديلات', attrs: { 'data-ar-save': '' }, onClick: save })); return; }
      m.setFooter(...[Button({ type: 'text', label: 'إلغاء', onClick: () => m.close() }), h('span', { class: 'grow' }),
        h('span', { class: 'arx-foot-at', 'aria-live': 'polite' }, 'خطوة ' + (at + 1) + ' من ' + fs.length),
        at > 0 ? Button({ icon: 'chevR', label: 'السابق', attrs: { 'data-ar-prev-step': '' }, onClick: () => goStep(at - 1) }) : null,
        !last ? Button({ type: 'primary', iconEnd: 'chevL', label: 'التالي', attrs: { 'data-ar-next': '', 'aria-label': 'التالي: ' + fs[at + 1].title }, onClick: next }) : null,
        last ? Button({ type: 'primary', icon: 'check', label: 'حفظ', attrs: { 'data-ar-save': '' }, onClick: save }) : null].filter(Boolean));
    };
    // the title follows the kind picked in step 1, and the head says to whom (and, edited, which kind)
    const head = () => {
      const hd = m && m.el ? m.el.querySelector('.modal-h') : null; if (!hd) return; const t = hd.querySelector('h2');
      if (t) t.textContent = r ? 'تعديل «' + r.name + '»' : 'إضافة ' + KIND1[f.kind];
      const n = h('div', { class: 'arx-hchips', 'data-ar-hchips': '' }, h('span', { class: 'arx-hchip' }, Icon(TO_ICON[f.to], 'sm'), TO[f.to]), r ? h('span', { class: 'arx-hchip k' }, Icon(KIND_ICON[f.kind], 'sm'), KIND1[f.kind]) : null);
      const c = hd.querySelector('[data-ar-hchips]'); if (c) c.replaceWith(n); else if (t) t.after(n);
    };
    const sideNow = () => { const s = body.querySelector('.arx-side'); if (!s) return; const top = s.scrollTop; const n = side(); s.replaceWith(n); n.scrollTop = top; };
    const chg = (fn, redraw = true) => (v) => { fn(v); if (redraw) draw(); else sideNow(); };
    // the audience or the kind changed: what it is about goes back to that one's first (its words stay)
    const reset = () => { const b = blank(f.to, f.kind, null); Object.assign(f, { el: b.el, d: b.d, modes: b.modes, approval: b.approval, file: b.file, team: b.team, channels: chansFor(f.to), choices: [], first: false, after: b.after, how: 'both', mgr: true, sub: '' }); };
    // the team's own line under «عن إيه» (Safwat 5 Dec): who can ask for it — his role's permissions; the send time and the approval
    // are chosen in «الإرسال والموافقة» (v17)
    const policyLine = () => {
      if (f.to !== 'team') return null;
      const rs = rolesOf(f); const all = rs.length === ROLES.length;
      return h('div', { class: 'arx-policy', 'data-ar-policy': 'role' }, Icon(f.kind === 'req' ? 'users' : 'zap', 'sm'),
        h('span', null, f.kind === 'req' ? 'يقدر يطلبه: ' + (all ? 'كل الفريق' : rs.join(' · ')) + ' — بصلاحيات دوره'
          : 'بيجاوب لـ: ' + (all ? 'كل الفريق' : rs.join(' · ')) + (all ? '' : ' — وغيرهم: «ده مش من شغل دورك»' + (DEF.scope.offer ? ' وطلب لفريق «' + homeTeam(f) + '»' : ''))));
    };
    // v25: the sub-section it shows in — «مكانه الأصلي» (its element's box) or one of his; «+ قسم فرعي جديد» adds one and picks it
    function boxField() {
      return grp('box', 'القسم الفرعي', 'مكانه في الصفحة بس — العنصر هو اللي بيحدد المتغيرات والبيانات', [h('div', { class: 'arx-boxrow', 'data-ar-boxrow': '' },
        U.Select({ id: 'ar-f-sub', label: 'القسم', value: subOf(f) ? f.sub : '', search: false, options: moveOpts(f.to, f.kind, f), onChange: (v) => { f.sub = v || ''; sideNow(); } }),
        Button({ size: 'sm', type: 'text', icon: 'plus', label: 'قسم فرعي جديد', attrs: { 'data-ar-f-subadd': '' }, onClick: () => subAdd(f.to, f.kind, (x) => { f.sub = x.id; R(); draw(); }) }))]);
    }
    function aboutFields() {
      if (f.gen) return [h('p', { class: 'arx-agent', 'data-ar-gen-about': f.kind }, Icon('sliders', 'sm'), h('span', null, genFlowText(f))), policyLine()];
      if (f.kind === 'ask') { const e = askEl(f.to, f.el) || ASK[f.to][0]; const sp = modeSpec(f.to, f.el, f.d); const mo = modeOpts(f.to, f.el, f.d);
        return [h('div', { class: 'arx-row3', 'data-ar-ask': '' },
            U.Select({ id: 'ar-f-el', label: 'العنصر', required: true, value: e.id, search: false, options: ASK[f.to].map((x) => ({ value: x.id, label: x.n })), onChange: (v) => { f.el = v; f.d = askEl(f.to, v).d[0][0]; f.modes = defModes(f.to, f.el, f.d); draw(); } }),
            U.Select({ id: 'ar-f-d', label: 'نوع البيانات', required: true, value: f.d, search: false, options: e.d.map((x) => ({ value: x[0], label: x[1] })), onChange: (v) => { f.d = v; f.modes = defModes(f.to, f.el, f.d); draw(); } }),
            K.MultiPick({ id: 'ar-f-m', label: 'الوضع', field: true, placeholder: 'كل الأوضاع (' + mo.length + ')', options: mo, value: modesOf(f), onChange: (v) => { f.modes = v.length >= mo.length ? [] : v; sideNow(); } })),
          h('p', { class: 'arx-help', 'data-ar-mode-help': '' }, (sp.det ? 'اختار التفصيلة اللي الرد عنها — والجواب بيتملي منها من بيانات السيستم للمنتج اللي بيسأل عليه. من غير اختيار = كل التفاصيل.' : sp.kind === 'filter' ? 'من غير اختيار = كل الأوضاع — بيجاوب لما يكون في وضع من دول، وغير كده المحادثة بتتحوّل للفريق.' : 'من غير اختيار = كله — دول اللي بيتقالوا في الجواب.') + (sp.note ? ' ' + sp.note + '.' : '')),
          h('p', { class: 'arx-agent' }, Icon('bot', 'sm'), h('span', null, 'بيجاوب «' + agentOf(f) + '» — ' + SCOPE[f.to] + '.')), policyLine()]; }
      if (f.kind === 'req') { const cu = f.to === 'customers';
        return [h('div', { class: 'arx-row2' },
          U.Select({ id: 'ar-f-d', label: 'نوع الطلب', required: true, value: f.d, search: false, options: typesOf(f.el, f.to).map((v) => ({ value: v, label: verbName(v, f.to) })),
            onChange: (v) => { follow(() => { f.d = v; if (cu) { if (!elsOf(v, f.to).includes(f.el)) f.el = elsOf(v, f.to)[0]; f.team = reqTeam(f.to, v, f.el); } }); draw(); } }),
          U.Select({ id: 'ar-f-el', label: 'العنصر', required: true, value: f.el, search: false, options: elsOf(f.d, f.to).map((x) => ({ value: x, label: reqElName(x, f.to) })),
            onChange: (v) => { follow(() => { f.el = v; if (!cu) { if (!verbsOf(v, f.to).includes(f.d)) f.d = verbsOf(v, f.to)[0]; f.team = REQ_TEAM[v] || f.team || 'خدمة العملاء'; } }); draw(); } })),
        cu ? h('p', { class: 'arx-help', 'data-ar-type-help': f.d }, 'عناصر «' + verbName(f.d, f.to) + '»: ' + elsOf(f.d, f.to).map((x) => reqElName(x, f.to)).join(' · ')) : null,
        h('p', { class: 'arx-agent' }, Icon('bot', 'sm'), h('span', null, f.to === 'team' ? 'صاحبه «' + ownerOf(f.d, f.el) + '» — نفس «إضافة طلب ذكي» في السيستم، وبصلاحيات العضو.' : '«' + LEAD[f.to] + '» بيسأل الخطوات، والطلب بيروح لفريق «' + f.team + '».')), policyLine()]; }
      const other = RL.find((x) => x.to === f.to && x.kind === 'reply' && x.first && x.id !== f.id);
      return [h('div', { class: 'arx-row2' }, U.Select({ id: 'ar-f-el', label: 'العنصر (اختياري)', value: f.el || '', search: false, options: [{ value: '', label: 'عام — مش تبع عنصر' }].concat(REPLY_EL[f.to].map(([id, n]) => ({ value: id, label: n }))), onChange: (v) => { f.el = v; draw(); } }),
          h('div', { class: 'arx-first' }, K.Switch({ id: 'ar-f-first', label: 'يتبعت لوحده مع أول رسالة', help: 'من حد جديد، لو رسالته مفيهاش سؤال', checked: !!f.first, onChange: (v) => { f.first = v; delete errs.keys; draw(); } }))),
        f.first && other ? h('p', { class: 'arx-warn' }, Icon('alert', 'sm'), h('span', null, '«' + other.name + '» هو أول رسالة دلوقتي — الحفظ بيخلّي ده مكانه.')) : null, policyLine()];
    }
    // «الكلمات المفتاحية»: a box of words per language — the words in it, the next one typed at its end (Enter / ، adds it, ⌫ on an empty
    // box takes the last back), the suggestions under it
    function kwCol(lang) {
      const en = lang === 'en'; const list = en ? f.keysEn : f.keys; const id = en ? 'ar-f-kwen' : 'ar-f-kw';
      const SG = en ? SUGG_EN : SUGG; const sg = (f.d === 'details' ? [].concat(...modesOfDet(f).slice(0, 3).map((x) => SG[x] || [])) : SG[f.d] || SG[f.el] || []).filter((k) => !list.some((x) => norm(x) === norm(k)));
      const inp = h('input', { id, class: 'arx-tok-in', type: 'text', dir: en ? 'ltr' : null, autocomplete: 'off', 'aria-label': en ? 'كلمة بالإنجليزي' : 'كلمة بالعربي', 'aria-invalid': errs.keys ? 'true' : null, 'aria-describedby': errs.keys ? 'ar-f-kw-err' : null, placeholder: list.length ? (en ? 'Add a word…' : 'ضيف كلمة…') : (en ? 'Type a word, press Enter' : 'اكتب كلمة ودوس Enter'),
        onKeydown: (ev) => { if (ev.key === 'Enter' || ev.key === ',' || ev.key === '،') { ev.preventDefault(); addKw(lang, ev.target.value); }
          else if (ev.key === 'Backspace' && !ev.target.value && list.length) { const k = list.pop(); AI.keys.delete(norm(k)); draw(); focusBack(id); } } });
      return h('div', { class: 'arx-kw', 'data-ar-kw': lang },
        h('div', { class: 'arx-kw-h' }, h('label', { for: id }, en ? 'بالإنجليزي' : 'بالعربي'), h('span', { class: 'nr-count' }, String(list.length))),
        h('div', { class: 'arx-tok' + (errs.keys ? ' bad' : ''), dir: en ? 'ltr' : null, onClick: (e) => { if (e.target === e.currentTarget) inp.focus(); } },
          list.map((k, i) => { const ai = AI.keys.has(norm(k));
            return h('span', Object.assign({ class: 'arx-chip' + (ai ? ' ai' : '') }, ai ? { title: 'من الذكاء الاصطناعي — راجعها' } : {}), ai ? Icon('sparkle', 'sm') : null, h('span', null, k),
              h('button', { type: 'button', class: 'x', 'aria-label': 'شيل ' + k, onClick: () => { list.splice(i, 1); AI.keys.delete(norm(k)); draw(); focusBack(id); } }, Icon('close', 'sm'))); }),
          inp),
        sg.length ? h('div', { class: 'arx-sugg' }, h('span', null, 'اقتراحات'), sg.slice(0, 6).map((k) => h('button', { type: 'button', class: 'arx-sugg-b', dir: en ? 'ltr' : null, onClick: () => addKw(lang, k) }, Icon('plus', 'sm'), k))) : null);
    }
    const addKw = (lang, k) => { k = String(k || '').trim(); const list = lang === 'en' ? f.keysEn : f.keys; if (!k || list.some((x) => norm(x) === norm(k))) { focusBack(lang === 'en' ? 'ar-f-kwen' : 'ar-f-kw'); return; } list.push(k); delete errs.keys; draw(); focusBack(lang === 'en' ? 'ar-f-kwen' : 'ar-f-kw'); };
    // «ضيف متغير»: one menu by subject (who wrote · the product · the order · the account and reports), each with what it fills today
    const VAR_GROUPS = [['عن صاحب الرسالة', ['الاسم', 'المبتكر', 'العضو', 'الدور', 'المدير', 'المساعد', 'الاختيار']],
      ['المنتج', ['المنتج', 'SKU', 'السعر', 'السعر_قبل_الخصم', 'المقاسات', 'الألوان', 'الخامة', 'الوزن', 'الستايل', 'المخزون', 'منتج_المبتكر', 'القيمة']],
      ['الأوردر', ['رقم_الأوردر', 'رقم_الأوردر_الفرعي', 'حالة_الأوردر', 'حالة_المنتجات', 'تاريخ_التأكيد', 'ميعاد_الشحن', 'المنتجات', 'إجمالي_الأوردر', 'العربون', 'الباقي', 'طرق_الدفع', 'الأوردرات_الفرعية', 'الجديد', 'أرقام_الأوردرات', 'المتأخر', 'أرقام_المتأخر', 'ميعاد_البيك_أب']],
      ['الحساب والتقارير', ['الرصيد', 'طلب_السحب', 'ميعاد_التحويل', 'التقرير', 'الفترة', 'الملخص', 'الملف']]];
    const taOf = () => body.querySelector(plang === 'en' ? '#ar-f-texten' : '#ar-f-text');
    const putVar = (v) => { const ta = taOf(); if (!ta) return; const s = ta.selectionStart ?? ta.value.length, e = ta.selectionEnd ?? s; ta.focus(); ta.setRangeText('{' + v + '}', s, e, 'end');
      if (plang === 'en') { f.textEn = ta.value; aiSeen('en'); } else { f.text = ta.value; delete errs.text; aiSeen('text'); } sideNow(); tipNow(); countNow(); };
    function varMenu(close) {
      const v = sampleVars(f.to, f); const own = elVars(f);
      // v21: the element's own (the same as its report's columns) first, then the person's — nothing else is in the list
      const groups = [['من «' + varPath(f) + '»', own], ['عن ' + WHO[f.to], varsFor(f).filter((x) => !own.includes(x))]].filter(([, l]) => l.length);
      // not the kit's «.menu» (a field's list that stays under its field): a tool menu from the editor's foot — it turns up when the
      // room under it is short, the list scrolls inside, and on a phone it is a sheet from the bottom
      const menu = h('div', { class: 'arx-varmenu', role: 'menu', 'aria-label': 'المتغيرات', 'data-popover-root': '', 'data-ar-varmenu': '' },
        h('div', { class: 'arx-varlist' }, groups.map(([n, l]) => h('div', { class: 'arx-varg', role: 'group', 'aria-label': n }, h('span', { class: 'arx-varg-h', 'aria-hidden': 'true' }, n),
          l.map((x) => h('button', { type: 'button', role: 'menuitem', class: 'arx-var', 'data-ar-var': x, title: VMEAN[x] || null, onClick: () => { close(true); putVar(x); } },
            h('code', null, '{' + x + '}'), v[x] ? h('span', { class: 'arx-var-s' }, String(v[x])) : null))))));
      menu.addEventListener('keydown', (e) => { const items = [...menu.querySelectorAll('[role=menuitem]')]; const i = items.indexOf(document.activeElement); if (!items.length) return;
        if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        if (e.key === 'Home') { e.preventDefault(); items[0].focus(); } if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); } });
      return menu;
    }
    // the message: one editor — the language on its head («English» optional), the words, then «ضيف متغير» · the AI · how long it is
    const aiTip = () => (String(f.text || '').trim() ? 'أعد الكتابة' : 'اكتب بالذكاء الاصطناعي');
    const tipNow = () => { const b = body.querySelector('[data-ar-ai] .arx-tool-t'); if (b) b.textContent = aiTip(); };
    const countOf = () => { const n = (plang === 'en' ? f.textEn : f.text).length; return n ? n + ' حرف' : ''; };
    const countNow = () => { const c = body.querySelector('[data-ar-count]'); if (c) c.textContent = countOf(); };
    function editor() {
      const en = plang === 'en'; const id = en ? 'ar-f-texten' : 'ar-f-text';
      const lab = f.kind === 'req' ? 'أول رسالة' : f.kind === 'ask' ? 'الجواب' : 'نص الرد'; const bad = !en && !!errs.text;
      const ta = h('textarea', { id, class: 'arx-ta', rows: '5', dir: en ? 'ltr' : null, 'aria-describedby': 'arx-ed-help', 'aria-invalid': bad ? 'true' : null,
        placeholder: en ? 'Hi {' + BASE_V[f.to][0] + '} 👋 …' : 'اكتب زي ما بتكلّم ' + WHO[f.to] + '…' });
      ta.value = en ? f.textEn : f.text;
      ta.addEventListener('input', () => { if (en) { f.textEn = ta.value; aiSeen('en'); } else { f.text = ta.value; if (errs.text) { delete errs.text; syncErr(); const ed = ta.closest('.arx-edw'); if (ed) { const box = ed.querySelector('.arx-ed'); if (box) box.classList.remove('bad'); const fe = ed.querySelector('.ferr'); if (fe) fe.remove(); } ta.removeAttribute('aria-invalid'); } aiSeen('text'); tipNow(); } sideNow(); countNow(); });
      const langs = h('div', { class: 'arx-langs', role: 'tablist', 'aria-label': 'لغة الرسالة' },
        [['ar', 'عربي'], ['en', 'English']].map(([k, n]) => h('button', { type: 'button', role: 'tab', class: 'arx-lang' + (plang === k ? ' on' : ''), 'aria-selected': plang === k ? 'true' : 'false', 'aria-controls': id, 'data-ar-lang': k,
          onClick: () => { if (plang === k) return; plang = k; draw(); focusBack(k === 'en' ? 'ar-f-texten' : 'ar-f-text'); } }, n, k === 'en' && !f.textEn.trim() ? h('span', { class: 'arx-opt' }, 'اختياري') : null)));
      const vb = h('button', { type: 'button', class: 'arx-tool', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-ar-var-btn': '' }, h('span', { class: 'arx-brace', 'aria-hidden': 'true' }, '{ }'), h('span', null, 'ضيف متغير'), Icon('chevD', 'sm'));
      const vwrap = h('span', { class: 'arx-varwrap' }, vb);
      const pop = U.popover(vwrap, vb, (close) => varMenu((quiet) => (quiet ? pop.close() : close())));
      vb.addEventListener('click', () => pop.toggle());
      const ai = en ? h('button', { type: 'button', class: 'arx-tool ai', 'data-ar-tr': '', onClick: () => {
            if (!f.text.trim()) { K.toast('اكتب الرد بالعربي الأول'); return; }
            run('بيترجم…', () => { f.textEn = aiAnswerOf(f, '').textEn; AI.en = true; return 'اترجم — راجعه قبل الحفظ'; }); } }, Icon('sparkle', 'sm'), h('span', { class: 'arx-tool-t' }, 'ترجم من العربي'))
        : h('button', { type: 'button', class: 'arx-tool ai', 'data-ar-ai': '', onClick: () => aiAnswer('ar') }, Icon('sparkle', 'sm'), h('span', { class: 'arx-tool-t' }, aiTip()));
      const tag = AI[en ? 'en' : 'text'] ? h('span', { class: 'fl-aitag', 'data-ar-aitag': en ? 'en' : 'text' }, 'AI — راجع') : null;
      return h('div', { class: 'arx-edw' },
        h('div', { class: 'arx-ed' + (bad ? ' bad' : ''), 'data-ar-editor': '' },
          h('div', { class: 'arx-ed-h' }, h('label', { for: id, class: 'arx-label' }, lab, en ? null : h('span', { class: 'arx-req', 'aria-hidden': 'true' }, ' *')), tag, h('span', { class: 'grow' }), langs),
          ta,
          h('div', { class: 'arx-ed-tools' }, vwrap, ai, h('span', { class: 'grow' }), h('span', { class: 'arx-count', 'data-ar-count': '' }, countOf()))),
        h('p', { class: 'arx-help', id: 'arx-ed-help' }, en ? 'لو الرسالة جت بالإنجليزي بيتبعت ده — وفاضي = الرد العربي بيتترجم وقت الإرسال.' : 'المتغيرات بين { } بتتملي من بيانات ' + WHO[f.to] + ' وقت الإرسال — واللي بين [ ] لازم تكمّله.'),
        bad ? h('p', { class: 'ferr t-small', role: 'alert' }, errs.text) : null);
    }
    // a choice under the message = where it leads (استفسار · طلب · رد · موظف) › the system's element › its data type / request / reply › the name he sees
    const defaultKey = (t) => (t === 'ask' ? 'ask:' + ASK[f.to][0].id + ':' + ASK[f.to][0].d[0][0] : t === 'req' ? ((RL.find((x) => x.to === f.to && x.kind === 'req' && x.on) && keyOf(RL.find((x) => x.to === f.to && x.kind === 'req' && x.on))) || 'req:add:' + elsOf('add', f.to)[0]) : t === 'reply' ? 'reply:' + ((RL.find((x) => x.to === f.to && x.kind === 'reply' && x.id !== f.id) || {}).id || '') : 'human');
    function choiceRow(c, i) {
      const p = keyParts(c.to);
      const setKey = (key) => { const was = autoName(f.to, c.to); c.to = key; if (!c.label.trim() || c.label === was) { c.label = autoName(f.to, key); delete c.labelEn; } draw(); };
      const none = (id, label) => U.Select({ id, label, value: '', disabled: true, search: false, options: [{ value: '', label: '—' }] });
      let a, b;
      if (p.t === 'ask') { const e = askEl(f.to, p.a) || ASK[f.to][0];
        a = U.Select({ id: 'ar-f-ce' + i, label: 'العنصر', value: e.id, search: false, options: ASK[f.to].map((x) => ({ value: x.id, label: x.n })), onChange: (v) => setKey('ask:' + v + ':' + askEl(f.to, v).d[0][0]) });
        b = U.Select({ id: 'ar-f-cd' + i, label: 'نوع البيانات', value: p.c ? p.b + ':' + p.c : p.b, search: false, options: [].concat(...e.d.map((x) => (x[0] === 'details' ? [{ value: 'details', label: 'التفاصيل — كلها' }].concat(DET.map(([md, n]) => ({ value: 'details:' + md, label: 'التفاصيل › ' + n }))) : [{ value: x[0], label: x[1] }]))), onChange: (v) => setKey('ask:' + e.id + ':' + v) }); }
      else if (p.t === 'req') { const cu = f.to === 'customers';
        a = U.Select({ id: 'ar-f-cd' + i, label: 'نوع الطلب', value: p.a, search: false, options: typesOf(p.b, f.to).map((v) => ({ value: v, label: verbName(v, f.to) })), onChange: (v) => setKey('req:' + v + ':' + (cu && !elsOf(v, f.to).includes(p.b) ? elsOf(v, f.to)[0] : p.b)) });
        b = U.Select({ id: 'ar-f-ce' + i, label: 'العنصر', value: p.b, search: false, options: elsOf(p.a, f.to).map((x) => ({ value: x, label: reqElName(x, f.to) })), onChange: (v) => setKey('req:' + (cu || verbsOf(v, f.to).includes(p.a) ? p.a : verbsOf(v, f.to)[0]) + ':' + v) }); }
      else if (p.t === 'reply') { const reps = RL.filter((x) => x.to === f.to && x.kind === 'reply' && x.id !== f.id);
        a = none('ar-f-ce' + i, 'العنصر'); b = U.Select({ id: 'ar-f-cd' + i, label: 'الرد', value: p.a, search: false, options: reps.map((x) => ({ value: x.id, label: x.name })), onChange: (v) => setKey('reply:' + v) }); }
      else { a = none('ar-f-ce' + i, 'العنصر'); b = none('ar-f-cd' + i, 'التفصيلة'); }
      const self = f.id && keyOf(f) === c.to; const miss = p.t !== 'human' && !self && !target(f.to, c.to);
      return h('div', { class: 'arx-ch', 'data-ar-ch': String(i) },
        h('div', { class: 'arx-ch-h' }, h('span', { class: 'arx-ch-n', 'aria-hidden': 'true' }, String(i + 1)), h('span', { class: 'arx-ch-path' }, keyPath(f.to, c.to)), h('span', { class: 'grow' }),
          IconButton({ icon: 'close', label: 'شيل الاختيار ' + (i + 1), onClick: () => { f.choices.splice(i, 1); draw(); } })),
        h('div', { class: 'arx-ch-f' },
          U.Select({ id: 'ar-f-ct' + i, label: 'بيودّي لـ', value: p.t, search: false, options: [{ value: 'ask', label: 'استفسار' }, { value: 'req', label: 'طلب' }, { value: 'reply', label: 'رد' }, { value: 'human', label: 'موظف' }], onChange: (v) => setKey(defaultKey(v)) }),
          a, b, U.TextInput({ id: 'ar-f-c' + i, label: 'اسم الزرار', value: c.label, placeholder: autoName(f.to, c.to) || 'اسم الاختيار', maxlength: 24, onInput: chg((v) => { c.label = v; delete c.labelEn; }, false) })),
        miss ? h('p', { class: 'arx-warn', 'data-ar-ch-miss': String(i) }, Icon('alert', 'sm'), h('span', null, 'مفيش حاجة شغّالة في «' + keyPath(f.to, c.to) + '» — الاختيار ده هيحوّل لموظف لحد ما تتعمل.')) : null);
    }
    const choicesBlock = () => h('div', { 'data-ar-choices': '' }, grp('choices', 'الاختيارات تحت الرسالة', 'كل اختيار زرار تحت الرسالة بيودّي لاستفسار أو طلب أو رد أو موظف — أول 3 زراير، والزيادة لحد 10 بتبقى «اختار من القايمة»', [
      f.choices.length ? h('div', { class: 'arx-chs' }, f.choices.map((c, i) => choiceRow(c, i))) : null,
      f.choices.length < 10 ? h('div', null, Button({ size: 'sm', icon: 'plus', label: f.choices.length ? 'ضيف اختيار تاني' : 'ضيف اختيار', attrs: { 'data-ar-ch-add': '' }, onClick: () => { const k = defaultKey('ask'); f.choices.push({ label: autoName(f.to, k), to: k }); draw(); focusBack('ar-f-ct' + (f.choices.length - 1)); } }))
        : h('p', { class: 'arx-help' }, 'وصلت لأقصى عدد (10 اختيارات).')],
      { count: f.choices.length + ' / 10', tag: AI.ch ? h('span', { class: 'fl-aitag', 'data-ar-aitag': 'ch' }, 'AI — راجع') : null }));
    // «طلب ذكي»: the request's own steps as a line of numbered points, the summary with «تأكيد» last
    function reqBlock() {
      const st = stepsOf(f);
      return grp('steps', 'خطوات الطلب على الواتساب', 'نفس خطوات «إجراءات ذكية» في شات المساعد — بالاختيارات، وآخرها ملخص بزرار «تأكيد» مكان بوب أب السيستم', [
        h('ol', { class: 'arx-tl', 'data-ar-steps-f': '' }, st.map((x, i) => h('li', { class: i === st.length - 1 ? 'last' : null }, h('span', { class: 'arx-tl-n', 'aria-hidden': 'true' }, i === st.length - 1 ? Icon('check', 'sm') : String(i + 1)), h('span', null, x)))),
        f.to === 'team' ? cards('ar-f-how', 'طريقة التنفيذ', f.how, [{ value: 'steps', label: 'خطوات في الواتساب', hint: 'لحد ما الفورم تتملي', icon: 'msg' }, { value: 'link', label: 'لينك للسيستم', hint: 'بيفتح «' + ownerOf(f.d, f.el) + '» والبوب أب مفتوح', icon: 'link' }, { value: 'both', label: 'الاتنين', hint: 'العضو يختار', icon: 'sliders' }], (v) => { f.how = v; draw(); }) : null,
        f.to === 'team' && f.el === 'hr' ? h('p', { class: 'arx-help' }, 'طلب الموارد البشرية بيروح لمديره زي أي طلب إجازة أو سلفة في السيستم.') : null,
        f.to !== 'team' ? h('div', { class: 'arx-row2' }, U.Select({ id: 'ar-f-team', label: 'الطلب بيروح لفريق', value: f.team, options: ROLES.map((x) => ({ value: x, label: x })), onChange: (v) => { follow(() => { f.team = v; }); draw(); } }),
          h('p', { class: 'arx-help arx-mid' }, 'بعد «تأكيد» ' + WHO[f.to] + (apprOn(f) ? ' وموافقة ' + whoText(f) : '') + ' بيتفتح طلب لـ «' + f.team + '» بالتفاصيل ولينك المحادثة — الواتساب مابيعدّلش في البيانات بنفسه.')) : null]);
    }
    function afterBlock() {
      return grp('after', 'بعد الرد الآلي', 'السيستم يعمل إيه بعد ما الرد الآلي ده يوصل ' + TO_WHO[f.to], [
        cards('ar-f-after', 'بعد الرد الآلي', f.after.act, [{ value: 'none', label: 'ولا حاجة', hint: 'المساعد يكمّل يرد على الرسايل الجاية', icon: 'check' }, { value: 'ticket', label: 'يفتح طلب للفريق', hint: 'طلب في «طلبات الفريق» بلينك المحادثة', icon: 'ticket' }, { value: 'human', label: 'يحوّل لموظف', hint: 'المحادثة لحد من الفريق، والمساعد يسكت', icon: 'headset' }], (v) => { f.after.act = v; draw(); }, { bare: true }),
        f.after.act === 'ticket' ? h('div', { class: 'arx-row2' }, U.Select({ id: 'ar-f-tteam', label: 'الفريق', value: f.after.team, options: ROLES.map((x) => ({ value: x, label: x })), onChange: (v) => { f.after.team = v; sideNow(); } }),
          U.Select({ id: 'ar-f-tk', label: 'نوع الطلب', value: f.after.tk, search: false, options: TK_KINDS.map((x) => ({ value: x, label: x })), onChange: (v) => { f.after.tk = v; sideNow(); } })) : null,
        h('p', { class: 'arx-help', 'data-ar-after-say': f.after.act }, f.after.act === 'ticket' ? 'مع الرد بيتفتح طلب لـ «' + f.after.team + '» في «طلبات الفريق» بنوعه ولينك المحادثة — مثلًا «حوّلت العربون»: الرد «وصلنا، هنتأكد من التحويل» وطلب يتأكدوا منه. ولو الرد فيه وعد بميعاد، الفريق بيشوفه في الطلب.'
          : f.after.act === 'human' ? 'بعد الرد المحادثة بتروح لحد من الفريق «مستنية ردنا»، والمساعد بيسكت فيها ' + ST.silenceH + ' ساعة (من «الإعدادات») عشان الموظف يكمّل.'
          : 'الرد بيتبعت وبس — والمساعد بيفضل يرد على الرسايل الجاية زي ما هو.')]);
    }
    // v17 (Safwat 5 Dec — «يختار يبتعت لحظي او بعد مدة من عدم الرد و يختار يحتاج موافقة و لو عليم عليها يختار الدور و المستوي … وقت
    // الارسال لوحدوا و الموافقة لوحدها في نفس الصفحة»): two sections of their own, each opened on the agreed default — the default card
    // marked «الافتراضي», and «رجّع الافتراضي» at its head once he changed it
    const backBtn = (key, fn) => Button({ type: 'text', size: 'sm', icon: 'undo', label: 'رجّع الافتراضي', attrs: { 'data-ar-def-back': key }, onClick: () => { fn(); draw(); } });
    function timeBlock() {
      const t = f.timing; const unit = t.unit === 'h' ? 'ساعة' : 'دقيقة'; const td = timeDefault(f);
      return grp('time', 'وقت الإرسال', f.kind === 'req' ? 'إمتى «' + agentOf(f) + '» يبدأ يسأل الخطوات' : 'إمتى الرد يوصل ' + TO_WHO[f.to], [
        cards('ar-f-time', 'وقت الإرسال', t.mode, [{ value: 'instant', label: 'لحظي', hint: 'أول ما الرسالة توصل', icon: 'zap', badge: td.mode === 'instant' ? 'الافتراضي' : null },
          { value: 'wait', label: 'لو محدش رد', hint: 'بيستنى الفريق الأول — ولو حد رد قبلها مابيتبعتش', icon: 'clock', badge: td.mode === 'wait' ? 'الافتراضي' : null }], (v) => { t.mode = v; if (v !== 'wait') delete errs.n; draw(); if (v === 'wait') focusBack('ar-f-n'); }, { bare: true }),
        t.mode === 'wait' ? h('div', { class: 'arx-wait', 'data-ar-wait': '' },
          h('div', { class: 'arx-row2 arx-short' }, U.TextInput({ id: 'ar-f-n', label: 'لو محدش رد خلال', inputmode: 'numeric', dir: 'ltr', value: String(t.n), error: errs.n, onInput: chg((v) => { t.n = Number(String(v).replace(/[^\d]/g, '')) || 0; if (errs.n) { delete errs.n; syncErr(); } }, false) }),
            U.Select({ id: 'ar-f-unit', label: 'الوحدة', value: t.unit, search: false, options: [{ value: 'm', label: 'دقيقة' }, { value: 'h', label: 'ساعة' }], onChange: (v) => { t.unit = v; delete errs.n; draw(); } })),
          h('p', { class: 'arx-help' }, (WHO[f.to] === 'العضو' ? 'لو محدش رد على العضو خلال ' : 'لو محدش من الفريق رد خلال ') + (t.n || '…') + ' ' + unit + ' بيتبعت لوحده — ولو حد رد قبلها مابيتبعتش.')) : null],
        { panel: true, icon: 'clock', end: sameTime(t, td) ? null : backBtn('time', () => { Object.assign(t, td); delete errs.n; }) });
    }
    function apprBlock() {
      const a = f.approval; const def = apprDefault(f); const same = apprSame(a, def); const req = f.kind === 'req'; const team = f.to === 'team';
      const when = req ? (team ? 'قبل ما الطلب يتنفّذ' : 'بعد «تأكيد» ' + WHO[f.to] + ' وقبل ما الطلب يتنفّذ') : 'قبل ما الرد يوصل ' + TO_WHO[f.to];
      const rs = apprRoles(a); const evs = afterArr(a); const chs = apprChs(a);
      const pickRole = (x) => { a.roles = rs.includes(x) ? rs.filter((y) => y !== x) : rs.concat(x); if (a.roles.length) delete errs.arole; draw(); };
      const pickEv = (k) => { a.after = evs.includes(k) ? evs.filter((x) => x !== k) : evs.concat(k); draw(); };
      const pickCh = (k) => { a.channels = chs.includes(k) ? chs.filter((x) => x !== k) : chs.concat(k); if (a.channels.length) delete errs.ach; draw(); };
      // v22: the switch row — «يحتاج موافقة» and the default under it (orange once he changed it)
      const defLine = 'الافتراضي هنا: ' + (def.on ? 'بموافقة ' + whoText({ approval: def }) + ' — على ' + chText(def) + ' — وبعد المهلة: ' + afterText(f, afterArr(def)) : 'من غير موافقة');
      const onRow = h('div', { class: 'arx-aon' + (a.on ? ' on' : '') },
        h('div', { class: 'arx-aon-t' }, h('b', { id: 'arx-l-appr' }, 'يحتاج موافقة'), h('span', { id: 'arx-def-appr', 'data-ar-def-appr': same ? 'same' : 'changed' }, defLine)),
        h('button', { type: 'button', role: 'switch', id: 'ar-f-appr', class: 'sw', 'aria-checked': String(!!a.on), 'aria-labelledby': 'arx-l-appr', 'aria-describedby': 'arx-def-appr',
          onClick: () => { a.on = !a.on; if (!a.on) { delete errs.arole; delete errs.ach; } draw(); } }, h('i')));
      // a numbered row: its name and one line on the right, its control on the left (stacked on a phone)
      const row = (n, id, title, note, ctl, help, err) => h('div', { class: 'arx-arow', 'data-ar-arow': id },
        h('div', { class: 'arx-arow-h' }, h('span', { class: 'arx-anum', 'aria-hidden': 'true' }, String(n)), h('div', { class: 'arx-arow-t' }, h('b', { id: 'arx-l-' + id }, title), note ? h('span', null, note) : null)),
        h('div', { class: 'arx-arow-c' }, ctl, help ? h('p', { class: 'arx-help', id: 'arx-' + id + '-help' }, help) : null, err ? h('p', { class: 'ferr t-small', role: 'alert' }, err) : null));
      // 1 — the roles: an even grid of checkboxes (all in view), the first the asker's own role on the team
      const roleOpts = (team ? [{ value: SELF, label: 'دور العضو نفسه', hint: 'اللي بيطلب' }] : []).concat(ROLES.map((x) => ({ value: x, label: x })));
      const roleGrid = h('div', { class: 'arx-cgrid' + (errs.arole ? ' bad' : ''), role: 'group', 'aria-labelledby': 'arx-l-arole', 'aria-describedby': 'arx-arole-help', 'data-ar-roles': rs.join('|') },
        roleOpts.map((o, k) => { const on = rs.includes(o.value);
          return h('button', { type: 'button', id: 'ar-f-arole-' + k, class: 'arx-copt' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-v': o.value, 'data-name': o.label, onClick: () => pickRole(o.value) },
            h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), h('span', { class: 'arx-copt-t' }, o.label, o.hint ? h('small', null, o.hint) : null)); }));
      // the level: one segmented bar (a radio group — the arrows move it, RTL: ← is the next)
      const lvKey = (e, k) => { const d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault();
        const ks = LV_APPR.map((x) => x[0]); const nx = ks[(ks.indexOf(k) + d + ks.length) % ks.length]; a.level = nx; draw(); setTimeout(() => { const n = body.querySelector('#ar-f-level-' + nx); if (n) n.focus({ preventScroll: true }); }); };
      const lvNow = LV_APPR.find((x) => x[0] === a.level) || LV_APPR[0];
      const level = h('div', { class: 'arx-lv' }, h('span', { class: 'arx-sublabel', id: 'arx-l-alevel' }, 'المستوى'),
        h('div', { class: 'arx-seg', role: 'radiogroup', 'aria-labelledby': 'arx-l-alevel', 'data-ar-level': a.level },
          LV_APPR.map(([k, n, hint, icon]) => { const on = a.level === k;
            return h('button', { type: 'button', role: 'radio', id: 'ar-f-level-' + k, class: 'arx-seg-b' + (on ? ' on' : ''), 'aria-checked': on ? 'true' : 'false', tabindex: on ? '0' : '-1', title: hint,
              onClick: () => { a.level = k; draw(); }, onKeydown: (e) => lvKey(e, k) }, Icon(icon, 'sm'), h('span', null, n)); })),
        h('span', { class: 'arx-lv-hint' }, lvNow[2]));
      // 2 — the channels: one bar, one or more
      const chBar = h('div', { class: 'arx-seg multi' + (errs.ach ? ' bad' : ''), role: 'group', 'aria-labelledby': 'arx-l-ach', 'aria-describedby': 'arx-ach-help', 'data-ar-ach': chs.join('|') },
        APPR_CH.map((x) => { const on = chs.includes(x[0]);
          return h('button', { type: 'button', id: 'ar-f-ach-' + x[0], class: 'arx-seg-b' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-v': x[0], 'data-name': x[1], title: x[3], onClick: () => pickCh(x[0]) },
            h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), Icon(x[2], 'sm'), h('span', null, x[1])); }));
      // 3 — the timeout
      const time = h('div', { class: 'arx-atime' }, U.Select({ id: 'ar-f-timeout', label: 'المهلة', value: String(a.timeout), search: false, options: [5, 10, 15, 30, 60].map((x) => ({ value: String(x), label: x + ' دقيقة' })), onChange: (v) => { a.timeout = Number(v); draw(); } }));
      // 4 — after it: option cards, a line each
      const evGrid = h('div', { class: 'arx-ogrid', role: 'group', 'aria-labelledby': 'arx-l-aev', 'aria-describedby': 'arx-aev-help', 'data-ar-aev': evs.join('|') },
        AFTER_EV.map((x) => { const on = evs.includes(x[0]);
          return h('button', { type: 'button', id: 'ar-f-aev-' + x[0], class: 'arx-oopt' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false', 'data-v': x[0], 'data-name': x[1], onClick: () => pickEv(x[0]) },
            h('span', { class: 'arx-cbox', 'aria-hidden': 'true' }, on ? Icon('check', 'sm') : null), h('span', { class: 'arx-oopt-t' }, h('b', null, x[1]), h('small', null, x[2]))); }));
      const flow = team ? 'الطلب بيوصل على ' + chText(a) + ' — وأول ما يوافق ' + (req ? 'بيتنفّذ' : 'الرد بيتبعت') + '؛ ولو رفض مفيش حاجة بتتكتب.' + (isMine(f) ? ' ولو اللي بيطلب هو مدير دوره ' + (req ? 'بيتنفّذ' : 'بيوصله') + ' على طول.' : ' واللي بيطلب مابيوافقش على طلبه هو.')
        : 'بيوصل على ' + chText(a) + ' — وأول واحد يوافق ' + (req ? 'بيتنفّذ الطلب و' + WHO[f.to] + ' بيوصله «تم»' : 'بيتبعت الرد (أو «عدّل وابعت»)') + '؛ ولو رفض المحادثة بتتحوّل لموظف.';
      return grp('appr', 'الموافقة', 'حد من الفريق يوافق ' + when, [onRow,
        a.on ? h('div', { class: 'arx-arows', 'data-ar-appr-box': '' },
          row(1, 'arole', 'مين يوافق', 'دور أو أكتر — أول واحد يوافق بيكفي', [roleGrid, level],
            rs.length > 1 ? 'بيوصل ' + (rs.length === 2 ? 'للدورين' : 'لـ ' + rs.length + ' أدوار') + ' مع بعض — وأول واحد يوافق من أي دور فيهم بيكفي.' : 'تقدر تختار أكتر من دور — بيوصلهم كلهم، وأول واحد يوافق بيكفي.', errs.arole),
          row(2, 'ach', 'يوصلهم على', 'الطلب والتذكير والإبلاغ', chBar, 'تقدر تختار أكتر من قناة.', errs.ach),
          row(3, 'atime', 'المهلة', 'قبل ما «بعد المهلة» يحصل', time, null),
          row(4, 'aev', 'بعد المهلة', 'لو محدش وافق خلال ' + a.timeout + ' دقيقة', evGrid, 'تقدر تختار أكتر من حدث — ومن غير اختيار الموافقة بتفضل مستنية.'),
          h('div', { class: 'arx-asum', 'data-ar-asum': '' }, h('span', { class: 'arx-asum-ic', 'aria-hidden': 'true' }, Icon('checkCircle', 'sm')),
            h('div', { class: 'arx-asum-t' }, h('b', null, 'الملخص'),
              h('p', { class: 'arx-flow' }, 'بموافقة ' + whoText(f) + ' — ' + flow),
              h('p', { 'data-ar-after-help': evs.join('|') || 'wait' }, 'لو محدش وافق خلال ' + a.timeout + ' دقيقة: ' + afterHint(f) + '.')))) : null],
        { panel: true, icon: 'checkCircle', end: same ? null : backBtn('appr', () => { Object.assign(f.approval, def); }) });
    }
    // (v20) a general one's choices come by themselves — what is on here, a member's role's only — and the approval is the chosen request's
    const genChoicesNote = () => { const p = genPreview(f);
      return grp('choices', 'الاختيارات تحت الرسالة', 'بتطلع لوحدها من اللي شغّال هنا' + (f.to === 'team' ? ' وعلى قد صلاحيات دور العضو' : '') + ' — ' + (f.to === 'customers' ? 'اختياره بيودّيه للرد أو الطلب على طول' : f.kind === 'req' ? 'أنواع الطلبات، وبعدها العناصر' : 'العناصر، وبعدها نوع البيانات والوضع'),
        [p.length ? h('div', { class: 'ar-choices', 'data-ar-gen-choices': '' }, p.map((c) => h('span', { class: 'ar-choice' }, c.label))) : h('p', { class: 'arx-help' }, 'مفيش حاجة شغّالة لسه — أول ما ' + (f.kind === 'req' ? 'طلب' : 'استفسار') + ' يشتغل هنا هيظهر.')], { count: p.length }); };
    const genApprNote = () => grp('appr', 'الموافقة', null, [h('p', { class: 'arx-help', 'data-ar-gen-appr': '' }, f.kind === 'req' ? 'مفيش موافقة هنا — الموافقة بتاعة الطلب اللي هيختاره، بالأدوار والمستوى اللي عليه.' : 'مفيش موافقة هنا — بيسأل بالاختيارات بس، والجواب من الاستفسار اللي هيوصله.')], { panel: true, icon: 'checkCircle' });
    function stepBody() {
      const st = FS()[at]; const kn = KINDS.find((x) => x[0] === f.kind);
      if (st.key === 'what') return [stepHead('users', 'لمين وعن إيه', 'نفس تقسيمة السيستم — العناصر والطلبات زي التقارير و«إضافة طلب ذكي»'),
        grp('what', null, null, [
          U.TextInput({ id: 'ar-f-name', label: 'الاسم', required: true, value: f.name, maxlength: 80, placeholder: f.kind === 'ask' ? 'مثلًا: سعر المنتج' : f.kind === 'req' ? 'مثلًا: إضافة عضو' : 'مثلًا: رد ترحيبي', error: errs.name, onInput: chg((v) => { f.name = v; if (errs.name) { delete errs.name; syncErr(); } }, false) }),
          f.gen ? h('p', { class: 'arx-policy', 'data-ar-gen-fixed': f.kind }, Icon('lock', 'sm'), h('span', null, '«' + (f.kind === 'ask' ? 'الاستفسار العام' : 'الطلب العام') + '» بتاع «' + TO[f.to] + '» — مكانه ثابت (واحد في كل تاب)، وتقدر تعدّل اسمه وكلماته ورسالته ووقته وقنواته.')) : null,
          f.gen ? null : cards('ar-f-to', 'المرسل إليه', f.to, [{ value: 'team', label: 'الفريق', hint: 'رقم الفريق — بيطلب من المساعدين', icon: 'briefcase' }, { value: 'customers', label: 'العملاء', hint: 'الواتساب وماسنجر وإنستجرام والتعليقات', icon: 'users' }, { value: 'makers', label: 'المبتكرين', hint: 'أرقام المبتكرين', icon: 'package' }],
            (v) => { if (v === f.to) return; f.to = v; reset(); draw(); }),
          f.gen ? null : cards('ar-f-kind', 'النوع', f.kind, KINDS.map(([k, , ic]) => ({ value: k, label: KIND1[k], hint: KIND_HINT[k], icon: ic })), (v) => { if (v === f.kind) return; f.kind = v; reset(); draw(); })]),
        grp('about', f.kind === 'ask' ? 'بيجاوب عن إيه' : f.kind === 'req' ? 'الطلب' : 'التصنيف', f.kind === 'ask' ? 'العنصر › نوع البيانات › الوضع — زي التقارير والتنبيهات' : f.kind === 'req' ? (f.to === 'customers' ? 'نوع الطلب الأول، وبعده العنصر اللي عليه' : 'نوع الطلب والعنصر — زي «إضافة طلب ذكي»') : 'الرد تبع أنهي عنصر، وهل بيتبعت لوحده مع أول رسالة', aboutFields(), { panel: true }), f.gen ? null : boxField()];
      if (st.key === 'keys') return [stepHead('tag', 'الكلمات المفتاحية', f.kind === 'reply' && f.first ? 'ده بيشتغل لوحده مع أول رسالة — الكلمات اختيارية' : 'لما الرسالة يبقى فيها كلمة من دول — والرد بيطلع بلغة الرسالة'),
        aiBar({ 'data-ar-ai-keys': '' }, 'الذكاء الاصطناعي يكتب الكلمات اللي ' + WHO[f.to] + ' ممكن يكتبها — عربي وإنجليزي وفرانكو — ولو عايز الجواب كامل معاها', f.keys.length || f.keysEn.length ? 'زوّد بالذكاء الاصطناعي' : 'اكتبها بالذكاء الاصطناعي', aiKeys),
        grp('keys', null, null, [h('div', { class: 'arx-kws' }, kwCol('ar'), kwCol('en')), aiKeysNote(),
          errs.keys ? h('p', { id: 'ar-f-kw-err', class: 'ferr t-small', role: 'alert' }, errs.keys) : null,
          h('p', { class: 'arx-help' }, 'بيفهم الكلمة بالهمزة ومن غيرها وبالفرانكو (bkam = بكام)، ونفس الكلمات بيفهمها «' + agentOf(f) + '» جوه السيستم كمان. الكلمات العامة لكل المساعدين في «الإعدادات › الرد الآلي › الكلمات المفتاحية».')])];
      if (st.key === 'body') return [stepHead(kn[2], st.title, f.kind === 'ask' ? 'الجواب بيتملي من بيانات السيستم — ' + SCOPE[f.to] : f.kind === 'req' ? 'أول رسالة، وبعدها خطوات الطلب نفسها بتاعة السيستم' : 'الرد اللي بيوصل، وبعده: ولا حاجة · طلب للفريق · تحويل لموظف'),
        aiBar({ 'data-ar-ai-answer': '' }, 'الذكاء الاصطناعي يكتب الجواب كامل — عربي وإنجليزي' + (f.kind !== 'req' ? ' والاختيارات تحت الرسالة' : '') + '، واللي مش في السيستم بيسيبهولك بين [ ]', f.text.trim() ? 'أعد كتابته كامل' : 'اكتبه بالذكاء الاصطناعي', () => aiAnswer('full')),
        grp('body', null, null, [editor(), sheetNote(f)]),
        f.kind === 'req' && !f.gen ? reqBlock() : null,
        f.gen ? genChoicesNote() : choicesBlock(),
        f.kind === 'reply' ? afterBlock() : null];
      if (st.key === 'send') return [stepHead('clock', 'الإرسال والموافقة', 'وقت الإرسال والموافقة كل واحد لوحده — متحددين على الافتراضي المتفق عليه، وتقدر تغيّرهم'),
        timeBlock(), f.gen ? genApprNote() : apprBlock()];
      return [stepHead('send', 'القنوات', 'بيستقبل ويرد على اللي تختاره بس — المنصات المربوطة بتتختار، والباقي بيظهر هنا أول ما يتربط'),
        grp('ch', null, null, [chPicker(), errs.channels ? h('p', { class: 'ferr t-small', role: 'alert' }, errs.channels) : null])];
    }
    // a redraw keeps where the member was: each pane's scroll, and the field (or the card) in focus
    const focusKey = () => { const a = document.activeElement; if (!a || !body.contains(a)) return null;
      if (a.id) return '#' + (window.CSS && CSS.escape ? CSS.escape(a.id) : a.id);
      const c = a.closest('[data-ar-cards]'); if (c && a.dataset.v) return '[data-ar-cards="' + c.dataset.arCards + '"] [data-v="' + a.dataset.v + '"]';
      for (const k of ['data-ar-lang', 'data-ar-var-btn', 'data-ar-ai', 'data-ar-tr', 'data-ar-ch-add']) { const n = a.closest('[' + k + ']'); if (n) return '[' + k + (n.getAttribute(k) ? '="' + n.getAttribute(k) + '"' : '') + ']'; }
      return null; };
    function draw() {
      const key = FS()[at].key;
      const om = body.querySelector('.arx-main'); const os = body.querySelector('.arx-side');
      const top = om && om.dataset.arStep === key ? om.scrollTop : 0; const stop = os ? os.scrollTop : 0; const fk = focusKey();
      const main = h('div', { class: 'arx-main', 'data-ar-step': key }, stepBody()); const sd = side();
      body.replaceChildren(h('div', { class: 'arx-nav' }, r ? tabsNav() : stepper()), h('div', { class: 'arx-panes' }, main, sd));
      main.scrollTop = top; sd.scrollTop = stop;
      if (fk) { const n = body.querySelector(fk); if (n && n !== document.activeElement) try { n.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
      head(); foot(); syncErr();
    }
    // «طلب ذكي»'s steps in the preview: one quiet card with the steps he will be asked, numbered
    const stepsSys = (list) => h('div', { class: 'arx-sys-steps', role: 'note' }, h('span', { class: 'arx-sys-h' }, Icon('activity', 'sm'), 'بيسأله الخطوات دي'), h('ol', null, list.map((x) => h('li', null, x))));
    const a2 = (it) => afterText(it) + ' (' + it.approval.timeout + ' دقيقة)';
    function side() {
      const v = sampleVars(f.to, f); const en = plang === 'en';
      const msgs = [bub('in', sampleAsk(f, en), WHO[f.to], { ltr: en })];
      if (f.text.trim()) {
        const enT = f.textEn.trim(); const txt = en ? (enT ? fill(enT, v) : fill(f.text, v)) : fill(f.text, v);
        if (f.timing.mode === 'wait') msgs.push(sys('clock', 'لو محدش رد خلال ' + (f.timing.n || '…') + (f.timing.unit === 'h' ? ' ساعة' : ' دقيقة')));
        if (f.kind !== 'req' && apprOn(f)) msgs.push(sys('checkCircle', 'مستني موافقة ' + whoText(f) + ' — وبعدها بيتبعت'));
        msgs.push(bub('auto', txt, en && !enT ? 'مفيش رد إنجليزي — بيتترجم وقت الإرسال' : WHO[f.to] === 'العضو' ? 'بصلاحيات العضو' : 'من بيانات صاحب الرسالة', { head: agentOf(f), choices: f.gen ? genPreview(f) : f.choices, ltr: en && !!enT }));
        if (f.kind === 'req' && !f.gen && f.to === 'team' && f.how === 'link') msgs.push(bub('auto', 'افتحه من هنا 👇 هيفتحلك «' + agentOf(f) + '» في السيستم وبوب أب «' + (f.name || reqName(f.d, f.el, f.to)) + '» مفتوح.', 'لينك للسيستم', { head: agentOf(f), choices: [C('افتح في السيستم ↗', '')] }));
        else if (f.kind === 'req' && !f.gen) { msgs.push(stepsSys(stepsOf(f).slice(0, -1)), bub('auto', fill(confirmOf(f), v), 'آخر خطوة', { head: agentOf(f) + ' · الملخص', choices: [C('تأكيد', ''), C('إلغاء', '')] }));
          msgs.push(apprOn(f) ? sys('checkCircle', isMine(f) ? 'لو «موظف»: بيروح لمدير دوره «' + v['المدير'] + '» يوافق على الواتساب' : 'مستني موافقة ' + whoText(f) + ' — وبعدها «تم»') : f.to === 'team' ? sys('zap', 'اتنفّذ بصلاحيات دوره بعد «تأكيد»') : sys('send', 'اتفتح طلب لـ «' + f.team + '» بلينك المحادثة')); }
        if (f.kind === 'reply' && f.after.act === 'ticket') msgs.push(sys('send', 'اتفتح طلب «' + f.after.tk + '» لـ «' + f.after.team + '» بلينك المحادثة'));
        if (f.kind === 'reply' && f.after.act === 'human') msgs.push(sys('headset', 'المحادثة اتحوّلت لموظف'));
        if (sheetOn(f) && !f.gen) msgs.push(bub('auto', en ? SHEET_ASK[1] : SHEET_ASK[0], 'بيسأل دايمًا', { head: agentOf(f), choices: [C(en ? SHEET_YES[1] : SHEET_YES[0], ''), C(en ? SHEET_NO[1] : SHEET_NO[0], '')], ltr: en }), sys('sheet', 'لو «أيوه»: ' + sheetOf(f).name + ' — ' + sheetOf(f).cols.join(' · ')));
      } else msgs.push(h('p', { class: 'arx-chat-empty' }, Icon('msg', 'sm'), h('span', null, 'اكتب الرسالة في «' + FS()[2].title + '» وهتظهر هنا زي ما هتوصل.')));
      const rows = [['place', 'المكان', pathOf(f)], f.gen ? null : ['box', 'القسم الفرعي', boxName(f)],
        ['keys', 'بيشتغل بـ', f.keys.length || f.keysEn.length ? [f.keys.length ? f.keys.length + ' كلمة عربي' : '', f.keysEn.length ? f.keysEn.length + ' إنجليزي' : ''].filter(Boolean).join(' · ') : f.kind === 'reply' && f.first ? 'أول رسالة من حد جديد' : ''],
        ['agent', 'المساعد', agentOf(f)], f.to === 'team' ? ['roles', f.kind === 'req' ? 'يطلبه' : 'لمين', rolesOf(f).length === ROLES.length ? 'كل الفريق' : rolesOf(f).join(' · ')] : null, ['time', 'وقت الإرسال', timingText(f.timing)], ['appr', 'الموافقة', apprText(f)], apprOn(f) ? ['apch', 'قنوات الموافقة', chText(f.approval)] : null, apprOn(f) ? ['after', 'بعد المهلة', a2(f)] : null, f.kind === 'req' || f.to === 'team' ? ['run', 'التنفيذ', routeOf(f)] : null,
        ['ch', 'القنوات', f.channels.length ? (f.channels.length === chansFor(f.to).length ? 'كل القنوات (' + f.channels.length + ')' : f.channels.map((c) => chOf(c).name).join('، ')) : '']].filter(Boolean);
      const okN = rows.filter((x) => x[2]).length;
      return h('aside', { class: 'arx-side', 'aria-label': 'الشكل والملخص' },
        h('section', { class: 'arx-sc', 'data-ar-prev': '' },
          h('div', { class: 'arx-sc-h' }, Icon('whatsapp', 'sm'), h('b', null, 'شكله عند ' + WHO[f.to]), h('span', { class: 'grow' }),
            K.SubTabs({ items: [{ id: 'ar', label: 'عربي' }, { id: 'en', label: 'English' }], active: plang, label: 'لغة المعاينة', onChange: (id) => { if (id === plang) return; plang = id; draw(); } })),
          h('div', { class: 'cs-msgs ar-msgs arx-chat' }, msgs)),
        h('section', { class: 'arx-sc', 'data-ar-sum': '' },
          h('div', { class: 'arx-sc-h' }, Icon('checkCircle', 'sm'), h('b', null, 'الملخص'), h('span', { class: 'grow' }), h('span', { class: 'arx-sc-meta' + (okN === rows.length ? ' ok' : '') }, okN + ' من ' + rows.length)),
          h('dl', { class: 'nr-sum' }, rows.map(([k, l, val]) => h('div', { class: 'nr-sum-row' + (val ? '' : ' miss'), 'data-ar-sum': k }, h('dt', null, l), h('dd', null, val || 'لسه')))),
          h('p', { class: 'nr-how' }, Icon('zap', 'sm'), h('span', null, howText()))));
    }
    const howText = () => {
      const trig = f.kind === 'reply' && f.first ? 'أول ما ' + WHO[f.to] + ' جديد يبعت' : f.keys.length || f.keysEn.length ? 'لما ' + WHO[f.to] + ' يكتب «' + (f.keys[0] || f.keysEn[0]) + '»' + (f.keys.length + f.keysEn.length > 1 ? ' أو ' + (f.keys.length + f.keysEn.length - 1) + ' كلمة تانية' : '') : 'لما ' + WHO[f.to] + ' يدوس اختيار بيودّي ليه';
      const wait = f.timing.mode === 'wait' ? '، ولو محدش رد خلال ' + (f.timing.n || '…') + (f.timing.unit === 'h' ? ' ساعة' : ' دقيقة') : '';
      const ap = apprOn(f) ? 'بعد موافقة ' + whoText(f) + ' (ولو المهلة خلصت: ' + afterText(f) + ')' : wait ? '' : 'لحظي';
      if (f.gen) return trig + wait + ' — «' + agentOf(f) + '» بيسأله بالاختيارات لحد ما يفهم: ' + (f.kind === 'req' ? 'نوع الطلب ← العنصر' : 'العنصر ← نوع البيانات ← الوضع') + (f.to === 'team' ? '، على قد صلاحيات دوره' : '') + '.';
      if (f.kind === 'req') return trig + wait + ' — «' + agentOf(f) + '» بيسأله الخطوات' + (f.to === 'team' ? (f.how === 'link' ? ' ويبعتله لينك للسيستم' : f.how === 'both' ? ' أو يبعتله لينك' : '') + '، وبعد «تأكيد»' + (apprOn(f) ? ' وموافقة ' + whoText(f) : '') + ' بيتنفّذ بصلاحيات دوره' : '، وبعد «تأكيد»' + (apprOn(f) ? ' وموافقة ' + whoText(f) + ' بيتنفّذ' : ' بيتفتح طلب لـ «' + f.team + '»')) + '.';
      if (f.kind === 'ask') return trig + wait + ' — «' + agentOf(f) + '» بيجاوب من بيانات السيستم' + (sheetOn(f) ? '، وبعده بيسأله «محتاج شيت؟» — ولو «أيوه» بيبعتهاله شيت' : '') + (f.to === 'team' ? '، لو من شغل دوره' : '') + (ap ? '، ' + ap : '') + '.';
      return trig + wait + ' — بيتبعت الرد' + (ap ? ' ' + ap : '') + (f.choices.length ? ' بـ ' + f.choices.length + ' اختيار' : '') + (f.after.act === 'ticket' ? '، وبيتفتح طلب لـ «' + f.after.team + '»' : f.after.act === 'human' ? '، والمحادثة بتتحوّل لموظف' : '') + '.';
    };
    const syncErr = () => { const ft = m && m.el ? m.el.querySelector('.modal-f') : null; if (!ft) return; const cur = ft.querySelector('.nr-foot-err'); if (cur) cur.remove();
      const first = Object.values(errs)[0]; if (first) ft.prepend(h('p', { class: 'ferr t-small nr-foot-err', role: 'alert' }, Icon('alert', 'sm'), h('span', null, first))); };
    // ---------------------------------------------------------------- «اكتب بالذكاء الاصطناعي» (Safwat 5 Dec): the words, the whole answer
    // — always the system's instructions popup first (IBAIAsk: «ابدأ التوليد» / «إغلاق»), then the busy pill, then the fields filled and
    // marked; nothing is saved until «حفظ»
    const aiBar = (attrs, text, label, onClick) => h('div', Object.assign({ class: 'arx-ai' }, attrs),
      h('span', { class: 'arx-ai-ic', 'aria-hidden': 'true' }, Icon('sparkle', 'sm')), h('span', { class: 'arx-ai-t' }, text),
      Button({ size: 'sm', icon: 'sparkle', label, attrs: { 'data-ar-ai-go': '' }, onClick }));
    const aiSeen = (which) => { if (!AI[which]) return; AI[which] = false; const t = body.querySelector('[data-ar-aitag=' + which + ']'); if (t) t.remove(); };
    const askAI = (o) => (window.IBAIAsk ? window.IBAIAsk(o) : Promise.resolve({ notes: '', mode: o.mode }));
    const run = (label, fn) => { if (aiBusy) return; aiBusy = true; const b = K.busy ? K.busy(label) : null;
      setTimeout(() => { aiBusy = false; const msg = fn(); draw(); if (b) b.done(msg); else K.toast(msg, 'success'); }, 900); };
    const words = (n) => (n === 1 ? 'كلمة واحدة' : n === 2 ? 'كلمتين' : n <= 10 ? n + ' كلمات' : n + ' كلمة');
    const putKeys = () => { const p = aiPick(f, aiKeysOf(f));
      f.keys.push(...p.ar); f.keysEn.push(...p.en); p.ar.concat(p.en).forEach((k) => AI.keys.add(norm(k))); AI.skipped = p.skipped; delete errs.keys;
      const n = p.ar.length + p.en.length;
      return n ? 'اتضاف ' + words(n) + ' (' + p.ar.length + ' عربي · ' + p.en.length + ' إنجليزي)' : 'مفيش كلمات جديدة — اللي يناسبه موجود'; };
    const putAnswer = (mode, notes) => { const a = aiAnswerOf(f, notes); f.text = a.text; AI.text = true; delete errs.text;
      let n = 0;
      if (mode === 'full') { f.textEn = a.textEn; AI.en = true; if (f.kind !== 'req' && !f.choices.length && a.choices.length) { f.choices = a.choices; AI.ch = n = a.choices.length; } }
      return 'اتكتب الجواب' + (mode === 'full' ? ' بالعربي والإنجليزي' : '') + (n === 1 ? ' واختيار واحد' : n === 2 ? ' واختيارين' : n ? ' و' + n + ' اختيارات' : ''); };
    function aiKeys() {
      const has = !!f.text.trim();
      askAI({ title: 'اكتب الكلمات بالذكاء الاصطناعي', modesLabel: 'تكتب إيه؟', mode: has ? 'keys' : 'both',
        intro: 'بيكتب الكلمات اللي ' + WHO[f.to] + ' ممكن يكتبها عن «' + (f.name || partOf(f)) + '» — بالعربي والإنجليزي والفرانكو. الكلمات اللي حاططها بتفضل، ومابيحطش كلمة بيرد بيها رد تاني.',
        modes: [{ value: 'both', label: 'الكلمات والجواب كامل', hint: (has ? 'والجواب المكتوب هيتعاد كتابته — ' : '') + 'بالعربي والإنجليزي' + (f.kind !== 'req' ? ' والاختيارات' : '') }, { value: 'keys', label: 'الكلمات بس' }],
        placeholder: 'مثلًا: زوّد كلمات بالفرانكو، أو ركّز على اللي بيسأل عن السعر' })
        .then((res) => { if (!res) return; run(res.mode === 'both' ? 'بيكتب الكلمات والجواب…' : 'بيكتب الكلمات…', () => { const k = putKeys(); return (res.mode === 'both' ? k + ' · ' + putAnswer('full', res.notes) : k) + ' — راجعهم قبل الحفظ'; }); });
    }
    function aiAnswer(mode0) {
      askAI({ title: 'اكتب الجواب بالذكاء الاصطناعي', modesLabel: 'تكتب إيه؟', mode: mode0 || 'full',
        intro: (f.text.trim() ? 'فيه جواب مكتوب — هيتعاد كتابته بالتعليمات دي. ' : '') + 'بيكتب من «' + pathOf(f) + '» بمتغيرات «' + TO[f.to] + '» بس، ومابيألّفش معلومة مش في السيستم — بيسيبهالك بين [ ] تكمّلها.',
        modes: [{ value: 'full', label: 'الجواب كامل', hint: 'بالعربي والإنجليزي' + (f.kind !== 'req' ? ' والاختيارات تحت الرسالة' : '') }, { value: 'ar', label: 'بالعربي بس' }],
        placeholder: 'مثلًا: قصير ودافي، ومن غير إيموجي' })
        .then((res) => { if (!res) return; run('بيكتب الجواب…', () => putAnswer(res.mode, res.notes) + ' — راجعه قبل الحفظ'); });
    }
    const aiKeysNote = () => { const mine = f.keys.concat(f.keysEn).filter((k) => AI.keys.has(norm(k))).length; if (!mine && !AI.skipped.length) return null;
      return h('div', { class: 'ar-ainote t-small', 'data-ar-ai-note': '' }, Icon('sparkle', 'sm'),
        h('span', null, (mine ? words(mine) + ' من الذكاء الاصطناعي (عليها ✦) — راجعهم، و× بيشيل أي واحدة' : '') + (AI.skipped.length ? (mine ? ' · ' : '') + 'سبت ' + AI.skipped.slice(0, 3).map(([k, rr]) => '«' + k + '» (بيرد بيها «' + rr + '»)').join('، ') + (AI.skipped.length > 3 ? ' و' + (AI.skipped.length - 3) + ' كمان' : '') : '')),
        mine ? Button({ size: 'sm', type: 'text', label: 'شيل اللي اتضاف', attrs: { 'data-ar-ai-undo': '' }, onClick: () => { f.keys = f.keys.filter((k) => !AI.keys.has(norm(k))); f.keysEn = f.keysEn.filter((k) => !AI.keys.has(norm(k))); AI.keys.clear(); AI.skipped = []; draw(); } }) : null); };
    // «القنوات» (Safwat 5 Dec): a card for each linked platform with its channels for this audience, and the platforms not linked yet
    // greyed under them — they show here, pickable, the day they are linked
    function chPicker() {
      const mine = chansFor(f.to);
      const pick = (ids, v) => { f.channels = v ? [...new Set(f.channels.concat(ids))] : f.channels.filter((x) => !ids.includes(x)); delete errs.channels; draw(); };
      const hint = (c) => (c.plat === 'whatsapp' ? c.kind + ' · ' + (c.status === 'connected' ? 'متصل' : 'مش متصل دلوقتي — بيرد أول ما يتصل') : c.comments ? 'سطر عام على التعليق، والرد نفسه بيروح في الخاص'
        : f.to === 'customers' ? 'الرسايل الخاصة' : f.to === 'team' ? 'للعضو اللي ربط حسابه في «ملفي»' : 'للمبتكر اللي حسابه متربط في ملفه');
      const cardsP = PLATS.filter((pl) => pl.linked).map((pl) => { const chs = CHANNELS.filter((c) => c.plat === pl.id && mine.includes(c.id)); if (!chs.length) return null;
        const ids = chs.map((c) => c.id); const on = ids.filter((id) => f.channels.includes(id)).length;
        return h('div', { class: 'ar-plat' + (on ? ' on' : ''), 'data-ar-plat': pl.id },
          h('div', { class: 'ar-plat-h' }, h('span', { class: 'ar-plat-ic' }, pIcon(pl.mark, '')), h('div', { class: 'ar-plat-t' }, h('b', null, pl.name), h('span', { class: 't-small help' }, pl.acct)), h('span', { class: 'grow' }), K.Tag('success', 'مربوطة', 'check')),
          h('div', { class: 'ar-plat-chs' }, chs.map((c) => h('div', { class: 'ar-plat-ch', 'data-ar-ch': c.id }, K.Checkbox({ label: c.name, checked: f.channels.includes(c.id), onChange: (v) => pick([c.id], v) }), h('span', { class: 't-small help' }, hint(c))))),
          ids.length > 1 ? h('div', { class: 'ar-plat-f' }, h('span', { class: 't-small help' }, on + ' من ' + ids.length + ' مختارة'), Button({ size: 'sm', type: 'text', label: on === ids.length ? 'شيل الكل' : 'اختار الكل', onClick: () => pick(ids, on !== ids.length) })) : null);
      }).filter(Boolean);
      return h('div', { class: 'ar-chpick', 'data-ar-chs': '' }, h('div', { class: 'ar-plats' }, cardsP), platSoon());
    }
    let saving = false;
    async function save() {
      if (saving) return;
      f.name = f.name.trim(); f.text = f.text.trim(); f.textEn = f.textEn.trim(); errs = checkAll();
      if (Object.keys(errs).length) { const i = FS().findIndex((st) => st.errs.some((k) => errs[k])); at = i < 0 ? at : i; seen = Math.max(seen, at); errs = checkStep(at); draw(); focusStep(); return; }
      f.choices = f.choices.filter((c) => c.label.trim());
      // the server keeps it (one «أول رسالة» for each people — 0223 takes it off the others); a refusal keeps the form open, the toast says why
      if (f.by === 'claude') f.ok = true; // edited by a person: a reply like any other
      saving = true; const row = await saveIt(f); saving = false;
      if (!row) return;
      if (pre && pre.lid) AR().decideLearned(pre.lid, 'added');
      S.tab = f.to; S.kind[f.to] = f.kind; S.view = 'cards'; S.flash = row.id; m.close(); R();
      K.toast('اتحفظ «' + f.name + '» في ' + pathOf(f), 'success'); flashLater();
    }
    m = U.Modal({ title: r ? 'تعديل «' + r.name + '»' : 'إضافة ' + KIND1[f.kind], body: [body], footer: [] });
    m.el.classList.add('arx-modal', 'ar-form', 'ar-wizard'); if (r) m.el.classList.add('ar-tabbed');
    draw();
    setTimeout(() => { if (!r) focusBack('ar-f-name'); });
    return m;
  }

  // ------------------------------------------------------------------ «جرّب المحادثة» — the inbox's chat with what the system did beside it
  let SIM = null;
  const simCh = (to) => { const l = CHANNELS.filter((c) => c.plat === 'whatsapp' && c.aud.includes(to)); return (l.find((c) => c.status === 'connected') || l[0] || { id: to === 'makers' ? 'wa2' : 'wa1' }).id; };
  // what the assistant understood with no keyword (sample) — else the handoff message and the member
  const SMART = { makers: { 'امتي الحمله الجايه': 'الحملة الجاية بتبدأ أول الشهر، وهنبعتلك تفاصيلها هنا.' }, team: { 'مين عنده شغل النهارده': 'النهارده: العمليات والشحن 7 طلبات مفتوحة، وخدمة العملاء 4 — التفاصيل في «طلبات الفريق».' } };
  // (v20) a manager's answer to her member — a sample, learnt as a reply for the role
  const MGR_ANS = { 'ايه اكتر منتج بيرجع': ['أهلًا يا {العضو}، أنا مريم 🙏 الكرسي الهزاز أكتر حاجة بترجع — بسبب المقاس، وبنراجع جدول المقاسات مع المبتكر الأسبوع ده.', 'الكرسي الهزاز أكتر حاجة بترجع — بسبب المقاس، وبنراجع جدول المقاسات مع المبتكر.'] };
  // v35: every role the team's starters are scoped to — the settings ones are «الإدارة»'s, the team's changes «الموارد البشرية»'s
  const SIM_ROLES = ['العمليات والشحن', 'خدمة العملاء', 'متابعة المبتكرين', 'الحسابات', 'الموارد البشرية', 'البرمجة', 'الإدارة'];
  function openSim(to, r) {
    SIM = { to: to || (TO[S.tab] ? S.tab : 'customers'), level: 'employee', role: 'العمليات والشحن', msgs: [], log: [], first: true, product: null, order: null, pending: null, handed: false, en: false, lastIn: '', menu: false, meant: false, told: false, unkText: '', lastRaw: '' };
    const body = h('div', { class: 'ar-sim' }); SIM.body = body;
    SIM.m = U.Modal({ title: 'جرّب المحادثة', body: [body], footer: [h('span', { class: 't-small help ar-sim-foot' }, 'تجربة بس — مفيش رسالة بتتبعت لحد.'), Button({ label: 'إغلاق', onClick: () => SIM.m.close() })], onClose: () => { SIM = null; } });
    SIM.m.el.classList.add('nr-modal', 'ar-sim-modal');
    drawSim();
    if (r) simUser(sampleAsk(r));
  }
  const simReset = (o) => Object.assign(SIM, { msgs: [], log: [], first: true, product: null, order: null, pending: null, handed: false, en: false, lastIn: '', menu: false, meant: false, told: false, unkText: '', lastRaw: '' }, o || {});
  function drawSim() {
    if (!SIM) return;
    const who = SIM.to === 'makers' ? ['Art Craft', 'مبتكر'] : SIM.to === 'team' ? ['أحمد', SIM.role + ' · ' + (SIM.level === 'manager' ? 'مدير' : 'موظف')] : ['منى', 'عميلة'];
    const input = h('input', { id: 'ar-sim-text', class: 'ar-sim-input', type: 'text', placeholder: SIM.to === 'makers' ? 'اكتب زي المبتكر… مثلًا: رصيدي كام' : SIM.to === 'team' ? 'اكتب زي العضو… مثلًا: ضيف عضو' : 'اكتب زي العميل… أو بالإنجليزي: how much?', autocomplete: 'off', 'aria-label': 'رسالة' });
    const send = () => { const t = input.value.trim(); if (t) simUser(t); };
    const msgs = h('div', { class: 'cs-msgs ar-msgs ar-sim-msgs', 'data-ar-sim-msgs': '', 'aria-live': 'polite' }, SIM.msgs.length ? SIM.msgs.map(simBubble) : sys('msg', 'ابعت أول رسالة كأنك ' + (SIM.to === 'makers' ? 'مبتكر' : SIM.to === 'team' ? 'عضو في الفريق' : 'عميل') + '.'));
    const tries = SIM.to === 'makers' ? ['السلام عليكم', 'رصيدي كام', 'محتاج بوليصة', 'عايز اسحب', 'منتجات جديدة', 'إمتى الحملة الجاية؟', 'ممكن أغيّر صور منتجي؟', 'عايز أعدّل', 'عندي سؤال'] : SIM.to === 'team' ? ['صباح الخير', 'تقرير', 'تقرير الأوردرات المتأخرة', 'ضيف عضو', 'امسح منتج', 'المبيعات', 'مين عنده شغل النهارده؟', 'عايز أضيف', 'عندي سؤال', 'إيه أكتر منتج بيرجع؟'] : ['صباح الخير', 'بكام', 'how much?', 'الأوردر', 'عايز ارجع', 'معيوب', 'غيّر العنوان', 'عندكم فرع؟', 'ممكن أقسّط؟', 'عندي سؤال', 'عايز أعدّل'];
    SIM.body.replaceChildren(
      h('section', { class: 'card ar-sim-chat' },
        // two rows for everyone: who is talking + «من الأول», then who he is (and the member's level) — the messages take what is left
        h('div', { class: 'ar-sim-h' },
          h('div', { class: 'ar-sim-hr' }, U.Avatar(who[0]), h('div', { class: 'ar-sim-who' }, h('b', null, who[0]), h('span', { class: 't-small help' }, who[1] + ' · ' + chOf(simCh(SIM.to)).name)), h('span', { class: 'grow' }),
            Button({ size: 'sm', icon: 'refresh', label: 'من الأول', onClick: () => { simReset(); drawSim(); } })),
          h('div', { class: 'ar-sim-hr ar-sim-ctl' },
            K.SubTabs({ items: [{ id: 'team', label: 'عضو' }, { id: 'customers', label: 'عميل' }, { id: 'makers', label: 'مبتكر' }], active: SIM.to, label: 'مين بيكلّمنا', onChange: (id) => { if (id === SIM.to) return; simReset({ to: id }); drawSim(); } }),
            SIM.to === 'team' ? K.SubTabs({ items: [{ id: 'employee', label: 'موظف' }, { id: 'manager', label: 'مدير' }], active: SIM.level, label: 'مستوى العضو', onChange: (id) => { SIM.level = id; drawSim(); } }) : null),
          SIM.to === 'team' ? h('div', { class: 'ar-sim-hr ar-sim-ctl', 'data-ar-sim-role': '' }, K.SubTabs({ items: SIM_ROLES.map((x) => ({ id: x, label: x })), active: SIM.role, label: 'دور العضو', onChange: (id) => { SIM.role = id; drawSim(); } })) : null),
        msgs,
        h('form', { class: 'ar-sim-in', onSubmit: (e) => { e.preventDefault(); send(); } },
          IconButton({ icon: 'mic', label: 'ابعت فويس (تجربة)', onClick: simVoice }), IconButton({ icon: 'image', label: 'ابعت صورة (تجربة)', onClick: simPhoto }), input,
          Button({ type: 'primary', icon: 'send', label: 'ابعت', onClick: send }))),
      h('aside', { class: 'nr-side ar-sim-side' },
        h('div', { class: 'nr-side-card', 'data-ar-log': '' }, h('div', { class: 'nr-side-h' }, Icon('activity', 'sm'), h('b', null, 'السيستم عمل إيه')),
          SIM.log.length ? h('ol', { class: 'ar-log' }, SIM.log.map((l) => h('li', null, l))) : h('p', { class: 'nr-side-empty' }, 'ابعت رسالة، والخطوات هتظهر هنا: لقى كلمة إيه، ونوعها، ومين المساعد، ومحتاج موافقة مين.')),
        h('div', { class: 'nr-side-card' }, h('div', { class: 'nr-side-h' }, Icon('sparkle', 'sm'), h('b', null, 'جرّب')), h('div', { class: 'nr-vars ar-tries' }, tries.map((t) => h('button', { type: 'button', class: 'chip', dir: isEn(t) ? 'ltr' : null, onClick: () => simUser(t) }, t))))));
    msgs.scrollTop = msgs.scrollHeight; input.focus({ preventScroll: true });
  }
  function simBubble(m, i) {
    if (m.who === 'note') return sys(m.icon || 'clock', m.text, m.acts && !m.done ? h('span', { class: 'ar-sys-acts' }, m.acts.map((a) => Button({ size: 'sm', type: a.type, label: a.label, onClick: () => simAct(a.act, i) }))) : null);
    if (m.who === 'in') return bub('in', m.text, WHO[SIM.to], { ltr: isEn(m.text) });
    if (m.who === 'file') return bub('auto', m.text, 'شيت Excel', { head: m.head || 'رد آلي', icon: 'sheet', file: m.file, ltr: m.ltr });
    return bub('auto', m.text, m.by || '', { head: (m.head || 'رد آلي') + (m.name ? ' · ' + m.name : ''), icon: m.icon, choices: m.choices, used: m.used, ltr: m.ltr, onChoice: (j) => simChoice(i, j), onList: () => simList(i) });
  }
  const note = (text, icon, acts, x) => SIM.msgs.push(Object.assign({ who: 'note', text, icon, acts }, x || {}));
  const out = (text, o) => SIM.msgs.push(Object.assign({ who: 'out', text }, o || {}));
  const log = (t) => SIM.log.push(t);
  // v35 — «ال» never decides a match, and a message nothing matched as written is read again with the general dictionary's main word for
  // each synonym («عايز إحصائية» = «عايز تقرير») — the shared matcher (IBArMatch), on the page's items and its dictionary
  // … and in the engine's order (decision 25): the team's own words, then a reply Claude added, then the phrases learned from the customers
  const VIA = { words: 'بترتيب تاني للكلام', typo: 'بعد تصليح حرف', learned: 'باللي اتعلّمه من كلام العملاء' };
  const smartMatch = (to, t) => { const m = AM.read(RL, to, t, ST.dict, to === 'customers' ? PHR() : []); return m && m.via ? Object.assign({}, m, { via: VIA[m.via] || 'بـ «الكلمات المفتاحية» العامة' }) : m; };
  function simUser(text) {
    if (!SIM) return; SIM.msgs.push({ who: 'in', text }); const cust = SIM.to === 'customers'; const plain = cust ? AM.plain(text) : text; const t = cust ? AM.words(text) : norm(plain); SIM.pick = null; SIM.en = isEn(plain); SIM.lastIn = t; SIM.lastRaw = text;
    if (SIM.handed) { log('المحادثة عند الفريق دلوقتي، فالسيستم ساكت فيها'); return drawSim(); }
    // a customer's message with no words, and the site's button (2026-12-23-autoreply-customers.md decisions 3 and 4) — as the engine reads them
    const bare = cust ? AM.wordless(text) : '';
    if (cust && AM.robot(t)) { log('رسالة آلية من شركة تانية («عملاءنا الكرام …») ← السيستم مابيردّش عليها'); return drawSim(); }
    if (cust && AM.ack(text)) { log('رد من غير سؤال («تمام» · «حاضر») ← السيستم مابيردّش'); return drawSim(); }
    if (bare === 'mark') { log('إيموجي أو ستيكر من غير كلام ← السيستم مابيردّش'); return drawSim(); }
    if (bare === 'file' && !AM.site(RL, 'customers', text, null)) return simTold('رسالة من غير كلام', '');
    const mm = cust ? AM.site(RL, 'customers', text, smartMatch(SIM.to, t)) : smartMatch(SIM.to, t);
    const upset = cust ? AM.upset(t) : '';
    if (upset && !(upset !== 'money' && mm && mm.r.kind === 'req' && !mm.r.gen && ['problem', 'damaged', 'return', 'exchange', 'cancel'].includes(mm.r.d))) {
      log('عميل متضايق ← راح للفريق على طول وبيتفتحله طلب، قبل أي رد تاني'); SIM.handed = true;
      out(AM.LINES.sorry[SIM.en ? 1 : 0], { ltr: SIM.en }); return drawSim();
    }
    // v35: a handoff word inside a longer keyword the message matched is that keyword's («امسح الموظف ده» = «حذف عضو»)
    if (AM.handoff(ST.handoff, t, mm) || (cust && AM.person(t, mm))) return SIM.to === 'team' && SIM.level !== 'manager' ? toMgr('طلب يكلّم حد', text) : toTeam('طلب يكلّم حد من الفريق');
    // a customer's (2026-12-23-autoreply-customers.md decisions 14, 16 and 19): an address or a phone answers somebody; a greeting with something after it
    // that the system doesn't know, and a general question already written, are not understood
    if (cust) {
      const care = !!mm && mm.r.kind === 'req' && !mm.r.gen && ['problem', 'damaged', 'return', 'exchange'].includes(mm.r.d); const doubt = !!mm && AM.doubt(mm, t, text);
      const fact = AM.info(text); if (fact && !(mm && (!doubt || care) && (mm.r.kind === 'req' || fact !== 'address'))) return simTold('عنوان أو رقم لوحده — رد على حد، مش سؤال', t);
      const left = mm && AM.soft(mm) ? AM.more(t) : 0;
      if ((left >= 2 && (mm.r.first || (left >= 3 && AM.asks(t)))) || (mm && mm.r.gen && mm.r.kind === 'ask' && AM.more(t) >= 4 && AM.subject(t))) { SIM.first = false; return unknown(text); }
      // found by one word among many the reply doesn't know: asked, not answered — a complaint still asks for its details (decision 31)
      if (doubt) { SIM.first = false;
        if (care) { SIM.pick = mm.k; SIM.menu = false; SIM.meant = false; route(mm.r, 'لقى كلمة «' + mm.k + '» وسط كلام تاني'); return fact ? undefined : brainNote(text); } // (an address or a phone in it isn't his to read — decision 22)
        log('لقى كلمة «' + mm.k + '» وسط كلام تاني كتير ← مش متأكد إنه يقصد «' + mm.r.name + '»، فمابيردّش بيه'); return unknown(text, true);
      }
    }
    if (mm && mm.via) log('قرا الرسالة تاني ' + mm.via + ' ← لقى «' + mm.k + '»');
    if (!mm) {
      // the first message with no known word: just a hello → the first-message welcome; a question → the assistant, else the handoff (below)
      if (SIM.first) { SIM.first = false; const fr = firstOf(SIM.to); const q = /[؟?]/.test(text) || t.split(' ').filter(Boolean).length > 3 || (cust && (AM.asks(t) || AM.close(RL, 'customers', AM.rest(t), ST.dict).length > 0));
        // (a customer's that names something in two words is Claude's to read first — decision 21)
        if (fr && !q && !(SMART[SIM.to] || {})[t.replace(/[؟?]/g, '').trim()]) { route(fr, 'أول رسالة منه، مفيهاش كلمة معروفة ولا سؤال'); return cust && AM.subject(t) >= 2 ? brainNote(text, true) : undefined; } }
      return unknown(text);
    }
    SIM.first = false; SIM.pick = mm.k; SIM.menu = false; SIM.meant = false; return route(mm.r, 'لقى كلمة «' + mm.k + '»' + (SIM.en ? ' (إنجليزي)' : ''));
  }
  // no keyword: the audience's assistant understands it; else (v20) the choices once — «أسأل عن حاجة» · «أطلب حاجة» · a person — and, still not
  // understood: the makers' and a manager's to the team (the handoff message), a member's to his role's manager. A customer's: «قصدك: …؟» or
  // a customer's goes to the team with one polite line, and the system still answers the next words he writes (decision 16)
  // — the line is said once in the silence's hours, the messages after it just reach the team
  function simTold(why, t) {
    SIM.first = false; if (SIM.told) { log(why + ' ← الفريق شايفها، والسطر المهذب اتقال من شوية فمابيتكررش'); return drawSim(); }
    SIM.told = true; log(why + ' ← سطر مهذب، والفريق اتبلّغ، والسيستم لسه بيرد لو كتب سؤال'); out(AM.LINES[AM.hello(t) ? 'gotHi' : 'got'][SIM.en ? 1 : 0], { ltr: SIM.en, by: 'لحظي' }); return drawSim();
  }
  function unknown(text, doubt) {
    const k = norm(text).replace(/[؟?]/g, '').trim(); const ans = (SMART[SIM.to] || {})[k]; SIM.unkText = text;
    const team = SIM.to === 'team'; const boss = team && SIM.level === 'manager';
    const cust = SIM.to === 'customers'; const menu = !cust && !ans && !SIM.menu && !!(genItem(SIM.to, 'ask') || genItem(SIM.to, 'req'));
    const how = ans ? 'ai' : menu ? 'menu' : team && !boss ? 'mgr' : 'human';
    // (a customer's words tried here leave nothing in the list: there it is what the customers really wrote)
    const seen = cust || LEARN_NO.has(norm(text)); const row = [text, simCh(SIM.to), 'دلوقتي', how];
    if (!seen) { (UNM[SIM.to] = UNM[SIM.to] || []).unshift(row); const sg = sgOf(SIM.to, row); log('السيستم اتعلّم منها ← ' + LEARN_T[sgKind(sg)][1] + ': ' + sgText(SIM.to, sg) + ' — مستني موافقتك في «السيستم اتعلّم»'); }
    if (ans) { log('مالقاش كلمة مفتاحية ← «' + LEAD[SIM.to] + '» فهمها بقواعده ورد، والرسالة اتسجّلت في «مالهاش كلمة مفتاحية»'); out(ans, { head: LEAD[SIM.to], by: 'فهمها من غير كلمة' }); R(); return drawSim(); }
    if (menu) { SIM.menu = true; const who = SIM.to === 'makers' ? 'Art Craft' : team ? 'أحمد' : 'منى';
      const third = team && !boss ? C('ابعت سؤالي لمديري', 'gmenu#mgr') : C('أكلّم حد من الفريق', 'human');
      const ch = [genItem(SIM.to, 'ask') ? C('أسأل عن حاجة', 'gmenu#ask') : null, genItem(SIM.to, 'req') ? C('أطلب حاجة', 'gmenu#req') : null, third].filter(Boolean);
      log('مالقاش كلمة مفتاحية و«' + LEAD[SIM.to] + '» مافهمهاش ← بيسأله بالاختيارات: ' + ch.map((c) => '«' + c.label + '»').join(' · '));
      out(SIM.en ? "Sorry, I didn't quite get that 🙏 would you like to:" : 'مش فاهمك أوي يا ' + who + ' 🙏 تحب:', { choices: ch, head: LEAD[SIM.to], name: 'مافهمش', by: 'بيسأل بالاختيارات', ltr: SIM.en });
      R(); return drawSim(); }
    if (cust) { // «قصدك: …؟» once, when his few words nearly say something the system knows — else the polite line
      const near = SIM.en || SIM.meant ? [] : AM.close(RL, 'customers', AM.rest(AM.words(text)), ST.dict); SIM.meant = near.length > 0;
      if (!near.length) { simTold(doubt ? 'مش متأكد يقصد إيه' : 'مالقاش كلمة مفتاحية ولا حاجة قريبة من كلامه', AM.words(text)); return brainNote(text); }
      log((doubt ? '' : 'مالقاش كلمة مفتاحية ← ') + 'أقرب حاجة لكلامه: ' + near.map((r) => '«' + r.name + '»').join(' · '));
      out('قصدك: 🙏', { choices: near.map((r) => C(r.name, 'mean#' + r.id)).concat(C('لأ، حاجة تانية', 'mean#no')), head: LEAD.customers, name: 'مافهمش', by: 'بيسأل بالاختيارات' }); brainNote(text); return drawSim();
    }
    const why = 'مالقاش كلمة مفتاحية و«' + LEAD[SIM.to] + '» مافهمهاش' + (SIM.menu ? ' حتى بعد الاختيارات' : '');
    return team && !boss ? toMgr(why, text) : toTeam(why, true);
  }
  // «شوف رد Claude» (decision 28): in the real conversation he reads a message nothing understood first. Here it takes a press — a real call on the
  // day's money; nothing is sent and nothing is learned
  const BRAIN_NO = { off: 'مفتاح Claude مش مربوط — اربطه من «الإعدادات › الربط بالمنصات»', cap: 'حد النهارده خلص — الرسايل بتمشي من غيره لحد بكرة', month: 'سقف الذكاء الاصطناعي للشهر خلص', busy: 'فيه ضغط دلوقتي — جرّب بعد شوية', refused: 'اعتذر عن الرسالة دي — في الحقيقي بتروح للفريق', empty: 'رسالة فيها عنوان أو رقم مابتتبعتلوش — بتروح للفريق' };
  function brainNote(text, hello) {
    if (!SIM || !ST.unk.ext || !mayEdit('customers')) return;
    note('في المحادثة الحقيقية Claude بيقرا الرسالة دي الأول، واللي فوق بيحصل لو ماعرفش.', 'sparkle', [{ act: 'brain', label: 'شوف رد Claude', type: 'primary' }], { q: text, hello: !!hello }); drawSim();
  }
  async function simBrain(m) {
    const sim = SIM; const at = SIM.msgs; m.icon = 'clock'; m.text = 'Claude بيقرا الرسالة…'; drawSim();
    const r = await AR().brainTry(m.q); if (!SIM || SIM !== sim || SIM.msgs !== at) return; // closed or started again meanwhile
    m.icon = 'sparkle'; if (!r || !r.ok) { const why = r && (r.why || r.result); m.text = 'Claude مارجّعش رد: ' + (BRAIN_NO[why] || (r && r.message) || 'جرّب تاني'); if (!BRAIN_NO[why] || why === 'busy') m.done = false; return drawSim(); }
    m.text = 'Claude قرا الرسالة — النداء ده كلّف ' + Math.max(1, Math.round((Number(r.cost_usd) || 0) * 100)) + ' سنت من حد النهارده.';
    const learns = (what) => (ST.unk.learn === false ? 'في الحقيقي ' + what + ' بيستنى «ضيف»' : 'في الحقيقي ' + what + ' بيتضاف لوحده'); const W = arr(r.words).map((w) => '«' + w + '»').join(' · ');
    if (r.act === 'match') { const it = RL.find((x) => x.id === r.item); if (it) { route(it, 'Claude فهم إنها «' + it.name + '»'); if (W) log(learns('كلامه (' + W + ')') + '، فالمرة الجاية السيستم يرد من غيره'); return drawSim(); } }
    if (r.act === 'answer') { log('Claude كتب الرد من كلامنا في: ' + arr(r.from).map((n) => '«' + n + '»').join(' · ')); log(learns('الرد ده باسم «' + r.name + '» وكلماته ' + W)); const en = SIM.en && r.textEn; out(en ? r.textEn : r.text, { head: 'Claude', icon: 'sparkle', by: 'من ردودنا إحنا', ltr: !!en }); return drawSim(); }
    if (r.act === 'choose') { const L = arr(r.items).map((x) => RL.find((y) => y.id === x.id)).filter(Boolean); log('Claude شاف إنه يقصد واحد من: ' + L.map((x) => '«' + x.name + '»').join(' · ')); out('قصدك: 🙏', { choices: L.map((x) => C(x.name, 'mean#' + x.id)).concat(C('لأ، حاجة تانية', 'mean#no')), head: 'Claude', icon: 'sparkle', by: 'بيسأل بالاختيارات' }); return drawSim(); }
    if (r.act === 'upset') { log('Claude شاف إن العميل متضايق ← للفريق على طول وبيتفتحله طلب'); SIM.handed = true; out(AM.LINES.sorry[SIM.en ? 1 : 0], { ltr: SIM.en }); return drawSim(); }
    if (r.act === 'none') { log('Claude شاف إن مفيش سؤال ← ' + (m.hello ? 'رد الترحيب زي ما هو' : 'السيستم مابيردّش')); return drawSim(); }
    log('Claude سابها للفريق' + (r.about ? ' — بيسأل عن «' + r.about + '»، وهتظهر في «لسه من غير رد»' : '') + ' ← سطر مهذب والفريق اتبلّغ'); return drawSim();
  }
  // (v20) a member's message nobody understood → his role's manager on the team number and the bell; her answer teaches the system
  function toMgr(why, text) {
    const mgr = MEMBER['المدير'] || 'مدير دورك'; SIM.handed = true; SIM.unkText = text || SIM.unkText;
    const row = (UNM.team || []).find((u) => u[0] === SIM.unkText); if (row) row[3] = 'mgr';
    log(why + ' ← أحمد «موظف» ← سؤاله اتبعت لمدير دوره «' + mgr + '» (' + SIM.role + ') على رقم الفريق وفي الجرس');
    out(SIM.en ? "I couldn't answer that 🙏 I sent your question to your manager " + mgr + ', who will reply here.' : 'مش قادر أجاوبك على ده 🙏 بعت سؤالك لمديرك «' + mgr + '»، وهترد عليك هنا.', { head: LEAD.team, name: 'لمدير دوره', by: 'لحظي', ltr: SIM.en });
    note('السؤال عند «' + mgr + '» — مدير «' + SIM.role + '» — مستنيين ردها', 'headset', [{ act: 'mgrAns', label: 'المدير رد (تجربة)', type: 'primary' }]);
    R(); return drawSim();
  }
  function toTeam(why, unk) {
    const [role, lvl] = unkTo(SIM.to); SIM.handed = true;
    log(why + ' ← رسالة التحويل، والمحادثة اتبعتت لـ «' + role + '»' + (lvl !== 'all' ? ' (' + levelName(lvl) + ')' : '') + ' على رقم الفريق وفي الجرس');
    out(SIM.en && ST.unk.textEn ? ST.unk.textEn : ST.unk.text, { head: 'رد آلي', name: 'رسالة التحويل', ltr: SIM.en && !!ST.unk.textEn, by: 'لحظي' });
    note('المحادثة عند «' + role + '» — مستنيين رده', 'headset', [{ act: 'member', label: 'الموظف رد (تجربة)' }]);
    if (unk) R(); drawSim();
  }
  function route(r, why) {
    log(why + ' ← ' + pathOf(r) + ' · «' + r.name + '» · ' + agentOf(r));
    if (SIM.to === 'team' && !roleHas(SIM.role, r)) return outOfRole(r);
    if (SIM.to === 'customers' && r.kind === 'ask' && r.el === 'orders' && !SIM.order) { SIM.pending = r; log('عندها أوردرين مفتوحين برقمها ← سؤال «أنهي أوردر؟»'); out(SIM.en ? 'Which order?' : 'أنهي أوردر؟', { choices: ORDERS.map((o) => ({ label: o.n, to: 'order#' + o.n })), by: 'سؤال توضيح', ltr: SIM.en }); return drawSim(); }
    if (SIM.to === 'customers' && r.kind === 'ask' && r.el === 'products' && !SIM.product) { SIM.pending = r; log('مش عارف أنهي منتج ← سؤال «أنهي منتج؟»'); out(SIM.en ? 'Which product? Send its name, link or photo, or pick:' : 'أنهي منتج؟ ابعتلي اسمه أو لينكه أو صورته، أو اختار:', { choices: PRODUCTS.map((p) => ({ label: p.n, to: 'prod#' + p.n })), by: 'سؤال توضيح', ltr: SIM.en }); return drawSim(); }
    if (SIM.to === 'customers' && r.kind === 'ask' && r.el === 'orders' && r.d === 'status' && SIM.order && modesOf(r).length && !modesOf(r).includes(SIM.order['حالة_الأوردر'])) {
      log('أوردر ' + SIM.order.n + ' «' + SIM.order['حالة_الأوردر'] + '» مش من أوضاع «' + r.name + '» (' + modesText(r) + ') ← مفيش رد آلي، والمحادثة للفريق');
      note('أوردر ' + SIM.order.n + ' «' + SIM.order['حالة_الأوردر'] + '» مش من أوضاع «' + r.name + '» — مفيش رد آلي، والمحادثة اتحوّلت للفريق «مستنية ردنا»', 'alert'); return drawSim(); }
    if (r.timing.mode === 'wait') { log('وقت الإرسال: ' + timingText(r.timing)); note('هيستنى ' + r.timing.n + (r.timing.unit === 'h' ? ' ساعة' : ' دقيقة') + '، ولو حد من الفريق رد قبلها مش هيتبعت', 'clock', [{ act: 'skip', label: 'عدّي الوقت (تجربة)' }], { rid: r.id }); return drawSim(); }
    if (r.kind !== 'req' && needAppr(r)) return askApproval(r);
    return sendItem(r);
  }
  // the approver (v17): the item's own role and level — the team's «مدير دوره» is «مريم» here, and her own requests need none
  const needAppr = (r) => apprOn(r) && !(isMine(r) && SIM.level === 'manager');
  const apprName = (r) => (isMine(r) ? '«مريم» (مدير دورك)' : whoText(r));
  function askApproval(r) {
    log('محتاج موافقة ' + apprName(r) + ' ← اتبعتلهم في الجرس وعلى رقم الفريق، والمهلة ' + r.approval.timeout + ' دقيقة');
    note('مستني موافقة ' + apprName(r), 'checkCircle', [{ act: 'ok', label: 'وافق (تجربة)', type: 'primary' }, { act: 'no', label: 'ارفض (تجربة)' }, { act: 'late', label: 'خلصت المهلة (تجربة)' }], { rid: r.id }); drawSim();
  }
  // not his role's work (Safwat 5 Dec): no answer — «ده مش من شغل دورك» and a request for the team it belongs to, if he wants
  function outOfRole(r) {
    const tm = homeTeam(r);
    const sc = DEF.scope; const say = String(sc.text || '').split('{العضو}').join('أحمد').split('{الفريق}').join(tm);
    log('«' + r.name + '» مش من شغل دور أحمد («' + SIM.role + '») ← «ده مش من شغل دورك»' + (sc.offer ? ' وطلب لفريق «' + tm + '» لو عايز' : ''));
    out(say + (sc.offer ? ' تحب أفتح طلب لفريق «' + tm + '»؟' : ''), Object.assign({ head: 'المدير العام', by: 'برّه صلاحيات دوره' }, sc.offer ? { choices: [C('افتح طلب لـ «' + tm + '»', 'tkt#' + r.id), C('لأ، شكرًا', 'cancel#' + r.id)] } : {})); drawSim();
  }
  // (v20) the general request / inquiry asks by choices until it knows — the request's type from the word (else a question), then the
  // elements; the inquiry's element, its data type (and «التفاصيل»'s mode)
  function genGo(r) {
    const to = SIM.to; const role = to === 'team' ? SIM.role : null; const v = sampleVars(to, r, SIM); const en = SIM.en && !!r.textEn;
    const none = (why) => (to === 'team' && SIM.level !== 'manager' ? toMgr(why, SIM.lastRaw) : toTeam(why));
    // a customer's (2026-12-23-autoreply-customers.md decision 19): its own text and what is on to choose from — the conversation stays open
    if (to === 'customers') {
      const L = AM.general(RL, r.kind); log('«' + r.name + '» ← رسالته وتحتها اختيارات من اللي شغّال هنا — والمحادثة مابتتقفلش');
      out(fill(en ? r.textEn : r.text, v), { choices: L.map((c) => C(SIM.en ? c.labelEn : c.label, c.to)), head: agentOf(r), name: r.name, by: 'بيسأل بالاختيارات', ltr: en }); return drawSim();
    }
    if (r.kind === 'req') {
      const d = typeIn(to, SIM.lastIn);
      if (d && genReqEls(to, d, role).length) { log('«' + r.name + '» فهم نوع الطلب «' + verbName(d, to) + '» من الكلمة ← بيسأله عن العنصر' + (role ? ' — اللي دور «' + role + '» يقدر يطلبه بس' : '')); return genEls(d, r); }
      const ts = genReqTypes(to, role);
      if (!ts.length) return none('مفيش طلب شغّال' + (role ? ' يسمح بيه دور «' + role + '»' : ''));
      log(d ? 'نوع الطلب «' + verbName(d, to) + '» مالوش حاجة شغّالة' + (role ? ' لدور «' + role + '»' : '') + ' ← بيسأله عن النوع بالاختيارات' : '«' + r.name + '» مالقاش نوع الطلب في الكلمة ← بيسأله عن النوع بالاختيارات');
      out(d ? (SIM.en ? "There's nothing for that here 🙏 pick one:" : 'مفيش حاجة ' + (VERB_NONE[d] || '') + ' من هنا' + (role ? ' بصلاحيات دورك' : '') + ' 🙏 تحب إيه من دول؟') : fill(en ? r.textEn : r.text, v),
        { choices: ts.map((t) => C(verbName(t, to), 'gt#' + t)), head: agentOf(r), name: r.name, by: 'بيسأل بالاختيارات', ltr: d ? SIM.en : en });
      return drawSim();
    }
    const es = genAskEls(to, role);
    if (!es.length) return none('مفيش استفسار شغّال' + (role ? ' يشوفه دور «' + role + '»' : ''));
    log('«' + r.name + '» ← بيسأله عن العنصر بالاختيارات' + (role ? ' — العناصر اللي دور «' + role + '» يشوفها بس' : ''));
    out(fill(en ? r.textEn : r.text, v), { choices: es.map((e) => C(e.n, 'ga#' + e.id)), head: agentOf(r), name: r.name, by: 'بيسأل بالاختيارات', ltr: en });
    return drawSim();
  }
  function genEls(d, r) {
    const to = SIM.to; const role = to === 'team' ? SIM.role : null; const q = VERB_ASK[d] || ['عايز إيه؟', 'What would you like?'];
    out(SIM.en ? q[1] : q[0], { choices: genReqEls(to, d, role).map((el) => C(genElName(el, to), 'ge#' + d + ':' + el)), head: r ? agentOf(r) : LEAD[to], name: 'طلب عام', by: 'بيسأل بالاختيارات', ltr: SIM.en });
    return drawSim();
  }
  function genD(el, d) {
    const to = SIM.to; const ms = d === 'details' ? DET.map((x) => x[0]).filter((m) => target(to, 'ask:' + el + ':details:' + m)) : [];
    if (ms.length > 1) { log('«التفاصيل» ← بيسأله عايز يعرف إيه'); out(SIM.en ? 'What would you like to know?' : 'عايز تعرف إيه عن المنتج؟', { choices: ms.map((m) => C(detName(m), 'gm#' + el + ':' + d + ':' + m)), head: LEAD[to], name: 'استفسار عام', by: 'بيسأل بالاختيارات', ltr: SIM.en }); return drawSim(); }
    const t = target(to, 'ask:' + el + ':' + d + (ms.length === 1 ? ':' + ms[0] : '')); SIM.menu = false;
    return t ? route(t, 'من «الاستفسار العام»') : toTeam('الاستفسار ده موقوف');
  }
  function sendItem(r, by) {
    if (isGen(r)) return genGo(r);
    const v = sampleVars(SIM.to, r, SIM); const en = SIM.en && !!r.textEn; const text = fill(en ? r.textEn : r.text, v);
    out(text, { choices: r.kind === 'req' ? [] : r.choices, by: by || (SIM.to === 'team' ? 'بصلاحيات أحمد' : timingText(r.timing)), name: r.name, head: agentOf(r), ltr: en });
    if (SIM.en && !r.textEn) log('مفيش رد إنجليزي مكتوب ← بيتترجم وقت الإرسال (في السيستم الحقيقي)');
    if (r.kind === 'req') return startReq(r);
    if (r.kind === 'reply' && r.after.act === 'ticket') { log('اتفتح طلب «' + r.after.tk + '» لـ «' + r.after.team + '» في «طلبات الفريق» بلينك المحادثة'); note('اتفتح طلب «' + r.after.tk + '» لـ «' + r.after.team + '»', 'send', null, { done: true }); }
    if (r.kind === 'reply' && r.after.act === 'human') { SIM.handed = true; log('بعد الرد ← المحادثة اتحوّلت لموظف والسيستم سكت'); note('المحادثة اتحوّلت للفريق', 'headset', null, { done: true }); }
    if (r.kind === 'ask' && SIM.to === 'team') { const rp = REPORT[r.el + ':' + r.d]; log('«' + agentOf(r) + '» قرا ' + (rp ? rp[0] : r.name) + ' بصلاحيات أحمد');
    }
    if (sheetOn(r)) { const L = SIM.en ? 1 : 0; log('بعد الجواب ← بيسأل «محتاج المعلومات دي في شيت؟» (دايمًا)');
      out(SHEET_ASK[L], { choices: [C(SHEET_YES[L], 'sheet#' + r.id), C(SHEET_NO[L], 'nosheet#' + r.id)], head: agentOf(r), by: 'بيسأل دايمًا', ltr: SIM.en }); }
    drawSim();
  }
  function startReq(r) {
    if (SIM.to === 'team' && r.how === 'both') { out('تكمّل هنا خطوة خطوة، ولا أفتحهولك في السيستم؟', { choices: [C('نكمّل هنا', 'here#' + r.id), C('افتحه في السيستم', 'link#' + r.id)], head: agentOf(r) }); return drawSim(); }
    if (SIM.to === 'team' && r.how === 'link') return linkOut(r);
    return stepsNote(r);
  }
  function stepsNote(r) { const st = stepsOf(r); log('«' + agentOf(r) + '» بدأ الخطوات: ' + st.join(' ← ')); note('بيجاوب الخطوات بالاختيارات', 'activity', [{ act: 'steps', label: 'جاوب الخطوات (تجربة)', type: 'primary' }], { rid: r.id }); drawSim(); }
  function linkOut(r) {
    log('اللينك بيفتح «' + agentOf(r) + '» في السيستم وبوب أب «' + r.name + '» مفتوح — بصلاحياته هو');
    out('افتحه من هنا 👇 هيفتحلك «' + agentOf(r) + '» في السيستم وبوب أب «' + r.name + '» مفتوح.', { choices: [C('افتح في السيستم ↗', 'open#' + r.id)], head: agentOf(r), by: 'لينك للسيستم' }); drawSim();
  }
  // nobody approved in time (v20): every event the item chose, then «إرسال تلقائي» — or the approval keeps waiting (the same buttons)
  function lateOf(r) {
    const a = r.approval; const ev = afterArr(a); const req = r.kind === 'req'; const team = SIM.to === 'team'; const on = ' على ' + chText(a);
    log('المهلة (' + a.timeout + ' دقيقة) خلصت ومحدش وافق ← ' + (ev.length ? ev.map((k) => '«' + evName(k) + '»').join(' · ') : 'مفيش حدث — الموافقة بتفضل مستنية'));
    const mgr = team && isMine(r) ? '«مريم» (مدير دوره)' : 'مدير ' + orList(apprRoles(a).map((x) => (x === SELF ? 'دوره' : '«' + x + '»')));
    if (ev.includes('remind')) note('«تذكير الموظف» ← ' + (team && isMine(r) ? '«مريم»' : whoText(r)) + on + ' — «' + r.name + '» لسه مستني موافقته', 'clock', null, { done: true });
    if (ev.includes('mgr')) note('«إبلاغ مدير الدور» ← ' + mgr + on + ' — محدش وافق على «' + r.name + '» في المهلة', 'star', null, { done: true });
    if (ev.includes('admin')) note('«إبلاغ الإدارة» ← «الإدارة»' + on + ' — وتقدر توافق أو ترفض من عندها', 'megaphone', null, { done: true });
    if (ev.includes('auto')) { if (!req) return sendItem(r, 'بعد المهلة — إرسال تلقائي');
      out(team ? DONE[r.d] + ' — المهلة خلصت و«' + r.name + '» اتنفّذ لوحده.' : SIM.en ? 'Done ✓ your request is confirmed.' : 'تم ✓ «' + r.name + '» اتأكد — وفريق «' + r.team + '» بيكمّل معاك.', { head: agentOf(r), ltr: SIM.en && !team, by: 'بعد المهلة — إرسال تلقائي' }); return drawSim(); }
    const ok = team && req ? 'mgrOk' : req ? 'reqOk' : 'ok'; const no = team && req ? 'mgrNo' : req ? 'reqNo' : 'no';
    note('لسه مستني موافقة ' + (team && isMine(r) ? '«مريم»' : whoText(r)) + (ev.includes('admin') ? ' أو «الإدارة»' : ''), 'checkCircle', [{ act: ok, label: 'وافق (تجربة)', type: 'primary' }, { act: no, label: 'ارفض (تجربة)' }], { rid: r.id });
    return drawSim();
  }
  function simAct(act, i) {
    const m = SIM.msgs[i]; if (!m || m.done) return; m.done = true; const r = RL.find((x) => x.id === m.rid);
    if (act === 'brain') return simBrain(m);
    if ((act === 'late' || act === 'late2') && r) return lateOf(r);
    if (act === 'steps' && r) { SIM.msgs.push({ who: 'in', text: STEP_SAY[r.to + ':' + r.d + '.' + r.el] || 'التفاصيل' }); log('جاوب الخطوات ← الملخص قبل أي حاجة');
      out(fill(confirmOf(r), sampleVars(SIM.to, r, SIM)), { choices: [C('تأكيد', 'confirm#' + r.id), C('إلغاء', 'cancel#' + r.id)], by: 'آخر خطوة — مفيش حاجة بتتكتب من غير «تأكيد»', head: agentOf(r), name: 'الملخص' }); return drawSim(); }
    if (act === 'skip') { log('عدّى الوقت ومحدش رد'); if (r && r.kind !== 'req' && needAppr(r)) return askApproval(r); return r ? sendItem(r) : drawSim(); }
    if (act === 'ok') { log('اتوافق عليه ← اتبعت'); return r ? sendItem(r, 'اتوافق عليه') : drawSim(); }
    if (act === 'reqOk' && r) { log(whoText(r) + ' وافق ← «' + r.name + '» اتنفّذ واتبعت «تم»'); out(SIM.en ? 'Done ✓ your request is confirmed.' : 'تم ✓ «' + r.name + '» اتأكد — وفريق «' + r.team + '» بيكمّل معاك.', { head: agentOf(r), ltr: SIM.en, by: 'بعد موافقة ' + whoText(r) }); return drawSim(); }
    if (act === 'reqNo' && r) return toTeam(whoText(r) + ' رفض «' + r.name + '»');
    if (act === 'no') { if (SIM.to === 'team') { log('الموافقة اترفضت ← الرد مااتبعتش'); out('الموافقة اترفضت — الرد ده مااتبعتش.', { head: r ? agentOf(r) : '' }); return drawSim(); } return toTeam('اترفض'); }
    if (act === 'mgrAns') { const mgr = MEMBER['المدير'] || 'المدير'; const q = SIM.unkText || ''; const k = norm(q).replace(/[؟?]/g, '').trim(); const vars = sampleVars('team', null, SIM);
      const pair = MGR_ANS[k] || ['أهلًا يا {العضو}، أنا ' + mgr + ' 🙏 خليني أشوفها وأرد عليك في خلال ساعة.', '[اكتب الرد — زي ما مدير الدور رد عليها]']; const said = fill(pair[0], vars);
      out(said, { head: mgr + ' · مدير ' + SIM.role, icon: 'headset', by: 'رد المدير' });
      const row = (UNM.team || []).find((u) => u[0] === q);
      if (row && !LEARN_NO.has(norm(q))) { row[4] = Object.assign(row[4] || {}, { reply: said, who: mgr, sg: { t: 'new', kind: 'reply', el: '', name: short(q), words: [short(q)], text: pair[1], role: SIM.role } });
        log('ورد «' + mgr + '» السيستم اتعلّم منه ← رد جديد لدور «' + SIM.role + '» في «السيستم اتعلّم» — مستني موافقتك'); }
      SIM.handed = false; R(); return drawSim(); }
    if (act === 'member') { const [role] = unkTo(SIM.to); log('«' + role + '» رد ← السيستم ساكت في المحادثة ' + ST.silenceH + ' ساعة');
      out('أهلًا، أنا مريم من ' + role + ' 🙏 قولّي محتاج إيه.', { head: 'مريم · ' + role, icon: 'headset', by: 'رد الموظف' });
      const last = (UNM[SIM.to] || [])[0]; if (last && last[2] === 'دلوقتي') { last[4] = Object.assign(last[4] || {}, { who: 'مريم' }); log('ورد «مريم» بيتعلّم منه السيستم كمان — الاقتراح بيستخدم ردها لما تكتب الإجابة'); }
      return drawSim(); }
    if (act === 'mgrOk' && r) { const who = isMine(r) ? '«مريم»' : whoText(r); log(who + ' وافق من الواتساب ← اتنفّذ بصلاحيات أحمد'); out(DONE[r.d] + ' — ' + who + ' وافق و«' + r.name + '» اتنفّذ.', { head: agentOf(r), by: 'بعد الموافقة' }); return drawSim(); }
    if (act === 'mgrNo' && r) { const who = isMine(r) ? '«مريم»' : whoText(r); log(who + ' رفض ← مفيش حاجة اتكتبت'); out(who + ' رفض الطلب — مفيش حاجة اتغيّرت.', { head: agentOf(r) }); return drawSim(); }
  }
  function simChoice(i, j) {
    const m = SIM.msgs[i]; if (!m || m.used) return; const c = m.choices[j]; if (!c) return; m.used = true; SIM.msgs.push({ who: 'in', text: c.label }); SIM.pick = c.label;
    const [kind, id] = String(c.to).split('#'); const r = id ? RL.find((x) => x.id === id) : null;
    if (kind === 'confirm' && r) {
      if (SIM.to === 'team' && needAppr(r)) { const mine = isMine(r); log('أحمد «' + (SIM.level === 'manager' ? 'مدير' : 'موظف') + '» ← الطلب اتبعت لـ' + (mine ? 'مدير دوره «مريم»' : ' ' + whoText(r)) + ' على رقم الفريق وفي الجرس — بيتنفّذ لما يوافق');
        out(mine ? 'تمام — بعتّه لمدير دورك «مريم» توافق عليه، وهبلغك أول ما ترد.' : 'تمام — بعتّه لـ ' + whoText(r) + ' يوافق عليه، وهبلغك أول ما يرد.', { head: agentOf(r), by: 'مستني الموافقة' }); note('مستني موافقة ' + (mine ? '«مريم»' : whoText(r)) + ' على الواتساب', 'checkCircle', [{ act: 'mgrOk', label: 'وافقت (تجربة)', type: 'primary' }, { act: 'mgrNo', label: 'رفضت (تجربة)' }, { act: 'late', label: 'خلصت المهلة (تجربة)' }], { rid: r.id }); return drawSim(); }
      if (SIM.to === 'team') { log(DONE[r.d] + ' — بصلاحيات أحمد، بنفس الكتابة بتاعة السيستم (والموقع لو ليه نسخة هناك)'); out(DONE[r.d] + ' — «' + r.name + '» اتنفّذ.', { head: agentOf(r), by: 'بصلاحيات أحمد' }); return drawSim(); }
      if (apprOn(r)) { log((SIM.to === 'makers' ? 'Art Craft' : 'منى') + ' أكّد ← الطلب اتبعت لـ ' + whoText(r) + ' يوافق في الجرس وعلى رقم الفريق، والمهلة ' + r.approval.timeout + ' دقيقة');
        out(SIM.en ? 'Thanks ✓ our team is reviewing your request — I will confirm in a few minutes.' : 'تمام ✓ طلبك عند فريق ' + apprTeams(r) + ' بيراجعوه — وهأكدلك خلال دقايق.', { head: agentOf(r), ltr: SIM.en, by: 'مستني الموافقة' });
        note('مستني موافقة ' + whoText(r), 'checkCircle', [{ act: 'reqOk', label: 'وافق (تجربة)', type: 'primary' }, { act: 'reqNo', label: 'ارفض (تجربة)' }, { act: 'late', label: 'خلصت المهلة (تجربة)' }], { rid: r.id }); return drawSim(); }
      log('اتفتح طلب «' + r.name + '» لـ «' + r.team + '» في «طلبات الفريق» بالتفاصيل ولينك المحادثة'); out((SIM.en ? 'Done ✓ your request reached our ' + r.team + ' team; they will contact you soon.' : 'تمام ✓ طلبك وصل لفريق ' + r.team + '، وهيتواصلوا معاك قريب.'), { head: agentOf(r), ltr: SIM.en, by: 'طلب للفريق' }); return drawSim(); }
    if (kind === 'tkt' && r) { const tm = homeTeam(r); log('اتفتح طلب لفريق «' + tm + '» باسم أحمد ولينك المحادثة'); out('تمام ✓ فتحت طلب لفريق «' + tm + '»، وهيتابعوا معاك.', { head: 'المدير العام', by: 'طلب للفريق' }); return drawSim(); }
    if (kind === 'cancel') { log('اتلغى — مفيش حاجة اتكتبت'); out('اتلغى — مفيش حاجة اتغيّرت.', { head: r ? agentOf(r) : '' }); return drawSim(); }
    if (kind === 'here' && r) return stepsNote(r);
    if (kind === 'link' && r) return linkOut(r);
    if (kind === 'open' && r) { log('(في السيستم الحقيقي) بيفتح «' + agentOf(r) + '» وبوب أب «' + r.name + '» مفتوح بصلاحيات أحمد'); K.toast('في السيستم الحقيقي: بيفتح «' + agentOf(r) + '» والبوب أب مفتوح'); return drawSim(); }
    if (kind === 'sheet' && r) { const x = sheetOf(r); log('قال «أيوه» ← المعلومات اتحوّلت لشيت «' + x.name + '» (' + x.rows.length + (x.rows.length === 1 ? ' صف' : ' صفوف') + ') — ' + (SIM.to === 'makers' ? 'بيانات Art Craft بس' : 'بصلاحيات أحمد') + '، من غير تليفونات ولا عناوين');
      SIM.msgs.push({ who: 'file', text: SIM.en ? 'Here it is 👇' : 'اتفضل — المعلومات في الشيت ده 👇', head: agentOf(r), file: x, ltr: SIM.en }); return drawSim(); }
    if (kind === 'nosheet') { log('قال «لأ» ← من غير شيت'); out(SIM.en ? 'Sure 👍' : 'تمام 👍', { head: r ? agentOf(r) : '', ltr: SIM.en }); return drawSim(); }
    if (kind === 'order') { SIM.order = ORDERS.find((o) => o.n === id); const p = SIM.pending; SIM.pending = null; log('اختارت ' + SIM.order.n); return p ? route(p, 'نكمّل') : drawSim(); }
    if (kind === 'prod') { SIM.product = PRODUCTS.find((x) => x.n === id); const p = SIM.pending; SIM.pending = null; log('اختارت «' + SIM.product.n + '»'); return p ? route(p, 'نكمّل') : drawSim(); }
    if (SIM.handed) { log('المحادثة عند الفريق، فالسيستم ساكت'); return drawSim(); }
    // (v20) the general ones' choices — the type, the element; the inquiry's element, data type, mode; and the «مافهمش» choices
    const grole = SIM.to === 'team' ? SIM.role : null;
    if (kind === 'gmenu') { if (id === 'mgr') return toMgr('اختار يبعت سؤاله لمديره', SIM.unkText);
      const g = genItem(SIM.to, id); log('اختار «' + c.label + '»'); return g ? sendItem(g) : toTeam('مفيش ' + (id === 'ask' ? 'استفسار' : 'طلب') + ' عام شغّال'); }
    if (kind === 'mean') { if (!r) return simTold('قال «لأ، حاجة تانية»', AM.words(SIM.unkText)); return route(r, 'اختار «' + r.name + '» من «قصدك»، والسيستم اتعلّمها'); }
    if (kind === 'gt') { log('اختار نوع الطلب «' + verbName(id, SIM.to) + '»'); return genEls(id, genItem(SIM.to, 'req')); }
    if (kind === 'ge') { const [d, el] = id.split(':'); const t = target(SIM.to, 'req:' + d + ':' + el); log('اختار «' + genElName(el, SIM.to) + '»'); SIM.menu = false; return t ? route(t, 'من «الطلب العام»') : toTeam('الطلب ده موقوف'); }
    if (kind === 'ga') { const ds = genAskDs(SIM.to, id, grole); const e = askEl(SIM.to, id) || { n: '' }; log('اختار «' + e.n + '»');
      if (ds.length === 1) return genD(id, ds[0]);
      out(SIM.en ? 'About what?' : 'عن إيه في «' + e.n + '»؟', { choices: ds.map((d) => C(askDName(SIM.to, id, d), 'gd#' + id + ':' + d)), head: LEAD[SIM.to], name: 'استفسار عام', by: 'بيسأل بالاختيارات', ltr: SIM.en }); return drawSim(); }
    if (kind === 'gd') { const [el, d] = id.split(':'); log('اختار «' + askDName(SIM.to, el, d) + '»'); return genD(el, d); }
    if (kind === 'gm') { const [el, d, md] = id.split(':'); const t = target(SIM.to, 'ask:' + el + ':' + d + ':' + md); SIM.pick = detName(md); SIM.menu = false; log('اختار «' + detName(md) + '»'); return t ? route(t, 'من «الاستفسار العام»') : toTeam('الاستفسار ده موقوف'); }
    if (c.to === 'human') return toTeam('داس «' + c.label + '»');
    const t = target(SIM.to, c.to); if (!t) { log('اللي الاختيار بيودّيله موقوف ← اتحوّل للفريق'); return toTeam('مفيش حاجة شغّالة للاختيار ده'); }
    route(t, 'داس «' + c.label + '»');
  }
  function simList(i) {
    const m = SIM.msgs[i]; if (!m) return;
    K.form({ title: 'اختار من القايمة', values: { j: '0' }, submitLabel: 'اختار', fields: (f, e, set) => [h('div', { class: 'nr-opts ar-list-opts' }, K.Radios({ name: 'ar-sim-list', value: f.j, options: m.choices.map((c, j) => ({ value: String(j), label: c.label })), onChange: (v) => set('j', v, true) }))], submit: (f) => simChoice(i, Number(f.j)) });
  }
  function simVoice() {
    if (!SIM) return; const said = SIM.to === 'makers' ? 'رصيدي كام دلوقتي؟' : SIM.to === 'team' ? 'ابعتلي تقرير الأوردرات المتاخره' : 'بكام الكرسي الهزاز ده؟';
    SIM.msgs.push({ who: 'in', text: '🎤 رسالة صوتية (0:07)' }); log(ST.voice ? 'الفويس اتحوّل لكلام: «' + said + '»' : 'الفويس مقفول في الإعدادات ← اتحوّل للفريق');
    if (!ST.voice) return toTeam('فويس والتحويل مقفول');
    SIM.lastIn = norm(said); const mm = smartMatch(SIM.to, norm(said)); if (mm) { SIM.first = false; return route(mm.r, 'من الفويس، لقى كلمة «' + mm.k + '»'); } return unknown(said);
  }
  function simPhoto() {
    if (!SIM) return; SIM.msgs.push({ who: 'in', text: '🖼 صورة' });
    if (SIM.to === 'team') { const a = RL.find((r) => r.to === 'team' && r.kind === 'req' && r.el === 'product' && r.d === 'add' && r.on); SIM.first = false; log('صورة من عضو على رقم الفريق ← «طلب › إضافة منتج»'); return a ? route(a, 'صورة منتج') : drawSim(); }
    if (!ST.image || SIM.to === 'makers') { log('الصورة مش بتدوّر على منتج هنا ← سؤال «ابعتلي اسمه»'); out('وصلت الصورة 🙏 ابعتلي اسم المنتج أو لينكه.', { by: 'لحظي' }); return drawSim(); }
    SIM.product = PRODUCTS[0]; SIM.first = false; log('لقى المنتج من الصورة: «' + SIM.product.n + '»');
    out('ده «' + SIM.product.n + '» 👌 تحب تعرف إيه عنه؟', { head: LEAD.customers, choices: [C('السعر', 'ask:products:details:price'), C('المقاس', 'ask:products:details:size'), C('الألوان', 'ask:products:details:colors')], by: 'من الصورة' }); drawSim();
  }

  // ------------------------------------------------------------------ the page's place
  P.register('autoreply', { title: 'الرد الآلي',
    hash: (hs) => { const m = /^autoreply(?:-([a-z]+))?$/.exec(hs); if (!m) return false; const t = m[1]; S.tab = TABS.some(([id]) => id === t) ? t : t === 'vendors' ? 'makers' : 'customers'; return true; }, // the menu (no tab) = «العملاء», the main view (decision 17)
    defaultHash: () => 'autoreply-' + S.tab, view, api: { state: S, openForm, openSim, rules: () => RL, subs: () => SUBS, hid: () => HID, chans: () => CHANNELS, match: (to, text) => { const m = smartMatch(to, norm(text)); return m ? { id: m.r.id, name: m.r.name, k: m.k, sc: m.sc, via: m.via } : null; }, varsFor, strayVar, varPath, sampleVars, fill, cat: () => ({ ASK, REQ_OF, CUST_TYPES, REQ_EL, VERBS, REQ_SOLO, MAKER_KEYS, verbs: (el, to) => verbsOf(el, to), types: (el, to) => typesOf(el, to), els: (d, to) => elsOf(d, to), reqName: (v, el, to) => reqName(v, el, to), modes: MODES }) } });
  // the system's rows: read when the page opens, read again on every change (this page's writes, another member's, the engine's — the
  // signal «autoreply» of 0223), and the numbers again when خدمة العملاء's channels change
  document.addEventListener('ib:autoreply', () => { hydrate(); if (P.current === 'autoreply') R(); });
  let chSig = '';
  document.addEventListener('ib:cs', () => { const was = chSig; liveChannels(); chSig = CHANNELS.map((c) => c.id + ':' + c.status + ':' + c.aud.join('+')).join('|'); if (chSig !== was && HYD) { hydrate(); if (P.current === 'autoreply') R(); } });
  if (AR() && AR().state() === 'ready') hydrate();

  // ------------------------------------------------------------------ «الإعدادات › التشغيل › الرد الآلي» (the card and its page)
  const baseSet = P.all().settings;
  if (baseSet) {
    let inAR = false;
    const ARS_TABS = [['general', 'عام'], ['channels', 'الأرقام والقنوات'], ['approval', 'الموافقة'], ['behavior', 'سلوك المحادثة'], ['unknown', 'اللي مالوش رد'], ['keywords', 'الكلمات المفتاحية'], ['team', 'الفريق'], ['quick', 'الردود السريعة'], ['templates', 'القوالب']];
    const ARS = { tab: 'general' };
    // the rows coming in (or another member's change) redraw the open settings page — never over a draft (hydrate keeps it); خدمة العملاء's
    // quick replies and numbers changing too; leaving it with changes not saved drops them (the system's settings again, said in a toast)
    document.addEventListener('ib:autoreply', () => { if (P.current === 'settings' && inAR) RS(); });
    let qSig = '';
    document.addEventListener('ib:cs', () => { if (P.current !== 'settings' || !inAR) return; const C = window.IBCS && window.IBCS.data;
      const s = JSON.stringify([((C && C.quick) || []).map((q) => [q.id, q.key, q.label, q.text]), ((C && C.templates) || []).map((t) => [t.id, t.name, t.active, t.body])]) + '|' + chSig; if (s !== qSig) { qSig = s; RS(); } });
    window.addEventListener('hashchange', () => { if (!ST.dirty || /^#settings-autoreply/.test(location.hash)) return; ST.dirty = false; hydrate(); K.toast('اتلغت التغييرات اللي ماتحفظتش في إعدادات «الرد الآلي»'); });
    const hours = (() => { const o = []; for (let x = 6 * 60; x <= 23 * 60 + 30; x += 30) { const v = String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); o.push({ value: v, label: K.t12(v) }); } o.push({ value: '00:00', label: K.t12('00:00') }); return o; })();
    const mark = () => { if (ST.dirty) return; ST.dirty = true; const n = document.querySelector('[data-ars-dirty]'); if (n) n.hidden = false; };
    const sw = (on, label, set) => h('button', { type: 'button', role: 'switch', class: 'sw', 'aria-checked': String(!!on), 'aria-label': label, onClick: () => { set(!on); mark(); RS(); } }, h('i'));
    const card = () => h('section', { class: 'card set-card', 'data-set-card': 'autoreply' },
      h('div', { class: 'set-card-h' }, h('span', { class: 'set-ic' }, Icon('bot')), h('h3', { class: 't-h5' }, 'الرد الآلي')),
      h('p', { class: 't-small help' }, 'المواعيد والأرقام والموافقة واللي مالوش رد والكلمات المفتاحية ورقم الفريق'), K.Tag(liveAll() ? 'success' : liveSome() ? 'gold' : 'neutral', liveAll() ? 'شغّال · من ' + K.t12(ST.from) + ' لـ ' + K.t12(ST.to) : liveSome() ? 'شغّال لـ«' + liveForText() + '» بس' : 'متوقف — مفيش إرسال'),
      h('span', { class: 'grow' }), Button({ iconEnd: 'chevL', label: 'تفاصيل', attrs: { 'aria-label': 'تفاصيل الرد الآلي', 'data-set-edit': 'autoreply' }, onClick: () => goSettings() }));
    // the switches (the admin's — Safwat 15 Dec «عايز باقي الرد الالي يشتغل و اقدر اوقفه و اشغله زي ما انا عايز»;
    // docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 3): the master one and one for each of العملاء · المبتكرين ·
    // الفريق, written at once (no «حفظ»). The row keeps what the engine reads — everybody = `live`, some = `liveFor` — and, turned
    // off, who was on (`liveLast`): the next «on» brings those back (nobody remembered = the three). On asks first; off is one press
    const liveRow = (list, last) => { const l = audList(list); const all = l.length === AUDS3.length; return Object.assign({ live: all, liveFor: all ? [] : l }, last ? { liveLast: audList(last) } : {}); };
    const liveAdmin = () => { const A = AR(); if (A && A.can().admin) return A; K.toast('الرد الآلي بيتشغّل ويتقفل من الأدمن بس', 'error'); RS(); return null; };
    const liveWrite = (A, list, last, say, tone) => write(A.saveSettings(liveRow(list, last)), () => { const r = liveRow(list, last); S.live = r.live; S.liveFor = r.liveFor; if (r.liveLast) S.liveLast = r.liveLast; K.toast(say, tone); R(); RS(); });
    const liveAsk = (A, list, fresh) => K.confirm({ title: 'تشغيل الرد الآلي لـ«' + audNames(fresh) + '»',
      text: 'من دلوقتي أي رسالة من «' + audNames(fresh) + '» ' + (fresh.every((a) => a === 'team') ? 'على أرقام الفريق هيترد عليها آليًا في أي وقت'
        : 'على الخطوط المعلّمة تحت النوع هيترد عليها آليًا في مواعيد الشغل' + (fresh.includes('team') ? ' (وأرقام الفريق في أي وقت)' : '')) + '. تقدر تقفله في أي وقت من نفس المفتاح.',
      okLabel: 'شغّل', onOk: () => liveWrite(A, list, null, 'الرد الآلي اشتغل لـ«' + audNames(list) + '»', 'success') });
    const liveSet = (v) => {
      const A = liveAdmin(); if (!A) return;
      if (!v) { const was = liveNow(); liveWrite(A, [], was, 'الرد الآلي اتقفل'); return; }
      const want = S.liveLast.length ? S.liveLast : AUDS3; liveAsk(A, want, want);
    };
    const audSet = (a, v) => {
      const A = liveAdmin(); if (!A) return; const now = liveNow();
      if (v) { liveAsk(A, now.concat(a), [a]); return; }
      const next = now.filter((x) => x !== a); liveWrite(A, next, next.length ? null : now, next.length ? 'الرد الآلي اتقفل لـ«' + TO[a] + '»' : 'الرد الآلي اتقفل');
    };
    const LIVE_WHERE = { customers: 'أرقام العملاء وماسنجر وإنستجرام', makers: 'أرقام المبتكرين', team: 'أرقام الفريق' };
    // the lines the reply goes out on (Safwat 22 Dec — «اختار الخطوط اللي يحصل منها الرد … مع امكانية اني اختار اكتر من خط»): under each
    // kind's switch its own numbers and channels, each with its own switch (`chans.<id>.on` — the draft the page's «حفظ» writes). The kind's
    // switch stays above them: closing it closes its numbers at once and opening it brings them back as they were. A number whose job is
    // «تنبيهات بس» (0283) shows locked with the reason — its job changes from «الربط بالمنصات»
    const chanLockWhy = (c, a) => (!audLive(a) ? TO[a] + ' مقفول من فوق' : jobLock(c) ? jobLock(c) + ' — شغله بيتغيّر من «الربط بالمنصات»' : '');
    // Safwat 22 Dec («يقدر يميز بين الارقام و القنوات»): a line says its kind on its own — the WhatsApp numbers in a group of their own
    // and the page's channels in another, each line with its platform's mark, its state as a chip, and how it is linked under the name
    const isWaCh = (c) => /^wa[1-9][0-9]?$/.test(c.id);
    const chanMeta = (c) => (isWaCh(c) ? (c.kind === 'Meta' ? 'رقم على Meta' : 'رقم بالـ QR') : c.comments ? 'التعليقات والردود عليها' : c.kind || '');
    const chanChip = (cls, text) => h('span', { class: 'ars-ch-chip ' + cls }, text);
    const liveChanRow = (c, a, adm) => { const st = chanSet(c); const why = chanLockWhy(c, a); const linked = c.status === 'connected';
      const row = K.Switch({ id: 'ars-ch-' + c.id, label: c.name, help: why || chanMeta(c), checked: !why && !!st.on, disabled: !adm || !!why,
        onChange: (v) => { st.on = v; mark(); RS(); } });
      row.classList.add('ars-ch-row'); row.setAttribute('data-ars-ch', c.id); if (why) row.setAttribute('data-ars-ch-why', jobLock(c) ? c.uses : 'aud');
      row.prepend(h('span', { class: 'ars-ch-ic', 'aria-hidden': 'true' }, pIcon(c.icon || 'msg', '')));
      const lab = row.querySelector('.sw-txt > label');
      if (lab) lab.after(h('span', { class: 'ars-ch-tags' }, jobLock(c) ? chanChip('lock', jobLock(c)) : null, chanChip(linked ? 'ok' : 'off', linked ? 'متصل' : 'مش مربوط')));
      return row; };
    const chanGroup = (title, list, a, adm) => (list.length ? h('div', { class: 'ars-ch-grp', 'data-ars-ch-grp': title },
      h('p', { class: 'ars-ch-h' }, h('span', null, title), h('span', { class: 'ars-ch-n' }, list.filter((c) => !chanLockWhy(c, a) && chanSet(c).on).length + ' / ' + list.length + ' شغّال')),
      ...list.map((c) => liveChanRow(c, a, adm))) : null);
    const liveSwitches = () => { const A = AR(); const adm = !!(A && A.can().admin);
      return [K.Switch({ id: 'ars-live', label: 'الرد الآلي شغّال', help: 'وهو مقفول مفيش أي رد بيتبعت لحد، حتى لو الرد نفسه «شغّال». التشغيل والقفل على طول من غير «حفظ».', checked: liveNow().length > 0, disabled: !adm, onChange: liveSet }),
        h('div', { class: 'ars-live-auds', role: 'group', 'aria-label': 'بيرد على مين', 'data-ars-live-auds': liveNow().join(' ') },
          h('p', { class: 't-small help ar-p' }, 'بيرد على مين — كل نوع بمفتاحه، وتحته الخطوط اللي الرد بيطلع منها (علّم اللي انت عايزه، واللي اتقفل مابيردش):'),
          ...AUDS3.map((a) => { const chs = CHANNELS.filter((c) => c.aud.includes(a));
            return h('div', { class: 'ars-live-aud', 'data-ars-live-aud': a },
              K.Switch({ id: 'ars-live-' + a, label: TO[a], help: LIVE_WHERE[a], checked: audLive(a), disabled: !adm, onChange: (v) => audSet(a, v) }),
              h('div', { class: 'ars-live-chans', 'data-ars-live-chans': a }, chs.length ? [chanGroup('أرقام واتساب', chs.filter(isWaCh), a, adm), chanGroup('قنوات الصفحة', chs.filter((c) => !isWaCh(c)), a, adm)].filter(Boolean)
                : h('p', { class: 't-small help ar-p' }, 'مفيش خطوط للنوع ده لسه — ضيف رقم من «الربط بالمنصات»'),
                a === 'team' && chs.length ? h('p', { class: 't-small help ar-p' }, 'المساعدين والموافقات بتوصل على أرقام الفريق في كل الأحوال — المفاتيح دي للرد الآلي بس.') : null)); })),
        h('p', { class: 't-small help ar-p', 'data-ars-chans-note': '' }, 'مفاتيح الأنواع بتتحفظ على طول، والخطوط بتتحفظ لما تدوس «حفظ» فوق. والرقم بيرد لما شغله يسمح (من «الربط بالمنصات») والمفتاح هنا يبقى شغّال.')]; };
    // «حفظ»: the settings row and the items that followed a default changed on this page (the approval's timeout / channels / after)
    let savingST = false;
    async function saveSettingsNow() {
      const A = AR(); if (savingST) return; if (!A || !A.can().admin) { K.toast('إعدادات الرد الآلي بتتحفظ من الأدمن بس', 'error'); return; }
      const by = new Map(A.rows().map((r) => [r.id, r])); const moved = RL.filter((it) => { const r = by.get(it.id); return r && specNow(it) !== specNow(itemOf(r)); });
      savingST = true; const r1 = await A.saveSettings(settingsRow());
      if (!r1 || !r1.ok) { savingST = false; if (r1 && r1.reason === 'stale') { ST.dirty = false; A.load({ quiet: true, force: true }); } failed(r1); RS(); return; }
      ST.dirty = false; if (moved.length) await saveFollowers(moved); savingST = false; hydrate();
      K.toast('اتحفظت إعدادات الرد الآلي' + (moved.length ? ' — واتغيّر معاها ' + moved.length + ' كانوا ماشيين على الافتراضي' : ''), 'success'); RS();
    }
    function settingsPage() {
      const dirty = h('span', { class: 'set-dirty t-small', 'data-ars-dirty': '', 'data-unsaved': '', hidden: !ST.dirty }, Icon('alert', 'sm'), ' تغييرات مش محفوظة');
      const save = Button({ type: 'brand', icon: 'check', label: 'حفظ', attrs: { 'data-ars-save': '' }, onClick: () => saveSettingsNow() });
      // «قواعد المحادثة» — a row for each group: its requests a day and the gap before the same reply again
      const convRulesSection = () => {
        const GROUP = { customers: ['users', 'العملاء', 'أرقام خدمة العملاء وماسنجر وإنستجرام'], makers: ['package', 'المبتكرين', 'أرقام المبتكرين'], team: ['briefcase', 'الفريق', 'أرقام الفريق'] };
        const cell = (a, k, unit, label) => h('label', { class: 'ars-rule-in' }, h('span', { class: 'sr-only' }, label + ' — ' + GROUP[a][1]),
          h('input', { class: 'input', id: 'ars-rule-' + a + '-' + k, type: 'text', inputmode: 'numeric', dir: 'ltr', value: String(ST.rules[a][k]), 'aria-describedby': 'ars-rules-help',
            onInput: (e) => { ST.rules[a][k] = e.target.value.replace(/[^0-9]/g, '').slice(0, 3); if (e.target.value !== ST.rules[a][k]) e.target.value = ST.rules[a][k]; const n = document.querySelector('[data-ars-rule-sum="' + a + '"]'); if (n) n.textContent = sum(a); mark(); } }),
          h('span', { class: 'ars-rule-unit' }, unit));
        const sum = (a) => { const r = { req: ruleNum(ST.rules[a].req, 5, RULE_MAX.req), rep: ruleNum(ST.rules[a].rep, 10, RULE_MAX.rep) };
          return (r.req ? 'لحد ' + r.req + (r.req === 1 ? ' طلب' : r.req <= 10 ? ' طلبات' : ' طلب') + ' في اليوم' : 'طلبات من غير حد') + ' · ' + (r.rep ? 'نفس الرد مرة كل ' + r.rep + ' دقيقة' : 'نفس الرد من غير فاصل'); };
        return K.Section('قواعد المحادثة', [
          h('p', { class: 't-small help ar-p' }, 'قواعد لكل مجموعة لوحدها — بتمنع إن حد يفتح طلبات كتير ورا بعض أو ياخد نفس الرد مرتين في وقت قريب.'),
          h('div', { class: 'ars-rules', role: 'table', 'aria-label': 'قواعد المحادثة', 'data-ars-rules': '' },
            h('div', { class: 'ars-rules-head', role: 'row' }, h('span', { role: 'columnheader' }, 'المجموعة'), h('span', { role: 'columnheader' }, 'أقصى طلبات في اليوم'), h('span', { role: 'columnheader' }, 'نفس الرد تاني بعد')),
            ...RULE_AUDS.map((a) => h('div', { class: 'ars-rules-row', role: 'row', 'data-ars-rule': a },
              h('div', { class: 'ars-rule-who', role: 'rowheader' }, h('span', { class: 'ars-rule-ic' }, Icon(GROUP[a][0], 'sm')), h('span', null, h('b', null, GROUP[a][1]), h('span', { class: 't-small help' }, GROUP[a][2]), h('span', { class: 't-small ars-rule-sum', 'data-ars-rule-sum': a }, sum(a)))),
              h('div', { role: 'cell', 'data-l': 'أقصى طلبات في اليوم' }, cell(a, 'req', 'طلب', 'أقصى طلبات في اليوم')),
              h('div', { role: 'cell', 'data-l': 'نفس الرد تاني بعد' }, cell(a, 'rep', 'دقيقة', 'نفس الرد تاني بعد'))))),
          h('p', { class: 't-small help ar-p', id: 'ars-rules-help' }, '0 = من غير حد. اللي بعد حد الطلبات بيتقال له إن الفريق هيكمّل معاه ورسالته بتفضل في صندوق الرسايل، ونفس الرد في الوقت ده مابيتبعتش تاني والمحادثة بتفضل للفريق. الطلبات لحد ' + RULE_MAX.req + ' والدقايق لحد ' + RULE_MAX.rep + '.')],
          null, { th: false });
      };
      const txt = (id, label, key, o = {}) => U.TextInput(Object.assign({ id, label, value: String(ST[key]), inputmode: 'numeric', dir: 'ltr', onInput: (v) => { ST[key] = v; mark(); } }, o));
      const linkCell = (c) => { const wa = /^wa/.test(c.id); const meta = wa && c.kind === 'Meta';
        const line = wa ? (meta ? 'برّه الـ 24 ساعة: بقالب وبفلوس' : 'برّه الـ 24 ساعة: ببلاش من غير قالب') : c.comments ? '' : 'جوه الـ 24 ساعة بس';
        const out = meta && c.status === 'connected' ? outside24(c.aud[0]) : 0; const tr = out ? tplReady(c.aud[0]) : null;
        return h('div', { class: 'ar-link', 'data-ar-link': c.id }, h('span', { class: 't-small' }, c.kind), line ? h('span', { class: 't-small help ar-out24', 'data-ar-out24': meta ? 'meta' : wa ? 'qr' : 'page' }, line) : null,
          tr ? h('span', Object.assign({ class: 'ar-tpl', 'data-ar-tpl': tr.ok ? 'ok' : 'miss', title: out + ' طلب موافقة بيروح على الواتساب — لعضو ماكلّمش الرقم في آخر 24 ساعة بيتبعت بقالب' + (tr.ok ? '' : ' · لسه ماتوافقش عليه من Meta: ' + tr.miss.join('، ')) }), K.Tag(tr.ok ? 'success' : 'orange', tr.ok ? 'القالب جاهز' : 'القالب مش جاهز')) : null); };
      const chRows = CHANNELS.map((c) => { const s = chanSet(c); const linked = c.status === 'connected';
        return [h('span', { class: 'ar-chname' }, Icon(c.icon, 'sm'), h('b', null, c.name)), h('span', { class: 'ar-auds' }, c.aud.map((a) => K.Tag(a === 'customers' ? 'brand' : a === 'makers' ? 'gold' : 'info', TO[a]))), linkCell(c),
          K.Tag(linked ? 'success' : 'orange', linked ? 'متصل' : 'مش مربوط'),
          /^wa/.test(c.id) ? h('label', { class: 'input ar-cap' }, h('input', { id: 'ars-cap-' + c.id, type: 'text', inputmode: 'numeric', dir: 'ltr', value: s.cap, 'aria-label': 'الحد في اليوم — ' + c.name, onInput: (e) => { s.cap = e.target.value; mark(); } })) : h('span', { class: 't-small help' }, 'حسب Meta')]; });
      const kw = h('div', { class: 'nr-roles ar-kws' }, ST.handoff.map((k, i) => h('span', { class: 'nr-role' }, k, h('button', { type: 'button', class: 'x', 'aria-label': 'شيل ' + k, onClick: () => { ST.handoff.splice(i, 1); mark(); RS(); } }, '×'))));
      const kwIn = U.TextInput({ id: 'ars-handoff', label: 'ضيف كلمة', placeholder: 'اكتب كلمة ودوس Enter', onInput: () => {} });
      kwIn.querySelector('input').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); const v = e.target.value.trim(); if (v && !ST.handoff.includes(v)) { ST.handoff.push(v); mark(); RS(); focusBack('ars-handoff'); } });
      const tabs = K.MainTabs({ items: ARS_TABS.map(([id, label]) => ({ id: 'ars-' + id, label })), active: 'ars-' + ARS.tab, label: 'إعدادات الرد الآلي',
        onChange: (id) => { ARS.tab = id.slice(4); try { history.replaceState(null, '', '#settings-autoreply' + (ARS.tab === 'general' ? '' : '-' + ARS.tab)); } catch (e) { /* */ } RS(); } });
      tabs.setAttribute('data-ars-tabs', ''); tabs.querySelectorAll('[role=tab]').forEach((b, k) => b.setAttribute('data-ars-tab', ARS_TABS[k][0]));
      setTimeout(() => { const on = tabs.querySelector('[aria-selected=true]'); const bar = on && on.parentElement; if (bar && bar.scrollWidth > bar.clientWidth) on.scrollIntoView({ block: 'nearest', inline: 'center' }); });
      const SEC = {
        general: () => [K.Section('التشغيل', [...liveSwitches(),
            liveSome() ? tagged('data-ars-live-some', U.InlineNote({ children: 'شغّال لـ«' + liveForText() + '» بس — الردود بتتبعت لهم على أرقامهم، و«' + liveRestText() + '» من غير أي رد.' })) : liveAll() ? U.InlineNote({ children: 'شغّال — الردود بتتبعت على الخطوط المعلّمة تحت كل نوع.' }) : U.InlineNote({ kind: 'warning', children: 'متوقف — مفيش رسالة آلية بتطلع لأي حد دلوقتي.' })], null, { th: false }),
          K.Section('مواعيد الشغل', [h('div', { class: 'nr-grid2' }, U.Select({ id: 'ars-from', label: 'من', value: ST.from, search: false, options: hours, onChange: (v) => { ST.from = v; mark(); } }), U.Select({ id: 'ars-to', label: 'لحد', value: ST.to, search: false, options: hours, onChange: (v) => { ST.to = v; mark(); } })),
            U.Select({ id: 'ars-outside', label: 'برّه المواعيد', value: ST.outside, search: false, options: [{ value: 'note', label: 'يبعت سطر «هنرد عليك الصبح» والباقي يستنى' }, { value: 'normal', label: 'يرد عادي' }, { value: 'off', label: 'مايردش خالص لحد الصبح' }], onChange: (v) => { ST.outside = v; mark(); RS(); } }),
            ST.outside === 'note' ? U.Textarea({ id: 'ars-outside-text', label: 'سطر برّه المواعيد', rows: 2, value: ST.outsideText, maxlength: 300, onInput: (v) => { ST.outsideText = v; mark(); } }) : null,
            h('p', { class: 't-small help ar-p' }, 'المواعيد للعملاء والمبتكرين — رقم الفريق بيرد في أي وقت.')], null, { th: false, sub: 'بتوقيت القاهرة' }),
          // phase 4 decision 23: {طرق_الدفع} in the customers' answers — the admin's own words; empty = those answers go to customer service
          K.Section('ردود العملاء من السيستم', [U.Textarea({ id: 'ars-pay', label: 'طرق الدفع للعملاء', rows: 2, value: ST.payMethods, maxlength: 300,
              placeholder: 'مثلًا: إنستاباي · فودافون كاش · الدفع عند الاستلام', onInput: (v) => { ST.payMethods = v; mark(); } }),
            h('p', { class: 't-small help ar-p' }, 'دي اللي بتتكتب مكان {طرق_الدفع} في رد «طريقة الدفع» و«حالة تأكيد الأوردر». فاضية = الاستفسارين دول بيتحوّلوا لخدمة العملاء.')], null, { th: false })],
        channels: () => [K.Section('الأرقام والقنوات', [U.Table({ cls: 'ar-chtable', headers: ['القناة', 'النوع', 'الربط', 'الحالة', 'الحد في اليوم'], rows: chRows }),
            h('p', { class: 't-small help ar-p' }, 'مين فيهم يرد آليًا بتختاره من «التشغيل» — تحت كل نوع خطوطه. كل رقم بيرد لنوعه بس: أرقام العملاء للعملاء، وأرقام المبتكرين للمبتكرين، ورقم الفريق للمساعدين والموافقات. ورسايل الصفحة لأي حد السيستم عارفه بحسابه المربوط، والتعليقات للعملاء بس. إضافة رقم أو ربط منصة من «الربط بالمنصات».'),
            h('p', { class: 't-small help ar-p', 'data-ar-out24-note': '' }, 'رقم على Meta: رسالة لحد ماكتبلناش في آخر 24 ساعة لازم تبقى قالب متوافق عليه من Meta، وكل رسالة منها بفلوس — والسيستم بيختار القالب لوحده، وعلامة القالب بتظهر جنب الرقم لما يبقى فيه حاجة شغّالة هتبعت عليه برّه الـ 24 ساعة. رقم بالـ QR: بيبعت عادي في أي وقت ببلاش، بحد يومي وفاصل بين الرسايل.'), platSoon()],
            Button({ size: 'sm', icon: 'link', label: 'الربط بالمنصات', onClick: () => { location.hash = '#settings-integrations'; } }), { th: false })],
        approval: () => { const defPills = (id, label, list, on, set, icons) => h('div', { class: 'arx-field', 'data-ars-pills': id }, h('span', { class: 'arx-label', id: id + '-l' }, label),
            h('div', { class: 'arx-roles arx-picks', role: 'group', 'aria-labelledby': id + '-l' }, list.map((x) => { const sel = on.includes(x[0]);
              return h('button', { type: 'button', id: id + '-' + x[0], class: 'arx-role' + (sel ? ' on' : ''), 'aria-pressed': sel ? 'true' : 'false', title: x[3] || x[2], onClick: () => { const nx = sel ? on.filter((y) => y !== x[0]) : list.map((z) => z[0]).filter((k) => k === x[0] || on.includes(k)); if (icons && !nx.length) return; set(nx); mark(); RS(); } },
                h('span', { class: 'arx-role-ok', 'aria-hidden': 'true' }, sel ? Icon('check', 'sm') : null), icons ? Icon(x[2], 'sm') : null, h('span', null, x[1])); })));
          // v22b (Safwat 5 Dec — «خلي دول زي ما هما بس قابلين للتعديل»): each default keeps its words and «الافتراضي» («متعدّل» once it
          // differs from the agreed one) — «تعديل» opens it
          const POLICY = { time: 'time', customers: 'customers', makers: 'makers', teamReq: 'team-req', teamAsk: 'team-ask', scope: 'team' };
          const defRow = (key) => { const [title, help, sub] = defText(key); const same = defSame(key);
            return h('div', { class: 'set-row ars-def', 'data-ars-policy': POLICY[key], 'data-ars-def': same ? 'same' : 'changed' },
              h('div', { class: 'ars-def-t' }, h('b', null, title), h('div', { class: 't-small help' }, help), sub ? h('div', { class: 't-small ars-def-sub' }, Icon('clock', 'sm'), h('span', null, sub)) : null),
              h('div', { class: 'ars-def-act' }, K.Tag(same ? 'brand' : 'orange', same ? 'الافتراضي' : 'متعدّل'),
                Button({ size: 'sm', icon: 'edit', label: 'تعديل', attrs: { 'data-ars-def-edit': key, 'aria-label': 'تعديل — ' + title }, onClick: () => defEdit(key) }))); };
          return [K.Section('الافتراضي للعملاء والمبتكرين', [
            h('p', { class: 't-small help ar-p', 'data-ars-choice': '' }, 'كل رد أو استفسار أو طلب بيختار «وقت الإرسال» و«الموافقة» (الدور والمستوى والمهلة واللي بيحصل بعدها) من «الإرسال والموافقة» في البوب أب بتاعه — ودول اللي الجديد بيبدأ عليهم، واللي لسه على الافتراضي بيتغيّر معاهم:'),
            defRow('time'), defRow('customers'), defRow('makers'),
            h('div', { class: 'nr-grid2' }, U.Select({ id: 'ars-timeout', label: 'المهلة', value: ST.timeout, search: false, options: ['5', '10', '15', '30', '60'].map((x) => ({ value: x, label: x + ' دقيقة' })), onChange: (v) => { defFollow(() => { ST.timeout = v; }); mark(); } }),
              defPills('ars-ch', 'القنوات (الافتراضي)', APPR_CH, APPR_CH_DEF, (v) => { defFollow(() => { APPR_CH_DEF = v; }); }, true)),
            h('div', { 'data-ars-after': '' }, defPills('ars-ev', 'بعد المهلة (الافتراضي)', AFTER_EV, AFTER_DEF, (v) => { defFollow(() => { AFTER_DEF = v; }); }),
              h('p', { class: 't-small help ar-p' }, 'لو محدش وافق في المهلة: ' + afterHint(null, AFTER_DEF) + '. ده اللي الجديد بيبدأ عليه — وكل رد أو طلب بيختار بتاعه من «الموافقة» (أكتر من حدث وأكتر من قناة). والفريق من «الطلبات» تحت.'))], null, { th: false }),
          K.Section('الافتراضي للفريق', [defRow('teamReq'), defRow('teamAsk'), defRow('scope')], null, { th: false })]; },
        behavior: () => [K.Section('الإرسال', [h('div', { class: 'nr-grid2' }, txt('ars-gap-min', 'الفاصل بين الرسايل — من (ثانية)', 'gapMin'), txt('ars-gap-max', 'لحد (ثانية)', 'gapMax')),
            // 15 Dec (2026-12-15-autoreply-burst.md): the wait comes before the reply is decided — a run of messages gets one reply
            h('p', { class: 't-small help ar-p' }, 'السيستم بيستنى الفاصل ده قبل ما يرد — زي ما الإنسان بيكتب. ولو الشخص كتب تاني في الثواني دي، بيستنى لما يخلّص ويرد مرة واحدة على كل اللي كتبه. والحد اليومي لكل رقم في «الأرقام والقنوات».')], null, { th: false }),
          K.Section('سلوك المحادثة', [h('div', { class: 'nr-grid2' }, txt('ars-silence', 'السيستم يسكت بعد رد الموظف (ساعات)', 'silenceH'), txt('ars-chain', 'أقصى ردود آلية ورا بعض من غير ما الشخص يكتب', 'maxChain')),
            h('div', { class: 'ar-handoff' }, h('b', null, 'كلمات «عايز أكلم حد»'), h('span', { class: 't-small help' }, 'أي واحدة منهم بتبعت رسالة التحويل والمحادثة لعضو الفريق المختص على طول.'), kw, kwIn)], null, { th: false }),
          convRulesSection(),
          K.Section('الفويس والصور', [K.Switch({ id: 'ars-voice', label: 'الفويس يتحوّل لكلام مكتوب', help: 'بالذكاء الاصطناعي، وبعدها يكمّل بنفس الكلمات والردود. لو مافهمش يمشي زي «اللي مالوش رد».', checked: ST.voice, onChange: (v) => { ST.voice = v; mark(); RS(); } }),
            K.Switch({ id: 'ars-image', label: 'الصورة تدوّر على المنتج', help: 'يلاقي المنتج من الصورة ويجاوب عنه. لو مالقاهوش يسأل عن اسمه. ومن عضو على رقم الفريق بتبدأ «إضافة منتجات».', checked: ST.image, onChange: (v) => { ST.image = v; mark(); RS(); } })], null, { th: false })],
        unknown: () => unknownSettings(),
        keywords: () => keywordSettings(),
        team: () => [teamSettings()],
        quick: () => [K.Section('الردود السريعة', [quickTable(),
            h('p', { class: 't-small help ar-p' }, 'للفريق في صندوق الرسايل — بتتكتب بـ «/» في خانة الرد.')],
            Button({ size: 'sm', icon: 'plus', label: 'رد سريع', attrs: { class: 'btn sm ar-add' }, onClick: () => quickForm() }), { th: false })],
        // «القوالب» = خدمة العملاء's message templates (cs_templates — the composer's «قالب» and a campaign's Meta template): their editor
        // is the cs page's own (api.templates), drawn here
        templates: () => { const api = (P.all().cs || {}).api; const may = !!(AR() && AR().can().manage);
          return [K.Section('قوالب الرسايل', [api && api.templates ? api.templates(RS) : K.Empty('مش متاحة', 'صفحة خدمة العملاء مش محمّلة.'),
            h('p', { class: 't-small help ar-p' }, 'القالب بيتبعت من خانة الرد بزرار «قالب»، أو من حملة — واسم قالب Meta المعتمد للرسالة برّه الـ 24 ساعة على واتساب 1.')],
            may && api && api.templateAdd ? Button({ size: 'sm', icon: 'plus', label: 'قالب جديد', attrs: { class: 'btn sm ar-add', 'data-ars-tpl-add': '' }, onClick: () => api.templateAdd(RS) }) : null, { th: false })]; },
      };
      const open = SEC[ARS.tab] ? ARS.tab : 'general';
      // the page opened by its own link (no visit to «الرد الآلي» first): the server's rows and row «ar» read before anything shows — a
      // «حفظ» over the page's defaults would write them over the real settings
      const A = AR(); if (A && A.state() === 'idle') A.load();
      const wait = !A || !A.can().view ? K.Empty('مش مسموح', 'إعدادات الرد الآلي بتتشاف بصلاحية «خدمة العملاء».')
        : A.missing && A.missing() ? U.InlineNote({ kind: 'warning', children: 'الرد الآلي لسه ماتجهّزش على السيستم — جداوله بتتعمل مع تحديث الداتابيز (0222 و0223).' })
        : !HYD ? (A.state() === 'error' ? U.InlineNote({ kind: 'error', children: 'ماقدرناش نقرا إعدادات الرد الآلي — جرّب تاني.', action: Button({ size: 'sm', label: 'جرّب تاني', onClick: () => A.load({ force: true }) }) }) : U.InlineNote({ children: 'بنحمّل إعدادات الرد الآلي…' })) : null;
      return [h('div', { class: 'set-wrap ar-set', 'data-set-wrap': 'autoreply' },
        h('div', { class: 'set-back' }, Button({ type: 'text', size: 'sm', icon: 'chevR', label: 'رجوع للإعدادات', attrs: { 'data-set-back': '' }, onClick: () => { location.hash = '#settings'; setTimeout(() => { const b = document.querySelector('[data-set-jump-to="التشغيل"]'); if (b && b.getAttribute('aria-selected') !== 'true') b.click(); }, 60); } })),
        K.PageHead('الرد الآلي', 'الحاجات اللي بتسري على كل الردود: التشغيل · الأرقام والقنوات · الموافقة · سلوك المحادثة · اللي مالوش رد · الكلمات المفتاحية · الفريق · الردود السريعة', wait ? [] : [dirty, save]),
        wait ? null : tabs,
        wait || h('div', { class: 'set-body set-page', role: 'tabpanel', 'data-ars-panel': open, 'data-no-tq': '', 'data-no-cols': '' }, SEC[open]()))];
    }
    // «اللي مالوش رد» (Safwat 5 Dec — «يقول للعميل رسالة تحويلية … و يبعت لرقم عضو الفريق المختص»; 24 Dec — «اللي ما يتفهمش يروح لكلود و هو يضيفوا
    // لوحدوا»: the customers' only, at once, a day's money at most — 2026-12-23-autoreply-customers.md decisions 21–31)
    const spent = { at: 0, v: null }; // what today cost — the admin's to see, asked for once a minute at most
    function spentLine() {
      const A = AR(); if (!A || !A.can().admin || !A.brainSpent) return null;
      if (Date.now() - spent.at > 60000) { spent.at = Date.now(); A.brainSpent().then((v) => { if (v !== spent.v) { spent.v = v; RS(); } }); }
      return spent.v == null ? null : h('p', { class: 't-small help ar-p', 'data-ars-spent': '' }, 'صرف النهارده: ', h('b', null, h('bdi', null, spent.v.toFixed(2))), ' من ', h('bdi', null, String(ST.unk.day)), ' دولار.');
    }
    const noClaude = () => { const S0 = window.IBSettings; return !!(S0 && S0.brainsReady && S0.brainsReady() && !S0.textBrains().some((b) => b.id === 'claude')); };
    const DAYS = [['0.5', 'نص دولار — حوالي 10 رسايل'], ['1', 'دولار — حوالي 20 رسالة'], ['2', '2 دولار — حوالي 45 رسالة'], ['5', '5 دولار — حوالي 110 رسالة']];
    const dayOpts = () => DAYS.concat(DAYS.some((x) => x[0] === ST.unk.day) ? [] : [[ST.unk.day, ST.unk.day + ' دولار']]).map(([value, label]) => ({ value, label }));
    function unknownSettings() {
      const steps = h('ol', { class: 'ar-unk-steps', 'data-ars-unk-steps': '' },
        h('li', null, h('b', null, 'المساعد المسؤول بيفهمها'), h('span', { class: 't-small help' }, 'الفريق «' + LEAD.team + '» · العملاء «' + LEAD.customers + '» · المبتكرين «' + LEAD.makers + '» — بقواعده وكلماته، ولو فهمها بيرد.')),
        h('li', null, h('b', null, 'لو مافهمش رسالة عميل أو مش متأكد منها: Claude بيقراها'), h('span', { class: 't-small help', 'data-ars-brain-step': ST.unk.ext ? 'on' : 'off' }, ST.unk.ext ? 'على طول، قبل أي حد: لو يقصد رد أو استفسار أو طلب عندنا السيستم بيكمّل منه، ولو إجابته في كلامنا بيكتبها منه هو بس — من غير سعر ولا وعد من عنده. مابياخدش اسم ولا تليفون ولا عنوان.' : 'مقفول — رسالة العميل بتمشي للخطوة اللي بعدها.')),
        h('li', null, h('b', null, 'لو برضه مافهمش: بيسأله بالاختيارات'), h('span', { class: 't-small help' }, 'العميل: لو كلامه قريب من حاجة معروفة بيسأله «قصدك: …؟» مرة. المبتكر والعضو: «أسأل عن حاجة» · «أطلب حاجة» · «أكلّم حد» — ويمشي معاه بالاختيارات («الاستفسار العام» و«الطلب العام» في كل تاب) لحد ما يفهم.')),
        h('li', null, h('b', null, 'وفي الآخر: الفريق'), h('span', { class: 't-small help' }, 'العميل: «' + AM.LINES.got[0] + '» — مرة واحدة، والفريق المختص بيتبلّغ، والمحادثة بتفضل مفتوحة فلو كتب سؤال بيترد عليه. المبتكر: رسالة التحويل والمحادثة لعضو الفريق المختص على رقمه وفي الجرس. الفريق: الموظف سؤاله لمدير دوره، والمدير سؤاله لـ «' + ST.unk.to.team[0] + '».')),
        h('li', null, h('b', null, 'السيستم بيتعلّم منها'), h('span', { class: 't-small help' }, (ST.unk.ext ? (ST.unk.learn ? 'اللي Claude عرفه بيتضاف لوحده فالمرة الجاية السيستم يرد من غيره، وتقدر تراجعه في «السيستم اتعلّم». ' : 'اللي Claude عرفه بيستنى «ضيف» في «السيستم اتعلّم». ') : '') + 'ورد الفريق على سؤال مالوش رد بيبقى اقتراح بيستنى «ضيف»؛ واللي بتشيله مابيتقترحش تاني. ورد المدير على سؤال عضو بيتسجّل لدوره.')));
      const toRows = ['team', 'customers', 'makers'].map((to) => { const v = ST.unk.to[to];
        if (to === 'team') return [h('b', null, TO[to]), h('p', { class: 't-small help ar-unk-team', 'data-ars-unk-team': '' }, 'الموظف ← مدير دوره هو · المدير ← «' + v[0] + '»')];
        return [h('b', null, TO[to]), U.Select({ id: 'ars-unk-role-' + to, label: 'الدور — ' + TO[to], value: v[0], options: ROLES.map((x) => ({ value: x, label: x })), onChange: (x) => { v[0] = x; mark(); } }),
          U.Select({ id: 'ars-unk-lvl-' + to, label: 'المستوى — ' + TO[to], value: v[1], search: false, options: LEVELS.map(([k, n]) => ({ value: k, label: n })), onChange: (x) => { v[1] = x; mark(); } })]; });
      return [K.Section('بيحصل إيه في الرسالة اللي مالهاش كلمة مفتاحية', [steps], null, { th: false }),
        K.Section('رسالة التحويل', [U.Textarea({ id: 'ars-unk-text', label: 'بالعربي', rows: 2, value: ST.unk.text, maxlength: 300, onInput: (v) => { ST.unk.text = v; mark(); } }),
          (() => { const b = U.Textarea({ id: 'ars-unk-texten', label: 'بالإنجليزي — لو الرسالة جت إنجليزي', rows: 2, value: ST.unk.textEn, maxlength: 300, onInput: (v) => { ST.unk.textEn = v; mark(); } }); const ta = b.querySelector('textarea'); if (ta) ta.setAttribute('dir', 'ltr'); return b; })(),
          h('p', { class: 't-small help ar-p' }, 'بتتبعت لأي حد يكتب «عايز أكلم حد»، وللمبتكر لما السيستم مايفهمش رسالته.')], null, { th: false }),
        K.Section('بتوصل لمين', [h('div', { class: 'ar-unk-to', 'data-ars-unk-to': '' }, toRows.map((row) => h('div', { class: 'ar-unk-row' }, row))),
          h('p', { class: 't-small help ar-p' }, 'على رقم الفريق وفي الجرس — نفس قواعد «المستلم» و«المستوى» في التنبيهات. والعضو لازم رقمه يبقى في ملفه.')], null, { th: false }),
        K.Section('المساعد الخارجي', [K.Switch({ id: 'ars-ext', label: 'Claude يقرا رسالة العميل اللي السيستم مافهمهاش', help: 'وكمان اللي لقى فيها كلمة واحدة ومش متأكد. بيرد من ردودنا إحنا بس وبيعلّم السيستم. للعملاء بس — المبتكرين والفريق من غيره.', checked: ST.unk.ext, onChange: (v) => { ST.unk.ext = v; mark(); RS(); } }),
          ST.unk.ext && noClaude() ? U.InlineNote({ kind: 'warning', children: 'مفتاح Claude مش مربوط دلوقتي — اربطه من «الإعدادات › الربط بالمنصات»، ولحد ساعتها الرسايل بتمشي من غيره.' }) : null,
          ST.unk.ext ? h('div', { class: 'nr-grid2' }, U.Select({ id: 'ars-ext-day', label: 'الحد في اليوم', value: ST.unk.day, search: false, options: dayOpts(), onChange: (v) => { ST.unk.day = v; mark(); RS(); } })) : null,
          ST.unk.ext ? K.Switch({ id: 'ars-ext-learn', label: 'يضيف اللي اتعلّمه لوحده', help: 'كلام العميل بيبقى كلمة على ردّه، والإجابة الجديدة بتبقى رد — لحد 5 ردود في اليوم. لو مقفول كله بيستنى «ضيف».', checked: ST.unk.learn, onChange: (v) => { ST.unk.learn = v; mark(); RS(); } }) : null,
          ST.unk.ext ? spentLine() : null,
          ST.unk.ext ? h('p', { class: 't-small help ar-p' }, 'لما الحد يخلص الرسايل بتمشي من غيره لحد بكرة. ونص الحد بالكتير بيروح لقراية ردود الفريق.') : null], null, { th: false })];
    }
    // «الكلمات المفتاحية» (Safwat — the general keywords every assistant reads, in Arabic and English, in the system and on WhatsApp)
    function keywordSettings() {
      const rows = ST.dict.map((d, i) => [h('b', null, d[0]), d[1], h('span', { dir: 'ltr' }, d[2]), IconButton({ icon: 'trash', label: 'شيل «' + d[0] + '»', onClick: () => { ST.dict.splice(i, 1); mark(); RS(); } })]);
      return [K.Section('قاموس الكلمات العامة', [U.Table({ cls: 'ar-dict', headers: ['كلمة السيستم', 'بالعربي', 'بالإنجليزي', ''], rows }),
          h('p', { class: 't-small help ar-p' }, 'الناس بتقول الحاجة بأكتر من طريقة: كل سطر بيعلّم كل المساعدين إن الكلمات دي معناها «كلمة السيستم» — في السيستم نفسه وعلى الواتساب. وكل رد واستفسار وطلب ليه كلماته الخاصة في الفورم بتاعه.')],
          Button({ size: 'sm', icon: 'plus', label: 'كلمة', attrs: { class: 'btn sm ar-add', 'data-ars-dict-add': '' }, onClick: dictForm }), { th: false }),
        K.Section('اللغة', [K.Switch({ id: 'ars-lang', label: 'الرد بلغة الرسالة', help: 'رسالة بالإنجليزي بياخد ردها الإنجليزي المكتوب، ولو مفيش بيترجمه المساعد وقت الإرسال.', checked: ST.lang, onChange: (v) => { ST.lang = v; mark(); RS(); } })], null, { th: false })];
    }
    function dictForm() {
      K.form({ title: 'كلمة جديدة في القاموس', values: { w: '', ar: '', en: '' }, submitLabel: 'ضيف',
        fields: (f, e, set) => [K.field.text('w', 'كلمة السيستم', f, e, set, { required: true, help: 'زي: أوردر · مبتكر · الشحن' }), K.field.text('ar', 'بالعربي', f, e, set, { help: 'بفاصلة بين كل كلمة' }), K.field.text('en', 'بالإنجليزي', f, e, set, { help: 'Separated by commas' })],
        validate: (f) => Object.assign(K.req(f, ['w']), f.ar.trim() || f.en.trim() ? {} : { ar: 'اكتب كلمة واحدة على الأقل بالعربي أو الإنجليزي' }),
        submit: (f) => { const split = (s) => s.split(/[,،]/).map((x) => x.trim()).filter(Boolean).join(' · '); ST.dict.push([f.w.trim(), split(f.ar), split(f.en)]); mark(); K.toast('اتضافت «' + f.w.trim() + '» للقاموس', 'success'); RS(); } });
    }
    // «الفريق»: the team's number, who asks the assistants on it, which assistants answer, and the fixed rules of a request on WhatsApp
    function teamSettings() {
      const nums = CHANNELS.filter((c) => c.plat === 'whatsapp' && c.aud.includes('team'));
      const roleChip = (w, i) => h('span', { class: 'nr-role' }, w[0] + ' · ' + levelName(w[1]), h('button', { type: 'button', class: 'x', 'aria-label': 'شيل ' + w[0], disabled: TEAM.who.length < 2 ? '' : false, onClick: () => { TEAM.who.splice(i, 1); mark(); RS(); } }, '×'));
      const rule = (title, text, key) => h('div', { class: 'set-row' + (key ? ' ars-def' : ''), 'data-ars-team-rule': key || 'fixed' }, h('div', { class: key ? 'ars-def-t' : null }, h('b', null, title), h('div', { class: 't-small help' }, text)),
        key ? h('div', { class: 'ars-def-act' }, K.Tag(defSame(key) ? 'brand' : 'orange', defSame(key) ? 'الافتراضي' : 'متعدّل'), Button({ size: 'sm', icon: 'edit', label: 'تعديل', attrs: { 'data-ars-def-edit': key, 'aria-label': 'تعديل — ' + title }, onClick: () => defEdit(key) })) : K.Tag('neutral', 'ثابت'));
      const sc = DEF.scope; const tr = DEF.teamReq; const outSay = String(sc.text || '').split('{العضو}').join('‹العضو›') + (sc.offer ? ' تحب أفتح طلب لفريق ‹…›؟' : '');
      const main = h('div', { class: 'ar-team-main' },
        K.Section('رقم الفريق', nums.map((num) => h('div', { class: 'set-row' }, h('div', null, h('b', null, num.name), h('div', { class: 't-small help' }, 'نفس رقم تنبيهات الفريق على الواتساب — العضو بيكتب، والمساعد صاحب الطلب بيرد عليه بصلاحياته هو.')),
          K.Tag(num.status === 'connected' ? 'success' : 'orange', num.status === 'connected' ? 'متصل · ' + num.kind : 'مش مربوط لسه'))),
          Button({ size: 'sm', icon: 'link', label: 'الربط بالمنصات', onClick: () => { location.hash = '#settings-integrations'; } }), { th: false }),
        K.Section('مين يطلب من المساعدين', [h('div', { class: 'nr-roles ar-who', 'data-ars-who': '' }, TEAM.who.map(roleChip), h('button', { type: 'button', class: 'nr-role-add', 'aria-label': 'ضيف دور', title: 'ضيف دور', onClick: () => whoAdd(() => { mark(); RS(); }) }, Icon('plus', 'sm'))),
          h('p', { class: 't-small help ar-p' }, 'بالدور والمستوى زي «صلاحية الطلبات الذكية». العضو لازم رقمه يبقى في ملفه، وأي رقم تاني بيوصله «الرقم ده لفريق إبتكر بس».')], null, { th: false }),
        K.Section('المساعدين اللي بيجاوبوا', TEAM.agents.map((a, i) => K.Switch({ id: 'ars-ag-' + i, label: a.n, help: a.d + (a.fixed ? ' — دايمًا شغّال' : ''), checked: a.on, disabled: a.fixed, onChange: (v) => { a.on = v; mark(); RS(); } })), null, { th: false, sub: 'الطلب بيروح للمساعد صاحب العنصر — والمتوقف مابيجاوبش' }),
        K.Section('قواعد ثابتة', [rule('بيجاوب بصلاحيات العضو نفسه', 'اللي العضو مايشوفهوش في السيستم (التليفونات، المرتبات، العمولات) مايوصلهوش على واتساب، واللي مش من شغل دوره بيوصله «' + outSay + '»' + (sc.offer ? ' بزرار «افتح طلب لـ ‹…›»' : '') + ' — الكلام من «كل واحد على قد دوره».', 'scope'),
          rule('الإضافة والتعديل والحذف بالتأكيد', 'المساعد بيسأل خطوة خطوة بالاختيارات — نفس «إجراءات ذكية» — وفي الآخر ملخص بـ «تأكيد». والموافقة بتتحدد في كل طلب، والافتراضي: ' + (tr.on ? 'بموافقة ' + whoDef(tr) + ' على ' + chText(tr) + ' — ولو محدش وافق خلال ' + tr.timeout + ' دقيقة: ' + afterText(null, afterArr(tr)) : 'من غير موافقة — بيتنفّذ بتأكيد العضو') + ' (والحذف كمان).', 'teamReq'),
          rule('أو لينك للسيستم', 'أي طلب ممكن يبقى لينك بيفتح المساعد المسؤول في السيستم والبوب أب مفتوح — بصلاحياته هو.'),
          rule('الحذف بيوري الحاجة الأول', 'قبل أي حذف بيبعت اسمها وصورتها، والمنتج والأوردر بيروحوا سلة مهملات الموقع — مفيش حذف نهائي من الواتساب.'),
          rule('«محتاج شيت؟» بعد كل جواب', 'بعد أي جواب لاستفسار بيسأل العضو «محتاج المعلومات دي في شيت؟» — «أيوه» = نفس المعلومات في شيت Excel (زي تقارير «الإجراءات الذكية»، ومن غير تليفونات ولا عناوين)، و«لأ» = خلاص.')], null, { th: false }));
      const side = h('aside', { class: 'ar-team-side', 'aria-label': 'شكل الطلب على رقم الفريق' }, h('div', { class: 'nr-side-card' }, h('div', { class: 'nr-side-h' }, Icon('whatsapp', 'sm'), h('b', null, 'شكله على واتساب الفريق')),
        h('div', { class: 'cs-msgs ar-msgs ar-phone' },
          bub('in', 'امسح منتج IBTART0999-NA', 'أحمد · موظف'),
          bub('auto', 'هتمسح «كرسي هزاز خيزران» (IBTART0999-NA) — بيروح سلة مهملات الموقع. أأكّد؟', 'آخر خطوة', { head: 'التشغيل الذكي · الملخص', choices: [C('تأكيد', ''), C('إلغاء', '')] }),
          bub('in', 'تأكيد', 'أحمد'),
          bub('auto', 'تمام — بعتّه لمديرك «مريم» توافق عليه، وهبلغك أول ما ترد.', 'مستني موافقة المدير', { head: 'التشغيل الذكي' }),
          sys('checkCircle', '«مريم» وافقت من الواتساب'),
          bub('auto', 'اتمسح ✓ — «مريم» وافقت و«حذف منتج» اتنفّذ.', 'بعد موافقة المدير', { head: 'التشغيل الذكي' })),
        h('p', { class: 't-small help ar-p' }, 'الرسايل دي أمثلة لشكل الكلام — الردود نفسها في «الرد الآلي › الفريق».'),
        Button({ size: 'sm', icon: 'chevL', label: 'ردود الفريق', attrs: { 'data-ars-team-replies': '' }, onClick: () => { location.hash = '#autoreply-team'; } })));
      return h('div', { class: 'ar-team' }, main, side);
    }
    // «الردود السريعة» = خدمة العملاء's quick replies (cs_quick_replies through IBCS — the same «/» in the reply box)
    const quickList = () => { const C = window.IBCS; if (C && C.state && C.state() === 'idle' && C.load) C.load(); return C && C.data && Array.isArray(C.data.quick) ? C.data.quick : []; };
    const quickTable = () => { const L = quickList(); const may = !!(AR() && AR().can().manage);
      return L.length ? U.Table({ headers: ['الرد', 'الاختصار', 'النص', ''], rows: L.map((q) => [h('b', null, q.label), h('code', { dir: 'rtl', class: 'ar-code' }, q.key), q.text,
        may ? K.RowMenu([{ label: 'تعديل', icon: 'edit', run: () => quickForm(q) }, { label: 'حذف', icon: 'trash', danger: true, run: () => quickDel(q) }], 'إجراءات «' + q.label + '»') : '']) }) : K.Empty('مفيش ردود سريعة', 'دوس «+ رد سريع» تضيف أول واحد.'); };
    function quickDel(q) { K.confirm({ title: 'حذف «' + q.label + '»', text: 'الرد السريع هيتمسح من «/» في خانة الرد.', okLabel: 'احذف', okType: 'danger', onOk: () => { window.IBCS.deleteQuick(q.id).then((r) => { if (r && r.ok) { K.toast('اتمسح الرد السريع', 'success'); RS(); } else failed(r); }); } }); }
    function quickForm(q) {
      K.form({ title: q ? 'تعديل الرد السريع' : 'رد سريع جديد', values: { name: q ? q.label : '', key: q ? q.key : '/', text: q ? q.text : '' }, submitLabel: q ? 'احفظ' : 'ضيف',
        fields: (f, e, set) => [K.two(K.field.text('name', 'اسم الرد', f, e, set, { required: true }), K.field.text('key', 'الاختصار', f, e, set, { required: true, help: 'بيبدأ بـ «/»' })), K.field.area('text', 'النص', f, e, set, { required: true, rows: 3 })],
        validate: (f) => Object.assign(K.req(f, ['name', 'text']), /^\/\S{1,20}$/.test(f.key) ? {} : { key: 'الاختصار بيبدأ بـ «/» ومن غير مسافات' }),
        submit: (f) => { const C = window.IBCS; if (!C || !C.saveQuick) return; C.saveQuick({ id: q ? q.id : undefined, key: f.key.trim(), label: f.name.trim(), text: f.text.trim() }).then((r) => { if (r && r.ok) { K.toast(q ? 'اتعدّل الرد السريع' : 'اتضاف الرد السريع', 'success'); RS(); } else failed(r && r.errors ? { message: Object.values(r.errors)[0] } : r); }); } });
    }
    P.register('settings', Object.assign({}, baseSet, {
      hash: (hs) => { const m = /^settings-autoreply(?:-([a-z]+))?$/.exec(hs); if (m) { inAR = true; const t = m[1]; ARS.tab = t && ARS_TABS.some(([id]) => id === t) ? t : 'general'; return true; } inAR = false; return baseSet.hash(hs); },
      defaultHash: () => (inAR ? 'settings-autoreply' + (ARS.tab === 'general' ? '' : '-' + ARS.tab) : baseSet.defaultHash()),
      // the teacher's «افتح المكان في الإعدادات» (IBTeacher.openPlace → api.openSection): this card's own page by its hash, and any other
      // section through the settings page — leaving this one first (block 17 swaps the hash without a hashchange while it is open)
      api: Object.assign({}, baseSet.api || {}, { openSection: (sec, sub) => {
        if (sec === 'autoreply') { const t = sub && ARS_TABS.some(([id]) => id === sub) ? sub : 'general'; location.hash = '#settings-autoreply' + (t === 'general' ? '' : '-' + t); return; }
        inAR = false; if (baseSet.api && baseSet.api.openSection) baseSet.api.openSection(sec, sub); } }),
      view: () => {
        if (inAR) return settingsPage();
        const o = baseSet.view();
        (Array.isArray(o) ? o : [o]).forEach((n) => { if (n && n.getAttribute && n.getAttribute('data-set-group') === 'التشغيل') { const g = n.querySelector('.set-grid'); if (g && !g.querySelector('[data-set-card="autoreply"]')) g.append(card()); } });
        return o;
      },
    }));
  }
})();
