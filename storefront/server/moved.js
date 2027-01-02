// SF-036 · two answers the dispatcher used to carry itself: the day the shop counts in, and the one answer a moved page
// or a guest's page gets. They are here so server/pages.js stays what it is — the reading of one address.
import { MOVE_KEPT, sec } from './respond.js';
import { dayText } from '../lib/eta.js';

/** The day the shop counts in: Cairo's, never the machine's, which may be a day behind or ahead of it. */
export const cairoDay = (
  env,
) => (env.TODAY
  ? String(env.TODAY)
  : dayText(new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }))));

/** A page that moved, or one of a guest: the answer on its own, or null when the address is a page of the shop. */
export function moved(found) {
  if (found.redirect) {
    return new Response(null, { status: found.code || 301, headers: sec({ location: found.redirect, ...MOVE_KEPT }) });
  }
  if (found.guest) {
    const kept = { location: found.guest || found.to, 'cache-control': 'no-store' };
    return new Response(null, { status: 302, headers: sec(kept) });
  }
  return null;
}
