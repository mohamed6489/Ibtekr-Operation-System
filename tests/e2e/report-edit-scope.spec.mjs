import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// 0203 (docs/superpowers/plans/2026-12-02-report-edit-scope.md): a shared report is its maker's to change only while he may still
// give that «مين يشوفه» — the admin shared an employee's report with the company, or a team's report outlived its maker's managing
// the team. Its maker then reads it like the others (and may hide it for himself); «تعديل» is gone and the row says whose it is;
// the server refuses the write whatever the page asks. Mock only (made-up members).
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local'; const ACC = 'accounts.dev@ibtekr.local';
const ADMIN_ID = '00000000-0000-4000-8000-000000000001'; const OPS_ID = '00000000-0000-4000-8000-000000000002'; const ACC_ID = '00000000-0000-4000-8000-000000000004';
const RID = (n) => 'fa000000-0000-4000-8000-' + String(n).padStart(12, '0');
const SPEC = (element, type, states) => ({ parts: [{ element, type, states, items: [] }] });
const REP = (n, x) => ({ id: RID(900 + n), shape: 'table', scope: 'me', role_id: null, home: 'reports:orders', send: null, last_sent: null, created_by: ADMIN_ID, created_at: '2026-11-20T08:00:00Z', updated_at: '2026-11-20T08:00:00Z',
  spec: SPEC('orders', 'status', ['معلّق']), ...x });
const HELD = 'تعديله عند الأدمن';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });
async function signIn(page, hash, email = ADMIN) {
  await page.goto('/');
  await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  if (hash) await page.evaluate((x) => { location.hash = x; }, hash);
  if (hash && /^settings/.test(hash)) {
    await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  }
}
const signOut = async (page) => { await page.evaluate(() => window.IBAuth.signOut()); await expect(page.locator('#login')).toBeVisible(); };
const R = (page) => page.locator('#reports');
const custom = (page) => page.locator('.modal[role=dialog]', { hasText: 'تخصيص التقارير — ' });
const form = (page) => page.locator('.modal[data-rep-modal]');
const rowOf = (page, id) => custom(page).locator('.dc-row[data-pn-item="rep:' + id + '"]');
const saved = (id) => mock.st.reports.find((r) => r.id === id);
const defOf = (page, id) => page.evaluate((x) => { const D = window.IBReportDefs; const d = D.get(x); return d ? { scope: d.scope, canEdit: d.canEdit, mine: d.mine, own: D.own(d), beyond: D.beyond(d) } : null; }, id);
const trySave = (page, id, more) => page.evaluate(([x, m]) => { const D = window.IBReportDefs; const d = D.get(x); return D.save(Object.assign({ id: x, name: d.name, spec: d.spec, shape: d.shape, scope: d.scope, roleId: d.roleId, home: d.home, send: d.send }, m)).then((r) => ({ ok: r.ok, reason: r.reason })); }, [id, more || {}]);
const tryRemove = (page, id) => page.evaluate((x) => window.IBReportDefs.remove(x).then((r) => ({ ok: r.ok, reason: r.reason })), id);

