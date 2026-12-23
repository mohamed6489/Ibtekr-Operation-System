import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 22 Dec («عايز وقت الهدوء يبقي اسمها عام و كمان يضاف سكشن جديد فوق وقت الهدوء هيبقي لرقم التنبيه الافتراضي واحد للعملاء هحدد انهي رقم
// من ارقام العملاء اللي متسجلة علي السيستم اللي هيتبعت منها التنبيهات و هكذا في المبتكرين» — docs/superpowers/plans/2026-12-22-alert-wa-number.md
// decisions 12–16): «الإعدادات › التنبيهات › عام» — the default number the customers' and the makers' WhatsApp alerts go out from, over the
// quiet time. Kept in the settings row «notif_wa»; the engine's side is tests/functions/wa-numbers.test.mjs and notify's own tests. Mock only.
const M1 = '00000000-0000-4000-8000-0000000007a1'; const S1 = '00000000-0000-4000-8000-0000000007a2';
const RULE = (x) => ({ section_id: S1, repeat: '24h', show: 'until_state', hours: 0, roles: [], channels: ['whatsapp'], mode: 'single', conds: [], at: '09:00', instant: true, ...x });
const TREE = { sections: [{ id: M1, parent_id: null, name: 'خدمة العملاء', sort: 0 }, { id: S1, parent_id: M1, name: 'الأوردرات', sort: 0 }],
  rules: [RULE({ id: 'c1', name: 'أوردرك اتشحن', element: 'customers', type: 'order_status', state: 'قيد الشحن', customer_tpl: '' }),
    RULE({ id: 'm1', name: 'أوردر متأخر', element: 'makers', type: 'making', state: 'late', instant: false, roles: ['cs'], channels: ['bell', 'whatsapp'], makers: true, maker_tpl: '' })] };
let mock = null; let pageErrors = [];
// the numbers as they may be on the system: two for the customers and two for the makers (one of each linked), the team's, and one that
// only answers by itself («رد آلي بس»)
const put = (id, name, audience, status, x) => { const base = mock.cs.channels.find((c) => c.id === 'wa1'); let c = mock.cs.channels.find((y) => y.id === id);
  if (!c) { c = { ...base, id }; mock.cs.channels.push(c); } Object.assign(c, { name, audience, kind: 'qr', status, number: null, uses: 'both' }, x || {}); };
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
  put('wa1', 'واتساب 1', 'customers', 'disconnected'); put('wa2', 'متابعة المبتكرين', 'vendors', 'connected', { number: '201000000002' });
  put('wa4', 'فريق', 'team', 'connected'); put('wa5', 'مبتكرين 2', 'vendors', 'disconnected');
  put('wa6', 'خدمة العملاء', 'customers', 'connected', { number: '201000000006' }); put('wa7', 'ردود بس', 'customers', 'connected', { uses: 'auto' });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function open(page, size) {
  if (size) await page.setViewportSize(size);
  await page.goto('/'); await page.fill('#lg-id', 'admin.dev@ibtekr.local'); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click(); await general(page);
}
async function general(page) { // signed in already (after a refresh too)
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(page.locator('[data-nd]')).toBeVisible();
}
const kind = (page, k) => page.locator('[data-nd-kind="' + k + '"]');
const saveOf = (page) => page.locator('[data-nd-save]');
const row = () => (mock.settings.find((x) => x.section === 'notif_wa') || {}).data;
const options = async (page, k) => { await kind(page, k).locator('#nd-' + k).click(); return (await page.getByRole('option').allTextContents()).map((x) => x.replace(/\s+/g, ' ').trim()); };

test('«عام»: the default number over the quiet time; each kind picks from its own numbers that send alerts, saved with its «حفظ» in a row of its own', async ({ page }) => {
  await open(page);
  await expect(page.locator('#pg-settings .card h2')).toHaveText(['رقم التنبيه الافتراضي', 'وقت الهدوء']);
  await expect(saveOf(page)).toBeDisabled();
  // nothing picked yet: the system's own pick, said by its name, and linked
  await expect(kind(page, 'customers').locator('[data-nd-line]')).toHaveText('السيستم بيختار لوحده — دلوقتي من «خدمة العملاء».');
  await expect(kind(page, 'customers').locator('.tg')).toHaveText('متصل');
  expect(await options(page, 'customers')).toEqual(['تلقائي — السيستم يختار', 'واتساب 1مش مربوط · بالـ QR', 'خدمة العملاءمتصل · بالـ QR']); // never a makers' or a team's number, nor «رد آلي بس»
  await page.getByRole('option', { name: /^خدمة العملاء/ }).click();
  await expect(kind(page, 'customers').locator('#nd-customers')).toContainText('خدمة العملاء');
  await expect(kind(page, 'customers').locator('#nd-customers')).toBeFocused(); // the keyboard stays where it was
  await expect(kind(page, 'customers').locator('[data-nd-line]')).toHaveText('رقم بالـ QR · +201000000006');
  await expect(saveOf(page)).toBeEnabled(); expect(row()).toBeUndefined(); // nothing goes till «حفظ»
  await expect(page.locator('#pg-settings .save-bar')).toHaveCount(0); // its own «حفظ», not the settings page's
  // a number that is not linked says what happens till it is
  expect(await options(page, 'vendors')).toEqual(['تلقائي — السيستم يختار', 'متابعة المبتكرينمتصل · بالـ QR', 'مبتكرين 2مش مربوط · بالـ QR']);
  await page.getByRole('option', { name: /^مبتكرين 2/ }).click();
  await expect(kind(page, 'vendors').locator('.tg')).toHaveText('مش مربوط');
  await expect(kind(page, 'vendors').locator('[data-nd-line]')).toContainText('لحد ما يتربط، الرسايل بتطلع من رقم تاني من أرقام المبتكرين.');
  await saveOf(page).click();
  await expect.poll(row).toEqual({ customers: 'wa6', vendors: 'wa5' }); // «حفظ» is disabled from the press on — the row itself says it is saved
  await expect(saveOf(page)).toBeDisabled();
  // read back after a refresh
  await page.reload(); await general(page);
  await expect(kind(page, 'customers')).toHaveAttribute('data-nd-value', 'wa6'); await expect(kind(page, 'vendors')).toHaveAttribute('data-nd-value', 'wa5');
  // back to «تلقائي»: the kind leaves the row
  await options(page, 'vendors'); await page.getByRole('option', { name: /^تلقائي/ }).click(); await saveOf(page).click();
  await expect.poll(row).toEqual({ customers: 'wa6' }); await expect(saveOf(page)).toBeDisabled();
});

test('the alert\'s form names the default: a customer\'s alert goes out from it till the alert has a number of its own', async ({ page }) => {
  mock.settings.push({ section: 'notif_wa', data: { customers: 'wa6', vendors: 'wa2' }, updated_at: '2026-12-01T00:00:00Z', updated_by: null });
  await open(page);
  await page.locator('[data-nf-views] [data-nf-view="details"]').click();
  const edit = async (id) => { await page.locator('[data-nr-rule="' + id + '"]').getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تعديل' }).click();
    const f = page.locator('.modal.nr-modal'); await expect(f).toBeVisible(); return f; };
  const f = await edit('c1');
  await expect(f.locator('#nr-wa-number')).toContainText('الافتراضي — خدمة العملاء');
  await expect(f.locator('[data-nr-wa-help]')).toContainText('بيتغيّر من تاب «عام»');
  await expect(f.locator('[data-nr-sum="channels"] dd')).toContainText('من خدمة العملاء (الافتراضي)');
  await f.locator('#nr-wa-number').click(); await page.getByRole('option', { name: 'واتساب 1 — مش مربوط' }).click();
  await expect(f.locator('[data-nr-sum="channels"] dd')).toContainText('من واتساب 1'); await expect(f.locator('[data-nr-sum="channels"] dd')).not.toContainText('الافتراضي');
  await f.getByRole('button', { name: 'إلغاء', exact: true }).click(); await expect(f).toHaveCount(0);
  // an alert to the team and its maker: only the makers have a default here, said with its kind
  const g = await edit('m1');
  await expect(g.locator('#nr-wa-number')).toContainText('الافتراضي — المبتكرين: متابعة المبتكرين');
});

test('a number added after the page was read shows when the tab is opened again; one that no longer sends alerts says so; none linked or none at all = what to do', async ({ page }) => {
  mock.settings.push({ section: 'notif_wa', data: { customers: 'wa7' }, updated_at: '2026-12-01T00:00:00Z', updated_by: null }); // picked before it became «رد آلي بس»
  await open(page);
  await expect(kind(page, 'customers').locator('[data-nd-gone]')).toContainText('مابقاش بيبعت تنبيهات للعملاء');
  await expect(kind(page, 'customers')).toHaveAttribute('data-nd-value', '');
  await saveOf(page).click(); await expect(kind(page, 'customers').locator('[data-nd-gone]')).toHaveCount(0); expect(row()).toEqual({}); // «تلقائي» saved
  // a new customers' number (from «الربط بالمنصات»), and the makers' one off
  put('wa8', 'عملاء جديد', 'customers', 'connected'); put('wa2', 'متابعة المبتكرين', 'vendors', 'disconnected');
  await page.locator('[data-nf-views] [data-nf-view="details"]').click(); await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(kind(page, 'customers').locator('[data-nd-line]')).toHaveText('السيستم بيختار لوحده — الرقم اللي بيكلّمنا عليه، وإلا «خدمة العملاء».');
  expect(await options(page, 'customers')).toContain('عملاء جديدمتصل · بالـ QR'); await page.keyboard.press('Escape');
  await expect(kind(page, 'vendors').locator('[data-nd-line]')).toContainText('مفيش رقم مربوط من أرقام المبتكرين');
  // every customers' number answers only: nothing to pick, and the way to change that
  for (const id of ['wa1', 'wa6', 'wa8']) mock.cs.channels.find((c) => c.id === id).uses = 'auto';
  await page.locator('[data-nf-views] [data-nf-view="details"]').click(); await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(kind(page, 'customers').locator('#nd-customers')).toHaveCount(0);
  await expect(kind(page, 'customers').locator('[data-nd-line]')).toContainText('أرقام العملاء كلها «رد آلي بس»');
  await kind(page, 'customers').locator('[data-nd-link]').click();
  await expect(page).toHaveURL(/#settings-integrations$/); await expect(page.locator('[data-itabs] [role="tab"][aria-selected="true"]')).toHaveText(/واتساب/);
});

test('the numbers did not load: said as it is with «جرّب تاني» — never «no number on the system» —, and the saved ones are kept; a seller without makers has the customers\' kind alone', async ({ page }) => {
  mock.settings.push({ section: 'notif_wa', data: { customers: 'wa6', vendors: 'wa2' }, updated_at: '2026-12-01T00:00:00Z', updated_by: null });
  // the page's own read of the numbers alone (customer service reads the same table for itself)
  const nums = (u) => u.pathname.endsWith('/rest/v1/cs_channels') && (u.searchParams.get('select') || '').startsWith('id,name,audience,kind,number,status');
  // they answer again with the press on «جرّب تاني» and not before it: a page that draws itself again reads them by itself, and a link gone
  // before the test pressed it was this test's flake (CI 22 Dec)
  await page.addInitScript(() => { window.__again = false; document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-nd-link]')) window.__again = true; }, true); });
  await page.route(nums, async (r) => { if (await page.evaluate(() => window.__again)) await r.fallback(); else await r.fulfill({ status: 500, json: { message: 'down' } }); }); await open(page);
  for (const k of ['customers', 'vendors']) { await expect(kind(page, k).locator('[data-nd-line]')).toHaveText('أرقام الواتساب ماتقرتش دلوقتي. جرّب تاني'); await expect(kind(page, k).locator('#nd-' + k)).toHaveCount(0); }
  await expect(saveOf(page)).toBeDisabled(); // nothing to save: what was picked stays
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('ib:settings'))); // the page draws itself again: still said, still there to press
  await expect(kind(page, 'vendors').locator('[data-nd-line]')).toHaveText('أرقام الواتساب ماتقرتش دلوقتي. جرّب تاني');
  await kind(page, 'vendors').getByRole('button', { name: 'جرّب تاني' }).click();
  await expect(kind(page, 'customers')).toHaveAttribute('data-nd-value', 'wa6'); await expect(kind(page, 'vendors')).toHaveAttribute('data-nd-value', 'wa2');
  // البيع الفردي (0127): no makers in the system, no makers' number here
  await page.evaluate(() => { window.IBSettings.single = () => true; });
  await page.locator('[data-nf-views] [data-nf-view="details"]').click(); await page.locator('[data-nf-views] [data-nf-view="general"]').click();
  await expect(page.locator('[data-nd-kind]')).toHaveCount(1); await expect(kind(page, 'customers')).toBeVisible();
});

for (const [w, hh, cols] of [[390, 844, 1], [820, 1180, 2], [1440, 1000, 2]]) test('«عام» at ' + w + 'px: ' + (cols === 1 ? 'one kind under the other' : 'the two kinds side by side') + ', nothing off the screen, the time and the days the same height', async ({ page }) => {
  await open(page, { width: w, height: hh });
  const m = await page.evaluate(() => { const r = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right) }; };
    return { sw: document.documentElement.scrollWidth, vw: window.innerWidth, c: r('[data-nd-kind="customers"]'), v: r('[data-nd-kind="vendors"]'), q: r('.nr-quiet-box'), hm: r('[data-send-time="nq-from"] .st-hm'), ap: r('[data-send-time="nq-from"] .st-seg'), d: r('#nq-days') }; });
  expect(m.sw).toBeLessThanOrEqual(m.vw);
  for (const b of [m.c, m.v, m.q, m.d]) { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.r).toBeLessThanOrEqual(m.vw); }
  if (cols === 1) { expect(m.v.y).toBeGreaterThan(m.c.y + m.c.h - 1); expect(m.v.w).toBe(m.c.w); }
  else { expect(m.v.y).toBe(m.c.y); expect(Math.abs(m.v.h - m.c.h)).toBeLessThanOrEqual(1); expect(m.c.x).toBeGreaterThan(m.v.x); // the customers first, on the right
    expect(Math.abs((m.c.r - m.v.x) - m.q.w)).toBeLessThanOrEqual(1); } // the quiet time's box as wide as the two above it
  expect(m.ap.h).toBe(m.hm.h); expect(m.d.h).toBe(m.hm.h);
});
