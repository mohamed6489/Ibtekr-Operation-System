import { test } from 'node:test'; import assert from 'node:assert/strict';
import { creationsOf, lastPageOf, lineageIds, uploadedId, familyOf, matchResults, importShape } from '../../supabase/functions/_shared/magnific-bridge.js';
import { parseLoose } from '../../supabase/functions/_shared/mcp-text.js';
// The bridge's pure part (phase 5.4 decision 11): the site's answers read as data and the results matched to the batch's photos.

const FAM = 'a31ee69d-b749-4c7b-bb54-6f82aadc75f8';
const search = parseLoose(`from: project-root
items[3]:
  - identifier: SRC1
    name: Boho Cushion
    family: ${FAM}
    tool: upload
    url: "https://pikaso.cdnpk.net/p/1.jpg?token=exp=1~hmac=a"
  - identifier: RES1
    name: Boho Cushion
    family: ${FAM}
    tool: imagen-nano-banana-2
    url: "https://pikaso.cdnpk.net/p/2.jpg?token=exp=1~hmac=b"
    metadata:
      prompt: a cushion on a sofa
  - identifier: BAD!
    name: no id
    url: "https://pikaso.cdnpk.net/p/3.jpg"
pagination:
  currentPage: 1
  lastPage: 3
`);

test('creationsOf: items with a well-formed identifier and an https link; the family, the tool and the prompt; lastPage', () => {
  const list = creationsOf(search);
  assert.deepEqual(list.map((x) => [x.id, x.tool, x.family === FAM, x.prompt]), [['SRC1', 'upload', true, ''], ['RES1', 'imagen-nano-banana-2', true, 'a cushion on a sofa']]);
  assert.equal(lastPageOf(search), 3);
  assert.equal(lastPageOf({ items: [] }), 1);
  assert.deepEqual(creationsOf({ data: { items: [{ identifier: 'X', url: 'http://plain' }, { identifier: 'Y', url: 'https://ok/a' }] } }).map((x) => [x.id, x.url]), [['X', null], ['Y', 'https://ok/a']], 'a plain link is dropped (the item stays, never matched)');
  assert.deepEqual(creationsOf('nope'), []);
});

test('lineageIds / uploadedId / familyOf read the shapes the server answers (data wrapper or flat)', () => {
  assert.deepEqual(lineageIds(parseLoose('data:\n  root: RES1\n  nodes[2]:\n    - identifier: RES1\n      tool: x\n    - identifier: SRC1\n      tool: upload\n  edges[0]:\n')), ['RES1', 'SRC1']);
  assert.deepEqual(lineageIds({ nodes: [{ identifier: 'A' }, { identifier: 'bad id' }] }), ['A']);
  assert.equal(uploadedId({ identifier: 'NEW1', url: 'https://x' }), 'NEW1');
  assert.equal(uploadedId({ data: { identifier: 'NEW2' } }), 'NEW2');
  assert.equal(uploadedId({ creation: { identifier: 'NEW3' } }), 'NEW3');
  assert.equal(uploadedId({ identifier: 'bad id' }), null);
  assert.equal(familyOf({ data: { family: FAM } }), FAM);
});

