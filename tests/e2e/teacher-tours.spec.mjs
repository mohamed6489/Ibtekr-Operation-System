import { test, expect } from '@playwright/test';
import { LIVE, signIn, walk, setup } from './tour-walk.mjs';

// «المعلم الذكي» (docs/superpowers/plans/2026-11-28-teacher.md, and to the very end — 2026-11-30-teacher-to-the-end.md): every tour walks
// from the dashboard to its real end on the admin's system — each step's thing is on the screen and doing it brings the next (the test
// does what the member would: presses, types in a field the tour rings, ticks rows). A form is walked field by field to its own button;
// the test stops there (the save itself is each page's own tested behavior — teacher.spec walks a few to «خلصنا ✓»). Mock only.
test.beforeEach(() => { test.skip(LIVE, 'the mocked Supabase only'); });
// the tours in groups (each a sign-in of its own — one long walk took too long for one test)
const GROUPS = [['the products, their bulk bar and the categories', /^(add|edit|delete)\.(product|category)$|^bulk\./],
  ['the makers, their brands, their accounts and the money', /^(add|edit|delete)\.(maker|brand|money)$|^(settle\.maker|approve\.withdraw|reject\.withdraw)$/],
  ['the team, the orders and the sub-orders', /^(add|edit|delete)\.(member|order|sub)$/],
  ['the campaigns, the customers, the requests, the hub and the reports', /^(add|edit|delete)\.(design|customer|hr|lot)$|^report$/],
  ['the settings (1 Dec phase 5: a tour for every section — set.*, the holiday, the deposit rule, the paper …)', /^(add|edit|delete)\.(integration|role|alert|list|ai|quick|teammate|holiday|leave|schedule|doc|deposit|kb)$|^(set|wipe)\./]];
test('every tour belongs to one of the walks below', async ({ page }) => {
  await setup(page); await signIn(page);
  const ids = await page.evaluate(() => window.IBTourSteps.ids());
  expect(ids.filter((id) => !GROUPS.some(([, re]) => re.test(id)))).toEqual([]);
  expect(ids.length).toBeGreaterThanOrEqual(89);
});
for (const [name, re] of GROUPS) {
  test('every tour reaches its real end, step by step — ' + name, async ({ page }) => {
    test.setTimeout(300000);
    const mock = await setup(page); await signIn(page);
    const only = process.env.TOUR_IDS ? process.env.TOUR_IDS.split(',') : null; // a debugging run: TOUR_IDS=bulk.brand,bulk.maker
    const ids = (await page.evaluate(() => window.IBTourSteps.ids())).filter((id) => re.test(id) && (!only || only.includes(id)));
    const res = {};
    for (const id of ids) res[id] = await walk(page, id);
    const bad = Object.entries(res).filter(([, v]) => v !== 'ok');
    expect(bad, JSON.stringify(res, null, 1)).toEqual([]);
    expect(mock.unhandled).toEqual([]);
  });
}
