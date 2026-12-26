import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// docs/superpowers/plans/2026-12-02-layer-keys.md — the keys belong to the top layer alone: with a popup open over a side drawer
// (the maker's file, a request, a member's or a customer's), Esc closes the popup and the drawer stays; the next Esc closes the
// drawer. A drawer answered every Esc itself, whatever was open over it — one press closed the popup AND the file under it (and
// the file's close wrote its page's address and drew the page again). The same for the focus trap: a covered layer moved the
// focus on Shift+Tab, so Shift+Tab in a popup over another layer jumped to the popup's last button.
// The kit's own Drawer / Modal (block 10) and the maker's real file. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const V2 = 'a0000000-0000-4000-8000-000000000002'; // Antikiano
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const file = (page) => page.locator('.drawer[aria-label^="ملف المبتكر"]');
const popup = (page) => page.locator('.scrim:not(.drawer-scrim) > .modal');
// the layers on the screen, bottom first — a drawer by its label, a popup by its title
const open = (page) => page.evaluate(() => [...document.querySelectorAll('.scrim')].map((s) => { const d = s.firstElementChild; return d.getAttribute('aria-label') || (d.querySelector('.modal-h h2') || {}).textContent || '?'; }));
const closed = (page) => page.evaluate(() => window.__closed.slice());
// opens the kit's own layers in the order given: 'drawer:<name>' | 'modal:<name>' | 'stay:<name>' (a popup that refuses to close)
const layers = (page, list) => page.evaluate((names) => {
  const U = window.IBUI; window.__closed = window.__closed || []; window.__layers = window.__layers || {};
  const btn = (id) => U.h('button', { type: 'button', id }, id);
  names.forEach((x) => { const [kind, name] = x.split(':'); const onClose = () => window.__closed.push(name);
    if (kind === 'drawer') { const d = U.Drawer({ label: name, onClose }); d.set(btn(name + '-1'), btn(name + '-2')); window.__layers[name] = d; }
    else window.__layers[name] = U.Modal({ title: name, body: [btn(name + '-a'), btn(name + '-b'), btn(name + '-c')], footer: [btn(name + '-ok')], onClose, canClose: kind === 'stay' ? () => false : undefined }); });
}, list);
const focused = (page) => page.evaluate(() => (document.activeElement && (document.activeElement.id || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName)) || '');

// the order's drawer (docs/superpowers/plans/2026-12-26-order-drawer.md): every maker's row open
async function openGroups(dlg) { for (const b of await dlg.locator('[data-grp][aria-expanded="false"]').all()) await b.click(); }