test('matchResults: by lineage first, then the family, then the name; uploads and sources never results; the import shape groups by product', () => {
  const sources = [{ ref: 'SRC1', index: 0, name: 'Boho Cushion.jpg', family: FAM }, { ref: 'SRC2', index: 1, name: 'Stripe Pillow.jpg', family: 'fam2' }];
  const results = [
    { id: 'SRC1', tool: 'upload', url: 'https://x/0', family: FAM, name: 'Boho Cushion', prompt: '' },
    { id: 'R1', tool: 'nano', url: 'https://x/1', family: 'other', name: '', prompt: '' }, // lineage → SRC2
    { id: 'R2', tool: 'nano', url: 'https://x/2', family: FAM, name: '', prompt: '' }, // family → SRC1
    { id: 'R3', tool: 'nano', url: 'https://x/3', family: '', name: 'Stripe Pillow on a bed', prompt: '' }, // name → SRC2
    { id: 'R4', tool: 'nano', url: 'https://x/4', family: '', name: 'something else', prompt: 'a mug' }, // unmatched
    { id: 'R5', tool: 'nano', url: null, family: FAM, name: '', prompt: '' }, // no link → skipped
  ];
  const { matched, unmatched } = matchResults(sources, results, { R1: ['R1', 'SRC2'] });
  assert.deepEqual(matched.map((m) => [m.result.id, m.index]), [['R1', 1], ['R2', 0], ['R3', 1]]);
  assert.deepEqual(unmatched.map((r) => r.id), ['R4']);
  assert.deepEqual(importShape(matched), { urls: ['https://x/1', 'https://x/2', 'https://x/3'], refs: ['R1', 'R2', 'R3'], items: [{ index: 1, images: [0, 2] }, { index: 0, images: [1] }] });
  assert.deepEqual(matchResults([], results), { matched: [], unmatched: results.filter((r) => r.tool !== 'upload' && r.url) });
});

test('decision 12 — templatePrompts: the owner\'s generators «<فئة> N — <لقطة>» (copies « #k», a number touching the name, no number → the vertical order) → one entry a category and shot with the prompt, negative, model, aspect, resolution', async () => {
  const { nodesOf, nodeDataOf, templatePrompts } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const id = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const data = { nodes: [
    { id: id(1), type: 'image-generator', name: 'كرسي 1 — تركيز على المنتج', x: 0, y: 0, pageId: '1' },
    { id: id(2), type: 'image-generator', name: 'كرسي 2 — المنتج في بيئة محيطة #3', x: 0, y: 600, pageId: '1' },
    { id: id(3), type: 'image-generator', name: 'كرسي 3 — Closeup للتفاصيل', x: 0, y: 1200, pageId: '1' },
    { id: id(4), type: 'image-generator', name: 'كرسي 1 — تركيز على المنتج #2', x: 500, y: 0, pageId: '1' }, // a copy: the first wins
    { id: id(5), type: 'image-generator', name: 'كرسي هزاز2 — صورة علوية', x: 0, y: 0, pageId: '1' }, // the number touches the name
    { id: id(6), type: 'image-generator', name: 'فري ستاندنج  —البيئة', x: 0, y: 900, pageId: 'p2' }, // no number: by the vertical order
    { id: id(7), type: 'image-generator', name: 'فري ستاندنج  — تركيز على المنتج', x: 0, y: 100, pageId: 'p2' },
    { id: id(8), type: 'image-generator', name: 'بدون برومبت 1 — x', x: 0, y: 0, pageId: '1' },
    { id: id(9), type: 'list', name: 'قائمة', x: 0, y: 0, pageId: '1' },
  ], nodeData: [
    { elementId: id(1), key: 'prompt', value: 'P1' }, { elementId: id(1), key: 'mode', value: 'imagen-nano-banana-2' }, { elementId: id(1), key: 'aspectRatio', value: '3:4' }, { elementId: id(1), key: 'resolution', value: '1k' }, { elementId: id(1), key: 'negativePrompt', value: 'people' },
    { elementId: id(2), key: 'prompt', value: 'P2' }, { elementId: id(3), key: 'prompt', value: 'P3' }, { elementId: id(4), key: 'prompt', value: 'COPY' },
    { elementId: id(5), key: 'prompt', value: 'TOP' }, { elementId: id(6), key: 'prompt', value: 'ENV' }, { elementId: id(7), key: 'prompt', value: 'FOCUS' },
    { elementId: id(1), key: 'items', value: '[{"type":"image","creationIdentifier":"A1"}]' },
  ] };
  const nodes = nodesOf(data); const nd = nodeDataOf(data);
  assert.equal(nodes.length, 9);
  assert.deepEqual(nd[id(1)].items, [{ type: 'image', creationIdentifier: 'A1' }], 'a JSON value is read');
  const rows = templatePrompts(nodes, nd);
  assert.deepEqual(rows.map((r) => [r.category, r.shot, r.prompt]), [['فري ستاندنج', 1, 'FOCUS'], ['فري ستاندنج', 2, 'ENV'], ['كرسي', 1, 'P1'], ['كرسي', 2, 'P2'], ['كرسي', 3, 'P3'], ['كرسي هزاز', 2, 'TOP']]);
  assert.deepEqual([rows[2].name, rows[2].negative, rows[2].model, rows[2].aspect, rows[2].resolution, rows[2].node], ['كرسي 1 — تركيز على المنتج', 'people', 'imagen-nano-banana-2', '3:4', '1k', id(1)]);
  assert.equal(rows[3].name, 'كرسي 2 — المنتج في بيئة محيطة', 'the copy mark is dropped from the name');
});

