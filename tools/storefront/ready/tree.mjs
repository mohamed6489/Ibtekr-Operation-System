// The package being handed over, read through git: what it changed, and every file as it was and as it is.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOM = 256 * 1024 * 1024; // what git may answer with: the fixtures of the shop are large

/**
 * The package over its base.
 * @param {string} root the repository it lies in
 * @param {string} base the commit it was cut from
 */
export function treeOf(root, base) {
  const git = (...args) =>
    execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      maxBuffer: ROOM,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  const rows = (said) => said.split('\n').filter(Boolean);
  const from = rows(git('merge-base', base, 'HEAD'))[0];
  const states = new Map(
    rows(git('diff', '--no-renames', '--name-status', from)).map((row) => {
      const [state, path] = row.split('\t');
      return [path, state];
    }),
  );
  for (const path of rows(git('ls-files', '--others', '--exclude-standard'))) states.set(path, 'A');
  const held = new Set(rows(git('ls-tree', '-r', '--name-only', from)));
  const was = new Map();
  /** A file as it was in the base, or null when it was not there. */
  const before = (path) => {
    if (!held.has(path)) return null;
    if (!was.has(path)) was.set(path, git('show', `${from}:${path}`));
    return was.get(path);
  };
  /** A file as it is now, or null when it is gone. */
  const now = (path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);
  const pick = (state) => [...states].filter(([, one]) => one === state).map(([path]) => path).sort();
  return {
    root,
    base: from,
    before,
    now,
    held: [...held],
    added: pick('A'),
    changed: pick('M'),
    gone: pick('D'),
  };
}

/** The line a place in a text is on. */
export const lineAt = (text, at) => text.slice(0, at).split('\n').length;

/**
 * The findings of a file beyond the ones it had before this package.
 * @param {(text: string) => [number, string][]} read what is wrong in a text, as [line, words]
 */
export function beyond(tree, path, read, report) {
  const old = tree.before(path);
  const had = old === null ? [] : read(old).map(([, words]) => words);
  for (const [line, words] of read(tree.now(path))) {
    const at = had.indexOf(words);
    if (at >= 0) had.splice(at, 1);
    else report(path, line, words);
  }
}
