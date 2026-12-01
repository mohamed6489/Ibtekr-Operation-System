import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// The developer edits the settings from his chat (docs/superpowers/plans/2026-11-29-settings-chat.md — Safwat 28 Nov: «اقوله تعديل ربط
// المنصات يبتدي يديني الاختيارات عشان ناخد خطوات سوا او قولتله اضافة دور مخصص او تعديل صلاحيات»; «"التنبيهات" … من اختصاص المبرمج
// الذكي»; the dangerous ones «لازم يفتح بوباب تاكيد»): the steps in the chat, the settings page's own popup over the chat at their end —
// its button is the member's; nothing is written from the chat. The admin's only; another assistant sends to the developer. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const SEC = (n) => 'e0000000-0000-4000-8000-' + String(n).padStart(12, '0');
const rule = (n, section, name, element, type, state) => ({ id: SEC(100 + n), section_id: SEC(section), name, element, type, state, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, roles: ['admin'], mode: 'single', conds: [] });
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'the mocked Supabase only'); pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { vault: { resend: JSON.stringify({ key: 're_test_key_123456', from: 'alerts@example.test' }) },
    notifTree: { sections: [{ id: SEC(1), parent_id: null, name: 'الأوردرات', sort: 0 }, { id: SEC(2), parent_id: SEC(1), name: 'متأخرة', sort: 0 }],
      rules: [rule(1, 2, 'أوردرات متأخرة', 'orders', 'delay', 'late')] } });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
const pg = (page) => page.locator('#pg-ai');
async function openAi(page, tab, as) {
  await page.goto('/'); await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', as || ADMIN); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.locator('.sidebar .nav-item[data-page="ai"]').click(); await expect(pg(page)).toBeVisible();
  await pg(page).getByRole('tab', { name: new RegExp(tab) }).click(); await expect(pg(page).getByRole('tab', { name: new RegExp(tab), selected: true })).toBeVisible();
  await expect(pg(page).locator('#mk-ask')).toBeVisible();
}
const send = async (page, text) => { await pg(page).locator('#mk-ask').fill(text); await pg(page).locator('[data-mk-ask]').click(); };
const lastAns = (page) => pg(page).locator('.mk-msg.ai[data-mk-turn]').last();
const asks = () => mock.mkt.calls.filter((c) => c.fn === 'ai-content' && c.action === 'agent');
const vaultWrites = () => mock.st.writes.filter((w) => w.table === 'vault');

test('a platform: «عايز أعدّل ربط المنصات» = its tab, the platform and its action, then the settings\' own popup over the chat; «افصل» = its confirmation', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'عايز أعدّل ربط المنصات');
  const card = pg(page).locator('[data-cf="integration"]'); await expect(card).toBeVisible(); await expect(lastAns(page)).toContainText('هسألك كام سؤال');
  expect(asks().length).toBe(0);
  await card.locator('[data-cf-opt="site"]').click();
  // the platforms' state is read from the settings (no settings page opened): Resend is linked
  await expect(card.locator('[data-cf-opt="resend"]')).toContainText('متصل'); await card.locator('[data-cf-opt="resend"]').click();
  await expect(card.locator('[data-cf-opt]')).toHaveText([/غيّر المفتاح/, /اختبار الاتصال/, /إيقاف مؤقت/]); // «تعديل»: not «فصل»
  await card.locator('[data-cf-opt="pause"]').click();
  await expect(card.locator('.cf-end')).toContainText('هفتحلك بوب أب «إيقاف مؤقت»'); await card.locator('[data-cf-open="integration"]').click();
  const pause = page.locator('.modal', { hasText: 'مؤقتًا' }); await expect(pause).toBeVisible(); await expect(pause).toContainText('إيقاف Resend');
  await expect(pg(page)).toBeVisible(); await page.keyboard.press('Escape'); await expect(pause).toHaveCount(0);
  expect(mock.st.writes.filter((w) => w.table === 'settings')).toEqual([]); // nothing from the chat
  // «افصل Resend»: the platform said, its one action picked by itself — the settings' own «فصل؟» and its button
  await send(page, 'افصل ريسند');
  const off = pg(page).locator('[data-cf="integrationOff"]'); await expect(off.locator('[data-cf-done="platform"]')).toContainText('Resend');
  await expect(off.locator('[data-cf-done="act"]')).toContainText('فصل'); await expect(off.locator('[data-cf-done="act"] [data-cf-back]')).toHaveCount(0); // the only one: no «غيّر»
  await off.locator('[data-cf-open="integrationOff"]').click();
  const cf = page.locator('.modal', { hasText: 'فصل Resend' }); await expect(cf).toBeVisible(); expect(vaultWrites()).toEqual([]);
  await cf.getByRole('button', { name: 'فصل', exact: true }).click(); await expect(cf).toHaveCount(0);
  await expect.poll(() => vaultWrites().map((w) => w.op + ':' + w.name)).toEqual(['unlink:resend']);
});

