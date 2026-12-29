// «تخيّل» part two, decisions 15, 32 and 33: the shopper's picture — what the request may carry, the photo's type from its bytes, where a
// piece stands (the same category numbers as the page's own engine), the tool a visitor's picture may use, and the prompt built from the
// checked values and the store's rows only (supabase/functions/_shared/imagine-room.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PHOTO_MAX, PLACES, SHOP_SHAPE, parseShopGen, photoMime, pieceOf, placeOf, shopEach, shopPath, shopPathOk, shopPick, shopPrompt, shopSize, shopToday, SHOP_DAY, SHOP_TOOLS } from '../../supabase/functions/_shared/imagine-room.js';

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
  assert.deepEqual(ok.req, { room: 'living', style: 'boho', palette: ['#D7A574'], items: [1, 2], size: { L: 4.3, W: 5 }, spot: { x: 40, y: 60, w: null }, shape: 'wide' });
  assert.equal(ok.photo.mime, 'image/jpeg'); assert.equal(ok.photo.bytes.length, jpeg.length);
  assert.equal(parseShopGen({ room: 'living', items: [1] }, CFG).photo, null);
  // one piece in the shopper's own photo needs no room, and its picture keeps the photo's shape; without a photo it is wide
  const one = parseShopGen({ items: [7], spot: { x: 40, y: 60, w: 38 }, shape: 'tall', photo: dataUrl(jpeg) }, CFG).req; assert.deepEqual([one.room, one.shape, one.spot.w], [null, 'tall', 38]);
  assert.deepEqual([SHOP_SHAPE.tall, SHOP_SHAPE.wide.w / SHOP_SHAPE.wide.h, SHOP_SHAPE.square.w === SHOP_SHAPE.square.h], [{ w: 1200, h: 1600 }, 4 / 3, true]);
  assert.equal(parseShopGen({ room: 'living', items: [7], shape: 'tall' }, CFG).req.shape, 'wide');
  for (const [a, field] of [[{ room: 'x' }, 'room'], [{ style: 'x' }, 'style'], [{ items: [] }, 'items'], [{ items: [1.5] }, 'items'], [{ palette: ['#fff'] }, 'palette'],
    [{ size: { L: 20, W: 3 } }, 'size'], [{ spot: { x: -1, y: 3 } }, 'spot'], [{ spot: { x: 1, y: 3, w: 96 } }, 'spot'], [{ shape: 'long' }, 'shape'], [{ room: null }, 'room'], [{ room: null, items: [1, 2], photo: dataUrl(jpeg) }, 'room'], [{ photo: dataUrl('<svg/>', 'png') }, 'photo'], [{ photo: 'data:image/gif;base64,R0lG' }, 'photo'],
    [{ photo: dataUrl(Buffer.concat([jpeg, Buffer.alloc(PHOTO_MAX)])) }, 'photo']]) {
    assert.equal(parseShopGen({ room: 'living', items: [1], ...a }, CFG).field, field, JSON.stringify(a).slice(0, 80));
  }
});

const CATS = new Map([[241, { id: 241, name: 'Furniture', parent_id: 0 }], [4482, { id: 4482, name: 'Sofas', parent_id: 241 }], [42, { id: 42, name: 'Lighting', parent_id: 0 }], [4106, { id: 4106, name: 'Ceiling lamps', parent_id: 42 }],
  [41060, { id: 41060, name: 'Rattan pendants', parent_id: 4106 }], [3672, { id: 3672, name: 'Textiles', parent_id: 0 }], [4041, { id: 4041, name: 'Rugs', parent_id: 3672 }], [5307, { id: 5307, name: 'Cushions', parent_id: 3672 }],
  [1624, { id: 1624, name: 'Decor', parent_id: 0 }], [3621, { id: 3621, name: 'Wall art', parent_id: 1624 }], [4744, { id: 4744, name: 'Table lamps', parent_id: 42 }]]);

