import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// «تخصيص اللوحة» on every page (phase 10 decision 22 — the v5 prototype's PanelButton, the owner's «دلوقتي لكل الصفحات»): the
// blocks of a page or tab (number cards, sections, tables) are read from the page, hidden or reordered by the grip (mouse or
// keyboard) and saved for the member in user_prefs ('panel.prefs' = { [pageKey]: { order, hidden } }); «رجوع للافتراضي» drops the
// key; a page with fewer than two blocks hides the button; the reports tabs, the inbox and the moves log have no button. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function open(page, email, hash) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((x) => { location.hash = x; }, hash);
}
const go = (page, hash) => page.evaluate((x) => { location.hash = x; }, hash);
const modal = (page) => page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير' });
const row = (page, id) => modal(page).locator('[data-pn-item="' + id + '"]');
const panelPref = () => { const p = mock.prefs.find((x) => x.key === 'panel.prefs'); return p ? p.data : null; };
const kpi = (scope, label) => scope.locator('.kpi[aria-label="' + label + '"]');

test('HR «نظرة عامة» (the owner 12 Nov — the day\'s cards moved here from «الفريق والحضور»): hide a card and move «الإجازات الجاية» to the top by the keyboard — saved for me in user_prefs, kept across tabs, «رجوع للافتراضي» drops it', async ({ page }) => {
  await open(page, ADMIN, 'hr-overview');
  const P = page.locator('#pg-hr .panel');
  await expect(kpi(P, 'أنهوا الدوام')).toBeVisible();
  await page.locator('[data-pn-custom="hr:overview"]').click();
  await expect(modal(page)).toContainText('تخصيص التقارير — الموارد البشرية — نظرة عامة'); // 1 Dec [#17]: «تخصيص اللوحة» is «تخصيص التقارير»
  // PR2 of Instinct's review (2026-12-26-instinct-ideas.md decision 3): the month's salaries (whoever sees salaries) and attendance sections
  // — «مرتبات الشهر — ‹الشهر›» / «حضور الشهر — ‹الشهر›» read as «مرتبات الشهر» / «حضور الشهر» (the month after « — » is not part of the id)
  const ITEMS = ['حاضرين دلوقتي', 'أنهوا الدوام', 'إجازة / غياب', 'طلبات مستنية', 'ساعات الشهر', 'وقت إضافي الشهر', 'طلبات الشهر', 'أيام إجازة الشهر', 'مين في الدوام دلوقتي (#)', 'مستني قرار (#)', 'مرتبات الشهر', 'حضور الشهر', 'الإجازات الجاية (#)'];
  await expect(modal(page).locator('[data-pn-item]')).toHaveCount(ITEMS.length);
  expect(await modal(page).locator('[data-pn-item]').evaluateAll((l) => l.map((x) => x.getAttribute('data-pn-item')))).toEqual(ITEMS);
  await row(page, 'أنهوا الدوام').getByRole('switch').click();
  for (let i = 0; i < ITEMS.length - 1; i += 1) {
    await row(page, 'الإجازات الجاية (#)').locator('[data-grip]').focus();
    await page.keyboard.press('ArrowUp');
    await expect(modal(page).locator('[data-pn-item]').nth(ITEMS.length - 2 - i)).toHaveAttribute('data-pn-item', 'الإجازات الجاية (#)');
  }
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(kpi(P, 'أنهوا الدوام')).toBeHidden();
  await expect(kpi(P, 'حاضرين دلوقتي')).toBeVisible();
  // «الإجازات الجاية»'s section leads the page's sections (the blocks as the kit reads them). 2 Dec («التقارير المختصرة» —
  // docs/superpowers/plans/2026-12-02-short-reports.md): the number cards stay in their zone, first in the tab whatever the list says —
  // the section put over them in the list is the first block under the zone
  const firstIsLeaves = () => page.evaluate(() => { const root = document.querySelector('#pg-hr .panel'); const items = window.IBKit.panelItems(root); const kids = [...root.children];
    const at = (id) => kids.indexOf((items.find((x) => x.id === id) || {}).blk); const zone = kids.findIndex((k) => k.matches('[data-sr-zone]')); const leaves = at('الإجازات الجاية (#)');
    return zone >= 0 && root.querySelector(':scope > [data-sr-zone] .kpi[aria-label="حاضرين دلوقتي"]') !== null && leaves > zone && leaves < at('مين في الدوام دلوقتي (#)') && leaves < at('مستني قرار (#)'); });
  await expect.poll(firstIsLeaves).toBe(true);
  await expect.poll(() => mock.prefs.filter((x) => x.key === 'panel.prefs').map((x) => x.user_id)).toEqual([ADMIN_ID]);
  expect(panelPref()).toEqual({ 'hr:overview': { order: ['الإجازات الجاية (#)'].concat(ITEMS.slice(0, -1)), hidden: ['أنهوا الدوام'] } });
  // another tab has its own choice; coming back keeps mine
  await go(page, 'hr-team'); // the rebuild: the HR settings moved to «الإعدادات»
  await expect(page.locator('[data-pn-custom="hr:team"]')).toHaveCount(1); // its own key (the button hides with fewer than two blocks)
  await go(page, 'hr-overview');
  await expect(kpi(P, 'أنهوا الدوام')).toBeHidden();
  await expect.poll(firstIsLeaves).toBe(true);
  // «رجوع للافتراضي»: everything back where it was, the key gone
  await page.locator('[data-pn-custom="hr:overview"]').click();
  await modal(page).locator('[data-pn-reset]').click();
  await expect(kpi(P, 'أنهوا الدوام')).toBeVisible();
  await expect.poll(firstIsLeaves).toBe(false);
  await expect.poll(panelPref).toEqual({});
});