test('the maker\'s file with a popup over it: Esc closes the popup and the file stays where it was — its address, its page; the next Esc closes the file. A menu open in the file closes alone too', async ({ page }) => {
  await signIn(page);
  await page.evaluate((id) => { location.hash = 'makers/' + id; }, V2);
  await expect(file(page)).toBeVisible(); await expect(file(page).locator('.drawer-h h2')).toHaveText('Antikiano');
  // «تعديل» of a card: its form over the file
  await file(page).locator('[data-edit="identity"]').click();
  await expect(popup(page)).toBeVisible(); expect(await open(page)).toHaveLength(2);
  await page.keyboard.press('Escape');
  await expect(popup(page)).toHaveCount(0);
  await expect(file(page)).toBeVisible(); await expect(file(page).locator('.drawer-h h2')).toHaveText('Antikiano');
  await expect(page).toHaveURL(new RegExp('#makers/' + V2 + '$'));
  // the file is still the one that answers: its own «تعديل» opens again, and × of the popup leaves the file too
  await file(page).locator('[data-edit="identity"]').click(); await expect(popup(page)).toBeVisible();
  await popup(page).locator('.modal-h .icon-btn').last().click();
  await expect(popup(page)).toHaveCount(0); await expect(file(page)).toBeVisible();
  // a menu open in the file: Esc closes the menu, not the file
  await file(page).getByRole('button', { name: 'المزيد' }).first().click();
  await expect(page.locator('.menu[role=menu]:visible').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.menu[role=menu]:visible')).toHaveCount(0); await expect(file(page)).toBeVisible();
  // nothing over it now: Esc is the file's — it closes and its page takes its address back
  await page.keyboard.press('Escape');
  await expect(file(page)).toHaveCount(0); await expect(page).toHaveURL(/#makers$/);
  await expect(page.locator('.scrim')).toHaveCount(0);
});

test('one layer a press, the top one first: a drawer, a popup over it and a popup over that — each closes once, in its turn', async ({ page }) => {
  await signIn(page);
  await layers(page, ['drawer:درج', 'modal:بوب أب 1', 'modal:بوب أب 2']);
  expect(await open(page)).toEqual(['درج', 'بوب أب 1', 'بوب أب 2']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual(['درج', 'بوب أب 1']); expect(await closed(page)).toEqual(['بوب أب 2']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual(['درج']); expect(await closed(page)).toEqual(['بوب أب 2', 'بوب أب 1']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['بوب أب 2', 'بوب أب 1', 'درج']);
  await page.keyboard.press('Escape'); expect(await closed(page)).toEqual(['بوب أب 2', 'بوب أب 1', 'درج']); // nothing left to answer
});

test('a popup that refuses to close keeps what is under it: Esc closes neither it nor the drawer below', async ({ page }) => {
  await signIn(page);
  await layers(page, ['drawer:درج', 'stay:بوب أب بيتأكد']);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  expect(await open(page)).toEqual(['درج', 'بوب أب بيتأكد']); expect(await closed(page)).toEqual([]);
  // its own button closes it; then the drawer answers
  await page.evaluate(() => window.__layers['بوب أب بيتأكد'].close());
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['بوب أب بيتأكد', 'درج']);
});

test('a drawer opened over a popup (a file opened from an alert\'s popup) and a drawer over a drawer: the one on top closes, the one under it stays', async ({ page }) => {
  await signIn(page);
  await layers(page, ['modal:بوب أب التنبيه', 'drawer:ملف']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual(['بوب أب التنبيه']); expect(await closed(page)).toEqual(['ملف']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]);
  await page.evaluate(() => { window.__closed = []; });
  await layers(page, ['drawer:طلب', 'drawer:ملف المبتكر']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual(['طلب']); expect(await closed(page)).toEqual(['ملف المبتكر']);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['ملف المبتكر', 'طلب']);
});

test('the focus stays in the top layer and moves as the keys say: Shift+Tab goes one back (not to the popup\'s last button), the ends wrap, and nothing under it takes the focus', async ({ page }) => {
  await signIn(page);
  for (const under of ['drawer:تحت', 'modal:تحت']) {
    await layers(page, [under, 'modal:فوق']);
    const inTop = () => page.evaluate(() => { const s = document.querySelectorAll('.scrim'); return s[s.length - 1].contains(document.activeElement); });
    await page.locator('#فوق-b').focus();
    await page.keyboard.press('Shift+Tab'); expect(await focused(page), 'Shift+Tab from the middle, over ' + under).toBe('فوق-a'); expect(await inTop()).toBe(true);
    await page.keyboard.press('Tab'); expect(await focused(page)).toBe('فوق-b');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); expect(await focused(page)).toBe('فوق-ok');
    await page.keyboard.press('Tab'); expect(await inTop(), 'Tab from the last wraps inside the popup').toBe(true); expect(await focused(page)).not.toBe('فوق-ok');
    await page.keyboard.press('Shift+Tab'); expect(await focused(page), 'Shift+Tab from the first wraps to the last').toBe('فوق-ok');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]);
  }
});

