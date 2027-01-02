// Every screen the shop has in the system is one of the system's own, on the phone, the tablet and the desk: one title,
// one thing to press first, nothing that goes sideways, fields as high as everywhere else — and a member can type in
// them. (The first round drew thirty-five screens by hand, and a letter typed in a field threw the cursor out of it.)
import { expect, test } from '@playwright/test';
import { enter, quietOf, roomsOf } from './system-rooms.mjs';
import { installSupabaseMock } from './supabase-mock.mjs';
import { LIVE, signIn } from './tour-walk.mjs';

const NEW_PAGES = ['terms', 'problems', 'choices', 'styles', 'archive']; // wherever they live, their page is opened
const HIGH = { 390: 44, 820: 44, 1440: 36 }; // a field of the kit at each width (U3)
const TYPED = '55';
const PRESS = { timeout: 3_000 }; // ms: a field that stands still is pressed at once

test.beforeEach(() => test.skip(LIVE, 'the mocked Supabase only'));

/** What the screen that is open has: its titles, its first buttons, its fields, and whether it goes sideways. */
const drawnNow = (page) =>
  page.evaluate(() => {
    const inView = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    const all = (what) => [...document.querySelectorAll(`main ${what}`)].filter(inView);
    const { scrollWidth, clientWidth } = document.documentElement;
    return {
      titles: all('h1').map((el) => el.innerText.trim()),
      first: all('.btn-primary').map((el) => el.innerText.trim()),
      heights: [...new Set(all('.input').map((el) => Math.round(el.getBoundingClientRect().height)))],
      sideways: scrollWidth - clientWidth,
    };
  });

/** Types two figures in the first field of the screen, and says what became of them. */
async function typeIn(page, quiet) {
  const box = page.locator('main input:visible:enabled:not([type]), main input[type="text"]:visible:enabled').first();
  if (!await box.count()) return null;
  const pressed = await box.click(PRESS).then(() => true, () => false);
  if (!pressed) return 'a field cannot be pressed: it is drawn again all the time, or something stands over it';
  await page.keyboard.type(TYPED);
  await quiet();
  const held = await page.evaluate(() => document.activeElement?.value ?? '');
  return held.endsWith(TYPED) ? null : 'a field loses the cursor while it is typed in';
}

/** Opens one screen, and gives everything on it that the rest of the system does not do. */
async function strangeOn(page, name, width, quiet) {
  const restless = await enter(page, name, quiet);
  const { titles, first, heights, sideways } = await drawnNow(page);
  const strange = [
    restless,
    titles.length !== 1 && `${titles.length} big titles: ${titles.join(' · ')}`,
    first.length > 1 && `${first.length} first buttons: ${first.join(' · ')}`,
    sideways > 0 && `goes sideways by ${sideways}`,
    heights.some((one) => one !== HIGH[width]) && `fields ${heights.join(', ')} high, and they are ${HIGH[width]}`,
    restless ? null : await typeIn(page, quiet),
  ];
  return strange.filter(Boolean).map((one) => `${name}: ${one}`);
}

for (const width of [390, 820, 1440]) {
  test(`the screens of the shop are the system's own, at ${width}`, async ({ page }) => {
    test.setTimeout(120_000);
    const quiet = quietOf(page);
    await installSupabaseMock(page);
    await signIn(page);
    await page.setViewportSize({ width, height: 900 });
    await quiet();
    await enter(page, 'shop', quiet);
    const known = await page.evaluate(() => Object.keys(window.IBPages.all()));
    const screens = [...await roomsOf(page, 'shop', quiet), ...NEW_PAGES.filter((name) => known.includes(name))];
    expect(screens.length, 'the shop has its screens').toBeGreaterThan(15);
    const strange = [];
    for (const name of ['shop', ...screens]) strange.push(...await strangeOn(page, name, width, quiet));
    expect(strange).toEqual([]);
  });
}