test('decision 12 — flowNodes / listIdsOf / urlsById: the flow of a batch (panel, the photos list in replace mode, three generators with the category prompts or the generic words, three output lists, six connections); the output ids in order; the urls by id', async () => {
  const { flowNodes, listIdsOf, urlsById, FRAME_NOTE } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const { FRAME_NOTE: NOTE2 } = await import('../../supabase/functions/_shared/ai-images.js');
  assert.equal(FRAME_NOTE, NOTE2, 'one framing sentence everywhere'); assert.match(FRAME_NOTE, /center crop to 7:8/);
  const prompts = [{ category: 'كرسي', shot: 1, name: 'كرسي 1 — تركيز على المنتج', prompt: 'P1', negative: 'people', model: 'imagen-nano-banana-2', aspect: '3:4', resolution: '2k' }, { category: 'كرسي', shot: 3, name: 'كرسي 3 — Closeup للتفاصيل', prompt: 'P3', negative: null, model: null, aspect: null, resolution: null }];
  const f = flowNodes({ title: 'دفعة كراسي — 2026-11-01', category: 'كرسي', photos: ['UP1', 'UP2'], prompts });
  assert.deepEqual(f.nodes.map((n) => [n.nodeType, n.ref]), [['panel', 'panel'], ['list', 'list'], ['image-generator', 'gen1'], ['list', 'out1'], ['image-generator', 'gen2'], ['list', 'out2'], ['image-generator', 'gen3'], ['list', 'out3']]);
  assert.deepEqual(f.nodes[1].data, { itemType: 'image', mode: 'replace', items: [{ type: 'image', creationIdentifier: 'UP1' }, { type: 'image', creationIdentifier: 'UP2' }] });
  assert.deepEqual(f.nodes[2].data, { prompt: 'P1 ' + FRAME_NOTE, mode: 'imagen-nano-banana-2', aspectRatio: '3:4', resolution: '2k', numberOfGenerations: 1, negativePrompt: 'people' }, 'decision 14: every generator (the template\'s rows too) is told to keep the product in the middle for the crop');
  assert.equal(f.nodes[2].name, 'كرسي 1 — تركيز على المنتج');
  assert.ok(f.nodes[4].data.prompt.startsWith('A lifestyle photograph') && f.nodes[4].name === 'كرسي 2 — المنتج في بيئة محيطة', 'shot 2 has no row: the generic words');
  assert.deepEqual([f.nodes[6].data.prompt, f.nodes[6].data.mode, f.nodes[6].data.aspectRatio, f.nodes[6].data.resolution], ['P3 ' + FRAME_NOTE, 'imagen-nano-banana-2', '3:4', '1k']);
  assert.ok(f.nodes[4].data.prompt.endsWith(FRAME_NOTE), 'the generic words too');
  // decision 13 (the owner, 1 Nov): every generator runs Nano Banana Pro — a template row on another model is not carried over
  const other = flowNodes({ title: 't', category: 'كرسي', photos: ['UP1'], prompts: [{ shot: 1, prompt: 'P1', model: 'flux-2-pro', aspect: '4:5', resolution: '2k' }] });
  assert.deepEqual([other.nodes[2].data.mode, other.nodes[2].data.aspectRatio, other.nodes[2].data.resolution, other.nodes[4].data.mode], ['imagen-nano-banana-2', '4:5', '2k', 'imagen-nano-banana-2']);
  assert.deepEqual(f.nodes[2].layout, { groupId: 'panel', relativeToNodeId: 'list', direction: 'right' });
  assert.deepEqual(f.connections, [
    { from: 'list', fromPort: 'output-images', to: 'gen1', toPort: 'reference' }, { from: 'gen1', fromPort: 'output', to: 'out1', toPort: 'images' },
    { from: 'list', fromPort: 'output-images', to: 'gen2', toPort: 'reference' }, { from: 'gen2', fromPort: 'output', to: 'out2', toPort: 'images' },
    { from: 'list', fromPort: 'output-images', to: 'gen3', toPort: 'reference' }, { from: 'gen3', fromPort: 'output', to: 'out3', toPort: 'images' }]);
  const nd = { 'o1': { items: [{ type: 'image', creationIdentifier: 'R1' }, { type: 'image', creationIdentifier: 'bad id' }, { type: 'image', creationIdentifier: 'R2' }] } };
  assert.deepEqual(listIdsOf(nd, 'o1'), ['R1', 'R2']);
  assert.deepEqual(listIdsOf(nd, 'o2'), []);
  assert.deepEqual(urlsById({ creations: [{ identifier: 'R1', url: 'https://pikaso.cdnpk.net/a.png' }, { identifier: 'R2', url: 'http://plain' }, { identifier: 'R3' }] }), { R1: 'https://pikaso.cdnpk.net/a.png' });
  assert.deepEqual(urlsById({ identifier: 'R9', url: 'https://x/y.png' }), { R9: 'https://x/y.png' });
  assert.deepEqual(f.sizeGens, [], 'no sizes: no size generators');
});

