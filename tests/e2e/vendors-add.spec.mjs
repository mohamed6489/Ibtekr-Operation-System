import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW, TEST_PW } from './supabase-mock.mjs';

// «إضافة مبتكر» of phase 3.1 (the owner's prototype of 26 Oct, decisions 9–11) on the mocked Supabase: the three sections of the popup
// (the basics, «بيانات الدخول», «الحساب البنكي»), the create sequence vendors → vendor_rates → vendor_logins → (rpc) → vendor_bank with a
// refused step leaving the maker and named as missing, the temporary password that reaches the RPC and nothing else, the username
// suggestion and its refusals (local, then 23505), a known name refused, the drawer's «بيانات الدخول» section (reveal — logged by the
// server on every call —, copy, disable / enable, edit, a new temporary password), «ناقص» in the drawer header, the permissions
// (vendors.edit = F or the admin), html as text. Mock only; E2E_SUPABASE_LIVE=1 skips them.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACCOUNTS = 'accounts.dev@ibtekr.local'; const VF = 'vf.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001'; const VF_ID = '00000000-0000-4000-8000-000000000005';
const V1 = 'a0000000-0000-4000-8000-000000000001'; const V2 = 'a0000000-0000-4000-8000-000000000002'; const V3 = 'a0000000-0000-4000-8000-000000000003'; // Art Craft (no login), Antikiano (a temporary password), Bian eg (inactive, invited by link)
const NEW1 = 'b0000000-0000-4000-8000-000000000001'; // the first maker the mock creates
const EVIL = '"><img src=x onerror="window.__xss=1">';
const PW_RE = /^[a-hj-km-np-zA-HJ-NP-Z2-9]{10}$/; // the generator's alphabet
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase (its seed, its vault and the writes it recorded)');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page);
});
test.afterEach(() => {
  if (LIVE) return;
  expect(pageErrors).toEqual([]);
  expect(mock.unhandled).toEqual([]);
});

async function signIn(page, email) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', email);
  await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
const rows = (page) => page.locator('#vendors table tbody tr[data-id]');
const row = (page, id) => page.locator(`#vendors tr[data-id="${id}"]`);
async function openVendors(page, email = ADMIN, n = 2) {
  await signIn(page, email);
  await page.locator('.sidebar .nav-item[data-page="vendors"]').click();
  await page.locator('#vendors [role=tab]', { hasText: 'سجل المبتكرين' }).click(); // decision 57: the page opens on «نظرة عامة»
  await expect(page.locator('#vendors')).toBeVisible();
  // the meeting of 23 Nov [#6]: no filter is on by default any more — these cases count the active makers, so they pick «نشط» themselves
  await page.locator('#vendors [data-fm-btn="vendors"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm-tab="status"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm="status:active"]').click();
  await page.locator('[data-fm-menu="vendors"] [data-fm-apply]').dispatchEvent('click');
  await expect(rows(page)).toHaveCount(n);
}
async function signOut(page) {
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => { window.IBAuth.signOut(); })]);
  await expect(page.locator('#login')).toBeVisible();
}
const drawer = (page) => page.locator('.drawer[aria-label^="ملف المبتكر"]');
async function openDrawer(page, id) { await row(page, id).click(); await expect(drawer(page)).toBeVisible(); return drawer(page); }
async function openByHash(page, id) { await page.evaluate((h) => { location.hash = h; }, 'makers/' + id); await expect(drawer(page)).toBeVisible(); return drawer(page); }
const section = (page, title) => drawer(page).locator('section.vsection').filter({ has: page.locator('.head h3', { hasText: title }) });
const loginSec = (page) => section(page, 'بيانات الدخول');
const info = (scope, page, label) => scope.locator('.info-row').filter({ has: page.locator('.lab', { hasText: label }) }).locator('.val');
const modal = (page) => page.locator('.modal[role=dialog]');
const note = (page) => page.locator('#vendors .note');
const writes = () => mock.vendorWrites.map((w) => { const { updated_at, ...x } = w; return x; });
const acts = (action) => mock.activity.filter((a) => a.action === action).map((a) => ({ action: a.action, entity: a.entity, entity_id: a.entity_id, new_value: a.new_value })); // the client's log_activity calls
const serverActs = (action) => mock.activityRows.filter((r) => r.action === action).map((r) => ({ action: r.action, actor: r.actor, entity: r.entity, entity_id: r.entity_id, new_value: r.new_value })); // rows the server wrote itself
const inert = async (page) => {
  expect(await page.evaluate(() => document.querySelectorAll('img[src="x"]').length)).toBe(0);
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
};
// B2 (0080): «الفئة الأساسية» is a multi-select of the site's main categories
async function pickCats(page, id, labels) { await modal(page).locator('#' + id).click(); for (const l of labels) await page.locator('[data-mp-menu] [role=menuitemcheckbox]', { hasText: l }).click(); await page.locator('[data-mp-menu] [data-mp-done]').click(); }
async function pickOption(page, selectId, label) { await modal(page).locator('#' + selectId).click(); await page.locator('[role=listbox] [role=option]', { hasText: label }).click(); }
async function openAdd(page) { await page.getByRole('button', { name: 'إضافة مبتكر' }).click(); await expect(modal(page)).toBeVisible(); return modal(page); }
// the add-maker popup is a wizard (the owner 15 Nov, 2026-11-15-comments.md decision 9): toStep = the step whose fields the next
// lines touch («التالي» forward — a refused step fails here — or a done step's own button back); addMaker = «التالي» to the last
// step, then «إضافة المبتكر», stopping at the first step that shows a mistake
async function toStep(page, id) {
  const m = page.locator('.modal.mk-modal');
  for (let k = 0; k < 6; k++) {
    if (await m.locator('[data-mk-body="' + id + '"]').count()) return;
    const back = m.locator('.mk-steps li.done[data-mk-step="' + id + '"] button');
    if (await back.count()) { await back.click(); continue; }
    const before = await m.locator('[data-mk-body]').getAttribute('data-mk-body');
    await m.locator('[data-mk-next="next"]').click();
    await expect(m.locator('[data-mk-body]')).not.toHaveAttribute('data-mk-body', before);
  }
}
async function addMaker(page) {
  const m = page.locator('.modal.mk-modal');
  for (let k = 0; k < 6; k++) {
    if (!(await m.count())) return;
    const btn = m.locator('[data-mk-next]'); const kind = await btn.getAttribute('data-mk-next'); const before = await m.locator('[data-mk-body]').getAttribute('data-mk-body');
    await btn.click();
    if (kind === 'add') return;
    if (!(await m.count()) || (await m.locator('[data-mk-body]').getAttribute('data-mk-body')) === before) return;
  }
}
// what the page copies (the clipboard is not readable in the test browser)
async function captureClipboard(page) { await page.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; }); }

test('phase 13 decision 16: the quick action «إضافة مبتكر» (#makers/new) opens the makers page with the add popup, and the hash settles on #makers', async ({ page }) => {
  await signIn(page, ADMIN);
  await page.evaluate(() => { location.hash = 'makers/new'; });
  await expect(page.locator('#vendors')).toBeVisible();
  const f = page.getByRole('dialog').filter({ hasText: 'إضافة مبتكر' });
  await expect(f).toBeVisible();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#makers');
  await f.getByRole('button', { name: 'إلغاء' }).click();
  await expect(f).toBeHidden();
});

