// SF-020 · 20.15 — the answers and the photo come back to the customer: a name, a size and a photo on the thanks
// page that confirms the order, and again on the account's order page. Every picture is a shop link, never a token.
import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { serve } from '../../tools/storefront/serve.mjs';
import { SECRET, wholeShop } from '../../tools/storefront/whole.mjs';
import { openOf } from '../../supabase/functions/_shared/store-code.js';
import { browserShift } from './clock.mjs';
import '../../supabase/functions/_shared/store-sign.js';

const DEVICE = 'D'.repeat(43);
const PHONE = '01012345099';
const KEY = '11111111-2222-4333-8444-555555555555';
/** A real eight-by-eight PNG in the shop's own sand colour: a transparent pixel would prove nothing on a screenshot. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4PC8cK2IYWhIAFk1uAVQqYkgA' +
    'AAAAASUVORK5CYII=',
  'base64',
);
test.describe.configure({ timeout: 90000 });
let site;
let shop;

test.beforeAll(async () => {
  site = await serve(0);
});
test.afterAll(() => {
  site?.close();
});
test.beforeEach(async () => {
  shop = await wholeShop();
});
test.afterEach(async () => {
  await shop?.close();
});

/** One request as the shop's Worker sends it: signed, with the browser's own id. */
async function call(action, body, { session = '' } = {}) {
  const raw = JSON.stringify(body);
  const one = {
    time: Math.floor(Date.now() / 1000),
    id: 'ans-' + Math.random().toString(16).slice(2, 10),
    action,
    ip: 'dev-1',
    session,
    device: DEVICE,
  };
  const sign = await globalThis.IBStoreSign.signOf(SECRET, { ...one, body: raw });
  const answer = await fetch(shop.url + '/api/' + action, {
    method: 'POST',
    headers: {
      origin: shop.url,
      'content-type': 'application/json',
      'x-store-action': action,
      'x-store-time': String(one.time),
      'x-store-id': one.id,
      'x-store-ip': one.ip,
      'x-store-session': session,
      'x-store-device': DEVICE,
      'x-store-sign': sign,
    },
    body: raw,
  });
  return { status: answer.status, body: await answer.json(), headers: answer.headers };
}

/** A live shop with a photos field on the lamp, and the three answers the customer will give. */
async function live() {
  await shop.db.query(
    'insert into public.shop_mode (one, live) values (true, true) ' +
      'on conflict (one) do update set live = true',
  );
  await shop.db.query(`insert into public.cs_channels (id, name, audience, kind, status)
    values ('wa1', 'shop line', 'customers', 'qr', 'connected')
    on conflict (id) do update set kind = 'qr', status = 'connected'`);
  for (
    const field of [
      { id: 'name', kind: 'text', en: 'Your name', ar: 'اسمك' },
      { id: 'size', kind: 'size', en: 'Your size', ar: 'مقاسك' },
      { id: 'photo', kind: 'photos', en: 'Your photos', ar: 'صورك' },
    ]
  ) {
    await shop.db.query(
      `insert into public.shop_fields (id, kind, is_on, products, label_en, label_ar, required)
      values ($1, $2, true, array[101], $3, $4, false)
      on conflict (id) do update set kind = excluded.kind, is_on = true, products = array[101],
        categories = null, label_en = excluded.label_en, label_ar = excluded.label_ar`,
      [field.id, field.kind, field.en, field.ar],
    );
  }
}

/** The order, placed the way the page places it: a photo first, then a sum, then the press. */
async function placeOrder() {
  await live();
  const start = await call('photo_start', {
    product: 101,
    field: 'photo',
    type: 'image/png',
    bytes: PNG.length,
    human: 'turnstile',
  });
  const row = await shop.db.query('select path from public.shop_uploads where id = $1', [start.body.id]);
  shop.files.set(row.rows[0].path, PNG);
  await call('photo_done', { id: start.body.id, token: start.body.token });
  const sent = await call('code_send', { phone: PHONE, lang: 'ar', human: 'turnstile' });
  const codes = await shop.db.query("select id, sealed from public.shop_codes where phone = $1 and state = 'waiting'", [
    PHONE,
  ]);
  const code = String((await openOf(SECRET + '-seal', codes.rows[0].id, codes.rows[0].sealed)) ?? '');
  const checked = await call('code_check', { phone: PHONE, code, ticket: sent.body.ticket, human: 'turnstile' });
  const cookie = checked.headers.get('set-cookie') || '';
  if (!cookie) throw new Error('no session: ' + checked.status + ' ' + JSON.stringify(checked.body));
  const session = /sf_session=([A-Za-z0-9_-]{43})/.exec(cookie)[1];
  const hash = createHash('sha256').update(start.body.token).digest('hex');
  const to = { state: 'EG-01', area: 'المعادي', areaId: '12', street: '12 شارع 9، المعادي، القاهرة', mark: '' };

  const place = await call('place', {
    key: KEY,
    lang: 'ar',
    seen: null,
    opened: 0,
    terms: true,
    trap: '',
    coupons: [],
    lines: [{
      id: 101,
      qty: 1,
      answers: [{ field: 'name', value: 'سلمى' }, { field: 'size', value: { length: 1200, width: 200 } }, {
        field: 'photo',
        value: [hash],
      }],
      photos: [hash],
    }],
    person: { name: 'سلمى محمود', phone: PHONE },
    to,
    pay: { kind: 'cod' },
    human: 'turnstile',
  }, { session });
  return { place, session, token: (place.body.order && place.body.order.token) || '', id: start.body.id };
}

