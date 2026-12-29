import { test } from 'node:test'; import assert from 'node:assert/strict';
import { redact, scrubText, maskUrl, summarizeOrder, summarizeStore, summarizeWebhook, pickSample, run } from '../../tools/woo-probe.mjs';
// tools/woo-probe.mjs offline: the pure helpers, and run() against a stub fetch (the staging site is never reached from tests).
const PII = ['Mona', 'Adel', 'Nile Co', '12 Nile St', 'Flat 3', 'mona@example.com', '01000000001', 'call after 5', '10.1.2.3', 'Mona Adel 12 Nile St', 'vendor@example.com', '01111111111', 'secret-token'];
const person = () => ({ first_name: 'Mona', last_name: 'Adel', company: 'Nile Co', address_1: '12 Nile St', address_2: 'Flat 3', city: 'Cairo', state: 'C', postcode: '11511', country: 'EG', email: 'mona@example.com', phone: '01000000001' });
const order = (id, parent_id = 0, meta = []) => ({
  id, number: String(id), status: 'processing', created_via: parent_id ? 'dokan' : 'checkout', date_created: '2026-10-20T10:00:00', date_modified: '2026-10-20T11:00:00',
  parent_id, payment_method: 'cod', payment_method_title: 'الدفع عند الاستلام', total: '250.00', currency: 'EGP', customer_id: 3,
  billing: person(), shipping: { ...person(), email: undefined }, customer_note: 'call after 5', customer_ip_address: '10.1.2.3',
  line_items: [{ id: 1, name: 'Secret Lamp', quantity: 2, total: '200.00' }, { id: 2, name: 'Rug', quantity: 1, total: '50.00' }],
  meta_data: [{ id: 9, key: '_billing_address_index', value: 'Mona Adel 12 Nile St' }, ...meta],
});
const SUB_META = [{ id: 10, key: '_dokan_vendor_id', value: '7' }, { id: 11, key: '_dokan_commission_rate', value: { a: 1 } }, { id: 12, key: '_dokan_admin_fee', value: '12.5' }, { id: 13, key: '_dokan_extra', value: [1, 2] }, { id: 14, key: 'shipping_fee_recipient', value: 'seller' }];

test('redact replaces personal fields at any depth and keeps the rest (input untouched)', () => {
  const o = order(5);
  const r = redact(o);
  assert.equal(r.billing.phone, '<redacted>');
  assert.equal(r.shipping.address_1, '<redacted>');
  assert.equal(r.customer_note, '<redacted>');
  assert.equal(r.line_items[0].quantity, 2);
  assert.equal(r.line_items[0].name, 'Secret Lamp'); // redact itself keeps names; summarizeOrder never prints line items
  assert.equal(r.id, 5);
  assert.equal(r.billing.city, 'Cairo');
  assert.equal(o.billing.phone, '01000000001');
  for (const k of ['first_name', 'last_name', 'email', 'phone', 'address_1', 'address_2', 'company']) assert.equal(r.billing[k], '<redacted>', k);
  assert.deepEqual(redact({ a: [{ note: 'x', b: { billing_email: 'y', customer_ip_address: 'z', address: { street_1: 's' } } }], n: null, q: 1 }),
    { a: [{ note: '<redacted>', b: { billing_email: '<redacted>', customer_ip_address: '<redacted>', address: '<redacted>' } }], n: null, q: 1 });
});

test('summarizeOrder keeps only the allowed keys; meta keys, billing/shipping key names, line count', () => {
  const s = summarizeOrder(order(5, 0, [{ id: 10, key: '_dokan_vendor_id', value: '7' }]));
  assert.deepEqual(Object.keys(s), ['id', 'number', 'status', 'created_via', 'date_created', 'date_modified', 'parent_id', 'payment_method', 'payment_method_title', 'total', 'currency', 'line_items_count', 'meta_keys', 'billing_keys', 'shipping_keys']);
  assert.equal(s.line_items_count, 2);
  assert.deepEqual(s.meta_keys, ['_billing_address_index', '_dokan_vendor_id']);
  assert.deepEqual(s.billing_keys, Object.keys(person()));
  assert.ok(s.shipping_keys.includes('phone'));
  for (const v of PII) assert.ok(!JSON.stringify(s).includes(v), v);
});

test('summarizeOrder on a sub-order adds dokan_meta: every _dokan* entry, objects/arrays as their type', () => {
  const s = summarizeOrder(order(6, 5, SUB_META));
  assert.equal(s.parent_id, 5);
  assert.deepEqual(s.dokan_meta, { _dokan_vendor_id: '7', _dokan_commission_rate: '<object>', _dokan_admin_fee: '12.5', _dokan_extra: '<array>' });
  assert.deepEqual(s.meta_keys, ['_billing_address_index', '_dokan_vendor_id', '_dokan_commission_rate', '_dokan_admin_fee', '_dokan_extra', 'shipping_fee_recipient']);
  assert.deepEqual(summarizeOrder({ id: 1 }), { id: 1, number: null, status: null, created_via: null, date_created: null, date_modified: null, parent_id: null, payment_method: null, payment_method_title: null, total: null, currency: null, line_items_count: 0, meta_keys: [], billing_keys: [], shipping_keys: [] });
});

