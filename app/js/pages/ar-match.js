/* Ibtekr — «الرد الآلي»'s matcher: which reply / inquiry / request a message is (docs/superpowers/plans/2026-12-06-autoreply-live.md
   phase 3 — decision 14). One file for the page («جرّب المحادثة») and the server (the engine — supabase/functions/_shared/ar-engine.js):
   app/js/pages/ar-match.js = supabase/functions/_shared/ar-match.js, letter for letter (a test compares them). Pure — no page, no database.
     IBArMatch.norm(text)                  → the text folded: lower case, no tashkeel or tatweel, أ / إ / آ = ا, ى = ي, ة = ه, one space
     IBArMatch.isEn(text)                  → more Latin letters than Arabic ones (the English reply when the item has one)
     IBArMatch.bareOf(t)                   → «ال» off every Arabic word of 5 letters or more — it never decides a match (v35)
     IBArMatch.dictOf(t, dict)             → each synonym of the general dictionary ([[main, ar, en]], «·» between synonyms) as its main word
     IBArMatch.franco(text)                → «bkam da» · «3ayz a3rf el se3r» written in Arabic letters (a sentence with one Franco word at least; an
                                             English one, a link and a SKU stay) — Franco is answered in Arabic
     IBArMatch.words(text)                 → a customer's words as they are matched: plain, Franco read, «بكاااام» = «بكام», folded
     IBArMatch.fix(items, to, t)           → the words one letter away from a keyword of the audience («اوردار» = «اوردر»), or t itself
     IBArMatch.ack(text)                    → «تمام» · «حاضر» · «مفيش مشكله»: an answer, nothing asked
     IBArMatch.upset(t)                    → 'upset' · 'money' · '' — the message says he is upset («مش زي الصوره» · «عايز فلوسي» · «very disappointed»)
     IBArMatch.match(items, to, t)         → { r, k, sc, nk } — the best active item of the audience `to` whose keyword is in the folded message
     IBArMatch.smart(items, to, t, dict)   → match(), else the message read again with the dictionary's main words ({ …, via: 'dict' })
     IBArMatch.handoff(words, t, hit)      → the «عايز أكلّم حد» word said in the message — not one inside the keyword it matched — or ''
     IBArMatch.plain(text)                 → the message without its links and its files' marks («[صورة]» …): what the person said
     IBArMatch.wordless(text)              → '' it has words · 'file' a picture / a voice note / a link / «؟؟» alone · 'mark' an emoji or a sticker alone
     IBArMatch.site(items, to, text, hit)  → the site's button («أود الاستفسار عن هذا المنتج: … + its link»): a product's link with nothing more
                                             exact said beside it is the «everything about the product» inquiry, when the audience has it — else `hit`
   An item (the page's and the server's shape of an ar_items row): { to, on, kind: reply | ask | req, keys, keysEn, gen, first, after: { act } }.
   The score (v35): a request 10, a reply that isn't the first-message welcome 6, the welcome 1, a general item 3 — plus the keyword's length,
   30 for a reply that opens a request for the team, 4 for a request that isn't the general one, 8 for a whole phrase of a customers' reply
   about something («سعر الشحن» over «سعر»); then the longer phrase that holds the best
   one's keyword wins, and a request said first («ضيف تنبيه …») wins over the inquiry or reply about its thing. */