test('the admin shares an employee\'s report with the company: from then on it is the admin\'s to change — its maker reads it, hides it for herself, and neither edits it, takes it back nor deletes it (the server refuses); her other report stays hers', async ({ page }) => {
  const SEND = { at: '09:00', repeat: 'daily', period: 'yesterday' };
  mock = await installSupabaseMock(page, { notifTree: { sections: [], rules: [] }, reports: [
    REP(1, { name: 'معلّق كل يوم', created_by: ACC_ID, send: SEND }), REP(2, { name: 'بتاع منى لوحدها', created_by: ACC_ID, spec: SPEC('orders', 'confirm', ['غير مؤكد']) })] });
  // ---- the admin: «تعديل» on the member's own report — «ليا بس» there is hers, said by her name; he gives it to the company
  await signIn(page, 'settings-notifications');
  const box = page.locator('[data-rep-settings]'); await expect(box.locator('[data-rep-set="' + RID(901) + '"]')).toContainText('لـ منى حسن بس');
  await box.locator('[data-rep-set-edit="' + RID(901) + '"]').click();
  const f = form(page); await expect(f).toContainText('تعديل تقرير — معلّق كل يوم');
  await expect(f.locator('#rep-scope')).toContainText('لـ منى حسن بس');
  await expect(f).toContainText('ده تقرير منى حسن: لو شاركته أوسع من اللي يقدر يشاركه هو، تعديله ومسحه بيبقوا عندك انت (الأدمن) بس.');
  await f.locator('#rep-scope').click();
  const scopes = await page.getByRole('option').allInnerTexts(); expect(scopes[0]).toBe('الشركة كلها'); expect(scopes[scopes.length - 1]).toBe('لـ منى حسن بس'); expect(scopes).not.toContain('ليا بس');
  await page.getByRole('option', { name: 'الشركة كلها', exact: true }).click(); await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved(RID(901))).toMatchObject({ scope: 'company', role_id: null, created_by: ACC_ID, name: 'معلّق كل يوم', send: SEND });
  await signOut(page);
  // ---- its maker: it is in her page like any report shared with her; «تعديل» is gone and the row says whose it is
  await signIn(page, 'reports-orders', ACC);
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeVisible(); await expect(R(page).locator('#rpanel [data-rep="' + RID(902) + '"]')).toBeVisible();
  expect(await defOf(page, RID(901))).toEqual({ scope: 'company', canEdit: false, mine: true, own: true, beyond: true });
  expect(await defOf(page, RID(902))).toEqual({ scope: 'me', canEdit: true, mine: true, own: true, beyond: false });
  await R(page).locator('[data-pn-custom]').click();
  const shared = rowOf(page, RID(901)); await expect(shared.locator('[data-rep-edit]')).toHaveCount(0);
  await expect(shared.locator('[data-rep-held]')).toHaveText(HELD);
  await expect(shared.locator('[data-rep-held]')).toHaveAttribute('title', 'التقرير ده متشارك مع «الشركة كلها» — أوسع من اللي تقدر تشاركه، فتعديله ومسحه عند الأدمن.');
  await expect(rowOf(page, RID(902)).locator('[data-rep-edit]')).toBeVisible(); await expect(rowOf(page, RID(902)).locator('[data-rep-held]')).toHaveCount(0);
  // she may still hide it for herself (her own prefs — never the report's row)
  await expect(shared.locator('[role=switch]')).toHaveAttribute('aria-checked', 'true'); await shared.locator('[role=switch]').click();
  await custom(page).getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]:visible')).toHaveCount(0);
  // the server, whatever the page asks: not its name, not its time, not back to «ليا بس», not deleted
  expect(await trySave(page, RID(901), { name: 'إعلان لكل الشركة' })).toEqual({ ok: false, reason: 'notfound' });
  expect(await trySave(page, RID(901), { send: { at: '07:15', repeat: 'daily', period: 'today' } })).toEqual({ ok: false, reason: 'notfound' });
  expect(await trySave(page, RID(901), { scope: 'me' })).toEqual({ ok: false, reason: 'notfound' });
  expect(await tryRemove(page, RID(901))).toEqual({ ok: false, reason: 'notfound' });
  expect(saved(RID(901))).toMatchObject({ scope: 'company', created_by: ACC_ID, name: 'معلّق كل يوم', send: SEND });
  // her other report is hers as before: the form, «ليا بس» alone, saved
  await R(page).locator('[data-pn-custom]').click(); await rowOf(page, RID(902)).locator('[data-rep-edit]').click();
  const e = form(page); await expect(e).toContainText('تعديل تقرير — بتاع منى لوحدها'); await expect(e).toContainText('التقرير ليك انت بس.');
  await e.locator('#rep-scope').click(); expect(await page.getByRole('option').allInnerTexts()).toEqual(['ليا بس']); await page.keyboard.press('Escape');
  await e.locator('#rep-name').fill('بتاع منى — اتعدّل'); await e.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved(RID(902))).toMatchObject({ name: 'بتاع منى — اتعدّل', scope: 'me', created_by: ACC_ID });
  await expect(custom(page)).toBeVisible(); await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  await signOut(page);
  // ---- the admin gives it back («لـ منى حسن بس»): it is hers again
  await signIn(page, 'settings-notifications');
  await page.locator('[data-rep-settings] [data-rep-set-edit="' + RID(901) + '"]').click();
  await form(page).locator('#rep-scope').click(); await page.getByRole('option', { name: 'لـ منى حسن بس', exact: true }).click(); await form(page).locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved(RID(901))).toMatchObject({ scope: 'me', created_by: ACC_ID });
  await signOut(page); await signIn(page, 'reports-orders', ACC);
  await expect(R(page).locator('#rpanel')).toBeVisible();
  await expect.poll(() => defOf(page, RID(901))).toEqual({ scope: 'me', canEdit: true, mine: true, own: true, beyond: false });
  expect(await trySave(page, RID(901), { name: 'رجع واتعدّل' })).toEqual({ ok: true, reason: undefined });
  expect(saved(RID(901)).name).toBe('رجع واتعدّل');
});

