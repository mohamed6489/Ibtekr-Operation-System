// The database of the real shop: a Postgres inside Node with every migration of the repository in it, in their order,
// each one a session of its own, and then the made-up shop (catalog.sql). What the migrations built is kept between two
// runs, by what it was built from; the shop itself is written new every time.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const MIGRATIONS = 'supabase/migrations/';
const BEFORE = ['supabase/tests/_local_auth_stub.sql', 'tools/storefront/real/storage.sql'];
// the words of the pages, which a person runs once after the migrations — while they are a file of their own
const SEED = ['supabase/seed/sf_pages.sql'].filter((file) => existsSync(ROOT + file));
const CATALOG = ['tools/storefront/real/knock.sql', 'tools/storefront/real/catalog.sql'];
const extensions = { pgcrypto };

const read = (file) => readFileSync(ROOT + file, 'utf8');

/** The fingerprint of a text, as hex: what a kept database is named by, and what `shop_keys` holds of a key. */
export const sha = (text) => createHash('sha256').update(text).digest('hex');

/** A database as a new session finds it. */
async function fresh(pg) {
  await pg.exec('set search_path to "$user", public');
  return pg;
}

/** Runs the files one by one and says which one stopped. */
async function run(pg, files) {
  for (const file of files) {
    await pg.exec(read(file)).catch((error) => {
      throw new Error(`${file}: ${error.message}`);
    });
    await pg.exec('discard all');
    await fresh(pg);
  }
  return pg;
}

/** Every migration once, kept in a file another run opens in a second. */
async function built(files, kept) {
  const pg = await run(await PGlite.create({ extensions }), files);
  const mine = kept + process.pid; // two runs at once write two files, and the last one is the one that stays
  writeFileSync(mine, Buffer.from(await (await pg.dumpDataDir('none')).arrayBuffer()));
  renameSync(mine, kept);
  await pg.close();
}

/** The shop's database, ready: the migrations, the words of the pages, then the made-up shop. */
export async function database() {
  const names = readdirSync(ROOT + MIGRATIONS).filter((one) => one.endsWith('.sql')).sort();
  const files = [...BEFORE, ...names.map((one) => MIGRATIONS + one), ...SEED];
  const mark = sha(files.map((one) => one + read(one)).join('')).slice(0, 24);
  const kept = join(tmpdir(), `sf-real-${mark}.tar`);
  if (!existsSync(kept)) await built(files, kept);
  const pg = await PGlite.create({ extensions, loadDataDir: new Blob([readFileSync(kept)]) });
  return run(await fresh(pg), CATALOG);
}