test('summarizeStore and summarizeWebhook keep their fields only (webhook target: registrable host only)', () => {
  assert.deepEqual(summarizeStore({ id: 7, store_name: 'متجر', enabled: true, registered: '2025-01-01 10:00:00', email: 'vendor@example.com', phone: '01111111111', payment: { bank: {} } }),
    { id: 7, store_name: 'متجر', enabled: true, registered: '2025-01-01 10:00:00' });
  assert.deepEqual(summarizeWebhook({ id: 3, name: 'Order updated', topic: 'order.updated', status: 'active', delivery_url: 'https://u:p@hook.example.com/in?token=secret-token', secret: 'x' }),
    { id: 3, name: 'Order updated', topic: 'order.updated', status: 'active', delivery_url: 'https://<redacted>.example.com/<redacted>?<redacted>' });
  const zap = maskUrl('https://hooks.zapier.com/hooks/catch/123/abcSECRET/');
  assert.equal(zap, 'https://<redacted>.zapier.com/<redacted>');
  assert.ok(!zap.includes('abcSECRET') && !zap.includes('/hooks/catch/123'));
  assert.equal(maskUrl('https://eo1a2b3c4d5e6f.m.pipedream.net'), 'https://<redacted>.pipedream.net');
  assert.equal(maskUrl('https://ibtekr.club/'), 'https://ibtekr.club');
  assert.equal(maskUrl('https://shop.example.com.eg/wc#x'), 'https://<redacted>.example.com.eg/<redacted>?<redacted>');
  assert.equal(maskUrl('http://10.0.0.5:8080/h'), 'http://10.0.0.5:8080/<redacted>');
  assert.equal(maskUrl('not a url'), '<redacted>');
  assert.equal(summarizeWebhook({}).delivery_url, null);
  assert.equal(maskUrl(12345), '<redacted>'); assert.equal(maskUrl({ href: 'https://x.example.com/s' }), '<redacted>'); assert.equal(maskUrl(''), '');
});

test('scrubText masks emails, phone-like digit runs, query credentials and WC keys in free text', () => {
  assert.equal(scrubText('write to ops@example.com or call +20 100 000 0001 / 01000000001'), 'write to <redacted> or call <redacted> / <redacted>');
  assert.equal(scrubText('https://x.example.com/?consumer_key=ck_abcdef123456&consumer_secret=cs_abcdef123456&token=T0K&a=1'),
    'https://x.example.com/?consumer_key=<redacted>&consumer_secret=<redacted>&token=<redacted>&a=1');
  assert.equal(scrubText('{"consumer_key":"ck_abcdef123456","key":"x","api_key=abc"}'), '{"consumer_key":"<redacted>","key":"x","api_key=<redacted>"}');
  assert.equal(scrubText('order 1234 on line 12, HTTP 401'), 'order 1234 on line 12, HTTP 401');
  assert.equal(scrubText('Authorization: Basic Y2tfdGVzdDpjc190ZXN0 / bearer abc.def-123_x'), 'Authorization: <redacted> / <redacted>');
  assert.equal(scrubText('اتصل على ٠١٠٠٠٠٠٠٠٠١ أو ۰۱۰۰۰۰۰۰۰۰۱'), 'اتصل على <redacted> أو <redacted>');
  assert.deepEqual(redact({ code: 'x', data: { secret: 's', consumer_key: 'ck', token: 't', status: 401 } }), { code: 'x', data: { secret: '<redacted>', consumer_key: '<redacted>', token: '<redacted>', status: 401 } });
});

test('pickSample returns at most n, in order', () => {
  assert.deepEqual(pickSample([1, 2, 3, 4], 3), [1, 2, 3]);
  assert.deepEqual(pickSample([1, 2], 3), [1, 2]);
  assert.deepEqual(pickSample([], 3), []);
  assert.deepEqual(pickSample(null, 3), []);
});

// ---- run() against a stub fetch ----
const ENV = { WOO_URL: 'https://stage.example.com/', WOO_CK: 'ck_test', WOO_CS: 'cs_test' };
const json = (body, { status = 200, total, pages } = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...(total != null && { 'x-wp-total': String(total) }), ...(pages != null && { 'x-wp-totalpages': String(pages) }) } });
const PAGE1 = [order(12), order(11, 10, SUB_META), order(10, 0, [{ id: 1, key: 'has_sub_order', value: '1' }]), order(9), order(8), order(7)];
const PAGE2 = [order(6, 5, SUB_META), order(5), order(4, 3, SUB_META), order(3, 2, SUB_META)];
function stubFetch(overrides = {}) {
  const calls = [];
  const routes = {
    'wc/v3/reports/orders/totals': () => json([{ slug: 'processing', name: 'قيد التنفيذ', total: 4 }, { slug: 'ready-for-shipping', name: 'جاهز للشحن', total: 2 }]),
    'wc/v3/orders?per_page=1': () => json([{ id: 12 }], { total: 57, pages: 57 }),
    'wc/v3/orders?per_page=20': (u) => json(u.searchParams.get('page') === '2' ? PAGE2 : PAGE1, { total: 26, pages: 2 }),
    'dokan/v1/stores': () => json([{ id: 7, store_name: 'متجر', enabled: true, registered: '2025-01-01 10:00:00', email: 'vendor@example.com', phone: '01111111111' }], { total: 1, pages: 1 }),
    'wc/v3/products': () => json([{ id: 1 }], { total: 140, pages: 140 }),
    'wc/v3/webhooks': () => json([{ id: 3, name: 'sync', topic: 'order.updated', status: 'active', delivery_url: 'https://hook.example.com/in?token=secret-token' }], { total: 1, pages: 1 }),
    ...overrides,
  };
  const fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    const u = new URL(url);
    const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + '/wp-json/'.length);
    const key = Object.keys(routes).find((k) => { const [p, q] = k.split('?'); return p === path && (!q || u.search.includes(q)); });
    if (!key) throw new Error('unexpected request ' + url);
    return routes[key](u);
  };
  return { fetch, calls };
}
async function probe(env = ENV, overrides) {
  const out = [], err = []; const { fetch, calls } = stubFetch(overrides);
  const code = await run({ env, fetch, out: (s) => out.push(s), err: (s) => err.push(s) });
  return { code, out, err, calls, parsed: out.map((l) => ({ section: l.slice(0, l.indexOf(' ')), data: JSON.parse(l.slice(l.indexOf(' ') + 1)) })) };
}

