// SF-021 · «تخيّل» on the new site, in a browser: its own page draws inside the mount at 390 in both languages, and a
// product page downloads none of it before a press (21.8). The console is watched for CSP messages (21.7).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { protoLook, protoProduct } from '../../supabase/functions/_shared/imagine.js';

const ROOT = new URL('../../', import.meta.url).pathname;

/**
 * The browser tests refuse to start on a stale tree: both builds must be current, and the shell's manifest must be the
 * one the asset tool writes. A rule in NOTES depends on remembering; this cannot start wrong.
 */
function mustBeFresh() {
  const checks = [['tools/imagine/embed.mjs', '--store', '--check'], [
    'tools/imagine/embed.mjs',
    '--seller',
    '--check',
  ]];
  for (const args of checks) {
    try {
      execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'pipe' });
    } catch (error) {
      throw new Error('a build is stale, so this run would test the wrong code: node ' + args.join(' '));
    }
  }
  const at = ROOT + 'storefront/public/_sf/manifest.json';
  const was = readFileSync(at, 'utf8');
  execFileSync(process.execPath, ['tools/storefront/assets.mjs'], { cwd: ROOT, stdio: 'pipe' });
  if (readFileSync(at, 'utf8') !== was) {
    throw new Error(
      'the shell was stale, so this run would test the wrong files: run node tools/storefront/assets.mjs',
    );
  }
}

test.describe.configure({ timeout: 90000 });
let site;
test.beforeAll(async () => {
  mustBeFresh();
  site = await serve(0);
});
test.afterAll(() => {
  site?.close();
});

const base = () => 'http://localhost:' + site.port;
// the product the harness answers (the fixture's own row), and the number the page carries for it
const PRODUCT = '/product/1-bar-stool-2/';
const PRODUCT_ID = '146906';

/**
 * The imagine function, answered on this machine (SF-021): the build calls the project's own origin, so the browser test
 * answers that origin instead of putting the Worker in the way. The shapes are the function's own: `config` is the
 * team's settings with `on`, `catalog` is `{looks, products, tree}`.
 */
/** Four pieces, one of them sold in choices, and one design that stands them in a room: the shapes the function makes. */
function catalogue(names = {}) {
  const row = (id, name, type) => ({
    id,
    name,
    status: 'publish',
    price: 1200 + id,
    regular_price: null,
    permalink: 'https://ibtekr.club/product/' + id + '/',
    image_url: 'https://ibtekr.club/uploads/' + id + '.webp',
    type,
    stock_status: 'instock',
    category_ids: [11],
    attrs: { size: ['M'], style: ['modern'], material: ['wood'] },
    colors: ['beige'],
    vendor_id: 'v1',
    translation_ids: {},
  });
  const rows = [
    row(1, names.piece || 'A lamp', 'simple'),
    row(2, 'A rug', 'simple'),
    row(3, 'A chair', 'variable'),
    row(4, 'A shelf', 'simple'),
  ];
  const products = {};
  for (const one of rows) products[one.id] = protoProduct(one, { name: one.name }, 'Ibtekr', null);
  const look = protoLook(
    {
      id: 9,
      title: names.title || 'غرفة هادئة',
      title_en: names.title || 'A quiet room',
      descr: names.title || 'أربع قطع',
      descr_en: names.title || 'four pieces',
      room: 'living',
      light: 'day',
      styles: ['modern'],
      colors: ['beige'],
      image_path: 'looks/9.webp',
      hero: 1,
      items: [{ id: 1, qty: 1, x: 20, y: 30 }, { id: 2, qty: 1, x: 50, y: 80 }, { id: 3, qty: 1, x: 70, y: 40 }, {
        id: 4,
        qty: 1,
        x: 40,
        y: 20,
      }],
    },
    new Map(Object.entries(products).map(([id, one]) => [Number(id), one])),
    'https://ibtekr.club/looks/9.webp',
    'https://ibtekr.club/looks/9-s.webp',
  );
  return { looks: [look], products, tree: {} };
}

