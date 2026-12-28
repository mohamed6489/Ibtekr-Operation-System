// seo-apply: the step after his approval — the change goes to the site through WordPress's own REST (core for a page or an image,
// Woo's for a product), with the credential the store connection already holds. Nothing else is written, nothing is retried
// forever, and a refusal is kept as it came so he can see what the site said.
//
//   urlOf(req, site, auth)   → the request's full address and headers (both in Basic — Woo's keys like woo-api's, never in the address)
//   sendFix(fix, o)          → one change: { ok, status, error }
//   applyFixes(fixes, o)     → all of them, one line each; a failure never stops the next
import { applyOf } from './seo-fix.js';

const str = (v) => String(v ?? '');

/** The address and the headers. A key never goes into a message: it is put on the request and nowhere else. */
export function urlOf(req, site, auth = {}) {
  const base = str(site).replace(/\/+$/, '');
  const path = str(req && req.path);
  const headers = { 'Content-Type': 'application/json' };
  let url = base + path;
  if (!base || !path) return { url: '', headers, ok: false };
  if (!/^https:\/\//i.test(base)) return { url: '', headers, ok: false }; // review 27 Dec: a key never travels over plain http
  if (req.auth === 'woo') {
    const ck = str(auth.ck); const cs = str(auth.cs);
    if (!ck || !cs) return { url: '', headers, ok: false };
    headers.Authorization = 'Basic ' + btoa(ck + ':' + cs); // review 27 Dec: in the header like woo-api — a query string ends up in logs
  } else {
    const user = str(auth.wp_user); const pass = str(auth.wp_app_password);
    if (!user || !pass) return { url: '', headers, ok: false };
    headers.Authorization = 'Basic ' + btoa(user + ':' + pass);
  }
  return { url, headers, ok: true };
}

/** One change. Never throws: a site that answers 400 or not at all is a line in the result, not a crash in the round. */
export async function sendFix(fix, o = {}) {
  const req = applyOf(fix);
  if (!req) return { ok: false, status: 0, error: 'nothing to send' };
  const at = urlOf(req, o.site, o.auth || {});
  if (!at.ok) return { ok: false, status: 0, error: 'no credential' };
  const fetchImpl = o.fetch;
  if (typeof fetchImpl !== 'function') return { ok: false, status: 0, error: 'no network' };
  try {
    const r = await fetchImpl(at.url, { method: req.method, headers: at.headers, body: JSON.stringify(req.body) });
    const status = Number(r && r.status) || 0;
    if (r && r.ok) return { ok: true, status, error: '' };
    return { ok: false, status, error: status === 401 || status === 403 ? 'credential' : 'refused' };
  } catch (_e) { return { ok: false, status: 0, error: 'network' }; }
}

/** Every approved change, in order. The caller records each result against its proposal. */
export async function applyFixes(fixes, o = {}) {
  const out = [];
  for (const f of (fixes || []).slice(0, Number(o.max) || 5)) out.push({ fix: f, ...(await sendFix(f, o)) });
  return out;
}
