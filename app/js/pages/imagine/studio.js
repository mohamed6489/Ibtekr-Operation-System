/* «تخيّل مع ابتكر» — the popup «ابني أوضتك» / «جرّب القطعة في أوضتك» (decisions 31–33 in docs/superpowers/plans/2026-12-23-imagine.md): the steps, the
   design and the picture live in one window over whatever page the shopper is on — the page under it never changes. A step = its name in
   FLOW and its screen in VIEW. The phone's Back button is one step back (every step forward leaves an entry in the history; closing takes
   them all away). What was chosen stays while the page is open, and the shopper's photo stays in this tab (sessionStorage) so another
   piece is tried without uploading again. The picture is made by the server (ai-images imagine_shop) with the shopper's photo as one
   request's reference — never stored there. Runs after app.js on the customer's page and in the store (its globals: the engine, the words). */
Object.assign(T.ar, {
  spT: { room: 'ابني أوضتك', piece: 'جرّب القطعة في أوضتك' }, spStep: (a, b) => `الخطوة ${a} من ${b}`, spClose: 'اقفل', spNew: 'ابدأ من جديد', spAround: (n) => `حوالين «${n}»`,
  spS: { room: 'الغرفة', size: 'المقاس', style: 'الستايل', budget: 'الميزانية', pick: 'القطعة', photo: 'صورة أوضتك', place: 'المكان' },
  next: 'التالي', back: 'رجوع', presets: { s: 'صغيرة', m: 'متوسطة', l: 'كبيرة' }, areaL: 'المساحة', piecesUp: (n) => `لحد ${n} قطع`, sizeL: 'المقاس', fits: 'على المقاس', noSize: 'مقاس غير محدد',
  budgetS: (n, a) => `الرينج ده محسوب من أسعار ${n} منتج يناسبوا اختياراتك ومساحة أوضتك (${a}).`, avgB: 'متوسط ميزانيتك', bTiers: ['اقتصادي', 'متوسط', 'فاخر'], minL: 'الحد الأدنى', maxL: 'الحد الأقصى',
  noFit: 'مالقيناش قطع على المقاس ده. جرّب مقاس أو ميزانية تانية.', genT: 'بنجهّز أوضتك', genSteps: ['بنقيس المساحة', 'بنختار القطع على المقاس', 'بننسّق الخامات والألوان', 'بنرتّب القطع في الأوضة'],
  why: 'ليه القطع دي لايقة على بعض', whyStyle: (n, t, s) => `${n} من ${t} قطع ستايل ${s}`, whyMat: (m) => `العفش كله خامة ${m}`, whyPal: (c) => `ألوان الباليتة: ${c}`, whyMaker: (n, m) => `${n} قطع من نفس الصانع ${m}`, whyFit: 'كل القطع على مقاس أوضتك',
  mats: { rattan: 'خيزران وبامبو', fiber: 'مكرمية وخيوط', wood: 'خشب', metal: 'معدن', mixed: 'متنوع' },
  qRoom: 'أنهي غرفة هنفرشها؟', sRoom: 'اختار الغرفة، وهنطلّعلك تصميم كامل من قطع صنّاع ابتكر على مقاسها.',
  qSize: 'مقاس الأوضة كام؟', sSize: 'بالتقريب كفاية — كل قطعة بتتختار على المساحة دي.', lenL: 'الطول', widL: 'العرض', metre: 'متر', more: 'زوّد', less: 'قلّل',
  qStyle: 'إيه الستايل والألوان اللي بتحبها؟', sStyle: 'اختار الستايل، وهنقترح عليك ألوان ماشية معاه.', palOf: (s) => `ألوان ${s}`, pickStyle: 'اختار ستايل عشان تشوف ألوانه على أوضتك',
  qBudget: 'ميزانيتك قد إيه؟', willGet: 'هنختارلك في الميزانية دي', make: 'صمّم أوضتي',
  spAnother: 'تشكيلة تانية', spEdit: 'غيّر اختياراتي', spSave: 'احفظ', spShare: 'شارك', spWa: 'اطلب من واتساب', spInBudget: 'في ميزانيتك', spOver: 'أعلى من ميزانيتك',
  viewReal: 'صورة حقيقية', piecesT: (n) => `القطع (${n})`, spMine: 'القطعة بتاعتك',
  addedT: (n) => `${arN(n, 'قطعة واحدة اتضافت', 'قطعتين اتضافوا', 'قطع اتضافت', 'قطعة اتضافت')} لسلتك`, addedS: 'كمّل تصفّح براحتك — القطع مستنياك في السلة.', addedNot: 'دي ماتضافتش:', toCart: 'روح للسلة', goOn: 'كمّل تصفّح', backTo: 'ارجع للتصميم', backToPic: 'ارجع للصورة',
  qPick: 'أنهي قطعة عايز تشوفها في أوضتك؟', sPick: 'دوّر بالاسم أو اختار القسم.', find: 'اسم القطعة…', noFind: 'مالقيناش قطعة بالاسم ده. جرّب كلمة تانية أو قسم تاني.', morePieces: (n) => `وريني كمان (${n})`,
  qPhoto: 'صوّر أوضتك', sPhoto: 'هنحط القطعة جوه الصورة دي بالظبط، بمقاسها الحقيقي.', camera: 'صوّر دلوقتي', gallery: 'اختار صورة', dropIt: 'أو اسحب الصورة هنا', changePhoto: 'غيّر الصورة',
  tips: ['صوّر من باب الأوضة عشان المساحة كلها تبان', 'افتح النور أو الستارة', 'سيب مكان القطعة فاضي'], photoPriv: 'صورتك بتتبعت لأداة الصور للتصميم ده بس — مابتتحفظش عندنا.',
  noPhoto: 'معنديش صورة دلوقتي', noPhotoS: 'هنجرّبها في أوضة جاهزة:', photoOk: 'الصورة دي تمام؟ لو كده كمّل.',
  qPlace: 'القطعة تتحط فين؟', sPlace: 'اسحبها لمكانها في الصورة، وكبّرها أو صغّرها.', sizeOf: 'حجمها في الصورة', see: 'شوفها في أوضتي', takes: 'بتاخد حوالي دقيقة',
  busyT: 'بنحط القطعة في أوضتك', busyR: 'بنعمل صورة أوضتك', busyS: ['بنقيس المكان والمسافات', 'بنظبط النور والضل', 'بنلمّع التفاصيل', 'قرّبنا خلاص'], busyGo: 'بنكمّل صورتك — هنقولك أول ما تجهز.', ready: 'صورتك جاهزة', openIt: 'شوفها',
  before: 'قبل', after: 'بعد', drag: 'اسحب الخط وشوف الفرق', addThis: (p) => `ضيف للسلة · ${p}`, movePiece: 'غيّر المكان', another: 'جرّب قطعة تانية', saveIt: 'نزّل الصورة', again: 'جرّب تاني', aiNote: 'صورة بالذكاء الاصطناعي — ممكن تختلف شوية عن مقاس القطعة ولونها الحقيقي.', alike: 'قطع زيها تجرّبها في نفس الصورة', seePage: 'صفحة القطعة',
  realT: 'شوف تصميمك صورة حقيقية', realS: 'صورة واقعية بالذكاء الاصطناعي من نفس القطع اللي اخترناها.', realMine: 'جوه صورة أوضتي', realVirtual: 'في أوضة زي أوضتي', realBtn: 'اعمل الصورة', realAgain: 'اعمل صورة تانية',
  realWeek: 'صور الأسبوع ده خلصت — جرّب الأسبوع الجاي.', realErr: 'مقدرناش نعمل الصورة دلوقتي — جرّب تاني بعد شوية.', realRefused: 'الصورة دي ماتعملتش — جرّب صورة أوضة تانية.', realMany: 'وصلت لآخر عدد صور في الساعة دي — جرّب كمان شوية.', realDay: 'وصلت لآخر عدد صور النهارده — جرّب بكرة.', realToday: 'صور النهارده خلصت — جرّب بكرة.', realSome: (n, all) => `الصورة فيها أهم ${arN(n, 'قطعة', 'قطعتين', 'قطع', 'قطعة')} من ${all} في تصميمك.`,
  closedT: 'صور الأسبوع ده خلصت', closedS: 'بنعمل عدد محدود من الصور كل أسبوع. تقدر تبني أوضتك كاملة دلوقتي وتشوف القطع على مقاسها.', dayT: 'صور النهارده خلصت', dayS: 'بنعمل عدد محدود من الصور كل يوم، وبترجع بكرة. تقدر تبني أوضتك كاملة دلوقتي وتشوف القطع على مقاسها.', loadErr: 'مقدرناش نحمّل القطع. اتأكد من النت وجرّب تاني.', gonePiece: 'القطعة دي مش متاحة دلوقتي', offT: 'تخيّل جاي قريب', offS: 'بنجهّزلك تجربة جديدة تشوف بيها قطع ابتكر في أوضتك قبل ما تشتري.',
});
Object.assign(T.en, {
  spT: { room: 'Build your room', piece: 'See it in your room' }, spStep: (a, b) => `Step ${a} of ${b}`, spClose: 'Close', spNew: 'Start over', spAround: (n) => `Around “${n}”`,
  spS: { room: 'Room', size: 'Size', style: 'Style', budget: 'Budget', pick: 'Piece', photo: 'Your room', place: 'Place' },
  next: 'Next', back: 'Back', presets: { s: 'Small', m: 'Medium', l: 'Large' }, areaL: 'Area', piecesUp: (n) => `Up to ${n} pieces`, sizeL: 'Size', fits: 'Fits', noSize: 'Size not listed',
  budgetS: (n, a) => `This range comes from the prices of ${n} products that fit your choices and room size (${a}).`, avgB: 'Your average budget', bTiers: ['Value', 'Mid', 'Premium'], minL: 'Minimum', maxL: 'Maximum',
  noFit: 'We found no pieces for this size. Try another size or budget.', genT: 'Preparing your room', genSteps: ['Measuring the space', 'Choosing pieces that fit', 'Matching materials and colours', 'Arranging the room'],
  why: 'Why these pieces go together', whyStyle: (n, t, s) => `${n} of ${t} pieces are ${s}`, whyMat: (m) => `All furniture in ${m}`, whyPal: (c) => `Palette colours: ${c}`, whyMaker: (n, m) => `${n} pieces from the same maker, ${m}`, whyFit: 'Every piece fits your room',
  mats: { rattan: 'rattan & bamboo', fiber: 'macrame & fibre', wood: 'wood', metal: 'metal', mixed: 'mixed' },
  qRoom: 'Which room are we furnishing?', sRoom: 'Pick the room and we’ll make a complete design from Ibtekr makers’ pieces, sized for it.',
  qSize: 'How big is the room?', sSize: 'A rough size is enough — every piece is chosen for this space.', lenL: 'Length', widL: 'Width', metre: 'm', more: 'More', less: 'Less',
  qStyle: 'Which style and colours do you love?', sStyle: 'Pick a style and we’ll suggest colours that go with it.', palOf: (s) => `${s} colours`, pickStyle: 'Pick a style to see its colours on your room',
  qBudget: 'What’s your budget?', willGet: 'What we’ll pick within it', make: 'Design my room',
  spAnother: 'Another set', spEdit: 'Change my choices', spSave: 'Save', spShare: 'Share', spWa: 'Order on WhatsApp', spInBudget: 'Within budget', spOver: 'Over budget',
  viewReal: 'Real photo', piecesT: (n) => `Pieces (${n})`, spMine: 'Your piece',
  addedT: (n) => `${enN(n, 'piece', 'pieces')} added to your cart`, addedS: 'Keep browsing — they’re waiting in your cart.', addedNot: 'Not added:', toCart: 'Go to cart', goOn: 'Keep browsing', backTo: 'Back to the design', backToPic: 'Back to the photo',
  qPick: 'Which piece would you like to see in your room?', sPick: 'Search by name or pick a category.', find: 'Piece name…', noFind: 'No piece by that name. Try another word or category.', morePieces: (n) => `Show more (${n})`,
  qPhoto: 'Take a photo of your room', sPhoto: 'We’ll place the piece inside this very photo, at its real size.', camera: 'Take a photo', gallery: 'Choose a photo', dropIt: 'or drop the photo here', changePhoto: 'Change the photo',
  tips: ['Shoot from the doorway so the whole space shows', 'Turn on the lights or open the curtains', 'Leave the piece’s spot empty'], photoPriv: 'Your photo goes to the image tool for this design only — we never store it.',
  noPhoto: 'I don’t have a photo now', noPhotoS: 'We’ll try it in a ready room:', photoOk: 'Happy with this photo? Continue.',
  qPlace: 'Where does it go?', sPlace: 'Drag it to its spot in the photo, and make it bigger or smaller.', sizeOf: 'Its size in the photo', see: 'See it in my room', takes: 'Takes about a minute',
  busyT: 'Placing the piece in your room', busyR: 'Making your room’s photo', busyS: ['Measuring the space', 'Matching the light and shadows', 'Polishing the details', 'Almost there'], busyGo: 'We’ll finish your photo and tell you when it’s ready.', ready: 'Your photo is ready', openIt: 'See it',
  before: 'Before', after: 'After', drag: 'Drag the line to compare', addThis: (p) => `Add to cart · ${p}`, movePiece: 'Move it', another: 'Try another piece', saveIt: 'Download', again: 'Try again', aiNote: 'AI photo — it may differ a little from the piece’s real size and colour.', alike: 'Try similar pieces in the same photo', seePage: 'Product page',
  realT: 'See your design as a real photo', realS: 'A realistic AI photo made from the same pieces.', realMine: 'Inside my room photo', realVirtual: 'In a room like mine', realBtn: 'Make the photo', realAgain: 'Make another photo',
  realWeek: 'This week’s photos are used up — try next week.', realErr: 'We could not make the photo right now — try again shortly.', realRefused: 'This photo could not be made — try another room photo.', realMany: 'You’ve reached this hour’s photos — try again a little later.', realDay: 'You’ve reached today’s photos — try again tomorrow.', realToday: 'Today’s photos are used up — try again tomorrow.', realSome: (n, all) => `The photo shows the main ${num(n) === 1 ? 'piece' : n + ' pieces'} of the ${all} in your design.`,
  closedT: 'This week’s photos are used up', closedS: 'We make a limited number of photos every week. You can build your whole room now and see the pieces to scale.', dayT: 'Today’s photos are used up', dayS: 'We make a limited number of photos every day, and they are back tomorrow. You can build your whole room now and see the pieces to scale.', loadErr: 'We couldn’t load the pieces. Check your connection and try again.', gonePiece: 'This piece isn’t available right now', offT: 'Imagine is coming soon', offS: 'We are preparing a new way to see Ibtekr pieces in your own room before you buy.',
});
I.download = '<path d="M12 4v12M7 11l5 5 5-5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>';
I.camera = '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>';
I.sun = '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>';
I.door = '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><path d="M14.5 12v.5"/>';
I.ruler = '<path d="M4 15.5 15.5 4 20 8.5 8.5 20z"/><path d="m7.5 12 2 2M10.5 9l2 2M13.5 6l2 2"/>';
I.compare = '<path d="M12 3v18M8 8l-4 4 4 4M16 8l4 4-4 4"/>';