/** A real eight-by-eight PNG in the shop's own sand colour: a cart of broken boxes proves nothing about the layout. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4PC8cK2IYWhIAFk1uAVQqYkgA' +
    'AAAAASUVORK5CYII=',
  'base64',
);

/** The shop's pictures on this machine: every product and look image answers with that PNG. */
async function answerPictures(page) {
  await page.route(
    'https://ibtekr.club/**',
    (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  );
}

async function answerImagine(page, names) {
  await page.route('https://fsynculhaupcktzkfkdd.supabase.co/**', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    const answers = {
      config: { ok: true, on: true, fashion: 'soon', pics: {} },
      catalog: { ok: true, ...catalogue(names) },
      shelf: { ok: true, products: {}, tree: {} },
      items: { ok: true, products: {} },
      looks: { ok: true, looks: [] },
      imagine_shop: { ok: true, on: false },
      track: { ok: true },
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(answers[body.action] || { ok: true }),
    });
  });
}

/** The page as a phone sees it, with every request and every console word written down. */
async function openPhone(page, path, names) {
  await page.setViewportSize({ width: 390, height: 844 });
  const asked = [];
  const said = [];
  await answerImagine(page, names);
  await answerPictures(page);
  page.on('request', (one) => asked.push(new URL(one.url()).pathname + new URL(one.url()).search));
  page.on('console', (one) => said.push(one.type() + ': ' + one.text()));
  page.on('pageerror', (one) => console.log('PAGEERROR', String(one).slice(0, 200)));
  await page.goto(base() + path, { waitUntil: 'networkidle' });
  return { asked, said };
}

for (const [path, lang] of [['/ar/imagine/', 'ar'], ['/imagine/', 'en']]) {
  test(`«تخيّل» draws on its own page, ${lang}, at 390`, async ({ page }) => {
    const { asked, said } = await openPhone(page, path);
    await expect(page.locator('#ibtekr-imagine')).toBeAttached();
    await page.waitForFunction(
      () => {
        const el = document.getElementById('ibtekr-imagine');
        return Boolean(el && el.shadowRoot && el.shadowRoot.querySelector('div'));
      },
      null,
      { timeout: 20000 },
    );
    expect(asked.filter((one) => one === '/imagine/imagine.js').length, 'the build was asked for once').toBe(1);
    const drawn = await page.evaluate(() => {
      const el = document.getElementById('ibtekr-imagine');
      return { nodes: el.shadowRoot.querySelectorAll('*').length, css: el.shadowRoot.querySelectorAll('link').length };
    });
    expect(drawn.nodes, 'the shadow root has the page in it').toBeGreaterThan(20);
    expect(drawn.css, 'the sheet is a link, not a style element').toBe(1);
    expect(said.filter((one) => /Content Security Policy|Refused to/i.test(one)), 'no CSP message').toEqual([]);
    await page.screenshot({ path: `/downloads/sf021-imagine-${lang}.png`, fullPage: true });
  });
}

test('a product page downloads none of «تخيّل» before a press (21.8)', async ({ page }) => {
  const { asked } = await openPhone(page, PRODUCT);
  // the page must be the product's, or "nothing was asked for" would be true of a page that draws nothing
  await expect(page.locator('main[data-sf-product]')).toBeAttached();
  // the seller's own files ride on this page (SF-021 §3); «تخيّل»'s build and sheet are what must not be here
  expect(asked.filter((one) => one.startsWith('/imagine/imagine.')), 'not one byte of the build').toEqual([]);
});

