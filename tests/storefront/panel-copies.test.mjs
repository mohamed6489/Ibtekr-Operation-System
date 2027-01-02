// SF-024 · 24.10: the panel's copies of the shop's rules are the same bytes as the site's. A copy nobody watches drifts
// the first time one side is edited, and then the panel quotes one number and the shop charges another.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('24.10 · the panel copies money-rules and shipping byte for byte', () => {
  for (
    const [site, panel, server] of [
      [
        'storefront/lib/money-rules.js',
        'app/js/pages/store-lib-money-rules.js',
        'supabase/functions/_shared/money-rules.js',
      ],
      ['storefront/lib/shipping.js', 'app/js/pages/store-lib-shipping.js', 'supabase/functions/_shared/shipping.js'],
    ]
  ) {
    const one = read(site);
    assert.equal(read(panel), one, `${panel} differs from ${site}`);
    assert.equal(read(server), one, `${server} differs from ${site}`);
  }
});
