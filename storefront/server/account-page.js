// SF-036 · «حسابي» and the addresses it holds: the shell around the empty template, no index, nothing kept, no
// referrer. Its four addresses are the account, its orders, one order and the address form (brief §3).
import { plainOf } from './plain-page.js';
import { draw } from '../pages/account.js';
import { accountWords } from '../words/account.js';

/** The kinds this screen answers, in both languages. */
const KINDS = { account: true, order: true, 'edit-address': true };

/** Whether this address is one of the account's own. */
export const isAccount = (found) => Boolean(found && KINDS[found.kind]);

/** The number of the order this address opens, when it is one order's address: ours, or the old site's view-order. */
function openOf(found) {
  if (found.kind === 'order') return String(found.id || '');
  const rest = Array.isArray(found.rest) ? found.rest : [];
  return rest[0] === 'view-order' && /^\d{1,12}$/.test(rest[1] || '') ? rest[1] : '';
}

/** The page whole: its words, the order it opens when it is one order's address, and the shell around it. */
export async function accountOf({ env, url, head, lang, titleOf, found }) {
  const pageLang = found.lang || lang;
  const open = openOf(found);
  const html = draw({
    lang: pageLang,
    wa: String(env.SHOP_WA || ''),
    open,
    edit: found.kind === 'edit-address',
    sitekey: String(env.TURNSTILE_SITE_KEY || ''),
  });
  return plainOf({
    env,
    url,
    head,
    titleOf,
    lang: pageLang,
    kind: 'account',
    heading: accountWords(pageLang).title,
    html,
  });
}
