import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';
import { setup, signIn, MORE_2B, seed2b } from './tour-walk.mjs';
import { openPage } from './ui-audit.mjs';
import { orderCard, orderDrawer, openDrawer, closeDrawer, drawerLine, openRow, popupOverDrawer, settled } from './orders-ui.mjs';

// The order's card and its drawer (docs/superpowers/plans/2026-12-26-order-drawer.md, decisions 1–3): the card is the order in one look and
// opens nothing under itself — the order is read and written in a side drawer of rows, its record from order_events (never a note's text).
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => { test.skip(LIVE, 'the mocked Supabase only'); mock = null; pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message)); });
test.afterEach(() => { if (LIVE || !mock) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const SIZES = [[1280, 900], [820, 1180], [390, 844]];
const R = (page, fn, arg) => page.evaluate(([f, a]) => new Function('R', 'a', 'return (' + f + ')(R, a)')(document.getElementById('orders').shadowRoot, a), [String(fn), arg]);
// signed in on the orders page; `seed` changes the mock's rows before the page reads them
async function open(page, [w, h] = SIZES[0], seed) {
  await page.setViewportSize({ width: w, height: h });
  mock = await installSupabaseMock(page); if (seed) seed(mock);
  await page.goto('/'); await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'orders'; });
  await expect(page.locator('#orders #list .card').first()).toBeVisible();
}
const inside = (page, sel) => page.locator('#orders ' + sel);
const asked = (page) => inside(page, '#udlg'); // «محتاجة تتحفظ»
const focusOf = (page) => R(page, (r) => { const a = r.activeElement; return a ? (a.dataset.oopen ? 'card ' + a.dataset.oopen : a.dataset.f || Object.keys(a.dataset).map((k) => k + '=' + a.dataset[k]).join(' ') || a.className) : null; });

for (const [w, h] of SIZES) {
  test(`${w}px: the drawer — rows in order, the record by name and kind, no sideways scroll`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
    await openPage(page, 'orders'); await expect(orderCard(page, '181668')).toBeVisible();
    const dlg = await openDrawer(page, '181668');
    const rows = await R(page, (r) => [...r.querySelectorAll('#cdlg .cb > .orow, #cdlg .cb .omakers > .orow')].map((x) => x.className.split(' ')[1]));
    expect(rows).toEqual(['ocust', 'omk', 'omk', 'oship', 'onotes', 'olog']);
    await expect(dlg.locator('[data-orow="cust"]')).toHaveAttribute('aria-expanded', 'false');
    await expect(dlg.locator('[data-orow="ship"]')).toContainText('لسه ما اتشحنتش');
    const log = dlg.locator('[data-dlog]');
    await expect(log).toContainText('حالة المنتج بقت «قيد التنفيذ»');
    await expect(log).toContainText('التأكيد بقى «غير مؤكد»');
    await expect(log).toContainText('تعليق خدمة العملاء اتعدّل');
    await expect(log).not.toContainText('secret'); // a note's text never comes back
    await expect(log).toContainText('الموقع');
    await expect(log).toContainText('الأوردر اتعمل على الموقع');
    const box = await dlg.boundingBox();
    if (w < 720) expect(Math.round(box.width)).toBe(w); else expect(Math.round(box.width)).toBe(520);
    expect(Math.round(box.height)).toBe(h);
    expect(await R(page, (r) => [...r.querySelectorAll('#cdlg *')].filter((x) => x.scrollWidth - x.clientWidth > 1 && getComputedStyle(x).overflowX !== 'visible' && !x.matches('textarea,select,input')).map((x) => x.className).slice(0, 3))).toEqual([]);
    await openRow(page, 'cust');
    await expect(dlg.locator('.ocust .orow-b')).toBeVisible();
    // the order's data is written once: what the old card and popup repeated is gone
    for (const t of ['تعديل نجاح الاستلام', 'ملاحظة على الأوردر', 'حفظ الملاحظات']) await expect(dlg).not.toContainText(t);
  });

  test(`${w}px: the number, the empty space (and «›») open the order; a control of the card never does — and the card stays where it was`, async ({ page }) => {
    await open(page, [w, h]);
    const c = orderCard(page, '181668'); const dlg = orderDrawer(page);
    const top = () => orderCard(page, '181668').evaluate((n) => Math.round(n.getBoundingClientRect().top)); const was = await top();
    const ways = [c.locator('.oc-id'), c.locator('.oc-name'), c.locator('.oc-cell.c-rest')]; if (w >= 720) ways.push(c.locator('.oc-go'));
    for (const way of ways) {
      await way.click();
      await expect(dlg.locator('#ddt')).toContainText('IB-181668');
      await expect(c).toHaveAttribute('data-open', ''); expect(await top()).toBe(was); // nothing unfolds under it
      await settled(page); await closeDrawer(page);
      await expect(c).not.toHaveAttribute('data-open'); expect(await top()).toBe(was);
    }
    // the controls: the box selects, the chips are their own lists, ⋮ its menu, the deposit its popup
    await c.locator('[data-osel]').click(); await expect(inside(page, '#obulk')).toBeVisible(); await c.locator('[data-osel]').click();
    for (const s of ['[data-st]', '[data-cf]']) { await c.locator(`select${s}`).click(); await page.keyboard.press('Escape'); }
    await c.locator('[data-more]').click(); await expect(inside(page, '#mpop')).toBeVisible(); await page.keyboard.press('Escape');
    await c.locator('[data-depop]').click(); const dep = page.locator('.modal', { hasText: 'عربون IB-181668' }); await expect(dep).toBeVisible();
    await page.keyboard.press('Escape'); await expect(dep).toHaveCount(0);
    await expect(dlg).toHaveCount(0); expect(mock.patches).toEqual([]);
    // «المتجر»: the source of every order today; the phone keeps three cells, in this order
    await expect(page.locator('#orders #list .oc-cell.c-soldOn .oc-v')).toHaveText(['الموقع', 'الموقع', 'الموقع']);
    const cells = await c.locator('.oc-cell').evaluateAll((l) => l.filter((x) => x.offsetWidth).map((x) => ({ t: x.querySelector('.oc-lb').textContent, r: x.getBoundingClientRect() })).sort((a, b) => a.r.top - b.r.top || b.r.left - a.r.left).map((x) => x.t));
    expect(cells).toEqual(w < 720 ? ['العربون', 'المتبقي', 'المتجر'] : ['تاريخ التأكيد', 'المتجر', 'المحافظة', 'طريقة الدفع', 'العربون', 'المتبقي']);
  });
}

