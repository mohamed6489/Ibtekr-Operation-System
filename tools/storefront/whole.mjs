// The whole shop on this machine (SF-017; contract §13): Postgres inside Node, every migration, a small made-up
// catalog, the Worker's writing door and the function itself — with WhatsApp, email, Turnstile, Bosta, storage,
// design and imagine answered by fakes that write down what they were asked. Nothing in the Worker or the functions
// knows it is here: the only difference is what goes into `deps` and `env`.
//   node tools/storefront/whole.mjs        prints the address and stays up
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { handle } from '../../supabase/functions/store-checkout/handle.js';
// SF-030: الفورم عنده دالته — والهارنس بيروّت الفعل `form` عليها زي ما الـWorker بيعمل
import { handle as formsHandle } from '../../supabase/functions/store-forms/handle.js';
import { handle as accountHandle } from '../../supabase/functions/store-account/handle.js';
import { handle as uploadHandle } from '../../supabase/functions/store-upload/handle.js';
import { answerOf, checksOf } from '../../storefront/server/api.js';
import { cookieFor, sessionOf } from '../../storefront/server/session.js';
import '../../supabase/functions/_shared/store-sign.js';

const HERE = new URL('.', import.meta.url);
const ROOT = new URL('../../', HERE);
const SITE = 'http://localhost';

/** The secret the whole shop signs with: the same one its Worker and its function are given. */
export const SECRET = 'the-whole-shop-on-this-machine';

/** The catalog the shop is tried with: made-up names, real shapes. */
export const CATALOG = JSON.parse(readFileSync(new URL('../../tests/fixtures/catalog-2026-12.json', HERE), 'utf8'));

/** Every migration, in order, the way the repository keeps them. */
const migrationsOf = () =>
  readdirSync(new URL('../../supabase/migrations/', HERE))
    .filter((one) => one.endsWith('.sql')).sort();

/** The database with the shop in it: the migrations, then the catalog. A built one is kept, by what it was built from. */
async function database() {
  const files = migrationsOf();
  const mark = createHash('sha256');
  mark.update(readFileSync(new URL('../../supabase/tests/_local_auth_stub.sql', HERE)));
  for (const one of files) mark.update(one).update(readFileSync(new URL('../../supabase/migrations/' + one, HERE)));
  mark.update(JSON.stringify(CATALOG)).update(readFileSync(new URL(import.meta.url))); // the seed is in this file
  const kept = join(tmpdir(), 'sf-whole-' + mark.digest('hex').slice(0, 24) + '.tar');
  if (existsSync(kept)) {
    const pg = await PGlite.create({ extensions: { pgcrypto }, loadDataDir: new Blob([readFileSync(kept)]) });
    await pg.exec('set search_path to "$user", public');
    return pg;
  }
  const pg = await PGlite.create({ extensions: { pgcrypto } });
  await pg.exec(readFileSync(new URL('../../supabase/tests/_local_auth_stub.sql', HERE), 'utf8'));
  for (const one of files) {
    await pg.exec(readFileSync(new URL('../../supabase/migrations/' + one, HERE), 'utf8'));
    // each file is a session of its own: what it left in pg_temp is not carried into the next one
    await pg.exec('discard all');
    await pg.exec('set search_path to "$user", public');
  }
  await seed(pg);
  const dump = await pg.dumpDataDir('none');
  const mine = kept + '.' + process.pid;
  writeFileSync(mine, Buffer.from(await dump.arrayBuffer()));
  renameSync(mine, kept);
  return pg;
}

