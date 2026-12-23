// «تخيّل» part two, decision 15 (phase 8): the shopper's room picture — what the request may carry, the photo's type from its bytes, and
// the prompt built from the checked values only (supabase/functions/_shared/imagine-room.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHOTO_MAX, parseShopGen, photoMime, shopPath, shopPathOk, shopPrompt } from '../../supabase/functions/_shared/imagine-room.js';

const CFG = { rooms: [{ v: 'living', ar: 'ليفينج', en: 'Living room' }], styles: [{ v: 'boho', ar: 'بوهو', en: 'Boho' }] };
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const dataUrl = (b, t = 'jpeg') => 'data:image/' + t + ';base64,' + Buffer.from(b).toString('base64');

test('photoMime: JPEG · PNG · WebP from the first bytes, anything else none', () => {
  assert.equal(photoMime(jpeg), 'image/jpeg');
  assert.equal(photoMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0])), 'image/png');
  assert.equal(photoMime(Buffer.from('RIFF0000WEBPVP8 ')), 'image/webp');
  assert.equal(photoMime(Buffer.from('<svg xmlns="x">')), null);
  assert.equal(photoMime(Buffer.from([1, 2])), null);
});

test('parseShopGen: the room and style of the lists, the palette, the pieces (1–5), the size and the spot; the photo by its bytes', () => {
  const ok = parseShopGen({ room: 'living', style: 'boho', palette: ['#D7A574', '#D7A574'], items: [1, 2, 2], size: { L: 4.25, W: 5 }, spot: { x: 40, y: 60 }, photo: dataUrl(jpeg) }, CFG);
  assert.deepEqual(ok.req, { room: 'living', style: 'boho', palette: ['#D7A574'], items: [1, 2], size: { L: 4.3, W: 5 }, spot: { x: 40, y: 60 } });
  assert.equal(ok.photo.mime, 'image/jpeg'); assert.equal(ok.photo.bytes.length, jpeg.length);
  assert.equal(parseShopGen({ room: 'living', items: [1] }, CFG).photo, null);
  for (const [a, field] of [[{ room: 'x' }, 'room'], [{ style: 'x' }, 'style'], [{ items: [] }, 'items'], [{ items: [1.5] }, 'items'], [{ palette: ['#fff'] }, 'palette'],
    [{ size: { L: 20, W: 3 } }, 'size'], [{ spot: { x: -1, y: 3 } }, 'spot'], [{ photo: dataUrl('<svg/>', 'png') }, 'photo'], [{ photo: 'data:image/gif;base64,R0lG' }, 'photo'],
    [{ photo: dataUrl(Buffer.concat([jpeg, Buffer.alloc(PHOTO_MAX)])) }, 'photo']]) {
    assert.equal(parseShopGen({ room: 'living', items: [1], ...a }, CFG).field, field, JSON.stringify(a).slice(0, 80));
  }
});

test('shopPrompt: no free text — the room, style, palette, the size without a photo, the spot for one piece', () => {
  const q = parseShopGen({ room: 'living', style: 'boho', palette: ['#D7A574'], items: [1], size: { L: 4, W: 5 }, spot: { x: 40, y: 60 } }, CFG).req;
  const p = shopPrompt(q, CFG, 1, false);
  assert.ok(p.includes('Living room in a Boho style') && p.includes('#D7A574') && p.includes('4 by 5 metres') && p.includes('40% from the left'), p);
  assert.ok(!p.includes('The editor asks'));
  const withPhoto = shopPrompt(q, CFG, 1, true);
  assert.ok(withPhoto.includes('room itself') && !withPhoto.includes('metres'));
});

test('shopPath: shop/<uuid>.<ext> only', () => {
  const p = shopPath('11111111-2222-4333-8444-555555555555', 'webp'); assert.equal(p, 'shop/11111111-2222-4333-8444-555555555555.webp'); assert.ok(shopPathOk(p));
  assert.equal(shopPath('x', 'png'), null); assert.ok(!shopPathOk('looks/11111111-2222-4333-8444-555555555555.png'));
});