test('decision 15 (the owner, 2 Nov) — parseSize / sizePrompt / flowNodes sizes: width × height (× depth), Arabic digits and units read, letters skipped; the largest size drawn and the rest in a table; one generator a product with a numeric size, its photo as a creation node, its own output list; a template row for shot 4 replaces the drawing words', async () => {
  const { parseSize, sizePrompt, flowNodes, SIZE_PROMPT, SIZE_FRAME_NOTE, SHOT_LABELS, templatePrompts } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  assert.deepEqual(['40×180', '40*180*30', '٤٠×٥٠ سم', '40 x 50 cm', '30', 'M', 'XL', '', null].map(parseSize),
    [{ w: 40, h: 180, d: null, one: false }, { w: 40, h: 180, d: 30, one: false }, { w: 40, h: 50, d: null, one: false }, { w: 40, h: 50, d: null, one: false }, { w: null, h: 30, d: null, one: true }, null, null, null, null]);
  const one = sizePrompt(['40×180']);
  assert.ok(one.includes('"180 CM"') && one.includes('"40 CM"') && one.startsWith('A clean technical line-drawing') && one.endsWith(SIZE_FRAME_NOTE), one);
  assert.ok(!one.includes('Available sizes') && !one.includes('depth'), 'one size: no table, no depth line');
  const many = sizePrompt(['30×40', '50×60 cm', 'M', '40*50*20']);
  assert.ok(many.includes('"60 CM"') && many.includes('"50 CM"'), 'the largest (50×60) is drawn');
  assert.ok(many.includes('Available sizes') && many.includes('40 × 50 × 20 cm') && many.includes('30 × 40 cm') && !many.includes(' M'), 'the rest in the table, the letter size skipped');
  assert.ok(sizePrompt(['40×50×20']).includes('depth labelled "20 CM"'), 'a third number = the depth');
  assert.ok(sizePrompt(['30']).includes('one overall dimension of 30 cm'));
  assert.equal(sizePrompt(['S', 'M']), null); assert.equal(sizePrompt([]), null); assert.equal(sizePrompt(undefined), null);
  assert.equal(sizePrompt(['40×50'], 'DRAW {W} by {H}{D}'), 'DRAW 40 by 50 ' + SIZE_FRAME_NOTE, 'a template row\'s words with the numbers filled');
  assert.equal(SHOT_LABELS[3], 'المقاسات');
  // the flow: the three shots as before, then a creation + generator + output list for each product with a numeric size (the second has none)
  const f = flowNodes({ title: 't', category: 'أباجورة', photos: ['UP1', 'UP2', 'UP3'], prompts: [], sizes: [['40×180'], ['M'], ['30×30', '20×20']] });
  assert.deepEqual(f.nodes.slice(8).map((n) => [n.nodeType, n.ref, n.name]), [['creation', 'src4_0', 'صورة 1'], ['image-generator', 'gen4_0', 'أباجورة 4 — المقاسات · 1'], ['list', 'out4_0', 'مخرجات 4 — المقاسات · 1'],
    ['creation', 'src4_2', 'صورة 3'], ['image-generator', 'gen4_2', 'أباجورة 4 — المقاسات · 3'], ['list', 'out4_2', 'مخرجات 4 — المقاسات · 3']]);
  assert.deepEqual(f.nodes[8].data, { creationIdentifier: 'UP1' });
  assert.deepEqual([f.nodes[9].data.mode, f.nodes[9].data.aspectRatio, f.nodes[9].data.resolution, f.nodes[9].data.numberOfGenerations], ['imagen-nano-banana-2', '3:4', '1k', 1]);
  assert.equal(f.nodes[9].data.prompt, sizePrompt(['40×180']));
  assert.ok(f.nodes[12].data.prompt.includes('"30 CM"') && f.nodes[12].data.prompt.includes('20 × 20 cm'));
  assert.deepEqual(f.nodes[8].layout, { groupId: 'panel', relativeToNodeId: 'gen3', direction: 'below' });
  assert.deepEqual(f.nodes[11].layout, { groupId: 'panel', relativeToNodeId: 'src4_0', direction: 'below' });
  assert.deepEqual(f.connections.slice(6), [{ from: 'src4_0', fromPort: 'output', to: 'gen4_0', toPort: 'reference' }, { from: 'gen4_0', fromPort: 'output', to: 'out4_0', toPort: 'images' },
    { from: 'src4_2', fromPort: 'output', to: 'gen4_2', toPort: 'reference' }, { from: 'gen4_2', fromPort: 'output', to: 'out4_2', toPort: 'images' }]);
  assert.deepEqual(f.sizeGens, [{ k: 0, gen: 'gen4_0', out: 'out4_0' }, { k: 2, gen: 'gen4_2', out: 'out4_2' }]);
  // a template row for shot 4: its words (the numbers filled), its negative and name
  const t = flowNodes({ title: 't', category: 'أباجورة', photos: ['UP1'], prompts: [{ shot: 4, name: 'أباجورة 4 — المقاسات', prompt: 'TEMPLATE {W}x{H}{D}', negative: 'colour', aspect: '4:5', resolution: '2k' }], sizes: [['40×180×10']] });
  assert.deepEqual([t.nodes[9].data.prompt.startsWith('TEMPLATE 40x180, and a third dimension line for the depth labelled "10 CM"'), t.nodes[9].data.negativePrompt, t.nodes[9].data.aspectRatio, t.nodes[9].data.resolution, t.nodes[9].name], [true, 'colour', '4:5', '2k', 'أباجورة 4 — المقاسات · 1']);
  assert.equal(templatePrompts([{ id: 'a3000000-0000-4000-8000-000000000011', type: 'image-generator', name: 'كرسي 4 — المقاسات', x: 0, y: 0 }], { 'a3000000-0000-4000-8000-000000000011': { prompt: 'P4' } })[0].shot, 4, 'the template library takes a fourth shot');
  assert.equal(SIZE_PROMPT.includes('{W} CM') && SIZE_PROMPT.includes('{H} CM') && SIZE_PROMPT.includes('{D}'), true);
});

