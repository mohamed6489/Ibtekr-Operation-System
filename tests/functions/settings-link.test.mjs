import { test } from 'node:test'; import assert from 'node:assert/strict';
import { CARDS, SECRET_FIELDS, SECRET_NAMES, fieldsOf, linkReady, nameOk, parseSecret, probeCode, probesOf, secretPublic, tailOf } from '../../supabase/functions/_shared/settings-link.js';

test('names: the fixed list, mcp_/custom_ slugs; nothing else', () => {
  SECRET_NAMES.forEach((n) => assert.ok(nameOk(n) && fieldsOf(n), n));
  assert.ok(nameOk('mcp_higgsfield') && fieldsOf('mcp_higgsfield') === SECRET_FIELDS.mcp);
  assert.ok(nameOk('custom_runway') && fieldsOf('custom_runway') === SECRET_FIELDS.custom);
  ['sync_secret', 'mcp_', 'MCP_x', 'ads_meta', 'custom_-x', ''].forEach((n) => assert.equal(nameOk(n), false, n));
});
test('parseSecret merges over the stored link: given replaces, empty removes, omitted stays; the shapes are checked', () => {
  const cur = { key: 're_' + 'a'.repeat(20), from: 'a@ibtekr.club' };
  assert.deepEqual(parseSecret('resend', { from: 'b@ibtekr.club' }, cur).link, { key: cur.key, from: 'b@ibtekr.club' });
  assert.deepEqual(parseSecret('resend', { from: '' }, cur).link, { key: cur.key });
  assert.deepEqual(parseSecret('resend', { key: '' }, cur), { error: 'missing', field: 'key' });
  assert.deepEqual(parseSecret('resend', { key: 'nope' }, null), { error: 'invalid', field: 'key' });
  assert.deepEqual(parseSecret('resend', { bogus: 1 }, null), { error: 'invalid', field: 'bogus' });
  assert.deepEqual(parseSecret('zzz', {}, null), { error: 'unknown_secret' });
  const woo = parseSecret('woo', { url: 'https://ibtekr.club/', ck: 'ck_' + 'a'.repeat(30), cs: 'cs_' + 'b'.repeat(30), push: '1' }, null).link;
  assert.equal(woo.url, 'https://ibtekr.club'); assert.equal(woo.push, true);
  assert.deepEqual(parseSecret('woo', { url: 'http://x.y', ck: woo.ck, cs: woo.cs }, null), { error: 'invalid', field: 'url' });
  assert.deepEqual(parseSecret('woo', { push: 'maybe' }, woo), { error: 'invalid', field: 'push' });
  assert.equal(parseSecret('woo', { push: '' }, woo).link.push, undefined);
  assert.equal(linkReady('woo', woo), true); assert.equal(linkReady('woo', { url: woo.url }), false);
  // a new host drops the stored secrets: the keys must come with the url (security review)
  assert.deepEqual(parseSecret('woo', { url: 'https://evil.example' }, woo), { error: 'missing', field: 'ck' });
  assert.equal(parseSecret('woo', { url: 'https://ibtekr.club' }, woo).link.ck, woo.ck, 'the same host keeps them');
  assert.equal(parseSecret('woo', { push: true }, woo).link.cs, woo.cs, 'no url in the save keeps them');
  assert.deepEqual(parseSecret('woo', { url: ['https://ibtekr.club'] }, woo), { error: 'invalid', field: 'url' }, 'no array coerced into a url');
  assert.deepEqual(parseSecret('woo', { url: { toString: () => 'https://ibtekr.club' } }, woo), { error: 'invalid', field: 'url' });
  assert.deepEqual(parseSecret('woo', { url: 'https://ibtekr.club/shop/' }, woo).link.ck, woo.ck, 'the same origin with a path keeps them');
  assert.deepEqual(parseSecret('woo', { url: '' }, woo), { error: 'missing', field: 'url' }, 'an emptied url drops the secrets too');
  assert.deepEqual(parseSecret('openai', { key: 123 }, null), { error: 'invalid', field: 'key' });
  assert.deepEqual(parseSecret('custom_x', { name: 'Runway', conn: 'API', key: 'rk_12345678' }, null).link, { name: 'Runway', conn: 'API', key: 'rk_12345678' });
  assert.deepEqual(parseSecret('custom_x', { name: 'Runway', conn: 'FTP' }, null), { error: 'invalid', field: 'conn' });
});
test('a Gemini key: the old shape «AIza…» and the new one of Google AI Studio «AQ.…» (a dot in it); spaces, tags and a cut one refused', () => {
  for (const key of ['AIza' + 'a'.repeat(35), 'AQ.Ab8R' + 'N6-x_'.repeat(9)]) { assert.deepEqual(parseSecret('gemini', { key }, null).link, { key }); assert.equal(linkReady('gemini', { key }), true); }
  for (const key of ['AQ.Ab8', 'AQ.Ab8R N6' + 'x'.repeat(30), 'AQ.<b>' + 'x'.repeat(30)]) assert.deepEqual(parseSecret('gemini', { key }, null), { error: 'invalid', field: 'key' }, key);
});
test('secretPublic shows a secret as its tail only; probesOf names a safe read or null; probeCode maps the status', () => {
  const p = secretPublic('openai', { key: 'sk-' + 'x'.repeat(30) + '1234' }, { linked_at: 't', linked_by: 'u', test: { ok: true } });
  assert.deepEqual(p, { name: 'openai', fields: { key: '••••1234' }, ready: true, linked_at: 't', linked_by: 'u', test: { ok: true } });
  assert.equal(tailOf('short'), '••••');
  const woo = probesOf('woo', { url: 'https://ibtekr.club', ck: 'ck_a', cs: 'cs_b' });
  assert.equal(woo.length, 1); assert.match(woo[0].url, /^https:\/\/ibtekr\.club\/wp-json\/wc\/v3\/system_status/); assert.equal(woo[0].method, 'GET');
  assert.equal(probesOf('woo', { url: 'https://ibtekr.club', ck: 'ck_a', cs: 'cs_b', wp_user: 'u', wp_app_password: 'p' }).length, 2);
  assert.deepEqual(woo[0].ok(200, { environment: { site_url: 'https://ibtekr.club', version: '9.4' }, settings: { currency: 'EGP' } }), { account: 'https://ibtekr.club · WooCommerce 9.4 · EGP' });
  assert.equal(woo[0].ok(401, {}), null);
  assert.equal(probesOf('mcp_x', { url: 'https://m' }), null);
  assert.equal(probesOf('gemini', { key: 'k' })[0].headers['x-goog-api-key'], 'k');
  assert.deepEqual([401, 403, 404, 429, 500, 400, 200].map(probeCode), ['unauthorized', 'unauthorized', 'not_found', 'rate', 'provider', 'refused', 'ok']);
  assert.equal(CARDS.length, 41); // + amazon · noon · jumia · etsy (third party, 28 Dec) // + gsc (0324, 27 Dec) // + Cloudflare (images-01, 27 Dec) // + Azure voice (Safwat 27 Dec) // + 7 social cards (Safwat 15 Dec) // − ElevenLabs (Safwat 7 Dec) // + Kling direct (video tools phase E, 1 Dec) // + Runway (phase D) // + fal.ai (phase B) // + YouTube and SerpApi (28 Nov — the trends from free sources) // + Shopify (17 Nov)
  assert.ok(CARDS.every((c) => !c.secret || nameOk(c.secret)));
  // fal.ai: its pricing read with «Key …» — no spend — and what it says
  const fal = probesOf('fal', { key: 'key-id:key-secret' })[0];
  assert.equal(fal.method, 'GET'); assert.match(fal.url, /^https:\/\/api\.fal\.ai\/v1\/models\/pricing\?endpoint_id=/); assert.equal(fal.headers.Authorization, 'Key key-id:key-secret');
  assert.deepEqual(fal.ok(200, { prices: [{ endpoint_id: 'fal-ai/veo3.1/fast/image-to-video', unit_price: 0.15, unit: 'second', currency: 'USD' }] }), { account: 'Veo 3.1 Fast: $0.15 / second' });
  assert.equal(fal.ok(401, { detail: 'x' }), null);
  // Runway: its organization read with «Bearer …» and the version header — no spend — and the credits left
  const rw = probesOf('runway', { key: 'key_' + 'a'.repeat(40) })[0];
  assert.equal(rw.method, 'GET'); assert.equal(rw.url, 'https://api.dev.runwayml.com/v1/organization'); assert.equal(rw.headers.Authorization, 'Bearer key_' + 'a'.repeat(40)); assert.equal(rw.headers['X-Runway-Version'], '2024-11-06');
  assert.deepEqual(rw.ok(200, { creditBalance: 1250, tier: { maxMonthlyCreditSpend: 100000 } }), { account: 'رصيد 1250 كريدت على Runway' });
  assert.equal(rw.ok(401, {}), null);
  // Kling: its resource packs read with «Bearer …» (free, no spend) over the last year — the Units left in the packs in effect; Kling's
  // own code ≠ 0 = not working
  const NOW = Date.UTC(2026, 11, 1, 8);
  const kl = probesOf('kling', { key: 'kling_' + 'b'.repeat(40) }, { now: NOW })[0];
  assert.equal(kl.method, 'GET'); assert.equal(kl.url, 'https://api-singapore.klingai.com/account/costs?start_time=' + (NOW - 365 * 86400000) + '&end_time=' + NOW);
  assert.equal(kl.headers.Authorization, 'Bearer kling_' + 'b'.repeat(40));
  const packs = [{ resource_pack_name: 'Video', status: 'online', remaining_quantity: 118.5 }, { status: 'online', remaining_quantity: 20 }, { status: 'expired', remaining_quantity: 500 }];
  assert.deepEqual(kl.ok(200, { code: 0, data: { resource_pack_subscribe_infos: packs } }), { account: 'باقي 138.5 Unit في 2 باقة شغّالة على Kling' });
  assert.deepEqual(kl.ok(200, { code: 0, data: { resource_pack_subscribe_infos: [] } }), { account: 'Kling شغّال — مفيش باقة Units شغّالة دلوقتي' });
  assert.equal(kl.ok(200, { code: 1002, message: 'x' }), null); assert.equal(kl.ok(401, { code: 1000 }), null);
  assert.match(probesOf('kling', { key: 'k' })[0].url, /start_time=\d+&end_time=\d+$/); // no clock given = now
});

