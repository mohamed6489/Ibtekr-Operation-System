(function (root) {
  'use strict';
  const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  const int = (v) => (Number.isSafeInteger(v) ? v : null);

  const nothing = (value) =>
    value == null || value === '' || (Array.isArray(value) && value.length === 0) ||
    (isObj(value) && Object.keys(value).length === 0);

  const within = (value, least, most) =>
    int(value) != null &&
    (int(least) == null || value >= least) && (int(most) == null || value <= most);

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

  function whyText(field, value) {
    if (typeof value !== 'string') return 'answer';

    if (!value.trim()) return field.required ? 'answer.required' : null;
    const length = lengthOf(value.trim());
    if (int(field.least) != null && length < int(field.least)) return 'answer.short';
    if (int(field.most) != null && length > int(field.most)) return 'answer.long';
    return null;
  }

  function whyNumber(field, value) {
    return within(value, int(field.least), int(field.most)) ? null : 'answer.number';
  }
  function whyChoice(field, value) {
    const options = Array.isArray(field.options) ? field.options : [];
    return options.includes(value) ? null : 'answer.choice';
  }

  const whySize = (field, value) => (isObj(value) && !sizeAnswer(field, value) ? null : 'answer.size');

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

  function whyOf(field, value) {
    if (!isObj(field)) return 'answer';
    if (nothing(value)) return field.required ? 'answer.required' : null;
    const why = WHY[field.kind];
    return why ? why(field, value) : 'answer';
  }

  const check = (field, value) => (whyOf(field, value) ? 'answer' : null);

  const IBFields = { check, whyOf, lengthOf, nothing };
  root.IBFields = IBFields;
  if (typeof module !== 'undefined' && module.exports) module.exports = IBFields;
})(typeof globalThis !== 'undefined' ? globalThis : this);