test('the admin adds a complete maker (basics + login with its temporary password + bank): no link option, the password required, the inserts in order and the RPC after the login insert, the drawer opens with the login and no «ناقص»; nothing says anything was sent', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await expect(m).toContainText('بيانات الدخول'); await expect(m).toContainText('الحساب البنكي');
  await m.locator('#v-name').fill('Wood & Rope');
  await pickCats(page, 'v-cat', ['ديكور']);
  await m.locator('#v-phone').fill('01000000009');
  await toStep(page, 'login'); await expect(m.locator('#v-login-user')).toHaveValue('wood.rope'); // suggested from the name
  await m.locator('#v-login-email').fill('wood.dev@ibtekr.local');
  await expect(m.locator('[data-pwmode]')).toHaveCount(0); // no «ابعتله لينك يعمل الباسورد بنفسه» (owner, 26 Oct): the temporary password is the only way
  await expect(m).not.toContainText('لينك');
  await expect(m.locator('#v-login-pw')).toHaveAttribute('type', 'password');
  await addMaker(page); // the password is required; the bank is optional (phase 13 decision 51)
  await toStep(page, 'login'); await expect(m.locator('#v-login-pw-err')).toContainText('الباسورد لازم');
  await expect(m).not.toContainText('اختار طريقة التحويل');
  expect(writes()).toEqual([]); expect(mock.rpcs).toEqual([]);
  await m.locator('[data-genpw]').click();
  const pw = await m.locator('#v-login-pw').inputValue(); expect(pw).toMatch(PW_RE);
  await toStep(page, 'bank'); await pickOption(page, 'v-bank-method', 'تحويل بنكي');
  await m.locator('#v-bank-holder').fill('Wood & Rope'); await m.locator('#v-bank-bank').fill('بنك مصر'); await m.locator('#v-bank-iban').fill('eg38 0003 0001 0000 0000 0000 0482 1');
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  await expect(drawer(page).locator('.drawer-h h2')).toHaveText('Wood & Rope');
  await expect(drawer(page).locator('[data-missing]')).toHaveCount(0);
  const ins = writes().filter((w) => w.op === 'insert');
  expect(ins.map((w) => w.table)).toEqual(['vendors', 'vendor_rates', 'vendor_logins', 'vendor_bank']);
  expect(mock.vendorWrites.filter((w) => w.table === 'vendor_main_categories')).toEqual([{ table: 'vendor_main_categories', vendor_id: NEW1, ids: [15], category: 'ديكور', by: ADMIN }]);
  expect(ins[0]).toEqual({ table: 'vendors', op: 'insert', name: 'Wood & Rope', phone: '01000000009', email: 'wood.dev@ibtekr.local', status: 'active', lead_days: 7, aliases: [], joined_at: ins[0].joined_at });
  expect(ins[2]).toEqual({ table: 'vendor_logins', op: 'insert', vendor_id: NEW1, username: 'wood.rope', email: 'wood.dev@ibtekr.local', pw_mode: 'temp', created_by: 'صفوت كمال' }); // created_by: the member's name, like set_by / updated_by
  expect(ins[3]).toEqual({ table: 'vendor_bank', op: 'insert', vendor_id: NEW1, method: 'bank', bank_name: 'بنك مصر', holder: 'Wood & Rope', iban: 'EG380003000100000000000004821', wallet: null, account_number: null, account_type: null, bank_address: null, routing_number: null, swift: null, updated_by: 'صفوت كمال' }); // the IBAN upper-cased, no spaces
  expect(mock.rpcs).toEqual([{ fn: 'vendor_login_set_password', vendor_id: NEW1, by: ADMIN, result: 'ok' }]); // right after the login insert
  expect(JSON.stringify([mock.vendorWrites, mock.activity, mock.activityRows])).not.toContain(pw);
  await expect.poll(() => acts('vendor.login')).toEqual([{ action: 'vendor.login', entity: 'vendor', entity_id: NEW1, new_value: 'username, email' }]);
  await expect.poll(() => acts('vendor.bank')).toEqual([{ action: 'vendor.bank', entity: 'vendor', entity_id: NEW1, new_value: 'bank' }]);
  await expect(note(page)).toContainText('اتضاف المبتكر Wood & Rope');
  await expect(note(page)).toContainText('وهيتبعتله على الواتساب خلال دقيقة.'); // PW-001: the row is marked, so the message follows by itself
  await expect(note(page)).not.toContainText('اتبعتت');
  await expect(note(page)).not.toContainText('لينك');
  const ls = loginSec(page);
  await expect(info(ls, page, 'اسم المستخدم')).toHaveText('wood.rope');
  await expect(info(ls, page, 'الإيميل')).toHaveText('wood.dev@ibtekr.local');
  await expect(ls.locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await expect(info(ls, page, 'الباسورد')).toContainText('••••••••');
  await expect(ls.getByRole('button', { name: 'إظهار' })).toHaveCount(1);
  await expect(ls).not.toContainText('لينك التفعيل'); // no invite link (26 Oct); the portal link itself is shown since phase 13 T4
  await expect(page.locator('body')).not.toContainText(pw);
  expect(mock.vendorLogins.find((l) => l.vendor_id === NEW1)).toMatchObject({ status: 'invited', must_change: true, invite_sent_at: null, pw_mode: 'temp' });
  expect(mock.vendorLogins.find((l) => l.vendor_id === NEW1).password_set_at).not.toBeNull();
});

test('phase 13 decision 51: the bank is optional, the photo and the contract are picked in «إضافة مبتكر»; after the save the photo goes to vendor-photos and woo-sync vendor_photo (no store → kept in the system only), the contract to vendor-contracts; the drawer shows the photo', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Clay Home');
  await pickCats(page, 'v-cat', ['ديكور']);
  await m.locator('#v-phone').fill('01000000019');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await m.locator('[data-v-photo]').setInputFiles({ name: 'clay.png', mimeType: 'image/png', buffer: png });
  await expect(m.locator('[data-v-photo-prev] img')).toHaveCount(1); // the preview
  await expect(m.locator('[data-v-photo-pick]')).toHaveText('غيّر الصورة');
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('clay.dev@ibtekr.local');
  await m.locator('[data-genpw]').click();
  mock.storeRefuse = 'login_taken'; // the store fails on the site (the owner 16 Nov: no switch any more) — the photo stays in the system
  await toStep(page, 'bank'); await expect(m.locator('#v-bank-method')).not.toHaveAttribute('aria-required', 'true');
  await m.locator('[data-v-contract]').setInputFiles({ name: 'contract.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%mock\n') });
  await toStep(page, 'maker'); await expect(m.locator('[data-v-photo-prev] img')).toHaveCount(1); // a step back keeps what was picked
  await toStep(page, 'bank'); await expect(m).toContainText('الملف المختار: contract.pdf'); // … and the contract too
  await addMaker(page); // no bank: it still saves
  await expect(drawer(page)).toBeVisible();
  const ins = writes().filter((w) => w.op === 'insert');
  expect(ins.map((w) => w.table)).toEqual(['vendors', 'vendor_rates', 'vendor_logins']); // no vendor_bank row
  await expect.poll(() => mock.photoCalls.length).toBe(1);
  expect(mock.photoCalls[0]).toMatchObject({ vendor_id: NEW1, site: 'skipped', by: ADMIN });
  expect(mock.photoCalls[0].path).toMatch(new RegExp('^' + NEW1 + '/\\d{13}\\.png$'));
  expect([...mock.vendorPhotos.keys()]).toEqual([mock.photoCalls[0].path]);
  await expect.poll(() => mock.uploads.filter((u) => u.ok === 'ok' && u.path.startsWith(NEW1 + '/')).length).toBe(1); // the contract
  await expect(page.locator('.toast.show')).toContainText('الصورة اتحفظت هنا (مالوش متجر على الموقع)');
  await expect(drawer(page).locator('[data-v-photo-img] img')).toHaveCount(1);
  await expect.poll(() => acts('vendor.photo').map((a) => a.new_value)).toEqual(['PNG · 0.0 ميجا · الموقع skipped']);
  await expect(drawer(page).locator('[data-missing]')).toContainText('الحساب البنكي'); // the bank shows as missing until added
});

