import { test, expect } from '@playwright/test';
import { INFO, INFO2, customersAfter } from '../functions/ar-info.mjs';
import { BANK, UNSURE } from '../functions/ar-bank.mjs';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';
import { AR_SEED } from './ar-mock.mjs';
import { auditScreen } from './ui-audit.mjs';

// «الرد الآلي» on live (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 2 — 0222 / 0223): the prototype v35's page on the real
// tables through IBAutoReply. The three audiences with the 197 starters of 0223, an edit with the stamp the screen read («حد تاني
// غيّره»), a new reply through the wizard, the switch and the delete, the sub-sections, a member without cs.manage, «مستني موافقة» and
// the KPIs from what the server reads, the settings card and its page (the row «ar», the master switch and the three's own), the quick replies and the
// templates (خدمة العملاء's) in their tabs, the composer's «/», and a project before 0222. Mock only.
const ADMIN = 'admin.dev@ibtekr.local'; const OPS = 'ops.dev@ibtekr.local';
let mock = null; let pageErrors = [];
async function boot(page, opts = {}) {
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, opts);
}
test.beforeEach(async () => { test.skip(LIVE, 'asserts on the mocked Supabase'); });
test.afterEach(() => { if (LIVE || !mock) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); mock = null; });
async function signIn(page, id, hash = '#autoreply') {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', id); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate((h) => { location.hash = h; }, hash);
}
const P = (page) => page.locator('#pg-autoreply');
const ready = (page) => page.waitForFunction(() => window.IBAutoReply && window.IBAutoReply.state() === 'ready' && document.querySelector('#pg-autoreply .ar-body'));
const seedOf = (aud) => AR_SEED.items.filter((r) => r.aud === aud);
const firstReply = (aud) => seedOf(aud).find((r) => r.kind === 'reply');

test('the menu opens it on «العملاء»: the three audiences with 0223\'s starters, the master switch off; every starter keyword routes to its own item, no stray or unfilled variable', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN);
  await expect(page.locator('nav.sidebar .nav-item[data-page="autoreply"]')).toHaveText(/الرد الآلي/);
  await ready(page);
  await expect(page).toHaveURL(/#autoreply$/);
  const tabs = P(page).getByRole('tablist', { name: 'أقسام الرد الآلي' }).getByRole('tab');
  await expect(tabs).toHaveText([
    new RegExp('الفريق\\s*' + seedOf('team').length), new RegExp('العملاء\\s*' + seedOf('customers').length), new RegExp('المبتكرين\\s*' + seedOf('makers').length), /مستني موافقة\s*0/, /التقارير/]);
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(P(page)).toContainText('الرد الآلي متوقف'); // the master switch off (0223's row «ar»)
  await expect(P(page).locator('[data-ar-rule="' + firstReply('customers').id + '"]')).toContainText(firstReply('customers').name);
  // the prototype's own checks (tools/autoreply-proto/ver-v35.cjs) on the live rows: the matcher, the variables, the modes
  const out = await page.evaluate(() => {
    const A = window.IBPages.all().autoreply.api; const R = A.rules(); const stray = []; const unfilled = []; const route = [];
    const keyOf = (r) => r.kind + ':' + r.el + ':' + r.d;
    for (const r of R) {
      for (const t of [r.text, r.textEn]) { const s = A.strayVar(r, t); if (s) stray.push(r.name + ' {' + s + '}'); }
      const left = (A.fill(r.text, A.sampleVars(r.to, r)).match(/\{[^{}]+\}/g) || []); if (left.length) unfilled.push(r.name + ' ' + left.join(' '));
      for (const k of r.on ? r.keys.concat(r.keysEn) : []) { const m = A.match(r.to, k); // an item that is off answers nothing (0223 keeps the prototype's «متوقف» ones) if (!m) { route.push(r.name + ' «' + k + '» → (nothing)'); continue; }
        const hit = R.find((x) => x.id === m.id); if (hit.id !== r.id && keyOf(hit) !== keyOf(r)) route.push(r.name + ' «' + k + '» → «' + hit.name + '»'); }
    }
    return { n: R.length, stray, unfilled, route };
  });
  expect(out).toEqual({ n: AR_SEED.items.length, stray: [], unfilled: [], route: [] });
  // the team's tab by its own hash
  await page.evaluate(() => { location.hash = '#autoreply-team'; });
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await expect(P(page).locator('[data-ar-rule="' + firstReply('team').id + '"]')).toBeVisible();
});

test('an edit goes to ar_items with the stamp the screen read; another member\'s save first → «حد تاني غيّر ده» and the row read again', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN); await ready(page);
  const it = firstReply('customers');
  await page.evaluate((id) => { const A = window.IBPages.all().autoreply.api; A.openForm(A.rules().find((r) => r.id === id)); }, it.id);
  const m = page.locator('.modal.ar-form');
  await expect(m.locator('#ar-f-name')).toHaveValue(it.name);
  await m.locator('#ar-f-name').fill('رد ترحيبي جديد');
  await m.locator('[data-ar-save]').click();
  await expect(m).toHaveCount(0);
  await expect(P(page).locator('[data-ar-rule="' + it.id + '"] .nr-name')).toHaveText('رد ترحيبي جديد');
  expect(mock.ar.items.find((r) => r.id === it.id).name).toBe('رد ترحيبي جديد');
  expect(mock.ar.writes.filter((w) => w.table === 'ar_items' && w.op === 'update')).toEqual([{ table: 'ar_items', op: 'update', id: it.id, cols: ['name', 'sub_id', 'spec', 'active', 'sort'] }]);
  // another member saves the same item while the form is open: the write names the old stamp → nothing written, «حد تاني …»
  await page.evaluate((id) => { const A = window.IBPages.all().autoreply.api; A.openForm(A.rules().find((r) => r.id === id)); }, it.id);
  await m.locator('#ar-f-name').fill('اسم مني');
  mock.ar.items.find((r) => r.id === it.id).name = 'اسم عضو تاني'; mock.ar.items.find((r) => r.id === it.id).updated_at = new Date(Date.now() + 5000).toISOString();
  await m.locator('[data-ar-save]').click();
  await expect(page.locator('.toast', { hasText: 'حد تاني غيّر ده من شوية' })).toBeVisible();
  await expect(m).toBeVisible(); // the form stays — his words are still there
  await expect(m.locator('#ar-f-name')).toHaveValue('اسم مني');
  expect(mock.ar.items.find((r) => r.id === it.id).name).toBe('اسم عضو تاني');
  await page.waitForFunction((id) => window.IBAutoReply.rows().find((r) => r.id === id).name === 'اسم عضو تاني', it.id); // read again
});

test('a new reply: the wizard\'s five steps → one insert; its switch and its delete go through the adapter (ids and counts in the log, never a text)', async ({ page }) => {
  // (the switch answers only where the auto-reply is enabled for the tab's people — decision 38)
  await boot(page, { autoreply: { settings: { ...AR_SEED.settings, liveFor: ['customers'] } } }); await signIn(page, ADMIN); await ready(page);
  await page.evaluate(() => { window.IBPages.all().autoreply.api.openForm(null, { to: 'customers', kind: 'reply', name: 'رد تجربة', keys: ['تجربة الرد'], text: 'ده رد تجربة 👋' }); });
  const m = page.locator('.modal.ar-form');
  for (let i = 0; i < 4; i += 1) await m.locator('[data-ar-next]').click();
  await m.locator('[data-ar-save]').click();
  await expect(m).toHaveCount(0);
  const ins = mock.ar.writes.filter((w) => w.table === 'ar_items' && w.op === 'insert'); expect(ins.length).toBe(1);
  const id = ins[0].id; expect([ins[0].aud, ins[0].kind]).toEqual(['customers', 'reply']);
  const row = mock.ar.items.find((r) => r.id === id);
  expect([row.name, row.spec.keys, row.spec.text]).toEqual(['رد تجربة', ['تجربة الرد'], 'ده رد تجربة 👋']);
  const card = P(page).locator('[data-ar-rule="' + id + '"]'); await expect(card).toBeVisible();
  // the switch → active false on the server
  await card.locator('#ar-on-' + id).click();
  await expect.poll(() => mock.ar.items.find((r) => r.id === id).active).toBe(false);
  await expect(P(page).locator('[data-ar-rule="' + id + '"]')).toHaveClass(/\boff\b/);
  // ⋮ → «حذف» → confirm → the row goes
  await P(page).locator('[data-ar-rule="' + id + '"]').getByRole('button', { name: 'إجراءات' }).click();
  await page.getByRole('menuitem', { name: 'حذف' }).click();
  await page.locator('.modal').getByRole('button', { name: 'احذف' }).click();
  await expect(P(page).locator('[data-ar-rule="' + id + '"]')).toHaveCount(0);
  expect(mock.ar.items.some((r) => r.id === id)).toBe(false);
  const log = () => mock.activity.filter((a) => /^cs\.ar\./.test(a.action || '')); // a line of the log is written after the page moved on
  await expect.poll(() => log().map((a) => a.action)).toEqual(expect.arrayContaining(['cs.ar.item.add', 'cs.ar.item.off', 'cs.ar.item.delete']));
  for (const a of log()) expect(JSON.stringify(a)).not.toMatch(/رد تجربة|تجربة الرد/);
});

