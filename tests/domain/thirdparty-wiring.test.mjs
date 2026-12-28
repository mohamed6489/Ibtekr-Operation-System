// «الطرف التالت» wired end to end, read from the files (T1 — 0329 · the page · the menu · the settings cards · the map · the teacher).
// A page that exists but is not in index.html, or a permission the menu does not ask for, is the kind of half-wiring a live click finds
// and a test should. Every assertion names the file it reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (p) => readFileSync(p, 'utf8');
const SQL = read('supabase/migrations/0329_thirdparty.sql');
const PAGE = read('app/js/pages/thirdparty.js');
const CSS = read('app/css/thirdparty.css');

test('index.html loads the rules before the page, the adapter beside the other adapters, and the stylesheet', () => {
  const html = read('app/index.html');
  const rules = html.indexOf('js/pages/thirdparty-rules.js');
  const page = html.indexOf('js/pages/thirdparty.js');
  assert.ok(rules > 0, 'thirdparty-rules.js is loaded');
  assert.ok(page > rules, 'the rules load before the page that uses them');
  assert.ok(html.includes('js/adapter/thirdparty.js'), 'the adapter is loaded');
  assert.ok(html.includes('css/thirdparty.css'), 'the stylesheet is loaded');
  assert.ok(existsSync('app/js/pages/thirdparty.js') && existsSync('app/js/adapter/thirdparty.js'));
});

