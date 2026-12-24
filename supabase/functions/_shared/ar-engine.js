/* Ibtekr — «الرد الآلي»'s engine: what the system does with one message (docs/superpowers/plans/2026-12-06-autoreply-live.md phase 3 —
   decisions 14–17). Pure — no database, no sending: `_shared/ar-run.ts` reads the conversation, calls decide(), writes `ar_runs` /
   `ar_states` / `ar_learned` and sends what it says (or, with the master switch off, only logs it — decision 15).

     IBArEngine.decide(input) → { what, code, item, say, handoff, learn, after, state }
       input: { aud: customers | makers | team, level: manager | employee | viewer, role, text, items, settings,
                state (ar_states.flags), now: { ms, day: 'YYYY-MM-DD' (Cairo), min: minutes of the Cairo day }, lastHuman: ms | null, open,
                parts: the separate messages of a run read as one — `text` is them joined; one of them alone may pick a choice }
       what   — ar_runs.what: reply · ask · req · menu · handoff · outside · hold · scope · approval · ext (a line Claude wrote)
       code   — why (ar_runs.code): asked · not_understood · info · later · out_of_role · hours · member · handed · file · no_words · bot · upset · null
       say    — [{ tpl, en, choices }] the messages to send, their variables ({العميل} …) filled by the runner
       handoff — null · { mgr: true } (a member's own role manager) · { role, level } (settings.unk.to of the audience)
       learn  — null · { how: menu | human | mgr, message, about? } — «السيستم اتعلّم», the message masked (decision 16); about = what he asks, in
                two to four words (Claude's — 2026-12-23-autoreply-customers.md decision 23)
       after  — null · 'ticket' · 'human' — what the reply asks after it (the request itself waits for phase 5)
       state  — the conversation's new flags: { seen, menu, handed, handedAt, choices, night }
     IBArEngine.mask(text)          → digits, e-mails and links as ••• (never a phone in «السيستم اتعلّم»)
     IBArEngine.inHours(settings, min) / nightOf(settings, now)

   Phase 3 answers the replies only: an inquiry or a request is found and logged, then handed to the team like a message nobody understood
   (`code = 'later'`) until phases 4 and 5 (decision 17). Phase 4 — `input.answer` (the audiences answered, 4a customers · 4b makers · 4c team): an inquiry is
   `what = 'ask'` with `ask: { el, d, mode, retry }` and a `fallback` (the team — or, the product asked for once and still not found, what
   nobody understood); the runner reads its data (_shared/ar-read.ts) and fills its text, or sends the fallback. Its follow-up choices
   («ask:el:d:mode») answer about the same product / order (`state.ctx`), «pick:order:<id>» picks one of his open orders (decision 19), and the
   message after «ابعتلي اسم المنتج» (`state.need = 'product'`) is that product (decision 20); «period:<key>» answers the inquiry that asked
   for a period (4b — `ask.period`, decision 26); nobody understood it → the general choices once, then the team — a member to his
   role's manager (decision 16).
   A customer's message nothing here understood — or understood by one word among many the reply doesn't know (`doubt` — the reply's id, decision 31) —
   carries `unread` (the message, masked) in its result: the runner may ask Claude (2026-12-23-autoreply-customers.md decisions 21–23 —
   _shared/ar-brain.js) and decide again with what he found, checked, in `input.brain`:
     { act: 'match', item } the reply / inquiry / request it is — it goes the same road as if its word was said · { act: 'answer', text, textEn, item }
     a line written from our own replies (what: 'ext') · { act: 'choose', items } «قصدك: …؟» · { act: 'upset' } the upset customer's road ·
     { act: 'team' } the team is told · { act: 'none' } nothing was asked. */
import './ar-match.js';