test('sub-sections: added in a main section, renamed, deleted — ar_subs; an item put in one goes back to its box when the section goes', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN); await ready(page);
  await P(page).locator('[data-ar-sub-add="customers-reply"]').click();
  let m = page.locator('.modal').last(); await m.locator('#name').fill('العروض'); await m.getByRole('button', { name: 'ضيف القسم' }).click();
  await expect.poll(() => mock.ar.subs.length).toBe(1);
  const sub = mock.ar.subs[0]; expect([sub.aud, sub.kind, sub.name]).toEqual(['customers', 'reply', 'العروض']);
  const box = P(page).locator('[data-ar-sub="' + sub.id + '"]'); await expect(box).toBeVisible();
  // an item moved into it (the adapter — the page's «انقل لقسم تاني» calls the same)
  const it = firstReply('customers');
  await page.evaluate(([id, s]) => window.IBAutoReply.moveItems([id], s), [it.id, sub.id]);
  await expect.poll(() => mock.ar.items.find((r) => r.id === it.id).sub_id).toBe(sub.id);
  // the section's ⋮ menu and one of its items — opened again when the page drew itself after the last write while it was open (CI
  // 14 Dec: «element was detached from the DOM» — the write's own redraw came after the click on ⋮)
  const menuItem = async (name) => expect(async () => {
    if (!(await page.getByRole('menuitem', { name }).isVisible())) await P(page).locator('[data-ar-sub="' + sub.id + '"]').getByRole('button', { name: /^إجراءات القسم/ }).click();
    await page.getByRole('menuitem', { name }).click({ timeout: 2000 });
  }).toPass({ timeout: 15000 });
  // rename
  await menuItem('تغيير الاسم');
  m = page.locator('.modal').last(); await m.locator('#name').fill('عروض الموسم'); await m.getByRole('button', { name: 'احفظ' }).click();
  await expect.poll(() => mock.ar.subs[0] && mock.ar.subs[0].name).toBe('عروض الموسم');
  await expect(P(page).locator('[data-ar-sub="' + sub.id + '"]')).toContainText('عروض الموسم'); // the page drawn with it
  // delete: the section only — its item back in its box (on delete set null)
  await menuItem('حذف القسم');
  await page.locator('.modal').last().getByRole('button', { name: 'احذف القسم' }).click();
  await expect.poll(() => mock.ar.subs.length).toBe(0);
  expect(mock.ar.items.find((r) => r.id === it.id).sub_id).toBe(null);
  await expect(P(page).locator('[data-ar-sub="' + sub.id + '"]')).toHaveCount(0);
});

test('a member without cs.manage reads it and cannot write (no «+», the switch shut, «جرّبه» only in ⋮; the adapter and the server refuse too); the team\'s replies are the admin\'s', async ({ page }) => {
  await boot(page); await signIn(page, OPS); await ready(page);
  await expect(P(page)).toContainText('للعرض بس — التعديل محتاج صلاحية «إدارة خدمة العملاء».');
  await expect(P(page).locator('[data-ar-sub-add]')).toHaveCount(0);
  const it = firstReply('customers');
  await expect(P(page).locator('#ar-on-' + it.id)).toBeDisabled(); // the switch is the editors' — the note on top says why
  await P(page).locator('[data-ar-rule="' + it.id + '"]').getByRole('button', { name: 'إجراءات' }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['جرّبه في المحادثة']); // no «تعديل» / «انقل» / «حذف»
  await page.keyboard.press('Escape');
  await expect(P(page).locator('[data-ar-add-in]')).toHaveCount(0); // no box «+»
  expect(mock.ar.writes).toEqual([]);
  // the adapter refuses before the server; the server refuses anyway (0222's RLS)
  expect(await page.evaluate((id) => window.IBAutoReply.setActive([id], false).then((r) => r.reason), it.id)).toBe('forbidden');
  const direct = await page.evaluate((id) => window.IBSupabase.client.from('ar_items').update({ active: false }).eq('id', id).select('id').then((r) => (r.data || []).length), it.id);
  expect(direct).toBe(0); expect(mock.ar.items.find((r) => r.id === it.id).active).toBe(true);
  await page.evaluate(() => { location.hash = '#autoreply-team'; });
  await expect(P(page)).toContainText('ردود الفريق للعرض بس — بتتعدّل من الأدمن.');
});

test('«مستني موافقة» and the KPIs from the server: an approval that reaches the member, the engine\'s runs of today; the decision on the server (phase 5 — 0248)', async ({ page }) => {
  const now = new Date().toISOString(); const later = new Date(Date.now() + 12 * 60000).toISOString();
  await boot(page, { autoreply: {
    approvals: [{ id: 'a2227777-0000-4000-8000-000000000001', aud: 'customers', title: 'عايز ألغي الأوردر 181668', roles: ['cs'], level: 'manager', status: 'pending', timeout_at: later, created_at: now },
      { id: 'a2227777-0000-4000-8000-000000000002', aud: 'makers', title: 'عايز امسح منتجي', roles: ['vendors_followup'], level: 'manager', status: 'pending', timeout_at: later, created_at: now }],
    runs: [{ at: now, aud: 'customers', channel: 'wa1', what: 'reply', result: 'sent' }, { at: now, aud: 'customers', channel: 'wa1', what: 'ask', result: 'queued' },
      { at: now, aud: 'customers', channel: 'wa1', what: 'handoff', result: 'sent', code: 'asked' }, { at: now, aud: 'team', channel: 'wa4', what: 'reply', result: 'sent' }] } });
  await signIn(page, ADMIN); await ready(page);
  await expect(P(page).locator('.ar-kpis .kpi').first()).toContainText('4'); // reply + ask + the handoff line + the team's reply (the admin reads the team's runs)
  await expect(P(page).locator('.ar-kpis')).toContainText('اتحوّل لعضو الفريق');
  await P(page).getByRole('tab', { name: /مستني موافقة/ }).click();
  await expect(page).toHaveURL(/#autoreply-approvals$/);
  const card = P(page).locator('[data-ar-pend="a2227777-0000-4000-8000-000000000001"]');
  await expect(card).toContainText('عايز ألغي الأوردر 181668');
  await card.locator('[data-ar-ok]').click();
  await expect(page.locator('.toast', { hasText: 'اتوافق' })).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect.poll(() => mock.ar.approvals[0].status).toBe('approved');
  expect(mock.ar.approvals[0].ticket_id).toBeTruthy();
  // «رفض» asks for an optional reason, then rejects
  const card2 = P(page).locator('[data-ar-pend="a2227777-0000-4000-8000-000000000002"]');
  await card2.locator('[data-ar-no]').click();
  const dlg = page.getByRole('dialog', { name: /رفض الطلب/ }); await expect(dlg).toBeVisible();
  await dlg.locator('textarea').fill('مش هينفع دلوقتي');
  await dlg.getByRole('button', { name: 'رفض' }).click();
  await expect.poll(() => mock.ar.approvals[1].status).toBe('rejected');
  expect(mock.ar.approvals[1].note).toBe('مش هينفع دلوقتي');
  expect(mock.ar.calls.filter((x) => x.fn === 'ar_approval_decide')).toHaveLength(2);
});

test('«الإعدادات › التشغيل › الرد الآلي»: «عام» saves the hours into the row «ar» (with its stamp) and never the switches; the quick replies and the templates in their tabs', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN, '#settings');
  await page.locator('[data-set-jump-to="التشغيل"]').click();
  const card = page.locator('[data-set-card="autoreply"]'); await expect(card).toBeVisible();
  await expect(card).toContainText('الرد الآلي');
  await card.locator('[data-set-edit="autoreply"]').click();
  await expect(page).toHaveURL(/#settings-autoreply$/);
  const S = page.locator('[data-set-wrap="autoreply"]');
  await expect(S.locator('#ars-live')).toBeEnabled(); await expect(S.locator('#ars-live')).not.toBeChecked(); // off — the admin's to turn on
  await S.locator('button.select#ars-from').click(); await page.getByRole('option', { name: '10:00 ص' }).click();
  await expect(S.locator('[data-ars-dirty]')).toBeVisible();
  await S.locator('[data-ars-save]').click();
  await expect(S.locator('[data-ars-dirty]')).toBeHidden();
  expect(mock.settings.find((x) => x.section === 'ar').data.from).toBe('10:00');
  expect(mock.settings.find((x) => x.section === 'ar').data.live).toBe(false);
  // the quick replies (خدمة العملاء's — IBCS): the seeded one, a new one
  await S.locator('[data-ars-tab="quick"]').click();
  await expect(page).toHaveURL(/#settings-autoreply-quick$/);
  await expect(S.locator('code.ar-code')).toContainText(['/شحن']);
  await S.getByRole('button', { name: 'رد سريع' }).click();
  const m = page.locator('.modal').last();
  await m.locator('#name').fill('شكر بعد الاستلام'); await m.locator('#key').fill('شكر'); await m.locator('#text').fill('شكراً إنك اخترتي إبتكر ❤️');
  await m.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(m.locator('.err-msg')).toContainText('الاختصار بيبدأ بـ «/»');
  await m.locator('#key').fill('/شكر'); await m.getByRole('button', { name: 'ضيف', exact: true }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(S.locator('code.ar-code')).toHaveCount(2);
  expect(mock.csWrites.find((x) => x.table === 'cs_quick_replies' && x.op === 'insert').key).toBe('/شكر');
  // the templates (cs_templates — the composer's «قالب» and the campaigns'): the seeded card, a new one through the cs page's own editor
  await S.locator('[data-ars-tab="templates"]').click();
  await expect(S.locator('.tcard[data-tpl]')).toHaveCount(1);
  await S.locator('[data-ars-tpl-add]').click();
  const t = page.locator('.modal').last();
  await t.locator('#name').fill('تم الشحن');
  await t.locator('#tp-body').fill('أوردرك {رقم_الأوردر} اتشحن 🚚 تابعه: {رابط_التتبع}');
  await t.getByRole('button', { name: 'حفظ القالب' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(S.locator('.tcard[data-tpl]')).toHaveCount(2);
  const w = mock.csWrites.find((x) => x.table === 'cs_templates' && x.op === 'insert');
  expect(w.name).toBe('تم الشحن'); expect(w.body).toBeUndefined(); // the text is never in the write log
});

// «قواعد المحادثة» (Safwat 13 Dec — the plan's decision 44): a row per group in «سلوك المحادثة», each group its own numbers, «حفظ» writes
// them into the row «ar» kept to 0…50 / 0…240 (the engine reads `rules.<group>`)
test('«قواعد المحادثة»: the three groups with 5 / 10 by default, each saved on its own into the row «ar»', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN, '#settings-autoreply');
  const S = page.locator('[data-set-wrap="autoreply"]');
  await S.locator('[data-ars-tab="behavior"]').click();
  const R = S.locator('[data-ars-rules]'); await expect(R).toBeVisible();
  await expect(R.locator('[data-ars-rule]')).toHaveCount(3);
  await expect(R.locator('#ars-rule-customers-req')).toHaveValue('5'); await expect(R.locator('#ars-rule-team-rep')).toHaveValue('10');
  await R.locator('#ars-rule-makers-req').fill('2'); await R.locator('#ars-rule-makers-rep').fill('0');
  await R.locator('#ars-rule-team-req').fill('999');
  await expect(R.locator('[data-ars-rule-sum="makers"]')).toHaveText('لحد 2 طلبات في اليوم · نفس الرد من غير فاصل');
  await expect(S.locator('[data-ars-dirty]')).toBeVisible();
  await S.locator('[data-ars-save]').click(); await expect(S.locator('[data-ars-dirty]')).toBeHidden();
  const rules = mock.settings.find((x) => x.section === 'ar').data.rules;
  expect(rules).toEqual({ customers: { req: 5, rep: 10 }, makers: { req: 2, rep: 0 }, team: { req: 50, rep: 10 } });
});

// Safwat 7 Dec («الرد الالي مش بتحمل» — the plan's decision 39): a refresh while standing on the page draws it once before the session is
// back; the adapter used to call itself «ready» with nothing read, and the page stayed on «بنحمّل الردود…» for good
test('a refresh while standing on the page (and on its settings): the replies are read once the session is back', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN); await ready(page);
  await expect(P(page).locator('[data-ar-rule]').first()).toBeVisible();
  for (let i = 0; i < 2; i += 1) {
    await page.reload();
    await expect(P(page).locator('[data-ar-rule]').first()).toBeVisible();
    await expect(P(page)).not.toContainText('بنحمّل الردود');
  }
  await page.evaluate(() => { location.hash = '#settings-autoreply'; });
  await expect(page.locator('#ars-live')).toBeVisible();
  await page.reload();
  await expect(page.locator('#ars-live')).toBeVisible();
});

