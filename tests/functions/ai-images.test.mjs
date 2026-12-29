import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import {
  IMG_MODELS, DEFAULT_MODEL, MODEL_IDS, creditsFor, modelCredits, usdOf, sizeOf, parseGenerate, parseEdit, parseCreate, slotPrompt, shapePrompt,
  editPrompt, studioPathOk, studioGenPath, studioEditPath, toolPath, extOf, imageSettings, line, MAX_IMAGE_B64, SLOTS, renameInState, FRAME_NOTE,
  FLOW_SHOTS, flowShotPrompt, dimsOf, noteText, MAX_BUNDLE_REFS,
} from '../../supabase/functions/_shared/ai-images.js';

test('decision 14 — renameInState: a renamed result (png → webp) is followed everywhere the batch state points at it (slots, main, refs, color images); nothing pointing = the same state, not changed', () => {
  const SB0 = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
  const from = SB0 + '/gen-0-imp-x-1.png', to = SB0 + '/gen-0-imp-x-1.webp';
  const state = { items: [{ key: 'a', slots: [SB0 + '/row1-main.jpg', from, null], main: from, refs: [from, SB0 + '/r.jpg'], colorImages: { BE: from, BK: SB0 + '/c.jpg' } }, { key: 'b', slots: [] }, 'junk'], imgCount: 4 };
  const r = renameInState(state, from, to);
  assert.equal(r.changed, true);
  assert.deepEqual(r.state.items[0], { key: 'a', slots: [SB0 + '/row1-main.jpg', to, null], main: to, refs: [to, SB0 + '/r.jpg'], colorImages: { BE: to, BK: SB0 + '/c.jpg' } });
  assert.deepEqual(r.state.items[1], { key: 'b', slots: [] }); assert.equal(r.state.items[2], 'junk'); assert.equal(r.state.imgCount, 4);
  assert.equal(state.items[0].main, from, 'the given state is not mutated');
  const same = renameInState(state, SB0 + '/none.png', to);
  assert.equal(same.changed, false); assert.equal(same.state, state);
  assert.equal(renameInState(null, from, to).changed, false);
  assert.equal(renameInState(state, from, from).changed, false);
});
// Product images with the AI (phase 5.4, docs/superpowers/plans/2026-10-31-phase-5-4-images.md): the request checks, the prompts,
// the sizes, the credits and the settings — the pure part the ai-images function and the browser mock share.

const SB = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
const IMG = { media_type: 'image/webp', data: 'A'.repeat(400) };

test('models: a listed default, credits per image × count, a USD estimate for the shared view', () => {
  assert.equal(DEFAULT_MODEL, 'seedream-5-pro');
  assert.ok(IMG_MODELS.every((m) => MODEL_IDS.includes(m.id) && m.credits > 0 && m.name && m.note));
  assert.equal(modelCredits('seedream-5-pro'), 75); assert.equal(modelCredits('seedream-5-lite'), 50);
  assert.equal(modelCredits('unknown'), 75); // an unknown id is priced as the default
  assert.equal(creditsFor('seedream-5-lite', 3), 150); assert.equal(creditsFor('seedream-5-pro', 0), 75);
  assert.equal(usdOf(75), 0.15); assert.equal(usdOf('x'), 0);
});

test('sizeOf: a listed id, or custom 256–4096 a side at most 4:1; else null', () => {
  assert.deepEqual(sizeOf('700x800'), { w: 700, h: 800, id: '700x800' });
  assert.deepEqual(sizeOf('1080x1920t'), { w: 1080, h: 1920, id: '1080x1920t' });
  assert.deepEqual(sizeOf('custom', '1500', 1000), { w: 1500, h: 1000, id: 'custom' });
  assert.equal(sizeOf('custom', 100, 1000), null); assert.equal(sizeOf('custom', 4096, 1000), null); assert.equal(sizeOf('custom', '12.5', 300), null);
  assert.equal(sizeOf('999x999'), null); assert.equal(sizeOf(null), null);
});