test('at least one block stays visible: hiding them all is refused and nothing is saved', async ({ page }) => {
  await open(page, ADMIN, 'inventory-consolidate');
  await page.locator('[data-pn-custom="inventory:consolidate"]').click();
  const rows = modal(page).locator('[data-pn-item]');
  await expect(rows).toHaveCount(4);
  for (let i = 0; i < 4; i += 1) await rows.nth(i).getByRole('switch').click();
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(modal(page)).toContainText('سيب بلوك واحد على الأقل ظاهر');
  await modal(page).getByRole('button', { name: 'إلغاء' }).click();
  await expect(kpi(page.locator('#pg-inventory .panel'), 'أوردرات بتتجمع')).toBeVisible();
  expect(panelPref()).toBe(null);
});

test('my saved choice from the server applies on sign-in, per page and tab: makers, customer service, accounts', async ({ page }) => {
  mock.prefs.push({ user_id: ADMIN_ID, key: 'panel.prefs', data: { makers: { order: [], hidden: ['مواصلات المبتكرين'] }, 'cs:customers': { order: [], hidden: ['عملاء متكررين'] }, 'accounts:expenses': { order: [], hidden: ['الإعلانات'] } } });
  await open(page, ADMIN, 'makers');
  const V = page.locator('#vendors');
  await expect(kpi(V, 'مواصلات المبتكرين')).toBeHidden();
  await expect(kpi(V, 'مبتكرين نشطين')).toBeVisible();
  // decision 57: the cards live on «نظرة عامة» (key «makers»), the register on its own tab
  await page.locator('[data-pn-custom="makers"]').click();
  await expect(row(page, 'مواصلات المبتكرين').getByRole('switch')).not.toBeChecked();
  await modal(page).getByRole('button', { name: 'إلغاء' }).click();
  await go(page, 'cs-customers');
  await expect(kpi(page.locator('#pg-cs .cs-body'), 'عملاء متكررين')).toBeHidden();
  await expect(kpi(page.locator('#pg-cs .cs-body'), 'إجمالي العملاء')).toBeVisible();
  await go(page, 'expenses');
  const card = (t) => page.locator('#panel .cards > *', { hasText: t }).first();
  await expect(card('الإعلانات')).toBeHidden();
  await expect(card('المرتبات')).toBeVisible();
  // the sales tab is its own key: nothing hidden there
  await go(page, 'sales');
  await expect(page.locator('[data-pn-custom="accounts:sales"]')).toBeVisible();
  await expect(page.locator('#panel .cards > [hidden]')).toHaveCount(0);
});

