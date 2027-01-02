/* «المعلم الذكي» — the live tutorials' steps (docs/superpowers/plans/2026-11-28-teacher.md). Not a block.
   One tour per «إزاي…» guide (IBHowTo.GUIDES — the 37) and the three it adds (approve / reject a withdrawal request, a report): each step
   rings the real thing the member presses — the side menu's page (the bottom bar or «المزيد» on a phone), the page's tab, a button, a
   row's ⋮, a menu's item — and a popup or a page is the last screen («تمام»): the member fills it and presses its own button.
   The tours walk the system the way tools/howto/recipes.mjs takes its screens — a new guide gets its steps here and its screens there.
     IBTourSteps.get(id)     → { id, title, done, steps } (browser only — the steps find things on the page)
     IBTourSteps.ids()       → every tour id;  IBTourSteps.detect(text) → a tour id, 'menu' or '' (IBHowTo.detect + the three)
     IBTourSteps.titleOf(id) / textsOf(id) → the title and the steps' words (the chat's written list)
   The settings (Safwat 1 Dec — docs/superpowers/plans/2026-12-01-dec1-requests.md phase 5): a tour for every section of the settings page,
   under the page's own tabs and cards (SETTINGS — the same names, the same order); each says who may do it (needOf / may — the settings
   are the admin's, the quick actions everyone's) and where its place is (placeOf — the section, its own tab, the thing to mark).
     IBTourSteps.settingsMap() → [{ group, sections: [{ id, name, tours: [ids] }] }]
     IBTourSteps.needOf(id) → 'admin' | '';  may(id) → boolean;  placeOf(id) → { sec, sub, label, find() } | null */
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
  const tabEl = (txt) => all('main [role="tab"], main .tab, [data-otab]').find((el) => has(el, txt)) || null; // [data-otab]: the orders page's tabs, in its own root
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
  // a member's own row has no «حذف» — known by the row's own name (its ⋮'s label, else its member cell), not the whole row: «المدير
  // المباشر» in «الفريق» names me on the rows of the members I manage (Safwat 6 Dec)
  const notMe = (row, b) => { const n = myName(); if (!n) return true; const lab = (b.getAttribute('aria-label') || '').replace(/^إجراءات\s*/, '').trim();
    return !(lab || ((row.querySelector ? row.querySelector('.mlink') : null) || row).textContent || '').includes(n); };
  const pendingReq = (row) => /طلب جديد/.test(row.textContent || ''); // a maker whose withdrawal request waits
  const MAKER = 'main table tbody tr .vendor-cell, main .kv-list .list-card .vendor-cell'; // the table — on a phone its cards
  const makerRow = S('اضغط على اسم المبتكر اللي عايزه.', () => one(MAKER), { any: MAKER + ', main .kv-list .list-card', skip: () => !!drawer(), hint: 'أي مبتكر في الجدول' }); // his file open = done
  const ORD = 'button.ibtn[aria-label="المزيد"]'; // the orders page's ⋮ (in its shadow root)
  const ordMenu = S('اضغط «⋮» على الأوردر اللي عايزه.', () => one(ORD), { any: ORD, hint: 'أي أوردر في القايمة' });
  const ordItem = (re, text) => S(text, () => all('button').find((el) => re.test((el.textContent || '').trim())) || null);
  const ordEdit = [NAV('orders', 'الأوردرات'), ordMenu, ordItem(/^\s*تعديل\s*$/, 'اختار «تعديل».')];
  const ordSubs = ordEdit.concat([S('افتح تاب «الأوردرات الفرعية».', () => all('button, [role="tab"]').find((el) => /الأوردرات الفرعية/.test(el.textContent || '') && el.closest('#cdlg, .dlg, dialog, .modal')) || null)]);
  const MSG_MORE = 'main .cs-msgs [data-msg-tools] button[aria-label="إجراءات الرسالة"]'; // a chat message's ⋮ (cs-delete.js)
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
  // «التنبيهات» has three tabs (Safwat 3 Dec): the alerts' tours work in «تفاصيل التنبيهات», the bell's order in «واجهة التنبيهات», what
  // holds for every alert — the default numbers, the quiet time — in «عام» (Safwat 22 Dec; found by its hook: the word is in other names)
  const NOTIF0 = SET('notifications', 'التشغيل', 'التنبيهات'); const NOTIF = NOTIF0.concat([TAB('تفاصيل التنبيهات')]);
  const genTab = () => one('#pg-settings [data-nf-view="general"]');
  const NOTIFGEN = NOTIF0.concat([S('افتح تاب «عام».', genTab, { skip: () => { const t = genTab(); return !!t && t.getAttribute('aria-selected') === 'true'; }, prefer: 'below' })]);
  const NR_REP = () => all('[data-nr-rule]').find((r) => r.querySelector('[data-nr-mode="report"]')) || null; // the tree marks it «تقرير»
  const inRep = (sel) => () => { const r = NR_REP(); return r ? r.querySelector(sel) : null; };
  const nrSec = (k) => () => inTop('[data-nr-sec="' + k + '"]');
  const NR_MENU = '[data-nr-rule] button[aria-label="إجراءات"]'; // 0320 (28 Dec): its five walks open the report from this row
  // phase 2 (2026-11-29-settings-chat.md): «القوائم والحالات», «تعليمات الذكاء الاصطناعي», the quick actions
  const LISTS = SET('lists', 'التشغيل', 'القوائم والحالات'); const AISET = SET('ai', 'الربط والأدوات', 'تعليمات الذكاء الاصطناعي');
  const LIST_MENU = '[data-lists] button[aria-label="إجراءات"]';
  const LIST_ADD = '[data-reason-add], [data-status-add], [data-material-add], [data-expense-add], [data-maker-cat-add], [data-style-add]';
  const listPick = S('اختار القايمة من الجنب.', () => one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'أي قايمة', prefer: 'side-l' });
  // a removal: a list whose items go (the reasons) shown first — the order statuses' base ones stay
  const listPickDel = S('اختار القايمة من الجنب — اللي فوقها «قايمة بتتعدّل».', () => one('[data-list-tab="cancel"]') || one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'قايمة بتتعدّل', prefer: 'side-l' });
  // an assistant to archive: an added one (they come after the system's in the labels)
  const agentAdded = () => { const L = all('[data-ag-tab]').filter((el) => !el.classList.contains('off')); return L.length ? L[L.length - 1] : null; };
  // a product by its photo (2026-12-23-product-photo-search.md): the member's own file, then the chat's answer — one more of its answers than
  // there were at the press (the thing is looked for in every frame, the wait asked only while the step waits)
  const answers = (() => { const n = () => all('#pg-ai .mk-msg.ai[data-mk-turn]').length; let from = 0; let waits = false; return { see: () => { if (!waits) from = n(); waits = false; }, more: () => { waits = true; return n() > from; } }; })();
  const inPhoto = (sel) => () => { const L = all('#pg-ai [data-ph-card]'); const c = L[L.length - 1]; return c ? c.querySelector(sel) : null; }; // the last answer's card
  const photoHit = inPhoto('[data-ph-product]'); const photoNear = inPhoto('[data-ph-near]');
  const listRow = S('اضغط «⋮» على العنصر.', () => one(LIST_MENU), { any: LIST_MENU, lost: 'القايمة دي مفيهاش حاجة تتعدّل — اختار قايمة تانية من الجنب.' });
  const QUICK = S('اضغط «إجراءات سريعة» فوق.', () => one('[data-quick]'), { prefer: 'below' });
  const QMANAGE = [QUICK, S('اختار «إدارة الإجراءات السريعة».', item('إدارة الإجراءات السريعة')),
    S('اضغط «⋮» على الإجراء.', () => one('[data-qa-more]'), { any: '[data-qa-more]', lost: 'مفيش إجراءات سريعة تقدر تعدّلها لسه — ضيف واحد الأول.' })];
  // phase 3 (2026-11-29-settings-chat.md decision 19): «إعداد» — the HR holidays, the inventory's settings, a deposit rule, the danger zone
  const HRSET = SET('hr', 'الشركة والفريق', 'الموارد البشرية'); const INVSET = SET('inventory', 'التشغيل', 'المخزن'); const MKSET = SET('makers', 'التشغيل', 'إعدادات المبتكرين');
  // phase 5: the rest of the page's sections
  const GENSET = SET('general', 'الشركة والفريق', 'عام'); const DOCSET = SET('docs', 'الشركة والفريق', 'الأوراق الرسمية'); const BRANDSET = SET('brand', 'الشركة والفريق', 'الهوية البصرية');
  const MEMBERS = SET('team', 'الشركة والفريق', 'الفريق والصلاحيات').concat([TAB('الأعضاء')]);
  const PAYSET = SET('payments', 'التشغيل', 'الحسابات والدفع'); const SECSET = SET('security', 'الأمان والبيانات', 'الأمان'); const ACTSET = SET('activity', 'الأمان والبيانات', 'سجل النشاط');
  const DATASET = SET('data', 'الأمان والبيانات', 'البيانات'); const QSET = SET('quick', 'الربط والأدوات', 'الإجراءات السريعة');
  // «الرد الآلي» (2026-12-06-autoreply-live.md phase 2): its card in «التشغيل» opens its own page of tabs, with one «حفظ» for all of them
  const ARSET = SET('autoreply', 'التشغيل', 'الرد الآلي');
  const SET_ROW = '#pg-settings table tbody button[aria-label^="إجراءات "]';
  const DEP_MENU = '[data-dep-rule]';
  const depRow = S('اضغط «⋮» على القاعدة اللي عايز تمسحها.', () => { const b = one(DEP_MENU); const tr = b && b.closest('tr'); return tr ? tr.querySelector('button[aria-label^="إجراءات"]') : null; },
    { any: 'tr button[aria-label^="إجراءات"]', lost: 'مفيش قواعد عربون — ضيف واحدة بـ «إضافة قاعدة».' });
  const rolePick = (text, notAdmin) => S(text, () => { const L = all('[data-role-chip]'); return (notAdmin ? L[1] : L[0]) || null; }, { any: '[data-role-chip], [data-role-level]', hint: notAdmin ? 'أي دور غير «الإدارة»' : 'أي دور' });
  const roleSet = S('اضغط «إعدادات الدور».', () => one('[data-role-levels] button', 'إعدادات الدور'));

  // ---- to the very end (Safwat 29 Nov — «تكمل معايا في التوتريال للاخر خالص»; 2026-11-30-teacher-to-the-end.md): a box to type in (a
  // search), rows to tick (the bulk bar's), a popup walked field by field to its button (IBTour's type / pick / form steps)
  const TYPE = (text, find, o) => S(text, find, Object.assign({ type: true }, o || {}));
  const PICK = (text, boxes, o) => S(text, null, Object.assign({ pick: true, boxes }, o || {}));
  const FORM = (text, o) => S(text, null, Object.assign({ form: true }, o || {}));
  const txtOf = (el) => String((el && el.textContent) || '').replace(/\s+/g, ' ').trim();
  // phase 5 (Safwat 1 Dec — «خطوات بالظبط زي الشاشة دلوقتي»): a card of a settings section explained — the ring on the card as the screen
  // names it (its head alone when the card is taller than the screen), the member changes what he wants in it, «التالي» moves on
  const LOOK = (text, find, o) => S(text, find, Object.assign({ look: true }, o || {}));
  const imaFrame = () => one('[data-ima-frame]'); // «تخيّل»: its panel is a page in a frame
  const secCard = (title) => { const t = String(title); const L = all('#pg-settings .card, #pg-settings section.sec').filter((c) => { const x = txtOf(c.querySelector('h2, h3, h4, .t-h5, .t-h6')); return !!x && (x === t || x.startsWith(t + ' (') || x.startsWith(t + ' —')); });
    const c = L[0]; if (!c) return null; const tall = c.getBoundingClientRect().height > (w.innerHeight || 800) * 0.7; return tall ? c.querySelector('.sec-h, .card-h, .dz-head, h2, h3, h4, .t-h5, .t-h6') || c : c; };
  const CARD = (title, text, o) => LOOK('كارت «' + title + '»: ' + text, () => secCard(title), o);
  // a thing in a card (a button by its data hook) — and the card itself while it is not there
  const inSet = (sel, txt) => () => one('#pg-settings ' + sel, txt);
  // a table's own search: its box once «بحث» opened the row under the card's head — the button is a door to it
  const searchIn = (card) => () => { const i = one(card + ' [data-tq-row] input'); if (i) return i; const b = one(card + ' [data-tq-btn]'); return b ? { el: b, via: true, label: 'بحث' } : null; };
  // «الرد الآلي» — the page's own actions (2026-12-06-teacher-everything.md decision 6, phase 2): the member picks the tab (العملاء ·
  // المبتكرين · الفريق) and the kind himself; then a box's «+», a card's switch or ⋮, «+ قسم فرعي», the bulk bar, «جرّب المحادثة», what
  // the system learned. Editing is «إدارة خدمة العملاء»'s (the team's replies the admin's) — the page shows no «+» / switch / ⋮ to anyone
  // else. The approvals' «موافقة» / «رفض» come with the approvals' engine (autoreply-live phase 5): until then the buttons only say so.
  const AR_TOS = '#tab-team, #tab-customers, #tab-makers';
  const arAt = () => { const p = page() === 'autoreply' ? one('[data-ar-tab]') : null; return p ? p.getAttribute('data-ar-tab') : ''; };
  const AR_NO = 'مش ظاهر قدامي — التعديل في «الرد الآلي» محتاج صلاحية «إدارة خدمة العملاء»، وردود «الفريق» بيعدّلها الأدمن بس.';
  const AR_OPEN = [NAV('autoreply', 'الرد الآلي'),
    S('اختار مين بيكلّمنا: تاب «العملاء» أو «المبتكرين» أو «الفريق».', () => one('#tab-customers') || one(AR_TOS),
      { any: AR_TOS, skip: () => ['team', 'customers', 'makers'].includes(arAt()), prefer: 'below', hint: 'أي تاب من التلاتة' })];
  const arKindTab = (label) => one('[data-ar-kinds] [role="tab"]', label);
  const AR_KIND = (label) => S('افتح «' + label + '».', () => arKindTab(label), { skip: () => { const t = arKindTab(label); return !!t && t.getAttribute('aria-selected') === 'true'; }, prefer: 'below' });
  const AR_ANY_KIND = LOOK('اختار النوع اللي فيه: «ردود ذكية» · «استفسارات ذكية» · «طلبات ذكية» — وبعدين «التالي».', () => one('[data-ar-kinds] > [role="tablist"]'), { hint: 'غيّر النوع لو محتاج' });
  // a card's ⋮ (the cards; «شكل المحادثة» names it by the card) — o.pick: not the tab's basic «عام» (it has no «انقل» / «حذف»)
  const AR_MENU = '[data-ar-rule] button[aria-label="إجراءات"], .ar-tree button[aria-label^="إجراءات «"]';
  const arMenu = (text, o) => S(text, () => { const L = all(AR_MENU); return ((o && o.pick) ? L.find(o.pick) : null) || L[0] || null; }, { any: AR_MENU, hint: (o && o.hint) || 'أي كارت', lost: AR_NO });
  const notGen = (b) => !b.closest('[data-ar-el="*"]');
  // (7 Dec: while the auto-reply is off for a tab's audience its switches are shut — the step asks for one that answers)
  const AR_SWITCH = '[data-ar-rule] button[role="switch"]:not([disabled])';
  const AR_SHUT = 'مفيش مفتاح بيتحرّك قدامي — لو الرد الآلي مش مفعّل للتاب ده من «الإعدادات › الرد الآلي» المفاتيح بتبقى «مش مفعّل» لحد ما يتفعّل (والحالة المحفوظة بتتغيّر من «تحديد» ← «شغّل / وقّف»)؛ وغير كده التعديل محتاج صلاحية «إدارة خدمة العملاء»، وردود «الفريق» للأدمن بس.';
  const AR_BOX = '[data-ar-rule] button.cb';
  // its form's fields: a words box («الكلمات المفتاحية» — a word is added with Enter) asks only while it holds no word yet
  const AR_FIELDS = 'input:not(.arx-tok-in):not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]):not([type=search]), '
    + '.arx-tok:not(:has(.arx-chip)) > .arx-tok-in, textarea, select, button.select, label.upload';
  const arAdd = (kind, label, step3) => ({ title: 'إزاي أضيف ' + kind + ' في الرد الآلي', done: 'كده خلصت ✓ — اتحفظ، وبيشتغل أول ما الرد الآلي يتشغّل من «الإعدادات › الرد الآلي».',
    steps: AR_OPEN.concat([AR_KIND(label),
      S('اضغط «+» على القسم اللي عايز تحطه فيه — كل قسم بعنصره (الأوردرات · المنتجات · …).', () => one('[data-ar-add-in]'), { any: '[data-ar-add-in], [data-ar-more] .chip', hint: 'أي قسم', lost: AR_NO }),
      FORM('املاه خطوة خطوة — «لمين وعن إيه» · «الكلمات المفتاحية» (اكتب الكلمة ودوس Enter) · «' + step3 + '» · «الإرسال والموافقة» · «القنوات» — و«التالي» بين الخطوات، وفي الآخر «حفظ».', { fields: AR_FIELDS })]) });
  const SEARCH = (card, text) => TYPE(text, searchIn(card), { hint: 'اكتب وبعدين دوس Enter — أو «التالي» لو اللي عايزه قدامك' });
  // «ابحث عن المنتج بالـ SKU» · «اختر المبتكر» (Safwat 29 Nov) and the same before every row the member picks
  const PROD = '#pg-products .pr-rec';
  const prodSearch = SEARCH(PROD, 'ابحث عن المنتج: اضغط «بحث» فوق «سجل المنتجات» واكتب الـ SKU بتاعه (أو اسمه) — الجدول بيتفلتر عليه.');
  const makerSearch = SEARCH('main', 'اختار المبتكر: اضغط «بحث» فوق الجدول واكتب اسمه.');
  const memberSearch = SEARCH('main', 'اختار الموظف: اضغط «بحث» فوق الجدول واكتب اسمه.');
  const custSearch = SEARCH('main', 'اختار العميل: اضغط «بحث» فوق الجدول واكتب اسمه أو رقمه.');
  const lotSearch = SEARCH('main', 'اختار القطعة: اضغط «بحث» فوق الجدول واكتب الـ SKU بتاعها (أو اسمها).');
  const catSearch = TYPE('دوّر على القسم: اكتب اسمه في «دوّر على قسم…».', () => one('[data-cat-q]'), { hint: 'اكتب — أو «التالي» لو القسم قدامك' });
  const ordSearch = TYPE('ابحث عن الأوردر: اكتب رقمه في البحث اللي فوق ودوس Enter — الأوردرات بتتفلتر عليه.', () => one('#gq'), { prefer: 'below', hint: 'اكتب الرقم ودوس Enter — أو «التالي» لو الأوردر قدامك' });
  const ordEdit2 = [NAV('orders', 'الأوردرات'), ordSearch, ordMenu, ordItem(/^\s*تعديل\s*$/, 'اختار «تعديل».')];
  const ordSubs2 = ordEdit2.concat([S('افتح تاب «الأوردرات الفرعية».', () => all('button, [role="tab"]').find((el) => /الأوردرات الفرعية/.test(el.textContent || '') && el.closest('#cdlg, .dlg, dialog, .modal')) || null)]);
  const ROW_ACT = 'main button[aria-label="إجراءات الصف"]';
  const inMemberCard = (label) => { const c = one('[data-member-card]'); return (c ? [...c.querySelectorAll('button')].filter(shown).find((b) => has(b, label)) : null) || btn(label)(); };
  // the products' bulk bar (Safwat 29 Nov — «تعديل مجموعة منتجات او حذف مجموعة منتجات او نقل مجموعة منتجات للمسودة … كل اجراءات ال
  // bulk edit»): the rows ticked (or the filtered list as it is), then the bar's action and its popup
  const PROD_CB = PROD + ' tbody button.cb';
  const BULKBAR = '[data-pbulk]';
  const bulkBtn = (label) => () => { const b = one(BULKBAR); return b ? [...b.querySelectorAll('button')].filter(shown).find((x) => txtOf(x) === label) || null : null; };
  const bulkSteps = (pickText) => [NAV('products', 'المنتجات'), TAB('سجل المنتجات'),
    SEARCH(PROD, 'لو عايز منتجات معيّنة: اضغط «بحث» واكتب SKU أو اسم — أو «فلتر» بالمبتكر أو القسم أو البراند.'),
    PICK(pickText || 'علّم المنتجات اللي عايزها من المربع اللي في أول كل صف — أو سيبها لو عايز كل المتفلتر.', PROD_CB, { ready: () => !!one(BULKBAR) })];
  const BULK = (title, label, formText, o) => ({ title, done: (o && o.done) || 'كده خلصت ✓ — التعديل اتبعت للموقع على المنتجات اللي اخترتها.', steps: bulkSteps(o && o.pick).concat([S('اضغط «' + label + '» في الشريط اللي ظهر فوق الجدول.', bulkBtn(label), { prefer: 'below' })],
    (o && o.before) || [], [FORM(formText, o && o.form)]) });
  // the studio (2026-11-14-studio-flows.md): the batch's page, its step from the address (#products-flow-<id>-<n>), its case
  const flowStep = () => { const m = /^#products-flow-.+-(\d)$/.exec(w.location ? w.location.hash : ''); return m ? Number(m[1]) : 0; };
  const flowCase = (k) => !!one('[data-flow-case="' + k + '"]');
  const labelHas = (sel, re) => re.test(txtOf(one(sel)));
  const photosOk = () => !!one('#pg-products [data-fl-gaps="ok"]');
  const imagesUp = () => { const t = txtOf(one('[data-box="images"] .fl-box-h')); const m = /(\d+)\s*صورة\s*·\s*اترفع\s*(\d+)/.exec(t); return !!m && Number(m[1]) > 0 && m[1] === m[2]; };
  const FLOW_NEXT = '.wiz-foot [data-flow-next]';
  const onFlow = () => !!one('[data-flow-case]');
  const notCase = (k) => onFlow() && !flowCase(k); // the batch is open and it is another case
  const dataCase = () => onFlow() && flowCase('photos'); // «صور وعايز شيت» has no 3–6 of the data cases
  const flowNext = (n, text, o) => S(text, () => (flowStep() === n ? one(FLOW_NEXT) : null), Object.assign({ skip: () => flowStep() > n, wait: () => flowStep() > n, waitText: 'بنحفظ الدفعة ونفتح الخطوة الجاية…', prefer: 'above' }, o || {}));
  const STUDIO = [
    S('ارفع الشيت اللي بعته المبتكر — «ارفع الشيت» أو اسحبه على الكارت.', () => one('[data-flow-sheet]'), { skip: () => flowStep() > 1 || notCase('sheet') || labelHas('[data-flow-sheet]', /بدّل/), wait: () => labelHas('[data-flow-sheet]', /بدّل/), waitText: 'بنقرا الشيت…' }),
    S('ارفع سكرين شوتس الواتساب اللي فيها الداتا — الـ AI بيقراها صف صف.', () => one('[data-flow-screens]'), { skip: () => flowStep() > 1 || notCase('whatsapp') || labelHas('[data-flow-screens]', /زوّد/), wait: () => labelHas('[data-flow-screens]', /زوّد/), waitText: 'الـ AI بيقرا السكرين شوتس…' }),
    S('ارفع صور المنتجات — صورة لكل منتج (أو اسحبها على الكارت).', () => one('[data-flow-photos]'), { skip: () => flowStep() > 1 || photosOk(), wait: photosOk, waitText: 'بنرفع الصور…' }),
    flowNext(1, 'اضغط «التالي: المبتكر».'),
    FORM('اختار المبتكر (والبراند وكود البراند في الـ SKU بيتملوا لوحدهم) — وبعدين «التالي».', { box: () => (flowStep() === 2 ? one('[data-wiz-col="flow"]') : null), fields: '#fl-maker, #fl-brand, #fl-code', primary: () => one(FLOW_NEXT), done: () => flowStep() > 2, skip: () => flowStep() > 2 }),
    flowNext(3, 'راجع البيانات — اللي ناقص الـ AI بيملاه لوحده، وتقدر تعدّل أي خانة — وبعدين «التالي: الأسعار».', { skip: () => dataCase() || flowStep() > 3 }),
    flowNext(4, 'راجع الأسعار — من سعر المبتكر ونسبته في قسم كل منتج — وبعدين «التالي: الصور».', { skip: () => dataCase() || flowStep() > 4 }),
    S('ولّد صور المنتجات: «ولّد الناقص بالـ AI» (أو «رفع» في كل خانة).', () => (flowStep() === 5 ? one('[data-flow-genall]') : null), { skip: () => dataCase() || flowStep() > 5 || (flowStep() === 5 && !one('#pg-products .fl-slot.is-empty')), wait: () => !one('#pg-products .fl-slot.is-empty'), waitText: 'بنولّد الصور…' }),
    flowNext(5, 'كل منتج ليه صوره — اضغط «التالي: الرفع».', { skip: () => dataCase() || flowStep() > 5 }),
    S('ارفع الصور على الموقع الأول: «رفع مباشر» في كارت «الصور».', () => (flowStep() === 6 ? one('[data-up="images"]') : null), { skip: () => dataCase() || imagesUp(), wait: imagesUp, waitText: 'بنرفع الصور على الموقع…' }),
    S('وبعدها «رفع مباشر» في كارت «الشيت» — المنتجات بتتعمل مسودة على الموقع بالـ SKU والصور.', () => (flowStep() === 6 ? one('[data-up="sheet"]') : null), { skip: () => dataCase() || !!one('#pg-products .fl-res-row'), wait: () => !!one('#pg-products .fl-res-row'), waitText: 'بنرفع المنتجات على الموقع…' }),
    // «صور وعايز شيت»: الصور ثم الشيت اللي بيروح للمبتكر
    flowNext(3, 'اتأكد إن كل منتج ليه صورته — وبعدين «التالي: الشيت».', { skip: () => notCase('photos') || flowStep() > 3 }),
    S('الشيت جاهز بالصور جواه — «املأ بالـ AI» بيملا الأسامي والألوان، وبعدين نزّله للمبتكر من «تحميل على الجهاز» (أو «مشاركة»).', () => (flowStep() === 4 ? one('[data-flow-download]') : null), { skip: () => notCase('photos') })];
  // the campaign (2026-11-06-phase-9-5-marketing.md): its four steps from the address (#marketing-campaign-<n>)
  const campStep = () => { const m = /^#marketing-campaign-(\d)$/.exec(w.location ? w.location.hash : ''); return m ? Number(m[1]) : 0; };
  const CP_NEXT = '.wiz-foot .cp-next';
  // a finder is a selector or a function of its own (the blog's tab is found by its words)
  const atCamp = (n, sel) => () => (campStep() === n ? (typeof sel === 'function' ? sel() : one(sel)) : null);
  const CAMPAIGN = [
    S('«التفاصيل»: اختار هدف الكامبين.', atCamp(1, '[data-cw-goal] [role="radio"]'), { any: '[data-cw-goal] [role="radio"]', skip: () => campStep() > 1 || !!one('[data-cw-goal] [role="radio"][aria-pressed="true"]') }),
    TYPE('اكتب الفكرة العامة — كل ما تحكي أكتر، الكلام يطلع أقرب لإبتكر (وفيه ✨ يكتبها بالـ AI).', atCamp(1, '#cw-idea'), { skip: () => campStep() > 1, hint: 'اكتب وبعدين اخرج من الخانة — أو «التالي» لو مكتوبة' }),
    TYPE('«الميديا»: اكتب عدد القطع في «العدد» (لكل نوع من التابات: بوست · كاروسيل · فيديو) واختار المقاس.', atCamp(1, '[id^="cw-n-"]'), { skip: () => campStep() > 1 || all('[id^="cw-n-"]').some((i) => Number(i.value) > 0), hint: 'اكتب الرقم — أو «التالي» لو اخترت' }),
    S('اضغط «متابعة للبناء» — القطع بتتعمل والكلام بيتكتب لوحده.', atCamp(1, CP_NEXT), { skip: () => campStep() > 1, wait: () => campStep() > 1, waitText: 'بنجهّز القطع…', hint: 'لو فيه حاجة ناقصة هتظهر تحت خانتها' }),
    S('«البناء»: الكلام بيتكتب لوحده — ولّد صورة كل قطعة (أو «ارفع صورة»)، وبعدين «متابعة للمراجعة».', atCamp(2, CP_NEXT), { skip: () => campStep() > 2, wait: () => campStep() > 2, hint: 'الزرار بيشتغل لما كل قطعة يبقى ليها صورة' }),
    S('«المراجعة»: راجع كل قطعة ووافق عليها — أو علّم على الصورة باللي عايز يتعدّل — وبعدين «متابعة للنشر».', atCamp(3, CP_NEXT), { skip: () => campStep() > 3, wait: () => campStep() > 3, hint: 'الزرار بيشتغل لما كل القطع تتوافق' }),
    PICK('«النشر والتحميل»: علّم البوستات اللي عايز تجدولها (المربع في أول كل صف) واختار المنصة والميعاد.', 'main table tbody button.cb', { ready: () => campStep() === 4 }),
    S('اضغط «تأكيد النشر» — فيسبوك وإنستجرام بيتنشروا في ميعادهم، والباقي بيتنزل كفولدر.', atCamp(4, CP_NEXT))];
  // the WhatsApp campaigns (Safwat 22 Dec — 2026-12-22-campaign-safety.md): the wizard's four steps on the page, who gets it by now
  const wzStep = () => { const e = one('[data-camp-wizard]'); return e ? Number(e.getAttribute('data-camp-wizard')) : -1; };
  const atWz = (n, sel) => () => (wzStep() === n ? one(sel) : null);
  const wzPicked = () => { const e = one('[data-recipients]'); return !!e && Number(e.getAttribute('data-source')) > 0; }; // a source with people in it is chosen
  const wzNext = (n, text) => S(text, atWz(n, '[data-wz-next]'), { skip: () => wzStep() > n, wait: () => wzStep() > n, hint: 'لو فيه حاجة ناقصة هتظهر تحت خانتها' });
  const CAMPS = [NAV('cs', 'خدمة العملاء'), TAB('الحملات')];
  // «تطلع من رقم» (decision 18): the list, then the number in it — passed when one is chosen (the campaigns' own is, by itself) or there is
  // none this member may choose
  const NUM_OPT = '.menu[role="listbox"] .opt:not(.locked)';
  const wzNum = (o) => [S('اضغط «تطلع من رقم».', atWz(0, '#wz-chan'), o), S('اختار الرقم اللي الحملة تطلع منه.', atWz(0, NUM_OPT), Object.assign({ any: NUM_OPT, hint: 'تحت كل رقم شغلانته — والأحسن رقم للحملات بس' }, o))];
  const NEWCAMP = () => one('main [data-camp-new]') || one('[data-m-fab]', 'حملة جديدة');
  // the settings' sections that save as one (a draft): their «حفظ» after the popup
  // (the page marks «تغييرات مش محفوظة» — [data-set-dirty] — until its save lands; nothing changed = nothing to save)
  const setDirty = () => !!one('[data-set-dirty]');
  const setSave = (text) => S(text || 'اضغط «حفظ» فوق — من غيره التغيير مش هيتحفظ.', () => one('[data-set-save]'), { skip: () => !setDirty(), wait: () => !setDirty(), waitText: 'بنحفظ…', prefer: 'below' });
  // «وقت الهدوء»'s own «حفظ»: on once something changed, and while it saves
  const quietDirty = () => { const b = one('#pg-settings [data-nq-save]'); return !!b && (!b.disabled || b.hasAttribute('data-nq-busy')); };
  const waDefDirty = () => { const b = one('#pg-settings [data-nd-save]'); return !!b && (!b.disabled || b.hasAttribute('data-nd-busy')); }; // «رقم التنبيه الافتراضي»'s
  // «الرد الآلي»'s own «حفظ»: on once a tab changed something (its «تغييرات مش محفوظة» shows)
  const arDirty = () => !!one('#pg-settings [data-ars-dirty]:not([hidden])');
  // a page's sub-tab (its second tab list — «الفريق والحضور › سجل الحضور والانصراف»), the map's places and the tours alike
  const subEl = (txt) => { const L = all('main [role="tablist"], #orders [role="tablist"]'); const l = L[1]; return l ? [...l.querySelectorAll('[role="tab"]')].filter(shown).find((el) => has(el, txt)) || null : null; };
  const SUBTAB = (label) => S('افتح «' + label + '».', () => subEl(label), { skip: () => { const t = subEl(label); return !!t && t.getAttribute('aria-selected') === 'true'; }, prefer: 'below' });
  // ---- what came after the first tours (2026-12-06-teacher-everything.md phase 2b — Safwat 6 Dec: «المعلم الذكي يتعلم كل التغييرات اللي
  // حصلت في السيستم»): the orders' quick filters and archive, a maker's follow-up status, the subscriptions' ⋮, a member's day by day,
  // the salaries' «تعديل الأرقام», a WhatsApp number, the bell's «تعليم الكل كمقروء», a custom report
  // a menu's item the member may press (a locked one — «تعديل الأرقام» on a salary sent — is not it)
  const itemOn = (txt) => () => all(MENU).find((el) => has(el, txt) && el.getAttribute('aria-disabled') !== 'true' && !el.disabled) || null;
  // the orders page's own popups live in its shadow root (one / all look there too): the filter (#fbpop), a quick filter's (#cdlg.qfd)
  const fbShown = () => !!one('#fbpop') || !!one('[data-qf-dialog]');
  const ORD_FB = S('اضغط «فلتر» فوق الأوردرات.', () => one('#fbtn'), { skip: fbShown, prefer: 'below' });
  const ORD_CUR = S('افتح تاب «الأوردرات الحالية».', () => one('[data-otab="cur"]'), { skip: () => !!one('[data-otab="cur"][aria-selected="true"]'), prefer: 'below' });
  const ORD_ARCH = S('افتح تاب «الأرشيف».', () => one('[data-otab="arch"]'), { skip: () => !!one('[data-otab="arch"][aria-selected="true"]'), prefer: 'below' });
  const ORD_BOX = 'button.ocb[data-osel]'; // a card's own tick (its shadow root — IBTour's pick looks there)
  const ARCH_OK = ['مكتمل', 'ملغي', 'استرجاع', 'فشل']; // the statuses the archive takes (the orders page's ARCH_OK)
  // the subscriptions (الحسابات › «الاشتراكات»): a row's ⋮ — o.pick(row) first (a stopped one to bring back), else the first
  const SUB_ROW = 'main button[data-sub-menu]';
  const SUBS = [NAV('accounts', 'الحسابات'), TAB('الاشتراكات')];
  const subMenu = (text, pick) => S(text || 'اضغط «⋮» على الاشتراك.', () => { const L = all(SUB_ROW); return (pick && L.find((b) => pick(rowOf(b)))) || L[0] || null; },
    { any: SUB_ROW, hint: 'أي اشتراك', lost: 'مفيش اشتراكات هنا لسه — ضيف واحد من «+ إضافة اشتراك».' });
  const subStopped = (row) => !!(row.querySelector && row.querySelector('[data-sub-state="paused"], [data-sub-state="hold"]'));
  // «+ رقم واتساب»'s own popup (its «ربط دلوقتي» after it is the next thing, not this tour's)
  const waAddBox = () => { const m = top(); return m && /إضافة رقم واتساب/.test(txtOf(m.querySelector('.modal-h h2'))) ? m : null; };

  const TOURS = {
    // «البائع الذكي» (seller-words-0326-review §4-1/4-2 — 28 Dec): three tours, because the words live in one tab, an occasion opens its
    // own popup and an offer is a row in the offers' list. What is a thing to read is LOOK; only the buttons are pressed.
    'seller.words': { title: 'إزاي أعدّل كلام البائع', done: 'كده خلصت — كل كلمة البائع بيقولها في مكان واحد، والإنجليزي بيتترجم لوحده وقت الحفظ.', steps: [
      NAV('seller', 'البائع الذكي'), TAB('الكلام'),
      LOOK('شريط الأنواع الخمسة فوق: ترحيب · مناسبات · عروض · كل منتج · حالات العميل — كل نوع برقمه وعدد رسايله، والضغطة بتوديك لكارته.', () => one('[data-sel-types]')),
      LOOK('ترحيب: رسالة واحدة في الزيارة، بالترتيب — الأولى، وبعدها التانية في الزيارة اللي بعدها، ولما يخلصوا «زائر راجع». وعشان تعدّل رسالة أو تقفلها أو تحذفها دوس ⋮ جنبها.', () => one('[data-sel-words-card="greetings"]')),
      LOOK('المناسبات: أيام بكلام مخصوص — كل سنة في نفس اليوم أو السنة دي بس.', () => one('[data-sel-words-card="occasions"]')),
      LOOK('عروض: كل عرض بتاريخه، والبائع بيقول اللي النهارده في يومه.', () => one('[data-sel-words-card="offers"]')),
      LOOK('كل منتج: كلامه بيتكتب مع المنتج نفسه — الزرار هنا بيوديك على تاب «كلام المنتجات».', () => one('[data-sel-words-card="products"]')),
      LOOK('حالات العميل: كل حالة بكلامها العربي، وتحتها الإنجليزي اللي هيتقال — ولكل واحدة مفتاح و⋮.', () => one('[data-sel-words-card="states"]')),
      S('دوس «أضف رسالة» في كارت الترحيب — بيفتح بوب أب بالترتيب والكلام.', () => one('[data-sel-greet-add]'), { only: 'button' }),
      // the popup of a new message is empty: the member writes it (the occasion's popup is the same)
      FORM('اكتب الكلام، وحط [الاسم] من الزرار لو عايز اسم العميل يبان مكانه — والإنجليزي بيتترجم لوحده وقت الحفظ.'),
      S('اضغط «حفظ» تحت التاب.', () => one('[data-sel-save-btn]'), { only: 'button' })] },
    'seller.occasion': { title: 'إزاي أضيف مناسبة', done: 'المناسبة اتحفظت مع الكلام — وبتتقال في يومها لوحدها.', steps: [
      NAV('seller', 'البائع الذكي'), TAB('الكلام'),
      S('اضغط «مناسبة جديدة» في كارت المناسبات.', () => one('[data-sel-occ-add]'), { only: 'button' }),
      // a new occasion's popup is empty: field by field (`only: 'button'` is for a popup that opens filled — S1-v3 review)
      FORM('الاسم للفريق بس · «بتتكرر» كل سنة أو السنة دي بس · يوم المناسبة بيملّي البداية والنهاية ±3 أيام لوحده · والكلام بالعربي.'),
      LOOK('المناسبة اللي ليها يوم موجود بالفعل بتتقفل بسببها — عدّلها من ⋮ بدل ما تتضاف تاني.', () => one('[data-sel-words-card="occasions"]')),
      // the form edits the tab's draft (S1-v3 review): the occasion is written with the words' «حفظ», its English translated then
      S('اضغط «حفظ» تحت التاب — المناسبة بتتحفظ مع الكلام، والإنجليزي بيتترجم ساعتها.', () => one('[data-sel-save-btn]'), { only: 'button' })] },
    'seller.offer': { title: 'إزاي أضيف عرض', done: 'العرض بقى بتاريخه — بيبدأ وينتهي لوحده، ومابيتقالش بعد آخر يوم.', steps: [
      NAV('seller', 'البائع الذكي'), TAB('الكلام'),
      S('اضغط «أضف رسالة» في كارت العروض.', () => one('[data-sel-offer-add]'), { only: 'button' }),
      FORM('اكتب العرض، وحطّ «من يوم» و«لحد يوم» لو عايزه يبدأ وينتهي لوحده — وفي آخر يوم بيسمع الزائر «آخر يوم:».'),
      S('اضغط «حفظ» تحت التاب.', () => one('[data-sel-save-btn]'), { only: 'button' })] },
    // المنتجات
    'add.product': { done: 'كده خلصت — المنتجات اترفعت على الموقع مسودة: راجعها في «سجل المنتجات» وانشرها لما تكون جاهزة.', steps: [NAV('products', 'المنتجات'), S('اضغط «+ دفعة منتجات جديدة».', btn('دفعة منتجات جديدة'), { prefer: 'below' }),
      FORM('اختار حالة البيانات اللي معاك (شيت جاهز · داتا على الواتساب · صور وعايز شيت) ونوع المنتجات (Simple · Variable)، واضغط «ابدأ».', { only: 'button', primary: () => inTop('[data-flow-start]') })].concat(STUDIO) },
    // B2 (28 Dec): the bundle — pieces that already live on the site, sold together at one offer price; the walk is its own five steps
    'add.bundle': { title: 'إزاي أضيف طقم (عرض مجمّع)', done: 'كده خلصت ✓ — الطقم اتحفظ مسودة، وبيبان في «العروض المجمعة»؛ النشر على الموقع لسه مقفول لحد ما يتجرّب هناك.', steps: [
      // B5 (29 Dec): the bundle starts from its own page in the menu, not from «دفعة منتجات جديدة» — one press and step 1 is open
      NAV('bundles', 'العروض المجمعة'), S('اضغط «عرض مجمّع جديد» — هتفتح شاشة الطقم بخمس خطوات على طول.', btn('عرض مجمّع جديد'), { prefer: 'below' }),
      // the pieces are picked, not typed (teacher.md: a row picked = a search step before it): the search, «ضيف» on a result, then «التالي»
      TYPE('«القطع»: دوّر على المنتج بالاسم أو الـ SKU في الخانة دي.', () => one('[data-bundle-q]'), { skip: () => flowStep() > 1, hint: 'اكتب — النتايج بتظهر تحت الخانة' }),
      S('اضغط «ضيف» جنب المنتج — ودوّر تاني و«ضيف» للقطعة التانية: الطقم قطعتين على الأقل، وكمية كل قطعة بتتعدّل في الجدول.', () => one('[data-bundle-found] li button'),
        { skip: () => flowStep() > 1, lost: 'مفيش منتج ظهر لسه — اكتب اسم المنتج أو الـ SKU في خانة البحث.' }),
      S('لما الطقم يبقى فيه قطعتين اضغط «التالي: البيانات».', () => one('[data-bundle-next-pieces]'), { skip: () => flowStep() > 1, lost: 'الطقم محتاج قطعتين على الأقل — ضيف التانية الأول.' }),
      FORM('«البيانات»: اسم الطقم ووصفه بالقسمين، والقسم.', { box: () => (flowStep() === 2 ? one('[data-bundle-card]') : null), fields: '#bndlCat', done: () => flowStep() > 2, skip: () => flowStep() > 2 }),
      FORM('«السعر»: الخصم بيحطه الأدمن بالنسبة — بيطلع من نصيب ابتكر بس وسعر المبتكر ما بيتغيّرش، والسقف بيتحسب من القطع نفسها. مش أدمن؟ دوس «التالي: الصور» وكمّل.', { box: () => (flowStep() === 3 ? one('[data-bundle-card]') : null), fields: '[data-bundle-pct]', done: () => flowStep() > 3, skip: () => flowStep() > 3 }),
      // B2b: the picture is one, and it can be made by the AI from the set's own pieces («ولّد من صور القطع») or uploaded by hand
      FORM('«الصور»: صورة واحدة للطقم — ارفعها، أو اضغط «ولّد من صور القطع» واختار القطع اللي تظهر في الصورة (4 بحد أقصى) وولّدها.', { box: () => (flowStep() === 4 ? one('[data-bundle-card]') : null), done: () => flowStep() > 4, skip: () => flowStep() > 4 }),
      FORM('«الحفظ»: راجع «ملخص الطقم» واضغط «حفظ كمسودة» — «انشر على الموقع» لسه مقفول.', { box: () => (flowStep() === 5 ? one('[data-bundle-card]') : null), primary: () => one('[data-bundle-save]'), done: () => flowStep() > 5 })] },
    'edit.product': { done: 'اتحفظ على الموقع ✓', steps: [NAV('products', 'المنتجات'), TAB('سجل المنتجات'), prodSearch, rowMenu('اضغط «⋮» على المنتج اللي ظهر.'), S('اختار «تعديل».', item('تعديل')),
      S('صفحة المنتج اتفتحت — عدّل اللي محتاجه في التابات (البيانات · الأوصاف · الأسعار · الصور · SEO)، وبعدين اضغط «احفظ على الموقع».', () => one('[data-psave]'),
        { wait: () => !one('#pg-products .unsaved') && !/بنحفظ/.test(txtOf(one('[data-psave]'))), waitText: 'بنحفظ على الموقع…', hint: 'عدّل الأول وبعدين الحفظ — أنا مش هضغط حاجة بدالك' })] },
    'delete.product': { done: 'المنتج اتنقل لمهملات الموقع — وتقدر ترجّعه من «المهملات» خلال 30 يوم.', steps: [NAV('products', 'المنتجات'), TAB('سجل المنتجات'), prodSearch, rowMenu('اضغط «⋮» على المنتج اللي ظهر.'), S('اختار «مسح».', item('مسح')),
      FORM('أكّد «انقل للمهملات» — المنتج بيروح مهملات الموقع (مش مسح نهائي).')] },
    'bulk.edit': { title: 'إزاي أعدّل مجموعة منتجات مرة واحدة', done: 'كده خلصت ✓ — التعديل اتبعت للموقع على المنتجات اللي اخترتها.', steps: bulkSteps().concat([S('اختار التعديل من الشريط اللي فوق الجدول: السعر · المخزون · البراند · المبتكر · القسم · مسودة · في انتظار المراجعة · نشر · مسح.', () => one(BULKBAR + ' button'), { any: BULKBAR + ' button', prefer: 'below' }),
      FORM('املا البوب أب — هقولك كل خانة — واضغط زراره.')]) },
    'bulk.price': BULK('إزاي أعدّل سعر مجموعة منتجات', 'تعديل السعر', 'اختار التعديل (سعر المبتكر · نسبة إبتكر · الخصم الوهمي) وزيادة ولا نقص وبكام — والمعاينة بتوريك الأسعار الجديدة — واضغط زرار الحفظ.', { pick: 'علّم منتجات مبتكر واحد (تعديل السعر بالجملة لمبتكر واحد في المرة) — أو «فلتر» بالمبتكر وسيبها.' }),
    'bulk.stock': BULK('إزاي أعدّل مخزون مجموعة منتجات', 'تعديل المخزون', 'اختار «فين المخزون؟» — «عندنا في المخزن» (أمانة أو ملك ابتكر) أو «عند المبتكر» واكتب العدد لكل منتج، أو «على الموقع بإيدك» — وقول «يسمع على الموقع؟» و«لما يخلص» واضغط الزرار.'),
    'bulk.brand': BULK('إزاي أنقل مجموعة منتجات لبراند تاني', 'نقل لبراند تاني', 'اختار البراند الجديد واضغط «انقل المنتجات» — بيتحفظ على الموقع في المكانين.'),
    'bulk.maker': BULK('إزاي أنقل مجموعة منتجات لمبتكر تاني', 'نقل لمبتكر تاني', 'اختار المبتكر الجديد واضغط «انقل المنتجات» — المنتجات وترجمتها بتتنقل لمتجره على Dokan.'),
    'bulk.category': BULK('إزاي أغيّر قسم مجموعة منتجات', 'تغيير القسم', 'اختار «ضيفها جنب الأقسام الحالية» أو «بدّل» أو «شيلها»، واضغط «غيّر القسم».', {
      before: [S('اضغط «اختار الأقسام من الشجرة».', () => inTop('[data-cc-pick]'), { skip: () => !!inTop('[data-cc-chosen] .chip') }),
        PICK('علّم الأقسام اللي عايزها في الشجرة — اكتب الاسم في البحث، والفرعي بيعلّم اللي فوقه.', '.scrim .modal [data-cat-pick]', { skip: () => !!inTop('[data-cc-chosen] .chip') }),
        S('اضغط «تمام».', () => inTop('button', 'تمام'), { skip: () => !!inTop('[data-cc-chosen] .chip') })] }),
    'bulk.draft': BULK('إزاي أنقل مجموعة منتجات للمسودة', 'تحويل لمسودة', 'أكّد «حوّل لمسودة» — المنتجات بتختفي من الموقع لحد ما تنشرها تاني.'),
    'bulk.pending': BULK('إزاي أحوّل مجموعة منتجات لـ «في انتظار المراجعة»', 'تحويل لفي انتظار المراجعة', 'أكّد «حوّل لفي انتظار المراجعة» — المنشور منهم بيختفي من الموقع لحد ما يتراجع ويتنشر.'),
    'bulk.publish': BULK('إزاي أنشر مجموعة منتجات', 'نشر', 'أكّد «انشر» — المنتجات بتظهر للعملاء على الموقع.'),
    'bulk.delete': BULK('إزاي أمسح مجموعة منتجات', 'مسح', 'أكّد «انقل للمهملات» — المنتجات بتروح مهملات الموقع وتقدر ترجّعها خلال 30 يوم.'),
    // «منتجات بالكلام» (Safwat 26 Dec · his four decisions 27 Dec): the same work asked in the chat instead of the bulk bar — the words,
    // the plan card, the count over five asking for a confirmation, and the two ways (the assistant in the member's place, or the system's
    // own popup). The manual way is the bulk bar's own tours above — the teacher links to them, he does not repeat them.
    'ai.products.move': { title: 'إزاي تنقل منتجات بالكلام للمساعد', done: 'كده خلصت ✓ — العدد اللي في النتيجة هو اللي اتنقل، وكل حاجة مسجّلة في «سجل الحركة».',
      steps: [NAV('products', 'المنتجات'), NAV('ai', 'الذكاء الاصطناعي'), Object.assign(TAB('التشغيل الذكي'), { lost: 'المساعد ده مش ظاهر ليك — مين يشتغل معاه بيحدده الأدمن من إعدادات المساعد.' }),
        S('اكتب طلبك في خانة الشات زي ما إنت بتتكلم: «انقل منتجات قسم السجاد لقسم المفروشات».', () => one('#mk-ask'), { type: true, prefer: 'below', lost: 'خانة الكتابة مش قدامي — افتح تاب «التشغيل الذكي» الأول وأنا هستنى.' }),
        S('دوس «ابعت» — المساعد بيستلم الطلب من الكلام ده.', () => one('[data-mk-ask]'), { prefer: 'below', lost: 'زرار «ابعت» مش قدامي — جنب خانة الكتابة، وشكله سهم.' }),
        S('المساعد بيرد بكارت الخطة: العدد والأمثلة. بص على العدد الأول — لازم يطابق اللي إنت شايفه في الصفحة.', () => one('[data-mk-plan]'), { prefer: 'below', lost: 'الكارت لسه مجاش — لو المساعد سألك سؤال، رد عليه، والكارت هيظهر.' }),
        S('دوس «راجع الخطة».', () => one('[data-mk-plan-open]'), { prefer: 'below' }),
        S('لو القسم له فروع، المساعد بيسألك: القسم لوحده ولا الفروع معاه؟ اختار، ولو «فروع معيّنة» علّم اللي عايزه.', () => inTop('[data-plan-sub]'), { skip: () => !inTop('[data-plan-sub]') }),
        S('لو الطقم أكتر من ٥ منتجات، الزرار بيقول «أكد ونفّذ» — دوسة أولى بتسألك تاني، والتانية بتنفّذ. اتأكد من العدد قبل التانية.', () => inTop('[data-plan-confirm="yes"]'), { skip: () => !inTop('[data-plan-confirm="yes"]') }),
        S('اختار الطريق: «أنا أعملها» المساعد ينفّذها بصلاحياتك، ولا «اعملها في السيستم» يفتحلك بوب أب الصفحة وإنت اللي تدوس.', () => inTop('[data-plan-system]'), { prefer: 'below' }),
        S('في السيستم: الصفحة هتفتح والمنتجات متعلّمة — دوس «تغيير القسم» في الشريط اللي فوق الجدول.', () => one(BULKBAR + ' [data-bulk="category"]'), { prefer: 'below', skip: () => !one(BULKBAR) }),
        S('أنا أعملها: المساعد بينفّذ وبيقول النتيجة — العدد اللي اتنقل، والفاشلين لو فيه.', () => inTop('[data-plan-result]'), { skip: () => !inTop('[data-plan-result]'), lost: 'النتيجة لسه مجتش — استنى ثانية، ولو الشات اتقفل افتحه، الرد محفوظ في المحادثة.' })] },
    'ai.products.draft': { title: 'إزاي تشيل منتجات من الموقع بالكلام', done: 'كده خلصت ✓ — المنتجات بقت مسودة واختفت من الموقع. لو عايز تحذف فعلاً، إنت اللي بتعملها من «المهملات».',
      steps: [NAV('products', 'المنتجات'), NAV('ai', 'الذكاء الاصطناعي'), Object.assign(TAB('التشغيل الذكي'), { lost: 'المساعد ده مش ظاهر ليك — مين يشتغل معاه بيحدده الأدمن من إعدادات المساعد.' }),
        S('قول للمساعد: «شيل منتجات قسم السجاد من الموقع» — «شيل» هنا معناها مسودة، مش حذف.', () => one('#mk-ask'), { type: true, prefer: 'below' }),
        S('دوس «ابعت».', () => one('[data-mk-ask]'), { prefer: 'below', lost: 'زرار «ابعت» جنب خانة الكتابة — شكله سهم.' }),
        S('المساعد مابيمسحش: بيقولك إن الحذف بيعمله حد من الفريق بإيده من «المهملات»، وبيعرض عليك المسودة. اقبل البديل.', () => one('[data-mk-plan]'), { prefer: 'below', lost: 'الكارت لسه مجاش — لو المساعد سألك سؤال، رد عليه الأول.' }),
        S('دوس «راجع الخطة» وراجع العدد — أكتر من ٥ بيطلب تأكيد صريح بدوسة تانية.', () => one('[data-mk-plan-open]'), { prefer: 'below' }),
        S('اختار الطريق: «أنا أعملها» ولا «اعملها في السيستم».', () => inTop('[data-plan-system]'), { prefer: 'below' }),
        S('لو عايز تحذف فعلاً: تاب «المهملات» في صفحة المنتجات، علّم، ودوس «انقل للمهملات». المساعد مابيدوسش هنا.', () => one(BULKBAR + ' [data-bulk="trash"]'), { skip: () => !one(BULKBAR), lost: 'زرار الحذف مش ظاهر — يبقى مش معاك صلاحية «حذف منتجات». اطلبها من الأدمن.' })] },
    'ai.products.add': { title: 'إزاي تضيف منتجات بالكلام للمساعد', done: 'كده خلصت ✓ — المنتجات بتتضاف مسودة، وتكمّل صورها ووصفها من صفحتها وبعدين تنشرها.',
      steps: [NAV('products', 'المنتجات'), NAV('ai', 'الذكاء الاصطناعي'), Object.assign(TAB('التشغيل الذكي'), { lost: 'المساعد ده مش ظاهر ليك — مين يشتغل معاه بيحدده الأدمن من إعدادات المساعد.' }),
        S('اكتب: «حط منتجات من الشيت ده» أو «ضيف منتج جديد لمبتكر …» — المساعد بيفهم الحالة والمبتكر من كلامك.', () => one('#mk-ask'), { type: true, prefer: 'below' }),
        S('دوس «ابعت» — الرد بيوصلك في الشات.', () => one('[data-mk-ask]'), { prefer: 'below', lost: 'زرار «ابعت» جنب خانة الكتابة — شكله سهم.' }),
        S('الكارت بيقول إيه اللي فهمه: الحالة (شيت / واتساب / صور) والمبتكر والقسم.', () => one('[data-mk-plan]'), { prefer: 'below' }),
        S('دوس «راجع الخطة» — الخطة بتفتح في بوب أب خطوة خطوة.', () => one('[data-mk-plan-open]'), { prefer: 'below' }),
        // الملفات (الشيت والصور) هي حاجة العضو نفسه: المشوار بيقف عند الزرار اللي بعدها
        S('لو الحالة «شيت جاهز»، ابعته في الشات الأول — وبعدين «أنا أعملها» بيفتح استوديو المنتجات بالحالة اللي قالها، وتكمّل الملفات والمعاينة من هناك. المنتجات بتتضاف مسودة.', () => inTop('[data-plan-run]'), { end: true, prefer: 'below', lost: 'زرار التنفيذ مش قدامي — الخطة لازم تكون مفتوحة الأول («راجع الخطة»).' })] },
    // المبتكرين
    'add.maker': { done: 'المبتكر اتضاف — ومتجره على الموقع وبراند باسمه اتعملوا معاه.', steps: [NAV('vendors', 'المبتكرين'), S('اضغط «+ إضافة مبتكر».', btn('إضافة مبتكر'), { prefer: 'below' }),
      FORM('املا بيانات المبتكر مرحلة مرحلة — هقولك كل خانة، و«التالي» بين المراحل الأربعة — وفي الآخر «إضافة المبتكر».')] },
    'edit.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow, S('ملفه اتفتح — اضغط «تعديل» جنب القسم اللي عايزه.', () => inDrawer('button', 'تعديل'), { any: '.drawer button' }),
      FORM('عدّل الخانات واضغط «حفظ» — اللي ليه نسخة على الموقع بيتبعت لمتجره لوحده.', { only: 'button' })] },
    'delete.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow, S('اضغط «⋮» فوق في ملفه.', () => inDrawer('button[aria-label="المزيد"]')), S('اختار «حذف المبتكر».', item('حذف المبتكر')),
      FORM('اكتب السبب واضغط زرار الحذف — ولو ليه أوردرات أو حسابات بيتأرشف بدل ما يتمسح.')] },
    'settle.maker': { steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), makerSearch, rowMenu('اضغط «⋮» على المبتكر.', (row) => !pendingReq(row)),
      S('اختار «تسوية دلوقتي (تقفيل الحساب)».', item('تسوية دلوقتي'), { lost: 'مش ظاهرة؟ المبتكر اللي عنده طلب سحب مستني الموافقة مالوش «تسوية» — وافق على طلبه أو ارفضه الأول، ولازم يبقى ليه متجر على الموقع.' }),
      FORM('راجع التقفيل واضغط «اعمل طلب سحب على Dokan» — وبعدها اكتب المبلغ وأكّد.')] },
    'approve.withdraw': { title: 'إزاي أوافق على طلب سحب', done: 'اتوافق على الطلب على Dokan ✓', steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), makerSearch, rowMenu('اضغط «⋮» على المبتكر اللي عنده طلب سحب.', pendingReq),
      S('اختار «طلب السحب».', item('طلب السحب (')), S('راجع وبعدين اضغط «موافقة على طلب السحب».', () => one('[data-vb-ask]')), FORM('اختار الحساب اللي اتحوّل منه واضغط زرار الموافقة — بيتكتب على Dokan.')] },
    'reject.withdraw': { title: 'إزاي أرفض طلب سحب', done: 'اترفض الطلب على Dokan — والمبلغ رجع لرصيده.', steps: [NAV('vendors', 'المبتكرين'), TAB('حسابات المبتكرين'), makerSearch, rowMenu('اضغط «⋮» على المبتكر اللي عنده طلب سحب.', pendingReq),
      S('اختار «رفض طلب السحب».', item('رفض طلب السحب')), FORM('اكتب السبب واضغط زرار الرفض — المبلغ بيرجع لرصيده على Dokan.')] },
    // الأرقام المالية
    'add.money': { steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «+ إضافة مصروفات».', btn('إضافة مصروفات'), { prefer: 'below' }),
      S('اختار «سحب» أو «إيداع».', item('سحب'), { any: MENU }), FORM('املا الحساب والمبلغ والتاريخ والنوع والمستفيد — هقولك كل خانة — واضغط «حفظ».')] },
    'edit.money': { steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «⋮» على الحركة اللي عايز تعدّلها.', () => one(ROW_ACT), { any: ROW_ACT }),
      S('اختار «تعديل».', item('تعديل')), FORM('نفس البوب أب متملّي — عدّل اللي محتاجه واضغط «حفظ».', { only: 'button' })] },
    'delete.money': { done: 'اتلغت الحركة — وبتفضل في السجل ملغية. لو غلطت، اضغط «تراجع» في الرسالة اللي ظهرت فوق.',
      steps: [NAV('accounts', 'الحسابات'), TAB('المصروفات'), S('اضغط «⋮» على الحركة.', () => one(ROW_ACT), { any: ROW_ACT }),
        S('اختار «حذف» — الحركة بتتلغي على طول من غير تأكيد (ولو غلطت فيه «تراجع»).', item('حذف'), { hint: 'الضغطة دي بتاعتك — أنا مش هضغط حاجة بدالك' })] },
    // الأقسام
    'add.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), S('اضغط «قسم رئيسي جديد» — أو «⋮» على قسم › «إضافة قسم فرعي».', btn('قسم رئيسي جديد')),
      FORM('اكتب الاسم بلغة والتانية بتتكتب لوحدها (وتقدر تعدّلها)، والـ Slug بيتكتب لوحده، والصورة لو عايز — من جهازك أو «ولّد بالذكاء الاصطناعي» — واضغط «اعمل القسم».')] },
    'edit.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), catSearch, S('اضغط «⋮» على القسم.', () => one('main button[aria-label^="إجراءات القسم"]'), { any: 'main button[aria-label^="إجراءات القسم"]' }),
      S('اختار «تعديل».', item('تعديل')), FORM('عدّل الاسمين والـ Slug والصورة واضغط زرار الحفظ — والترتيب بالسحب من الست نقط.', { only: 'button' })] },
    'delete.category': { steps: [NAV('products', 'المنتجات'), TAB('الأقسام'), catSearch, S('اضغط «⋮» على القسم.', () => one('main button[aria-label^="إجراءات القسم"]'), { any: 'main button[aria-label^="إجراءات القسم"]' }),
      S('اختار «حذف».', item('حذف')), FORM('أكّد الحذف — القسم اللي فيه منتجات أو أقسام فرعية مابيتمسحش.')] },
    // الفريق
    'add.member': { done: 'العضو اتضاف — وبيوصله إيميل يعمل منه الباسورد.', steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), S('اضغط «+ إضافة عضو».', btn('إضافة عضو'), { prefer: 'below' }),
      FORM('املا بيانات العضو والوظيفة والدور — هقولك كل خانة — واضغط «إضافة وعمل الحساب».')] },
    'edit.member': { steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), memberSearch, rowMenu('اضغط «⋮» على صف الموظف.', notMe), S('اختار «فتح الملف».', item('فتح الملف')), TAB('بيانات العضو'),
      S('اضغط «تعديل البيانات» في كارت «البيانات الشخصية» (أو «تعديل» في «الوظيفة» للمسمى والدور).', () => one('[data-member-info]') || inMemberCard('تعديل البيانات'), { hint: 'للأدمن أو المدير المباشر' }),
      FORM('عدّل اللي محتاجه واضغط «حفظ».', { only: 'button' })] },
    'delete.member': { steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), memberSearch, rowMenu('اضغط «⋮» على صف الموظف.', notMe), S('اختار «حذف العضو نهائي».', item('حذف العضو')),
      FORM('أكّد الحذف — لو ليه سجلات مش هيتمسح، اوقفه من «الإعدادات › الفريق» بدل كده.')] },
    // الأوردرات
    'add.order': { steps: [NAV('cs', 'خدمة العملاء'), TAB('الرسايل'),
      S('افتح محادثة العميل من القايمة.', () => one('main .cs-list .cv'), { any: 'main .cs-list .cv', skip: () => !!btn('إنشاء أوردر')() || !!one('main .cs-inbox.show-chat') || !!one('main [data-panel-toggle][aria-pressed="false"]') }),
      // the file: closed by default on a phone or a tablet (a sheet over the chat — 2026-11-29-cs-panel-sheet.md), or hidden by the member on a desktop
      S('افتح ملف العميل — اضغط «إظهار ملف العميل» فوق المحادثة.', () => one('main [data-panel-toggle][aria-pressed="false"]'), { skip: () => !one('main [data-panel-toggle][aria-pressed="false"]'), hint: 'على الموبايل والتابلت بيفتح فوق المحادثة، و«إغلاق» فوقه بيقفله.' }),
      S('اضغط «إنشاء أوردر» في «إجراءات سريعة» في ملف العميل.', btn('إنشاء أوردر')),
      FORM('اختار المنتجات والكميات وبيانات الشحن — هقولك كل خانة — واضغط «اعمل الأوردر»: بيتعمل على الموقع مستني الدفع.')] },
    'edit.order': { steps: ordEdit2.concat([FORM('«تعديل الأوردر» اتفتح — عدّل في «بيانات الأوردر» أو «الأوردرات الفرعية» واضغط «حفظ التعديلات».', { only: 'button' })]) },
    'delete.order': { steps: [NAV('orders', 'الأوردرات'), ordSearch, ordMenu, ordItem(/^\s*مسح\s*$/, 'اختار «مسح».'), FORM('اختار السبب واضغط زرار المسح — الأوردر بيتلغي الأول ويروح مهملات الموقع.')] },
    'add.sub': { steps: ordSubs2.concat([S('اضغط «+ إضافة منتج» في الأوردر الفرعي.', () => all('button').find((el) => /إضافة منتج/.test(el.textContent || '')) || null), FORM('اختار المنتج والكمية والسعر واضغط زرار الإضافة.')]) },
    'edit.sub': { steps: ordSubs2.concat([S('اضغط «تعديل الحالة على الموقع».', () => all('button').find((el) => /تعديل الحالة على الموقع/.test(el.textContent || '')) || null), FORM('اختار الحالة الجديدة واضغط زرار التأكيد.')]) },
    'delete.sub': { steps: ordSubs2.concat([S('اضغط «مسح المنتج» على المنتج.', () => all('button').find((el) => /مسح المنتج/.test(el.textContent || '')) || null), FORM('اختار السبب واضغط زرار المسح — المنتج بيتشال من الأوردر الفرعي على الموقع.')]) },
    // التصميمات
    'add.design': { done: 'الكامبين اتجدولت ✓ — تابعها من «سجل النشر» و«الخطة الإعلانية».', steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «ابدأ كامبين».', btn('ابدأ كامبين'))].concat(CAMPAIGN) },
    // «الخطط والأفكار» (AM-001 — 2026-12-29-marketing-assistants.md)
    'plans.new': { done: 'الخطة اتحفظت ✓ — هتلاقيها في «الخطط والأفكار»، ومنها «اعتمد» و«افتح كامبين من الخطة».', steps: [NAV('marketing', 'التسويق'), TAB('الخطة الإعلانية'),
      S('اختار «الخطط والأفكار».', () => tabEl('الخطط والأفكار'), { skip: () => tabOn('الخطط والأفكار'), prefer: 'below' }),
      S('اضغط «خطة جديدة».', btn('خطة جديدة')), FORM('املا الاسم والنوع والفكرة، والباقي لو معاك، واضغط «احفظ».')] },
    // البلوج (Safwat 26–27 Dec — docs/superpowers/plans/2026-12-27-blog.md): the article in two versions published as one WPML pair, and
    // the categories added / renamed / deleted from the same screen
    'blog.write': { title: 'إزاي أكتب مقال بلوج وأنشره', done: 'المقال اتنشر على الموقع بالنسختين ✓ — «حدّث النسختين» بيعدّلهم في أي وقت.', steps: [
      NAV('marketing', 'التسويق'), TAB('إنشاء'),
      S('اضغط «ابدأ كامبين».', btn('ابدأ كامبين')),
      S('«التفاصيل»: اختار هدف الكامبين.', atCamp(1, '[data-cw-goal] [role="radio"]'), { any: '[data-cw-goal] [role="radio"]', skip: () => campStep() > 1 }),
      TYPE('اكتب الفكرة العامة — دي اللي هيتكتب منها المقال.', atCamp(1, '#cw-idea'), { skip: () => campStep() > 1 }),
      S('في «الميديا» اختار تاب «بلوج».', atCamp(1, () => all('[role="tab"]').find((el) => /^بلوج/.test((el.textContent || '').trim()))), { hint: 'التابات: فيديو · بوستات · كاروسيل · بلوج', lost: 'مش لاقي تاب «بلوج» — يمكن الكامبين قديمة ومفتوحة على نوع تاني: ارجع لـ «التسويق» › «إنشاء» وابدأ كامبين جديدة.' }),
      TYPE('اكتب عدد المقالات، واختار القسم.', atCamp(1, '#cw-n-blog'), { hint: '٣ مقالات بالكتير في الكامبين — ولو القسم اللي عايزه مش في القايمة، «إدارة الأقسام» جنبه' }),
      S('اضغط «متابعة للبناء» — الـ AI بيكتب مسودة النسختين.', atCamp(1, CP_NEXT), { skip: () => campStep() > 1, wait: () => campStep() > 1, waitText: 'بيكتب المسودة…' }),
      FORM('«البناء»: اكتب العربي، وبعدها تاب «إنجليزي» — العنوان والوصف والكلمة المفتاحية والنص، وصورة الغلاف ووصفها، وبعدين «متابعة للمراجعة».', { box: () => (campStep() === 2 ? one('[data-blog-card]') : null), fields: '[data-blog-card] input, [data-blog-card] textarea', primary: () => one(CP_NEXT), done: () => campStep() > 2, skip: () => campStep() > 2, hint: 'النسختين لازم يبقوا مكتوبين قبل «متابعة»' }),
      S('«المراجعة»: بصّ على مراجعة SEO لكل نسخة — اللي عليه أحمر لازم يتظبط قبل النشر.', atCamp(3, '[data-blog-seo]'), { skip: () => campStep() > 3, hint: '«طبّق» جنب أي اقتراح بيحطه في مكانه' }),
      S('اضغط «متابعة للنشر».', atCamp(3, CP_NEXT), { skip: () => campStep() > 3, wait: () => campStep() > 3, hint: 'مقفول طول ما فيه حاجة حمرا' }),
      S('«النشر والتحميل»: اضغط «انشر النسختين على الموقع».', atCamp(4, '[data-blog-publish]'), { skip: () => campStep() > 4, wait: () => campStep() > 4, waitText: 'بننشر على الموقع…', lost: 'مفيش زرار نشر؟ لو فيه بند أحمر أو نسخة ناقصة، النشر مقفول — ارجع خطوة «المراجعة».' })] },
    'blog.cats': { title: 'إزاي أضيف قسم للمدونة', done: 'القسم اتعمل في اللغتين ✓', steps: [
      NAV('marketing', 'التسويق'), TAB('إنشاء'),
      S('اضغط «ابدأ كامبين».', btn('ابدأ كامبين')),
      S('في «الميديا» اختار تاب «بلوج».', atCamp(1, () => all('[role="tab"]').find((el) => /^بلوج/.test((el.textContent || '').trim()))), { lost: 'مش لاقي تاب «بلوج» — الكامبين ممكن تكون مفتوحة على نوع تاني.' }),
      S('دوس «إدارة الأقسام» جنب خانة القسم.', atCamp(1, '[data-blog-cats]'), { hint: 'جنب «القسم» في تاب «بلوج»' }),
      S('اضغط «+ قسم جديد» في آخر النافذة.', () => one('[data-blog-cat-save]'), { hint: 'الاسم بالعربي وبالإنجليزي، وبعدها «أضف»', lost: 'لو النافذة فيها أقسام بس ومفيش خانات، دوس «إغلاق» وارجع تفتحها — الخانات بتبان في آخرها.' }),
      FORM('اكتب الاسم بالعربي وبالإنجليزي، وبعدها «أضف» — القسم بيتعمل في اللغتين مترابط.', { box: () => (one('[data-blog-cat-form]') ? one('[data-blog-cat-form]').closest('.modal, .dlg, dialog') : null), fields: '[data-blog-cat-form] input', primary: () => one('[data-blog-cat-save]'), hint: 'الاسم الإنجليزي لو فاضي بياخد العربي' })] },
    // 0325 review #11: تركيب جسر المدونة على الموقع — مشواره على شاشة «الربط بالمنصات» (خطوات الملف نفسه في «إزاي…»)
    // the site's data the bridge needs — nothing on the page tests the bridge itself (blog-publish «ping» has no button yet): its first draft does
    'blog.bridge': { title: 'إزاي تركّب جسر المدونة على الموقع', done: 'السطر بيقولك حالة الجسر ✓ — لو «الجسر مش مركّب»، ركّب الإضافة من لوحة ووردبريس واضغط «اختبر» تاني.', steps: INTEG.concat([
      S('اختار تاب «الموقع والبيانات».', () => one('[data-itabs] [role="tab"]', 'الموقع والبيانات'), { prefer: 'below' }),
      S('افتح كارت الموقع.', () => one('[data-integ-open="woo"]'), { hint: 'كارت WooCommerce — أول كارت في التاب' }),
      LOOK('«مستخدم WordPress» لازم يكون محرر أو أعلى، و«باسورد التطبيق» اللي جنبه متسجّل.', () => one('#w-wp_user')),
      LOOK('و«السماح بالكتابة على الموقع» مفتوح.', () => one('#w-push')),
      LOOK('غيّرت حاجة؟ «اختبار الاتصال» وبعدها «احفظ المفاتيح» — ده بيتأكد من مفاتيح الموقع، مش من الجسر نفسه.', () => one('[data-woo-test]')),
      // OA-002: the bridge's own answer — the blog tab's «اختبر» (blog-publish 'ping', read-only), and the publish that waits on it
      NAV('marketing', 'التسويق'), TAB('إنشاء'),
      S('اضغط «ابدأ كامبين».', btn('ابدأ كامبين')),
      S('في «الميديا» اختار تاب «بلوج».', atCamp(1, () => all('[role="tab"]').find((el) => /^بلوج/.test((el.textContent || '').trim()))), { hint: 'التابات: فيديو · بوستات · كاروسيل · بلوج', lost: 'مش لاقي تاب «بلوج» — الكامبين ممكن تكون مفتوحة على نوع تاني.' }),
      S('في «جسر المدونة» اضغط «اختبر» — بيقولك شغّال ولا مش مركّب وسببه، والنشر بيقف لحد ما يبقى شغّال.', atCamp(1, '[data-blog-bridge-test]'), { hint: 'السطر بيقرا حالته من الموقع نفسه — مش من مفاتيح الإعدادات' })]) },
    'edit.design': { steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «افتح» على الكامبين اللي عايز تعدّلها.', () => one('main table tbody button', 'افتح'), { any: 'main table tbody button' })].concat(CAMPAIGN) },
    'delete.design': { steps: [NAV('marketing', 'التسويق'), TAB('إنشاء'), S('اضغط «⋮» على الكامبين.', () => one('main button[aria-label="إجراءات"]'), { any: 'main button[aria-label="إجراءات"]' }),
      S('اختار «احذف الكامبين».', item('احذف الكامبين')), FORM('أكّد الحذف — الكامبين بتتشال من «آخر الشغل».')] },
    // العملاء
    'add.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), S('اضغط «+ إضافة عميل».', btn('إضافة عميل')), FORM('اكتب الاسم والتليفون والمدينة — هقولك كل خانة — واضغط «حفظ».')] },
    'edit.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), custSearch, custRow, S('ملفه اتفتح — اضغط «تعديل».', () => inDrawer('button', /^\s*تعديل\s*$/)), FORM('عدّل الاسم أو المدينة أو التاجز واضغط «حفظ».', { only: 'button' })] },
    'delete.customer': { steps: [NAV('cs', 'خدمة العملاء'), TAB('العملاء'), custSearch, custRow, S('اضغط «⋮» في ملفه.', () => inDrawer('button[aria-label="إجراءات"]')), S('اختار «دمج مع عميل تاني».', item('دمج مع عميل تاني')),
      FORM('اختار العميل التاني واضغط زرار الدمج — العملاء بيتدمجوا مش بيتمسحوا.')] },
    // طلبات الإجازة والسلفة
    'add.hr': { done: 'الطلب اتبعت لمديرك المباشر — وحالته في «ملفي › طلباتي».', steps: [NAV('tickets', 'طلبات الفريق'), S('اضغط «+ فتح طلب».', btn('فتح طلب'), { prefer: 'below' }),
      FORM('اختار النوع («طلب إجازة» · «طلب سلفة» · «طلب فترة راحة») واملا الأيام أو المبلغ — هقولك كل خانة — واضغط «إنشاء الطلب».')] },
    'edit.hr': { done: 'الطلب اتلغى — اعمل طلب جديد بالتعديل من «طلبات الفريق › فتح طلب».', steps: myReqs.concat([S('الطلب مابيتعدّلش بعد ما يتبعت — اضغط «إلغاء الطلب» (وهو لسه مستني القرار) واعمل واحد جديد.', () => one('[data-rq-cancel]'), { lost: 'الطلب ده اتقرر قبل كده — مابيتلغيش.' }),
      FORM('أكّد الإلغاء.')]) },
    'delete.hr': { done: 'الطلب اتلغى ✓', steps: myReqs.concat([S('اضغط «إلغاء الطلب» — بينفع وهو لسه مستني القرار بس.', () => one('[data-rq-cancel]'), { lost: 'الطلب ده اتقرر قبل كده — مابيتلغيش.' }), FORM('أكّد الإلغاء.')]) },
    // المخزن
    'add.lot': { steps: [NAV('inventory', 'المخزون'), S('اضغط «+ استلام في المخزن».', btn('استلام في المخزن')), FORM('دوّر على الأوردر واختار سطوره — أو «استلام يدوي» لقطعة من غير أوردر — واضغط زرار الاستلام.')] },
    'edit.lot': { steps: [NAV('inventory', 'المخزون'), TAB('سجل المخزون'), lotSearch, rowMenu('اضغط «⋮» على القطعة.'), S('اختار «تسوية كمية».', item('تسوية كمية')), FORM('اكتب الكمية الجديدة والسبب واضغط «حفظ».')] },
    'delete.lot': { steps: [NAV('inventory', 'المخزون'), TAB('الجرد'), S('اضغط «جرد جديد».', btn('جرد جديد')), S('اضغط «ابدأ الجرد».', () => inTop('button', 'ابدأ الجرد')),
      S('اضغط «⋮» على سطر القطعة.', () => inTop('button[aria-label^="إجراءات "]'), { any: '.scrim .modal button[aria-label^="إجراءات "]' }), S('اختار «شيل من المخزن».', item('شيل من المخزن')),
      FORM('اختار السبب واضغط زرار التأكيد — القطعة بتطلع من المخزن بحركة مسجّلة.')] },
    // the count (Safwat 22 Dec — 2026-12-22-count-add-piece.md): a piece found in the hub and not in the system joins the count and enters
    // with its approval; «إلغاء الجرد» closes a count with nothing changed
    'count.add': { title: 'إزاي أضيف قطعة لقيتها في الجرد', done: 'القطعة في الجرد — هتدخل المخزن مع «اعتماد المطابقة» ✓', steps: [NAV('inventory', 'المخزون'), TAB('الجرد'), S('اضغط «جرد جديد» — ولو فيه جرد شغال، «افتح الجرد».', () => one('[data-count-open]') || btn('جرد جديد')()),
      S('اضغط «ابدأ الجرد».', () => inTop('button', 'ابدأ الجرد'), { skip: () => !!one('.modal.cnt-modal') }), S('اضغط «إضافة قطعة».', () => inTop('[data-count-add]')),
      FORM('دوّر على المنتج بجزء من الـ SKU أو الاسم واختاره (أو «مش على الموقع؟ اكتبها بإيدك»)، واكتب العدد، واضغط «ضيفها للجرد» — القطعة بتبان في الجرد «اتلقت في الجرد» وبتدخل المخزن مع «اعتماد المطابقة».', { fields: '#cnt-fq, #qty' })] },
    // «تخيّل» (2026-12-23-imagine.md decisions 33–36): a new design in its four steps, the buttons on the products' pages, the customers' own
    // pictures, and the page on / off. The panel is a page of its own in a frame: its steps are told beside it, one by one
    'imagine.look': { title: 'إزاي أعمل تصميم جديد في «تخيّل»', done: 'التصميم اتنشر — بقى ظاهر للعملاء ✓', steps: [NAV('imagine', 'تخيّل'), TAB('لوحة التحكم'),
      LOOK('جوه اللوحة افتح «التصميمات» واضغط «تصميم جديد». الخطوة الأولى «الأوضة»: اختار الأوضة والستايل والألوان من صورهم، واضغط «التالي».', imaFrame),
      LOOK('الخطوة التانية «القطع»: دوّر أو اختار القسم، ودوس على القطع. اللي اخترته بيبان في الشريط اللي تحت بصوره وإجماليه، وأول واحدة هي القطعة الأساسية — اسحبهم عشان ترتّبهم. أو اضغط «اقترحلي قطع».', imaFrame),
      LOOK('الخطوة التالتة «الصورة»: اضغط «ولّد الصورة» (السعر مكتوب على الزرار قبل ما تدوس) أو ارفع صورة من عندك — وبعدين دوس على مكان كل قطعة في الصورة، أو اسحب نقطتها.', imaFrame),
      LOOK('الخطوة الرابعة «النشر»: راجع الاسم والوصف، وشوف التصميم زي ما العميل هيشوفه على الموبايل والكمبيوتر، واضغط «انشر» — أو «احفظ مسودة».', imaFrame)] },
    'imagine.buttons': { title: 'إزاي أحط زرار «ابني أوضتك» أو «جرّب منتجك» على صفحات المنتجات', done: 'الزراير اتحفظت — بتوصل الموقع لوحدها خلال عشر دقايق ✓', steps: [NAV('imagine', 'تخيّل'), TAB('لوحة التحكم'),
      LOOK('جوه اللوحة افتح «الزراير» من الشريط الأخضر، وشغّل «الزراير ظاهرة على الموقع».', imaFrame),
      LOOK('في «يظهروا على إيه» اختار لكل منتجات البيت، أو لقسم، أو لمنتج بعينه: «ابني أوضتك» بس، أو «جرّب منتجك» بس، أو الاتنين، أو من غير زراير.', imaFrame),
      LOOK('غيّر كلام كل زرار ولونه وأيقونته، ومكانهم وشكلهم في صفحة المنتج — المعاينة جنبك بتتغيّر معاك — واضغط «احفظ».', imaFrame),
      LOOK('أول مرة بس: من «التركيب على الموقع» اضغط «انسخ السطر» والزقه في ووردبريس زي ما الخطوات اللي تحته بتقول.', imaFrame)] },
    'imagine.shop': { title: 'إزاي أشغّل صور العملاء في «جرّب منتجك» وأحدد عددها في الأسبوع', done: 'اتحفظ — العميل يقدر يجرّب القطعة في أوضته ✓', steps: [NAV('imagine', 'تخيّل'), TAB('لوحة التحكم'),
      LOOK('جوه اللوحة افتح «الإعدادات» وبعدها «الصور والتكلفة». في صور العملاء اختار «الأداة» (Cloudflare المجانية أو Gemini أو OpenAI — لازم تكون مربوطة) والموديل.', imaFrame),
      LOOK('اكتب «صور في الأسبوع لكل العملاء» و«لكل عميل في الساعة» — أقصى تكلفة في الأسبوع مكتوبة تحتهم — واضغط «احفظ». للأدمن بس.', imaFrame)] },
    'imagine.on': { title: 'إزاي أشغّل صفحة «تخيّل» للعملاء أو أقفلها', done: 'اتحفظ على طول ✓', steps: [NAV('imagine', 'تخيّل'), TAB('التشغيل والصلاحيات'),
      LOOK('في «صفحة تخيّل» دوس على مفتاح «الصفحة شغالة للعملاء» — بيتحفظ على طول.', () => one('#ima-on') || one('main .card', 'صفحة تخيّل'))] },
    // «بوابة المبتكرين» (maker portal v2 phase 3): a maker's request decided, and who decides
    'portal.decide': { title: 'إزاي أوافق على طلب مبتكر من البوابة أو أرفضه', done: 'القرار اتحفظ — والرد وصل للمبتكر في البوابة ✓', steps: [NAV('portal', 'بوابة المبتكرين'), TAB('الطلبات'),
      S('اضغط على رقم الطلب عشان تشوف اللي المبتكر بعته بالظبط.', () => one('[data-pa-open]'), { lost: 'مفيش طلبات من البوابة دلوقتي.' }),
      S('نفّذ الطلب بطريقة السيستم العادية الأول، وبعدين اضغط «اتنفّذ» — أو «رفض» لو مش هيتعمل.', () => inTop('[data-pa-done]') || inTop('[data-pa-reject]'), { lost: 'الطلب ده اتقرر خلاص، أو القرار مش من صلاحيتك — شوف «الإعدادات › مين يوافق على الطلبات».' }),
      FORM('اكتب الرد للمبتكر (والسبب لو رفض) واضغط الزرار — الرد بيوصله في «طلباته» على البوابة.')] },
    'portal.approvers': { title: 'إزاي أحدد مين يوافق على طلبات البوابة', done: 'اتحفظ — اللي اخترتهم بقوا يقرروا في طلبات المبتكرين ✓', steps: [NAV('portal', 'بوابة المبتكرين'), TAB('الإعدادات'),
      LOOK('في «مين يوافق على الطلبات» اضغط على المستوى جنب الدور عشان يقرر (أو اضغطه تاني تشيله) — بيتحفظ على طول. الأدمن بس اللي بيغيّرها.', () => one('[data-pa-appr]') || one('main .card', 'مين يوافق على الطلبات'))] },
    'count.cancel': { title: 'إزاي ألغي الجرد', done: 'الجرد اتلغى — والمخزن زي ما هو ✓', steps: [NAV('inventory', 'المخزون'), TAB('الجرد'), S('اضغط «إلغاء الجرد» على الجرد الشغّال.', () => one('[data-count-drop]'), { lost: 'مفيش جرد شغال دلوقتي — مفيش حاجة تتلغي.' }),
      FORM('اتأكد واضغط «إلغاء الجرد» — العدّ اللي اتكتب بيتلغي والمخزن مايتغيّرش، والقطع اللي اتضافت فيه ماتدخلش.')] },
    // البراندات
    'add.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow, S('في ملفه اضغط «إضافة براند».', () => inDrawer('[data-add-brand]')), FORM('اكتب اسم البراند والكود واضغط «حفظ».')] },
    'edit.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow, S('اضغط «⋮» على البراند.', () => inDrawer('[data-brand-menu]')), S('اختار «تعديل».', item('تعديل')),
      FORM('عدّل الاسم أو الكود أو الأسماء التانية واضغط «حفظ».', { only: 'button' })] },
    'delete.brand': { steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow, S('اضغط «⋮» على البراند.', () => inDrawer('[data-brand-menu]')), S('البراند مابيتمسحش — اختار «نقل لمبتكر تاني».', item('نقل لمبتكر')),
      FORM('اختار المبتكر والتاريخ واضغط زرار النقل.')] },
    // the settings (2026-11-29-settings-chat.md): a platform's link, a role and its permissions, an alert — the admin's
    // 0324 (Safwat 27 Dec — مساعد المحتوى والـSEO): the Search Console card, the one screen this package adds. Its steps are the
    // integrations' own two, then the card's form — the card renders from the server (settings-admin returns CARDS), so the tour
    // finds it by its name rather than by a row added to the page by hand
    'content.gsc': { title: 'إزاي أربط Search Console', steps: INTEG.concat([
      S('اختار تاب «الموقع والبيانات».', () => one('[data-itabs] [role="tab"]', 'الموقع والبيانات'), { prefer: 'below' }),
      S('دوس «ربط» على كارت «Google Search Console» — آخر كارت في التاب.', () => { const b = all('[data-integ-connect]').find((el) => { const c = el.closest('.card') || el.parentElement; return !!c && has(c, 'Search Console'); }); return b || null; },
        { lost: 'مفيش كارت اسمه «Google Search Console» في التاب ده — التابات فوق الكروت، والكارت آخر واحد في «الموقع والبيانات».' }),
      FORM('الصق ملف مفتاح حساب الخدمة (JSON) كامل، واكتب اسم الخاصية — زي sc-domain:ibtekr.club — ودوس «حفظ واختبار».')]) },
    'add.integration': { steps: INTEG.concat([S('اختار نوع الربط من التابات اللي فوق الكروت.', () => one('[data-itabs] [role="tab"]'), { any: '[data-itabs] [role="tab"]', skip: () => !!one('[data-integ-connect]'), hint: 'أي نوع' }),
      S('اضغط «ربط» على كارت المنصة.', () => one('[data-integ-connect]'), { any: '[data-integ-connect]' }), FORM('حط المفتاح واضغط «حفظ واختبار» — بيتحفظ في الخزنة ومابيظهرش تاني.')]) },
    'edit.integration': { steps: INTEG.concat([S('اضغط «إيقاف مؤقت» أو «غيّر المفتاح» على كارت المنصة المربوطة.', () => one('[data-integ-pause]') || one('[data-integ-connect]'), { any: '[data-integ-pause], [data-integ-connect], [data-integ-test], [data-integ-resume]',
      lost: 'مفيش منصة مربوطة في التاب ده — جرّب تاب تاني من فوق.' }), FORM('اختار المدة (أو حط المفتاح الجديد) واضغط زراره — و«كمّل» على الكارت بيرجّع المنصة الموقوفة.')]) },
    'delete.integration': { steps: INTEG.concat([S('اضغط «فصل» على كارت المنصة المربوطة — وفي منصات الإعلانات اسمه إلغاء الربط.', () => one('[data-integ-unlink]'), { any: '[data-integ-unlink]', lost: 'مفيش منصة مربوطة في التاب ده — جرّب تاب تاني من فوق.' }),
      FORM('أكّد الفصل — المفتاح بيتمسح من الخزنة لحد ما تربطه تاني.')]) },
    'add.role': { steps: TEAM.concat([S('اضغط «+ دور مخصص».', btn('دور مخصص')), FORM('اكتب الاسم واختار الدور اللي يبدأ بصلاحياته واضغط «إنشاء الدور».')]) },
    'edit.role': { steps: TEAM.concat([rolePick('اضغط على الدور اللي عايز تعدّله — وتحته اختار المستوى (مدير · موظف · مشاهد).'), roleSet,
      FORM('عدّل الاسم أو الصلاحيات أو التنبيهات من التابات واضغط «حفظ» — والمصفوفة اللي تحت بتتعدّل على طول كمان.', { only: 'button' })]) },
    'delete.role': { steps: TEAM.concat([rolePick('اضغط على الدور اللي عايز تحذفه.', true), roleSet, S('اضغط «حذف الدور».', () => inTop('button', 'حذف الدور'), { lost: '«الإدارة» مالهاش «حذف الدور» — اختار دور تاني.' }),
      FORM('اختار أعضاءه يروحوا لأنهي دور، وعلّم «فاهم إن حذف الدور نهائي» واضغط «حذف نهائي».', { fields: 'button.select, select, button.cb' })]) },
    'add.alert': { steps: NOTIF.concat([S('اضغط «+ تنبيه» جنب القسم الفرعي.', () => one('[data-nr-add]'), { any: '[data-nr-add]' }), FORM('اختار العنصر ونوع التنبيه والوضع والوقت والمستلم — هقولك كل خانة — واضغط «حفظ».')]) },
    'edit.alert': { steps: NOTIF.concat([S('اضغط «⋮» على التنبيه اللي عايز تعدّله.', () => one(NR_MENU), { any: NR_MENU }), S('اختار «تعديل».', item('تعديل')),
      FORM('عدّل واضغط «حفظ» — والمفتاح جنب التنبيه بيوقفه أو يشغّله.', { only: 'button' })]) },
    'delete.alert': { steps: NOTIF.concat([S('اضغط «⋮» على التنبيه.', () => one(NR_MENU), { any: NR_MENU }), S('اختار «حذف».', item('حذف')), FORM('أكّد الحذف — التنبيه بيتمسح وتنبيهاته بتختفي من الجرس.')]) },
    'add.list': { steps: LISTS.concat([S('اختار القايمة من الجنب — اللي فوقها «قايمة بتتعدّل».', () => one('[data-list-tab]'), { any: '[data-list-tab]', hint: 'أي قايمة', prefer: 'side-l' }),
      S('اضغط «+ إضافة».', () => one(LIST_ADD), { any: LIST_ADD, lost: 'القايمة دي ثابتة — بيتغيّر اسمها بس. اختار قايمة فوقها «قايمة بتتعدّل».' }), FORM('اكتب الاسم واضغط «إضافة».')]) },
    'edit.list': { steps: LISTS.concat([listPick, listRow, S('اختار «تغيير الاسم» (أو «تعديل»).', () => one(MENU, 'تغيير الاسم') || one(MENU, 'تعديل')),
      FORM('اكتب الاسم الجديد واضغط «حفظ» — والترتيب بالسحب من الست نقط.', { only: 'button' })]) },
    'delete.list': { steps: LISTS.concat([listPickDel, listRow, S('اختار «حذف».', item('حذف'), { lost: 'العنصر ده ثابت — مابيتمسحش. اختار عنصر تاني.' }), FORM('أكّد الحذف — اللي اتسجل بيه قبل كده بيفضل.')]) },
    // 2026-12-23-product-photo-search.md (Safwat 22 Dec): which product a photo is of — the file is the member's own, the answer the chat's
    'photo.find': { title: 'إزاي أعرف منتج من صورته', done: 'كده عرفت تجيب أي منتج من صورته ✓ — ونفس الحاجة بزرار «بصورة» في أي خطوة بتسأل «أنهي منتج؟».', steps: [NAV('ai', 'الذكاء الاصطناعي'),
      Object.assign(TAB('خدمة العملاء الذكية'), { lost: 'المساعد ده مش ظاهر ليك — مين يشتغل معاه بيحدده الأدمن من إعدادات المساعد.' }),
      S('اضغط «دوّر على منتج بصورته» واختار الصورة من جهازك — صورة بعتها العميل أو سكرين شوت، من غير ما تكتب حاجة.', () => { answers.see(); return one('#pg-ai [data-mk-photo]') || one('#pg-ai [data-mk-attach]'); }, { prefer: 'above', wait: answers.more, waitText: 'اختار الصورة — والسيستم بيدوّر عليها لوحده (أول مرة بتاخد ثواني زيادة)' }),
      S('السيستم مش متأكد أنهي واحد — دوس على المنتج اللي تقصده من الأقرب للصورة.', photoNear, { any: '#pg-ai [data-ph-near]', skip: () => !!photoHit() || !photoNear() }),
      LOOK('ده المنتج بمقاسه ولونه وسعره والمتاح منه — و«انسخ رد للعميل» بينسخ رد جاهز تلزقه في شاته. لو مش هو، الأقرب له تحته.', photoHit, { skip: () => !photoHit() })] },
    'add.ai': { title: 'إزاي أضيف مساعد ذكاء اصطناعي', steps: [NAV('ai', 'الذكاء الاصطناعي'), S('اضغط «مساعد جديد».', () => one('[data-ai-add]'), { prefer: 'below' }),
      FORM('اكتب الاسم واختار الصلاحية اللي بتفتحه والبيانات اللي بيقراها واضغط «ضيف المساعد» — وقواعده وسكيلزه بعد كده من الإعدادات.')] },
    'edit.ai': { title: 'إزاي أغيّر مصادر الذكاء (الشركة لكل نوع محتوى)', done: 'كده شفت مصادر الذكاء كلها ✓ — وكل تغيير فيها بيتحفظ على طول.', steps: AISET.concat([TAB('مصادر الذكاء'),
      CARD('مصادر الذكاء', 'شركة لكل نوع محتوى، وتبديل لكل أداة — المربوط بس بيظهر، وبيتحفظ على طول.'),
      CARD('البيانات والمخ الخارجي', 'أنواع البيانات اللي ممكن تتبعت لمخ خارجي — واللي عمره ما يتبعت.'),
      CARD('أنهي موديل لأنهي أمر', 'مستوى الموديل لكل أمر: ضعيف · متوسط · قوي.')]) },
    // video tools ز2 decision 49 (Safwat 5 Dec): the video tab — the campaigns' default, every tool with its account and «اختبار الربط», the caps
    'set.video': { title: 'إزاي أظبط الفيديو — الافتراضي والأدوات واختبار الربط', done: 'كده شفت إعدادات الفيديو كلها ✓ — وكل كارت بيتحفظ بزراره.', steps: AISET.concat([TAB('الفيديو'), TAB('الأدوات والافتراضي'),
      CARD('الافتراضي للكامبينات الجديدة', 'نوع الفيديو الأول (متصلة · منفصلة)، وبعدها الأداة المربوطة والموديل والمقاس والصوت — و«حفظ» بيخلّي أي كامبين جديدة تبدأ بيهم، والعضو يغيّرهم في الكامبين.'),
      CARD('أدوات الفيديو', 'كل أداة بحالة حسابها وموديلاتها وصرف الشهر — «اختبار الربط» بيقرا المفتاح والرصيد ببلاش من غير ما يعمل مقطع، و«اربطها» للي مش مربوطة.'),
      CARD('سقف كريدت الفيديو الشهري', 'أقصى كريدت في الشهر لكل أداة فيديو بالكريدت، وHiggsfield بالدولار.')]) },
    // phase ي2 (Safwat 6 Dec — «تاب الصور … زي تاب الفيديو»): the images' campaign tools — the posts' and carousels' default and every tool
    // 2026-12-23-ai-models-live.md decision 11: the tab holds the products' default too — «الأدوات والافتراضي» like the video's
    'set.images': { title: 'إزاي أظبط الصور — الافتراضي للكامبينات والمنتجات والمنصات واختبار الربط', done: 'كده شفت إعدادات الصور ✓ — وكل كارت بيتحفظ بزراره.', steps: AISET.concat([TAB('الصور'), TAB('الأدوات والافتراضي'),
      CARD('الافتراضي للكامبينات الجديدة', 'للبوستات وللكاروسيل: النوع الأول (بمراجع · تصميم بكلام — متصلة · منفصلة · بانوراما)، وبعدها الأداة المربوطة والموديل والجودة — و«حفظ» بيخلّي أي كامبين جديدة تبدأ بيهم.'),
      CARD('الافتراضي لصور المنتجات', 'المنصة والموديل اللي صورة القسم وأداة الصور والاستوديو بيبدأوا بيهم — بسعر كل موديل من المنصة نفسها، و«حفظ».'),
      CARD('أدوات الصور', 'كل منصة بحالة حسابها وموديلاتها وأسعارها وصرف الشهر — «الموديلات وأسعارها» بالسعر من المنصة نفسها و«جديد»، و«اختبار الربط» بيقرا المفتاح ببلاش من غير ما يعمل صورة، و«حدّث القوايم» بيقرا القوايم من المنصات دلوقتي.')]) },
    'set.aiRules': { title: 'إزاي أعدّل تعليمات الصور والفيديو والمحتوى', done: 'كده شفت تعليمات الصور ✓ — وتاب المحتوى بنفس الطريقة، وقوالب الفيديو في تاب الفيديو جنب الأدوات والافتراضي.', steps: AISET.concat([TAB('الصور'), TAB('صور المنتجات'),
      CARD('قواعد اللقطات', 'قاعدة لكل لقطة من لقطات صور المنتجات.'), CARD('الستايل العام', 'المقاس والصيغة وباترن البراند والحاجات الممنوعة في الصور.'),
      LOOK('لما تخلص اضغط «احفظ التعليمات» — و«رجّع للافتراضي» بيرجّع الأصل.', inSet('button', 'احفظ التعليمات'), { prefer: 'below' })]) },
    'set.agent': { title: 'إزاي أعدّل مساعد (بياناته، صلاحيته، مخه، محادثاته)', done: 'كده شفت إعدادات المساعد كلها ✓', steps: AISET.concat([TAB('المساعدين'),
      LOOK('اختار المساعد من الليبلز دي — كل مساعد بإعداداته.', () => { const t = one('#pg-settings [data-ag-tab]'); return t ? t.parentElement : null; }, { hint: 'اضغط على المساعد اللي عايزه — وبعدين «التالي»', prefer: 'below' }),
      LOOK('«تعديل» بيفتح بيانات المساعد: اسمه ورسالة تعريفه وتعليماته.', inSet('[data-ag-edit]')),
      CARD('صلاحية الطلبات الذكية', 'مين يشتغل مع المساعد — الأدوار ومستوياتها (مدير · موظف · مشاهد).'),
      CARD('المخ الخارجي', 'الشركة اللي بترد لما السيستم مايعرفش الإجابة.'), CARD('مدة تخزين المحادثات', 'المحادثات بتتمسح لوحدها بعد المدة دي.'),
      CARD('القواعد', 'قواعد المساعد — «قاعدة جديدة» بتضيف، و«رجّع الافتراضي» بيرجّع الأصل.'), CARD('السكيلز', 'سكيلز المساعد — من «سكيل جديدة».')]) },
    // 2026-12-23-product-photo-search.md: the photos prepared once — it goes on after the tour, while the system is open
    'set.photos': { title: 'إزاي أجهّز صور المنتجات عشان نعرف المنتج من صورته', done: 'كده شفت تجهيز صور المنتجات ✓ — وهو شغّال سيب السيستم مفتوح لحد ما يخلص (كمّل شغلك في أي صفحة)، وأي منتج جديد بعدها صوره بتتجهّز لوحدها.', steps: AISET.concat([TAB('المساعدين'),
      S('اختار «خدمة العملاء الذكية» من الليبلز.', () => one('#pg-settings [data-ag-tab="cs"]'), { skip: () => !!one('#pg-settings [data-ag-tab="cs"][aria-selected="true"]'), prefer: 'below' }),
      CARD('المنتج من صورته', 'كام صورة جاهزة وكام لسه — بتتجهّز مرة واحدة، وبعدها أي حد في الفريق يعرف المنتج من أي صورة ليه.'),
      S('اضغط «جهّز صور المنتجات» — ولو وقف في النص بيكمّل من مكانه.', inSet('[data-ph-prepare]'), { skip: () => !!one('#pg-settings [data-ph-set="done"], #pg-settings [data-ph-set="on"]') })]) },
    'add.kb': { title: 'إزاي أضيف قاعدة أو سكيل لمساعد', steps: AISET.concat([TAB('المساعدين'),
      LOOK('اختار المساعد من الليبلز دي.', () => { const t = one('#pg-settings [data-ag-tab]'); return t ? t.parentElement : null; }, { hint: 'اضغط على المساعد — وبعدين «التالي»', prefer: 'below' }),
      S('اضغط «قاعدة جديدة» في كارت «القواعد» — أو «سكيل جديدة» في كارت «السكيلز».', inSet('[data-kb-add="rules"]'), { any: '#pg-settings [data-kb-add]' }),
      FORM('اكتب القسم والعنوان والنص — هقولك كل خانة — واضغط زرار الحفظ.')]) },
    'delete.ai': { title: 'إزاي أأرشف مساعد مضاف', steps: AISET.concat([TAB('المساعدين'), S('اختار المساعد المضاف من الليبلز.', agentAdded, { any: '[data-ag-tab]', hint: 'مساعد مضاف' }),
      S('اضغط «أرشف».', btn('أرشف'), { lost: 'مساعدين السيستم مابيتأرشفوش — اختار مساعد مضاف.' }), FORM('أكّد الأرشفة — شاتاته بتفضل، وتقدر ترجّعه من نفس المكان.')]) },
    'add.quick': { steps: [QUICK, S('اختار «+ ضيف الصفحة دي».', item('ضيف الصفحة دي')), FORM('سمّيه واختار مين يشوفه واضغط «ضيف».')] },
    'edit.quick': { steps: QMANAGE.concat([S('اختار «تعديل».', item('تعديل')), FORM('عدّل الاسم أو اللينك أو الظهور واضغط «احفظ».', { only: 'button' })]) },
    'delete.quick': { steps: QMANAGE.concat([S('اختار «امسح».', item('امسح')), FORM('أكّد — الإجراء بيتشال من القايمة والصفحة نفسها مش هتتأثر.')]) },
    // phase 5 (Safwat 1 Dec — «بيشرح الإعدادات كلها … بنفس تقسيم صفحة الإعدادات»): every section of the settings page, its cards as
    // the screen names them; the three general ones («أضيف في الإعدادات» · «أعدّل إعداد» · «أمسح من الإعدادات») are their sections' now
    'set.general': { title: 'إزاي أعدّل الإعدادات العامة (بيانات الشركة، اللغة والمنطقة، العرض)', done: 'اتحفظ ✓', steps: GENSET.concat([
      CARD('بيانات الشركة', 'اللوجو و«اسم الشركة» و«إيميل التواصل» والعنوان والبيانات الرسمية — بتظهر في الفواتير وكشوف الحساب.'),
      CARD('اللغة والمنطقة', '«تنسيق الوقت» و«تنسيق التاريخ في الجداول» و«بداية الأسبوع» — والمنطقة الزمنية واللغة والعملة ثابتين.'),
      CARD('تفضيلات العرض', 'صور المنتجات في الأوردرات، وتذكّر آخر فلاتر، وإخفاء أرقام هواتف العملاء في القوائم.'), setSave()]) },
    'edit.teammate': { title: 'إزاي أعدّل عضو في الفريق (دوره، مستواه، صلاحياته)', done: 'تمام ✓ — كل اختيار في القايمة بيفتح بوب أبه.', steps: MEMBERS.concat([
      CARD('الأعضاء', 'كل عضو في صف: «الدور» و«المستوى» بيتغيّروا من القايمتين اللي في صفه، و«أدوار إضافية» للأدوار الزيادة.'),
      S('اضغط «⋮» على صف العضو.', () => one(SET_ROW), { any: SET_ROW, hint: 'أي عضو — المالك مالوش «⋮»' }),
      S('اختار اللي عايزه: «صلاحيات مخصصة» · «قنوات خدمة العملاء» · «تنبيهات مخصصة» · «فتح الملف».', () => one('.menu, [role="menu"]'), { end: true, hint: 'اختار من القايمة — أنا مش هضغط حاجة بدالك' })]) },
    'set.hr': { title: 'إزاي أعدّل إعدادات الموارد البشرية (أيام العمل، الأوفر تايم، يوم الصرف، الإجازات)', done: 'اتحفظ ✓', steps: HRSET.concat([
      CARD('مديري الأدوار', 'مدير كل دور — هو المدير المباشر لأعضائه، وبيتحفظ على طول.'),
      CARD('أيام وساعات العمل', '«أيام الشغل» و«ساعات العمل الرسمية — من» وسعر اليوم — عليهم بيتحسب الحضور والأوفر تايم.'),
      CARD('أوقات عمل مخصصة', 'وقت مختلف لدور أو لموظف بعينه — من «+ وقت عمل مخصص».'),
      CARD('الانصراف الناقص', 'يتقفل لوحده لو العضو نسي يسجّل انصرافه.'),
      CARD('الأوفر تايم', 'احتسابه، وتأكيد التواجد فيه، و«مين بيأكد الأوفر تايم».'),
      CARD('المرتبات', '«يوم الصرف» — تحويل المرتب قبله بيطلب سبب.'),
      CARD('قواعد التقييم والبونص', 'بنود التقييم وأوزانها لكل دور، وكل نقطة في التقييم بكام % من البونص.'),
      CARD('الإجازات', 'أنواع الإجازات — من «+ نوع إجازة» — و«رصيد الإجازات الباقي آخر السنة».'),
      CARD('العطلات الرسمية', 'عطلات السنة — من «+ عطلة».'), setSave()]) },
    'add.holiday': { title: 'إزاي أضيف عطلة رسمية', done: 'العطلة اتحفظت ✓', steps: HRSET.concat([S('اضغط «+ عطلة» في كارت «العطلات الرسمية».', inSet('[data-hs-holiday]')),
      FORM('اكتب الاسم والتاريخ واضغط «إضافة».'), setSave()]) },
    'add.leave': { title: 'إزاي أضيف نوع إجازة', done: 'نوع الإجازة اتحفظ ✓', steps: HRSET.concat([S('اضغط «+ نوع إجازة» في كارت «الإجازات».', inSet('[data-hs-leave]')),
      FORM('اكتب اسم النوع وأيامه — هقولك كل خانة — واضغط زرار الإضافة.'), setSave()]) },
    'add.schedule': { title: 'إزاي أضيف وقت عمل مخصص', done: 'وقت العمل اتحفظ ✓', steps: HRSET.concat([S('اضغط «+ وقت عمل مخصص» في كارت «أوقات عمل مخصصة».', inSet('[data-hs-sched-add]')),
      FORM('اختار الدور أو الموظف والأيام والساعات — هقولك كل خانة — واضغط زرار الحفظ.'), setSave()]) },
    'add.doc': { title: 'إزاي أرفع ورقة رسمية', done: 'الورقة اترفعت ✓', steps: DOCSET.concat([
      CARD('الأوراق الرسمية', 'السجل التجاري والبطاقة الضريبية والعقود — كل ورقة بتاريخ انتهائها، وتعديلها أو حذفها من الـ ⋮ على صفها.'),
      S('اضغط «رفع ورقة».', inSet('[data-doc-add]')), FORM('اختار النوع واكتب الاسم وارفع الملف — هقولك كل خانة — واضغط زرار الحفظ.')]) },
    'set.brand': { title: 'إزاي أعدّل الهوية البصرية (اللوجو، الألوان، الخطوط)', done: 'اتحفظ ✓', steps: BRANDSET.concat([
      CARD('اللوجو', 'اللوجو الملوّن والمعكوس والعلامة — بيتغيّروا في السيستم كله.'),
      CARD('شاشة التحميل (Preloader)', 'دودة اللوجو وسرعتها — أو صورة من عندك.'),
      CARD('أيقونة المتصفح (Favicon)', 'الأيقونة اللي بتظهر في تاب المتصفح.'),
      CARD('الألوان الأساسية', 'ألوان البراند — كل لون بيتغيّر من خانته، وكارت «معاينة» فوق بيوريك النتيجة.'),
      CARD('الخطوط', '«خط الكلام» و«خط العناوين» — أو ارفع خط من عندك.'), setSave()]) },
    'set.makers': { title: 'إزاي أعدّل إعدادات المبتكرين (قواعد التأخير، قواعد التنفيذ، الإيقاف، الافتراضيات)', done: 'اتحفظ ✓', steps: MKSET.concat([
      CARD('قواعد التأخير', '«نقطة بداية حساب الأيام» و«مدة التصنيع الافتراضية».'),
      CARD('قواعد تأخير الأوردر الرئيسي', 'قبل نهاية أطول مدة تصنيع بكام يوم يبقى قابل للتأخير، و«الحالات اللي بتوقف العدّاد».'),
      CARD('قواعد تأخير الأوردر الفرعي', 'نفس القاعدة على مدة تصنيع كل أوردر فرعي.'),
      CARD('قواعد التنفيذ', 'مفتاح «إيقاف مؤقت للمبتكر في حالة الوصول للحد الأقصى للتنفيذ» والحد الافتراضي للأوردرات والقطع قيد التنفيذ، والتنبيه قبل الحد وتنبيه الرجوع.'),
      CARD('التنشيط وإيقاف التنشيط', 'اقتراحات الإيقاف، و«أثر الإيقاف على الأوردرات المفتوحة» و«أثر الإيقاف على الموقع».'),
      CARD('الافتراضيات عند إضافة مبتكر جديد', 'النسبة وحالة المبتكر الجديد ومدة العقد والتنبيه قبل انتهائه.'),
      CARD('الخصم الوهمي الافتراضي', 'شرايح السعر قبل الخصم.'),
      CARD('سياسة العربون', 'قواعد العربون بالمبلغ — من «إضافة قاعدة».'),
      CARD('بيانات الدخول والحساب البنكي', 'باسورد البوابة والحساب البنكي عند إضافة مبتكر.'), setSave()]) },
    'add.deposit': { title: 'إزاي أضيف قاعدة عربون', done: 'القاعدة اتحفظت ✓', steps: MKSET.concat([S('اضغط «إضافة قاعدة» في كارت «سياسة العربون».', inSet('[data-dep-add]')),
      FORM('اكتب المبلغ والعربون — هقولك كل خانة — واضغط زرار الحفظ.'), setSave()]) },
    'delete.deposit': { title: 'إزاي أمسح قاعدة عربون', done: 'اتمسحت القاعدة ✓', steps: MKSET.concat([depRow, S('اختار «حذف».', item('حذف')), FORM('أكّد — الأوردرات اللي فوق المبلغ ده هتمشي على القاعدة اللي قبلها.'), setSave()]) },
    'set.inventory': { title: 'إزاي أعدّل إعدادات المخزن (السحب التلقائي، التنبيهات، المرتجع)', done: 'اتحفظ ✓', steps: INVSET.concat([
      CARD('الأماكن', 'الأماكن التلاتة الثابتة: تجميع · مرتجعات · تصوير.'),
      CARD('السحب من المخزن', 'مفتاح «السحب التلقائي» — الأوردر الجديد بياخد من المخزن لوحده.'),
      CARD('التنبيهات', 'بعد كام يوم ينبّه على تأخير التجميع وقطعة التصوير والمرتجع.'),
      CARD('المرتجع', '«المرتجع السليم بعد الفحص (الافتراضي)».'), setSave()]) },
    // «واجهة التنبيهات» (Safwat 3 Dec): the bell's order — the main sections, a picked one's sub-sections, and the bell as it will show
    'set.bell': { title: 'إزاي أرتّب أقسام الجرس (واجهة التنبيهات)', done: 'كده عرفت مكانها ✓ — والترتيب بيتحفظ مع كل سحبة.', steps: NOTIF0.concat([TAB('واجهة التنبيهات'),
      LOOK('«الأقسام الرئيسية»: اسحب أي قسم من النقط الست (أو ↑ ↓ عليها) — الترتيب بيتحفظ على طول وبيبان في الجرس عند الفريق كله.', inSet('[data-nf-mains]')),
      LOOK('اضغط على قسم عشان ترتّب «الأقسام الفرعية» بتاعته بنفس الطريقة — «الكل» دايمًا الأول.', inSet('[data-nf-subs]')),
      LOOK('«شكلها في الجرس»: المعاينة بتتغيّر مع كل ترتيب.', inSet('[data-nf-preview]'))]) },
    // «عام» (Safwat 22 Dec — 2026-12-22-alert-wa-number.md): the number the alerts go out from — the customers', the makers' —, then the
    // quiet time (its own tab from 3 Dec till then); each section with its own «حفظ» (on once something changed)
    'set.waDefault': { title: 'إزاي أحدد رقم التنبيه الافتراضي (للعملاء والمبتكرين)', done: 'الرقم الافتراضي اتحفظ ✓', steps: NOTIFGEN.concat([
      CARD('رقم التنبيه الافتراضي', 'الرقم اللي تنبيهات الواتساب بتطلع منه — واحد للعملاء وواحد للمبتكرين — إلا التنبيه اللي محدد له رقم لوحده.'),
      LOOK('«العملاء»: اختار رقم من أرقام العملاء في «بتتبعت من رقم» — أو سيبها «تلقائي» والسيستم يختار.', inSet('[data-nd-kind="customers"]')),
      LOOK('«المبتكرين»: نفس الاختيار من أرقام المبتكرين.', inSet('[data-nd-kind="vendors"]')),
      S('اضغط «حفظ» — من غيره التغيير مش هيتحفظ.', inSet('[data-nd-save]'), { skip: () => !waDefDirty(), wait: () => !waDefDirty(), waitText: 'بنحفظ…', prefer: 'below' })]) },
    'set.quiet': { title: 'إزاي أظبط وقت الهدوء (الإيميل والواتساب)', done: 'وقت الهدوء اتحفظ ✓', steps: NOTIFGEN.concat([
      CARD('وقت الهدوء', 'الإيميل والواتساب بيستنوا لآخره — ما عدا رسالة «أوردر جديد» للعميل، بتطلع على طول. والجرس بيفضل يظهر على طول. مفتاح «وقت الهدوء شغّال» بيشغّله ويقفله على طول من غير حفظ.'),
      LOOK('«من» و«إلى»: المواعيد اللي بيستنوا فيها كل يوم.', inSet('[data-nq-times]')),
      LOOK('«أيام الراحة»: الأيام اللي بيستنوا فيها اليوم كله.', inSet('#nq-days')),
      S('اضغط «حفظ» — من غيره التغيير مش هيتحفظ.', inSet('[data-nq-save]'), { skip: () => !quietDirty(), wait: () => !quietDirty(), waitText: 'بنحفظ…', prefer: 'below' })]) },
    'set.payments': { title: 'إزاي أعدّل إعدادات الحسابات والدفع (الحسابات، التحويل، كشف الحساب)', done: 'اتحفظ ✓', steps: PAYSET.concat([
      CARD('حسابات الشركة', 'الحسابات اللي الفلوس بتتحرك منها — من «+ حساب».'),
      CARD('تحويل مستحقات المبتكرين', '«يُحوَّل بعد حالة» و«الحد الأدنى للتحويل» و«دورية التحويل — أيام في الشهر» وطريقة التحويل.'),
      CARD('الفاتورة وكشف الحساب', 'لغة الفاتورة واللي بيظهر في كشف الحساب — و«معاينة» بتوريك شكله.'), setSave()]) },
    // «الرد الآلي» (2026-12-06-autoreply-live.md phase 2): the tabs of its settings page as the screen names them, and its one «حفظ»
    'set.autoreply': { title: 'إزاي أظبط الرد الآلي (المواعيد، الأرقام، الموافقة، سلوك المحادثة)', done: 'كده شفت إعدادات الرد الآلي ✓ — و«حفظ» واحد بيحفظ التابات كلها.', steps: ARSET.concat([
      CARD('التشغيل', 'المفتاح الرئيسي للرد الآلي — بيشغّل ويقفل على طول من غير حفظ، وهو مقفول مفيش أي رسالة بتتبعت لحد — وتحته مفتاح لكل نوع (العملاء · المبتكرين · الفريق)، وتحت كل نوع خطوطه بمفتاح لكل خط.'),
      CARD('مواعيد الشغل', '«من» و«لحد» بتوقيت القاهرة، واللي بيحصل «برّه المواعيد».'),
      CARD('ردود العملاء من السيستم', '«طرق الدفع للعملاء» — اللي بتتكتب في رد «طريقة الدفع» و«حالة تأكيد الأوردر».'),
      TAB('الأرقام والقنوات'), CARD('الأرقام والقنوات', 'كل رقم بنوعه وربطه وحالته و«الحد في اليوم» بتاعه — ومين فيهم يرد آليًا من «التشغيل».'),
      TAB('الموافقة'), CARD('الافتراضي للعملاء والمبتكرين', '«وقت الإرسال» و«الموافقة» اللي أي رد أو طلب جديد بيبدأ عليهم — «تعديل» على أي واحد.'),
      TAB('سلوك المحادثة'), CARD('سلوك المحادثة', 'إمتى السيستم يسكت بعد رد الموظف، وكلمات «عايز أكلم حد».'),
      CARD('قواعد المحادثة', 'لكل مجموعة لوحدها (العملاء · المبتكرين · الفريق): أقصى طلبات في اليوم من محادثة واحدة، وبعد قد إيه نفس الرد يتبعت تاني — و0 = من غير حد.'),
      S('اضغط «حفظ» — من غيره التغيير مش هيتحفظ.', inSet('[data-ars-save]'), { skip: () => !arDirty(), wait: () => !arDirty(), waitText: 'بنحفظ…', prefer: 'below' })]) },
    'set.security': { title: 'إزاي أعدّل إعدادات الأمان (التحقق بخطوتين، الجلسات، قفل الدخول)', done: 'اتحفظ ✓', steps: SECSET.concat([
      CARD('حسابي', 'كلمة السر والتحقق بخطوتين بتوعك — من «افتح ملفي».'),
      CARD('الجلسات النشطة', 'الأجهزة اللي داخلة بحسابك — و«خروج من كل الأجهزة الأخرى».'),
      CARD('سياسات الشركة (أدمن)', '«إلزام التحقق بخطوتين لكل الأعضاء» و«انتهاء الجلسة بعد عدم النشاط» و«قفل الدخول بعد» و«مدة القفل (دقايق)».'), setSave()]) },
    'set.activity': { title: 'إزاي أشوف سجل النشاط', done: 'كده شفت سجل النشاط ✓', steps: ACTSET.concat([
      CARD('سجل النشاط', 'مين عمل إيه وإمتى — الفترة من فوق الجدول، و«بحث» فيه، و«الملفات» فوق للتصدير.'),
      CARD('إعدادات السجل', '«تسجيل عمليات العرض للبيانات الحساسة» و«تنبيه عند تغيير صلاحيات أو أدوار».'), setSave()]) },
    'set.data': { title: 'إزاي أصدّر أو أستورد بيانات', done: 'كده شفت التصدير والاستيراد ✓', steps: DATASET.concat([TAB('تصدير'),
      CARD('تصدير البيانات', 'علّم المجموعات اللي عايزها واضغط «تصدير» — ملف Excel بأعمدتها.'), TAB('استيراد'),
      CARD('استيراد البيانات', 'اختار المجموعة و«نزّل القالب»، املاه، وبعدين «ابدأ الاستيراد» — الصف اللي بـ ID بيتعدّل، واللي من غيره بيتضاف.'), TAB('النسخة الكاملة'),
      CARD('نسخة كاملة من البيانات', '«تصدير نسخة كاملة» — ملف واحد بشيت لكل مجموعة.')]) },
    'wipe.data': { title: 'إزاي أمسح بيانات السيستم (منطقة الخطر)', done: 'كده عرفت مكانها ✓ — المسح نفسه قرارك إنت.', steps: DATASET.concat([TAB('منطقة الخطر'),
      CARD('امسح كل حاجة', 'بيمسح بيانات السيستم كلها ومابترجعش: بتكتب الجملة وبعدها «احذف» — وخد نسخة الأول من «صدّر البيانات قبل الحذف».', { hint: 'أنا مش هضغط حاجة — والقرار قرارك' }),
      CARD('أو امسح أقسام بعينها', 'علّم الأقسام اللي عايز تمسحها واضغط «راجع اللي هيتمسح».', { hint: 'أنا مش هضغط حاجة — والقرار قرارك' })]) },
    // «الرد الآلي» — the page's own actions (see AR_OPEN)
    'ar.add.reply': arAdd('رد ذكي', 'ردود ذكية', 'الرد'),
    'ar.add.ask': arAdd('استفسار ذكي', 'استفسارات ذكية', 'الجواب'),
    'ar.add.req': arAdd('طلب ذكي', 'طلبات ذكية', 'الطلب'),
    'ar.edit': { title: 'إزاي أعدّل رد في الرد الآلي', done: 'كده خلصت ✓ — التعديل اتحفظ.', steps: AR_OPEN.concat([AR_ANY_KIND,
      arMenu('اضغط «⋮» على الكارت اللي عايز تعدّله.'), S('اختار «تعديل».', item('تعديل')),
      FORM('عدّل اللي محتاجه — الخطوات فوق بتنقلك بين «لمين وعن إيه» و«الكلمات المفتاحية» والرد والإرسال والقنوات — واضغط «حفظ التعديلات».', { only: 'button' })]) },
    'ar.delete': { title: 'إزاي أمسح رد من الرد الآلي', done: 'كده خلصت ✓ — اتمسح.', steps: AR_OPEN.concat([AR_ANY_KIND,
      arMenu('اضغط «⋮» على الكارت اللي عايز تمسحه — مش الأساسي «عام» (ده ثابت في كل تاب).', { pick: notGen, hint: 'أي كارت غير «عام» الأساسي' }),
      S('اختار «حذف».', item('حذف'), { lost: 'الكارت ده مايتمسحش — اختار كارت تاني.' }), FORM('أكّد «احذف» — وأي اختيار في رد تاني بيودّي للرد ده هيحوّل لموظف.')]) },
    'ar.move': { title: 'إزاي أنقل رد لقسم تاني في الرد الآلي', done: 'كده خلصت ✓ — اتنقل.', steps: AR_OPEN.concat([AR_ANY_KIND,
      arMenu('اضغط «⋮» على الكارت اللي عايز تنقله.', { pick: notGen, hint: 'أي كارت غير «عام» الأساسي' }),
      S('اختار «انقل لقسم تاني».', item('انقل لقسم تاني'), { lost: 'الكارت ده مكانه ثابت — اختار كارت تاني.' }),
      FORM('اختار القسم الفرعي (أو «قسم فرعي جديد» من تحت) واضغط «انقل» — الرد بيفضل بعنصره ومتغيراته، القسم للتنظيم بس.')]) },
    'ar.sub': { title: 'إزاي أعمل قسم فرعي في الرد الآلي', done: 'كده خلصت ✓ — القسم اتضاف تحت «عام»، و«+» اللي فيه بيضيف جواه.', steps: AR_OPEN.concat([AR_ANY_KIND,
      S('اضغط «+ قسم فرعي» جنب أنواع الردود.', () => one('[data-ar-sub-add]'), { lost: AR_NO }), FORM('اكتب اسم القسم واضغط «ضيف القسم».')]) },
    'ar.toggle': { title: 'إزاي أشغّل أو أوقف رد في الرد الآلي', done: 'كده خلصت ✓ — «متوقف» مابيتبعتش لحد لحد ما تشغّله تاني.', steps: AR_OPEN.concat([AR_ANY_KIND,
      S('دوس على المفتاح جنب اسم الكارت — «شغّال» بيتبعت، و«متوقف» لأ.', () => one(AR_SWITCH), { any: AR_SWITCH, hint: 'أي كارت', lost: AR_SHUT })]) },
    'ar.bulk': { title: 'إزاي أشغّل أو أوقف أو أنقل كذا رد مرة واحدة', done: 'كده خلصت ✓', steps: AR_OPEN.concat([AR_ANY_KIND,
      PICK('علّم الكروت اللي عايزها من المربع اللي جنب اسم كل كارت — أو «تحديد الكل» فوق.', AR_BOX, { ready: () => !!one('[data-bulk^="ar-"]') }),
      S('اختار من الشريط اللي ظهر: «شغّل» · «وقّف» · «انقل لقسم» · «حذف».', () => one('[data-bulk^="ar-"] [data-bulk-act]'), { any: '[data-bulk^="ar-"] [data-bulk-act]', hint: 'اللي انت عايزه' })]) },
    'ar.try': { title: 'إزاي أجرّب الرد الآلي (جرّب المحادثة)', done: 'كده عرفت ✓ — التجربة مابتبعتش رسالة لحد.', steps: AR_OPEN.concat([
      S('اضغط «جرّب المحادثة».', () => one('[data-ar-sim]')),
      FILL('اكتب رسالة كأنك عميل أو مبتكر أو عضو وشوف الرد زي ما هيوصله — تجربة بس، مفيش رسالة بتتبعت لحد.', () => top(), { hint: 'جرّب كلمة من الكلمات المفتاحية' })]) },
    'ar.learn': { title: 'إزاي أراجع اللي السيستم اتعلّمه في الرد الآلي', done: 'كده عرفت ✓ — اللي بتضيفه بيبقى رد زي أي رد.', steps: AR_OPEN.concat([
      S('اضغط «راجع اللي اتعلّمه» في الشريط اللي فوق.', () => one('.ar-notes button'), { lost: 'مفيش حاجة اتعلّمها السيستم في التاب ده دلوقتي — جرّب تاب تاني، أو استنى رسايل مالهاش كلمة مفتاحية.' }),
      FILL('في كل اقتراح: «ضيف» بيضيفه، «عدّل» تغيّره قبل ما يتضاف، و«شيل» مايتقترحش تاني.', () => drawer(), { hint: 'القرار قرارك — أنا مش هضغط حاجة' })]) },
    'ar.quick': { title: 'إزاي أضيف رد سريع (اللي بيطلع بـ «/» في خانة الرد)', done: 'اتضاف ✓ — اكتب «/» في خانة الرد في «خدمة العملاء» وهتلاقيه.', steps: ARSET.concat([TAB('الردود السريعة'),
      S('اضغط «+ رد سريع».', inSet('button', 'رد سريع')), FORM('اكتب «اسم الرد» و«الاختصار» (بيبدأ بـ «/») و«النص» — واضغط «ضيف».')]) },
    // phase 2b — the orders' quick filters (2026-12-02-order-quick-filters.md) and archive (2026-11-30-orders-archive.md)
    'ord.quick': { title: 'إزاي أعمل فلتر سريع للأوردرات', done: 'اتحفظ الفلتر السريع ✓ — شروطه في الفلتر دلوقتي: «تطبيق الفلتر» يوريك الأوردرات بيه، وبقى شيب تحت «فلاتر سريعة» (ضغطة بتطبّقه والقلم جنبه بيعدّله).', steps: [NAV('orders', 'الأوردرات'), ORD_FB,
      S('اضغط «+ إضافة شرط».', () => one('#fbpop [data-fbadd="r"]'), { skip: () => !!one('#fbpop [data-fbf]') || !!one('[data-qf-dialog]') }),
      LOOK('اختار الحقل (المبتكر · حالة التأكيد · التسليم · فردي / جماعي …) والشرط والقيمة — وزوّد شروط تانية لو عايز، وبعدين «التالي».', () => one('#fbpop .fr'), { skip: () => !!one('[data-qf-dialog]') }),
      S('اضغط «+ فلتر سريع» — بيحفظ الشروط دي باسم.', () => one('#fbpop [data-qfnew]'), { skip: () => !!one('[data-qf-dialog]') }),
      FORM('سمّيه («أوردرات فردية متأخرة» مثلًا) — والأدمن بيختار «يظهر لمين» — والشروط تحت تقدر تعدّلها، واضغط «حفظ الفلتر السريع».')] },
    'ord.quick.edit': { title: 'إزاي أعدّل أو أمسح فلتر سريع', done: 'اتحفظ ✓ — والفلتر المشترك بيتغيّر عند كل اللي بيشوفوه.', steps: [NAV('orders', 'الأوردرات'), ORD_FB,
      S('اضغط القلم جنب الفلتر السريع اللي عايزه تحت «فلاتر سريعة».', () => one('#fbpop [data-qfe]'), { any: '[data-qfe]', lost: 'مفيش فلتر سريع تقدر تعدّله — المشتركة بيعدّلها الأدمن، واعمل بتاعك من «+ فلتر سريع».' }),
      FORM('غيّر الاسم أو الشروط واضغط «حفظ التعديل» — أو «حذف الفلتر» وبعدين «أيوه، احذفه».', { only: 'button' })] },
    'ord.archive': { title: 'إزاي أنقل أوردرات للأرشيف', done: 'اتنقلوا للأرشيف ✓ — في تاب «الأرشيف» للعرض بس، ومحسوبين في التقارير والحسابات زي ما هم.', steps: [NAV('orders', 'الأوردرات'), ORD_CUR,
      S('اضغط «مكتمل» في شريط الحالات — الأرشيف للمكتمل والملغي والاسترجاع والفشل بس.', () => one('[data-sc="مكتمل"]'),
        { any: ARCH_OK.map((s) => '[data-sc="' + s + '"]').join(', '), skip: () => ARCH_OK.some((s) => !!one('[data-sc="' + s + '"][aria-pressed="true"]')), prefer: 'below', hint: 'أو «ملغي» · «استرجاع» · «فشل»' }),
      PICK('علّم الأوردرات اللي عايز تنقلها من المربع اللي في أول كل كارت.', ORD_BOX, { ready: () => !!one('[data-obulk-arch]') }),
      S('اضغط «نقل للأرشيف» في الشريط اللي ظهر.', () => one('[data-obulk-arch]'), { prefer: 'below' }),
      FORM('أكّد «نقل للأرشيف» — الموقع مابيتغيّرش، والأوردر في الأرشيف للعرض بس لحد ما تطلّعه.', { box: () => one('[data-arch-dlg]'),
        lost: 'لو ظهر «فيه أوردرات حالتها مش مسموح تدخل الأرشيف» — شيل الأوردرات دي من التحديد واضغط «نقل للأرشيف» تاني.' })] },
    'ord.unarchive': { title: 'إزاي أطلّع أوردر من الأرشيف', done: 'رجعوا «الأوردرات الحالية» ✓ — وبيتعدّلوا تاني عادي.', steps: [NAV('orders', 'الأوردرات'), ORD_ARCH,
      PICK('علّم الأوردرات اللي عايز تطلّعها من المربع اللي في أول كل كارت.', ORD_BOX, { ready: () => !!one('[data-obulk-unarch]') }),
      S('اضغط «طلّع من الأرشيف» — بيرجعوا «الأوردرات الحالية» على طول.', () => one('[data-obulk-unarch]'), { prefer: 'below' })] },
    // a maker's follow-up status (2026-11-29-maker-labels.md): his status button in his file, then «حالة المتابعة»
    'maker.label': { title: 'إزاي أحط حالة متابعة على مبتكر', done: 'اتحطت ✓ — بتبان على المبتكر في السجل وفي ملفه، ومالهاش دعوة بالموقع ولا بالأوردرات.', steps: [NAV('vendors', 'المبتكرين'), TAB('سجل المبتكرين'), makerSearch, makerRow,
      S('اضغط على حالة المبتكر جنب اسمه فوق في ملفه.', () => inDrawer('button.mstatus-btn[data-mstatus]'), { lost: 'تغيير حالة المتابعة محتاج صلاحية «تعديل المبتكرين».' }),
      S('اختار الحالة من تحت «حالة المتابعة» — أو «إضافة حالة جديدة».', () => one('[data-mstatus-label]:not([data-mstatus-label=""])') || one('[data-mstatus-add]'), { any: '[data-mstatus-label], [data-mstatus-add]', hint: 'أي حالة' }),
      FORM('اكتب ملحوظة للفريق لو عايز (اختياري) — واضغط زرار الحفظ.')] },
    // the subscriptions' ⋮ (2026-12-01-accounts-sheet.md decision 7)
    'sub.add': { title: 'إزاي أضيف اشتراك', done: 'اتسجل الاشتراك ✓ — بيظهر في «الاشتراكات» بميعاد تجديده، والتنبيه قبل ما يخلص.', steps: SUBS.concat([S('اضغط «+ إضافة اشتراك».', () => one('main [data-sub-add]'), { prefer: 'below' }),
      FORM('املا الحساب والمبلغ والتاريخ واسم الاشتراك وتاريخ التجديد — هقولك كل خانة — واضغط «حفظ».')]) },
    'sub.renew': { title: 'إزاي أجدّد اشتراك', done: 'اتجدد ✓ — دفعة جديدة في المصروفات بميعاد التجديد اللي بعده.', steps: SUBS.concat([subMenu(), S('اختار «جدّد».', itemOn(/^\s*جدّد\s*$/), { lost: 'الاشتراك ده متوقف أو «مدى الحياة» — مالوش «جدّد»: فعّله الأول من نفس القايمة.' }),
      FORM('بوب أب المصروف بيفتح متملّي بالاشتراك وميعاد التجديد الجاي — راجع المبلغ والحساب واضغط «حفظ».')]) },
    'sub.edit': { title: 'إزاي أعدّل اشتراك', done: 'اتحفظ ✓ — والسعر والباقة الجداد بيتطبّقوا من التجديد الجاي.', steps: SUBS.concat([subMenu(), S('اختار «تعديل».', itemOn(/^\s*تعديل\s*$/)),
      FORM('عدّل الاسم أو ميعاد التجديد أو النوع أو السعر بالدولار أو الباقة أو دورة التجديد — واضغط «احفظ».', { only: 'button' })]) },
    'sub.hold': { title: 'إزاي أعلّق اشتراك مؤقتًا', done: 'اتعلّق ✓ — مفيش تنبيه تجديد وهو معلّق، وبيرجع نشط لوحده في اليوم اللي اخترته.', steps: SUBS.concat([subMenu(), S('اختار «تعليق مؤقت».', itemOn('تعليق مؤقت'), { lost: 'الاشتراك ده مش شغّال — التعليق للاشتراك النشط بس.' }),
      FORM('اختار المدة (شهر · شهرين · …) أو «لحد تاريخ» — واضغط «علّق».', { only: 'button' })]) },
    'sub.pause': { title: 'إزاي أوقف اشتراك', done: 'اتوقف ✓ — مفيش تنبيه تجديد ومش محسوب في التكلفة السنوية؛ و«تراجع» في الرسالة اللي فوق لو غلطت.', steps: SUBS.concat([subMenu(),
      S('اختار «إيقاف الاشتراك» — بيتوقف على طول، ومن نفس القايمة «تفعيل الاشتراك» بيرجّعه.', itemOn('إيقاف الاشتراك'), { hint: 'الضغطة دي بتاعتك — أنا مش هضغط حاجة بدالك', lost: 'الاشتراك ده متوقف أو معلّق بالفعل — اختار اشتراك شغّال.' })]) },
    'sub.resume': { title: 'إزاي أرجّع اشتراك متوقف أو معلّق', done: 'رجع نشط ✓', steps: SUBS.concat([subMenu('اضغط «⋮» على الاشتراك المتوقف أو المعلّق.', subStopped),
      S('اختار «تفعيل الاشتراك» (أو «إنهاء التعليق») — بيرجع نشط على طول.', itemOn(/تفعيل الاشتراك|إنهاء التعليق/), { hint: 'الضغطة دي بتاعتك — أنا مش هضغط حاجة بدالك', lost: 'مفيش اشتراك متوقف أو معلّق — كلهم شغّالين.' })]) },
    'sub.cycle': { title: 'إزاي أغيّر دورة تجديد اشتراك', done: 'اتحفظت الدورة ✓ — ميعاد التجديد الجاي والتكلفة السنوية بيتحسبوا عليها.', steps: SUBS.concat([subMenu(), S('اختار «دورة التجديد».', itemOn('دورة التجديد')),
      FORM('اختار الدورة (شهري · سنوي · …) أو «مدة مخصصة» (كل كام يوم أو أسبوع أو شهر أو سنة) أو «مدى الحياة» — واضغط «احفظ».', { only: 'button' })]) },
    'sub.delete': { title: 'إزاي أمسح اشتراك', done: 'اتحذف ✓ — بيرجع من «المحذوفة» لو احتجته.', steps: SUBS.concat([subMenu(), S('اختار «حذف».', itemOn(/^\s*حذف\s*$/)),
      FORM('أكّد «احذف» — وعلّم «والغي دفعاته من المصروفات كمان» لو عايز الدفعات تتلغي معاه.', { only: 'button' })]) },
    // HR: a member's day by day (2026-11-12-hr-rebuild.md decision 11) and the salaries' «تعديل الأرقام» (2026-12-01-dec1-requests.md phase 6)
    'hr.log': { title: 'إزاي أشوف سجل حضور عضو يوم بيوم', done: 'كده شفت سجله ✓ — «كل الأعضاء» فوق بيرجّعك للجدول.', steps: [NAV('hr', 'الموارد البشرية'), TAB('الفريق والحضور'), SUBTAB('سجل الحضور والانصراف'), memberSearch,
      rowMenu('اضغط «⋮» على صف العضو.'), S('اختار «سجل العضو».', itemOn('سجل العضو')),
      LOOK('ده سجله يوم بيوم: الفترة من فوق (هذا الشهر لحد ما تختار)، وكروت أيام الحضور والساعات والأوفر تايم، والجدول بكل يوم — «تفاصيل» على اليوم بتوريك جلساته.',
        () => one('#pg-hr [data-hr-att-period]') || one('#pg-hr [data-hr-att-back]'))] },
    'hr.payedit': { title: 'إزاي أعدّل أرقام مرتب عضو', done: 'اتعدّلت ✓ — الصافي بيتحسب من الخانات، والتعديل متسجّل بالقيمة القديمة والجديدة.', steps: [NAV('hr', 'الموارد البشرية'), TAB('المرتبات'),
      rowMenu('اضغط «⋮» على صف العضو في جدول المرتبات.'),
      S('اختار «تعديل الأرقام».', itemOn('تعديل الأرقام'), { lost: 'المرتب ده اتحوّل أو الكشف اتقفل — «تعديل الأرقام» مقفول عليه (والمرتبات للي ليه صلاحيتها بس).' }),
      FORM('عدّل الرقم اللي عايزه (المرتب · البونص · الأوفر تايم · الإضافات · الخصومات · السلف) واضغط «حفظ» — ولو غيّرت المرتب أو البدلات هيسألك «للشهر ده بس» ولا «عام للموظف».',
        { only: 'button', primary: () => inTop('[data-hr-scope="month"]') })] },
    // the bell's «تعليم الكل كمقروء» (2026-11-24-bell-redesign.md decisions 21 and 22) — under the read list's three, for where he stands
    'bell.read': { title: 'إزاي أعلّم التنبيهات كمقروءة', done: 'اتعلّمت كمقروءة ✓ — في القسم (أو التاب) اللي كنت واقف عليه بس.', steps: [
      S('افتح الجرس من فوق.', () => one('.topbar .notif-btn'), { skip: () => !!one('.menu.notif'), prefer: 'below' }),
      S('اختار القسم من الجنب والتاب اللي عايزه («الكل» = القسم كله) — وبعدين اضغط زرار العرض «الكل» اللي فوق القايمة.', () => one('.menu.notif #ntf-read'),
        { lost: 'القسم ده مالوش «تعليم الكل كمقروء» — اختار قسم من أقسام التنبيهات اللي على الجنب.' }),
      S('اضغط «تعليم الكل كمقروء» — بيعلّم غير المقروء في المكان اللي إنت واقف عليه بس.', () => { const b = one('#ntf-readmenu [data-read-all]'); return b && !b.disabled ? b : null; },
        { lost: 'مفيش تنبيهات غير مقروءة هنا — كله مقروء ✓' })] },
    // deleting a chat message (Safwat 19 Dec — 2026-12-19-chat-delete.md): the message's own ⋮ in customer service's chat — the
    // admin's and cs.manage's; «مسح لدى الجميع» and «تحديد رسايل» sit in the same menu
    'cs.msg.delete': { title: 'إزاي أمسح رسالة من الشات', done: 'اتمسحت ✓ — «مسح من السيستم» بيشيلها من الشات عند الفريق بس؛ و«مسح لدى الجميع» (رسالتنا على رقم واتساب مربوط بالـ QR، في خلال يومين) بيمسحها من عند العميل كمان.', steps: [NAV('cs', 'خدمة العملاء'), TAB('الرسايل'),
      S('افتح المحادثة اللي فيها الرسالة.', () => one('main .cs-list .cv'), { any: 'main .cs-list .cv', skip: () => !!one(MSG_MORE) || !!one('main .cs-inbox.show-chat') }),
      S('اضغط «⋮» اللي جنب الرسالة.', () => one(MSG_MORE), { any: MSG_MORE, hint: 'أي رسالة في المحادثة', lost: 'الـ «⋮» اللي جنب الرسايل للأدمن ومديرين خدمة العملاء بس — ومش على التعليقات.' }),
      S('اختار «مسح من السيستم».', itemOn('مسح من السيستم'), { hint: 'أو «مسح لدى الجميع» لرسالة مننا لسه في وقتها، أو «تحديد رسايل» لأكتر من رسالة' }),
      FORM('اقرا التأكيد واضغط «مسح من السيستم» — الرسالة بتختفي من الشات عند كل الفريق ومش بترجع.', { only: 'button' })] },
    // the segments and the campaigns (Safwat 22 Dec — 2026-12-22-campaign-safety.md): one picker of customers, the wizard to its confirmation,
    // the stop, the switch, the number and «إعدادات منع الحظر» (the last three are the admin's — their buttons are his alone)
    'camp.add': { title: 'إزاي أعمل حملة واتساب', done: 'الحملة اتجدولت ✓ — صفحتها بتقولك اتبعتت لمين ومين ماستلمش وليه، و«إيقاف مؤقت» فيها في أي وقت.', steps: CAMPS.concat([
      S('اضغط «+ حملة جديدة».', NEWCAMP, { skip: () => wzStep() >= 0, prefer: 'below', lost: 'الحملات محتاجة صلاحية «إدارة خدمة العملاء».' }),
      TYPE('«العملاء»: اكتب «اسم الحملة» — للفريق بس.', atWz(0, '#wz-name'), { skip: () => wzStep() > 0, hint: 'اكتب وبعدين اخرج من الخانة' })]).concat(
      wzNum({ skip: () => wzStep() > 0 || !!one('[data-camp-chan]:not([data-camp-chan=""]), [data-camp-free="0"]') }), [
      S('اختار هتروح لمين: «شريحة محفوظة» أو «من صفحة العملاء» أو «شيت Excel».', atWz(0, '[data-wz-src="saved"]'), { any: '[data-wz-src]', skip: () => wzStep() > 0 || wzPicked() }),
      FORM('حدد العملاء من البوكس ده.', { box: () => (wzStep() === 0 ? one('[data-src-block]') : null), primary: () => one('[data-src-block] [data-pick-open], [data-src-block] label.btn'), done: () => wzPicked(), skip: () => wzStep() > 0 || wzPicked() }),
      LOOK('«مين مايستلمهاش؟»: «اختار عملاء تستبعدهم» بيفتح نفس البوب أب بعملاء الحملة بس، و«ماتبعتش للي عنده أوردر لسه ما استلموش» بيراجع كل واحد قبل رسالته.', atWz(0, '[data-camp-who-not]'), { skip: () => wzStep() > 0 }),
      wzNext(0, 'اضغط «التالي: الرسالة».'),
      S('«الرسالة»: الرقم على Meta — اختار القالب المعتمد.', atWz(1, '[data-wz-pick-template]'), { skip: () => wzStep() > 1 || (wzStep() === 1 && (!one('[data-wz-pick-template]') || !!one('#wz-text'))) }),
      TYPE('«الرسالة»: اكتب الكلام — {اسم_العميل} بيتملي باسم كل عميل، وسطر «إيقاف» بيتضاف لوحده.', atWz(1, '#wz-text'), { skip: () => wzStep() > 1 || !!one('#wz-text[disabled]'), hint: 'اكتب وبعدين اخرج من الخانة — و«ابعت رسالة تجربة» لرقمك الأول' }),
      wzNext(1, 'اضغط «التالي: الميعاد والحماية».'),
      LOOK('«الميعاد والحماية»: تبدأ أول ما تأكّد أو في ميعاد — والكارت ده بيقولك السرعة والراحات وهتاخد قد إيه.', atWz(2, '[data-camp-safety-card]'), { skip: () => wzStep() > 2 }),
      wzNext(2, 'اضغط «التالي: المراجعة».'),
      S('راجع كل حاجة وعلّم «راجعت العملاء والرسالة والميعاد».', atWz(3, '.csw-ok [role="checkbox"]'), { skip: () => !!one('.csw-ok [role="checkbox"][aria-checked="true"]') }),
      S('اضغط زرار الإرسال اللي تحت.', atWz(3, '[data-wz-next]:not([disabled])'), { lost: 'الزرار مقفول والسبب مكتوب فوقه — إرسال الحملات مقفول (الأدمن بيشغّله) أو لسه مفيش رقم للحملة. «حفظ كمسودة» فوق بيحتفظ بيها.' }),
      FORM('اقرا التأكيد (العدد والرقم والميعاد) واضغط الزرار.', { only: 'button' })]) },
    'camp.pause': { title: 'إزاي أوقف حملة', done: 'اتوقفت ✓ — مفيش رسالة تانية بتطلع منها، و«تكملة الإرسال» من نفس المكان بتكمّل للباقي.', steps: CAMPS.concat([
      S('اضغط على الحملة الشغّالة.', () => all('main [data-camp-open]').find((b) => /شغالة|مجدولة/.test(rowOf(b).textContent || '')) || one('main [data-camp-open]'), { any: 'main [data-camp-open]', skip: () => !!one('[data-camp-detail]') }),
      S('اضغط «إيقاف مؤقت» — بتقف على طول.', () => one('main [data-camp-pause]'), { hint: 'الضغطة دي بتاعتك — أنا مش هضغط حاجة بدالك', lost: 'الحملة دي مش شغّالة ولا مجدولة — ارجع بـ «كل الحملات» واختار واحدة شغّالة.' })]) },
    'camp.live': { title: 'إزاي أشغّل أو أقفل إرسال الحملات', done: 'اتغيّر ✓ — وهو مقفول أي حملة شغّالة بتقف مكانها وبتكمّل لما تشغّله.', steps: CAMPS.concat([
      S('اضغط المفتاح اللي في كارت «إرسال الحملات».', () => { const e = one('#camp-live'); return e ? e.closest('button, [role="switch"]') || e : null; }, { prefer: 'below', lost: 'المفتاح ده للأدمن بس — غيره بيشوف حالته.' }),
      FORM('اقرا اللي هيحصل وأكّد.', { only: 'button' })]) },
    'camp.number': { title: 'إزاي أختار الرقم اللي الحملة بتطلع منه', done: 'خلاص ✓ — الحملة هتطلع من الرقم ده أول ما تأكّدها. والأحسن رقم لوحده للحملات: لو اتحظر، رقم خدمة العملاء يفضل شغّال.', steps: CAMPS.concat([
      S('اضغط «+ حملة جديدة».', NEWCAMP, { skip: () => wzStep() >= 0, prefer: 'below', lost: 'الحملات محتاجة صلاحية «إدارة خدمة العملاء».' })],
      wzNum({ lost: 'مفيش رقم تقدر تختاره هنا — لو إنت مش الأدمن، هو اللي بيحط «الحملات» على رقم الأول؛ ولو الحملة على خطوة تانية ارجع لـ «العملاء».' })) },
    'camp.safety': { title: 'إزاي أغيّر إعدادات منع الحظر', done: 'اتحفظت ✓ — بتمشي على كل الحملات من دلوقتي. ومفيش إعداد بيمنع الحظر 100% على رقم بالـ QR.', steps: CAMPS.concat([
      S('اضغط «إعدادات منع الحظر».', () => one('main [data-safe-open]'), { prefer: 'below' }),
      FORM('غيّر السرعة أو الراحات أو الحد في الساعة واليوم أو المواعيد — واضغط «حفظ الإعدادات».', { only: 'button', hint: 'الأدمن بيعدّل، وباقي الفريق بيشوف الأرقام' })]) },
    'seg.add': { title: 'إزاي أعمل شريحة عملاء', done: 'اتعملت الشريحة ✓ — قايمة ثابتة باللي علّمتهم، وبتختارها وإنت بتعمل حملة. «تعديل العملاء والاسم» بيفتح نفس البوب أب.', steps: [NAV('cs', 'خدمة العملاء'), TAB('شرايح العملاء'),
      S('اضغط «+ شريحة جديدة».', () => one('main [data-seg-new]'), { prefer: 'below', lost: 'إضافة الشرايح محتاجة صلاحية «إدارة خدمة العملاء».' }),
      TYPE('اكتب «اسم الشريحة» فوق.', () => inTop('#cpk-name'), { hint: 'اكتب الاسم وبعدين اخرج من الخانة' }),
      PICK('علّم العملاء اللي عايزهم — بالبحث أو «فلتر»، و«حدد الكل» بيعلّم كل اللي ظاهرين.', '.modal [data-cpk-row] [role="checkbox"]'),
      S('اضغط «اعمل الشريحة».', () => inTop('[data-cpk-ok]'), { wait: () => !one('.modal [data-camp-picker="segment"]'), waitText: 'بنحفظ…' })] },
    // a custom report (2026-12-01-dec1-requests.md phase 4): «تخصيص التقارير» › «+ تقرير مخصص»
    'report.custom': { title: 'إزاي أعمل تقرير مخصص', done: 'اتحفظ التقرير ✓ — بيظهر في تاب عنصره وفي الصفحة اللي عملته منها، ومن نفس البوب أب يبقى «تقرير ذكي» يتبعت في ميعاد.', steps: [NAV('reports', 'التقارير'),
      S('اضغط «تخصيص التقارير».', () => one('main [data-pn-custom]'), { prefer: 'below', lost: 'زرار «تخصيص التقارير» فوق التقرير — لو مش ظاهر استنى الصفحة تحمّل.' }),
      S('اضغط «+ تقرير مخصص».', () => inTop('[data-rep-new]')),
      FORM('اختار العنصر (الأوردرات · المبتكرين · العملاء …) ونوع البيانات والوضع — الاسم بيتكتب لوحده — والشكل ومين يشوفه، واضغط «حفظ التقرير».')] },
    // a WhatsApp number (2026-12-03-wa-numbers.md / 2026-12-05-wa-three-kinds.md) — the admin's, in «الربط بالمنصات»
    'add.wa': { title: 'إزاي أضيف رقم واتساب', done: 'اتضاف الرقم ✓ — «ربط دلوقتي»، أو «ربط» على كارته بعدين: الاتنين بيسألوك على Meta ولا بالـ QR.', steps: INTEG.concat([
      S('افتح تاب «واتساب».', () => one('[data-itabs] [role="tab"]', 'واتساب'), { skip: () => !!one('#pg-settings [data-wa-add]'), prefer: 'below' }),
      S('اضغط «+ رقم واتساب».', () => one('#pg-settings [data-wa-add]'), { prefer: 'below' }),
      FORM('اختار الرقم ده لمين (العملاء · المبتكرين · الفريق) واكتب اسمه لو عايز — واضغط «إضافة الرقم».', { box: waAddBox })]) },
    // 0320's Part D (28 Dec — the five tours its notes wrote and its diff never coded) and 0322's own: the weekly report from the alerts'
    // elements, its recipients, its WhatsApp line, reading it in the bell, and stopping it — the words are the notes' own, the anchors are
    // the hooks those two packages added. A popup ends its tour (the member fills it and presses its own button).
    'report.build': { title: 'إزاي أعمل تقرير أسبوعي من التنبيهات', done: 'كده عندك تقرير أسبوعي من عناصر التنبيهات نفسها — بيتبني مرة في الأسبوع على السيرفر، ومش بيلف على حاجة كل دقيقة.', steps: NOTIF.concat([
      S('اختار القسم اللي التقرير يظهر تحته، ودوس «تنبيه» جنبه.', () => one('[data-nr-add]'), { any: '[data-nr-add]', lost: 'مفيش قسم فرعي؟ اعمل واحد الأول من زرار «قسم فرعي» في القسم الكبير، وبعدها «تنبيه».' }),
      TYPE('اكتب اسم التقرير — ده اللي هيبان في أول رسالة واتساب.', () => inTop('#nr-name'), { lost: 'الاسم لحد ٨٠ حرف، من غير < >.' }),
      LOOK('في «تفاصيل التنبيه» اختار أول عنصر: العنصر › النوع › الوضع — يعني إيه اللي التقرير يجمعه.', nrSec('what'), { lost: 'لو العنصر مش ظاهر، يبقى التقرير في قسم «المساعدين» — العناصر هناك «الذكاء الاصطناعي» بس. غيّر القسم.' }),
      LOOK('عايز عناصر تانية في نفس التقرير؟ دوس «عنصر تاني» وكرّر — لحد ٥ عناصر غير الأول.', () => inTop('[data-nr-cond-add]'), { lost: 'أكتر من ٥ مينفعش — ده حد السيستم. اعمل تقرير تاني للأربعة الزيادة.' }),
      S('في «الطريقة والأهمية» اختار «تقرير» — مش «فردي».', () => inTop('[data-nr-mode-pick="report"]'), { skip: () => !!inTop('[data-nr-mode-pick="report"][aria-checked="true"]'), lost: '«تقرير» بيخلي كل العناصر في رسالة واحدة بجدول. لو مش لاقيها، يبقى العنصر «العملاء» — ده فردي بس.' }),
      LOOK('في «وقت الإرسال» اختار «ميعاد محدد» وحط الساعة — ٩:٠٠ ص مثلًا.', nrSec('when'), { lost: '«لحظي» مش متاح للتقرير — التقرير ميعاد، مش حدث.' }),
      LOOK('في «مرات التكرار» اختار «أسبوعيًا».', nrSec('repeat'), { lost: 'لو مش لاقي «أسبوعيًا»، دوّر في القايمة — هي التالتة بعد ٢٤ و٤٨ ساعة.' }),
      LOOK('في «تفاصيل الإرسال» علّم «الجرس» و«واتساب».', nrSec('send'), { lost: '«واتساب» بيظهر بعد ما المفتاح العام يتفتح — شوف شرح «إزاي أوصّل التقرير على واتساب».' }),
      FORM('راجع التقرير ودوس «حفظ» — لو قال «اختار الوضع»: ناقص عنصر أو نوع، ارجع للعنصر الأول.', { only: 'button' })]) },
    'report.who': { title: 'إزاي أختار مين يوصله: أعضاء بعينهم ولا الدور', done: '«لكل عضو» معناه كل واحد يشوف اللي يخصه هو؛ «لكل دور» معناه الفريق كله يشوف نفس الصورة. اختار على حسب اللي محتاجه.', steps: NOTIF.concat([
      S('افتح التقرير من الشجرة: «⋮» على صفه.', inRep('button[aria-label="إجراءات"]'), { any: NR_MENU, lost: 'مش لاقي التقرير؟ دوّر في تاب «تفاصيل التنبيهات» — هو اللي عليه علامة «تقرير».' }),
      S('اختار «تعديل».', item('تعديل')),
      LOOK('في «تفاصيل الإرسال» تحت «المستلم» فيه «أعضاء بعينهم»: اختار الناس اللي عايزهم — أو سيبها فاضية وخلي الأدوار هي اللي تختار.', () => inTop('[data-nr-users]'), { lost: 'الأعضاء الموقوفين مش بيوصلهم حاجة، حتى لو مختارهم.' }),
      LOOK('تحتها اختار: «كل واحد يشوف شغله» ولا «الدور كله يشوف نفس الحاجة».', () => inTop('[data-nr-scope]'), { lost: '«الدور كله» بيبعت نفس المحتوى لكل اللي في الدور — استخدمها لما تكون عايز صورة واحدة للفريق.' }),
      LOOK('اختار المستوى: الكل، المديرين، ولا الموظفين.', () => inTop('[data-nr-audience]'), { lost: '«الإدارة» بيوصلها دايمًا لو هي في المستلم.' }),
      FORM('دوس «حفظ». لو قال إن العضو عنده تقرير تاني في نفس اليوم: ده تحذير مش خطأ، هيوصله الاتنين.', { only: 'button' })]) },
    'report.whatsapp': { title: 'إزاي أوصّل التقرير على واتساب', done: 'التقرير بيوصل واتساب من رقم الفريق، والجرس بيفضل فيه نسخة كاملة. لو الرقم مش مربوط، مفيش رسالة — والجرس بيقولك السبب. وبعد الإضافة: «الإعدادات › التنبيهات › عام» وفيه شغّل «إرسال التنبيهات بواتساب»، ولو على Meta اكتب اسم القالب المعتمد، واتأكد إن كل عضو عنده موبايل في ملفه — عضو من غير موبايل بيوصله الجرس بس.', steps: INTEG.concat([
      S('افتح تاب «واتساب».', () => one('[data-itabs] [role="tab"]', 'واتساب'), { skip: () => !!one('#pg-settings [data-wa-add]'), prefer: 'below' }),
      S('دوس «+ رقم واتساب».', () => one('#pg-settings [data-wa-add]'), { prefer: 'below' }),
      FORM('«الرقم ده لمين؟» = «الفريق» (تنبيهات الأعضاء بتطلع منه، مش من رقم العملاء)، و«بيشتغل في إيه؟» لازم فيه التنبيهات — واضغط «إضافة الرقم». وبعدها الربط: بالـ QR من موبايل الرقم (مجاني)، أو على Meta (رسمي، بقالب معتمد).', { box: waAddBox })]) },
    'report.read': { title: 'إزاي أقرا التقرير اللي وصل', done: 'التقرير اللي في الجرس هو الأصل — فيه كل السطور، حتى اللي اتقصّت من رسالة الواتساب.', steps: [
      S('افتح الجرس من فوق.', () => one('.topbar .notif-btn'), { skip: () => !!one('.menu.notif'), prefer: 'below', lost: 'مش لاقي الجرس — يمكن الشاشة صغيرة والزرار جوه «المزيد».' }),
      S('افتح «تقرير الأسبوع» (أو الاسم اللي اتكتب له) — لو مش قدامك اختار قسمه من الجنب.', () => one('.menu.notif .ntf-item', 'تقرير'), { any: '.menu.notif .ntf-item', skip: () => !!one('[data-alert-report]'), hint: 'اسمه هو الاسم اللي اتكتب في التنبيهات', lost: 'مفيش تقرير النهاردة؟ التقرير بيوصل يوم واحد في الأسبوع. لو فات ومش لاقيه، دوّر في «الكل».' }),
      LOOK('هتلاقي جدول: العنصر، التنبيه، التفاصيل، صاحبه — والشرايح اللي فوق بتفلتر بعنصر واحد.', () => one('[data-alert-report]'), { lost: 'لو الجدول فاضي، يبقى الأسبوع ده مفيهوش حاجة عندك — وده كويس.' }),
      LOOK('دوس على أي صف يفتح حاجته — أوردر، محادثة، منتج.', () => one('[data-ar-row]'), { lost: 'الصف مش بيفتح؟ يبقى الحاجة اتشالت. التقرير صورة وقت ما اتكتب.' }),
      LOOK('«مشاركة / تحميل» بتبعت الجدول زي ما هو — الأسماء والسطور بس، مفيش تليفون ولا عنوان.', () => inTop('[data-ap-act="share"]') || inTop('[data-share]'))] },
    'report.off': { title: 'إزاي أوقف التقرير أو أغيّر ميعاده', done: 'تغيير الاسم أو المستلم مش بيبعت الأسبوع تاني — بس تغيير العناصر أو الميعاد بيبدأ حساب جديد. وعايز تشوفه قبل ما يبعت؟ «شغّل المحرك دلوقتي (تجربة)» في «عام» بيوريك التقرير من غير ما يتبعت.', steps: NOTIF.concat([
      LOOK('جنب التقرير في الشجرة فيه مفتاح «شغّال» — اقفله وهو مش هيبعت تاني، وإعداداته بتفضل زي ما هي. عايز الميعاد بس؟ سيبه وكمّل.', inRep('[role="switch"], input[type="checkbox"]'), { lost: 'المفتاح مش ظاهر؟ افتح «⋮» › «تعديل» وشيل علامة «مفعّل».' }),
      S('عايز تغيّر اليوم أو الساعة؟ دوس «⋮» على صفه.', inRep('button[aria-label="إجراءات"]'), { any: NR_MENU }),
      S('اختار «تعديل».', item('تعديل')),
      LOOK('في «وقت الإرسال» غيّر الساعة.', nrSec('when')),
      LOOK('وفي «مرات التكرار» كل قد إيه يتبعت.', nrSec('repeat')),
      FORM('دوس «حفظ» — تغيير الوقت بيعيد حساب الأسبوع من جديد، مش هيبعت مرتين.', { only: 'button' })]) },
    // 0322 (28 Dec): the legal assistant's walk — the notes' own words («اسألني عن القانون المصري … هجاوب من مكتبة مصادر، وأقولك مصدري»)
    'legal.ask': { title: 'إزاي أسأل المساعد القانوني وأشوف مصدره', done: 'الإجابة بتيجي من مكتبة المصادر: الجواب في سطر، وبعده بلوك «المصدر» باسمه ورابطه وتاريخ قراءته، وآخر سطر «أنا مش بديل عن محاسب أو محامي». ولو المكتبة مفيهاش مصدر، بيقول كده ومابيخمّنش.', steps: [NAV('ai', 'الذكاء الاصطناعي'),
      Object.assign(TAB('الشؤون القانونية'), { lost: 'المساعد ده مش ظاهر ليك — مين يشتغل معاه بيحدده الأدمن من إعدادات المساعد.' }),
      TYPE('اكتب سؤالك القانوني في الخانة — مثال: «حد التسجيل في القيمة المضافة كام؟».', () => one('#mk-ask'), { hint: 'سؤال واحد في المرة — والمصدر بيظهر مع الإجابة' }),
      S('دوس «ابعت» — الإجابة بتيجي ومعاها بلوك «المصدر».', () => one('[data-mk-ask]'), { prefer: 'below', lost: 'زرار «ابعت» جنب خانة الكتابة — شكله سهم.' })] },
    // SF-022 — the store panel's cycle in one tour: a draft, seeing it before anyone, then publishing it. The document
    // opened here is «التواصل» (the first one on the page), and every step's thing is a control the page itself draws.
    'shop.doc': { title: 'إزاي أعدّل حاجة على الموقع وأنشرها', done: 'كده خلصت — التعديل بقى على الموقع، والنسخة القديمة في التاريخ وبترجع بضغطة.', steps: [
      NAV('shop', 'المتجر الإلكتروني'),
      TAB('الوصول للعميل'),
      S('افتح «التواصل» — واتساب · تليفون · إيميل · المواعيد.', () => one('[data-shop-open="contact"]'), { prefer: 'below' }),
      TYPE('غيّر الرقم أو المواعيد في خانتها — «مشترك» للخانتين اللي في اللغتين، وكل لغة خاناتها لوحدها.', () => one('[data-field="whatsapp"]'), { hint: 'اللي هيتغير بيتكتب تحت الفورم قبل النشر' }),
      S('دوس «احفظ كمسودة» — التعديل بيتسجّل من غير ما يبان لحد.', () => one('[data-doc-save]'), { only: 'button' }),
      LOOK('السطر الأصفر بيقول إيه اللي هيتغير على الموقع — من غير ما تنشر.', () => one('[data-doc-diff]')),
      S('دوس «انشر» — الموقع بيتغيّر في نفس اللحظة، والنشر بيتسجّل في التاريخ.', () => one('[data-doc-publish]'), { only: 'button' })] },
    'shop.collections': { title: 'إزاي أعمل مجموعة تظهر لوحدها على الموقع', done: 'كده خلصت — المجموعة بقت في القوايم والموقع، وعددها اللي على الشاشة هو اللي على الصفحة.', steps: [
      NAV('shop', 'المتجر الإلكتروني'),
      TAB('المحتوى'),
      S('افتح «المجموعات» — كل مجموعة، بقاعدة كانت أو بالإيد.', () => one('[data-shop-open="collections"]'), { prefer: 'below' }),
      LOOK('العدد اللي جنب كل مجموعة بيتحسب دلوقتي من نفس دالة المجموعة — نفس الرقم اللي هتشوفه على الصفحة، مش رقم مخزّن.', () => one('[data-coll-count]')),
      S('«اقفلها» بتشيلها من القوايم والموقع، والمجموعة نفسها بتفضل زي ما هي.', () => one('[data-coll-toggle]'), { only: 'button' })] },
    'shop.templates': { title: 'إزاي تغيّر شكل قسم أو منتج من غير ما تلمس الباقي', done: 'كده خلصت — الاستثناء اتحفظ، والباقي لسه بياخد اللي فوقه.', steps: [
      NAV('shop', 'المتجر الإلكتروني'),
      TAB('المحتوى'),
      S('افتح «الشكل» — الافتراضي فوق، والاستثناءات تحته.', () => one('[data-shop-open="templates"]'), { prefer: 'below' }),
      LOOK('الخانة اللي مش مكتوبة في الاستثناء بتاخد اللي فوقها: اكتب في اللي انت عايزه بس، وسيب الباقي على «زي الافتراضي».', () => one('[data-tpl-said]')),
      S('«امسح» بتشيل الاستثناء كله — مش بتخزّنه كنسخة من الافتراضي.', () => one('[data-tpl-clear]'), { only: 'button' })] },
    'report': { title: 'إزاي أطلع تقرير', steps: [NAV('reports', 'التقارير'), S('اختار التاب اللي عايزه (الأوردرات · المبتكرين · الحسابات …).', () => one('main [role="tablist"]')),
      S('اختار الفترة من فوق — هذا الشهر · الشهر اللي فات · فترة من الكاليندر.', () => one('main [data-rp-btn], main .rp-btn, main [aria-haspopup="dialog"]'), { lost: 'زرار الفترة فوق التقرير — لو مش ظاهر استنى التقرير يحمّل.' }),
      FILL('اختار الفترة واضغط «تطبيق» — والجداول فيها «بحث» و«فلتر» و«مشاركة / تحميل».', () => top() || one('main'), { hint: 'وتقدر تقول للمساعد «تقرير …» ويجهزهولك' })] } };
  // phase 5: the settings' suggestions as the settings page splits them — its tabs, its cards, the same names in the same order
  // (tests/e2e/dec1-phase5.spec.mjs reads the page and compares)
  const SETTINGS = [
    ['الشركة والفريق', [['general', 'عام', ['set.general']], ['team', 'الفريق والصلاحيات', ['add.role', 'edit.role', 'delete.role', 'edit.teammate']],
      ['hr', 'الموارد البشرية', ['set.hr', 'add.holiday', 'add.leave', 'add.schedule']], ['docs', 'الأوراق الرسمية', ['add.doc']], ['brand', 'الهوية البصرية', ['set.brand']]]],
    ['الربط والأدوات', [['integrations', 'الربط بالمنصات', ['add.integration', 'edit.integration', 'delete.integration', 'add.wa', 'report.whatsapp', 'content.gsc']],
      ['ai', 'تعليمات الذكاء الاصطناعي', ['edit.ai', 'set.video', 'set.images', 'set.aiRules', 'set.agent', 'set.photos', 'add.kb', 'delete.ai']], ['quick', 'الإجراءات السريعة', ['add.quick', 'edit.quick', 'delete.quick']]]],
    ['التشغيل', [['makers', 'إعدادات المبتكرين', ['set.makers', 'add.deposit', 'delete.deposit']], ['inventory', 'المخزن', ['set.inventory']],
      ['notifications', 'التنبيهات', ['add.alert', 'edit.alert', 'delete.alert', 'report.build', 'report.who', 'report.off', 'set.waDefault', 'set.quiet', 'set.bell']], ['lists', 'القوائم والحالات', ['add.list', 'edit.list', 'delete.list']], ['payments', 'الحسابات والدفع', ['set.payments']],
      ['autoreply', 'الرد الآلي', ['set.autoreply', 'ar.quick']]]],
    ['الأمان والبيانات', [['security', 'الأمان', ['set.security']], ['activity', 'سجل النشاط', ['set.activity']], ['data', 'البيانات', ['set.data', 'wipe.data']]]]];
  const SEC_OF = {}; SETTINGS.forEach(([g, L]) => L.forEach(([sec, name, ids]) => ids.forEach((id) => { SEC_OF[id] = { sec, name, group: g }; })));
  // the section's own tab a tour works in (the page's ids: the team's, the AI's, the data's)
  const SUB_OF = { 'add.role': 'roles', 'edit.role': 'roles', 'delete.role': 'roles', 'edit.teammate': 'members', 'edit.ai': 'prov', 'set.video': 'vid', 'set.images': 'img', 'set.aiRules': 'img', 'set.agent': 'agents', 'set.photos': 'agents', 'add.kb': 'agents', 'delete.ai': 'agents',
    'set.data': 'export', 'wipe.data': 'danger', 'ar.quick': 'quick', 'add.wa': 'wa', 'report.whatsapp': 'wa' };
  const isAdmin = () => { const D = w.IBDirectory; const me = D && D.me ? D.me() : null; return !!me && me.role_id === 'admin' && me.status !== 'inactive'; };
  // who may do a tour: the settings are the admin's; the quick actions every member's (his own, his role's) — anything else, the page's own rights
  // a place in the settings (2026-12-06-teacher-everything.md decision 4) is the admin's like its tours
  const placeAdmin = (id) => { const M = w.IBTeachMap; const e = M && M.get ? M.get(String(id).slice(6).replace(/\/all$/, '')) : null; return !!(e && e.admin); };
  const needOf = (id) => (/^place:/.test(String(id || '')) ? (placeAdmin(id) ? 'admin' : '') : SEC_OF[id] && SEC_OF[id].sec !== 'quick' ? 'admin' : '');
  const may = (id) => needOf(id) !== 'admin' || isAdmin();
  const settingsMap = () => SETTINGS.map(([group, L]) => ({ group, sections: L.map(([id, name, tours]) => ({ id, name, tours: tours.slice() })) }));
  // the place of a settings tour: its section (and the section's tab), and the first thing the tour rings there
  const QUICK_PLACE = { 'add.quick': () => one('#pg-settings [data-qa-new]'), 'edit.quick': () => one('#pg-settings [data-qa-more]') || secCard('الإجراءات السريعة'), 'delete.quick': () => one('#pg-settings [data-qa-more]') || secCard('الإجراءات السريعة') };
  function placeOf(id) {
    const P = SEC_OF[id]; const T = TOURS[id]; if (!P || !T) return null;
    if (P.sec === 'quick' && !isAdmin()) return { sec: '', sub: '', label: 'إجراءات سريعة', find: () => one('[data-quick]') }; // a member's: the header's own button
    const find = QUICK_PLACE[id] || (() => { for (const st of T.steps) { let sk = false; try { sk = !!(st.skip && st.skip()); } catch (e) { sk = false; } if (sk) continue; if (st.form || st.pick) return null;
      let x = null; try { x = st.find ? st.find() : null; } catch (e) { x = null; } return x ? x.el || x : null; } return null; });
    return { sec: P.sec, sub: SUB_OF[id] || '', label: 'الإعدادات › ' + P.name, find };
  }
  // the settings' words in a «إزاي…» — a section's tour before the general guides
  const SET_SAID = [['add.holiday', /عطله|عطلات/], ['add.leave', /(نوع|انواع) (ال)?اجاز/], ['add.schedule', /وقت (ال)?عمل (ال)?مخصص|اوقات (ال)?عمل (ال)?مخصص/],
    ['add.doc', /(ورقه|اوراق) (ال)?رسمي|سجل تجاري|بطاقه ضريبي/], ['wipe.data', /منطقه (ال)?خطر|امسح كل حاجه|(امسح|مسح|احذف|اصفر|تصفير) (كل )?(ال)?(بيانات|داتا)/],
    ['set.data', /اصدر|تصدير|استورد|استيراد|نسخه كامله|backup|(قالب|قوالب) (ال)?استيراد/], ['set.activity', /سجل (ال)?نشاط/],
    ['set.security', /قفل (ال)?دخول|(ال)?تحقق بخطوتين|(ال)?جلسات|انتهاء (ال)?جلسه|اعدادات (ال)?امان|سياسات (ال)?شركه/],
    ['set.payments', /حسابات (ال)?شركه|دوريه (ال)?تحويل|كشف (ال)?حساب|(ال)?فاتوره|اعدادات (ال)?(حسابات|دفع)|مستحقات (ال)?مبتكرين/],
    ['set.inventory', /(ال)?سحب (ال)?تلقائي|اعدادات (ال)?مخزن|اماكن (ال)?مخزن/],
    ['set.autoreply', /(اعدادات|اظبط|ظبط|اشغل|شغل|تشغيل|اقفل|قفل|اوقف|وقف|ايقاف|مواعيد) (ال)?رد (ال)?الي|(ال)?رد (ال)?الي (شغال|مقفول|متوقف)/],
    ['set.makers', /قواعد (ال)?تنفيذ|(ال)?حد (ال)?اقصي (لل|ل)?تنفيذ|قواعد (ال)?تاخير|مده (ال)?تصنيع|(ال)?خصم (ال)?وهمي|اعدادات (ال)?مبتكرين/],
    ['set.brand', /(ال)?هويه (ال)?بصريه|(^|\s)(ال)?لوجو(\s|$)|الوان (ال)?(موقع|سيستم|براند)|(^|\s)(ال)?خطوط(\s|$)|favicon|شاشه (ال)?تحميل/],
    ['set.hr', /يوم (ال)?صرف|ايام (ال)?شغل|ساعات (ال)?عمل|مدير(ي)? (ال)?(دور|ادوار)|قواعد (ال)?تقييم|اعدادات (ال)?موارد/],
    ['set.general', /بدايه (ال)?اسبوع|(تنسيق|نظام) (ال)?(وقت|تاريخ)|(اسم|بيانات) (ال)?شركه|(ال)?اعدادات (ال)?عامه/], ['set.quiet', /(ساعات|وقت) (ال)?هدوء/], ['set.bell', /(ترتيب|ارتب|رتب) (ال)?(اقسام )?(ال)?(جرس|اشعارات|تنبيهات)|واجهه (ال)?(تنبيهات|اشعارات|جرس)/],
    ['edit.teammate', /(دور|مستوي|صلاحيات) (ال)?(عضو|موظف)|صلاحيات مخصصه/],
    ['add.kb', /(اضيف|ضيف|اضف|اعمل|اكتب) (قاعده|سكيل)|(قاعده|سكيل) (جديده? )?(ل|لل)(ال)?مساعد/],
    ['set.photos', /(اجهز|جهز|تجهيز|نجهز) (ال)?صور (ال)?منتجات|(ال)?صور (ال)?منتجات (لل|ل|عشان )(ال)?بحث/], // 2026-12-23-product-photo-search.md
    ['set.images', /(اداه|ادوات) (ال)?صور (ال)?(كامبين|بوست|بوستات|كاروسيل)|(ال)?صور (ال)?افتراضي|افتراضي (ال)?(بوست|بوستات|كاروسيل)|(اعدادات|اظبط|ظبط) (ادوات )?(ال)?صور (ال)?كامبين|(منصه|موديل) (ال)?صور (ال)?(منتجات|افتراضي)|افتراضي (ل)?صور (ال)?منتجات/], // phase ي2 · 2026-12-23-ai-models-live.md decision 11
    ['set.video', /(اداه|ادوات) (ال)?(فيديو|توليد)|(ال)?فيديو (ال)?افتراضي|افتراضي (ال)?(كامبين|كامبينات|فيديو)|اختبار (ال)?ربط (ال)?(فيديو|اداه|ادوات)|سقف (ال)?(كريدت )?(ال)?فيديو|(اعدادات|اظبط|ظبط) (ال)?فيديو/], // ز2 decision 49
    ['set.aiRules', /(تعليمات|قواعد) (ال)?(صور|فيديو|محتوي)|قواعد (ال)?لقطات|اسلوب (ال)?كتابه/],
    ['set.agent', /(اعدل|عدل|تعديل|اغير|غير) (في )?(ال)?مساعد|صلاحيه (ال)?طلبات|مخ (ال)?مساعد|مده (تخزين )?(ال)?محادثات/],
    ['edit.ai', /(مصدر|مصادر) (ال)?ذكاء|مزود|موديل/]];
  const DEL_WORD = /امسح|مسح|احذف|حذف|اشيل|شيل/;
  function settingSaid(t) {
    if (/عربون/.test(t) && /قاعد|سياس/.test(t)) return DEL_WORD.test(t) ? 'delete.deposit' : 'add.deposit';
    const x = SET_SAID.find(([, re]) => re.test(t)); return x ? x[0] : '';
  }
  // «إزاي…» about several products at once (Safwat 29 Nov — the bulk bar's tours): a group word and the action, before the one-product guides
  const GROUP = /(مجموعه|كذا|كام|عده|اكتر من|جماعي|بالجمله|bulk|كل المنتجات|منتجات كتير|المنتجات المحدده)/;
  const BULKS = [['bulk.draft', /مسوده|draft/], ['bulk.pending', /انتظار المراجعه|pending/], ['bulk.delete', /امسح|مسح|احذف|حذف|delete|مهملات/], ['bulk.publish', /انشر|نشر|publish/],
    ['bulk.price', /سعر|اسعار|price/], ['bulk.stock', /مخزون|كميه|stock/], ['bulk.brand', /براند|brand/], ['bulk.maker', /مبتكر|vendor|maker/], ['bulk.category', /قسم|اقسام|category/],
    ['bulk.edit', /عدل|تعديل|غير|edit|منتج/]];
  const EXTRA = [['approve.withdraw', /(وافق|اوافق|موافق|approve).*(طلب )?(ال)?سحب|(طلب )?(ال)?سحب.*(وافق|اوافق|موافق)/], ['reject.withdraw', /(ارفض|رفض|reject).*(طلب )?(ال)?سحب|(طلب )?(ال)?سحب.*(ارفض|رفض)/],
    ['report', /(اطلع|اعمل|اشوف|اجيب|اطبع)? ?تقرير|report/]];
  const HOW = /(^|\s)(ازاي|إزاي|ازي|ازاى|how)(\s|$)/;
  // «الرد الآلي»'s words (phase 2 — after the settings' own: «اشغل / اوقف الرد الآلي» is its master switch): a word of the auto-reply
  // itself first — «رد ذكي» · «استفسار ذكي» · «الرد الآلي» · «واتساب» (a «طلب ذكي» alone is the assistants' «إضافة طلب ذكي», and «قسم
  // فرعي» alone the products' category) — then the action
  // («واتساب» with a reply word only — «رقم واتساب» is the settings' own, phase 2b)
  const AR_CTX = /(ال)?رد (ال)?الي|ردود (ذكيه|اليه|الي)|رد ذكي|رد تلقائي|ردود تلقائيه|استفسار(ات)? ذكي|واتساب (يرد|بيرد|ترد|رد)|auto ?repl/;
  const AR_ON = /(اشغل|شغل|تشغيل|اوقف|وقف|ايقاف|فعل|افعل|turn on|turn off|enable|disable)/;
  function arSaid(t) {
    if (/رد(ود)? سريع|quick repl/.test(t)) return 'ar.quick';
    if (/(جرب|اجرب|تجربه) (ال)?محادثه/.test(t)) return 'ar.try';
    if (/(ال)?سيستم (ات)?علم|اتعلمه|اللي اتعلمه/.test(t)) return 'ar.learn';
    if (!AR_CTX.test(t)) return '';
    if (/قسم فرعي|اقسام فرعيه/.test(t)) return 'ar.sub';
    if (/(انقل|نقل|احرك|حرك|move)/.test(t)) return 'ar.move';
    if (AR_ON.test(t)) return /(كذا|اكتر من|مجموعه|جماعي|كل (ال)?(ردود|استفسارات|طلبات))/.test(t) ? 'ar.bulk' : 'ar.toggle';
    if (DEL_WORD.test(t) || /delete|remove/.test(t)) return 'ar.delete';
    if (/(اعدل|عدل|تعديل|اغير|غير|edit|change)/.test(t)) return 'ar.edit';
    if (/استفسار/.test(t)) return 'ar.add.ask';
    if (/طلب/.test(t)) return 'ar.add.req';
    return 'ar.add.reply';
  }
  // phase 2b: what came after the first tours — a word of its own first (a quick filter, the archive, a follow-up status, a subscription,
  // a member's day by day, a salary's numbers, a WhatsApp number, «مقروء», a custom report), then the action; before the extra three
  // («اعمل تقرير مخصص» is not «اطلع تقرير»)
  const EDIT_W = /(اعدل|عدل|تعديل|اغير|غير|edit|change)/;
  // «البائع الذكي» (S2): the store's seller and what he says — never how he is turned on, his voice or his line in the store
  const SELLER_Q = /(^|\s)(ال|لل|ل|ب)?با[ئي]ع(\s|$)|seller/; const SELLER_W = /كلام|رساله|رسايل|ترحيب|مناسب(ه|ات|تين)|(^|\s)(ال)?(عرض|عروض)(\s|$)|يقول/;
  function newSaid(t) {
    // the hub's count (22 Dec — 2026-12-22-count-add-piece.md): its cancel, and a piece found in it — before anything else says «قطعة»
    // «تخيّل»: the buttons on the products' pages, the customers' own pictures and their number, the page on / off, a new design — before
    // «زرار» / «صور» / «صفحة» reach anything else (the two buttons have names of their own: «تخيّل» need not be said)
    const IMA_BTN = /(ابني اوضت|ابني غرفت|جرب منتج|جربوا? (علي|في) اوض)/.test(t);
    if ((/تخيل/.test(t) || IMA_BTN) && /(صور (ال)?عملا|صور (ال)?عميل|تكلفه|(في )?(ال)?اسبوع|حد (ال)?صور|اشغل جرب|شغل جرب|تشغيل جرب)/.test(t) && !/زر(ار|ور)|زراير|ازرار/.test(t)) return 'imagine.shop';
    if ((/تخيل/.test(t) || IMA_BTN) && /(زرار|زر(\s|$)|زراير|ازرار|صفح(ه|ات) (ال)?منتج)/.test(t)) return 'imagine.buttons';
    if (/تخيل/.test(t) && /(شغل|اشغل|تشغيل|اقفل|قفل|وقف|افتح الصفحه|للعملاء)/.test(t) && !/(لوك|تصميم)/.test(t)) return 'imagine.on';
    if (/تخيل/.test(t) && /(لوك|look|تصميم|غرف|اوض|اضيف|ضيف|اعمل|جديد)/.test(t)) return 'imagine.look';
    // «بوابة المبتكرين»: who decides the portal's requests, then a request approved / rejected — before «طلب» reaches anything else
    if (/بواب(ه|ات)/.test(t) && /(مين|صلاحي|يوافق علي|بيوافق)/.test(t) && !/(اوافق|ارفض)/.test(t)) return 'portal.approvers';
    if (/بواب(ه|ات)/.test(t) && /(وافق|موافق|رفض|ارفض|نفذ|اتنفذ|قرار)/.test(t)) return 'portal.decide';
    if (/(^|\s)(ال)?جرد/.test(t)) { if (/(الغي|الغاء|اقفل|قفل)/.test(t)) return 'count.cancel'; if (/(اضيف|ضيف|اضف|اضافه|لقيت|نسيت|ادخل|دخل)/.test(t)) return 'count.add'; }
    // a product by its photo (23 Dec) — «ادوّر بالصورة» · «أعرف المنتج من صورته»; never «صورة المنتج» that is to change or to make
    if (/(ادور|دور|ابحث|بحث|البحث|اعرف|الاقي|لاقي|اجيب|اطلع|القي).*((^|\s)(ب|من|لل|ل)?(ال)?صور(ه|ته|تها)(\s|$))/.test(t) && !/(ولد|توليد|كامبين|بوست|اضيف|ضيف|اغير|غير|اعدل|عدل|ارفع|جهز|اجهز)/.test(t)) return 'photo.find';
    // «البائع الذكي» (S2): the store's seller — a new occasion, a new offer, else his words: the tab where a message that is already there is
    // edited, switched off or deleted from its ⋮; before «عرض» / «رساله» reach anything else
    if (SELLER_Q.test(t)) { const there = EDIT_W.test(t) || DEL_WORD.test(t) || /(اوقف|وقف|اقفل|قفل)/.test(t);
      if (!there && /مناسب(ه|ات|تين)/.test(t)) return 'seller.occasion'; if (!there && /(^|\s)(ال)?(عرض|عروض)(\s|$)/.test(t)) return 'seller.offer'; if (SELLER_W.test(t)) return 'seller.words'; }
    // «طقم» (B2, 28 Dec): pieces that already live on the site sold together at one offer price — before «ضيف منتج» reaches the studio's
    // own add, and before «عرض» reaches anything else
    if (/(^|\s)(ال)?طقم(\s|$)|عرض مجم(ع|ّع)/.test(t) && /(اضيف|ضيف|اضف|اعمل|جديد|ابني|ازاي|اعمله)/.test(t)) return 'add.bundle';
    if (/فلتر(ه)? (ال)?سريع|فلاتر (ال)?سريعه|quick filter/.test(t)) return DEL_WORD.test(t) || EDIT_W.test(t) ? 'ord.quick.edit' : 'ord.quick';
    if (/ارشيف|ارشف|archive/.test(t)) return /(اطلع|طلع|اخرج|خرج|ارجع|رجع|unarchive)/.test(t) ? 'ord.unarchive' : 'ord.archive';
    if (/حال(ه|ات) (ال)?متابعه/.test(t)) return 'maker.label';
    if (/دوره (ال)?تجديد/.test(t)) return 'sub.cycle'; // only a subscription has a renewal cycle
    if (/اشتراك/.test(t) && !/(نوع|انواع)/.test(t)) {
      if (/(اعلق|علق|تعليق)/.test(t) && !/(انهي|انهاء|اشيل|شيل)/.test(t)) return 'sub.hold';
      if (/(ارجع|رجع|افعل|فعل|تفعيل|انهي|انهاء|كمل)/.test(t)) return 'sub.resume';
      if (/(اوقف|وقف|ايقاف|الغي|الغاء)/.test(t)) return 'sub.pause';
      if (DEL_WORD.test(t)) return 'sub.delete';
      if (EDIT_W.test(t)) return 'sub.edit';
      if (/(اجدد|جدد|تجديد|ادفع|دفع)/.test(t)) return 'sub.renew';
      return 'sub.add';
    }
    if (/(^|\s)سجل (ال)?(عضو|موظف|حضور)|حضور (و ?(ال)?)?انصراف|ايام (ال)?حضور/.test(t)) return 'hr.log'; // («اسجل حضور» = the header's clock)
    if (/(ارقام|رقم) (ال)?(مرتب|مرتبات)|(اعدل|عدل|تعديل|اغير|غير) (في )?(ال)?(ارقام|مرتب|بونص|خصومات|سلف)/.test(t)) return 'hr.payedit';
    // the segments and the campaigns (22 Dec): «حملة» here is WhatsApp's — an advertising one (إعلانية · ميتا …) is marketing's; before
    // «رقم واتساب» («رقم الحملات») and «الرد الآلي» («اشغل …»)
    if (/(منع|حمايه|من) (ال)?حظر|حظر (ال)?(رقم|واتساب)|(ي|ا|ما)تحظر/.test(t) && !/عميل|عملاء/.test(t)) return 'camp.safety'; // («احظر عميل» is his own file's)
    if (/حمله|حملات|(رساله|رسايل|رسائل) جماعي/.test(t) && !/(اعلان|ممول|ميتا|meta|فيسبوك|انستجرام|جوجل|تيك ?توك|ميزاني|(^|\s)ads)/.test(t) && !DEL_WORD.test(t)) {
      if (/(رقم|ارقام|خط) /.test(t)) return 'camp.number';
      if (/(ارسال|بعت) (ال)?حملات/.test(t)) return 'camp.live';
      if (/(اوقف|وقف|ايقاف|اكمل|كمل|استانف)/.test(t)) return 'camp.pause';
      return /(اشغل|شغل|تشغيل|اقفل|قفل)/.test(t) ? 'camp.live' : 'camp.add';
    }
    if (/(^|\s)(ال)?شريحه( (ال)?عملاء)?(\s|$)|شرايح (ال)?عملاء/.test(t) && !/(خصم|سعر|اسعار|قيمه|تنبيه|اوردر)/.test(t) && !DEL_WORD.test(t)) return 'seg.add';
    // the number the alerts go out from (22 Dec) — before «رقم واتساب», which adds one
    if (/(رقم|خط) (ال)?(تنبيه|تنبيهات|اشعارات)|(رقم|خط) (ال)?افتراضي|(رقم|خط) اللي .*(تنبيه|تنبيهات|اشعارات)/.test(t)) return 'set.waDefault';
    if (/(رقم|ارقام) (ال)?واتس(اب)?/.test(t)) return 'add.wa';
    if (/مقروء|مقروءه|اقرا (كل )?(ال)?(تنبيهات|اشعارات)/.test(t)) return 'bell.read';
    // a chat message (19 Dec) — never a message's template, an alert's text, a campaign or an automatic reply
    if (/(رساله|رسايل|رسائل)/.test(t) && DEL_WORD.test(t) && !/(قالب|قوالب|تنبيه|حمله|حملات|رد (ال)?الي|ردود|سريع)/.test(t)) return 'cs.msg.delete';
    if (/تقرير (مخصص|خاص|جديد|ذكي)|تقارير مخصصه|تخصيص (ال)?تقارير|(اضيف|ضيف|اضف|احفظ) تقرير/.test(t)) return 'report.custom';
    return '';
  }
  // 0320 Part D and 0322 (28 Dec): the weekly report's five walks and the legal assistant's. «تقرير مخصص» is decided in newSaid before
  // this, and a bare «إزاي أطلع تقرير» still falls through to the reports page's own tour.
  function reportSaid(t) {
    if (!/تقرير|تقارير/.test(t)) return /(مساعد|الشئون|الشؤون).{0,12}قانوني|قانونيه/.test(t) && /(اسال|سؤال|مصدر|اجابه)/.test(t) ? 'legal.ask' : '';
    if (/اسبوعي|كل اسبوع/.test(t)) return 'report.build';
    if (/مين يوصله|المستلم|اعضاء بعينهم|الدور كله|لكل عضو|لكل دور/.test(t)) return 'report.who';
    if (/واتساب/.test(t)) return 'report.whatsapp';
    if (/(اقرا|قراءه|اللي وصل|وصلني)/.test(t)) return 'report.read';
    if (/(اوقف|وقف|ايقاف|ميعاد|موعد|اغير ميعاد)/.test(t)) return 'report.off';
    return '';
  }
  function detect(text) {
    const t = norm(text); if (!t || !HOW.test(' ' + t + ' ')) return '';
    // «بالكلام» / «من الشات» / «للمساعد» (Safwat 26 Dec): the product work asked in the assistant's chat — its own guides, before the bulk bar's
    if (/(بالكلام|من الشات|في الشات|للمساعد|chat)/.test(t) && /منتج|product/.test(t)) {
      if (/(اشيل|شيل|اخرج|اطلع|مسح|احذف|delete|remove)/.test(t)) return 'ai.products.draft';
      if (/(اضيف|ضيف|احط|حط|ارفع|add|upload)/.test(t)) return 'ai.products.add';
      return 'ai.products.move';
    }
    if (GROUP.test(t) && /منتج|product/.test(t)) { const b = BULKS.find(([, re]) => re.test(t)); if (b) return b[0]; }
    const nw = newSaid(t); if (nw) return nw;
    const rp = reportSaid(t); if (rp) return rp; // 0320's five and 0322's, before «تقرير» takes them
    const x = EXTRA.find(([, re]) => re.test(t)); if (x) return x[0];
    const st = settingSaid(t); if (st) return st;
    const ar = arSaid(t); if (ar) return ar;
    const H = w.IBHowTo; const g = H && H.detect ? H.detect(text) : ''; return g && TOURS[g] ? g : 'menu';
  }
  // «المعلم الذكي» بيعرف السيستم كله (Safwat 6 Dec — 2026-12-06-teacher-everything.md): «وريني على الشاشة» = `place:<id>` — the
  // map's page (the side menu, «ملفي» from the account menu, the settings' tab), its tab and sub-tab, then the card(s) looked at one by
  // one (IBTeachMap.spec). The member presses the menu and the tab himself; nothing is pressed, typed or saved for him.
  const PROFILE = [S('افتح قايمة حسابك من فوق.', () => one('.topbar .user button'), { skip: () => page() === 'profile', prefer: 'below' }),
    S('اختار «ملفي».', item('ملفي'), { skip: () => page() === 'profile' })];
  const PLACE_HINT = 'ده المكان — اقرا الشرح، وبعدين «التالي»';
  function placeTour(id) {
    const M = w.IBTeachMap; const P = M && M.spec ? M.spec(id) : null; if (!P) return null;
    let steps = [];
    if (P.settings) { const st = P.settings;
      steps = st.open ? SET(st.sec, st.group, st.label) : [NAV('settings', 'الإعدادات'),
        S('ارجع لصفحة الإعدادات.', () => one('[data-set-back]'), { skip: () => page() === 'settings' && !!one('[data-set-jump]'), prefer: 'below' }),
        S('افتح تاب «' + st.group + '».', () => one('[data-set-jump-to="' + st.group + '"]'), { skip: () => !!one('[data-set-edit="' + st.sec + '"]'), prefer: 'below' })];
    } else if (P.settingsTab) steps = [NAV('settings', 'الإعدادات'), S('افتح تاب «' + P.settingsTab + '».', () => one('[data-set-jump-to="' + P.settingsTab + '"]'), { prefer: 'below' })];
    else if (P.page === 'profile') steps = PROFILE.slice();
    else if (P.page !== 'header') steps = [NAV(P.nav, P.navLabel)];
    if (P.tab) steps.push(TAB(P.tab));
    if (P.sub) steps.push(SUBTAB(P.sub));
    P.looks.forEach((L) => steps.push(LOOK(L.text, L.find, { hint: PLACE_HINT, lost: L.lost || undefined })));
    return { title: P.title, done: P.done, steps };
  }
  const isPlace = (id) => /^place:/.test(String(id || ''));
  const titleOf = (id) => { if (isPlace(id)) { const T = placeTour(id.slice(6)); return T ? T.title : ''; }
    return (TOURS[id] && TOURS[id].title) || (w.IBHowTo && w.IBHowTo.GUIDES && w.IBHowTo.GUIDES[id] ? w.IBHowTo.GUIDES[id].title : ''); };
  const textsOf = (id) => { if (isPlace(id)) { const T = placeTour(id.slice(6)); return T ? T.steps.map((s) => s.text) : []; } return TOURS[id] ? TOURS[id].steps.map((s) => s.text) : []; };
  function get(id) { if (isPlace(id)) { const T = placeTour(id.slice(6)); return T ? { id, title: T.title, done: T.done || '', steps: T.steps } : null; }
    const T = TOURS[id]; if (!T) return null; return { id, title: titleOf(id) || 'شرح', done: T.done || '', steps: T.steps }; }
  return { get, ids: () => Object.keys(TOURS), detect, titleOf, textsOf, settingsMap, needOf, may, placeOf, _norm: norm };
});
