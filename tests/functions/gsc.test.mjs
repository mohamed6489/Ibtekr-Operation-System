// gsc: the Search Console link (Safwat 27 Dec — «نوصل Search Console، ويكون لها مكان في شاشة الربط بالمنصات»). The key is a
// service account's JSON, so the card's test mints a token before it reads the properties list — the one probe whose credential is
// signed rather than sent. The signing itself is _shared/gsc.js; the request shape is asserted here with a fake fetch, so nothing
// here needs Google to be up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { GSC_SCOPE, TOKEN_MINUTES, claimsOf, queryOf, saOf, sitesOf, tokenOf } from '../../supabase/functions/_shared/gsc.js';

const pem = () => generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const SA = () => { const k = pem(); return JSON.stringify({ type: 'service_account', client_email: 'ibtekr-seo@ibtekr-ops.iam.gserviceaccount.com', private_key: k.privateKey }); };

test('a key is a service account\'s or it is not a key — nothing is "tried"', () => {
  assert.ok(saOf(SA()));
  assert.equal(saOf('{oops'), null);
  assert.equal(saOf(JSON.stringify({ client_email: 'a@gmail.com', private_key: 'x' })), null, 'a personal address is not a service account');
  assert.equal(saOf(JSON.stringify({ client_email: 'a@b.iam.gserviceaccount.com', private_key: 'not a pem' })), null);
  assert.equal(saOf(null), null);
});

test('the claims: read-only scope, the token endpoint as audience, and 55 minutes', () => {
  const sa = saOf(SA()); const c = claimsOf(sa, Date.parse('2026-12-27T16:00:00Z'));
  assert.equal(c.scope, GSC_SCOPE);
  assert.equal(c.aud, 'https://oauth2.googleapis.com/token');
  assert.equal(c.iss, sa.client_email);
  assert.equal(c.exp - c.iat, TOKEN_MINUTES * 60);
  assert.ok(c.scope.endsWith('webmasters.readonly'), 'the key may read Search Console — and nothing else');
});

test('the assertion is a real RS256 JWT, signed by that key', async () => {
  const json = SA(); const sa = saOf(json); const k = JSON.parse(json).private_key;
  const seen = [];
  const fake = async (url, o) => { seen.push({ url, body: String(o.body) }); return { ok: true, status: 200, json: async () => ({ access_token: 'tok-1', expires_in: 3599 }) }; };
  const r = await tokenOf(sa, fake, Date.parse('2026-12-27T16:00:00Z'));
  assert.deepEqual([r.ok, r.token, r.expires_in], [true, 'tok-1', 3599]);
  assert.equal(seen[0].url, 'https://oauth2.googleapis.com/token');
  assert.match(seen[0].body, /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer/);
  const jwt = decodeURIComponent(/assertion=([^&]+)/.exec(seen[0].body)[1]);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'RS256', typ: 'JWT' });
  assert.equal(JSON.parse(Buffer.from(c, 'base64url').toString()).scope, GSC_SCOPE);
  const ok = createVerify('RSA-SHA256').update(h + '.' + c).verify(k, Buffer.from(s, 'base64url'));
  assert.equal(ok, true, 'the signature verifies against the service account\'s own public key');
});

test('a refused key, a provider that is down and a missing key each answer a word — never a throw', async () => {
  assert.deepEqual(await tokenOf('nope', async () => ({ ok: true })), { ok: false, error: 'key' });
  assert.deepEqual(await tokenOf(SA(), async () => ({ ok: false, status: 401 })), { ok: false, error: 'unauthorized' });
  assert.deepEqual(await tokenOf(SA(), async () => { throw new Error('x'); }), { ok: false, error: 'network' });
  assert.deepEqual(await tokenOf(SA(), async () => ({ ok: true, json: async () => ({}) })), { ok: false, error: 'provider' });
});

test('the property list is the card\'s test: an empty list is a linked key with no property, and it says so', async () => {
  const one = async () => ({ ok: true, status: 200, json: async () => ({ siteEntry: [{ siteUrl: 'sc-domain:ibtekr.club' }] }) });
  assert.deepEqual(await sitesOf('tok', one), { ok: true, sites: ['sc-domain:ibtekr.club'] });
  const none = async () => ({ ok: true, status: 200, json: async () => ({}) });
  assert.deepEqual(await sitesOf('tok', none), { ok: true, sites: [] });
  assert.deepEqual(await sitesOf('', one), { ok: false, error: 'unauthorized' });
});

test('the search analytics read: rows with their numbers, capped, and a read-only call', async () => {
  let seen = null;
  const fake = async (url, o) => { seen = { url, o }; return { ok: true, status: 200, json: async () => ({ rows: [
    { keys: ['مفرش كتان'], clicks: 12, impressions: 400, ctr: 0.03, position: 7.4 }] }) }; };
  const r = await queryOf('tok', 'sc-domain:ibtekr.club', { startDate: '2026-12-01', endDate: '2026-12-27', dimensions: ['query'] }, fake);
  assert.equal(r.ok, true); assert.deepEqual(r.rows[0], { keys: ['مفرش كتان'], clicks: 12, impressions: 400, ctr: 0.03, position: 7.4 });
  assert.match(seen.url, /\/sites\/sc-domain%3Aibtekr\.club\/searchAnalytics\/query$/);
  assert.equal(seen.o.method, 'POST');
  assert.equal(seen.o.headers.Authorization, 'Bearer tok');
});