// Safwat 7 Dec («الرد الالي في جميع الردود و الاستفسارات تبقي disabled لو الرد الالي مش مفعل من الاعدادات» — the plan's decision 38):
// a tab whose people the auto-reply isn't enabled for reads disabled card by card — the switch shut and unchecked whatever the reply's
// saved state —, the saved state stays (the bulk bar still writes it), and the tab that is enabled keeps its switches
test('auto-reply not enabled for a tab: every card reads «مش مفعّل» with its switch shut, the saved state stays; the enabled tab answers', async ({ page }) => {
  await boot(page, { autoreply: { settings: { ...AR_SEED.settings, live: false, liveFor: ['makers'] } } }); await signIn(page, ADMIN); await ready(page);
  const cards = P(page).locator('[data-ar-rule]'); const n = await cards.count(); expect(n).toBeGreaterThan(3);
  await expect(P(page).locator('[data-ar-rule][data-ar-shut="customers"]')).toHaveCount(n); // all of them, replies and inquiries and requests
  const it = firstReply('customers'); expect(it.active).toBe(true);
  const sw = P(page).locator('#ar-on-' + it.id);
  await expect(sw).toBeDisabled(); await expect(sw).toHaveAttribute('aria-checked', 'false');
  const card = P(page).locator('[data-ar-rule="' + it.id + '"]');
  await expect(card).toHaveClass(/\bar-shut\b/); await expect(card).toHaveClass(/\boff\b/);
  await expect(card.locator('.nr-rule-side')).toContainText('مش مفعّل');
  await expect(card.locator('.nr-rule-side')).toHaveAttribute('title', /الرد الآلي مش مفعّل لـ«العملاء» من «الإعدادات › الرد الآلي»/);
  await expect(P(page).locator('.nr-main-sub').first()).toContainText('مش مفعّل من الإعدادات');
  await expect(P(page).locator('.nr-main-sub').first()).not.toContainText('شغّال');
  expect(mock.ar.items.find((r) => r.id === it.id).active).toBe(true); // nothing was written — the reply's own state waits for the day it is enabled
  expect(mock.ar.writes.filter((w) => w.table === 'ar_items')).toEqual([]);
  // the makers are enabled: their cards are live and the switch writes
  await page.evaluate(() => { location.hash = '#autoreply-makers'; });
  const mk = firstReply('makers'); const msw = P(page).locator('#ar-on-' + mk.id);
  await expect(msw).toBeEnabled(); await expect(msw).toHaveAttribute('aria-checked', 'true');
  await expect(P(page).locator('[data-ar-rule][data-ar-shut]')).toHaveCount(0);
  await expect(P(page).locator('.nr-main-sub').first()).toContainText('شغّال');
  await msw.click();
  await expect.poll(() => mock.ar.items.find((r) => r.id === mk.id).active).toBe(false);
});

// Safwat 6 Dec («عايز اشغله علي المبتكرين بس الاول يبقي من واتس المبتكرين» — the plan's decision 24): the row «ar» with
// liveFor = ['makers'] and the master switch off — the page says who it answers, saving the hours keeps the list, and the master switch
// turns everything off in one press (and stays the admin's to turn on again — 15 Dec)
test('liveFor makers: the page and the settings say «شغّال لـ«المبتكرين» بس», a save keeps the list, and the switch off clears it with the master', async ({ page }) => {
  await boot(page, { autoreply: { settings: { ...AR_SEED.settings, live: false, liveFor: ['makers'] } } }); await signIn(page, ADMIN);
  await ready(page);
  const note = P(page).locator('[data-ar-live-some="makers"]');
  await expect(note).toContainText('الرد الآلي شغّال لـ«المبتكرين» بس'); await expect(note).toContainText('«العملاء والفريق» لسه من غير أي رد');
  await expect(note).not.toContainText('تجربة');
  await expect(P(page)).not.toContainText('الرد الآلي متوقف');
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('[data-set-jump-to="التشغيل"]').click();
  const card = page.locator('[data-set-card="autoreply"]'); await expect(card).toContainText('شغّال لـ«المبتكرين» بس');
  await card.locator('[data-set-edit="autoreply"]').click();
  const S = page.locator('[data-set-wrap="autoreply"]');
  await expect(S.locator('#ars-live')).toBeEnabled(); await expect(S.locator('#ars-live')).toBeChecked();
  await expect(S.locator('[data-ars-live-some="makers"]')).toContainText('شغّال لـ«المبتكرين» بس');
  await expect(S.locator('#ars-live-makers')).toBeChecked(); await expect(S.locator('#ars-live-customers')).not.toBeChecked(); await expect(S.locator('#ars-live-team')).not.toBeChecked();
  // «حفظ» writes the page's own keys over the row — the list stays
  await S.locator('button.select#ars-from').click(); await page.getByRole('option', { name: '10:00 ص' }).click();
  await S.locator('[data-ars-save]').click(); await expect(S.locator('[data-ars-dirty]')).toBeHidden();
  const row = () => mock.settings.find((x) => x.section === 'ar').data;
  expect([row().from, row().live, row().liveFor]).toEqual(['10:00', false, ['makers']]);
  // off: one press, nothing asked — the master and the list together, and who was on is remembered
  await S.locator('#ars-live').click();
  await expect(S.locator('#ars-live')).not.toBeChecked(); await expect(S.locator('#ars-live')).toBeEnabled();
  expect([row().live, row().liveFor, row().liveLast]).toEqual([false, [], ['makers']]);
  await expect(S.locator('[data-ars-live-some]')).toHaveCount(0);
  await expect(S.locator('#ars-live-makers')).not.toBeChecked();
});

