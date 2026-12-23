/* Ibtekr — «الرد الآلي»'s matcher: which reply / inquiry / request a message is (docs/superpowers/plans/2026-12-06-autoreply-live.md
   phase 3 — decision 14). One file for the page («جرّب المحادثة») and the server (the engine — supabase/functions/_shared/ar-engine.js):
   app/js/pages/ar-match.js = supabase/functions/_shared/ar-match.js, letter for letter (a test compares them). Pure — no page, no database.
     IBArMatch.norm(text)                  → the text folded: lower case, no tashkeel or tatweel, أ / إ / آ = ا, ى = ي, ة = ه, one space
     IBArMatch.isEn(text)                  → more Latin letters than Arabic ones (the English reply when the item has one)
     IBArMatch.bareOf(t)                   → «ال» off every Arabic word of 5 letters or more — it never decides a match (v35)
     IBArMatch.dictOf(t, dict)             → each synonym of the general dictionary ([[main, ar, en]], «·» between synonyms) as its main word
     IBArMatch.match(items, to, t)         → { r, k, sc, nk } — the best active item of the audience `to` whose keyword is in the folded message
     IBArMatch.smart(items, to, t, dict)   → match(), else the message read again with the dictionary's main words ({ …, via: 'dict' })
     IBArMatch.handoff(words, t, hit)      → the «عايز أكلّم حد» word said in the message — not one inside the keyword it matched — or ''
     IBArMatch.plain(text)                 → the message without its links and its files' marks («[صورة]» …): what the person said
     IBArMatch.wordless(text)              → '' it has words · 'file' a picture / a voice note / a link / «؟؟» alone · 'mark' an emoji or a sticker alone
     IBArMatch.site(items, to, text, hit)  → the site's button («أود الاستفسار عن هذا المنتج: … + its link»): a product's link with nothing more
                                             exact said beside it is the «everything about the product» inquiry, when the audience has it — else `hit`
   An item (the page's and the server's shape of an ar_items row): { to, on, kind: reply | ask | req, keys, keysEn, gen, first, after: { act } }.
   The score (v35): a request 10, a reply that isn't the first-message welcome 6, the welcome 1, a general item 3 — plus the keyword's length,
   30 for a reply that opens a request for the team, 4 for a request that isn't the general one; then the longer phrase that holds the best
   one's keyword wins, and a request said first («ضيف تنبيه …») wins over the inquiry or reply about its thing. */
