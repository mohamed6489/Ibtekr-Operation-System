// One call to the function `design` → { ok, status, data } — never throws: no answer at all is status 0.
import { API } from './config.js';

const WAIT = 20_000;
export async function call(action, args = {}, wait = WAIT) {
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...args, action }), credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(wait) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}

/** A picture goes straight to its own one-file link (PLAN section 14): the page never sends bytes through the function. */
export async function upload(url, file, headers = {}) {
  try {
    const res = await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type || 'application/octet-stream', ...headers }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}
