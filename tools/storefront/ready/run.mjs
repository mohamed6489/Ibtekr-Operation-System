// Runs every reader of the gate over one package, and says what each one found.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { light } from './light.mjs';
import { liveSafe } from './live-safe.mjs';
import { askedByName } from './names.mjs';
import { packageClean } from './package.mjs';
import { panelKit } from './panel-kit.mjs';
import { sqlKept } from './sql-kept.mjs';
import { styleNames } from './style-names.mjs';
import { treeOf } from './tree.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const READERS = [
  ['R1 the database functions that were there', sqlKept],
  ['R2 the system that is running today', liveSafe],
  ['R3 the package itself', packageClean],
  ['R4 the screens of the system', panelKit],
  ['R5 the questions to the database', askedByName],
  ['R6 the names in the style sheets', styleNames],
  ['R7 what every sign-in downloads', light],
];
const MAIN = 'origin/main'; // what is running today; --live names another branch or commit
const MOST = 25; // lines of one reader on the screen: the first ones already say what to do; --all prints every one

const valueOf = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const isKnown = (root, name) =>
  spawnSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `${name}^{commit}`]).status === 0;

function codeRules(root, base) {
  const child = spawnSync(process.execPath, [`${root}/tools/storefront/check.mjs`, '--base', base], {
    encoding: 'utf8',
  });
  const rows = (child.stdout ?? '').trim().split('\n').filter((row) => !/^\d+ files read/.test(row));
  return { title: 'R0 the rules of the code (check.mjs)', rows: child.status === 0 ? [] : rows };
}

function show({ title, rows }, most) {
  process.stdout.write(`${rows.length ? '✗' : '✓'} ${title}${rows.length ? `: ${rows.length}` : ''}\n`);
  for (const row of rows.slice(0, most)) process.stdout.write(`    ${row}\n`);
  if (rows.length > most) process.stdout.write(`    … and ${rows.length - most} more\n`);
}

function main(args) {
  const base = valueOf(args, '--base');
  if (!base) {
    process.stdout.write('ready.mjs --base <the commit the package was cut from> [--live <origin/main>] [--all]\n');
    process.exitCode = 2;
    return;
  }
  const root = valueOf(args, '--root') ?? ROOT;
  const live = valueOf(args, '--live') ?? MAIN;
  const missing = [base, live].find((name) => !isKnown(root, name));
  if (missing) {
    process.stdout.write(`${missing} is not in this repository: git fetch origin main, or name another commit\n`);
    process.exitCode = 2;
    return;
  }
  const tree = treeOf(root, base, live);
  const parts = [
    codeRules(root, base),
    ...READERS.map(([title, read]) => {
      const rows = [];
      read(tree, (path, line, words) => rows.push(`${path}:${line} ${words}`));
      return { title, rows };
    }),
  ];
  parts.forEach((part) => show(part, args.includes('--all') ? Infinity : MOST));
  const found = parts.reduce((sum, one) => sum + one.rows.length, 0);
  process.stdout.write(found ? `NOT READY: ${found} to fix\n` : 'READY: now the browser tests\n');
  process.exitCode = found ? 1 : 0;
}

main(process.argv.slice(2));