test('1280px: the order card head is one line', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  mock = await setup(page, MORE_2B); seed2b(mock); await signIn(page);
  await openPage(page, 'orders'); await expect(orderCard(page, '181668')).toBeVisible();
  const lines = await R(page, (r) => [...r.querySelectorAll('.card[data-o] .och')].map((h) => { const k = [...h.querySelectorAll('.ocb,.oc-id,.oc-who,.oc-c-st,.oc-c-cf,.oc-c-dl,.oc-tot,.ibtn,.oc-go')].filter((x) => x.offsetWidth).map((x) => x.getBoundingClientRect()); const mid = k.map((x) => (x.top + x.bottom) / 2); return Math.round(Math.max(...mid) - Math.min(...mid)); }));
  expect(lines.length).toBeGreaterThan(1); expect(Math.max(...lines)).toBeLessThanOrEqual(1);
});

test('«التالي» / «السابق» and ↑ ↓ move from order to order in the same drawer; what is typed is asked about first; Esc gives the focus back to the order\'s number', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); const id = dlg.locator('#ddt'); const note = dlg.locator('textarea[data-f="note"]');
  const nav = (n) => dlg.locator(`[data-dnav="${n}"]`);
  await expect(nav(-1)).toBeDisabled(); // the first of the page
  await nav(1).click(); await expect(id).toContainText('IB-180686');
  await page.keyboard.press('ArrowDown'); await expect(id).toContainText('IB-180656'); await expect(nav(1)).toBeDisabled();
  await expect(orderCard(page, '180656')).toHaveAttribute('data-open', ''); await expect(inside(page, '.card[data-open]')).toHaveCount(1);
  await page.keyboard.press('ArrowUp'); await expect(id).toContainText('IB-180686'); await expect(dlg).toHaveCount(1);
  // typed and not saved: «ليس الآن» leaves it behind, «حفظ» saves it — then it moves
  await note.fill('مش هتتحفظ'); await nav(1).click();
  await expect(asked(page)).toBeVisible(); await expect(id).toContainText('IB-180686');
  await asked(page).locator('[data-ud]').click(); await expect(id).toContainText('IB-180656'); expect(mock.patches).toEqual([]);
  await nav(-1).click(); await expect(id).toContainText('IB-180686'); await expect(note).toHaveValue('');
  await note.fill('اتكلمنا'); await nav(-1).click(); await asked(page).locator('[data-us]').click();
  await expect(id).toContainText('IB-181668');
  await expect.poll(() => mock.patches).toEqual([{ table: 'orders', id: 180686, note: 'اتكلمنا' }]);
  await page.keyboard.press('Escape'); await expect(dlg).toHaveCount(0);
  expect(await focusOf(page)).toBe('card 181668');
});