/* ================= what it asks, in order ================= */
const FLOW = {
  room: () => ['room', 'size', 'style', 'budget'],
  piece: (st) => (st.fixed ? ['photo', 'place'] : ['pick', 'photo', 'place']), // opened on a product's page the piece is known
};
const spBox = F.id('studio');
const SP = { open: false, kind: '', mem: {}, back: null, gen: 0 };
const flow = () => FLOW[S.st.path](S.st);
const spPath = () => [...flow(), 'result', 'added'];
const here = () => spPath()[S.st.i];
const realOpen = () => !!(S.settings && S.settings.roomOpen); // the team's weekly number is set, its tool too, and some are left
const isPhoto = (u) => /^data:image\/(jpeg|png|webp);base64,/.test(String(u || ''));

/* ================= open, move, close ================= */
const pushed = () => Number(history.state && history.state.im) || 0;
if (pushed()) history.replaceState(null, ''); // the page was reloaded with the popup open: the entry stays, the popup does not
const pushAt = (i) => history.pushState({ im: i + 1 }, '');
const PHOTO_KEY = 'imagine-room-photo';
const keptPhoto = () => { try { const k = JSON.parse(sessionStorage.getItem(PHOTO_KEY) || 'null'); return k && isPhoto(k.photo) && k.w > 0 && k.h > 0 ? k : null; } catch (e) { return null; } };
const keepPhoto = (k) => { try { if (k) sessionStorage.setItem(PHOTO_KEY, JSON.stringify(k)); else sessionStorage.removeItem(PHOTO_KEY); } catch (e) { /* a full or closed storage: it lives in the page */ } };

