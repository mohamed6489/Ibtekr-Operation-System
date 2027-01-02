(function (root) {
  'use strict';
  const MOST_PIECES = 200;
  const MOST_LETTERS = 4000;

  const LINK = /^(?:\/(?![\/\\])|#|https?:\/\/|tel:|mailto:)/i;
  const PICTURE_ROOM = '(min-width:769px) 720px, 100vw';
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const listOf = (value) => (Array.isArray(value) ? value : []);

  function runHtml(run, { esc, href }) {
    if (typeof run === 'string') return esc(run);
    if (!isObject(run)) return '';
    const wordsHtml = esc(run.t || '');
    const boldHtml = run.b ? `<strong>${wordsHtml}</strong>` : wordsHtml;
    const bothHtml = run.i ? `<em>${boldHtml}</em>` : boldHtml;
    return run.to ? `<a href="${href(run.to)}">${bothHtml}</a>` : bothHtml;
  }
  const runsHtml = (runs, helpers) => listOf(runs).map((run) => runHtml(run, helpers)).join('');
  const itemHtml = (runs, helpers) => `<li>${runsHtml(runs, helpers)}</li>`;
  const cellHtml = (runs, helpers) => `<td>${runsHtml(runs, helpers)}</td>`;
  const rowHtml = (row, helpers) => `<tr>${listOf(row).map((runs) => cellHtml(runs, helpers)).join('')}</tr>`;

  const DRAW = {
    h(piece, helpers) {
      const wordsHtml = runsHtml(piece.of, helpers);
      return piece.h === 3 ? `<h3>${wordsHtml}</h3>` : `<h2>${wordsHtml}</h2>`;
    },
    p: (piece, helpers) => `<p>${runsHtml(piece.p, helpers)}</p>`,
    list(piece, helpers) {
      const itemsHtml = listOf(piece.items).map((runs) => itemHtml(runs, helpers)).join('');
      return piece.list === 'ol' ? `<ol>${itemsHtml}</ol>` : `<ul>${itemsHtml}</ul>`;
    },
    quote: (piece, helpers) => `<blockquote><p>${runsHtml(piece.quote, helpers)}</p></blockquote>`,
    table(piece, helpers) {
      const rowsHtml = listOf(piece.table).map((row) => rowHtml(row, helpers)).join('');
      return `<table><tbody>${rowsHtml}</tbody></table>`;
    },
    pic: (
      piece,
      { picture },
    ) => (picture && piece.pic ? picture(piece.pic, { alt: piece.alt || '', sizes: PICTURE_ROOM }) : ''),
  };
  const KINDS = Object.keys(DRAW);
  const kindOf = (piece) => (isObject(piece) ? KINDS.find((kind) => piece[kind]) : undefined);

  function html(rich, helpers) {
    return listOf(rich).map((piece) => (kindOf(piece) ? DRAW[kindOf(piece)](piece, helpers) : '')).join('');
  }

  const runText = (run) => (typeof run === 'string' ? run : (run && run.t) || '');
  const runsText = (runs) => listOf(runs).map(runText).join('');
  const rowsText = (rows) => listOf(rows).map(runsText).join(' ');
  const TEXT = {
    h: (piece) => runsText(piece.of),
    p: (piece) => runsText(piece.p),
    list: (piece) => rowsText(piece.items),
    quote: (piece) => runsText(piece.quote),
    table: (piece) => listOf(piece.table).map(rowsText).join(' '),
    pic: () => '',
  };

  function text(rich) {
    const parts = listOf(rich).map((piece) => (kindOf(piece) ? TEXT[kindOf(piece)](piece) : ''));
    return parts.filter(Boolean).join('\n').replace(/[ \t]+/g, ' ').trim();
  }

  const wordsOk = (words) => typeof words === 'string' && words.length <= MOST_LETTERS && !words.includes('<');
  const MARKS = {
    t: wordsOk,
    b: (on) => typeof on === 'boolean',
    i: (on) => typeof on === 'boolean',
    to: (to) => to === null || (typeof to === 'string' && LINK.test(to)),
  };
  const markOk = ([name, value]) => Boolean(MARKS[name]) && MARKS[name](value);
  const runOk = (run) => wordsOk(run) || (isObject(run) && wordsOk(run.t) && Object.entries(run).every(markOk));
  const runsOk = (runs) => Array.isArray(runs) && runs.length > 0 && runs.length <= MOST_PIECES && runs.every(runOk);
  const rowsOk = (rows) => Array.isArray(rows) && rows.length > 0 && rows.length <= MOST_PIECES && rows.every(runsOk);
  const tableOk = (table) =>
    Array.isArray(table) && table.length > 0 && table.length <= MOST_PIECES &&
    table.every(rowsOk);
  const picOk = (pic) =>
    isObject(pic) && typeof pic.src === 'string' && pic.src !== '' &&
    (pic.set === undefined || typeof pic.set === 'string');

  const SHAPES = {
    h: { h: (level) => level === 2 || level === 3, of: runsOk },
    p: { p: runsOk },
    list: { list: (kind) => kind === 'ul' || kind === 'ol', items: rowsOk },
    quote: { quote: runsOk },
    table: { table: tableOk },
    pic: { pic: picOk, alt: (alt) => alt === undefined || typeof alt === 'string' },
  };

  function wrongIn(piece) {
    const kind = kindOf(piece);
    if (!kind) return 'not_a_piece';
    const shape = SHAPES[kind];
    if (Object.keys(piece).some((key) => !shape[key])) return 'extra_key';
    return Object.keys(shape).every((key) => shape[key](piece[key])) ? null : kind;
  }

  function ok(rich, { most } = {}) {
    const limit = most || MOST_PIECES;
    if (!Array.isArray(rich) || !rich.length) return { at: -1, error: 'not_a_list' };
    if (rich.length > limit) return { at: limit, error: 'too_many' };
    const at = rich.findIndex(wrongIn);
    return at < 0 ? null : { at, error: wrongIn(rich[at]) };
  }

  root.IBRich = Object.assign(root.IBRich || {}, { html, text, ok });
})(typeof globalThis === 'undefined' ? this : globalThis);
