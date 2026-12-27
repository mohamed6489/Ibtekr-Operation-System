// «اعمل تصميمك» — the pure rules of supabase/functions/_shared/design.js (docs/superpowers/plans/2026-12-23-design-editor.md, phase 1)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CART_PARAM, boundHost, cartUrl, idsOf, isId, isToken, langOf, newToken, originsOf, productIn, sameHash, siteOk, storeOk, storeSign, tokenHash, wooId } from '../../supabase/functions/_shared/design.js';

const NOW = '2026-12-23T12:00:00.000Z', T = Date.parse(NOW) / 1000;

test('a token is 43 url-safe characters, never the same twice, and only its SHA-256 is stored', async () => {
  const seen = new Set(Array.from({ length: 200 }, () => newToken()));
  assert.equal(seen.size, 200);
  for (const t of seen) assert.ok(isToken(t), t);
  const t = newToken((b) => b.fill(255));
  assert.equal(t, '_'.repeat(42) + '8', 'no + / = in it');
  assert.equal(await tokenHash(t), createHash('sha256').update(t).digest('hex'));
  for (const bad of ['', t + 'x', t.slice(1), t.replace('_', '+'), null, 5, [t]]) assert.equal(isToken(bad), false);
});

test('ids and languages: only what they may be', () => {
  assert.ok(isId('5f0c2b1e-7a44-4c1d-9b32-0a1b2c3d4e5f'));
  for (const bad of ['5f0c2b1e', '5F0C2B1E-7A44-4C1D-9B32-0A1B2C3D4E5F', "x' or 1=1", null, 7]) assert.equal(isId(bad), false);
  assert.deepEqual([7, '7', '0', 0, -3, 1.5, 'x', '', null, '99999999999999999999'].map(wooId), [7, 7, null, null, null, null, null, null, null, null]);
  assert.deepEqual(['ar', 'en', 'fr', undefined].map(langOf), ['ar', 'en', 'ar', 'ar']);
});

test('sameHash: equal digests only', () => {
  const a = 'a'.repeat(64);
  assert.equal(sameHash(a, a), true);
  for (const b of ['b' + a.slice(1), a.slice(1), '', null, a.toUpperCase()]) assert.equal(sameHash(a, b), false);
});

test('the store signs the purpose, the time and the body: anything changed, old, or signed another way is refused', async () => {
  const secret = 'shh', body = '{"action":"products"}';
  const sign = createHmac('sha256', secret).update(`ibtekr-design.v1\n${T}\n${body}`).digest('hex'); // what the PHP side computes
  assert.equal(await storeSign(secret, T, body), sign);
  const ok = (o) => storeOk({ secret, time: String(T), sign, body, now: NOW, ...o });
  assert.equal(await ok({}), true);
  assert.equal(await ok({ now: '2026-12-23T12:04:59.000Z' }), true);
  assert.equal(await ok({ now: '2026-12-23T12:05:01.000Z' }), false, 'five minutes and it dies');
  assert.equal(await ok({ now: '2026-12-23T11:54:00.000Z' }), false);
  assert.equal(await ok({ body: body + ' ' }), false);
  assert.equal(await ok({ time: String(T + 1) }), false);
  assert.equal(await ok({ secret: 'other' }), false);
  // a webhook's own signature over the same body never opens this door
  assert.equal(await ok({ sign: createHmac('sha256', secret).update(body).digest('hex') }), false);
  for (const none of [{ secret: '' }, { secret: undefined }, { sign: null }, { sign: '' }, { time: null }, { time: 'now' }]) assert.equal(await ok(none), false, JSON.stringify(none));
});

test('the browser addresses: the page’s own, or the list of the trial copy', () => {
  assert.deepEqual(originsOf({}), ['https://design.ibtekr.club']);
  assert.deepEqual(originsOf({ DESIGN_ORIGINS: ' https://design.ibtekr.club/ , http://127.0.0.1:4180, *, javascript:x' }), ['https://design.ibtekr.club', 'http://127.0.0.1:4180']);
  assert.deepEqual(originsOf({ DESIGN_ORIGINS: '*' }), ['https://design.ibtekr.club'], 'never everyone');
});

test('the way back to the store: the product’s own page and language, always on the linked store', () => {
  const t = newToken();
  const u = (store, link) => { const x = cartUrl(store, link, t); return x && new URL(x); };
  let x = u('https://ibtekr.club', 'https://ibtekr.club/ar/product/magic-mug/');
  assert.deepEqual([x.origin, x.pathname, x.searchParams.get(CART_PARAM)], ['https://ibtekr.club', '/ar/product/magic-mug/', t]);
  x = u('https://staging.ibtekr.club/', 'https://ibtekr.club/product/magic-mug/?lang=ar');
  assert.deepEqual([x.origin, x.searchParams.get('lang'), x.searchParams.get(CART_PARAM)], ['https://staging.ibtekr.club', 'ar', t], 'the mirror may name another host: the linked store wins');
  x = u('https://ibtekr.club', 'https://evil.test/ar/');
  assert.equal(x.origin, 'https://ibtekr.club');
  x = u('https://ibtekr.club', null);
  assert.deepEqual([x.pathname, x.searchParams.get(CART_PARAM)], ['/', t]);
  assert.equal(cartUrl('', '/x', t), null);
  assert.equal(cartUrl('ftp://ibtekr.club', '/x', t), null);
});