// Safwat 15 Dec («فترة التجربة خلصت عايز باقي الرد الالي يشتغل و اقدر اوقفه و اشغله زي ما انا عايز» —
// docs/superpowers/plans/2026-12-15-autoreply-switch.md decision 3): the master switch and one for each of العملاء · المبتكرين · الفريق,
// the admin's, written at once. On asks first; off is one press. The row keeps what the engine reads (everybody = live, some = liveFor)
test('the switches: each of the three turns on after a confirm and off in one press; the three on = `live`; the master off remembers who was on and on brings them back', async ({ page }) => {
  await boot(page, { autoreply: { settings: { ...AR_SEED.settings, live: false, liveFor: ['makers'] } } }); await signIn(page, ADMIN, '#settings-autoreply');
  const S = page.locator('[data-set-wrap="autoreply"]'); await expect(S.locator('#ars-live')).toBeChecked();
  const row = () => { const d = mock.settings.find((x) => x.section === 'ar').data; return [d.live, d.liveFor, d.liveLast || null]; };
  const dlg = page.getByRole('dialog');
  // «العملاء» on: asked first — «إلغاء» writes nothing
  await S.locator('#ars-live-customers').click();
  await expect(dlg).toContainText('تشغيل الرد الآلي لـ«العملاء»'); await expect(dlg).toContainText('في مواعيد الشغل');
  await dlg.getByRole('button', { name: 'إلغاء' }).click(); await expect(dlg).toHaveCount(0);
  expect(row()).toEqual([false, ['makers'], null]); await expect(S.locator('#ars-live-customers')).not.toBeChecked();
  await S.locator('#ars-live-customers').click(); await dlg.getByRole('button', { name: 'شغّل' }).click();
  await expect(S.locator('#ars-live-customers')).toBeChecked();
  expect(row()).toEqual([false, ['customers', 'makers'], null]);
  await expect(S.locator('[data-ars-live-some="customers makers"]')).toContainText('شغّال لـ«العملاء والمبتكرين» بس');
  // «الفريق» on: the three = the master key, the list empty
  await S.locator('#ars-live-team').click(); await expect(dlg).toContainText('على أرقام الفريق هيترد عليها آليًا في أي وقت');
  await dlg.getByRole('button', { name: 'شغّل' }).click();
  await expect(S.locator('#ars-live-team')).toBeChecked();
  expect(row()).toEqual([true, [], null]);
  await expect(S.locator('[data-ars-live-some]')).toHaveCount(0); await expect(S.locator('[data-ars-live-auds]')).toHaveAttribute('data-ars-live-auds', 'customers makers team');
  // one off: no question — the other two stay
  await S.locator('#ars-live-makers').click(); await expect(S.locator('#ars-live-makers')).not.toBeChecked(); await expect(dlg).toHaveCount(0);
  expect(row()).toEqual([false, ['customers', 'team'], null]);
  // the master off: everything, and who was on is kept; on again asks, naming them, and brings them back (not the one turned off)
  await S.locator('#ars-live').click(); await expect(S.locator('#ars-live')).not.toBeChecked();
  expect(row()).toEqual([false, [], ['customers', 'team']]);
  await S.locator('#ars-live').click(); await expect(dlg).toContainText('تشغيل الرد الآلي لـ«العملاء والفريق»');
  await dlg.getByRole('button', { name: 'شغّل' }).click(); await expect(S.locator('#ars-live')).toBeChecked();
  expect(row().slice(0, 2)).toEqual([false, ['customers', 'team']]);
  await expect(S.locator('#ars-live-makers')).not.toBeChecked();
  // the last one off = everything off
  await S.locator('#ars-live-customers').click(); await expect(S.locator('#ars-live-customers')).not.toBeChecked();
  await S.locator('#ars-live-team').click(); await expect(S.locator('#ars-live')).not.toBeChecked();
  expect(row()).toEqual([false, [], ['team']]);
  // the page itself says so
  await page.evaluate(() => { location.hash = '#autoreply'; }); await ready(page);
  await expect(P(page)).toContainText('الرد الآلي متوقف'); await expect(P(page)).toContainText('التشغيل من «الإعدادات › الرد الآلي»');
});

// Safwat 22 Dec («عايز اختار الخطوط اللي يحصل منها الرد … مع امكانية اني اختار اكتر من خط»; the answers: the kind switches stay above the
// numbers · a number whose job is «تنبيهات بس» shows locked with the reason · «يرد آليًا» leaves the other tab): under each kind its own
// lines, each with its own switch (`chans.<id>.on` — saved with «حفظ»)
test('the lines: each kind lists its own, a number set to the alerts alone is locked with its reason, a kind that is off locks its lines, and «حفظ» writes the line', async ({ page }) => {
  await boot(page, { autoreply: { settings: { ...AR_SEED.settings, live: false, liveFor: ['customers'] } } });
  const ch = (id, name, audience, kind, uses, status) => ({ id, name, audience, kind, status, number: null, cap_per_day: 300, uses, since: null, last_message_at: null, meta: {}, updated_at: null });
  mock.cs.channels = mock.cs.channels.map((c) => (['wa1', 'wa2'].includes(c.id) ? { ...c, status: 'connected' } : c))
    .concat([ch('wa3', 'واتساب 3 · تنبيهات العملاء', 'customers', 'meta', 'alerts', 'connected'), ch('wa4', 'واتساب 4 · العملاء', 'customers', 'qr', 'auto', 'disconnected')]);
  await signIn(page, ADMIN, '#settings-autoreply');
  const S = page.locator('[data-set-wrap="autoreply"]');
  await expect(S.locator('#ars-live-customers')).toBeChecked();
  // «العملاء»: its numbers and the page's channels, in order — and the one set to the alerts alone is locked with its reason
  const cust = S.locator('[data-ars-live-chans="customers"]');
  await expect(cust.locator('[data-ars-ch]')).toHaveCount(7); // wa1 · wa3 · wa4 · ماسنجر وتعليقاته · إنستجرام وتعليقاته
  // the numbers in a group of their own, the page's channels in another (Safwat 22 Dec — «يقدر يميز بين الارقام و القنوات»)
  await expect(cust.locator('[data-ars-ch-grp]')).toHaveCount(2);
  await expect(cust.locator('[data-ars-ch-grp="أرقام واتساب"] [data-ars-ch]')).toHaveCount(3);
  await expect(cust.locator('[data-ars-ch-grp="قنوات الصفحة"] [data-ars-ch]')).toHaveCount(4);
  await expect(cust.locator('[data-ars-ch="wa1"]')).toContainText('متصل');
  await expect(cust.locator('[data-ars-ch="wa1"]')).toContainText('رقم على Meta');
  await expect(S.locator('#ars-ch-wa1')).toBeChecked();
  await expect(cust.locator('[data-ars-ch="wa4"]')).toContainText('مش مربوط');
  await expect(cust.locator('[data-ars-ch="wa4"]')).toContainText('رقم بالـ QR');
  await expect(cust.locator('[data-ars-ch="wa3"]')).toContainText('للتنبيهات بس');
  await expect(cust.locator('[data-ars-ch="wa3"]')).toHaveAttribute('data-ars-ch-why', 'alerts');
  await expect(S.locator('#ars-ch-wa3')).toBeDisabled(); await expect(S.locator('#ars-ch-wa3')).not.toBeChecked();
  // a kind that is off: its lines read as locked by it, and the team has no number yet
  await expect(S.locator('[data-ars-live-chans="makers"] [data-ars-ch="wa2"]')).toContainText('المبتكرين مقفول من فوق');
  await expect(S.locator('#ars-ch-wa2')).toBeDisabled();
  await expect(S.locator('[data-ars-live-chans="team"]')).toContainText('مفيش خطوط للنوع ده لسه');
  // the line's own switch: a draft the page's «حفظ» writes
  await S.locator('#ars-ch-wa1').click();
  await expect(S.locator('#ars-ch-wa1')).not.toBeChecked(); await expect(S.locator('[data-ars-dirty]')).toBeVisible();
  await S.locator('[data-ars-save]').click(); await expect(S.locator('[data-ars-dirty]')).toBeHidden();
  const chans = () => mock.settings.find((x) => x.section === 'ar').data.chans;
  expect([chans().wa1.on, chans().wa2.on]).toEqual([false, true]);
  // «الأرقام والقنوات» keeps the number, its link and its daily cap — who answers is chosen above
  await S.locator('[data-ars-tab="channels"]').click();
  await expect(S.locator('.ar-chtable thead')).toContainText('الحد في اليوم');
  await expect(S.locator('.ar-chtable thead')).not.toContainText('يرد آليًا');
  await expect(S.locator('.ar-chtable')).toContainText('واتساب 3 · تنبيهات العملاء');
});

test('the switches: nobody remembered = the master turns the three on, and the page reads as on everywhere', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN, '#settings-autoreply');
  const S = page.locator('[data-set-wrap="autoreply"]'); await expect(S.locator('#ars-live')).not.toBeChecked();
  await S.locator('#ars-live').click();
  const dlg = page.getByRole('dialog'); await expect(dlg).toContainText('تشغيل الرد الآلي لـ«العملاء والمبتكرين والفريق»'); await expect(dlg).toContainText('(وأرقام الفريق في أي وقت)');
  await dlg.getByRole('button', { name: 'شغّل' }).click(); await expect(S.locator('#ars-live')).toBeChecked();
  const d = mock.settings.find((x) => x.section === 'ar').data; expect([d.live, d.liveFor]).toEqual([true, []]);
  for (const a of ['customers', 'makers', 'team']) await expect(S.locator('#ars-live-' + a)).toBeChecked();
  await expect(S).toContainText('شغّال — الردود بتتبعت على الخطوط المعلّمة تحت كل نوع');
  await page.evaluate(() => { location.hash = '#autoreply'; }); await ready(page);
  await expect(P(page)).toContainText('الرد الآلي شغّال'); await expect(P(page)).not.toContainText('متوقف');
  // every card of every tab reads as on now (nothing «مش مفعّل»)
  await expect(P(page).locator('[data-ar-shut]')).toHaveCount(0);
});

