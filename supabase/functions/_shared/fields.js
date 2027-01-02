// Fields — whether an answer to a choice on a product is one the shop can take (SF-015, contract §4). Five kinds:
// text, size, photos, number and choice. The same file is supabase/functions/_shared/fields.js, byte for byte, so it
// carries no import and no export: it puts IBFields on the global and on module.exports.
//
// It answers one question — `null` when the answer is good, `'answer'` when it is not — and it never prices
// anything: the price of a field is money-rules.js's work.
//
// SF-020 adds two things the screen needs and the server must agree with to the letter: `lengthOf`, which counts a text
// the way the eye sees it (one emoji is one letter, a family emoji is one letter), and `whyOf`, the reason behind a
// refusal — `answer.required`, `answer.short`, `answer.long`, `answer.size`, `answer.count`, `answer.number`,
// `answer.choice` — so the sentence under the field and the server's `field` are the same word. `check` is unchanged:
// every caller that only wants yes or no keeps its answer.
(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const int = (v) => (Number.isSafeInteger(v) ? v : null);

  /** Nothing at all: not written, an empty word, an empty list or an empty size. */
  const nothing = (value) =>
    value == null || value === '' || (Array.isArray(value) && value.length === 0) ||
    (isObj(value) && Object.keys(value).length === 0);

  /** A number within the field's own bounds, both ends included. */
  const within = (value, least, most) =>
    int(value) != null &&
    (int(least) == null || value >= least) && (int(most) == null || value <= most);

  /** A size is two numbers, and nothing else: a third key is an answer the shop did not ask for. */
  function sizeAnswer(field, value) {
    const parts = isObj(field.parts) ? field.parts : {};
    const names = Object.keys(parts);
    const extra = Object.keys(value).filter((key) => !names.includes(key));
    if (extra.length) return 'answer';
    for (const name of names) {
      const one = value[name];
      if (one == null) continue;
      const rule = parts[name] || {};
      const least = int(rule.least) || 0;
      const most = int(rule.most);
      if (int(one) == null || one < least || (most != null && one > most)) return 'answer';
    }
    return null;
  }

  /** How many letters the eye sees: one per grapheme when the runtime splits them, one per point when it cannot. */
  const split = (() => {
    try {
      return new Intl.Segmenter('ar', { granularity: 'grapheme' });
    } catch (e) {
      return null;
    }
  })();
  const lengthOf = (value) => {
    const text = String(value == null ? '' : value);
    if (split) return [...split.segment(text)].length;
    return [...text].length; // an older runtime: a family emoji counts as several, and the field says so
  };

  /** A text: a string, and its letters within the field's own bounds. */
  function whyText(field, value) {
    if (typeof value !== 'string') return 'answer';
    // spaces are nothing the eye sees: a required text of spaces is missing, not short
    if (!value.trim()) return field.required ? 'answer.required' : null;
    const length = lengthOf(value.trim());
    if (int(field.least) != null && length < int(field.least)) return 'answer.short';
    if (int(field.most) != null && length > int(field.most)) return 'answer.long';
    return null;
  }

  /** A number, and a choice: one value inside its bounds, or one of the options the field wrote. */
  function whyNumber(field, value) {
    return within(value, int(field.least), int(field.most)) ? null : 'answer.number';
  }
  function whyChoice(field, value) {
    const options = Array.isArray(field.options) ? field.options : [];
    return options.includes(value) ? null : 'answer.choice';
  }

  /** A size: two numbers in their own bounds, and nothing else. */
  const whySize = (field, value) => (isObj(value) && !sizeAnswer(field, value) ? null : 'answer.size');

  /** Photos: a list of names, between the field's own least and most. */
  function whyPhotos(field, value) {
    if (!Array.isArray(value) || value.some((one) => typeof one !== 'string' || !one.trim())) return 'answer';
    const count = value.length;
    const least = int(field.least);
    const most = int(field.most);
    if (least != null && count < least) return 'answer.count';
    if (most != null && count > most) return 'answer.count';
    return null;
  }

  const WHY = { text: whyText, number: whyNumber, size: whySize, photos: whyPhotos, choice: whyChoice };

  /** The reason behind a refusal, or `null` when there is none: one word, the same on the screen and on the server. */
  function whyOf(field, value) {
    if (!isObj(field)) return 'answer';
    if (nothing(value)) return field.required ? 'answer.required' : null;
    const why = WHY[field.kind];
    return why ? why(field, value) : 'answer';
  }

  /** Whether the answer is one the shop can take: `null` when it is, `'answer'` when it is not. */
  const check = (field, value) => (whyOf(field, value) ? 'answer' : null);

  const IBFields = { check, whyOf, lengthOf, nothing };
  root.IBFields = IBFields;
  if (typeof module !== 'undefined' && module.exports) module.exports = IBFields;
})(typeof globalThis !== 'undefined' ? globalThis : this);
