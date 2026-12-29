// «اعمل تصميمك» › «تصميمات العملاء» — the review of the designs that came with orders (docs/superpowers/plans/2026-12-23-design-editor.md §5),
// drawn as the owner's prototype draws it: the four lists as cards, one design's popup (its faces, what to know, what to decide), «اطلب
// تعديل», «عدّله إنت», «اطبعه زي ما هو», «رجّعه للمراجعة». The data and every write are IBDesigns' (app/js/adapter/designs.js).
// The page's other tabs — overview, products, templates, fonts, settings — are drawn by js/pages/design-setup.js (IBDesignTabs), hosted here.
(function () {
  'use strict';
  const U = window.IBUI, K = window.IBKit; if (!U || !K || !window.IBPages) return;
  const { h, Icon, Button } = U, n = K.Num, D = () => window.IBDesigns, cfg = () => D().settings();
  const st = { list: 'wait', q: '' }, again = new Set(); // again: a link sent a second time since the page opened
  const R = () => { if (window.IBPages.current === 'design') window.IBPages.render('design'); };

  // ---------------------------------------------------------------- words and numbers (the prototype's own)
  const MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const ltr = (t) => h('bdi', { dir: 'ltr' }, t), cm = (mm) => String(Math.round(mm) / 10), sub = (...t) => h('span', { class: 't-small sub' }, t);
  const dim = (a, b) => h('span', { class: 'da-dim' }, h('span', { class: 'da-nw' }, 'عرض ', n(cm(a)), ' ×'), ' ', h('span', { class: 'da-nw' }, 'ارتفاع ', n(cm(b)), ' سم'));
  const many = (c, one, two, few, lots) => (c === 1 ? one : c === 2 ? two : c + ' ' + (c >= 3 && c <= 10 ? few : lots));
  const parts = (d) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  const dayNo = (p) => Date.UTC(p.year, p.month - 1, p.day) / 864e5, dayText = (p) => Number(p.day) + ' ' + MON[p.month - 1];
  const when = (at) => { const p = parts(new Date(at)), back = dayNo(parts(new Date())) - dayNo(p); return (back === 0 ? 'النهارده' : back === 1 ? 'امبارح' : dayText(p)) + '، ' + K.t12(String(Number(p.hour) % 24).padStart(2, '0') + ':' + p.minute); };
  const hours = (at) => Math.max(0, (Date.now() - Date.parse(at)) / 36e5);
  const ago = (at) => { const x = hours(at); return x < 1 ? 'دلوقتي' : x < 48 ? 'من ' + many(Math.round(x), 'ساعة', 'ساعتين', 'ساعات', 'ساعة') : 'من ' + many(Math.round(x / 24), 'يوم', 'يومين', 'أيام', 'يوم'); };

  // ---------------------------------------------------------------- a design's state
  const LISTS = [['wait', 'مستني المراجعة'], ['fix', 'مستني العميل'], ['ok', 'جاهز للطباعة'], ['printed', 'اتطبع']], ST = { pending_review: 'wait', needs_changes: 'fix', approved: 'ok', printed: 'printed' };
  const STATE = { wait: ['gold', 'مستني المراجعة', 'clock'], fix: ['orange', 'مستني العميل', 'edit'], ok: ['success', 'جاهز للطباعة', 'check'], printed: ['brand', 'اتطبع', 'check'] };
  const of = (d) => ST[d.status] || 'wait', tag = (d) => K.Tag(...STATE[of(d)]), held = (d) => of(d) === 'ok' && !d.paid, late = (d) => of(d) === 'wait' && hours(d.status_at) >= cfg().late, who = (d) => d.who || 'العميل', maker = (d) => d.maker || 'المبتكر';
  const inState = (s) => D().list().filter((d) => of(d) === s), waiting = () => inState('wait'); // the server's order is the oldest first
  const MONEY = { deposit: ['مستني العربون يتسجّل على الأوردر', 'أول ما العربون يتسجّل'], paid: ['مستني الأوردر يتدفع', 'أول ما الأوردر يتدفع'], confirmed: ['مستني الأوردر يتأكد', 'أول ما الأوردر يتأكد'] }, money = (i, d) => (MONEY[(d && d.rule && d.rule.after) || cfg().after] || MONEY.deposit)[i]; // the rule of the day its order came
  const VIA = { wa: 'واتساب', mail: 'إيميل' }, viaText = (l) => l.map((k) => VIA[k]).join(' و');
  // the notes the customer saw before he ordered, in the team's words: what is wrong, and why it matters
  const FLAG = { weak: ['الصورة هتطلع مش واضحة', 'دقتها قليلة على مكانها في الطباعة.'], cut: ['جزء هيتقص', 'فيه حاجة طالعة برّه مساحة الطباعة.'], unreadable: ['الكلام صغير على الطباعة', 'أو الخط مش متاح للمنتج ده.'], empty: ['فيه وش فاضي', 'مفيش عليه أي حاجة.'], hole: ['مكان صورة فاضي', 'القالب فيه مكان صورة ماتحطش فيه حاجة.'], untouched: ['القالب زي ما هو', 'العميل ماغيّرش فيه حاجة.'],
    edge: ['كلام ممكن يتقص', 'طالع برّه مساحة الأمان.'], sample: ['الكلام لسه زي ما هو', 'سايب الكلام اللي جاي مع القالب.'], blank: ['فيه كلام فاضي', 'سطر من غير كلام.'], hidden: ['كلام مستخبي ورا صورة', 'ممكن مايتقريش بعد الطباعة.'], onart: ['الكلام راكب على الرسمة', 'ممكن مايتقريش بعد الطباعة.'] };
  const flags = (d) => [...new Set((d.notes || []).map((x) => x && x.k))].map((k) => FLAG[k] && [k, ...FLAG[k]]).filter(Boolean);
  // his choices in words («أسود · L»), from the product's own fields
  const optsOf = (d) => (Array.isArray(d.fields) ? d.fields : []).map((f) => { const o = d.opts || {}, v = o[f.key]; if (v == null || v === '' || v === false || v === '1') return ''; const x = (f.choicesBy && f.by ? f.choicesBy[o[f.by]] || [] : f.choices || []).find((c) => String(c.value) === String(v)); return (x && x.ar) || String(v); }).filter(Boolean).join(' · ');
  const standing = (d) => { const s = of(d); if (s === 'wait') return null;
    if (s === 'fix') return d.wait === 'team' ? 'مفتوح عندنا للتعديل، ولسه ماتبعتش لـ' + who(d) + '.' : (d.wait === 'agree' ? 'عدّلناه وبعتناه يتوافق عليه' + (d.sent.length ? ' على ' + viaText(d.sent) : '') + ' ' : 'طلبنا تعديل ') + ago(d.status_at) + '. ' + (again.has(d.id) ? 'اللينك اتبعت تاني دلوقتي.' : !d.sent.length ? 'اللينك لسه ماوصلوش.' : d.opened_at ? 'اللينك اتفتح، ولسه مفيش رد.' : 'اللينك لسه ماتفتحش.');
    return s === 'printed' ? maker(d) + ' طبعه ' + when(d.printed_at || d.status_at) : held(d) ? 'الملف جاهز، و' + money(0, d) + '.' : d.got_at ? maker(d) + ' نزّل الملف ' + when(d.got_at) : 'الملف وصل لـ' + maker(d) + '، ولسه مانزلش.'; };

  // ---------------------------------------------------------------- small pieces
  const rc = (t, body, act) => h('section', { class: 'da-rc' }, h('header', null, h('h3', { class: 't-label' }, t), act || null), h('div', { class: 'da-rc-b' }, ...[].concat(body).filter(Boolean)));
  const lines = (l) => h('dl', { class: 'da-rows' }, l.filter(Boolean).map(([k, v, end]) => h('div', null, h('dt', null, k), h('dd', null, v), end ? h('dd', { class: 'end' }, end) : null)));
  const okay = (t) => h('span', { class: 'da-good1' }, Icon('check', 'sm'), t), alas = (t) => h('span', { class: 'da-bad1' }, Icon('alert', 'sm'), t);
  const issue = (t, s) => h('div', { class: 'da-issue' }, Icon('alert', 'sm'), h('div', null, h('b', null, t), s ? sub(s) : null));
  const lk = (t, run) => h('button', { type: 'button', class: 'da-lk', onClick: run }, t);
  const seg = (items, active, on, label) => h('div', { class: 'chips da-seg', role: 'group', 'aria-label': label }, items.map(([id, text, c]) => h('button', { type: 'button', class: 'chip', 'data-seg': id, 'aria-pressed': String(id === active), onClick: () => on(id) }, text, c != null ? h('span', { class: 'cnt' }, n(c)) : null)));
  const big = (title, cls, o) => { const m = U.Modal({ title, body: [], footer: [], ...(o || {}) }); m.el.classList.add('da-big', ...cls.split(' ')); const { setBody, setFooter } = m; m.setBody = (...l) => setBody(...l.flat().filter(Boolean)); m.setFooter = (...l) => setFooter(...l.flat().filter(Boolean)); return m; };
  const wait = (t) => h('div', { class: 'da-if-w', role: 'status' }, window.IBLoader ? window.IBLoader.mark(30) : null, h('span', null, t));
  const fill = (img, job) => { job.then((u) => { if (u) img.src = u; else throw new Error('none'); }).catch(() => { img.classList.add('gone'); img.alt = 'الصورة ماتحمّلتش'; }); return img; };
  const pic = (d) => { const im = h('img', { alt: d.name, decoding: 'async' }); return fill(im, D().previews([d]).then((m) => m[d.preview] || whole(d).then((x) => (x.ok && x.sheets[0] ? D().picture(x, x.sheets[0]) : null)))); };
  const cache = new Map(), whole = (d) => { const k = d.id + '|' + d.version + '|' + d.was; if (!cache.has(k)) { const job = D().detail(d); cache.set(k, job); job.then((x) => { if (!x.ok) cache.delete(k); }, () => cache.delete(k)); if (cache.size > 40) cache.delete(cache.keys().next().value); } return cache.get(k); };
  const shot = (x, sheet, key, bg) => { const im = h('img', { alt: sheet.ar || 'التصميم' }); if (bg) im.style.background = bg; return fill(im, D().picture(x, sheet, key)); };
  const fail = (r) => K.toast(r.message || D().SAY.network, 'error');
  const fresh = (id) => D().load().then(() => D().list().find((x) => x.id === id) || null);
  const openOrder = (d) => { const O = window.OrdersApp; if (O && O.peek && O.peek(String(d.order_id)) !== false) return; K.toast('الأوردر ده مش ظاهر عندك', 'error'); };
  const seesOrders = () => !window.IBDirectory || !window.IBDirectory.perm || window.IBDirectory.perm('orders.view') !== 'N', canChat = () => !!(window.IBChatOpen && window.IBChatOpen.can());
  const message = (d) => window.IBChatOpen.order(String(d.order_id));
  async function download(d) { const b = K.busy('بنجهّز الملف…'), l = await D().files(d); if (!l.length) { b.fail('الملف مش موجود. رجّع التصميم للمراجعة ووافق عليه تاني'); return; } l.forEach((f, i) => setTimeout(() => { const a = h('a', { href: f.url, download: f.name }); document.body.append(a); a.click(); a.remove(); }, i * 400)); b.close(); }

  // ---------------------------------------------------------------- the lists
  async function nudge(d) { const l = d.sent.length ? d.sent : [cfg().chan.wa ? 'wa' : 'mail'], b = K.busy('بنبعت اللينك…'), r = await D().send(d.id, l); if (!r.ok) { b.close(); fail(r); return; } b.close(); again.add(d.id); K.toast('اللينك اتبعت لـ' + who(d) + ' تاني على ' + viaText(r.went), 'success'); await D().load(); R(); }
  const mayEdit = (d) => ['wait', 'fix'].includes(of(d)) && cfg().edits === 'both';
  const orderBtn = (d, o) => (seesOrders() ? Button({ icon: 'package', label: 'افتح الأوردر', onClick: () => openOrder(d), ...o }) : null);
  const mainAct = (d) => { const s = of(d); return s === 'wait' ? Button({ size: 'sm', label: 'راجعه', onClick: () => openDesign(d) }) : s === 'fix' ? (d.wait === 'team' ? Button({ size: 'sm', icon: 'edit', label: 'كمّل التعديل', onClick: () => teamEdit(d) }) : Button({ size: 'sm', icon: again.has(d.id) ? 'check' : 'send', label: again.has(d.id) ? 'اتبعت' : 'ابعت اللينك تاني', disabled: again.has(d.id), onClick: () => nudge(d) })) : s === 'printed' || held(d) ? orderBtn(d, { size: 'sm' }) || h('span') : Button({ size: 'sm', icon: 'download', label: 'ملف الطباعة', onClick: () => download(d) }); };
  const moreActs = (d) => { const s = of(d); return [{ label: 'افتح التصميم', icon: 'eye', run: () => openDesign(d) }, mayEdit(d) ? { label: 'عدّله إنت', icon: 'edit', run: () => teamEdit(d) } : null, s === 'fix' ? { label: 'اطبعه زي ما هو', icon: 'check', run: () => asIs(d) } : null, ['ok', 'printed'].includes(s) && !held(d) ? { label: 'نزّل ملف الطباعة', icon: 'download', run: () => download(d) } : null, canChat() ? { label: 'ابعت رسالة للعميل', icon: 'whatsapp', run: () => message(d) } : null, s === 'printed' || held(d) || !seesOrders() ? null : { label: 'افتح الأوردر', icon: 'package', run: () => openOrder(d) }, s === 'ok' ? { label: 'رجّعه للمراجعة', icon: 'undo', run: () => takeBack(d) } : null].filter(Boolean); };
  function card(d, mixed) {
    const s = of(d), line = standing(d), c = Number(d.faces) || 0, o = optsOf(d), f = s === 'wait' ? flags(d) : [];
    return h('article', { class: 'card da-d', 'data-no': d.no }, h('button', { type: 'button', class: 'da-d-pic', 'aria-label': 'افتح التصميم D-' + d.no, onClick: () => openDesign(d) }, pic(d), c > 1 ? h('span', { class: 'da-chip' }, many(c, '', 'وشّين', 'وشوش', 'وش')) : null),
      h('div', { class: 'da-d-b' }, h('div', { class: 'da-d-h' }, h('b', { class: 'da-d-n' }, d.name), mixed ? tag(d) : s === 'wait' ? (late(d) ? h('span', { class: 't-small da-late' }, 'متأخر · ' + ago(d.status_at)) : sub(ago(d.status_at))) : null),
        sub(who(d), ' · ', ltr('IB-' + d.order), o ? ' · ' + o : ''),
        d.back && s === 'wait' ? h('div', { class: 'da-flags' }, h('span', { class: 'da-flag back' }, Icon('edit', 'sm'), 'اتعدّل وراجع')) : null, f.length ? h('div', { class: 'da-flags' }, f.map((x) => h('span', { class: 'da-flag' }, Icon('alert', 'sm'), x[1]))) : null, line ? h('p', { class: 't-small da-line' + (held(d) ? ' hold' : '') }, line) : null,
        s === 'printed' ? h('p', { class: 't-small da-line da-ost' }, Icon('package', 'sm'), h('span', null, 'حالة الأوردر: ', h('b', null, d.state))) : null,
        h('div', { class: 'da-d-a' }, mainAct(d), K.RowMenu(moreActs(d), 'إجراءات D-' + d.no))));
  }
  function designs() {
    const q = st.q.trim().replace(/^(IB|D)-/i, '').toLowerCase(), hit = (d) => [d.no, d.order, d.who, d.name].some((v) => String(v || '').toLowerCase().includes(q));
    const l = q ? D().list().filter(hit) : st.list === 'printed' ? inState('printed').reverse() : inState(st.list).sort((a, b) => held(b) - held(a));
    const note = q ? null : st.list === 'wait' && l.length > 1 ? 'الأقدم الأول.' : st.list === 'printed' && l.length ? 'اتطبعوا وجاهزين للشحن. أول ما الأوردر يبقى «مكتمل» التصميم بيتشال من هنا، وبتلاقيه جوه الأوردر نفسه في صفحة الأوردرات.' : null;
    return [h('div', { class: 'da-bar' }, seg(LISTS.map(([id, t]) => [id, t, inState(id).length]), q ? '' : st.list, (v) => { st.list = v; st.q = ''; R(); }, 'حالة التصميم'), h('div', { class: 'da-find' }, U.TextInput({ id: 'da-rq', label: '', placeholder: 'رقم الأوردر أو العميل أو المنتج', value: st.q, trail: Icon('search', 'sm'), onInput: (v) => { st.q = v; R(); } }))),
      note ? h('p', { class: 't-small sub da-note' }, note) : null,
      l.length ? h('div', { class: 'da-grid' }, l.map((d) => card(d, !!q))) : q ? K.Empty('مفيش تصميم بالبحث ده', 'جرّب رقم الأوردر، أو اسم العميل.') : st.list === 'wait' ? K.Empty('كله متراجع', 'أي أوردر جديد عليه تصميم هيظهر هنا لوحده.') : K.Empty('مفيش تصميمات هنا', 'بتظهر أول ما الحالة توصل لـ«' + LISTS.find((x) => x[0] === st.list)[1] + '».')];
  }

  // ---------------------------------------------------------------- one design. The waiting ones open as a queue: decide, and the next one comes
  const pager = (at, l, go) => h('div', { class: 'da-pager' }, U.IconButton({ icon: 'chevR', label: 'اللي قبله', attrs: { disabled: at <= 0 }, onClick: () => go(at - 1) }), h('span', { class: 't-small' }, [n(at + 1), ' من ', n(l)]), U.IconButton({ icon: 'chevL', label: 'اللي بعده', attrs: { disabled: at >= l - 1 }, onClick: () => go(at + 1) }));
  const facesBox = (list, o) => h('div', { class: 'da-faces n' + Math.min(5, list.length) + (o.wide ? ' wide' : '') + (o.flat ? ' flat' : '') }, list.map(([t, make], i) => h('button', { type: 'button', class: 'da-face', 'aria-label': 'كبّر ' + (t || o.name), onClick: () => zoom(list, i, o) }, h('span', { class: 'da-face-p' }, h('span', null, make())), t ? h('b', null, t) : null, h('span', { class: 'da-face-z' }, Icon('expand', 'sm')))));
  // on the product itself, the way its customer saw it: on its own plain picture where the team marked the place — in the colour he chose, when
  // that has a picture — and a product that turns from three sides, our own mug in its photographs. One with no picture has its print alone
  const tool = (f) => import('../design/' + f), LIB = (v) => window.IBDesignSetup.libUrl(v), placeOf = (x, s) => x.areas.find((a) => String(a.id) === s.id);
  const AROUND = [['من قدّام', .5], ['من اليمين', .69], ['من الشمال', .31]], MUG = [['من قدّام', .5], ['الإيد يمين', .5 + 5 / 24], ['الإيد شمال', .5 + 19 / 24]];
  function onPhoto(d, x) {
    const s0 = x.sheets[0], a0 = s0 && placeOf(x, s0), P = x.product; if (!s0) return [];
    if (P.mug) { const own = P.turn && a0 && a0.pic; return (own ? AROUND : MUG).map(([t, u]) => [t, () => turned(d, x, s0, own ? a0 : null, u)]); }
    return x.sheets.map((s) => [s, placeOf(x, s)]).filter(([, a]) => a && Number(a.img_w) > 0 && Number(a.img_h) > 0 && (a.pic || d.image)).map(([s, a]) => [s.ar, () => composed(d, x, s, a)]);
  }
  const round = (x, s, a) => (x.round = x.round || (async () => { // the design laid flat, and what it goes round
    const V = await tool('turn.js'), P = x.product, [tex, img] = await Promise.all([D().picture(x, s).then(window.IBPhoto.load), a ? window.IBPhoto.load(LIB(a.pic)) : T.mugs()]);
    return { V, tex, on: a ? { img, box: P.turn.box.map(Number), face: P.turn.face ? P.turn.face.map(Number) : null, around: Number(P.turn.around), w: s.w, h: s.h } : V.mugOf(s, P.draw) };
  })());
  function turned(d, x, s, a, u) {
    const c = h('canvas', { width: a ? 1300 : 1800, height: a ? 1100 : 1180, role: 'img', 'aria-label': d.name }); // a mug's shadow is wider than the mug
    round(x, s, a).then(({ V, tex, on }) => { const look = () => V.paint(c, on, tex, { u, z: a ? 1 : 1.1 }); look(); if (!a) V.angles().then(look, () => {}); }, () => { x.round = null; c.replaceWith(h('span', { class: 't-small sub' }, 'الصورة ماتحمّلتش')); });
    return c;
  }
  const composed = (d, x, s, a) => {
    const P = x.product, first = x.areas.find((y) => !y.gone_at) || a, f = (P.fields || []).find((y) => y.key === 'color'), hue = f && a.pic === first.pic && (f.choices || []).find((c) => c.pic && String(c.value) === String((d.opts || {}).color));
    const url = hue ? LIB(hue.pic) : a.pic ? LIB(a.pic) : d.image, at = [a.img_x, a.img_y, a.img_w, a.img_h].map((v) => (Number(v) || 0) * 100), im = shot(x, s, 'on'), ds = h('span', { class: 'da-onp-d' }, im), im0 = h('img', { src: url, alt: d.name }), box = h('span', { class: 'da-onp' }, im0, ds);
    const sized = (w, t) => { if (w > 0 && t > 0) box.style.setProperty('--r', (w / t).toFixed(4)); }; sized(Number(a.pic_w), Number(a.pic_h)); im0.addEventListener('load', () => sized(im0.naturalWidth, im0.naturalHeight));
    Object.assign(im.style, { left: at[0] + '%', top: at[1] + '%', width: at[2] + '%', height: at[3] + '%' });
    // cut to the product's plain part, with the shade that falls on it, where the picture may be read (one of our own files)
    Promise.all([tool('skin.js'), window.IBPhoto.load(url)]).then(([{ skin }, i]) => { const k = skin(i, at), m = k.mask && 'url(' + k.mask.toDataURL() + ')'; if (m) Object.assign(ds.style, { maskImage: m, webkitMaskImage: m }); if (k.shade) box.append(h('img', { src: k.shade.toDataURL(), alt: '' })); }).catch(() => {});
    return box;
  };
  function openDesign(d0) {
    let d = d0, x = null, view = 'flat', banner = null, pos = 0, busy = false; const queue = of(d0) === 'wait', did = { ok: 0, fix: 0 }, ttl = h('span'), m = big(ttl, 'da-review'), side = h('div', { class: 'da-rv-n' }), head = m.el.querySelector('.modal-h'); head.insertBefore(side, head.lastElementChild);
    const show = (one, b) => { d = one; x = null; view = 'flat'; banner = b || null; draw(); m.el.tabIndex = -1; m.el.focus({ preventScroll: true }); };
    const next = (b) => { R(); const l = waiting(); if (!l.length) { finish(b); return; } show(l[pos] || l[0], b); };
    const undo = (id) => async () => { const r = await D().act(id, 'back'); if (!r.ok) { fail(r); return; } did.ok--; const one = await fresh(id); R(); if (one) show(one); };
    function finish(b) { ttl.textContent = 'خلصت المراجعة'; side.replaceChildren(); m.el.classList.add('done'); m.setBody(h('div', { class: 'da-end' }, h('span', { class: 'da-end-i', 'aria-hidden': 'true' }, Icon('check')), h('b', { class: 't-h5' }, 'مفيش حاجة مستنية'), h('p', { class: 't-body sub', role: 'status' }, [did.ok ? 'وافقت على ' + many(did.ok, 'تصميم واحد', 'تصميمين', 'تصميمات', 'تصميم') : '', did.fix ? 'طلبت ' + many(did.fix, 'تعديل واحد', 'تعديلين', 'تعديلات', 'تعديل') : ''].filter(Boolean).join('، و') + (did.ok || did.fix ? '.' : '')), b && b.undo ? Button({ type: 'text', icon: 'undo', label: 'ارجع في آخر موافقة', onClick: b.undo }) : null)); m.setFooter(Button({ type: 'primary', label: 'تمام', onClick: m.close })); }
    async function approve(sure) {
      const one = d, f = flags(d); if (busy || !x || !x.ok) return;
      if (!sure && f.length) { K.confirm({ title: 'هتطبعه بالملاحظة دي؟', text: f.map((y) => y[1]).join('، ') + '. العميل شاف التنبيه ده قبل ما يطلب، وكمّل.', okLabel: 'أيوه، اطبعه', onOk: () => approve(true) }); return; }
      busy = true; const b = m.el.querySelector('.modal-f .btn-primary'); if (b) { b.disabled = true; b.textContent = 'بنجهّز ملف الطباعة…'; }
      const r = await D().approve(x); busy = false;
      if (!r.ok) { fail(r); await D().load(); R(); if (m.el.isConnected) { const now = D().list().find((y) => y.id === one.id); if (now && of(now) === 'wait') show(now); else next(); } return; }
      did.ok++; const now = (await fresh(one.id)) || one, text = held(now) ? 'اتوافق على تصميم ' + who(one) + '. هيوصل للمبتكر ' + money(1, now) + '.' : 'اتوافق على تصميم ' + who(one) + '، والملف وصل لـ' + maker(one) + '.';
      if (!m.el.isConnected) { R(); K.toast(text, 'success'); } else if (queue) next({ text, undo: undo(one.id) }); else { m.close(); R(); K.toast(text, 'success'); }
    }
    const asked = (text) => { did.fix++; if (queue && m.el.isConnected) next({ text }); else { m.close(); R(); K.toast(text, 'success'); } }, out = (text) => { m.close(); R(); K.toast(text, 'success'); };
    function draw() {
      m.el.classList.remove('done'); const s = of(d), l = queue ? waiting() : [], at = pos = Math.max(0, l.findIndex((y) => y.id === d.id));
      ttl.replaceChildren(...[d.name, ' ', h('small', { class: 'sub' }, ltr('D-' + d.no)), tag(d), s === 'wait' ? (late(d) ? h('small', { class: 'da-late' }, 'متأخر · ' + ago(d.status_at)) : h('small', { class: 'sub' }, ago(d.status_at))) : null].filter(Boolean));
      side.replaceChildren(...(queue && l.length > 1 ? [pager(at, l.length, (i) => show(l[i]))] : []));
      if (!x) { const one = d; m.setBody(h('div', { class: 'da-hold' }, wait('بنفتح التصميم…'))); m.setFooter(); whole(d).then((r) => { if (d !== one || !m.el.isConnected) return; x = r; if (r.ok) { view = onPhoto(d, r).length ? 'real' : 'flat'; draw(); m.el.querySelector('.da-rv-i').scrollTop = 0; } else { m.setBody(K.Empty('التصميم ماتفتحش', r.message)); m.setFooter(Button({ type: 'primary', label: 'جرّب تاني', onClick: () => show(d) })); } }); return; }
      // ---- the pictures: exactly what the print file draws
      const real = onPhoto(d, x), was = x.before.length ? x.before : null, views = (real.length ? [{ id: 'real', label: 'على المنتج' }] : []).concat([{ id: 'flat', label: 'اللي هيتطبع' }], was ? [{ id: 'was', label: 'قبل التعديل' }] : []);
      const list = view === 'real' ? real : (view === 'was' ? was : x.sheets).map((y) => [y.ar, () => shot(x, y, view, y.doc.bg || x.ground)]), z = x.sheets[0] || { w: 1, h: 1 };
      const look = h('div', { class: 'da-rv-s' }, h('div', { class: 'da-rv-t' }, views.length > 1 ? K.SubTabs({ items: views, active: view, label: 'شكل العرض', onChange: (v) => { view = v; draw(); } }) : h('b', { class: 't-label' }, 'اللي هيتطبع'), sub(dim(z.w, z.h), x.sheets.length > 1 && x.sheets.every((y) => y.w === z.w && y.h === z.h) ? ' للواحد' : '')), facesBox(list, { name: d.name, flat: view !== 'real', wide: z.w / z.h > 1.35 }));
      // ---- what to know
      const f = flags(d), has = (k) => f.some((y) => y[0] === k), objs = x.sheets.flatMap((y) => (y.doc.objs || []).filter((o) => o && o.off !== true).map((o) => [o, y])), words = objs.filter(([o]) => o.k === 'text' && o.hold !== 'all' && String(o.t || '').trim()), photos = objs.filter(([o]) => o.p).length, font = (id) => x.fonts.find((y) => y.id === id) || {};
      const ink = words.length ? ['الكلام', h('div', { class: 'da-words' }, words.map(([o, y]) => h('p', null, h('span', { style: "font-family:'" + (font(o.f).family || 'Cairo') + "',Cairo;font-weight:700" }, o.t), h('small', null, [x.sheets.length > 1 ? y.ar : '', font(o.f).ar].filter(Boolean).join(' · '))))), has('onart') ? alas('راكب على الرسمة') : has('hidden') ? alas('ورا صورة') : has('unreadable') ? alas('صغير') : has('edge') ? alas('راجع الأطراف') : okay('جوه المساحة')] : null;
      const HAP = { asked: 'اتطلب منه تعديل', team_edit: 'اتعدّل وراح للعميل', back: 'رجع بعد التعديل', change: 'العميل عايز يغيّر حاجة', agreed: 'العميل وافق على الشكل الجديد', approved: 'اتوافق عليه', as_is: 'هيتطبع زي ما هو', undo: 'رجع للمراجعة', got: maker(d) + ' نزّل الملف', printed: maker(d) + ' طبعه', unprinted: maker(d) + ' رجّعه قبل الطباعة' };
      const lastOk = x.events.map((e) => e.what).lastIndexOf('approved'), events = [d.confirmed_at ? ['العميل راجعه ووافق', d.confirmed_at] : null, ...x.events.map((e, i) => (HAP[e.what] ? [e.what === 'approved' && i === lastOk && d.approved_by ? 'وافق عليه ' + d.approved_by : HAP[e.what], e.at] : null))].filter(Boolean).sort((a, b) => Date.parse(a[1]) - Date.parse(b[1]));
      const seeWas = was && view !== 'was' ? lk('شوفه قبل التعديل', () => { view = 'was'; draw(); }) : null, names = (d.files || []).map((y) => y.path).filter((y, i, a) => a.indexOf(y) === i).map((y) => y.split('/').pop());
      const info = h('div', { class: 'da-rv-i' },
        banner ? h('div', { class: 'da-banner', role: 'status' }, Icon('check', 'sm'), h('span', null, banner.text), banner.undo ? Button({ size: 'sm', type: 'text', icon: 'undo', label: 'ارجع فيه', onClick: banner.undo }) : null) : null,
        s === 'wait' && f.length ? h('div', { class: 'da-notes' }, f.map((y) => issue(y[1], y[2] + ' العميل شاف التنبيه ده وكمّل.'))) : null,
        d.back && s === 'wait' && d.asked ? rc('طلبنا منه', [h('p', { class: 'da-quote' }, d.asked)], seeWas) : s === 'fix' && d.asked ? rc(d.wait === 'agree' ? 'التعديل اللي عملناه' : 'طلبنا منه', [h('p', { class: 'da-quote' }, d.asked), sub(standing(d), d.till ? ' شغّال لحد ' + dayText(parts(new Date(d.till))) + '.' : '')], seeWas) : null,
        s === 'ok' || s === 'printed' ? rc('ملف الطباعة', [h('div', { class: 'da-file' + (held(d) ? ' hold' : '') }, Icon(held(d) ? 'lock' : 'file'), h('div', null, h('b', { dir: 'ltr' }, names[0] || '—'), names.length > 1 ? sub('ومعاه ' + many(names.length - 1, 'ملف كمان', 'ملفين كمان', 'ملفات كمان', 'ملف كمان') + '. ') : null, sub(standing(d))), held(d) ? null : U.IconButton({ icon: 'download', label: 'نزّل ملف الطباعة', onClick: () => download(d) }))]) : null,
        rc('التصميم', [lines([ink, photos ? ['الصور', photos === 1 ? 'صورة واحدة' : photos === 2 ? 'صورتين' : h('span', null, n(photos), ' صور'), has('weak') ? alas('مش واضحة') : okay(photos === 1 ? 'واضحة' : 'واضحين')] : null, x.templates.length ? ['القالب', x.templates.join(' · ')] : null, s === 'fix' ? ['موافقة العميل', d.wait === 'agree' ? 'مستنيين موافقته على الشكل الجديد' : d.wait === 'team' ? 'بعد ما تعديلنا يخلص' : 'مستنيين يعدّله ويوافق عليه'] : d.confirmed_at ? ['موافقة العميل', when(d.confirmed_at), okay('راجعه')] : null])]),
        rc('الأوردر', [lines([['رقمه', ltr('IB-' + d.order), seesOrders() ? lk('افتحه', () => openOrder(d)) : null], ['حالته', h('span', { class: 'da-inl' }, d.state, h('small', { class: 'sub' }, d.confirm || ''))], ['العميل', who(d), canChat() ? lk('ابعت رسالة', () => message(d)) : null], optsOf(d) ? ['الاختيارات', optsOf(d)] : null, ['المبتكر', maker(d)]])]),
        rc('اللي حصل', [h('ol', { class: 'da-hist' }, events.map(([t, w]) => h('li', null, h('b', null, t), sub(when(w)))))]));
      m.setBody(h('div', { class: 'da-rv' }, look, info));
      m.setFooter(d.closed ? [Button({ label: 'إغلاق', onClick: m.close })] : s === 'wait' ? [Button({ label: 'اطلب تعديل', icon: 'edit', onClick: () => ask(d, asked) }), Button({ type: 'primary', icon: 'check', label: 'وافق عليه', onClick: () => approve() })]
        : s === 'fix' ? [Button({ type: 'text', label: 'اطبعه زي ما هو', onClick: () => asIs(d, out) }), mayEdit(d) ? Button({ label: d.wait === 'team' ? 'كمّل التعديل' : 'عدّله إنت', icon: 'edit', type: d.wait === 'team' ? 'primary' : undefined, onClick: () => teamEdit(d, out) }) : null, d.wait === 'team' ? null : Button({ type: 'primary', icon: 'send', label: again.has(d.id) ? 'اتبعت' : 'ابعت اللينك تاني', disabled: again.has(d.id), onClick: () => { m.close(); nudge(d); } })]
        : s === 'ok' ? [Button({ label: 'رجّعه للمراجعة', icon: 'undo', onClick: () => takeBack(d, m.close) }), held(d) ? orderBtn(d, { type: 'primary' }) : Button({ type: 'primary', icon: 'download', label: 'نزّل ملف الطباعة', onClick: () => download(d) })]
        : [Button({ icon: 'download', label: 'ملف الطباعة', onClick: () => download(d) }), orderBtn(d, { type: 'primary' })]);
    }
    draw(); return m;
  }
  function zoom(list, i0, o = {}) { // the faces one by one, as big as the screen
    let i = i0; const ttl = h('span'), m = big(ttl, 'da-zoom'), go1 = (k) => { if (list.length > 1) { i = (i + k + list.length) % list.length; draw(); } };
    function draw() { const [t, make] = list[i]; ttl.replaceChildren(o.name || '', t ? ' ' : '', t ? h('small', { class: 'sub' }, t) : ''); const e = make(); if (o.flat && e.tagName === 'IMG') { const sized = () => e.style.setProperty('--r', (e.naturalWidth / e.naturalHeight || 1.5).toFixed(4)); if (e.complete) sized(); e.addEventListener('load', sized); } m.setBody(h('div', { class: 'da-zoom-s' + (o.flat ? ' flat' : '') }, e)); m.setFooter(Button({ label: 'إغلاق', onClick: m.close }), list.length > 1 ? h('div', { class: 'da-pager' }, U.IconButton({ icon: 'chevR', label: 'اللي قبله', onClick: () => go1(-1) }), h('span', { class: 't-small' }, [n(i + 1), ' من ', n(list.length)]), U.IconButton({ icon: 'chevL', label: 'اللي بعده', onClick: () => go1(1) })) : null); }
    m.el.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') go1(1); else if (e.key === 'ArrowRight') go1(-1); }); draw();
  }
  function takeBack(d, after) { K.confirm({ title: 'ترجّعه للمراجعة؟', text: d.got_at ? maker(d) + ' نزّل الملف ' + when(d.got_at) + '. الملف هيتشال من عنده، وده مايلحقش لو كان طبع. كلّمه يوقف.' : 'الملف هيتشال من عند ' + maker(d) + '، ولسه مانزلش.', okLabel: 'رجّعه', okType: d.got_at ? 'danger' : 'primary', onOk: async () => { const r = await D().act(d.id, 'back'); if (!r.ok) fail(r); if (after) after(); await D().load(); R(); if (r.ok) K.toast('رجع للمراجعة'); } }); }
  function asIs(d, after) { K.confirm({ title: 'تطبعه زي ما هو؟', text: d.wait === 'agree' ? 'هيتطبع بتعديلنا من غير رد من ' + who(d) + '. اللينك هيتقفل.' : 'هيتطبع من غير التعديل اللي طلبناه من ' + who(d) + '. اللينك هيتقفل.', okLabel: 'اطبعه', onOk: async () => {
    const b = K.busy('بنجهّز ملف الطباعة…'); let r = await D().act(d.id, 'as_is'), now = null; if (r.ok) { now = await fresh(d.id); const x = now && await whole(now); r = x && x.ok ? await D().approve(x) : x || r; } b.close();
    const at = (await fresh(d.id)) || now || d; if (!r.ok) { fail(r); R(); return; } const t = held(at) ? 'اتوافق عليه، والملف ' + money(0, at) + '.' : 'الملف وصل لـ' + maker(d); if (after) after(t); else { R(); K.toast(t, 'success'); } } }); }

  // ---------------------------------------------------------------- «يتبعت على»: the settings say which ways are open, the order's email (or one typed here) whether it can go by email
  const chans = (v) => (v === 'both' ? ['wa', 'mail'] : [v]), mailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
  const canGo = (id) => { const c = cfg().chan; return id === 'both' ? c.wa && c.mail : c[id]; }, whyNot = { wa: 'واتساب مقفول من «الإعدادات»', mail: 'الإيميل مقفول من «الإعدادات»', both: 'محتاج واتساب والإيميل شغّالين في «الإعدادات»' };
  const defVia = (has) => (!cfg().chan.wa ? 'mail' : cfg().chan.mail && has ? 'both' : 'wa');
  const shut = () => (!cfg().chan.mail ? 'الإيميل مقفول من «الإعدادات».' : !cfg().chan.wa ? 'واتساب مقفول من «الإعدادات».' : '');
  const viaField = (on, pick) => h('div', { class: 'field' }, h('span', { class: 'flabel' }, 'يتبعت على'), h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'يتبعت على' }, [['wa', 'واتساب'], ['mail', 'إيميل'], ['both', 'الاتنين']].map(([id, t]) => h('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(on === id), 'aria-pressed': String(on === id), disabled: !canGo(id), title: canGo(id) ? null : whyNot[id], onClick: () => pick(id) }, on === id ? Icon('check', 'sm') : null, t))), shut() ? h('div', { class: 'help' }, shut()) : null);
  const mailField = (v, set, err, has) => U.TextInput({ id: 'te-m', label: 'إيميل العميل', value: v, placeholder: 'name@example.com', dir: 'ltr', type: 'email', error: err, help: has ? 'العميل عنده إيميل على الأوردر، وهيتبعت عليه. اكتب واحد هنا لو تحب تغيّره.' : 'مفيش إيميل على الأوردر ده. اكتبه هنا وبعته.', onInput: set });
  const mailErr = (via, v, has) => (chans(via).includes('mail') && !(mailOk(v) || (has && !String(v || '').trim())) ? 'اكتب إيميل العميل، أو اختار واتساب' : null);
  const hasMail = (d) => D().ways(d.id).then((r) => !!(r.ok && r.mail), () => false);

  // ---------------------------------------------------------------- «اطلب تعديل»: the customer gets a link that opens his design alone
  async function ask(d, after) {
    const has = await hasMail(d), f0 = flags(d).map((x) => x[0]);
    const WHY = [['weak', 'الصورة جودتها ضعيفة', 'الصورة هتطلع مش واضحة في الطباعة. ممكن ترفع نفس الصورة بجودة أعلى؟'], ['over', 'الكلام راكب على الرسمة', 'الكلام داخل على الرسمة شوية. ممكن تصغّره أو تكتبه في سطر واحد؟'], ['typo', 'كلمة شكلها مكتوبة غلط', 'فيه كلمة حابين نتأكد من إملائها قبل ما نطبع. ممكن تراجعها؟'], ['cut', 'جزء هيتقص', 'جزء من التصميم برّه مساحة الطباعة وهيتقص. ممكن تدخّله لجوه؟'], ['other', 'حاجة تانية', '']], say = (id) => (WHY.find((w) => w[0] === id) || [])[2] || '';
    const x = Number(d.faces) > 1 ? await whole(d) : null, first = f0.includes('weak') ? 'weak' : f0.includes('onart') || f0.includes('hidden') ? 'over' : f0.includes('cut') || f0.includes('edge') ? 'cut' : 'typo', piece = x && x.ok ? [{ value: '', label: 'التصميم كله' }].concat(x.sheets.filter((s) => s.ar).map((s) => ({ value: s.ar, label: s.ar }))) : null;
    K.form({ title: 'اطلب تعديل من ' + who(d), submitLabel: (f) => (f.how === 'team' ? 'التالي' : 'ابعت اللينك'), values: { how: 'customer', why: first, piece: '', text: say(first), via: defVia(has), mail: '' },
      fields: (f, e, set) => [cfg().edits === 'both' ? K.Radios({ label: 'مين هيعدّل؟', name: 'how', value: f.how, onChange: (v) => set('how', v, true), options: [{ value: 'customer', label: 'العميل', hint: 'بيوصله لينك يفتح تصميمه هو بس، شغّال ' + many(cfg().link, 'يوم', 'يومين', 'أيام', 'يوم') }, { value: 'team', label: 'إحنا', hint: 'بيفتح تصميمه هنا تعدّل عليه، ' + (cfg().agree ? 'وبعدها هو يوافق على الشكل الجديد' : 'ويتطبع على طول') }] }) : null,
        ...(f.how === 'customer' ? [K.field.select('why', 'السبب', WHY.map(([value, label]) => ({ value, label })), f, e, (k, v) => { set('text', say(v)); set(k, v, true); }, { search: false }), piece && piece.length > 2 ? K.field.select('piece', 'في أنهي وش؟', piece, f, e, set, { search: false }) : null, h('div', { class: 'da-ai-f' }, K.field.area('text', 'الرسالة اللي هتوصل', f, e, set, { required: true, rows: 3, maxlength: 250 }), T.aiWrite('ask', () => ({ why: (WHY.find((w) => w[0] === f.why) || [])[1] || '', product: d.name, piece: f.piece || '', have: [f.text].filter(Boolean) }), (v) => set('text', v.slice(0, 250), true))), viaField(f.via, (id) => set('via', id, true)), chans(f.via).includes('mail') ? mailField(f.mail, (v) => set('mail', v), e.mail, has) : null] : [])].filter(Boolean),
      validate: (f) => (f.how !== 'customer' ? null : !String(f.text).trim() ? { text: 'اكتب المطلوب تعديله' } : mailErr(f.via, f.mail, has) ? { mail: mailErr(f.via, f.mail, has) } : null),
      submit: (f, m) => { if (f.how === 'team') { teamEdit(d, after); return true; } if (m._busy) return false; m._busy = true; const b = m.el.querySelector('.modal-f .btn-primary'); if (b) { b.disabled = true; b.textContent = 'بنبعت…'; }
        (async () => { const r = await D().act(d.id, 'ask', (f.piece ? f.piece + ': ' : '') + f.text.trim()); m._busy = false; if (!r.ok) { m.close(); fail(r); await D().load(); R(); return; }
          const s = await D().send(d.id, chans(f.via), chans(f.via).includes('mail') ? String(f.mail).trim() : ''); m.close(); await D().load(); again.delete(d.id);
          after(s.ok ? 'لينك التعديل اتبعت لـ' + who(d) + ' على ' + viaText(s.went) + '.' : 'التعديل اتطلب، بس اللينك ماوصلش لـ' + who(d) + '. ابعته تاني من «مستني العميل».'); })(); return false; } });
  }

  // ---------------------------------------------------------------- «عدّله إنت»: the customer's own page on his design, inside the popup; then he gets the new one with what was changed
  function workBox(d, r, saved) {
    let over = false; const frame = h('iframe', { src: r.url, title: 'تصميم ' + who(d), class: 'da-if' }), w = wait('بنفتح التصميم…'), hold = h('div', { class: 'da-hold' }, frame, w);
    const m = big('تصميم ' + who(d) + ': ' + d.name, 'da-wide da-work', { onClose: () => removeEventListener('message', on), canClose: () => leave() });
    const leave = () => { if (over || !w.hidden) return true; const a = U.Modal({ title: 'تقفل من غير ما تحفظ؟', body: [h('p', { class: 't-body', style: 'margin:0' }, 'التعديل اللي عملته هنا مش هيتحفظ.')], footer: [Button({ label: 'اقفل من غير حفظ', onClick: () => { a.close(); over = true; m.close(); } }), Button({ type: 'primary', label: 'كمّل تعديل', onClick: () => a.close() })] }); return false; };
    const hello = () => { if (frame.contentWindow) frame.contentWindow.postMessage({ type: 'ibtekr-design-open' }, r.origin); };
    function on(e) { if (e.source !== frame.contentWindow || e.origin !== r.origin || !e.data) return; if (e.data.type === 'ibtekr-design-ready') w.hidden = true; else if (e.data.type === 'ibtekr-design-close') { if (leave()) m.close(); } else if (e.data.type === 'ibtekr-design-saved') { over = true; m.close(); saved(); } }
    addEventListener('message', on); let tries = 0; const t = setInterval(() => { if (w.hidden || !frame.isConnected || ++tries > 40) { clearInterval(t); if (!w.hidden && frame.isConnected) w.querySelector('span').textContent = 'الصفحة ماتفتحتش. اقفل وجرّب تاني.'; return; } hello(); }, 500); frame.addEventListener('load', hello);
    m.setBody(hold); m.setFooter(); return m;
  }
  async function teamEdit(d, after) {
    const has = await hasMail(d), x0 = await whole(d), ag = cfg().agree; let text = d.wait === 'team' ? d.asked || '' : '', err = {}, done = null, mail = '', via = defVia(has), at = 'wa', opened = d.wait === 'team', finished = false, busy = false; const ways = () => chans(via), end = after || ((t) => { R(); K.toast(t, 'success'); });
    // closed without sending: his own design goes back, and the review has it again
    const m = big('عدّل تصميم ' + who(d), 'mid da-te', { onClose: () => { if (!opened || finished) return; D().act(d.id, 'team_off').then(() => D().load()).then(R); } });
    async function open() { const b = m.el.querySelector('#te-o'); if (b) b.disabled = true; const r = await D().open(d.id); if (b) b.disabled = false; if (!r.ok) { fail(r); return; } opened = true;
      workBox(d, r, async () => { const now = await fresh(d.id), x = now && await whole(now); if (!x || !x.ok) { fail(x || {}); return; } done = { row: now, x }; err = {}; draw(); const e = m.el.querySelector('#te-t'); if (e) e.focus(); }); }
    async function send() {
      if (busy) return; err = {}; if (!done) err.edit = 'عدّل التصميم الأول، وبعدها ابعته'; if (!text.trim()) err.text = 'اكتب غيّرت إيه، عشان ' + who(d) + ' يعرف'; const me = mailErr(via, mail, has); if (me) err.mail = me;
      if (Object.keys(err).length) { draw(); const e = m.el.querySelector(err.edit ? '#te-o' : err.text ? '#te-t' : '#te-m'); if (e) e.focus(); return; }
      busy = true; const b = m.el.querySelector('.modal-f .btn-primary'); b.disabled = true; b.textContent = 'بنجهّز ملف الطباعة…';
      let r = await D().act(d.id, 'note', text.trim()); if (r.ok) r = await D().approve(done.x, { agree: ag });
      if (!r.ok) { busy = false; fail(r); draw(); return; }
      finished = true; b.textContent = 'بنبعت…'; const s = await D().send(d.id, ways(), ways().includes('mail') ? mail.trim() : '', !ag); m.close(); again.delete(d.id); await D().load();
      const miss = '، بس الرسالة ماوصلتش لـ' + who(d) + '.'; end(ag ? (s.ok ? 'التصميم الجديد راح لـ' + who(d) + ' على ' + viaText(s.went) + ' للموافقة.' : 'التعديل اتحفظ' + miss + ' ابعت اللينك تاني من «مستني العميل».') : (s.ok ? 'اتعدّل واتوافق عليه، والشكل الجديد راح لـ' + who(d) + ' على ' + viaText(s.went) + '.' : 'اتعدّل واتوافق عليه' + miss));
    }
    const old = () => (x0.ok && x0.sheets[0] ? shot(x0, x0.sheets[0], '', x0.ground) : h('span')), now = () => (done ? shot(done.x, done.x.sheets[0], '', done.x.ground) : old()), hello = () => 'أهلًا يا ' + who(d) + '، عدّلنا تصميمك «' + d.name + '» (D-' + d.no + ') عشان يطلع مظبوط:', words = () => text.trim() || 'اللي هتكتبه في «غيّرت إيه؟» بيظهر هنا', last = ag ? 'شوف الشكل الجديد ووافق عليه عشان نبدأ الطباعة:' : 'ده الشكل اللي هيتطبع.';
    const bubble = () => h('div', { class: 'da-msg ' + (at === 'mail' ? 'mail' : 'wa') }, at === 'mail' ? h('div', { class: 'da-msg-h' }, h('b', null, ag ? 'تصميمك اتعدّل ومستني موافقتك' : 'تصميمك اتعدّل'), sub('من ابتكر إلى ' + who(d))) : null, h('div', { class: 'da-msg-b' }, h('p', null, hello()), h('q', { class: text.trim() ? '' : 'ph', 'data-te-w': '' }, words()), h('p', null, last), ag ? h('span', { class: 'lk', dir: 'ltr' }, 'design.ibtekr.club/…') : null));
    function draw() {
      if (!m.el.isConnected) return; if (!ways().includes(at)) at = ways()[0]; const box = m.el.querySelector('.modal-b'), y = box.scrollTop;
      m.setBody(h('div', { class: 'da-te-g' }, h('ol', { class: 'da-two' },
        h('li', null, h('span', { class: 'dot' + (done ? ' ok' : '') }, done ? Icon('check', 'sm') : n(1)), h('div', null, h('b', null, done ? 'التصميم اتعدّل' : 'عدّل التصميم'), done ? h('div', { class: 'da-ba' }, h('figure', null, old(), h('figcaption', null, 'قبل')), Icon('chevL'), h('figure', { class: 'on' }, now(), h('figcaption', null, 'بعد'))) : sub('بيفتح تصميم ' + who(d) + ' نفسه زي ما عمله، في نفس صفحة العميل.'), Button({ size: 'sm', icon: 'edit', label: done ? 'عدّله تاني' : 'افتح تصميم ' + who(d), attrs: { id: 'te-o' }, onClick: open }), err.edit ? h('div', { class: 'err-msg', role: 'alert' }, err.edit) : null)),
        h('li', null, h('span', { class: 'dot' }, n(2)), h('div', null, h('b', null, ag ? 'ابعته لـ' + who(d) + ' يوافق' : 'ابعت الشكل الجديد لـ' + who(d)), h('div', { class: 'da-ai-f' }, U.Textarea({ id: 'te-t', label: 'غيّرت إيه؟', required: true, rows: 3, maxlength: 300, value: text, error: err.text, placeholder: 'مثلًا: صغّرت الكلام عشان مايدخلش على الرسمة', onInput: (v) => { text = v; m.el.querySelectorAll('[data-te-w]').forEach((q) => { q.textContent = words(); q.classList.toggle('ph', !text.trim()); }); } }), T.aiWrite('changed', () => ({ product: d.name, have: [text].filter(Boolean) }), (v) => { text = v.slice(0, 300); delete err.text; draw(); })),
          viaField(via, (id) => { via = id; draw(); }), ways().includes('mail') ? mailField(mail, (v) => { mail = v; }, err.mail, has) : null, ag ? sub('مايتطبعش غير لما ' + who(d) + ' يشوف الشكل الجديد والموافقة توصل.') : null))),
        h('div', { class: 'da-te-p' }, h('div', { class: 'da-te-h' }, h('b', null, 'اللي هيوصل لـ' + who(d)), ways().length > 1 ? seg([['wa', 'واتساب'], ['mail', 'إيميل']], at, (v) => { at = v; draw(); }, 'شكل الرسالة') : sub(VIA[ways()[0]])), bubble())));
      m.setFooter(Button({ label: 'إلغاء', onClick: () => m.close() }), Button({ type: 'primary', icon: 'send', label: ag ? 'ابعته للموافقة' : 'ابعته واعتمده', onClick: send })); box.scrollTop = y;
    }
    draw();
  }

  // ---------------------------------------------------------------- «اللي عليه ملاحظة بس»: a design with nothing to look at goes on by itself. Its print file is drawn here, so it goes the moment anyone of the team has the page open
  const tried = new Set(); let going = false;
  async function onItsOwn() {
    if (going || !D().may('review')) return; const l = waiting().filter((d) => d.rule && d.rule.review === 'flags' && !d.back && !flags(d).length && !tried.has(d.id)); if (!l.length) return; going = true; let done = 0;
    for (const d of l) { tried.add(d.id); const x = await whole(d), r = x && x.ok ? await D().approve(x) : { ok: false }; if (r.ok) done++; } going = false;
    if (done) { await D().load(); K.toast(many(done, 'تصميم سليم راح للطباعة لوحده', 'تصميمين سليمين راحوا للطباعة لوحدهم', 'تصميمات سليمة راحت للطباعة لوحدها', 'تصميم سليم راحوا للطباعة لوحدهم'), 'success'); R(); }
  }

  // ---------------------------------------------------------------- the page
  const T = window.IBDesignTabs({ st, R, waiting, inState, held, late, ago: (at) => ago(at), who, pic, openDesign }), S = window.IBDesignSetup;
  function designsTab() { const A = D(); return A.state() === 'ready' ? designs() : A.state() === 'error' ? [K.Empty('التصميمات ماتحمّلتش', A.SAY.network), Button({ label: 'جرّب تاني', onClick: () => A.load() })] : [U.InlineNote({ children: 'بنحمّل التصميمات…' })]; }
  function view() {
    const A = D(), cf = T.cfg, seen = T.TABS.filter((t) => t[2]()), lib = ['home', 'products', 'ready', 'looks', 'settings'];
    if (!seen.length) return [K.PageHead('اعمل تصميمك', 'كل أوردر عليه تصميم، من المراجعة لحد ما يتطبع'), A.can() === null ? U.InlineNote({ children: 'بنحمّل الصفحة…' }) : K.Empty('الصفحة دي مش مفتوحة لفريقك', 'الأدمن بيفتحها من «الإعدادات › الفريق والرسايل» اللي جوه الصفحة نفسها.')];
    if (!seen.some((t) => t[0] === st.tab)) st.tab = seen[0][0]; if (st.tab !== 'settings' && !T.dirty()) st.draft = null; if (!['ready', 'products'].includes(st.tab)) T.fresh.clear();
    if (A.may('review') && A.state() === 'idle') A.load(); if (lib.some((k) => seen.some((t) => t[0] === k)) && S.state() === 'idle') S.load(); if (T.isAdmin() && !st.asked) { st.asked = true; T.readAll(); }
    const l = A.state() === 'ready' ? waiting() : [], ready = S.state() === 'ready', on = ready ? cf.on : null;
    const acts = [st.tab === 'designs' && l.length ? Button({ type: 'primary', label: 'ابدأ المراجعة', onClick: () => openDesign(waiting()[0]) }) : !ready ? null : st.tab === 'products' || st.tab === 'home' ? Button({ icon: 'plus', label: 'منتج للتصميم', onClick: () => T.addProduct() }) : st.tab === 'ready' ? Button({ icon: 'plus', label: 'إضافة قالب', onClick: () => T.addTpl() }) : st.tab === 'looks' ? Button({ icon: 'plus', label: 'خط جديد', onClick: () => T.addFont() }) : null, ready ? Button({ icon: 'eye', label: 'معاينة على الموقع', onClick: () => T.siteView() }) : null].filter(Boolean);
    const SAYS = { home: 'اللي محتاج منك دلوقتي، وأرقام الصفحة', designs: 'كل أوردر عليه تصميم، من المراجعة لحد ما يتطبع', products: 'المنتجات اللي العميل يقدر يصمّمها، وصفحة وطباعة كل واحد', ready: 'التصميمات اللي العميل بيبدأ منها. المتثبّت بيظهر الأول، وبعده الأكتر استخدامًا', looks: 'الخطوط اللي العميل يختار منها وهو بيكتب', settings: 'بتمشي على كل المنتجات' };
    const strip = st.as ? h('div', { class: 'da-strip as' }, Icon('eye', 'sm'), h('span', null, 'إنت شايف الصفحة زي ما فريق «' + (T.ROLES()[st.as] || '') + '» بيشوفها.'), Button({ size: 'sm', label: 'ارجع لشكل الأدمن', onClick: () => { st.as = null; st.tab = 'settings'; st.set = 'team'; R(); } })) : on === false ? h('div', { class: 'da-strip off' }, Icon('alert', 'sm'), h('span', null, 'الصفحة مقفولة للعملاء. المنتجات بتتباع من غير تصميم.'), T.isAdmin() ? Button({ size: 'sm', label: 'شغّلها', onClick: T.open }) : null) : null;
    const body = st.tab === 'designs' ? designsTab() : ready ? T.draws[st.tab]() : S.state() === 'error' ? [K.Empty('الصفحة ماتحمّلتش', S.SAY.network), Button({ label: 'جرّب تاني', onClick: () => S.load() })] : [U.InlineNote({ children: 'بنحمّل الصفحة…' })];
    return [K.PageHead(on === null ? 'اعمل تصميمك' : h('span', { class: 'da-title' }, 'اعمل تصميمك', !on ? K.Tag('neutral', 'مقفولة') : S.G.products.some((p) => p.on) ? K.Tag('success', 'شغّالة') : K.Tag('neutral', 'مفيش منتج مفتوح')), SAYS[st.tab], acts), strip,
      T.inView(K.MainTabs({ items: seen.map(([id, label]) => ({ id, label, count: id === 'designs' && l.length ? l.length : undefined })), active: st.tab, label: 'أقسام اعمل تصميمك', onChange: (id) => T.go(id) })), h('div', { class: 'panel da-panel', role: 'tabpanel' }, body), T.dirty() ? T.saveBar() : null].filter(Boolean);
  }
  function route(hs) { const m = /^design(?:-(home|designs|review|products|ready|looks|settings))?$/.exec(hs); if (!m) return false; const to = m[1] === 'review' ? 'designs' : m[1] || st.tab; if (to !== st.tab && T.dirty()) { try { history.replaceState(null, '', '#design-' + st.tab); } catch (e) { /* sandboxed */ } setTimeout(() => T.go(to)); return true; } if (to === 'settings' && st.tab !== to) T.readAll(); st.tab = to; return true; }
  const openId = async (id, order) => { let d = D().list().find((x) => x.id === id); if (!d && order) d = (await D().forOrder(order)).find((x) => x.id === id); if (d) openDesign(d); else K.toast(D().SAY.design, 'error'); };
  window.IBPages.register('design', { title: 'اعمل تصميمك', hash: route, defaultHash: () => 'design-' + st.tab, view, canLeave: (proceed) => T.leave(proceed), api: { st, openDesign, openId, menuFor: T.menuFor, railCard: T.railCard, tabs: T } });
  document.addEventListener('ib:designs', () => { R(); onItsOwn(); }); document.addEventListener('ib:design-setup', R);
  // the order's popup (block 29): the design opens over it, and its file downloads from there
  window.addEventListener('ib:design-open', (e) => { const x = e.detail || {}; if (!x.id) return; if (x.what === 'file') D().forOrder(x.order).then((l) => { const d = l.find((y) => y.id === x.id); if (d) download(d); }); else openId(x.id, x.order); });
})();
