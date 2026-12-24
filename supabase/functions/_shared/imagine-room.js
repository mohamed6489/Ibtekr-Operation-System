// «تخيّل» — the room image made by the AI tool the editors chose (settings «imagine».ai = { tool, model } — decision 8; the button in the
// look's editor, decision 12 — Safwat 23 Dec «ابدأ زرار التوليد»). Pure: what the request may carry, the prompt, the size, the path, the
// pick. The tool, its price and its cap are ai-images' (the campaign's own paths — imagine_quote / imagine_room / imagine_fetch).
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
  return { req: { room, styles, colors, notes: notes.trim(), items: [...new Set(items)], ref, key } };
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
export function roomPrompt(q, cfg, pieces, base) {
  const room = word(entryOf(cfg, 'rooms', q.room)) || 'living room';
  const styles = q.styles.map((v) => word(entryOf(cfg, 'styles', v))).filter(Boolean);
  const colors = q.colors.map((v) => { const c = entryOf(cfg, 'colors', v); const sw = c && Array.isArray(c.sw) ? c.sw.filter((x) => /^#[0-9A-Fa-f]{6}$/.test(x)) : []; return [word(c), sw.join(' ')].filter(Boolean).join(' '); }).filter(Boolean);
  const parts = ['A photorealistic interior photograph of a ' + room + (styles.length ? ' in a ' + styles.join(' and ') + ' style' : '') + '.'];
  if (colors.length) parts.push('Color palette: ' + colors.join('; ') + '.');
  if (base) parts.push('The first reference image is the room itself: keep its walls, floor, windows, light and camera angle, and change only what is asked here.');
  if (pieces > 0) parts.push('The ' + (base ? 'other ' : '') + 'reference image' + (pieces > 1 ? 's are' : ' is') + ' the furniture piece' + (pieces > 1 ? 's' : '') + ' to place in the room: show ' + (pieces > 1 ? 'each one' : 'it') + ' exactly as it is — its shape, material and color — fully visible, at a believable scale, not hidden behind anything.');
  parts.push('A wide shot from a distance so the whole room and every piece are seen, natural daylight, soft shadows, a calm uncluttered composition, landscape 4:3.');
  parts.push('No people, no words, no letters, no logos, no watermark, no frame.');
  if (q.notes) parts.push('The editor asks: ' + q.notes.replace(/\s+/g, ' '));
  return parts.join(' ');
}

// ---------------------------------------------------------------- the customer's own room (part two — decision 15, phase 8)
// «فرّش أوضتك» / «قطعة لأوضة عندي» on the public page: one realistic picture of the shopper's design, made by the same tool, under the
// team's weekly limit (imagine_room_take). Everything the prompt says is built here from checked values — nothing the shopper typed reaches
// the model. The shopper's room photo (optional) is a reference for this one request only, and only for a tool that takes references inline
// (OpenAI / Gemini — ai-images PHOTO_TOOLS; Magnific / Higgsfield would keep an upload in the account): never stored, never logged; the picture made
// is kept in the bucket only between the tool and the answer (shop/<uuid>.<ext>, read back and removed in the same call).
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
/** What the shopper's request may carry: the room (of the list), one style (of the list), up to 5 palette colours (#RRGGBB), up to 5 of
 *  the site's products, the room's size in metres (1.5–15), where the one piece goes (0–100 %), and the room photo (a data URL, ≤ 3 MB). */
export function parseShopGen(args, cfg) {
  const a = isObj(args) ? args : {};
  const room = typeof a.room === 'string' ? a.room : '';
  if (!KEY.test(room) || !entryOf(cfg, 'rooms', room)) return { error: 'bad_request', field: 'room' };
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
  if (a.spot != null) { const x = num(isObj(a.spot) ? a.spot.x : null, 0, 100), y = num(isObj(a.spot) ? a.spot.y : null, 0, 100); if (x === undefined || y === undefined) return { error: 'bad_request', field: 'spot' }; spot = { x, y }; }
  let photo = null;
  if (a.photo != null && a.photo !== '') {
    const m = typeof a.photo === 'string' ? /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(a.photo) : null;
    if (!m || m[1].length > Math.ceil(PHOTO_MAX / 3) * 4 + 4) return { error: 'bad_request', field: 'photo' };
    const bytes = b64bytes(m[1]); const mime = photoMime(bytes);
    if (!bytes || !mime || bytes.length > PHOTO_MAX) return { error: 'bad_request', field: 'photo' };
    photo = { bytes, mime };
  }
  return { req: { room, style, palette: [...new Set(palette)], items: [...new Set(items)], size, spot }, photo };
}
/** The shopper's prompt: the room in its style, its palette and size, the pieces, and — for one piece — where it stands; the shopper's
 *  photo kept as the room when there is one. Built from the checked values only. */
export function shopPrompt(q, cfg, pieces, base) {
  const parts = [roomPrompt({ room: q.room, styles: q.style ? [q.style] : [], colors: [], notes: '', items: q.items }, cfg, pieces, base)];
  if (q.palette.length) parts.push('Colour palette of the room: ' + q.palette.join(' ') + '.');
  if (q.size && !base) parts.push('The room is about ' + q.size.L + ' by ' + q.size.W + ' metres; keep the furniture at a true scale for it.');
  if (q.spot && pieces === 1) parts.push('Place the piece at about ' + Math.round(q.spot.x) + '% from the left and ' + Math.round(q.spot.y) + '% from the top of the picture.');
  return parts.join(' ');
}