// Safwat 2 Dec — «التقارير المختصرة مش ظاهرة في المبيعات جوه الحسابات» (docs/superpowers/plans/2026-12-02-panel-order.md): a saved order
// put the listed blocks at the end of the tab, so the unlisted «أوردرات الفترة» table came out above the cards and the status table
// (2 Dec — «التقارير المختصرة»: the cards are the zone of the short reports, first in the tab)
const salesShape = (page) => page.evaluate(() => [...document.querySelectorAll('#panel > *')].filter((el) => !el.hidden).map((el) => (el.matches('[data-sr-zone]') && el.querySelector('[data-sr-grid] > .cards') ? 'cards'
  : el.hasAttribute('data-sales-status-table') ? 'status' : el.hasAttribute('data-sales-orders') ? 'orders' : el.classList.contains('source') ? 'source' : el.hasAttribute('data-rep') || el.hasAttribute('data-rep-zone') ? 'report' : 'other')));
const SALES_CARDS = ['مكتملة', 'تحت التنفيذ (دلوقتي)', 'معلق (دلوقتي)', 'مرتجع', 'ملغي', 'فشل', 'إجمالي الفترة'];
test('«الحسابات › المبيعات»: a saved choice keeps the cards above «أوردرات الفترة» (a choice saved before the table was listed), the table is a block of the popup — moved and hidden like the others', async ({ page }) => {
  // his choice as it was saved on the live system: the seven cards and the status table in order, the table of the orders not in it
  mock.prefs.push({ user_id: ADMIN_ID, key: 'panel.prefs', data: { 'accounts:sales': { order: [...SALES_CARDS, 'تفاصيل المبيعات حسب حالة الأوردر'], hidden: ['ملغي', 'فشل'] } } });
  await open(page, ADMIN, 'sales');
  await expect(page.locator('#panel [data-sales-orders]')).toBeVisible();
  await expect.poll(() => salesShape(page)).toEqual(['cards', 'status', 'orders', 'source']); // the page's own order: nothing above the cards
  const card = (t) => page.locator('#panel .cards > [data-sales-card]', { hasText: t }).first();
  await expect(card('مكتملة')).toBeVisible(); await expect(card('ملغي')).toBeHidden(); await expect(card('إجمالي الفترة')).toBeVisible();
  // the table of the orders is listed («جدول»), under its one name whatever the choice inside it
  await page.locator('#panel #so-group').click(); await page.getByRole('option', { name: 'مكتملة', exact: true }).click();
  await expect(page.locator('#panel [data-sales-orders] [data-so-group="completed"]')).toBeVisible();
  await page.locator('[data-pn-custom="accounts:sales"]').click();
  await expect(row(page, 'أوردرات الفترة')).toContainText('جدول');
  await expect(modal(page).locator('[data-pn-item]')).toHaveCount(9);
  await expect(modal(page).locator('[data-pn-item]').last()).toHaveAttribute('data-pn-item', 'أوردرات الفترة'); // not in the saved order: after what he ordered
  // moved to the top by the keyboard and saved: it leads the tab's blocks — right under the short reports, which stay first (2 Dec) — and
  // the status table follows
  for (let i = 0; i < 8; i += 1) {
    await row(page, 'أوردرات الفترة').locator('[data-grip]').focus();
    await page.keyboard.press('ArrowUp');
    await expect(modal(page).locator('[data-pn-item]').nth(7 - i)).toHaveAttribute('data-pn-item', 'أوردرات الفترة');
  }
  await modal(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect.poll(() => salesShape(page)).toEqual(['cards', 'orders', 'status', 'source']);
  await expect.poll(() => ((panelPref() || {})['accounts:sales'] || {}).order).toEqual(['أوردرات الفترة', ...SALES_CARDS, 'تفاصيل المبيعات حسب حالة الأوردر']);
  // hidden like any block, and back with «رجوع للافتراضي» (the page's own order, every card)
  await page.locator('[data-pn-custom="accounts:sales"]').click();
  await row(page, 'أوردرات الفترة').getByRole('switch').click();
  await modal(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.locator('#panel [data-sales-orders]')).toBeHidden();
  await expect.poll(() => salesShape(page)).toEqual(['cards', 'status', 'source']);
  await page.locator('[data-pn-custom="accounts:sales"]').click();
  await modal(page).locator('[data-pn-reset]').click();
  await expect.poll(() => salesShape(page)).toEqual(['cards', 'status', 'orders', 'source']);
  await expect(card('ملغي')).toBeVisible();
  expect((panelPref() || {})['accounts:sales']).toBeUndefined();
});

test('a saved order moves the listed blocks among their own places only: what the popup does not list stays where the page drew it, the source notes end the page', async ({ page }) => {
  await open(page, ADMIN, 'sales');
  await expect(page.locator('[data-pn-custom="accounts:sales"]')).toBeVisible();
  const order = await page.evaluate(() => {
    const K = window.IBKit; const el = (tag, cls, attrs, kids) => { const e = document.createElement(tag); if (cls) e.className = cls; Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); (kids || []).forEach((c) => e.append(c)); return e; };
    const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };
    const kpi = (z, t) => el('div', 'kpi', { 'data-z': z }, [txt('span', 'kpi-label', t)]);
    const table = (z, t) => el('section', 'card table-card', { 'data-z': z }, [el('div', 'table-title', null, [txt('h2', '', t)])]);
    // a page's tab as it draws itself each time: a toolbar, the cards, a block it keeps in its place, a table and its note, a second table, a second fixed block, the note
    const draw = () => { const old = document.getElementById('zz-root'); if (old) old.remove(); const root = el('div', '', { id: 'zz-root' });
      root.append(el('div', 'toolbar', { 'data-z': 'bar' }, [txt('span', '', 'شريط')]),
        el('div', 'cards', { 'data-z': 'cards' }, [kpi('k1', 'رقم أول'), kpi('k2', 'رقم تاني')]),
        el('div', '', { 'data-z': 'fixed1' }, [txt('p', '', 'بلوك الصفحة ماسكاه في مكانه')]),
        table('t1', 'جدول أول'),
        el('p', 'source', { 'data-z': 'src1' }, [txt('span', '', 'المصدر')]),
        table('t2', 'جدول تاني'),
        el('div', '', { 'data-z': 'fixed2' }, [txt('p', '', 'بلوك تاني في مكانه')]),
        el('p', 'source', { 'data-z': 'src2' }, [txt('span', '', 'المصدر')]));
      document.body.append(root); return root; };
    // (2 Dec: the row of cards is read where it is — in the short reports' zone, «zone[cards[…]]»)
    const one = (c) => c.getAttribute('data-z') + (c.classList.contains('cards') ? '[' + [...c.children].map((x) => x.getAttribute('data-z')).join(',') + ']' : '');
    const read = (root) => [...root.children].map((c) => (c.matches('[data-sr-zone]') ? 'zone[' + [...c.querySelectorAll('[data-sr-grid] > :not([data-sr-ui])')].map(one).join(',') + ']' : one(c)));
    const shown = (prefs) => { K.panelWrite('zz:order', prefs); const root = draw(); K.applyPanelPrefs('zz:order', root); const first = read(root); K.applyPanelPrefs('zz:order', root); return { first, again: read(root) }; };
    const out = { ids: K.panelItems(draw()).map((x) => x.id) };
    out.plain = shown(null); // nothing saved: nothing moves
    out.saved = shown({ order: ['جدول تاني', 'رقم تاني', 'رقم أول', 'جدول أول'], hidden: [] });
    out.one = shown({ order: ['جدول أول'], hidden: [] }); // what is not in the order follows in the page's own order
    out.gone = shown({ order: ['بلوك اتشال من الصفحة', 'جدول تاني'], hidden: ['جدول أول'] }); // a name the page no longer has; a hidden block keeps its place
    K.panelWrite('zz:order', null); document.getElementById('zz-root').remove(); return out;
  });
  expect(order.ids).toEqual(['رقم أول', 'رقم تاني', 'جدول أول', 'جدول تاني']);
  // 2 Dec («التقارير المختصرة»): the row of cards goes into the zone under the toolbar — nothing else moves on a page with nothing saved
  const PAGE = ['bar', 'zone[cards[k1,k2]]', 'fixed1', 't1', 'src1', 't2', 'fixed2', 'src2'];
  expect(order.plain.first).toEqual(PAGE);
  // the three listed blocks trade their three places (the 2nd, 4th and 6th child) and the cards, wherever the order put them, go up into
  // the zone (in the order saved); the toolbar and the two fixed blocks keep theirs
  expect(order.saved.first).toEqual(['bar', 'zone[cards[k2,k1]]', 't2', 'fixed1', 't1', 'fixed2', 'src1', 'src2']);
  expect(order.one.first).toEqual(['bar', 'zone[cards[k1,k2]]', 't1', 'fixed1', 't2', 'fixed2', 'src1', 'src2']);
  expect(order.gone.first).toEqual(['bar', 'zone[cards[k1,k2]]', 't2', 'fixed1', 't1', 'fixed2', 'src1', 'src2']);
  // applied again on the same page (a page calls it after each render, some twice): nothing moves a second time
  for (const k of ['plain', 'saved', 'one', 'gone']) expect(order[k].again).toEqual(order[k].first);
});