// the rooms a piece belongs to first (a sofa → the living room); a rug or a cushion belongs everywhere: the shopper says
function roomFor(p) {
  const R0 = roles(), has = (r) => r && r.cats.some((c) => inNode(p, c));
  const hit = studioRooms().map((o) => o.v).filter((v) => R0[v].furn.some(has)); return hit.find((v) => has(R0[v].furn[0])) || (hit.length === 1 ? hit[0] : null);
}
function fresh(kind, opt) {
  const st = Object.assign(ST0(), { path: kind, i: 0, scale: 34, view: 'prev' }), p = opt.product && P(opt.product);
  if (kind === 'room' && p) { st.must = p.id; st.room = roomFor(p); const s = (p.styles || []).find((v) => (pals()[v] || []).length && STYLES.some((x) => x.v === v)); if (s) { st.style = s; st.palette = pals()[s][0].id; } }
  if (kind === 'piece') {
    if (p) { st.fixed = p.id; st.pid = p.id; }
    const k = keptPhoto(); if (k) { st.photo = k.photo; st.pw = k.w; st.ph = k.h; if (p) { st.i = 1; startSpot(st); } }
  }
  return st;
}
openStudio = function (kind, opt = {}) {
  if (!S.data || !L10().spT[kind]) return;
  if (SP.open && SP.kind === kind && !opt.saved && !SP.wait) return;
  const old = SP.mem[kind], same = old && (kind === 'room' ? (old.must || 0) === (opt.product || 0) : (old.fixed || 0) === (opt.product || 0));
  const was = SP.open; if (was && !SP.wait) SP.mem[SP.kind] = S.st; SP.wait = null;
  if (opt.product) (S.chosen || (S.chosen = {}))[opt.product] = Number(opt.variation) || 0; // the colour already picked on the product's page
  S.st = opt.saved ? Object.assign(ST0(), clone(opt.saved.st), { path: 'room', picks: clone(opt.saved.picks), anim: true, view: 'prev', i: FLOW.room().length }) : same ? old : fresh(kind, opt);
  if (here() === 'added') S.st.i--; // what was added was said: the design again
  SP.mem[kind] = S.st; SP.kind = kind; SP.opt = opt;
  if (!was) { SP.back = opt.back || F.active() || document.activeElement; SP.open = true; F.lock(true); }
  applyLang(); spShell(); spDraw(was ? 'fwd' : '');
  const n = S.st.i, have = pushed(); for (let i = have; i <= n; i++) pushAt(i); if (have > n + 1) history.go(n + 1 - have);
  if (kind === 'room' || !S.st.fixed) ensureShelf().then(() => { if (SP.open && SP.kind === kind) spDraw(); });
  IBImagineAPI.track(kind === 'room' ? 'studio' : 'try', opt.product || undefined);
};
// opened over a page of the store, where nothing is here yet (decision 34): the window is on the screen with the press; what it shows comes
// into it — or the word for what stopped it ({ word, again } — a word of this file's, and what «جرّب تاني» does)
waitStudio = function (kind, opt = {}) {
  if (!SP.open) { SP.back = opt.back || document.activeElement; SP.open = true; F.lock(true); pushAt(0); } else if (!SP.wait) SP.mem[SP.kind] = S.st;
  SP.kind = kind; SP.wait = opt; applyLang(); spShell(); const t = L10(), w = opt.word;
  F.id('spH').innerHTML = `<div class="sp-t"><span class="sp-ico">${ic(kind === 'room' ? 'room' : 'pin')}</span><div><b id="spT">${t.spT[kind]}</b></div></div><ol class="sp-steps"></ol><div class="sp-ha"><button class="icon-btn" data-sp-x aria-label="${t.spClose}">${ic('close')}</button></div><i class="sp-bar"><i style="width:4%"></i></i>`;
  const b = F.id('spB'); b.className = 'sp-b'; F.id('spF').innerHTML = '';
  b.innerHTML = !w ? waitBox : `<div class="empty box">${ic('info')}<b>${esc(t[w] || w)}</b>${t[w.replace(/T$/, 'S')] && /T$/.test(w) ? `<p class="small">${esc(t[w.replace(/T$/, 'S')])}</p>` : ''}${opt.again ? `<button class="btn btn-gold" id="spRetry">${ic('refresh', 's')}${t.again}</button>` : ''}</div>`;
};
popWaits = () => SP.open && !!SP.wait;
// the window goes; the page is where it was, with the keyboard back on the button that opened it
function spShut() {
  if (!SP.open) return; SP.open = false; spBox.innerHTML = ''; F.lock(false);
  const R = !SP.wait && S.st.real; if (!SP.wait) SP.mem[SP.kind] = S.st; SP.wait = null; if (R && R.state === 'busy') toast(L10().busyGo, 5000);
  const b = SP.back; SP.back = null; if (b && b.isConnected && b.focus) b.focus({ preventScroll: true });
}
function spClose() { const d = pushed(); spShut(); if (d) history.go(-d); }
escStudio = () => { if (!SP.open) return false; spClose(); return true; };
function spGo(i) { // forward one step (Back takes it back), or straight back to an earlier one
  const st = S.st; if (i > st.i) { st.i = i; pushAt(i); spDraw('fwd'); return; }
  const by = pushed() - (i + 1); if (by > 0) history.go(-by); else { st.i = i; spDraw('back'); }
}
window.addEventListener('popstate', () => {
  if (!SP.open) return; const d = pushed(); if (!d) { if (layer.innerHTML) closeLayer(); spShut(); return; }
  if (SP.wait) return;
  if (d - 1 > S.st.i) return history.go(S.st.i + 1 - d); // the browser's Forward: a step is reached by its own button, not over an answer that changed
  if (d - 1 < S.st.i) { if (layer.innerHTML) closeLayer(); S.st.i = d - 1; spDraw('back'); }
});

/* ================= the window ================= */
function spShell() {
  if (spBox.firstElementChild) return;
  spBox.innerHTML = `<div class="sp-wrap"><div class="sp-scrim" data-sp-x></div><div class="sp" role="dialog" aria-modal="true" aria-labelledby="spT" tabindex="-1"><header class="sp-h" id="spH"></header><div class="sp-b" id="spB"></div><footer class="sp-f" id="spF"></footer></div></div>`;
  spBox.querySelector('.sp').focus({ preventScroll: true });
}
function spHead() {
  const st = S.st, t = L10(), steps = flow(), n = steps.length, k = here(), p = (st.must && P(st.must)) || (st.fixed && P(st.fixed));
  const sub = st.i < n ? `<span class="num">${t.spStep(nf(st.i + 1), nf(n))}</span> · ${t.spS[k]}` : p ? esc(pname(p)) : st.path === 'room' ? `${esc(roomName(st.room))} · ${esc(styName(st.style))}` : esc(pname(P(st.pid) || { ar: '', en: '' }));
  return `<div class="sp-t"><span class="sp-ico">${ic(st.path === 'room' ? 'room' : 'pin')}</span><div><b id="spT">${t.spT[st.path]}</b><span class="xs muted">${sub}</span></div></div>
    <ol class="sp-steps">${steps.map((s, i) => `<li><button data-sp-go="${i}" class="${i < st.i ? 'done' : i === st.i ? 'cur' : ''}" ${i === st.i ? 'aria-current="step"' : ''} ${i >= st.i ? 'disabled' : ''}><span class="n num">${i < st.i ? ic('check', 's') : nf(i + 1)}</span>${t.spS[s]}</button></li>`).join('')}</ol>
    <div class="sp-ha">${st.i > 0 ? `<button class="btn btn-ghost" id="spNew">${ic('refresh', 's')}<span>${t.spNew}</span></button>` : ''}<button class="icon-btn" data-sp-x aria-label="${t.spClose}">${ic('close')}</button></div>
    <i class="sp-bar"><i style="width:${Math.min(100, Math.round((st.i + 1) / (n + 1) * 100))}%"></i></i>`;
}
// every screen: its words, what it shows, and what has to be there before «التالي»
function spDraw(dir) {
  if (!SP.open) return; const st = S.st, t = L10(), k = here(), V = VIEW[k], b = F.id('spB'), y = b.scrollTop;
  F.id('spH').innerHTML = spHead();
  b.className = 'sp-b' + (dir ? ' ' + dir : '') + ' v-' + k; b.innerHTML = V.body(st, t); b.scrollTop = dir ? 0 : y;
  F.id('spF').innerHTML = V.foot ? V.foot(st, t) : spFoot(st, t, V);
  if (V.after) V.after(st);
  if (dir) spBox.querySelector('.sp').focus({ preventScroll: true }); // a new screen is read from its start
  if (k === 'result' || k === 'place') warmUp(st.path === 'room' ? (st.picks || []).map((x) => x.id) : [st.pid]);
}
const spQ = (h, p) => `<div class="sp-q"><h2>${h}</h2>${p ? `<p class="muted">${p}</p>` : ''}</div>`;
function spFoot(st, t, V) {
  const ok = V.can(st), last = st.i === flow().length - 1;
  return `<button class="btn btn-line btn-l sp-bk" id="spBack" ${st.i ? '' : 'hidden'}>${ic('back', 'flip')}<span>${t.back}</span></button><span class="sp-n xs muted">${last && st.path === 'piece' ? t.takes : ''}</span>
    <button class="btn ${last ? 'btn-gold' : 'btn-green'} btn-l sp-nx" id="spNext" ${ok ? '' : 'disabled'}>${last ? ic('spark') + (st.path === 'room' ? t.make : t.see) : `<span>${t.next}</span>` + ic('chev', 'flip')}</button>`;
}
const waitBox = '<div class="sp-skel"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
const toRoom = (t) => `<button class="btn btn-gold btn-l" id="spToRoom">${ic('room')}${t.spT.room}</button>`;
const shutBox = (t) => { const day = S.settings.roomWhy === 'today'; return `<div class="empty box">${ic('image')}<b>${day ? t.dayT : t.closedT}</b><p class="small">${day ? t.dayS : t.closedS}</p>${toRoom(t)}</div>`; }; // the free tool's day (decision 37), or the week's number
const failBox = (t) => `<div class="empty box">${ic('info')}<b>${t.loadErr}</b><button class="btn btn-gold" id="spRetry">${ic('refresh', 's')}${t.again}</button></div>`;

/* ---- the pictures the screens are made of ---- */
// every style its own picture: a design of the picked room first, then of any room (the style with the fewest designs chooses first)
function styPics() {
  const has = (l, s) => (l.styles || []).includes(s.v), n = (s) => visible().filter((l) => has(l, s)).length, used = new Set(), out = {};
  for (const s of STYLES.slice().sort((a, b) => n(a) - n(b))) { const d = designPic((l) => has(l, s) && l.room === S.st.room && !used.has(l.id)) || designPic((l) => has(l, s) && !used.has(l.id)) || designPic((l) => has(l, s)); if (d) { used.add(d[2].id); out[s.v] = d[0]; } }
  return out;
}
function styPic(s, own) { const u = own ? esc(own) : pimg(s.img); return u ? `<img src="${u}" alt="" loading="lazy" decoding="async">` : `<span class="sty-sw">${bars(((pals()[s.v] || [])[0] || { sw: ['#F1E6D6', '#D9C3A0', '#A9825A'] }).sw)}</span>`; }
// the room from above, one scale for every size (a bigger room looks bigger), its metres on it
function miniPlan(st) {
  const X = Math.max(st.L, st.W), Y = Math.min(st.L, st.W), k = Math.min(264 / Math.max(7, X), 190 / Math.max(5.2, Y)), w = X * k, h = Y * k, x = (320 - w) / 2, y = (244 - h) / 2 + 4, u = isAr() ? 'م' : 'm';
  const line = (a, b, c, d) => `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`; const T1 = 'font-family="Cairo,sans-serif" font-size="13" font-weight="700" fill="#2E2A1B" text-anchor="middle"';
  return `<svg viewBox="0 0 320 244" role="img" aria-label="${L10().areaL} ${nf(areaOf(st))}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#FFFDF9"/><g stroke="#E9DFCB">${Array.from({ length: Math.ceil(X) - 1 }, (_, i) => line(x + (i + 1) * k, y, x + (i + 1) * k, y + h)).join('')}${Array.from({ length: Math.ceil(Y) - 1 }, (_, i) => line(x, y + (i + 1) * k, x + w, y + (i + 1) * k)).join('')}</g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#005642" stroke-width="3" rx="2"/><path d="M${x + 14} ${y + h} v${-k * 0.9} a${k * 0.9} ${k * 0.9} 0 0 1 ${k * 0.9} ${k * 0.9}" fill="#F7EBD3" stroke="#C39E57" stroke-width="1.5"/>
    <text x="${160}" y="${y - 9}" ${T1}>${nf(X)} ${u}</text><text x="${x - 14}" y="${y + h / 2}" ${T1} transform="rotate(-90 ${x - 14} ${y + h / 2})">${nf(Y)} ${u}</text><text x="160" y="${y + h / 2 + 6}" ${T1} style="font-size:18px;fill:#005642">${nf(areaOf(st))} ${isAr() ? 'م²' : 'm²'}</text></svg>`;
}
const counts = (st) => rules().counts[sizeCls(st)];
const getChips = (st, t) => Object.entries(counts(st)).filter(([, n]) => n).map(([k, n]) => `<span class="tag">${t.secs[k]} <b class="num">${nf(n)}</b></span>`).join('');

