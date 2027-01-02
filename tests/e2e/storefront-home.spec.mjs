// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/e2e/storefront-home.spec.mjs
// The home page as a visitor sees it and touches it: 390, 820 and 1440, in both languages, with the blocks of
// tests/fixtures/home-2026-12.json (tools/storefront/serve.mjs gives them to the home). The measures are the old
// site's; the parts are found by these names and no others:
// data-sf-block="<kind>" · data-sf-card="<id>" · data-sf-wish="<id>" · data-sf-add="<id>" · data-sf-run (a row that
// runs sideways, its frame) · data-sf-back · data-sf-next · data-sf-note (what was done, said for a moment) ·
// data-sf-count (the shell's).
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  boxOf,
  faintText,
  gapToFarSide,
  HOME,
  LANGS,
  nameless,
  overlaps,
  quiet,
  SCREENS,
  sidewaysOverflow,
  styleOf,
  tooSmall,
  useShop,
  WIDE,
} from './storefront-look.mjs';
import { assertButtonsInLine, assertCorners, priceAsDrawn } from './storefront-card.mjs';
import { oversized, scrollThrough, watchJumps } from './storefront-pace.mjs';

const fixture = new URL('../../tests/fixtures/home-2026-12.json', import.meta.url);
const HOMES = JSON.parse(readFileSync(fixture, 'utf8')).blocks;
const BRAND_GREEN = 'rgb(0, 86, 66)';
const GOLD = 'rgb(230, 186, 101)';
const open = useShop();

const blockAt = (kind, index = 0) => `[data-sf-block="${kind}"] >> nth=${index}`;
const idsOf = (cards) => cards.map((card) => String(card.id));
// a picture's file name without its ending: every size of it starts so
const fileOf = (address) => address.split('/').pop().replace(/\.\w+$/, '');