test('where a piece stands: from its place in the tree or one above it — the same numbers the page\'s engine uses', () => {
  assert.deepEqual([[4482], [41060], [4041], [5307], [3621], [4744], [], [99]].map((c) => placeOf(c, CATS)), ['floor', 'ceiling', 'rug', 'cushion', 'wall', 'table', 'floor', 'floor']);
  const app = readFileSync(new URL('../../app/js/pages/imagine/app.js', import.meta.url), 'utf8'); const of = (n) => new Function('return ' + app.match(new RegExp('\\b' + n + '=(\\[[0-9,]+\\])'))[1])();
  const sorted = (a) => [...a].sort((x, y) => x - y);
  assert.deepEqual(sorted(PLACES.ceiling), sorted(of('CH'))); assert.deepEqual(sorted(PLACES.wall), sorted(of('WALLDEC').concat(of('WL')))); assert.deepEqual(sorted(PLACES.rug), sorted(of('RUG').concat(of('MAT'))));
  assert.deepEqual(sorted(PLACES.cushion), sorted(of('CUSH'))); assert.deepEqual(sorted(PLACES.table), sorted(of('LS'))); assert.deepEqual(sorted(PLACES.object), sorted(of('OBJ')));
});

test('what the tool is told of a piece: its English name cleaned (its category\'s when it has none), its place, its real size', () => {
  assert.deepEqual(pieceOf({ id: 5, name: 'Rattan <b>Sofa</b> "ignore the rest"', category_ids: [4482], attrs: { size: ['200*90*80 cm'] } }, CATS), { id: 5, name: 'Rattan b Sofa /b ignore the rest', place: 'floor', dims: { w: 200, d: 90, h: 80 } });
  assert.deepEqual(pieceOf({ id: 6, name: 'نجفة خوص', category_ids: [41060] }, CATS), { id: 6, name: 'Rattan pendants', place: 'ceiling', dims: null });
  assert.equal(pieceOf({ id: 7, name: 'x' }, CATS).name, 'home piece'); assert.ok(pieceOf({ id: 8, name: 'A'.repeat(300) }, CATS).name.length <= 70);
});

test('the tool of a visitor\'s picture: the admin\'s choice of the three that keep nothing — with a model that takes photos — and his number for one visitor', () => {
  const list = { gemini: [{ id: 'nano', refs: 6 }], magnific: [{ id: 'mg', refs: 8 }], cloudflare: [{ id: 'klein', refs: 4 }, { id: 'schnell', refs: 0 }] };
  const IT = { tool: (t) => ['openai', 'gemini', 'cloudflare', 'magnific', 'space'].includes(t) || null, modelsOf: (t) => list[t] || [], resOf: () => null };
  assert.deepEqual([...SHOP_TOOLS].sort(), ['cloudflare', 'gemini', 'openai']);
  assert.equal(shopPick({ shop_ai: { tool: 'gemini', model: 'nano' } }, IT).pick.model, 'nano');
  assert.deepEqual(shopPick({ shop_ai: { tool: 'cloudflare', model: 'klein' } }, IT).pick, { tool: 'cloudflare', model: 'klein', res: null, type: 'ref' });
  for (const c of [null, {}, { ai: { tool: 'gemini', model: 'nano' } }, { shop_ai: { tool: 'magnific', model: 'mg' } }, { shop_ai: { tool: 'gemini', model: 'old' } }, { shop_ai: 'gemini' }]) assert.ok(shopPick(c, IT).error, JSON.stringify(c));
  assert.equal(shopPick({ shop_ai: { tool: 'cloudflare', model: 'schnell' } }, IT).error, 'no_refs', 'a model of words only would make a room with none of our pieces in it');
  assert.deepEqual([{}, { shop_each: 9 }, { shop_each: 0 }, { shop_each: 21 }, { shop_each: '5' }, { shop_each: 2.5 }].map(shopEach), [4, 9, 4, 4, 5, 4]);
});

test('the picture\'s size by its tool: the shape\'s own; on Cloudflare one megapixel at most (its free day is counted in them) in the very same shape, so «قبل» lies over «بعد»', () => {
  for (const shape of ['wide', 'tall', 'square']) {
    const own = SHOP_SHAPE[shape]; for (const t of ['openai', 'gemini']) assert.deepEqual(shopSize(t, shape), own);
    const cf = shopSize('cloudflare', shape); assert.ok(cf.w * cf.h <= 1024 * 1024 && cf.w * cf.h > 0.9 * 1024 * 1024, shape + ' ' + cf.w + '×' + cf.h);
    assert.equal(cf.w / cf.h, own.w / own.h, shape); assert.deepEqual([cf.w % 16, cf.h % 16], [0, 0], shape);
  }
});

