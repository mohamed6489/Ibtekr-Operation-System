// SF-010 · the list's script: the filter form becomes an address, the address is swapped in, the chips and the count
// follow, and "load more" appends instead of leaving the page (brief §2). With no script every one of these is a
// link or a submit that works on its own — this file only makes them quicker.
import { askOf, queryOf } from '../../lib/list-ask.js';
import { swap } from './swap.js';

const DEBOUNCE = 300; // the sheet's count waits this long after the last press

/** The form's entries → the query of the address they ask for: the same rules as the server's, from the same file. */
export function formQuery(entries) {
  const params = new URLSearchParams();
  for (const [name, value] of entries) {
    if (String(value).trim() === '') continue; // an empty box is not a filter
    params.append(name, value);
  }
  const asked = askOf(params.toString());
  return queryOf(asked.ask, asked.view);
}

/** The address a form's entries open: the list itself when nothing is chosen. */
export function addressOf(path, entries) {
  const query = formQuery(entries);
  return query ? `${path}?${query}` : path;
}

/** One debounce per element, so a run of presses asks once. */
function debounced(fn, wait = DEBOUNCE) {
  let timer = null;
  return (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, wait);
  };
}

/** What the form holds now, as the pairs the address is built from. */
const entriesOf = (form) => [...new FormData(form).entries()];

/** The page's own list: the form, the order, the two views and the way to the next page. */
function boot() {
  const form = document.querySelector('[data-sf-filters]');
  const region = document.querySelector('[data-sf-list]');
  if (!form || !region) return;
  const path = location.pathname;
  const go = async (address) => {
    const changed = await swap(address, { name: 'list', origin: location.origin });
    if (changed) history.pushState({ sfList: address }, '', address);
  };
  form.addEventListener('change', () => go(addressOf(path, entriesOf(form))));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    go(addressOf(path, entriesOf(form)));
  });
  const more = document.querySelector('[data-sf-more]');
  if (more) {
    more.addEventListener('click', (event) => {
      event.preventDefault();
      go(more.getAttribute('href'));
    });
  }
  for (const link of document.querySelectorAll('[data-sf-sort] a, .sf-view')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      go(link.getAttribute('href'));
    });
  }
  const count = document.querySelector('[data-sf-count-live]');
  if (count) {
    const paint = debounced(async () => {
      const answer = await fetch(addressOf(path, entriesOf(form)), { redirect: 'error' });
      const part = answer.ok ? await answer.text() : '';
      const found = part.match(/data-sf-total="([0-9]+)"/);
      if (found) count.textContent = found[1];
    });
    form.addEventListener('change', paint);
  }
}

if (typeof document !== 'undefined') boot();
