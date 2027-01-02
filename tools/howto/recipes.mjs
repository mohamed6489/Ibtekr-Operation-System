// The «إزاي…» guides' screenshots (tools/howto/run.mjs): per guide, its steps in order — `nav` a sidebar page and `tab` one of its tabs,
// `act` (what the member does to reach the step's screen), `hl` the thing to press (an orange ring; the shot is the part of the window
// around it), `clip` the part of the screen the step is about (a popup), else the page without the sidebar.
const vis = (l) => l.filter({ visible: true }).first();
const btn = (pg, name) => vis(pg.getByRole('button', { name, exact: false }));
const tabEl = (pg, name) => vis(pg.locator('.tab, [role="tab"]').filter({ hasText: name }));
const item = (pg, name) => vis(pg.locator('[role="menuitem"], .menu button, .dropdown button, .menu li').filter({ hasText: name }));
const rowMenu = (pg, i = 0) => pg.locator('main button[aria-label^="إجراءات "]:visible').nth(i);
const modal = (pg) => pg.locator('.scrim .modal:visible').last();
const drawer = (pg) => vis(pg.locator('.drawer'));
const nav = async (pg, name) => { await vis(pg.locator('.sidebar .nav-item').filter({ hasText: name })).click(); await pg.waitForTimeout(1500); };
const tab = async (pg, name) => { await tabEl(pg, name).click(); await pg.waitForTimeout(1000); };
const ordMenu = (pg) => vis(pg.locator('button.ibtn[aria-label="المزيد"]'));
const ordItem = (pg, re) => vis(pg.locator('button').filter({ hasText: re }));
const makerName = (pg) => vis(pg.locator('main table tbody tr .vendor-cell'));
const expMenu = (pg) => vis(pg.locator('main button[aria-label="إجراءات الصف"]'));
const custRow = (pg) => vis(pg.locator('button.who-cell'));
const myReq = (pg) => vis(pg.locator('table tbody tr').filter({ hasText: 'TKT-' }));
// the hub's place / status / «شيل من المخزن» are on a line of an open count: «جرد جديد» (the whole hub) opens it, ⋮ on its first line
const countLine = async (pg) => { await btn(pg, 'جرد جديد').click(); await pg.waitForTimeout(500); await vis(modal(pg).getByRole('button', { name: 'ابدأ الجرد' })).click(); await pg.waitForTimeout(1800);
  await vis(pg.locator('.scrim .modal button[aria-label^="إجراءات "]')).click(); await pg.waitForTimeout(400); };
