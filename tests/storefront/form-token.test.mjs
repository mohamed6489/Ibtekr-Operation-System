// 30.3ب — الحالة اللي ضد السبام بتتولد على السيرفر ومتوقّعة: اللي بيتحقق مش المتصفح.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = (p) => {
  const g = {};
  new Function('globalThis', readFileSync(join(root, p), 'utf8'))(g);
  return g.IBFormToken;
};
const T = load('storefront/lib/form-token.js');
const SECRET = 'test-secret-not-the-real-one';
const now = 1_800_000_000;

test('30.3ب١ · التوقيع اللي الـ Worker سكّه بيعدي، والوقت اللي عدّى بيتقاس عليه', async () => {
  const token = await T.mint(SECRET, { path: '/ar/contact/', now });
  const ok = await T.verify(SECRET, { path: '/ar/contact/', token, now: now + 10 });
  assert.equal(ok.ok, true); // ok — a token the Worker minted passes
  assert.equal(ok.age, 10); // ok — the age is the server's own subtraction
});

test('30.3ب٢ · توقيع مش من عندنا = sig، ووقت متقدّم = fast، والمسار جزء من التوقيع', async () => {
  const forged = { t: now, nonce: 'abc123', sig: 'f'.repeat(64) };
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token: forged, now: now + 10 })).why, 'sig'); // ok — a token the page never issued
  const token = await T.mint(SECRET, { path: '/ar/contact/', now });
  const moved = { ...token, t: token.t + 600 }; // الوقت اتقدّم والتوقيع زي ما هو
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token: moved, now: now + 610 })).why, 'sig'); // ok — moving the clock forward breaks the signature
  const fresh = {
    ...token,
    t: now + 600,
    sig: await T.sigOf(SECRET, { path: '/ar/contact/', t: now + 600, nonce: token.nonce }),
  };
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token: fresh, now: now + 601 })).why, 'fast'); // ok — a re-signed future stamp is refused for being too fast
  assert.equal((await T.verify(SECRET, { path: '/ar/help/', token, now: now + 10 })).why, 'sig'); // ok — another page's token
  assert.equal((await T.verify('another-secret', { path: '/ar/contact/', token, now: now + 10 })).why, 'sig'); // ok — another key
});

test('30.3ب٣ · الفخ والسرعة: القرار بيتاخد من اللي السيرفر شافه، والعمر له سقف', async () => {
  const token = await T.mint(SECRET, { path: '/ar/contact/', now });
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token, now: now + 1 })).why, 'fast'); // ok — under three seconds
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token, now: now + 4000 })).why, 'old'); // ok — over an hour
  assert.equal((await T.verify(SECRET, { path: '/ar/contact/', token: {}, now: now + 10 })).why, 'missing'); // ok — nothing carried back
});

test('30.3ب٤ · النسختين واحد بالبايت (الـWorker والدالة بيتحققوا بنفس الكود)', () => {
  const one = readFileSync(join(root, 'storefront/lib/form-token.js'));
  assert.ok(one.equals(readFileSync(join(root, 'supabase/functions/_shared/form-token.js'))));
});
