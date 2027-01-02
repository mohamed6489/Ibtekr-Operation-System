// SF-009 · test v1 · on e7f16421 · 2026-12-29 · its place in the repository: tests/e2e/storefront-look.mjs
// What every screen of the shop is looked at with: the shop served on this machine, its three widths and two languages,
// and the measures of what is too small, lies over something, scrolls sideways, has no name or cannot be read.
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';

/** The phone, the tablet and the wide screen every screen is looked at on, as [width, height]. */
export const SCREENS = [[390, 844], [820, 1180], [1440, 900]];

/** The languages of the shop. */
export const LANGS = ['en', 'ar'];

/** The address of the home page in each language. */
export const HOME = { en: '/', ar: '/ar/' };

/** The width from which a screen counts as wide: a mouse and its arrows, not a finger. */
export const WIDE = 1024;

const DOT = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** What a function of the system says when a page asks it: it is on, and it has nothing yet. */
const NOTHING_YET = {
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: JSON.stringify({ ok: true, on: true, looks: [], products: {}, tree: {} }),
};

/**
 * Answers each picture of the old site with a dot, and a question of «imagine» with nothing yet, `wait` ms late as a
 * phone gets it, and keeps what was asked.
 */
async function answerPictures(page, wait) {
  page.asked = [];
  await page.route((url) => url.hostname !== 'localhost', async (route) => {
    page.asked.push(route.request().url());
    // the delay is the network being imitated, not the test waiting for anything
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    // a page may close while a late picture is still on its way: nothing is left to answer then
    const answer = route.request().method() === 'POST' ? NOTHING_YET : { contentType: 'image/png', body: DOT };
    return route.fulfill(answer).catch(() => {});
  });
}

/**
 * Serves the shop for the tests of one spec file and gives `open(page, path, wait)`, which opens a page of it with its
 * fonts ready and keeps in `page.asked` what the page asked of other hosts.
 */
export function useShop() {
  let site;
  test.beforeAll(async () => {
    site = await serve(0);
  });
  test.afterAll(() => site?.close());
  return async (page, path, wait = 0) => {
    await answerPictures(page, wait);
    await page.goto(`http://localhost:${site.port}${path}`);
    await page.evaluate(() => document.fonts.ready);
  };
}

/** Waits until the page has asked for nothing more of other hosts for one spell of `spell` ms. */
export async function quiet(page, spell = 300) {
  let before = -1;
  const unchanged = () => {
    const same = page.asked.length === before;
    before = page.asked.length;
    return same;
  };
  await expect.poll(unchanged, { intervals: [spell] }).toBe(true);
}

/** Where an element is on the screen: its edges and its size. */
export function boxOf(locator) {
  return locator.evaluate((element) => {
    const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
    return { top, bottom, left, right, width, height };
  });
}

/** One computed style of an element. */
export function styleOf(locator, property) {
  return locator.evaluate((element, name) => getComputedStyle(element)[name], property);
}

/** How many px a control stands from the side of its frame the language reads to: the right, or the left in Arabic. */
export async function gapToFarSide(control, frame, rtl) {
  const inner = await boxOf(control);
  const outer = await boxOf(frame);
  return rtl ? inner.left - outer.left : outer.right - inner.right;
}

/** How many px the page scrolls sideways: more than 0 means something is wider than the screen. */
export function sidewaysOverflow(page) {
  return page.evaluate(() => {
    // a hidden overflow on the body would hide the very thing looked for
    document.body.style.overflowX = 'visible';
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  });
}

// runs in the page: it can use nothing from this file
function smallOnes(elements, least) {
  const pressable = elements.filter((element) =>
    element.checkVisibility({ visibilityProperty: true }) && !element.closest('[aria-hidden=true]')
  );
  const measured = pressable.map((element) => ({
    rect: element.getBoundingClientRect(),
    what: (element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 50),
    // a link whose ::after is laid over its card is pressed on all of it
    grown: getComputedStyle(element, '::after').position === 'absolute',
  }));
  const small = measured.filter(({ rect, grown }) =>
    rect.width && !grown && (rect.width < least || rect.height < least)
  );
  return small.map(({ what, rect }) => `${what} ${Math.round(rect.width)}×${Math.round(rect.height)}`);
}

/** The things to press that are seen and smaller than `least` px either way, each with its size. */
export function tooSmall(page, selector, least) {
  // every size is «not smaller» than a missing one, so nothing would ever be found
  if (!(least > 0)) throw new TypeError(`tooSmall('${selector}') needs the least size in px: 44 for a finger`);
  return page.locator(selector).evaluateAll(smallOnes, least);
}

/** How many of the things to press have no name: no label, no words, and no picture that says something. */
export function nameless(page, selector) {
  return page.evaluate((all) => {
    const named = (element) =>
      element.getAttribute('aria-label') || element.textContent.trim() ||
      element.querySelector('img[alt]:not([alt=""])');
    const pressable = [...document.querySelectorAll(all)];
    return pressable.filter((element) => !element.closest('[aria-hidden=true]') && !named(element)).length;
  }, selector);
}

/** Runs the first of these functions in the page, with the others beside it, and gives what it returns. */
function runInPage(page, functions, argument) {
  const source = functions.join('\n');
  return page.evaluate(`(() => { ${source}\nreturn ${functions[0].name}(${JSON.stringify(argument)}); })()`);
}

