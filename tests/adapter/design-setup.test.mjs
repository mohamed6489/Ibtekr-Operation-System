// design-setup.js (0349 — docs/superpowers/plans/2026-12-23-design-editor.md, decisions 45–57): a product, a template and a font between the
// database's rows and the team's screens. The rows are the 33 products of the seed, as the database holds them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { configOf } from '../../supabase/functions/_shared/design-doc.js';
import { loadSeed, seed } from '../../tools/design-seed/seed.mjs';
import { stubClient } from './stub-supabase.mjs';

const FILE = fileURLToPath(new URL('../../app/js/adapter/design-setup.js', import.meta.url)), src = readFileSync(FILE, 'utf8'), plain = (v) => JSON.parse(JSON.stringify(v));
const LIB = 'https://x.supabase.co/storage/v1/object/public/design-lib/', PNG = 'data:image/png;base64,' + Buffer.from('a picture').toString('base64');

// ---------------------------------------------------------------- the seed's rows, once
const T = {}, files = loadSeed(), KEYS = files.products.map((p) => p.key);
await seed({
  async upsert(table, rows, on) { const l = (T[table] ??= []), k = on.split(',').map((c) => c.trim()); for (const r of rows) { const at = l.findIndex((x) => k.every((c) => x[c] === r[c])); if (at >= 0) Object.assign(l[at], r); else l.push({ ...(table === 'design_products' ? { id: 'dp-' + (l.length + 1) } : {}), ...r }); } },
  async update() {}, async select(t, _, [c, , v]) { return (T[t] || []).filter((r) => String(r[c]) === String(v)); },
}, files, { productIds: Object.fromEntries(KEYS.map((k, i) => [k, 7001 + i])) });
/** One product, as design_setup() hands it over. */
/** A product's templates, and the drawings of its own pages apart from them. */
const linked = (id) => { const l = T.design_product_templates.filter((x) => x.design_product_id === id).map((x) => T.design_templates.find((t) => t.id === x.template_id)); return { templates: l.filter((t) => !t.page).map((t) => t.id), drawn: l.filter((t) => t.page).map((t) => ({ ...t, art: !!t.artwork, over: !!t.artwork_over, at: '1' })) }; };
const rowOfSeed = (key, more = {}) => {
  const p = T.design_products.find((x) => x.product_id === 7001 + KEYS.indexOf(key)), at = files.products.find((x) => x.key === key);
  return plain({ ...p, name: at.ar, name_site_en: at.en, sku: 'IBT' + p.product_id, price: 390, regular: 450, maker: 'Art Craft', image: 'https://ibtekr.club/wp-content/uploads/' + key + '.webp', photos_site: [], made: 0, sold: 0, ai: false, faces: null, turn: null, name_box: null,
    areas: T.design_areas.filter((a) => a.design_product_id === p.id).sort((a, b) => a.position - b.position).map((a) => ({ off: false, extra_price: 0, ...a })), ...linked(p.id), ...more });
};
const tplRows = (ids) => T.design_templates.filter((t) => ids.includes(t.id));

