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
export const ROOM_PATH = /^looks\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;
export const roomPathOk = (p) => typeof p === 'string' && ROOM_PATH.test(p);
export const roomPath = (id, ext) => (UUID.test(String(id)) ? 'looks/' + id + '.' + (['png', 'jpg', 'webp'].includes(ext) ? ext : 'png') : null);
const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const listOf = (cfg, kind) => (isObj(cfg) && Array.isArray(cfg[kind]) ? cfg[kind] : []);
const entryOf = (cfg, kind, v) => listOf(cfg, kind).find((x) => isObj(x) && x.v === v) || null;
const word = (x) => String((x && (x.en || x.ar)) || '').replace(/[<>]/g, '').trim();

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
  return { req: { room, styles, colors, notes: notes.trim(), items: [...new Set(items)], ref } };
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