test('run prints the seven sections, one JSON line each, with no personal data, over Basic auth', async () => {
  const { code, out, err, calls, parsed } = await probe();
  assert.equal(code, 0); assert.deepEqual(err, []);
  assert.deepEqual(parsed.map((p) => p.section), ['statuses', 'orders_since', 'parents_sample', 'subs_sample', 'stores', 'products_total', 'webhooks']);
  for (const l of out) { assert.ok(!l.includes('\n')); for (const v of PII) assert.ok(!l.includes(v), v + ' leaked in: ' + l); }
  const by = Object.fromEntries(parsed.map((p) => [p.section, p.data]));
  assert.deepEqual(by.statuses.items[1], { slug: 'ready-for-shipping', name: 'جاهز للشحن', total: 2 });
  assert.deepEqual(by.orders_since, { after: '2026-10-01T00:00:00', total: 57 });
  assert.deepEqual(by.parents_sample.items.map((o) => o.id), [12, 10, 9]);
  assert.deepEqual(by.subs_sample.items.map((o) => o.id), [11, 6, 4]); // page 1 had one sub-order, so page 2 was read
  assert.equal(by.subs_sample.scanned, 10); assert.equal(by.subs_sample.found, 4);
  assert.equal(by.subs_sample.items[0].dokan_meta._dokan_vendor_id, '7');
  assert.ok(!('dokan_meta' in by.parents_sample.items[0]));
  assert.deepEqual(by.stores, { total: 1, count: 1, items: [{ id: 7, store_name: 'متجر', enabled: true, registered: '2025-01-01 10:00:00' }] });
  assert.deepEqual(by.products_total, { total: 140 });
  assert.equal(by.webhooks.items[0].delivery_url, 'https://<redacted>.example.com/<redacted>?<redacted>');
  const auth = 'Basic ' + Buffer.from('ck_test:cs_test').toString('base64');
  for (const c of calls) { assert.equal(c.init.headers.Authorization, c.url.includes("/wp-json/dokan/") ? undefined : auth); assert.match(c.url, /^https:\/\/stage\.example\.com\/wp-json\/(wc\/v3|dokan\/v1)\//); assert.ok(!c.url.includes('ck_test') && !c.url.includes('cs_test')); assert.ok(!c.init.method || c.init.method === 'GET'); }
  const urls = calls.map((c) => new URL(c.url));
  const since = urls.find((u) => u.searchParams.get('per_page') === '1' && u.pathname.endsWith('/orders'));
  assert.equal(since.searchParams.get('after'), '2026-10-01T00:00:00');
  assert.equal(urls.filter((u) => u.searchParams.get('per_page') === '20').length, 2);
  assert.ok(urls.every((u) => !u.searchParams.has('parent')));
  assert.equal(urls.find((u) => u.pathname.endsWith('/stores')).searchParams.get('per_page'), '100');
  assert.equal(urls.find((u) => u.pathname.endsWith('/webhooks')).searchParams.get('per_page'), '50');
});

test('run reads one page only when it already holds 3 sub-orders', async () => {
  const page = [order(12), order(11, 10, SUB_META), order(10), order(9, 8, SUB_META), order(8), order(7, 6, SUB_META)];
  const { code, calls, parsed } = await probe(ENV, { 'wc/v3/orders?per_page=20': () => json(page, { total: 40, pages: 2 }) });
  assert.equal(code, 0);
  assert.equal(calls.filter((c) => c.url.includes('per_page=20')).length, 1);
  assert.deepEqual(parsed.find((p) => p.section === 'subs_sample').data.items.map((o) => o.id), [11, 9, 7]);
});

test('a non-2xx prints ERROR {section, status, body ≤200}, the other sections still run, exit 1', async () => {
  const long = { code: 'woocommerce_rest_cannot_view', message: 'x'.repeat(300), data: { status: 401, email: 'mona@example.com' } };
  const { code, out, parsed } = await probe(ENV, { 'dokan/v1/stores': () => json(long, { status: 401 }), 'wc/v3/products': () => new Response('<html>Bad Gateway</html>', { status: 502 }) });
  assert.equal(code, 1);
  assert.deepEqual(parsed.map((p) => p.section), ['statuses', 'orders_since', 'parents_sample', 'subs_sample', 'ERROR', 'ERROR', 'webhooks']);
  const [e1, e2] = parsed.filter((p) => p.section === 'ERROR').map((p) => p.data);
  assert.equal(e1.section, 'stores'); assert.equal(e1.status, 401); assert.ok(e1.body.length <= 200); assert.match(e1.body, /woocommerce_rest_cannot_view/);
  assert.deepEqual(e2, { section: 'products_total', status: 502, body: 'Bad Gateway' }); // tags stripped
  for (const l of out) assert.ok(!l.includes('mona@example.com'));
});

test('a failing orders page errors both sample sections; a thrown fetch is status 0', async () => {
  const { code, parsed } = await probe(ENV, { 'wc/v3/orders?per_page=20': () => json({ code: 'x' }, { status: 500 }), 'wc/v3/webhooks': () => { throw new TypeError('fetch failed'); } });
  assert.equal(code, 1);
  const errs = parsed.filter((p) => p.section === 'ERROR').map((p) => p.data);
  assert.deepEqual(errs.map((e) => [e.section, e.status]), [['parents_sample', 500], ['subs_sample', 500], ['webhooks', 0]]);
  assert.match(errs[2].body, /fetch failed/);
});

const HOOKS = [{ id: 3, name: 'sync', topic: 'order.updated', status: 'active', delivery_url: 'https://hook.example.com/in?token=SECRET-TOKEN' }];
const NOTICE = '<br />\n<b>Notice</b>:  Undefined index: x in <b>/var/www/html/wp-content/plugins/p.php</b> on line <b>12</b><br />\n';
const raw = (text, { status = 200, total = 1 } = {}) => new Response(text, { status, headers: { 'x-wp-total': String(total) } });
const noLeak = (out, words) => { for (const l of out) for (const w of words) assert.ok(!l.includes(w), w + ' leaked in: ' + l); };

test('a 2xx body with junk around its JSON: WARN (lengths only) then the section, never the body', async () => {
  for (const [body, prefix_len, suffix_len] of [[JSON.stringify(HOOKS) + NOTICE, 0, NOTICE.length], [NOTICE + JSON.stringify(HOOKS), NOTICE.length, 0]]) {
    const { code, out, parsed } = await probe(ENV, { 'wc/v3/webhooks': () => raw(body) });
    assert.equal(code, 0);
    noLeak(out, ['SECRET-TOKEN', 'Notice', '/var/www', 'Undefined']);
    const i = parsed.findIndex((p) => p.section === 'WARN');
    assert.deepEqual(parsed[i].data, { section: 'webhooks', issue: 'junk around JSON', prefix_len, suffix_len });
    assert.equal(parsed[i + 1].section, 'webhooks');
    assert.equal(parsed[i + 1].data.items[0].delivery_url, 'https://<redacted>.example.com/<redacted>?<redacted>');
    assert.equal(parsed.filter((p) => p.section === 'WARN').length, 1);
  }
  const broken = JSON.stringify(HOOKS).slice(0, -2) + NOTICE; // still unparseable after trimming
  const { code, out, parsed } = await probe(ENV, { 'wc/v3/webhooks': () => raw(broken) });
  assert.equal(code, 1);
  noLeak(out, ['SECRET-TOKEN', 'Notice', '/var/www', 'hook.example.com']);
  assert.deepEqual(parsed.at(-1), { section: 'ERROR', data: { section: 'webhooks', status: 200, body: 'not JSON', length: broken.length, prefix: '', suffix_len: 0 } });
});

test('a 2xx pure-HTML body: ERROR with its length and a scrubbed ≤80-char prefix, nothing after it', async () => {
  const html = '<!doctype html><html><body><p>Contact admin@example.com / 01000000001</p><div>' + 'x'.repeat(40) + '</div><p>token=SECRET-TOKEN tail-marker mona@example.com</p></body></html>';
  const { code, out, parsed } = await probe(ENV, { 'wc/v3/reports/orders/totals': () => raw(html) });
  assert.equal(code, 1);
  assert.deepEqual(parsed[0], { section: 'ERROR', data: { section: 'statuses', status: 200, body: 'not JSON', length: html.length, prefix: 'Contact <redacted> / <redacted>', suffix_len: 0 } });
  noLeak(out, ['SECRET-TOKEN', 'tail-marker', 'admin@example.com', 'mona@example.com', '01000000001', 'xxxx', '<p>', 'doctype']);
  assert.equal(parsed.length, 7);
});

test('a non-2xx HTML page is tag-stripped and scrubbed (emails, phones, keys, tokens)', async () => {
  const page = '<html><body><h1>Maintenance</h1> Write to ops@example.com or call +20 100 000 0001. Retry https://x.example.com/?consumer_key=ck_abcdef123456&token=T0KEN-SECRET</body></html>';
  const { code, out, parsed } = await probe(ENV, { 'wc/v3/products': () => raw(page, { status: 503 }) });
  assert.equal(code, 1);
  const e = parsed.find((p) => p.section === 'ERROR').data;
  assert.equal(e.section, 'products_total'); assert.equal(e.status, 503); assert.ok(e.body.length <= 200);
  assert.equal(e.body, 'Maintenance Write to <redacted> or call <redacted>. Retry https://x.example.com/?consumer_key=<redacted>&token=<redacted>');
  noLeak(out, ['ops@example.com', '100 000 0001', 'ck_abcdef123456', 'T0KEN-SECRET', '<h1>']);
});

test('a non-2xx WAF page loses its <script>/<style> blocks', async () => {
  const page = '<html><head><style>body{color:red}</style><script type="text/javascript">var t="abc"; if (a<b) go();</script></head><body>Blocked by firewall</body></html>';
  const { parsed } = await probe(ENV, { 'wc/v3/products': () => raw(page, { status: 403 }) });
  assert.deepEqual(parsed.find((p) => p.section === 'ERROR').data, { section: 'products_total', status: 403, body: 'Blocked by firewall' });
});

test('the probe masks its own header, keys and host in every free-text path', async () => {
  const b64 = Buffer.from('ck_test:cs_test').toString('base64');
  const echo = `Bad request. Headers: Authorization: Basic ${b64}; Host: stage.example.com; keys ck_test cs_test`;
  const { code, out, parsed } = await probe(ENV, {
    'wc/v3/reports/orders/totals': () => raw(echo, { status: 400 }), // non-2xx text
    'wc/v3/orders?per_page=1': () => raw(`<p>stage.example.com ${b64} ck_test</p>`), // 2xx not-JSON prefix
    'dokan/v1/stores': () => json({ message: `denied for ${b64} at https://stage.example.com/wp-json`, ck: 'ck_test' }, { status: 401 }), // non-2xx JSON
    'wc/v3/webhooks': () => { throw new Error('connect to stage.example.com failed, auth ' + b64); }, // thrown fetch
  });
  assert.equal(code, 1);
  noLeak(out, [b64, 'ck_test', 'cs_test', 'stage.example.com', 'Y2tf']);
  assert.deepEqual(parsed.filter((p) => p.section === 'ERROR').map((p) => p.data.section), ['statuses', 'orders_since', 'stores', 'webhooks']);
  assert.equal(parsed[0].data.body, 'Bad request. Headers: Authorization: Basic <redacted>; Host: <redacted>; keys <redacted> <redacted>');
});

test('WOO_URL in a subdirectory: requests go to <dir>/wp-json/, trailing slashes, query and fragment dropped', async () => {
  const { code, calls } = await probe({ ...ENV, WOO_URL: 'https://stage.example.com/shop//?x#y' });
  assert.equal(code, 0);
  for (const c of calls) {
    assert.ok(c.url.startsWith('https://stage.example.com/shop/wp-json/'), c.url);
    assert.ok(!c.url.includes('#') && !c.url.includes('//wp-json') && !new URL(c.url).searchParams.has('x'), c.url);
  }
});

test('a missing X-WP-Total on orders_since / products_total is an ERROR, exit 1', async () => {
  const { code, parsed } = await probe(ENV, { 'wc/v3/orders?per_page=1': () => json([{ id: 12 }]), 'wc/v3/products': () => json([{ id: 1 }]) });
  assert.equal(code, 1);
  assert.deepEqual(parsed.filter((p) => p.section === 'ERROR').map((p) => p.data), [
    { section: 'orders_since', status: 200, body: 'missing X-WP-Total header' },
    { section: 'products_total', status: 200, body: 'missing X-WP-Total header' },
  ]);
});

test('missing or non-https env exits 2 before any request', async () => {
  for (const env of [{}, { ...ENV, WOO_CS: '' }, { ...ENV, WOO_URL: 'http://stage.example.com' }, { ...ENV, WOO_URL: 'not a url' }, { ...ENV, WOO_URL: 'https://admin:pw-secret@stage.example.com' }]) {
    const { code, out, err, calls } = await probe(env);
    assert.equal(code, 2); assert.deepEqual(out, []); assert.equal(calls.length, 0); assert.equal(err.length, 1);
    assert.ok(!err[0].includes('cs_test') && !err[0].includes('ck_test') && !err[0].includes('pw-secret'));
  }
  assert.match((await probe({ ...ENV, WOO_URL: 'https://admin:pw-secret@stage.example.com' })).err[0], /user:pass@/);
  assert.match((await probe({ WOO_URL: 'https://x.example.com' })).err[0], /WOO_CK, WOO_CS/);
});

test('importing the module makes no request and sets no exit code', async () => {
  const real = globalThis.fetch; let hit = 0;
  globalThis.fetch = async () => { hit++; throw new Error('network at import'); };
  try { await import('../../tools/woo-probe.mjs?fresh=1'); } finally { globalThis.fetch = real; }
  assert.equal(hit, 0);
  assert.ok(process.exitCode === undefined || process.exitCode === 0, 'main guard fired on import: exitCode ' + process.exitCode);
});

test('PROBE=products: shapes, meta key names, schema names and totals only — never a product value; GET / OPTIONS only', async () => {
  const prod = { id: 501, name: 'Secret Lamp', sku: 'IBTK-SECRET', regular_price: '777', meta_data: [{ id: 1, key: '_size_image', value: 'https://x/secret.jpg' }], store: { id: 44, shop_name: 'متجر سري' } };
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(init.method);
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    if (init.method === 'OPTIONS') return path === 'wc/v3/products' ? json({ schema: { properties: { name: { type: 'string' }, total_sales: { type: ['integer', 'string'], readonly: true } } } }) : json({ code: 'no' }, { status: 404 });
    if (path === 'wc/v3/products' && u.searchParams.get('type') === 'variable') return json([{ id: 77 }], { total: 1 });
    if (path === 'wc/v3/products') return json([prod], { total: 9 });
    if (path === 'wc/v3/products/77/variations') return json([{ id: 78, sku: 'VAR-SECRET', meta_data: [{ key: '_v', value: 'x' }] }], { total: 2 });
    if (path === 'wc/v3/products/attributes') return json([{ id: 1, slug: 'pa_color', name: 'Color' }]);
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'products' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.deepEqual(Object.keys(by), ['product_shape', 'variation_shape', 'schema_wc', 'ERROR', 'totals', 'taxonomies']);
  assert.deepEqual(by.product_shape.meta_keys, ['_size_image']);
  assert.deepEqual(by.product_shape.shape.store, { id: 'number', shop_name: 'string:filled' });
  assert.deepEqual(by.variation_shape.meta_keys, ['_v']);
  assert.deepEqual(by.schema_wc, { name: 'string', total_sales: 'integer|string:readonly' });
  assert.equal(by.totals['status=trash'], 9);
  assert.deepEqual(by.taxonomies.attributes, ['pa_color:Color']);
  assert.equal(code, 1); // schema_dokan 404 is an ERROR line
  const text = out.join('\n');
  for (const secret of ['Secret Lamp', 'IBTK-SECRET', '777', 'secret.jpg', 'متجر سري', 'VAR-SECRET']) assert.ok(!text.includes(secret), secret);
  assert.ok(calls.every((m) => m === 'GET' || m === 'OPTIONS'));
});

test('PROBE=earning: commission / earning route names, dokan/v1/commission for one product (seller and admin) as numbers, the store rate — no name; GET only', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(init.method);
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    if (path === 'dokan/v1') return json({ routes: { '/dokan/v1/commission': {}, '/dokan/v1/stores': {}, '/dokan/v1/reports/earning': {} } });
    if (path === 'dokan/v2' || path === 'dokan/v3') return json({ code: 'rest_no_route' }, { status: 404 });
    if (path === 'wc/v3/products') return json([{ id: 501, name: 'Secret Lamp', type: 'simple', price: '17500', store: { id: 44, shop_name: 'متجر سري' }, meta_data: [] }], { total: 1 });
    if (path === 'dokan/v1/stores/44') return json({ store_name: 'متجر سري', admin_commission_type: 'fixed', admin_commission: '35', admin_additional_fee: '' });
    if (path === 'dokan/v1/commission') {
      assert.equal(u.searchParams.get('product_id'), '501'); assert.equal(u.searchParams.get('amount'), '17500');
      return json(u.searchParams.get('context') === 'seller' ? '11375' : 6125);
    }
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'earning' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(by.earning_routes['dokan/v1'], ['/dokan/v1/commission', '/dokan/v1/reports/earning']);
  assert.equal(by.earning_routes['dokan/v2'].status, 404);
  assert.deepEqual({ seller: by.earning_product.seller, admin: by.earning_product.admin, rate: by.earning_product.store_commission.rate }, { seller: 11375, admin: 6125, rate: '35' });
  const text = out.join('\n');
  for (const secret of ['Secret Lamp', 'متجر سري']) assert.ok(!text.includes(secret), secret);
  assert.ok(calls.every((m) => m === 'GET'));
});

test('PROBE=studio: WordPress routes / product type / product schema without the WC header, Rank Math keys as filled / empty — never a value; read-only', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    calls.push({ path, method: init.method, auth: 'Authorization' in (init.headers || {}) });
    if (path === '') return json({ namespaces: ['wp/v2', 'wc/v3', 'rankmath/v1'], routes: { '/wp/v2/product': {}, '/wp/v2/product/(?P<id>[\\d]+)': {}, '/wp/v2/media': {}, '/rankmath/v1/updateMeta': {}, '/wp/v2/posts': {} } });
    if (path === 'wp/v2/types/product') return json({ rest_base: 'product', rest_namespace: 'wp/v2', supports: { title: true, author: true } });
    if (path === 'wp/v2/product') return json({ schema: { properties: { author: { type: 'integer' }, title: { type: 'object' } } } });
    if (path === 'wc/v3/products') return json([{ id: 9, name: 'Secret Lamp', meta_data: [{ key: 'rank_math_title', value: 'Secret SEO title' }, { key: 'rank_math_description', value: '' }, { key: '_price', value: '1' }] }], { total: 1 });
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'studio' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(by.wp_routes.product, ['/wp/v2/product', '/wp/v2/product/(?P<id>[\\d]+)']);
  assert.deepEqual(by.wp_routes.media, ['/wp/v2/media']);
  assert.deepEqual(by.wp_product_type.supports_keys, ['title', 'author']);
  assert.deepEqual(by.seo_meta.keys, { rank_math_title: 'filled', rank_math_description: 'empty' });
  const text = out.join('\n');
  for (const secret of ['Secret Lamp', 'Secret SEO title']) assert.ok(!text.includes(secret), secret);
  assert.ok(calls.every((c) => c.method === 'GET' || c.method === 'OPTIONS'));
  assert.ok(calls.filter((c) => !c.path.startsWith('wc/')).every((c) => !c.auth), 'no WC header on WordPress paths');
});