test('a platform said: «اربط يوتيوب» = its key\'s popup filled at once (its tab, the platform and «ربط» picked); its «حفظ واختبار» writes', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'اربط يوتيوب');
  const card = pg(page).locator('[data-cf="integrationAdd"]'); await expect(card.locator('[data-cf-done="tab"]')).toContainText('الموقع والبيانات');
  await expect(card.locator('[data-cf-done="platform"]')).toContainText('YouTube'); await expect(card.locator('[data-cf-done="act"]')).toContainText('ربط');
  await card.locator('[data-cf-open="integrationAdd"]').click();
  const pop = page.locator('.modal', { hasText: 'ربط YouTube' }); await expect(pop).toBeVisible(); await expect(pop).toContainText('Google Cloud'); // its key's how-to
  await pop.locator('input').first().fill('AIza' + 'k'.repeat(35)); await pop.getByRole('button', { name: 'حفظ واختبار' }).click(); // its real shape (AIza + 35)
  await expect.poll(() => vaultWrites().map((w) => w.op + ':' + w.name)).toEqual(['set:youtube']);
});

test('a role: «ضيف دور مخصص» — the name checked, the base — then «دور مخصص» filled; made, its popup opens on «الصلاحيات»', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'ضيف دور مخصص');
  const card = pg(page).locator('[data-cf="roleAdd"]'); await expect(card).toContainText('اسم الدور الجديد؟');
  await card.locator('[data-cf-in]').fill('عمليات'); await card.locator('[data-cf-next]').click();
  await expect(card).toContainText('فيه دور بالاسم ده'); // checked in the chat, before the popup
  await card.locator('[data-cf-in]').fill('المخزن'); await card.locator('[data-cf-next]').click();
  await expect(card.locator('[data-cf-opt]')).not.toContainText(['أدمن']); await card.locator('[data-cf-opt="مشاهد"]').click();
  await card.locator('[data-cf-skip="desc"]').click(); await card.locator('[data-cf-open="roleAdd"]').click();
  const pop = page.locator('.modal', { hasText: 'دور مخصص' }); await expect(pop).toBeVisible();
  await expect(pop.locator('input').first()).toHaveValue('المخزن'); await expect(pop).toContainText('مشاهد');
  expect(mock.roles.some((r) => r.name === 'المخزن')).toBe(false);
  await pop.getByRole('button', { name: 'إنشاء الدور' }).click();
  await expect.poll(() => mock.roles.some((r) => r.name === 'المخزن')).toBe(true);
  // «بوب أب الدور ثم مصفوفة صلاحياته»: its own popup, on its permissions (the employee level)
  const rp = page.locator('.modal', { hasText: 'إعدادات الدور — المخزن' }); await expect(rp).toBeVisible();
  await expect(rp.getByRole('tab', { name: 'الصلاحيات', selected: true })).toBeVisible(); await expect(rp.locator('[data-rp-level="employee"]')).toBeVisible();
});

