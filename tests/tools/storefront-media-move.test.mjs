// SF-026 §4 · moving the old site's uploads: only what the shape allows AND what its bytes say is a picture; the rest is
// counted by folder and reason with no names (26.8); a run that stopped goes on from where it stopped and moves nothing
// twice (26.5); and a second run of the same folder writes nothing at all.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { mayMove, moveAll } from '../../tools/storefront/media-move.mjs';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0, 0, 0, 0]),
  Buffer.from('WEBPVP8 '),
  Buffer.from([0, 0, 0, 0, 0, 0, 0, 0]),
]);
const HTML = Buffer.from('<!DOCTYPE html><html><body>customer file</body></html>');

/** The old folder as it really is: pictures, and everything else that was only hidden by .htaccess. */
function folderOf() {
  const dir = mkdtempSync(join(tmpdir(), 'uploads-'));
  const put = (where, name, bytes) => {
    mkdirSync(join(dir, where, dirname(name)), { recursive: true });
    writeFileSync(join(dir, where, name), bytes);
  };
  put('2026/12', 'bamboo-01.jpg', JPEG);
  put('2026/12', 'bamboo-02.png', PNG);
  put('2026/12', 'bamboo-03.webp', WEBP);
  put('2026/12', 'lies.jpg', HTML); // a name that says picture, bytes that do not
  put('2026/12', 'wc-logs/x.log', HTML);
  put('2026/12', 'woocommerce_uploads/a.zip', HTML);
  put('2026/12', 'backup.sql', HTML);
  put('2026/12', 'shell.php', HTML);
  put('2026/12', 'index.html', HTML);
  put('2026/12', 'notes.txt', HTML);
  put('2026/12', 'orders.csv', HTML);
  put('2026/12', 'ibtekr-vendor-contract-and-pricing.pdf', Buffer.from('%PDF-1.4'));
  return dir;
}

test('26.8 · twelve kinds of file, and only the three real pictures move', async () => {
  const dir = folderOf();
  const written = [];
  const out = await moveAll({
    dir,
    put: async (path, bytes, type) => {
      written.push({ path, type });
      return true;
    },
  });
  assert.equal(out.moved, 3);
  assert.deepEqual(written.map((x) => x.path).sort(), [
    '/wp-content/uploads/2026/12/bamboo-01.jpg',
    '/wp-content/uploads/2026/12/bamboo-02.png',
    '/wp-content/uploads/2026/12/bamboo-03.webp',
  ]);
  assert.deepEqual(written.map((x) => x.type).sort(), ['image/jpeg', 'image/png', 'image/webp']);
  assert.equal(out.kept, 9);
  // the report is counts by folder and reason, and it carries no name
  const said = JSON.stringify(out.report);
  for (
    const name of [
      'bamboo-01.jpg',
      'lies.jpg',
      'backup.sql',
      'wc-logs/x.log',
      'a.zip',
      'shell.php',
      'notes.txt',
      'orders.csv',
    ]
  ) {
    assert.equal(said.includes(name), false, name);
  }
  assert.ok(out.report.some((x) => x.why.includes('bytes-are-not-a-picture') && x.count >= 1));
  assert.ok(out.report.some((x) => x.why.includes('not-a-picture-name')));
});

test('26.5 · a run that stopped goes on from where it stopped, and moves nothing twice', async () => {
  const dir = folderOf();
  const state = join(mkdtempSync(join(tmpdir(), 'state-')), 'moved.json');
  const first = [];
  const once = await moveAll({
    dir,
    state,
    put: async (path) => {
      if (first.length >= 1) return false;
      first.push(path);
      return true;
    },
  });
  assert.equal(once.moved, 1);
  assert.equal(existsSync(state), true);
  const twice = await moveAll({
    dir,
    state,
    put: async (path) => {
      first.push(path);
      return true;
    },
  });
  assert.equal(twice.moved, 2); // the two that were left, and not the one already moved
  assert.equal(new Set(first).size, first.length); // nothing was written twice
  const thrice = await moveAll({
    dir,
    state,
    put: async (path) => {
      first.push(path);
      return true;
    },
  });
  assert.equal(thrice.moved, 0); // and a third run writes nothing at all
  assert.equal(JSON.parse(readFileSync(state, 'utf8')).moved.length, 3);
});

test('26.4 · the rule of a move: the name, the shape and the bytes have to agree', () => {
  assert.equal(mayMove(JPEG, '/wp-content/uploads/2026/12/a.jpg').ok, true);
  assert.equal(mayMove(HTML, '/wp-content/uploads/2026/12/a.jpg').why, 'bytes-are-not-a-picture');
  assert.equal(mayMove(HTML, '/wp-content/uploads/2026/12/x.log').why, 'not-a-picture-name');
  assert.equal(mayMove(JPEG, '/media/2026/12/a.jpg').why, 'not-our-shape');
  assert.equal(mayMove(PNG, '/wp-content/uploads/2026/12/a.jpg').why, 'name-and-bytes-disagree');
});
