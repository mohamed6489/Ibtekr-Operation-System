// content-voice: the library keeps shapes, not sentences — and a piece says which proven shape it drew on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, shapeOf, keyOf, patternsOf, winnerOf, voiceOf, briefOf, provenanceOf } from '../../supabase/functions/_shared/content-voice.js';

test('a shape is the move, the second move, the length and the call — and no sentence survives it', () => {
  assert.deepEqual(shapeOf('مكرمية؟'), { move: 'question', second: 'plain', band: 'xs', cta: 'none', opens: 'long' });
  assert.equal(shapeOf('خصم 20% النهارده').move, 'number');
  assert.equal(shapeOf('مكرمية قطن بتعيش سنين لأن الخيط قوي').second, 'reason');
  assert.equal(shapeOf('اطلب دلوقتي وشوف الفرق').cta, 'ask');
  assert.equal(shapeOf('   '), null);
  const p = shapeOf('مكرمية قطن بتعيش سنين لأن الخيط قوي');
  assert.equal(JSON.stringify(p).includes('مكرمية'), false); // the words are not in the pattern
  assert.ok(MOVES.includes(p.move));
});

test('the library is one row per shape with a count, and the source says whose copy it came from', () => {
  const rows = patternsOf(['مكرمية؟', 'ديكور؟', 'خصم 20%', 'مكرمية قطن بتعيش لأن الخيط قوي'], { source: 'ours' });
  assert.equal(rows.length, 3);
  assert.equal(rows[0].count, 2); // two questions: one shape
  assert.equal(rows[0].source, 'ours');
  assert.equal(rows.every((r) => !('text' in r) && !('body' in r)), true); // nothing of the sentence is kept
  assert.equal(patternsOf(['مكرمية؟'], {}).at(0).source, 'competitor'); // the default is theirs, never ours
  assert.equal(keyOf(shapeOf('مكرمية؟')), patternsOf(['مكرمية؟'])[0].key);
});

test('a winner is measured, not felt: a sale, or beating the median, or a real click rate', () => {
  assert.equal(winnerOf({}, { conversions: 3 }).why, 'باعت 3 مرة');
  assert.match(winnerOf({}, { clicks: 150, impressions: 4000 }, { median_clicks: 80 }).why, /أكتر من نص/);
  assert.match(winnerOf({}, { clicks: 100, impressions: 2000 }).why, /نسبة ضغط 5%/);
  assert.equal(winnerOf({}, { clicks: 10, impressions: 5000 }, { median_clicks: 20 }), null); // nothing to learn from it
});

test('the voice is one line, and an empty row is not a voice', () => {
  assert.equal(voiceOf({ who: 'الست اللي بتجهز بيتها', we: 'بساطة', never: 'نبالغ' }).line, 'بنكلم الست اللي بتجهز بيتها، بنقول بساطة، وعمرنا ما نبالغ');
  assert.equal(voiceOf({ line: 'بنكتب زي ما بنتكلم' }).line, 'بنكتب زي ما بنتكلم');
  assert.equal(voiceOf({}).line, '');
  assert.equal(voiceOf(null).line, '');
});

test('the brief carries the voice, the proven shapes and our own winners — and never a competitor sentence', () => {
  const patterns = patternsOf(['مكرمية؟', 'خصم 20%', 'اطلب دلوقتي'], { source: 'competitor' });
  const b = briefOf({ voice: { line: 'بنكتب زي ما بنتكلم' }, patterns, winners: [{ shape: 'question|plain|xs|none', why: 'باعت 3', score: 3 }], keyword: 'مكرمية', goal: 'offer' });
  assert.equal(b.voice.line, 'بنكتب زي ما بنتكلم');
  assert.equal(b.shapes.length > 0, true); // an offer goal still gets a brief
  assert.equal(b.winners[0].why, 'باعت 3');
  assert.equal(JSON.stringify(b).includes('خصم 20%'), false);
});

test('a piece says which proven shapes it drew on, and whether any of them was ours', () => {
  const patterns = patternsOf(['مكرمية؟', 'ديكور؟'], { source: 'ours' });
  const b = briefOf({ patterns, voice: { line: 'بنكتب زي ما بنتكلم' } });
  const got = provenanceOf('مكرمية قطن؟ عندنا أشكال كتير', b);
  assert.equal(got.keys.length, 1);
  assert.match(got.line, /شكل مجرّب/);
  assert.match(got.line, /من اللي نجح عندنا/);
  assert.match(provenanceOf('كلام عادي من غير أي حاجة', briefOf({ patterns: [], voice: {} })).line, /على الصوت بس/);
});
