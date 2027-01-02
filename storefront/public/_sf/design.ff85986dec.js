import { addToCart } from './store.bf69c89f0b.js';

const PARAM = 'ibtekr-design';

export function tokenOf(search = '') {
  const params = new URLSearchParams(search);
  const token = params.get(PARAM) || '';
  params.delete(PARAM);
  const rest = params.toString();
  return { token, rest: rest ? '?' + rest : '' };
}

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

export async function takeBack({ search = '', path = '', fetchIt = fetch, put = addToCart, replace = () => {} } = {}) {
  const { token, rest } = tokenOf(search);
  if (!token) return { ok: false, why: 'none', lines: [] };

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

if (typeof document !== 'undefined' && typeof location !== 'undefined') {
  const done = takeBack({ search: location.search, replace: (to) => history.replaceState(null, '', to) });
  done.then((one) => {
    if (!one.ok) return;
    const said = document.querySelector('[data-sf-buy-msg]');
    if (said) said.textContent = said.getAttribute('data-sf-design-added') || '';
  });
}
