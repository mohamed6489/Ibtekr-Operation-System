const listeners = new Set();
let asking = null;
let wanted = null;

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

export function onQuote(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const tell = (answer) => listeners.forEach((listener) => listener(answer));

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
