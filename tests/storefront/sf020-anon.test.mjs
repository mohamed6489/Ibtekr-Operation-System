// SF-020 · the anonymous end to end (20.14): a guest with no session uploads a photo, signs in, places, and the photo
// is on the order. The tag is the browser id, so signing in changes nothing about the claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SECRET, wholeShop } from '../../tools/storefront/whole.mjs';
import { openOf } from '../../supabase/functions/_shared/store-code.js';
import '../../supabase/functions/_shared/store-sign.js';

const DEVICE = 'D'.repeat(43);
const PHONE = '01012345099';
const KEY = '11111111-2222-4333-8444-555555555555';
/** A real one-pixel PNG: the function reads the bytes and refuses anything that is not one of the three types. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/wEAA0cH' +
    'AAAAAElFTkSuQmCC',
  'base64',
);

/** One request as the shop's Worker sends it to the function: signed, with the browser id it would carry. */
async function call(shop, action, body, { session = '' } = {}) {
  const raw = JSON.stringify(body);
  const one = {
    time: Math.floor(Date.now() / 1000),
    id: 'anon-' + Math.random().toString(16).slice(2, 10),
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

/** The shop as a live one with a connected line, so a code has somewhere to go. */
async function live(shop) {
  await shop.db.query(
    'insert into public.shop_mode (one, live) values (true, true) ' +
      'on conflict (one) do update set live = true',
  );
  await shop.db.query(`insert into public.cs_channels (id, name, audience, kind, status)
    values ('wa1', 'shop line', 'customers', 'qr', 'connected')
    on conflict (id) do update set kind = 'qr', status = 'connected'`);
  await shop.db.query(`insert into public.shop_fields (id, kind, is_on, products, label_en, label_ar, required)
    values ('photo', 'photos', true, array[101], 'Your photo', 'صورتك', false)
    on conflict (id) do update set kind = 'photos', is_on = true, products = array[101], categories = null`);
}

/** The code the bridge would have sent: the waiting row, opened the way the bridge opens it. */
async function codeFor(shop, phone) {
  const rows = await shop.db.query("select id, sealed from public.shop_codes where phone = $1 and state = 'waiting'", [
    phone,
  ]);
  return rows.rows[0] ? openOf(SECRET + '-seal', rows.rows[0].id, rows.rows[0].sealed) : null;
}

test('20.14 · a guest uploads, signs in, places, and the photo is on the order', async () => {
  const shop = await wholeShop();
  try {
    await live(shop);
    // 1. the guest's photo, with no session at all
    const start = await call(shop, 'photo_start', {
      product: 101,
      field: 'photo',
      type: 'image/png',
      bytes: PNG.length,
      human: 'turnstile',
    });
    assert.equal(start.status, 200, JSON.stringify(start.body));
    const row = await shop.db.query('select path, tag from public.shop_uploads where id = $1', [start.body.id]);
    assert.match(row.rows[0].tag, /^device:[0-9a-f]{64}$/, 'the claim is the browser id, not an address');
    shop.files.set(row.rows[0].path, PNG);
    const done = await call(shop, 'photo_done', { id: start.body.id, token: start.body.token });
    assert.equal(done.status, 200, JSON.stringify(done.body));

    // 2. the same browser signs in: a code, then the session
    const sent = await call(shop, 'code_send', { phone: PHONE, lang: 'ar', human: 'turnstile' });
    assert.equal(sent.body.ok, true, JSON.stringify(sent.body));
    const code = await codeFor(shop, PHONE);
    assert.ok(code, 'a waiting code');
    const checked = await call(shop, 'code_check', { phone: PHONE, code, ticket: sent.body.ticket });
    assert.equal(checked.status, 200, JSON.stringify(checked.body));
    const session = /sf_session=([A-Za-z0-9_-]{43})/.exec(checked.headers.get('set-cookie') || '');
    assert.ok(session, 'signing in gives a session cookie');

    // 3. the order, with the photo's hash in the line and in the answers. The page sums first: `seen` is that total.
    const hash = createHash('sha256').update(start.body.token).digest('hex');
    const to = { state: 'EG-01', area: 'المعادي', areaId: '12', street: '12 شارع 9، المعادي، القاهرة', mark: '' };
    const quoted = await call(shop, 'quote', {
      lang: 'ar',
      lines: [{ id: 101, qty: 1 }],
      coupons: [],
      to,
      human: 'turnstile',
    }, { session: session[1] });
    assert.equal(quoted.status, 200, JSON.stringify(quoted.body));
    // the page has the shipping by the time it places: the cart's total plus the zone's own price
    const facts = await shop.db.query("select public.shop_facts('ar', $1::jsonb, '{}'::text[]) as out", [
      JSON.stringify([{ id: 101, qty: 1 }]),
    ]);
    const zones = (facts.rows[0].out.shipDoc || {}).zones || [];
    const ship = (zones.find((one) => (one.states || []).includes('EG-01')) || {}).cost || 0;
    const seen = quoted.body.quote.sums.total;
    const place = await call(shop, 'place', {
      key: KEY,
      lang: 'ar',
      seen: seen + ship,
      opened: 0,
      terms: true,
      trap: '',
      coupons: [],
      lines: [{ id: 101, qty: 1, answers: [{ field: 'photo', value: [hash] }], photos: [hash] }],
      person: { name: 'سلمى محمود', phone: PHONE },
      to,
      pay: { kind: 'cod' },
      human: 'turnstile',
    }, { session: session[1] });
    assert.equal(place.status, 200, JSON.stringify(place.body) + ' · quote: ' + JSON.stringify(quoted.body));
    // 4. the photo is on the order, as a uuid and never as the token
    const claimed = await shop.db.query('select order_id from public.shop_uploads where id = $1', [start.body.id]);
    assert.ok(claimed.rows[0].order_id, 'the upload is on an order');
    const answers = await shop.db.query('select answers from public.order_items where order_id = $1', [
      claimed.rows[0].order_id,
    ]);
    const said = JSON.stringify(answers.rows);
    assert.equal(said.includes(start.body.token), false, 'the token never reaches the order');
    assert.ok(said.includes(start.body.id), 'the photo is the uuid the shop minted');
  } finally {
    await shop.close();
  }
});