test('PROBE=studio2: attributes with their term names, POST arguments of products / categories / variations, a variable product, the media route — GET / OPTIONS only', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    calls.push({ path, method: init.method, auth: 'Authorization' in (init.headers || {}) });
    if (path === 'wc/v3/products/attributes') return json([{ id: 1, name: 'Color', slug: 'pa_color', type: 'select' }], { total: 1 });
    if (path === 'wc/v3/products/attributes/1/terms') return json([{ id: 5, name: 'Beige', slug: 'beige' }], { total: 1 });
    if (path === 'wc/v3/products' && init.method === 'OPTIONS') return json({ endpoints: [{ methods: ['GET'], args: { page: {} } }, { methods: ['POST'], args: { name: {}, lang: {}, translation_of: {} } }] });
    if (path === 'wc/v3/products/categories') return json({ endpoints: [{ methods: ['POST'], args: { name: {}, parent: {} } }] });
    if (path === 'wc/v3/products' && u.searchParams.get('type') === 'variable') return json([{ id: 7, sku: 'IBTAR0999', lang: 'en', translations: { ar: 8 }, attributes: [{ id: 1, name: 'Color', variation: true, visible: true, options: ['Beige', 'Black'] }] }], { total: 1 });
    if (path === 'wc/v3/products/7/variations' && init.method === 'GET') return json([{ id: 71, sku: 'IBTARBE0999', attributes: [{ id: 1, name: 'Color', option: 'Beige' }] }], { total: 1 });
    if (path === 'wc/v3/products/7/variations') return json({ endpoints: [{ methods: ['POST'], args: { attributes: {}, sku: {} } }] });
    if (path === 'wp/v2/media') return json({ endpoints: [{ methods: ['GET'], args: {} }, { methods: ['POST'], args: { title: {}, alt_text: {} } }] });
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'studio2' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(by.attributes.items[0], { id: 1, name: 'Color', slug: 'pa_color', type: 'select', terms: { total: 1, names: ['Beige'] } });
  assert.deepEqual(by.product_post_args[1], { methods: ['POST'], args: ['lang', 'name', 'translation_of'] });
  assert.deepEqual(by.category_post_args[0].args, ['name', 'parent']);
  assert.deepEqual(by.variable_sample.items[0].variations, [{ sku: 'IBTARBE0999', attributes: [{ id: 1, name: 'Color', option: 'Beige' }] }]);
  assert.equal(by.variable_sample.items[0].attributes[0].options, 2);
  assert.deepEqual(by.variation_post_args[0].args, ['attributes', 'sku']);
  assert.deepEqual(by.media_route[1].args, ['alt_text', 'title']);
  assert.ok(calls.every((c) => c.method === 'GET' || c.method === 'OPTIONS'));
  assert.ok(calls.filter((c) => c.path.startsWith('wp/')).every((c) => !c.auth), 'no WC header on WordPress paths');
});

