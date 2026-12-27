import { test } from 'node:test'; import assert from 'node:assert/strict';
import '../../supabase/functions/_shared/seller-voice.js';

const V = globalThis.IBSellerVoice;
const AR = 'ar-EG-SalmaNeural';

test('seller-voice: the fingerprint is the words and the voice — another line or another voice is another file', () => {
  const h = V.textHash('ar', 'أهلاً بيك في ابتكر', AR);
  assert.match(h, /^[0-9a-f]{16}$/);
  assert.equal(V.textHash('ar', 'أهلاً بيك في ابتكر', AR), h, 'the same words and voice: the same file');
  assert.equal(V.textHash('ar', 'أهلاً بيك في ابتكر  ', AR), h, 'spacing is collapsed before it is hashed');
  assert.notEqual(V.textHash('ar', 'أهلاً بيك في ابتكر.', AR), h);
  assert.notEqual(V.textHash('en', 'Welcome to Ibtekr', V.EN_VOICE), V.textHash('ar', 'Welcome to Ibtekr', AR), 'the language is part of it');
  assert.notEqual(V.textHash('ar', 'أهلاً بيك في ابتكر', 'ar-EG-ShakirNeural'), h, 'another voice: another file');
});

test('seller-voice: the path is the language and the product and the fingerprint — never a word of the line', () => {
  const h = V.textHash('ar', 'أهلاً', AR);
  assert.equal(V.pathOf('ar', 1234, h), 'ar/1234-' + h.slice(0, 16) + '.mp3');
  assert.equal(V.pathOf('en', 1234, h), 'en/1234-' + h.slice(0, 16) + '.mp3');
  assert.equal(V.pathOf('ar', 0, h), '');
  assert.equal(V.pathOf('ar', 'x', h), '');
  assert.match(V.pathOf('ar', 1234, h), /^[a-z]{2}\/[0-9]{1,12}-[0-9a-f]{8,32}\.mp3$/, 'the shape 0316 checks');
});

test('seller-voice: the SSML carries the line and its voice, escaped, and nothing else', () => {
  const s = V.ssml('قطعة <b>حلوة</b> & "مميزة"', AR, 'ar');
  assert.match(s, /^<speak version="1.0" xmlns="http:\/\/www\.w3\.org\/2001\/10\/synthesis" xml:lang="ar-EG">/);
  assert.match(s, /<voice name="ar-EG-SalmaNeural">/);
  assert.ok(s.includes('&lt;b&gt;'), 'a tag in the line is text, not markup');
  assert.ok(s.includes('&amp;') && s.includes('&quot;'));
  assert.ok(!s.includes('<b>'), 'nothing of the line becomes markup');
  assert.match(V.ssml('Welcome', V.EN_VOICE, 'en'), /xml:lang="en-US"/);
  // a voice of the wrong shape never reaches the request
  assert.match(V.ssml('x', '<script>', 'ar'), /name="ar-EG-SalmaNeural"/);
});

test('seller-voice: the Arabic line in the owner\'s voice, the English one in an English voice; the switch and a known voice gate it', () => {
  assert.equal(V.voiceFor('ar', { azureVoice: 'ar-EG-ShakirNeural' }), 'ar-EG-ShakirNeural');
  assert.equal(V.voiceFor('ar', { azureVoice: 'xx-XX-NopeNeural' }), 'ar-EG-SalmaNeural');
  assert.equal(V.voiceFor('ar', null), 'ar-EG-SalmaNeural');
  assert.equal(V.voiceFor('en', { azureVoice: 'ar-EG-ShakirNeural' }), V.EN_VOICE);
  assert.equal(V.mayVoice({ azure: true, azureVoice: AR }), true);
  assert.equal(V.mayVoice({ azure: false, azureVoice: AR }), false);
  assert.equal(V.mayVoice({ azure: true, azureVoice: 'Salma' }), false);
  assert.equal(V.mayVoice(null), false);
});

test('seller-voice: the characters Azure bills, and the month\'s cap from settings «ai»', () => {
  assert.equal(V.charsOf('  أهلاً   بيك  '), 'أهلاً بيك'.length);
  assert.equal(V.charsOf(''), 0);
  assert.equal(V.charsOf(null), 0);
  assert.equal(V.charsOf('x'.repeat(900)), V.LINE_MAX, 'a line is capped at its own length');
  assert.equal(V.capOf({ voice_chars: 5000 }), 5000);
  assert.equal(V.capOf({ voice_chars: 0 }), 0, 'zero is a cap: nothing is made');
  assert.equal(V.capOf({}), V.CAP_DEFAULT);
  assert.equal(V.capOf({ voice_chars: -5 }), V.CAP_DEFAULT);
  assert.equal(V.capOf(null), V.CAP_DEFAULT);
  assert.equal(V.capOf({ voice_chars: 1e12 }), V.CAP_MAX);
});

test('seller-voice: a line needs a file when it has none, when the words changed, or when the voice did', () => {
  const text = 'أهلاً بيك في ابتكر';
  const h = V.textHash('ar', text, AR);
  assert.equal(V.needsVoice(null, 'ar', text, AR), true);
  assert.equal(V.needsVoice({ text_hash: h, voice: AR }, 'ar', text, AR), false, 'the same words and voice: nothing to do');
  assert.equal(V.needsVoice({ text_hash: h, voice: AR }, 'ar', text + '!', AR), true, 'an edited line is made again');
  assert.equal(V.needsVoice({ text_hash: h, voice: AR }, 'ar', text, 'ar-EG-ShakirNeural'), true, 'another voice is made again');
  assert.equal(V.needsVoice({ text_hash: V.textHash('en', text, V.EN_VOICE), voice: V.EN_VOICE }, 'en', text, V.EN_VOICE), false);
  assert.equal(V.needsVoice(null, 'ar', '', AR), false, 'an empty line has nothing to say');
  assert.equal(V.needsVoice(null, 'ar', '   ', AR), false);
});

test('seller-voice: the state a line is shown in — a file, none, or one whose words moved on', () => {
  const text = 'قطعة بامبو مصنوعة بالإيد';
  const h = V.textHash('ar', text, AR);
  assert.equal(V.stateOf(null, 'ar', text, AR), 'none', 'no row: no file');
  assert.equal(V.stateOf({ text_hash: h, voice: AR }, 'ar', text, AR), 'ok');
  assert.equal(V.stateOf({ text_hash: h, voice: AR }, 'ar', text + ' بحب', AR), 'stale', 'the words were written again: the file says the old ones');
  assert.equal(V.stateOf({ text_hash: h, voice: AR }, 'ar', text, 'ar-EG-ShakirNeural'), 'stale', 'another voice');
  assert.equal(V.stateOf({ text_hash: h, voice: AR }, 'ar', '', AR), 'none', 'an empty line has no file and nothing to say');
  assert.equal(V.stateOf({ voice: AR }, 'ar', text, AR), 'stale', 'a row with no fingerprint is not the file of these words');
  assert.equal(V.stateOf({ text_hash: h, voice: AR }, 'ar', text + '  ', AR), 'ok', 'spacing is not a change');
});