/* ================= the screens ================= */
const VIEW = {
  room: {
    can: (st) => !!st.room,
    body: (st, t) => spQ(t.qRoom, st.must && P(st.must) ? `${t.sRoom} ${esc(t.spAround(pname(P(st.must))))}.` : t.sRoom) + `<div class="opts sp-rooms">${studioRooms().map((o) => { const u = roomPic(o.v); return `<button class="opt" data-sp-room="${esc(o.v)}" aria-pressed="${st.room === o.v}">${u ? `<img src="${esc(u)}" alt="" decoding="async">` : `<span class="opt-ph">${ic('room')}</span>`}<span>${esc(roomName(o.v))}</span></button>`; }).join('')}</div>`,
  },
  size: {
    can: (st) => st.L >= 1.5 && st.W >= 1.5,
    body(st, t) {
      const cls = sizeCls(st), n = Math.min(10, Object.values(counts(st)).reduce((a, b) => a + b, 0));
      const dim = (k, l) => `<div class="field"><label for="sp${k}">${l}</label><div class="sp-num"><button data-sp-dim="${k}:-0.5" aria-label="${t.less} ${l}">${ic('minus', 's')}</button><input class="inp ltr" id="sp${k}" data-sp-in="${k}" type="number" inputmode="decimal" min="1.5" max="15" step="0.1" value="${Number(st[k])}"><span class="xs muted">${t.metre}</span><button data-sp-dim="${k}:0.5" aria-label="${t.more} ${l}">${ic('plus', 's')}</button></div></div>`;
      return spQ(t.qSize, t.sSize) + `<div class="sp-2"><div class="stack"><div class="sp-sizes">${[['s', 3, 3], ['m', 4, 4], ['l', 6, 5]].map(([k, a, b]) => `<button class="sp-size" data-sp-size="${a}x${b}" aria-pressed="${st.L === a && st.W === b}"><i style="width:${a * 7}px;height:${b * 7}px"></i><b>${t.presets[k]}</b><span class="xs muted num">${nf(a)} × ${nf(b)}</span></button>`).join('')}</div>
        <div class="sp-dims">${dim('L', t.lenL)}${dim('W', t.widL)}</div>
        <div class="callout green">${ic('check')}<span><b>${t.sizeCls[cls]}</b> · ${t.piecesUp(nf(n))}</span></div></div><div class="sp-plan">${miniPlan(st)}</div></div>`;
    },
  },
  style: {
    can: (st) => !!(st.style && st.palette),
    body(st, t) {
      const pics = styPics(), P1 = (pals()[st.style] || []);
      return spQ(t.qStyle, t.sStyle) + `<div class="sp-style"><div class="sp-styles">${STYLES.filter((s) => (pals()[s.v] || []).length).map((s) => `<button class="opt" data-sp-style="${s.v}" aria-pressed="${st.style === s.v}">${styPic(s, pics[s.v])}<span>${esc(styName(s.v))}</span></button>`).join('')}</div>
        <div class="sp-pal" id="spPal">${st.style ? `<div class="sp-room-p">${virtualRoom(st)}</div><b>${t.palOf(esc(styName(st.style)))}</b><p class="small muted">${esc(lv(PROFILE[st.style] || {}))}</p>
          <div class="sp-pals" role="group">${P1.map((p) => `<button class="sp-pl" data-sp-pal="${esc(p.id)}" aria-pressed="${st.palette === p.id}"><span class="sw">${bars(p.sw)}</span><span>${esc(lv(p))}</span></button>`).join('')}</div>`
        : `<div class="sp-room-p">${virtualRoom(Object.assign({}, st, { style: 'natural', palette: 'n1' }))}</div><p class="small muted">${t.pickStyle}</p>`}</div></div>`;
    },
  },
  budget: {
    can: () => shelfIn(),
    body(st, t) {
      if (!shelfIn()) return spQ(t.qBudget) + (st.shelfErr ? failBox(t) : waitBox);
      const rg = budgetRange(st), sp = rg.hi - rg.lo, r100 = (v) => Math.round(v / 100) * 100;
      if (!st.budget || st.budget[0] < rg.lo || st.budget[1] > rg.hi || st._rg !== rg.lo + '-' + rg.hi) { st.budget = [r100(rg.lo + sp * 0.2), r100(rg.lo + sp * 0.6)]; st._rg = rg.lo + '-' + rg.hi; }
      const step = sp > 20000 ? 500 : 100, tier = (i) => [r100(rg.lo + sp * i / 3), r100(rg.lo + sp * (i + 1) / 3)];
      return spQ(t.qBudget, t.budgetS(nf(rg.n), `${nf(areaOf(st))} ${isAr() ? 'م²' : 'm²'}`)) + `<div class="sp-bud"><div class="sp-tiers">${t.bTiers.map((n, i) => { const [a, b] = tier(i); return `<button class="sp-tier" data-sp-tier="${a}-${b}" aria-pressed="${st.budget[0] === a && st.budget[1] === b}"><b>${n}</b><span class="xs muted"><span class="num">${nf(a)} – ${nf(b)}</span><span class="cur-t"> ${isAr() ? 'ج.م' : 'EGP'}</span></span></button>`; }).join('')}</div>
        <div class="budget-box"><div class="budget-mid"><span class="small muted">${t.avgB}</span><b id="bMid">${money((st.budget[0] + st.budget[1]) / 2)}</b></div>
          <div class="range"><div class="dual"><div class="trk"></div><div class="fill" id="bfill2"></div><input type="range" id="sbmin" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[0]}" aria-label="${t.minL}"><input type="range" id="sbmax" min="${rg.lo}" max="${rg.hi}" step="${step}" value="${st.budget[1]}" aria-label="${t.maxL}"></div>
          <div class="range-vals"><span id="bLo"></span><span id="bHi"></span></div></div></div>
        <div class="sp-get"><b class="small">${t.willGet}</b><div class="row">${getChips(st, t)}</div></div></div>`;
    },
    after: () => budgetWire(),
  },

  /* ---- one piece in the shopper's room ---- */
  pick: {
    can: (st) => !!st.pid && realOpen(),
    body(st, t) {
      if (!realOpen()) return shutBox(t);
      if (!shelfIn()) return spQ(t.qPick) + (st.shelfErr ? failBox(t) : waitBox);
      const q = fold(st.q), cur = st.node, trail = []; let c = cur; while (c && node(c)) { trail.unshift(c); c = node(c).parent; }
      const row = (ids, on, all) => `<div class="sp-chips" role="group"><button class="chip" data-sp-node="${all}" aria-pressed="${!on}">${t.all}</button>${ids.filter((id) => node(id) && node(id).n).map((id) => `<button class="chip" data-sp-node="${Number(id)}" aria-pressed="${on === id}">${esc(lv(node(id)))}</button>`).join('')}</div>`;
      const rows = [row(S.data.roots, trail[0] || 0, 0)]; const under = trail[1] && node(trail[1]).kids.length ? trail[1] : trail[0]; if (trail[0] && node(trail[0]).kids.length) rows.push(row(node(trail[0]).kids, trail[1] || 0, trail[0])); if (under && under !== trail[0]) rows.push(row(node(under).kids, trail[2] || 0, under));
      const got = onSale().filter((p) => (!cur || inNode(p, cur)) && (!q || fold(p.ar).includes(q) || fold(p.en).includes(q))), list = q ? got : mixed(got), n = st.shown || 24;
      return spQ(t.qPick, t.sPick) + `<div class="sp-find"><div class="search">${ic('search')}<input id="spFind" type="search" autocomplete="off" placeholder="${t.find}" aria-label="${t.find}" value="${esc(st.q || '')}"></div></div>${rows.join('')}
        ${list.length ? `<div class="ptiles">${list.slice(0, n).map((p) => pieceTile(p, st.pid === p.id)).join('')}</div>${list.length > n ? `<div class="see-more"><button class="btn btn-line btn-l" id="spMore">${t.morePieces(nf(list.length - n))}</button></div>` : ''}` : `<div class="empty box">${ic('search')}<p>${t.noFind}</p></div>`}`;
    },
  },
  photo: {
    can: (st) => realOpen() && (!!st.photo || (!!st.noPhoto && !!st.room)),
    body(st, t) {
      if (!realOpen()) return shutBox(t);
      const rooms = `<div class="sp-np"><b class="small">${t.noPhotoS}</b><div class="row">${studioRooms().map((o) => `<button class="chip" data-sp-vroom="${esc(o.v)}" aria-pressed="${!!st.noPhoto && st.room === o.v}">${esc(roomName(o.v))}</button>`).join('')}</div></div>`;
      const act = `<div class="sp-up">${coarse() ? `<label class="btn btn-gold btn-l">${ic('camera')}${t.camera}<input type="file" accept="image/*" capture="environment" data-sp-photo hidden></label>` : ''}<label class="btn ${coarse() ? 'btn-line' : 'btn-gold'} btn-l">${ic('image')}${t.gallery}<input type="file" accept="image/*" data-sp-photo hidden></label></div>`;
      return spQ(t.qPhoto, t.sPhoto) + (st.photo ? `<div class="sp-photo"><img src="${esc(st.photo)}" alt="${t.yourRoom}" style="aspect-ratio:${st.pw}/${st.ph}"><label class="btn btn-line">${ic('refresh', 's')}${t.changePhoto}<input type="file" accept="image/*" data-sp-photo hidden></label></div><p class="small muted sp-c">${t.photoOk}</p>`
        : `<div class="sp-drop" id="spDrop"><span class="sp-ico big">${ic('camera')}</span>${act}<span class="xs muted sp-fine">${t.dropIt}</span></div><ul class="sp-tips">${[['door', 0], ['sun', 1], ['check', 2]].map(([i, k]) => `<li>${ic(i, 's')}<span>${t.tips[k]}</span></li>`).join('')}</ul>`)
        + `<p class="xs muted sp-c">${ic('info', 's')} ${t.photoPriv}</p>${st.photo ? '' : `<div class="sp-or"><button class="btn btn-ghost" id="spNoPhoto" aria-expanded="${!!st.noPhoto}">${t.noPhoto}</button>${st.noPhoto ? rooms : ''}</div>`}`;
    },
  },
  place: {
    can: (st) => !!st.spot && !!P(st.pid) && realOpen(),
    body(st, t) {
      const p = P(st.pid); if (!p) return `<div class="empty box">${ic('info')}<b>${t.gonePiece}</b></div>`;
      return `<div class="sp-place"><div class="sp-cv"><div class="sp-canvas" id="spCanvas" style="${boxOf(st)}">${baseOf(st)}<span class="sp-piece" id="spPiece" style="left:${st.spot.x}%;top:${st.spot.y}%;width:${st.scale}%"><img src="${pimg(p.id)}" alt="${esc(pname(p))}" draggable="false"></span></div></div>
        <div class="sp-side">${spQ(t.qPlace, t.sPlace)}<div class="field"><label for="spScale">${t.sizeOf}</label><div class="sp-num"><button data-sp-scale="-4" aria-label="${t.less}">${ic('minus', 's')}</button><input type="range" id="spScale" min="8" max="90" value="${st.scale}"><button data-sp-scale="4" aria-label="${t.more}">${ic('plus', 's')}</button></div></div>${pieceLine(p, t)}</div></div>`;
    },
    after: () => placeWire(),
  },

  /* ---- what came out ---- */
  result: { can: () => true, body: (st, t) => (st.path === 'room' ? roomResult(st, t) : pieceResult(st, t)), foot: (st, t) => (st.path === 'room' ? roomFoot(st, t) : pieceFoot(st, t)), after: (st) => compareWire(st) },
  added: {
    can: () => true,
    body(st, t) {
      const a = st.added || { ids: [], n: 0, failed: [] };
      return `<div class="sp-done"><span class="sp-ok">${ic('check')}</span><h2>${t.addedT(nf(a.n))}</h2><p class="muted">${t.addedS}</p><div class="thumbs">${a.ids.slice(0, 8).map((id) => `<img src="${pimg(id)}" alt="">`).join('')}</div>${tierHint(a.sum || 0, false)}
        ${a.failed.length ? `<div class="callout">${ic('info')}<span><b>${t.addedNot}</b> ${a.failed.map(esc).join('، ')}</span></div>` : ''}</div>`;
    },
    foot: (st, t) => `<button class="btn btn-line btn-l" id="spBack">${ic('back', 'flip')}<span>${st.path === 'room' ? t.backTo : t.backToPic}</span></button><span class="sp-n"></span><button class="btn btn-ghost btn-l" data-sp-x>${t.goOn}</button><button class="btn btn-gold btn-l" id="spCart">${ic('cart')}${t.toCart}</button>`,
  },
};

