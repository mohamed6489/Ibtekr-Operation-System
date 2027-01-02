// store-ads: المفاتيح قايمة مقفولة، والتليفون بأربع كتابات = نفس الـhash، ومفيش اسم ولا عنوان ولا IP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashValue, KEYS, normEmail, normPhone, userData } from '../../storefront/lib/store-ads.js';

test('28.4b · the keys are a written list, and four writings of one phone hash the same', async () => {
  assert.deepEqual([...KEYS].sort(), ['email', 'event_source_url', 'fbc', 'fbp', 'phone', 'ttclid', 'ua']); // ok — the written list
  const four = ['+20 101 234 5678', '01012345678', '00201012345678', '201012345678'];
  const hashes = await Promise.all(four.map((p) => hashValue('phone', p)));
  assert.equal(new Set(hashes).size, 1); // ok — four writings, one hash
  assert.match(hashes[0], /^[0-9a-f]{64}$/); // ok — sha256 hex
  assert.equal(await hashValue('email', ' Salma@Example.COM '), await hashValue('email', 'salma@example.com')); // ok — normalised
  assert.equal(normPhone('abc'), ''); // ok — nothing valid, nothing hashed
  assert.equal(normEmail('nope'), '');
});

test('28.4c · the message carries nothing but the list — no name, no street, no ip', async () => {
  const out = await userData({
    order: { to: { name: 'سلمى محمود', phone: '01012345678', street: '12 شارع النيل', email: 'salma@example.com' } },
    from: { fbp: 'fb.1.1', ua: 'Mozilla/5.0', url: 'https://ibtekr.club/ar/', ip: '1.2.3.4', name: 'سلمى' },
  });
  for (const k of Object.keys(out)) assert.ok(KEYS.includes(k), 'a key left the list: ' + k); // ok — closed list
  assert.ok(!JSON.stringify(out).includes('سلمى')); // ok — no name
  assert.ok(!JSON.stringify(out).includes('شارع')); // ok — no street
  assert.ok(!('ip' in out)); // ok — no ip
});
