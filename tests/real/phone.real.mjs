// A customer buys from a phone, in a browser, on the real shop (`npm run real`): what the other journeys prove at the
// doors, this one proves with a finger. One purchase in each language: a product with choices, a plain one, the cart,
// the checkout, the thanks page — and the order is in the system with the sum the customer read.
// The handles of HANDLE are the page's promise to this test: they stay when a page is rewritten.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

import { realShop } from '../../tools/storefront/real/shop.mjs';
import { one, quiet } from './behind.mjs';

const KEPT = '/opt/pw-browsers/chromium'; // the browser of the cloud sessions; everywhere else Playwright's own
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Africa/Cairo' };
const SOON = { timeout: 3000 };
const LATER = { timeout: 8000 };
const PATIENT = 3200; // a person is never faster than three seconds over a form (contract §3.2)
const HANDLE = {
  add: '[data-sf-add]',
  choices: '[data-sf-choose]',
  go: '[data-sf-go]',
  state: 'select[name="state"]',
  terms: 'input[type="checkbox"][name="terms"]',
};
const WORDS = {
  en: {
    home: '/',
    vase: 'product/vase/',
    lamp: 'product/lamp/',
    picks: ['Beige', 'Large'],
    phone: '01012345678',
    thanks: /Thank you Salma/,
  },
  ar: {
    home: '/ar/',
    vase: 'product/vase-ar/',
    lamp: 'product/lamp-ar/',
    picks: ['بيج', 'كبير'],
    phone: '٠١٠١٢٣٤٥٦٧٩',
    thanks: /Salma/,
  },
};

let shop, browser;
before(async () => {
  const launched = chromium.launch(existsSync(KEPT) ? { executablePath: KEPT } : {});
  [shop, browser] = await Promise.all([realShop(), launched]);
});
after(async () => {
  await browser?.close();
  await shop?.close();
});

/** What a page complains about while a person uses it: an error, a blocked file, an answer that is not one. */
function listen(page) {
  const wrong = new Set();
  page.on('pageerror', (error) => wrong.add(error.message));
  page.on('console', (line) => /Content Security Policy/.test(line.text()) && wrong.add(line.text().slice(0, 140)));
  page.on('response', (answer) => {
    const path = answer.url().replace(shop.url, '');
    if (path.startsWith('/') && answer.status() >= 400 && path !== '/api/me') wrong.add(`${answer.status()} ${path}`);
  });
  return wrong;
}

/** A phone on the shop, in one language. Nothing outside the shop is opened. */
async function phone({ home }) {
  const page = await (await browser.newContext(PHONE)).newPage();
  const wrong = listen(page);
  await page.route((url) => !url.href.startsWith(shop.url), (route) => route.abort());
  return {
    page,
    wrong,
    open: (path) => page.goto(shop.url + home + path, { waitUntil: 'load' }),
    main: () => page.locator('main').innerText(),
    press: (handle) => page.locator(handle).first().click(SOON),
  };
}

/** The product with choices, then the plain one, both in the cart. */
async function choose({ page, open, main, press }, words) {
  await open(words.vase);
  for (const pick of words.picks) {
    await page.locator(HANDLE.choices).getByText(pick, { exact: true }).click(SOON);
  }
  assert.match(await main(), /\b900\b/, 'the price of the chosen pair is not on the page');
  await press(HANDLE.add);
  await open(words.lamp);
  await press(HANDLE.add);
  await open('cart/');
  await page.getByText(/1,350/).first().waitFor(LATER);
}

/** The checkout, filled the way a person fills it, and pressed. */
async function pay({ page, open, press }, words) {
  await open('checkout/');
  const write = (name, value) => page.locator(`input[name="${name}"]:visible`).fill(value, SOON);
  await write('name', 'Salma Adel');
  await write('phone', words.phone);
  await page.locator(HANDLE.state).locator('visible=true').selectOption('EG-01');
  await write('street', '12 Trial street, third floor');
  await page.locator(HANDLE.terms).check(SOON);
  await page.locator(HANDLE.go).getByText(/1,500/).waitFor(LATER); // the button says what will be agreed to
  await page.waitForFunction((open) => performance.now() > open, PATIENT);
  await press(HANDLE.go);
  await page.getByText(words.thanks).first().waitFor(LATER);
}

for (const [lang, words] of Object.entries(WORDS)) {
  test(`P · a customer buys from a phone, ${lang} (009 011 016–018 034)`, { timeout: 40000 }, async () => {
    const on = await phone(words);
    await on.open('');
    await choose(on, words);
    await pay(on, words);
    const last = 'select number, total::int as total from public.orders order by placed_at desc limit 1';
    const order = await one(shop, last);
    const read = await on.main();
    assert.equal(order.total, 1500);
    assert.ok(read.includes(String(order.number)) && /1,500/.test(read), 'the thanks page does not show the order');
    const strange = lang === 'en' && /.{0,20}[\u0600-\u06FF].{0,20}/.exec(read);
    assert.ok(!strange, `Arabic words on an English page: ${strange?.[0]}`);
    const cart = await on.page.evaluate(() => JSON.parse(localStorage.getItem('sf:cart') || '[]'));
    assert.deepEqual(cart, [], 'the cart is still full after the order');
    assert.deepEqual([...on.wrong], []);
    await on.page.context().close();
  });
}

test('R14 · nothing leaves, nothing personal is in a log, nothing is asked that is not there', () => quiet(shop));
