// The style sheets (rule F13): the shop's own names, the system's own colours, and both directions from one file.

const ONE_SIDE = /^(margin|padding|border)-(left|right)|^(left|right)$|^border-(top|bottom)-(left|right)-radius$/;
const SIDE_WORDS = /^(text-align|float|clear)$/;
const OWN_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla)\(/i;
const MOVES_THE_PAGE = /\b(all|width|height|top|left|right|bottom|margin[\w-]*|padding[\w-]*|inset[\w-]*)\b/;
const LINE = 120;

const blank = (text) => text.replace(/[^\n]/g, ' ');
const withoutComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, blank);

/** Every declaration with its line: { line, name, value }. The tokens (`--x: …`) are left out. */
function declarationsOf(text) {
  const out = [];
  const find = /(?<=[{;]\s*)([a-z-]+)\s*:\s*([^;{}]+)(?=[;}])/g;
  for (const hit of text.matchAll(find)) {
    if (hit[1].startsWith('--')) continue;
    out.push({ line: text.slice(0, hit.index).split('\n').length, name: hit[1], value: hit[2].trim() });
  }
  return out;
}

function oneDeclaration({ line, name, value }, report) {
  if (ONE_SIDE.test(name)) report('F13', line, `${name}: knows left from right, use inline-start / inline-end`);
  if (SIDE_WORDS.test(name) && /\b(left|right)\b/.test(value)) {
    report('F13', line, `${name}: ${value} knows left from right`);
  }
  if (OWN_COLOUR.test(value)) report('F13', line, `${name}: a colour written by hand, use a token`);
  if (/!important/.test(value)) report('F13', line, `${name}: !important`);
  if (/^(transition|transition-property|will-change)$/.test(name) && MOVES_THE_PAGE.test(value)) {
    report('F13', line, `${name}: ${value} moves the page, use transform or opacity`);
  }
}

/** Everything a style sheet is asked about. */
export function sheetOf({ text, report }) {
  text.split('\n').forEach((row, i) => {
    if (row.length <= LINE || /url\(|unicode-range/.test(row)) return;
    report('F1', i + 1, `line of ${row.length} characters (most is ${LINE})`);
  });
  const clean = withoutComments(text).replace(/@font-face\s*\{[^}]*\}/g, blank);
  for (const one of declarationsOf(clean)) oneDeclaration(one, report);
  for (const hit of clean.matchAll(/(?<![\w-])\.(?!sf-)([a-z][\w-]*)(?=[^{}]*\{)/gi)) {
    const line = clean.slice(0, hit.index).split('\n').length;
    if (!/^(ic|flip|one)$/.test(hit[1])) report('F13', line, `.${hit[1]}: the shop's names start with .sf-`);
  }
}
