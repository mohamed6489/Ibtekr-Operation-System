// SF-013 · the blog's pager: the next ten articles are swapped in where the first ten stand, and Back brings the page
// that was there back. With no script the pager is a link and works on its own (spec §7 B6, §6 no script).
import { swap } from './swap.js';

/** The part of the page the pager replaces: the articles and the pager itself. */
const PART = 'posts';

/** The blog's pager: every number and arrow asks for its page and swaps the part in, never leaving the page. */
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