test('the owner, 11 Nov: «المتجر على الموقع» — the admin adds a maker with his store: the whole commission first (type + flat → vendor_commission_set), then woo-sync vendor_store with his login, the typed password (never kept), the shop URL and the toggles; the maker is linked and the note says so', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Wood & Rope');
  await pickCats(page, 'v-cat', ['ديكور']);
  await m.locator('#v-phone').fill('01000000009');
  await m.locator('#v-flat').fill('5');
  // the owner 16 Nov (decision 6): the brand's own picture, next to the store's
  await expect(m.getByText('صورة المتجر', { exact: true })).toBeVisible(); await expect(m.getByText('صورة البراند', { exact: true })).toBeVisible();
  await m.locator('[data-v-brand-photo]').setInputFiles({ name: 'brand.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await expect(m.locator('[data-v-brand-prev] img')).toHaveCount(1);
  // maker-addresses decision 3 (Safwat 21 Dec): «العناوين» — the store address (Dokan) and registered on Bosta after the maker is made
  mock.bostaKey = true;
  await toStep(page, 'addr');
  await m.locator('[data-ma-draft-add]').click();
  const am = page.locator('.modal[role=dialog]').last();
  await expect(am.locator('[data-ma-store] input')).toBeChecked();
  await am.locator('#name').fill('Wood & Rope 1');
  await am.locator('#state').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'القاهرة' }).click();
  await am.locator('#district').click(); await page.locator('[role=listbox] [role=option]', { hasText: 'مدينة نصر' }).click();
  await am.locator('#address').fill('12 شارع النصر الكبير'); await am.locator('#floor').fill('2');
  await am.locator('#first').fill('سلمى'); await am.locator('#last').fill('علي'); await am.locator('#phone').fill('01012345678');
  await am.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(m.locator('[data-ma-draft]')).toHaveCount(1);
  await expect(m.locator('[data-ma-draft]')).toContainText('هيتسجّل على بوسطة');
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('wood.dev@ibtekr.local');
  await m.locator('[data-genpw]').click();
  const pw = await m.locator('#v-login-pw').inputValue();
  await toStep(page, 'store');
  await expect(m.locator('#v-street1')).toHaveCount(0); // the store's address is the «العناوين» step's store one
  await expect(m.getByRole('switch', { name: 'اعمل له متجر على الموقع' })).toHaveCount(0); // the owner 16 Nov: always with the maker
  await expect(m.locator('#v-shop')).toHaveValue('wood-rope'); // from the username
  await expect(m.getByRole('switch', { name: 'نشر المنتجات مباشرة' })).toHaveAttribute('aria-checked', 'false');
  await expect(m.getByRole('switch', { name: 'ابعت إيميل للمبتكر بحسابه' })).toHaveAttribute('aria-checked', 'true');
  await m.locator('#v-first').fill('سلمى'); await m.locator('#v-last').fill('علي');
  await m.getByRole('switch', { name: 'نشر المنتجات مباشرة' }).click();
  // a shop URL with spaces is refused on the page, nothing written
  await m.locator('#v-shop').fill('wood rope');
  await addMaker(page);
  await toStep(page, 'store'); await expect(m.locator('#v-shop-err')).toContainText('حروف إنجليزي صغيرة');
  expect(writes()).toEqual([]);
  await m.locator('#v-shop').fill('wood-and-rope');
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  await expect.poll(() => (mock.storeCalls || []).length).toBe(1);
  expect(mock.storeCalls[0]).toMatchObject({ vendor_id: NEW1, by: ADMIN, username: 'wood.rope', email: 'wood.dev@ibtekr.local', pwLength: pw.length, shop_url: 'wood-and-rope', notify: true, trusted: true, featured: false, commission: true, store: 901 });
  // the commission whole (the flat fee → vendor_commission_set, no plain vendor_rates insert), before the store was asked
  expect(mock.vendorRates.filter((r) => r.vendor_id === NEW1).map((r) => [r.rate, r.flat, r.commission_type])).toEqual([[40, 5, 'fixed']]);
  expect(writes().filter((w) => w.op === 'insert').map((w) => w.table)).toEqual(['vendors', 'vendor_logins']);
  expect(writes().find((w) => w.table === 'vendors' && w.op === 'insert')).toMatchObject({ contact_name: 'سلمى علي', address_parts: { street_1: '12 شارع النصر الكبير، الدور 2', city: 'شرق - مدينة نصر', state: 'القاهرة', country: 'EG' } });
  // … and the address saved on his page, registered on Bosta
  await expect.poll(() => (mock.vendorAddresses || []).map((a) => [a.vendor_id, a.name, a.is_store, !!a.bosta_id])).toEqual([[NEW1, 'Wood & Rope 1', true, true]]);
  await expect(note(page)).toContainText('العناوين: 1 (على بوسطة 1)');
  await expect(note(page)).toContainText('اتضاف المبتكر Wood & Rope');
  await expect(note(page)).toContainText('واتعمل متجره على الموقع (#901) بالعمولة');
  // … and his brand on the site in both places, with its picture
  await expect.poll(() => (mock.brandSiteCalls || []).length).toBe(1);
  expect(mock.brandSiteCalls[0]).toMatchObject({ name: 'Wood & Rope', image: true, by: ADMIN });
  await expect(note(page)).toContainText('والبراند «Wood & Rope» على الموقع');
  await expect(drawer(page)).toContainText('متجر #901');
  await expect(drawer(page).locator('[data-make-store]')).toHaveCount(0);
  expect(JSON.stringify([mock.vendorWrites, mock.activity, mock.activityRows, mock.storeCalls])).not.toContain(pw);
  await expect(page.locator('body')).not.toContainText(pw);
});

test('the owner, 11 Nov / 16 Nov: the store refused by the site (the username taken there) → the maker is added here and the note says why; his file offers «جرّب عمل المتجر تاني» (only after a failed try) — a strong password, then the store, and the button is gone', async ({ page }) => {
  mock.storeRefuse = 'login_taken';
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Clay Home');
  await pickCats(page, 'v-cat', ['ديكور']);
  await m.locator('#v-phone').fill('01000000019');
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('clay.dev@ibtekr.local');
  await m.locator('[data-genpw]').click();
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  await expect(note(page)).toContainText('اتضاف المبتكر Clay Home');
  await expect(note(page)).toContainText('المتجر على الموقع ماتعملش: اسم المستخدم ده عليه حساب على الموقع');
  expect(mock.vendors.find((v) => v.id === NEW1).woo_vendor_id).toBeNull();
  // from his file, once the site takes it
  mock.storeRefuse = null;
  const btn = drawer(page).locator('[data-make-store]');
  await expect(btn).toBeVisible(); await expect(btn).toHaveText('جرّب عمل المتجر تاني');
  expect(mock.vendors.find((v) => v.id === NEW1).store_error).toBe('login_taken'); // 0112: on the row
  await btn.click();
  const sm = page.locator('.modal[role=dialog]', { hasText: 'متجر على الموقع — Clay Home' });
  await expect(sm).toContainText('clay.home');
  await expect(sm.locator('#st-shop')).toHaveValue('clay-home');
  await sm.locator('[data-st-save]').click();
  await expect(sm.locator('#st-pw-err')).toContainText('الباسورد لازم');
  await sm.locator('[data-st-gen]').click();
  await sm.locator('[data-st-save]').click();
  await expect(sm).toHaveCount(0);
  await expect.poll(() => mock.storeCalls.length).toBe(1);
  expect(mock.storeCalls[0]).toMatchObject({ vendor_id: NEW1, username: 'clay.home', shop_url: 'clay-home', notify: true, trusted: false, featured: false });
  await expect(note(page)).toContainText('اتعمل متجر Clay Home على الموقع');
  await expect(drawer(page).locator('[data-make-store]')).toHaveCount(0);
  // a maker of the registry without a store and no failed try: no button (the store comes with «إضافة المبتكر»)
  await drawer(page).getByRole('button', { name: 'إغلاق' }).click();
  await openDrawer(page, V1);
  await expect(drawer(page).locator('[data-make-store]')).toHaveCount(0);
});

test('the owner, 11 Nov: a member without vendors.edit F sees no store section and no «اعمل متجر على الموقع»; a commission by category shows its tree in «إضافة مبتكر»', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await pickOption(page, 'v-ctype', 'حسب الفئة (Category based)');
  await expect(m.locator('[data-cat-tree]')).toBeVisible();
  await expect(m.locator('#v-rate')).toBeVisible();
  await expect(m).toContainText('نسبة الفئات اللي مالهاش رقم');
  await m.getByRole('button', { name: 'إلغاء' }).click();
  await signOut(page);
  await openVendors(page, OPS); // vendors.edit = P
  await openDrawer(page, V1);
  await expect(drawer(page).locator('[data-make-store]')).toHaveCount(0);
});

