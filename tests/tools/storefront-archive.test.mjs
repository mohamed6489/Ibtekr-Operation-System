// The archive of the old site (package storefront-0, output 5): take.sh and verify.sh run for real on a small made-up
// site, with a stand-in for WP-CLI and for MariaDB (the real pair is tried by hand — the plan has the run): the
// pictures' half, the database's counts against an open shop, what a damaged archive answers, and what take.sh
// refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../tools/storefront/archive/', import.meta.url));
const PASS = 'sixteen letters or more', skip = spawnSync('gpg', ['--version']).status === 0 ? false : 'gpg is not here';
const sh = (script, args, cwd, env = {}, input = '') => {
  const r = spawnSync('bash', [join(dir, script), ...args], {
    cwd,
    encoding: 'utf8',
    input,
    env: { ...process.env, ARCHIVE_PASSPHRASE: PASS, PART: '20k', ...env },
  });
  return { code: r.status, text: r.stdout + r.stderr };
};

/** A folder that looks like WordPress to take.sh, and the few answers of WP-CLI it asks for. */
function site() {
  const root = mkdtempSync(join(tmpdir(), 'old-site-')), www = join(root, 'public_html');
  mkdirSync(join(www, 'wp-content/uploads/2026/12'), { recursive: true });
  mkdirSync(join(www, 'wp-content/themes/child'), { recursive: true });
  writeFileSync(join(www, 'wp-config.php'), '<?php');
  writeFileSync(join(www, 'wp-content/themes/child/functions.php'), '<?php');
  for (let i = 0; i < 9; i++) {
    writeFileSync(
      join(www, 'wp-content/uploads/2026/12', i ? `صورة ${i}.webp` : 'plain.webp'),
      Buffer.from(Array.from({ length: 9000 }, (_, k) => (k * 7919 * (i + 3)) % 251)),
    );
  }
  const wp = join(root, 'wp');
  writeFileSync(
    wp,
    '#!/bin/bash\ncase "$*" in\n*"db prefix"*) echo wp_ ;;\n*"plugin list"*) printf "name,title,status,version,update_version\\none,One,active,1.0,\\n" ;;\n*"core version"*) echo 7.1.5 ;;\n*"theme list"*) printf "name,status,version\\nchild,active,1.0\\n" ;;\n*"option get stylesheet"*) echo child ;;\n*"option get"*) echo "{}" ;;\n*"show tables like"*) echo yes ;;\n*"db export"*) echo "-- the dump" > "$5" ;;\n*information_schema*) echo "select count(*);" ;;\n*"db query --skip-column-names") cat > /dev/null; n=$(cat "$0.n" 2> /dev/null || echo 10); echo 13 > "$0.n"; printf "wp_a\\t5\\nwp_b\\t$n\\n" ;;\n*"db query"*) printf "id\\tname\\n1\\tx\\n" ;;\nesac\n',
    { mode: 0o755 },
  );
  return { root, www, out: join(root, 'private'), env: { WP_CLI: wp } };
}

test('the pictures: taken in parts, opened back, a sample compared', { skip }, () => {
  const s = site();
  try {
    const took = sh('take.sh', ['uploads', s.out], s.www, s.env);
    assert.equal(took.code, 0, took.text);
    assert.match(took.text, /take: 9 files/);
    assert.ok(readdirSync(s.out).filter((f) => /\.tar\.gpg\.\d{3}$/.test(f)).length >= 3, 'in parts');
    assert.ok(!existsSync(join(s.out, 'uploads.sha256')), 'no open list left behind');
    const good = sh('verify.sh', [s.out, '5'], s.root);
    assert.equal(good.code, 0, good.text);
    assert.match(good.text, /pictures 5 of 9 taken out, all the same/);
    // one byte changed on the way
    const bad = join(s.root, 'bad');
    cpSync(s.out, bad, { recursive: true });
    const part = join(bad, readdirSync(bad).find((f) => f.endsWith('.001'))), b = readFileSync(part);
    b[100] ^= 1;
    writeFileSync(part, b);
    const no = sh('verify.sh', [bad], s.root);
    assert.equal(no.code, 1);
    assert.match(no.text, /FAILED/);
    assert.doesNotMatch(no.text, /all the same/);
    assert.notEqual(sh('verify.sh', [s.out], s.root, { ARCHIVE_PASSPHRASE: 'another one, wrong one' }).code, 0);
  } finally {
    rmSync(s.root, { recursive: true, force: true });
  }
});