// CI 30 Nov (PR 84, run 46490585711 — the test above answered «اكتب حاجة»): the steps start the settings' links read, and its ads' state
// says «ib:marketing» — the page is drawn again a moment after the card shows. A fill is two moves (the box takes the focus, then the
// text goes to whoever has it): the redraw between them left the text with nobody; by hand the box simply lost its focus. The read is
// held here so it lands exactly there — mid-word, then between a fill's own two moves.
test('a role\'s name typed as the settings\' links land: the card is drawn again around the same box — its focus, its text and its selection stay', async ({ page }) => {
  await openAi(page, 'المبرمج');
  let land; const gate = new Promise((r) => { land = r; }); let held = 0;
  await page.route('**/functions/v1/mkt-ads', async (route) => { if ((route.request().postDataJSON() || {}).action === 'status') { held += 1; await gate; } await route.fallback(); });
  await send(page, 'ضيف دور مخصص');
  const card = pg(page).locator('[data-cf="roleAdd"]'); const box = card.locator('[data-cf-in]');
  const old = () => card.evaluate((el) => { el.dataset.e2e = 'old'; }); const drawn = () => expect(pg(page).locator('[data-cf="roleAdd"][data-e2e="old"]')).toHaveCount(0);
  await expect(card).toContainText('اسم الدور الجديد؟'); await expect(box).toBeFocused(); await expect.poll(() => held).toBeGreaterThan(0);
  await page.keyboard.type('عمل'); await box.evaluate((el) => { el.dataset.e2e = 'his'; }); await old(); // the member is mid-word…
  const read = page.waitForResponse((r) => /\/functions\/v1\/mkt-ads$/.test(r.url())); land(); await read; await drawn(); // …the read lands: the page is drawn again
  await expect(box).toHaveAttribute('data-e2e', 'his'); await expect(box).toBeFocused(); // around the same box, still his
  await page.keyboard.type('يات'); await expect(box).toHaveValue('عمليات'); // the rest of the word goes on at the caret
  await card.locator('[data-cf-next]').click(); await expect(card).toContainText('فيه دور بالاسم ده');
  // a fill's own two moves with a redraw between them: the selection is still there for the text to replace
  await box.evaluate((el) => { el.select(); el.focus(); }); await old();
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('ib:marketing'))); await drawn();
  await page.keyboard.insertText('المخزن'); await expect(box).toHaveValue('المخزن');
  await card.locator('[data-cf-next]').click(); await expect(card.locator('[data-cf-done="name"]')).toContainText('المخزن');
});

test('a role\'s permissions: «عدّل صلاحيات دور عمليات» — its level asked, then «إعدادات الدور» on that level\'s matrix', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'عدّل صلاحيات دور عمليات');
  const card = pg(page).locator('[data-cf="access"]'); await expect(card.locator('[data-cf-done="role"]')).toContainText('عمليات');
  await expect(card.locator('[data-cf-done="what"]')).toContainText('الصلاحيات'); await expect(card).toContainText('صلاحيات أنهي مستوى');
  await card.locator('[data-cf-opt="manager"]').click(); await card.locator('[data-cf-open="access"]').click();
  const rp = page.locator('.modal', { hasText: 'إعدادات الدور — عمليات' }); await expect(rp).toBeVisible();
  await expect(rp.getByRole('tab', { name: 'الصلاحيات', selected: true })).toBeVisible(); await expect(rp.locator('[data-rp-level="manager"]')).toContainText('صلاحيات المدير');
});

test('a member: «غيّر دور سارة» — the new role (not his own), then a confirmation with the change; its button writes', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'غيّر دور سارة');
  const card = pg(page).locator('[data-cf="access"]'); await expect(card.locator('[data-cf-done="member"]')).toContainText('سارة أحمد');
  await expect(card.locator('[data-cf-done="what"]')).toContainText('الدور الأساسي');
  await expect(card.locator('[data-cf-opt="عمليات"]')).toHaveCount(0); // her own
  await card.locator('[data-cf-opt="مشاهد"]').click(); await card.locator('[data-cf-open="access"]').click();
  const cf = page.locator('.modal', { hasText: 'تغيير دور سارة أحمد' }); await expect(cf).toBeVisible(); await expect(cf).toContainText('عمليات ← مشاهد');
  const sara = () => mock.profiles.find((p) => p.member_code === 'M02'); expect(sara().role_id).toBe('ops');
  await cf.getByRole('button', { name: 'غيّر الدور' }).click(); await expect(cf).toHaveCount(0);
  await expect.poll(() => sara().role_id).toBe('viewer');
});