test('reduced motion: the drawer is in its place from its first frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await open(page);
  const at = await R(page, (r) => { r.querySelector('.card[data-o="181668"] .oc-id').click(); const d = r.querySelector('#cdlg.odr'); const b = d.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), w: innerWidth, moving: d.getAnimations().length }; });
  expect(at).toEqual({ left: 1280 - 520, right: 1280, w: 1280, moving: 0 });
});

test('390px: the phone\'s back closes the drawer and stays on the page; with something typed it asks first', async ({ page }) => {
  await open(page, SIZES[2]);
  const place = () => page.evaluate(() => [window.scrollY, document.getElementById('orders').shadowRoot.querySelector('.card').getBoundingClientRect().top].map(Math.round)); const was = await place();
  const dlg = await openDrawer(page, '181668');
  await page.goBack(); await expect(dlg).toHaveCount(0); await expect(page).toHaveURL(/#orders$/);
  await openDrawer(page, '181668'); await closeDrawer(page); // and by ✕, which takes the entry back
  await expect.poll(() => page.evaluate(() => history.scrollRestoration)).toBe('auto'); expect(await place()).toEqual(was); // the list never jumps on the way back
  await openDrawer(page, '180686'); await dlg.locator('[data-dnav="1"]').click(); await expect(dlg.locator('#ddt')).toContainText('IB-180656'); // one entry, however far it moved
  await dlg.locator('textarea[data-f="note"]').fill('كلام');
  await page.goBack(); await expect(asked(page)).toBeVisible(); await expect(dlg).toHaveCount(1);
  await asked(page).locator('[data-ud]').click(); await expect(dlg).toHaveCount(0); await expect(page).toHaveURL(/#orders$/);
  expect(mock.patches).toEqual([]);
});

test('360px: a long status is cut with «…» and says its whole name in its tooltip; nothing scrolls sideways. The archive, the tracking and Bosta\'s mark are on the phone\'s card', async ({ page }) => {
  const LONG = 'مستني رد المبتكر على ميعاد التسليم';
  await open(page, [360, 740], (m) => {
    m.statusMap.push({ id: 90, system_status: LONG, woo_status: null, direction: 'both', sort: 3, base: 'جاري التنفيذ' });
    Object.assign(m.orders.find((o) => o.id === 180686), { status_custom: LONG });
    Object.assign(m.orders.find((o) => o.id === 181668), { bosta_cod_error: 'Delivery can not be updated' });
    m.orders.push({ ...m.orders.find((o) => o.id === 180686), id: 150002, number: '150002', status: 'مكتمل', woo_status: 'completed', status_custom: null, archived_at: new Date().toISOString() });
  });
  const chip = orderCard(page, '180686').locator('.oc-c-st .sdd');
  await expect(chip).toHaveAttribute('title', LONG); await expect(chip).toHaveClass(/s-/);
  expect(await chip.locator('.l > span').evaluate((n) => ({ cut: n.scrollWidth > n.clientWidth, dots: getComputedStyle(n).textOverflow }))).toEqual({ cut: true, dots: 'ellipsis' });
  await expect(orderCard(page, '180656').locator('.oc-c-cf .sdd')).toHaveClass(/s-yel/); // «في انتظار الرد»
  await expect(orderCard(page, '181668').locator('.oc-c-cf .sdd')).toHaveClass(/s-err/); // «غير مؤكد»
  await expect(orderCard(page, '181668').locator('[data-trk]')).toBeVisible(); await expect(orderCard(page, '181668').locator('[data-trk-err]')).toBeVisible();
  const wide = () => R(page, (r) => [document.documentElement.scrollWidth - innerWidth, ...[...r.querySelectorAll('#list .card')].map((c) => c.scrollWidth - c.clientWidth)].filter((x) => x > 0));
  expect(await wide()).toEqual([]);
  await inside(page, '[data-otab="arch"]').click();
  await expect(orderCard(page, '150002').locator('[data-arch-tag]')).toBeVisible(); expect(await wide()).toEqual([]);
});

test('390px: long names in the drawer — the maker\'s name and the place are cut with «…» from their end, what is beside them stays whole and in the row', async ({ page }) => {
  const EN = 'Rufaida Handmade Crafts & Home Accessories Store';
  await open(page, SIZES[2], (m) => { m.vendors[0].name = EN; Object.assign(m.orders.find((o) => o.id === 181668), { customer_city: 'مدينة العاشر من رمضان الحي الأول المجاورة السابعة والأربعين' }); });
  await openDrawer(page, '181668');
  const got = await R(page, (r) => { const cut = (n) => n.scrollWidth > n.clientWidth; const row = r.querySelector('#cdlg .omk'); const b = row.querySelector('.orow-h b'); const box = row.getBoundingClientRect(); const cust = r.querySelector('#cdlg .ocust');
    return { name: [cut(b), getComputedStyle(b).textOverflow, getComputedStyle(b).direction, b.title], beside: [...row.querySelectorAll('.orow-h .orow-s, .orow-h .ochip')].map(cut), out: [...row.querySelectorAll('.orow-bar *')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && (q.left < box.left || q.right > box.right); }).length, title: cut(cust.querySelector('b')), place: [cut(cust.querySelector('.orow-s')), getComputedStyle(cust.querySelector('.orow-s')).textOverflow] }; });
  expect(got).toEqual({ name: [true, 'ellipsis', 'ltr', EN], beside: [false, false], out: 0, title: false, place: [true, 'ellipsis'] });
});

test('what is chosen in the drawer\'s head shows at once and stays through a sync; it is written by «حفظ التعديلات» only', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); const st = dlg.locator('#dmeta select[data-f="st"]'); const chip = dlg.locator('#dmeta .dchip .sdd').first(); const save = dlg.locator('[data-eok]');
  await expect(save).toBeDisabled();
  await st.selectOption('جاهز للشحن');
  await expect(chip).toContainText('جاهز للشحن'); await expect(save).toBeEnabled(); expect(mock.patches).toEqual([]);
  await page.evaluate(() => document.dispatchEvent(new Event('ib:tracking'))); await page.evaluate(() => window.IBOrders.refetch('181668'));
  await expect(st).toHaveValue('جاهز للشحن'); await expect(chip).toContainText('جاهز للشحن'); await expect(save).toBeEnabled();
  await save.click(); await expect(dlg).toHaveCount(0);
  await expect.poll(() => mock.patches).toEqual([{ table: 'orders', id: 181668, status: 'جاهز للشحن' }]);
  await expect(orderCard(page, '181668').locator('.oc-c-st')).toContainText('جاهز للشحن');
});

