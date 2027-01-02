// SF-026 §3 · the catalog function's three acts, driven the way the function runs them: a member's JWT (or the sync
// secret), the database's own permission check first, the address made by the server and never by the browser, and each
// size signed on its own line — a line the Worker's own check accepts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../../supabase/functions/store-catalog/handle.js';
import { baseOf, slugOf } from '../../supabase/functions/store-catalog/acts/picture_start.js';
import { uuidFrom } from '../../supabase/functions/store-catalog/acts/social_keep.js';
import '../../storefront/lib/media-path.js';

const M = globalThis.IBMediaPath;
const SECRET = 'door-secret';
const NOW = 1790000000; // 2027-09-… the month the address is made under
const SITE = 'https://ibtekr.club';
const WEBP = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8 '), 0, 0, 0, 0, 0, 0, 0, 0]);
const HASH = 'a'.repeat(64);

const depsOf = (over = {}) => ({
  member: 'member-1',
  sync: false,
  now: NOW,
  site: SITE,
  secret: SECRET,
  log: () => {},
  db: { rpc: async () => true },
  readThumb: async () => null,
  upload: async () => true,
  ...over,
});

const ask = (body) => handle({ body }, depsOf());

test('26.3 · who is asking: a member, or the sync secret for social_keep only', async () => {
  assert.equal((await handle({ body: { action: 'picture_start' } }, depsOf({ member: null }))).status, 401);
  assert.equal((await handle({ body: { action: 'social_keep' } }, depsOf({ member: null }))).status, 401);
  assert.equal((await handle({ body: { action: 'social_keep' } }, depsOf({ member: null, sync: true }))).status, 200);
  assert.equal((await handle({ body: { action: 'nope' } }, depsOf())).status, 404);
});

test('26.3 · the database refusal becomes a 403, not a crash', async () => {
  const db = {
    rpc: async () => {
      const e = new Error('no permission: store.edit');
      e.code = '42501';
      throw e;
    },
  };
  const res = await handle(
    { body: { action: 'picture_start', hash: HASH, type: 'image/webp', sizes: { 640: 100 } } },
    depsOf({ db }),
  );
  assert.equal(res.status, 403);
  assert.equal(res.body.error, 'no_permission');
});

test('26.1 · picture_start makes the address and signs each size on its own line', async () => {
  const res = await ask({
    action: 'picture_start',
    name: 'Bamboo Set 01',
    hash: HASH,
    type: 'image/webp',
    sizes: { 320: 900, 640: 1800, full: 9000 },
  });
  assert.equal(res.status, 200);
  const sizes = res.body.picture.sizes;
  assert.equal(sizes.length, 3);
  assert.match(res.body.picture.base, /^\/media\/\d{4}\/\d{2}\/bamboo-set-01-aaaaaaaa\.webp$/);
  assert.equal(sizes[0].path, res.body.picture.base.replace('.webp', '-320.webp'));
  assert.equal(sizes[2].path, res.body.picture.base.replace('.webp', '-full.webp'));
  for (const one of sizes) {
    // the Worker's own check accepts the line the function made
    assert.deepEqual(
      await M.checkOf(
        { path: one.path, size: one.bytes, type: one.type, until: one.until, sign: one.sign },
        SECRET,
        NOW,
      ),
      { ok: true, why: null },
    );
    // and every part is covered: change the size and the line no longer fits
    assert.equal(
      (await M.checkOf(
        { path: one.path, size: one.bytes + 1, type: one.type, until: one.until, sign: one.sign },
        SECRET,
        NOW,
      )).why,
      'signature',
    );
  }
  assert.equal(new Set(sizes.map((x) => x.sign)).size, 3); // three lines, not one
});

