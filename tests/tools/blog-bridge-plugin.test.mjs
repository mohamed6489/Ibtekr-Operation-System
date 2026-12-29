import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// OA-002: the blog bridge as a plugin (tools/wordpress/plugin + pack.sh). The live site takes it from «رفع إضافة»; what it does there is
// tools/wordpress/test/run.sh's (a real, throwaway WordPress — not in CI).
const at = (p) => new URL('../../tools/wordpress/' + p, import.meta.url);
const text = (p) => readFileSync(at(p), 'utf8');
const loader = text('plugin/ibtekr-blog-bridge.php'); const bridge = text('ibtekr-blog-bridge.php');

test('the loader says the bridge\'s own version', () => {
  const ver = /define\('IB_BRIDGE_VER', '([^']+)'\)/.exec(bridge)[1];
  assert.equal(/^ \* Version: (.+)$/m.exec(loader)[1], ver);
  assert.equal(/^ \* Version: (.+)$/m.exec(bridge)[1], ver);
});

test('the loader never loads a second copy: the file may be in mu-plugins too, and two copies would take the site down', () => {
  assert.match(loader, /if \(!defined\('ABSPATH'\)\) \{\s*exit;/);
  assert.match(loader, /if \(!defined\('IB_BRIDGE_VER'\)\) \{\s*require __DIR__ \. '\/inc\/bridge\.php';\s*\}/);
  assert.equal(loader.match(/\b(require|include)(_once)?\b/g).length, 1);
});

const tools = ['zip', 'unzip'].every((x) => spawnSync(x, ['-v'], { stdio: 'ignore' }).status === 0);
test('the zip holds the loader and the bridge as it is, and the same files give the same zip', { skip: tools ? false : 'zip / unzip is not on this machine' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'));
  try {
    const pack = (n) => { const out = join(dir, n); execFileSync('bash', [at('pack.sh').pathname, out]); return out; };
    const a = pack('a.zip'); const b = pack('b.zip');
    assert.deepEqual(readFileSync(a), readFileSync(b));
    const files = execFileSync('unzip', ['-Z1', a], { encoding: 'utf8' }).trim().split('\n').filter((f) => !f.endsWith('/'));
    assert.deepEqual(files, ['ibtekr-blog-bridge/ibtekr-blog-bridge.php', 'ibtekr-blog-bridge/inc/bridge.php']);
    assert.equal(execFileSync('unzip', ['-p', a, files[0]], { encoding: 'utf8' }), loader);
    assert.equal(execFileSync('unzip', ['-p', a, files[1]], { encoding: 'utf8' }), bridge);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
