/* «المعلم الذكي» — the live tutorials' steps (docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
   One tour per «إزاي…» guide (IBHowTo.GUIDES — the 37) and the three it adds (approve / reject a withdrawal request, a report): each step
   rings the real thing the member presses — the side menu's page (the bottom bar or «المزيد» on a phone), the page's tab, a button, a
   row's ⋮, a menu's item — and a popup or a page is the last screen («تمام»): the member fills it and presses its own button.
   The tours walk the system the way tools/howto/recipes.mjs takes its screens — a new guide gets its steps here and its screens there.
     IBTourSteps.get(id)     → { id, title, done, steps } (browser only — the steps find things on the page)
     IBTourSteps.ids()       → every tour id;  IBTourSteps.detect(text) → a tour id, 'menu' or '' (IBHowTo.detect + the three)
     IBTourSteps.titleOf(id) / textsOf(id) → the title and the steps' words (the chat's written list) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IBTourSteps = api;
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';
  const w = root || {};
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[؟?!.,،:;()«»"]/g, ' ').replace(/\s+/g, ' ').trim();

  // ---- finding things on the page (the orders page lives in a shadow root — its buttons and popups are looked for there too)
  const doc = () => w.document;
  const roots = () => { const d = doc(); const out = [d]; const o = d && d.getElementById ? d.getElementById('orders') : null; if (o && o.shadowRoot) out.push(o.shadowRoot); return out; };
  const shown = (el) => { if (!el || !el.isConnected) return false; const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = w.getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none'; };
  const all = (sel) => roots().flatMap((r) => [...r.querySelectorAll(sel)]).filter(shown);
  const nameOf = (el) => ((el.getAttribute && el.getAttribute('aria-label')) || '') + ' ' + (el.textContent || '');
  const has = (el, txt) => (txt instanceof RegExp ? txt.test(nameOf(el).trim()) : nameOf(el).includes(txt));
  const one = (sel, txt) => all(sel).find((el) => !txt || has(el, txt)) || null;
  const top = () => { const m = all('.scrim .modal'); return m.length ? m[m.length - 1] : null; }; // the popup in front
  const inTop = (sel, txt) => { const m = top(); return m ? [...m.querySelectorAll(sel)].filter(shown).find((el) => !txt || has(el, txt)) || null : null; };
  const drawer = () => one('.drawer');
  const inDrawer = (sel, txt) => { const d = drawer(); return d ? [...d.querySelectorAll(sel)].filter(shown).find((el) => !txt || has(el, txt)) || null : null; };
  const page = () => (w.IBPages ? w.IBPages.current : '');
  const MENU = '[role="menuitem"], .menu button, .dropdown button, .menu li, .rmenu button';
  const item = (txt) => () => one(MENU, txt);
  const btn = (txt) => () => inTop('button', txt) || one('main button, #orders button', txt);
  // the side menu's page; on a phone the bottom bar, or «المزيد» first (a door: pressing it keeps the step) and then its sheet
  const navEl = (p) => one('.sidebar .nav-item[data-page="' + p + '"]') || one('.bottom-nav .bn-item[data-page="' + p + '"]') || one('.bn-sheet .bn-opt[data-page="' + p + '"]')
    || (one('.bottom-nav .bn-more .bn-item') ? { el: one('.bottom-nav .bn-more .bn-item'), via: true, label: 'المزيد' } : null);
  const tabEl = (txt) => all('main [role="tab"], main .tab').find((el) => has(el, txt)) || null;
  const tabOn = (txt) => { const t = tabEl(txt); return !!t && (t.getAttribute('aria-selected') === 'true' || t.getAttribute('aria-current') === 'page' || t.classList.contains('on') || t.classList.contains('active')); };

  // ---- the steps: S(text, find, o) — o.any = any element like it moves the tour on (another row's ⋮), o.skip, o.end, o.hint, o.prefer
  const S = (text, find, o) => Object.assign({ text, find }, o || {});
  const NAV = (p, label) => S('افتح «' + label + '» من القايمة.', () => navEl(p), { skip: () => page() === p, prefer: 'side-l' });
  const TAB = (label) => S('افتح تاب «' + label + '».', () => tabEl(label), { skip: () => tabOn(label), prefer: 'below' });
  const FILL = (text, find, o) => S(text, find || top, Object.assign({ end: true, hint: 'كمّل من هنا ودوس زرار الحفظ اللي فيه — أنا مش هضغط حاجة بدالك.' }, o || {}));
  const ROW = 'main button[aria-label^="إجراءات "]'; // a row's ⋮
  // the ring on the row it is most likely about: o.pick(row element) first (another member's row, a maker with a request), else the first
  const rowOf = (el) => (el.closest ? el.closest('tr, .row, [role="row"], li') : null) || el;
  const rowMenu = (text, pick) => S(text || 'اضغط «⋮» على الصف اللي عايزه.', () => { const L = all(ROW); return (pick && L.find((b) => pick(rowOf(b), b))) || L[0] || null; }, { any: ROW, hint: 'أي صف — اللي عليه العلامة أو غيره' });
  const myName = () => { const D = w.IBDirectory; const me = D && D.me ? D.me() : null; return me && me.name ? String(me.name) : ''; };
  const notMe = (row, b) => { const n = myName(); return !n || !((b.getAttribute('aria-label') || '') + ' ' + (row.textContent || '')).includes(n); }; // a member's own row has no «حذف»
  const pendingReq = (row) => /طلب جديد/.test(row.textContent || ''); // a maker whose withdrawal request waits
  const MAKER = 'main table tbody tr .vendor-cell, main .kv-list .list-card .vendor-cell'; // the table — on a phone its cards
  const makerRow = S('اضغط على اسم المبتكر اللي عايزه.', () => one(MAKER), { any: MAKER + ', main .kv-list .list-card', skip: () => !!drawer(), hint: 'أي مبتكر في الجدول' }); // his file open = done
  const ORD = 'button.ibtn[aria-label="المزيد"]'; // the orders page's ⋮ (in its shadow root)
  const ordMenu = S('اضغط «⋮» على الأوردر اللي عايزه.', () => one(ORD), { any: ORD, hint: 'أي أوردر في القايمة' });
  const ordItem = (re, text) => S(text, () => all('button').find((el) => re.test((el.textContent || '').trim())) || null);
  const ordEdit = [NAV('orders', 'الأوردرات'), ordMenu, ordItem(/^\s*تعديل\s*$/, 'اختار «تعديل».')];
  const ordSubs = ordEdit.concat([S('افتح تاب «الأوردرات الفرعية».', () => all('button, [role="tab"]').find((el) => /الأوردرات الفرعية/.test(el.textContent || '') && el.closest('#cdlg, .dlg, dialog, .modal')) || null)]);
  const CUST = 'button.who-cell';
  const custRow = S('اضغط على اسم العميل.', () => one(CUST), { any: CUST });
  const REQ = 'main table tbody tr';
  const myReqs = [S('افتح قايمة حسابك من فوق.', () => one('.topbar .user button, .topbar [data-account], .topbar .acct-btn'), { skip: () => page() === 'profile', prefer: 'below' }),
    S('اختار «طلباتي».', item('طلباتي'), { skip: () => page() === 'profile' }),
    S('اضغط على الطلب.', () => all(REQ).find((el) => /TKT-/.test(el.textContent || '')) || null, { any: REQ })];

  // the settings (2026-11-29-settings-chat.md): its page — back to its cards when another section is open, the group's tab, the
  // section's «تفاصيل» (each step skipped once its screen is there)
  const setOpen = (sec) => page() === 'settings' && !!one('[data-set-wrap="' + sec + '"]');
  const SET = (sec, group, label) => [NAV('settings', 'الإعدادات'),
    S('ارجع لصفحة الإعدادات.', () => one('[data-set-back]'), { skip: () => setOpen(sec) || (page() === 'settings' && !!one('[data-set-jump]')), prefer: 'below' }),
    S('افتح تاب «' + group + '».', () => one('[data-set-jump-to="' + group + '"]'), { skip: () => setOpen(sec) || !!one('[data-set-edit="' + sec + '"]'), prefer: 'below' }),
    S('اضغط «تفاصيل» على «' + label + '».', () => one('[data-set-edit="' + sec + '"]'), { skip: () => setOpen(sec) })];
  const INTEG = SET('integrations', 'الربط والأدوات', 'الربط بالمنصات'); const TEAM = SET('team', 'الشركة والفريق', 'الفريق والصلاحيات').concat([TAB('الأدوار والصلاحيات')]);
  const NOTIF = SET('notifications', 'التشغيل', 'التنبيهات');
  const NR_MENU = '[data-nr-rule] button[aria-label="إجراءات"]';
  // phase 2 (2026-11-29-settings-chat.md): «القوائم والحالات», «تعليمات الذكاء الاصطناعي», the quick actions
  const LISTS = SET('lists', 'التشغيل', 'القوائم والحالات'); const AISET = SET('ai', 'الربط والأدوات', 'تعليمات الذكاء الاصطناعي');
  const LIST_MENU = '[data-lists] button[aria-label="إجراءات"]';
  const LIST_ADD = '[data-reason-add], [data-status-add], [data-material-add], [data-expense-add], [data-maker-cat-add], [data-style-add]';
  const listPick = S('اختار القايمة من الجنب.', () => one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'أي قايمة', prefer: 'side-l' });
  // a removal: a list whose items go (the reasons) shown first — the order statuses' base ones stay
  const listPickDel = S('اختار القايمة من الجنب — اللي فوقها «قايمة بتتعدّل».', () => one('[data-list-tab="cancel"]') || one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'قايمة بتتعدّل', prefer: 'side-l' });
  // an assistant to archive: an added one (they come after the system's in the labels)
  const agentAdded = () => { const L = all('[data-ag-tab]').filter((el) => !el.classList.contains('off')); return L.length ? L[L.length - 1] : null; };
  const listRow = S('اضغط «⋮» على العنصر.', () => one(LIST_MENU), { any: LIST_MENU, lost: 'القايمة دي مفيهاش حاجة تتعدّل — اختار قايمة تانية من الجنب.' });
  const QUICK = S('اضغط «إجراءات سريعة» فوق.', () => one('[data-quick]'), { prefer: 'below' });
  const QMANAGE = [QUICK, S('اختار «إدارة الإجراءات السريعة».', item('إدارة الإجراءات السريعة')),
    S('اضغط «⋮» على الإجراء.', () => one('[data-qa-more]'), { any: '[data-qa-more]', lost: 'مفيش إجراءات سريعة تقدر تعدّلها لسه — ضيف واحد الأول.' })];
  // phase 3 (2026-11-29-settings-chat.md decision 19): «إعداد» — the HR holidays, the inventory's settings, a deposit rule, the danger zone
  const HRSET = SET('hr', 'الشركة والفريق', 'الموارد البشرية'); const INVSET = SET('inventory', 'التشغيل', 'المخزن'); const MKSET = SET('makers', 'التشغيل', 'إعدادات المبتكرين');
  const DEP_MENU = '[data-dep-rule]';
  const depRow = S('اضغط «⋮» على القاعدة اللي عايز تمسحها.', () => { const b = one(DEP_MENU); const tr = b && b.closest('tr'); return tr ? tr.querySelector('button[aria-label^="إجراءات"]') : null; },
    { any: 'tr button[aria-label^="إجراءات"]', lost: 'مفيش قواعد عربون — ضيف واحدة بـ «إضافة قاعدة».' });
  const rolePick = (text, notAdmin) => S(text, () => { const L = all('[data-role-chip]'); return (notAdmin ? L[1] : L[0]) || null; }, { any: '[data-role-chip], [data-role-level]', hint: notAdmin ? 'أي دور غير «الإدارة»' : 'أي دور' });
  const roleSet = S('اضغط «إعدادات الدور».', () => one('[data-role-levels] button', 'إعدادات الدور'));

  const TOURS = {
    'add.product': { done: 'كده خلصت — المنتجات بتترفع على الموقع مسودة لحد ما تنشرها.', steps: [NAV('products', 'المنتجات'), S('اضغط «+ دفعة منتجات جديدة».', btn('دفعة منتجات جديدة'), { prefer: 'below' }),
      FILL('اختار حالة البيانات اللي معاك (شيت جاهز · داتا على الواتساب · صور وعايز شيت) ونوع المنتجات، واضغط «ابدأ» — وبعدها كمّل الخطوات لحد «ارفع على الموقع».')] },
    'edit.product': { steps: [NAV('products', 'المنتجات'), TAB('سجل المنتجات'), rowMenu('اضغط «⋮» على المنتج اللي عايز تعدّله.'), S('اختار «تعديل».', item('تعديل')),
      FILL('صفحة المنتج اتفتحت بتاباتها — عدّل اللي محتاجه واضغط «احفظ على الموقع».', () => one('main'), { hint: 'أنا مش هحفظ حاجة بدالك' })] },
    'delete.product': { steps: [NAV('products', 'المنتجات'), TAB('سجل المنتجات'), rowMenu('اضغط «⋮» على المنتج اللي عايز تمسحه.'), S('اختار «مسح».', item('مسح')),
      FILL('أكّد من البوب أب — المنتج بيروح مهملات الموقع (مش مسح نهائي) وتقدر ترجّعه.')] },
    'add.maker': { steps: [NAV('vendors', 'المبتكرين'), S('اضغط «+ إضافة مبتكر».', btn('إضافة مبتكر'), { prefer: 'below' }),
      FILL('املا المراحل الأربعة بـ «التالي»، وفي الآخر «إضافة المبتكر» — متجره على الموقع وبراند باسمه بيتعملوا معاه.')] },
    'edit.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerRow, S('ملفه اتفتح — اضغط «تعديل» جنب القسم اللي عايزه.', () => inDrawer('button', 'تعديل'), { any: '.drawer button' }),
      FILL('عدّل واحفظ — اللي ليه نسخة على الموقع بيتبعت لمتجره لوحده.')] },
    'delete.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerRow, S('اضغط «⋮» فوق في ملفه.', () => inDrawer('button[aria-label="المزيد"]')), S('اختار «حذف المبتكر».', item('حذف المبتكر')),
      FILL('اكتب السبب وأكّد — ولو ليه أوردرات أو حسابات بيتأرشف بدل ما يتمسح.')] },
    'add.money': { steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «+ إضافة مصروفات».', btn('إضافة مصروفات'), { prefer: 'below' }),
      S('اختار «سحب» أو «إيداع».', item('سحب'), { any: MENU }), FILL('املا الحساب والمبلغ والتاريخ والنوع والمستفيد، واضغط «حفظ».')] },
    'edit.money': { steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «⋮» على الحركة اللي عايز تعدّلها.', () => one('main button[aria-label="إجراءات الصف"]'), { any: 'main button[aria-label="إجراءات الصف"]' }),
      S('اختار «تعديل».', item('تعديل')), FILL('نفس البوب أب متملّي — عدّل واحفظ.')] },
    'delete.money': { done: 'اتلغت الحركة — وبتفضل في السجل ملغية. لو غلطت، اضغط «تراجع» في الرسالة اللي ظهرت فوق.',
      steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «⋮» على الحركة.', () => one('main button[aria-label="إجراءات الصف"]'), { any: 'main button[aria-label="إجراءات الصف"]' }),
        S('اختار «حذف» — الحركة بتتلغي على طول من غير تأكيد (ولو غلطت فيه «تراجع»).', item('حذف'), { hint: 'الضغطة دي بتاعتك — أنا مش هضغط حاجة بدالك' })] },
    'add.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), S('اضغط «قسم رئيسي جديد» — أو «⋮» على قسم › «إضافة قسم فرعي».', btn('قسم رئيسي جديد')),
      FILL('اكتب الاسم بالإنجليزي والعربي وارفع صورة لو عايز، واضغط «اعمل القسم».')] },
    'edit.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), S('اضغط «⋮» على القسم.', () => one('main button[aria-label^="إجراءات القسم"]'), { any: 'main button[aria-label^="إجراءات القسم"]' }),
      S('اختار «تعديل».', item('تعديل')), FILL('عدّل الاسمين والـ Slug والصورة واحفظ — والترتيب بالسحب من الست نقط.')] },
    'delete.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), S('اضغط «⋮» على القسم.', () => one('main button[aria-label^="إجراءات القسم"]'), { any: 'main button[aria-label^="إجراءات القسم"]' }),
      S('اختار «حذف».', item('حذف')), FILL('أكّد — القسم اللي فيه منتجات أو أقسام فرعية مابيتمسحش.')] },
    'add.member': { steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), S('اضغط «+ إضافة عضو».', btn('إضافة عضو'), { prefer: 'below' }),
      FILL('املا بياناته والوظيفة والدور والمرتب، واضغط «إضافة وعمل الحساب» — بيوصله إيميل يعمل منه الباسورد.')] },
    'edit.member': { steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), rowMenu('اضغط «⋮» على صف الموظف.', notMe), S('اختار «فتح الملف».', item('فتح الملف')),
      FILL('في كارت «بيانات العضو والصلاحيات»: «تعديل البيانات» أو «الدور والصلاحيات».', () => one('[data-member-card]') || btn('تعديل البيانات')() || one('main'), { hint: 'للأدمن أو المدير المباشر' })] },
    'delete.member': { steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), rowMenu('اضغط «⋮» على صف الموظف.', notMe), S('اختار «حذف العضو نهائي».', item('حذف العضو')),
      FILL('أكّد — لو ليه سجلات مش هيتمسح، اوقفه من «الإعدادات › الفريق» بدل كده.')] },
    'add.order': { steps: [NAV('cs', 'خدمة العملاء'), TAB('الرسايل'),
      S('افتح محادثة العميل من القايمة.', () => one('main .cs-list .cv'), { any: 'main .cs-list .cv', skip: () => !!btn('إنشاء أوردر')() || !!one('main .cs-inbox.show-chat') || !!one('main [data-panel-toggle][aria-pressed="false"]') }),
      // the file: closed by default on a phone or a tablet (a sheet over the chat — 2026-11-29-cs-panel-sheet.md), or hidden by the member on a desktop
      S('افتح ملف العميل — اضغط «إظهار ملف العميل» فوق المحادثة.', () => one('main [data-panel-toggle][aria-pressed="false"]'), { skip: () => !one('main [data-panel-toggle][aria-pressed="false"]'), hint: 'على الموبايل والتابلت بيفتح فوق المحادثة، و«إغلاق» فوقه بيقفله.' }),
      S('اضغط «إنشاء أوردر» في «إجراءات سريعة» في ملف العميل.', btn('إنشاء أوردر')),
      FILL('اختار المنتجات والكميات وبيانات الشحن، واضغط «اعمل الأوردر» — بيتعمل على الموقع مستني الدفع.')] },
    'edit.order': { steps: ordEdit.concat([FILL('«تعديل الأوردر» اتفتح — بيانات الأوردر والأوردرات الفرعية؛ عدّل واضغط «حفظ التعديلات».', () => one('#cdlg') || top())]) },
    'delete.order': { steps: [NAV('orders', 'الأوردرات'), ordMenu, ordItem(/^\s*مسح\s*$/, 'اختار «مسح».'), FILL('اكتب السبب وأكّد — الأوردر بيتلغي الأول ويروح مهملات الموقع.', () => one('#cdlg') || top())] },
    'add.sub': { steps: ordSubs.concat([S('اضغط «+ إضافة منتج» في الأوردر الفرعي.', () => all('button').find((el) => /إضافة منتج/.test(el.textContent || '')) || null), FILL('اختار المنتج والكمية والسعر وأكّد.', () => one('#cdlg') || top())]) },
    'edit.sub': { steps: ordSubs.concat([S('اضغط «تعديل الحالة على الموقع».', () => all('button').find((el) => /تعديل الحالة على الموقع/.test(el.textContent || '')) || null), FILL('اختار الحالة وأكّد.', () => one('#cdlg') || top())]) },
    'delete.sub': { steps: ordSubs.concat([S('اضغط «مسح المنتج» على المنتج.', () => all('button').find((el) => /مسح المنتج/.test(el.textContent || '')) || null), FILL('أكّد — المنتج بيتشال من الأوردر الفرعي على الموقع.', () => one('#cdlg') || top())]) },
    'add.design': { steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «ابدأ كامبين».', btn('ابدأ كامبين')),
      FILL('كمّل الخطوات الأربعة: التفاصيل · البناء · المراجعة · النشر والتحميل.', () => one('main'))] },
    'edit.design': { steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «افتح» على الكامبين اللي عايز تعدّلها.', () => one('main table tbody button', 'افتح'), { any: 'main table tbody button' }),
      FILL('الكامبين اتفتحت — عدّل في أي خطوة واحفظ.', () => one('main'))] },
    'delete.design': { steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «⋮» على الكامبين.', () => one('main button[aria-label="إجراءات"]'), { any: 'main button[aria-label="إجراءات"]' }),
      S('اختار «احذف الكامبين».', item('احذف الكامبين')), FILL('أكّد الحذف من البوب أب — الكامبين بتتشال من «آخر الشغل».')] },
    'add.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), S('اضغط «+ إضافة عميل».', btn('إضافة عميل')), FILL('املا الاسم والتليفون والمدينة واحفظ.')] },
    'edit.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), custRow, S('ملفه اتفتح — اضغط «تعديل».', () => inDrawer('button', /^\s*تعديل\s*$/)), FILL('عدّل الاسم أو المدينة أو التاجز واضغط «حفظ».')] },
    'delete.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), custRow, S('اضغط «⋮» في ملفه.', () => inDrawer('button[aria-label="إجراءات"]')), S('اختار «دمج مع عميل تاني».', item('دمج مع عميل تاني')),
      FILL('اختار العميل التاني وأكّد — العملاء بيتدمجوا مش بيتمسحوا.')] },
    'add.hr': { steps: [NAV('tickets', 'طلبات الفريق'), S('اضغط «+ فتح طلب».', btn('فتح طلب'), { prefer: 'below' }),
      FILL('اختار النوع («طلب إجازة» · «طلب سلفة» · «طلب فترة راحة») واملا الأيام أو المبلغ، واضغط «إنشاء الطلب» — بيروح لمديرك المباشر.')] },
    'edit.hr': { steps: myReqs.concat([FILL('الطلب مابيتعدّلش بعد ما يتبعت — لو لسه مستني القرار «إلغاء الطلب» واعمل واحد جديد.', () => one('[data-hr-request]') || drawer())]) },
    'delete.hr': { steps: myReqs.concat([FILL('اضغط «إلغاء الطلب» — بينفع وهو لسه مستني القرار بس.', () => one('[data-rq-cancel]') || one('[data-hr-request]') || drawer())]) },
    'add.lot': { steps: [NAV('inventory', 'المخزون'), S('اضغط «+ استلام في المخزن».', btn('استلام في المخزن')), FILL('دوّر على الأوردر واختار سطوره — أو «استلام يدوي» لقطعة من غير أوردر.')] },
    'edit.lot': { steps: [NAV('inventory', 'المخزون'), TAB('سجل المخزون'), rowMenu('اضغط «⋮» على القطعة.'), S('اختار «تسوية كمية».', item('تسوية كمية')), FILL('اكتب الكمية والسبب واحفظ.')] },
    'delete.lot': { steps: [NAV('inventory', 'المخزون'), TAB('الجرد'), S('اضغط «جرد جديد».', btn('جرد جديد')), S('اضغط «ابدأ الجرد».', () => inTop('button', 'ابدأ الجرد')),
      S('اضغط «⋮» على سطر القطعة.', () => inTop('button[aria-label^="إجراءات "]'), { any: '.scrim .modal button[aria-label^="إجراءات "]' }), S('اختار «شيل من المخزن».', item('شيل من المخزن')),
      FILL('اختار السبب وأكّد — القطعة بتطلع من المخزن بحركة مسجّلة.')] },
    'add.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerRow, S('في ملفه اضغط «إضافة براند».', () => inDrawer('[data-add-brand]')), FILL('اكتب الاسم والكود واحفظ.')] },
    'edit.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerRow, S('اضغط «⋮» على البراند.', () => inDrawer('[data-brand-menu]')), S('اختار «تعديل».', item('تعديل')), FILL('عدّل الاسم أو الكود أو الأسماء التانية واضغط «حفظ».')] },
    'delete.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerRow, S('اضغط «⋮» على البراند.', () => inDrawer('[data-brand-menu]')), S('البراند مابيتمسحش — اختار «نقل لمبتكر تاني».', item('نقل لمبتكر')),
      FILL('اختار المبتكر والتاريخ وأكّد.')] },
    'settle.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), rowMenu('اضغط «⋮» على المبتكر.', (row) => !pendingReq(row)),
      S('اختار «تسوية دلوقتي (تقفيل الحساب)».', item('تسوية دلوقتي'), { lost: 'مش ظاهرة؟ المبتكر اللي عنده طلب سحب مستني الموافقة مالوش «تسوية» — وافق على طلبه أو ارفضه الأول، ولازم يبقى ليه متجر على الموقع.' }),
      FILL('راجع التقرير واضغط «اعمل طلب سحب على Dokan» بالمبلغ.')] },
    // the settings (2026-11-29-settings-chat.md): a platform's link, a role and its permissions, an alert — the admin's
    'add.integration': { steps: INTEG.concat([S('اختار نوع الربط من التابات اللي فوق الكروت.', () => one('[data-itabs] [role="tab"]'), { any: '[data-itabs] [role="tab"]', skip: () => !!one('[data-integ-connect]'), hint: 'أي نوع' }),
      S('اضغط «ربط» على كارت المنصة.', () => one('[data-integ-connect]'), { any: '[data-integ-connect]' }), FILL('حط المفتاح واضغط «حفظ واختبار» — بيتحفظ في الخزنة ومابيظهرش تاني.')]) },
    'edit.integration': { steps: INTEG.concat([S('اضغط «إيقاف مؤقت» أو «غيّر المفتاح» على كارت المنصة المربوطة.', () => one('[data-integ-pause]') || one('[data-integ-connect]'), { any: '[data-integ-pause], [data-integ-connect], [data-integ-test], [data-integ-resume]',
      lost: 'مفيش منصة مربوطة في التاب ده — جرّب تاب تاني من فوق.' }), FILL('عدّل واحفظ — و«كمّل» على الكارت بيرجّع المنصة الموقوفة.')]) },
    'delete.integration': { steps: INTEG.concat([S('اضغط «فصل» (أو «إلغاء الربط») على كارت المنصة المربوطة.', () => one('[data-integ-unlink]'), { any: '[data-integ-unlink]', lost: 'مفيش منصة مربوطة في التاب ده — جرّب تاب تاني من فوق.' }),
      FILL('أكّد الفصل — المفتاح بيتمسح من الخزنة لحد ما تربطه تاني.')]) },
    'add.role': { steps: TEAM.concat([S('اضغط «+ دور مخصص».', btn('دور مخصص')), FILL('اكتب الاسم واختار الدور اللي يبدأ بصلاحياته واضغط «إنشاء الدور».')]) },
    'edit.role': { steps: TEAM.concat([rolePick('اضغط على الدور اللي عايز تعدّله — وتحته اختار المستوى (مدير · موظف · مشاهد).'), roleSet,
      FILL('عدّل الاسم أو الصلاحيات أو التنبيهات من التابات واضغط «حفظ» — والمصفوفة اللي تحت بتتعدّل على طول كمان.')]) },
    'delete.role': { steps: TEAM.concat([rolePick('اضغط على الدور اللي عايز تحذفه.', true), roleSet, S('اضغط «حذف الدور».', () => inTop('button', 'حذف الدور'), { lost: '«الإدارة» مالهاش «حذف الدور» — اختار دور تاني.' }),
      FILL('اختار أعضاءه يروحوا لأنهي دور، وعلّم «فاهم إن حذف الدور نهائي» واضغط «حذف نهائي».')]) },
    'add.alert': { steps: NOTIF.concat([S('اضغط «+ تنبيه» جنب القسم الفرعي.', () => one('[data-nr-add]'), { any: '[data-nr-add]' }), FILL('اختار العنصر ونوع التنبيه والوضع والوقت والمستلم واضغط «حفظ».')]) },
    'edit.alert': { steps: NOTIF.concat([S('اضغط «⋮» على التنبيه اللي عايز تعدّله.', () => one(NR_MENU), { any: NR_MENU }), S('اختار «تعديل».', item('تعديل')),
      FILL('عدّل واضغط «حفظ» — والمفتاح جنب التنبيه بيوقفه أو يشغّله.')]) },
    'delete.alert': { steps: NOTIF.concat([S('اضغط «⋮» على التنبيه.', () => one(NR_MENU), { any: NR_MENU }), S('اختار «حذف».', item('حذف')), FILL('أكّد الحذف — التنبيه بيتمسح وتنبيهاته بتختفي من الجرس.')]) },
    'add.list': { steps: LISTS.concat([S('اختار القايمة من الجنب — اللي فوقها «قايمة بتتعدّل».', () => one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'أي قايمة', prefer: 'side-l' }),
      S('اضغط «+ إضافة».', () => one(LIST_ADD), { any: LIST_ADD, lost: 'القايمة دي ثابتة — بيتغيّر اسمها بس. اختار قايمة فوقها «قايمة بتتعدّل».' }), FILL('اكتب الاسم واضغط «إضافة».')]) },
    'edit.list': { steps: LISTS.concat([listPick, listRow, S('اختار «تغيير الاسم» (أو «تعديل»).', () => one(MENU, 'تغيير الاسم') || one(MENU, 'تعديل')),
      FILL('اكتب الاسم الجديد واضغط «حفظ» — والترتيب بالسحب من الست نقط.')]) },
    'delete.list': { steps: LISTS.concat([listPickDel, listRow, S('اختار «حذف».', item('حذف'), { lost: 'العنصر ده ثابت — مابيتمسحش. اختار عنصر تاني.' }), FILL('أكّد الحذف — اللي اتسجل بيه قبل كده بيفضل.')]) },
    'add.ai': { steps: [NAV('ai', 'الذكاء الاصطناعي'), S('اضغط «مساعد جديد».', () => one('[data-ai-add]'), { prefer: 'below' }),
      FILL('اكتب الاسم واختار الصلاحية اللي بتفتحه والبيانات اللي بيقراها واضغط «ضيف المساعد» — والقواعد والسكيلز من «الإعدادات › تعليمات الذكاء الاصطناعي › المساعدين».')] },
    'edit.ai': { steps: AISET.concat([TAB('مصادر الذكاء'), FILL('اختار الشركة لكل نوع محتوى أو لكل أداة — بيتحفظ على طول، والمربوط بس بيظهر.', () => one('.prov-grid') || top())]) },
    'delete.ai': { steps: AISET.concat([TAB('المساعدين'), S('اختار المساعد المضاف من الليبلز.', agentAdded, { any: '[data-ag-tab]', hint: 'مساعد مضاف' }),
      S('اضغط «أرشف».', btn('أرشف'), { lost: 'مساعدين السيستم مابيتأرشفوش — اختار مساعد مضاف.' }), FILL('أكّد الأرشفة — شاتاته بتفضل، و«رجّعه» من نفس المكان.')]) },
    'add.quick': { steps: [QUICK, S('اختار «+ ضيف الصفحة دي».', item('ضيف الصفحة دي')), FILL('سمّيه واختار مين يشوفه واضغط «ضيف».')] },
    'edit.quick': { steps: QMANAGE.concat([S('اختار «تعديل».', item('تعديل')), FILL('عدّل الاسم أو اللينك أو الظهور واضغط «احفظ».')]) },
    'delete.quick': { steps: QMANAGE.concat([S('اختار «امسح».', item('امسح')), FILL('أكّد — الإجراء بيتشال من القايمة والصفحة نفسها مش هتتأثر.')]) },
    'add.setting': { steps: HRSET.concat([S('اضغط «+ عطلة» — أو «+ نوع إجازة» / «+ وقت عمل مخصص».', () => one('[data-hs-holiday]'), { any: '[data-hs-holiday], [data-hs-leave], [data-hs-sched-add]' }),
      FILL('اكتب الاسم والتاريخ واضغط «إضافة» — وقواعد العربون من «إعدادات المبتكرين» والأوراق من «الأوراق الرسمية» بنفس الطريقة.')]) },
    'edit.setting': { steps: INVSET.concat([S('غيّر الإعداد اللي عايزه — مثلًا مفتاح «السحب التلقائي».', () => one('[data-inv-settings] [role="switch"]'), { any: '[data-inv-settings] [role="switch"], [data-inv-settings] input' }),
      FILL('اضغط «حفظ» فوق — والأقسام التانية بنفس الطريقة: تغيّر وتحفظ.', () => one('[data-set-save]'))]) },
    'delete.setting': { steps: MKSET.concat([depRow, S('اختار «حذف».', item('حذف')), FILL('أكّد — الأوردرات اللي فوق المبلغ ده هتمشي على القاعدة اللي قبلها، و«امسح كل حاجة» من «البيانات › منطقة الخطر».')]) },
    // the three the teacher adds (Safwat 28 Nov — the guides «go live», with the withdrawal request's approval and refusal and a report)
    'approve.withdraw': { title: 'إزاي أوافق على طلب سحب', steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), rowMenu('اضغط «⋮» على المبتكر اللي عنده طلب سحب.', pendingReq),
      S('اختار «طلب السحب».', item('طلب السحب (')), S('راجع وبعدين اضغط «موافقة على طلب السحب».', () => one('[data-vb-ask]')), FILL('اختار الحساب اللي اتحوّل منه وأكّد — بيتكتب على Dokan.')] },
    'reject.withdraw': { title: 'إزاي أرفض طلب سحب', steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), rowMenu('اضغط «⋮» على المبتكر اللي عنده طلب سحب.', pendingReq),
      S('اختار «رفض طلب السحب».', item('رفض طلب السحب')), FILL('اكتب السبب وأكّد — المبلغ بيرجع لرصيده على Dokan.')] },
    'report': { title: 'إزاي أطلع تقرير', steps: [NAV('reports', 'التقارير'), S('اختار التاب اللي عايزه (الأوردرات · المبتكرين · الحسابات …).', () => one('main [role="tablist"]')),
      FILL('اختار الفترة من فوق — والجداول فيها «بحث» و«فلتر» و«مشاركة / تحميل».', () => one('main'), { hint: 'وتقدر تقول للمساعد «تقرير …» ويجهزهولك' })] } };

  const EXTRA = [['approve.withdraw', /(وافق|اوافق|موافق|approve).*(طلب )?(ال)?سحب|(طلب )?(ال)?سحب.*(وافق|اوافق|موافق)/], ['reject.withdraw', /(ارفض|رفض|reject).*(طلب )?(ال)?سحب|(طلب )?(ال)?سحب.*(ارفض|رفض)/],
    ['report', /(اطلع|اعمل|اشوف|اجيب|اطبع)? ?تقرير|report/]];
  const HOW = /(^|\s)(ازاي|إزاي|ازي|ازاى|how)(\s|$)/;
  function detect(text) {
    const t = norm(text); if (!t || !HOW.test(' ' + t + ' ')) return '';
    const x = EXTRA.find(([, re]) => re.test(t)); if (x) return x[0];
    const H = w.IBHowTo; const g = H && H.detect ? H.detect(text) : ''; return g && TOURS[g] ? g : 'menu';
  }
  const titleOf = (id) => (TOURS[id] && TOURS[id].title) || (w.IBHowTo && w.IBHowTo.GUIDES && w.IBHowTo.GUIDES[id] ? w.IBHowTo.GUIDES[id].title : '');
  const textsOf = (id) => (TOURS[id] ? TOURS[id].steps.map((s) => s.text) : []);
  function get(id) { const T = TOURS[id]; if (!T) return null; return { id, title: titleOf(id) || 'شرح', done: T.done || '', steps: T.steps }; }
  return { get, ids: () => Object.keys(TOURS), detect, titleOf, textsOf, _norm: norm };
});
