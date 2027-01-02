// SF-037 · the cart line's design token: `<design>.<signature>`, and the signature covers the product and the variation the
// design is being bought with. A cheap design cannot ride a dear product, and a token is refused rather than ignored.
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cartOk, cartSign, cartToken } from '../_shared/design.js';

const SECRET = 'the-shop-store-design';
const DESIGN = '00000000-0000-4000-8000-0000000000d1';
const PRODUCT = 146906;
const VARIATION = 501;

Deno.test('SF-037: the token this shop signs is the token this shop accepts', async () => {
  const token = cartToken(DESIGN, await cartSign(SECRET, DESIGN, PRODUCT, VARIATION));
  assert(await cartOk(SECRET, token, PRODUCT, VARIATION), 'a good token is accepted');
});

Deno.test('SF-037: the same design on another product, or another variation, is refused', async () => {
  const token = cartToken(DESIGN, await cartSign(SECRET, DESIGN, PRODUCT, VARIATION));
  assert(!(await cartOk(SECRET, token, 146907, VARIATION)), 'another product');
  assert(!(await cartOk(SECRET, token, PRODUCT, 502)), 'another variation');
  assert(!(await cartOk(SECRET, token, PRODUCT, null)), 'the same product with no variation');
  // a design bought with no variation is not the design bought with one
  const plain = cartToken(DESIGN, await cartSign(SECRET, DESIGN, PRODUCT, null));
  assert(await cartOk(SECRET, plain, PRODUCT, null), 'no variation verifies as no variation');
  assert(!(await cartOk(SECRET, plain, PRODUCT, VARIATION)), 'and not as a variation');
});

Deno.test('SF-037: a forged or malformed token is refused', async () => {
  const good = cartToken(DESIGN, await cartSign(SECRET, DESIGN, PRODUCT, VARIATION));
  const forged = good.slice(0, -1) + (good.endsWith('a') ? 'b' : 'a');
  assert(!(await cartOk(SECRET, forged, PRODUCT, VARIATION)), 'a changed signature');
  assert(
    !(await cartOk(SECRET, cartToken(DESIGN, 'x'.repeat(64)), PRODUCT, VARIATION)),
    'a signature of the right shape',
  );
  assert(!(await cartOk(SECRET, DESIGN, PRODUCT, VARIATION)), 'a design with no signature');
  assert(!(await cartOk(SECRET, 'not-a-uuid.' + 'a'.repeat(64), PRODUCT, VARIATION)), 'a design that is not an id');
  assert(!(await cartOk(SECRET, null, PRODUCT, VARIATION)), 'no token at all');
});

Deno.test('SF-037: a shop with no key signs nothing, and verifies nothing', async () => {
  const token = cartToken(DESIGN, await cartSign('', DESIGN, PRODUCT, VARIATION));
  assert(!(await cartOk('', token, PRODUCT, VARIATION)), 'an empty key verifies nothing');
  assertEquals(await cartOk(undefined, token, PRODUCT, VARIATION), false);
});