/** The adapter on a stub client. `look`: what a picture of a product says about itself; `dark`: is the product dark where the print sits. */
function load({ responses = {}, ...win } = {}) {
  const stub = stubClient({ responses }), heard = [];
  const window = { crypto: globalThis.crypto, IB_CONFIG: { supabaseUrl: 'https://x.supabase.co' }, IBSupabase: { client: stub.client }, IBPhoto: { look: async () => ({ box: [10, 10, 80, 80], face: [20, 20, 60, 60] }), dark: async () => false }, ...win };
  const ctx = { window, document: { addEventListener() {}, dispatchEvent: (e) => heard.push(e.type), fonts: { add() {} } }, CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } }, fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }), FontFace: class { async load() { return this; } }, crypto: globalThis.crypto, Blob, atob, console, setTimeout };
  vm.runInNewContext(src, ctx, { filename: FILE, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  const A = window.IBDesignSetup; return { A, stub, heard, window, wrote: (fn) => stub.calls.filter((c) => c.op === 'rpc' && c.args[0] === fn).map((c) => c.args[1]), up: () => stub.calls.filter((c) => c.table === 'storage:design-lib' && c.op === 'upload') };
}
const { productOf, rowOf } = load().A._test;
/** A product opened on the screen: what it is, and the form its settings are typed in. */
const opened = (row) => { const p = productOf(plain(row)); return [p, { ...plain({ ...p, row: undefined }), tpls: row.templates.slice() }]; };
const field = (r, key) => (r.fields || []).find((f) => f.key === key), sides = (r) => r.areas.map((a) => a.side);

// ---------------------------------------------------------------- opened and saved
test('each of the 33 products, opened and saved with nothing touched, is the row it was: its places, choices, questions, ink and the order of its tabs', () => {
  for (const key of KEYS) {
    const row = rowOfSeed(key), back = plain(rowOf(...opened(row)));
    for (const [k, v] of Object.entries(back)) if (k !== 'areas') assert.deepEqual(v ?? null, row[k] ?? null, key + ' ' + k);
    assert.deepEqual(sides(back), sides(row), key);
    back.areas.forEach((a, i) => { for (const [k, v] of Object.entries(a)) assert.deepEqual(v ?? null, row.areas[i][k] ?? null, key + ' ' + a.side + ' ' + k); });
  }
});

test('a new size alone: every place that is the same as the first one takes it, and nothing else about the product is another', () => {
  for (const [key, n] of [['cal', 13], ['coast', 4], ['album', 11], ['mug', 1]]) {
    const row = rowOfSeed(key), [p, f] = opened(row); f.sides[0].w = 240; f.sides[0].h = 170; const back = plain(rowOf(p, f));
    assert.equal(back.areas.length, n); assert.ok(back.areas.every((a) => a.w_mm === 240 && a.h_mm === 170), key);
    assert.deepEqual([back.areas.map((a) => a.name_ar), back.fields, back.opts, back.pages], [row.areas.map((a) => a.name_ar), row.fields, row.opts, row.pages], key);
  }
  // places of their own sizes keep them
  const row = rowOfSeed('box'), [p, f] = opened(row); f.sides[1].w = 99; assert.deepEqual(plain(rowOf(p, f)).areas.map((a) => a.w_mm), [row.areas[0].w_mm, 99]);
});

test('its picture: where the print is on it, in parts of it; taken off, nothing of it stays; a dark product says so', () => {
  const pic = { pic: 'design-lib:products/a.webp', pic_w: 1200, pic_h: 900, pic_dark: true, img_x: 0.1, img_y: 0.2, img_w: 0.5, img_h: 0.4 }, row = rowOfSeed('wood'); Object.assign(row.areas[0], pic);
  const [p, f] = opened(row); assert.equal(p.sides[0].pic.url, LIB + 'products/a.webp', 'on the screen by its address'); assert.deepEqual(plain(p.sides[0].at), [10, 20, 50, 40]);
  assert.deepEqual(Object.fromEntries(Object.keys(pic).map((k) => [k, plain(rowOf(p, f)).areas[0][k]])), pic, 'saved as it was read');
  f.sides[0].pic = null; const off = plain(rowOf(p, f)).areas[0]; for (const k of Object.keys(pic)) assert.equal(off[k] ?? null, null, k);
});

// ---------------------------------------------------------------- the choices
test('its colours: one taken off is not what it opens on, one added is the store\'s own value, and the sizes that follow another choice stay as they are', () => {
  const row = rowOfSeed('tee'), [p, f] = opened(row); assert.deepEqual(plain(p.colors.map((c) => c.ar)).length, 6); assert.equal(row.opts.color, '#FFFFFF');
  f.colors = f.colors.filter((c) => c.hex !== '#FFFFFF').concat({ hex: '#a3273b', ar: 'أحمر', en: 'Red', price: 20 }); const back = plain(rowOf(p, f)), color = field(back, 'color');
  assert.equal(back.opts.color, '#EADFC8', 'the first that is left'); assert.deepEqual(color.choices.at(-1), { value: '#A3273B', ar: 'أحمر', en: 'Red', price: 20 }); assert.equal(color.choices.length, 6);
  assert.deepEqual(field(back, 'size'), field(row, 'size'), 'its sizes for him, for her, for a child'); assert.deepEqual(field(back, 'who'), field(row, 'who')); assert.deepEqual([back.opts.who, back.opts.size], [row.opts.who, row.opts.size]);
});

test('another place to print, with what it costs: a side that opens when he asks for it, and its question in both languages', () => {
  const row = rowOfSeed('cap'), [p, f] = opened(row); assert.deepEqual(sides(row), ['top']);
  f.sides.push({ id: 's2', ar: 'الضهر', en: 'Back', w: 90, h: 40, add: 60 }); const back = plain(rowOf(p, f)), s2 = back.areas[1];
  assert.deepEqual([s2.side, s2.opt, s2.opt_value, s2.w_mm, s2.h_mm, s2.name_ar, s2.name_en], ['s2', 's2', '1', 90, 40, 'الضهر', 'Back']); assert.equal(back.areas[0].opt, null);
  assert.deepEqual(back.fields.at(-1), { key: 's2', ar: 'الطباعة فين؟', en: 'Where do we print?', check: { ar: 'الضهر كمان', en: 'Back too' }, add: 60 }); assert.equal(back.opts.s2, false, 'closed until he opens it');
  // read back, it is the same place with the same price; taken off, its question goes with it
  const again = productOf({ ...row, ...back }); assert.deepEqual(plain(again.sides.map((x) => [x.id, x.add, x.w])), [['top', 0, row.areas[0].w_mm], ['s2', 60, 90]]);
  const one = { ...plain({ ...again, row: undefined }), tpls: [] }; one.sides.pop(); const off = plain(rowOf(again, one)); assert.deepEqual([sides(off), off.fields.some((x) => x.key === 's2')], [['top'], false]);
});

test('a product that is not made in choices any more keeps none, and one that turns into pieces or pages gets a place for each', () => {
  const [p, f] = opened(rowOfSeed('tee')); f.shape = 'full'; const full = plain(rowOf(p, f)); assert.deepEqual([full.shape, full.fields, full.opts, full.multi], ['full', [], {}, false]); assert.ok(!full.tools.includes('item'));
  const [q, g] = opened(rowOfSeed('mug')); g.wrap = false; g.shape = 'many'; g.pieces = 3; const many = plain(rowOf(q, g)); assert.deepEqual([many.shape, sides(many), many.copy, many.areas[2].name_ar], ['pieces', ['1', '2', '3'], true, 'قطعة 3']);
  g.shape = 'pages'; g.pages = 2; const pages = plain(rowOf(q, g)); assert.deepEqual([pages.shape, pages.pages, pages.areas.map((a) => a.name_ar), pages.copy], ['pages', 2, ['الغلاف', 'صفحة 1'], false]);
  g.shape = 'album'; g.min = 6; assert.equal(plain(rowOf(q, g)).gate, 6); g.shape = 'full'; assert.equal(plain(rowOf(q, g)).gate, null);
});

test('what it is made by: engraving has one ink and lines, sewing its threads, and a metal\'s own colour is never written over', () => {
  const [p, f] = opened(rowOfSeed('mug')); Object.assign(f, { wrap: false, shape: 'engrave', file: 'SVG', ink: '#5A3416' }); const cut = plain(rowOf(p, f)); assert.deepEqual([cut.print, cut.file, cut.ink, cut.dpi, cut.threads], ['engrave', 'svg', '#5A3416', 600, null]);
  Object.assign(f, { shape: 'name', file: 'اسم وخط' }); const sewn = plain(rowOf(p, f)); assert.deepEqual([sewn.print, sewn.file, sewn.ink, sewn.dpi, sewn.threads.length], ['embroider', 'spec', null, 0, 8]);
  const [q, g] = opened(rowOfSeed('neck')); assert.equal(q.ink, ''); g.letters = 3; assert.equal(plain(rowOf(q, g)).ink, null, 'the necklace is engraved in its own metal');
});

// ---------------------------------------------------------------- the questions
const Q = (t, en, kind, more = {}) => ({ t, en, kind, need: false, ...more });
test('questions on a new product: a place each, by the question\'s own name, and the answers printed together on the first', () => {
  const [p, f] = opened(rowOfSeed('mug')); Object.assign(f, { wrap: false, shape: 'form', questions: [Q('اسم البطل؟', 'Hero name', 'text', { need: true }), Q('هدية من مين؟', 'Hero name', 'long'), Q('أنهي لون؟', 'Which colour', 'pick', { opts: ['أحمر', 'أزرق'], optsEn: ['Red', 'Blue'] }), Q('صورته', '', 'photo'), Q('  ', 'Empty', 'text')] });
  const r = plain(rowOf(p, f)); assert.deepEqual([r.shape, r.tools], ['steps', []]);
  assert.deepEqual(r.areas.map((a) => a.page_key), ['hero_name', 'hero_name_2', 'which_colour', 'q4'], 'each has a name of its own, whatever was typed'); const first = r.areas[0].side;
  assert.deepEqual(r.areas.map((a) => a.question.on ?? null), [null, first, first, first]); assert.ok(r.areas.every((a) => a.w_mm === r.areas[0].w_mm), 'one print');
  assert.deepEqual(r.areas[0].question, { ar: 'اسم البطل؟', en: 'Hero name', kind: 'text', need: true, max: 20 }); assert.equal(r.areas[1].question.max, 60);
  assert.deepEqual(r.areas[2].question, { ar: 'أنهي لون؟', en: 'Which colour', kind: 'choice', need: false, words: true, choices: [{ value: '1', ar: 'أحمر', en: 'Red' }, { value: '2', ar: 'أزرق', en: 'Blue' }], on: first });
  assert.deepEqual(r.areas[3].question, { ar: 'صورته', en: 'صورته', kind: 'photo', need: false, on: first });
});

test('a question the product has: what the screen has no field for stays with it, and its answers keep the values the saved designs hold', () => {
  const row = rowOfSeed('choc'), [p, f] = opened(row), lid = row.areas[0].question; assert.deepEqual(plain(f.questions.map((q) => q.kind)), ['pick', 'text', 'long', 'photo']);
  f.questions[0].opts = ['قلوب', 'زليج', 'ورد']; f.questions[0].optsEn = ['Hearts', 'Zellige', 'Roses']; const r = plain(rowOf(p, f)), q = r.areas[0].question;
  assert.deepEqual(q.choices.map((c) => [c.value, c.ar]), [['b', 'قلوب'], ['a', 'زليج'], ['1', 'ورد']], 'by its words, wherever it was moved'); assert.deepEqual([q.need, q.miss_ar, r.areas[0].page_key, r.areas[0].side], [true, lid.miss_ar, 'lid', 'lid']);
  assert.ok(r.areas.every((a) => !a.question.on), 'a product whose questions are pages of their own stays so');
  // said another way, it has another line for when it is left empty; made a question of another kind, it starts again
  f.questions[0].t = 'شكل العلبة؟'; assert.equal(plain(rowOf(p, f)).areas[0].question.miss_ar, undefined);
  f.questions[0].kind = 'text'; assert.deepEqual(plain(rowOf(p, f)).areas[0].question, { ar: 'شكل العلبة؟', en: lid.en, kind: 'text', need: true, max: 20 });
  f.questions.shift(); assert.deepEqual(plain(rowOf(p, f)).areas.map((a) => a.page_key), row.areas.slice(1).map((a) => a.page_key));
});

// ---------------------------------------------------------------- a product that turns, and the print's place on the picture
test('a product that turns: how far round it is — as measured, or worked out from its picture —, and a drawn mug that is the magic one only where it has no picture', () => {
  const { A } = load(), row = rowOfSeed('mug'), [p, f] = opened(row); assert.deepEqual([p.wrap, p.as], [true, 'magic']); const drawn = plain(rowOf(p, f)); assert.deepEqual([drawn.mug, drawn.draw, drawn.turn], [true, 'magic', null]); f.as = ''; assert.equal(plain(rowOf(p, f)).draw, null);
  f.sides[0].pic = { url: LIB + 'products/jar.webp', src: 'design-lib:products/jar.webp', w: 900, h: 1200, box: [20, 10, 60, 80], face: null }; f.sides[0].at = [20, 30, 60, 26]; f.sides[0].set = true; f.sides[0].for = [205, 90];
  const own = plain(rowOf(p, f)); assert.ok(!('draw' in own), 'its picture, not our mug'); assert.deepEqual([own.turn.own, own.turn.box, own.turn.around], [false, [20, 10, 60, 80], A.aroundOf(f)]); assert.equal(own.turn.around, 640, 'the print is as wide as the jar: once round it is π times that');
  f.around = 260; assert.deepEqual([plain(rowOf(p, f)).turn.around, plain(rowOf(p, f)).turn.own], [260, true]); f.around = 100; assert.equal(plain(rowOf(p, f)).turn.around, 205, 'never less than its own print');
  const back = productOf({ ...row, ...own, turn: { ...own.turn, own: true, around: 260 }, areas: [{ ...row.areas[0], ...own.areas[0] }] }); assert.deepEqual([back.around, plain(back.sides[0].pic.box)], [260, [20, 10, 60, 80]]);
  f.around = 0; f.sides[0].w = 0; assert.equal(A.aroundOf(f), 0, 'no size yet, nothing to work out');
});

test('where the print sits before anyone put it anywhere: the middle of the product\'s plain part; a number that is typed moves its own side, and the print never leaves the picture', () => {
  const { A } = load(), ph = { w: 1000, h: 1000, box: [10, 10, 80, 80], face: [20, 30, 60, 40] }, s = { w: 100, h: 50 }, at = plain(A.place(ph, s).map((v) => Math.round(v * 100) / 100));
  assert.deepEqual(at, [20.9, 35.45, 58.2, 29.1]); assert.equal(at[2] / at[3], 2, 'its own proportions'); assert.deepEqual(plain(A.place({ ...ph, face: null }, { w: 50, h: 100 }).map((v) => Math.round(v))), [38, 26, 24, 48], 'a picture with no plain part: six tenths of the product');
  Object.assign(s, { set: true, at: [20, 40, 40, 20], for: [100, 50] }); s.w = 150; assert.deepEqual(plain(A.place(ph, s).map((v) => Math.round(v))), [10, 40, 60, 20], 'wider by a half round the same middle'); s.w = 900; const big = A.place(ph, s); assert.ok(big[0] >= 0 && big[2] <= 100 && big[0] + big[2] <= 100.001);
});

// ---------------------------------------------------------------- a product of the store
test('a product of the store that is not here yet: its colours by the studio\'s own shades, its sizes, its picture — closed, and nothing chosen for it', () => {
  const { A } = load({ IBStudio: { colors: () => [{ name_ar: 'كحلي', name_en: 'Navy', hex: '#1F2A44' }] } });
  const p = A.newOf({ id: 501, sku: 'IBTX', nameAr: 'تيشيرت', nameEn: 'T-shirt', type: 'Variable', sale: 300, regular: 400, vendor: 'Art Craft', img: 'https://ibtekr.club/wp-content/uploads/t.webp', permalink: 'https://ibtekr.club/t', attrs: { colors: ['كحلي', 'فستقي'], size: ['كبير'] }, attrsOwn: { colors: ['Navy', 'Pistachio'], size: ['L'] } });
  assert.deepEqual(plain(p.colors), [{ hex: '#1F2A44', ar: 'كحلي', en: 'Navy' }, { hex: '#C39E57', ar: 'فستقي', en: 'Pistachio' }]); assert.deepEqual([p.id, p.woo, p.price, p.was, p.on, p.shape, plain(p.sizes)], ['r501', 501, 300, 400, false, 'full', ['كبير']]);
  const f = { ...plain({ ...p, row: undefined }), tpls: [] }; Object.assign(f, { shape: 'options' }); Object.assign(f.sides[0], { w: 280, h: 350 }); const r = plain(rowOf(p, f));
  assert.deepEqual([r.product_id, r.active, r.areas.length, r.areas[0].side], [501, false, 1, 'front']); assert.deepEqual(field(r, 'size').choices, [{ value: 'L', ar: 'كبير', en: 'L' }]); assert.deepEqual(r.opts, { color: '#1F2A44', size: 'L' });
});

// ---------------------------------------------------------------- what the customer is given
test('the page the team sees beside the settings is the page he is given: the same configuration as the server\'s, for each of the 33', async () => {
  const lib = plain(T.design_templates).filter((t) => !t.page).map((t) => ({ ...t, art: !!t.artwork, over: !!t.artwork_over, pinned: false, archived: false, at: '1' })), arts = plain(T.design_templates);
  const { A } = load({ responses: { 'rpc:design_setup': { data: { products: KEYS.map((k) => rowOfSeed(k)), templates: lib, occasions: T.design_occasions, fonts: T.design_fonts, rules: { mb: 20, warn: {} } }, error: null }, design_templates: (q) => ({ data: arts.filter((t) => q.find((c) => c.op === 'in').args[1].includes(t.id)), error: null }) } });
  assert.equal(await A.load(), 'ready'); assert.equal(A.G.products.length, 33);
  for (const p of A.G.products) {
    const row = p.row, ids = row.templates, f = { ...plain({ ...p, row: undefined }), tpls: ids.slice() }, on = ids.map((id) => A.G.T.find((t) => t.id === id)), got = plain(await A.config(p, f, on, A.G.rules, 'ar'));
    const its = configOf({ product: { id: p.woo, name: row.name, image_url: row.image, price: row.price }, areas: row.areas.map((a) => ({ ...a, id: a.side })), templates: ids.concat(row.drawn.map((t) => t.id)).map((id) => T.design_templates.find((t) => t.id === id)), fonts: T.design_fonts.map((x) => ({ ...x, url: null })), occasions: T.design_occasions, lang: 'ar', shape: row, rules: A.G.rules, limits: { photos: row.photos, maxBytes: 20 * 1048576, chars: row.letters, textPx: 200, safe: row.safe } }), want = plain(its), key = KEYS[p.woo - 7001];
    for (const c of [got, want]) for (const t of c.templates) t.art = t.art || null; // no drawing, however it is said
    for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], key + ' ' + k);
  }
});