// The orders page's own popups live in their own root (block 29), above every layer of the kit: an order opened from a list's row
// (the list stays under it — DetailsModal({ keep })) or over a file.
const orderPopup = (page) => page.locator('#orders #cscrim #cdlg');
const orderOpen = (page) => page.evaluate(() => { const o = document.getElementById('orders'); return !!(o && o.shadowRoot && o.shadowRoot.querySelector('#cscrim')); });
test('an order\'s popup over a list or a file (the orders page\'s own popup): Esc closes it alone — the list or the file under it stays, and the next Esc is theirs; Shift+Tab moves inside it', async ({ page }) => {
  await signIn(page);
  const id = await page.waitForFunction(() => { const O = window.OrdersApp; return O && O.get && ['181668', '180686'].find((k) => O.get(k)); }).then((x) => x.jsonValue());
  for (const under of ['modal:قايمة الأوردرات', 'drawer:ملف']) {
    await page.evaluate(() => { window.__closed = []; });
    await layers(page, [under]); const name = under.split(':')[1];
    expect(await page.evaluate((x) => window.OrdersApp.peek(x), id)).toBe(true);
    await expect(orderPopup(page)).toBeVisible();
    // the focus is the order's popup's: Shift+Tab from its second control goes to its first (not to its last, not under it)
    const moved = await page.evaluate(() => { const R = document.getElementById('orders').shadowRoot; const w = R.querySelector('#cscrim');
      const f = [...w.querySelectorAll('button,select,input,textarea,a[href]:not([tabindex="-1"]),[tabindex="0"]')].filter((x) => x.offsetParent !== null && !x.disabled);
      window.__of = f; f[1].focus(); return f.length; });
    expect(moved).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => { const R = document.getElementById('orders').shadowRoot; return window.__of.indexOf(R.activeElement); }), 'Shift+Tab over ' + under).toBe(0);
    await page.keyboard.press('Escape');
    await expect(orderPopup(page)).toHaveCount(0); expect(await orderOpen(page)).toBe(false);
    expect(await open(page), 'what was under the order\'s popup stays (' + under + ')').toEqual([name]); expect(await closed(page)).toEqual([]);
    await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual([name]);
  }
});

// Safwat 24 Dec (docs/superpowers/plans/2026-12-14-perms-review.md decision 7): the other way round — a popup of the kit opened while an
// order's popup is open came up UNDER it (z 50 under 70), unseen, and Esc never reached it. What was opened last is on top.
const hitOf = (page, id) => page.evaluate((x) => { const r = document.getElementById(x).getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.id; }, id);
test('a layer of the kit opened over an order\'s popup is seen over it and answers the keys: Esc closes it alone — even with the focus left in the order\'s popup —, then the order\'s popup, then the list under both', async ({ page }) => {
  await signIn(page);
  const id = await page.waitForFunction(() => { const O = window.OrdersApp; return O && O.get && ['181668', '180686'].find((k) => O.get(k)); }).then((x) => x.jsonValue());
  await layers(page, ['modal:قايمة الأوردرات']);
  for (const top of ['modal:فوق', 'drawer:ملف']) {
    await page.evaluate(() => { window.__closed = []; });
    expect(await page.evaluate((x) => window.OrdersApp.peek(x), id)).toBe(true);
    await expect(orderPopup(page)).toBeVisible();
    await layers(page, [top]); const name = top.split(':')[1]; const second = name + (top.startsWith('modal') ? '-b' : '-2');
    expect(await hitOf(page, second), 'a press on ' + name + ' lands on it').toBe(second);
    await orderPopup(page).locator('[data-orow="log"]').focus();
    await page.keyboard.press('Escape');
    expect(await open(page)).toEqual(['قايمة الأوردرات']); expect(await closed(page)).toEqual([name]);
    expect(await orderOpen(page), 'the order\'s popup stays').toBe(true);
    await orderPopup(page).locator('[data-orow="log"]').focus();
    await page.keyboard.press('Escape');
    await expect(orderPopup(page)).toHaveCount(0); expect(await open(page)).toEqual(['قايمة الأوردرات']); expect(await closed(page)).toEqual([name]);
  }
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]);
});

