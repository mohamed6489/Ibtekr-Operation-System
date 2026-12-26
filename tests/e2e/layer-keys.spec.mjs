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
    await orderPopup(page).locator('[data-dtab="subs"]').focus();
    await page.keyboard.press('Escape');
    expect(await open(page)).toEqual(['قايمة الأوردرات']); expect(await closed(page)).toEqual([name]);
    expect(await orderOpen(page), 'the order\'s popup stays').toBe(true);
    await orderPopup(page).locator('[data-dtab="subs"]').focus();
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
  await orderPopup(page).last().locator('[data-dtab="subs"]').click(); // a real press: the new popup is on top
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
  await orderPopup(page).locator('[data-dtab="subs"]').click();
  await orderPopup(page).locator('select[data-ss="5001"]').selectOption('وصل المخزن');
  const m = popup(page).filter({ hasText: 'وصل المخزن — فرعي #181669' });
  await expect(m).toBeVisible();
  await m.locator('.modal-h').getByRole('button', { name: 'إغلاق' }).click(); // a real press: it landed on the order's popup before
  await expect(m).toHaveCount(0); await expect(orderPopup(page)).toBeVisible();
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