test('the admin shares it while its maker has the form open: her save is refused and takes nothing back — the report stays the company\'s as he left it, the form says so, and «تعديل» is gone when she looks again', async ({ page }) => {
  mock = await installSupabaseMock(page, { reports: [REP(1, { name: 'بتاع منى', created_by: ACC_ID })] });
  await signIn(page, 'reports-orders', ACC);
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeVisible();
  await R(page).locator('[data-pn-custom]').click(); await rowOf(page, RID(901)).locator('[data-rep-edit]').click();
  const f = form(page); await expect(f).toContainText('تعديل تقرير — بتاع منى');
  // meanwhile, the admin: the company's, under another name
  Object.assign(saved(RID(901)), { scope: 'company', name: 'للشركة كلها' });
  await f.locator('#rep-name').fill('نسخة منى القديمة'); await f.locator('[data-rep-save]').click();
  await expect(f.locator('.inline-note, [role=alert]').filter({ hasText: 'التقرير مش موجود، أو تعديله ومسحه مش من حقك' }).first()).toBeVisible();
  expect(saved(RID(901))).toMatchObject({ scope: 'company', name: 'للشركة كلها', created_by: ACC_ID });
  expect(mock.st.writes.filter((w) => w.table === 'reports')).toEqual([]);
  // the list was read again with the refusal
  await expect.poll(() => defOf(page, RID(901))).toEqual({ scope: 'company', canEdit: false, mine: true, own: true, beyond: true });
  await f.getByRole('button', { name: 'إلغاء' }).click(); await expect(form(page)).toHaveCount(0);
  await R(page).locator('[data-pn-custom]').click();
  await expect(rowOf(page, RID(901)).locator('[data-rep-edit]')).toHaveCount(0); await expect(rowOf(page, RID(901)).locator('[data-rep-held]')).toHaveText(HELD);
});