/** The made-up shop written into the mirror: makers, categories, products, their variations and the coupons. */
async function seed(pg) {
  for (const maker of CATALOG.makers) {
    await pg.query('insert into public.vendors (id, name, lead_days) values ($1, $2, $3) on conflict (id) do nothing', [
      maker.id,
      maker.name,
      maker.days,
    ]);
  }
  for (const cat of CATALOG.categories) {
    await pg.query(
      `insert into public.sf_terms (taxonomy, term_id, lang, name, slug, parent_id)
      values ('product_cat', $1, 'en', $2, $3, $4) on conflict do nothing`,
      [cat.id, cat.name, cat.name.toLowerCase(), cat.parent],
    );
  }
  for (const one of CATALOG.products) {
    await pg.query(
      `insert into public.products (id, sku, name, image_url, vendor_id, price, regular_price, status,
      permalink, lang, type, stock_status, manage_stock, stock_quantity, backorders, category_ids)
      values ($1, $2, $3, null, $4, $5, $6, 'publish', $7, 'en', $8, $9, true, $10, 'no', $11)
      on conflict (id) do nothing`,
      [
        one.id,
        'SKU-' + one.id,
        one.name,
        one.vendor,
        one.no_price ? 0 : one.price,
        one.regular_price,
        '/product/' + one.slug + '/',
        one.kind,
        one.sold_out ? 'outofstock' : 'instock',
        one.stock.qty,
        one.cats,
      ],
    );
    await pg.query(
      'insert into public.sf_products (product_id, shipping_class) values ($1, $2) on conflict do nothing',
      [one.id, one.class],
    );
    for (const v of one.variations) {
      await pg.query(
        `insert into public.sf_variations (variation_id, product_id, sku, price, regular_price,
        stock_status, manage_stock, stock_quantity, options)
        values ($1, $2, $3, $4, $4, $5, true, $6, $7) on conflict do nothing`,
        [v.id, one.id, v.sku, v.price, v.stock, v.qty, JSON.stringify(v.options)],
      );
    }
  }
  // the shipping document the made-up shop ships by: the same shape the shop's own document has
  await pg.query(
    `insert into public.shop_docs (kind, key, live) values ('ship', '', $1)
    on conflict (kind, key) do update set live = excluded.live`,
    [JSON.stringify({ zones: CATALOG.ship.zones, free: CATALOG.ship.free })],
  );
  for (const [code, one] of Object.entries(CATALOG.coupons)) {
    await pg.query(
      `insert into public.shop_coupons (code, kind, amount, ends_at) values ($1, $2, $3, $4)
      on conflict (code) do nothing`,
      [code, one.kind, one.amount, one.ends_at || null],
    );
  }
}

/** The fake behind every door that leaves this machine: it writes down what it was asked and says yes. */
const fakeOf = (sent) => ({
  fetch: async (url, init) => {
    sent.push({ to: String(url), body: init && init.body ? String(init.body).slice(0, 200) : null });
    if (String(url).includes('turnstile')) {
      return { json: async () => ({ success: true, action: 'quote', hostname: 'localhost' }) };
    }
    return { status: 200, json: async () => ({ ok: true }) };
  },
});

/**
 * A request as the Worker's door reads it: the method, the headers, the bytes once, and the text. The action comes from
 * the address, the way the shop's own Worker takes it from `/api/<action>`, and is put where the door looks for it.
 */
