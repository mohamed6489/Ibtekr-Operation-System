// gsc: a Google service account's key → an access token, and the two reads the merged assistant makes with it — Search Console,
// read-only (Safwat 27 Dec: «نوصل Search Console، ويكون لها مكان في شاشة الربط»). No library: the JWT is signed with WebCrypto,
// which Deno and the tests both have. The token is minted, used and dropped — it is never written to a table and never logged.
//
//   saOf(json)               → { client_email, private_key } | null   (a key that is not a service account's is refused)
//   claimsOf(sa, nowMs)      → the JWT's claims (scope = webmasters.readonly, 55 minutes)
//   signJwt(sa, nowMs, subtle) → the signed assertion
//   tokenOf(sa, fetch, nowMs)  → { ok, token } | { ok: false, error }
//   sitesOf(token, fetch)      → { ok, sites: [...] } | { ok: false, error }   (the property list — also the card's test)
//   queryOf(token, site, body, fetch) → searchAnalytics' answer

export const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
export const GSC_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GSC_API = 'https://searchconsole.googleapis.com/webmasters/v3';
export const TOKEN_MINUTES = 55;

const str = (v) => String(v ?? '');
const b64url = (bytes) => {
  let s = ''; const b = new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));

/** A service account's key, or null. The private key has to be a PEM RSA key — anything else is refused, never "tried". */
export function saOf(json) {
  let x = json;
  if (typeof json === 'string') { try { x = JSON.parse(json); } catch (_e) { return null; } }
  if (!x || typeof x !== 'object') return null;
  const email = str(x.client_email).trim(); const key = str(x.private_key).trim();
  if (!/^[^@\s]+@[^@\s]+\.iam\.gserviceaccount\.com$/.test(email)) return null;
  if (!/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----$/.test(key)) return null;
  return { client_email: email, private_key: key };
}

/** The assertion's claims: who signs, for whom, what for, and for how long. */
export function claimsOf(sa, nowMs) {
  const now = Math.floor((Number(nowMs) || Date.now()) / 1000);
  return { iss: str(sa && sa.client_email), scope: GSC_SCOPE, aud: GSC_TOKEN_URL, iat: now, exp: now + TOKEN_MINUTES * 60 };
}

const derOf = (pem) => {
  const body = str(pem).replace(/-----BEGIN PRIVATE KEY-----/, '').replace(/-----END PRIVATE KEY-----/, '').replace(/\s+/g, '');
  const bin = atob(body); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** The signed assertion (RS256). `subtle` is passed so the tests hand their own. */
export async function signJwt(sa, nowMs, subtle = globalThis.crypto && globalThis.crypto.subtle) {
  if (!sa || !subtle) throw new Error('no key');
  const key = await subtle.importKey('pkcs8', derOf(sa.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const head = enc({ alg: 'RS256', typ: 'JWT' }); const body = enc(claimsOf(sa, nowMs));
  const data = new TextEncoder().encode(head + '.' + body);
  const sig = await subtle.sign('RSASSA-PKCS1-v1_5', key, data);
  return head + '.' + body + '.' + b64url(sig);
}

/** The key → a token. Never throws: { ok: false, error } with the provider's own code. */
export async function tokenOf(json, fetchImpl = globalThis.fetch, nowMs = Date.now(), subtle = globalThis.crypto && globalThis.crypto.subtle) {
  const sa = saOf(json); if (!sa) return { ok: false, error: 'key' };
  if (typeof fetchImpl !== 'function') return { ok: false, error: 'network' };
  let assertion = ''; try { assertion = await signJwt(sa, nowMs, subtle); } catch (_e) { return { ok: false, error: 'key' }; }
  try {
    const r = await fetchImpl(GSC_TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + encodeURIComponent(assertion) });
    if (!r || !r.ok) return { ok: false, error: r && r.status === 401 ? 'unauthorized' : 'provider' };
    const b = await r.json(); const token = str(b && b.access_token);
    return token ? { ok: true, token, expires_in: Number(b.expires_in) || TOKEN_MINUTES * 60 } : { ok: false, error: 'provider' };
  } catch (_e) { return { ok: false, error: 'network' }; }
}

/** The properties this key can read — the card's own test, and the assistant's first read. */
export async function sitesOf(token, fetchImpl = globalThis.fetch) {
  if (!token || typeof fetchImpl !== 'function') return { ok: false, error: 'unauthorized' };
  try {
    const r = await fetchImpl(GSC_API + '/sites', { method: 'GET', headers: { Authorization: 'Bearer ' + token } });
    if (!r || !r.ok) return { ok: false, error: r && (r.status === 401 || r.status === 403) ? 'unauthorized' : 'provider' };
    const b = await r.json(); const list = Array.isArray(b && b.siteEntry) ? b.siteEntry : [];
    return { ok: true, sites: list.map((x) => str(x && x.siteUrl)).filter(Boolean).slice(0, 100) };
  } catch (_e) { return { ok: false, error: 'network' }; }
}

/** searchAnalytics for one property: queries or pages, the last `days` days. Read only. */
export async function queryOf(token, site, body, fetchImpl = globalThis.fetch) {
  const s = str(site).trim(); if (!token || !s) return { ok: false, error: 'unauthorized' };
  try {
    const r = await fetchImpl(GSC_API + '/sites/' + encodeURIComponent(s) + '/searchAnalytics/query',
      { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r || !r.ok) return { ok: false, error: r && (r.status === 401 || r.status === 403) ? 'unauthorized' : 'provider' };
    const b = await r.json();
    return { ok: true, rows: (Array.isArray(b && b.rows) ? b.rows : []).slice(0, 500).map((x) => ({
      keys: Array.isArray(x.keys) ? x.keys.map(str) : [], clicks: Number(x.clicks) || 0, impressions: Number(x.impressions) || 0,
      ctr: Number(x.ctr) || 0, position: Number(x.position) || 0 })) };
  } catch (_e) { return { ok: false, error: 'network' }; }
}
