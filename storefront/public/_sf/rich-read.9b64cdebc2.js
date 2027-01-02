(function (root) {
  'use strict';
  const PIC = /\[\[pic:(\d+)\]\]/g;
  const LEVELS = { h2: 2, h3: 3, h4: 3, h5: 3, h6: 3 };
  const SIGNS = { '&nbsp;': ' ', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&lt;': '<', '&gt;': '>', '&amp;': '&' };
  const decode = (text) => text.replace(/&(?:nbsp|quot|#39|apos|lt|gt|amp);/g, (sign) => SIGNS[sign]);
  const wordsOf = (run) => (typeof run === 'string' ? run : run.t);
  const freshMarks = () => ({ b: 0, i: 0, to: null });
  const startOf = (pictures) => ({
    out: [],
    runs: [],
    marks: freshMarks(),
    item: null,
    list: null,
    quote: null,
    table: null,
    cell: false,
    level: 0,
    seenH2: false,
    silent: '',
    pictures: pictures || [],
  });

  function addRun(state, text) {
    const words = decode(text);
    if (!words) return;
    const { b, i, to } = state.marks;
    const marked = b > 0 || i > 0 || to;
    state.runs.push(marked ? { t: words, b: b > 0, i: i > 0, to } : words);
  }

  function takeRuns(state) {
    const runs = state.runs.filter((run) => wordsOf(run).trim() !== '');
    state.runs = [];
    state.marks = freshMarks();
    return runs;
  }

  function endBlock(state) {
    const runs = takeRuns(state);
    if (!runs.length) return;
    const holder = state.item || state.quote;
    if (holder) holder.push(...runs);
    else state.out.push({ p: runs });
  }

  function addPicture(state, at) {
    const picture = state.pictures[at];
    if (!picture || !picture.src) return;
    endBlock(state);
    const pic = picture.set ? { src: picture.src, set: picture.set } : { src: picture.src };
    state.out.push({ pic, alt: picture.alt || '' });
  }

  function addText(state, text) {
    text.split(PIC).forEach((part, at) => {
      if (at % 2) addPicture(state, Number(part));
      else addRun(state, part);
    });
  }

  function openHead(state, name) {
    endBlock(state);
    state.level = LEVELS[name] === 3 && !state.seenH2 ? 2 : LEVELS[name];
    state.seenH2 = state.seenH2 || state.level === 2;
  }

  function closeHead(state) {
    const runs = takeRuns(state);
    if (runs.length) state.out.push({ h: state.level, of: runs });
    state.level = 0;
  }

  function openItem(state) {
    endBlock(state);
    state.item = [];
  }

  function closeItem(state) {
    endBlock(state);
    const item = state.item || [];
    state.item = null;
    if (state.list && item.length) state.list.items.push(item);
  }

  function openRow(state) {
    if (state.table) state.table.push([]);
  }

  function openCell(state) {
    state.cell = true;
  }

  function closeCell(state) {
    const runs = takeRuns(state);
    const row = state.table && state.table[state.table.length - 1];
    if (row) row.push(runs.length ? runs : ['']);
    state.cell = false;
  }

  function breakLine(state) {
    if (state.cell || state.quote || state.level) addRun(state, ' ');
    else endBlock(state);
  }

  const holder = (name, emptyOf, rowsOf, pieceOf) => ({
    open(state, tag) {
      endBlock(state);
      state[name] = emptyOf(tag);
    },
    close(state) {
      endBlock(state);
      const held = state[name];
      state[name] = null;
      if (held && rowsOf(held).length) state.out.push(pieceOf(held));
    },
  });
  const same = (held) => held;
  const mark = (name) => ({
    open(state) {
      state.marks[name] += 1;
    },
    close(state) {
      state.marks[name] = Math.max(0, state.marks[name] - 1);
    },
  });
  const LINK = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
  const link = {
    open(state, name, tag) {
      const [, double, single] = LINK.exec(tag) || [];
      state.marks.to = double || single || null;
    },
    close(state) {
      state.marks.to = null;
    },
  };

  const head = { open: openHead, close: closeHead };
  const block = { close: endBlock };
  const cell = { open: openCell, close: closeCell };
  const list = holder('list', (tag) => ({ list: tag, items: [] }), (held) => held.items, same);
  const quote = holder('quote', () => [], same, (held) => ({ quote: held }));
  const table = holder('table', () => [], same, (held) => ({ table: held }));

  const TAGS = {
    ...{ h2: head, h3: head, h4: head, h5: head, h6: head, p: block, div: block, br: { open: breakLine } },
    ...{ ul: list, ol: list, li: { open: openItem, close: closeItem }, blockquote: quote },
    ...{ table, tr: { open: openRow }, td: cell, th: cell },
    ...{ b: mark('b'), strong: mark('b'), i: mark('i'), em: mark('i'), a: link },
  };

  const SILENT = new Set(['head', 'style', 'script', 'template', 'noscript', 'title', 'xml']);
  const TAG = /^<(\/?)\s*([a-z][a-z0-9]*)/i;

  function isSilent(state, name, closes) {
    if (state.silent) {
      if (closes && name === state.silent) state.silent = '';
      return true;
    }
    if (!closes && SILENT.has(name)) state.silent = name;
    return state.silent !== '';
  }

  function readTag(state, tag) {
    const [, slash, written = ''] = TAG.exec(tag) || [];
    const name = written.toLowerCase();
    if (isSilent(state, name, slash === '/')) return;
    const act = TAGS[name] && TAGS[name][slash ? 'close' : 'open'];
    if (act) act(state, name, tag);
  }

  function of(cleaned, pictures) {
    const state = startOf(pictures);
    for (const token of String(cleaned || '').split(/(<[^>]*>)/)) {
      if (token.startsWith('<')) readTag(state, token);
      else if (token && !state.silent) addText(state, token);
    }

    for (const open of [list, quote, table, block]) open.close(state);
    return state.out;
  }

  root.IBRich = Object.assign(root.IBRich || {}, { of });
})(typeof globalThis === 'undefined' ? this : globalThis);