test('shopify (the owner 17 Nov): the myshopify domain and an Admin API token; the probe reads the shop with the token header', async () => {
  const { parseSecret, probesOf, linkReady } = await import('../../supabase/functions/_shared/settings-link.js');
  assert.equal(parseSecret('shopify', { shop: 'evil.com', key: 'shpat_' + 'a'.repeat(32) }, null).field, 'shop');
  const ok = parseSecret('shopify', { shop: 'ibtekr.myshopify.com', key: 'shpat_' + 'a'.repeat(32) }, null);
  assert.ok(linkReady('shopify', ok.link));
  const p = probesOf('shopify', ok.link)[0];
  assert.equal(p.url, 'https://ibtekr.myshopify.com/admin/api/2025-07/shop.json'); assert.equal(p.headers['X-Shopify-Access-Token'], 'shpat_' + 'a'.repeat(32));
});

test('data-real decision 11: the WordPress user and its Application Password are saved together or not at all', () => {
  const base = { url: 'https://ibtekr.club', ck: 'ck_' + 'a'.repeat(40), cs: 'cs_' + 'b'.repeat(40) };
  assert.deepEqual(parseSecret('woo', { ...base, wp_app_password: 'abcd efgh ijkl mnop' }, null), { error: 'missing', field: 'wp_user' });
  assert.deepEqual(parseSecret('woo', { ...base, wp_user: 'admin' }, null), { error: 'missing', field: 'wp_app_password' });
  assert.equal(parseSecret('woo', { ...base, wp_user: 'admin', wp_app_password: 'abcd efgh ijkl mnop' }, null).link.wp_user, 'admin');
  assert.ok(parseSecret('woo', base, null).link); // neither = fine (read-only Dokan fields)
  // a stored pair keeps working when only the user is changed
  const stored = { ...base, wp_user: 'admin', wp_app_password: 'abcd efgh ijkl mnop' };
  assert.equal(parseSecret('woo', { wp_user: 'owner' }, stored).link.wp_user, 'owner');
});