// the owner 16 Nov (docs/superpowers/plans/2026-11-16-maker-add-delete.md decisions 1–3)
test('16 Nov: the commission tree keeps name · rate · fee on one line and «+» opens the sub-categories right under their parent, indented; the contract date picked from the calendar is written; a double click on «إضافة المبتكر» adds one maker', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Double Clay');
  await pickCats(page, 'v-cat', ['ديكور']);
  await m.locator('#v-phone').fill('01000000039');
  await pickOption(page, 'v-ctype', 'حسب الفئة (Category based)');
  const line = async (id) => { const [a, r, f] = await Promise.all([m.locator('[data-cat="' + id + '"] .cat-name').boundingBox(), m.locator('#cr-' + id).boundingBox(), m.locator('#cf-' + id).boundingBox()]); return { a, r, f }; };
  const top = await line(15);
  expect(Math.abs(top.r.y - top.f.y)).toBeLessThan(4); expect(Math.abs((top.a.y + top.a.height / 2) - (top.r.y + top.r.height / 2))).toBeLessThan(12); // one line
  await m.locator('[data-cat-toggle="15"]').click();
  const order = await m.locator('[data-cat]').evaluateAll((els) => els.map((e) => e.getAttribute('data-cat')));
  expect(order.slice(0, 2)).toEqual(['15', '151']); // the child right under its parent
  const child = await line(151);
  expect(child.a.x + child.a.width).toBeLessThan(top.a.x + top.a.width - 8); // indented (RTL: the name starts further left)
  expect(Math.abs(child.r.x - top.r.x)).toBeLessThan(2); // the figures stay in their columns
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('double.dev@ibtekr.local'); await m.locator('[data-genpw]').click();
  await toStep(page, 'bank');
  await m.locator('#v-contract-exp').locator('xpath=..').locator('button.icb').click();
  await page.locator('.dp.single').getByRole('button', { name: 'اليوم الحالي' }).click();
  await expect(m.locator('#v-contract-exp')).toHaveValue(/^\d{2}\/\d{2}\/\d{4}$/);
  const add = m.locator('[data-mk-next="add"]');
  await add.evaluate((b) => { b.click(); b.click(); });
  await expect(drawer(page)).toBeVisible();
  await expect.poll(() => mock.vendors.filter((v) => v.name === 'Double Clay').length).toBe(1);
});

test('phase 13 decision 51: a photo of the wrong type is refused in the popup before any request; a member without vendors.edit F sees no photo button', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('[data-v-photo]').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
  await expect(page.locator('.toast.show')).toContainText('PNG أو JPG أو WebP');
  await expect(m.locator('[data-v-photo-prev]')).toHaveCount(0);
  expect(mock.vendorPhotos.size).toBe(0);
});

test('a temporary password from the generator passes the rules and reaches the RPC alone: in no write, no client log, nowhere on the page after; the server logs vendor.login.password; the note says it is ready to send', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Zaan'); await pickCats(page, 'v-cat', ['هدايا']); await m.locator('#v-phone').fill('01000000008'); await toStep(page, 'login'); await m.locator('#v-login-email').fill('zaan.dev@ibtekr.local');
  await expect(m.locator('#v-login-pw')).toHaveAttribute('type', 'password'); // there from the start: the only mode
  await m.locator('#v-login-pw').fill('short');
  await expect(m.locator('.pw-rules li.ok')).toHaveCount(2); // a letter, no spaces; not 8 chars, no digit
  await m.locator('[data-genpw]').click();
  const pw = await m.locator('#v-login-pw').inputValue();
  expect(pw).toMatch(PW_RE);
  await expect(m.locator('#v-login-pw')).toHaveAttribute('type', 'text'); // shown after the generator
  await expect(m.locator('.pw-rules li.ok')).toHaveCount(4);
  await m.getByRole('button', { name: 'إخفاء الباسورد' }).click();
  await expect(m.locator('#v-login-pw')).toHaveAttribute('type', 'password');
  await expect(m).toContainText('بيتحفظ مشفّر عشان الدعم');
  await toStep(page, 'bank'); await pickOption(page, 'v-bank-method', 'نقدي عند التسليم');
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  expect(mock.rpcs).toEqual([{ fn: 'vendor_login_set_password', vendor_id: NEW1, by: ADMIN, result: 'ok' }]);
  expect(JSON.stringify([mock.vendorWrites, mock.activity, mock.activityRows])).not.toContain(pw);
  expect(mock.vault.get(mock.vendorLogins.find((l) => l.vendor_id === NEW1).secret_id)).toBe(pw); // the server's vault alone holds it
  expect(mock.vendorLogins.find((l) => l.vendor_id === NEW1)).toMatchObject({ pw_mode: 'temp', must_change: true, status: 'invited' });
  expect(serverActs('vendor.login.password')).toEqual([{ action: 'vendor.login.password', actor: ADMIN_ID, entity: 'vendor', entity_id: NEW1, new_value: null }]);
  expect(acts('vendor.login.password')).toEqual([]); // the server's row, not the client's
  const ins = writes().filter((w) => w.op === 'insert');
  expect(ins.map((w) => w.table)).toEqual(['vendors', 'vendor_rates', 'vendor_logins', 'vendor_bank']);
  expect(ins[2].pw_mode).toBe('temp');
  expect(ins[3]).toEqual({ table: 'vendor_bank', op: 'insert', vendor_id: NEW1, method: 'cash', bank_name: null, holder: null, iban: null, wallet: null, account_number: null, account_type: null, bank_address: null, routing_number: null, swift: null, updated_by: 'صفوت كمال' });
  await expect(note(page)).toContainText('وهيتبعتله على الواتساب خلال دقيقة.'); // PW-001: the row is marked, so the message follows by itself
  await expect(note(page)).not.toContainText('اتبعتت');
  await expect(info(loginSec(page), page, 'الباسورد')).toContainText('••••••••');
  await expect(page.locator('body')).not.toContainText(pw);
  await expect(section(page, 'سجل النشاط')).toContainText('صفوت كمال عمل باسورد مؤقت للمبتكر');
});

test('the username: suggested from the name until typed, a taken one refused locally with a suggestion; taken on the server meanwhile (23505) → the maker is added, the login is what is missing', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Antik'); await pickCats(page, 'v-cat', ['هدايا']); await m.locator('#v-phone').fill('01000000008');
  await toStep(page, 'login'); await expect(m.locator('#v-login-user')).toHaveValue('antik');
  await m.locator('#v-login-user').fill('Antikiano');
  await toStep(page, 'maker'); await m.locator('#v-name').fill('Antik Store'); await toStep(page, 'login'); await expect(m.locator('#v-login-user')).toHaveValue('antikiano'); // typed once: the name no longer drives it (kept lower-cased, as it is saved)
  await m.locator('#v-login-email').fill('antik.dev@ibtekr.local'); await m.locator('[data-genpw]').click();
  await m.locator('[data-mk-next="next"]').click(); // «التالي» stops on this step: the username is somebody's
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'login');
  await expect(m.locator('#v-login-user-err')).toHaveText('اسم المستخدم ده مستخدم قبل كده — جرّب antikiano2'); // lower-cased: Antikiano's
  expect(writes()).toEqual([]);
  await m.locator('#v-login-user').fill('antik.store');
  await toStep(page, 'bank'); await pickOption(page, 'v-bank-method', 'نقدي عند التسليم');
  mock.vendorLogins.push({ vendor_id: V1, username: 'antik.store', email: 'other.dev@ibtekr.local', pw_mode: 'temp', status: 'invited', must_change: true, invite_sent_at: null, password_set_at: null, secret_id: null, created_by: 'سارة أحمد', created_at: '2026-10-22T00:00:00Z', updated_at: '2026-10-22T00:00:00Z' }); // another member took it
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  await expect(note(page)).toContainText('اتضاف المبتكر Antik Store — ناقص: بيانات الدخول (اسم المستخدم ده مستخدم قبل كده). كمّله من ملفه.');
  await expect(drawer(page).locator('[data-missing]')).toHaveText('ناقص: بيانات الدخول');
  expect(writes().filter((w) => w.op === 'insert').map((w) => w.table)).toEqual(['vendors', 'vendor_rates', 'vendor_bank']); // the login insert was refused, the rest stands
  expect(mock.rpcs).toEqual([]); // no password without a login row
  expect(mock.rpcs).toEqual([]);
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('مفيش حساب دخول');
  await expect(loginSec(page).getByRole('button', { name: 'إضافة بيانات الدخول' })).toBeVisible();
});