test('the switches are the admin\'s: another member\'s adapter refuses, and so does the server', async ({ page }) => {
  await boot(page); await signIn(page, OPS); await ready(page);
  expect(await page.evaluate(() => window.IBAutoReply.saveSettings({ live: true, liveFor: [] }).then((r) => r.reason))).toBe('forbidden');
  const direct = await page.evaluate(() => window.IBSupabase.client.from('settings').update({ data: { live: true } }).eq('section', 'ar').select('section').then((r) => (r.data || []).length));
  expect(direct).toBe(0); expect(mock.settings.find((x) => x.section === 'ar').data.live).toBe(false);
});

test('the inbox composer: «/» lists the quick replies and the templates with a key, and fills the box; the template picker', async ({ page }) => {
  await boot(page); await signIn(page, ADMIN, '#cs-inbox');
  await page.waitForFunction(() => window.IBCS && window.IBCS.state() === 'ready');
  const ta = page.locator('#cs-ta'); await expect(ta).toBeVisible();
  await ta.fill('/ش');
  const slash = page.locator('#cs-slash'); await expect(slash).toBeVisible();
  await slash.locator('[data-slash="/شحن"]').click();
  await expect(page.locator('#cs-ta')).toHaveValue(/الشحن جوه القاهرة/);
  await expect(page.locator('#cs-slash')).toBeHidden();
  await page.locator('[data-cmp-tool="قالب"]').click();
  await expect(page.locator('.modal [data-tpl-pick] .tcard')).toHaveCount(1);
  await page.locator('.modal [data-tpl-pick] .tcard').click();
  await expect(page.locator('#cs-ta')).toHaveValue(/أهلاً سلوى 👋 أوردرك 181668/);
});

test('a project before 0222: the page says it is not ready yet — no error, nothing written', async ({ page }) => {
  await boot(page, { arMissing: true }); await signIn(page, ADMIN);
  await expect(P(page)).toContainText('الرد الآلي لسه ماتجهّزش على السيستم');
  expect(await page.evaluate(() => window.IBAutoReply.missing())).toBe(true);
});

test('23 Dec — the customers (2026-12-23-autoreply-customers.md): «بيانات منتج من الموقع» in the page, and «جرّب المحادثة» reads the site\'s button and a message with no words as the engine does', async ({ page }) => {
  const SITE = { id: 'a2940000-0000-4000-8000-000000000001', aud: 'customers', kind: 'ask', name: 'بيانات منتج من الموقع', active: true, sort: 1000, spec: { ...seedOf('customers').find((r) => r.kind === 'ask').spec,
    el: 'products', d: 'details', modes: [], keys: ['تفاصيل المنتج', 'الاستفسار عن هذا المنتج'], keysEn: ['product details'], text: 'ده «{المنتج}»\nالسعر: {السعر}\nالمقاسات: {المقاسات}', textEn: 'This is «{المنتج}»', choices: [] } };
  await boot(page, { autoreply: { items: [...AR_SEED.items, SITE] } }); await signIn(page, ADMIN); await ready(page);
  const r = await page.evaluate(() => { const A = window.IBPages.all().autoreply.api; const it = A.rules().find((x) => x.name === 'بيانات منتج من الموقع');
    return { stray: A.strayVar(it, it.text), left: (A.fill(it.text, A.sampleVars('customers', it)).match(/\{[^{}]+\}/g) || []), own: it.keys.map((k) => A.match('customers', k).name) }; });
  expect(r).toEqual({ stray: null, left: [], own: ['بيانات منتج من الموقع', 'بيانات منتج من الموقع'] });
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers'));
  const sim = page.locator('.modal').last(); const say = async (t) => { const box = sim.locator('textarea, input[type="text"], input:not([type])').last(); await box.fill(t); await box.press('Enter'); };
  await say('مرحباً Ibtekr club، أود الاستفسار عن هذا المنتج: Butterfly Quran https://ibtekr.club/product/butterfly-quran/'); await expect(sim).toContainText('بيانات منتج من الموقع');
  await say('؟؟'); await expect(sim).toContainText('وصلتنا رسالتك');
});

test('23 Dec — stage 2: «معلومات إبتكر» in the page — no stray or unfilled variable, their words their own; «جرّب المحادثة» reads an upset customer, «تمام» and Franco as the engine does', async ({ page }) => {
  await boot(page, { autoreply: { items: [...customersAfter(AR_SEED.items), ...AR_SEED.items.filter((r) => r.aud !== 'customers')] } }); await signIn(page, ADMIN); await ready(page);
  const r = await page.evaluate((ids) => { const A = window.IBPages.all().autoreply.api; const L = A.rules().filter((x) => ids.includes(x.id));
    return { n: L.length, stray: L.map((x) => A.strayVar(x, x.text + ' ' + x.textEn)).filter(Boolean), left: L.flatMap((x) => A.fill(x.text, A.sampleVars('customers', x)).match(/\{[^{}]+\}/g) || []),
      other: L.flatMap((x) => x.keys.map((k) => { const m = A.match('customers', k); return m && m.id === x.id ? null : x.name + ': ' + k + ' → ' + (m ? m.name : '-'); })).filter(Boolean) }; }, [...INFO.map((x) => x.id), 'a2230000-0000-4000-8000-000000000080']);
  expect(r).toEqual({ n: 9, stray: [], left: [], other: [] });
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers'));
  const sim = page.locator('.modal').last(); const say = async (t) => { const box = sim.locator('textarea, input[type="text"], input:not([type])').last(); await box.fill(t); await box.press('Enter'); };
  await say('fe ta2seet?'); await expect(sim).toContainText('6 شهور من غير فوائد');
  await say('تمام'); await expect(sim).toContainText('السيستم مابيردّش');
  await say('الجودة وحشة مقابل السعر'); await expect(sim).toContainText('آسفين جدًا على اللي حصل');
});

test('23 Dec — stage 2.1: the customers\' own words in the page — the four new replies fill, and «جرّب المحادثة» sends every shape of the bank to the reply the engine sends it to', async ({ page }) => {
  test.setTimeout(90_000); // some 550 conversations on the page
  await boot(page, { autoreply: { items: [...customersAfter(AR_SEED.items, { team: true }), ...AR_SEED.items.filter((r) => r.aud !== 'customers')] } }); await signIn(page, ADMIN); await ready(page);
  const r = await page.evaluate((ids) => { const A = window.IBPages.all().autoreply.api; const L = A.rules().filter((x) => ids.includes(x.id));
    return { n: L.length, stray: L.map((x) => A.strayVar(x, x.text + ' ' + x.textEn)).filter(Boolean), left: L.flatMap((x) => A.fill(x.text, A.sampleVars('customers', x)).match(/\{[^{}]+\}/g) || []) }; }, INFO2.map((x) => x.id));
  expect(r).toEqual({ n: 4, stray: [], left: [] });
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers'));
  // the page's own steps, read from «السيستم عمل إيه» — each sentence in a conversation of its own
  const bad = await page.evaluate((bank) => {
    const box = [...document.querySelectorAll('.modal')].pop(); const out = [];
    const read = (L) => { const t = L.join('\n'); const has = (x) => t.includes(x);
      if (has('رسالة آلية من شركة تانية')) return 'hold:bot'; if (has('رد من غير سؤال') || has('إيموجي أو ستيكر')) return 'hold:no_words'; if (has('عميل متضايق')) return '!';
      if (has('طلب يكلّم حد من الفريق')) return 'handoff:asked'; if (has('عنوان أو رقم لوحده')) return 'handoff:info'; if (has('أقرب حاجة لكلامه')) return 'menu:meaning'; if (has('ولا حاجة قريبة من كلامه')) return 'handoff:not_understood';
      if (has('مش متأكد يقصد إيه')) return '?' + /مش متأكد إنه يقصد «([^»]+)»/.exec(t)[1];
      const m = /· «([^»]+)» ·/.exec(t); return m ? m[1] : t || '-'; };
    for (const [n, L] of Object.entries(bank)) for (const text of L) {
      [...box.querySelectorAll('button')].find((b) => b.textContent.includes('من الأول')).click();
      const i = box.querySelector('#ar-sim-text'); i.value = text; i.form.requestSubmit();
      const got = read([...box.querySelectorAll('[data-ar-log] li')].map((x) => x.textContent)); if (got !== n) out.push(text + ' → ' + got + ' (not «' + n + '»)');
    }
    return out;
  }, { ...BANK, ...Object.fromEntries(Object.entries(UNSURE).map(([n, L]) => ['?' + n, L])) }); // (… and the ones one word isn't enough for: said so, never answered — decision 31)
  expect(bad).toEqual([]);
});

