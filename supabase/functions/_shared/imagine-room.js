// «تخيّل» — the room image made by the AI tool the editors chose (settings «imagine».ai = { tool, model } — decision 8; the button in the
// look's editor, decision 12 — Safwat 23 Dec «ابدأ زرار التوليد»). Pure: what the request may carry, the prompt, the size, the path, the
// pick. The tool, its price and its cap are ai-images' (the campaign's own paths — imagine_quote / imagine_room / imagine_fetch).
import { catsOf, dimsOf } from './imagine.js';

const KEY = /^[a-z0-9_-]{1,30}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const ROOM_SIZE = '1600x1200'; // the look's picture is 4:3 on the customer's page (.im-scene)
export const ROOM_W = 1600;
export const ROOM_H = 1200;
export const NOTES_MAX = 500;
export const MAX_PIECES = 5;
export const ROOM_PATH = /^looks\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(-l)?\.(png|jpg|webp)$/; // as the tool made it, or the page's light copy of it (decision 24)
export const roomPathOk = (p) => typeof p === 'string' && ROOM_PATH.test(p);
export const roomPath = (id, ext) => (UUID.test(String(id)) ? 'looks/' + id + '.' + (['png', 'jpg', 'webp'].includes(ext) ? ext : 'png') : null);
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const listOf = (cfg, kind) => (isObj(cfg) && Array.isArray(cfg[kind]) ? cfg[kind] : []);
const entryOf = (cfg, kind, v) => listOf(cfg, kind).find((x) => isObj(x) && x.v === v) || null;
const word = (x) => String((x && (x.en || x.ar)) || '').replace(/[<>]/g, '').trim();

/** The page's own number for one picture (decision 24) — a uuid: a reply that never came, or a page closed half way, is asked for again by
 *  it, and the same number never starts a second paid picture. */
export const roomKeyOk = (k) => typeof k === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(k);

/** What a room request may carry: its room (one of the list), its styles and colors (of the lists), the editor's notes (≤ 500, no
 *  <>), up to 5 of the site's products (their photos the references), and an existing look picture of the bucket as the base. */
export function parseRoomGen(args, cfg) {
  const a = isObj(args) ? args : {};
  const room = typeof a.room === 'string' ? a.room : '';
  if (!KEY.test(room) || !entryOf(cfg, 'rooms', room)) return { error: 'bad_request', field: 'room' };
  const pickList = (kind, field) => {
    const v = a[field] == null ? [] : a[field];
    if (!Array.isArray(v) || v.length > 10 || v.some((x) => typeof x !== 'string' || !KEY.test(x) || !entryOf(cfg, kind, x))) return null;
    return [...new Set(v)];
  };
  const styles = pickList('styles', 'styles'); if (!styles) return { error: 'bad_request', field: 'styles' };
  const colors = pickList('colors', 'colors'); if (!colors) return { error: 'bad_request', field: 'colors' };
  const notes = a.notes == null ? '' : a.notes;
  if (typeof notes !== 'string' || notes.length > NOTES_MAX || /[<>]/.test(notes)) return { error: 'bad_request', field: 'notes' };
  const items = a.items == null ? [] : a.items;
  if (!Array.isArray(items) || items.length > MAX_PIECES || items.some((x) => !Number.isInteger(x) || x <= 0)) return { error: 'bad_request', field: 'items' };
  const ref = a.ref == null || a.ref === '' ? null : a.ref;
  if (ref != null && !roomPathOk(ref)) return { error: 'bad_request', field: 'ref' };
  const key = a.key == null || a.key === '' ? null : a.key; // decision 24: the page's own number for this picture (its file is looks/<key>.…)
  if (key != null && !roomKeyOk(key)) return { error: 'bad_request', field: 'key' };
  // the look's count of each piece (plan 2026-12-26): optional and beside `items` — a page that does not send it (or an old server that does
  // not read it) works as before; a piece it does not name is one
  const pieces = a.pieces == null ? [] : a.pieces;
  if (!Array.isArray(pieces) || pieces.length > MAX_PIECES || pieces.some((x) => !isObj(x) || !Number.isInteger(x.id) || x.id <= 0 || !Number.isInteger(x.qty) || x.qty < 1 || x.qty > 9)) return { error: 'bad_request', field: 'pieces' };
  const ids = [...new Set(items)]; const qty = {};
  for (const x of pieces) if (ids.includes(x.id)) qty[x.id] = x.qty;
  return { req: { room, styles, colors, notes: notes.trim(), items: ids, ref, key, qty } };
}