(function (root) {
  'use strict';
  const M = root.IBArMatch;
  const arr = (v) => (Array.isArray(v) ? v : []);
  const str = (v) => String(v == null ? '' : v);
  const HOUR = 3600000;
  const minOf = (hm, def) => { const m = /^(\d{1,2}):(\d{2})$/.exec(str(hm)); return m ? Number(m[1]) * 60 + Number(m[2]) : def; };
  // the working hours (Cairo): from ≤ now < to — a night shift (to before from) wraps midnight
  const inHours = (s, min) => { const f = minOf(s && s.from, 540); const t = minOf(s && s.to, 1320); return f === t ? true : f < t ? min >= f && min < t : min >= f || min < t; };
  // one «we answer in the morning» line a night: the night is named by the day it started
  const nightOf = (s, now) => { const f = minOf(s && s.from, 540); if (now.min >= f) return now.day; const d = new Date(now.day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
  // (a single digit inside a Franco word is a letter — «m7tag» · «btb3to» — and stays: nobody's number has one digit)
  const mask = (t) => str(t).replace(/https?:\/\/\S+|www\.\S+/gi, '•••').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '•••')
    .replace(/(?<=[a-z])[2356789](?![0-9٠-٩])|(?<![0-9٠-٩])[2356789](?=[a-z])/gi, (d) => String.fromCharCode(0xE100 + Number(d)))
    .replace(/[0-9٠-٩][0-9٠-٩\s+()-]*[0-9٠-٩]|[0-9٠-٩]/g, '•••').replace(/(•••\s*)+/g, '••• ')
    .replace(/[\uE102-\uE109]/g, (c) => String(c.charCodeAt(0) - 0xE100)).trim().slice(0, 500);
  // … a customer's words as somebody else may read them (2026-12-23-autoreply-customers.md decision 22): masked, and without the line that is an address or a
  // phone — '' when that is all of it
  const clear = (text) => { const M = root.IBArMatch; const t = str(text).trim(); return !t || M.info(t) ? '' : t.split('\n').filter((l) => !M.info(l)).map(mask).filter(Boolean).join('\n').slice(0, 500); };
  const LABELS = {
    ask: ['أسأل عن حاجة', 'Ask about something'], req: ['أطلب حاجة', 'Request something'],
    human: ['أكلّم حد من الفريق', 'Talk to someone'], mgr: ['ابعت سؤالي لمديري', 'Send my question to my manager'],
  };
  const MENU = ['مش فاهمك أوي 🙏 تحب:', "Sorry, I didn't quite get that 🙏 would you like to:"];
  // phase 5 (decision 41): a request — its details (the message after its text), then «تأكيد» — then the approval or the team
  const REQ_CONFIRM = ['هبعت طلبك «{الطلب}» للفريق بالتفاصيل دي:\n«{التفاصيل}»\n\nأبعته؟', 'I\'ll send your request «{الطلب}» to the team with these details:\n«{التفاصيل}»\n\nSend it?'];
  const REQ_CHOICES = [{ label: 'تأكيد', labelEn: 'Confirm', to: 'req:yes' }, { label: 'إلغاء', labelEn: 'Cancel', to: 'req:no' }];
  const REQ_SENT = ['تمام 👌 طلبك «{الطلب}» اتبعت، وهنرد عليك هنا أول ما يتراجع.', 'Done 👌 your request «{الطلب}» was sent — we\'ll reply here once it\'s reviewed.'];
  const REQ_TEAM = ['تمام 👌 طلبك «{الطلب}» اتبعت للفريق وهيتواصلوا معاك هنا.', 'Done 👌 your request «{الطلب}» went to the team — they\'ll get back to you here.'];
  const REQ_DROP = ['تمام، لغيت الطلب 👌 لو احتجت حاجة تانية ابعتلي.', 'OK, I dropped the request 👌 message me if you need anything else.'];
  // a request's details as they go on: no phone (a run of 8 or more digits), no braces, no markup — an order number stays
  const details = (t) => str(t).replace(/\+?[0-9٠-٩][0-9٠-٩\s-]{7,}[0-9٠-٩]/g, '•••').replace(/[{}<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
  // a customer's picture / voice note / link / «؟؟» with no words (2026-12-23-autoreply-customers.md decision 4)
  const GOT_IT = M.LINES.got;
  // … and after his «صباح الخير» (decision 14)
  const GOT_HI = M.LINES.gotHi;
  const TALK = 72 * HOUR; // a member of the team answered him in the last three days: what he writes is most likely the rest of that talk (decision 16)
  // a customer who is upset (decision 9): the team at once, before any price or shipping word in his message is answered — with a request opened
  const SORRY = M.LINES.sorry;
  const CARE = ['problem', 'damaged', 'return', 'exchange', 'cancel']; // the requests that already take a complaint, with its details
  const QUESTION = /[؟?]/; const QWORD = /^(بكام|بكم|كام|امتي|فين|هل|ايه|ليه|ازاي|مين|how|what|when|where|why)( |$)/;
  const TO_MGR = ['مش قادر أجاوبك على ده 🙏 بعت سؤالك لمديرك «{المدير}»، وهيرد عليك هنا.', "I couldn't answer that 🙏 I sent your question to your manager {المدير}, who will reply here."];
  // decision 5 (Safwat 15 Dec — «طبق نفس الكلام بتاع الكلام الجديد في الرد الالي»): a message nothing matched — «قصدك: …؟» from this
  // audience's own replies first (by the words they share), the pick is learned (ar_phrase_teach); «لأ، حاجة تانية» = the general menu
  const MEAN = ['قصدك: 🙏', 'Did you mean: 🙏'];
  const MEAN_NO = { label: 'لأ، حاجة تانية', labelEn: 'No, something else', to: 'mean:no' };
  const STOP = new Set(['عايز', 'عايزه', 'عاوز', 'ممكن', 'لو', 'سمحت', 'ازاي', 'ايه', 'فين', 'امتي', 'امتى', 'انا', 'انت', 'حضرتك', 'عندي', 'عندك',
    'بتاع', 'بتاعي', 'بتاعتي', 'اللي', 'علي', 'على', 'من', 'في', 'مع', 'هو', 'هي', 'ده', 'دي', 'كده', 'يا', 'محتاج', 'اعرف', 'عن', 'بس', 'ولا', 'او']);
  const UNK = { text: 'أهلًا بحضرتك، إحنا في خدمتك 🙏 الفريق هيتواصل مع حضرتك في أقرب وقت ممكن.', textEn: 'Welcome! We are at your service 🙏 our team will get back to you as soon as possible.' };

  function decide(input) {
    const x = input || {}; const s = x.settings || {}; const aud = x.aud; const items = arr(x.items); const raw = str(x.text);
    const mine = aud === 'customers'; // (2026-12-23-autoreply-customers.md: the customers' words without the links and the files' marks)
    const t = mine ? M.words(raw) : M.norm(raw); const en = M.isEn(mine ? M.plain(raw) : raw); const now = x.now || { ms: 0, day: '', min: 720 };
    const boss = aud === 'team' && x.level === 'manager';
    const answers = arr(x.answer).includes(aud); // phase 4: this audience's inquiries are answered from the system's data (4a customers · 4b makers)
    const requests = arr(x.requests).includes(aud); // phase 5: this audience's requests are taken (details → «تأكيد» → the approval or the team)
    let st = Object.assign({ seen: false, menu: false, handed: false, handedAt: 0, choices: [], night: '', need: '', pending: '', ctx: {}, sheet: null, req: '', reqText: '' }, x.state || {});
    if (x.open === false) st = Object.assign(st, { menu: false, handed: false, handedAt: 0, choices: [] });
    const silence = (Number(s.silenceH) || 2) * HOUR; const human = Number(x.lastHuman) || 0;
    const res = (o) => Object.assign({ what: 'hold', code: null, item: null, say: [], handoff: null, learn: null, after: null }, o, { state: Object.assign({}, st, o.state || {}) });
    const unk = Object.assign({}, UNK, s.unk || {});
    const unkSay = () => [{ tpl: en && unk.textEn ? unk.textEn : unk.text, en: en && !!unk.textEn, choices: [] }];
    const target = () => (aud === 'team' && !boss ? { mgr: true } : (() => { const v = unk.to && unk.to[aud]; return Array.isArray(v) && v[0] ? { role: str(v[0]), level: str(v[1] || 'all') } : null; })());
    const handed = { menu: false, handed: true, handedAt: now.ms, choices: [], seen: true };
    // to the team: a member's to his role's manager (the line names him), the others with the handoff message of the audience
    const handoff = (what, code, item, learn) => res({ what, code, item, handoff: target(), learn: learn || null, state: handed,
      say: aud === 'team' && !boss ? [{ tpl: TO_MGR[en ? 1 : 0], en, choices: [] }] : unkSay() });

    // a member of the team answered lately — the system keeps quiet in the conversation (settings «السيستم يسكت بعد رد الموظف»)
    if (human && now.ms - human < silence) return res({ what: 'hold', code: 'member' });
    // with the team since the handoff and nobody answered yet (or the silence after his answer isn't over)
    if (st.handed && !(human > (Number(st.handedAt) || 0))) return res({ what: 'hold', code: 'handed' });
    if (st.handed) st = Object.assign(st, { handed: false, handedAt: 0, menu: false });
    // another business's broadcast or away message on our number: never answered (decision 18)
    if (mine && M.robot(t)) return res({ what: 'hold', code: 'bot' });
    if (!inHours(s, now.min) && s.outside !== 'normal') {
      if (mine && (M.ack(raw) || M.wordless(raw) === 'mark')) return res({ what: 'hold', code: 'no_words' }); // «تمام» at night opens nothing
      const night = nightOf(s, now); const line = str(s.outsideText).trim();
      const once = s.outside === 'note' && line && st.night !== night;
      return res({ what: 'outside', code: 'hours', say: once ? [{ tpl: line, en: false, choices: [] }] : [], state: { night, seen: true } });
    }

    const general = (kind) => items.find((r) => r && r.to === aud && r.on && r.gen && r.kind === kind) || null;
    const byId = (id) => items.find((r) => r && r.id === id && r.on && r.to === aud) || null;
    // the choices the system sent last: the person types one of them, or its number (WhatsApp sends them as numbered lines)
    const pickIn = (tt) => {
      const num = /^[0-9٠-٩]$/.test(tt) ? Number(tt.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) : 0;
      let p = (num && arr(st.choices)[num - 1]) || arr(st.choices).find((c) => { const l = M.norm(c && c.label); return l && (tt === l || tt === M.norm(c.labelEn) || (l.length >= 4 && tt.includes(l))); });
      // «محتاج المعلومات دي في شيت؟» (4c2 — decision 29): a plain yes / no typed is its answer too
      if (!p && st.sheet && arr(st.choices).some((c) => c && c.to === 'sheet:yes')) {
        if (/^(اه|ايوه|ايوا|ايوة|اكيد|تمام|ماشي|ياريت|yes|yeah|yep|y|ok|sure)$/.test(tt)) p = { to: 'sheet:yes' };
        else if (/^(لا|لأ|لاء|مش محتاج|no|nope|n)$/.test(tt)) p = { to: 'sheet:no' };
      }
      // a request waiting for its «تأكيد» (phase 5): a plain yes / no typed is its answer too
      if (!p && requests && st.req === 'confirm' && st.pending) {
        if (/^(تاكيد|اكد|اه|ايوه|ايوا|اكيد|تمام|ماشي|ابعت|ابعته|yes|yeah|ok|confirm|send)$/.test(tt)) p = { to: 'req:yes' };
        else if (/^(الغاء|الغي|لا|لأ|لاء|مش عايز|no|cancel)$/.test(tt)) p = { to: 'req:no' };
      }
      return p || null;
    };
    const meantBefore = !!st.meant;
    let picked = pickIn(t);
    // a run of messages read as one (Safwat 15 Dec — docs/superpowers/plans/2026-12-15-autoreply-burst.md decision 3): one of them
    // on its own may be his pick — «3», then what he means in the next message — so each is read alone too, the first that picks wins
    if (!picked) { for (const p of arr(x.parts)) { const tp = mine ? M.words(str(p)) : M.norm(str(p)); if (tp && tp !== t) { picked = pickIn(tp); if (picked) break; } } }
    // what Claude found in a message nothing here understood (2026-12-23-autoreply-customers.md decision 23)
    if (mine && x.brain) { picked = null; return brained(x.brain); }
    if (picked) {
      const to = str(picked.to); st.choices = [];
      if ((to === 'req:yes' || to === 'req:no') && requests && st.req === 'confirm') {
        const r = byId(st.pending); const L = en ? 1 : 0; const text = str(st.reqText);
        if (to === 'req:no' || !r) return res({ what: 'req', code: 'dropped', item: r, say: [{ tpl: REQ_DROP[L], en, choices: [] }], state: { req: '', reqText: '', pending: '', choices: [], seen: true } });
        const appr = !!(r.approval && r.approval.on);
        return res({ what: 'req', code: appr ? 'approval' : 'ticket', item: r, request: { details: text, approval: appr },
          say: [{ tpl: (appr ? REQ_SENT : REQ_TEAM)[L].replace('{الطلب}', str(r.name).replace(/[{}]/g, '')), en, choices: [] }], state: { req: '', reqText: '', pending: '', choices: [], seen: true } });
      }
      if (to === 'mean:no') { const said = str(st.meanText); st.meanText = ''; return unknown(said); }
      if (to.startsWith('mean:')) { const r = byId(to.slice(5)); const said = str(st.meanText); st.meanText = '';
        if (r) { const out = route(r); out.learn = said ? { how: 'pick', message: said, item: r.id } : null; return out; } return unknown(said); }
      if (to === 'human' || to === 'menu:human' || to === 'menu:mgr') return handoff('handoff', 'asked');
      if (to === 'menu:ask' || to === 'menu:req') { const g = general(to.slice(5)); return handoff(to.slice(5), 'later', g); }
      if (to.startsWith('reply:')) { const r = byId(to.slice(6)); if (r) return route(r); }
      // one of the person's open orders (decision 19) → the inquiry that asked, about that order
      if (to.startsWith('pick:order:')) { st.ctx = Object.assign({}, st.ctx, { order: to.slice(11) }); const r = byId(st.pending); if (r) return route(r); }
      // the period asked for (4b — decision 26: «النهارده» · «الشهر ده» · «آخر أسبوعين») → the inquiry that asked, for that period
      if (to.startsWith('period:') && answers) { const r = byId(st.pending); if (r) return ask(r, false, to.slice(7), str(st.pick)); }
      // the team's «{الوضع}» asked for (4c — decision 31) → the inquiry that asked, in that mode (kept while its period is asked next)
      if (to.startsWith('mode:') && answers) { const r = byId(st.pending); if (r) return ask(r, false, '', to.slice(5)); }
      // «محتاج المعلومات دي في شيت؟» — yes: the same answer again as a sheet (its item, mode and period kept in `sheet`); no: that's it
      if (to === 'sheet:yes' && answers && st.sheet) { const r = byId(str(st.sheet.id)); const sh = st.sheet;
        if (r) return res({ what: 'sheet', item: r, ask: Object.assign({ el: str(r.el), d: str(r.d), mode: str(arr(r.modes)[0] || ''), retry: false }, sh.ask || {}), say: [], state: { sheet: null, choices: [], seen: true } }); }
      if (to === 'sheet:no') return res({ what: 'hold', code: 'sheet_no', state: { sheet: null, choices: [], seen: true } });
      // an inquiry's follow-up («المقاس» after the price) → that inquiry, about the same product / order
      if (to.startsWith('ask:') && answers) { const [, el, d, mode] = to.split(':'); const r = askOf(el, d, mode); if (r) return route(r); }
      // «اطلب دلوقتي» · «عندي مشكلة» under a customer's reply → that request itself (decision 11)
      if (to.startsWith('req:') && requests && mine) { const [, d, el] = to.split(':'); const r = items.find((y) => y && y.to === aud && y.on && y.kind === 'req' && !y.gen && y.d === d && y.el === el); if (r) return route(r); }
      if (/^(ask|req):/.test(to)) return handoff(to.slice(0, 3), 'later');
    }

    // «تمام» · «حاضر» · «مفيش مشكله» — nothing is asked (decision 10); a question the system waits for its answer reads it first (picked, above)
    if (mine && M.ack(raw) && !(requests && st.req === 'details' && st.pending)) return res({ what: 'hold', code: 'no_words' });
    // a customer's message with no words (2026-12-23-autoreply-customers.md decision 4): a picture, a voice note, a link or «؟؟» goes to the
    // team with one line — said once in the silence's hours, and the system still answers the next words he writes; an emoji or a sticker
    // is no question. (A picture that is a request's details stays its details.)
    const bare = mine ? M.wordless(raw) : '';
    if (bare === 'mark') return res({ what: 'hold', code: 'no_words' });
    if (bare === 'file' && !M.site(items, aud, raw, null) && !(requests && st.req === 'details' && st.pending)) {
      if (Number(st.fileAt) && now.ms - Number(st.fileAt) < silence) return res({ what: 'hold', code: 'file' });
      return res({ what: 'handoff', code: 'file', handoff: target(), say: [{ tpl: GOT_IT[0], en: false, choices: [] }], state: { fileAt: now.ms, seen: true } });
    }

    // «قصدك» is offered once: anything typed after it but its choices clears it (and the menu comes instead)
    st.meant = false; st.meanText = '';
    // the team's replies, what Claude added, then the phrases learned (ai_phrases — x.learned [{ phrase, item }]): IBArMatch.read
    const said0 = t ? M.read(items, aud, t, s.dict, x.learned) : null;
    const hit = mine ? M.site(items, aud, raw, said0) : said0; // decision 3: the site's button = everything about its product
    // one word among many the reply doesn't know is no sure answer (decision 31) — unless one of the messages read as one says it by itself
    const alone = (p) => { const w = M.words(str(p)); const h = w && w !== t ? M.read(items, aud, w, s.dict, x.learned) : null; return !!h && h.r.id === hit.r.id && !M.doubt(h, w, str(p)); };
    const sure = !!hit && (!mine || !M.doubt(hit, t, raw) || arr(x.parts).some(alone));
    const toPerson = () => !!t && !!(M.handoff(s.handoff, t, hit) || (mine && M.person(t, hit))); // the page's words, and a customer's own (decision 15)
    // the product's name / link asked for (decision 20): the next message is it — unless it says something else the system knows
    if ((st.need === 'product' || st.need === 'maker') && st.pending) {
      const r = byId(st.pending); st.need = '';
      if (r && (!sure || hit.r.id === r.id) && !toPerson()) return ask(r, true); // («ترابيزه قهوه خشب زان» is a name, no question about the wood)
    }
    // the governorate asked for («الشحن لأي محافظة؟» — decision 7): the next message is it, unless it says something else the system knows
    if (st.need === 'gov' && st.pending) { const r = byId(st.pending); st.need = ''; if (r && (!sure || hit.r.id === r.id || (hit.r.kind !== 'req' && !QUESTION.test(raw) && t.split(' ').length <= 3)) && !toPerson()) { const out = route(r); out.again = true; return out; } }
    st.need = '';

    // a request's details (phase 5): the next message is them — unless it is the handoff word or another thing the system knows
    if (requests && st.req === 'details' && st.pending) {
      const r = byId(st.pending); st.req = '';
      // (a customer's answer names things the replies know — «عايزة لون اخضر بدل الابيض» is no question about the colours: it is the details, and
      // «تأكيد» shows them first — unless he asks something, thanks, or starts another request. 2026-12-23-autoreply-customers.md decision 6)
      const other = sure && r && hit.r.id !== r.id && (!mine || hit.r.kind === 'reply' || QUESTION.test(raw) || QWORD.test(t) || (hit.r.kind === 'req' && t.startsWith(hit.nk)));
      if (r && !other && !toPerson() && details(raw)) return confirmReq(r, details(raw));
    }
    if (st.req === 'confirm') { st.req = ''; st.reqText = ''; } // anything else than its answer drops the request asked

    // … unless what he wrote is a request the system takes with its details (a damaged product, a return)
    const upset = mine && t ? M.upset(t) : '';
    if (upset && !(upset !== 'money' && requests && hit && hit.r.kind === 'req' && !hit.r.gen && CARE.includes(str(hit.r.d)))) return sorry();
    if (toPerson()) return handoff('handoff', 'asked');
    // an address, a phone or a number alone answers somebody (decision 16) — «المعرض» in an address is no question about the showroom
    const fact = mine ? M.info(raw) : '';
    if (fact && !(hit && (sure || care(hit.r)) && (hit.r.kind === 'req' || fact !== 'address'))) return told('info', null);
    // … and a greeting, or a thank-you, with something after it that the system doesn't know is not a greeting alone (decision 14)
    const left = mine && hit && M.soft(hit) ? M.more(t) : 0;
    if (left >= 2 && (hit.r.first || (left >= 3 && M.asks(t)))) return unknown();
    if (hit) { st.seen = true; return sure ? route(hit.r) : unsure(hit.r); }
    // the first message with no known word and no question — just a hello → the first-message welcome (a customer's that names something in two
    // words is Claude's to read first, when he is on: `unread` — 2026-12-23-autoreply-customers.md decision 21)
    if (!st.seen) {
      st.seen = true; const fr = welcome();
      const asked = mine && (M.asks(t) || M.close(items, aud, M.rest(t), s.dict).length > 0); // «اوردر الكنبه» · «ينفع تتغلف» — a question in two words is no hello (decision 14)
      if (fr && t && !asked && !/[؟?]/.test(raw) && t.split(' ').filter(Boolean).length <= 3) return Object.assign(route(fr), mine && M.subject(t) >= 2 ? { unread: legible() } : {});
    }
    return unknown();

    function care(r) { return requests && r.kind === 'req' && !r.gen && r.d !== 'cancel' && CARE.includes(str(r.d)); } // a complaint: asked for its details whatever else is said
    function welcome() { return items.find((r) => r && r.to === aud && r.on && r.kind === 'reply' && r.first && !r.gen) || null; }

    function route(r) {
      // the team: a reply of other roles isn't his — «ده مش من شغل دورك»
      if (aud === 'team' && arr(r.forRoles).length && x.role !== 'admin' && !arr(r.forRoles).includes(x.role)) {
        const sc = (s.def && s.def.scope) || {}; return res({ what: 'scope', code: 'out_of_role', item: r, say: [{ tpl: str(sc.text || 'ده مش من شغل دورك يا {العضو} 🙏'), en: false, choices: [] }], state: { seen: true, choices: [] } });
      }
      if (r.kind === 'ask' && !r.gen && answers) return ask(r, false);
      if (r.kind === 'req' && !r.gen && requests) return askReq(r);
      if (r.gen && mine) return genOf(r);
      if (r.gen || r.kind === 'ask' || r.kind === 'req') return handoff(r.kind, 'later', r);
      if (r.approval && r.approval.on) return handoff('approval', 'later', r);
      const useEn = en && !!str(r.textEn).trim(); const choices = arr(r.choices).filter((c) => c && c.label && c.to).slice(0, 10);
      const act = r.after && r.after.act; const wait = r.timing && r.timing.mode === 'wait' ? Math.max(1, Number(r.timing.n) || 1) * (r.timing.unit === 'h' ? 60 : 1) : 0;
      const out = res({ what: 'reply', item: r, say: [{ tpl: useEn ? r.textEn : r.text, en: useEn, choices, wait }], after: act === 'ticket' || act === 'human' ? act : null,
        state: { seen: true, menu: false, choices } });
      if (act === 'human') { out.handoff = target(); out.state = Object.assign(out.state, handed); }
      return out;
    }
    // a customer's general item (decision 19): what does he want to ask / request — the question itself already in his message = not understood
    function genOf(r) {
      if (r.kind === 'ask' && !picked && M.more(t) >= 4 && M.subject(t)) return unknown();
      const choices = M.general(items, r.kind);
      const useEn = en && !!str(r.textEn).trim();
      return res({ what: 'reply', item: r, say: [{ tpl: useEn ? r.textEn : r.text, en: useEn, choices }], state: { seen: true, menu: false, choices } });
    }
    // what Claude found (x.brain — checked by _shared/ar-brain.js): the item goes its own road, a line of his is sent as it is, and what he
    // couldn't answer is the team's — what the system was waiting for before (a choice, a name, details) is over: this was none of it
    function brained(b) {
      const asked = st.need ? str(st.pending) : ''; const met = !!st.seen; // the inquiry that asked him for a name (a product, a governorate) just before
      st = Object.assign(st, { menu: false, meant: false, meanText: '', need: '', pending: '', req: '', reqText: '', choices: [], seen: true });
      const r = b.item ? byId(str(b.item)) : null; const said = str(b.said);
      if (b.act === 'match' && r) {
        if (asked === r.id && r.kind === 'ask' && answers) return ask(r, true); // it asked once and this wasn't it: read without it, or the team
        const out = route(r); if (asked === r.id) out.again = true; return out;
      }
      if (b.act === 'answer' && str(b.text).trim()) { const useEn = en && !!str(b.textEn).trim(); return res({ what: 'ext', item: r, say: [{ tpl: useEn ? str(b.textEn) : str(b.text), en: useEn, choices: [] }] }); }
      if (b.act === 'choose') { const L = arr(b.items).map((id) => byId(str(id))).filter(Boolean).slice(0, 3); if (L.length > 1 && !en) return meaning(L, said); if (L.length === 1) return route(L[0]); }
      if (b.act === 'upset') return sorry();
      if (b.act === 'none') { const fr = met ? null : welcome(); return fr ? route(fr) : res({ what: 'hold', code: 'info' }); } // a hello of his own words
      return told('not_understood', said ? { how: 'human', message: said, about: str(b.about).slice(0, 60) } : null);
    }
    // found by one word among many the reply doesn't know (decision 31): Claude reads the message first, when he is on. Without him a complaint still asks
    // for its details, and anything else is what nobody understood — a wrong reply said with confidence is worse than none
    function unsure(r) {
      const said = legible(); // ('' = an address or a phone in it: nobody else's to read — decision 22)
      return Object.assign(care(r) ? Object.assign(route(r), said ? { unread: said } : {}) : unknown(), { doubt: str(r.id) });
    }
    // «قصدك: …؟» — up to three of the audience's own items, the message kept for the pick (it is learned then)
    function meaning(L, message) {
      const choices = L.map((r) => ({ label: str(r.name), labelEn: str(r.name), to: 'mean:' + r.id })).concat([MEAN_NO]);
      return res({ what: 'menu', code: 'meaning', say: [{ tpl: MEAN[0], en: false, choices }], state: { meant: true, meanText: message.replace(/•+/g, ' ').replace(/\s+/g, ' ').trim(), seen: true, choices } });
    }
    // a customer who is upset (decision 9): the team at once with a request, and one line that says sorry
    function sorry() {
      const r = items.find((y) => y && y.to === aud && y.on && y.kind === 'req' && !y.gen && y.d === 'problem' && y.el === 'order') || null;
      const out = handoff('handoff', 'upset', r); out.say = [{ tpl: SORRY[en ? 1 : 0], en, choices: [] }]; out.after = 'ticket'; return out;
    }
    // an inquiry the system answers from its data: the runner reads it and fills the text; can't → `fallback` (the team, or — the product
    // asked for once and still not found — what nobody understood)
    function ask(r, retry, period, pick) {
      const useEn = en && !!str(r.textEn).trim(); const choices = arr(r.choices).filter((c) => c && c.label && c.to).slice(0, 10);
      const fallback = retry ? unknown() : handoff('ask', 'later', r);
      return res({ what: 'ask', item: r, ask: Object.assign({ el: str(r.el), d: str(r.d), mode: str(arr(r.modes)[0] || ''), retry: !!retry }, period ? { period: str(period) } : {}, pick ? { pick: str(pick) } : {}), fallback,
        say: [{ tpl: useEn ? r.textEn : r.text, en: useEn, choices }], state: { seen: true, menu: false, choices, pending: r.id, need: '', pick: str(pick || '') } });
    }
    // a request (phase 5): its own text asks for its details; the next message is them
    function askReq(r) {
      const useEn = en && !!str(r.textEn).trim();
      return res({ what: 'req', code: 'asked', item: r, say: [{ tpl: useEn ? r.textEn : r.text, en: useEn, choices: [] }], state: { seen: true, menu: false, choices: [], pending: r.id, req: 'details', reqText: '' } });
    }
    function confirmReq(r, text) {
      const L = en ? 1 : 0;
      const tpl = REQ_CONFIRM[L].replace('{الطلب}', str(r.name).replace(/[{}]/g, '')).replace('{التفاصيل}', text);
      return res({ what: 'req', code: 'confirm', item: r, say: [{ tpl, en, choices: REQ_CHOICES }], state: { seen: true, menu: false, choices: REQ_CHOICES, pending: r.id, req: 'confirm', reqText: text } });
    }
    function askOf(el, d, mode) {
      return items.find((r) => r && r.to === aud && r.on && r.kind === 'ask' && !r.gen && r.el === el && r.d === d && (mode ? arr(r.modes).includes(mode) : !arr(r.modes).length)) || null;
    }
    // this audience's replies that share a word with the message (after the dictionary): up to 3, the most shared first
    function meaningsOf(message) {
      const words = (t0) => M.bareOf(M.norm(M.dictOf(M.norm(t0), s.dict))).replace(/[^؀-ۿa-z]+/g, ' ').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
      const said = Array.from(new Set(words(message))); if (!said.length || said.length > 12) return [];
      const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)));
      return items.filter((r) => r && r.to === aud && r.on && !r.gen && !r.first)
        .map((r) => { const own = words([r.name].concat(arr(r.keys)).join(' ')); return { r, sc: said.filter((w) => own.some((o) => same(w, o))).length }; })
        .filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc || (a.r.kind === 'reply' ? 1 : 0) - (b.r.kind === 'reply' ? 1 : 0)).slice(0, 3).map((x) => x.r);
    }
    // what he wrote as Claude and «السيستم اتعلّم» may have it: without his address and phone, of one message or of several read as one (decision 22)
    function legible() { return !mine ? mask(raw) : M.info(raw) ? '' : (arr(x.parts).length > 1 ? arr(x.parts) : [raw]).map(clear).filter(Boolean).join('\n').slice(0, 500); }
    // nobody understood it: the general choices once («أسأل» · «أطلب» · a person), then the team — and «السيستم اتعلّم» keeps it
    function unknown(said) {
      const message = said != null ? str(said) : legible(); const learn = (how) => (message ? { how, message } : null);
      if (mine) return lost(said, message, learn);
      // «قصدك: …؟» once a message (never twice in a row, never in English — the items' names are Arabic)
      if (said == null && !st.menu && !meantBefore && !en && message) {
        const sug = meaningsOf(message);
        if (sug.length) return meaning(sug, message);
      }
      const ga = general('ask'); const gr = general('req');
      if (!st.menu && (ga || gr)) {
        const L = en ? 1 : 0; const third = aud === 'team' && !boss ? 'mgr' : 'human';
        const choices = [ga ? 'ask' : null, gr ? 'req' : null, third].filter(Boolean).map((k) => ({ label: LABELS[k][0], labelEn: LABELS[k][1], to: 'menu:' + k }));
        return res({ what: 'menu', code: 'not_understood', learn: learn('menu'), say: [{ tpl: MENU[L], en, choices }], state: { menu: true, seen: true, choices } });
      }
      return handoff('handoff', 'not_understood', null, learn(aud === 'team' && !boss ? 'mgr' : 'human'));
    }
    // a customer's message nothing matched (decisions 14 and 16): no «مش فاهمك» — «قصدك: …؟» when he asks something close to what the system
    // knows, else one polite line and the team is told; a question, or a stranger's first words, are kept in «السيستم اتعلّم»
    // (`unread` — decision 21: the message as Claude may read it, when he is on: its digits, links and e-mails masked)
    function lost(said, message, learn) {
      const asking = said != null || M.asks(t) || QUESTION.test(raw); const talking = !!human && now.ms - human < TALK;
      if (said == null && !meantBefore && !en && message && (asking || !talking)) {
        const sug = M.close(items, aud, M.rest(t), s.dict);
        if (sug.length) return Object.assign(meaning(sug, message), { unread: message });
      }
      return asking || !talking ? Object.assign(told('not_understood', learn('human')), message ? { unread: message } : {}) : told('info', null);
    }
    // the team is told and the door stays open: one line, said once in the silence's hours — the next words he writes are still answered
    function told(code, keep) {
      if (Number(st.fileAt) && now.ms - Number(st.fileAt) < silence) return res({ what: 'hold', code, learn: keep });
      return res({ what: 'handoff', code, handoff: target(), learn: keep, say: [{ tpl: (M.hello(t) ? GOT_HI : GOT_IT)[en ? 1 : 0], en, choices: [] }], state: { fileAt: now.ms, seen: true, menu: false, choices: [] } });
    }
  }

  const api = { decide, mask, clear, inHours, nightOf, details };
  root.IBArEngine = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