test('PROBE=cart (phase 6.5): the REST namespaces, the cart-like routes and the active plugin names + versions — no cart row, no customer; GET only', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(init.method);
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    if (path === '') return json({ namespaces: ['wp/v2', 'wc/v3', 'dokan/v1', 'wcar/v1'], routes: { '/wc/v3/orders': {}, '/wcar/v1/carts': {}, '/wcar/v1/carts/(?P<id>\\d+)': {}, '/wp/v2/posts': {}, '/woodmart/v1/abandoned-carts': {} } });
    if (path === 'wp/v2/types') return json({ post: {}, product: {}, wd_abandoned_cart: {} });
    if (path === 'wc/v3/system_status') return json({ environment: { version: '9.4.1', wp_version: '6.7' }, active_plugins: [{ plugin: 'woocommerce/woocommerce.php', name: 'WooCommerce', version: '9.4.1', author_name: 'Automattic' }, { plugin: 'woo-cart-abandonment-recovery/cart-abandonment-recovery.php', name: 'WooCommerce Cart Abandonment Recovery', version: '1.3.2' }, { plugin: 'dokan-lite/dokan.php', name: 'Dokan', version: '3.14' }] });
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'cart' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(Object.keys(by), ['namespaces', 'cart_routes', 'theme_routes', 'post_types', 'active_plugins']);
  assert.deepEqual(by.theme_routes.items, ['/woodmart/v1/abandoned-carts']); assert.deepEqual(by.post_types.cart_like, ['wd_abandoned_cart']);
  assert.deepEqual(by.namespaces.items, ['dokan/v1', 'wc/v3', 'wcar/v1', 'wp/v2']);
  assert.deepEqual(by.cart_routes.items, ['/wcar/v1/carts', '/wcar/v1/carts/(?P<id>\\d+)', '/woodmart/v1/abandoned-carts']);
  assert.deepEqual(by.active_plugins.cart_like, [{ name: 'WooCommerce Cart Abandonment Recovery', version: '1.3.2' }]);
  assert.deepEqual(by.active_plugins.names, ['Dokan', 'WooCommerce', 'WooCommerce Cart Abandonment Recovery']);
  assert.ok(!out.join('\n').includes('Automattic'), 'authors are not printed');
  assert.ok(calls.every((m) => m === 'GET'));
});