test('a product\'s status is saved as it is chosen — also after the order was read again — and closing never asks about it, nor does «ليس الآن» take it back', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); const ss = (n) => drawerLine(page, n).locator('select[data-ss]');
  await page.evaluate(() => window.IBOrders.refetch('181668'));
  await ss(5001).selectOption('قيد التنفيذ'); await expect(ss(5001)).toHaveValue('قيد التنفيذ');
  await expect.poll(() => mock.patches).toEqual([{ table: 'order_items', id: 5001, status: 'قيد التنفيذ' }]);
  await expect(dlg.locator('[data-eok]')).toBeDisabled(); // nothing left to save
  await closeDrawer(page); await expect(asked(page)).toHaveCount(0);
  // with something else typed: «ليس الآن» drops that one only
  await openDrawer(page, '181668'); await ss(5002).selectOption('قيد التنفيذ');
  await dlg.locator('textarea[data-f="note"]').fill('مش هتتحفظ');
  await dlg.locator('.dact [data-cc]').click(); await asked(page).locator('[data-ud]').click(); await expect(dlg).toHaveCount(0);
  await expect.poll(() => mock.patches.length).toBe(2);
  expect(mock.patches[1]).toEqual({ table: 'order_items', id: 5002, status: 'قيد التنفيذ' });
  expect(await page.evaluate(() => window.OrdersApp.get('181668').subs.map((x) => x.ss))).toEqual(['قيد التنفيذ', 'قيد التنفيذ']);
});

