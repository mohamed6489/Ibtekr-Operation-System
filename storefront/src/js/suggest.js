// SF-012 · the panel under the field, on the browser's side: it asks the same address with part=suggest, puts the
// server's answer under the field, and moves through it with the keyboard. With no script the form still submits
// (spec §2, elements 4, 5, 9).
import '../../lib/search-words.js'; // registers IBSearchWords
import { fragmentParse, swap } from './swap.js';

const { norm } = globalThis.IBSearchWords;
const WAIT = 150; // how long the panel waits after the last key
const FEWEST = 2; // and how many characters it starts from
const KEPT = 5; // how many words the device remembers

/** The key of this language's remembered words: one list per language, on the device only. */
const keyOf = (lang) => `sf:recent:${lang}`;

/** What the device remembers, oldest first: a storage the browser refuses is a list that is not there. */
export function recentOf(lang) {
  try {
    const held = JSON.parse(localStorage.getItem(keyOf(lang)) || '[]');
    return Array.isArray(held) ? held.filter((one) => typeof one === 'string').slice(0, KEPT) : [];
  } catch (error) {
    return [];
  }
}

/** Puts one word at the front of the device's list: once only, five at most, and never a word that is not there. */
export function remember(lang, word) {
  const typed = String(word || '').trim();
  if (!typed) return;
  try {
    const rest = recentOf(lang).filter((one) => norm(one) !== norm(typed));
    localStorage.setItem(keyOf(lang), JSON.stringify([typed, ...rest].slice(0, KEPT)));
  } catch (error) {
    // a browser that keeps nothing is a shop that still searches
  }
}

/** Empties the device's list. */
export function forgetRecent(lang) {
  try {
    localStorage.removeItem(keyOf(lang));
  } catch (error) {
    // nothing kept, nothing to forget
  }
}

/** The address the panel asks: the page's own form address, with the word and the part that says "suggest". */
function panelUrl(form, word) {
  const at = new URL(form.getAttribute('action') || '/', window.location.origin);
  at.searchParams.set('s', word);
  at.searchParams.set('post_type', 'product');
  at.searchParams.set('part', 'suggest');
  return at.pathname + at.search;
}

/** One form with its field, its host and its own last request: each field on the page has its own panel. */
function panelOf(form) {
  const field = form.querySelector('[data-sf-find-input]');
  const host = form.querySelector('[data-sf-sug-host]');
  if (!field || !host) return null;
  return { form, field, host, lang: document.documentElement.lang === 'ar' ? 'ar' : 'en', seq: 0, at: -1 };
}

/** The lines the keyboard walks: every link of the panel, in the order it is drawn. */
const linesOf = (host) => [...host.querySelectorAll('.sf-sug-a')];

/** Marks one line as the chosen one, and says so to the field: nothing chosen is no line. */
function choose(panel, at) {
  const lines = linesOf(panel.host);
  lines.forEach((line, i) => {
    const on = i === at;
    line.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) line.setAttribute('id', 'sf-sug-on');
  });
  panel.at = at;
  panel.field.setAttribute('aria-activedescendant', at >= 0 ? 'sf-sug-on' : '');
}

/** Puts the panel away: the host keeps its place in the markup, and nothing of the answer is left in it. */
function putAway(panel) {
  const host = panel.form.querySelector('[data-sf-sug-host]');
  if (host) {
    host.replaceChildren();
    host.hidden = true;
    panel.host = host;
  }
  panel.field.setAttribute('aria-expanded', 'false');
  panel.field.setAttribute('aria-activedescendant', '');
  panel.at = -1;
}

/** Shows what the server answered: the panel is up when it holds a line, and away when it holds nothing. */
function show(panel, done) {
  const host = panel.form.querySelector('[data-sf-sug-host]');
  if (!host) return;
  panel.host = host;
  const empty = !done || !host.querySelector('.sf-sug-line, .sf-sug-none');
  host.hidden = empty;
  panel.field.setAttribute('aria-expanded', empty ? 'false' : 'true');
  choose(panel, -1);
}

/** Asks the panel's address for one word: swap drops the answer to any word asked before it. */
function ask(panel, word) {
  if (word.length < FEWEST) {
    putAway(panel);
    return;
  }
  panel.seq += 1;
  const mine = panel.seq;
  // the answer is a fragment of its own, not a page: it carries no <main>, so it is read as it stands
  swap(panelUrl(panel.form, word), { name: 'suggest', origin: window.location.origin, parse: fragmentParse })
    .then((done) => {
      // a newer word has been asked since: this answer belongs to the old one
      if (panel.seq !== mine) return;
      show(panel, done);
    });
}

/** The panel answers a word, and the device remembers it when the visitor actually goes looking for it. */
function typedIn(panel) {
  let timer = null;
  panel.field.addEventListener('input', () => {
    const word = panel.field.value.trim();
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => ask(panel, word), WAIT);
  });
  panel.form.addEventListener('submit', () => remember(panel.lang, panel.field.value));
  panel.host.addEventListener('click', (event) => {
    const line = event.target.closest('.sf-sug-a');
    if (line) remember(panel.lang, panel.field.value);
  });
}

/** The keyboard: down and up walk the lines, Enter opens the chosen one or submits, Escape puts the panel away. */
function keysIn(panel) {
  panel.field.addEventListener('keydown', (event) => {
    const lines = linesOf(panel.host);
    if (event.key === 'Escape') {
      putAway(panel);
      return;
    }
    if (!lines.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = (panel.at + step + lines.length + 1) % (lines.length + 1);
      choose(panel, next === lines.length ? -1 : next);
      return;
    }
    if (event.key === 'Enter' && panel.at >= 0) {
      event.preventDefault();
      lines[panel.at].click();
    }
  });
  // a press anywhere else puts it away, and the page behind it keeps its place
  document.addEventListener('pointerdown', (event) => {
    if (!panel.form.contains(event.target)) putAway(panel);
  });
}

/** The device's last words, under the field when it is empty: written as text, never as markup. */
function recentIn(panel) {
  const host = panel.form.querySelector('[data-sf-recent]');
  if (!host) return;
  const draw = () => {
    const words = recentOf(panel.lang);
    host.textContent = '';
    host.hidden = !words.length;
    for (const word of words) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sf-recent-w';
      button.textContent = word;
      button.addEventListener('click', () => {
        panel.field.value = word;
        panel.form.submit();
      });
      host.append(button);
    }
  };
  panel.field.addEventListener('focus', draw);
  draw();
}

/** Every field of the page gets its own panel; a page with no field of this kind does nothing at all. */
export function wire() {
  for (const form of document.querySelectorAll('[data-sf-find-form]')) {
    const panel = panelOf(form);
    if (!panel) continue;
    typedIn(panel);
    keysIn(panel);
    recentIn(panel);
  }
}

wire();