test('parseGenerate: a batch, an item, a slot (a number or a color), the default model and product size; refusals by field', () => {
  assert.deepEqual(parseGenerate({ batch_id: SB.toUpperCase(), index: 2, slot: 1 }).req, { batchId: SB, index: 2, slot: 1, model: 'seedream-5-pro', size: { w: 700, h: 800, id: '700x800' }, note: '' });
  assert.deepEqual(parseGenerate({ batch_id: SB, index: 0, slot: 'color:BK', model: 'seedream-5-lite', size: '1080x1080' }).req.slot, { color: 'BK' });
  assert.equal(parseGenerate({ batch_id: 'x', index: 0, slot: 0 }).field, 'batch_id');
  assert.equal(parseGenerate({ batch_id: SB, index: -1, slot: 0 }).field, 'index');
  assert.equal(parseGenerate({ batch_id: SB, index: 0, slot: 6 }).field, 'slot');
  assert.equal(parseGenerate({ batch_id: SB, index: 0, slot: 'color:bk' }).field, 'slot');
  assert.equal(parseGenerate({ batch_id: SB, index: 0, slot: 0, model: 'dall-e' }).field, 'model');
  assert.equal(parseGenerate({ batch_id: SB, index: 0, slot: 0, size: 'custom', width: 10, height: 10 }).field, 'size');
  assert.equal(parseGenerate(null).field, 'body');
});

test('parseEdit: an op on a studio path (with its batch) or a site product; instruction needs words; remove_bg / upscale options checked', () => {
  const r = parseEdit({ batch_id: SB, path: SB + '/gen-0-0-x.webp', op: 'instruction', prompt: ' lighter <b>background</b> ' }).req;
  assert.deepEqual(r, { batchId: SB, path: SB + '/gen-0-0-x.webp', productId: null, op: 'instruction', prompt: 'lighter background', model: 'seedream-5-pro', options: {}, pins: [] });
  assert.deepEqual(parseEdit({ product_id: '4001', op: 'remove_bg', options: { bg: '#1A5C40' } }).req.options, { bg: '#1a5c40' });
  assert.deepEqual(parseEdit({ product_id: 4001, op: 'remove_bg' }).req.options, { bg: 'transparent' });
  assert.deepEqual(parseEdit({ product_id: 4001, op: 'upscale' }).req.options, { scale: 2 });
  assert.equal(parseEdit({ product_id: 4001, op: 'upscale', options: { scale: 3 } }).field, 'options.scale');
  assert.equal(parseEdit({ product_id: 4001, op: 'remove_bg', options: { bg: 'red' } }).field, 'options.bg');
  assert.equal(parseEdit({ batch_id: SB, path: SB + '/a.webp', op: 'instruction' }).field, 'prompt');
  assert.equal(parseEdit({ op: 'instruction', prompt: 'x' }).field, 'path'); // nothing to edit
  assert.equal(parseEdit({ path: 'loose/a.webp', op: 'upscale' }).field, 'batch_id'); // a studio path needs its batch
  assert.equal(parseEdit({ product_id: 4001, op: 'blur' }).field, 'op');
  assert.equal(parseEdit({ product_id: 0, op: 'upscale' }).field, 'product_id');
});

