// tp-auth — the four shops' sign-in, in one place (brief-bundles-thirdparty-seller-28-dec.md §2.2). Pure except for the fetch it is given:
// each function returns { ok, token | cookie, account?, error } and never throws. The keys come from the Vault (the cards in «الإعدادات ›
// الربط بالمنصات»), and nothing here logs or returns a key.
//   amazon  LWA: POST /auth/o2/token (grant_type=refresh_token) → access_token, sent as x-amz-access-token to the Sellers API.
//   jumia   the Vendor Center API: POST /token (client id + refresh token) → access_token, sent as Bearer to GET /shops.
//   noon    a service account key file (key_id · private_key · project_code): an RS256 JWT → POST /identity/public/v1/api/login → a
//           session cookie, then GET /identity/v1/whoami. The flow is noon's own published one (noon-docs.noonpartners.dev,
//           «Authenticating Your Requests», read 28 Dec 2026), and User-Agent is required on every call.
//   etsy    OAuth 2.0 (PKCE): the code is exchanged once for an access + refresh token, and the refresh keeps it alive. getMe needs the
//           «user_id.access_token» bearer Etsy's own docs describe (developer.etsy.com/documentation/essentials/requests).
// The shapes of the answers are checked, not trusted: a 200 with no token is a failure with its reason.

const UA = 'IbtekrOperationSystem/1.0';
const TIMEOUT_MS = 12_000;

async function call(fetch, url, opts) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    let body = null; try { body = await res.json(); } catch { body = null; }
    return { status: res.status, body, headers: res.headers };
  } catch (e) {
    return { status: 0, body: null, headers: null, error: (e && e.name === 'AbortError') ? 'timeout' : 'network' };
  } finally { clearTimeout(t); }
}

const fail = (error, step) => ({ ok: false, error: error || 'refused', step: step || '' });

// ---------------------------------------------------------------- amazon (LWA)
export async function amazonToken(fetch, link) {
  const L = link || {};
  if (!L.lwa_id || !L.lwa_secret || !L.refresh_token) return fail('incomplete', 'lwa');
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: L.refresh_token, client_id: L.lwa_id, client_secret: L.lwa_secret });
  const r = await call(fetch, 'https://api.amazon.com/auth/o2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (r.error) return fail(r.error, 'lwa');
  if (r.status < 200 || r.status >= 300) return fail(r.status === 400 || r.status === 401 ? 'unauthorized' : 'refused', 'lwa');
  const token = r.body && typeof r.body.access_token === 'string' ? r.body.access_token : '';
  return token ? { ok: true, token } : fail('unauthorized', 'lwa');
}

// ---------------------------------------------------------------- jumia (Vendor Center)
export async function jumiaToken(fetch, link) {
  const L = link || {};
  if (!L.client_id || !L.refresh_token) return fail('incomplete', 'token');
  const r = await call(fetch, 'https://vendor-api.jumia.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ clientId: L.client_id, refreshToken: L.refresh_token }),
  });
  if (r.error) return fail(r.error, 'token');
  if (r.status < 200 || r.status >= 300) return fail(r.status === 401 || r.status === 403 ? 'unauthorized' : 'refused', 'token');
  const token = r.body && (typeof r.body.access_token === 'string' ? r.body.access_token : typeof r.body.accessToken === 'string' ? r.body.accessToken : '');
  return token ? { ok: true, token } : fail('unauthorized', 'token');
}