(function (root) {
  'use strict';
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const isEn = (s) => { const t = String(s || ''); return (t.match(/[a-z]/gi) || []).length > (t.match(/[؀-ۿ]/g) || []).length; };
  const bareOf = (t) => String(t || '').split(' ').map((w) => (/^ال[؀-ۿ]{3,}$/.test(w) ? w.slice(2) : w)).join(' ');
  const dictOf = (t, dict) => {
    let x = ' ' + String(t || '') + ' ';
    (dict || []).forEach((row) => {
      if (!Array.isArray(row)) return; const main = norm(row[0]);
      [row[1], row[2]].forEach((v) => String(v || '').split('·').map((y) => norm(y.trim())).filter((y) => y && y !== main).forEach((y) => { x = x.split(' ' + y + ' ').join(' ' + main + ' '); }));
    });
    return x.trim();
  };
  const arr = (v) => (Array.isArray(v) ? v : []);
  function match(items, to, t) {
    let best = null; const hits = []; const tb = bareOf(t); const words = ' ' + t.replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' '; const wordsB = ' ' + tb.replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' ';
    const test = (x, w, k) => (k.includes(' ') ? x.includes(k) : w.includes(' ' + k + ' ') || (k.length >= 4 && x.includes(k)));
    for (const r of arr(items)) {
      if (!r || r.to !== to || !r.on) continue;
      for (const k of arr(r.keys).concat(arr(r.keysEn))) {
        const nk = norm(k); if (!nk) continue;
        // v35: «ال» never decides it — «امسح الموظف» is «امسح موظف», «متأخر» is «المتأخر»
        const hit = test(t, words, nk) || test(tb, wordsB, bareOf(nk));
        if (!hit) continue;
        const sc = (r.gen ? 3 : r.kind === 'reply' && !r.first ? 6 : r.kind === 'reply' ? 1 : 10) + nk.length + (r.after && r.after.act === 'ticket' ? 30 : 0) + (r.kind === 'req' && !r.gen ? 4 : 0);
        hits.push({ r, k, sc, nk, lead: r.kind === 'req' && !r.gen && nk.includes(' ') && ((t + ' ').startsWith(nk + ' ') || (tb + ' ').startsWith(bareOf(nk) + ' ')) });
        if (!best || sc > best.sc) best = { r, k, sc, nk };
      }
    }
    // v35 — the more specific phrase wins: a key that holds the best one's whole key («عايز أطلب حاجة» over «عايز أطلب»)
    if (best) { const sup = hits.filter((x) => x.nk.length > best.nk.length && x.nk.includes(best.nk)); if (sup.length) best = sup.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    // … and a request said first wins over the inquiry / reply about its thing («ضيف تنبيه للأوردرات المتأخرة» = إضافة تنبيه)
    if (best && best.r.kind !== 'req') { const lead = hits.filter((x) => x.lead); if (lead.length) best = lead.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    return best ? { r: best.r, k: best.k, sc: best.sc, nk: best.nk } : null;
  }
  // v35 — a message nothing matched as written is read again with the general dictionary's main word for each synonym («عايز إحصائية» = «عايز تقرير»)
  const smart = (items, to, t, dict) => {
    const m = match(items, to, t); if (m) return Object.assign({}, m, { via: '' });
    const d = dictOf(t, dict); const m2 = d !== t ? match(items, to, d) : null; return m2 ? Object.assign({}, m2, { via: 'dict' }) : null;
  };
  // v35: a handoff word inside a longer keyword the message matched is that keyword's («امسح الموظف ده» = «حذف عضو»)
  function handoff(words, t, hit) {
    const hand = arr(words).map((k) => norm(k)).filter(Boolean).find((k) => t.includes(k) || bareOf(t).includes(bareOf(k)));
    if (!hand) return '';
    const mk = hit ? norm(hit.k) : '';
    return mk.length > hand.length && (mk.includes(hand) || bareOf(mk).includes(bareOf(hand))) ? '' : hand;
  }
  // the customers' messages (docs/superpowers/plans/2026-12-23-autoreply-customers.md decisions 3 and 4): what the person said, without the
  // links (a word inside an address — «border», «glass» — is not his) and without the marks the inbox writes for a file
  const LINK = /https?:\/\/\S+|www\.\S+/gi; const MARK = /\[(?:ستيكر|ذكر في ستوري)\]/g; const FILE = /\[[؀-ۿ ]{2,24}\]/g;
  const plain = (s) => String(s || '').replace(LINK, ' ').replace(MARK, ' ').replace(FILE, ' ').replace(/[ \t]+/g, ' ').trim();
  const wordless = (s) => {
    const raw = String(s || ''); const said = plain(raw); if (/[\p{L}\p{N}]/u.test(said)) return '';
    return raw.replace(MARK, ' ').search(FILE) >= 0 || raw.search(LINK) >= 0 || /[؟?]/.test(said) ? 'file' : 'mark';
  };
  const site = (items, to, s, hit) => {
    if (!/https?:\/\/\S*\/product\/[^/?#\s]+/i.test(String(s || ''))) return hit;
    if (hit && !hit.r.gen && !(hit.r.kind === 'reply' && hit.r.first) && !(hit.r.kind === 'reply' && /^(مرحبا|اهلا|السلام|صباح|مساء|هاي|hi|hello)/.test(hit.nk))) return hit;
    const r = arr(items).find((x) => x && x.to === to && x.on && !x.gen && x.kind === 'ask' && x.el === 'products' && x.d === 'details' && !arr(x.modes).length);
    return r ? { r, k: 'لينك المنتج', sc: 0, nk: '', via: 'link' } : hit;
  };
  const api = { norm, isEn, bareOf, dictOf, match, smart, handoff, plain, wordless, site };
  root.IBArMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