(function (root) {
  'use strict';
  // Franco (Egyptian Arabic in Latin letters) — the customers' own words; SURE = never an English word: one of them makes the sentence Franco
  const FR = { bkam: 'بكام', bekam: 'بكام', bikam: 'بكام', bkm: 'بكام', kam: 'كام', kaam: 'كام', se3r: 'سعر', s3r: 'سعر', sa3r: 'سعر', se3ro: 'سعره', se3raha: 'سعرها', as3ar: 'اسعار', el: 'ال', al: 'ال',
    '3ayz': 'عايز', '3ayez': 'عايز', '3awz': 'عاوز', '3awez': 'عاوز', '3ayza': 'عايزه', '3ayzah': 'عايزه', '3awza': 'عاوزه', '3yza': 'عايزه', '3yz': 'عايز', ayz: 'عايز', ayza: 'عايزه', awza: 'عاوزه', atlob: 'اطلب', atlb: 'اطلب', atlub: 'اطلب',
    order: 'اوردر', ordar: 'اوردر', awrdr: 'اوردر', ordery: 'اوردري', ordary: 'اوردري', sha7n: 'شحن', '4a7n': 'شحن', shahn: 'شحن', tawsil: 'توصيل', tawseel: 'توصيل', twseel: 'توصيل', betwaslo: 'بتوصلوا', btwslo: 'بتوصلوا',
    betsha7no: 'بتشحنوا', bts7no: 'بتشحنوا', ma2as: 'مقاس', m2as: 'مقاس', maqas: 'مقاس', ma2asat: 'مقاسات', m2asat: 'مقاسات', ma2aso: 'مقاسه', ma2asha: 'مقاسها', lon: 'لون', loon: 'لون', alwan: 'الوان', '5ama': 'خامه', khama: 'خامه', '7agm': 'حجم',
    mawgod: 'موجود', mawgoda: 'موجوده', mawgood: 'موجود', mtwfr: 'متوفر', motawafer: 'متوفر', mota7: 'متاح', motah: 'متاح', emta: 'امتي', emty: 'امتي', imta: 'امتي', hayewsal: 'هيوصل', haywsl: 'هيوصل', hywsl: 'هيوصل', wsl: 'وصل', wesel: 'وصل',
    fen: 'فين', feen: 'فين', fein: 'فين', ezay: 'ازاي', ezzay: 'ازاي', izay: 'ازاي', adfa3: 'ادفع', adf3: 'ادفع', '2sat': 'اقساط', ta2seet: 'تقسيط', ta2set: 'تقسيط', taqseet: 'تقسيط', '5asm': 'خصم', khasm: 'خصم', '3ard': 'عرض', '3rod': 'عروض', '3roud': 'عروض',
    arga3: 'ارجع', argaa: 'ارجع', arag3: 'ارجع', '2rag3': 'ارجع', abadel: 'ابدل', abdel: 'ابدل', '2lghy': 'الغي', elghy: 'الغي', alghy: 'الغي', shokran: 'شكرا', shukran: 'شكرا', '4okran': 'شكرا', merci: 'ميرسي', mersi: 'ميرسي',
    salam: 'سلام', alaykom: 'عليكم', '3alaykom': 'عليكم', '3likom': 'عليكم', saba7: 'صباح', sabah: 'صباح', masa2: 'مساء', masaa: 'مساء', '5er': 'الخير', '5eir': 'الخير', kheir: 'الخير', elkher: 'الخير', el5er: 'الخير', momken: 'ممكن', mmkn: 'ممكن', a3rf: 'اعرف', a3raf: 'اعرف',
    msh: 'مش', mesh: 'مش', mosh: 'مش', da: 'ده', di: 'دي', dy: 'دي', deh: 'ده', w: 'و', fe: 'في', fi: 'في', fy: 'في', feh: 'فيه', law: 'لو', lw: 'لو', sam7t: 'سمحت', sama7t: 'سمحت', eh: 'ايه', eih: 'ايه', a: 'ا', ana: 'انا', '3la': 'علي', '3ala': 'علي', '3an': 'عن', l: 'ل',
    '7ad': 'حد', yrod: 'يرد', '3enwan': 'عنوان', '3nwan': 'عنوان', '3nwanko': 'عنوانكم', '3enwanko': 'عنوانكم', far3: 'فرع', ma3rad: 'معرض', '3arbon': 'عربون', '3rbon': 'عربون', maksor: 'مكسور', maksora: 'مكسوره', bayez: 'بايظ', moshkela: 'مشكله', mshkla: 'مشكله', moshkla: 'مشكله' };
  const FR_SURE = new Set(Object.keys(FR).filter((w) => !['el', 'al', 'order', 'da', 'di', 'w', 'fe', 'fi', 'eh', 'a', 'ana', 'l', 'law', 'fen', 'deh', 'loon', 'lon', 'kam', 'mesh', 'dy', 'salam', 'sabah', 'far3'].includes(w)).concat(['far3']));
  function franco(s) {
    const text = String(s || ''); const L = text.toLowerCase().match(/[a-z0-9']+/g) || [];
    if (!L.some((w) => FR_SURE.has(w) || (/^(el|al|be|w)./.test(w) && FR_SURE.has(w.replace(/^(el|al|be|w)/, ''))))) return text;
    return text.split(/(\s+)/).map((w) => { if (/^https?:|^www\./i.test(w)) return w;
      return w.replace(/[A-Za-z0-9']+/g, (x) => { const k = x.toLowerCase(); const own = (y) => (Object.prototype.hasOwnProperty.call(FR, y) ? FR[y] : ''); if (own(k)) return own(k);
        const m = /^(el|al)-?(.+)$/.exec(k); if (m && own(m[2])) return own(m[2]).startsWith('ال') ? own(m[2]) : 'ال' + own(m[2]); return x; }); }).join('').replace(/(^|\s)ال\s+(?=[؀-ۿ])/g, '$1ال').replace(/(^|\s)الال/g, '$1ال');
  }
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const isEn = (s) => { const t = String(s || ''); if (franco(t) !== t && !/[؀-ۿ]/.test(t)) return false; return (t.match(/[a-z]/gi) || []).length > (t.match(/[؀-ۿ]/g) || []).length; };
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
        const sc = (r.gen ? 3 : r.kind === 'reply' && !r.first ? 6 : r.kind === 'reply' ? 1 : 10) + nk.length + (r.after && r.after.act === 'ticket' ? 30 : 0) + (r.kind === 'req' && !r.gen ? 4 : 0)
          + (to === 'customers' && r.kind === 'reply' && r.el && nk.includes(' ') ? 8 : 0);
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
  // — a customer's then once more with its slips of the keyboard put right (fix)
  // (a customer's «مفيش مشكله» is no problem to report)
  const smart = (items, to, t0, dict) => {
    const t = to === 'customers' ? String(t0 || '').replace(/(^|\s)(?:مفيش|مافيش|مافي|no) (?:اي )?(?:مشكله|مشاكل|problem)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim() : t0;
    const m = match(items, to, t); if (m) return Object.assign({}, m, { via: '' });
    const d = dictOf(t, dict); const m2 = d !== t ? match(items, to, d) : null; if (m2) return Object.assign({}, m2, { via: 'dict' });
    const f = to === 'customers' ? fix(items, to, t) : t; const m3 = f !== t ? match(items, to, f) : null; return m3 ? Object.assign({}, m3, { via: 'typo' }) : null;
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
  const words = (s) => norm(franco(plain(s)).replace(/[؟،؛٪]/g, ' ').replace(/([؀-ۿ])\1{2,}/g, '$1').replace(/([a-z])\1{3,}/gi, '$1'));
  // one letter off a keyword's word (Arabic, 6 letters and more, the first one the same): a slip of the keyboard — only for a message nothing matched
  const near = (a, b) => {
    if (a === b || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i += 1;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  };
  const COMMON = new Set(['مفروض', 'المفروض', 'معروف', 'موضوع', 'معقول', 'محتاج', 'محتاجه', 'دلوقتي', 'النهارده', 'امبارح', 'معلومات', 'معاكم', 'عندكم', 'ممكنه']);
  function fix(items, to, t) {
    const own = new Set(); for (const r of arr(items)) if (r && r.to === to && r.on) for (const k of arr(r.keys).concat(arr(r.keysEn))) bareOf(norm(k)).split(' ').forEach((w) => { if (w.length >= 6 && /^[؀-ۿ]+$/.test(w)) own.add(w); });
    return String(t || '').split(' ').map((w0) => { const w = bareOf(w0); if (w.length < 6 || own.has(w) || COMMON.has(w)) return w0; const L = Array.from(own).filter((k) => near(w, k)); return L.length === 1 ? L[0] : w0; }).join(' ');
  }
  // the customer is upset (2026-12-23-autoreply-customers.md decision 9): said before any price or shipping word is read — «لو معجبنيش» and «افرض طلع
  // وحش» are questions, «مش وحش» is no complaint
  const W = (l) => new RegExp('(?:^|[^؀-ۿa-z0-9])[وف]?(?:' + l.join('|') + ')(?=$|[^؀-ۿa-z0-9])');
  const UPSET = W(['(?:و)?(?:مش|مو) (?:زي|شبه|نفس) ال(?:صوره?|صور|وصف|اعلان)', '(?:غير|مش) مطابق(?:ه)?', 'مختلف(?:ه)? (?:خالص )?عن ال(?:صوره|صور|وصف)', 'مش (?:ده |دي )?(?:اللي|الي|للي) (?:انا )?طلبته?ا?', 'مش عاجب(?:ني|اني|نا)', '(?:م)?ا?عجبتنيش|(?:م)?ا?عجبنيش',
    'وحش(?:ه)?(?: اوي| جدا| خالص)?', 'سي(?:ئ|ء|ي)(?:ه)?(?: اوي| جدا)?', 'سئ(?:ه)?', 'سيئه?', 'اسو[اءئ]', 'رد(?:اءه|ائه|يئه?|يءه?)', 'مش ماشي مع ال(?:جوده|سعر)', '(?:ال)?جوده (?:قليله|ضعيفه|زفت)', 'زعلان(?:ه)?(?: .{0,12})?', 'زعلني', 'زعلتوني', '(?:م)?تضايق(?:ه|ت)?', 'اتضايقت', 'متضايق(?:ه)?', 'نصب', 'نصابين', 'حراميه', 'غش(?:اشين)?', 'مهزله', 'استهتار', 'مقرف(?:ه)?', 'حمايه المستهلك',
    'هشتكي(?:كم|كو)?', '(?:هعمل|هقدم|اعمل|اقدم) (?:فيكم )?شكو[يه]', 'فين فلوسي', 'عايزه? فلوسي', '(?:ال)?فلوس(?:ي)? (?:لسه )?(?:ما|م)?(?:رجعتش|اترجعتش|اتحولتش)', 'رجعوا?(?:لي)? (?:ال)?فلوس(?:ي)?', 'خساره (?:ال)?فلوس(?:ي)?', 'مش محترمين', 'كدابين', 'بتضحكوا علينا', 'اخر مره (?:اطلب|اشتري)', 'محسوب(?:ه)? مرتين',
    '(?:so |very )?disappoint(?:ed|ing)', 'dis+ap+ear', 'terrible', 'horrible', 'awful', 'bad quality', 'poor quality', 'scam', 'fraud', 'you lied', 'lying', 'ashamed', 'unacceptable', 'worst', 'not (?:the same (?:as|item|product)|what i ordered)', 'nothing like', 'refund my money', 'want my money back']);
  const NOT_YET = /(?:^| )(?:و)?(?:لو|افرض|افترض|اذا|if)(?: |$)|(?:^| )مش وحش/;
  // … 'money' = he wants money back that didn't come, or threatens: the team at once, even when the message names a return
  const MONEY = W(['فين فلوسي', 'عايزه? فلوسي', '(?:ال)?فلوس(?:ي)? (?:لسه )?(?:ما|م)?(?:رجعتش|اترجعتش|ترجع)', 'رجعوا?(?:لي)? (?:ال)?فلوس(?:ي)?', 'ترجع(?:ه|وا|و|ولي|يلي)? (?:ال)?فلوس(?:ي)?', 'استرداد (?:ال)?(?:مبلغ|فلوس)', 'refund my money', 'want my money back', 'حمايه المستهلك', 'نصابين', 'حراميه']);
  const upset = (t) => { const x = String(t || ''); return NOT_YET.test(x) ? '' : MONEY.test(x) ? 'money' : UPSET.test(x) ? 'upset' : ''; };
  // «تمام» · «حاضر» · «ان شاء الله» · «مفيش مشكله» — an answer to somebody, no question: nothing to say back
  const ACK = new Set(['تمام', 'تمم', 'اوك', 'اوكي', 'اوكيه', 'ok', 'okay', 'k', 'حاضر', 'ماشي', 'طيب', 'طب', 'خلاص', 'نعم', 'ايوه', 'ايوا', 'اه', 'اها', 'لا', 'لاء', 'لأ', 'no', 'yes', 'sure', 'كده', 'كدا', 'ان', 'شاء', 'شاءالله', 'الله', 'باذن', 'بامر', 'باذنالله', 'يافندم', 'فندم', 'افندم', 'يا', 'حضرتك', 'اكيد',
    'مفيش', 'مافيش', 'مشكله', 'ولا', 'يهمك', 'العفو', 'بالظبط', 'بالضبط', 'مظبوط', 'صح', 'كويس', 'جدا', 'حالا', 'ثواني', 'بس', 'من', 'فضلك', 'النهارده', 'بكره', 'خير', 'problem', 'fine', 'great', 'good', 'الحمد', 'لله', 'حلو', 'اوي', 'هو', 'ده', 'دي']);
  const ack = (s) => { const L = words(s).replace(/[^؀-ۿa-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); return L.length > 0 && L.length <= 6 && L.every((w) => ACK.has(w)) && !/^(هو|ده|دي|من فضلك)( |$)/.test(L.join(' ')) && !/[؟?]/.test(String(s)); };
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
  const api = { norm, isEn, bareOf, dictOf, match, smart, handoff, plain, franco, words, fix, ack, upset, wordless, site };
  root.IBArMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