// comments decision 52 (the owner 15 Nov — the campaign's pieces on Magnific): a generator an image of the campaign
test('decision 52 — campaignFlowNodes: a panel, then for each image its reference creations (4 at most), one generator with its own prompt and ratio and its output list, wired in that order; a target without a prompt is left out; nodeChunks / resolveChunk send a long plan in calls of 12 with earlier nodes named by their ids', async () => {
  const { campaignFlowNodes, nodeChunks, resolveChunk, FLOW_MODEL } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const f = campaignFlowNodes({ title: 'كولكشن الشتا · 2026-11-16', targets: [
    { key: 'P1', name: 'بوست 1', prompt: 'POST PROMPT', aspect: '4:5', refs: ['UPa', 'UPb'] },
    { key: 'C1:-1', name: 'كاروسيل 1 · الغلاف', prompt: 'COVER PROMPT', aspect: '1:1', refs: [] },
    { key: 'C1:0', name: 'كاروسيل 1 · صورة 1', prompt: '', aspect: '1:1', refs: ['UPa'] }, // nothing to ask
    { key: 'V1:0', name: 'فيديو 1 · المشهد 1', prompt: 'SCENE PROMPT', aspect: 'wide', refs: ['UPa', 'bad id!', 'UPb', 'UPc', 'UPd', 'UPe'] }] });
  assert.deepEqual(f.nodes.map((n) => [n.nodeType, n.ref]), [['panel', 'panel'], ['creation', 'r0_0'], ['creation', 'r0_1'], ['image-generator', 'g0'], ['list', 'o0'], ['image-generator', 'g1'], ['list', 'o1'],
    ['creation', 'r3_0'], ['creation', 'r3_1'], ['creation', 'r3_2'], ['creation', 'r3_3'], ['image-generator', 'g3'], ['list', 'o3']]);
  assert.deepEqual(f.gens, [{ key: 'P1', gen: 'g0', out: 'o0' }, { key: 'C1:-1', gen: 'g1', out: 'o1' }, { key: 'V1:0', gen: 'g3', out: 'o3' }]);
  assert.deepEqual(f.nodes[1].data, { creationIdentifier: 'UPa' });
  assert.deepEqual(f.nodes[3].data, { prompt: 'POST PROMPT', mode: FLOW_MODEL, aspectRatio: '4:5', resolution: '1k', numberOfGenerations: 1 });
  assert.equal(f.nodes[11].data.aspectRatio, 'auto', 'a ratio the generator does not know is left to the prompt');
  assert.deepEqual(f.nodes[4].data, { itemType: 'image', mode: 'accumulate' });
  // the layout: a row an image (its references, the generator, the list), each row under the one before
  assert.deepEqual([f.nodes[1].layout, f.nodes[2].layout, f.nodes[3].layout, f.nodes[4].layout], [{ groupId: 'panel' }, { groupId: 'panel', relativeToNodeId: 'r0_0', direction: 'right' }, { groupId: 'panel', relativeToNodeId: 'r0_1', direction: 'right' }, { groupId: 'panel', relativeToNodeId: 'g0', direction: 'right' }]);
  assert.deepEqual([f.nodes[5].layout, f.nodes[7].layout], [{ groupId: 'panel', relativeToNodeId: 'r0_0', direction: 'below' }, { groupId: 'panel', relativeToNodeId: 'g1', direction: 'below' }]);
  assert.deepEqual(f.connections.slice(0, 4), [{ from: 'r0_0', fromPort: 'output', to: 'g0', toPort: 'reference' }, { from: 'r0_1', fromPort: 'output', to: 'g0', toPort: 'reference' }, { from: 'g0', fromPort: 'output', to: 'o0', toPort: 'images' }, { from: 'g1', fromPort: 'output', to: 'o1', toPort: 'images' }]);
  assert.equal(f.connections.length, 2 + 1 + 1 + 4 + 1);
  // the calls: 13 nodes → 12 + 1; the second call names the panel and the node beside it by their ids
  const chunks = nodeChunks(f.nodes);
  assert.deepEqual(chunks.map((c) => c.length), [12, 1]);
  const sent = resolveChunk(chunks[1], { panel: 'ID-PANEL', g3: 'ID-G3', r0_0: 'ID-R' });
  assert.deepEqual(sent[0].layout, { groupId: 'ID-PANEL', relativeToNodeId: 'ID-G3', direction: 'right' });
  assert.deepEqual(resolveChunk(chunks[0], { panel: 'ID-PANEL' })[1].layout, { groupId: 'panel' }, 'an alias of the same call stays an alias');
  assert.deepEqual(nodeChunks([], 12), []);
});

