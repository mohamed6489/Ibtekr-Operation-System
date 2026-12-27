// «البائع الذكي»'s voice files (Safwat 27 Dec — brief «brief-azure-voice.md» §3; docs/superpowers/plans/2026-12-26-smart-seller.md «التاسك 5»).
// Pure, shared by the seller-voice function, the public `imagine` read and tests/functions/seller-voice.test.mjs:
//  * textHash(lang, text, voice) — the fingerprint the file is keyed to: the exact words and the exact voice. A line edited, or the voice
//    changed, gives another hash, so the old file is never served as if it were the new words (the same two-pass fnv the lines' `basis` uses).
//  * pathOf(lang, productId, hash) — where the file sits in the private bucket «seller-voice»: ar/1234-1a2b3c4d.mp3.
//  * ssml(text, voice, lang) — the one thing Azure is asked to say: the line as it is, escaped, in its own voice.
//  * voiceFor(lang, say) — the Arabic line in the owner's chosen Arabic voice, the English line in an English one (an Arabic voice reading
//    English is not the seller's voice, it is a machine reading); mayVoice(say) is whether the page has the paid voice on at all.
//  * charsOf(text) — what Azure bills: the line's characters, spaces collapsed. capOf(ai) — the month's cap in characters.
//  * needsVoice(stored, lang, text, voice) — whether this line has to be generated now (no row, another hash, another voice).
// Nothing here touches the network, the database or a key.
(function (root) {
  'use strict';
  const VOICE_RE = /^[a-z]{2}-[A-Z]{2}-[A-Za-z]{2,20}Neural$/;
  const AR_VOICE_RE = /^ar-[A-Z]{2}-[A-Za-z]{2,20}Neural$/; // the owner's setting is an Arabic voice (seller_settings_set checks the same)
  const EN_VOICE = 'en-US-AriaNeural';
  const LINE_MAX = 600;
  const CAP_DEFAULT = 200000; // characters a month until the owner sets settings «ai» { voice_chars }
  const CAP_MAX = 20000000;

  const fnv = (s, seed) => { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); };
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const flat = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();

  /** the fingerprint of the words + the voice (16 hex characters, the shape seller_voice.text_hash checks) */
  function textHash(lang, text, voice) {
    const words = flat(text).slice(0, LINE_MAX);
    return fnv((lang === 'en' ? 'en' : 'ar') + '\u0001' + words, 2166136261) + fnv(String(voice || '') + '\u0001' + words, 3735928559);
  }

  function pathOf(lang, productId, hash) {
    const id = Math.trunc(Number(productId));
    if (!Number.isInteger(id) || id <= 0) return '';
    return (lang === 'en' ? 'en' : 'ar') + '/' + id + '-' + String(hash || '').replace(/[^0-9a-f]/g, '').slice(0, 16) + '.mp3';
  }

  const xml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  /** the SSML Azure is sent: one voice, one line, nothing else */
  function ssml(text, voice, lang) {
    const v = VOICE_RE.test(String(voice || '')) ? String(voice) : voiceFor(lang, null);
    return '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' + (lang === 'en' ? 'en-US' : 'ar-EG') + '">'
      + '<voice name="' + v + '">' + xml(flat(text).slice(0, LINE_MAX)) + '</voice></speak>';
  }

  /** the voice a line is said in: the owner's Arabic one for the Arabic line, a fixed English one for the English */
  const voiceFor = (lang, say) => (lang === 'en' ? EN_VOICE : (isObj(say) && AR_VOICE_RE.test(String(say.azureVoice || '')) ? String(say.azureVoice) : 'ar-EG-SalmaNeural'));

  /** is the paid voice on? (the page's switch, and a voice of the known shape) */
  const mayVoice = (say) => !!(isObj(say) && say.azure === true && AR_VOICE_RE.test(String(say.azureVoice || '')));

  /** what Azure bills: the characters of the line as they are sent */
  const charsOf = (text) => flat(text).slice(0, LINE_MAX).length;

  /** the month's cap in characters from settings «ai» — 0 turns generation off, absent is the default */
  function capOf(ai) {
    const v = isObj(ai) ? Number(ai.voice_chars) : NaN;
    if (!Number.isFinite(v) || v < 0) return CAP_DEFAULT;
    return Math.min(CAP_MAX, Math.round(v));
  }

  /** the state of a line's file: 'ok' (these exact words, this voice), 'stale' (a file of other words or another voice), 'none' (no file) */
  function stateOf(stored, lang, text, voice) {
    const t = flat(text);
    if (!t) return 'none';
    const s = isObj(stored) ? stored : null;
    if (!s) return 'none';
    return String(s.text_hash || '') === textHash(lang, t, voice) && String(s.voice || '') === String(voice || '') ? 'ok' : 'stale';
  }

  /** does this line need a new file? (an empty line has nothing to say) */
  const needsVoice = (stored, lang, text, voice) => !!flat(text) && stateOf(stored, lang, text, voice) !== 'ok';

  const api = { VOICE_RE, AR_VOICE_RE, EN_VOICE, LINE_MAX, CAP_DEFAULT, CAP_MAX, textHash, pathOf, ssml, voiceFor, mayVoice, charsOf, capOf, stateOf, needsVoice };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.IBSellerVoice = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