// ---------------------------------------------------------------- noon (service account → JWT → session cookie)
const b64url = (bytes) => {
  let s = '';
  const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlText = (t) => b64url(new TextEncoder().encode(t));

function pemToDer(pem) {
  const body = String(pem || '').replace(/-----BEGIN [^-]+-----/g, '').replace(/-----END [^-]+-----/g, '').replace(/\s+/g, '');
  if (!body) return null;
  try { const bin = atob(body); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; } catch { return null; }
}

/** the service account file as noon documents it: key_id · private_key · project_code (all three, or nothing) */
export function noonCreds(saJson) {
  let o = saJson;
  if (typeof saJson === 'string') { try { o = JSON.parse(saJson); } catch { return null; } }
  if (!o || typeof o !== 'object') return null;
  const keyId = o.key_id || o.keyId || o.client_id || '';
  const projectCode = o.project_code || o.projectCode || '';
  const privateKey = o.private_key || o.privateKey || '';
  if (!keyId || !projectCode || !privateKey) return null;
  return { keyId: String(keyId), projectCode: String(projectCode), privateKey: String(privateKey) };
}

export async function noonLogin(fetch, link, now) {
  const creds = noonCreds(link && link.sa_json);
  if (!creds) return fail('incomplete', 'login');
  const der = pemToDer(creds.privateKey);
  if (!der) return fail('key', 'jwt');
  let key;
  try {
    key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  } catch { return fail('key', 'jwt'); }
  const header = b64urlText(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64urlText(JSON.stringify({
    sub: creds.keyId,
    iat: Math.floor((typeof now === 'number' ? now : Date.now()) / 1000), // whole seconds, no offset (noon's own note)
    jti: crypto.randomUUID(),
  }));
  let sig;
  try { sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(header + '.' + payload)); } catch { return fail('key', 'jwt'); }
  const jwt = header + '.' + payload + '.' + b64url(sig);
  const r = await call(fetch, 'https://noon-api-gateway.noon.partners/identity/public/v1/api/login', {
    method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: jwt, default_project_code: creds.projectCode }),
  });
  if (r.error) return fail(r.error, 'login');
  if (r.status < 200 || r.status >= 300) return fail(r.status === 401 || r.status === 403 ? 'unauthorized' : 'refused', 'login');
  const raw = r.headers && typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [];
  const cookie = (raw.length ? raw : [r.headers && r.headers.get ? r.headers.get('set-cookie') : ''])
    .filter(Boolean).map((c) => String(c).split(';')[0]).join('; ');
  return cookie ? { ok: true, cookie } : fail('unauthorized', 'login');
}

// ---------------------------------------------------------------- etsy (OAuth 2.0 + PKCE)
export const ETSY_SCOPES = 'transactions_r listings_r shops_r';
export function etsyPkce() {
  const bytes = new Uint8Array(32); crypto.getRandomValues(bytes);
  const verifier = b64url(bytes);
  return { verifier, challenge: null, verifierBytes: verifier };
}
export async function etsyChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(digest);
}
export function etsyAuthorizeUrl(keystring, redirectUri, state, challenge) {
  const q = new URLSearchParams({ response_type: 'code', client_id: keystring, redirect_uri: redirectUri, scope: ETSY_SCOPES,
    state, code_challenge: challenge, code_challenge_method: 'S256' });
  return 'https://www.etsy.com/oauth/connect?' + q.toString();
}
export async function etsyExchange(fetch, link, code, verifier, redirectUri) {
  const L = link || {};
  if (!L.keystring || !L.shared_secret || !code || !verifier) return fail('incomplete', 'token');
  const body = new URLSearchParams({ grant_type: 'authorization_code', client_id: L.keystring, redirect_uri: redirectUri,
    code, code_verifier: verifier });
  const r = await call(fetch, 'https://api.etsy.com/v3/public/oauth/token', { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (r.error) return fail(r.error, 'token');
  if (r.status < 200 || r.status >= 300) return fail(r.status === 400 || r.status === 401 ? 'unauthorized' : 'refused', 'token');
  const b = r.body || {};
  if (typeof b.access_token !== 'string' || !b.access_token) return fail('unauthorized', 'token');
  return { ok: true, access: b.access_token, refresh: typeof b.refresh_token === 'string' ? b.refresh_token : '', userId: b.access_token.split('.')[0] || '' };
}
export async function etsyRefresh(fetch, link) {
  const L = link || {};
  if (!L.keystring || !L.refresh_token) return fail('incomplete', 'refresh');
  const body = new URLSearchParams({ grant_type: 'refresh_token', client_id: L.keystring, refresh_token: L.refresh_token });
  const r = await call(fetch, 'https://api.etsy.com/v3/public/oauth/token', { method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  if (r.error) return fail(r.error, 'refresh');
  if (r.status < 200 || r.status >= 300) return fail('unauthorized', 'refresh');
  const b = r.body || {};
  if (typeof b.access_token !== 'string' || !b.access_token) return fail('unauthorized', 'refresh');
  return { ok: true, access: b.access_token, refresh: typeof b.refresh_token === 'string' ? b.refresh_token : L.refresh_token };
}
