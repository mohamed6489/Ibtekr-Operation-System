import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec («عيد تصميم بواباب اضافة تنبيه بشكل منظم و احترافي» — docs/superpowers/plans/2026-12-03-alert-form.md): the alert's popup
// as numbered section cards — each title with what it is for under it, its fields side by side and no field label repeating its title —
// and beside them from 1100px a side that stays in sight: the alert as the bell will show it (its name and template as they are typed)
// and a summary of every choice with how it is sent; under the sections on a phone. A refused save says why beside «حفظ»; a variable
// chip goes where the caret is. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007c1'; const S1 = '00000000-0000-4000-8000-0000000007c2';
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'الأوردرات', sort: 0 }],
  rules: [{ id: 'r1', section_id: S1, name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['cs'], channels: ['bell'], mode: 'single', conds: [] }],
};
const SECTIONS = ['تفاصيل التنبيه', 'الطريقة والأهمية', 'وقت الإرسال', 'مرات التكرار', 'تفاصيل الظهور', 'تفاصيل الإرسال', 'قالب الرسالة'];
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
async function edit(page) {
  await page.locator('[data-nr-tree] [data-nr-rule="r1"]').locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
const sum = (form, k) => form.locator('[data-nr-summary] [data-nr-sum="' + k + '"] dd');

test('the sections: seven numbered cards in order, each with what it is for under its title, no field label repeating it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const form = await edit(page);
  const secs = form.locator('.nr-sec');
  await expect(secs.locator('.nr-sec-h b')).toHaveText(SECTIONS);
  await expect(secs.locator('.nr-step')).toHaveText(SECTIONS.map((_, i) => String(i + 1)));
  const shape = await secs.evaluateAll((L) => L.map((s) => {
    const t = s.querySelector('.nr-sec-h b'); const n = s.querySelector('.nr-sec-note'); const tb = t.getBoundingClientRect(); const nb = n ? n.getBoundingClientRect() : null;
    const labels = [...s.querySelectorAll('.field > label, .field > .flabel, .t-label')].map((x) => x.textContent.replace(/\s*\*\s*$/, '').trim());
    return { title: t.textContent, note: !!n && nb.top >= tb.bottom - 1, labelled: s.getAttribute('aria-labelledby') === t.id, repeats: labels.filter((x) => x === t.textContent) };
  }));
  for (const s of shape) expect(s, s.title).toEqual({ title: s.title, note: true, labelled: true, repeats: [] });
  // the time and its kind side by side; «يتكرر» under «وقت الإرسال» in its own card
  const [kind, at] = [await form.locator('#nr-when').boundingBox(), await form.locator('[data-send-time="nr-at"]').boundingBox()];
  expect(Math.abs(kind.y - at.y)).toBeLessThan(40); expect(at.x + at.width).toBeLessThanOrEqual(kind.x + 1); // RTL: the hour on the left of the list
  await expect(form.locator('[data-nr-sec="repeat"] #nr-repeat')).toBeVisible();
});

test('the side (1440): the bell\'s card and the summary stay in sight while the sections scroll; they follow the choices and what is typed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const form = await edit(page);
  const side = form.locator('aside.nr-side');
  const [sb, mb] = [await side.boundingBox(), await form.locator('.nr-f-main').boundingBox()];
  expect(sb.x + sb.width).toBeLessThanOrEqual(mb.x + 1); // RTL: the sections first (right), the side on the left
  await expect(side.locator('[data-nr-card-prev]')).toContainText('أوردر غير مؤكد');
  await expect(sum(form, 'what')).toHaveText('الأوردرات الرئيسية › حالة التأكيد › غير مؤكد');
  await expect(sum(form, 'mode')).toHaveText('فردي');
  await expect(sum(form, 'when')).toHaveText('9:00 ص · كل 24 ساعة');
  await expect(sum(form, 'show')).toHaveText('حتى تغيير الوضع');
  await expect(sum(form, 'channels')).toHaveText('الجرس');
  await expect(sum(form, 'roles')).toHaveText('خدمة العملاء');
  await expect(side.locator('[data-nr-how]')).toHaveText('بيتبعت لكل حاجة في الوضع ده ويتجدد بالتكرار طول ما هي فيه.');
  // the sections scroll, the side stays where it is
  const top0 = (await side.boundingBox()).y;
  await form.locator('.modal-b').evaluate((b) => { b.scrollTop = b.scrollHeight; });
  await expect.poll(async () => Math.abs((await side.boundingBox()).y - top0) < 2).toBe(true);
  // a choice: the summary follows (the form draws again)
  await form.locator('#nr-repeat').click(); await page.getByRole('option', { name: 'أسبوعيًا', exact: true }).click();
  await expect(sum(form, 'when')).toHaveText('9:00 ص · أسبوعيًا');
  await form.locator('[data-nr-roles] [role=checkbox]', { hasText: 'حسابات' }).click();
  await expect(sum(form, 'roles')).toHaveText('خدمة العملاء، حسابات');
  await form.locator('[data-nr-audience] [role=radio]', { hasText: 'مدير' }).click();
  await expect(sum(form, 'roles')).toHaveText('خدمة العملاء، حسابات — للمديرين بس');
  // the name as it is typed: the card in the side follows, the field keeps its caret
  await form.locator('#nr-name').fill('أوردر محتاج تأكيد');
  await expect(side.locator('[data-nr-card-prev] .tt')).toContainText('أوردر محتاج تأكيد');
  await expect(form.locator('#nr-name')).toBeFocused();
});