test('23 Dec — stage 2.1: «جرّب المحادثة» — «عندي سؤال» with its choices and the conversation still open, «قصدك», the polite line once, another business\'s broadcast, «كلموني»', async ({ page }) => {
  await boot(page, { autoreply: { items: [...customersAfter(AR_SEED.items, { team: true }), ...AR_SEED.items.filter((r) => r.aud !== 'customers')] } }); await signIn(page, ADMIN); await ready(page);
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers'));
  const sim = page.locator('.ar-sim-modal'); const msgs = sim.locator('[data-ar-sim-msgs]'); const log = sim.locator('[data-ar-log]'); const say = async (t) => { await sim.locator('#ar-sim-text').fill(t); await sim.locator('#ar-sim-text').press('Enter'); };
  await say('عندي سؤال'); await expect(msgs).toContainText('اكتب سؤالك وهجاوبك على طول'); await msgs.getByRole('button', { name: /اختار من القايمة \(5\)/ }).click(); // more than three = WhatsApp's list
  const list = page.locator('.modal').last(); await list.getByText('الاسترجاع والاستبدال', { exact: true }).click(); await list.getByRole('button', { name: 'اختار', exact: true }).click(); await expect(msgs).toContainText('14 يوم');
  await say('والتقسيط؟'); await expect(msgs).toContainText('6 شهور من غير فوائد'); // the choice opened its answer, and the conversation stayed open
  await say('عملاءنا الكرام، يسرنا إعلان خصومات نهاية العام على كل الفروع'); await expect(log).toContainText('رسالة آلية من شركة تانية');
  await sim.getByRole('button', { name: 'من الأول' }).click();
  await say('اوردر الكنبة'); await expect(msgs).toContainText('قصدك: 🙏'); await msgs.getByRole('button', { name: 'لأ، حاجة تانية' }).click(); await expect(msgs).toContainText('وصلتنا رسالتك 🙏 الفريق هيراجعها ويرد عليك هنا');
  await say('بشريطة ستان يعني وكده'); await expect(log).toContainText('السطر المهذب اتقال من شوية فمابيتكررش'); await expect(msgs.getByText('وصلتنا رسالتك')).toHaveCount(1);
  await say('كلموني'); await expect(log).toContainText('طلب يكلّم حد من الفريق');
});

// ---------------------------------------------------------------- 24 Dec — stage 3 (2026-12-23-autoreply-customers.md decisions 21–31, 0301): Claude reads what the
// system didn't understand of a customer's words and teaches it — on the page: what he added, what waits, what nobody has a reply for, the day's
// money, and «شوف رد Claude» in «جرّب المحادثة». Every sentence here was written for the tests.
const NOW3 = Date.now(); const ago = (min) => new Date(NOW3 - min * 6e4).toISOString();
function stage3(x = {}) {
  const items = customersAfter(AR_SEED.items, { team: true }); const by = (name) => items.find((r) => r.name === name); const pay = by('طرق الدفع'); const back = by('الاسترجاع والاستبدال');
  const CL = { id: 'c1a0de00-0000-4000-8000-000000000001', aud: 'customers', kind: 'reply', name: 'التوصيل للساحل', active: true, sort: 2000, created_at: ago(20), updated_at: ago(20),
    spec: { ...pay.spec, d: null, modes: [], keys: ['بتوصلوا الساحل', 'شحن الساحل'], keysEn: ['deliver north coast'], text: 'أيوه 🙏 بنشحن لكل محافظات مصر، والساحل منهم.', textEn: 'Yes, we ship to every governorate, the North Coast too.', choices: [], by: 'claude', from: [pay.id, back.id] } };
  const phrases = [['بتاخدوا فيزا عادي', pay.id, true], ['ينفع ادفع نص ونص', pay.id, true], ['لو مقاسه طلع غلط اعمل ايه', back.id, true], ['الدفع ازاي عندكم', pay.id, false]]
    .map(([phrase, meaning, by_ai], i) => ({ id: 101 + i, aud: 'customers', phrase, meaning, status: 'learned', by_ai, decided_at: by_ai ? null : ago(9000), created_at: ago(10 + i) }));
  const row = (n, message, suggestion, more = {}) => ({ id: 'aaaa0000-0000-4000-8000-00000000000' + n, aud: 'customers', message, how: 'human', reply: null, suggestion, created_at: ago(60 * n), ...more });
  const learned = [
    row(1, 'بتغلفوا هدايا؟', { t: 'new', kind: 'reply', el: '', name: 'تغليف الهدايا', words: ['بتغلفوا هدايا'], wordsEn: ['gift wrap'], text: 'أيوه 🙏 بنغلّف هدايا مجانًا لو طلبت وقت الأوردر.', textEn: 'Yes, gift wrapping is free when you ask for it with your order.' }, { reply: 'أيوه بنغلف هدايا مجانًا لو طلبت وقت الأوردر' }),
    row(2, 'ممكن فيزا على مرتين', { t: 'kw', rule: 'اسم اتغيّر', item: pay.id, words: ['فيزا على مرتين'], wordsEn: [] }),
    row(3, 'مساء الخير الكرسي يستحمل المطر؟', { about: 'تحمّل الكرسي برّه البيت' }, { conversation_id: 'c0000000-0000-4000-8000-0000000000c1' }),
    row(4, 'عندكم سجل تجاري؟', {})];
  return { ids: { pay: pay.id, back: back.id, claude: CL.id }, opts: { autoreply: { items: [...items, CL, ...AR_SEED.items.filter((r) => r.aud !== 'customers')], phrases, learned, spent: 0.38, ...x } } };
}
const item3 = (id) => mock.ar.items.find((r) => r.id === id); const ph3 = (id) => mock.aiPhrases.find((r) => r.id === id);
const card3 = (page, id) => P(page).locator('[data-ar-rule="' + id + '"]');

test('24 Dec — stage 3: a reply Claude added carries his sign until somebody says «تمام», and a reply shows the phrases it learned — one is moved, one taken off', async ({ page }) => {
  const { ids, opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN); await ready(page);
  await expect(card3(page, ids.claude).locator('[data-ar-by="claude"]')).toHaveText('ضافه Claude');
  await expect(card3(page, ids.claude).locator('[data-ar-by="claude"]')).toHaveAttribute('title', 'Claude كتبه من كلامنا في: طرق الدفع · الاسترجاع والاستبدال');
  await expect(card3(page, ids.pay).locator('[data-ar-by]')).toHaveCount(0);
  // the learned phrases behind one chip — the word on the wrong reply goes to the right one (its own word there), another is taken off for good
  const chip = card3(page, ids.pay).locator('[data-ar-learnt]'); await expect(chip).toHaveText('اتعلّم 3'); await chip.click();
  const list = page.locator('.modal').last(); await expect(list.locator('[data-ar-ph]')).toHaveCount(3);
  await list.locator('[data-ar-ph="102"]').getByRole('button', { name: 'انقل «ينفع ادفع نص ونص» لرد تاني' }).click();
  const f = page.locator('.modal').last(); await f.locator('button.select#rid').click(); await page.getByRole('option', { name: /› التقسيط$/ }).click(); await f.getByRole('button', { name: 'انقلها', exact: true }).click();
  await expect(page.locator('.toast', { hasText: '«ينفع ادفع نص ونص» بقت كلمة من كلمات «التقسيط»' })).toBeVisible();
  const inst = mock.ar.items.find((r) => r.name === 'التقسيط'); expect(inst.spec.keys).toContain('ينفع ادفع نص ونص'); expect(ph3(102).status).toBe('dismissed');
  await expect(list.locator('[data-ar-ph]')).toHaveCount(2);
  await list.locator('[data-ar-ph="101"]').getByRole('button', { name: 'شيل «بتاخدوا فيزا عادي»' }).click(); await expect(list.locator('[data-ar-ph]')).toHaveCount(1); expect(ph3(101).status).toBe('dismissed');
  await list.getByRole('button', { name: 'إغلاق', exact: true }).last().click(); await expect(card3(page, ids.pay).locator('[data-ar-learnt]')).toHaveText('اتعلّم 1');
  // «تمام على الرد ده» from its ⋮: the sign goes, the reply stays
  await card3(page, ids.claude).getByRole('button', { name: 'إجراءات' }).click(); await page.getByRole('menuitem', { name: 'تمام على الرد ده' }).click();
  await expect(card3(page, ids.claude).locator('[data-ar-by]')).toHaveCount(0); await expect.poll(() => item3(ids.claude).spec.ok).toBe(true); expect([item3(ids.claude).spec.by, item3(ids.claude).spec.from]).toEqual(['claude', [ids.pay, ids.back]]);
  for (const a of mock.activity.filter((r) => /^cs\.ar\./.test(r.action || ''))) expect(JSON.stringify(a)).not.toMatch(/فيزا|نص ونص|الساحل/); // ids and counts only
});

