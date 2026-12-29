// seller-words-0326-review §5b — the English of the seller's words is translated at save time: one call, the light model, the blanks
// kept. These are the two halves the server owns (the parse of what the page sends, and the clean of what the model answers); the call
// itself is ai-content's, capped and reserved like every other text call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSellerWords, parseSellerWords, SELLER_WORDS_MAX, SELLER_WORD_MAX, sellerWordsRequest } from '../../supabase/functions/_shared/ai-content.js';

test('seller_words: what the page sends — 1…20 items, an id each, Arabic ≤300 and no < >', () => {
  assert.equal(parseSellerWords({ items: [] }).error, 'bad_request');
  assert.equal(parseSellerWords({ items: [{ id: 'a', ar: 'أهلاً' }] }).req.items.length, 1);
  assert.equal(parseSellerWords({ items: [{ id: 'a', ar: 'أهلاً' }, { id: 'a', ar: 'تاني' }] }).error, 'bad_request', 'an id twice');
  assert.equal(parseSellerWords({ items: [{ id: '', ar: 'أهلاً' }] }).error, 'bad_request');
  assert.equal(parseSellerWords({ items: [{ id: 'a', ar: '<b>أهلاً</b>' }] }).error, 'bad_request');
  assert.equal(parseSellerWords({ items: [{ id: 'a', ar: 'x'.repeat(SELLER_WORD_MAX + 1) }] }).error, 'bad_request');
  const many = Array.from({ length: SELLER_WORDS_MAX + 1 }, (_, i) => ({ id: String(i), ar: 'أهلاً' }));
  assert.equal(parseSellerWords({ items: many }).error, 'bad_request');
  assert.equal(parseSellerWords({ items: many.slice(1) }).req.items.length, SELLER_WORDS_MAX);
});

test('seller_words: the answer — only the ids asked, and a line whose English lost its blank is dropped', () => {
  const req = parseSellerWords({ items: [{ id: 'a', ar: 'فاضلك {المبلغ} جنيه' }, { id: 'b', ar: 'أهلاً يا [الاسم]' }, { id: 'c', ar: 'عندنا هاند ميد' }] }).req;
  const out = cleanSellerWords({ items: [{ id: 'a', en: '{amount} EGP more' }, { id: 'b', en: 'Hello there' }, { id: 'c', en: 'We have handmade' }, { id: 'z', en: 'not asked' }] }, req);
  assert.deepEqual(out.items.map((x) => x.id), ['a', 'c'], 'b lost [name], z was never asked');
  assert.equal(out.items[0].en, '{amount} EGP more');
});

test('seller_words: the call is the light model with a schema of { id, en }, and the blanks are in its rule', () => {
  const req = parseSellerWords({ items: [{ id: 'a', ar: 'أهلاً يا [الاسم]' }] }).req;
  const call = sellerWordsRequest(req, { model: 'claude-haiku-4-5', effort: 'low' });
  assert.equal(call.model, 'claude-haiku-4-5');
  assert.match(call.system[0].text, /\[الاسم\] becomes \[name\]/);
  assert.match(call.system[0].text, /\{المبلغ\} becomes \{amount\}/);
  assert.equal(call.output_config.format.schema.properties.items.type, 'array');
  assert.match(call.messages[0].content[0].text, /"ar":"أهلاً يا \[الاسم\]"/);
});

test('seller_words: markup is stripped and a long English is cut — nothing unsafe or over 300 comes back', () => {
  const req = parseSellerWords({ items: [{ id: 'a', ar: 'أهلاً' }, { id: 'b', ar: 'أهلاً' }] }).req;
  const out = cleanSellerWords({ items: [{ id: 'a', en: '<b>hi</b>' }, { id: 'b', en: 'x'.repeat(SELLER_WORD_MAX + 5) }] }, req);
  assert.equal(out.items[0].en, 'hi', 'the tags go, the words stay');
  assert.equal(out.items[1].en.length, SELLER_WORD_MAX);
  assert.ok(!/[<>]/.test(out.items.map((x) => x.en).join('')));
});
