// SF-020 · the fields on a product, at 390 in both languages, on the page the Worker really answers with: the boxes the
// shop asks for, the letters counted as they are typed, and the price the size makes — the same sum the server makes.
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import worker from '../../storefront/worker.js';
import { browserShift } from './clock.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const shell = JSON.parse(readFileSync(root + 'tests/fixtures/shell-2026-12.json', 'utf8'));
const SITE = shell.site;

const TYPES = { css: 'text/css', js: 'text/javascript', woff2: 'font/woff2', svg: 'image/svg+xml' };
const FIELDS = [
  {
    id: 'name',
    kind: 'text',
    label: { ar: 'اكتب اسمك', en: 'Write your name' },
    note: '',
    required: true,
    least: 1,
    most: 10,
    parts: null,
    price: { kind: 'none', amount: 0, meter: 0 },
  },
  {
    id: 'size',
    kind: 'size',
    label: { ar: 'أضف الأبعاد', en: 'Add your size' },
    note: '',
    required: false,
    least: null,
    most: null,
    parts: {
      length: { label: { ar: 'الطول', en: 'Length' }, least: 1, most: 2000 },
      width: { label: { ar: 'العرض', en: 'Width' }, least: 1, most: 300 },
    },
    price: { kind: 'area', amount: 0, meter: 1235 },
  },
  {
    id: 'photo',
    kind: 'photos',
    label: { ar: 'صورك', en: 'Your photos' },
    note: '',
    required: false,
    least: 1,
    most: 5,
    parts: null,
    price: { kind: 'none', amount: 0, meter: 0 },
  },
];
const rows = readFileSync(root + 'tests/fixtures/urls-2026-12.txt', 'utf8').split('\n')
  .filter((line) => line.trim() && !line.startsWith('#'))
  .map((line) => {
    const [status, kind, lang, id, , path, to] = line.split('\t');
    return { status, kind, lang, id: Number(id) || null, path, guest: status === '302' ? to : null };
  });

/** The two addresses the fixture's tables carry for one product: the page reads the id from the row, not the URL. */
const PATH = Object.fromEntries(['ar', 'en'].map((lang) => {
  const row = rows.find((one) => one.kind === 'product' && one.lang === lang);
  return [lang, row.path];
}));

const ASSETS = {
  async fetch(request) {
    const file = root + 'storefront/public' + new URL(request.url).pathname;
    if (!existsSync(file)) return new Response('', { status: 404 });
    return new Response(readFileSync(file));
  },
};

/** The product the page draws: a lamp with its choices, and the fields this package asks for. */
function productOf(lang) {
  return {
    id: 900,
    lang,
    path: PATH[lang],
    other: PATH[lang === 'ar' ? 'en' : 'ar'],
    name: 'A lamp',
    sku: 'LAMP',
    choose: false,
    custom: false,
    one: false,
    stock: 'in',
    price: 2650,
    to: null,
    was: 3690,
    off: 28,
    images: [{ src: 'https://ibtekr.club/uploads/lamp.webp', set: '1050x1200 190x217', alt: null }],
    short: '<p>A lamp made by hand.</p>',
    html: '<p>The long words.</p>',
    options: [],
    variations: [],
    first: {},
    brand: { name: 'Lamsa', to: '/brand/lamsa/', image: null, set: null },
    store: { name: 'Ibtekr store', to: '/store/ibtekr/' },
    days: 5,
    up: [{ label: 'Decor', to: '/product-category/decor/' }],
    prev: null,
    next: null,
    reviews: { count: 0, average: 0, items: [] },
    fields: FIELDS,
    note: null,
    related: [],
    title: 'A lamp | Ibtekr club',
    description: 'A lamp made by hand.',
    index: true,
  };
}

/** The Worker asked for one address, with the catalogue answering as the test says. */
async function htmlOf(lang) {
  const read = async (name, args = {}) => {
    if (name === 'sf_links') return { rows, redirects: [] };
    if (name === 'sf_site') return { ...shell.menus[args.lang], icon: shell.icon };
    if (name === 'sf_product') return productOf(lang);
    if (name === 'sf_cards') return [];
    return null;
  };
  const answer = await worker.fetch(new Request(SITE + PATH[lang]), { SITE, ASSETS, read, TODAY: '2026-12-30' });
  return { status: answer.status, html: await answer.text() };
}