test('the choice is mine: another member signs in to the default page', async ({ page }) => {
  mock.prefs.push({ user_id: ADMIN_ID, key: 'panel.prefs', data: { makers: { order: [], hidden: ['مبتكرين نشطين'] } } });
  await open(page, OPS, 'makers');
  await expect(kpi(page.locator('#vendors'), 'مبتكرين نشطين')).toBeVisible();
  await expect(page.locator('[data-pn-custom="makers"]')).toBeVisible();
});

test('a page with one block hides the button; the reports tabs, the inbox and the moves log have none', async ({ page }) => {
  await open(page, ADMIN, 'products-records');
  await expect(page.locator('#pg-products .panel')).toBeVisible();
  await expect(page.locator('[data-pn-custom="products:records"]')).toBeHidden();
  await go(page, 'tickets');
  await page.locator('#tickets [role=tab]', { hasText: 'السجل' }).click(); // the owner 11 Nov: «نظرة عامة» comes first
  await expect(page.locator('#tickets .table-card')).toBeVisible();
  await expect(page.locator('[data-pn-custom="tickets"]')).toBeHidden();
  await go(page, 'hr-reports');
  await expect(page.locator('#pg-hr #tab-reports')).toHaveAttribute('aria-selected', 'true'); // (the report's own blocks depend on the hour)
  await expect(page.locator('#pg-hr .panel')).toBeVisible();
  await expect(page.locator('[data-pn-custom^="hr:"]')).toHaveCount(0);
  await go(page, 'cs-inbox');
  await expect(page.locator('#pg-cs .cs-body')).toBeVisible();
  await expect(page.locator('[data-pn-custom^="cs:"]')).toHaveCount(0);
  await go(page, 'moves-log');
  await expect(page.locator('#panel')).toBeVisible();
  await expect(page.locator('[data-pn-custom^="accounts:"]')).toHaveCount(0);
  await go(page, 'inventory-reports');
  await expect(page.locator('#pg-inventory .panel')).toBeVisible();
  await expect(page.locator('[data-pn-custom^="inventory:"]')).toHaveCount(0);
});