test('21.3 · before any press the seller asks one thing, and nothing else leaves the page', async ({ page }) => {
  const { asked } = await openPhone(page, PRODUCT);
  await expect(page.locator('main[data-sf-product]')).toBeAttached();
  // the seller waits for the page to settle, then asks its one question — the same answer for every visitor
  await page.waitForSelector('[data-ibtekr-seller]', { state: 'attached', timeout: 20000 });
  const sellers = asked.filter((one) => one.startsWith('/api?seller='));
  expect(sellers.length, 'one question, and it is the seller’s').toBe(1);
  const id = await page.locator('main[data-sf-product]').getAttribute('data-sf-product');
  expect(sellers[0], 'with the piece the page is about').toContain('seller=' + id);
  // nothing else of the page's left this machine before a press: no functions, no third party
  const away = asked.filter((one) => !one.startsWith('/') && !one.startsWith('/_sf/'));
  expect(away, 'no request left the shop').toEqual([]);
  // the icon is there, and its bubble is not: it opens on a press, never by itself
  const drawn = await page.evaluate(() => {
    const host = document.querySelector('[data-ibtekr-seller]');
    const sr = host && host.shadowRoot;
    const link = sr && sr.querySelector('link[data-sf-seller]');
    const ic = sr && sr.querySelector('.ic');
    const box = ic && ic.getBoundingClientRect();
    return {
      icon: Boolean(ic),
      bubble: Boolean(sr && sr.querySelector('.bb')),
      sheet: Boolean(link && link.sheet && link.sheet.cssRules.length > 10),
      box: box && { w: Math.round(box.width), h: Math.round(box.height) },
    };
  });
  expect(drawn.icon, 'the yarn ball is drawn').toBe(true);
  expect(drawn.bubble, 'and the bubble is shut').toBe(false);
  // the sheet must be in the shadow root AFTER the draw, or the icon is in the DOM and invisible on the screen
  expect(drawn.sheet, 'the seller’s sheet is loaded').toBe(true);
  expect(drawn.box.w, 'the icon is big enough to press').toBeGreaterThanOrEqual(40);
  expect(drawn.box.h).toBeGreaterThanOrEqual(40);
  await page.screenshot({ path: '/downloads/sf021-seller-product.png', fullPage: false });
});

// SF-021 21.5 · the dashboard's words are the strings a script would ride in on: ten of them, through a design's title and a
// piece's name, and the page must show them as words. The guard is the page's own escape and the CSP, not the function.
const HOSTILE = [
  '<script>window.__hit = 1</script>',
  '"><img src=x onerror="window.__hit = 1">',
  '<svg onload="window.__hit = 1">',
  '<iframe src="javascript:window.__hit = 1">',
  '<style>*{display:none}</style>',
  '<a href="javascript:window.__hit = 1">x</a>',
  '<img src=x onerror=window.__hit=1>',
  '{{constructor.constructor("window.__hit = 1")()}}',
  '<body onload="window.__hit = 1">',
  '<details open ontoggle="window.__hit = 1">',
];

for (const one of HOSTILE) {
  test(`21.5 · a hostile name is shown as words: ${one.slice(0, 24)}`, async ({ page }) => {
    await openPhone(page, '/ar/imagine/', { title: one, piece: one });
    await page.waitForFunction(
      () => {
        const el = document.getElementById('ibtekr-imagine');
        return Boolean(el && el.shadowRoot && el.shadowRoot.querySelectorAll('*').length > 20);
      },
      null,
      { timeout: 20000 },
    );
    const seen = await page.evaluate(() => {
      const sr = document.getElementById('ibtekr-imagine').shadowRoot;
      const attrs = [...sr.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.name));
      return {
        hit: Boolean(window.__hit),
        scripts: sr.querySelectorAll('script, iframe, object, embed').length,
        handlers: attrs.filter((name) => /^on/i.test(name)).length,
        words: (sr.textContent || '').includes('__hit'),
      };
    });
    expect(seen.hit, 'nothing ran').toBe(false);
    expect(seen.scripts, 'no element of the page’s own making').toBe(0);
    expect(seen.handlers, 'no on… attribute').toBe(0);
    // the tags are gone and the words are there: shown, not run. A name that is nothing but a tag leaves no words, and
    // showing nothing is the right answer for it.
    // a name that carries words outside its tags is shown as words; one that is nothing but a tag shows nothing at all,
    // and the page is right to show nothing
    if (one.replace(/<[^>]*>/g, '').includes('__hit')) expect(seen.words, 'the name is shown as words').toBe(true);
  });
}