test('the template: a variable chip goes where the caret is, the card follows; «حط القالب الأساسي» beside the label goes once there is text', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const form = await edit(page);
  const tpl = form.locator('#nr-tpl');
  await expect(form.locator('[data-nr-tpl-default]')).toBeVisible();
  // beside «نص التنبيه» — above the box, not over it
  const [btn, box] = [await form.locator('[data-nr-tpl-default]').boundingBox(), await tpl.boundingBox()];
  expect(btn.y + btn.height).toBeLessThanOrEqual(box.y + 1);
  await tpl.fill('أوردر من ');
  await form.locator('[data-nr-vars] [data-nr-var="العميل"]').click();
  await expect(tpl).toHaveValue('أوردر من {العميل}');
  await expect(tpl).toBeFocused();
  await expect(form.locator('aside.nr-side [data-nr-card-prev]')).toContainText('أوردر من منى أحمد');
  await expect(form.locator('[data-nr-tpl-default]')).toHaveCount(0);
  // in the middle of the text: where the caret is
  await tpl.evaluate((t) => { t.focus(); t.setSelectionRange(6, 6); });
  await form.locator('[data-nr-vars] [data-nr-var="الرقم"]').click();
  await expect(tpl).toHaveValue('أوردر {الرقم}من {العميل}');
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(mock.notif.rules.find((r) => r.id === 'r1').template).toBe('أوردر {الرقم}من {العميل}');
});

test('a refused save says why beside «حفظ» — in sight wherever the form is scrolled; nothing picked = «لسه» in the summary', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  await page.locator('[data-nr-add="' + S1 + '"]').click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'إضافة تنبيه' });
  await expect(form).toBeVisible();
  await expect(form.locator('aside.nr-side .nr-side-empty')).toContainText('وهتشوف هنا الكارت');
  await expect(sum(form, 'what')).toHaveText('لسه'); await expect(sum(form, 'roles')).toHaveText('لسه');
  await form.locator('.modal-b').evaluate((b) => { b.scrollTop = b.scrollHeight; });
  await form.locator('[data-nr-save]').click();
  const err = form.locator('.modal-f .nr-foot-err');
  await expect(err).toHaveText('اكتب اسم التنبيه'); await expect(err).toBeInViewport();
  await expect(form.locator('.ferr')).toHaveCount(1);
  await form.locator('#nr-name').fill('العهدة');
  await form.locator('[data-nr-save]').click();
  await expect(err).not.toHaveText('اكتب اسم التنبيه'); // the next reason, in the same place
  await expect(form.locator('.ferr')).toHaveCount(1);
});