test('a maker already in the registry (by name or alias, normalised) is refused — «افتح ملفه» opens his file; nothing is written', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('antikiano  store'); // Antikiano's alias «Antikiano store»
  await pickCats(page, 'v-cat', ['هدايا']); await m.locator('#v-phone').fill('01000000008');
  await m.locator('[data-mk-next="next"]').click(); // «التالي» stops on the first step
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(m.locator('#v-name-err')).toContainText('المبتكر ده موجود (');
  expect(writes()).toEqual([]);
  await m.locator('[data-open-dup]').click();
  await expect(modal(page)).toHaveCount(0);
  await expect(drawer(page).locator('.drawer-h h2')).toHaveText('Antikiano');
  await drawer(page).getByRole('button', { name: 'إغلاق' }).first().click();
  const m2 = await openAdd(page);
  await m2.locator('#v-name').fill('ART-CRAFT'); await m2.locator('#v-aliases').fill('Bian'); // the name of one, the alias of another: refused on the name first
  await pickCats(page, 'v-cat', ['هدايا']); await m2.locator('#v-phone').fill('01000000008');
  await m2.locator('[data-mk-next="next"]').click();
  await expect(m2.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(m2.locator('#v-name-err')).toContainText('المبتكر ده موجود (');
  expect(writes()).toEqual([]);
});

test('ops (vendors.edit = P) and accounts: the login writes and the RPCs refused before any request, the server refuses a tampered page; the drawer shows the login read-only; accounts has no add button', async ({ page }) => {
  await openVendors(page, OPS);
  await expect(page.getByRole('button', { name: 'إضافة مبتكر' })).toBeEnabled(); // vendors.edit = P edits contacts; the create itself is refused before any request (vendors.spec)
  const out = await page.evaluate(async (id) => {
    const S = window.IBVendors.store; const r = []; const tryS = (fn) => { try { fn(); return 'ok'; } catch (e) { return e.message; } };
    r.push(tryS(() => S.setLogin(id, { username: 'antikiano', email: 'a.dev@ibtekr.local' }, S.actor())));
    r.push(tryS(() => S.setLoginStatus(id, 'disabled', S.actor())));
    r.push(await S.setLoginPassword(id, 'Test1234', S.actor()).then(() => 'ok', (e) => e.message));
    r.push(await S.revealPassword(id, S.actor()).then(() => 'ok', (e) => e.message));
    r.push(S.canLogin());
    return r;
  }, V2);
  expect(out).toEqual(['مش من صلاحياتك', 'مش من صلاحياتك', 'مش من صلاحياتك', 'مش من صلاحياتك', false]);
  expect(mock.rpcs).toEqual([]); expect(writes()).toEqual([]);
  await openDrawer(page, V2);
  const ls = loginSec(page);
  await expect(info(ls, page, 'اسم المستخدم')).toHaveText('antikiano');
  await expect(ls.locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await expect(info(ls, page, 'الباسورد')).toContainText('••••••••');
  await expect(ls.getByRole('button', { name: 'إظهار' })).toHaveCount(0);
  await expect(ls.getByRole('button', { name: /بيانات الدخول$/ })).toHaveCount(0);
  await expect(ls.locator('[data-login-toggle]')).toHaveCount(0);
  await expect(ls).toContainText('بيديرها الأدمن ومتابعة المبتكرين');
  await expect(drawer(page).locator('[data-missing]')).toHaveCount(0); // no sensitive.vendor_bank: the bank is not judged; the login is there
  // ops copies the login of a temp-mode maker without the key: no password and no promise of a link (review B, I1)
  await captureClipboard(page);
  await ls.locator('[data-copy-login]').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).toEqual(['بوابة مبتكرين إبتكر: http://localhost:4173/portal/\nاسم المستخدم: antikiano\nالإيميل: antikiano.dev@ibtekr.local\nالباسورد المؤقت: اطلبه من الأدمن أو متابعة المبتكرين']); // phase 13 T4: the portal link first
  expect(mock.rpcs).toEqual([]); // nothing asked of the server
  // straight at the server (what a tampered page could send): the two RPCs, an insert and secret_id are refused
  const codes = await page.evaluate(async (id) => {
    const c = window.IBSupabase.client;
    const a = await c.rpc('vendor_login_reveal', { p_vendor: id });
    const b = await c.rpc('vendor_login_set_password', { p_vendor: id, p_password: 'Test1234' });
    const d = await c.from('vendor_logins').insert({ vendor_id: 'a0000000-0000-4000-8000-000000000001', username: 'x.y.z', email: 'x.dev@ibtekr.local', pw_mode: 'temp' });
    const e = await c.from('vendor_logins').select('vendor_id, secret_id');
    const f = await c.from('vendor_logins').select('*');
    return [a.error && a.error.code, b.error && b.error.code, d.error && d.error.code, e.error && e.error.code, f.error && f.error.code];
  }, V2);
  expect(codes).toEqual(['42501', '42501', '42501', '42501', '42501']);
  expect(mock.rpcs.map((r) => r.result)).toEqual(['42501', '42501']);
  expect(mock.vault.size).toBe(1); expect(mock.vendorLogins).toHaveLength(2); // nothing changed
  expect(serverActs('vendor.login.reveal')).toEqual([]);
  await signOut(page);
  await openVendors(page, ACCOUNTS);
  await expect(page.getByRole('button', { name: 'إضافة مبتكر' })).toBeDisabled();
  await openDrawer(page, V2);
  await expect(loginSec(page).getByRole('button', { name: /بيانات الدخول$/ })).toHaveCount(0);
  await expect(loginSec(page).getByRole('button', { name: 'إظهار' })).toHaveCount(0);
  await expect(drawer(page).locator('[data-missing]')).toHaveText('ناقص: الحساب البنكي'); // accounts sees bank rows: Antikiano has none
});

