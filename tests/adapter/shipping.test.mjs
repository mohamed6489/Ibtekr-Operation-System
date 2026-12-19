import { test } from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
// shipping.js (Safwat 7 Dec — docs/superpowers/plans/2026-12-07-shipping-tracking.md task 2): the shipping companies — the page's check
// is 0237's, the tracking link puts the number in {tracking}, the stages' shown names come from «القوائم والحالات», and the server's
// refusals come back as words (Bosta is never deleted, a company with shipments neither).
const src = readFileSync(new URL('../../app/js/adapter/shipping.js', import.meta.url), 'utf8');
const mig = readFileSync(new URL('../../supabase/migrations/0237_shipping_companies.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../../supabase/migrations/0262_instapay_account.sql', import.meta.url), 'utf8'); // 0262 adds «حساب انستاباي»
const settings = readFileSync(new URL('../../app/js/adapter/settings.js', import.meta.url), 'utf8');
const block17 = readFileSync(new URL('../../app/js/blocks/17-page-settings.js', import.meta.url), 'utf8');
const bosta = readFileSync(new URL('../../supabase/functions/_shared/bosta.js', import.meta.url), 'utf8');

const BOSTA = { id: 'bosta', name: 'بوسطة', kind: 'api', logo: null, track_url: 'https://bosta.co/tracking-shipments?shipment-number={tracking}', account: 'حساب بوسطة', active: true, builtin: true, sort: 0 };
function load({ rows = [BOSTA], rpc = async () => ({ data: 'c1', error: null }), labels = {} } = {}) {
  const calls = []; const logs = []; const events = [];
  const client = {
    from: () => { const q = { select: () => q, order: () => q, then: (res, rej) => Promise.resolve({ data: rows, error: null }).then(res, rej) }; return q; },
    rpc: async (name, args) => { calls.push({ name, args: JSON.parse(JSON.stringify(args)) }); return rpc(name, args); },
  };
  const window = { IBSupabase: { client }, IBActivity: { log: (a, b, c) => logs.push({ a, c }) }, IBSettings: { statusLabel: (k, v) => (k === 'ship' ? labels[v] || null : null) } };
  const document = { dispatchEvent: (e) => events.push(e.type) };
  class CustomEvent { constructor(type) { this.type = type; } }
  runInNewContext(src, { window, document, CustomEvent, Promise, JSON, Object, Array, String, Number, Set, Map, encodeURIComponent });
  return { S: window.IBShipping, calls, logs, events };
}

test('loads the companies and gives the tracking link with the number in {tracking}', async () => {
  const { S, events } = load({ rows: [BOSTA, { id: 'c9', name: 'أوبر', kind: 'manual', track_url: 'https://example.com/track', account: 'أوبريشن', active: false, builtin: false, sort: 1 }] });
  await S.load();
  assert.equal(S.ready(), true); assert.deepEqual(Array.from(S.list(), (x) => x.id), ['bosta', 'c9']); assert.deepEqual(Array.from(S.active(), (x) => x.id), ['bosta']);
  assert.equal(S.linkOf('bosta', '7023601'), 'https://bosta.co/tracking-shipments?shipment-number=7023601');
  assert.equal(S.linkOf('c9', '55'), 'https://example.com/track'); // no {tracking}: the link as it is
  assert.equal(S.linkOf('bosta', 'a b<'), ''); assert.equal(S.linkOf('nope', '1'), ''); assert.equal(S.linkOf('bosta', ''), '');
  assert.ok(events.includes('ib:shipping'));
});

test('a row with a link or logo the server would never keep is shown without it', async () => {
  const { S } = load({ rows: [{ ...BOSTA, track_url: 'javascript:alert(1)', logo: 'data:image/svg+xml;base64,PHN2Zz4=' }] });
  await S.load(); const r = S.get('bosta'); assert.equal(r.trackUrl, ''); assert.equal(r.logo, '');
});

