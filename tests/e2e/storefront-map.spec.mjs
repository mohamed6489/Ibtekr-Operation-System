// The map of «المتجر الإلكتروني» (brief-SF-022-v2 §2, rules B1–B12): what the panel has, where each thing is, what its
// card says before it is opened, and how it is saved. The map itself is tests/fixtures/shop-panel.json — the brief in
// the form a machine reads — and a name changes there first.
import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import { installSupabaseMock } from './supabase-mock.mjs';
import { enter, quietOf } from './system-rooms.mjs';
import { LIVE, signIn } from './tour-walk.mjs';

const MAP = JSON.parse(readFileSync(new URL('../fixtures/shop-panel.json', import.meta.url), 'utf8'));
const CARDS = MAP.tabs.flatMap((tab) => tab.cards.map((card) => ({ ...card, tab: tab.name })));
const OPS = 'ops.dev@ibtekr.local';
const MOST_CARDS = 8; // on one tab: what fits one look on a desk

test.beforeEach(() => test.skip(LIVE, 'the mocked Supabase only'));

const tabOf = (page, name) => page.locator('main').getByRole('tab', { name, exact: true });
const cardOf = (page, id) => page.locator(`main [data-shop-card="${id}"]`);
const titleOf = (page) => page.locator('main h1').innerText();

/** The panel, open for one member. */
async function panel(page, who) {
  const quiet = quietOf(page);
  await signIn(page, who);
  await quiet();
  await enter(page, 'shop', quiet);
  return quiet;
}

/** The cards on the tab that is open, in the order they stand: their name, their line, and what they say now. */
const cardsNow = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main [data-shop-card]')].filter((el) => el.checkVisibility()).map((el) => ({
      id: el.dataset.shopCard,
      name: el.querySelector('h2, h3')?.innerText.trim() ?? '',
      line: el.querySelector('p')?.innerText.trim() ?? '',
      says: el.querySelector('[data-shop-says]')?.innerText.trim() ?? '',
    }))
  );

test('M1 · one place in the menu, one page, four tabs, and every card where the map puts it', async ({ page }) => {
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const menu = await page.locator('.sidebar [data-page]').evaluateAll((all) => all.map((el) => el.dataset.page));
  expect(menu.filter((one) => one === 'shop')).toHaveLength(1);
  expect(menu.filter((one) => MAP.gone.includes(one)), 'their screens live inside their own pages').toEqual([]);
  expect(await page.locator('main [role="tab"]').allInnerTexts()).toEqual(MAP.tabs.map(({ name }) => name));
  for (const { name, cards } of MAP.tabs) {
    await tabOf(page, name).click();
    await quiet();
    const now = await cardsNow(page);
    expect(now.map((one) => `${one.id}: ${one.name}`), name).toEqual(cards.map((one) => `${one.id}: ${one.name}`));
    expect(now.length).toBeLessThanOrEqual(MOST_CARDS);
  }
});