test('«متابعة الموردين» (vendors.edit = F): reveals the temporary password (the server logs every call, never the value), copies the login data, disables and re-enables the account, edits the e-mail and makes a new temporary password from the drawer', async ({ page }) => {
  await openVendors(page, VF);
  await expect(page.getByRole('button', { name: 'إضافة مبتكر' })).toBeEnabled();
  await openDrawer(page, V2);
  const ls = loginSec(page);
  await expect(ls.locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await ls.getByRole('button', { name: 'إظهار' }).click();
  await expect(info(ls, page, 'الباسورد')).toContainText(TEST_PW);
  expect(mock.rpcs).toEqual([{ fn: 'vendor_login_reveal', vendor_id: V2, by: VF, result: 'ok' }]);
  expect(serverActs('vendor.login.reveal')).toEqual([{ action: 'vendor.login.reveal', actor: VF_ID, entity: 'vendor', entity_id: V2, new_value: null }]);
  expect(acts('vendor.login.reveal')).toEqual([]); // the client logs nothing: the server's row
  await expect(section(page, 'سجل النشاط')).toContainText('هدى سمير أظهر باسورد الدخول (دعم)');
  await ls.getByRole('button', { name: 'إخفاء' }).click();
  await expect(info(ls, page, 'الباسورد')).not.toContainText(TEST_PW);
  await expect(info(ls, page, 'الباسورد')).toContainText('••••••••');
  await ls.getByRole('button', { name: 'إظهار' }).click(); // every reveal is a row
  await expect(info(ls, page, 'الباسورد')).toContainText(TEST_PW);
  await expect.poll(() => serverActs('vendor.login.reveal').length).toBe(2);
  expect(JSON.stringify([mock.activityRows, mock.activity, mock.vendorWrites])).not.toContain(TEST_PW);
  // «انسخ بيانات الدخول للمبتكر»: the password fetched at copy time (a third reveal); nothing says it was sent
  await captureClipboard(page);
  await ls.locator('[data-copy-login]').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).toEqual(['بوابة مبتكرين إبتكر: http://localhost:4173/portal/\nاسم المستخدم: antikiano\nالإيميل: antikiano.dev@ibtekr.local\nالباسورد المؤقت: ' + TEST_PW + ' (هيتطلب منك تغيّره أول ما تدخل)']);
  await expect.poll(() => serverActs('vendor.login.reveal').length).toBe(3);
  await expect(note(page)).toContainText('اتنسخ بيانات الدخول');
  // disable / enable: one PATCH each, logged by the client as vendor.login.status
  await loginSec(page).locator('[data-login-toggle]').click();
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('موقوف');
  await expect.poll(() => writes().filter((w) => w.table === 'vendor_logins')).toEqual([{ table: 'vendor_logins', op: 'update', vendor_id: V2, status: 'disabled' }]);
  await expect.poll(() => acts('vendor.login.status')).toEqual([{ action: 'vendor.login.status', entity: 'vendor', entity_id: V2, new_value: 'disabled' }]);
  await expect(section(page, 'سجل النشاط')).toContainText('هدى سمير غيّر حالة حساب الدخول (disabled)');
  await loginSec(page).locator('[data-login-toggle]').click();
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await expect.poll(() => writes().filter((w) => w.table === 'vendor_logins').length).toBe(2);
  expect(mock.vendorLogins.find((l) => l.vendor_id === V2).status).toBe('invited');
  // «تعديل»: the e-mail changes → one PATCH of email, logged as vendor.login (email); no RPC
  await loginSec(page).getByRole('button', { name: 'تعديل بيانات الدخول' }).click();
  const m = modal(page);
  await expect(m.locator('#l-login-user')).toHaveValue('antikiano');
  await expect(m.locator('#l-login-pw')).toHaveCount(0);
  await m.locator('#l-login-email').fill('antikiano.new.dev@ibtekr.local');
  await m.getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => writes().filter((w) => w.table === 'vendor_logins' && w.email)).toEqual([{ table: 'vendor_logins', op: 'update', vendor_id: V2, email: 'antikiano.new.dev@ibtekr.local' }]);
  await expect(info(loginSec(page), page, 'الإيميل')).toHaveText('antikiano.new.dev@ibtekr.local');
  await expect.poll(() => acts('vendor.login')).toEqual([{ action: 'vendor.login', entity: 'vendor', entity_id: V2, new_value: 'email' }]);
  expect(mock.rpcs.filter((r) => r.fn === 'vendor_login_set_password')).toEqual([]);
  // «اعمل باسورد مؤقت جديد» from the drawer: the RPC with the generated password and no other write; the note says it is ready to send
  await loginSec(page).getByRole('button', { name: 'تعديل بيانات الدخول' }).click();
  await modal(page).locator('[data-newpw]').click();
  const pw2 = await modal(page).locator('#l-login-pw').inputValue(); expect(pw2).toMatch(PW_RE);
  await expect(modal(page).locator('.pw-rules li.ok')).toHaveCount(4);
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.rpcs.filter((r) => r.fn === 'vendor_login_set_password')).toEqual([{ fn: 'vendor_login_set_password', vendor_id: V2, by: VF, result: 'ok' }]);
  expect(mock.vault.get(mock.vendorLogins.find((l) => l.vendor_id === V2).secret_id)).toBe(pw2);
  expect(JSON.stringify([mock.vendorWrites, mock.activity, mock.activityRows])).not.toContain(pw2);
  expect(writes().filter((w) => w.table === 'vendor_logins')).toHaveLength(3); // disable, enable, e-mail — the password is no table write
  await expect(note(page)).toContainText('وهيتبعتله على الواتساب خلال دقيقة.'); // PW-001: the row is marked, so the message follows by itself
  await expect(note(page)).not.toContainText('اتبعتت');
  await expect.poll(() => serverActs('vendor.login.password')).toEqual([{ action: 'vendor.login.password', actor: VF_ID, entity: 'vendor', entity_id: V2, new_value: null }]);
  await expect(section(page, 'سجل النشاط')).toContainText('هدى سمير عمل باسورد مؤقت للمبتكر');
  await expect(page.locator('body')).not.toContainText(pw2); // the modal went with it; the drawer shows the mask
  await expect(info(loginSec(page), page, 'الباسورد')).toContainText('••••••••');
});

test('«ناقص» in the drawer header (the admin sees the three pieces); the login added from the drawer comes with its temporary password (the insert, then the RPC) and shrinks it; a weak password is refused on the page; a server without Vault keeps the row and names the password as missing', async ({ page }) => {
  await openVendors(page);
  await openDrawer(page, V1);
  await expect(drawer(page).locator('[data-missing-item]')).toHaveText(['بيانات الدخول', 'الإيميل', 'الحساب البنكي']); // owner batch 2 decision 21: each on its own
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('مفيش حساب دخول');
  await expect(info(loginSec(page), page, 'الباسورد')).toHaveText('—');
  await expect(loginSec(page).locator('[data-copy-login]')).toHaveCount(0);
  await loginSec(page).getByRole('button', { name: 'إضافة بيانات الدخول' }).click();
  await expect(modal(page).locator('#l-login-user')).toHaveValue('art.craft');
  await expect(modal(page).locator('[data-newpw]')).toHaveCount(0); // the password field is already there: a new login carries its password
  await expect(modal(page).locator('#l-login-pw')).toHaveAttribute('type', 'password');
  await expect(modal(page).locator('[data-pwmode]')).toHaveCount(0); await expect(modal(page)).not.toContainText('لينك');
  await modal(page).locator('#l-login-user').fill('antikiano');
  await modal(page).locator('#l-login-email').fill('art.dev@ibtekr.local');
  await modal(page).locator('#l-login-pw').fill('weak');
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(modal(page).locator('#l-login-user-err')).toHaveText('اسم المستخدم ده مستخدم قبل كده — جرّب antikiano2');
  await expect(modal(page).locator('#l-login-pw-err')).toContainText('الباسورد لازم');
  expect(writes()).toEqual([]); expect(mock.rpcs).toEqual([]);
  await modal(page).locator('#l-login-user').fill('art.craft');
  await modal(page).locator('#l-login-pw').fill('Test1234');
  // a server without Vault: the row is inserted, the password step refused → the note names it, the drawer shows the row without a password
  mock.vaultDown = true;
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(note(page)).toContainText('اتحفظت بيانات الدخول — ناقص: الباسورد المؤقت (');
  await expect(note(page)).toContainText('Vault مش شغّال');
  await expect.poll(() => writes().filter((w) => w.table === 'vendor_logins')).toEqual([{ table: 'vendor_logins', op: 'insert', vendor_id: V1, username: 'art.craft', email: 'art.dev@ibtekr.local', pw_mode: 'temp', created_by: 'صفوت كمال' }]);
  expect(mock.rpcs).toEqual([{ fn: 'vendor_login_set_password', vendor_id: V1, by: ADMIN, result: '0A000' }]);
  expect(mock.vault.size).toBe(1);
  await expect(drawer(page).locator('[data-missing]')).toHaveText('ناقص: الحساب البنكي');
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await expect(info(loginSec(page), page, 'الباسورد')).toContainText('باسورد مؤقت — لسه ماتعملش');
  await expect(loginSec(page)).not.toContainText('لينك التفعيل'); // phase 13 T4: the portal link is shown
  await expect.poll(() => acts('vendor.login')).toEqual([{ action: 'vendor.login', entity: 'vendor', entity_id: V1, new_value: 'username, email' }]);
  await expect(section(page, 'سجل النشاط')).toContainText('صفوت كمال عدّل بيانات الدخول (username, email)');
  // «تعديل» on the row: username + e-mail, the password behind «اعمل باسورد مؤقت جديد» — with Vault back the RPC alone
  mock.vaultDown = false;
  await loginSec(page).getByRole('button', { name: 'تعديل بيانات الدخول' }).click();
  await expect(modal(page).locator('#l-login-pw')).toHaveCount(0);
  await modal(page).locator('[data-newpw]').click();
  await modal(page).locator('#l-login-pw').fill('Test1234');
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(note(page)).toContainText('وهيتبعتله على الواتساب خلال دقيقة.'); // PW-001: the row is marked, so the message follows by itself
  expect(mock.rpcs.map((r) => r.result)).toEqual(['0A000', 'ok']);
  expect(writes().filter((w) => w.table === 'vendor_logins')).toHaveLength(1); // the password is no table write
  await expect(info(loginSec(page), page, 'الباسورد')).toContainText('••••••••');
  await drawer(page).getByRole('button', { name: 'إغلاق' }).first().click();
  await openDrawer(page, V2);
  await expect(drawer(page).locator('[data-missing]')).toHaveText('ناقص: الحساب البنكي');
  await drawer(page).getByRole('button', { name: 'إغلاق' }).first().click();
  await openByHash(page, V3);
  await expect(drawer(page).locator('[data-missing]')).toHaveCount(0);
  await expect(loginSec(page).locator('[data-login-status]')).toHaveText('مستني التفعيل');
  await expect(info(loginSec(page), page, 'الباسورد')).toContainText('باسورد مؤقت — لسه ماتعملش'); // a row whose password step was refused
  // Task A's contract, straight at the server with the admin's token: an upsert on vendor_logins (no update grant on vendor_id /
  // created_by), a PATCH of a server column and of created_by are refused (42501); a missing e-mail is 23502; the RPCs on a maker
  // without a login row raise P0002 (nothing logged); a password past 128 characters is 22023
  const direct = await page.evaluate(async ([v1, v2]) => {
    const c = window.IBSupabase.client; const code = (r) => (r.error ? r.error.code : 'ok');
    const up = await c.from('vendor_logins').upsert({ vendor_id: v2, username: 'antikiano', email: 'a.dev@ibtekr.local', pw_mode: 'temp' }, { onConflict: 'vendor_id' });
    const srv = await c.from('vendor_logins').update({ must_change: false }).eq('vendor_id', v2);
    const cb = await c.from('vendor_logins').update({ created_by: 'سارة أحمد' }).eq('vendor_id', v2);
    const act = await c.from('vendor_logins').update({ status: 'active' }).eq('vendor_id', v2);
    const noMail = await c.from('vendor_logins').insert({ vendor_id: 'b0000000-0000-4000-8000-000000000009', username: 'no.mail', pw_mode: 'temp' });
    const rv = await c.rpc('vendor_login_reveal', { p_vendor: 'b0000000-0000-4000-8000-000000000009' });
    const sp = await c.rpc('vendor_login_set_password', { p_vendor: 'b0000000-0000-4000-8000-000000000009', p_password: 'Test1234' });
    const long = await c.rpc('vendor_login_set_password', { p_vendor: v2, p_password: 'Test1234' + 'x'.repeat(121) });
    return [code(up), code(srv), code(cb), code(act), code(noMail), code(rv), code(sp), code(long)];
  }, [V1, V2]);
  expect(direct).toEqual(['42501', '42501', '42501', '42501', '23502', 'ok', 'P0002', '22023']); // reveal without a row: null, logged (0012)
  expect(mock.rpcs.slice(-3).map((r) => r.result)).toEqual(['ok', 'P0002', '22023']);
  expect(serverActs('vendor.login.reveal').map((r) => r.entity_id)).toEqual(['b0000000-0000-4000-8000-000000000009']);
  expect(mock.vendorLogins.find((l) => l.vendor_id === V2)).toMatchObject({ must_change: true, status: 'invited', created_by: 'صفوت كمال' });
});

