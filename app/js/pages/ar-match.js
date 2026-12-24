/* Ibtekr — «الرد الآلي»'s matcher: which reply / inquiry / request a message is (docs/superpowers/plans/2026-12-06-autoreply-live.md
   phase 3 — decision 14). One file for the page («جرّب المحادثة») and the server (the engine — supabase/functions/_shared/ar-engine.js):
   app/js/pages/ar-match.js = supabase/functions/_shared/ar-match.js, letter for letter (a test compares them). Pure — no page, no database.
     IBArMatch.norm(text)                  → the text folded: lower case, no tashkeel or tatweel, أ / إ / آ = ا, ى = ي, ة = ه, one space
     IBArMatch.isEn(text)                  → more Latin letters than Arabic ones (the English reply when the item has one)
     IBArMatch.bareOf(t)                   → «ال» off every Arabic word of 5 letters or more — it never decides a match (v35)
     IBArMatch.dictOf(t, dict)             → each synonym of the general dictionary ([[main, ar, en]], «·» between synonyms) as its main word
     IBArMatch.franco(text)                → «bkam da» · «3ayz a3rf el se3r» written in Arabic letters (a sentence with one Franco word at least; an
                                             English one, a link and a SKU stay) — Franco is answered in Arabic
     IBArMatch.words(text)                 → a customer's words as they are matched: plain, Franco read, «بكاااام» = «بكام», «اوردار» = «اوردر»,
                                             «اد ايه» = «قد ايه», folded
     IBArMatch.fix(items, to, t)           → the words one letter away from a keyword of the audience («المقاسسات» = «المقاسات»), or t itself
     IBArMatch.loose(items, to, t)         → the best item whose keyword's words are all in the message in another order, with a word between them or with
                                             an ending («فين اوردري» = «اوردري فين», «سعرهم» = «سعر», «متوفر اسود» = «متوفر لون») — a customer's message
                                             nothing matched as written
     IBArMatch.close(items, to, t, dict)   → up to three items his few words nearly say («قصدك: …؟»), or []
     IBArMatch.soft(hit)                   → a greeting, a thank-you or a goodbye: it never hides the question beside it
     IBArMatch.rest(t) · more(t) · subject(t) · asks(t) → what is left after the greeting and the courtesy words · how many words of it say something ·
                                             how many name a thing · it asks or wants
     IBArMatch.person(t, hit)              → the words of a customer who wants a person («خدمة العملاء» · «حد يكلمني» · «agent»), beside the page's own list
     IBArMatch.info(text)                  → an address, a phone or a number alone: an answer to somebody, nothing the replies know
     IBArMatch.robot(t)                    → another business's broadcast or away message («عملاءنا الكرام» · «thank you for contacting»): never answered
     IBArMatch.hello(t)                    → it starts with a greeting
     IBArMatch.LINES                       → what a customer is told when his message goes to the team (the engine and «جرّب المحادثة» say the same): got ·
                                             gotHi (after his greeting) · sorry — [Arabic, English] each
     IBArMatch.general(items, kind)        → the choices under a customer's «عندي سؤال» (ask) · «عندي طلب» (req): what is on of them
     IBArMatch.ack(text)                    → «تمام» · «حاضر» · «مفيش مشكله»: an answer, nothing asked
     IBArMatch.upset(t)                    → 'upset' · 'money' · '' — the message says he is upset («مش زي الصوره» · «عايز فلوسي» · «very disappointed»)
     IBArMatch.match(items, to, t)         → { r, k, sc, nk } — the best active item of the audience `to` whose keyword is in the folded message
     IBArMatch.smart(items, to, t, dict)   → match(), else the message read again with the dictionary's main words ({ …, via: 'dict' })
     IBArMatch.read(items, to, t, dict, learned) → what a message is, in the order of who wrote it (decision 25): the team's own items (smart), then
                                             what Claude added and nobody looked at yet (`by: 'claude'` without `ok`), then the phrases learned
                                             ([{ phrase, item }] — ai_phrases; { …, via: 'learned' }) — nothing learned takes a message from the team's
     IBArMatch.handoff(words, t, hit)      → the «عايز أكلّم حد» word said in the message — not one inside the keyword it matched — or ''
     IBArMatch.plain(text)                 → the message without its links and its files' marks («[صورة]» …): what the person said
     IBArMatch.wordless(text)              → '' it has words · 'file' a picture / a voice note / a link / «؟؟» alone · 'mark' an emoji or a sticker alone
     IBArMatch.site(items, to, text, hit)  → the site's button («أود الاستفسار عن هذا المنتج: … + its link»): a product's link with nothing more
                                             exact said beside it is the «everything about the product» inquiry, when the audience has it — else `hit`
   An item (the page's and the server's shape of an ar_items row): { to, on, kind: reply | ask | req, keys, keysEn, gen, first, after: { act } }.
   The score (v35): a request 10, a reply that isn't the first-message welcome 6, the welcome 1, a general item 3 — plus the keyword's length,
   30 for a reply that opens a request for the team, 4 for a request that isn't the general one, 8 for a whole phrase of a customers' reply
   about something («سعر الشحن» over «سعر»); then the longer phrase that holds the best
   one's keyword wins, and a request said first («ضيف تنبيه …») wins over the inquiry or reply about its thing. A customer's (decisions 13–17 of
   2026-12-23-autoreply-customers.md): anything he says wins over its greeting or thank-you, and a word inside its opposite («حولت» in «متحولتش») is no hit. */