test('M2 · a card says what is set now, in words, and not its own name again', async ({ page }) => {
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const mute = [];
  for (const { name, cards } of MAP.tabs.filter((tab) => tab.cards.length)) {
    await tabOf(page, name).click();
    await quiet();
    for (const one of await cardsNow(page)) {
      if (!one.line) mute.push(`«${one.name}» does not say what it is for`);
      if (!one.says || one.says === one.name) mute.push(`«${one.name}» does not say what it is set to`);
      if (/undefined|null|NaN|\[object|[a-z]+_[a-z]+/.test(one.says + one.line)) mute.push(`«${one.says}»`);
    }
    expect(cards.length).toBeGreaterThan(0);
  }
  expect(mute).toEqual([]);
});

test('M3 · one press opens a card: its name, its address, and the way back to its tab', async ({ page }) => {
  test.setTimeout(120_000);
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const wrong = [];
  for (const { id, name, tab } of CARDS) {
    await enter(page, 'shop', quiet);
    await tabOf(page, tab).click();
    await cardOf(page, id).getByRole('button').or(cardOf(page, id).getByRole('link')).first().click();
    await quiet();
    if (await titleOf(page) !== name) wrong.push(`«${name}» opens «${await titleOf(page)}»`);
    const at = await page.evaluate(() => location.hash);
    if (at !== `#shop-${id}`) wrong.push(`«${name}» is at ${at}, and the map says #shop-${id}`);
    await page.locator('main').getByRole('button', { name: MAP.page }).or(
      page.locator('main').getByRole('link', { name: MAP.page }),
    )
      .first().click();
    await quiet();
    const back = await page.locator('main [role="tab"][aria-selected="true"]').innerText();
    if (back !== tab) wrong.push(`back from «${name}» lands on «${back}»`);
  }
  expect(wrong).toEqual([]);
});

test('M4 · «عايز تغيّر إيه؟» finds a card by the name it has, and by the name it had', async ({ page }) => {
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const box = page.locator('main [data-shop-find]');
  const lost = [];
  for (const { id, name, old } of CARDS) {
    for (const word of [name, ...old]) {
      await box.fill(word);
      await quiet();
      const found = (await cardsNow(page)).map((one) => one.id);
      if (!found.includes(id)) lost.push(`«${word}» does not find «${name}»`);
      if (found.length > MOST_CARDS) lost.push(`«${word}» finds ${found.length} cards`);
    }
  }
  await box.fill('كلمة مالهاش وجود');
  await quiet();
  expect(await cardsNow(page)).toEqual([]);
  await expect(page.locator('main .empty')).toBeVisible();
  expect(lost).toEqual([]);
});

test('M5 · a member sees the cards of his permissions, and no card that says no', async ({ page }) => {
  const mock = await installSupabaseMock(page);
  const given = { 'store.view': 'F', 'store.edit': 'F', 'store.money': 'N' };
  mock.profiles.find((one) => one.email === OPS).custom_perms = given;
  const quiet = await panel(page, OPS);
  const seen = [];
  for (const { name } of MAP.tabs) {
    if (!await tabOf(page, name).count()) continue; // a tab whose cards are all his to not see is not there either
    await tabOf(page, name).click();
    await quiet();
    seen.push(...(await cardsNow(page)).map((one) => one.id));
  }
  expect(seen).toEqual(CARDS.filter(({ needs }) => given[needs] === 'F').map(({ id }) => id));
});

test('M6 · what a visitor sees is a draft first, and the one bar says so', async ({ page }) => {
  test.setTimeout(120_000);
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const wrong = [];
  for (const { id, name } of CARDS.filter(({ saves }) => saves === 'draft')) {
    await enter(page, `shop-${id}`, quiet);
    const bar = page.locator('main .save-bar');
    if (await bar.count()) wrong.push(`«${name}» has its bar before anything changed`);
    const field = page.locator('main input.input:visible:enabled, main textarea:visible:enabled').first();
    if (!await field.count()) continue; // a list: its rows are opened by their own tests
    await field.click();
    await page.keyboard.type('5');
    await quiet();
    const said = await bar.count() ? await bar.innerText() : '';
    for (const word of ['تجاهل', 'احفظ مسودة', 'انشر']) {
      if (!said.includes(word)) wrong.push(`«${name}»: no «${word}» in the bar`);
    }
    page.once('dialog', (ask) => ask.accept());
    await page.locator('main .save-bar').getByRole('button', { name: 'تجاهل' }).click();
    await quiet();
  }
  expect(wrong).toEqual([]);
});

test('M7 · an address of the first round goes to the thing’s new place', async ({ page }) => {
  await installSupabaseMock(page);
  const quiet = await panel(page);
  const wrong = [];
  for (const [from, to] of Object.entries(MAP.moved)) {
    await enter(page, from, quiet);
    const at = await page.evaluate(() => location.hash.slice(1));
    if (at !== to) wrong.push(`#${from} goes to #${at}, and the map says #${to}`);
  }
  expect(wrong).toEqual([]);
});

test('M8 · a member who never opens the shop downloads one small file of it', async ({ page }) => {
  await installSupabaseMock(page);
  const asked = [];
  page.on('request', (one) => asked.push(new URL(one.url()).pathname));
  await signIn(page);
  await quietOf(page)();
  const early = asked.filter((path) =>
    /\/js\/(pages|adapter)\/(store-|storefront|product-(terms|problems|choices))/.test(path)
  );
  expect(early).toEqual(['/js/pages/store-main.js']);
  await enter(page, 'shop', quietOf(page));
  expect(asked.filter((path) => path.includes('/store-')).length).toBeGreaterThan(1);
});