test('PROBE=swatch (17 Nov): the brand term routes, REST taxonomies, term arguments and meta KEYS — never a meta value; GET / OPTIONS only', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(init.method);
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9);
    if (path === '') return json({ namespaces: ['wp/v2', 'wc/v3'], routes: { '/wp/v2/pa_brand': {}, '/wp/v2/posts': {}, '/wc/v3/products/attributes/(?P<attribute_id>[\\d]+)/terms': {} } });
    if (path === 'wp/v2/taxonomies') return json({ pa_brand: { rest_base: 'pa_brand', rest_namespace: 'wp/v2', types: ['product'] } });
    if (path === 'wp/v2/pa_brand' && init.method === 'OPTIONS') return json({ endpoints: [{ methods: ['POST'], args: { name: {}, meta: {} } }], schema: { properties: { meta: { properties: { image: {} } } } } });
    if (path === 'wp/v2/pa_brand') return json([{ id: 5, name: 'Gemy', meta: { image: 'https://site.example/wp-content/uploads/secret.png', color: null } }]);
    if (path === 'wc/v3/products/attributes' && init.method === 'GET') return json([{ id: 3, slug: 'pa_brand', name: 'Product Brand', type: 'select' }]);
    if (path === 'wc/v3/products/attributes/3/terms' && init.method === 'OPTIONS') return json({ endpoints: [{ methods: ['POST'], args: { name: {} } }] });
    if (path === 'wc/v3/products/attributes/3/terms') return json([{ id: 5, name: 'Gemy', slug: 'gemy' }]);
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'swatch' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(by.swatch_routes.items, ['/wc/v3/products/attributes/(?P<attribute_id>[\\d]+)/terms', '/wp/v2/pa_brand']);
  assert.deepEqual(by.rest_taxonomies.items, [{ slug: 'pa_brand', rest_base: 'pa_brand', rest_namespace: 'wp/v2', types: ['product'] }]);
  assert.deepEqual(by.brand_term_rest.pa_brand.meta, ['image']);
  assert.deepEqual(by.brand_term_rest.pa_brand_item.meta, { image: 'string', color: 'null' });
  assert.deepEqual(by.wc_brand_attribute.term_keys, ['id', 'name', 'slug']);
  assert.ok(!out.join('\n').includes('secret.png'), 'no meta value printed');
  assert.ok(calls.every((m) => m === 'GET' || m === 'OPTIONS'));
});

