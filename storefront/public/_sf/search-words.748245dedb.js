(function (root) {
  'use strict';

  const PREFIX = ['وال', 'بال', 'كال', 'فال', 'ال', 'لل']; // longest first: «والكوب» is one of them, not «و» + «الكوب»

  const SINGLE = ['و', 'ب', 'ل'];
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };
  const isWordChar = (ch) => /[\p{L}\p{N}]/u.test(ch);

  function norm(text) {
    const s = String(text == null ? '' : text).toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // the Latin accents: é → e
      .replace(/[\u064b-\u065f\u0670\u0640]/g, '') // the Arabic marks and the tatweel
      .replace(/[أإآٱىةؤئ]/g, (ch) => FOLD[ch])
      .replace(/[٠-٩]/g, (ch) => String(AR_DIGITS.indexOf(ch)));
    let out = '';
    for (const ch of s) out += isWordChar(ch) ? ch : ' ';
    return out.replace(/\s+/g, ' ').trim();
  }

  function wordsOf(text) {
    const out = [];
    for (const chunk of norm(text).split(' ')) {
      if (!chunk) continue;
      let run = '';
      let kind = null;
      for (const ch of chunk) {
        const k = /\p{N}/u.test(ch) ? 'n' : 'l';
        if (kind && k !== kind) {
          out.push(run);
          run = '';
        }
        kind = k;
        run += ch;
      }
      if (run) out.push(run);
    }
    return out;
  }

  const sameWord = (productWord, word, known) =>
    productWord === word || (!known && PREFIX.concat(SINGLE).some((p) => productWord === p + word));

  function holds(tokens, word, known) {
    const w = wordsOf(word);
    if (!w.length) return false;
    if (w.length === 1) return tokens.some((t) => sameWord(t, w[0], known && known.has(t)));
    for (let i = 0; i + w.length <= tokens.length; i += 1) {
      let ok = true;
      for (let j = 0; j < w.length && ok; j += 1) ok = sameWord(tokens[i + j], w[j], known && known.has(tokens[i + j]));
      if (ok) return true;
    }
    return false;
  }

  function oneOff(a, b) {
    if (a === b) return false;
    const short = a.length <= b.length ? a : b, long = a.length <= b.length ? b : a;
    if (short.length < 4 || long.length - short.length > 1) return false;
    let i = 0;
    while (i < short.length && short[i] === long[i]) i += 1;
    if (short.length === long.length) return short.slice(i + 1) === long.slice(i + 1); // one letter changed
    return short.slice(i) === long.slice(i + 1); // one letter added (or dropped)
  }

  const byIndex = (left, right) => left - right;

  function indexOf(products, groups) {
    const list = (Array.isArray(products) ? products : []).filter((p) => p && typeof p.name === 'string');
    const gs = (Array.isArray(groups) ? groups : []).filter((g) => g && Array.isArray(g.words));
    const tokens = list.map((p) => wordsOf(p.name));
    const byWord = new Map(); // a product's word → the indexes of the products that hold it
    tokens.forEach((ts, i) =>
      ts.forEach((t) => {
        if (!byWord.has(t)) byWord.set(t, []);
        byWord.get(t).push(i);
      })
    );
    const groupWords = gs.map((g) => g.words.map((w) => String(w)).filter((w) => wordsOf(w).length));
    const wordGroup = new Map(); // one word of a group → the group's number (a word in two groups keeps the first)
    groupWords.forEach((words, gi) =>
      words.forEach((w) => {
        const n = norm(w);
        if (n && !wordGroup.has(n)) wordGroup.set(n, gi);
      })
    );

    const known = new Set(wordGroup.keys());

    const ix = { products: list, tokens, byWord, groupWords, wordGroup, known, count: list.length };
    ix.groupProducts = groupWords.map((words) => {
      const out = new Set();
      for (const w of words) {
        const parts = wordsOf(w);
        for (const i of ofWord(ix, parts[0])) if (parts.length === 1 || holds(tokens[i], w, known)) out.add(i);
      }
      return out;
    });
    return ix;
  }

  const ofGroup = (ix, gi) => new Set(ix.groupProducts[gi] || []);

  function ofWord(ix, word) {
    const out = new Set();
    (ix.byWord.get(word) || []).forEach((i) => out.add(i)); // the same word, always

    for (const p of PREFIX.concat(SINGLE)) {
      if (!ix.known.has(p + word)) (ix.byWord.get(p + word) || []).forEach((i) => out.add(i));
    }
    return out;
  }

  const groupOf = (ix, w) => {
    const gi = ix.wordGroup.get(w);
    if (gi != null) return gi;
    const b = bare(w);
    return b === w ? null : (ix.wordGroup.get(b) ?? null);
  };

  const ofWordAll = (ix, w) => {
    const b = bare(w);
    return b === w ? ofWord(ix, w) : new Set([...ofWord(ix, w), ...ofWord(ix, b)]);
  };

  function repaired(ix, word) {
    const near = new Set();
    for (const [w, gi] of ix.wordGroup) if (oneOff(word, w)) near.add(gi);
    if (near.size !== 1) return null; // near two meanings (or none): the word stays as it is
    return ofGroup(ix, [...near][0]);
  }

  const bare = (w) => {
    for (const p of PREFIX) if (w.length > p.length + 1 && w.startsWith(p)) return w.slice(p.length);
    return w;
  };
  function find(ix, query) {
    if (!ix || !ix.count) return [];
    const whole = norm(query);

    const one = whole ? ix.wordGroup.get(whole) : undefined;
    if (one != null) return [...ofGroup(ix, one)].sort((a, b) => a - b).map((i) => ix.products[i]);
    const q = wordsOf(query);
    if (!q.length) return [];
    let sets = q.map((w) => {
      const gi = groupOf(ix, w);
      return gi != null ? ofGroup(ix, gi) : ofWordAll(ix, w);
    });
    let out = sets.reduce((a, b) => new Set([...a].filter((i) => b.has(i))));

    if (!out.size) {
      const fixed = repaired(ix, whole);
      if (fixed) out = fixed;
    }
    if (!out.size && q.length > 1) {
      const near = q.map((w, i) => (groupOf(ix, w) == null ? [i, repaired(ix, w)] : null)).filter((x) => x && x[1]);
      if (near.length === 1) {
        const [at, fixed] = near[0];
        const again = q.map((
          w,
          i,
        ) => (i === at ? fixed : (groupOf(ix, w) == null ? ofWordAll(ix, w) : ofGroup(ix, groupOf(ix, w)))));
        out = again.reduce((a, b) => new Set([...a].filter((i) => b.has(i))));
      }
    }
    return [...out].sort((a, b) => a - b).map((i) => ix.products[i]);
  }

  function plainOf(ix, query) {
    const whole = norm(query);
    const only = whole ? ix.wordGroup.get(whole) : undefined;
    if (only != null) return [...ofGroup(ix, only)].sort(byIndex).map((at) => ix.products[at]);
    const asked = wordsOf(query);
    if (!asked.length) return [];
    const sets = asked.map((word) => {
      const group = groupOf(ix, word);
      return group != null ? ofGroup(ix, group) : ofWordAll(ix, word);
    });
    const found = sets.reduce((left, right) => new Set([...left].filter((at) => right.has(at))));
    return [...found].sort(byIndex).map((at) => ix.products[at]);
  }

  function bySku(ix, typed) {
    const want = norm(typed).replace(/ /g, '');
    if (!want) return [];
    const out = [];
    ix.products.forEach((product, at) => {
      const code = norm(product && product.sku).replace(/ /g, '');
      if (code && code === want) out.push(at);
    });
    return out.sort(byIndex).map((at) => ix.products[at]);
  }

  function byPrefix(ix, word) {
    if (!word || word.length < 3) return [];
    const out = new Set();
    for (const [known, list] of ix.byWord) if (known.startsWith(word)) list.forEach((at) => out.add(at));
    return [...out].sort(byIndex).map((at) => ix.products[at]);
  }

  function nearWords(ix, word) {
    const out = [];
    for (const known of ix.wordGroup.keys()) {
      if (out.length < 2 && oneOff(word, known) && !out.includes(known)) out.push(known);
    }
    return out;
  }

  const lastOf = (words) => (words.length ? words[words.length - 1] : '');

  function singularOf(ix, words) {
    const last = lastOf(words);
    const stem = /es$/.test(last) ? last.replace(/es$/, '') : last.replace(/s$/, '');
    if (!stem || stem === last) return [];
    return plainOf(ix, [...words.slice(0, -1), stem].join(' '));
  }

  function repairedOf(ix, typed, words) {
    const fixed = repaired(ix, words.length === 1 ? words[0] : typed);
    if (fixed && fixed.size) {
      const used = [...ix.wordGroup.keys()].filter((known) => oneOff(words[0] || typed, known)).slice(0, 1);
      return { products: [...fixed].sort(byIndex).map((at) => ix.products[at]), how: 'repaired', meant: used };
    }
    return { products: [], how: 'none', meant: nearWords(ix, lastOf(words) || typed) };
  }

  function foundBy(ix, typed, words) {
    const code = bySku(ix, typed);
    if (code.length) return { products: code, how: 'sku', meant: [] };
    const plain = plainOf(ix, typed);
    if (plain.length) return { products: plain, how: 'name', meant: [] };
    const begun = byPrefix(ix, lastOf(words));
    if (begun.length) return { products: begun, how: 'prefix', meant: [] };
    const one = singularOf(ix, words);
    if (one.length) return { products: one, how: 'name', meant: [] };
    return repairedOf(ix, typed, words);
  }

  function seek(ix, query) {
    const typed = String(query == null ? '' : query).trim().slice(0, 80);
    if (!ix || !ix.count || !typed) return { products: [], how: 'none', meant: [] };
    return foundBy(ix, typed, wordsOf(typed));
  }
  const api = { norm, wordsOf, sameWord, oneOff, indexOf, find, seek, plain: plainOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSearchWords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