test('Arabic and English are the same product', () => {
  const p = { id: 147544, translation_ids: { en: 147544, ar: '147545' } };
  assert.deepEqual([productIn(p, 'ar'), productIn(p, 'en')], [147545, 147544]);
  assert.deepEqual(idsOf(p), [147544, 147545]);
  assert.deepEqual([productIn({ id: 5, translation_ids: null }, 'ar'), idsOf({ id: 5 })], [5, [5]]);
});

test('the store’s file signs exactly what the function checks', () => {
  const php = readFileSync('tools/wp-snippets/ibtekr-design.php', 'utf8');
  assert.match(php, /'ibtekr-design\.v1'/);
  assert.match(php, /hash_hmac\(\s*'sha256'/);
  assert.match(php, new RegExp(`'${CART_PARAM}'`));
  assert.match(php, /_ibtekr_design_id/);
});

test('the site the store says it is: the linked host, and nothing else', () => {
  const env = { WOO_URL: 'https://ibtekr.club' };
  assert.equal(boundHost(env), 'ibtekr.club');
  for (const none of [{}, { WOO_URL: '' }, { WOO_URL: 'not a url' }, { WOO_URL: 'ftp://ibtekr.club' }]) assert.equal(boundHost(none), '', JSON.stringify(none));
  for (const yes of ['https://ibtekr.club', 'https://ibtekr.club/', 'https://IBTEKR.club/ar/product/magic-mug/?x=1']) assert.equal(siteOk(env, yes), true, yes);
  for (const no of ['https://stage.ibtekr.club/', 'https://www.ibtekr.club/', 'https://ibtekr.club.evil.test/', 'https://evil.test/?u=https://ibtekr.club',
    'https://ibtekr.test/', 'ibtekr.club', '', null, 7, {}, 'https://' + 'a'.repeat(300) + '.test/']) assert.equal(siteOk(env, no), false, JSON.stringify(no));
  assert.equal(siteOk({ WOO_URL: 'https://stage.ibtekr.club' }, 'https://stage.ibtekr.club'), true, 'the staging copy is linked to itself');
  assert.equal(siteOk({}, 'https://ibtekr.club'), false, 'no site linked: nobody is the site');
});

// P7: the customer's approval of the team's edit — the link opens the design, looking does not spend it, the decision does
test('P7: the approval link is taken without spending it, and the decision is the server’s', () => {
  const fn = readFileSync('supabase/functions/design/index.ts', 'utf8');
  // looking does not spend the link: the take reads an unused, unexpired one and marks nothing
  assert.match(fn, /if \(Date\.parse\(String\(data\.expires_at\)\) <= Date\.now\(\)\) return null;/);
  assert.doesNotMatch(fn.slice(fn.indexOf('async function approveTake'), fn.indexOf('async function approveDecide')), /update|used_at: /, 'the take changes nothing');
  // the page gets the design with the same configuration it draws the customer's own with
  assert.match(fn, /const conf = await configPayload\(deps, \{ lang \}, d\.design_product_id, p\);/);
  // the decision is the database's own, and each refusal keeps its own code for the page
  assert.match(fn, /db\.rpc\('design_link_decide', \{ p_hash: await tokenHash\(String\(args\.token\)\), p_decision: decision \}\)/);
  assert.match(fn, /if \(reason === 'file'\) return \[409, \{ error: 'file' \}\];/);
  assert.match(fn, /if \(reason === 'version'\) return \[409, \{ error: 'version', version: Number\(data\?\.version\) \|\| 0 \}\];/);
  assert.match(fn, /if \(reason === 'link'\) return \[404, \{ error: 'link' \}\];/);
  // a decision nobody knows is refused before anything is read
  assert.match(fn, /const decision = args\.decision === 'change' \? 'change' : args\.decision === 'ok' \? 'ok' : null;/);
  assert.match(fn, /if \(!decision\) return \[400, \{ error: 'args' \}\];/);
});

// P7: the design's own picture — the cart line, the order and the email show the design, not the product's stock photo
test('P7: the design’s picture is drawn by the page, kept once per design, and rides with every line', () => {
  const fn = readFileSync('supabase/functions/design/index.ts', 'utf8');
  // one fixed path per design: an hour of editing leaves one file, not two hundred
  assert.match(fn, /const path = `\$\{d\.id\}\/preview\.png`;/);
  // and a finish that names another path is not this design's picture
  assert.match(fn, /if \(path !== `\$\{d\.id\}\/preview\.png`\) return \[400, \{ error: 'preview' \}\];/);
  // the bytes are looked at, not trusted: a PNG and nothing else, and never more than two megabytes
  assert.match(fn, /const PREVIEW_MAX = 2 \* 1024 \* 1024;/);
  assert.match(fn, /if \(!got \|\| got\.mime !== 'image\/png' \|\| blob\.size !== size\) return \[400, \{ error: 'preview' \}\];/);
  // it takes no place among the customer's photos
  assert.doesNotMatch(fn, /preview[^;]{0,200}photoCapOf/);
  // every line of the cart carries its own design's picture, signed long enough for a cart that waits and an email read later
  assert.match(fn, /image: await previewUrlOf\(db, row\)/);
  assert.match(fn, /const PREVIEW_URL_SECONDS = 30 \* 86_400;/);
  // a design with no picture yet is a line with no picture, not a broken one
  assert.match(fn, /if \(!row\.preview_path\) return null;/);
  // the column, in a migration that runs twice
  const sql = readFileSync('supabase/migrations/0913_design_preview.sql', 'utf8');
  assert.match(sql, /add column if not exists preview_path text/);
  assert.match(sql, /drop constraint if exists designs_preview_path_check/);
  assert.match(sql, /preview_path ~ '\^\[0-9a-f-\]\{36\}\/preview\\\.png\$'/);
  // the store shows it where the product's own picture was, in the cart, the order and the email
  const php = readFileSync('tools/wp-snippets/ibtekr-design.php', 'utf8');
  assert.match(php, /'woocommerce_cart_item_thumbnail'/);
  assert.match(php, /'woocommerce_order_item_thumbnail'/);
  assert.match(php, /_ibtekr_design_image/);
  assert.match(php, /class="ibtekr-design-pic"/);
  // and a link that is not https is never put in a page
  assert.match(php, /0 !== strpos\( \$src, 'https:\/\/' \)/);
});

// P5: a design made several times at once is several lines of the cart — the function splits it, the store adds one line per design
test('P5: the cart takes one line per variant, one token, and a second press adds nothing twice', () => {
  const fn = readFileSync('supabase/functions/design/index.ts', 'utf8');
  // the split is the shared file's own, not a copy of it in the function
  assert.match(fn, /import \{[^}]*cartLines[^}]*\} from '\.\.\/_shared\/design-doc\.js';/);
  assert.match(fn, /const split = cartLines\(d\.doc\);/);
  // the rows are written in one call that locks the design's own row (0911), and each one is keyed by its variant's own id — so a
  // second press finds them instead of making a second set, and a variant keeps its row whatever the order or the count
  assert.match(fn, /db\.rpc\('design_cart_rows', \{ p_id: d\.id, p_hash: d\.token_hash, p_rows: rows \}\)/);
  assert.match(fn, /key: String\(v\.id\)/);
  assert.match(fn, /price: priceOf\(p, shape\?\.fields as Json, v\.opts \|\| \{\}\)/);
  // one token for the whole cart: the link is made once, after the lines
  assert.match(fn, /const token = newToken\(\);\n  const url = cartUrl/);
  // and `cart_take` answers with the rows of the group — the variants' own rows, each with its key, its price and its way back
  assert.match(fn, /\.not\('variant_key', 'is', null\)/);
  assert.match(fn, /return \[200, \{ \.\.\.lines\[0\], lines \}\];/);
  // the store's own file adds a line per design and skips one it already has
  const php = readFileSync('tools/wp-snippets/ibtekr-design.php', 'utf8');
  assert.match(php, /\$lines = isset\( \$res\['data'\]\['lines'\] \)/);
  assert.match(php, /foreach \( \$lines as \$line \)/);
  assert.match(php, /\$there = true;/);
  assert.match(php, /\$added > 1/);
  // the store charges the price the function worked out, signed for its own line, and says which line did not go in and why
  assert.match(php, /ibtekr_design_line_price\( \$line, \$secret \)/);
  assert.match(php, /\$skipped\[\] = array\( 'label' => \$label/);
  assert.match(php, /woocommerce_before_calculate_totals/);
  assert.match(php, /ibtekr_design_variation_for\( \$product, /);
  // every line says its own variant in the cart, the order and the email, and the cart offers the way back to it (P5)
  assert.match(php, /'label' => \$label, 'edit' => \$edit/);
  assert.match(php, /'_ibtekr_design_label'/);
  assert.match(php, /\$value = 'D-' \. absint\( \$line\['ibtekr_design'\]\['no'\] \) \. \( '' !== \$label \? ' · ' \. \$label : '' \);/);
  // the columns and the locked write, in migrations that can run twice
  const sql = readFileSync('supabase/migrations/0909_design_cart_lines.sql', 'utf8');
  assert.match(sql, /add column if not exists lines jsonb/);
  const rows = readFileSync('supabase/migrations/0911_design_cart_rows.sql', 'utf8');
  assert.match(rows, /add column if not exists variant_key text/);
  assert.match(rows, /add column if not exists price integer/);
  assert.match(rows, /for update/);
  assert.match(rows, /create or replace function public\.design_cart_rows/);
});