/* ---- small parts ---- */
const coarse = () => window.matchMedia('(pointer:coarse)').matches;
const fold = (s) => String(s || '').toLowerCase().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652\u0640]/g, '').trim();
// one of every kind in turn, the kinds with the most pieces first (a store lists its newest: twenty cushions in a row)
function mixed(list) { const by = new Map(), out = []; for (const p of list) { const k = p.cat || 0; if (!by.has(k)) by.set(k, []); by.get(k).push(p); } const g = [...by.values()].sort((a, b) => b.length - a.length); for (let i = 0; out.length < list.length; i++) for (const x of g) if (x[i]) out.push(x[i]); return out; }
const pieceTile = (p, on) => `<button class="ptile" data-sp-pid="${p.id}" aria-pressed="${on}"><img src="${pimg(p.id)}" alt="" loading="lazy" decoding="async"><div><b>${esc(pname(p))}</b>${p.dims ? `<span class="size-t">${dimTxt(p)}</span>` : ''}<span class="pr">${priceOf(p)}</span></div></button>`;
const pieceLine = (p, t) => `<div class="sp-line"><img src="${pimg(p.id)}" alt=""><div><b>${S.st.fixed ? esc(pname(p)) : `<a href="${esc(purl(p))}" target="_blank" rel="noopener" title="${t.seePage}">${esc(pname(p))}</a>`}</b>${p.dims ? `<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span>` : ''}<span class="pr">${priceOf(p)}</span></div></div>`;
// the picture's own shape: as wide as it can be, never taller than the window leaves for it (wide = the shape the shoppers' tool draws wide in)
const wideOf = () => (S.settings && S.settings.wide) || [4, 3];
const shapeOf = (st) => (st.photo ? [st.pw || 4, st.ph || 3] : wideOf());
const boxOf = (st) => { const [w, h] = shapeOf(st); return `aspect-ratio:${w}/${h};--ar:${(w / h).toFixed(3)}`; };
const baseOf = (st) => (st.photo ? `<img class="base" src="${esc(st.photo)}" alt="${L10().yourRoom}">` : virtualRoom(Object.assign({}, st, { style: st.style || 'natural', palette: st.palette || 'n1' })));
// where a piece usually stands: a lamp hangs, a picture is on the wall, the rest is on the floor
function startSpot(st) {
  const p = P(st.pid); if (!p || st.spotOf === p.id) return; const at = (ids) => ids.some((c) => inNode(p, c));
  st.spot = at(CH) ? { x: 50, y: 20 } : at(WALLDEC.concat(WL)) ? { x: 50, y: 36 } : at(RUG.concat(MAT)) ? { x: 50, y: 84 } : { x: 50, y: 68 }; st.scale = at(CH) ? 26 : at(WALLDEC.concat(WL, CUSH, OBJ)) ? 20 : at(RUG) ? 50 : 38; st.spotOf = p.id;
}
// the shopper's photo: turned the right way up by the browser, cut to the nearest of the tool's shapes (so «قبل» lies exactly over «بعد»), light enough to send
const shapes = () => { const [a, b] = wideOf(); return [[a, b], [b, a], [1, 1]]; };
function takePhoto(file, done) {
  if (!file || !/^image\//.test(file.type || 'image/')) { toast(L10().badPhoto); return; }
  const u = URL.createObjectURL(file), im = new Image(); im.onerror = () => { URL.revokeObjectURL(u); toast(L10().badPhoto); };
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight, r = W / H, [a, b] = shapes().sort((x, y) => Math.abs(Math.log(x[0] / x[1] / r)) - Math.abs(Math.log(y[0] / y[1] / r)))[0], s = a / b;
    const cw = r > s ? H * s : W, ch = r > s ? H : W / s, k = Math.min(1, 1400 / Math.max(cw, ch)), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k);
    c.getContext('2d').drawImage(im, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, c.width, c.height); URL.revokeObjectURL(u); done({ photo: c.toDataURL('image/jpeg', 0.84), w: a, h: b });
  };
  im.src = u;
}