test('an alert: «ضيف تنبيه» — section, sub-section, element › type › state — then «إضافة تنبيه» filled; «امسح تنبيه …» = its confirmation', async ({ page }) => {
  await openAi(page, 'المبرمج');
  await send(page, 'ضيف تنبيه');
  const card = pg(page).locator('[data-cf="alertAdd"]'); await expect(card).toBeVisible();
  await card.locator('[data-cf-opt="' + SEC(1) + '"]').click(); await card.locator('[data-cf-opt="' + SEC(2) + '"]').click();
  await card.locator('[data-cf-opt="orders"]').click(); await card.locator('[data-cf-opt="delay"]').click(); await card.locator('[data-cf-opt="risk"]').click();
  await card.locator('[data-cf-skip="name"]').click(); await card.locator('[data-cf-open="alertAdd"]').click();
  const pop = page.locator('.modal.nr-modal'); await expect(pop).toBeVisible(); await expect(pop).toContainText('إضافة تنبيه — متأخرة');
  await expect(pop.locator('#nr-name')).not.toHaveValue(''); // the state's name
  // the recipients are the popup's own (a rule needs one): picked there, as by hand
  await pop.getByRole('checkbox', { name: 'أدمن', exact: true }).click();
  const n0 = mock.notif.rules.length; await pop.locator('[data-nr-save]').click(); await expect(pop).toHaveCount(0);
  await expect.poll(() => mock.notif.rules.length).toBe(n0 + 1);
  expect(mock.notif.rules.at(-1)).toMatchObject({ section_id: SEC(2), element: 'orders', type: 'delay', state: 'risk' });
  // the alert said by its name: picked; the delete is its confirmation
  await send(page, 'امسح تنبيه أوردرات متأخرة');
  const del = pg(page).locator('[data-cf="alertDelete"]'); await expect(del.locator('[data-cf-done="rule"]')).toContainText('أوردرات متأخرة');
  await del.locator('[data-cf-open="alertDelete"]').click();
  const cf = page.locator('.modal', { hasText: 'حذف التنبيه' }); await expect(cf).toBeVisible(); await cf.getByRole('button', { name: 'احذف' }).click();
  await expect.poll(() => mock.notif.rules.some((r) => r.id === SEC(101))).toBe(false);
});

test('another assistant: the settings are the developer\'s — «روح للمبرمج الذكي» starts the same steps; a member who is not the admin: the admin team\'s request only', async ({ page }) => {
  await openAi(page, 'المحاسب');
  await send(page, 'ضيف تنبيه');
  await expect(lastAns(page)).toContainText('ده مش اختصاصي — «تنبيه جديد» شغل المبرمج الذكي'); await expect(pg(page).locator('[data-cf]')).toHaveCount(0);
  const admin = await page.evaluate(() => ((window.IBTickets && window.IBTickets.rolesOf('admin')) || [])[0] || window.IbtekrTickets.ADMIN_ROLE);
  await expect(lastAns(page).locator('[data-mk-scope-team]')).toHaveText('افتح طلب لفريق ' + admin); // the settings are the admin's
  await lastAns(page).locator('[data-mk-scope-go]').click();
  await expect(pg(page).locator('[data-mk-greet="dev"]')).toContainText('أنا عرفت طلبك من «المحاسب الذكي»');
  await expect(pg(page).locator('[data-cf="alertAdd"]')).toBeVisible(); expect(asks().length).toBe(0);
});

test('not the admin: the developer says «مش من صلاحياتك»; another assistant offers the admin team\'s request', async ({ page }) => {
  mock.mkt.aiAgents.find((a) => a.id === 'stock').access = { ops: ['employee'] }; // 0185: «التشغيل الذكي» opened to ops' employees here
  await openAi(page, 'التشغيل', 'ops.dev@ibtekr.local');
  await send(page, 'اربط يوتيوب');
  await expect(lastAns(page)).toContainText('«ربط منصة» مش من صلاحياتك'); await expect(pg(page).locator('[data-cf]')).toHaveCount(0);
  await expect(lastAns(page).locator('[data-mk-scope="team"] [data-mk-scope-team]')).toContainText('افتح طلب لفريق');
  await expect(lastAns(page).locator('[data-mk-scope-go]')).toHaveCount(0);
});