test('an order opened from a layer that is over another order\'s popup goes over it in its turn, and closing it brings that layer back on top', async ({ page }) => {
  await signIn(page);
  await page.waitForFunction(() => window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get('181668'));
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
  await page.evaluate(() => { window.__closed = []; window.OrdersApp.edit('181668'); });
  await expect(orderPopup(page)).toContainText('تعديل الأوردر IB-181668');
  await layers(page, ['modal:الشات']); expect(await hitOf(page, 'الشات-b')).toBe('الشات-b');
  await page.evaluate(() => window.OrdersApp.details('180686')); // one of the customer's orders, from the chat
  await orderPopup(page).last().locator('[data-orow="log"]').click(); // a real press: the new popup is on top (it folds the record)
  await page.keyboard.press('Escape');
  await expect(orderPopup(page)).toHaveCount(1); await expect(orderPopup(page)).toContainText('تعديل الأوردر IB-181668');
  expect(await hitOf(page, 'الشات-b'), 'the chat is on top again').toBe('الشات-b');
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['الشات']);
  await expect(orderPopup(page)).toHaveCount(1);
});

test('«وصل المخزن» chosen inside an order\'s popup: its own popup is seen and pressed over it, and the order\'s popup is still there after', async ({ page }) => {
  await signIn(page);
  await page.waitForFunction(() => window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get('181668'));
  expect(await page.evaluate(() => window.OrdersApp.peek('181668'))).toBe(true);
  await openGroups(orderPopup(page));
  await orderPopup(page).locator('select[data-ss="5001"]').selectOption('وصل المخزن');
  const m = popup(page).filter({ hasText: 'وصل المخزن — فرعي #181669' });
  await expect(m).toBeVisible();
  await m.locator('.modal-h').getByRole('button', { name: 'إغلاق' }).click(); // a real press: it landed on the order's popup before
  await expect(m).toHaveCount(0); await expect(orderPopup(page)).toBeVisible();
});

// 26 Dec (the same plan's follow-up of that day): a product's ⋮ inside «تفاصيل الأوردر». Its menu hung from the page's root (z 60) and the popup
// is 70, so it opened under it: the member pressed ⋮ and saw nothing. It opens in the popup's own layer now, like the calendar.
const menuSeen = (page) => page.evaluate(() => { const R = document.getElementById('orders').shadowRoot; const m = R.getElementById('mpop'); if (!m) return 'no menu';
  const under = [...m.querySelectorAll('[role=menuitem]')].filter((x) => { const b = x.getBoundingClientRect(); const X = b.left + b.width / 2, Y = b.top + b.height / 2; return document.elementFromPoint(X, Y) !== R.host || !m.contains(R.elementFromPoint(X, Y)); });
  return under.length ? 'under the popup: ' + under.map((x) => x.textContent.trim()).join(' · ') : 'seen'; });
const inOrder = (page) => page.evaluate(() => { const a = document.getElementById('orders').shadowRoot.activeElement; return a ? a.dataset.more || a.dataset.grp || a.dataset.ma || a.id || a.tagName : ''; });
const more = (page, n) => orderPopup(page).first().locator(`[data-more="s:${n}"]`);
const menu = (page) => page.locator('#orders #mpop');
async function openLines(page, id = '181668') {
  await page.waitForFunction((x) => window.OrdersApp && window.OrdersApp.get && window.OrdersApp.get(x), id);
  expect(await page.evaluate((x) => window.OrdersApp.peek(x), id)).toBe(true);
  await openGroups(orderPopup(page));
}
// glued to its button: right under it, or right over it with no room below
const byButton = (page, n) => expect.poll(async () => { const b = await more(page, n).boundingBox(); const m = await menu(page).boundingBox(); if (!b || !m) return 'missing';
  return Math.abs(m.y - (b.y + b.height)) <= 8 || Math.abs(m.y + m.height - b.y) <= 8 ? 'by its button' : `button ${Math.round(b.y)}–${Math.round(b.y + b.height)}, menu ${Math.round(m.y)}–${Math.round(m.y + m.height)}`; }).toBe('by its button');