test('a team\'s report: its maker edits it while she manages the team — not once she does not (she still reads it; the server refuses the edit and the delete), and again when she does', async ({ page }) => {
  mock = await installSupabaseMock(page, { reports: [REP(1, { name: 'لفريق العمليات', scope: 'role', role_id: 'ops', created_by: OPS_ID })] });
  const ops = mock.profiles.find((p) => p.id === OPS_ID); const team = (mock.st.roles.find((r) => r.id === 'ops') || {}).name;
  ops.level = 'employee'; // she made it as the team's «مدير»; she is one no more
  await signIn(page, 'reports-orders', OPS);
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeVisible();
  expect(await defOf(page, RID(901))).toEqual({ scope: 'role', canEdit: false, mine: true, own: true, beyond: true });
  await R(page).locator('[data-pn-custom]').click();
  await expect(rowOf(page, RID(901)).locator('[data-rep-edit]')).toHaveCount(0);
  await expect(rowOf(page, RID(901)).locator('[data-rep-held]')).toHaveAttribute('title', 'التقرير ده متشارك مع «فريق ' + team + '» — أوسع من اللي تقدر تشاركه، فتعديله ومسحه عند الأدمن.');
  await custom(page).getByRole('button', { name: 'إلغاء' }).click();
  expect(await trySave(page, RID(901), { name: 'لسه بعدّل' })).toEqual({ ok: false, reason: 'notfound' });
  expect(await trySave(page, RID(901), { scope: 'me', roleId: null })).toEqual({ ok: false, reason: 'notfound' });
  expect(await tryRemove(page, RID(901))).toEqual({ ok: false, reason: 'notfound' });
  expect(saved(RID(901))).toMatchObject({ name: 'لفريق العمليات', scope: 'role', role_id: 'ops' });
  // a manager of the team again: hers to edit — to her team or to herself, never to the company
  await signOut(page); ops.level = 'manager';
  await signIn(page, 'reports-orders', OPS);
  await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeVisible();
  expect(await defOf(page, RID(901))).toEqual({ scope: 'role', canEdit: true, mine: true, own: true, beyond: false });
  await R(page).locator('[data-pn-custom]').click();
  await expect(rowOf(page, RID(901)).locator('[data-rep-held]')).toHaveCount(0); await rowOf(page, RID(901)).locator('[data-rep-edit]').click();
  const f = form(page); await f.locator('#rep-scope').click();
  expect(await page.getByRole('option').allInnerTexts()).toEqual(['فريقي: ' + team, 'ليا بس']); await page.keyboard.press('Escape');
  await f.locator('#rep-name').fill('لفريق العمليات — اتعدّل'); await f.locator('[data-rep-save]').click();
  await expect(page.locator('.toast', { hasText: 'اتحفظ تعديل التقرير' })).toBeVisible();
  expect(saved(RID(901))).toMatchObject({ name: 'لفريق العمليات — اتعدّل', scope: 'role', role_id: 'ops' });
  expect(await trySave(page, RID(901), { scope: 'company', roleId: null })).toEqual({ ok: false, reason: 'scope' });
});

for (const [name, size] of [['a phone (390)', { width: 390, height: 844 }], ['a tablet (820)', { width: 820, height: 1180 }]]) {
  test('on ' + name + ': the row of a report that is the admin\'s to change — its line, its switch and «' + HELD + '» fit, nothing off the screen', async ({ page }) => {
    await page.setViewportSize(size);
    mock = await installSupabaseMock(page, { reports: [REP(1, { name: 'أوردرات معلّقة لكل الشركة — تقرير اسمه طويل شوية', scope: 'company', created_by: ACC_ID })] });
    const fits = async (loc) => { const b = await loc.boundingBox(); expect(b, 'on the screen').not.toBeNull(); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(size.width + 1); };
    await signIn(page, 'reports-orders', ACC);
    await expect(R(page).locator('#rpanel [data-rep="' + RID(901) + '"]')).toBeAttached();
    await R(page).locator('[data-pn-custom]').scrollIntoViewIfNeeded(); await R(page).locator('[data-pn-custom]').click();
    const m = custom(page); await expect(m).toBeVisible(); await fits(m);
    const row = rowOf(page, RID(901)); await row.scrollIntoViewIfNeeded(); await fits(row);
    const held = row.locator('[data-rep-held]'); await expect(held).toHaveText(HELD); await fits(held); await fits(row.locator('[role=switch]'));
    // the words are whole (not cut) and inside the row
    const [hb, rb] = [await held.boundingBox(), await row.boundingBox()];
    expect(hb.y).toBeGreaterThanOrEqual(rb.y - 1); expect(hb.y + hb.height).toBeLessThanOrEqual(rb.y + rb.height + 1);
    expect(await held.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
}
