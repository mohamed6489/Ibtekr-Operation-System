import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// Usage plan decision 26 (0301 — docs/superpowers/plans/2026-12-14-usage-architecture.md): the HR data — the HR page, the clock in
// the header, «ملفي» and the bell read it — comes in one request (hr_screen) instead of 28, the same page. Before the function exists
// on the project (PGRST202) the page reads the separate tables and RPCs as before, and asks no more for it.
const ADMIN = 'admin.dev@ibtekr.local';
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }, info) => {
  test.skip(LIVE, 'counts the stand-in\'s requests');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, {});
  if (/before 0301/.test(info.title)) mock.hr.screenOff = true;
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); expect(mock.unhandled).toEqual([]); });

async function signIn(page) {
  await page.goto('/');
  await expect(page.locator('#login')).toBeVisible();
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
}
// the reads hr_screen answers: every hr_ table, and the RPCs the old read called (hr_shift_now and the writes are not part of it)
const hrReads = () => mock.requests.filter((r) => /^(GET|HEAD) \/rest\/v1\/hr_/.test(r) || /^POST \/rest\/v1\/rpc\/hr_(team|settings|member_notes|task_people|evaluations_list)$/.test(r));
const screenCalls = () => mock.requests.filter((r) => r === 'POST /rest/v1/rpc/hr_screen').length;

// what the page shaped from the rows — the parts that do not move with the clock (an open session's minutes do)
const shaped = (page) => page.evaluate(() => {
  const d = window.IBHR.data; const ids = (l) => (l || []).map((x) => String(x.id)).sort();
  return { team: (d.team || []).map((m) => m.id + ' ' + m.name + ' ' + m.status).sort(), requests: ids(d.requests), overtime: ids(d.overtime), meetings: ids(d.meetings),
    holidays: (d.holidays || []).map((h) => h.name).sort(), leaveTypes: (d.leaveTypes || []).map((t) => t.name).sort(), tasks: ids(d.tasks), settings: JSON.stringify(d.hrSettings || {}) };
});

test('the HR data comes through hr_screen: one call, none of the 28 separate reads, the same page as the separate reads', async ({ page }) => {
  await signIn(page);
  await expect.poll(screenCalls).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => { location.hash = 'hr'; });
  await expect(page.locator('#pg-hr')).toContainText('حاضرين دلوقتي');
  expect(hrReads()).toEqual([]);
  const viaScreen = await shaped(page);
  expect(viaScreen.team.length).toBeGreaterThanOrEqual(2);
  // a read again (a signal, the line back, a write of the page): one more call, still no separate read
  const before = screenCalls();
  expect((await page.evaluate(() => window.IBHR.load())).ok).toBe(true);
  expect(screenCalls()).toBe(before + 1);
  expect(hrReads()).toEqual([]);
  // the same read the old way (the project before 0301): the very same page
  mock.hr.screenOff = true;
  expect((await page.evaluate(() => window.IBHR.load())).ok).toBe(true);
  expect(hrReads().some((r) => r.startsWith('GET /rest/v1/hr_attendance'))).toBe(true);
  expect(await shaped(page)).toEqual(viaScreen);
});

test('before 0301 (no hr_screen yet): the page reads the separate tables as before and asks for the function once', async ({ page }) => {
  await signIn(page);
  await expect.poll(() => hrReads().filter((r) => r.startsWith('GET /rest/v1/hr_attendance')).length).toBeGreaterThanOrEqual(1);
  await page.evaluate(() => { location.hash = 'hr'; });
  await expect(page.locator('#pg-hr')).toContainText('حاضرين دلوقتي');
  expect((await page.evaluate(() => window.IBHR.load())).ok).toBe(true);
  expect(screenCalls()).toBe(1);
  expect(hrReads().filter((r) => r.startsWith('GET /rest/v1/hr_attendance')).length).toBeGreaterThanOrEqual(2);
});