(function (root) {
  'use strict';
  // Franco (Egyptian Arabic in Latin letters) — the customers' own words; SURE = never an English word: one of them makes the sentence Franco
  const FR = { bkam: 'بكام', bekam: 'بكام', bikam: 'بكام', bkm: 'بكام', kam: 'كام', kaam: 'كام', se3r: 'سعر', s3r: 'سعر', sa3r: 'سعر', se3ro: 'سعره', se3raha: 'سعرها', as3ar: 'اسعار', el: 'ال', al: 'ال',
    '3ayz': 'عايز', '3ayez': 'عايز', '3awz': 'عاوز', '3awez': 'عاوز', '3ayza': 'عايزه', '3ayzah': 'عايزه', '3awza': 'عاوزه', '3yza': 'عايزه', '3yz': 'عايز', ayz: 'عايز', ayza: 'عايزه', awza: 'عاوزه', atlob: 'اطلب', atlb: 'اطلب', atlub: 'اطلب',
    order: 'اوردر', ordar: 'اوردر', awrdr: 'اوردر', ordery: 'اوردري', ordary: 'اوردري', sha7n: 'شحن', '4a7n': 'شحن', shahn: 'شحن', tawsil: 'توصيل', tawseel: 'توصيل', twseel: 'توصيل', betwaslo: 'بتوصلوا', btwslo: 'بتوصلوا',
    betsha7no: 'بتشحنوا', bts7no: 'بتشحنوا', ma2as: 'مقاس', m2as: 'مقاس', maqas: 'مقاس', ma2asat: 'مقاسات', m2asat: 'مقاسات', ma2aso: 'مقاسه', ma2asha: 'مقاسها', lon: 'لون', loon: 'لون', alwan: 'الوان', '5ama': 'خامه', khama: 'خامه', '7agm': 'حجم',
    mawgod: 'موجود', mawgoda: 'موجوده', mawgood: 'موجود', mtwfr: 'متوفر', motawafer: 'متوفر', mota7: 'متاح', motah: 'متاح', emta: 'امتي', emty: 'امتي', imta: 'امتي', hayewsal: 'هيوصل', haywsl: 'هيوصل', hywsl: 'هيوصل', wsl: 'وصل', wesel: 'وصل',
    fen: 'فين', feen: 'فين', fein: 'فين', ezay: 'ازاي', ezzay: 'ازاي', izay: 'ازاي', adfa3: 'ادفع', adf3: 'ادفع', '2sat': 'اقساط', ta2seet: 'تقسيط', ta2set: 'تقسيط', taqseet: 'تقسيط', '5asm': 'خصم', khasm: 'خصم', '3ard': 'عرض', '3rod': 'عروض', '3roud': 'عروض',
    arga3: 'ارجع', argaa: 'ارجع', arag3: 'ارجع', '2rag3': 'ارجع', abadel: 'ابدل', abdel: 'ابدل', '2lghy': 'الغي', elghy: 'الغي', alghy: 'الغي', 'al8y': 'الغي', '2l8y': 'الغي', 'al8i': 'الغي', '8yr': 'غير', shokran: 'شكرا', shukran: 'شكرا', '4okran': 'شكرا', merci: 'ميرسي', mersi: 'ميرسي',
    salam: 'سلام', alaykom: 'عليكم', '3alaykom': 'عليكم', '3likom': 'عليكم', saba7: 'صباح', sabah: 'صباح', masa2: 'مساء', masaa: 'مساء', '5er': 'الخير', '5eir': 'الخير', kheir: 'الخير', elkher: 'الخير', el5er: 'الخير', momken: 'ممكن', mmkn: 'ممكن', a3rf: 'اعرف', a3raf: 'اعرف',
    msh: 'مش', mesh: 'مش', mosh: 'مش', da: 'ده', di: 'دي', dy: 'دي', deh: 'ده', w: 'و', fe: 'في', fi: 'في', fy: 'في', feh: 'فيه', law: 'لو', lw: 'لو', sam7t: 'سمحت', sama7t: 'سمحت', eh: 'ايه', eih: 'ايه', a: 'ا', ana: 'انا', '3la': 'علي', '3ala': 'علي', '3an': 'عن', l: 'ل',
    bta5od: 'بتاخد', bta5d: 'بتاخد', btakhod: 'بتاخد', bya5od: 'بياخد', bya5d: 'بياخد', byakhod: 'بياخد', hya5od: 'هياخد', haya5od: 'هياخد', hyakhod: 'هياخد', ad: 'قد', '2ad': 'قد', btwsal: 'بتوصل', btewsal: 'بتوصل', betewsal: 'بتوصل', betwsal: 'بتوصل', bywsal: 'بيوصل', byewsal: 'بيوصل', beyewsal: 'بيوصل', beywsal: 'بيوصل', tawsel: 'توصيل', twsel: 'توصيل', twsil: 'توصيل', btwaslo: 'بتوصلوا', btewaslo: 'بتوصلوا', btwaslu: 'بتوصلوا', betwaslu: 'بتوصلوا', betwasalo: 'بتوصلوا', btsh7no: 'بتشحنوا', bet4a7no: 'بتشحنوا', wa2t: 'وقت', modet: 'مده',
    korsy: 'كرسي', korsi: 'كرسي', karasy: 'كراسي', tarabeza: 'ترابيزه', tarabeeza: 'ترابيزه', trabeza: 'ترابيزه', kanaba: 'كنبه', kanba: 'كنبه', meraya: 'مرايه', mraya: 'مرايه', segada: 'سجاده', abajora: 'ابجوره', abagora: 'ابجوره', ba2y: 'باقي', ba2i: 'باقي', baky: 'باقي', kamelo: 'كملوا', kamlo: 'كملوا', kamelu: 'كملوا', bta3y: 'بتاعي', bta3i: 'بتاعي', bta3ty: 'بتاعتي', etshan: 'اتشحن', et4a7an: 'اتشحن', etsha7an: 'اتشحن', wla: 'ولا', wala: 'ولا', wslet: 'وصلت', weslet: 'وصلت', wesslet: 'وصلت', '7aga': 'حاجه', '7agat': 'حاجات', gamela: 'جميله', gamila: 'جميله', '3andoko': 'عندكم', menha: 'منها', meno: 'منه', nafs: 'نفس', araga3: 'ارجع', aragaa: 'ارجع', arag3o: 'ارجعه', araga3o: 'ارجعه', astelem: 'استلم', yestahmel: 'يستحمل',
    ordry: 'اوردري', ordri: 'اوردري', orderi: 'اوردري', ordr: 'اوردر', talaby: 'اوردري', talabi: 'اوردري', wsal: 'وصل', wasal: 'وصل', wslny: 'وصلني', waslni: 'وصلني', wesly: 'وصلي', yewsal: 'يوصل', ywsl: 'يوصل', htwsl: 'هتوصل', hatewsal: 'هتوصل', hayegy: 'هيجي', haygy: 'هيجي', hygy: 'هيجي',
    astlm: 'استلم', astelem: 'استلم', hastlm: 'هستلم', hastelem: 'هستلم', estalamt: 'استلمت', astlmt: 'استلمت', lesa: 'لسه', lessa: 'لسه', lsa: 'لسه', sowar: 'صور', swar: 'صور', sora: 'صوره', soora: 'صوره', maksoor: 'مكسور', maksoora: 'مكسوره', wehsh: 'وحش', we7sh: 'وحش', we7sha: 'وحشه', we7esh: 'وحش', w7sh: 'وحش',
    '7ala': 'حاله', '7alet': 'حاله', halet: 'حاله', '3arboon': 'عربون', '3ndko': 'عندكم', '3andko': 'عندكم', '3andokom': 'عندكم', '3ndkm': 'عندكم', '3ndk': 'عندك', '3andak': 'عندك', yenfa3: 'ينفع', ynf3: 'ينفع', '3ayzha': 'عايزها', '3ayzaha': 'عايزها', el3nwan: 'العنوان', a8yr: 'اغير', aghayar: 'اغير', aghyr: 'اغير', '8aly': 'غالي', ghaly: 'غالي', ghali: 'غالي',
    a5er: 'اخر', akher: 'اخر', kelmony: 'كلموني', klmony: 'كلموني', klmny: 'كلمني', ye5alas: 'يخلص', '5eles': 'خلص', khales: 'خلص', yom: 'يوم', youm: 'يوم', ayam: 'ايام', awy: 'اوي', awi: 'اوي', gedan: 'جدا', '7elw': 'حلو', '7elwa': 'حلوه', ma3lesh: 'معلش', m3lsh: 'معلش', 'mafe4': 'مفيش', mafish: 'مفيش', mfesh: 'مفيش', mafeesh: 'مفيش', rad: 'رد', rado: 'ردوا', rodo: 'ردوا', '3alaya': 'عليا', '3lya': 'عليا', '7d': 'حد',
    '7ad': 'حد', yrod: 'يرد', '3enwan': 'عنوان', '3nwan': 'عنوان', '3nwanko': 'عنوانكم', '3enwanko': 'عنوانكم', far3: 'فرع', ma3rad: 'معرض', '3arbon': 'عربون', '3rbon': 'عربون', maksor: 'مكسور', maksora: 'مكسوره', bayez: 'بايظ', moshkela: 'مشكله', mshkla: 'مشكله', moshkla: 'مشكله' };
  const FR_SURE = new Set(Object.keys(FR).filter((w) => !['el', 'al', 'order', 'da', 'di', 'w', 'fe', 'fi', 'eh', 'a', 'ana', 'l', 'law', 'deh', 'loon', 'lon', 'kam', 'ad', 'wala', 'mesh', 'dy', 'salam', 'sabah', 'rad', 'rado', 'yom', 'halet', 'sora', 'lesa', 'lessa', 'ghali', 'ghaly'].includes(w)));
  function franco(s) {
    const text = String(s || ''); const L = text.toLowerCase().match(/[a-z0-9']+/g) || [];
    if (!L.some((w) => FR_SURE.has(w) || (/^(el|al|be|w)./.test(w) && FR_SURE.has(w.replace(/^(el|al|be|w)/, ''))))) return text;
    return text.split(/(\s+)/).map((w) => { if (/^https?:|^www\./i.test(w)) return w;
      return w.replace(/[A-Za-z0-9']+/g, (x) => { const k = x.toLowerCase(); const own = (y) => (Object.prototype.hasOwnProperty.call(FR, y) ? FR[y] : ''); if (own(k)) return own(k);
        const m = /^(el|al)-?(.+)$/.exec(k); if (m && own(m[2])) return own(m[2]).startsWith('ال') ? own(m[2]) : 'ال' + own(m[2]); return x; }); }).join('').replace(/(^|\s)ال\s+(?=[؀-ۿ])/g, '$1ال').replace(/(^|\s)الال/g, '$1ال');
  }
  const norm = (s) => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
  const isEn = (s) => { const t = String(s || ''); if (franco(t) !== t && !/[؀-ۿ]/.test(t)) return false; return (t.match(/[a-z]/gi) || []).length > (t.match(/[؀-ۿ]/g) || []).length; };
  const OWN_AL = /^(?:الفين|الاف|(?:الوان|العاب|البوم|الكترون)[؀-ۿ]{0,3}|الماني[؀-ۿ]?)$/; // their «ال» is theirs («الفين» is no «فين», «الوانها» no «وانها»)
  const bareOf = (t) => String(t || '').split(' ').map((w) => (/^ال[؀-ۿ]{3,}$/.test(w) && !OWN_AL.test(w) ? w.slice(2) : w)).join(' ');
  const dictOf = (t, dict) => {
    let x = ' ' + String(t || '') + ' ';
    (dict || []).forEach((row) => {
      if (!Array.isArray(row)) return; const main = norm(row[0]);
      [row[1], row[2]].forEach((v) => String(v || '').split('·').map((y) => norm(y.trim())).filter((y) => y && y !== main).forEach((y) => { x = x.split(' ' + y + ' ').join(' ' + main + ' '); }));
    });
    return x.trim();
  };
  const arr = (v) => (Array.isArray(v) ? v : []);
  // … and a keyword so general that anything else he says comes first: «القسط كام» is no price, «هترجع الفلوس بعد قد ايه» no delivery time
  const WEAK = new Set(['كام', 'كام يوم', 'بعد قد ايه', 'تاكيد', 'confirm', 'do you have', 'مندوب', 'المندوب', 'من شهر', 'من شهرين', 'من اسبوعين']);
  const scoreOf = (r, nk, to) => (to === 'customers' && r.gen ? nk.length / 100 : 0) || (to === 'customers' && WEAK.has(nk) ? 1 : 0) || (r.gen ? 3 : r.kind === 'reply' && !r.first ? 6 : r.kind === 'reply' ? 1 : 10) + nk.length + (r.after && r.after.act === 'ticket' ? 30 : 0) + (r.kind === 'req' && !r.gen ? 4 : 0)
    + (to === 'customers' && r.kind === 'reply' && r.el && nk.includes(' ') ? 8 : 0);
  // a customer's (decision 14): a greeting, a thank-you, a compliment or a goodbye — it never hides what he asks in the same message
  const SOFT = /^(?:(?:ال)?سلام|صباح|مساء|مسا |(?:نهار|يوم)ك سعيد|ليله سعيده|هاي|هالو|اهل|مرحب|الو$|هلا|ازيك|ازي |اخبارك|عامل|شكرا|متشكر|تسلم|ميرسي|الف شكر|اشكرك|تحف|حلو|جميل|روعه|رائع|ممتاز|عجب|يجنن|تجنن|شغلك?م? |(?:شكل(?:ه|ها|هم)|منتجات(?:كم)?|حاجات|حاجتكم|ذوقكم|شغل) (?:حلو|جميل|تحف|روعه|رائع)|ما ?شاء|الله ينور|كتر خير|ربنا |جزاك|ممنون|باي|مع السلام|تصبح|في امان|كل سنه|كل عام|رمضان كريم|جمعه مبارك|عيد (?:سعيد|مبارك)|الف مبروك|موفقين|بالتوفيق|hi+$|hello|hey|greetings|good |thank|thx|thanx|well done|have a nice|take care|appreciate|bye|goodbye|see you|love|beautiful|amazing|awesome|perfect|so nice|great |ramadan|eid |happy new)/;
  // (… and «شغلكم يدوي» among the words Claude gave a reply, or learned for one, names what is asked: no compliment — decision 25)
  const taughtKey = (r) => r.by === 'claude' || r.learnt === true;
  const soft = (h) => !!h && h.r.kind === 'reply' && !h.r.el && (h.r.softly === true || (!taughtKey(h.r) && (SOFT.test(h.nk) || GLAD.test(h.nk))));
  // … «متحولتش» is the opposite of «حولت»: a word inside it is not said (decision 17)
  const NEG = /^[وف]?(?:ما|م)[؀-ۿ]{2,}ش$/;
  // … and «وصلني الأوردر» is good news only alone: with a «بس», a «مش» or a question it is something else
  const GLAD = /^(?:(?:ال)?اوردر وصل|(?:ال)?طلب وصل|(?:ال)?حاجه وصلت|وصل ال|وصلني|وصلتني|وصلتلي|وصلت|وصلنا|وصلتنا|استلمت|استلمنا|تم الاستلام|received|got my|order arrived|it arrived|i received)/;
  // … and so is a compliment: «شكلها حلو بس مش عارفه هتليق» isn't thanked for
  const PRAISE = /^(?:تحف|حلو|جميل|روعه|رائع|ممتاز|عجب|يجنن|تجنن|شغل|شكل|منتجات|حاجات|حاجتكم|ذوق|love|beautiful|amazing|awesome|perfect|so nice|great )/;
  // «بعت العربون» is done, «ابعت العربون» · «هبعت» is not: a payment made is his own word from its first letter (decision 17)
  const PAID = /^(?:بعت|دفعت|حولت|محوله|وصلكم|نفذوا|اعتمد)/;
  // … «حولت علي الرقم الغلط» · «الرقم اللي حولت عليه مش باسمكم» — a payment that went wrong: a problem, not a thank-you for it
  const PAID_SAID = /(?:^| )[وف]?(?:انا )?(?:حولت|دفعت|بعت|محول|سددت|paid|transferred|sent)/; const PAY_WRONG = /(?:رقم|حساب|محفظه|مبلغ|اسم)(?: [؀-ۿ]+){0,2} (?:ال)?غلط|غلط في (?:ال)?(?:رقم|حساب|مبلغ|تحويل)|مش باسم|(?:^| )(?!علي |ع )[^ ]+ مرتين|اتسحب|اترفض|wrong (?:number|account|amount)|twice|declined/;
  // «مش عايزه» cancels only when that is what it says — «مش عايزه ازعجكم» · «مش عايز غير ده» don't
  const NO_MORE = /^مش (?:عايز|عاوز|محتاج)(?:ه|ها|اه|اها)?$/; const NO_MORE_THEN = '(?=$|[^؀-ۿ ]| (?:خلاص|خالص|دلوقتي|الان|تاني|شكرا|بقي|بقا|اصلا|نهائي|منه|منها|و|يا|لان|لاني|عشان|علشان|غيرت|رجع|ال(?!غي|غو))\\S*)';
  const BUT = /(?:^| )[وف]?(?:بس|لكن|ولكن|غير|مش|مو|لسه|فيه|فيها|ناقص\S*|مكسور\S*|غلط\S*|مختلف\S*|عيب|هو|هل|امتي|فين|لفين|ليه|ولا|but|not|missing|broken|wrong|different|is|did|when|has)(?= |$)|[؟?]/;
  const rx = (k) => String(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); // a keyword the page wrote with a sign in it («مقاس (كبير)») inside a pattern
  const CARE = new Set(['problem', 'damaged', 'return', 'exchange']); const IF = (nk) => new RegExp('(?:^|[^؀-ۿa-z])[وف]?(?:لو(?! ?سمحت)|افرض|افترض|اذا|if) (?:[^ ]+ ){0,2}' + rx(nk));
  const IF_CAN = /(?:^| )if (?:[^ ]+ ){1,16}(?:can|could|may|do) (?:i|we) /; const POLICY = /^(?:سياسه|فتره|مده) (?:ال)?(?:استرجاع|ارجاع|استبدال)$|^return policy$/; // … and what happens then is the policy's to say
  // «عامله ايه» greets at the start or after a greeting — «الجوده عامله ايه» asks
  const HOW_ARE = /^عامل(?:ه|ين)? ايه$/; const HOW_AFTER = '(?:^|(?:سلام|عليكم|بركاته|خير|نور|حضرتك|حضراتكم|فندم|انت|انتي|انتم|انتو|انتوا|جماعه|هاي|اهلا|الو|سعاد|يا [؀-ۿ]+) )';
  // «مش عايزه الغيه بس عايزه اعرف هييجي امتي» · «لو لغيت العربون بيرجع؟» — no cancelling asked
  const NO_CANCEL = (nk) => new RegExp('(?:^| )(?:مش|مو|بلاش|من غير ما|مين|ليه) (?:(?:عايز|عاوز|ناوي|حابب|قصدي)(?:ه|ين)? )?(?:اني |ان )?' + rx(nk));
  const OUR_PLACE = /^(?:ال)?ل?وكيشن$/; const HIS_PLACE = /(?:^| )(?:بتاعي|بتاعنا|بيتي|(?:ال)?مندوب|اهو|[وف]?ه?ا?ن?بعت(?:لك|لكم|لكو|هولك|هولكم|ه|ها)?)(?= |$)/; // «هبعتلك اللوكيشن» · «المندوب عايز اللوكيشن»
  const WHO_CANCEL = /(?:^| )(?:مش|مو|بلاش|من غير ما|مين|ليه|لو(?! ?سمحت)|if)(?: [^ ]+){0,3} [ا-ي]{0,2}(?:لغ[اويت]|كنسل|cancel)/; const BACK = /(?:^| )[وف]?رجعو(?:ه|ها|هم) (?:لي |ليا )?تاني(?= |$)/; // «رجعوه تاني انا عايزاه» returns nothing
  // «ينفع تتغلف هديه لعيد ميلاد» asks about the wrapping, «عايزه ابعته هديه لصاحبتي» where it goes — never for a present to buy: a present's keyword isn't his
  const WRAP = /غلف|غليف|(?:علبه|بوكس|كيس|شنطه) هد|ابعت(?:ه|ها|هم)(?: |$)|[يت]تبعت|تبعتو|عنوان(?:ه|ها)(?: |$)|فاتوره|wrap|gift ?box/; const gift = (nk, t) => /هدي|هداي|gift|present/.test(nk) && !WRAP.test(nk) && WRAP.test(t);
  // «القماش ده بيتغسل» · «الخشب بيتاثر بالميه» ask how it is kept, not what it is made of
  const MATTER = /^(?:ال)?(?:خشب|قماش|جلد|خيوط|خيط|حشو|حشوه)$|^(?:fabric|leather|cotton|stuffing|filling)$/;
  const KEPT = /غسل|غسيل|غساله|[وفيتنا ]نضف|تنضيف|[وفيتنا ]نظف|تنظيف|[يتا]ستحمل|[يتا]تاثر|مقاوم|ضد ال?(?:مي|ماي|ماء|شمس|رطوب)|[يت]بوش|[يت]صدي|[يت]بهت|[يت]تشقق|رطوبه|مطر|شمس|حراره|waterproof|water resistant|wash|clean|rain|humid/;
  const HUES = /^(?:ال)?(?:لون|الوان)(?:ه|ها|هم)?$|^colou?rs?$/; // … nor «الالوان بتبهت مع الغسيل» which colours there are
  const kept = (nk, t) => (MATTER.test(nk) || HUES.test(nk)) && KEPT.test(t);
  const THERE = /^(?:متاح|موجود|متوفر)(?:ه|ين)?$|^available$|^do you have$/;
  // (decision 33) «فاتوره ضريبيه» is no order's bill, «اللمبه نوعها ايه» no material, «how long is the console» no delivery time, «بالسعر ده» no price asked, «اجي اشوفه على الطبيعه»
  // no photo — and «الشحن لو رجعت» no place it ships to
  const ELSE = [[/^(?:ال)?فاتوره$|^invoice$/, /ضريب|رسمي|باسم (?:ال)?شرك|\btax\b/], [/^نوع(?:ه|ها) ايه$/, /لمب|اضاء|دواي|كهرب|موتور|بطاري/], [/^how long$/, /how long (?:(?:is|are) (?:the |this |that |it|your )?(?!.*\b(?:delivery|shipping|wait|take|process)\b)|(?:do|can|have) (?:i|we) (?:have|got|return|keep))/],
    [/^(?:ال)?سعر$/, /(?:^| )بالسعر د[هاي](?= |$)/], [/^علي (?:ال)?(?:طبيعه|حقيقه)$/, /(?:^| )[وف]?(?:اجي|نيجي|اعدي|ازور|ازوركم|مكان|معرض|محل|فرع)(?:كم|كو|كوا)?(?= |$)/],
    // «بتوصل بكام لحد طنطا» asks for no product's price, «فيه فودافون كاش متاح» · «valU متاح» for no product
    [/^(?:بكام|بكم)$/, /(?:^| )[وف]?(?:ب|ه)?(?:ت|ن)?(?:توصل|شحن|وصل)[؀-ۿ]{0,3}(?: (?!و)[^ ]+){0,2} (?:بكام|بكم)|(?:بكام|بكم) (?:ال)?(?:توصيل|شحن)/],
    [THERE, /(?:^| )(?:ال)?(?:valu|sympl|tabby|tamara|paypal|فاليو|سيمبل|سمبل|تابي|تمارا|فودافون|انستا ?باي|اورنج كاش|باي ?بال)/],
    [/^فين (?:ال)?حاجه$/, /(?:^| )[وف]?[انت]?(?:شوف|تفرج|عاين)/], [/^خلص ولا لسه$/, /لسه (?:فيه|موجود|متاح|متوفر)/], [/^اطلب منكم$/, /اول مره/], [/^(?:ال)?ضمان$|^warranty$|^guarantee$/, /كام|سنه|سنتين|سنين|سنوات|شهور|\byears?\b|\bmonths?\b/],
    [/^(?:ممكن |ينفع )?ب?(?:مقاس|لون|حجم) (?:تاني|مختلف|اكبر|اصغر)$/, /(?:^| )[وف]?(?:وصل(?:ت|ني|تني|لي|تلي)?|استلمت(?:ه|ها)?|جالي|جاتلي|جاتني)(?= )|بدال(?:ه|ها)(?= |$)/],
    // «مش عايزه الكرسي كملوا الباقي» cancels a piece of it, not the order
    [/^مش (?:عايز|عاوز|محتاج)|^(?:الغي|الغوا|الغو|الغاء|كنسل|كانسل|cancel)/, /(?:كمل|ابعت|سيب|خل[يو]|نفذ|اشحن|keep|send)[؀-ۿa-z]* (?:لي |ليا |me )?(?:ال|the )?(?:باقي|rest)|(?:ال)?باقي (?:زي ما|عادي|يكمل|كمل|ابعت|يوصل|ييجي)/]];
  const TO_NOTHING = /^ل(?:و|ما|سه|يه|ازم|كن|ان|حد)(?= |$)/;
  const elsewhere = (nk, t) => ELSE.some(([k, x]) => k.test(nk) && x.test(t)) || (nk.endsWith(' ل') && ((L) => L.length > 0 && L.every((x) => TO_NOTHING.test('ل' + x)))(bareOf(t).split(bareOf(nk)).slice(1)));
  const apart = (nk, t) => gift(nk, t) || kept(nk, t) || elsewhere(nk, t) || (OUR_PLACE.test(nk) && HIS_PLACE.test(t)); // a keyword said about something else
  // … and a keyword starts a word of his, or follows what Arabic joins to one (و · ف · ب · ل · «ال» · a verb's first letters): «غالي» is not in «شغالين», nor «اكد الاوردر» in
  // «محدش ياكد الاوردر» (decision 33)
  const LEAD = /^(?:ال|[وفبلكهحيتناسم]){0,4}$/;
  const starts = (x, k) => { for (let i = x.indexOf(k); i >= 0; i = x.indexOf(k, i + 1)) { const p = /[ء-ي]*$/.exec(x.slice(0, i))[0]; if (k.includes(' ') ? !/^[وف]?ي$/.test(p) : LEAD.test(p)) return true; } return false; };
  function match(items, to, t) {
    let best = null; const hits = []; const tb = bareOf(t); const words = ' ' + t.replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' '; const wordsB = ' ' + tb.replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' '; const mine = to === 'customers';
    const inside = (x, k) => x.includes(k) && (!mine || NEG.test(k) || x.split(' ').some((w) => w.includes(k) && !NEG.test(w) && starts(w, k) && !(k[0] === 'ل' && w.endsWith('ا' + k)))); // («لشركه» is not in «الشركه»)
    const test = (x, w, k) => (k.includes(' ') ? x.includes(k) && (!mine || starts(x, k)) : w.includes(' ' + k + ' ') || (k.length >= 4 && inside(x, k)))
      && (!mine || !/^[a-z]/.test(k) || new RegExp('(?:^|[^a-z0-9])' + rx(k) + "(?:'?s|es|e?d|ing)?(?![a-z0-9])").test(x)); // («deliver to» is not in «deliver tomorrow», «custom» not in «customer»)
    const wrongPay = mine && PAID_SAID.test(t) && PAY_WRONG.test(t);
    for (const r of arr(items)) {
      if (!r || r.to !== to || !r.on) continue;
      for (const k of arr(r.keys).concat(arr(r.keysEn))) {
        const nk = norm(k); if (!nk) continue;
        // v35: «ال» never decides it — «امسح الموظف» is «امسح موظف», «متأخر» is «المتأخر»
        const hit = test(t, words, nk) || test(tb, wordsB, bareOf(nk));
        if (mine && hit && HOW_ARE.test(nk) && !new RegExp(HOW_AFTER + nk).test(t)) continue;
        if (mine && hit && (apart(nk, t) || (r.kind === 'req' && r.d === 'cancel' && (IF(nk).test(t) || NO_CANCEL(nk).test(t))) || (r.kind === 'req' && r.d === 'return' && BACK.test(t)))) continue;
        if (hit && wrongPay && (PAID.test(nk) || r.el === 'phone')) continue;
        if (mine && hit && (nk === 'تاكيد' || nk === 'confirm') && t.split(' ').length > 4) continue; // his «yes» is a word or two
        if (mine && hit && NO_MORE.test(nk) && !new RegExp(rx(nk) + '(?:ه|ها|اه|اها)?' + NO_MORE_THEN).test(t)) continue;
        if (!hit || (mine && r.kind === 'reply' && ((!taughtKey(r) && (GLAD.test(nk) || PRAISE.test(nk)) && BUT.test(t)) || (PAID.test(nk) && !new RegExp('(?:^|[^؀-ۿ])[وف]?' + rx(nk)).test(t)) || new RegExp('(?:^|[^؀-ۿ])[وف]?(?:مش|مو) ' + rx(nk)).test(t)
          || (GLAD.test(nk) && new RegExp('(?:^|[^؀-ۿ])[وف]?(?:مفيش|مافيش|ولا|محدش|ماحدش|لسه) (?:ال)?' + rx(bareOf(nk))).test(t))))) continue; // («ومفيش حاجه وصلت» — nor glad of it)
        const sc = mine && r.kind === 'req' && CARE.has(r.d) && (IF(nk).test(t) || (/^[a-z]/.test(nk) && IF_CAN.test(t))) ? 2 : scoreOf(r, nk, to); // «لو المقاس مش مظبوط» asks what happens then
        hits.push({ r, k, sc, nk, lead: r.kind === 'req' && !r.gen && nk.includes(' ') && ((t + ' ').startsWith(nk + ' ') || (tb + ' ').startsWith(bareOf(nk) + ' ')) });
        if (!best || sc > best.sc) best = { r, k, sc, nk };
      }
    }
    // v35 — the more specific phrase wins: a key that holds the best one's whole key («عايز أطلب حاجة» over «عايز أطلب»)
    if (best) { const sup = hits.filter((x) => x.nk.length > best.nk.length && (x.nk.includes(best.nk) || (mine && bareOf(x.nk).includes(bareOf(best.nk))))); if (sup.length) best = sup.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    // … and a request said first wins over the inquiry / reply about its thing («ضيف تنبيه للأوردرات المتأخرة» = إضافة تنبيه)
    if (best && best.r.kind !== 'req') { const lead = hits.filter((x) => x.lead); if (lead.length) best = lead.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    if (mine && best && best.sc === 2) { const p = arr(items).find((r) => r && r.to === to && r.on && r.kind === 'reply' && arr(r.keys).concat(arr(r.keysEn)).some((k) => POLICY.test(norm(k)))); if (p) best = Object.assign({}, best, { r: p }); }
    // «التقسيط متاح؟» · «موجود عندكم فرع» ask about the thing named beside it, not whether a product is there (decision 33)
    if (mine && best && best.r.d === 'stock' && THERE.test(best.nk)) { const real = hits.filter((x) => !soft(x) && !x.r.gen && !WEAK.has(x.nk) && (x.r.kind === 'reply' || (x.r.el !== 'products' && x.r.el !== 'product'))); if (real.length) best = real.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    if (mine && best && best.r.gen) { const w = hits.find((x) => WEAK.has(x.nk)); if (w) best = w; } // «سؤال: الكرسي ده كام» asks the price
    if (mine && soft(best)) { const real = hits.filter((x) => !soft(x)); if (real.length) best = real.reduce((a, x) => (x.sc > a.sc ? x : a)); }
    return best ? { r: best.r, k: best.k, sc: best.sc, nk: best.nk } : null;
  }
  // v35 — a message nothing matched as written is read again with the general dictionary's main word for each synonym («عايز إحصائية» = «عايز تقرير»)
  // — a customer's then once more with its words in any order (loose), and with its slips of the keyboard put right (fix)
  // (a customer's «مفيش مشكله» is no problem to report, his «على طول» no length; a greeting or a thank-you alone waits for what the rest says)
  const NOISE = /(^|\s)(?:(?:مفيش|مافيش|مافي|no) (?:اي )?(?:مشكله|مشاكل|problem)|(?:علي|ع) ?طول|طول (?:النهار|اليوم|الليل|الوقت|الاسبوع|الشهر|السنه|الشتاء?|الصيف|عمري|ما)|يا (?:غالي|غاليه|غاليين)|(?:اتاكدوا|اتاكدي|تتاكدوا|تتاكدي|اتاكدولي|تتاكدولي) (?:من|ان|انه|انها)|(?:متكتبوش|ماتكتبوش|متحطوش|ماتحطوش|بلاش) (?:ال)?(?:سعر|اسعار|فاتوره)|(?:من غير|بدون) (?:ال)?فاتوره|(?:فاضل|فاضلي|باقي|الباقي|متبقي)(?= (?:كام )?(?:يوم|ايام|ساعه|ساعات|اسبوع))|(?:ال)?لون(?:ه|ها|هم)? (?:مش )?(?:ب|ه)[يت](?:بهت|روح|نزل|طلع|تغير)|بالتفصيل(?: الممل)?|(?:و?انا|و?احنا|و?لو(?: انا)?|كنت|مكنتش|ماكنتش|هكون|حكون|هبقي|اكون|نكون)(?: مش| مش هكون| مش هبقي)? موجود(?:ه|ين)?|(?:بكره|بكرا|النهارده|يومها|وقتها|ساعتها) مش (?:هكون |هبقي )?موجود(?:ه|ين)?)(?=\s|$)/g;
  // … «المندوب كان محترم جدا» thanks, it asks nothing
  // … and so does «مش محتاجه حاجه تانيه»
  const COURIER = /(?:^|\s)(?:(?:و?ال)?مندوب (?:بتاعكم |كان )?(?:محترم|ذوق|كويس|ممتاز|لطيف|راقي)(?: جدا| اوي)?|(?:لا )?(?:مش|مو) (?:محتاج|عايز|عاوز)(?:ه|ين)? (?:اي )?حاجه(?: تاني| تانيه| دلوقتي)?)(?=\s|$)/g;
  // … «وزنه كام» · «كام كيلو» ask no price: how much of something else (decision 17)
  const KAM = /(^|\s)([وف]?(?:ال)?(?:وزن|عمر|ضمان|عدد|حمول|قوه|قوت|درج|رقم|سمك|تخان|سرع|ساع)[؀-ۿ]{0,3} )كام(?=\s|$)|(^|\s)كام(?= (?:كيلو|كجم|جرام|سنه|سنين|سنوات|شخص|فرد|نفر|وات|لمبه|درج|ادراج|رف|رفوف|نوع|انواع|موديل|شكل|فرع|فروع|مره|مرات|دور|ساعه|ساعات|كرسي|كراسي|جزء|طبق|طبقه|عين|باب)(?=\s|$)| قطع(?:ه)? (?:في|فيه|فيها|جوه|بالطقم)(?=\s|$))/g;
  // … and «هكلمك بعد كام يوم» · «مستني من كام يوم» · «هاخد كام يوم افكر» count some days, they ask for none (decision 32)
  const SOME_DAYS = /((?:^|\s)[وف]?[هح]ا?(?:كلم|رد|رجع|قول|بعت|عدي|حول|دفع|خد|فكر|شوف|طلب|قرر|حدد)[؀-ۿ]*(?:\s(?![وف]?[هنامت]{0,2}ستن)[؀-ۿ]+){0,3}?)\s(?:(?:بعد|في|خلال) )?كام يوم(?=\s|$)|(^|\s)(?:من|كل|بقالي|بقالنا) كام يوم(?=\s|$)/g;
  // «متوفر منها اسود؟» asks whether there is a black one, not whether there is one (decision 33)
  const hue = (items, h, t) => (h && h.r.to === 'customers' && h.r.el === 'products' && h.r.d === 'stock' && said(t).some((w) => forms(w).has('@لون'))
    ? Object.assign({}, h, { was: h.r, r: arr(items).find((r) => r && r.to === 'customers' && r.on && r.kind === 'ask' && r.el === 'products' && arr(r.modes).includes('colors')) || h.r }) : h);
  const smart = (items, to, t0, dict) => hue(items, sense(items, to, t0, dict), String(t0 || ''));
  const sense = (items, to, t0, dict) => {
    const mine = to === 'customers'; const t = mine ? String(t0 || '').replace(COURIER, ' شكرا ').replace(NOISE, ' ').replace(KAM, '$1$2$3').replace(SOME_DAYS, '$1$2').replace(/\s+/g, ' ').trim() : t0;
    const m = match(items, to, t); const weak = mine && !!m && (WEAK.has(m.nk) || (!!m.r.gen && more(t) > m.nk.split(' ').length)); // («عايزه اعرف هييجي امتي» asks when, not «عندي سؤال»)
    if (m && !weak && !(mine && soft(m))) return Object.assign({}, m, { via: '' });
    const x = mine ? rest(m && !weak ? (' ' + t + ' ').replace(m.nk, ' ').replace(bareOf(m.nk), ' ') : t) : t; // what he says beside his «صباح الخير»
    const d = weak ? x : dictOf(x, dict); const m2 = d !== x ? match(items, to, d) : null; if (m2 && !(mine && soft(m2))) return Object.assign({}, m2, { via: 'dict' });
    if (!mine) return null;
    const m3 = loose(items, to, x) || (d !== x ? loose(items, to, d) : null); if (m3 && !(weak && !m3.nk.includes(' '))) return Object.assign({}, m3, { via: 'words' });
    const f = fix(items, to, x); const m4 = f !== x ? match(items, to, f) || loose(items, to, f) : null; if (m4 && !soft(m4) && !(weak && (WEAK.has(m4.nk) || m4.r.gen))) return Object.assign({}, m4, { via: 'typo' });
    return m || m2 ? Object.assign({}, m || m2, { via: '' }) : null;
  };
  // ------ who wrote it decides who is read first (2026-12-23-autoreply-customers.md decision 25): the team's own replies, then what Claude added and
  // nobody looked at yet, then the phrases learned from the messages themselves — each round only when the one before found nothing, or only a
  // greeting or a word as general as «كام», or one word among many it doesn't know (`doubt`). The makers and the team: their items, then a learned phrase said as it is (as before)
  const added = (r) => !!r && r.by === 'claude' && r.ok !== true;
  const thin = (h) => !h || soft(h) || !!h.r.gen || WEAK.has(h.nk);
  function read(items, to, t, dict, learned) {
    const all = arr(items); const mine = to === 'customers'; const m = smart(mine ? all.filter((r) => !added(r)) : all, to, t, dict);
    if (m && !(mine && (thin(m) || doubt(m, t)))) return m;
    const live = new Map(); all.forEach((r) => { if (r && r.to === to && r.on) live.set(String(r.id), r); });
    if (!mine) {
      if (m) return m; const w = ' ' + norm(String(t || '').replace(/[0-9٠-٩]/g, ' ')).replace(/[^؀-ۿa-z]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
      for (const l of arr(learned)) { const p = norm(l && l.phrase); const r = p && live.get(String(l.item)); if (r && w.includes(' ' + p + ' ')) return { r, k: p, sc: 0, nk: p, via: 'learned' }; }
      return null;
    }
    const a = all.some(added) ? smart(all.filter(added), to, t, dict) : null; if (a && !thin(a)) return a;
    const said = new Map(); arr(learned).forEach((l) => { const id = String((l && l.item) || ''); if (l && l.phrase && live.has(id)) { if (!said.has(id)) said.set(id, []); said.get(id).push(String(l.phrase)); } });
    // the reply it means with the learned phrases for its words (a thank-you said in new words is still only a thank-you: `softly`)
    const L = Array.from(said, ([id, keys]) => { const r = live.get(id); return Object.assign({}, r, { keys, keysEn: [], gen: false, first: false, learnt: true, softly: r.kind === 'reply' && !r.el && !taughtKey(r) && arr(r.keys).some((k) => SOFT.test(norm(k)) || GLAD.test(norm(k))) }); });
    const l = L.length ? smart(L, to, t, dict) : null; const hit = l && { r: live.get(String(l.r.id)), k: l.k, sc: l.sc, nk: l.nk, via: 'learned' };
    return (l && !thin(l) ? hit : null) || m || a || hit;
  }
  // ------ a customer's words in another order, with a word between them or with an ending (decision 13) — read only when nothing matched as written
  // the forms of a word: without «ال», a joined و / ف / ب / ل and «ه · ها · ي · كم …» — and the main word of the ones that say the same
  const SAY = Object.create(null); const same = (main, l) => l.split(' ').forEach((w) => { SAY[w] = main; });
  same('اوردر', 'طلبي طلبيه طلبيتي طلبيتنا طلبنا طلب الطلب اوردري اوردرات اوردراتي order');
  same('امتي', 'امتا امته امتين ايمتي ايمتا ايمته متي'); same('فين', 'وين لفين منين فينه فينها');
  same('يوصل', 'هيوصل هتوصل بيوصل بتوصل توصل حيوصل حتوصل هيجي هييجي هتيجي هيجيلي هييجيلي هتجيلي هتيجيلي هيجيلنا يجي ييجي يجيلي ييجيلي تيجي حيجي هيوصلني هتوصلني يوصلني توصلني هيوصلي يوصلي هيوصلنا يوصلنا');
  same('ميعاد', 'معاد موعد'); same('ضروري', 'بكره بكرا بسرعه'); same('اعدل', 'تعدل تعدلوا تعدلي تعدلولي نعدل اعدله اعدلها عدل عدلوا عدلولي تعديل'); same('اغير', 'تغير تغيروا تغيري نغير هغير اغيره اغيرها غيروا غيرولي تغيير'); same('اكتب', 'يتكتب تتكتب تكتبوا تكتبولي بتكتبوا اكتبوا اكتبولي نكتب مكتوب'); same('استلم', 'هستلم حستلم هستلمه هستلمها استلمه استلمها هنستلم نستلم بستلم'); same('يوم', 'ايام يومين');
  same('ادفع', 'بدفع هدفع حدفع ندفع هندفع ادفعه ادفعها'); same('ارجع', 'ارجعه ارجعها ارجعهم ارجعو هرجع هارجع هرجعه هرجعها يرجع يترجع بيترجع بترجع ترجع نرجع ارجاع استرجاع');
  same('ابدل', 'ابدله ابدلها ابدلهم استبدل استبدله استبدلها هبدل هابدل يتبدل بيتبدل تتبدل استبدال تبديل'); same('اطلب', 'هطلب اطلبه اطلبها اطلبهم نطلب بطلب');
  same('عايز', 'عايزه عايزين عايزا عاوز عاوزه عاوزين عاوزا عوز عوزه محتاج محتاجه محتاجين محتاجا حابب حابه حابين اريد نريد ابغي بدي'); same('ينفع', 'ممكن يمكن اقدر نقدر بينفع هينفع يصلح');
  same('فيه', 'عندكم عندكو عندك لديكم معاكم متاح متاحه متاحين متوفر متوفره متوفرين موجود موجوده موجودين يوجد');
  same('لون', 'الوان لونه لونها لونهم');
  same('@لون', 'اسود سودا سوده ابيض بيضا بيضه بيج رمادي زيتي اخضر خضرا ازرق زرقا كحلي احمر حمرا بني دهبي ذهبي فضي وردي بينك كشمير موف بنفسجي برتقالي اصفر صفرا نبيتي تركواز لبني جملي هافان black white beige grey gray gold silver pink blue red green brown');
  const forms = (w) => {
    if (/^(?:وصلكم|جالكم|بعت|دفعت|حولت|محوله|نفذوا|عندي|عندنا)/.test(w)) return new Set([w]); // «وصلكم الاوردر؟» is no «وصل نص الاوردر»
    const out = new Set(); const add = (x) => { if (x.length >= 2) { out.add(x); if (SAY[x]) out.add(SAY[x]); } };
    const cut = [w]; if (/^[؀-ۿ]{3,}و$/.test(w)) cut.push(w + 'ا'); const a = /^(?:وال|فال|بال|كال|ال|لل|عال)([؀-ۿ]{3,})$/.exec(w); if (a) cut.push(a[1]); const b = /^[وفبل]([؀-ۿ]{3,})$/.exec(w); if (b) { cut.push(b[1]); const c = /^ال([؀-ۿ]{3,})$/.exec(b[1]); if (c) cut.push(c[1]); }
    for (const x of cut) { add(x); const e = /^([؀-ۿ]{3,}?)(?:هم|ها|ه|كم|كو|ك|نا|ي)$/.exec(x); if (e) { add(e[1]); if (e[1].endsWith('ت') && e[1].length >= 4) add(e[1].slice(0, -1) + 'ه'); } }
    return out;
  };
  const meet = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
  const LITTLE = new Set(['بتاعي', 'بتاعتي', 'بتاعنا', 'بتاعتنا', 'بتاع', 'بتاعت', 'انا', 'احنا', 'يا', 'هو', 'هي', 'هما', 'ده', 'دي', 'دول', 'دا', 'كده', 'طب', 'طيب', 'بقي', 'بقا', 'يعني', 'ان', 'انه', 'اللي', 'the', 'my', 'a', 'is', 'it']);
  const NOT = new Set(['مش', 'مو', 'لم', 'ما', 'مفيش', 'مافيش', 'محدش', 'ماحدش', 'لو', 'افرض', 'بدون', 'no', 'not', 'if', 'dont', 'didnt']);
  // («في خصم» = «فيه خصم», «في الصوره» isn't; «عايز 3 قطع» = «عايز عدد» — a day, a size, a price or a street is no number of pieces)
  const UNIT = /^(?:ايام|يوم|ساعه|ساعات|جنيه|جنيهات|ج|الف|الاف|سم|سنتي|متر|مم|كيلو|كجم|جرام|شهر|شهور|اسبوع|اسابيع|سنه|سنين|سنوات|دقيقه|دقايق|مره|مرات|شخص|فرد|درجه|وات|لتر|x|في|فيه|by|cm|m|kg|egp|le|days?|weeks?|months?|hours?)$/;
  const BEFORE = /^(?:يوم|الساعه|ساعه|مقاس|المقاس|بعد|قبل|خلال|رقم|الرقم|اوردر|الاوردر|سعر|السعر|ب|عماره|شقه|دور|الدور|شارع|ش|طول|عرض|ارتفاع|قطر|عمق|فوق|تحت|اقل|اكتر|حدود|x|في|فيه|by|order|size|day|number)$/;
  const said = (t) => String(t || '').replace(/[^؀-ۿa-z0-9]+/g, ' ').split(' ').filter((w) => w && !LITTLE.has(w)).map((w, i, L) => (w === 'في' && L[i + 1] && !/^(?:ال|لل|[0-9٠-٩])/.test(L[i + 1]) ? 'فيه'
    : /^[0-9٠-٩]{1,3}$/.test(w) && !UNIT.test(L[i + 1] || '') && !BEFORE.test(L[i - 1] || '') && !/^[0-9٠-٩]+$/.test((L[i - 1] || '') + (L[i + 1] || '')) ? (Number(w.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632))) >= 20 ? 'كميه' : 'عدد') : w)); // (thirty chairs are a quantity)
  const KEYS = new WeakMap(); // an item's keywords cut once
  const cutKeys = (r) => {
    const all = arr(r.keys).concat(arr(r.keysEn)); const sig = all.join('|'); const had = KEYS.get(r); if (had && had.sig === sig) return had.L;
    const L = all.map((k) => ({ k, nk: norm(k) })).filter((x) => x.nk).map((x) => { const all = said(x.nk); const w = all.filter((y) => forms(y).size); const c = w.map(forms);
      if (c.length > 1) c.forEach((f) => { if (f.has('لون')) f.add('@لون'); }); return { k: x.k, nk: x.nk, w, c, no: all.some((y) => NOT.has(y) || y === 'حد') }; }).filter((x) => x.c.length && !x.no);
    KEYS.set(r, { sig, L }); return L;
  };
  const PREP = new Set(['لحد', 'قبل', 'بعد', 'علي', 'من', 'عن', 'مع', 'الي', 'بين', 'زي']); // «مش هكون في البيت لحد الساعه 5» is no «لحد البيت»
  // … «عندي صوره لمكتبه عايزه انفذها» is no «عايزه صوره», «نقلت شقه جديده ومحتاج الاوردر» no «اوردر جديد» (decision 33)
  const LATER = new Set(['جديد', 'جديده', 'تاني', 'تانيه', 'غلط', 'كله', 'كلها']); const turned = (x, at) => x.w.some((w, i) => (forms(w).has('عايز') && i + 1 < x.w.length && at[i + 1] < at[i]) || (LATER.has(w) && i > 0 && at[i] < at[i - 1]));
  function loose(items, to, t0) {
    const t = String(t0 || '').replace(/(?:^| )رقم(?:ه|ها)? ?#?[0-9٠-٩]+(?= |$)/g, ' '); const S = said(t); if (!S.length || S.length > 40) return null; const L = S.map(forms); let best = null;
    for (const r of arr(items)) {
      if (!r || r.to !== to || !r.on || r.gen || r.first) continue;
      const fact = r.kind === 'ask' && r.el === 'products' && r.d === 'details' && !arr(r.modes).includes('style');
      for (const x of cutKeys(r)) {
        const n = x.c.length; if (WEAK.has(x.nk) || apart(x.nk, t) || (r.d === 'cancel' && WHO_CANCEL.test(t)) || (r.d === 'return' && BACK.test(t))) continue; if (n === 1 && !(fact && !x.nk.includes(' '))) continue;
        // each word of the keyword in a place of its own, all of them near each other — and no «مش» among them («مش عارفه هستلم» is no «مش هستلم»)
        const at = []; const ok = x.c.every((f) => { const i = L.findIndex((g, j) => !at.includes(j) && meet(f, g)); if (i < 0) return false; at.push(i); return true; });
        if (!ok || turned(x, at) || x.w.some((w, i) => PREP.has(w) && (i + 1 < n ? at[i + 1] < at[i] || at[i + 1] - at[i] > 2 : at[i] < at[i - 1]))) continue; const a = Math.min(...at); const b = Math.max(...at); if (b - a > (n > 2 || x.w.some((w) => ASKED.has(w)) ? n + 1 : x.c.some((f) => f.has('فيه')) ? 1 : 2) || S.slice(Math.max(0, a - 1), b).some((w) => NOT.has(w))) continue;
        const sc = scoreOf(r, x.nk, to); if (soft({ r, nk: x.nk }) || (r.kind === 'reply' && GLAD.test(x.nk))) continue;
        if (!best || sc > best.sc) best = { r, k: x.k, sc, nk: x.nk };
      }
    }
    return best;
  }
  // «قصدك: …؟» for a customer (decision 16): the items whose keyword his few words nearly say — half of what he says is in it (one shared word only
  // when it is all he says, or one of the shop's own: «اوردر الكنبه»), and more than half of it is in what he says; the words any sentence has don't count. Better no question than a strange one
  const LIGHT = new Set(('عايز عايزه عاوز عاوزه فيه في ينفع ممكن اقدر علي من عن مع الي لحد لو بعد قبل بين زي كمان تاني تانيه حاجه حاجات غير غيره كل اي بعض واحد واحده اعمل نعمل يعمل عمل ازاي امتي فين ليه ايه مين كام قد هل كان كانت كنت يكون تكون لازم محتاج دلوقتي النهارده بكره امبارح لسه اوي جدا خالص بس عشان علشان لان ولا او ثم كده برضه بردو معايا معاكم عندي عندكم عندنا ليا ليكم لكم لي له منه منها عليه عليها فيها بيه بيها انت انتي انتو انتوا حضرتك اعرف عرفت قول قولي قولولي شايف اشوف ابعت بعت خلاص شويه '
    + 'سؤال اسال اساله استفسار استفسر بخصوص خصوص بالنسبه عملته عملتها طلبته طلبتها المفروض مفروض موضوع يعني طبعا اكيد احسن افضل the my your is are do does can could you i it to for of on in and or not what how when where why which me we').split(' '));
  const ASKED = new Set(['كام', 'امتي', 'فين', 'ازاي', 'ايه', 'مين', 'ليه', 'how', 'when', 'where', 'why', 'who']);
  const MAIN = new Set('اوردر شحن شحنه توصيل بوسطه مندوب سعر عربون خصم عرض عروض مقاس لون خامه ارجع مرتجع استرجاع ابدل استبدال تقسيط دفع ادفع فاتوره order shipping delivery price size color colour refund return exchange deposit discount'.split(' '));
  function close(items, to, t, dict) {
    const L0 = said(rest(String(t || '').replace(NOISE, ' '))); const all = L0.map(forms); const S = Array.from(new Set(L0)).filter((w) => w.length > 1 && w !== 'عدد' && w !== 'كميه' && !LIGHT.has(w) && !NOT.has(w) && !/^[0-9٠-٩]+$/.test(w)); if (!S.length || S.length > 5) return [];
    const L = S.map((w) => ({ w, f: forms(w) })).filter((x) => !Array.from(x.f).some((y) => LIGHT.has(y) && y !== 'فيه')); if (!L.length) return [];
    L.forEach((x) => { const d = dictOf(x.w, dict); if (d !== x.w) forms(d).forEach((y) => x.f.add(y)); });
    const out = []; const iff = /(?:^| )[وف]?(?:لو(?! ?سمحت)|افرض|افترض|اذا|if) /.test(String(t || '')); // «العربون بيرجع لو غيرت رايي» asks for no request
    for (const r of arr(items)) {
      if (!r || r.to !== to || !r.on || r.gen || r.first || (iff && (r.kind === 'req' || r.el === 'tickets')) || soft({ r, nk: norm(arr(r.keys)[0]) })) continue;
      let best = 0;
      for (const x of cutKeys(r)) {
        const c = x.w.map((w, i) => ({ w, f: x.c[i] })).filter((y) => y.f && !LIGHT.has(y.w)); if (!c.length || apart(x.nk, t)) continue;
        const hit = c.filter((y) => L.some((g) => meet(y.f, g.f))).length; const his = L.filter((g) => c.some((y) => meet(y.f, g.f))); const of = his.length;
        if (hit / c.length <= 0.5 || of / L.length < 0.5) continue; const own = his.some((g) => meet(g.f, MAIN));
        // «مين اللي عامله» is no «عامله كام»: the keyword's own question is said too, unless the thing itself is («اوردر الكنبه» = «فين الاوردر»)
        if (!own && x.w.some((w, i) => ASKED.has(w) && !all.some((g) => meet(g, x.c[i])))) continue;
        if (of === L.length || of >= 2 || own) best = Math.max(best, of * 10 + hit / c.length + 1 / (10 + x.nk.length));
      }
      if (best) out.push({ r, sc: best + (r.kind === 'req' ? -0.05 : 0) });
    }
    return out.sort((a, b) => b.sc - a.sc).slice(0, 3).map((x) => x.r);
  }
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
  const words = (s) => norm(franco(plain(s)).replace(/[؟،؛٪]/g, ' ').replace(/([؀-ۿ])\1{2,}/g, '$1').replace(/([a-z])\1{3,}/gi, '$1'))
    .replace(/(^|[^؀-ۿ])((?:وال|بال|فال|ال|لل|و|ف|ب|ل)?)(?:اوردار|اوردور|اوردير|اودر|اردر|اوردرر|اوردز)(?=(?:ي|نا|ات|ه|ك|كم)?(?:$|[^؀-ۿ]))/g, '$1$2اوردر')
    .replace(/(^|\s)(?:اد ايه|ادايه|اديه|قديه|قدايه|قد اي|اد اي|اد ا)(?=\s|$)/g, '$1قد ايه').replace(/(^|\s)ب كام(?=\s|$)/g, '$1بكام')
    .replace(/(^|\s)(سعر|عرض|طول|مقاس|لون|شكل|وزن|حجم|ارتفاع)و(?=\s|$)/g, '$1$2ه').replace(/(^|\s)ح(?=[يتن](?:وصل|جي|يجي|ستلم|بعت|شحن|خلص|دفع|طلب|رجع|رد))/g, '$1ه').replace(/(^|\s)الغو(?=\s|$)/g, '$1الغوا'); // («عرضو» · «حيوصل» · «الغو»)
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
  // a customer's greeting and courtesy words: off before the rest is read again (decision 14)
  const END = '(?=$|[^؀-ۿa-z0-9])'; const BEG = '(^|[^؀-ۿa-z0-9])';
  const HELLO = new RegExp(BEG + '(?:(?:و?عليكم )?(?:ال)?سلام(?: ?(?:و)?عليكم)?(?: ?و ?رحم[هت] ?الله)?(?: (?:تعالي ))?(?: ?و ?بركاته)?|(?:يسعد )?(?:صباح|مساء|مسا|صباحو|مساءو) (?:ال)?(?:خير(?:ات)?|نور|فل|ورد|جمال|سعاده|عسل|هنا)(?: عليكم| عليكو)?|صباحك?م? (?:فل|خير)|اهلا(?: و ?سهلا)?(?: بي(?:ك|كم|كو))?(?: بحضرت?كم?)?(?: بكم)?|اهلين|مرحبا(?: بي?كم)?|هاي|هالو|الو|هلا|ازي(?:ك|كم|كو| حضرت?كم?| حضراتكم)|اخبارك(?:م|و)?(?: ايه)?|كيف(?:ك|كم| الحال| حالك(?:م)?)|جمعه مباركه|كل سنه وانت(?:م|و|ي|وا)?(?: طيب(?:ين|ه)?)?|كل عام وانت(?:م|و|ي)?(?: بخير)?|رمضان (?:كريم|مبارك)|عيد(?:كم|كو)? (?:سعيد|مبارك)|hi+|hello+|hey+|good (?:morning|evening|afternoon|day)|dear(?: sir| team| all)?)' + END, 'g');
  const POLITE = new RegExp(BEG + '(?:(?:لو|اذا) سمحت(?:ي|م|وا|و|تي|تم|تو)?|من فضلك(?:م|و)?|بعد اذن(?:ك|كم|كو| حضرت?كم?| حضراتكم)|لو تكرمت(?:م|ي|وا|و)?|يا ?فندم|حضرتك(?:م|و)?|حضراتكم|يا ?(?:استاذ(?:ه)?|باشا|هندسه|بشمهندس(?:ه)?|جماعه|شباب|معلم|ريس|حبيبي|حبيبتي|حبايبي|بنات)|معلشي?|بليز|please|plea?se?|pl[sz]|kindly|sir|madam)' + END, 'g');
  const rest = (t) => String(t || '').replace(COURIER, ' شكرا ').replace(HELLO, '$1 ').replace(HELLO, '$1 ').replace(/^[^؀-ۿa-z0-9]*(?:(?:انت|انتي|انتو|انتوا|انتم|حضرتك|حضراتكم) )?عامل(?:ه|ين)? ايه(?=$|[^؀-ۿ])/, ' ').replace(POLITE, '$1 ').replace(POLITE, '$1 ').replace(/^[^؀-ۿa-z0-9]+/, '').replace(/\s+/g, ' ').trim();
  // how many of its words say something (a name after «يا» doesn't)
  const more = (t) => said(rest(t).replace(/(^|\s)يا (?:مدام |استاذ[ه]? |انسه |دكتور[ه]? |حاج[ه]? )?[؀-ۿ]{2,}/g, ' ')).filter((w) => w.length > 1).length;
  // … how many name something («عندي استفسار عن المنتج» names nothing yet, «عندي سؤال عن الاوردر» does)
  const subject = (t) => said(rest(t)).filter((w) => w.length > 1 && w !== 'عدد' && w !== 'كميه' && !LIGHT.has(w) && !NOT.has(w) && !/^(?:ال)?منتج(?:ات)?(?:كم|كو|ك)?$/.test(w)).length;
  // … and one word any sentence has («في» · «امتي» · «مش»), as it is written after norm()
  const light = (w) => LIGHT.has(w) || NOT.has(w) || LITTLE.has(w);
  // how sure a match is (decision 31): the words he says that the reply's own never use. A reply found on one word («لون» · «المندوب») with two of them
  // beside it — or on an inquiry's phrase with five — is mostly about something else («عجبتني بس اللون مش اللي طلبته»): on a thousand real messages nine
  // of ten answers like that were wrong. It is sure when he starts with its word («مقاس السجاده الصوف»), asks by it («الكرسي ده خامته ايه») or ends with
  // it («الابجوره الطويله متوفره») and no «مش» is in what is left — a product's name may be long; a request's phrase («الغي الاوردر») brings its details
  // with it, and the site's own message about a product and what the messages themselves taught it are sure too
  const OWN = new WeakMap(); const SIGN = new Set(['ليه', 'لو', 'بس', 'why', 'if']); const PRICE = /^(?:بكام|بكم)$/; const ASKS_IT = new Set(['كام', 'ايه', 'اي', 'قد', 'ازاي', 'how', 'what']);
  const OURS = new Set('قاهره جيزه اسكندريه طنطا منصوره زقازيق اسيوط سوهاج قنا اقصر اسوان منيا فيوم بورسعيد اسماعيليه سويس دمياط دقهليه شرقيه غربيه منوفيه بحيره قليوبيه مطروح غردقه شرم عريش حلوان اكتوبر زايد تجمع معادي هرم فيصل ساحل محافظه cairo giza alexandria'.split(' ').concat(['موقع', 'منتج', 'منتجات', 'اوردر', 'قطعه', 'صفحه', 'استلام', 'تسليم', 'صبح', 'بليل', 'ليل', 'عصر', 'ضهر', 'مغرب', 'website', 'product', 'order', 'item'])); // (a place he names, and what every message of ours has)
  const EN = new Set('a an have has had with without any some this that these those there please want would like know need about be been was were am im will if from get got at by also just so much many more tell hi hello thanks thank ask let us our one ones all buy see if its thats'.split(' '));
  const ownOf = (r) => {
    const all = arr(r.keys).concat(arr(r.keysEn), r.name || ''); const sig = all.join('|'); const had = OWN.get(r); if (had && had.sig === sig) return had.S;
    const S = new Set(OURS); all.forEach((k) => said(norm(k)).forEach((w) => forms(w).forEach((f) => S.add(f)))); OWN.set(r, { sig, S }); return S;
  };
  const doubt = (h0, t, raw) => {
    const h = h0 && h0.was ? Object.assign({}, h0, { r: h0.was }) : h0;
    if (!h || h.r.to !== 'customers' || h.via === 'learned' || h.via === 'link' || taughtKey(h.r) || h.r.gen || soft(h) || /https?:\/\/\S*\/product\//i.test(String(raw || ''))) return false;
    if (NEG.test(h.nk)) return false; // «ماوصلتش» · «مرديتوش»: the word says it all
    const own = ownOf(h.r); const key = ' ' + h.nk + ' '; const W = said(rest(String(t || '').replace(NOISE, ' '))); const any = (w, S) => S.has(w) || Array.from(forms(w)).some((f) => S.has(f));
    const L = Array.from(new Set(W)).filter((w) => w.length > 1 && w !== 'عدد' && w !== 'كميه' && !/[0-9٠-٩]/.test(w)); const no = L.filter((w) => (NOT.has(w) || SIGN.has(w)) && !key.includes(' ' + w + ' '));
    const odd = L.filter((w) => !NOT.has(w) && !SIGN.has(w) && !any(w, LIGHT) && !EN.has(w) && !any(w, own)); if (h.nk.includes(' ') && !WEAK.has(h.nk)) return h.r.kind !== 'req' && no.length + odd.length >= 5;
    if (odd.length <= (h.r.el === 'products' ? 8 : 3) && no.every((w) => w === 'لو' || w === 'if') && !WEAK.has(h.nk)) {
      const K = forms(h.nk); const first = L.find((w) => (!any(w, LIGHT) && !EN.has(w)) || any(w, own)); const at = W.findIndex((w) => w.includes(h.nk) || meet(forms(w), K));
      if (PRICE.test(h.nk) || (h.r.d === 'cancel' && at > 0 && forms(W[at - 1]).has('عايز')) || (first && any(first, own)) || (at >= 0 && (ASKS_IT.has(W[at + 1]) || ASKS_IT.has(W[at - 1]) || (h.r.d === 'stock' && (/^(?:is|are) /.test(String(t)) || W.slice(at + 1).every((w) => any(w, LIGHT))))))) return false;
    }
    return no.length + odd.length >= (h.via === 'dict' || h.via === 'typo' ? 3 : 2); // (his own word for it, or a slip of it, is one of the odd ones)
  };
  // … and whether he asks or wants something
  const ASK = new RegExp(BEG + '[وف]?(?:بكام|بكم|كام|امتي|امتا|ايمتي|متي|فين|وين|هل|ايه|ليه|ازاي|كيف|مين|عايز(?:ه|ين)?|عاوز(?:ه|ين)?|محتاج(?:ه|ين)?|ممكن|ينفع|اقدر|نقدر|عندكم|عندكو|فيه|متاح(?:ه)?|متوفر(?:ه)?|موجود(?:ه)?|اريد|حابب|حابه|نفسي|ياريت|اعرف|استفسار|استفسر|سؤال|اسال|how|what|when|where|why|which|can|could|do|does|is|are|want|need|would|looking for)' + END);
  const asks = (t) => /[؟?]/.test(String(t || '')) || ASK.test(rest(t));
  // the customer wants a person (decision 15) — beside the page's own words («كلم حد» …): whole words, said as a wish or a request
  const PERSON = new RegExp(BEG + '[وف]?(?:' + ['(?:ال)?خدمه (?:ال)?(?:عملاء|زباين|زبائن)', '(?:حد|احد|موظف|شخص|مسؤول|مسئول)(?: \\S+){0,2} (?:يكلمني|يكلمنا|يتواصل|يتصل|يتكلم معايا)',
    '(?:اكلم|نكلم|اتكلم مع|اتواصل مع|هكلم|اوصل ل)(?: \\S+)? ?(?:حد|احد|شخص|موظف|مسؤول|مسئول|الاداره|المدير|مدير|الفريق)', '(?:اتواصل|نتواصل|التواصل|اتكلم|نتكلم|الاتصال) (?:معاكم|معاكو|معاك|معكم|بيكم|بكم|بيكو|معاهم)', '(?:اكلمكم|اكلمكو|اكلمك|نكلمكم|اتصل بيكم|اتصل بيكو|اتصل بيك|اتصل بكم)',
    '(?:رقمكم|رقمكو|ارقامكم|ارقامكو|تليفونكم|تليفونكو|تلفونكم|تلفونكو|نمرتكم)', '(?:ال)?(?:رقم|ارقام|نمره) (?:تليفونكم|تليفونكو|تلفونكم|موبايلكم|(?:ال|لل)?تواصل|(?:ال)?واتس(?:اب)?|ارضي|اكلم\\S*|اتواصل|اتصل|حد|الشركه|خدمه)',
    '(?:ممكن|عايزه?|عاوزه?|محتاجه?|ابعتو?لي|ادوني|اديني|هاتو?ا?|فيه|في|عندكم) (?:ال)?(?:رقم|نمره|تليفون|تلفون) ?(?:ال)?(?:تليفون|تلفون|موبايل|ل?ل?تواصل)?' + '(?=$|[^؀-ۿ0-9 ]| (?:حضرتك|حضراتكم|ل|لل|عشان|علشان|اكلم|اتواصل|اتصل))',
    '(?:برجاء|رجاء|الرجاء|ياريت|يا ريت|يرجي|ارجو|ارجوا|نرجو|ممكن|عايزه?|عاوزه?|محتاجه?|سرعه) (?:سرعه )?(?:ال)?(?:تواصل|اتصال|تتواصل\\S*|تتصل\\S*|تكلم\\S*|تواصلو\\S*|اتصلو\\S*|حد يكلم\\S*)', '[يت]?ت?تواصلو?ا? (?:معايا|معانا|معي)', '[يت]?ا?تصلو?ا?[يه]? (?:بيا|بي|عليا|بينا|علينا)', '(?:كلموني|كلمونا|تكلموني|يكلموني|تكلمني|تكلميني|تكلمونا|كلميني|رنوا عليا|رن عليا)', '(?:ممكن|ياريت|طب|طيب) كلمني', '(?:كلمني|كلميني|اتصل|اتصلي|اتصلوا|رن|رني|رنوا) (?:علي|ع) ?(?:(?:ال)?رقم(?:ي)?|ال(?:موبايل|تليفون|تلفون|واتس(?:اب)?)|\\+?[0-9٠-٩]{5,})', '(?:ممكن|عايزه?|عاوزه?|محتاجه?) (?:مكالمه|اتصال)', 'مكالمه تليفون(?:يه)?', '(?:ال)?خط (?:ال)?ساخن', '(?:رقم|نمره|تليفون|موبايل) (?:ال)?(?:مندوب|سواق|كابتن|سائق)', '(?:ال)?(?:مندوب|سواق) (?:رقمه|تليفونه|نمرته)', '(?:حد|احد|شخص)(?: \\S+){0,2} (?:يتابع معايا|يتابعني|يساعدني|يفهمني|يشرحلي)',
    'customer (?:service|support|care)', 'call cent(?:er|re)', '(?:real |live |an? )?(?:agent|human|representative|operator)', 'real person', '(?:انت|انتي|ده|دا|هو|هو ده|حضرتك|ولا) (?:بوت|روبوت|رد الي|رد تلقائي|برنامج|سيستم)', '(?:بوت|روبوت) ولا', '(?:انا )?بكلم مين', 'مين (?:معايا|بيرد|بيكلمني)', '(?:اسمك|اسم حضرتك) ايه', '(?:are you|is this) an? (?:bot|robot|human|person)', '(?:speak|talk|chat) (?:to|with) (?:someone|somebody|an?|your|the|customer|any)', '(?:your|a|any) (?:phone|contact|whatsapp|mobile|telephone) (?:number|no)', '(?:call|contact|phone) me', 'someone (?:to )?(?:call|contact|help|speak)', 'can i call'].join('|') + ')' + END);
  const person = (t, hit) => { const m = PERSON.exec(rest(t)); if (!m) return ''; const w = m[0].replace(/^[^؀-ۿa-z0-9]+/, '').trim(); const mk = hit ? norm(hit.k) : ''; return mk && (mk.includes(w) || (hit.r.kind === 'reply' && hit.r.after && hit.r.after.act === 'human')) ? '' : w; };
  // an address, a phone or a number alone: the answer to a question somebody asked (decision 16)
  const PLACE = /(?:^|[^؀-ۿa-z])(?:و|ب|ف|ل)?(?:ال|لل)?(كومباوند|كمباوند|كمبوند|كومبوند|كومباند|compound|فيلا|فيلات|شقه|عماره|عماير|عقار|برج|دور|شارع|بوابه|مجاوره|حي|بلوك|ميدان|امام|بجوار|جنب|بجانب|خلف|متفرع|تقاطع|طابق|مدينه|محافظه|منطقه|street|st|building|apartment|apt|floor|villa|block|district)(?=$|[^؀-ۿa-z])/g;
  const info = (s) => {
    const raw = plain(s); const t = words(raw); if (!t || /[؟?]/.test(raw)) return '';
    if (/^[+0-9٠-٩][0-9٠-٩\s+()./-]*$/.test(t)) return 'number';
    const L = said(rest(t)); const place = new Set(); let m; PLACE.lastIndex = 0; while ((m = PLACE.exec(t))) { place.add(m[1]); PLACE.lastIndex -= 1; }
    if (/(?:^|[^0-9٠-٩])\+?[0-9٠-٩]{10,14}(?:$|[^0-9٠-٩])/.test(t) && L.length <= 9 && !ASK.test(t)) return 'phone';
    if (/(?:^|\s)(?:فين|بكام|كام|ازاي|امتي|هل|ليه|ايه|ينفع|اغير|غير|غيروا|تغيير|عدل|تعديل|where|how|change)(?=\s|$)/.test(t)) return '';
    if (place.size < 3 && /(?:^|\s)(?:ولا|[وف]?[بهح]ت(?!لاق|شوف|عد|دخل|طلع[^و])[؀-ۿ]{2,}وا)(?=\s|$)/.test(t)) return ''; // («بتطلعوا الحاجه لحد الشقه ولا تحت العماره» asks us, «هتلاقوا الباب» gives directions)
    return (/لوكيشن/.test(t) && HIS_PLACE.test(t)) || place.size >= 3 || (place.size >= 2 && L.length <= 25) || (/^(?:ال)?عنوان(?:ي)?(?= |$)/.test(rest(t)) && L.length >= 4) ? 'address' : '';
  };
  // another business's broadcast or away message, sent to our number: never answered (decision 18)
  const ROBOT = /عملا[ءئ]?نا الكرام|عميلنا العزيز|عزيزي العميل|عزيزتي العميله|عملاء? .{0,20}الكرام|شكرا ل(?:تواصل|اتصال)ك(?:م)? (?:مع|ب)|اهلا بك(?:م)? في (?!اكبر نادي)|مرحبا بك(?:م)? في|نتشرف ب(?:زيارت|خدمت)ك|(?:سنقوم|سيتم|سوف نقوم) ب?ال?رد|سنعاود الاتصال|رساله (?:تلقائيه|اليه)|thank(?:s| you) for (?:contacting|reaching|messaging)|we(?: are|'re)? (?:currently )?(?:unavailable|away)|how can we help you|auto(?:matic|mated)? ?reply/;
  const robot = (t) => ROBOT.test(String(t || ''));
  // the customer is upset (2026-12-23-autoreply-customers.md decision 9): said before any price or shipping word is read — «لو معجبنيش» and «افرض طلع
  // وحش» are questions, «مش وحش» is no complaint
  const W = (l) => new RegExp('(?:^|[^؀-ۿa-z0-9])[وف]?(?:' + l.join('|') + ')(?=$|[^؀-ۿa-z0-9])');
  const UPSET = W(['(?:و)?(?:مش|مو) (?:زي|شبه|نفس) (?:ما في )?(?:ال)?(?:صوره?|صور|وصف|اعلان|موقع)', '(?:جالي|جاني|جالنا|جاي|جايه|جايلي|جايالي|وصلني|وصلتني|وصلي|طلع|طلعت|طالع|طالعه|بعتولي|بعتوا|بعتولنا|جت|جه|جات|وصل|وصلت|استلمت|استلمته|استلمتها)(?: \\S+){0,3} (?:مختلف(?:ه)?|غلط|مش نفس|مش زي|مش ده|مش دي|مش هو|مش هي|غير اللي|غير الي|اصغر من|اكبر من|مش مظبوط(?:ه)?|مش اللي)', 'مزعج(?:ه)?', 'بتته?ربوا?|بتهربوا?', 'مش راضي(?:ه|ين)? (?:ترد|يرد|تردوا|يردوا|تكلم|تتكلم)\\S*', 'كل (?:اسبوع|يوم|مره|شويه) (?:بتقول|تقول|بيقول|يقول)\\S*', '(?:التعامل|خدمه|خدمتكم|الخدمه|الخدمات)(?: \\S+){0,2} (?:سي[ئءي]ه?|زفت|بطي[ئءي]ه?|وحش(?:ه)?|مزعج(?:ه)?|صعب)', 'بطي[ئءي]ه? (?:اوي|جدا|خالص)', 'اي كلام', '(?:م)?محدش (?:قالي|قالنا|بلغني|بلغنا)', 'مقول?توش', 'ليه (?:ما)?(?:قولتوش|بلغتونيش)', 'مش معقول(?:ه)?', '(?:مش|غير) طبيعي(?:ه)?', 'حرام عليكم', 'حسبي الله', '(?:غير|مش) مطابق(?:ه)?', 'مختلف(?:ه)? (?:خالص )?عن ال(?:صوره|صور|وصف)', 'مش (?:ده |دي )?(?:اللي|الي|للي) (?:انا )?طلبته?ا?', 'مش عاجب(?:ني|اني|نا)', '(?:م)?ا?عجبتنيش|(?:م)?ا?عجبنيش',
    'وحش(?:ه)?(?: اوي| جدا| خالص)?', 'سي(?:ئ|ء|ي)(?:ه)?(?: اوي| جدا)?', 'سئ(?:ه)?', 'سيئه?', 'اسو[اءئ]', 'ل?رد(?:اءه|ائه|يئه?|يءه?)', 'مش ماشي مع ال(?:جوده|سعر)', '(?:ال)?جوده (?:قليله|ضعيفه|زفت)', 'زعلان(?:ه)?(?: .{0,12})?', 'زعلني', 'زعلتوني', '(?:م)?تضايق(?:ه|ت)?', 'اتضايقت', 'متضايق(?:ه)?', 'نصب', 'نصابين', 'حراميه', 'غش(?:اشين)?', 'مهزله', 'استهتار', 'مقرف(?:ه)?', 'حمايه المستهلك',
    'هشتكي(?:كم|كو)?', '(?:هعمل|هقدم|اعمل|اقدم) (?:فيكم )?شكو[يه]', 'فين فلوسي', 'عايزه? فلوسي', '(?:ال)?(?:فلوس(?:ي)?|مبلغ) (?:لسه )?(?:ما|م)?(?:رجعتش|رجعش|اترجعتش|اترجعش|اتحولتش|اتحولش|تحولتش|تحولش|حولتش|وصلتش|وصلش|جتش|جاتش|نزلتش)', 'رجعوا?(?:لي)? (?:ال)?فلوس(?:ي)?', 'خساره (?:ال)?فلوس(?:ي)?', 'مش محترمين', 'كدابين', 'بتضحكوا علينا', 'اخر مره (?:اطلب|اشتري)', 'محسوب(?:ه)? مرتين',
    '(?:so |very )?disappoint(?:ed|ing)', 'dis+ap+ear', 'terrible', 'horrible', 'awful', '(?:bad|poor|cheap) (?:quality|experience|service)', 'scam', 'fraud', 'you lied', 'lying', 'lies?', 'liars?', 'ashamed', 'unacceptable', 'unprofessional', 'worst', 'never again', 'first(?: \\S+){0,6} (?:and|&)(?: \\S+){0,3} last', 'unhappy', '(?:not|isnt|wasnt) (?:happy|satisfied|pleased)',
    'not (?:the same (?:as|item|product)|what i ordered)', '(?:not|nothing) (?:like|as|similar to|matching)(?: \\S+){0,3} (?:photos?|pictures?|pics?|website|description|images?|ad)', 'different (?:from|than)(?: \\S+){0,3} (?:photos?|pictures?|pics?|website|description|images?|ad|ordered)', 'nothing like', 'received(?: \\S+){0,16} (?:different|wrong)', 'refund my money', 'want my money back']);
  // «لو معجبنيش» · «افرض طلع وحش» are questions, «مش وحش» no complaint — each counts for the words after it only
  const NOT_YET = /(?:^|[^؀-ۿa-z0-9])[وف]?(?:لو|افرض|افترض|اذا|خايف|خايفه|ممكن يطلع|ممكن تطلع|if|in case|afraid)(?: |$)/; const NO = /(?:^|[^؀-ۿa-z0-9])[وف]?(?:مش|مو|مفيش|مافيش|not|no|never) ?$/;
  // … 'money' = he wants money back that didn't come, or threatens: the team at once, even when the message names a return
  const MONEY = W(['فين فلوسي', 'عايزه? فلوسي', '(?:ال)?(?:فلوس(?:ي)?|مبلغ) (?:لسه )?(?:ما|م)?(?:رجعتش|رجعش|اترجعتش|اترجعش|اتحولتش|اتحولش|تحولتش|تحولش|حولتش|ترجع)', 'رجعوا?(?:لي)? (?:ال)?فلوس(?:ي)?', 'ترجع(?:ه|وا|و|ولي|يلي)? (?:ال)?فلوس(?:ي)?', 'ل?(?:ال)?استرداد (?:ال)?(?:مبلغ|فلوس(?:ي)?)', 'refund my money', 'want my money back', 'حمايه المستهلك', 'نصابين', 'حراميه']);
  const upset = (t) => {
    const x = rest(t); const says = (re) => { const g = new RegExp(re.source, 'g'); let m; while ((m = g.exec(x))) { const before = x.slice(0, m.index); if (!NOT_YET.test(before + ' ') && !NO.test(before)) return true; g.lastIndex = m.index + 1; } return false; };
    return says(MONEY) ? 'money' : says(UPSET) ? 'upset' : '';
  };
  // «تمام» · «حاضر» · «ان شاء الله» · «مفيش مشكله» — an answer to somebody, no question: nothing to say back
  const ACK = new Set(['تمام', 'تمم', 'اوك', 'اوكي', 'اوكيه', 'ok', 'okay', 'k', 'حاضر', 'ماشي', 'طيب', 'طب', 'خلاص', 'نعم', 'ايوه', 'ايوا', 'اه', 'اها', 'لا', 'لاء', 'لأ', 'no', 'yes', 'sure', 'كده', 'كدا', 'ان', 'شاء', 'شاءالله', 'الله', 'باذن', 'بامر', 'باذنالله', 'يافندم', 'فندم', 'افندم', 'يا', 'حضرتك', 'اكيد',
    'انتظاركم', 'انتظارك', 'انتظار', 'منتظر', 'منتظره', 'منتظرين', 'موفقين', 'موفق', 'هفكر', 'هشوف', 'هقرر', 'هرد', 'وهرد', 'هبلغكم', 'وهبلغكم', 'هكلمكم', 'وهكلمكم', 'عليكم', 'في', 'done', 'noted', 'perfect',
    'مفيش', 'مافيش', 'مشكله', 'ولا', 'يهمك', 'العفو', 'بالظبط', 'بالضبط', 'مظبوط', 'صح', 'كويس', 'جدا', 'حالا', 'ثواني', 'بس', 'من', 'فضلك', 'النهارده', 'بكره', 'خير', 'problem', 'fine', 'great', 'good', 'الحمد', 'لله', 'حلو', 'اوي', 'هو', 'ده', 'دي']);
  // … «طب تمام هستني» · «ماشي بس بسرعه» too — while «مستنيه» alone is a nudge; and «سوري بعت بالغلط» asks nothing
  const WAITS = new Set(['هستني', 'هنستني', 'هستناكم', 'مستنيه', 'مستني', 'مستنيين', 'مستنياكم', 'مستنيكم', 'بسرعه', 'سريعا']); const SAID_OK = /^(?:تمام|تمم|اوك|اوكي|اوكيه|ok|okay|حاضر|ماشي|طيب|خلاص|اكيد|نعم|ايوه)$/;
  const PARDON = /^(?:سوري|اسف|اسفه|معلش|معلشي|sorry)(?: جدا| اوي)?(?: (?:بعت(?:ها|ه|تها|ته)? بالغلط|بالغلط|مش قصدي|علي (?:ال)?ازعاج|ازعجتكم|ازعجتكو|ازعجتك))?$/;
  const ack = (s) => { const L = words(s).replace(/[^؀-ۿa-z0-9]+/g, ' ').trim().split(' ').filter(Boolean); if (/[؟?]/.test(String(s))) return false; if (PARDON.test(L.join(' '))) return true;
    return L.length > 0 && L.length <= 6 && L.every((w) => ACK.has(w) || WAITS.has(w)) && (!L.some((w) => WAITS.has(w)) || L.some((w) => SAID_OK.test(w))) && !/^(هو|ده|دي|من فضلك)( |$)/.test(L.join(' ')); };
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
  const hello = (t) => /^(?:و?عليكم |و?ال)?(?:سلام|صباح|مساء|مسا |اهلا|مرحبا|هاي|هلا|ازي|hi|hello|hey|good )/.test(String(t || ''));
  // what a customer is told when his message goes to the team (decisions 4, 9, 14 and 16 of 2026-12-23-autoreply-customers.md)
  const LINES = {
    got: ['وصلتنا رسالتك 🙏 الفريق هيراجعها ويرد عليك هنا. ولو عندك سؤال اكتبه وهجاوبك على طول.', 'We got your message 🙏 the team will review it and reply here. If you have a question, type it and I will answer right away.'],
    gotHi: ['أهلًا بحضرتك 👋 وصلتنا رسالتك، والفريق هيراجعها ويرد عليك هنا. ولو عندك سؤال اكتبه وهجاوبك على طول.', 'Welcome 👋 we got your message, and the team will review it and reply here. If you have a question, type it and I will answer right away.'],
    sorry: ['آسفين جدًا على اللي حصل 🙏 رسالتك وصلت للفريق دلوقتي، وهيراجعوها ويردوا عليك هنا. ولو معاك صورة أو رقم الأوردر ابعته عشان نحلها أسرع.', 'We are so sorry about this 🙏 the team has your message now — they will review it and reply here. A photo or your order number helps us solve it faster.'],
  };
  // «عندي سؤال» · «عايز أطلب حاجة» (decision 19): the choices under a customer's general inquiry / request — a place («ask:products:details:price»), a
  // person, or the reply that has a keyword («سعر الشحن»); only what is on
  const GENERAL = {
    ask: [['سعر منتج', 'Price of a product', 'ask:products:details:price'], ['أوردري', 'My order', 'ask:orders:status'], ['سعر الشحن', 'Shipping cost', 'سعر الشحن'], ['الاسترجاع والاستبدال', 'Returns & exchange', 'سياسه الاسترجاع'], ['أكلّم حد من الفريق', 'Talk to someone', 'human']],
    req: [['أوردر جديد', 'New order', 'req:add:order'], ['تعديل في أوردري', 'Change my order', 'req:edit:order'], ['إلغاء الأوردر', 'Cancel my order', 'req:cancel:order'], ['مرتجع', 'Return', 'req:return:product'], ['تبديل', 'Exchange', 'req:exchange:product'], ['عندي مشكلة', 'I have a problem', 'req:problem:order'], ['أكلّم حد من الفريق', 'Talk to someone', 'human']],
  };
  const general = (items, kind) => {
    const L = arr(items).filter((x) => x && x.to === 'customers' && x.on && !x.gen); const has = (f) => L.some(f);
    const to = (w) => { if (w === 'human') return w; const [k, a, b, c] = w.split(':');
      if (k === 'ask') return has((x) => x.kind === 'ask' && x.el === a && x.d === b && (c ? arr(x.modes).includes(c) : !arr(x.modes).length)) ? w : '';
      if (k === 'req') return has((x) => x.kind === 'req' && x.d === a && x.el === b) ? w : '';
      const r = L.find((x) => x.kind === 'reply' && arr(x.keys).some((y) => norm(y) === w)); return r ? 'reply:' + r.id : ''; };
    return GENERAL[kind === 'req' ? 'req' : 'ask'].map(([label, labelEn, w]) => ({ label, labelEn, to: to(w) })).filter((c) => c.to);
  };
  const api = { norm, isEn, bareOf, dictOf, match, smart, read, loose, close, handoff, person, plain, franco, words, fix, rest, more, subject, light, asks, soft, doubt, info, robot, hello, LINES, general, ack, upset, wordless, site };
  root.IBArMatch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
