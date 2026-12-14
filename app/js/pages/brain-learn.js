/* «الكلام الجديد» in the assistants (Safwat 15 Dec — «عايز الكلمات المفتاحية المستخدمة في الرد الالي تستخدم في المحادثة مع المساعدين
   جوه السيستم و اي كلام جديد يتسجل بحيث ذكائهم يزيد»; docs/superpowers/plans/2026-12-15-assistants-consent-learning.md decisions 3–4).
   Not a block. Pure (UMD) — the words come from IBBrainWords (adapter) as `words` = { phrases: [{ phrase, meaning }], dict }.
     IBBrainLearn.MEANINGS            the system's own requests a phrase may mean ({ text, words }) — = ai_meaning_ok() (a test compares)
     IBBrainLearn.norm(text)          folded as the server keeps it (ai_phrase_norm): lower, no tashkeel / tatweel, أإآ = ا, ى = ي, ة = ه,
                                      no digits, one space
     IBBrainLearn.rewrite(text, words) → the text again with a learned phrase as its meaning (the whole message, or a phrase of 2 words
                                      or more inside it), else with the auto-reply's dictionary main words (IBArMatch.dictOf); '' when
                                      nothing changed
     IBBrainLearn.suggest(text, words) → up to 3 MEANINGS whose words the message says (after the dictionary), the best first — the
                                      «قصدك: …؟» choices; [] when none
     IBBrainLearn.askOf(opts)         → the choices as IBChatAsk.card's ask: the meanings + «لأ، حاجة تانية» (OTHER)
   A pick is taught to the server (IBBrainWords.teach — the phrase is kept without digits); «لأ، حاجة تانية» goes on as before (the
   outside AI) and the phrase lands in the admin's list (IBBrainWords.miss). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.IBBrainLearn = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[0-9٠-٩]/g, '').replace(/\s+/g, ' ').trim();
  // the system's own requests (each one IBBrain understands as it is — tests/domain/brain-learn.test.mjs) and the words that point at it
  const M = (text, words) => ({ text, words });
  const MEANINGS = [
    M('الأوردرات المتأخرة', ['متاخر', 'اتاخر', 'تاخير', 'متاخره', 'late']),
    M('الأوردرات القابلة للتأخير', ['قابل', 'هيتاخر', 'قرب', 'خطر', 'risk']),
    M('الأوردرات المعلقة', ['معلق', 'متعلق', 'واقف', 'hold']),
    M('أوردرات النهارده', ['النهارده', 'انهارده', 'جديد', 'جديده', 'today']),
    M('مبيعات الشهر ده', ['مبيعات', 'بعنا', 'بيع', 'ايراد', 'ايرادات', 'دخل', 'sales']),
    M('مصروفات الشهر ده', ['مصروف', 'مصروفات', 'مصاريف', 'صرفنا', 'expenses']),
    M('ملخص النهارده', ['ملخص', 'تقرير', 'يومي', 'summary']),
    M('افتح حسابات المبتكرين', ['رصيد', 'ارصده', 'حساب', 'حسابات', 'مستحقات', 'صافي', 'سحب', 'فلوس', 'balance']),
    M('طلبات الفريق العاجلة', ['عاجل', 'عاجله', 'مستعجل', 'urgent']),
    M('افتح طلبات الفريق', ['طلبات', 'الفريق', 'tickets']),
    M('افتح المخزن', ['مخزن', 'مخزون', 'ستوك', 'قطع', 'inventory']),
    M('افتح المنتجات', ['منتج', 'منتجات', 'products']),
    M('افتح خدمة العملاء', ['عميل', 'عملاء', 'رسايل', 'شات', 'customers']),
    M('افتح التقارير', ['تقارير', 'احصائيه', 'احصائيات', 'reports']),
  ];
  const OTHER = 'لأ، حاجة تانية';
  // the order words that make a «أوردر» meaning the one meant (the dictionary turns «طلب / طلبية» into «اوردر»)
  const ORDERISH = ['اوردر', 'اوردرات', 'الاوردرات', 'order', 'orders'];
  const words = (t) => norm(t).split(' ').filter(Boolean).map((w) => (/^ال[؀-ۿ]{3,}$/.test(w) ? w.slice(2) : w));
  const dictOf = (t, dict) => { const AM = typeof self !== 'undefined' && self.IBArMatch ? self.IBArMatch : null; return AM && Array.isArray(dict) && dict.length ? AM.dictOf(t, dict) : t; };

  function rewrite(text, w) {
    const t = norm(text); if (!t) return '';
    const phrases = (w && Array.isArray(w.phrases) ? w.phrases : []).filter((p) => p && p.phrase && p.meaning).sort((a, b) => b.phrase.length - a.phrase.length);
    for (const p of phrases) {
      const ph = norm(p.phrase); if (!ph) continue;
      if (t === ph) return p.meaning;
      if (ph.includes(' ') && (' ' + t + ' ').includes(' ' + ph + ' ')) return p.meaning;
    }
    const d = dictOf(t, w && w.dict); return d && d !== t ? d : '';
  }
  function suggest(text, w) {
    const said = words(dictOf(norm(text), w && w.dict)); if (!said.length || said.length > 5) return []; // a long message is a question for the outside AI, not a request misnamed
    const orderish = said.some((x) => ORDERISH.includes(x));
    const scored = MEANINGS.map((m, i) => {
      let sc = 0; for (const k of m.words) if (said.some((x) => x === k || (k.length >= 4 && x.startsWith(k)))) sc += 1;
      if (sc && orderish && /اوردر|أوردر/.test(m.text)) sc += 0.5;
      return { m, i, sc };
    }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i);
    return scored.slice(0, 3).map((x) => x.m.text);
  }
  const askOf = (opts) => ({ question: 'مش متأكد فهمتك — قصدك:', options: (opts || []).concat([OTHER]), fields: [] });
  return { MEANINGS, OTHER, norm, rewrite, suggest, askOf };
});