async function assertBanner(page, screen) {
  const hero = page.locator(`${blockAt('banner')} >> img`);
  const banner = await boxOf(hero);
  const header = await boxOf(page.locator('header').first());
  expect(Math.abs(banner.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(banner.right - screen.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(banner.top - header.bottom)).toBeLessThanOrEqual(1);
  if (screen.wide) {
    expect(banner.height).toBeGreaterThanOrEqual(480);
    expect(banner.height).toBeLessThanOrEqual(620);
  } else {
    expect(banner.width / banner.height).toBeCloseTo(900 / 390, 1);
  }
  const picture = screen.blocks[0].slides[0][screen.wide ? 'wide' : 'phone'].src;
  expect(await hero.evaluate((image) => image.currentSrc)).toContain(fileOf(picture));
}

// the last colour painted inside the banner is what the eye sees behind the picture
const bannerGround = (page) =>
  page.evaluate(() => {
    const banner = document.querySelector('[data-sf-block=banner]');
    let ground = '';
    for (const element of [banner, ...banner.querySelectorAll('*')]) {
      const colour = getComputedStyle(element).backgroundColor;
      if (colour !== 'rgba(0, 0, 0, 0)') ground = colour;
    }
    return ground;
  });

async function firstView(page, screen) {
  await open(page, HOME[screen.lang]);
  await assertBanner(page, screen);
  expect(await bannerGround(page), "the wide picture is cut out: the green is the page's").toBe(BRAND_GREEN);
  const tiles = page.locator(blockAt('tiles'));
  expect((await boxOf(tiles)).top).toBeLessThan(screen.height);
  const firstPicture = tiles.locator('img').first();
  expect((await boxOf(firstPicture)).top).toBeLessThan(screen.height);
}

const shownBlockKinds = (page) =>
  page.locator('[data-sf-block]').evaluateAll((blocks) =>
    blocks.filter((block) => block.checkVisibility()).map((block) => block.dataset.sfBlock)
  );

const shownBlockRects = (page) =>
  page.locator('[data-sf-block]').evaluateAll((blocks) =>
    blocks.filter((block) => block.checkVisibility()).map((block) => {
      const { top, bottom } = block.getBoundingClientRect();
      return { top, bottom };
    })
  );

// gives the title's place down the page
async function assertTitle(page, block, wide) {
  const name = block.title.replace(/\s+/g, ' ');
  const heading = page.getByRole('heading', { level: 2, name, exact: true });
  const size = parseFloat(await styleOf(heading, 'fontSize'));
  expect(size, block.title).toBeGreaterThanOrEqual(wide ? 30 : 22);
  expect(size, block.title).toBeLessThanOrEqual(wide ? 36 : 32);
  expect(Number(await styleOf(heading, 'fontWeight')), block.title).toBeGreaterThanOrEqual(800);
  expect(await styleOf(heading, 'color'), block.title).toBe(block.kind === 'brands' ? GOLD : BRAND_GREEN);
  return (await boxOf(heading)).top;
}

// the room between each block and the one before it; the first is under the header and is not judged
async function assertGaps(page) {
  const rects = await shownBlockRects(page);
  const gaps = rects.slice(1).map((rect, i, later) => (i ? rect.top - later[i - 1].bottom : 40));
  for (const gap of gaps) {
    expect(gap).toBeGreaterThanOrEqual(24);
    expect(gap).toBeLessThanOrEqual(90);
  }
}

async function theLook(page, screen) {
  await open(page, HOME[screen.lang]);
  expect(await shownBlockKinds(page)).toEqual(screen.shown.map((block) => block.kind));
  const tops = [];
  for (const block of screen.shown.filter((one) => one.title)) tops.push(await assertTitle(page, block, screen.wide));
  expect(tops).toEqual([...tops].sort((one, other) => one - other));
  await assertGaps(page);
}

async function nothingInTheWay(page, screen) {
  await open(page, HOME[screen.lang]);
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  // the arrows of a row lie over its cards on purpose
  expect(await overlaps(page, 'main', '[data-sf-back],[data-sf-next]')).toEqual([]);
  expect(await tooSmall(page, 'main a, main button', screen.wide ? 24 : 44)).toEqual([]);
  expect(await faintText(page, 'main')).toEqual([]);
  expect(await nameless(page, 'main a, main button'), 'a press with no name').toBe(0);
}

const tilePictures = (page) =>
  page.locator(`${blockAt('tiles')} >> img`).evaluateAll((pictures) =>
    pictures.map((picture) => {
      const { top, left, right, width, height } = picture.getBoundingClientRect();
      return { alt: picture.alt, top: Math.round(top), left, right, width, height };
    })
  );

async function categories(page, screen) {
  await open(page, HOME[screen.lang]);
  const { width, phone, rtl, blocks } = screen;
  const tiles = await tilePictures(page);
  const names = blocks[1].tiles.map((tile) => tile.label);
  const top = Math.min(...tiles.map((tile) => tile.top));
  const firstLine = tiles
    .filter((tile) => Math.abs(tile.top - top) < 4)
    .sort((one, other) => (rtl ? other.left - one.left : one.left - other.left));
  expect(new Set(tiles.map((tile) => Math.round(tile.top / 6))).size).toBe(2);
  expect(firstLine.map((tile) => tile.alt)).toEqual(names.slice(0, 4));
  expect(tiles[0].width / tiles[0].height).toBeCloseTo(270 / 250, 1);
  if (!phone) {
    for (const tile of tiles) {
      expect(tile.left).toBeGreaterThanOrEqual(0);
      expect(tile.right).toBeLessThanOrEqual(width);
    }
    return;
  }
  expect(width / tiles[0].width).toBeGreaterThan(2.4);
  expect(width / tiles[0].width).toBeLessThan(3.2);
  const cut = (tile) => (tile.left < width - 8 && tile.right > width) || (tile.left < 0 && tile.right > 8);
  expect(firstLine.some(cut), 'the next one shows that there is more').toBe(true);
}

/** The cards of a row a visitor sees now, whole or in part, in the order they are read. */
const cardsInView = (run) =>
  run.evaluate((frame) => {
    const scrolls = (element) =>
      /auto|scroll/.test(getComputedStyle(element).overflowX) && element.scrollWidth > element.clientWidth + 4;
    const row = [frame, ...frame.querySelectorAll('*')].find(scrolls) ?? frame;
    const sight = row.getBoundingClientRect();
    const cards = [...frame.querySelectorAll('[data-sf-card]')].map((card) => {
      const rect = card.getBoundingClientRect();
      const width = Math.min(rect.right, sight.right, innerWidth) - Math.max(rect.left, sight.left, 0);
      return { id: card.dataset.sfCard, part: width / rect.width, left: rect.left };
    });
    return cards.filter((card) => card.part > 0.02);
  });

// how many cards' widths are in sight: a card and a half, three and a bit, four
function assertHowMany(inSight, { phone, wide }) {
  let [least, most] = [2.9, 3.8];
  if (wide) [least, most] = [3.95, 4.05];
  if (phone) [least, most] = [1.35, 1.8];
  const sum = inSight.reduce((total, card) => total + card.part, 0);
  expect(sum).toBeGreaterThanOrEqual(least);
  expect(sum).toBeLessThanOrEqual(most);
}

async function assertArrows(run, ids, rtl) {
  const next = run.locator('[data-sf-next]');
  const back = run.locator('[data-sf-back]');
  await expect(back).toBeHidden();
  await expect(next).toBeVisible();
  expect(await gapToFarSide(next, run, rtl), 'on the side the row goes to').toBeLessThanOrEqual(24);
  await next.click();
  const whole = async () => (await cardsInView(run)).filter((card) => card.part > 0.9).map((card) => card.id);
  await expect.poll(whole).toEqual(ids.slice(4, 8));
  await expect(next).toBeHidden();
  await expect(back).toBeVisible();
  await back.click();
  await expect.poll(async () => (await cardsInView(run))[0].id).toBe(ids[0]);
}

async function assertRow(page, index, block, screen) {
  const run = page.locator(`${blockAt('products', index)} >> [data-sf-run] >> visible=true`).first();
  await run.scrollIntoViewIfNeeded();
  const inSight = await cardsInView(run);
  const ids = idsOf(block.lists[0].items);
  expect(inSight.map((card) => card.id)).toEqual(ids.slice(0, inSight.length));
  assertHowMany(inSight, screen);
  if (inSight.length > 1) {
    const step = Math.sign(inSight[1].left - inSight[0].left);
    expect(step, 'it runs the way the page reads').toBe(screen.rtl ? -1 : 1);
  }
  if (screen.wide) {
    await assertArrows(run, ids, screen.rtl);
    return;
  }
  await expect(run.locator('[data-sf-next]')).toBeHidden();
  await expect(run.locator('[data-sf-back]')).toBeHidden();
}

async function rowsOfProducts(page, screen) {
  await open(page, HOME[screen.lang]);
  const rows = screen.blocks.filter((block) => block.kind === 'products');
  for (const [index, block] of rows.entries()) await assertRow(page, index, block, screen);
}

const visibleCards = (root) =>
  root.locator('[data-sf-card] >> visible=true').evaluateAll((cards) => cards.map((card) => card.dataset.sfCard));

// whether the page asked for any picture that only the last list has
function askedForLastList(page, block) {
  const inFirst = (card) => block.lists[0].items.some((one) => one.image === card.image);
  const files = block.lists.at(-1).items.filter((card) => !inFirst(card)).map((card) => fileOf(card.image));
  return page.asked.some((url) => files.some((file) => url.includes(encodeURI(file)) || url.includes(file)));
}

async function assertOpened(tab, root, list) {
  await expect(tab).toHaveAttribute('aria-selected', 'true');
  expect(await visibleCards(root)).toEqual(idsOf(list.items));
}

async function openByPressAndKeys(page, root, block, screen) {
  const tabs = root.getByRole('tab');
  await tabs.nth(2).click();
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'false');
  expect(await visibleCards(root)).toEqual(idsOf(block.lists[2].items));
  expect(new URL(page.url()).pathname).toBe(HOME[screen.lang]);
  await page.keyboard.press(screen.rtl ? 'ArrowLeft' : 'ArrowRight');
  await expect(tabs.nth(3)).toBeFocused();
  await assertOpened(tabs.nth(3), root, block.lists[3]);
  await page.keyboard.press('Home');
  await expect(tabs.nth(0)).toBeFocused();
  expect(await visibleCards(root)).toEqual(idsOf(block.lists[0].items));
}

async function assertTabsFit(tabs, width) {
  const edges = await tabs.evaluateAll((all) =>
    all.map((tab) => {
      const rect = tab.getBoundingClientRect();
      return [rect.left, rect.right];
    })
  );
  for (const [left, right] of edges) {
    expect(left).toBeGreaterThanOrEqual(-1);
    expect(right).toBeLessThanOrEqual(width + 1);
  }
}

async function bestSellers(page, screen) {
  await open(page, HOME[screen.lang]);
  const block = screen.blocks.find((one) => one.kind === 'products' && one.lists.length > 1);
  const root = page.locator(blockAt('products'));
  const tabs = root.getByRole('tab');
  await expect(tabs).toHaveText(block.lists.map((list) => list.label));
  await root.scrollIntoViewIfNeeded();
  // time for a script that loads ahead to ask, so that asking nothing means something
  await quiet(page);
  expect(await visibleCards(root)).toEqual(idsOf(block.lists[0].items));
  expect(askedForLastList(page, block), 'a list nobody opened').toBe(false);
  await openByPressAndKeys(page, root, block, screen);
  await assertTabsFit(tabs, screen.width);
  const labelledBy = await root.getByRole('tabpanel').getAttribute('aria-labelledby');
  expect(labelledBy).toBe(await tabs.nth(0).getAttribute('id'));
}

async function oneCard(page, screen) {
  await open(page, HOME[screen.lang]);
  const items = screen.blocks.find((block) => block.kind === 'products').lists[0].items;
  const product = items.find((item) => item.off && !item.choose);
  const card = page.locator(`[data-sf-card="${product.id}"]`).first();
  await card.scrollIntoViewIfNeeded();
  await assertCorners(card, product.off, screen.rtl);
  const picture = await boxOf(card.locator('img'));
  expect(picture.width / picture.height).toBeCloseTo(7 / 8, 1);
  const price = await card.evaluate(priceAsDrawn, product.price.toLocaleString('en-US'));
  expect(price?.number, '«2,650 EGP», not «EGP 2,650»').toBeLessThan(price.sign);
  expect(price.one).toBe(true);
  const add = card.locator('[data-sf-add]');
  expect(Number(await styleOf(add, 'opacity'))).toBe(1);
  await expect(add).toBeVisible();
  expect((await boxOf(add)).width).toBeGreaterThan((await boxOf(card)).width * 0.9);
  await assertButtonsInLine(page);
}

/** The parts of the home the heart and the cart are pressed and counted on. */
function pressedParts(page) {
  return {
    card: (product) => page.locator(`[data-sf-card="${product.id}"]`).first(),
    count: (kind) => page.locator(`[data-sf-count="${kind}"] >> visible=true`).first(),
    note: page.locator('[data-sf-note]'),
  };
}

async function keepWithHeart(page, parts, product, wide) {
  const heart = parts.card(product).locator('[data-sf-wish]');
  await parts.card(product).scrollIntoViewIfNeeded();
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(parts.count('wishlist')).toHaveText('1');
  await expect(parts.note).toBeVisible();
  expect(await parts.note.evaluate((note) => Boolean(note.closest('[role=status],[aria-live=polite]')))).toBe(true);
  const note = await boxOf(parts.note);
  if (wide) return;
  const bar = await boxOf(page.locator('[data-sf-bottom]'));
  expect(note.bottom, 'over the bar, not under it').toBeLessThanOrEqual(bar.top);
}

async function addToCart(page, parts, [first, second], { lang, rtl }) {
  const add = (product) => parts.card(product).locator('[data-sf-add]');
  await add(first).click();
  await add(first).click();
  await expect(parts.count('cart')).toHaveText('2');
  await expect(parts.note.getByRole('link')).toHaveAttribute('href', rtl ? '/ar/cart/' : '/cart/');
  await add(second).scrollIntoViewIfNeeded();
  await add(second).click();
  await expect(parts.count('cart')).toHaveText('3');
  expect(new URL(page.url()).pathname).toBe(HOME[lang]);
}

const keptOnDevice = (page) =>
  page.evaluate(() => [JSON.parse(localStorage.getItem('sf:cart')), JSON.parse(localStorage.getItem('sf:wish'))]);

async function heartAndCart(page, screen) {
  await open(page, HOME[screen.lang]);
  const items = screen.blocks.find((block) => block.kind === 'products').lists[0].items;
  const [first, second] = items.filter((item) => !item.choose);
  const parts = pressedParts(page);
  const heart = parts.card(first).locator('[data-sf-wish]');
  await keepWithHeart(page, parts, first, screen.wide);
  await addToCart(page, parts, [first, second], screen);
  const line = (product, qty) => ({ id: product.id, variation: null, options: null, qty });
  expect(await keptOnDevice(page)).toEqual([[line(first, 2), line(second, 1)], [first.id]]);
  await page.reload();
  await expect(parts.count('cart')).toHaveText('3');
  await expect(parts.count('wishlist')).toHaveText('1');
  await expect(heart).toHaveAttribute('aria-pressed', 'true');
  await expect(parts.note).toBeHidden();
  await heart.click();
  await expect(page.locator('[data-sf-count="wishlist"] >> visible=true')).toHaveCount(0);
}

async function noJump(page, screen) {
  await watchJumps(page);
  await open(page, HOME[screen.lang], 120);
  await quiet(page, 700);
  const early = page.asked.length;
  expect(early).toBeLessThan(screen.wide ? 40 : 34);
  expect(await oversized(page)).toEqual([]);
  await scrollThrough(page);
  await quiet(page);
  expect(await page.evaluate(() => window.jump)).toBeLessThan(0.02);
  expect(page.asked.length).toBeGreaterThan(early);
}

const CHECKS = [
  [
    'the first view: the banner under the header from side to side, in the picture made for this size, ' +
    'then the categories',
    firstView,
  ],
  [
    "the look: the titles as heavy and as large as the old site's, in the shop's green, and in the order of the data",
    theLook,
  ],
  [
    'nothing scrolls sideways but the rows, nothing lies over anything, every press has room, ' +
    'and every word can be read',
    nothingInTheWay,
  ],
  [
    'the categories: two lines that run under the finger on a phone, four in a line on the others, in their order',
    categories,
  ],
  [
    'a row of products: a card and a half on a phone, three and a bit on a tablet, four on a wide screen, ' +
    'with arrows for a mouse',
    rowsOfProducts,
  ],
  [
    'the best sellers: a press or the arrow keys open another list where the first one was, ' +
    'and nothing of it was loaded before',
    bestSellers,
  ],
  [
    'a card: the discount and the heart in their own corners, the price written the way the shop writes it, ' +
    'the button always in sight',
    oneCard,
  ],
  [
    'the heart and the cart: kept on this device, counted at the top, said, ' +
    'and there again after the page is opened again',
    heartAndCart,
  ],
  [
    'a page does not jump while its pictures come, and asks for the ones near the eye in the size they are shown',
    noJump,
  ],
];

/** What the checks of one screen need to know about it. */
function screenOf(width, height, lang) {
  const wide = width >= WIDE;
  const blocks = HOMES[lang];
  const shown = blocks.filter((block) => !block.on || block.on === (wide ? 'wide' : 'phone'));
  return { width, height, lang, wide, phone: width < 600, rtl: lang === 'ar', blocks, shown };
}

for (const [width, height] of SCREENS) {
  for (const lang of LANGS) {
    test.describe(`${width} · ${lang}`, () => {
      const screen = screenOf(width, height, lang);
      test.use({ viewport: { width, height }, hasTouch: !screen.wide });
      for (const [title, check] of CHECKS) test(title, ({ page }) => check(page, screen));
    });
  }
}

const NO_SCRIPT_TITLE = 'with no script at all: the tabs are links to their lists, the first list is there, ' +
  'and the rows still run';

test(NO_SCRIPT_TITLE, async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await open(page, '/');
  const block = HOMES.en.find((one) => one.lists?.length > 1);
  const root = page.locator(blockAt('products'));
  expect(await root.locator('[data-sf-card] >> visible=true').count()).toBe(8);
  await expect(root.locator('[data-sf-next] >> visible=true')).toHaveCount(0);
  for (const list of block.lists) await expect(root.locator(`a[href="${list.to}"]`).first()).toBeVisible();
  await root.getByText(block.lists[1].label, { exact: true }).first().click();
  await page.waitForURL((url) => url.pathname === block.lists[1].to);
  await context.close();
});

// every read and write of the device's store throws
const breakStorage = (page) =>
  page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    Storage.prototype.getItem = () => {
      throw new DOMException('no', 'SecurityError');
    };
  });

test('a window that keeps nothing (a private one, a full device) is still a shop', async ({ page }) => {
  await breakStorage(page);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page, '/');
  const card = page.locator('[data-sf-card]').first();
  await card.locator('[data-sf-wish]').click();
  await expect(page.locator('[data-sf-count="wishlist"] >> visible=true').first()).toHaveText('1');
  await card.locator('[data-sf-add]').click();
  await expect(page.locator('[data-sf-count="cart"] >> visible=true').first()).toHaveText('1');
  expect(errors).toEqual([]);
});
