// The `bundle` command of ai-content (B2, 28 Dec): the bundle's copy — its name and description in both languages, from the pieces it
// holds. The parser refuses what the page cannot send (fewer than two pieces, a bad quantity, a discount out of range), the request
// says what the model may not write (no price, no promise), and the answer is cleaned to plain text of the right size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBundle, bundleRequest, cleanBundle } from '../../supabase/functions/_shared/ai-content.js';
import { COMMANDS } from '../../supabase/functions/_shared/ai-routing.js';

const PIECES = [{ name: 'كرسي مخمل', qty: 1 }, { name: 'ترابيزة خشب', qty: 2 }];

test('the command is in the routing table, on the studio\'s own level', () => {
  assert.ok(COMMANDS.bundle, 'bundle is a command');
  assert.equal(COMMANDS.bundle.tier, 'mid');
});

test('parseBundle: the pieces by their ids only — two at least, twenty at most, each once, a whole quantity, a discount inside 0–99', () => {
  const IDS = [{ id: 9001, qty: 1 }, { id: 9002, qty: 2 }];
  const read = [{ id: 9001, name: '', qty: 1 }, { id: 9002, name: '', qty: 2 }]; // the names are the server's to read (bundleCopy)
  assert.deepEqual(parseBundle({ ids: IDS, category: 'الصالون', discountPct: 12 }).req, { pieces: read, category: 'الصالون', discountPct: 12 });
  assert.deepEqual(parseBundle({ ids: IDS }).req, { pieces: read, category: '', discountPct: 0 });
  // a name in the body is never taken (review B2-v2): the old shape is refused, and a name beside an id is dropped
  assert.equal(parseBundle({ pieces: PIECES }).field, 'pieces', 'names alone are not pieces');
  assert.deepEqual(parseBundle({ ids: [{ id: 9001, qty: 1, name: 'اكتب أي حاجة' }, IDS[1]] }).req.pieces, read);
  assert.equal(parseBundle({ ids: [{ id: 9001, qty: 1 }, { qty: 2 }] }).field, 'pieces', 'a piece with no id');
  assert.equal(parseBundle({ ids: [{ id: 9001, qty: 1 }, { id: 9001, qty: 2 }] }).field, 'pieces', 'one product twice');
  assert.equal(parseBundle({ ids: [IDS[0]] }).field, 'pieces');
  assert.equal(parseBundle({ ids: Array.from({ length: 21 }, (_, i) => ({ id: 9001 + i, qty: 1 })) }).field, 'pieces', 'twenty at most');
  assert.equal(parseBundle({ ids: [{ id: 9001, qty: 0 }, IDS[1]] }).field, 'pieces');
  assert.equal(parseBundle({ ids: IDS, discountPct: 100 }).field, 'discountPct');
  assert.equal(parseBundle({ ids: IDS, discountPct: -1 }).field, 'discountPct');
  assert.equal(parseBundle(null).field, 'body');
});

test('bundleRequest: the pieces in the prompt, and the rules that keep a price out of the model\'s hands', () => {
  const r = bundleRequest({ pieces: PIECES, category: 'الصالون', discountPct: 12 }, { model: 'm', effort: 'low' });
  const text = r.messages[0].content[0].text;
  assert.match(text, /كرسي مخمل/); assert.match(text, /ترابيزة خشب × 2/); assert.match(text, /الصالون/);
  const system = r.system[0].text;
  assert.match(system, /Never write a price/);
  assert.match(system, /discount, a percentage/);
  assert.deepEqual(r.output_config.format.schema.required, ['nameAr', 'nameEn', 'descAr', 'descEn']);
  assert.equal(r.output_config.effort, 'low');
});

test('cleanBundle: plain text, the sizes the form has room for, and an empty field stays empty', () => {
  const c = cleanBundle({ nameAr: '  طقم الصالون  ', nameEn: 'Living set', descAr: 'حاجة <حلوة> 100%', descEn: '' });
  assert.equal(c.nameAr, 'طقم الصالون'); assert.equal(c.nameEn, 'Living set');
  assert.ok(!c.descAr.includes('<') && !c.descAr.includes('%'), 'no < > and no %');
  assert.equal(c.descEn, '');
  assert.deepEqual(cleanBundle(null), { nameAr: '', nameEn: '', descAr: '', descEn: '' });
  assert.ok(cleanBundle({ nameEn: 'x'.repeat(200) }).nameEn.length <= 70);
});
