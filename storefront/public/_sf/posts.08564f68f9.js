import { swap } from './swap.047698d919.js';

const PART = 'posts';

export function bootPosts() {
  const part = document.querySelector(`[data-sf-${PART}]`);
  if (!part) return;
  const go = async (address, push) => {
    const changed = await swap(address, { name: PART, origin: location.origin });
    if (!changed) return;
    if (push) history.pushState({ sfPosts: address }, '', address);
    bind();
  };
  const bind = () => {
    for (const link of document.querySelectorAll(`[data-sf-${PART}] .sf-pager a`)) {
      if (link.getAttribute('data-sf-bound')) continue;
      link.setAttribute('data-sf-bound', '1');
      link.addEventListener('click', (event) => {
        event.preventDefault();
        go(link.getAttribute('href'), true);
      });
    }
  };
  bind();
  window.addEventListener('popstate', () => go(location.pathname + location.search, false));
}

if (typeof document !== 'undefined') bootPosts();