/** The tool and model to make it with — the editors' choice, its model of the catalog (IBImageTools); the Space has no request path. */
export function roomPick(ai, IT) {
  const tool = isObj(ai) && typeof ai.tool === 'string' ? ai.tool : '';
  if (!tool || !IT.tool(tool)) return { error: 'no_tool' };
  if (tool === 'space') return { error: 'space' };
  const want = isObj(ai) && typeof ai.model === 'string' ? ai.model : '';
  const mo = IT.modelsOf(tool).find((x) => x.id === want);
  if (!mo) return { error: 'model_gone', tool };
  return { pick: { tool, model: mo.id, res: IT.resOf(tool, mo.id, '2k'), type: 'ref' } };
}

/** The prompt: a realistic interior photo of the room in its style and colors, the pieces (the reference photos) placed in it, the base
 *  picture kept when there is one, and the editor's notes last. No words in the image, no people. */
export function roomPrompt(q, cfg, pieces, base, list = []) {
  const room = word(entryOf(cfg, 'rooms', q.room)) || 'living room';
  const styles = q.styles.map((v) => word(entryOf(cfg, 'styles', v))).filter(Boolean);
  const colors = q.colors.map((v) => { const c = entryOf(cfg, 'colors', v); const sw = c && Array.isArray(c.sw) ? c.sw.filter((x) => /^#[0-9A-Fa-f]{6}$/.test(x)) : []; return [word(c), sw.join(' ')].filter(Boolean).join(' '); }).filter(Boolean);
  const parts = ['A photorealistic interior photograph of a ' + room + (styles.length ? ' in a ' + styles.join(' and ') + ' style' : '') + '.'];
  if (colors.length) parts.push('Color palette: ' + colors.join('; ') + '.');
  if (base) parts.push('The first reference image is the room itself: keep its walls, floor, windows, light and camera angle, and change only what is asked here.');
  if (pieces > 0) parts.push('The ' + (base ? 'other ' : '') + 'reference image' + (pieces > 1 ? 's are' : ' is') + ' the furniture piece' + (pieces > 1 ? 's' : '') + ' to place in the room: show ' + (pieces > 1 ? 'each one' : 'it') + ' exactly as it is — its shape, material and color — fully visible, at a believable scale, not hidden behind anything.');
  const lines = roomLines(list, base);
  if (lines) parts.push(lines);
  parts.push('A wide shot from a distance so the whole room and every piece are seen, natural daylight, soft shadows, a calm uncluttered composition, landscape 4:3.');
  parts.push('No people, no words, no letters, no logos, no watermark, no frame.');
  if (q.notes) parts.push('The editor asks: ' + q.notes.replace(/\s+/g, ' '));
  return parts.join(' ');
}

// ---------------------------------------------------------------- the customer's own picture (part two — decisions 15 and 33)
// «شوف تصميمك صورة حقيقية» (the whole room) and «جرّب القطعة في أوضتك» (one piece in the shopper's own photo): one realistic picture made by the
// tool the admin chose for shoppers (settings «imagine».shop_ai — SHOP_TOOLS only), under the team's weekly limit (imagine_room_take) and a
// number for each visitor in an hour (shop_each). Everything the prompt says is built here from checked values and the store's own rows —
// nothing the shopper typed reaches the model. The room photo is a reference for this one request only: the tools of SHOP_TOOLS take it inside
// the request and answer in it (Magnific / Higgsfield would keep an upload in the account); it is never stored, never logged, and the picture
// made is in the bucket only between the tool and the answer (shop/<uuid>.<ext>, read back and removed in the same call).
export const SHOP_TOOLS = ['openai', 'gemini', 'cloudflare']; // Cloudflare since decision 37: free up to its day's share, and it keeps nothing either
export const SHOP_EACH = 4; // pictures one visitor may ask for in an hour, when the admin said nothing
export const SHOP_DAY = 3; // … and three hours' worth in a day: asking every hour, one address would take the week's number from everyone (security review)
export const shopEach = (cfg) => { const n = Number(isObj(cfg) ? cfg.shop_each : NaN); return Number.isInteger(n) && n >= 1 && n <= 20 ? n : SHOP_EACH; };
/** What one visitor has had today: rows = his hours of the day ({ n } asks — the ones past the hour's number were refused, not made). */
export const shopToday = (rows, each) => (Array.isArray(rows) ? rows : []).reduce((t, r) => t + Math.min(each, Math.max(0, Number(r && r.n) || 0)), 0);
/** The shoppers' tool: the admin's choice (shop_ai) from the three that keep nothing, with a model that takes photos (one of words only would
 *  make a room with none of our pieces in it) — the team's own `ai` is never used for a visitor. */
export function shopPick(cfg, IT) {
  const ai = isObj(cfg) ? cfg.shop_ai : null; if (!isObj(ai) || !SHOP_TOOLS.includes(ai.tool)) return { error: 'no_tool' };
  const r = roomPick(ai, IT); if (!r.pick) return r;
  return Number(IT.modelsOf(r.pick.tool).find((x) => x.id === r.pick.model).refs) > 0 ? r : { error: 'no_refs' };
}
export const PHOTO_MAX = 3 * 1024 * 1024;
export const SHOP_PATH = /^shop\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;
export const shopPathOk = (p) => typeof p === 'string' && SHOP_PATH.test(p);
export const shopPath = (id, ext) => (UUID.test(String(id)) ? 'shop/' + id + '.' + (['png', 'jpg', 'webp'].includes(ext) ? ext : 'png') : null);
const HEX = /^#[0-9A-Fa-f]{6}$/;
const b64bytes = (s) => { try { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; } catch (e) { return null; } };
/** The photo's type from its first bytes (JPEG · PNG · WebP), never from what the page says. */
export function photoMime(b) {
  if (!b || b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
/** What the shopper's request may carry: the room (of the list — one piece in the shopper's own photo needs none: the room is in the
 *  picture), one style (of the list), up to 5 palette colours (#RRGGBB), up to 5 of the site's products, the room's size in metres (1.5–15),
 *  where the one piece goes and how wide it is there (0–100 %, 5–95 %), the room photo (a data URL, ≤ 3 MB) and its shape. */
export function parseShopGen(args, cfg) {
  const a = isObj(args) ? args : {};
  const alone = a.photo != null && a.photo !== '' && Array.isArray(a.items) && a.items.length === 1;
  const room = alone && (a.room == null || a.room === '') ? null : typeof a.room === 'string' ? a.room : '';
  if (room !== null && (!KEY.test(room) || !entryOf(cfg, 'rooms', room))) return { error: 'bad_request', field: 'room' };
  const style = a.style == null || a.style === '' ? null : a.style;
  if (style !== null && (typeof style !== 'string' || !KEY.test(style) || !entryOf(cfg, 'styles', style))) return { error: 'bad_request', field: 'style' };
  const palette = a.palette == null ? [] : a.palette;
  if (!Array.isArray(palette) || palette.length > 5 || palette.some((x) => typeof x !== 'string' || !HEX.test(x))) return { error: 'bad_request', field: 'palette' };
  const items = a.items == null ? [] : a.items;
  if (!Array.isArray(items) || !items.length || items.length > MAX_PIECES || items.some((x) => !Number.isInteger(x) || x <= 0)) return { error: 'bad_request', field: 'items' };
  const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 10) / 10 : undefined);
  let size = null;
  if (a.size != null) { const L = num(isObj(a.size) ? a.size.L : null, 1.5, 15), W = num(isObj(a.size) ? a.size.W : null, 1.5, 15); if (L === undefined || W === undefined) return { error: 'bad_request', field: 'size' }; size = { L, W }; }
  let spot = null;
  if (a.spot != null) {
    const s = isObj(a.spot) ? a.spot : {}, x = num(s.x, 0, 100), y = num(s.y, 0, 100), w = s.w == null ? null : num(s.w, 5, 95);
    if (x === undefined || y === undefined || w === undefined) return { error: 'bad_request', field: 'spot' }; spot = { x, y, w };
  }
  const shape = a.shape == null ? 'wide' : a.shape; if (!SHOP_SHAPE[shape]) return { error: 'bad_request', field: 'shape' };
  let photo = null;
  if (a.photo != null && a.photo !== '') {
    const m = typeof a.photo === 'string' ? /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(a.photo) : null;
    if (!m || m[1].length > Math.ceil(PHOTO_MAX / 3) * 4 + 4) return { error: 'bad_request', field: 'photo' };
    const bytes = b64bytes(m[1]); const mime = photoMime(bytes);
    if (!bytes || !mime || bytes.length > PHOTO_MAX) return { error: 'bad_request', field: 'photo' };
    photo = { bytes, mime };
  }
  return { req: { room, style, palette: [...new Set(palette)], items: [...new Set(items)], size, spot, shape: photo ? shape : 'wide' }, photo };
}
/** The picture's size: the photo's own shape (the page cut it to one of these), so «قبل» lies exactly over «بعد»; wide without one. */
export const SHOP_SHAPE = Object.freeze({ wide: { w: ROOM_W, h: ROOM_H }, tall: { w: ROOM_H, h: ROOM_W }, square: { w: 1200, h: 1200 } });
// Cloudflare's free day is counted in megapixels: the same three shapes, one megapixel at most (decision 37 — half as many pictures again a day)
const CF_SHAPE = Object.freeze({ wide: { w: 1152, h: 864 }, tall: { w: 864, h: 1152 }, square: { w: 1024, h: 1024 } });
export const shopSize = (tool, shape) => (tool === 'cloudflare' ? CF_SHAPE : SHOP_SHAPE)[shape];

// Where a piece stands, from its place in the store's tree — the same category numbers the page's own engine reads (CH · WALLDEC · WL · RUG ·
// MAT · CUSH · LS · OBJ in app/js/pages/imagine/app.js; tests/functions/imagine-room.test.mjs compares the two); the first that fits, else the floor
export const PLACES = Object.freeze({
  ceiling: [4106, 4105, 4665],
  wall: [3621, 4049, 3856, 3623, 3624, 3622, 3620, 3744, 5305, 4762, 3666, 4062, 4282, 4296, 4748, 4750],
  rug: [4041, 4043, 4042, 4742, 3855, 3853, 4038, 4040],
  cushion: [5307, 5309, 5311, 5313],
  table: [4744],
  object: [4293, 4292, 240, 270, 239],
});
const SAY = {
  ceiling: 'hanging from the ceiling, its cord or chain reaching up to it', wall: 'fixed flat to the wall', rug: 'lying flat on the floor in the perspective of the room, under the furniture that stands there',
  cushion: 'resting on the sofa, chair or bed', table: 'standing on a table or another surface', object: 'standing on a surface — a table, a shelf or the floor', floor: 'standing on the floor',
};
export function placeOf(catIds, cats) {
  const up = new Set(); for (const c of catsOf(catIds, cats)) for (let x = c; cats.has(x) && !up.has(x); x = Number(cats.get(x).parent_id) || 0) up.add(x);
  return Object.keys(PLACES).find((k) => PLACES[k].some((c) => up.has(c))) || 'floor';
}
/** A product row → what the prompt says of it: its English name (letters and digits only, else its category's), where it stands, its real size. */
export function pieceOf(p, cats) {
  const clean = (x) => String(x || '').replace(/&amp;/g, '&').replace(/[^A-Za-z0-9 ,&'()/-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
  const cat = cats.get(catsOf(p.category_ids, cats)[0]), name = clean(p.name), d = dimsOf(isObj(p.attrs) ? p.attrs.size : null);
  return { id: Number(p.id), name: (/[A-Za-z]{3}/.test(name) ? name : clean(cat && cat.name)) || 'home piece', place: placeOf(p.category_ids, cats), dims: d };
}
const sizeSay = (d) => (d.d ? `${d.w} × ${d.d} × ${d.h} cm (width × depth × height)` : `${d.w} × ${d.h} cm (width × height)`);
const EXACT = (many) => `Show ${many ? 'each product' : 'the product'} exactly as it is in its photo — the same shape, proportions, parts, material and colours, whole and in clear view. Do not redesign ${many ? 'any of them' : 'it'}, do not add another one, and leave out whatever else is in the product photo${many ? 's' : ''}.`;
const CLEAN = 'No people, no words, no letters, no logos, no watermark, no frame, no collage.';
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']; // an image by its word, never its number: Cloudflare's model counts them from 0
/** The shopper's prompt. list = the pieces whose photos go with it (pieceOf), in the order of the images; base = the shopper's own photo is the
 *  first image. One piece in that photo = an edit that touches nothing else; a design in it = the room kept, the pieces in; no photo = a room of
 *  its own in the style, the palette and the size. Built from the checked values only. */
export function shopPrompt(q, cfg, list, base) {
  const many = list.length > 1, spot = q.spot && list.length === 1 ? `Its centre is about ${Math.round(q.spot.x)}% from the left edge and ${Math.round(q.spot.y)}% from the top edge of the picture${q.spot.w ? `, and it is about ${Math.round(q.spot.w)}% of the picture's width` : ''}.` : '';
  const pal = q.palette.length ? 'Colour palette of the room: ' + q.palette.join(' ') + '.' : '';
  if (base && list.length === 1) {
    const p = list[0];
    return ['Edit the first image: it is a photo of a real room, taken by the person who lives in it. The second image is a product photo.',
      `Add the product of the second image (${p.name}) to the room, once, ${SAY[p.place]}.`, spot,
      p.dims ? `Its real size is ${sizeSay(p.dims)}: keep it in scale with the walls, the door and the furniture around it, in the perspective of the room${q.spot && q.spot.w ? ' — where that and its share of the picture differ, the real size is the one to follow' : ''}.` : 'Keep it at a believable scale, in the perspective of the room.',
      EXACT(false), 'If a piece of the same kind already stands on that spot, this one takes its place; nothing else moves.',
      'Keep the rest of the first image exactly as it is: the same walls, floor, windows, furniture, objects, camera angle, framing, light and colours.',
      'Light the piece like the room: the same direction and warmth of light, a soft shadow where it touches, the same sharpness as the photo.',
      'The result is one photograph with the framing of the first image.', CLEAN].filter(Boolean).join(' ');
  }
  const pieces = list.map((p, i) => `the ${NTH[i + (base ? 1 : 0)]} image: ${p.name}, ${SAY[p.place]}${p.dims ? ', ' + sizeSay(p.dims) : ''}`).join('; ');
  const room = (word(entryOf(cfg, 'rooms', q.room)) || 'living room').toLowerCase(), style = q.style ? word(entryOf(cfg, 'styles', q.style)).toLowerCase() : '';
  const head = base
    ? ['Edit the first image: it is a photo of a real room, taken by the person who lives in it. The other images are product photos.', `Furnish this ${room}${style ? ` in a ${style} style` : ''} with those products and only them — ${pieces}.`,
      'Keep the room itself as it is: the same walls, floor, ceiling, windows, doors, camera angle, framing and daylight. Furniture that is in their way gives them its place.']
    : [`A photorealistic interior photograph of a ${room}${style ? ` in a ${style} style` : ''}${q.size ? `, about ${q.size.L} by ${q.size.W} metres` : ''}.`, ...(list.length ? [`It is furnished with the product${many ? 's of the images and only them' : ' of the image'} — ${pieces}.`] : [])];
  return [...head, spot, ...(list.length ? [EXACT(many), 'Everything is at its true scale for the room, with space to walk between the pieces.'] : []), base ? '' : pal, // the shopper's walls keep their colours
    base ? 'Light the pieces like the room, with soft shadows where they touch. The result is one photograph with the framing of the first image.' : 'A wide shot from a distance so the whole room and every piece are seen, natural daylight, soft shadows, a calm uncluttered composition, landscape 4:3.', CLEAN].filter(Boolean).join(' ');
}

// ---------------------------------------------------------------- the team's room: each piece's size, count and colour (plan 2026-12-26)
// Nothing missing ever refuses a picture: a piece with no size is «at a believable scale», with many colours (or none) its photo says it,
// a piece the tool has no reference room for is described in words only. No excluded words — a sofa is never kept out by an armchair.
const NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** The product's one colour (attrs.colors), in plain letters — many colours or none = null (decision 1: its photo is the reference). */
export function colourOf(p) {
  const list = isObj(p) && isObj(p.attrs) && Array.isArray(p.attrs.colors) ? p.attrs.colors : [];
  const clean = [...new Set(list.map((x) => String(x || '').replace(/[^A-Za-z -]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()).filter((x) => /[a-z]{3}/.test(x)))];
  return clean.length === 1 ? clean[0].slice(0, 30) : null;
}
/** The pieces in the order of the references: pieceOf + the look's count + its one colour + whether its photo goes with the request. */
export function roomPieces(ids, rows, cats, qty, withPhoto) {
  const byId = new Map((Array.isArray(rows) ? rows : []).filter(isObj).map((p) => [Number(p.id), p]));
  return ids.filter((id) => byId.has(id)).map((id) => {
    const p = byId.get(id); const n = isObj(qty) && Number.isInteger(qty[id]) ? qty[id] : 1;
    return { ...pieceOf(p, cats), qty: Math.min(9, Math.max(1, n)), color: colourOf(p), photo: !!(withPhoto && withPhoto.has(id)) };
  });
}
const PLACE_SAY = { ceiling: 'hanging from the ceiling', wall: 'on the wall', rug: 'on the floor', cushion: 'on the seating', table: 'on a surface', object: 'on a surface', floor: 'on the floor' };
/** One line for each piece: the reference image it is (or «no reference image»), its count, colour, real size and place. */
export function roomLines(list, base) {
  if (!Array.isArray(list) || !list.length) return '';
  let img = base ? 1 : 0;
  const each = list.map((p) => {
    const who = p.photo ? 'image ' + (++img) : 'no reference image — follow the words';
    const count = p.qty > 1 ? NUM[p.qty] + ' identical ' : 'one ';
    return `${who}: ${count}${p.name}${p.color ? ', ' + p.color : ''}${p.dims ? ', ' + sizeSay(p.dims) + ' each' : ''}, ${PLACE_SAY[p.place] || PLACE_SAY.floor}`;
  });
  return 'The pieces — ' + each.join('; ') + '. Keep every piece at its true size against the room and the other pieces; show exactly that many of each, no more and no fewer; a piece with no size is at a believable scale.';
}