// the next functions run in the page, through runInPage: they can use only one another

// only what is in sight of its frame counts: an element cut by every frame that scrolls or hides
function shownBox(element) {
  let { left, right, top, bottom } = element.getBoundingClientRect();
  for (let frame = element.parentElement; frame && frame !== document.body; frame = frame.parentElement) {
    if (getComputedStyle(frame).overflowX === 'visible') continue;
    const cut = frame.getBoundingClientRect();
    left = Math.max(left, cut.left);
    right = Math.min(right, cut.right);
    top = Math.max(top, cut.top);
    bottom = Math.min(bottom, cut.bottom);
  }
  return { element, left, right, top, bottom };
}

function sharesPlace(one, other) {
  const width = Math.min(one.right, other.right) - Math.max(one.left, other.left);
  const height = Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
  return width > 2 && height > 2;
}

function pairName(one, other) {
  const name = ({ element }) => (element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 40);
  return `${name(one)} × ${name(other)}`;
}

function overlapsIn({ root, except }) {
  const seen = (element) =>
    element.checkVisibility({ visibilityProperty: true }) && !element.closest('[aria-hidden=true]');
  const all = [...document.querySelector(root).querySelectorAll('a,button')]
    .filter(seen)
    .map(shownBox)
    .filter((box) => box.right > box.left && box.bottom > box.top);
  const meant = (box) => Boolean(except) && box.element.matches(except);
  const nested = (one, other) => one.element.contains(other.element) || other.element.contains(one.element);
  const found = [];
  for (const [i, one] of all.entries()) {
    for (const other of all.slice(i + 1)) {
      if (nested(one, other) || meant(one) || meant(other)) continue;
      if (sharesPlace(one, other)) found.push(pairName(one, other));
    }
  }
  return found;
}

/**
 * The pairs of things to press under `root` that share a place, neither of them inside the other. What matches
 * `except` is meant to lie over its neighbours and is left out.
 */
export function overlaps(page, root, except = '') {
  return runInPage(page, [overlapsIn, shownBox, sharesPlace, pairName], { root, except });
}

// reads any CSS colour as [red, green, blue, alpha], by painting one dot with it
function colourReader() {
  const paint = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  return (colour) => {
    paint.clearRect(0, 0, 1, 1);
    paint.fillStyle = colour;
    paint.fillRect(0, 0, 1, 1);
    return [...paint.getImageData(0, 0, 1, 1).data];
  };
}

function luminance([red, green, blue]) {
  const linear = (value) => {
    const share = value / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

// the colour an element lays under its words, itself or by its ::before (a band from side to side), or null
function solidColour(element, read) {
  for (const pseudo of [null, '::before']) {
    const style = getComputedStyle(element, pseudo);
    if (pseudo && (style.content === 'none' || style.position !== 'absolute')) continue;
    const colour = read(style.backgroundColor);
    if (colour[3] > 250) return colour;
  }
  return null;
}

function liesOnPicture(element, box, pictures) {
  return pictures.some(([picture, rect]) =>
    element.contains(picture) && rect.left < box.right - 2 && rect.right > box.left + 2 &&
    rect.top < box.bottom - 2 && rect.bottom > box.top + 2
  );
}

// the nearest colour behind the words; null when a picture is there first
function groundUnder(element, pictures, read) {
  const box = element.getBoundingClientRect();
  for (let under = element; under; under = under.parentElement) {
    const colour = solidColour(under, read);
    if (colour) return colour;
    if (liesOnPicture(under, box, pictures)) return null;
  }
  return [255, 255, 255, 255];
}

// the words and their contrast when they are too faint to read, or null
function faintWords(text, pictures, read) {
  const element = text.parentElement;
  if (!text.textContent.trim() || !element.checkVisibility({ visibilityProperty: true })) return null;
  const box = element.getBoundingClientRect();
  if (box.width < 3 || box.height < 3) return null;
  const ground = groundUnder(element, pictures, read);
  if (!ground) return null;
  const style = getComputedStyle(element);
  const ink = luminance(read(style.color));
  const behind = luminance(ground);
  const ratio = (Math.max(ink, behind) + 0.05) / (Math.min(ink, behind) + 0.05);
  const size = parseFloat(style.fontSize);
  const large = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700);
  const least = large ? 3 : 4.5;
  return ratio < least ? `${text.textContent.trim().slice(0, 40)} ${ratio.toFixed(2)}` : null;
}

function faintIn(root) {
  const read = colourReader();
  const top = document.querySelector(root);
  const pictures = [...top.querySelectorAll('img')]
    .filter((picture) => picture.checkVisibility())
    .map((picture) => [picture, picture.getBoundingClientRect()]);
  const texts = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  const found = new Set();
  for (let text = texts.nextNode(); text; text = texts.nextNode()) {
    const faint = faintWords(text, pictures, read);
    if (faint) found.add(faint);
  }
  return [...found];
}

/**
 * The words under `root` that cannot be read: their colour too near what is behind them (a contrast under 4.5, or
 * under 3 for large ones). Words over a picture are not judged.
 */
export function faintText(page, root) {
  const parts = [faintIn, colourReader, luminance, solidColour, liesOnPicture, groundUnder, faintWords];
  return runInPage(page, parts, root);
}
