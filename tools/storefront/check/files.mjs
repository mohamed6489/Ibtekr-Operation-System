// Which files the storefront's rules speak about, and what each one is: a pure rule, a drawing, a page, a test.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The root of the repository, with a slash at its end. */
export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Where the storefront lives in the repository. A file outside these places is not judged here. */
const PLACES = [
  /^storefront\/(?!public\/)/,
  /^tests\/storefront\//,
  /^tests\/e2e\/(storefront|store-|sf\d)/,
  /^tests\/tools\/storefront/,
  /^tests\/(real|looks)\//,
  /^tests\/(domain|adapter)\/store(front|-)/,
  /^tools\/storefront\//,
  /^supabase\/migrations\/\d+_(sf|shop|maker_book)(_|\.)/,
  /^supabase\/functions\/store-[a-z-]+\//,
  /^supabase\/functions\/_shared\/(store-|store\/acts|catalog-|maker-(book|ledger|money)|mail-send)/,
  /^supabase\/migrations\/(03[89]\d|041[1-9]|042\d)_/,
  /^app\/js\/pages\/(store-|product-(choices|problems|terms|words)\.js)/,
  /^app\/js\/adapter\/(storefront|media)/,
  /^app\/css\/storefront/,
];
const READ = /\.(js|mjs|ts|css|sql)$/;

/**
 * A file of the running system that the shop carries a copy of, as [copy, the live one]. The live one sets how it is
 * written, and it is older than these rules: a copy put in order here would only be harder to compare with it. That
 * the two are one code is asked by tests/tools/storefront-check.test.mjs.
 */
export const COPIES = new Map([
  ['storefront/lib/bundle-rules.js', 'app/js/pages/bundle-rules.js'],
  ['supabase/functions/_shared/bundle-rules.js', 'app/js/pages/bundle-rules.js'],
]);

/** The layers of storefront/, from the bottom up, and what each may take from. */
export const LAYERS = {
  lib: ['lib'],
  words: [],
  ui: ['ui', 'lib', 'words', 'public'],
  pages: ['pages', 'ui', 'lib', 'words'],
  server: ['server', 'pages', 'ui', 'lib', 'words'],
  src: ['src', 'lib'],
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
    test: /\.(test|spec)\.mjs$|_test\.ts$|^tests\/(real|looks)\//.test(path),
    server: layer === 'server' || path.startsWith('supabase/functions/'),
    browser: layer === 'src',
    app: path.startsWith('app/'),
  };
}

/** A rule of storefront/lib that the server has too: judged there as well. */
const isTwin = (path) => {
  const name = path.match(/^supabase\/functions\/_shared\/([\w-]+\.js)$/)?.[1];
  return Boolean(name) && existsSync(join(ROOT, 'storefront/lib', name));
};
const ofStore = (path) => READ.test(path) && (PLACES.some((place) => place.test(path)) || isTwin(path));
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
