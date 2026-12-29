// The migrations (rules F14 and G15): a function that runs with the owner's rights says who may call it, and a new
// table is closed before anyone is let in.

const MOST = 140;
// data a tool writes is read by nobody: its first line names the tool
const BY_A_TOOL = /^-- written by tools\/[\w./-]+/;
const lineAt = (text, at) => text.slice(0, at).split('\n').length;
const plain = (text) => text.replace(/--[^\n]*/g, (row) => ' '.repeat(row.length));
const has = (text, words) => new RegExp(words, 'i').test(text);

/** One function of the file: its head up to the `$$`, and its body between the two. */
function oneOf(text, hit) {
  const line = lineAt(text, hit.index);
  const quote = text.slice(hit.index).match(/\$[a-z_]*\$/i);
  const from = hit.index + (quote?.index ?? 0);
  const to = quote ? text.indexOf(quote[0], from + quote[0].length) : from;
  return { name: hit[1], at: hit.index, line, head: text.slice(hit.index, from), body: text.slice(from, to) };
}

function functionsOf(text) {
  const start = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_]\w*)\s*\(/gi;
  return [...text.matchAll(start)].map((hit) => oneOf(text, hit));
}

const refused = (text, name) => has(text, `revoke\\s+(all|execute)[^;]*function\\s+(public\\.)?${name}\\b`);
const glued = (body) => has(body, '\\bexecute\\s+(?!format\\b|function\\b)[^;]*\\|\\|');
const wholeRow = (body) => has(body, 'to_jsonb\\s*\\(\\s*\\w+\\s*\\)|row_to_json|select\\s+\\*');

function hasLineAbove(text, at) {
  const above = text.slice(0, at).trimEnd().split('\n').at(-1) ?? '';
  return above.trim().startsWith('--');
}

function oneFunction({ name, head, body, line, at }, text, report) {
  const say = (rule, words) => report(rule, line, `${name}(): ${words}`);
  if (!has(head, 'set\\s+search_path')) say('G15', 'no `set search_path`');
  if (has(head, 'security\\s+definer') && !refused(text, name)) {
    say('G15', "runs with the owner's rights and nobody was refused: revoke … from public, anon");
  }
  if (glued(body)) say('G15', 'SQL glued from text: format(%I, %L) with using');
  if (name.startsWith('sf_') && wholeRow(body)) say('G12', 'gives a whole row: name the keys');
  if (!hasLineAbove(text, at)) say('F8', 'no line above it that says what it gives');
}

const TABLE_NEEDS = [
  [(name) => `alter\\s+table\\s+(public\\.)?${name}\\s+enable\\s+row\\s+level\\s+security`, 'no row level security'],
  [(name) => `revoke\\s+all\\s+on[^;]*\\b${name}\\b[^;]*from`, 'not closed first: revoke all … from anon'],
  [(name) => `grant\\s+[^;]*\\bon[^;]*\\b${name}\\b`, 'no grant: nobody can read it on the live project'],
];

function oneTable(name, line, text, report) {
  for (const [words, missing] of TABLE_NEEDS) {
    if (!has(text, words(name))) report('G15', line, `${name}: ${missing}`);
  }
}

/** Everything a migration is asked about. */
export function migrationOf({ text, report }) {
  const rows = BY_A_TOOL.test(text) ? [] : text.split('\n');
  rows.forEach((row, i) => {
    if (row.length > MOST) report('F1', i + 1, `line of ${row.length} characters (most is ${MOST})`);
  });
  const clean = plain(text);
  for (const one of functionsOf(clean)) oneFunction(one, text, report);
  const tables = clean.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_]\w*)/gi);
  for (const hit of tables) oneTable(hit[1], lineAt(clean, hit.index), clean, report);
}