// the settings' page (2026-11-29-settings-chat.md): its cards in group tabs, each section a page behind «تفاصيل»
const setCard = (pg, sec) => vis(pg.locator('[data-set-edit="' + sec + '"]'));
const setGroup = async (pg, group) => { await vis(pg.locator('[data-set-jump-to="' + group + '"]')).click(); await pg.waitForTimeout(500); };
const openSet = async (pg, group, sec) => { await setGroup(pg, group); await setCard(pg, sec).click(); await pg.waitForTimeout(1400); };
const openRoles = async (pg) => { await openSet(pg, 'الشركة والفريق', 'team'); await tabEl(pg, 'الأدوار والصلاحيات').click(); await pg.waitForTimeout(800); };
const alertMenu = (pg) => vis(pg.locator('[data-nr-rule] button[aria-label="إجراءات"]'));
// phase 2: a list of «القوائم والحالات» by its side tab, a row's ⋮ there; «تعليمات الذكاء الاصطناعي» on a tab; the header's «إجراءات سريعة»
const listTab = async (pg, id) => { await vis(pg.locator('[data-list-tab="' + id + '"]')).click(); await pg.waitForTimeout(700); };
const listMenu = (pg) => vis(pg.locator('[data-lists] button[aria-label="إجراءات"]'));
const aiTab = async (pg, name) => { await tabEl(pg, name).click(); await pg.waitForTimeout(1200); };
const openAiTab = async (pg, name) => { await openSet(pg, 'الربط والأدوات', 'ai'); await aiTab(pg, name); };
const quickBtn = (pg) => vis(pg.locator('[data-quick]'));
export const RECIPES = {
  // «الخطط والأفكار» (AM-001): the list, the form, and the saved plan with its moves
  'plans.new': [
    { go: '#marketing-plans', hl: (pg) => btn(pg, 'خطة جديدة') },
    { act: async (pg) => { await btn(pg, 'خطة جديدة').click(); await modal(pg).locator('#name').fill('كامبين لوحات المكرمية للصالون'); await modal(pg).locator('#idea').fill('لوحة مكرمية كبيرة فوق الكنبة، بوستين وريل قبل المعرض'); await modal(pg).locator('#budget').fill('3000'); }, clip: modal },
    { act: async (pg) => { await modal(pg).getByRole('button', { name: 'احفظ', exact: true }).click(); await pg.waitForTimeout(900); await vis(pg.locator('.plans-tbl .plans-name')).click(); }, clip: modal },
  ],
  'add.product': [
    { nav: 'المنتجات', hl: (pg) => btn(pg, 'دفعة منتجات جديدة') },
    { act: (pg) => btn(pg, 'دفعة منتجات جديدة').click(), clip: modal },
  ],
  'edit.product': [
    { nav: 'المنتجات', tab: 'سجل المنتجات', hl: (pg) => rowMenu(pg, 0) },
    { act: (pg) => rowMenu(pg, 0).click(), hl: (pg) => item(pg, 'تعديل') },
    { act: (pg) => item(pg, 'تعديل').click() },
  ],
  'delete.product': [
    { nav: 'المنتجات', tab: 'سجل المنتجات', hl: (pg) => rowMenu(pg, 0) },
    { act: (pg) => rowMenu(pg, 0).click(), hl: (pg) => item(pg, 'مسح') },
    { act: (pg) => item(pg, 'مسح').click(), clip: modal },
  ],
  // S2 (2 Jan): the seller's words — the strip, a message's popup from its ⋮, a new offer with its two days, the switch beside a message
  'seller.words': [
    { nav: 'البائع الذكي', tab: 'الكلام', hl: (pg) => vis(pg.locator('[data-sel-type="greetings"]')) },
    { act: async (pg) => { await vis(pg.locator('[data-sel-greet="0"] [aria-haspopup=menu]')).click(); await pg.waitForTimeout(300); await item(pg, 'تعديل').click(); }, clip: modal },
    { act: async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); await vis(pg.locator('[data-sel-offer-add]')).click(); }, clip: modal },
    { act: async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); await vis(pg.locator('[data-sel-greet="0"]')).evaluate((e) => e.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300); }, hl: (pg) => vis(pg.locator('[data-sel-greet="0"] .sw-row')) },
  ],
  'add.maker': [
    { nav: 'المبتكرين', hl: (pg) => btn(pg, 'إضافة مبتكر') },
    { act: (pg) => btn(pg, 'إضافة مبتكر').click(), clip: modal },
  ],
  'edit.maker': [
    { nav: 'المبتكرين', tab: 'سجل المبتكرين', hl: makerName },
    { act: (pg) => makerName(pg).click(), clip: drawer, hl: (pg) => vis(drawer(pg).getByRole('button', { name: 'تعديل' })) },
  ],
  'delete.maker': [
    { nav: 'المبتكرين', tab: 'سجل المبتكرين', act: (pg) => makerName(pg).click(), clip: drawer, hl: (pg) => vis(drawer(pg).locator('button[aria-label="المزيد"]')) },
    { act: (pg) => vis(drawer(pg).locator('button[aria-label="المزيد"]')).click(), hl: (pg) => item(pg, 'حذف المبتكر') },
  ],
  'add.money': [
    { nav: 'الحسابات', tab: 'المصروفات', hl: (pg) => btn(pg, 'إضافة مصروفات') },
    { act: (pg) => btn(pg, 'إضافة مصروفات').click(), hl: (pg) => item(pg, 'سحب') },
    { act: (pg) => item(pg, 'سحب').click(), clip: modal },
  ],
  'add.makerMove': [
    { nav: 'المبتكرين', tab: 'حسابات المبتكرين', hl: (pg) => btn(pg, 'إضافة مبلغ') },
    { act: (pg) => btn(pg, 'إضافة مبلغ').click(), hl: (pg) => vis(pg.locator('[role="menuitem"], .menu button').first()) },
  ],
  'edit.money': [
    { nav: 'الحسابات', tab: 'المصروفات', hl: expMenu },
    { act: (pg) => expMenu(pg).click(), hl: (pg) => item(pg, 'تعديل') },
    { act: (pg) => item(pg, 'تعديل').click(), clip: modal },
  ],
  'delete.money': [
    { nav: 'الحسابات', tab: 'المصروفات', act: (pg) => expMenu(pg).click(), hl: (pg) => item(pg, 'حذف') },
  ],
  'add.category': [
    { nav: 'المنتجات', tab: 'الأقسام', hl: (pg) => btn(pg, 'قسم رئيسي جديد') },
    { act: (pg) => btn(pg, 'قسم رئيسي جديد').click(), clip: modal },
  ],
  'edit.category': [
    { nav: 'المنتجات', tab: 'الأقسام', hl: (pg) => btn(pg, 'إجراءات القسم') },
    { act: (pg) => btn(pg, 'إجراءات القسم').click(), hl: (pg) => item(pg, 'تعديل') },
  ],
  'delete.category': [
    { nav: 'المنتجات', tab: 'الأقسام', act: (pg) => btn(pg, 'إجراءات القسم').click(), hl: (pg) => item(pg, 'حذف') },
  ],
  'add.member': [
    { nav: 'الموارد البشرية', tab: 'الفريق والحضور', hl: (pg) => btn(pg, 'إضافة عضو') },
    { act: (pg) => btn(pg, 'إضافة عضو').click(), clip: modal },
  ],
  'edit.member': [
    { nav: 'الموارد البشرية', tab: 'الفريق والحضور', hl: (pg) => rowMenu(pg, 1) },
    { act: (pg) => rowMenu(pg, 1).click(), hl: (pg) => item(pg, 'فتح الملف') },
    { act: async (pg) => { await item(pg, 'فتح الملف').click(); await pg.getByRole('tab', { name: 'بيانات العضو', exact: true }).click(); }, hl: (pg) => pg.locator('[data-member-info]').first() },
  ],
  'delete.member': [
    { nav: 'الموارد البشرية', tab: 'الفريق والحضور', act: (pg) => rowMenu(pg, 1).click(), hl: (pg) => item(pg, 'حذف العضو') },
  ],
  'add.order': [
    { nav: 'خدمة العملاء', tab: 'الرسايل', hl: (pg) => btn(pg, 'إنشاء أوردر') },
    { act: (pg) => btn(pg, 'إنشاء أوردر').click(), clip: modal },
  ],
  'edit.order': [
    { nav: 'الأوردرات', hl: ordMenu },
    { act: (pg) => ordMenu(pg).click(), hl: (pg) => ordItem(pg, /^\s*تعديل\s*$/), h: 600 },
    { act: (pg) => ordItem(pg, /^\s*تعديل\s*$/).click(), area: { x: 0, y: 0, width: 1280, height: 680 } },
  ],
  'delete.order': [
    { nav: 'الأوردرات', act: (pg) => ordMenu(pg).click(), hl: (pg) => ordItem(pg, /^\s*مسح\s*$/), h: 600 },
  ],
  'add.sub': [
    { nav: 'الأوردرات', act: async (pg) => { await ordMenu(pg).click(); await pg.waitForTimeout(300); await ordItem(pg, /^\s*تعديل\s*$/).click(); await pg.waitForTimeout(700); await ordItem(pg, 'الأوردرات الفرعية').click(); },
      w: 1280, h: 500, hl: (pg) => ordItem(pg, 'إضافة منتج') },
  ],
  'edit.sub': [
    { nav: 'الأوردرات', act: async (pg) => { await ordMenu(pg).click(); await pg.waitForTimeout(300); await ordItem(pg, /^\s*تعديل\s*$/).click(); await pg.waitForTimeout(700); await ordItem(pg, 'الأوردرات الفرعية').click(); },
      w: 1280, h: 500, hl: (pg) => ordItem(pg, 'تعديل الحالة على الموقع') },
  ],
  'delete.sub': [
    { nav: 'الأوردرات', act: async (pg) => { await ordMenu(pg).click(); await pg.waitForTimeout(300); await ordItem(pg, /^\s*تعديل\s*$/).click(); await pg.waitForTimeout(700); await ordItem(pg, 'الأوردرات الفرعية').click(); },
      w: 1280, h: 500, hl: (pg) => ordItem(pg, 'مسح المنتج') },
  ],
  'add.design': [
    { nav: 'التسويق', tab: 'إنشاء', hl: (pg) => btn(pg, 'ابدأ كامبين') },
    { act: (pg) => btn(pg, 'ابدأ كامبين').click() },
  ],
  'edit.design': [
    { nav: 'التسويق', tab: 'إنشاء', hl: (pg) => vis(pg.locator('main table tbody').getByRole('button', { name: 'افتح' })) },
    { act: (pg) => vis(pg.locator('main table tbody').getByRole('button', { name: 'افتح' })).click() },
  ],
  'delete.design': [
    { nav: 'التسويق', tab: 'إنشاء', act: (pg) => vis(pg.locator('main button[aria-label="إجراءات"]')).click(), hl: (pg) => item(pg, 'احذف الكامبين') },
  ],
  // «إجراءات ذكية» (2026-11-28-smart-actions.md): the customer, the HR request, the hub's piece and the brand
  'add.customer': [
    { nav: 'خدمة العملاء', tab: 'العملاء', hl: (pg) => btn(pg, 'إضافة عميل') },
    { act: (pg) => btn(pg, 'إضافة عميل').click(), clip: modal },
  ],
  'edit.customer': [
    { nav: 'خدمة العملاء', tab: 'العملاء', hl: custRow },
    { act: (pg) => custRow(pg).click(), clip: drawer, hl: (pg) => vis(drawer(pg).getByRole('button', { name: 'تعديل', exact: true })) },
  ],
  'delete.customer': [
    { nav: 'خدمة العملاء', tab: 'العملاء', act: async (pg) => { await custRow(pg).click(); await pg.waitForTimeout(700); await vis(drawer(pg).locator('button[aria-label="إجراءات"]')).click(); }, hl: (pg) => item(pg, 'دمج مع عميل تاني') },
    { act: (pg) => item(pg, 'دمج مع عميل تاني').click(), clip: modal },
  ],
  'add.hr': [
    { nav: 'طلبات الفريق', hl: (pg) => btn(pg, 'فتح طلب') },
    { act: async (pg) => { await btn(pg, 'فتح طلب').click(); await pg.waitForTimeout(600); await modal(pg).locator('#t-type').click(); await pg.waitForTimeout(300); await vis(pg.getByRole('option', { name: 'طلب إجازة' })).click(); }, clip: modal },
  ],
  'edit.hr': [
    { go: 'profile-requests-mine', hl: myReq },
  ],
  'delete.hr': [
    { go: 'profile-requests-mine', hl: myReq },
  ],
  'add.lot': [
    { nav: 'المخزون', hl: (pg) => btn(pg, 'استلام في المخزن') },
    { act: (pg) => btn(pg, 'استلام في المخزن').click(), clip: modal },
  ],
  'edit.lot': [
    { nav: 'المخزون', tab: 'سجل المخزون', act: (pg) => rowMenu(pg, 0).click(), hl: (pg) => item(pg, 'تسوية كمية') },
    { nav: 'المخزون', tab: 'الجرد', act: countLine, hl: (pg) => item(pg, 'تعديل المكان'), w: 1280, h: 560 },
  ],
  'delete.lot': [
    { nav: 'المخزون', tab: 'الجرد', act: countLine, hl: (pg) => item(pg, 'شيل من المخزن'), w: 1280, h: 560 },
    { act: (pg) => item(pg, 'شيل من المخزن').click(), clip: modal },
  ],
  'add.brand': [
    { nav: 'المبتكرين', tab: 'سجل المبتكرين', hl: makerName },
    { act: (pg) => makerName(pg).click(), clip: drawer, hl: (pg) => vis(drawer(pg).locator('[data-add-brand]')) },
  ],
  'edit.brand': [
    { nav: 'المبتكرين', tab: 'سجل المبتكرين', act: (pg) => makerName(pg).click(), clip: drawer, hl: (pg) => vis(drawer(pg).locator('[data-brand-menu]')) },
    { act: (pg) => vis(drawer(pg).locator('[data-brand-menu]')).click(), hl: (pg) => item(pg, 'تعديل') },
  ],
  'delete.brand': [
    { nav: 'المبتكرين', tab: 'سجل المبتكرين', act: async (pg) => { await makerName(pg).click(); await pg.waitForTimeout(600); await vis(drawer(pg).locator('[data-brand-menu]')).click(); }, hl: (pg) => item(pg, 'نقل لمبتكر تاني') },
  ],
  'settle.maker': [
    { nav: 'المبتكرين', tab: 'حسابات المبتكرين', hl: (pg) => rowMenu(pg, 1) },
    { act: (pg) => rowMenu(pg, 1).click(), hl: (pg) => item(pg, 'تسوية دلوقتي') },
    { act: (pg) => item(pg, 'تسوية دلوقتي').click(), clip: modal },
  ],
  // the settings (2026-11-29-settings-chat.md): the page opens on its cards — a group's tab, then the section's «تفاصيل»
  // 0324: the Search Console card (the merged assistant's connection) — the same two settings steps, then the card's own «ربط»
  'content.gsc': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'الربط والأدوات'), hl: (pg) => setCard(pg, 'integrations') },
    { act: (pg) => openSet(pg, 'الربط والأدوات', 'integrations'), hl: (pg) => vis(pg.locator('[data-integ-connect]').last()) },
    { act: (pg) => vis(pg.locator('[data-integ-connect]').last()).click(), clip: modal },
  ],
  'add.integration': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'الربط والأدوات'), hl: (pg) => setCard(pg, 'integrations') },
    { act: (pg) => openSet(pg, 'الربط والأدوات', 'integrations'), hl: (pg) => vis(pg.locator('[data-integ-connect]')) },
    { act: (pg) => vis(pg.locator('[data-integ-connect]')).click(), clip: modal },
  ],
  'edit.integration': [
    { nav: 'الإعدادات', act: (pg) => openSet(pg, 'الربط والأدوات', 'integrations'), hl: (pg) => vis(pg.locator('[data-integ]').filter({ has: pg.locator('[data-integ-pause]') })) },
    { hl: (pg) => vis(pg.locator('[data-integ-pause]')) },
  ],
  'delete.integration': [
    { nav: 'الإعدادات', act: (pg) => openSet(pg, 'الربط والأدوات', 'integrations'), hl: (pg) => vis(pg.locator('[data-integ-unlink]')) },
    { act: (pg) => vis(pg.locator('[data-integ-unlink]')).click(), clip: modal },
  ],
  'add.role': [
    { nav: 'الإعدادات', act: openRoles, hl: (pg) => btn(pg, 'دور مخصص') },
    { act: (pg) => btn(pg, 'دور مخصص').click(), clip: modal },
  ],
  'edit.role': [
    { nav: 'الإعدادات', act: openRoles, hl: (pg) => vis(pg.locator('[data-role-levels]')) },
    { hl: (pg) => vis(pg.locator('[data-role-levels]').getByRole('button', { name: 'إعدادات الدور' })) },
    { act: async (pg) => { await tabEl(pg, 'الأعضاء').click(); await pg.waitForTimeout(700); await rowMenu(pg, 0).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'صلاحيات مخصصة') },
  ],
  'delete.role': [
    { nav: 'الإعدادات', act: openRoles, hl: (pg) => vis(pg.locator('[data-role-levels]').getByRole('button', { name: 'إعدادات الدور' })) },
    { act: (pg) => vis(pg.locator('[data-role-levels]').getByRole('button', { name: 'إعدادات الدور' })).click(), clip: modal, hl: (pg) => vis(modal(pg).getByRole('button', { name: 'حذف الدور' })) },
  ],
  'add.alert': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'التشغيل'), hl: (pg) => setCard(pg, 'notifications') },
    { act: (pg) => openSet(pg, 'التشغيل', 'notifications'), hl: (pg) => vis(pg.locator('[data-nr-add]')) },
    { act: (pg) => vis(pg.locator('[data-nr-add]')).click(), clip: modal },
  ],
  'edit.alert': [
    { nav: 'الإعدادات', act: (pg) => openSet(pg, 'التشغيل', 'notifications'), hl: alertMenu },
    { act: (pg) => alertMenu(pg).click(), hl: (pg) => item(pg, 'تعديل') },
  ],
  'delete.alert': [
    { nav: 'الإعدادات', act: async (pg) => { await openSet(pg, 'التشغيل', 'notifications'); await alertMenu(pg).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'حذف') },
  ],
  // phase 2 (2026-11-29-settings-chat.md): «القوائم والحالات», «تعليمات الذكاء الاصطناعي», the quick actions
  'add.list': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'التشغيل'), hl: (pg) => setCard(pg, 'lists') },
    { act: async (pg) => { await openSet(pg, 'التشغيل', 'lists'); await listTab(pg, 'cancel'); }, hl: (pg) => vis(pg.locator('[data-list-tab="cancel"]')) },
    { act: (pg) => vis(pg.locator('[data-reason-add="cancel"]')).click(), clip: modal },
  ],
  'edit.list': [
    { nav: 'الإعدادات', act: async (pg) => { await openSet(pg, 'التشغيل', 'lists'); await listTab(pg, 'mood'); }, hl: (pg) => vis(pg.locator('[data-list-tab="mood"]')) },
    { act: async (pg) => { await listMenu(pg).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'تغيير الاسم') },
    { act: async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await listTab(pg, 'menu'); }, hl: (pg) => vis(pg.locator('[data-menu-list]')) },
  ],
  'delete.list': [
    { nav: 'الإعدادات', act: async (pg) => { await openSet(pg, 'التشغيل', 'lists'); await listTab(pg, 'shipping'); await listMenu(pg).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'حذف') },
  ],
  'add.ai': [
    { nav: 'الذكاء الاصطناعي', hl: (pg) => vis(pg.locator('[data-ai-add]')) },
    { nav: 'الإعدادات', act: (pg) => openAiTab(pg, 'المساعدين'), hl: (pg) => vis(pg.locator('[data-kb-add="rules"]')) },
    { act: (pg) => aiTab(pg, 'الصور'), hl: (pg) => vis(pg.locator('[data-ai-addsec]')) },
  ],
  'edit.ai': [
    { nav: 'الإعدادات', act: (pg) => openAiTab(pg, 'مصادر الذكاء'), hl: (pg) => vis(pg.locator('.prov-grid')), w: 1000, h: 520 },
    { act: (pg) => aiTab(pg, 'المساعدين'), hl: (pg) => vis(pg.locator('[data-ag-edit]')) },
  ],
  'delete.ai': [
    { nav: 'الإعدادات', act: async (pg) => { await openAiTab(pg, 'المساعدين'); await vis(pg.locator('[data-ag-tab="c_0000000001"]')).click(); await pg.waitForTimeout(900); }, hl: (pg) => btn(pg, 'أرشف') },
    { hl: (pg) => vis(pg.locator('[data-kb="skills"] button[aria-label^="إجراءات"]')) },
  ],
  'add.quick': [
    { nav: 'الأوردرات', act: async (pg) => { await quickBtn(pg).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'ضيف الصفحة دي') },
    { act: async (pg) => { await item(pg, 'ضيف الصفحة دي').click(); await pg.waitForTimeout(600); }, clip: modal },
  ],
  'edit.quick': [
    { act: async (pg) => { await quickBtn(pg).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'إدارة الإجراءات السريعة') },
    { act: async (pg) => { await item(pg, 'إدارة الإجراءات السريعة').click(); await pg.waitForTimeout(1600); await vis(pg.locator('[data-qa-more]')).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'تعديل') },
  ],
  'delete.quick': [
    { act: async (pg) => { await quickBtn(pg).click(); await pg.waitForTimeout(400); await item(pg, 'إدارة الإجراءات السريعة').click(); await pg.waitForTimeout(1600); await vis(pg.locator('[data-qa-more]')).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'امسح') },
  ],
  // phase 3 (2026-11-29-settings-chat.md decision 19): «إعداد» — the rest of the settings
  'add.setting': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'الشركة والفريق'), hl: (pg) => setCard(pg, 'hr') },
    { act: (pg) => openSet(pg, 'الشركة والفريق', 'hr'), hl: (pg) => vis(pg.locator('[data-hs-holiday]')) },
  ],
  'edit.setting': [
    { nav: 'الإعدادات', act: (pg) => setGroup(pg, 'التشغيل'), hl: (pg) => setCard(pg, 'inventory') },
    { act: (pg) => openSet(pg, 'التشغيل', 'inventory'), hl: (pg) => vis(pg.locator('#inv-auto')) },
    { hl: (pg) => vis(pg.locator('[data-set-save]')) },
  ],
  'delete.setting': [
    { nav: 'الإعدادات', act: async (pg) => { await openSet(pg, 'التشغيل', 'makers'); await vis(pg.locator('tr', { has: pg.locator('[data-dep-rule]') }).locator('button[aria-label^="إجراءات"]')).click(); await pg.waitForTimeout(400); }, hl: (pg) => item(pg, 'حذف') },
    { act: async (pg) => { await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await vis(pg.locator('[data-set-back]')).click(); await pg.waitForTimeout(600); await openSet(pg, 'الأمان والبيانات', 'data'); await vis(pg.locator('[data-dtab="danger"]')).click(); await pg.waitForTimeout(700); }, hl: (pg) => vis(pg.locator('[data-wipe-all-card]')) },
  ],
};
export const NAV = nav; export const TAB = tab;
