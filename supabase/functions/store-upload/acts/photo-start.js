// photo_start — SF-020 · a photo the customer is about to upload (contract §3.2, §3.3, G14). The product must really
// have a photos field with this name, the type and the size must be the three and the fifteen megabytes, and the answer
// is one link that works once — with the path chosen here, never by the browser.
import { allowedOf, degreesFor } from '../../_shared/store-limits.js';
import { extOf } from '../../_shared/design-image.js';
import { hashOf, tokenOf } from '../../_shared/store-code.js';

/** The three types a photo may be, and the fifteen megabytes the bucket itself holds. */
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MOST_BYTES = 15728640;

/** What came in, as the act reads it: the product, the field, the type and the size. */
function askOf(body) {
  const product = Number(body.product);
  const field = String(body.field == null ? '' : body.field).trim().slice(0, 40);
  const type = String(body.type == null ? '' : body.type).trim().toLowerCase();
  const bytes = Number(body.bytes);
  // `wrong` is the field that stopped it, and `field` is the product's own field's name: two different things
  if (!Number.isSafeInteger(product) || product <= 0) return { wrong: 'product' };
  if (!field) return { wrong: 'field' };
  if (!TYPES.includes(type)) return { wrong: 'type' };
  if (!Number.isSafeInteger(bytes) || bytes <= 0) return { wrong: 'bytes' };
  if (bytes > MOST_BYTES) return { wrong: 'bytes', big: true };
  return { product, field, type, bytes };
}

/** The refusal of a body the shop cannot take: the type first, then the size, then whatever was wrong. */
function refusedOf(ask) {
  if (ask.wrong === 'type') return { status: 415, error: 'type' };
  if (!ask.wrong) return null;
  return ask.big ? { status: 413, error: 'too_big' } : { status: 400, error: 'bad_request', field: ask.wrong };
}

/** The refusal of a counter that said no: a person over their own limit, or the tag over its window. */
function tooManyOf(limits) {
  if (limits.ok) return null;
  if (limits.why === 'human') return { status: 403, error: 'human' };
  return { status: 429, error: 'too_many', wait: limits.wait };
}

/** What a photo's claim is checked against: the browser's own id, which sign-in never changes; the address only for a
 *  request that carried no cookie at all. */
export async function tagOf(request) {
  const device = request.device || '';
  return device ? 'device:' + await hashOf(device) : 'device:' + (request.ip || '-');
}

/** The answer of one `photo_start`: `{ ok, id, token, url }`, or the word that stopped it. */
export async function photoStartAct(request, deps) {
  const body = request.body || {};
  const ask = askOf(body);
  const refused = refusedOf(ask);
  if (refused) return refused;
  const limits = await allowedOf('photo_start', degreesFor({ ip: deps.ip, human: body.human }), deps.take);
  const tooMany = tooManyOf(limits);
  if (tooMany) return tooMany;
  // a product that has no photos field with this name is not a reason to store anything of ours
  const has = await deps.db.rpc('shop_photo_field_ok', { p_product: ask.product, p_field: ask.field });
  if (has !== true) return { status: 400, error: 'bad_request', field: 'field' };
  const token = tokenOf();
  const made = await deps.db.rpc('shop_upload_new', {
    p: {
      token_hash: await hashOf(token),
      id: crypto.randomUUID(),
      ext: extOf(ask.type),
      product: ask.product,
      field: ask.field,
      mime: ask.type,
      bytes: ask.bytes,
      tag: await tagOf(request),
    },
  });
  if (!made || !made.id) return { status: 503, error: 'busy' };
  const url = await deps.signUpload(String(made.path));
  if (!url) return { status: 503, error: 'busy' };
  // the token goes back once, and it is in no table: the row keeps its hash
  return { status: 200, body: { ok: true, id: made.id, token, url } };
}