test('a block keeps its choice when its count or month changes: the id has # for a number and ‹شهر› for a month', async ({ page }) => {
  await open(page, ADMIN, 'dashboard');
  const ids = await page.evaluate(() => {
    const el = (tag, cls, text, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; kids.forEach((k) => e.append(k)); return e; };
    const root = el('div', null, null,
      el('div', 'cards', null, el('div', 'kpi', null, el('div', 'kpi-label', 'طلبات مستنية (3)')), el('div', 'kpi', null, el('div', 'kpi-label', 'رجعت للمخزن (أكتوبر)'))),
      el('section', 'card table-card', null, el('div', 'table-title', null, el('h2', null, 'المصروفات — 1 نوفمبر – 5 نوفمبر'))),
      el('section', 'card', null, el('div', 'sec-h', null, el('h2', null, 'كشف نوفمبر 2026'))),
      el('section', 'card', null, el('div', 'sec-h', null, el('h2', null, 'كشف نوفمبر 2026'))),
      el('p', 'source', 'المصدر: …'));
    return window.IBKit.panelItems(root).map((x) => x.kind + ':' + x.id + ':' + x.label);
  });
  expect(ids).toEqual(['رقم:طلبات مستنية (#):طلبات مستنية (3)', 'رقم:رجعت للمخزن (‹شهر›):رجعت للمخزن (أكتوبر)', 'جدول:المصروفات:المصروفات — 1 نوفمبر – 5 نوفمبر', 'قسم:كشف ‹شهر› #:كشف نوفمبر 2026', 'قسم:كشف ‹شهر› # #2:كشف نوفمبر 2026']);
});