test('parseCreate: text needs a prompt, image needs a photo or a product, custom needs a prompt; count 1–4; the image checked like the content tool', () => {
  const r = parseCreate({ source: 'image', shape: 'home', image: IMG, count: 2, size: '1080x1350' }).req;
  assert.deepEqual(r, { source: 'image', prompt: '', shape: 'home', size: { w: 1080, h: 1350, id: '1080x1350' }, count: 2, model: 'seedream-5-pro', image: IMG, productId: null, sizes: null, bundleIds: null, bundleName: null });
  // B2b (29 Dec): a bundle's picture — one to four different pieces, the ids in their order, and nothing else with them
  assert.deepEqual(parseCreate({ source: 'image', shape: 'bundle', product_ids: [3, 1, 2], bundle_name: 'x' }).req.bundleIds, [3, 1, 2]);
  assert.equal(parseCreate({ source: 'image', shape: 'bundle', product_ids: [3, 1, 2], bundle_name: 'x' }).req.bundleName, 'x');
  assert.equal(parseCreate({ source: 'image', shape: 'bundle', product_ids: [1, 1] }).field, 'product_ids');
  assert.equal(parseCreate({ source: 'image', shape: 'bundle', product_ids: [1, 2, 3, 4, 5] }).field, 'product_ids');
  assert.equal(parseCreate({ source: 'text', shape: 'bundle', product_ids: [1] }).field, 'source');
  assert.equal(parseCreate({ source: 'image', shape: 'bundle', product_ids: [1], product_id: 1 }).field, 'image');
  // the page marks as many pieces as the server takes
  assert.equal(Number(/const BNDL_AI_MAX = (\d+);/.exec(readFileSync(new URL('../../app/js/pages/products-flow.js', import.meta.url), 'utf8'))[1]), MAX_BUNDLE_REFS);
  assert.equal(parseCreate({ source: 'image', shape: 'studio', product_id: 7 }).req.productId, 7);
  assert.equal(parseCreate({ source: 'text', shape: 'studio' }).field, 'prompt');
  assert.equal(parseCreate({ source: 'image', shape: 'custom', image: IMG }).field, 'prompt');
  assert.equal(parseCreate({ source: 'image', shape: 'studio' }).field, 'image');
  assert.equal(parseCreate({ source: 'image', shape: 'studio', image: { ...IMG, media_type: 'image/gif' } }).field, 'image');
  assert.equal(parseCreate({ source: 'image', shape: 'studio', image: { ...IMG, data: 'A'.repeat(MAX_IMAGE_B64 + 4) } }).field, 'image');
  assert.equal(parseCreate({ source: 'text', shape: 'studio', prompt: 'a mug', count: 5 }).field, 'count');
  assert.equal(parseCreate({ source: 'text', shape: 'studio', prompt: 'a mug', count: 0 }).field, 'count');
  assert.equal(parseCreate({ source: 'text', shape: 'poster', prompt: 'a mug' }).field, 'shape');
  // decision 15: the size drawing — from a photo, with one numeric size at least; letters alone are no size
  assert.deepEqual(parseCreate({ source: 'image', shape: 'size', product_id: 7, sizes: ['40×180×30', 'M', ' 30×120 '] }).req.sizes, ['40×180×30', 'M', '30×120']);
  assert.equal(parseCreate({ source: 'image', shape: 'size', product_id: 7, sizes: ['M', 'L'] }).field, 'sizes');
  assert.equal(parseCreate({ source: 'image', shape: 'size', product_id: 7 }).field, 'sizes');
  assert.equal(parseCreate({ source: 'text', shape: 'size', prompt: 'x', sizes: ['40×50'] }).field, 'source');
  assert.equal(parseCreate({ source: 'image', shape: 'home', product_id: 7 }).req.sizes, null);
  assert.equal(parseCreate({ source: 'web', shape: 'studio', prompt: 'a mug' }).field, 'source');
  assert.equal(parseCreate({ source: 'text', shape: 'studio', prompt: 'a mug', size: 'custom', width: 2000, height: 100 }).field, 'size');
});

// Safwat 22 Dec (2026-12-22-category-ai.md decision 4): a category's square image from «قسم جديد» — the description required, a reference photo
// optional, square sizes only (1080×1080 by default); its words: the shop menu's square, one subject, even margins, no letters, then the description
test('category-ai decision 4: parseCreate / shapePrompt for a category\'s image — square only, the description required, the reference photo as its product', () => {
  const r = parseCreate({ source: 'text', shape: 'category', prompt: 'أباجورات خوص على ترابيزة خشب' }).req;
  assert.deepEqual([r.shape, r.size, r.prompt], ['category', { w: 1080, h: 1080, id: '1080x1080' }, 'أباجورات خوص على ترابيزة خشب']);
  assert.equal(parseCreate({ source: 'text', shape: 'category' }).field, 'prompt');
  assert.equal(parseCreate({ source: 'image', shape: 'category', image: IMG }).field, 'prompt', 'a photo alone is no description');
  assert.equal(parseCreate({ source: 'text', shape: 'category', prompt: 'x', size: '1080x1350' }).field, 'size', 'square only');
  assert.equal(parseCreate({ source: 'text', shape: 'category', prompt: 'x', size: 'custom', width: 900, height: 900 }).req.size.id, 'custom');
  assert.deepEqual(parseCreate({ source: 'image', shape: 'category', prompt: 'x', image: IMG }).req.image, IMG);
  const plain = shapePrompt('category', '', 'wicker lamps on a wooden table');
  assert.ok(plain.startsWith('Professional e-commerce product photography') && plain.includes('square category image') && plain.includes('no words or letters') && plain.endsWith('The image: wicker lamps on a wooden table'), plain);
  assert.ok(!plain.includes('7:8') && !plain.includes('reference photo'), 'no 7:8 crop and no reference without a photo');
  assert.ok(shapePrompt('category', '', 'x', { ref: true }).includes('Use the product in the reference photo as the subject'));
});