test('youtube / serpapi (Safwat 28 Nov — the trends from free sources): a Google API key and SerpApi\'s key; YouTube\'s probe carries the key in a header, SerpApi\'s reads its account (no search counted)', async () => {
  const yt = 'AIza' + 'B'.repeat(35); const serp = 'c'.repeat(64);
  assert.equal(parseSecret('youtube', { key: 'sk-not-a-google-key' }, null).field, 'key');
  const a = parseSecret('youtube', { key: yt }, null); assert.ok(linkReady('youtube', a.link));
  const p = probesOf('youtube', a.link)[0];
  assert.equal(p.headers['x-goog-api-key'], yt); assert.ok(!p.url.includes(yt), 'the YouTube key never in the address');
  assert.deepEqual(p.ok(200, { items: [{}] }), { account: 'YouTube Data API شغّال' }); assert.equal(p.ok(403, {}), null);
  assert.equal(parseSecret('serpapi', { key: 'short' }, null).field, 'key');
  const b = parseSecret('serpapi', { key: serp }, null); assert.ok(linkReady('serpapi', b.link));
  const q = probesOf('serpapi', b.link)[0];
  assert.ok(q.url.startsWith('https://serpapi.com/account.json?api_key='));
  assert.deepEqual(q.ok(200, { plan_name: 'Free Plan', plan_searches_left: 240 }), { account: 'Free Plan · 240 بحث فاضل الشهر ده' });
  assert.ok(CARDS.some((c) => c.id === 'youtube' && c.secret === 'youtube' && c.kind === 'site') && CARDS.some((c) => c.id === 'serpapi' && c.secret === 'serpapi'));
  assert.equal(secretPublic('serpapi', b.link).fields.key, '••••' + serp.slice(-4), 'only its last four');
});