test('⋮ of a product inside an order\'s popup: the menu is seen over the popup, by its button; Esc closes it alone and the next one the popup; a press beside it closes it alone too', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 620 }); // the last product's menu has no room under it
  await signIn(page); await openLines(page);
  for (const n of [5001, 5002]) {
    await more(page, n).click();
    expect(await menuSeen(page), 'product ' + n).toBe('seen'); await byButton(page, n);
    await expect(more(page, n)).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowDown'); expect(await inOrder(page)).toBe('sitest');
    // the popup's lines scroll under it: it stays on its button
    expect(await page.evaluate(() => { const b = document.getElementById('orders').shadowRoot.getElementById('dbody'); const was = b.scrollTop; b.scrollTop = was ? was - 24 : 24; return b.scrollTop !== was; }), 'the lines scrolled').toBe(true); await byButton(page, n);
    await page.keyboard.press('Escape');
    await expect(menu(page)).toHaveCount(0); await expect(orderPopup(page)).toBeVisible();
    expect(await inOrder(page), 'the focus is back on its button').toBe('s:' + n);
  }
  await more(page, 5001).click(); await expect(menu(page)).toBeVisible();
  await orderPopup(page).locator('#ddt').click(); // the popup's title
  await expect(menu(page)).toHaveCount(0); await expect(orderPopup(page)).toBeVisible();
  // Tab past its last choice goes on inside the popup, not to the page behind
  await more(page, 5001).click(); await menu(page).locator('[role=menuitem]').last().focus(); await page.keyboard.press('Tab');
  expect(await page.evaluate(() => { const R = document.getElementById('orders').shadowRoot; return !!(R.activeElement && R.activeElement.closest('#cdlg')); })).toBe(true);
  await page.keyboard.press('Escape'); await expect(menu(page)).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(orderPopup(page)).toHaveCount(0);
});

// a press in the middle of this element lands on it (in the page or in the orders page's own root)
const pressed = (el) => { const b = el.getBoundingClientRect(); const X = b.left + b.width / 2, Y = b.top + b.height / 2; const R = el.getRootNode(); const e = document.elementFromPoint(X, Y); return el.contains(R === document ? e : e === R.host ? R.elementFromPoint(X, Y) : null); };
const LOT = 'b7000000-0000-4000-8000-000000000009'; // a piece of the first product «متاح للبيع» in the hub: «اسحب من المخزن» is in its menu
const CHOICES = [['edit', 'تعديل المنتج — الأوردر الفرعي #181669'], ['sitest', 'تعديل الحالة على الموقع — الأوردر الفرعي #181669'], ['linedel', 'مسح الأوردر الفرعي #181669؟'], // the orders page's own popups
  ['ticket', 'طلب جديد'], ['pickup', 'بيك أب من Art Craft (بوسطة)'], ['pull', 'اسحب من المخزن — IB-181668']]; // the kit's
