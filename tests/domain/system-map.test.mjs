// «عقل السيستم» (Safwat 24 Nov): the groups' states from the system's own reads, the pauses, the site's plugins, today's events.
import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../../app/js/pages/system-map-domain.js');
const M = globalThis.IbtekrSysMap;
const NOW = Date.parse('2026-11-24T12:00:00Z');
const by = (sys, id) => sys.find((s) => s.id === id);

test('nothing linked: every group says so; the server and the tools are on; the code is watched from GitHub', () => {
  const sys = M.systemsOf({ now: NOW });
  assert.equal(sys.length, 12); // + the trends' free sources (0175)
  assert.equal(by(sys, 'site').state, 'unlinked'); assert.equal(by(sys, 'text').state, 'unlinked'); assert.equal(by(sys, 'mail').state, 'unlinked');
  assert.equal(by(sys, 'core').state, 'on'); assert.equal(by(sys, 'tools').state, 'on'); assert.equal(by(sys, 'code').state, 'idle');
  assert.match(M.coreLine(sys), /مش مربوطين/);
});
test('a linked key is on, a failed test is a problem, a pause in force is paused (an old one is not)', () => {
  const links = { resend: { ready: true }, bosta: { ready: true, test: { ok: false, error: 'unauthorized' } }, anthropic: { source: 'server' } };
  const sys = M.systemsOf({ now: NOW, links, paused: { anthropic: '2026-11-25T12:00:00Z', resend: '2026-11-20T00:00:00Z' } });
  assert.equal(by(sys, 'mail').state, 'on', 'a pause that ended is gone');
  assert.equal(by(sys, 'ship').state, 'err');
  assert.equal(by(sys, 'text').state, 'paused'); assert.match(by(sys, 'text').pausedTill, /لحد/);
});
test('the images: the provider a tool uses is not linked → a problem that names the tool; the bridge counts as Magnific', () => {
  const sys = M.systemsOf({ now: NOW, links: { magnific_api: { ready: true } }, providers: { image: { default: 'openai', tools: { studio: 'magnific' } } } });
  const im = by(sys, 'image'); assert.equal(im.state, 'err'); assert.match(im.err, /الكامبين \(OpenAI gpt-image\)/); assert.doesNotMatch(im.err, /الاستوديو/);
  const ok = by(M.systemsOf({ now: NOW, bridge: { linked: true }, providers: { image: { default: 'magnific' } } }), 'image'); assert.equal(ok.state, 'on');
});
test('the site: the plugins\' versions from the developer\'s check, an update shown, a plugin the system does not use added as idle; three failed syncs = a problem', () => {
  const wp = { at: '2026-11-24T06:00:00Z', core: { version: '6.8', latest: '6.9', update: true }, woo: { version: '10.3' }, theme: { name: 'WoodMart', version: '8.2' },
    plugins: [{ name: 'Dokan Lite', version: '4.0', active: true }, { name: 'Rank Math SEO', version: '1.0.250', latest: '1.0.251', update: true, active: true }, { name: 'Hello Dolly', version: '1.7', active: true }] };
  const site = by(M.systemsOf({ now: NOW, links: { woo: { ready: true } }, wp, syncErrors: 3 }), 'site');
  assert.equal(site.state, 'err'); assert.match(site.err, /3 مرات/);
  const p = (n) => site.parts.find((x) => x.name === n);
  assert.equal(p('WordPress').ver, '6.8'); assert.equal(p('WordPress').upd, '6.9'); assert.equal(p('WooCommerce').ver, '10.3'); assert.equal(p('Dokan').ver, '4.0');
  assert.equal(p('Rank Math SEO').upd, '1.0.251'); assert.equal(p('WoodMart').ver, '8.2'); assert.equal(p('Hello Dolly').state, 'idle');
});
test('Meta and the ads from the channels and the accounts; today\'s events counted per group', () => {
  const sys = M.systemsOf({ now: NOW, channels: [{ id: 'messenger', status: 'connected' }, { id: 'instagram', status: 'connected' }, { id: 'wa1', status: 'connected' }],
    ads: { meta: { linked: true, error: 'graph_1' }, tiktok: null, google: null },
    events: [{ action: 'order.status' }, { action: 'suborder.status' }, { action: 'cs.reply' }, { action: 'product.ai.image' }, { action: 'auth.login' }] });
  assert.equal(by(sys, 'meta').state, 'on'); assert.equal(by(sys, 'ads').state, 'err'); assert.match(by(sys, 'ads').err, /graph_1/);
  assert.equal(by(sys, 'site').today, 2); assert.equal(by(sys, 'meta').today, 1); assert.equal(by(sys, 'image').today, 1); assert.equal(by(sys, 'core').today, 1);
  assert.deepEqual(M.eventOf('order.status'), { sys: 'site', text: 'حالة أوردر اتغيّرت', out: false });
  assert.equal(M.eventOf('share.email').sys, 'mail');
  assert.deepEqual(M.eventOf('vendor.label.add'), { sys: 'core', text: 'حالة متابعة مبتكر اتغيّرت', out: false }); // 0178: a maker's follow-up label is the system's own, never the site's
  assert.equal(M.eventOf('vendor.update').sys, 'site');
  assert.deepEqual(M.eventOf('ai.agent.access'), { sys: 'core', text: 'صلاحية مساعد اتغيّرت', out: false }); // 0185: an assistant's access is the system's own
  assert.deepEqual(M.eventOf('mkt.rivals.ads'), { sys: 'trends', text: 'إعلانات المنافسين اتقرت من مكتبة ميتا', out: false }); // 0191: read through SerpApi — the trends' sources, not our own ads
  assert.deepEqual(M.eventOf('product.prices.scan'), { sys: 'trends', text: 'أسعار المنافسين اتقرت بجوجل لينس', out: false }); // 0192: a read through SerpApi — nothing of a product is written on the site
  assert.equal(M.eventOf('product.update').sys, 'site');
});