// ---------------------------------------------------------------- the writes
test('a product saved: a picture of ours goes up once, the row names it, and the answer is the team\'s own words', async () => {
  const good = { responses: { 'rpc:design_product_save': { data: { ok: true, id: 'dp-9', active: true }, error: null }, 'rpc:design_setup': { data: {}, error: null } } }, x = load(good), [p, f] = opened(rowOfSeed('cush'));
  f.sides[0].pic = { url: PNG, w: 800, h: 600, box: [0, 0, 100, 100], face: null }; f.sides[0].at = [10, 20, 60, 24]; f.sides[0].set = true; x.window.IBPhoto.dark = async (u, at) => at[0] === 10; f.colors[0].url = PNG;
  assert.deepEqual(plain(await x.A.saveProduct(p, f)), { ok: true, id: 'dp-9', on: true }); assert.equal(x.up().length, 1, 'the same picture once');
  const row = x.wrote('design_product_save')[0].p, name = x.up()[0].args[0]; assert.match(name, /^products\/[0-9a-f-]{36}\.png$/); assert.equal(row.areas[0].pic, 'design-lib:' + name); assert.equal(row.areas[0].pic_dark, true, 'read where the print sits'); assert.equal(field(row, 'color').choices[0].pic, 'design-lib:' + name);
  assert.equal(f.sides[0].pic.src, undefined, 'the form itself is not touched');
  // the store's own picture is named by its address
  f.sides[0].pic = { url: 'https://ibtekr.club/wp-content/uploads/a.webp', src: 'https://ibtekr.club/wp-content/uploads/a.webp', w: 8, h: 6, box: [0, 0, 100, 100], face: null }; await x.A.saveProduct(p, f); assert.equal(x.wrote('design_product_save')[1].p.areas[0].pic, 'https://ibtekr.club/wp-content/uploads/a.webp');
  // what may go wrong, each in its own words
  const says = async (r, k = 'rpc:design_product_save') => { const y = load({ responses: { ...good.responses, [k]: r } }), g = opened(rowOfSeed('cush'))[1]; if (k !== 'rpc:design_product_save') g.sides[0].pic = { url: PNG, w: 8, h: 6, box: [0, 0, 100, 100], face: null }; const a = plain(await y.A.saveProduct(p, g)); assert.equal(a.ok, false); assert.equal(a.message, y.A.SAY[a.reason]); return a.reason; };
  assert.equal(await says({ data: { ok: false, reason: 'product' }, error: null }), 'product'); assert.equal(await says({ data: null, error: { code: '42501' } }), 'forbidden'); assert.equal(await says({ data: null, error: { message: 'down' } }), 'network'); assert.equal(await says({ data: null, error: { message: 'full' } }, 'storage:design-lib:upload'), 'upload');
});