function requestOf(req, raw) {
  const action = new URL(req.url || '/', SITE).pathname.replace(/^\/api\//, '');
  const headers = {
    get: (
      name,
    ) => (String(name).toLowerCase() === 'x-store-action' ? action : (req.headers[String(name).toLowerCase()] ?? null)),
  };
  const body = {
    getReader: () => {
      let sent = false;
      return {
        read: async () => {
          const value = sent ? null : new Uint8Array(raw);
          sent = true;
          return value ? { done: false, value } : { done: true };
        },
        cancel: async () => {},
      };
    },
  };
  return { method: req.method, headers, body, text: async () => raw.toString('utf8') };
}

/** The request as the Worker sends it on: the body it already read, and the five headers the signature covers. */
async function signedOf(request, checks, secret, id) {
  const time = Math.floor(Date.now() / 1000);
  const ip = 'the-whole-shop';
  // the session the browser sent, the way the Worker reads it: without this every call is a visitor's call
  // SF-020: the browser's own id, inside the signature since v2 — a device header the signature does not cover is a
  // value the server cannot trust
  const device = request.headers.get('x-store-device') || '';
  const signed = { time, id, action: checks.action, ip, session: sessionOf(request) || '', device, body: checks.body };
  const sign = await globalThis.IBStoreSign.signOf(secret, signed);
  const headers = new Map(Object.entries({
    'x-store-action': checks.action,
    'x-store-time': String(time),
    'x-store-id': id,
    'x-store-ip': ip,
    'x-store-session': signed.session,
    'x-store-device': device,
    'x-store-sign': sign,
  }));
  return { ...request, headers: { get: (name) => headers.get(name) ?? null } };
}

/** The actions the account function answers (SF-019); every other one is the checkout's. */
// SF-036: the account's own five go to the account function too
const ACCOUNT = new Set([
  'code_send',
  'code_check',
  'me',
  'logout',
  'orders',
  'order',
  'address_save',
  'address_drop',
  'track',
  'my_photos',
]);

/** SF-030: الفورم — الفعل `form` بيتوّت على `store-forms`. */
const FORMS = new Set(['form']);

/** SF-020: the photos' own function, whose three actions the shop's page presses. */
const PHOTO = new Set(['photo_start', 'photo_done', 'photo_drop']);

/** The shop's deps for one request: the database by `rpc`, the counter, and the fakes that write down what they got. */
const depsOf = (rpc, sent, files = new Map(), at = { url: '' }) => ({
  secret: SECRET,
  // SF-030: الكاتب اللي الفعل `form` بينده — نفس الدالة اللي السيرفر بينده عليها
  // p_fields jsonb: لازم نص JSON — الكائن بيتحوّل `[object Object]` عند السيرفر المحلي
  take: async (name, lang, fields, mark) =>
    rpc('shop_form_take', { p_name: name, p_lang: lang, p_fields: JSON.stringify(fields || {}), p_mark: mark }),
  // SF-019: the code's and the seal's secrets, the way the functions' env carries them
  code: SECRET + '-code',
  seal: SECRET + '-seal',
  // SF-018: the secrets the order's token and the phone's tag are made with, the way the function's env carries
  // them
  thanks: SECRET + '-thanks',
  phone: SECRET + '-phone',
  now: Math.floor(Date.now() / 1000),
  db: { rpc },
  take: (what, tag, most, minutes) =>
    rpc('shop_rate_take', { p_what: what, p_tag: tag, p_most: most, p_minutes: minutes }),
  // SF-019: the other half of the counter — the acts read a count as well as take one
  look: (what, tag, minutes) => rpc('shop_rate_look', { p_what: what, p_tag: tag, p_minutes: minutes }),
  // SF-020: the bucket, in memory. A test puts the bytes at the path the row names, the way the browser's PUT would.
  signUpload: async (path) => 'memory://shop-uploads/' + path,
  readFile: async (path) => (files.has(path) ? { bytes: files.get(path) } : null),
  removeFile: async (path) => {
    files.delete(path);
  },
  // SF-020: the link a page gets for a photo — the bucket in memory, so the address says which file it is
  signDownload: async (path) => at.url + '/photo/' + encodeURIComponent(path),
  log: (line) => sent.push({ log: line }),
  ...fakeOf(sent),
  // SF-037: the shop's server calling its own design function, the way `store-checkout` does. The design fake answers the two
  // actions the cart needs: `cart_take` (the number the design page sends back, three lines) and `prices` (a number per design).
  call: async (fn, action, body) => {
    sent.push({ to: 'design.' + action, body: JSON.stringify(body).slice(0, 200) });
    if (fn !== 'design') return null;
    if (action === 'cart_take') {
      if (body && body.token !== 'three') return { status: 404, body: { error: 'link' } };
      return {
        status: 200,
        body: {
          ok: true,
          lines: [
            { design: 'd-1', product: 102, variation: null, qty: 1, price: 250, cart: 'd-1.sig' },
            { design: 'd-2', product: 102, variation: null, qty: 1, price: 250, cart: 'd-2.sig' },
            { design: 'd-3', product: 102, variation: null, qty: 1, price: 250, cart: 'd-3.sig' },
          ],
        },
      };
    }
    if (action === 'prices') {
      const lines = Array.isArray(body && body.lines) ? body.lines : [];
      const prices = {};
      for (const one of lines) {
        const id = String(one.design || '').split('.')[0];
        if (id) prices[id] = 250;
      }
      return { status: 200, body: { ok: true, prices, gone: [], choose: [] } };
    }
    return null;
  },
});

/**
 * The shop, up: `{ url, db, sent, close }`. `sent` is everything that would have left the machine.
 */
/** Which function answers an action: the account's, the photos', or the order's own. */
function handleFor(action) {
  if (FORMS.has(action)) return formsHandle;
  if (ACCOUNT.has(action)) return accountHandle;
  return PHOTO.has(action) ? uploadHandle : handle;
}

/** The shop, up: its address, its database, what would have left the machine, the bucket in memory, and the way out. */
export async function wholeShop() {
  const sent = [];
  const files = new Map();
  const at = { url: '' };
  const db = await database();
  const rpc = async (name, args) => {
    const places = Object.keys(args).map((_, at) => '$' + (at + 1)).join(',');
    const answer = await db.query(`select public.${name}(${places}) as out`, Object.values(args));
    return answer.rows[0].out;
  };
  const server = createServer(async (req, res) => {
    // SF-020: the photo a link points at, so a page can draw it — the bucket in memory, served here
    const photo = /^\/photo\/(.+)$/.exec(req.url || '');
    if (photo) {
      const bytes = files.get(decodeURIComponent(photo[1]));
      res.writeHead(bytes ? 200 : 404, { 'content-type': 'image/png', 'cache-control': 'no-store' });
      res.end(bytes || '');
      return;
    }
    const parts = [];
    for await (const part of req) parts.push(part);
    const raw = Buffer.concat(parts);
    const request = requestOf(req, raw);
    const checks = await checksOf(request, { site: req.headers.origin || SITE });
    const run = handleFor(checks.action);
    const signed = checks.error
      ? null
      : await signedOf(request, checks, SECRET, 'whole-' + crypto.randomUUID().slice(0, 8));
    // دالة الفورم بتاخد (deps, request) — عكس دالة الأوردر — فبندها بالشكل اللي بتستناه
    const done = checks.error
      ? { status: checks.status, body: { ok: false, error: checks.error }, cookie: null }
      : (FORMS.has(checks.action)
        ? await formsHandle({
          ...depsOf(rpc, sent, files, at),
          // الكاتب اللي الفعل `form` بينده — والاسم `take` محجوز لعدّاد الحدود في `depsOf`
          take: async (name, lang, fields, mark) =>
            rpc('shop_form_take', { p_name: name, p_lang: lang, p_fields: JSON.stringify(fields || {}), p_mark: mark }),
        }, { headers: signed.headers, body: JSON.parse(raw.toString('utf8') || '{}') })
        : await run(signed, depsOf(rpc, sent, files, at)));
    // the function's own body goes back as it is: contract §3.2 says the answer is `{ ok, quote }`, so the page reads
    // the envelope, and a refusal is the contract's own error body
    const body = done.body;
    // the function answers a session value; the cookie around it is the Worker's own (server/session.js), and a browser
    // given the bare value would keep nothing — SF-036 is the first spec that needs the session to outlive one page
    // the act answers the session value on `session` (the function sends it as `x-store-session`); `cookie` is the way
    // out, a dash. The cookie around either is the Worker's own (server/session.js).
    const cookie = cookieFor(checks.action, done.session || done.cookie, SITE);
    const answer = answerOf(done.status, body, cookie);
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(await answer.text());
  });
  await new Promise((ok) => server.listen(0, ok));
  const url = 'http://localhost:' + server.address().port;
  at.url = url;
  return {
    url,
    db,
    sent,
    files,
    close: async () => {
      server.close();
      await db.close();
    },
  };
}

if (process.argv[1] && process.argv[1].endsWith('whole.mjs')) {
  const shop = await wholeShop();
  console.log('the whole shop is on ' + shop.url);
}