test('the campaign flow\'s video generator: «من غير موسيقى» only when the clip asks for it (Seedance) — MiniMax gets sound without it (Magnific refused the whole flow on it, 24 Nov)', async () => {
  const { campaignFlowNodes } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const vgOf = (video) => campaignFlowNodes({ title: 't', targets: [{ key: 'V1:0', name: 'مشهد 1', prompt: 'a frame', aspect: '9:16', refs: [], video }] }).nodes.find((n) => n.nodeType === 'video-generator');
  const mm = vgOf({ slug: 'minimax-video-3_0-max', prompt: 'pan', aspect: '9:16', duration: 5, resolution: '768p', sound: true });
  assert.deepEqual([mm.data.model, mm.data.withSoundEffects, 'noMusic' in mm.data, mm.data.resolution], ['minimax-video-3_0-max', true, false, '768p']);
  const sd = vgOf({ slug: 'bytedance-seedance-pro-2.5', prompt: 'pan', aspect: '9:16', duration: 5, resolution: '1080p', sound: true, noMusic: true });
  assert.deepEqual([sd.data.withSoundEffects, sd.data.noMusic], [true, true]);
});

// Video tools phase ح (docs/superpowers/plans/2026-11-30-video-tools.md decision 58): a video scene on the Space by its way
test('phase ح — campaignFlowNodes by the scene\'s way: «صورة بداية بس» the frame on first-frame; «صورة بداية + صورة نهاية» and the end frame (a creation) on last-frame; «صور + برومت» its reference images on the video\'s references and no frame generator; «برومت بس» the video generator alone; the record knows which lists to read', async () => {
  const { campaignFlowNodes } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const V = (way, extra = {}) => ({ slug: 'bytedance-seedance-pro-2.5', prompt: 'slow push in', aspect: '9:16', duration: 5, resolution: '720p', sound: true, noMusic: true, way, ...extra });
  const T = (key, video, refs = ['UPa']) => ({ key, name: 'مشهد ' + key, prompt: 'A FRAME', aspect: '9:16', refs, video });
  const f = campaignFlowNodes({ title: 't', targets: [T('V1:0', V('image')), T('V1:1', V('firstlast', { end: 'UPend' })), T('V1:2', V('refimg', { refs: ['UPr1', 'UPr2', 'bad id!'] })), T('V1:3', V('text'))] });
  const byRef = Object.fromEntries(f.nodes.map((n) => [n.ref, n]));
  const into = (to) => f.connections.filter((c) => c.to === to).map((c) => c.from + '→' + c.toPort);
  // «صورة بداية بس»: the frame's references → its generator → the video's first frame
  assert.deepEqual(into('v0'), ['g0→first-frame']); assert.deepEqual(into('g0'), ['r0_0→reference']);
  // «صورة بداية + صورة نهاية»: the generated start frame and the end frame's creation
  assert.deepEqual(into('v1').sort(), ['g1→first-frame', 've1→last-frame']); assert.equal(byRef.ve1.data.creationIdentifier, 'UPend');
  // «صور + برومت»: no frame generator, the reference images (valid ids) on the video's references
  assert.deepEqual([byRef.g2, byRef.r2_0], [undefined, undefined]); assert.deepEqual(into('v2'), ['vr2_0→references', 'vr2_1→references']);
  // «برومت بس»: the video generator alone, nothing into it
  assert.deepEqual([byRef.g3, into('v3')], [undefined, []]);
  assert.deepEqual(f.gens, [{ key: 'V1:0', gen: 'g0', out: 'o0', vgen: 'v0', vout: 'vo0' }, { key: 'V1:1', gen: 'g1', out: 'o1', vgen: 'v1', vout: 'vo1' }, { key: 'V1:2', vgen: 'v2', vout: 'vo2' }, { key: 'V1:3', vgen: 'v3', vout: 'vo3' }]);
  for (const k of [0, 1, 2, 3]) assert.deepEqual([byRef['v' + k].data.model, byRef['v' + k].data.withSoundEffects, byRef['v' + k].data.noMusic], ['bytedance-seedance-pro-2.5', true, true]);
  // «صورة بداية + صورة نهاية» with no end frame: the start frame alone (nothing on last-frame)
  const g = campaignFlowNodes({ title: 't', targets: [T('V1:0', V('firstlast'))] });
  assert.deepEqual(g.connections.filter((c) => c.to === 'v0').map((c) => c.toPort), ['first-frame']);
});

