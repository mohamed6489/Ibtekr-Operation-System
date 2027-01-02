// Every piece a page of the shop draws has its clothes on that page. A card looks the same on the home page, in a list
// and under a product: the sheet it is dressed by comes with it, and no button or field is the browser's own grey one.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import * as tables from '../../storefront/ui/assets.js';
import { serve } from '../../tools/storefront/serve.mjs';

const FOLDER = new URL('../../storefront/src/css/', import.meta.url);
const ENGLISH = [
  '/',
  '/shop/',
  '/product/1-bar-stool-2/',
  '/cart/',
  '/checkout/',
  '/login/',
  '/my-account/',
  '/track/',
];
const PAGES = [...ENGLISH, '/wishlist/', '/blog/', '/about-us/', '/?s=lamp', '/no-such-page/'];
const ARABIC = ['/ar/', '/ar/shop/', '/ar/cart/', '/ar/checkout/', '/ar/my-account/', '/ar/blog/'];
const GREY = ['rgb(239, 239, 239)', 'rgb(118, 118, 118)']; // a browser's button, and the line around a browser's field

/** Which sheets speak of each class: { 'sf-card': ['home.css', …] }. */
function speakers() {
  const of = new Map();
  for (const name of readdirSync(FOLDER).filter((one) => one.endsWith('.css'))) {
    const text = readFileSync(new URL(name, FOLDER), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const hit of text.matchAll(/\.(sf-[\w-]+)/g)) of.set(hit[1], new Set([...(of.get(hit[1]) ?? []), name]));
  }
  return of;
}

const SPEAKERS = speakers();

/**
 * The parts a page is dressed in. Joined into two files, they are named by the tables of ui/assets.js (D9: EVERY for
 * all pages, SHEETS for each kind); while every part is a file of its own, they are the files the page asked for.
 */
function partsOf(kind, files) {
  const { EVERY, SHEETS } = tables;
  return EVERY && SHEETS ? [...EVERY, ...(SHEETS[kind] ?? [])].map((part) => `${part}.css`) : files;
}

let site;
test.beforeAll(async () => {
  site = await serve(0);
});
test.afterAll(() => site?.close?.());

/** What is on the page with nothing on: a class whose sheet did not come, and a piece in the browser's grey. */
const bare = (page) =>
  page.evaluate((greys) => {
    const inView = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .map((one) => one.href.split('/').pop().replace(/\.[0-9a-f]{6,}\.css$/, '.css'));
    const classes = [...new Set([...document.querySelectorAll('body [class]')].flatMap((el) => [...el.classList]))];
    const grey = [...document.querySelectorAll('button, input:not([type="hidden"]), select, textarea')].filter(inView)
      .filter((el) => {
        const { backgroundColor, borderTopColor, borderTopStyle } = getComputedStyle(el);
        return backgroundColor === greys[0] || (borderTopColor === greys[1] && borderTopStyle === 'inset');
      })
      .map((el) => (el.getAttribute('aria-label') || el.innerText || el.name || el.className).trim().slice(0, 30));
    const [, kind] = /\bsf-kind-([\w-]+)/.exec(document.body.className) ?? [];
    return { kind, sheets, classes, grey: [...new Set(grey)] };
  }, GREY);

for (const path of [...PAGES, ...ARABIC]) {
  for (const width of [390, 1440]) {
    test(`${path} at ${width}: every piece is dressed`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`http://localhost:${site.port}${path}`);
      const { kind, sheets, classes, grey } = await bare(page);
      const parts = partsOf(kind, sheets);
      const isBare = (one) => SPEAKERS.has(one) && ![...SPEAKERS.get(one)].some((each) => parts.includes(each));
      const without = classes.filter(isBare);
      expect.soft(without, 'classes whose sheet this page did not ask for').toEqual([]);
      expect.soft(grey, 'pieces in the clothes of the browser').toEqual([]);
    });
  }
}
