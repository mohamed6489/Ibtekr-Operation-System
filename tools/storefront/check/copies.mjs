// The same lines written twice (rule O7): a run of words of the code that stands in two places becomes one function.

const RUN = 90; // words of the code in a row: about a dozen lines
// a rule the server or the dashboard needs too has a twin there, byte for byte, with a test that compares them: not a
// copy
const HOMES = /^(storefront\/lib\/|supabase\/functions\/_shared\/|app\/js\/pages\/store-lib-)/;
const TWIN = (path) => path.replace(HOMES, 'twin/');

const wordOf = (token) => `${token.type.label}${token.value === undefined ? '' : ` ${String(token.value)}`}`;

/** Remembers where each run of a file starts, and says where one was seen before. */
function runsOf({ path, tokens }, seen, report) {
  const all = tokens.map(wordOf);
  const apart = (before, i) => before.path !== path || i - before.at >= RUN;
  const isCopy = (before, i) => apart(before, i) && TWIN(before.path) !== TWIN(path);
  let quietUntil = 0;
  for (let i = 0; i + RUN <= all.length; i += 1) {
    const run = all.slice(i, i + RUN).join('\u0001');
    const before = seen.get(run);
    if (!before) seen.set(run, { path, line: tokens[i].loc.start.line, at: i });
    else if (i >= quietUntil && isCopy(before, i)) {
      const words = `the same ${RUN} words as ${before.path}:${before.line}: one function`;
      report(path, 'O7', tokens[i].loc.start.line, words);
      quietUntil = i + RUN;
    }
  }
}

/**
 * Looks for copies among the files that were read.
 * @param {{ path: string, tokens: object[] }[]} files
 * @param {(path: string, rule: string, line: number, words: string) => void} report
 */
export function copiesOf(files, report) {
  const seen = new Map();
  for (const file of files) runsOf(file, seen, report);
}