test('a template saved: its own new drawing, no drawing, another template\'s, or its drawing over the photos instead of under them', async () => {
  const x = load({ responses: { 'rpc:design_template_save': { data: { ok: true, id: 't-1' }, error: null }, 'rpc:design_setup': { data: {}, error: null } } }), base = { name: 'قالب', en: '', occ: ['birthday'], products: ['dp-1'], on: true, pin: false }, save = async (more) => { await x.A.saveTemplate({ ...base, ...more }); return x.wrote('design_template_save').at(-1).p; };
  assert.deepEqual(await save({}), { name_ar: 'قالب', name_en: '', occasions: ['birthday'], products: ['dp-1'], on: true, pinned: false }); const doc = { w: 100, h: 80, bg: null, objs: [] };
  const own = await save({ id: 't-1', doc, art: { kind: 'new', data: PNG, w: 900, h: 700, over: true } }); assert.match(own.art.path, /^templates\/.+\.png$/); assert.deepEqual([own.id, own.art.w, own.art.h, own.art.over, own.doc], ['t-1', 900, 700, true, doc]);
  assert.deepEqual((await save({ id: 't-1', doc, art: { kind: 'none' } })).art, {}); assert.deepEqual((await save({ doc, art: { kind: 'same' }, base: 't-0' })).art, { from: 't-0' }); assert.deepEqual((await save({ id: 't-1', doc, art: { kind: 'same', over: false }, base: 't-1' })).art, { over: false }); assert.ok(!('art' in await save({ id: 't-1', doc, art: { kind: 'same' }, base: 't-1' })), 'its drawing left as it is');
});