test('a comment typed for a maker stays — with the focus and the caret — through a sync, another product\'s save and folding; closing asks and «حفظ» saves it', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); const cm = drawerLine(page, 5001).locator('textarea[data-ce]'); const T = 'اللون بيج مش أبيض';
  await cm.click(); await page.keyboard.type(T); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  const caret = () => R(page, (r) => { const a = r.activeElement; return a && a.dataset.ce ? [a.dataset.ce, a.selectionStart] : null; }); const at = await caret();
  expect(at[0]).toBe('5001');
  await page.evaluate(() => document.dispatchEvent(new Event('ib:tracking'))); await expect(cm).toHaveValue(T); expect(await caret()).toEqual(at);
  await page.evaluate(() => window.IBOrders.refetch('181668')); await expect(cm).toHaveValue(T); expect(await caret()).toEqual(at);
  await drawerLine(page, 5002).locator('select[data-ss]').selectOption('قيد التنفيذ'); await expect(cm).toHaveValue(T);
  const row = dlg.locator('[data-grp]').first(); await row.click(); await expect(cm).toBeHidden(); await row.click(); await expect(cm).toBeVisible(); await expect(cm).toHaveValue(T);
  await dlg.locator('.dact [data-cc]').click(); await expect(asked(page)).toBeVisible();
  await asked(page).locator('[data-us]').click(); await expect(dlg).toHaveCount(0);
  await expect.poll(() => mock.patches.filter((p) => p.comment !== undefined)).toEqual([{ table: 'order_items', id: 5001, comment: T }]);
});

test('the deposit from the drawer: its popup over it, the numbers follow in place and the focus comes back to the button', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '180686'); const dep = dlg.locator('[data-dsum] [data-depop]');
  await dep.click(); const m = page.locator('.modal', { hasText: 'عربون IB-180686' }); await expect(m).toBeVisible();
  await m.locator('#amount').fill('500'); await m.getByRole('button', { name: 'حفظ', exact: true }).click(); await expect(m).toHaveCount(0);
  await expect(dep).toContainText('500 ج.م'); await expect(dlg.locator('[data-dsum]')).toContainText(/المتبقي بعد العربون\s*502 ج.م/);
  await expect(dep).toBeFocused(); await expect(dlg.locator('[data-eok]')).toBeDisabled();
  await expect(orderCard(page, '180686').locator('.c-dep')).toContainText('500 ج.م'); await expect(orderCard(page, '180686').locator('.c-rest')).toContainText('502 ج.م');
});

test('⋮ in the drawer\'s head is the order\'s own menu over it; «تعديل» opens over the drawer with its calendar under its own date field, and what it saves shows in the drawer', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); const more = dlg.locator('.dact [data-more]');
  await more.click(); const menu = inside(page, '#cscrim #mpop'); await expect(menu).toBeVisible(); await expect(menu.locator('[data-ma="edit"]')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(dlg).toBeVisible(); await expect(more).toBeFocused();
  await more.click(); await menu.locator('[data-ma="edit"]').click();
  const edit = popupOverDrawer(page); await expect(edit).toBeVisible(); await expect(dlg).toHaveCount(1);
  await edit.locator('[data-f="cdate"]').click();
  const gap = await R(page, (r) => { const f = r.querySelector('#cdlg:not(.odr) .ec-date').getBoundingClientRect(); const p = r.querySelector('#dpop').getBoundingClientRect(); return [Math.round(p.top - f.bottom), Math.round(p.right - f.right)]; });
  expect(gap).toEqual([4, 0]);
  const day = cairoDay(-1); const [y, mo, d] = day.split('-');
  await edit.locator('[data-f="cdate"]').fill(`${d}/${mo}/${y}`); await page.keyboard.press('Enter');
  await edit.locator('[data-f="note"]').fill('اتعدّل من البوب أب'); await edit.locator('[data-eok]').click(); await expect(edit).toHaveCount(0);
  await expect(dlg.locator('[data-f="cdate"]')).toHaveValue(`${d}/${mo}/${y}`); await expect(dlg.locator('textarea[data-f="note"]')).toHaveValue('اتعدّل من البوب أب');
  await expect(dlg.locator('[data-eok]')).toBeDisabled(); // it is the saved order: nothing to ask about
  await closeDrawer(page); await expect(asked(page)).toHaveCount(0);
});

