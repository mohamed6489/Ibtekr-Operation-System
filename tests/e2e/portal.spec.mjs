import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW, TEST_PW } from './supabase-mock.mjs';
import { cairoDay } from './cairo.mjs';

// Phase 13 T4 (decision 10): the maker portal — its own page (portal/) on the Edge Function portal (the mock's portal-mock.mjs on the
// mock's rows). Antikiano (VND 2) has a temporary password (TEST_PW) and must change it on the first sign-in; Bian eg (VND 3) has a
// login row without a password; the drawer of the team app shows the portal link and, once the maker set their own password, says so.
const V2 = 'a0000000-0000-4000-8000-000000000002'; const V3 = 'a0000000-0000-4000-8000-000000000003';
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed and the calls it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { dokanBalances: [{ vendor_id: V2, woo_vendor_id: 2377, balance: 3200, earning: 9000, sales: 11000, orders: 4, synced_at: '2026-11-08T10:00:00Z' }] });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

const card = (page) => page.locator('#portal .login-card');
async function portalLogin(page, user, pw) {
  // the previous try may still be in flight: the page redraws its inputs when the answer lands (a password typed meanwhile is
  // lost), so wait for the button to be enabled again (busy = disabled) before typing
  await expect(page.locator('[data-pt-login]')).toBeEnabled();
  await page.fill('#pt-user', user); await page.fill('#pt-pw', pw);
  await page.locator('[data-pt-login]').click();
}

