/* «خطوات الاختيارات» in an assistant's chat (chat-flows phase 4 — Safwat 25 Nov: «عايز المساعد ببساطة يجيب خطوات اي حاجة بطلبها جوه
   السيستم لو كانت اضافة او تعديل او حذف في شكل اختيارات جوه الشات زي بروسيس اضافة المنتجات في التشغيل الذكي بس نعممها علي جميع انواع
   الطلبات بحسب الدور»; docs/superpowers/plans/2026-11-25-agent-chat-flows.md phase 4). Not a block. An add / edit / delete the system
   knows, asked without what its popup needs, becomes that popup's questions inside the chat — buttons for a choice, a box for a word or
   a number — one at a time, the answered ones a line above with «غيّر»; the last step opens the system's own popup filled over the chat
   (its own button — «حفظ», «امسح» — is the member's). Nothing is written from here. The order (the plan): an expense, a new post (the
   designer), a team request, a maker, an order, a product to the trash; then (part 2) a maker's money (عربون / مواصلات / تصحيح رصيد)
   and one product's edit.
     detect(text, ctx) → { id, pre } | null   — ctx: { kinds: [the expense kinds] }; null when the ask already carries what its popup
                                                needs (the system's engine opens it as before) or is not an add / edit / delete
     create(id, pre) → the flow's state; current(state) → the step in front of the member (null = every step answered)
     answer(state, key, value) → '' | the reason it was refused · back(state, key) · shown(state, step, lists) · openSpec(state)
     card(state, o) → its card in the chat — o: { redraw, cancel, open(spec) → '' | an error to say, lists }
       lists: { kinds: [[value, label]], goals, priorities: [[value, label]], statuses: [[value, label]], makers: () => [name],
                products: (q, { phrase }) => [{ id, name, sku, type, live, priced, … }] | null (null = still loading) — every match, the
                          nearest first, each with its size, colour, price and maker (IBProductFind); phrase = the words as said alone,
                productsBySku: ([sku]) → [{ id, name, sku, … } | null] (the same order; the SKU exactly, any case) | null while loading,
                may: (requestType) → bool,
                productMay: ('price' | 'status' | 'brand' | 'maker') → bool — the products page's own rights for one product,
                makerMay: ('identity' | 'contact' | 'terms' | 'bank') → bool — the maker's file's own rights for a part }
       state.want: a choice said in the ask that hangs on an earlier answer (the product's edit) — picked when its step comes, if allowed
       state.loading: the step in front waits on a list (the products searched, the makers) — the page draws the card again when
       that list lands, so the matches show without a second press (CI 26 Nov)
       a redraw while the member types in a step's box (whoever draws the card again): what was typed is the state's (state.draft),
       and the new box takes the old one's focus and caret right after the draw (keepBox, CI 30 Nov) — the host puts the card in
       the page in the task that built it (IBPages.render, the header assistant's list); a new box in a step calls keepBox too
   The popup it opens: { form, values } (block 28's open_form, under the same rights as by hand) · { draft } (the designer's «كامبين
   جديدة») · { trash: { items } } (the products page's own «مسح» confirmation) · { productEdit: { product: { items, sheet? }, what } } (the products page's own
   popup — price · publish · draft · brand · maker — or its page by a link).
   Several products at once (Safwat 3 Dec — «امكانية اني ارفع اكتر من منتج او ارفع شيت … في اجراءات حذف او تعديل لأي بيانات للمنتج»): a
   products step takes SKUs pasted or typed together (a line, a comma, a tab each — skuList) and a sheet of SKUs («قايمة منتجات» —
   IBProductSheet.LIST); a step's `sheet`: false = none · 'list' = that list only · else the list and the edit sheets.
   One name on many products (docs/superpowers/plans/2026-12-23-same-name-products.md — Safwat 22 Dec): the matches with what tells them
   apart (js/pages/product-find.js), how many they are, the maker / size / colour to narrow by, «وريني كمان»; a pick keeps them there, to
   pick another. A step's `all: true` = «ضيف الـ N كلهم» once they are narrowed — never on a delete.
   «بصورة» (docs/superpowers/plans/2026-12-23-product-photo-search.md — Safwat 22 Dec): a photo of the product — picked, or pasted in the box —
   is looked for on this device (lists.photoFind: IBPhotoSearch) and its nearest products are the matches; none is picked by itself.
     place(box, state) → the chat's scroll box after a draw: a pick stays where the member was, a new search shows its matches from their
                         top (true = it placed it; the host then leaves its own «go to the end») */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBChatFlow = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[؟?!.,،:;()«»"]/g, ' ').replace(/\s+/g, ' ').trim();
  const pad = (t) => ' ' + t + ' ';

  const ACC_ONLY = (v) => v.direction === 'approve' || v.direction === 'settle'; // a maker's account popup, not a move
  const BASE_KINDS = ['المرتبات', 'المصروفات', 'الاشتراكات', 'الإعلانات'];
  const GOALS = ['منتج جديد', 'مجموعة جديدة', 'وعي بخدمة', 'عرض / خصم'];
  const PRIORITIES = [['normal', 'عادي'], ['high', 'عالي'], ['urgent', 'عاجل'], ['low', 'منخفض']];
  // the statuses an assistant may set on an order (block 28's order_update) — cancelling, refunding and failing have their own popup with a reason
  const ORDER_ST = ['قيد الانتظار', 'معلّق', 'جاري التنفيذ', 'جاهز للشحن', 'قيد الشحن', 'مكتمل'];
  const REQ_TYPES = [['customer', 'مشكلة عميل', 'أوردر أو عميل'], ['vendor', 'مبتكر', 'حاجة على مبتكر'], ['internal', 'طلب خاص', 'شغل لحد في الفريق'],
    ['hr_leave', 'إجازة', 'طلب إجازة'], ['hr_advance', 'سلفة', 'طلب سلفة'], ['hr_remote', 'شغل من البيت', 'يوم شغل عن بُعد']];
  const TICKET = (v) => ['customer', 'vendor', 'internal'].includes(v.type);
  // a maker's money (0078): «سحب» = these off his net (D.VENDOR_TYPES), «إيداع» = a balance correction with a title
  const MAKER_TYPES = ['عربون', 'مواصلات', 'أخرى'];
  // what the products' edit opens — the products page's own popups (its row menu's / bulk bar's rights), else one product's page by a link.
  // Safwat 29 Nov («ممكن اضيف اكتر من منتج»): the step picks one product or several ({ items }) — several = the bulk bar's actions
  const itemsOf = (v) => (v && Array.isArray(v.items) ? v.items : v && typeof v === 'object' ? [v] : []); // a product picked alone before (one object) = one
  const PRODUCT_EDITS = (v, L) => {
    const items = itemsOf(v); const n = items.length; const one = n === 1 ? items[0] : null; const may = (w) => !L.productMay || L.productMay(w, n);
    const live = items.filter((x) => x.live).length; const priced = n && items.every((x) => x.priced);
    const makers = new Set(items.map((x) => x.maker || '')).size; // the bulk price takes one maker's products at a time (the page's own rule)
    return [priced && may('price') ? ['price', 'السعر', one ? 'سعر المبتكر أو الخصم الوهمي' : makers > 1 ? 'لمنتجات مبتكر واحد في المرة' : 'سعر المبتكر أو تغيير على الكل'] : null,
      may('status') && live < n ? ['publish', 'نشر', 'يظهر للعملاء على الموقع'] : null,
      may('status') && live > 0 ? ['draft', 'تحويل لمسودة', 'يختفي من الموقع لحد ما تنشره'] : null,
      may('category') ? ['category', 'القسم', 'إضافة قسم أو استبداله'] : null,
      may('stock') ? ['stock', 'المخزون', 'الكمية وحالة المخزون'] : null,
      may('brand') ? ['brand', 'البراند', 'نقل لبراند تاني'] : null,
      may('maker') ? ['maker', 'المبتكر', 'نقل لمتجر مبتكر تاني على Dokan'] : null,
      one ? ['page', 'باقي البيانات', 'الاسم والوصف والصور والأقسام' + (one.priced ? '' : ' والسعر') + ' — من صفحته'] : null].filter(Boolean);
  };

  // a maker's parts — his file's own «تعديل» popups (agent-chat-flows decision 5): the bank by sensitive.vendor_bank F, the rest by vendors.edit
  const MAKER_PARTS = [['identity', 'بيانات الهوية', 'الاسم والفئات والأسامي التانية والحالة'], ['contact', 'بيانات الاتصال', 'التليفون والإيميل والعنوان والسوشيال'],
    ['terms', 'الاتفاق التجاري', 'مدة التصنيع والعربون والعمولة'], ['bank', 'الحساب البنكي', 'بيانات التحويل — بتتبعت لمتجره على الموقع']];

  // ---- the settings (docs/superpowers/plans/2026-11-29-settings-chat.md — Safwat 28 Nov: «اقوله تعديل ربط المنصات يبتدي يديني الاختيارات
  // عشان ناخد خطوات سوا او قولتله اضافة دور مخصص او تعديل صلاحيات»): the developer's work, the admin's. The lists come from the settings
  // page (L.integrations / L.roles / L.members / L.alertTree … — null while they load), the last step opens its own popup over the chat.
  const INTEG_TABS = [['site', 'الموقع والبيانات', 'الموقع وبوسطة ويوتيوب والإيميل وغيرهم'], ['social', 'التواصل والرسايل', 'ماسنجر وإنستجرام وواتساب'], ['ads', 'الإعلانات', 'ميتا وجوجل وتيك توك'],
    ['ai', 'الذكاء الاصطناعي و API', 'Claude وChatGPT وGemini وMagnific وغيرهم']];
  // a platform said → its card and its tab (the server's cards: supabase/functions/_shared/settings-link.js CARDS — a test compares them);
  // the ad accounts before the pages (an «إعلانات ميتا» is not the Facebook page)
  const PLATFORMS = [['metaads', 'ads', /(اعلانات|ادز|ads) ?(ميتا|فيسبوك|meta|facebook)|(ميتا|meta|فيسبوك|facebook) ?(ادز|ads|اعلانات)/], ['googleads', 'ads', /(اعلانات|ادز|ads) ?(جوجل|google)|(جوجل|google) ?(ادز|ads|اعلانات)/],
    ['tiktokads', 'ads', /(اعلانات|ادز|ads) ?(تيك ?توك|tiktok)|(تيك ?توك|tiktok) ?(ادز|ads|اعلانات)/],
    ['wa', 'social', /واتساب|واتس اب|whatsapp/], ['instagram', 'social', /انستجرام|انستا|instagram/], ['messenger', 'social', /ماسنجر|messenger|فيسبوك|facebook|ميتا|(^|\s)meta(\s|$)/],
    ['woo', 'site', /ووكومرس|ووكوميرس|woocommerce|(^|\s)woo(\s|$)/], ['bosta', 'site', /بوسطه|bosta/], ['airtable', 'site', /airtable|اير ?تيبل/], ['sheets', 'site', /جوجل شيت|google sheet|(^|\s)sheets(\s|$)|شيتس/],
    ['paymob', 'site', /باي ?موب|paymob/], ['n8n', 'site', /(^|\s)n8n(\s|$)/], ['resend', 'site', /resend|ريسند|ري سيند/], ['youtube', 'site', /يوتيوب|youtube/], ['serpapi', 'site', /serp ?api|سيرب/],
    ['github', 'site', /github|جيت ?هب/], ['shopify', 'site', /شوبيفاي|shopify/],
    ['claude', 'ai', /كلود|claude|anthropic|انثروبيك/], ['openai', 'ai', /openai|اوبن ?اي ?اي|شات ?جي ?بي ?تي|chatgpt|(^|\s)gpt(\s|$)/], ['gemini', 'ai', /جيميني|جيمناي|جيمني|gemini/],
    ['higgsfield', 'ai', /higgsfield|هيجز ?فيلد/], ['magnific', 'ai', /magnific|ماجنيفيك|ماجنفيك|ماجنيفك/], ['figma', 'ai', /figma|فيجما/], ['fal', 'ai', /fal ?\.? ?ai|(^|\s)fal(\s|$)|فال ?اي ?اي|فال دوت/], ['runway', 'ai', /runway|رن ?واي|رانواي/], ['kling', 'ai', /kling|كلينج|كلنج/]];
  const integAll = (L) => (L && L.integrations ? L.integrations() : null);
  // an action shown in a mode: «ربط» the add ones, «فصل» the delete ones, «تعديل» everything but a delete
  const modeOk = (mode, a) => (mode === 'add' ? a.mode === 'add' : mode === 'delete' ? a.mode === 'delete' : a.mode !== 'delete');
  const integOf = (L, id) => { const all = integAll(L); return all ? all.find((p) => p.id === id) || null : null; };
  const canNew = (mode, tab) => mode !== 'delete' && (tab === 'site' || tab === 'ai'); // «ربط منصة تانية» / «أداة أو سيرفر MCP»
  function integTabs(mode, L) {
    const all = integAll(L); if (!all) return INTEG_TABS.slice();
    return INTEG_TABS.filter(([id]) => canNew(mode, id) || all.some((p) => p.kind === id && p.acts.some((a) => modeOk(mode, a))))
      .map(([id, label]) => [id, label, all.filter((p) => p.kind === id && p.status === 'متصل').length + ' متصلة من ' + all.filter((p) => p.kind === id).length]);
  }
  function integPlatforms(mode, v, L) {
    const all = integAll(L); if (!all) return null;
    const out = all.filter((p) => p.kind === v.tab && p.acts.some((a) => modeOk(mode, a))).map((p) => [p.id, p.name, p.status + (p.last ? ' · ' + p.last : '')]);
    if (canNew(mode, v.tab)) out.push(['new', v.tab === 'ai' ? '+ أداة أو سيرفر MCP' : '+ منصة تانية', 'مش في القايمة — بمفتاح أو لينك']);
    return out;
  }
  const integActs = (mode, v, L) => { const p = integOf(L, v.platform); if (!integAll(L)) return null; return p ? p.acts.filter((a) => modeOk(mode, a)).map((a) => [a.id, a.label, a.hint]) : []; };
  // what each action opens — said at the end of the steps
  const INTEG_POP = { key: 'بوب أب الربط بتاعها', test: 'تأكيد «اختبار الاتصال»', pause: 'بوب أب «إيقاف مؤقت»', resume: 'تأكيد «كمّل»', unlink: 'تأكيد الفصل', oauth: 'بوب أب الربط', ads: 'بيانات حساب الإعلانات',
    bridge: 'ربط حساب الموقع', bridgeOff: 'تأكيد إلغاء ربط حساب الموقع', woo: 'لينك صفحة ربط الموقع', new: '«ربط منصة تانية»' };
  function integFlow(mode) {
    return { title: mode === 'add' ? 'ربط منصة' : mode === 'delete' ? 'فصل منصة' : 'تعديل ربط منصة', popup: 'بوب أب الربط في الإعدادات', btn: 'افتحه', icon: 'link',
      popupOf: (v) => INTEG_POP[v.platform === 'new' ? 'new' : v.act] || 'بوب أب الربط في الإعدادات',
      steps: [
        { key: 'tab', label: 'نوع الربط', q: 'الربط ده من أنهي نوع؟', kind: 'choice', options: (v, L) => integTabs(mode, L), resets: ['platform', 'act'] },
        { key: 'platform', label: 'المنصة', q: mode === 'add' ? 'عايز تربط أنهي منصة؟' : mode === 'delete' ? 'عايز تفصل أنهي منصة؟' : 'أنهي منصة؟', kind: 'choice', wait: 'بنقرا حالة الربط من الإعدادات…',
          options: (v, L) => integPlatforms(mode, v, L), empty: mode === 'delete' ? 'مفيش منصة مربوطة في النوع ده.' : 'مفيش منصات في النوع ده.', resets: ['act'] },
        { key: 'act', label: 'المطلوب', q: 'عايز تعمل إيه؟', kind: 'choice', auto: true, when: (v) => v.platform !== 'new', options: (v, L) => integActs(mode, v, L) }],
      open: (v) => ({ settings: { kind: 'integration', id: v.platform, act: v.platform === 'new' ? 'new' : v.act, tab: v.tab } }) };
  }
  // the roles and the members: the settings page's own (L.roles → [{ name, admin, members, levels }], L.members → [{ code, name, role, level, extra, status, self, admin }])
  const roleAll = (L) => (L && L.roles ? L.roles() : null);
  const roleOf = (L, name) => { const all = roleAll(L); return all ? all.find((r) => r.name === name) || null : null; };
  const roleOpts = (L, o) => { const all = roleAll(L); if (!all) return null; const x = o || {};
    return all.filter((r) => !(x.noAdmin && r.admin) && r.name !== x.not).map((r) => [r.name, r.name, r.admin ? 'كل الصلاحيات' : (r.members || 0) + ' عضو']); };
  const LEVELS = [['manager', 'المدير', 'مدير'], ['employee', 'الموظف', 'موظف'], ['viewer', 'المشاهد', 'مشاهد']];
  const levelName = (id) => (LEVELS.find(([x]) => x === id) || LEVELS[1])[2];
  function roleWhat(v, L) {
    const r = roleOf(L, v.role); if (!roleAll(L)) return null;
    return [['info', 'البيانات', 'الاسم والوصف'], r && r.admin ? null : ['perms', 'الصلاحيات', 'مسموح · عرض بس · غير مسموح — لكل مستوى'], ['alerts', 'التنبيهات', 'يستلم · يشوف بس · لا']].filter(Boolean);
  }
  const levelOpts = (v, L) => { const r = roleOf(L, v.role); return LEVELS.map(([id, label]) => [id, 'صلاحيات ' + label, r && r.levels ? (r.levels[id] || 0) + ' عضو' : '']); };
  const memberAll = (L) => (L && L.members ? L.members() : null);
  const memberOf = (L, code) => { const all = memberAll(L); return all ? all.find((m) => m.code === code) || null : null; };
  const memberOpts = (L) => { const all = memberAll(L); return all ? all.map((m) => [m.code, m.name, m.role + (m.status === 'suspended' ? ' · موقوف' : '')]) : null; };
  function memberWhat(v, L) {
    const m = memberOf(L, v.member); if (!memberAll(L)) return null; if (!m) return [];
    const off = m.status === 'suspended';
    return [['role', 'الدور الأساسي', 'دلوقتي: ' + m.role], m.admin ? null : ['extra', 'الأدوار الإضافية', m.extra ? m.extra + ' دور إضافي' : 'مالوش أدوار إضافية'], m.admin ? null : ['level', 'المستوى', 'دلوقتي: ' + levelName(m.level)],
      ['perms', 'صلاحيات مخصصة', 'تجاوز لصلاحية بعينها للعضو ده بس'], ['alerts', 'تنبيهات مخصصة', 'يستلم أو مايستلمش تنبيه بعينه'], ['chans', 'قنوات خدمة العملاء', 'القنوات اللي بيرد منها'],
      m.self ? null : [off ? 'activate' : 'suspend', off ? 'إعادة تفعيل' : 'إيقاف العضو', off ? 'يرجع يدخل بدوره وصلاحياته' : 'الدخول بيتقفل فورًا — بياناته وسجله بيفضلوا'],
      m.self ? null : ['delete', 'حذف العضو نهائي', 'لعضو ماعملش أي حاجة في السيستم بس']].filter(Boolean);
  }
  const ACCESS_POP = { info: '«إعدادات الدور» على «البيانات»', perms: '«إعدادات الدور» على «الصلاحيات»', alerts: '«إعدادات الدور» على «التنبيهات»' };
  const MEMBER_POP = { role: 'تأكيد الدور الجديد', level: 'تأكيد المستوى الجديد', extra: '«الأدوار الإضافية»', perms: '«صلاحيات مخصصة»', alerts: '«تنبيهات مخصصة»', chans: '«قنوات خدمة العملاء»',
    suspend: '«إيقاف عضو» بالسبب', activate: 'تأكيد إعادة التفعيل', delete: 'تأكيد «حذف العضو نهائي»' };
  // the alerts: the tree «الإعدادات › التنبيهات» (L.alertTree → { mains: [{ id, name, subs: [{ id, name, rules }] }] }) and its catalogue
  const alertTree = (L) => (L && L.alertTree ? L.alertTree() : null);
  const alertMains = (L) => { const t = alertTree(L); return t ? t.mains.map((m) => [String(m.id), m.name, m.subs.length + ' قسم فرعي']) : null; };
  const alertSubs = (v, L) => { const t = alertTree(L); if (!t) return null; const m = t.mains.find((x) => String(x.id) === String(v.main)); return m ? m.subs.map((s) => [String(s.id), s.name, s.rules.length + ' تنبيه']) : []; };
  const alertRules = (L) => { const t = alertTree(L); if (!t) return null;
    return t.mains.flatMap((m) => m.subs.flatMap((s) => s.rules.map((r) => [String(r.id), r.name, m.name + ' › ' + s.name + (r.active === false ? ' · متوقف' : '')]))); };
  const ruleOf = (L, id) => { const t = alertTree(L); if (!t) return null; for (const m of t.mains) for (const s of m.subs) { const r = s.rules.find((x) => String(x.id) === String(id)); if (r) return r; } return null; };

  // ---- phase 2 (2026-11-29-settings-chat.md decisions 8–10): «القوائم والحالات», «الذكاء الاصطناعي», «الإجراءات السريعة»
  // the groups and their lists = the settings page's GROUPS_L (block 17 — a test compares them): a list said → its group
  const LIST_GROUPS = [['orders', ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'ship']], ['makers', ['maker', 'stop', 'categories']], ['products', ['styles', 'materials', 'brands']],
    ['inventory', ['lot', 'lotReason', 'retCond', 'invRemove']], ['cs', ['mood', 'conv', 'csTags']], ['tickets', ['ticket', 'ticketType', 'priorities', 'tkCustomer', 'tkVendor', 'tkOutcome']],
    ['accounts', ['expenses', 'subKinds']], ['marketing', ['post']], ['system', ['menu']]];
  const groupOfList = (id) => (LIST_GROUPS.find(([, ls]) => ls.includes(id)) || [''])[0];
  // the lists as the settings page reads them (L.lists → [{ id, name, lists: [{ id, label, count, add, del, fixed }] }], L.listItems(id) →
  // [{ v, label, hint, acts }] — null while they load)
  const listAll = (L) => (L && L.lists ? L.lists() : null);
  const listOk = (mode, x) => (mode === 'add' ? x.add : mode === 'delete' ? x.del : true);
  const listGroups = (mode, L) => { const all = listAll(L); if (!all) return null; return all.filter((g) => g.lists.some((x) => listOk(mode, x))).map((g) => [g.id, g.name, g.lists.filter((x) => listOk(mode, x)).length + ' قايمة']); };
  function listLists(mode, v, L) {
    const all = listAll(L); if (!all) return null; const g = all.find((x) => x.id === v.group); if (!g) return [];
    const out = g.lists.filter((x) => listOk(mode, x)).map((x) => [x.id, x.label, x.count == null ? '' : x.count + ' عنصر' + (x.fixed ? ' · ثابتة' : '')]);
    if (mode === 'edit') out.push(['__group', 'اسم القسم «' + g.name + '» نفسه', 'الاسم اللي بيظهر في «القوائم والحالات»']);
    return out;
  }
  const listItems = (L, id) => (L && L.listItems ? L.listItems(id) : null);
  const itemOf = (L, id, v) => { const all = listItems(L, id); return all ? all.find((x) => String(x.v) === String(v)) || null : null; };
  const LIST_ACT = { rename: ['تغيير الاسم', 'الاسم اللي بيظهر في الصفحات'], revert: ['رجّع الاسم الأصلي', 'يرجع يظهر اسمه الأصلي'], slug: ['المقابل على الموقع', 'حالة WooCommerce اللي بتتبعت'],
    label: ['الاسم في القائمة', 'الاسم اللي بيظهر في القائمة الجانبية'], icon: ['الأيقونة', 'أيقونتها في القائمة'], hide: ['إخفاء من القائمة', 'الصفحة ولينكها وصلاحياتها بيفضلوا'],
    show: ['إظهار في القائمة', 'ترجع تظهر في القائمة'], reset: ['رجّعها زي الأصل', 'الاسم والأيقونة والظهور'] };
  const LIST_POP = { rename: '«تغيير الاسم»', revert: 'تأكيد «رجّع الاسم الأصلي»', slug: '«المقابل على الموقع»', label: '«الاسم في القائمة»', icon: '«الأيقونة»', hide: 'تأكيد الإخفاء',
    show: 'تأكيد الإظهار', reset: 'تأكيد «رجّعها زي الأصل»' };
  function listPicks(mode, v, L) {
    if (v.list === '__group') return []; const all = listItems(L, v.list); if (!all) return null;
    return all.filter((x) => (mode === 'delete' ? x.acts.includes('del') : x.acts.some((a) => a !== 'del'))).map((x) => [String(x.v), x.label, x.hint || '']);
  }
  const listWhat = (v, L) => { if (!listItems(L, v.list)) return null; const it = itemOf(L, v.list, v.item); return it ? it.acts.filter((a) => LIST_ACT[a]).map((a) => [a, LIST_ACT[a][0], LIST_ACT[a][1]]) : []; };
  // a name the list has already (its label, or a part of «عربي · English»)
  const listHas = (L, id, x) => { const all = listItems(L, id); const n0 = norm(x); return !!all && all.some((y) => norm(y.v) === n0 || String(y.label).split(' · ').some((part) => norm(part) === n0)); };
  // the AI (L.agents → [{ id, name, builtin, archived }], L.kb(kind) → [{ v, label, hint }], L.providers → { auto, kinds }, L.routing → { mode, cmds },
  // L.templates(T) → [{ id, name }], L.keeps(agent) → [[hours, label, hint]]) — null while they load
  const AI_WHAT = {
    add: [['agent', 'مساعد جديد', 'اسمه وصلاحيته والبيانات اللي بيقراها'], ['rule', 'قاعدة', 'حاجة المساعد لازم يلتزم بيها في كل رد'], ['skill', 'سكيل', 'طريقة شغل يستعملها لما تنفع'],
      ['autoRule', 'قاعدة بتشتغل لوحدها', 'رقم من السيستم قصاد حد — والمساعد ينبّهك'], ['source', 'مصدر لمساعد', 'موقع بيعتمد عليه في تخصصه'], ['template', 'قالب تعليمات', 'للصور أو الفيديو أو المحتوى']],
    edit: [['provider', 'مصدر الذكاء', 'الشركة لكل نوع محتوى أو أداة'], ['routing', 'توزيع الموديلات', 'تلقائي حسب الطلب أو موديل واحد'], ['agent', 'مساعد', 'بياناته ومدة تخزين محادثاته ومخه ومصادره'],
      ['rule', 'قاعدة', 'العنوان والتفاصيل والمساعدين'], ['skill', 'سكيل', 'العنوان والتفاصيل والمساعدين'], ['template', 'قالب تعليمات', 'من صفحة التعليمات']],
    delete: [['agent', 'أرشفة مساعد', 'المساعد المضاف بس — شاتاته بتفضل'], ['rule', 'قاعدة', ''], ['skill', 'سكيل', ''], ['template', 'قالب تعليمات', 'من صفحة التعليمات']] };
  const AI_ADD_POP = { agent: '«مساعد جديد»', rule: '«قاعدة جديدة»', skill: '«سكيل جديد»', autoRule: '«قاعدة جديدة» للمساعد', source: '«مصدر جديد» للمساعد', template: 'لينك صفحة التعليمات' };
  const agentAll = (L) => (L && L.agents ? L.agents() : null);
  const agentOf = (L, id) => (agentAll(L) || []).find((a) => a.id === id) || null;
  const agentOpts = (L, o) => { const all = agentAll(L); if (!all) return null; const x = o || {};
    return [].concat(x.all ? [['all', 'كل المساعدين', 'من غير اختيار مساعد']] : [], all.filter((a) => (x.archived || !a.archived) && (!x.custom || !a.builtin))
      .map((a) => [a.id, a.name, a.archived ? 'مؤرشف' : a.builtin ? 'من السيستم' : 'مساعد مضاف'])); };
  const kbKind = (v) => (v.what === 'skill' ? 'skills' : 'rules');
  const kbItems = (v, L) => { const all = L && L.kb ? L.kb(kbKind(v)) : null; return all ? all.map((x) => [String(x.v), x.label, x.hint || '']) : null; };
  const TPL_KINDS = [['img', 'الصور', 'تعليمات توليد الصور'], ['vid', 'الفيديو', 'تعليمات المشاهد'], ['txt', 'المحتوى', 'تعليمات الكتابة']];
  const tplItems = (v, L) => (L && L.templates ? L.templates(v.tkind).map((x) => [String(x.id), x.name, '']) : []);
  const provAll = (L) => (L && L.providers ? L.providers() : null);
  const provKind = (v, L) => { const P = provAll(L); return P ? P.kinds.find((x) => x.k === v.section) || null : null; };
  const coName = (k, id) => ((k.companies.find((c) => c.id === id) || {}).name || id);
  // 2026-12-23-ai-models-live.md decision 11 (video tools decision 48 for the video): the images' and the video's platform and model are their
  // own tab's (the defaults, each platform's models with their prices) — the provider flow names them and ends on a link to it
  const MEDIA_TAB = { image: ['الصور', 'بيتظبط من تاب «الصور» — الافتراضي لصور المنتجات والكامبينات'], video: ['الفيديو', 'بيتظبط من تاب «الفيديو» — الافتراضي للكامبينات الجديدة'] };
  const provKinds = (L) => { const P = provAll(L); return P ? P.kinds.filter((k) => !MEDIA_TAB[k.k]).map((k) => [k.k, k.label, 'دلوقتي: ' + coName(k, k.cur)]).concat(Object.keys(MEDIA_TAB).map((k) => [k, MEDIA_TAB[k][0], MEDIA_TAB[k][1]])) : null; }; // a media kind on the list (an older page) goes to its tab too — never twice
  const provOwn = (v) => v.what === 'provider' && !!v.section && !MEDIA_TAB[v.section];
  const provTools = (v, L) => { if (!provAll(L)) return null; const k = provKind(v, L); if (!k) return [];
    return [['__all', 'النوع كله', 'دلوقتي: ' + coName(k, k.cur)]].concat(k.tools.map(([t, tl, cur]) => [t, tl, cur ? 'دلوقتي: ' + coName(k, cur) : 'زي النوع كله'])); };
  const provCompanies = (v, L) => { if (!provAll(L)) return null; const k = provKind(v, L); if (!k) return [];
    const tool = v.tool && v.tool !== '__all' ? (k.tools.find(([t]) => t === v.tool) || [])[2] || '' : k.cur;
    const out = k.companies.filter((c) => c.live).map((c) => [c.id, c.name, c.id === tool ? 'دلوقتي' : '']);
    return v.tool && v.tool !== '__all' ? [['__inherit', 'زي النوع كله', 'الأداة تمشي على اختيار النوع']].concat(out) : out; };
  // the model: asked only while the automatic choice is off (an empty list = the step goes by itself — skipEmpty)
  const provModels = (v, L) => { const P = provAll(L); if (!P) return null; const k = provKind(v, L); return P.auto || !k ? [] : k.models(v.company).map(([m, n]) => [m, n, '']); };
  const routeAll = (L) => (L && L.routing ? L.routing() : null);
  const routeWhat = (L) => { const r = routeAll(L); if (!r) return null; const on = r.mode === 'auto';
    return [['mode', on ? 'قفل الاختيار التلقائي' : 'تشغيل الاختيار التلقائي', on ? 'دلوقتي: تلقائي حسب الطلب' : 'دلوقتي: الشركة والموديل اللي اخترتهم لكل نوع'], on ? ['tier', 'مستوى أمر بعينه', 'ضعيف · متوسط · قوي'] : null].filter(Boolean); };
  const routeCmds = (L) => { const r = routeAll(L); return r ? r.cmds.map((c) => [c.key, c.label, '']) : null; };
  const routeTiers = (v, L) => { const r = routeAll(L); if (!r) return null; const c = r.cmds.find((x) => x.key === v.cmd); return c ? c.levels.filter(([t]) => t !== c.cur).map(([t, l]) => [t, l, '']) : []; };
  const AGENT_PARTS = (a) => [['info', 'البيانات', 'الاسم والأيقونة والتعليمات' + (a && a.builtin ? '' : ' والصلاحية والبيانات اللي بيقراها')], ['keep', 'مدة تخزين المحادثات', 'من 24 ساعة لحد 3 شهور'],
    ['access', 'صلاحية الطلبات الذكية', 'الأدوار والمستويات اللي تشتغل معاه — من صفحته'], ['brain', 'المخ الخارجي', 'أنهي شركة وموديل — من صفحته'], ['sources', 'المصادر', 'المواقع اللي بيعتمد عليها — من صفحته'], a && a.archived ? ['restore', 'رجّعه', 'يرجع يظهر في «الذكاء الاصطناعي»'] : null].filter(Boolean);
  const AI_EDIT_POP = (v) => (v.what === 'provider' && MEDIA_TAB[v.section] ? 'لينك تاب «' + MEDIA_TAB[v.section][0] + '»' : v.what === 'provider' || v.what === 'routing' ? 'تأكيد التغيير' : v.what === 'rule' || v.what === 'skill' ? '«تعديل» القاعدة' : v.what === 'template' ? 'لينك صفحة التعليمات'
    : { info: '«تعديل» المساعد', keep: 'تأكيد المدة', access: 'لينك صفحة المساعد', brain: 'لينك صفحة المساعد', sources: 'لينك صفحة المساعد', restore: 'تأكيد «رجّعه»' }[v.part] || 'بوب أب الإعدادات');
  // the quick actions (L.quick → [{ id, name, link, scope, roleId, active, canEdit, who }] — null while they load, L.quickScopes, L.pages)
  const quickAll = (L) => (L && L.quick ? L.quick() : null);
  const quickOpts = (L) => { const all = quickAll(L); return all ? all.filter((x) => x.canEdit).map((x) => [String(x.id), x.name, (x.active === false ? 'موقوف · ' : '') + (x.who || '')]) : null; };
  const quickOf = (L, id) => (quickAll(L) || []).find((x) => String(x.id) === String(id)) || null;
  // phase 3 (2026-11-29-settings-chat.md decisions 13–17): «إعداد» — the rest of the settings. L.settings → [{ id, name, adds, dels,
  // fields: [{ k, label, kind, cur, opts }] }] (block 17's SETF — null while it loads), L.settingItems(what), L.dataGroups(what),
  // L.settingCheck(sec, key, value). A field's pick is «kind|key» so the next steps know its kind from the values alone.
  const setAll = (L) => (L && L.settings ? L.settings() : null);
  const secOf = (L, id) => (setAll(L) || []).find((x) => x.id === id) || null;
  const SET_HINT = { item: 'تختار واحد', group: 'تختار البيانات', act: 'تأكيد', page: 'لينك الصفحة', popup: 'بوب أبه', multi: 'أكتر من اختيار في البوب أب' };
  const setSecs = (mode, L) => { const all = setAll(L); if (!all) return null; const of = (x) => (mode === 'add' ? x.adds : mode === 'delete' ? x.dels : x.fields);
    return all.filter((x) => of(x).length).map((x) => [x.id, x.name, mode === 'edit' ? of(x).length + ' إعداد' : of(x).map((y) => y[1]).join(' · ')]); };
  const fKind = (v) => String((v && v.field) || '').split('|')[0];
  const fKey = (v) => { const f = String((v && v.field) || ''); return f.includes('|') ? f.slice(f.indexOf('|') + 1) : f; };
  const setFields = (v, L) => { if (!setAll(L)) return null; const x = secOf(L, v.sec); return x ? x.fields.map((f) => [f.kind + '|' + f.k, f.label, f.cur ? 'دلوقتي: ' + f.cur : SET_HINT[f.kind] || '']) : []; };
  const fieldIn = (v, L) => { const x = secOf(L, v.sec); return x ? x.fields.find((f) => f.k === fKey(v)) || null : null; };
  const setValues = (v, L) => { if (!setAll(L)) return null; const f = fieldIn(v, L); return f && f.opts ? f.opts.map(([x, l]) => [String(x), l, l === f.cur || (f.kind === 'switch' && (x === 'on') === (f.cur === 'شغّال')) ? 'دلوقتي' : '']) : []; };
  const SET_ITEM = { '@schedule': 'schedule', '@holidayConfirm': 'holidayConfirm', '@deposit': 'deposit', '@doc': 'doc', '@unlock': 'unlock' };
  const setItems = (v, L) => (L.settingItems ? L.settingItems(SET_ITEM[fKey(v)] || '') : []);
  const setGroups = (v, L) => (L.dataGroups ? L.dataGroups(fKey(v).replace(/^@/, '')) : []);
  const setWhat = (mode, v, L) => { if (!setAll(L)) return null; const x = secOf(L, v.sec); return x ? (mode === 'add' ? x.adds : x.dels).map(([a, l]) => [a, l, '']) : []; };
  const SET_ADD_POP = { holiday: '«إضافة عطلة»', leaveType: '«نوع إجازة»', schedule: '«وقت عمل مخصص»', deposit: '«قاعدة عربون جديدة»', doc: '«رفع ورقة رسمية»' };
  const SET_EDIT_POP = (v) => ({ text: 'بوب أب الإعداد', num: 'بوب أب الإعداد', choice: 'بوب أب الإعداد', switch: 'بوب أب الإعداد', multi: 'بوب أب الإعداد', color: 'بوب أب الإعداد',
    popup: 'بوب أبه', item: 'بوب أبه', group: 'بوب أب «البيانات»', act: 'تأكيده', page: 'لينك صفحته' })[fKind(v)] || 'بوب أب الإعداد';

  // each step: key · label (its answered line) · q (the question) · kind: choice | text | number | maker | product · optional · when(values) · the values' checks
  // a shipment's stage (Safwat 7 Dec — 2026-12-07-shipping-tracking.md, task 8, decision 15): a manual company's open shipment (Bosta's
  // stage is Bosta's own), from the «التتبع» tab's rows (L.ships — null while they load); the popup is the tab's own «غيّر المرحلة»
  const SHIP_STAGES = ['label', 'waiting', 'picked', 'transit', 'out', 'delivered', 'failed', 'returning', 'returned', 'lost', 'damaged', 'cancelled'];
  const shipAll = (L) => (L.ships ? L.ships() : []);
  const shipOpts = (L) => { const all = shipAll(L); return all ? all.map((x) => [String(x.order), 'IB-' + x.order, [x.customer, x.stageName].filter(Boolean).join(' · ')]) : null; };
  const shipStageOpts = (v, L) => { const all = shipAll(L); if (!all) return null; const x = all.find((y) => String(y.order) === String(v.order));
    return SHIP_STAGES.filter((k) => !x || k !== x.stage).map((k) => [k, L.shipStageName ? L.shipStageName(k) : k, '']); };
  const FLOWS = {
    expense: { title: 'مصروف جديد', popup: '«سحب / إيداع» بتاع الحسابات', btn: 'افتح «سحب / إيداع»', icon: 'wallet', steps: [
      { key: 'direction', label: 'الحركة', q: 'سحب ولا إيداع؟', kind: 'choice', options: () => [['withdraw', 'سحب', 'فلوس طالعة — مصروف'], ['deposit', 'إيداع', 'فلوس داخلة']] },
      { key: 'category', label: 'النوع', q: 'نوع المصروف إيه؟', kind: 'choice', options: (v, L) => (L.kinds && L.kinds.length ? L.kinds : BASE_KINDS.map((k) => [k, k])) },
      { key: 'amount', label: 'المبلغ', q: 'المبلغ كام؟', kind: 'number', unit: 'ج.م' },
      { key: 'details', label: 'التفاصيل', q: 'اتصرف على إيه؟', kind: 'text', optional: true, max: 200, hint: 'مثلًا: كهربا المخزن' }],
      open: (v) => ({ form: 'expense_add', values: { direction: v.direction, category: v.category, amount: v.amount, details: v.details || '' } }) },
    post: { title: 'بوست جديد', popup: '«كامبين جديدة» في التسويق', btn: 'افتح الكامبين', icon: 'megaphone', steps: [
      { key: 'kind', label: 'الشكل', q: 'عايزه إيه؟', kind: 'choice', options: () => [['post', 'بوست', 'صورة واحدة'], ['carousel', 'كاروسيل', 'كذا صورة ورا بعض'], ['video', 'فيديو / ريل', 'مشاهد بالـ AI']] },
      { key: 'goal', label: 'الهدف', q: 'الهدف منه إيه؟', kind: 'choice', options: (v, L) => (L.goals && L.goals.length ? L.goals : GOALS).map((g) => [g, g]) },
      { key: 'idea', label: 'الفكرة', q: 'الفكرة في سطر؟', kind: 'text', max: 500, hint: 'مثلًا: خصم 20% على الكراسي الخشب' }],
      open: (v) => ({ draft: { goal: v.goal, idea: v.idea, post: v.kind === 'post' ? 1 : 0, carousel: v.kind === 'carousel' ? 1 : 0, video: v.kind === 'video' ? 1 : 0 } }) },
    request: { title: 'طلب جديد', popup: 'بوب أب الطلب', btn: 'افتح الطلب', icon: 'ticket', steps: [
      { key: 'type', label: 'النوع', q: 'نوع الطلب إيه؟', kind: 'choice', options: (v, L) => REQ_TYPES.filter(([t]) => !L.may || L.may(t)) },
      { key: 'orderId', label: 'الأوردر', q: 'رقم الأوردر؟', kind: 'text', optional: true, digits: true, when: (v) => v.type === 'customer', hint: 'لو المشكلة على أوردر' },
      { key: 'vendor', label: 'المبتكر', q: 'أنهي مبتكر؟', kind: 'maker', when: (v) => v.type === 'vendor' },
      { key: 'title', label: 'العنوان', q: 'عنوان الطلب في سطر؟', kind: 'text', max: 200, when: TICKET },
      { key: 'priority', label: 'الأولوية', q: 'الأولوية؟', kind: 'choice', options: (v, L) => (L.priorities && L.priorities.length ? L.priorities : PRIORITIES), when: TICKET },
      { key: 'amount', label: 'المبلغ', q: 'المبلغ كام؟', kind: 'number', optional: true, unit: 'ج.م', when: (v) => v.type === 'hr_advance' }],
      open: (v) => (TICKET(v) ? { form: 'ticket_new', values: { type: v.type, title: v.title, priority: v.priority, orderId: v.orderId || '', vendor: v.vendor || '' } }
        : { form: v.type, values: v.amount ? { amount: v.amount } : {} }) },
    maker: { title: 'مبتكر جديد', popup: '«إضافة مبتكر»', btn: 'افتح «إضافة مبتكر»', icon: 'users', steps: [
      { key: 'name', label: 'الاسم', q: 'اسم المبتكر (أو البراند)؟', kind: 'text', max: 120 },
      { key: 'phone', label: 'الموبايل', q: 'رقم موبايله؟', kind: 'text', optional: true, phone: true },
      { key: 'email', label: 'الإيميل', q: 'إيميله؟', kind: 'text', optional: true, email: true }],
      open: (v) => ({ form: 'vendor_add', values: { name: v.name, phone: v.phone || '', email: v.email || '' } }) },
    shipStage: { title: 'مرحلة شحنة', popup: '«غيّر المرحلة» في «التتبع»', btn: 'افتح مرحلة الشحنة', icon: 'truck', steps: [
      { key: 'order', label: 'الشحنة', q: 'أنهي شحنة؟ (شركات الشحن اليدوي — بوسطة بتحدّث مرحلتها لوحدها)', kind: 'select', fuzzy: true, wait: 'بنحمّل الشحنات…', ph: 'اختار الأوردر — اكتب رقمه أو اسم العميل',
        empty: 'مفيش شحنة مفتوحة مع شركة شحن يدوي دلوقتي — بوسطة بتحدّث مرحلة شحناتها لوحدها.', options: (v, L) => shipOpts(L), resets: ['stage'] },
      { key: 'stage', label: 'المرحلة', q: 'المرحلة الجديدة؟', kind: 'choice', options: (v, L) => shipStageOpts(v, L) },
      { key: 'note', label: 'الملاحظة', q: 'ملاحظة على المرحلة؟', kind: 'text', optional: true, max: 300, hint: 'مثلًا: العميل طلب يستلم بكرة' }],
      open: (v) => ({ shipStage: { order: v.order, stage: v.stage, note: v.note || '' } }) },
    order: { title: 'تعديل أوردر', popup: 'تحديث الأوردر', btn: 'افتح تحديث الأوردر', icon: 'package', steps: [
      { key: 'order', label: 'الأوردر', q: 'رقم الأوردر؟', kind: 'text', digits: true, need: true },
      { key: 'what', label: 'المطلوب', q: 'عايز تعمل إيه؟', kind: 'choice', options: () => [['confirm', 'تأكيد', 'بعربون أو من غير'], ['status', 'تغيير الحالة', 'من قيد الانتظار لحد مكتمل']] },
      { key: 'confirm', label: 'التأكيد', q: 'التأكيد؟', kind: 'choice', options: () => [['مؤكد بعربون', 'مؤكد بعربون'], ['مؤكد بدون عربون', 'مؤكد بدون عربون']], when: (v) => v.what === 'confirm' },
      { key: 'status', label: 'الحالة', q: 'الحالة الجديدة؟', kind: 'choice', note: 'الإلغاء والاسترجاع والفشل ليهم بوب أب بسبب — من صفحة الأوردرات.',
        options: (v, L) => (L.statuses && L.statuses.length ? L.statuses : ORDER_ST.map((s) => [s, s])), when: (v) => v.what === 'status' }],
      open: (v) => ({ form: 'order_update', values: v.what === 'confirm' ? { order: v.order, confirm: v.confirm } : { order: v.order, status: v.status } }) },
    // Safwat 3 Dec («نفس الكلام في اجراءات حذف … يرفع شيت او يضيف اكتر من sku»): several products, SKUs pasted together, or a sheet of SKUs —
    // the products page's own confirmation says how many before anything is written
    trash: { title: 'مسح منتج', popup: 'تأكيد المسح', btn: 'افتح تأكيد المسح', icon: 'trash', steps: [
      { key: 'product', label: 'المنتجات', q: 'أنهي منتج؟ اكتب اسمه أو الـ SKU — تقدر تضيف أكتر من منتج، تلزق كذا SKU مرة واحدة، أو ترفع شيت', kind: 'products', sheet: 'list' }],
      open: (v) => ({ trash: { items: itemsOf(v.product) } }) },
    // part 2 (26 Nov — «وبعدها الباقي»): a maker's money, one product's edit
    makerMove: { title: 'حركة على حساب مبتكر', popup: '«سحب / إيداع» للمبتكر في الحسابات', btn: 'افتح «سحب / إيداع»', icon: 'wallet', steps: [
      // Safwat 28 Nov («في الحركة علي حساب مبتكر تضيف موافقة علي طلب سحب و تقفيل حساب بحيث المستخدم يقدر ياخد منهم اي اجراء محتاجوا»):
      // the approval of his pending Dokan request and the closing of his account are picked here too — each by its own right (L.accMay)
      { key: 'direction', label: 'الحركة', q: 'عايز تعمل إيه على حساب المبتكر؟', kind: 'choice', options: (v, L) => [
        ['withdraw', 'سحب', 'عربون أو مواصلات — بيتخصم من صافيه'], ['deposit', 'إيداع', 'تصحيح رصيد — بيتضاف على صافيه'],
        ['approve', 'موافقة على طلب سحب', 'طلبه المستني على Dokan — تراجعه وتوافق أو ترفض'], ['settle', 'تقفيل حساب', 'تراجع حسابه وتعمل طلب سحب بالمبلغ']]
        .filter(([k]) => !L || !L.accMay || L.accMay(k)) },
      { key: 'vendor', label: 'المبتكر', q: 'أنهي مبتكر؟', kind: 'maker', pending: (v) => v.direction === 'approve' },
      { key: 'type', label: 'النوع', q: 'نوع السحب؟', kind: 'choice', options: () => MAKER_TYPES.map((k) => [k, k]), when: (v) => v.direction === 'withdraw' },
      { key: 'otherName', label: 'اسم النوع', q: 'اكتب النوع؟', kind: 'text', max: 80, when: (v) => v.direction === 'withdraw' && v.type === 'أخرى' },
      { key: 'title', label: 'عنوان المعاملة', q: 'عنوان المعاملة؟', kind: 'text', max: 80, hint: 'مثلًا: فرق سعر مقاس مخصص', when: (v) => v.direction === 'deposit' },
      { key: 'amount', label: 'المبلغ', q: 'المبلغ كام؟', kind: 'number', unit: 'ج.م', when: (v) => !ACC_ONLY(v) },
      { key: 'note', label: 'ملاحظة', q: 'ملاحظة؟', kind: 'text', optional: true, max: 200, hint: 'مثلًا: عربون أوردر 180656', when: (v) => !ACC_ONLY(v) }],
      // the approval / the closing = the makers' accounts' own popup («تقرير مختصر» with the request's box · «تقفيل حساب») over the chat
      open: (v) => (ACC_ONLY(v) ? { form: 'vendor_settle', values: { vendor: v.vendor, mode: v.direction } } : { form: 'vendor_move', values: { direction: v.direction, vendor: v.vendor, type: v.direction === 'withdraw' ? v.type : '',
        otherName: (v.direction === 'deposit' ? v.title : v.otherName) || '', amount: v.amount, note: v.note || '' } }) },
    // Safwat 29 Nov: several products (Enter or a pick adds one, × takes it off — its photo beside its name and SKU), or a sheet of one kind
    // (الأسعار · الصور · البيانات · الحالة والقسم — IBProductSheet) checked against its template and reviewed before it is written
    productEdit: { title: 'تعديل منتج', popup: 'بوب أب المنتجات', popupOf: (v) => (v.product && v.product.sheet ? 'مراجعة الشيت' : ''), btn: 'افتحه', icon: 'sliders', steps: [
      { key: 'product', label: 'المنتجات', q: 'أنهي منتج؟ اكتب اسمه أو الـ SKU — تقدر تضيف أكتر من منتج، تلزق كذا SKU مرة واحدة، أو ترفع شيت', kind: 'products', all: true, resets: ['what'] }, // other products: their edits asked again
      { key: 'what', label: 'التعديل', q: 'عايز تعدّل إيه؟', kind: 'choice', options: (v, L) => PRODUCT_EDITS(v.product, L), when: (v) => !(v.product && v.product.sheet),
        // Safwat 30 Nov («عايز يبقي فيه حاجة اقدر ارجع او اعدل عشان اعدل الايرور ده»): the products page's own refusal before its popup
        check: (w, L, v) => { const e = L.productWhy ? L.productWhy(w, itemsOf(v.product)) : ''; return e ? e + ' — دوس «غيّر» جنب «المنتجات» عشان تعدّلهم، أو اختار تعديل تاني.' : ''; } }],
      open: (v) => ({ productEdit: { product: v.product, what: v.product && v.product.sheet ? 'sheet' : v.what } }) },
    // «أسعار المنافسين» (2026-12-01-price-scan.md — Safwat 28 Nov: «لو اديته منتجات يدوّر على تسعيرها … بجوجل لينس و يحطهم في شيت»): the
    // ops assistant's read — the products picked as in «تعديل منتج» (10 at most; Safwat 3 Dec: SKUs pasted together or a sheet of SKUs
    // too — «قايمة منتجات»), then the search itself by the member's press. Not an add / edit / delete: nothing is written, and its end
    // is the answer in the chat (IBPriceScan), not a popup
    priceScan: { title: 'أسعار المنافسين (جوجل لينس)', popup: 'شيت الأسعار', btn: 'دوّر على الأسعار', btnAgain: 'دوّر تاني', icon: 'search', read: true,
      intro: 'تمام — اختار المنتجات، وأدوّر على صورة كل واحد بجوجل لينس وأجيبلك أسعار المنافسين هنا — وتقدر تنزّلها شيت.',
      endText: 'تمام كده. هدوّر على صورة كل منتج بجوجل لينس — كل منتج بحث من باقة SerpApi، واللي اتدوّر عليه قريب بييجي من المتخزّن.',
      openedText: 'بدوّر على الأسعار… ثواني والنتيجة تنزل في الشات.',
      steps: [{ key: 'product', label: 'المنتجات', q: 'أنهي منتجات أدوّر على أسعارها عند المنافسين؟ اكتب الاسم أو الـ SKU، أو الزق كذا SKU مرة واحدة، أو ارفع شيت — لحد 10 منتجات', kind: 'products', max: 10, sheet: 'list', all: true }],
      open: (v) => ({ priceScan: { items: itemsOf(v.product) } }) },
    // part 2b (28 Nov — «كمل الباقي»): a maker's data, part by part
    makerEdit: { title: 'تعديل بيانات مبتكر', popup: '«تعديل» في ملف المبتكر', btn: 'افتح التعديل', icon: 'users', steps: [
      { key: 'vendor', label: 'المبتكر', q: 'أنهي مبتكر؟', kind: 'maker' },
      { key: 'what', label: 'الجزء', q: 'عايز تعدّل إيه؟', kind: 'choice', options: (v, L) => MAKER_PARTS.filter(([k]) => !L.makerMay || L.makerMay(k)) }],
      open: (v) => ({ form: 'vendor_edit', values: { vendor: v.vendor, what: v.what } }) },
    // the settings (2026-11-29-settings-chat.md, phase 1): a platform's link, a role and its permissions, a member's access, an alert
    integrationAdd: integFlow('add'), integration: integFlow('edit'), integrationOff: integFlow('delete'),
    roleAdd: { title: 'دور جديد', popup: '«دور مخصص» في الإعدادات', btn: 'افتح «دور مخصص»', icon: 'lock', steps: [
      { key: 'name', label: 'الاسم', q: 'اسم الدور الجديد؟', kind: 'text', max: 40, hint: 'مثلًا: المخزن',
        check: (x, L) => { const all = roleAll(L); return all && all.some((r) => norm(r.name) === norm(x)) ? 'فيه دور بالاسم ده — اختار اسم تاني' : ''; } },
      { key: 'base', label: 'يبدأ من', q: 'يبدأ بصلاحيات وتنبيهات أنهي دور؟', kind: 'choice', wait: 'بنحمّل الأدوار…', options: (v, L) => roleOpts(L, { noAdmin: true }),
        note: 'بينسخ صلاحياته وتنبيهاته — وبعد ما الدور يتعمل بفتحلك صلاحياته تعدّلها.' },
      { key: 'desc', label: 'الوصف', q: 'وصف قصير للدور؟', kind: 'text', optional: true, max: 120, hint: 'مثلًا: استلام القطع وتجميع الأوردرات' }],
      open: (v) => ({ settings: { kind: 'roleAdd', name: v.name, base: v.base, desc: v.desc || '' } }) },
    access: { title: 'تعديل دور أو صلاحيات', popup: 'بوب أب الإعدادات', btn: 'افتحه', icon: 'lock',
      popupOf: (v) => (v.of === 'role' ? ACCESS_POP[v.what] : MEMBER_POP[v.what]) || 'بوب أب الإعدادات', steps: [
        { key: 'of', label: 'التعديل على', q: 'عايز تعدّل دور ولا عضو؟', kind: 'choice', resets: ['what', 'level', 'newRole', 'newLevel'],
          options: () => [['role', 'دور', 'بياناته وصلاحيات مستوياته وتنبيهاته'], ['member', 'عضو', 'دوره ومستواه وصلاحياته وحالته']] },
        { key: 'role', label: 'الدور', q: 'أنهي دور؟', kind: 'choice', fuzzy: true, wait: 'بنحمّل الأدوار…', when: (v) => v.of === 'role', options: (v, L) => roleOpts(L), resets: ['what', 'level'] },
        { key: 'member', label: 'العضو', q: 'أنهي عضو؟', kind: 'select', fuzzy: true, wait: 'بنحمّل الأعضاء…', ph: 'اختار العضو — اكتب أول حروف اسمه', when: (v) => v.of === 'member', options: (v, L) => memberOpts(L),
          resets: ['what', 'newRole', 'newLevel'] },
        { key: 'what', label: 'المطلوب', q: 'عايز تعدّل إيه؟', kind: 'choice', options: (v, L) => (v.of === 'role' ? roleWhat(v, L) : memberWhat(v, L)), resets: ['level', 'newRole', 'newLevel'] },
        { key: 'level', label: 'المستوى', q: 'صلاحيات أنهي مستوى في الدور ده؟', kind: 'choice', when: (v) => v.of === 'role' && v.what === 'perms', options: (v, L) => levelOpts(v, L),
          note: 'كل دور ليه تلات مستويات — والدور الإضافي للعضو بيتحسب بصلاحيات «الموظف».' },
        { key: 'newRole', label: 'الدور الجديد', q: 'الدور الجديد؟', kind: 'choice', when: (v) => v.of === 'member' && v.what === 'role', fuzzy: true,
          options: (v, L) => { const m = memberOf(L, v.member); return roleOpts(L, { not: m ? m.role : '' }); } },
        { key: 'newLevel', label: 'المستوى الجديد', q: 'المستوى الجديد؟', kind: 'choice', when: (v) => v.of === 'member' && v.what === 'level',
          options: (v, L) => { const m = memberOf(L, v.member); return LEVELS.filter(([id]) => !m || id !== (m.level || 'employee')).map(([id, , short]) => [id, short, '']); } }],
      open: (v) => (v.of === 'role' ? { settings: { kind: 'role', role: v.role, tab: v.what, level: v.level || '' } }
        : { settings: { kind: 'member', member: v.member, act: v.what, role: v.newRole || '', level: v.newLevel || '' } }) },
    roleDelete: { title: 'حذف دور', popup: '«حذف دور» بتأكيده', btn: 'افتح «حذف دور»', icon: 'trash', steps: [
      { key: 'role', label: 'الدور', q: 'أنهي دور عايز تحذفه؟', kind: 'choice', fuzzy: true, wait: 'بنحمّل الأدوار…', options: (v, L) => roleOpts(L, { noAdmin: true }),
        note: 'الحذف نهائي — البوب أب هيسألك أعضاءه يروحوا لأنهي دور، ومحتاج «فاهم إن حذف الدور نهائي».' }],
      open: (v) => ({ settings: { kind: 'roleDelete', role: v.role } }) },
    alertAdd: { title: 'تنبيه جديد', popup: '«إضافة تنبيه» في الإعدادات', btn: 'افتح «إضافة تنبيه»', icon: 'bell', steps: [
      { key: 'main', label: 'القسم', q: 'التنبيه في أنهي قسم رئيسي؟', kind: 'choice', fuzzy: true, wait: 'بنحمّل أقسام التنبيهات…', options: (v, L) => alertMains(L), resets: ['sub', 'element', 'type', 'state'],
        empty: 'مفيش أقسام تنبيهات لسه — اعمل قسم من «الإعدادات › التنبيهات» الأول.',
        note: 'نفس تقسيمة الجرس — كل قسم رئيسي مجموعة، وأقسامه الفرعية فلاترها.' },
      { key: 'sub', label: 'القسم الفرعي', q: 'وأنهي قسم فرعي؟', kind: 'choice', options: (v, L) => alertSubs(v, L), resets: ['element', 'type', 'state'],
        empty: 'القسم ده مالوش أقسام فرعية — ضيف واحد من «الإعدادات › التنبيهات» الأول.' },
      { key: 'element', label: 'العنصر', q: 'التنبيه على إيه؟', kind: 'choice', options: (v, L) => (L.alertEls ? L.alertEls(v.sub) : []), resets: ['type', 'state'] },
      { key: 'type', label: 'نوع التنبيه', q: 'نوع التنبيه؟', kind: 'choice', options: (v, L) => (L.alertTypes ? L.alertTypes(v.element) : []), resets: ['state'] },
      { key: 'state', label: 'الوضع', q: 'إمتى يتبعت؟', kind: 'choice', options: (v, L) => (L.alertStates ? L.alertStates(v.element, v.type) : []) },
      { key: 'name', label: 'الاسم', q: 'اسم التنبيه؟', kind: 'text', optional: true, max: 80, hint: 'فاضي = اسم الوضع' }],
      open: (v) => ({ settings: { kind: 'alertAdd', sub: v.sub, pre: { name: v.name || '', element: v.element, type: v.type, state: v.state } } }) },
    alertEdit: { title: 'تعديل تنبيه', popup: 'بوب أب التنبيه', btn: 'افتحه', icon: 'bell', popupOf: (v) => (v.what === 'toggle' ? 'تأكيد الإيقاف / التشغيل' : '«تعديل التنبيه»'), steps: [
      { key: 'rule', label: 'التنبيه', q: 'أنهي تنبيه؟', kind: 'select', fuzzy: true, wait: 'بنحمّل التنبيهات…', ph: 'اختار التنبيه — اكتب أول حروف اسمه', options: (v, L) => alertRules(L), resets: ['what'],
        empty: 'مفيش تنبيهات لسه — اعمل واحد بـ «ضيف تنبيه».' },
      { key: 'what', label: 'المطلوب', q: 'عايز تعدّل إيه؟', kind: 'choice', options: (v, L) => { const r = ruleOf(L, v.rule); const off = !!r && r.active === false;
        return [['edit', 'التفاصيل', 'العنصر والوقت والظهور والمستلم والقالب'], ['toggle', off ? 'تشغيل التنبيه' : 'إيقاف التنبيه', off ? 'يرجع يظهر في الجرس' : 'مايظهرش في الجرس لحد ما تشغّله تاني']]; } }],
      open: (v) => ({ settings: { kind: 'alert', rule: v.rule, act: v.what } }) },
    alertDelete: { title: 'حذف تنبيه', popup: 'تأكيد حذف التنبيه', btn: 'افتح التأكيد', icon: 'trash', steps: [
      { key: 'rule', label: 'التنبيه', q: 'أنهي تنبيه عايز تحذفه؟', kind: 'select', fuzzy: true, wait: 'بنحمّل التنبيهات…', ph: 'اختار التنبيه — اكتب أول حروف اسمه', options: (v, L) => alertRules(L),
        empty: 'مفيش تنبيهات لسه.' }],
      open: (v) => ({ settings: { kind: 'alertDelete', rule: v.rule } }) },
    // phase 2: «القوائم والحالات» (decision 8)
    listAdd: { title: 'إضافة لقايمة', popup: 'بوب أب «+ إضافة» بتاع القايمة', btn: 'افتحه', icon: 'plus', steps: [
      { key: 'group', label: 'القسم', q: 'القايمة في أنهي قسم؟', kind: 'choice', wait: 'بنحمّل القوايم…', options: (v, L) => listGroups('add', L), resets: ['list', 'base'] },
      { key: 'list', label: 'القايمة', q: 'أنهي قايمة؟', kind: 'choice', auto: true, fuzzy: true, options: (v, L) => listLists('add', v, L), resets: ['base'] },
      { key: 'name', label: 'الاسم', q: 'اسم الجديد؟', kind: 'text', max: 60, hint: 'بالعربي أو بالإنجليزي — البوب أب فيه الاتنين لو القايمة باللغتين',
        check: (x, L, v) => (v && v.list && listHas(L, v.list, x) ? 'موجود في القايمة — اختار اسم تاني' : '') },
      { key: 'base', label: 'بتتحسب زي', q: 'الحالة الجديدة بتتحسب زي أنهي حالة أساسية؟', kind: 'choice', when: (v) => v.list === 'order', options: (v, L) => (L.listBases ? L.listBases('order').map(([x, l]) => [x, l, '']) : []),
        note: 'في الحسابات والتقارير والتأخير والرد الآلي — والمقابل على الموقع بتكتبه في البوب أب لو عايزه.' }],
      open: (v) => ({ settings: { kind: 'list', list: v.list, act: 'add', name: v.name, base: v.base || '' } }) },
    list: { title: 'تعديل قايمة', popup: 'بوب أب القايمة', btn: 'افتحه', icon: 'sliders', popupOf: (v) => (v.list === '__group' ? '«تغيير اسم» القسم' : LIST_POP[v.what]) || 'بوب أب القايمة', steps: [
      { key: 'group', label: 'القسم', q: 'القايمة في أنهي قسم؟', kind: 'choice', wait: 'بنحمّل القوايم…', options: (v, L) => listGroups('edit', L), resets: ['list', 'item', 'what', 'name'] },
      { key: 'list', label: 'القايمة', q: 'أنهي قايمة؟', kind: 'choice', fuzzy: true, options: (v, L) => listLists('edit', v, L), resets: ['item', 'what', 'name'] },
      { key: 'item', label: 'العنصر', q: 'أنهي واحد؟', kind: 'choice', long: 12, fuzzy: true, wait: 'بنحمّل القايمة…', ph: 'اختار — اكتب أول حروف اسمه', when: (v) => !!v.list && v.list !== '__group',
        options: (v, L) => listPicks('edit', v, L), resets: ['what', 'name'], empty: 'مفيش حاجة في القايمة دي تتعدّل.' },
      { key: 'what', label: 'المطلوب', q: 'عايز تعمل إيه؟', kind: 'choice', auto: true, when: (v) => !!v.list && v.list !== '__group', options: (v, L) => listWhat(v, L), resets: ['name'] },
      { key: 'name', label: 'الاسم الجديد', q: 'الاسم الجديد؟', kind: 'text', optional: true, max: 40, hint: 'تقدر تكتبه في البوب أب كمان', when: (v) => v.list === '__group' || v.what === 'rename' || v.what === 'label' }],
      open: (v) => ({ settings: v.list === '__group' ? { kind: 'list', list: '__group', item: v.group, act: 'rename', name: v.name || '' } : { kind: 'list', list: v.list, item: v.item, act: v.what, name: v.name || '' } }) },
    listDelete: { title: 'حذف من قايمة', popup: 'تأكيد الحذف بتاع القايمة', btn: 'افتح التأكيد', icon: 'trash', steps: [
      { key: 'group', label: 'القسم', q: 'القايمة في أنهي قسم؟', kind: 'choice', wait: 'بنحمّل القوايم…', options: (v, L) => listGroups('delete', L), resets: ['list', 'item'] },
      { key: 'list', label: 'القايمة', q: 'أنهي قايمة؟', kind: 'choice', auto: true, fuzzy: true, options: (v, L) => listLists('delete', v, L), resets: ['item'] },
      { key: 'item', label: 'العنصر', q: 'أنهي واحد عايز تحذفه؟', kind: 'choice', long: 12, fuzzy: true, wait: 'بنحمّل القايمة…', ph: 'اختار — اكتب أول حروف اسمه', options: (v, L) => listPicks('delete', v, L),
        empty: 'مفيش حاجة في القايمة دي تتمسح — «أخرى» والحالات والأنواع الأساسية ثابتين.' }],
      open: (v) => ({ settings: { kind: 'list', list: v.list, item: v.item, act: 'del' } }) },
    // «الذكاء الاصطناعي» (decision 9)
    aiAdd: { title: 'إضافة في الذكاء الاصطناعي', popup: 'بوب أب الإضافة', btn: 'افتحه', icon: 'sparkle', popupOf: (v) => AI_ADD_POP[v.what], steps: [
      { key: 'what', label: 'الإضافة', q: 'عايز تضيف إيه؟', kind: 'choice', options: () => AI_WHAT.add, resets: ['agent', 'tkind', 'name', 'title'] },
      { key: 'agent', label: 'المساعد', q: 'لأنهي مساعد؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل المساعدين…', when: (v) => ['rule', 'skill', 'autoRule', 'source'].includes(v.what),
        options: (v, L) => agentOpts(L, { all: v.what === 'rule' || v.what === 'skill' }) },
      { key: 'tkind', label: 'نوع القالب', q: 'قالب تعليمات لأنهي نوع؟', kind: 'choice', when: (v) => v.what === 'template', options: () => TPL_KINDS },
      { key: 'name', label: 'الاسم', q: 'اسم المساعد الجديد؟', kind: 'text', max: 40, hint: 'مثلًا: مساعد المنتجات', when: (v) => v.what === 'agent',
        check: (x, L) => { const all = agentAll(L); return all && all.some((a) => norm(a.name) === norm(x)) ? 'فيه مساعد بالاسم ده — اختار اسم تاني' : ''; } },
      { key: 'title', label: 'العنوان', q: 'عنوانها في سطر؟', kind: 'text', max: 80, hint: 'مثلًا: ألوان البراند في كل تصميم', when: (v) => v.what === 'rule' || v.what === 'skill' }],
      open: (v) => ({ settings: { kind: 'ai', act: 'add', what: v.what, agent: v.agent || '', tkind: v.tkind || '', name: v.name || '', title: v.title || '' } }) },
    ai: { title: 'تعديل في الذكاء الاصطناعي', popup: 'بوب أب الإعدادات', btn: 'افتحه', icon: 'sparkle', popupOf: AI_EDIT_POP, steps: [
      { key: 'what', label: 'التعديل', q: 'عايز تعدّل إيه؟', kind: 'choice', options: () => AI_WHAT.edit, resets: ['section', 'tool', 'company', 'model', 'route', 'cmd', 'tier', 'agent', 'part', 'keep', 'item', 'tkind', 'tpl'] },
      { key: 'section', label: 'النوع', q: 'مصدر الذكاء لأنهي نوع محتوى؟', kind: 'choice', wait: 'بنقرا مصادر الذكاء المربوطة…', when: (v) => v.what === 'provider', options: (v, L) => provKinds(L), resets: ['tool', 'company', 'model'] },
      { key: 'tool', label: 'الأداة', q: 'للنوع كله ولا لأداة بعينها؟', kind: 'choice', auto: true, when: (v) => provOwn(v), options: (v, L) => provTools(v, L), resets: ['company', 'model'] },
      { key: 'company', label: 'الشركة', q: 'أنهي شركة؟', kind: 'choice', fuzzy: true, when: (v) => provOwn(v) && !!v.tool, options: (v, L) => provCompanies(v, L), resets: ['model'],
        empty: 'مفيش شركة مربوطة للنوع ده — اربطها من «الربط بالمنصات» الأول.', note: 'المربوطة والشغّالة بس.' },
      { key: 'model', label: 'الموديل', q: 'أنهي موديل؟', kind: 'choice', skipEmpty: true, when: (v) => provOwn(v) && !!v.company && v.company !== '__inherit', options: (v, L) => provModels(v, L),
        note: 'الاختيار التلقائي مقفول — كل نوع بيشتغل على الموديل اللي تختاره.' },
      { key: 'route', label: 'المطلوب', q: 'عايز تعمل إيه في التوزيع؟', kind: 'choice', when: (v) => v.what === 'routing', options: (v, L) => routeWhat(L), resets: ['cmd', 'tier'] },
      { key: 'cmd', label: 'الأمر', q: 'أنهي أمر؟', kind: 'select', ph: 'اختار الأمر', when: (v) => v.what === 'routing' && v.route === 'tier', options: (v, L) => routeCmds(L), resets: ['tier'] },
      { key: 'tier', label: 'المستوى', q: 'المستوى الجديد؟', kind: 'choice', when: (v) => v.what === 'routing' && v.route === 'tier' && !!v.cmd, options: (v, L) => routeTiers(v, L) },
      { key: 'agent', label: 'المساعد', q: 'أنهي مساعد؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل المساعدين…', when: (v) => v.what === 'agent', options: (v, L) => agentOpts(L, { archived: true }), resets: ['part', 'keep'] },
      { key: 'part', label: 'الجزء', q: 'عايز تعدّل إيه فيه؟', kind: 'choice', when: (v) => v.what === 'agent' && !!v.agent, options: (v, L) => AGENT_PARTS(agentOf(L, v.agent)), resets: ['keep'] },
      { key: 'keep', label: 'المدة', q: 'محادثاته تفضل قد إيه؟', kind: 'choice', when: (v) => v.what === 'agent' && v.part === 'keep', options: (v, L) => (L.keeps ? L.keeps(v.agent) : []) },
      { key: 'item', label: 'العنصر', q: 'أنهي واحدة؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل القواعد والسكيلز…', ph: 'اختار — اكتب أول حروف العنوان', when: (v) => v.what === 'rule' || v.what === 'skill',
        options: (v, L) => kbItems(v, L), empty: 'مفيش لسه — ضيف واحدة بـ «ضيف قاعدة».' },
      { key: 'tkind', label: 'النوع', q: 'قالب لأنهي نوع؟', kind: 'choice', when: (v) => v.what === 'template', options: () => TPL_KINDS, resets: ['tpl'] },
      { key: 'tpl', label: 'القالب', q: 'أنهي قالب؟', kind: 'choice', fuzzy: true, when: (v) => v.what === 'template' && !!v.tkind, options: (v, L) => tplItems(v, L), empty: 'مفيش قوالب للنوع ده — ضيف واحد بـ «ضيف قالب تعليمات».' }],
      open: (v) => ({ settings: Object.assign({ kind: 'ai', act: 'edit' }, v) }) },
    aiDelete: { title: 'حذف من الذكاء الاصطناعي', popup: 'تأكيد الحذف', btn: 'افتح التأكيد', icon: 'trash', popupOf: (v) => (v.what === 'agent' ? 'تأكيد الأرشفة' : v.what === 'template' ? 'لينك صفحة التعليمات' : 'تأكيد الحذف'), steps: [
      { key: 'what', label: 'الحذف', q: 'عايز تمسح إيه؟', kind: 'choice', options: () => AI_WHAT.delete, resets: ['agent', 'item', 'tkind', 'tpl'] },
      { key: 'agent', label: 'المساعد', q: 'أنهي مساعد تأرشفه؟', kind: 'choice', fuzzy: true, wait: 'بنحمّل المساعدين…', when: (v) => v.what === 'agent', options: (v, L) => agentOpts(L, { custom: true }),
        empty: 'مفيش مساعدين مضافين — مساعدين السيستم مابيتأرشفوش.' },
      { key: 'item', label: 'العنصر', q: 'أنهي واحدة؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل القواعد والسكيلز…', ph: 'اختار — اكتب أول حروف العنوان', when: (v) => v.what === 'rule' || v.what === 'skill',
        options: (v, L) => kbItems(v, L), empty: 'مفيش حاجة تتمسح.' },
      { key: 'tkind', label: 'النوع', q: 'قالب لأنهي نوع؟', kind: 'choice', when: (v) => v.what === 'template', options: () => TPL_KINDS, resets: ['tpl'] },
      { key: 'tpl', label: 'القالب', q: 'أنهي قالب؟', kind: 'choice', fuzzy: true, when: (v) => v.what === 'template' && !!v.tkind, options: (v, L) => tplItems(v, L), empty: 'مفيش قوالب للنوع ده.' }],
      open: (v) => ({ settings: Object.assign({ kind: 'ai', act: 'delete' }, v) }) },
    // «الإجراءات السريعة» (decision 10) — every member's own, by IBQuick's rules
    quickAdd: { title: 'إجراء سريع جديد', popup: '«إجراء سريع جديد»', btn: 'افتحه', icon: 'zap', steps: [
      { key: 'page', label: 'الصفحة', q: 'الإجراء يفتح أنهي صفحة؟', kind: 'choice', long: 10, fuzzy: true, ph: 'اختار الصفحة', options: (v, L) => (L.pages ? L.pages() : []),
        note: 'الفلاتر والتقارير بتتظبط في اللينك جوه البوب أب — أو من «+ ضيف الصفحة دي» وانت واقف على الصفحة.' },
      { key: 'name', label: 'الاسم', q: 'اسم الإجراء؟', kind: 'text', max: 60, hint: 'مثلًا: أوردرات مكتملة النهارده',
        check: (x, L) => { const all = quickAll(L); return all && all.some((q) => norm(q.name) === norm(x)) ? 'فيه إجراء بالاسم ده — اختار اسم تاني' : ''; } },
      { key: 'scope', label: 'الظهور', q: 'مين يشوفه؟', kind: 'choice', auto: true, options: (v, L) => (L.quickScopes ? L.quickScopes() : [['me', 'أنا بس', '']]) }],
      open: (v) => ({ quick: { act: 'add', page: v.page, name: v.name, scope: v.scope } }) },
    quick: { title: 'تعديل إجراء سريع', popup: 'بوب أب الإجراء', btn: 'افتحه', icon: 'zap', popupOf: (v) => (v.what === 'toggle' ? 'تأكيد الإيقاف / التفعيل' : '«تعديل» الإجراء'), steps: [
      { key: 'item', label: 'الإجراء', q: 'أنهي إجراء؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل الإجراءات السريعة…', ph: 'اختار الإجراء', options: (v, L) => quickOpts(L), resets: ['what'],
        empty: 'مفيش إجراءات سريعة تقدر تعدّلها.' },
      { key: 'what', label: 'المطلوب', q: 'عايز تعدّل إيه؟', kind: 'choice', when: (v) => !!v.item, options: (v, L) => { const x = quickOf(L, v.item); const off = !!x && x.active === false;
        return [['edit', 'التفاصيل', 'الاسم واللينك والظهور'], ['toggle', off ? 'تفعيل' : 'إيقاف', off ? 'يرجع يظهر في القايمة' : 'يختفي من القايمة من غير ما يتمسح']]; } }],
      open: (v) => ({ quick: { act: v.what, id: v.item } }) },
    quickDelete: { title: 'حذف إجراء سريع', popup: 'تأكيد «تمسح؟»', btn: 'افتح التأكيد', icon: 'trash', steps: [
      { key: 'item', label: 'الإجراء', q: 'أنهي إجراء عايز تمسحه؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل الإجراءات السريعة…', ph: 'اختار الإجراء', options: (v, L) => quickOpts(L),
        empty: 'مفيش إجراءات سريعة تقدر تمسحها.' }],
      open: (v) => ({ quick: { act: 'del', id: v.item } }) },
    // «إعداد» (phase 3, decisions 13–15): the rest of the settings — its section, then the setting, its value, its popup
    settingAdd: { title: 'إضافة في الإعدادات', popup: 'بوب أب الإضافة', btn: 'افتحه', icon: 'plus', popupOf: (v) => SET_ADD_POP[v.what], steps: [
      { key: 'sec', label: 'القسم', q: 'تضيف في أنهي قسم؟', kind: 'choice', wait: 'بنحمّل الإعدادات…', options: (v, L) => setSecs('add', L), resets: ['what', 'name'] },
      { key: 'what', label: 'الإضافة', q: 'عايز تضيف إيه؟', kind: 'choice', auto: true, options: (v, L) => setWhat('add', v, L), resets: ['name'] },
      { key: 'name', label: 'الاسم', q: 'الاسم؟', kind: 'text', optional: true, max: 60, hint: 'تقدر تكتبه في البوب أب كمان', when: (v) => ['holiday', 'leaveType', 'deposit', 'doc'].includes(v.what) }],
      open: (v) => ({ settings: { kind: 'setting', act: 'add', sec: v.sec, what: v.what, name: v.name || '' } }) },
    setting: { title: 'تعديل إعداد', popup: 'بوب أب الإعداد', btn: 'افتحه', icon: 'sliders', popupOf: SET_EDIT_POP, steps: [
      { key: 'sec', label: 'القسم', q: 'الإعداد في أنهي قسم؟', kind: 'choice', wait: 'بنحمّل الإعدادات…', options: (v, L) => setSecs('edit', L), resets: ['field', 'item', 'group', 'value', 'text'] },
      { key: 'field', label: 'الإعداد', q: 'أنهي إعداد؟', kind: 'choice', long: 8, fuzzy: true, ph: 'اختار — اكتب أول حروف اسمه', options: (v, L) => setFields(v, L), resets: ['item', 'group', 'value', 'text'] },
      { key: 'item', label: 'العنصر', q: 'أنهي واحد؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل…', ph: 'اختار — اكتب أول حروف اسمه', when: (v) => fKind(v) === 'item', options: (v, L) => setItems(v, L), empty: 'مفيش حاجة هنا تتعدّل.' },
      { key: 'group', label: 'البيانات', q: 'أنهي بيانات؟', kind: 'choice', long: 10, fuzzy: true, when: (v) => fKind(v) === 'group', options: (v, L) => setGroups(v, L), empty: 'مفيش بيانات جاهزة.' },
      { key: 'value', label: 'القيمة الجديدة', q: 'القيمة الجديدة؟', kind: 'choice', long: 10, fuzzy: true, when: (v) => fKind(v) === 'choice' || fKind(v) === 'switch', options: (v, L) => setValues(v, L) },
      { key: 'text', label: 'القيمة الجديدة', q: 'القيمة الجديدة؟', kind: 'text', optional: true, max: 200, hint: 'تقدر تكتبها في البوب أب كمان', when: (v) => ['text', 'num', 'color'].includes(fKind(v)),
        check: (x, L, v) => (L.settingCheck && v ? L.settingCheck(v.sec, fKey(v), x) : '') }],
      open: (v) => ({ settings: { kind: 'setting', act: 'edit', sec: v.sec, field: v.field, item: v.item || '', group: v.group || '', value: v.value != null && v.value !== '' ? v.value : v.text || '' } }) },
    settingDelete: { title: 'حذف من الإعدادات', popup: 'تأكيد الحذف', btn: 'افتح التأكيد', icon: 'trash', popupOf: (v) => (v.what === 'wipe' ? '«امسح كل حاجة» بتاع منطقة الخطر' : 'تأكيد الحذف'), steps: [
      { key: 'sec', label: 'القسم', q: 'تمسح من أنهي قسم؟', kind: 'choice', wait: 'بنحمّل الإعدادات…', options: (v, L) => setSecs('delete', L), resets: ['what', 'item'] },
      { key: 'what', label: 'الحذف', q: 'عايز تمسح إيه؟', kind: 'choice', auto: true, options: (v, L) => setWhat('delete', v, L), resets: ['item'] },
      { key: 'item', label: 'العنصر', q: 'أنهي واحد؟', kind: 'choice', long: 10, fuzzy: true, wait: 'بنحمّل…', ph: 'اختار — اكتب أول حروف اسمه', when: (v) => !!v.what && v.what !== 'wipe',
        options: (v, L) => (L.settingItems ? L.settingItems(v.what) : []), empty: 'مفيش حاجة تتمسح.' }],
      open: (v) => ({ settings: { kind: 'setting', act: 'del', sec: v.sec, what: v.what, item: v.item || '' } }) },
  };

  // ---- the ask: an add / edit / delete of one of the flows, with what it already carries. An ask that says more than the steps
  // understand («زي الشهر اللي فات», a video's seconds and product) is not taken: the engine, or the assistant itself, reads it whole.
  const ADD = /\s(ضيف|ضيفلي|اضف|اضيف|اضيفه|اضافه|اعمل|اعملي|اعمللي|اعملها|سجل|سجلي|اسجل|عايز|عاوز|محتاج|افتح|افتحلي|جديد|جديده|نزل|انزل|new|add|create|record|open|make)\s/;
  // the verbs said by the member about himself too (Safwat 29 Nov — «عايز اغير حالة اوردر» was read as nothing): «اغير» · «نعدل» · «يتغير» …
  const EDIT = /\s(عدل|عدللي|تعديل|غير|غيرلي|تغيير|حدث|تحديث|اكد|اكدلي|تاكيد|اعدل|اعدلي|نعدل|يتعدل|اغير|اغيرلي|نغير|يتغير|احدث|نحدث|اكدله|edit|change|update|confirm|modify)\s/;
  const DEL = /\s(امسح|امسحلي|مسح|احذف|احذفلي|حذف|شيل|شيلي|امسحه|احذفه|نمسح|نحذف|اشيل|نشيل|delete|remove|trash)\s/;
  const READ = /\s(اعرف|اشوف|شوف|اعرض|اعرضلي|وريني|ورني|كام|كم|ايه|مين|فين|ليه|تقرير|ملخص|حساب|رصيد|show|list|how|report|summary|what|which)\s/;
  const N = { expense: /\s(ال)?(مصروف|مصاريف|مصروفات|expense|expenses)\s/, post: /\s(ال)?(بوست|بوستات|منشور|كاروسيل|ريل|post|carousel|reel)\s/,
    request: /\s(ال)?(طلب|request|ticket)\s/, maker: /\s(ال)?(مبتكر|مبتكره|فيندور|maker|vendor)\s/, order: /\s(ال)?(اوردر|order)\s/, product: /\s(ال)?(منتج|product)\s/ };
  const FILL = ['جديد', 'جديده', 'باسم', 'اسمه', 'اسمها', 'ل', 'لـ', 'للـ', 'لل', 'ده', 'دا', 'دي', 'من', 'على', 'علي', 'في', 'الموقع', 'لو', 'سمحت', 'ممكن', 'يا', 'named', 'called', 'a', 'an', 'the', 'for', 'new', 'please'];
  const words = (t) => t.split(' ').filter(Boolean);
  const isVerb = (w) => ADD.test(pad(w)) || EDIT.test(pad(w)) || DEL.test(pad(w));
  const isNoun = (w) => Object.keys(N).some((k) => N[k].test(pad(w)) || N[k].test(pad(w.replace(/^لل?/, '')))); // «للمبتكر» too
  // the words the steps do not know: not a verb, not a flow's noun, not a filler, not one the flow reads itself (known)
  const rest = (t, known) => words(t).filter((w) => !FILL.includes(w) && !isVerb(w) && !isNoun(w) && !(known && known(w)));
  // the same words as they were written (the letters the member typed), when the two splits agree
  const asSaid = (raw, t, list) => { const rw = String(raw).replace(/[؟?!.,،:;()«»"]/g, ' ').trim().split(/\s+/); const tw = words(t);
    if (rw.length !== tw.length) return list.join(' '); const used = new Set(); return list.map((w) => { const i = tw.findIndex((x, j) => x === w && !used.has(j)); if (i < 0) return w; used.add(i); return rw[i]; }).join(' '); };
  const TYPE_W = ['عميل', 'العميل', 'مبتكر', 'المبتكر', 'خاص', 'داخلي', 'عاجل', 'عاجله', 'customer', 'vendor', 'maker', 'internal', 'urgent'];
  const KIND_W = ['فيديو', 'الفيديو', 'video', 'بوست', 'منشور', 'ريل', 'كاروسيل'];
  const ORDER_W = ['حاله', 'الحاله', 'حالته', 'عربون', 'بعربون', 'بدون', 'غير', 'status', 'deposit', 'without', 'with', 'no'];
  // a maker's money: «عربون / مواصلات» come off his net, «إيداع / تصحيح» go on it — not an order's deposit («أكد الأوردر بعربون»), not an
  // expense («مصروف مواصلات»), not a withdrawal request on Dokan («طلب سحب»), not a read of his account («رصيد المبتكر كام»); a name or
  // more words = the engine's popup with them («عربون 300 لـ ‹مبتكر›»)
  const READ_MONEY = /\s(اعرف|اشوف|شوف|اعرض|اعرضلي|وريني|ورني|كام|كم|ايه|مين|فين|ليه|تقرير|ملخص|show|list|how|report|summary|what|which)\s/;
  const MONEY_W = ['عربون', 'العربون', 'مواصلات', 'المواصلات', 'اوبر', 'transport', 'سحب', 'اسحب', 'ايداع', 'اودع', 'تصحيح', 'خصم', 'اخصم', 'withdraw', 'deposit', 'correct',
    'correction', 'رصيد', 'الرصيد', 'رصيده', 'حساب', 'الحساب', 'حسابه', 'خارجي', 'جنيه', 'ج', 'egp'];
  function makerMoney(raw, t, p) {
    if (READ_MONEY.test(p) || ['order', 'expense', 'request', 'post', 'product'].some((k) => N[k].test(p))) return null;
    const kind = /\s(ال)?عربون\s/.test(p) ? 'عربون' : /\s(ال)?(مواصلات|اوبر|transport)\s/.test(p) ? 'مواصلات' : '';
    const maker = words(t).some((w) => N.maker.test(pad(w)) || N.maker.test(pad(w.replace(/^لل?/, ''))));
    const dep = /\s(ايداع|اودع|تصحيح|deposit|correct|correction)\s/.test(p);
    if (!kind && !(maker && (dep || /\s(سحب|اسحب|خصم|اخصم|withdraw)\s/.test(p)))) return null;
    const am = /(^|\s)(\d[\d,]*(?:\.\d+)?)(\s|$)/.exec(t);
    if (rest(t, (w) => MONEY_W.includes(w) || (!!am && w === am[2])).length) return null; // a maker's name or more: the engine reads it whole
    const pre = { direction: dep && !kind ? 'deposit' : 'withdraw' }; if (pre.direction === 'withdraw' && kind) pre.type = kind;
    const n = am ? Number(am[2].replace(/,/g, '')) : 0; if (n > 0 && n <= 10000000) pre.amount = String(n);
    return { id: 'makerMove', pre };
  }
  // one product's edit: what was said («السعر», «البراند», «المبتكر», «انشر» / «مسودة») is picked by itself when that product allows it
  const PE_VERB = /\s(انقل|نقل|انقله|انشر|انشره|نشر|move|publish)\s/;
  const PE_WANT = [['price', /\s(ال)?(سعر|سعره|اسعار|price|prices)\s/], ['brand', /\s(ل|لل|ال)?(براند|brand)\s/], ['maker', /\s(ل|لل|ال)?(مبتكر|متجر|maker|vendor|store)\s/],
    ['draft', /\s(ل|لل|ال)?(مسوده|draft)\s/], ['publish', /\s(انشر|انشره|نشر|publish)\s/]];
  const PE_W = /\s(ل|لل|ال)?(سعر|سعره|اسعار|price|prices|براند|brand|متجر|store|حاله|حالته|status|مسوده|draft|انقل|نقل|انقله|انشر|انشره|نشر|move|publish|تاني|اخر|اخري|other)\s/;

  // a maker's data: the part said («تليفون» → الاتصال, «البنك» → الحساب البنكي …) picked by itself, the rest of the words = his name
  const MK_WANT = [['bank', /\s(ال)?(بنك|بنكي|البنكي|ايبان|iban|bank)\s/], ['contact', /\s(ال)?(تليفون|تليفونه|موبايل|موبايله|رقم|رقمه|ايميل|ايميله|عنوان|عنوانه|سوشيال|phone|email|address)\s/],
    ['identity', /\s(ال)?(اسم|اسمه|حاله|حالته|فئه|فئات|فئته|name|status)\s/], ['terms', /\s(ال)?(اتفاق|التجاري|تجاري|مده|التصنيع|تصنيع|عموله|نسبه|نسبته|terms|commission)\s/]];
  const MK_W = /\s(ل|لل|ال)?(بيانات|بياناته|بنك|بنكي|البنكي|حساب|حسابه|ايبان|iban|bank|تليفون|تليفونه|موبايل|موبايله|رقم|رقمه|ايميل|ايميله|عنوان|عنوانه|سوشيال|phone|email|address|اسم|اسمه|حاله|حالته|فئه|فئات|فئته|name|status|اتفاق|التجاري|تجاري|مده|التصنيع|تصنيع|عموله|نسبه|نسبته|terms|commission|data|info)\s/;
  function makerEdit(raw, t, p) {
    if (READ_MONEY.test(p) || !words(t).some((w) => N.maker.test(pad(w)) || N.maker.test(pad(w.replace(/^لل?/, '')))) || !(EDIT.test(p) || /\s(بيانات|بياناته)\s/.test(p) && ADD.test(p)) || /(^|\s)\d/.test(t) || /\s(ال)?رصيد(ه)?\s/.test(p)
      || ['order', 'expense', 'request', 'post', 'product'].some((k) => N[k].test(p))) return null;
    const q = rest(t, (w) => MK_W.test(pad(w))); if (q.length > 4) return null; const name = asSaid(raw, t, q).slice(0, 80);
    const what = (MK_WANT.find(([, re]) => re.test(p)) || [])[0]; const want = {}; if (what) want.what = what; if (name) want.vendor = name;
    return { id: 'makerEdit', pre: { want } };
  }

  // Safwat 28 Nov («المحاسب الذكي لما اسئلو تقفيل حساب مبتكر يعمل زي بقيت التاسكات احدد المبتكر و يفتحلو بوب اب تقفيل حساب … و لو مقدم طلب
  // سحب يوريني و اقدر افتحوا واوفق عليه»): «قفّل حساب ‹مبتكر›» / «حاسب المبتكر» = the closing, «وافق على طلب سحب ‹مبتكر›» = the approval —
  // the maker's account flow on that choice (picked only when it is one of the member's options) and the name said picked when it is one
  const SETTLE = /\s(تقفيل|قفل|اقفل|قفلي|اقفلي|حاسب|احاسب|احساب|حاسبلي|تسويه|سوي|settle)\s/; const APPROVE = /\s(وافق|اوافق|موافقه|وافقلي|approve)\s/;
  const ACC_W = /\s(ل|لل|ال)?(تقفيل|قفل|اقفل|قفلي|اقفلي|حاسب|احاسب|احساب|حاسبلي|تسويه|سوي|settle|وافق|اوافق|موافقه|وافقلي|approve|حساب|حسابه|طلب|سحب|السحب|مبتكر|المبتكر|maker|vendor|withdraw|withdrawal|account)\s/;
  function makerAccount(raw, t, p) {
    const ap = APPROVE.test(p) && /\s(ال)?سحب\s/.test(p); const st = !ap && SETTLE.test(p) && (/\s((ال)?حساب(ه)?|احساب)\s/.test(p) || words(t).some((w) => N.maker.test(pad(w)) || N.maker.test(pad(w.replace(/^لل?/, '')))));
    if (!ap && !st) return null; if (['order', 'expense', 'post', 'product'].some((k) => N[k].test(p)) || /(^|\s)\d/.test(t)) return null;
    if (/\s(ال)?(شهر|اسبوع|سنه|يوم|نهارده|خزنه|بنك|month|week|year|day)\s/.test(p)) return null; // a period's or the company's account, not a maker's
    const q = rest(t, (w) => ACC_W.test(pad(w))); if (q.length > 4) return null; const name = asSaid(raw, t, q).slice(0, 80);
    const want = { direction: ap ? 'approve' : 'settle' }; if (name) want.vendor = name;
    return { id: 'makerMove', pre: { want } };
  }

  // ---- the settings asked in words (2026-11-29-settings-chat.md): a platform's link, a role or a member's access, an alert — what was
  // said (the platform, the action, a role's or a member's name, an alert's) is picked when its step comes; more words than the steps know
  // = the assistant reads it whole
  const S_ADD = /\s(ضيف|ضيفلي|اضف|اضيف|اضافه|اعمل|اعملي|اعمللي|انشئ|جديد|جديده|add|create|new)\s/;
  const S_EDIT = /\s(عدل|اعدل|عدللي|تعدل|تعديل|غير|اغير|غيرلي|تغيير|حدث|احدث|تحديث|edit|change|update|modify)\s/;
  const S_DEL = /\s(امسح|امسحلي|مسح|احذف|احذفلي|حذف|شيل|delete|remove)\s/;
  const S_CONN = /\s(اربط|اربطلي|اربطه|وصل|connect|link)\s/;
  const S_OFF = /\s(افصل|افصله|افصلي|فصل|unlink|disconnect)\s|الغي (ال)?ربط|الغاء (ال)?ربط/;
  const S_PAUSE = /\s(وقف|اوقف|وقفه|ايقاف|pause)\s/; const S_RESUME = /\s(كمل|شغل|رجع|resume)\s/; const S_TEST = /\s(اختبر|اختبار|جرب|test)\s/;
  const S_KEY = /\s(ال)?(مفتاح|مفاتيح|key|token|توكن)\s/;
  const INTEG_W = /\s(ال)?(ربط|منصه|منصات|مفتاح|مفاتيح|api|توكن|token|integration|integrations)\s/;
  const INTEG_STRONG = /\s(ال)?(منصه|منصات|مفتاح|مفاتيح|api|توكن|token|integration|integrations)\s/;
  const ROLE_W = /\s(ال)?(دور|ادوار|صلاحيه|صلاحيات|صلاحياته|role|roles|permission|permissions)\s/; const PERM_W = /\s(ال)?(صلاحيه|صلاحيات|صلاحياته|permission|permissions)\s/;
  const LEVEL_W = /\s(ال)?(مستوي|مستواه|level)\s/; const ALERT_W = /\s(ال)?(تنبيه|تنبيهات|اشعار|اشعارات|alert|alerts|notification|notifications)\s/;
  const MEMBER_W = /\s(ال)?(عضو|اعضاء|موظف|member)\s/;
  const SET_W = /^(ل|لل|ال)?(ربط|منصه|منصات|مفتاح|مفاتيح|api|توكن|token|دور|ادوار|صلاحيه|صلاحيات|صلاحياته|مستوي|مستواه|تنبيه|تنبيهات|اشعار|اشعارات|عضو|موظف|مخصص|مخصوص|مؤقت|مؤقتا|نهائي|خالص|تاني|اربط|اربطلي|اربطه|وصل|افصل|افصله|فصل|الغي|الغاء|وقف|اوقف|ايقاف|كمل|شغل|رجع|اختبر|اختبار|جرب|اتصال|الاتصال|اسمه|اسمها|باسم|اعدل|تعدل|اغير|احدث|انشئ|role|alert|member|level|key|connect|link|unlink|disconnect|pause|resume|test)$/;
  const known = (w) => SET_W.test(w) || isVerb(w);
  // a name said, among the system's: the same name, else the one name that holds it (a word or the whole)
  function nameIn(said, names) {
    const list = (names || []).map(String).filter(Boolean); const n0 = norm(said).replace(/^(لل|ل)(?=\S{3})/, ''); if (!n0 || !list.length) return '';
    const bare = (x) => norm(x).replace(/^ال/, ''); const exact = list.find((x) => norm(x) === n0 || bare(x) === n0.replace(/^ال/, '')); if (exact) return exact;
    const near = list.filter((x) => n0.length >= 3 && (norm(x).includes(n0) || bare(x).includes(n0.replace(/^ال/, '')))); return near.length === 1 ? near[0] : '';
  }
  function settingsAsk(raw, t, p, c) {
    if (['order', 'expense', 'request', 'post', 'product', 'maker'].some((k) => N[k].test(p))) return null; // another element's ask
    if (!ALERT_W.test(p)) { const ai = aiAsk(raw, t, p); if (ai) return ai; } // the AI's parts (phase 2) — before a platform's («مزود الصور جيميني»)
    const add = S_ADD.test(p); const edit = S_EDIT.test(p); const del = S_DEL.test(p);
    const plat = PLATFORMS.find(([, , re]) => re.test(t)) || null;
    if ((plat || INTEG_W.test(p)) && !ROLE_W.test(p) && !ALERT_W.test(p)) {
      const strong = INTEG_STRONG.test(p) || /ربط (ال)?منص/.test(t); if (!plat && !strong) return null; // «ربط» alone is not a platform's
      const off = S_OFF.test(p); const act = off ? 'unlink' : S_RESUME.test(p) && plat ? 'resume' : S_PAUSE.test(p) ? 'pause' : S_TEST.test(p) ? 'test' : S_KEY.test(p) && (edit || add) ? 'key' : '';
      const conn = S_CONN.test(p);
      if (!off && !act && !conn && !((add || edit || del) && (strong || INTEG_W.test(p)))) return null; // a platform named in passing («بيك أب بوسطة»)
      if (rest(t, (w) => known(w) || (!!plat && plat[2].test(w))).length > 2) return null;
      const id = off || (del && !act) ? 'integrationOff' : act ? 'integration' : conn || (add && !edit) ? 'integrationAdd' : 'integration';
      const want = {}; if (plat) { want.tab = plat[1]; want.platform = plat[0]; } if (act && act !== 'unlink') want.act = act;
      return { id, pre: { want } };
    }
    if (ALERT_W.test(p)) {
      if (MEMBER_W.test(p) || ROLE_W.test(p)) return null; // a member's own alerts / a role's: from their popups
      const said = asSaid(raw, t, rest(t, known)); if (words(norm(said)).length > 5) return null;
      if (del) return { id: 'alertDelete', pre: said ? { want: { rule: said } } : {} };
      const tog = S_PAUSE.test(p) || S_RESUME.test(p);
      if (edit || tog) { const want = {}; if (said) want.rule = said; if (tog) want.what = 'toggle'; return { id: 'alertEdit', pre: { want } }; }
      if (add) return { id: 'alertAdd', pre: said ? { name: said.replace(/^لل(?=\S{2})/, 'ال').replace(/^ل(?=[^ا]\S{2})/, '').slice(0, 80) } : {} }; // «للأوردرات …» = «الأوردرات …»
      return null;
    }
    if (ROLE_W.test(p) || LEVEL_W.test(p)) {
      const left = rest(t, known); const said = asSaid(raw, t, left); if (left.length > 4) return null;
      // a name said: a role's, else a member's (a word of it — «أحمد»), and a second role named for the member («لمشاهد»)
      const roleHit = nameIn(said, c.roles); const memHit = roleHit ? '' : nameIn(said, c.members) || left.map((w) => nameIn(w, c.members)).find(Boolean) || '';
      const toRole = memHit ? left.map((w) => nameIn(w, c.roles)).find(Boolean) || '' : '';
      if (add && !edit && !del && ROLE_W.test(p) && !PERM_W.test(p) && !memHit) return { id: 'roleAdd', pre: said && !roleHit && left.length <= 3 ? { name: said.slice(0, 40) } : {} };
      if (del && !memHit && !MEMBER_W.test(p)) return { id: 'roleDelete', pre: { want: roleHit ? { role: roleHit } : said ? { role: said } : {} } };
      if (!edit && !PERM_W.test(p)) return null;
      const want = {};
      if (memHit || MEMBER_W.test(p)) { want.of = 'member'; if (memHit) want.member = memHit; const what = LEVEL_W.test(p) ? 'level' : PERM_W.test(p) ? 'perms' : /\s(ال)?(دور|role)\s/.test(p) ? 'role' : ''; if (what) want.what = what; if (what === 'role' && toRole) want.newRole = toRole; }
      else if (roleHit || said || /\s(ال)?(دور|ادوار|role|roles)\s/.test(p)) { want.of = 'role'; if (roleHit || said) want.role = roleHit || said; if (PERM_W.test(p)) want.what = 'perms'; }
      return { id: 'access', pre: { want } };
    }
    return null;
  }

  // ---- phase 2 asked in words (decisions 8–10): a list by its name («أسباب الإلغاء», «حالات الأوردر», «شركات الشحن», «الخامات» …) with
  // the item or the new name after it; the AI's parts (an assistant, a rule / a skill, the providers, the routing, a template, the keeping
  // of the chats); a quick action. More words than the steps know = the assistant reads it whole.
  const LIST_SAID = [['tkCustomer', /(سبب|اسباب) (ال)?مشكل(ه)? (ال)?عميل/], ['tkVendor', /(سبب|اسباب) (ال)?مشكل(ه)? (ال)?مبتكر/], ['tkOutcome', /(نتيجه|نتايج|نتائج) (ال)?(اقفال|قفل)/],
    ['order', /حال(ه|ات) (ال)?(اوردر|اوردرات|order|orders)(\s|$)/], ['confirm', /حال(ه|ات) (ال)?تاكيد/], ['sub', /حال(ه|ات) (ال)?منتج(ات)?(\s|$)/],
    ['cancel', /(سبب|اسباب) (ال)?(الغاء|مسح)/], ['returns', /(سبب|اسباب) (ال)?(مرتجع|ارتجاع|استرجاع)/], ['shipping', /شرك(ه|ات) (ال)?شحن/],
    ['maker', /حال(ه|ات) (ال)?مبتكر(ين)?(\s|$)/], ['stop', /(سبب|اسباب) (ال)?(ايقاف|وقف)/], ['categories', /فئ(ه|ات) (ال)?مبتكر(ين)?/],
    ['styles', /(^|\s)(ال)?(ستايل|ستايلات|style|styles)(\s|$)/], ['materials', /(^|\s)(ال)?(خامه|خامات|material|materials)(\s|$)/],
    ['lot', /حال(ه|ات) (ال)?قطع(ه)?(\s|$)/], ['lotReason', /(سبب|اسباب) (ال)?دخول/], ['retCond', /(نتيجه|نتايج|نتائج) (ال)?فحص/], ['invRemove', /(سبب|اسباب) (ال)?شيل/],
    ['mood', /(حال(ه|ات)|تقييم(ات)?) (ال)?(عميل|عملاء)(\s|$)/], ['conv', /حال(ه|ات) (ال)?محادث(ه|ات)/], ['csTags', /(^|\s)(ال)?تاج(ز|ات)?(\s|$)/],
    ['ticket', /حال(ه|ات) (ال)?طلب(ات)?(\s|$)/], ['ticketType', /(نوع|انواع) (ال)?طلب(ات)?(\s|$)/], ['priorities', /(^|\s)(ال)?اولوي(ه|ات)(\s|$)/],
    ['expenses', /(نوع|انواع) (ال)?مصروف(ات)?/], ['subKinds', /(نوع|انواع) (ال)?اشتراك(ات)?/], ['post', /حال(ه|ات) (ال)?بوست(ات)?/], ['menu', /(القايمه|القائمه|قايمه|قائمه) (ال)?جانبيه|(^|\s)(ال)?(منيو|menu)(\s|$)/]];
  const L_VERB = /\s(اخفي|اخفيها|اخفيه|خبي|اخفاء|اظهر|اظهرها|ظهر|اظهار|رجع|رجعها|رجعه|ايقون(ه|ة)|icon|hide|show)\s/;
  const L_W = /^(ل|لل|ال)?(قايمه|قائمه|قوايم|قوائم|حاله|حالات|سبب|اسباب|جديد|جديده|اسم|اسمها|اسمه|اسمهم|بتاع|بتاعه|بتاعت|عنصر|نوع|انواع|بند|كمان|الاصلي|اصلي|مكانها|ايقونه|ايقونتها|ايقونته|اخفي|اخفيها|اخفيه|خبي|اظهر|اظهرها|ظهر|رجع|رجعها|رجعه|عملاء|lists?|list)$/;
  const lKnown = (w) => L_W.test(w) || isVerb(w) || S_ADD.test(pad(w)) || S_EDIT.test(pad(w)) || S_DEL.test(pad(w));
  const unL = (x) => String(x || '').replace(/^لل(?=\S{2})/, 'ال'); // «للعملاء» = «العملاء» (a single «ل» may be the name's own letter: «لينين»)
  // the lists that take «+ إضافة» / a removal = block 17's LIST_ADD / LIST_DEL (a test compares them): «ضيف» on any other list is not this
  const LIST_ADDS = ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'maker', 'stop', 'categories', 'styles', 'materials', 'invRemove', 'csTags', 'expenses', 'subKinds']; // 0178: maker = a follow-up label
  const LIST_DELS = ['order', 'confirm', 'sub', 'cancel', 'returns', 'shipping', 'maker', 'stop', 'categories', 'materials', 'brands', 'invRemove', 'csTags', 'expenses', 'subKinds'];
  function listAsk(raw, t, p) {
    if (/(تريند|اعلان|منافس)/.test(t)) return null; // the trends' and the ads' tags: the AI's own settings, not a list
    const hit = LIST_SAID.find(([, re]) => re.test(t)) || null;
    const generic = !hit && (/\s(ال)?(قايمه|قائمه|قوايم|قوائم)\s/.test(p) || /\s(ال)?(حاله|حالات)\s/.test(p) && /\s(اسم|اسمها|اسمه)\s/.test(p)) && !/\s(ال)?(اجراء|اجراءات)\s/.test(p);
    if (!hit && !generic) return null;
    const menu = !!hit && hit[0] === 'menu'; // «شيل ‹صفحة› من القائمة الجانبية» = hide it (a page never leaves the system from here)
    const add = S_ADD.test(p); const del = S_DEL.test(p) && !L_VERB.test(p) && !menu; const hide = /\s(اخفي|اخفيها|اخفيه|خبي|اخفاء|hide)\s/.test(p) || (menu && S_DEL.test(p)); const show = /\s(اظهر|اظهرها|ظهر|اظهار|show)\s/.test(p);
    const back = /\s(رجع|رجعها|رجعه)\s/.test(p) && /(الاصلي|اصلي|زي الاصل)/.test(t); const icon = /ايقون/.test(t) || /\sicon\s/.test(p);
    const edit = S_EDIT.test(p) || /\s(اسم|اسمها|اسمه)\s/.test(p) && !add || hide || show || back || icon;
    if (!add && !edit && !del) return null;
    if (READ.test(p) && !add && !del && !S_EDIT.test(p)) return null; // «اعرض حالات الأوردر»: a read
    if (/(^|\s)#?\d{3,}(\s|$)/.test(t)) return null; // an order's number: the order's own flow («غيّر حالة الأوردر 1234»)
    const id = hit ? hit[0] : ''; const t2 = hit ? t.replace(hit[1], ' ').replace(/\s+/g, ' ').trim() : t;
    // one thing's own value, not the list's: «غيّر حالة الأوردر لمكتمل» (an order's), «غيّر أولوية الطلب», «ضيف تاج للعميل», «ضيف خامة للمنتج» —
    // a list's edit says its name («اسم»), the list itself (a plural, «القايمة») or the side menu's acts
    if (id !== 'menu' && /\s(ل|لل)(منتج|عميل|اوردر|طلب|مبتكر)\s/.test(p)) return null;
    const plural = /\s(ال)?(حالات|اسباب|شركات|خامات|ستايلات|تاجز|تاجات|اولويات|انواع|فئات|نتايج|نتائج|قايمه|قائمه|قوايم|قوائم)\s/.test(p);
    if (edit && !add && !del && id !== 'menu' && !/\s(اسم|اسمها|اسمه)\s/.test(p) && !back && !plural) return null;
    const tw = words(t2); const cut = tw.findIndex((w) => w === 'الي' || w === 'الى' || w === 'ل' || w === 'لـ' || w === 'to');
    let item = rest(cut > 0 ? tw.slice(0, cut).join(' ') : t2, lKnown); let to = cut > 0 ? rest(tw.slice(cut + 1).join(' '), lKnown) : []; // «غيّر اسم حالة مكتمل لـ اتسلم»
    if (back && !item.length && to.length) { item = to; to = []; } // «رجّع الاسم الأصلي لحالة العميل متضايق»: the item, no new name
    if (item.length > 5 || to.length > 4) return null;
    if (id && ((add && !edit && !LIST_ADDS.includes(id)) || (del && !add && !edit && !LIST_DELS.includes(id)))) return null; // «ضيف حالة عميل»: a fixed list
    const said = unL(asSaid(raw, t, item)).slice(0, 60); const newName = unL(asSaid(raw, t, to)).slice(0, 40);
    const want = {}; if (id) { want.group = groupOfList(id); want.list = id; }
    if (del && !add && !edit) { if (said) want.item = said; return { id: 'listDelete', pre: { want } }; }
    if (add && !edit && !del) return { id: 'listAdd', pre: Object.assign({ want }, said ? { name: said } : {}) };
    if (!id && generic && !edit) return null;
    if (said) want.item = said; if (!id && /\s(اسم|اسمها|اسمه)\s/.test(p)) want.what = 'rename';
    if (id === 'menu') want.what = hide ? 'hide' : show ? 'show' : icon ? 'icon' : back ? 'reset' : 'label';
    else if (back) want.what = 'revert'; else if (/\s(اسم|اسمها|اسمه)\s/.test(p) || newName) want.what = 'rename';
    return { id: 'list', pre: Object.assign({ want }, newName ? { name: newName } : {}) };
  }
  const AI_AGENT = /\s(ل|لل|ال)?(مساعد|مساعدين|agent|assistant)\s/; const AI_KB = /\s(ال)?(قاعده|قواعد|سكيل|سكيلز|skill|skills)\s/; const AI_SKILL = /\s(ال)?(سكيل|سكيلز|skill|skills)\s/;
  const AI_PROV = /\s(ال)?(مزود|مزودين|provider|providers)\s|مصدر (ال)?ذكاء|مصادر (ال)?ذكاء/; const AI_ROUTE = /توزيع (ال)?موديلات|اختيار (ال)?موديل|(ال)?موديل واحد|routing/;
  const AI_TPL = /(قالب|قوالب) (ال)?تعليمات|تعليمات (ال)?(صور|فيديو|محتوي)/; const AI_KEEP = /تخزين (ال)?(محادثات|شات|شاتات)|مده (ال)?تخزين/;
  const AI_SRC = /\s(ال)?(مصدر|مصادر)\s/; const AI_BRAIN = /(ال)?مخ (ال)?خارجي/; const AI_ACC = /صلاحي(ه|ات) (ال)?طلبات (ال)?ذكيه/; /* 0185: «صلاحية الطلبات الذكية» */ const AI_AUTO = /بتشتغل لوحد|لوحدها/;
  const AI_SECT = [['image', /\s(ل|لل|ال)?(صور|صوره|image|images)\s/], ['video', /\s(ل|لل|ال)?(فيديو|فيديوهات|video)\s/], ['voice', /\s(ل|لل|ال)?(صوت|فويس|voice)\s/], ['text', /\s(ل|لل|ال)?(نصوص|نص|كتابه|محتوي|text)\s/]];
  const AI_CO = [['claude', /كلود|claude|انثروبيك|anthropic/], ['openai', /openai|اوبن ?اي|شات ?جي ?بي ?تي|chatgpt|(^|\s)gpt/], ['gemini', /جيميني|جيمناي|جيمني|gemini/], ['magnific', /magnific|ماجنيفيك|ماجنفيك/],
    ['higgsfield', /higgsfield|هيجز ?فيلد/], ['veo', /(^|\s)veo(\s|$)|جوجل فيو/]];
  const KEEP_SAID = [['24', /(^|\s)(24 ساعه|يوم واحد|يوم)(\s|$)/], ['48', /(^|\s)(48 ساعه|يومين)(\s|$)/], ['72', /(^|\s)(72 ساعه|3 ايام|تلات ايام)(\s|$)/], ['168', /اسبوع/], ['2160', /(3|تلات|تلت) شهور/], ['720', /(^|\s)شهر(\s|$)/]];
  const AI_W = /^(ل|لل|ال)?(مساعد|مساعدين|المساعد|قاعده|قواعد|سكيل|سكيلز|مزود|مزودين|مصدر|مصادر|ذكاء|الذكاء|توزيع|موديل|موديلات|اختيار|تلقائي|تلقائيا|واحد|قالب|قوالب|تعليمات|صور|فيديو|محتوي|نصوص|صوت|فويس|مخ|خارجي|تخزين|محادثات|شات|مده|بتشتغل|لوحدها|لوحده|ارشف|ارشفه|رجع|رجعه|خلي|خليه|خليها|شغل|اقفل|قفل|جديد|جديده|اسمه|اسمها|بتاع|agent|assistant|skill|skills|provider|routing)$/;
  const aiKnown = (w) => AI_W.test(w) || isVerb(w) || S_ADD.test(pad(w)) || S_EDIT.test(pad(w)) || S_DEL.test(pad(w)) || AI_CO.some(([, re]) => re.test(w)) || KEEP_SAID.some(([, re]) => re.test(w)) || /^\d+$/.test(w);
  function aiAsk(raw, t, p) {
    const add = S_ADD.test(p); const edit = S_EDIT.test(p); const sw = edit || /\s(شغل|اقفل|قفل|خلي|خليه|خليها)\s/.test(p); const arch = /\s(ارشف|ارشفه|ارشيف|archive)\s/.test(p); const del = S_DEL.test(p) || arch;
    const restore = /\s(رجع|رجعه)\s/.test(p) && AI_AGENT.test(p) && !add;
    const named = /\s(اسمه|اسمها|باسم)\s(.+)$/.exec(p); // «… اسمه مساعد المنتجات»: the name as written, its own words too
    const said = () => (named ? asSaid(raw, t, words(named[2])) : unL(asSaid(raw, t, rest(t, aiKnown)))).slice(0, 60);
    const sect = (AI_SECT.find(([, re]) => re.test(p)) || [])[0]; const co = (AI_CO.find(([, re]) => re.test(t)) || [])[0];
    if (AI_PROV.test(p)) { if (!sw && !add) return null; const want = {}; if (sect) want.section = sect; if (co) want.company = co; return { id: 'ai', pre: { what: 'provider', want } }; }
    if (AI_ROUTE.test(t)) { if (!sw && !add) return null; return { id: 'ai', pre: { what: 'routing', want: { route: 'mode' } } }; }
    if (AI_TPL.test(t)) { const tk = sect === 'image' ? 'img' : sect === 'video' ? 'vid' : sect === 'text' ? 'txt' : ''; const want = tk ? { tkind: tk } : {};
      if (del) return { id: 'aiDelete', pre: { what: 'template', want } }; if (add && !edit) return { id: 'aiAdd', pre: { what: 'template', want } }; if (edit) return { id: 'ai', pre: { what: 'template', want } }; return null; }
    if (AI_KEEP.test(t) || AI_BRAIN.test(t) || AI_ACC.test(t)) { if (!sw && !add) return null; const want = { part: AI_KEEP.test(t) ? 'keep' : AI_ACC.test(t) ? 'access' : 'brain' };
      // 0185: «صلاحية الطلبات الذكية ل…» — the phrase is not the assistant's name (its words stay known only here)
      const n = want.part === 'access' && !named ? unL(asSaid(raw, t, rest(t.replace(AI_ACC, ' ').replace(/\s+/g, ' '), aiKnown))).slice(0, 60) : said(); if (n) want.agent = n;
      const k = (KEEP_SAID.find(([, re]) => re.test(t)) || [])[0]; if (k && want.part === 'keep') want.keep = k; return { id: 'ai', pre: { what: 'agent', want } }; }
    if (AI_KB.test(p)) {
      const what = AI_SKILL.test(p) ? 'skill' : 'rule'; const n = said(); if (words(norm(n)).length > 5) return null;
      if (AI_AUTO.test(t) && add) return { id: 'aiAdd', pre: { what: 'autoRule', want: n ? { agent: n } : {} } };
      if (del) return { id: 'aiDelete', pre: { what, want: n ? { item: n } : {} } };
      if (add && !edit) return { id: 'aiAdd', pre: { what, want: n ? { agent: n } : {} } };
      if (edit) return { id: 'ai', pre: { what, want: n ? { item: n } : {} } };
      return null;
    }
    if (AI_SRC.test(p) && AI_AGENT.test(p) && add) { const n = said(); return { id: 'aiAdd', pre: { what: 'source', want: n ? { agent: n } : {} } }; }
    if (AI_AGENT.test(p)) {
      const n = said(); if (words(norm(n)).length > 4) return null;
      if (restore) return { id: 'ai', pre: { what: 'agent', want: Object.assign({ part: 'restore' }, n ? { agent: n } : {}) } };
      if (del) return { id: 'aiDelete', pre: { what: 'agent', want: n ? { agent: n } : {} } };
      if (add && !edit) return { id: 'aiAdd', pre: Object.assign({ what: 'agent' }, n ? { name: n } : {}) };
      if (edit) return { id: 'ai', pre: { what: 'agent', want: n ? { agent: n } : {} } };
    }
    return null;
  }
  const QUICK_W = /(ال)?اجراء(ات)? (ال)?سريع(ه)?|quick ?actions?/;
  const Q_W = /^(ل|لل|ال)?(اجراء|اجراءات|سريع|سريعه|جديد|جديده|اسمه|اسمها|بتاع|يفتح|صفحه|الصفحه|quick|action|actions)$/;
  function quickAsk(raw, t, p) {
    if (!QUICK_W.test(t)) return null;
    const add = S_ADD.test(p); const edit = S_EDIT.test(p); const del = S_DEL.test(p); const tog = S_PAUSE.test(p) || S_RESUME.test(p) || /\s(فعل|فعله|تفعيل)\s/.test(p);
    const left = rest(t.replace(QUICK_W, ' ').replace(/\s+/g, ' ').trim(), (w) => Q_W.test(w) || isVerb(w) || S_PAUSE.test(pad(w)) || S_RESUME.test(pad(w)) || /^(فعل|فعله|تفعيل)$/.test(w));
    if (left.length > 5) return null; const said = unL(asSaid(raw, t, left)).slice(0, 60);
    if (del) return { id: 'quickDelete', pre: said ? { want: { item: said } } : {} };
    if (edit || tog) { const want = {}; if (said) want.item = said; if (tog) want.what = 'toggle'; return { id: 'quick', pre: { want } }; }
    if (add) return { id: 'quickAdd', pre: said ? { want: { page: said } } : {} };
    return null;
  }

  // ---- phase 3 asked in words (decision 17): a setting by its name with its value after it («خلي يوم الصرف 25», «بداية الأسبوع الأحد»,
  // «شغّل السحب التلقائي»); an item of a settings list («ضيف عطلة …», «امسح قاعدة العربون …», «ارفع السجل التجاري»); the data («صدّر
  // الأوردرات», «امسح كل البيانات»). A read («يوم الصرف كام؟») is the engine's; another element's noun is its own flow; a name with no
  // verb is not an ask («اسم الشركة» in a sentence).
  const SET_SAID = [
    ['hr', 'num|payDay', /يوم (ال)?(صرف|قبض)|(ميعاد|معاد) (صرف )?(ال)?(مرتبات|مرتب)/], ['general', 'choice|week', /(بدايه|اول يوم في|اول يوم) (ال)?اسبوع/],
    ['general', 'choice|clock', /(تنسيق|نظام|فورمات|شكل) (ال)?(وقت|ساعه)|(^|\s)(12|24) ساعه/], ['general', 'choice|dateFmt', /(تنسيق|فورمات|شكل) (ال)?تاريخ/],
    ['general', 'text|company', /(^|\s)اسم (ال)?شركه/], ['general', 'text|legal', /(ال)?اسم (ال)?قانوني/], ['general', 'text|email', /(ايميل|بريد) (ال)?(تواصل|شركه)/],
    ['general', 'text|phone', /(تليفون|هاتف|موبايل) (ال)?شركه/], ['general', 'text|crNo', /رقم (ال)?سجل (ال)?تجاري/], ['general', 'text|taxNo', /رقم (ال)?بطاقه (ال)?ضريبيه/],
    ['general', 'text|vatNo', /(رقم )?(تسجيل )?(ال)?قيمه (ال)?مضافه/], ['general', 'text|site', /(ال)?موقع (ال)?(الكتروني|الإلكتروني)( لل?شركه)?/],
    ['brand', 'choice|font.head', /خط (ال)?عناوين/], ['brand', 'choice|font.body', /خط (ال)?(كلام|سيستم|نص|نصوص)|(ال)?خط (ال)?اساسي/],
    ['brand', 'act|@reset', /(رجع|ارجع) (ال)?(الوان|ألوان|هويه)( و ?(ال)?خطوط)? (لل)?(اصلي|اصل)/], ['brand', 'page|@favicon', /(ايقونه|ايكون) (ال)?متصفح|favicon/],
    ['brand', 'page|@loader', /شاشه (ال)?تحميل|preloader/], ['brand', 'page|@logo', /(^|\s)(ال)?لوجو(\s|$)/],
    ['hr', 'multi|workDays', /ايام (ال)?(شغل|عمل|دوام)/], ['hr', 'choice|workTo', /(نهايه|اخر) (ال)?(دوام|شغل)/],
    ['hr', 'choice|workFrom', /(ساعات|مواعيد|معاد|ميعاد) (ال)?(شغل|عمل|دوام)( (ال)?رسمي(ه)?)?|(بدايه|اول) (ال)?دوام/],
    ['hr', 'switch|countOT', /(احتساب|حساب) (ال)?(اوفر ?تايم|وقت (ال)?اضافي)/], ['hr', 'choice|confirmBy', /(بيؤكد|يؤكد|بياكد|ياكد|تاكيد) (ال)?(اوفر ?تايم|وقت (ال)?اضافي)/],
    ['hr', 'switch|presence', /تاكيد (ال)?تواجد/], ['hr', 'switch|autoMissing', /(ال)?انصراف (ال)?ناقص/], ['hr', 'choice|leaveYearEnd', /رصيد (ال)?اجازات/],
    ['hr', 'choice|dayDivisor', /سعر (ال)?يوم/], ['hr', 'page|@evalRules', /قواعد (ال)?(تقييم|بونص)/],
    ['makers', 'choice|delay.lead', /مده (ال)?تصنيع/], ['makers', 'choice|delay.start', /نقطه (ال)?بدايه/], ['makers', 'multi|delay.stop', /(بتوقف|يوقف|توقف|وقف) (ال)?عداد/],
    ['makers', 'popup|@fake', /(ال)?خصم (ال)?وهمي/], ['makers', 'choice|rate', /(نسبه|عموله) (ابتكر|العموله) (ال)?افتراضي(ه)?|(ال)?(نسبه|عموله) (ال)?افتراضي(ه)?/],
    ['inventory', 'switch|firstWarehouse', /(ال)?سحب (ال)?(تلقائي|اوتوماتيك|اوتوماتيكي)/], ['inventory', 'choice|returnDefault', /(ال)?مرتجع (ال)?سليم/],
    ['inventory', 'num|returnWait', /(ال)?مرتجع (ال)?مستني/], ['inventory', 'num|consolidationAlert', /تاخير (ال)?تجميع/], ['inventory', 'num|photoMax', /قطع(ه)? (ال)?تصوير/],
    ['payments', 'multi|days', /(ايام|دوريه|معاد|ميعاد) (ال)?تحويل/], ['payments', 'choice|min', /(ال)?حد (ال)?ادني (لل)?تحويل/],
    ['payments', 'text|prefix', /بادئه (ال)?فاتوره/], ['payments', 'choice|invLang', /لغه (ال)?فاتوره/], ['payments', 'text|footer', /ملاحظه (اسفل|تحت) (ال)?كشف/],
    ['payments', 'act|@preview', /معاينه (ال)?كشف/],
    ['security', 'switch|force2fa', /(ال)?تحقق بخطوتين|2fa|two ?factor/], ['security', 'choice|lockAttempts', /(قفل|اقفل) (ال)?دخول بعد|عدد (ال)?محاولات/],
    ['security', 'choice|lockMinutes', /مده (ال)?قفل/], ['security', 'switch|idle', /انتهاء (ال)?جلسه/], ['security', 'choice|pwMin', /(ال)?حد (ال)?ادني (ل)?كلمه (ال)?سر|طول (ال)?باسورد/],
    ['security', 'act|@signOut', /خروج من (كل )?(ال)?اجهزه/], ['security', 'item|@unlock', /فك (ال)?قفل/],
    ['activity', 'switch|permAlert', /تنبيه (عند )?تغيير (ال)?(صلاحيات|ادوار)/], ['activity', 'switch|sensitiveViews', /تسجيل (عمليات )?(ال)?عرض/]];
  const SET_ON = /\s(شغل|شغلي|فعل|فعلي|فعله|تفعيل|افتح|enable|on)\s/; const SET_OFF = /\s(اقفل|قفل|اقفلي|اقفله|وقف|اوقف|وقفه|ايقاف|عطل|الغي|disable|off)\s/;
  const SET_VERB = /\s(خلي|خليه|خليها|خلى|غير|غيرلي|عدل|عدللي|تعديل|تغيير|حدث|تحديث|شغل|شغلي|فعل|فعلي|فعله|تفعيل|اقفل|قفل|اقفلي|اقفله|وقف|اوقف|وقفه|عطل|الغي|رجع|ارجع|افتح|اعرض|فك|edit|change|set|update|enable|disable)\s/;
  const SET_ITEMS = [['hr', 'holiday', /(^|\s)(ال)?(عطله|عطلات|اجازه رسميه|اجازات رسميه)(\s|$)/], ['hr', 'leaveType', /(نوع|انواع) (ال)?اجاز(ه|ات)/],
    ['hr', 'schedule', /وقت (ال)?(عمل|شغل|دوام) (ال)?مخصص|(مواعيد|ساعات) (ال)?(عمل|شغل|دوام) (ال)?(مخصوص(ه)?|مخصص(ه)?)/],
    ['makers', 'deposit', /(قاعده|قواعد) (ال)?عربون/], ['docs', 'doc', /(ورقه|اوراق) (ال)?رسمي(ه)?/]];
  // a paper uploaded by its type («ارفع السجل التجاري») — the paper's type in its popup (block 17's DOC_TYPES)
  const DOC_KINDS = [['السجل التجاري', /(ال)?سجل (ال)?تجاري/], ['البطاقة الضريبية', /(ال)?بطاقه (ال)?ضريبيه/], ['شهادة القيمة المضافة', /شهاده (ال)?قيمه (ال)?مضافه/],
    ['عقد التأسيس', /عقد (ال)?تاسيس/], ['عقد إيجار', /عقد (ال)?ايجار/], ['رخصة', /(^|\s)(ال)?رخصه(\s|$)/], ['توكيل', /(^|\s)(ال)?توكيل(\s|$)/]];
  const DOC_UP = /\s(ارفع|ارفعلي|رفع|upload)\s/;
  const SET_KNOWN = /^(ل|لل|ال)?(خلي|خليه|خليها|خلى|يبقي|يبقى|تبقي|تبقى|يكون|تكون|الي|الى|لحد|يوم|كل|الاعدادات|اعدادات|اعداد|الاعداد|ايام|دقيقه|دقايق|دقائق|ساعه|ساعات|محاوله|محاولات|جنيه|افتراضي|افتراضيه|رسمي|رسميه)$/;
  // a name said after «لـ»: «للأوردرات» = «الأوردرات» (a single «ل» may be the name's own letter)
  const unLL = (x) => String(x || '').replace(/^لل(?=\S{2})/, 'ال').replace(/^ل(?=[^ا\s]\S{2})/, '');
  // the data sheets said by their usual name = their id (block 28's IBData groups); anything else is matched by its letters at its step
  const DATA_SAID = [['vendorMoves', /حركات (ال)?مبتكر/], ['accountMoves', /حركات (ال)?(حساب|حسابات)/], ['vendorSecure', /(بيانات )?(ال)?مبتكرين (ال)?حساسه|(ال)?بنك (ال)?مبتكر/],
    ['orderEdit', /تاكيد (ال)?اوردرات|عربون (ال)?اوردرات/], ['subEdit', /منتجات (ال)?اوردرات|(ال)?اوردرات (ال)?فرعيه|سطور (ال)?اوردرات/],
    ['orders', /(^|\s)(ال)?(اوردر|اوردرات|order|orders)(\s|$)/], ['vendors', /(^|\s)(ال)?(مبتكر|مبتكرين|makers|vendors)(\s|$)/], ['expenses', /(^|\s)(ال)?(مصروف|مصروفات|مصاريف|حسابات)(\s|$)/],
    ['customers', /(^|\s)(ال)?(عميل|عملاء)(\s|$)/], ['tickets', /(^|\s)(ال)?طلبات(\s|$)/], ['team', /(^|\s)(ال)?(فريق|موظفين)(\s|$)/], ['holidays', /(^|\s)(ال)?(عطله|عطلات)(\s|$)/],
    ['lists', /(^|\s)(ال)?(اسباب|شركات (ال)?شحن)(\s|$)/], ['stock', /(^|\s)(ال)?(مخزن|مخزون)(\s|$)/], ['products', /(^|\s)(ال)?(منتج|منتجات|products)(\s|$)/], ['attendance', /(ال)?(حضور|انصراف)/]];
  const SET_DATA = /^(صدر|صدرلي|تصدير|اكسبورت|export|استورد|استوردلي|استيراد|امبورت|import|قالب|قوالب|اكسل|excel|شيت|نسخه|كامله|احتياطيه|backup|بيانات|داتا|ملف|data)$/;
  function settingAsk(raw, t, p) {
    if (READ.test(p) && !/(^|\s)اعرض (ال)?(معاينه|كشف)/.test(t)) return null;
    if (['order', 'expense', 'request', 'post', 'product', 'maker'].some((k) => N[k].test(p)) && !/(صدر|تصدير|استورد|استيراد|export|import|قالب)/.test(t)) return null;
    const add = S_ADD.test(p) || DOC_UP.test(p); const edit = S_EDIT.test(p); const del = S_DEL.test(p);
    // the data (decision 15)
    if (/(امسح|احذف|مسح|حذف|صفر|صفري) (كل )?(ال)?(بيانات|داتا|data)( (ال)?سيستم)?|صفر (ال)?سيستم/.test(t)) return { id: 'settingDelete', pre: { sec: 'data', what: 'wipe' } };
    const dx = /(^|\s)(صدر|صدرلي|تصدير|اكسبورت|export)(\s|$)/.test(t) ? '@export' : /(^|\s)(استورد|استوردلي|استيراد|امبورت|import)(\s|$)/.test(t) ? '@import'
      : /(قالب|قوالب) (ال)?(اكسل|excel|شيت|استيراد|بيانات)/.test(t) ? '@template' : /(ال)?نسخه (ال)?(كامله|احتياطيه)|(^|\s)backup(\s|$)/.test(t) ? '@full' : '';
    if (dx) {
      const left = words(t).filter((w) => !FILL.includes(w) && !isVerb(w) && !SET_DATA.test(w.replace(/^(ال|لل|ل)(?=\S{2})/, '')));
      if (left.length > 4) return null; const said = unLL(asSaid(raw, t, left)).slice(0, 60);
      const want = { field: (dx === '@full' ? 'act|' : 'group|') + dx }; const gid = (DATA_SAID.find(([, re]) => re.test(norm(said))) || [])[0];
      if (said && dx !== '@full') want.group = gid || said;
      return { id: 'setting', pre: { sec: 'data', want } };
    }
    // a paper uploaded by its type
    const dk = DOC_UP.test(p) ? DOC_KINDS.find(([, re]) => re.test(t)) : null;
    if (dk) return { id: 'settingAdd', pre: { sec: 'docs', what: 'doc', name: dk[0] } };
    // an item of a list (decision 15)
    const it = SET_ITEMS.find(([, , re]) => re.test(t)); const conf = /\s(اكد|اكدها|اكدلي|تاكيد|confirm)\s/.test(p);
    if (it && (add || edit || del || conf)) {
      const [sec, what, re] = it; const m0 = re.exec(t); const after = t.slice(m0.index + m0[0].length).trim();
      const left = words(after).filter((w) => !FILL.includes(w) && !isVerb(w) && !SET_KNOWN.test(w)); if (left.length > 5) return null;
      const said = unLL(asSaid(raw, t, left)).slice(0, 60);
      if (del && what !== 'leaveType') return { id: 'settingDelete', pre: { sec, what, want: said ? { item: said } : {} } };
      if (add && !edit && !del) return { id: 'settingAdd', pre: { sec, what, name: what === 'schedule' ? '' : said } };
      const fk = { holiday: 'item|@holidayConfirm', schedule: 'item|@schedule', deposit: 'item|@deposit', doc: 'item|@doc' }[what]; if (!fk) return null;
      const want = { field: fk }; if (said) want.item = said; return { id: 'setting', pre: { sec, want } };
    }
    // a setting by its name — with a verb («خلي» / «غيّر» / «شغّل» / «اقفل» …) or the value after «لـ»
    const hit = SET_SAID.find(([, , re]) => re.test(t)); if (!hit) return null;
    const [sec, fk, re] = hit; const kind = fk.split('|')[0]; const m0 = re.exec(t);
    const after = t.slice(m0.index + m0[0].length).trim().replace(/^(ل|لـ|الي|الى|to|=|يبقي|يبقى|تبقي|تبقى|يكون|تكون)\s+/, '');
    const short = words(t).length <= 6;
    if (!SET_VERB.test(p) && !/\s(ل|لـ|الي|الى)\s/.test(p) && !(short && (after || kind === 'act' || kind === 'page'))) return null;
    const want = { field: fk };
    if (kind === 'switch') { const on = SET_ON.test(p); const off = SET_OFF.test(p); if (on !== off) want.value = on ? 'on' : 'off'; }
    else if (fk === 'choice|clock') { const n = /(^|\s)(12|24)(\s|$)/.exec(t); if (n) want.value = n[2]; }
    else if (kind === 'num') { const n = /(\d+)/.exec(after); if (n) want.text = n[1]; }
    else if (kind === 'choice') { const n = /(^|\s)(\d+)(\s|$)/.exec(after); const left = words(after).filter((w) => !FILL.includes(w) && !SET_KNOWN.test(w)); const said = n ? n[2] : asSaid(raw, t, left).slice(0, 60); if (said) want.value = said; }
    else if (kind === 'text' || kind === 'color') { const left = words(after).filter((w) => !FILL.includes(w)); if (left.length > 8) return null; const said = asSaid(raw, t, left).replace(/^(لل|ل)(?=\S{2})/, '').slice(0, 120); if (said) want.text = said; }
    else if (kind === 'item') { const left = words(after).filter((w) => !FILL.includes(w) && !SET_KNOWN.test(w) && !/^(عن|على|علي)$/.test(w)); const said = asSaid(raw, t, left).slice(0, 60); if (said) want.item = said; }
    return { id: 'setting', pre: { sec, want } };
  }

  function detect(text, ctx) {
    const c = ctx || {}; const raw = String(text == null ? '' : text).trim(); const t = norm(raw); if (!t) return null;
    const p = pad(t); if (words(t).length > 14) return null;
    // phase 2 (2026-11-29-settings-chat.md): a list by its name, a quick action — before a maker's («حالات المبتكر», «فئات المبتكرين»)
    // and an order's («حالة الأوردر» with no number) and an expense's («نوع مصروف»)
    const la = listAsk(raw, t, p); if (la) return la;
    const qa = quickAsk(raw, t, p); if (qa) return qa;
    const s3 = settingAsk(raw, t, p); if (s3) return s3; // phase 3 (decision 17): the rest of the settings — before a maker's money («قاعدة العربون», «السحب التلقائي»)
    const ma = makerAccount(raw, t, p); if (ma) return ma; // «قفّل حساب المبتكر» / «وافق على طلب سحب»: his account, not a move
    const mm = makerMoney(raw, t, p); if (mm) return mm; // before the reads: «تصحيح رصيد المبتكر» is an edit, not his balance asked
    const me = makerEdit(raw, t, p); if (me) return me; // before the reads too: «عدّل الحساب البنكي للمبتكر» is his bank, not an account read
    if (READ.test(p)) return null;
    const se = settingsAsk(raw, t, p, c); if (se) return se; // the settings (2026-11-29-settings-chat.md): the developer's work
    const add = ADD.test(p); const edit = EDIT.test(p); const del = DEL.test(p); const num = /(^|\s)\d[\d,]*(\.\d+)?(\s|$)/.test(t);
    // a team request — not «طلب سحب» (a maker's withdrawal) nor a request read
    if (N.request.test(p) && add && !/\sسحب\s/.test(p)) {
      if (/\s(اجازه|اجازات|سلفه|عن بعد|من البيت|remote|leave|advance)\s/.test(p)) return null; // the HR popups: the engine opens them as said
      const type = /\s(ل|لل)?(عميل|العميل|customer)\s/.test(p) ? 'customer' : /\s(ل|لل)?(مبتكر|المبتكر|vendor|maker)\s/.test(p) ? 'vendor' : /\s(خاص|داخلي|internal)\s/.test(p) ? 'internal' : '';
      if (rest(t, (w) => TYPE_W.includes(w) || TYPE_W.includes(w.replace(/^لل?/, ''))).length) return null; // a title said: the engine's «طلب جديد» with it
      const pre = type ? { type } : {}; if (/\s(عاجل|عاجله|urgent)\s/.test(p) && type) pre.priority = 'urgent'; // the priority is asked after the type
      return { id: 'request', pre };
    }
    if (N.product.test(p) && del) { const q = rest(t, (w) => w === 'sku'); if (q.length > 8) return null; const qs = asSaid(raw, t, q).slice(0, 80); return { id: 'trash', pre: qs ? { q: qs } : {} }; }
    if (N.product.test(p) && (edit || PE_VERB.test(p))) {
      const q = rest(t, (w) => w === 'sku' || PE_W.test(pad(w))); if (q.length > 8) return null; const qs = asSaid(raw, t, q).slice(0, 80);
      const want = (PE_WANT.find(([, re]) => re.test(p)) || [])[0]; const pre = qs ? { q: qs } : {}; if (want) pre.want = { what: want };
      return { id: 'productEdit', pre };
    }
    // task 8: a shipment's stage («غيّر مرحلة شحنة الأوردر 184265») — before the order's own edit
    if (/\s(ال)?(شحنه|شحنات|الشحنه|shipment)\s/.test(p) && (edit || /\s(ال)?مرحله\s/.test(p))) {
      const on = /(^|\s)#?(?:ib-?)?(\d{2,})(\s|$)/.exec(t); return { id: 'shipStage', pre: on ? { order: on[2] } : {} }; }
    if (N.order.test(p) && edit) {
      const on = /(^|\s)#?(\d{2,})(\s|$)/.exec(t); const order = on ? on[2] : '';
      const confirm = /\s(اكد|اكدلي|تاكيد|confirm)\s/.test(p); const st = ORDER_ST.find((x) => p.includes(pad(norm(x))));
      if (order && (st || (confirm && /عربون|deposit/.test(p)))) return null; // all said: the engine opens its popup as before
      const stW = ORDER_ST.flatMap((x) => words(norm(x))); if (rest(t, (w) => w === order || w === '#' + order || ORDER_W.includes(w) || stW.includes(w)).length > 1) return null;
      const pre = {}; if (order) pre.order = order; if (confirm) pre.what = 'confirm'; else if (st) { pre.what = 'status'; pre.status = st; }
      return { id: 'order', pre };
    }
    if ((N.post.test(p) || /\s(فيديو|الفيديو|video)\s/.test(p) && add) && add) {
      const cut = p.search(/\s(عن|about)\s/); const head = cut >= 0 ? p.slice(0, cut).trim() : t;
      if (rest(head, (w) => KIND_W.includes(w)).length) return null; // a video's length, a product, a style: the designer reads it whole
      const pre = {}; if (/\s(كاروسيل|carousel)\s/.test(p)) pre.kind = 'carousel'; else if (/\s(ريل|فيديو|الفيديو|reel|video)\s/.test(p)) pre.kind = 'video'; else pre.kind = 'post';
      const idea = cut >= 0 ? raw.split(/\s(?:عن|about)\s/).slice(1).join(' ').trim() : ''; if (idea) pre.idea = idea.slice(0, 500);
      return { id: 'post', pre };
    }
    if (N.expense.test(p) && add) {
      if (num) return null; // the amount said: the engine's money entry (block 27) opens the accounts' popup filled, as before
      const kinds = (c.kinds || BASE_KINDS).map((k) => norm(Array.isArray(k) ? k[0] : k)); const kindW = (w) => kinds.includes(w) || kinds.includes('ال' + w);
      const left = rest(t, (w) => kindW(w) || ['سحب', 'ايداع', 'اودع', 'withdraw', 'deposit'].includes(w));
      if (left.length > 3) return null; // «زي الشهر اللي فات»: more than the steps know
      const pre = { direction: /\s(ايداع|اودع|deposit)\s/.test(p) ? 'deposit' : 'withdraw' };
      const kind = (c.kinds || BASE_KINDS).map((k) => (Array.isArray(k) ? k[0] : k)).find((k) => k !== 'المصروفات' && (p.includes(pad(norm(k))) || p.includes(pad(norm(k).replace(/^ال/, ''))))); if (kind) pre.category = kind;
      if (left.length) pre.details = asSaid(raw, t, left).slice(0, 200);
      return { id: 'expense', pre };
    }
    // a maker: not a maker's money (the engine's «عربون» / «مواصلات» / his account), and a name said = the engine's «إضافة مبتكر» with it
    if (N.maker.test(p) && add && !num && !/\s(عربون|مواصلات|سحب|ايداع)\s/.test(p)) return rest(t).length ? null : { id: 'maker', pre: {} };
    return null;
  }

  // ---- the state and its steps
  function create(id, pre) {
    const def = FLOWS[id]; if (!def) return null;
    const v = {}; const p = pre || {}; const w = Object.assign({}, p.want || {});
    // a value said for a step that an earlier one resets (a list's new name — its list, item and act are picked first) waits in `want`
    // for its step, else that earlier pick would drop it
    const reset = new Set(def.steps.flatMap((s) => s.resets || []));
    for (const s of def.steps) if (p[s.key] != null && p[s.key] !== '' && s.kind !== 'products' && s.kind !== 'maker') { if (reset.has(s.key)) w[s.key] = p[s.key]; else v[s.key] = p[s.key]; }
    return { id, values: v, skipped: {}, q: p.q || '', draft: '', err: '', phase: 'ask', done: false, loading: false, want: w };
  }
  const live = (st) => FLOWS[st.id].steps.filter((s) => !s.when || s.when(st.values));
  function current(st) {
    if (!st || st.done) return null;
    return live(st).find((s) => st.values[s.key] == null && !st.skipped[s.key]) || null;
  }
  const digitsOf = (x) => String(x == null ? '' : x).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[^\d]/g, '');
  // `L` (the page's lists) lets a word be checked against the system before the popup (a role's name taken — 2026-11-29-settings-chat.md)
  function answer(st, key, value, L) {
    const s = FLOWS[st.id].steps.find((x) => x.key === key); if (!s) return 'invalid';
    if (s.kind === 'number') { const n = Number(String(value == null ? '' : value).replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[,٬\s]/g, ''));
      if (!Number.isFinite(n) || n <= 0) return 'اكتب رقم أكبر من صفر'; if (n > 10000000) return 'الرقم كبير أوي'; st.values[key] = String(Math.round(n * 100) / 100); }
    else if (s.kind === 'text') { let x = String(value == null ? '' : value).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
      if (s.digits) { x = digitsOf(x); if (!x || x.length < 2 || x.length > 12) return 'اكتب الرقم (أرقام بس)'; }
      if (s.phone) { x = x.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[\s-]/g, ''); if (!/^\+?\d{8,15}$/.test(x)) return 'الرقم مش مظبوط'; }
      if (s.email) { x = x.toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)) return 'الإيميل مش مظبوط'; }
      if (!x) return 'اكتب حاجة'; x = x.slice(0, s.max || 200);
      if (s.check && L) { const e = s.check(x, L, st.values); if (e) return e; }
      st.values[key] = x; }
    else if (s.kind === 'choice' || s.kind === 'select') { if (value == null || value === '') return 'اختار';
      if (s.check && L) { const e = s.check(String(value), L, st.values); if (e) return e; } // a pick the page refuses: said in the card, «غيّر» above
      st.values[key] = String(value); }
    else st.values[key] = value; // maker (a name) · product ({ id, name, sku, … })
    if (st.autoK) delete st.autoK[key]; // picked by the member now (the one-option step picks itself again below)
    delete st.skipped[key]; st.err = ''; st.draft = '';
    for (const k of s.resets || []) { delete st.values[k]; delete st.skipped[k]; } // the steps that hang on this answer are asked again
    // a step that no longer applies after this answer drops its value («غيّر» the type of a request)
    for (const x of FLOWS[st.id].steps) if (x.when && !x.when(st.values)) { delete st.values[x.key]; delete st.skipped[x.key]; }
    return '';
  }
  function skip(st, key) { const s = FLOWS[st.id].steps.find((x) => x.key === key); if (!s || !s.optional) return false; st.skipped[key] = true; st.err = ''; st.draft = ''; return true; }
  function back(st, key) {
    const s = FLOWS[st.id].steps.find((x) => x.key === key); const old = st.values[key];
    if (s && s.kind === 'products' && old && !old.sheet) { st.picked = itemsOf(old).slice(); st.q = ''; st.nf = {}; st.show = 0; st.photo = null; } // «غيّر» the products: the ones picked stay, to add or take off
    delete st.values[key]; delete st.skipped[key]; st.err = ''; st.draft = ''; st.phase = 'ask'; st.done = false; st.many = null;
  }
  const PF = () => root.IBProductFind || null; // what tells the products of one name apart (product-find.js)
  const cnt = (n) => (n === 1 ? 'منتج واحد' : n === 2 ? 'منتجين' : n + (n % 100 >= 3 && n % 100 <= 10 ? ' منتجات' : ' منتج'));
  function shown(st, s, lists) {
    const v = st.values[s.key]; if (v == null) return 'تخطّيت';
    if (s.kind === 'choice' || s.kind === 'select') { const o = (s.options(st.values, lists || {}) || []).find((x) => String(x[0]) === String(v)); return o ? o[1] : String(v); }
    if (s.kind === 'products') { const L0 = itemsOf(v); const F = PF(); if (v.sheet) return 'شيت «' + v.sheet.label + '» — ' + cnt(L0.length);
      if (L0.length === 1) return [L0[0].name, F ? F.line(L0[0]) : '', L0[0].sku].filter(Boolean).join(' · '); // which of its name: its size and colour
      return cnt(L0.length) + ': ' + (F ? F.names(L0, 3) : L0.slice(0, 3).map((x) => x.name).join('، ') + (L0.length > 3 ? '…' : '')); }
    return String(v) + (s.unit ? ' ' + s.unit : '');
  }
  const openSpec = (st) => (current(st) ? null : FLOWS[st.id].open(st.values));

  // ---- its card (the studio chat's look: answered lines with «غيّر», the question, its buttons or box)
  function card(st, o) {
    const U = root.IBUI; const h = U.h; const opt = o || {}; const redraw = opt.redraw || (() => {}); const L = opt.lists || {};
    const def = FLOWS[st.id]; let s = current(st); const out = []; st.loading = false; // its step says so below when it waits on a list
    // a choice said in the ask that hangs on an earlier answer («غيّر سعر المنتج …» → «السعر» once that product has a price to change):
    // picked by itself when its step comes and it is one of the options; else the step asks as usual
    // a maker said («عدّل تليفون Art Craft»): picked once the makers are there, when one name is it (else the step asks)
    // what was said, picked when its step comes — a choice («السعر», decision 7's «تقفيل حساب») or a maker named («عدّل تليفون Art Craft»):
    // a choice before the maker and a choice after it are both picked in the same draw
    // a list still loading (null — the settings' platforms, roles, alerts) keeps what was said for when it lands; a name said for a choice of
    // the system's (`fuzzy` — a role, a member, an alert: «عدّل صلاحيات دور العمليات») is the same label, else the one label that holds it
    const fuzzyHit = (list, said) => { const n0 = norm(said).replace(/^ال/, ''); if (!n0) return null; const lab = (x) => norm(x[1]).replace(/^ال/, '');
      const exact = list.find((x) => lab(x) === n0); if (exact) return exact;
      const near = list.filter((x) => n0.length >= 2 && (lab(x).includes(n0) || n0.includes(lab(x)))); return near.length === 1 ? near[0] : null; };
    const pickSaid = () => {
      if (!s || !st.want || st.want[s.key] == null) return false;
      if (s.kind === 'text') { const said = st.want[s.key]; delete st.want[s.key]; const e = answer(st, s.key, said, L); if (e) { st.err = e; st.draft = String(said); return false; } s = current(st); return true; }
      if (s.kind !== 'choice' && s.kind !== 'select') return false;
      const list = s.options(st.values, L); if (list === null) return false;
      const said = st.want[s.key]; delete st.want[s.key];
      const hit = (list || []).find((x) => String(x[0]) === String(said)) || (s.fuzzy ? fuzzyHit(list || [], said) : null);
      if (!hit) return false; answer(st, s.key, hit[0], L); s = current(st); return true;
    };
    const pickMaker = () => {
      const named = s && s.kind === 'maker' && st.want ? st.want[s.key] : undefined; if (named == null) return false;
      const names = (L.makers ? L.makers() : []) || []; if (!names.length) return false;
      delete st.want[s.key]; const hit = makerHit(named, names);
      if (!hit) return false; answer(st, s.key, hit); s = current(st); return true;
    };
    // a step with one option only (`auto` — the one action a platform has in «فصل»): picked by itself, its line with no «غيّر» (the step
    // above it is the one to change)
    const pickOne = () => {
      if (!s || !s.auto || (s.kind !== 'choice' && s.kind !== 'select') || (st.want && st.want[s.key] != null)) return false;
      const list = s.options(st.values, L); if (!list || list.length !== 1) return false;
      answer(st, s.key, list[0][0], L); (st.autoK = st.autoK || {})[s.key] = true; s = current(st); return true;
    };
    // a step with nothing to ask (`skipEmpty` — the model while the automatic choice is on): it goes by itself, with no line
    const pickNone = () => {
      if (!s || !s.skipEmpty || (s.kind !== 'choice' && s.kind !== 'select')) return false;
      const list = s.options(st.values, L); if (!list || list.length) return false;
      st.skipped[s.key] = true; (st.autoK = st.autoK || {})[s.key] = true; s = current(st); return true;
    };
    for (let i = 0; i < 12 && (pickSaid() || pickMaker() || pickOne() || pickNone()); i += 1) { /* what was said, one step after the other */ }
    const line = (x) => h('div', { class: 'sc-done', 'data-cf-done': x.key }, U.Icon('check', 'sm'), h('span', null, (x.label || x.q) + ': '), h('b', null, shown(st, x, L)),
      // «غيّر» on every answer, even after its popup opened (Safwat 30 Nov — «حاجة اقدر ارجع او اعدل»): it asks that step again
      st.autoK && st.autoK[x.key] ? null : h('button', { type: 'button', class: 'sc-edit', 'data-cf-back': x.key, 'aria-label': 'غيّر ' + x.q, onClick: () => { back(st, x.key); redraw(); } }, 'غيّر'));
    // every answered step above the question — the ones said in the ask too, even when their turn is later («سجل عربون»: «النوع: عربون»
    // shows while the maker is asked)
    for (const x of live(st)) { if (x === s) continue; if (st.values[x.key] == null && st.skipped[x.key] && st.autoK && st.autoK[x.key]) continue; if (st.values[x.key] != null || st.skipped[x.key]) out.push(line(x)); }
    if (s) out.push(ask(st, s, L, redraw, h, U));
    else out.push(end(st, def, opt, redraw, h, U));
    const cancel = opt.cancel && st.phase !== 'opened' ? h('button', { type: 'button', class: 'sc-edit sc-cancel', 'data-cf-cancel': '', onClick: () => opt.cancel() }, 'إلغاء') : null;
    return h('div', { class: 'mk-msg-req sc-card cf-card' + (s && s.kind === 'products' ? ' wide' : ''), 'data-cf': st.id, 'data-cf-step': s ? s.key : st.phase }, h('div', { class: 'sc-head' }, U.Icon(def.icon || 'plus', 'sm'), h('b', null, def.title), cancel), out);
  }
  // the box takes the focus when its step comes (or after the member's own press in the card) — never on a redraw of the page,
  // which would take it from the chat's own box while the member types there
  const focusSoon = (id) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.focus(); }); };
  const focusOnce = (st, key, id) => { if (st.fk === key) return; st.fk = key; focusSoon(id); };
  // the matches are drawn again under the member's press: the keyboard stays on what was pressed — only while the focus is free (the box
  // the member moved to meanwhile keeps it)
  const focusFree = (id) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { const a = document.activeElement; if (a && a !== document.body && a !== document.documentElement) return; const el = document.getElementById(id); if (el) el.focus({ preventScroll: true }); }); };
  const SCROLLER = '.mk-chat, .ai-list'; // the chats that hold the card: an assistant's, and the manager's in the header
  function place(box, st) {
    const how = st && st.view; if (!how || !box) return false; st.view = null;
    if (how.top != null) { box.scrollTop = how.top; return true; } // a press inside the matches: where the member was
    const el = box.querySelector('[data-cf-found]') || box.querySelector('.cf-res'); if (!el) return false;
    box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight >= 420 ? 72 : 10); // the search box in sight above them where there is room; a short list = the end of the chat
    return true;
  }
  // a redraw from elsewhere while the member types in the box — a list of the settings landing, the live line, the team's presence:
  // whoever draws the card again builds a new box, and the one being typed in leaves the page with the focus (the keys after it
  // landed nowhere). The flow's box that has the focus hands it, with its caret, to the one drawn in its place — right after that
  // draw, in the same task (both hosts put the card in the page as they build it: IBPages.render, the header assistant's list), so
  // no key comes in between. CI 30 Nov, «ضيف دور مخصص»: the settings' links landed 50 ms after the card and drew the page again
  // between the focus and the text of the role's name — «التالي» found the box empty («اكتب حاجة»). Only this flow's own box, and
  // only while the focus is still free: never taken from another field (the chat's own box, a popup).
  const OWNER = new WeakMap(); // a box → its flow's state
  const LAST = new WeakMap(); // a flow's state → { el: its box drawn last, owed: the focus to hand to it { key, sel } }
  function keepBox(st, inp) {
    if (typeof document === 'undefined' || typeof queueMicrotask !== 'function') return;
    const rec = LAST.get(st) || {}; LAST.set(st, rec); OWNER.set(inp, st); rec.el = inp;
    const a = document.activeElement;
    if (a && a !== inp && OWNER.get(a) === st) { // typed in right now
      let sel = null; try { sel = [a.selectionStart, a.selectionEnd, a.selectionDirection || 'none']; } catch (e) { sel = null; }
      rec.owed = { key: a.getAttribute('data-cf-in'), sel };
    }
    if (!rec.owed || rec.queued) return; // one hand-over for the draws of this task: to the box drawn last
    rec.queued = true;
    queueMicrotask(() => {
      rec.queued = false; const owed = rec.owed; rec.owed = null; const el = rec.el;
      if (!owed || !el || !el.isConnected) return; // that card was not put in the page
      const now = document.activeElement;
      if (now !== el) { if (now && now !== document.body && now !== document.documentElement) return; el.focus({ preventScroll: true }); }
      // the caret where it was (a selection too: typing over it replaces the same text) — in the same step's box only
      if (owed.sel && owed.sel[0] != null && owed.key === el.getAttribute('data-cf-in')) { try { el.setSelectionRange(owed.sel[0], owed.sel[1], owed.sel[2]); } catch (e) { /* not a text box */ } }
    });
  }
  // a maker said in the ask, among the member's makers: the same name, else the one name that holds it, else the one that sounds like
  // it — the system engine's own reading (IBBrain.skel: «انتيكاما» = «Antekama», Safwat 30 Nov «عايز احساب انتيكاما»); none or two = null
  // (the step asks, with the list to pick from)
  function makerHit(named, names) {
    const n0 = norm(named); if (!n0 || !Array.isArray(names)) return null;
    const exact = names.find((n) => norm(n) === n0); if (exact) return exact;
    const near = names.filter((n) => norm(n).includes(n0)); if (near.length === 1) return near[0];
    const sk = root && root.IBBrain && root.IBBrain.skel; const said = sk ? sk(named) : '';
    if (said.length < 3) return null; const like = names.filter((n) => sk(n) === said); return like.length === 1 ? like[0] : null;
  }
  const worm = () => (root.IBLoader && root.IBLoader.mark ? root.IBLoader.mark(16) : null); // the system's loading look (the logo's worm)
  function ask(st, s, L, redraw, h, U) {
    const Q = h('p', { class: 'sc-q' }, s.q);
    const note = s.note ? h('small', { class: 'help', 'data-cf-note': '' }, s.note) : null;
    const err = st.err ? U.InlineNote({ kind: 'error', children: st.err }) : null;
    const skipBtn = s.optional ? U.Button({ size: 'sm', label: 'تخطّي', attrs: { 'data-cf-skip': s.key }, onClick: () => { skip(st, s.key); redraw(); } }) : null;
    if (s.kind === 'choice' || s.kind === 'select') {
      const list = s.options(st.values, L);
      // a list the page still reads (the settings' platforms, roles, alerts): said so, and the card is drawn again when it lands
      if (list === null) { st.loading = true; return h('div', null, Q, h('p', { class: 'help cf-wait', 'data-cf-loading': '' }, worm(), h('span', null, s.wait || 'بنحمّل…'))); }
      if (!list.length) return h('div', null, Q, U.InlineNote({ kind: 'info', children: s.empty || 'مفيش اختيارات هنا دلوقتي.' }), skipBtn);
      const pick = (v) => { const e = answer(st, s.key, v, L); if (e) st.err = e; redraw(); };
      // a long list of the system's (the members, the alerts): one dropdown with its search
      if (s.kind === 'select' || (s.long && list.length > s.long)) return h('div', null, Q, h('div', { class: 'sc-maker', 'data-cf-pick': s.key }, U.Select({ id: 'cf-pick', label: '', placeholder: s.ph || 'اختار — اكتب أول حروف الاسم', value: '',
        options: list.map(([v, l, hint]) => ({ value: String(v), label: hint ? l + ' — ' + hint : l })), onChange: (v) => { if (v) pick(v); } })), note, err, skipBtn);
      return h('div', null, Q, h('div', { class: 'sc-opts' }, list.map(([v, l, hint]) => h('button', { type: 'button', class: 'sc-opt', 'data-cf-opt': String(v), onClick: () => pick(v) }, h('b', null, l), hint ? h('small', null, hint) : null))), note, err, skipBtn);
    }
    if (s.kind === 'maker') {
      // the approval of a request: only the makers with one pending (L.pendingMakers — null while the accounts load)
      const pend = s.pending && s.pending(st.values); const pl = pend && L.pendingMakers ? L.pendingMakers() : null;
      const names = (pend ? pl : L.makers ? L.makers() : []) || []; st.loading = pend ? pl === null : !names.length;
      if (pend && pl && !pl.length) return h('div', null, Q, U.InlineNote({ kind: 'info', children: 'مفيش مبتكر عنده طلب سحب مستني دلوقتي.' }));
      return h('div', null, Q, h('div', { class: 'sc-maker' }, U.Select({ id: 'cf-maker', label: '', placeholder: names.length ? (pend ? 'اختار المبتكر — اللي عندهم طلب سحب مستني' : 'اختار المبتكر — اكتب أول حروف اسمه') : 'بنحمّل المبتكرين…', value: '',
        options: names.map((n) => ({ value: n, label: n })), onChange: (v) => { if (v) { answer(st, s.key, v); redraw(); } } })), err);
    }
    if (s.kind === 'products') return productsAsk(st, s, L, redraw, h, U, Q, err);
    // a word or a number: a box and «التالي» (Enter too); the box is not redrawn while typed in
    const id = 'cf-in'; const go = () => { const e = answer(st, s.key, st.draft, L); if (e) { st.err = e; st.fk = ''; } redraw(); }; // a refused one: the box again
    const inp = h('input', { id, class: 'input cf-in', type: 'text', inputmode: s.kind === 'number' || s.digits || s.phone ? 'decimal' : undefined, dir: s.email || s.phone ? 'ltr' : undefined,
      placeholder: s.hint || (s.kind === 'number' ? 'مثلًا 1500' : ''), value: st.draft || '', 'aria-label': s.q, 'data-cf-in': s.key,
      onInput: (e) => { st.draft = e.target.value; }, onKeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } } });
    focusOnce(st, s.key, id); keepBox(st, inp);
    return h('div', null, Q, h('div', { class: 'cf-row' }, inp, s.unit ? h('span', { class: 'help' }, s.unit) : null,
      U.Button({ size: 'sm', type: 'primary', label: 'التالي', attrs: { 'data-cf-next': s.key }, onClick: go }), skipBtn), err, note);
  }
  // several products (Safwat 29 Nov — «اقدر اضيف اكتر من sku يعني لما ادوس enter او لما اختاره يتضايف … علامة اكس علي الكارت … الصورة بتاعت
  // المنتج جمب الاسم و الsku … مسافة»): Enter adds the one match (or the SKU said exactly), a pick adds it; each picked one a card with its
  // photo, its name and SKU and ×; «التالي» goes on with them. «أو ارفع شيت»: the kind, its template, the file — checked and reviewed
  // the one product a search means: the SKU said exactly, else its only match
  const oneOf = (t, L0) => { if (!Array.isArray(L0)) return null; const exact = L0.filter((p) => String(p.sku || '').toLowerCase() === t.toLowerCase()); return exact.length === 1 ? exact[0] : L0.length === 1 ? L0[0] : null; };
  // several said together (Safwat 3 Dec — «يضيف اكتر من sku»): a line, a comma, a semicolon or a tab between them (a sheet's column or row
  // pasted), or spaces between SKUs alone (letters and digits, a digit in each — a product's name keeps its spaces); each once, any case,
  // a «SKU» header left out — as many as a sheet's rows (IBProductSheet.check)
  const MANY_MAX = 1000;
  const SKU_LIKE = /^(?=\S*\d)[A-Za-z0-9][A-Za-z0-9._\-/]{2,}$/;
  function skuList(text) {
    const t = String(text == null ? '' : text).trim(); if (!t) return [];
    let parts = t.split(/[\r\n\t,،;؛]+/).map((x) => x.trim()).filter(Boolean);
    if (parts.length === 1) { const ws = t.split(/\s+/); if (ws.length > 1 && ws.every((x) => SKU_LIKE.test(x))) parts = ws; }
    const seen = new Set();
    return parts.filter((x) => { const k = x.toLowerCase(); if (k === 'sku' || seen.has(k)) return false; seen.add(k); return true; }).slice(0, MANY_MAX);
  }
  // SKUs said together, or a sheet's: each product by its SKU exactly (any case) — a name (not a SKU's shape) by its only match, the name
  // as it was said (never by loose words: a paste is not looked at one by one), 50 at most; once each and to the step's cap — what was
  // added and what was not in st.many. The products still loading: kept (st.pendMany) and added when they land — false till then. Only
  // SKUs the site holds: a colour's or a size's SKU is not its product's (IBProductFind leaves a variation's row out), and a SKU is never
  // matched by a part of it (a delete).
  const NAME_MAX = 50;
  function addMany(st, s, L, parts, from) {
    const want = parts.slice(0, MANY_MAX); if (!want.length) return true;
    const bySku = L.productsBySku ? L.productsBySku(want) : want.map(() => null);
    if (bySku === null || (!L.productsBySku && L.products && L.products(want[0]) === null)) { st.pendMany = { parts: want, from }; st.many = null; return false; }
    const picked = st.picked || (st.picked = []); const has = (p) => picked.some((x) => String(x.id) === String(p.id));
    const out = { from, added: 0, had: 0, over: 0, missing: [], several: [] }; let named = 0;
    const byName = (t) => (!L.productsBySku || !SKU_LIKE.test(t)) && named < NAME_MAX;
    want.forEach((t, i) => {
      let p = bySku[i] || null;
      if (!p && byName(t)) { named += 1; const L0 = L.products ? L.products(t, { phrase: true }) : []; p = oneOf(t, L0); if (!p && Array.isArray(L0) && L0.length > 1) { out.several.push(t); return; } }
      if (!p) { out.missing.push(t); return; }
      if (has(p)) { out.had += 1; return; }
      if (s.max && picked.length >= s.max) { out.over += 1; return; }
      picked.push(Object.assign({}, p, { sku: p.sku || '' })); out.added += 1;
    });
    st.many = out; st.pendMany = null; st.q = ''; st.fk = '';
    return true;
  }
  // what a paste or a sheet did, above the products picked; a name that several products carry opens them (Safwat 22 Dec — one name is
  // mostly several designs and sizes: it is picked by its photo, never added alone)
  function manyNote(st, s, h, U, open) {
    const m = st.many; if (!m) return null; const head = [];
    if (!m.rest) { head.push((m.added ? 'اتضاف ' + cnt(m.added) : 'مفيش منتج جديد اتضاف') + (m.from === 'sheet' ? ' من الشيت' : ''));
      if (m.had) head.push(m.had === 1 ? 'منتج كان متضاف قبل كده' : m.had + ' كانوا متضافين قبل كده');
      if (m.over) head.push((m.over === 1 ? 'منتج واحد مااتضافش' : cnt(m.over) + ' مااتضافوش') + ' — أقصى عدد ' + s.max + ' منتجات في المرة'); }
    const warn = m.missing.length || m.several.length || m.over;
    return h('div', { class: 'cf-note' }, U.InlineNote({ kind: warn ? 'warning' : 'success', children: h('span', { 'data-cf-many': String(m.added) }, head.join(' · '),
      m.missing.length ? h('span', { 'data-cf-missing': String(m.missing.length) }, ' · مالقيتش (' + m.missing.length + '): ', h('bdi', { dir: 'ltr' }, m.missing.slice(0, 8).join('، ') + (m.missing.length > 8 ? ' …' : '')),
        ' — لو ده SKU لون أو مقاس، اكتب SKU المنتج نفسه') : null,
      m.several.length ? h('span', { 'data-cf-several': String(m.several.length) }, (head.length || m.missing.length ? ' · ' : '') + (m.several.length === 1 ? 'اسم عليه أكتر من منتج — دوس عليه واختار: ' : 'أسامي على كل واحد منها أكتر من منتج — دوس على الاسم واختار: '),
        m.several.slice(0, 8).map((t, i) => [i ? '، ' : '', h('button', { type: 'button', class: 'linkish', 'data-cf-several-open': t, onClick: () => open(t) }, t)]), m.several.length > 8 ? ' …' : '') : null) }));
  }
  // one name on many products (2026-12-23-same-name-products.md): the matches as cards — a bigger photo, the size, the colour, the price,
  // the maker and the SKU —, how many they are, the maker / size / colour to narrow by, and the rest of them by «وريني كمان»
  const SHOW = 6; const MORE = 12; const TOUCH = () => !!(root.matchMedia && root.matchMedia('(pointer: coarse)').matches);
  const PICS = new WeakMap(); // a flow's state → the photos drawn for it: a redraw puts the same picture back (a new one flashes empty)
  function pic(st, h, p, cls) {
    if (!p.img) return h('span', { class: 'cf-pthumb none' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
    let m = PICS.get(st); if (!m) { m = new Map(); PICS.set(st, m); }
    const k = (cls || '') + ':' + p.id + ':' + p.img; let el = m.get(k);
    if (!el) { el = h('img', { class: 'cf-pthumb' + (cls ? ' ' + cls : ''), src: p.img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }); m.set(k, el); }
    return el;
  }
  function productsAsk(st, s, L, redraw, h, U, Q, err) {
    const F = PF(); const picked = st.picked || (st.picked = []); const has = (p) => picked.some((x) => String(x.id) === String(p.id));
    const full = () => !!s.max && picked.length >= s.max; // a step with a cap (the prices' search: every product is a search of the plan)
    const copy = (p) => Object.assign({}, p, { sku: p.sku || '' });
    const over = () => { st.q = ''; st.draft = ''; st.nf = {}; st.show = 0; st.fk = ''; st.photo = null; }; // the search is over: its box empty, with the focus
    const look = (t) => { st.q = t; st.draft = t; st.nf = {}; st.show = 0; st.photo = null; st.view = { found: true }; }; // a search: its matches from their top
    // a name of the paste's note answered by a pick leaves it; with none left the note goes at the next pick
    const settle = () => { const m = st.many; if (!m) return; const left = m.several.filter((t) => t !== st.q); st.many = left.length ? { rest: true, from: m.from, added: 0, had: 0, over: 0, missing: [], several: left } : null; };
    const take = (p) => { if (!has(p) && !full()) picked.push(copy(p)); settle(); over(); };
    // SKUs pasted or sent together while the products still load: added now that they are here
    if (st.pendMany) addMany(st, s, L, st.pendMany.parts, st.pendMany.from);
    const shot = !st.q && st.photo ? st.photo : null; // a search by a photo (below): its nearest products are the matches, till something is typed
    let q = st.q || ''; let found = q ? (L.products ? L.products(q) : []) : shot && shot.items ? shot.items : [];
    // Enter while the products still load: added when they land, when it is one product (else its matches to pick from) — what the
    // member typed on in the box since that Enter stays in it (only the text that was added leaves it)
    if (st.pendAdd && found !== null) { const pend = st.pendAdd; const typed = st.draft; const one = oneOf(pend, found); st.pendAdd = '';
      if (one) { take(one); if (typed !== pend) st.draft = typed; q = ''; found = []; } else st.view = { found: true }; }
    st.loading = (!!q && found === null) || !!st.pendMany;
    const add = (p) => { take(p); redraw(); };
    // several at once: a paste of a sheet's column, or SKUs typed with commas — each added by its SKU (addMany)
    const many = (list, from) => { if (from === 'typed') st.draft = ''; st.nf = {}; st.show = 0; addMany(st, s, L, list, from); redraw(); };
    const search = () => {
      const t = String(st.draft || '').trim(); if (!t) return;
      const list = skuList(t); if (list.length > 1) { many(list, 'typed'); return; }
      const L0 = L.products ? L.products(t) : []; const one = oneOf(t, L0);
      if (one) { add(one); return; } // the SKU said, or one match: added at once
      if (L0 === null) st.pendAdd = t;
      look(t); if (TOUCH()) { inp.blur(); st.fk = s.key; } else st.fk = ''; redraw(); // on a phone the keyboard leaves: it would cover the matches
    };
    // «بصورة» (2026-12-23-product-photo-search.md): the product by its photo — looked for on this device, its nearest ones to pick from. None is
    // picked by itself: what follows may be a price, or «مسح»
    const byPhoto = async (file) => {
      if (!file || !L.photoFind) return; const mine = { busy: true, said: 'بجهّز البحث بالصورة…' }; over(); st.photo = mine; st.fk = s.key; redraw(); // the box is not asked back: on a phone its keyboard would cover the matches
      let r = null; try { r = await L.photoFind(file, (t) => { mine.said = t; const el = root.document.querySelector('[data-cf-photo-wait] span'); if (el) el.textContent = t; }); } catch (e) { r = { ok: false, message: 'ماقدرتش أدوّر بالصورة — جرّب تاني' }; }
      if (st.photo !== mine) return; // something else was searched meanwhile
      st.photo = r.ok ? { items: r.items, kind: r.kind, same: r.same, thumb: r.thumb, said: r.message } : { err: r.message }; st.view = { found: true }; if (r.ok && r.items.length) st.at = 'cf-p-' + r.items[0].id; redraw();
    };
    const pickPhoto = () => { const f = h('input', { type: 'file', accept: 'image/*', hidden: true, 'data-cf-photo-in': '' }); f.addEventListener('change', () => { const x = f.files && f.files[0]; f.remove(); byPhoto(x); }); root.document.body.appendChild(f); f.click(); };
    const inp = h('input', { id: 'cf-in', class: 'input cf-in', type: 'text', placeholder: 'اسم المنتج أو الـ SKU — Enter يضيفه، أو الزق كذا SKU', value: st.draft || q, 'aria-label': s.q, 'data-cf-in': s.key,
      onInput: (e) => { st.draft = e.target.value; }, onKeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); search(); } },
      // a paste of several (a sheet's column — one a line): added at once, the box left as it was
      onPaste: (e) => { const pics = e.clipboardData ? [...(e.clipboardData.files || [])].filter((f) => /^image\//.test(f.type || '')) : []; if (pics.length && L.photoFind) { e.preventDefault(); byPhoto(pics[0]); return; } // a picture pasted is a search by it
        const list = skuList(e.clipboardData ? e.clipboardData.getData('text') : ''); if (list.length < 2) return; e.preventDefault(); many(list, 'paste'); } });
    if (!st.sheetOpen) focusOnce(st, s.key, 'cf-in');
    keepBox(st, inp);
    if (st.at) { focusFree(st.at); st.at = ''; }

    // ---- the matches
    const all = Array.isArray(found) ? found : []; let sel = F && st.nf ? F.valid(all, st.nf) : {}; // a pick that is not among them any more is dropped
    let list = F ? F.narrow(all, sel) : all; if (!list.length && all.length) { sel = {}; list = all; } st.nf = sel;
    const picks = Object.keys(sel).length; const fac = F && (all.length > SHOW || picks) ? F.facets(all, sel) : [];
    const one = !shot && all.length > 1 && all.every((p) => p.name === all[0].name) ? all[0].name : ''; // one name for all of them: said once, above
    // a press inside the step: drawn again where the member is, the keyboard on what was pressed
    const stay = (id) => { const box = inp.closest(SCROLLER); st.at = id || ''; st.view = box ? { top: box.scrollTop } : null; redraw(); };
    // a pick keeps the matches there (another of the same name is a press away), a second press takes it off; the only match = the search is over
    const toggle = (p) => {
      if (has(p)) st.picked = picked.filter((x) => String(x.id) !== String(p.id));
      else if (full()) return; else if (all.length === 1) { add(p); return; } else { picked.push(copy(p)); settle(); }
      stay('cf-p-' + p.id);
    };
    const matchCard = (p) => {
      const on = has(p); const size = F ? F.sizeLine(p) : ''; const color = F ? F.colorLine(p) : ''; const price = F ? F.priceText(p) : '';
      const top = one ? size || color || p.name : p.name; const facts = [one ? '' : size, top === color ? '' : color, price].filter(Boolean).join(' · ');
      return h('button', { type: 'button', id: 'cf-p-' + p.id, class: 'sc-opt cf-popt' + (on ? ' on' : ''), disabled: !on && full(), title: p.name, 'aria-pressed': String(on),
        'aria-label': [p.name, size, color, price, p.makerName, p.sku, p.state].filter(Boolean).join(' — '), 'data-cf-product': String(p.id), onClick: () => toggle(p) },
      pic(st, h, p, 'big'), h('span', { class: 'cf-pname' }, h('b', null, top), facts ? h('span', { class: 'cf-pfacts' }, facts) : null, p.makerName ? h('small', { class: 'cf-pmaker' }, h('bdi', null, p.makerName)) : null,
        p.sku || p.state ? h('small', { class: 'cf-psku' }, p.sku ? h('bdi', { dir: 'ltr' }, p.sku) : null, p.state ? h('i', { class: 'cf-pstate' }, p.state) : null) : null),
      on ? h('span', { class: 'cf-pok', 'aria-hidden': 'true' }, U.Icon('check', 'sm')) : null);
    };
    const facet = (f) => {
      const cur = sel[f.key] ? f.options.find((x) => x.value === sel[f.key]) : null;
      const el = U.Select({ id: 'cf-nf-' + f.key, label: '', value: sel[f.key] || '', options: [{ value: '', label: 'الكل (' + f.all + ')' }].concat(f.options.map((x) => ({ value: x.value, label: x.label + ' (' + x.n + ')' }))),
        onChange: (v) => { const nf = Object.assign({}, sel); if (v) nf[f.key] = v; else delete nf[f.key]; st.nf = nf; st.show = 0; stay('cf-nf-' + f.key); } });
      // what it narrows by, said in the box itself — the value in a box of its own, so a long Latin name is cut at its end
      const b = el.querySelector('.select'); const val = b && b.querySelector('.val'); const v0 = cur ? cur.label : 'الكل';
      if (val) { val.replaceChildren(h('span', null, f.label + ':'), h('bdi', null, v0)); b.setAttribute('aria-label', f.label + ': ' + v0); b.setAttribute('data-cf-facet', f.key); if (cur) b.classList.add('on'); }
      return el;
    };
    const matches = () => {
      const vis = list.slice(0, Math.max(SHOW, st.show || 0)); const rest = list.length - vis.length;
      const left = list.filter((p) => !has(p)); const room = (s.max || MANY_MAX) - picked.length; const cut = picks > 0 || all.by === 'words'; // narrowed by the pickers, or by the words typed with the name
      const every = s.all && cut && !shot && left.length > 1 ? (left.length <= room
        ? U.Button({ size: 'sm', icon: 'plus', label: left.length === list.length ? (left.length === 2 ? 'ضيف الاتنين' : 'ضيف الـ ' + left.length + ' كلهم') : 'ضيف الباقي (' + left.length + ')', attrs: { 'data-cf-all': String(left.length) },
          onClick: () => { left.forEach((p) => picked.push(copy(p))); settle(); stay('cf-p-' + left[0].id); } })
        : !full() ? h('small', { class: 'help', 'data-cf-all-over': '' }, 'لحد ' + s.max + ' منتجات في المرة — ضيّقهم أكتر أو اختار منهم') : null) : null;
      const more = rest > 0 ? U.Button({ size: 'sm', label: 'وريني كمان (' + rest + ')', attrs: { 'data-cf-more': String(rest) }, onClick: () => { st.show = vis.length + MORE; stay('cf-p-' + list[vis.length].id); } }) : null;
      return h('div', { class: 'cf-res' },
        shot || all.length > 1 ? h('div', { class: 'cf-found' + (shot ? ' cf-shot' : ''), 'data-cf-found': String(list.length), 'data-cf-shot': shot ? shot.kind : null },
          shot ? [shot.thumb ? h('img', { class: 'cf-shot-i', src: shot.thumb, alt: '' }) : null, h('span', null, h('b', null, shot.kind !== 'sure' ? 'دول الأقرب للصورة' : (shot.same || []).length > 1 ? 'أول ' + shot.same.length + ' عليهم الصورة دي بالظبط' : 'أول واحد هو اللي في الصورة'),
            h('small', { class: 'help' }, shot.kind !== 'sure' ? ' — مش متأكد أنهي واحد، قارن بالصورة' : ' — والباقي الأقرب له'))] : h('span', null, h('b', null, (list.length < all.length ? list.length + ' من ' : '') + cnt(all.length)), one ? (norm(one) === norm(q) ? ' بالاسم ده' : [' باسم «', h('bdi', null, one), '»']) : null,
            fac.length && !picks ? h('small', { class: 'help' }, ' — اختار ' + fac.map((f) => f.label).join(' أو ') + ' عشان توصل أسرع') : null),
          h('button', { type: 'button', class: 'sc-edit', 'data-cf-clear': '', onClick: () => { over(); redraw(); } }, 'امسح البحث')) : null,
        fac.length ? h('div', { class: 'cf-nf', 'data-cf-facets': fac.map((f) => f.key).join(' ') }, fac.map(facet)) : null,
        h('div', { class: 'cf-pgrid' }, vis.map(matchCard)),
        more || every ? h('div', { class: 'cf-row cf-more' }, more, every) : null);
    };
    const res = st.pendMany ? h('p', { class: 'help cf-wait', 'data-cf-loading': 'many' }, worm(), h('span', null, 'بنحمّل المنتجات — هضيف الـ ' + st.pendMany.parts.length + ' SKU أول ما تخلص.'))
      : shot && shot.busy ? h('p', { class: 'help cf-wait', 'data-cf-photo-wait': '' }, worm(), h('span', null, shot.said))
      : shot && (shot.err || !found.length) ? h('div', { class: 'cf-note' }, U.InlineNote({ kind: shot.err ? 'error' : 'warning', children: h('span', { 'data-cf-photo-none': '' }, shot.err || shot.said || 'مالقيتش منتج شبه الصورة دي.') }))
      : !q && !shot ? null : found === null ? h('p', { class: 'help cf-wait', 'data-cf-loading': '' }, worm(), h('span', null, 'بنحمّل المنتجات — النتيجة هتظهر هنا لوحدها أول ما تخلص.'))
        : !found.length ? h('p', { class: 'help cf-res', 'data-cf-none': '' }, 'مالقيتش منتج بالكلام ده — جرّب جزء من الاسم أو الـ SKU، ومعاه المقاس أو اللون أو المبتكر لو عايز.')
          : matches();
    // the products picked, right above «التالي»: the box and the matches stay where they are while they grow
    const cards = picked.length ? h('div', { class: 'cf-picked', 'data-cf-picked': String(picked.length) }, picked.map((p) => { const facts = F ? F.line(p) : ''; return h('div', { class: 'cf-pcard', 'data-cf-pcard': String(p.id) }, pic(st, h, p, ''),
      h('span', { class: 'cf-pname' }, h('b', { title: p.name }, p.name), facts ? h('span', { class: 'cf-pfacts' }, facts) : null, p.sku ? h('small', { dir: 'ltr' }, p.sku) : null),
      h('button', { type: 'button', class: 'cf-px', 'aria-label': 'شيل ' + p.name + (p.sku ? ' ' + p.sku : ''), title: 'شيل', 'data-cf-unpick': String(p.id), onClick: () => { st.picked = picked.filter((x) => String(x.id) !== String(p.id)); stay(''); } }, '×')); })) : null;
    const next = U.Button({ size: 'sm', type: 'primary', label: picked.length > 1 ? 'التالي (' + cnt(picked.length) + ')' : 'التالي', disabled: !picked.length, attrs: { 'data-cf-next': s.key },
      onClick: () => { answer(st, s.key, { items: picked.slice() }); st.picked = null; st.many = null; st.q = ''; st.nf = {}; st.show = 0; st.photo = null; redraw(); } });
    const sheetBtn = s.sheet === false ? null : U.Button({ size: 'sm', icon: 'upload', label: st.sheetOpen ? 'رجوع للبحث' : 'أو ارفع شيت', attrs: { 'data-cf-sheet': '' }, onClick: () => { st.sheetOpen = !st.sheetOpen; st.sheetErr = ''; redraw(); } });
    const capped = full() ? h('p', { class: 'help', 'data-cf-max': String(s.max) }, 'دول ' + s.max + ' منتجات — أقصى عدد في المرة. شيل واحد بـ × لو عايز تبدّله.') : null;
    const sheetOn = st.sheetOpen && s.sheet !== false; const note = manyNote(st, s, h, U, (t) => { look(t); redraw(); });
    return h('div', null, Q, sheetOn ? [sheetPanel(st, s, L, redraw, h, U), note] : [h('div', { class: 'cf-row' }, inp, U.Button({ size: 'sm', type: 'primary', icon: 'search', label: 'دوّر', attrs: { 'data-cf-search': '' }, onClick: search }),
      L.photoFind ? U.Button({ size: 'sm', icon: 'image', label: 'بصورة', disabled: !!(shot && shot.busy), attrs: { 'data-cf-photo': '', title: 'دوّر بصورة المنتج — حتى سكرين شوت' }, onClick: pickPhoto }) : null), note, res],
      err, cards, capped, h('div', { class: 'cf-row cf-acts' + (picked.length && all.length > 1 && !sheetOn ? ' stick' : '') }, sheetOn ? null : next, sheetBtn)); // «التالي» stays in sight under a long list
  }
  // the sheet: its kind first (the template follows it), «نزّل القالب», then the file — checked against the template and its rows matched.
  // A list of SKUs («قايمة منتجات» — the only kind of a step with sheet: 'list'): its products join the picked ones, as a paste would
  function sheetPanel(st, s, L, redraw, h, U) {
    const PS = root.IBProductSheet; if (!PS) return U.InlineNote({ kind: 'info', children: 'رفع الشيت مش متاح دلوقتي.' });
    const kinds = s.sheet === 'list' ? [PS.LIST] : [PS.LIST].concat(PS.KINDS);
    const kind = st.sheetKind && kinds.some((k) => k[0] === st.sheetKind) ? st.sheetKind : kinds.length === 1 ? kinds[0][0] : '';
    const list = kind === PS.LIST[0];
    const read = async (file) => {
      st.sheetErr = ''; st.sheetBusy = true; redraw();
      try {
        const rows = await PS.read(file); const c = PS.check(kind, rows);
        if (c.error) { st.sheetErr = c.error; return; }
        if (list) { const skus = PS.skus(c); if (!skus.length) { st.sheetErr = 'مفيش ولا SKU في الشيت'; return; } addMany(st, s, L, skus, 'sheet'); st.sheetOpen = false; return; }
        const recs = L.productRecords ? L.productRecords() : null; if (!recs) { st.sheetErr = 'المنتجات لسه بتتحمّل — جرّب كمان ثواني'; return; }
        const plan = PS.plan(kind, c, recs, L.productCats ? L.productCats() : []);
        if (!plan.items.length && !plan.bad.length) { st.sheetErr = plan.missing.length ? 'مفيش ولا SKU في الشيت على الموقع' : 'مفيش تغيير في الشيت ده'; return; }
        const label = (PS.KINDS.find((x) => x[0] === kind) || [0, kind])[1];
        answer(st, s.key, { items: plan.items.map((it) => ({ id: it.id, name: it.name, sku: it.sku, img: it.img })), sheet: { kind, label, file: String(file.name || '').slice(0, 80), plan } });
        st.sheetOpen = false; st.picked = null; st.many = null;
      } catch (e) { st.sheetErr = 'ماقدرناش نقرا الشيت — ارفعه Excel (xlsx) أو CSV'; } finally { st.sheetBusy = false; redraw(); }
    };
    const file = h('input', { type: 'file', accept: '.xlsx,.csv', class: 'cf-file', 'data-cf-sheet-file': '', disabled: !kind || st.sheetBusy, 'aria-label': 'ارفع الشيت', onChange: (e) => { const f = e.target.files && e.target.files[0]; if (f) read(f); } });
    return h('div', { class: 'cf-sheet', 'data-cf-sheet-panel': kind || '' },
      kinds.length > 1 ? [h('p', { class: 'help', style: 'margin:0' }, 'الشيت ده بتاع إيه؟'),
        h('div', { class: 'sc-opts' }, kinds.map(([k, l, hint]) => h('button', { type: 'button', class: 'sc-opt' + (k === kind ? ' on' : ''), 'aria-pressed': String(k === kind), 'data-cf-sheet-kind': k, onClick: () => { st.sheetKind = k; st.sheetErr = ''; redraw(); } }, h('b', null, l), h('small', null, hint))))]
        : h('p', { class: 'help', style: 'margin:0', 'data-cf-sheet-one': kind }, 'ارفع شيت فيه عمود SKU — كل منتج في سطر، وأي عمود تاني بيتساب.'),
      kind ? h('div', { class: 'cf-row' }, U.Button({ size: 'sm', icon: 'download', label: 'نزّل القالب', attrs: { 'data-cf-sheet-tpl': kind }, onClick: () => PS.template(kind) }),
        h('span', { class: 'help' }, list ? 'عمود واحد: SKU' : 'الأعمدة: ' + PS.TEMPLATES[kind].join(' · '))) : null,
      kind ? h('label', { class: 'cf-row cf-filebox' }, h('span', { class: 'btn sm' }, st.sheetBusy ? 'بنقرا الشيت…' : 'اختار الشيت (xlsx / csv)'), file) : null,
      st.sheetErr ? U.InlineNote({ kind: 'error', children: h('span', { 'data-cf-sheet-err': '' }, st.sheetErr) }) : null);
  }
  // every step answered: the popup, opened by the member's press — its own button is the confirmation
  function end(st, def, o, redraw, h, U) {
    const opened = st.phase === 'opened';
    const popup = (def.popupOf ? def.popupOf(st.values) : '') || def.popup; // what this pick opens (the settings: each action its own popup)
    const press = () => { const spec = openSpec(st); if (!spec) return; const e = o.open ? o.open(spec) : 'invalid'; if (e) { st.err = e; redraw(); return; } st.phase = 'opened'; st.err = ''; redraw(); };
    return h('div', { class: 'cf-end' },
      h('p', { class: 'help' }, opened ? def.openedText || 'فتحتلك ' + popup + ' — كمّل منه ودوس الزرار فيه، ولو عايز تغيّر حاجة دوس «غيّر» جنبها فوق.' : def.endText || 'تمام كده. هفتحلك ' + popup + ' متملّي باللي قلته — مفيش حاجة بتتسجّل لحد ما تدوس الزرار فيه.'),
      st.err ? U.InlineNote({ kind: 'error', children: st.err }) : null,
      st.err ? h('p', { class: 'help', 'data-cf-fix': '' }, def.read ? 'دوس «غيّر» جنب «المنتجات» عشان تعدّلهم وبعدين دوّر تاني.' : 'دوس «غيّر» جنب أي إجابة فوق عشان تعدّلها وبعدين افتحه تاني.') : null,
      U.Button({ size: 'sm', type: opened ? 'default' : 'primary', icon: def.read ? 'search' : 'external', label: opened ? def.btnAgain || 'افتحه تاني' : def.btn, attrs: { 'data-cf-open': st.id }, onClick: press }));
  }

  return Object.freeze({ FLOWS, SHIP_STAGES, ORDER_ST, PRIORITIES, GOALS, REQ_TYPES, PLATFORMS, INTEG_TABS, LIST_GROUPS, LIST_ADDS, LIST_DELS, SET_SAID: SET_SAID.map(([a, b]) => [a, b]), norm, detect, create, current, answer, skip, back, shown, openSpec, card, place, makerHit, skuList, addMany });
});