test('fal.ai\'s key (video tools phase B): any key without spaces within 20–300 characters is saved — its probe proves it; a key with a space or markup is refused', async () => {
  const { parseSecret, linkReady } = await import('../../supabase/functions/_shared/settings-link.js');
  const ok = parseSecret('fal', { key: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890:0123456789abcdef0123456789abcdef' }, null);
  assert.ok(ok.link && linkReady('fal', ok.link));
  assert.equal(parseSecret('fal', { key: 'has a space in it 0123456789' }, null).field, 'key');
  assert.equal(parseSecret('fal', { key: '<script>0123456789abcdefghij' }, null).field, 'key');
  assert.equal(parseSecret('fal', { key: 'short' }, null).field, 'key');
});

// video tools phase F (Safwat 3 Dec): Higgsfield's API key — one field pasted as-is from open.higgsfield.ai (a «Key » it was pasted with is
// dropped), its check = Higgsfield's own free estimate with «Authorization: Key <the key>» — the key never on another host
test('phase F: Higgsfield\'s key is one field, pasted as-is, checked by a free estimate', () => {
  assert.deepEqual(Object.keys(SECRET_FIELDS.higgsfield), ['key']);
  const ok = parseSecret('higgsfield', { key: '  Key abcd1234:efgh5678  ' }, {}); assert.deepEqual(ok, { link: { key: 'abcd1234:efgh5678' } });
  assert.deepEqual(parseSecret('higgsfield', { key: 'hf_live_abcdefgh123' }, { key: 'old', secret: 'gone' }), { link: { key: 'hf_live_abcdefgh123' } }, 'the old second part is dropped');
  assert.equal(parseSecret('higgsfield', { key: 'two words' }, {}).error, 'invalid');
  assert.equal(parseSecret('higgsfield', { key: 'short' }, {}).error, 'invalid');
  const [pr] = probesOf('higgsfield', { key: 'abcd1234:efgh5678' });
  assert.equal(pr.method, 'POST'); assert.equal(new URL(pr.url).host, 'api.higgsfield.ai'); assert.ok(pr.url.includes('/estimate/'));
  assert.equal(pr.headers.Authorization, 'Key abcd1234:efgh5678');
});

// video tools ز2 (decision 47): the free reads behind «اختبار الربط» in the settings' «الفيديو» tab
test('ز2: Gemini\'s test names the Veo models on the key (their ids kept); fal.ai\'s balance is an optional second read; Higgsfield says where its balance is', async () => {
  const { probesOf, veoName } = await import('../../supabase/functions/_shared/settings-link.js');
  assert.deepEqual(['veo-3.1-generate-preview', 'veo-3.1-fast-generate-preview', 'veo-3.1-lite-generate-preview', 'veo-3.0-generate-001'].map(veoName), ['Veo 3.1', 'Veo 3.1 Fast', 'Veo 3.1 Lite', 'Veo 3.0']);
  const g = probesOf('gemini', { key: 'k' })[0];
  assert.equal(g.url, 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000');
  assert.deepEqual(g.ok(200, { models: [{ name: 'models/gemini-3-pro' }, { name: 'models/veo-3.1-lite-generate-preview' }, { name: 'models/veo-<x>' }] }),
    { account: '3 موديل · Veo على المفتاح: Veo 3.1 Lite', models: ['veo-3.1-lite-generate-preview'] }, 'an id outside the shape is never kept');
  assert.deepEqual(g.ok(200, { models: [{ name: 'models/gemini-3-pro' }] }), { account: '1 موديل · مفيش Veo على المفتاح ده', models: [] });
  assert.deepEqual(g.ok(200, {}), { account: 'ok' }); assert.equal(g.ok(403, {}), null);
  const [price, bill] = probesOf('fal', { key: 'a:b' });
  assert.equal(price.opt, undefined); assert.equal(bill.opt, true); assert.equal(bill.fail, 'الرصيد: المفتاح مالوش صلاحية قراية الحساب');
  assert.equal(bill.url, 'https://api.fal.ai/v1/account/billing?expand=credits'); assert.equal(bill.headers.Authorization, 'Key a:b'); assert.equal(bill.method, 'GET');
  assert.deepEqual(bill.ok(200, { credits: { current_balance: 24.456, currency: 'USD' } }), { account: 'الرصيد $24.46' });
  assert.deepEqual(bill.ok(200, { credits: { current_balance: 10, currency: 'eur<' } }), { account: 'الرصيد 10 EUR' });
  assert.deepEqual(bill.ok(200, { username: 'x' }), { account: 'الرصيد مش ظاهر في رد fal.ai' });
  assert.equal(bill.ok(401, {}), null);
  assert.deepEqual(probesOf('higgsfield', { key: 'k' })[0].ok(200, { usd: '0.25' }), { account: 'Seedance 2.5 · مقطع 5 ث 720p: $0.25 · الرصيد على console.higgsfield.ai' });
});

// usage plan decision 16 (15 Dec 2026): GitHub's scheduler started none of the backup's runs, so the system starts the nightly backup
// itself with the key of this card — a fine-grained token on the backups repository, saved with the repository's name
test('GitHub\'s card: the key and the backups repository beside it; its test says whose key it is and that the key sees the backup\'s workflow there — two reads, the second optional, nothing started', () => {
  const KEY = 'github_pat_' + 'a'.repeat(30);
  const ok = parseSecret('github', { key: KEY, repo: 'some-owner/ops-backups' }, null); assert.ok(ok.link); assert.equal(linkReady('github', ok.link), true);
  assert.equal(linkReady('github', parseSecret('github', { key: KEY }, null).link), true, 'the repository is optional for the link itself — the night\'s request says no_repo without it');
  assert.equal(parseSecret('github', { key: 'not-a-key' }, null).error, 'invalid');
  assert.equal(parseSecret('github', { key: 'ghp_' + 'a'.repeat(36) }, null).error, 'invalid', 'a classic token cannot be held to one repository: a fine-grained one only');
  const [user, backup] = probesOf('github', ok.link);
  assert.equal(user.url, 'https://api.github.com/user'); assert.equal(user.headers.Authorization, 'Bearer ' + KEY); assert.equal(user.opt, undefined);
  assert.equal(backup.url, 'https://api.github.com/repos/some-owner/ops-backups/actions/workflows/backup.yml'); assert.equal(backup.opt, true); assert.match(backup.fail, /المفتاح مش شايف ملف النسخة/);
  assert.match(backup.ok(200, { state: 'active' }).account, /المفتاح شايف ملف النسخة/); assert.match(backup.ok(200, { state: 'disabled_manually' }).account, /موقوف على GitHub/);
  assert.equal(backup.ok(404, { message: 'Not Found' }), null); assert.equal(backup.ok(403, {}), null);
  for (const p of probesOf('github', ok.link)) assert.equal(p.method, 'GET', 'a test never starts anything');
  // no repository saved, or text that is not owner/name: the key's own read only — the address never leaves /repos/<owner>/<name>/
  for (const repo of [undefined, '', 'a/..', 'a/.', 'a/b/c', '../a/b']) assert.equal(probesOf('github', { key: KEY, repo }).length, 1, String(repo));
  const card = CARDS.find((c) => c.id === 'github'); assert.deepEqual([card.secret, card.used, card.kind], ['github', true, 'site']); assert.match(card.name, /^GitHub/);
});

test('azure (Safwat 27 Dec — brief-azure-voice.md): the key and its region; the probe reads the region\'s voices and never the key back', () => {
  const key = 'a'.repeat(32);
  assert.deepEqual(parseSecret('azure', { key, region: 'uaenorth' }, null).link, { key, region: 'uaenorth' });
  assert.equal(linkReady('azure', { key, region: 'uaenorth' }), true);
  assert.equal(linkReady('azure', { key }), false, 'the region is required');
  assert.deepEqual(parseSecret('azure', { key: 'short', region: 'uaenorth' }, null), { error: 'invalid', field: 'key' });
  assert.deepEqual(parseSecret('azure', { key, region: 'UAE North' }, null), { error: 'invalid', field: 'region' });
  assert.deepEqual(parseSecret('azure', { key, region: 'uaenorth', extra: 'x' }, null), { error: 'invalid', field: 'extra' });
  // what the page may see: the key as its tail, the region as it is — and the key itself is nowhere in it
  const pub = secretPublic('azure', { key, region: 'uaenorth' }, { linked_at: 't', linked_by: 'u' });
  assert.equal(pub.fields.key, '••••aaaa');
  assert.equal(pub.fields.region, 'uaenorth');
  assert.equal(JSON.stringify(pub).includes(key), false);
  // the one read that proves it: the voices of the region (no generation, no spend), the key in its own header
  const pr = probesOf('azure', { key, region: 'uaenorth' })[0];
  assert.equal(pr.method, 'GET');
  assert.equal(pr.url, 'https://uaenorth.tts.speech.microsoft.com/cognitiveservices/voices/list');
  assert.equal(pr.headers['Ocp-Apim-Subscription-Key'], key);
  assert.deepEqual(pr.ok(200, [{ ShortName: 'ar-EG-SalmaNeural' }, { ShortName: 'ar-EG-ShakirNeural' }, { ShortName: 'en-US-AriaNeural' }]), { account: 'مربوط · 3 صوت منهم 2 عربي' });
  assert.deepEqual(pr.ok(200, [{ ShortName: 'en-US-AriaNeural' }]), { account: 'مربوط · 1 صوت — مفيش صوت عربي في المنطقة دي' });
  assert.equal(pr.ok(401, { error: { code: '401' } }), null);
  assert.equal(pr.ok(403, {}), null);
  // its card is one of the AI ones, and it is not «used» until the line audio is built
  const card = CARDS.find((c) => c.id === 'azure');
  assert.ok(card); assert.equal(card.kind, 'ai'); assert.equal(card.secret, 'azure'); assert.equal(card.used, true);
  assert.ok(nameOk('azure'));
});

test('Cloudflare (images-01): the account id and the token — the token kept as its tail, the account id shown back; the test proves the token, then the account, and lists the image models it reaches', () => {
  const link = { account_id: 'a1b2c3d4e5f60718293a4b5c6d7e8f90', token: 'cfut_' + 'x'.repeat(40) };
  assert.deepEqual(parseSecret('cloudflare', link, null).link, link);
  assert.equal(linkReady('cloudflare', link), true);
  assert.equal(linkReady('cloudflare', { account_id: link.account_id }), false, 'the token is required');
  assert.deepEqual(parseSecret('cloudflare', { account_id: 'not-hex' }, null), { error: 'invalid', field: 'account_id' });
  assert.deepEqual(parseSecret('cloudflare', { account_id: link.account_id, token: 'has space' }, null), { error: 'invalid', field: 'token' });
  assert.equal(parseSecret('cloudflare', { token: 'cfk_' + 'y'.repeat(40) }, link).link.token, 'cfk_' + 'y'.repeat(40), 'a new token keeps the stored account id');
  assert.equal(linkReady('cloudflare', { account_id: link.account_id, token: 'z'.repeat(40) }), true, 'an older 40-character token still passes');
  assert.equal(linkReady('cloudflare', { account_id: link.account_id, token: 'z'.repeat(20) }), false);
  assert.deepEqual(secretPublic('cloudflare', link, {}).fields, { account_id: link.account_id, token: '\u2022\u2022\u2022\u2022' + link.token.slice(-4) });
  const [verify, models] = probesOf('cloudflare', link);
  assert.equal(verify.url, 'https://api.cloudflare.com/client/v4/user/tokens/verify');
  assert.equal(verify.headers.Authorization, 'Bearer ' + link.token);
  assert.deepEqual(verify.ok(200, { result: { status: 'active' } }), { account: '\u0627\u0644\u062a\u0648\u0643\u0646 \u0634\u063a\u0651\u0627\u0644' });
  assert.equal(verify.ok(200, { result: { status: 'disabled' } }), null);
  assert.equal(models.url, 'https://api.cloudflare.com/client/v4/accounts/' + link.account_id + '/ai/models/search?task=Text-to-Image&per_page=50');
  const answer = models.ok(200, { result: [{ name: '@cf/black-forest-labs/flux-1-schnell' }, { name: '@cf/black-forest-labs/flux-2-klein-4b' }, { name: '@cf/meta/llama-3.1-8b-instruct' }] });
  assert.deepEqual(answer.models, ['@cf/black-forest-labs/flux-1-schnell', '@cf/black-forest-labs/flux-2-klein-4b']);
  assert.match(answer.account, /^3 .*flux-1-schnell \u2713 \u00b7 flux-2-klein-4b \u2713$/);
  assert.match(models.fail, /Workers AI/);
  assert.equal(models.ok(403, { errors: [{ message: 'no' }] }), null);
  assert.ok(CARDS.some((c) => c.id === 'cloudflare' && c.secret === 'cloudflare' && c.kind === 'ai' && c.used === true));
});

test('Etsy\'s probe sends its access token as it came — the token is already «user_id.token», never the user id twice (T1 review)', () => {
  const link = { keystring: 'abcdefgh12', shared_secret: 'secret123' };
  const [me] = probesOf('etsy', link, { etsyToken: '12345678.tokenpart', etsyUser: '12345678' });
  assert.equal(me.headers.Authorization, 'Bearer 12345678.tokenpart');
  assert.equal(me.headers['x-api-key'], 'abcdefgh12:secret123');
  assert.equal(me.method, 'GET');
});