test('the sign-in: a wrong password, an unknown user and an inactive maker all read the same; the first sign-in forces a new password (the rules live), then the maker sees the six screens on his own rows — his lines (no other maker\'s, no customer), «جاهز للشحن» on his open line, his data; the bank change is a request; the password checked by the server; logout', async ({ page }) => {
  // the line's delay counts from its order's confirmation against the making days (the owner 15 Nov — the notify date only with the
  // start point «تاريخ تبليغ المبتكر») — Macrame Feathers' order confirmed 6 days ago, his «مدة التجهيز» 7 → the last 3 days = «قابل للتأخير»
  const confirmed = cairoDay(-6);
  Object.assign(mock.orders.find((o) => o.id === 180656), { confirm: 'مؤكد بدون عربون', confirm_at: confirmed });
  mock.orderItems.find((x) => x.id === 5005).expected_at = cairoDay(-1); // told yesterday: not the start
  await page.goto('/portal/');
  await expect(card(page)).toContainText('دخول المبتكر');
  await portalLogin(page, 'antikiano', 'Wrong1234');
  await expect(card(page).locator('.note.error')).toContainText('اسم المستخدم أو الباسورد غلط'); // no tries-left: an unknown user reads the same
  await portalLogin(page, 'nobody', 'Whatever1');
  await expect(card(page).locator('.note.error')).toContainText('اسم المستخدم أو الباسورد غلط');
  await portalLogin(page, 'bian.eg', 'Whatever1'); // Bian eg is inactive in the seed: shut out, and it reads like a wrong password (no enumeration)
  await expect(card(page).locator('.note.error')).toContainText('اسم المستخدم أو الباسورد غلط');
  await portalLogin(page, 'Antikiano', TEST_PW);
  await expect(card(page)).toContainText('اعمل الباسورد بتاعك');
  await expect(page).toHaveURL(/#portal-first$/);
  // the rules follow the typing; a mismatch is refused before any request
  await page.fill('#pt-p1', 'short'); await expect(page.locator('#pt-rules li.ok')).toHaveCount(2);
  await page.fill('#pt-p1', 'MyOwn2026'); await expect(page.locator('#pt-rules li.ok')).toHaveCount(4);
  await page.fill('#pt-p2', 'MyOwn2027'); await page.locator('[data-pt-save]').click();
  await expect(card(page).locator('.note.error')).toContainText('الباسوردين مش زي بعض');
  const setCalls = () => mock.portal.calls.filter((c) => c.action === 'set_password').length;
  expect(setCalls()).toBe(0);
  await page.fill('#pt-p2', 'MyOwn2026'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('.toast.show')).toContainText('اتحفظ الباسورد');
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
  expect(setCalls()).toBe(1);
  const login = mock.vendorLogins.find((l) => l.vendor_id === V2);
  expect([login.own_password, login.must_change, login.status]).toEqual([true, false, 'active']);
  expect(mock.vault.get(login.secret_id)).toBe('MyOwn2026');
  expect(await page.evaluate(() => window.__xss)).toBeUndefined(); // the order of the html-named customer: no customer field reaches the portal
  // the six screens (docs/superpowers/plans/2026-12-23-maker-portal-v2.md phase 2) — الأوردرات: his two lines only (the other maker's Cushion lines are not his)
  const nav = (label) => page.locator('#portal .side-nav .nav-item', { hasText: label }).click();
  await nav('الأوردرات');
  await expect(page).toHaveURL(/#orders$/);
  const rows = page.locator('#portal .ord-table tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('#portal .ord-table')).toContainText('Macrame Curtain');
  expect(await page.locator('#portal').textContent()).not.toContain('Cushion');
  expect(await page.locator('#portal').textContent()).not.toContain('سلوى'); // no customer name anywhere
  // decision 11: the maker says «جاهز للشحن» on his open line (asked first), the server writes the line's status
  const dd = page.locator('#portal .ord-table [data-fk^="rt-"]').first();
  const lineId = Number((await dd.getAttribute('data-fk')).slice(3));
  await dd.click(); await page.locator('[data-fk="rto-ready"]').click();
  await expect(page.locator('.modal')).toContainText('جاهز للشحن'); await page.locator('[data-fk="rt-ok"]').click();
  await expect(page.locator('.toast', { hasText: 'جاهز للشحن' })).toBeVisible();
  expect(mock.orderItems.find((x) => x.id === lineId).status).toBe('جاهز للشحن');
  // الحسابات: the account from the server (no Dokan statement in the seed → the account's own net)
  await nav('الحسابات');
  await expect(page.locator('#portal #page-title')).toHaveText('الحسابات');
  // بيانات المبتكر: his data; no bank → the request goes to «الطلبات» (decision 5), once
  await nav('بيانات المبتكر');
  await page.locator('#portal [data-fk="pfn-login"]').click();
  await expect(page.locator('#portal')).toContainText('antikiano');
  await page.locator('#portal [data-fk="pfn-bank"]').click();
  await expect(page.locator('#portal #pfp-bank')).toContainText('مفيش حساب بنكي متسجّل');
  await page.locator('[data-pf="bank"]').click();
  await page.locator('.modal textarea').fill('عايز التحويل على محفظة');
  await page.locator('[data-pf="bank-send"]').click();
  await expect(page.locator('.toast', { hasText: 'اتبعت الطلب' })).toBeVisible();
  expect(mock.portal.requests.map((r) => [r.vendor_id, r.kind, r.status, r.details.note])).toEqual([[V2, 'bank', 'pending', 'عايز التحويل على محفظة']]);
  await page.locator('#portal [data-fk="pfn-bank"]').click();
  await expect(page.locator('#portal #pfp-bank')).toContainText('مفتوح عند فريق الحسابات');
  // change the password: the current one checked by the server
  await page.locator('#portal [data-fk="pfn-login"]').click();
  await page.fill('[data-fk="pf-pw0"]', 'nope'); await page.fill('[data-fk="pf-pw1"]', 'Newer2027'); await page.fill('[data-fk="pf-pw2"]', 'Newer2027');
  await page.locator('[data-pf="pw"]').click();
  await expect(page.locator('#portal')).toContainText('الباسورد الحالي غلط');
  await page.fill('[data-fk="pf-pw0"]', 'MyOwn2026'); await page.locator('[data-pf="pw"]').click();
  await expect(page.locator('.toast', { hasText: 'اتغيّر الباسورد' })).toBeVisible();
  expect(mock.vault.get(login.secret_id)).toBe('Newer2027');
  // a reload keeps the session (sessionStorage); logout drops it
  await page.reload();
  await expect(page.locator('#portal #page-title')).toHaveText('بيانات المبتكر');
  await page.locator('#portal .sidebar .nav-out').click();
  await expect(card(page)).toContainText('دخول المبتكر');
  expect(await page.evaluate(() => sessionStorage.getItem('ib.portal.token'))).toBeNull();
  expect(mock.portal.calls.some((c) => c.action === 'login' && c.user === 'antikiano' && c.result === 'ok')).toBe(true);
  expect(JSON.stringify(mock.portal.calls)).not.toContain('MyOwn2026');
});

test('the lock: the fifth wrong try locks the login 15 minutes, a right password while locked is refused too', async ({ page }) => {
  await page.goto('/portal/');
  for (let i = 0; i < 4; i++) { await portalLogin(page, 'antikiano', 'Wrong1234'); await expect.poll(() => mock.vendorLogins.find((l) => l.vendor_id === V2).fails).toBe(i + 1); await expect(card(page).locator('.note.error')).toContainText('اسم المستخدم أو الباسورد غلط'); }
  await portalLogin(page, 'antikiano', 'Wrong1234');
  await expect(card(page).locator('.note.error')).toContainText('الحساب اتقفل 15 دقيقة');
  await portalLogin(page, 'antikiano', TEST_PW);
  await expect(card(page).locator('.note.error')).toContainText('الحساب اتقفل 15 دقيقة');
  expect(mock.vendorLogins.find((l) => l.vendor_id === V2).locked_until).toBeTruthy();
});

test('«نسيت الباسورد»: the same answer whatever the user; the mail carries a link with the token in the hash; the link opens the new-password screen, sets it and signs the maker in; a spent link is refused; without Resend the screen says to call the team', async ({ page }) => {
  await page.goto('/portal/');
  await card(page).getByRole('button', { name: 'نسيت الباسورد؟' }).click();
  await expect(page).toHaveURL(/#portal-forgot$/);
  await page.fill('#pt-fuser', 'nobody@x.test'); await page.locator('[data-pt-forgot]').click();
  await expect(card(page)).toContainText('لو الحساب موجود هيوصلك لينك');
  expect(mock.portal.mails).toEqual([]);
  await card(page).getByRole('button', { name: 'رجوع لتسجيل الدخول' }).click();
  await card(page).getByRole('button', { name: 'نسيت الباسورد؟' }).click();
  await page.fill('#pt-fuser', 'ANTIKIANO.dev@ibtekr.local'); await page.locator('[data-pt-forgot]').click();
  await expect(card(page)).toContainText('لو الحساب موجود هيوصلك لينك');
  expect(mock.portal.mails).toHaveLength(1); expect(mock.portal.mails[0].to).toBe('antikiano.dev@ibtekr.local');
  const link = mock.portal.mails[0].link;
  await page.goto(link);
  await expect(card(page)).toContainText('باسورد جديد');
  await expect(page).toHaveURL(/#portal-reset$/); // the token leaves the address bar
  await page.fill('#pt-p1', 'Fresh5678'); await page.fill('#pt-p2', 'Fresh5678'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
  expect(mock.vault.get(mock.vendorLogins.find((l) => l.vendor_id === V2).secret_id)).toBe('Fresh5678');
  await page.locator('#portal .sidebar .nav-out').click();
  await page.goto(link);
  await page.fill('#pt-p1', 'Fresh5678'); await page.fill('#pt-p2', 'Fresh5678'); await page.locator('[data-pt-save]').click();
  await expect(card(page).locator('.note.error')).toContainText('اللينك ده مش صالح أو انتهى');
  // without Resend on the server
  mock.portal.resend = false;
  await card(page).getByRole('button', { name: 'رجوع لتسجيل الدخول' }).click();
  await card(page).getByRole('button', { name: 'نسيت الباسورد؟' }).click();
  await page.fill('#pt-fuser', 'antikiano'); await page.locator('[data-pt-forgot]').click();
  await expect(card(page).locator('.note.warning')).toContainText('كلّم فريق إبتكر');
  // a hash that needs a session without one goes back to the sign-in
  await page.goto('/portal/#portal-orders');
  await expect(card(page)).toContainText('دخول المبتكر'); await expect(card(page).locator('.note.error')).toContainText('سجّل دخول الأول');
});

// Safwat 24 Dec («ادمج وقصّر اللينك» — decision 16 of 2026-12-23-maker-portal-v2.md): the links already sent must keep working
test('the address is /portal/: /portal opens it too, and the old portal.html lands there with what follows its # — a reset link from an e-mail still sets the password', async ({ page }) => {
  const at = (hash) => new RegExp('^http://[^/]+/portal/' + hash + '$');
  await page.goto('/portal');
  await expect(card(page)).toContainText('دخول المبتكر'); await expect(page).toHaveURL(at(''));
  await page.goto('/portal.html');
  await expect(card(page)).toContainText('دخول المبتكر'); await expect(page).toHaveURL(at(''));
  await card(page).getByRole('button', { name: 'نسيت الباسورد؟' }).click();
  await page.fill('#pt-fuser', 'antikiano'); await page.locator('[data-pt-forgot]').click();
  await expect(card(page)).toContainText('لو الحساب موجود هيوصلك لينك');
  const link = mock.portal.mails[0].link; expect(link).toContain('/portal/#portal-reset/');
  await page.goto(link.replace('/portal/#', '/portal.html#')); // as an e-mail of last week has it
  await expect(card(page)).toContainText('باسورد جديد'); await expect(page).toHaveURL(at('#portal-reset'));
  await page.fill('#pt-p1', 'Fresh5678'); await page.fill('#pt-p2', 'Fresh5678'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
  // signed in, an old bookmark of a screen opens that screen — the session is the same (one origin)
  await page.goto('/portal.html#orders');
  await expect(page.locator('#portal #page-title')).toHaveText('الأوردرات'); await expect(page).toHaveURL(at('#orders'));
});

test('the team app: the drawer\'s «بيانات الدخول» shows the portal link (copied with the login data); once the maker set their own password the team sees so and has no «إظهار»', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + V2);
  const drawer = page.locator('.drawer[aria-label^="ملف المبتكر"]'); await expect(drawer).toBeVisible();
  const ls = drawer.locator('section.vsection').filter({ has: page.locator('.head h3', { hasText: 'بيانات الدخول' }) });
  await expect(ls.locator('[data-portal-link]')).toHaveText('http://localhost:4173/portal/');
  await expect(ls.locator('[data-pw-reveal]')).toHaveCount(1);
  // the maker set their own password meanwhile: the drawer re-reads the row
  Object.assign(mock.vendorLogins.find((l) => l.vendor_id === V2), { own_password: true, must_change: false, status: 'active', last_login_at: '2026-11-09T09:00:00Z' });
  await page.reload();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + V2);
  await expect(drawer).toBeVisible();
  const ls2 = drawer.locator('section.vsection').filter({ has: page.locator('.head h3', { hasText: 'بيانات الدخول' }) });
  await expect(ls2.locator('[data-own-password]')).toContainText('المبتكر عامل باسورده بنفسه');
  await expect(ls2.locator('[data-pw-reveal]')).toHaveCount(0);
  await expect(ls2.locator('[data-login-status]')).toHaveText('مفعّل');
  await expect(ls2).toContainText('آخر دخول');
  await page.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; });
  await ls2.locator('[data-copy-login]').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).toEqual(['بوابة مبتكرين إبتكر: http://localhost:4173/portal/\nاسم المستخدم: antikiano\nالإيميل: antikiano.dev@ibtekr.local\nالباسورد: انت عامله بنفسك — لو نسيته دوس «نسيت الباسورد؟»']);
  expect(mock.rpcs.filter((r) => r.fn === 'vendor_login_reveal')).toEqual([]); // nothing asked of the server for a maker's own password
  // Bian eg (no password yet): the link is there too
  await page.evaluate((h) => { location.hash = h; }, 'makers/' + V3);
  await expect(drawer.locator('[data-portal-link]')).toHaveText('http://localhost:4173/portal/');
});

test('0245 (Safwat 12 Dec): the maker sees his line\'s special request (size · colour · price — the line\'s value) and the team\'s note with its pictures (signed links, never a path)', async ({ page }) => {
  Object.assign(mock.orderItems.find((x) => x.id === 5002), { special: { size: '200×300', color: 'بيج', price: 2800, files: ['181668/5002/a.png'] }, special_total: 2800, note_files: ['181668/5002/b.png'] });
  mock.orderFiles = new Map([['181668/5002/a.png', { type: 'image/png' }], ['181668/5002/b.png', { type: 'image/png' }]]);
  await page.goto('/portal/');
  await portalLogin(page, 'Antikiano', TEST_PW);
  await page.fill('#pt-p1', 'MyOwn2026'); await page.fill('#pt-p2', 'MyOwn2026'); await page.locator('[data-pt-save]').click();
  await expect(page.locator('#portal #page-title')).toHaveText('أهلاً، Antikiano');
  await page.locator('#portal .side-nav .nav-item', { hasText: 'الأوردرات' }).click();
  // the line says so in «ملاحظات»; the order popup has the request and the note with their pictures
  const row = page.locator('#portal .ord-table tbody tr', { hasText: 'طلب خاص' });
  await expect(row).toHaveCount(1); await expect(row).toContainText('ملاحظة');
  await row.locator('.oid').click();
  const pop = page.locator('.modal');
  await expect(pop.locator('[data-pt-special]')).toContainText('المقاس: 200×300');
  await expect(pop.locator('[data-pt-special]')).toContainText('السعر: 2,800 ج.م');
  await expect(pop.locator('[data-pt-note]')).toContainText('تم تبليغ المورد');
  const hrefs = await pop.locator('a.od-pic').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  expect(hrefs).toHaveLength(2);
  expect(hrefs.every((u) => /^https:\/\/.+\/storage\/v1\/object\/sign\/order-files\/.+\?token=/.test(u))).toBe(true);
});