test('26.3 · picture_start refuses a hash, a type, or a size that is not one of ours', async () => {
  assert.equal(
    (await ask({ action: 'picture_start', hash: 'nope', type: 'image/webp', sizes: { 640: 1 } })).body.field,
    'hash',
  );
  assert.equal(
    (await ask({ action: 'picture_start', hash: HASH, type: 'image/gif', sizes: { 640: 1 } })).body.field,
    'type',
  );
  assert.equal((await ask({ action: 'picture_start', hash: HASH, type: 'image/webp', sizes: {} })).body.field, 'sizes');
  assert.equal(
    (await ask({ action: 'picture_start', hash: HASH, type: 'image/webp', sizes: { 400: 1 } })).body.field,
    'sizes',
  );
  assert.equal(
    (await ask({ action: 'picture_start', hash: HASH, type: 'image/webp', sizes: { 640: 20 * 1024 * 1024 } })).body
      .field,
    'sizes',
  );
  const noSecret = await handle({
    body: { action: 'picture_start', hash: HASH, type: 'image/webp', sizes: { 640: 1 } },
  }, depsOf({ secret: '' }));
  assert.equal(noSecret.status, 500);
});

test("26.3 · picture_done writes the site's own address, and the original has no row", async () => {
  const seen = [];
  const db = {
    rpc: async (name, args) => {
      seen.push({ name, args });
      return { id: 'row-1', path: args.p.path, url: args.p.url };
    },
  };
  const path = '/media/2027/09/bamboo-set-01-aaaaaaaa-640.webp';
  const ok = await handle(
    { body: { action: 'picture_done', path, bytes: 1800, alt_ar: 'طقم', alt_en: 'set' } },
    depsOf({ db }),
  );
  assert.equal(ok.status, 200);
  assert.equal(seen[0].name, 'shop_media_taken');
  assert.equal(seen[0].args.p.url, SITE + path);
  assert.equal(seen[0].args.p.kind, 'picture');
  // the room: both numbers or neither
  const roomed = await handle({ body: { action: 'picture_done', path, bytes: 1800, w: 640, h: 427 } }, depsOf({ db }));
  assert.equal(roomed.status, 200);
  assert.equal(seen[1].args.p.w, 640);
  assert.equal(seen[1].args.p.h, 427);
  assert.equal(
    (await handle({ body: { action: 'picture_done', path, bytes: 1800, w: 640 } }, depsOf({ db }))).body.field,
    'size',
  );
  assert.equal(
    (await handle({ body: { action: 'picture_done', path, bytes: 1800, w: 0, h: 0 } }, depsOf({ db }))).body.field,
    'size',
  );
  const full = await handle(
    { body: { action: 'picture_done', path: path.replace('-640', '-full'), bytes: 9000 } },
    depsOf({ db }),
  );
  assert.equal(full.status, 400);
  const bad = await handle({ body: { action: 'picture_done', path: '/media/backup.sql', bytes: 10 } }, depsOf({ db }));
  assert.equal(bad.status, 400);
  assert.equal(seen.length, 2);
});

test("26.6 · social_keep copies each post once, to a name that is the post's own", async () => {
  const rows = [{ post_id: '181668', thumb_path: 'platform/ig/181668.jpg' }, {
    post_id: '181669',
    thumb_path: 'platform/ig/181669.jpg',
  }, { post_id: '181670', thumb_path: 'platform/ig/181670.jpg' }];
  const written = [];
  const db = {
    rpc: async (name, args) => (name === 'shop_media_social_src' ? rows : written.push(args.p) && { id: 'x' }),
  };
  const readThumb = async (path) => (path.endsWith('181669.jpg') ? new TextEncoder().encode('not a picture') : WEBP);
  const upload = async (path) => {
    written.push({ path });
    return true;
  };
  const res = await handle(
    { body: { action: 'social_keep' } },
    depsOf({ member: null, sync: true, db, readThumb, upload }),
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.kept.length, 2);
  assert.equal(res.body.skipped, 1);
  const one = await uuidFrom('181668');
  assert.match(one, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(await uuidFrom('181668'), one); // the same post is the same name, so a second run writes nothing
  assert.equal(M.shapeOf('/media/social/' + one + '.webp'), 'social');
  assert.equal(slugOf('  Bamboo — Set!! 01 '), 'bamboo-set-01');
  assert.equal(baseOf('x', HASH, 'image/jpeg', NOW).endsWith('.jpg'), true);
});