test('24 Dec — stage 3: «السيستم اتعلّم» — «Claude ضاف» (تمام · عدّل · شيل), «مستني «ضيف»» with its English, and the questions with no reply', async ({ page }) => {
  const { ids, opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN); await ready(page);
  await expect(P(page).locator('.ar-notes')).toContainText('Claude ضاف رد و3 كلمات وشغّالين من دلوقتي · اقتراحين مستنيين «ضيف» · سؤالين لسه من غير رد.');
  const open = () => P(page).locator('[data-ar-unm="customers"]').click(); await open();
  const d = page.locator('.drawer'); const tab = (n) => d.getByRole('tab').nth(n); await expect(d.getByRole('tab')).toHaveText([/Claude ضاف\s*4/, /مستني «ضيف»\s*2/, /لسه من غير رد\s*2/]); await expect(tab(0)).toHaveAttribute('aria-selected', 'true');
  // his phrases, by the reply each means: one press for all of them
  await expect(d.locator('[data-ar-cl="' + ids.claude + '"]')).toContainText('كتبه من كلامنا في: «طرق الدفع» · «الاسترجاع والاستبدال»');
  await expect(d.locator('[data-ar-cl-words="' + ids.pay + '"] [data-ar-ph]')).toHaveCount(2); await d.locator('[data-ar-cl-words-ok="' + ids.pay + '"]').click();
  await expect(d.locator('[data-ar-cl-words="' + ids.pay + '"]')).toHaveCount(0); expect([ph3(101).status, !!ph3(101).decided_at, !!ph3(102).decided_at, ph3(103).decided_at]).toEqual(['learned', true, true, null]); await expect(tab(0)).toHaveText(/Claude ضاف\s*2/);
  // «شيل» on a reply of his: asked first; the row goes, and so do the phrases that meant it
  mock.aiPhrases.push({ id: 200, aud: 'customers', phrase: 'الساحل بتروحوه', meaning: ids.claude, status: 'learned', by_ai: true, decided_at: null, created_at: ago(1) });
  await d.locator('[data-ar-cl-no="' + ids.claude + '"]').click(); const ask = page.locator('.modal').last(); await expect(ask).toContainText('كلماته مش هتتضاف لوحدها تاني'); await ask.getByRole('button', { name: 'شيل', exact: true }).click();
  await expect(d.locator('[data-ar-cl="' + ids.claude + '"]')).toHaveCount(0); expect(item3(ids.claude)).toBeUndefined(); expect(ph3(200).status).toBe('dismissed');
  // what waits for «ضيف»: a new reply with its English words and text; words for a reply we have — found by its id, whatever it was called
  await tab(1).click(); await expect(d.locator('[data-ar-learn="kw"]')).toContainText('تتضاف لـ «طرق الدفع» (رد ذكي): فيزا على مرتين');
  await d.locator('[data-ar-learn-ok="aaaa0000-0000-4000-8000-000000000001"]').click(); await expect.poll(() => mock.ar.items.some((r) => r.name === 'تغليف الهدايا')).toBe(true);
  const wrap = mock.ar.items.find((r) => r.name === 'تغليف الهدايا'); expect([wrap.spec.keys, wrap.spec.keysEn, wrap.spec.textEn, wrap.spec.by]).toEqual([['بتغلفوا هدايا'], ['gift wrap'], 'Yes, gift wrapping is free when you ask for it with your order.', undefined]);
  await d.locator('[data-ar-learn-ok="aaaa0000-0000-4000-8000-000000000002"]').click(); await expect.poll(() => item3(ids.pay).spec.keys.includes('فيزا على مرتين')).toBe(true);
  await expect.poll(() => mock.ar.learned.slice(0, 2).map((x) => x.status)).toEqual(['added', 'added']); await expect(d).toContainText('مفيش اقتراحات مستنياك');
  // the questions nobody has a reply for: what he asks about, his conversation, a word for a reply we have, and the form with all we know
  await tab(2).click(); const q = d.locator('[data-ar-ask="aaaa0000-0000-4000-8000-000000000003"]'); await expect(q.locator('[data-ar-about]')).toHaveText('بيسأل عن: تحمّل الكرسي برّه البيت');
  await page.evaluate(() => { window.__conv = []; window.IBChatOpen.conv = (id) => { window.__conv.push(id); return Promise.resolve(true); }; }); await q.locator('[data-ar-ask-chat]').click(); expect(await page.evaluate(() => window.__conv)).toEqual(['c0000000-0000-4000-8000-0000000000c1']);
  const w = d.locator('[data-ar-ask="aaaa0000-0000-4000-8000-000000000004"]'); await expect(w.locator('[data-ar-ask-chat]')).toHaveCount(0); await w.locator('[data-ar-ask-word]').click();
  const kw = page.locator('.modal').last(); await expect(kw.locator('#kw')).toHaveValue('عندكم سجل تجاري'); await kw.getByRole('button', { name: 'ضيف الكلمة' }).click(); await expect(kw.locator('.err-msg')).toBeVisible(); // no reply is guessed for him
  await kw.locator('button.select#rid').click(); await page.getByRole('option', { name: /› المعرض والفرع$/ }).click(); await kw.getByRole('button', { name: 'ضيف الكلمة' }).click();
  await expect.poll(() => mock.ar.items.find((r) => r.name === 'المعرض والفرع').spec.keys.includes('عندكم سجل تجاري')).toBe(true); await expect.poll(() => mock.ar.learned[3].status).toBe('added');
  await q.locator('[data-ar-ask-write]').click(); await expect(d).toHaveCount(0); const m = page.locator('.modal.ar-form'); await expect(m.locator('#ar-f-name')).toHaveValue('تحمّل الكرسي برّه البيت');
  await m.locator('[data-ar-next]').click(); await expect(m).toContainText('الكرسي يستحمل المطر'); await page.keyboard.press('Escape'); expect(mock.ar.learned[2].status).toBe('pending'); // closed without a save: it still waits
});

test('24 Dec — stage 3: an edit keeps what the page doesn\'t show — the choices\' English names, whose reply it is — and an edited reply of Claude\'s is one of ours', async ({ page }) => {
  const { ids, opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN); await ready(page);
  const was = item3(ids.back).spec.choices; expect(was.map((c) => c.labelEn)).toEqual(['I want to return', 'I want to exchange']);
  const edit = (id) => page.evaluate((x) => { const A = window.IBPages.all().autoreply.api; A.openForm(A.rules().find((r) => r.id === x)); }, id); const m = page.locator('.modal.ar-form');
  await edit(ids.back); await m.locator('#ar-f-name').fill('الاسترجاع والتبديل'); await m.locator('[data-ar-save]').click(); await expect(m).toHaveCount(0);
  expect([item3(ids.back).name, item3(ids.back).spec.choices]).toEqual(['الاسترجاع والتبديل', was]); expect(item3(ids.back).spec.by).toBeUndefined();
  await edit(ids.claude); await m.locator('#ar-f-name').fill('الشحن للساحل'); await m.locator('[data-ar-save]').click(); await expect(m).toHaveCount(0);
  expect([item3(ids.claude).name, item3(ids.claude).spec.by, item3(ids.claude).spec.ok]).toEqual(['الشحن للساحل', 'claude', true]); await expect(card3(page, ids.claude).locator('[data-ar-by]')).toHaveCount(0);
});

test('24 Dec — stage 3: «الإعدادات › اللي مالوش رد» — Claude\'s switch, the day\'s money, «يضيف اللي اتعلّمه لوحده», what today cost, and a warning with no key', async ({ page }) => {
  const { opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN, '#settings-autoreply-unknown'); const S = page.locator('[data-set-wrap="autoreply"]');
  const unk = () => mock.settings.find((x) => x.section === 'ar').data.unk; const save = async () => { await S.locator('[data-ars-save]').click(); await expect(S.locator('[data-ars-dirty]')).toBeHidden(); };
  await expect(S.locator('#ars-ext')).toBeChecked(); await expect(S.locator('#ars-ext-learn')).toBeChecked(); await expect(S.locator('button.select#ars-ext-day')).toHaveText(/دولار — حوالي 20 رسالة/);
  await expect(S.locator('[data-ars-spent]')).toHaveText('صرف النهارده: 0.38 من 1 دولار.');
  await S.locator('button.select#ars-ext-day').click(); await page.getByRole('option', { name: /^2 دولار/ }).click(); await S.locator('#ars-ext-learn').click(); await expect(S.locator('[data-ars-unk-steps]')).toContainText('اللي Claude عرفه بيستنى «ضيف»');
  const before = unk(); await save(); expect([unk().day, unk().learn, unk().ext]).toEqual([2, false, true]); expect([unk().brain, unk().wait]).toEqual([before.brain, before.wait]); // the old two stay in the row
  await S.locator('#ars-ext').click(); await expect(S.locator('#ars-ext-day')).toHaveCount(0); await expect(S.locator('[data-ars-brain-step="off"]')).toHaveText('مقفول — رسالة العميل بتمشي للخطوة اللي بعدها.'); await save(); expect(unk().ext).toBe(false);
  await page.evaluate(() => { window.IBSettings.brainsReady = () => true; window.IBSettings.textBrains = () => []; }); await S.locator('#ars-ext').click(); await expect(S).toContainText('مفتاح Claude مش مربوط دلوقتي');
});

