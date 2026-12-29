// Which files the storefront's rules speak about, and what each one is: a pure rule, a drawing, a page, a test.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The root of the repository, with a slash at its end. */
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Where the storefront lives in the repository. A file outside these places is not judged here. */
const PLACES = [
  /^storefront\/(?!public\/)/,
  /^tests\/storefront\//,
  /^tests\/e2e\/(storefront|store-)/,
  /^tests\/tools\/storefront/,
  /^tests\/(domain|adapter)\/store(front|-)/,
  /^tools\/storefront\//,
  /^supabase\/functions\/store-[a-z-]+\//,
  /^supabase\/functions\/_shared\/(store-|money-rules|maker-book|maker-ledger|route|shipping|search-words)/,
  /^supabase\/migrations\/03[89]\d_/,
  /^app\/js\/pages\/store-/,
  /^app\/js\/adapter\/storefront/,
  /^app\/css\/storefront/,
];
const READ = /\.(js|mjs|ts|css|sql)$/;

/** The layers of storefront/, from the bottom up, and what each may take from. */
export const LAYERS = {
  lib: ['lib'],
  words: [],
  ui: ['ui', 'lib', 'words', 'public'],
  pages: ['pages', 'ui', 'lib', 'words'],
  server: ['server', 'pages', 'ui', 'lib', 'words'],
  src: ['src'],
};

/**
 * What a path is.
 * @param {string} path from the root of the repository
 * @returns {{ path: string, ext: string, layer: string|null, test: boolean, server: boolean, browser: boolean,
 *   app: boolean }}
 */
export function kindOf(path) {
  const layer = path.match(/^storefront\/([a-z]+)\//)?.[1] ?? null;
  return {
    path,
    ext: path.split('.').pop(),
    layer,
    test: /\.(test|spec)\.mjs$|_test\.ts$/.test(path),
    server: layer === 'server' || path.startsWith('supabase/functions/'),
    browser: layer === 'src',
    app: path.startsWith('app/'),
  };
}

const ofStore = (path) => READ.test(path) && PLACES.some((place) => place.test(path));
const git = (...args) => {
  const said = execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' });
  return said.split('\n').filter(Boolean);
};

function filesUnder(dir) {
  const full = join(ROOT, dir);
  return readdirSync(full).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (name === 'node_modules') return [];
    return statSync(join(ROOT, path)).isDirectory() ? filesUnder(path) : [path];
  });
}

/** Every file of the storefront. */
export function allFiles() {
  const tops = [
    'storefront',
    'tests',
    'tools/storefront',
    'supabase/functions',
    'supabase/migrations',
    'app/js',
    'app/css',
  ];
  return tops.flatMap(filesUnder).filter(ofStore).sort();
}

/** What changed since `base`, with what is not committed yet: the files of one package. */
export function changedFiles(base) {
  const from = git('merge-base', base, 'HEAD')[0];
  const changed = git('diff', '--name-only', '--diff-filter=d', from);
  const added = git('ls-files', '--others', '--exclude-standard');
  return [...new Set([...changed, ...added])].filter(ofStore).sort();
}