test('every choice of that menu is pressed inside the popup and what it opens is seen over it: Esc closes that alone, the focus is on ⋮ again, and the next Esc is the order\'s popup\'s', async ({ page }) => {
  mock.bostaKey = true;
  mock.inv.inv_lots.push({ id: LOT, reason: 'متاح للبيع', status: 'متاح', sku: 'IBTA4040PAHC000013', name: 'Cushion', vendor_id: 'a0000000-0000-4000-8000-000000000001', order_id: null, item_id: null, ref: null, loc: 'A', mode: 'ملك ابتكر', cost: 650, condition: null, condition_note: null, note: null, product_id: null, since: '2026-11-01', closed_at: null, created_by: null, created_at: '2026-11-01T10:00:00Z' });
  mock.inv.inv_moves.push({ id: 99, lot_id: LOT, type: 'in', qty: 3, label: 'دخول — للبيع', reason: 'متاح للبيع', ref: null, note: null, by: null, at: '2026-11-01T10:00:00Z' });
  await signIn(page);
  await page.waitForFunction(() => window.IBOrdersOps && window.IBOrdersOps.hubHas && window.IBOrdersOps.hubHas('IBTA4040PAHC000013', 2));
  const title = (t) => page.locator('#orders #cdlg h2, .scrim .modal-h h2').filter({ hasText: t });
  for (const [ma, t] of CHOICES) {
    await openLines(page);
    await more(page, 5001).click();
    if (ma === CHOICES[0][0]) expect(await menu(page).locator('[role=menuitem]').evaluateAll((L) => L.map((x) => x.dataset.ma).sort()), 'nothing in the menu is left out here').toEqual(CHOICES.map((x) => x[0]).sort());
    await menu(page).locator(`[data-ma="${ma}"]`).click(); // a real press: it lands on the item
    await expect(title(t), ma).toBeVisible(); await expect.poll(() => title(t).evaluate(pressed), { message: ma + ': what it opened is on top' }).toBe(true);
    await page.keyboard.press('Escape');
    await expect(title(t), ma + ': closed').toHaveCount(0); await expect(orderPopup(page)).toHaveCount(1); await expect(orderPopup(page)).toContainText('IB-181668');
    expect(await inOrder(page), ma + ': the focus').toBe('s:5001');
    await page.keyboard.press('Escape'); await expect(orderPopup(page), ma + ': the next Esc').toHaveCount(0);
  }
  // one of them done for real: the lines are drawn again and the popup still has the keys
  await openLines(page); await more(page, 5001).click(); await menu(page).locator('[data-ma="pull"]').click();
  await popup(page).getByRole('button', { name: 'اسحب من المخزن' }).click();
  await expect.poll(() => mock.inv.inv_moves.find((x) => x.type === 'reserve' && x.lot_id === LOT)).toMatchObject({ qty: 2, ref: 'IB-181668' });
  await expect(orderPopup(page)).toContainText('مخزن ابتكر'); expect(await inOrder(page)).toBe('s:5001');
  // … and with its product gone there is no ⋮ to go back to: the maker's row has the focus, and the popup answers
  await more(page, 5001).click(); await menu(page).locator('[data-ma="linedel"]').click();
  await orderPopup(page).last().locator('#creason').selectOption('تعديل من العميل'); await orderPopup(page).last().locator('[data-cok]').click();
  await expect(orderPopup(page)).toHaveCount(1); await expect(more(page, 5001)).toHaveCount(0); await expect(more(page, 5002)).toHaveCount(1);
  expect(await inOrder(page)).toMatch(/^\d+$/); // a [data-grp] head (the sub-order's number)
});