/** A page of the shop, with its `/api` carried to the whole shop and the browser's cookie along. */
async function open(page, path) {
  const base = `http://localhost:${site.port}`;
  await page.route((url) => url.pathname.startsWith('/api'), async (route) => {
    try {
      await carry(route);
    } catch (error) {
      console.log('carry failed', String(error));
      await route.fulfill({
        status: 500,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ok: false, error: 'failed' }),
      });
    }
  });
  async function carry(route) {
    const sent = route.request();
    const action = sent.headers()['x-store-action'] || 'quote';
    const cookie = sent.headers().cookie;
    const answer = await fetch(shop.url + '/api/' + action, {
      method: 'POST',
      headers: {
        origin: shop.url,
        'content-type': 'application/json',
        'x-store-action': action,
        ...(cookie ? { cookie } : {}),
      },
      body: sent.postData() || '{}',
    });
    const headers = {};
    for (const [name, value] of answer.headers) {
      if (!['content-length', 'content-encoding', 'transfer-encoding'].includes(name)) headers[name] = value;
    }
    if (headers['set-cookie']) headers['set-cookie'] = String(headers['set-cookie']).replace(/;\s*Domain=[^;]+/i, '');
    let text = await answer.text();
    // the page's CSP allows pictures from its own origin and from https, and this shop runs on http: the harness moves
    // the photo's link onto the page's own origin, and serves the bytes from the shop below
    if (action === 'photos' || action === 'my_photos') text = text.split(shop.url + '/photo/').join(base + '/photo/');
    await route.fulfill({ status: answer.status, headers, body: text });
  }
  await page.route((url) => url.pathname.startsWith('/photo/'), async (route) => {
    const sent = await fetch(shop.url + new URL(route.request().url()).pathname);
    await route.fulfill({ status: sent.status, contentType: 'image/png', body: Buffer.from(await sent.arrayBuffer()) });
  });
  await page.route(
    (url) => url.hostname !== 'localhost' && /\.(png|jpe?g|webp|svg)$/i.test(url.pathname),
    (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" ' +
          'width="48" height="48"><rect width="48" height="48" fill="#c39e57"/></svg>',
      }),
  );
  await browserShift(page);
  await page.goto(`http://localhost:${site.port}${path}`);
  await page.evaluate(() => document.fonts.ready);
}

test('20.15 · a name, a size and a photo come back on the thanks page and in the account', async ({ page }) => {
  const made = await placeOrder();
  expect(made.place.status, JSON.stringify(made.place.body)).toBe(200);
  const number = made.place.body.order.number;
  if (!made.token) throw new Error('no order token: ' + JSON.stringify(made.place.body));
  await page.setViewportSize({ width: 390, height: 844 });
  // the thanks page: the token after the `#`, the way the shop's own redirect hands it over
  await open(page, `/ar/checkout/order-received/${number}/#t=${made.token}`);
  await expect(page.locator('.sf-thanks-line').first()).toBeVisible({ timeout: 20000 });
  const thanks = page.locator('.sf-thanks-line').first();
  await expect(thanks.locator('.sf-answer-label').nth(0)).toHaveText('اسمك');
  await expect(thanks.locator('.sf-answer-value').nth(0)).toHaveText('سلمى');
  await expect(thanks.locator('.sf-answer-value').nth(1)).toContainText('1200');
  await expect(thanks.locator('img.sf-answer-photo')).toHaveCount(1);
  // the picture itself, not just the tag: a thumbnail that never loaded is not a photo the customer can see
  await thanks.locator('img.sf-answer-photo').scrollIntoViewIfNeeded();
  await expect(thanks.locator('img.sf-answer-photo')).toHaveJSProperty('complete', true);
  // the box the customer sees, not the decode: 88 pixels is the least a picture can be and still be recognisable
  const box = await thanks.locator('img.sf-answer-photo').first().boundingBox();
  expect(box.width, 'the thumbnail is wide enough to see').toBeGreaterThanOrEqual(88);
  expect(box.height, 'and tall enough').toBeGreaterThanOrEqual(88);
  await expect(thanks.locator('a.sf-answer-photo-link')).toHaveCount(1, 'one link for the one photo');
  expect(await thanks.locator('a.sf-answer-photo-link').getAttribute('target')).toBe('_blank');
  const src = await thanks.locator('img.sf-answer-photo').getAttribute('src');
  expect(src, 'a link the shop minted').toContain('/photo/');
  expect(src.includes(made.token), 'never the token').toBe(false);
  await page.screenshot({ path: '/downloads/sf020-answers-thanks.png', fullPage: true });
  // the account's order page: the same three, from the session
  await page.context().addCookies([{ name: 'sf_session', value: made.session, domain: 'localhost', path: '/' }]);
  await open(page, `/ar/orders/${number}/`);
  await expect(page.locator('.sf-acc-line').first()).toBeVisible({ timeout: 20000 });
  const line = page.locator('.sf-acc-line').first();
  await expect(line.locator('.sf-answer-value').nth(0)).toHaveText('سلمى');
  await expect(line.locator('.sf-answer-value').nth(1)).toContainText('1200');
  await expect(line.locator('img.sf-answer-photo')).toHaveCount(1);
  const accountBox = await line.locator('img.sf-answer-photo').first().boundingBox();
  expect(accountBox.width, 'the same size on the account page').toBeGreaterThanOrEqual(88);
  expect(accountBox.height, 'and tall').toBeGreaterThanOrEqual(88);
  // the order once, not twice: the list keeps the others and leaves out the one being read
  await expect(page.locator('.sf-acc-order-body')).toHaveCount(1);
  await expect(page.locator('[data-sf-acc-orders-list] .sf-acc-order:not([hidden])')).toHaveCount(0);
  await page.screenshot({ path: '/downloads/sf020-answers-account.png', fullPage: true });
});
