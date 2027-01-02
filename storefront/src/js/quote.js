// The cart's sum, asked of the server (SF-016): one call at a time, the newest answer wins, and a late answer to an old
// question is thrown away rather than drawn. Nothing here counts money - the server's IBmoney.quoteOf does that.
const listeners = new Set();
let asking = null;
let wanted = null;

/** What is sent: the lines and the codes, and the governorate when one was chosen. Nothing else. */
export function askOf(lines, codes, state) {
  const ask = {
    lines: lines.map(({ id, variation, qty, options, answers, design }) => {
      const one = { id, qty };
      if (variation != null) one.variation = variation;
      if (options) one.options = options;
      if (answers && answers.length) one.answers = answers;
      if (design) one.design = design;
      return one;
    }),
  };
  if (codes && codes.length) ask.codes = codes;
  if (state) ask.state = state;
  return ask;
}

/** The answer drawn on the page, for whoever listens. */
export function onQuote(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const tell = (answer) => listeners.forEach((listener) => listener(answer));

/**
 * Asks for a sum. While a call is out, the newest question waits and the ones before it are forgotten: the cart is one
 * answer, and the last thing the visitor did is the one that counts.
 */
export async function askQuote(ask, fetchIt = fetch) {
  wanted = ask;
  if (asking) return asking;
  asking = (async () => {
    let last = null;
    while (wanted) {
      const now = wanted;
      wanted = null;
      const answer = await fetchIt('/api/quote', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(now),
      }).then((response) => response.json()).catch(() => null);
      if (answer) {
        last = answer;
        tell(answer);
      }
    }
    asking = null;
    return last;
  })();
  return asking;
}
