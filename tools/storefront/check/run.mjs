// Runs every rule over the files that were asked for, and prints what it found: file:line rule words.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { callsOf } from './calls.mjs';
import { copiesOf } from './copies.mjs';
import { sheetOf } from './css.mjs';
import { allFiles, changedFiles, COPIES, kindOf, ROOT } from './files.mjs';
import { htmlOf } from './html.mjs';
import { commentsOf, linesOf, shapeOf } from './js-shape.mjs';
import { importsOf, testsOf, textsOf } from './layers.mjs';
import { parse } from './parse.mjs';
import { migrationOf } from './sql.mjs';

const KNOWN = join(ROOT, 'tools/storefront/check/known.json');
const OF_CODE = [linesOf, shapeOf, commentsOf, htmlOf, callsOf, importsOf, textsOf, testsOf];

/**
 * Reads one file and gives what is wrong in it.
 * @param {string} path from the root of the repository
 * @param {string} text what is in it
 * @returns {{ found: object[], tokens: object[] }}
 */
export function read(path, text) {
  if (COPIES.has(path)) return { found: [], tokens: [] };
  const file = kindOf(path);
  const found = [];
  const report = (rule, line, words) => found.push({ path, rule, line, words });
  if (file.ext === 'css') sheetOf({ text, report });
  if (file.ext === 'sql') migrationOf({ text, report });
  if (file.ext === 'css' || file.ext === 'sql') return { found, tokens: [] };
  try {
    const { tree, comments, tokens } = parse(text, file.ext);
    for (const rule of OF_CODE) rule({ file, text, tree, comments, report });
    return { found, tokens };
  } catch (error) {
    report('F0', error.loc?.line ?? 1, `cannot be read: ${error.message}`);
    return { found, tokens: [] };
  }
}

/** Reads many files, and looks for copies between them. */
export function readAll(paths) {
  const found = [];
  const code = [];
  for (const path of paths) {
    const one = read(path, readFileSync(join(ROOT, path), 'utf8'));
    found.push(...one.found);
    if (!kindOf(path).test) code.push({ path, tokens: one.tokens });
  }
  copiesOf(code, (path, rule, line, words) => found.push({ path, rule, line, words }));
  return found;
}

/** How many times each rule was broken in each file: { path: { rule: n } }. */
export function countOf(found) {
  const out = {};
  for (const { path, rule } of found) {
    out[path] ??= {};
    out[path][rule] = (out[path][rule] ?? 0) + 1;
  }
  return out;
}

/** What is new: a rule broken in a file more times than it was when the rules were written. */
export function beyond(found, known) {
  const now = countOf(found);
  return found.filter(({ path, rule }) => now[path][rule] > (known[path]?.[rule] ?? 0));
}

const knownNow = () => (existsSync(KNOWN) ? JSON.parse(readFileSync(KNOWN, 'utf8')) : {});

function asked(args) {
  if (args[0] === '--all') return { paths: allFiles(), known: knownNow() };
  // a new file is not among the known ones, so it starts from nothing; an old one may not get worse
  if (args[0] === '--base') return { paths: changedFiles(args[1]), known: knownNow() };
  return { paths: args, known: {} };
}

function main(args) {
  if (args[0] === '--write-known') {
    writeFileSync(KNOWN, `${JSON.stringify(countOf(readAll(allFiles())), null, 1)}\n`);
    return;
  }
  const { paths, known } = asked(args);
  const found = beyond(readAll(paths), known).sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
  for (const { path, line, rule, words } of found) process.stdout.write(`${path}:${line} ${rule} ${words}\n`);
  process.stdout.write(`${paths.length} files read, ${found.length} found\n`);
  process.exitCode = found.length ? 1 : 0;
}

if (process.argv[1]?.endsWith('run.mjs')) main(process.argv.slice(2));