test('slotPrompt: the product in words + the slot scene, every slot different, inputs cleaned, never a price or a SKU', () => {
  const it = { nameEn: 'Kilim <b>Pouf</b>', material: 'Cotton', style: 'Boho', sizes: ['50×50', '40×40'], vendorPrice: 2000, sku: 'IBTARBE0999' };
  const ps = SLOTS.map((_, k) => slotPrompt(it, k, { brand: 'Art Craft' }));
  assert.ok(ps[0].includes('Kilim Pouf, made of Cotton, Boho style by the handmade brand Art Craft'));
  assert.ok(ps[0].includes('clean warm cream studio background') && ps[1].includes('Egyptian home') && ps[2].includes('detail') && ps[3].includes('(50×50, 40×40)'));
  assert.equal(new Set(ps.slice(0, 4)).size, 4); assert.equal(ps[4], ps[5]); // the extras are more angles
  assert.ok(ps.every((p) => !/2000|IBTAR|<|>/.test(p) && p.includes('no watermark')));
  assert.ok(slotPrompt(it, { color: 'BK' }, { colorName: 'Black' }).includes('in Black'));
  assert.ok(slotPrompt({}, 0).includes('the handmade product'));
});

test('shapePrompt / editPrompt: the tool shapes around the subject, custom = the user words alone; the edit ops', () => {
  assert.ok(shapePrompt('home', 'Macrame Bag', 'on a beige sofa').endsWith('on a beige sofa'));
  assert.ok(shapePrompt('home', 'Macrame Bag', 'on a beige sofa').includes(FRAME_NOTE) && shapePrompt('custom', 'x', 'my words').includes(FRAME_NOTE) && slotPrompt({}, 0).endsWith(FRAME_NOTE), 'decision 14: the framing for the 7:8 crop in every prompt');
  assert.ok(shapePrompt('custom', 'Macrame Bag', 'a <script>bag</script> on the beach').includes('a bag on the beach'));
  assert.ok(shapePrompt('hand', '').includes('the handmade product'));
  // decision 15: the size shape = the studio flow's fourth-shot words (the numbers in), the member's notes after; no numeric size → null
  const sz = shapePrompt('size', 'Boho Cushion', 'show the strap', { sizes: ['40×180×30', '30×120'] });
  assert.ok(sz.startsWith('A clean technical line-drawing') && sz.includes('"180 CM"') && sz.includes('"40 CM"') && sz.includes('depth labelled "30 CM"') && sz.includes('30 × 120 cm') && sz.endsWith('show the strap'), sz);
  assert.equal(shapePrompt('size', 'x', '', { sizes: ['M'] }), null);
  assert.ok(editPrompt('instruction', 'lighter background').startsWith('Edit the reference photo'));
  assert.equal(editPrompt('remove_bg', '', { bg: 'transparent' }), 'Cut the product out on a transparent background.');
  assert.ok(editPrompt('remove_bg', '', { bg: '#ffffff' }).includes('#ffffff'));
  assert.ok(editPrompt('upscale', '', { scale: 4 }).includes('4×'));
  assert.ok(editPrompt('relight', 'golden hour').includes('golden hour'));
});

test('paths: a studio image belongs to its batch; generated / edited / tool paths and extensions', () => {
  assert.equal(studioPathOk(SB, SB + '/row1-main.webp'), true);
  assert.equal(studioPathOk(SB, 'other/row1-main.webp'), false);
  assert.equal(studioPathOk(SB, SB + '/../x.webp'), false);
  assert.equal(studioGenPath(SB, 2, 1, 'abc', 'png'), SB + '/gen-2-1-abc.png');
  assert.equal(studioGenPath(SB, 0, { color: 'BK' }, 'abc', 'webp'), SB + '/gen-0-cBK-abc.webp');
  assert.equal(studioEditPath(SB, 0, 'abc', 'webp'), SB + '/edit-0-abc.webp');
  assert.equal(toolPath('u1', 'abc', 2, 'png'), 'u1/abc-2.png');
  assert.deepEqual(['image/png', 'image/jpeg', 'image/webp', 'x'].map(extOf), ['png', 'jpg', 'webp', 'webp']);
  assert.equal(line('  a <i>b</i>  c ', 100), 'a b c');
});

test('imageSettings: the settings row «ai» over the secrets over the defaults; a model off the list is ignored', () => {
  assert.deepEqual(imageSettings(null, {}), { model: 'seedream-5-pro', monthlyCredits: null });
  assert.deepEqual(imageSettings({ image_model: 'seedream-5-lite', image_monthly_credits: '5000' }, { MAGNIFIC_MODEL: 'gpt-image-2' }), { model: 'seedream-5-lite', monthlyCredits: 5000 });
  assert.deepEqual(imageSettings({ image_model: 'dall-e' }, { MAGNIFIC_MODEL: 'gpt-image-2', IMAGE_MONTHLY_CREDITS: '800.7' }), { model: 'gpt-image-2', monthlyCredits: 800 });
  assert.deepEqual(imageSettings({ image_monthly_credits: -5 }, {}), { model: 'seedream-5-pro', monthlyCredits: null });
});

