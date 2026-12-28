// seo-apply: the request that leaves the building, and what comes back — a key never in a message, a refusal never a crash.
import test from 'node:test';
import assert from 'node:assert/strict';
import { urlOf, sendFix, applyFixes } from '../../supabase/functions/_shared/seo-apply.js';

const fix = (x = {}) => ({ kind: 'seo_title', entity_type: 'page', entity_id: 'https://ibtekr.club/a', change: { field: 'title', value: 'عنوان', wp_id: 42 }, ...x });
const site = 'https://ibtekr.club/';
const auth = { wp_user: 'u', wp_app_password: 'p', ck: 'ck', cs: 'cs' };

test('core REST and Woo both go with Basic in the header, https only, and no credential goes into a message', () => {
  const wp = urlOf({ auth: 'wp', path: '/wp-json/wp/v2/posts/42' }, site, auth);
  assert.equal(wp.url, 'https://ibtekr.club/wp-json/wp/v2/posts/42'); // the site's trailing slash does not double
  assert.equal(wp.headers.Authorization, 'Basic ' + btoa('u:p'));
  const woo = urlOf({ auth: 'woo', path: '/wp-json/wc/v3/products/42' }, site, auth);
  assert.equal(woo.url, 'https://ibtekr.club/wp-json/wc/v3/products/42'); // no key in the address
  assert.equal(woo.headers.Authorization, 'Basic ' + btoa('ck:cs'));
  assert.equal(urlOf({ auth: 'woo', path: '/x' }, 'http://ibtekr.club', auth).ok, false); // never over plain http
  assert.equal(urlOf({ auth: 'wp', path: '/x' }, 'http://ibtekr.club', auth).ok, false);
});

test('no site, no path or no credential: nothing is sent at all', () => {
  assert.equal(urlOf({ auth: 'wp', path: '/x' }, '', auth).ok, false);
  assert.equal(urlOf({ auth: 'wp', path: '' }, site, auth).ok, false);
  assert.equal(urlOf({ auth: 'wp', path: '/x' }, site, { wp_user: 'u' }).ok, false);
  assert.equal(urlOf({ auth: 'woo', path: '/x' }, site, { ck: 'ck' }).ok, false);
});

test('a change the site refuses is a line, not a crash, and the next one still goes', async () => {
  const seen = [];
  const fetch = async (url, o) => { seen.push({ url, method: o.method, body: JSON.parse(o.body) });
    const bad = seen.length === 2; return { ok: !bad, status: bad ? 400 : 200 }; }; // the second change is the one the site refuses
  const out = await applyFixes([fix(), fix({ entity_id: 'https://ibtekr.club/b', change: { field: 'title', value: 'ت', wp_id: 43 } })], { site, auth, fetch });
  assert.deepEqual(out.map((x) => [x.ok, x.status, x.error]), [[true, 200, ''], [false, 400, 'refused']]);
  assert.equal(seen[0].method, 'POST'); assert.equal(seen[0].body.title, 'عنوان');
  assert.equal(out.length, 2); // the second was sent after the first failed
});

test('a network that is not there, and a proposal with no id: both answered, never thrown', async () => {
  const boom = async () => { throw new Error('down'); };
  assert.deepEqual(await sendFix(fix(), { site, auth, fetch: boom }), { ok: false, status: 0, error: 'network' });
  assert.deepEqual(await sendFix(fix({ change: { field: 'title', value: 'x', wp_id: null } }), { site, auth, fetch: boom }), { ok: false, status: 0, error: 'nothing to send' });
  assert.deepEqual(await sendFix(fix(), { site, auth }), { ok: false, status: 0, error: 'no network' });
  const denied = await sendFix(fix(), { site, auth, fetch: async () => ({ ok: false, status: 401 }) });
  assert.deepEqual(denied, { ok: false, status: 401, error: 'credential' });
});