test('the add popup\'s dropdowns float above the modal and are not clipped; Esc closes the dropdown first, then the modal', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Float Test'); await pickCats(page, 'v-cat', ['ديكور']); await m.locator('#v-phone').fill('01000000077');
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('float.dev@ibtekr.local'); await m.locator('[data-genpw]').click();
  await toStep(page, 'bank'); await pickOption(page, 'v-bank-method', 'تحويل بنكي'); // the last select of the last step
  await m.locator('#v-bank-method').click();
  const menu = page.locator('[role=listbox]');
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox(); const vp = page.viewportSize();
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
  expect(await menu.evaluate((el) => [getComputedStyle(el).position, el.classList.contains('floating')])).toEqual(['fixed', true]);
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(modal(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal(page)).toHaveCount(0);
});

test('a username and an e-mail with html (seeded past the checks) render as text in the drawer, the edit popup and the copied text', async ({ page }) => {
  const l = mock.vendorLogins.find((x) => x.vendor_id === V2); l.username = EVIL; l.email = EVIL + '@x.y';
  await openVendors(page);
  await openDrawer(page, V2);
  const ls = loginSec(page);
  await expect(info(ls, page, 'اسم المستخدم')).toHaveText(EVIL);
  await expect(info(ls, page, 'الإيميل')).toHaveText(EVIL + '@x.y');
  await captureClipboard(page);
  await ls.locator('[data-copy-login]').click();
  await expect.poll(() => page.evaluate(() => window.__copied)).toEqual(['بوابة مبتكرين إبتكر: http://localhost:4173/portal/\nاسم المستخدم: ' + EVIL + '\nالإيميل: ' + EVIL + '@x.y\nالباسورد المؤقت: ' + TEST_PW + ' (هيتطلب منك تغيّره أول ما تدخل)']);
  await ls.getByRole('button', { name: 'تعديل بيانات الدخول' }).click();
  await expect(modal(page).locator('#l-login-user')).toHaveValue(EVIL);
  await expect(modal(page).locator('#l-login-email')).toHaveValue(EVIL + '@x.y');
  await modal(page).getByRole('button', { name: 'إلغاء' }).click();
  await inert(page);
});

// B2 (0080, the owner 11 Nov — «في اضافة مبتكر الاقسام الاساسية اللي هي ال MAIN CATEGRIES اختار منهم مع امكانية اختيار متعدد و دي
// هتبقي علي السيستم مش هتسمع في الويب سايت»)
test('B2: «الفئة الأساسية» = the site\'s main categories, several; required; saved here only (vendor_main_categories_set), shown in the drawer, edited from «بيانات الهوية»; the filter «الفئة» picks by it', async ({ page }) => {
  await openVendors(page);
  const m = await openAdd(page);
  await m.locator('#v-name').fill('Clay Home');
  await m.locator('#v-phone').fill('01000000006');
  await m.locator('[data-mk-next="next"]').click(); // «التالي» stops on the first step
  await expect(m.locator('[data-mk-body]')).toHaveAttribute('data-mk-body', 'maker');
  await expect(m.locator('#v-cat-err')).toHaveText('اختار قسم رئيسي واحد على الأقل');
  expect(writes()).toEqual([]);
  await m.locator('#v-cat').click();
  const menu = page.locator('[data-mp-menu="v-cat"]');
  await expect(menu.locator('[role=menuitemcheckbox]')).toHaveText(['ديكور', 'هدايا']); // the main ones only: no «إضاءة» / «أباجورات»
  await menu.locator('[role=menuitemcheckbox]', { hasText: 'هدايا' }).click();
  await menu.locator('[role=menuitemcheckbox]', { hasText: 'ديكور' }).click();
  await expect(menu.locator('[aria-checked=true]')).toHaveCount(2);
  await menu.locator('[data-mp-done]').click();
  await expect(m.locator('#v-cat .val')).toHaveText('هدايا، ديكور');
  await toStep(page, 'login'); await m.locator('#v-login-email').fill('clay.dev@ibtekr.local'); await m.locator('[data-genpw]').click();
  await addMaker(page);
  await expect(drawer(page)).toBeVisible();
  expect(mock.vendorWrites.filter((w) => w.table === 'vendor_main_categories')).toEqual([{ table: 'vendor_main_categories', vendor_id: NEW1, ids: [22, 15], category: 'هدايا، ديكور', by: ADMIN }]);
  expect(mock.vendorPushes.filter((p) => p.vendor_id === NEW1)).toEqual([]); // nothing to the site
  await expect(info(section(page, 'الهوية'), page, 'الفئة الأساسية')).toHaveText('هدايا، ديكور');
  // «بيانات الهوية»: one off → the RPC again, the drawer follows
  await section(page, 'الهوية').getByRole('button', { name: 'تعديل بيانات الهوية' }).click();
  await modal(page).locator('#g-cat').click();
  await expect(page.locator('[data-mp-menu="g-cat"] [aria-checked=true]')).toHaveCount(2);
  await page.locator('[data-mp-menu="g-cat"] [role=menuitemcheckbox]', { hasText: 'هدايا' }).click();
  await page.locator('[data-mp-menu="g-cat"] [data-mp-done]').click();
  await modal(page).getByRole('button', { name: 'حفظ' }).click();
  await expect(info(section(page, 'الهوية'), page, 'الفئة الأساسية')).toHaveText('ديكور');
  await expect.poll(() => mock.vendorWrites.filter((w) => w.table === 'vendor_main_categories').map((w) => w.ids)).toEqual([[22, 15], [15]]);
  await expect.poll(() => acts('vendor.update')).toContainEqual({ action: 'vendor.update', entity: 'vendor', entity_id: NEW1, new_value: 'categories' });
  // the meeting of 23 Nov [#1]: the makers filter = the table's columns — no «الفئة» (not a column), the numbers the five choices
  await drawer(page).getByRole('button', { name: 'إغلاق' }).first().click();
  await page.locator('#vendors [data-fm-btn="vendors"]').click();
  await expect(page.locator('[data-fm-menu="vendors"] [data-fm-tab="category"]')).toHaveCount(0);
  await page.locator('[data-fm-menu="vendors"] [data-fm-tab="open"]').click();
  await expect(page.locator('[data-fm-menu="vendors"] [data-fm-key="open"] [data-fm]')).toHaveText(['يوجد', 'لا يوجد', 'أعلى من صفر', 'أقل من صفر', 'يساوي صفر']);
});

