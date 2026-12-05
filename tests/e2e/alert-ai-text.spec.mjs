import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Safwat 3 Dec («حطلي امكانية كتابة نص التنبيه بالذكاء الاصطناعي» — docs/superpowers/plans/2026-12-03-alert-ai-text.md): «اكتب بالذكاء
// الاصطناعي» under «نص التنبيه» (and under «رسالة المبتكر» when «المبتكرين» is in «المستلم»): the instructions popup first (IBAIAsk), then
// ai-content «alert» fills the box from the rule — an empty box written from scratch, a draft rewritten — in the rule's own variables only
// (another {…} dropped by the server); nothing is saved until «حفظ»; a failure says why and leaves the box. Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const M1 = '00000000-0000-4000-8000-0000000007e1'; const S1 = '00000000-0000-4000-8000-0000000007e2';
const BASE = { section_id: S1, at: '09:00', repeat: '24h', show: 'until_state', hours: 0, channels: ['bell'], mode: 'single', conds: [] };
const TREE = {
  sections: [{ id: M1, parent_id: null, name: 'الأوردرات', sort: 0 }, { id: S1, parent_id: M1, name: 'متابعة', sort: 0 }],
  rules: [{ ...BASE, id: 'or1', name: 'أوردر غير مؤكد', element: 'orders', type: 'confirm', state: 'غير مؤكد', roles: ['cs'] },
    { ...BASE, id: 'mk1', name: 'مبتكر متأخر', element: 'makers', type: 'making', state: 'late', roles: ['cs'], sort: 1 }],
};
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { notifTree: JSON.parse(JSON.stringify(TREE)) });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });
async function signIn(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  await page.evaluate(() => { location.hash = 'settings-notifications'; });
  await page.waitForFunction(() => window.IBSettings && window.IBSettings.data && window.IBSettings.data.loaded);
  await expect(page.locator('[data-nr-tree]')).toBeVisible();
}
async function edit(page, id) {
  await page.locator('[data-nr-tree] [data-nr-rule="' + id + '"]').locator('.row-menu, [aria-haspopup=menu]').last().click();
  await page.getByRole('menuitem', { name: 'تعديل', exact: true }).click();
  const form = page.locator('.modal[role=dialog]', { hasText: 'تعديل التنبيه' });
  await expect(form).toBeVisible();
  return form;
}
const calls = () => mock.aiCalls.filter((c) => c.action === 'alert');

test('«نص التنبيه»: the instructions first, the box written from the rule in its own variables (another one dropped), the card follows, nothing saved until «حفظ»; then a rewrite of the draft', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'or1');
  const btn = form.locator('[data-nr-ai="team"]');
  await expect(btn).toHaveText('اكتب بالذكاء الاصطناعي');
  await expect(form.locator('[data-nr-ai="maker"]')).toHaveCount(0); // no maker's message on an order alert
  mock.aiAnswer = (kind) => (kind === 'alert' ? { text: '{العميل} · {الرقم}\n{السر} مستني التأكيد · {المتابعة}' } : null);
  // «إغلاق» on the instructions: nothing asked of the AI
  await btn.click();
  await expect(page.locator('[data-ai-ask]')).toBeVisible();
  await page.locator('[data-ai-ask] [data-ai-close]').click();
  expect(calls()).toEqual([]);
  // «ابدأ التوليد» with an instruction → the box
  await btn.click();
  await page.locator('[data-ai-ask] #ai-ask-notes').fill('خليه قصير');
  await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(form.locator('#nr-tpl')).toHaveValue('{العميل} · {الرقم}\nمستني التأكيد · {المتابعة}');
  await expect(page.locator('.toast.show')).toContainText('راجعه ودوس «حفظ»');
  expect(calls()).toEqual([expect.objectContaining({ target: 'team', element: 'orders', type: 'confirm', state: 'غير مؤكد', draft: '', notes: 'خليه قصير' })]);
  expect(mock.notif.rules.find((x) => x.id === 'or1').template || '').toBe(''); // not saved by itself
  await expect(form.locator('[data-nr-card-prev]')).toContainText('مستني التأكيد');
  // a draft now: the button rewrites it
  await expect(btn).toHaveText('أعد الكتابة بالذكاء الاصطناعي');
  mock.aiAnswer = (kind) => (kind === 'alert' ? { text: '{العميل} · مستني التأكيد' } : null);
  await btn.click(); await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(form.locator('#nr-tpl')).toHaveValue('{العميل} · مستني التأكيد');
  expect(calls()[1]).toMatchObject({ draft: '{العميل} · {الرقم}\nمستني التأكيد · {المتابعة}', notes: '' });
  // «حفظ» keeps it on the rule
  await form.locator('[data-nr-save]').click(); await expect(form).toHaveCount(0);
  expect(mock.notif.rules.find((x) => x.id === 'or1').template).toBe('{العميل} · مستني التأكيد');
});

test('«رسالة المبتكر»: his own variables only (no customer, no phone); a failure says why and leaves the box as it was', async ({ page }) => {
  await signIn(page);
  const form = await edit(page, 'mk1');
  await form.locator('[data-nr-makers] [role=checkbox]').click();
  const btn = form.locator('[data-nr-ai="maker"]');
  await expect(btn).toHaveText('اكتب بالذكاء الاصطناعي');
  mock.aiAnswer = (kind, req) => (kind === 'alert' && req.target === 'maker' ? { text: 'أهلاً {المبتكر} · {العميل} {التليفون}\n{الأوردرات_الفرعية} أوردر فرعي متأخر' } : null);
  await btn.click(); await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(form.locator('#nr-mtpl')).toHaveValue('أهلاً {المبتكر}\n{الأوردرات_الفرعية} أوردر فرعي متأخر');
  expect(calls()).toEqual([expect.objectContaining({ target: 'maker', element: 'makers', type: 'making', state: 'late' })]);
  await expect(form.locator('[data-nr-maker-prev] .nr-mprev-t')).toContainText('Art Craft');
  // the AI's monthly cap: said, the box untouched
  mock.aiFail = 'ai_cap';
  await btn.click(); await page.locator('[data-ai-ask] [data-ai-go]').click();
  await expect(page.locator('.toast.show')).toContainText('سقف الذكاء الاصطناعي الشهري');
  await expect(form.locator('#nr-mtpl')).toHaveValue('أهلاً {المبتكر}\n{الأوردرات_الفرعية} أوردر فرعي متأخر');
  await expect(btn).toBeEnabled();
});
