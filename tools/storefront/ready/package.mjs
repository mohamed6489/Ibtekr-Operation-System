// The package itself: nothing left at the root, no path of somebody's own machine, no old test cut to make it pass,
// and no new finding hidden among the old ones.
import { lineAt } from './tree.mjs';

const TEST = /^(tests\/.*\.mjs|supabase\/tests\/.*\.sql|supabase\/functions\/.*_test\.ts)$/;
const CODE = /\.(mjs|js|ts|sql|json|toml|yml)$/;
const MACHINE = /(['"`(\s])(\/(?:downloads|workspace|tmp|home|Users|mnt|root)\/[\w./-]*)/g;
const KNOWN = 'tools/storefront/check/known.json';

/** The lines of an old test that are not in the new one any more. */
function cutOf(before, now) {
  const left = new Map();
  for (const row of now.split('\n')) left.set(row.trim(), (left.get(row.trim()) ?? 0) + 1);
  return before.split('\n').filter((row) => {
    const key = row.trim();
    if (!key) return false;
    const still = left.get(key) ?? 0;
    left.set(key, still - 1);
    return still < 1;
  });
}

function oldTestsKept(tree, report) {
  for (const path of tree.gone.filter((one) => TEST.test(one))) report(path, 1, 'a test of the system was taken out');
  for (const path of tree.changed.filter((one) => TEST.test(one))) {
    const cut = cutOf(tree.before(path), tree.now(path));
    if (cut.length) report(path, 1, `${cut.length} lines of an old test are gone: ${cut[0].trim().slice(0, 70)}`);
  }
}

function nothingLeftBehind(tree, report) {
  for (const path of tree.added.filter((one) => !one.includes('/'))) {
    report(path, 1, 'left at the root of the repository');
  }
  for (
    const path of [...tree.added, ...tree.changed].filter((one) => CODE.test(one) && !/fixtures|node_modules/.test(one))
  ) {
    const text = tree.now(path);
    const old = tree.before(path) ?? '';
    for (const hit of text.matchAll(MACHINE)) {
      if (!old.includes(hit[2])) report(path, lineAt(text, hit.index), `a place on one machine only: ${hit[2]}`);
    }
  }
}

/** The list of old findings may only get shorter. */
function nothingHidden(tree, report) {
  if (!tree.changed.includes(KNOWN)) return;
  const old = JSON.parse(tree.before(KNOWN));
  for (const [path, rules] of Object.entries(JSON.parse(tree.now(KNOWN)))) {
    for (const [rule, n] of Object.entries(rules)) {
      const was = old[path]?.[rule] ?? 0;
      if (n > was) report(KNOWN, 1, `${path} ${rule}: ${was} became ${n} — clean the file, not the list`);
    }
  }
}

/** Is the package itself in order? */
export function packageClean(tree, report) {
  nothingLeftBehind(tree, report);
  oldTestsKept(tree, report);
  nothingHidden(tree, report);
}