/* ---- the whole room: its picture, its plan, its pieces ---- */
function whyChips(st, picks) {
  const t = L10(), on = picks.filter((x) => x.on), out = []; if (!on.length) return '';
  const styN = on.filter((x) => P(x.id).styles?.includes(st.style)).length; if (styN) out.push(t.whyStyle(nf(styN), nf(on.length), esc(styName(st.style))));
  const fm = [...new Set(on.filter((x) => x.sec === 'furniture').map((x) => P(x.id).mat))]; if (fm.length === 1 && fm[0] !== 'mixed' && t.mats[fm[0]]) out.push(t.whyMat(t.mats[fm[0]]));
  const pal = (pals()[st.style] || []).find((p) => p.id === st.palette); if (pal) { const cs = [...new Set(on.flatMap((x) => P(x.id).colors || []).filter((c) => pal.tags.includes(c)))].slice(0, 3); if (cs.length) out.push(t.whyPal(cs.map((c) => esc(colorName(c))).join('، '))); }
  const mk = {}; on.forEach((x) => { const m = P(x.id).maker; if (m) mk[m] = (mk[m] || 0) + 1; }); const top = Object.entries(mk).sort((a, b) => b[1] - a[1])[0]; if (top && top[1] > 1) out.push(t.whyMaker(nf(top[1]), `<span class="ltr">${esc(top[0])}</span>`));
  if (on.every((x) => P(x.id).dims)) out.push(t.whyFit);
  return `<div class="chips-why">${out.map((x) => `<span class="tag b-ok">${ic('check', 's')}${x}</span>`).join('')}</div>`;
}
const resTotals = (picks) => { const on = picks.filter((x) => x.on); return { sub: on.reduce((s, x) => s + P(x.id).price * x.qty, 0), n: on.reduce((s, x) => s + x.qty, 0) }; }; // the discount is the cart's (decision 16 — the hint under it)
const roomLine = (st) => `${roomName(st.room)} ${nf(st.L)}×${nf(st.W)} ${isAr() ? 'م' : 'm'} · ${styName(st.style)}`;
const picksText = (picks) => picks.filter((x) => x.on).map((x) => `- ${pname(P(x.id))} ×${x.qty}: ${purl(P(x.id))}`).join('\n');
function resRow(x, i) {
  const p = P(x.id), t = L10();
  return `<div class="item" id="srow-${i}"><label class="ckw"><input type="checkbox" class="ck" data-sp-ck="${i}" ${x.on ? 'checked' : ''} aria-label="${esc(pname(p))}"></label>
   <div class="th"><img src="${pimg(x.id)}" alt="" loading="lazy" decoding="async"><span class="n num">${nf(i + 1)}</span></div>
   <div><div class="nm"><a href="${esc(purl(p))}" target="_blank" rel="noopener">${esc(pname(p))}</a></div>
    ${p.maker ? `<div class="mk">${ic('store', 's')} <span>${t.by(`<span class="ltr">${esc(p.maker)}</span>`)}</span></div>` : ''}${x.id === S.st.must ? `<span class="tag b-gold">${t.spMine}</span>` : ''}
    <div class="row" style="gap:6px;margin-top:2px">${p.dims ? `<span class="size-t">${t.sizeL}: <span class="num">${dimTxt(p)}</span></span><span class="fit">${ic('check', 's')}${t.fits}</span>` : `<span class="fit no">${t.noSize}</span>`}</div>
    ${optLine(p)}<div class="bot"><span class="pr">${priceOf(p)}${x.qty > 1 ? ` <span class="xs muted num">×${nf(x.qty)}</span>` : ''}</span>${(x.alts || []).length > 1 ? `<button class="swap" data-sp-swap="${i}">${ic('swap', 's')}${t.swap}</button>` : ''}</div></div></div>`;
}
const SECS = ['furniture', 'rugs', 'cushions', 'lighting', 'decor'];
function roomResult(st, t) {
  const picks = st.picks || []; if (!picks.length) return waitBox;
  const pal = (pals()[st.style] || []).find((p) => p.id === st.palette), view = st.view || 'prev', tabs = [['prev', 'grid', t.viewPrev], ['plan', 'ruler', t.viewPlan], ...(realOpen() ? [['real', 'spark', t.viewReal]] : [])];
  const pic = view === 'plan' ? planView(st, picks) : view === 'real' ? realRoom(st, t) : roomCanvas(st, picks, { anim: st.anim }); st.anim = false;
  return `<div class="sp-res"><div class="sp-see"><div class="seg" role="group">${tabs.map(([v, i, l]) => `<button data-sp-view="${v}" aria-pressed="${v === view}">${ic(i, 's')}${l}</button>`).join('')}</div>${pic}
      <div class="row sp-tags"><span class="tag b-green">${esc(roomName(st.room))}</span><span class="tag num">${nf(st.L)}×${nf(st.W)} ${isAr() ? 'م' : 'm'}</span><span class="tag">${esc(styName(st.style))}</span>${pal ? `<span class="tag"><span class="sw">${bars(pal.sw)}</span>${esc(lv(pal))}</span>` : ''}</div>
      <div class="sp-acts"><button class="btn btn-line" id="spAnother">${ic('refresh', 's')}${t.spAnother}</button><button class="btn btn-line" id="spEdit">${ic('edit', 's')}${t.spEdit}</button><button class="btn btn-line" id="spSave">${ic('heart', 's')}${t.spSave}</button><a class="btn btn-line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(roomLine(st) + '\n' + picksText(picks))}">${ic('share', 's')}${t.spShare}</a></div>
      <div class="sp-more"><b class="small">${t.why}</b>${whyChips(st, picks)}${footMeter(st, picks)}</div></div>
    <div class="sp-list"><div class="row between"><h3>${t.piecesT(nf(picks.filter((x) => x.on).length))}</h3><span class="tag ${resTotals(picks).sub <= (st.budget || [0, 1e9])[1] ? 'b-ok' : 'b-warn'}">${resTotals(picks).sub <= (st.budget || [0, 1e9])[1] ? t.spInBudget : t.spOver}</span></div>
      ${SECS.filter((sc) => picks.some((x) => x.sec === sc)).map((sc) => `<div class="grp"><h4>${t.secs[sc]}</h4>${picks.map((x, i) => (x.sec === sc ? resRow(x, i) : '')).join('')}</div>`).join('')}
      <p class="note">${ic('info')}<span><b>${t.note}:</b> ${esc(lv(S.settings.disclaimer))}</span></p></div></div>`;
}
function roomFoot(st, t) {
  const tt = resTotals(st.picks || []), text = (isAr() ? `أهلاً، عايز أطلب تصميم ${roomLine(st)} من تخيّل مع ابتكر:\n` : `Hi, I'd like to order this design (${roomLine(st)}) from Imagine with Ibtekr:\n`) + picksText(st.picks || []);
  return `<div class="sp-sum"><div><span class="xs muted">${t.total}</span><b>${money(tt.sub)}</b></div><div class="sp-hint">${tierHint(tt.sub)}</div></div>
    <a class="icon-btn sp-wa" href="${waLink(text)}" target="_blank" rel="noopener" aria-label="${t.spWa}" title="${t.spWa}">${ic('wa')}</a><button class="btn btn-gold btn-l sp-nx" data-sp-add ${tt.n ? '' : 'disabled'}>${ic('cart')}${t.addN(nf(tt.n))}</button>`;
}
function openStSwap(i) {
  const x = S.st.picks[i], cur = P(x.id), t = L10();
  openLayer(`<div class="scrim" data-close-scrim><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sst">${sheetHead('sst', t.swapTitle, isAr() ? 'بدائل بتناسب مقاس أوضتك وستايلك' : 'Alternatives that fit your room and style')}
   <div class="sheet-body"><div class="alts">${(x.alts || []).filter((id) => P(id)).map((id) => (id === x.id ? `<button aria-pressed="true" disabled><img src="${pimg(id)}" alt=""><span><b>${esc(pname(cur))}</b><span class="mk ltr">${esc(cur.maker)}</span><span class="pr">${money(cur.price)}</span></span><span class="tag b-green">${t.current}</span></button>` : altRow(P(id), cur, `data-sp-alt="${i}:${id}"`))).join('')}</div></div></div></div>`);
}