test('the trends\' free sources (0175): YouTube and SerpApi as one group — unlinked until a key is added, on when one is, paused by its card', () => {
  const by = (sys, id) => sys.find((s) => s.id === id);
  const none = by(M.systemsOf({ now: NOW }), 'trends');
  assert.equal(none.state, 'unlinked'); assert.equal(none.now, 'مش مربوطة'); assert.deepEqual(none.parts.map((p) => p.key), ['youtube', 'serpapi']);
  const one = by(M.systemsOf({ now: NOW, links: { youtube: { ready: true } } }), 'trends');
  assert.equal(one.parts[0].state, 'on'); assert.equal(one.now, 'YouTube');
  const paused = by(M.systemsOf({ now: NOW, links: { youtube: { ready: true }, serpapi: { ready: true } }, paused: { youtube: '2099-01-01T00:00:00Z' } }), 'trends');
  assert.equal(paused.parts[0].state, 'paused'); assert.equal(paused.parts[1].state, 'on');
});

test('0214 / 0215 — the WhatsApp numbers: the makers\' number on Meta or by QR as it was linked; a part per number the admin added, by its kind (the customers\' · the makers\' · the team\'s); the orders\' number gone; each number on Meta paused by its own key', () => {
  const base = by(M.systemsOf({ now: NOW }), 'meta');
  assert.deepEqual(base.parts.map((p) => p.name).slice(4), ['واتساب المبتكرين'], 'no rows: the numbers every project has — no orders\' number (0215)');
  assert.equal(base.parts[4].kind, 'جسر QR'); assert.equal(base.parts[4].state, 'idle');
  assert.deepEqual(base.pauseKeys, ['meta', 'wa1']);
  const channels = [{ id: 'wa1', status: 'connected', kind: 'meta', audience: 'customers' }, { id: 'wa2', status: 'connected', kind: 'meta', audience: 'vendors', name: 'واتساب 2 · المبتكرين' },
    { id: 'wa5', status: 'connected', kind: 'meta', audience: 'team', name: 'واتساب الفريق' }, { id: 'wa10', status: 'disconnected', kind: 'meta', audience: 'vendors', name: 'واتساب المصانع' },
    { id: 'wa4', status: 'connected', kind: 'meta', audience: 'customers', name: 'واتساب الفرع' }, { id: 'messenger', status: 'connected' }];
  const meta = by(M.systemsOf({ now: NOW, channels, paused: { wa4: '2099-01-01T00:00:00Z' } }), 'meta');
  const parts = meta.parts.slice(4);
  assert.deepEqual(parts.map((p) => [p.name, p.kind, p.state]), [['واتساب المبتكرين', 'Cloud API', 'on'], ['واتساب الفرع', 'Cloud API', 'paused'], ['واتساب الفريق', 'Cloud API', 'on'], ['واتساب المصانع', 'Cloud API', 'unlinked']]);
  assert.match(parts[0].role, /المبتكرين.*على Meta/); assert.match(parts[1].role, /العملاء/); assert.match(parts[2].role, /تنبيهات الفريق/); assert.match(parts[3].role, /المبتكرين/);
  assert.deepEqual(meta.pauseKeys, ['meta', 'wa1', 'wa2', 'wa4', 'wa5', 'wa10']);
  assert.equal(meta.state, 'on', 'an added number never decides the group (the page and WhatsApp 1 do)');
  // the makers' number moved to the customers (cs_wa_number_set): its own name and job
  const moved = by(M.systemsOf({ now: NOW, channels: [{ id: 'wa2', status: 'disconnected', kind: 'qr', audience: 'customers', name: 'واتساب 2 · العملاء' }] }), 'meta');
  assert.equal(moved.parts[4].name, 'واتساب 2 · العملاء'); assert.match(moved.parts[4].role, /العملاء/); assert.deepEqual(moved.pauseKeys, ['meta', 'wa1']);
});