test('«تعديل العنوان» from the drawer: the address, the closed row and the head follow, and the focus stays on it', async ({ page }) => {
  await open(page);
  const dlg = await openDrawer(page, '181668'); await openRow(page, 'cust'); await dlg.locator('[data-eaddr]').click();
  const a = popupOverDrawer(page); await expect(a).toBeVisible();
  await a.locator('#ast').selectOption({ index: 2 }); await a.locator('#aar').selectOption({ index: 1 }); await a.locator('#aad').fill('12 شارع التجربة الدور التالت');
  const gov = (await a.locator('#ast option:checked').textContent()).trim();
  await a.locator('[data-aok]').click(); await expect(a).toHaveCount(0);
  await expect(dlg.locator('[data-addr-now]')).toContainText('12 شارع التجربة الدور التالت'); await expect(dlg.locator('.odr-who')).toContainText(gov); await expect(dlg.locator('[data-orow="cust"]')).toContainText(gov);
  await expect(dlg.locator('[data-orow="cust"]')).toHaveAttribute('aria-expanded', 'true'); await expect(dlg.locator('[data-eaddr]')).toBeFocused();
});

// a laptop's window is about 640px high: with the field in its middle the calendar has room neither under it nor over it — it opened on the
// field itself, and the press that opened it shut it again
test('a low window: the calendar opens beside a date field in the middle of the drawer, stays open after the press, and saves the day', async ({ page }) => {
  await open(page, [1366, 640]);
  const dlg = await openDrawer(page, '181668'); const field = dlg.locator('[data-fi="ex:5001"]'); const cal = inside(page, '#dpop');
  await dlg.locator('#dbody').evaluate((b) => { const f = b.querySelector('[data-fi="ex:5001"]').closest('.dpf').getBoundingClientRect(); b.scrollTop += f.top - 310; });
  await field.click(); await expect(cal).toHaveAttribute('data-dir', 'side'); await expect(cal).toBeVisible();
  const box = await R(page, (r) => { const f = r.querySelector('#cdlg.odr [data-fi="ex:5001"]').closest('.dpf').getBoundingClientRect(); const p = r.querySelector('#dpop').getBoundingClientRect(); return { over: !(p.right <= f.left || p.left >= f.right || p.bottom <= f.top || p.top >= f.bottom), in: p.top >= 0 && p.bottom <= innerHeight && p.left >= 0 && p.right <= innerWidth }; });
  expect(box).toEqual({ over: false, in: true });
  const day = cairoDay(0); await cal.locator(`.d[data-dv="${day}"]`).click(); await expect(cal).toHaveCount(0);
  await expect.poll(() => mock.patches).toEqual([{ table: 'order_items', id: 5001, expected_at: day }]);
  await expect(field).not.toHaveValue('');
  // the making days' bar has its width (it was drawn 0px wide)
  expect(await drawerLine(page, 5001).locator('.scnt .trk').evaluate((n) => n.getBoundingClientRect().width)).toBeGreaterThan(200);
});