test('the drawings come only for what is drawn: each once, and one that is not saved yet is the screen\'s own', async () => {
  const x = load({ responses: { design_templates: (q) => ({ data: q.find((c) => c.op === 'in').args[1].map((id) => ({ id, artwork: `<image href="design-lib:templates/${id}.webp"/>`, artwork_over: null })), error: null }) } }), t = (id, more) => ({ id, at: '1', art: true, over: false, ...more });
  const one = await x.A.drawings([t('a'), t('b', { art: false }), t('c', { own: { art: '<g/>', over: '' } })]); assert.deepEqual(plain([one.get('a').art, one.get('b').art, one.get('c').art]), [`<image href="${LIB}templates/a.webp"/>`, '', '<g/>']);
  await x.A.drawings([t('a'), t('d')]); assert.deepEqual(plain(x.stub.calls.filter((c) => c.op === 'in').map((c) => c.args[1])), [['a'], ['d']]); await x.A.drawings([t('a', { at: '2' })]); assert.equal(x.stub.calls.filter((c) => c.op === 'in').length, 3, 'drawn again after a change');
});

test('a font from Google or from a file is ours before the customer sees it, the occasions and the orders by their own calls, and the settings read again after a save', async () => {
  const x = load({ responses: { 'fn:design': (o) => (o.body.family === 'Nope' ? { data: null, error: { message: '404' } } : { data: { path: 'design-lib/fonts/changa.woff2', family: 'Changa', weight: 500 }, error: null }), 'rpc:design_font_add': { data: { ok: true, slug: 'f-7' }, error: null }, 'rpc:design_occasion_drop': { data: { ok: false, reason: 'used' }, error: null }, 'rpc:design_settings_save': { data: { ok: true, data: { mb: 30 } }, error: null }, 'rpc:design_setup': { data: {}, error: null } }, IBDesigns: { access: async () => { x.asked = (x.asked || 0) + 1; } } });
  assert.equal((await x.A.addFont({ family: 'changa', name: 'شنجا', weight: 400, latin: false, google: true })).ok, true); assert.deepEqual(x.wrote('design_font_add')[0].p, { name: 'شنجا', family: 'Changa', path: 'design-lib/fonts/changa.woff2', source: 'google', weight: 500, latin: false });
  assert.equal((await x.A.addFont({ family: 'Nope', google: true })).reason, 'google'); await x.A.addFont({ family: 'Mine', name: 'خطي', weight: 700, latin: true, bytes: new Uint8Array(4), ext: 'woff2' }); assert.match(x.wrote('design_font_add')[1].p.path, /^design-lib\/fonts\/.+\.woff2$/); assert.equal(x.wrote('design_font_add')[1].p.source, 'file');
  await x.A.saveOccasion({ ar: 'عيد', en: 'Eid', from: '2027-03-01', to: '' }); assert.deepEqual(x.wrote('design_occasion_save')[0].p, { name_ar: 'عيد', name_en: 'Eid', starts_on: '2027-03-01', ends_on: null }); assert.equal((await x.A.dropOccasion('eid')).message, x.A.SAY.used); await x.A.order('fonts', ['b', 'a']); assert.deepEqual(x.wrote('design_library_order')[0], { p_what: 'fonts', p_ids: ['b', 'a'] });
  const reads = () => x.wrote('design_setup').length, was = reads(); assert.deepEqual(plain(await x.A.saveSettings({ mb: 30 })), { ok: true, data: { mb: 30 } }); assert.equal(reads(), was + 1); assert.equal(x.asked, 1);
});

test('the read: refused or down it is an error on the page, and what is on the screen stays when a later one fails', async () => {
  let down = false; const x = load({ responses: { 'rpc:design_setup': () => (down ? { data: null, error: { message: 'down' } } : { data: { products: [rowOfSeed('mug')], templates: [], occasions: [], fonts: [], rules: {} }, error: null }) } });
  assert.deepEqual(await Promise.all([x.A.load(), x.A.load()]), ['ready', 'ready']); assert.equal(x.wrote('design_setup').length, 1, 'two at once ask once'); down = true; assert.equal(await x.A.load(), 'ready'); assert.equal(x.A.G.products.length, 1); assert.ok(x.heard.includes('ib:design-setup'));
  assert.equal(await load({ responses: { 'rpc:design_setup': { data: null, error: { code: '42501' } } } }).A.load(), 'error');
});