// Safwat 12 Dec (the type × tool test on the live site): «مشاهد متصلة» on the Space — a clip ends on the next scene's start made in the
// same flow (`video.chain` = that scene's key, wired after every generator is known; a key not in the flow = nothing), and a scene sent
// for its clip alone has its frame on file as a creation on first-frame (`frame`) — no image generator, nothing to fetch but its clip
test('campaignFlowNodes — linked scenes chained in the flow; a kept frame is the clip\'s start with no generator', async () => {
  const { campaignFlowNodes } = await import('../../supabase/functions/_shared/magnific-bridge.js');
  const V = (extra = {}) => ({ slug: 'bytedance-seedance-pro-2.5', prompt: 'slow push in', aspect: '9:16', duration: 5, resolution: '720p', way: 'firstlast', ...extra });
  const T = (key, video, extra = {}) => ({ key, name: 'مشهد ' + key, prompt: 'A FRAME', aspect: '9:16', refs: [], video, ...extra });
  const f = campaignFlowNodes({ title: 't', targets: [T('V1:0', V({ chain: 'V1:1' })), T('V1:1', V({ chain: 'V1:2' })), T('V1:2', V())] });
  const last = f.connections.filter((c) => c.toPort === 'last-frame').map((c) => [c.from, c.to]);
  assert.deepEqual(last, [['g1', 'v0'], ['g2', 'v1']], 'each clip ends on the next scene\'s generator, the last on its start alone');
  assert.deepEqual(f.gens.map((g) => [g.key, g.out, g.vout]), [['V1:0', 'o0', 'vo0'], ['V1:1', 'o1', 'vo1'], ['V1:2', 'o2', 'vo2']]);
  // an end frame on file wins over a chain (the next scene not in this flow) — and a chain to a key not in the flow wires nothing
  const e = campaignFlowNodes({ title: 't', targets: [T('V1:0', V({ end: 'ENDa', chain: 'V1:1' })), T('V1:3', V({ chain: 'V1:9' }))] });
  assert.deepEqual(e.connections.filter((c) => c.toPort === 'last-frame').map((c) => c.from), ['ve0']);
  // a kept frame: a creation on first-frame, no generator, no output list for an image; a chain to it is its creation
  const k = campaignFlowNodes({ title: 't', targets: [T('V1:1', V({ chain: 'V1:2' }), { frame: 'FR1' }), T('V1:2', V(), { frame: 'FR2' })] });
  assert.deepEqual(k.nodes.filter((n) => n.nodeType === 'image-generator').length, 0);
  assert.deepEqual(k.nodes.filter((n) => n.nodeType === 'creation').map((n) => [n.ref, n.data.creationIdentifier]), [['f0', 'FR1'], ['f1', 'FR2']]);
  assert.deepEqual(k.connections.filter((c) => c.toPort === 'first-frame').map((c) => [c.from, c.to]), [['f0', 'v0'], ['f1', 'v1']]);
  assert.deepEqual(k.connections.filter((c) => c.toPort === 'last-frame').map((c) => [c.from, c.to]), [['f1', 'v0']]);
  assert.deepEqual(k.gens, [{ key: 'V1:1', vgen: 'v0', vout: 'vo0' }, { key: 'V1:2', vgen: 'v1', vout: 'vo1' }]);
  // a frame on a target with no video, or on a way with no frame, is not taken (the image generator / the words as before)
  const n = campaignFlowNodes({ title: 't', targets: [T('P1', undefined, { frame: 'FR1' }), T('V1:0', V({ way: 'text' }), { frame: 'FR2' })] });
  assert.deepEqual([n.nodes.filter((x) => x.nodeType === 'creation').length, n.nodes.filter((x) => x.nodeType === 'image-generator').length], [0, 1]);
});