test('the popup drawn again under that menu, or closed with it open: the menu stays on its button and the focus comes back to it; closed, no menu is left and the list behind goes on', async ({ page }) => {
  await signIn(page); await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
  await openLines(page); await more(page, 5001).click(); await expect(menu(page)).toBeVisible();
  // an answer that comes late («التتبع») draws the lines again, further down
  const again = (down) => page.evaluate((px) => { const R = document.getElementById('orders').shadowRoot; const row = R.querySelector('#cscrim #dsubs .scard'); R.getElementById('dbody').style.paddingTop = px + 'px'; document.dispatchEvent(new Event('ib:tracking')); return !row.isConnected; }, down);
  expect(await again(90), 'the lines were drawn again').toBe(true);
  expect(await menuSeen(page)).toBe('seen'); await byButton(page, 5001); await expect(more(page, 5001)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape'); await expect(menu(page)).toHaveCount(0); expect(await inOrder(page)).toBe('s:5001');
  expect(await again(60)).toBe(true); expect(await inOrder(page), 'the focus on ⋮, no menu open').toBe('s:5001');
  // … and while what the menu opened is over the popup — the page's own popup and one of the kit's
  for (const [ma, t] of [CHOICES[1], CHOICES[3]]) {
    await more(page, 5001).click(); await menu(page).locator(`[data-ma="${ma}"]`).click(); const h = page.locator('#orders #cdlg h2, .scrim .modal-h h2').filter({ hasText: t }); await expect(h).toBeVisible();
    expect(await again(30)).toBe(true); await page.keyboard.press('Escape'); await expect(h).toHaveCount(0); expect(await inOrder(page), ma).toBe('s:5001');
  }
  // a press on the backdrop closes the popup, the menu with it: a new order is drawn in the list at once
  await more(page, 5001).click(); await expect(menu(page)).toBeVisible();
  await page.mouse.click(640, 8);
  await expect(orderPopup(page)).toHaveCount(0); await expect(menu(page)).toHaveCount(0);
  await page.evaluate(() => { const o = window.OrdersApp.get('181668'); window.OrdersApp.applyOrder(Object.assign({}, o, { id: '990001', name: 'أوردر جديد', date: '2030-01-01', pay: 'C', cnote: '', subs: [] })); });
  await expect(page.locator('#orders #list .card[data-o="990001"]')).toBeVisible();
});

// docs/superpowers/plans/2026-12-20-render-popover-scope.md — the page drawn again under a layer: a page's render
// (IBPages.render — an adapter's event, a save's echo, late data) replaces that page's body alone, so it closed every open menu,
// even one in a popup above it: the member opened a dropdown in a popup and it shut under their hand a moment later.
const sel = (page, id, host) => page.evaluate(([i, hostId]) => {
  const U = window.IBUI; const opts = Array.from({ length: 12 }, (_, k) => ({ value: 'v' + k, label: 'اسم ' + k }));
  const f = U.Select({ id: i, label: 'اختار', options: opts, value: '', onChange: () => {} });
  if (hostId) document.getElementById(hostId).append(f); else window.__layers['بوب أب'].setBody(f);
}, [id, host]);

test('a page drawn again under a popup keeps the menu open in it; the page\'s own menu closes with the page and leaves no layer behind', async ({ page }) => {
  await signIn(page);
  const pg = await page.evaluate(() => window.IBPages.current); expect(pg).toBeTruthy();
  // a popup over the page with one of the kit's own lists open in it (a search box = 9 options or more)
  await layers(page, ['modal:بوب أب']);
  await sel(page, 'lk-sel');
  await page.locator('#lk-sel').click();
  const box = page.locator('.menu [data-select-search]');
  await expect(box).toBeVisible();
  // the page under it is drawn again: the list stays, and it is still the live one (its search still filters)
  await page.evaluate((id) => window.IBPages.render(id), pg);
  await expect(box).toBeVisible();
  await box.fill('اسم 3');
  await expect(page.getByRole('option', { name: 'اسم 3', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'اسم 4', exact: true })).toBeHidden();
  await page.keyboard.press('Escape'); await expect(box).toHaveCount(0); expect(await open(page)).toEqual(['بوب أب']); // the menu alone
  await page.evaluate(() => window.__layers['بوب أب'].close()); await page.evaluate(() => { window.__closed = []; });
  // the page's own list: the render takes it with the body it lives in — and leaves nothing behind, so the next Esc is the drawer's
  await layers(page, ['drawer:درج']);
  // the page's own body is the one an adapter's event redraws, so the list is put there and opened again if a stray render took it
  await expect(async () => {
    if (!(await page.locator('#lk-page-sel').count())) await sel(page, 'lk-page-sel', 'pg-' + pg);
    await page.locator('#lk-page-sel').dispatchEvent('click'); // under the drawer's scrim: the member's click, no hit test
    expect(await box.count()).toBe(1);
  }).toPass({ timeout: 10000 });
  await page.evaluate((id) => window.IBPages.render(id), pg);
  await expect(page.locator('#lk-page-sel')).toHaveCount(0); await expect(box).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['درج']);
});

// the top bar's own menus are not the page's: the shift's clock is drawn again on every ib:hr — its menu, open at that moment, goes from the
// screen with its button and nobody closed it. The page's next render clears what is left of it, or it eats the member's next Esc.
test('a menu whose own bar was drawn away while it was open leaves no layer behind once a page is drawn: the next Esc is the drawer\'s', async ({ page }) => {
  await signIn(page); const pg = await page.evaluate(() => window.IBPages.current);
  await layers(page, ['drawer:درج']);
  await page.evaluate(() => { const bar = document.createElement('div'); bar.id = 'lk-bar'; document.body.append(bar); });
  await sel(page, 'lk-bar-sel', 'lk-bar'); await page.locator('#lk-bar-sel').dispatchEvent('click');
  const box = page.locator('.menu [data-select-search]'); await expect(box).toBeVisible();
  await page.evaluate(() => document.getElementById('lk-bar').remove()); await expect(box).toHaveCount(0);
  await page.evaluate((id) => window.IBPages.render(id), pg);
  await page.keyboard.press('Escape'); expect(await open(page)).toEqual([]); expect(await closed(page)).toEqual(['درج']);
});