let server;
let base;
const pages = {};

test.beforeAll(async () => {
  for (const lang of ['ar', 'en']) pages[lang] = await htmlOf(lang);

  server = createServer((req, rsp) => {
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/_sf/') || path.startsWith('/media/')) {
      const file = root + 'storefront/public' + path;
      if (!existsSync(file)) {
        rsp.writeHead(404);
        rsp.end();
        return;
      }
      rsp.writeHead(200, { 'content-type': TYPES[path.split('.').pop()] || 'application/octet-stream' });
      rsp.end(readFileSync(file));
      return;
    }
    const lang = path.startsWith('/ar/') ? 'ar' : 'en';
    rsp.writeHead(pages[lang].status, { 'content-type': 'text/html; charset=utf-8' });
    rsp.end(pages[lang].html);
  });
  await new Promise((ok) => server.listen(0, ok));
  base = 'http://localhost:' + server.address().port;
});

test.afterAll(() => server?.close());

test('20.1 · the fields are drawn at 390, and the size moves the price as it is typed', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const lang of ['ar', 'en']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await browserShift(page);
    await page.goto(base + PATH[lang]);
    await page.evaluate(() => document.fonts.ready);
    const box = page.locator('[data-sf-slot="fields"] [data-sf-fields]');
    await expect(box, lang).toHaveCount(1);
    const label = lang === 'ar' ? 'اكتب اسمك' : 'Write your name';
    await expect(page.locator('[data-sf-field="name"] .sf-label')).toContainText(label);
    await expect(page.locator('[data-sf-field="size"] [data-sf-part="length"]')).toHaveCount(1);
    await page.fill('[data-sf-field="name"] .sf-in', 'سلمى');
    await expect(page.locator('[data-sf-field="name"] [data-sf-letters]')).toHaveText('4 / 10');
    await page.fill('[data-sf-field="size"] [data-sf-part="length"]', '100');
    await page.fill('[data-sf-field="size"] [data-sf-part="width"]', '150');
    await expect(page.locator('[data-sf-field-price]')).toContainText('1.00 × 1.50');
    await expect(page.locator('[data-sf-field-price]')).toContainText('1,853');
    // the guarantee lines: one drawn icon each, and no tofu — a fallback glyph would show as a replacement char
    const trust = page.locator('[data-sf-trust] li');
    await expect(trust, lang).toHaveCount(3);
    for (const line of await trust.all()) {
      await expect(line.locator('svg')).toHaveCount(1);
      expect((await line.locator('svg').innerHTML()).length, lang).toBeGreaterThan(20);
      expect(await line.textContent(), lang).not.toContain('\uFFFD');
    }
    // the same number on the size line and on the bar the customer is about to press
    const sizeSaid = (await page.locator('[data-sf-field-price]').textContent()).split('=').pop().trim();
    const barSaid = (await page.locator('.sf-bar-price').textContent()).trim();
    expect(barSaid, lang).toBe(sizeSaid);
    expect(errors, lang).toEqual([]);
    await page.locator('[data-sf-field-price]').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/downloads/sf020-fields-${lang}.png` });
  }
});

test("20.8 · a photo that carries the camera's own data goes up without it", async ({ page }) => {
  const uploads = [];
  await page.route('**/api', async (route) => {
    const action = route.request().headers()['x-store-action'];
    const body = action === 'photo_start'
      ? { ok: true, id: '11111111-1111-1111-1111-111111111111', token: 'T'.repeat(43), url: `${base}/upload/one` }
      : { ok: true };
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  });
  await page.route('**/upload/one', async (route) => {
    uploads.push(route.request().postDataBuffer());
    await route.fulfill({ status: 200, body: '' });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await browserShift(page);
  await page.goto(base + PATH.ar);
  await page.evaluate(() => document.fonts.ready);
  // a JPEG the page can decode, with the camera's own APP1 segment in front of it
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2000;
    canvas.height = 1000;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#c39e57';
    ctx.fillRect(0, 0, 2000, 1000);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a]; // «Exif\0\0» and a big-endian header
    const segment = new Uint8Array([0xff, 0xe1, 0, exif.length + 2, ...exif]);
    const withExif = new Uint8Array(bytes.length + segment.length);
    withExif.set(bytes.subarray(0, 2), 0);
    withExif.set(segment, 2);
    withExif.set(bytes.subarray(2), 2 + segment.length);
    const file = new File([withExif], 'camera.jpg', { type: 'image/jpeg' });
    const input = document.querySelector('[data-sf-photo-input]');
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('[data-sf-photo-list] [data-state="ready"]')).toHaveCount(1, { timeout: 20000 });
  expect(uploads.length, 'one upload').toBe(1);
  const text = Buffer.from(uploads[0]).toString('latin1');
  expect(text.includes('Exif'), "the camera's own segment is gone").toBe(false);
});

test('20.9 · the network drops mid-upload: the tile says so, «جرّب تاني» finishes it', async ({ page }) => {
  let up = 0;
  let broken = true;
  await page.route('**/api', async (route) => {
    const action = route.request().headers()['x-store-action'];
    const body = action === 'photo_start'
      ? { ok: true, id: '22222222-2222-2222-2222-222222222222', token: 'U'.repeat(43), url: `${base}/upload/two` }
      : { ok: true };
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  });
  await page.route('**/upload/two', async (route) => {
    up += 1;
    if (broken) await route.abort('connectionreset');
    else await route.fulfill({ status: 200, body: '' });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await browserShift(page);
  await page.goto(base + PATH.ar);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 1200;
    canvas.getContext('2d').fillRect(0, 0, 1200, 1200);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    const input = document.querySelector('[data-sf-photo-input]');
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'a.jpg', { type: 'image/jpeg' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const tile = page.locator('[data-sf-photo-list] li');
  await expect(tile).toHaveCount(1);
  await expect(tile).toHaveAttribute('data-state', 'failed', { timeout: 15000 });
  broken = false;
  await tile.locator('button').click();
  await expect(tile).toHaveAttribute('data-state', 'ready', { timeout: 15000 });
  expect(up, 'two tries').toBeGreaterThanOrEqual(2);
});

test('20.9 · the cart takes no line until the photos are done, then it carries their names', async ({ page }) => {
  await page.route('**/api', async (route) => {
    const action = route.request().headers()['x-store-action'];
    const body = action === 'photo_start'
      ? { ok: true, id: '33333333-3333-3333-3333-333333333333', token: 'V'.repeat(43), url: `${base}/upload/three` }
      : { ok: true };
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await browserShift(page);
  await page.goto(base + PATH.ar);
  await page.evaluate(() => document.fonts.ready);
  await page.fill('[data-sf-field="name"] .sf-in', 'سلمى');
  // the photo starts and is held at the door: a press now says why and the cart keeps nothing
  let release;
  const held = new Promise((ok) => {
    release = ok;
  });
  await page.route('**/upload/three', async (route) => {
    await held;
    await route.fulfill({ status: 200, body: '' });
  });
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 900;
    canvas.getContext('2d').fillRect(0, 0, 900, 900);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
    const input = document.querySelector('[data-sf-photo-input]');
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], 'b.jpg', { type: 'image/jpeg' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('[data-sf-photo-list] li[data-state="sending"]')).toHaveCount(1);
  await page.click('[data-sf-add]');
  await expect(page.locator('[data-sf-buy-msg]')).not.toBeEmpty();
  expect(await page.evaluate(() => localStorage.getItem('sf:cart')), 'nothing in the cart').toBe(null);
  release();
  await expect(page.locator('[data-sf-photo-list] [data-token]')).toHaveCount(1, { timeout: 20000 });
  await page.click('[data-sf-add]');
  const cart = JSON.parse(await page.evaluate(() => localStorage.getItem('sf:cart')) || '[]');
  expect(cart.length, 'one line').toBe(1);
  expect(JSON.stringify(cart[0]), "the photo's name is on the line").toContain('33333333-3333-3333-3333-333333333333');
});