// T1b (docs/superpowers/plans/2026-12-28-third-party.md): «المتجر» is orders.sold_on, and ⋮ of an order sold on a shop has its page there and its status there
const PAGE_THERE = 'https://seller.example/orders/171-1'; // a name that is nobody's: the browser warms a link's host up when the mouse is over it
const SHOP = (m) => { m.orders.find((o) => o.id === 181668).sold_on = 'amazon'; m.orders.find((o) => o.id === 180686).sold_on = null; m.tp.orders[0].url = PAGE_THERE; }; // 180656 stays the site's
const refReads = () => mock.requests.filter((r) => r === 'GET /rest/v1/tp_orders').length;
const orderMenu = async (page, id) => { await orderCard(page, id).locator('[data-more]').click(); const m = inside(page, '#mpop'); await expect(m).toBeVisible(); return m; };
for (const size of [SIZES[0], SIZES[2]]) {
  test(`${size[0]}px: «المتجر» on the card and in the drawer is the store the order was sold on — «—» when nobody read it, never «الموقع»`, async ({ page }) => {
    await open(page, size, SHOP);
    const store = (id) => orderCard(page, id).locator('.oc-cell.c-soldOn .oc-v');
    await expect(store('181668')).toHaveText('أمازون'); await expect(store('180656')).toHaveText('الموقع');
    await expect(store('180686')).toHaveText('—'); await expect(store('180686')).toHaveClass(/dash/);
    const cell = (dlg) => dlg.locator('.dsk', { hasText: 'المتجر' }).locator('b');
    const dlg = await openDrawer(page, '181668'); await expect(cell(dlg)).toHaveText('أمازون'); await closeDrawer(page);
    await openDrawer(page, '180686'); await expect(cell(dlg)).toHaveText('—');
  });
  test(`${size[0]}px: ⋮ of an order sold on a shop — «افتح على المنصة» opens its page there, and «غيّر الحالة على المنصة» is locked, says why and does nothing`, async ({ page, context }) => {
    await context.route('https://seller.example/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>seller central</title>' }));
    await open(page, size, SHOP); expect(refReads()).toBe(0); // nothing is asked before a menu opens
    let m = await orderMenu(page, '180656'); await expect(m.locator('[data-tpi]')).toHaveCount(0); await page.keyboard.press('Escape'); expect(refReads()).toBe(0);
    m = await orderMenu(page, '181668');
    const link = m.locator('a[data-tpi="platform_open"]'); await expect(link).toHaveText('افتح على المنصة');
    await expect(link).toHaveAttribute('href', PAGE_THERE); await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const st = m.locator('[data-tpi="platform_status"]'); await expect(st).toHaveAttribute('aria-disabled', 'true');
    await expect(st).toContainText('غيّر الحالة على المنصة'); await expect(st).toContainText('لسه بتتغيّر من لوحة أمازون نفسها');
    await st.click({ force: true }); /* a real press: Playwright waits for a locked item to open */ await expect(m).toBeVisible(); expect(mock.tp.writes).toEqual([]); expect(mock.patches).toEqual([]);
    const at = await m.boundingBox(); expect(at.x).toBeGreaterThanOrEqual(0); expect(at.x + at.width).toBeLessThanOrEqual(size[0]);
    // the arrows walk over the locked item and the link alike, and the link opens its own tab
    await page.keyboard.press('Escape'); m = await orderMenu(page, '181668'); await page.keyboard.press('ArrowDown'); await expect(link).toBeFocused();
    await page.keyboard.press('ArrowDown'); await expect(st).toBeFocused(); await page.keyboard.press('ArrowUp');
    const tab = context.waitForEvent('page'); await page.keyboard.press('Enter'); expect((await tab).url()).toBe(PAGE_THERE);
    await expect(m).toHaveCount(0); expect(refReads()).toBe(1); // the address is read once
  });
}
test('⋮ in the drawer has them too; the item waits in its place for the address, and an order with none — or a read that failed — says so', async ({ page }) => {
  let go = null; const held = new Promise((r) => { go = r; });
  await open(page, SIZES[0], (m) => { SHOP(m); m.orders.find((o) => o.id === 180686).sold_on = 'jumia'; });
  await page.route('**/rest/v1/tp_orders*', async (r) => { await held; await r.fallback(); });
  const dlg = await openDrawer(page, '181668'); await dlg.locator('.dact [data-more]').click();
  const menu = inside(page, '#cscrim #mpop'); const op = menu.locator('[data-tpi="platform_open"]');
  await expect(op).toHaveAttribute('aria-busy', 'true'); const y = (await op.boundingBox()).y;
  await page.keyboard.press('ArrowDown'); await expect(op).toBeFocused(); go();
  await expect(op).toHaveAttribute('href', /171-1$/); await expect(op).toBeFocused(); expect((await op.boundingBox()).y).toBe(y);
  await page.keyboard.press('Escape'); await closeDrawer(page); await page.unroute('**/rest/v1/tp_orders*');
  const m = await orderMenu(page, '180686'); const none = m.locator('[data-tpi="platform_open"]');
  await expect(none).toContainText('مفيش لينك للأوردر ده'); await expect(none).toHaveAttribute('aria-disabled', 'true'); await page.keyboard.press('Escape');
  await page.route('**/rest/v1/tp_orders*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"down"}' }));
  await orderMenu(page, '180686'); await expect(none).toContainText('اللينك ماتقراش'); await expect(none).not.toContainText('مفيش لينك');
});