/* ---- a real picture (ai-images imagine_shop) ---- */
// the design a picture belongs to: a change in it = a new picture
function realSig(st) {
  const ids = st.path === 'piece' ? [st.pid, st.spot ? `${st.spot.x},${st.spot.y},${st.scale}` : ''] : (st.picks || []).filter((x) => x.on).map((x) => x.id);
  return [st.path, st.room, st.style, st.palette, ids.join(','), st.photo ? st.photo.length : 0].join('|');
}
function realBody(st) {
  const pal = st.style ? (pals()[st.style] || []).find((p) => p.id === st.palette) : null, mine = isPhoto(st.photo) && (st.path === 'piece' || st.inMine !== false);
  const body = { style: st.style || null, palette: pal ? pal.sw.filter((c) => /^#[0-9A-Fa-f]{6}$/.test(c)).slice(0, 5) : [] };
  if (st.room) body.room = st.room;
  if (st.path === 'piece') { body.items = [st.pid]; body.style = null; body.palette = []; if (st.spot) body.spot = { x: st.spot.x, y: st.spot.y, w: st.scale }; }
  else {
    const rank = { furniture: 1, rugs: 2, lighting: 3, cushions: 4, decor: 5 };
    body.items = (st.picks || []).filter((x) => x.on).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (rank[a.sec] || 9) - (rank[b.sec] || 9)).map((x) => x.id).slice(0, 5);
    body.size = { L: st.L, W: st.W };
  }
  if (mine) { body.photo = st.photo; body.shape = st.pw === st.ph ? 'square' : st.pw < st.ph ? 'tall' : 'wide'; if (st.path === 'piece') delete body.room; }
  return body;
}
const realNow = (st) => (st.real && st.real.sig === realSig(st) ? st.real : null);
const realWord = (r) => (r.error === 'week' || r.error === 'closed' ? 'realWeek' : r.error === 'today' ? 'realToday' : r.error === 'day' ? 'realDay' : r.status === 429 ? 'realMany' : r.result === 'refused' ? 'realRefused' : 'realErr');
async function realMake() {
  const st = S.st, sig = realSig(st), me = ++SP.gen, mine = isPhoto(st.photo) && (st.path === 'piece' || st.inMine !== false), all = st.path === 'piece' ? 1 : (st.picks || []).filter((x) => x.on).length;
  const show = () => { if (SP.open && S.st === st) spDraw(); };
  st.real = { sig, state: 'busy', at: Date.now(), base: mine ? st.photo : null }; show(); busyTick(st);
  const r = await IBImagineAPI.real(realBody(st));
  if (me !== SP.gen && (!st.real || st.real.sig !== sig)) return;
  const ok = r.ok && r.result === 'ok' && /^data:image\//.test(r.image || '');
  st.real = ok ? { sig, state: 'done', img: r.image, base: mine ? st.photo : null, some: r.pieces > 0 && r.pieces < all ? [r.pieces, all] : null } : { sig, state: 'err', word: realWord(r) }; // some: a model takes only so many photos at a time — the design's main pieces first
  if (ok) IBImagineAPI.track('made'); else if (['week', 'closed', 'today'].includes(r.error)) Object.assign(S.settings, { roomOpen: false, roomWhy: r.error === 'today' ? 'today' : null });
  if (SP.open && S.st === st) return spDraw();
  // the window was closed meanwhile: a word, and the way back to it
  toast(ok ? L10().ready : L10()[st.real.word], 9000);
  if (ok) { const b = document.createElement('button'); b.className = 'toast-b'; b.dataset.spOpen = st.path; b.textContent = L10().openIt; F.id('toast').append(b); }
}
// while it is made: the words move on and the line fills, slower and slower — it never says it is done before it is
function busyTick(st) {
  const go = () => { const R = st.real, el = SP.open && S.st === st && F.id('spBusy'); if (!R || R.state !== 'busy') return; if (el) { const s = (Date.now() - R.at) / 1000, w = L10().busyS; el.querySelector('i').style.width = Math.round(94 * (1 - Math.exp(-s / 28))) + '%'; el.querySelector('span').textContent = w[Math.min(w.length - 1, Math.floor(s / 9))]; } setTimeout(go, 700); };
  setTimeout(go, 60);
}
const busyBox = (t, words) => `<div class="sp-busy" id="spBusy" role="status"><b>${words}</b><span>${t.busyS[0]}</span><em class="progress"><i style="width:3%"></i></em></div>`;
// before and after: one picture over the other, the line where the finger is
const compareBox = (R, st, t) => `<div class="sp-ba" id="spBa" style="${boxOf(R.base ? st : { photo: null })};--x:50%"><img src="${esc(R.img)}" alt="${t.after}">${R.base ? `<img class="b" src="${esc(R.base)}" alt="${t.before}"><i class="ln">${ic('compare', 's')}</i><span class="tag l">${t.before}</span><span class="tag r">${t.after}</span><input type="range" min="0" max="100" value="50" aria-label="${t.drag}">` : ''}</div>`;
function compareWire() { const b = F.id('spBa'), i = b && b.querySelector('input'); if (i) i.oninput = () => b.style.setProperty('--x', i.value + '%'); }
function realRoom(st, t) {
  const R = realNow(st), mine = isPhoto(st.photo);
  if (R && R.state === 'done') return `${compareBox(R, st, t)}${R.some ? `<p class="small" id="spSome">${t.realSome(nf(R.some[0]), nf(R.some[1]))}</p>` : ''}<p class="xs muted">${ic('info', 's')} ${t.aiNote}</p><div class="row"><button class="btn btn-line" id="spDown">${ic('download', 's')}${t.saveIt}</button><button class="btn btn-ghost" id="spReal">${ic('refresh', 's')}${t.realAgain}</button></div>`;
  if (R && R.state === 'busy') return `<div class="sp-canvas" style="${boxOf(mine && st.inMine !== false ? st : { photo: null })}">${mine && st.inMine !== false ? baseOf(st) : virtualRoom(st)}${busyBox(t, t.busyR)}</div>`;
  return `<div class="sp-ask"><span class="sp-ico big">${ic('spark')}</span><b>${t.realT}</b><span class="small muted">${t.realS}</span>
    <div class="sp-where" role="group"><label class="chip ${mine && st.inMine !== false ? 'on' : ''}">${ic('camera', 's')}${t.realMine}<input type="file" accept="image/*" data-sp-photo hidden></label><button class="chip" id="spVirtual" aria-pressed="${!mine || st.inMine === false}">${ic('room', 's')}${t.realVirtual}</button></div>
    ${mine && st.inMine !== false ? `<img class="sp-thumb" src="${esc(st.photo)}" alt="${t.yourRoom}"><span class="xs muted">${t.photoPriv}</span>` : ''}${R && R.state === 'err' ? `<div class="callout">${ic('info', 's')}<span>${t[R.word]}</span></div>` : ''}
    ${realOpen() ? `<button class="btn btn-gold btn-l" id="spReal">${ic('spark')}${t.realBtn}</button><span class="xs muted">${t.takes}</span>` : ''}</div>`; // used up while it was asked for: no button that would only be refused
}
function pieceResult(st, t) {
  const p = P(st.pid), R = realNow(st); if (!p) return `<div class="empty box">${ic('info')}<b>${t.gonePiece}</b></div>`;
  const alike = R && R.state === 'done' ? onSale().filter((q) => q.cat && q.cat === p.cat && q.id !== p.id).slice(0, 8) : [];
  const pic = R && R.state === 'done' ? compareBox(R, st, t) : `<div class="sp-canvas" style="${boxOf(st)}">${baseOf(st)}<span class="sp-piece ${R && R.state === 'busy' ? 'wait' : ''}" style="left:${st.spot.x}%;top:${st.spot.y}%;width:${st.scale}%"><img src="${pimg(p.id)}" alt=""></span>${R && R.state === 'busy' ? busyBox(t, t.busyT) : ''}</div>`;
  return `<div class="sp-place"><div class="sp-cv">${pic}</div><div class="sp-side">${R && R.state === 'err' ? `<div class="callout">${ic('info')}<span>${t[R.word]}</span></div>${realOpen() ? `<button class="btn btn-gold btn-l" id="spReal">${ic('refresh', 's')}${t.again}</button>` : toRoom(t)}` : ''}${pieceLine(p, t)}${optLine(p)}
      ${R && R.state === 'done' ? `${R.base ? `<p class="xs muted sp-fine2">${ic('compare', 's')} ${t.drag}</p>` : ''}<div class="sp-acts"><button class="btn btn-line" id="spMove">${ic('pin', 's')}${t.movePiece}</button><button class="btn btn-line" id="spDown">${ic('download', 's')}${t.saveIt}</button><button class="btn btn-line" id="spShareIt">${ic('share', 's')}${t.spShare}</button>${st.fixed ? '' : `<button class="btn btn-line" id="spOther">${ic('swap', 's')}${t.another}</button>`}</div><p class="xs muted">${ic('info', 's')} ${t.aiNote}</p>
      ${alike.length ? `<div class="sp-alike"><b class="small">${t.alike}</b><div class="strip">${alike.map((q) => `<button data-sp-try="${q.id}" aria-label="${esc(pname(q))}"><img src="${pimg(q.id)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div></div>` : ''}` : ''}</div></div>`;
}
const pieceFoot = (st, t) => { const p = P(st.pid); return `<button class="btn btn-line btn-l sp-bk" id="spBack">${ic('back', 'flip')}<span>${t.movePiece}</span></button><span class="sp-n"></span><button class="btn btn-gold btn-l sp-nx" data-sp-add ${p && !isOOS(p.id) ? '' : 'disabled'}>${ic('cart')}${p ? t.addThis(money(p.price)) : ''}</button>`; };

/* ================= what a press does ================= */
function budgetWire() {
  const mn = F.id('sbmin'), mx = F.id('sbmax'); if (!mn) return; const lo = +mn.min, hi = +mn.max, stp = +mn.step, t = L10();
  const paint = (user) => {
    let a = +mn.value, b = +mx.value; if (a > b - stp) { if (F.active() === mn) { a = b - stp; mn.value = a; } else { b = a + stp; mx.value = b; } } S.st.budget = [a, b];
    const f = F.id('bfill2'), p1 = (a - lo) / (hi - lo) * 100, p2 = (b - lo) / (hi - lo) * 100; f.style.insetInlineStart = p1 + '%'; f.style.width = (p2 - p1) + '%';
    F.id('bLo').innerHTML = `<i class="xs muted">${t.minL}</i>${money(a)}`; F.id('bHi').innerHTML = `<i class="xs muted">${t.maxL}</i>${money(b)}`; F.id('bMid').innerHTML = money((a + b) / 2);
    if (user === true) F.qa('[data-sp-tier]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.spTier === a + '-' + b));
  };
  mn.oninput = mx.oninput = () => paint(true); paint();
}
// the piece on the photo: dragged by a finger or a mouse, moved by the arrows, put where the photo is pressed
function placeWire() {
  const cv = F.id('spCanvas'), pc = F.id('spPiece'), rg = F.id('spScale'); if (!cv || !pc) return; const st = S.st, r1 = (v) => Math.round(v * 10) / 10;
  const put = (x, y) => { st.spot = { x: r1(Math.max(2, Math.min(98, x))), y: r1(Math.max(2, Math.min(98, y))) }; pc.style.left = st.spot.x + '%'; pc.style.top = st.spot.y + '%'; };
  const at = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100]; };
  let d = null, moved = false; pc.tabIndex = 0; pc.setAttribute('role', 'button'); pc.setAttribute('aria-label', L10().sPlace);
  pc.onpointerdown = (e) => { const [x, y] = at(e); d = { dx: st.spot.x - x, dy: st.spot.y - y }; moved = true; pc.classList.add('drag'); try { pc.setPointerCapture(e.pointerId); } catch (err) { /* an old browser: it follows while the finger is on it */ } e.preventDefault(); };
  pc.onpointermove = (e) => { if (!d) return; const [x, y] = at(e); put(x + d.dx, y + d.dy); };
  pc.onpointerup = pc.onpointercancel = () => { d = null; pc.classList.remove('drag'); };
  cv.onclick = (e) => { if (moved) { moved = false; return; } const [x, y] = at(e); put(x, y); };
  pc.onkeydown = (e) => { const m = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key]; if (!m) return; e.preventDefault(); put(st.spot.x + m[0], st.spot.y + m[1]); };
  const size = (v) => { st.scale = Math.max(8, Math.min(90, Math.round(v))); pc.style.width = st.scale + '%'; rg.value = st.scale; }; rg.oninput = () => size(+rg.value);
  F.qa('[data-sp-scale]').forEach((b) => { b.onclick = () => size(st.scale + +b.dataset.spScale); });
}
const imgFile = (url) => F.file(url, 'imagine-ibtekr');
function saveImg(url) { const f = imgFile(url); if (!f) return; const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
async function shareImg(st) {
  const p = P(st.pid), text = pname(p) + '\n' + purl(p), R = realNow(st); if (!R || !R.img) return;
  try { const f = imgFile(R.img); if (f && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
}
function designNow() { // the pieces that fit, a breath to see it, then the room
  const st = S.st, t = L10(), b = F.id('spB'), at = Date.now(); st.seed = 0; st.prev = []; const picks = designRoom(st); if (!picks.length) { toast(t.noFit, 5000); return; }
  F.id('spF').innerHTML = ''; b.innerHTML = `<div class="sp-gen" role="status">${MOTIF}<h2>${t.genT}</h2><div class="sp-genl">${t.genSteps.map((s, i) => `<span style="animation-delay:${i * 340}ms">${ic('check', 's')}${s}</span>`).join('')}</div><em class="progress"><i></i></em></div>`;
  setTimeout(() => { if (!SP.open || S.st !== st) return; st.picks = picks; st.layout = {}; st.anim = true; st.view = 'prev'; spGo(flow().length); }, Math.max(0, 1500 - (Date.now() - at)));
}
async function spAdd(btn) {
  const st = S.st, all = st.path === 'piece' ? [{ id: st.pid, qty: 1 }] : st.picks.filter((x) => x.on).map((x) => ({ id: x.id, qty: x.qty })); if (!all.length) return;
  const r = await buy(all, null, btn, true); if (!r || !r.n) return; IBImagineAPI.track(st.path === 'piece' ? 'cart_piece' : 'cart_room'); if (S.st !== st) return; st.added = r;
  if (SP.open) { st.i = flow().length; spGo(st.i + 1); }
}
function gotPhoto(k) {
  const st = S.st; keepPhoto(k); st.photo = k.photo; st.pw = k.w; st.ph = k.h; st.noPhoto = false; st.inMine = true;
  if (here() === 'photo') { startSpot(st); spGo(st.i + 1); } else spDraw();
}
let tapT = 0; const soon = (i) => { clearTimeout(tapT); tapT = setTimeout(() => { if (SP.open && S.st.i === i) spNext(); }, 260); }; // one press on a picture is an answer: the next step comes by itself
function spNext() {
  const st = S.st, k = here(), V = VIEW[k]; if (!V || !V.can(st)) return;
  if (k === 'pick' || k === 'photo') startSpot(st);
  if (st.i < flow().length - 1) return spGo(st.i + 1);
  if (st.path === 'room') return designNow();
  spGo(flow().length); if (!realNow(st) || st.real.state === 'err') realMake();
}
F.on('click', (e) => {
  const o = e.target.closest && e.target.closest('[data-sp-open]'); if (o) { F.id('toast').hidden = true; openStudio(o.dataset.spOpen, SP.opt || {}); return; }
  if (!SP.open) return; const t = e.target.closest('button,a,label,[data-sp-x],[data-sjump]'); if (!t) return; const d = t.dataset, st = S.st, w = L10();
  if ('spX' in d) return spClose();
  if (d.sjump !== undefined) { const row = F.id('srow-' + d.sjump); if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add('lit'); setTimeout(() => row.classList.remove('lit'), 1600); } return; }
  if (t.id === 'spNext') return spNext();
  if (t.id === 'spBack' || t.id === 'spMove') return spGo(st.i - 1);
  if (d.spGo !== undefined) return spGo(+d.spGo);
  if (t.id === 'spNew') { const kind = SP.kind; clearTimeout(tapT); S.st = SP.mem[kind] = fresh(kind, SP.opt || {}); S.st.i = 0; const by = pushed() - 1; if (by > 0) history.go(-by); spDraw('back'); return; }
  if (t.id === 'spRetry') { if (SP.wait) return void SP.wait.again(); st.shelfErr = false; spDraw(); ensureShelf().then((ok) => { st.shelfErr = !ok; spDraw(); }); return; }
  if (t.id === 'spToRoom') { spSwitch('room'); return; }
  if (d.spRoom) { if (st.room !== d.spRoom) { st.room = d.spRoom; st.budget = null; } spDraw(); return soon(st.i); }
  if (d.spSize) { [st.L, st.W] = d.spSize.split('x').map(Number); st.budget = null; return spDraw(); }
  if (d.spDim) { const [k, by] = d.spDim.split(':'); st[k] = Math.round(Math.max(1.5, Math.min(15, st[k] + +by)) * 10) / 10; st.budget = null; return spDraw(); }
  if (d.spStyle) { if (st.style !== d.spStyle) { st.style = d.spStyle; st.palette = (pals()[st.style] || [{}])[0].id || null; st.budget = null; } spDraw(); const p = F.id('spPal'); if (p && window.innerWidth < 860) p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
  if (d.spPal) { st.palette = d.spPal; st.budget = null; return spDraw(); }
  if (d.spTier) { st.budget = d.spTier.split('-').map(Number); return spDraw(); }
  if (d.spNode !== undefined) { st.node = +d.spNode || null; st.shown = 24; return spDraw(); }
  if (t.id === 'spMore') { st.shown = (st.shown || 24) + 24; return spDraw(); }
  if (d.spPid) { st.pid = +d.spPid; spDraw(); return soon(st.i); }
  if (t.id === 'spNoPhoto') { st.noPhoto = !st.noPhoto; if (st.noPhoto && !st.room) { const p = P(st.pid); st.room = (p && roomFor(p)) || (studioRooms()[0] || {}).v || null; } spDraw(); const b = F.id('spB'); if (st.noPhoto) b.scrollTo({ top: b.scrollHeight, behavior: 'smooth' }); return; }
  if (d.spVroom) { st.room = d.spVroom; return spDraw(); }
  if (d.spView) { st.view = d.spView; return spDraw(); }
  if (t.id === 'spAnother') { st.seed = (st.seed || 0) + 1; st.prev = [...(st.prev || []), ...st.picks.map((x) => x.id)].slice(-40); st.picks = designRoom(st); st.layout = {}; st.planSel = null; st.anim = true; if (st.view === 'real') st.view = 'prev'; spDraw(); F.id('spB').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (t.id === 'spEdit') return spGo(flow().indexOf('style'));
  if (t.id === 'spSave') { const list = myDesigns(), snap = clone(Object.assign({}, st, { photo: null, picks: null, real: null, added: null, anim: false })); list.unshift({ st: snap, picks: st.picks, at: Date.now() }); saveMy(list.slice(0, 12)); toast(w.savedD2); if (route() === 'saved') render(); return; }
  if (d.spSwap !== undefined) return openStSwap(+d.spSwap);
  if (d.spAlt) { const [i, id] = d.spAlt.split(':').map(Number); st.picks[i].id = id; closeLayer(); toast(w.replaced); return spDraw(); }
  if (t.id === 'spReal') return void realMake();
  if (t.id === 'spVirtual') { st.inMine = false; return spDraw(); }
  if (t.id === 'spDown') { const R = realNow(st); if (R && R.img) saveImg(R.img); return; }
  if (t.id === 'spShareIt') return void shareImg(st);
  if (t.id === 'spOther') { st.pid = null; st.spotOf = null; return spGo(flow().indexOf('pick')); }
  if (d.spTry) { st.pid = +d.spTry; st.spotOf = null; startSpot(st); return spGo(flow().indexOf('place')); }
  if ('spAdd' in d) return void spAdd(t);
  if (t.id === 'spCart') { if (F.site) openCart(); else { spClose(); setTimeout(openCart, 60); } }
});
// the other popup in the same window (the pictures of the week are used up → the whole room)
function spSwitch(kind) { const d = pushed(); SP.mem[SP.kind] = S.st; const o = SP.opt || {}; spShut(); if (d) { const once = () => { window.removeEventListener('popstate', once); openStudio(kind, o); }; window.addEventListener('popstate', once); history.go(-d); } else openStudio(kind, o); }
F.on('change', (e) => {
  if (!SP.open) return; const t = e.target, d = t.dataset, st = S.st;
  if (d.spIn) { const v = Math.round(Math.max(1.5, Math.min(15, +t.value || 0)) * 10) / 10; if (st[d.spIn] !== v) { st[d.spIn] = v; st.budget = null; } return spDraw(); }
  if ('spPhoto' in d) { const f = t.files && t.files[0]; t.value = ''; if (f) takePhoto(f, gotPhoto); return; }
  if (d.spCk !== undefined) { st.picks[+d.spCk].on = t.checked; return spDraw(); }
});
F.on('input', (e) => { if (!SP.open || e.target.id !== 'spFind') return; S.st.q = e.target.value; S.st.shown = 24; clearTimeout(SP.findT); SP.findT = setTimeout(() => { if (here() !== 'pick') return; const c = F.id('spFind'), at = c ? c.selectionStart : 0; spDraw(); const n = F.id('spFind'); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(at, at); } catch (err) { /* a search box that keeps no place */ } } }, 160); });
for (const k of ['dragover', 'dragleave', 'drop']) F.on(k, (e) => { const z = SP.open && e.target.closest && e.target.closest('#spDrop'); if (!z) return; e.preventDefault(); z.classList.toggle('over', k === 'dragover'); if (k === 'drop') { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) takePhoto(f, gotPhoto); } });
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href*="#"]'), k = a && popOf(String(a.hash || '').slice(1));
  if (!k || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || a.host !== location.host || a.pathname !== location.pathname || !S.data) return; e.preventDefault(); openStudio(k);
});
// the keyboard stays inside the window (or the sheet over it)
F.on('keydown', (e) => {
  if (e.key !== 'Tab' || !SP.open) return; const box = layer.innerHTML ? layer : spBox;
  const all = [...box.querySelectorAll('a[href],button:not([disabled]),input:not([type=file]),select,textarea,[tabindex="0"]')].filter((x) => x.offsetWidth || x.offsetHeight); if (!all.length) return;
  const i = all.indexOf(F.active()); if (e.shiftKey ? i <= 0 : i === all.length - 1) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
});