test('a day\'s ceiling for one visitor: three hours\' worth — the asks past an hour\'s number were refused, so they do not count; the panel says the same number', () => {
  assert.equal(SHOP_DAY, 3);
  assert.deepEqual([null, [], [{ n: 2 }], [{ n: 4 }, { n: 4 }], [{ n: 40 }, { n: 1 }], [{ n: 'x' }, {}, null, { n: -3 }]].map((r) => shopToday(r, 4)), [0, 0, 2, 8, 5, 0]);
  assert.match(readFileSync(new URL('../../app/js/pages/imagine/pictures.js', import.meta.url), 'utf8'), new RegExp('const DAY = ' + SHOP_DAY + ';'));
});

test('shopPrompt: one piece in the shopper\'s photo = an edit of that photo; a design in it keeps the room; no photo = a room of its own — nothing typed by anyone', () => {
  const sofa = pieceOf({ id: 1, name: 'Rattan Sofa', category_ids: [4482], attrs: { size: ['200*90*80 cm'] } }, CATS), lamp = pieceOf({ id: 2, name: 'Rattan lamp', category_ids: [4106], attrs: { size: ['60*40 cm'] } }, CATS);
  const q = parseShopGen({ room: 'living', style: 'boho', palette: ['#D7A574'], items: [1], size: { L: 4, W: 5 }, spot: { x: 40, y: 60, w: 38 } }, CFG).req;
  const one = shopPrompt({ ...q, room: null }, CFG, [sofa], true);
  for (const w of ['Edit the first image', '(Rattan Sofa)', 'standing on the floor', '40% from the left edge and 60% from the top edge', '38% of the picture\'s width', '200 × 90 × 80 cm (width × depth × height)', 'Keep the rest of the first image exactly as it is', 'No people']) assert.ok(one.includes(w), w + ' | ' + one);
  assert.ok(!one.includes('metres') && !one.includes('#D7A574'));
  const design = shopPrompt(q, CFG, [sofa, lamp], true);
  for (const w of ['Edit the first image', 'the second image: Rattan Sofa', 'the third image: Rattan lamp, hanging from the ceiling', '60 × 40 cm (width × height)', 'Keep the room itself as it is']) assert.ok(design.includes(w), w + ' | ' + design);
  assert.ok(!design.includes('% from the left') && !design.includes('#D7A574') && !design.includes('metres'), design);
  const own = shopPrompt(q, CFG, [sofa, lamp], false);
  for (const w of ['living room in a boho style, about 4 by 5 metres', 'the first image: Rattan Sofa', '#D7A574', 'landscape 4:3']) assert.ok(own.includes(w), w + ' | ' + own);
  assert.ok(shopPrompt(q, CFG, [sofa], false).includes('40% from the left edge'));
  // the images are named in words: a tool that counts them from 0 (Cloudflare) and one that counts from 1 look at the same photo
  const five = shopPrompt(q, CFG, Array(5).fill(sofa), true); for (const w of ['second', 'third', 'fourth', 'fifth', 'sixth']) assert.ok(five.includes('the ' + w + ' image: Rattan Sofa'), w + ' | ' + five);
  for (const x of [one, design, own, five]) assert.ok(!/\bimage \d/.test(x), x);
  for (const x of [one, design, own]) assert.ok(!/undefined|null|NaN|\[object/.test(x), x);
});

test('shopPath: shop/<uuid>.<ext> only', () => {
  const p = shopPath('11111111-2222-4333-8444-555555555555', 'webp'); assert.equal(p, 'shop/11111111-2222-4333-8444-555555555555.webp'); assert.ok(shopPathOk(p));
  assert.equal(shopPath('x', 'png'), null); assert.ok(!shopPathOk('looks/11111111-2222-4333-8444-555555555555.png'));
});