test('the passphrase is typed twice: the next command of a paste, or a slip, never locks the archive', { skip }, () => {
  const s = site(), typed = { ...s.env, ARCHIVE_PASSPHRASE: '' };
  try {
    const pasted = sh('take.sh', ['archive', s.out], s.www, typed, `bash ~/take.sh uploads ~/old-site\n${PASS}\n`);
    assert.equal(pasted.code, 2, pasted.text);
    assert.match(pasted.text, /the two are not the same, so nothing was taken/);
    assert.deepEqual(readdirSync(s.out), []);
    const took = sh('take.sh', ['archive', s.out], s.www, typed, `${PASS}\n${PASS}\n`);
    assert.equal(took.code, 0, took.text);
    assert.doesNotMatch(took.text, new RegExp(PASS));
    const file = readdirSync(s.out).find((f) => f.endsWith('.tar.gz.gpg')); // and it opens with what was typed
    assert.equal(
      spawnSync('gpg', [
        '--batch',
        '--quiet',
        '--pinentry-mode',
        'loopback',
        '--passphrase-fd',
        '0',
        '--decrypt',
        join(s.out, file),
      ], { input: PASS }).status,
      0,
    );
  } finally {
    rmSync(s.root, { recursive: true, force: true });
  }
});

test('the database: a table is exact, or between its two counts when the open shop changed it during the copy', {
  skip,
}, () => {
  const s = site();
  try {
    const db = join(s.root, 'db');
    writeFileSync(
      db,
      '#!/bin/bash\ncase "$*" in\n*" database "*) ;;\n*--skip-column-names) cat > /dev/null; printf "wp_a\\t$A\\nwp_b\\t$B\\n" ;;\n*) cat > /dev/null ;;\nesac\n',
      { mode: 0o755 },
    );
    const took = sh('take.sh', ['archive', s.out], s.www, s.env);
    assert.equal(took.code, 0, took.text);
    assert.match(took.text, /take: 2 tables · 18 rows/);
    assert.deepEqual(readdirSync(s.out).filter((f) => !f.startsWith('old-site-')).sort(), [
      'SHA256SUMS',
      'lists',
      'take.log',
    ], 'the open copy of the database is gone');
    const back = (A, B) => sh('verify.sh', [s.out], s.root, { DB: db, A, B }); // on the site: a 5 then 5 · b 10 then 13
    const good = back('5', '12');
    assert.equal(good.code, 0, good.text);
    assert.match(good.text, /restored 2 tables · 17 rows — 1 exactly as on the site, 1 changed by the open shop/);
    for (
      const [A, B, why] of [['4', '12', /wp_a: restored 4, on the site 5 then 5/], [
        '5',
        '99',
        /wp_b: restored 99, on the site 10 then 13/,
      ]]
    ) {
      const no = back(A, B);
      assert.equal(no.code, 1);
      assert.match(no.text, why);
      assert.match(no.text, /FAILED/);
    }
  } finally {
    rmSync(s.root, { recursive: true, force: true });
  }
});

test('the lists S0 waits for hold no code, key or secret; and what take.sh refuses', () => {
  const s = site();
  try {
    const feed = join(s.www, 'wp-content/uploads/woo-feed/google/xml');
    mkdirSync(feed, { recursive: true });
    writeFileSync(join(feed, 'main.xml'), '<rss/>');
    writeFileSync(join(feed, 'index.html'), '');
    const r = sh('take.sh', ['lists', s.out], s.www, s.env);
    assert.equal(r.code, 0, r.text);
    assert.match(
      readFileSync(join(s.out, 'lists/feeds.tsv'), 'utf8'),
      /^woo-feed\/google\/xml\/main\.xml\t6\t\d{4}-\d\d-\d\d\n$/,
    );
    assert.deepEqual(readdirSync(join(s.out, 'lists')).sort(), [
      'api-keys.tsv',
      'child-theme.sha256',
      'dokan_selling.json',
      'dokan_withdraw.json',
      'feeds.tsv',
      'plugins.csv',
      'redirects.tsv',
      'snippets.tsv',
      'themes.csv',
      'webhooks.tsv',
    ]);
    const lists = readFileSync(join(dir, 'take.sh'), 'utf8').match(/^lists\(\) \{[\s\S]*?^\}/m)[0];
    for (
      const w of [
        'consumer_key',
        'consumer_secret',
        'truncated_key',
        'delivery_url',
        ' secret',
        'user_email',
        'user_pass',
        'p.post_content code',
      ]
    ) assert.ok(!lists.includes(w), `lists: ${w}`);
    const inside = sh('take.sh', ['archive', join(s.www, 'wp-content/backup')], s.www, s.env);
    assert.equal(inside.code, 2);
    assert.match(inside.text, /anyone could download it/);
    assert.equal(sh('take.sh', ['uploads', s.out], s.www, { ...s.env, ARCHIVE_PASSPHRASE: 'short' }).code, 2);
    assert.equal(sh('take.sh', ['lists', s.out], s.root, s.env).code, 2, 'not in the WordPress folder');
    // a server without gpg: said at once, before anything is read or written
    const bin = join(s.root, 'bin'), second = join(s.root, 'second');
    mkdirSync(bin);
    for (const c of ['bash', 'mkdir', 'date']) {
      symlinkSync(spawnSync('which', [c], { encoding: 'utf8' }).stdout.trim(), join(bin, c));
    }
    const none = sh('take.sh', ['archive', second], s.www, { ...s.env, PATH: bin });
    assert.equal(none.code, 2, none.text);
    assert.match(none.text, /gpg is not on this server/);
    assert.deepEqual(readdirSync(second), []);
  } finally {
    rmSync(s.root, { recursive: true, force: true });
  }
});