test('the page check = 0237: name 2–40 with no <>, https link, one of the five accounts, a PNG / JPG / WebP data logo, a name not taken', async () => {
  const { S } = load(); await S.load();
  assert.equal(S.check({ name: 'x' }), 'name'); assert.equal(S.check({ name: 'شركة <b>' }), 'name');
  assert.equal(S.check({ name: 'شركة', trackUrl: 'http://x.com/{tracking}' }), 'track_url');
  assert.equal(S.check({ name: 'شركة', account: 'حساب تاني' }), 'account');
  assert.equal(S.check({ name: 'شركة', logo: 'data:image/svg+xml;base64,PHN2Zz4=' }), 'logo');
  assert.equal(S.check({ name: ' بوسطة ' }), 'exists'); assert.equal(S.check({ id: 'bosta', name: 'بوسطة' }), null);
  assert.equal(S.check({ name: 'أوبر', trackUrl: 'https://x.com/{tracking}', account: 'أوبريشن', logo: 'data:image/png;base64,AAAA' }), null);
  // the same accounts as the migrations' check (0237 + 0262)
  for (const a of S.ACCOUNTS) assert.ok(mig.includes("'" + a + "'"), a);
});

test('save sends the RPC once with the server names; a refusal comes back as words', async () => {
  const { S, calls, logs } = load(); await S.load();
  const r = await S.save({ name: '  أوبر   تجربة ', trackUrl: 'https://x.com/{tracking}', account: 'أوبريشن', active: false });
  assert.equal(r.ok, true); assert.equal(calls[0].name, 'shipping_company_save');
  assert.deepEqual(calls[0].args, { p: { id: null, name: 'أوبر تجربة', logo: null, track_url: 'https://x.com/{tracking}', account: 'أوبريشن', active: false } });
  assert.equal(logs[0].a, 'settings.ship.add');
  const bad = load({ rpc: async () => ({ data: null, error: { code: '23505', message: 'invalid: name taken' } }) }); await bad.S.load();
  const r2 = await bad.S.save({ name: 'شركة تانية' }); assert.equal(r2.ok, false); assert.equal(r2.reason, 'exists');
  const bad2 = load({ rpc: async () => ({ data: null, error: { code: '22023', message: 'invalid: track_url' } }) }); await bad2.S.load();
  assert.equal((await bad2.S.save({ name: 'شركة تالتة' })).reason, 'track_url');
});

test('Bosta is never deleted (no call); a company with shipments comes back «in_use»', async () => {
  const { S, calls } = load(); await S.load();
  const r = await S.remove('bosta'); assert.equal(r.reason, 'builtin'); assert.equal(calls.length, 0);
  const used = load({ rows: [BOSTA, { id: 'c1', name: 'مندوب', kind: 'manual', account: 'حساب البنك', active: true, sort: 1 }], rpc: async () => ({ data: null, error: { code: '23503', message: 'in_use' } }) });
  await used.S.load(); const r2 = await used.S.remove('c1'); assert.equal(r2.reason, 'in_use'); assert.match(r2.message, /وقّفها/);
});

test('the 12 stages = the tracking table\'s and Bosta map\'s; their shown names come from «القوائم والحالات»', async () => {
  const { S } = load({ labels: { waiting: 'مستني الكابتن' } });
  assert.equal(S.STAGES.length, 12); // decision 27: «damaged»
  for (const k of S.STAGES) assert.ok(bosta.includes("'" + k + "'"), k);
  assert.equal(S.stageName('waiting'), 'مستني الكابتن'); assert.equal(S.stageName('transit'), 'transit'); // (no settings name → the key)
  // the settings adapter and block 17 carry the same 12 with the same default names
  const keys = /STATUS_KINDS\.ship = \[([^\]]+)\]/.exec(settings)[1].match(/'([a-z]+)'/g).map((x) => x.slice(1, -1));
  assert.deepEqual(keys, Array.from(S.STAGES));
  const shownOf = (s) => /ship: (\{ label: [^}]+\})/.exec(s)[1];
  assert.equal(shownOf(settings), shownOf(block17));
});