test('a block the page itself renders hidden stays hidden: only what the customization hid comes back', async ({ page }) => {
  await open(page, ADMIN, 'dashboard');
  const r = await page.evaluate(() => {
    const K = window.IBKit;
    const el = (tag, cls, text, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; kids.forEach((k) => e.append(k)); return e; };
    const tile = (t, hide) => { const e = el('div', 'kpi', null, el('div', 'kpi-label', t)); if (hide) e.hidden = true; return e; };
    const build = () => el('div', null, null, el('div', 'cards', null, tile('أ'), tile('ب'), tile('ج', true)), el('section', 'card', null, el('div', 'sec-h', null, el('h2', null, 'قسم'))));
    const root = build(); document.body.append(root);
    const vis = () => [...root.querySelectorAll('.kpi')].map((x) => (x.hidden ? 0 : 1)).join('');
    K.applyPanelPrefs('probe:x', root); const plain = vis(); // nothing saved: ج stays as the page drew it
    K.store.panelPrefs = { [K.ME]: { 'probe:x': { order: [], hidden: ['ب'] } } };
    K.applyPanelPrefs('probe:x', root); const hidB = vis();
    K.store.panelPrefs = { [K.ME]: {} };
    K.applyPanelPrefs('probe:x', root); const back = vis(); // ب comes back, ج does not
    root.remove(); return { plain, hidB, back };
  });
  expect(r).toEqual({ plain: '110', hidB: '100', back: '110' });
});

test('customer service: the campaigns list has the button; the campaign wizard has none', async ({ page }) => {
  await open(page, ADMIN, 'cs-campaigns');
  const P = page.locator('#pg-cs');
  await expect(page.locator('[data-pn-custom="cs:campaigns"]')).toBeVisible();
  await P.getByRole('button', { name: 'حملة جديدة' }).click();
  await expect(P.locator('#wz-name')).toBeVisible();
  await expect(page.locator('[data-pn-custom^="cs:"]')).toHaveCount(0);
});
