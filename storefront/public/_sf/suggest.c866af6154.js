import './search-words.748245dedb.js'; // registers IBSearchWords
import { fragmentParse, swap } from './swap.047698d919.js';

const { norm } = globalThis.IBSearchWords;
const WAIT = 150; // how long the panel waits after the last key
const FEWEST = 2; // and how many characters it starts from
const KEPT = 5; // how many words the device remembers

const keyOf = (lang) => `sf:recent:${lang}`;

export function recentOf(lang) {
  try {
    const held = JSON.parse(localStorage.getItem(keyOf(lang)) || '[]');
    return Array.isArray(held) ? held.filter((one) => typeof one === 'string').slice(0, KEPT) : [];
  } catch (error) {
    return [];
  }
}

export function remember(lang, word) {
  const typed = String(word || '').trim();
  if (!typed) return;
  try {
    const rest = recentOf(lang).filter((one) => norm(one) !== norm(typed));
    localStorage.setItem(keyOf(lang), JSON.stringify([typed, ...rest].slice(0, KEPT)));
  } catch (error) {

  }
}

export function forgetRecent(lang) {
  try {
    localStorage.removeItem(keyOf(lang));
  } catch (error) {

  }
}

function panelUrl(form, word) {
  const at = new URL(form.getAttribute('action') || '/', window.location.origin);
  at.searchParams.set('s', word);
  at.searchParams.set('post_type', 'product');
  at.searchParams.set('part', 'suggest');
  return at.pathname + at.search;
}

function panelOf(form) {
  const field = form.querySelector('[data-sf-find-input]');
  const host = form.querySelector('[data-sf-sug-host]');
  if (!field || !host) return null;
  return { form, field, host, lang: document.documentElement.lang === 'ar' ? 'ar' : 'en', seq: 0, at: -1 };
}

const linesOf = (host) => [...host.querySelectorAll('.sf-sug-a')];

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

function show(panel, done) {
  const host = panel.form.querySelector('[data-sf-sug-host]');
  if (!host) return;
  panel.host = host;
  const empty = !done || !host.querySelector('.sf-sug-line, .sf-sug-none');
  host.hidden = empty;
  panel.field.setAttribute('aria-expanded', empty ? 'false' : 'true');
  choose(panel, -1);
}

function ask(panel, word) {
  if (word.length < FEWEST) {
    putAway(panel);
    return;
  }
  panel.seq += 1;
  const mine = panel.seq;

  swap(panelUrl(panel.form, word), { name: 'suggest', origin: window.location.origin, parse: fragmentParse })
    .then((done) => {

      if (panel.seq !== mine) return;
      show(panel, done);
    });
}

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

  document.addEventListener('pointerdown', (event) => {
    if (!panel.form.contains(event.target)) putAway(panel);
  });
}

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