// Instinct item 5 (0307): «الأقسام الفرعية» under «الفئة الأساسية» in «بيانات الهوية» — the site's tree from the makers page's own
// categories, a sub-category ticked = vendor_sub_categories_set, the drawer names it
test('0307: the maker\'s sub-categories — picked from the site\'s tree in «بيانات الهوية», saved by the RPC, named in the drawer', async ({ page }) => {
  await openVendors(page);
  await rows(page).first().click(); await expect(drawer(page)).toBeVisible();
  await section(page, 'الهوية').getByRole('button', { name: 'تعديل بيانات الهوية' }).click();
  await modal(page).locator('#g-subs').click();
  const dlg = page.locator('.modal.wide[role=dialog]').last();
  await dlg.locator('[data-cat-toggle]').first().click();
  await dlg.locator('[data-cat-pick]').filter({ hasText: 'إضاءة' }).first().click();
  await dlg.getByRole('button', { name: /^(تم|اختار|حفظ)/ }).first().click();
  await modal(page).last().getByRole('button', { name: 'حفظ' }).click();
  await expect.poll(() => mock.vendorWrites.filter((w) => w.table === 'vendor_sub_categories').map((w) => w.ids)).toEqual([[151]]);
  await expect(info(section(page, 'الهوية'), page, 'الأقسام الفرعية')).toHaveText('إضاءة');
});

// ---------------------------------------------------------------- PW-001 v1 — «رسالة الدخول» (docs/superpowers/plans/2026-12-29-portal-welcome.md)
// The drawer's own line and its button: the state comes from the row (welcome_due / welcome_result / welcome_at), the words from
// IBPortalWelcome alone, the button is closed with its reason, and the press asks first (X3) then marks the row on the server.
const WL = (page) => loginSec(page).locator('[data-login-welcome]');
const reload = async (page) => { await page.evaluate(() => window.IBVendors.load({ quiet: true })); };
const lgRow = (id) => mock.vendorLogins.find((x) => x.vendor_id === id);

test('PW-001: the drawer\'s «رسالة الدخول» line, state by state — waiting, sent with its time, queued, and each way it did not go', async ({ page }) => {
  await openVendors(page, ADMIN);
  await openDrawer(page, V2);
  // nothing was sent yet
  await expect(WL(page)).toHaveText('لسه ماتبعتتش');
  // waiting for the run (the row was marked a minute ago)
  Object.assign(lgRow(V2), { welcome_due: 'new', welcome_kind: 'new', welcome_at: null, welcome_result: null });
  await reload(page);
  await expect(WL(page)).toHaveText('مستنية تتبعت (خلال دقيقة)');
  // the day's cap: still waiting, and it says which waiting
  Object.assign(lgRow(V2), { welcome_due: 'new', welcome_result: 'capped' });
  await reload(page);
  await expect(WL(page)).toHaveText('مستنية: رقم المبتكرين وصل حد الرسايل النهارده');
  // the bridge has it
  Object.assign(lgRow(V2), { welcome_due: null, welcome_result: 'queued', welcome_kind: 'new', welcome_at: new Date().toISOString() });
  await reload(page);
  await expect(WL(page)).toContainText('رسالة الحساب الجديد على رقم المبتكرين، مستنية الموبايل يبعتها · النهارده');
  // it went
  Object.assign(lgRow(V2), { welcome_result: 'sent' });
  await reload(page);
  await expect(WL(page)).toContainText('رسالة الحساب الجديد اتبعتت · النهارده');
  // the four ways it did not go: each says why, and nothing else
  for (const [res, text] of [['failed', 'ماتبعتتش: الواتساب رفضها'], ['no_phone', 'ماتبعتتش: مفيش رقم موبايل للمبتكر'],
    ['not_linked', 'ماتبعتتش: رقم المبتكرين مش مربوط'], ['no_password', 'ماتبعتتش: مفيش باسورد مؤقت'], ['disabled', 'ماتبعتتش: الحساب أو المبتكر موقوف']]) {
    Object.assign(lgRow(V2), { welcome_result: res });
    await reload(page);
    await expect(WL(page)).toContainText(text);
  }
});

test('PW-001: the button is closed with its reason in the five cases, and open otherwise', async ({ page }) => {
  await openVendors(page, ADMIN);
  await openDrawer(page, V2);
  const btn = loginSec(page).locator('[data-send-login]'); const why = loginSec(page).locator('[data-send-login-why]');
  await expect(btn).toBeEnabled(); await expect(why).toHaveCount(0); // a temporary password, no message waiting
  Object.assign(lgRow(V2), { welcome_due: 'new' }); await reload(page);
  await expect(btn).toBeDisabled(); await expect(why).toHaveText('فيه رسالة مستنية تتبعت');
  Object.assign(lgRow(V2), { welcome_due: null, own_password: true }); await reload(page);
  await expect(btn).toBeDisabled(); await expect(why).toHaveText('المبتكر عامل باسورده بنفسه، اعمل له باسورد مؤقت جديد الأول');
  Object.assign(lgRow(V2), { own_password: false, status: 'disabled' }); await reload(page);
  await expect(btn).toBeDisabled(); await expect(why).toHaveText('الحساب موقوف');
  Object.assign(lgRow(V2), { status: 'invited', password_set_at: null, secret_id: null }); await reload(page);
  await expect(btn).toBeDisabled(); await expect(why).toHaveText('مفيش باسورد مؤقت لسه');
  Object.assign(lgRow(V2), { password_set_at: new Date().toISOString(), secret_id: 'sec-1' });
  mock.vendors.find((v) => v.id === V2).phone = null; await reload(page);
  await expect(btn).toBeDisabled(); await expect(why).toHaveText('مفيش رقم موبايل للمبتكر');
});

test('PW-001: the press asks first, then the row waits for the message — and the server did the marking', async ({ page }) => {
  await openVendors(page, ADMIN);
  await openDrawer(page, V2);
  await loginSec(page).locator('[data-send-login]').click();
  await expect(modal(page)).toContainText('تبعت بيانات الدخول؟');
  await expect(modal(page)).toContainText('هتتبعت رسالة «حساب جديد» لـ Antikiano على الواتساب من رقم المبتكرين خلال دقيقة، وفيها الباسورد المؤقت.');
  await modal(page).locator('.btn', { hasText: 'ابعت الرسالة' }).click();
  await expect(note(page)).toContainText('هتتبعت لـ Antikiano على الواتساب خلال دقيقة');
  expect(mock.welcomeRequests).toEqual([{ vendor_id: V2, kind: 'new', by: ADMIN }]);
  expect(mock.activityRows.filter((r) => r.action === 'vendor.login.welcome')).toHaveLength(1);
  await expect(WL(page)).toHaveText('مستنية تتبعت (خلال دقيقة)');
});

test('PW-001: the toast after a new temporary password says the message follows — or says the maker has no phone, or the old line when the switch is off', async ({ page }) => {
  await openVendors(page, ADMIN);
  await openDrawer(page, V2);
  // the switch of «حساب جديد» is on and he has a phone: the row is marked by the server, so the toast promises the message
  mock.vendorLogins.find((x) => x.vendor_id === V2).last_login_at = null;
  await loginSec(page).getByRole('button', { name: /بيانات الدخول$/ }).click();
  await modal(page).locator('[data-newpw]').click();
  await modal(page).locator('.btn', { hasText: 'حفظ' }).click();
  await expect(note(page)).toContainText('وهيتبعتله على الواتساب خلال دقيقة.');
  // no phone: the toast says so, and asks the member to send it himself
  mock.vendors.find((v) => v.id === V2).phone = null;
  await loginSec(page).getByRole('button', { name: /بيانات الدخول$/ }).click();
  await modal(page).locator('[data-newpw]').click();
  await modal(page).locator('.btn', { hasText: 'حفظ' }).click();
  await expect(note(page)).toContainText('مفيش رقم موبايل للمبتكر، فابعت الباسورد بنفسك.');
});
