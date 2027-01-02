import { test, expect } from '@playwright/test';
import { installSupabaseMock, LIVE, DEV_PW } from './supabase-mock.mjs';

// AM-006 v4 (Claude, 2 Jan 2027 — comment 10 on `app/js/pages/agent-ready.js:510`): the reasons the engine writes on a message it did not
// answer show on the screen in Arabic — «كتب تاني» (a newer message took the turn) and «حد من الفريق رد قبله» (a member answered first),
// and the code itself is never what the member reads. The list is the one the details card opens (IBAgentDetails → the reader).
// Mock only.
const ADMIN = 'admin.dev@ibtekr.local';
const HOURS = (h) => new Date(Date.now() - h * 3600000).toISOString();
let mock = null; let pageErrors = [];
test.beforeEach(async ({ page }) => {
  test.skip(LIVE, 'asserts on the mocked Supabase');
  pageErrors = []; page.on('pageerror', (e) => pageErrors.push(e.message));
  mock = await installSupabaseMock(page, { autoreply: { runs: [
    { at: HOURS(4), aud: 'customers', channel: 'wa1', what: 'hold', result: 'held', code: 'newer', conversation_id: '00000000-0000-4000-8000-00000000a001', item_id: '00000000-0000-4000-8000-00000000b001' },
    { at: HOURS(3), aud: 'customers', channel: 'wa1', what: 'hold', result: 'held', code: 'answered', conversation_id: '00000000-0000-4000-8000-00000000a002', item_id: '00000000-0000-4000-8000-00000000b002' },
  ] } });
});
test.afterEach(() => { if (LIVE) return; expect(pageErrors).toEqual([]); if (mock) expect(mock.unhandled).toEqual([]); });

test('the held messages list says why in Arabic — «كتب تاني» and «حد من الفريق رد قبله» — and never the engine\'s code', async ({ page }) => {
  await page.goto('/');
  await page.fill('#lg-id', ADMIN); await page.fill('#lg-pw', DEV_PW);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page.locator('#root')).toBeVisible();
  const rows = await page.evaluate(async () => {
    const spec = { parts: [{ element: 'autoreply', type: 'sending', states: ['held'], items: [] }] };
    return JSON.stringify(window.IBReportAsk.rowsOf(spec, await window.IBAgentDetails.gatherFor(spec.parts, null)));
  });
  expect(rows).toContain('رسايل محجوزة لسه مااتبعتتش');
  expect(rows, 'the newer message took the turn').toContain('كتب تاني');
  expect(rows, 'a member answered first').toContain('حد من الفريق رد قبله');
  expect(rows).not.toContain('newer');
  expect(rows).not.toContain('answered');
});