// storefront-0, output 6: the ledger's rule against what Dokan reports for every staging order — counts only, the log is public.
const rated = (total, rate, more = {}) => ({ id: 1, name: 'Secret Lamp', quantity: more.qty ?? 1, total: String(total), meta_data: [
  { key: '_dokan_commission_source', value: more.source ?? 'vendor' }, { key: '_dokan_commission_type', value: more.type ?? 'fixed' }, { key: '_dokan_commission_rate', value: String(rate) }, { key: '_dokan_additional_fee', value: String(more.fee ?? '') },
  ...(more.coupon ? [{ key: '_dokan_coupon_info', value: { green10: more.coupon } }] : [])] });
const fromUs = (discount) => ({ discount, coupon_commissions_type: 'from_admin' });
const golden = [
  { id: 900, parent_id: 0, status: 'completed', date_created_gmt: '2026-10-02T09:00:00', shipping_total: '95', refunds: [], line_items: [rated(719, 40)], meta_data: [] },
  { id: 901, parent_id: 0, status: 'completed', date_created_gmt: '2026-10-03T09:00:00', shipping_total: '0', refunds: [], line_items: [rated(1069, 40)], meta_data: [{ key: 'has_sub_order', value: '1' }] }, // Dokan split it: 902 and 903
  { id: 902, parent_id: 901, status: 'completed', date_created_gmt: '2026-10-03T09:00:00', shipping_total: '0', refunds: [], line_items: [rated(647, 40, { coupon: fromUs(72) })], meta_data: [] },
  { id: 903, parent_id: 901, status: 'cancelled', date_created_gmt: '2026-10-03T09:00:00', shipping_total: '0', refunds: [], line_items: [rated(350, 30, { source: 'global' })], meta_data: [] },
];