// the studio's three flows (docs/superpowers/plans/2026-11-14-studio-flows.md, decision 8): the owner's five shots
test('the flows\' shots: 0 centered, 1 / 2 two different scenes, 3 a 2×2 details grid, 4 the size drawing from the template\'s labelled size', () => {
  const it = { flow: 2, nameEn: 'Ceramic Pendant Light C102', material: 'Ceramic', sizes: ['H 20 × W 20 × D 20 cm'] };
  assert.deepEqual(FLOW_SHOTS, ['product', 'scene', 'scene2', 'details', 'size']);
  assert.match(flowShotPrompt(it, 0), /centered, alone/);
  assert.match(flowShotPrompt(it, 1), /natural place/);
  assert.match(flowShotPrompt(it, 2), /second, different setting/);
  assert.match(flowShotPrompt(it, 3), /2×2 grid of four close-up detail shots/);
  for (const k of [0, 1, 2, 3]) assert.ok(flowShotPrompt(it, k).includes(FRAME_NOTE));
  assert.match(flowShotPrompt(it, 4), /"20 CM"/);
  assert.equal(flowShotPrompt({ ...it, sizes: ['Small'] }, 4), null, 'no numeric size = no drawing');
  assert.equal(dimsOf('H 25 × W 31 × D 31 cm'), '31×25×31');
  assert.equal(dimsOf('ارتفاع 23 × عرض 32 × قطر 32 سم'), '32×23×32');
  assert.equal(dimsOf('Ø 15 cm'), '15×15');
  assert.equal(dimsOf('50 × 70 cm'), '50 × 70 cm');
});
test('the flows: generate takes a color with an integer shot; the result path keeps both', () => {
  const SB0 = '0b6f2f5e-1d2c-4a8b-9e3f-1234567890ab';
  const r = parseGenerate({ batch_id: SB0, index: 0, slot: 3, color: 'OW' });
  assert.deepEqual(r.req.slot, { color: 'OW', shot: 3 });
  assert.equal(parseGenerate({ batch_id: SB0, index: 0, slot: 3, color: 'bad color' }).field, 'color');
  assert.equal(studioGenPath(SB0, 0, { color: 'OW', shot: 3 }, 's1', 'webp'), SB0 + '/gen-0-cOW-3-s1.webp');
  assert.equal(studioGenPath(SB0, 0, { color: 'OW' }, 's1', 'webp'), SB0 + '/gen-0-cOW-s1.webp');
});

// the owner 15 Nov: «إعادة توليد» with the team's instructions, and the edit by points on the image (pins) like the campaign review
test('studio images: a regenerate note; an edit by pins — points 0–100, words ≤ 200, ≤ 10, empty pins dropped; the prompt names each point', () => {
  const g = parseGenerate({ batch_id: SB, index: 0, slot: 0, note: '  خلفية <b>أفتح</b> ' }).req;
  assert.equal(g.note, 'خلفية أفتح'); assert.equal(parseGenerate({ batch_id: SB, index: 0, slot: 0, note: 5 }).field, 'note');
  assert.match(noteText(g.note), /Extra instructions from the team for this shot.*: خلفية أفتح\.$/); assert.equal(noteText(''), '');
  const p = SB + '/gen-0-0-x.webp';
  const e = parseEdit({ batch_id: SB, path: p, op: 'instruction', pins: [{ x: 20.4, y: 70, text: 'شيل الظل ده' }, { x: 50, y: 50, text: '  ' }] }).req;
  assert.deepEqual(e.pins, [{ x: 20, y: 70, text: 'شيل الظل ده' }]); assert.equal(e.prompt, '');
  assert.equal(parseEdit({ batch_id: SB, path: p, op: 'instruction', pins: [{ x: 120, y: 5, text: 'x' }] }).field, 'pins');
  assert.equal(parseEdit({ batch_id: SB, path: p, op: 'instruction', pins: Array.from({ length: 11 }, () => ({ x: 1, y: 1, text: 'x' })) }).field, 'pins');
  assert.equal(parseEdit({ batch_id: SB, path: p, op: 'instruction', pins: [{ x: 1, y: 1, text: ' ' }] }).field, 'prompt'); // nothing to change
  const t = editPrompt('instruction', 'أدفى', {}, e.pins);
  assert.match(t, /1\) at about 20% from the left and 70% from the top: شيل الظل ده/); assert.match(t, /General change: أدفى\./); assert.match(t, /keep everything else exactly as it is/);
  assert.equal(editPrompt('instruction', 'أدفى'), 'Edit the reference photo as instructed, keeping the product itself unchanged: أدفى'); // no pins: as before
});