test('the menu asks for thirdparty.view, and the icon it names exists in the kit', () => {
  const app = read('app/js/blocks/28-app.js');
  assert.match(app, /\['store', 'الطرف التالت', 'thirdparty'\]/, 'a menu row after «المنتجات»');
  assert.match(app, /thirdparty: 'thirdparty\.view'/);
  const kit = read('app/js/blocks/10-ui-kit.js');
  assert.match(kit, /\bstore: 'M/, 'the store icon is in the kit');
});

test('the page registers itself on «thirdparty» with three tabs and no console.log', () => {
  assert.match(PAGE, /IBPages\.register\('thirdparty'/);
  for (const t of ['products', 'orders', 'report']) assert.ok(PAGE.includes("'" + t + "'"), 'the ' + t + ' tab');
  assert.doesNotMatch(PAGE, /console\.log/, 'no console.log on the path');
  assert.doesNotMatch(read('app/js/adapter/thirdparty.js'), /console\.log/);
  assert.doesNotMatch(PAGE, /https:\/\/stage\.|mock|dummy|TODO/i, 'no mock data on the path');
});

test('the CSS keeps to the thp- prefix and the tokens — never the bare tp- the code map forbids', () => {
  assert.match(CSS, /\.thp-/, 'the classes are thp-');
  assert.doesNotMatch(CSS, /(^|\n)\s*\.tp-/, 'no .tp- selector (code map §9: thp-) — the comment that says so is allowed');
  assert.doesNotMatch(CSS, /#[0-9a-fA-F]{3,6}\b/, 'tokens, not raw colours');
});

test('0329: the six tables, the eight functions and their argument names', () => {
  for (const t of ['tp_stores', 'tp_rates', 'tp_products', 'tp_prices', 'tp_orders', 'tp_pushes']) {
    assert.match(SQL, new RegExp('create table if not exists public\\.' + t + '\\b'), t);
    assert.match(SQL, /create trigger %I_live/, 'the live trigger name for ' + t);
  }
  assert.match(SQL, /public\.live_changed\(%L\)/);
  assert.match(SQL, /'thirdparty'\);?/, 'the triggers announce the thirdparty domain');
  {
  }
  const fns = {
    tp_state: [],
    tp_store: ['p_store'],
    tp_products_list: ['p_store', 'p_state', 'p_q', 'p_limit'],
    tp_rate_set: ['p_store', 'p_category', 'p_pct', 'p_since'],
    tp_product_link: ['p_store', 'p_product', 'p_sku', 'p_asin', 'p_barcode', 'p_method', 'p_name'],
    tp_product_unlink: ['p_store', 'p_product'],
    tp_price_set: ['p_store', 'p_product', 'p_price', 'p_commission', 'p_margin', 'p_maker'],
    tp_status_push: ['p_store', 'p_order', 'p_status'],
  };
  for (const [fn, args] of Object.entries(fns)) {
    const m = SQL.match(new RegExp('create or replace function public\\.' + fn + '\\(([^)]*)\\)', 'i'));
    assert.ok(m, fn + ' is defined');
    for (const a of args) assert.match(m[1], new RegExp('\\b' + a + '\\b'), fn + ' names ' + a);
  }
  assert.match(SQL, /alter table public\.orders add column if not exists sold_on text/i);
  assert.match(SQL, /orders_sold_on_chk/, 'the value is checked (site · the four shops · null)');
});

test('0329: the permission rows, and the four secret names the shops need', () => {
  assert.match(SQL, /thirdparty\.view/);
  assert.match(SQL, /thirdparty\.manage/);
  for (const k of ['amazon', 'noon', 'jumia', 'etsy']) assert.match(SQL, new RegExp("'" + k + "'"), 'app_secret_name_ok accepts ' + k);
  // the role's row: admin and ops, view and manage — the T1 proposal, marked as such in the header
  assert.match(SQL, /update public\.roles r set permissions = d\.perms \|\| r\.permissions/, 'the row is merged into the roles, not overwriting the rest');
  assert.match(SQL, /\('admin', '\{"thirdparty\.view":"F","thirdparty\.manage":"F"\}'/);
});

test('settings-link: the four cards exist, with their secret names and a probe each', async () => {
  const L = await import('../../supabase/functions/_shared/settings-link.js');
  for (const k of ['amazon', 'noon', 'jumia', 'etsy']) {
    assert.ok(L.SECRET_NAMES.includes(k), k + ' is a secret name');
    const card = L.CARDS.find((c) => c.id === k);
    assert.ok(card, k + ' has a card');
    assert.equal(card.secret, k);
    assert.ok(L.fieldsOf(k) && Object.keys(L.fieldsOf(k)).length, k + ' has fields');
  }
  // a refused probe is never a green: the four shops answer 401/403 with nothing
  for (const k of ['amazon', 'noon', 'jumia', 'etsy']) {
    const p = L.probesOf(k, {})[0];
    assert.ok(p && p.url, k + ' has a probe');
    assert.equal(p.ok(401, {}), null, k + ': a refused key says nothing');
    assert.equal(p.ok(403, {}), null, k + ': a refused key says nothing');
  }
});

test('the settings page: a card for each shop, the noon JSON field, and the Etsy button that leaves for its consent', () => {
  const p = read('app/js/blocks/17-page-settings.js');
  for (const k of ['lwa_secret', 'refresh_token', 'shared_secret', 'access_token', 'sa_json']) assert.ok(p.includes(k), k + ' is treated as secret');
  assert.match(p, /function etsyLink\(\)/);
  assert.match(p, /etsyStart\(location\.origin \+ '\/thirdparty-callback\.html'\)/);
  assert.ok(existsSync('app/thirdparty-callback.html') && existsSync('app/js/pages/thirdparty-callback.js'));
  const cb = read('app/js/pages/thirdparty-callback.js');
  assert.match(cb, /etsy_callback/);
});

test('the callback page is served from the app root, which is the address the OAuth start sends', () => {
  const html = read('app/thirdparty-callback.html');
  assert.match(html, /thirdparty-callback\.js/);
  const fn = read('supabase/functions/settings-admin/index.ts');
  assert.match(fn, /etsy_start/);
  assert.match(fn, /etsy_callback/);
  assert.match(fn, /etsyPkce\(\)/, 'the start mints a PKCE pair');
  assert.match(read('supabase/functions/_shared/tp-auth.js'), /code_challenge_method: 'S256'/);
});

test('the map and the teacher know the page (system-map-domain, teach-map-data, teacher)', () => {
  const sm = read('app/js/pages/system-map-domain.js');
  assert.match(sm, /الطرف التالت/);
  assert.match(sm, /thirdparty/);
  const td = read('app/js/pages/teach-map-data.js');
  assert.match(td, /P\('thirdparty'/);
  assert.match(td, /BUTTONS\.thirdparty|thirdparty:\s*\{/);
  const teacher = read('app/js/pages/teacher.js');
  assert.match(teacher, /\['الطرف التالت'/);
});

test('the rules file runs in a bare context and answers with the whole API the code map names', () => {
  const G = {}; G.globalThis = G;
  runInNewContext(read('app/js/pages/thirdparty-rules.js'), G);
  const R = G.IBThirdPartyRules;
  for (const k of ['PLATFORM_KEYS', 'SOLD_ON_LABELS', 'TP_STATES', 'STATUS_MAP', 'isPlatform', 'tpStateLabel', 'soldOnLabel', 'toPlatformStatus', 'fromPlatformStatus', 'matchName', 'matchOf', 'bestMatch', 'rateOf', 'platformPrice', 'marginOf', 'imageFault', 'sheetHeaders', 'sheetRow', 'dedupeKey', 'actionsOf']) {
    assert.ok(R[k] !== undefined, k + ' is exported');
  }
});