test('a phone (390): one column — the sections, then the bell\'s card and the summary; the choices one under the other; nothing off the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  const form = await edit(page);
  const out = await form.evaluate((m) => {
    const main = m.querySelector('.nr-f-main').getBoundingClientRect(); const side = m.querySelector('aside.nr-side .nr-side-card').getBoundingClientRect();
    const radios = [...m.querySelectorAll('[data-nr-audience] [role=radio]')].map((r) => r.getBoundingClientRect());
    const wide = [...m.querySelectorAll('.modal-b *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).length;
    return { stacked: side.top >= main.bottom - 1, sameCol: Math.abs(side.left - main.left) < 2 && Math.abs(side.width - main.width) < 2,
      oneEach: radios.every((r, i) => i === 0 || r.top > radios[i - 1].top), sw: document.documentElement.scrollWidth, vw: innerWidth, wide };
  });
  expect(out).toEqual({ stacked: true, sameCol: true, oneEach: true, sw: 390, vw: 390, wide: 0 });
  await expect(form.locator('.nr-sec-note').first()).toBeVisible(); // the line under the title stays on a phone
});

// 0215 (Safwat 5 Dec — docs/superpowers/plans/2026-12-05-wa-three-kinds.md decision 3): the team's WhatsApp goes from a team's number only —
// with WhatsApp's switch on and none of the team linked, the form says so by the channel and in its summary; a linked one says nothing
const waOn = () => { const row = mock.settings.find((r) => r.section === 'notif'); if (row) row.data = { ...(row.data || {}), channels: { email: true, whatsapp: true } }; else mock.settings.push({ section: 'notif', data: { channels: { email: true, whatsapp: true } } }); };
test('0215: the team\'s WhatsApp — no team number linked: «مفيش رقم واتساب للفريق مربوط» by the channel and in the summary', async ({ page }) => {
  waOn();
  await signIn(page);
  const form = await edit(page);
  const ch = form.locator('[data-nr-channels]');
  await expect(ch).toContainText('واتساب (مفيش رقم واتساب للفريق مربوط)');
  await ch.getByText(/^واتساب/).click();
  await expect(sum(form, 'channels')).toContainText('مفيش رقم واتساب للفريق مربوط');
});
test('0215: the team\'s WhatsApp — a team\'s number linked: no word by the channel', async ({ page }) => {
  waOn();
  mock.cs.channels.push({ id: 'wa5', name: 'واتساب 5 · الفريق', audience: 'team', kind: 'meta', status: 'connected', number: null, cap_per_day: 250, since: null, last_message_at: null, meta: {}, updated_at: null });
  await signIn(page);
  const form = await edit(page);
  await expect(form.locator('[data-nr-channels]')).toContainText('واتساب');
  await expect(form.locator('[data-nr-channels]')).not.toContainText('مفيش رقم واتساب للفريق');
});

// 0283 (Safwat 22 Dec — «إختيار الرقم اللي ابعت منوا التنبيه … و للفريق خط الفريق»): with WhatsApp picked, the form offers the numbers of
// the recipient's kind only, each with its state, and the summary says which one; a number set to «رد آلي بس» is never offered, and a
// saved number that no longer fits the recipient is dropped on its own
const addNum = (id, audience, status, name, uses) => mock.cs.channels.push({ id, name, audience, kind: 'meta', status, number: null, cap_per_day: 250, uses: uses || 'both', since: null, last_message_at: null, meta: {}, updated_at: null });
test('0283: the alert says which number it goes out from — the team\'s numbers only, and «رد آلي بس» is not one of them', async ({ page }) => {
  waOn();
  addNum('wa5', 'team', 'connected', 'فريق 1');
  addNum('wa6', 'team', 'disconnected', 'فريق 2');
  addNum('wa7', 'customers', 'connected', 'عملاء 2');            // another kind: never offered
  addNum('wa8', 'team', 'connected', 'ردود بس', 'auto');          // the auto-reply's own number: never carries an alert
  await signIn(page);
  const form = await edit(page);
  await form.locator('[data-nr-channels]').getByText(/^واتساب/).click();
  await expect(form.locator('[data-nr-wa]')).toBeVisible();
  await form.locator('#nr-wa-number').click();
  const menu = page.locator('[role=listbox], .menu').last();
  expect((await menu.getByRole('option').allTextContents()).map((x) => x.trim()))
    .toEqual(['تلقائي (السيستم يختار)', 'فريق 1 — مربوط', 'فريق 2 — مش مربوط']);
  await menu.getByRole('option', { name: 'فريق 2 — مش مربوط' }).click();
  await expect(sum(form, 'channels')).toContainText('من فريق 2');
  await form.locator('[data-nr-save]').click();
  await expect(form).toBeHidden();
  expect(mock.notif.rules.find((r) => r.id === 'r1').wa_number).toBe('wa6');
});
test('0283: a saved number that stopped doing the alerts is dropped on its own', async ({ page }) => {
  waOn();
  addNum('wa5', 'team', 'connected', 'فريق 1', 'auto');   // the admin moved it to the auto-reply after the rule had picked it
  mock.notif.rules[0].wa_number = 'wa5';
  await signIn(page);
  const form = await edit(page);
  await form.locator('[data-nr-channels]').getByText(/^واتساب/).click();
  await expect(form.locator('[data-nr-wa]')).toHaveCount(0);           // no number of the kind does the alerts: nothing to pick
  await expect(sum(form, 'channels')).not.toContainText('من فريق 1');
  await form.locator('[data-nr-save]').click();
  await expect(form).toBeHidden();
  expect(mock.notif.rules.find((r) => r.id === 'r1').wa_number ?? null).toBe(null);
});