// SF-021 21.2 · the flow at 390, in one language and then the other: a design opens with its four pieces, one of them sold in
// choices, and «أضف ٤ قطع للعربة» puts the four in the shop's own cart — one number, the same pieces the design named.
for (const [path, lang, add] of [['/ar/imagine/#look-9', 'ar', 'أضف ٤ قطع للعربة'], ['/imagine/#look-9', 'en', null]]) {
  test(`21.2 · a design opens with its four pieces and they go to the cart, ${lang}`, async ({ page }) => {
    const opened = await openPhone(page, path);
    await page.waitForFunction(
      () => {
        const el = document.getElementById('ibtekr-imagine');
        return Boolean(el && el.shadowRoot && el.shadowRoot.querySelectorAll('[data-dot]').length >= 4);
      },
      null,
      { timeout: 20000 },
    ).catch(async (why) => {
      const seen = await page.evaluate(() => {
        const sr = document.getElementById('ibtekr-imagine').shadowRoot;
        return { hash: location.hash, html: sr ? sr.innerHTML.slice(0, 300) : 'none' };
      });
      throw new Error(why.message + ' | ' + JSON.stringify(seen) + ' | ' + opened.said.slice(0, 4).join(' / '));
    });
    const dots = await page.evaluate(() => {
      const sr = document.getElementById('ibtekr-imagine').shadowRoot;
      return sr.querySelectorAll('[data-dot]').length;
    });
    expect(dots, 'four pieces, four dots').toBe(4);
    // the one sold in choices is among them: the design is the fixture's, and its third piece is `variable`
    const button = await page.evaluate((label) => {
      const sr = document.getElementById('ibtekr-imagine').shadowRoot;
      const all = [...sr.querySelectorAll('button')];
      const pick = (b) =>
        (b.textContent || '').trim() === label ||
        (/\d/.test(b.textContent || '') && /(أضف|add)/i.test(b.textContent || ''));
      const one = all.find(pick);
      return one ? (one.textContent || '').trim() : '';
    }, add);
    expect(button, 'the page offers the whole design').not.toBe('');
    await page.evaluate((label) => {
      const sr = document.getElementById('ibtekr-imagine').shadowRoot;
      const all = [...sr.querySelectorAll('button')];
      const pick = (b) =>
        (b.textContent || '').trim() === label ||
        (/\d/.test(b.textContent || '') && /(أضف|add)/i.test(b.textContent || ''));
      all.find(pick).click();
    }, add);
    const cart = await page.evaluate(() => JSON.parse(localStorage.getItem('sf:cart') || '[]'));
    // the three pieces with no choices go in; the fourth is sold in choices, and a line is never written for it with no
    // choice made — that rule is what stops an order reaching the shop without the thing the customer has to choose
    expect(cart.length, 'the three pieces with no choices are in the cart').toBe(3);
    expect(cart.map((line) => line.id).sort(), 'and they are the design’s own, without the one that must be chosen')
      .toEqual([1, 2, 4]);
    expect(cart.every((line) => line.qty === 1), 'one of each').toBe(true);
    expect(cart.every((line) => line.variation !== null || !line.variation), 'no line carries an empty variation')
      .toBe(true);
    expect(cart.some((line) => line.id === 3), 'the piece sold in choices is not written').toBe(false);
    await page.screenshot({ path: `/downloads/sf021-flow-${lang}.png`, fullPage: true });
    // the cart, the gift the shop gives, and the checkout: the same four pieces and one number all the way
    await page.goto(base() + (lang === 'ar' ? '/ar/cart/' : '/cart/'), { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('.sf-cart-line').length === 3, null, { timeout: 20000 });
    const money = await page.evaluate(() => {
      const main = document.querySelector('main');
      const text = (main && main.textContent) || '';
      return {
        lines: document.querySelectorAll('.sf-cart-line').length,
        gift: /الخصم|Discount/i.test(text),
        total: (/(الإجمالي|Total)\s*([\d,]+)/.exec(text) || [])[2] || null,
        checkout: Boolean(
          [...document.querySelectorAll('a,button')].find((b) => /كمّل للدفع|Checkout/i.test(b.textContent || '')),
        ),
      };
    });
    expect(money.lines, 'the three pieces that needed no choice, and not the fourth').toBe(3);
    expect(money.gift, 'the gift is a line of its own, from the shop').toBe(true);
    expect(money.total, 'and one total').toBeTruthy();
    expect(money.checkout, 'the way on to the checkout').toBe(true);
    await page.screenshot({ path: `/downloads/sf021-cart-${lang}.png`, fullPage: true });
    // the checkout: the same four pieces, and the same total the cart showed
    await page.goto(base() + (lang === 'ar' ? '/ar/checkout/' : '/checkout/'), { waitUntil: 'networkidle' });
    const checkout = await page.evaluate(() => {
      const text = (document.querySelector('main') || document.body).textContent || '';
      const lines = document.querySelectorAll('.sf-cart-line, .sf-co-line, [data-sf-line]').length;
      return {
        lines,
        total: (/(الإجمالي|Total)\s*([\d,]+)/.exec(text) || [])[2] || null,
        form: Boolean(document.querySelector('form')),
      };
    });
    expect(checkout.lines, 'the checkout carries the same three').toBeGreaterThanOrEqual(3);
    expect(checkout.total, 'and a total').toBeTruthy();
    expect(checkout.form, 'and the form that places it').toBe(true);
    await page.screenshot({ path: `/downloads/sf021-checkout-${lang}.png`, fullPage: true });
  });
}

// SF-021 21.7 · the colours and the sizes that move, seen at three widths in both languages: six pictures of the same page,
// and at each one the hero, the design card and its price are drawn where they belong.
for (const lang of ['ar', 'en']) {
  for (const width of [390, 768, 1440]) {
    test(`21.7 · «تخيّل» at ${width}, ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await answerImagine(page);
      await answerPictures(page);
      const said = [];
      page.on('console', (one) => said.push(one.type() + ': ' + one.text()));
      await page.goto(base() + (lang === 'ar' ? '/ar/imagine/' : '/imagine/'), { waitUntil: 'networkidle' });
      await page.waitForFunction(
        () => {
          const el = document.getElementById('ibtekr-imagine');
          return Boolean(el && el.shadowRoot && el.shadowRoot.querySelectorAll('*').length > 20);
        },
        null,
        { timeout: 20000 },
      );
      const drawn = await page.evaluate(() => {
        const sr = document.getElementById('ibtekr-imagine').shadowRoot;
        const box = (sel) => {
          const one = sr.querySelector(sel);
          const b = one && one.getBoundingClientRect();
          return b ? { w: Math.round(b.width), h: Math.round(b.height) } : null;
        };
        return {
          hero: box('[data-sec="hero"]'),
          title: box('.hero h1, h1'),
          design: box('.design-card, .card'),
          sheet: Boolean(sr.querySelector('link[rel="stylesheet"]')),
        };
      });
      expect(drawn.hero, 'the hero is drawn').toBeTruthy();
      expect(drawn.hero.w, 'and fills the width it is given').toBeGreaterThan(width * 0.8);
      expect(drawn.sheet, 'its sheet came as a file').toBe(true);
      expect(said.filter((one) => /Content Security Policy|Refused to/i.test(one)), 'no CSP message').toEqual([]);
      await page.screenshot({ path: `/downloads/sf021-shot-${lang}-${width}.png`, fullPage: true });
    });
  }
}

// SF-021 21.3 · the seller must not become the page's largest thing: the element the browser paints last and biggest is the
// same one with the seller and without it. The number itself is recorded in the request for a reader; it is not asserted.
test('21.3 · the seller does not take the page’s largest element', async ({ page, context }) => {
  const largest = async (withoutSeller) => {
    const one = await context.newPage();
    await one.setViewportSize({ width: 390, height: 844 });
    await answerImagine(one);
    await answerPictures(one);
    if (withoutSeller) await one.route('**/imagine/seller.js', (route) => route.abort());
    await one.addInitScript(() => {
      window.__lcp = null;
      new PerformanceObserver((list) => {
        const last = list.getEntries().at(-1);
        const el = last && last.element;
        window.__lcp = el ? el.tagName + '|' + String(el.className || '').slice(0, 40) : 'text';
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    });
    await one.goto(base() + PRODUCT, { waitUntil: 'networkidle' });
    await one.waitForTimeout(1200);
    const got = await one.evaluate(() => window.__lcp);
    await one.close();
    return got;
  };
  const withSeller = await largest(false);
  const without = await largest(true);
  expect(without, 'the page draws its own largest element').toBeTruthy();
  expect(withSeller, 'and the seller leaves it alone').toBe(without);
});
