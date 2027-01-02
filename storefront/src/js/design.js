// SF-037 §2 · the way back from the design page. The design sends the customer to the product page with a number that works once
// (`?ibtekr-design=<token>`): this takes the number out of the address before anything else, so a reload cannot spend it twice, asks
// the shop for the lines the design makes, and puts them in the cart. A number the shop does not know adds nothing and says so.
import { addToCart } from './store.js';

const PARAM = 'ibtekr-design';

/** The number in an address, and the address without it: the page reads this before it does anything else. */
export function tokenOf(search = '') {
  const params = new URLSearchParams(search);
  const token = params.get(PARAM) || '';
  params.delete(PARAM);
  const rest = params.toString();
  return { token, rest: rest ? '?' + rest : '' };
}

/** The lines the design answers with, as the cart keeps them: the product, its variation, how many, and the design's own token. */
export function linesOf(answer) {
  const lines = answer && Array.isArray(answer.lines) ? answer.lines : [];
  return lines.filter((one) => one && one.product != null).map((one) => {
    const line = {
      id: one.product,
      variation: one.variation == null ? null : one.variation,
      qty: Math.max(1, Number(one.qty) || 1),
    };
    if (typeof one.design === 'string' && one.design) line.design = one.design;
    if (one.opts && typeof one.opts === 'object' && !Array.isArray(one.opts)) line.options = one.opts;
    return line;
  });
}

/**
 * The whole way back: the number out of the address, the shop asked once, and the lines in the cart. Everything it touches is handed
 * in, so the test runs it without a page: `fetchIt`, `put` and `replace`.
 */
export async function takeBack({ search = '', path = '', fetchIt = fetch, put = addToCart, replace = () => {} } = {}) {
  const { token, rest } = tokenOf(search);
  if (!token) return { ok: false, why: 'none', lines: [] };
  // out of the address first: a reload, or a second tab, must not spend the number again
  const here = typeof location !== 'undefined' ? location.pathname + location.hash : path;
  replace(rest ? here.replace(/(#.*)?$/, rest + '$1') : here);
  const answer = await fetchIt('/api/design_take', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }),
  }).then((response) => response.json()).catch(() => null);
  if (!answer || answer.ok === false) return { ok: false, why: (answer && answer.error) || 'failed', lines: [] };
  const lines = linesOf(answer);
  for (const line of lines) put(line.id, line);
  return { ok: true, lines };
}

// the page itself: a product page that was opened with a number takes it and puts the design in the cart
if (typeof document !== 'undefined' && typeof location !== 'undefined') {
  const done = takeBack({ search: location.search, replace: (to) => history.replaceState(null, '', to) });
  done.then((one) => {
    if (!one.ok) return;
    const said = document.querySelector('[data-sf-buy-msg]');
    if (said) said.textContent = said.getAttribute('data-sf-design-added') || '';
  });
}
