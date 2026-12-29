// wordpaths: a word composed from the font's own outlines, in the page, with no font and no shaper (P7's engraving file).
//
// The data is design/fonts/paths/<font>.json (tools/design-print/font-paths-json.py): every Arabic letter in its four forms with its
// outline and advance, and lam + alef as one letter. The three steps are the ones the trial proved against the browser: the form the
// neighbours give a letter, lam + alef as one letter, and the first letter of a word on the right.
//
// The limits are the trial's own and are written in tools/design-print/README.md: no harakat (they are not in the data), no ligature
// beyond lam + alef, and one direction per line.

const FORMS = ['isolated', 'final', 'initial', 'medial'];
const ALEF_AFTER_LAM = new Set([0x0622, 0x0623, 0x0625, 0x0627]);
const LIG = { 0x0622: 'FEF5', 0x0623: 'FEF7', 0x0625: 'FEF9', 0x0627: 'FEFB' };
const hex = (cp) => cp.toString(16).toUpperCase().padStart(4, '0');

/** The word's letters, each in the form its neighbours give it, with lam + alef made one letter. */
export function shapeWord(word, data) {
  const letters = [...String(word ?? '')].map((ch) => ch.codePointAt(0));
  const out = [];
  for (let i = 0; i < letters.length; i++) {
    const cp = letters[i];
    const entry = data.letters[hex(cp)];
    // lam + alef is one letter of its own: it joins the letter before it (to its right) and never the one after
    if (cp === 0x0644 && i + 1 < letters.length && ALEF_AFTER_LAM.has(letters[i + 1])) {
      const prevJoins = !!out.length && out[out.length - 1].joinsNext;
      const pair = parseInt(LIG[letters[i + 1]], 16);
      // …FB is the isolated form, …FA the one joined to the letter before it
      out.push({ cp: prevJoins ? pair - 1 : pair, joinsNext: false, joinsPrev: true });
      i++;
      continue;
    }
    if (!entry) { out.push({ cp, joinsNext: false, joinsPrev: false, missing: true }); continue; }
    out.push({ cp, joinsNext: !!entry.initial, joinsPrev: !!entry.final });
  }
  for (let k = 0; k < out.length; k++) {
    const o = out[k];
    const prev = k ? out[k - 1] : null;
    const next = k + 1 < out.length ? out[k + 1] : null;
    const joinedPrev = !!(prev && prev.joinsNext);
    const joinedNext = !!(next && next.joinsPrev && o.joinsNext);
    o.form = joinedPrev && joinedNext ? 'medial' : joinedNext ? 'initial' : joinedPrev ? 'final' : 'isolated';
  }
  return out;
}

/**
 * One word as paths: each glyph's outline and where it sits on the line, in the font's own units, right to left.
 * @returns {{ glyphs: { d: string, x: number, adv: number }[], width: number, missing: number[] }}
 */
export function composeWord(word, data) {
  const letters = shapeWord(word, data);
  const glyphs = [];
  const missing = [];
  for (const o of letters) {
    const entry = data.letters[hex(o.cp)];
    const pick = entry && (entry[o.form] || entry.isolated);
    if (!pick || !pick.length) { missing.push(o.cp); continue; }
    for (const g of pick) glyphs.push({ d: g.d, adv: g.adv });
  }
  const width = glyphs.reduce((n, g) => n + g.adv, 0);
  let at = 0;
  for (const g of glyphs) {
    // the first letter of the word is the rightmost: it starts at the width and walks left
    g.x = width - at - g.adv;
    at += g.adv;
  }
  return { glyphs, width, missing };
}

/**
 * A whole line: words right to left, the first word on the right, a space between them.
 * @returns {{ glyphs: {d, x, adv}[], width: number, missing: number[] }}
 */
export function composeLine(text, data, space = null) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const gap = Number.isFinite(space) && space > 0 ? space : Math.round((data.upem || 1000) * 0.25);
  const composed = words.map((w) => composeWord(w, data));
  const total = composed.reduce((n, c) => n + c.width, 0) + gap * Math.max(0, composed.length - 1);
  const glyphs = [];
  const missing = [];
  let right = total;
  for (const c of composed) {
    for (const g of c.glyphs) glyphs.push({ d: g.d, x: g.x + (right - c.width), adv: g.adv });
    missing.push(...c.missing);
    right -= c.width + gap;
  }
  return { glyphs, width: total, missing };
}
