// The customer's words (storefront-4 / S3 — docs/superpowers/plans/2026-12-28-storefront-0.md §3.4). The page and the
// server search with one file: this one, byte for byte the same as supabase/functions/_shared/search-words.js.
//
// The rules, as the shop's own review wrote them (review-storefront-4-search-words):
//   1. Reading: like tools/storefront/search.mjs' `plain` — small letters, the Arabic marks and tatweel gone, أ إ آ ٱ → ا, ى → ي,
//      ة → ه, ؤ → و, ئ → ي, the Latin accents gone (Macramé → macrame), the Arabic-Indic digits 0–9, and anything that is not a letter
//      or a digit is a space. A letter run and a digit run stuck together are two words («2مكرمية» → «2» and «مكرمية»).
//   2. A product's word is the customer's word itself, or itself with one of ال · وال · بال · كال · فال · لل · و · ب · ل before it — the
//      two are compared, never stripped one from the other. A word of the groups never loses anything from its front.
//   3. The customer's own word may carry «ال» and its family too: «الكوب» · «بالكوب» · «والكوب» = «كوب».
//   4. A group's word of two words is those two, one after the other in the name (with «ال» allowed on each), and one word in the query.
//   5. More than one word in the query: every one of them, each with its group.
//   6. A slip of one letter is put right only when the query as typed finds nothing at all: a word of four letters or more, one letter
//      off, and only when what is near it is one meaning — «سادة» is near «سجادة» and near «وسادة», so it stays as it is.
//   7. The names are read once: indexOf(products, groups) → an index, find(index, query) → the products, in the shop's order.
(function (root) {
  'use strict';
  // The «ال» family a product's word may carry before the customer's word: «الكوب» · «بالكوب» · «والكوب» · «للبيت».
  // The single letters (و · ب · ل) are counted with them for a word of the groups — «وطاولة» holds «طاولة» — but
  // never for a word nobody knows, so «سادة» does not find «وسادة» (review-storefront-4-search-words: «سادة» is
  // neither «وسادة» nor «سجادة»).
  const PREFIX = ['وال', 'بال', 'كال', 'فال', 'ال', 'لل']; // longest first: «والكوب» is one of them, not «و» + «الكوب»
  // a word of the shop's groups also comes with the single letters before it («وطاولة» holds «طاولة»); a word nobody
  // knows does not
  const SINGLE = ['و', 'ب', 'ل'];
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  const FOLD = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي' };
  const isWordChar = (ch) => /[\p{L}\p{N}]/u.test(ch);

  /**
   * A text as the shop reads it: small letters, no marks, no accents, Arabic-Indic digits as 0–9, and one space between
   * the words.
   */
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
  /** The words of a text: a letter run and a digit run stuck together are two («2مكرمية» · «٣كوب»). */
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
  /**
   * Does the product's word carry the customer's: the same word, or the same with one of the shop's prefixes before it.
   */
  // A product's word carries the customer's when it is the same, or the same with one of the shop's prefixes before
  // it — unless the product's word is itself a word of the groups: that one is taken as itself and loses nothing from
  // its front (rule 2), so «وسادة» is a cushion and never «و» + «سادة».
  const sameWord = (productWord, word, known) =>
    productWord === word || (!known && PREFIX.concat(SINGLE).some((p) => productWord === p + word));
  /** Does the product's word list hold the group's word (one word or two) — «ال» allowed on each of a two-word one. */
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
  /** One letter apart — a letter changed, added or dropped, and nothing else: the only slip the shop forgives. */
  function oneOff(a, b) {
    if (a === b) return false;
    const short = a.length <= b.length ? a : b, long = a.length <= b.length ? b : a;
    if (short.length < 4 || long.length - short.length > 1) return false;
    let i = 0;
    while (i < short.length && short[i] === long[i]) i += 1;
    if (short.length === long.length) return short.slice(i + 1) === long.slice(i + 1); // one letter changed
    return short.slice(i) === long.slice(i + 1); // one letter added (or dropped)
  }

  /** The index's own order: by the product's place in the shop's list. */
  const byIndex = (left, right) => left - right;

  /** The names read once: every product's words, a word → the products that hold it, and each group's words. */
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
    // the words the groups hold — taken as themselves, never with a prefix cut off
    const known = new Set(wordGroup.keys());
    // every group's products, read here once — from the word index itself, not by walking the names again (rule 7):
    // the word's own products, and for a word of two words the ones that hold the pair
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
  /**
   * The products that hold any word of a group — that is what one of its words answers. Read once, with the index (rule
   * 7).
   */
  const ofGroup = (ix, gi) => new Set(ix.groupProducts[gi] || []);
  /** The products that hold this word as it is: the same word, and the same with one of the shop's prefixes before it when that product's
   *  word is not a word of the groups itself. Read by the word and its prefixes, never by walking every name (rule 7). */
  function ofWord(ix, word) {
    const out = new Set();
    (ix.byWord.get(word) || []).forEach((i) => out.add(i)); // the same word, always
    // and with a prefix before it — only where that product's word is not a word of the groups itself (rule 2)
    for (const p of PREFIX.concat(SINGLE)) {
      if (!ix.known.has(p + word)) (ix.byWord.get(p + word) || []).forEach((i) => out.add(i));
    }
    return out;
  }
  /** The group of a word the customer typed: the word, else the same word without its «ال» family (rule 3). */
  const groupOf = (ix, w) => {
    const gi = ix.wordGroup.get(w);
    if (gi != null) return gi;
    const b = bare(w);
    return b === w ? null : (ix.wordGroup.get(b) ?? null);
  };
  /**
   * The products that hold a word the customer typed: the word as it is, and — when it carries «ال» — the same word
   * without it too.
   */
  const ofWordAll = (ix, w) => {
    const b = bare(w);
    return b === w ? ofWord(ix, w) : new Set([...ofWord(ix, w), ...ofWord(ix, b)]);
  };
  /** Rule 6: the word is near exactly one meaning — a word of a group, one letter off — and no other. */
  function repaired(ix, word) {
    const near = new Set();
    for (const [w, gi] of ix.wordGroup) if (oneOff(word, w)) near.add(gi);
    if (near.size !== 1) return null; // near two meanings (or none): the word stays as it is
    return ofGroup(ix, [...near][0]);
  }
  /** The products for a query, in the shop's order: every word of it, each with its group (rules 2–6). */
  /** The word without the «ال» family before it, when it carries one: «المكرمية» → «مكرمية», «بالمكرمية» → «مكرمية». */
  const bare = (w) => {
    for (const p of PREFIX) if (w.length > p.length + 1 && w.startsWith(p)) return w.slice(p.length);
    return w;
  };
  function find(ix, query) {
    if (!ix || !ix.count) return [];
    const whole = norm(query);
    // a group's word of two words is one word in the query (rule 4): «مصباح حائط» is a word, not two
    const one = whole ? ix.wordGroup.get(whole) : undefined;
    if (one != null) return [...ofGroup(ix, one)].sort((a, b) => a - b).map((i) => ix.products[i]);
    const q = wordsOf(query);
    if (!q.length) return [];
    let sets = q.map((w) => {
      const gi = groupOf(ix, w);
      return gi != null ? ofGroup(ix, gi) : ofWordAll(ix, w);
    });
    let out = sets.reduce((a, b) => new Set([...a].filter((i) => b.has(i))));
    // nothing at all: one letter may be put right — the query as a whole first (a word of two words with a slip), and
    // only when it is near one meaning (rule 6)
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


  /** The products a query finds as it stands — every word, each with its group — and nothing put right. */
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

  /** The SKU as typed: the whole one, or the same without its dashes, in any case. */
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

  /** The products whose word begins with this one, from three letters up («مج» brings nothing). */
  function byPrefix(ix, word) {
    if (!word || word.length < 3) return [];
    const out = new Set();
    for (const [known, list] of ix.byWord) if (known.startsWith(word)) list.forEach((at) => out.add(at));
    return [...out].sort(byIndex).map((at) => ix.products[at]);
  }

  /** The words of the shop's groups one letter away from this one, the nearest two. */
  function nearWords(ix, word) {
    const out = [];
    for (const known of ix.wordGroup.keys()) {
      if (out.length < 2 && oneOff(word, known) && !out.includes(known)) out.push(known);
    }
    return out;
  }

  /** The last word of a query, which is the one a beginning is tried on. */
  const lastOf = (words) => (words.length ? words[words.length - 1] : '');
  /** English plural: a word ending in s or es is tried without its ending too. */
  function singularOf(ix, words) {
    const last = lastOf(words);
    const stem = /es$/.test(last) ? last.replace(/es$/, '') : last.replace(/s$/, '');
    if (!stem || stem === last) return [];
    return plainOf(ix, [...words.slice(0, -1), stem].join(' '));
  }

  /** Nothing found: the one-letter repair, or the words the shop thinks were meant. */
  function repairedOf(ix, typed, words) {
    const fixed = repaired(ix, words.length === 1 ? words[0] : typed);
    if (fixed && fixed.size) {
      const used = [...ix.wordGroup.keys()].filter((known) => oneOff(words[0] || typed, known)).slice(0, 1);
      return { products: [...fixed].sort(byIndex).map((at) => ix.products[at]), how: 'repaired', meant: used };
    }
    return { products: [], how: 'none', meant: nearWords(ix, lastOf(words) || typed) };
  }

  /** What the query finds: the SKU, the words, a beginning, a plural, a repair — in that order. */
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

  /**
   * The search the panel and the page both use: what was found, how, and the word the shop thinks was meant.
   * → { products, how: 'sku' | 'name' | 'prefix' | 'repaired' | 'none', meant: [words] } · find() is untouched.
   */
  function seek(ix, query) {
    const typed = String(query == null ? '' : query).trim().slice(0, 80);
    if (!ix || !ix.count || !typed) return { products: [], how: 'none', meant: [] };
    return foundBy(ix, typed, wordsOf(typed));
  }
  const api = { norm, wordsOf, sameWord, oneOff, indexOf, find, seek, plain: plainOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSearchWords = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
