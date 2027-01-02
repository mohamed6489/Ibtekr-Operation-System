// media-move — the old site's uploads folder, moved to the pictures bucket under the same addresses (SF-026 §4).
// What moves is only what the shape allows AND what its first bytes say is a picture: the WooCommerce uploads folder
// also holds logs, backups, customer files and plugin leftovers, and the old site's .htaccess (which the bucket does not
// read) is the only thing that was hiding them. Everything else is counted in a report — by folder and by reason, with
// no file names, because the folder holds people's own files.
//   node tools/storefront/media-move.mjs <uploads-dir> [--put <dir-of-keys>] [--state <file>] [--dry]
// It stops where it was and goes on from there: the state file keeps the addresses already moved, and a second run of
// the same folder moves nothing and writes nothing.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import '../../storefront/lib/media-path.js';

const M = () => globalThis.IBMediaPath;
const PICTURE = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

/** Every file under a folder, as the address it would have here: `/wp-content/uploads/<year>/<month>/<name>`. */
export function filesOf(dir) {
  const out = [];
  const walk = (at) => {
    for (const name of readdirSync(at)) {
      const full = join(at, name);
      const one = statSync(full);
      if (one.isDirectory()) walk(full);
      else out.push({ full, path: '/wp-content/uploads/' + relative(dir, full).split(sep).join('/') });
    }
  };
  walk(dir);
  return out;
}

/** Whether one file may move: the shape says it may, and its first bytes say it is what the shape says. */
export function mayMove(bytes, path) {
  if (!PICTURE.test(path)) return { ok: false, why: 'not-a-picture-name' };
  if (M().shapeOf(path) !== 'upload') return { ok: false, why: 'not-our-shape' };
  const type = M().mimeOf(bytes);
  if (!type) return { ok: false, why: 'bytes-are-not-a-picture' };
  const named = M().typeOfName(path);
  if (named && named !== type) return { ok: false, why: 'name-and-bytes-disagree' };
  return { ok: true, type };
}

/**
 * One move: `{ moved, kept, bytes, report }`. `put(path, bytes, type)` writes one picture and answers true when it is
 * there; `state` is the file that remembers what was written. Without `put` (a dry run) nothing is written anywhere.
 */
export async function moveAll(
  { dir, put = null, state = null, dry = false, read = (full) => new Uint8Array(readFileSync(full)) },
) {
  const done = state && existsSync(state) ? new Set(JSON.parse(readFileSync(state, 'utf8')).moved || []) : new Set();
  const report = new Map(); // folder + reason → count, never a name
  const add = (path, why) => {
    const folder = path.split('/').slice(0, 4).join('/');
    const key = folder + ' · ' + why;
    report.set(key, (report.get(key) || 0) + 1);
  };
  let moved = 0;
  let kept = 0;
  let bytes = 0;
  for (const one of filesOf(dir)) {
    if (done.has(one.path)) {
      kept += 1;
      continue;
    }
    const content = read(one.full);
    const may = mayMove(content, one.path);
    if (!may.ok) {
      kept += 1;
      add(one.path, may.why);
      continue;
    }
    if (!dry && put) {
      const wrote = await put(one.path, content, may.type);
      if (!wrote) {
        kept += 1;
        add(one.path, 'refused-by-the-bucket');
        continue;
      }
      done.add(one.path);
      if (state) writeFileSync(state, JSON.stringify({ moved: [...done] }, null, 0));
    }
    moved += 1;
    bytes += content.length;
  }
  return {
    moved,
    kept,
    bytes,
    report: [...report.entries()].map(([why, count]) => ({ why, count })).sort((a, b) => b.count - a.count),
  };
}

if (process.argv[1] && process.argv[1].endsWith('media-move.mjs')) {
  const args = process.argv.slice(2);
  const dir = args.find((x) => !x.startsWith('--'));
  const state = args.includes('--state') ? args[args.indexOf('--state') + 1] : null;
  const dry = args.includes('--dry');
  if (!dir) {
    console.error('node tools/storefront/media-move.mjs <uploads-dir> [--state <file>] [--dry]');
    process.exit(2);
  }
  // the bucket is not reachable from here: a run without --put only says what would move
  const out = await moveAll({ dir, state, dry });
  console.log(JSON.stringify(out, null, 2));
}
