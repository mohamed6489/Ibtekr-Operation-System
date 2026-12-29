// PW-001 v1 — the screens of the delivery (docs/superpowers/plans/2026-12-29-portal-welcome.md §10-ج): the card for the admin and for a
// member, the states of the maker's drawer line and its closed button, the confirm before the message, and the card before 0410 — on
// 1440 · 1280 · 820 · 390 · 360. The mocked Supabase, the same one the specs use (tests/e2e/supabase-mock.mjs); nothing leaves this machine.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { installSupabaseMock, DEV_PW } from '../tests/e2e/supabase-mock.mjs';

const OUT = '/workspace/repo2/screens';
const ADMIN = 'admin.dev@ibtekr.local'; const VF = 'vf.dev@ibtekr.local';
const V2 = 'a0000000-0000-4000-8000-000000000002';
const ALL = [[1440, 900], [1280, 800], [820, 1180], [390, 844], [360, 780]];
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null; // a re-run for the sizes that were cut short
const SIZES = ALL.filter(([w]) => !ONLY || ONLY.includes(w));
const BASE = 'http://localhost:4173';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
for (const [w, h] of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const page = await ctx.newPage();
  const mock = await installSupabaseMock(page, {});
  const tag = w + 'x' + h;
  const signIn = async (email) => { await page.goto(BASE + '/'); await page.fill('#lg-id', email); await page.fill('#lg-pw', DEV_PW); await page.getByRole('button', { name: 'دخول', exact: true }).click(); await page.waitForSelector('#root'); };
  const settings = async () => { await page.goto(BASE + '/#portal-settings'); await page.waitForSelector('[data-pa-welcome]'); };
  // the card itself (the app scrolls inside its own panel, so a full-page shot would cut it): the section around [data-pa-welcome]
  const card = () => page.locator('section.sec', { has: page.locator('[data-pa-welcome]') });
  const shot = async (name) => { await page.waitForTimeout(350); await card().screenshot({ path: OUT + '/' + name + '-' + tag + '.png' }); };

  // 1 · the card, «حساب جديد», the original text
  await signIn(ADMIN); await settings(); await shot('01-card-admin-new');
  // 2 · «باسورد جديد» edited, «رجّع الرسالة الأصلية» there
  const prow = mock.settings.find((x) => x.section === 'portal') || (mock.settings.push({ section: 'portal', data: {}, updated_at: new Date().toISOString(), updated_by: null }), mock.settings.at(-1));
  prow.data = { welcome: { reset: { on: true, text: 'أهلًا {المبتكر}\nباسوردك الجديد على {اسم_الشركة} جاهز:\n{لينك_البوابة}\n\n{اسم_المستخدم} / {الباسورد}' } } };
  await page.reload(); await settings();
  await page.locator('[data-pa-wl-kind="reset"]').click(); await shot('02-card-admin-reset-edited');
  // 3 · a strange variable: the error and the closed save with its reason
  await page.locator('#pa-wl-text-reset').fill('أهلًا {المبتكر} {غريب}'); await shot('03-card-error-unknown-var');
  // 4 · a text without {الباسورد}: the warning only
  await page.locator('#pa-wl-text-reset').fill('أهلًا {المبتكر}\n{لينك_البوابة}'); await shot('04-card-warning-no-password');
  await ctx.close();

  // the drawer's three states, the closed button, and the confirm — on a desk and a phone
  const ctx2 = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const p2 = await ctx2.newPage(); const m2 = await installSupabaseMock(p2, {});
  const shot2 = async (name) => { await p2.waitForTimeout(350); await p2.screenshot({ path: OUT + '/' + name + '-' + tag + '.png', fullPage: false }); };
  await p2.goto(BASE + '/'); await p2.fill('#lg-id', ADMIN); await p2.fill('#lg-pw', DEV_PW); await p2.getByRole('button', { name: 'دخول', exact: true }).click(); await p2.waitForSelector('#root');
  await p2.goto(BASE + '/#makers/' + V2); await p2.waitForSelector('.drawer[aria-label^="ملف المبتكر"]');
  const row = m2.vendorLogins.find((x) => x.vendor_id === V2);
  const reload = async () => { await p2.evaluate(() => window.IBVendors.load({ quiet: true })); await p2.waitForTimeout(250); };
  Object.assign(row, { welcome_due: 'new', welcome_kind: 'new', welcome_result: null, welcome_at: null }); await reload();
  await p2.locator('section.vsection', { hasText: 'بيانات الدخول' }).scrollIntoViewIfNeeded(); await shot2('05-drawer-waiting');
  Object.assign(row, { welcome_due: null, welcome_result: null, welcome_at: null }); await reload(); // nothing waiting: the button is open
  await p2.locator('[data-send-login]').click(); await p2.waitForSelector('.modal[role=dialog]'); await shot2('06-confirm-send');
  await p2.locator('.modal .btn', { hasText: 'إلغاء' }).click();
  Object.assign(row, { welcome_due: null, welcome_result: 'sent', welcome_at: new Date().toISOString() }); await reload(); await shot2('07-drawer-sent');
  Object.assign(row, { welcome_result: 'no_phone' }); await reload(); await shot2('08-drawer-no-phone');
  m2.vendors.find((v) => v.id === V2).phone = null; await reload(); await shot2('09-drawer-button-closed');
  await ctx2.close();

  // a member: the same card, read only
  const ctx3 = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const p3 = await ctx3.newPage(); await installSupabaseMock(p3, {});
  await p3.goto(BASE + '/'); await p3.fill('#lg-id', VF); await p3.fill('#lg-pw', DEV_PW); await p3.getByRole('button', { name: 'دخول', exact: true }).click(); await p3.waitForSelector('#root');
  await p3.goto(BASE + '/#portal-settings'); await p3.waitForSelector('[data-pa-welcome]');
  await p3.waitForTimeout(350); await p3.locator('section.sec', { has: p3.locator('[data-pa-welcome]') }).screenshot({ path: OUT + '/10-card-member-' + tag + '.png' });
  await ctx3.close();

  // before 0410
  const ctx4 = await browser.newContext({ viewport: { width: w, height: h }, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
  const p4 = await ctx4.newPage(); const m4 = await installSupabaseMock(p4, {}); m4.no0410 = true;
  await p4.goto(BASE + '/'); await p4.fill('#lg-id', ADMIN); await p4.fill('#lg-pw', DEV_PW); await p4.getByRole('button', { name: 'دخول', exact: true }).click(); await p4.waitForSelector('#root');
  await p4.goto(BASE + '/#portal-settings'); await p4.waitForTimeout(900);
  await p4.locator('section.sec', { has: p4.locator('text=رسالة الدخول على الواتساب') }).first().screenshot({ path: OUT + '/11-card-before-0410-' + tag + '.png' });
  await ctx4.close();
  console.log('done', tag);
}
await browser.close();