test('PROBE=golden: every order the rule and Dokan agree on is counted, a difference is described without an amount; GET only, nothing named', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push(init.method);
    const u = new URL(url); const path = u.pathname.slice(u.pathname.indexOf('/wp-json/') + 9), page = Number(u.searchParams.get('page'));
    const paged = (rows) => { const r = json(rows.slice((page - 1) * 2, page * 2), { total: rows.length }); r.headers.set('x-wp-totalpages', String(Math.ceil(rows.length / 2))); return r; };
    if (path === 'wc/v3/orders') { assert.ok(!/billing|shipping,|customer/.test(u.searchParams.get('_fields'))); return paged(golden); }
    if (path === 'wc-analytics/reports/orders') { assert.deepEqual(u.searchParams.getAll('status_is[]').sort(), ['cancelled', 'completed']); return paged([{ order_id: 900, vendor_earning: '431', admin_commission: '383' }, { order_id: 902, vendor_earning: '431' }, { order_id: 903, vendor_earning: '180' }]); }
    return json({ code: 'rest_no_route' }, { status: 404 });
  };
  const out = [];
  const code = await run({ env: { ...ENV, PROBE: 'golden' }, fetch, out: (s) => out.push(s), err: () => {} });
  const by = Object.fromEntries(out.map((l) => [l.slice(0, l.indexOf(' ')), JSON.parse(l.slice(l.indexOf(' ') + 1))]));
  assert.equal(code, 0);
  assert.deepEqual(by.golden_orders, { read: 4 });
  assert.deepEqual(by.golden_compared, { orders: 4, split: 1, no_lines: 0, no_result: 0, compared: 3, same: 2, results: 3, with_maker_share: 3 });
  assert.deepEqual(by.golden_same, { 'vendor · fixed · shipping': [1, 1], 'vendor · fixed · coupon · part of an order': [1, 1], 'global · fixed · part of an order': [0, 1] });
  assert.deepEqual(by.golden_different, { 'global · fixed · part of an order | 2026-10 | cancelled | less for the maker, 20% of the order': 1 }); // 245 by the rule, 180 there
  const text = out.join('\n');
  for (const s of ['Secret Lamp', '719', '431', '350', '900', '902', 'green10']) assert.ok(!text.includes(s), s);
  assert.ok(calls.every((m) => m === 'GET'));
});