test('24 Dec — stage 3: «جرّب المحادثة» — «شوف رد Claude» is a press, shows what he would do, and writes nothing', async ({ page }) => {
  const { ids, opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN); await ready(page);
  const answers = { 'زرافة بتلعب كورة مع القطة اول': { act: 'match', item: ids.pay, words: ['زرافه بتلعب كوره'], cost_usd: 0.031 }, 'زرافة بتلعب كورة مع القطة تاني': { act: 'answer', name: 'الشركة', text: 'إحنا دلوقتي أونلاين وبنشحن لكل مصر.', textEn: '', from: ['المعرض والفرع'], words: ['انتوا شركه'], cost_usd: 0.043 },
    'زرافة بتلعب كورة مع القطة تالت': { act: 'choose', items: [{ id: ids.pay, name: 'طرق الدفع' }, { id: ids.back, name: 'x' }], cost_usd: 0.04 }, 'زرافة بتلعب كورة مع القطة رابع': { act: 'upset', cost_usd: 0.03 }, 'زرافة بتلعب كورة مع القطة خامس': { act: 'none', cost_usd: 0.03 }, 'زرافة بتلعب كورة مع القطة سادس': { act: 'team', about: 'التركيب في البيت', cost_usd: 0.03 }, 'زرافة بتلعب': { act: 'none', cost_usd: 0.03 } };
  mock.ar.tryAnswer = (t) => (answers[t] ? { result: 'ok', ...answers[t] } : { result: 'failed', why: 'cap' });
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers')); const sim = page.locator('.ar-sim-modal'); const msgs = sim.locator('[data-ar-sim-msgs]'); const log = sim.locator('[data-ar-log]');
  const say = async (t) => { await sim.getByRole('button', { name: 'من الأول' }).click(); await sim.locator('#ar-sim-text').fill(t); await sim.locator('#ar-sim-text').press('Enter'); await expect(msgs).toContainText('في المحادثة الحقيقية Claude بيقرا الرسالة دي الأول'); };
  const see = async (t) => { await say(t); await msgs.getByRole('button', { name: 'شوف رد Claude' }).click(); };
  await say('زرافة بتلعب كورة مع القطة اول'); expect(mock.ar.tries || []).toEqual([]); // nothing is asked before the press
  await see('زرافة بتلعب كورة مع القطة اول'); await expect(msgs).toContainText('النداء ده كلّف 3 سنت'); await expect(msgs).toContainText('تقدر تدفع من الموقع'); await expect(log).toContainText('Claude فهم إنها «طرق الدفع»'); await expect(log).toContainText('كلامه («زرافه بتلعب كوره») بيتضاف لوحده');
  await see('زرافة بتلعب كورة مع القطة تاني'); await expect(msgs).toContainText('إحنا دلوقتي أونلاين وبنشحن لكل مصر.'); await expect(log).toContainText('Claude كتب الرد من كلامنا في: «المعرض والفرع»');
  await see('زرافة بتلعب كورة مع القطة تالت'); await expect(msgs.getByRole('button', { name: 'الاسترجاع والاستبدال' })).toBeVisible(); await msgs.getByRole('button', { name: 'الاسترجاع والاستبدال' }).click(); await expect(msgs).toContainText('14 يوم');
  await see('زرافة بتلعب كورة مع القطة رابع'); await expect(log).toContainText('العميل متضايق'); await expect(msgs).toContainText('آسفين جدًا على اللي حصل');
  await see('زرافة بتلعب كورة مع القطة خامس'); await expect(log).toContainText('مفيش سؤال ← السيستم مابيردّش');
  await see('زرافة بتلعب كورة مع القطة سادس'); await expect(log).toContainText('بيسأل عن «التركيب في البيت»، وهتظهر في «لسه من غير رد»');
  await see('زرافة بتلعب كورة مع القطة سابع'); await expect(msgs).toContainText('Claude مارجّعش رد: حد النهارده خلص'); await expect(msgs.getByRole('button', { name: 'شوف رد Claude' })).toHaveCount(0);
  // a first message of two words that name something: the welcome — and he would have read it first
  await see('زرافة بتلعب'); await expect(msgs).toContainText('في أكبر نادي هاندميد'); await expect(log).toContainText('Claude شاف إن مفيش سؤال ← رد الترحيب زي ما هو');
  // one word of a reply among many it doesn't know: it says so and doesn't answer — his to read first; a complaint still asks for its details (decision 31)
  await say('ينفع تبعتولي عينه من القماش الاول'); await expect(log).toContainText('لقى كلمة «قماش» وسط كلام تاني كتير ← مش متأكد إنه يقصد «خامة المنتج»، فمابيردّش بيه'); await expect(msgs).toContainText('وصلتنا رسالتك 🙏');
  await say('استلمت الاوردر بس ناقص حاجه'); await expect(log).toContainText('لقى كلمة «ناقص» وسط كلام تاني'); await expect(msgs).toContainText('ابعتلي رقم الأوردر وصورة للمنتج');
  expect(mock.ar.tries.length).toBe(8); expect(mock.ar.writes).toEqual([]); expect(mock.aiPhrases.length).toBe(4); // a try leaves nothing behind
  // the phrases the customers taught it are read here as the engine reads them — after the team's own words, without Claude
  await sim.getByRole('button', { name: 'من الأول' }).click(); await sim.locator('#ar-sim-text').fill('هو ينفع ادفع نص ونص؟'); await sim.locator('#ar-sim-text').press('Enter'); await expect(log).toContainText('طرق الدفع'); await expect(msgs.getByRole('button', { name: 'شوف رد Claude' })).toHaveCount(0);
  // … and the choices under a reply can be read: cream on the green bubble, not green on green
  const b = msgs.locator('.ar-wa-b').first(); expect(await b.evaluate((n) => getComputedStyle(n).color === getComputedStyle(n.closest('.bub')).backgroundColor)).toBe(false);
});

test('24 Dec — stage 3: who sees customer service without «إدارة خدمة العملاء» reads what it learned and changes nothing; the reports count what Claude did', async ({ page }) => {
  const runs = [['match', 'reply'], ['match', 'reply'], ['answer', 'reply'], ['choose', 'menu'], ['team', 'handoff'], ['cap', 'handoff'], [null, 'reply']].map(([brain, what], i) => ({ at: ago(1 + i), aud: 'customers', channel: 'wa1', conversation_id: 'c0000000-0000-4000-8000-00000000000' + i, what, result: 'sent', meta: brain ? { brain } : {} }));
  const { ids, opts } = stage3({ runs }); await boot(page, opts); await signIn(page, OPS); await ready(page);
  await expect(card3(page, ids.pay).locator('[data-ar-learnt]')).toHaveText('اتعلّم 3'); await P(page).locator('[data-ar-unm="customers"]').click(); const d = page.locator('.drawer');
  await expect(d.locator('[data-ar-cl]')).toHaveCount(1); await expect(d.locator('.ar-unm-acts, .ar-ph-a')).toHaveCount(0); await d.locator('[data-ar-learn-x]').click();
  expect(await page.evaluate(async () => [(await window.IBAutoReply.decidePhrase(101, false)).reason, (await window.IBAutoReply.brainTry('سؤال')).reason])).toEqual(['forbidden', 'forbidden']);
  await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers')); const sim = page.locator('.ar-sim-modal'); await sim.locator('#ar-sim-text').fill('زرافة بتلعب كورة مع القطة اول'); await sim.locator('#ar-sim-text').press('Enter'); await expect(sim.locator('[data-ar-sim-msgs]')).toContainText('وصلتنا رسالتك');
  await expect(sim.getByRole('button', { name: 'شوف رد Claude' })).toHaveCount(0); await page.keyboard.press('Escape');
  await expect(P(page).locator('.ar-kpis')).toContainText('وClaude رد على 4'); await page.evaluate(() => { location.hash = '#autoreply-reports'; });
  const c = P(page).locator('.card', { hasText: 'رسايل قراها Claude' }).last(); await expect(c.locator('.bar-row')).toHaveText([/عرف إنها من ردودنا\s*2/, /كتب رد من كلامنا\s*1/, /سأل «قصدك: …؟»\s*1/, /سابها للفريق\s*1/]); // «cap» wasn't read by him
  expect(mock.ar.writes).toEqual([]);
});

// the layout rules (docs/superpowers/plans/2026-12-23-ui-rhythm.md) on what opens over the page — ui-rhythm.spec.mjs measures the pages and their tabs only
for (const [w, height] of [[1440, 1000], [820, 1180], [390, 844]]) {
  test.describe('24 Dec — stage 3 at ' + w, () => {
    test.use({ viewport: { width: w, height }, hasTouch: w < 1024, isMobile: w < 1024 });
    test('the layout rules hold in «السيستم اتعلّم»\'s three tabs, in a reply\'s learned phrases and in «جرّب المحادثة»', async ({ page }) => {
      const { ids, opts } = stage3(); await boot(page, opts); await signIn(page, ADMIN); await ready(page);
      const at = async (root) => (await auditScreen(page, { root, skip: '[role=menu], [role=listbox]' })).map((f) => f.rule + ' · ' + f.where + ' — ' + f.what); const res = [];
      await card3(page, ids.pay).locator('[data-ar-learnt]').click(); res.push(...await at('.modal')); await page.locator('.modal').last().getByRole('button', { name: 'إغلاق', exact: true }).last().click();
      await P(page).locator('[data-ar-unm="customers"]').click(); const tabs = page.locator('.drawer').getByRole('tab');
      for (const i of [0, 1, 2]) {
        await tabs.nth(i).click(); await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true'); res.push(...await at('.drawer'));
        expect(await tabs.nth(i).evaluate((n) => { const a = n.getBoundingClientRect(); const b = n.parentElement.getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1; })).toBe(true); // the chosen tab whole
      }
      await page.locator('[data-ar-learn-x]').click(); await page.evaluate(() => window.IBPages.all().autoreply.api.openSim('customers')); await page.locator('#ar-sim-text').fill('زرافة بتلعب كورة مع القطة'); await page.locator('#ar-sim-text').press('Enter');
      await expect(page.getByRole('button', { name: 'شوف رد Claude' })).toBeVisible(); res.push(...await at('.ar-sim-modal')); expect(res).toEqual([]);
    });
  });
}
