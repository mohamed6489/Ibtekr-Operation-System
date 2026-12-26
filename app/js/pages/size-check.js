// IBSizeCheck — a product's size that can be proved wrong from its own words (Instinct's size audit, 26 Dec — 2026-12-26-instinct-items.md
// item 3). Pure: the products page filters by it («المقاس › محتاج مراجعة / من غير مقاس») and the fix is made on the product's own page
// after the maker confirms — nothing is written from here, and no size is guessed.
(function () {
  'use strict';
  const nums = (s) => (String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/\d+(?:[.,]\d+)?/g) || []).map((x) => Number(x.replace(',', '.')));
  const BED = /\bbeds?\b|سرير|سراير/i;
  // why one size text is wrong, or '' — the audit's classes that need no guess: the wrong unit, more than one size, a code pasted in, a
  // missing / extra zero, a bed too short to sleep in
  function issueOf(text, name) {
    const s = String(text || '').trim(); if (!s) return '';
    if (/\binch(es)?\b|\bin\b|″|"|بوصة/i.test(s)) return 'المقاس بالبوصة — السيستم بيقرا سم';
    if (/[A-Z]\d[A-Z0-9]{6,}|\b[A-Z]{2,}\d{4,}\b/.test(s)) return 'فيه كود مش مقاس';
    if (/\d\s*\/\s*\d/.test(s) || /\d\s*-\s*\d[^×x*]*[×x*][^-]*\d\s*-\s*\d/i.test(s)) return 'أكتر من مقاس في خانة واحدة';
    const n = nums(s); if (!n.length) return '';
    if (n.some((v) => v >= 1000)) return 'رقم كبير قوي — صفر زيادة؟';
    if (BED.test(String(name || '')) && n.length >= 2 && Math.max(...n) < 180) return 'سرير أطول ضلع فيه أقل من 180 سم';
    return '';
  }
  // a product: '' fine · 'none' no size at all · the first wrong size's reason
  function of(p) {
    const sizes = (p && p.attrs && p.attrs.size) || [];
    if (!sizes.length) return 'none';
    const name = (p.nameEn || '') + ' ' + (p.nameAr || '');
    for (const s of sizes) { const why = issueOf(s, name); if (why) return why; }
    return '';
  }
  const OPTS = [['محتاج مراجعة', 'محتاج مراجعة'], ['من غير مقاس', 'من غير مقاس']];
  const keyOf = (p) => { const v = of(p); return v === 'none' ? 'من غير مقاس' : v ? 'محتاج مراجعة' : ''; };
  const api = Object.freeze({ issueOf, of, keyOf, OPTS });
  if (typeof window !== 'undefined') window.IBSizeCheck = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
